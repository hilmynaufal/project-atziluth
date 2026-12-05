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

**Jeda otomatis di layar penuh** (menu baki, nyala bawaan): saat ada aplikasi layar penuh (film, slideshow, permainan) atau mode
presentasi Windows, efek tepi layar mengalah dan muncul lagi setelah selesai. `layar-penuh.mjs` menjalankan satu proses
PowerShell kecil yang menanyakan `SHQueryUserNotificationState` tiap 2 detik (hanya Windows; sistem lain tidak mendeteksi apa
pun). Maskot di pojok tidak ikut mengalah.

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
- Panel Beriah dan Assiah (`app/src/panel-kerja.js`): saat tugas Beriah atau Assiah mengirim `kerja.sinyal`, panel yang sama menampilkan
  meja riset (bilah cari yang mengetik, kartu sumber yang masuk, hitungan sumber) atau jendela browser kerangka (kursor yang
  mengklik, kolom yang terisi, gulir, pindai, jepret). Hanya kerangka: tidak ada alamat atau isi halaman. `jenisPanel` memilih
  panel menurut asisten pemilik tugas; cahaya tepi tetap berwarna asisten itu.
- Rekap kerja di HP (tab Rumah): `app/src/rekap-logika.js` menyusun tugas, lama, jumlah alat, dan linimasa dari peristiwa yang sama
  (klien `kendali` saja); barisnya bisa dibuka. Langkah "berpikir" yang berulang tidak dimasukkan.
- Panel kerja Yetzirah: panggung duo Rakit (`app/src/duo/mesin.ts`, salinan dari Rakit) digerakkan peristiwa `kerja.sinyal`
  (lihat `aliran-peristiwa.md`). Hanya nama alat, sifat, dan hasilnya; tanpa isi data. Mode privat tidak mengirimnya.
- Tawaran setelah dashboard jadi (server, bukan layar): bila Yetzirah berhasil dan layar laptop tersambung, HP menerima kartu
  "Dashboard X sudah jadi · Tampilkan di layar laptop?" (`alat/pesan-dashboard.js`, lewat mekanisme pertanyaan Y4). Memilih
  "Tampilkan di laptop" itulah persetujuannya: server langsung membuka halaman pertama yang sah lewat jalur `tampilkan_rakit`
  (tiket masuk sekali pakai, tanpa lewat model). "Nanti saja", lewati, atau 2 menit tak dijawab: model menawarkan seperti
  sebelumnya. Layar laptop hanya menampilkan keadaan izin kuning selama kartu menunggu; nama dashboard tidak dikirim ke layar lihat.
- Kendali layar dari HP (Rumah → "Layar laptop", `server/src/kendali-layar.js`): HP (`kendali`) mengubah mode, intensitas, suara,
  jeda otomatis, dan pojok lewat `POST /layar/atur`; `GET /layar/status` memberi pilihan aktif dan keadaan kasar (layar biasa,
  layar penuh, presentasi, terkunci, jumlah layar; tanpa isi layar). Server meneruskannya sebagai perintah `layar_atur` dan
  `layar_status` ke layar laptop lewat jalur perintah yang sama dengan clipboard (`presentasi.alat` lalu `POST /presentasi/hasil`),
  jadi layar laptop tetap hanya menerima dan tidak pernah memulai apa pun. Yang sengaja TIDAK bisa diubah dari HP: izin lihat layar,
  "Tampak di rekaman", dan pintasan darurat Ctrl+Alt+E (hak orang di depan laptop). Jawaban laptop dibersihkan server sebelum
  sampai ke HP.
- Screenshot sekali ambil (`GET /layar/tangkap`, tombol "Lihat layar sekarang"): mati bawaan. Pemilik laptop harus mencentang
  "Izinkan HP melihat layar" di menu baki (tersimpan di `pilihan.json`). Setiap pengambilan memunculkan notifikasi di laptop
  (dimunculkan setelah gambar diambil supaya tidak ikut tertangkap) dan menulis "Terakhir dilihat dari HP" di menu baki. Hanya
  layar utama, JPEG paling lebar 1600 px, minimal 3 detik antar permintaan. Gambar hanya lewat jawaban satu permintaan itu
  (`cache-control: no-store`): tidak disimpan di laptop, server, atau log peristiwa, dan tidak dikirim ke model. Server memeriksa
  bahwa isinya benar-benar JPEG dan di bawah 2 MB. Siaran langsung layar belum ada (sengaja ditunda).
- Pemantau layar penuh kini selalu jalan (statusnya dipakai HP); pilihan "Jeda otomatis" hanya menentukan apakah efek mengalah.
- Prototipe visual: `docs/prototipe/layar-kerja.html` (bangun ulang dengan `node docs/prototipe/bangun.mjs`).

## Mencoba tanpa Electron

Halaman efek bisa dibuka di peramban dengan token perangkat `lihat` di `localStorage` (`atz.token`):
`/tepi.html?tampilan=takeover&inten=0.75&sudut=kanan-bawah&suara=1`. Untuk mencoba cahaya saja tanpa server:
`?paksa=alat|berpikir|izin|selesai|galat&asisten=yet`.
