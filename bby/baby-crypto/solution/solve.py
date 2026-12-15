#!/usr/bin/env python3
"""Solve baby-crypto: factor n via FactorDB, then RSA-OAEP-SHA256 decrypt."""

import argparse
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PUBLIC = ROOT / "files" / "public.pem"
DEFAULT_CIPHERTEXT = ROOT / "files" / "flag.enc"
DEFAULT_MIRROR = Path(__file__).resolve().parent / "factordb_response.json"
FACTORDB_API = "https://factordb.com/api?query="
TIMEOUT = 8


def load_public(path: Path) -> rsa.RSAPublicKey:
    key = serialization.load_pem_public_key(path.read_bytes())
    if not isinstance(key, rsa.RSAPublicKey):
        raise SystemExit(f"{path} is not an RSA public key")
    return key


def fetch_online(n: int) -> dict:
    url = FACTORDB_API + urllib.parse.quote(str(n))
    print(f"[*] querying FactorDB: {url}", file=sys.stderr)
    request = urllib.request.Request(url, headers={"User-Agent": "baby-crypto-solve/1.0"})
    with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
        payload = response.read()
    return json.loads(payload.decode("utf-8"))


def load_mirror(path: Path) -> dict:
    print(f"[*] using local FactorDB mirror: {path}", file=sys.stderr)
    return json.loads(path.read_text(encoding="utf-8"))


def extract_factors(data: dict, n: int) -> tuple[int, int]:
    if data.get("status") != "FF":
        raise SystemExit(f"FactorDB status is {data.get('status')!r}, need 'FF' (fully factored)")

    primes: list[int] = []
    for factor in data.get("factors", []):
        value, exponent = int(factor[0]), int(factor[1])
        if exponent != 1:
            raise SystemExit(f"unexpected exponent {exponent} for factor {value}")
        if value in (0, 1, n):
            continue
        if not is_probable_prime(value):
            raise SystemExit(f"factor {value} is not prime")
        primes.append(value)

    if len(primes) != 2:
        raise SystemExit(f"expected exactly 2 prime factors, got {len(primes)}")

    p, q = primes
    if p * q != n:
        raise SystemExit("p * q does not equal n")
    return p, q


def is_probable_prime(value: int, rounds: int = 40) -> bool:
    import secrets

    if value < 2:
        return False
    small_primes = (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37)
    for prime in small_primes:
        if value % prime == 0:
            return value == prime

    d, s = value - 1, 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for _ in range(rounds):
        a = secrets.randbelow(value - 3) + 2
        x = pow(a, d, value)
        if x in (1, value - 1):
            continue
        for _ in range(s - 1):
            x = pow(x, 2, value)
            if x == value - 1:
                break
        else:
            return False
    return True


def build_private_key(p: int, q: int, e: int, n: int) -> rsa.RSAPrivateKey:
    if p * q != n:
        raise SystemExit("factor product mismatch")
    if p == q:
        raise SystemExit("p and q must differ")
    phi = (p - 1) * (q - 1)
    d = pow(e, -1, phi)
    numbers = rsa.RSAPrivateNumbers(
        p=p,
        q=q,
        d=d,
        dmp1=d % (p - 1),
        dmq1=d % (q - 1),
        iqmp=pow(q, -1, p),
        public_numbers=rsa.RSAPublicNumbers(e, n),
    )
    return numbers.private_key()


def main() -> None:
    parser = argparse.ArgumentParser(description="baby-crypto solver")
    parser.add_argument("--mirror", action="store_true", help="force local FactorDB mirror fallback")
    parser.add_argument("--public", type=Path, default=DEFAULT_PUBLIC)
    parser.add_argument("--ciphertext", type=Path, default=DEFAULT_CIPHERTEXT)
    parser.add_argument("--mirror-file", type=Path, default=DEFAULT_MIRROR)
    args = parser.parse_args()

    public_key = load_public(args.public)
    numbers = public_key.public_numbers()
    n, e = numbers.n, numbers.e
    print(f"[*] n = {n}")
    print(f"[*] n bits = {n.bit_length()}, e = {e}", file=sys.stderr)

    data = None
    if not args.mirror:
        try:
            data = fetch_online(n)
            if data.get("status") != "FF":
                raise ValueError(f"FactorDB status is {data.get('status')!r}, need 'FF'")
        except Exception as exc:
            print(f"[!] online lookup failed: {exc}", file=sys.stderr)
            data = None
    if data is None:
        if not args.mirror:
            print("[!] falling back to local mirror", file=sys.stderr)
        data = load_mirror(args.mirror_file)

    p, q = extract_factors(data, n)
    print(f"[*] p = {p}")
    print(f"[*] q = {q}")

    private_key = build_private_key(p, q, e, n)
    oaep = padding.OAEP(
        mgf=padding.MGF1(algorithm=hashes.SHA256()),
        algorithm=hashes.SHA256(),
        label=None,
    )
    ciphertext = args.ciphertext.read_bytes()
    plaintext = private_key.decrypt(ciphertext, oaep)
    print(plaintext.decode("utf-8"))


if __name__ == "__main__":
    main()