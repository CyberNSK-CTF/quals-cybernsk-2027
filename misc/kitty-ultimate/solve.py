
import argparse
import hashlib
import hmac
import io
import json
import math
from functools import lru_cache
from pathlib import Path
import struct
import zipfile
import zlib
import time
import secrets
import urllib.request
import urllib.error


from PIL import Image


def mac(key, data): return hmac.new(key, data, hashlib.sha256).digest()


def unmask(blob, key, domain):
    result = bytearray(len(blob) - 16)
    if len(result) < 0: raise ValueError('Invalid resource')
    for off in range(0, len(result), 32):
        stream = mac(key, domain + struct.pack('<I', off // 32))
        for j, v in enumerate(blob[16 + off:16 + off + 32]): result[off + j] = v ^ stream[j]
    data = bytes(result)
    if not hmac.compare_digest(blob[:16], mac(key, domain + data)[:16]): raise ValueError('Bad key')
    return data


def parse_catalog(compressed):
    data = io.BytesIO(zlib.decompress(compressed))
    count = struct.unpack('>H', data.read(2))[0]
    if count != 45: raise ValueError('Bad catalog')
    cats = []
    for i in range(count):
        slot, rarity = data.read(2)
        cat = dict(id=slot, rarity=rarity)
        for field in ('letters', 'title', 'caption', 'asset'):
            n = struct.unpack('>H', data.read(2))[0]
            cat[field] = data.read(n).decode('utf-8')
        if slot != i or rarity > 3: raise ValueError('Bad catalog')
        cats.append(cat)
    if data.read(): raise ValueError('Trailing catalog data')
    return cats


def native_vm_roots(archive,shares):
    candidates=[]
    for path in archive.namelist():
        if not path.endswith('/libku.so'):continue
        elf=archive.read(path)
        if elf[:5]!=b'\x7fELF\x02' or elf[5]!=1:continue
        off=struct.unpack_from('<Q',elf,40)[0];entsize,count,names=struct.unpack_from('<HHH',elf,58)
        stringoff,stringsize=struct.unpack_from('<QQ',elf,off+names*entsize+24)
        strings=elf[stringoff:stringoff+stringsize]
        for i in range(count):
            header=off+i*entsize;name=struct.unpack_from('<I',elf,header)[0]
            if strings[name:].split(b'\0',1)[0]!=b'.s0':continue
            start,size=struct.unpack_from('<QQ',elf,header+24);program=elf[start:start+size]
            if len(program)!=44:raise ValueError('Unknown native VM program')
            mixed=bytearray(32)
            for index in range(32):
                value=0
                for pc in range(0,12,2):
                    op=program[32+pc]^((pc*37+0xa3)&255)
                    arg=program[33+pc]^(((pc+1)*37+0xa3)&255)
                    if op==0x13:
                        j=(index*arg+7)&31;value=program[j]^((j*91+0x5d)&255)
                    elif op==0x27:
                        shift=index%arg;value=((value<<shift)|(value>>(8-shift)))&255
                    elif op==0x3b:value^=shares[index]
                    elif op==0x4f:value^=shares[32+((index*arg+11)&31)]
                    elif op==0x61:value=(value+index*arg)&255
                    elif op==0x7d:mixed[index]=value;break
                    else:raise ValueError('Unknown VM opcode')
            candidates.append(hashlib.sha256(mixed).digest())
    return candidates


def recover(archive):
    shares, packed = archive.read('assets/s.bin'), archive.read('assets/c.bin')

    seeds = set()
    for name in archive.namelist():
        if not name.endswith('.dex'): continue
        dex = archive.read(name)
        for offset in range(0, len(dex) - 40, 2):
            if dex[offset:offset + 8] == b'\x00\x03\x01\x00\x20\x00\x00\x00':
                seeds.add(dex[offset + 8:offset + 40])
    roots=native_vm_roots(archive,shares)
    for seed in seeds:
        mixed = bytearray(32)
        for i in range(32):
            value, shift = seed[(i * 13 + 7) % 32], i % 7
            value = ((value << shift) | (value >> (8 - shift))) & 255
            mixed[i] = ((value ^ shares[i] ^ shares[32 + (i * 5 + 11) % 32]) + i * 17) & 255
        roots.append(hashlib.sha256(mixed).digest())
    for root in roots:
        try: cats = parse_catalog(unmask(packed, root, b'list'))
        except (ValueError, zlib.error, UnicodeError, struct.error): continue
        _public_by_root[root]=unmask(archive.read('assets/p.bin'),root,b'courier6')
        return root, cats
    raise ValueError('Cannot recover key vector from this APK; inspect obfuscated key mixing in DEX')


_public_by_root={}

def image_key(root, slot): return hashlib.sha256(root + b'paws/v2\0' + struct.pack('<H', slot)).digest()


def asset_image(blob, root, slot):
    clear = unmask(blob, image_key(root, slot), b'store')
    size = struct.unpack('<I', clear[12:16])[0]
    if size != len(clear) - 16: raise ValueError('Invalid frame size')
    return unseal(key_bytes(recover_secret(_public_by_root[root])),b'photo9'+struct.pack('<H',slot),clear[:12],clear[16:])


def exported_image(blob, root):
    with Image.open(io.BytesIO(blob)) as im: pixels = im.convert('RGB').tobytes()
    if pixels[:4] != mac(root, b'picture')[:4]: raise ValueError('Not an encrypted Kitty Ultimate PNG')
    slot = struct.unpack('<H', pixels[4:6])[0] ^ 0xA7D3
    length = struct.unpack('<I', pixels[18:22])[0]
    if not 0 <= slot < 45 or not 16 <= length <= len(pixels) - 22: raise ValueError('Invalid frame')
    return slot, unseal(key_bytes(recover_secret(_public_by_root[root])),b'photo9'+struct.pack('<H',slot),pixels[6:18],pixels[22:22+length])


def fragment(png):
    with Image.open(io.BytesIO(png)) as im: rgb = im.convert('RGB').tobytes()
    def read(count):
        if count * 8 > len(rgb) // 3: raise ValueError('Truncated fragment')
        out = bytearray(count)
        for n in range(count * 8): out[n // 8] |= (rgb[n * 3 + 2] & 1) << (7 - n % 8)
        return bytes(out)
    header = read(12)
    if header[:4] != b'KUF2': return None
    index, total, length, crc = struct.unpack('>BBHI', header[4:])
    if not 0 <= index < 6 or total != 6 or length > 4096: raise ValueError('Bad fragment')
    text = read(12 + length)[12:]
    if zlib.crc32(text) != crc: raise ValueError('Fragment CRC mismatch')
    prefix = f'KITTY ULTIMATE | PART {index + 1}/6\n'.encode()
    if not text.startswith(prefix): raise ValueError('Part number mismatch')
    return index, text[len(prefix):]


def tier(r):
    if not 0<=r<10000: raise ValueError('Invalid rarity roll')
    return 0 if r<6000 else 1 if r<8500 else 2 if r<9700 else 3


def weighted(cats,query,t):
    if len(query)>45: raise ValueError('Query too long')
    letters=set(query.lower())
    return [(c['id'],1+3*len(set(c['letters'])&letters)) for c in cats if c['rarity']==t]


def draw_id(cats,query,r,ticket):
    items=weighted(cats,query,tier(r))
    if not 0<=ticket<sum(w for _,w in items): raise ValueError('Invalid draw')
    for slot,weight in items:
        if ticket<weight: return slot
        ticket-=weight


def public_key(archive,root):
    public=unmask(archive.read('assets/p.bin'),root,b'courier6')
    parse(public)
    return public


from lwe import recover_secret,key_bytes,unseal,parse

def open_reward(envelope,slot,private):
    if len(envelope)!=796:raise ValueError('LWE envelope')
    return unseal(key_bytes(private),b'reward9'+bytes([slot]),envelope[:12],envelope[12:540])


def state_data(s):
    if not 0<=s['mask']<(1<<45) or not 0<=s['draws']<0x7fffffff: raise ValueError('Invalid state')
    if not s['draws']<=s['total']<=45*s['draws'] or s['mask'].bit_count()>s['draws'] or len(s['chain'])!=32:
        raise ValueError('Invalid state')
    return struct.pack('<QQI',s['mask'],s['total'],s['draws'])+s['chain']


def birth(root): return dict(mask=0,total=0,draws=0,chain=mac(root,b'birth3'))


def token(s,root):
    raw=state_data(s); return raw+mac(root,b'save3'+raw)[:16]


def load_token(blob,root):
    if len(blob)!=68 or not hmac.compare_digest(blob[52:],mac(root,b'save3'+blob[:52])[:16]): raise ValueError('State MAC mismatch')
    m,total,count=struct.unpack('<QQI',blob[:20]); s=dict(mask=m,total=total,draws=count,chain=blob[20:52]); state_data(s)
    if not count and s!=birth(root): raise ValueError('Invalid initial state')
    return s


def play_event(root,cats,before,query,r,ticket):
    slot=draw_id(cats,query,r,ticket); q=query.encode('utf-8')
    m=before['mask']|(1<<slot); total=before['total']+slot+1; count=before['draws']+1
    chain=mac(root,b'step3'+before['chain']+struct.pack('<QQIHHH',m,total,count,r,ticket,len(q))+q+bytes([slot]))
    after=dict(mask=m,total=total,draws=count,chain=chain)
    receipt=token(before,root)+struct.pack('<HHH',r,ticket,len(q))+q
    return dict(id=slot,before=before,after=after,receipt=receipt)


def validate_receipt(root,cats,slot,receipt):
    if len(receipt)<74: raise ValueError('Short receipt')
    state=load_token(receipt[:68],root); r,t,n=struct.unpack('<HHH',receipt[68:74])
    if len(receipt)!=74+n: raise ValueError('Receipt size')
    event=play_event(root,cats,state,receipt[74:].decode('utf-8'),r,t)
    if event['id']!=slot: raise ValueError('Receipt draw does not select this cat')
    return event


def album_boxes(blob,root):
    data=io.BytesIO(unmask(blob,root,b'ledger6'))
    if data.read(2)!=b'\0-': raise ValueError('Album count')
    items=[]
    for _ in range(45):
        n=struct.unpack('>H',data.read(2))[0]; b=data.read(n)
        if n!=796 or len(b)!=n: raise ValueError('Album record')
        items.append(b)
    if data.read(): raise ValueError('Trailing album data')
    return items


def record_fragment(box):
    if len(box)!=512 or box[:4]!=b'RW6\0': raise ValueError('Reward box')
    n=struct.unpack('>H',box[4:6])[0]
    if not n: return None
    if not 12<=n<=506: raise ValueError('Reward size')
    record=box[6:6+n]
    if record[:4]!=b'KUF2': raise ValueError('Reward format')
    index,total,length,crc=struct.unpack('>BBHI',record[4:12]); text=record[12:]
    prefix=f'KITTY ULTIMATE | PART {index+1}/6\n'.encode()
    if not 0<=index<6 or total!=6 or len(text)!=length or zlib.crc32(text)!=crc or not text.startswith(prefix):
        raise ValueError('Reward checksum or part number')
    return index,text[len(prefix):]


def live_envelope(blob,root,cats,public):
    with Image.open(io.BytesIO(blob)) as im: rgb=im.convert('RGB').tobytes()
    if rgb[:4]!=mac(root,b'picture')[:4]: raise ValueError('Invalid PNG marker')
    slot=struct.unpack('<H',rgb[4:6])[0]^0xA7D3
    length=struct.unpack('<I',rgb[18:22])[0]; start=(22+length+2)//3
    def read(n):
        if (start+n*8)*3>len(rgb): raise ValueError('Reward truncated')
        out=bytearray(n)
        for bit in range(n*8): out[bit//8]|=(rgb[(start+bit)*3+2]&1)<<(7-bit%8)
        return bytes(out)
    header=read(6)
    if header[:4]!=b'KUG6':raise ValueError('Export version')
    n=struct.unpack('>H',header[4:])[0]
    if not 932<=n<=1200: raise ValueError('Reward packet size')
    packet=read(6+n)[6:];fingerprint=hashlib.sha256(public).digest()
    if packet[:32]!=fingerprint:raise ValueError('Public key fingerprint')
    packet=packet[32:];nr=struct.unpack('>H',packet[:2])[0]
    receipt=packet[2:2+nr];e=validate_receipt(root,cats,slot,receipt)
    nonce=packet[2+nr:14+nr];ciphertext=packet[14+nr:]
    key=mac(root,b'live6'+bytes([slot])+state_data(e['after']))
    envelope=unmask(ciphertext,key,bytes([slot])+receipt+fingerprint+nonce)
    if len(envelope)!=796:raise ValueError('Sealed reward length')
    return slot,envelope


def rewarded_png(blob,root,cats,public):
    slot,envelope=live_envelope(blob,root,cats,public)
    open_reward(envelope,slot,recover_secret(public))
    return fragment(exported_image(blob,root)[1])


def online(root,cats,archive,out,public,server):

    session_file=out/'session.json';export_dir=out/'draws';export_dir.mkdir(exist_ok=True)
    checkpoint=json.loads(session_file.read_text()) if session_file.exists() else {}
    if checkpoint and checkpoint.get('server')!=server:raise ValueError('Use a separate output folder for another server')
    def save():
        temporary=session_file.with_suffix('.tmp');temporary.write_text(json.dumps(checkpoint),encoding='utf-8');temporary.replace(session_file)
    def post(path,data,max_bytes):
        for _ in range(10000):
            try:
                with urllib.request.urlopen(urllib.request.Request(server.rstrip('/')+path,data=data,
                        headers={'Content-Type':'application/octet-stream'}),timeout=40) as response:
                    result=response.read(max_bytes+1)
                    if len(result)>max_bytes:raise ValueError('Oversized service response')
                    return result
            except urllib.error.HTTPError as error:
                if error.code!=429:raise
                time.sleep(min(60,max(1,int(error.headers.get('Retry-After','2')))))
        raise ValueError('Too many throttled requests')
    opened=post('/v1/open',bytes.fromhex(checkpoint.get('token','')),20000)
    if opened[45:77]!=hashlib.sha256(public).digest() or parse_catalog(opened[77:])!=cats:
        raise ValueError('Service and APK releases differ')
    checkpoint.update(server=server,token=opened[:32].hex());save()
    parts={};images={};history=[]
    for path in export_dir.glob('*.png'):
        piece=rewarded_png(path.read_bytes(),root,cats,public)
        if piece:parts[piece[0]]=piece[1]
    for _ in range(5000):
        if len(parts)==6:break
        if 'pending' not in checkpoint:
            checkpoint.update(pending=secrets.token_bytes(16).hex(),query=cats[secrets.randbelow(45)]['letters']);save()
        query=checkpoint['query'].encode()
        body=bytes.fromhex(checkpoint['token'])+bytes.fromhex(checkpoint['pending'])+struct.pack('>I',len(query))+query
        response=post('/v1/draw',body,17+384*384*3)
        if len(response)!=17+384*384*3:raise ValueError('Invalid service frame')
        slot,mask,draws,earned=struct.unpack('<IQIB',response[:17])
        buffer=io.BytesIO();Image.frombytes('RGB',(384,384),response[17:]).save(buffer,format='PNG');png_data=buffer.getvalue()
        piece=rewarded_png(png_data,root,cats,public)

        if piece:
            (export_dir/f'part-{piece[0]+1}.png').write_bytes(png_data);parts[piece[0]]=piece[1]
            print(f'Earned part {piece[0]+1}/6 after {draws} server draws; {mask.bit_count()}/45 cats.',flush=True)
        if slot not in images:images[slot]=asset_image(archive.read('assets/i/'+cats[slot]['asset']),root,slot)
        history.append(dict(id=slot,query=checkpoint['query'],draws=draws,mask=mask,earned=earned))
        checkpoint.pop('pending');checkpoint.pop('query');save()
    (out/'playthrough.json').write_text(json.dumps(history,ensure_ascii=False,indent=2),encoding='utf-8')
    return list(images.items()),parts


def main():
    parser = argparse.ArgumentParser(); parser.add_argument('apk', type=Path)
    parser.add_argument('--exports', type=Path, help='Directory, ZIP, or one downloaded encrypted PNG')
    parser.add_argument('--out', type=Path, default=Path('recovered'))
    parser.add_argument('--assets-only',action='store_true',help='Negative check: photo assets no longer contain reward parts')
    parser.add_argument('--server',help='Play through the authoritative game service; progress and rate limits are enforced')
    args = parser.parse_args(); args.out.mkdir(parents=True, exist_ok=True)
    import os
    os.environ.setdefault('KITTY_LWE_CACHE',str(args.out/'lwe-secret.json'))
    with zipfile.ZipFile(args.apk) as archive:
        root,cats=recover(archive);public=public_key(archive,root)
        if args.exports:
            path = args.exports
            if path.is_dir(): raw = [p.read_bytes() for p in sorted(path.glob('*.png'))]
            elif path.suffix.lower() == '.zip':
                with zipfile.ZipFile(path) as z: raw = [z.read(n) for n in z.namelist() if n.lower().endswith('.png')]
            else: raw = [path.read_bytes()]
            images = [exported_image(blob, root) for blob in raw]
            parts={}
            for blob in raw:
                item=rewarded_png(blob,root,cats,public)
                if item: parts[item[0]]=item[1]
        elif args.assets_only:
            images = [(cat['id'], asset_image(archive.read('assets/i/' + cat['asset']), root, cat['id'])) for cat in cats]
            parts={}
        elif args.server:
            images,parts=online(root,cats,archive,args.out,public,args.server)
        else:
            raise SystemExit('Server gameplay required: reward album is absent from APK. Use --server URL or --exports earned PNGs.')
    (args.out / 'catalog.json').write_text(json.dumps(cats, ensure_ascii=False, indent=2), encoding='utf-8')
    for slot, png in images:
        (args.out / f'kitty-{slot + 1:02d}.png').write_bytes(png)
    report = {f'PART {index + 1}/6': value.decode('utf-8', errors='backslashreplace') for index, value in sorted(parts.items())}
    (args.out / 'parts.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    if set(parts) != set(range(6)): raise SystemExit(f'Found {len(parts)}/6 parts; collect more cats or replay valid draw transitions')
    flag = b''.join(parts[i] for i in range(6)).decode('utf-8')
    print(flag); (args.out / 'flag.txt').write_text(flag + '\n', encoding='utf-8')


if __name__ == '__main__': main()
