import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saring, saringKeadaan, JUDUL_IZIN_PRIVAT, PESAN_GAGAL_PRIVAT } from '../src/saring.js';

const p = (jenis, data, tambahan = {}) => ({ v: 1, seq: 1, t: '2026-12-02T09:00:00Z', asisten: 'atz', tugas: 'tg_1', jenis, data, ...tambahan });

const RAHASIA = 'RAHASIA-GAJI-2026';
const peristiwaSensitif = [
  p('tugas.mulai', { judul: `Hitung ${RAHASIA}`, langkahTotal: 3, sumber: 'hp' }),
  p('langkah.mulai', { idx: 1, judul: `Buka ${RAHASIA}.xlsx`, fase: 'membaca' }),
  p('alat.panggil', { panggilId: 'c1', alat: `baca(${RAHASIA})`, ringkas: RAHASIA, rinci: RAHASIA }),
  p('alat.hasil', { panggilId: 'c1', ok: true, ringkas: RAHASIA, rinci: RAHASIA }),
  p('izin.minta', { izinId: 'i1', risiko: 'tinggi', judul: `Kirim ${RAHASIA}?`, rinci: `email.kirim(${RAHASIA})`, kedaluwarsa: '2026-12-02T09:10:00Z' }),
  p('tugas.selesai', { ringkasan: RAHASIA, berkas: [`${RAHASIA}.pdf`] }),
  p('tugas.gagal', { kode: 'alat_gagal', pesan: `Gagal membuka ${RAHASIA}` }),
];

test('klien kendali menerima semuanya apa adanya', () => {
  for (const e of [...peristiwaSensitif, p('pesan.asisten', { teks: RAHASIA }), p('screenshot.baru', { id: 's', judul: 'x', url: '/s' })]) {
    assert.equal(saring(e, 'kendali', true), e);
  }
});

test('klien lihat tidak pernah menerima obrolan dan screenshot, privat atau tidak', () => {
  for (const privat of [false, true]) {
    for (const jenis of ['pesan.pengguna', 'pesan.asisten', 'screenshot.baru']) {
      assert.equal(saring(p(jenis, { teks: RAHASIA }), 'lihat', privat), null, `${jenis} privat=${privat}`);
    }
  }
});

test('klien lihat tidak menerima jenis yang tidak dikenal (daftar putih)', () => {
  assert.equal(saring(p('jenis.masa.depan', { rahasia: RAHASIA }), 'lihat', false), null);
});

test('klien lihat, privat mati: isi lengkap diteruskan', () => {
  for (const e of peristiwaSensitif) assert.deepEqual(saring(e, 'lihat', false), e);
});

test('klien lihat, privat nyala: tidak ada isi sensitif yang lolos', () => {
  for (const e of peristiwaSensitif) {
    const hasil = saring(e, 'lihat', true);
    assert.ok(hasil, `${e.jenis} harus tetap dikirim`);
    assert.ok(!JSON.stringify(hasil).includes(RAHASIA), `${e.jenis} masih memuat isi sensitif: ${JSON.stringify(hasil)}`);
  }
});

test('privat nyala: struktur dan penanda status tetap ada supaya maskot tetap hidup', () => {
  assert.equal(saring(peristiwaSensitif[1], 'lihat', true).data.fase, 'membaca');
  assert.equal(saring(peristiwaSensitif[1], 'lihat', true).data.judul, 'Langkah 2');
  assert.equal(saring(peristiwaSensitif[3], 'lihat', true).data.ok, true);
  const izin = saring(peristiwaSensitif[4], 'lihat', true);
  assert.equal(izin.data.judul, JUDUL_IZIN_PRIVAT);
  assert.equal(izin.data.risiko, 'tinggi');
  assert.equal('rinci' in izin.data, false);
  assert.equal(saring(peristiwaSensitif[6], 'lihat', true).data.pesan, PESAN_GAGAL_PRIVAT);
});

test('sistem.status dan izin.putus lolos ke klien lihat', () => {
  const status = { v: 1, t: '2026-12-02T09:00:00Z', asisten: 'atz', jenis: 'sistem.status', data: { cpu: 1, ram: 2, disk: 3, baterai: null, daring: true } };
  assert.equal(saring(status, 'lihat', true), status);
  const putus = p('izin.putus', { izinId: 'i1', keputusan: 'ya', dari: 'hp' });
  assert.equal(saring(putus, 'lihat', true), putus);
});

test('saringKeadaan: privat nyala membuang isi sensitif dari snapshot', () => {
  const keadaan = {
    mode: 'izin', seqTerakhir: 9, selesaiT: null, gagalT: null, sistem: null,
    tugas: { id: 'tg_1', judul: RAHASIA, langkahTotal: 2, idx: 1, langkah: [{ judul: RAHASIA, fase: 'membaca' }, { judul: RAHASIA, fase: 'menunggu' }] },
    izin: [{ izinId: 'i1', risiko: 'sedang', judul: RAHASIA, rinci: RAHASIA, kedaluwarsa: '2026-12-02T09:10:00Z' }],
    jejak: [{ panggilId: 'c1', alat: RAHASIA, ringkas: RAHASIA, ok: true, hasil: RAHASIA }],
  };
  const privat = saringKeadaan(keadaan, 'lihat', true);
  assert.ok(!JSON.stringify(privat).includes(RAHASIA));
  assert.equal(privat.mode, 'izin');
  assert.equal(privat.izin[0].risiko, 'sedang');
  assert.equal(privat.tugas.langkah[1].fase, 'menunggu');
  assert.deepEqual(saringKeadaan(keadaan, 'lihat', false), keadaan);
  assert.equal(saringKeadaan(keadaan, 'kendali', true), keadaan);
});
