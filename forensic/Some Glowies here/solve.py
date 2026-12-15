#!/usr/bin/env python3
from __future__ import annotations
import argparse,base64,gzip,hashlib,hmac,io,json,re,shutil,struct,subprocess,sys,tempfile,zipfile,zlib
from dataclasses import dataclass
from pathlib import Path

@dataclass
class Entry:
    path: str
    address: int
    cluster: int
    size: int
    directory: bool


class FAT32:
    def __init__(self, image: bytearray, lba: int):
        self.image = image
        self.start = lba * 512
        self.bps = struct.unpack_from('<H', image, self.start + 11)[0]
        self.spc = image[self.start + 13]
        self.reserved = struct.unpack_from('<H', image, self.start + 14)[0]
        self.copies = image[self.start + 16]
        self.fatsz = struct.unpack_from('<I', image, self.start + 36)[0]
        self.root = struct.unpack_from('<I', image, self.start + 44)[0]
        self.sectors = struct.unpack_from('<I', image, self.start + 32)[0]
        if self.bps != 512 or not self.spc or not self.fatsz:
            raise ValueError('Expected the installed FAT32 TempleOS volume')
        self.cluster_size = self.bps * self.spc
        self.fat_start = self.start + self.reserved * self.bps
        self.data_start = self.start + (self.reserved + self.copies * self.fatsz) * self.bps
        self.cluster_count = (self.sectors - self.reserved - self.copies * self.fatsz) // self.spc
        length = self.fatsz * self.bps
        reference = image[self.fat_start:self.fat_start + length]
        for copy in range(1, self.copies):
            at = self.fat_start + copy * length
            if image[at:at + length] != reference:
                raise ValueError('FAT copies differ')

    def next(self, cluster: int) -> int:
        return struct.unpack_from('<I', self.image, self.fat_start + cluster * 4)[0] & 0x0fffffff

    def offset(self, cluster: int) -> int:
        if not 2 <= cluster < self.cluster_count + 2:
            raise ValueError(f'Invalid cluster {cluster}')
        return self.data_start + (cluster - 2) * self.cluster_size

    def chain(self, first: int) -> list[int]:
        if not first:
            return []
        result, seen = [], set()
        cluster = first
        while cluster < 0x0ffffff8:
            if cluster in seen:
                raise ValueError('FAT chain loop')
            self.offset(cluster)
            seen.add(cluster)
            result.append(cluster)
            cluster = self.next(cluster)
            if not cluster:
                raise ValueError('Unexpected free cluster inside live chain')
        return result

    def walk(self) -> list[Entry]:
        result = []
        visited = set()

        def visit(first, parent):
            if first in visited:
                raise ValueError('Crosslinked directory')
            visited.add(first)
            long_name = []
            for cluster in self.chain(first):
                start = self.offset(cluster)
                for at in range(start, start + self.cluster_size, 32):
                    raw = self.image[at:at + 32]
                    if raw[0] == 0:
                        return
                    if raw[0] == 0xe5:
                        long_name = []
                        continue
                    if raw[11] == 0x0f:
                        text = raw[1:11] + raw[14:26] + raw[28:32]
                        long_name.append((raw[0] & 0x1f, bytes(text)))
                        continue
                    if raw[11] & 8:
                        long_name = []
                        continue
                    if long_name:
                        name = b''.join(v for _, v in sorted(long_name)).decode('utf-16le')
                        name = name.split('\0', 1)[0].rstrip('\uffff')
                    else:
                        stem = bytes(raw[:8]).decode('ascii').rstrip()
                        ext = bytes(raw[8:11]).decode('ascii').rstrip()
                        name = stem + ('.' + ext if ext else '')
                    long_name = []
                    if name in ('.', '..'):
                        continue
                    high = struct.unpack_from('<H', raw, 20)[0]
                    low = struct.unpack_from('<H', raw, 26)[0]
                    entry = Entry(parent + '/' + name, at, high << 16 | low,
                                  struct.unpack_from('<I', raw, 28)[0], bool(raw[11] & 16))
                    result.append(entry)
                    if entry.directory:
                        visit(entry.cluster, entry.path)

        visit(self.root, '')
        return result

    def read(self, entry: Entry) -> bytes:
        return b''.join(bytes(self.image[self.offset(c):self.offset(c) + self.cluster_size])
                        for c in self.chain(entry.cluster))[:entry.size]


def compile_bf(code):
    pos=0
    def sequence():
        nonlocal pos
        out=[]
        while pos<len(code):
            c=code[pos];pos+=1
            if c==']':return out
            if c=='[':
                body=sequence();pointer=0;delta={};linear=True
                for kind,value in body:
                    if kind=='move':pointer+=value
                    elif kind=='add':delta[pointer]=delta.get(pointer,0)+value
                    else:linear=False;break
                if linear and pointer==0 and delta.get(0)==-1:out.append(('linear',tuple((k,v) for k,v in delta.items() if k)))
                else:out.append(('loop',body))
            elif c in '+-<>':
                kind='add' if c in '+-' else 'move';value=1 if c in '+>' else -1
                while pos<len(code) and code[pos]==c:pos+=1;value+=1 if c in '+>' else -1
                out.append((kind,value))
            elif c in ',.':out.append((c,0))
        return out
    tree=sequence();ops=[]
    def flatten(items):
        for kind,value in items:
            if kind=='loop':
                at=len(ops);ops.append(('[',0));flatten(value);end=len(ops);ops.append((']',at));ops[at]=('[',end)
            else:ops.append((kind,value))
    flatten(tree);return ops
OPS=[]
class VM:
    def __init__(self,seed=bytes(32)):
        self.tape=bytearray(64)
        for i in range(7):self.tape[i]=seed[i]^(i*17)
    def run(self,data):
        if len(data)!=32:raise ValueError('BF input layout')
        tape=self.tape;p=0;read=0;out=bytearray();steps=0
        for sample in range(32):
            ip=0
            while ip<len(OPS):
                c,v=OPS[ip];steps+=1
                if steps>10000000:raise ValueError('BF instruction limit')
                if c=='move':p+=v
                elif c=='add':tape[p]=(tape[p]+v)&255
                elif c=='linear':
                    value=tape[p]
                    for offset,factor in v:tape[p+offset]=(tape[p+offset]+value*factor)&255
                    tape[p]=0
                elif c==',':tape[p]=data[read];read+=1
                elif c=='.':out.append(tape[p])
                elif c=='[' and not tape[p]:ip=v
                elif c==']' and tape[p]:ip=v
                if not 0<=p<64:raise ValueError('BF tape bounds')
                ip+=1
        if read!=32 or len(out)!=32 or p:raise ValueError('BF codec layout')
        return bytes(out)



MASK=bytes.fromhex('6eba1546eb20fe7b648b57a018cd4022d84ea5731cb4530f55a47aa30a8ff7bf')

def block(key,nonce,counter):
    if len(key)!=32 or len(nonce)!=12: raise ValueError("ChaCha20 requires a 32-byte key and 12-byte nonce")
    state=list(struct.unpack('<4I',b'expand 32-byte k')+struct.unpack('<8I',key)+(counter,)+struct.unpack('<3I',nonce))
    x=state[:]
    def rot(v,n): return ((v<<n)|(v>>(32-n)))&0xffffffff
    def quarter(a,b,c,d):
        x[a]=(x[a]+x[b])&0xffffffff;x[d]=rot(x[d]^x[a],16)
        x[c]=(x[c]+x[d])&0xffffffff;x[b]=rot(x[b]^x[c],12)
        x[a]=(x[a]+x[b])&0xffffffff;x[d]=rot(x[d]^x[a],8)
        x[c]=(x[c]+x[d])&0xffffffff;x[b]=rot(x[b]^x[c],7)
    for _ in range(10):
        quarter(0,4,8,12);quarter(1,5,9,13);quarter(2,6,10,14);quarter(3,7,11,15)
        quarter(0,5,10,15);quarter(1,6,11,12);quarter(2,7,8,13);quarter(3,4,9,14)
    return struct.pack('<16I',*((a+b)&0xffffffff for a,b in zip(x,state)))

def crypt(data,key,nonce,counter):
    if len(data)>64: raise ValueError("record too long")
    return bytes(a^b for a,b in zip(data,block(key,nonce,counter)))

def u32(data): return struct.unpack('<I',data)[0]
def restore(base,journal,target):
    if len(base)!=32 or journal[:8]!=b'SJNL\x01\x00\x40\x00' or (len(journal)-8)%64: raise ValueError('journal header')
    state=base;generation=0;pending=None
    if target==0:return state
    for at in range(8,len(journal),64):
        row=journal[at:at+64]
        if row[:4]!=b'SREC' or zlib.crc32(row[:60])!=u32(row[60:]):raise ValueError('journal checksum')
        gen,parent,kind,zero,count,reserved,prev,nextcrc=struct.unpack('<IIBBBBII',row[4:24])
        if zero or reserved or count!=32:raise ValueError('journal layout')
        if kind==1:
            if parent!=generation or prev!=zlib.crc32(state):raise ValueError('journal parent')
            candidate=bytes(a^b for a,b in zip(state,row[24:56]))
            if zlib.crc32(candidate)!=nextcrc:raise ValueError('journal result')
            pending=(gen,parent,prev,nextcrc,candidate)
        elif kind==2:
            if not pending or pending[:4]!=(gen,parent,prev,nextcrc) or not any(row[24:56]):raise ValueError('journal commit')
            generation=gen;state=hmac.digest(row[24:56],pending[4]+struct.pack('<II',gen,parent),'sha256');pending=None
            if generation==target:return state
        else:raise ValueError('journal operation')
    raise ValueError('uncommitted generation')

def record(kind,tx=0,offset=0,total=0,data=b''):
    raw=b'TXN|'+struct.pack('<BIII',kind,tx,offset,total)+data
    if len(raw)+4>64:raise ValueError('record too large')
    return raw+struct.pack('<I',zlib.crc32(raw))

def parse_record(raw):
    if len(raw)<21 or raw[:4]!=b'TXN|' or zlib.crc32(raw[:-4])!=u32(raw[-4:]):raise ValueError('record checksum')
    return (*struct.unpack('<BIII',raw[4:17]),raw[17:-4])

CAPACITY=1024
class Spool:
    def __init__(self):
        self.slots=[dict(id=0,total=0,status=0,saved=0,data=bytearray(CAPACITY),seen=bytearray(CAPACITY),backup=bytearray(CAPACITY),backup_seen=bytearray(CAPACITY)) for _ in range(4)]
        self.committed={}
    def serialize(self):
        out=bytearray()
        for s in self.slots:
            out+=struct.pack('<IIBB6x',s['id'],s['total'],s['status'],s['saved'])
            for field in ('data','seen','backup','backup_seen'):out+=s[field]
        return bytes(out)
    def digest(self):return hashlib.sha256(self.serialize()).digest()
    def apply(self,raw):
        kind,tx,off,total,data=parse_record(raw)
        if kind==5:
            if tx or off or total or data:raise ValueError('END')
            return False
        existing=[s for s in self.slots if s['status'] and s['id']==tx]
        if kind==1:
            if existing or off or data or not 0<total<=CAPACITY:raise ValueError('BEGIN')
            s=next((s for s in self.slots if not s['status']),None)
            if s is None:raise ValueError('spool capacity')
            s.update(id=tx,total=total,status=1);return True
        if len(existing)!=1:raise ValueError('unknown object')
        s=existing[0]
        if s['status']!=1 or s['total']!=total:raise ValueError('object state')
        def bounds(start,count,covered=False):
            if not count or start>total or count>total-start:raise ValueError('range')
            if covered and not all(s['seen'][start:start+count]):raise ValueError('unwritten source')
        if kind in (2,8,11):
            bounds(off,len(data),kind!=2)
            for i,b in enumerate(data,off):
                if kind==2:s['data'][i]=b
                elif kind==8:s['data'][i]^=b
                else:s['data'][i]=(s['data'][i]+b)&255
                s['seen'][i]=1
        elif kind==6:
            if off or data:raise ValueError('SAVEPOINT')
            s['backup'][:]=s['data'];s['backup_seen'][:]=s['seen'];s['saved']=1
        elif kind==7:
            if off or data or not s['saved']:raise ValueError('ROLLBACK')
            s['data'][:]=s['backup'];s['seen'][:]=s['backup_seen'];s['saved']=0
        elif kind in (9,10):
            if len(data)!=8:raise ValueError('edit operands')
            a,count=struct.unpack('<II',data);bounds(off,count)
            if kind==9:
                bounds(a,count,True);s['data'][off:off+count]=s['data'][a:a+count];s['seen'][off:off+count]=bytes([1])*count
            else:
                bounds(off,count,True)
                if a>=count:raise ValueError('rotation')
                before=bytes(s['data'][off:off+count]);s['data'][off:off+count]=before[-a:]+before[:-a] if a else before
        elif kind==3:
            if off or len(data)!=4 or not all(s['seen'][:total]) or u32(data)!=zlib.crc32(s['data'][:total]):raise ValueError('COMMIT')
            s['status']=2;self.committed[tx]=bytes(s['data'][:total])
        elif kind==4:
            if off or data:raise ValueError('ABORT')
            s['status']=3
        else:raise ValueError('operation')
        return True
class Engine:
    def __init__(self,base,journal):
        self.base=base;self.journal=journal;self.vm=VM(base);self.spool=Spool();self.chain=base;self.sequence=0
    def begin(self,nonce,generation):self.nonce=nonce;self.generation=generation;self.state=restore(self.base,self.journal,generation);self.sequence=0
    def key(self):
        digest=self.spool.digest()
        material=bytes(self.state[(5*i+7)%32]^MASK[i]^self.nonce[i%12]^digest[(7*i+3)%32]^self.chain[i] for i in range(32))
        return self.vm.run(material)
    def handshake(self,data=None):
        key=self.key();plain=b'heartbeat=alive'
        if data is None:return crypt(plain,key,self.nonce,1)
        if crypt(data,key,self.nonce,1)!=plain:raise ValueError('state handshake')
    def advance(self,raw):
        ongoing=self.spool.apply(raw)
        self.chain=hmac.digest(self.chain,self.spool.digest()+struct.pack('<II',self.sequence+1,self.generation),'sha256')
        self.sequence+=1;return ongoing
    def encode(self,raw):
        key=self.key();encrypted=crypt(raw,key,self.nonce,self.sequence+2)
        frame=len(encrypted).to_bytes(2,'big')+struct.pack('<I',self.sequence)+encrypted
        self.advance(raw);return frame
    def decode(self,seq,ciphertext):
        if seq!=self.sequence:raise ValueError('record sequence')
        plain=crypt(ciphertext,self.key(),self.nonce,self.sequence+2);ongoing=self.advance(plain);return ongoing,plain

def protect_field(state,context,nonce,data):
    if len(state)!=32 or len(context)!=32 or len(nonce)!=12 or len(data)>64:raise ValueError('field protection parameters')
    vm=VM(state)
    material=bytes(state[(5*i+7)%32]^MASK[i]^context[i]^nonce[i%12] for i in range(32))
    first=vm.run(material)
    second=bytes(material[i]^first[(i+11)%32]^nonce[(i+5)%12] for i in range(32))
    return crypt(data,vm.run(second),nonce,1)

def seal_field(secret,state,context,nonce):
    if not 0<len(secret)<=54:raise ValueError('secret size')
    frame=b'KEY1'+struct.pack('<H',len(secret))+secret
    frame+=struct.pack('<I',zlib.crc32(frame))
    return protect_field(state,context,nonce,frame)

def open_field(field,base,journal):
    if field['format']!='spool-seal/1':raise ValueError('credential format')
    state=restore(base,journal,field['generation'])
    plain=protect_field(state,base64.b64decode(field['context']),base64.b64decode(field['nonce']),base64.b64decode(field['ciphertext']))
    if plain[:4]!=b'KEY1' or len(plain)!=10+int.from_bytes(plain[4:6],'little') or zlib.crc32(plain[:-4])!=u32(plain[-4:]):raise ValueError('credential integrity')
    return plain[6:-4]


def require(ok,message):
    if not ok:raise ValueError(message)

def run_tshark(pcap,*args):
    p=subprocess.run(['tshark','-n','-r',str(pcap),*args],capture_output=True,text=True)
    if p.returncode:raise RuntimeError('tshark: '+p.stderr.strip())
    return p.stdout

def recover_image(pcap,work):
    clear=work/'clear';clear.mkdir()
    run_tshark(pcap,'--export-objects',f'http,{clear}','-q')
    keys=[]
    for f in clear.iterdir():
        if zipfile.is_zipfile(f):
            with zipfile.ZipFile(f) as z:
                if 'client/keylog.txt' in z.namelist():keys.append(z.read('client/keylog.txt'))
    require(keys and len(set(keys))==1,'Missing or ambiguous TLS keylog')
    keylog=work/'keylog.txt';keylog.write_bytes(keys[0])
    dec=work/'decrypted';dec.mkdir()
    run_tshark(pcap,'-o',f'tls.keylog_file:{keylog}','--export-objects',f'http,{dec}','-q')
    images=[]
    for f in dec.iterdir():
        if f.name.startswith('templeos.img.gz') and f.read_bytes()[:2]==b'\x1f\x8b':
            images.append(gzip.decompress(f.read_bytes()))
    require(images and len(set(images))==1,'Missing or ambiguous TempleOS image')
    return images[0]

def recover_module(image):
    vol=FAT32(bytearray(image),63)
    entries=vol.walk();files={e.path.upper():e for e in entries if not e.directory}
    index=json.loads(vol.read(files['/HOME/CACHE/INDEX.JSON']))
    home=next(e for e in entries if e.path.upper()=='/HOME')
    deleted=[]
    for cluster in vol.chain(home.cluster):
        start=vol.offset(cluster)
        for at in range(start,start+vol.cluster_size,32):
            row=image[at:at+32]
            if row[0]==0xe5 and row[1:11]==b'EYSTRM BIN':deleted.append(row)
    require(len(deleted)==1,'Ambiguous deleted module record')
    row=deleted[0]
    first=(int.from_bytes(row[20:22],'little')<<16)|int.from_bytes(row[26:28],'little')
    size=u32(row[28:32]);require(size==index['size'],'Module size mismatch')
    at=vol.offset(first);binary=bytearray(image[at:at+size])
    for item in index['blocks']:
        name=Path(item['path']).name.upper()
        fragment=vol.read(files['/HOME/CACHE/'+name])
        require(len(fragment)==item['size'],'Cache block size')
        require(hashlib.sha256(fragment).hexdigest()==item['sha256'],'Cache block checksum')
        offset=item['offset'];require(0<=offset<=size-len(fragment),'Cache block bounds')
        binary[offset:offset+len(fragment)]=fragment
    require(hashlib.sha256(binary).hexdigest()==index['sha256'],'Repaired module checksum')
    require(binary[4:8]==b'TOSB' and b'spool-seal/1\0' in binary,'Unexpected module')


    chunks=re.findall(rb'[<>+.,\[\]-]{20,}',binary)
    require([len(c) for c in chunks]==[160]*15+[20],'Unexpected BF string chunk layout')
    program=b''.join(chunks).decode('ascii')
    require(len(program)==2420,'BF length')
    depth=0
    for char in program:
        depth+=(char=='[')-(char==']');require(depth>=0,'BF bracket order')
    require(depth==0,'Unbalanced BF program')
    global OPS
    OPS=compile_bf(program)
    return vol.read(files['/HOME/STATE.DAT']),vol.read(files['/HOME/STATE.LOG'])

def assemble(segments):
    mapping={}
    for seq,data in segments:
        for i,value in enumerate(data):
            at=seq+i
            require(at not in mapping or mapping[at]==value,'Conflicting TCP bytes')
            mapping[at]=value
    require(bool(mapping),'Empty TCP direction')
    first,last=min(mapping),max(mapping)
    require(len(mapping)==last-first+1,'Gap in TCP direction')
    return bytes(mapping[i] for i in range(first,last+1))

def decode_capture(pcap,base,journal):
    text=run_tshark(pcap,'-Y','tcp.port == 4444 && tcp.len > 0','-T','fields',
                   '-e','tcp.stream','-e','tcp.srcport','-e','tcp.seq_raw','-e','tcp.payload')
    streams={}

    for line in text.splitlines():
        stream,port,sequence,payload=line.split('\t')
        directions=streams.setdefault(stream,{True:[],False:[]})
        directions[port=='4444'].append((int(sequence),bytes.fromhex(payload.replace(':',''))))
    require(len(streams)==6,'Expected six collector sessions')
    engine=Engine(base,journal);records=0
    for directions in streams.values():
        server=assemble(directions[True]);client=assemble(directions[False])
        require(server[:8]==b'NHLO\x04\0\0\x10','NHLO header')
        require(client[:8]==b'HCHK\x04\0\0\x0f','HCHK header')
        require(client[23:]==b'ACK!\x04\x01\0\x01\x01','ACK header')
        engine.begin(server[8:20],u32(server[20:24]))
        engine.handshake(client[8:23])
        pos=24;ended=False
        while pos<len(server):
            require(len(server)-pos>=6,'Truncated record header')
            size=int.from_bytes(server[pos:pos+2],'big');seq=u32(server[pos+2:pos+6])
            require(21<=size<=64 and pos+6+size<=len(server),'Truncated record body')
            ongoing,_=engine.decode(seq,server[pos+6:pos+6+size]);pos+=6+size;records+=1
            if not ongoing:ended=True;break
        require(ended and pos==len(server),'Missing END or trailing server bytes')
    require(records==90,'Unexpected record count')
    require(len(engine.spool.committed)==2,'Unexpected committed object count')
    config=json.loads(engine.spool.committed[0x7433])
    require(config['schema']==2 and config['revision']==17,'Wrong configuration')
    return open_field(config['credentials']['recovery_code'],base,journal)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input',nargs='?',type=Path,default=Path(__file__).resolve().parent/'files/Some_Glowies_here.zip',help='issued ZIP or traffic.pcap')
    args=parser.parse_args()
    require(shutil.which('tshark') is not None,'Install tshark first')
    require(args.input.is_file(),'Input file does not exist')
    with tempfile.TemporaryDirectory(prefix='glowies-solve-') as directory:
        work=Path(directory)
        if zipfile.is_zipfile(args.input):
            with zipfile.ZipFile(args.input) as z:
                require(z.namelist().count('traffic.pcap')==1,'ZIP must contain one traffic.pcap')
                pcap=work/'traffic.pcap';pcap.write_bytes(z.read('traffic.pcap'))
        else:pcap=args.input.resolve()
        image=recover_image(pcap,work);base,journal=recover_module(image)
        secret=decode_capture(pcap,base,journal)
        print(secret.decode('utf-8'))

if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,AssertionError,RuntimeError,subprocess.SubprocessError,OSError) as exc:
        print(f'Solution failed: {type(exc).__name__}: {exc}',file=sys.stderr);sys.exit(1)
