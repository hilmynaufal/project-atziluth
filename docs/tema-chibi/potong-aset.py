"""Memotong lembar aset balon (aset-balon.jpg) menjadi potongan bertepi transparan di potongan/.

Latar gelap berpetak dibuang dengan flood fill dari tepi kotak potong (jarak warna ke warna latar < TOLERANSI).
Teks dan avatar contoh di dalam balon dihapus dengan mengisi kotak 'bersih' memakai warna tengah balon.
Jalankan dari akar proyek:  py -I docs/tema-chibi/potong-aset.py
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

D = Path(__file__).parent
SUMBER = np.asarray(Image.open(D / 'aset-balon.jpg').convert('RGB')).astype(int)
KELUAR = D / 'potongan'; KELUAR.mkdir(exist_ok=True)
TOLERANSI = 34
GELAP = 62   # piksel segelap ini (bayangan kotak di bawah balon) juga dianggap latar bila tersambung ke tepi

# nama: (kotak potong x0,y0,x1,y1, [kotak yang diisi warna tengah relatif ke kotak potong], titik contoh warna tengah relatif)
POTONGAN = {
    'bot-polos-kecil':  ((1075, 1025, 1250, 1150), [], None),
    'bot-polos-sedang': ((1075, 1150, 1400, 1285), [], None),
    'bot-polos-lebar':  ((1075, 1285, 1540, 1415), [(12, 28, 441, 66), (30, 13, 424, 76)], (200, 55)),   # isi diratakan: garis petak latar tembus tipis di dalam balon
    'bot-hias':         ((120, 285, 885, 580), [(60, 60, 715, 215)], (300, 170)),
    'bot-jendela':      ((130, 600, 930, 930), [(60, 90, 740, 235)], (300, 270)),
    'pengguna':         ((1075, 300, 1880, 530), [(50, 45, 745, 150)], (30, 100)),
    'mengetik':         ((125, 1265, 330, 1420), [(48, 48, 158, 92)], (100, 38)),   # tiga titik dihapus: titiknya digerakkan CSS
    'balasan-ya':       ((130, 1035, 325, 1160), [(48, 25, 150, 95)], (120, 30)),
    'balasan-tidak':    ((335, 1035, 580, 1160), [(48, 25, 205, 95)], (120, 30)),
    'balasan-tanya':    ((590, 1035, 930, 1160), [(48, 25, 300, 95)], (120, 30)),
    'pita-besar':       ((1595, 1010, 1725, 1130), [], None),
    'pita-kecil':       ((1595, 1155, 1725, 1250), [], None),
    'kancing':          ((1755, 1030, 1860, 1125), [], None),
    'sudut-biru':       ((1745, 1150, 1870, 1250), [], None),
    'ekor-kiri':        ((1595, 1295, 1725, 1385), [], None),
    'ekor-kanan':       ((1745, 1295, 1870, 1385), [], None),
}

def buang_latar(rgb, gelap=True):
    h, w, _ = rgb.shape
    bg = np.median(np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]]), axis=0)
    dekat = (np.abs(rgb - bg).sum(axis=2) < TOLERANSI) | ((rgb.max(axis=2) < GELAP) if gelap else False)   # latar, petak, dan bayangan gelap bawaan gambar
    latar = np.zeros((h, w), bool)
    antre = deque()
    for x in range(w):
        for y in (0, h - 1):
            if dekat[y, x] and not latar[y, x]: latar[y, x] = True; antre.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if dekat[y, x] and not latar[y, x]: latar[y, x] = True; antre.append((y, x))
    while antre:
        y, x = antre.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and dekat[ny, nx] and not latar[ny, nx]:
                latar[ny, nx] = True; antre.append((ny, nx))
    return latar

def geser_min(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out &= np.roll(np.roll(m, dy, 0), dx, 1)
    return out

def geser_maks(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out |= np.roll(np.roll(m, dy, 0), dx, 1)
    return out

TANPA_GELAP = {'pita-besar', 'pita-kecil'}   # pita memang gelap
KOTAK_PITA = {'bot-hias': (0, 0, 125, 125), 'bot-jendela': (20, 0, 160, 110)}
hasil = {}
for nama, ((x0, y0, x1, y1), isi, contoh) in POTONGAN.items():
    rgb = SUMBER[y0:y1, x0:x1].copy()
    if isi:
        cx, cy = contoh if contoh else (isi[0][0] - 8, (isi[0][1] + isi[0][3]) // 2)
        warna = np.median(rgb[cy - 3:cy + 4, cx - 3:cx + 4].reshape(-1, 3), axis=0)
        for ax0, ay0, ax1, ay1 in isi:
            rgb[ay0:ay1, ax0:ax1] = warna
    latar = buang_latar(rgb, nama not in TANPA_GELAP)
    if nama in KOTAK_PITA:   # pita gelap di sudut balon: kembalikan yang termakan ambang gelap
        lengkap = buang_latar(rgb, False)
        bx0, by0, bx1, by1 = KOTAK_PITA[nama]
        kotak = np.zeros_like(latar); kotak[by0:by1, bx0:bx1] = True
        latar = np.where(kotak, lengkap, latar)
    # garis petak yang menyentuh bentuk: buang bagian setipis <= 6 piksel (buka morfologi lalu perlebar sedikit)
    fg = ~latar
    padat = geser_min(fg, 3); padat = geser_maks(padat, 3)
    latar = ~(fg & geser_maks(padat, 2))
    rgba = np.dstack([rgb.astype(np.uint8), np.where(latar, 0, 255).astype(np.uint8)])
    ys, xs = np.where(~latar)
    rgba = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    Image.fromarray(rgba, 'RGBA').save(KELUAR / f'{nama}.png')
    hasil[nama] = rgba.shape[1::-1]
print(hasil)

# lembar kontak di latar magenta untuk memeriksa kebocoran latar
lembar = Image.new('RGBA', (1700, 1250), (255, 0, 255, 255)); x = y = 10; tinggi_baris = 0
for nama in POTONGAN:
    im = Image.open(KELUAR / f'{nama}.png')
    if x + im.width > 1690: x = 10; y += tinggi_baris + 10; tinggi_baris = 0
    lembar.alpha_composite(im, (x, y)); x += im.width + 10; tinggi_baris = max(tinggi_baris, im.height)
lembar.save(D / 'lembar-potongan.png')
