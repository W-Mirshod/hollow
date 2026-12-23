// Pictures and numbers of the plain without starting the game. One Chrome at a time on this machine: it waits its turn.
//
//   node scripts/plain/view.mjs <outdir> '<shots json or file>' [--q high|medium|low] [--size 1280x720] [--gl] [--seed 7] [--fov 72]
//       a shot: { name, x, z, y?, yaw?, pitch?, night? (0..1), fov?, frames? }  (radians; yaw 0 looks north, -z; the altar is at 0, 0)
//   node scripts/plain/view.mjs <outdir> --parts tomb_a,tomb_b [--lod 0|1|2] [--clay] [--views 25:14,205:14]
//       a sheet of parts straight from their part files (PLAIN_PARTS), beside a 1.8 m man; views: yaw:pitch in degrees
//   PLAIN_KIT=<dir> serves another kit (pack.mjs PLAIN_OUT) as models/plain.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { TILE } from './kit.mjs'; import { PARTS_DIR, REPO } from './tools.mjs';
const argv = process.argv.slice(2), flag = (n, d) => { const i = argv.indexOf('--' + n); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; };
const q = flag('q', 'high'), size = flag('size', '1280x720'), gl = flag('gl', false), seed = flag('seed', 7), fov = flag('fov', 72), parts = flag('parts', null), lod = flag('lod', 0), clay = flag('clay', false), views = flag('views', '25:14'), noman = flag('noman', false);
const out = argv[0], require = createRequire(path.join(REPO, 'package.json')), HERE = path.dirname(new URL(import.meta.url).pathname);
if (!out) { console.error('where to?'); process.exit(2); }
if (!process.env.PLAIN_LOCKED) {                      // take the machine's one browser slot, then run again inside it
  const p = spawn('flock', ['/tmp/plain-chrome.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, PLAIN_LOCKED: '1' } });
  process.exitCode = await new Promise(r => p.on('exit', c => r(c ?? 1)));
} else await main();

async function main() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.png': 'image/png', '.mp3': 'audio/mpeg' };
  const three = path.join(REPO, 'node_modules/three'), kit = process.env.PLAIN_KIT;
  const order = fs.readdirSync(path.join(REPO, 'public/plain')).filter(f => f.endsWith('.js')), first = ['world.js', 'parts.js'], last = ['ground.js', 'sky.js', 'life.js', 'stream.js'];
  const list = [...first, ...order.filter(f => !first.includes(f) && !last.includes(f)).sort(), ...last.filter(f => order.includes(f))];
  const srv = http.createServer((rq, rs) => {
    const u = decodeURIComponent(rq.url.split('?')[0]); let f;
    if (u === '/__viewer/list') { rs.setHeader('content-type', types['.json']); return rs.end(JSON.stringify(list)); }
    if (u === '/__viewer/tiles') { rs.setHeader('content-type', types['.json']); return rs.end(JSON.stringify({ TILES: TILE })); }
    if (u.startsWith('/__viewer/part/')) f = path.join(PARTS_DIR, path.basename(u)); else if (u.startsWith('/__viewer/')) f = path.join(HERE, path.basename(u));
    else if (u.startsWith('/vendor/three/addons/')) f = path.join(three, 'examples/jsm', u.slice(21)); else if (u.startsWith('/vendor/three/')) f = path.join(three, u.slice(14));
    else if (kit && u.startsWith('/models/plain/')) f = path.join(kit, u.slice(14)); else f = path.join(REPO, 'public', u);
    fs.readFile(f, (e, d) => { if (e) { rs.statusCode = 404; return rs.end(); } rs.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); rs.end(d); });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const { chromium } = require('@playwright/test'), [w, h] = String(size).split('x').map(Number); fs.mkdirSync(out, { recursive: true });
  const exe = ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(f => fs.existsSync(f));
  const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--use-angle=vulkan', '--use-vulkan=swiftshader', '--enable-features=Vulkan,CDPScreenshotNewSurface'] });
  try {
    const page = await b.newPage({ viewport: { width: w, height: h } }), seen = new Set(), t0 = Date.now();
    page.on('pageerror', e => console.log('PAGE ERROR', e.message)); page.on('console', m => { const t = m.text().slice(0, 300); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(t)) { seen.add(t); console.log(m.type(), t); } });
    const query = new URLSearchParams({ q, seed, fov, ...(gl ? { gl: 1 } : {}), ...(parts ? { parts, lod } : {}), ...(clay ? { clay: 1 } : {}), ...(noman ? { noman: 1 } : {}) });
    await page.goto(`http://127.0.0.1:${srv.address().port}/__viewer/viewer.html?${query}`); await page.waitForFunction(() => window.VIEW && VIEW.ready, null, { timeout: 150000 });
    console.log('ready in', Date.now() - t0, 'ms');
    const shots = parts ? String(views).split(',').map((v, i) => { const [yaw, pitch, zoom, at] = v.split(':').map(Number); return { name: (parts.split(',')[0]) + '-' + (+lod ? 'lod' + lod + '-' : '') + i, yaw, pitch, zoom, at: Number.isFinite(at) ? at : undefined }; }) : JSON.parse(fs.existsSync(argv[1]) ? fs.readFileSync(argv[1], 'utf8') : argv[1]);
    for (const s of shots) {
      const r = await page.evaluate(async s => { VIEW.go(s); await VIEW.frames(s.frames || 3); return VIEW.frames(1); }, s), f = path.join(out, s.name + '.png');
      await page.screenshot({ path: f }); console.log(f, (fs.statSync(f).size / 1024 | 0) + ' KB', JSON.stringify(r));
    }
  } finally { await b.close(); srv.close(); }
}
