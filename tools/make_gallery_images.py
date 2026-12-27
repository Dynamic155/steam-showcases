#!/usr/bin/env python3
"""Make poster.webp and preview.webp for every design (or the ones you name).

    npm run posters
    python3 tools/make_gallery_images.py red-sun-angel

It opens the real editor in headless Chrome and photographs the art with its default
text, so the gallery always matches what visitors get.

Needs: Node, Google Chrome or Chromium, and the Python packages playwright and Pillow.
Set CHROME=/path/to/chrome if it is not found automatically.
"""
import base64, io, json, os, shutil, subprocess, sys, time, urllib.request
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PORT = 4179


def main():
    folders = sorted(p for p in (ROOT / 'designs').iterdir() if (p / 'design.json').exists())
    wanted = sys.argv[1:] or [p.name for p in folders]
    # The site hides designs without images, so give new ones a blank placeholder first.
    for p in folders:
        for name in ('poster.webp', 'preview.webp'):
            if not (p / name).exists():
                Image.new('RGB', (8, 8)).save(p / name)
    env = {**os.environ, 'PORT': str(PORT), 'HOST': '127.0.0.1', 'DATA_DIR': '/tmp/showcase-posters'}
    server = subprocess.Popen(['node', str(ROOT / 'server' / 'index.js')], env=env)
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(f'http://127.0.0.1:{PORT}/healthz')
                break
            except OSError:
                time.sleep(0.1)
        chrome = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium') or shutil.which('chromium-browser')
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
            for name in wanted:
                meta = json.loads((ROOT / 'designs' / name / 'design.json').read_text(encoding='utf-8'))
                page = browser.new_page(reduced_motion='reduce')
                page.goto(f'http://127.0.0.1:{PORT}/design/{name}')
                page.wait_for_selector('[data-ready]', timeout=120000)
                gap = 0 if meta['type'] == 'featured' else 8
                shots = []
                for n in range(0, meta['frames'], 2):
                    url = page.evaluate('([n, gap]) => { const p = showcaseDebug.view.player; p.seek(n); return p.snapshot(gap).toDataURL("image/png"); }', [n, gap])
                    shots.append(Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGBA'))
                page.close()
                folder = ROOT / 'designs' / name
                w, h = shots[0].size
                still = shots[len(shots) * 2 // 5]
                still.save(folder / 'poster.webp', quality=86, method=6)
                k = 400 / h
                small = [s.resize((round(w * k), 400), Image.LANCZOS) for s in shots]
                small[0].save(folder / 'preview.webp', save_all=True, append_images=small[1:], duration=round(2000 / meta['fps']), loop=0, quality=62, method=4)
                print(name, *(f'{f} {(folder / f).stat().st_size // 1024} KB' for f in ('poster.webp', 'preview.webp')))
            browser.close()
    finally:
        server.terminate()


if __name__ == '__main__':
    main()
