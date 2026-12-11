"""Mengubah gambar maskot piksel (latar hitam, blok ~9 px) menjadi sprite RGBA di grid aslinya (192x256).

Jalankan dari akar proyek:
  py -I docs/maskot/piksel/olah-sprite.py <gambar.jpg> [nama=sprite] [lebar-grid=192] [buang-pulau=0]
Hasil: docs/maskot/piksel/<nama>.png
buang-pulau: hapus gumpalan terpisah yang lebih kecil dari sekian piksel (misalnya simbol tanda tanya yang ikut tergambar; simbol digambar kode).
Gambar dari generator bisa berukuran beda (blok tidak bulat), jadi grid dihitung dari lebar-grid, bukan dari ukuran blok.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

src = Image.open(sys.argv[1]).convert('RGB')
NAMA = sys.argv[2] if len(sys.argv) > 2 else 'sprite'
w, h = src.size
gw = int(sys.argv[3]) if len(sys.argv) > 3 else 192
BLOK = w / gw
gh = round(h / BLOK)
a = np.asarray(src).astype(np.int16)
# warna tiap blok = median bagian tengah blok (kebal derau JPEG)
g = np.zeros((gh, gw, 3), np.uint8)
for y in range(gh):
    for x in range(gw):
        cy, cx = int((y + .5) * BLOK), int((x + .5) * BLOK)
        blk = a[cy-1:cy+2, cx-1:cx+2].reshape(-1, 3)
        g[y, x] = np.median(blk, axis=0)

# latar = piksel gelap tersambung ke tepi
gelap = g.max(axis=2) <= 14
latar = np.zeros(gelap.shape, bool)
latar[0, :] = latar[-1, :] = latar[:, 0] = latar[:, -1] = True
latar &= gelap
while True:
    n = latar.copy()
    n[1:, :] |= latar[:-1, :]; n[:-1, :] |= latar[1:, :]; n[:, 1:] |= latar[:, :-1]; n[:, :-1] |= latar[:, 1:]
    n &= gelap
    if (n == latar).all():
        break
    latar = n
PULAU = int(sys.argv[4]) if len(sys.argv) > 4 else 0
if PULAU:
    ada = ~latar
    sisa = ada.copy()
    while sisa.any():
        y0, x0 = map(int, np.argwhere(sisa)[0])
        komp = np.zeros_like(ada); komp[y0, x0] = True
        while True:
            n = komp.copy()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    n |= np.roll(np.roll(komp, dy, 0), dx, 1)
            n &= ada
            if (n == komp).all():
                break
            komp = n
        if komp.sum() < PULAU:
            print('buang pulau', int(komp.sum()), 'piksel di', np.argwhere(komp).min(0), np.argwhere(komp).max(0))
            latar |= komp
        sisa &= ~komp
out = np.dstack([g, np.where(latar, 0, 255).astype(np.uint8)])
im = Image.fromarray(out, 'RGBA')
bbox = im.getbbox()
print('grid', im.size, 'bbox', bbox)
im.save(Path(__file__).with_name(NAMA + '.png'))
