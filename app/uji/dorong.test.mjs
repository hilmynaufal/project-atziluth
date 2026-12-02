// Logika push di HP, dengan API peramban palsu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aktifkanPush, kunciKeBytes, matikanPush, statusPush } from '../src/dorong.js';

globalThis.PushManager ??= class {};
const palsu = (opsi = {}) => {
  let sub = opsi.sudah ? { endpoint: 'https://p.test/1', toJSON: () => ({ endpoint: 'https://p.test/1', keys: { p256dh: 'a', auth: 'b' } }), unsubscribe: async () => { sub = null; } } : null;
  const dipakai = {};
  const reg = { pushManager: {
    getSubscription: async () => sub,
    subscribe: async (o) => { dipakai.opsi = o; sub = { endpoint: 'https://p.test/2', toJSON: () => ({ endpoint: 'https://p.test/2', keys: { p256dh: 'a', auth: 'b' } }), unsubscribe: async () => { sub = null; } }; return sub; },
  } };
  return { dipakai, nav: { serviceWorker: { getRegistration: async () => reg, ready: Promise.resolve(reg) } }, notif: { permission: opsi.izin ?? 'default', requestPermission: async () => opsi.jawab ?? 'granted' } };
};
const klienPalsu = () => { const log = []; return { log, ambilKunciPush: async () => ({ ok: true, kunci: 'AQAB', galat: null }), daftarkanPush: async (l) => { log.push(['daftar', l.endpoint]); return { ok: true, galat: null }; }, batalkanPush: async (e) => { log.push(['batal', e]); return { ok: true, galat: null }; } }; };

test('kunciKeBytes mengubah base64url ke byte', () => {
  assert.deepEqual([...kunciKeBytes('AQID')], [1, 2, 3]);
  assert.deepEqual([...kunciKeBytes('-_8')], [251, 255]);
});

test('status: tak didukung, ditolak, mati, aktif', async () => {
  assert.equal(await statusPush({ nav: {}, notif: undefined }), 'tak-didukung');
  assert.equal(await statusPush(palsu({ izin: 'denied' })), 'ditolak');
  assert.equal(await statusPush(palsu()), 'mati');
  assert.equal(await statusPush(palsu({ sudah: true, izin: 'granted' })), 'aktif');
});

test('aktifkan: meminta izin, berlangganan dengan kunci server, mendaftarkan ke server', async () => {
  const p = palsu(); const k = klienPalsu();
  assert.deepEqual(await aktifkanPush(k, p), { ok: true, galat: null });
  assert.equal(p.dipakai.opsi.userVisibleOnly, true);
  assert.deepEqual([...p.dipakai.opsi.applicationServerKey], [1, 0, 1]);
  assert.deepEqual(k.log, [['daftar', 'https://p.test/2']]);
});

test('aktifkan ditolak pengguna: tidak mendaftar apa pun', async () => {
  const k = klienPalsu();
  const r = await aktifkanPush(k, palsu({ jawab: 'denied' }));
  assert.equal(r.ok, false); assert.match(r.galat, /ditolak/); assert.deepEqual(k.log, []);
});

test('matikan: membatalkan di server lalu berhenti berlangganan', async () => {
  const p = palsu({ sudah: true, izin: 'granted' }); const k = klienPalsu();
  assert.equal((await matikanPush(k, p)).ok, true);
  assert.deepEqual(k.log, [['batal', 'https://p.test/1']]);
  assert.equal(await statusPush(p), 'mati');
});
