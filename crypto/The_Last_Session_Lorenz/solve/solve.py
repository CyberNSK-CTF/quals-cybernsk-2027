#!/usr/bin/env sage -python
"""Participant-side solve using only traffic.txt and the diagnostic service."""
from __future__ import annotations

import argparse
import hashlib
import itertools
import json
import runpy
import socket
import time
from pathlib import Path
from sage.all import Matrix, ZZ

ROOT = Path(__file__).resolve().parents[1]
CIPHER = runpy.run_path(str(ROOT/'files/terminal.py'), run_name='public_cipher')
ERROR_BOUND = 256
SCALE = 2 * ERROR_BOUND


def request(reader, writer, command):
    while True:
        writer.write(command + '\n')
        writer.flush()
        line = reader.readline()
        if not line:
            raise RuntimeError('service disconnected while reading a response')
        response = json.loads(line)
        if response.get('error') == 'Too many requests':
            time.sleep(int(response['retry_after_ms']) / 1000 + 0.05)
            continue
        if 'error' in response:
            raise RuntimeError(f'service rejected {command!r}: {response}')


        time.sleep(1.05)
        return response


def collect(host, port, traffic):
    profiles, readings = {}, {}
    with socket.create_connection((host, port), timeout=30) as sock:
        reader = sock.makefile('r', encoding='utf-8')
        writer = sock.makefile('w', encoding='utf-8')
        first = reader.readline().rstrip()
        if first.startswith('+'):
            for line in reader:
                if line.rstrip() == first:
                    break
        request(reader, writer, 'format json')
        station = request(reader, writer, 'profile')
        if station.get('version') != 'TLS-Lorenz-rework-2':
            raise ValueError('unexpected station profile version')
        if station['station_id'] != traffic['station_id']:
            raise ValueError('traffic and service refer to different stations')
        for channel in range(12):
            profile = request(reader, writer, f'profile {channel}')
            if profile['profile'] != channel:
                raise ValueError('wrong calibration channel')
            weights = list(map(ZZ, profile['weights']))
            if profile['wheel'] != CIPHER['WHEEL_NAMES'][channel] or len(weights) != CIPHER['WHEEL_PERIODS'][channel]:
                raise ValueError('weight list does not match the wheel table')
            if any(weight <= 0 or weight.nbits() != 512 for weight in weights):
                raise ValueError('invalid public contact weights')
            profiles[channel] = weights
            sample = request(reader, writer, f'sample {channel}')
            if sample['sample'] != channel or sample['wheel'] != profile['wheel']:
                raise ValueError('reading does not match its calibration profile')
            readings[channel] = ZZ(sample['reading'])
            print(f"{channel+1:02}/12 {profile['wheel']}: calibration and reading collected", flush=True)
        writer.write('quit\n')
        writer.flush()
    return profiles, readings


def recover_edges(weights, reading):
    n = len(weights)
    basis = Matrix(ZZ, n+1, n+1)
    for i, weight in enumerate(weights):
        basis[i, i] = 2*SCALE
        basis[i, n] = weight
    for i in range(n):
        basis[n, i] = -SCALE
    basis[n, n] = -ZZ(reading)
    reduced = basis.LLL(delta=0.99)
    candidates = set()
    for row in reduced.rows():
        coords = [ZZ(row[i]) for i in range(n)]
        if not all(abs(x) == SCALE for x in coords):
            continue
        for sign in (1, -1):
            bits = tuple(int((sign*x//SCALE + 1)//2) for x in coords)
            error = ZZ(reading) - sum(w*b for w,b in zip(weights,bits))
            if all(b in (0,1) for b in bits) and abs(error) <= ERROR_BOUND:
                candidates.add(bits)
    if len(candidates) != 1:
        raise ValueError(f'wheel transition vector was not unique ({len(candidates)} candidates)')
    return list(next(iter(candidates)))


def patterns_from_edges(edges):
    if sum(edges) & 1:
        raise ValueError('cycle has odd transition parity')
    pattern = [0] * len(edges)
    for i in range(1, len(edges)):
        pattern[i] = pattern[i - 1] ^ edges[i]
    return [pattern, [bit ^ 1 for bit in pattern]]


def find_chi_windows(patterns, public_windows, cipher, known_header):
    known_plain = CIPHER['encode_ita2'](known_header)
    keystream = [a ^ b for a,b in zip(cipher, known_plain)]
    options_by_start = []



    for mu61_window in range(1, CIPHER['WHEEL_PERIODS'][6] + 1):
        for chi2_window in range(1, CIPHER['CHI_PERIODS'][1]+1):
            starts = list(public_windows) + [mu61_window, 1, chi2_window, 1, 1, 1]
            positions = [x-1 for x in starts]
            psi_stream = [[] for _ in range(5)]
            for _ in keystream:
                previous_chi2 = patterns[8][(positions[8]+1) % CIPHER['CHI_PERIODS'][1]]
                for i in range(5):
                    psi_stream[i].append(patterns[i][positions[i]])
                step_mu37 = patterns[6][positions[6]]
                step_psi = bool(patterns[5][positions[5]] or not previous_chi2)
                for i in range(7,12):
                    positions[i] = (positions[i]-1) % CIPHER['WHEEL_PERIODS'][i]
                positions[6] = (positions[6]-1) % CIPHER['WHEEL_PERIODS'][6]
                if step_mu37:
                    positions[5] = (positions[5]-1) % CIPHER['WHEEL_PERIODS'][5]
                if step_psi:
                    for i in range(5):
                        positions[i] = (positions[i]-1) % CIPHER['PSI_PERIODS'][i]
            matches = []
            for chi_index, period in enumerate(CIPHER['CHI_PERIODS']):
                allowed = [chi2_window] if chi_index == 1 else range(1,period+1)
                wheel = patterns[7+chi_index]
                good = []
                for window in allowed:
                    if all(wheel[(window-1-t) % period] == ((keystream[t] >> (4-chi_index)) & 1) ^ psi_stream[chi_index][t]
                           for t in range(len(keystream))):
                        good.append(window)
                if not good:
                    break
                matches.append(good)
            if len(matches) == 5:
                options_by_start.extend(tuple(public_windows)+ (mu61_window,) + choice
                                         for choice in itertools.product(*matches))
    return sorted(set(options_by_start))


def decrypt_all(patterns, traffic, verbose=True):
    outputs = []
    for capture in traffic['captures']:
        candidates = find_chi_windows(patterns, capture['windows'][:6],
                                      CIPHER['from_tape'](capture['ciphertext']), traffic['service_header'])
        valid = []
        for starts in candidates:
            try:
                message = CIPHER['open_capture'](patterns, list(starts), capture)
                valid.append((starts, message))
            except ValueError:
                pass
        if len(valid) != 1:
            raise ValueError(f"{capture['id']}: expected one window set passing checksum; got {len(valid)}")
        starts, message = valid[0]
        if verbose:
            print(f"{capture['id']}: {message}")
            print(f"  missing windows: {list(starts[6:])}; crib candidates: {len(candidates)}")
        outputs.append(message)
    return outputs


def main():
    parser = argparse.ArgumentParser(description='Recover Lorenz wheel settings from the service.')
    parser.add_argument('host', nargs='?', default='127.0.0.1')
    parser.add_argument('port', nargs='?', type=int, default=31349)
    args = parser.parse_args()
    traffic = json.loads((ROOT/'files/traffic.txt').read_text())
    profiles, readings = collect(args.host,args.port,traffic)
    choices = []
    for channel in range(12):
        started = time.monotonic()
        edges = recover_edges(profiles[channel],readings[channel])
        choices.append(patterns_from_edges(edges))
        print(f"{CIPHER['WHEEL_NAMES'][channel]}: transition vector recovered in {time.monotonic()-started:.2f}s", flush=True)



    for psi_index in (0, 2, 3, 4):
        choices[psi_index] = [choices[psi_index][0]]
    survivors = []
    for selection in itertools.product(*choices):
        try:
            results = decrypt_all(list(selection), traffic, verbose=False)
        except (ValueError, IndexError):
            continue
        if any(text.startswith('SSL_CTF{') and text.endswith('}') for text in results):
            survivors.append((list(selection), results))
    if not survivors:
        raise ValueError('no machine-setting candidate passed every capture checksum')
    plaintext_sets = {tuple(item[1]) for item in survivors}
    if len(plaintext_sets) != 1:
        raise ValueError(f'capture checksums admit {len(plaintext_sets)} plaintext sets')
    for text in next(iter(plaintext_sets)):
        print(text)
    print(f"{len(survivors)} polarity candidates; all captures agree on one plaintext set.")


if __name__ == '__main__':
    main()
