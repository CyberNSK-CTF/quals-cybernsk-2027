#!/usr/bin/env python3
import sys
import numpy as np

DEG_G, DEG_H, K, BASE = 7, 211, 250, 27
M64 = (1 << 64) - 1


class Rng:
    def __init__(self, seed):
        self.st = []
        for _ in range(4):
            seed = (seed + 0x9e3779b97f4a7c15) & M64
            z = seed
            z = ((z ^ (z >> 30)) * 0xbf58476d1ce4e5b9) & M64
            z = ((z ^ (z >> 27)) * 0x94d049bb133111eb) & M64
            self.st.append(z ^ (z >> 31))
        self.pool = self.left = 0

    def next(self):
        s = self.st
        rotl = lambda x, k: ((x << k) | (x >> (64 - k))) & M64
        out = (rotl((s[1] * 5) & M64, 7) * 9) & M64
        t = (s[1] << 17) & M64
        s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]
        s[2] ^= t
        s[3] = rotl(s[3], 45)
        return out

    def trit(self):
        while True:
            if not self.left:
                self.pool, self.left = self.next(), 32
            t = self.pool & 3
            self.pool >>= 2
            self.left -= 1
            if t < 3:
                return t


ZERO, ONE, X = (0, 0), (1, 0), (2, 0)


def deg(a):
    return a[0].bit_length() - 1


def add(a, b):
    am, as_ = a
    bm, bs = b
    same = am & bm & ~(as_ ^ bs)
    return ((am ^ bm) | same, (am & ~bm & as_) | (bm & ~am & bs) | (same & ~as_))


def neg(a):
    return (a[0], a[1] ^ a[0])


def sub(a, b):
    return add(a, neg(b))


def shl(a, k):
    return (a[0] << k, a[1] << k)


def coef(a, i):
    return 0 if not a[0] >> i & 1 else 1 + (a[1] >> i & 1)


def mul(a, b):
    acc, m = ZERO, a[0]
    while m:
        i = (m & -m).bit_length() - 1
        m &= m - 1
        t = shl(b, i)
        acc = add(acc, neg(t) if a[1] >> i & 1 else t)
    return acc


def rem(a, f):
    df = deg(f)
    fn = neg(f)
    for i in range(deg(a), df - 1, -1):
        v = coef(a, i)
        if v:
            a = add(a, shl(fn if v == 1 else f, i - df))
    return a


def powmod(a, e, f):
    r, a = ONE, rem(a, f)
    while e:
        if e & 1:
            r = rem(mul(r, a), f)
        a = rem(mul(a, a), f)
        e >>= 1
    return r


def irreducible(p):
    n, y = deg(p), X
    for _ in range(n):
        y = powmod(y, 3, p)
    if y != X:
        return False
    v1 = sum(coef(p, i) for i in range(n + 1))
    v2 = sum(coef(p, i) * (2 if i & 1 else 1) for i in range(n + 1))
    return coef(p, 0) != 0 and v1 % 3 and v2 % 3


def random_poly(r, n):
    m = s = 0
    for i in range(n):
        t = r.trit()
        if t:
            m |= 1 << i
        if t == 2:
            s |= 1 << i
    return (m, s)


def random_irreducible(r, n):
    while True:
        p = random_poly(r, n)
        p = (p[0] | 1 << n, p[1])
        if irreducible(p):
            return p


def deriv(a):
    n = deg(a) + 1
    m1 = sum(1 << i for i in range(1, n + 1, 3))
    m2 = sum(1 << i for i in range(2, n + 1, 3))
    m, s = a
    return ((m & (m1 | m2)) >> 1, ((s & m1) | ((s ^ m) & m2)) >> 1)


def to_vec(a, n):
    m = np.array([a[0] >> i & 1 for i in range(n)], dtype=np.int64)
    s = np.array([a[1] >> i & 1 for i in range(n)], dtype=np.int64)
    return m + s


def from_vec(v):
    m = s = 0
    for i, t in enumerate(v):
        if t:
            m |= 1 << i
        if t == 2:
            s |= 1 << i
    return (m, s)


def solve_mod3(A, y):
    A = np.concatenate([A % 3, (y % 3)[:, None]], axis=1).astype(np.int8)
    rows, cols = A.shape[0], A.shape[1] - 1
    pivots, r = [], 0
    for c in range(cols):
        nz = np.nonzero(A[r:, c])[0]
        if len(nz) == 0:
            continue
        k = r + nz[0]
        A[[r, k]] = A[[k, r]]
        A[r] = A[r] * A[r, c] % 3
        others = np.nonzero(A[:, c])[0]
        others = others[others != r]
        A[others] = (A[others] - A[others, c][:, None] * A[r]) % 3
        pivots.append(c)
        r += 1
        if r == rows:
            break
    assert not np.any(A[r:, -1]), 'inconsistent system'
    x = np.zeros(cols, dtype=np.int64)
    for i, c in enumerate(pivots):
        x[c] = A[i, -1]
    return x, cols - len(pivots)


def main():
    lines = open(sys.argv[1] if len(sys.argv) > 1 else 'output.txt').read().split('\n')
    seed = int(lines[0].split('=')[1], 16)
    hx = lines[1].split('=')[1].strip()
    cm = cs = 0
    for w in range(len(hx) // 32):
        cm |= int(hx[32 * w:32 * w + 16], 16) << (64 * w)
        cs |= int(hx[32 * w + 16:32 * w + 32], 16) << (64 * w)
    c = (cm, cs)

    r = Rng(seed)
    g = random_irreducible(r, DEG_G)
    h = random_irreducible(r, DEG_H)
    gp = [ONE]
    for _ in range(K):
        gp.append(mul(gp[-1], g))
    f = mul(h, gp[K])
    df = deg(f)
    print(f'regenerated g, h; deg f = {df}')

    n_digits = 108
    G = []
    for _ in range(n_digits):
        while True:
            u = random_poly(r, df)
            if rem(u, g) != ZERO and rem(u, h) != ZERO:
                G.append(u)
                break

    order = (3 ** DEG_G - 1) * 3 ** 6

    def inv(u, m):
        return powmod(u, order - 1, m)

    def dlog(u, prec):

        m = gp[prec]
        du = rem(deriv(rem(u, gp[prec + 1])), m)
        return to_vec(rem(mul(du, inv(rem(u, m), m)), m), DEG_G * prec)

    def cube_root(u, src, dst):

        F = np.stack([to_vec(rem((1 << 3 * i, 0), gp[src]), DEG_G * src)
                      for i in range(DEG_G * dst)], axis=1)
        v, _ = solve_mod3(F, to_vec(u, DEG_G * src))
        return from_vec(v)

    def peel(u, d, m):
        for e, gi in zip(d, G):
            if e:
                u = rem(mul(u, powmod(inv(rem(gi, m), m), int(e), m)), m)
        return u

    u, src = rem(c, gp[K]), K
    trits = []
    for level in range(3):
        prec = src - 1
        A = np.stack([dlog(gi, prec) for gi in G], axis=1)
        d, null = solve_mod3(A, dlog(u, prec))
        print(f'level {level}: precision g^{src}, nullity {null}')
        trits.append(d)
        if level == 2:
            break
        u = peel(u, d, gp[src])
        dst = -(-src // 3)
        u, src = cube_root(u, src, dst), dst

    m = 0
    for t0, t1, t2 in reversed(list(zip(*trits))):
        m = m * 27 + int(t0) + 3 * int(t1) + 9 * int(t2)
    block = m.to_bytes(64, 'big')
    print(block.split(b'\0')[0].decode())


if __name__ == '__main__':
    main()
