// Satu pekerjaan Yetzirah di satu proyek Rakit: terbitkan token pekerja (hanya proyek itu), jalankan `claude -p`, lalu cabut
// token apa pun hasilnya. Dipakai pesan_dashboard (proyek baru) dan ubah_proyek_rakit (proyek yang sudah ada). Token pekerja
// hanya lewat server ini dan berkas MCP privat runner; tidak pernah sampai ke model Atziluth.
//
// Jembatan pertanyaan (Y4): setelah Yetzirah memanggil rakit_tanya, server memantau pertanyaan yang menunggu di proyek itu
// (token pribadi) dan meneruskan masing-masing ke HP lewat `tanya` (izin.minta berisi pertanyaan). Jawaban dari HP dikirim
// ke Rakit; Yetzirah menerimanya dari rakit_tanya/rakit_tunggu_jawaban. Pertanyaan yang dijawab di Ruang Rakit menutup
// kartunya di HP, dan semua kartu ditutup saat pekerjaan selesai.

const JEDA_PANTAU_MS = 1500;

/**
 * @param {object} o
 * @param {ReturnType<typeof import('../yetzirah.js').buatYetzirah>} o.yetzirah
 * @param {string} o.url        alamat dasar Rakit
 * @param {string} o.token      token pribadi Rakit (untuk menerbitkan/mencabut token pekerja dan menjawab pertanyaan)
 * @param {string | null} [o.modeWajib]
 * @param {typeof fetch} [o.fetchFn]
 * @param {number} [o.jedaPantauMs]
 */
export function buatPekerjaYetzirah({ yetzirah, url, token, modeWajib = null, fetchFn = globalThis.fetch, jedaPantauMs = JEDA_PANTAU_MS }) {
  const asal = new URL(url).origin;
  const kepala = { Authorization: `Bearer ${token}` };

  /**
   * Pemantau pertanyaan satu pekerjaan. Mulai saat Yetzirah pertama kali bertanya, berhenti saat pekerjaan selesai.
   * @param {number} proyek @param {import('../agen.js').TanyaPengguna} tanya
   */
  function buatPemantau(proyek, tanya) {
    /** @type {Map<number, AbortController>} kartu HP per id pertanyaan Rakit */
    const kartu = new Map();
    let jalan = false;
    let berhenti = false;
    /** @type {ReturnType<typeof setTimeout> | null} */
    let timer = null;

    /** @param {number} pid @param {Record<string, unknown> | null} jawaban */
    async function kirim(pid, jawaban) {
      try {
        const r = await fetchFn(`${asal}/api/rakit/saya/proyek/${proyek}/pertanyaan/${pid}`, {
          method: 'POST', headers: { ...kepala, 'Content-Type': 'application/json' },
          body: JSON.stringify(jawaban ? { aksi: 'jawab', jawaban } : { aksi: 'batal' }),
        });
        const j = /** @type {any} */ (await r.json().catch(() => null));
        return r.ok ? { ok: /** @type {const} */ (true) } : { ok: /** @type {const} */ (false), galat: String(j?.error ?? `Rakit menolak jawaban (${r.status}).`).slice(0, 200) };
      } catch {
        return { ok: /** @type {const} */ (false), galat: 'Rakit tidak terjangkau.' };
      }
    }

    async function putaran() {
      if (berhenti) return;
      try {
        const r = await fetchFn(`${asal}/api/rakit/saya/proyek/${proyek}/pertanyaan`, { headers: kepala });
        if (modeWajib && r.headers.get('x-mode-data') !== modeWajib) { await r.body?.cancel().catch(() => {}); return; }
        const daftar = /** @type {any[]} */ ((/** @type {any} */ (await r.json().catch(() => null)))?.data ?? []);
        if (berhenti) return;
        const ada = new Set(daftar.map((q) => q.id));
        // Sudah dijawab atau dibatalkan di tempat lain (mis. Ruang Rakit): tutup kartunya.
        for (const [pid, k] of kartu) if (!ada.has(pid)) { k.abort('dijawab'); kartu.delete(pid); }
        for (const q of daftar) {
          if (kartu.has(q.id) || !Array.isArray(q.pertanyaan)) continue;
          const k = new AbortController();
          kartu.set(q.id, k);
          void tanya(
            { judul: String(q.judul || 'Yetzirah bertanya').slice(0, 120), rinci: 'Jawabanmu diteruskan ke Yetzirah di Rakit. Lewati bila tidak penting; Yetzirah memakai pilihan yang paling wajar.', pertanyaan: q.pertanyaan.map(rapikanButir) },
            { kirim: (jawaban) => kirim(q.id, jawaban), sinyal: k.signal },
          ).finally(() => { if (kartu.get(q.id) === k) kartu.delete(q.id); });
        }
      } catch { /* coba lagi di putaran berikutnya */ }
      finally { if (!berhenti) timer = setTimeout(putaran, jedaPantauMs); }
    }

    return {
      mulai() { if (!jalan) { jalan = true; void putaran(); } },
      henti() {
        berhenti = true;
        if (timer) clearTimeout(timer);
        for (const k of kartu.values()) k.abort('selesai');
        kartu.clear();
      },
    };
  }

  return {
    /**
     * @param {{ proyek: number, tugas: string, sinyal?: AbortSignal, kabar?: import('../agen.js').Kabar, tanya?: import('../agen.js').TanyaPengguna, gambar?: { mediaType: string, base64: string }[] }} p
     * @returns {Promise<{ ok: true, hasil: { ringkasan: string, halaman: { nama: string, tujuan: string }[], catatan?: string | null }, biayaUsd: number | null } | { ok: false, galat: string, tahap: 'token' | 'yetzirah' }>}
     */
    async kerjakan({ proyek, tugas, sinyal, kabar = () => {}, tanya, gambar }) {
      /** @type {any} */ let pekerja;
      try {
        const r = await fetchFn(`${asal}/api/rakit/saya/proyek/${proyek}/pekerja`, { method: 'POST', headers: kepala, signal: sinyal });
        if (modeWajib && r.headers.get('x-mode-data') !== modeWajib) { await r.body?.cancel().catch(() => {}); return { ok: false, tahap: 'token', galat: 'Rakit tidak menyatakan data dummy, jadi Yetzirah tidak dijalankan.' }; }
        const j = /** @type {any} */ (await r.json().catch(() => null));
        pekerja = j?.data;
        if (!r.ok || !pekerja?.token) return { ok: false, tahap: 'token', galat: `Rakit tidak menerbitkan token pekerja untuk Yetzirah${j?.error ? `: ${String(j.error).slice(0, 200)}` : '.'}` };
      } catch {
        if (sinyal?.aborted) return { ok: false, tahap: 'token', galat: 'Dihentikan.' };
        return { ok: false, tahap: 'token', galat: 'Rakit tidak terjangkau saat menyiapkan Yetzirah.' };
      }
      const pemantau = tanya ? buatPemantau(proyek, tanya) : null;
      kabar('Menyerahkan ke Yetzirah');
      try {
        const h = await yetzirah.jalankan({
          tugas, gambar, mcp: { url: pekerja.mcp, token: pekerja.token }, sinyal, padaLangkah: kabar,
          padaAlat: (nama) => { if (nama === 'rakit_tanya' || nama === 'rakit_tunggu_jawaban') pemantau?.mulai(); },
        });
        // Biaya dan durasi hanya ke log server (tidak ke model atau layar lihat).
        console.log(`[yetzirah] proyek ${proyek}: ${h.ok ? 'selesai' : `gagal (${h.galat})`}${h.biayaUsd != null ? `, biaya ${h.biayaUsd.toFixed(3)} USD` : ''}${h.ok ? `, ${Math.round(h.durasiMs / 1000)} detik, ${h.giliran ?? '?'} giliran` : ''}`);
        if (!h.ok) return { ok: false, tahap: 'yetzirah', galat: h.galat };
        return { ok: true, hasil: h.hasil, biayaUsd: h.biayaUsd };
      } finally {
        pemantau?.henti();
        // Token pekerja dicabut apa pun hasilnya.
        await fetchFn(`${asal}/api/rakit/saya/proyek/${proyek}/pekerja?token=${encodeURIComponent(String(pekerja.id))}`, { method: 'DELETE', headers: kepala }).then((r) => r.body?.cancel()).catch(() => {});
      }
    },
  };
}

/**
 * Butir pertanyaan dari Rakit menjadi bentuk kontrak (bersama/skema.mjs BUTIR): teks dipotong, pilihan tanpa pratinjau.
 * @param {any} b @returns {import('../agen.js').ButirTanya}
 */
function rapikanButir(b) {
  const jenis = b?.jenis === 'ganda' || b?.jenis === 'teks' ? b.jenis : 'tunggal';
  return {
    kode: String(b?.kode ?? 'p1').slice(0, 40),
    teks: String(b?.teks ?? '').slice(0, 300) || 'Pertanyaan',
    jenis,
    ...(jenis !== 'teks' && Array.isArray(b?.pilihan) ? { pilihan: b.pilihan.slice(0, 6).map((/** @type {any} */ o) => ({ nilai: String(o?.nilai ?? o?.label ?? '').slice(0, 60) || '?', label: String(o?.label ?? o?.nilai ?? '').slice(0, 120) || '?', ...(o?.keterangan ? { keterangan: String(o.keterangan).slice(0, 200) } : {}) })) } : {}),
    wajib: b?.wajib !== false,
    bolehLain: Boolean(b?.bolehLain),
  };
}

/** Alasan gagal singkat untuk jejak HP. @param {string} galat */
export const ringkasGagal = (galat) => `Yetzirah gagal: ${galat.replace(/^Yetzirah /, '').slice(0, 60)}`;
