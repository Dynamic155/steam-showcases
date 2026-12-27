#!/usr/bin/env python3
"""Turn a folder of PNG frames into the panel GIFs for one design.

Usage:
    python3 tools/build_design.py designs/<id> path/to/frames [--max-mb 4.6]

Reads designs/<id>/design.json for the panel layout, then writes:
    panels/*.gif     text-free panels, ready for the editor to draw names on

Run `npm run posters` afterwards to make the gallery images.

The frames must not contain the editable name or tagline: the site draws those.
Every GIF uses at most 216 colours, so the editor has free palette slots for
whatever text colours a visitor picks.

Needs: ffmpeg, gifsicle, and the Python packages numpy, opencv-python, Pillow.
"""
import argparse, glob, json, os, subprocess, sys, tempfile
import cv2
import numpy as np
from PIL import Image

COLOURS = 216


def quantised_palette(frames, box, path):
    """k-means in Lab space, which spends colours the way eyes notice them."""
    x, y, w, h = box
    rng = np.random.default_rng(1)
    picks = []
    for f in frames[:: max(1, len(frames) // 14)]:
        px = f[y:y + h, x:x + w].reshape(-1, 3)
        picks.append(px[rng.choice(len(px), min(9000, len(px)), replace=False)])
    lab = cv2.cvtColor(np.concatenate(picks).astype(np.float32)[None] / 255, cv2.COLOR_BGR2Lab)[0]
    cv2.setRNGSeed(5)
    centres = cv2.kmeans(lab, COLOURS, None, (3, 60, 0.05), 2, cv2.KMEANS_PP_CENTERS)[2]
    rgb = (cv2.cvtColor(centres[None].astype(np.float32), cv2.COLOR_Lab2RGB)[0] * 255).round().clip(0, 255)
    table = np.zeros((256, 4), np.uint8)
    table[:COLOURS, :3] = rgb
    table[COLOURS:255, :3] = rgb[0]
    table[:255, 3] = 255
    Image.fromarray(table.reshape(16, 16, 4)).save(path)


def hold_small_changes(frames, threshold):
    """Skip changes too small to see. Runs one warm-up lap so the loop joins cleanly."""
    if not threshold:
        return frames
    kernel = np.ones((3, 3), np.uint8)

    def step(shown, new):
        diff = cv2.blur(cv2.absdiff(shown, new).max(2), (3, 3))
        mask = cv2.dilate((diff >= threshold).astype(np.uint8), kernel)
        return np.where(mask[..., None] > 0, new, shown)

    shown = frames[0]
    for f in frames:
        shown = step(shown, f)
    out = []
    for f in frames:
        shown = step(shown, f)
        out.append(shown)
    return out


def encode(frames, box, fps, target, limit, tmp):
    x, y, w, h = box
    tries = [(0, 'bayer:bayer_scale=3'), (3, 'bayer:bayer_scale=3'), (4, 'bayer:bayer_scale=4'),
             (6, 'bayer:bayer_scale=4'), (6, 'none'), (8, 'none'), (11, 'none'), (14, 'none')]
    pal, raw = os.path.join(tmp, 'pal.png'), os.path.join(tmp, 'raw.gif')
    for hold, dither in tries:
        held = hold_small_changes(frames, hold)
        quantised_palette(held, box, pal)
        proc = subprocess.Popen(
            ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{w}x{h}', '-r', str(fps),
             '-i', '-', '-i', pal, '-lavfi', f'[0][1]paletteuse=dither={dither}:diff_mode=rectangle', '-loop', '0', raw],
            stdin=subprocess.PIPE)
        for f in held:
            proc.stdin.write(np.ascontiguousarray(f[y:y + h, x:x + w]).tobytes())
        proc.stdin.close()
        if proc.wait():
            sys.exit('ffmpeg failed')
        for lossy in (0, 10, 20):
            subprocess.run(['gifsicle', '-O3', f'--lossy={lossy}', raw, '-o', target], check=True, stderr=subprocess.DEVNULL)
            size = os.path.getsize(target)
            if size <= limit:
                return size, hold, dither, lossy
    return size, hold, dither, lossy


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('design')
    ap.add_argument('frames')
    ap.add_argument('--max-mb', type=float, default=4.6, help='largest panel size, leaving room for text (default 4.6)')
    args = ap.parse_args()
    meta = json.load(open(os.path.join(args.design, 'design.json'), encoding='utf-8'))
    frames = [cv2.imread(p) for p in sorted(glob.glob(os.path.join(args.frames, '*.png')))]
    if not frames:
        sys.exit('No PNG frames found')
    h, w = frames[0].shape[:2]
    if (w, h) != (meta['canvas']['w'], meta['canvas']['h']):
        sys.exit(f"Frames are {w}x{h}, but design.json says {meta['canvas']['w']}x{meta['canvas']['h']}")
    os.makedirs(os.path.join(args.design, 'panels'), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for p in meta['panels']:
            box = (p['x'], p['y'], p['w'], p['h'])
            target = os.path.join(args.design, 'panels', p['file'])
            size, hold, dither, lossy = encode(frames, box, meta['fps'], target, int(args.max_mb * 1e6), tmp)
            print(f"{p['file']}: {size / 1e6:.2f} MB (hold {hold}, dither {dither}, lossy {lossy})")
    print('Now run: npm run posters')


if __name__ == '__main__':
    main()
