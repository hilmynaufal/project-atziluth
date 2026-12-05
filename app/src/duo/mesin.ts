/**
 * Salinan dari peminjaman-alat/components/rakit/wizard/duo/mesin.ts untuk panel kerja di layar laptop Atziluth (T2).
 * Perubahan dari aslinya: (1) WARNA diekspor supaya palet bisa diganti (tema gelap di tepi.js); (2) petaSinyal mengenal
 * rakit_impor_terapkan, rakit_ringkasan_tabel, dan rakit_baca_halaman, alat yang dipakai Yetzirah.
 * Asli: mesin panggung duo maskot k1 (Panel) dan k2 (Koding), dipindah dari prototipe
 * dashboard-pse/docs/rakit/pratinjau-rakit-wizard.html (buatDuo) dan digerakkan sinyal nyata, bukan simulasi.
 *
 * Aturan: jeda berpikir dan alat baca → k1; alat tulis → k2; hanya satu yang aktif. Sinyal yang datang beruntun
 * diantrekan (masing-masing ±2,6 dtk); bila antrean terlalu panjang (mis. tab baru kembali aktif), yang lama dilewati
 * agar panggung cepat menyusul keadaan terkini. Waktu memakai waktu nyata (dt dibatasi) karena rAF bisa tersendat.
 */

export type FaseDuo = 'menunggu' | 'tersambung' | 'membangun' | 'galat' | 'bertanya' | 'selesai'
export type SinyalDuo = { alat: string; sifat: 'baca' | 'tulis' | 'lapor' | 'tanya'; status: string; ringkasan: string | null; langkah: string | null }
export type StatusDuo = { siapa: string; kata: string; alat: string; jenis: string }
/**
 * padaStatus: teks status yang sama dengan terminal panggung, untuk tata letak yang menampilkannya sendiri.
 * bertanya 'pikir': saat agen bertanya k1 merenung (tangan di dagu, awan pikiran), bukan mengangkat papan.
 */
export type OpsiDuo = { padaStatus?: (s: StatusDuo) => void; bertanya?: 'papan' | 'pikir' }
export type Duo = { fase: (f: FaseDuo) => void; sinyal: (s: SinyalDuo, judulLangkah?: string) => void; hapus: () => void }

type Sel = string | null
type Grid = Sel[][]
type Efek = [string, number, number]
type Bingkai = { dy?: number; mata?: string; kaki?: keyof typeof KAKI; lengan?: string; benda?: string; efek?: Efek[] }
type Anim = { fps: number; bingkai: Bingkai[] }
type IdAktor = 'k1' | 'k2'
type Tempat = 'rak' | 'meja' | 'lokasiKiri' | 'lokasiKanan' | 'depanMeja'

export const WARNA: Record<string, string> = {
  '#': '#438a2a', '2': '#2b561f', d: '#1f3d15', w: '#ffffff', e: '#14201a', b: '#d9632b', B: '#a8461a', h: '#8a5a2b', H: '#5b6660',
  l: '#3d4a43', L: '#9cc7ff', p: '#fffdf5', g: '#b9c4bd', y: '#ffc93c', z: '#7f9387', q: '#1d4ed8', O: '#c9d3cc', o: '#ffffff', k: '#a87b4f', K: '#7a5634', s: '#cbeebd', r: '#be123c',
}
const W = 26, OX = 6, OY = 6
const kosong = (w: number, h: number): Grid => Array.from({ length: h }, () => Array<Sel>(w).fill(null))
const cap = (g: Grid, x: number, y: number, baris: string[]) =>
  baris.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.' && g[y + j] && x + i >= 0 && x + i < g[0].length) g[y + j][x + i] = c }))
const titik = (g: Grid, x: number, y: number, c: string) => { if (g[y] && x >= 0 && x < g[0].length) g[y][x] = c }

const KEPALA: Record<IdAktor, { warna: string; baris: string[] }> = {
  k1: { warna: '#', baris: ['##.........##', '###.......###', '#############', '#wwwwwwwwwww#', '#wwAAwwwBBww#', '#wwAAwwwBBww#', '#wwwwwewwwww#', '#wwwwwwwwwww#', '#############'] },
  k2: { warna: '2', baris: ['22.........22', '222.......222', '2222222222222', '2222222222222', '22AA22222BB22', '22AA22222BB22', '222222w222222', '222w2w2w2w222', '2222222222222', '.22222222222.'] },
}
function mataKepala(id: IdAktor, mode: string) {
  const buka = id === 'k1' ? 'e' : 'w', dasar = id === 'k1' ? 'w' : '2'
  return KEPALA[id].baris.map((r, i) => {
    if (i !== 4 && i !== 5) return r
    if (mode === 'tutup') return i === 4 ? r.replace(/AA|BB/g, dasar + dasar) : r.replace(/AA|BB/g, buka + buka)
    if (mode === 'kiri') return r.replace(/.AA/, 'AA' + dasar).replace(/.BB/, 'BB' + dasar).replace(/AA|BB/g, buka + buka)
    if (mode === 'kanan') return r.replace(/AA./, dasar + 'AA').replace(/BB./, dasar + 'BB').replace(/AA|BB/g, buka + buka)
    if (mode === 'senang') return i === 4 ? r.replace(/AA|BB/g, buka + buka) : r.replace(/AA|BB/g, dasar + dasar)
    return r.replace(/AA|BB/g, buka + buka)
  })
}
const TANGAN_KETIK = 14
const KAKI = { diri: '...dd...dd...', jalan1: '..dd.....dd..', jalan2: '....dd.dd....', duduk: '..ddd...ddd..' }

function tokoh(id: IdAktor, o: Bingkai = {}): Grid {
  const K = KEPALA[id], g = kosong(W, OY + K.baris.length + 3), x = OX, y = OY + (o.dy || 0), c = K.warna
  const kepala = mataKepala(id, o.mata || 'buka')
  cap(g, x, y, kepala)
  const yb = y + kepala.length
  cap(g, x, yb, ['..' + c.repeat(9) + '..', '..' + c.repeat(9) + '..'])
  cap(g, x, yb + 2, [KAKI[o.kaki || 'diri']])
  const L = o.lengan || 'bawah'
  const t = (pts: [number, number, string?][]) => pts.forEach(([a, b, w]) => titik(g, x + a, yb + b, w || c))
  if (L === 'bawah') t([[1, 0, 'w'], [11, 0, 'w']])
  if (L === 'ayun1') t([[1, -1, 'w'], [11, 1, 'w']])
  if (L === 'ayun2') t([[1, 1, 'w'], [11, -1, 'w']])
  if (L === 'atas') t([[-1, -8, 'w'], [-1, -7], [-1, -6], [-1, -5], [13, -8, 'w'], [13, -7], [13, -6], [13, -5]])
  if (L === 'kertas') { cap(g, x + 2, yb - 2, ['ppppppppp', 'pgggggggp', 'ppppppppp']); t([[1, -1, 'w'], [11, -1, 'w']]) }
  if (L === 'serah') { t([[1, 0, 'w'], [11, 0], [12, 0], [13, 0, 'w']]); cap(g, x + 14, yb - 2, ['pppp', 'pggp', 'pppp']) }
  if (L === 'tunjuk') t([[1, 0, 'w'], [11, -1], [12, -1], [13, -1], [14, -1, 'w']])
  if (L === 'lup1' || L === 'lup2') {
    const dy = L === 'lup2' ? -1 : 0
    t([[1, 0, 'w'], [11, 0, 'w'], [12, -1 + dy, 'h'], [13, -2 + dy, 'h']])
    cap(g, x + 13, yb - 6 + dy, ['.HH.', 'HLLH', 'HLLH', '.HH.'])
  }
  if (L === 'dagu') t([[1, 0, 'w'], [10, -1, 'w']])
  if (L === 'ketik1' || L === 'ketik2') t([[1, 0, 'w'], [11, 0], [12, -1], [13, -1], [TANGAN_KETIK, L === 'ketik1' ? -2 : -3, 'w']])
  if (L === 'palu1') { t([[1, 0, 'w'], [11, -1, 'w']]); cap(g, x + 11, y + 2, ['..HHH', '..HHH', '..h..', '.h...', 'h....']) }
  if (L === 'palu2') { t([[1, 0, 'w'], [11, 0], [12, 0, 'w']]); cap(g, x + 13, yb - 1, ['....H', 'hhhhH', '....H']) }
  if (L === 'lambai1') t([[1, 0, 'w'], [13, -4], [13, -5], [14, -6, 'w']])
  if (L === 'lambai2') t([[1, 0, 'w'], [13, -4], [14, -5], [15, -5, 'w']])
  if (L === 'garuk') t([[1, 0, 'w'], [12, -6], [12, -7], [11, -8, 'w']])
  if (o.benda === 'bata') cap(g, x - 1, y - 3, ['bbbbbbBbbbbbbbb', 'BBBBBBBBBBBBBBB', 'bbbBbbbbbbbBbbb'])
  ;(o.efek || []).forEach(([j, a, b]) => {
    if (j === 'y') cap(g, x + a, y + b, ['.y.', 'yyy', '.y.'])
    if (j === 'z') cap(g, x + a, y + b, ['zzz', '.z.', 'zzz'])
    if (j === 'o') titik(g, x + a, y + b, 'O')
    if (j === 'awan') cap(g, x + a, y + b, ['.OOOOO.', 'OoooooO', 'OoooooO', '.OOOOO.'])
    if (j === '.') titik(g, x + a, y + b, 'e')
    if (j === '?') cap(g, x + a, y + b, ['.qq.', 'q..q', '..q.', '....', '..q.'])
    if (j === 'papan') cap(g, x + a, y + b, ['KKKKKKK', 'KpqqqpK', 'KqpppqK', 'KpppqpK', 'KppqppK', 'KpppppK', 'KppqppK', 'KKKKKKK', '...h...', '...h...'])
  })
  return g
}

function gambar(cv: HTMLCanvasElement, g: Grid, s: number) {
  const ctx = cv.getContext('2d')
  if (!ctx) return
  if (cv.width !== g[0].length * s || cv.height !== g.length * s) { cv.width = g[0].length * s; cv.height = g.length * s }
  ctx.clearRect(0, 0, cv.width, cv.height)
  g.forEach((r, j) => r.forEach((c, i) => { if (c) { ctx.fillStyle = WARNA[c]; ctx.fillRect(i * s, j * s, s, s) } }))
}

const UMUM: Record<string, Anim> = {
  diam: { fps: 4, bingkai: [...Array<Bingkai>(7).fill({}), { mata: 'tutup' }] },
  jalan: { fps: 8, bingkai: [{ kaki: 'jalan1', lengan: 'ayun1' }, { dy: -1 }, { kaki: 'jalan2', lengan: 'ayun2' }, { dy: -1 }] },
  merayakan: { fps: 6, bingkai: [{ lengan: 'atas', mata: 'senang', efek: [['y', -5, 0], ['y', 15, 2]] }, { lengan: 'atas', mata: 'senang', dy: -3, efek: [['y', -4, 4], ['y', 16, -2]] }] },
}
const ANIM: Record<IdAktor, Record<string, Anim>> = {
  k1: {
    ...UMUM,
    membaca: { fps: 3, bingkai: [{ lengan: 'kertas', mata: 'kiri' }, { lengan: 'kertas' }, { lengan: 'kertas', mata: 'kanan' }, { lengan: 'kertas', mata: 'kanan', dy: -1 }] },
    menyerahkan: { fps: 3, bingkai: [{ lengan: 'serah', mata: 'kanan' }, { lengan: 'serah', mata: 'kanan', dy: -1 }] },
    memeriksa: { fps: 3, bingkai: [{ lengan: 'lup1', mata: 'kanan' }, { lengan: 'lup2', mata: 'kanan' }, { lengan: 'lup1', mata: 'buka' }] },
    merenung: { fps: 3, bingkai: [0, 1, 2, 3].map((n) => ({ lengan: 'dagu', mata: n % 2 ? 'kanan' : 'kiri', efek: [['o', 14, 1], ['o', 15, -1], ['awan', 15, -6], ...[0, 1, 2].slice(0, n).map((k): Efek => ['.', 17 + k, -4])] as Efek[] })) },
    menunjuk: { fps: 3, bingkai: [{ lengan: 'tunjuk', mata: 'kanan' }, { lengan: 'tunjuk', mata: 'kanan', dy: -1 }] },
    // Mengangkat papan bertanda tanya: agen menunggu jawaban pengguna.
    bertanya: { fps: 2, bingkai: [{ lengan: 'tunjuk', mata: 'kanan', efek: [['papan', 13, 0]] }, { lengan: 'tunjuk', mata: 'kanan', dy: -1, efek: [['papan', 13, 0]] }] },
  },
  k2: {
    ...UMUM,
    tidur: { fps: 2, bingkai: [{ mata: 'tutup', kaki: 'duduk', efek: [['z', 14, 0]] }, { mata: 'tutup', kaki: 'duduk', efek: [['z', 15, -3]] }, { mata: 'tutup', kaki: 'duduk', efek: [['z', 16, -6]] }] },
    melambai: { fps: 4, bingkai: [{ lengan: 'lambai1', mata: 'senang' }, { lengan: 'lambai2', mata: 'senang' }] },
    mengetik: { fps: 8, bingkai: [{ lengan: 'ketik1', mata: 'kanan' }, { lengan: 'ketik2', mata: 'kanan' }] },
    membawa: { fps: 6, bingkai: [{ benda: 'bata', lengan: 'atas', kaki: 'jalan1' }, { benda: 'bata', lengan: 'atas', dy: -1 }, { benda: 'bata', lengan: 'atas', kaki: 'jalan2' }, { benda: 'bata', lengan: 'atas', dy: -1 }] },
    memalu: { fps: 6, bingkai: [{ lengan: 'palu1', mata: 'kanan' }, { lengan: 'palu1', mata: 'kanan' }, { lengan: 'palu2', mata: 'tutup', efek: [['y', 18, 9]] }] },
    bingung: { fps: 3, bingkai: [{ lengan: 'garuk', mata: 'kiri', efek: [['?', 5, -6]] }, { lengan: 'garuk', mata: 'kanan', efek: [['?', 5, -6]] }] },
  },
}
// Bingkai dihitung sekali untuk seluruh halaman.
let CACHE: Record<IdAktor, Record<string, Grid[]>> | null = null
const cache = () => (CACHE ??= {
  k1: Object.fromEntries(Object.entries(ANIM.k1).map(([k, a]) => [k, a.bingkai.map((b) => tokoh('k1', b))])),
  k2: Object.fromEntries(Object.entries(ANIM.k2).map(([k, a]) => [k, a.bingkai.map((b) => tokoh('k2', b))])),
})

const MEJA_KAKI = ['kkkkkkkkkkkkkkkkkkkkkkkk', 'K.K..................K.K', 'K.K..................K.K', 'K.K..................K.K']
const MEJA_BIASA = ['.ll.................s...', '..l................sss..', '..l.................s...', '.lll...............kkk..', '.yyy...............kkk..']
const MEJA_KETIK = [
  ['.ll...s.................', '..l..sss......lLLLLl....', '..l...s.......lsLLLl....', '.lll.kkk......lLsLLl....', '.yyy.kkk......lllllllll.'],
  ['.ll...s.................', '..l..sss......lLsLLl....', '..l...s.......lLLsLl....', '.lll.kkk......lsLLLl....', '.yyy.kkk......lllllllll.'],
]
const KOLOM_KEYBOARD = 21
const RAK = ['kkkkkkkkkkkkk', 'k.pp.ppp.pp.k', 'k.pg.pgp.pg.k', 'k.pp.ppp.pp.k', 'kkkkkkkkkkkkk', 'k.ppp.pp.pp.k', 'k.pgp.pg.pg.k', 'k.ppp.pp.pp.k', 'kkkkkkkkkkkkk', 'k...........k', 'K...........K']
const POLA = ['aaaaaaaaaaaaaa', 'a............a', 'a.cc.cc.cc...a', 'a............a', 'a.dd.d.......a', 'a.dd.dd.d..d.a', 'a.dd.dd.dd.d.a', 'aaaaaaaaaaaaaa']
const URUT = (() => {
  const s: { x: number; y: number; c: string }[] = []
  POLA.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') s.push({ x, y, c }) }))
  return s.sort((a, b) => b.y - a.y || a.x - b.x)
})()
const BATA_PER_TULIS = 6

const KATA_PIKIR: [string, Tempat | null, string][] = [
  ['membaca', 'rak', 'Membaca ulang permintaan'], ['merenung', null, 'Menimbang langkah berikutnya'], ['merenung', null, 'Mengaduk resep'],
  ['memeriksa', 'lokasiKanan', 'Mengintip bangunan'], ['membaca', 'rak', 'Mencocokkan fitur'],
]

type Peran = { aktor: IdAktor; anim: string; ke: Tempat; kata: string; angkut?: boolean; bata?: boolean }

/** Alat nyata → siapa, pose, tempat. Alat baca milik k1, alat tulis milik k2. */
function petaSinyal(s: SinyalDuo, judulLangkah?: string): Peran {
  if (s.sifat === 'tanya') return { aktor: 'k1', anim: 'membaca', ke: 'rak', kata: 'Membaca jawaban Anda' }
  if (s.sifat === 'lapor') {
    const nama = judulLangkah ?? s.langkah ?? 'langkah'
    if (s.langkah === 'semua') return { aktor: 'k1', anim: 'merayakan', ke: 'lokasiKanan', kata: 'Melaporkan hasil akhir' }
    if (s.status === 'mulai') return { aktor: 'k1', anim: 'menunjuk', ke: 'depanMeja', kata: `Mulai: ${nama}` }
    return { aktor: 'k1', anim: 'membaca', ke: 'rak', kata: `Selesai: ${nama}` }
  }
  switch (s.alat) {
    case 'rakit_mulai_dari_permintaan': return { aktor: 'k1', anim: 'membaca', ke: 'rak', kata: 'Membaca permintaan' }
    case 'rakit_referensi': return { aktor: 'k1', anim: 'membaca', ke: 'rak', kata: 'Mengamati gambar referensi' }
    case 'rakit_skema': return { aktor: 'k1', anim: 'memeriksa', ke: 'lokasiKanan', kata: 'Memeriksa hasil' }
    case 'rakit_impor_terapkan': return { aktor: 'k2', anim: 'memalu', ke: 'lokasiKiri', kata: 'Memuat data', angkut: true, bata: true }
    case 'rakit_ringkasan_tabel': return { aktor: 'k1', anim: 'memeriksa', ke: 'lokasiKanan', kata: 'Membaca statistik' }
    case 'rakit_baca_halaman': return { aktor: 'k1', anim: 'membaca', ke: 'rak', kata: 'Membaca halaman' }
    case 'rakit_simpan_tabel': return { aktor: 'k2', anim: 'memalu', ke: 'lokasiKiri', kata: 'Mengangkut bata', angkut: true, bata: true }
    case 'rakit_data':
      return s.sifat === 'baca'
        ? { aktor: 'k1', anim: 'memeriksa', ke: 'lokasiKanan', kata: 'Membaca data' }
        : { aktor: 'k2', anim: 'memalu', ke: 'lokasiKiri', kata: 'Mengisi data', angkut: true, bata: true }
    case 'rakit_simpan_halaman': return { aktor: 'k2', anim: 'mengetik', ke: 'meja', kata: 'Merangkai halaman', bata: true }
    case 'rakit_pasang_menu': return { aktor: 'k2', anim: 'memalu', ke: 'lokasiKiri', kata: 'Memasang menu', bata: true }
    case 'rakit_simpan_gaya': return { aktor: 'k2', anim: 'mengetik', ke: 'meja', kata: 'Menyetel gaya aplikasi', bata: true }
    case 'rakit_tambah_pengguna': return { aktor: 'k2', anim: 'melambai', ke: 'lokasiKiri', kata: 'Menambah pengguna', bata: true }
    default: return { aktor: 'k2', anim: 'mengetik', ke: 'meja', kata: 'Bekerja', bata: true }
  }
}

type Aktor = {
  id: IdAktor; el: HTMLElement; kanvas: HTMLCanvasElement; gelembungEl: HTMLElement
  x: number; tujuan: number | null; dituju: Tempat; anim: string; rencana: string | null
  gelembungSampai: number; bawa: boolean; lanjut: Tempat | null; serah: boolean
}
type Peristiwa = { jenis: 'pikir' } | { jenis: 'serah' } | { jenis: 'alat'; s: SinyalDuo; p: Peran }

export const CSS_DUO = `
.rk-duo { min-width:0; --duo-garis:#e1e7de; --duo-redup:#8a968e; --duo-tinta:#14201a; --duo-bayang:0 1px 2px rgba(20,32,26,.05),0 10px 30px -14px rgba(20,32,26,.22); }
.rk-duo canvas { image-rendering:pixelated; image-rendering:crisp-edges; display:block; }
.rk-duo .panggung { position:relative; height:300px; border-radius:20px; overflow:hidden; border:1px solid var(--duo-garis); box-shadow:var(--duo-bayang);
  background:linear-gradient(180deg,#fff 0%,#f1f7ee 72%,#e6efe1 72%,#e1ebdb 100%); }
.rk-duo .panggung::before { content:""; position:absolute; inset:0 0 28% 0; opacity:.55;
  background-image:radial-gradient(circle at 1px 1px, rgba(67,138,42,.18) 1px, transparent 0); background-size:20px 20px; }
.rk-duo .lantai { position:absolute; left:0; right:0; top:72%; height:4px; background:repeating-linear-gradient(90deg,#cfdcc9 0 12px,transparent 12px 20px); }
.rk-duo .stasiun { position:absolute; bottom:28%; transform:translateX(-50%); }
.rk-duo .stasiun .nama { position:absolute; left:50%; transform:translateX(-50%); top:calc(100% + 16px); font-size:11px; font-weight:700; color:var(--duo-redup); white-space:nowrap; letter-spacing:.04em; }
.rk-duo .aktor { position:absolute; bottom:28%; left:0; transform:translateX(-50%); z-index:3; }
.rk-duo .aktor.balik canvas { transform:scaleX(-1); }
.rk-duo .aktor .label { position:absolute; left:50%; transform:translateX(-50%); top:calc(100% + 34px); font:700 10.5px/1 ui-monospace,Consolas,monospace; color:var(--duo-redup); white-space:nowrap; transition:color .2s; }
.rk-duo .aktor.aktif .label { color:#346d23; }
.rk-duo .aktor.aktif .label::before { content:"● "; }
.rk-duo .gelembung { position:absolute; left:50%; bottom:calc(100% - 6px); transform:translateX(-50%); background:#fff; border:1px solid var(--duo-garis); border-radius:10px; padding:3px 9px; font-size:11.5px; font-weight:700; color:var(--duo-tinta); white-space:nowrap; box-shadow:var(--duo-bayang); opacity:0; transition:opacity .2s; pointer-events:none; }
.rk-duo .gelembung.tampil { opacity:1; }
.rk-duo .bayangan { position:absolute; left:50%; bottom:-5px; width:60px; height:8px; margin-left:-30px; border-radius:50%; background:rgba(20,32,26,.12); }
.rk-duo .kertas { position:absolute; z-index:4; width:20px; height:14px; background:#fff; border:2px solid #b9c4bd; border-radius:2px; opacity:0; pointer-events:none; }
.rk-duo .kertas.terbang { animation:rkduo-terbang .7s ease-in-out forwards; }
@keyframes rkduo-terbang { 0% { opacity:1; transform:translate(0,0) rotate(0); } 60% { transform:translate(calc(var(--dx) * .6),-34px) rotate(12deg); } 100% { opacity:1; transform:translate(var(--dx),-6px) rotate(0); } }
.rk-duo .terminal { margin-top:12px; background:var(--duo-tinta); color:#cfdcd3; border-radius:16px; padding:12px 16px; font:12.5px/1.65 ui-monospace,"Cascadia Mono",Consolas,monospace; box-shadow:var(--duo-bayang); min-height:70px; }
.rk-duo .baris1 { display:flex; gap:8px; align-items:baseline; flex-wrap:wrap; }
.rk-duo .spin { color:#d97745; width:1ch; display:inline-block; text-align:center; }
.rk-duo .siapa { color:#9be07e; font-weight:700; } .rk-duo .siapa.k2 { color:#9cc7ff; }
.rk-duo .kata { color:#ffd9c2; font-weight:700; }
.rk-duo .kilau { background:linear-gradient(90deg,#ffd9c2 0%,#fff 50%,#ffd9c2 100%); background-size:200% 100%; -webkit-background-clip:text; background-clip:text; color:transparent; animation:rkduo-kilau 1.8s linear infinite; }
@keyframes rkduo-kilau { from { background-position:200% 0; } to { background-position:-200% 0; } }
.rk-duo .meta { color:#7f9387; }
.rk-duo .alat { padding-left:2ch; color:#9cc7ff; overflow-wrap:anywhere; }
.rk-duo .alat::before { content:"⎿  "; color:#56635b; }
.rk-duo .alat.pikir { color:#7f9387; font-style:italic; }
.rk-duo .alat.galat { color:#fb7185; }
@media (max-width:640px) { .rk-duo .panggung { height:260px; } .rk-duo .stasiun .nama, .rk-duo .aktor .label { display:none; } }
`

/** Bangun panggung di dalam `wadah` (dikosongkan dulu). Panggil `hapus()` saat komponen dilepas. */
export function buatDuo(wadah: HTMLElement, opsi: OpsiDuo = {}): Duo {
  const CA = cache()
  const root = document.createElement('div')
  root.className = 'rk-duo'
  const htmlAktor = (id: IdAktor, label: string) =>
    `<div class="aktor" data-r="${id}"><span class="gelembung"></span><span class="bayangan"></span><canvas></canvas><span class="label">${label}</span></div>`
  root.innerHTML = `<div class="panggung" data-r="panggung" aria-hidden="true">
      <div class="lantai"></div>
      <div class="stasiun" style="left:12%"><canvas data-r="rak"></canvas><span class="nama">RAK PERMINTAAN</span></div>
      <div class="stasiun" style="left:43%"><canvas data-r="meja"></canvas><span class="nama">MEJA KODE</span></div>
      <div class="stasiun" style="left:76%"><canvas data-r="lokasi"></canvas><span class="nama">LOKASI RAKIT</span></div>
      ${htmlAktor('k1', 'k1 · Panel')}${htmlAktor('k2', 'k2 · Koding')}
      <div class="kertas" data-r="kertas"></div>
    </div>
    <div class="terminal" role="status">
      <div class="baris1"><span class="spin" data-r="spin" aria-hidden="true">✻</span><span class="siapa" data-r="siapa">k1</span><span class="kata" data-r="kata"></span><span class="meta" data-r="meta"></span></div>
      <div class="alat" data-r="alat"></div>
    </div>`
  wadah.replaceChildren(root)
  const $r = <T extends HTMLElement = HTMLElement>(n: string) => root.querySelector(`[data-r="${n}"]`) as T
  const panggung = $r('panggung')

  const lebar = () => panggung.clientWidth || 600
  const skala = () => (lebar() < 520 ? 3 : lebar() < 760 ? 4 : 5)
  const prop = (cv: HTMLCanvasElement, baris: string[]) => gambar(cv, baris.map((r) => [...r].map((c) => (c === '.' ? null : c))), skala())

  let mejaTerakhir = ''
  function gambarMeja(ketik: boolean, n: number) {
    const kunci = ketik ? 'k' + (n % 2) : 'b'
    if (kunci === mejaTerakhir) return
    mejaTerakhir = kunci
    prop($r<HTMLCanvasElement>('meja'), [...(ketik ? MEJA_KETIK[n % 2] : MEJA_BIASA), ...MEJA_KAKI])
  }
  function gambarProp() { mejaTerakhir = ''; prop($r<HTMLCanvasElement>('rak'), RAK); gambarMeja(false, 0) }
  function gambarLokasi(n: number) {
    const g: Grid = POLA.map((r) => [...r].map((c) => (c === '.' ? null : 'O')))
    URUT.slice(0, n).forEach(({ x, y, c }) => (g[y][x] = c === 'a' ? '#' : c === 'c' ? 'y' : 's'))
    gambar($r<HTMLCanvasElement>('lokasi'), g, lebar() < 520 ? 5 : lebar() < 760 ? 7 : 10)
  }

  const TEMPAT: Record<Tempat, number> = { rak: 0.225, meja: 0.53, lokasiKiri: 0.605, lokasiKanan: 0.895, depanMeja: 0.37 }
  const HADAP_KIRI: Record<Tempat, boolean> = { rak: true, meja: true, lokasiKiri: false, lokasiKanan: true, depanMeja: false }
  function hitungTempatMeja() {
    const meja = $r<HTMLCanvasElement>('meja')
    if (!panggung.clientWidth || !meja.width) return
    const s = skala(), rp = panggung.getBoundingClientRect(), rm = meja.getBoundingClientRect()
    TEMPAT.meja = (rm.left - rp.left + (KOLOM_KEYBOARD + 0.5) * s + (OX + TANGAN_KETIK + 0.5 - W / 2) * s) / panggung.clientWidth
    TEMPAT.depanMeja = (rm.left - rp.left - (OX + 10 + 1 - W / 2) * s + s) / panggung.clientWidth
  }
  const buatAktor = (id: IdAktor, di: Tempat, anim: string): Aktor => {
    const el = $r(id)
    return { id, el, kanvas: el.querySelector('canvas')!, gelembungEl: el.querySelector('.gelembung')!, x: TEMPAT[di], tujuan: null, dituju: di, anim, rencana: null, gelembungSampai: 0, bawa: false, lanjut: null, serah: false }
  }
  const aktor = { k1: buatAktor('k1', 'rak', 'membaca'), k2: buatAktor('k2', 'meja', 'tidur') }
  const pergi = (a: Aktor, ke: Tempat) => { a.tujuan = TEMPAT[ke]; a.dituju = ke }
  function gelembung(a: Aktor, teks: string, ms = 1800) { a.gelembungEl.textContent = teks; a.gelembungEl.classList.add('tampil'); a.gelembungSampai = performance.now() + ms }

  const kurang = matchMedia('(prefers-reduced-motion: reduce)').matches
  const acak = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
  const S = {
    fase: 'menunggu' as FaseDuo, sudahSerah: false, antre: [] as Peristiwa[], kini: null as Peristiwa | null, sisa: Infinity,
    mulai: performance.now(), jumlah: 0, bata: 0, spin: 0, aktif: 'k1' as IdAktor | 'keduanya',
  }
  function status(siapa: string, kata: string, alat: string, jenis = '') {
    S.aktif = siapa.includes('+') ? 'keduanya' : siapa.startsWith('k2') ? 'k2' : 'k1'
    const sp = $r('siapa'); sp.textContent = siapa; sp.className = 'siapa' + (S.aktif === 'k2' ? ' k2' : '')
    const k = $r('kata'); k.replaceChildren(Object.assign(document.createElement('span'), { className: 'kilau', textContent: `${kata}…` }))
    const al = $r('alat'); al.textContent = alat; al.className = 'alat ' + jenis
    opsi.padaStatus?.({ siapa, kata, alat, jenis })
  }
  const tambahBata = (n: number) => { S.bata = Math.min(URUT.length, S.bata + n); gambarLokasi(S.bata) }

  function jalankan(ev: Peristiwa) {
    S.kini = ev
    const { k1, k2 } = aktor
    if (ev.jenis === 'serah') {
      S.sudahSerah = true; S.sisa = 4200
      pergi(k2, 'meja'); k2.rencana = 'melambai'; gelembung(k2, 'Halo!', 1400)
      pergi(k1, 'depanMeja'); k1.rencana = 'menyerahkan'; k1.serah = true
      status('k1', 'Menyerahkan resep', 'rakit_mulai_dari_permintaan')
      return
    }
    if (ev.jenis === 'pikir') {
      S.sisa = 1800 + Math.random() * 1800
      const [anim, ke, kata] = acak(KATA_PIKIR)
      k1.rencana = anim; if (ke) pergi(k1, ke); else if (k1.tujuan === null) k1.anim = anim
      if (k2.tujuan === null) k2.anim = 'diam'
      k2.rencana = null
      status('k1', kata, 'agen sedang berpikir, belum memanggil alat', 'pikir')
      return
    }
    const { s, p } = ev
    const teksAlat = `${s.alat}${s.ringkasan ? ` · ${s.ringkasan}` : ''}`
    // Antrean panjang: percepat agar panggung menyusul.
    S.sisa = S.antre.length > 3 ? 1200 : 2600 + Math.random() * 1000
    if (s.status === 'galat') {
      pergi(k2, 'lokasiKiri'); k2.rencana = 'bingung'; k2.bawa = false; k2.lanjut = null; gelembung(k2, 'Hmm?', 2200)
      pergi(k1, 'lokasiKanan'); k1.rencana = 'menunjuk'
      const sebab = (s.ringkasan ?? '').split(': ').slice(1).join(': ')
      if (sebab) setTimeout(() => { if (S.kini === ev) gelembung(k1, sebab.length > 30 ? sebab.slice(0, 29) + '…' : sebab, 2400) }, 900)
      status('k2', 'Mencoba lagi', teksAlat, 'galat')
      S.sisa = 4400
      return
    }
    const a = aktor[p.aktor], lain = p.aktor === 'k1' ? k2 : k1
    if (lain.tujuan === null) lain.anim = 'diam'
    lain.rencana = null
    a.rencana = p.anim
    if (p.angkut) { a.bawa = false; a.lanjut = 'lokasiKiri'; pergi(a, 'meja'); if (Math.abs(a.x - TEMPAT.meja) < 0.01) a.tujuan = TEMPAT.meja + 0.0001 }
    else pergi(a, p.ke)
    if (p.aktor === 'k2' && Math.abs(k1.x - TEMPAT[p.ke]) < 0.08) { pergi(k1, 'rak'); k1.rencana = 'diam' }
    status(p.aktor, p.kata, teksAlat)
  }
  function selesaiPeristiwa() {
    const ev = S.kini
    if (ev?.jenis === 'alat') {
      if (ev.p.bata && ev.s.status !== 'galat') tambahBata(BATA_PER_TULIS)
      if (ev.p.angkut) aktor.k2.bawa = false
    }
    S.kini = null
    if (S.antre.length) return jalankan(S.antre.shift()!)
    // Antrean kosong: k1 mengisi jeda selama agen masih bekerja.
    if (S.fase !== 'menunggu' && S.fase !== 'selesai') jalankan({ jenis: 'pikir' })
    else S.sisa = Infinity
  }

  function keSelesai() {
    const { k1, k2 } = aktor
    S.antre = []; S.kini = null; S.sisa = Infinity
    S.bata = URUT.length; gambarLokasi(S.bata)
    pergi(k1, 'lokasiKanan'); k1.rencana = 'merayakan'; pergi(k2, 'lokasiKiri'); k2.rencana = 'merayakan'; k2.bawa = false; k2.lanjut = null
    status('k1 + k2', 'Tos! Aplikasi siap dicoba', 'semua langkah resep selesai')
    setTimeout(() => { if (S.fase === 'selesai') { gelembung(k1, 'Mantap!', 3000); gelembung(k2, 'Beres!', 3000) } }, 1400)
  }
  function keBertanya() {
    const { k1, k2 } = aktor
    S.antre = []; S.kini = null; S.sisa = Infinity
    pergi(k1, 'depanMeja'); k1.rencana = opsi.bertanya === 'pikir' ? 'merenung' : 'bertanya'
    if (k2.tujuan === null) k2.anim = 'diam'
    k2.rencana = 'diam'; k2.bawa = false; k2.lanjut = null
    if (opsi.bertanya !== 'pikir') setTimeout(() => { if (S.fase === 'bertanya') gelembung(k1, 'Pilih yang mana?', 2600) }, 900)
    status('k1', 'Menunggu jawaban Anda', 'rakit_tanya · jawab pertanyaan di bawah', 'pikir')
  }
  function keMenunggu() {
    const { k1, k2 } = aktor
    Object.assign(S, { antre: [], kini: null, sisa: Infinity, sudahSerah: false, bata: 0, jumlah: 0, mulai: performance.now() })
    gambarLokasi(0)
    pergi(k1, 'rak'); k1.rencana = 'membaca'; k2.bawa = false; k2.lanjut = null; pergi(k2, 'meja'); k2.rencana = 'tidur'
    status('k1', 'Menunggu agen', 'tempel prompt ke agen Anda; layar ini berubah sendiri', 'pikir')
  }
  /** Serah terima resep diputar sekali sebelum sinyal pertama dijalankan. */
  function pastikanSerah() {
    if (S.sudahSerah) return
    S.sudahSerah = true
    const ev: Peristiwa = { jenis: 'serah' }
    if (S.kini?.jenis === 'pikir' || !S.kini) jalankan(ev)
    else S.antre.unshift(ev)
  }

  /* Putaran waktu */
  let lalu = performance.now(), akuSpin = 0, rafId = 0, hidup = true
  function gerak(a: Aktor, dt: number) {
    if (a.tujuan === null) return
    const v = 0.00017 * dt, d = a.tujuan - a.x
    if (kurang || Math.abs(d) <= v) {
      a.x = a.tujuan; a.tujuan = null; a.el.classList.toggle('balik', !!HADAP_KIRI[a.dituju])
      if (a.lanjut) { a.bawa = true; pergi(a, a.lanjut); a.lanjut = null; return }
      a.bawa = false
      if (a.rencana) a.anim = a.rencana
      if (a.serah) { a.serah = false; terbangkanKertas() }
      return
    }
    a.x += Math.sign(d) * v; a.anim = a.bawa ? 'membawa' : 'jalan'; a.el.classList.toggle('balik', d < 0)
  }
  function terbangkanKertas() {
    const k = $r('kertas'), r = panggung.getBoundingClientRect(), a = aktor.k1.el.getBoundingClientRect(), b = aktor.k2.el.getBoundingClientRect()
    k.style.left = `${a.right - r.left - 18}px`; k.style.top = `${a.top - r.top + a.height * 0.55}px`
    k.style.setProperty('--dx', `${b.left - a.right + 30}px`)
    k.classList.remove('terbang'); void k.offsetWidth; k.classList.add('terbang')
    setTimeout(() => gelembung(aktor.k1, 'Ini resepnya!', 1500), 100)
    setTimeout(() => { gelembung(aktor.k2, 'Siap!', 1500); k.classList.remove('terbang') }, 1300)
  }
  function langkahWaktu(kini: number) {
    const dt = Math.max(0, Math.min(1000, kini - lalu)); lalu = kini
    gerak(aktor.k1, Math.min(dt, 400)); gerak(aktor.k2, Math.min(dt, 400))
    const ev = S.kini
    const bertugas = ev?.jenis === 'alat' && ev.s.status !== 'galat' ? aktor[ev.p.aktor] : aktor.k1
    if (bertugas.tujuan === null) S.sisa -= dt
    if (S.sisa <= 0) selesaiPeristiwa()
    gambarMeja(aktor.k2.anim === 'mengetik' && aktor.k2.tujuan === null, Math.floor(kini / 260))
    for (const a of [aktor.k1, aktor.k2]) {
      const an = ANIM[a.id][a.anim] ?? ANIM[a.id].diam
      const n = Math.floor(kini / (1000 / an.fps)) % an.bingkai.length
      a.el.style.left = `${a.x * 100}%`
      gambar(a.kanvas, CA[a.id][a.anim in CA[a.id] ? a.anim : 'diam'][kurang ? 0 : n], skala())
      a.el.classList.toggle('aktif', S.aktif === a.id || S.aktif === 'keduanya')
      if (a.gelembungSampai && kini > a.gelembungSampai) { a.gelembungEl.classList.remove('tampil'); a.gelembungSampai = 0 }
    }
    akuSpin += dt
    const spin = $r('spin')
    if (akuSpin > (S.fase === 'menunggu' ? 260 : 120)) {
      akuSpin = 0; S.spin = (S.spin + 1) % 10
      spin.textContent = S.fase === 'selesai' ? '✓' : S.kini?.jenis === 'alat' && S.kini.s.status === 'galat' ? '!' : ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'][S.spin]
    }
    spin.style.color = S.fase === 'selesai' ? '#9be07e' : S.kini?.jenis === 'alat' && S.kini.s.status === 'galat' ? '#fb7185' : ''
    const det = Math.floor((kini - S.mulai) / 1000)
    $r('meta').textContent = S.fase === 'menunggu' ? `(${det} dtk · menunggu sinyal pertama)` : `(${det} dtk · ${S.jumlah} sinyal)`
  }
  const putar = (kini: number) => { if (!hidup) return; langkahWaktu(kini); rafId = requestAnimationFrame(putar) }

  const ukurUlang = () => { gambarProp(); gambarLokasi(S.bata); hitungTempatMeja() }
  const ro = new ResizeObserver(ukurUlang)
  ro.observe(panggung)
  ukurUlang()
  keMenunggu()
  rafId = requestAnimationFrame(putar)

  return {
    fase(f) {
      if (f === 'galat') return // galat datang sebagai sinyal (status galat) dan dimainkan di antrean
      if (f === S.fase && f !== 'menunggu') return
      const sebelum = S.fase
      S.fase = f
      if (f === 'menunggu') return keMenunggu()
      if (f === 'selesai') return keSelesai()
      if (f === 'bertanya') { S.sudahSerah = true; return keBertanya() }
      // Selesai bertanya: k1 membaca jawaban sampai sinyal berikutnya datang.
      if (sebelum === 'bertanya') return jalankan({ jenis: 'pikir' })
      if (sebelum === 'menunggu' || !S.sudahSerah) pastikanSerah()
    },
    sinyal(s, judulLangkah) {
      if (S.fase === 'selesai') return
      S.jumlah++
      // Panggilan rakit_tanya baru tercatat setelah dijawab; fase Bertanya diatur dari daftar pertanyaan, bukan dari sinyal.
      if (S.fase === 'bertanya') return
      if (S.fase === 'menunggu') S.fase = 'membangun'
      pastikanSerah()
      const ev: Peristiwa = { jenis: 'alat', s, p: petaSinyal(s, judulLangkah) }
      // Terlalu banyak tertinggal: lewati yang lama, tetapi bata tetap dihitung.
      while (S.antre.length >= 6) {
        const i = S.antre.findIndex((x) => x.jenis === 'alat')
        if (i < 0) break
        const [buang] = S.antre.splice(i, 1)
        if (buang.jenis === 'alat' && buang.p.bata && buang.s.status !== 'galat') tambahBata(BATA_PER_TULIS)
      }
      if (!S.kini || S.kini.jenis === 'pikir') { S.kini = null; jalankan(ev) } else S.antre.push(ev)
    },
    hapus() { hidup = false; cancelAnimationFrame(rafId); ro.disconnect(); root.remove() },
  }
}
