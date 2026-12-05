// Rekap kerja di HP: dari urutan peristiwa menjadi daftar tugas dengan linimasa (langkah, alat, izin) dan lama kerjanya.
// Murni (tanpa DOM), bisa diuji di Node. Hanya dipakai klien `kendali`, yang menerima semua isi peristiwa.

/**
 * @typedef {{ t: number, jenis: 'langkah' | 'alat', teks: string, ok?: boolean | null }} ItemLinimasa
 * @typedef {{ id: string, asisten: string, perintah: string, mulaiT: number, akhirT: number | null, hasil: 'berjalan' | 'selesai' | 'gagal' | 'dihentikan', galat?: string, izin: number, ditolak: number, alat: number, linimasa: ItemLinimasa[] }} Rekap
 */

/** Jenis peristiwa yang dibutuhkan rekap (klien hanya menyimpan ini). */
export const JENIS_REKAP = new Set(['tugas.mulai', 'pesan.pengguna', 'langkah.mulai', 'alat.panggil', 'alat.hasil', 'izin.minta', 'izin.putus', 'tugas.selesai', 'tugas.gagal', 'tugas.dihentikan']);

const MAKS_TUGAS = 30;
const MAKS_ITEM = 80;

const ms = (/** @type {unknown} */ t) => { const n = Date.parse(String(t)); return Number.isFinite(n) ? n : 0; };

/**
 * @param {any[]} peristiwa  dalam urutan seq (peristiwa tanpa seq atau tanpa tugas diabaikan)
 * @returns {Rekap[]}  terbaru dulu
 */
export function susunRekap(peristiwa) {
  /** @type {Map<string, Rekap>} */
  const per = new Map();
  /** Pesan pengguna dicatat SEBELUM tugas.mulai (urutan di agen), jadi disimpan dulu per tugas. @type {Map<string, string>} */
  const perintah = new Map();
  /** @type {Map<string, string>} panggilId -> teks item, supaya hasil menempel ke panggilan */
  const panggilan = new Map();
  for (const p of peristiwa) {
    if (!p || typeof p.seq !== 'number' || typeof p.tugas !== 'string' || !JENIS_REKAP.has(p.jenis)) continue;
    const t = ms(p.t), d = p.data ?? {};
    let r = per.get(p.tugas);
    if (p.jenis === 'pesan.pengguna' && !perintah.has(p.tugas)) perintah.set(p.tugas, String(d.teks ?? '').replace(/\s+/g, ' ').trim().slice(0, 100));
    if (p.jenis === 'tugas.mulai') {
      r = { id: p.tugas, asisten: typeof p.asisten === 'string' ? p.asisten : 'atz', perintah: perintah.get(p.tugas) ?? '', mulaiT: t, akhirT: null, hasil: 'berjalan', izin: 0, ditolak: 0, alat: 0, linimasa: [] };
      per.set(p.tugas, r);
      continue;
    }
    if (!r) continue;   // potongan riwayat yang dimulai di tengah tugas: tugas itu dilewati
    const tambah = (/** @type {ItemLinimasa} */ item) => { r.linimasa.push(item); if (r.linimasa.length > MAKS_ITEM) r.linimasa.shift(); };
    switch (p.jenis) {
      case 'pesan.pengguna': break;   // sudah ditangkap di atas (urutan nyata: sebelum tugas.mulai)
      // Langkah "berpikir" (Menyusun jawaban) terulang di tiap putaran dan tidak memberi informasi: yang ditampilkan langkah kerja.
      case 'langkah.mulai': if (d.fase !== 'berpikir') tambah({ t, jenis: 'langkah', teks: String(d.judul ?? 'Langkah') }); break;
      case 'alat.panggil': r.alat++; panggilan.set(String(d.panggilId), String(d.ringkas ?? d.alat ?? 'Alat')); tambah({ t, jenis: 'alat', teks: String(d.ringkas ?? d.alat ?? 'Alat'), ok: null }); break;
      case 'alat.hasil': {
        const item = [...r.linimasa].reverse().find((x) => x.jenis === 'alat' && x.ok === null && x.teks === panggilan.get(String(d.panggilId)));
        if (item) item.ok = Boolean(d.ok);
        break;
      }
      case 'izin.minta': r.izin++; tambah({ t, jenis: 'langkah', teks: (d.pertanyaan ? 'Pertanyaan: ' : 'Izin: ') + String(d.judul ?? '').slice(0, 80) }); break;
      case 'izin.putus': if (d.keputusan === 'tidak') r.ditolak++; break;
      case 'tugas.selesai': r.hasil = 'selesai'; r.akhirT = t; break;
      case 'tugas.gagal': r.hasil = 'gagal'; r.akhirT = t; r.galat = String(d.pesan ?? '').slice(0, 200); break;
      case 'tugas.dihentikan': r.hasil = 'dihentikan'; r.akhirT = t; break;
    }
  }
  return [...per.values()].slice(-MAKS_TUGAS).reverse();
}

/** Lama kerja dalam detik; tugas yang masih berjalan dihitung sampai `sekarang`. @param {Rekap} r @param {number} sekarang */
export const lamaDetik = (r, sekarang) => Math.max(0, Math.round(((r.akhirT ?? sekarang) - r.mulaiT) / 1000));

/** "2 mnt 05 dtk", "48 dtk". @param {number} d */
export function formatLama(d) {
  if (d < 60) return `${d} dtk`;
  const m = Math.floor(d / 60);
  return `${m} mnt ${String(d % 60).padStart(2, '0')} dtk`;
}

/** Selisih waktu item terhadap awal tugas, "+0:12". @param {Rekap} r @param {ItemLinimasa} item */
export function offsetItem(r, item) {
  const d = Math.max(0, Math.round((item.t - r.mulaiT) / 1000));
  return `+${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`;
}
