#!/usr/bin/env python3
import argparse,base64,hashlib,hmac,json,os,re,shutil,struct,subprocess,tempfile,zlib,zipfile
from pathlib import Path
parser=argparse.ArgumentParser(description="Independent LYRA-9 walkthrough; uses only the supplied case")
parser.add_argument("case",type=Path)
parser.add_argument("--out",type=Path)
args=parser.parse_args()
ROOT=(args.out or Path(tempfile.mkdtemp(prefix="lyra9-solution-"))).resolve()
ROOT.mkdir(parents=True,exist_ok=True)
(ROOT/"dist").mkdir(exist_ok=True)
source=args.case.resolve()
gateway=ROOT/"gateway-repaired.img"
if gateway.exists():raise SystemExit("Choose an empty --out directory")
if zipfile.is_zipfile(source):
    with zipfile.ZipFile(source) as archive:
        images=[name for name in archive.namelist() if name.endswith(".img")]
        assert len(images)==1
        with archive.open(images[0]) as i,gateway.open("wb") as o:
            shutil.copyfileobj(i,o,1024*1024)
else:shutil.copy2(source,gateway)
def extract(inner,output):
    command='dump "'+inner+'" "'+str(output).replace('"','\\"')+'"'
    subprocess.run(["debugfs","-R",command,str(gateway)],check=True,capture_output=True)
    if not output.is_file():raise FileNotFoundError(inner)
for inner,name in [
    ("/opt/lyra9/bridge/bridge_beacon.exe","quiet_beacon.exe"),
    ("/var/lib/lyra9/telemetry/stream_0042.dat","telemetry.dat"),
    ("/var/spool/lyra9/incident.log","incident.log")]:
    extract(inner,ROOT/"dist"/name)

pe = (ROOT / "dist/quiet_beacon.exe").read_bytes()
assert pe[:2] == b"MZ"

hash_parts = (0x4DD13E02, 0x879C54A1, 0x121B8FF7)
nonce = 0xD1CEB00B
tag_salt = 0x5157A2CF
for value in (*hash_parts, nonce, tag_salt):
    assert struct.pack("<I", value) in pe
hash_value = hash_parts[0] ^ hash_parts[1] ^ hash_parts[2]


def rol(x, n):
    return ((x << n) | (x >> (32 - n))) & 0xFFFFFFFF


def next_state(x):
    return (x * 0x41C64E6D + 0x3039) & 0x7FFFFFFF


def fnv1a(data):
    h = 0x811C9DC5
    for byte in data:
        h = ((h ^ byte) * 0x01000193) & 0xFFFFFFFF
    return h


journal = {}
for line in (ROOT / "dist/incident.log").read_text().splitlines():
    parts = line.split("|")
    if len(parts) == 3:
        journal[int(parts[0], 16)] = int(parts[2], 16)
assert sorted(journal) == list(range(8))
journal_hash = fnv1a(bytes(journal[i] for i in range(8)))
table_start = pe.index(b"L9API5\0\0")
table = pe[table_start:table_start+116]
probe_hashes = [a ^ b for a,b in (struct.unpack_from('<II',table,8+i*8) for i in range(12))]
schedule = [table[104+i] ^ journal[i % 8] for i in range(12)]
assert sorted(schedule) == list(range(12))
api_mix = 0x6c795241
for i, slot in enumerate(schedule):
    api_mix = (rol(api_mix ^ probe_hashes[slot], 1+i%11) + 0x9e3779b9 + slot) & 0xffffffff
selected_tag = hash_value ^ journal_hash ^ api_mix ^ tag_salt

container = (ROOT / "dist/telemetry.dat").read_bytes()
assert container[:4] == b"QBR3" and struct.unpack_from("<I", container, 4)[0] == 4
record = None
for index in range(4):
    tag, offset, size, checksum = struct.unpack_from("<IIII", container, 8 + index * 16)
    if tag == selected_tag:
        record = container[offset:offset + size]
        assert len(record) == size and zlib.crc32(record) == checksum
        break
assert record is not None
encrypted = record


def xtea(counter, iv, key):
    v0, v1, total = counter, iv, 0
    for _ in range(32):
        v0 = (v0 + (((v1 << 4 ^ v1 >> 5) + v1) ^ (total + key[total & 3]))) & 0xFFFFFFFF
        total = (total + 0x9E3779B9) & 0xFFFFFFFF
        v1 = (v1 + (((v0 << 4 ^ v0 >> 5) + v0) ^ (total + key[(total >> 11) & 3]))) & 0xFFFFFFFF
    return struct.pack("<II", v0, v1)


stage_hash = hash_value ^ journal_hash ^ api_mix
nonce ^= rol(journal_hash, 5) ^ rol(api_mix, 11)
key = [stage_hash ^ 0xA09E667F, rol(stage_hash, 7) ^ 0xBB67AE85,
       ((stage_hash * 0x9E3779B1) & 0xFFFFFFFF) ^ 0x3C6EF372,
       (~stage_hash & 0xFFFFFFFF) ^ 0xA54FF53A]
layer = bytearray()
for pos in range(0, len(encrypted), 8):
    layer.extend(a ^ b for a, b in zip(encrypted[pos:pos + 8], xtea(pos // 8, nonce, key)))
assert layer[:4] == b"LYR3"
salt, vm_len, flag_len = struct.unpack_from("<IHH", layer, 4)
assert 12 + vm_len + flag_len == len(layer)

state = salt ^ stage_hash ^ 0x71A5C39D
code = bytearray()
for byte in layer[12:12 + vm_len]:
    state ^= (state << 13) & 0xFFFFFFFF
    state ^= state >> 17
    state ^= (state << 5) & 0xFFFFFFFF
    state &= 0xFFFFFFFF
    code.append(byte ^ (state & 255))

r = [0] * 4
ip = 0
config = {"body": ""}
while ip < len(code):
    op = code[ip]
    ip += 1
    if op == 0xFF:
        break
    if op == 0x30:
        ip += 1 + code[ip]
        continue
    dst = code[ip]
    ip += 1
    if op == 0x10:
        r[dst] = struct.unpack_from("<I", code, ip)[0]
        ip += 4
    elif op in (0x11, 0x12):
        src = code[ip]
        ip += 1
        if op == 0x11:
            r[dst] ^= r[src]
        else:
            r[dst] = (r[dst] + r[src]) & 0xFFFFFFFF
    elif op == 0x13:
        r[dst] = rol(r[dst], code[ip])
        ip += 1
    elif op == 0x14:
        r[dst] = next_state(r[dst])
    elif op == 0x20:
        config["seed"] = r[dst]
    elif op == 0x21:
        config["route_index"] = r[dst] & 255
    elif op == 0x22:
        config["max_attempts"] = r[dst] & 255
    elif op == 0x23:
        config["body"] += chr(r[dst] & 255)
    else:
        raise ValueError(f"unknown opcode {op:02x}")
else:
    raise ValueError("program ended without HALT")

alphabet = "abcdefghijklmnopqrstuvwxyz0123456789"
seed = config["seed"]
for index in range(27):
    seed = next_state(seed)
    length = 8 + (seed & 7)
    route = ""
    for _ in range(length):
        seed = next_state(seed)
        route += alphabet[seed % 36]
    if index == config["route_index"]:
        config["last_segment"] = route
        break

wrapped = layer[12 + vm_len:]
cipher = bytes(wrapped)
rc4_key = (struct.pack("<III", hash_value, journal_hash, api_mix) + config["last_segment"].encode()
           + b":" + config["body"].encode() + struct.pack("<II", salt, selected_tag))
box = list(range(256))
j = 0
for i in range(256):
    j = (j + box[i] + rc4_key[i % len(rc4_key)]) & 255
    box[i], box[j] = box[j], box[i]
i = j = 0
flag = bytearray()
for byte in cipher:
    i = (i + 1) & 255
    j = (j + box[i]) & 255
    box[i], box[j] = box[j], box[i]
    flag.append(byte ^ box[(box[i] + box[j]) & 255])
config["flag"] = flag.decode()
config["hash"] = f"0x{hash_value:08x}"
config["journal_hash"] = f"0x{journal_hash:08x}"
config["selected_tag"] = f"0x{selected_tag:08x}"
config["api_mix"] = f"0x{api_mix:08x}"
config["probe_schedule"] = schedule
print("PE:",json.dumps(config))

TARGET_RELEASE="7.2.7-arch1-1"
FIRMWARE="/usr/lib/firmware/lyra9/bridge_gsc.bin"
INDEX="/usr/lib/firmware/lyra9/bridge_gsc.idx"
PACKET="/var/spool/lyra9/array/0001.pending"
INBOX="/var/spool/lyra9/transport/0001.packet"
STATE="/var/lib/lyra9/transport/delivery.state"
def stream_xor(data, key, nonce):
    out = bytearray()
    for block in range((len(data) + 31) // 32):
        out.extend(hashlib.sha256(key + nonce + block.to_bytes(4, "little")).digest())
    return bytes(a ^ b for a, b in zip(data, out))

def kernel_keys(kernel_bytes, initramfs_bytes, peer_kernel=None, peer_initramfs=None):
    peer_kernel = kernel_bytes if peer_kernel is None else peer_kernel
    peer_initramfs = initramfs_bytes if peer_initramfs is None else peer_initramfs
    pair = hashlib.sha256(b"LYRA9-BOOT-PAIR-v3\0")
    for block in (kernel_bytes, initramfs_bytes, peer_kernel, peer_initramfs):
        pair.update(struct.pack("<Q", len(block)))
        pair.update(block)
    fingerprint = pair.hexdigest().encode()
    key = hashlib.sha256(b"LYRA9-KERNEL\0" + fingerprint).digest()
    nonce = hashlib.sha256(b"LYRA9-KERNEL-NONCE\0" + fingerprint).digest()[:16]
    return key, nonce

def unwrap_packet(container, kernel_bytes, initramfs_bytes, peer_kernel=None, peer_initramfs=None):
    assert container[:5] == b"L9WK3"
    length = int.from_bytes(container[5:7], "little")
    key, nonce = kernel_keys(kernel_bytes, initramfs_bytes, peer_kernel, peer_initramfs)
    return stream_xor(container[7:7 + length], key, nonce)
def material(route,body,sensor):
    return f'{route}|{body}|S42={sensor}|L9-VD0-9F31'.encode()

def media_key(route,body,sensor):
    return hashlib.sha256(b'LYRA9-RECOVERY-v1\0'+material(route,body,sensor)).hexdigest()

def crypt(data,key,iv):
    return subprocess.check_output(['openssl','enc','-aes-256-ctr','-K',key,'-iv',iv],input=data)

def index_mask(data,route,body,sensor):
    key=hashlib.sha256(b'LYRA9-INDEX-v3\0'+material(route,body,sensor)).digest()
    nonce=hashlib.sha256(b'LYRA9-INDEX-NONCE\0'+str(sensor).encode()).digest()[:16]
    stream=b''.join(hashlib.sha256(key+nonce+struct.pack('<I',i)).digest() for i in range((len(data)+31)//32))
    return bytes(a^b for a,b in zip(data,stream))

def decode_index(envelope,route,body,sensor):
    assert envelope['codec']=='L9IDX3'
    size=envelope['size'];assert 0<size<=65536
    assert len(envelope['lanes'])==8
    masked=bytearray(size);shift=(sensor>>3)&7
    for logical in range(8):
        lane=base64.b64decode(envelope['lanes'][(logical^(logical>>1))^shift],validate=True)
        assert len(lane)==len(masked[logical::8])
        masked[logical::8]=lane
    plain=index_mask(masked,route,body,sensor)
    assert zlib.crc32(plain)==int(envelope['crc32'],16),'index key or lane order is wrong'
    return json.loads(plain)

def reconstruct(capsule,manifest,route,body,sensor):
    assert hashlib.sha256(capsule).hexdigest()==manifest['capsule_sha256']
    assert capsule[:6]==b'L9KR2\0'
    kernel=zlib.decompress(crypt(capsule[10:],media_key(route,body,sensor),manifest['iv']))
    assert len(kernel)==int.from_bytes(capsule[6:10],'little')==manifest['kernel_size']
    assert hashlib.sha256(kernel).hexdigest()==manifest['kernel_sha256']
    return kernel
def debugfs_arg(value):
    return '"' + str(value).replace('\\', '\\\\').replace('"', '\\"') + '"'

def debugfs(image, command, writable=False):
    args = ["debugfs"] + (["-w"] if writable else []) + ["-R", command, str(image)]
    result = subprocess.run(args, text=True, capture_output=True)
    if (result.returncode or "Command not found" in result.stderr or
        "File not found" in result.stderr or "Could not" in result.stderr or
        "No space" in result.stderr or
        (writable and command.startswith("write ") and "Allocated inode:" not in result.stdout)):
        raise RuntimeError(f"debugfs {command}: {result.stdout.strip()} {result.stderr.strip()}")
    return result.stdout

def dump(image, inner, output):
    debugfs(image, f"dump {debugfs_arg(inner)} {debugfs_arg(output)}")
    if not output.exists():
        raise FileNotFoundError(inner)

def replace(image, inner, source):
    debugfs(image, f"rm {debugfs_arg(inner)}", writable=True)
    debugfs(image, f"write {debugfs_arg(source)} {debugfs_arg(inner)}", writable=True)

def parse_index(path):
    return dict(line.split("=", 1) for line in path.read_text().splitlines() if "=" in line)

def unpack(gateway, directory, route=None, body=None, sensor=None):
    directory.mkdir(parents=True, exist_ok=True)
    firmware = directory / "bridge_gsc.bin"
    index_path = directory / "bridge_gsc.idx"
    dump(gateway, FIRMWARE, firmware)
    dump(gateway, INDEX, index_path)
    index = parse_index(index_path)
    if "p0" not in index or "p1" not in index:
        if route is None or body is None or sensor is None:
            raise ValueError("bridge route, request body and recorder sample are required")
        helper = directory / "lyra9-calib"
        dump(gateway, "/usr/local/sbin/lyra9-calib", helper)
        helper.chmod(0o755)
        subprocess.run([str(helper), route, body, str(sensor), str(index_path)], check=True)
        index = parse_index(index_path)
    blob = firmware.read_bytes()
    assert blob[:6] == b"L9GSC4" and int(index["offset"]) == 4096
    compressed = directory / "slot-b.z"
    encrypted = directory / "slot-b.enc"
    encrypted.write_bytes(blob[4096:])
    subprocess.run(["openssl", "enc", "-d", "-aes-256-ctr", "-K", index["p0"],
                    "-iv", index["p1"], "-in", str(encrypted), "-out", str(compressed)], check=True)
    packed = compressed.read_bytes()
    assert len(packed) == int.from_bytes(blob[16:20], "little")
    assert zlib.crc32(packed) == int.from_bytes(blob[20:24], "little")
    peer = directory / "lyra9_peer.img"
    peer.write_bytes(zlib.decompress(packed))
    if "p2" in index:
        assert hashlib.sha256(peer.read_bytes()).hexdigest() == index["p2"]
    return peer, index, blob[:4096]

def kernel_release(kernel):
    data=kernel.read_bytes()
    if len(data)<0x210 or data[0x202:0x206]!=b'HdrS' or data[0x1fe:0x200]!=b'\x55\xaa':
        raise ValueError('expected a real x86 bzImage kernel')
    offset=0x200+struct.unpack_from('<H',data,0x20e)[0]
    if offset>=len(data): raise ValueError('invalid bzImage version offset')
    text=data[offset:data.index(b'\0',offset)].decode('ascii')
    return text.split()[0]

def initramfs_release(initramfs):
    unpack = subprocess.run(["gzip", "-cd", str(initramfs)], capture_output=True, check=True)
    marker = subprocess.run(["cpio", "-i", "--to-stdout", "etc/lyra9/initramfs-abi"],
                            input=unpack.stdout, capture_output=True, check=True)
    return marker.stdout.decode().strip()

def initramfs_module_release(initramfs):
    unpack = subprocess.run(["gzip", "-cd", str(initramfs)], capture_output=True, check=True)
    module = subprocess.run(
        ["cpio", "-i", "--to-stdout", "lib/lyra9/bootmodules/ata_piix.ko"],
        input=unpack.stdout, capture_output=True, check=True).stdout
    if not module:
        raise ValueError("initramfs is missing the ATA boot module")
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "ata_piix.ko"
        path.write_bytes(module)
        return subprocess.check_output(["modinfo", "-F", "vermagic", str(path)],
                                       text=True).split()[0]

def verify_packet(packet, route, body, sensor):
    assert packet[:5] == b"L9PK1"
    nonce = packet[5:21]
    size = int.from_bytes(packet[21:23], "little")
    cipher = packet[23:23 + size]
    tag = packet[23 + size:]
    material = f"{route}|{body}|S42={sensor}|L9-VD0-9F31".encode()
    key = hashlib.sha256(b"LYRA9-HANDOFF-v1\0" + material).digest()
    assert hmac.compare_digest(tag, hmac.new(key, packet[:23 + size], hashlib.sha256).digest()[:16])
    return stream_xor(cipher, key, nonce).decode()

def recover_media(gateway, peer, directory, route, body, sensor):
    directory.mkdir(parents=True,exist_ok=True)
    manifest_path=directory/'recovery-media.json'
    dump(peer,'/boot/recovery-media.json',manifest_path)
    manifest=decode_index(json.loads(manifest_path.read_text()),route,body,sensor)
    (directory/'recovery-media.decoded.json').write_text(json.dumps(manifest,indent=2)+'\n')
    capsule=directory/'recovery.bin'
    dump(gateway,manifest['capsule'],capsule)
    kernel=directory/'vmlinuz-recovered'
    kernel.write_bytes(reconstruct(capsule.read_bytes(),manifest,route,body,sensor))
    initramfs=directory/'initramfs-recovered.cpio.gz'
    dump(peer,manifest['initramfs'],initramfs)
    assert hashlib.sha256(initramfs.read_bytes()).hexdigest()==manifest['initramfs_sha256']
    assert manifest['target']==TARGET_RELEASE
    return kernel,initramfs

def repair(gateway, peer, kernel, initramfs, expected):
    found = kernel_release(kernel)
    if found != expected:
        raise ValueError(f"kernel ABI {found}; recovery profile requires {expected}")
    image_abi = initramfs_release(initramfs)
    if image_abi != found:
        raise ValueError(f"initramfs ABI {image_abi}; kernel ABI is {found}")
    module_abi = initramfs_module_release(initramfs)
    if module_abi != found:
        raise ValueError(f"ATA module ABI {module_abi}; kernel ABI is {found}")

    with tempfile.TemporaryDirectory() as directory:
        temp = Path(directory)
        abi = temp / "kernel-abi"
        abi.write_text(found + "\n")
        for volume in (gateway, peer):
            replace(volume, "/boot/vmlinuz", kernel)
            replace(volume, "/boot/kernel-abi", abi)
            replace(volume, "/boot/initramfs.cpio.gz", initramfs)
            replace(volume, "/etc/lyra9/initramfs-abi", abi)
        pending = temp / "0001.pending"
        dump(peer, PACKET, pending)


        return unwrap_packet(pending.read_bytes(), kernel.read_bytes(),initramfs.read_bytes())

def reseal(gateway, peer, index, header, directory, expected):
    compressed = directory / "slot-b-new.z"
    compressed.write_bytes(zlib.compress(peer.read_bytes(), 9))
    encrypted = directory / "slot-b-new.enc"
    subprocess.run(["openssl", "enc", "-aes-256-ctr", "-K", index["p0"],
                    "-iv", index["p1"], "-in", str(compressed), "-out", str(encrypted)], check=True)
    h = bytearray(header)
    h[16:20] = compressed.stat().st_size.to_bytes(4, "little")
    h[20:24] = zlib.crc32(compressed.read_bytes()).to_bytes(4, "little")
    h[64:96] = expected.encode().ljust(32, b"\0")
    firmware = directory / "bridge_gsc-new.bin"
    firmware.write_bytes(h + encrypted.read_bytes())
    replace(gateway, FIRMWARE, firmware)
    index["p2"] = hashlib.sha256(peer.read_bytes()).hexdigest()
    new_index = directory / "bridge_gsc-new.idx"
    new_index.write_text("[calibration]\n" + "\n".join(f"{k}={v}" for k, v in index.items()) + "\n")
    replace(gateway, INDEX, new_index)

def dispatch_repaired(gateway, directory, expected):
    root = directory / "runtime"

    for inner in (FIRMWARE, INDEX, "/boot/kernel-abi", "/boot/vmlinuz", "/boot/initramfs.cpio.gz", INBOX, STATE):
        target = root / inner.lstrip("/")
        target.parent.mkdir(parents=True, exist_ok=True)
        dump(gateway, inner, target)
    service=root/'usr/sbin/hw-watchd'
    service.parent.mkdir(parents=True,exist_ok=True)
    dump(gateway,'/usr/sbin/hw-watchd',service)
    service.chmod(0o755)
    subprocess.run([str(service), "--once", str(root)], check=True)
    delivered = root / INBOX.lstrip("/")
    packet = delivered.read_bytes()
    if not packet.startswith(b"L9PK1"):
        raise RuntimeError("monitor did not dispatch first packet")
    replace(gateway, INBOX, delivered)
    status = root / STATE.lstrip("/")
    if not status.read_text().startswith("QUEUED"):
        raise RuntimeError("monitor did not arm the standby uplink")
    replace(gateway, STATE, status)
    return packet

memory=ROOT/"gateway-before-peer.mem"
dump(gateway,"/var/lib/lyra9/recorder/telemetry.mem",memory)
data=memory.read_bytes()
assert data[:8]==b"LYRAMEM1" and zlib.crc32(data[:-4])==int.from_bytes(data[-4:],"little")
initial_sensor=struct.unpack_from("<i",data,16+42*4)[0]
peer,index,header=unpack(gateway,ROOT/"peer",config["last_segment"],config["body"],initial_sensor)
sensors=[]
for label,volume in (("gateway",gateway),("mirror",peer)):
    memory=ROOT/(label+"-memory.bin")
    dump(volume,"/var/lib/lyra9/recorder/telemetry.mem",memory)
    snapshot=memory.read_bytes()
    assert snapshot[:8]==b"LYRAMEM1"
    assert zlib.crc32(snapshot[:-4])==int.from_bytes(snapshot[-4:],"little")
    sensors.append(struct.unpack_from("<i",snapshot,16+42*4)[0])
assert sensors[0]==sensors[1]
sensor=sensors[0]
kernel,initramfs=recover_media(gateway,peer,ROOT/"recovery",config["last_segment"],config["body"],sensor)
inner=repair(gateway,peer,kernel,initramfs,TARGET_RELEASE)
reseal(gateway,peer,index,header,ROOT/"peer",TARGET_RELEASE)
delivered=dispatch_repaired(gateway,ROOT/"dispatch",TARGET_RELEASE)
assert delivered==inner
flag=verify_packet(delivered,config["last_segment"],config["body"],sensor)
report={"flag":flag,"route":config["last_segment"],"body":config["body"],"sensor":sensor,
        "kernel_release":kernel_release(kernel),"gateway":str(gateway),"peer":str(peer),
        "kernel":str(kernel),"initramfs":str(initramfs),"hmac_verified":True,
        "released_monitor_dispatched":True}
(ROOT/"result.json").write_text(json.dumps(report,indent=2)+"\n")
print(json.dumps(report,indent=2))
