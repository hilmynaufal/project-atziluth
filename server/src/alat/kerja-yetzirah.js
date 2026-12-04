// Satu pekerjaan Yetzirah di satu proyek Rakit: terbitkan token pekerja (hanya proyek itu), jalankan `claude -p`, lalu cabut
// token apa pun hasilnya. Dipakai pesan_dashboard (proyek baru) dan ubah_proyek_rakit (proyek yang sudah ada). Token pekerja
// hanya lewat server ini dan berkas MCP privat runner; tidak pernah sampai ke model Atziluth.

/**
 * @param {object} o
 * @param {ReturnType<typeof import('../yetzirah.js').buatYetzirah>} o.yetzirah
 * @param {string} o.url        alamat dasar Rakit
 * @param {string} o.token      token pribadi Rakit (untuk menerbitkan/mencabut token pekerja)
 * @param {string | null} [o.modeWajib]
 * @param {typeof fetch} [o.fetchFn]
 */
export function buatPekerjaYetzirah({ yetzirah, url, token, modeWajib = null, fetchFn = globalThis.fetch }) {
  const asal = new URL(url).origin;
  return {
    /**
     * @param {{ proyek: number, tugas: string, sinyal?: AbortSignal, kabar?: (judul: string) => void }} p
     * @returns {Promise<{ ok: true, hasil: { ringkasan: string, halaman: { nama: string, tujuan: string }[], catatan?: string | null }, biayaUsd: number | null } | { ok: false, galat: string, tahap: 'token' | 'yetzirah' }>}
     */
    async kerjakan({ proyek, tugas, sinyal, kabar = () => {} }) {
      /** @type {any} */ let pekerja;
      try {
        const r = await fetchFn(`${asal}/api/rakit/saya/proyek/${proyek}/pekerja`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal: sinyal });
        if (modeWajib && r.headers.get('x-mode-data') !== modeWajib) { await r.body?.cancel().catch(() => {}); return { ok: false, tahap: 'token', galat: 'Rakit tidak menyatakan data dummy, jadi Yetzirah tidak dijalankan.' }; }
        const j = /** @type {any} */ (await r.json().catch(() => null));
        pekerja = j?.data;
        if (!r.ok || !pekerja?.token) return { ok: false, tahap: 'token', galat: `Rakit tidak menerbitkan token pekerja untuk Yetzirah${j?.error ? `: ${String(j.error).slice(0, 200)}` : '.'}` };
      } catch {
        if (sinyal?.aborted) return { ok: false, tahap: 'token', galat: 'Dihentikan.' };
        return { ok: false, tahap: 'token', galat: 'Rakit tidak terjangkau saat menyiapkan Yetzirah.' };
      }
      kabar('Menyerahkan ke Yetzirah');
      try {
        const h = await yetzirah.jalankan({ tugas, mcp: { url: pekerja.mcp, token: pekerja.token }, sinyal, padaLangkah: kabar });
        // Biaya dan durasi hanya ke log server (tidak ke model atau layar lihat).
        console.log(`[yetzirah] proyek ${proyek}: ${h.ok ? 'selesai' : `gagal (${h.galat})`}${h.biayaUsd != null ? `, biaya ${h.biayaUsd.toFixed(3)} USD` : ''}${h.ok ? `, ${Math.round(h.durasiMs / 1000)} detik, ${h.giliran ?? '?'} giliran` : ''}`);
        if (!h.ok) return { ok: false, tahap: 'yetzirah', galat: h.galat };
        return { ok: true, hasil: h.hasil, biayaUsd: h.biayaUsd };
      } finally {
        // Token pekerja dicabut apa pun hasilnya.
        await fetchFn(`${asal}/api/rakit/saya/proyek/${proyek}/pekerja?token=${encodeURIComponent(String(pekerja.id))}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).then((r) => r.body?.cancel()).catch(() => {});
      }
    },
  };
}

/** Alasan gagal singkat untuk jejak HP. @param {string} galat */
export const ringkasGagal = (galat) => `Yetzirah gagal: ${galat.replace(/^Yetzirah /, '').slice(0, 60)}`;
