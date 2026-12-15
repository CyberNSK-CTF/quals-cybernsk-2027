
def trim(p):
    p = list(p)
    while len(p) > 1 and p[-1] == 0:
        p.pop()
    return p

def padd(a, b, n):
    la, lb = len(a), len(b)
    m = max(la, lb)
    out = [0]*m
    for i in range(m):
        va = a[i] if i < la else 0
        vb = b[i] if i < lb else 0
        out[i] = (va + vb) % n
    return trim(out)

def psub(a, b, n):
    la, lb = len(a), len(b)
    m = max(la, lb)
    out = [0]*m
    for i in range(m):
        va = a[i] if i < la else 0
        vb = b[i] if i < lb else 0
        out[i] = (va - vb) % n
    return trim(out)

def pmulscalar(a, s, n):
    return trim([(c*s) % n for c in a])

def pmul(a, b, n):
    out = [0]*(len(a)+len(b)-1)
    for i, ca in enumerate(a):
        if ca == 0:
            continue
        for j, cb in enumerate(b):
            out[i+j] = (out[i+j] + ca*cb) % n
    return trim(out)

def pdeg(a):
    a = trim(a)
    if len(a) == 1 and a[0] == 0:
        return -1
    return len(a) - 1

def pmod(a, b, n):
    a = trim(a)
    b = trim(b)
    db = pdeg(b)
    if db < 0:
        raise ZeroDivisionError("division by zero polynomial")
    lead_b_inv = pow(b[db], -1, n)
    a = list(a)
    while pdeg(a) >= db:
        da = pdeg(a)
        coeff = (a[da] * lead_b_inv) % n
        shift = da - db
        for i, bc in enumerate(b):
            a[i+shift] = (a[i+shift] - coeff*bc) % n
        a = trim(a)
        if pdeg(a) < 0:
            break
    return trim(a)

def pgcd(a, b, n):
    a, b = trim(a), trim(b)
    while pdeg(b) >= 0:
        a, b = b, pmod(a, b, n)
    return a

def pmonic(a, n):
    a = trim(a)
    inv = pow(a[-1], -1, n)
    return pmulscalar(a, inv, n)
