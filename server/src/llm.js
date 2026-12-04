// Lapisan penyedia LLM. Agen hanya mengenal `selesaikan(...)`, jadi mengganti penyedia
// cukup dengan menulis klien lain yang punya bentuk yang sama.
//
// OpenRouter memakai antarmuka yang kompatibel dengan OpenAI:
//   POST {baseUrl}/chat/completions, header Authorization: Bearer <kunci>,
//   isi { model, messages, max_tokens }, balasan choices[0].message.content.

// Pemanggilan alat memakai bentuk OpenAI: permintaan membawa `tools`, balasan model dapat berisi
// `tool_calls`, dan hasil alat dikembalikan sebagai pesan `role: 'tool'`.

/** @typedef {{ id: string, nama: string, argumenMentah: string }} PanggilanAlat  argumen berupa teks JSON dari model; belum tentu sah */
/** @typedef {{ id: string, type: 'function', function: { name: string, arguments: string } }} PanggilanOpenAi */
/** @typedef {{ role: 'user', content: string | ({ type: 'text', text: string } | { type: 'image_url', image_url: { url: string } })[] } | { role: 'assistant', content: string | null, tool_calls?: PanggilanOpenAi[] } | { role: 'tool', tool_call_id: string, content: string }} PesanLlm */
/** @typedef {{ teks: string, panggilan: PanggilanAlat[], pemakaian: { masuk: number, keluar: number } | null }} HasilLlm  `teks` boleh kosong bila ada `panggilan` */
/** @typedef {{ selesaikan: (a: { sistem: string, pesan: PesanLlm[], alat?: object[], sinyal?: AbortSignal }) => Promise<HasilLlm> }} KlienLlm */

/** Galat dari penyedia. `pesan` selalu aman ditampilkan: tanpa kunci dan tanpa isi percakapan. */
export class GalatLlm extends Error {
  /** @param {'koneksi' | 'tak_terduga' | 'dihentikan'} kode @param {string} pesan */
  constructor(kode, pesan) {
    super(pesan);
    this.name = 'GalatLlm';
    this.kode = kode;
    this.pesan = pesan;
  }
}

/** Pesan hanya diturunkan dari kode status, tidak pernah dari isi balasan penyedia. */
function pesanStatus(/** @type {number} */ status) {
  /** @type {Record<number, string>} */
  const tetap = {
    400: 'Permintaan ditolak penyedia (periksa nama model).',
    401: 'Kunci OpenRouter ditolak.',
    402: 'Saldo OpenRouter tidak cukup.',
    403: 'Akses ditolak oleh penyedia.',
    404: 'Model tidak ditemukan.',
    408: 'Penyedia tidak menjawab tepat waktu.',
    429: 'Terkena batas laju, coba lagi sebentar.',
  };
  if (tetap[status]) return tetap[status];
  if (status >= 500) return 'Penyedia model sedang bermasalah.';
  return `Penyedia membalas dengan status ${status}.`;
}

/** @param {any} e @param {AbortSignal | undefined} sinyal */
function galatJaringan(e, sinyal) {
  if (sinyal?.aborted) return new GalatLlm('dihentikan', 'Dihentikan.');
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return new GalatLlm('koneksi', 'Penyedia tidak menjawab tepat waktu.');
  return new GalatLlm('koneksi', 'Tidak dapat terhubung ke OpenRouter.');
}

/**
 * @param {object} opsi
 * @param {string} opsi.kunci
 * @param {string} opsi.model
 * @param {string} [opsi.baseUrl]
 * @param {number} [opsi.timeoutMs]
 * @param {number} [opsi.maksToken]
 * @param {typeof fetch} [opsi.fetchFn]   bisa diganti saat uji
 * @returns {KlienLlm}
 */
export function buatKlienOpenRouter({ kunci, model, baseUrl = 'https://openrouter.ai/api/v1', timeoutMs = 60_000, maksToken = 1024, fetchFn = globalThis.fetch }) {
  if (!kunci?.trim()) throw new Error('OPENROUTER_API_KEY kosong');
  if (!model?.trim()) throw new Error('ATZILUTH_MODEL kosong');
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

  return {
    async selesaikan({ sistem, pesan, alat, sinyal }) {
      const batasWaktu = AbortSignal.timeout(timeoutMs);
      const gabung = sinyal ? AbortSignal.any([sinyal, batasWaktu]) : batasWaktu;

      let res;
      try {
        res = await fetchFn(url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${kunci}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages: [{ role: 'system', content: sistem }, ...pesan], max_tokens: maksToken, ...(alat?.length ? { tools: alat } : {}) }),
          signal: gabung,
        });
      } catch (e) { throw galatJaringan(e, sinyal); }

      if (!res.ok) {
        try { await res.body?.cancel(); } catch { /* abaikan */ }
        throw new GalatLlm('tak_terduga', pesanStatus(res.status));
      }

      /** @type {any} */
      let json;
      try { json = await res.json(); }
      catch (e) {
        const nama = /** @type {any} */ (e)?.name;
        if (sinyal?.aborted || nama === 'TimeoutError' || nama === 'AbortError') throw galatJaringan(e, sinyal);
        throw new GalatLlm('tak_terduga', 'Balasan penyedia bukan JSON yang sah.');
      }

      // OpenRouter kadang membalas 200 dengan isi { error } bila penyedia di baliknya gagal.
      if (json?.error) throw new GalatLlm('tak_terduga', 'Penyedia melaporkan galat.');
      const pesanModel = json?.choices?.[0]?.message;
      const teks = typeof pesanModel?.content === 'string' ? pesanModel.content.trim() : '';
      const mentah = Array.isArray(pesanModel?.tool_calls) ? pesanModel.tool_calls : [];
      /** @type {PanggilanAlat[]} */
      const panggilan = mentah
        .filter((/** @type {any} */ p) => p && typeof p === 'object' && p.function && typeof p.function.name === 'string')
        .map((/** @type {any} */ p, /** @type {number} */ i) => ({
          id: typeof p.id === 'string' && p.id ? p.id : `panggil_${i}`,
          nama: p.function.name,
          argumenMentah: typeof p.function.arguments === 'string' ? p.function.arguments : JSON.stringify(p.function.arguments ?? {}),
        }));
      if (!teks && !panggilan.length) {
        // Terpotong batas token (mis. saat menulis kode halaman yang panjang): sebutkan penyebabnya, bukan "kosong".
        if (json?.choices?.[0]?.finish_reason === 'length') throw new GalatLlm('tak_terduga', 'Balasan model terpotong karena batas token (ATZILUTH_MAKS_TOKEN).');
        throw new GalatLlm('tak_terduga', 'Balasan kosong dari model.');
      }
      const u = json.usage;
      return { teks, panggilan, pemakaian: u ? { masuk: Number(u.prompt_tokens) || 0, keluar: Number(u.completion_tokens) || 0 } : null };
    },
  };
}
