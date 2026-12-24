// Pictures and numbers of the plain without starting the game. One Chrome at a time on this machine: it waits its turn.
//
//   node scripts/plain/view.mjs <outdir> '<shots json or file>' [--q high|medium|low] [--size 1280x720] [--gl] [--seed 7] [--fov 72]
//       a shot: { name, x, z, y?, yaw?, pitch?, night? (0..1), fov?, frames? }  (radians; yaw 0 looks north, -z; the altar is at 0, 0)
//   node scripts/plain/view.mjs <outdir> --parts tomb_a,tomb_b [--lod 0|1|2] [--kit] [--clay] [--views 25:14,205:14]
//       a sheet of parts straight from their part files (PLAIN_PARTS), beside a 1.8 m man; views: yaw:pitch in degrees
//       (--kit: as they lie in the packed kit instead, with the levels pack.mjs thinned)
//   PLAIN_REALM=<realm> shows another world (public/<realm>, models/<realm>). PLAIN_KIT=<dir> serves another kit (pack.mjs
//   PLAIN_OUT) as models/<realm>; PLAIN_SRC=<dir> another public/<realm> (to compare with an older copy);
//   PLAIN_EXTRA=<file.js,...> runs more files with the world's own (lands to try out).
// measure.mjs drives the same page along routes and reports numbers: it takes serve(), launch() and once() from here.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { TILE, METAL } from './kit.mjs'; import { PARTS_DIR, REPO, REALM, files } from './tools.mjs';
const require = createRequire(path.join(REPO, 'package.json')), HERE = path.dirname(new URL(import.meta.url).pathname);

// Runs `main` holding the machine's one browser slot: takes the lock, then starts this same command again inside it.
export async function once(main) {
  if (process.env.PLAIN_LOCKED) return main();
  const p = spawn('flock', ['/tmp/plain-chrome.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, PLAIN_LOCKED: '1' } });
  process.exitCode = await new Promise(r => p.on('exit', c => r(c ?? 1)));
}
// The viewer page and everything it needs, on a port of its own.
export async function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.png': 'image/png', '.mp3': 'audio/mpeg' };
  const three = path.join(REPO, 'node_modules/three'), kit = process.env.PLAIN_KIT, src = process.env.PLAIN_SRC || path.join(REPO, 'public', REALM);
  const extra = (process.env.PLAIN_EXTRA || '').split(',').filter(Boolean), names = new Map(extra.map(f => ['extra-' + path.basename(f), f]));
  const { shared, own } = files(src), last = own.findIndex(f => /\/(ground|sky|life)\.js$/.test(f)), at = last < 0 ? own.length : last;
  const list = [...shared, ...own.slice(0, at), ...[...names.keys()].map(f => REALM + '/' + f), ...own.slice(at)];
  const srv = http.createServer((rq, rs) => {
    const u = decodeURIComponent(rq.url.split('?')[0]); let f;
    // (a page on its own origin gets clocks fine enough to measure by)
    rs.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); rs.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    if (u === '/__viewer/list') { rs.setHeader('content-type', types['.json']); return rs.end(JSON.stringify({ realm: REALM, files: list })); }
    if (u === '/__viewer/tiles') { rs.setHeader('content-type', types['.json']); return rs.end(JSON.stringify({ TILES: TILE, METAL })); }
    if (u.startsWith('/__viewer/part/')) f = path.join(PARTS_DIR, path.basename(u)); else if (u.startsWith('/__viewer/')) f = path.join(HERE, path.basename(u));
    else if (u.startsWith('/vendor/three/addons/')) f = path.join(three, 'examples/jsm', u.slice(21)); else if (u.startsWith('/vendor/three/')) f = path.join(three, u.slice(14));
    else if (kit && u.startsWith(`/models/${REALM}/`)) f = path.join(kit, u.slice(9 + REALM.length));
    else if (u.startsWith(`/${REALM}/`)) f = names.get(u.slice(2 + REALM.length)) || path.join(shared.includes(u.slice(1)) ? path.join(REPO, 'public/plain') : src, u.slice(2 + REALM.length)); else f = path.join(REPO, 'public', u);
    fs.readFile(f, (e, d) => { if (e) { rs.statusCode = 404; return rs.end(); } rs.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); rs.end(d); });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/__viewer/viewer.html`, close: () => srv.close() };
}
export function launch(more = []) {
  const { chromium } = require('@playwright/test'), exe = ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(f => fs.existsSync(f));
  return chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan', ...more] });
}
// A page that says what goes wrong in it, each thing once.
export async function open(browser, url, size, before) {
  const [width, height] = String(size).split('x').map(Number), page = await browser.newPage({ viewport: { width, height } }), seen = new Set();
  page.on('pageerror', e => console.log('PAGE ERROR', e.message)); page.on('console', m => { const t = m.text().slice(0, 300); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(t)) { seen.add(t); console.log(m.type(), t); } });
  if (before) await page.addInitScript(before);
  const broke = new Promise((ok, no) => page.once('pageerror', e => no(new Error('the page broke before it was ready: ' + e.message)))); broke.catch(() => {});
  await page.goto(url); await Promise.race([broke, page.waitForFunction(() => window.VIEW && VIEW.ready, null, { timeout: 150000 })]);
  return page;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(HERE, 'view.mjs')) {
  if (process.argv.length < 3) { console.error('where to?'); process.exit(2); }
  await once(main);
}
async function main() {
  const argv = process.argv.slice(2), flag = (n, d) => { const i = argv.indexOf('--' + n); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; };
  const q = flag('q', 'high'), size = flag('size', '1280x720'), gl = flag('gl', false), seed = flag('seed', 7), fov = flag('fov', 72), parts = flag('parts', null), lod = flag('lod', 0), clay = flag('clay', false), views = flag('views', '25:14'), noman = flag('noman', false), kit = flag('kit', false);
  const out = argv[0]; fs.mkdirSync(out, { recursive: true });
  const srv = await serve(), b = await launch();
  try {
    const t0 = Date.now();
    const query = new URLSearchParams({ q, seed, fov, ...(gl ? { gl: 1 } : {}), ...(parts ? { parts, lod } : {}), ...(clay ? { clay: 1 } : {}), ...(noman ? { noman: 1 } : {}), ...(kit ? { kit: 1 } : {}) });
    const page = await open(b, srv.url + '?' + query, size);
    console.log('ready in', Date.now() - t0, 'ms');
    const shots = parts ? String(views).split(',').map((v, i) => { const [yaw, pitch, zoom, at] = v.split(':').map(Number); return { name: (parts.split(',')[0]) + '-' + (+lod ? 'lod' + lod + '-' : '') + i, yaw, pitch, zoom, at: Number.isFinite(at) ? at : undefined }; }) : JSON.parse(fs.existsSync(argv[1]) ? fs.readFileSync(argv[1], 'utf8') : argv[1]);
    for (const s of shots) {
      const r = await page.evaluate(async s => { VIEW.go(s); await VIEW.frames(s.frames || 3); return VIEW.frames(1); }, s), f = path.join(out, s.name + '.png');
      await page.screenshot({ path: f }); console.log(f, (fs.statSync(f).size / 1024 | 0) + ' KB', JSON.stringify(r));
    }
  } finally { await b.close(); srv.close(); }
}
