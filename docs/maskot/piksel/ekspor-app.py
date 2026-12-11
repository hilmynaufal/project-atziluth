"""Menyalin lapisan maskot chibi piksel ke aplikasi (app/public/maskot/chibi/).

Hanya yang dipakai komponen MaskotChibi: satu plate per pose dan satu lapisan kedip bersama (pose bermata terbuka
berbagi tata letak mata yang sama; mengetik punya sendiri karena matanya lebih rendah). Pose melambai belum punya pemicu di aplikasi, jadi belum disalin.

Jalankan dari akar proyek:  py -I docs/maskot/piksel/ekspor-app.py
"""
import shutil
from pathlib import Path

SUMBER = Path('docs/maskot/piksel')
TUJUAN = Path('app/public/maskot/chibi')
POSE = ['diam', 'berpikir', 'membaca', 'mengetik', 'menunggu', 'menyusun', 'mendengar', 'galat', 'selesai']

TUJUAN.mkdir(parents=True, exist_ok=True)
for p in POSE:
    shutil.copyfile(SUMBER / f'plate-{p}.png', TUJUAN / f'{p}.png')
shutil.copyfile(SUMBER / 'plate.png', TUJUAN / 'melambai.png')   # sapaan acak di overlay laptop
shutil.copyfile(SUMBER / 'tangan.png', TUJUAN / 'tangan.png')
shutil.copyfile(SUMBER / 'plate-menguap.png', TUJUAN / 'menguap.png')   # pose idle menguap
shutil.copyfile(SUMBER / 'plate-teh.png', TUJUAN / 'teh.png')   # pose idle minum teh
shutil.copyfile(SUMBER / 'plate-hp.png', TUJUAN / 'hp.png')   # pose idle cek HP (overlay laptop)
shutil.copyfile(SUMBER / 'kedip.png', TUJUAN / 'kedip-melambai.png')
shutil.copyfile(SUMBER / 'kedip-membaca.png', TUJUAN / 'kedip.png')
shutil.copyfile(SUMBER / 'kedip-mengetik.png', TUJUAN / 'kedip-mengetik.png')  # mata mengetik lebih rendah
print('disalin ke', TUJUAN, sorted(f.name for f in TUJUAN.iterdir()))
