// `claude -p` tiruan untuk uji Yetzirah. Perilaku dipilih lewat YT_PERILAKU; argumen dan isi berkas MCP dicatat ke YT_LOG.
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const ambil = (nama) => { const i = args.indexOf(nama); return i >= 0 ? args[i + 1] : undefined; };
const berkasMcp = ambil('--mcp-config');
const mcp = berkasMcp ? JSON.parse(readFileSync(berkasMcp, 'utf8')) : null;
// Mode stream-json: pesan pengguna datang lewat stdin (dipakai bila ada gambar referensi); isinya dicatat tanpa data base64.
let masukan = null;
if (args.includes('--input-format')) {
  const potong = [];
  for await (const c of process.stdin) potong.push(c);
  const pesan = JSON.parse(Buffer.concat(potong).toString().trim().split('\n')[0]);
  masukan = { type: pesan.type, isi: (pesan.message?.content ?? []).map((c) => (c.type === 'image' ? { type: 'image', media_type: c.source?.media_type, panjangData: String(c.source?.data ?? '').length, sumber: c.source?.type } : c)) };
}
if (process.env.YT_LOG) writeFileSync(process.env.YT_LOG, JSON.stringify({ args, cwd: process.cwd(), mcp, berkasMcp, masukan }));

const tulis = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const perilaku = process.env.YT_PERILAKU ?? 'sukses';
const alatRakit = ['mcp__rakit__rakit_skema', 'mcp__rakit__rakit_simpan_halaman', 'mcp__rakit__rakit_pasang_menu'];

if (perilaku === 'gagal_jalan') { process.stderr.write('auth error: please login\n'); process.exit(1); }
tulis({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5', tools: perilaku === 'alat_asing' ? ['StructuredOutput', 'Bash', ...alatRakit] : ['StructuredOutput', ...alatRakit], mcp_servers: [{ name: 'rakit', status: perilaku === 'mcp_putus' ? 'failed' : 'connected' }], permissionMode: 'dontAsk' });
if (perilaku === 'alat_asing' || perilaku === 'mcp_putus') { setTimeout(() => process.exit(0), 5000); }
else if (perilaku === 'lambat') { setTimeout(() => process.exit(0), 60_000); }
else {
  tulis({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__rakit__rakit_skema', input: {} }] } });
  tulis({ type: 'user', message: { content: [{ type: 'tool_result', content: 'ok' }] } });
  tulis({ type: 'assistant', message: { content: [{ type: 'text', text: 'menyusun' }, { type: 'tool_use', id: 'tu2', name: 'mcp__rakit__rakit_simpan_halaman', input: { kode: 'ringkasan' } }] } });
  if (perilaku === 'alat_galat') tulis({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'tu2', is_error: true, content: 'rahasia: isi galat tidak boleh keluar' }] } });
  tulis({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__rakit__rakit_pasang_menu', input: {} }] } });
  if (perilaku === 'anggaran') tulis({ type: 'result', subtype: 'error_max_budget_usd', is_error: true, total_cost_usd: 1.02, num_turns: 9 });
  else if (perilaku === 'galat_api') tulis({ type: 'result', subtype: 'success', is_error: true, result: 'API Error: 529 overloaded', total_cost_usd: 0, num_turns: 1 });
  else if (perilaku === 'tanpa_hasil') { /* keluar tanpa baris result */ }
  else {
    tulis({
      type: 'result', subtype: 'success', is_error: false, total_cost_usd: 0.15, num_turns: 7,
      structured_output: { ringkasan: 'Dashboard jadi.', halaman: [{ nama: 'Ringkasan', tujuan: '/menu/proyek-ringkasan' }, { nama: 'Salah', tujuan: 'Dashboard pimpinan di /menu/x' }], catatan: 'cek warna' },
    });
  }
  process.exit(0);
}
