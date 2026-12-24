// The Folded Town's ground: photo-scanned CC0 surfaces (Poly Haven, ambientCG) mixed, stained and graded for a wet night.
//   public/textures/town/g_<name>/c-<size>.webp   base colour (sRGB), ambient occlusion folded in
//   public/textures/town/g_<name>/n-<size>.webp   normal X (R) and Y (G, +Y up), roughness (B)
// Sizes 1024 and 512, seamless. What is laid in rows (setts, flags, bays of concrete, trenches, seams, paint) is not in these
// pictures: public/town/ground.js draws it along the streets. Here is only what the things are made of, so nothing repeats
// that an eye could count.
//
//   node scripts/town/ground-surfaces.mjs [g_asphalt ...]      all of them without names; TOWN_SURFACES=<dir> writes elsewhere
//
// Downloads are cached by the plain's helper (scripts/plain/surfaces.mjs) in /home/user/plain-raw. Sources: CREDITS.md there.
import fs from 'node:fs';
import path from 'node:path';
import { sharp, REPO } from '../plain/tools.mjs';
import { lay, fit, grade, noise, W } from '../plain/surfaces.mjs';

const OUT = process.env.TOWN_SURFACES || path.join(REPO, 'public/textures/town'), N = W * W;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = v => v & W - 1;
const srgb = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055), lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const luma = a => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2]); return o; }, mean = a => { let s = 0; for (const v of a) s += v; return s / a.length; };
const mask = (n, lo, hi) => Float32Array.from(n, v => smooth(lo, hi, v)), blank = () => ({ c: new Float32Array(N * 3), n: new Float32Array(N * 2), r: new Float32Array(N) });

// A soft blur that wraps (three box blurs); r in pixels.
function blur(a, r) {
  r = Math.max(1, Math.round(r)); let s = a; const k = 1 / (2 * r + 1);
  for (let pass = 0; pass < 3; pass++) for (const across of [true, false]) {
    const o = new Float32Array(N), at = across ? (l, q) => l * W + wrap(q) : (l, q) => wrap(q) * W + l;
    for (let l = 0; l < W; l++) { let t = 0; for (let q = -r; q <= r; q++) t += s[at(l, q)]; for (let q = 0; q < W; q++) { o[at(l, q)] = t * k; t += s[at(l, q + r + 1)] - s[at(l, q - r)]; } }
    s = o;
  }
  return s;
}
const blur3 = (c, r) => [0, 1, 2].map(q => blur(Float32Array.from({ length: N }, (_, i) => c[i * 3 + q]), r));
// Evens out slow changes of brightness, colour and relief, so that no repeat shows from afar.
function flatten(a, r = 60, k = .93, relief = .5) {
  blur3(a.c, r).forEach((b, q) => { const m = mean(b); for (let i = 0; i < N; i++) a.c[i * 3 + q] *= (m / Math.max(1e-4, b[i])) ** k; });
  if (relief) for (let q = 0; q < 2; q++) { const b = blur(Float32Array.from({ length: N }, (_, i) => a.n[i * 2 + q]), r / 2); for (let i = 0; i < N; i++) a.n[i * 2 + q] -= b[i] * relief; }
  return a;
}
// b over a where the mask (0..1) is 1.
function over(a, b, m) { const o = blank(); for (let i = 0; i < N; i++) { const k = m[i]; for (let q = 0; q < 3; q++) o.c[i * 3 + q] = lerp(a.c[i * 3 + q], b.c[i * 3 + q], k); for (let q = 0; q < 2; q++) o.n[i * 2 + q] = lerp(a.n[i * 2 + q], b.n[i * 2 + q], k); o.r[i] = lerp(a.r[i], b.r[i], k); } return o; }
// The same surface half way round and elsewhere on its endless tiling.
function turned(a, dx = 397, dy = 611) { const o = blank(); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, s = wrap(dy - y) * W + wrap(dx - x); for (let q = 0; q < 3; q++) o.c[i * 3 + q] = a.c[s * 3 + q]; o.n[i * 2] = -a.n[s * 2]; o.n[i * 2 + 1] = -a.n[s * 2 + 1]; o.r[i] = a.r[s]; } return o; }
// Breaks the repeat inside a tile: patches of itself from elsewhere, joined where it is dark anyway.
function mingle(a, f = 4, seed = 5) { const b = turned(a), n = noise(f, seed, 4), la = luma(a), lb = luma(b), m = mean(la); return over(a, b, Float32Array.from(n, (v, i) => smooth(-.12, .12, v + clamp((lb[i] - la[i]) / m, -1, 1) * .16))); }
// b with the mean colour of a, times k.
function match(b, a, k = 1) { for (let q = 0; q < 3; q++) { let x = 0, y = 0; for (let i = 0; i < N; i++) { x += a.c[i * 3 + q]; y += b.c[i * 3 + q]; } for (let i = 0; i < N; i++) b.c[i * 3 + q] *= x / y * k; } return b; }
// Multiplies colour by [r, g, b] under a mask, moves its roughness, flattens its relief.
function stain(a, m, col, rough = 0, flat = 0) { for (let i = 0; i < N; i++) { const k = m[i]; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= lerp(1, col[q], k); a.r[i] = clamp(a.r[i] + rough * k); a.n[i * 2] *= 1 - flat * k; a.n[i * 2 + 1] *= 1 - flat * k; } return a; }
// Relief from a height picture (in pixels).
function emboss(a, h, k = 1) { for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x; a.n[i * 2] -= (h[y * W + wrap(x + 1)] - h[y * W + wrap(x - 1)]) * .5 * k; a.n[i * 2 + 1] += (h[wrap(y + 1) * W + x] - h[wrap(y - 1) * W + x]) * .5 * k; } return a; }
// Round spots strewn over the tile: 0..1, one inside. list: [x, y, r] in parts of the tile.
function spots(count, r0, r1, seed) {
  const o = new Float32Array(N), rnd = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7 + seed * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < count; i++) {
    const cx = rnd(i, 1) * W, cy = rnd(i, 2) * W, r = lerp(r0, r1, rnd(i, 3) ** 2), long = 1 + rnd(i, 4) * .5, t = rnd(i, 5) * 3.14, c = Math.cos(t), s = Math.sin(t), R = Math.ceil(r * 1.7);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = Math.hypot((x * c + y * s) / long, x * s - y * c) / r, p = wrap(Math.round(cy) + y) * W + wrap(Math.round(cx) + x), v = smooth(1.05, .8, d); if (v > o[p]) o[p] = v; }
  }
  return o;
}
const soften = (a, stride, k) => { const o = new Float32Array(a.length), at = (x, y, q) => a[(wrap(y) * W + wrap(x)) * stride + q]; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let q = 0; q < stride; q++) { const v = at(x, y, q), b = (v * 4 + (at(x - 1, y, q) + at(x + 1, y, q) + at(x, y - 1, q) + at(x, y + 1, q)) * 2 + at(x - 1, y - 1, q) + at(x + 1, y - 1, q) + at(x - 1, y + 1, q) + at(x + 1, y + 1, q)) / 16; o[(y * W + x) * stride + q] = lerp(v, b, k); } return o; };
async function write(name, a, [qc, qn], relief) {
  a.n = soften(a.n, 2, relief); a.r = soften(a.r, 1, .8);
  const c = Buffer.alloc(N * 3), n = Buffer.alloc(N * 3), dir = path.join(OUT, name), sizes = []; fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) c[i * 3 + k] = clamp(Math.round(srgb(a.c[i * 3 + k])), 0, 255); n[i * 3] = Math.round((a.n[i * 2] + 1) * 127.5); n[i * 3 + 1] = Math.round((a.n[i * 2 + 1] + 1) * 127.5); n[i * 3 + 2] = Math.round(a.r[i] * 255); }
  for (const size of [1024, 512]) for (const [f, b, q] of [['c', c, qc], ['n', n, qn]]) {
    const d = size === W ? b : Buffer.from(await fit(await sharp(b, { raw: { width: W, height: W, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer(), size, size)), file = path.join(dir, `${f}-${size}.webp`), tmp = file + '.' + process.pid;
    await sharp(d, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: q, smartSubsample: true, effort: 5 }).toFile(tmp); fs.renameSync(tmp, file); sizes.push(fs.statSync(file).size);
  }
  console.log(name.padEnd(11), 'albedo', mean(luma(a)).toFixed(3), 'rough', mean(a.r).toFixed(2), '| KB', sizes.map(v => (v / 1024).toFixed(0)).join(' '));
}

/* ---------------------------------------------------------------- the layers */
// [webp quality of colour and relief, how much texel-wide relief goes, the recipe]
export const LAYERS = {
  // Rolled asphalt fifty years old: the binder worn off, the chippings standing out of it, polished on top. 4 m a tile.
  g_asphalt: [[74, 72], .3, async () => {
    const a = mingle(flatten(await lay('worn_asphalt', { repeat: 2, bump: 1.2 }), 50, .96, .8), 5, 3), b = match(mingle(flatten(await lay('acg:Asphalt031', { repeat: 2, bump: 1.3 }), 40, .96, .8), 4, 9), a), o = over(a, b, mask(noise(5, 21, 5), -.1, .15));
    const l = luma(o), m = mean(l), chips = Float32Array.from(l, v => smooth(1.15, 1.9, v / m)), fret = mask(noise(7, 27, 6), .22, .42);
    stain(o, chips, [1, 1, 1], -.22); emboss(stain(o, fret, [.86, .86, .87], .1), blur(Float32Array.from(fret, v => -v * .9), 4));          // (frets: where the top has gone to gravel)
    return grade(stain(o, spots(26, 5, 13, 4), [.6, .6, .6], -.1, .6), { lum: .06, keep: .06, hue: [1.01, 1, .98], contrast: 1.15, rough: [.6, 1.2], bump: 1.1, floor: .4, steep: .7 });
  }],
  // The granite the setts are cut of: speckled, hammered, its high places polished by a century of wheels. 1.8 m.
  g_cobble: [[74, 70], .4, async () => {
    const a = flatten(await lay('acg:Granite002A', { repeat: 2 }), 40, .97, .9), r = flatten(await lay('dark_rock', { repeat: 4 }), 30, .95, .9), l = luma(r), m = mean(l), o = blank();
    for (let i = 0; i < N; i++) { const k = (l[i] / m) ** .5; for (let q = 0; q < 3; q++) o.c[i * 3 + q] = a.c[i * 3 + q] ** .8 * k; o.n[i * 2] = r.n[i * 2] * .8; o.n[i * 2 + 1] = r.n[i * 2 + 1] * .8; o.r[i] = .5 + (r.r[i] - .6) * .6 + (1 - k) * .2; }
    return grade(stain(o, mask(noise(6, 61, 5), .05, .6), [.82, .78, .7], .08), { lum: .12, keep: .22, contrast: .9, rough: [.5, 1], bump: 1, floor: .5, steep: .5 });
  }],
  // Pressed concrete flags: sand and small stones, worn, spotted black with old chewing gum. 3 m.
  g_pave: [[72, 70], .4, async () => {
    const a = mingle(flatten(await lay('granular_concrete', { repeat: 2, bump: 1.4 }), 50, .95, .8), 5, 4), b = match(flatten(await lay('concrete_floor_01', { repeat: 2, bump: 1.1 }), 45, .96, .8), a), o = over(a, b, mask(noise(4, 31, 5), -.3, .6).map(v => v * .55)), wear = noise(5, 35, 6);
    stain(o, mask(wear, -.2, .7), [.76, .75, .71], -.06); stain(o, mask(noise(13, 37, 4), .3, .6), [.8, .82, .76], .06);
    return grade(stain(o, spots(110, 3, 7, 8), [.42, .42, .43], -.18, .7), { lum: .16, keep: .2, hue: [1.02, 1, .94], contrast: 1.1, rough: [.6, 1.1], bump: 1.1, floor: .4, steep: .6 });
  }],
  // Concrete cast on the spot, trowelled, scabbed, soaked with oil. 4 m.
  g_yard: [[72, 70], .4, async () => {
    const a = flatten(await lay('concrete_floor_02', { bump: 1.2 }), 80, .8, .5), b = match(flatten(await lay('acg:Concrete036', { bump: 1.2 }), 70, .85, .5), a), o = over(a, b, mask(noise(4, 41, 5), -.1, .1)), oil = noise(5, 45, 6), scab = mask(noise(11, 47, 6), .46, .52);
    emboss(stain(o, scab, [.78, .75, .7], .16), blur(Float32Array.from(scab, v => -v), 3)); stain(o, mask(oil, .24, .62), [.4, .39, .4], -.2, .4);
    return grade(stain(o, spots(18, 6, 20, 12), [.5, .48, .46], -.16, .4), { lum: .13, keep: .2, hue: [1.02, 1, .93], contrast: .72, rough: [.6, 1.1], bump: 1.1, floor: .4, steep: .6 });
  }],
  // Railway ballast: broken stone the size of a fist, brown with rust and brake dust, black with grease between. 3.2 m.
  g_gravel: [[72, 72], .2, async () => {
    const o = mingle(flatten(await lay('gravel_stones', { bump: 1.3, ao: 1 }), 60, .95, .4), 4, 6);
    stain(o, mask(noise(5, 53, 5), -.3, .6), [.86, .7, .52], .04); stain(o, mask(noise(8, 55, 5), .15, .5), [.55, .54, .53], -.12);
    return grade(o, { lum: .1, keep: .3, hue: [1.06, 1, .9], contrast: 1.05, rough: [.62, 1], bump: 1.15, floor: .3 });
  }],
  // Trodden mud, wet through, with water in the treads. 2.5 m.
  g_mud: [[70, 70], .3, async () => {
    const a = flatten(await lay('brown_mud', { bump: 1.2 }), 60, .9, .4), b = match(mingle(flatten(await lay('brown_mud_03', { repeat: 2 }), 50, .95, .7), 5, 7), a), o = over(a, b, mask(noise(4, 63, 5), .05, .3)), l = blur(luma(o), 4), m = mean(l), low = Float32Array.from(l, v => smooth(.95, .62, v / m));
    return grade(stain(o, low, [.72, .74, .78], -.45, .85), { lum: .05, keep: .25, hue: [1.07, 1, .88], contrast: 1, rough: [.42, 1], bump: 1.1, floor: .4 });
  }],
  // Winter grass by a street: trodden flat, olive and straw, last autumn's leaves rotting in it. 2.4 m.
  g_grass: [[74, 70], .3, async () => {
    const a = flatten(await lay('leafy_grass', { bump: 1.3, ao: 1 }), 60, .92, .4), b = match(flatten(await lay('acg:Ground037', { bump: 1.1 }), 60, .92, .4), a, .8), o = over(a, b, mask(noise(5, 71, 5), .08, .34)), leaf = await lay('winter_leaves', { bump: 1.2, ao: 1 }), m = noise(7, 75, 5), l = luma(leaf), ml = mean(l);
    const k = Float32Array.from(m, (v, i) => smooth(.26, .4, v + clamp(l[i] / ml - 1, -.6, .6) * .22)), p = over(o, match(leaf, o, 1.25), k); for (let i = 0; i < N; i++) if (k[i] > .01) { p.c[i * 3] *= lerp(1, 1.35, k[i]); p.c[i * 3 + 2] *= lerp(1, .7, k[i]); p.r[i] -= .25 * k[i]; }
    return grade(p, { lum: .07, keep: .55, hue: [1.04, 1, .78], contrast: 1.1, rough: [.72, 1], bump: 1.2, floor: .3 });
  }],
  // What lies under a town where nothing covers it: cinders, clay, crumbs of brick and glass. 2.6 m.
  g_earth: [[72, 70], .3, async () => {
    const a = flatten(await lay('rock_ground_02', { bump: 1.1 }), 60, .92, .5), b = match(mingle(flatten(await lay('park_dirt', { bump: 1.1 }), 60, .92, .5), 4, 11), a, .85), o = over(a, b, mask(noise(4, 81, 5), -.05, .2));
    return grade(stain(stain(o, spots(60, 3, 9, 15), [1.5, .78, .55], .05), mask(noise(7, 85, 5), .1, .5), [.62, .62, .64], -.16), { lum: .06, keep: .3, hue: [1.05, 1, .9], contrast: 1.05, rough: [.62, 1], bump: 1.1, floor: .4 });
  }]
};
if (process.argv[1] === new URL(import.meta.url).pathname) for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LAYERS)) { if (!LAYERS[name]) { console.error('no such layer:', name); process.exitCode = 1; continue; } const [q, relief, make] = LAYERS[name]; await write(name, await make(), q, relief); }
