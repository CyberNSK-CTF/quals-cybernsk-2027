import hashlib,hmac,json,math,os,secrets,struct,time
from pathlib import Path
from functools import lru_cache

def matrix(seed,n,m,q):
    raw=hashlib.shake_256(b'Kitty LWE matrix v9'+seed).digest(2*n*m)
    values=struct.unpack('<'+'H'*(n*m),raw)
    return [[v%q for v in values[i*n:(i+1)*n]] for i in range(m)]

def parse(public):
    if public[:4]!=b'KLW9':raise ValueError('LWE public format')
    n,m,q,bound=struct.unpack('<HHHH',public[4:12]);seed=public[12:44]
    if not 8<=n<m<=512 or q!=65521 or len(public)!=44+2*m:raise ValueError('LWE parameters')
    return n,m,q,bound,matrix(seed,n,m,q),list(struct.unpack('<'+'H'*m,public[44:]))

def new_key(n=100,m=180,bound=12):
    q=65521;seed=secrets.token_bytes(32);a=matrix(seed,n,m,q)
    s=[secrets.randbelow(q) for _ in range(n)];e=[secrets.randbelow(2*bound+1)-bound for _ in range(m)]
    b=[(sum(x*y for x,y in zip(row,s))+z)%q for row,z in zip(a,e)]
    public=b'KLW9'+struct.pack('<HHHH',n,m,q,bound)+seed+struct.pack('<'+'H'*m,*b)
    return dict(public=public.hex(),secret=s),dict(n=n,m=m,q=q,error_bound=bound)

def key_bytes(secret):return hashlib.sha256(b'Kitty LWE secret v9'+struct.pack('<'+'H'*len(secret),*secret)).digest()

def seal(key,domain,nonce,clear):
    stream=hashlib.shake_256(b'Kitty stream v9'+key+domain+nonce).digest(len(clear))
    cipher=bytes(x^y for x,y in zip(clear,stream))
    return hmac.new(key,domain+nonce+cipher,hashlib.sha256).digest()[:16]+cipher

def unseal(key,domain,nonce,box):
    if len(box)<16 or not hmac.compare_digest(box[:16],hmac.new(key,domain+nonce+box[16:],hashlib.sha256).digest()[:16]):raise ValueError('LWE ciphertext authentication')
    stream=hashlib.shake_256(b'Kitty stream v9'+key+domain+nonce).digest(len(box)-16)
    return bytes(x^y for x,y in zip(box[16:],stream))

def inverse(a,q):
    n=len(a);a=[list(r)+[int(i==j) for j in range(n)] for i,r in enumerate(a)]
    for j in range(n):
        k=next(i for i in range(j,n) if a[i][j]%q);a[j],a[k]=a[k],a[j]
        z=pow(a[j][j],-1,q);a[j]=[(x*z)%q for x in a[j]]
        for i in range(n):
            if i!=j:
                z=a[i][j];a[i]=[(x-z*y)%q for x,y in zip(a[i],a[j])]
    return [r[n:] for r in a]

@lru_cache(maxsize=8)
def recover_secret(public):
    n,m,q,bound,a,b=parse(public)
    def valid(s):return len(s)==n and all(min(z,q-z)<=bound for z in [(v-sum(x*y for x,y in zip(row,s)))%q for row,v in zip(a,b)])
    cache=os.environ.get('KITTY_LWE_CACHE')
    if cache and Path(cache).exists():
        data=json.loads(Path(cache).read_text());s=data.get('secret',[])
        if data.get('public_sha256')==hashlib.sha256(public).hexdigest() and valid(s):return tuple(s)
    from fpylll import IntegerMatrix,LLL,BKZ,FPLLL
    from fpylll.algorithms.bkz2 import BKZReduction
    FPLLL.set_threads(1);FPLLL.set_random_seed(1337)
    inv=inverse(a[:n],q);tail=[[(sum(row[k]*inv[k][j] for k in range(n)))%q for j in range(n)] for row in a[n:]]
    emb=max(1,round(bound/math.sqrt(3)));mat=IntegerMatrix(m+1,m+1)
    for i in range(n):
        mat[i,i]=1
        for j in range(m-n):mat[i,n+j]=tail[j][i]
    for i in range(n,m):mat[i,i]=q
    for j in range(m):mat[m,j]=b[j]
    mat[m,m]=emb;start=time.process_time();reducer=BKZReduction(mat)
    strategies=str(Path(__file__).with_name('fplll-strategies.json'))
    for beta in [0]+list(range(20,76,5)):
        if beta:reducer(BKZ.Param(block_size=beta,strategies=strategies,max_loops=4,flags=BKZ.MAX_LOOPS))
        else:LLL.reduction(mat)
        print(json.dumps(dict(stage='LLL' if not beta else 'BKZ-'+str(beta),cpu=round(time.process_time()-start,3))),flush=True)
        for i in range(m+1):
            if abs(mat[i,m])!=emb:continue
            err=[int(mat[i,j])*(int(mat[i,m])//emb) for j in range(m)]
            if max(map(abs,err))>bound:continue
            s=[sum(inv[j][k]*(b[k]-err[k]) for k in range(n))%q for j in range(n)]
            if not valid(s):continue
            if cache:
                path=Path(cache);path.parent.mkdir(parents=True,exist_ok=True)
                path.write_text(json.dumps(dict(public_sha256=hashlib.sha256(public).hexdigest(),secret=s,cpu=time.process_time()-start)))
            return tuple(s)
    raise ValueError('LWE reduction did not recover secret; increase BKZ effort')
