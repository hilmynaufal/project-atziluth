// Perintah suara dari HP lewat Web Speech API bawaan peramban (SpeechRecognition). Tanpa server dan tanpa kunci.
// Catatan privasi: di Chrome/Android, audio dikirim ke layanan pengenalan suara Google; di Safari ke Apple. Teks hasilnya
// baru kita pakai. Mikrofon hanya aktif sejak tombol diketuk sampai selesai bicara atau diketuk lagi.
//
// Logika dipisah dari tampilan (buatPengenal) supaya bisa diuji tanpa peramban.

/** @typedef {{ start: () => void, stop: () => void, abort: () => void, lang: string, interimResults: boolean, continuous: boolean, maxAlternatives: number, onresult: ((e: any) => void) | null, onerror: ((e: any) => void) | null, onend: (() => void) | null, onstart: (() => void) | null }} PengenalSuara */

/** Pesan galat yang ramah untuk kode galat SpeechRecognition. @param {string} kode @param {boolean} aman */
export function pesanGalatSuara(kode, aman) {
  switch (kode) {
    case 'not-allowed': case 'service-not-allowed':
      return aman ? 'Izin mikrofon ditolak. Izinkan mikrofon untuk situs ini di pengaturan peramban.' : 'Mikrofon butuh sambungan aman (HTTPS atau localhost). Buka aplikasi lewat alamat https, mis. dengan tailscale serve.';
    case 'no-speech': return 'Tidak ada suara terdengar. Coba lagi lebih dekat ke mikrofon.';
    case 'audio-capture': return 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.';
    case 'network': return 'Pengenalan suara butuh internet dan gagal terhubung.';
    case 'language-not-supported': return 'Bahasa Indonesia belum didukung pengenalan suara di perangkat ini.';
    case 'aborted': return '';
    default: return 'Pengenalan suara gagal. Coba lagi.';
  }
}

/** Konstruktor SpeechRecognition bila peramban punya. @param {any} [dunia] */
export function cariPengenal(dunia = globalThis) {
  return dunia?.SpeechRecognition ?? dunia?.webkitSpeechRecognition ?? null;
}

/**
 * @param {object} o
 * @param {new () => PengenalSuara} o.Pengenal
 * @param {string} [o.bahasa]
 * @param {boolean} [o.aman]                  konteks aman (untuk pesan galat)
 * @param {(teks: string, final: boolean) => void} o.padaTeks   dipanggil terus selama bicara (sementara) dan sekali saat final
 * @param {(hasil: { teks: string, galat: string | null }) => void} o.padaSelesai
 * @param {() => void} [o.padaMulai]
 */
export function buatPengenal({ Pengenal, bahasa = 'id-ID', aman = true, padaTeks, padaSelesai, padaMulai }) {
  /** @type {PengenalSuara | null} */ let r = null;
  let teksAkhir = '';
  /** @type {string | null} */ let galat = null;
  let selesai = false;

  function mulai() {
    if (r) return;
    const p = new Pengenal();
    r = p; teksAkhir = ''; galat = null; selesai = false;
    p.lang = bahasa; p.interimResults = true; p.continuous = false; p.maxAlternatives = 1;
    p.onstart = () => padaMulai?.();
    p.onresult = (e) => {
      let tetap = '', sementara = '';
      for (let i = 0; i < e.results.length; i++) {
        const h = e.results[i];
        const t = String(h?.[0]?.transcript ?? '');
        if (h.isFinal) tetap += t; else sementara += t;
      }
      teksAkhir = tetap.trim();
      padaTeks((tetap + sementara).trim(), sementara === '' && tetap !== '');
    };
    p.onerror = (e) => { const g = pesanGalatSuara(String(e?.error ?? ''), aman); if (g) galat = g; };
    p.onend = () => {
      if (selesai) return;
      selesai = true; r = null;
      padaSelesai({ teks: teksAkhir, galat: teksAkhir ? null : galat });
    };
    try { p.start(); } catch { selesai = true; r = null; padaSelesai({ teks: '', galat: 'Pengenalan suara tidak bisa dimulai. Coba lagi.' }); }
  }

  /** Berhenti mendengar; hasil yang sudah ada tetap dipakai (onend menyusul). */
  function henti() { try { r?.stop(); } catch { /* sudah berhenti */ } }
  /** Membatalkan tanpa memakai hasil. */
  function batal() { const p = r; if (!p) return; selesai = true; r = null; try { p.abort(); } catch { /* sudah berhenti */ } }

  return { mulai, henti, batal, mendengar: () => r !== null };
}
