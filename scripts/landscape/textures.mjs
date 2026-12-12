// Poly Haven (CC0) PBR texture sets -> the game's compact surface maps, two WebP files per set and size:
//   public/textures/<name>/c-<size>.webp   base colour (sRGB) with the ambient occlusion folded in
//   public/textures/<name>/n-<size>.webp   normal X (R) and Y (G, OpenGL convention: +Y up), roughness (B)
// The shader rebuilds the normal's Z (landscape.mjs). Sizes 1024 (medium, high) and 512 (low). The maps stay seamless:
// each one is padded with its own repeat before it is resized, then cut back.
//
// usage: node scripts/landscape/textures.mjs <polyhaven id>[=<name>] ...
//   e.g. node scripts/landscape/textures.mjs forrest_ground_01=meadow asphalt_02=asphalt
// Needs sharp (see scripts/models/README.md). Downloads go to $RAW (default /tmp/hollow-raw/textures).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT = path.resolve(process.env.OUT || 'public/textures');
const RAW = process.env.RAW || '/tmp/hollow-raw/textures';
const SIZES = (process.env.SIZES || '1024,512').split(',').map(Number);
const AO = Number(process.env.AO ?? .65);              // how much of the AO map darkens the colour
const UA = { 'User-Agent': 'hollow-texture-pipeline/1.0' };
fs.mkdirSync(RAW, { recursive: true });

async function fetchJson(url) { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }
async function download(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) return file;
  const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(url + ' ' + r.status);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return file;
}
// Resize a seamless map without seams: pad with the repeat, resize, crop the middle.
async function seamless(input, size, channels) {
  const meta = await sharp(input).metadata(), pad = Math.round(meta.width / 16), k = size / meta.width, p = Math.round(pad * k);
  return sharp(input).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'repeat' })
    .resize(size + 2 * p, size + 2 * p, { kernel: 'lanczos3' }).extract({ left: p, top: p, width: size, height: size })
    .removeAlpha().toColourspace(channels === 1 ? 'b-w' : 'srgb').raw().toBuffer();
}

for (const arg of process.argv.slice(2)) {
  const [id, name = id] = arg.split('=');
  const files = await fetchJson(`https://api.polyhaven.com/files/${id}`);
  const pick = key => files[key]?.['2k']?.jpg?.url || files[key]?.['2k']?.png?.url;
  const urls = { diff: pick('Diffuse'), nor: pick('nor_gl'), arm: pick('arm') };
  for (const [k, u] of Object.entries(urls)) if (!u) throw new Error(`${id}: no 2k ${k}`);
  const dir = path.join(RAW, id); fs.mkdirSync(dir, { recursive: true });
  const local = {};
  for (const [k, u] of Object.entries(urls)) local[k] = await download(u, path.join(dir, path.basename(u)));
  const out = path.join(OUT, name); fs.mkdirSync(out, { recursive: true });
  for (const size of SIZES) {
    const [diff, nor, arm] = await Promise.all([seamless(local.diff, size, 3), seamless(local.nor, size, 3), seamless(local.arm, size, 3)]);
    const c = Buffer.alloc(size * size * 3), n = Buffer.alloc(size * size * 3);
    for (let i = 0; i < size * size; i++) {
      const ao = arm[i * 3] / 255, shade = 1 - AO + AO * ao;
      for (let ch = 0; ch < 3; ch++) c[i * 3 + ch] = Math.round(diff[i * 3 + ch] * shade);
      n[i * 3] = nor[i * 3]; n[i * 3 + 1] = nor[i * 3 + 1]; n[i * 3 + 2] = arm[i * 3 + 1];
    }
    const raw = { raw: { width: size, height: size, channels: 3 } };
    await sharp(c, raw).webp({ quality: 86, smartSubsample: true, effort: 6 }).toFile(path.join(out, `c-${size}.webp`));
    await sharp(n, raw).webp({ quality: 92, effort: 6 }).toFile(path.join(out, `n-${size}.webp`));
  }
  const kb = f => (fs.statSync(path.join(out, f)).size / 1024).toFixed(0) + ' KB';
  console.log(name.padEnd(12), '<-', id.padEnd(22), SIZES.map(s => `${s}: ${kb(`c-${s}.webp`)} + ${kb(`n-${s}.webp`)}`).join(' | '));
}
