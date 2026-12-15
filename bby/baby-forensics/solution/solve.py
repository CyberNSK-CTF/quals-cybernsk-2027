#!/usr/bin/env python3

"""Pure-stdlib solver for the "baby-forensics" challenge."""

import binascii
import os
import socket
import struct
import zlib

PNG_SIG = b"\x89PNG\r\n\x1a\n"
SFT_MAGIC = b"SFT1"
SFT_HDR = struct.Struct(">4sBBHIH")
T_BEGIN, T_DATA, T_END = 1, 2, 3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PCAP_PATH = os.path.join(ROOT, "files", "capture.pcap")
OUT_PATH = os.path.join(ROOT, "solution", "recovered.png")


def read_pcap(path):
    with open(path, "rb") as fh:
        raw = fh.read()
    if len(raw) < 24:
        raise ValueError("pcap too short")
    magic = raw[:4]
    if magic == b"\xd4\xc3\xb2\xa1":
        endian = "<"
    elif magic == b"\xa1\xb2\xc3\xd4":
        endian = ">"
    else:
        raise ValueError("unsupported pcap magic %r" % magic)
    global_header = struct.unpack_from(endian + "IHHiIII", raw, 0)
    if global_header[6] != 1:
        raise ValueError("expected Ethernet link type, got %d" % global_header[6])
    packets = []
    offset = 24
    while offset + 16 <= len(raw):
        _, _, incl_len, _ = struct.unpack_from(endian + "IIII", raw, offset)
        offset += 16
        payload = raw[offset:offset + incl_len]
        offset += incl_len
        parsed = parse_packet(payload)
        if parsed is not None:
            packets.append(parsed)
    return packets


def parse_packet(frame):
    if len(frame) < 14:
        return None
    if struct.unpack_from(">H", frame, 12)[0] != 0x0800:
        return None
    ip = frame[14:]
    if len(ip) < 20 or (ip[0] >> 4) != 4:
        return None
    ip_header_len = (ip[0] & 0x0F) * 4
    total_len = struct.unpack_from(">H", ip, 2)[0]
    if ip[9] != 6 or total_len < ip_header_len + 20:
        return None
    src_ip = socket.inet_ntoa(ip[12:16])
    dst_ip = socket.inet_ntoa(ip[16:20])
    tcp = ip[ip_header_len:total_len]
    sport, dport, seq, ack, off_flags = struct.unpack_from(">HHIIH", tcp, 0)
    tcp_header_len = (off_flags >> 12) * 4
    flags = off_flags & 0x01FF
    data = tcp[tcp_header_len:total_len - ip_header_len]
    return {"src": src_ip, "dst": dst_ip, "sport": sport, "dport": dport,
            "seq": seq, "ack": ack, "flags": flags, "payload": data}


def reassemble(segments):
    pieces = [(seq, data) for seq, data in segments if data]
    if not pieces:
        return b""
    pieces.sort(key=lambda item: item[0])
    base = pieces[0][0]
    buf = bytearray()
    for seq, data in pieces:
        start = (seq - base) & 0xFFFFFFFF
        if start > 0x7FFFFFFF:
            continue
        end = start + len(data)
        if end > len(buf):
            buf.extend(b"\x00" * (end - len(buf)))
        buf[start:end] = data
    return bytes(buf)


def parse_sft(stream):
    frames = []
    offset = 0
    while offset + SFT_HDR.size <= len(stream):
        magic, typ, flags, tid, seq, payload_len = SFT_HDR.unpack_from(stream, offset)
        if magic != SFT_MAGIC:
            break
        end = offset + SFT_HDR.size + payload_len
        if end > len(stream):
            break
        frames.append((typ, tid, seq, stream[offset + SFT_HDR.size:end]))
        offset = end
    return frames


def png_structure_ok(blob):
    if not blob.startswith(PNG_SIG):
        return False
    offset = 8
    seen_ihdr = False
    while offset + 12 <= len(blob):
        length = struct.unpack_from(">I", blob, offset)[0]
        kind = blob[offset + 4:offset + 8]
        if offset + 12 + length > len(blob):
            return False
        data = blob[offset + 8:offset + 8 + length]
        stored = struct.unpack_from(">I", blob, offset + 8 + length)[0]
        if (binascii.crc32(kind + data) & 0xFFFFFFFF) != stored:
            return False
        if kind == b"IHDR":
            seen_ihdr = True
        if kind == b"IEND":
            return seen_ihdr and length == 0
        offset += 12 + length
    return False


def png_text(blob):
    offset = 8
    entries = []
    while offset + 12 <= len(blob):
        length = struct.unpack_from(">I", blob, offset)[0]
        kind = blob[offset + 4:offset + 8]
        data = blob[offset + 8:offset + 8 + length]
        if kind == b"IEND":
            break
        if kind == b"tEXt":
            keyword, _, text = data.partition(b"\x00")
            entries.append((keyword.decode("latin-1"), text.decode("utf-8", "replace")))
        offset += 12 + length
    return entries


def png_geometry(blob):
    if len(blob) >= 33 and blob[12:16] == b"IHDR":
        width, height = struct.unpack_from(">II", blob, 16)
        return width, height
    return None


def main():
    packets = read_pcap(PCAP_PATH)
    directions = {}
    for pkt in packets:
        if pkt["payload"]:
            key = (pkt["src"], pkt["sport"], pkt["dst"], pkt["dport"])
            directions.setdefault(key, []).append((pkt["seq"], pkt["payload"]))

    streams = {}
    for key, segments in directions.items():
        streams[key] = reassemble(segments)

    print("PCAP packets parsed              : %d" % len(packets))
    print("Directional streams with payload: %d" % len(streams))

    transfers = []
    for key in sorted(streams, key=lambda item: (item[1], item[0])):
        stream = streams[key]
        frames = parse_sft(stream)
        groups = {}
        order = []
        for typ, tid, seq, payload in frames:
            if tid not in groups:
                groups[tid] = {"begin": None, "data": bytearray(), "crc": None}
                order.append(tid)
            group = groups[tid]
            if typ == T_BEGIN and group["begin"] is None:
                name_len = payload[0]
                name = payload[1:1 + name_len].decode("utf-8", "replace")
                total_size = struct.unpack_from(">I", payload, 1 + name_len)[0]
                key_len = payload[1 + name_len + 4]
                group["begin"] = (name, total_size, key_len)
            elif typ == T_DATA:
                group["data"].extend(payload)
            elif typ == T_END and len(payload) >= 4:
                group["crc"] = struct.unpack_from(">I", payload, 0)[0]
        for tid in order:
            transfers.append((key, tid, groups[tid]))

    print("SFT transfers parsed            : %d" % len(transfers))
    print("")

    header = ("%-4s %-6s %-20s %8s %5s %10s %-5s %-4s %s"
              % ("tid", "port", "filename", "size", "klen", "crc32", "crc", "png", "verdict"))
    print(header)
    print("-" * len(header))

    accepted = []
    for key, tid, group in transfers:
        begin = group["begin"]
        if begin is None:
            continue
        name, total_size, key_len = begin
        ciphertext = bytes(group["data"])
        stored_crc = group["crc"]
        plaintext = None
        if key_len <= 8 and len(ciphertext) >= key_len:
            xor_key = bytes(ciphertext[i] ^ PNG_SIG[i] for i in range(key_len))
            plaintext = bytes(value ^ xor_key[i % key_len]
                              for i, value in enumerate(ciphertext))
        crc_ok = False
        png_ok = False
        if plaintext is not None and stored_crc is not None:
            crc_ok = (binascii.crc32(plaintext) & 0xFFFFFFFF) == stored_crc
            png_ok = crc_ok and png_structure_ok(plaintext)
        verdict = "reject"
        if crc_ok and png_ok and len(plaintext) == total_size:
            verdict = "ACCEPT"
            accepted.append((name, total_size, stored_crc, plaintext))
        crc_text = "n/a" if stored_crc is None else "0x%08X" % stored_crc
        if plaintext is None:
            crc_state = "n/a"
        else:
            crc_state = "ok" if crc_ok else "bad"
        print("%-4d %-6d %-20s %8d %5d %10s %-5s %-4s %s"
              % (tid, key[1], name, total_size, key_len, crc_text,
                 crc_state, "yes" if png_ok else "no", verdict))

    print("")
    if len(accepted) != 1:
        raise SystemExit("expected exactly one valid PNG transfer, got %d" % len(accepted))

    name, total_size, stored_crc, plaintext = accepted[0]
    with open(OUT_PATH, "wb") as fh:
        fh.write(plaintext)

    geometry = png_geometry(plaintext)
    texts = png_text(plaintext)
    print("Accepted transfer : filename=%s size=%d crc32=0x%08X"
          % (name, total_size, stored_crc))
    print("Saved             : %s" % os.path.relpath(OUT_PATH, ROOT))
    if geometry:
        print("PNG geometry      : %dx%d RGB" % geometry)
    for keyword, text in texts:
        print("tEXt %-8s    : %s" % (keyword, text))
        if keyword == "Comment":
            print("FLAG              : %s" % text)


if __name__ == "__main__":
    main()