// Preload: memberi halaman token perangkat lewat IPC (bukan argumen proses) dan beberapa sinyal kecil ke cangkang.
// Tidak ada API lain; main memeriksa pengirim dan isi tiap sinyal. Hanya dipakai oleh halaman milik server Atziluth
// (overlay dan layar presentasi PDF), tidak pernah oleh halaman web orang lain.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('atzOverlay', {
  token: ipcRenderer.sendSync('atz:token'),
  /** info: { aktif: boolean, jenis?: 'pdf' | 'url', url?: string, kunci?: string } */
  presentasi: (info) => ipcRenderer.send('atz:presentasi', info && typeof info === 'object' ? { aktif: info.aktif === true, jenis: info.jenis === 'url' ? 'url' : 'pdf', url: typeof info.url === 'string' ? info.url : '', kunci: typeof info.kunci === 'string' ? info.kunci : '' } : { aktif: false }),
  tombol: (nama) => ipcRenderer.send('atz:tombol', String(nama)),
  penunjuk: (d) => { if (d && typeof d === 'object') ipcRenderer.send('atz:penunjuk', { aksi: String(d.aksi), dx: Number(d.dx), dy: Number(d.dy), ganda: d.ganda === true }); },
  alat: (d) => ipcRenderer.invoke('atz:alat', d && typeof d === 'object' ? { aksi: String(d.aksi), ref: typeof d.ref === 'string' ? d.ref : '', teks: typeof d.teks === 'string' ? d.teks : '', arah: typeof d.arah === 'string' ? d.arah : '', jumlah: Number(d.jumlah) } : null),
  // Perintah layar dari HP (status, atur tampilan, screenshot): hanya bentuk yang dikenal diteruskan; cangkang memeriksa ulang isinya.
  layar: (d) => ipcRenderer.invoke('atz:layar', d && typeof d === 'object' ? { aksi: String(d.aksi), tampilan: typeof d.tampilan === 'string' ? d.tampilan : undefined, intensitas: typeof d.intensitas === 'string' ? d.intensitas : undefined, sudut: typeof d.sudut === 'string' ? d.sudut : undefined, suara: typeof d.suara === 'boolean' ? d.suara : undefined, jedaOtomatis: typeof d.jedaOtomatis === 'boolean' ? d.jedaOtomatis : undefined } : null),
  tutupPresentasi: () => ipcRenderer.send('atz:tutup-presentasi'),
  // Halaman efek tepi layar: memberi tahu apakah efek aktif, dan menerima opsi (mode + intensitas) dari cangkang.
  tepiAktif: (b) => ipcRenderer.send('atz:tepi-aktif', b === true),
  onOpsi: (fn) => { if (typeof fn !== 'function') return; ipcRenderer.on('atz:tepi-opsi', (_e, o) => fn({ tampilan: String(o?.tampilan ?? 'efek'), intensitas: Number(o?.intensitas), sudut: String(o?.sudut ?? ''), suara: o?.suara === true, gayaMaskot: o?.gayaMaskot === 'gambar' || o?.gayaMaskot === 'chibi' ? o.gayaMaskot : 'piksel', tinggiMaskot: Number(o?.tinggiMaskot) || 0, jarakMaskot: Number(o?.jarakMaskot) || 0, ruang: { kiri: Number(o?.ruang?.kiri), atas: Number(o?.ruang?.atas), kanan: Number(o?.ruang?.kanan), bawah: Number(o?.ruang?.bawah) } })); ipcRenderer.send('atz:tepi-minta'); },
});
