"""Recover the report from the published cold-copy files (Python 3.10+)."""

import argparse
import hashlib
from itertools import product
import json
from pathlib import Path
import zlib


LINE_SIZE = 16
SETS = 4
WAYS = 2
FIFO_DEPTH = 2
PUBLIC = Path(__file__).resolve().parents[1] / "files"


class CacheReplay:
    def __init__(self, initial):

        # still in the writeback FIFO or has already reached RAM.
        self.latest = bytearray(initial)
        self.sets = [{} for _ in range(SETS)]

    def replay(self, commands):
        writebacks = []
        before_arm = before_idle = None

        def enqueue(base, data):
            snapshot = bytes(data)
            writebacks.append((base, snapshot))
            self.latest[base : base + LINE_SIZE] = snapshot

        for op, *args in commands:
            if op == "arm":
                before_arm = len(writebacks)
                continue
            if op == "idle":
                before_idle = len(writebacks)
                continue

            address = int(args[0], 16)
            base = address - address % LINE_SIZE
            ways = self.sets[base // LINE_SIZE % SETS]
            if op == "clean":
                if base in ways:
                    data, dirty = ways[base]
                    if dirty:
                        enqueue(base, data)
                        ways[base] = (data, False)
                continue

            if base in ways:
                data, dirty = ways.pop(base)
            else:
                if len(ways) == WAYS:
                    victim = next(iter(ways))
                    victim_data, victim_dirty = ways.pop(victim)
                    if victim_dirty:
                        enqueue(victim, victim_data)
                data = self.latest[base : base + LINE_SIZE]
                dirty = False
            if op == "store":
                payload = bytes.fromhex(args[1])
                offset = address - base
                data[offset : offset + len(payload)] = payload
                dirty = True
            elif op != "load":
                raise ValueError(f"unknown CPU operation: {op}")
            ways[base] = (data, dirty)

        if before_arm is None or before_idle is None or before_arm > before_idle:
            raise ValueError("invalid DMA fences")
        return writebacks, max(0, before_arm - FIFO_DEPTH), before_idle


def read_candidates(snapshots, beats, lower, upper):


    candidates = {(): lower}
    for address, length in beats:
        following = {}
        for prefix, first_cursor in candidates.items():
            for cursor in range(first_cursor, upper + 1):
                data = snapshots[cursor][address : address + length]
                key = prefix + (data,)
                following[key] = min(cursor, following.get(key, cursor))
        candidates = following
    return tuple(candidates)


def packet_layouts(trace):
    layouts = {}
    for epoch_index, epoch in enumerate(trace["epochs"]):
        for beat_index, (packet, offset, _, length) in enumerate(epoch["dma"]):
            layouts.setdefault(packet, []).append((offset, length, epoch_index, beat_index))

    for packet, layout in layouts.items():
        layout.sort()
        expected_offset = 0
        for offset, length, _, _ in layout:
            if offset != expected_offset:
                raise ValueError(f"packet {packet} has a gap or overlapping beats")
            expected_offset += length
    return layouts


def recover(directory):
    trace = json.loads((directory / "trace.json").read_text(encoding="utf-8"))
    ram = bytearray((directory / "ram-before.bin").read_bytes())
    final_ram = (directory / "ram-after.bin").read_bytes()
    replay = CacheReplay(ram)
    candidates = []

    for epoch in trace["epochs"]:
        writebacks, lower, upper = replay.replay(epoch["cpu"])
        if len(writebacks) != epoch["commits"]:
            raise ValueError(f"epoch {epoch['id']} has the wrong number of commits")
        snapshots = [bytes(ram)]
        for base, line in writebacks:
            ram[base : base + LINE_SIZE] = line
            snapshots.append(bytes(ram))
        beats = [(int(address, 16), length) for _, _, address, length in epoch["dma"]]
        candidates.append(read_candidates(snapshots, beats, lower, upper))

    if ram != final_ram:
        raise ValueError("replayed RAM does not match the final snapshot")

    layouts = packet_layouts(trace)
    probes = {packet: int(crc, 16) for packet, crc in trace["probe_crc32"].items()}
    full_mask = (1 << len(probes)) - 1
    reports = [set() for _ in range(full_mask + 1)]

    def packet_bytes(history, packet):
        return b"".join(history[epoch][beat] for _, _, epoch, beat in layouts[packet])

    for history in product(*candidates):
        report = packet_bytes(history, trace["report"])
        matched = 0
        for index, (packet, expected) in enumerate(probes.items()):
            if zlib.crc32(packet_bytes(history, packet)) == expected:
                matched |= 1 << index
        for required, possible in enumerate(reports):
            if required & matched == required:
                possible.add(report)

    if len(reports[full_mask]) != 1:
        raise ValueError(f"capture admits {len(reports[full_mask])} different reports")
    report = next(iter(reports[full_mask]))
    counts = {
        "+".join(packet for index, packet in enumerate(probes) if mask & (1 << index))
        or "no CRCs": len(possible)
        for mask, possible in enumerate(reports)
    }
    return report, counts


def format_flag(report):
    return "SSL_CTF{" + hashlib.sha256(report).hexdigest()[:32] + "}"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?", default=PUBLIC)
    parser.add_argument("--explain", action="store_true", help="show report uniqueness checks")
    args = parser.parse_args()
    report, counts = recover(args.directory)
    if args.explain:
        for probes, count in counts.items():
            print(f"{probes}: {count} distinct reports")
        print(f"Report ({len(report)} bytes): {report.hex()}")
    print(format_flag(report))
