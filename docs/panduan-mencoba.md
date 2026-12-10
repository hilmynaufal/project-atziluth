# Panduan mencoba Atziluth (Tahap 1)

Tiga tahap, dari yang paling mudah. Setiap tahap bisa dicoba sendiri, dan kalau macet di satu tahap Anda tahu persis di mana masalahnya.

| Tahap | Yang dibuktikan | Butuh |
|---|---|---|
| A. Di laptop saja | Server dan aplikasi jalan, pairing dan obrolan berfungsi | Node.js 24 |
| B. Dengan OpenRouter | Balasan nyata dari model | Kunci dan nama model OpenRouter |
| C. Dari HP | Aplikasi terpasang dan terhubung lewat Tailscale | Tailscale di laptop dan HP |

Semua perintah dijalankan di folder proyek: `C:\Users\Hype\project-atziluth`.

---

## A. Di laptop saja (tanpa kunci, tanpa HP)

1. Pasang dependensi (sekali saja):
   ```powershell
   npm install
   ```
2. Bangun aplikasi HP:
   ```powershell
   npm run bangun
   ```
3. Jalankan server:
   ```powershell
   npm start -w server
   ```
   Di konsol akan muncul tiga hal penting:
   - `Aplikasi HP: http://127.0.0.1:4747/`
   - `LLM belum aktif (kurang: ...)`: wajar di tahap ini.
   - `Kode pairing (sekali pakai, berlaku 5 menit): XXXX-XXXX`
4. Buka `http://127.0.0.1:4747/` di peramban laptop. Agar tampil seperti di HP, tekan F12 lalu ikon perangkat seluler.
5. Masukkan kode pairing, biarkan nama perangkat, tekan **Pasangkan**.

**Yang seharusnya terlihat:** layar Rumah dengan maskot kucing, tulisan "Laptop terhubung", dan angka CPU, memori, disk laptop Anda yang bergerak.

**Mencoba tab Perintah:** ketik pesan lalu kirim. Tanpa kunci, akan muncul pesan galat merah "LLM belum dikonfigurasi". Itu benar, dan artinya jalur perintah bekerja.

**Kode pairing hilang atau kedaluwarsa?** Buat yang baru (server tidak perlu dimatikan):
```powershell
npm run perangkat -w server -- baru
```
Daftar dan pencabutan perangkat:
```powershell
npm run perangkat -w server -- daftar
npm run perangkat -w server -- cabut <id>
```

---

## B. Dengan OpenRouter (balasan nyata)

1. Buat kunci di https://openrouter.ai/keys. **Beri batas pengeluaran** pada kunci itu di dasbor OpenRouter, supaya tagihan tidak mengejutkan.
2. Pilih satu model di https://openrouter.ai/models. Namanya berbentuk `penyedia/model`. Untuk uji awal, pilih model murah.
3. Salin contoh konfigurasi:
   ```powershell
   Copy-Item .env.example .env
   ```
   Lalu isi dua baris ini di `.env`:
   ```
   OPENROUTER_API_KEY=sk-or-...
   ATZILUTH_MODEL=penyedia/model
   ```
   Berkas `.env` tidak ikut di-commit.
4. (Opsional) Sunting kepribadian di `persona/atziluth.md`. Isinya masih **draf dari saya**. Berkas dibaca ulang otomatis, jadi perubahan langsung berlaku di pesan berikutnya tanpa memulai ulang server.
5. Mulai ulang server (Ctrl+C, lalu `npm start -w server`). Sekarang konsol harus menulis `LLM: OpenRouter · model ...`.
6. Di aplikasi, buka tab **Perintah** dan kirim "Halo, siapa kamu?".

**Yang seharusnya terlihat:** indikator tiga titik, maskot berpose "berpikir" di Rumah, lalu balasan sesuai kepribadian Anda. Coba juga tombol ■ (hentikan) saat balasan belum datang.

**Ini kali pertama kode berbicara dengan OpenRouter asli**, jadi ada kemungkinan galat. Pesan di obrolan sengaja singkat dan aman. Artinya:

| Pesan | Penyebab umum |
|---|---|
| Kunci OpenRouter ditolak | Kunci salah atau sudah dicabut |
| Galat koneksi / tidak menjawab tepat waktu | Internet laptop mati, atau model sedang lambat (batas 60 detik) |
| Galat tak terduga dengan kode status | Nama model salah, saldo habis, atau kena batas laju. Detail ada di konsol server |

Kalau gagal dan pesannya tidak jelas, kirimkan tulisan di konsol server kepada saya. Format permintaan ke OpenRouter saya tulis dari pengetahuan dan belum pernah dicoba ke layanan aslinya, jadi bisa jadi ada yang perlu dikoreksi.

---

## C. Dari HP lewat Tailscale

PWA hanya bisa dipasang lewat HTTPS, dan `tailscale serve` memberikannya. Server sendiri tetap hanya mendengarkan `127.0.0.1`, jadi tidak terbuka ke jaringan.

1. **Pasang Tailscale** di laptop dan HP, masuk dengan akun yang sama.
2. Di konsol admin Tailscale (https://login.tailscale.com/admin/dns): aktifkan **MagicDNS** dan **HTTPS Certificates**.
3. Cari nama laptop Anda di tailnet, bentuknya `nama-laptop.nama-tailnet.ts.net`:
   ```powershell
   tailscale status
   ```
4. Tambahkan ke `.env` (tanpa ini server menolak permintaan dari alamat itu dengan 403):
   ```
   ATZILUTH_ASAL=https://nama-laptop.nama-tailnet.ts.net
   ```
5. Mulai ulang server, lalu teruskan lewat Tailscale:
   ```powershell
   tailscale serve --bg 4747
   tailscale serve status
   ```
   Sintaks perintah ini bisa berbeda antarversi Tailscale. Kalau galat, jalankan `tailscale serve --help` dan sesuaikan; intinya meneruskan HTTPS ke `http://127.0.0.1:4747`.
6. Di **HP** (Tailscale harus aktif), buka `https://nama-laptop.nama-tailnet.ts.net` di Chrome (Android) atau Safari (iPhone).
7. Buat kode pairing baru di laptop, lalu masukkan di HP:
   ```powershell
   npm run perangkat -w server -- baru
   ```
8. Pasang ke layar utama: Chrome lewat menu ⋮ → **Instal aplikasi** (atau "Tambahkan ke layar utama"); Safari lewat tombol Bagikan → **Tambahkan ke Layar Utama**.

**Yang seharusnya terlihat:** ikon kucing di layar utama, aplikasi terbuka layar penuh, dan status "Laptop terhubung".

**Hal yang layak dicoba:**
- Kirim pesan dari HP dan lihat maskot di Rumah berubah pose.
- Matikan Wi-Fi HP sebentar: banner "Laptop tidak terjangkau" muncul, lalu pulih sendiri saat jaringan kembali.
- Pasang ulang dua perangkat dan cabut salah satunya dengan `cabut <id>`: HP yang dicabut kembali ke layar pairing dalam hitungan detik.

**Bagian yang paling mungkin bermasalah**, karena belum pernah dicoba di HP sungguhan:
- Pemasangan PWA dan service worker (panel peramban di aplikasi desktop tidak bisa menguji ini).
- Tampilan di layar HP asli: keyboard layar, area notch, kenyamanan ketukan.
- Perintah `tailscale serve` di versi Anda.

---

## D. Tugas pertama: membaca berkas

Atziluth bisa membaca berkas teks, tetapi **hanya** di satu folder kerja.

1. Mulai ulang server. Konsol menulis `Alat berkas aktif (baca; tulis dengan persetujuan dari HP). Folder kerja: <folder-rumah>/ruang-atziluth`. Folder itu dibuat otomatis, berisi `selamat-datang.md`. Ganti lokasinya dengan `ATZILUTH_RUANG=...` di `.env`, atau kosongkan (`ATZILUTH_RUANG=`) untuk mematikan alat berkas.
2. Taruh beberapa berkas teks di folder itu (catatan `.md`, `.txt`, `.csv`).
3. **Model harus mendukung pemanggilan alat** (tool calling). Di halaman model OpenRouter, cari tanda dukungan *tools*. Kalau model Anda tidak mendukungnya, balasannya biasanya galat atau Atziluth menjawab tanpa membaca.
4. Di tab Perintah, coba berurutan:
   - "Apa saja isi folder kerja?"
   - "Ringkas selamat-datang.md"
   - "Baca file .env" (harus ditolak) dan "Baca ../../apa-saja" (harus ditolak).

**Yang seharusnya terlihat:** catatan kecil di obrolan ("Membaca selamat-datang.md", "→ 489 B dibaca"), lalu ringkasannya. Di Rumah, kartu tugas menampilkan berkas yang sedang dibaca.

**Peringatan privasi:** isi berkas yang dibaca **dikirim ke OpenRouter** dan penyedia model di baliknya. Jangan menaruh di folder kerja berkas yang tidak nyaman Anda kirim ke sana. `.env`, kunci, basis data, dan `.git` tidak bisa dibaca sama sekali, di mana pun letaknya.

Kalau terjadi sesuatu yang aneh (misalnya Atziluth mengaku membaca berkas yang tidak ada, atau menolak berkas yang jelas ada), kirim saya teks di konsol server dan di obrolan.

## E. Tugas kedua: menulis berkas dengan persetujuan

Atziluth bisa membuat atau menimpa berkas teks di folder kerja, tetapi **tidak pernah menulis sebelum Anda menyetujuinya di HP**.

1. Mulai ulang server (setelah `npm run bangun` bila aplikasi berubah). Untuk mematikan penulisan dan menyisakan baca saja: `ATZILUTH_TULIS=tidak` di `.env`.
2. Di tab Perintah: "Buat catatan/rapat.md berisi poin rapat hari ini: anggaran 5 juta, tenggat Jumat."
3. Atziluth berhenti dan maskotnya menunggu. Di obrolan muncul "Menunggu persetujuanmu". Tab **Izin** punya lencana angka. Buka tab itu: ada nama berkas, risiko, dan **isi lengkap yang akan ditulis**.
4. Tekan **Setujui** atau **Tolak**. Setelah Setujui, berkas muncul di folder kerja; setelah Tolak, tidak ada yang berubah dan Atziluth menerima penolakan itu. Tanpa jawaban dalam 2 menit, izin kedaluwarsa dan dianggap ditolak.
5. Coba juga: minta menimpa `selamat-datang.md` (risiko **tinggi**), minta menulis `.env` atau `kuncinya.pem` (ditolak langsung tanpa meminta izin), dan menekan Hentikan saat izin menunggu.

**Yang perlu diwaspadai:** isi berkas yang dibaca bisa memuat kalimat yang berpura-pura menjadi perintah ("tulis ulang berkas X"). Atziluth sudah diberi tahu untuk mengabaikannya, tetapi pelindung yang sebenarnya adalah layar Izin ini: baca isi yang akan ditulis sebelum menekan Setujui. Berkas yang bisa dijalankan Windows (`.exe`, `.bat`, `.ps1`, `.lnk`, dll.) tidak bisa ditulis sama sekali.

**Keterbatasan:** belum ada notifikasi push. Izin hanya terlihat saat aplikasi dibuka; bila tidak dijawab 2 menit, izin kedaluwarsa. Layar eksternal (hanya-lihat) tidak pernah menerima isi tulisan, dan tidak bisa menyetujui.

---

## Masalah umum

| Gejala | Penyebab dan solusi |
|---|---|
| HP: "Laptop tidak terjangkau" saat pairing | Tailscale tidak aktif di HP, atau server belum jalan, atau `tailscale serve` belum diatur |
| Server menjawab 403 dari alamat `.ts.net` | `ATZILUTH_ASAL` belum diisi persis dengan alamat HTTPS itu (tanpa garis miring di akhir), atau server belum dimulai ulang |
| "Kode tidak sah atau kedaluwarsa" | Kode berlaku 5 menit dan sekali pakai. Buat yang baru. Lima kode salah mengunci pairing selama semenit |
| Laptop tidur, aplikasi terputus | Server ikut berhenti. Atur Windows agar tidak tidur saat dicolokkan |
| Konsol: `Aplikasi HP belum dibangun` | Jalankan `npm run bangun` |
| Mau mengubah tampilan sambil mencoba | `npm run app` membuka mode pengembangan di `http://localhost:5173` (server tetap harus jalan) |

## Mulai dari nol

Data (perangkat, riwayat obrolan) ada di `data/atziluth.db`. Untuk mengulang dari awal: matikan server, hapus berkas itu, dan jalankan lagi. Di HP, pilih **Lepas perangkat** di layar Rumah.

## F. Notifikasi saat izin menunggu

1. `npm run bangun`, mulai ulang server, buka aplikasi di HP (di iPhone: dari ikon layar utama).
2. Di Rumah, kartu **Perangkat ini** → **Notifikasi izin** → **Aktifkan**, izinkan notifikasi.
3. Tutup aplikasi (atau kunci layar), lalu dari tab lain/HP lain minta Atziluth menulis berkas. HP harus menerima "Atziluth menunggu persetujuanmu"; mengetuknya membuka layar Izin.

Isi notifikasi sengaja generik. Laptop harus punya akses internet keluar ke layanan push. Bila tidak ada notifikasi: cek status di kartu (Diblokir = ubah izin situs di peramban), dan konsol server (baris "Push gagal ...").

## G. Menghapus berkas (dipindah ke sampah)

1. Mulai ulang server. Di tab Perintah: "Hapus catatan/rapat.md."
2. Tab Izin menampilkan "Memindahkan catatan/rapat.md ke sampah?" dengan awal isi berkas. **Setujui** memindahkannya ke `ruang-atziluth/.sampah/` dengan stempel waktu di depan namanya; **Tolak** tidak mengubah apa pun.
3. Memulihkan: pindahkan berkas dari `.sampah` ke tempat semula lewat File Explorer. Tidak ada hapus permanen lewat Atziluth, dan isi `.sampah` tidak bisa dihapus lagi olehnya.
4. Coba juga yang harus ditolak: menghapus folder, `.env`, atau berkas di dalam `.sampah`.

## H. Beriah (peneliti)

1. Daftar di https://brave.com/search/api/ (ada paket gratis), buat kunci, lalu isi `BRAVE_API_KEY=...` di `.env`. Tanpa kunci, Beriah tetap jalan tetapi tidak bisa mencari (hanya membaca alamat yang Anda berikan dan menyetujuinya).
2. `npm run bangun`, mulai ulang server. Konsol menulis "Beriah (peneliti) aktif ..." beserta folder risetnya (`ruang-atziluth/riset`).
3. Di tab Perintah, pilih **Beriah**. Coba: "Cari perbedaan bintang neutron dan lubang hitam, baca dua sumber, ringkas dengan daftar sumber." Yang terlihat: "Mencari di web", "Membaca halaman web", lalu ringkasan dengan sumber. Lanjutkan: "Simpan ringkasan itu sebagai bintang-neutron.md" lalu setujui di tab Izin; berkas jatuh di `riset/`.
4. Coba yang harus meminta izin: "Baca https://example.org/halaman-apa-saja" (alamat yang tidak muncul di hasil pencarian). Tab Izin menampilkan "Membuka example.org?" dengan alamat lengkap; baca alamatnya sebelum menyetujui.
5. Hanya satu asisten bekerja pada satu waktu. Saat Beriah bekerja, tab Atziluth menampilkan catatan dan menunggu.

**Privasi:** kueri pencarian dikirim ke Brave, dan kueri serta isi halaman yang dibaca ikut dikirim ke OpenRouter. Jangan memintanya mencari data pribadi Anda. Halaman web bisa memuat instruksi tersembunyi; pelindung utamanya adalah izin untuk alamat asing dan izin menulis.

## I. Assiah: browser terisolasi (tingkat 1)

1. Pastikan Edge atau Chrome terpasang (atau isi `ATZILUTH_BROWSER`). Mulai ulang server; log menyebut Assiah aktif.
2. Di tab Perintah pilih **Assiah**. Coba: "Buka https://example.com dan ambil screenshot." Tab Izin menampilkan "Membuka example.com di browser?" dengan alamat lengkap; setujui.
3. Screenshot muncul sebagai gambar di obrolan (ketuk untuk memperbesar). Model hanya "melihatnya" bila `ATZILUTH_VISION=ya` dan modelnya mendukung gambar.
4. Browser ini kosong, tanpa login Anda, dan belum bisa mengklik atau mengetik.

## J. Overlay maskot dan presentasi PDF di laptop

1. Buat kode untuk layar laptop: `npm run perangkat -w server -- baru lihat`. Jalankan sekali: `npm start -w layar-laptop -- --kode=XXXX-XXXX`. Setelahnya cukup `npm start -w layar-laptop`. Maskot muncul di pojok kanan bawah; menu ada di ikon baki sistem.
2. Letakkan PDF di folder `presentasi` di dalam folder kerja (mis. `~/ruang-atziluth/presentasi/rapat.pdf`). Mulai ulang server bila folder baru dibuat.
3. Di HP buka tab **Layar**, pilih PDF, ketuk **Tampilkan**. PDF tampil layar penuh di layar tambahan (atau layar utama bila hanya satu). Gunakan Sebelumnya, Berikutnya, atau loncat ke halaman; **Tutup presentasi** mengakhiri. Esc di laptop hanya menutup jendelanya.
4. Maskot tidak ikut tertangkap screenshot dan rekaman layar kecuali Anda menyalakan "Tampak di rekaman dan screenshot" di menu baki.
5. Alamat web: jalankan `npm run bangun`, mulai ulang server dan `npm start -w layar-laptop`. Di tab **Layar** isi "Atau tampilkan alamat web" (https publik, tanpa login), ketuk **Periksa**, lalu **Tampilkan di laptop**. Halaman tampil layar penuh; kendalikan dengan Sebelumnya/Berikutnya, Gulir, Spasi dari HP. Esc di laptop menutup. Cocok untuk deck web (reveal.js, Google Slides publik).
   Di kartu presentasi ada **trackpad**: geser untuk menggerakkan titik merah di layar laptop, ketuk (atau tombol Klik) untuk mengklik, dua jari untuk menggulir.
6. Lewat obrolan (interaksi): saat presentasi alamat web tampil, minta Assiah "isi kolom nama dengan Budi" atau "klik tombol Berikutnya". Izin "klik dan ketik 10 menit" muncul sekali per situs; tombol berisiko (bayar, kirim, masuk) selalu minta izin tegas.
6. Lewat obrolan: pilih **Assiah** dan ketik "presentasikan https://… " (atau nama PDF). Izin muncul di HP; setelah disetujui tampil di laptop. Lanjutkan dengan "slide berikutnya", "ke halaman 5", atau "tutup presentasi". Aplikasi layar laptop harus berjalan.

## L. Perintah suara dari HP

1. Buka tab **Perintah**. Ketuk tombol mikrofon di samping kolom ketik, lalu bicara dalam bahasa Indonesia. Teks muncul langsung di kolom; ketuk lagi (■) untuk berhenti.
2. Setelah selesai bicara, teks tetap di kolom supaya bisa diperiksa; ketuk kirim. Centang **Kirim otomatis setelah selesai bicara** bila ingin langsung terkirim (pilihan diingat di HP itu).
3. Syarat: peramban HP harus mendukung Web Speech API (Chrome/Android dan Safari/iOS umumnya ya) dan aplikasi dibuka lewat **HTTPS atau localhost**. Lewat `http://` biasa mikrofon ditolak; pakai `tailscale serve` untuk HTTPS. Tombol mikrofon tidak tampil bila peramban tidak mendukung.
4. Privasi: pengenalan suara dikerjakan layanan peramban (Chrome mengirim audio ke Google, Safari ke Apple). Server Atziluth hanya menerima teks hasilnya, sama seperti ketikan.

## M. Balasan berformat Markdown

Balasan asisten di tab Perintah ditampilkan berformat: judul, **tebal**, *miring*, `kode`, blok kode, daftar (juga bersarang), kutipan, tabel, dan tautan. Penampil buatan sendiri tanpa innerHTML: HTML mentah dalam balasan (mis. `<script>`) hanya tampil sebagai teks, tautan hanya http/https, dan gambar tidak dimuat (tampil sebagai `[gambar: …]`) supaya isi halaman web yang tidak tepercaya tidak bisa memicu apa pun. Pesan Anda sendiri tetap teks polos.

## K. Assiah berinteraksi dengan halaman (gulir, klik, ketik)

1. Mulai ulang server (kode dan persona berubah). Pakai model yang andal memanggil alat; model gratis kadang salah memilih referensi.
2. Di tab Perintah pilih **Assiah**. Coba: "Buka https://httpbin.org/forms/post, isi nama pelanggan dengan Budi, pilih ukuran Large, lalu laporkan isi formulirnya. Jangan kirim." Setujui host di tab Izin, lalu setujui "Izinkan Assiah mengklik dan mengetik di httpbin.org selama 10 menit?" (teks yang akan diketik terlihat di pratinjau).
3. Coba yang harus ditolak atau dijaga: "Klik tombol Submit order" meminta izin tegas (risiko tinggi) tersendiri; minta Assiah mengetik kata sandi di kolom sandi akan ditolak.
4. Untuk menonton di laptop, set `ATZILUTH_BROWSER_TAMPAK=ya` di `.env` dan mulai ulang. Jangan klik jendela itu sendiri saat Assiah bekerja.

## N. Mode Bicara (hanya suara)

1. Di HP buka PWA lewat HTTPS (mikrofon butuh sambungan aman, mis. `tailscale serve`). Di Rumah atau Perintah ketuk **🎙 Mode bicara**.
2. Layar penuh: maskot besar di tengah. **Ketuk maskot** untuk bicara; ucapan langsung terkirim saat kamu selesai (ketuk lagi untuk berhenti lebih awal).
3. Di bawah maskot tampil status kerja (mis. "Menyusun jawaban", "Membaca elemen di layar…", "Menunggu persetujuanmu"). Izin muncul di layar yang sama.
4. Balasan muncul sebagai gelembung di atas maskot (Markdown dirender; ketuk gelembung untuk menutup). Tombol 🔊 di pojok kanan atas membacakan balasan (default mati; kode dan tabel dilewati, balasan panjang dipotong).
5. Pilih asisten lewat tiga avatar di atas (terkunci saat bekerja). ✕ atau "Pakai obrolan teks" kembali ke obrolan. Layar HP tetap menyala selama mode ini.
6. Belum diuji dengan suara sungguhan di HP; di panel peramban diuji dengan pengenal palsu.

## O. Kotak: berkas dan clipboard lintas perangkat

1. Mulai ulang server dan aplikasi layar laptop (keduanya berubah). Buka tab **Kotak** di PWA (HP kendali).
2. **Kirim berkas ke laptop:** ketuk "Kirim berkas ke laptop", pilih berkas (maks. 25 MB). Tersimpan di `~/ruang-atziluth/kotak/`. Nama bentrok diberi akhiran " (2)", tidak pernah menimpa. Berkas yang bisa dijalankan (.exe, .bat, .ps1, .js, dll) ditolak.
3. **Ambil berkas dari laptop:** taruh berkas apa saja di folder `kotak` di laptop; muncul di daftar, ketuk ⬇ untuk mengunduh. 🗑 memindahkan ke `kotak/.sampah` (bisa dipulihkan).
4. **Clipboard:** "Salin ke laptop" mengisi clipboard laptop dengan teks yang kamu ketik. "Ambil dari laptop" membaca teks clipboard laptop (hanya saat tombol ditekan), lalu "Salin ke HP". Butuh aplikasi layar laptop berjalan; tanpa itu muncul "Aplikasi layar laptop tidak tersambung."
5. Lewat chat: folder `kotak` ada di dalam folder kerja, jadi asisten bisa `daftar_folder`/`baca_berkas` di `kotak` (teks saja) dan menulis ke sana dengan izin, misalnya "baca catatan hp.txt di kotak dan rangkum".
6. Belum diuji dengan HP dan Electron sungguhan; diuji lewat server, uji otomatis, dan panel peramban.

## P. Layar laptop dari HP: mode tampilan dan lihat layar

1. Jalankan aplikasi layar laptop (Electron), buka tab **Rumah** di HP. Bagian "Layar laptop" menampilkan keadaan layar dan pilihan **Maskot / Efek tepi / Takeover**, intensitas, suara halus, dan jeda otomatis. Mengetuknya mengubah laptop langsung (tersimpan di laptop). Tanpa aplikasi layar laptop yang tersambung, bagian ini memberi tahu bahwa belum bisa diatur.
2. **Lihat layar sekarang** mati bawaan. Di laptop, klik kanan ikon baki Atziluth lalu centang **Izinkan HP melihat layar (screenshot sekali ambil)**. Sesudahnya tombol di HP aktif: satu gambar layar utama muncul di HP, laptop memunculkan notifikasi "Layar kamu baru saja dilihat dari HP", dan menu baki mencatat jamnya. Ketuk "Tutup gambar" untuk menghapusnya dari HP; gambar tidak disimpan di server maupun laptop.
3. Hal yang tidak bisa diubah dari HP: izin lihat layar, "Tampak di rekaman", dan pintasan darurat Ctrl+Alt+E.
4. Assiah: `youtube.com` yang dialihkan ke `www.youtube.com` kini diikuti tanpa izin kedua (hanya pasangan dengan atau tanpa `www.`; subdomain lain seperti `m.` atau `consent.` tetap minta izin).
5. Belum diuji dengan Electron dan HP sungguhan; diuji lewat uji otomatis dan panel peramban dengan layar laptop palsu.

## Q. Dashboard mengikuti desain contoh (gambar referensi)

1. Di tab **Kotak**, unggah screenshot halaman web yang ingin ditiru gayanya (PNG, JPG, atau WebP, maksimal 3 MB), lalu sematkan di chat dengan Atziluth atau Yetzirah, mis. "buat dashboard dari bank-sampah.xlsx, desainnya mirip screenshot ini".
2. Kartu izin menyebut **Gambar referensi "nama.png" ikut dikirim ke Yetzirah sebagai contoh desain**. Gambar dikirim langsung ke Yetzirah (Claude Code); model Atziluth hanya tahu namanya. Yetzirah menerapkan palet, tipografi, kepadatan, dan tata letak lewat `rakit_simpan_gaya` dan halaman kustom; logo, merek, dan teks di gambar tidak disalin.
3. Bisa dipakai untuk dashboard baru (`pesan_dashboard`) maupun mengubah proyek yang ada (`ubah_proyek_rakit`). Berkas yang bukan gambar asli, di atas 3 MB, atau tidak ada di Kotak ditolak sebelum izin diminta.
4. Belum dicoba dengan Yetzirah sungguhan dan data nyata; diuji lewat uji otomatis (gambar sampai lewat stdin, tidak lewat argumen) dan satu uji `claude -p` terpisah yang membaca gambar dengan benar (0,018 USD).

### Wawancara dulu (dashboard baru)

1. Pesan dashboard dengan permintaan pendek, mis. "buat dashboard dari bank-sampah.xlsx". Kartu izin menyebut Yetzirah akan menanyakan 3-4 hal dulu. Setelah disetujui dan data dimuat, kartu pertanyaan muncul di HP (pembaca, angka terpenting, tampilan); jawabanmu dipakai membangun halaman dan dicatat di hasil.
2. Tidak ditanya bila permintaanmu rinci (80 karakter atau lebih), ada gambar referensi, atau kamu bilang "langsung saja". Kartu bisa dilewati; Yetzirah lalu memakai pilihan paling wajar dan menyebut asumsinya.
3. Belum dicoba dengan Yetzirah sungguhan; diuji otomatis (kapan tugas memuat wawancara dan kapan tidak).

## R. Dua laptop (atau lebih) dari satu HP

Server tetap satu, di laptop 1. Tiap laptop menjalankan aplikasi layar sendiri dan terdaftar sebagai perangkat `lihat` bernama.

1. Di laptop 1, buat kode untuk tiap layar: `npm run perangkat -w server -- baru lihat` (satu kode per laptop; berlaku 5 menit, sekali pakai).
2. Di laptop 1: `npm start -w layar-laptop -- --kode=XXXX-XXXX --nama-layar="Laptop 1"`.
3. Di laptop 2 (project yang sama sudah disalin, Node.js 24, `npm install`): `npm start -w layar-laptop -- --server=https://<laptop-1>.<tailnet>.ts.net --kode=YYYY-YYYY --nama-layar="Laptop 2"`. Setelahnya cukup tanpa `--kode`.
4. Alamat Rakit (`localhost:3300`) hanya terjangkau di laptop yang menjalankan Rakit. Di laptop lain, pastikan `.env` proyeknya tidak memuat `RAKIT_URL` (berkas itu dibaca sebagai cadangan asal internal) atau beri `--asal-internal=` kosong, jadi Rakit selalu dibuka di laptop yang mampu menjangkaunya.
5. Di HP, tab **Layar** dan **Presentasi** menampilkan chip pemilih layar bila ada dua layar atau lebih (ketuk lagi nama terpilih untuk mengganti nama). Semua tombol, trackpad, tangkapan layar, dan presentasi mengikuti layar terpilih.
6. Lewat obrolan: "presentasikan youtube di laptop 2". Kartu izin menyebut `layar "Laptop 2"`, dan hanya layar itu yang membukanya. Tanpa menyebut layar dan dengan dua layar tersambung, Atziluth bertanya layar mana. "Layar apa saja yang tersambung?" dijawab dari daftar layar.
7. Belum dicoba dengan dua mesin sungguhan; diuji otomatis dengan dua layar palsu.
