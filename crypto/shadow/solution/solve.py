#!/usr/bin/env python3
from __future__ import annotations

import argparse
import hashlib
import math
import random
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def parse_instance(text: str) -> dict:
    d = {"H": []}
    for ln in text.splitlines():
        t = ln.split()
        if not t or t[0].startswith("#"):
            continue
        if t[0] == "H":
            d["H"].append(int(t[2], 16))          # bit j of row = bit j of the int
        elif t[0] in ("n", "k", "w"):
            d[t[0]] = int(t[1])
        elif t[0] == "s":
            d["s"] = int(t[1], 16)
        elif t[0] == "ct":
            d["ct"] = t[1]
    return d


def load_instance(path: Path | None = None) -> dict:
    path = path or (ROOT.parent / "files" / "instance.txt")
    return parse_instance(Path(path).read_text(encoding="utf-8"))


def load_secret_positions() -> list[int]:
    return [int(x) for x in (ROOT / "secret.txt").read_text(encoding="utf-8").split()]


def keystream(key: bytes, length: int) -> bytes:
    out = b""
    ctr = 0
    while len(out) < length:
        out += hashlib.sha256(key + b"|" + ctr.to_bytes(4, "little")).digest()
        ctr += 1
    return out[:length]


def decrypt(ct_hex: str, positions) -> bytes:
    key = hashlib.sha256(",".join(map(str, sorted(positions))).encode()).digest()
    ct = bytes.fromhex(ct_hex)
    return bytes(a ^ b for a, b in zip(ct, keystream(key, len(ct))))


def syndrome(rows, e: int) -> int:
    """Packed syndrome: bit r = parity(row_r & e)."""
    out = 0
    for r, row in enumerate(rows):
        if (row & e).bit_count() & 1:
            out |= 1 << r
    return out


def rank_gf2(rows) -> int:
    piv = {}
    for r in rows:
        x = r
        while x:
            p = x.bit_length() - 1
            if p in piv:
                x ^= piv[p]
            else:
                piv[p] = x
                break
    return len(piv)


def cmd_author(args) -> int:
    inst = load_instance(args.instance)
    n, k, w = inst["n"], inst["k"], inst["w"]
    rows, s = inst["H"], inst["s"]

    pos = load_secret_positions()
    e = 0
    for i in pos:
        e |= 1 << i

    ok_weight = (e.bit_count() == w and len(set(pos)) == w)
    ok_syn = (syndrome(rows, e) == s)
    rk = rank_gf2(rows)
    text = decrypt(inst["ct"], pos)

    print("instance: n=%d k=%d w=%d  rows=%d  rank(H)=%d" % (n, k, w, len(rows), rk))
    print("planted e: weight=%d (want %d) -> %s" % (e.bit_count(), w, "OK" if ok_weight else "FAIL"))
    print("syndrome : H*e == s bit-exact -> %s" % ("OK" if ok_syn else "FAIL"))
    print("flag     : %s" % text.decode(errors="replace"))
    if args.write_e:
        Path(args.write_e).write_text(e.to_bytes((n + 7) // 8, "big").hex() + "\n")
        print("wrote e  : %s  (feed to: python solution/checker.py <hex>)" % args.write_e)
    return 0 if (ok_weight and ok_syn and rk == k and text.startswith(b"SSL_CTF{")) else 1


def gauss_solution(rows, s: int, n: int, k: int) -> int | None:
    piv: dict[int, int] = {}
    for r in range(k):
        x = rows[r] | (((s >> r) & 1) << n)
        while True:
            y = x & ((1 << n) - 1)
            if y == 0:
                if (x >> n) & 1:
                    return None
                break
            p = y.bit_length() - 1
            if p in piv:
                x ^= piv[p]
            else:
                piv[p] = x
                break
    e = 0
    for p in sorted(piv):
        x = piv[p]
        val = ((x >> n) & 1) ^ ((x & e).bit_count() & 1)
        if val:
            e |= 1 << p
    return e


def cmd_gauss(args) -> int:
    if args.scale:
        n, k, w = args.scale
        inst = make_instance(n, k, w, args.seed)
    else:
        inst = load_instance(args.instance)
        n, k, w = inst["n"], inst["k"], inst["w"]

    e = gauss_solution(inst["H"], inst["s"], n, k)
    if e is None:
        print("no solution (should not happen: s is a syndrome)")
        return 1
    print("linear-algebra reflex (Gaussian elimination, free bits = 0):")
    print("  H e = s satisfied          : %s" % (syndrome(inst["H"], e) == inst["s"]))
    print("  weight(e) = %d, required w = %d" % (e.bit_count(), w))
    txt = decrypt(inst["ct"], [i for i in range(n) if (e >> i) & 1])
    printable = sum(32 <= b < 127 for b in txt)
    print("  decrypted %d bytes, %d printable -> %s" %
          (len(txt), printable, "garbage (wrong key)" if not txt.startswith(b"SSL_CTF{") else "FLAG?!"))
    return 0


def log2_comb(a: int, b: int) -> float:
    if b < 0 or b > a:
        return float("-inf")
    return (math.lgamma(a + 1) - math.lgamma(b + 1) - math.lgamma(a - b + 1)) / math.log(2)


def prange_exponent(n: int, k: int, w: int) -> float:
    return log2_comb(n, w) - log2_comb(k, w)


def isd_prange(rows, s: int, n: int, k: int, w: int, rng: random.Random,
               max_iters: int):
    t0 = time.time()
    for it in range(1, max_iters + 1):
        info = rng.sample(range(n), k)
        mask = 0
        for c in info:
            mask |= 1 << c


        piv: dict[int, int] = {}
        bad = False
        for r in range(k):
            x = rows[r] | (((s >> r) & 1) << n)
            while True:
                y = x & mask
                if y == 0:
                    if (x >> n) & 1:
                        bad = True
                    break
                p = y.bit_length() - 1
                if p in piv:
                    x ^= piv[p]
                else:
                    piv[p] = x
                    break
            if bad:
                break
        if bad or len(piv) < k:
            continue

        e = 0
        wt = 0
        for p in sorted(piv):
            x = piv[p]
            if ((x >> n) & 1) ^ ((x & e).bit_count() & 1):
                e |= 1 << p
                wt += 1
                if wt > w:
                    break
        if wt != w:
            continue
        if syndrome(rows, e) != s:
            continue
        return e, it, time.time() - t0
    return None, max_iters, time.time() - t0


def make_instance(n: int, k: int, w: int, seed: int) -> dict:
    rng = random.Random(seed)
    rows: list[int] = []
    piv: dict[int, int] = {}
    while len(rows) < k:
        r = rng.getrandbits(n)
        if r == 0:
            continue
        x = r
        while x:
            p = x.bit_length() - 1
            if p in piv:
                x ^= piv[p]
            else:
                piv[p] = x
                rows.append(r)
                break
    pos = sorted(rng.sample(range(n), w))
    e = 0
    for i in pos:
        e |= 1 << i
    s = syndrome(rows, e)
    ct = bytes.fromhex("00" * 8)
    return {"n": n, "k": k, "w": w, "H": rows, "s": s, "ct": ct.hex(),
            "pos": pos, "e": e}


def cmd_solve(args) -> int:
    if args.scale:
        n, k, w = args.scale
        inst = make_instance(n, k, w, args.seed)
        label = "generated twin"
    else:
        inst = load_instance(args.instance)
        n, k, w = inst["n"], inst["k"], inst["w"]
        label = "shipped"

    print("%s instance: n=%d k=%d w=%d rank(H)=%d  (public data only)" %
          (label, n, k, w, rank_gf2(inst["H"])))
    uniq = log2_comb(n, w) - k
    cost = prange_exponent(n, k, w)
    print("  log2 C(n,w)                  = %+.1f" % log2_comb(n, w))
    print("  expected #solutions          = %+.1f  (<=0 -> planted e unique)" % uniq)
    print("  Prange expected trials       = 2^%.1f   [C(n,w)/C(k,w)]" % cost)
    if cost > args.max_work_bits:
        print("  budget cap 2^%.0f exceeded -> refusing (raise --max-work-bits)" % args.max_work_bits)
        return 1

    rng = random.Random(args.seed) if args.seed is not None else random.SystemRandom()
    e, trials, el = isd_prange(inst["H"], inst["s"], n, k, w, rng, args.max_iters)
    if e is None:
        print("  NOT solved within %d trials in %.1f s" % (trials, el))
        return 1

    pos = [i for i in range(n) if (e >> i) & 1]
    ok_syn = syndrome(inst["H"], e) == inst["s"]
    print("  SOLVED in %d trials / %.1f s (%.0f trials/s)" % (trials, el, trials / max(el, 1e-9)))
    print("  weight(e) = %d == w: %s ; syndrome H*e == s: %s" % (e.bit_count(), e.bit_count() == w, ok_syn))
    print("  positions: %s" % ",".join(map(str, pos)))
    if "pos" in inst:



        match = (e == inst["e"])
        if uniq > 0:
            print("  planted-vector match: %s  (this shape has ~2^%.0f solutions;"
                  " any valid e proves the solver)" % (match, uniq))
        else:
            print("  matches the planted vector exactly: %s" % match)
        good = ok_syn and e.bit_count() == w and (match or uniq > 0)
    else:
        text = decrypt(inst["ct"], pos)
        print("  flag     : %s" % text.decode(errors="replace"))
        good = ok_syn and text.startswith(b"SSL_CTF{")
    if args.write_e:
        Path(args.write_e).write_text(e.to_bytes((n + 7) // 8, "big").hex() + "\n")
        print("  wrote e  : %s  (feed to: python solution/checker.py <hex>)" % args.write_e)
    return 0 if good else 1


def cmd_selftest(args) -> int:
    cases = [(96, 48, 8), (128, 64, 10), (160, 80, 11), (192, 96, 12)]
    seed = 1 if args.seed is None else args.seed
    print("%-16s %8s %8s %8s %9s %6s" % ("params", "log2C", "uniq", "prange", "trials", "ok"))
    bad = 0
    for n, k, w in cases:
        inst = make_instance(n, k, w, seed)
        rng = random.Random(seed + n)
        e, trials, _ = isd_prange(inst["H"], inst["s"], n, k, w, rng, 5_000_000)
        ok = (e is not None and e == inst["e"])

        g = gauss_solution(inst["H"], inst["s"], n, k)
        reflex_ok = (g is not None and g.bit_count() == w)
        bad += (not ok) or reflex_ok
        print("n=%-4d k=%-4d w=%-3d %8.1f %+8.1f %8.1f %9d %6s%s" %
              (n, k, w, log2_comb(n, w), log2_comb(n, w) - k,
               prange_exponent(n, k, w), trials, "yes" if ok else "NO",
               "  <-- reflex also hit w?!" if reflex_ok else ""))
    print("selftest:", "OK" if bad == 0 else "FAILED")
    return 0 if bad == 0 else 1


def cmd_estimate(args) -> int:
    if args.scale:
        n, k, w = args.scale
        inst = make_instance(n, k, w, args.seed)
        label = "generated twin"
    else:
        inst = load_instance(args.instance)
        n, k, w = inst["n"], inst["k"], inst["w"]
        label = "shipped"
    uniq = log2_comb(n, w) - k
    cost = prange_exponent(n, k, w)
    print("%s instance: n=%d k=%d w=%d (rate %.2f, w/n = %.3f)" % (label, n, k, w, k / n, w / n))
    print("  log2 C(n,w)              = %+.2f" % log2_comb(n, w))
    print("  expected #solutions      = %+.2f" % uniq)
    print("  Prange expected trials   = 2^%.1f  (= C(n,w)/C(k,w), matches isd_prange)" % cost)
    print("  rank(H) = %d (full row rank)" % rank_gf2(inst["H"]))




    rng = random.Random(args.seed)
    w_probe = min(w + 8, n)
    elapsed, done = 0.0, 0
    while elapsed < 0.25 and done < 20_000:
        _, d, el = isd_prange(inst["H"], inst["s"], n, k, w_probe, rng, 200)
        done, elapsed = done + d, elapsed + el
    rate = done / max(elapsed, 1e-6)
    print("  measured pure-Python rate here: %.0f trials/s (probe at weight %d)" % (rate, w_probe))
    print("  expected wall-time on THIS box: %.0f s (~%.1f min)" %
          (2 ** cost / rate, 2 ** cost / rate / 60))
    print("  note: Stern's algorithm (p=1) cuts this by ~2^3-2^5; a C/GMP or")
    print("  numpy implementation is another ~10^2-10^3 faster. The reference")
    print("  solver above is plain Prange in pure Python -- no shortcuts.")
    return 0


def main(argv=None) -> int:


    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(description="crypto v5 'Shadow' solver")
    ap.add_argument("mode", nargs="?", default="solve",
                    choices=["solve", "author", "gauss", "selftest", "estimate"])
    ap.add_argument("--instance", type=Path, default=None)
    ap.add_argument("--scale", type=int, nargs=3, metavar=("N", "K", "W"))
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--max-iters", type=int, default=30_000_000)
    ap.add_argument("--max-work-bits", type=float, default=30.0)
    ap.add_argument("--write-e", type=Path, default=None,
                    help="write the recovered e as big-endian hex")
    args = ap.parse_args(argv)

    return {
        "solve": cmd_solve,
        "author": cmd_author,
        "gauss": cmd_gauss,
        "selftest": cmd_selftest,
        "estimate": cmd_estimate,
    }[args.mode](args)


if __name__ == "__main__":
    sys.exit(main())
