// Klien desktop Atziluth (Electron): overlay maskot transparan, selalu di atas, tembus klik.
// Hanya menampilkan. Tidak ada input, izin, atau perintah dari layar ini (lingkup `lihat`).
import { app, BrowserWindow, Menu, Notification, Tray, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, nativeImage, screen, session } from 'electron';
import { adalahPerintahKlip, jalankanKlip } from './klip.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { bacaJson, pastikanToken, tulisJson } from './pairing.mjs';
import { jalankanAlat } from './alat.mjs';
import { INTENSITAS, SUDUT, TAMPILAN, bacaTampilan, opsiTepi, terapkanAtur } from './tampilan.mjs';
import { keadaanLayar, layarPenuhAsing, pantauLayarPenuh } from './layar-penuh.mjs';
import { KODE_TOMBOL, asalInternalDariEnv, bacaAsalInternal, blokirPermintaan, geserPenunjuk, periksaPenunjuk, sekeluarga, urlPresentasiSah } from './aman.mjs';

const UKURAN = { lebar: 240, tinggi: 240 };

const arg = (/** @type {string} */ nama) => process.argv.find((a) => a.startsWith(`--${nama}=`))?.slice(nama.length + 3);
const SERVER = (arg('server') ?? process.env.ATZILUTH_SERVER ?? 'http://127.0.0.1:4747').replace(/\/+$/, '');
// Asal lokal yang boleh dipresentasikan (mis. Rakit: http://localhost:3200), dipisah koma. Kosong = hanya https publik.
const bacaEnvProyek = () => { try { return readFileSync(fileURLToPath(new URL('../../.env', import.meta.url)), 'utf8'); } catch { return ''; } };
// Urutan: --asal-internal, ATZILUTH_ASAL_INTERNAL, lalu .env proyek (RAKIT_URL). Nilai kosong yang diberi tegas berarti "tidak ada".
const ASAL_INTERNAL = bacaAsalInternal(arg('asal-internal') ?? process.env.ATZILUTH_ASAL_INTERNAL ?? asalInternalDariEnv(bacaEnvProyek()));
console.log(`Asal lokal yang boleh dipresentasikan: ${ASAL_INTERNAL.join(', ') || '(tidak ada; hanya https publik)'}`);
const KODE = arg('kode') ?? process.env.ATZILUTH_KODE;
// Nama layar ini di HP dan di obrolan (mis. "Laptop 2"). Dipakai saat pairing pertama; ganti belakangan dari HP.
const NAMA_LAYAR = (arg('nama-layar') ?? process.env.ATZILUTH_NAMA_LAYAR ?? '').trim().slice(0, 40);

if (!app.requestSingleInstanceLock()) app.quit();

const berkasToken = () => join(app.getPath('userData'), 'token.json');
const berkasPilihan = () => join(app.getPath('userData'), 'pilihan.json');
const pilihan = { sudut: 'kanan-bawah', tampakDiRekaman: false, layarPresentasi: 'otomatis', tampilan: 'efek', intensitas: 'sedang', suara: false, jedaOtomatis: true, izinLihatLayar: false, gayaMaskot: 'piksel', ukuranMaskot: 'sedang' };
// Pintasan darurat: layar tembus klik tidak bisa diklik untuk ditutup, jadi efek bisa dimatikan sementara dari keyboard.
const PINTASAN_DARURAT = 'CommandOrControl+Alt+E';
/** @type {BrowserWindow | null} */ let jendela = null;
/** @type {BrowserWindow | null} */ let jendelaPresentasi = null;
/** Jendela efek tepi layar: seukuran layar utama, tampil hanya selama agen bekerja. */
/** @type {BrowserWindow | null} */ let jendelaTepi = null;
let tepiAktif = false;
let efekDimatikan = false;
/** Ada aplikasi layar penuh (film, presentasi, permainan): efek tepi mengalah selama pilihan jeda otomatis menyala. */
let layarPenuh = false;
/** Nilai terakhir SHQueryUserNotificationState (null = tidak dipantau); dipakai untuk status di HP. */
/** @type {number | null} */ let kodeLayar = null;
/** Screenshot untuk HP: batas jarak antar permintaan, dan kapan terakhir diambil (hanya di memori; gambar tidak pernah disimpan). */
let terakhirTangkap = 0;
/** @type {string | null} */ let terakhirDilihat = null;
/** @type {ReturnType<typeof pantauLayarPenuh> | null} */ let pemantauLayar = null;
let segarkanMenu = () => {};
/** @type {Tray | null} */ let baki = null;
let token = '';

/** Tinggi gambar maskot di mode Gambar (percobaan), menurut pilihan ukuran di menu baki. */
const TINGGI_GAMBAR = /** @type {Record<string, number>} */ ({ kecil: 240, sedang: 340, besar: 460 });
const NAMA_UKURAN = { kecil: 'Kecil', sedang: 'Sedang', besar: 'Besar' };
const tinggiGambar = () => (pilihan.gayaMaskot !== 'piksel' ? TINGGI_GAMBAR[pilihan.ukuranMaskot] ?? TINGGI_GAMBAR.sedang : 0);

/** Ukuran jendela maskot: tetap untuk piksel; untuk gambar mengikuti tingginya, ditambah ruang gelembung teks di atasnya. */
function ukuranJendela() {
  const t = tinggiGambar();
  return t ? { lebar: Math.max(UKURAN.lebar, Math.round(t / 2) + 60), tinggi: t + 64 } : UKURAN;
}

function letakkan() {
  if (!jendela) return;
  const a = screen.getPrimaryDisplay().workArea, u = ukuranJendela();
  const x = pilihan.sudut.startsWith('kiri') ? a.x : a.x + a.width - u.lebar;
  const y = pilihan.sudut.endsWith('atas') ? a.y : a.y + a.height - u.tinggi;
  jendela.setBounds({ x, y, width: u.lebar, height: u.tinggi });
}

function buatJendela() {
  jendela = new BrowserWindow({
    width: ukuranJendela().lebar, height: ukuranJendela().tinggi, transparent: true, frame: false, resizable: false, movable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false, alwaysOnTop: true,
    webPreferences: { preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  jendela.setAlwaysOnTop(true, 'screen-saver');
  jendela.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  jendela.setIgnoreMouseEvents(true, { forward: true });
  // Bawaan: tidak ikut tertangkap screenshot, rekaman, atau berbagi layar (termasuk screenshot Assiah nanti).
  jendela.setContentProtection(!pilihan.tampakDiRekaman);
  const asal = new URL(SERVER).origin;
  jendela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  jendela.webContents.on('will-navigate', (e, url) => { if (new URL(url).origin !== asal) e.preventDefault(); });
  jendela.once('ready-to-show', () => { letakkan(); jendela?.showInactive(); });
  jendela.on('closed', () => { jendela = null; });
  void jendela.loadURL(`${SERVER}/overlay.html`);
}

/** Tampilkan atau sembunyikan jendela tepi sesuai pilihan, pintasan darurat, dan sinyal dari halamannya; kirim opsi terbaru. */
function perbaruiTepi() {
  const w = jendelaTepi;
  if (!w || w.isDestroyed()) return;
  const o = opsiTepi(pilihan, efekDimatikan, layarPenuhAsing(layarPenuh, Boolean(jendelaPresentasi)));
  // Ruang kerja (tanpa bilah tugas) relatif terhadap jendela tepi, supaya panel kerja sejajar dengan maskot di pojoknya.
  const b = screen.getPrimaryDisplay().bounds, wa = screen.getPrimaryDisplay().workArea;
  const ruang = { kiri: wa.x - b.x, atas: wa.y - b.y, kanan: b.x + b.width - (wa.x + wa.width), bawah: b.y + b.height - (wa.y + wa.height) };
  // Opsi juga ke jendela maskot: saat pil status di tepi atas tampil, gelembung teks di maskot disembunyikan.
  // Ukuran maskot ikut dikirim: overlay memakai tingginya, panel kerja di jendela tepi diletakkan di atas jendela maskot.
  const isi = { tampilan: o.tampilan, intensitas: o.intensitas, sudut: pilihan.sudut, ruang, suara: o.suara, gayaMaskot: pilihan.gayaMaskot, tinggiMaskot: tinggiGambar(), jarakMaskot: ukuranJendela().tinggi + 12 };
  w.webContents.send('atz:tepi-opsi', isi);
  if (jendela && !jendela.isDestroyed()) jendela.webContents.send('atz:tepi-opsi', isi);
  if (o.boleh && tepiAktif) { if (!w.isVisible()) w.showInactive(); } else if (w.isVisible()) w.hide();
}

/** Pemantau layar selalu jalan (status di HP memakainya); pilihan jeda otomatis hanya menentukan apakah efek mengalah (lihat opsiTepi). */
function aturPemantau() {
  if (!pemantauLayar) pemantauLayar = pantauLayarPenuh({ padaUbah: (p) => { layarPenuh = p; perbaruiTepi(); }, padaKode: (k) => { kodeLayar = k; } });
}

/** Keadaan layar untuk HP: pilihan tampilan dan fakta kasar (tanpa isi layar). */
function statusLayar() {
  return {
    tampilan: pilihan.tampilan, intensitas: pilihan.intensitas, suara: pilihan.suara, jedaOtomatis: pilihan.jedaOtomatis, sudut: pilihan.sudut,
    efekDimatikan, keadaanLayar: keadaanLayar(kodeLayar), presentasi: Boolean(jendelaPresentasi),
    izinLihatLayar: pilihan.izinLihatLayar, jumlahLayar: screen.getAllDisplays().length, terakhirDilihat,
    // Asal internal yang bisa dibuka layar ini (mis. Rakit); server memakainya untuk memilih layar yang bisa menjangkau Rakit.
    asalInternal: ASAL_INTERNAL,
  };
}

/**
 * Screenshot layar utama untuk HP, sekali ambil. Hanya bila pemilik laptop mengizinkannya di menu baki; gambar dikirim ke server
 * lewat jawaban perintah (tidak disimpan di laptop maupun di log peristiwa) dan setiap pengambilan diumumkan lewat notifikasi.
 */
async function tangkapLayar() {
  if (!pilihan.izinLihatLayar) return { ok: false, galat: 'Belum diizinkan di laptop. Centang "Izinkan HP melihat layar" di menu baki Atziluth.' };
  const sekarang = Date.now();
  if (sekarang - terakhirTangkap < 3000) return { ok: false, galat: 'Terlalu sering. Tunggu beberapa detik.' };
  terakhirTangkap = sekarang;
  const d = screen.getPrimaryDisplay();
  const lebar = Math.min(1600, d.size.width), tinggi = Math.max(1, Math.round(lebar * d.size.height / d.size.width));
  const sumber = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: lebar, height: tinggi } }).catch(() => []);
  const s = sumber.find((x) => x.display_id === String(d.id)) ?? sumber[0];
  if (!s || s.thumbnail.isEmpty()) return { ok: false, galat: 'Layar tidak bisa ditangkap.' };
  const ukuran = s.thumbnail.getSize();
  const jpg = s.thumbnail.toJPEG(65);
  // Diumumkan SETELAH diambil supaya notifikasinya sendiri tidak ikut tertangkap.
  terakhirDilihat = new Date().toISOString();
  segarkanMenu();
  try { if (Notification.isSupported()) new Notification({ title: 'Atziluth', body: 'Layar kamu baru saja dilihat dari HP.', silent: true }).show(); } catch { /* notifikasi tidak tersedia */ }
  return { ok: true, data: { gambar: jpg.toString('base64'), lebar: ukuran.width, tinggi: ukuran.height } };
}

/** Perintah layar dari HP (lewat server): status, atur tampilan, dan screenshot. @param {any} perintah */
async function jalankanLayar(perintah) {
  if (perintah?.aksi === 'layar_status') return { ok: true, data: statusLayar() };
  if (perintah?.aksi === 'layar_atur') {
    const h = terapkanAtur(perintah);
    if (!h.ok) return h;
    Object.assign(pilihan, h.perubahan);
    tulisJson(berkasPilihan(), pilihan);
    if (h.perubahan.sudut) letakkan();
    perbaruiTepi(); segarkanMenu();
    return { ok: true, data: statusLayar() };
  }
  if (perintah?.aksi === 'layar_tangkap') return tangkapLayar();
  return { ok: false, galat: 'Perintah layar tidak dikenal.' };
}

function letakkanTepi() {
  if (!jendelaTepi || jendelaTepi.isDestroyed()) return;
  jendelaTepi.setBounds(screen.getPrimaryDisplay().bounds);
  perbaruiTepi();
}

function buatTepi() {
  const b = screen.getPrimaryDisplay().bounds;
  const w = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, transparent: true, frame: false, resizable: false, movable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false, alwaysOnTop: true,
    // Suara halus dimainkan halaman ini tanpa gestur pengguna (layar tembus klik tidak pernah diklik).
    webPreferences: { preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  jendelaTepi = w;
  w.setAlwaysOnTop(true, 'screen-saver');
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  w.setIgnoreMouseEvents(true); // tidak pernah menangkap klik atau fokus
  w.setContentProtection(!pilihan.tampakDiRekaman);
  const asal = new URL(SERVER).origin;
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e, url) => { if (new URL(url).origin !== asal) e.preventDefault(); });
  w.on('closed', () => { if (jendelaTepi === w) jendelaTepi = null; });
  void w.loadURL(`${SERVER}/tepi.html`);
}

/** Layar untuk presentasi: pilihan pengguna, atau layar tambahan bila ada, atau layar utama. */
function pilihLayar() {
  const semua = screen.getAllDisplays();
  const dipilih = semua.find((d) => String(d.id) === pilihan.layarPresentasi);
  if (dipilih) return dipilih;
  const utama = screen.getPrimaryDisplay();
  return semua.find((d) => d.id !== utama.id) ?? utama;
}

/** Jenis dan identitas presentasi yang sedang tampil, untuk mengganti jendela bila berubah. */
let presentasiAktif = /** @type {{ jenis: 'pdf' | 'url', kunci: string } | null} */ (null);

/**
 * Jendela untuk halaman web orang lain: terkunci penuh. Tanpa preload dan token, tanpa Node, sesi sementara tanpa cookie
 * tersimpan, izin perangkat ditolak, unduhan dan popup dibatalkan, navigasi hanya di keluarga host yang sama, dan
 * permintaan ke jaringan lokal atau skema selain https dibatalkan.
 * @param {URL} u
 */
function bukaPresentasiUrl(u) {
  const layar = pilihLayar();
  const ses = session.fromPartition(`atz-presentasi-web-${Date.now()}`);
  ses.setPermissionRequestHandler((_wc, _izin, panggil) => panggil(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (e) => e.preventDefault());
  // Jendela yang dibuka dari asal internal boleh memanggil asal itu saja; jendela lain tidak mendapat pengecualian apa pun.
  const internal = ASAL_INTERNAL.includes(u.origin) ? [u.origin] : [];
  ses.webRequest.onBeforeRequest((detail, panggil) => panggil({ cancel: blokirPermintaan(detail.url, internal) }));
  const w = new BrowserWindow({
    x: layar.bounds.x, y: layar.bounds.y, width: layar.bounds.width, height: layar.bounds.height,
    frame: false, backgroundColor: '#000000', fullscreen: true, skipTaskbar: false, autoHideMenuBar: true, show: false,
    webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, webviewTag: false, allowRunningInsecureContent: false },
  });
  jendelaPresentasi = w;
  perbaruiTepi();   // presentasi kita sendiri tidak membuat efek tepi mengalah
  const host = u.hostname;
  const jaga = (/** @type {Electron.Event} */ e, /** @type {string} */ url) => { let t; try { t = new URL(url); } catch { e.preventDefault(); return; } if (internal.length ? t.origin !== u.origin : t.protocol !== 'https:' || !sekeluarga(host, t.hostname)) e.preventDefault(); };
  w.webContents.on('will-navigate', jaga);
  w.webContents.on('will-redirect', jaga);
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Escape menutup presentasi (halaman web tidak diberi kesempatan menangkapnya).
  w.webContents.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && input.key === 'Escape') { e.preventDefault(); tutupPresentasi(); } });
  w.once('ready-to-show', () => { w.show(); w.focus(); });
  w.on('closed', () => { if (jendelaPresentasi === w) { jendelaPresentasi = null; tutupTitik(); perbaruiTepi(); } });
  void w.loadURL(u.href).catch(() => { /* gagal memuat: jendela hitam; Esc atau tombol Tutup di HP menutupnya */ });
}

/** Mengirim satu tombol navigasi ke halaman web yang sedang tampil. @param {string} nama */
function kirimTombol(nama) {
  const w = jendelaPresentasi;
  const kode = KODE_TOMBOL[nama];
  if (!w || w.isDestroyed() || presentasiAktif?.jenis !== 'url' || !kode) return;
  const wc = w.webContents;
  wc.focus();
  wc.sendInputEvent({ type: 'keyDown', keyCode: kode });
  wc.sendInputEvent({ type: 'keyUp', keyCode: kode });
}

// ---- Penunjuk (trackpad dari HP) ----
// Posisi disimpan sebagai pecahan 0..1 dari jendela presentasi. Klik dan gulir dikirim ke halaman lewat sendInputEvent. Titik
// penunjuk digambar oleh jendela terpisah milik kita (transparan, tembus klik), jadi tidak ada skrip yang disuntik ke halaman web.
let posisi = { x: 0.5, y: 0.5 };
/** @type {BrowserWindow | null} */ let jendelaTitik = null;
/** @type {NodeJS.Timeout | null} */ let pewaktuTitik = null;
const HTML_TITIK = 'data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}#t{position:fixed;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(255,64,64,.85);border:2px solid #fff;box-shadow:0 0 8px rgba(0,0,0,.6);left:50%;top:50%;transition:opacity .25s}#t.k{transform:scale(.6)}</style><div id="t"></div><script>const t=document.getElementById("t");window.atzTitik=(x,y,k,lihat)=>{t.style.left=x+"px";t.style.top=y+"px";t.style.opacity=lihat?1:0;t.classList.toggle("k",!!k)}</script>');

/** @param {BrowserWindow} induk */
function pastikanTitik(induk) {
  if (jendelaTitik && !jendelaTitik.isDestroyed()) return jendelaTitik;
  const b = induk.getBounds();
  const w = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, transparent: true, frame: false, resizable: false, movable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false, alwaysOnTop: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  w.setAlwaysOnTop(true, 'screen-saver');
  w.setIgnoreMouseEvents(true);
  w.setContentProtection(false);
  w.on('closed', () => { if (jendelaTitik === w) jendelaTitik = null; });
  void w.loadURL(HTML_TITIK).then(() => { if (!w.isDestroyed()) w.showInactive(); });
  jendelaTitik = w;
  return w;
}

function tutupTitik() {
  if (pewaktuTitik) { clearTimeout(pewaktuTitik); pewaktuTitik = null; }
  const w = jendelaTitik; jendelaTitik = null;
  if (w && !w.isDestroyed()) w.close();
}

/** @param {unknown} mentah */
function terapkanPenunjuk(mentah) {
  const w = jendelaPresentasi;
  const d = periksaPenunjuk(mentah);
  if (!d || !w || w.isDestroyed() || presentasiAktif?.jenis !== 'url') return;
  const ukuran = w.getContentBounds();
  const px = Math.round(posisi.x * (ukuran.width - 1)), py = Math.round(posisi.y * (ukuran.height - 1));
  const wc = w.webContents;
  if (d.aksi === 'gerak') {
    posisi = geserPenunjuk(posisi, d.dx, d.dy);
    wc.sendInputEvent({ type: 'mouseMove', x: Math.round(posisi.x * (ukuran.width - 1)), y: Math.round(posisi.y * (ukuran.height - 1)) });
  } else if (d.aksi === 'klik') {
    wc.focus();
    for (let i = 1; i <= (d.ganda ? 2 : 1); i++) {
      wc.sendInputEvent({ type: 'mouseDown', x: px, y: py, button: 'left', clickCount: i });
      wc.sendInputEvent({ type: 'mouseUp', x: px, y: py, button: 'left', clickCount: i });
    }
  } else {
    wc.sendInputEvent({ type: 'mouseWheel', x: px, y: py, deltaX: 0, deltaY: -d.dy, canScroll: true });
  }
  gambarTitik(w, Math.round(posisi.x * (ukuran.width - 1)), Math.round(posisi.y * (ukuran.height - 1)), d.aksi === 'klik');
}

/** Menggambar titik penunjuk di (x, y) pada jendela presentasi; memudar setelah 3 detik tidak dipakai. */
function gambarTitik(/** @type {BrowserWindow} */ w, /** @type {number} */ x, /** @type {number} */ y, /** @type {boolean} */ klik) {
  const t = pastikanTitik(w);
  const jalankan = (/** @type {boolean} */ lihat) => { if (!t.isDestroyed() && !t.webContents.isLoading()) void t.webContents.executeJavaScript(`window.atzTitik(${Math.round(x)},${Math.round(y)},${klik},${lihat})`).catch(() => {}); };
  jalankan(true);
  if (pewaktuTitik) clearTimeout(pewaktuTitik);
  pewaktuTitik = setTimeout(() => jalankan(false), 3000);
}

function bukaPresentasi() {
  if (jendelaPresentasi) return;
  const layar = pilihLayar();
  const w = new BrowserWindow({
    x: layar.bounds.x, y: layar.bounds.y, width: layar.bounds.width, height: layar.bounds.height,
    frame: false, backgroundColor: '#000000', fullscreen: true, skipTaskbar: false, autoHideMenuBar: true, show: false,
    webPreferences: { preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  jendelaPresentasi = w;
  perbaruiTepi();
  const asal = new URL(SERVER).origin;
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e, url) => { if (new URL(url).origin !== asal) e.preventDefault(); });
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => { if (jendelaPresentasi === w) { jendelaPresentasi = null; perbaruiTepi(); } });
  void w.loadURL(`${SERVER}/layar-presentasi.html`);
}

function tutupPresentasi() {
  tutupTitik(); posisi = { x: 0.5, y: 0.5 };
  const w = jendelaPresentasi; jendelaPresentasi = null; presentasiAktif = null;
  if (w && !w.isDestroyed()) w.close();
  perbaruiTepi();
}

function buatBaki() {
  const ikon = nativeImage.createFromPath(fileURLToPath(new URL('../../app/public/ikon-192.png', import.meta.url))).resize({ width: 16, height: 16 });
  baki = new Tray(ikon);
  baki.setToolTip('Atziluth overlay');
  const simpanPilihan = () => tulisJson(berkasPilihan(), pilihan);
  const susun = () => Menu.buildFromTemplate([
    { label: jendela?.isVisible() ? 'Sembunyikan maskot' : 'Tampilkan maskot', click: () => { if (jendela?.isVisible()) jendela.hide(); else jendela?.showInactive(); baki?.setContextMenu(susun()); } },
    { label: 'Tampilan saat bekerja', submenu: [
      ...Object.entries(TAMPILAN).map(([id, nama]) => ({ label: nama, type: /** @type {const} */ ('radio'), checked: pilihan.tampilan === id, click: () => { pilihan.tampilan = id; simpanPilihan(); perbaruiTepi(); } })),
      { type: 'separator' },
      ...Object.entries(INTENSITAS).map(([id, { nama }]) => ({ label: `Intensitas ${nama.toLowerCase()}`, type: /** @type {const} */ ('radio'), checked: pilihan.intensitas === id, click: () => { pilihan.intensitas = id; simpanPilihan(); perbaruiTepi(); } })),
    ] },
    { label: 'Gaya maskot', submenu: [
      ...[['piksel', 'Piksel'], ['gambar', 'Gambar (percobaan, semua asisten)'], ['chibi', 'Chibi piksel (percobaan, semua asisten)']].map(([id, nama]) => ({ label: nama, type: /** @type {const} */ ('radio'), checked: pilihan.gayaMaskot === id, click: () => { pilihan.gayaMaskot = id; simpanPilihan(); letakkan(); perbaruiTepi(); segarkanMenu(); } })),
      { type: 'separator' },
      ...Object.entries(NAMA_UKURAN).map(([id, nama]) => ({ label: `Ukuran gambar: ${nama.toLowerCase()}`, type: /** @type {const} */ ('radio'), enabled: pilihan.gayaMaskot !== 'piksel', checked: pilihan.ukuranMaskot === id, click: () => { pilihan.ukuranMaskot = id; simpanPilihan(); letakkan(); perbaruiTepi(); } })),
    ] },
    { label: 'Suara halus', type: 'checkbox', checked: pilihan.suara, click: (m) => { pilihan.suara = m.checked; simpanPilihan(); perbaruiTepi(); } },
    { label: 'Jeda otomatis di layar penuh', type: 'checkbox', checked: pilihan.jedaOtomatis, click: (m) => { pilihan.jedaOtomatis = m.checked; simpanPilihan(); perbaruiTepi(); } },
    { label: 'Matikan efek sementara (Ctrl+Alt+E)', type: 'checkbox', checked: efekDimatikan, click: (m) => { efekDimatikan = m.checked; perbaruiTepi(); } },
    { label: 'Pojok layar', submenu: Object.entries(SUDUT).map(([id, nama]) => ({ label: nama, type: /** @type {const} */ ('radio'), checked: pilihan.sudut === id, click: () => { pilihan.sudut = id; simpanPilihan(); letakkan(); perbaruiTepi(); } })) },
    { label: 'Tampak di rekaman dan screenshot', type: 'checkbox', checked: pilihan.tampakDiRekaman, click: (m) => { pilihan.tampakDiRekaman = m.checked; simpanPilihan(); jendela?.setContentProtection(!m.checked); jendelaTepi?.setContentProtection(!m.checked); } },
    { label: 'Izinkan HP melihat layar (screenshot sekali ambil)', type: 'checkbox', checked: pilihan.izinLihatLayar, click: (m) => { pilihan.izinLihatLayar = m.checked; simpanPilihan(); segarkanMenu(); } },
    ...(terakhirDilihat ? [{ label: `Terakhir dilihat dari HP: ${new Date(terakhirDilihat).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`, enabled: false }] : []),
    { label: 'Layar presentasi', submenu: [
      { label: 'Otomatis (layar tambahan bila ada)', type: /** @type {const} */ ('radio'), checked: pilihan.layarPresentasi === 'otomatis', click: () => { pilihan.layarPresentasi = 'otomatis'; simpanPilihan(); } },
      ...screen.getAllDisplays().map((d, i) => ({ label: `Layar ${i + 1} (${d.bounds.width}x${d.bounds.height})${d.id === screen.getPrimaryDisplay().id ? ', utama' : ''}`, type: /** @type {const} */ ('radio'), checked: pilihan.layarPresentasi === String(d.id), click: () => { pilihan.layarPresentasi = String(d.id); simpanPilihan(); } })),
    ] },
    { type: 'separator' },
    { label: 'Keluar', click: () => app.quit() },
  ]);
  baki.setContextMenu(susun());
  segarkanMenu = () => baki?.setContextMenu(susun());
}

app.whenReady().then(async () => {
  const simpan = /** @type {any} */ (bacaJson(berkasPilihan()));
  if (typeof simpan.sudut === 'string' && simpan.sudut in SUDUT) pilihan.sudut = simpan.sudut;
  if (typeof simpan.layarPresentasi === 'string') pilihan.layarPresentasi = simpan.layarPresentasi;
  if (typeof simpan.tampakDiRekaman === 'boolean') pilihan.tampakDiRekaman = simpan.tampakDiRekaman;
  pilihan.izinLihatLayar = simpan.izinLihatLayar === true;   // mati kecuali pemilik laptop menyalakannya di menu baki
  pilihan.gayaMaskot = simpan.gayaMaskot === 'gambar' || simpan.gayaMaskot === 'chibi' ? simpan.gayaMaskot : 'piksel';
  if (typeof simpan.ukuranMaskot === 'string' && simpan.ukuranMaskot in TINGGI_GAMBAR) pilihan.ukuranMaskot = simpan.ukuranMaskot;

  Object.assign(pilihan, bacaTampilan(simpan));
  const hasil = await pastikanToken({ berkas: berkasToken(), server: SERVER, ...(KODE ? { kode: KODE } : {}), ...(NAMA_LAYAR ? { nama: NAMA_LAYAR } : {}) });
  if (!hasil.ok) { dialog.showErrorBox('Atziluth overlay', hasil.galat); app.quit(); return; }
  token = hasil.token;
  const dikenal = (/** @type {any} */ e) => e.sender === jendela?.webContents || e.sender === jendelaPresentasi?.webContents || e.sender === jendelaTepi?.webContents;
  ipcMain.on('atz:token', (e) => { e.returnValue = dikenal(e) ? token : ''; });
  // Hanya overlay yang boleh membuka atau menutup presentasi; jendela presentasi hanya boleh menutup dirinya (Esc).
  ipcMain.on('atz:presentasi', (e, info) => {
    if (e.sender !== jendela?.webContents) return;
    if (!info || info.aktif !== true) { tutupPresentasi(); return; }
    const jenis = info.jenis === 'url' ? 'url' : 'pdf';
    const kunci = typeof info.kunci === 'string' ? info.kunci.slice(0, 2100) : '';
    if (presentasiAktif && presentasiAktif.jenis === jenis && presentasiAktif.kunci === kunci && jendelaPresentasi) return; // sudah tampil
    if (jendelaPresentasi) tutupPresentasi();
    if (jenis === 'url') {
      const u = urlPresentasiSah(info.url, ASAL_INTERNAL); // dicek ulang di sini: alamat berasal dari halaman, bukan dipercaya begitu saja
      if (!u) { console.warn(`Presentasi ditolak: ${String(info.url).slice(0, 60).split('?')[0]} tidak sah atau asalnya belum diizinkan (--asal-internal / ATZILUTH_ASAL_INTERNAL / RAKIT_URL di .env).`); return; }
      presentasiAktif = { jenis, kunci };
      bukaPresentasiUrl(u);
    } else { presentasiAktif = { jenis, kunci }; bukaPresentasi(); }
  });
  // Tombol navigasi untuk presentasi alamat web; hanya dari overlay, hanya dari daftar putih.
  ipcMain.on('atz:tombol', (e, nama) => { if (e.sender === jendela?.webContents && typeof nama === 'string') kirimTombol(nama); });
  // Satu langkah alat dari server (baca, klik, ketik, gulir) pada halaman presentasi alamat web. Hanya dari overlay dan hanya bila presentasi url tampil.
  ipcMain.handle('atz:alat', async (e, perintah) => {
    const w = jendelaPresentasi;
    if (e.sender !== jendela?.webContents) return { ok: false, galat: 'Pengirim tidak dikenal.' };
    if (adalahPerintahKlip(perintah)) return jalankanKlip(clipboard, perintah);
    if (!w || w.isDestroyed() || presentasiAktif?.jenis !== 'url') return { ok: false, galat: 'Tidak ada presentasi alamat web yang tampil.' };
    const h = await jalankanAlat(w.webContents, perintah);
    if (h.ok && h.data?.titik) {
      const u = w.getContentBounds();
      posisi = { x: h.data.titik.x / Math.max(1, u.width - 1), y: h.data.titik.y / Math.max(1, u.height - 1) };
      gambarTitik(w, h.data.titik.x, h.data.titik.y, true);
      delete h.data.titik;
    }
    return h;
  });
  // Perintah layar dari HP: hanya dari overlay (yang menerimanya dari server), dan isinya diperiksa ulang di sini.
  ipcMain.handle('atz:layar', async (e, perintah) => {
    if (e.sender !== jendela?.webContents) return { ok: false, galat: 'Pengirim tidak dikenal.' };
    try { return await jalankanLayar(perintah); } catch { return { ok: false, galat: 'Gagal melaksanakan di layar laptop.' }; }
  });
  ipcMain.on('atz:penunjuk', (e, d) => { if (e.sender === jendela?.webContents) terapkanPenunjuk(d); });
  ipcMain.on('atz:tutup-presentasi', (e) => { if (e.sender === jendelaPresentasi?.webContents) tutupPresentasi(); });
  // Jendela tepi hanya boleh memberi tahu apakah efek sedang aktif dan meminta opsi; tidak ada kuasa lain.
  ipcMain.on('atz:tepi-aktif', (e, aktif) => { if (e.sender !== jendelaTepi?.webContents) return; tepiAktif = aktif === true; perbaruiTepi(); });
  ipcMain.on('atz:tepi-minta', (e) => { if (e.sender === jendelaTepi?.webContents || e.sender === jendela?.webContents) perbaruiTepi(); });
  buatJendela();
  buatTepi();
  buatBaki();
  aturPemantau();
  const pasang = globalShortcut.register(PINTASAN_DARURAT, () => { efekDimatikan = !efekDimatikan; perbaruiTepi(); segarkanMenu(); });
  if (!pasang) console.warn(`Pintasan ${PINTASAN_DARURAT} tidak terpasang (dipakai aplikasi lain); gunakan menu baki.`);
  screen.on('display-metrics-changed', letakkanTepi);
  screen.on('display-added', letakkanTepi);
  screen.on('display-removed', letakkanTepi);
});
app.on('will-quit', () => { globalShortcut.unregisterAll(); pemantauLayar?.henti(); });

// Aplikasi hidup di baki sistem, bukan di jendela.
app.on('window-all-closed', () => { /* tetap hidup */ });

// Ctrl+C atau penutupan dari terminal: keluar dengan rapi supaya Chromium tidak mencatat galat layanan jaringan.
for (const sinyal of /** @type {const} */ (['SIGINT', 'SIGTERM'])) process.on(sinyal, () => app.quit());
