// A Poly Haven (CC0) sky HDRI -> the game's sky dome image (landscape.mjs sky()):
//   public/textures/sky/<name>-<width>.webp: the upper hemisphere and SPAN degrees below the horizon, equirectangular,
//   turned so the sun sits in the middle column, tone mapped with the game's own curve (three.js ACES filmic, the
//   renderer's exposure) so that the shader can undo the curve (untone) and the dome shows what the photo showed.
// Prints the sun's elevation: give the level the same (eclipse.js SUN).
//
// usage: node scripts/landscape/sky.mjs <polyhaven hdri id> <name> [exposure=auto]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [, , id, name = id, exposureArg] = process.argv;
const OUT = path.resolve(process.env.OUT || 'public/textures/sky');
const RAW = process.env.RAW || '/tmp/hollow-raw/sky';
const SPAN = 12;                       // degrees kept below the horizon (the dome's lower rim fades into fog)
const WIDTHS = [4096, 2048];
const UA = { 'User-Agent': 'hollow-texture-pipeline/1.0' };
fs.mkdirSync(RAW, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });

const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers: UA })).json();
const url = files.hdri['4k'].hdr.url, file = path.join(RAW, path.basename(url));
if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer()));

// Radiance HDR (RLE RGBE) -> Float32 RGB.
function readHDR(buf) {
  let p = buf.indexOf('\n\n') + 2; const eol = buf.indexOf('\n', p);
  const [, H, , W] = buf.toString('latin1', p, eol).trim().split(/\s+/).map(Number); p = eol + 1;
  const out = new Float32Array(W * H * 3), line = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    if (buf[p] !== 2 || buf[p + 1] !== 2) throw new Error('flat HDR not supported');
    p += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < W;) {
      let n = buf[p++];
      if (n > 128) { n -= 128; const v = buf[p++]; while (n--) line[(x++) * 4 + c] = v; } else while (n--) line[(x++) * 4 + c] = buf[p++];
    }
    for (let x = 0; x < W; x++) {
      const e = line[x * 4 + 3], f = e ? Math.pow(2, e - 136) : 0, o = (y * W + x) * 3;
      out[o] = line[x * 4] * f; out[o + 1] = line[x * 4 + 1] * f; out[o + 2] = line[x * 4 + 2] * f;
    }
  }
  return { W, H, data: out };
}
const hdr = readHDR(fs.readFileSync(file)), { W, H, data } = hdr;
let best = 0, sx = 0, sy = 0;
for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 3, l = data[o] + data[o + 1] + data[o + 2]; if (l > best) { best = l; sx = x; sy = y; } }
const sunElev = 90 - (sy + .5) / H * 180;
// Median sky brightness above the horizon: the exposure puts it at a mid grey unless one is given.
const lums = []; for (let y = 0; y < H / 2; y += 4) for (let x = 0; x < W; x += 4) { const o = (y * W + x) * 3; lums.push(.2126 * data[o] + .7152 * data[o + 1] + .0722 * data[o + 2]); }
lums.sort((a, b) => a - b);
const median = lums[lums.length >> 1], exposure = exposureArg ? Number(exposureArg) : .28 / median;

// three.js ACESFilmicToneMapping (r150+), with the game's renderer exposure (game.js: 1.12).
const RENDERER_EXPOSURE = 1.12;
const IN = [[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]];
const OUT_M = [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]];
const mul = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
const rrt = v => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081);
const srgb = v => { v = Math.min(1, Math.max(0, v)); return v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055; };
function tone(r, g, b) {
  let v = [r, g, b].map(x => x * RENDERER_EXPOSURE / .6);
  v = mul(IN, v).map(rrt); v = mul(OUT_M, v);
  return v.map(srgb);
}

const rows = Math.round(H * (90 + SPAN) / 180);
for (const w of WIDTHS) {
  const h = Math.round(w / W * rows), img = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Box filter from the source, sun moved to the middle column.
    const fx = (x + .5) / w * W + sx - W / 2, fy = (y + .5) / h * rows, k = W / w;
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const X = ((Math.floor(fx - k / 2 + i) % W) + W) % W, Y = Math.min(H - 1, Math.max(0, Math.floor(fy - k / 2 + j))), o = (Y * W + X) * 3;
      r += data[o]; g += data[o + 1]; b += data[o + 2]; n++;
    }
    const t = tone(r / n * exposure, g / n * exposure, b / n * exposure), o = (y * w + x) * 3;
    img[o] = Math.round(t[0] * 255); img[o + 1] = Math.round(t[1] * 255); img[o + 2] = Math.round(t[2] * 255);
  }
  const f = path.join(OUT, `${name}-${w}.webp`);
  await sharp(img, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 88, effort: 6 }).toFile(f);
  console.log(f, `${w}x${h}`, (fs.statSync(f).size / 1024).toFixed(0) + ' KB');
}
console.log(JSON.stringify({ id, name, sunElevation: +sunElev.toFixed(2), span: SPAN, exposure: +exposure.toFixed(4), median: +median.toFixed(4) }));
