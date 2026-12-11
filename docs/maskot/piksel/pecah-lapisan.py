"""Memecah sprite.png (hasil olah-sprite.py) menjadi lapisan yang digerakkan oleh kode.

  plate.png   badan tanpa tangan yang melambai (area tangan diisi warna rambut di sekitarnya)
  tangan.png  hanya tangan yang melambai (kanvas sama, tangan di posisi aslinya)
  kedip.png   mata tertutup (kelopak + garis bulu mata), ditumpuk di atas plate saat berkedip

Jalankan dari akar proyek:  py -I docs/maskot/piksel/pecah-lapisan.py
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

D = Path(__file__).parent
sp = np.asarray(Image.open(D / 'sprite.png').convert('RGBA')).copy()
H, W, _ = sp.shape

# --- tangan: piksel kemerahan (kulit + garis tepi) di kotak tangan, di atas manset baju (y <= 118)
X0, X1, Y0, Y1 = 126, 149, 95, 118
rgb = sp[:, :, :3].astype(int)
kulit = (rgb[:, :, 0] - rgb[:, :, 2] >= 10) & (rgb[:, :, 0] > 100) & (sp[:, :, 3] > 0)
mask = np.zeros((H, W), bool)
mask[Y0:Y1, X0:X1] = kulit[Y0:Y1, X0:X1]

# sisa tepi kulit yang lolos: ikut diambil bila bertetangga dengan tangan dan tidak kebiruan (bukan rambut)
for _ in range(2):
    t = mask.copy()
    t[1:, :] |= mask[:-1, :]; t[:-1, :] |= mask[1:, :]; t[:, 1:] |= mask[:, :-1]; t[:, :-1] |= mask[:, 1:]
    ok = ~((rgb[:, :, 2] > rgb[:, :, 0] + 8)) & (sp[:, :, 3] > 0)
    box = np.zeros((H, W), bool); box[Y0:Y1, X0:X1] = True
    mask = (mask | (t & ok)) & box

tangan = np.zeros_like(sp)
tangan[mask] = sp[mask]

# --- plate: isi bekas tangan dengan warna piksel bukan-tangan terdekat (BFS)
plate = sp.copy()
antre = deque()
terisi = ~mask
for y, x in zip(*np.where(mask)):
    pass
dist = np.full((H, W), -1)
asal = np.zeros((H, W, 4), np.uint8)
for y, x in zip(*np.where(terisi)):
    pass
# BFS dari semua piksel bukan-tangan yang bertetangga dengan tangan
for y, x in zip(*np.where(mask)):
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < H and 0 <= nx < W and not mask[ny, nx] and dist[ny, nx] == -1 and rgb[ny, nx, 2] > rgb[ny, nx, 0] + 25 and rgb[ny, nx].sum() > 330:
            dist[ny, nx] = 0; asal[ny, nx] = sp[ny, nx]; antre.append((ny, nx))
isi = np.zeros((H, W), bool)
while antre:
    y, x = antre.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not isi[ny, nx]:
            isi[ny, nx] = True; plate[ny, nx] = asal[y, x]; asal[ny, nx] = asal[y, x]; antre.append((ny, nx))

# --- kedip
KULIT = tuple(int(v) for v in sp[72, 92, :3])
GARIS = (70, 30, 36, 255)
kedip = np.zeros_like(sp)
def mata(x0, x1, garis, y1=80):
    for y in range(65, y1):
        for x in range(x0, x1 + 1):
            kedip[y, x] = (*KULIT, 255)
    for x, y in garis:
        kedip[y, x] = GARIS
        kedip[y + 1, x] = (*(int(v) for v in np.array(GARIS[:3]) * .6 + np.array(KULIT) * .4), 255)
kiri = [(71, 71), (72, 72), (73, 72), (74, 73), (75, 73), (76, 73), (77, 73), (78, 73), (79, 73), (80, 73), (81, 73), (82, 72), (83, 72), (84, 71), (85, 71)]
kanan = [(105, 71), (106, 71), (107, 72), (108, 72), (109, 73), (110, 73), (111, 73), (112, 73), (113, 73), (114, 73), (115, 73), (116, 73), (117, 72), (118, 72), (119, 71)]
mata(71, 86, kiri)
mata(103, 119, kanan)

# --- pose membaca: tanpa tangan terpisah; plate = sprite apa adanya, matanya sedikit lebih tinggi
mb = np.asarray(Image.open(D / 'sprite-membaca.png').convert('RGBA')).copy()
kedip_mb = np.zeros_like(mb)
kedip_diam = kedip
kedip = kedip_mb
mata(71, 87, kiri, 81)
mata(103, 119, kanan, 81)
kedip_mb = kedip
kedip = kedip_diam

# --- pose diam: tata letak mata sama dengan pose membaca, jadi lapisan kedipnya dipakai bersama
dm = np.asarray(Image.open(D / 'sprite-diam.png').convert('RGBA')).copy()

# --- pose berpikir: mata sama tata letaknya; tanda tanya dari generator sudah dibuang oleh olah-sprite.py (digambar kode)
bp = np.asarray(Image.open(D / 'sprite-berpikir.png').convert('RGBA')).copy()

# --- pose menunggu, selesai, galat. Mata selesai dan galat berbentuk simbol, jadi tidak ada lapisan kedip (kode menonaktifkannya).
mn = np.asarray(Image.open(D / 'sprite-menunggu.png').convert('RGBA')).copy()
sl = np.asarray(Image.open(D / 'sprite-selesai.png').convert('RGBA')).copy()
gl = np.asarray(Image.open(D / 'sprite-galat.png').convert('RGBA')).copy()
# tetes keringat yang ikut tergambar di pipi pose galat (digambar kode saja): ganti dengan kulit di sebelah kirinya
for y in range(83, 91):
    for x in range(112, 117):
        r, g, b = (int(v) for v in gl[y, x, :3])
        if b >= r - 10:
            gl[y, x] = gl[y, 110]

# --- pose mengetik: mata terletak 3 piksel lebih rendah (menatap layar), jadi garis kelopak tertutup digeser 2 piksel ke bawah
mt = np.asarray(Image.open(D / 'sprite-mengetik.png').convert('RGBA')).copy()
kedip_diam2 = kedip
kedip = np.zeros_like(sp)
mata(71, 87, [(x, y + 2) for x, y in kiri], 81)
mata(103, 119, [(x, y + 2) for x, y in kanan], 81)
kedip_mt = kedip
kedip = kedip_diam2

# --- ujung pita hitam yang menjuntai di antara helai rambut dibuang (diganti warna rambut terdekat); pita di atas kepala dibiarkan
KOTAK_RAMBUT = [(24, 62, 88, 136), (138, 168, 88, 136)]   # (x0, x1, y0, y1) kiri dan kanan
DIKECUALIKAN = {'plate-mengetik': [(41, 62, 110, 150)],   # laptop di sisi kiri
                'plate-mendengar': [(48, 66, 84, 100), (106, 150, 84, 100)]}   # bantalan headset dan lengan mikrofon
def bersihkan_rambut(arr, nama):
    a = arr.copy()
    r, g, b, al = (a[:, :, i].astype(int) for i in range(4))
    hitam = (a[:, :, :3].max(axis=2) <= 75) & ((b - r) < 30) & (al > 0)
    sasaran = np.zeros(hitam.shape, bool)
    for x0, x1, y0, y1 in KOTAK_RAMBUT:
        sasaran[y0:y1, x0:x1] = True
    for x0, x1, y0, y1 in DIKECUALIKAN.get(nama, []):
        sasaran[y0:y1, x0:x1] = False
    hapus = hitam & sasaran
    biru = (b > r + 25) & (a[:, :, :3].astype(int).sum(axis=2) > 330) & (al > 0) & ~hapus
    sumber = np.zeros(hitam.shape + (4,), np.uint8)
    dist = np.full(hitam.shape, -1)
    antre = deque()
    for y, x in zip(*np.where(biru)):
        dist[y, x] = 0; sumber[y, x] = a[y, x]; antre.append((y, x))
    while antre:
        y, x = antre.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < H and 0 <= nx < W and hapus[ny, nx] and dist[ny, nx] == -1:
                dist[ny, nx] = dist[y, x] + 1; sumber[ny, nx] = sumber[y, x]; a[ny, nx] = sumber[y, x]; antre.append((ny, nx))
    print(nama, 'pita hitam dibuang:', int((dist > 0).sum()))
    return a

my = np.asarray(Image.open(D / 'sprite-menyusun.png').convert('RGBA')).copy()   # mata sejajar pose membaca: kedip-membaca dipakai bersama
md = np.asarray(Image.open(D / 'sprite-mendengar.png').convert('RGBA')).copy()   # mata sejajar pose membaca
hp = np.asarray(Image.open(D / 'sprite-hp.png').convert('RGBA')).copy()   # pose idle cek HP; mata sejajar pose membaca
mg = np.asarray(Image.open(D / 'sprite-menguap.png').convert('RGBA')).copy()   # pose idle menguap; mata sudah tertutup, tanpa lapisan kedip
th = np.asarray(Image.open(D / 'sprite-teh.png').convert('RGBA')).copy()   # pose idle minum teh; mata sudah tertutup
for nama, arr in (('plate-menguap', mg), ('plate-teh', th), ('plate-hp', hp), ('plate-mendengar', md), ('plate-menyusun', my), ('plate-mengetik', mt), ('kedip-mengetik', kedip_mt), ('plate-menunggu', mn), ('kedip-menunggu', kedip_mb), ('plate-selesai', sl), ('plate-galat', gl), ('plate-berpikir', bp), ('kedip-berpikir', kedip_mb), ('plate', plate), ('tangan', tangan), ('kedip', kedip), ('plate-membaca', mb), ('kedip-membaca', kedip_mb), ('plate-diam', dm), ('kedip-diam', kedip_mb)):
    if nama.startswith('plate'):
        arr = bersihkan_rambut(arr, nama)
    Image.fromarray(arr, 'RGBA').save(D / f'{nama}.png')
print('mask tangan:', int(mask.sum()), 'piksel; kulit', KULIT)
