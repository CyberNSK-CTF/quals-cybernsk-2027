#!/usr/bin/env python3
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from polymod import pgcd, pdeg, pmonic


def franklin_reiter(n, c1, c2, a, b):
    f1 = [(-c1) % n, 0, 0, 1]
    f2 = [(pow(b, 3, n) - c2) % n, (3 * a * b * b) % n, (3 * a * a * b) % n, pow(a, 3, n)]
    g = pgcd(f1, f2, n)
    if pdeg(g) != 1:
        raise SystemExit("gcd is not linear (degree %d)" % pdeg(g))
    return (-pmonic(g, n)[0]) % n


def main():
    default = os.path.join(os.path.dirname(HERE), "files", "chal.json")
    path = sys.argv[1] if len(sys.argv) > 1 else default
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    n, e = int(d["n"], 16), d["e"]
    assert e == 3
    c1, c2 = int(d["c1"], 16), int(d["c2"], 16)
    pad = bytes.fromhex(d["pad_hex"])

    m1 = franklin_reiter(n, c1, c2, 256 ** len(pad), int.from_bytes(pad, "big"))
    assert pow(m1, 3, n) == c1
    body = m1.to_bytes((m1.bit_length() + 7) // 8, "big")
    match = re.search(rb"SSL_CTF\{[^}]*\}", body)
    if not match:
        raise SystemExit("recovered m1 but no flag inside")
    print(match.group().decode())


if __name__ == "__main__":
    main()
