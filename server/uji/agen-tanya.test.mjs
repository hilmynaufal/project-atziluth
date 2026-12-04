// Pertanyaan alat ke pengguna (Y4): izin.minta dengan `pertanyaan`, dijawab lewat POST /izin/:id { keputusan, jawaban }.
// Jawaban yang ditolak pemilik pertanyaan membiarkan kartu tetap terbuka; lewati, kedaluwarsa, dan ditutup alat tidak
// menghentikan tugas. Layar lihat tidak pernah menerima isi pertanyaan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { DATA } from '@atziluth/bersama/skema';
import { saring, saringKeadaan } from '../src/saring.js';
import { daftar, kirimJson, llmPalsu, nyalakan, tungguSampai } from './bantu.mjs';

const BUTIR = [
  { kode: 'tata', teks: 'Tata letak dashboard?', jenis: 'tunggal', pilihan: [{ nilai: 'kpi', label: 'KPI di atas' }, { nilai: 'grafik', label: 'Grafik besar dulu', keterangan: 'Cocok untuk tren' }], wajib: true, bolehLain: false },
];

/**
 * Alat palsu: satu izin, lalu di dalam terapkan bertanya ke pengguna. `kirim` menolak warna "merah" (seperti validasi Rakit).
 * @param {{ masaMs?: number, tutupSetelahMs?: number }} [o]
 */
function alatBertanya(o = {}) {
  const dikirim = [];
  /** @type {string[]} */ const hasil = [];
  const alat = {
    definisi: [{ type: 'function', function: { name: 'bangun', description: 'x', parameters: { type: 'object', properties: {} } } }],
    perluIzin: () => true,
    rencana: () => ({
      ok: true,
      izin: { risiko: 'sedang', judul: 'Bangun?', rinci: '', pratinjau: '' },
      terapkan: async (/** @type {AbortSignal} */ _s, /** @type {any} */ _kabar, /** @type {any} */ tanya) => {
        const tutup = new AbortController();
        if (o.tutupSetelahMs) setTimeout(() => tutup.abort('dijawab'), o.tutupSetelahMs);
        const status = await tanya(
          { judul: 'Yetzirah bertanya', rinci: 'Pilih satu.', pertanyaan: BUTIR },
          { kirim: async (/** @type {any} */ j) => { dikirim.push(j); return j?.tata === 'merah' ? { ok: false, galat: 'Pilihan untuk "Tata letak dashboard?" tidak sah.' } : { ok: true }; }, sinyal: tutup.signal, ...(o.masaMs ? { masaMs: o.masaMs } : {}) },
        );
        hasil.push(status);
        return { ok: true, teks: `status ${status}`, ringkas: 'Selesai' };
      },
    }),
    ringkasPanggilan: () => 'Membangun',
    jalankan: async () => ({ ok: false, teks: '', ringkas: '' }),
  };
  return { alat, dikirim, hasil };
}

const minta = () => ({ teks: '', pemakaian: null, panggilan: [{ id: 'c1', nama: 'bangun', argumenMentah: '{}' }] });
const jawabLlm = () => ({ teks: 'Selesai.', pemakaian: null, panggilan: [] });

async function siapkan(t, o) {
  const a = alatBertanya(o);
  const s = await nyalakan(t, { llm: llmPalsu((_a, n) => (n === 1 ? minta() : jawabLlm())), alat: a.alat });
  const { token } = daftar(s);
  await kirimJson(s, '/perintah', token, { teks: 'bangun dashboard' });
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin tidak diminta');
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, token, { keputusan: 'ya' });
  await tungguSampai(() => s.keadaan().izin[0]?.pertanyaan, 3000, 'pertanyaan tidak muncul');
  return { ...a, s, token, iz: s.keadaan().izin[0] };
}
const berakhir = (s) => tungguSampai(() => s.keadaan().mode === 'selesai', 3000, 'tugas tidak selesai');

test('pertanyaan: tampil sebagai izin berisi butir; jawaban ditolak tetap terbuka; jawaban sah meneruskan tugas', async (t) => {
  const { s, token, iz, dikirim, hasil } = await siapkan(t);
  assert.equal(s.keadaan().mode, 'izin');
  assert.deepEqual(iz.pertanyaan, BUTIR);
  assert.equal(iz.judul, 'Yetzirah bertanya');

  const salah = await kirimJson(s, `/izin/${iz.izinId}`, token, { keputusan: 'ya', jawaban: { tata: 'merah' } });
  assert.equal(salah.status, 400);
  assert.match((await salah.json()).galat, /tidak sah/);
  assert.equal(s.keadaan().izin.length, 1, 'kartu tetap terbuka setelah jawaban ditolak');

  const benar = await kirimJson(s, `/izin/${iz.izinId}`, token, { keputusan: 'ya', jawaban: { tata: 'grafik' } });
  assert.equal(benar.status, 200);
  await berakhir(s);
  assert.deepEqual(dikirim, [{ tata: 'merah' }, { tata: 'grafik' }]);
  assert.deepEqual(hasil, ['dijawab']);
  const putus = s.penyimpanan.sejak(0).filter((p) => p.jenis === 'izin.putus').map((p) => p.data);
  assert.deepEqual(putus.at(-1), { izinId: iz.izinId, keputusan: 'ya', dari: 'hp' });
  assert.ok(s.penyimpanan.sejak(0).some((p) => p.jenis === 'langkah.mulai' && p.data.judul === 'Menunggu jawabanmu' && p.data.fase === 'menunggu'));
  assert.equal((await kirimJson(s, `/izin/${iz.izinId}`, token, { keputusan: 'ya', jawaban: { tata: 'kpi' } })).status, 404, 'jawaban kedua ditolak');

  const minta = s.penyimpanan.sejak(0).find((p) => p.jenis === 'izin.minta' && p.data.pertanyaan);
  assert.equal(DATA['izin.minta'].safeParse(minta.data).success, true, 'sesuai skema kontrak');
  let k = keadaanAwal(); for (const p of s.penyimpanan.sejak(0)) k = terapkan(k, p);
  assert.equal(k.izin.length, 0);
});

test('pertanyaan: lewati, kedaluwarsa, dan ditutup alat tidak menghentikan tugas', async (t) => {
  const a = await siapkan(t);
  assert.equal((await kirimJson(a.s, `/izin/${a.iz.izinId}`, a.token, { keputusan: 'tidak' })).status, 200);
  await berakhir(a.s);
  assert.deepEqual([a.hasil, a.dikirim], [['dilewati'], [null]], 'lewati diteruskan sebagai batal');

  const b = await siapkan(t, { masaMs: 150 });
  await berakhir(b.s);
  assert.deepEqual([b.hasil, b.dikirim], [['kedaluwarsa'], [null]]);
  assert.equal(b.s.penyimpanan.sejak(0).filter((p) => p.jenis === 'izin.putus').at(-1).data.keputusan, 'kedaluwarsa');

  const c = await siapkan(t, { tutupSetelahMs: 150 });
  await berakhir(c.s);
  assert.deepEqual([c.hasil, c.dikirim], [['ditutup'], []], 'dijawab di Ruang Rakit: kartu ditutup tanpa mengirim apa pun');
  assert.deepEqual(c.s.penyimpanan.sejak(0).filter((p) => p.jenis === 'izin.putus').at(-1).data, { izinId: c.iz.izinId, keputusan: 'ya', dari: 'sistem' });
});

test('pertanyaan: layar lihat tidak menerima isi pertanyaan (peristiwa dan snapshot)', () => {
  const p = { v: 1, seq: 1, t: new Date().toISOString(), asisten: 'yet', tugas: 'tg_1', jenis: 'izin.minta', data: { izinId: 'iz_1', risiko: 'rendah', judul: 'Yetzirah bertanya', pertanyaan: BUTIR, kedaluwarsa: new Date().toISOString() } };
  assert.equal(/** @type {any} */ (saring(p, 'lihat', false)).data.pertanyaan, undefined);
  assert.equal(/** @type {any} */ (saring(p, 'lihat', true)).data.pertanyaan, undefined);
  assert.deepEqual(/** @type {any} */ (saring(p, 'kendali', false)).data.pertanyaan, BUTIR);
  const k = terapkan({ ...keadaanAwal(), tugas: { id: 'tg_1', judul: 'x', langkahTotal: 0, idx: 0, langkah: [] }, mode: 'jalan' }, p);
  assert.deepEqual(k.izin[0].pertanyaan, BUTIR);
  for (const privat of [false, true]) assert.equal(/** @type {any} */ (saringKeadaan(k, 'lihat', privat)).izin[0].pertanyaan, undefined);
});
