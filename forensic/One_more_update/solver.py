#!/usr/bin/env python3
"""Reference solve for 'Очередное обновление'. Input: the public tar.xz only."""
from __future__ import annotations

from collections import defaultdict
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tarfile
import zlib

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

BLOCK = 4096


def run(*argv: object, env: dict[str, str] | None = None) -> bytes:
    args = [str(arg) for arg in argv]
    proc = subprocess.run(args, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if proc.returncode:
        raise RuntimeError(f"{args[0]} exited {proc.returncode}: {proc.stderr.decode(errors='replace')[-1500:]}")
    return proc.stdout


def dump(image: Path, source: str, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    run("debugfs", "-R", f"dump {source} {target}", image)
    if not target.is_file():
        raise FileNotFoundError(source)


def put_json(path: Path, value: object) -> None:
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n")


def unpack_image(archive: Path, work: Path) -> tuple[Path, Path]:
    qcow = work / "bkp-station.qcow2"
    with tarfile.open(archive, "r:xz") as bundle:
        names = sorted(member.name for member in bundle.getmembers() if member.isfile())
        assert names == ["bkp-station.qcow2", "legend.txt"], names
        source = bundle.extractfile("bkp-station.qcow2")
        assert source is not None
        with qcow.open("wb") as target:
            shutil.copyfileobj(source, target, 8 * 1024 * 1024)
    raw = work / "disk.raw"
    run("qemu-img", "convert", "-O", "raw", qcow, raw)
    with raw.open("rb") as source:
        mbr = source.read(512)
    assert mbr[510:512] == b"\x55\xaa"
    partitions = []
    for i in range(4):
        entry = mbr[446 + i * 16:462 + i * 16]
        if entry[4] == 0x83:
            partitions.append(struct.unpack_from("<II", entry, 8))
    assert len(partitions) == 2, partitions
    outputs = []
    for (start, count), name in zip(partitions, ("root.ext4", "catalog.raw")):
        options = {"driver": "raw", "offset": start * 512, "size": count * 512,
                   "file": {"driver": "file", "filename": str(raw.resolve())}}
        target = work / name
        run("qemu-img", "convert", "-O", "raw", "json:" + json.dumps(options), target)
        outputs.append(target)
    raw.unlink()
    qcow.unlink()
    return outputs[0], outputs[1]


def network_prefix(work: Path) -> dict:
    entries = [json.loads(line) for line in (work / "capture-upload.log").read_text().splitlines()]
    successful = [entry for entry in entries if entry["start"] == 0 and entry["http_status"] == "201"]
    assert len(successful) == 2
    entry = successful[-1]
    assert any(item["job"] == entry["job"] and item["http_status"] == "507" for item in entries)
    receipt = json.loads(entry["response"])
    job = int(entry["job"].removeprefix("capture-"))
    display_filter = (f'http.request.method == "PUT" && '
                      f'http.request.uri == "/uploads/{entry["job"]}" && '
                      'http.content_range contains "bytes 0-"')
    data = run("tshark", "-r", work / "session.pcap",
               "-o", "tls.keylog_file:" + str(work / "tls-session.keys"),
               "-d", "tcp.port==8766,tls", "-Y", display_filter,
               "-T", "fields", "-e", "http.file_data")
    rows = [bytes.fromhex(line.decode()) for line in data.splitlines() if line]
    assert len(rows) == 1
    prefix = rows[0]
    assert len(prefix) == 2097152 and prefix.startswith(b"RCAP\r\n\x1a\n")
    assert hashlib.sha256(prefix).hexdigest() == receipt["sha256"]
    (work / "network-prefix.bin").write_bytes(prefix)
    result = dict(receipt, job=job)
    put_json(work / "network-info.json", result)
    print(f"Fresh upload job {job}, TLS prefix {len(prefix)} bytes", flush=True)
    return result


class Journal:
    """Validated ext4 JBD2 metadata versions, with inode/extent reconstruction."""
    def __init__(self, catalog: Path, journal: Path):
        self.disk = catalog.read_bytes()
        self.log = journal.read_bytes()
        assert struct.unpack_from(">I", self.log, 40)[0] in (0x12, 0x13)
        self.table = []
        for n in range(256):
            c = n
            for _ in range(8):
                c = (c >> 1) ^ (0x82F63B78 if c & 1 else 0)
            self.table.append(c)
        self.seed = self.crc(0xFFFFFFFF, self.log[48:64])
        self.first = struct.unpack_from(">I", self.log, 20)[0]
        self.count = len(self.log) // BLOCK
        commits = {struct.unpack_from(">I", self.log, offset + 8)[0]
                   for offset in range(0, len(self.log), BLOCK)
                   if self.log[offset:offset + 8] == bytes.fromhex("c03b399800000002")}
        self.records = []
        for block_number in range(self.first, self.count):
            descriptor = self.jblock(block_number)
            if descriptor[:8] != bytes.fromhex("c03b399800000001"):
                continue
            seq = struct.unpack_from(">I", descriptor, 8)[0]
            if seq not in commits or self.crc(self.seed, descriptor[:-4] + b"\0" * 4) != struct.unpack_from(">I", descriptor, BLOCK - 4)[0]:
                continue
            offset, following, transaction, valid = 12, 0, [], True
            while offset + 16 <= BLOCK - 4:
                low, flags, high, checksum = struct.unpack_from(">IIII", descriptor, offset)
                offset += 16
                if not flags & 2:
                    offset += 16
                following += 1
                data = self.jblock(block_number + following)
                if self.crc(self.crc(self.seed, struct.pack(">I", seq)), data) != checksum:
                    valid = False
                    break
                if flags & 1:
                    data = bytes.fromhex("c03b3998") + data[4:]
                transaction.append((seq, (high << 32) | low, data))
                if flags & 8:
                    break
            if valid:
                self.records.extend(transaction)
        self.versions = defaultdict(list)
        for record in sorted(self.records, key=lambda item: item[0]):
            self.versions[record[1]].append(record)
        print(f"Validated JBD2 metadata snapshots: {len(self.records)}", flush=True)

    def crc(self, seed: int, data: bytes) -> int:
        for byte in data:
            seed = self.table[(seed ^ byte) & 255] ^ (seed >> 8)
        return seed

    def jblock(self, number: int) -> bytes:
        while number >= self.count:
            number = self.first + number - self.count
        return self.log[number * BLOCK:(number + 1) * BLOCK]

    def block(self, number: int, seq: int) -> bytes:
        for version in reversed(self.versions[number]):
            if version[0] <= seq:
                return version[2]
        return self.disk[number * BLOCK:(number + 1) * BLOCK]

    def extents(self, node: bytes, seq: int) -> list[tuple[int, int, int]]:
        magic, count, maximum, depth, _ = struct.unpack_from("<HHHHI", node)
        assert magic == 0xF30A and count <= maximum and depth < 4
        result = []
        for i in range(count):
            offset = 12 + i * 12
            if depth:
                _, low, high, _ = struct.unpack_from("<IIHH", node, offset)
                result.extend(self.extents(self.block((high << 32) | low, seq), seq))
            else:
                logical, length, high, low = struct.unpack_from("<IHHI", node, offset)
                if length > 32768:
                    continue
                assert length > 0
                result.append((logical, length, (high << 32) | low))
        return result

    def file(self, inode: bytes, seq: int) -> bytes:
        size = struct.unpack_from("<I", inode, 4)[0] + (struct.unpack_from("<I", inode, 108)[0] << 32)
        out = bytearray(size)
        for logical, length, physical in self.extents(inode[40:100], seq):
            payload = b"".join(self.block(number, seq) for number in range(physical, physical + length))
            start = logical * BLOCK
            end = min(start + len(payload), size)
            out[start:end] = payload[:end - start]
        return bytes(out)

    def inode_position(self, number: int) -> tuple[int, int, int]:
        sb = self.disk[1024:2048]
        per_group = struct.unpack_from("<I", sb, 40)[0]
        inode_size = struct.unpack_from("<H", sb, 88)[0]
        descriptor_size = struct.unpack_from("<H", sb, 254)[0]
        group = (number - 1) // per_group
        descriptor = self.disk[4096 + group * descriptor_size:4096 + (group + 1) * descriptor_size]
        table = struct.unpack_from("<I", descriptor, 8)[0] + (struct.unpack_from("<I", descriptor, 40)[0] << 32)
        offset = ((number - 1) % per_group) * inode_size
        return table + offset // BLOCK, offset % BLOCK, inode_size


def deleted_files(work: Path, history: Journal) -> None:
    targets = {"recipient.p12": "recipient.p12", "incident-bkp-station.tar.gz": "diagnostic.tar.gz"}
    found, candidates, seen = {}, [], set()
    for name, output_name in targets.items():
        name_bytes, inode_numbers = name.encode(), set()
        for _, _, data in history.records:
            pos = data.find(name_bytes)
            while pos != -1:
                if pos >= 8:
                    ino, length, name_len, file_type = struct.unpack_from("<IHBB", data, pos - 8)
                    if name_len == len(name_bytes) and length >= 8 + name_len and length % 4 == 0 and file_type == 1 and 0 < ino < 1000000:
                        inode_numbers.add(ino)
                pos = data.find(name_bytes, pos + 1)
        for ino in inode_numbers:
            block, slot, inode_size = history.inode_position(ino)
            for seq, physical, data in sorted(history.records, reverse=True, key=lambda item: item[0]):
                if physical != block:
                    continue
                inode = data[slot:slot + inode_size]
                size = struct.unpack_from("<I", inode, 4)[0] + (struct.unpack_from("<I", inode, 108)[0] << 32)
                if not 0 < size < 32 << 20 or inode[40:42] != b"\x0a\xf3" or struct.unpack_from("<H", inode)[0] & 0xF000 != 0x8000:
                    continue
                try:
                    content = history.file(inode, seq)
                    if name == "recipient.p12":
                        assert content[:1] == b"0" and b"\x02\x01\x03" in content[:12]
                        temp = work / "candidate.p12"
                        temp.write_bytes(content)
                        run("openssl", "asn1parse", "-inform", "DER", "-in", temp)
                    else:
                        with tarfile.open(fileobj=io.BytesIO(content), mode="r:gz") as tar:
                            assert {"./queue.mdbx", "./site.seed", "./pending-completions.bin", "./catalog-salt.bin"} <= set(tar.getnames())
                except (AssertionError, ValueError, RuntimeError, struct.error, tarfile.TarError, EOFError):
                    continue
                digest = hashlib.sha256(content).hexdigest()
                proof = {"inode": ino, "transaction": seq, "bytes": size, "sha256": digest}
                if name == "recipient.p12":
                    if digest not in seen:
                        seen.add(digest)
                        filename = f"recipient-candidate-{seq}.p12"
                        (work / filename).write_bytes(content)
                        candidates.append(dict(proof, file=filename))
                    found.setdefault(name, proof)
                    continue
                (work / output_name).write_bytes(content)
                found[name] = proof
                break
            if name in found:
                break
    assert len(found) == 2 and len(candidates) >= 2, found
    with tarfile.open(work / "diagnostic.tar.gz", "r:gz") as tar:
        seed_file = tar.extractfile("./site.seed")
        salt_file = tar.extractfile("./catalog-salt.bin")
        assert seed_file is not None and salt_file is not None
        seed, salt = seed_file.read(), salt_file.read()
        assert seed.startswith(b"### bkp-station automated deployment\n") and len(salt) == 16
        (work / "site.seed").write_bytes(seed)
        (work / "catalog-salt.bin").write_bytes(salt)
    put_json(work / "container-candidates.json", candidates)
    put_json(work / "deleted-recovery.json", found)
    print(f"Deleted diagnostic and {len(candidates)} historical containers recovered", flush=True)


def historical_mdbx(work: Path, catalog: Path, history: Journal, wanted: dict) -> dict:
    stat = run("debugfs", "-R", "stat /queue.mdbx", catalog).decode()
    inode_number = int(re.search(r"Inode:\s+(\d+)", stat).group(1))
    block, slot, inode_size = history.inode_position(inode_number)
    seen = set()
    for seq, physical, data in sorted(history.records, reverse=True, key=lambda item: item[0]):
        if physical != block:
            continue
        inode = data[slot:slot + inode_size]
        size = struct.unpack_from("<I", inode, 4)[0] + (struct.unpack_from("<I", inode, 108)[0] << 32)
        if not 12288 <= size <= 4 << 20 or inode[40:42] != b"\x0a\xf3":
            continue
        try:
            snapshot = history.file(inode, seq)
        except (AssertionError, struct.error):
            continue
        digest = hashlib.sha256(snapshot).digest()
        if digest in seen:
            continue
        seen.add(digest)
        database = work / "queue-historical.mdbx"
        database.write_bytes(snapshot)
        Path(str(database) + "-lck").unlink(missing_ok=True)
        try:
            exported = run(work / "catalog-tool", database, "export")
        except RuntimeError:
            continue
        jobs = {}
        for line in exported.decode().splitlines():
            kind, key, value = line.split("\t")
            if kind == "jobs":
                jobs[int(key, 16)] = json.loads(value)
        for job, record in jobs.items():
            if job != wanted["job"] or record.get("volume_uuid") != wanted["volume_uuid"] or not record.get("sha256"):
                continue
            try:
                resolved = run(work / "catalog-tool", database, "resolve", job, work / "catalog-salt.bin")
            except RuntimeError:
                continue
            rows = [[job, *map(int, line.split("\t"))] for line in resolved.decode().splitlines()]
            if len(rows) != 496 or len({row[1] for row in rows}) != 496 or len({row[2] for row in rows}) != 496:
                continue
            receipt = dict(record, job=job)
            put_json(work / "receipt.json", receipt)
            put_json(work / "queue-map-partial.json", {"job": job, "records": sorted(row[1:] for row in rows)})
            print(f"Historical MDBX transaction {seq}: {len(rows)} mapped records", flush=True)
            return receipt
    raise ValueError("No complete historical MDBX transaction")


def pending_events(work: Path, job: int) -> list[list[int]]:
    partial = json.loads((work / "queue-map-partial.json").read_text())
    with tarfile.open(work / "diagnostic.tar.gz", "r:gz") as tar:
        events_file = tar.extractfile("./pending-completions.bin")
        meta_file = tar.extractfile("./pending-completions.json")
        assert events_file is not None and meta_file is not None
        payload, meta = events_file.read(), json.load(meta_file)
    assert len(payload) == 16 * 40 and meta["job"] == job and meta["event_bytes"] == 40
    events = list(struct.iter_unpack("<QQQQII", payload))
    assert len({event[2] for event in events}) == 16
    pending = [[ordinal, logical, physical, length, flags]
               for ordinal, logical, _, physical, length, flags in events]
    rows = partial["records"] + pending
    assert len(rows) == 512 and len({row[0] for row in rows}) == 512 and len({row[1] for row in rows}) == 512
    assert any(logical < 260096 and logical + length > 4096 for _, logical, _, length, _ in pending)
    put_json(work / "queue-map.json", {"job": job, "records": sorted(rows)})
    print("Sixteen pending completions joined to historical MDBX map", flush=True)
    return rows


def recover_rcap(work: Path, history: Journal, receipt: dict) -> bytes:
    prefix = (work / "network-prefix.bin").read_bytes()
    for seq, block, data in history.records:
        for offset in range(0, BLOCK, 256):
            inode = data[offset:offset + 256]
            mode = struct.unpack_from("<H", inode)[0]
            size = struct.unpack_from("<I", inode, 4)[0] + (struct.unpack_from("<I", inode, 108)[0] << 32)
            if mode & 0xF000 != 0x8000 or size != receipt["size"] or inode[40:42] != b"\x0a\xf3":
                continue
            try:
                capture = history.file(inode, seq)
                capture = prefix + capture[len(prefix):]
                if hashlib.sha256(capture).hexdigest() != receipt["sha256"]:
                    continue
            except (AssertionError, struct.error):
                continue
            (work / "recovered.rcap").write_bytes(capture)
            print(f"RCAP restored from inode history at transaction {seq}; SHA-256 matched", flush=True)
            return capture
    raise ValueError("No RCAP matches the server receipt")


def repair_index(work: Path, capture: bytes, rows: list[list[int]]) -> bytes:
    magic, version, count, size, index, chunk, crc, _ = struct.unpack_from("<8sIIQQII24s", capture)
    header = bytearray(capture[:64])
    header[36:40] = b"\0" * 4
    assert magic == b"RCAP\r\n\x1a\n" and version == 3 and chunk == BLOCK and zlib.crc32(header) == crc
    assert len(rows) == count
    by_target = {logical: (physical, length, flags) for _, logical, physical, length, flags in rows}
    fixed, restored, seen = bytearray(capture), bytearray(size), set()
    damaged = 0
    for i in range(count):
        logical, offset, length, flags = struct.unpack_from("<QQII", capture, index + i * 24)
        physical, expected_length, expected_flags = by_target[logical]
        assert (physical & 65535) == offset and length == expected_length and flags == expected_flags
        tag, actual_length, checksum, record_flags = struct.unpack_from("<IIII", capture, physical)
        data = capture[physical + 16:physical + 16 + actual_length]
        assert tag == 0x44434552 and actual_length == length and record_flags == flags and zlib.crc32(data) == checksum
        assert physical not in seen
        seen.add(physical)
        struct.pack_into("<Q", fixed, index + i * 24 + 8, physical)
        restored[logical:logical + length] = data
        damaged += offset != physical
    assert len(seen) == count
    (work / "fixed.rcap").write_bytes(fixed)
    (work / "recovered.header").write_bytes(restored)
    put_json(work / "agent-recovery.json", {"records": count, "damaged_offsets": damaged,
                                            "header_sha256": hashlib.sha256(restored).hexdigest()})
    print(f"RCAP index repaired: {damaged}/{count} offsets", flush=True)
    return bytes(restored)


def decrypt(work: Path) -> str:
    luks_output = run(work / "cryptsetup", "luksDump", "--batch-mode", "--dump-volume-key",
                      "--header", work / "recovered.header", "--key-file", work / "access.key",
                      work / "operations.volume")
    match = re.search(rb"MK dump:\s*([0-9a-f\s]+)", luks_output)
    assert match is not None
    key = bytes.fromhex(match.group(1).decode())
    assert len(key) == 64
    filesystem = work / "decrypted.ext4"
    with (work / "operations.volume").open("rb") as source, filesystem.open("wb") as target:
        sector = 0
        while block := source.read(512):
            decryptor = Cipher(algorithms.AES(key), modes.XTS(struct.pack("<Q", sector) + b"\0" * 8)).decryptor()
            target.write(decryptor.update(block) + decryptor.finalize())
            sector += 1
    for name in ("handover.p7m", "recipient.crt"):
        dump(filesystem, "/" + name, work / name)
    seed = (work / "site.seed").read_text()
    password = next(line.split(" password ", 1)[1] for line in seed.splitlines()
                    if line.startswith("d-i passwd/user-password password "))
    (work / "password.tmp").write_text(password + "\n")
    engine = (work / "gost.so").resolve()
    conf = work / "openssl-gost.cnf"
    conf.write_text("openssl_conf=init\n[init]\nengines=engines\n[engines]\ngost=section\n"
                    "[section]\nengine_id=gost\ndynamic_path=" + str(engine) + "\n"
                    "init=1\ndefault_algorithms=ALL\n")
    environment = dict(os.environ, OPENSSL_CONF=str(conf.resolve()))
    def openssl(*args: object) -> bytes:
        return run("openssl", *args, env=environment)
    recipient = openssl("x509", "-in", work / "recipient.crt", "-outform", "DER")
    candidates = json.loads((work / "container-candidates.json").read_text())
    matching = []
    for candidate in candidates:
        pem = work / (candidate["file"] + ".pem")
        openssl("pkcs12", "-in", work / candidate["file"],
                "-passin", "file:" + str(work / "password.tmp"), "-nodes", "-out", pem)
        if openssl("x509", "-in", pem, "-outform", "DER") == recipient:
            matching.append(pem)
    assert len(candidates) >= 2 and len(matching) == 1
    plain = openssl("cms", "-decrypt", "-binary", "-inform", "DER",
                    "-in", work / "handover.p7m", "-recip", work / "recipient.crt", "-inkey", matching[0])
    flags = re.findall(rb"SSL_CTF\{[^}\r\n]+\}", plain)
    assert len(flags) == 1
    flag = flags[0].decode()
    put_json(work / "result.json", {"flag": flag, "sha256": hashlib.sha256(flags[0]).hexdigest(),
                                    "selected_container": matching[0].name})
    return flag


def main() -> None:
    if len(sys.argv) not in (2, 3):
        raise SystemExit("Usage: python3 solve.py files/astra-recovery.tar.xz [workdir]")
    archive = Path(sys.argv[1]).resolve()
    work = Path(sys.argv[2]).resolve() if len(sys.argv) == 3 else Path.cwd() / "solve-work"
    work.mkdir(parents=True, exist_ok=True)
    root, catalog = unpack_image(archive, work)
    dump(catalog, "<8>", work / "journal.bin")
    for source, name in (
        ("/var/log/recovery-sync/session.pcap", "session.pcap"),
        ("/var/lib/recovery/sync/tls-session.keys", "tls-session.keys"),
        ("/var/log/recovery-sync/capture-upload.log", "capture-upload.log"),
        ("/etc/recovery/access.key", "access.key"),
        ("/var/backups/operations/operations.volume", "operations.volume"),
        ("/opt/recovery-crypto/lib/engines-3/gost.so", "gost.so"),
        ("/usr/lib/recovery-media/catalog-tool", "catalog-tool"),
        ("/usr/sbin/cryptsetup", "cryptsetup"),
    ):
        dump(root, source, work / name)
    for name in ("catalog-tool", "cryptsetup"):
        (work / name).chmod(0o755)
    wanted = network_prefix(work)
    history = Journal(catalog, work / "journal.bin")
    deleted_files(work, history)
    receipt = historical_mdbx(work, catalog, history, wanted)
    rows = pending_events(work, receipt["job"])
    capture = recover_rcap(work, history, receipt)
    repair_index(work, capture, rows)
    print(decrypt(work))


if __name__ == "__main__":
    main()
