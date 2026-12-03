// Pemindai dan penilai elemen halaman, dipakai bersama oleh browser terisolasi (server) dan jendela presentasi (klien desktop).
// pindaiElemen dan pindaiFokus dijalankan DI DALAM halaman web, jadi harus mandiri (tanpa rujukan ke luar fungsi).
// Penilaian risiko (nilaiElemen) selalu dilakukan di server; klien desktop hanya melaksanakan.

export const POLA_SENSITIF = /pass(word)?|sandi|passwd|\bpin\b|\botp\b|one-?time|verifikasi|\bcvv\b|\bcvc\b|\bcard\b|kartu|credit|kredit|\biban\b|rekening|\bssn\b|\bnik\b|secret|token|api[-_ ]?key|\b2fa\b|\bmfa\b/i;
export const POLA_BERISIKO = /bayar|\bpay\b|payment|checkout|\bbeli\b|\bbuy\b|purchase|\border\b|pesan sekarang|hapus|delete|remove|kirim|\bsend\b|submit|\bpost\b|publish|unggah|upload|transfer|konfirmasi|confirm|setuju|\bagree\b|\baccept\b|terima|log ?out|keluar|sign ?(in|up|out)|log ?in|\bmasuk\b|daftar|register|unduh|download|berlangganan|subscribe|\bfollow\b|ikuti|simpan|\bsave\b|\bapply\b|lamar/i;

/**
 * Elemen yang dipindai di halaman (dijalankan DI DALAM halaman, jadi harus mandiri). Memberi tiap elemen
 * interaktif yang terlihat atribut data-atz-ref (e1, e2, ...) dan mengembalikan keterangannya.
 * @param {number} maks
 */
export function pindaiElemen(maks) {
  document.querySelectorAll('[data-atz-ref]').forEach((el) => el.removeAttribute('data-atz-ref'));
  const sel = 'a[href], button, input, select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=radio], [role=switch], [role=option], [contenteditable=""], [contenteditable=true]';
  const hasil = [];
  const vh = window.innerHeight, vw = window.innerWidth;
  for (const el0 of document.querySelectorAll(sel)) {
    const el = /** @type {any} */ (el0);
    if (hasil.length >= maks) break;
    const r = el.getBoundingClientRect();
    const gaya = getComputedStyle(el);
    if (r.width < 2 || r.height < 2 || gaya.visibility === 'hidden' || gaya.display === 'none') continue;
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'input' && el.type === 'hidden') continue;
    /** @type {string} */ const ref = 'e' + (hasil.length + 1);
    el.setAttribute('data-atz-ref', ref);
    const jenisInput = (el.getAttribute('type') || '').toLowerCase();
    const dariLabel = el.labels && el.labels.length ? Array.from(el.labels).map((l) => /** @type {any} */ (l).innerText || '').join(' ') : '';
    const dariId = (el.getAttribute('aria-labelledby') || '').split(/\s+/).map((/** @type {string} */ i) => document.getElementById(i)?.innerText || '').join(' ');
    const nilaiTombol = tag === 'input' && ['submit', 'button', 'reset'].includes(jenisInput) ? el.value : '';
    const kolomIsian = tag === 'input' || tag === 'textarea' || tag === 'select';
    const label = (el.getAttribute('aria-label') || dariLabel.trim() || dariId.trim() || (kolomIsian ? '' : el.innerText) || nilaiTombol || el.getAttribute('placeholder') || el.getAttribute('alt') || el.getAttribute('title') || el.getAttribute('name') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    hasil.push({
      ref, tag, role: el.getAttribute('role') || '', type: jenisInput, label,
      nama: ((el.getAttribute('name') || '') + ' ' + (el.id || '')).trim().slice(0, 60), placeholder: (el.getAttribute('placeholder') || '').slice(0, 60),
      autocomplete: (el.getAttribute('autocomplete') || '').toLowerCase(), href: tag === 'a' ? (el.getAttribute('href') || '').slice(0, 120) : '',
      nonaktif: !!el.disabled, tercentang: !!el.checked, ada: (tag === 'textarea' || (tag === 'input' && !['checkbox', 'radio', 'submit', 'button', 'reset', 'image', 'file', 'range', 'color', 'hidden'].includes(jenisInput))) ? String(el.value || '').length > 0 : false,
      editable: el.isContentEditable === true, adaSandi: !!el.closest?.('form')?.querySelector('input[type=password]'),
    });
  }
  return { elemen: hasil, y: Math.round(window.scrollY), tinggi: Math.round(document.documentElement.scrollHeight), vh };
}

/** Elemen yang sedang fokus (untuk memeriksa Enter/Spasi). Dijalankan di dalam halaman. */
export function pindaiFokus() {
  const el = /** @type {any} */ (document.activeElement);
  if (!el || el === document.body) return null;
  const tag = el.tagName.toLowerCase();
  const form = el.closest?.('form');
  const adaSandi = !!form?.querySelector('input[type=password]');
  return {
    tag, role: el.getAttribute('role') || '', type: (el.getAttribute('type') || '').toLowerCase(),
    label: (el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    nama: ((el.getAttribute('name') || '') + ' ' + (el.id || '')).trim().slice(0, 60), placeholder: (el.getAttribute('placeholder') || '').slice(0, 60),
    autocomplete: (el.getAttribute('autocomplete') || '').toLowerCase(), adaSandi,
  };
}

/**
 * Menilai satu elemen: kolom sensitif (tidak boleh diketik) dan aksi berisiko (butuh izin tegas).
 * @param {{ tag: string, role: string, type: string, label: string, nama: string, placeholder: string, autocomplete: string, adaSandi?: boolean, editable?: boolean }} e
 */
export function nilaiElemen(e) {
  const kolom = e.tag === 'input' || e.tag === 'textarea' || e.tag === 'select' || !!e.editable;
  const teksCiri = `${e.label} ${e.nama} ${e.placeholder} ${e.autocomplete}`;
  const sensitif = kolom && (e.type === 'password' || /cc-|password|one-time-code/.test(e.autocomplete) || POLA_SENSITIF.test(teksCiri));
  const tombol = e.tag === 'button' || e.role === 'button' || (e.tag === 'input' && (e.type === 'submit' || e.type === 'button' || e.type === 'image')) || e.tag === 'a' || e.role === 'link';
  const pengirimFormSandi = !!e.adaSandi && (e.tag === 'button' || e.type === 'submit' || e.type === 'image');
  const berisiko = (tombol && POLA_BERISIKO.test(e.label)) || pengirimFormSandi;
  const bisaKetik = (e.tag === 'textarea' || !!e.editable || (e.tag === 'input' && !['checkbox', 'radio', 'submit', 'button', 'image', 'file', 'range', 'color', 'reset', 'hidden'].includes(e.type)));
  return { sensitif, berisiko, bisaKetik };
}

export const JENIS_ELEMEN = (/** @type {any} */ e) => {
  if (e.tag === 'a' || e.role === 'link') return 'tautan';
  if (e.tag === 'button' || e.role === 'button' || e.type === 'submit' || e.type === 'button') return 'tombol';
  if (e.tag === 'select') return 'pilihan';
  if (e.type === 'checkbox' || e.role === 'checkbox' || e.role === 'switch') return 'kotak centang';
  if (e.type === 'radio' || e.role === 'radio') return 'radio';
  if (e.type === 'password') return 'kolom sandi';
  if (e.tag === 'textarea' || e.tag === 'input' || e.editable) return 'kolom teks';
  return e.role || e.tag;
};

