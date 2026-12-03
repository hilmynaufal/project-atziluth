// Klien desktop Atziluth (Electron): overlay maskot transparan, selalu di atas, tembus klik.
// Hanya menampilkan. Tidak ada input, izin, atau perintah dari layar ini (lingkup `lihat`).
import { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, screen, session } from 'electron';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { bacaJson, pastikanToken, tulisJson } from './pairing.mjs';
import { KODE_TOMBOL, blokirPermintaan, sekeluarga, urlPresentasiSah } from './aman.mjs';

const UKURAN = { lebar: 240, tinggi: 240 };
const SUDUT = /** @type {Record<string, string>} */ ({ 'kanan-bawah': 'Kanan bawah', 'kiri-bawah': 'Kiri bawah', 'kanan-atas': 'Kanan atas', 'kiri-atas': 'Kiri atas' });

const arg = (/** @type {string} */ nama) => process.argv.find((a) => a.startsWith(`--${nama}=`))?.slice(nama.length + 3);
const SERVER = (arg('server') ?? process.env.ATZILUTH_SERVER ?? 'http://127.0.0.1:4747').replace(/\/+$/, '');
const KODE = arg('kode') ?? process.env.ATZILUTH_KODE;

if (!app.requestSingleInstanceLock()) app.quit();

const berkasToken = () => join(app.getPath('userData'), 'token.json');
const berkasPilihan = () => join(app.getPath('userData'), 'pilihan.json');
const pilihan = { sudut: 'kanan-bawah', tampakDiRekaman: false, layarPresentasi: 'otomatis' };
/** @type {BrowserWindow | null} */ let jendela = null;
/** @type {BrowserWindow | null} */ let jendelaPresentasi = null;
/** @type {Tray | null} */ let baki = null;
let token = '';

function letakkan() {
  if (!jendela) return;
  const a = screen.getPrimaryDisplay().workArea;
  const x = pilihan.sudut.startsWith('kiri') ? a.x : a.x + a.width - UKURAN.lebar;
  const y = pilihan.sudut.endsWith('atas') ? a.y : a.y + a.height - UKURAN.tinggi;
  jendela.setBounds({ x, y, width: UKURAN.lebar, height: UKURAN.tinggi });
}

function buatJendela() {
  jendela = new BrowserWindow({
    width: UKURAN.lebar, height: UKURAN.tinggi, transparent: true, frame: false, resizable: false, movable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false, alwaysOnTop: true,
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
  ses.webRequest.onBeforeRequest((detail, panggil) => panggil({ cancel: blokirPermintaan(detail.url) }));
  const w = new BrowserWindow({
    x: layar.bounds.x, y: layar.bounds.y, width: layar.bounds.width, height: layar.bounds.height,
    frame: false, backgroundColor: '#000000', fullscreen: true, skipTaskbar: false, autoHideMenuBar: true, show: false,
    webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, webviewTag: false, allowRunningInsecureContent: false },
  });
  jendelaPresentasi = w;
  const host = u.hostname;
  const jaga = (/** @type {Electron.Event} */ e, /** @type {string} */ url) => { let t; try { t = new URL(url); } catch { e.preventDefault(); return; } if (t.protocol !== 'https:' || !sekeluarga(host, t.hostname)) e.preventDefault(); };
  w.webContents.on('will-navigate', jaga);
  w.webContents.on('will-redirect', jaga);
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Escape menutup presentasi (halaman web tidak diberi kesempatan menangkapnya).
  w.webContents.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && input.key === 'Escape') { e.preventDefault(); tutupPresentasi(); } });
  w.once('ready-to-show', () => { w.show(); w.focus(); });
  w.on('closed', () => { if (jendelaPresentasi === w) jendelaPresentasi = null; });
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

function bukaPresentasi() {
  if (jendelaPresentasi) return;
  const layar = pilihLayar();
  const w = new BrowserWindow({
    x: layar.bounds.x, y: layar.bounds.y, width: layar.bounds.width, height: layar.bounds.height,
    frame: false, backgroundColor: '#000000', fullscreen: true, skipTaskbar: false, autoHideMenuBar: true, show: false,
    webPreferences: { preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  jendelaPresentasi = w;
  const asal = new URL(SERVER).origin;
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e, url) => { if (new URL(url).origin !== asal) e.preventDefault(); });
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => { if (jendelaPresentasi === w) jendelaPresentasi = null; });
  void w.loadURL(`${SERVER}/layar-presentasi.html`);
}

function tutupPresentasi() {
  const w = jendelaPresentasi; jendelaPresentasi = null; presentasiAktif = null;
  if (w && !w.isDestroyed()) w.close();
}

function buatBaki() {
  const ikon = nativeImage.createFromPath(fileURLToPath(new URL('../../app/public/ikon-192.png', import.meta.url))).resize({ width: 16, height: 16 });
  baki = new Tray(ikon);
  baki.setToolTip('Atziluth overlay');
  const simpanPilihan = () => tulisJson(berkasPilihan(), pilihan);
  const susun = () => Menu.buildFromTemplate([
    { label: jendela?.isVisible() ? 'Sembunyikan maskot' : 'Tampilkan maskot', click: () => { if (jendela?.isVisible()) jendela.hide(); else jendela?.showInactive(); baki?.setContextMenu(susun()); } },
    { label: 'Pojok layar', submenu: Object.entries(SUDUT).map(([id, nama]) => ({ label: nama, type: /** @type {const} */ ('radio'), checked: pilihan.sudut === id, click: () => { pilihan.sudut = id; simpanPilihan(); letakkan(); } })) },
    { label: 'Tampak di rekaman dan screenshot', type: 'checkbox', checked: pilihan.tampakDiRekaman, click: (m) => { pilihan.tampakDiRekaman = m.checked; simpanPilihan(); jendela?.setContentProtection(!m.checked); } },
    { label: 'Layar presentasi', submenu: [
      { label: 'Otomatis (layar tambahan bila ada)', type: /** @type {const} */ ('radio'), checked: pilihan.layarPresentasi === 'otomatis', click: () => { pilihan.layarPresentasi = 'otomatis'; simpanPilihan(); } },
      ...screen.getAllDisplays().map((d, i) => ({ label: `Layar ${i + 1} (${d.bounds.width}x${d.bounds.height})${d.id === screen.getPrimaryDisplay().id ? ', utama' : ''}`, type: /** @type {const} */ ('radio'), checked: pilihan.layarPresentasi === String(d.id), click: () => { pilihan.layarPresentasi = String(d.id); simpanPilihan(); } })),
    ] },
    { type: 'separator' },
    { label: 'Keluar', click: () => app.quit() },
  ]);
  baki.setContextMenu(susun());
}

app.whenReady().then(async () => {
  const simpan = /** @type {any} */ (bacaJson(berkasPilihan()));
  if (typeof simpan.sudut === 'string' && simpan.sudut in SUDUT) pilihan.sudut = simpan.sudut;
  if (typeof simpan.layarPresentasi === 'string') pilihan.layarPresentasi = simpan.layarPresentasi;
  if (typeof simpan.tampakDiRekaman === 'boolean') pilihan.tampakDiRekaman = simpan.tampakDiRekaman;

  const hasil = await pastikanToken({ berkas: berkasToken(), server: SERVER, ...(KODE ? { kode: KODE } : {}) });
  if (!hasil.ok) { dialog.showErrorBox('Atziluth overlay', hasil.galat); app.quit(); return; }
  token = hasil.token;
  const dikenal = (/** @type {any} */ e) => e.sender === jendela?.webContents || e.sender === jendelaPresentasi?.webContents;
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
      const u = urlPresentasiSah(info.url); // dicek ulang di sini: alamat berasal dari halaman, bukan dipercaya begitu saja
      if (!u) return;
      presentasiAktif = { jenis, kunci };
      bukaPresentasiUrl(u);
    } else { presentasiAktif = { jenis, kunci }; bukaPresentasi(); }
  });
  // Tombol navigasi untuk presentasi alamat web; hanya dari overlay, hanya dari daftar putih.
  ipcMain.on('atz:tombol', (e, nama) => { if (e.sender === jendela?.webContents && typeof nama === 'string') kirimTombol(nama); });
  ipcMain.on('atz:tutup-presentasi', (e) => { if (e.sender === jendelaPresentasi?.webContents) tutupPresentasi(); });
  buatJendela();
  buatBaki();
});

// Aplikasi hidup di baki sistem, bukan di jendela.
app.on('window-all-closed', () => { /* tetap hidup */ });

// Ctrl+C atau penutupan dari terminal: keluar dengan rapi supaya Chromium tidak mencatat galat layanan jaringan.
for (const sinyal of /** @type {const} */ (['SIGINT', 'SIGTERM'])) process.on(sinyal, () => app.quit());
