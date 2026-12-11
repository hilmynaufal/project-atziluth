# Prompt pose maskot piksel (untuk Gemini)

Cara pakai: lampirkan **gambar idle** (pose `diam`) sebagai acuan di setiap permintaan, lalu tempel satu prompt di bawah. Kalau hasilnya wajah atau rambutnya berubah, ulangi dengan "regenerate"; jangan diedit lagi dari hasil yang sudah melenceng.

Pemeriksaan sebelum dipakai: (1) ukuran gambar sama dengan idle (3:4), (2) kepala dan kaki di tinggi yang sama, (3) latar hitam polos, (4) tidak ada simbol atau teks, (5) wajah dan warna sama dengan idle.

## Berpikir (sudah ada, ini versi tanpa tanda tanya)

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no question marks, no exclamation marks, no sweat drops, no sparkles.
Pose: thinking. Index finger resting on her chin, the other arm folded across her waist supporting that elbow, head tilted very slightly. Eyes glancing up and to the side, small closed smile.
```

## Mengetik

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no question marks, no exclamation marks, no sweat drops, no sparkles, no glow.
Pose: typing. She holds a small open laptop in front of her chest with one forearm underneath it; the back of the laptop lid faces the viewer (plain dark grey lid, no logo), and the fingers of her other hand are on the keyboard. Eyes half-lowered looking down at the screen, calm focused expression, mouth neutral or a very small smile.
```

## Menunggu

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no question marks, no exclamation marks, no sweat drops, no sparkles.
Pose: waiting attentively. Both hands clasped together in front of her chest, shoulders slightly raised, leaning forward a tiny bit. Eyes wide open and looking straight at the viewer, eyebrows slightly raised, small hopeful closed smile.
```

## Galat

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no question marks, no exclamation marks, no sweat drops, no sparkles.
Pose: small panic. Both hands pressed against the sides of her head, elbows out, shoulders tense. Eyes drawn as ">  <" shapes (tightly squeezed shut), mouth a small wavy line. Keep the hair, ribbons and outfit exactly as in the reference.
```

## Selesai

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no question marks, no exclamation marks, no sweat drops, no sparkles, no confetti.
Pose: happy, task done. One hand raised next to her face making a V sign, the other hand relaxed at her side. Eyes closed in happy "^ ^" arcs, open smiling mouth, cheeks slightly blushed as in the reference.
```

## Menyusun jawaban (pose baru: `menyusun`)

Dipakai saat asisten menyusun jawaban, keadaan yang paling sering. Dibuat berbeda dari membaca (buku terbuka dengan dua tangan) dan mengetik (laptop): di sini dia menulis di buku catatan kecil.

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Keep her face, head size and eye position exactly as in the reference. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no question marks, no exclamation marks, no ellipsis dots, no sweat drops, no sparkles.
Pose: composing a reply. She holds a small closed-spine notepad (plain cream pages, no writing visible, no cover art) against her left forearm in front of her chest, and writes on it with a pen held in her right hand, the pen tip touching the page. Head tilted very slightly down toward the notepad, eyes open and looking down at the page, calm focused expression with a very small closed smile.
```

Kalau hasilnya mirip pose membaca, tambahkan: "The notepad is small and held with one hand, not an open book held with two hands."

## Opsional

Mendengar (mikrofon aktif):

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no sparkles.
Pose: listening. One hand cupped behind her ear on the viewer's right, head tilted slightly toward that side, the other hand relaxed at her side. Eyes wide open looking at the viewer, small closed smile.
```

Bicara (gerak bibir). Hasilkan tiga gambar dari pose `diam`, hanya mulut yang berbeda:

```
Edit the attached image. Change ONLY her mouth: [pilih satu: slightly open small mouth / wide open mouth showing a little tongue]. Do not change anything else: same pose, same hair, same eyes, same colors, same position and size, same pixel grid, same plain black background.
```

## Gerakan idle overlay (belum dipakai kode)

Pose untuk repertoar idle di overlay laptop (lihat `app/src/idle-chibi.js`). Semuanya harus terbaca santai, bukan kerja, jadi tidak ada laptop, buku, atau pena. Lengan dan benda dijaga di dalam badan supaya wilayah rambut yang bergoyang tidak tertutup: sisi kiri dan kanan rambut dibiarkan bebas.

Minum teh (kode nanti: uap digambar kode, cangkir naik-turun 1 px):

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Keep her face, head size and eye position exactly as in the reference. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no steam, no sparkles, no sweat drops.
Pose: taking a tea break. She holds a small plain cream-colored teacup with a saucer in front of her chest, the saucer in her left hand and the cup handle pinched by her right hand, the cup lifted a little below her chin. Eyes gently closed in relaxed arcs, a very small content smile. Elbows kept close to her body, nothing extends beyond her hair on either side.
```

Peregangan (kode nanti: badan naik 1 px lalu turun, mata menutup):

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Keep her face, head size and eye position exactly as in the reference. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no steam, no sparkles, no sweat drops.
Pose: stretching. Both arms raised straight up above her head with fingers interlaced and palms facing up, elbows straight, body leaning very slightly back. Eyes closed tightly in relaxed arcs, mouth a small relaxed line. Keep her legs and feet exactly as in the reference.
```

Menguap (kode nanti: kedip lambat, kepala turun 1 px di ujung):

```
Using the attached image as the exact reference (same character, same pixel art style, same pixel grid size, same colors, same outfit, same hair), redraw her in a new pose. Keep the framing identical: full-body chibi, centered, same scale, head top and feet at exactly the same height as the reference, same portrait canvas, plain pure black background, no floor shadow. Keep her face, head size and eye position exactly as in the reference. Crisp pixel edges, no blur, no anti-aliasing, same limited palette. Absolutely no symbols, no text, no speech bubbles, no steam, no sparkles, no sweat drops.
Pose: yawning. One hand covering her open mouth (back of the hand facing the viewer, fingers together), the other hand relaxed at her side. Eyes closed in soft sleepy arcs, head tilted very slightly back, eyebrows relaxed. Do not draw a visible tongue or teeth.
```

Kalau hasilnya tidak sejajar dengan pose `diam`:
- Tambahkan "Her head must occupy exactly the same pixels as in the reference image."
- Untuk minum teh, tambahkan "The cup is small, about the size of her fist."
- Setelah jadi, olah seperti pose lain: `olah-sprite.py <gambar> sprite-<nama> 192 <buang-pulau>`, tambahkan ke `pecah-lapisan.py` dan `ekspor-app.py`, lalu daftarkan di `GERAKAN` (`idle-chibi.js`) dengan gerak kodenya.

## Catatan untuk kode

- Peta pose ke keadaan: berpikir = meminta izin atau bertanya ke pengguna (tanda tanya digambar kode), menyusun = menyusun jawaban (sementara memakai `menunggu` sampai gambarnya ada), membaca = alat yang hanya melihat, mengetik = alat yang bertindak.
- `galat` dan `selesai` memakai mata berbentuk simbol, jadi tidak ada kedip untuk dua pose itu (kode yang menonaktifkannya).
- Tanda tanya, tanda seru, centang, keringat, dan kilau digambar oleh kode, bukan oleh gambar.
