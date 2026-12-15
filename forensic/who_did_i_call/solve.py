#!/usr/bin/env python3
import argparse
import csv
import hashlib
import math
import tempfile
import wave
import zipfile
from pathlib import Path
import numpy as np
from scipy.ndimage import uniform_filter1d

parser = argparse.ArgumentParser(description="Recover call order, DTMF, and flag from the player files")
parser.add_argument("source", nargs="?", default=str(Path(__file__).parent / "files" / "who_did_i_call.zip"),
                    help="player ZIP or extracted directory")
args = parser.parse_args()
source = Path(args.source)
if source.is_dir():
    PLAYER = source
    _temporary = None
else:
    _temporary = tempfile.TemporaryDirectory(prefix="who_did_i_call_")
    with zipfile.ZipFile(source) as archive:
        archive.extractall(_temporary.name)
    PLAYER = Path(_temporary.name)
RATE = 16000
ROWS = [697, 770, 852, 941]
COLS = [1209, 1336, 1477]
GRID = ("123", "456", "789", "*0#")
FREQ = {key: (ROWS[i], COLS[j]) for i, row in enumerate(GRID) for j, key in enumerate(row)}
CONTROL = "1590#"

def read_pieces(name):
    with wave.open(str(PLAYER / f"transfer_{name}.wav"), "rb") as wav:
        assert wav.getframerate() == RATE and wav.getnchannels() == 1
        samples = np.frombuffer(wav.readframes(wav.getnframes()), "<i2").astype(float)/32768
    blank = np.abs(samples) < 1e-10
    changes = np.diff(blank.astype(int), prepend=0, append=0)
    gaps = [(a,b) for a,b in zip(np.where(changes==1)[0],np.where(changes==-1)[0]) if b-a > .25*RATE]
    bounds = [0] + [b for a,b in gaps]
    ends = [a for a,b in gaps] + [len(samples)]
    assert len(bounds) == 6
    return [samples[a:b] for a,b in zip(bounds,ends)]

def clicks(edge):
    step = round(.003*RATE)
    mag = np.maximum.reduceat(abs(edge), np.arange(0,len(edge),step))
    active = np.where(mag > .025)[0]
    groups = []
    for point in active:
        if not groups or point-groups[-1][-1] > 3:
            groups.append([])
        groups[-1].append(point)
    return np.array([np.mean(g)*step/RATE for g in groups if len(g)<=8])

def signature(piece, side):
    edge = piece[:round(1.9*RATE)] if side=="start" else piece[-round(1.9*RATE):]
    times = clicks(edge)
    if len(times) != 5:
        return None
    intervals = np.diff(times)
    return intervals/intervals.sum()

def distance(a,b):
    return np.linalg.norm(a-b) if a is not None and b is not None else 99

def get_tones(piece):
    rms = np.sqrt(uniform_filter1d(piece*piece, size=RATE//50))
    active = rms > .05
    changes = np.diff(active.astype(int),prepend=0,append=0)
    starts = np.where(changes==1)[0]
    ends = np.where(changes==-1)[0]
    observations=[]
    for a,b in zip(starts,ends):
        if b-a < .13*RATE:
            continue
        inner = piece[a+round(.04*RATE):b-round(.04*RATE)]
        spectrum=np.abs(np.fft.rfft(inner*np.hanning(len(inner)),n=65536))
        frequencies=np.fft.rfftfreq(65536,1/RATE)
        def peak(lo,hi):
            band=(frequencies>lo)&(frequencies<hi)
            return frequencies[band][np.argmax(spectrum[band])]
        observations.append(((a+b)/(2*RATE), peak(550,1050), peak(1070,1750)))
    return observations


copies={name:read_pieces(name) for name in "AB"}
starts={name:[signature(piece,"start") for piece in pieces] for name,pieces in copies.items()}
ends={name:[signature(piece,"end") for piece in pieces] for name,pieces in copies.items()}
assert sum(s is None for s in starts["A"])==1
assert sum(e is None for e in ends["A"])==1
order_A=[next(i for i,value in enumerate(starts["A"]) if value is None)]
while len(order_A)<6:
    current=order_A[-1]
    choices=sorted((distance(ends["A"][current], starts["A"][j]),j)
                   for j in range(6) if j not in order_A)
    assert choices[0][0] < .012 and (len(choices)<2 or choices[1][0] > .03), choices
    order_A.append(choices[0][1])
assert ends["A"][order_A[-1]] is None
print("Original order (A piece indices):",order_A)


pair={}
for i in range(6):
    candidates=[]
    for j in range(6):
        if (starts["A"][i] is None) != (starts["B"][j] is None) or \
           (ends["A"][i] is None) != (ends["B"][j] is None):
            candidates.append((99,j))
            continue
        values=[distance(a,b) for a,b in ((starts["A"][i],starts["B"][j]),(ends["A"][i],ends["B"][j]))]
        values=[v for v in values if v!=99]
        candidates.append((sum(values),j))
    candidates.sort()
    assert candidates[0][0] < .025 and candidates[1][0] > candidates[0][0]+.025, (i,candidates)
    pair[i]=candidates[0][1]
assert len(set(pair.values()))==6
print("A-to-B fragment pairing:",pair)


slot_times=[]
for i in range(5):slot_times.append(i*.39)
for i in range(9):slot_times.append(5*.39+.42+i*.39)
for i in range(25):slot_times.append(5*.39+.42+9*.39+.30+i*.39)
assert len(slot_times)==39

def align(observations):
    """Map detected bursts to expected slots; allow missing bursts and smooth speed changes."""
    m=len(observations)
    assert 34 <= m <= 39,m
    observed=np.array([x[0] for x in observations])

    states={(0,0):(0.0,[0])}
    for j in range(1,m):
        nxt={}
        for (old_j,old_i),(cost,path) in states.items():
            for i in range(old_i+1,min(39,old_i+5)):
                expected=slot_times[i]-slot_times[old_i]
                actual=observed[j]-observed[j-1]
                ratio=actual/expected
                if not .78 < ratio < 1.23:
                    continue
                new_cost=cost+((ratio-1)/.095)**2+1.5*(i-old_i-1)
                key=(j,i)
                if key not in nxt or new_cost<nxt[key][0]:nxt[key]=(new_cost,path+[i])
        states=nxt
    options=[(cost,path) for (j,i),(cost,path) in states.items() if i==38]
    assert options, (m,states)
    cost,path=min(options)
    return {slot:observations[j] for j,slot in enumerate(path)},cost

def scale(tone,key):
    low,high=FREQ[key]
    s1=math.log(tone[1]/low);s2=math.log(tone[2]/high)
    return (s1+s2)/2,s1-s2

def decode_pair(piece_a,piece_b):
    obs_a,obs_b=get_tones(piece_a),get_tones(piece_b)
    mapped_a,cost_a=align(obs_a)
    mapped_b,cost_b=align(obs_b)
    assert all(i in mapped_a or i in mapped_b for i in range(39))
    assert cost_a<50 and cost_b<50,(cost_a,cost_b)
    fixed={i:key for i,key in enumerate(CONTROL)}
    fixed[13]="#";fixed[38]="#"

    beam=[(0.0,"",((0.0,-1),(0.0,-1)))]
    for index in range(39):
        choices=fixed[index] if index in fixed else "0123456789"
        next_beam=[]
        for cost,seq,previous in beam:
            for key in choices:
                new_cost=cost; updated=list(previous)
                for copy_index,mapped in enumerate((mapped_a,mapped_b)):
                    if index not in mapped:continue
                    candidate_scale,mismatch=scale(mapped[index],key)
                    if not math.log(.86)<candidate_scale<math.log(1.15):
                        new_cost+=10000;continue
                    old_scale,old_index=previous[copy_index]
                    if old_index>=0:
                        sigma=.037*math.sqrt(index-old_index)
                        new_cost+=((candidate_scale-old_scale)/sigma)**2
                    new_cost+=(mismatch/.006)**2
                    updated[copy_index]=(candidate_scale,index)
                next_beam.append((new_cost,seq+key,tuple(updated)))
        beam=sorted(next_beam,key=lambda item:item[0])[:150]
    best=beam[0]
    assert best[1][4]=="#" and best[1][13]=="#" and best[1][38]=="#"
    return best[1][5:13],best[1][14:38],best[0],(cost_a,cost_b),beam[1][0]

calls=[]
for position in order_A[1:5]:
    number,token,score,align_cost,second=decode_pair(copies["A"][position],copies["B"][pair[position]])
    calls.append((number,token))
    print("Call",len(calls),number,token,"score",round(score,2),"runner-up",round(second,2),"alignment",tuple(round(x,1) for x in align_cost))

with (PLAYER/"directory.csv").open(encoding="utf-8",newline="") as file:
    records={row["extension"]:row for row in csv.DictReader(file)}
assert all(number in records for number,token in calls)
transcript="|".join(f"{number}:{token}" for number,token in calls)
digest=hashlib.sha256(transcript.encode("ascii")).hexdigest()[:24]
flag=f"SSL_CTF{{{records[calls[-1][0]]['login']}_{digest}}}"
print("Last recipient:",records[calls[-1][0]]["display_name"])
print("Flag:",flag)
