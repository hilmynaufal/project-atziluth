# Tampilan kerja di layar laptop

Klien Electron (`layar-laptop`) menampilkan apa yang sedang dikerjakan agen. Semuanya hanya menampilkan (lingkup `lihat`):
tidak ada input, izin, atau perintah dari layar ini, dan semua jendelanya tembus klik, tidak mengambil fokus, serta tidak
ikut terekam atau ter-screenshot (kecuali pilihan "Tampak di rekaman" dinyalakan).

## Tiga mode (menu baki → "Tampilan saat bekerja")

| Mode | Yang tampil |
|---|---|
| Maskot saja | Maskot di pojok dengan gelembung teks (perilaku awal) |
| Efek tepi layar (bawaan) | Cahaya di pinggir layar utama, pil status di tepi atas, panel kerja saat Yetzirah membangun |
| Takeover penuh | Layar diredupkan, cahaya lebih kuat, pil lebih besar, narasi besar atau panel kerja di tengah bawah |

Intensitas cahaya: rendah, sedang (bawaan), tinggi. "Suara halus" (mati bawaan) memainkan nada pendek untuk mulai, izin,
selesai, dan galat. Pilihan tersimpan di `pilihan.json` (folder data aplikasi).

Pintasan darurat **Ctrl+Alt+E** mematikan atau menyalakan efek sementara tanpa mengubah pilihan tersimpan; menu baki punya
pilihan yang sama ("Matikan efek sementara").

## Efek per keadaan

Keadaan diturunkan dari aliran peristiwa oleh `app/src/tepi-logika.js` (`keadaanTepi`), warna mengikuti aksen asisten.

| Keadaan | Efek |
|---|---|
| Berpikir | Cahaya bernapas pelan |
| Membaca, menulis, menjalankan alat | Cahaya berlari mengelilingi tepi |
| Menunggu izin | Denyut kuning |
| Selesai | Sapuan hijau |
| Galat | Kedip merah |
| Siaga atau putus dari server | Tidak ada |

Selama Yetzirah bekerja di Rakit (ada sinyal `kerja.sinyal` pada tugas), cahaya berwarna Yetzirah walau tugas milik asisten lain.

## Komponen

- `layar-laptop/src/utama.mjs`: jendela maskot (pojok) dan jendela tepi (seukuran layar utama, tampil hanya selama efek
  aktif), menu baki, pintasan darurat. `tampilan.mjs`: normalisasi pilihan.
- `app/tepi.html` + `app/src/tepi.js`: halaman jendela tepi: cahaya, pil status, narasi takeover, panel kerja, suara
  (`tepi-suara.js`, WebAudio tanpa berkas). Opsi (mode, intensitas, pojok, ruang kerja, suara) datang dari cangkang lewat
  `window.atzOverlay.onOpsi`; cangkang hanya menerima dari halaman ini kabar "efek aktif".
- Panel kerja: panggung duo Rakit (`app/src/duo/mesin.ts`, salinan dari Rakit) digerakkan peristiwa `kerja.sinyal`
  (lihat `aliran-peristiwa.md`). Hanya nama alat, sifat, dan hasilnya; tanpa isi data. Mode privat tidak mengirimnya.
- Prototipe visual: `docs/prototipe/layar-kerja.html` (bangun ulang dengan `node docs/prototipe/bangun.mjs`).

## Mencoba tanpa Electron

Halaman efek bisa dibuka di peramban dengan token perangkat `lihat` di `localStorage` (`atz.token`):
`/tepi.html?tampilan=takeover&inten=0.75&sudut=kanan-bawah&suara=1`. Untuk mencoba cahaya saja tanpa server:
`?paksa=alat|berpikir|izin|selesai|galat&asisten=yet`.
