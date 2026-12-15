import base64
import hmac
import json
import os
import re
import sqlite3
import urllib.error
import urllib.request
from pathlib import Path

from flask import Flask, Response, jsonify, render_template, request, send_file, session

from .state import State, Worker

SAFE_SORT = re.compile(r"^[A-Za-z0-9_ ()=<>!+*/%.,'\"-]{1,160}$")
SAFE_FUNCTIONS = {"abs", "coalesce", "ifnull", "nullif", "length", "substr", "substring",
                  "unicode", "char", "hex", "instr", "lower", "upper", "trim", "ltrim",
                  "rtrim", "replace", "printf", "format", "round", "typeof", "quote",
                  "min", "max", "count", "sum", "avg", "total", "like", "glob"}


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, file_pointer, code, message, headers, new_url):
        return None


REPORT_OPENER = urllib.request.build_opener(
    urllib.request.ProxyHandler({}),
    _NoRedirectHandler(),
)
REVIEW_OPENER = urllib.request.build_opener(
    urllib.request.ProxyHandler({}),
    _NoRedirectHandler(),
)


def create_app(overrides=None):
    app = Flask(__name__, static_folder="static", template_folder="templates")
    app.config.update(DATA_DIR=os.environ.get("DATA_DIR", "/data"), FLAG=None,
                      PLAYER_USERNAME=os.environ.get("PLAYER_USERNAME", "player"),
                      PLAYER_PASSWORD=os.environ.get("PLAYER_PASSWORD", "checkpoint"),
                      RESTORE_TICKET=None,
                      RESTORE_TICKET_FILE=os.environ.get("RESTORE_TICKET_FILE", "/run/secrets/restore-ticket"),
                      RENDERER_URL=os.environ.get("RENDERER_URL", "http://renderer:8090/render"),
                      ARCHIVE_REVIEW_URL=os.environ.get("ARCHIVE_REVIEW_URL", "http://archive-reviewer:8091/review"),
                      FLAG_PATH=os.environ.get("FLAG_FILE", "/run/secrets/flag"),
                      SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Strict",
                      SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "0") == "1",
                      MAX_CONTENT_LENGTH=48_000, TESTING=False)
    if overrides:
        app.config.update(overrides)
    flag = app.config["FLAG"] or Path(app.config["FLAG_PATH"]).read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"SSL_CTF\{[\x20-\x7e]{1,200}\}", flag):
        raise RuntimeError("Flag must have format SSL_CTF{...}")
    state = State(app.config["DATA_DIR"], flag,
                  app.config["PLAYER_USERNAME"], app.config["PLAYER_PASSWORD"],
                  app.config["FLAG_PATH"])
    app.secret_key = state.vault["session_secret"]
    worker = Worker(state)
    app.extensions["state"] = state
    app.extensions["worker"] = worker
    restore_ticket = app.config.get("RESTORE_TICKET")
    if restore_ticket is None:
        try:
            restore_ticket = Path(app.config["RESTORE_TICKET_FILE"]).read_text(encoding="utf-8").strip()
        except OSError:
            restore_ticket = ""
    app.extensions["restore_ticket"] = str(restore_ticket).strip()

    def authorized(action, arg1=None, arg2=None, database=None, source=None):
        if action == sqlite3.SQLITE_READ:
            allowed_table = arg1 in {"jobs", "checkpoints", "worker_events"}
            allowed_column = arg2 != "recovery_token"
            return sqlite3.SQLITE_OK if allowed_table and allowed_column and database == "main" else sqlite3.SQLITE_DENY
        if action == sqlite3.SQLITE_FUNCTION:
            function = (arg2 or "").lower()
            return sqlite3.SQLITE_OK if function in SAFE_FUNCTIONS else sqlite3.SQLITE_DENY
        if action == sqlite3.SQLITE_RECURSIVE:
            return sqlite3.SQLITE_DENY
        if action in {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_TRANSACTION}:
            return sqlite3.SQLITE_OK
        return sqlite3.SQLITE_DENY

    def json_error(message, status):
        return jsonify(error=message), status

    def request_object():
        data = request.get_json(silent=True)
        return data if isinstance(data, dict) else None

    def review_archive(content):
        injected = app.config.get("ARCHIVE_REVIEWER")
        if injected is not None:
            return injected(content)
        outbound = urllib.request.Request(
            app.config["ARCHIVE_REVIEW_URL"], data=content,
            headers={"Content-Type": "application/x-tar"}, method="POST",
        )
        try:
            with REVIEW_OPENER.open(outbound, timeout=3) as response:
                if response.status != 200:
                    raise ValueError("archive preview failed")
                result = json.loads(response.read(8192))
        except (OSError, urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError) as error:
            raise ConnectionError("archive preview unavailable") from error
        return result.get("entries") if isinstance(result, dict) else None

    def require_login(handler):
        from functools import wraps

        @wraps(handler)
        def wrapped(*args, **kwargs):
            if not session.get("authenticated"):
                return json_error("Authentication required", 401)
            return handler(*args, **kwargs)
        return wrapped

    @app.after_request
    def security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Content-Security-Policy"] = "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/healthz")
    def health():
        return {"status": "ok"}

    @app.get("/api/format")
    @require_login
    def archive_format():
        return Response(
            """# CPBKv1 archive format

All integers are unsigned and big-endian. Archives are a 24-byte public header
followed by AES-256-GCM ciphertext and a 16-byte authentication tag.

| Offset | Length | Field |
|---:|---:|---|
| 0 | 8 | ASCII `CPBKv1` followed by two NUL bytes |
| 8 | 12 | AES-GCM nonce |
| 20 | 4 | Uncompressed plaintext length |
| 24 | length | AES-GCM ciphertext |
| 24 + length | 16 | GCM authentication tag |

The 24-byte header is associated data. A nonce contains a 4-byte per-instance
prefix followed by an 8-byte worker counter. The plaintext is an uncompressed
USTAR archive with one file named `document.txt`; its metadata is deterministic.
The service accepts the document bytes as the base64 field `content_b64` when
creating a backup job.

Legacy TAR imports are previewed by the internal archive intake service before
the worker restores them. Upload a TAR as the base64 field `archive_b64` to
`POST /api/archive-imports`.
""", mimetype="text/markdown; charset=utf-8")

    @app.post("/api/login")
    def login():
        data = request_object()
        if data is None:
            return json_error("A JSON object is required", 400)
        username = str(data.get("username", ""))[:128]
        password = str(data.get("password", ""))[:256]
        candidate = __import__("hashlib").scrypt(password.encode(), salt=b"checkpoint-login", n=2**14, r=8, p=1)
        valid = hmac.compare_digest(username, state.username) and hmac.compare_digest(candidate, state.password_hash)
        if not valid:
            return json_error("Invalid credentials", 401)
        session.clear()
        session["authenticated"] = True
        return jsonify(username=state.username)

    @app.post("/api/logout")
    def logout():
        session.clear()
        return {"ok": True}

    @app.get("/api/session")
    def whoami():
        return {"authenticated": bool(session.get("authenticated")),
                "username": state.username if session.get("authenticated") else None}

    @app.get("/api/status")
    @require_login
    def status():
        with state.connect() as db:
            jobs = db.execute("SELECT count(*) FROM jobs WHERE owner='player'").fetchone()[0]
            checkpoints = db.execute("SELECT count(*) FROM checkpoints WHERE owner='player'").fetchone()[0]
        return {"username": state.username, "job_count": jobs, "checkpoint_count": checkpoints,
                "key_epoch": state.vault["epoch"], "worker": "ready"}

    def public_job(row):
        return {"id": row["id"], "owner": row["owner"], "label": row["label"],
                "status": row["status"], "payload_bytes": row["payload_bytes"],
                "created_at": row["created_at"], "completed_at": row["completed_at"],
                "key_epoch": row["key_epoch"]}

    @app.get("/api/jobs")
    @require_login
    def jobs():
        with state.connect() as db:
            rows = db.execute("SELECT * FROM jobs WHERE owner='player' ORDER BY id DESC LIMIT 100").fetchall()
            target = db.execute(
                "SELECT * FROM jobs WHERE owner='system' AND label='retention-export' ORDER BY id LIMIT 1"
            ).fetchone()
        if target is not None:
            rows.append(target)
        rows.sort(key=lambda row: row["id"], reverse=True)
        return {"jobs": [public_job(row) for row in rows]}

    @app.post("/api/jobs")
    @require_login
    def create_job():
        data = request_object()
        if data is None:
            return json_error("A JSON object is required", 400)
        try:
            label = str(data.get("label", "backup"))
            encoded = data.get("content_b64", "")
            if not isinstance(encoded, str) or len(encoded) > 44_000:
                raise ValueError
            content = base64.b64decode(encoded, validate=True)
            job_id = state.create_job(label, content)
        except OverflowError:
            return json_error("Job limit reached", 429)
        except (ValueError, TypeError):
            return json_error("Invalid archive request", 400)
        return jsonify(id=job_id, status="queued"), 202

    @app.post("/api/archive-imports")
    @require_login
    def create_archive_import():
        data = request_object()
        if data is None:
            return json_error("A JSON object is required", 400)
        encoded = data.get("archive_b64", "")
        if not isinstance(encoded, str) or len(encoded) > 44_000:
            return json_error("Archive exceeds the import limit", 413)
        try:
            content = base64.b64decode(encoded, validate=True)
        except ValueError:
            return json_error("Invalid archive encoding", 400)
        if not content or len(content) > 32_768:
            return json_error("Archive exceeds the import limit", 413)
        try:
            entries = review_archive(content)
        except ConnectionError:
            return json_error("Archive preview unavailable", 503)
        if not (isinstance(entries, list) and len(entries) == 1
                and isinstance(entries[0], dict)
                and entries[0].get("path") == "document.txt"
                and entries[0].get("type") == "File"):
            return json_error("Archive must contain one regular document.txt", 400)
        try:
            archive_id = state.save_archive_import(content)
        except ValueError:
            return json_error("Archive exceeds the import limit", 413)
        return jsonify(id=archive_id, entries=["document.txt"]), 201

    @app.get("/api/jobs/<int:job_id>")
    @require_login
    def job_detail(job_id):
        with state.connect() as db:
            row = db.execute("SELECT * FROM jobs WHERE id=? AND (owner='player' OR owner='system')", (job_id,)).fetchone()
        return (jsonify(public_job(row)), 200) if row else (json_error("Job not found", 404))

    @app.get("/api/jobs/<int:job_id>/archive")
    @require_login
    def archive_download(job_id):
        with state.connect() as db:
            row = db.execute("SELECT status FROM jobs WHERE id=? AND (owner='player' OR owner='system')", (job_id,)).fetchone()
        path = state.objects / f"{job_id}.cpbk"
        if not row or row["status"] != "completed" or not path.is_file():
            return json_error("Archive not available", 404)
        return send_file(path, mimetype="application/octet-stream", as_attachment=True,
                         download_name=f"backup-{job_id}.cpbk", conditional=False)

    @app.get("/api/jobs/<int:job_id>/report")
    @require_login
    def job_report(job_id):
        with state.connect() as db:
            row = db.execute("SELECT label,status FROM jobs WHERE id=? AND owner='player'", (job_id,)).fetchone()
        if not row or row["status"] != "completed":
            return json_error("Report not available", 404)
        payload = json.dumps({"label": row["label"]}).encode("utf-8")
        outbound = urllib.request.Request(app.config["RENDERER_URL"], data=payload,
                                          headers={"Content-Type": "application/json"}, method="POST")
        try:
            with REPORT_OPENER.open(outbound, timeout=10) as response:
                rendered = response.read(4096)
                if response.status != 200:
                    return json_error("Report not available", 503)
        except (OSError, urllib.error.URLError, TimeoutError, ValueError):
            return json_error("Report not available", 503)
        return Response(rendered, mimetype="text/plain; charset=utf-8")

    @app.get("/api/checkpoints")
    @require_login
    def checkpoints():
        with state.connect() as db:
            rows = db.execute(
                "SELECT id,owner,label,epoch,created_at FROM checkpoints "
                "WHERE owner='player' ORDER BY created_at DESC,id LIMIT 100"
            ).fetchall()
        return {"checkpoints": [dict(row) for row in rows]}

    @app.post("/api/checkpoints")
    @require_login
    def create_checkpoint():
        data = request_object()
        if data is None:
            return json_error("A JSON object is required", 400)
        try:
            result = state.save_checkpoint(str(data.get("label", "checkpoint")))
        except OverflowError:
            return json_error("Checkpoint limit reached", 429)
        return jsonify(**result), 201

    @app.post("/api/restore")
    @require_login
    def restore():
        data = request_object()
        if data is None:
            return json_error("A JSON object is required", 400)
        try:
            sequence = state.restore(str(data.get("checkpoint_id", ""))[:192], str(data.get("recovery_token", ""))[:64])
        except PermissionError:
            return json_error("Invalid checkpoint or recovery token", 403)
        except OverflowError:
            return json_error("Finish queued jobs before restoring a checkpoint", 409)
        except RuntimeError:
            return json_error("Checkpoint belongs to a retired key epoch", 409)
        except ValueError:
            return json_error("Checkpoint cannot move the worker forward", 409)
        return {"ok": True, "next_sequence": sequence}

    @app.post("/internal/worker/restore")
    def internal_restore():
        expected = app.extensions["restore_ticket"]
        if not expected:
            return json_error("Worker restore unavailable", 503)
        authorization = request.headers.get("Authorization", "")
        if not authorization:
            return json_error("Authentication required", 401)
        if not hmac.compare_digest(authorization, f"Bearer {expected}"):
            return json_error("Invalid worker ticket", 403)
        data = request_object()
        if data is None:
            return json_error("A JSON object is required", 400)
        checkpoint_id = str(data.get("checkpoint_id", ""))[:192]
        try:
            sequence = state.restore_system_checkpoint(checkpoint_id)
        except LookupError:
            return json_error("System checkpoint not found", 404)
        except OverflowError:
            return json_error("Finish queued jobs before restoring a checkpoint", 409)
        except RuntimeError:
            return json_error("Checkpoint belongs to a retired key epoch", 409)
        except ValueError:
            return json_error("Checkpoint cannot move the worker forward", 409)
        result = {"ok": True, "next_sequence": sequence}
        archive_id = data.get("archive_id")
        if archive_id is not None:
            try:
                document = state.restore_archive_document(str(archive_id)[:32])
            except LookupError:
                return json_error("Archive import not found", 404)
            except ValueError:
                return json_error("Archive could not be restored", 400)
            result["document"] = document.decode("utf-8", errors="replace")[:4096]
        return result

    @app.get("/api/events")
    @require_login
    def events():
        with state.connect() as db:
            rows = db.execute(
                "SELECT e.id,e.kind,e.job_id,"
                "CASE WHEN c.owner='player' THEN e.checkpoint_id ELSE NULL END AS checkpoint_id,"
                "e.epoch,e.created_at FROM worker_events e "
                "LEFT JOIN checkpoints c ON c.id=e.checkpoint_id ORDER BY e.id DESC LIMIT 100"
            ).fetchall()
        return {"events": [dict(row) for row in rows]}

    @app.get("/api/analytics")
    @require_login
    def analytics():
        sort = request.args.get("sort", "id")
        if not SAFE_SORT.fullmatch(sort) or ";" in sort or "--" in sort or "/*" in sort or "*/" in sort:
            return json_error("Invalid sort expression", 400)
        with state.connect() as db:
            db.set_authorizer(authorized)
            db.set_progress_handler(lambda: 1, 30_000)
            try:
                rows = db.execute(
                    "SELECT id,label,status,payload_bytes,created_at FROM jobs WHERE owner='player' ORDER BY " + sort + " LIMIT 100"
                ).fetchall()
            except sqlite3.Error:
                return json_error("Invalid sort expression", 400)
        return {"rows": [dict(row) for row in rows]}

    return app
