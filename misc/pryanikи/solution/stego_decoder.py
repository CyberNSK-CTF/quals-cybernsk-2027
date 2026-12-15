"""Reference extractor: discovers key block, start, direction and channel order."""
import argparse
import itertools
import math
import struct
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


def ellipse_pixels(cx, cy, rx, ry):

    canvas = Image.new('1', (cx + rx + 1, cy + ry + 1))
    ImageDraw.Draw(canvas).ellipse((cx-rx, cy-ry, cx+rx, cy+ry), outline=1, width=1)
    ys, xs = np.nonzero(np.array(canvas))
    return sorted(zip(xs.tolist(), ys.tolist()),
                  key=lambda p: (math.atan2(p[1]-cy, p[0]-cx)+math.pi/2) % (2*math.pi))


def find_key_blocks(a):
    """Find byte-wide blocks in all channels, without letter coordinates."""
    height, width, _ = a.shape
    candidates = []
    for channel in range(3):
        rows = np.zeros((height, width-7), dtype=np.uint8)
        for bit in range(8):
            rows |= (a[:, bit:bit+width-7, channel] & 1) << (7-bit)
        marker = np.ones((height-13, width-7), dtype=bool)
        for i, value in enumerate(b'ARC1'):
            marker &= rows[i:i+height-13] == value
        for y, x in zip(*np.nonzero(marker)):
            if y < 2 or rows[y-1, x] != 0:
                continue
            descriptor = rows[y+4:y+14, x].tobytes()
            cx, cy, rx, ry, step, count = struct.unpack('>4HBB', descriptor)
            if not (rx > 0 and ry > 0 and 0 <= cx-rx and cx+rx < width and
                    0 <= cy-ry and cy+ry < height and 1 <= step <= 16 and count == 5):
                continue
            for key_length in range(1, min(int(y)-1, 32)+1):
                top = int(y)-1-key_length
                key = rows[top:y-1, x].tobytes()
                if not all(32 <= value <= 126 for value in key):
                    break
                candidates.append((key, (cx, cy, rx, ry, step, count),
                                   (int(x), top, int(x)+8, int(y)+14), channel))
    if not candidates:
        raise ValueError('No key/ARC1 blocks found')
    return candidates


def extract(path):
    with Image.open(path) as im:
        a = np.array(im.convert('RGB'))
    decoy = np.packbits(a[0, :, 0] & 1).tobytes().split(b'\0')[0]
    print('First-row message:', decoy.decode('utf-8'))
    candidates = find_key_blocks(a)
    successes = {}
    sync = np.frombuffer(b'\xa5\x5a', dtype=np.uint8)
    groups = {}
    for key, geometry, bbox, channel in candidates:
        groups.setdefault(geometry, []).append((key, bbox, channel))
    marker_matches = 0
    for geometry, keys in groups.items():
        cx, cy, rx, ry, step, count = geometry
        route = ellipse_pixels(cx, cy, rx, ry)
        xy = np.asarray(route)
        bit_values = a[xy[:, 1], xy[:, 0]] & 1
        starts = np.arange(len(route))[:, None]
        head_positions = np.arange(16)
        sample_positions = np.arange(len(range(0, len(route), step)))
        for direction in (1, -1):
            indices = (starts + direction*step*head_positions) % len(route)
            for channels in itertools.permutations(range(3)):
                channel_array = np.asarray(channels)
                heads = np.packbits(bit_values[indices, channel_array[head_positions % 3]], axis=1)
                for start in np.flatnonzero(np.all(heads == sync, axis=1)):
                    marker_matches += 1
                    indices_full = (int(start) + direction*step*sample_positions) % len(route)
                    bits = bit_values[indices_full, channel_array[sample_positions % 3]]
                    stream = np.packbits(bits).tobytes()[2:]
                    for size in range(count, len(stream)+1, count):
                        width = size//count
                        parts = [stream[i:i+width] for i in range(0, size, width)]
                        for order in itertools.permutations(range(count)):
                            cipher = b''.join(parts[i] for i in order)
                            for key, bbox, key_channel in keys:
                                packet = bytes(v ^ key[i % len(key)] for i, v in enumerate(cipher))
                                length = struct.unpack('>H', packet[:2])[0]
                                end = length+6
                                if not length or end > size or size-end >= count:
                                    continue
                                if packet[end:] != b'\0'*(size-end):
                                    continue
                                flag = packet[2:2+length]
                                crc = struct.unpack('>I', packet[2+length:end])[0]
                                if zlib.crc32(flag) == crc and all(32 <= v <= 126 for v in flag):
                                    identity = (flag, key, channels, order, int(start), direction)
                                    successes[identity] = (crc, bbox, key_channel, route[int(start)], geometry)
    if len(successes) != 1:
        raise ValueError(f'Expected exactly one solution, found {len(successes)}; sync candidates: {marker_matches}')
    (flag, key, channels, order, start, direction), (crc, bbox, key_channel, point, geometry) = next(iter(successes.items()))
    print('Key:', key.decode('ascii'), 'block:', bbox, 'channel:', 'RGB'[key_channel])
    print('Ellipse:', geometry[:4], 'step:', geometry[4], 'fragments:', geometry[5])
    print('Sync: a55a; candidates:', marker_matches, 'start:', point,
          'direction:', 'clockwise' if direction == 1 else 'counterclockwise')
    print('Channels:', ''.join('RGB'[c] for c in channels))
    print('Reassembly order:', order)
    print('CRC32:', f'{crc:08x}', 'OK')
    print('Flag:', flag.decode('ascii'))
    return flag


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('image', type=Path)
    extract(parser.parse_args().image)