#!/usr/bin/env python3
from __future__ import annotations

import argparse
import hashlib
import math
import random
import sys
import time
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def parse_instance(text: str) -> dict:
    d = {"w": {}}
    for ln in text.splitlines():
        t = ln.split()
        if not t or t[0].startswith("#"):
            continue
        if t[0] == "n":
            d["n"] = int(t[1])
        elif t[0] == "target":
            d["target"] = int(t[1])
        elif t[0] == "w":
            d["w"][int(t[1])] = int(t[2])
        elif t[0] == "ct":
            d["ct"] = t[1]
    d["weights"] = [d["w"][i] for i in range(len(d["w"]))]
    return d


def load_instance(path: Path | None = None) -> dict:
    path = path or (ROOT.parent / "files" / "instance.txt")
    return parse_instance(Path(path).read_text(encoding="utf-8"))


def load_secret_indices() -> list[int]:
    return [int(x) for x in (ROOT / "secret.txt").read_text(encoding="utf-8").replace(",", " ").split()]


def keystream(idx, length: int) -> bytes:
    base = ",".join(map(str, sorted(idx))).encode()
    out = b""
    ctr = 0
    while len(out) < length:
        out += hashlib.sha256(base + b"|" + ctr.to_bytes(4, "little")).digest()
        ctr += 1
    return out[:length]


def decrypt(ct_hex: str, idx) -> bytes:
    ct = bytes.fromhex(ct_hex)
    return bytes(a ^ b for a, b in zip(ct, keystream(idx, len(ct))))


def density(n: int, weights) -> float:
    return n / max(1, max(weights).bit_length())




def lll_reduce(basis, delta: Fraction = Fraction(99, 100)):
    B = [[int(x) for x in row] for row in basis]
    n, m = len(B), len(B[0])
    mu = [[Fraction(0)] * n for _ in range(n)]
    bn = [Fraction(0)] * n
    bstar = []
    for i in range(n):
        v = [Fraction(x) for x in B[i]]
        for j in range(i):
            if bn[j]:
                mu[i][j] = sum(Fraction(B[i][k]) * bstar[j][k] for k in range(m)) / bn[j]
                if mu[i][j]:
                    mj = mu[i][j]
                    v = [v[k] - mj * bstar[j][k] for k in range(m)]
        bstar.append(v)
        bn[i] = sum(x * x for x in v)

    k = 1
    while k < n:
        for j in range(k - 1, -1, -1):
            if abs(mu[k][j]) > Fraction(1, 2):
                q = (mu[k][j] + Fraction(1, 2)).__floor__()
                if q:
                    B[k] = [a - q * b for a, b in zip(B[k], B[j])]
                    for i in range(j):
                        mu[k][i] -= q * mu[j][i]
                    mu[k][j] -= q
        if bn[k] >= (delta - mu[k][k - 1] ** 2) * bn[k - 1]:
            k += 1
        else:
            mu_ = mu[k][k - 1]
            b_new = bn[k] + mu_ * mu_ * bn[k - 1]
            mu[k][k - 1] = mu_ * bn[k - 1] / b_new
            bn[k] = bn[k - 1] * bn[k] / b_new
            bn[k - 1] = b_new
            B[k], B[k - 1] = B[k - 1], B[k]
            for i in range(k - 1):
                mu[k][i], mu[k - 1][i] = mu[k - 1][i], mu[k][i]
            for j in range(k + 1, n):
                t = mu[j][k]
                mu[j][k] = mu[j][k - 1] - mu_ * t
                mu[j][k - 1] = t + mu[k][k - 1] * mu[j][k]
            k = max(k - 1, 1)
    return B


def _row_solution(row, weights, target, n):
    """Return the 0/1 subset encoded by a CJLS result row, else None."""
    if row[n] != 0:
        return None
    if any(v % 2 == 0 for v in row[:n]):
        return None
    sel = [i for i in range(n) if row[i] == 1]
    comp = [i for i in range(n) if row[i] == -1]
    for S in (sel, comp):
        if sum(weights[i] for i in S) == target:
            return sorted(S)
    return None


def _rerandomize(B, rng, rounds: int):
    C = [row[:] for row in B]
    m = len(C)
    for _ in range(rounds):
        i, j = rng.randrange(m), rng.randrange(m)
        if i == j:
            continue
        c = rng.choice((-2, -1, 1, 2))
        C[i] = [C[i][k] + c * C[j][k] for k in range(m)]
    return C


def lll_attack(weights, target, delta: Fraction = Fraction(99, 100),
               restarts: int = 0, seed: int = 0):
    n = len(weights)
    B = [[0] * (n + 1) for _ in range(n + 1)]
    for i in range(n):
        B[i][i] = 2
        B[i][n] = weights[i]
    for j in range(n):
        B[n][j] = 1
    B[n][n] = target

    rng = random.Random(seed)
    t0 = time.time()
    info = {"elapsed": 0.0, "min_norm2": 0, "zero_last": 0, "rounds": restarts + 1}
    for r in range(restarts + 1):
        cur = B if r == 0 else _rerandomize(B, rng, rounds=40)
        R = lll_reduce(cur, delta)
        info = {"elapsed": time.time() - t0,
                "min_norm2": min(sum(x * x for x in row) for row in R),
                "zero_last": sum(1 for row in R if row[n] == 0),
                "rounds": r + 1}
        for row in R:
            sel = _row_solution(row, weights, target, n)
            if sel is not None:
                return sel, info
    return None, info


def _all_sums(arr):
    out = [(0, 0)]
    for i, a in enumerate(arr):
        out += [(s + a, m | (1 << i)) for s, m in out]
    return out


def mitm(weights, target):
    n = len(weights)
    h = n // 2
    left, right = weights[:h], weights[h:]
    table = {}
    for s, m in _all_sums(right):
        table.setdefault(s, m)
    for s, m in _all_sums(left):
        m2 = table.get(target - s)
        if m2 is not None:
            sel = [i for i in range(h) if (m >> i) & 1]
            sel += [h + i for i in range(n - h) if (m2 >> i) & 1]
            if sum(weights[i] for i in sel) == target:
                return sorted(sel)
    return None


def make_instance(n: int, bits: int, k: int, seed: int) -> dict:
    rng = random.Random(seed)
    w = [rng.getrandbits(bits) | (1 << (bits - 1)) for _ in range(n)]
    idx = sorted(rng.sample(range(n), k))
    target = sum(w[i] for i in idx)
    return {"n": n, "weights": w, "target": target, "idx": idx,
            "ct": "00" * 8}


def cmd_author(args) -> int:
    inst = load_instance(args.instance)
    n, target, weights = inst["n"], inst["target"], inst["weights"]
    idx = load_secret_indices()
    e = inst["ct"]

    ok_sum = (sum(weights[i] for i in idx) == target)
    ok_valid = (len(set(idx)) == len(idx) and all(0 <= i < n for i in idx))
    d = density(n, weights)
    text = decrypt(e, idx)

    print("instance: n=%d  max weight bits=%d  density=%.4f  planted |I|=%d"
          % (n, max(weights).bit_length(), d, len(idx)))
    print("subset   : valid=%s  sum==target=%s" % (ok_valid, ok_sum))
    print("flag     : %s" % text.decode(errors="replace"))
    if args.write_i:
        Path(args.write_i).write_text(",".join(map(str, idx)) + "\n")
        print("wrote I  : %s  (feed to: python solution/checker.py <idx,idx,...>)" % args.write_i)
    return 0 if (ok_sum and ok_valid and text.startswith(b"SSL_CTF{")) else 1


def cmd_lll(args) -> int:
    if args.scale:
        n, bits, k = args.scale
        inst = make_instance(n, bits, k, args.seed)
        label = "generated"
    else:
        inst = load_instance(args.instance)
        n = inst["n"]
        bits = max(inst["weights"]).bit_length()
        label = "shipped"
        k = None
    weights = inst["weights"]

    d = density(n, weights)
    print("%s instance: n=%d  max weight bits=%d  density=%.4f" % (label, n, bits, d))
    print("  uSVP uniqueness bound (CJLS): density < 0.9408 -> %s" %
          ("OK" if d < 0.9408 else "VIOLATED"))
    print("  LLL + up to %d randomized re-reduction rounds" % args.restarts)

    found, info = lll_attack(weights, inst["target"], restarts=args.restarts,
                             seed=args.seed)
    print("  %.1f s / %d round(s); min ||b||^2 ~ 2^%.1f; rows with zero last coord = %d"
          % (info["elapsed"], info["rounds"],
             math.log2(max(1, info["min_norm2"])), info["zero_last"]))
    if found is None:
        print("  no 0/1 subset summing to target -> attack FAILS (wrong key)")
        return 1
    print("  recovered subset of size %d" % len(found))
    if k is not None:
        print("  matches planted subset: %s" % (found == inst["idx"]))
        return 0
    text = decrypt(inst["ct"], found)
    print("  flag     : %s" % text.decode(errors="replace"))
    if args.write_i:
        Path(args.write_i).write_text(",".join(map(str, found)) + "\n")
        print("  wrote I  : %s  (feed to: python solution/checker.py <idx,idx,...>)" % args.write_i)
    return 0 if text.startswith(b"SSL_CTF{") else 1


def cmd_mitm(args) -> int:
    if args.scale:
        n, bits, k = args.scale
        inst = make_instance(n, bits, k, args.seed)
        label = "generated"
    else:
        inst = load_instance(args.instance)
        n = inst["n"]
        label = "shipped"
        k = None
        if n > 46:
            print("%s instance: n=%d -> MITM needs 2^(n/2) = 2^%.0f time AND memory"
                  % (label, n, n / 2))
            print("  infeasible (the shipped search space is C(%d,%d)/2^(n-1))" % (n, n // 2))
            return 0

    t0 = time.time()
    found = mitm(inst["weights"], inst["target"])
    el = time.time() - t0
    print("%s instance: n=%d -> solved in %.2f s, subset size %s"
          % (label, n, el, len(found) if found else "-"))
    if k is not None:
        print("  matches planted subset: %s" % (found == inst["idx"]))
    return 0 if found else 1


def cmd_selftest(args) -> int:
    bad = 0
    print("-- lll on low-density twins (must succeed) --")
    for (n, bits, k, rs) in [(24, 48, 12, 0), (32, 80, 16, 0), (40, 100, 20, 0)]:
        inst = make_instance(n, bits, k, args.seed)
        found, info = lll_attack(inst["weights"], inst["target"], restarts=rs)
        ok = (found == inst["idx"])
        bad += (not ok)
        print("  n=%-3d bits=%-3d d=%.2f  -> %s (%.1f s, %d round(s))"
              % (n, bits, density(n, inst["weights"]), "OK" if ok else "FAIL",
                 info["elapsed"], info["rounds"]))

    print("-- lll on shipped-shape twins, SAME engine/params as the public run --")
    for seed in (args.seed, args.seed + 1):
        inst = make_instance(80, 200, 40, seed)
        found, info = lll_attack(inst["weights"], inst["target"], restarts=8)
        ok = (found == inst["idx"])
        bad += (not ok)
        print("  n=80  bits=200 d=%.2f  -> %s (%.1f s, %d round(s))"
              % (density(80, inst["weights"]), "OK" if ok else "FAIL",
                 info["elapsed"], info["rounds"]))

    print("-- lll at d = 1.0 (must fail) --")
    for (n, bits, k) in [(48, 48, 24), (64, 64, 32)]:
        inst = make_instance(n, bits, k, args.seed)
        found, info = lll_attack(inst["weights"], inst["target"])
        ok = (found is None)
        bad += (not ok)
        print("  n=%-3d bits=%-3d d=%.2f  -> %s"
              % (n, bits, density(n, inst["weights"]),
                 "correctly fails" if ok else "UNEXPECTEDLY SOLVED"))

    print("-- mitm on a small instance (must succeed) --")
    inst = make_instance(32, 40, 16, args.seed)
    found = mitm(inst["weights"], inst["target"])
    ok = (found == inst["idx"])
    bad += (not ok)
    print("  n=32 -> %s" % ("OK" if ok else "FAIL"))

    print("selftest:", "OK" if bad == 0 else "FAILED")
    return 0 if bad == 0 else 1


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="ppc v5 'knapsack' solver")
    ap.add_argument("mode", nargs="?", default="author",
                    choices=["author", "lll", "mitm", "selftest"])
    ap.add_argument("--instance", type=Path, default=None)
    ap.add_argument("--scale", type=int, nargs=3, metavar=("N", "BITS", "K"))
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--restarts", type=int, default=0,
                    help="extra randomized re-reduction rounds for lll mode")
    ap.add_argument("--write-i", type=Path, default=None,
                    help="write the recovered index list (lll on the shipped instance)")
    args = ap.parse_args(argv)

    return {
        "author": cmd_author,
        "lll": cmd_lll,
        "mitm": cmd_mitm,
        "selftest": cmd_selftest,
    }[args.mode](args)


if __name__ == "__main__":
    sys.exit(main())
