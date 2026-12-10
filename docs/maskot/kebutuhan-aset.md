# Kebutuhan aset maskot (versi gambar)

Daftar gambar yang perlu dibuat (misalnya di Gemini) supaya maskot cewek rambut biru bisa menggantikan maskot kucing piksel di aplikasi.

Acuan karakter: `rujukan/biru-3-acuan.webp` (seluruh badan, latar putih). Konsep vektor (SVG) sebagai cadangan ada di `karakter-biru.html`.

## Di mana maskot tampil

| Tempat | Ukuran tampil | Yang cocok |
|---|---|---|
| Pil status di tepi atas layar laptop, avatar kecil di HP | 24–34 px | Kepala saja |
| Kepala panel kerja di laptop | 44 px | Kepala saja |
| Overlay maskot di laptop, panggung di HP | 128 px | Chibi seluruh badan |
| Mode Bicara di HP | 160 px | Chibi seluruh badan |

Di ukuran ini, gambar seluruh badan berproporsi normal (seperti acuan) membuat wajahnya hanya beberapa piksel. Karena itu aset utama adalah **chibi** (sekitar 2 kepala tinggi), ditambah **kepala saja** untuk ukuran kecil.

## Animasi yang dipakai sekarang

Tiap pose punya dua bingkai yang bergantian (gerak kecil), ditambah sesekali kedip, dan seluruh maskot naik-turun pelan lewat CSS. Simbol di atas kepala (titik tiga, tanda tanya, tanda seru, centang, tetes keringat, kilau) **digambar oleh kode**, jadi jangan dimasukkan ke gambar.

## Prioritas 1: chibi, tujuh pose (wajib)

| Pose | Kapan muncul | Yang dilakukan | Ekspresi |
|---|---|---|---|
| `diam` | Siaga, siap diajak bicara | Berdiri santai, tangan bertaut di depan (seperti acuan) | Senyum tipis |
| `berpikir` | Agen sedang menalar, pesan sedang dikirim | Telunjuk di dagu, kepala sedikit miring | Mata melirik ke atas |
| `membaca` | Agen membaca berkas atau halaman web | Memegang buku terbuka di depan dada | Mata ke bawah, tenang |
| `mengetik` | Agen menulis atau menjalankan alat | Memegang laptop kecil, jari di papan ketik | Fokus, mata setengah turun |
| `menunggu` | Menunggu izin dari HP, sedang mendengarkan | Tangan menggenggam di depan dada | Mata terbuka lebar, menanti |
| `galat` | Ada kendala | Kedua tangan memegang kepala, panik kecil | Mata `>_<`, mulut bergelombang |
| `selesai` | Tugas selesai | Satu tangan tanda V atau mengepal ke atas | Mata `^^`, mulut terbuka senang |

Untuk tiap pose:

- **Bingkai A**: pose utama.
- **Bingkai B**: sama persis dengan A, hanya satu bagian kecil bergerak (tangan naik sedikit, halaman buku terbalik, jari mengetik bergeser, rambut bergoyang). Kalau sulit didapat konsisten, lewati dulu: geraknya bisa digantikan animasi CSS.
- **Kedip**: sama persis dengan A, hanya matanya tertutup. Dibutuhkan untuk `diam`, `berpikir`, `membaca`, `mengetik`, `menunggu`. (`galat` dan `selesai` matanya sudah tertutup atau berbentuk simbol.)

Jumlah: minimal **12 gambar** (7 bingkai A + 5 kedip), lengkap **19 gambar** (ditambah 7 bingkai B).

## Prioritas 2: kepala saja, untuk ukuran kecil

Kepala dan bahu, menghadap depan, enam ekspresi: netral, berpikir, fokus, menanti, panik (`>_<`), senang (`^^`), ditambah satu versi netral dengan mata tertutup (kedip). Jumlah: **7 gambar**.

Sebelum membuat ini, coba dulu potong kepala dari gambar chibi. Kalau di 24–32 px masih terbaca, set ini tidak perlu dibuat terpisah. Kalau terlalu ramai, gambar kepala tersendiri dengan garis lebih tebal dan detail lebih sedikit akan lebih jelas.

## Prioritas 3: opsional, nanti

- **Mulut bicara** untuk Mode Bicara (gerak bibir saat membacakan jawaban): bingkai A pose `diam` dengan tiga bentuk mulut, yaitu tertutup, setengah terbuka, dan terbuka.
- **Pose tambahan**: `mendengar` (tangan di dekat telinga) untuk saat mikrofon aktif, dan `melambai` untuk sapaan pertama. Sekarang keduanya memakai pose `menunggu` dan `diam`.
- **Ikon aplikasi (PWA)**: kepala di atas latar warna polos, persegi, dengan ruang aman di tepi (untuk ikon *maskable*).
- **Ilustrasi besar** seperti acuan, untuk layar sambutan atau narasi layar penuh di laptop.
- **Tiga tokoh lain** (Beriah, Yetzirah, Assiah), kalau tiap asisten akan punya karakter sendiri. Ini mengalikan semua jumlah di atas.

## Spesifikasi teknis

- **Kanvas sama untuk semua gambar**: persegi, 1024×1024 px.
- **Posisi dan skala sama**: karakter di tengah, puncak kepala di sekitar 8% dari atas, telapak kaki di garis yang sama sekitar 95% dari atas. Tanpa ini, maskot akan "melompat" saat pose berganti.
- **Latar polos satu warna**: putih bersih atau hijau `#00FF00`. Generator gambar umumnya tidak menghasilkan transparansi asli; latar dihapus nanti dengan skrip. Hindari bayangan di lantai, efek cahaya, teks, dan tanda air.
- **Tanpa simbol** (tanda tanya, tanda seru, centang, keringat); kode yang menambahkannya.
- **Format**: PNG (atau WebP kualitas tinggi).
- **Penamaan**: `chibi-<pose>-a.png`, `chibi-<pose>-b.png`, `chibi-<pose>-kedip.png`, `kepala-<ekspresi>.png`. Simpan di `docs/maskot/aset/`.

## Tips konsistensi di Gemini

1. Selalu lampirkan `biru-3-acuan.webp` di setiap permintaan, dan sebutkan ciri-cirinya (lihat prompt di bawah).
2. Buat bingkai A dulu untuk satu pose. Bingkai B dan kedip dibuat dengan **mengedit** bingkai A ("ubah hanya ..., jangan ubah apa pun selain itu"), bukan dengan membuat gambar baru, supaya selain bagian yang bergerak semuanya identik.
3. Setelah pose pertama jadi dan disukai, lampirkan juga gambar itu sebagai acuan gaya chibi untuk pose berikutnya.

### Contoh prompt bingkai A

> Using the attached character as reference (same face; light-blue long wavy hair with braids along both sides of the head and black striped ribbons; amber eyes; white frilled high-collar blouse with a black bow and pearl brooch; black high-waist skirt with gold buttons and plaid-lined suspenders; black frilly ankle socks; black loafers), draw her as a **chibi** (about 2 heads tall), full body, front view, centered on a square 1024×1024 canvas. Top of the head at about 8% from the top, feet at about 95%. Plain pure white background, no floor shadow, no text, no symbols. Clean anime line art with soft cel shading.
> Pose: **[pose, misalnya: index finger on her chin, head slightly tilted]**. Expression: **[ekspresi, misalnya: eyes glancing upward, small closed smile]**.

### Contoh prompt kedip (edit dari bingkai A)

> Edit this image: gently close her eyes (relaxed closed eyes, same eyelashes). Change nothing else: same pose, same position, same size, same colors, same background.

### Contoh prompt bingkai B (edit dari bingkai A)

> Edit this image: [misalnya: raise her right hand slightly higher]. Change nothing else: same pose otherwise, same position, same size, same colors, same background.
