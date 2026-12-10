// Riwayat untuk model setelah tugas yang tidak selesai: pesan pengguna yang tidak berbalas diikuti catatan sistem berisi
// status akhir dan langkah alat yang sudah dijalankan, supaya giliran berikutnya tidak mengulang dari awal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buatAgen, catatanTugasTakSelesai } from '../src/agen.js';
import { GalatLlm } from '../src/llm.js';
import { Penyimpanan } from '../src/penyimpanan.js';
import { tungguSampai } from './bantu.mjs';

const minta = (nama, argumen, id = 'c0') => ({ teks: '', pemakaian: null, panggilan: [{ id, nama, argumenMentah: JSON.stringify(argumen) }] });
const jawab = (teks) => ({ teks, pemakaian: null, panggilan: [] });

/** Alat tiruan: buat_proyek (tanpa izin) dan simpan (dengan izin). */
const alat = {
  definisi: [{ type: 'function', function: { name: 'buat_proyek', parameters: { type: 'object' } } }, { type: 'function', function: { name: 'simpan', parameters: { type: 'object' } } }],
  perluIzin: (/** @type {string} */ n) => n === 'simpan',
  rencana: () => ({ ok: true, izin: { risiko: 'rendah', judul: 'Simpan?', rinci: '', pratinjau: '' }, terapkan: () => ({ ok: true, teks: 'tersimpan', ringkas: 'Tersimpan' }) }),
  ringkasPanggilan: (/** @type {string} */ n) => `Memanggil ${n}`,
  jalankan: () => ({ ok: true, teks: 'Proyek 8 dibuat, impor imp-1, 193 baris', ringkas: 'Proyek dibuat' }),
};

function siapkan(perilaku, penyimpanan = new Penyimpanan()) {
  const panggilan = [];
  const llm = { async selesaikan(/** @type {any} */ a) { panggilan.push(JSON.parse(JSON.stringify({ pesan: a.pesan }))); return perilaku(panggilan.length); } };
  const agen = buatAgen({ catat: (m) => penyimpanan.tambah(m), penyimpanan, llm, ambilPersona: () => 'P', alat, catatanAlat: '' });
  return { agen, panggilan, penyimpanan };
}

test('catatan: status, langkah, dan saran berbeda untuk gagal dan dihentikan', () => {
  const g = catatanTugasTakSelesai({ status: 'gagal', pesan: 'Balasan model terpotong' }, [{ alat: 'buat_proyek', argumen: '{"nama":"X"}', ok: true, hasil: 'Proyek 8 dibuat' }]);
  assert.match(g, /^\[Catatan sistem, bukan jawaban sebelumnya/);
  assert.match(g, /gagal: Balasan model terpotong/);
  assert.match(g, /1\. buat_proyek \{"nama":"X"\} -> berhasil: Proyek 8 dibuat/);
  assert.match(g, /Jangan mengulang langkah yang sudah berhasil/);
  const h = catatanTugasTakSelesai({ status: 'dihentikan' }, []);
  assert.match(h, /dihentikan oleh pengguna/);
  assert.match(h, /belum ada langkah alat/);
  assert.match(h, /Jangan melanjutkan tugas itu kecuali pengguna memintanya/);
});

test('tugas gagal setelah langkah alat: giliran berikutnya melihat langkah dan hasilnya', async () => {
  const { agen, panggilan } = siapkan((n) => {
    if (n === 1) return minta('buat_proyek', { nama: 'Bank Sampah' });
    if (n === 2) throw new GalatLlm('tak_terduga', 'Balasan model terpotong karena batas token.');
    return jawab('Lanjut.');
  });
  await agen.mulai('buatkan dashboard').selesai;
  await agen.mulai('lanjutkan').selesai;

  const pesan = panggilan[2].pesan;
  assert.deepEqual(pesan.map((/** @type {any} */ m) => m.role), ['user', 'assistant', 'user']);
  assert.equal(pesan[0].content, 'buatkan dashboard');
  assert.match(pesan[1].content, /gagal: Balasan model terpotong/);
  assert.match(pesan[1].content, /buat_proyek \{"nama":"Bank Sampah"\} -> berhasil: Proyek 8 dibuat, impor imp-1, 193 baris/);
  assert.equal(pesan[2].content, 'lanjutkan', 'tugas yang sedang berjalan tidak diberi catatan');
});

test('tugas dihentikan saat menunggu izin: catatan menyebut dihentikan dan langkah sebelumnya', async () => {
  const { agen, panggilan, penyimpanan } = siapkan((n) => (n === 1 ? minta('buat_proyek', {}) : n === 2 ? minta('simpan', {}, 'c1') : jawab('ok')));
  const t1 = agen.mulai('simpan proyek');
  await tungguSampai(() => penyimpanan.sejak(0).some((p) => p.jenis === 'izin.minta'), 2000, 'izin tidak diminta');
  agen.hentikan('pengguna');
  await t1.selesai;
  await agen.mulai('tadi sampai mana?').selesai;
  const catatan = panggilan.at(-1).pesan[1].content;
  assert.match(catatan, /dihentikan oleh pengguna/);
  assert.match(catatan, /1\. buat_proyek/);
  assert.doesNotMatch(catatan, /simpan/, 'langkah yang belum diputuskan tidak dianggap jalan');
});

test('setelah server dimulai ulang: catatan dibangun dari peristiwa (nama alat dan ringkasan saja)', async () => {
  const penyimpanan = new Penyimpanan();
  const pertama = siapkan((n) => (n === 1 ? minta('buat_proyek', { nama: 'X' }) : (() => { throw new GalatLlm('tak_terduga', 'Penyedia melaporkan galat.'); })()), penyimpanan);
  await pertama.agen.mulai('buat').selesai;
  const kedua = siapkan(() => jawab('ok'), penyimpanan);
  await kedua.agen.mulai('lanjut').selesai;
  const catatan = kedua.panggilan[0].pesan[1].content;
  assert.match(catatan, /gagal: Penyedia melaporkan galat/);
  assert.match(catatan, /1\. buat_proyek -> berhasil: Proyek dibuat/);
  assert.doesNotMatch(catatan, /impor imp-1/, 'hasil lengkap hanya ada di memori proses sebelumnya');
});

test('tugas yang berhasil tidak diberi catatan; gagal tanpa langkah tetap dicatat', async () => {
  const { agen, panggilan } = siapkan((n) => {
    if (n === 1) return jawab('Halo.');
    if (n === 2) throw new GalatLlm('koneksi', 'Model tidak menjawab tepat waktu.');
    return jawab('ok');
  });
  await agen.mulai('halo').selesai;
  await agen.mulai('tanya').selesai;
  await agen.mulai('lagi').selesai;
  const pesan = panggilan[2].pesan;
  assert.deepEqual(pesan.map((/** @type {any} */ m) => m.content.slice(0, 20)), ['halo', 'Halo.', 'tanya', '[Catatan sistem, buk', 'lagi']);
  assert.match(pesan[3].content, /belum ada langkah alat/);
  assert.match(pesan[3].content, /gagal: Model tidak menjawab tepat waktu/);
});

test('tugas berhasil dengan alat: giliran berikutnya melihat hasil alatnya (mis. alamat halaman untuk "ya, buka")', async () => {
  const { agen, panggilan } = siapkan((n) => {
    if (n === 1) return minta('buat_proyek', { nama: 'Bank Sampah' });
    if (n === 2) return jawab('Dashboard sudah jadi. Mau saya buka di layar?');
    return jawab('ok');
  });
  await agen.mulai('buatkan dashboard').selesai;
  await agen.mulai('ya').selesai;
  const pesan = panggilan[2].pesan;
  assert.deepEqual(pesan.map((/** @type {any} */ m) => m.role), ['user', 'assistant', 'assistant', 'user']);
  assert.match(pesan[1].content, /^\[Catatan sistem: hasil alat pada tugas ini/);
  assert.match(pesan[1].content, /buat_proyek \{"nama":"Bank Sampah"\} -> berhasil: Proyek 8 dibuat, impor imp-1/);
  assert.equal(pesan[2].content, 'Dashboard sudah jadi. Mau saya buka di layar?');
});

test('izin ditolak hanya berlaku untuk tugasnya: permintaan berikutnya tidak dilarang meminta izin lagi', async () => {
  const { agen, panggilan, penyimpanan } = siapkan((n) => (n === 1 ? minta('simpan', {}) : n === 2 ? jawab('Baik, tidak saya simpan.') : jawab('ok')));
  const t1 = agen.mulai('simpan ini');
  await tungguSampai(() => penyimpanan.sejak(0).some((p) => p.jenis === 'izin.minta'), 2000, 'izin tidak diminta');
  const izinId = penyimpanan.sejak(0).find((p) => p.jenis === 'izin.minta')?.data?.izinId;
  agen.putuskanIzin(izinId, 'tidak', 'hp');
  await t1.selesai;

  // Di dalam tugas itu sendiri: model diberi tahu penolakan, dan bahwa itu hanya berlaku untuk tugas ini.
  const hasilAlat = panggilan[1].pesan.find((/** @type {any} */ m) => m.role === 'tool').content;
  assert.match(hasilAlat, /menolak izin untuk permintaan ini/);
  assert.match(hasilAlat, /hanya berlaku untuk tugas ini/);
  assert.match(hasilAlat, /izin akan ditanyakan lagi di HP/);
  assert.doesNotMatch(hasilAlat, /^Pengguna menolak izin\. Jangan ulangi permintaan yang sama\.$/);

  // Giliran berikutnya: catatan riwayat menegaskan penolakan lama tidak menghalangi permintaan baru.
  await agen.mulai('simpan ini lagi').selesai;
  const catatan = panggilan.at(-1).pesan.find((/** @type {any} */ m) => m.content.startsWith('[Catatan sistem: hasil alat'))?.content;
  assert.ok(catatan, 'tugas dengan alat yang ditolak tetap dicatat');
  assert.match(catatan, /simpan \{\} -> gagal: Pengguna menolak izin/);
  assert.match(catatan, /Permintaan baru dari pengguna tetap dijalankan dengan meminta izin lagi/);
});

test('catatan tugas tak selesai menegaskan hal yang sama, juga bila dibangun ulang dari ringkasan peristiwa', () => {
  const c = catatanTugasTakSelesai({ status: 'terputus' }, [{ alat: 'presentasikan', argumen: '', ok: false, hasil: 'Ditolak' }]);
  assert.match(c, /hanya berlaku untuk tugas itu/);
  const tanpa = catatanTugasTakSelesai({ status: 'gagal', pesan: 'x' }, [{ alat: 'buat_proyek', argumen: '', ok: true, hasil: 'Proyek dibuat' }]);
  assert.doesNotMatch(tanpa, /hanya berlaku untuk tugas itu/, 'tanpa penolakan tidak ada penegasan');
});

test('hanya dua tugas berhasil terakhir yang hasil alatnya dicatat; tugas tanpa alat tidak', async () => {
  const { agen, panggilan } = siapkan((n) => (n % 2 === 1 && n < 7 ? minta('buat_proyek', { n }) : jawab(`balas ${n}`)));
  for (const t of ['a', 'b', 'c']) await agen.mulai(t).selesai; // tiga tugas dengan alat
  await agen.mulai('d').selesai; // tanpa alat
  await agen.mulai('e').selesai;
  const catatan = panggilan.at(-1).pesan.filter((/** @type {any} */ m) => m.content.startsWith('[Catatan sistem: hasil alat'));
  assert.equal(catatan.length, 2);
  assert.match(catatan[0].content, /"n":3/);
  assert.match(catatan[1].content, /"n":5/);
});
