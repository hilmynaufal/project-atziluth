// Agen minimal (T3): satu pesan masuk, satu panggilan LLM, satu balasan. Belum ada alat.
// Seluruh kemajuan dilaporkan sebagai peristiwa sesuai kontrak aliran peristiwa.
//
// Judul tugas dan langkah sengaja generik: peristiwa tugas.* sampai ke layar eksternal, sedangkan
// isi obrolan tidak boleh sampai ke sana. Isi obrolan hanya ada di pesan.pengguna dan pesan.asisten.
import { randomBytes } from 'node:crypto';
import { GalatLlm } from './llm.js';

/** @typedef {import('./llm.js').KlienLlm} KlienLlm */
/** @typedef {import('./llm.js').PesanLlm} PesanLlm */
/** @typedef {{ id: string, kendali: AbortController, selesai?: Promise<void> }} TugasJalan */

export class GalatAgen extends Error {
  /** @param {'sibuk' | 'belum_dikonfigurasi'} kode @param {string} pesan */
  constructor(kode, pesan) {
    super(pesan);
    this.name = 'GalatAgen';
    this.kode = kode;
  }
}

/**
 * @param {object} o
 * @param {(m: { asisten: string, tugas?: string, jenis: string, data: unknown }) => unknown} o.catat
 * @param {import('./penyimpanan.js').Penyimpanan} o.penyimpanan
 * @param {KlienLlm | null} o.llm
 * @param {() => string} o.ambilPersona
 * @param {number} [o.batasRiwayat]    jumlah pesan riwayat maksimal yang dikirim ke model
 * @param {number} [o.batasKarakter]   anggaran karakter riwayat; pesan terlama dibuang lebih dulu
 * @param {string} [o.asisten]
 */
export function buatAgen({ catat, penyimpanan, llm, ambilPersona, batasRiwayat = 20, batasKarakter = 24_000, asisten = 'atz' }) {
  /** @type {TugasJalan | null} */
  let jalan = null;

  /** @returns {PesanLlm[]} */
  function susunRiwayat() {
    const semua = penyimpanan.pesanTerakhir(batasRiwayat, asisten);
    const dipilih = [];
    let total = 0;
    for (let i = semua.length - 1; i >= 0; i--) {
      const teks = String(semua[i].data?.teks ?? '');
      if (dipilih.length > 0 && total + teks.length > batasKarakter) break; // pesan terbaru selalu ikut
      total += teks.length;
      const role = /** @type {'user' | 'assistant'} */ (semua[i].jenis === 'pesan.pengguna' ? 'user' : 'assistant');
      dipilih.unshift({ role, content: teks });
    }
    return dipilih;
  }

  /** @param {string} id @param {AbortController} kendali */
  async function jalankan(id, kendali) {
    try {
      const hasil = await /** @type {KlienLlm} */ (llm).selesaikan({ sistem: ambilPersona(), pesan: susunRiwayat(), sinyal: kendali.signal });
      if (kendali.signal.aborted) return; // sudah dicatat oleh hentikan()
      catat({ asisten, tugas: id, jenis: 'pesan.asisten', data: { teks: hasil.teks } });
      catat({ asisten, tugas: id, jenis: 'tugas.selesai', data: { ringkasan: 'Balasan terkirim.' } });
    } catch (e) {
      if (kendali.signal.aborted) return;
      const kode = e instanceof GalatLlm && e.kode !== 'dihentikan' ? e.kode : 'tak_terduga';
      const pesan = e instanceof GalatLlm ? e.pesan : 'Terjadi galat tak terduga.';
      try { catat({ asisten, tugas: id, jenis: 'tugas.gagal', data: { kode, pesan } }); }
      catch (e2) { console.error('Gagal mencatat tugas.gagal:', /** @type {any} */ (e2)?.message); }
    }
  }

  return {
    /**
     * Memulai tugas obrolan. Melempar GalatAgen bila LLM belum dikonfigurasi atau sudah ada tugas berjalan.
     * @param {string} teks
     * @returns {{ tugas: string, selesai: Promise<void> }}
     */
    mulai(teks) {
      if (!llm) throw new GalatAgen('belum_dikonfigurasi', 'LLM belum dikonfigurasi: isi OPENROUTER_API_KEY dan ATZILUTH_MODEL di .env lalu mulai ulang server.');
      if (jalan) throw new GalatAgen('sibuk', 'Masih ada tugas yang berjalan.');
      const id = 'tg_' + randomBytes(5).toString('hex');
      catat({ asisten, tugas: id, jenis: 'pesan.pengguna', data: { teks } });
      catat({ asisten, tugas: id, jenis: 'tugas.mulai', data: { judul: 'Menjawab pesan', langkahTotal: 1, sumber: 'hp' } });
      catat({ asisten, tugas: id, jenis: 'langkah.mulai', data: { idx: 0, judul: 'Menyusun jawaban', fase: 'berpikir' } });
      const kendali = new AbortController();
      /** @type {TugasJalan} */
      const entri = { id, kendali };
      jalan = entri;
      const selesai = jalankan(id, kendali).finally(() => { if (jalan === entri) jalan = null; });
      entri.selesai = selesai;
      return { tugas: id, selesai };
    },

    /**
     * Menghentikan tugas yang berjalan (bila id diberikan, harus cocok).
     * @param {string} oleh
     * @param {string} [id]
     * @returns {boolean} true bila ada tugas yang dihentikan
     */
    hentikan(oleh, id) {
      if (!jalan || (id !== undefined && jalan.id !== id)) return false;
      const { id: idJalan, kendali } = jalan;
      jalan = null; // tugas baru boleh langsung dimulai
      kendali.abort();
      catat({ asisten, tugas: idJalan, jenis: 'tugas.dihentikan', data: { oleh } });
      return true;
    },

    /** Dipakai saat server dimatikan: membatalkan panggilan tanpa mencatat apa pun. */
    tutup() { jalan?.kendali.abort(); jalan = null; },

    sedangBerjalan: () => jalan?.id ?? null,
  };
}
