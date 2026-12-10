"""Mengekspor aset maskot hasil olah-klip.py ke aplikasi (app/public/maskot/<tokoh>/).

Bingkai diperkecil ke TINGGI (cukup tajam untuk tampilan sekitar 200 px di layar 2x) dan disimpan ulang sebagai WebP
animasi yang lebih ringan. manifest.json mencatat jumlah bingkai tiap potongan, dipakai komponen MaskotGambar untuk
mengatur waktu pergantian (masuk, ulang, keluar).

Jalankan dari akar proyek:
  python -I docs/maskot/ekspor-app.py            (tokoh bawaan: atz)
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageSequence

OLAH = Path('docs/maskot/aset/olah')
TINGGI = 400


def perkecil(sumber, tujuan):
    im = Image.open(sumber)
    durasi = im.info.get('duration', 100)
    bingkai = [f.convert('RGBA') for f in ImageSequence.Iterator(im)]
    s = TINGGI / bingkai[0].height
    ukuran = (round(bingkai[0].width * s), TINGGI)
    bingkai = [f.resize(ukuran, Image.LANCZOS) for f in bingkai]
    if len(bingkai) > 1:
        bingkai[0].save(tujuan, 'WEBP', save_all=True, append_images=bingkai[1:], duration=durasi, loop=0, quality=80, method=4)
    else:
        bingkai[0].save(tujuan, 'WEBP', quality=85, method=4)
    return ukuran, len(bingkai)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tokoh', default='atz')
    a = ap.parse_args()
    keluar = Path('app/public/maskot') / a.tokoh
    keluar.mkdir(parents=True, exist_ok=True)
    for lama in keluar.glob('*'):
        lama.unlink()

    manifest = {'versi': 1, 'pose': {}}
    for meta_path in sorted(OLAH.glob('*.json')):
        meta = json.loads(meta_path.read_text(encoding='utf-8'))
        p = meta['pose']
        bagian = ('ulang',) if meta.get('jenis') == 'ulang' else ('masuk', 'ulang', 'keluar')
        catat = {}
        for b in bagian:
            ukuran, n = perkecil(OLAH / f'{p}-{b}.webp', keluar / f'{p}-{b}.webp')
            catat[b] = n
        manifest['pose'][p] = catat
        manifest['durasiBingkai'] = meta['durasiBingkai']
        manifest['ukuran'] = list(ukuran)
    perkecil(OLAH / 'diam.png', keluar / 'diam.webp')
    if 'idle' not in manifest['pose']:
        raise SystemExit('Pose idle wajib ada (klip diam yang diputar terus). Olah dulu dengan --jenis ulang.')
    (keluar / 'manifest.json').write_text(json.dumps(manifest), encoding='utf-8')
    total = sum(f.stat().st_size for f in keluar.glob('*'))
    print(f'Diekspor ke {keluar}: {", ".join(manifest["pose"])} ({total // 1024} KB)')


if __name__ == '__main__':
    main()
