#!/usr/bin/env python3
"""Download and resize the exercise pictures listed in data/exercise-image-sources.json.

Source: yuhonas/free-exercise-db (Unlicense / public domain), pinned to one commit so the
pictures never change under us. Each exercise has a start (0) and end (1) photo. They are
saved as small WebP files in client/img/exercises/ and served by the app (no hotlinking).

    python3 scripts/fetch-exercise-images.py        # needs Pillow (pip install pillow)
"""
import io, json, os, sys, urllib.request
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = json.load(open(os.path.join(ROOT, 'data', 'exercise-image-sources.json')))
COMMIT = '1932bd844ae839ec2d9bcdc95be43f49636ee0d4'
BASE = f'https://raw.githubusercontent.com/yuhonas/free-exercise-db/{COMMIT}/exercises'
OUT = os.path.join(ROOT, 'client', 'img', 'exercises')
MAX_W = 480

os.makedirs(OUT, exist_ok=True)
ids = sorted({v[0] for v in SRC['map'].values()})
missing = []
for ex_id in ids:
    for n in (0, 1):
        dest = os.path.join(OUT, f'{ex_id}-{n}.webp')
        if os.path.exists(dest):
            continue
        try:
            with urllib.request.urlopen(f'{BASE}/{ex_id}/{n}.jpg', timeout=30) as r:
                im = Image.open(io.BytesIO(r.read())).convert('RGB')
        except Exception as e:  # noqa: BLE001
            missing.append(f'{ex_id}/{n}: {e}')
            continue
        if im.width > MAX_W:
            im = im.resize((MAX_W, round(im.height * MAX_W / im.width)), Image.LANCZOS)
        im.save(dest, 'WEBP', quality=72, method=6)
print(f'{len(ids)} sources; missing: {len(missing)}')
for m in missing:
    print('  missing', m)
sys.exit(0)
