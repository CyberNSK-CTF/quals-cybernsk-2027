import argparse
import struct
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent

LAYER2_T10_MS = 1500.0
TAU2_MS = LAYER2_T10_MS / np.log(10.0)
DATASHEET_THRESHOLD_PCT = 55.0
LAYER2_EXCITATION_THRESHOLD = int(np.ceil(DATASHEET_THRESHOLD_PCT / 100.0 * 255.0))

ENERGY_TAU_MS = 120.0
ENERGY_CELL_PX = 20
GRID_STEP_MS = 25.0
MIN_SLOT_MS = 1250.0
MAX_SLOT_MS = 2150.0
PEAK_PENALTY = 2.0
EDGE_BEFORE_MS = 200.0
EDGE_AFTER_MS = 300.0
SNAPSHOT_BACK_MS = 100.0
MERGE_CORRELATION = 0.6
ACTIVE_CELL_PX = 40
ACTIVE_CELL_FRACTION = 0.3
PEAK_FRAME_TAUS = 4
RENDER_WINDOW_TAUS = 6


def parse(path):
    data = Path(path).read_bytes()
    if data[:8] != b"RADARCAP":
        raise ValueError("bad magic")
    width, height, n_frames, _fps = struct.unpack_from("<HHIH", data, 8)
    (version,) = struct.unpack_from("<H", data, 18)
    if version != 2:
        raise ValueError("unsupported version")
    dot = np.dtype([("x", "<u2"), ("y", "<u2"), ("a", "u1")])
    off = 20
    times, xs, ys, ws = [], [], [], []
    t = 0.0
    for _ in range(n_frames):
        dt, n = struct.unpack_from("<HB", data, off)
        off += 3
        t += dt / 10.0
        if n:
            arr = np.frombuffer(data, dtype=dot, count=n, offset=off)
            off += 5 * n
            times.append(np.full(n, t))
            xs.append(arr["x"].astype(np.int32))
            ys.append(arr["y"].astype(np.int32))
            ws.append(arr["a"].astype(np.float64))
    return (width, height), np.concatenate(times), np.concatenate(xs), np.concatenate(ys), np.concatenate(ws), t


def active_box(x, y, size):
    cell = ACTIVE_CELL_PX
    nx, ny = size[0] // cell + 1, size[1] // cell + 1
    hist = np.zeros((nx, ny))
    np.add.at(hist, (x // cell, y // cell), 1)
    level = ACTIVE_CELL_FRACTION * np.percentile(hist[hist > 0], 90)
    cx, cy = np.nonzero(hist >= level)
    return cx.min() * cell, (cx.max() + 1) * cell, cy.min() * cell, (cy.max() + 1) * cell


def charge_image(t, x, y, w, size, when, tau=TAU2_MS):
    sel = (t <= when) & (t > when - RENDER_WINDOW_TAUS * tau)
    wt = w[sel] * np.exp(-(when - t[sel]) / tau)
    img = np.zeros((size[1], size[0]))
    np.add.at(img, (np.clip(y[sel], 0, size[1] - 1), np.clip(x[sel], 0, size[0] - 1)), wt)
    return img


def blur(img, r=2):
    k = np.exp(-0.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2)
    k /= k.sum()
    out = np.apply_along_axis(lambda v: np.convolve(v, k, mode="same"), 0, img)
    return np.apply_along_axis(lambda v: np.convolve(v, k, mode="same"), 1, out)


def concentration_series(t, x, y, box, total):
    x0, x1, y0, y1 = box
    sel = (x >= x0) & (x < x1) & (y >= y0) & (y < y1)
    ts, xs, ys = t[sel], x[sel], y[sel]
    cell = ENERGY_CELL_PX
    ny = (y1 - y0) // cell + 1
    cid = ((xs - x0) // cell) * ny + (ys - y0) // cell
    ncell = ((x1 - x0) // cell + 1) * ny
    grid = np.arange(0.0, total + GRID_STEP_MS, GRID_STEP_MS)
    tau = ENERGY_TAU_MS
    energy = np.empty(len(grid))
    lo = np.searchsorted(ts, grid - PEAK_FRAME_TAUS * tau)
    hi = np.searchsorted(ts, grid, side="right")
    for i, g in enumerate(grid):
        img = np.bincount(cid[lo[i]:hi[i]], weights=np.exp(-(g - ts[lo[i]:hi[i]]) / tau), minlength=ncell)
        energy[i] = np.dot(img, img)
    return grid, energy


def robust_z(v):
    med = np.median(v)
    return (v - med) / (1.4826 * np.median(np.abs(v - med)) + 1e-12)


def drop_score(energy):
    n = len(energy)
    cs = np.concatenate([[0.0], np.cumsum(energy)])
    idx = np.arange(n)
    before = int(EDGE_BEFORE_MS / GRID_STEP_MS)
    after = int(EDGE_AFTER_MS / GRID_STEP_MS)

    def window_mean(a, b):
        a = np.clip(a, 0, n)
        b = np.clip(b, 0, n)
        return (cs[b] - cs[a]) / np.maximum(b - a, 1)

    return window_mean(idx - before, idx) - window_mean(idx, idx + after)


def pick_peaks(z):
    lo = int(MIN_SLOT_MS / GRID_STEP_MS)
    hi = int(MAX_SLOT_MS / GRID_STEP_MS)
    n = len(z)
    best = np.full(n, -np.inf)
    prev = np.full(n, -1, dtype=int)
    for i in range(n):
        if i <= hi:
            best[i] = z[i] - PEAK_PENALTY
        for j in range(max(0, i - hi), i - lo + 1):
            cand = best[j] + z[i] - PEAK_PENALTY
            if cand > best[i]:
                best[i], prev[i] = cand, j
    end = max(range(n - hi, n), key=lambda i: best[i])
    path = []
    while end >= 0:
        path.append(end)
        end = prev[end]
    return np.array(path[::-1])


def correlation(a, b):
    a = a - a.mean()
    b = b - b.mean()
    return float(a.ravel() @ b.ravel() / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12))


def snapshot(t, x, y, w, size, when, box):
    x0, x1, y0, y1 = box
    img = blur(charge_image(t, x, y, w, size, when))
    return img[y0:y1, x0:x1]


def merge_duplicates(times, energy_at, snaps):
    times, snaps = list(times), list(snaps)
    i = 0
    while i + 1 < len(times):
        if correlation(snaps[i], snaps[i + 1]) > MERGE_CORRELATION:
            drop = i if energy_at[i] < energy_at[i + 1] else i + 1
            for lst in (times, snaps, energy_at):
                del lst[drop]
            i = max(i - 1, 0)
        else:
            i += 1
    return times, snaps


def to_u8(img, hi):
    return (np.clip(img / max(hi, 1e-9), 0, 1) * 255).astype(np.uint8)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--capture", default=str(HERE / ".." / "files" / "capture.bin"))
    ap.add_argument("--out", default=None)
    ap.add_argument("--thr", type=int, default=LAYER2_EXCITATION_THRESHOLD)
    ap.add_argument("--gif", action="store_true")
    args = ap.parse_args()
    out = Path(args.out) if args.out else Path(tempfile.mkdtemp(prefix="afterglow_"))
    out.mkdir(parents=True, exist_ok=True)

    size, t, x, y, w, total = parse(args.capture)
    keep = w >= args.thr
    t, x, y, w = t[keep], x[keep], y[keep], w[keep]
    print(f"threshold={args.thr} tau2={TAU2_MS:.1f} ms dots_kept={len(t)} duration={total / 1000:.2f} s")

    box = active_box(x, y, size)
    print(f"writer area x={box[0]}..{box[1]} y={box[2]}..{box[3]}")

    grid, energy = concentration_series(t, x, y, box, total)
    drop = drop_score(energy)
    peaks = pick_peaks(robust_z(drop))
    snap_times = [max(grid[p] - SNAPSHOT_BACK_MS, 0.0) for p in peaks]
    snaps = [snapshot(t, x, y, w, size, s, box) for s in snap_times]
    energies = [drop[p] for p in peaks]
    snap_times, snaps = merge_duplicates(snap_times, energies, snaps)
    print("symbol snapshot times (ms): " + " ".join(f"{s:.0f}" for s in snap_times))

    base = np.median(np.stack(snaps), axis=0)
    snaps = [np.clip(s - base, 0, None) for s in snaps]
    hi = np.percentile(np.stack(snaps), 99.8)
    tiles = [to_u8(s, hi) for s in snaps]

    cols = 7
    rows = -(-len(tiles) // cols)
    th, tw = tiles[0].shape
    sc = 0.5
    sw, sh = int(tw * sc), int(th * sc)
    sheet = Image.new("L", (cols * sw, rows * sh), 0)
    draw = ImageDraw.Draw(sheet)
    for i, tile in enumerate(tiles):
        sheet.paste(Image.fromarray(tile).resize((sw, sh), Image.LANCZOS), ((i % cols) * sw, (i // cols) * sh))
        draw.text(((i % cols) * sw + 4, (i // cols) * sh + 2), str(i + 1), fill=255)
    Image.eval(sheet, lambda v: 255 - v).save(out / "contact_sheet.png")

    strip_h = 130
    ss = strip_h / th
    cw = int(tw * ss * 0.55)
    strip = Image.new("L", (cw * len(tiles), strip_h), 255)
    for i, tile in enumerate(tiles):
        im = Image.fromarray(255 - tile).resize((int(tw * ss), strip_h), Image.LANCZOS)
        left = (im.width - cw) // 2
        strip.paste(im.crop((left, 0, left + cw, strip_h)), (i * cw, 0))
    strip.save(out / "flag_strip.png")

    if args.gif:
        frames = []
        for when in np.arange(100.0, total, 100.0):
            img = snapshot(t, x, y, w, size, when, box)
            frames.append(Image.fromarray(to_u8(img, hi)).resize((tw // 3, th // 3)).convert("P"))
        frames[0].save(out / "decay.gif", save_all=True, append_images=frames[1:], duration=60, loop=0, optimize=True)

    print(f"symbols: {len(tiles)}")
    print(f"out: {out}")


if __name__ == "__main__":
    main()
