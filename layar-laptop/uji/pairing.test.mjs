// Pairing klien desktop terhadap server asli: kode lihat ditukar, token disimpan dan dipakai ulang,
// token yang dicabut memicu pairing ulang, kode kendali ditolak.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pastikanToken } from '../src/pairing.mjs';
import { nyalakan, llmPalsu } from '../../server/uji/bantu.mjs';

const jawab = () => ({ teks: 'x', pemakaian: null, panggilan: [] });

async function siapkan(t) {
  const folder = mkdtempSync(join(tmpdir(), 'atz-ll-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const s = await nyalakan(t, { llm: llmPalsu(jawab) });
  return { s, server: `http://127.0.0.1:${s.port}`, berkas: join(folder, 'dalam', 'token.json') };
}

test('tanpa token dan tanpa kode: gagal dengan petunjuk', async (t) => {
  const { server, berkas } = await siapkan(t);
  const r = await pastikanToken({ berkas, server });
  assert.equal(r.ok, false);
  assert.match(r.galat, /baru lihat/);
});

test('kode lihat ditukar, token disimpan, lalu dipakai ulang tanpa kode', async (t) => {
  const { s, server, berkas } = await siapkan(t);
  const a = await pastikanToken({ berkas, server, kode: s.autentikasi.buatKode('lihat').kode });
  assert.equal(a.ok, true);
  assert.equal(JSON.parse(readFileSync(berkas, 'utf8')).token, a.token);
  const b = await pastikanToken({ berkas, server });
  assert.deepEqual(b, { ok: true, token: a.token });
  assert.equal((await fetch(`${server}/saya`, { headers: { Authorization: `Bearer ${a.token}` } })).status, 200);
});

test('kode kendali ditolak dan tidak disimpan; kode salah ditolak', async (t) => {
  const { s, server, berkas } = await siapkan(t);
  const a = await pastikanToken({ berkas, server, kode: s.autentikasi.buatKode('kendali').kode });
  assert.equal(a.ok, false);
  assert.match(a.galat, /bukan untuk layar lihat/);
  assert.throws(() => readFileSync(berkas), 'tidak ada berkas token');
  const b = await pastikanToken({ berkas, server, kode: 'SALAH-KODE' });
  assert.equal(b.ok, false);
});

test('token dicabut: memerlukan kode baru; server mati: token lama tetap dipakai', async (t) => {
  const { s, server, berkas } = await siapkan(t);
  const a = await pastikanToken({ berkas, server, kode: s.autentikasi.buatKode('lihat').kode });
  assert.equal(a.ok, true);
  const mati = await pastikanToken({ berkas, server: 'http://127.0.0.1:1' });
  assert.deepEqual(mati, { ok: true, token: a.token });
  const id = s.autentikasi.daftar().find((p) => p.lingkup === 'lihat').id;
  s.autentikasi.cabut(id);
  assert.equal((await pastikanToken({ berkas, server })).ok, false);
  const baru = await pastikanToken({ berkas, server, kode: s.autentikasi.buatKode('lihat').kode });
  assert.equal(baru.ok, true);
  assert.notEqual(baru.token, a.token);
});
