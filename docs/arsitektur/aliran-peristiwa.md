# Aliran peristiwa agen (v1)

Satu aliran peristiwa dari server laptop dipakai oleh semua klien: aplikasi HP, overlay maskot di desktop, dashboard layar eksternal, dan (opsional) Telegram. Dokumen ini adalah kontraknya. Mockup di `docs/ui/` dan `docs/maskot/` menyimulasikan aliran ini.

## Prinsip

1. **Server hanya mengirim fakta, klien menurunkan tampilan.** Pose maskot, warna, dan teks status tidak dikirim. Setiap klien menghitungnya dari peristiwa dengan reducer yang sama (`reducer.mjs`). Dengan begitu satu sumber kebenaran, dan klien baru tidak butuh perubahan server.
2. **Peristiwa itu urutan, bukan snapshot.** Setiap peristiwa punya nomor `seq` yang naik terus. Klien yang putus koneksi menyambung lagi dengan `sejak=<seq terakhir>` dan menerima yang terlewat.
3. **Peristiwa adalah log aksi.** Semua peristiwa (kecuali `sistem.status`) disimpan di SQLite. Itu sekaligus memenuhi syarat keamanan "semua aksi tercatat dan bisa dilihat".
4. **Server menyaring sebelum mengirim, bukan klien.** Layar eksternal tidak pernah menerima isi sensitif kalau mode privat nyala. Menyembunyikannya di sisi klien tidak cukup, karena datanya tetap sampai ke perangkat itu.
5. **Klien hanya-lihat tidak bisa memerintah.** Token layar eksternal berlingkup `lihat`. Server menolak setiap perintah dari token itu.

## Amplop

```json
{
  "v": 1,
  "seq": 1042,
  "t": "2026-12-02T09:12:03.412Z",
  "asisten": "atz",
  "tugas": "tg_7f3a",
  "jenis": "langkah.mulai",
  "data": { }
}
```

| Bidang | Arti |
|---|---|
| `v` | Versi kontrak. Klien mengabaikan peristiwa dengan `v` yang tidak dikenal. |
| `seq` | Nomor urut global, naik satu per peristiwa tersimpan. `sistem.status` tidak punya `seq`. |
| `t` | Waktu server, ISO 8601 UTC. |
| `asisten` | `atz`, `ber`, `yet`, atau `ass`. Saat ini hanya `atz` yang aktif. |
| `tugas` | ID tugas. Kosong untuk peristiwa di luar tugas (misalnya `sistem.status`). |
| `jenis` | Nama peristiwa, lihat tabel di bawah. |
| `data` | Isi sesuai jenis. |

## Peristiwa dari server

| Jenis | `data` | Kapan |
|---|---|---|
| `tugas.mulai` | `judul`, `langkahTotal` (0 = belum diketahui), `sumber` (`hp`, `jadwal`, `desktop`) | Perintah diterima dan tugas dibuat |
| `langkah.mulai` | `idx`, `judul`, `fase` | Agen memulai langkah baru |
| `alat.panggil` | `panggilId`, `alat`, `ringkas`, `rinci?` | Agen memanggil alat |
| `alat.hasil` | `panggilId`, `ok`, `ringkas`, `rinci?` | Alat mengembalikan hasil |
| `izin.minta` | `izinId`, `risiko`, `judul`, `rinci?`, `pratinjau?`, `pertanyaan?`, `kedaluwarsa` | Aksi butuh persetujuan. `pratinjau` (isi yang akan ditulis) hanya untuk perangkat `kendali`. Dengan `pertanyaan` (1-5 butir `{kode, teks, jenis: tunggal/ganda/teks, pilihan?: [{nilai, label, keterangan?}], wajib, bolehLain}`), izin ini adalah pertanyaan alat untuk pengguna (Y4: Yetzirah bertanya lewat Rakit); juga hanya untuk `kendali` |
| `izin.putus` | `izinId`, `keputusan`, `dari` | Disetujui, ditolak, atau kedaluwarsa. Untuk pertanyaan: `ya` = dijawab (dari `sistem` bila dijawab di tempat lain, mis. Ruang Rakit), `tidak` = dilewati, `kedaluwarsa` = tidak dijawab atau pekerjaannya sudah selesai |
| `kerja.sinyal` | `alat`, `sifat` (`baca`, `tulis`, `tanya`), `status` (`ok`, `galat`) | Sinyal kerja Yetzirah di Rakit (T2): nama alat Rakit yang dipanggil dan hasilnya, tanpa isi data atau isi galat. Menggerakkan panggung duo Rakit di panel kerja layar laptop. Alat yang tidak digambarkan (mis. `rakit_lapor`) tidak dikirim. Untuk tugas Beriah dan Assiah, alat webnya (`cari_web`, `baca_halaman`, `buka_halaman`, `klik`, `ketik`, `gulir`, dll; peta di `SIFAT_ALAT_KERJA` pada `agen.js`) juga mengirimnya, tanpa alamat, kata kunci, atau isi; Atziluth tidak. Reducer menyimpan 20 sinyal terakhir per tugas di `keadaan.kerja` (`seq`, `alat`, `sifat`, `status`). Layar `lihat` menerimanya; mode privat tidak (peristiwa dan snapshot) |
| `tugas.selesai` | `ringkasan`, `berkas?` | Tugas berhasil |
| `tugas.gagal` | `kode`, `pesan` | Tugas gagal |
| `tugas.dihentikan` | `oleh` | Dihentikan pengguna atau tombol darurat |
| `screenshot.baru` | `id`, `judul`, `url` | Screenshot siap |
| `pesan.pengguna` | `teks` | Pesan yang dikirim pengguna (dicatat supaya riwayat chat utuh) |
| `pesan.asisten` | `teks`, `lampiran?` | Balasan di chat |
| `sistem.status` | `cpu`, `ram`, `disk` (persen), `baterai` (persen atau `null` bila belum terbaca), `daring` | Setiap 2 detik; tidak disimpan |

Nilai tetap:
- `fase`: `berpikir`, `membaca`, `menulis`, `menjalankan`, `menunggu`. `menulis` dan `menjalankan` sama-sama berpose mengetik.
- `risiko`: `rendah`, `sedang`, `tinggi`.
- `keputusan`: `ya`, `tidak`, `kedaluwarsa`. `dari`: `hp`, `desktop`, `sistem`.
- `kode` galat: `alat_gagal`, `koneksi`, `batas_langkah`, `ditolak`, `tak_terduga`.

`rinci` adalah perintah atau isi persis (misalnya `git commit -m "..."`). Bidang ini opsional karena disaring untuk klien hanya-lihat saat mode privat nyala.

## Perintah dari klien

Dikirim lewat REST (`POST /perintah/...`) atau pesan WebSocket dengan bentuk `{"perintah": "...", "data": {...}}`. Hanya token berlingkup `kendali`.

| Perintah | `data` | Efek |
|---|---|---|
| `perintah.kirim` | `teks` | Membuat tugas baru |
| `izin.putuskan` | `izinId`, `keputusan` | Menyetujui atau menolak. Hanya keputusan pertama yang dihitung. |
| `tugas.hentikan` | `tugas` | Menghentikan satu tugas |
| `berhenti.darurat` | - | Menghentikan semua tugas dan menolak semua izin yang menunggu |
| `aksi.cepat` | `aksi`, `argumen?` | Aksi tanpa agen: screenshot, kunci layar, buka halaman |
| `privat.setel` | `nyala` | Mengubah mode privat untuk klien hanya-lihat |

**Bentuk REST yang sudah ada (T3):** `POST /perintah` dengan `{ "teks": "..." }` (1–4000 karakter) membalas `202 { "tugas": "tg_..." }`, `409` bila masih ada tugas berjalan, `503` bila LLM belum dikonfigurasi. `POST /tugas/:id/hentikan` dan `POST /berhenti-darurat` menghentikan tugas dan memutus panggilan ke penyedia LLM. Ketiganya butuh lingkup `kendali`. `izin.putuskan` kini berbentuk REST: `POST /izin/:id` dengan `{ "keputusan": "ya" | "tidak" }` (lingkup `kendali`; `400` bila bentuk salah, `404` bila izin tidak ada atau sudah diputuskan), yang mencatat `izin.putus` dengan `dari: "hp"`. Untuk pertanyaan, `ya` membawa `jawaban: { kode: nilai | nilai[] }` dan `tidak` berarti lewati; jawaban yang ditolak pemilik pertanyaan menjawab `400 { galat }` dan pertanyaan tetap menunggu. Pertanyaan berlaku 10 menit. Notifikasi push (lingkup `kendali`): `GET /push/kunci` (kunci publik VAPID), `POST /push/langganan` (`PushSubscription.toJSON()`, endpoint harus https), `POST /push/batal` `{endpoint}` (hanya pemilik langganan). Server mengirim push generik tiap `izin.minta` (tanpa judul, nama berkas, atau isi). Screenshot Assiah: peristiwa `screenshot.baru {id, judul, url}` (bytes tidak ada di aliran) dan `GET /tangkapan/tk_<10hex>.png` (lingkup `kendali`, `no-store`; layar lihat 403). Presentasi PDF (kendali): `GET /presentasi`, `POST /presentasi/buka {berkas}`, `POST /presentasi/halaman {arah | halaman}`, `POST /presentasi/tutup`; `GET /presentasi/berkas` (kendali dan lihat) menyajikan PDF yang sedang terbuka. Presentasi alamat web (kendali): `POST /presentasi/url {url}` (400 bila bukan https publik) dan `POST /presentasi/tombol {tombol}` (409 bila bukan jenis url, 400 bila tombol di luar daftar putih); peristiwa `presentasi.tombol {tombol}` dan `presentasi.buka` kini membawa `jenis: 'pdf' | 'url'` serta `url`; `keadaan.presentasi.perintah {n, tombol, t}` menandai tombol terakhir (replay-safe). `POST /presentasi/penunjuk` (kendali) menyiarkan peristiwa sementara `presentasi.penunjuk {aksi: gerak|klik|gulir, ...}` hanya ke layar lihat; tidak disimpan, tanpa seq, tidak masuk reducer. Alat layar Assiah: peristiwa sementara `presentasi.alat {id: ly_<12hex>, aksi: baca|klik|ketik|gulir, ref?, teks?, arah?, jumlah?}` ke layar lihat; jawabannya `POST /presentasi/hasil {id, ok, galat?, data?}` (400 bila bentuk salah, 404 bila id tidak sedang ditunggu). Peristiwa tambahan (kontrak v1 tidak berubah): `presentasi.buka {berkas, halaman, total}`, `presentasi.halaman {halaman}`, `presentasi.tutup {}`; reducer mengisi `keadaan.presentasi`. Layar lihat menerimanya, dengan nama berkas disamarkan saat privat. `aksi.cepat` belum ada (Tahap 4).

## Menurunkan keadaan dan pose

Reducer membaca peristiwa berurutan dan menghasilkan satu objek keadaan. Pose diturunkan dari keadaan itu, dengan prioritas dari atas:

| Urutan | Syarat | Pose |
|---|---|---|
| 1 | Tugas gagal dalam 5 detik terakhir | galat |
| 2 | Tugas selesai dalam 5 detik terakhir | selesai |
| 3 | Ada izin yang menunggu | menunggu |
| 4 | Fase langkah `berpikir` | berpikir |
| 5 | Fase `membaca` | membaca |
| 6 | Fase `menulis` atau `menjalankan` | mengetik |
| 7 | Selain itu | diam |

Jendela 5 detik dihitung dari `t` peristiwa, jadi klien yang baru tersambung tidak menampilkan pose galat atau selesai untuk kejadian lama.

Keadaan hasil reducer:

```
{ mode: 'siaga' | 'jalan' | 'izin' | 'selesai' | 'galat' | 'berhenti',
  tugas: { id, judul, langkahTotal, idx, langkah: [{judul, fase}] } | null,
  izin: [{ izinId, risiko, judul, rinci?, pratinjau?, kedaluwarsa }],
  jejak: [{ panggilId, alat, ringkas, ok? }],      // 5 terakhir
  pose, seqTerakhir }
```

## Alur persetujuan

1. Agen butuh aksi berisiko → server membuat `izin.minta` dan menghentikan agen di titik itu.
2. Semua klien menerima peristiwa yang sama. HP dan desktop menampilkan tombol Setujui dan Tolak. Layar eksternal menampilkan banner tanpa tombol.
3. Klien mengirim `izin.putuskan`. Server menerima keputusan pertama, mencatat `izin.putus`, dan agen melanjutkan atau membatalkan.
4. Tanpa keputusan sampai `kedaluwarsa`, server mencatat `izin.putus` dengan `keputusan: kedaluwarsa`, sama dengan ditolak. Agen tidak pernah lanjut tanpa jawaban eksplisit.
5. Aturan "baca-saja disetujui otomatis" ditegakkan di server. Peristiwanya tetap dicatat dengan `dari: sistem`.

## Penyaringan per klien

| Klien | Lingkup token | Menerima `rinci` | Bisa memerintah |
|---|---|---|---|
| Aplikasi HP | `kendali` | Ya | Ya |
| Overlay desktop | `kendali` | Ya | Ya |
| Layar eksternal | `lihat` | Hanya jika mode privat mati | Tidak |
| Telegram (opsional) | `kendali`, terbatas | Ringkas saja | Hanya izin dan hentikan |

Aturan untuk klien `lihat` (diterapkan di server, `server/src/saring.js`):

- **Daftar putih.** Hanya `tugas.*`, `langkah.mulai`, `alat.*`, `izin.*`, dan `sistem.status` yang dikirim. `pesan.*` dan `screenshot.baru` tidak pernah dikirim, dan jenis baru di masa depan tersembunyi secara bawaan.
- **Mode privat nyala** (`POST /privat`, tersimpan di DB): `judul` tugas menjadi "Tugas", `judul` langkah menjadi "Langkah n", `judul` izin menjadi "Permintaan persetujuan baru", `rinci` dihapus, `ringkas` pada alat dikosongkan, `ringkasan` dan `berkas` tugas selesai dihapus, dan `pesan` galat menjadi "Tugas dihentikan.". Yang tetap: `fase`, `risiko`, `ok`, `kode`, dan status, supaya maskot dan banner izin tetap hidup.
- Snapshot dan riwayat REST disaring dengan aturan yang sama, dan klien `lihat` yang sedang tersambung langsung menerima snapshot baru saat mode privat berubah.

## Transport

- **WebSocket** `/ws?sejak=<seq>`. Klien non-peramban memakai header `Authorization: Bearer <token>`. Peramban tidak bisa memasang header pada WebSocket, jadi PWA memanggil `POST /tiket` (dengan token di header) dan menyambung ke `/ws?tiket=<tiket>&sejak=<seq>`. Tiket berlaku sekali dan 30 detik. Token tidak pernah ditaruh di URL.
- Server hanya mendengarkan `127.0.0.1`; HP mengakses lewat `tailscale serve` (HTTPS di depan server). Permintaan dengan `Origin` asing ditolak.
- Setiap pesan WebSocket adalah satu JSON dengan bidang `jenis`. Peristiwa berbentuk amplop di atas; snapshot berbentuk `{ "v": 1, "jenis": "keadaan.snapshot", "data": { "keadaan", "seq", "terpotong" } }` (tanpa `seq` di amplop, tidak disimpan).
- Saat tersambung, server mengirim `keadaan.snapshot` (keadaan hasil reducer pada `seq` terkini), lalu peristiwa dengan `seq > sejak`. Keadaan klien berasal dari snapshot, jadi peristiwa susulan itu untuk riwayat (misalnya daftar aktivitas dan pesan chat); reducer mengabaikannya karena `seq`-nya tidak lebih baru dari snapshot.
- Tanpa parameter `sejak`, klien hanya menerima snapshot. Bila `sejak` lebih besar dari `seq` server (DB diganti) atau selisihnya lebih dari 500, snapshot membawa `terpotong: true` dan tidak ada peristiwa susulan; klien mengambil riwayat lewat REST bila perlu.
- Detak jantung: server mengirim `ping` tiap 15 detik dan memutus klien yang melewatkan dua detak berturut-turut. Peramban tidak bisa melihat frame ping, jadi klien PWA memakai `sistem.status` (tiap 2 detik) sebagai detak: tanpa pesan apa pun selama 30 detik berarti putus. Lalu menyambung ulang dengan jeda 1, 2, 4, 8 detik (maksimal 30).
- Klien menampilkan "Laptop terputus" saat `daring` false atau koneksi hilang, dan tetap menampilkan keadaan terakhir yang redup.
- **REST** untuk perintah, riwayat (`GET /peristiwa?sejak=&batas=`), dan berkas screenshot.

## Penyimpanan

```sql
CREATE TABLE peristiwa (
  seq     INTEGER PRIMARY KEY AUTOINCREMENT,
  t       TEXT NOT NULL,
  asisten TEXT NOT NULL,
  tugas   TEXT,
  jenis   TEXT NOT NULL,
  data    TEXT NOT NULL   -- JSON
);
CREATE INDEX peristiwa_tugas ON peristiwa(tugas, seq);
```

Retensi awal: 90 hari, lalu diringkas per tugas. Isi sensitif (misalnya argumen alat yang memuat kata sandi) disamarkan sebelum disimpan, bukan sesudahnya.

## Berkas pendamping

- `bersama/reducer.mjs`: reducer acuan (JavaScript, tanpa dependensi) dan fungsi `turunkanPose`.
- `bersama/contoh-peristiwa.json`: urutan contoh yang sama dengan skenario mockup (Atziluth, prioritas minggu ini) beserta keadaan yang diharapkan di tiap titik.
- `bersama/uji/reducer.test.mjs`: menjalankan contoh dan memeriksa hasilnya. Jalankan dengan `npm test` dari akar proyek.

## Hal yang sengaja belum diputuskan

- Bahasa server (Python atau Node.js): kontraknya netral. Reducer acuan ditulis dalam JavaScript karena dipakai langsung oleh PWA dan overlay.
- Apakah asisten lain (Beriah, Yetzirah, Assiah) berjalan bersamaan. Amplop sudah memuat `asisten` supaya peristiwa mereka bisa berbagi satu aliran.
- Enkripsi tambahan di atas Tailscale: untuk sekarang jaringan WireGuard milik Tailscale dianggap cukup.
