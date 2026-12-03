// Markdown balasan asisten: pohon yang dihasilkan benar dan, yang terpenting, tidak ada jalan menyuntik HTML atau tautan berbahaya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hrefAman, inline, urai } from '../src/markdown.js';

const teksSaja = (nodes) => nodes.map((n) => (n.t === 'teks' ? n.v : n.t === 'kode' ? n.v : n.c ? teksSaja(n.c) : n.t === 'br' ? '\n' : '')).join('');

test('inline: tebal, miring, kode, coret, tautan, tautan telanjang tanpa tanda baca di ujung', () => {
  assert.deepEqual(inline('a **b** *c* `d` ~~e~~').map((n) => n.t), ['teks', 'tebal', 'teks', 'miring', 'teks', 'kode', 'teks', 'coret']);
  const t = inline('lihat [situs](https://contoh.org/x?a=1) dan https://contoh.org/y.');
  assert.deepEqual(t.filter((n) => n.t === 'tautan').map((n) => n.href), ['https://contoh.org/x?a=1', 'https://contoh.org/y']);
  assert.equal(teksSaja(t).endsWith('.'), true, 'titik penutup kalimat tetap teks');
  assert.deepEqual(inline('nama_variabel_panjang dan _miring_ benar'), [{ t: 'teks', v: 'nama_variabel_panjang dan ' }, { t: 'miring', c: [{ t: 'teks', v: 'miring' }] }, { t: 'teks', v: ' benar' }]);
});

test('inline: escape, kode berisi tanda markdown, blok tidak tertutup tetap teks', () => {
  assert.equal(teksSaja(inline('\\*bukan miring\\*')), '*bukan miring*');
  assert.deepEqual(inline('`a **b** c`'), [{ t: 'kode', v: 'a **b** c' }]);
  assert.equal(teksSaja(inline('**belum ditutup')), '**belum ditutup');
  assert.equal(teksSaja(inline('`belum ditutup')), '`belum ditutup');
});

test('keamanan: HTML mentah tetap teks; javascript: dan data: tidak jadi tautan; gambar tidak dimuat', () => {
  const html = inline('<script>alert(1)</script> <img src=x onerror=alert(1)>');
  assert.ok(html.every((n) => n.t === 'teks'), 'tidak ada node selain teks');
  assert.equal(teksSaja(html), '<script>alert(1)</script> <img src=x onerror=alert(1)>');
  for (const s of ['[x](javascript:alert(1))', '[x](data:text/html;base64,AAAA)', '[x](vbscript:y)', '[x](file:///C:/rahasia)', '[x]( JaVaScRiPt:alert(1))']) {
    assert.equal(inline(s).some((n) => n.t === 'tautan'), false, s);
  }
  const gambar = inline('![logo](https://pelacak.example/p.png)');
  assert.equal(gambar.some((n) => n.t === 'tautan'), false);
  assert.match(teksSaja(gambar), /gambar: logo/);
  assert.equal(hrefAman('javascript:alert(1)'), null);
  assert.equal(hrefAman('//contoh.org'), null);
  assert.equal(hrefAman('https://contoh.org/a'), 'https://contoh.org/a');
});

test('blok: judul, daftar bertingkat, daftar berurut, kutipan, garis, paragraf dengan baris baru', () => {
  const b = urai('# Judul\n\nIsi **penting**\nbaris dua\n\n- satu\n- dua\n  - dalam\n- tiga\n\n3. tiga\n4. empat\n\n> kutipan\n> lanjut\n\n---');
  assert.deepEqual(b.map((x) => x.t), ['h', 'p', 'ul', 'ol', 'kutip', 'hr']);
  assert.equal(b[0].n, 1);
  assert.ok(b[1].c.some((n) => n.t === 'br'), 'baris baru dipertahankan');
  assert.equal(b[2].item.length, 3);
  assert.deepEqual(b[2].item[1].map((x) => x.t), ['p', 'ul'], 'sub-daftar di dalam item');
  assert.equal(b[3].mulai, 3);
  assert.equal(b[4].c[0].t, 'p');
});

test('blok kode: isi tidak diurai, bahasa dicatat, pagar tak tertutup dibawa sampai akhir', () => {
  const b = urai('sebelum\n```js\nconst a = "**x**";\n# bukan judul\n```\nsesudah\n```\nbelum ditutup');
  assert.deepEqual(b.map((x) => x.t), ['p', 'kode', 'p', 'kode']);
  assert.equal(b[1].bahasa, 'js');
  assert.equal(b[1].v, 'const a = "**x**";\n# bukan judul');
  assert.equal(b[3].v, 'belum ditutup');
});

test('tabel: kepala, pemisah, dan baris; teks dengan | di luar tabel tetap paragraf', () => {
  const b = urai('| Nama | Umur |\n|---|---|\n| Budi | 20 |\n| Sari | **30** |');
  assert.equal(b[0].t, 'tabel');
  assert.equal(b[0].kepala.length, 2);
  assert.equal(b[0].baris.length, 2);
  assert.equal(b[0].baris[1][1][0].t, 'tebal');
  assert.equal(urai('a | b | c')[0].t, 'p');
});

test('teks kosong, aneh, atau sangat bersarang tidak membuat error atau loop tak berujung', () => {
  assert.deepEqual(urai(''), []);
  assert.deepEqual(urai(null), []);
  assert.doesNotThrow(() => urai('> '.repeat(50) + 'dalam'));
  assert.doesNotThrow(() => urai('- a\n'.repeat(2000)));
  assert.doesNotThrow(() => inline('*'.repeat(5000) + '_'.repeat(5000) + '['.repeat(2000)));
  assert.doesNotThrow(() => urai('**'.repeat(3000)));
});
