# Brief: Yetzirah, pembentuk dengan Claude Code headless (`claude -p`)

Status: **Y0 sampai Y4 selesai (2026-12-04)**. Catatan pelaksanaan di §9. Lanjutan dari `BRIEF-integrasi-pse-rakit.md` (F3). Menyentuh
`project-atziluth` (pusat) dan `peminjaman-alat` (Rakit).

## 1. Latar

F3 membuat Atziluth bisa memesan dashboard dari Excel: Atziluth (model lewat OpenRouter) sendiri yang menyusun tabel,
halaman, dan menu lewat MCP pribadi Rakit. Hasil uji menunjukkan batasnya ada di model, bukan alurnya:

- tool call berisi HTML/JS terpotong batas token (diperbaiki dengan `ATZILUTH_MAKS_TOKEN`);
- JS halaman memakai `await` di tingkat atas dan pasti gagal di peramban, padahal model melaporkan berhasil (diperbaiki dengan
  pemeriksaan kompilasi di Rakit);
- jawaban "ya, buka" berubah menjadi pesanan ganda (diperbaiki dengan catatan hasil alat dan pengaman pesanan).

Rakit sejak awal dirancang untuk dibangun agen pemrograman: Ruang Rakit memberi perintah `claude mcp add`, dan MCP proyek
(`/api/rakit/mcp`) punya petunjuk, templat prompt, resep, gaya, `rakit_tanya`, dan `rakit_lapor` (aktivitas tampil di Ruang
Rakit). Claude Code sudah terpasang di laptop (2.1.330).

## 2. Tujuan

Yetzirah, asisten ketiga dalam keluarga (unsur udara, pembentuk; maskot visor dan headphone, sama dengan logo Rakit), adalah
**pekerja** yang membangun di Rakit dengan Claude Code headless:

1. **Diserahi Atziluth:** setelah pesanan dashboard disetujui, Atziluth menyiapkan proyek dan data, lalu menyerahkan
   penyusunan halaman ke Yetzirah. Hasilnya (ringkasan dan alamat halaman) kembali ke Atziluth dan ke HP.
2. **Diajak bicara langsung:** dari pemilih asisten di PWA, mis. "Yetzirah, ganti grafik di dashboard bank sampah jadi per
   desa" untuk proyek yang sudah ada.

**Bukan tujuan (untuk sekarang):** Yetzirah menyentuh berkas, perintah shell, atau web; membangun di luar Rakit; memakai
Agent SDK (menyusul bila `claude -p` terbukti); berjalan dengan data asli selama F4 belum ada.

## 3. Keputusan yang sudah diambil

| Hal | Keputusan |
|---|---|
| Mesin | `claude -p` (CLI headless), dijalankan server Atziluth sebagai proses anak. Agent SDK nanti. |
| Peran | Atziluth tetap pintu percakapan dan izin; Yetzirah hanya membangun. |
| Model | `sonnet` (2026-12-04). Dibandingkan dengan `opus` bila hasil Y0 kurang. |
| Cara masuk | Login Claude Code yang sudah ada di laptop (bukan API key terpisah). |
| Anggaran | `--max-budget-usd 1` per pekerjaan, disesuaikan setelah Y0. |
| Impor | Yetzirah **boleh mengoreksi** tipe kolom. Server hanya membuat pratinjau dan proyek; menerapkan impor (dengan koreksi) dikerjakan Yetzirah. |
| Gaya | Gaya bawaan Rakit (kit `rk-*`), tanpa panduan gaya kabupaten. |

## 4. Rancangan

### 4.1 Alur pesanan dashboard

```
HP: 📎 bank-sampah.xlsx + "buatkan dashboard"
Atziluth (model OpenRouter)
  └─ pesan_dashboard ──[izin HP, satu kali]──┐
Server Atziluth (tanpa model)                │
  ├─ unggah berkas ke Rakit (impor, pratinjau)
  ├─ buat proyek mandiri
  ├─ minta token pekerja proyek itu (rkt_, terikat satu proyek)
  └─ jalankan Yetzirah: claude -p  ── MCP proyek Rakit saja ──> terapkan impor (koreksi tipe), halaman, menu
                                        │ stream-json (langkah, alat, biaya)
  ◄── hasil terstruktur {ringkasan, halaman[{nama, tujuan}], catatan} ──┘
  └─ cabut token pekerja
Atziluth: "Dashboard jadi: /menu/... Mau saya buka di layar?" ──> tampilkan_rakit
```

Perubahan dari F3: langkah susun halaman tidak lagi dikerjakan model Atziluth. `rakit_impor_terapkan`,
`rakit_simpan_halaman`, dan `rakit_pasang_menu` dilepas dari daftar putih Atziluth (tetap ada di Rakit sebagai cadangan).

### 4.2 Pemanggilan `claude -p`

Server menjalankan `claude` tanpa shell (`spawn` dengan larik argumen), di folder kerja kosong sementara:

```
claude -p "<tugas>" \
  --output-format stream-json --verbose \
  --json-schema '<skema hasil>' \
  --tools "" \
  --strict-mcp-config --mcp-config <berkas sementara: hanya server "rakit"> \
  --allowedTools "mcp__rakit__rakit_skema mcp__rakit__rakit_simpan_halaman mcp__rakit__rakit_pasang_menu ..." \
  --permission-mode dontAsk \
  --append-system-prompt "<persona Yetzirah>" \
  --model <YETZIRAH_MODEL> --max-budget-usd <YETZIRAH_ANGGARAN_USD> \
  --no-session-persistence --setting-sources ""
```

| Opsi | Alasan |
|---|---|
| `--tools ""` | Tanpa alat bawaan: tidak ada Bash, baca/tulis berkas, atau web. Yetzirah hanya punya alat Rakit. |
| `--strict-mcp-config` + satu server | MCP lain milik pengguna (Notion, Drive, dsb.) tidak ikut termuat. |
| `--allowedTools` + `dontAsk` | Alat Rakit yang didaftar disetujui otomatis; semua yang lain ditolak tanpa bertanya (tidak ada yang bisa menjawab prompt di mode headless). Izin pengguna sudah diberikan di HP. |
| `--setting-sources ""` | Tidak memuat `CLAUDE.md`, hook, atau pengaturan pengguna/proyek, supaya perilaku dapat diulang. Diuji dulu di Y0; bila belum cukup, `--bare`. |
| `--no-session-persistence` | Tidak menyimpan sesi ke disk (data dummy sekalipun). |
| `--json-schema` | Hasil akhir terstruktur, jadi Atziluth tidak perlu menebak alamat halaman dari teks. |
| `--max-budget-usd` | Batas biaya per pekerjaan; melewati batas = pekerjaan berhenti dan dilaporkan. |
| `--output-format stream-json --verbose` | Setiap pesan dan pemanggilan alat dialirkan per baris JSON untuk progres di HP. |

Alat Rakit yang dibuka untuk Yetzirah (MCP proyek): `rakit_impor_terapkan` (baru di MCP proyek; lihat §4.4), `rakit_ringkasan_tabel` (baru), `rakit_skema`, `rakit_simpan_tabel` (menambah kolom/tabel turunan),
`rakit_simpan_halaman`, `rakit_pasang_menu`, `rakit_simpan_gaya`, `rakit_lapor`, dan prompt templat. Tidak dibuka:
`rakit_mulai_dari_permintaan` (proyek sudah disiapkan server), `rakit_tambah_pengguna`, `rakit_tanya`/`rakit_tunggu_jawaban`
(jawaban di UI Rakit belum dijembatani ke HP; lihat Y4). `rakit_data` (baca baris) lihat §6.

Skema hasil (`--json-schema`):

```json
{ "type": "object", "required": ["ringkasan", "halaman"],
  "properties": {
    "ringkasan": { "type": "string" },
    "halaman": { "type": "array", "items": { "type": "object", "required": ["nama", "tujuan"],
      "properties": { "nama": { "type": "string" }, "tujuan": { "type": "string" } } } },
    "catatan": { "type": "string" } } }
```

### 4.3 Proses dan peristiwa

- **Runner** `server/src/yetzirah.js`: `jalankanYetzirah({ tugas, proyek, token, sinyal, padaLangkah })`. Mengurai
  stream-json per baris: `system/init` (model, alat yang termuat; diperiksa bahwa hanya alat Rakit yang ada), pesan
  `assistant` berisi `tool_use` (menjadi langkah), `tool_result` (ok/galat), dan `result` (subtype, `structured_output` atau
  `result`, `total_cost_usd`, jumlah giliran).
- **Peristiwa Atziluth:** tidak ada jenis baru. Saat diserahi Atziluth, langkah Yetzirah tampil sebagai `langkah.mulai` dan
  `alat.panggil`/`alat.hasil` di tugas Atziluth dengan judul generik ("Yetzirah: menyusun halaman", "Yetzirah: memasang menu").
  Saat diajak bicara langsung, tugasnya ber-`asisten: 'yet'` seperti Beriah dan Assiah.
- **Berhenti:** tombol henti di HP membatalkan sinyal; runner mematikan pohon proses (`taskkill /T /F` di Windows). Batas
  waktu per pekerjaan (bawaan 15 menit). Tetap satu tugas global.
- **Biaya dan galat:** `result.subtype` selain sukses (batas anggaran, batas giliran, galat eksekusi) menjadi galat tugas
  yang jelas; biaya dicatat di log server, tidak dikirim ke layar lihat.

### 4.4 Rakit: token pekerja

- `POST /api/rakit/saya/proyek/{id}/pekerja` (token pribadi, proyek di zona pengguna): menerbitkan token proyek `rkt_`
  (`terbitkanTokenPortal`, label "Yetzirah") untuk satu proyek. `DELETE` mencabutnya. Token pekerja yang lebih tua dari
  satu jam dicabut otomatis saat ada penerbitan baru (`rakit_token` belum punya masa berlaku).
- Rute MCP proyek (`/api/rakit/mcp`) ikut mengirim `X-Mode-Data`, supaya runner memeriksa mode data sebelum bekerja.
- MCP proyek mendapat `rakit_impor_terapkan` dan `rakit_ringkasan_tabel` untuk proyek token itu (memakai fungsi yang sama
  dengan MCP pribadi di `lib/rakit/asisten-bangun.ts`). Id impor terikat pengguna, jadi token pekerja hanya bisa menerapkan
  impor milik pengguna yang memesan. **Catatan:** ini mengubah `lib/rakit/mcp.ts`, yang di working tree pengguna masih
  berisi perubahan yang belum di-commit; dikerjakan setelah pengguna meng-commit-nya.
- Token hanya ditulis ke berkas konfigurasi MCP sementara di folder privat (dihapus setelah selesai), bukan ke argumen
  baris perintah yang terlihat di daftar proses.

### 4.5 Yetzirah diajak bicara langsung (Y3)

- Asisten `yet` di pemilih PWA (maskot sudah ada). Perintah ke Yetzirah selalu lewat izin: "Yetzirah akan mengubah proyek
  X?" Proyek ditentukan dari teks atau dari dashboard terakhir di percakapan; bila tidak jelas, Yetzirah bertanya balik lewat
  jawaban biasa, bukan menebak.
- Tiap perintah adalah satu `claude -p` baru dengan ringkasan percakapan singkat sebagai konteks (tanpa `--resume`, karena
  sesi tidak disimpan). Bila nanti perlu ingatan antar-perintah, pertimbangkan `--session-id` dengan sesi yang disimpan.

## 5. Keamanan

- Yetzirah hanya punya alat MCP Rakit untuk **satu proyek** (token pekerja). Teks di data atau halaman yang berisi instruksi
  paling jauh hanya bisa memengaruhi proyek itu.
- Tidak ada alat bawaan, tidak ada MCP lain, tidak ada pengaturan pengguna yang termuat. `system/init` di awal stream
  diperiksa; bila ada alat di luar daftar, proses dihentikan.
- Izin HP tetap satu pintu: pesanan dashboard (satu izin) atau perintah langsung ke Yetzirah (satu izin per perintah).
- Jabat tangan mode data tetap berlaku: Rakit harus menyatakan `dummy` selama Yetzirah memakai model Anthropic.

## 6. Data

`claude -p` mengirim data ke Anthropic, pihak ketiga, sama seperti OpenRouter. Selama F4 belum ada:

- Yetzirah hanya bekerja di Rakit dummy (jabat tangan mode data).
- Yang dilihat model: skema, statistik, dan pratinjau. `rakit_data` (membaca baris) **tidak** dibuka; halaman membaca data
  saat dibuka lewat SDK, seperti di F3.
- Saat F4 dibangun, Yetzirah mengikuti label yang sama: proyek berlabel di atas ambang untuk model luar tidak boleh
  diserahkan ke Yetzirah (atau Yetzirah diarahkan ke model lokal lewat gateway, dengan kualitas yang perlu diuji ulang).

## 7. Tahapan

| Tahap | Isi | Selesai bila |
|---|---|---|
| Y0 | Uji manual: token pekerja untuk proyek 11 (skrip), `claude -p --model sonnet` dengan opsi §4.2 dari terminal, tugas "perbaiki dashboard bank sampah" | Halaman jadi dan JS-nya jalan dengan data (dicek di sandbox); stream-json memperlihatkan hanya alat Rakit; `--setting-sources ""` cukup atau perlu `--bare`; biaya dan waktu tercatat |
| Y1 | Rakit: rute token pekerja (terbit/cabut, pembersihan), `X-Mode-Data` di MCP proyek | Token pekerja hanya untuk proyek di zona pengguna; dicabut setelah dipakai; uji murni |
| Y2 | Atziluth: runner `yetzirah.js` (spawn, stream-json, henti, batas waktu, anggaran), `pesan_dashboard` menyerahkan ke Yetzirah, daftar putih Atziluth disesuaikan | Excel dari HP menjadi dashboard lewat Yetzirah; "ya, buka" membuka halamannya; tombol henti mematikan proses; uji dengan `claude` tiruan |
| Y3 | Yetzirah sebagai asisten `yet` di PWA untuk mengubah proyek yang ada | Perintah ubah dashboard dari HP berhasil dengan satu izin |
| Y4 | Jembatan `rakit_tanya` ke HP (pertanyaan Yetzirah tampil sebagai kartu izin/pertanyaan) | Yetzirah bisa bertanya pilihan tampilan dan memakai jawabannya |

## 8. Belum diputuskan

Kelima pertanyaan awal sudah dijawab (§3). Tersisa:

1. **Ketentuan pemakaian otomatis:** Yetzirah memakai login Claude Code di laptop. Pastikan pemakaian dari server (dipicu dari
   HP) sesuai ketentuan langganan yang dipakai; bila perlu, beralih ke API key cukup dengan variabel lingkungan.
2. **Ingatan antar-perintah** untuk Y3 (sesi disimpan dengan `--session-id` atau ringkasan saja).

## 9. Catatan pelaksanaan

### Y0 (2026-12-04): uji manual `claude -p` pada proyek 11

Token pekerja `rkt_` untuk proyek 11 diterbitkan dengan skrip sementara (nilai hanya ditulis ke berkas konfigurasi MCP di
folder privat), lalu `claude -p` dijalankan dengan opsi §4.2 (`--model sonnet`, `--max-budget-usd 1`), tugas: halaman
"Ringkasan Bank Sampah" baru (4 KPI, 3 grafik, tabel 8 desa teratas) tanpa menghapus halaman lama. Token dicabut sesudahnya.

**Hasil:** `success` dalam 48 detik, 7 giliran, biaya 0,15 USD (model `claude-sonnet-5-5`). Alat yang dipakai:
`rakit_skema`, `rakit_simpan_halaman` (dua kali: yang kedua memperbaiki `saranGaya` dari Rakit sendiri, mis. warna hex
diganti kit `rk-*`), `rakit_pasang_menu`, lalu hasil terstruktur. JS halaman dijalankan di sandbox dengan 193 baris
asli: KPI cocok dengan DB (6.881,7 kg; Rp 20.323.490; 5.327; 193), tiga grafik terisi (5 jenis, 5 kecamatan, 4 bulan), tabel
desa sama dengan peringkat SQL (Cinunuk 1.144,5 kg teratas), tanpa galat. Langkahnya tercatat di aktivitas Ruang Rakit.
Catatan Yetzirah jujur: ia menyebut belum bisa melihat tampilan dan menandai KPI nasabah yang mungkin terhitung berulang.

**Penguncian terbukti:** `system/init` memuat alat bawaan hanya `StructuredOutput` (`--tools ""` bekerja), MCP hanya
`rakit` (`--strict-mcp-config`), `permissionMode: dontAsk`; `--setting-sources ""` diterima tanpa galat.

**Temuan untuk Y1/Y2:**
1. `--allowedTools` tidak menyembunyikan alat MCP lain; alat di luar daftar tetap terlihat model dan ditolak `dontAsk`.
   Yetzirah sempat mencoba `rakit_mulai_dari_permintaan` (ditolak) karena petunjuk MCP proyek menyuruh memanggilnya dulu
   untuk membaca gaya. Y2: sembunyikan alat lain dengan `--disallowedTools` dan berikan gaya proyek lewat `rakit_skema`
   atau tugas (Y1, di Rakit).
2. Field `tujuan` di hasil terstruktur diisi deskripsi, bukan jalur. Y2: beri `description` dan `pattern: "^/"` pada skema.
3. Pemeriksaan kompilasi JS hanya ada di MCP pribadi; MCP proyek tidak. Y1: pasang juga di `rakit_simpan_halaman` proyek
   (menyentuh `lib/rakit/mcp.ts` atau `lib/rakit/layanan.ts`, menunggu commit pengguna).
4. Sandbox pemeriksa halaman perlu `getComputedStyle` dan `Chart.defaults` tiruan karena halaman Yetzirah membaca gaya.

### Y1 sebagian (2026-12-04)

**peminjaman-alat** (cabang `feat/atziluth-f2`, commit 9e68f97): rute token pekerja
`POST/DELETE /api/rakit/saya/proyek/{id}/pekerja` (token proyek `rkt_` berlabel "Yetzirah (pekerja)", hanya proyek di
zona pemilik token pribadi; token pekerja lebih tua dari satu jam dicabut saat penerbitan baru) dan `X-Mode-Data` di MCP
proyek. Diuji langsung: terbit, dipakai, ditolak untuk proyek di luar zona, mati setelah dicabut.

**Belum:** `rakit_impor_terapkan`/`rakit_ringkasan_tabel` dan pemeriksaan kompilasi JS di MCP proyek (menyentuh
`lib/rakit/mcp.ts`, menunggu pengguna meng-commit perubahannya). Sampai itu ada, impor diterapkan server dengan tipe
tebakan (koreksi tipe oleh Yetzirah belum bisa) dan statistik diberikan di tugas.

### Y2 (2026-12-04)

**project-atziluth:**
- `server/src/yetzirah.js`: runner `claude -p` dengan opsi §4.2 plus `--disallowedTools` untuk alat proyek yang tidak
  dipakai (temuan Y0). `claude.exe` dijalankan langsung tanpa shell (dicari di balik shim npm; `YETZIRAH_CLAUDE` untuk
  jalur lain). Token pekerja hanya di `mcp.json` privat di folder sementara yang dihapus sesudahnya. `system/init`
  diperiksa: selain `StructuredOutput` dan `mcp__rakit__*`, atau MCP Rakit tidak tersambung, proses dihentikan. Batas
  waktu, tombol henti (`taskkill /T /F`), anggaran, dan hasil terstruktur (`tujuan` wajib jalur; yang bukan jalur dibuang).
- Alat dapat melaporkan langkahnya sendiri (`kabar`, menjadi `langkah.mulai` di tugas Atziluth): HP melihat "Mengunggah
  berkas", "Memuat data", "Yetzirah menyusun halaman", dst. Tanpa jenis peristiwa baru.
- `pesan_dashboard` dengan Yetzirah: unggah, proyek, impor (tipe tebakan), statistik, token pekerja, Yetzirah, cabut token
  (selalu, juga saat gagal). Argumen baru `permintaan` (apa yang ditonjolkan pengguna). Tanpa `claude.exe` kembali ke
  perilaku F3. Biaya, durasi, dan giliran dicatat di log server.
- Konfigurasi: `YETZIRAH`, `YETZIRAH_CLAUDE`, `YETZIRAH_MODEL` (sonnet), `YETZIRAH_ANGGARAN_USD` (1),
  `YETZIRAH_BATAS_MENIT` (15). Daftar putih model Atziluth tinggal `rakit_cari,rakit_skema,rakit_ringkasan_tabel`.
- Uji: `server/uji/yetzirah.test.mjs` (5, dengan `claude-tiruan.mjs`) dan satu uji jalur Yetzirah di
  `alat-pesan-dashboard.test.mjs`; suite penuh 345 lulus.

**Diverifikasi** dengan model Atziluth asli dan Claude Code asli (instans uji terpisah): "Buatkan dashboard dari Excel ini,
tonjolkan perbandingan antar desa" + lampiran menghasilkan proyek 16 dalam ±1,5 menit; HP melihat langkah Yetzirah satu per
satu; balasan menyebut alamat halaman; "Ya, buka" langsung memanggil `tampilkan_rakit` dengan alamat itu (instans uji tanpa
layar). Halaman dijalankan di sandbox dengan 193 baris: KPI cocok dengan DB, desa teratas Cinunuk 1.144,5 kg, empat grafik per
desa dan tren, tabel desa dengan Rp/kg, tanpa galat; aktivitas tercatat di Ruang Rakit; token pekerja tidak ada yang aktif.
Model Atziluth (gratis) sempat menyebut "tab Rakit di HP" yang tidak ada; bukan dari Yetzirah.

### Y3 (2026-12-04)

**project-atziluth:**
- Asisten `yet` di pemilih PWA (keempat asisten kini berdampingan; maskot di atas nama supaya muat di HP 360px). Otaknya
  model Atziluth biasa dengan persona `persona/yetzirah.md`; alatnya alat baca Rakit (`rakit_cari`, `rakit_skema`,
  `rakit_ringkasan_tabel`), `tampilkan_rakit`, dan **`ubah_proyek_rakit`** (`server/src/alat/ubah-proyek.js`).
- `ubah_proyek_rakit({ proyek, nama_proyek?, perintah, konteks? })`: satu izin per perintah ("Yetzirah akan mengubah proyek 16
  …?", perintah tampil di pratinjau). Setelah disetujui, server membaca skema, isi halaman kustom (sampai 60 ribu karakter),
  dan statistik hingga 4 tabel lewat token pribadi, lalu menyerahkannya bersama perintah ke satu `claude -p` baru. Ingatan
  antar-perintah: ringkasan konteks dari model pengantar saja (§8 no. 2: belum perlu sesi).
- Penerbitan/pencabutan token pekerja dipisah ke `alat/kerja-yetzirah.js`, dipakai `pesan_dashboard` dan `ubah_proyek_rakit`.
- Uji: `server/uji/alat-ubah-proyek.test.mjs` (5); suite penuh 351 lulus.

**peminjaman-alat:** `rakit_cari` kini menyertakan `id` proyek (model butuh id untuk `ubah_proyek_rakit`), dan alat pribadi
baru `rakit_baca_halaman` (nama, jenis, alamat, html/css/js halaman; tanpa baris data) supaya perubahan tidak menulis ulang
halaman dari nol.

**Temuan: `rakit_skema` salah melaporkan jenis halaman.** `JENIS_BALIK` di `lib/rakit/layanan.ts` membalik peta
`{ kustom: 'custom', aplikasi: 'custom' }`, sehingga setiap halaman kustom dilaporkan sebagai `aplikasi`. Pada uji pertama
Yetzirah menyimpan ulang halaman proyek 16 dengan jenis `aplikasi`, sehingga halaman itu menjadi shell aplikasi mandiri dan
menu zona tersembunyi. Proyek 16 sudah dipulihkan (disimpan ulang sebagai kustom; KPI barunya tetap ada). Atziluth kini
membetulkan jenis dari field `aplikasi` dan melarang jenis `aplikasi` kecuali diminta. Perbaikan sebenarnya (satu baris di
`layanan.ts`) menunggu pengguna meng-commit perubahannya di berkas itu; bug ini juga memengaruhi agen Rakit lain yang membaca
`rakit_skema`.

**Diverifikasi** dengan model Atziluth asli dan Claude Code asli (instans uji terpisah, izin disetujui otomatis) pada proyek 16:
1. "Tambahkan satu KPI rata-rata berat per setoran (kg) … bagian lain jangan diubah": `rakit_cari`, izin dengan nama proyek
   dan perintah lengkap, Yetzirah selesai dalam 36 detik (0,12 USD, 5 giliran). KPI ditambahkan (sebelum perbaikan jenis di atas).
2. "Ubah judul besar di halaman Ringkasan menjadi 'Ringkasan Bank Sampah per Desa'": 26 detik (0,11 USD, 3 giliran); nama
   halaman berubah, jenis tetap kustom, `aplikasiMandiri` kosong, KPI dari perintah pertama masih ada, JS lolos kompilasi.
   Balasan menyebut alamat `/menu/…` dan menawarkan membukanya di layar.

### Y1 selesai (2026-12-04)

Pengguna meminta perubahannya yang tertunda di peminjaman-alat di-commit (dua commit: hashing sandi dan deploy Vercel; tata
letak bebas, gaya, wizard). Cadangan `.vercel.bak-peminjaman-alat/` tidak ikut di-commit.

**peminjaman-alat:**
- `JENIS_BALIK` diperbaiki (`lib/rakit/layanan.ts`): peta tetap `{ table: 'tabel', card: 'kartu', custom: 'kustom' }` dan
  `jenisHalaman()`; "aplikasi" hanya untuk halaman `halamanAplikasiId`. `rakit_skema` proyek 16 kini melaporkan `kustom`.
- MCP proyek (`lib/rakit/mcp.ts`): `rakit_baca_halaman`, `rakit_impor_terapkan`, dan `rakit_ringkasan_tabel` untuk proyek
  token itu saja, memakai hak pengguna pemilik token (id impor milik pengguna lain ditolak); pemeriksaan kompilasi JS di
  `rakit_simpan_halaman` (sama dengan MCP pribadi). Aktivitas Ruang Rakit mengenali ketiga alat baru.

**project-atziluth:**
- `pesan_dashboard` dengan Yetzirah: server tidak lagi memuat data. Yetzirah menerima id impor dan pratinjau (kolom dengan tipe
  tebakan, tiga baris contoh), memuat data dengan `rakit_impor_terapkan` (boleh mengoreksi tipe, keputusan §3 no. 4), membaca
  statistik, lalu menyusun halaman. Bila Yetzirah gagal sebelum data termuat, server memuatnya dengan tipe tebakan supaya
  proyek siap dicoba lagi lewat asisten Yetzirah.
- `rakit_baca_halaman` masuk `ALAT_YETZIRAH`. Pembetulan jenis di `ubah_proyek_rakit` tetap ada sebagai pengaman.

**Diverifikasi:** dengan token pekerja sungguhan untuk proyek 16 (dicabut sesudahnya), ketiga alat baru muncul dan bekerja;
JS dengan `await` di tingkat atas ditolak; id impor asing ditolak. Pesanan `bank-sampah-dummy.xlsx` dengan Yetzirah asli
menghasilkan proyek 19 dalam 56 detik (0,19 USD, 7 giliran): Yetzirah memuat 193 baris sendiri, menyatakan tidak ada tipe yang
perlu dikoreksi, membuat halaman kustom yang lolos kompilasi dan membaca data lewat SDK. Suite Atziluth 351 lulus.

### Y4 (2026-12-04): pertanyaan Yetzirah sampai ke HP

**Rancangan:** pertanyaan memakai jalur izin yang sudah ada, bukan jenis peristiwa baru. `izin.minta` mendapat field opsional
`pertanyaan` (butir dari `rakit_tanya`), sehingga banner, lencana Izin, push, mode "menunggu" maskot, dan masa berlaku ikut
bekerja. Seperti `pratinjau`, isi pertanyaan hanya untuk perangkat kendali (layar lihat dan mode privat tidak menerimanya).
Kontrak diperbarui di `docs/arsitektur/aliran-peristiwa.md`.

**Alur:** Yetzirah memanggil `rakit_tanya` (kini diizinkan bersama `rakit_tunggu_jawaban`), dan runner melaporkannya
(`padaAlat`). `kerja-yetzirah.js` lalu memantau `GET /api/rakit/saya/proyek/{id}/pertanyaan` tiap 1,5 detik dan membuka
satu kartu per pertanyaan lewat `tanya` (diberikan agen ke `terapkan`). Jawaban dari HP (`POST /izin/:id` dengan `jawaban`)
dikirim ke `POST …/pertanyaan/{pid}` (aksi `jawab` atau `batal`). Validasi tetap di Rakit; penolakannya tampil di kartu dan
kartu tetap terbuka. Dijawab di Ruang Rakit menutup kartu HP; pekerjaan selesai menutup kartu yang tersisa; kedaluwarsa
(10 menit) atau Lewati membatalkan pertanyaan di Rakit supaya Yetzirah memakai pilihan yang paling wajar. `pratinjau` HTML
pilihan tidak dikirim ke HP; persona Yetzirah diberi tahu hal ini dan dibatasi satu kali bertanya, 1-3 butir.

**peminjaman-alat:** rute token pribadi `app/api/rakit/saya/proyek/[id]/pertanyaan` (GET) dan `…/pertanyaan/[pid]` (POST),
untuk proyek di zona pemilik token, dengan validasi yang sama dengan Ruang Rakit.

**project-atziluth:** `TanyaPengguna` dan `mintaJawaban` di `agen.js` (`adalahTanya`, `jawabTanya`), rute `/izin/:id` menerima
`jawaban`, skema `BUTIR` di `bersama/skema.mjs`, reducer membawa `pertanyaan`, penyaring membuangnya untuk layar lihat,
kartu pertanyaan di PWA (`app/src/tanya.js` untuk logikanya: pilihan tunggal, ganda, teks, "Lainnya…", Kirim dan Lewati).
Uji baru: `agen-tanya.test.mjs` (3), `yetzirah-tanya.test.mjs` (3), `app/uji/tanya.test.mjs` (1); suite penuh 358 lulus.

**Diverifikasi:**
1. Claude Code asli pada proyek 19 ("tanyakan dulu batang atau garis"): Yetzirah bertanya lewat `rakit_tanya` (pilihan Batang
   dan Garis dengan keterangan), kartu sampai lewat jembatan, jawaban tidak sah ditolak Rakit dengan pesan yang jelas, jawaban
   "Garis" diterapkan hanya pada grafik tren, 49 detik, 0,14 USD.
2. Kartu di PWA (instans uji terpisah, layar 375px): butir tunggal dengan keterangan, "Lainnya…", butir ganda, butir teks,
   hitung mundur; penolakan tampil sebagai galat dan kartu tetap terbuka; jawaban kedua sampai utuh
   (`{"jenis_grafik":"line","kpi":["nilai"]}`) dan kartu hilang.
3. Dari HP sungguhan belum dicoba.

**Catatan:** model Atziluth (pengantar) cenderung bertanya sendiri di obrolan bila perintah pengguna menyuruh bertanya; itu
wajar. Pertanyaan lewat kartu muncul saat Yetzirah sendiri memutuskan bertanya di tengah pekerjaan.

## Gambar referensi desain

`pesan_dashboard` dan `ubah_proyek_rakit` menerima `gambar_referensi` (nama berkas PNG/JPG/WebP di Kotak, maks. 3 MB; `server/src/alat/gambar-referensi.js`). Nama dan ukuran diperiksa saat rencana (sebelum izin), isi dibaca dan dicocokkan dengan tanda berkasnya saat dikerjakan. `buatYetzirah().jalankan({ gambar })` lalu memakai `-p --input-format stream-json` dan mengirim satu pesan pengguna berisi blok gambar base64 plus teks tugas lewat stdin; tanpa gambar jalurnya tidak berubah (`-p <tugas>`, stdin ditutup). Gambar tidak pernah lewat argumen atau model Atziluth, kartu izin menyebut nama gambarnya, dan tugas menyatakan isi gambar sebagai data (bukan perintah) serta melarang menyalin logo/merek. `ubah_proyek_rakit` butuh `folderKotak` (disambungkan di `index.js`). Tanpa Yetzirah, `pesan_dashboard` menolak gambar referensi.

## Wawancara dulu

`pesan_dashboard` menanyakan pemilik sebelum membangun bila permintaannya samar (`perluWawancara` di `server/src/alat/pesan-dashboard.js`): ada jalur kartu ke HP, `permintaan` kurang dari 80 karakter, tidak ada gambar referensi, dan model tidak mengisi `tanpa_wawancara: true` (pengguna menyuruh "langsung saja"). Urutan tugas Yetzirah: muat data, baca statistik, **satu** `rakit_tanya` (3-4 butir: pembaca dan keputusan, angka terpenting, tampilan halaman utama; label dan keterangan yang jelas karena pratinjau HTML tidak tampil di HP), lalu bangun dan pasang menu. Data dimuat sebelum bertanya supaya pertanyaan memakai kolom sebenarnya dan proyek tidak kosong bila kartu tak dijawab. Kartu yang dilewati atau kedaluwarsa (10 menit) membuat Yetzirah memakai pilihan paling wajar dan mencatat asumsinya. Persona Yetzirah mengizinkan pengecualian ini dari batas "satu kali, 1-3 butir". `ubah_proyek_rakit` tidak mewawancarai.
