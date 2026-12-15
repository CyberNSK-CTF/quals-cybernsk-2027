"""Reference DNS capture decoder. Python standard library only."""
import argparse
import base64
import hashlib
import io
import json
import re
import struct
from pathlib import Path
from zipfile import ZipFile


def checksum_ok(data):
    data += b"\0" if len(data) & 1 else b""
    value = sum(int.from_bytes(data[i:i + 2], "big") for i in range(0, len(data), 2))
    while value > 65535:
        value = (value & 65535) + (value >> 16)
    return value == 65535


def question(data):
    if len(data) < 12:
        raise ValueError("Truncated DNS header")
    _, flags, questions, answers, _, _ = struct.unpack("!6H", data[:12])
    if questions != 1:
        raise ValueError("Expected one DNS question")
    labels = []
    offset = 12
    while True:
        if offset >= len(data):
            raise ValueError("Truncated DNS name")
        size = data[offset]
        offset += 1
        if size == 0:
            break
        if size > 63 or offset + size > len(data):
            raise ValueError("Invalid DNS label")
        labels.append(data[offset:offset + size].decode("ascii").lower())
        offset += size
    if offset + 4 > len(data) or offset - 12 > 255:
        raise ValueError("Invalid DNS question")
    qtype, qclass = struct.unpack("!HH", data[offset:offset + 4])
    if qtype != 1 or qclass != 1:
        raise ValueError("Expected an IN A question")
    if flags & 0x8000:

        answer = data[offset + 4:]
        if answers != 1 or len(answer) != 16 or answer[:2] != b"\xc0\x0c":
            raise ValueError("Invalid DNS response")
        if struct.unpack("!HHIH", answer[2:12]) != (1, 1, 0, 4):
            raise ValueError("Invalid A response")
    elif answers or offset + 4 != len(data):
        raise ValueError("Unexpected DNS query data")
    return labels, bool(flags & 0x8000)


def records(path):
    with Path(path).open("rb") as f:
        header = f.read(24)
        if len(header) != 24:
            raise ValueError("Truncated PCAP")
        if struct.unpack("<IHHIIII", header) != (0xA1B2C3D4, 2, 4, 0, 0, 65535, 1):
            raise ValueError("Expected little-endian Ethernet PCAP")
        previous = (-1, -1)
        while True:
            record = f.read(16)
            if not record:
                break
            if len(record) != 16:
                raise ValueError("Truncated PCAP record")
            sec, usec, captured, actual = struct.unpack("<4I", record)
            if not 0 <= usec < 1_000_000 or (sec, usec) < previous or captured != actual or actual > 65535:
                raise ValueError("Invalid PCAP record")
            previous = (sec, usec)
            packet = f.read(captured)
            if len(packet) != captured or len(packet) < 42 or packet[12:14] != b"\x08\x00":
                raise ValueError("Invalid Ethernet record")
            ip = packet[14:]
            if ip[0] != 0x45 or ip[9] != 17 or int.from_bytes(ip[2:4], "big") != len(ip):
                raise ValueError("Invalid IPv4/UDP record")
            if not checksum_ok(ip[:20]) or int.from_bytes(ip[6:8], "big") & 0x3FFF:
                raise ValueError("Invalid IPv4 checksum or fragmentation")
            udp = ip[20:]
            sport, dport, length, crc = struct.unpack("!4H", udp[:8])
            if length != len(udp) or 53 not in (sport, dport):
                raise ValueError("Invalid UDP record")
            pseudo = ip[12:20] + b"\0\x11" + struct.pack("!H", length)
            if crc == 0 or not checksum_ok(pseudo + udp):
                raise ValueError("Invalid UDP checksum")
            if len(udp[8:]) > 512:
                raise ValueError("Unexpected oversized DNS message")
            labels, response = question(udp[8:])
            if response != (sport == 53):
                raise ValueError("DNS direction mismatch")
            yield labels, response, ".".join(str(b) for b in ip[16:20])


def recover(path):
    sessions = {}
    stats = {"packets": 0, "dns_queries": 0, "duplicates": 0}
    for labels, response, destination in records(path):
        stats["packets"] += 1
        if response:
            continue
        stats["dns_queries"] += 1
        if len(labels) < 5 or not re.fullmatch(r"s[0-9a-f]{8}", labels[0]):
            continue
        session = labels[0][1:]
        group = sessions.setdefault(session, {"chunks": {}, "ends": set(), "hops": set(), "domains": set()})
        group["hops"].add(destination)
        group["domains"].add(".".join(labels[-2:]))
        if re.fullmatch(r"p[0-9a-f]{6}", labels[1]):
            index = int(labels[1][1:], 16)
            encoded = "".join(labels[2:-2]).upper()
            data = base64.b32decode(encoded + "=" * ((-len(encoded)) % 8))
            if index in group["chunks"]:
                if group["chunks"][index] != data:
                    raise ValueError("Conflicting retransmission")
                stats["duplicates"] += 1
            group["chunks"][index] = data
        elif re.fullmatch(r"e[0-9a-f]{6}", labels[1]):
            if len(labels) != 6 or any(not re.fullmatch(r"h[0-9a-f]{32}", v) for v in labels[2:4]):
                raise ValueError("Invalid end marker")
            group["ends"].add((int(labels[1][1:], 16), "".join(v[1:] for v in labels[2:4])))
    recovered = []
    for session, group in sessions.items():
        if len(group["ends"]) != 1:
            raise ValueError("Missing or inconsistent end marker")
        count, expected = next(iter(group["ends"]))
        if set(group["chunks"]) != set(range(count)):
            raise ValueError("Missing or unexpected transfer chunks")
        data = b"".join(group["chunks"][i] for i in range(count))
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError("Transfer SHA-256 mismatch")
        with ZipFile(io.BytesIO(data)) as z:
            if z.testzip() is not None or "pryaniki.png" not in z.namelist():
                raise ValueError("Invalid recovered image archive")
        recovered.append(data)
        stats.update(session=session, unique_chunks=count, recovered_sha256=expected,
                     recovered_bytes=len(data), hops=sorted(group["hops"]), domains=sorted(group["domains"]))
    if len(recovered) != 1:
        raise ValueError(f"Expected one transfer, found {len(recovered)}")
    return recovered[0], stats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture", type=Path)
    parser.add_argument("--out", type=Path, default=Path("recovered.zip"))
    parser.add_argument("--image-out", type=Path)
    args = parser.parse_args()
    data, stats = recover(args.capture)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(data)
    if args.image_out:
        with ZipFile(io.BytesIO(data)) as z:
            image = z.read("pryaniki.png")
        args.image_out.parent.mkdir(parents=True, exist_ok=True)
        args.image_out.write_bytes(image)
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
