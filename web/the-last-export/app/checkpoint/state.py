import base64
import contextlib
import fcntl
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import tarfile
import tempfile
import threading
import time
import uuid
from io import BytesIO
from pathlib import Path

from .archive import seal

MAX_CONTENT = 32_768
MAX_JOBS = 512
MAX_PENDING = 8
MAX_CHECKPOINTS = 64
MAX_ARCHIVE_IMPORT = 32_768


def _new_recovery_token() -> str:
    return secrets.token_urlsafe(secrets.choice((12, 15, 18)))


def _new_checkpoint_id() -> str:
    return secrets.token_hex(96)


def _atomic_json(path: Path, value: dict) -> None:
    temporary = path.with_suffix("." + uuid.uuid4().hex + ".tmp")
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(value, handle, separators=(",", ":"))
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


class State:
    def __init__(self, data_dir: Path, flag: str, username: str, password: str,
                 flag_file: str = "/run/secrets/flag"):
        self.root = Path(data_dir)
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)
        os.chmod(self.root, 0o700)
        self.objects = self.root / "objects"
        self.spool = self.root / "spool"
        self.imports = self.root / "imports"
        self.objects.mkdir(mode=0o700, exist_ok=True)
        self.spool.mkdir(mode=0o700, exist_ok=True)
        self.imports.mkdir(mode=0o700, exist_ok=True)
        self.database_path = self.root / "metadata.sqlite3"
        self.vault_path = self.root / "vault.json"
        self.counter_path = self.root / "worker.json"
        self.lock = threading.RLock()
        self.changed = threading.Event()
        self.username = username
        self.flag_file = str(flag_file)
        self.password_hash = hashlib.scrypt(password.encode(), salt=b"checkpoint-login", n=2**14, r=8, p=1)
        self._process_lock = open(self.root / "instance.lock", "a+b")
        try:
            fcntl.flock(self._process_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            self._process_lock.close()
            raise RuntimeError("This data directory already has a running instance")

        self._init_database()
        if self.vault_path.exists():
            self.vault = json.loads(self.vault_path.read_text(encoding="utf-8"))
            if self.vault.get("challenge_version") != "archive-cve-v2":
                raise RuntimeError("State volume belongs to an older challenge build; start with a fresh volume")
            digest = hashlib.sha256(flag.encode()).hexdigest()
            if not hmac.compare_digest(digest, self.vault["flag_digest"]):
                raise RuntimeError("Flag differs from the initialized instance; use a fresh data volume")
            self.next_sequence = json.loads(self.counter_path.read_text(encoding="utf-8"))["next_sequence"]
            self._fail_interrupted_jobs()
        else:
            self._initialize(flag)
        self._create_login_jobs()

    @contextlib.contextmanager
    def connect(self):
        db = sqlite3.connect(self.database_path, timeout=5, isolation_level="IMMEDIATE")
        db.row_factory = sqlite3.Row
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    def _init_database(self):
        with self.connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS jobs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    owner TEXT NOT NULL,
                    label TEXT NOT NULL,
                    status TEXT NOT NULL,
                    payload_bytes INTEGER NOT NULL,
                    created_at INTEGER NOT NULL,
                    completed_at INTEGER,
                    sequence INTEGER,
                    key_epoch TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS checkpoints (
                    id TEXT PRIMARY KEY,
                    owner TEXT NOT NULL,
                    label TEXT NOT NULL,
                    next_sequence INTEGER NOT NULL,
                    epoch TEXT NOT NULL,
                    recovery_token TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS worker_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    kind TEXT NOT NULL,
                    job_id INTEGER,
                    checkpoint_id TEXT,
                    epoch TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS archive_imports (
                    id TEXT PRIMARY KEY,
                    owner TEXT NOT NULL,
                    file_size INTEGER NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS jobs_owner_status ON jobs(owner,status);
                CREATE INDEX IF NOT EXISTS checkpoints_epoch ON checkpoints(epoch);
            """)

    def _initialize(self, flag: str):
        self.vault = {
            "key": base64.b64encode(secrets.token_bytes(32)).decode(),
            "nonce_prefix": base64.b64encode(secrets.token_bytes(4)).decode(),
            "session_secret": secrets.token_hex(32),
            "epoch": uuid.uuid4().hex[:12],
            "flag_digest": hashlib.sha256(flag.encode()).hexdigest(),
            "challenge_version": "archive-cve-v2",
        }
        _atomic_json(self.vault_path, self.vault)
        sequence = secrets.randbelow(65) + 32
        self.next_sequence = sequence + 1
        _atomic_json(self.counter_path, {"next_sequence": self.next_sequence})
        now = int(time.time())
        previous_epoch = uuid.uuid4().hex[:12]
        with self.connect() as db:


            db.execute("INSERT INTO checkpoints VALUES (?,?,?,?,?,?,?)", (
                _new_checkpoint_id(), "system", "pre-rotation checkpoint",
                sequence - 8, previous_epoch, _new_recovery_token(), now - 90))
            target_checkpoint = _new_checkpoint_id()
            db.execute("INSERT INTO checkpoints VALUES (?,?,?,?,?,?,?)", (
                target_checkpoint, "system", "overnight worker snapshot",
                sequence, self.vault["epoch"], _new_recovery_token(), now - 58))
            db.execute("INSERT INTO worker_events(kind,checkpoint_id,epoch,created_at) VALUES (?,?,?,?)",
                       ("checkpoint.saved", target_checkpoint, self.vault["epoch"], now - 58))
            target_document = (
                "Shift handover — 18 October\n\n"
                "The retention export was replayed from yesterday's worker snapshot after the collector restart.\n\n"
                "Operations note: archive preview runs on the intake service with node-tar 7.5.15; "
                "the legacy recovery worker still uses Python tarfile. A compatibility report describes "
                "a PAX size record immediately before a GNU long-name entry. Preview and recovery "
                "must agree on the member list before this migration is closed.\n\n"
                f"The incident record is mounted for the worker at `{self.flag_file}`.\n"
            ).encode()
            target_id = db.execute("INSERT INTO jobs(owner,label,status,payload_bytes,created_at,completed_at,sequence,key_epoch) VALUES ('system','retention-export','completed',?,?,?, ?,?)",
                                   (len(target_document), now - 58, now - 57, sequence, self.vault["epoch"])).lastrowid
            reserved_checkpoint = _new_checkpoint_id()
            db.execute("INSERT INTO checkpoints VALUES (?,?,?,?,?,?,?)", (
                reserved_checkpoint, "system", "overnight worker snapshot",
                sequence + 1, self.vault["epoch"], _new_recovery_token(), now - 58))
            db.execute("INSERT INTO worker_events(kind,checkpoint_id,epoch,created_at) VALUES (?,?,?,?)",
                       ("checkpoint.saved", reserved_checkpoint, self.vault["epoch"], now - 58))
            self._write_object(target_id, seal(
                self._key, self._prefix, sequence,
                target_document))
            db.execute("INSERT INTO worker_events(kind,job_id,epoch,created_at) VALUES (?,?,?,?)",
                       ("job.completed", target_id, self.vault["epoch"], now - 57))
            after_checkpoint = _new_checkpoint_id()
            db.execute("INSERT INTO checkpoints VALUES (?,?,?,?,?,?,?)", (
                after_checkpoint, "system", "morning worker snapshot",
                sequence + 1, self.vault["epoch"], _new_recovery_token(), now - 50))
            db.execute("INSERT INTO worker_events(kind,checkpoint_id,epoch,created_at) VALUES (?,?,?,?)",
                       ("checkpoint.saved", after_checkpoint, self.vault["epoch"], now - 50))
        _atomic_json(self.vault_path, self.vault)

    @property
    def _key(self):
        return base64.b64decode(self.vault["key"])

    @property
    def _prefix(self):
        return base64.b64decode(self.vault["nonce_prefix"])

    def _write_object(self, job_id, data):
        temporary = self.objects / ("." + uuid.uuid4().hex + ".tmp")
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            with os.fdopen(fd, "wb") as output:
                output.write(data)
                output.flush()
                os.fsync(output.fileno())
            os.replace(temporary, self.objects / f"{job_id}.cpbk")
        finally:
            temporary.unlink(missing_ok=True)

    def _create_login_jobs(self):
        with self.connect() as db:
            existing = db.execute("SELECT count(*) FROM jobs WHERE owner='player'").fetchone()[0]
            if existing:
                return
            now = int(time.time())
            for index, content in enumerate((b"calibration alpha\n", b"calibration omega\n"), 1):
                cursor = db.execute("INSERT INTO jobs(owner,label,status,payload_bytes,created_at,completed_at,sequence,key_epoch) VALUES ('player',?,'completed',?,?,?,?,?)",
                                    (f"calibration-{index}", len(content), now + index, now + index, self.next_sequence, self.vault["epoch"]))
                sequence = self.next_sequence
                self.next_sequence += 1
                _atomic_json(self.counter_path, {"next_sequence": self.next_sequence})
                self._write_object(cursor.lastrowid, seal(self._key, self._prefix, sequence, content))
                if index == 1:
                    checkpoint_id = _new_checkpoint_id()
                    db.execute("INSERT INTO checkpoints VALUES (?,?,?,?,?,?,?)", (
                        checkpoint_id, "system", "dispatch worker snapshot", self.next_sequence,
                        self.vault["epoch"], _new_recovery_token(), now + index))
                    db.execute("INSERT INTO worker_events(kind,checkpoint_id,epoch,created_at) VALUES ('checkpoint.saved',?,?,?)",
                               (checkpoint_id, self.vault["epoch"], now + index))

    def _fail_interrupted_jobs(self):
        with self.connect() as db:
            rows = db.execute("SELECT id FROM jobs WHERE status='running'").fetchall()
            for row in rows:
                db.execute("UPDATE jobs SET status='failed' WHERE id=?", (row["id"],))
                db.execute("INSERT INTO worker_events(kind,job_id,epoch,created_at) VALUES ('job.interrupted',?,?,strftime('%s','now'))",
                           (row["id"], self.vault["epoch"]))
                (self.spool / f"{row['id']}.input").unlink(missing_ok=True)

    def _reserve_sequence(self):
        sequence = self.next_sequence
        if sequence >= 2**64 - 1:
            raise RuntimeError("nonce counter exhausted")
        self.next_sequence += 1
        _atomic_json(self.counter_path, {"next_sequence": self.next_sequence})
        return sequence

    def create_job(self, label: str, content: bytes):
        label = " ".join(label.split())[:640]
        if not label or len(content) > MAX_CONTENT:
            raise ValueError("label or content exceeds limit")
        with self.lock, self.connect() as db:
            total = db.execute("SELECT count(*) FROM jobs WHERE owner='player'").fetchone()[0]
            pending = db.execute("SELECT count(*) FROM jobs WHERE owner='player' AND status IN ('queued','running')").fetchone()[0]
            if total >= MAX_JOBS or pending >= MAX_PENDING:
                raise OverflowError("job limit reached")
            cursor = db.execute("INSERT INTO jobs(owner,label,status,payload_bytes,created_at,key_epoch) VALUES ('player',?,'queued',?,?,?)",
                                (label, len(content), int(__import__('time').time()), self.vault["epoch"]))
            job_id = cursor.lastrowid
            spool_file = self.spool / f"{job_id}.input"
            fd = os.open(spool_file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "wb") as output:
                output.write(content)
                output.flush()
                os.fsync(output.fileno())
            self.changed.set()
            return job_id

    def save_archive_import(self, data: bytes):
        if not data or len(data) > MAX_ARCHIVE_IMPORT:
            raise ValueError("archive import exceeds limit")
        archive_id = secrets.token_hex(16)
        target = self.imports / f"{archive_id}.tar"
        temporary = self.imports / f".{archive_id}.tmp"
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            with os.fdopen(fd, "wb") as output:
                output.write(data)
                output.flush()
                os.fsync(output.fileno())
            os.replace(temporary, target)
            with self.connect() as db:
                db.execute("INSERT INTO archive_imports VALUES (?, 'player', ?, strftime('%s','now'))",
                           (archive_id, len(data)))
        except Exception:
            temporary.unlink(missing_ok=True)
            target.unlink(missing_ok=True)
            raise
        return archive_id

    def restore_archive_document(self, archive_id: str, max_bytes: int = 4096):
        if not re.fullmatch(r"[a-f0-9]{32}", archive_id or ""):
            raise LookupError("archive import not found")
        with self.connect() as db:
            row = db.execute("SELECT file_size FROM archive_imports WHERE id=? AND owner='player'",
                             (archive_id,)).fetchone()
        if row is None:
            raise LookupError("archive import not found")
        archive_path = self.imports / f"{archive_id}.tar"
        if archive_path.is_symlink() or not archive_path.is_file() or archive_path.stat().st_size != row["file_size"]:
            raise LookupError("archive import not found")
        raw = archive_path.read_bytes()
        try:
            with tarfile.open(fileobj=BytesIO(raw), mode="r:") as archive:
                members = archive.getmembers()
                if not 1 <= len(members) <= 2 or any(member.name != "document.txt" for member in members):
                    raise ValueError("archive members rejected")
                if not members[0].isreg() or (len(members) == 2 and not members[1].issym()):
                    raise ValueError("archive member type rejected")
                if any(member.size > max_bytes for member in members):
                    raise ValueError("archive member exceeds limit")
                with tempfile.TemporaryDirectory(prefix="checkpoint-restore-") as directory:

                    archive.extractall(directory, members=members, filter="fully_trusted")
                    with (Path(directory) / "document.txt").open("rb") as source:
                        document = source.read(max_bytes + 1)
        except (tarfile.TarError, OSError, EOFError) as error:
            raise ValueError("archive could not be restored") from error
        if len(document) > max_bytes:
            raise ValueError("restored document exceeds limit")
        return document

    def save_checkpoint(self, label: str):
        with self.lock, self.connect() as db:
            count = db.execute("SELECT count(*) FROM checkpoints WHERE owner='player'").fetchone()[0]
            if count >= MAX_CHECKPOINTS:
                raise OverflowError("checkpoint limit reached")
            checkpoint_id, token = _new_checkpoint_id(), _new_recovery_token()
            db.execute("INSERT INTO checkpoints VALUES (?,?,?,?,?,?,strftime('%s','now'))",
                       (checkpoint_id, "player", " ".join(label.split())[:64] or "checkpoint",
                        self.next_sequence, self.vault["epoch"], token))
            db.execute("INSERT INTO worker_events(kind,checkpoint_id,epoch,created_at) VALUES ('checkpoint.saved',?,?,strftime('%s','now'))",
                       (checkpoint_id, self.vault["epoch"]))
            return {"id": checkpoint_id, "recovery_token": token}

    def restore(self, checkpoint_id, token):
        with self.lock, self.connect() as db:
            pending = db.execute("SELECT count(*) FROM jobs WHERE status IN ('queued','running')").fetchone()[0]
            if pending:
                raise OverflowError("worker is busy")
            row = db.execute("SELECT * FROM checkpoints WHERE id=? AND owner='player'", (checkpoint_id,)).fetchone()
            if row is None or not hmac.compare_digest(row["recovery_token"], token):
                raise PermissionError("invalid recovery token")
            if row["epoch"] != self.vault["epoch"]:
                raise RuntimeError("checkpoint key epoch was retired")
            if not 0 <= row["next_sequence"] < self.next_sequence:
                raise ValueError("checkpoint cannot move the worker forward")
            self.next_sequence = row["next_sequence"]
            _atomic_json(self.counter_path, {"next_sequence": self.next_sequence})
            db.execute("INSERT INTO worker_events(kind,checkpoint_id,epoch,created_at) VALUES ('worker.restored',?,?,strftime('%s','now'))",
                       (checkpoint_id, self.vault["epoch"]))
            return self.next_sequence

    def restore_system_checkpoint(self, checkpoint_id):
        with self.lock, self.connect() as db:
            pending = db.execute("SELECT count(*) FROM jobs WHERE status IN ('queued','running')").fetchone()[0]
            if pending:
                raise OverflowError("worker is busy")
            row = db.execute("SELECT * FROM checkpoints WHERE id=? AND owner='system'", (checkpoint_id,)).fetchone()
            if row is None:
                raise LookupError("system checkpoint not found")
            if row["epoch"] != self.vault["epoch"]:
                raise RuntimeError("checkpoint key epoch was retired")
            if not 0 <= row["next_sequence"] < self.next_sequence:
                raise ValueError("checkpoint cannot move the worker forward")
            self.next_sequence = row["next_sequence"]
            _atomic_json(self.counter_path, {"next_sequence": self.next_sequence})
            db.execute("INSERT INTO worker_events(kind,checkpoint_id,epoch,created_at) VALUES ('worker.restored',?,?,strftime('%s','now'))",
                       (checkpoint_id, self.vault["epoch"]))
            return self.next_sequence

    def process_one(self):
        with self.lock:
            with self.connect() as db:
                row = db.execute("SELECT * FROM jobs WHERE status='queued' ORDER BY id LIMIT 1").fetchone()
                if row is None:
                    return False
                sequence = self._reserve_sequence()
                db.execute("UPDATE jobs SET status='running',sequence=? WHERE id=?", (sequence, row["id"]))
            try:
                content = (self.spool / f"{row['id']}.input").read_bytes()
                blob = seal(self._key, self._prefix, sequence, content)
                self._write_object(row["id"], blob)
                (self.spool / f"{row['id']}.input").unlink(missing_ok=True)
                with self.connect() as db:
                    db.execute("UPDATE jobs SET status='completed',completed_at=strftime('%s','now') WHERE id=?", (row["id"],))
                    db.execute("INSERT INTO worker_events(kind,job_id,epoch,created_at) VALUES ('job.completed',?,?,strftime('%s','now'))",
                               (row["id"], self.vault["epoch"]))
            except Exception:
                with self.connect() as db:
                    db.execute("UPDATE jobs SET status='failed' WHERE id=?", (row["id"],))
                    db.execute("INSERT INTO worker_events(kind,job_id,epoch,created_at) VALUES ('job.failed',?,?,strftime('%s','now'))",
                               (row["id"], self.vault["epoch"]))
                (self.spool / f"{row['id']}.input").unlink(missing_ok=True)
            return True


class Worker:
    def __init__(self, state: State):
        self.state = state
        self.stop_requested = threading.Event()
        self.thread = threading.Thread(target=self._run, name="backup-worker", daemon=True)
        self.thread.start()

    def _run(self):
        while not self.stop_requested.is_set():
            if self.state.process_one():
                continue
            self.state.changed.wait(0.5)
            self.state.changed.clear()

    def stop(self):
        self.stop_requested.set()
        self.state.changed.set()
        self.thread.join(timeout=2)
        if self.thread.is_alive():
            raise RuntimeError("worker failed to stop")
        if not self.state._process_lock.closed:
            fcntl.flock(self.state._process_lock, fcntl.LOCK_UN)
            self.state._process_lock.close()
