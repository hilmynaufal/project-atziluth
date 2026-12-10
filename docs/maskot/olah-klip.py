"""Mengolah klip pose maskot (GIF dari generator gambar) menjadi animasi WebP transparan.

Klip diharapkan mulai dari pose diam lalu berubah ke pose tujuan dan bertahan di sana. Hasilnya tiga potong:
  <pose>-masuk.webp   diam -> pose (sekali jalan)
  <pose>-ulang.webp   pose bertahan, diputar bolak-balik supaya tidak ada lompatan saat mengulang
  <pose>-keluar.webp  pose -> diam (masuk diputar mundur)
ditambah diam.png (bingkai pertama) dan <pose>.json berisi metadata. Halaman uji dibangun oleh bangun-uji.py.

Klip idle (pose diam yang bergerak halus) diolah dengan --jenis ulang: seluruh klip diputar bolak-balik menjadi
idle-ulang.webp, dan bingkai pertamanya menjadi diam.png. Semua pose diletakkan di kanvas yang sama (KANVAS) dengan
tinggi karakter dan garis kaki yang sama, supaya pergantian pose tidak melompat.

Jalankan dari akar proyek:
  python -I docs/maskot/olah-klip.py docs/maskot/aset/idle.gif idle --jenis ulang --potong 12
  python -I docs/maskot/olah-klip.py docs/maskot/aset/berpikir.gif berpikir
  python -I docs/maskot/bangun-uji.py
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageFilter, ImageSequence, ImageStat


def baca(path):
    im = Image.open(path)
    durasi = im.info.get('duration', 100) or 100
    return [f.convert('RGB') for f in ImageSequence.Iterator(im)], durasi


def jarak(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3


def jarak_rgba(a, b):
    """Jarak dua bingkai transparan, dibandingkan di atas latar abu-abu."""
    def di_abu(f):
        bg = Image.new('RGBA', f.size, (128, 128, 128, 255)); bg.alpha_composite(f); return bg.convert('RGB')
    return jarak(di_abu(a), di_abu(b))


def tumbuh(benih, boleh):
    """Wilayah yang tersambung (4 arah) dari benih, hanya melewati piksel yang boleh."""
    m = benih & boleh
    while True:
        n = m.copy()
        n[1:, :] |= m[:-1, :]; n[:-1, :] |= m[1:, :]; n[:, 1:] |= m[:, :-1]; n[:, :-1] |= m[:, 1:]
        n &= boleh
        if np.array_equal(n, m):
            return n
        m = n


def hapus_latar(img, toleransi, bagian_bawah=.6):
    """Latar = piksel abu-abu terang tak berwarna yang tersambung ke tepi gambar (termasuk bayangan lantai
    dan bercak samar dari generator). Lalu hanya wilayah terbesar (karakter) yang dipertahankan."""
    a = np.asarray(img).astype(np.int16)
    mx, mn = a.max(axis=2), a.min(axis=2)
    tepi = np.zeros(mx.shape, bool); tepi[0, :] = tepi[-1, :] = tepi[:, 0] = tepi[:, -1] = True
    # Warna latar = median piksel di tepi gambar. Latar utama hanya piksel yang sangat dekat dengan warna itu,
    # supaya blus putih (lebih terang dari latar abu-abu muda) tidak ikut terhapus.
    warna = np.median(a[tepi], axis=0)
    dekat = np.abs(a - warna).max(axis=2) <= toleransi
    # Bayangan lantai: abu-abu tak berwarna yang lebih gelap, hanya di bagian bawah gambar.
    lantai = np.zeros_like(dekat); lantai[int(mx.shape[0] * .85):, :] = True
    calon = dekat | (lantai & (mx - mn < 14) & (mn > 150))
    latar = tumbuh(tepi, calon)
    depan = ~latar
    # Benih karakter: piksel gelap (rok) di baris tengah gambar.
    h, w = depan.shape
    baris = int(h * .55)
    kolom = np.where(depan[baris] & (mn[baris] < 110))[0]
    benih = np.zeros_like(depan); benih[baris, kolom[len(kolom) // 2]] = True
    karakter = tumbuh(benih, depan)
    # Lubang berwarna latar di dalam karakter: celah antara kaki. Hanya dicari di bagian bawah (di bawah rok), karena
    # blus putih di atas sering sewarna dengan latar. Kikis 3 piksel lalu tumbuhkan kembali, supaya bintik kecil hilang.
    bawah = np.zeros_like(dekat); bawah[int(h * bagian_bawah):, :] = True
    # Celah bisa berwarna latar atau abu-abu bayangan (tak berwarna, terang); kulit dan rok tidak memenuhi syarat ini.
    lubang = (dekat | ((mx - mn < 12) & (mn > 195))) & karakter & bawah
    inti = lubang.copy()
    for _ in range(3):
        k = inti.copy()
        k[1:, :] &= inti[:-1, :]; k[:-1, :] &= inti[1:, :]; k[:, 1:] &= inti[:, :-1]; k[:, :-1] &= inti[:, 1:]
        inti = k
    karakter &= ~tumbuh(inti, lubang)
    alfa = Image.fromarray((karakter * 255).astype(np.uint8), 'L')
    # Kikis 1 piksel untuk membuang lingkar abu-abu di tepi, lalu haluskan sedikit.
    alfa = alfa.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    hasil = img.convert('RGBA')
    hasil.putalpha(alfa)
    return hasil


# Kanvas bersama untuk SEMUA pose: tinggi karakter dan garis telapak kaki sama, supaya pergantian pose tidak melompat
# walau tiap klip dari generator berbeda ukuran dan posisi.
KANVAS = (300, 600)
TINGGI_KARAKTER = 570
DASAR_KAKI = 594


def samakan(bingkai):
    """Skala dan geser semua bingkai klip memakai kotak karakter di bingkai pertama (posisi awal = pose diam)."""
    x0, y0, x1, y1 = bingkai[0].getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    s = TINGGI_KARAKTER / (y1 - y0)
    hasil = []
    for f in bingkai:
        besar = f.resize((round(f.width * s), round(f.height * s)), Image.LANCZOS)
        kanvas = Image.new('RGBA', KANVAS, (0, 0, 0, 0))
        kanvas.paste(besar, (round(KANVAS[0] / 2 - (x0 + x1) / 2 * s), round(DASAR_KAKI - y1 * s)), besar)
        hasil.append(kanvas)
    return hasil, s


def simpan_webp(path, bingkai, durasi):
    bingkai[0].save(path, save_all=True, append_images=bingkai[1:], duration=durasi, loop=0, quality=88, method=4)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('klip')
    ap.add_argument('pose')
    ap.add_argument('--keluaran', default='docs/maskot/aset/olah')
    ap.add_argument('--toleransi', type=int, default=7, help='selisih maksimum per kanal dari warna latar yang masih dianggap latar')
    ap.add_argument('--mapan', type=int, default=None, help='indeks bingkai saat pose sudah mapan (bawaan: otomatis)')
    ap.add_argument('--jenis', choices=['transisi', 'ulang'], default='transisi',
                    help='transisi: klip diam -> pose (dipecah masuk/ulang/keluar). ulang: seluruh klip diputar bolak-balik (untuk idle)')
    ap.add_argument('--potong', type=int, default=None,
                    help='hanya untuk --jenis ulang: pakai bingkai 0..N saja (putaran lebih pendek). Taruh N di puncak kedipan '
                         'supaya putaran bolak-balik menghasilkan satu kedipan utuh')
    ap.add_argument('--ulang-dari', default=None,
                    help='klip terpisah untuk putaran bertahan pose ini (mis. membaca2.gif). Bagian masuk berhenti di bingkai '
                         'yang paling mirip dengan awal klip ini, lalu disambung dengan peralihan silang')
    ap.add_argument('--silang', type=int, default=3, help='jumlah bingkai peralihan silang ke klip --ulang-dari')
    ap.add_argument('--ulang-bingkai', default=None,
                    help='rentang bingkai klip --ulang-dari yang dipakai, mis. 8-19 (buang gerakan yang terpotong; '
                         'akhiri di puncak kedipan supaya putaran bolak-balik berisi satu kedipan utuh)')
    a = ap.parse_args()

    fr, durasi = baca(a.klip)
    rgba = [hapus_latar(f, a.toleransi) for f in fr]
    rgba, skala = samakan(rgba)

    out = Path(a.keluaran)
    out.mkdir(parents=True, exist_ok=True)
    meta = {'pose': a.pose, 'jenis': a.jenis, 'ukuran': rgba[0].size, 'durasiBingkai': durasi, 'skala': round(skala, 3), 'toleransi': a.toleransi}
    if a.jenis == 'ulang':
        if a.potong is not None:
            rgba = rgba[: a.potong + 1]
            meta['potong'] = a.potong
        ulang = rgba + rgba[-2:0:-1]
        simpan_webp(out / f'{a.pose}-ulang.webp', ulang, durasi)
        rgba[0].save(out / 'diam.png')  # bingkai pertama idle menjadi gambar diam bersama
        meta['ulang'] = len(ulang)
    else:
        jauh = [jarak(fr[0], f) for f in fr]
        mapan = a.mapan if a.mapan is not None else next(i for i, d in enumerate(jauh) if d >= .95 * max(jauh))
        if a.ulang_dari:
            lfr, _ = baca(a.ulang_dari)
            lup, _ = samakan([hapus_latar(f, a.toleransi) for f in lfr])
            if a.ulang_bingkai:
                dari, sampai = (int(x) for x in a.ulang_bingkai.split('-'))
                lup = lup[dari: sampai + 1]
                meta['ulangBingkai'] = a.ulang_bingkai
            # Sambung di bingkai (setelah mapan) yang paling mirip dengan awal klip putaran, lalu silangkan.
            beda = [jarak_rgba(rgba[i], lup[0]) for i in range(mapan, len(rgba))]
            sambung = mapan + beda.index(min(beda))
            silang = [Image.blend(rgba[sambung], lup[0], k / (a.silang + 1)) for k in range(1, a.silang + 1)]
            masuk = rgba[: sambung + 1] + silang
            ulang = lup + lup[-2:0:-1]
            meta.update({'ulangDari': Path(a.ulang_dari).name, 'sambung': sambung, 'bedaSambung': round(min(beda), 2)})
        else:
            masuk = rgba[: mapan + 1]
            ulang = rgba[mapan:] + rgba[-2:mapan:-1]
        keluar = masuk[::-1]
        simpan_webp(out / f'{a.pose}-masuk.webp', masuk, durasi)
        simpan_webp(out / f'{a.pose}-ulang.webp', ulang, durasi)
        simpan_webp(out / f'{a.pose}-keluar.webp', keluar, durasi)
        if not (out / 'idle.json').exists():
            rgba[0].save(out / 'diam.png')
        meta.update({'mapan': mapan, 'masuk': len(masuk), 'ulang': len(ulang), 'keluar': len(keluar)})
    (out / f'{a.pose}.json').write_text(json.dumps(meta), encoding='utf-8')
    print(json.dumps(meta))
    print('Bangun ulang halaman uji: python -I docs/maskot/bangun-uji.py')


if __name__ == '__main__':
    main()
