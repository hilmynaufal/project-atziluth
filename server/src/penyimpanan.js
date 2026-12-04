// Penyimpanan peristiwa di SQLite (node:sqlite). Hanya modul ini yang tahu tentang SQLite,
// jadi bila node:sqlite bermasalah cukup ganti isinya (misalnya ke better-sqlite3).
import { DatabaseSync } from 'node:sqlite';
import { cekMasukan } from '@atziluth/bersama/skema';

/** @typedef {import('@atziluth/bersama/reducer').Peristiwa} Peristiwa */

export class Penyimpanan {
  /** @param {string} berkas jalur berkas DB, atau ':memory:' */
  constructor(berkas = ':memory:') {
    this.db = new DatabaseSync(berkas);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS peristiwa (
        seq     INTEGER PRIMARY KEY AUTOINCREMENT,
        t       TEXT NOT NULL,
        asisten TEXT NOT NULL,
        tugas   TEXT,
        jenis   TEXT NOT NULL,
        data    TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS peristiwa_tugas ON peristiwa(tugas, seq);
    `);
    this.sisip = this.db.prepare('INSERT INTO peristiwa (t, asisten, tugas, jenis, data) VALUES (?, ?, ?, ?, ?)');
    this.pilihSejak = this.db.prepare('SELECT * FROM peristiwa WHERE seq > ? ORDER BY seq LIMIT ?');
    this.pilihDari = this.db.prepare('SELECT * FROM peristiwa WHERE seq >= ? ORDER BY seq');
    this.pilihPesan = this.db.prepare("SELECT * FROM peristiwa WHERE asisten = ? AND jenis IN ('pesan.pengguna', 'pesan.asisten') ORDER BY seq DESC LIMIT ?");
    this.pilihTerakhir = this.db.prepare('SELECT MAX(seq) AS seq FROM peristiwa');
    this.pilihMulaiTerakhir = this.db.prepare("SELECT MAX(seq) AS seq FROM peristiwa WHERE jenis = 'tugas.mulai'");
  }

  /**
   * Memvalidasi lalu menyimpan satu peristiwa; mengembalikan amplop lengkap (dengan seq dan t).
   * @param {{ asisten: string, tugas?: string, jenis: string, data: unknown }} masukan
   * @param {Date} [sekarang]
   * @returns {Peristiwa}
   */
  tambah(masukan, sekarang = new Date()) {
    const m = cekMasukan(masukan);
    const t = sekarang.toISOString();
    const r = this.sisip.run(t, m.asisten, m.tugas ?? null, m.jenis, JSON.stringify(m.data));
    return { v: 1, seq: Number(r.lastInsertRowid), t, asisten: m.asisten, ...(m.tugas ? { tugas: m.tugas } : {}), jenis: m.jenis, data: m.data };
  }

  /**
   * Peristiwa dengan seq lebih besar dari `seq`, paling banyak `batas`.
   * @param {number} seq
   * @param {number} [batas]
   * @returns {Peristiwa[]}
   */
  sejak(seq, batas = 500) { return this.pilihSejak.all(seq, batas).map(baris); }

  /**
   * Pesan obrolan terakhir (pengguna dan asisten), dari yang terlama ke yang terbaru.
   * @param {number} n
   * @param {string} [asisten]
   * @returns {Peristiwa[]}
   */
  pesanTerakhir(n, asisten = 'atz') {
    return this.pilihPesan.all(asisten, n).map(baris).reverse();
  }

  /**
   * Peristiwa alat dan akhir tugas untuk beberapa tugas (urut seq), untuk menyusun catatan tugas yang tidak selesai.
   * @param {string[]} ids @returns {Peristiwa[]}
   */
  peristiwaTugas(ids) {
    if (!ids.length) return [];
    const tanda = ids.map(() => '?').join(', ');
    return this.db
      .prepare(`SELECT * FROM peristiwa WHERE tugas IN (${tanda}) AND jenis IN ('alat.panggil', 'alat.hasil', 'tugas.gagal', 'tugas.dihentikan', 'tugas.selesai') ORDER BY seq`)
      .all(...ids)
      .map(baris);
  }

  /** Menghapus pesan obrolan (pengguna dan asisten) milik satu asisten. Peristiwa tugas dan izin tidak disentuh. @param {string} asisten @returns {number} jumlah baris dihapus */
  hapusPesan(asisten) {
    const r = this.db.prepare("DELETE FROM peristiwa WHERE asisten = ? AND jenis IN ('pesan.pengguna', 'pesan.asisten')").run(asisten);
    return Number(r.changes);
  }

  /** Salinan utuh DB ke berkas lain (sebelum menghapus sesuatu). @param {string} tujuan */
  cadangkan(tujuan) { this.db.exec(`VACUUM INTO '${tujuan.replace(/'/g, "''")}'`); }

  /** Seq peristiwa terakhir (0 bila kosong). */
  seqTerakhir() { return Number(this.pilihTerakhir.get()?.seq ?? 0); }

  /** Peristiwa sejak `tugas.mulai` terakhir; untuk membangun ulang keadaan saat server menyala. */
  dariTugasTerakhir() {
    const awal = this.pilihMulaiTerakhir.get()?.seq;
    return awal == null ? [] : this.pilihDari.all(awal).map(baris);
  }

  tutup() { this.db.close(); }
}

/** @param {Record<string, any>} b */
function baris(b) {
  return { v: 1, seq: Number(b.seq), t: b.t, asisten: b.asisten, ...(b.tugas ? { tugas: b.tugas } : {}), jenis: b.jenis, data: JSON.parse(b.data) };
}
