// Preload: memberi halaman token perangkat lewat IPC (bukan argumen proses) dan tiga sinyal kecil ke cangkang.
// Tidak ada API lain; main memeriksa pengirim dan isi tiap sinyal. Hanya dipakai oleh halaman milik server Atziluth
// (overlay dan layar presentasi PDF), tidak pernah oleh halaman web orang lain.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('atzOverlay', {
  token: ipcRenderer.sendSync('atz:token'),
  /** info: { aktif: boolean, jenis?: 'pdf' | 'url', url?: string, kunci?: string } */
  presentasi: (info) => ipcRenderer.send('atz:presentasi', info && typeof info === 'object' ? { aktif: info.aktif === true, jenis: info.jenis === 'url' ? 'url' : 'pdf', url: typeof info.url === 'string' ? info.url : '', kunci: typeof info.kunci === 'string' ? info.kunci : '' } : { aktif: false }),
  tombol: (nama) => ipcRenderer.send('atz:tombol', String(nama)),
  tutupPresentasi: () => ipcRenderer.send('atz:tutup-presentasi'),
});
