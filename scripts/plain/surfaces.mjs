// The plain's surfaces: photo-scanned CC0 textures (Poly Haven, ambientCG) mixed, flattened and graded to one palette.
//   public/textures/plain/<name>/c-<size>.webp   base colour (sRGB), ambient occlusion folded in
//   public/textures/plain/<name>/n-<size>.webp   normal X (R) and Y (G, +Y up), roughness (B); the shader makes the normal's Z
// Sizes 1024 and 512, seamless. <name>: the twelve of kit.mjs TILE for shapes, g_* for the ground.
//
//   node scripts/plain/surfaces.mjs [layer ...]        all of them without names; PLAIN_SURFACES=<dir> writes elsewhere
//
// Downloads are kept in RAW_DIR/textures/<id>. Every layer ends at a known mean albedo (linear luminance), so a shape's
// tint of 1 is always believable and the twelve can stand side by side. Tint reaches 2: bright spots are held below WHITE.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { sharp, RAW_DIR, REPO } from './tools.mjs';

const OUT = process.env.PLAIN_SURFACES || path.join(REPO, 'public/textures/plain');
const RAW = path.join(RAW_DIR, 'textures'), UA = { 'User-Agent': 'HollowAssets/1.0' };
const W = 1024, N = W * W, WHITE = .72;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrap = (v, n) => ((v % n) + n) % n;
const LIN = Float32Array.from({ length: 256 }, (_, k) => { const v = k / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
const srgb = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;

/* ---------------------------------------------------------------- sources */
async function get(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) return file;
  const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(url + ' ' + r.status);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return file;
}
// A Poly Haven id, or an ambientCG one written 'acg:Ground037'. Returns the files of its colour, normal, roughness and AO.
async function source(id) {
  const dir = path.join(RAW, id.replace(':', '_')), found = {}, have = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  if (id.startsWith('acg:')) {
    const name = id.slice(4), kinds = { diff: 'Color', nor: 'NormalGL', rough: 'Roughness', ao: 'AmbientOcclusion' };
    const zip = await get(`https://ambientcg.com/get?file=${name}_2K-JPG.zip`, path.join(dir, name + '.zip'));
    for (const [k, kind] of Object.entries(kinds)) { const f = path.join(dir, kind + '.jpg'); if (!fs.existsSync(f)) { const d = unzip(fs.readFileSync(zip), `_${kind}.jpg`); if (d) fs.writeFileSync(f, d); } if (fs.existsSync(f)) found[k] = f; }
    return found;
  }
  const at = re => { const f = have.find(f => re.test(f)); return f && path.join(dir, f); };
  found.diff = at(/_(diff|col|diffuse)[^_]*_2k\.(jpg|png)$/i) || at(/diff.*2k/i); found.nor = at(/nor_gl.*2k/i); found.arm = at(/_arm.*2k/i);
  if (found.diff && found.nor && found.arm) return found;
  const r = await fetch('https://api.polyhaven.com/files/' + id, { headers: UA }); if (!r.ok) throw new Error(id + ' ' + r.status);
  const files = await r.json(), pick = re => { const k = Object.keys(files).find(k => re.test(k) && files[k]['2k']); return k && (files[k]['2k'].jpg || files[k]['2k'].png)?.url; };
  for (const [k, re] of [['diff', /^diffuse$|^diff|^col/i], ['nor', /^nor_gl$/i], ['arm', /^arm$/i]]) { const u = pick(re); if (!u) throw new Error(`${id}: no 2k ${k}`); found[k] = await get(u, path.join(dir, path.basename(new URL(u).pathname))); }
  return found;
}
// One file out of a zip, by the end of its name (only its bytes are used, never its path).
function unzip(b, tail) {
  let e = b.length - 22; while (e > 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  for (let k = 0, p = b.readUInt32LE(e + 16), n = b.readUInt16LE(e + 10); k < n; k++) {
    const len = b.readUInt16LE(p + 28), name = b.toString('utf8', p + 46, p + 46 + len);
    if (name.endsWith(tail)) { const at = b.readUInt32LE(p + 42), from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), d = b.subarray(from, from + b.readUInt32LE(p + 20)); return b.readUInt16LE(p + 10) ? zlib.inflateRawSync(d) : d; }
    p += 46 + len + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return null;
}
// Resizes a seamless picture without a seam: a border of its own repeat goes round it first and is cut off after.
// (Two passes on purpose: within one, sharp always extends last, which shears the rows.)
async function fit(input, w, h) {
  const m = await sharp(input).metadata(), px = Math.ceil(m.width / w) * 8, py = Math.ceil(m.height / h) * 8, sx = w / m.width, sy = h / m.height, ex = Math.round(px * sx) / sx, ey = Math.round(py * sy) / sy;
  const wide = await sharp(input).removeAlpha().toColourspace('srgb').extend({ top: Math.round(ey), bottom: Math.round(ey), left: Math.round(ex), right: Math.round(ex), extendWith: 'repeat' }).raw().toBuffer({ resolveWithObject: true });
  const ox = Math.round(ex * sx), oy = Math.round(ey * sy);
  const { data, info } = await sharp(wide.data, { raw: { width: wide.info.width, height: wide.info.height, channels: wide.info.channels } }).resize(w + 2 * ox, h + 2 * oy, { kernel: 'lanczos3', fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const o = new Uint8Array(w * h * 3), c = info.channels;
  if (data.length !== info.width * info.height * c) throw new Error('the resized picture has another size than it says');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) o[(y * w + x) * 3 + k] = data[((y + oy) * info.width + x + ox) * c + (c < 3 ? 0 : k)];
  return o;
}

/* ---------------------------------------------------------------- a surface in hand: { c: linear rgb, n: normal x y, r: roughness } */
const blank = () => ({ c: new Float32Array(N * 3), n: new Float32Array(N * 2), r: new Float32Array(N) });
// Lays a source over the tile. repeat: how often it goes across [and down]; turn: quarter turns; ao: how much occlusion darkens.
async function lay(id, { repeat = 1, turn = 0, ao = .7, bump = 1 } = {}) {
  const f = await source(id), [rx, ry] = Array.isArray(repeat) ? repeat : [repeat, repeat], w = W / rx, h = W / ry, [sw, sh] = turn & 1 ? [h, w] : [w, h];
  const d = await fit(f.diff, sw, sh), n = await fit(f.nor, sw, sh), a = f.arm ? await fit(f.arm, sw, sh) : null, ro = f.rough ? await fit(f.rough, sw, sh) : null, oc = f.ao ? await fit(f.ao, sw, sh) : null, o = blank();
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    let u = x % w, v = y % h; if (turn === 1) [u, v] = [sw - 1 - v, u]; else if (turn === 2) [u, v] = [w - 1 - u, h - 1 - v]; else if (turn === 3) [u, v] = [v, sh - 1 - u];
    const s = (v * sw + u) * 3, i = y * W + x, k = 1 - ao + ao * (a ? a[s] : oc ? oc[s] : 255) / 255; let nx = (n[s] / 127.5 - 1) * bump, ny = (n[s + 1] / 127.5 - 1) * bump;
    if (turn === 1) [nx, ny] = [-ny, nx]; else if (turn === 2) [nx, ny] = [-nx, -ny]; else if (turn === 3) [nx, ny] = [ny, -nx];
    for (let q = 0; q < 3; q++) o.c[i * 3 + q] = LIN[d[s + q]] * k;
    o.n[i * 2] = nx; o.n[i * 2 + 1] = ny; o.r[i] = (a ? a[s + 1] : ro ? ro[s] : 220) / 255;
  }
  return o;
}
// The same surface moved [and turned half way round, or mirrored] on the endless tiling.
function move(a, dx, dy, { half = false, mirror = false, flip = false } = {}) {
  const o = blank(), mx = half !== mirror, my = half !== flip;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, s = wrap(my ? dy - y : y + dy, W) * W + wrap(mx ? dx - x : x + dx, W);
    for (let q = 0; q < 3; q++) o.c[i * 3 + q] = a.c[s * 3 + q]; o.n[i * 2] = mx ? -a.n[s * 2] : a.n[s * 2]; o.n[i * 2 + 1] = my ? -a.n[s * 2 + 1] : a.n[s * 2 + 1]; o.r[i] = a.r[s];
  }
  return o;
}
const luma = a => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2]); return o; };
const mean = a => { let s = 0; for (const v of a) s += v; return s / a.length; };
// A soft blur that wraps (three box blurs); r in pixels.
function blur(a, r) {
  r = Math.max(1, Math.round(r)); let s = a, k = 1 / (2 * r + 1);
  for (let pass = 0; pass < 3; pass++) for (const across of [true, false]) {
    const o = new Float32Array(N), at = across ? (l, q) => l * W + wrap(q, W) : (l, q) => wrap(q, W) * W + l;
    for (let l = 0; l < W; l++) { let t = 0; for (let q = -r; q <= r; q++) t += s[at(l, q)]; for (let q = 0; q < W; q++) { o[at(l, q)] = t * k; t += s[at(l, q + r + 1)] - s[at(l, q - r)]; } }
    s = o;
  }
  return s;
}
// Smooth gradient noise that repeats with the tile: `f` cells across, about -1..1 (its spread is always .35).
function noise(f, seed = 1, octaves = 4) {
  const h = (x, y, s) => { let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); v = Math.imul(v ^ (v >>> 15), 2246822519); v = Math.imul(v ^ (v >>> 13), 3266489917); return ((v ^ (v >>> 16)) >>> 0) / 4294967296 * Math.PI * 2; };
  const o = new Float32Array(N); let amp = 1;
  for (let k = 0; k < octaves; k++, amp *= .5) {
    const c = f << k, gx = new Float32Array(c * c), gy = new Float32Array(c * c); for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) { const t = h(i, j, seed + k); gx[j * c + i] = Math.cos(t); gy[j * c + i] = Math.sin(t); }
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10), at = (i, j, u, v) => gx[(j % c) * c + i % c] * u + gy[(j % c) * c + i % c] * v;
    for (let y = 0; y < W; y++) { const q = (y + .5) / W * c, j = Math.floor(q), v = q - j, sv = fade(v); for (let x = 0; x < W; x++) { const p = (x + .5) / W * c, i = Math.floor(p), u = p - i, su = fade(u); o[y * W + x] += amp * lerp(lerp(at(i, j, u, v), at(i + 1, j, u - 1, v), su), lerp(at(i, j + 1, u, v - 1), at(i + 1, j + 1, u - 1, v - 1), su), sv); } }
  }
  const m = mean(o); let d = 0; for (const v of o) d += (v - m) ** 2; d = .35 / Math.sqrt(d / N); for (let i = 0; i < N; i++) o[i] = clamp((o[i] - m) * d, -1, 1);
  return o;
}
// Evens out slow changes of brightness and colour (r: pixels; k: how much), and of the relief (relief), so no repeat shows.
function flatten(a, r = 90, k = .85, relief = .6) {
  for (let q = 0; q < 3; q++) { const p = new Float32Array(N); for (let i = 0; i < N; i++) p[i] = a.c[i * 3 + q]; const b = blur(p, r), m = mean(b); for (let i = 0; i < N; i++) a.c[i * 3 + q] *= (m / Math.max(1e-4, b[i])) ** k; }
  if (relief) for (let q = 0; q < 2; q++) { const p = new Float32Array(N); for (let i = 0; i < N; i++) p[i] = a.n[i * 2 + q]; const b = blur(p, r / 2); for (let i = 0; i < N; i++) a.n[i * 2 + q] -= b[i] * relief; }
  return a;
}
// b over a where the mask (0..1) is 1.
function over(a, b, m) { const o = blank(); for (let i = 0; i < N; i++) { const k = m[i]; for (let q = 0; q < 3; q++) o.c[i * 3 + q] = lerp(a.c[i * 3 + q], b.c[i * 3 + q], k); for (let q = 0; q < 2; q++) o.n[i * 2 + q] = lerp(a.n[i * 2 + q], b.n[i * 2 + q], k); o.r[i] = lerp(a.r[i], b.r[i], k); } return o; }
// Breaks the repeat inside a tile: patches of the same surface from elsewhere, joined along its dark cracks.
function mingle(a, { f = 3, seed = 5, dx = 397, dy = 611, soft = .12, ...how } = {}) {
  const b = move(a, dx, dy, how), n = noise(f, seed, 4), la = luma(a), lb = luma(b), m = mean(la), k = new Float32Array(N);
  for (let i = 0; i < N; i++) k[i] = smooth(-soft, soft, n[i] + clamp((lb[i] - la[i]) / m, -1, 1) * .16);
  return over(a, b, k);
}
// Lays b's grain on a: its light and dark, and its relief.
function grain(a, b, shade = .5, bump = .5) { const l = luma(b), m = mean(l); for (let i = 0; i < N; i++) { const k = (Math.max(.02, l[i] / m)) ** shade; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= k; a.n[i * 2] += b.n[i * 2] * bump; a.n[i * 2 + 1] += b.n[i * 2 + 1] * bump; } return a; }
// Multiplies colour by lerp(1, [r, g, b], mask), and may change roughness: stains, damp, soot.
function stain(a, m, col, rough = 0) { for (let i = 0; i < N; i++) { for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= lerp(1, col[q], m[i]); a.r[i] = clamp(a.r[i] + rough * m[i]); } return a; }
const mask = (n, lo, hi) => Float32Array.from(n, v => smooth(lo, hi, v));
// Relief from a height picture (height in pixels), added to the normals.
function emboss(a, h, k = 1) { for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x; a.n[i * 2] -= (h[y * W + (x + 1) % W] - h[y * W + (x + W - 1) % W]) * .5 * k; a.n[i * 2 + 1] += (h[((y + 1) % W) * W + x] - h[((y + W - 1) % W) * W + x]) * .5 * k; } return a; }

/* ---------------------------------------------------------------- the grade */
// The palette's own hue by brightness: verdigris in the dark, drained in the middle, bone in the light (each of luminance 1).
const unit = c => { const l = lum(...c); return c.map(v => v / l); };
const COLD = unit([.80, 1.03, .98]), MID = unit([1.03, 1, .93]), BONE = unit([1.12, 1, .80]);
// lum: mean albedo wanted; keep: how much of the scan's own colour stays; hue: this layer's own cast; contrast: 1 = as scanned.
// rough: [mean, spread]; bump: strength of the relief; steep: no slope is let past this (a lone deep crack is what betrays a repeat).
function grade(a, { lum: want, keep = .45, hue = [1, 1, 1], contrast = 1, rough = [.85, 1], bump = 1, floor = .18, steep = 0 }) {
  const l = luma(a), m = Math.exp(mean(Float32Array.from(l, v => Math.log(Math.max(1e-4, v))))), h = unit(hue), rm = mean(a.r), out = new Float32Array(N * 3); let gain = want / mean(l);
  const L = Float32Array.from(l, v => { const t = Math.log(Math.max(1e-4, v) / m) * contrast; return Math.exp(t < 0 ? t / (1 - t * floor) : t); });   // (the darkest cracks are lifted a little, never black holes)
  gain = want / mean(L);
  const top = v => v < WHITE * .6 ? v : WHITE * .6 + (WHITE * .4) * (1 - Math.exp(-(v - WHITE * .6) / (WHITE * .4)));
  for (let turn = 0; turn < 6; turn++) { let s = 0; for (let i = 0; i < N; i++) s += top(L[i] * gain); gain *= want / (s / N); }
  for (let i = 0; i < N; i++) {
    const v = top(L[i] * gain), t = L[i] * gain / want, lo = smooth(1.1, .25, t), hi = smooth(1, 2.2, t), own = Math.max(1e-4, l[i]);
    let s = 0; for (let q = 0; q < 3; q++) { const pal = lerp(lerp(MID[q], COLD[q], lo), BONE[q], hi) * h[q]; s += [.2126, .7152, .0722][q] * (out[i * 3 + q] = Math.max(0, lerp(pal, a.c[i * 3 + q] / own, keep))); }
    for (let q = 0; q < 3; q++) out[i * 3 + q] = Math.min(WHITE * 1.1, out[i * 3 + q] / s * v);
    a.n[i * 2] *= bump; a.n[i * 2 + 1] *= bump; let len = Math.hypot(a.n[i * 2], a.n[i * 2 + 1]); if (steep && len > steep * .5) { const k = steep * (1 - .5 * Math.exp(1 - 2 * len / steep)) / len; a.n[i * 2] *= k; a.n[i * 2 + 1] *= k; len *= k; } if (len > .92) { a.n[i * 2] *= .92 / len; a.n[i * 2 + 1] *= .92 / len; }
    a.r[i] = clamp(rough[0] + (a.r[i] - rm) * rough[1], .05, 1);
  }
  a.c = out; return a;
}
// Softens what is only a texel wide (stride: values a texel). Such detail shimmers in motion, is gone one mip down, and is
// most of a file's weight. k: 0 leaves it, 1 takes all of it.
function soften(a, stride, k) {
  const o = new Float32Array(a.length), at = (x, y, q) => a[(wrap(y, W) * W + wrap(x, W)) * stride + q];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let q = 0; q < stride; q++) { const v = at(x, y, q), b = (v * 4 + (at(x - 1, y, q) + at(x + 1, y, q) + at(x, y - 1, q) + at(x, y + 1, q)) * 2 + at(x - 1, y - 1, q) + at(x + 1, y - 1, q) + at(x - 1, y + 1, q) + at(x + 1, y + 1, q)) / 16; o[(y * W + x) * stride + q] = lerp(v, b, k); }
  return o;
}
async function write(name, a, { q = [72, 68], relief = .35, colour = 0 } = {}) {
  a.n = soften(a.n, 2, relief); a.r = soften(a.r, 1, .8); if (colour) a.c = soften(a.c, 3, colour);
  const c = Buffer.alloc(N * 3), n = Buffer.alloc(N * 3), dir = path.join(OUT, name), sizes = []; fs.mkdirSync(dir, { recursive: true });
  let s = 0, clip = 0; const avg = [0, 0, 0];
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) { const v = a.c[i * 3 + k]; avg[k] += v / N; c[i * 3 + k] = clamp(Math.round(srgb(v)), 0, 255); } const v = lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2]); s += v; if (v > .5) clip++; n[i * 3] = Math.round((a.n[i * 2] + 1) * 127.5); n[i * 3 + 1] = Math.round((a.n[i * 2 + 1] + 1) * 127.5); n[i * 3 + 2] = Math.round(a.r[i] * 255); }
  for (const size of [1024, 512]) for (const [f, b, k] of [['c', c, q[0]], ['n', n, q[1]]]) {
    const d = size === W ? b : Buffer.from(await fit(await sharp(b, { raw: { width: W, height: W, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer(), size, size)), file = path.join(dir, `${f}-${size}.webp`), tmp = file + '.' + process.pid;
    await sharp(d, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: size === W ? k : k + 4, smartSubsample: true, effort: 6 }).toFile(tmp); fs.renameSync(tmp, file); sizes.push(fs.statSync(file).size);   // (renamed into place: others are looking at these files)
  }
  console.log(name.padEnd(11), 'albedo', (s / N).toFixed(3), 'rgb', avg.map(v => v.toFixed(3)).join(' '), '| over .5:', (clip / N * 100).toFixed(1) + '%', '| KB', sizes.map(v => (v / 1024).toFixed(0)).join(' '));
  return sizes;
}

/* ---------------------------------------------------------------- the layers */
// Brings the mean back to `want` (after stains were laid on a finished grade).
function level(a, want) { const top = WHITE * 1.05; for (let turn = 0; turn < 4; turn++) { const k = want / mean(luma(a)); for (let i = 0; i < N * 3; i++) a.c[i] = Math.min(top, a.c[i] * k); } return a; }
// Evens out what brightness patches are left after mixing (colour and relief stay).
function even(a, r = 45, k = .8) { const l = luma(a), b = blur(l, r), m = mean(b); for (let i = 0; i < N; i++) { const g = (m / Math.max(1e-4, b[i])) ** k; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= g; } return a; }
// Gives b the mean colour of a (its light and dark stay its own), so that two scans mix without showing where.
function match(b, a) { for (let q = 0; q < 3; q++) { let x = 0, y = 0; for (let i = 0; i < N; i++) { x += a.c[i * 3 + q]; y += b.c[i * 3 + q]; } for (let i = 0; i < N; i++) b.c[i * 3 + q] *= x / y; } return b; }
// Draws a surface's own hue toward one colour, keeping its light and dark (and `keep` of what it had).
function tone(a, col, keep = .3) { const t = unit(col); for (let i = 0; i < N; i++) { const l = Math.max(1e-5, lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2])); for (let q = 0; q < 3; q++) a.c[i * 3 + q] = l * lerp(t[q], a.c[i * 3 + q] / l, keep); } return a; }
// Some scans do not quite meet at their edges: a ragged strip along each edge is laid over with the surface's own middle.
function heal(a, wide = 46, seed = 3) { const n = noise(9, seed, 4), m = new Float32Array(N), d = v => Math.min(v, W - 1 - v); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x; m[i] = smooth(wide, wide * .5, Math.min(d(x), d(y)) + n[i] * wide * .7); } return over(a, move(a, 331, 449, { half: true }), m); }
// A liquid's edge: a thin line where the noise crosses `at`, as damp leaves on cloth and bone when it dries.
const tide = (n, at, w = .03) => Float32Array.from(n, v => Math.exp(-(((v - at) / w) ** 2)));
const times = (a, b) => a.map((v, i) => v * b[i]);

// About how many metres one repeat of each ground layer covers (what TILE in kit.mjs is for the shapes; public/plain/ground.js
// has the exact figures): the scans are laid so that leaves, stones and moss come out near life size.
export const GROUND = Object.freeze({ g_meadow: 2.5, g_litter: 2.3, g_mud: 2.5, g_soil: 2.5, g_ash: 2.5, g_asphalt: 4, g_track: 2.7, g_stubble: 2.5, g_peat: 2.5 });
// Where the plaster has fallen: seeds chosen so that the holes lie evenly over the tile (no large bald or crowded corner).
const wallHoles = (a = 43, b = 9) => { const n = noise(6, a, 5), h = noise(22, b, 4); for (let i = 0; i < N; i++) n[i] += h[i] * .3; return n; };

export const LAYERS = {
  async stone() {
    const a = even(mingle(flatten(await lay('rock_08', { ao: .5 }), 40, .97, .9), { f: 3, half: true }), 26, .9), p = even(flatten(await lay('rock_2', { ao: .8 }), 40, .95, .8), 26, .8);
    return grade(grain(a, p, .28, .35), { lum: .30, keep: .2, hue: [1.02, 1, .96], contrast: .85, rough: [.88, .8], bump: .8, floor: .7 });
  },
  async rock() {
    // (the Crown shows this twenty times over at once: mixed twice, once with itself on its side, so that no form is seen again)
    const one = flatten(await lay('marble_cliff_05', { ao: .4 }), 50, .97, .85), two = flatten(await lay('marble_cliff_05', { ao: .4, turn: 1 }), 50, .97, .85), g = mingle(flatten(await lay('dark_rock', { repeat: 2 }), 60, .9, .8), { f: 4, half: true });
    const a = even(over(mingle(one, { f: 4, seed: 8, half: true, soft: .08 }), move(two, 173, 709), mask(noise(5, 14, 5), -.06, .06)), 30, .95);
    return grade(grain(a, g, .6, .5), { lum: .10, keep: .12, hue: [.97, 1, 1.01], contrast: .72, rough: [.72, 1], bump: 1.15, floor: 1.6, steep: .5 });
  },
  async wall() {
    const p = level(even(mingle(flatten(await lay('cracked_concrete_wall', { repeat: 2 }), 60, .92, .5), { f: 3, half: true }), 50, .8), .35), b = level(tone(flatten(await lay('castle_brick_02_white', { bump: 1.2 }), 60, .9, .4), [1.08, 1, .89], .5), .30), n = wallHoles();
    const m = mask(n, .40, .43), lip = blur(m, 2), shade = Float32Array.from(blur(m, 5), (v, i) => clamp((1 - v) * 1.3) * m[i]), dirt = Float32Array.from(blur(m, 26), (v, i) => clamp(v * 1.4) * (1 - m[i]));
    const o = stain(stain(over(p, b, m), shade, [.72, .72, .71]), dirt, [.93, .915, .88]);
    return grade(even(emboss(o, Float32Array.from(lip, v => -v * 3), 1), 40, .6), { lum: .32, keep: .4, contrast: .82, rough: [.88, .8], floor: .8, steep: .6 });
  },
  async brick() { const a = even(flatten(await lay('castle_brick_02_white', { bump: 1.2, ao: .55 }), 50, .95, .4), 40, .9); return level(stain(grade(a, { lum: .14, keep: .42, hue: [1.05, 1, .93], contrast: .9, rough: [.88, .8], floor: .4 }), mask(noise(5, 33, 5), -.5, 1), [.74, .72, .70]), .14); },
  async slate() {
    const a = grade(flatten(await lay('grey_roof_tiles_02'), 60, .9, .3), { lum: .11, keep: .3, contrast: 1.15, rough: [.58, 1.2], bump: 1.2 }), l = luma(a), n = noise(48, 44, 4), w = noise(7, 47, 5);
    for (let i = 0; i < N; i++) n[i] += (l[i] / .11 - 1) * .5;
    return level(stain(stain(a, times(mask(n, .34, .5), mask(w, -.3, .4)), [1.7, 1.64, 1.42], .2), mask(noise(5, 49, 5), -.3, 1), [.74, .78, .72], .08), .11);      // (crusts of lichen, green damp)
  },
  async planks() { const a = await lay('brown_planks_03'); return grade(even(flatten(a, 60, .85, .3), 34, .7), { lum: .16, keep: .32, contrast: 1, rough: [.84, 1], bump: 1.15 }); },
  async bark() { return grade(even(flatten(await lay('bark_willow_02'), 60, .95, .3), 60, .9), { lum: .10, keep: .32, contrast: .95, rough: [.9, 1], bump: 1.2 }); },
  async iron() {
    // Scaly rust, and on it what is left of a paint: taken from a scan whose paint is the blue-green part.
    const rust = tone(grain(flatten(await lay('acg:Rust004'), 50, .95, .3), flatten(await lay('acg:Metal025'), 50, .95, .3), .9, .6), [.130, .100, .074], .15), scan = await lay('acg:PaintedMetal014'), n = noise(4, 71, 6), m = new Float32Array(N);
    for (let i = 0; i < N; i++) m[i] = smooth(.9, 1.05, scan.c[i * 3 + 2] / Math.max(.004, scan.c[i * 3])) * smooth(.20, .26, n[i]);
    const paint = level(tone(flatten(scan, 50, .95, .3), [.108, .124, .110], .15), .125), o = over(level(rust, .11), paint, m), seep = Float32Array.from(blur(m, 6), (v, i) => clamp(4 * v * (1 - v)) * m[i]);
    for (let i = 0; i < N; i++) o.r[i] = lerp(.86, .58, m[i]) + (rust.r[i] - .5) * .2;
    return grade(stain(emboss(o, blur(m, 1), 2.2), seep, [.86, .66, .50]), { lum: .12, keep: .8, contrast: 1.05, rough: [.76, 1], bump: 1.1 });
  },
  async bone() {
    const a = grade(grain(even(heal(flatten(await lay('marble_rock_02', { turn: 1, ao: .7 }), 50, .95, .6)), 40, .85), flatten(await lay('rock_2', { repeat: 2 }), 40, .95, .8), .25, .35), { lum: .42, keep: .22, hue: [1.05, 1, .88], contrast: .85, rough: [.62, 1], floor: 1.1 }), n = noise(5, 53, 6), p = noise(12, 57, 5);
    return level(stain(stain(stain(a, mask(n, -.4, .9), [.82, .74, .61], .08), tide(n, .3, .02), [.88, .83, .74]), mask(p, .3, .8), [.76, .68, .55], .1), .42);
  },
  async cloth() {
    const a = grade(even(flatten(grain(await lay('acg:Fabric036', { repeat: 2, bump: 1.6 }), await lay('hessian_380', { repeat: 2 }), .5, .6), 60, .95, .3), 40, .8), { lum: .30, keep: .1, hue: [1.09, 1, .84], contrast: 1.1, rough: [.94, .5] }), n = noise(4, 64, 6), p = noise(9, 69, 6), fold = noise(3, 73, 3);
    emboss(a, blur(Float32Array.from(fold, v => (1 - Math.abs(v)) ** 3 * 4.5), 9), 1);                               // (soft creases of a cloth long folded)
    return level(stain(stain(stain(a, mask(n, -.4, .9), [.82, .77, .68]), tide(n, .26, .016), [.88, .83, .75]), times(mask(p, .2, .3), mask(p, 1, .2)), [.94, .9, .83]), .30);
  },
  async earth() {
    const a = mingle(flatten(await lay('brown_mud_dry', { repeat: 2 }), 60, .9, .5), { f: 3, half: true }), b = match(flatten(await lay('acg:Ground024'), 40, .97, .5), a), m = mask(noise(8, 77, 5), -.05, .2);
    return grade(even(over(a, b, m), 40, .85), { lum: .09, keep: .3, hue: [1.06, 1, .9], contrast: .95, rough: [.9, 1] });
  },
  async straw() { const a = flatten(await lay('acg:ThatchedRoof002A', { bump: 1.1 }), 50, .95, .4); return grade(even(mingle(a, { f: 3, mirror: true, dx: 311 }), 40, .9), { lum: .26, keep: .1, hue: [1.19, 1, .64], contrast: 1.05, rough: [.88, 1] }); },

  /* the ground, seen from above (GROUND says how large one repeat is meant to be) */
  async g_meadow() {
    const a = flatten(await lay('acg:Grass004', { bump: 1.2 }), 60, .95, .3), b = match(mingle(flatten(await lay('acg:Ground024'), 40, .97, .4), { f: 5, half: true }), a), n = noise(11, 81, 6), g = noise(5, 85, 5);
    const o = grade(even(over(a, level(b, mean(luma(a)) * .8), mask(n, .3, .6)), 50, .7), { lum: .13, keep: .04, hue: [1.17, 1, .74], contrast: 1.05, rough: [.93, .6] });
    return level(stain(o, mask(g, -.6, 1), [.84, .89, .83]), .13);                                                 // (some of it not quite dead)
  },
  async g_litter() {
    const a = flatten(await lay('acg:ScatteredLeaves009'), 50, .95, .3), b = match(mingle(flatten(await lay('acg:Ground023'), 50, .95, .3), { f: 4, half: true }), a);
    return grade(even(over(mingle(a, { f: 4, seed: 12, half: true }), b, mask(noise(7, 91, 5), -.02, .12)), 45, .8), { lum: .075, keep: .25, hue: [1.12, 1, .84], contrast: .95, rough: [.76, 1.2] });
  },
  async g_mud() {
    const a = flatten(await lay('acg:Ground050'), 60, .8, .3), b = mingle(flatten(await lay('brown_mud_03', { repeat: 2 }), 50, .95, .85), { f: 5, half: true }), wet = Float32Array.from(a.r, v => smooth(.45, .15, v)), o = grain(b, a, .5, .5);
    for (let i = 0; i < N; i++) { const k = 1 - .85 * wet[i]; o.n[i * 2] *= k; o.n[i * 2 + 1] *= k; o.r[i] = lerp(o.r[i], .1, wet[i]); }      // (standing water is flat, dark and smooth)
    return grade(stain(even(o, 40, .85), wet, [.76, .77, .78]), { lum: .055, keep: .25, hue: [1.06, 1, .9], contrast: 1, rough: [.5, 1] });
  },
  async g_soil() {
    const b = mingle(flatten(await lay('brown_mud_dry', { repeat: 2 }), 50, .95, .4), { f: 5, seed: 17, half: true }), a = match(mingle(flatten(await lay('acg:Ground048', { repeat: 2, bump: 1.1 }), 50, .95, .3), { f: 5, half: true }), b), m = mask(noise(9, 95, 6), -.1, .12);
    return grade(even(over(a, b, m), 40, .85), { lum: .08, keep: .28, hue: [1.06, 1, .9], contrast: 1, rough: [.88, 1], bump: 1.1 });
  },
  async g_ash() { return grade(even(mingle(flatten(await lay('burned_ground_01', { repeat: 2 }), 60, .85, .4), { f: 5, half: true }), 40, .75), { lum: .045, keep: .1, contrast: 1.1, rough: [.92, .7], bump: 1.1 }); },
  async g_asphalt() {
    const a = flatten(await lay('acg:Asphalt027C', { bump: 1.5 }), 50, .95, .3), b = match(flatten(await lay('acg:Asphalt026C', { turn: 1, bump: 1.5 }), 26, .97, .3), a), g = tone(flatten(await lay('asphalt_01', { repeat: 2 }), 40, .97, .5), [1, 1, 1], 0);
    const o = even(over(a, b, mask(noise(4, 121, 4), 0, .2)), 26, .9), l = luma(o), t = blur(l, 3), m = mean(l), crack = Float32Array.from(t, v => smooth(.86, .55, v / m));      // (what is dark when seen a little blurred is a crack, not gravel)
    return level(stain(grade(grain(o, g, .8, .5), { lum: .085, keep: .05, contrast: 1.4, rough: [.82, 1], floor: .3 }), crack, [.42, .44, .42], .08), .085);
  },
  async g_track() {
    const a = mingle(flatten(await lay('acg:Ground103'), 40, .97, .4), { f: 4, half: true }), b = match(flatten(await lay('rocks_ground_03'), 40, .97, .4), a), c = match(flatten(await lay('stony_dirt_path'), 40, .97, .4), a);
    for (let i = 0; i < N * 3; i++) c.c[i] = lerp(c.c[i], a.c[i], .45);                                            // (its stones, but not its black earth)
    return grade(even(over(over(a, b, mask(noise(7, 101, 5), -.02, .12)), c, mask(noise(9, 104, 5), .05, .4)), 36, .9), { lum: .12, keep: .12, hue: [1.05, 1, .86], contrast: .95, rough: [.9, 1], bump: 1.1, floor: .4 });
  },
  async g_stubble() {
    const a = flatten(await lay('acg:Ground071'), 45, .95, .4), b = flatten(await lay('acg:Ground071', { turn: 1 }), 45, .95, .4), t = mingle(over(a, move(b, 233, 517), mask(noise(5, 131, 5), -.03, .03)), { f: 5, half: true, soft: .05 });
    return grade(even(t, 36, .85), { lum: .18, keep: .1, hue: [1.15, 1, .75], contrast: 1.3, rough: [.9, 1], bump: 1.1 });
  },
  async g_peat() {
    const a = mingle(flatten(await lay('acg:Moss001', { repeat: 2 }), 50, .95, .3), { f: 5, half: true }), b = match(flatten(await lay('acg:Ground024'), 40, .97, .3), a), n = noise(9, 111, 6), o = even(over(level(b, .036), level(a, .045), mask(n, -.12, .06)), 50, .6), wet = mask(n, .05, -.4);
    return level(stain(grade(o, { lum: .042, keep: .15, hue: [1.02, 1, .74], contrast: .95, rough: [.72, 1] }), wet, [.74, .75, .76], -.4), .042);
  }
};
// How a layer is packed, where the usual is not right: webp quality of [colour, normal], and how much texel-wide detail goes.
const PACK = {
  stone: { q: [78, 74], relief: 0 }, rock: { q: [84, 80], relief: 0 }, bone: { q: [80, 78], relief: 0 }, planks: { q: [76, 78], relief: 0 }, slate: { q: [78, 74], relief: .2 }, wall: { q: [76, 72] },
  bark: { relief: .7 }, brick: { relief: .6 }, cloth: { relief: .85, colour: .35 }, earth: { relief: .7 },
  g_meadow: { relief: .8, colour: .2 }, g_litter: { relief: .75 }, g_soil: { relief: .7, colour: .2 }, g_asphalt: { relief: .75, colour: .2 }, g_track: { relief: .7 }, g_peat: { relief: .75 }, g_stubble: { q: [68, 68], relief: .5, colour: .3 }, g_ash: { colour: .2 }
};

export { source, lay, fit, grade, noise, wallHoles, W };
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LAYERS); let big = 0, small = 0;
  for (const name of names) { if (!LAYERS[name]) { console.error('no such layer:', name); process.exitCode = 1; continue; } const s = await write(name, await LAYERS[name](), PACK[name]); big += s[0] + s[1]; small += s[2] + s[3]; }
  console.log(`${names.length} layers: 1024 ${(big / 1e6).toFixed(2)} MB, 512 ${(small / 1e6).toFixed(2)} MB`);
}
