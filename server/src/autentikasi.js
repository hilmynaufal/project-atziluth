// Autentikasi perangkat: kode pairing sekali pakai, token perangkat, dan pengaturan server.
// Token dan kode TIDAK disimpan polos, hanya hash SHA-256-nya. Keduanya acak berentropi tinggi,
// jadi hash cepat sudah cukup (berbeda dengan kata sandi buatan manusia).
import { createHash, randomBytes, randomInt } from 'node:crypto';

export const LINGKUP = /** @type {const} */ (['kendali', 'lihat']);
/** @typedef {'kendali' | 'lihat'} Lingkup */
/** @typedef {{ id: string, nama: string, lingkup: Lingkup }} Perangkat */

export const MASA_KODE_MS = 5 * 60 * 1000;
const MASA_CATAT_PAKAI_MS = 60 * 1000;
// Tanpa huruf dan angka yang mudah tertukar (I, L, O, 0, 1).
const ALFABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PANJANG_KODE = 8;
const PANJANG_TOKEN_MAKS = 200;

const hash = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex');
const normalKode = (/** @type {string} */ k) => k.toUpperCase().replace(/[^A-Z0-9]/g, '');

export class Autentikasi {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {() => Date} [jam]
   */
  constructor(db, jam = () => new Date()) {
    this.jam = jam;
    db.exec(`
      CREATE TABLE IF NOT EXISTS perangkat (
        id         TEXT PRIMARY KEY,
        nama       TEXT NOT NULL,
        lingkup    TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        dibuat     TEXT NOT NULL,
        terakhir   TEXT,
        dicabut    TEXT
      );
      CREATE TABLE IF NOT EXISTS kode_pairing (
        kode_hash   TEXT PRIMARY KEY,
        lingkup     TEXT NOT NULL,
        kedaluwarsa TEXT NOT NULL,
        terpakai    INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS pengaturan (
        kunci TEXT PRIMARY KEY,
        nilai TEXT NOT NULL
      );
    `);
    this.sisipKode = db.prepare('INSERT INTO kode_pairing (kode_hash, lingkup, kedaluwarsa) VALUES (?, ?, ?)');
    // Pemakaian kode bersifat atomik: hanya satu penukar yang berhasil.
    this.pakaiKode = db.prepare('UPDATE kode_pairing SET terpakai = 1 WHERE kode_hash = ? AND terpakai = 0 AND kedaluwarsa > ? RETURNING lingkup');
    this.sisipPerangkat = db.prepare('INSERT INTO perangkat (id, nama, lingkup, token_hash, dibuat) VALUES (?, ?, ?, ?, ?)');
    this.pilihToken = db.prepare('SELECT id, nama, lingkup, terakhir FROM perangkat WHERE token_hash = ? AND dicabut IS NULL');
    this.pilihId = db.prepare('SELECT id, nama, lingkup FROM perangkat WHERE id = ? AND dicabut IS NULL');
    this.catatPakai = db.prepare('UPDATE perangkat SET terakhir = ? WHERE id = ?');
    this.pilihSemua = db.prepare('SELECT id, nama, lingkup, dibuat, terakhir, dicabut FROM perangkat ORDER BY dibuat');
    this.cabutId = db.prepare('UPDATE perangkat SET dicabut = ? WHERE id = ? AND dicabut IS NULL');
    this.gantiNamaLihat = db.prepare("UPDATE perangkat SET nama = ? WHERE id = ? AND lingkup = 'lihat' AND dicabut IS NULL");
    this.hitungAktif = db.prepare('SELECT COUNT(*) AS n FROM perangkat WHERE dicabut IS NULL');
    this.hitungKode = db.prepare('SELECT COUNT(*) AS n FROM kode_pairing WHERE terpakai = 0 AND kedaluwarsa > ?');
    this.ambilPengaturan = db.prepare('SELECT nilai FROM pengaturan WHERE kunci = ?');
    this.simpanPengaturan = db.prepare('INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai');
  }

  /**
   * Membuat kode pairing sekali pakai. Kode polos hanya dikembalikan di sini.
   * @param {Lingkup} [lingkup]
   * @returns {{ kode: string, lingkup: Lingkup, kedaluwarsa: string }}
   */
  buatKode(lingkup = 'kendali') {
    if (!LINGKUP.includes(lingkup)) throw new Error(`lingkup tidak dikenal: ${lingkup}`);
    let mentah = '';
    for (let i = 0; i < PANJANG_KODE; i++) mentah += ALFABET[randomInt(ALFABET.length)];
    const kedaluwarsa = new Date(this.jam().getTime() + MASA_KODE_MS).toISOString();
    this.sisipKode.run(hash(mentah), lingkup, kedaluwarsa);
    return { kode: `${mentah.slice(0, 4)}-${mentah.slice(4)}`, lingkup, kedaluwarsa };
  }

  /**
   * Menukar kode pairing dengan token perangkat. Mengembalikan null bila kode tidak sah,
   * kedaluwarsa, atau sudah dipakai. Token polos hanya dikembalikan di sini.
   * @param {string} kode
   * @param {string} nama
   * @returns {{ token: string, perangkat: Perangkat } | null}
   */
  tukarKode(kode, nama) {
    const mentah = normalKode(kode);
    if (mentah.length !== PANJANG_KODE) return null;
    const baris = /** @type {{ lingkup: Lingkup } | undefined} */ (this.pakaiKode.get(hash(mentah), this.jam().toISOString()));
    if (!baris) return null;
    const token = 'atz_' + randomBytes(32).toString('base64url');
    const id = 'dev_' + randomBytes(6).toString('hex');
    this.sisipPerangkat.run(id, nama, baris.lingkup, hash(token), this.jam().toISOString());
    return { token, perangkat: { id, nama, lingkup: baris.lingkup } };
  }

  /**
   * @param {string | undefined} token
   * @returns {Perangkat | null}
   */
  cariToken(token) {
    if (!token || token.length > PANJANG_TOKEN_MAKS) return null;
    const b = /** @type {{ id: string, nama: string, lingkup: Lingkup, terakhir: string | null } | undefined} */ (this.pilihToken.get(hash(token)));
    if (!b) return null;
    const sekarang = this.jam();
    if (!b.terakhir || sekarang.getTime() - Date.parse(b.terakhir) > MASA_CATAT_PAKAI_MS) this.catatPakai.run(sekarang.toISOString(), b.id);
    return { id: b.id, nama: b.nama, lingkup: b.lingkup };
  }

  /** @param {string} id @returns {Perangkat | null} */
  cariId(id) { return /** @type {Perangkat | undefined} */ (this.pilihId.get(id)) ?? null; }

  masihAktif(/** @type {string} */ id) { return this.cariId(id) !== null; }

  /** @returns {{ id: string, nama: string, lingkup: Lingkup, dibuat: string, terakhir: string | null, dicabut: string | null }[]} */
  daftar() { return /** @type {any} */ (this.pilihSemua.all()); }

  /** @returns {boolean} true bila perangkat ada dan baru saja dicabut */
  cabut(/** @type {string} */ id) { return Number(this.cabutId.run(this.jam().toISOString(), id).changes) > 0; }

  /** Mengganti nama layar laptop (perangkat `lihat`). @returns {boolean} true bila ada yang berubah */
  gantiNama(/** @type {string} */ id, /** @type {string} */ nama) { return Number(this.gantiNamaLihat.run(nama, id).changes) > 0; }

  adaPerangkatAktif() { return Number(/** @type {any} */ (this.hitungAktif.get()).n) > 0; }
  adaKodeAktif() { return Number(/** @type {any} */ (this.hitungKode.get(this.jam().toISOString())).n) > 0; }

  ambilPrivat() { return /** @type {any} */ (this.ambilPengaturan.get('privat'))?.nilai === '1'; }
  setPrivat(/** @type {boolean} */ nyala) { this.simpanPengaturan.run('privat', nyala ? '1' : '0'); }
}
