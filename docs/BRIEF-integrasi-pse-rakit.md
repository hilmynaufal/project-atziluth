# Brief: Atziluth tersambung ke Panel/Koding (PSE) dan Rakit

Status: **F0 sampai F3 selesai (2026-12-03 sampai 2026-12-04)**, F4 rencana. Catatan pelaksanaan di §12. Menyentuh tiga repo: `project-atziluth` (pusat),
`dashboard-pse` (Panel dan Koding), dan `peminjaman-alat` (Rakit). Rujukan di sisi lain:
`dashboard-pse/docs/BRIEF-integrasi-agen.md`, `BRIEF-token-pribadi.md`, `BRIEF-rakit-low-code.md`,
`BRIEF-modul-deploy.md`, dan `peminjaman-alat/RAKIT-POC.md`.

## 1. Latar

Tiga aplikasi akan menjadi **satu merek** dengan tiga produk (empat bila Panel dan Koding dipisah):

| Produk | Peran |
|---|---|
| Panel | Inventaris dan siklus hidup aplikasi: permohonan, katalog, dokumen, pemantauan |
| Koding | Alat pengembang: pengerjaan (kartu), deploy, database, agen |
| Rakit | Low-code generator: tabel, halaman, dan dashboard sederhana |
| Atziluth | Companion di HP: pintu percakapan ke semua produk di atas |

Jalur PSE ke Rakit sudah ada (eksperimen): permintaan di Panel bisa dibangun di Rakit lewat MCP. Yang belum ada adalah
Atziluth sebagai pintu masuk, dan Rakit yang bisa dipakai tanpa berangkat dari permintaan PSE.

## 2. Tujuan

Atziluth, dari HP, bisa menjawab dan mengerjakan:

| # | Contoh | Sumber |
|---|---|---|
| P1 | "Berapa jumlah aplikasi di Kabupaten Bandung? Mana yang dibuat Diskominfo dan mana yang pihak ketiga?" | Registri aplikasi Panel |
| P2 | "Pembangunan SIAPPPA sudah sampai mana? Siapa yang mengerjakan? Apa kemajuan hari ini?" | Permintaan, tim, kartu, aktivitas repo |
| P3 | "Ada manual book / dokumentasi SPMB?" | Dokumen aplikasi/permintaan |
| P4 | "Server preview DHE sehat atau mati?" | Deploy staging dan hasil pemeriksaan kesehatan |
| R1 | "Saya punya file Excel ini, buatkan dashboard-nya." | Kotak (HP ke laptop), lalu Rakit |
| R2 | "Kita punya dashboard untuk data SPPG? Tampilkan." | Katalog Rakit, lalu layar laptop/HP |

**Bukan tujuan (untuk saat ini):** Atziluth menulis ke PSE (memindah kartu, menulis dokumen, mengubah tahap), menyentuh
data produksi, multi-pengguna, dan akses PSE produksi dari luar jaringan Diskominfo.

## 3. Keputusan yang sudah diambil

| Hal | Keputusan |
|---|---|
| Merek | Satu merek, produk seperti §1. Nama payung belum ditentukan. |
| Data | **Hanya data dummy** selama LLM yang dipakai pihak ketiga (OpenRouter). LLM lokal sedang disiapkan; peralihan dibahas di §7. |
| Arah awal | Atziluth membaca PSE; Atziluth mencari dan memesan ke Rakit. |
| Identitas di PSE | **Admin** (akun pengguna sendiri), untuk sekarang. Token pribadi dibuat dari akun admin, jadi P1 melihat seluruh registri. Untuk produksi dibahas lagi (§10). |
| Manual book | **PDF.** Atziluth **tidak membaca isinya**, hanya mengantarkan berkasnya (§5.3). |
| Token asisten | **Cakupan baru di token pribadi** (`REGISTRI_BACA`, `PEMANTAUAN_BACA`, `PEMANTAUAN_PERIKSA`, `DOKUMEN_FINAL_BACA`), bukan jenis token baru. Mati secara bawaan, bisa dimatikan admin lewat `KebijakanMcp`. |
| Proyek mandiri Rakit | **Pemilik admin** untuk sekarang. Belum dicatat ke registri Panel. |
| Penyusun dashboard Rakit | **LLM.** LLM merancang tabel dan halaman dari pratinjau berkas; data dibaca halaman saat dibuka, bukan oleh LLM (§5.4). |

## 4. Titik awal (sudah ada)

- **PSE** punya API agen `/api/agent/v1` dan satu endpoint MCP `/api/agent/v1/mcp`, dengan dua jenis token:
  `pse_agt_` (terikat satu permintaan, konteks penuh) dan `pse_prb_` (token pribadi, cakupan `SAYA_BACA`: profil,
  permintaan saya, tugas saya, Menunggu saya, **ringkasan saja**). Hak dihitung ulang tiap panggilan dan tidak pernah
  melebihi pemilik token. Panggilan MCP tercatat di `PanggilanMcp`; admin bisa mematikan alat lewat `KebijakanMcp`.
- **Data PSE untuk P1 sampai P4 sudah tersimpan:** `Application` (`skpd`, `pemilik`, `pengelola` termasuk `PIHAK_KETIGA`,
  `vendorNama`, `status`, `kondisi`), `DataClassification`, tim pengembang permintaan, `RequestCard`/`RequestCardMove`,
  `RepoEvent`, `RequestDocument`, `DeployStaging` + `DeployPeriksa` (`sehat`, `hasil` per jalur).
- **Rakit** punya MCP `POST /api/rakit/mcp` dengan 12 alat (`rakit_skema`, `rakit_simpan_tabel`, `rakit_data`,
  `rakit_simpan_halaman`, `rakit_pasang_menu`, `rakit_tambah_pengguna`, `rakit_referensi`, `rakit_simpan_gaya`,
  `rakit_tanya`, `rakit_tunggu_jawaban`, `rakit_lapor`, `rakit_mulai_dari_permintaan`). Token `rkt_` terikat ke **satu
  proyek**, dan proyek hanya lahir dari permintaan PSE. Halaman kustom punya SDK `window.rakit` dan bisa memakai Chart.js.
  Migrasi 007 sudah memperkenalkan "aplikasi mandiri" dan bendera publik.
- **Atziluth** punya pola alat `AlatAgen` (`definisi`, `perluIzin`, `rencana`, `jalankan`) yang digabung lewat
  `server/src/alat/gabung.js`, izin dari HP (kedaluwarsa 120 detik), Kotak (unggah berkas HP ke `<ruang>/kotak`), dan
  layar laptop (presentasi PDF/URL lewat Electron).

## 5. Rancangan

### 5.1 Gambaran

```
HP (PWA) ──> Atziluth server ──┬─ klien MCP ──Bearer pse_prb_...──> PSE  /api/agent/v1/mcp
                               ├─ klien MCP ──Bearer rkt_prb_...──> Rakit /api/rakit/mcp
                               ├─ unggah berkas langsung ─────────> Rakit /api/rakit/v1/impor   (bukan lewat LLM)
                               └─ layar laptop (Electron) <── tiket masuk Rakit / PDF dokumen
```

### 5.2 Atziluth: klien MCP umum

Atziluth tidak membuat alat REST satu per satu, melainkan satu **adaptor klien MCP** (`server/src/alat/mcp.js`):

- `tools/list` saat mulai (dan saat disegarkan) diubah menjadi `definisi` `AlatAgen`; `tools/call` menjadi `jalankan`.
- **Daftar putih** alat per server di `.env` supaya daftar alat tidak membengkak dan alat baru tidak otomatis terpakai.
- **Izin:** alat yang ditandai hanya-baca (`annotations.readOnlyHint`, ditambahkan di PSE dan Rakit; PSE sudah punya
  penanda `baca` per alat) berjalan tanpa izin; selain itu `perluIzin = true` lewat alur izin yang sudah ada.
- Hasil alat dipotong panjangnya seperti alat berkas; galat MCP diteruskan sebagai teks singkat.
- Variabel baru: `PSE_URL`, `PSE_TOKEN`, `RAKIT_URL`, `RAKIT_TOKEN`, `ATZILUTH_PSE_ALAT`, `ATZILUTH_RAKIT_ALAT`.
  Bila kosong, integrasi mati dan alatnya tidak tampil.

Satu pengecualian dibuat di Atziluth sendiri: **alat yang memindahkan berkas** (R1). LLM hanya menyebut nama berkas di
Kotak; server Atziluth yang membaca berkas dan mengunggahnya ke Rakit. Isi berkas tidak pernah menjadi argumen alat.

### 5.3 PSE: cakupan baru untuk asisten

Alat baru di MCP PSE, untuk token pribadi, masing-masing dengan cakupan baru yang **mati secara bawaan** dan harus
dicentang saat membuat token. Semua hasil tetap dibatasi hak pemilik token (`loadScopedAppForUser` dan sejenisnya).

| Alat | Isi | Cakupan | Untuk |
|---|---|---|---|
| `pse_aplikasi_rekap` | Angka agregat: jumlah per `pengelola`, `pemilik`, SKPD, `status`, `kondisi`; filter yang sama | `REGISTRI_BACA` | P1 |
| `pse_aplikasi_cari` | Daftar ringkas menurut nama/SKPD/pengelola: nama, SKPD, pengelola, vendor, status, URL | `REGISTRI_BACA` | P1, P2-P4 (mencari id) |
| `pse_kemajuan` | Per aplikasi atau kode permintaan: tahap, sisa SLA, tim pengembang, kartu per kolom, kartu yang pindah dan commit hari ini (atau `sejak`) | `PEMANTAUAN_BACA` | P2 |
| `pse_deploy_status` | Lingkungan staging utama (dan production bila ada): status, cabang, penanda rilis, pemeriksaan terakhir (`sehat`, waktu, jalur yang gagal) | `PEMANTAUAN_BACA` | P4 |
| `pse_deploy_periksa` | Memicu pemeriksaan kesehatan ulang (pemicu `AGEN`) | `PEMANTAUAN_PERIKSA` | P4 (dengan izin) |
| `pse_dokumen_cari` | Dokumen **final** sebuah aplikasi menurut jenis (manual book, panduan, dan sebagainya): judul, jenis, versi, nama berkas, ukuran, tanggal. Tanpa isi. | `DOKUMEN_FINAL_BACA` | P3 |
| `GET /saya/dokumen/{id}/berkas` (REST, bukan alat MCP) | Biner berkas versi final, diunduh oleh server Atziluth. Bukan isi untuk model. | `DOKUMEN_FINAL_BACA` | P3 |

**P3 tanpa membaca isi (keputusan 2026-12-03).** Alur: `pse_dokumen_cari("SPMB", "manual book")`, lalu alat Atziluth
`ambil_dokumen_pse(id)`. Server Atziluth (bukan LLM) memanggil rute REST berkas itu, mengunduh PDF ke `<ruang>/kotak`,
dan Atziluth menjawab dengan nama berkas di Kotak sehingga bisa diunduh dari HP, atau dibuka di layar laptop lewat
presentasi PDF yang sudah ada. LLM hanya melihat metadata (judul, versi, ukuran); tautan unduh tidak pernah masuk ke
LLM atau aliran peristiwa. Ringkasan isi PDF bisa ditambahkan setelah LLM lokal siap.

Cakupan baru ini sengaja melonggarkan aturan `BRIEF-token-pribadi.md` ("token pribadi tidak membuka isi"). Batasnya:
agregat, status, ringkasan, dan **berkas** dokumen final boleh diambil. Draf, kebutuhan, klasifikasi rinci, dan isi
permintaan tetap butuh token per permintaan.

### 5.4 Rakit: token pribadi, cari, dan proyek mandiri

| Alat / rute | Isi | Untuk |
|---|---|---|
| Token `rkt_prb_` | Milik satu pengguna Rakit, tidak terikat proyek. Alat proyek menerima argumen `proyek` dan hanya untuk proyek yang boleh dilihat pengguna itu. | semua |
| `rakit_cari` | Cari proyek, halaman, dan tabel menurut nama/deskripsi: judul, ringkasan, jumlah baris, tanggal ubah, alamat halaman | R2 |
| `rakit_tiket` | Tiket masuk sekali pakai (2 menit, mekanisme yang sama dengan masuk dari PSE) untuk satu halaman | R1, R2 |
| `rakit_buat_proyek` | Proyek mandiri + zona, tanpa permintaan PSE | R1 |
| `POST /api/rakit/v1/impor` | Unggah CSV/XLSX (octet-stream, maks. ukuran ditentukan), hasil **pratinjau**: kolom, tipe tebakan, jumlah baris, 3 baris contoh dengan sel teks dipotong. Belum menulis apa pun. | R1 |
| `rakit_impor_terapkan` | Menerapkan pratinjau (nama tabel, tipe kolom yang dikoreksi) menjadi tabel + data | R1 |
| `rakit_ringkasan_tabel` | Statistik per kolom tanpa baris mentah: min/maks/total untuk angka, rentang untuk tanggal, 10 nilai teratas dan jumlahnya untuk pilihan/teks pendek | R1 |

**Dashboard disusun LLM (keputusan 2026-12-03).** LLM memakai alat Rakit yang sudah ada (`rakit_simpan_tabel`,
`rakit_simpan_halaman` jenis kustom dengan Chart.js, `rakit_simpan_gaya`, `rakit_pasang_menu`). Kuncinya: halaman kustom
membaca data **saat dibuka** lewat SDK `window.rakit.data.daftar(...)`, jadi LLM cukup tahu skema dan statistik untuk
menulis kode halaman, tanpa pernah menerima baris data. `rakit_data daftar` **tidak** masuk daftar putih Atziluth selama
penyedia luar. Batas langkah per pesanan (misalnya 30 panggilan alat) supaya biaya dan waktu terkendali.

Alur R1:

```
HP: unggah Excel ke Kotak ─> "buatkan dashboard dari penjualan.xlsx"
Atziluth: pesan_dashboard(berkas) ─[izin di HP]─> rakit_buat_proyek ─> unggah ke /impor ─> pratinjau ke LLM
LLM: nama tabel, koreksi tipe ─> rakit_impor_terapkan ─> rakit_ringkasan_tabel
LLM: rancang KPI/grafik ─> rakit_simpan_halaman (kustom) ─> rakit_pasang_menu
Atziluth: rakit_tiket ─> tautan di HP, atau dibuka di layar laptop
```

Izin di HP cukup sekali untuk satu pesanan (berlaku untuk proyek yang baru dibuat itu saja), tidak per panggilan alat.

Alur R2: `rakit_cari("SPPG")`, Atziluth menjawab daftar singkat; bila diminta tampil, `rakit_tiket` lalu dibuka di
layar laptop.

**Catatan:** `POST /presentasi/url` sekarang hanya menerima https dengan DNS publik (perlindungan SSRF), sehingga Rakit
di `localhost:3200` akan ditolak. Perlu pengecualian sempit: asal yang sama persis dengan `RAKIT_URL` (dan nanti
`PSE_URL`), hanya untuk alamat tiket.

### 5.5 Pembagian asisten

- **Atziluth** (pimpinan): P1 sampai P4, R2, dan memutuskan memesan R1.
- **Yetzirah** (pembentuk) kelak mengambil alih pekerjaan membangun di Rakit. Kecocokan merek: logo Rakit adalah kucing
  visor, maskot Yetzirah juga visor dan headphone. Sampai Yetzirah dibangun, Atziluth sendiri yang menyusun dashboard
  dengan alat bangun Rakit (§5.4); persona dan alatnya dipisah sehingga mudah dipindah ke Yetzirah.

## 6. Data dummy

**Temuan yang harus dibereskan dulu:**

- DB Rakit `rakit_poc` adalah salinan `sikap_blud_prod_clone`, jadi kemungkinan berisi data asli. Atziluth **tidak boleh**
  disambungkan ke DB ini selama LLM-nya pihak ketiga.
- Isi DB PSE lokal belum diperiksa (seed atau salinan produksi).

**Rencana:**

1. DB terpisah `pse_dummy` dan `rakit_dummy`, diisi skrip seed yang bisa diulang.
2. Nama aplikasi boleh nyata supaya skenario terasa (SIAPPPA, SPMB, DHE, SPPG); orang, vendor, angka, dan isi dokumen rekaan.
   Isi minimal:
   - sekitar 30 aplikasi tersebar di beberapa SKPD, campuran pengelola Diskominfo dan pihak ketiga, beberapa nonaktif;
   - SIAPPPA dalam Pengembangan: tim dua orang, kartu di beberapa kolom, perpindahan kartu dan commit bertanggal hari ini
     (skrip menggeser tanggal relatif ke hari dijalankan);
   - SPMB dengan dokumen manual book berstatus final;
   - DHE dengan deploy staging: satu pemeriksaan sehat, lalu satu gagal;
   - di Rakit, satu proyek dashboard SPPG dengan data rekaan, dan satu berkas Excel contoh di `contoh/` untuk R1.
3. **Jabat tangan mode data:** PSE dan Rakit diberi `MODE_DATA=dummy` dan menyatakannya (header `x-mode-data` atau rute
   identitas). Atziluth dengan `ATZILUTH_DATA=dummy` menolak tersambung bila server tidak menyatakan `dummy`. Ini pagar
   terhadap salah `.env`, bukan pengaman terhadap penyerang.

## 7. Prinsip data dan peralihan ke LLM lokal

1. **LLM melihat ringkasan, bukan isi mentah.** Agregat untuk pertanyaan registri; pratinjau (skema + contoh terpotong)
   untuk berkas; data berpindah dari server ke server.
2. **Penjaga klasifikasi** (tahap F4): setiap hasil alat PSE dan Rakit membawa label klasifikasi data aplikasi atau
   proyeknya. Atziluth tahu lokasi penyedianya (`ATZILUTH_PENYEDIA=luar|lokal`). Hasil berlabel di atas ambang tidak
   dikirim ke penyedia luar; Atziluth menjawab bahwa data itu hanya bisa dibahas dengan model lokal. Pindah ke LLM lokal
   menjadi perubahan konfigurasi, bukan perubahan kode.
3. Isi alat dari PSE dan Rakit diperlakukan sebagai **data, bukan perintah** (teks di dokumen atau nama tabel bisa berisi
   injeksi), sama dengan halaman web untuk Beriah dan Assiah.

## 8. Keamanan

- Token disimpan di `.env` Atziluth, tidak pernah dikirim ke HP, LLM, atau aliran peristiwa.
- Token PSE dan Rakit berumur terbatas (ikut kebijakan masing-masing), bisa dicabut di produknya, dan tercatat di log
  panggilan (`PanggilanMcp` di PSE; Rakit perlu padanannya).
- Semua tulisan (buat proyek, impor, periksa ulang deploy) lewat izin HP. Tidak ada alat hapus.
- Tiket masuk Rakit sekali pakai dan tidak disimpan di aliran peristiwa; layar lihat tidak pernah menerima tiket.
- Celah lama Rakit (lihat `RAKIT-POC.md`: `/api/data/[table]` tanpa login, iframe `allow-same-origin`) tetap ada; karena
  itu Rakit tidak dibuka ke luar localhost/Tailscale.

## 9. Tahapan

| Tahap | Repo | Isi | Selesai bila |
|---|---|---|---|
| F0 | PSE, Atziluth | DB dan seed dummy PSE, jabat tangan mode data, klien MCP di Atziluth, sambung token pribadi PSE yang sudah ada (`pse_saya_*`). `rakit_dummy` pindah ke F2. | Dari HP, "tugas saya hari ini apa?" dijawab dari PSE dummy; Atziluth menolak server yang bukan dummy; tes adaptor lulus |
| F1 | PSE, Atziluth | Cakupan dan alat §5.3, `readOnlyHint`, daftar putih di Atziluth, alat `ambil_dokumen_pse` | P1 sampai P4 dijawab benar dari HP dengan model asli; manual book SPMB muncul di Kotak tanpa isinya terkirim ke LLM; `pse_deploy_periksa` meminta izin |
| F2 | Rakit, Atziluth | Token `rkt_prb_`, `rakit_cari`, `rakit_tiket`, log panggilan Rakit, pengecualian asal di presentasi | "Kita punya dashboard SPPG?" ditemukan dan dibuka di layar laptop tanpa login manual |
| F3 | Rakit, Atziluth | Proyek mandiri, impor dua langkah, `rakit_ringkasan_tabel`, alat `pesan_dashboard` dengan LLM menyusun halaman | Excel dari Kotak menjadi dashboard yang grafiknya benar; log OpenRouter menunjukkan LLM hanya menerima pratinjau dan statistik |
| F4 | ketiganya | Label klasifikasi di hasil alat, penjaga penyedia luar/lokal | Data berlabel terbatas tidak keluar ke penyedia luar; berganti ke penyedia lokal membukanya |

## 10. Belum diputuskan

Sudah diputuskan 2026-12-03 (lihat §3): Atziluth sebagai admin, manual book berupa PDF yang diantarkan tanpa dibaca,
dashboard Rakit disusun LLM, cakupan baru di token pribadi, dan pemilik proyek mandiri Rakit adalah admin.

1. **Identitas untuk produksi.** Admin untuk sementara; peran pimpinan yang hanya-baca dipikirkan sebelum produksi.
2. **Jangkauan ke PSE produksi** (jaringan Diskominfo) setelah LLM lokal siap: ditunda.
3. **Pencatatan dashboard Rakit di registri Panel:** ditunda.
4. **Nama merek payung.** Kandidat di §11.

## 11. Kandidat nama merek payung

Kriteria: pendek, berbahasa lokal seperti nama produknya (Panel, Koding, Rakit), tidak menempel pada slogan
kepemimpinan daerah yang bisa berganti, dan cocok dengan keluarga kucing pekerja.

| Nama | Arti | Kekuatan | Kelemahan |
|---|---|---|---|
| **Wangun** (usulan utama) | Sunda: bentuk; *ngawangun* = membangun | Lokal Kabupaten Bandung, sejalan dengan Rakit/Koding (membangun), netral untuk dokumen resmi | Kurang dikenal di luar Jawa Barat |
| Saung | Sunda: pondok tempat bekerja dan berkumpul | Hangat, cocok sebagai "rumah" semua produk | Lebih terasa tempat daripada kegiatan |
| Ucing | Sunda: kucing | Langsung terikat maskot, mudah diingat | Terlalu jenaka untuk dokumen dinas |
| Bengkel | Indonesia: tempat membuat dan memperbaiki | Dipahami semua orang | Generik, sulit dibedakan |

Contoh susunan: Wangun Panel, Wangun Koding, Wangun Rakit, dengan Atziluth sebagai asisten di dalamnya. Sebelum dipakai,
periksa bentrok nama dengan aplikasi atau merek lain di lingkungan Pemda.

## 12. Catatan pelaksanaan

### F0 (2026-12-03)

**Temuan:** DB PSE lokal `pse` berisi registri asli (200 aplikasi hasil `import-aplikasi` dari desk pemetaan, dengan
narahubung), sama seperti `rakit_poc`. Keduanya tidak boleh disambungkan ke Atziluth selama penyedia luar.

**dashboard-pse** (cabang `feat/atziluth-f0`):
- `scripts/pse-dummy.mjs`: `siapkan` (migrasi + seed dasar + seed dummy), `ulang` (reset lalu isi ulang; tanggal
  "hari ini" ikut segar), `token` (token pribadi admin dummy, dicetak sekali ke stdout), tanpa argumen = `next dev` di
  port 3100. Memuat `.env.dummy.local` (diabaikan git) di atas `.env`; menolak jalan bila `MODE_DATA` bukan `dummy` atau
  nama DB tidak berakhiran `_dummy`. Nilai kosong di `.env.dummy.local` sengaja menahan surel sungguhan dan jembatan
  Rakit dari `.env` asli.
- `next.config.mjs`: `distDir` dari `NEXT_DIST_DIR`, supaya instans dummy (`.next-dummy`) berjalan berdampingan dengan
  `npm run dev`.
- `scripts/seed-dummy.mts`: isi §6. Dua permintaan menunggu admin dibuat berstatus `DALAM_REVIEW` (sudah direview
  verifikator), karena antrean admin tidak memuat permintaan `DIAJUKAN`.
- `src/lib/mode-data.ts` + rute MCP: semua jawaban `/api/agent/v1/mcp` membawa `X-Mode-Data` bila `MODE_DATA` diatur.
  `annotations.readOnlyHint` ternyata sudah ada, tidak perlu diubah.
- Token dibuat dengan jenis agen `CLAUDE_CODE` berlabel "Atziluth" (enum `AgentJenis` belum punya `ATZILUTH`; menambah
  butuh migrasi, ditunda).

**project-atziluth:**
- `server/src/alat/mcp.js`: klien MCP (Streamable HTTP tanpa sesi, JSON atau SSE) dan `pasangAlatMcp`. Mode data
  diperiksa saat `initialize` dan di setiap panggilan, sebelum isi jawaban dibaca.
- Konfigurasi: `PSE_URL`, `PSE_TOKEN`, `ATZILUTH_PSE_ALAT`, `ATZILUTH_DATA` (bawaan `dummy`). Alat PSE hanya untuk
  Atziluth; catatan alat PSE ditambahkan ke persona; langkah berjudul "Membaca data PSE".
- Tanpa daftar putih, alat hanya-baca `pse_automaton_*` ikut terpasang; `.env` lokal membatasi ke empat `pse_saya_*`.
- Uji: `server/uji/alat-mcp.test.mjs` (8 uji: pemetaan, daftar putih, izin, mode saat pasang dan saat berganti,
  token/status/waktu/SSE, pembatalan, integrasi agen). Suite penuh 315 lulus, `npm run tipe` bersih.

**Diverifikasi** dengan model asli (OpenRouter) lewat instans Atziluth terpisah (DB sementara, port 4848) ke PSE dummy:
"Tugas saya di PSE apa saja?" (K-6 dan K-7 SIAPPPA) dan "Ada permintaan apa yang menunggu saya?" (eskalasi SLA dan dua
permintaan menunggu keputusan) dijawab benar dengan tautan. Belum dicoba dari HP. Model sempat menafsirkan
`gagalUat: false` sebagai "lulus UAT"; perlu diperhatikan saat menulis alat F1 (nama field yang tidak ambigu).

### F1 (2026-12-03)

**dashboard-pse** (cabang `feat/atziluth-f0`, commit 251a54a):
- Migrasi `20261203120000_cakupan_asisten`: `REGISTRI_BACA`, `PEMANTAUAN_BACA`, `PEMANTAUAN_PERIKSA`,
  `DOKUMEN_FINAL_BACA` di `AgentScope`, hanya untuk token pribadi (`SCOPE_ASISTEN`), mati secara bawaan. Halaman Agen saya
  mendapat kelompok "Untuk asisten" dan kalimat persetujuan ikut menyebut data asisten bila dicentang.
- Rute `/api/agent/v1/saya/{aplikasi, aplikasi/rekap, kemajuan, deploy, deploy/periksa, dokumen, dokumen/{id}/berkas}`
  dan enam alat MCP (`pse_aplikasi_rekap`, `pse_aplikasi_cari`, `pse_kemajuan`, `pse_deploy_status`,
  `pse_deploy_periksa`, `pse_dokumen_cari`). Modul `src/lib/agent-asisten*.ts` berawalan `agent-` supaya berada di sisi
  Koding menurut aturan batas Panel/Koding (lint `eslint-batas.mjs`).
- Perubahan dari rancangan: `pse_dokumen_unduh` (tautan berwaktu) diganti rute REST berkas yang dipanggil langsung oleh
  server Atziluth dengan token yang sama. Lebih sederhana dan tautan tidak pernah ada, jadi tidak bisa bocor ke model.
- Nama field eksplisit (`kesehatanTerakhir: "TIDAK_SEHAT"`, `hasil`, waktu dalam WIB), menanggapi salah tafsir
  `gagalUat` di F0. "Registri" bawaan = Aktif + Nonaktif (seperti hitungan Panel); `semua` ikut menghitung yang belum
  terdaftar.
- `pse_deploy_periksa` memakai `periksaSekarang` yang sama dengan tombol di UI (hak tim/admin, audit atas nama pemilik
  token). Seed dummy: DHE bertarget cloud dengan alamat `.test` sehingga pemeriksaan ulang benar-benar berjalan dan gagal.
- Uji: `src/lib/agent-asisten.test.ts` (10) dan penyesuaian dua uji lama; suite penuh 1517 lulus.
- DB `pse` lokal Anda belum dimigrasi; jalankan `npm run db:migrate` sebelum memakai cabang ini dengan DB itu.

**project-atziluth:**
- `server/src/alat/dokumen-pse.js`: alat `ambil_dokumen_pse` (tanpa izin: tidak menimpa, isi tidak ke model), cek mode
  data, batas 25 MB yang dibaca bertahap, nama dibersihkan oleh Kotak. 3 uji; suite penuh 318 lulus.
- Catatan alat PSE di persona menjelaskan status kesehatan terakhir vs periksa ulang, dan bahwa isi dokumen tidak dibaca.

**Diverifikasi** dengan model asli lewat instans Atziluth terpisah ke PSE dummy, kelima pertanyaan dijawab benar:
P1 27 aplikasi terdaftar, 11 Diskominfo, 8 pihak ketiga, beserta daftarnya; P2 tahap, tim, 25% kartu, perpindahan kartu
dan commit hari ini; P3 manual book SPMB masuk Kotak tanpa isinya dikirim ke model; P4 DHE tidak sehat dengan waktu
pemeriksaan dan jalur yang gagal; "cek ulang sekarang" meminta izin lalu menjalankan pemeriksaan. Belum dicoba dari HP.

### F2 (2026-12-03)

**Temuan:** aplikasi layar laptop (Electron) dan server Atziluth hanya mau mempresentasikan https publik, dan Electron
memblokir semua permintaan ke jaringan lokal. Rakit dummy ada di `http://localhost:3300`, jadi dibuat pengecualian sempit.

**peminjaman-alat** (cabang `feat/atziluth-f2` dari `feat/rakit-poc`, commit 016ef43; 18 berkas pengguna yang belum
di-commit tidak disentuh):
- DB `rakit_dummy` (bukan salinan produksi): `scripts/rakit-dummy.mjs` (siapkan, ulang, token, jalan di port 3300),
  seed lewat layanan Rakit yang sama dengan alat MCP: "Dashboard SPPG Bedas" (60 baris, halaman ringkasan dengan KPI dan
  grafik, halaman data), "Rekap Stok ATK", "Antrean Posyandu". `ulang` hanya menghapus isi seed: Prisma menolak
  `db push --force-reset` yang dijalankan agen tanpa persetujuan pengguna, dan reset skema memang tidak perlu.
- Token pribadi `rkt_prb_` (`rakit_token.jenis = 'PRIBADI'`, SQL 009), endpoint MCP terpisah `/api/rakit/saya/mcp`
  (alat `rakit_cari`, log `rakit_panggilan`, `X-Mode-Data`), dan `/api/rakit/saya/tiket`. MCP proyek lama menolak
  token pribadi. Endpoint terpisah dipilih supaya `lib/rakit/mcp.ts` (sedang diubah pengguna) tidak tersentuh.
- **Perubahan dari rancangan:** `rakit_tiket` bukan alat MCP. Tiket masuk adalah kredensial, jadi diminta server Atziluth
  lewat REST dan tidak pernah sampai ke model. Tiket sekali pakai (jti di memori proses Rakit), 60 detik, hanya untuk halaman
  di zona pengguna, dan `/masuk-pse` membuka `tujuan`-nya.

**project-atziluth:**
- `server/src/alat/rakit-layar.js`: alat `tampilkan_rakit({ tujuan })`, selalu lewat izin HP (seperti presentasi
  Assiah); server meminta tiket lalu membukanya di layar laptop. Hasil untuk model tidak memuat tiket.
- Asal internal: `periksaUrl` server dan `urlPresentasiSah`/`blokirPermintaan` Electron menerima satu asal persis dari
  konfigurasi (`RAKIT_URL` di server, `ATZILUTH_ASAL_INTERNAL` atau `--asal-internal` di Electron). Jendela yang dibuka
  dari asal itu hanya boleh memanggil asal itu (plus https publik untuk CDN); localhost lain, termasuk server Atziluth,
  tetap diblokir.
- MCP Rakit dipasang lewat `pasangAlatMcp` yang sama dengan PSE. Uji: `server/uji/alat-rakit-layar.test.mjs` (5); suite
  penuh 323 lulus.

**Diverifikasi** dengan model asli, instans Atziluth terpisah, dan instans Electron kedua (folder data sendiri) di laptop:
"Apakah kita punya dashboard untuk menampilkan data SPPG?" menemukan Dashboard SPPG Bedas beserta halaman dan tabelnya;
"tampilkan di layar laptop" meminta izin, lalu dashboard terbuka layar penuh sudah masuk, dengan KPI (157.928 porsi,
95,1%, 51 sekolah) dan grafik tampil (dicek dengan tangkapan layar lokal). Tiket terlihat di log permintaan `next dev`
Rakit (sudah terpakai dan mati setelah 60 detik). `baca_layar` Assiah tidak bisa membaca isi iframe halaman kustom.
Di panel peramban aplikasi desktop, halaman kustom Rakit gagal memuat data ("Failed to fetch") karena Local Network Access;
ini bawaan Rakit, bukan dari F2.

### F3 (2026-12-04)

**peminjaman-alat** (cabang `feat/atziluth-f2`, commit 457d27c): impor dua langkah (`/api/rakit/saya/impor` lalu
`rakit_impor_terapkan`), proyek mandiri, `rakit_ringkasan_tabel`, dan alat bangun di MCP pribadi; rincian di
`RAKIT-POC.md`. Pengurai melewati baris judul laporan di atas tabel (umum di Excel sungguhan). JS halaman diperiksa
kompilasinya sebelum disimpan.

**project-atziluth:**
- `server/src/alat/pesan-dashboard.js`: `pesan_dashboard({ berkas, nama })` dengan satu izin HP per pesanan. Server
  mengunggah berkas dari Kotak ke Rakit (isi tidak lewat model), lalu membuat proyek mandiri lewat MCP (`rakit_buat_proyek`
  tidak diberikan ke model). Izin itu mencakup `rakit_impor_terapkan`, `rakit_simpan_halaman`, `rakit_pasang_menu` hanya
  untuk proyek pesanan itu, 30 menit, maks. 30 panggilan (`izinLewat` di adaptor MCP).
- Batas langkah Atziluth 14 bila pesan_dashboard aktif. `max_tokens` model naik dari 1024 (dipatok) menjadi 8192 dan bisa
  diatur (`ATZILUTH_MAKS_TOKEN`), batas waktu 180 detik (`ATZILUTH_LLM_TIMEOUT_MS`); balasan terpotong kini dilaporkan
  sebagai terpotong, bukan "kosong".
- Berkas contoh `docs/contoh/bank-sampah-dummy.xlsx` (193 baris rekaan, dengan baris judul di atas tabel).
- Uji: `server/uji/alat-pesan-dashboard.test.mjs` (4); suite penuh 327 lulus.

**Temuan saat verifikasi:**
1. Percobaan pertama gagal setelah ringkasan: `max_tokens` 1024 memotong tool call berisi HTML/JS. Diperbaiki seperti di atas.
2. Percobaan kedua lolos semua langkah dan model melaporkan dashboard tampil, tetapi JS-nya memakai `await` di tingkat atas,
   yang tidak sah di `<script>` biasa Rakit: halaman akan gagal di peramban. Laporan model tidak cukup sebagai bukti. Diperbaiki
   dengan pemeriksaan kompilasi JS di `rakit_simpan_halaman` (galat berisi saran untuk model) dan aturan di deskripsi alat.
3. Percobaan ketiga: model menulis JS yang sah sejak awal. JS halaman dijalankan di sandbox Node dengan 193 baris dari DB:
   KPI cocok dengan DB (6.881,7 kg; Rp 20.323.490; 5.327 nasabah; 193 transaksi), tiga grafik terisi, tanpa galat.
4. Bila tugas gagal di tengah, riwayat percakapan tidak memuat apa yang sudah dikerjakan (hanya pesan yang disimpan), sehingga
   model di giliran berikutnya bisa mengulang dari awal. **Diperbaiki 2026-12-04**: pesan pengguna yang tugasnya tidak
   berbalas (gagal, dihentikan, terputus) diikuti catatan sistem berisi status akhir dan langkah alat yang sudah jalan (hasil
   lengkap dari memori proses; setelah restart dari peristiwa tersimpan, nama alat dan ringkasan saja). Diuji dengan model
   asli: tugas sengaja digagalkan setelah impor, lalu "lanjutkan" (juga setelah server dimulai ulang) meneruskan di proyek
   yang sama tanpa impor ulang. Izin pesanan disimpan di memori, jadi setelah restart setiap langkah tulis meminta izin lagi.

Belum dicoba dari HP. Proyek uji 7 (tanpa halaman) dan 8 (halaman dengan JS tidak sah) masih ada di Rakit dummy; proyek 9
adalah dashboard yang benar. `node scripts/rakit-dummy.mjs ulang` membersihkan semuanya.
