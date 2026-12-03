// Pelaksana alat layar: hanya melaksanakan; memeriksa bentuk perintah dan memakai input sungguhan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jalankanAlat } from '../src/alat.mjs';

function wcPalsu(jawab = {}) {
  const log = [];
  return {
    log,
    executeJavaScript: async (s) => { log.push(['js', s.slice(0, 40)]); if (s.includes('scrollBy')) return jawab.gulir ?? { y: 100, tinggi: 2000, vh: 800 }; if (s.includes('elementFromPoint')) return jawab.cari ?? { x: 10, y: 20 }; if (s.includes('.focus()')) return jawab.fokus ?? true; return jawab.baca ?? { elemen: [], y: 0, tinggi: 800, vh: 800 }; },
    sendInputEvent: (e) => log.push(['input', e.type, e.x, e.y]),
    insertText: async (t) => log.push(['teks', t]),
    focus: () => log.push(['fokus']),
    getURL: () => 'https://contoh.org/halaman',
  };
}
const cepat = { jeda: 0 };

test('baca: memindai elemen dan menyertakan alamat', async () => {
  const wc = wcPalsu({ baca: { elemen: [{ ref: 'e1' }], y: 0, tinggi: 900, vh: 800 } });
  const h = await jalankanAlat(wc, { aksi: 'baca' }, cepat);
  assert.equal(h.ok, true);
  assert.equal(h.data.url, 'https://contoh.org/halaman');
  assert.equal(h.data.elemen.length, 1);
});

test('klik: gerak lalu tekan dan lepas di titik elemen; referensi aneh ditolak sebelum menyentuh halaman', async () => {
  const wc = wcPalsu();
  const h = await jalankanAlat(wc, { aksi: 'klik', ref: 'e3' }, cepat);
  assert.deepEqual(h, { ok: true, data: { url: 'https://contoh.org/halaman', titik: { x: 10, y: 20 } } });
  assert.deepEqual(wc.log.filter((l) => l[0] === 'input').map((l) => l[1]), ['mouseMove', 'mouseDown', 'mouseUp']);
  for (const ref of ['', 'e', 'e1"]; alert(1);//', '../e1', 'x3', 5, null, 'e1234']) {
    const w2 = wcPalsu();
    assert.equal((await jalankanAlat(w2, { aksi: 'klik', ref }, cepat)).ok, false, String(ref));
    assert.equal(w2.log.length, 0, 'tidak ada yang dijalankan di halaman');
  }
});

test('klik: elemen hilang atau tertutup dilaporkan tanpa mengirim input', async () => {
  const wc = wcPalsu({ cari: { galat: 'Elemen itu tertutup elemen lain atau di luar layar.' } });
  const h = await jalankanAlat(wc, { aksi: 'klik', ref: 'e1' }, cepat);
  assert.equal(h.ok, false);
  assert.match(h.galat, /tertutup/);
  assert.equal(wc.log.filter((l) => l[0] === 'input').length, 0);
});

test('ketik: fokus lalu memasukkan teks (karakter kontrol dibuang); gagal fokus tidak mengetik', async () => {
  const wc = wcPalsu();
  const h = await jalankanAlat(wc, { aksi: 'ketik', ref: 'e2', teks: 'halo\u0000\ndunia' }, cepat);
  assert.equal(h.ok, true);
  assert.deepEqual(wc.log.find((l) => l[0] === 'teks'), ['teks', 'halo  dunia']);
  const w2 = wcPalsu({ fokus: false });
  assert.equal((await jalankanAlat(w2, { aksi: 'ketik', ref: 'e2', teks: 'x' }, cepat)).ok, false);
  assert.equal(w2.log.filter((l) => l[0] === 'teks').length, 0);
  assert.equal((await jalankanAlat(wcPalsu(), { aksi: 'ketik', ref: 'e2', teks: 'a'.repeat(501) }, cepat)).ok, false);
});

test('gulir dan perintah tak dikenal', async () => {
  const wc = wcPalsu();
  assert.equal((await jalankanAlat(wc, { aksi: 'gulir', arah: 'bawah', jumlah: 99 }, cepat)).ok, true);
  assert.match(wc.log.find((l) => l[0] === 'js')[1], /scrollBy/);
  for (const x of [null, 'x', {}, { aksi: 'hapus' }]) assert.equal((await jalankanAlat(wcPalsu(), x, cepat)).ok, false);
  const rusak = { ...wcPalsu(), executeJavaScript: async () => { throw new Error('x'); } };
  assert.equal((await jalankanAlat(rusak, { aksi: 'baca' }, cepat)).ok, false);
});
