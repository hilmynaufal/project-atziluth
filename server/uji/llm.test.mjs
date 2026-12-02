import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buatKlienOpenRouter, GalatLlm } from '../src/llm.js';

const KUNCI = 'sk-or-KUNCI-RAHASIA-UJI';
const SENSITIF = 'ISI-RESPONS-SENSITIF';
const json = (badan, status = 200) => new Response(JSON.stringify(badan), { status, headers: { 'content-type': 'application/json' } });
const balasan = (teks, usage) => json({ choices: [{ message: { role: 'assistant', content: teks } }], ...(usage ? { usage } : {}) });

function klien(fetchFn, opsi = {}) {
  return buatKlienOpenRouter({ kunci: KUNCI, model: 'penyedia/model-uji', fetchFn, ...opsi });
}
const pesanUji = [{ role: 'user', content: 'halo' }];

async function galatDari(janji) {
  try { await janji; } catch (e) { return e; }
  assert.fail('seharusnya melempar galat');
}

test('permintaan: URL, metode, header, dan isi sesuai antarmuka OpenRouter', async () => {
  let diterima;
  const k = klien(async (url, init) => { diterima = { url, init, badan: JSON.parse(init.body) }; return balasan('hai'); }, { maksToken: 321 });
  await k.selesaikan({ sistem: 'PERSONA', pesan: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }] });
  assert.equal(diterima.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(diterima.init.method, 'POST');
  assert.equal(diterima.init.headers.Authorization, `Bearer ${KUNCI}`);
  assert.equal(diterima.init.headers['Content-Type'], 'application/json');
  assert.equal(diterima.badan.model, 'penyedia/model-uji');
  assert.equal(diterima.badan.max_tokens, 321);
  assert.deepEqual(diterima.badan.messages, [
    { role: 'system', content: 'PERSONA' }, { role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' },
  ]);
  assert.equal(Object.keys(diterima.init.headers).length, 2, 'tidak ada header lain (tanpa identitas proyek)');
});

test('baseUrl dengan garis miring di ujung dirapikan', async () => {
  let url;
  const k = klien(async (u) => { url = u; return balasan('x'); }, { baseUrl: 'https://contoh.test/api/v1///' });
  await k.selesaikan({ sistem: 's', pesan: pesanUji });
  assert.equal(url, 'https://contoh.test/api/v1/chat/completions');
});

test('balasan sukses: teks dirapikan dan pemakaian token dibaca', async () => {
  const k = klien(async () => balasan('  Siap.\n', { prompt_tokens: 12, completion_tokens: 3 }));
  assert.deepEqual(await k.selesaikan({ sistem: 's', pesan: pesanUji }), { teks: 'Siap.', panggilan: [], pemakaian: { masuk: 12, keluar: 3 } });
  const tanpa = klien(async () => balasan('ok'));
  assert.equal((await tanpa.selesaikan({ sistem: 's', pesan: pesanUji })).pemakaian, null);
});

test('status HTTP non-2xx: tak_terduga dengan pesan aman, tanpa kunci dan tanpa isi respons', async () => {
  const kasus = { 400: /model/i, 401: /kunci/i, 402: /saldo/i, 403: /akses/i, 404: /model/i, 408: /tepat waktu/i, 429: /batas laju/i, 500: /bermasalah/i, 503: /bermasalah/i, 418: /418/ };
  for (const [status, pola] of Object.entries(kasus)) {
    const k = klien(async () => json({ error: { message: `${SENSITIF} ${KUNCI}` } }, Number(status)));
    const e = await galatDari(k.selesaikan({ sistem: 's', pesan: pesanUji }));
    assert.ok(e instanceof GalatLlm, `status ${status}`);
    assert.equal(e.kode, 'tak_terduga', `status ${status}`);
    assert.match(e.pesan, pola, `status ${status}: ${e.pesan}`);
    assert.ok(!e.pesan.includes(SENSITIF) && !e.pesan.includes(KUNCI), `status ${status} membocorkan isi`);
  }
});

test('status 200 berisi { error }: tak_terduga tanpa membocorkan isinya', async () => {
  const k = klien(async () => json({ error: { code: 502, message: SENSITIF } }));
  const e = await galatDari(k.selesaikan({ sistem: 's', pesan: pesanUji }));
  assert.equal(e.kode, 'tak_terduga');
  assert.ok(!e.pesan.includes(SENSITIF));
});

test('balasan kosong, tanpa choices, atau bukan teks: tak_terduga', async () => {
  for (const badan of [{ choices: [{ message: { content: '' } }] }, { choices: [{ message: { content: '   ' } }] }, { choices: [] }, {}, { choices: [{ message: { content: null } }] }, { choices: [{ message: { content: 42 } }] }]) {
    const e = await galatDari(klien(async () => json(badan)).selesaikan({ sistem: 's', pesan: pesanUji }));
    assert.equal(e.kode, 'tak_terduga', JSON.stringify(badan));
  }
});

test('balasan bukan JSON: tak_terduga', async () => {
  const k = klien(async () => new Response('<html>gateway</html>', { status: 200 }));
  const e = await galatDari(k.selesaikan({ sistem: 's', pesan: pesanUji }));
  assert.equal(e.kode, 'tak_terduga');
  assert.ok(!e.pesan.includes('gateway'));
});

test('gagal tersambung: koneksi', async () => {
  const k = klien(async () => { throw new TypeError(`fetch failed ${KUNCI}`); });
  const e = await galatDari(k.selesaikan({ sistem: 's', pesan: pesanUji }));
  assert.equal(e.kode, 'koneksi');
  assert.ok(!e.pesan.includes(KUNCI));
});

test('waktu habis: koneksi', async () => {
  const menggantung = (_u, init) => new Promise((_a, tolak) => init.signal.addEventListener('abort', () => tolak(init.signal.reason)));
  const e = await galatDari(klien(menggantung, { timeoutMs: 30 }).selesaikan({ sistem: 's', pesan: pesanUji }));
  assert.equal(e.kode, 'koneksi');
  assert.match(e.pesan, /tepat waktu/);
});

test('dibatalkan dari luar: dihentikan (bukan koneksi), dan sinyal diteruskan ke fetch', async () => {
  const menggantung = (_u, init) => new Promise((_a, tolak) => init.signal.addEventListener('abort', () => tolak(init.signal.reason)));
  const kendali = new AbortController();
  const janji = klien(menggantung).selesaikan({ sistem: 's', pesan: pesanUji, sinyal: kendali.signal });
  setTimeout(() => kendali.abort(), 20);
  const e = await galatDari(janji);
  assert.equal(e.kode, 'dihentikan');
});

test('sudah dibatalkan sebelum mulai: langsung dihentikan', async () => {
  const kendali = new AbortController(); kendali.abort();
  const menggantung = (_u, init) => new Promise((_a, tolak) => { if (init.signal.aborted) tolak(init.signal.reason); });
  const e = await galatDari(klien(menggantung).selesaikan({ sistem: 's', pesan: pesanUji, sinyal: kendali.signal }));
  assert.equal(e.kode, 'dihentikan');
});

test('konfigurasi tidak lengkap ditolak saat klien dibuat', () => {
  assert.throws(() => buatKlienOpenRouter({ kunci: '', model: 'a/b' }), /OPENROUTER_API_KEY/);
  assert.throws(() => buatKlienOpenRouter({ kunci: 'k', model: '  ' }), /ATZILUTH_MODEL/);
});

// ---------- Pemanggilan alat ----------

const DEF = [{ type: 'function', function: { name: 'baca_berkas', description: 'x', parameters: { type: 'object', properties: {} } } }];
const balasanAlat = (panggilan, content = null) => json({ choices: [{ message: { role: 'assistant', content, tool_calls: panggilan } }] });

test('alat dikirim sebagai tools bila ada, dan tidak ada kunci tools bila kosong', async () => {
  const badan = [];
  const k = klien(async (_u, init) => { badan.push(JSON.parse(init.body)); return balasan('ok'); });
  await k.selesaikan({ sistem: 's', pesan: pesanUji, alat: DEF });
  await k.selesaikan({ sistem: 's', pesan: pesanUji, alat: [] });
  await k.selesaikan({ sistem: 's', pesan: pesanUji });
  assert.deepEqual(badan[0].tools, DEF);
  assert.ok(!('tools' in badan[1]) && !('tools' in badan[2]));
});

test('pesan assistant dengan tool_calls dan hasil alat diteruskan apa adanya ke penyedia', async () => {
  let kirim;
  const k = klien(async (_u, init) => { kirim = JSON.parse(init.body); return balasan('selesai'); });
  const tc = [{ id: 'c1', type: 'function', function: { name: 'baca_berkas', arguments: '{"jalur":"a.txt"}' } }];
  await k.selesaikan({ sistem: 's', alat: DEF, pesan: [{ role: 'user', content: 'baca' }, { role: 'assistant', content: null, tool_calls: tc }, { role: 'tool', tool_call_id: 'c1', content: 'isi' }] });
  assert.deepEqual(kirim.messages.slice(1), [{ role: 'user', content: 'baca' }, { role: 'assistant', content: null, tool_calls: tc }, { role: 'tool', tool_call_id: 'c1', content: 'isi' }]);
});

test('balasan berisi tool_calls: diurai tanpa teks, dan teks ikut bila ada', async () => {
  const tc = [{ id: 'c1', type: 'function', function: { name: 'baca_berkas', arguments: '{"jalur":"a.txt"}' } }, { function: { name: 'daftar_folder', arguments: { jalur: 'x' } } }];
  const h = await klien(async () => balasanAlat(tc)).selesaikan({ sistem: 's', pesan: pesanUji, alat: DEF });
  assert.equal(h.teks, '');
  assert.deepEqual(h.panggilan, [
    { id: 'c1', nama: 'baca_berkas', argumenMentah: '{"jalur":"a.txt"}' },
    { id: 'panggil_1', nama: 'daftar_folder', argumenMentah: '{"jalur":"x"}' },
  ]);
  const h2 = await klien(async () => balasanAlat(tc, 'Sebentar, saya baca dulu.')).selesaikan({ sistem: 's', pesan: pesanUji, alat: DEF });
  assert.equal(h2.teks, 'Sebentar, saya baca dulu.');
});

test('tool_calls rusak diabaikan, dan tanpa teks maupun panggilan sah tetap galat balasan kosong', async () => {
  const k = klien(async () => balasanAlat([null, 5, {}, { function: {} }, { function: { name: 7 } }]));
  const e = await galatDari(k.selesaikan({ sistem: 's', pesan: pesanUji, alat: DEF }));
  assert.equal(e.kode, 'tak_terduga');
  assert.match(e.pesan, /kosong/);
});
