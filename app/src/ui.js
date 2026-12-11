// Antarmuka PWA: layar Pairing, Rumah, dan Perintah. Preact + htm (tanpa tahap kompilasi JSX).
import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { buatPengenal, cariPengenal } from './suara.js';
import { Markdown } from './markdown.js';
import { tahapBicara, teksUcapan } from './bicara-logika.js';
import { gabungLampiran, ikonLampiran, MAKS_LAMPIRAN, pisahLampiran } from './lampiran.js';
import htm from 'htm';
import { fasePakaiAlat, modeTampil, presentasiUntuk, turunkanPose } from '@atziluth/bersama/reducer';
import { gambarMaskot, lukisKeCanvas } from '@atziluth/bersama/maskot';
import { MaskotGambar, aturGaya, useGayaMaskot } from './maskot-gambar.js';
import { aturTema, useTema } from './tema.js';
import { MaskotChibi } from './maskot-chibi.js';
import { NILAI_LAIN, isianAwal, ketuk, susunJawaban } from './tanya.js';
import { aktifkanPush, matikanPush, statusPush } from './dorong.js';
import { formatLama, lamaDetik, offsetItem } from './rekap-logika.js';

const html = htm.bind(h);

const kurangGerak = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Penghitung yang naik tiap `ms`: menggerakkan bingkai maskot dan menyegarkan pose berbasis waktu. */
export function useDetak(ms = 450) {
  const [n, setN] = useState(0);
  useEffect(() => { const w = setInterval(() => setN((x) => x + 1), ms); return () => clearInterval(w); }, [ms]);
  return n;
}

/** Asisten yang ada. Yetzirah hanya aktif bila server menyambungkan Rakit dan Claude Code; bila tidak, server menolak perintahnya. */
export const ASISTEN_ADA = [['atz', 'Atziluth', 'pemimpin'], ['ber', 'Beriah', 'peneliti'], ['yet', 'Yetzirah', 'pembentuk'], ['ass', 'Assiah', 'pelaksana']];
const NAMA = Object.fromEntries(ASISTEN_ADA.map(([id, nama]) => [id, nama]));
export const namaDari = (/** @type {string | undefined} */ id) => NAMA[id ?? 'atz'] ?? 'Atziluth';

/**
 * Maskot: piksel (bawaan), gambar beranimasi, atau chibi piksel (dua yang terakhir percobaan, hanya ukuran besar; avatar kecil
 * tetap piksel supaya asisten masih bisa dibedakan). Di dua mode itu keempat asisten memakai karakter yang sama
 * (aset /maskot/atz/ untuk gambar, /maskot/chibi/ untuk chibi).
 * `gaya` boleh diberikan dari luar (overlay laptop memakai pilihan dari menu baki); bila tidak, pilihan di perangkat ini.
 * @param {{ id?: string, pose: any, bingkai: number, kelas?: string, gaya?: 'piksel' | 'gambar' | 'chibi' }} p
 */
export function Maskot({ id = 'atz', pose, bingkai, kelas = '', gaya, sapaAcak = false }) {
  const pilihan = useGayaMaskot();
  const dipakai = gaya ?? pilihan;
  if (dipakai !== 'piksel' && !/\bkecil\b/.test(kelas)) {
    const label = 'Maskot ' + namaDari(id) + ', ' + pose;
    return dipakai === 'chibi'
      ? html`<${MaskotChibi} pose=${pose} kelas=${kelas} label=${label} sapaAcak=${sapaAcak} />`
      : html`<${MaskotGambar} pose=${pose} kelas=${kelas} label=${label} />`;
  }
  return html`<${MaskotPiksel} id=${id} pose=${pose} bingkai=${bingkai} kelas=${kelas} />`;
}

function MaskotPiksel({ id = 'atz', pose, bingkai, kelas }) {
  const ref = useRef(/** @type {HTMLCanvasElement | null} */ (null));
  const gerak = !kurangGerak();
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    lukisKeCanvas(cv.getContext('2d'), gambarMaskot(/** @type {any} */ (id), pose, gerak ? bingkai % 2 : 0, gerak && bingkai % 7 === 6));
  }, [id, pose, gerak ? bingkai % 2 : 0]);
  return html`<canvas ref=${ref} class=${kelas} width="32" height="32" role="img" aria-label=${'Maskot ' + namaDari(id) + ', ' + pose}></canvas>`;
}

const TEKS_MODE = { siaga: 'siaga', jalan: 'sedang bekerja', izin: 'menunggu persetujuan', selesai: 'selesai', galat: 'ada kendala', berhenti: 'siaga' };
const TEKS_FASE = { terhubung: 'Laptop terhubung', menyambung: 'Menyambung…', terputus: 'Laptop terputus', pairing: 'Belum dipasangkan' };
const jam = (/** @type {string} */ iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

function Pil({ fase }) {
  const warna = fase === 'terhubung' ? 'ok' : fase === 'terputus' ? 'gagal' : 'tunggu';
  return html`<span class="pil" role="status"><i class=${warna}></i>${TEKS_FASE[fase]}</span>`;
}

function Kepala({ fase, judul, id = 'atz' }) {
  return html`<div class="kepala">
    <span class="chip"><span class="ava"><${Maskot} id=${id} pose="diam" bingkai=${0} kelas="kecil" /></span>${judul ?? namaDari(id)}</span>
    <span class="isi"></span><${Pil} fase=${fase} />
  </div>`;
}

function Tangkapan({ klien, m }) {
  const [url, setUrl] = useState(/** @type {string | null} */ (null));
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  const [besar, setBesar] = useState(false);
  useEffect(() => {
    let batal = false; /** @type {string | null} */ let dibuat = null;
    klien.ambilTangkapan(m.gambar).then((/** @type {any} */ r) => { if (batal) { if (r.url) URL.revokeObjectURL(r.url); return; } dibuat = r.url; if (r.ok) setUrl(r.url); else setGalat(r.galat); });
    return () => { batal = true; if (dibuat) URL.revokeObjectURL(dibuat); };
  }, [m.gambar]);
  return html`<figure class=${'tangkapan' + (besar ? ' besar' : '')}>
    ${url ? html`<button type="button" class="tk-gambar" aria-label=${(besar ? 'Perkecil' : 'Perbesar') + ' screenshot: ' + m.teks} onClick=${() => setBesar(!besar)}><img src=${url} alt=${'Screenshot: ' + m.teks} /></button>` : html`<div class="tk-kosong">${galat ?? 'Memuat screenshot…'}</div>`}
    <figcaption>${m.teks} · ${jam(m.t)}</figcaption>
  </figure>`;
}

function Meter({ nama, nilai }) {
  const ada = typeof nilai === 'number';
  return html`<div class="meter"><div class="meter-atas"><span>${nama}</span><b>${ada ? Math.round(nilai) + '%' : '—'}</b></div>
    <div class="batang" aria-hidden="true"><i style=${{ width: (ada ? Math.min(100, nilai) : 0) + '%' }} class=${ada && nilai > 90 ? 'tinggi' : ''}></i></div></div>`;
}

export function Pairing({ klien, status }) {
  const [kode, setKode] = useState('');
  const [nama, setNama] = useState(() => globalThis.localStorage?.getItem('atz.nama') ?? 'HP saya');
  const [sibuk, setSibuk] = useState(false);
  const bingkai = useDetak();
  async function kirim(/** @type {Event} */ e) {
    e.preventDefault();
    if (sibuk) return;
    setSibuk(true);
    globalThis.localStorage?.setItem('atz.nama', nama);
    await klien.pasangkan(kode, nama.trim() || 'HP saya');
    setSibuk(false);
  }
  return html`<main class="pairing">
    <div class="stage tengah"><${Maskot} pose=${status.galat ? 'galat' : 'menunggu'} bingkai=${bingkai} kelas="besar" /></div>
    <h1>Pasangkan dengan laptop</h1>
    <p class="redup">Di laptop, jalankan server lalu lihat <b>kode pairing</b> di konsol. Untuk membuat kode baru: <code>npm run perangkat -w server -- baru</code></p>
    <form onSubmit=${kirim}>
      <label for="kode">Kode pairing</label>
      <input id="kode" class="kode" value=${kode} onInput=${(/** @type {any} */ e) => setKode(e.currentTarget.value.toUpperCase())} placeholder="XXXX-XXXX" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" required />
      <label for="nama">Nama perangkat ini</label>
      <input id="nama" value=${nama} onInput=${(/** @type {any} */ e) => setNama(e.currentTarget.value)} maxlength="40" autocomplete="off" required />
      ${status.galat ? html`<p class="galat" role="alert">${status.galat}</p>` : null}
      <button class="utama" type="submit" disabled=${sibuk || kode.replace(/[^A-Za-z0-9]/g, '').length < 8}>${sibuk ? 'Memasangkan…' : 'Pasangkan'}</button>
    </form>
  </main>`;
}

function Notifikasi({ klien }) {
  const [st, setSt] = useState(/** @type {import('./dorong.js').StatusPush | null} */ (null));
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  useEffect(() => { statusPush().then(setSt); }, []);
  async function ubah() {
    if (sibuk) return;
    setSibuk(true); setGalat(null);
    const r = st === 'aktif' ? await matikanPush(klien) : await aktifkanPush(klien);
    if (!r.ok) setGalat(r.galat);
    setSt(await statusPush());
    setSibuk(false);
  }
  if (st === null) return null;
  const teks = { 'tak-didukung': 'Tidak didukung di peramban ini', ditolak: 'Diblokir di pengaturan peramban', mati: 'Mati', aktif: 'Aktif' }[st];
  return html`<div class="notif">
    <p><b>Notifikasi izin</b><small>${teks}</small></p>
    ${st === 'mati' || st === 'aktif' ? html`<button disabled=${sibuk} onClick=${ubah}>${st === 'aktif' ? 'Matikan' : 'Aktifkan'}</button>` : null}
    ${galat ? html`<p class="galat" role="alert">${galat}</p>` : null}
  </div>`;
}

const GAYA_MASKOT = /** @type {['piksel' | 'gambar' | 'chibi', string][]} */ ([['piksel', 'Piksel'], ['gambar', 'Gambar (percobaan)'], ['chibi', 'Chibi piksel (percobaan)']]);

const TEMA = /** @type {['standar' | 'chibi', string][]} */ ([['standar', 'Standar'], ['chibi', 'Chibi']]);

/** Pilihan tema tampilan di perangkat ini (warna dan huruf judul). */
function PilihTema() {
  const t = useTema();
  return html`<div class="gaya-maskot">
    <p><b>Tema</b><small>${t === 'chibi' ? 'Krem, biru, dan emas seperti karakter chibi; mengikuti mode terang atau gelap perangkat.' : 'Hijau dan oranye bawaan.'}</small></p>
    <div class="segmen kecil" role="radiogroup" aria-label="Tema">${TEMA.map(([id, nama]) => html`<button key=${id} role="radio" aria-checked=${t === id} onClick=${() => aturTema(id)}>${nama}</button>`)}</div>
  </div>`;
}

/** Pilihan gaya maskot di perangkat ini. Laptop punya pilihannya sendiri di menu baki. */
function PilihGayaMaskot() {
  const g = useGayaMaskot();
  return html`<div class="gaya-maskot">
    <p><b>Gaya maskot</b><small>${g === 'gambar' ? 'Percobaan: semua asisten memakai karakter yang sama; diam, berpikir, dan membaca beranimasi, pose lain memakai yang terdekat. Avatar kecil tetap piksel.' : g === 'chibi' ? 'Percobaan: semua asisten memakai karakter chibi piksel yang sama; gerak dihitung kode (napas, kedip, rambut). Avatar kecil tetap piksel.' : 'Kucing piksel, beda tiap asisten.'}</small></p>
    <div class="segmen kecil" role="radiogroup" aria-label="Gaya maskot">${GAYA_MASKOT.map(([id, nama]) => html`<button key=${id} role="radio" aria-checked=${g === id} onClick=${() => aturGaya(id)}>${nama}</button>`)}</div>
  </div>`;
}

const HASIL_REKAP =/** @type {Record<string, [string, string]>} */ ({ berjalan: ['●', 'sedang bekerja'], selesai: ['✓', 'selesai'], gagal: ['✕', 'gagal'], dihentikan: ['■', 'dihentikan'] });

/** Rekap kerja: tugas terakhir dengan lama kerja, jumlah alat, dan linimasa langkah (dibuka dengan mengetuk barisnya). */
function RekapKerja({ rekap }) {
  const [semua, setSemua] = useState(false);
  if (!rekap.length) return html`<p class="redup kosong">Belum ada pekerjaan. Rekap muncul setelah asisten mengerjakan sesuatu.</p>`;
  const sekarang = Date.now();
  const tampil = semua ? rekap.slice(0, 15) : rekap.slice(0, 4);
  return html`<div class="daftar rekap">
    ${tampil.map((r) => {
      const [tanda, kata] = HASIL_REKAP[r.hasil] ?? ['•', r.hasil];
      return html`<details key=${r.id} class=${'rekap-tugas ' + r.hasil}>
        <summary>
          <span class="rekap-ava"><${Maskot} id=${r.asisten} pose="diam" bingkai=${0} kelas="kecil" /></span>
          <span class="rekap-isi"><span class="potong">${r.perintah || 'Tugas ' + namaDari(r.asisten)}</span>
            <small><span class="rekap-tanda" aria-label=${kata}>${tanda}</span> ${namaDari(r.asisten)} · ${kata} · ${formatLama(lamaDetik(r, sekarang))}${r.alat ? ` · ${r.alat} alat` : ''}${r.izin ? ` · ${r.izin} izin${r.ditolak ? ` (${r.ditolak} ditolak)` : ''}` : ''}</small></span>
        </summary>
        <ol class="rekap-garis">
          ${r.linimasa.length ? r.linimasa.map((x, i) => html`<li key=${i} class=${x.jenis}><time>${offsetItem(r, x)}</time><span>${x.jenis === 'alat' ? html`<i class=${'ok-' + String(x.ok)} aria-hidden="true">${x.ok === null ? '…' : x.ok ? '✓' : '✕'}</i> ` : null}${x.teks}</span></li>`) : html`<li class="redup">Tidak ada langkah tercatat.</li>`}
          ${r.galat ? html`<li class="galat-rekap"><time>${r.akhirT ? offsetItem(r, { t: r.akhirT, jenis: 'langkah', teks: '' }) : ''}</time><span>${r.galat}</span></li>` : null}
        </ol>
      </details>`;
    })}
    ${rekap.length > 4 ? html`<button class="tautan" onClick=${() => setSemua(!semua)}>${semua ? 'Tampilkan lebih sedikit' : `Tampilkan lebih banyak (${Math.min(rekap.length, 15)})`}</button>` : null}
  </div>`;
}

const MODE_LAYAR = /** @type {[string, string, string][]} */ ([['maskot', 'Maskot', 'Hanya maskot di pojok layar.'], ['efek', 'Efek tepi', 'Cahaya di tepi layar dan pil status saat agen bekerja.'], ['takeover', 'Takeover', 'Layar diredupkan dan narasi besar saat agen bekerja.']]);
const INTENSITAS_LAYAR = /** @type {[string, string][]} */ ([['rendah', 'Rendah'], ['sedang', 'Sedang'], ['tinggi', 'Tinggi']]);
const KEADAAN_LAYAR = /** @type {Record<string, string>} */ ({ normal: 'layar biasa', penuh: 'aplikasi layar penuh', presentasi: 'mode presentasi', terkunci: 'terkunci', 'tak-diketahui': 'belum diketahui' });

/**
 * Pemilih layar laptop: tampil hanya bila ada lebih dari satu layar yang dipasangkan. Pilihan tersimpan di HP ini dan dipakai semua
 * tombol layar dan presentasi. Dengan dua layar atau lebih, layar tanpa pilihan dipilihkan yang tersambung lebih dulu.
 */
function PemilihLayar({ klien }) {
  const [daftar, setDaftar] = useState(/** @type {{ id: string, nama: string, terhubung: boolean, presentasi: { jenis: string, host: string } | null }[]} */ ([]));
  const [ganti, setGanti] = useState(/** @type {string | null} */ (null));
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  const pilihan = klien.layarTerpilih();
  const muat = async () => { const r = await klien.daftarLayar(); if (r.ok) setDaftar(r.layar); };
  useEffect(() => {
    void muat();
    const w = setInterval(() => { if (document.visibilityState === 'visible') void muat(); }, 12_000);
    return () => clearInterval(w);
  }, []);
  useEffect(() => {
    if (daftar.length < 2) return;
    // Pilihan lama yang sudah dicabut diganti; tanpa pilihan dipilihkan yang tersambung lebih dulu.
    if (!pilihan || !daftar.some((l) => l.id === pilihan)) klien.pilihLayar((daftar.find((l) => l.terhubung) ?? daftar[0])?.id ?? null);
  }, [daftar, pilihan]);
  if (daftar.length < 2) return null;
  const terpilih = daftar.find((l) => l.id === pilihan);
  const simpanNama = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!terpilih || ganti === null || !ganti.trim()) return;
    const r = await klien.gantiNamaLayar(terpilih.id, ganti.trim());
    if (r.ok) { setGanti(null); setGalat(null); void muat(); } else setGalat(r.galat);
  };
  return html`<div class="pemilih-layar">
    <div class="segmen layar-pilih" role="radiogroup" aria-label="Layar laptop yang dikendalikan">${daftar.map((l) => html`<button key=${l.id} role="radio" aria-checked=${pilihan === l.id} onClick=${() => { setGanti(null); klien.pilihLayar(l.id); }}>
      <span class=${`titik ${l.terhubung ? 'hidup' : 'mati'}`} aria-label=${l.terhubung ? 'tersambung' : 'mati'}></span><span>${l.nama}</span>${l.presentasi ? html`<small>${l.presentasi.host}</small>` : null}</button>`)}</div>
    ${terpilih && ganti === null ? html`<button class="tautan" onClick=${() => setGanti(terpilih.nama)}>Ganti nama "${terpilih.nama}"</button>` : null}
    ${ganti !== null ? html`<form class="loncat" onSubmit=${simpanNama}><input type="text" maxlength="24" aria-label="Nama layar" value=${ganti} onInput=${(/** @type {any} */ e) => setGanti(e.target.value)} /><button type="submit" disabled=${!ganti.trim()}>Simpan</button><button type="button" onClick=${() => setGanti(null)}>Batal</button></form>` : null}
    ${galat ? html`<p class="galat-teks" role="alert">${galat}</p>` : null}
  </div>`;
}

/**
 * Layar laptop dari HP: mengatur mode tampilan, melihat keadaan kasarnya, dan (bila pemilik laptop mengizinkan) satu screenshot
 * sekali ambil. Gambar hanya hidup di halaman ini: tidak disimpan di server, laptop, atau riwayat, dan hilang saat ditutup.
 */
function LayarLaptop({ klien }) {
  const [st, setSt] = useState(/** @type {{ terhubung: boolean, laptop: any } | null} */ (null));
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  const [sibuk, setSibuk] = useState(false);
  const [mengambil, setMengambil] = useState(false);
  const [foto, setFoto] = useState(/** @type {{ url: string, waktu: string } | null} */ (null));
  const muat = async () => { const r = await klien.layarStatus(); if (r.ok) { setSt({ terhubung: r.terhubung, laptop: r.laptop }); setGalat(null); } else setGalat(r.galat); };
  useEffect(() => {
    void muat();
    const w = setInterval(() => { if (document.visibilityState === 'visible') void muat(); }, 15_000);
    return () => clearInterval(w);
  }, []);
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);

  async function atur(/** @type {Record<string, string | boolean>} */ p) {
    setSibuk(true); setGalat(null);
    const r = await klien.layarAtur(p);
    setSibuk(false);
    if (r.ok && r.laptop) setSt({ terhubung: true, laptop: r.laptop }); else setGalat(r.galat ?? 'Gagal mengubah.');
  }
  async function lihat() {
    setMengambil(true); setGalat(null);
    const r = await klien.layarTangkap();
    setMengambil(false);
    if (r.ok && r.blob) { setFoto({ url: URL.createObjectURL(r.blob), waktu: new Date().toISOString() }); void muat(); } else setGalat(r.galat ?? 'Gagal mengambil layar.');
  }

  const lap = st?.laptop;
  const bisa = Boolean(st?.terhubung && lap) && !sibuk;
  return html`<section class="kartu layar-laptop">
    <${PemilihLayar} klien=${klien} />
    ${!st ? html`<p class="redup kecil">${galat ?? 'Memeriksa layar laptop…'}</p>`
      : !st.terhubung || !lap ? html`<p class="redup kecil">Aplikasi layar laptop belum tersambung, jadi tampilannya belum bisa diatur dari sini.</p>`
      : html`
      <p class="redup kecil">Layar: ${KEADAAN_LAYAR[lap.keadaanLayar] ?? 'belum diketahui'} · ${lap.presentasi ? 'ada presentasi' : 'tanpa presentasi'} · ${lap.jumlahLayar} layar${lap.efekDimatikan ? ' · efek dimatikan sementara di laptop' : ''}</p>
      <div class="segmen" role="radiogroup" aria-label="Mode tampilan saat bekerja">${MODE_LAYAR.map(([id, nama]) => html`<button key=${id} role="radio" aria-checked=${lap.tampilan === id} disabled=${!bisa} onClick=${() => lap.tampilan !== id && atur({ tampilan: id })}>${nama}</button>`)}</div>
      <p class="redup kecil">${MODE_LAYAR.find(([id]) => id === lap.tampilan)?.[2]}</p>
      ${lap.tampilan === 'maskot' ? null : html`<div class="segmen kecil" role="radiogroup" aria-label="Intensitas cahaya">${INTENSITAS_LAYAR.map(([id, nama]) => html`<button key=${id} role="radio" aria-checked=${lap.intensitas === id} disabled=${!bisa} onClick=${() => lap.intensitas !== id && atur({ intensitas: id })}>${nama}</button>`)}</div>`}
      <label class="sakelar"><span>Suara halus</span><input type="checkbox" checked=${lap.suara} disabled=${!bisa} onChange=${(/** @type {any} */ e) => atur({ suara: e.target.checked })} /></label>
      <label class="sakelar"><span>Jeda otomatis di layar penuh</span><input type="checkbox" checked=${lap.jedaOtomatis} disabled=${!bisa} onChange=${(/** @type {any} */ e) => atur({ jedaOtomatis: e.target.checked })} /></label>
      <button class="tombol-k" disabled=${mengambil || !lap.izinLihatLayar} onClick=${lihat}>${mengambil ? 'Mengambil…' : '👁 Lihat layar sekarang'}</button>
      ${lap.izinLihatLayar
        ? html`<p class="redup kecil">Satu gambar layar utama, tidak disimpan, dan laptop menampilkan notifikasi saat dilihat.${lap.terakhirDilihat ? ` Terakhir dilihat ${jam(lap.terakhirDilihat)}.` : ''}</p>`
        : html`<p class="redup kecil">Melihat layar dimatikan di laptop. Untuk memakainya, centang "Izinkan HP melihat layar" di menu baki Atziluth.</p>`}
      ${foto ? html`<figure class="foto-layar"><img src=${foto.url} alt="Screenshot layar laptop" /><figcaption><span>Diambil ${jam(foto.waktu)}</span><button class="tautan" onClick=${() => setFoto(null)}>Tutup gambar</button></figcaption></figure>` : null}`}
    ${galat && st ? html`<p class="galat-layar" role="alert">${galat}</p>` : null}
  </section>`;
}

export function Rumah({ klien, status, pindah, aktif = 'atz' }) {
  const bingkai = useDetak();
  const sekarang = Date.now();
  const { keadaan, fase, pesan } = status;
  const pose = fase === 'terhubung' ? turunkanPose(keadaan, sekarang) : 'diam';
  const mode = modeTampil(keadaan, sekarang);
  const bekerja = mode === 'jalan' || mode === 'izin';
  const langkah = keadaan.tugas?.langkah[keadaan.tugas.idx];
  const sistem = keadaan.sistem;
  const terakhir = pesan.filter((m) => m.d === 'pengguna' || m.d === 'asisten').slice(-2);
  const jejak = keadaan.jejak.at(-1);
  const idTampil = (bekerja ? keadaan.tugas?.asisten : null) ?? aktif;
  const gelembung = fase !== 'terhubung' ? 'Menunggu laptop…' : bekerja ? (langkah?.judul ?? 'Bekerja…') : mode === 'selesai' ? 'Selesai.' : mode === 'galat' ? 'Ada kendala.' : 'Siap membantu.';

  return html`<main class="layar">
    <${Kepala} fase=${fase} id=${idTampil} />
    ${fase === 'terputus' || fase === 'menyambung' ? html`<div class="banner" role="alert"><span>${fase === 'terputus' ? 'Laptop tidak terjangkau. Mencoba menyambung ulang…' : 'Menyambung ke laptop…'}</span>
      ${fase === 'terputus' ? html`<button onClick=${() => klien.cobaLagi()}>Coba lagi</button>` : null}</div>` : null}
    <button class="masuk-bicara" onClick=${() => pindah('bicara')}>🎙 Mode bicara: ngobrol dengan suara</button>
    <section class="stage" aria-label="Status asisten">
      <div class="gel" aria-live="polite">${gelembung}</div>
      <${Maskot} id=${idTampil} pose=${pose} bingkai=${bingkai} kelas="besar bob" />
      <p class="ket"><b>${namaDari(idTampil)}</b> · ${fase === 'terhubung' ? TEKS_MODE[mode] : 'tidak terhubung'}</p>
    </section>
    ${keadaan.izin.length ? html`<div class="banner izin-banner" role="alert"><span>${keadaan.izin.length} permintaan menunggu persetujuanmu</span><button onClick=${() => pindah('izin')}>Buka ›</button></div>` : null}
    ${bekerja && keadaan.tugas ? html`<section class="kartu tugas">
      <div><b>${keadaan.tugas.judul}</b><small>${jejak && fasePakaiAlat(langkah?.fase) ? jejak.ringkas : langkah ? langkah.judul : 'Memulai…'}</small></div>
      <button class="bahaya" onClick=${() => klien.hentikan()}>Hentikan</button></section>` : null}
    <h3 class="sub">Laptop <span>${sistem ? 'langsung' : 'menunggu data'}</span></h3>
    <section class="kartu status">
      <${Meter} nama="CPU" nilai=${sistem?.cpu} /><${Meter} nama="Memori" nilai=${sistem?.ram} /><${Meter} nama="Disk" nilai=${sistem?.disk} />
      <p class="redup kecil">Baterai: ${typeof sistem?.baterai === 'number' ? Math.round(sistem.baterai) + '%' : 'belum terbaca'}</p>
    </section>
    ${status.perangkat?.lingkup === 'lihat' || fase !== 'terhubung' ? null : html`<h3 class="sub">Layar laptop</h3><${LayarLaptop} key=${klien.layarTerpilih() ?? 'otomatis'} klien=${klien} />`}
    <h3 class="sub">Terakhir <button class="tautan" onClick=${() => pindah('perintah')}>buka obrolan ›</button></h3>
    ${terakhir.length ? html`<div class="daftar">${terakhir.map((m) => html`<button key=${m.seq} class="baris" onClick=${() => pindah('perintah')}>
      <span class="kecil-tag">${m.d === 'pengguna' ? `Kamu → ${namaDari(m.a)}` : namaDari(m.a)} · ${jam(m.t)}</span><span class="potong">${ringkasPesan(m)}</span></button>`)}</div>`
      : html`<p class="redup kosong">Belum ada percakapan. Mulai dari tab Perintah.</p>`}
    <h3 class="sub">Rekap kerja <span>${(status.rekap ?? []).length ? (status.rekap ?? []).length + ' tugas' : ''}</span></h3>
    <${RekapKerja} rekap=${status.rekap ?? []} />
    <h3 class="sub">Perangkat ini</h3>
    <section class="kartu perangkat">
      <p><b>${status.perangkat?.nama ?? 'Perangkat ini'}</b><small>${status.perangkat?.lingkup === 'lihat' ? 'hanya melihat' : 'kendali penuh'}</small></p>
      ${status.perangkat?.lingkup === 'lihat' ? null : html`<${Notifikasi} klien=${klien} />`}
      <${PilihTema} />
      <${PilihGayaMaskot} />
      <div class="baris-tombol">
        <button class="bahaya" onClick=${() => { if (confirm('Hentikan semua tugas sekarang?')) klien.berhentiDarurat(); }}>Berhenti darurat</button>
        <button onClick=${() => { if (confirm('Lepas perangkat ini? Kamu perlu kode pairing baru untuk menyambung lagi.')) klien.keluar(); }}>Lepas perangkat</button>
      </div>
    </section>
  </main>`;
}

export function Perintah({ klien, status, pindah, aktif = 'atz', setAktif = () => {} }) {
  const { keadaan, fase } = status;
  const pesan = status.pesan.filter((m) => m.a === aktif);
  const [teks, setTeks] = useState('');
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  const [kirimSibuk, setKirimSibuk] = useState(false);
  /** Lampiran yang sudah diunggah ke Kotak untuk pesan berikutnya (nama di Kotak), dan unggahan yang sedang berjalan. */
  const [lampiran, setLampiran] = useState(/** @type {string[]} */ ([]));
  const [mengunggah, setMengunggah] = useState(/** @type {string | null} */ (null));
  const pilihBerkas = useRef(/** @type {HTMLInputElement | null} */ (null));
  const bawah = useRef(/** @type {HTMLDivElement | null} */ (null));
  const bingkai = useDetak();
  const mode = modeTampil(keadaan, Date.now());
  const bekerja = mode === 'jalan' || mode === 'izin';
  const bekerjaDi = keadaan.tugas?.asisten ?? 'atz';
  const bekerjaDiSini = bekerja && bekerjaDi === aktif;
  const bekerjaLain = bekerja && !bekerjaDiSini;

  useEffect(() => { bawah.current?.scrollIntoView({ block: 'end' }); }, [pesan.length, bekerja]);

  /** Nilai terbaru untuk callback suara (dibuat sekali, jadi tidak boleh menangkap nilai lama). */
  const terbaru = useRef({ aktif, bekerja, fase, kirimSibuk, otomatis: false, lampiran: /** @type {string[]} */ ([]), mengunggah: /** @type {string | null} */ (null) });
  const [otomatis, setOtomatis] = useState(() => { try { return localStorage.getItem('atz.suaraKirim') === 'ya'; } catch { return false; } });
  terbaru.current = { aktif, bekerja, fase, kirimSibuk, otomatis, lampiran, mengunggah };
  const [mendengar, setMendengar] = useState(false);
  const pengenal = useRef(/** @type {ReturnType<typeof buatPengenal> | null} */ (null));
  const Suara = cariPengenal();

  async function kirimIsi(/** @type {string} */ isi) {
    const t = terbaru.current;
    if ((!isi && !t.lampiran.length) || t.mengunggah || t.kirimSibuk || t.bekerja || t.fase !== 'terhubung') return false;
    setKirimSibuk(true); setGalat(null);
    const r = await klien.kirim(gabungLampiran(isi, t.lampiran), t.aktif);
    setKirimSibuk(false);
    if (r.ok) { setTeks(''); setLampiran([]); } else setGalat(r.galat);
    return r.ok;
  }
  /** Berkas dari tombol lampiran langsung diunggah ke Kotak; namanya ikut pesan berikutnya. */
  async function lampirkan(/** @type {Event} */ e) {
    const el = /** @type {HTMLInputElement} */ (e.target);
    const f = el.files?.[0]; el.value = '';
    if (!f) return;
    if (lampiran.length >= MAKS_LAMPIRAN) { setGalat(`Maksimal ${MAKS_LAMPIRAN} lampiran per pesan.`); return; }
    setMengunggah(f.name); setGalat(null);
    const r = await klien.kotakUnggah(f, f);
    setMengunggah(null);
    if (r.ok) setLampiran((x) => (x.includes(r.nama) ? x : [...x, r.nama])); else setGalat(`Lampiran gagal: ${r.galat ?? 'tidak terkirim'}`);
  }
  async function kirim(/** @type {Event} */ e) {
    e.preventDefault();
    await kirimIsi(teks.trim());
  }

  useEffect(() => () => pengenal.current?.batal(), []);
  function ketukMikrofon() {
    if (!Suara) return;
    if (!pengenal.current) {
      pengenal.current = buatPengenal({
        Pengenal: Suara, aman: globalThis.isSecureContext !== false,
        padaMulai: () => { setMendengar(true); setGalat(null); },
        padaTeks: (t) => setTeks(t),
        padaSelesai: ({ teks: akhir, galat: g }) => {
          setMendengar(false);
          if (g) setGalat(g);
          if (akhir) { setTeks(akhir); if (terbaru.current.otomatis) void kirimIsi(akhir); }
        },
      });
    }
    if (pengenal.current.mendengar()) pengenal.current.henti(); else { setTeks(''); pengenal.current.mulai(); }
  }
  function ubahOtomatis() { const b = !otomatis; setOtomatis(b); try { localStorage.setItem('atz.suaraKirim', b ? 'ya' : 'tidak'); } catch { /* penyimpanan tidak tersedia */ } }

  return html`<main class="layar chat-layar">
    <${Kepala} fase=${fase} id=${aktif} />
    <${Pemilih} aktif=${aktif} setAktif=${setAktif} />
    <button class="masuk-bicara" onClick=${() => pindah?.('bicara')}>🎙 Mode bicara</button>
    <div class="chat" aria-live="polite">
      ${pesan.length === 0 && !bekerja ? html`<p class="redup kosong">Tulis sesuatu untuk ${namaDari(aktif)}. Balasan muncul di sini.</p>` : null}
      ${pesan.map((m) => m.d === 'asisten'
        ? html`<div key=${m.seq} class="asisten-baris"><span class="ava"><${Maskot} id=${m.a} pose="diam" bingkai=${0} kelas="kecil" /></span><div class="gl as md-gl"><${Markdown} teks=${m.teks} /><time>${jam(m.t)}</time></div></div>`
        : m.d === 'pengguna' ? html`<${GelembungSaya} key=${m.seq} m=${m} />`
        : m.d === 'gambar' ? html`<${Tangkapan} key=${m.seq} klien=${klien} m=${m} />`
        : html`<div key=${m.seq} class=${'catatan ' + m.d} role=${m.d === 'galat' ? 'alert' : null}>${m.teks}</div>`)}
      ${bekerjaDiSini ? html`<div class="asisten-baris"><span class="ava"><${Maskot} id=${aktif} pose=${turunkanPose(keadaan, Date.now())} bingkai=${bingkai} kelas="kecil" /></span><div class="gl as mengetik" aria-label=${namaDari(aktif) + ' sedang menyusun jawaban'}><i></i><i></i><i></i></div></div>` : null}
      ${keadaan.izin.length ? html`<div class="catatan izin-tunggu" role="status"><b>Menunggu persetujuanmu</b><span>${keadaan.izin[0].judul}</span><button onClick=${() => pindah?.('izin')}>Tinjau ›</button></div>` : null}
      ${bekerjaLain ? html`<div class="catatan" role="status">${namaDari(bekerjaDi)} sedang bekerja. Tunggu sampai selesai atau hentikan dulu.</div>` : null}
      ${bekerjaDiSini && keadaan.jejak.length && fasePakaiAlat(keadaan.tugas?.langkah[keadaan.tugas.idx]?.fase) ? html`<div class="catatan alat" aria-live="polite">${keadaan.jejak.at(-1)?.ringkas}…</div>` : null}
      <div ref=${bawah}></div>
    </div>
    ${galat ? html`<p class="galat bar-galat" role="alert">${galat}</p>` : null}
    ${lampiran.length || mengunggah ? html`<ul class="lampiran-siap" aria-label="Lampiran untuk pesan berikutnya">
      ${lampiran.map((n) => html`<li key=${n} class="chip-lampiran"><span aria-hidden="true">${ikonLampiran(n)}</span><span class="potong">${n}</span>
        <button type="button" aria-label=${'Lepas lampiran ' + n} title="Lepas dari pesan (berkas tetap di Kotak)" onClick=${() => setLampiran((x) => x.filter((y) => y !== n))}>×</button></li>`)}
      ${mengunggah ? html`<li class="chip-lampiran unggah" role="status"><span aria-hidden="true">⏳</span><span class="potong">Mengunggah ${mengunggah}…</span></li>` : null}
    </ul>` : null}
    <form class="ketik" onSubmit=${kirim}>
      <input ref=${pilihBerkas} type="file" hidden onChange=${lampirkan} />
      ${!bekerja ? html`<button type="button" class="btn lampir" aria-label="Lampirkan berkas" title="Lampirkan berkas (diunggah ke Kotak)"
        disabled=${fase !== 'terhubung' || Boolean(mengunggah) || lampiran.length >= MAKS_LAMPIRAN} onClick=${() => pilihBerkas.current?.click()}>📎</button>` : null}
      <textarea rows="1" value=${teks} placeholder=${fase === 'terhubung' ? `Ketik perintah untuk ${namaDari(aktif)}…` : 'Menunggu laptop…'} maxlength="4000" aria-label=${'Pesan untuk ' + namaDari(aktif)}
        disabled=${fase !== 'terhubung'} onInput=${(/** @type {any} */ e) => setTeks(e.currentTarget.value)}
        onKeyDown=${(/** @type {KeyboardEvent} */ e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) kirim(e); }}></textarea>
      ${Suara && !bekerja ? html`<button type="button" class=${'btn mik' + (mendengar ? ' mendengar' : '')} aria-label=${mendengar ? 'Berhenti mendengar' : 'Bicara'} aria-pressed=${mendengar} disabled=${fase !== 'terhubung'} onClick=${ketukMikrofon}>${mendengar ? '■' : '🎤'}</button>` : null}
      ${bekerja
        ? html`<button type="button" class="btn henti" aria-label="Hentikan tugas" onClick=${() => klien.hentikan()}>■</button>`
        : html`<button type="submit" class="btn" aria-label="Kirim" disabled=${(!teks.trim() && !lampiran.length) || Boolean(mengunggah) || kirimSibuk || fase !== 'terhubung'}>➤</button>`}
    </form>
    ${Suara ? html`<label class="suara-opsi"><input type="checkbox" checked=${otomatis} onChange=${ubahOtomatis} /> Kirim otomatis setelah selesai bicara</label>` : null}
  </main>`;
}

/** Ringkasan satu pesan untuk Rumah: teks tanpa penanda lampiran, ditambah jumlah lampiran. */
function ringkasPesan(/** @type {any} */ m) {
  if (m.d !== 'pengguna') return m.teks;
  const p = pisahLampiran(m.teks);
  return p.lampiran.length ? `${p.teks} 📎${p.lampiran.length}` : p.teks;
}

/** Gelembung pesan pengguna; penanda lampiran ditampilkan sebagai chip. */
function GelembungSaya({ m }) {
  const p = pisahLampiran(m.teks);
  return html`<div class="gl saya">${p.teks}
    ${p.lampiran.length ? html`<ul class="lampiran-gl" aria-label="Lampiran">${p.lampiran.map((n) => html`<li key=${n}><span aria-hidden="true">${ikonLampiran(n)}</span> ${n}</li>`)}</ul>` : null}
    <time>${jam(m.t)}</time></div>`;
}

const TEKS_RISIKO = { rendah: 'Risiko rendah', sedang: 'Risiko sedang', tinggi: 'Risiko tinggi' };

function sisaDetik(/** @type {string} */ iso, /** @type {number} */ sekarang) { return Math.max(0, Math.round((Date.parse(iso) - sekarang) / 1000)); }

/** Kartu pertanyaan (izin dengan `pertanyaan`, mis. dari Yetzirah): pilih atau ketik jawaban, Kirim atau Lewati. */
function KartuTanya({ klien, izin, bolehPutus }) {
  const butir = izin.pertanyaan ?? [];
  const [isian, setIsian] = useState(() => isianAwal(butir));
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  useDetak(1000);
  const sisa = sisaDetik(izin.kedaluwarsa, Date.now());
  const ubahIsi = (/** @type {string} */ kode, /** @type {any} */ isi) => setIsian((s) => ({ ...s, [kode]: isi }));
  async function kirim(/** @type {boolean} */ lewati) {
    if (sibuk) return;
    setGalat(null);
    const s = lewati ? null : susunJawaban(butir, isian);
    if (s && !s.ok) { setGalat(s.galat); return; }
    setSibuk(true);
    const r = await klien.putuskanIzin(izin.izinId, lewati ? 'tidak' : 'ya', s?.ok ? s.jawaban : undefined);
    setSibuk(false);
    if (!r.ok) setGalat(r.galat);
  }
  return html`<section class="kartu izin tanya" aria-label=${izin.judul}>
    <p class="risiko"><i aria-hidden="true"></i>Pertanyaan<span>${sisa > 0 ? `sisa ${Math.floor(sisa / 60)}:${String(sisa % 60).padStart(2, '0')}` : 'kedaluwarsa'}</span></p>
    <h2>${izin.judul}</h2>
    ${izin.rinci ? html`<p class="redup">${izin.rinci}</p>` : null}
    ${butir.map((b) => { const isi = isian[b.kode]; return html`<fieldset key=${b.kode} class="butir" disabled=${!bolehPutus || sibuk}>
      <legend>${b.teks}${b.wajib ? null : html` <small class="redup">(boleh kosong)</small>`}</legend>
      ${b.jenis === 'teks'
        ? html`<textarea rows="2" maxlength="2000" value=${isi.teks} onInput=${(/** @type {any} */ e) => ubahIsi(b.kode, { ...isi, teks: e.currentTarget.value })}></textarea>`
        : html`${[...(b.pilihan ?? []), ...(b.bolehLain ? [{ nilai: NILAI_LAIN, label: 'Lainnya…' }] : [])].map((o) => html`<label key=${o.nilai} class=${'opsi' + (isi.pilih.includes(o.nilai) ? ' dipilih' : '')}>
            <input type=${b.jenis === 'ganda' ? 'checkbox' : 'radio'} name=${izin.izinId + b.kode} checked=${isi.pilih.includes(o.nilai)} onChange=${() => ubahIsi(b.kode, ketuk(b, isi, o.nilai))} />
            <span><b>${o.label}</b>${o.keterangan ? html`<small>${o.keterangan}</small>` : null}</span></label>`)}
          ${isi.pilih.includes(NILAI_LAIN) ? html`<input class="lain" maxlength="200" placeholder="Tulis pilihanmu" value=${isi.lain} onInput=${(/** @type {any} */ e) => ubahIsi(b.kode, { ...isi, lain: e.currentTarget.value })} />` : null}`}
    </fieldset>`; })}
    ${galat ? html`<p class="galat" role="alert">${galat}</p>` : null}
    ${bolehPutus
      ? html`<div class="baris-tombol"><button disabled=${sibuk} onClick=${() => kirim(true)}>Lewati</button><button class="utama" disabled=${sibuk} onClick=${() => kirim(false)}>Kirim jawaban</button></div>`
      : html`<p class="redup kecil">Perangkat ini hanya melihat; jawaban dikirim dari HP kendali.</p>`}
  </section>`;
}

function KartuIzin({ klien, izin, bolehPutus }) {
  if (izin.pertanyaan?.length) return html`<${KartuTanya} klien=${klien} izin=${izin} bolehPutus=${bolehPutus} />`;
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  useDetak(1000);
  const sisa = sisaDetik(izin.kedaluwarsa, Date.now());
  async function putus(/** @type {'ya' | 'tidak'} */ k) {
    if (sibuk) return;
    setSibuk(true); setGalat(null);
    const r = await klien.putuskanIzin(izin.izinId, k);
    setSibuk(false);
    if (!r.ok) setGalat(r.galat);
  }
  return html`<section class=${'kartu izin ' + izin.risiko} aria-label=${izin.judul}>
    <p class="risiko"><i aria-hidden="true"></i>${TEKS_RISIKO[izin.risiko] ?? izin.risiko}<span>${sisa > 0 ? `sisa ${Math.floor(sisa / 60)}:${String(sisa % 60).padStart(2, '0')}` : 'kedaluwarsa'}</span></p>
    <h2>${izin.judul}</h2>
    ${izin.rinci ? html`<p class="redup">${izin.rinci}</p>` : null}
    ${izin.pratinjau != null ? html`<pre class="pratinjau" tabindex="0" aria-label="Isi yang akan ditulis">${izin.pratinjau}</pre>` : null}
    ${galat ? html`<p class="galat" role="alert">${galat}</p>` : null}
    ${bolehPutus
      ? html`<div class="baris-tombol"><button disabled=${sibuk} onClick=${() => putus('tidak')}>Tolak</button><button class="utama" disabled=${sibuk} onClick=${() => putus('ya')}>Setujui</button></div>`
      : html`<p class="redup kecil">Perangkat ini hanya melihat; persetujuan dilakukan dari HP kendali.</p>`}
  </section>`;
}

export function Izin({ klien, status }) {
  const { keadaan, fase } = status;
  const bingkai = useDetak();
  const daftar = keadaan.izin;
  return html`<main class="layar">
    <${Kepala} fase=${fase} judul="Persetujuan" id=${keadaan.tugas?.asisten ?? 'atz'} />
    ${daftar.length === 0
      ? html`<section class="stage"><${Maskot} pose=${fase === 'terhubung' ? 'diam' : 'menunggu'} bingkai=${bingkai} kelas="besar bob" /><p class="ket">Tidak ada yang menunggu persetujuanmu.</p></section>`
      : html`<p class="redup">${namaDari(keadaan.tugas?.asisten)} berhenti sampai kamu menjawab. Periksa isinya sebelum menyetujui; isi berkas atau halaman web yang pernah dibaca bisa memuat instruksi yang menyesatkan.</p>
        ${daftar.map((z) => html`<${KartuIzin} key=${z.izinId} klien=${klien} izin=${z} bolehPutus=${status.perangkat?.lingkup !== 'lihat' && fase === 'terhubung'} />`)}`}
  </main>`;
}

const ukuranTeks = (/** @type {number} */ b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

/** Layar Presentasi: HP mengendalikan PDF yang tampil di layar laptop. */
/**
 * Trackpad: satu jari menggeser penunjuk di layar laptop, ketuk = klik, dua jari menggulir.
 * Gerakan dikumpulkan dan dikirim paling sering tiap 40 ms, satu permintaan pada satu waktu.
 * @param {{ klien: ReturnType<typeof import('./klien.js').buatKlien>, aktif: boolean }} p
 */
function Trackpad({ klien, aktif }) {
  const papan = useRef(/** @type {HTMLDivElement | null} */ (null));
  const st = useRef({ x: 0, y: 0, mulai: 0, jarak: 0, jari: 0, dx: 0, dy: 0, gulir: 0, terbang: false, pewaktu: /** @type {any} */ (null) });
  const GAIN = 1.6;
  const kirim = async () => {
    const a = st.current;
    if (a.terbang) return;
    a.pewaktu = null;
    const { dx, dy, gulir } = a;
    if (!dx && !dy && !gulir) return;
    a.dx = 0; a.dy = 0; a.gulir = 0; a.terbang = true;
    try {
      if (dx || dy) await klien.penunjuk({ aksi: 'gerak', dx: Math.max(-1, Math.min(1, dx)), dy: Math.max(-1, Math.min(1, dy)) });
      if (gulir) await klien.penunjuk({ aksi: 'gulir', dy: Math.max(-1000, Math.min(1000, Math.round(gulir))) });
    } finally { a.terbang = false; if ((a.dx || a.dy || a.gulir) && !a.pewaktu) a.pewaktu = setTimeout(kirim, 40); }
  };
  const jadwal = () => { const a = st.current; if (!a.pewaktu && !a.terbang) a.pewaktu = setTimeout(kirim, 40); };
  const titik = (/** @type {TouchEvent} */ e) => { const t = e.touches; let x = 0, y = 0; for (let i = 0; i < t.length; i++) { x += t[i].clientX; y += t[i].clientY; } return { x: x / t.length, y: y / t.length, n: t.length }; };
  const mulai = (/** @type {TouchEvent} */ e) => { e.preventDefault(); const a = st.current; const p = titik(e); a.x = p.x; a.y = p.y; a.jari = Math.max(a.jari, p.n); if (e.touches.length === 1) { a.mulai = Date.now(); a.jarak = 0; a.jari = 1; } };
  const geser = (/** @type {TouchEvent} */ e) => {
    e.preventDefault();
    const a = st.current; const r = papan.current?.getBoundingClientRect(); if (!r || !aktif) return;
    const p = titik(e); const mx = p.x - a.x, my = p.y - a.y; a.x = p.x; a.y = p.y;
    a.jarak += Math.abs(mx) + Math.abs(my); a.jari = Math.max(a.jari, p.n);
    if (p.n >= 2) a.gulir -= my * 3; /* geser ke atas = isi halaman naik (seperti layar sentuh) */ else { a.dx += (mx / r.width) * GAIN; a.dy += (my / r.height) * GAIN; }
    jadwal();
  };
  const selesai = (/** @type {TouchEvent} */ e) => {
    e.preventDefault();
    const a = st.current;
    if (e.touches.length > 0) return;
    if (aktif && a.jari === 1 && a.jarak < 10 && Date.now() - a.mulai < 350) void klien.penunjuk({ aksi: 'klik' });
    a.jari = 0;
  };
  return html`<div class="papan" ref=${papan} role="application" aria-label="Trackpad penunjuk" style=${aktif ? '' : 'opacity:.5'} onTouchStart=${mulai} onTouchMove=${geser} onTouchEnd=${selesai} onTouchCancel=${selesai}>
    <span>Geser = gerakkan penunjuk · Ketuk = klik · Dua jari = gulir</span></div>
    <div class="baris-tombol atas-kecil">
      <button disabled=${!aktif} onClick=${() => klien.penunjuk({ aksi: 'klik' })}>Klik</button>
      <button disabled=${!aktif} onClick=${() => klien.penunjuk({ aksi: 'klik', ganda: true })}>Klik ganda</button>
    </div>`;
}

export function Presentasi({ klien, status }) {
  const { keadaan, fase } = status;
  const layarId = klien.layarTerpilih();
  const p = presentasiUntuk(keadaan, layarId);
  const bisa = status.perangkat?.lingkup !== 'lihat' && fase === 'terhubung';
  const [daftar, setDaftar] = useState(/** @type {{ nama: string, ukuran: number }[] | null} */ (null));
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  const [sibuk, setSibuk] = useState(false);
  const [loncat, setLoncat] = useState('');
  const muat = async () => { const r = await klien.daftarPresentasi(); setGalat(r.galat); setDaftar(r.ok ? r.berkas : []); };
  useEffect(() => { if (fase === 'terhubung' && !p) void muat(); }, [fase, !!p, layarId]);
  const jalankan = async (/** @type {() => Promise<{ ok: boolean, galat: string | null }>} */ f) => { setSibuk(true); const r = await f(); setSibuk(false); setGalat(r.ok ? null : r.galat); };
  const ke = Number(loncat);
  const [alamat, setAlamat] = useState('');
  const [tinjau, setTinjau] = useState(/** @type {{ host: string, href: string } | null} */ (null));
  const tekan = (/** @type {string} */ tombol) => jalankan(() => klien.tekanTombolPresentasi(tombol));
  const periksa = () => {
    let u; try { u = new URL(alamat.trim()); } catch { setGalat('Alamat tidak sah.'); return; }
    if (u.protocol !== 'https:') { setGalat('Hanya alamat https yang diizinkan.'); return; }
    setGalat(null); setTinjau({ host: u.hostname, href: u.href });
  };
  return html`<main class="layar">
    <${Kepala} fase=${fase} judul="Layar laptop" />
    <${PemilihLayar} klien=${klien} />
    ${p?.jenis === 'url' ? html`<section class="kartu presentasi">
      <p class="redup">Alamat web tampil layar penuh di laptop</p>
      <h3>${p.berkas}</h3>
      <p class="url-penuh">${p.url}</p>
      <div class="baris-tombol">
        <button disabled=${!bisa || sibuk} onClick=${() => tekan('ArrowLeft')}>‹ Sebelumnya</button>
        <button class="utama-kecil" disabled=${!bisa || sibuk} onClick=${() => tekan('ArrowRight')}>Berikutnya ›</button>
      </div>
      <div class="baris-tombol atas-kecil">
        <button disabled=${!bisa || sibuk} onClick=${() => tekan('PageUp')}>▲ Gulir atas</button>
        <button disabled=${!bisa || sibuk} onClick=${() => tekan('PageDown')}>▼ Gulir bawah</button>
        <button disabled=${!bisa || sibuk} onClick=${() => tekan('Space')}>Spasi</button>
      </div>
      <${Trackpad} klien=${klien} aktif=${bisa && !sibuk} />
      <p class="redup kecil">Tombol dikirim ke halaman seperti keyboard. Cocok untuk deck web (Google Slides, reveal.js); situs lain mungkin memakai kontrol sendiri. Esc di laptop menutup.</p>
      <button class="bahaya lebar" disabled=${!bisa || sibuk} onClick=${() => jalankan(() => klien.tutupPresentasi())}>Tutup presentasi</button>
    </section>` : p ? html`<section class="kartu presentasi">
      <p class="redup">Sedang tampil di laptop</p>
      <h3>${p.berkas}</h3>
      <div class="halaman" aria-live="polite">Halaman <b>${p.halaman}</b> dari ${p.total}</div>
      <div class="baris-tombol">
        <button disabled=${!bisa || sibuk || p.halaman <= 1} onClick=${() => jalankan(() => klien.pindahHalaman({ arah: 'mundur' }))}>‹ Sebelumnya</button>
        <button class="utama-kecil" disabled=${!bisa || sibuk || p.halaman >= p.total} onClick=${() => jalankan(() => klien.pindahHalaman({ arah: 'maju' }))}>Berikutnya ›</button>
      </div>
      <form class="loncat" onSubmit=${(/** @type {Event} */ e) => { e.preventDefault(); if (Number.isInteger(ke) && ke >= 1) { void jalankan(() => klien.pindahHalaman({ halaman: ke })); setLoncat(''); } }}>
        <input type="number" inputmode="numeric" min="1" max=${p.total} placeholder="Loncat ke halaman" aria-label="Loncat ke halaman" value=${loncat} onInput=${(/** @type {any} */ e) => setLoncat(e.target.value)} />
        <button type="submit" disabled=${!bisa || sibuk || !Number.isInteger(ke) || ke < 1}>Pergi</button>
      </form>
      <button class="bahaya lebar" disabled=${!bisa || sibuk} onClick=${() => jalankan(() => klien.tutupPresentasi())}>Tutup presentasi</button>
    </section>` : html`<section>
      <p class="redup">Pilih PDF untuk ditampilkan di layar laptop. Jalankan aplikasi layar laptop lebih dulu (npm start -w layar-laptop). Letakkan berkas di folder presentasi di dalam folder kerja.</p>
      ${daftar === null ? html`<p class="ket">Memuat…</p>` : daftar.length === 0 ? html`<p class="ket">Belum ada PDF di folder presentasi.</p>` : daftar.map((b) => html`<div key=${b.nama} class="kartu berkas">
        <div><b>${b.nama}</b><small>${ukuranTeks(b.ukuran)}</small></div>
        <button class="utama-kecil" disabled=${!bisa || sibuk} onClick=${() => jalankan(() => klien.bukaPresentasi(b.nama))}>Tampilkan</button></div>`)}
      <div class="baris-tombol"><button onClick=${() => muat()}>Muat ulang daftar</button></div>
      <h3 class="sub">Atau tampilkan alamat web</h3>
      <form class="loncat" onSubmit=${(/** @type {Event} */ e) => { e.preventDefault(); periksa(); }}>
        <input type="url" inputmode="url" placeholder="https://…" aria-label="Alamat web untuk dipresentasikan" value=${alamat} onInput=${(/** @type {any} */ e) => { setAlamat(e.target.value); setTinjau(null); }} />
        <button type="submit" disabled=${!bisa || !alamat.trim()}>Periksa</button>
      </form>
      ${tinjau ? html`<div class="kartu tinjau">
        <p class="redup">Akan dibuka layar penuh di laptop:</p>
        <b>${tinjau.host}</b>
        <p class="url-penuh">${tinjau.href}</p>
        <p class="redup kecil">Pastikan alamatnya benar dan situsnya publik. Halaman web tampil apa adanya di layar laptop, tanpa login Anda.</p>
        <div class="baris-tombol">
          <button onClick=${() => setTinjau(null)}>Batal</button>
          <button class="utama-kecil" disabled=${!bisa || sibuk} onClick=${async () => { await jalankan(() => klien.bukaUrlPresentasi(tinjau.href)); setTinjau(null); setAlamat(''); }}>Tampilkan di laptop</button>
        </div></div>` : null}
    </section>`}
    ${galat ? html`<p class="galat-teks" role="alert">${galat}</p>` : null}
  </main>`;
}

function Pemilih({ aktif, setAktif }) {
  return html`<div class="pemilih" role="tablist" aria-label="Pilih asisten">${ASISTEN_ADA.map(([id, nama, peran]) =>
    html`<button key=${id} role="tab" aria-selected=${aktif === id} onClick=${() => setAktif(id)}><span class="ava"><${Maskot} id=${id} pose="diam" bingkai=${0} kelas="kecil" /></span><b>${nama}</b><small>${peran}</small></button>`)}</div>`;
}

/**
 * Mode Bicara: layar penuh, maskot di tengah. Ketuk maskot untuk bicara; ucapan langsung dikirim, status kerja tampil di bawah
 * maskot, dan balasan muncul sebagai gelembung (dibacakan bila suara balasan dinyalakan). Izin muncul di layar yang sama.
 */
export function Bicara({ klien, status, pindah, aktif, setAktif }) {
  const { keadaan, fase } = status;
  const bingkai = useDetak();
  const sekarang = Date.now();
  const mode = modeTampil(keadaan, sekarang);
  const bekerja = mode === 'jalan' || mode === 'izin';
  const id = (bekerja ? keadaan.tugas?.asisten : null) ?? aktif;
  const Suara = cariPengenal();
  const [mendengar, setMendengar] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [caption, setCaption] = useState('');
  const [galat, setGalat] = useState(/** @type {string | null} */ (null));
  const [tutupSeq, setTutupSeq] = useState(0);
  const [ucap, setUcap] = useState(() => { try { return localStorage.getItem('atz.suaraBalas') === 'ya'; } catch { return false; } });
  const pengenal = useRef(/** @type {ReturnType<typeof buatPengenal> | null} */ (null));
  const awal = useRef(status.pesan.at(-1)?.seq ?? 0);   // balasan lama tidak ikut muncul saat layar dibuka
  const diucapkan = useRef(0);
  const terbaru = useRef({ aktif, fase, bekerja });
  terbaru.current = { aktif, fase, bekerja };

  const balasan = status.pesan.filter((m) => m.d === 'asisten' && m.a === id && m.seq > awal.current && m.seq > tutupSeq).at(-1) ?? null;
  const tahap = tahapBicara({ keadaan, fase, mendengar, mengirim, galat, sekarang });
  const bisaKendali = status.perangkat?.lingkup !== 'lihat';

  // Layar tetap menyala selama Mode Bicara (bila peramban mendukung).
  useEffect(() => {
    /** @type {any} */ let kunci = null; let batal = false;
    const minta = async () => { try { if (!batal && document.visibilityState === 'visible') kunci = await /** @type {any} */ (navigator).wakeLock?.request('screen'); } catch { /* ditolak atau tidak didukung */ } };
    void minta();
    const ulang = () => { void minta(); };
    document.addEventListener('visibilitychange', ulang);
    return () => { batal = true; document.removeEventListener('visibilitychange', ulang); void kunci?.release?.().catch?.(() => {}); };
  }, []);

  // Keluar dari layar ini: mikrofon dan suara dimatikan.
  useEffect(() => () => { pengenal.current?.batal(); try { speechSynthesis.cancel(); } catch { /* tidak didukung */ } }, []);

  // Balasan baru: bacakan bila suara balasan menyala.
  useEffect(() => {
    if (!balasan || !ucap || diucapkan.current >= balasan.seq) return;
    diucapkan.current = balasan.seq;
    try {
      const teks = teksUcapan(balasan.teks);
      if (!teks || !('speechSynthesis' in globalThis)) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(teks); u.lang = 'id-ID';
      speechSynthesis.speak(u);
    } catch { /* suara balasan opsional */ }
  }, [balasan?.seq, ucap]);

  async function kirimUcapan(/** @type {string} */ isi) {
    const t = terbaru.current;
    if (!isi || t.bekerja || t.fase !== 'terhubung') return;
    setMengirim(true); setGalat(null); setCaption(isi);
    setTutupSeq(status.pesan.at(-1)?.seq ?? 0);   // gelembung sebelumnya hilang saat ucapan baru dikirim
    const r = await klien.kirim(isi, t.aktif);
    setMengirim(false);
    if (!r.ok) setGalat(r.galat);
  }

  function ketukMaskot() {
    if (!Suara || bekerja || fase !== 'terhubung' || !bisaKendali) return;
    if (!pengenal.current) {
      pengenal.current = buatPengenal({
        Pengenal: Suara, aman: globalThis.isSecureContext !== false,
        padaMulai: () => { setMendengar(true); setGalat(null); },
        padaTeks: (t) => setCaption(t),
        padaSelesai: ({ teks, galat: g }) => { setMendengar(false); if (g) { setGalat(g); setCaption(''); } else if (teks) void kirimUcapan(teks); else setCaption(''); },
      });
    }
    if (pengenal.current.mendengar()) pengenal.current.henti();
    else { try { speechSynthesis.cancel(); } catch { /* tidak didukung */ } setCaption(''); pengenal.current.mulai(); }
  }
  function ubahUcap() { const b = !ucap; setUcap(b); if (!b) { try { speechSynthesis.cancel(); } catch { /* tidak didukung */ } } try { localStorage.setItem('atz.suaraBalas', b ? 'ya' : 'tidak'); } catch { /* penyimpanan tidak tersedia */ } }
  const pilih = (/** @type {string} */ a) => { if (!bekerja && !mendengar) setAktif(a); };

  return html`<main class=${'bicara tahap-' + tahap.tahap}>
    <div class="bicara-atas">
      <button class="bicara-ikon" aria-label="Keluar dari mode bicara" onClick=${() => pindah('perintah')}>✕</button>
      <div class="bicara-pilih" role="tablist" aria-label="Pilih asisten">${ASISTEN_ADA.map(([a, nama]) => html`<button key=${a} role="tab" aria-selected=${aktif === a} aria-label=${nama} disabled=${bekerja || mendengar} onClick=${() => pilih(a)}><span class="ava"><${Maskot} id=${a} pose="diam" bingkai=${0} kelas="kecil" /></span></button>`)}</div>
      ${'speechSynthesis' in globalThis ? html`<button class=${'bicara-ikon' + (ucap ? ' nyala' : '')} aria-label=${ucap ? 'Matikan suara balasan' : 'Nyalakan suara balasan'} aria-pressed=${ucap} onClick=${ubahUcap}>${ucap ? '🔊' : '🔇'}</button>` : html`<span class="bicara-ikon kosong"></span>`}
    </div>

    <div class="bicara-tengah">
      <div class="bicara-balasan" aria-live="polite">
        ${balasan ? html`<button class="gelembung" key=${balasan.seq} aria-label="Tutup balasan" onClick=${() => setTutupSeq(balasan.seq)}><b class="gelembung-nama">${namaDari(balasan.a)}</b><${Markdown} teks=${balasan.teks} /></button>` : null}
      </div>
      ${Suara
        ? html`<button class=${'bicara-maskot ' + tahap.tahap} aria-label=${mendengar ? 'Berhenti mendengarkan' : 'Ketuk untuk bicara'} aria-pressed=${mendengar} disabled=${bekerja || fase !== 'terhubung' || !bisaKendali} onClick=${ketukMaskot}>
            <span class="cincin" aria-hidden="true"></span><span class="cincin dua" aria-hidden="true"></span>
            <${Maskot} id=${id} pose=${tahap.pose} bingkai=${bingkai} kelas="bicara-kanvas" />
          </button>`
        : html`<div class="bicara-maskot tanpa-suara"><${Maskot} id=${id} pose=${tahap.pose} bingkai=${bingkai} kelas="bicara-kanvas" /></div>`}
      <p class=${'bicara-status ' + tahap.tahap} role="status"><i aria-hidden="true"></i>${tahap.teks}</p>
      <p class="bicara-caption" aria-live="polite">${caption ? (mendengar ? caption : '“' + caption + '”') : ''}</p>
    </div>

    <div class="bicara-bawah">
      ${!Suara ? html`<p class="redup kecil tengah">Peramban ini belum mendukung pengenalan suara. Gunakan obrolan teks.</p>` : null}
      ${!bisaKendali ? html`<p class="redup kecil tengah">Perangkat ini hanya melihat; bicara dilakukan dari HP kendali.</p>` : null}
      ${keadaan.izin.map((z) => html`<${KartuIzin} key=${z.izinId} klien=${klien} izin=${z} bolehPutus=${bisaKendali && fase === 'terhubung'} />`)}
      ${bekerja ? html`<button class="bahaya lebar" onClick=${() => klien.hentikan()}>■ Hentikan</button>` : null}
      <button class="tautan tengah" onClick=${() => pindah('perintah')}>⌨ Pakai obrolan teks</button>
    </div>
  </main>`;
}

/** Kotak: kirim berkas ke laptop, ambil berkas dari laptop, dan tukar teks clipboard. Semua hanya dari HP kendali. */
export function Kotak({ klien, status }) {
  const bisa = status.perangkat?.lingkup !== 'lihat' && status.fase === 'terhubung';
  const [berkas, setBerkas] = useState(/** @type {{ nama: string, ukuran: number, diubah: string }[]} */ ([]));
  const [maks, setMaks] = useState(25 * 1024 * 1024);
  const [info, setInfo] = useState(/** @type {{ jenis: 'ok' | 'galat', teks: string } | null} */ (null));
  const [sibuk, setSibuk] = useState(false);
  const [teks, setTeks] = useState('');
  const [dariLaptop, setDariLaptop] = useState(/** @type {string | null} */ (null));
  const muat = async () => { const r = await klien.kotakDaftar(); if (r.ok) { setBerkas(r.berkas); setMaks(r.maks); } else setInfo({ jenis: 'galat', teks: r.galat ?? 'Gagal memuat.' }); };
  useEffect(() => { if (bisa) void muat(); }, [bisa]);

  async function pilih(/** @type {Event} */ e) {
    const el = /** @type {HTMLInputElement} */ (e.target);
    const f = el.files?.[0]; el.value = '';
    if (!f) return;
    if (f.size > maks) { setInfo({ jenis: 'galat', teks: `Berkas ${ukuranTeks(f.size)} melebihi batas ${ukuranTeks(maks)}.` }); return; }
    setSibuk(true); setInfo(null);
    const r = await klien.kotakUnggah(f, f);
    setSibuk(false);
    if (r.ok) { setInfo({ jenis: 'ok', teks: `Terkirim ke laptop: ${r.nama}` }); void muat(); } else setInfo({ jenis: 'galat', teks: r.galat ?? 'Gagal mengirim.' });
  }
  async function unduh(/** @type {string} */ nama) {
    setInfo(null);
    const r = await klien.kotakAmbil(nama);
    if (!r.ok || !r.blob) { setInfo({ jenis: 'galat', teks: r.galat ?? 'Gagal mengunduh.' }); return; }
    const url = URL.createObjectURL(r.blob);
    const a = document.createElement('a'); a.href = url; a.download = nama; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  async function hapus(/** @type {string} */ nama) {
    if (!confirm(`Pindahkan "${nama}" ke .sampah di laptop?`)) return;
    const r = await klien.kotakHapus(nama);
    if (r.ok) void muat(); else setInfo({ jenis: 'galat', teks: r.galat ?? 'Gagal menghapus.' });
  }
  async function kirimTeks() {
    if (!teks.trim()) return;
    setSibuk(true); setInfo(null);
    const r = await klien.klipTulis(teks);
    setSibuk(false);
    setInfo(r.ok ? { jenis: 'ok', teks: 'Tersalin ke clipboard laptop.' } : { jenis: 'galat', teks: r.galat ?? 'Gagal.' });
    if (r.ok) setTeks('');
  }
  async function ambilTeks() {
    setSibuk(true); setInfo(null); setDariLaptop(null);
    const r = await klien.klipBaca();
    setSibuk(false);
    if (!r.ok) setInfo({ jenis: 'galat', teks: r.galat ?? 'Gagal.' });
    else if (!r.teks) setInfo({ jenis: 'ok', teks: 'Clipboard laptop kosong atau bukan teks.' });
    else setDariLaptop(r.teks);
  }
  async function salinKeHp() {
    try { await navigator.clipboard.writeText(dariLaptop ?? ''); setInfo({ jenis: 'ok', teks: 'Tersalin ke clipboard HP.' }); }
    catch { setInfo({ jenis: 'galat', teks: 'HP menolak akses clipboard. Tekan lama teks lalu pilih Salin.' }); }
  }

  return html`<main class="layar kotak">
    <h1>Kotak</h1>
    ${!bisa ? html`<p class="redup">${status.fase !== 'terhubung' ? 'Menunggu laptop…' : 'Perangkat ini hanya melihat; Kotak dipakai dari HP kendali.'}</p>` : html`
    <section class="kartu">
      <h2>Berkas</h2>
      <label class="tombol-k unggah"><input type="file" onChange=${pilih} disabled=${sibuk} />${sibuk ? 'Mengirim…' : '⬆ Kirim berkas ke laptop'}</label>
      <p class="redup kecil">Maksimal ${ukuranTeks(maks)}. Tersimpan di folder <code>kotak</code> pada folder kerja laptop; berkas yang bisa dijalankan (.exe, .bat, .js, dll) ditolak.</p>
      <ul class="daftar-kotak">${berkas.length === 0 ? html`<li class="redup">Belum ada berkas.</li>` : berkas.map((b) => html`<li key=${b.nama}>
        <span class="nama">${b.nama}<small>${ukuranTeks(b.ukuran)} · ${new Date(b.diubah).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</small></span>
        <button class="tombol-k kecil" onClick=${() => unduh(b.nama)} aria-label=${'Unduh ' + b.nama}>⬇</button>
        <button class="tombol-k kecil bahaya" onClick=${() => hapus(b.nama)} aria-label=${'Hapus ' + b.nama}>🗑</button></li>`)}</ul>
    </section>
    <section class="kartu">
      <h2>Clipboard laptop</h2>
      <textarea rows="3" maxlength="20000" placeholder="Teks untuk disalin ke clipboard laptop" value=${teks} onInput=${(/** @type {any} */ e) => setTeks(e.target.value)}></textarea>
      <div class="baris-tombol"><button class="tombol-k" disabled=${sibuk || !teks.trim()} onClick=${kirimTeks}>Salin ke laptop</button><button class="tombol-k" disabled=${sibuk} onClick=${ambilTeks}>Ambil dari laptop</button></div>
      ${dariLaptop !== null ? html`<div class="klip-hasil"><pre>${dariLaptop}</pre><button class="tombol-k" onClick=${salinKeHp}>Salin ke HP</button></div>` : null}
      <p class="redup kecil">Hanya teks. Membaca clipboard laptop hanya terjadi saat kamu menekan tombol ini.</p>
    </section>
    ${info ? html`<p class=${'info-kotak ' + info.jenis} role="status">${info.teks}</p>` : null}`}
  </main>`;
}

export function Navigasi({ layar, pindah, jumlahIzin = 0 }) {
  const tab = [['rumah', 'Rumah', '⌂'], ['izin', 'Izin', '✓'], ['perintah', 'Perintah', '✎'], ['layar', 'Layar', '▣'], ['kotak', 'Kotak', '⇄']];
  return html`<nav class="nav" aria-label="Navigasi utama">${tab.map(([k, label, ikon]) =>
    html`<button key=${k} onClick=${() => pindah(k)} aria-current=${layar === k ? 'page' : null}><span aria-hidden="true">${ikon}</span>${label}${k === 'izin' && jumlahIzin > 0 ? html`<b class="lencana" aria-label=${jumlahIzin + ' menunggu'}>${jumlahIzin}</b>` : null}</button>`)}</nav>`;
}

export function App({ klien }) {
  const [status, setStatus] = useState(klien.ambil());
  const [aktif, setAktifState] = useState(() => { const s = globalThis.localStorage?.getItem('atz.asisten'); return ASISTEN_ADA.some(([id]) => id === s) ? /** @type {string} */ (s) : 'atz'; });
  const setAktif = (/** @type {string} */ id) => { setAktifState(id); try { globalThis.localStorage?.setItem('atz.asisten', id); } catch { /* penyimpanan penuh atau diblokir */ } };
  const [layar, setLayar] = useState(() => ({ '#perintah': 'perintah', '#izin': 'izin', '#layar': 'layar', '#bicara': 'bicara', '#kotak': 'kotak' })[globalThis.location.hash] ?? 'rumah');
  useEffect(() => klien.langganan(setStatus), [klien]);
  useEffect(() => {
    const ulang = () => { if (document.visibilityState === 'visible') klien.cobaLagi(); };
    document.addEventListener('visibilitychange', ulang);
    globalThis.addEventListener('online', ulang);
    return () => { document.removeEventListener('visibilitychange', ulang); globalThis.removeEventListener('online', ulang); };
  }, [klien]);
  const pindah = (/** @type {string} */ k) => { setLayar(k); globalThis.history.replaceState(null, '', '#' + k); };
  // Klik notifikasi saat aplikasi sudah terbuka: service worker meminta kita membuka layar Izin.
  useEffect(() => {
    const sw = globalThis.navigator?.serviceWorker;
    if (!sw) return;
    const dengar = (/** @type {MessageEvent} */ e) => { if (e.data?.jenis === 'buka-izin') pindah('izin'); };
    sw.addEventListener('message', dengar);
    return () => sw.removeEventListener('message', dengar);
  }, []);

  if (status.fase === 'pairing') return html`<${Pairing} klien=${klien} status=${status} />`;
  return html`<div class="app">
    ${layar === 'bicara' ? html`<${Bicara} klien=${klien} status=${status} pindah=${pindah} aktif=${aktif} setAktif=${setAktif} />`
      : layar === 'perintah' ? html`<${Perintah} klien=${klien} status=${status} pindah=${pindah} aktif=${aktif} setAktif=${setAktif} />`
      : layar === 'layar' ? html`<${Presentasi} klien=${klien} status=${status} />`
      : layar === 'kotak' ? html`<${Kotak} klien=${klien} status=${status} />`
      : layar === 'izin' ? html`<${Izin} klien=${klien} status=${status} />`
      : html`<${Rumah} klien=${klien} status=${status} pindah=${pindah} aktif=${aktif} />`}
    ${layar === 'bicara' ? null : html`<${Navigasi} layar=${layar} pindah=${pindah} jumlahIzin=${status.keadaan.izin.length} />`}
  </div>`;
}
