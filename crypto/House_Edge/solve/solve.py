#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import random
import socket
import time

import z3

BATCH = 10
WALK = 160
MASK = 0xFFFFFFFF


class Console:
    def __init__(self, host: str, port: int) -> None:
        self.sock = socket.create_connection((host, port), timeout=30)
        self.f = self.sock.makefile("rwb")
        self._read()
        self.send("mode json", raw=True)

    def _read(self) -> str:
        buf = b""
        while not buf.endswith(b"\n> "):
            ch = self.f.read(1)
            if not ch:
                raise EOFError(buf.decode(errors="replace"))
            buf += ch
        return buf[:-3].decode()

    def send(self, line: str, raw: bool = False):
        for _ in range(10):
            self.f.write((line + "\n").encode())
            self.f.flush()
            time.sleep(0.05)
            out = self._read()
            if "rate exceeded" not in out:
                return out if raw else json.loads(out)
        raise RuntimeError("сервис ограничивает частоту команд")


def collect(con: Console, rnd: random.Random) -> list[dict]:
    for k in range(BATCH):
        con.send(f"checkpoint c{k}")
        con.send("draw")
    for _ in range(WALK):
        con.send(f"restore c{rnd.randrange(BATCH)}")
        con.send("draw")
    return con.send("history")["history"]


def ctz_eq(x, r: int):
    if r == 32:
        return x == 0
    cs = [z3.Extract(r, r, x) == 1]
    if r:
        cs.append(z3.Extract(r - 1, 0, x) == 0)
    return z3.And(cs)


def model(sessions: list[list[dict]]):
    a0, b0 = z3.BitVecs("a0 b0", 32)
    A, B, O = [a0], [b0], [None]
    a, b = a0, b0
    for _ in range(BATCH):
        a = z3.RotateRight(a, 7) + b
        b = z3.RotateLeft(b, 11) ^ a
        A.append(a); B.append(b); O.append(a + z3.RotateLeft(b, 13))
    s = z3.SolverFor("QF_BV")
    for history in sessions:
        bus = z3.BitVecVal(0, 32)
        i = 0
        while i < len(history):
            rec = history[i]
            if rec["event"] == "draw":
                pairs = [(O[rec["position"]], rec)]
                i += 1
            else:
                k = rec["position"]
                pairs = [(A[k], rec), (B[k], history[i + 1])]
                i += 2
            for word, r in pairs:
                s.add(ctz_eq(word ^ bus, r["sensor"]))
                bus = word
    return s, a0, b0


def outputs(a: int, b: int, n: int) -> list[int]:
    res = []
    for _ in range(n):
        a = ((((a >> 7) | (a << 25)) & MASK) + b) & MASK
        b = (((b << 11) | (b >> 21)) & MASK) ^ a
        res.append((a + (((b << 13) | (b >> 19)) & MASK)) & MASK)
    return res


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("host")
    ap.add_argument("port", type=int)
    ap.add_argument("--sessions", type=int, default=2)
    ap.add_argument("--check-unique", action="store_true")
    args = ap.parse_args()

    rnd = random.Random()
    t0 = time.time()
    sessions, con = [], None
    for _ in range(args.sessions):
        if con:
            con.sock.close()
        con = Console(args.host, args.port)
        sessions.append(collect(con, rnd))
    t1 = time.time()
    s, a0, b0 = model(sessions)
    if s.check() != z3.sat:
        raise SystemExit("журнал не согласуется с моделью")
    m = s.model()
    a, b = m.eval(a0).as_long(), m.eval(b0).as_long()
    t2 = time.time()
    print(f"событий: {sum(map(len, sessions))} за {t1 - t0:.1f} с; состояние найдено за {t2 - t1:.1f} с")
    print(f"начальное состояние a={a:08x} b={b:08x}")
    if args.check_unique:
        s.add(z3.Or(a0 != a, b0 != b))
        print("единственное:", "да" if s.check() == z3.unsat else "нет", f"({time.time() - t2:.1f} с)")
    print(con.send("claim " + " ".join(f"{w:08x}" for w in outputs(a, b, 4))))


if __name__ == "__main__":
    main()
