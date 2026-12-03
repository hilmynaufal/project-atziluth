// Pairing klien desktop: memakai token tersimpan bila masih sah, bila tidak menukar kode pairing `lihat`.
// Token disimpan di berkas milik pengguna (folder data aplikasi), bukan di argumen proses.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** @param {string} berkas */
export function bacaJson(berkas) {
  try { return existsSync(berkas) ? JSON.parse(readFileSync(berkas, 'utf8')) : {}; } catch { return {}; }
}
/** @param {string} berkas @param {object} isi */
export function tulisJson(berkas, isi) {
  mkdirSync(dirname(berkas), { recursive: true });
  writeFileSync(berkas, JSON.stringify(isi, null, 2), { mode: 0o600 });
}

/** @param {string} server @param {string} token @param {typeof fetch} fetchFn @returns {Promise<boolean | null>} null = server tidak terjangkau */
async function tokenSah(server, token, fetchFn) {
  try { return (await fetchFn(`${server}/saya`, { headers: { Authorization: `Bearer ${token}` } })).ok; } catch { return null; }
}

/**
 * @param {object} o
 * @param {string} o.berkas       berkas token (JSON {token})
 * @param {string} o.server       mis. http://127.0.0.1:4747
 * @param {string} [o.kode]       kode pairing sekali pakai (lingkup lihat)
 * @param {string} [o.nama]
 * @param {typeof fetch} [o.fetchFn]
 * @returns {Promise<{ ok: true, token: string } | { ok: false, galat: string }>}
 */
export async function pastikanToken({ berkas, server, kode, nama = 'Overlay laptop', fetchFn = globalThis.fetch.bind(globalThis) }) {
  const simpan = /** @type {{ token?: string }} */ (bacaJson(berkas));
  if (typeof simpan.token === 'string' && simpan.token) {
    const sah = await tokenSah(server, simpan.token, fetchFn);
    // null: server belum menyala; overlay menyambung ulang sendiri nanti.
    if (sah !== false) return { ok: true, token: simpan.token };
  }
  if (!kode) return { ok: false, galat: 'Belum dipasangkan. Buat kode di laptop: npm run perangkat -w server -- baru lihat, lalu jalankan overlay dengan --kode=XXXX-XXXX.' };
  try {
    const r = await fetchFn(`${server}/pairing`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kode, nama }) });
    const isi = /** @type {any} */ (await r.json().catch(() => ({})));
    if (!r.ok) return { ok: false, galat: String(isi.galat ?? `Pairing gagal (${r.status}).`) };
    if (isi.perangkat?.lingkup !== 'lihat') return { ok: false, galat: 'Kode ini bukan untuk layar lihat. Buat dengan: npm run perangkat -w server -- baru lihat' };
    tulisJson(berkas, { token: isi.token });
    return { ok: true, token: isi.token };
  } catch { return { ok: false, galat: 'Server tidak terjangkau. Pastikan server Atziluth menyala.' }; }
}
