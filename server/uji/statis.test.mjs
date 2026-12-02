// Penyajian PWA hasil build dari asal yang sama dengan API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nyalakan } from './bantu.mjs';

function folderApp(t) {
  const d = mkdtempSync(join(tmpdir(), 'atz-app-'));
  mkdirSync(join(d, 'assets'));
  writeFileSync(join(d, 'index.html'), '<!doctype html><title>Atziluth</title>');
  writeFileSync(join(d, 'sw.js'), '// sw');
  writeFileSync(join(d, 'assets', 'index-abc.js'), 'console.log(1)');
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
}

test('halaman utama dan aset disajikan dengan cache yang tepat', async (t) => {
  const s = await nyalakan(t, { direktoriApp: folderApp(t) });
  const r = await fetch(s.url('/'));
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.equal(r.headers.get('cache-control'), 'no-cache');
  assert.match(await r.text(), /Atziluth/);

  const aset = await fetch(s.url('/assets/index-abc.js'));
  assert.equal(aset.status, 200);
  assert.match(aset.headers.get('cache-control'), /immutable/);

  assert.equal((await fetch(s.url('/sw.js'))).headers.get('cache-control'), 'no-cache');
});

test('rute API tidak tertimpa berkas statis, dan tetap butuh token', async (t) => {
  const s = await nyalakan(t, { direktoriApp: folderApp(t) });
  assert.deepEqual(await (await fetch(s.url('/kesehatan'))).json(), { ok: true });
  assert.equal((await fetch(s.url('/perintah'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"teks":"x"}' })).status, 401);
  assert.equal((await fetch(s.url('/peristiwa'))).status, 401);
  assert.equal((await fetch(s.url('/tidak-ada'))).status, 404);
});

test('berkas di luar folder app tidak bisa dibaca lewat path traversal', async (t) => {
  const s = await nyalakan(t, { direktoriApp: folderApp(t) });
  for (const j of ['/../package.json', '/%2e%2e/package.json', '/..%2f..%2fpackage.json', '/assets/../../package.json']) {
    const r = await fetch(s.url(j));
    assert.notEqual(r.status, 200, j);
    assert.ok(!(await r.text()).includes('"workspaces"'), j);
  }
});

test('Origin asing tetap ditolak untuk halaman, dan tanpa folder app tidak ada rute statis', async (t) => {
  const s = await nyalakan(t, { direktoriApp: folderApp(t) });
  assert.equal((await fetch(s.url('/'), { headers: { origin: 'https://jahat.example' } })).status, 403);
  const polos = await nyalakan(t);
  assert.equal((await fetch(polos.url('/'))).status, 404);
});
