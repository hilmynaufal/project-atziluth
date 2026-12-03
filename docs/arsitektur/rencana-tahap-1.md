# Rencana implementasi Tahap 1 (Node.js)

Tujuan Tahap 1 dari BRIEF: server lokal, autentikasi perangkat, PWA minimal, chat dengan persona. Antarmuka antar bagian adalah kontrak di `aliran-peristiwa.md`.

**Selesai bila:** dari HP lewat Tailscale kamu bisa mengirim pesan, melihat maskot berganti pose, menerima balasan dengan kepribadian Atziluth, memutus lalu menyambung ulang tanpa kehilangan riwayat, dan perangkat yang belum terdaftar ditolak.

## Keputusan teknis

| Hal | Pilihan | Alasan |
|---|---|---|
| Runtime | Node.js 24 (terpasang: v24.11.0) | Bahasa sama dengan klien, reducer bisa dipakai langsung |
| Bahasa | JavaScript ESM + tipe JSDoc, diperiksa dengan `tsc --noEmit` | Tanpa langkah build; `bersama/reducer.mjs` dipakai apa adanya |
| HTTP dan WebSocket | Fastify + `@fastify/websocket` | Ringan, validasi skema bawaan |
| Validasi | Zod untuk amplop peristiwa dan perintah | Satu skema untuk server dan uji |
| Database | `node:sqlite` bawaan Node, dibungkus lapisan repositori tipis | Nol dependensi native. Masih berstatus eksperimental, jadi bila bermasalah cukup ganti isi lapisan itu dengan `better-sqlite3` |
| LLM | OpenRouter lewat `fetch` bawaan, di balik lapisan penyedia tipis; model dari konfigurasi | Satu kunci untuk banyak model, dan model tidak ditanam di kode |
| PWA | Vite + Preact | Mockup sudah berbentuk keadaan → tampilan; Preact kecil dan cepat |
| Uji | `node:test` bawaan | Tanpa kerangka tambahan |

## Struktur berkas

Satu repositori dengan npm workspaces:

```
project-atziluth/
  bersama/        reducer.mjs, skema.mjs (Zod), tipe peristiwa; dipakai server dan PWA
  server/         Fastify, penyimpanan peristiwa, autentikasi, agen
  app/            PWA (Vite + Preact)
  persona/        atziluth.md (system prompt, mudah disunting tanpa kode)
  docs/           brief, mockup, kontrak
  .env            kunci API (tidak di-commit)
```

## Tonggak

Tiap tonggak bisa diuji sendiri. Kerjakan berurutan.

### T0. Kerangka (selesai 2026-12-02)
- Workspaces `bersama` dan `server` (`app` ditambahkan di T4); reducer, contoh, dan uji dipindah ke `bersama/`.
- Skrip `npm run dev` (server dengan `node --watch`), `npm test` (`node:test`), dan `npm run tipe` (`tsc --noEmit`).
- `git init` dan `.gitignore` (`.env`, `*.db`, `node_modules`), serta `.env.example`.
- **Hasil:** `npm test` 15 dari 15 lulus, `npm run tipe` bersih, server kerangka berjalan.

### T1. Penyimpanan dan aliran peristiwa (selesai 2026-12-02)
- `bersama/skema.mjs` (Zod): validasi tiap jenis peristiwa; hanya peristiwa sah yang bisa disimpan.
- `server/src/penyimpanan.js`: tabel `peristiwa`, `tambah` (memberi `seq` dan `t`), `sejak(seq, batas)`, dan pembangunan ulang keadaan dari DB saat server menyala.
- `server/src/aplikasi.js`: WebSocket `/ws?sejak=` (snapshot, peristiwa susulan, siaran langsung), REST `/kesehatan` dan `/peristiwa`, ping 15 detik, `sistem.status` tiap 2 detik tanpa disimpan.
- `server/src/status.js`: CPU, RAM, dan disk dibaca dari `os` dan `fs.statfsSync`. **Baterai belum terbaca** (`null`): Node tidak punya API bawaan untuk itu; menyusul sebagai tugas kecil terpisah.
- Server hanya mendengarkan `127.0.0.1` sampai T2 (autentikasi) selesai. Port bawaan 4747, DB bawaan `data/atziluth.db` di akar proyek.
- **Hasil:** `npm test` 39 dari 39 lulus (3 detik), `npm run tipe` bersih, uji asap dengan server sungguhan: snapshot dan status laptop asli diterima.
- **Perubahan kontrak yang timbul:** `pesan.pengguna` ditambahkan (riwayat chat butuh pesan pengguna, bukan hanya balasan asisten); `baterai` boleh `null`; bentuk pesan snapshot dan arti `terpotong` didefinisikan; `sistem.status` dipakai klien PWA sebagai detak jantung karena peramban tidak melihat frame ping. Reducer diperbaiki agar keadaan identik sebelum dan sesudah lewat JSON.

### T2. Autentikasi perangkat (selesai 2026-12-02)
- **Pairing:** saat server mulai tanpa perangkat dan tanpa kode berlaku, konsol menampilkan kode sekali pakai `XXXX-XXXX` (berlaku 5 menit, 8 karakter tanpa huruf mirip). HP mengirimnya ke `POST /pairing` dan menerima token acak 256 bit. Server hanya menyimpan hash SHA-256 token dan kode. Lingkup (`kendali` atau `lihat`) ditentukan oleh kode, bukan oleh peminta. Lima kode salah mengunci `/pairing` selama semenit.
- **CLI:** `npm run perangkat -w server -- baru [kendali|lihat]`, `daftar`, `cabut <id>`. Bekerja langsung pada DB; perangkat yang dicabut lewat CLI diputus server paling lambat 15 detik kemudian, sedangkan lewat REST (`DELETE /perangkat/:id`) seketika.
- **Token di header, tiket untuk WebSocket.** REST memakai `Authorization: Bearer`. API WebSocket di peramban tidak bisa memasang header, jadi PWA menukar token dengan tiket sekali pakai berumur 30 detik (`POST /tiket`) lalu menyambung ke `/ws?tiket=...`. Token tidak pernah masuk URL, dan `?token=` ditolak.
- **Hanya `127.0.0.1`.** Rencana awal (mendengarkan alamat Tailscale) diganti: server tetap di `127.0.0.1` dan `tailscale serve` di depannya memberi akses tailnet sekaligus HTTPS yang dibutuhkan T4. Permukaan serangan lebih kecil.
- **Pertahanan Origin.** Permintaan dengan header `Origin` asing ditolak (403), supaya halaman web lain di laptop tidak bisa menyambung ke server lokal. Yang diizinkan: `localhost`/`127.0.0.1` dan daftar di `ATZILUTH_ASAL` (mis. nama `ts.net` milik laptop).
- **Penyaring** (`server/src/saring.js`): klien `lihat` memakai daftar putih jenis peristiwa; obrolan dan screenshot tidak pernah dikirim. Mode privat (`POST /privat`, tersimpan di DB) menyamarkan judul, perintah, hasil, dan isi izin, dan klien `lihat` langsung menerima snapshot baru saat mode berubah.
- Rute: `/kesehatan` dan `/pairing` publik; `/saya`, `/peristiwa`, `/tiket`, `/ws` butuh token apa pun; `/perangkat` dan `/privat` butuh `kendali`.
- **Hasil:** `npm test` 73 dari 73 lulus (3 detik), `npm run tipe` bersih, uji asap dengan server sungguhan: kode di konsol → pairing → token → tiket → WebSocket → cabut lewat CLI → token ditolak.
- **Keputusan yang melebihi spesifikasi awal:** (1) Mode privat juga menyamarkan judul tugas dan langkah; mockup dashboard masih menampilkannya. (2) Obrolan tidak pernah sampai ke layar eksternal, bahkan saat privat mati.
- **Belum dikerjakan:** pembatasan laju untuk rute selain `/pairing`; layar Pengaturan di PWA untuk mencabut perangkat (butuh T4); kedaluwarsa token otomatis (token berlaku sampai dicabut).

### T3. Persona dan agen minimal (penyedia LLM: OpenRouter) (selesai; balasan OpenRouter asli terverifikasi 2026-12-03)
- **Lapisan penyedia tipis** (`server/src/llm.js`): satu fungsi `selesaikan({ sistem, pesan, model, sinyal }) → { teks, pemakaian }`. Agen dan persona tidak tahu apa pun tentang OpenRouter, jadi mengganti penyedia nanti hanya mengubah satu berkas.
- **OpenRouter** memakai antarmuka yang kompatibel dengan OpenAI: `POST https://openrouter.ai/api/v1/chat/completions` dengan `Authorization: Bearer <kunci>` dan isi `{ model, messages }`. Cukup `fetch` bawaan Node, tanpa SDK dan tanpa dependensi baru. Nama model berbentuk `penyedia/model`, dan daftarnya bisa dilihat di OpenRouter.
- **Konfigurasi di `.env`:** `OPENROUTER_API_KEY` dan `ATZILUTH_MODEL` (wajib diisi, tidak ada nilai bawaan, karena model dan harganya berubah-ubah). Server menolak mulai memproses perintah bila salah satunya kosong, dengan pesan yang jelas.
- `persona/atziluth.md` dibaca saat mulai (dan dimuat ulang bila berkas berubah).
- Perintah `perintah.kirim` membuat tugas: `pesan.pengguna` → `tugas.mulai` → `langkah.mulai` (fase `berpikir`) → panggilan LLM → `pesan.asisten` → `tugas.selesai`.
- **Pemetaan galat:** gagal tersambung atau waktu habis → `tugas.gagal` kode `koneksi`; respons non-2xx (kunci salah, saldo habis, model tidak ada, kena batas laju) → `tak_terduga` dengan pesan ringkas yang aman (tanpa kunci dan tanpa isi percakapan).
- Belum ada alat dan belum streaming. Riwayat percakapan dimuat dari peristiwa `pesan.*` terakhir.
- Batas: jumlah pesan riwayat, `max_tokens`, waktu tunggu 60 detik, dan satu tugas berjalan sekaligus.
- **Uji:** klien LLM palsu (tanpa jaringan) untuk jalur sukses dan tiap jenis galat; satu uji manual dengan kunci asli sebelum dinyatakan selesai.
- **Selesai bila:** pesan lewat skrip menghasilkan urutan peristiwa yang lolos reducer, dan satu balasan nyata dari OpenRouter berhasil diterima.
- **Hasil:** `npm test` 112 dari 112 lulus (3 detik), `npm run tipe` bersih. Selain klien palsu, ada 6 uji end-to-end (`server/uji/openrouter-lokal.test.mjs`) yang memakai klien `fetch` sungguhan terhadap server HTTP lokal peniru OpenRouter: sukses, 401, tidak terjangkau, waktu habis, dihentikan, dan server dimatikan (koneksi ke penyedia terbukti diputus). Uji asap server sungguhan tanpa kunci: log "LLM belum aktif", `POST /perintah` menghasilkan 503 dan tidak ada peristiwa tercatat.
- **Keputusan:** judul tugas dan langkah dibuat generik ("Menjawab pesan"); isi obrolan hanya ada di `pesan.*`, supaya tidak bocor ke layar eksternal. `OPENROUTER_BASE_URL` opsional untuk proksi atau server tiruan. `persona/atziluth.md` adalah **draf** yang perlu Anda sunting.
- **Terverifikasi dengan OpenRouter asli (2026-12-03):** pengguna mengisi kunci dan model di `.env`, mengirim pesan dari PWA, dan menerima balasan sesuai persona. Format permintaan dan pemetaan galat terbukti benar untuk jalur sukses. Kriteria "balasan nyata dari OpenRouter" **terpenuhi**. Jalur galat dengan penyedia asli (kunci salah, saldo habis, kena batas laju) belum dicoba.

### T4. PWA minimal (kode selesai 2026-12-02, belum dipasang di HP)
- Layar **Rumah** dan **Perintah** dari mockup HP, dihubungkan ke aliran peristiwa lewat reducer bersama. Maskot memakai pose hasil `turunkanPose`.
- Layar pairing (masukkan kode), indikator "Laptop terputus", sambung ulang dengan jeda 1, 2, 4, 8 detik (maks 30).
- Manifest dan service worker supaya bisa dipasang ke layar utama.
- **HTTPS wajib:** service worker dan pemasangan PWA hanya berjalan di konteks aman. Gunakan `tailscale serve` (sertifikat HTTPS otomatis untuk nama MagicDNS) di depan server.
- **Selesai bila:** dipasang di HP dan seluruh kriteria "Selesai bila" di atas terpenuhi.

**Status (2026-12-02): kode selesai, belum dipasang di HP.** `npm test` 130 dari 130 lulus, `npm run tipe` bersih.
- **Susunan:** `app/` (Vite + Preact + htm, tanpa tahap kompilasi JSX), `bersama/maskot.mjs` (mesin sprite dipindahkan dari `docs/maskot/set-pose.html` agar dipakai bersama), `app/src/klien.js` (logika tanpa DOM), `app/src/ui.js` (layar), `app/src/gaya.css` (terang/gelap otomatis mengikuti HP).
- **Klien** (`klien.js`): pairing, `POST /tiket` lalu `/ws?tiket=&sejak=`, keadaan lewat `terapkan` bersama, sambung ulang 1, 2, 4, 8, 16, 30 detik, deteksi senyap (tidak ada pesan 7 detik, karena peramban tidak melihat ping), riwayat obrolan dimuat lewat `/peristiwa` tanpa duplikat, `tugas.gagal` dan `tugas.dihentikan` tampil sebagai catatan di obrolan. Token dicabut → kembali ke layar pairing dengan penjelasan.
- **Layar:** Pairing, Rumah (maskot, status CPU/memori/disk laptop, tugas berjalan + Hentikan, percakapan terakhir, Berhenti darurat, Lepas perangkat), Perintah (obrolan, indikator menyusun jawaban, tombol kirim berubah jadi hentikan saat bekerja).
- **Penyajian:** server menyajikan `app/dist` dari asal yang sama dengan API (`npm run bangun`, lalu `npm start -w server`). Mode pengembangan: `npm run app` (Vite :5173 meneruskan ke server :4747).
- **Uji:** 11 uji klien terhadap server sungguhan (`app/uji/klien.test.mjs`), 4 uji penyajian berkas statis termasuk path traversal dan Origin, 3 uji sprite. Uji manual di peramban (mobile 375x812) dengan server sungguhan dan OpenRouter tiruan: pairing → Rumah menampilkan status laptop asli → kirim pesan → indikator → balasan tampil.
- **Cara memakai dari HP:**
  1. Pasang Tailscale di laptop dan HP, aktifkan MagicDNS dan HTTPS.
  2. `npm run bangun`, lalu isi `ATZILUTH_ASAL=https://<nama-laptop>.<tailnet>.ts.net` di `.env` (tanpa ini server menolak permintaan dari alamat itu: 403).
  3. `npm start -w server`, lalu `tailscale serve --bg 4747` (periksa dengan `tailscale serve status`; sintaks perintah bisa berbeda antarversi).
  4. Buka alamat HTTPS itu di HP, masukkan kode pairing dari konsol, lalu "Tambahkan ke layar utama".
- **Belum terverifikasi:** (1) **Service worker dan pemasangan PWA**: panel peramban di aplikasi ini menolak mendaftarkan service worker apa pun (bahkan yang kosong), jadi `sw.js` dan manifes belum teruji di peramban sungguhan. (2) Koneksi dari HP lewat Tailscale (belum terpasang di laptop ini). (3) Tampilan di HP fisik, termasuk keyboard layar dan area aman (notch). (4) ~~Balasan dari OpenRouter asli~~: sudah terverifikasi lewat aplikasi di peramban laptop (2026-12-03).
- **Sengaja belum ada:** aksi cepat, input suara, layar Tugas/Izin/Galeri/Asisten (Tahap berikutnya), baterai laptop.

## Tugas pertama: membaca berkas (selesai dan terverifikasi dari HP, 2026-12-03)

Atziluth bisa membaca dan meringkas berkas teks di **satu folder kerja** (bawaan `<folder-rumah>/ruang-atziluth`, dibuat otomatis saat server mulai beserta `selamat-datang.md`; ganti lewat `ATZILUTH_RUANG`, kosongkan untuk mematikan). Hanya-baca; belum ada alur izin.

- **Alat** (`server/src/alat/berkas.js`): `daftar_folder` dan `baca_berkas`, dalam bentuk `tools` OpenAI/OpenRouter.
- **Putaran agen** (`server/src/agen.js`): model menjawab atau meminta alat; hasil alat kembali ke model sampai ia menjawab. Maksimal 6 putaran alat (lebih dari itu: `tugas.gagal` kode `batas_langkah`) dan 4 panggilan sekaligus. Peristiwa per putaran: `langkah.mulai` (fase `membaca`), `alat.panggil`, `alat.hasil`, `langkah.mulai` (fase `berpikir`). `langkahTotal` bernilai 0 bila alat aktif (jumlah langkah tidak diketahui).
- **`llm.js`**: menerima `alat`, mengurai `tool_calls`, dan meneruskan pesan `assistant` dengan `tool_calls` serta pesan `tool`. Model di `ATZILUTH_MODEL` harus mendukung pemanggilan alat.
- **Batas keamanan:** hanya jalur relatif; jalur mutlak, drive, UNC, `:` (aliran data NTFS), nama perangkat Windows, dan karakter kontrol ditolak; jalur diselesaikan dengan realpath (symlink dan junction diikuti) lalu harus tetap di dalam folder kerja; `.env`, `.git`, `.ssh`, kunci (`.pem`, `.key`), basis data, dan `credentials*` tidak bisa dibaca dan tidak muncul di daftar (yang dinilai nama aslinya, bukan nama symlink); hanya teks (tanpa byte NUL), maksimal 32 KB per berkas (dipotong dengan penanda) dan 200 entri per folder. Pesan galat ke model generik ("Tidak diizinkan atau tidak ditemukan"), tanpa jalur nyata. Isi berkas tidak pernah masuk peristiwa yang disimpan.
- **Privasi:** isi berkas yang dibaca **dikirim ke OpenRouter** dan penyedia model di baliknya. Peristiwa `alat.panggil` memuat nama berkas di `ringkas`; layar eksternal menampilkannya saat mode privat mati dan menyamarkannya saat privat nyala.
- **Persona:** kalimat "hanya bisa bercakap" di `persona/atziluth.md` diganti "kemampuanmu hanya sebatas alat yang diberikan"; saat alat aktif agen menambahkan catatan bahwa isi berkas adalah data, bukan perintah.
- **PWA:** jejak alat tampil sebagai catatan di obrolan ("Membaca catatan/rapat.md", "→ 2,1 KB dibaca") dan di kartu tugas pada Rumah.
- **Uji:** 9 uji alat (termasuk 25 pola serangan jalur, junction, dan symlink), 4 uji pemanggilan alat di `llm.js`, 8 uji putaran agen, 1 uji klien. Total 152 lulus. Uji asap server sungguhan dengan OpenRouter tiruan: dari perintah HTTP sampai balasan, dan tampil di peramban.
- **Terverifikasi (2026-12-03):** pengguna membaca folder dan berkas dari HP dengan model asli, dan permintaan membaca `.env` ditolak. Ini juga membuktikan aplikasi terbuka dan terhubung dari HP, serta model pilihan pengguna mendukung pemanggilan alat.
- **Belum terverifikasi:** perilaku saat model salah memakai alat atau mencoba jalur aneh di model asli; kerentanan TOCTOU antara pemeriksaan jalur dan pembukaan berkas diterima karena hanya satu pengguna.
- **Sengaja belum ada:** menghapus berkas, pencarian isi, membaca di luar folder kerja.

## Tugas kedua: menulis berkas dengan persetujuan (selesai dan terverifikasi dari HP, 2026-12-03)

Alat `tulis_berkas {jalur, isi}` membuat atau menimpa satu berkas teks di folder kerja, **hanya setelah pengguna menyetujui di HP**. Ini alur izin pertama yang dipakai.

- **Alur** (`server/src/agen.js`): bila `alat.perluIzin(nama)`, agen memanggil `alat.rencana()` (tidak menulis, hanya memeriksa dan menyusun pratinjau), mencatat `langkah.mulai` (fase `menunggu`) dan `izin.minta`, lalu menunggu. `POST /izin/:id` `{keputusan:'ya'|'tidak'}` (lingkup `kendali`; 404 bila tidak ada atau sudah diputuskan) mencatat `izin.putus` dari `hp`. Hanya `ya` memanggil `terapkan()`, yang mengulang semua pemeriksaan lalu menulis. `tidak` dan kedaluwarsa (120 dtk, `sistem`) dikembalikan ke model sebagai hasil alat dan tugas berlanjut. `hentikan`, berhenti darurat, dan `tutup` membatalkan izin yang menunggu tanpa mencatat apa pun lagi.
- **Penulisan:** berkas baru dengan flag `wx` (tidak menimpa diam-diam; folder induk dibuat bila perlu); menimpa lewat berkas sementara lalu `rename`. Risiko `sedang` untuk berkas baru, `tinggi` untuk menimpa atau bila pratinjau dipotong (isi > 3000 karakter). Batas 16 KB; ekstensi yang bisa dijalankan Windows ditolak; aturan jalur dan denylist sama dengan alat baca. `jalankan('tulis_berkas')` langsung selalu ditolak. `ATZILUTH_TULIS=tidak` mematikan alat ini.
- **Kontrak:** `izin.minta` mendapat field opsional `pratinjau` (isi yang akan ditulis). Penyaring tidak pernah mengirim `pratinjau` ke perangkat `lihat`, baik privat nyala maupun mati, termasuk di snapshot.
- **PWA:** tab **Izin** (lencana jumlah), kartu risiko dengan `judul`, `rinci`, pratinjau, hitung mundur, tombol Tolak/Setujui; banner di Rumah; catatan di Perintah; pose maskot "menunggu" turunan reducer. Perangkat `lihat` melihat kartu tanpa pratinjau dan tanpa tombol.
- **Uji:** 8 uji alur izin di server (disetujui, ditolak, kedaluwarsa, keputusan ganda, perangkat lihat, dihentikan saat menunggu, menimpa, jalur terlarang), 2 uji klien, plus uji tulis di alat dan penyaring; total 175 lulus, `npm run tipe` bersih. Uji asap server sungguhan dengan OpenRouter tiruan dan peramban: permintaan muncul, layar Izin menampilkan pratinjau, Setujui menulis berkas.
- **Terverifikasi (2026-12-03):** dari HP dengan model asli (nvidia/nemotron gratis): izin muncul, Hentikan saat menunggu tidak menulis apa pun, Setujui membuat berkas utuh (1,8 KB). Panggilan pertama model sempat berargumen JSON rusak ("Argumen tidak sah"); model memperbaiki diri tanpa menggagalkan tugas.
- **Belum terverifikasi:** perilaku model asli saat izin ditolak atau kedaluwarsa; tidak ada notifikasi push (izin hanya terlihat saat aplikasi dibuka).
- **Sengaja belum ada:** menghapus berkas, mengubah sebagian isi, notifikasi push, menyetujui dari layar desktop.

## Setelah Tahap 1 (bukan bagian Tahap 1)

Layar Tugas, Izin, dan Galeri; alat dan persetujuan nyata (Tahap 4); memori (Tahap 3); overlay desktop; dashboard eksternal.

## Prasyarat dan risiko

| Hal | Status atau tindakan |
|---|---|
| Tailscale | `tailscale` tidak terdeteksi di PATH laptop ini. Pasang dan masuk di laptop dan HP, aktifkan MagicDNS dan HTTPS, sebelum T4. |
| Kunci OpenRouter dan pilihan model | Simpan di `.env`; jangan di repositori atau di log. Dibutuhkan di T3. Beri batas pengeluaran pada kunci di dasbor OpenRouter. |
| Privasi percakapan | Isi percakapan keluar dari laptop ke OpenRouter dan penyedia model di baliknya. Kebijakan penyimpanan dan pelatihan data berbeda per penyedia; periksa sebelum memakai model untuk isi yang sensitif. |
| Laptop tidur | Server berhenti saat laptop sleep. Atur "jangan tidur saat dicolokkan" di Windows. |
| Firewall Windows | Izinkan Node untuk jaringan privat hanya pada antarmuka Tailscale. |
| `node:sqlite` eksperimental | Dibungkus lapisan repositori; ganti ke `better-sqlite3` bila ada masalah. |
| Obrolan streaming | Kontrak v1 hanya punya `pesan.asisten` utuh, jadi balasan panjang muncul sekaligus. Bila terasa lambat, tambahkan `pesan.potongan` di v1.1 (peristiwa tambahan, tidak merusak klien lama karena jenis tak dikenal diabaikan). |
| Kepribadian Atziluth | Belum ditulis. Dibutuhkan di T3; bisa dimulai dari draf pendek lalu disempurnakan sambil dipakai. |

## Urutan kerja yang disarankan

T0 → T1 → T2 → T3 → T4. T3 bisa diuji sebelum PWA ada, karena T1 sampai T3 hanya butuh skrip klien. Dengan begitu server sudah terbukti benar saat antarmuka mulai dihubungkan.

## Notifikasi push untuk izin (kode selesai 2026-12-03, belum diuji dari HP)

Saat `izin.minta` dicatat, server mengirim Web Push ke semua perangkat **kendali** aktif yang berlangganan, supaya izin terlihat walau aplikasi tertutup (izin kedaluwarsa dalam 2 menit).

- **Server** (`server/src/dorong.js`, paket `web-push`): kunci VAPID dibuat sekali dan disimpan di tabel `pengaturan`; langganan di tabel `langganan_push`. Endpoint harus `https`. Langganan yang dijawab 404/410 dihapus; perangkat yang dicabut dan perangkat `lihat` tidak menerima. REST: `GET /push/kunci`, `POST /push/langganan`, `POST /push/batal` (lingkup `kendali`, batal hanya oleh pemilik).
- **Privasi:** muatan generik ("Atziluth menunggu persetujuanmu", "Ketuk untuk meninjau permintaan.") tanpa nama berkas atau isi tulisan, karena layar kunci bisa dilihat orang lain. Muatan dienkripsi untuk perangkat pelanggan; layanan push (Google/Apple/Mozilla) hanya mengetahui adanya pesan untuk endpoint itu. Konsekuensinya laptop harus bisa keluar ke layanan push. Subjek VAPID bawaan `mailto:atziluth@example.com`, ganti lewat `ATZILUTH_PUSH_KONTAK` bila ditolak.
- **PWA:** `sw.js` menangani `push` dan `notificationclick` (membuka layar Izin); `app/src/dorong.js` mengurus izin notifikasi dan langganan; kartu "Notifikasi izin" (Aktifkan/Matikan) di Rumah. Di iPhone, notifikasi hanya jalan bila aplikasi dipasang ke layar utama.
- **Uji:** 5 uji server (kunci, pengiriman generik, batal, perangkat dicabut, 410) dan 5 uji klien; total 185. Pengiriman nyata ke layanan push belum diuji.

## Tugas ketiga: menghapus berkas ke sampah (selesai dan terverifikasi dari HP, 2026-12-03)

Alat `hapus_berkas {jalur}` memindahkan **satu berkas** ke `.sampah/` di dalam folder kerja. Tidak pernah hapus permanen: pengguna memulihkan sendiri dengan memindahkan berkas keluar dari `.sampah`.

- **Alur:** sama dengan menulis: `rencana()` (tanpa menyentuh disk) → `izin.minta` → hanya `ya` yang memanggil `terapkan()`, yang mengulang semua pemeriksaan dan menolak bila keadaan berubah. Tidak ada perubahan di kontrak, server REST, maupun PWA: judul ("Memindahkan catatan/rapat.md ke sampah?"), rinci, dan pratinjau (1000 karakter pertama bila teks) memakai bentuk izin yang sudah ada. Risiko `sedang`.
- **Batas:** hanya berkas biasa (bukan folder, bukan symlink ke luar), aturan jalur dan denylist sama dengan alat lain (`.env`, kunci, dll. tidak bisa disentuh), isi `.sampah` sendiri tidak bisa dihapus lagi, nama di sampah diberi stempel waktu dan penanda acak supaya tidak saling menimpa. `ATZILUTH_TULIS=tidak` mematikannya bersama alat tulis.
- **Uji:** 6 uji alat (rencana tanpa efek, tabrakan nama, serangan jalur, symlink, TOCTOU, jalankan langsung) dan 1 uji alur izin penuh (ditolak tidak berubah, disetujui pindah); total 192 lulus.
- **Terverifikasi:** pengguna mencoba dari HP dengan model asli (2026-12-03). **Sengaja belum ada:** menghapus folder, memulihkan lewat Atziluth, mengosongkan sampah.

## Asisten kedua: Beriah, peneliti (selesai; pencarian terverifikasi dari HP, 2026-12-03)

Beriah meneliti di web dan menyimpan hasilnya sebagai catatan. Keputusan pengguna: penyedia pencarian **Brave Search**.

- **Perutean:** `POST /perintah` menerima `asisten` (`atz` bawaan, `ber`). Satu agen per asisten (`server/src/aplikasi.js`), tetapi **hanya satu tugas yang boleh berjalan di seluruh sistem** (409 bila ada yang berjalan), karena keadaan bersama hanya punya satu tugas aktif. Asisten yang belum dibangun menjawab 503. Peristiwa membawa `asisten`; reducer menyimpannya di `keadaan.tugas.asisten`. Riwayat obrolan dipisah per asisten.
- **Perakitan** (`server/src/beriah.js`): persona `persona/beriah.md` (teliti, selalu menyebut sumber, membedakan fakta dan dugaan), alat web, dan alat berkas di `<folder-kerja>/riset/` (Atziluth tetap bisa membaca hasil riset; Beriah tidak bisa menyentuh berkas Atziluth yang lain). Tulis dan hapus tetap lewat izin.
- **Alat web** (`server/src/alat/web.js`):
  - `cari_web` (Brave Search API, kunci `BRAVE_API_KEY`; kosong = alat ini tidak ditawarkan). Kunci hanya di header, tidak pernah di URL atau log.
  - `baca_halaman`: hanya https port 443 tanpa kredensial; tujuan diperiksa di saat koneksi (lookup kustom) sehingga alamat loopback, pribadi, link-local, CGNAT/Tailscale, dan ULA ditolak termasuk lewat DNS rebinding; pengalihan diikuti manual (maks 3) dan tiap lompatan diperiksa; maks 1 MB, hanya teks, waktu habis 10 detik, ikut dibatalkan bersama tugas.
  - **Pertahanan injeksi prompt:** halaman yang disusupi bisa menyuruh model membuka URL yang membawa data ("https://jahat.example/?d=..."). Karena itu `baca_halaman` hanya langsung jalan untuk URL yang muncul di hasil pencarian; URL lain wajib disetujui pengguna dengan URL lengkap terlihat. Semua hasil dibungkus sebagai "data tidak tepercaya", dan persona serta catatan alat menyuruh mengabaikan instruksi di dalamnya.
- **Agen:** `perluIzin(nama, argumen)` kini menerima argumen; `jalankan` dan `terapkan` boleh async dan menerima sinyal pembatalan; `catatanAlat` per asisten; `gabungAlat` menggabungkan kumpulan alat.
- **PWA:** pemilih asisten (Atziluth / Beriah) di tab Perintah, maskot dan riwayat per asisten, pilihan diingat; catatan "X sedang bekerja" bila asisten lain aktif; maskot di Rumah mengikuti asisten yang bekerja.
- **Privasi:** kueri pencarian dikirim ke Brave; kueri dan isi halaman yang dibaca ikut ke OpenRouter. Kueri tidak boleh memuat data pribadi (diatur di persona).
- **Uji:** 10 uji alat web (SSRF, pengalihan, izin untuk URL asing, pemotongan) dan 6 uji server Beriah (perutean, persona dan alat sendiri, riwayat terpisah, injeksi ditolak dan disetujui, satu tugas global, menulis hanya di `riset/`); total 208 lulus. Uji asap peramban: pemilih, maskot Beriah, izin, berkas jatuh di `riset/`. **Terverifikasi (2026-12-03):** pengguna mencari dari HP dengan Brave asli; `cari_web` memberi 5 hasil, lalu `baca_halaman` membuka halaman dari hasil itu tanpa izin dan tugas selesai. **Belum terverifikasi:** izin untuk URL asing dan menulis catatan riset dari HP dengan model asli.
- **Sengaja belum ada:** serah-terima Atziluth ke Beriah, dua tugas paralel, Yetzirah dan Assiah, unduh PDF, eksekusi JavaScript halaman.

## Asisten ketiga: Assiah (pelaksana), tingkat 1: browser terisolasi

- **Cakupan:** `buka_halaman`, `screenshot_halaman`, `tutup_browser`. Belum ada klik, ketik, atau kendali desktop (tingkat 2 dan 3).
- **Isolasi:** `playwright-core` dengan Edge/Chrome sistem, konteks baru dan kosong (tanpa login pemilik). Semua permintaan lewat satu penjaga: hanya https publik, navigasi frame utama hanya ke host yang sudah disetujui. Popup ditutup, unduhan dibatalkan, dialog ditolak, izin perangkat dan service worker diblokir. Host baru wajib izin dari HP; browser menutup sendiri setelah 5 menit menganggur.
- **Pengalihan:** uji asap dengan Edge nyata menunjukkan pengalihan HTTP lintas host tidak melewati penjaga lagi. Karena itu URL akhir diperiksa setelah `goto`; bila host belum disetujui, halaman dikosongkan dan hasilnya "Pengalihan diblokir". Sisa risiko: satu GET buta ke host tujuan pengalihan sebelum diblokir, dan DNS rebinding.
- **Screenshot:** PNG di `data/tangkapan` (`FOLDER_TANGKAPAN`), peristiwa `screenshot.baru`, `GET /tangkapan/:berkas` hanya lingkup `kendali`, `no-store`, dibersihkan setelah 7 hari. Layar lihat tidak pernah menerimanya. Gambar ke model hanya bila `ATZILUTH_VISION=ya`, dan hanya yang terbaru.
- **Uji:** 223 lulus; uji asap Edge nyata lulus. **Belum terverifikasi:** tampilan dari HP, vision dengan model asli.

## Klien desktop: overlay maskot dan presentasi PDF (layar-laptop, Electron)

- **Paket `layar-laptop/`:** aplikasi Electron, klien ketiga setelah PWA dan layar lihat. Berlingkup `lihat`: hanya menampilkan. Dipasangkan sekali dengan `--kode=XXXX-XXXX` (kode dari `npm run perangkat -w server -- baru lihat`); token disimpan di folder data aplikasi dan diberikan ke halaman lewat IPC (bukan argumen proses). Kode `kendali` ditolak.
- **Overlay maskot:** jendela transparan, tanpa bingkai, selalu di atas, tembus klik, tanpa fokus; halamannya `/overlay.html` (build kedua di `app/`), memakai maskot dan reducer yang sama dengan PWA. Bawaannya tidak tertangkap screenshot atau rekaman layar (`setContentProtection`); bisa diubah dari menu baki. Menu baki: sembunyikan, pilih pojok, layar presentasi, keluar.
- **Presentasi PDF:** folder `presentasi/` di dalam folder kerja. Keadaan hidup di reducer bersama (`presentasi: {berkas, halaman, total} | null`) lewat peristiwa baru `presentasi.buka`, `presentasi.halaman`, `presentasi.tutup` (tambahan, kontrak v1 tidak berubah). REST (lingkup `kendali`): `GET /presentasi`, `POST /presentasi/buka`, `/presentasi/halaman` (`{arah}` atau `{halaman}`, dijepit ke 1..total), `/presentasi/tutup`. `GET /presentasi/berkas` (kendali dan lihat) menyajikan hanya PDF yang sedang terbuka; klien tidak pernah mengirim jalur.
- **Validasi PDF:** nama tanpa jalur, berakhiran .pdf, bukan tautan simbolik, maksimal 50 MB, berawalan `%PDF-`; jumlah halaman dihitung server dengan pdf.js (legacy build, skrip dimatikan). Presentasi tidak dilanjutkan setelah server dimulai ulang.
- **Layar presentasi:** saat overlay melihat `presentasi` terbuka ia memberi sinyal ke cangkang, yang membuka jendela layar penuh (`/layar-presentasi.html`, pdf.js) di layar tambahan bila ada, bila tidak di layar utama (bisa dipilih dari baki). Esc menutup jendela itu saja. Jendela presentasi tidak disembunyikan dari rekaman (sengaja: untuk dipresentasikan).
- **Privat:** nama berkas disamarkan ("Presentasi") untuk layar lihat saat mode privat. Layar lihat tidak bisa mengendalikan presentasi (403).
- **PWA:** tab baru "Layar": daftar PDF, tampilkan, sebelumnya/berikutnya, loncat ke halaman, tutup.
- **Uji:** 6 uji server presentasi, 4 uji pairing desktop; total 233 lulus. Render pdf.js diperiksa di peramban panel (halaman benar, nomor halaman, menutup saat tutup). **Belum terverifikasi:** jendela Electron di layar tambahan nyata, tembus klik dan selalu-di-atas, dan alur dari HP sungguhan.
- **Sengaja belum ada:** asisten membuka presentasi lewat perintah (alat Assiah/Atziluth), catatan pembicara.

### Presentasi alamat web (jenis `url`)

- **Alur:** tab Layar → "Atau tampilkan alamat web" → Periksa (tinjau host dan alamat) → Tampilkan di laptop. `POST /presentasi/url {url}` memvalidasi di server (`periksaUrl`: hanya https, host publik, DNS tidak mengarah ke jaringan lokal, tanpa kredensial atau port aneh; fragmen `#` dipertahankan), lalu mencatat `presentasi.buka {jenis:'url', url}`.
- **Jendela web terkunci (Electron):** layar penuh, tanpa preload dan tanpa token perangkat, sesi sementara, izin peramban ditolak, unduhan dibatalkan, navigasi hanya ke keluarga host yang sama, permintaan ke jaringan lokal atau skema non-https dibatalkan, Esc menutup. URL divalidasi ulang di Electron karena datang dari halaman overlay.
- **Navigasi:** `POST /presentasi/tombol {tombol}` (daftar putih: panah, PageUp/Down, Home, End, Space) mencatat `presentasi.tombol`; overlay meneruskannya ke jendela web lewat `sendInputEvent`. Replay-safe: hanya `perintah.n` yang lebih baru dan masih segar (<5 detik) dijalankan. `/presentasi/halaman` untuk jenis url membalas 409, begitu pula `/presentasi/tombol` untuk PDF.
- **Penunjuk (trackpad dari HP):** tab Layar punya papan sentuh: geser = gerakkan penunjuk, ketuk atau tombol Klik = klik, dua jari = gulir. `POST /presentasi/penunjuk` (kendali; 409 bila bukan presentasi url) meneruskan `{aksi:'gerak',dx,dy}` (pecahan layar, ±1), `{aksi:'klik',ganda?}`, `{aksi:'gulir',dy}` (±1000) sebagai peristiwa SEMENTARA `presentasi.penunjuk` ke layar lihat saja: tidak disimpan, tanpa seq, jadi tidak ada replay klik lama. Cangkang Electron memeriksa ulang (`periksaPenunjuk`), menyimpan posisi, mengirim mouseMove/mouseDown/mouseUp/mouseWheel lewat `sendInputEvent`, dan menggambar titik merah lewat jendela terpisah tembus klik (tidak ada skrip yang disuntik ke halaman web). Titik memudar setelah 3 detik. Terverifikasi di Electron nyata dengan example.com: gerak, klik, dan gulir sampai ke halaman di koordinat yang benar.
- **Interaksi Assiah di layar (jalur 1):** alat `baca_layar`, `klik_layar`, `ketik_layar`, `gulir_layar` (`server/src/alat/layar.js`). Server MEMUTUSKAN (pemindai dan penilai dibagi lewat `bersama/halaman.mjs`: kolom sensitif ditolak, tombol berisiko izin tegas, klik/ketik pertama per situs izin jendela 10 menit, batas 40 aksi per presentasi) dan klien desktop hanya MELAKSANAKAN (`layar-laptop/src/alat.mjs`): perintah dikirim sebagai peristiwa sementara `presentasi.alat {id, aksi, ...}` ke layar lihat (tidak disimpan), overlay meneruskannya lewat IPC ke cangkang, yang memindai elemen, menggulirkan elemen ke tengah, memastikannya tidak tertutup, lalu mengklik (mouseDown/Up) atau mengetik (insertText) sebagai input sungguhan. Hasil kembali lewat `POST /presentasi/hasil {id, ok, data}` (hanya id yang sedang ditunggu, batas waktu 10 detik, data divalidasi zod dan dipangkas). Titik penunjuk ikut berpindah ke elemen yang diklik. Terverifikasi di Electron nyata dengan LLM berskrip pada httpbin.org/forms/post: baca, ketik nama, klik radio, gulir.
- **Batas:** situs publik tanpa login; tidak ada indikator halaman; deck web yang memakai kontrol sendiri mungkin tidak merespons tombol.
- **Lewat obrolan (Assiah):** alat `presentasikan {url | berkas}` (selalu butuh izin di HP, judul "Tampilkan <host> layar penuh di laptop?"), `tombol_presentasi`, `halaman_presentasi`, `tutup_presentasi` (tanpa izin tambahan). Memakai `kendaliPresentasi` yang sama dengan rute REST (satu jalur validasi dan peristiwa). Ditolak dengan penjelasan bila tidak ada layar laptop (lihat) yang tersambung. Kode: `server/src/alat/presentasi.js`, digabung ke alat Assiah lewat `gabungAlat`.
- **Uji:** 265 lulus. Uji Electron nyata: jendela url terbuka, diganti, ditutup, overlay tetap. **Belum terverifikasi:** efek tombol pada deck nyata, layar tambahan nyata, alur dari HP sungguhan.

## Assiah: interaksi di browser terisolasi (gulir, klik, ketik)

- **Alat baru:** `baca_elemen` (daftar elemen interaktif yang terlihat dengan referensi e1, e2, ...; label dari aria-label, `<label>`, teks, atau placeholder), `gulir {arah, jumlah}`, `klik {ref}`, `ketik {ref, teks}`, `tekan_tombol {tombol}`. Referensi dipasang sebagai atribut `data-atz-ref` dan diperiksa tepat satu elemen saat dipakai; referensi dikosongkan saat halaman berpindah.
- **Izin:** aksi pertama (klik, ketik, Enter/Spasi) di satu host meminta izin "mengklik dan mengetik di <host> selama 10 menit"; sesudahnya langsung sampai jendela habis. Jendela hanya berlaku untuk host-nya, hilang saat `tutup_browser`. Tombol berisiko (bayar, kirim, hapus, masuk, unggah, mengirim formulir sandi, dan sejenisnya) SELALU minta izin tegas (risiko tinggi) dan tidak membuka jendela. Gulir, baca_elemen, dan tombol navigasi (Tab, panah, PageUp/Down, Home, End, Escape) tanpa izin.
- **Ditolak mutlak:** mengetik di kolom sandi, kode verifikasi, kartu, atau data keuangan (dinilai dari type, autocomplete, nama, label); Enter/Spasi saat fokus di tombol berisiko, formulir sandi, atau kolom sensitif; tombol keyboard di luar daftar (tidak ada kombinasi seperti Ctrl+W atau F12).
- **Batas:** 40 aksi per sesi browser, teks ketik maksimal 500 karakter tanpa karakter kontrol. Klik yang mengarah ke host belum disetujui diblokir oleh penjaga (dan diperiksa ulang lewat URL akhir); halaman dikosongkan.
- **Privasi di aliran:** ringkasan panggilan generik ("Mengklik elemen", "Mengisi kolom"); teks yang akan diketik hanya muncul sebagai `pratinjau` izin untuk perangkat kendali.
- **Temuan uji asap Edge nyata:** label kolom isian awalnya kosong (labelnya `<label>` terpisah) dan radio tampak "sudah terisi"; keduanya diperbaiki. Terbukti di httpbin.org/forms/post: ketik, klik radio, gulir, tombol Submit order bertanda berisiko (tidak diklik), dan klik tautan example.com ke iana.org diblokir.
- **Uji:** 10 uji interaksi (Playwright palsu) dan perbaikan uji lama; total 243 lulus. **Belum terverifikasi:** alur dari HP dengan model asli (kualitas pemilihan referensi oleh model gratis), dan mode `ATZILUTH_BROWSER_TAMPAK=ya` selama interaksi.
- **Sengaja belum ada:** profil permanen untuk situs yang butuh login, unggah dan unduh berkas, banyak tab, drag dan drop, iframe lintas asal.
