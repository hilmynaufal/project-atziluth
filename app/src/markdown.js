// Render Markdown untuk balasan asisten, TANPA innerHTML: teks diurai menjadi pohon sederhana lalu dibuat menjadi elemen Preact.
// Jadi HTML mentah dalam teks (mis. <script> atau <img onerror>) selalu tampil sebagai teks biasa. Hanya tautan http/https yang
// dijadikan tautan; gambar tidak dimuat (mencegah pelacak) dan tampil sebagai tautan. Balasan bisa memuat isi halaman web yang
// tidak tepercaya, jadi keamanan lebih penting daripada kelengkapan sintaks.
import { h } from 'preact';

/** @typedef {{ t: 'teks', v: string } | { t: 'kode', v: string } | { t: 'tebal' | 'miring' | 'coret', c: Inline[] } | { t: 'tautan', href: string, c: Inline[] } | { t: 'br' }} Inline */
/** @typedef {{ t: 'p', c: Inline[] } | { t: 'h', n: number, c: Inline[] } | { t: 'kode', bahasa: string, v: string } | { t: 'ul' | 'ol', mulai?: number, item: Blok[][] } | { t: 'kutip', c: Blok[] } | { t: 'hr' } | { t: 'tabel', kepala: Inline[][], baris: Inline[][][] }} Blok */

const MAKS_KEDALAMAN = 6;

/** Tautan yang boleh diklik: hanya http(s). @param {string} href */
export function hrefAman(href) {
  try { const u = new URL(href.trim()); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; }
}

/** @param {string} s @returns {Inline[]} */
export function inline(s, kedalaman = 0) {
  /** @type {Inline[]} */ const hasil = [];
  let buf = '';
  const taruh = () => { if (buf) { hasil.push({ t: 'teks', v: buf }); buf = ''; } };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length && /[\\`*_{}[\]()#+\-.!~|>]/.test(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
    if (c === '`') {
      const n = (s.slice(i).match(/^`+/) ?? [''])[0].length;
      const tutup = s.indexOf('`'.repeat(n), i + n);
      if (tutup > i + n) { taruh(); hasil.push({ t: 'kode', v: s.slice(i + n, tutup).trim() }); i = tutup + n; continue; }
    }
    if (kedalaman < MAKS_KEDALAMAN) {
      let m;
      if ((c === '*' || c === '_') && s[i + 1] === c && (m = s.slice(i + 2).match(c === '*' ? /^([^*]+?)\*\*/ : /^([^_]+?)__/)) && !/^\s/.test(m[1])) { taruh(); hasil.push({ t: 'tebal', c: inline(m[1], kedalaman + 1) }); i += 2 + m[0].length; continue; }
      if (c === '~' && s[i + 1] === '~' && (m = s.slice(i + 2).match(/^([^~]+?)~~/))) { taruh(); hasil.push({ t: 'coret', c: inline(m[1], kedalaman + 1) }); i += 2 + m[0].length; continue; }
      if (c === '*' && s[i + 1] !== '*' && s[i + 1] !== ' ' && (m = s.slice(i + 1).match(/^([^*\n]+?)\*(?!\*)/)) && !/\s$/.test(m[1])) { taruh(); hasil.push({ t: 'miring', c: inline(m[1], kedalaman + 1) }); i += 1 + m[0].length; continue; }
      // garis bawah hanya di batas kata, supaya snake_case tidak berubah menjadi miring
      if (c === '_' && s[i + 1] !== '_' && s[i + 1] !== ' ' && !/\w/.test(s[i - 1] ?? ' ') && (m = s.slice(i + 1).match(/^([^_\n]+?)_(?![\w_])/)) && !/\s$/.test(m[1])) { taruh(); hasil.push({ t: 'miring', c: inline(m[1], kedalaman + 1) }); i += 1 + m[0].length; continue; }
      if ((c === '[' || (c === '!' && s[i + 1] === '[')) && (m = s.slice(c === '!' ? i + 1 : i).match(/^\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/))) {
        const aman = hrefAman(m[2]);
        taruh();
        if (aman && c === '[') hasil.push({ t: 'tautan', href: aman, c: inline(m[1] || m[2], kedalaman + 1) });
        else hasil.push({ t: 'teks', v: c === '!' ? `[gambar: ${m[1] || m[2]}]` : m[1] }); // gambar dan tautan berbahaya tidak diaktifkan
        i += (c === '!' ? 1 : 0) + m[0].length; continue;
      }
      if (c === 'h' && (m = s.slice(i).match(/^https?:\/\/[^\s<>()]+/)) && !/\w/.test(s[i - 1] ?? ' ')) {
        const mentah = m[0].replace(/[.,;:!?'"\])}]+$/, '');
        const aman = hrefAman(mentah);
        if (aman) { taruh(); hasil.push({ t: 'tautan', href: aman, c: [{ t: 'teks', v: mentah }] }); i += mentah.length; continue; }
      }
    }
    if (c === '\n') { taruh(); hasil.push({ t: 'br' }); i++; continue; }
    buf += c; i++;
  }
  taruh();
  return hasil;
}

const POLA = {
  pagar: /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/,
  judul: /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
  garis: /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/,
  kutip: /^ {0,3}>\s?(.*)$/,
  ul: /^( *)[-*+]\s+(.*)$/,
  ol: /^( *)(\d{1,9})[.)]\s+(.*)$/,
  barisTabel: /^\s*\|?.*\|.*$/,
  pemisahTabel: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/,
};

/** @param {string} baris @returns {string[]} */
const selTabel = (baris) => baris.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((x) => x.trim().replace(/\\\|/g, '|'));

/** @param {string} teks @returns {Blok[]} */
export function urai(teks, kedalaman = 0) {
  const baris = String(teks ?? '').replace(/\r\n?/g, '\n').split('\n');
  /** @type {Blok[]} */ const hasil = [];
  let i = 0;
  const kosong = (/** @type {string} */ b) => b.trim() === '';
  const mulaiBlok = (/** @type {string} */ b) => POLA.pagar.test(b) || POLA.judul.test(b) || POLA.garis.test(b) || POLA.kutip.test(b) || POLA.ul.test(b) || POLA.ol.test(b);

  while (i < baris.length) {
    const b = baris[i];
    if (kosong(b)) { i++; continue; }
    let m;
    if ((m = b.match(POLA.pagar))) {
      const pagar = m[1], isi = [];
      i++;
      while (i < baris.length && !(baris[i].trim().startsWith(pagar[0].repeat(pagar.length)) && /^[`~]+\s*$/.test(baris[i].trim()))) isi.push(baris[i++]);
      i++; // pagar penutup (atau akhir teks)
      hasil.push({ t: 'kode', bahasa: m[2], v: isi.join('\n') });
      continue;
    }
    if ((m = b.match(POLA.judul))) { hasil.push({ t: 'h', n: m[1].length, c: inline(m[2]) }); i++; continue; }
    if (POLA.garis.test(b)) { hasil.push({ t: 'hr' }); i++; continue; }
    if (POLA.kutip.test(b) && kedalaman < MAKS_KEDALAMAN) {
      const isi = [];
      while (i < baris.length && POLA.kutip.test(baris[i])) isi.push(/** @type {RegExpMatchArray} */ (baris[i++].match(POLA.kutip))[1]);
      hasil.push({ t: 'kutip', c: urai(isi.join('\n'), kedalaman + 1) });
      continue;
    }
    if ((POLA.ul.test(b) || POLA.ol.test(b)) && kedalaman < MAKS_KEDALAMAN) {
      const urut = POLA.ol.test(b);
      const pola = urut ? POLA.ol : POLA.ul;
      const awal = /** @type {RegExpMatchArray} */ (b.match(pola));
      const indentAwal = awal[1].length;
      /** @type {string[][]} */ const item = [];
      while (i < baris.length) {
        const mm = baris[i].match(pola);
        if (mm && mm[1].length <= indentAwal + 1) { item.push([urut ? mm[3] : mm[2]]); i++; continue; }
        if (!item.length) break;
        // lanjutan item: baris menjorok, atau baris kosong yang diikuti baris menjorok (sub-daftar, paragraf lanjutan)
        if (kosong(baris[i])) { if (i + 1 < baris.length && /^ {2,}\S/.test(baris[i + 1])) { item.at(-1)?.push(''); i++; continue; } break; }
        if (/^ {2,}\S/.test(baris[i])) { item.at(-1)?.push(baris[i].replace(/^ {1,4}/, '')); i++; continue; }
        if (!mulaiBlok(baris[i])) { item.at(-1)?.push(baris[i]); i++; continue; } // lanjutan malas
        break;
      }
      hasil.push({ t: urut ? 'ol' : 'ul', ...(urut ? { mulai: Number(awal[2]) } : {}), item: item.map((l) => urai(l.join('\n'), kedalaman + 1)) });
      continue;
    }
    if (i + 1 < baris.length && POLA.barisTabel.test(b) && b.includes('|') && POLA.pemisahTabel.test(baris[i + 1]) && baris[i + 1].includes('-')) {
      const kepala = selTabel(b).map((x) => inline(x));
      i += 2;
      const isi = [];
      while (i < baris.length && !kosong(baris[i]) && baris[i].includes('|')) isi.push(selTabel(baris[i++]).map((x) => inline(x)));
      hasil.push({ t: 'tabel', kepala, baris: isi });
      continue;
    }
    // paragraf: sampai baris kosong atau awal blok lain
    const isi = [b]; i++;
    while (i < baris.length && !kosong(baris[i]) && !mulaiBlok(baris[i])) isi.push(baris[i++]);
    hasil.push({ t: 'p', c: inline(isi.join('\n')) });
  }
  return hasil;
}

/** @param {Inline[]} nodes @returns {any[]} */
function renderInline(nodes) {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'teks': return n.v;
      case 'br': return h('br', { key: i });
      case 'kode': return h('code', { key: i }, n.v);
      case 'tebal': return h('strong', { key: i }, renderInline(n.c));
      case 'miring': return h('em', { key: i }, renderInline(n.c));
      case 'coret': return h('del', { key: i }, renderInline(n.c));
      case 'tautan': return h('a', { key: i, href: n.href, target: '_blank', rel: 'noopener noreferrer nofollow', title: n.href }, renderInline(n.c));
      default: return null;
    }
  });
}

/** @param {Blok[]} blok @returns {any[]} */
function renderBlok(blok) {
  return blok.map((b, i) => {
    switch (b.t) {
      case 'p': return h('p', { key: i }, renderInline(b.c));
      case 'h': return h('h' + Math.min(6, b.n + 2), { key: i, class: 'md-judul' }, renderInline(b.c)); // judul dikecilkan: ini gelembung obrolan
      case 'kode': return h('pre', { key: i }, h('code', { 'data-bahasa': b.bahasa || undefined }, b.v));
      case 'hr': return h('hr', { key: i });
      case 'kutip': return h('blockquote', { key: i }, renderBlok(b.c));
      case 'ul': return h('ul', { key: i }, b.item.map((it, j) => h('li', { key: j }, renderBlok(it))));
      case 'ol': return h('ol', { key: i, ...(b.mulai && b.mulai !== 1 ? { start: b.mulai } : {}) }, b.item.map((it, j) => h('li', { key: j }, renderBlok(it))));
      case 'tabel': return h('div', { key: i, class: 'md-tabel' }, h('table', null, h('thead', null, h('tr', null, b.kepala.map((k, j) => h('th', { key: j }, renderInline(k))))), h('tbody', null, b.baris.map((r, j) => h('tr', { key: j }, r.map((s, k) => h('td', { key: k }, renderInline(s))))))));
      default: return null;
    }
  });
}

/** Komponen: menampilkan teks Markdown sebagai elemen aman. */
export function Markdown({ teks }) {
  return h('div', { class: 'md' }, renderBlok(urai(teks)));
}
