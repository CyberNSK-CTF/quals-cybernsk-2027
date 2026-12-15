import argparse
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Lock, Thread
from urllib.parse import parse_qs, urlsplit

from flag_image import render_flag_png


PUBLIC = Path(__file__).with_name("public")
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/en": ("index.html", "text/html; charset=utf-8"),
    "/en/": ("index.html", "text/html; charset=utf-8"),
    "/ui.css": ("ui.css", "text/css; charset=utf-8"),
    "/ui.min.js": ("ui.min.js", "text/javascript; charset=utf-8"),
    "/studio.js": ("studio.js", "text/javascript; charset=utf-8"),
    "/top-players": ("top-players.html", "text/html; charset=utf-8"),
    "/top-players/": ("top-players.html", "text/html; charset=utf-8"),
    "/top-players.js": ("top-players.js", "text/javascript; charset=utf-8"),
}
ASSETS = PUBLIC / "assets"
ASSET_TYPES = {
    ".avif": "image/avif",
    ".ico": "image/x-icon",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
}
COOKIE = "upgrade_session"
ROUND_SECONDS = 7
CREATOR_ROUND_SECONDS = 12
FAST_ROUND_SECONDS = 1.5
STARTING_BALANCE_CENTS = 50000
SESSION_SECONDS = 30 * 24 * 60 * 60
CHANCE_FACTOR = 103
MIN_CHANCE_PERCENT = 0.01
MAX_CHANCE_PERCENT = 80
FLAG_ITEM_ID = "flag"
CREATOR_ROLES = {"youtuber"}
PREVIOUS_ROLE = {"youtuber": "player"}


@dataclass(frozen=True)
class Skin:
    id: str
    name: str
    condition: str
    price_cents: int
    rarity: str

    def snapshot(self, instance_id=None):
        return {
            "id": instance_id or self.id,
            "skin_id": self.id,
            "name": self.name,
            "condition": self.condition,
            "price_cents": self.price_cents,
            "rarity": self.rarity,
        }


STARTING_SKINS = (
    Skin("ak47-redline", "AK-47 | Redline", "FT", 2100, "classified"),
    Skin("awp-atheris", "AWP | Atheris", "MW", 550, "restricted"),
    Skin("usp-cortex", "USP-S | Cortex", "FT", 510, "classified"),
    Skin("deagle-light-rail", "Desert Eagle | Light Rail", "FN", 265, "restricted"),
    Skin("glock-moonrise", "Glock-18 | Moonrise", "FT", 125, "restricted"),
    Skin("mp9-food-chain", "MP9 | Food Chain", "FT", 375, "classified"),
    Skin("mac10-neon-rider", "MAC-10 | Neon Rider", "FT", 1450, "covert"),
    Skin("m4a1-night-terror", "M4A1-S | Night Terror", "FT", 165, "restricted"),
)
CATALOG = {
    skin.id: skin
    for skin in (
        Skin("m4a1-decimator", "M4A1-S | Decimator", "MW", 3280, "classified"),
        Skin("mp9-mount-fuji", "MP9 | Mount Fuji", "FT", 490, "restricted"),
        Skin("p90-facility-negative", "P90 | Facility Negative", "MW", 650, "restricted"),
        Skin("mac10-oceanic", "MAC-10 | Oceanic", "FT", 340, "restricted"),
        Skin("r8-grip", "R8 Revolver | Grip", "FN", 980, "restricted"),
        Skin("glock-gold-toof", "Glock-18 | Gold Toof", "FT", 3050, "classified"),
        Skin("usp-s-silent-shot", "USP-S | Silent Shot", "FT", 1600, "classified"),
        Skin("m4a4-hellish", "M4A4 | Hellish", "MW", 3190, "classified"),
        Skin("awp-fever-dream", "AWP | Fever Dream", "FT", 1960, "classified"),
        Skin("ak47-point-disarray", "AK-47 | Point Disarray", "FT", 1410, "classified"),
        Skin("ak47-ice-coaled", "AK-47 | Ice Coaled", "BS", 800, "restricted"),
        Skin("deagle-starcade", "Desert Eagle | Starcade", "WW", 4000, "classified"),
        Skin("galil-tuxedo", "Galil AR | Tuxedo", "FN", 780, "restricted"),
        Skin("m4a1-leaded-glass", "M4A1-S | Leaded Glass", "FT", 2800, "classified"),
        Skin("ak47-asiimov", "AK-47 | Asiimov", "FT", 4970, "covert"),
        Skin("awp-pop-awp", "AWP | POP AWP", "WW", 590, "restricted"),
        Skin("usp-s-printstream", "USP-S | Printstream", "BS", 3010, "covert"),
        Skin("five-seven-angry-mob", "Five-SeveN | Angry Mob", "MW", 1210, "classified"),
        Skin("m4a4-temukau", "M4A4 | Temukau", "FT", 7200, "covert"),
        Skin("awp-chromatic-aberration", "AWP | Chromatic Aberration", "FN", 1550, "classified"),
        Skin("ak47-nouveau-rouge", "AK-47 | Nouveau Rouge", "FT", 1010, "restricted"),
        Skin("galil-cerberus", "Galil AR | Cerberus", "MW", 1850, "classified"),
        Skin("m4a1-control-panel", "M4A1-S | Control Panel", "FT", 6750, "covert"),
        Skin("awp-neo-noir", "AWP | Neo-Noir", "MW", 3900, "covert"),
        Skin("desert-eagle-code-red", "Desert Eagle | Code Red", "FT", 5600, "covert"),
        Skin("shadow-daggers-lore", "★ Shadow Daggers | Lore", "FT", 56500, "rare"),
        Skin("bowie-knife-bright-water", "★ Bowie Knife | Bright Water", "FT", 60800, "rare"),
        Skin("kukri-forest-ddpat", "★ Kukri Knife | Forest DDPAT", "FT", 42900, "rare"),
        Skin("falchion-freehand", "★ Falchion Knife | Freehand", "FT", 77100, "rare"),
        Skin("flip-knife-autotronic", "★ Flip Knife | Autotronic", "MW", 268000, "rare"),
        Skin("stiletto-blue-steel", "★ Stiletto Knife | Blue Steel", "FT", 257000, "rare"),
        Skin("sport-gloves-pandoras-box", "★ Sport Gloves | Pandora's Box", "FT", 892000, "rare"),
        Skin("awp-hyper-beast", "AWP | Hyper Beast", "FT", 4830, "covert"),
        Skin("ak47-neon-rider", "AK-47 | Neon Rider", "FT", 6120, "covert"),
        Skin("deagle-printstream", "Desert Eagle | Printstream", "FT", 7275, "covert"),
        Skin("m4a1-printstream", "M4A1-S | Printstream", "FT", 16400, "covert"),
        Skin("ak47-vulcan", "AK-47 | Vulcan", "FT", 51200, "covert"),
        Skin("bayonet-doppler", "★ Bayonet | Doppler", "FN", 88400, "rare"),
        Skin("karambit-doppler", "★ Karambit | Doppler", "FN", 189900, "rare"),
        Skin("butterfly-fade", "★ Butterfly Knife | Fade", "FN", 247500, "rare"),
        Skin(FLAG_ITEM_ID, "flag", "", 1_000_000_000, "rare"),
    )
}
CATALOG_SNAPSHOT = [skin.snapshot() for skin in CATALOG.values()]
ODDS = {
    "multiplier": CHANCE_FACTOR / 100,
    "min_percent": MIN_CHANCE_PERCENT,
    "max_percent": MAX_CHANCE_PERCENT,
}


def starting_inventory():
    return {skin.id: skin for skin in STARTING_SKINS}


def etag():
    return '"' + secrets.token_hex(12) + '"'


def outcome_angle(chance_percent, won, sponsored, fraction):
    half_arc = chance_percent * 1.8
    if won:
        return (fraction * 2 - 1) * half_arc
    return half_arc + fraction * (360 - half_arc * 2)


@dataclass
class Approval:
    subject: str
    role: str
    revision: str = field(default_factory=etag)


@dataclass
class Round:
    source_ids: tuple[str, ...]
    target: Skin
    balance_cents: int
    stake_cents: int
    closes: float
    duration_ms: int
    creator: bool
    id: str = field(default_factory=lambda: secrets.token_urlsafe(12))
    sponsored: bool = False
    input_nonce: str = field(default_factory=lambda: secrets.token_urlsafe(24))
    input_progress: int = 0
    secret: tuple[str, ...] = field(default_factory=lambda: tuple(
        "Key" + secrets.choice("ABCDEFGHIJKLMNOPQRSTUVWXYZ") for _ in range(secrets.randbelow(5) + 4)
    ))
    attempt: list[str] = field(default_factory=list)

    @property
    def displayed_chance(self):
        return self.stake_cents * CHANCE_FACTOR / self.target.price_cents

    def details(self):
        return {
            "id": self.id,
            "source_ids": self.source_ids,
            "target_id": self.target.id,
            "balance_cents": self.balance_cents,
            "stake_cents": self.stake_cents,
            "chance_percent": round(self.displayed_chance, 2),
            "duration_ms": self.duration_ms,
            "sponsored": self.sponsored,
        }

    def snapshot(self):
        remaining = max(0, self.closes - time.time())
        return {
            **self.details(),
            "remaining_ms": int(remaining * 1000),
            "input_nonce": self.input_nonce,
        }

    def accept_input(self, key):
        self.attempt.append(key)
        self.input_progress = len(self.attempt)
        self.input_nonce = secrets.token_urlsafe(24)
        self.sponsored = self.input_progress == len(self.secret) and tuple(self.attempt) == self.secret

    def wins(self):
        if self.target.id == FLAG_ITEM_ID:
            return self.creator and self.sponsored and self.input_progress == len(self.secret)
        if self.sponsored:
            return True
        sample_size = self.target.price_cents * 100
        threshold = self.stake_cents * CHANCE_FACTOR
        return secrets.randbelow(sample_size) < threshold

    def landing_angle(self, won):
        fraction = (secrets.randbelow(1_000_000_000) + 0.5) / 1_000_000_000
        return outcome_angle(self.displayed_chance, won, self.sponsored, fraction)


@dataclass
class Player:
    username: str = ""
    role: str = "player"
    revision: str = field(default_factory=etag)
    round: Round | None = None
    result: str | None = None
    sponsored_receipt: bool = False
    inventory: dict[str, Skin] = field(default_factory=starting_inventory)
    balance_cents: int = STARTING_BALANCE_CENTS
    last_upgrade: dict | None = None

    def snapshot(self):
        return {
            "authenticated": bool(self.username),
            "username": self.username or None,
            "role": self.role,
            "round": self.round.snapshot() if self.round else None,
            "result": self.result,
            "sponsor_card": "/api/creators/backstage" if self.sponsored_receipt else None,
            "flag_image_url": None,
            "inventory": [skin.snapshot(item_id) for item_id, skin in self.inventory.items()],
            "catalog": CATALOG_SNAPSHOT,
            "balance_cents": self.balance_cents,
            "odds": ODDS,
            "last_upgrade": self.last_upgrade,
        }

    def serialize(self):
        state = asdict(self)
        del state["username"]
        return json.dumps(state, ensure_ascii=False)

    @classmethod
    def restore(cls, username, serialized):
        state = json.loads(serialized)
        state.pop("flag_reward", None)
        if state.get("role") == "partner":
            state["role"] = "player"
        state["inventory"] = {item_id: Skin(**skin) for item_id, skin in state["inventory"].items()}
        if state["round"]:
            state["round"]["target"] = Skin(**state["round"]["target"])
            state["round"]["source_ids"] = tuple(state["round"]["source_ids"])
            if not state["round"].get("secret"):
                state["round"]["secret"] = ["Key" + secrets.choice("ABCDEFGHIJKLMNOPQRSTUVWXYZ") for _ in range(secrets.randbelow(5) + 4)]
                state["round"]["input_progress"] = 0
                state["round"]["sponsored"] = False
            state["round"]["secret"] = tuple(state["round"]["secret"])
            state["round"] = Round(**state["round"])
        result = state["last_upgrade"]
        if result and "stop_angle" not in result:
            digest = hashlib.sha256(result["id"].encode("utf-8")).digest()
            fraction = (int.from_bytes(digest[:6], "big") + 0.5) / (1 << 48)
            result["stop_angle"] = outcome_angle(
                result["chance_percent"], result["won"], result["sponsored"], fraction
            )
        return cls(username=username, **state)

    def start(self, data):
        if self.round:
            return 409, {"error": "An upgrade is already spinning."}
        if not data:
            data = {"source_ids": ["ak47-redline"], "target_id": "karambit-doppler"}
        source_ids = data.get("source_ids")
        target_id = data.get("target_id")
        balance_cents = data.get("balance_cents", 0)
        fast = data.get("fast", False)
        if type(balance_cents) is not int or not 0 <= balance_cents <= self.balance_cents:
            return 400, {"error": "Invalid balance amount."}
        max_items = 5 if balance_cents else 6
        if (
            not isinstance(source_ids, list)
            or not 0 <= len(source_ids) <= max_items
            or any(not isinstance(item_id, str) or item_id not in self.inventory for item_id in source_ids)
            or len(set(source_ids)) != len(source_ids)
        ):
            return 400, {"error": f"Choose up to {max_items} available inventory items."}
        if not source_ids and not balance_cents:
            return 400, {"error": "Choose inventory items or add balance to the upgrade."}
        if any(self.inventory[item_id].id == FLAG_ITEM_ID for item_id in source_ids):
            return 400, {"error": "The flag reward cannot be used as an upgrade stake."}
        if not isinstance(target_id, str) or target_id not in CATALOG:
            return 400, {"error": "Choose one catalog item to receive."}
        if not isinstance(fast, bool):
            return 400, {"error": "Invalid animation speed."}
        if target_id == FLAG_ITEM_ID and self.role == "youtuber" and fast:
            return 400, {"error": "Creator broadcasts use the standard round."}
        stake_cents = sum(self.inventory[item_id].price_cents for item_id in source_ids) + balance_cents
        target = CATALOG[target_id]
        duration = FAST_ROUND_SECONDS if fast else ROUND_SECONDS
        round_ = Round(
            source_ids=tuple(source_ids),
            target=target,
            balance_cents=balance_cents,
            stake_cents=stake_cents,
            closes=time.time() + (CREATOR_ROUND_SECONDS if target.id == FLAG_ITEM_ID and self.role == "youtuber" else duration),
            duration_ms=int((CREATOR_ROUND_SECONDS if target.id == FLAG_ITEM_ID and self.role == "youtuber" else duration) * 1000),
            creator=self.role in CREATOR_ROLES,
        )
        minimum = 0 if target.id == FLAG_ITEM_ID else MIN_CHANCE_PERCENT
        if not minimum < round_.displayed_chance < MAX_CHANCE_PERCENT:
            return 400, {"error": "Choose items with an upgrade chance above 0.01% and below 80%."}
        self.round = round_
        self.result = None
        return 200, self.snapshot()

    def finish(self, round_):
        won = round_.wins()
        for item_id in round_.source_ids:
            del self.inventory[item_id]
        self.balance_cents -= round_.balance_cents
        if won:
            self.inventory[f"{round_.target.id}-{round_.id}"] = round_.target
        self.result = "won" if won else "lost"
        self.sponsored_receipt = self.sponsored_receipt or round_.sponsored
        self.last_upgrade = {**round_.details(), "won": won, "stop_angle": round_.landing_angle(won)}
        self.round = None
        return self.snapshot()


CARDS = {
    "framebyfox": {"name": "FrameByFox", "bio": "Upgrade highlights and Friday streams."},
    "admin": {"name": "Admin", "bio": "Chat moderation and maintenance."},
    "backstage": {"name": "Backstage", "bio": "Broadcast sponsor."},
}


def guest_snapshot():
    return Player(role="guest", inventory={}, balance_cents=0).snapshot()


def password_hash(password, salt):
    return hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)


def token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class UpgradeServer(ThreadingHTTPServer):
    daemon_threads = False

    def __init__(self, address, flag, database=":memory:"):
        super().__init__(address, Handler)
        self.flag_image = render_flag_png(flag)
        self.lock = Lock()
        self.auth_lock = Lock()
        self.auth_busy = False
        self.auth_tokens = 8.0
        self.auth_updated = time.monotonic()
        if str(database) != ":memory:":
            Path(database).resolve().parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(database), check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.execute("PRAGMA busy_timeout = 5000")
        self.db.execute("PRAGMA journal_mode = WAL")
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS accounts (
                id INTEGER PRIMARY KEY,
                username TEXT NOT NULL,
                username_key TEXT NOT NULL UNIQUE,
                password_salt BLOB NOT NULL,
                password_hash BLOB NOT NULL,
                state TEXT NOT NULL,
                round_closes REAL,
                created_at REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS accounts_round_closes ON accounts(round_closes);
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                expires_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS upgrades (
                id TEXT PRIMARY KEY,
                account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                won INTEGER NOT NULL,
                finished_at REAL NOT NULL,
                feed_json TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS upgrades_feed ON upgrades(won, finished_at DESC);
            CREATE TABLE IF NOT EXISTS purchases (
                account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                request_id TEXT NOT NULL,
                skin_id TEXT NOT NULL,
                item_id TEXT NOT NULL,
                price_cents INTEGER NOT NULL,
                PRIMARY KEY (account_id, request_id)
            );
            CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS broadcasts (
                id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, owner_account_id INTEGER,
                round_id TEXT, lease_until REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS used_passes (jti TEXT PRIMARY KEY, expires_at REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS rewards (
                round_id TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                token_hash TEXT NOT NULL UNIQUE, token TEXT NOT NULL, expires_at REAL NOT NULL,
                used INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS creator_applications (
                id TEXT PRIMARY KEY,
                account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                channel_id TEXT NOT NULL,
                program TEXT NOT NULL,
                content_revision INTEGER NOT NULL,
                state_version INTEGER NOT NULL,
                context_digest TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS creator_applications_owner ON creator_applications(account_id, updated_at DESC);
            CREATE TABLE IF NOT EXISTS creator_proofs (
                id TEXT PRIMARY KEY,
                application_id TEXT NOT NULL REFERENCES creator_applications(id) ON DELETE CASCADE,
                content_revision INTEGER NOT NULL,
                token TEXT NOT NULL,
                token_hash TEXT NOT NULL,
                jti TEXT NOT NULL,
                signed_purpose TEXT NOT NULL,
                relation TEXT NOT NULL,
                normalized_kind TEXT NOT NULL,
                adapter_version INTEGER NOT NULL,
                updated_at REAL NOT NULL,
                UNIQUE(application_id, token_hash)
            );
            CREATE TABLE IF NOT EXISTS proof_consumptions (
                jti TEXT PRIMARY KEY,
                application_id TEXT NOT NULL REFERENCES creator_applications(id) ON DELETE CASCADE,
                account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                consumed_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS creator_audit (
                id INTEGER PRIMARY KEY,
                application_id TEXT NOT NULL REFERENCES creator_applications(id) ON DELETE CASCADE,
                account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                event TEXT NOT NULL,
                details_json TEXT NOT NULL,
                created_at REAL NOT NULL
            );
        """)
        key = self.db.execute("SELECT value FROM settings WHERE key = 'broadcast_hmac'").fetchone()
        if key is None:
            self.hmac_secret = secrets.token_bytes(32)
            self.db.execute("INSERT INTO settings (key, value) VALUES ('broadcast_hmac', ?)", (self.hmac_secret,))
        else:
            self.hmac_secret = bytes(key[0])
        legacy = self.db.execute("SELECT value FROM settings WHERE key = 'legacy_broadcast_hmac'").fetchone()
        if legacy is None:
            self.legacy_hmac_secret = secrets.token_bytes(32)
            self.db.execute("INSERT INTO settings (key, value) VALUES ('legacy_broadcast_hmac', ?)", (self.legacy_hmac_secret,))
        else:
            self.legacy_hmac_secret = bytes(legacy[0])
        self.approvals = {slug: Approval(slug, role) for slug, role in (("framebyfox", "youtuber"), ("admin", "admin"), ("backstage", "partner"))}
        self.db.execute("INSERT OR IGNORE INTO broadcasts (id, channel_id, owner_account_id, round_id, lease_until) VALUES ('framebyfox-live', 'framebyfox', NULL, NULL, ?)", (time.time() + 10**9,))
        self.stopping = Event()
        self.settler = Thread(target=self.settlement_loop, daemon=True)
        self.settler.start()

    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                yield
                self.db.commit()
            except BaseException:
                self.db.rollback()
                raise

    def account(self, token):
        if not token:
            return None, None
        row = self.db.execute(
            "SELECT a.id, a.username, a.state FROM sessions s JOIN accounts a ON a.id = s.account_id "
            "WHERE s.token_hash = ? AND s.expires_at > ?",
            (token_hash(token), time.time()),
        ).fetchone()
        if row is None:
            return None, None
        return row["id"], Player.restore(row["username"], row["state"])

    def save_player(self, account_id, player):
        self.db.execute(
            "UPDATE accounts SET state = ?, round_closes = ? WHERE id = ?",
            (player.serialize(), player.round.closes if player.round else None, account_id),
        )

    def settle_due(self):
        now = time.time()
        rows = self.db.execute(
            "SELECT id, username, state FROM accounts WHERE round_closes <= ?", (now,)
        ).fetchall()
        for row in rows:
            player = Player.restore(row["username"], row["state"])
            round_ = player.round
            player.finish(round_)
            if player.result == "won" and round_.target.id == FLAG_ITEM_ID and round_.creator and round_.sponsored:
                reward_token = secrets.token_urlsafe(32)
                self.db.execute("INSERT OR IGNORE INTO rewards (round_id, account_id, token_hash, token, expires_at) VALUES (?, ?, ?, ?, ?)",
                                (round_.id, row["id"], token_hash(reward_token), reward_token, now + 600))
            finished_at = now
            feed = {
                **round_.target.snapshot(),
                "id": round_.id,
                "username": player.username,
                "chance_percent": player.last_upgrade["chance_percent"],
                "timestamp": datetime.fromtimestamp(finished_at, timezone.utc).isoformat().replace("+00:00", "Z"),
                "sponsored": round_.sponsored,
            }
            self.db.execute(
                "INSERT INTO upgrades (id, account_id, won, finished_at, feed_json) VALUES (?, ?, ?, ?, ?)",
                (round_.id, row["id"], int(player.result == "won"), finished_at, json.dumps(feed, ensure_ascii=False)),
            )
            self.save_player(row["id"], player)

    def settlement_loop(self):
        while not self.stopping.wait(0.2):
            try:
                with self.transaction():
                    self.settle_due()
            except sqlite3.OperationalError as error:
                print(f"Settlement retry: {error}", flush=True)

    def server_close(self):
        if hasattr(self, "stopping"):
            self.stopping.set()
            self.settler.join(timeout=2)
        super().server_close()
        if hasattr(self, "db"):
            self.db.close()

    def feed(self):
        wins = self.db.execute(
            "SELECT feed_json FROM upgrades WHERE won = 1 ORDER BY finished_at DESC, rowid DESC LIMIT 30"
        ).fetchall()
        total = self.db.execute("SELECT COUNT(*) FROM upgrades").fetchone()[0]
        return {"wins": [json.loads(row["feed_json"]) for row in wins], "total_upgrades": total}

    def leaderboard(self):
        rows = self.db.execute(
            "SELECT a.username, u.feed_json FROM upgrades u JOIN accounts a ON a.id = u.account_id "
            "WHERE u.won = 1"
        ).fetchall()
        totals = {}
        for row in rows:
            feed = json.loads(row["feed_json"])
            totals[row["username"]] = totals.get(row["username"], 0) + int(feed["price_cents"])
        players = sorted(totals.items(), key=lambda entry: (-entry[1], entry[0].casefold()))[:50]
        return {"players": [{"rank": index, "username": username, "total_won_cents": total}
                            for index, (username, total) in enumerate(players, 1)]}

    def sign_payload(self, payload, key=None):
        raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
        encoded = __import__("base64").urlsafe_b64encode(raw).rstrip(b"=").decode()
        signature = hmac.new(key or self.hmac_secret, encoded.encode(), hashlib.sha256).hexdigest()
        return encoded + "." + signature

    def verify_payload(self, token):
        try:
            encoded, signature = token.split(".", 1)
            expected = hmac.new(self.hmac_secret, encoded.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(signature, expected): return None
            raw = __import__("base64").urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4))
            payload = json.loads(raw)
            return payload if isinstance(payload, dict) else None
        except (ValueError, TypeError, json.JSONDecodeError):
            return None

    def application_etag(self, account_id, application):
        message = json.dumps(
            ["creator-application", application["id"], account_id,
             application["state_version"], application["content_revision"]],
            separators=(",", ":"),
        ).encode()
        digest = hmac.new(self.hmac_secret, message, hashlib.sha256).hexdigest()
        return '"' + digest + '"'

    @staticmethod
    def application_digest(application_id, account_id, channel_id, program, content_revision):
        payload = json.dumps(
            [application_id, account_id, channel_id, program, content_revision],
            separators=(",", ":"),
        ).encode()
        return hashlib.sha256(payload).hexdigest()

    def application_summary(self, application):
        return {
            "id": application["id"], "channel_id": application["channel_id"],
            "program": application["program"], "content_revision": application["content_revision"],
            "state_version": application["state_version"], "status": application["status"],
        }

    @staticmethod
    def application_integration_links(application):
        base = "/api/creator/applications/" + application["id"]
        return {"Link": (
            f'<{base}/export?version=1>; rel="alternate"; title="Legacy export", '
            f'<{base}/imports/preview>; rel="preview", '
            f'<{base}/imports>; rel="import"'
        )}

    def application_for_owner(self, account_id, application_id):
        row = self.db.execute(
            "SELECT * FROM creator_applications WHERE id = ? AND account_id = ?", (application_id, account_id)
        ).fetchone()
        return row

    def current_application(self, account_id):
        return self.db.execute(
            "SELECT * FROM creator_applications WHERE account_id = ? AND status != 'approved' "
            "ORDER BY updated_at DESC LIMIT 1", (account_id,)
        ).fetchone()

    def audit_application(self, application_id, account_id, event, details=None):
        self.db.execute(
            "INSERT INTO creator_audit (application_id, account_id, event, details_json, created_at) VALUES (?, ?, ?, ?, ?)",
            (application_id, account_id, event, json.dumps(details or {}, separators=(",", ":")), time.time()),
        )

    def create_application(self, account_id):
        application_id = secrets.token_urlsafe(12)
        revision = 1
        digest = self.application_digest(application_id, account_id, "framebyfox", "creator", revision)
        now = time.time()
        self.db.execute(
            "INSERT INTO creator_applications "
            "(id, account_id, channel_id, program, content_revision, state_version, context_digest, status, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)",
            (application_id, account_id, "framebyfox", "creator", revision, 1, digest, now, now),
        )
        self.audit_application(application_id, account_id, "created")
        return self.application_for_owner(account_id, application_id)

    def issue_attendance_proof(self, account_id, application):
        payload = {
            "v": 2, "iss": "upgrade-lab", "aud": "creator-program", "sub": account_id,
            "application_id": application["id"], "application_revision": application["content_revision"],
            "context_digest": application["context_digest"], "channel_id": application["channel_id"],
            "purpose": "viewer_attendance", "jti": secrets.token_urlsafe(18),
        }
        token = self.sign_payload(payload)
        now = time.time()
        self.db.execute(
            "INSERT INTO creator_proofs (id, application_id, content_revision, token, token_hash, jti, signed_purpose, relation, normalized_kind, adapter_version, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, 'attendance', 'attendance', 2, ?)",
            (secrets.token_urlsafe(12), application["id"], application["content_revision"], token,
             token_hash(token), payload["jti"], payload["purpose"], now),
        )
        self.audit_application(application["id"], account_id, "attendance_recorded")

    def verify_application_proof(self, token, account_id, application):
        claims = self.verify_payload(token)
        if not claims or not isinstance(claims.get("jti"), str):
            return None
        required = {
            "v": 2, "iss": "upgrade-lab", "aud": "creator-program", "sub": account_id,
            "application_id": application["id"], "application_revision": application["content_revision"],
            "context_digest": application["context_digest"], "channel_id": application["channel_id"],
        }
        if any(claims.get(key) != value for key, value in required.items()):
            return None
        if claims.get("purpose") not in {"viewer_attendance", "creator_endorsement"}:
            return None
        if self.db.execute("SELECT 1 FROM proof_consumptions WHERE jti = ?", (claims["jti"],)).fetchone():
            return None
        return claims

    @staticmethod
    def parse_creator_package(data):
        if not isinstance(data, dict) or set(data) - {"format", "version", "application", "documents", "links", "proofs"}:
            return None
        if data.get("format") != "upgrader.creator-application" or data.get("version") not in {1, 2}:
            return None
        application = data.get("application")
        if not isinstance(application, dict) or set(application) != {"id", "revision", "context_digest"}:
            return None
        if not isinstance(application["id"], str) or type(application["revision"]) is not int or not isinstance(application["context_digest"], str):
            return None
        if data["version"] == 1:
            documents, links = data.get("documents"), data.get("links")
            if not isinstance(documents, list) or not isinstance(links, list) or not 1 <= len(documents) <= 16 or len(links) != 1:
                return None
            doc = documents[0] if len(documents) == 1 else None
            link = links[0]
            if (not isinstance(doc, dict) or set(doc) != {"ref", "credential"} or not isinstance(doc.get("ref"), str)
                    or not isinstance(doc.get("credential"), str) or not isinstance(link, dict)
                    or set(link) != {"relation", "document_ref"} or link.get("document_ref") != doc["ref"]
                    or link.get("relation") not in {"attendance", "channel_endorsement"}):
                return None
            return {"version": 1, "application": application, "token": doc["credential"], "relation": link["relation"]}
        proofs = data.get("proofs")
        if not isinstance(proofs, list) or len(proofs) != 1 or not isinstance(proofs[0], dict) or set(proofs[0]) != {"credential", "use"}:
            return None
        proof = proofs[0]
        if not isinstance(proof.get("credential"), str) or proof.get("use") not in {"attendance", "channel_endorsement"}:
            return None
        return {"version": 2, "application": application, "token": proof["credential"], "relation": proof["use"]}

    def set_session(self, account_id, previous_token):
        if previous_token:
            self.db.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash(previous_token),))
        self.db.execute("DELETE FROM sessions WHERE expires_at <= ?", (time.time(),))
        token = secrets.token_urlsafe(32)
        self.db.execute(
            "INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)",
            (token_hash(token), account_id, time.time() + SESSION_SECONDS),
        )
        cookie = f"{COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={SESSION_SECONDS}"
        return {"Set-Cookie": cookie}

    def authenticate_limited(self, path, data, previous_token):


        if path == "/api/auth/logout":
            return self.authenticate(path, data, previous_token)
        with self.auth_lock:
            now = time.monotonic()
            self.auth_tokens = min(8.0, self.auth_tokens + (now - self.auth_updated) * 2)
            self.auth_updated = now
            if self.auth_busy or self.auth_tokens < 1:
                return 429, {"error": "Too many sign-in attempts. Try again shortly."}, {"Retry-After": "1"}
            self.auth_tokens -= 1
            self.auth_busy = True
        try:
            return self.authenticate(path, data, previous_token)
        finally:
            with self.auth_lock:
                self.auth_busy = False

    def authenticate(self, path, data, previous_token):
        if path == "/api/auth/logout":
            with self.transaction():
                if previous_token:
                    self.db.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash(previous_token),))
            headers = {"Set-Cookie": f"{COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"}
            return 200, guest_snapshot(), headers

        username, password = data.get("username"), data.get("password")
        if not isinstance(username, str) or not re.fullmatch(r"[A-Za-z0-9_-]{3,24}", username):
            return 400, {"error": "Use 3–24 letters, numbers, underscores or hyphens for your username."}, {}
        if not isinstance(password, str) or not 8 <= len(password) <= 128:
            return 400, {"error": "Your password must contain 8–128 characters."}, {}
        username_key = username.casefold()
        if path == "/api/auth/register":
            salt = secrets.token_bytes(16)
            digest = password_hash(password, salt)
            with self.transaction():
                if self.db.execute("SELECT id FROM accounts WHERE username_key = ?", (username_key,)).fetchone():
                    return 409, {"error": "That username is already registered."}, {}
                player = Player(username=username)
                cursor = self.db.execute(
                    "INSERT INTO accounts "
                    "(username, username_key, password_salt, password_hash, state, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (username, username_key, salt, digest, player.serialize(), time.time()),
                )
                headers = self.set_session(cursor.lastrowid, previous_token)
            return 200, player.snapshot(), headers

        with self.transaction():
            credentials = self.db.execute(
                "SELECT id, password_salt, password_hash FROM accounts WHERE username_key = ?", (username_key,)
            ).fetchone()
        salt = credentials["password_salt"] if credentials else bytes(16)
        digest = password_hash(password, salt)
        expected = credentials["password_hash"] if credentials else bytes(32)
        if not hmac.compare_digest(digest, expected) or credentials is None:
            return 401, {"error": "Incorrect username or password."}, {}
        with self.transaction():
            self.settle_due()
            row = self.db.execute("SELECT username, state FROM accounts WHERE id = ?", (credentials["id"],)).fetchone()
            player = Player.restore(row["username"], row["state"])
            headers = self.set_session(credentials["id"], previous_token)
        return 200, player.snapshot(), headers


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def send_data(self, status, data, content_type, headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def send_json(self, status, payload, headers=None):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_data(status, data, "application/json; charset=utf-8", headers)

    def player_id(self):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except CookieError:
            return None
        value = cookie.get(COOKIE)
        return value.value if value else None

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in STATIC:
            if path == "/studio.js":
                with self.server.transaction():
                    self.server.settle_due()
                    account_id, player = self.server.account(self.player_id())
                    allowed = player and self.server.db.execute("SELECT 1 FROM broadcasts WHERE owner_account_id = ? AND lease_until > ?", (account_id, time.time())).fetchone()
                if not allowed:
                    self.send_json(404, {"error": "Resource unavailable."})
                    return
            filename, media_type = STATIC[path]
            self.send_data(200, (PUBLIC / filename).read_bytes(), media_type)
            return
        if path.startswith("/assets/"):
            self.read_asset(path.removeprefix("/assets/"))
            return
        reward_match = re.fullmatch(r"/api/reward/([A-Za-z0-9_-]+)/([A-Za-z0-9_-]+)\.png", path)
        if reward_match:
            self.read_flag_reward(*reward_match.groups())
            return

        with self.server.transaction():
            self.server.settle_due()
            _, player = self.server.account(self.player_id())
            status, payload, headers = self.read_api(path, player)
        self.send_json(status, payload, headers)

    do_HEAD = do_GET

    def read_flag_reward(self, round_id, token):
        with self.server.transaction():
            account_id, player = self.server.account(self.player_id())
            row = self.server.db.execute("SELECT account_id, token_hash, expires_at, used FROM rewards WHERE round_id = ?", (round_id,)).fetchone()
            valid = (self.command != "HEAD" and player and row and row["account_id"] == account_id
                     and row["expires_at"] > time.time() and not row["used"]
                     and hmac.compare_digest(row["token_hash"], token_hash(token)))
            if valid:
                self.server.db.execute("UPDATE rewards SET used = 1 WHERE round_id = ? AND used = 0", (round_id,))
        if valid:
            self.send_data(200, self.server.flag_image, "image/png")
        else:
            self.send_json(404, {"error": "Reward unavailable."})

    def read_asset(self, name):
        asset = (ASSETS / name).resolve()
        media_type = ASSET_TYPES.get(asset.suffix.lower())
        if asset.parent != ASSETS.resolve() or not media_type or not asset.is_file():
            self.send_json(404, {"error": "Asset not found."})
            return
        self.send_data(200, asset.read_bytes(), media_type)

    def read_api(self, path, player):
        if path == "/api/session":
            return 200, player.snapshot() if player else guest_snapshot(), {}
        if path == "/api/feed":
            return 200, self.server.feed(), {}
        if path == "/api/leaderboard":
            return 200, self.server.leaderboard(), {}

        if path.startswith("/api/creators/"):
            slug = path.removeprefix("/api/creators/")
            if slug not in CARDS:
                return 404, {"error": "Creator card not found."}, {}
            if slug == "backstage" and not (player and player.sponsored_receipt):
                return 404, {"error": "Creator card not found."}, {}
            approval = self.server.approvals[slug]
            digest = hmac.new(self.server.hmac_secret, f"card:{slug}:{approval.revision}".encode(), hashlib.sha256).hexdigest()
            return 200, CARDS[slug], {"ETag": '"' + digest + '"'}

        if player is None:
            return 401, {"error": "Sign in to continue."}, {}
        account_id, _ = self.server.account(self.player_id())
        if path == "/api/creator/application":
            return 410, {"error": "Resource unavailable."}, {}
        match = re.fullmatch(r"/api/broadcasts/([A-Za-z0-9_-]+)/join", path)
        if match:
            broadcast = self.server.db.execute("SELECT id, channel_id, lease_until FROM broadcasts WHERE id = ? AND lease_until > ?", (match.group(1), time.time())).fetchone()
            if not player or not broadcast:
                return 404, {"error": "Broadcast unavailable."}, {}
            payload = {"sub": account_id, "channel_id": broadcast["channel_id"], "purpose": "legacy_viewer",
                       "jti": secrets.token_urlsafe(18)}
            return 200, {"pass": self.server.sign_payload(payload, self.server.legacy_hmac_secret)}, {}
        if path == "/api/creator/applications/current":
            application = self.server.current_application(account_id)
            if not application:
                return 404, {"error": "Resource unavailable."}, {}
            return 200, self.server.application_summary(application), {
                "ETag": self.server.application_etag(account_id, application),
                **self.server.application_integration_links(application),
            }
        match = re.fullmatch(r"/api/creator/applications/([A-Za-z0-9_-]+)(?:/(export|audit))?", path)
        if match:
            application = self.server.application_for_owner(account_id, match.group(1))
            if not application:
                return 404, {"error": "Resource unavailable."}, {}
            action = match.group(2)
            if not action:
                return 200, self.server.application_summary(application), {
                    "ETag": self.server.application_etag(account_id, application),
                    **self.server.application_integration_links(application),
                }
            if action == "audit":
                rows = self.server.db.execute(
                    "SELECT event, created_at FROM creator_audit WHERE application_id = ? AND account_id = ? ORDER BY id",
                    (application["id"], account_id),
                ).fetchall()
                return 200, {"events": [{"event": row["event"], "created_at": row["created_at"]} for row in rows]}, {}
            version = parse_qs(urlsplit(self.path).query).get("version", ["1"])[0]
            if version not in {"1", "2"}:
                return 400, {"error": "Resource unavailable."}, {}
            proof = self.server.db.execute(
                "SELECT token FROM creator_proofs WHERE application_id = ? AND content_revision = ? "
                "ORDER BY updated_at DESC LIMIT 1", (application["id"], application["content_revision"]),
            ).fetchone()
            if not proof:
                return 409, {"error": "Resource unavailable."}, {}
            base = {"id": application["id"], "revision": application["content_revision"], "context_digest": application["context_digest"]}
            if version == "1":
                return 200, {"format": "upgrader.creator-application", "version": 1, "application": base,
                             "documents": [{"ref": "attendance-1", "credential": proof["token"]}],
                             "links": [{"relation": "attendance", "document_ref": "attendance-1"}]}, {}
            return 200, {"format": "upgrader.creator-application", "version": 2, "application": base,
                         "proofs": [{"credential": proof["token"], "use": "attendance"}]}, {}
        if path == "/api/studio/round":
            if not player.round:
                return 404, {"error": "Round unavailable."}, {}
            sequence = "-".join(key.removeprefix("Key") for key in player.round.secret)
            round_etag = '"broadcast:' + player.round.id + ':' + sequence + '"'
            return 200, {"round_id": player.round.id}, {"ETag": round_etag, "Cache-Control": "no-store"}
        return 404, {"error": "Page not found."}, {}

    def do_PATCH(self):
        match = re.fullmatch(r"/api/creator/applications/([A-Za-z0-9_-]+)", urlsplit(self.path).path)
        if not match:
            self.send_json(404, {"error": "Page not found."})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 <= length <= 4096:
                raise ValueError
            data = json.loads(self.rfile.read(length)) if length else {}
            if not isinstance(data, dict):
                raise ValueError
        except (ValueError, UnicodeError):
            self.send_json(400, {"error": "Invalid request body."})
            return
        with self.server.transaction():
            self.server.settle_due()
            account_id, player = self.server.account(self.player_id())
            application = self.server.application_for_owner(account_id, match.group(1)) if player else None
            if not player or not application:
                status, payload, headers = 404, {"error": "Resource unavailable."}, {}
            elif self.headers.get("If-Match") != self.server.application_etag(account_id, application):
                status, payload, headers = 412, {"error": "Resource unavailable."}, {}
            elif set(data) != {"program"} or not isinstance(data["program"], str) or not re.fullmatch(r"[a-z_-]{3,24}", data["program"]):
                status, payload, headers = 400, {"error": "Resource unavailable."}, {}
            else:
                content_revision = application["content_revision"] + 1
                state_version = application["state_version"] + 1
                digest = self.server.application_digest(application["id"], account_id, application["channel_id"], data["program"], content_revision)
                self.server.db.execute(
                    "UPDATE creator_applications SET program = ?, content_revision = ?, state_version = ?, context_digest = ?, updated_at = ? WHERE id = ?",
                    (data["program"], content_revision, state_version, digest, time.time(), application["id"]),
                )
                self.server.db.execute("DELETE FROM creator_proofs WHERE application_id = ?", (application["id"],))
                self.server.audit_application(application["id"], account_id, "content_updated")
                application = self.server.application_for_owner(account_id, application["id"])
                status, payload, headers = 200, self.server.application_summary(application), {"ETag": self.server.application_etag(account_id, application)}
        self.send_json(status, payload, headers)

    def do_POST(self):
        path = urlsplit(self.path).path
        auth_paths = {"/api/auth/register", "/api/auth/login", "/api/auth/logout"}
        creator_post = path == "/api/creator/applications" or path == "/api/broadcasts/framebyfox-live/join" or bool(
            re.fullmatch(r"/api/creator/applications/[A-Za-z0-9_-]+/(imports/preview|imports|endorsements|submit)", path)
        )
        if path not in {"/api/upgrade/start", "/api/upgrade/input", "/api/upgrade/finish", "/api/shop/buy", "/api/inventory/sell", "/api/reset", "/api/studio/heartbeat"} | auth_paths and not creator_post:
            self.send_json(404, {"error": "Page not found."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 <= length <= 4096:
                raise ValueError
            data = json.loads(self.rfile.read(length)) if length else {}
            if not isinstance(data, dict):
                raise ValueError
        except (ValueError, UnicodeError):
            self.send_json(400, {"error": "Invalid request body."})
            return
        if path in auth_paths:
            status, payload, headers = self.server.authenticate_limited(path, data, self.player_id())
            self.send_json(status, payload, headers)
            return
        with self.server.transaction():
            self.server.settle_due()
            account_id, player = self.server.account(self.player_id())
            if creator_post:
                status, payload, headers = self.creator_action(path, account_id, player, data)
            else:
                status, payload = self.play(path, account_id, player, data)
                headers = {}
            if status == 200 and path != "/api/upgrade/finish" and player:
                self.server.save_player(account_id, player)
        self.send_json(status, payload, headers)

    def creator_action(self, path, account_id, player, data):
        if player is None:
            return 401, {"error": "Sign in to continue."}, {}
        if path == "/api/creator/applications":
            if data or player.role != "player":
                return 409, {"error": "Resource unavailable."}, {}
            application = self.server.current_application(account_id) or self.server.create_application(account_id)
            return 200, self.server.application_summary(application), {
                "ETag": self.server.application_etag(account_id, application),
                **self.server.application_integration_links(application),
            }
        if path == "/api/broadcasts/framebyfox-live/join":
            application_id = data.get("application_id")
            application = self.server.application_for_owner(account_id, application_id) if isinstance(application_id, str) else None
            broadcast = self.server.db.execute(
                "SELECT 1 FROM broadcasts WHERE id = 'framebyfox-live' AND lease_until > ?", (time.time(),)
            ).fetchone()
            if not application or application["status"] == "approved" or not broadcast:
                return 404, {"error": "Broadcast unavailable."}, {}
            proof = self.server.db.execute(
                "SELECT 1 FROM creator_proofs WHERE application_id = ? AND content_revision = ? AND signed_purpose = 'viewer_attendance'",
                (application["id"], application["content_revision"]),
            ).fetchone()
            if not proof:
                self.server.issue_attendance_proof(account_id, application)
            return 200, {"connected": True}, {}

        match = re.fullmatch(r"/api/creator/applications/([A-Za-z0-9_-]+)/(imports/preview|imports|endorsements|submit)", path)
        application = self.server.application_for_owner(account_id, match.group(1)) if match else None
        if not application or application["status"] == "approved":
            return 404, {"error": "Resource unavailable."}, {}
        action = match.group(2)
        validator = self.headers.get("If-Match")
        if action == "submit":
            if data or validator != self.server.application_etag(account_id, application):
                return 412, {"error": "Resource unavailable."}, {}
            proof = self.server.db.execute(
                "SELECT * FROM creator_proofs WHERE application_id = ? AND content_revision = ? AND normalized_kind = 'creator_endorsement' "
                "ORDER BY updated_at DESC LIMIT 1", (application["id"], application["content_revision"]),
            ).fetchone()
            claims = self.server.verify_application_proof(proof["token"], account_id, application) if proof else None
            if not claims:
                return 409, {"error": "Evidence could not be accepted."}, {}
            self.server.db.execute(
                "INSERT INTO proof_consumptions (jti, application_id, account_id, consumed_at) VALUES (?, ?, ?, ?)",
                (claims["jti"], application["id"], account_id, time.time()),
            )
            self.server.db.execute(
                "UPDATE creator_applications SET status = 'approved', state_version = state_version + 1, updated_at = ? WHERE id = ?",
                (time.time(), application["id"]),
            )
            self.server.audit_application(application["id"], account_id, "submitted")
            player.role = "youtuber"
            application = self.server.application_for_owner(account_id, application["id"])
            return 200, {"role": player.role, "application": self.server.application_summary(application)}, {"ETag": self.server.application_etag(account_id, application)}

        if validator != self.server.application_etag(account_id, application):
            return 412, {"error": "Resource unavailable."}, {}
        token = data.get("credential")
        if action == "endorsements":
            claims = self.server.verify_application_proof(token, account_id, application) if isinstance(token, str) else None
            if not claims or claims.get("purpose") != "creator_endorsement":
                return 409, {"error": "Evidence could not be accepted."}, {}
            return 200, {"accepted": True}, {}
        package = self.server.parse_creator_package(data.get("package")) if set(data) == {"package"} else None
        if not package or package["application"] != {"id": application["id"], "revision": application["content_revision"], "context_digest": application["context_digest"]}:
            return 400, {"error": "Evidence could not be accepted."}, {}
        claims = self.server.verify_application_proof(package["token"], account_id, application)
        if not claims:
            return 409, {"error": "Evidence could not be accepted."}, {}
        if package["version"] == 2 and claims.get("purpose") != ("creator_endorsement" if package["relation"] == "channel_endorsement" else "viewer_attendance"):
            return 409, {"error": "Evidence could not be accepted."}, {}
        if action == "imports/preview":
            return 200, {"accepted": True, "signature_valid": True, "bindings_valid": True, "selected_relation": package["relation"]}, {}

        normalized_kind = "creator_endorsement" if package["relation"] == "channel_endorsement" else "attendance"
        now = time.time()
        existing_proof = self.server.db.execute(
            "SELECT 1 FROM creator_proofs WHERE application_id = ? AND token_hash = ?",
            (application["id"], token_hash(package["token"])),
        ).fetchone()
        self.server.db.execute(
            "INSERT INTO creator_proofs (id, application_id, content_revision, token, token_hash, jti, signed_purpose, relation, normalized_kind, adapter_version, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(application_id, token_hash) DO UPDATE SET content_revision=excluded.content_revision, jti=excluded.jti, signed_purpose=excluded.signed_purpose, relation=excluded.relation, normalized_kind=excluded.normalized_kind, adapter_version=excluded.adapter_version, updated_at=excluded.updated_at",
            (secrets.token_urlsafe(12), application["id"], application["content_revision"], package["token"], token_hash(package["token"]),
             claims["jti"], claims["purpose"], package["relation"], normalized_kind, package["version"], now),
        )
        self.server.db.execute(
            "UPDATE creator_applications SET state_version = state_version + 1, status = 'imported', updated_at = ? WHERE id = ?",
            (now, application["id"]),
        )
        self.server.audit_application(application["id"], account_id,
                                      "proof_relinked" if existing_proof else "package_imported",
                                      {"version": package["version"]})
        application = self.server.application_for_owner(account_id, application["id"])
        return 200, self.server.application_summary(application), {"ETag": self.server.application_etag(account_id, application)}

    def play(self, path, account_id, player, data):
        if player is None:
            return 401, {"error": "Sign in to continue."}
        if path == "/api/studio/heartbeat":
            row = self.server.db.execute("SELECT id, round_id FROM broadcasts WHERE owner_account_id = ? AND lease_until > ?", (account_id, time.time())).fetchone()
            if not row or not player.round or player.round.id != row["round_id"]:
                return 404, {"error": "Broadcast unavailable."}
            lease = min(time.time() + 8, player.round.closes)
            self.server.db.execute("UPDATE broadcasts SET lease_until = ? WHERE id = ?", (lease, row["id"]))
            return 200, {"active": True, "lease_until": lease}
        if path == "/api/shop/buy":
            return self.buy(account_id, player, data)
        if path == "/api/inventory/sell":
            return self.sell(player, data)
        round_ = player.round
        if path == "/api/upgrade/input" and player.role != "youtuber":

            return 200, player.snapshot()
        if path == "/api/reset":
            if round_:
                return 409, {"error": "Wait for the upgrade to finish before resetting."}
            player.result = None
            player.last_upgrade = None
            return 200, player.snapshot()
        if path == "/api/upgrade/start":
            status, payload = player.start(data)
            if status == 200 and player.round and player.round.target.id == FLAG_ITEM_ID and player.role == "youtuber":
                self.server.db.execute("INSERT INTO broadcasts (id, channel_id, owner_account_id, round_id, lease_until) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET channel_id=excluded.channel_id, owner_account_id=excluded.owner_account_id, round_id=excluded.round_id, lease_until=excluded.lease_until",
                                       (player.round.id, "creator-" + str(account_id), account_id, player.round.id, player.round.closes))
            return status, payload

        round_id = data.get("round_id")
        if path == "/api/upgrade/finish" and isinstance(round_id, str):
            finished = self.server.db.execute(
                "SELECT id FROM upgrades WHERE id = ? AND account_id = ?", (round_id, account_id)
            ).fetchone()
            if finished:
                result = player.snapshot()
                reward = self.server.db.execute("SELECT token FROM rewards WHERE round_id = ? AND account_id = ? AND delivered = 0 AND used = 0 AND expires_at > ?", (round_id, account_id, time.time())).fetchone()
                if reward:
                    self.server.db.execute("UPDATE rewards SET delivered = 1 WHERE round_id = ? AND delivered = 0", (round_id,))
                    result["reward_url"] = f"/api/reward/{round_id}/{reward['token']}.png"
                return 200, result
        if round_ is None:
            return 409, {"error": "No active upgrade with that round ID."}
        if round_id != round_.id:
            return 409, {"error": "No active upgrade with that round ID."}
        before_close = time.time() < round_.closes
        if path == "/api/upgrade/input":
            if not before_close:
                return 409, {"error": "The wheel has stopped."}
            key, nonce = data.get("key"), data.get("nonce")
            if set(data) != {"round_id", "key", "nonce"} or not isinstance(key, str) or not re.fullmatch(r"Key[A-Z]", key):
                return 400, {"error": "Submit one keyboard event."}
            if not isinstance(nonce, str) or not hmac.compare_digest(nonce.encode("utf-8"), round_.input_nonce.encode("ascii")):
                return 409, {"error": "This keyboard event has expired."}
            if round_.input_progress >= len(round_.secret):
                return 409, {"error": "Round unavailable."}
            round_.accept_input(key)
            if round_.input_progress == len(round_.secret) and not round_.sponsored:
                return 200, player.snapshot()
            return 200, player.snapshot()

        if before_close:
            return 409, {"error": "The wheel is still spinning.", **player.snapshot()}

        self.server.settle_due()
        _, updated = self.server.account(self.player_id())
        return 200, updated.snapshot()

    def buy(self, account_id, player, data):
        request_id, skin_id = data.get("request_id"), data.get("skin_id")
        if (
            not isinstance(request_id, str)
            or not re.fullmatch(r"[A-Za-z0-9_.:-]{1,128}", request_id)
            or not isinstance(skin_id, str)
        ):
            return 400, {"error": "Choose a shop item and supply a purchase request ID."}
        previous = self.server.db.execute(
            "SELECT request_id, skin_id, item_id, price_cents FROM purchases WHERE account_id = ? AND request_id = ?",
            (account_id, request_id),
        ).fetchone()
        if previous:
            if previous["skin_id"] != skin_id:
                return 409, {"error": "This purchase request ID was already used for another item."}
            return 200, {**player.snapshot(), "purchase": dict(previous)}
        if skin_id not in CATALOG:
            return 400, {"error": "Shop item not found."}
        if skin_id == FLAG_ITEM_ID:
            return 403, {"error": "The flag reward can only be obtained through an upgrade."}
        if player.round:
            return 409, {"error": "Wait for the upgrade to finish before buying an item."}
        skin = CATALOG[skin_id]
        if player.balance_cents < skin.price_cents:
            return 409, {"error": "Insufficient balance for this item."}
        item_id = f"{skin_id}-shop-{secrets.token_urlsafe(12)}"
        player.balance_cents -= skin.price_cents
        player.inventory[item_id] = skin
        self.server.db.execute(
            "INSERT INTO purchases (account_id, request_id, skin_id, item_id, price_cents) VALUES (?, ?, ?, ?, ?)",
            (account_id, request_id, skin_id, item_id, skin.price_cents),
        )
        purchase = {
            "request_id": request_id,
            "skin_id": skin_id,
            "item_id": item_id,
            "price_cents": skin.price_cents,
        }
        return 200, {**player.snapshot(), "purchase": purchase}

    def sell(self, player, data):
        item_ids = data.get("item_ids")
        if (set(data) != {"item_ids"} or not isinstance(item_ids, list) or not item_ids
                or len(item_ids) > 6 or any(not isinstance(item_id, str) for item_id in item_ids)
                or len(set(item_ids)) != len(item_ids)):
            return 400, {"error": "Choose up to six inventory items to sell."}
        if player.round:
            return 409, {"error": "Wait for the upgrade to finish before selling an item."}
        skins = [player.inventory.get(item_id) for item_id in item_ids]
        if any(skin is None for skin in skins):
            return 404, {"error": "One of the inventory items was not found."}
        if any(skin.id == FLAG_ITEM_ID for skin in skins):
            return 403, {"error": "The flag reward cannot be sold."}
        sale_cents = sum(skin.price_cents * 70 // 100 for skin in skins)
        for item_id in item_ids:
            del player.inventory[item_id]
        player.balance_cents += sale_cents
        return 200, {**player.snapshot(), "sale": {"item_ids": item_ids, "price_cents": sale_cents}}

    def log_message(self, format, *args):
        if os.environ.get("HTTP_LOG"):
            super().log_message(format, *args)


def main():
    parser = argparse.ArgumentParser(description="Upgrade Lab CTF")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", default=8080, type=int)
    parser.add_argument(
        "--database",
        default=str(Path(__file__).with_name("data") / "upgrade.sqlite3"),
        help="SQLite data file for accounts, sessions, rounds and the live feed.",
    )
    args = parser.parse_args()
    flag = os.environ.get("FLAG", "SSL_CTF{MuS0r_Dr0P_T1kT0k_Pr1m3}")
    with UpgradeServer((args.host, args.port), flag, args.database) as server:
        print(f"Upgrade Lab listening on http://{args.host}:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
