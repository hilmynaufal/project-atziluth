# Project Atziluth — Brief

Asisten pribadi yang berjalan di laptop sendiri: punya kepribadian kustom, memori, bisa belajar (lewat catatan dan skill), dan bisa dikendalikan dari HP lewat aplikasi buatan sendiri. Proyek ini juga tantangan pribadi untuk membangun semua lapisannya sendiri.

## 1. Tujuan

- Satu asisten milik sendiri, berjalan lokal, terhubung ke HP dan layar lain di jaringan yang sama.
- Bisa menerima perintah dari HP lalu bertindak di laptop (mirip Claude Dispatch).
- Antarmuka kustom (bukan chat saja): tombol aksi cepat, galeri screenshot, status tugas, persetujuan aksi.
- Memori jangka panjang dan kepribadian yang konsisten.

**Bukan tujuan (untuk saat ini):** melatih atau fine-tune model, multi-user, publikasi ke app store, menjalankan agen otonom tanpa pengawasan.

## 2. Prinsip desain

1. **Lokal dulu.** Laptop adalah server. Tidak ada server cloud sendiri.
2. **Tool terstruktur dulu, computer use belakangan.** Shell, file, dan browser otomatis (Playwright) lebih cepat dan murah daripada screenshot lalu klik.
3. **Aksi berisiko selalu minta persetujuan** lewat tombol di HP (hapus, kirim pesan, bayar, ubah sistem).
4. **Klien itu terpisah dari backend.** Backend menyediakan API; PWA, layar eksternal, dan (opsional) Telegram hanyalah klien berbeda.
5. **"Belajar" = memori dan skill**, bukan perubahan model.

## 3. Empat asisten dan maskot

Rencananya ada empat asisten satu keluarga, tetapi **yang dibangun dulu hanya satu: Atziluth.** Nama dan unsur mengikuti empat dunia Kabbalah.

| Asisten | Unsur | Peran | Maskot (kucing pekerja) |
|---|---|---|---|
| Atziluth | Api | Pemimpin dan pembuat keputusan | Direktur: kacamata hitam dan dasi, bulu oranye |
| Beriah | Air | Peneliti, pembelajar, perencana | Kacamata dan buku, bulu biru |
| Yetzirah | Udara | Pembentuk: koding dan rancangan (peran ini dipilih dengan ragu, disarankan koder) | Visor dan headphone, bulu ungu |
| Assiah | Tanah | Pelaksana (executor) | Helm proyek, bulu hijau |

Alur kerja bila semuanya ada: Atziluth memutuskan → Beriah meneliti dan merencanakan → Yetzirah membangun → Assiah menjalankan.

**Maskot.** Piksel 32x32, kucing berwajah android dari dashboard-pse. Tubuh, telinga, dan ekor sama untuk semua. Pembeda: warna bulu per unsur dan perlengkapan kepala atau badan. Pada ukuran 16 px Atziluth dan Assiah mirip dalam siluet, jadi warna yang membedakan.

Tujuh pose dikendalikan sinyal agen yang nyata, dan sinyal yang sama dipakai di desktop, HP, dan layar eksternal:

| Sinyal agen | Pose |
|---|---|
| Menganggur | diam |
| Menimbang | berpikir |
| Membaca file atau web | membaca |
| Menulis atau mengetik | mengetik |
| Butuh persetujuan | menunggu |
| Gagal | galat |
| Berhasil | selesai |

Di desktop, maskot melayang di layar dan hinggap di jendela yang sedang dikerjakan. Untuk versi nyata dibutuhkan overlay (Electron atau Tauri): transparan, selalu di atas, tembus klik, dan disembunyikan saat screenshot atau computer use.

Berkas eksplorasi dan mockup:
- `docs/maskot/keluarga-kucing.html`: pilihan keluarga kucing dan uji siluet
- `docs/maskot/set-pose.html`: tujuh pose untuk keempat kucing
- `docs/maskot/tampilan-desktop.html`: mockup layar desktop interaktif
- `docs/ui/aplikasi-hp.html`: mockup aplikasi HP interaktif
- `docs/ui/dashboard-eksternal.html`: mockup dashboard layar eksternal (TV/monitor)

## 4. Arsitektur

```
HP (PWA) ──┐
Layar eksternal (dashboard) ──┼─ Tailscale ─► Laptop: server lokal (REST + WebSocket)
Telegram (opsional) ──┘                         ├─ Agen (loop: LLM → tool → hasil)
                                                ├─ Persona (file system prompt)
                                                ├─ Memori (SQLite + catatan .md + embedding)
                                                ├─ Antrean tugas + penjadwal
                                                ├─ Log aksi + tombol stop
                                                └─ Tools: browser, screenshot, shell, file, kontrol sistem
```

| Komponen | Pilihan awal |
|---|---|
| LLM | OpenRouter (diputuskan; satu kunci untuk banyak model, model dipilih lewat konfigurasi); opsional Ollama lokal |
| Klien mobile | PWA; bisa dibungkus Expo kalau perlu fitur native |
| Jaringan | Tailscale (privat, gratis); tanpa membuka port |
| Backend | Node.js 24 (diputuskan), Fastify + WebSocket; rincian di `docs/arsitektur/rencana-tahap-1.md` |
| Penyimpanan | SQLite + file markdown |

## 5. Desain aplikasi HP

Mockup interaktif ada di `docs/ui/aplikasi-hp.html` (PWA, dipakai satu tangan, tema terang dan gelap, aksen warna mengikuti asisten aktif).

| Layar | Isi |
|---|---|
| Rumah | Maskot dan status, status laptop, banner izin menunggu, enam aksi cepat, tugas terakhir |
| Perintah | Chat dengan kartu screenshot, saran cepat, kolom ketik, mikrofon |
| Tugas | Pose maskot, kemajuan, langkah, jejak alat, tombol Hentikan, miniatur layar laptop |
| Izin | Kartu persetujuan dengan tingkat risiko dan perintah persis, aturan otomatis, riwayat |
| Galeri | Screenshot dengan filter dan tampilan penuh |
| Asisten dan memori | Ganti asisten, lihat dan hapus memori, pengaturan perangkat dan tombol berhenti darurat |

Prinsip UX:
1. Navigasi dan tombol utama di setengah bawah layar.
2. Status selalu terlihat lewat maskot dan chip asisten.
3. Persetujuan diprioritaskan: tab sendiri, lencana merah, banner di Rumah.
4. Selalu ada tombol berhenti untuk tugas berjalan.
5. Izin menampilkan risiko dan perintah persis, bukan ringkasan.

Aksi baca-saja boleh disetujui otomatis. Menulis dan menghapus selalu bertanya, dan aturan itu tidak bisa dimatikan.

## 6. Desain dashboard layar eksternal

Mockup interaktif: `docs/ui/dashboard-eksternal.html` (kanvas 16:9 untuk TV atau monitor kedua di jaringan yang sama).

- **Hanya tampil, tanpa input.** Layar tidak bisa menyetujui apa pun; izin hanya bisa diberikan dari HP atau laptop. Ini juga membuat layar aman dipasang di ruang bersama.
- **Tiga kolom.** Kiri: maskot, nama, dan status. Tengah: tugas berjalan (langkah, kemajuan, jejak alat) atau tampilan siaga dengan agenda berikutnya. Kanan: status laptop (CPU, RAM, disk, baterai), agenda hari ini, aktivitas terbaru.
- **Terbaca dari jauh.** Teks minimal 22 px pada kanvas 1920x1080, kontras tinggi, satu pesan utama sekali tampil.
- **Izin mengambil alih.** Banner kuning besar di bawah, dengan risiko dan perintah persis, dan maskot berpose menunggu.
- **Galat memenuhi layar** selama beberapa detik, lalu kembali ke siaga dan menunggu arahan dari HP.
- **Mode privat.** Perintah, nama berkas, dan isi izin disamarkan kalau layar menghadap tamu.

## 7. Aliran peristiwa agen

Kontrak data antara server dan semua klien: `docs/arsitektur/aliran-peristiwa.md`, dengan reducer acuan (`bersama/reducer.mjs`), contoh urutan (`bersama/contoh-peristiwa.json`), dan uji yang bisa dijalankan (`npm test`).

- Server hanya mengirim fakta (tugas mulai, langkah, alat, izin, selesai, gagal). Pose maskot dan status diturunkan di klien dengan reducer yang sama, jadi satu sumber kebenaran.
- Tiap peristiwa bernomor `seq`. Klien yang putus menyambung ulang dengan `sejak=<seq>` dan menerima yang terlewat.
- Semua peristiwa disimpan di SQLite dan menjadi log aksi yang diminta bagian keamanan.
- Penyaringan dilakukan server: layar eksternal berlingkup `lihat` tidak menerima isi sensitif saat mode privat, dan tidak bisa memberi perintah.
- Persetujuan: keputusan pertama yang dihitung; tanpa jawaban sampai kedaluwarsa dianggap ditolak.

## 8. Cakupan fitur bertahap

**Tahap 1 — Fondasi.** Server lokal, autentikasi perangkat, PWA minimal, chat dengan persona kustom.
**Tahap 2 — Aksi cepat.** Tombol buka halaman di browser laptop, screenshot dikirim ke HP, status laptop (baterai, CPU, disk), kunci layar/sleep.
**Tahap 3 — Memori.** Fakta dan preferensi tersimpan, pencarian relevan sebelum menjawab, rapikan memori berkala.
**Tahap 4 — Agen dengan tool.** File di folder terbatas, perintah shell dengan konfirmasi, tugas latar belakang, penjadwalan, notifikasi push.
**Tahap 5 — Browser otomatis dan skill.** Playwright, agen menulis dan memakai ulang skill buatannya sendiri.
**Tahap 6 — Layar eksternal dan computer use.** Dashboard di TV/monitor sebagai klien kedua; computer use hanya untuk app tanpa API.

## 9. Contoh kasus penggunaan

- **Simpel:** buka halaman tertentu, screenshot ke HP, status laptop, kunci layar, catatan cepat.
- **Menengah:** ringkas PDF terbaru, cek situs proyek hidup atau tidak lalu kirim screenshot jika error, `git status`/`npm test` dan laporkan hasilnya, pengingat kontekstual, briefing pagi.
- **Lanjutan:** ekspor data dari dashboard lalu rapikan jadi spreadsheet, tugas coding kecil dengan persetujuan diff dari HP, pemantauan berkelanjutan, skill yang dipelajari dari contoh.
- **Sulit:** computer use pada app tanpa API, tugas panjang tanpa pengawasan, aksi atas namamu, membaca konten tak tepercaya sambil punya akses shell.

## 10. Keamanan

- Hanya perangkat terdaftar yang boleh memberi perintah (token perangkat + Tailscale).
- Aksi berisiko butuh persetujuan eksplisit dari HP.
- Folder kerja dan perintah shell dibatasi (allowlist); kredensial tidak diberikan ke agen.
- Konten dari web atau email dianggap data, bukan perintah (risiko prompt injection).
- Semua aksi dicatat di log yang bisa dilihat; ada tombol stop darurat di UI.

## 11. Biaya dan batasan

- Infrastruktur praktis gratis (Tailscale, tanpa server). Biaya utama API LLM: kira-kira $5–20/bulan pemakaian ringan, $30–100+/bulan pemakaian agen berat. Computer use paling boros.
- Laptop harus menyala dan tidak sleep.
- Computer use lambat dan bisa salah klik.
- Memori bisa menggembung atau salah; perlu perapian berkala.
- Agen bisa melenceng pada tugas panjang; perlu batas langkah dan checkpoint.

## 12. Pertanyaan terbuka

- Kepribadian Atziluth (nada bicara, bahasa, batasan sikap). Nama dan peran sudah ditetapkan.
- Peran Yetzirah (koder) masih bisa berubah saat asisten itu mulai dibangun.
- Overlay maskot di desktop: Electron atau Tauri?
- Layar eksternal: hanya menampilkan dashboard, atau juga mengendalikan komputer lain?
- Model LLM: API saja, atau ada kebutuhan mode offline dengan Ollama?
- Notifikasi push: cukup PWA, atau perlu app native?

## 13. Langkah berikutnya

Sudah selesai: brief, maskot dan pose, mockup desktop, mockup aplikasi HP, mockup dashboard layar eksternal, kontrak aliran peristiwa, keputusan backend (Node.js), rencana Tahap 1.

Status: T0–T4 sudah dikerjakan. Balasan OpenRouter asli sudah terverifikasi (2026-12-03). Tugas pertama (baca berkas di satu folder kerja) terverifikasi dari HP dengan model asli. Tugas kedua (menulis berkas dengan persetujuan dari HP, tab Izin) terverifikasi dari HP dengan model asli (panduan bagian E). Asisten kedua Beriah (peneliti, Brave Search, folder riset/) pencarian terverifikasi dari HP dengan Brave asli (panduan bagian H). Belum teruji: pemasangan PWA di HP lewat Tailscale (T4); langkahnya ada di `docs/panduan-mencoba.md`. Berikutnya: lanjutkan Tahap 1 sesuai `docs/arsitektur/rencana-tahap-1.md` (T0 kerangka, T1 aliran peristiwa, T2 autentikasi perangkat, T3 persona dan agen minimal, T4 PWA minimal). Prasyarat: pasang Tailscale, siapkan kunci OpenRouter dan pilih modelnya, tulis draf kepribadian Atziluth.
