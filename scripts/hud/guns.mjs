// The gun picker's pictures: public/textures/hud/guns.webp, every gun of RULES.WEAPONS side on, in that order, four
// cells of 384x168 to a row. Run it again when a gun's model changes or a gun is added:
//   node scripts/hud/guns.mjs      (needs Playwright's Chromium and python3 with Pillow and numpy)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const { chromium } = require('playwright'), RULES = require('../../public/systems.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' };
// Every one of `ids` from a studio page beside this file, cut out and laid on one sheet, public/textures/hud/<out>.
export async function photograph(studio, ids, out) {
  const server = http.createServer((req, res) => {
    const file = path.join(root, path.normalize(decodeURIComponent(req.url.split('?')[0])));
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? '' : body); });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hollow-hud-'));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage(), list = []; page.on('pageerror', e => console.error(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}/scripts/hud/${studio}`); await page.waitForFunction(() => window.ready);
    for (const id of ids) {
      const shot = await page.evaluate(k => window.shoot(k), id);
      fs.writeFileSync(path.join(dir, id + '.png'), Buffer.from(shot.url.split(',')[1], 'base64')); list.push({ id, len: shot.len });
    }
    fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify(list));
    fs.mkdirSync(path.join(root, 'public/textures/hud'), { recursive: true });
    execFileSync('python3', [path.join(here, 'sheet.py'), dir, path.join(root, 'public/textures/hud', out)], { stdio: 'inherit' });
  } finally { await browser.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await photograph('studio.html', RULES.WEAPONS.map(w => w.id), 'guns.webp');
