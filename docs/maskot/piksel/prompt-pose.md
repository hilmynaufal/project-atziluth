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

## Catatan untuk kode

- `galat` dan `selesai` memakai mata berbentuk simbol, jadi tidak ada kedip untuk dua pose itu (kode yang menonaktifkannya).
- Tanda tanya, tanda seru, centang, keringat, dan kilau digambar oleh kode, bukan oleh gambar.
