#!/usr/bin/env python3
"""Recover the flag from cards.zip; optional native verification is explicit."""
import argparse,base64,io,os,re,shutil,struct,subprocess,tempfile,zipfile,zlib
from pathlib import Path
from PIL import Image

P=65521
MASK_OFFSET=0x1290

"""GOST 27464-87, figure4: inverse KPK-12 -> KOI-8 table.
Source: official1988 publication, physical page6 (PDF page7).
https://files.stroyinf.ru/Data/197/19753.pdf
Each row below lists16 KOI-8 values for eight zone combinations,
then the same combinations with the row pattern from the right half.
"""
MATRIX='''
26 2d 30 20 7b 7c 7d ba a8 b1 b9 60 c3 ca d1 d8
41 4a 2f 31 61 6a 7e d9 01 11 81 91 a0 a9 9f bb
42 4b 53 32 62 6b 73 da 02 12 82 16 a1 aa b2 bc
43 4c 54 33 63 6c 74 db 03 13 83 93 a2 ab b3 bd
44 4d 55 34 64 6d 75 dc 9c 9d 84 94 a3 ac b4 be
45 4e 56 35 65 6e 76 dd 09 85 0a 95 a4 ad b5 bf
46 4f 57 36 66 6f 77 de 86 08 17 96 a5 ae b6 c0
47 50 58 37 67 70 78 df 7f 87 1b 04 a6 af b7 c1
48 51 59 38 68 71 79 e0 97 18 88 98 a7 b0 b8 c2
49 52 5a 39 69 72 7a e1 8d 19 89 99 00 10 80 90
5b 5d 5c 3a c4 cb d2 e2 8e 92 8a 9a e8 ee f4 fa
2e 24 2c 23 c5 cc d3 e3 0b 8f 8b 9b e9 ef f5 fb
3c 2a 25 40 c6 cd d4 e4 0c 1c 8c 14 ea f0 f6 fc
28 29 5f 27 c7 ce d5 e5 0d 1d 05 15 eb f1 f7 fd
2b 3b 3e 3d c8 cf d6 e6 0e 1e 06 9e ec f2 f8 fe
21 5e 3f 22 c9 d0 d7 e7 0f 1f 07 1a ed f3 f9 ff
'''
ZONES=[(12,),(11,),(0,),(),(12,0),(12,11),(11,0),(12,11,0)]
LEFT=[(),(1,),(2,),(3,),(4,),(5,),(6,),(7,),(8,),(9,), (8,2),(8,3),(8,4),(8,5),(8,6),(8,7)]
RIGHT=[(8,1),(9,1),(9,2),(9,3),(9,4),(9,5),(9,6),(9,7),(9,8),(9,8,1),(9,8,2),(9,8,3),(9,8,4),(9,8,5),(9,8,6),(9,8,7)]
ROWS=[12,11,0,1,2,3,4,5,6,7,8,9]
ENCODE={};DECODE={}
for row,line in enumerate(MATRIX.strip().splitlines()):
 values=bytes.fromhex(line);assert len(values)==16
 for col,v in enumerate(values):
  holes=frozenset(ZONES[col%8]+(LEFT[row] if col<8 else RIGHT[row]))
  assert len(holes.intersection(range(1,8)))<=1
  assert v not in ENCODE and holes not in DECODE
  ENCODE[v]=holes;DECODE[holes]=v
assert len(ENCODE)==len(DECODE)==256
assert ENCODE[0x20]==frozenset()
assert ENCODE[ord('0')]==frozenset([0])
for n in range(1,10):assert ENCODE[ord(str(n))]==frozenset([n])
assert ENCODE[ord('A')]==frozenset([12,1])
def punch(v):return [int(r in ENCODE[v]) for r in ROWS]
def unpunch(bits):return DECODE[frozenset(r for r,v in zip(ROWS,bits) if v)]

def extract(archive_path):
    cards={}
    with zipfile.ZipFile(archive_path) as archive:
        for name in archive.namelist():
            if not name.lower().endswith(('.jpg','.jpeg','.png')):continue
            with Image.open(io.BytesIO(archive.read(name))) as picture:
                picture=picture.convert('RGB');sx=picture.width/3520;sy=picture.height/1500;row=[]
                for c in range(80):
                    punched=[]
                    for j,position in enumerate(ROWS):
                        x,y=round((220+39*c)*sx),round((286+85*j)*sy)
                        patch=picture.crop((x-1,y-1,x+2,y+2))
                        if sum(sum(pixel) for pixel in patch.getdata())/27<75:punched.append(position)
                    try:row.append(DECODE[frozenset(punched)])
                    except KeyError:raise ValueError(f'Illegal KPK-12 pattern: {name}, column {c+1}')
                row=bytes(row)
                if not row[72:].isdigit():raise ValueError(f'Invalid card number: {name}')
                number=int(row[72:])
                if number in cards:raise ValueError('Duplicate card number')
                cards[number]=row[:72]
    if not cards or sorted(cards)!=list(range(1,len(cards)+1)):raise ValueError('Missing or unordered card numbers')
    stream=b''.join(cards[n] for n in sorted(cards));members=[]
    while stream.startswith(b'\x1f\x8b\x08'):
        decoder=zlib.decompressobj(31);data=decoder.decompress(stream)+decoder.flush()
        if not decoder.eof:raise ValueError('Truncated gzip member')
        members.append(data);stream=decoder.unused_data
    if stream.strip(b'\0') or len(members)!=2:raise ValueError('Expected two gzip members and zero card padding')
    if not members[1].startswith(b'\x7fELF'):raise ValueError('Second member is not ELF')
    letter=base64.b64decode(bytes.fromhex(members[0].decode().strip())).decode()
    return members[0],letter,members[1]

def polynomial_system(elf):
    if zlib.adler32(elf[0x2080:0x3f60])!=0x869eb389:
        raise ValueError('Coefficient table is damaged; use the original ELF, without letter patches')
    def words(offset,n):return struct.unpack_from('<'+str(n)+'H',elf,offset)
    monomials=[(0,)*8]
    for instruction in words(0x3f60,494):
        parent,variable=instruction>>3,instruction&7
        if parent>=len(monomials):raise ValueError('Invalid monomial descriptor')
        e=list(monomials[parent]);e[variable]+=1;monomials.append(tuple(e))
    targets=words(0x2060,8);constants=words(0x2070,8);coefficients=words(0x2080,3952)
    rows=[[(constants[i]-targets[i])%P]+list(coefficients[i*494:(i+1)*494]) for i in range(8)]
    equations=[]
    for row in rows:
        terms=[]
        for coefficient,e in zip(row,monomials):
            if coefficient:terms.append(str(coefficient)+''.join(f'*x{i+1}^{power}' for i,power in enumerate(e) if power))
        equations.append('+'.join(terms) or '0')
    return monomials,rows,equations

def roots_from_singular(equations,executable,directory,timeout):
    system=directory/'system.sing'
    text='ring r=65521,(x1,x2,x3,x4,x5,x6,x7,x8),dp;\noption(redSB);\n'
    text+='ideal I='+',\n'.join(equations)+';\nideal G=std(I);\n'
    text+='int j; for(j=1;j<=size(G);j++){print(string(G[j]));}\nquit;\n'
    system.write_text(text)
    process=subprocess.run([executable,'-q',str(system)],text=True,capture_output=True,timeout=timeout)
    if process.returncode:raise RuntimeError(process.stderr or process.stdout)
    roots={}
    for line in process.stdout.splitlines():
        match=re.fullmatch(r'x([1-8])(?:([+-])(\d+))?',line.replace(' ',''))
        if match:
            variable,sign,constant=match.groups();value=int(constant or 0)
            roots[int(variable)]=(-value if sign=='+' else value)%P
    if len(roots)!=8:
        raise RuntimeError('Basis did not expose eight monic linear equations:\n'+process.stdout[-3000:])
    return [roots[i] for i in range(1,9)]

def verify_polynomials(roots,monomials,rows):
    values=[]
    for e in monomials:
        value=1
        for x,power in zip(roots,e):value=value*pow(x,power,P)%P
        values.append(value)
    if any(sum(a*b for a,b in zip(row,values))%P for row in rows):raise ValueError('Recovered roots do not satisfy the original equations')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive',type=Path)
    parser.add_argument('--singular',default=os.environ.get('SINGULAR','Singular'))
    parser.add_argument('--timeout',type=int,default=1800)
    parser.add_argument('--extract-only',type=Path,metavar='DIRECTORY')
    parser.add_argument('--verify-binary',action='store_true',help='Also run recovered ELF; requires Linux x86-64')
    args=parser.parse_args()
    encoded,letter,elf=extract(args.archive)
    if args.extract_only:
        args.extract_only.mkdir(parents=True,exist_ok=True)
        (args.extract_only/'promt.txt').write_bytes(encoded)
        (args.extract_only/'letter-readable.txt').write_text(letter)
        (args.extract_only/'program').write_bytes(elf)
        return
    singular=shutil.which(args.singular)
    if not singular:raise SystemExit('Singular not found: add it to PATH or pass --singular /path/to/Singular')
    monomials,rows,equations=polynomial_system(elf)
    with tempfile.TemporaryDirectory(prefix='coloda-solve-') as temporary:
        directory=Path(temporary)
        roots=roots_from_singular(equations,singular,directory,args.timeout)
        verify_polynomials(roots,monomials,rows)
        mask=elf[MASK_OFFSET:MASK_OFFSET+16]
        if len(mask)!=16:raise ValueError('Missing wrapper mask')
        body=bytes(a^b for a,b in zip(struct.pack('<8H',*roots),mask))
        if not re.fullmatch(rb'[A-Za-z0-9_]{16}',body):raise ValueError('Wrong wrapper offset or non-text solution')
        flag='SSL_CTF{'+body.decode()+'}'
        if args.verify_binary:
            program=directory/'program';program.write_bytes(elf);program.chmod(0o700)
            check=subprocess.run([str(program)],input=(flag+'\n').encode(),capture_output=True,timeout=5)
            if check.returncode or check.stdout.strip()!=flag.encode():raise RuntimeError('ELF rejected the recovered flag')
        print(flag)

if __name__=='__main__':main()
