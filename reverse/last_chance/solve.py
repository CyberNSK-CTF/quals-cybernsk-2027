#!/usr/bin/env python3
"""Static reference solution; reads only the supplied handout and raw disk."""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import subprocess

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.padding import PKCS7

U32=0xffffffff
U64=0xffffffffffffffff

def u32(p,o=0):return struct.unpack_from('<I',p,o)[0]
def u64(p,o=0):return struct.unpack_from('<Q',p,o)[0]
def fnv(p):
    v=2166136261
    for b in p:v=((v^b)*16777619)&U32
    return v
def rol(x,n):
    n&=63
    return ((x<<n)|(x>>((-n)&63)))&U64

def tea(p,k):
    a,b=struct.unpack('<II',p);s=0xc6ef3720
    for _ in range(32):
        b=(b-((((a<<4^a>>5)+a)&U32)^((s+k[(s>>11)&3])&U32)))&U32
        s=(s-0x9e3779b9)&U32
        a=(a-((((b<<4^b>>5)+b)&U32)^((s+k[s&3])&U32)))&U32
    return struct.pack('<II',a,b)

class Evidence:
    def __init__(self,path):
        self.f=open(path,'rb');h=self.read(512,512)
        if h[:8]!=b'EFI PART':raise ValueError('raw GPT required')
        table,count,stride=struct.unpack_from('<QII',h,72);self.parts=[]
        for i in range(count):
            e=self.read(table*512+i*stride,128)
            if e[:16]==bytes(16):continue
            first,last=struct.unpack_from('<QQ',e,32)
            self.parts.append((e[56:128].decode('utf-16le').rstrip('\0'),first*512,(last-first+1)*512))
        self.journal=next(o for n,o,s in self.parts if n=='lc-journal')
        self.fs=max((p for p in self.parts if p[0]!='lc-journal'),key=lambda p:p[2])[1]
        sb=self.read(self.fs+1024,1024)
        if sb[56:58]!=b'\x53\xef':raise ValueError('ext4 missing')
        self.block=1024<<u32(sb,24);self.ipg=u32(sb,40);self.isize=struct.unpack_from('<H',sb,88)[0]
        self.desc=max(32,struct.unpack_from('<H',sb,254)[0]);self.gdt=(2 if self.block==1024 else 1)*self.block
    def read(self,off,n):
        self.f.seek(off);b=self.f.read(n)
        if len(b)!=n:raise ValueError('short evidence read')
        return b
    def inode(self,num):
        group,index=divmod(num-1,self.ipg);d=self.read(self.fs+self.gdt+group*self.desc,self.desc)
        table=u32(d,8)|((u32(d,40) if self.desc>=64 else 0)<<32)
        return self.read(self.fs+table*self.block+index*self.isize,self.isize)
    def extents(self,p):
        magic,n,_,depth=struct.unpack_from('<HHHH',p)
        if magic!=0xf30a:raise ValueError('unsupported ext4 mapping')
        for i in range(n):
            e=p[12+i*12:24+i*12]
            if depth:
                child=u32(e,4)|(struct.unpack_from('<H',e,8)[0]<<32)
                yield from self.extents(self.read(self.fs+child*self.block,self.block))
            else:
                logical,length,hi,lo=struct.unpack('<IHHI',e)
                if length>32768:continue
                yield logical,length,(hi<<32)|lo
    def contents(self,num):
        i=self.inode(num);size=u32(i,4)|(u32(i,108)<<32)
        if size>64*1024*1024:raise ValueError('unexpected large file')
        if struct.unpack_from('<H',i)[0]&0xf000==0xa000 and size<=60:return i[40:40+size]
        out=bytearray(size)
        for logical,length,physical in self.extents(i[40:100]):
            start=logical*self.block;n=min(length*self.block,max(0,size-start))
            if n:out[start:start+n]=self.read(self.fs+physical*self.block,n)
        return bytes(out)
    def directory(self,num):
        p=self.contents(num);off=0;out={}
        while off+8<=len(p):
            ino,reclen,nlen,typ=struct.unpack_from('<IHBB',p,off)
            if reclen<8 or off+reclen>len(p):raise ValueError('ext4 directory record')
            if ino:out[p[off+8:off+8+nlen].decode('utf-8')]=(ino,typ)
            off+=reclen
        return out
    def lookup(self,path):
        ino=2
        for name in path.strip('/').split('/'):ino=self.directory(ino)[name][0]
        return self.contents(ino)
    def select(self,sid,ignore_crc=False,ignore_parents=False):
        raw=self.read(self.journal+304*4096,8*192);records=[raw[i:i+192] for i in range(0,len(raw),192)]
        def valid(r):return r[:8]==b'LCTXN3\0\0' and hashlib.sha256(r[:160]).digest()==r[160:192]
        def ancestry(r,seen=()):
            if not valid(r) or u32(r,24)!=7 or u64(r,8) in seen:return False
            parent=u64(r,16)
            if not parent:return r[128:160]==bytes(32)
            return any(u64(p,8)==parent and p[160:192]==r[128:160] and ancestry(p,seen+(u64(r,8),)) for p in records)
        candidates=[]
        for sector in [500,501]:
            p=self.read(self.journal+sector*4096,128)
            if p[:8]!=b'LCCKPT3\0' or (not ignore_crc and fnv(p[:124])!=u32(p,124)):continue
            for r in records:
                if valid(r) and u64(r,8)==u64(p,8) and r[160:192]==p[16:48] and r[32:48]==sid and (ignore_parents or ancestry(r)):candidates.append(r)
        if not candidates:raise ValueError('no durable checkpoint for this object')
        return max(candidates,key=lambda r:u64(r,8)),records
    def worker(self,record):
        for slot in ['a','b']:
            path='/var/lib/lastchance/slots/'+slot+'/restore';b=self.lookup(path)
            if hashlib.sha256(b).digest()==record[48:80]:return path,b
        raise ValueError('worker matching committed ABI not found')
    def pages(self,record):
        banks=struct.unpack_from('<II',record,80)
        pages=[[self.read(self.journal+(bank+j)*4096,4096) for j in range(256)] for bank in banks]
        root=hashlib.sha256(b''.join(bytes([p[0]&254])+p[1:] for group in pages for p in group)).digest()
        if root!=record[96:128]:raise ValueError('page root mismatch')
        return pages,root

def sections(binary):
    if binary[:6]!=b'\x7fELF\x02\x01':raise ValueError('ELF64 little endian required')
    off=u64(binary,40);size,count,strings=struct.unpack_from('<HHH',binary,58)
    sh=[struct.unpack_from('<IIQQQQIIQQ',binary,off+i*size) for i in range(count)]
    names=binary[sh[strings][4]:sh[strings][4]+sh[strings][5]]
    return {names[h[0]:].split(b'\0')[0].decode():binary[h[4]:h[4]+h[5]] for h in sh}

def program(binary):
    sec=sections(binary);code=sec['.text'];ro=sec['.rodata'];candidates=[]
    for start in range(len(code)-64):
        if code[start:start+4]!=b'\x0f\x0b\x00\x00':continue
        p=start;nodes=[]
        while p+64<=len(code):
            node=code[p:p+64]
            if node[:2]!=b'\x0f\x0b' or struct.unpack_from('<H',node,2)[0]!=len(nodes) or fnv(node[:60])!=u32(node,60):break
            nodes.append(node);p+=64
        if len(nodes)>=8:candidates.append(nodes)
    if len(candidates)!=1:raise ValueError('graph table not unique')
    nodes=candidates[0];profiles=[]
    for i in range(len(ro)-103):
        p=ro[i:i+104]
        if u32(p,96)<len(nodes) and fnv(p[:100])==u32(p,100):profiles.append(p)
    if len(profiles)!=1:raise ValueError('fault profile not unique')
    return nodes,profiles[0]

def emulate(binary,root,pages,record,wrong_length=False,force_arm=None):
    nodes,profile=program(binary);route=u32(record,88);cookies=[]
    for s in range(4):
        addr=0x6a0000000000+((u64(root,s*8)^u64(profile,s*8))&0xfffff)*16
        length=(4 if s&1 else 3)+(1 if wrong_length else 0)
        k=[addr&U32,addr>>32,addr*0x9e3779b9&U32,(addr>>4&U32)^length]
        cookies.append(u64(tea(profile[32+s*8:40+s*8],k)))
    lanes=[u64(profile,64+j*8)^u64(root,j*8) for j in range(4)]
    t=u64(root,24)^0x81d16e9b73a52c4f^u64(record,8);pc=u32(profile,96);trace=[]
    for _ in range(160):
        trace.append(pc);cookie=cookies[(pc^route)&3]
        k=[u32(root,j*4)^(cookie>>((j&1)*32)&U32)^(0x9e3779b9*(pc+1+j)&U32) for j in range(4)]
        p=b''.join(tea(nodes[pc][4+j:12+j],k) for j in range(0,56,8))
        op,d,sr,bit,n0,n1,v,w,target=struct.unpack('<BBBBHHQQ32s',p);d&=3;sr&=3;bit&=63
        if op==255:
            mask=hashlib.sha256(struct.pack('<5Q',*lanes,t)+record[32:48]).digest()
            return bytes(a^b for a,b in zip(target,mask)),mask,lanes,t,trace
        sample=pages[0][(pc*29+route)&255][31]
        if op==0x11:lanes[d]=(lanes[d]+(lanes[sr]^v^cookie))&U64
        elif op==0x23:lanes[d]=rol(lanes[d]^cookie,v)
        elif op==0x35:lanes[d]=((lanes[d]+sample)*(v|1))&U64
        elif op==0x47:lanes[d]^=rol((lanes[sr]+v)&U64,(cookie>>58)+1)
        else:raise ValueError('invalid instruction; signal context or object is wrong')
        t=(rol(t^lanes[d]^w^sample,9)+cookie)&U64
        choice=((lanes[d]^t^sample)>>bit)&1
        if force_arm is not None:choice=force_arm
        pc=n1 if choice else n0
        if pc>=len(nodes):raise ValueError('invalid continuation')
    raise ValueError('no terminal state')

def keys(binary,ev,record,wrong_length=False,force_arm=None,reverse_bits=False):
    pages,root=ev.pages(record)
    inner,mask,lanes,t,trace=emulate(binary,root,pages,record,wrong_length,force_arm)
    shares=[]
    for bank in range(2):
        key=bytearray(32);step=((lanes[bank]>>8)&255)|1;phase=t>>(bank*8)&255
        for j in range(256):key[j>>3]|=(pages[bank][(step*j+phase)&255][0]&1)<<((7-(j&7)) if reverse_bits else (j&7))
        shares.append(key)
    bind=hashlib.sha256(root+record[32:48]+record[48:80]+mask).digest()
    outer=bytes(shares[0][j]^shares[1][(j+13)&31]^bind[j] for j in range(32))
    return inner,outer,trace

def decrypt(vault,inner,outer):
    inside=AESGCM(outer).decrypt(vault[16:28],vault[64:],vault[:64])
    magic,n,pn,iv,expected=struct.unpack_from('<8sII16s32s',inside)
    if magic!=b'LCINNER3' or n!=len(inside)-64:raise ValueError('inner header')
    c=Cipher(algorithms.AES(inner),modes.CBC(iv)).decryptor();padded=c.update(inside[64:])+c.finalize()
    unpad=PKCS7(128).unpadder();plain=unpad.update(padded)+unpad.finalize()
    if len(plain)!=pn or hashlib.sha256(plain).digest()!=expected or plain[:4]!=b'hsqs':raise ValueError('filesystem digest')
    return plain

def recover(disk,vault_path,out):
    vault=Path(vault_path).read_bytes()
    if vault[:8]!=b'LCVAULT3':raise ValueError('snapshot v3 required')
    ev=Evidence(disk);record,_=ev.select(vault[32:48]);path,binary=ev.worker(record)
    inner,outer,trace=keys(binary,ev,record);plain=decrypt(vault,inner,outer)
    output=Path(out);output.mkdir(parents=True,exist_ok=True);(output/'recovered.squashfs').write_bytes(plain)
    subprocess.run(['unsquashfs','-no-progress','-d',str(output/'root'),str(output/'recovered.squashfs')],check=True,stdout=subprocess.DEVNULL)
    flag=(output/'root/srv/continuity/last-message.txt').read_text().splitlines()[-1]
    report={'transaction':u64(record,8),'worker':path,'trace':trace,'executed_nodes':len(trace),'static_only':True,'private_inputs':False}
    (output/'solution.json').write_text(json.dumps(report,indent=2)+'\n');ev.f.close();print(json.dumps(report,indent=2));print(flag)
    return flag,plain

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('disk');p.add_argument('snapshot');p.add_argument('out');a=p.parse_args();recover(a.disk,a.snapshot,a.out)
