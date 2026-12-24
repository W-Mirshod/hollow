// Helion's surfaces: photo-scanned CC0 textures (Poly Haven, ambientCG) mixed with relief of our own (carving, barnacles,
// coral, crusts, flags) and graded to one palette: ivory, bone, one old green, one old gold.
//   public/textures/helion/<name>/c-<size>.webp   base colour (sRGB), the relief's own shade folded in
//   public/textures/helion/<name>/n-<size>.webp   normal X (R) and Y (G, +Y up), roughness (B); the shader makes the normal's Z
// Sizes 1024 and 512, seamless. <name>: the eight of tiles.mjs for shapes, g_* for the ground (GROUND below: metres a repeat).
//
//   node scripts/helion/surfaces.mjs [layer ...]      all of them without names; HELION_SURFACES=<dir> writes elsewhere
//
// What is ours is a height field first, in texels: the normal, the shade in its hollows and the dirt that lies there all
// come from the same relief, so they agree. White things live by that: the mean is held well below white, the light is left
// to do the rest. A shape's tint reaches 2, so no texel may pass WHITE.
import fs from 'node:fs';
import path from 'node:path';
import { sharp, REPO } from '../plain/tools.mjs';
import { lay, fit, W } from '../plain/surfaces.mjs';

const OUT = process.env.HELION_SURFACES || path.join(REPO, 'public/textures/helion');
const N = W * W, WHITE = .74;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrap = (v, n = W) => ((v % n) + n) % n;
const srgb = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const unit = c => { const l = lum(...c); return c.map(v => v / l); };
const rng = seed => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash = (i, seed = 1) => { let v = Math.imul(i + 1, 374761393) ^ Math.imul(seed, 1274126177); v = Math.imul(v ^ (v >>> 15), 2246822519); v = Math.imul(v ^ (v >>> 13), 3266489917); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };

/* ---------------------------------------------------------------- fields: one number a texel, all of them wrap */
const field = fn => { const o = new Float32Array(N); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) o[y * W + x] = fn(x, y, y * W + x); return o; };
// Smooth gradient noise that repeats with the tile, -1..1 with a spread of .35 (read only: they are kept). f: cells across,
// or [across, down], which draws it out into streaks.
const remember = new Map();
function noise(f, seed = 1, octaves = 4) {
  const [fx, fy] = f.length ? f : [f, f], key = ((fx * 4096 + fy) * 4096 + seed) * 16 + octaves, kept = remember.get(key); if (kept) return kept;
  const o = new Float32Array(N); let amp = 1;
  for (let k = 0; k < octaves; k++, amp *= .5) {
    const p = fx << k, q = fy << k, gx = new Float32Array(p * q), gy = new Float32Array(p * q); for (let i = 0; i < p * q; i++) { const t = hash(i, seed + k * 97) * Math.PI * 2; gx[i] = Math.cos(t); gy[i] = Math.sin(t); }
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10), g = (i, j, u, v) => { const e = (j % q) * p + i % p; return gx[e] * u + gy[e] * v; };
    for (let y = 0; y < W; y++) { const Y = (y + .5) / W * q, j = Math.floor(Y), v = Y - j, sv = fade(v); for (let x = 0; x < W; x++) { const X = (x + .5) / W * p, i = Math.floor(X), u = X - i, su = fade(u); o[y * W + x] += amp * lerp(lerp(g(i, j, u, v), g(i + 1, j, u - 1, v), su), lerp(g(i, j + 1, u, v - 1), g(i + 1, j + 1, u - 1, v - 1), su), sv); } }
  }
  const m = mean(o); let d = 0; for (const v of o) d += (v - m) ** 2; d = .35 / Math.sqrt(d / N); for (let i = 0; i < N; i++) o[i] = clamp((o[i] - m) * d, -1, 1);
  remember.set(key, o); return o;
}
const mean = a => { let s = 0; for (const v of a) s += v; return s / a.length; };
const map = (a, fn) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = fn(a[i], i); return o; };
const mask = (a, lo, hi) => map(a, v => smooth(lo, hi, v));
// A field read between texels.
function at(a, x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, l = wrap(j) * W, m = wrap(j + 1) * W, p = wrap(i), q = wrap(i + 1); return (a[l + p] * (1 - u) + a[l + q] * u) * (1 - v) + (a[m + p] * (1 - u) + a[m + q] * u) * v; }
// Three box blurs; r in texels.
function blur(a, r) {
  r = Math.max(1, Math.round(r)); let s = a; const k = 1 / (2 * r + 1);
  for (let pass = 0; pass < 3; pass++) for (const across of [true, false]) {
    const o = new Float32Array(N), step = across ? 1 : W, line = across ? W : 1;
    for (let l = 0; l < W; l++) { const b = l * line; let t = 0; for (let q = -r; q <= r; q++) t += s[b + wrap(q) * step]; for (let q = 0; q < W; q++) { o[b + q * step] = t * k; t += s[b + wrap(q + r + 1) * step] - s[b + wrap(q - r) * step]; } }
    s = o;
  }
  return s;
}
// Cells round scattered points, n across (and ny down). d: texels to the cell's middle, edge: texels to its border,
// id: which cell, x y: the way from the middle. calm: 0 scattered .. 1 a grid; warp: a field pair that bends the borders.
function cells(n, seed, { ny = n, calm = .1, relax = 0, warp = null, bend = 0 } = {}) {
  const w = W / n, h = W / ny, px = new Float32Array(n * ny), py = new Float32Array(n * ny), r = rng(seed * 7919);
  for (let j = 0; j < ny; j++) for (let i = 0; i < n; i++) { px[j * n + i] = (i + .5 + (r() - .5) * (1 - calm) + (relax && j % 2 ? .5 : 0)) * w; py[j * n + i] = (j + .5 + (r() - .5) * (1 - calm)) * h; }
  const d = new Float32Array(N), edge = new Float32Array(N), id = new Int32Array(N), dx = new Float32Array(N), dy = new Float32Array(N);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, X = x + (warp ? warp[0][i] * bend : 0), Y = y + (warp ? warp[1][i] * bend : 0), ci = Math.floor(X / w), cj = Math.floor(Y / h);
    let best = 1e9, bx = 0, by = 0, who = 0;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const gi = ci + a, gj = cj + b, k = wrap(gj, ny) * n + wrap(gi, n), qx = px[k] + Math.floor(gi / n) * W - X, qy = py[k] + Math.floor(gj / ny) * W - Y, q = qx * qx + qy * qy; if (q < best) { best = q; bx = qx; by = qy; who = k; } }
    let e = 1e9;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const gi = ci + a, gj = cj + b, k = wrap(gj, ny) * n + wrap(gi, n); const qx = px[k] + Math.floor(gi / n) * W - X, qy = py[k] + Math.floor(gj / ny) * W - Y, ex = qx - bx, ey = qy - by, l = Math.hypot(ex, ey); if (l > .01) e = Math.min(e, ((qx + bx) * ex + (qy + by) * ey) / (2 * l)); }
    d[i] = Math.sqrt(best); edge[i] = e; id[i] = who; dx[i] = -bx; dy[i] = -by;
  }
  return { d, edge, id, x: dx, y: dy, w, h };
}
// Round pits, as brine eats them: a share of small cells, each with its own size. 1 in the pit.
function pitted(n, seed, share = .2, where = null) { const c = cells(n, seed, { calm: .1 }); return map(c.d, (d, i) => { const k = hash(c.id[i], seed); if (k > share * (where ? where[i] : 1)) return 0; const R = c.w * (.16 + .3 * hash(c.id[i], seed + 1) ** 2); return smooth(R, R * .45, d); }); }
const bendy = (f, seed, o = 4) => [noise(f, seed, o), noise(f, seed + 50, o)];
// Hairline cracks: the borders of large bent cells, broken off where a second noise says so. 1 in the crack.
function cracks(n, seed, { wide = 1.2, bend = 34, some = .1 } = {}) { const c = cells(n, seed, { warp: bendy(9, seed + 3, 5), bend }), k = noise(5, seed + 9, 3); return map(c.edge, (e, i) => smooth(wide, wide * .35, e) * smooth(some - .12, some + .12, k[i])); }
// How much sky a hollow of the relief still sees, 0..1, from three widths of it.
function sky(h, k = 1, radii = [2, 6, 18]) { const o = new Float32Array(N).fill(1); for (const r of radii) { const b = blur(h, r); for (let i = 0; i < N; i++) { const t = (b[i] - h[i]) / r; if (t > 0) o[i] /= 1 + t * k * 1.6; } } return o; }
// Strews things over a relief, the highest wins. A thing: { x, y (texels), turn, w, l (half its size), sink, c: colour or
// c(u, v, z), rough, z(u, v) -> its height over its foot, or NaN beside it } with u v -1..1 in its own box.
function strew(h, list) {
  const top = Float32Array.from(h), c = new Float32Array(N * 3), on = new Float32Array(N), r = new Float32Array(N);
  for (const t of list) {
    const s = Math.sin(t.turn || 0), k = Math.cos(t.turn || 0), R = Math.ceil(Math.hypot(t.w, t.l)) + 1, foot = h[wrap(Math.round(t.y)) * W + wrap(Math.round(t.x))] - (t.sink || 0);
    for (let y = Math.floor(t.y - R); y <= t.y + R; y++) for (let x = Math.floor(t.x - R); x <= t.x + R; x++) {
      const p = x - t.x, q = y - t.y, u = (p * k + q * s) / t.w, v = (q * k - p * s) / t.l; if (u < -1 || u > 1 || v < -1 || v > 1) continue;
      const z = t.z(u, v); if (!(z === z)) continue; const i = wrap(y) * W + wrap(x), H = foot + z; if (H <= top[i]) continue;
      top[i] = H; const col = typeof t.c === 'function' ? t.c(u, v, z) : t.c; c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; on[i] = 1; r[i] = t.rough ?? .8;
    }
  }
  return { h: top, c, on, r };
}

/* ---------------------------------------------------------------- a surface in hand: { c: linear rgb, n: normal x y, r: roughness } */
const blank = () => ({ c: new Float32Array(N * 3), n: new Float32Array(N * 2), r: new Float32Array(N).fill(.85) });
const plainOf = (col, rough = .85) => { const a = blank(); for (let i = 0; i < N; i++) { a.c.set(col, i * 3); a.r[i] = rough; } return a; };
const luma = a => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2]); return o; };
function move(a, dx, dy, half = false) {
  const o = blank(), s = half ? -1 : 1;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, k = wrap(half ? dy - y : y + dy) * W + wrap(half ? dx - x : x + dx); for (let q = 0; q < 3; q++) o.c[i * 3 + q] = a.c[k * 3 + q]; o.n[i * 2] = s * a.n[k * 2]; o.n[i * 2 + 1] = s * a.n[k * 2 + 1]; o.r[i] = a.r[k]; }
  return o;
}
function flatten(a, r = 60, k = .9, relief = .6) {
  for (let q = 0; q < 3; q++) { const p = new Float32Array(N); for (let i = 0; i < N; i++) p[i] = a.c[i * 3 + q]; const b = blur(p, r), m = mean(b); for (let i = 0; i < N; i++) a.c[i * 3 + q] *= (m / Math.max(1e-4, b[i])) ** k; }
  if (relief) for (let q = 0; q < 2; q++) { const p = new Float32Array(N); for (let i = 0; i < N; i++) p[i] = a.n[i * 2 + q]; const b = blur(p, r / 2); for (let i = 0; i < N; i++) a.n[i * 2 + q] -= b[i] * relief; }
  return a;
}
const even = (a, r = 45, k = .8) => { const l = luma(a), b = blur(l, r), m = mean(b); for (let i = 0; i < N; i++) { const g = (m / Math.max(1e-4, b[i])) ** k; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= g; } return a; };
function over(a, b, m) { const o = blank(); for (let i = 0; i < N; i++) { const k = m[i]; for (let q = 0; q < 3; q++) o.c[i * 3 + q] = lerp(a.c[i * 3 + q], b.c[i * 3 + q], k); for (let q = 0; q < 2; q++) o.n[i * 2 + q] = lerp(a.n[i * 2 + q], b.n[i * 2 + q], k); o.r[i] = lerp(a.r[i], b.r[i], k); } return o; }
// Breaks the repeat inside a tile: patches of the same surface from elsewhere, joined along its dark places.
function mingle(a, { f = 3, seed = 5, dx = 397, dy = 611, soft = .1, half = true } = {}) { const b = move(a, dx, dy, half), n = noise(f, seed, 4), la = luma(a), lb = luma(b), m = mean(la); return over(a, b, map(n, (v, i) => smooth(-soft, soft, v + clamp((lb[i] - la[i]) / m, -1, 1) * .16))); }
// Lays b's grain on a: its light and dark, and its relief.
function grain(a, b, shade = .5, bump = .5) { const l = luma(b), m = mean(l); for (let i = 0; i < N; i++) { const k = (Math.max(.02, l[i] / m)) ** shade; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= k; a.n[i * 2] += b.n[i * 2] * bump; a.n[i * 2 + 1] += b.n[i * 2 + 1] * bump; } return a; }
// Multiplies colour by lerp(1, col, mask), and may change roughness: stains, damp, grime.
function stain(a, m, col, rough = 0) { for (let i = 0; i < N; i++) { const k = m[i]; if (!k) continue; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= lerp(1, col[q], k); a.r[i] = clamp(a.r[i] + rough * k); } return a; }
// Lays a colour on where the mask is: salt, dust, leaf. Its light follows `with` a little, so that it is not paint.
function coat(a, m, col, rough, own = .25) { const l = own ? luma(a) : null, w = own ? mean(l) : 1; for (let i = 0; i < N; i++) { const k = m[i]; if (!k) continue; const g = own ? (l[i] / w) ** own : 1; for (let q = 0; q < 3; q++) a.c[i * 3 + q] = lerp(a.c[i * 3 + q], col[q] * g, k); if (rough !== undefined) a.r[i] = lerp(a.r[i], rough, k); } return a; }
function shade(a, s, k = 1) { for (let i = 0; i < N; i++) { const g = k === 1 ? s[i] : s[i] ** k; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= g; } return a; }
// Relief from a height field (in texels), laid over the normals that are there; keep: how much of those stays.
function relief(a, h, k = 1, keep = 1) {
  for (let y = 0; y < W; y++) { const u = wrap(y - 1) * W, d = wrap(y + 1) * W, l = y * W; for (let x = 0; x < W; x++) {
    const i = l + x, nx = a.n[i * 2] * keep, ny = a.n[i * 2 + 1] * keep, z = Math.sqrt(Math.max(.05, 1 - nx * nx - ny * ny)), sx = nx / z - (h[l + (x + 1) % W] - h[l + (x + W - 1) % W]) * .5 * k, sy = ny / z + (h[d + x] - h[u + x]) * .5 * k, q = 1 / Math.sqrt(1 + sx * sx + sy * sy);
    a.n[i * 2] = sx * q; a.n[i * 2 + 1] = sy * q;
  } }
  return a;
}
function tone(a, col, keep = .3) { const t = unit(col); for (let i = 0; i < N; i++) { const l = Math.max(1e-5, lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2])); for (let q = 0; q < 3; q++) a.c[i * 3 + q] = l * lerp(t[q], a.c[i * 3 + q] / l, keep); } return a; }
const level = (a, want) => { const top = WHITE; for (let turn = 0; turn < 4; turn++) { const k = want / mean(luma(a)); for (let i = 0; i < N * 3; i++) a.c[i] = Math.min(top, a.c[i] * k); } return a; };
// Lifts what is darker than k of the mean: scans bring holes that are not ours.
const lift = (a, k) => { const l = luma(a), m = mean(l) * k; for (let i = 0; i < N; i++) if (l[i] < m) { const g = (m * .75 + l[i] * .25) / Math.max(1e-4, l[i]); for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= g; } return a; };
const times = (a, b) => map(a, (v, i) => v * b[i]);
// A liquid's edge: a thin line where the noise crosses `at`, as brine leaves when it dries.
const tide = (n, at, w = .03) => map(n, v => Math.exp(-(((v - at) / w) ** 2)));

/* ---------------------------------------------------------------- the grade */
// The palette by brightness: dust in the dark, bone in the middle, ivory in the light (each of luminance 1). All of it stands
// near white: the parts' tints bring the ivory, the sun the rest, and three warmths on each other would make sandstone.
const DUST = unit([1.075, 1, .88]), BONE = unit([1.03, 1, .94]), IVORY = unit([1.015, 1, .965]);
// lum: mean albedo wanted; keep: how much of its own colour stays; contrast: 1 = as it came; rough: [mean, spread];
// bump: strength of the relief; steep: no slope is let past this; floor: how far the darkest places are lifted.
function grade(a, { lum: want, keep = .4, hue = [1, 1, 1], contrast = 1, rough = [.85, 1], bump = 1, floor = .3, steep = 0, dark = DUST, mid = BONE, light = IVORY }) {
  const l = luma(a); let g = 0; for (const v of l) g += Math.log(Math.max(1e-4, v)); g = Math.exp(g / N); const h = unit(hue), rm = mean(a.r);
  const L = map(l, v => { const t = Math.log(Math.max(1e-4, v) / g) * contrast; return Math.exp(t < 0 ? t / (1 - t * floor) : t); }), knee = WHITE * .7;
  const top = v => v < knee ? v : knee + (WHITE - knee) * (1 - Math.exp(-(v - knee) / (WHITE - knee)));
  let gain = want / mean(L); for (let turn = 0; turn < 8; turn++) { let s = 0; for (let i = 0; i < N; i++) s += top(L[i] * gain); gain *= want / (s / N); }
  for (let i = 0; i < N; i++) {
    const v = top(L[i] * gain), t = v / want, lo = smooth(1, .3, t), hi = smooth(1, 1.7, t), own = Math.max(1e-4, l[i]), o = [0, 0, 0]; let s = 0;
    for (let q = 0; q < 3; q++) { o[q] = Math.max(0, lerp(lerp(lerp(mid[q], dark[q], lo), light[q], hi) * h[q], a.c[i * 3 + q] / own, keep)); s += [.2126, .7152, .0722][q] * o[q]; }
    for (let q = 0; q < 3; q++) a.c[i * 3 + q] = Math.min(WHITE * 1.08, o[q] / s * v);
    a.n[i * 2] *= bump; a.n[i * 2 + 1] *= bump; let len = Math.hypot(a.n[i * 2], a.n[i * 2 + 1]);
    if (steep && len > steep * .5) { const k = steep * (1 - .5 * Math.exp(1 - 2 * len / steep)) / len; a.n[i * 2] *= k; a.n[i * 2 + 1] *= k; len *= k; }
    if (len > .92) { a.n[i * 2] *= .92 / len; a.n[i * 2 + 1] *= .92 / len; }
    a.r[i] = clamp(rough[0] + (a.r[i] - rm) * rough[1], .04, 1);
  }
  return a;
}
function soften(a, stride, k) {
  const o = new Float32Array(a.length), g = (x, y, q) => a[(wrap(y) * W + wrap(x)) * stride + q];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let q = 0; q < stride; q++) { const v = g(x, y, q), b = (v * 4 + (g(x - 1, y, q) + g(x + 1, y, q) + g(x, y - 1, q) + g(x, y + 1, q)) * 2 + g(x - 1, y - 1, q) + g(x + 1, y - 1, q) + g(x - 1, y + 1, q) + g(x + 1, y + 1, q)) / 16; o[(y * W + x) * stride + q] = lerp(v, b, k); }
  return o;
}
async function write(name, a, { q = [76, 74], relief = .3, colour = 0 } = {}) {
  if (relief) a.n = soften(a.n, 2, relief); a.r = soften(a.r, 1, .6); if (colour) a.c = soften(a.c, 3, colour);
  const c = Buffer.alloc(N * 3), n = Buffer.alloc(N * 3), dir = path.join(OUT, name), sizes = []; fs.mkdirSync(dir, { recursive: true });
  let s = 0, high = 0, rough = 0; const avg = [0, 0, 0];
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) { const v = a.c[i * 3 + k]; avg[k] += v / N; c[i * 3 + k] = clamp(Math.round(srgb(v)), 0, 255); } const v = lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2]); s += v; rough += a.r[i] / N; if (v > .6) high++; n[i * 3] = Math.round((a.n[i * 2] + 1) * 127.5); n[i * 3 + 1] = Math.round((a.n[i * 2 + 1] + 1) * 127.5); n[i * 3 + 2] = Math.round(a.r[i] * 255); }
  for (const size of [1024, 512]) for (const [f, b, k] of [['c', c, q[0]], ['n', n, q[1]]]) {
    const d = size === W ? b : Buffer.from(await fit(await sharp(b, { raw: { width: W, height: W, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer(), size, size)), file = path.join(dir, `${f}-${size}.webp`), tmp = file + '.' + process.pid;
    await sharp(d, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: size === W ? k : k + 4, smartSubsample: true, effort: 5 }).toFile(tmp); fs.renameSync(tmp, file); sizes.push(fs.statSync(file).size);   // (renamed into place: others are looking at these files)
  }
  console.log(name.padEnd(10), 'albedo', (s / N).toFixed(3), 'rgb', avg.map(v => v.toFixed(3)).join(' '), 'rough', rough.toFixed(2), '| over .6:', (high / N * 100).toFixed(1) + '%', '| KB', sizes.map(v => (v / 1024).toFixed(0)).join(' '));
  return sizes;
}

/* ---------------------------------------------------------------- the eight for shapes */
// Ivory marble, not yet at its final light: cloudy, veined in grey and dull gold, its polish long gone.
async function ivory(seed = 1) {
  const warm = even(flatten(await lay('acg:Marble014'), 90, .8, 0), 60, .5), cold = even(flatten(await lay('acg:Marble012', { turn: 1 }), 90, .8, 0), 60, .5), skin = flatten(await lay('marble_rock_02', { ao: .5 }), 26, .95, .85), a = even(over(tone(warm, [1.03, 1, .94], .3), level(tone(cold, [1.0, 1, .985], .3), mean(luma(warm))), mask(noise(3, seed + 2, 5), -.2, .25)), 46, .75);
  // veins of our own: thin, sharp on one side, fading into the stone on the other, few of them, all of one drift
  const bend = noise(5, seed + 11, 6), slow = noise(2, seed + 13, 3), body = noise(4, seed + 17, 4), vein = new Float32Array(N), gold = new Float32Array(N);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = (x * 2 - y) / W + bend[i] * .34 + slow[i] * .2, q = wrap(t, 1), s = wrap((x + y * 2) / W + bend[(i + 40961) % N] * .42 + .37, 1);
    const v = Math.exp(-Math.abs(q - .5) * (q > .5 ? 340 : 48)), w = Math.exp(-Math.abs(s - .5) * (s > .5 ? 420 : 90));
    vein[i] = Math.max(v * smooth(-.35, .3, body[i]), w * .8 * smooth(.2, -.4, body[i])); gold[i] = w * smooth(-.1, .4, body[i]);
  }
  stain(stain(a, vein, [.42, .42, .42]), gold, [.84, .66, .42]);
  return { a: grain(a, skin, .3, .34), vein, skin };
}
// What the sea did to stone: h is its relief; hollows hold grime, some of it washed out again; pits, and a bloom of salt.
function drowned(a, h, seed, { pits = 1, grime = 1, bloom = 1, streaks = 1 } = {}) {
  const low = pitted(110, seed + 21, .34 * pits, mask(noise(5, seed + 23, 5), -.1, .6)), n120 = noise(120, seed + 35, 2), H = map(h, (v, i) => v - low[i] * 1.5);
  relief(a, H); const s = sky(H, .9), wash = mask(noise(7, seed + 27, 5), -.6, .5), run = mask(noise([44, 3], seed + 29, 4), .05, .7), tall = mask(noise([5, 3], seed + 31, 4), -.1, .6);
  shade(a, s, .75);
  stain(a, map(s, (v, i) => smooth(.86, .5, v) * (.35 + .65 * wash[i]) * grime), [.50, .42, .33], .04);
  stain(a, map(run, (v, i) => v * tall[i] * .8 * streaks), [.74, .68, .60]);
  coat(a, map(mask(noise(8, seed + 33, 6), .3, .62), (v, i) => v * .55 * bloom * (.5 + .5 * smooth(.2, .8, n120[i] * .5 + .5))), [.62, .61, .58], .93, .3);
  return H;
}

/* ---------------------------------------------------------------- the city's writing: sun signs (all invented) */
// Each sign is cut into the stone as the old masters did it: an outline sunk steeply, the body left standing in it as a
// cushion, so that low light finds an edge everywhere. Signs are functions of (x, y), y up, in a cell one high, giving the
// height in metres (0 the wall's face, below 0 cut). Rays come in odd numbers: an even star is a cross.
const DEEP = .03;
const groove = (d, half, deep) => d < half ? -deep * (1 - (Math.max(0, d) / half) ** 1.7) : 0;                        // (d: metres from its middle line)
const hollow = (d, r, deep) => d < r ? -deep * Math.sqrt(1 - (d / r) ** 2) ** .8 : 0;
const cushion = (sd, deep, fat, rise = .92) => { if (sd >= 0) return 0; const t = -sd; return -deep * smooth(0, .007, t) * (1 - rise * Math.sqrt(1 - (1 - clamp((t - .008) / fat)) ** 2)); };   // (sd: metres to its outline, below 0 inside)
const seg = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return [Math.hypot(x - ax - dx * t, y - ay - dy * t), t]; };
const deepest = (...a) => Math.min(...a);
// A ray: a petal cut from r0 to r1 along the angle, thin at the disc, full at two thirds, pointed. S: metres a cell.
const ray = (x, y, S, ang, r0, r1, w, deep) => { const c = Math.cos(ang), s = Math.sin(ang), u = x * c + y * s, v = Math.abs(y * c - x * s), t = (u - r0) / (r1 - r0); if (t <= 0 || t >= 1) return 0; const half = w * Math.sin(Math.PI * t ** 1.35) ** .8 + .003; return v < half ? -deep * Math.min(1, half / w + .25) * (1 - (v / half) ** 1.5) : 0; };
const wave = (x, y, S, y0, half, amp, k, w, deep, ph = 0) => { const q = Math.abs(x) / half; if (q > 1) return 0; const m = y0 + amp * Math.sin(x * k + ph) * (1 - q * q * .4); return groove(Math.abs(y - m) / Math.sqrt(1 + (amp * k * Math.cos(x * k + ph)) ** 2) * S, w * S * Math.sqrt(1 - q * q), deep); };
const arc = (r, R, w, S, deep) => groove(Math.abs(r - R) * S, w * S, deep);
const fanOf = (x, Y, S, n, r0, r1, r2, w) => { const lo = .13, step = (Math.PI - lo * 2) / (n - 1), a = clamp(Math.atan2(Y, x), 0, Math.PI), i = clamp(Math.round((a - lo) / step), 0, n - 1); return Y > -.03 ? ray(x, Y, S, lo + i * step, r0, i % 2 ? r1 : r2, w, DEEP * .9) : 0; };
const SIGNS = {
  // the sun entire, rays long and short
  sun: { w: 1.02, z(x, y, S, k) { const n = k.n, r = Math.hypot(x, y), a = Math.atan2(y, x) - Math.PI / 2, st = Math.PI * 2 / n, i = Math.round(a / st), h = deepest(cushion((r - .215) * S, DEEP, .16 * S), arc(r, .135, .012, S, DEEP * .3) + cushion((r - .215) * S, DEEP, .16 * S)); return deepest(h, ray(x, y, S, i * st + Math.PI / 2, .245, .5, .55 * st * .36, DEEP * .9)); } },
  // rising out of the sea
  rise: { w: 1.02, z(x, y, S, k) { const Y = y + .2, r = Math.hypot(x, Y); return deepest(cushion(Math.max(r - .225, -Y + .014) * S, DEEP, .15 * S), fanOf(x, Y - .01, S, k.n % 4 === 1 ? 9 : 11, .255, .47, .56, .040), wave(x, y, S, -.285, .5, .018, 21, .032, DEEP * .8), wave(x, y, S, -.40, .4, .018, 21, .030, DEEP * .8, 1.2)); } },
  // gone under it: the same sun hung below the waves
  drowned: { w: 1.02, z(x, y, S, k) { const Y = -(y - .16), r = Math.hypot(x, Y); return deepest(cushion(Math.max(r - .225, -Y + .014) * S, DEEP, .15 * S), fanOf(x, Y - .01, S, 9, .255, .46, .55, .042), wave(x, y, S, .25, .5, .018, 21, .032, DEEP * .8, 2), wave(x, y, S, .37, .4, .018, 21, .030, DEEP * .8, .4)); } },
  // eclipsed: a crescent that holds a deep dark moon
  moon: { w: .9, z(x, y, S) { const r = Math.hypot(x, y), q = Math.hypot(x - .085, y - .06), full = cushion((r - .40) * S, DEEP, .07 * S, .95); return q < .27 ? -DEEP * (.35 + .75 * smooth(0, .012, (.27 - q) * S)) : full; } },
  rings: { w: .92, z(x, y, S) { const r = Math.hypot(x, y); return deepest(arc(r, .405, .040, S, DEEP * .9), arc(r, .285, .034, S, DEEP * .8), cushion((r - .19) * S, DEEP, .14 * S)); } },
  waves: { w: .98, z(x, y, S, k) { let h = 0; for (let i = 0; i < k.m; i++) h = deepest(h, wave(x, y, S, (i - (k.m - 1) / 2) * (.72 / k.m), .47 - Math.abs(i - 1) * .06, .040, 15, .052, DEEP * .9, i * .8 + k.p)); return h; } },
  dots: { w: .46, z(x, y, S, k) { let h = 0; for (let i = 0; i < 3; i++) h = deepest(h, hollow(Math.hypot(x - (k.arc ? (i - 1) ** 2 * .14 - .07 : 0), y - (i - 1) * .29) * S, (.112 - (k.arc ? 0 : i * .02)) * S, DEEP)); return h; } },
  // seven lamps round a low disc
  seeds: { w: .9, z(x, y, S) { const st = Math.PI * 2 / 7, a = Math.atan2(y, x) - Math.PI / 2, th = Math.round(a / st) * st + Math.PI / 2; return deepest(hollow(Math.hypot(x - Math.cos(th) * .335, y - Math.sin(th) * .335) * S, .088 * S, DEEP), cushion((Math.hypot(x, y) - .185) * S, DEEP, .13 * S)); } },
  // the hours: half a disc, a bow over it, and over that the hours themselves as beads
  hours: { w: 1.04, z(x, y, S) { const Y = y + .27, r = Math.hypot(x, Y), a = clamp(Math.atan2(Y, x), .12, Math.PI - .12), st = (Math.PI - .24) / 8, th = .12 + Math.round((a - .12) / st) * st; let h = deepest(cushion(Math.max(r - .2, -Y + .014) * S, DEEP, .14 * S), hollow(Math.hypot(x - Math.cos(th) * .47, Y - Math.sin(th) * .47) * S, .058 * S, DEEP * .95)); if (Y > 0) h = deepest(h, arc(r, .315, .038, S, DEEP * .85)); return deepest(h, wave(x, y, S, -.36, .5, 0, 1, .034, DEEP * .85)); } },
  // the sun on its altar: three steps, half a disc, a short fan
  altar: { w: .92, z(x, y, S) { let h = 0; for (let i = 0; i < 3; i++) { const half = .44 - i * .1, yy = -.40 + i * .125; h = deepest(h, cushion(Math.max(Math.abs(x) - half, Math.abs(y - yy) - .046) * S, DEEP * .9, .04 * S, .8)); } const Y = y + .06, r = Math.hypot(x, Y); return deepest(h, cushion(Math.max(r - .17, -Y + .012) * S, DEEP, .12 * S), fanOf(x, Y - .01, S, 7, .2, .39, .47, .044)); } },
  // the wave that stands: one long curl
  curl: { w: 1.08, z(x, y, S) { let h = 0; const X = x - .06, Y = y - .05, a = Math.atan2(Y, X), r = Math.hypot(X, Y); for (let i = 0; i < 3; i++) { const t = a + i * Math.PI * 2, R = .05 + .0535 * t; if (t > .3 && t < 8.05) h = deepest(h, groove(Math.abs(r - R) * S, lerp(.026, .062, t / 8) * S * smooth(8.05, 7.2, t) ** .5, DEEP * lerp(.7, 1, t / 8))); } return deepest(h, hollow(Math.hypot(X, Y) * S, .045 * S, DEEP * .7), wave(x, y, S, -.44, .54, .010, 13, .040, DEEP * .85)); } }
};
// The frieze: rows with raised fillets between; every row its own order and its own start.
function frieze(size) {
  const h = new Float32Array(N), M = W / size, r = rng(77), gap = .036, dip = (i, z) => { if (z < h[i]) h[i] = z; };
  const rows = [[.10, 'beads'], [1.12, ['sun', 'drowned', 'curl', 'rise']], [.21, 'surf'], [.47, 'text'], [.47, 'text'], [.10, 'beads'], [.78, ['hours', 'moon', 'altar', 'waves', 'sun', 'seeds', 'rise']], [.47, 'text']];
  const rest = (size - rows.reduce((s, q) => s + q[0] + gap, 0)) / rows.length;                                        // (what the sum leaves over goes between the rows)
  const put = (key, cx, cy, S, k) => { const g = SIGNS[key], half = Math.ceil(S * .6 * M), wide = Math.ceil(S * (g.w / 2 + .06) * M); for (let y = -half; y <= half; y++) for (let x = -wide; x <= wide; x++) { const X = Math.round(cx * M) + x, Y = Math.round(cy * M) + y, z = g.z(x / M / S, -y / M / S, S, k); if (z < 0) dip(wrap(Y) * W + wrap(X), z); } };
  let top = 0, last = '', before = '';
  for (const [tall, what] of rows) {
    const y0 = top + (gap + rest) / 2, cy = y0 + tall / 2, S = tall * .9, list = [], all = Object.keys(SIGNS); let sum = 0;
    if (what === 'beads') { const n = 52; for (let y = Math.floor((cy - .05) * M); y < (cy + .05) * M; y++) for (let x = 0; x < W; x++) { const X = (x / W * n) % 1 - .5; dip(wrap(y) * W + x, hollow(Math.hypot(X * size / n, y / M - cy), .029, .02)); } }
    else if (what === 'surf') {                                                                                         // (the standing sea, running round the city for ever)
      const n = 15, P = size / n; for (let y = Math.floor((cy - .12) * M); y < (cy + .12) * M; y++) for (let x = 0; x < W; x++) { const X = ((x / W * n) % 1 - .5) * P, Y = -(y / M - cy), i = wrap(y) * W + x; for (const d of [-P, 0, P]) { const u = X - d - .015, v = Y - .012, a = Math.atan2(v, u), q = Math.hypot(u, v); for (let k = 0; k < 2; k++) { const t = a + Math.PI + k * Math.PI * 2, R = .012 + .0082 * t; if (t < 8.6) dip(i, groove(Math.abs(q - R), lerp(.007, .013, t / 8.6), .022)); } } dip(i, groove(Math.abs(Y + .088), .010, .02)); }
    } else {
      if (what === 'text') while (sum < size - S * .3) { let key; do key = all[Math.floor(r() * all.length)]; while (key === last || key === before); before = last; last = key; list.push(key); sum += (SIGNS[key].w + .07) * S; }
      else { list.push(...what); sum = list.reduce((s, key) => s + (SIGNS[key].w + .07) * S, 0); }
      const squeeze = size / sum; let x = r() * size;
      for (const key of list) { const w = (SIGNS[key].w + .07) * S * squeeze; put(key, x + w / 2 + (r() - .5) * .01, cy + (r() - .5) * .01, S * Math.min(1, squeeze), { n: S > .9 ? 21 : S > .6 ? 17 : [11, 13, 15][Math.floor(r() * 3)], m: r() < .4 ? 4 : 3, p: r() * 3, arc: r() < .5 }); x += w; }
    }
    top += tall + gap + rest; for (let y = Math.floor((top - .03) * M); y < (top + .03) * M; y++) { const z = groove(Math.abs(Math.abs(y / M - top) - .011), .0095, .017); if (z < 0) for (let x = 0; x < W; x++) dip(wrap(y) * W + x, z); }   // (a fillet between two cut lines)
  }
  return map(h, v => v * M);
}

// About how many metres one repeat of each ground layer covers (public/helion/ground.js has the exact figures).
export const GROUND = Object.freeze({ g_sand: 4, g_mud: 3.2, g_ash: 4, g_paved: 6, g_track: 4, g_salt: 6, g_wet: 4, g_coral: 3 });
// What lies strewn on a sea floor, each a form for strew(): z is the height over its foot, R its half length in texels.
const bit = (r, R) => { const a = r() * 6.3, b = r() * 6.3, p = .10 + r() * .16, q = .06 + r() * .12, H = R * (.35 + r() * .4), tx = (r() - .5) * .8, ty = (r() - .5) * .8; return { w: R, l: R * (.55 + r() * .45), sink: H * .3, z: (u, v) => { const d = Math.hypot(u, v), t = Math.atan2(v, u), e = 1 - p * (1 + Math.sin(t * 2 + a)) - q * (1 + Math.sin(t * 3 + b)); return d > e ? NaN : H * (1 - (d / e) ** 5) ** .5 * (1 + u * tx + v * ty); } }; };
const fan = (r, R) => { const n = 9 + Math.floor(r() * 4) * 2, H = R * .42, dish = r() < .3 ? -1 : 1; return { w: R * .95, l: R, sink: H * .2, z: (u, v) => { const V = v + 1, d = Math.hypot(u, V) / 1.9, t = Math.atan2(u, V); if (Math.abs(t) > 1.02 || d > 1 - .04 * Math.cos(t * n) - .12 * t * t) return NaN; const dome = Math.sqrt(Math.max(0, 1 - (2 * d - .9) ** 2 * .8)) * Math.cos(t); return (dish > 0 ? H * dome : H * (1.05 - dome)) + R * .055 * Math.cos(t * n) * smooth(.15, .6, d); }, ribs: n }; };
const horn = (r, R) => { const n = 6 + Math.floor(r() * 4), wide = .26 + r() * .12; return { w: R * wide, l: R, sink: 1, z: (u, v) => { const t = (v + 1) / 2, half = 1.02 - t * .94, q = u / half, whorl = Math.abs(Math.sin((t * n + u * .12) * Math.PI)) ** .5; return Math.abs(q) > .86 + .14 * whorl ? NaN : R * wide * half * Math.sqrt(1 - q * q) * (.82 + .18 * whorl); } }; };
const twig = (r, R) => { const wide = .16 + r() * .16, bow = (r() - .5) * .9, taper = r() * .4, a = r() * 9; return { w: R * (wide + Math.abs(bow) * .5 + .05), l: R, sink: R * wide * .3, z: (u, v) => { const W2 = wide + Math.abs(bow) * .5 + .05, x = u * W2 - bow * .5 * (1 - v * v) + bow * .25, half = wide * (1 - taper * (v + 1) / 2) * Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(v) - .86) / .14) ** 2)) * (1 + .1 * Math.sin(v * 7 + a)); const q = x / Math.max(.001, half); return Math.abs(q) > 1 ? NaN : R * half * Math.sqrt(1 - q * q); } }; };
const bone = (r, R) => { const wide = .13 + r() * .05, bow = (r() - .5) * .3; return { w: R * (wide * 2 + .12), l: R, sink: R * wide * .25, z: (u, v) => { const x = u * (wide * 2 + .12) - bow * (.5 - v * v), k = Math.abs(v), knob = smooth(.55, .84, k), half = wide * lerp(1, 1.75, knob) * Math.sqrt(Math.max(0, 1 - (Math.max(0, k - .82) / .18) ** 2)), q = x / Math.max(.001, half); return Math.abs(q) > 1 ? NaN : R * half * Math.sqrt(1 - q * q) * (1 - knob * .25 * Math.exp(-((x / (wide * .5)) ** 2))); } }; };
const chalk = (r, light = .5) => { const k = light * (.72 + r() * .5), w = r(); return [k * lerp(1.02, 1.16, w), k * lerp(.99, 1.0, w), k * lerp(.94, .78, w)]; };
// Lays strewn things into a surface: their colour, their own relief, and the shade they stand in.
function litter(a, h, list, { dark = 1, bump = 1, radii = [2, 5, 12], dusty = null } = {}) {
  const t = strew(h, list); for (let i = 0; i < N; i++) if (t.on[i]) { const k = dusty ? clamp(1 - dusty[i]) : 1; for (let q = 0; q < 3; q++) a.c[i * 3 + q] = lerp(a.c[i * 3 + q], t.c[i * 3 + q], k); a.r[i] = lerp(a.r[i], t.r[i], k); a.n[i * 2] *= .3; a.n[i * 2 + 1] *= .3; }
  relief(a, t.h, bump); shade(a, sky(t.h, dark, radii), 1); return t;
}
const spread = (r, n, make, where) => { const o = []; for (let k = 0; k < n; k++) { const x = r() * W, y = r() * W; if (where && where[Math.floor(y) * W + Math.floor(x)] < r()) continue; o.push({ x, y, turn: r() * 6.3, ...make(r) }); } return o; };

export const LAYERS = {
  async marble() {
    const { a } = await ivory(1), crack = cracks(4, 5, { wide: 1.2, bend: 46, some: .30 }), swell = noise(7, 41, 5), h = map(crack, (v, i) => swell[i] * 2.4 - v * 2.4);
    drowned(a, h, 40, { grime: .8, pits: .45, streaks: .7 }); stain(a, crack, [.48, .42, .36]);
    return grade(even(a, 60, .6), { lum: .47, keep: .5, contrast: 1.35, rough: [.66, 1], floor: .5, bump: 1 });
  },
  async plaster() {
    const lime = grain(even(flatten(await lay('acg:PaintedPlaster017', { ao: 1 }), 60, .9, .3), 40, .6), flatten(await lay('white_rough_plaster', { ao: .6 }), 40, .95, .6), .35, .45), stones = level(tone(even(flatten(await lay('plaster_stone_wall_02', { bump: 1.2, ao: 1 }), 50, .8, .3), 50, .6), [1.1, 1, .82], .35), .35);
    // three coats: the whitewash scales off the lime, the lime falls off the rubble
    const n26 = noise(26, 145, 4), big = map(noise(6, 143, 5), (v, i) => v + n26[i] * .24), fall = mask(big, .56, .58), n40 = noise(40, 153, 3), scale = mask(map(noise(7, 151, 5), (v, i) => v + n40[i] * .3), .30, .325), left = map(scale, (v, i) => v * (1 - fall[i]));
    const craze = cracks(6, 155, { wide: 1.2, bend: 40, some: .05 }), swell = noise(5, 157, 4), a = over(lime, stones, fall), h = field((x, y, i) => swell[i] * 5 * (1 - fall[i]) - fall[i] * 9 - left[i] * 1.7 - craze[i] * 2.2 * (1 - fall[i]));
    stain(a, left, [.80, .75, .67], .03); relief(a, h); const s = sky(h, 1.1, [2, 6, 16]); shade(a, s, .9);
    const run = noise([38, 3], 161, 4), tall = mask(noise([5, 2], 163, 4), -.2, .6), damp = noise(3, 165, 6);
    stain(a, map(run, (v, i) => smooth(.05, .75, v) * tall[i] * (1 - fall[i] * .6)), [.68, .61, .52]);
    stain(a, times(tide(damp, .18, .022), mask(noise(5, 167, 3), -.3, .3)), [.72, .65, .56]); stain(a, mask(damp, .16, .9), [.86, .80, .72]); stain(a, craze, [.55, .48, .42]);
    stain(a, map(blur(fall, 14), (v, i) => clamp(v * 1.6) * (1 - fall[i])), [.88, .83, .76]);
    return grade(even(a, 70, .45), { lum: .47, keep: .45, contrast: 1.1, rough: [.9, .7], floor: .5, bump: 1, steep: .75 });
  },
  async glyph() {
    const { a } = await ivory(61), cut = frieze(4), soft = blur(cut, 2), softer = blur(cut, 6), worn = noise(4, 63, 5), n60 = noise(60, 64, 3), arris = map(blur(map(cut, (v, i) => Math.abs(cut[(i + 1) % N] - v) + Math.abs(cut[(i + W) % N] - v)), 3), v => clamp(v * 1.4));
    // the sea rubbed some of it nearly flat; what stood proud is chipped, and the chisel's comb still shows on the face
    const n30 = noise(28, 65, 4), chip = map(n30, (v, i) => smooth(.50, .54, v * .9 + arris[i] * .26 + worn[i] * .14 + n60[i] * .10 - .06)), crack = cracks(3, 67, { wide: 1.4, bend: 60, some: .22 }), swell = noise(6, 69, 5), comb = noise([110, 9], 71, 3);
    const h = map(cut, (v, i) => { const k = smooth(-.15, .55, worn[i]), t = lerp(lerp(v, soft[i], .2 + k * .8), softer[i] * .8, smooth(.38, .85, worn[i])); return t + swell[i] * 1.8 + comb[i] * .45 * (1 - k) - chip[i] * (2.2 + n60[i] * 1.5) - crack[i] * 2.6; });
    const H = drowned(a, h, 70, { grime: .9, bloom: .5, streaks: .6, pits: .6 }), s = sky(H, 1, [3, 8]); stain(a, crack, [.46, .40, .34]);
    // what is left in the cuts: black sea dirt in one place, white salt in the next, here and there a breath of the old gilding
    const deep = map(cut, v => smooth(-1, -5, v)), dirt = mask(noise(5, 73, 5), -.45, .30), leaf = mask(noise(38, 75, 4), .15, .25), rich = mask(noise(3, 77, 3), .16, .36);
    stain(a, map(deep, (v, i) => v * dirt[i] * .9), [.58, .515, .435]); coat(a, map(deep, (v, i) => v * (1 - dirt[i]) * .4), [.60, .585, .55], .95, .2);
    coat(a, map(deep, (v, i) => v * leaf[i] * rich[i] * .75), [.50, .33, .12], .5, .3); shade(a, s, .4);
    return grade(even(a, 70, .4), { lum: .44, keep: .6, contrast: 1.28, rough: [.72, 1], floor: .45, bump: 1 });
  },
  async verdigris() {
    const a = flatten(await lay('acg:Metal058C'), 60, .85, .3), b = flatten(await lay('acg:Metal015'), 60, .9, .3), l = luma(a), lm = mean(l), n = noise(6, 201, 6), run = noise([30, 3], 203, 5), fine = noise(34, 205, 5), dust = noise(110, 206, 3);
    // the green lies in films, thin over the bronze, thick where brine ran down it; hands and weather keep a few places brown
    const film = map(l, (v, i) => smooth(-.42, .30, (v / lm - 1) * .30 + n[i] * .55 + run[i] * .34 + fine[i] * .26 + .10)), crust = map(film, (v, i) => v * smooth(.12, .62, run[i] * .55 + fine[i] * .55 + n[i] * .25 + dust[i] * .25)), bare = map(n, (v, i) => smooth(.42, .85, -v - run[i] * .3 + fine[i] * .3)), chalky = map(crust, (v, i) => v * smooth(.32, .60, fine[i] * .6 + dust[i] * .5 + n[(i + 70007) % N] * .5));
    const o = plainOf([.050, .040, .028], .58); grain(o, b, .5, .6); grain(o, a, .12, .3); coat(o, bare, [.088, .068, .043], .40, .3);
    coat(o, film, [.062, .098, .078], .82, .55); coat(o, crust, [.098, .172, .138], .93, .4); coat(o, chalky, [.205, .265, .215], .97, .3);
    const pits = pitted(120, 207, .22, mask(noise(6, 208, 4), -.1, .5)), dent = noise(7, 209, 5), h = map(film, (v, i) => v * .8 + crust[i] * 1.4 + chalky[i] * .8 + fine[i] * .7 * v + dust[i] * .5 * crust[i] - pits[i] * 1.6 + dent[i] * 3), s = sky(h, 1.1, [2, 5]); relief(o, h); shade(o, s, 1.1);
    stain(o, map(run, (v, i) => smooth(.1, -.5, v) * .6), [.72, .70, .66]);
    return grade(even(o, 80, .4), { lum: .112, keep: .97, contrast: 1.12, rough: [.70, 1], floor: .5, bump: 1 });
  },
  async gold() {
    const foil = flatten(await lay('acg:Foil002', { repeat: 2 }), 50, .9, .3), clay = noise(70, 231, 4), big = noise(7, 233, 6), mid = noise(20, 235, 5), n30 = noise(34, 243, 3), n8 = noise(8, 237, 3), m8 = noise(8, 238, 3), o = blank();
    // leaf comes in squares of a hand's breadth, laid with a lap; each took the light its own way and wore on its own
    const n = 13, w = W / n, lap = new Float32Array(N), one = new Float32Array(N);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, Y = wrap(y + m8[i] * 4), j = Math.floor(Y / w), X = wrap(x + hash(j, 3) * w + n8[i] * 5), k = Math.floor(X / w), u = X - k * w, v = Y - j * w; one[i] = hash(j * 31 + k, 9) - .5; lap[i] = Math.max(Math.exp(-(((u - 6) / 2.2) ** 2)), Math.exp(-(((v - 6) / 2.2) ** 2))) * smooth(-.4, .2, mid[i]); }
    const craze = cells(34, 239, { warp: bendy(20, 241, 3), bend: 9 }), web = map(craze.edge, (e, i) => smooth(1.3, .3, e) * smooth(-.2, .3, big[(i + 517) % N])), worn = map(big, (v, i) => smooth(-.02, .20, v * .75 + mid[i] * .55 + clay[i] * .30 + one[i] * .34 - .08)), chip = map(worn, (v, i) => v * smooth(.52, .56, big[i] * .7 + mid[i] * .6 + n30[i] * .25));
    const leaf = map(worn, (v, i) => (1 - v) * (1 - web[i] * .8)), lf = luma(foil), lm = mean(lf), thin = map(mid, (v, i) => smooth(-.6, .5, v + big[i] * .5));
    for (let i = 0; i < N; i++) { const k = leaf[i], g = (1 + one[i] * .30 + lap[i] * .25) * (lf[i] / lm) ** .4 * (1 - .28 * thin[i]), e = 1 + clay[i] * .4, C = [.130 * e, .041 * e, .023 * e], G = [.600 * g, .355 * g, .104 * g], S = [.36, .315, .245]; for (let q = 0; q < 3; q++) o.c[i * 3 + q] = lerp(lerp(C[q], S[q], chip[i]), G[q], k); o.r[i] = lerp(.86, .36 - lap[i] * .05 + thin[i] * .10, k); o.n[i * 2] = foil.n[i * 2] * .55 * k; o.n[i * 2 + 1] = foil.n[i * 2 + 1] * .55 * k; }
    const slow = noise(6, 245, 4), h = map(leaf, (v, i) => v * 1.2 - web[i] * 1.1 - chip[i] * 2.4 + lap[i] * .5 + clay[i] * .6 * (1 - v) + slow[i] * 2.6); relief(o, h); shade(o, sky(h, 1, [2, 6]), 1);
    stain(o, mask(noise(7, 247, 6), -.1, .8), [.62, .54, .46], .10);
    return grade(even(o, 80, .3), { lum: .205, keep: 1, contrast: 1.05, rough: [mean(o.r), 1], floor: .5, bump: 1 });
  },
  async salt() {
    const dust = flatten(await lay('acg:Ground029', { ao: .6 }), 30, .97, .6), a = lift(tone(dust, [1.02, 1, .955], .15), .7), r = rng(277), where = noise(4, 273, 5), n12 = noise(14, 275, 4), n60 = noise(64, 276, 3), swell = noise(5, 274, 4);
    // salt grows as popcorn does: knob upon knob, in heaps and ridges; between the heaps a thin skin that lifts into blisters,
    // cubes grown in still brine, and sprays of needles where it dried fast
    const heap = map(where, (v, i) => v + n12[i] * .22), skin = cells(19, 263, { warp: bendy(14, 265), bend: 16 }), base = field((x, y, i) => swell[i] * 14 + smooth(-.1, .5, heap[i]) * 16 + n60[i] * 1.4 + Math.sqrt(1 - (1 - clamp(skin.edge[i] / 16)) ** 2) * 4 * smooth(.2, -.2, heap[i]) - smooth(1.6, .3, skin.edge[i]) * 3), first = [], list = [];
    const read = (f, x, y) => f[wrap(Math.round(y)) * W + wrap(Math.round(x))];
    for (let k = 0; k < 26000; k++) { const x = r() * W, y = r() * W, m = read(heap, x, y); if (m < -.12 + (r() - .5) * .34) continue; const s = 1.5 + r() ** 2.6 * lerp(4, 12, smooth(0, .6, m)), flat = .55 + r() * .4, tx = (r() - .5) * .5, ty = (r() - .5) * .5; (k < 9000 ? first : list).push({ x, y, w: s, l: s * (.78 + r() * .22), turn: r() * 6.3, sink: s * (.05 + r() * .4), rough: .82, c: [1, 1, 1], z: (u, v) => { const d = u * u + v * v; return d > 1 ? NaN : s * flat * Math.sqrt(1 - d) * (1 + u * tx + v * ty); } }); }
    for (let k = 0; k < 2600; k++) { const x = r() * W, y = r() * W; if (read(heap, x, y) > .02 + (r() - .5) * .3) continue; const s = 1.8 + r() ** 3 * 8, tx = (r() - .5) * .9, ty = (r() - .5) * .9; list.push({ x, y, w: s, l: s * (.8 + r() * .4), turn: r() * 6.3, sink: s * .35, rough: .30, c: [1, 1, 1], z: (u, v) => s * (.95 + u * tx + v * ty) - smooth(.72, 1, Math.max(Math.abs(u), Math.abs(v))) * s * .35 }); }
    for (let k = 0; k < 170; k++) { const x = r() * W, y = r() * W, n = 7 + Math.floor(r() * 9), R = 7 + r() * 13, t0 = r() * 6.3, open = 2 + r() * 4.3; if (read(heap, x, y) < -.3) continue; for (let q = 0; q < n; q++) { const t = t0 + open * q / n + r() * .3, l = R * (.55 + r() * .45); list.push({ x: x + Math.cos(t) * l * .5, y: y + Math.sin(t) * l * .5, turn: t, w: l * .55, l: 1.5 + r() * .7, sink: -2, rough: .35, c: [1, 1, 1], z: (u, v) => { const half = 1 - .75 * (u + 1) / 2; return Math.abs(v) > half ? NaN : 3.5 + u * 2.2 + 1.6 * Math.sqrt(1 - (v / half) ** 2); } }); } }
    for (let i = 0; i < N; i++) { const b = hash(skin.id[i], 21); if (b < .16 && heap[i] < .1) { const R = skin.w * (.22 + b * 1.1), d = skin.d[i] + n12[i] * 5; base[i] += -smooth(R, R - 3, d) * 9 + smooth(3, 0, Math.abs(d - R - 1)) * 2.4; } }
    const under = strew(base, first), t = strew(blur(under.h, 1), list), n130 = noise(130, 283, 2), nn = noise(30, 285, 4); for (let i = 0; i < N; i++) t.h[i] += (n130[i] * 1.5 + nn[i] * 2.2) * smooth(-.35, .1, heap[i]) * (t.r[i] > 0 && t.r[i] < .5 ? 0 : 1);
    for (let i = 0; i < N; i++) if (t.on[i] || under.on[i]) { a.r[i] = t.r[i] || .82; a.n[i * 2] *= .35; a.n[i * 2 + 1] *= .35; for (let q = 0; q < 3; q++) a.c[i * 3 + q] = lerp(a.c[i * 3 + q], [.5, .5, .49][q], .8); }
    level(a, .5); relief(a, t.h, .8); const s = sky(t.h, 1.15, [2, 6, 18]); shade(a, s, .85); const n4 = noise(5, 279, 5); stain(a, map(s, (v, i) => smooth(.72, .3, v) * smooth(-.6, .4, n4[i])), [.84, .77, .66]); stain(a, map(heap, v => smooth(.1, -.4, v)), [.88, .845, .785]); stain(a, mask(noise(6, 281, 6), .1, .8), [.88, .82, .72]);
    return grade(even(a, 60, .5), { lum: .53, keep: .35, contrast: .95, rough: [.78, 1], floor: .5, steep: .86, dark: unit([1.045, 1, .915]), mid: unit([1.01, 1, .97]), light: unit([1.005, 1, .985]) });
  },
  async coral() {
    const scan = flatten(await lay('coral_fort_wall_01', { ao: .5 }), 30, .97, .8), a = plainOf([.5, .47, .4], .9); grain(a, scan, .3, .3);
    // two kinds grow into each other: stars (cups, their thin walls standing round them) and brains (one endless valley)
    const cup = cells(40, 301, { warp: bendy(16, 303, 3), bend: 8, calm: .3 }), n12 = noise(12, 309, 3), kind = mask(map(noise(4, 307, 4), (v, i) => v + n12[i] * .15), .06, .09);
    let m = noise(52, 311, 1); for (let k = 0; k < 14; k++) { const p = blur(m, 2), q = blur(m, 5); m = map(m, (v, i) => Math.tanh((p[i] - q[i]) * 9)); } m = blur(m, 1); const mm = blur(m, 2);
    const star = field((x, y, i) => { const R = Math.min(cup.w * .47, 13), rad = cup.d[i] / (R * (.72 + hash(cup.id[i], 3) * .4)), t = Math.atan2(cup.y[i], cup.x[i]), n = 11 + 2 * Math.floor(hash(cup.id[i], 7) * 3), wall = Math.exp(-(((rad - .84) / .17) ** 2)), pit = smooth(.8, .5, rad); return 3.6 * wall - 7 * pit + pit * 2.6 * Math.max(0, Math.cos(t * n)) * smooth(.12, .35, rad) + 3 * Math.exp(-((rad / .16) ** 2)); });
    // (little ribs run down into the valleys: across the slope, wherever that points)
    const brain = field((x, y, i) => { const gx = mm[y * W + wrap(x + 2)] - mm[y * W + wrap(x - 2)], gy = mm[wrap(y + 2) * W + x] - mm[wrap(y - 2) * W + x], g = Math.hypot(gx, gy), t = Math.round(Math.atan2(gy, gx) / (Math.PI / 8)) * Math.PI / 8; return 5 * smooth(-.8, .8, m[i]) + .55 * Math.cos((x * -Math.sin(t) + y * Math.cos(t)) * 1.35) * smooth(.03, .15, g); });
    const swell = noise(5, 313, 4), fine = noise(80, 315, 2), torn = noise(24, 319, 4), n10 = noise(10, 317, 6), broke = map(n10, v => smooth(.52, .55, v)), h = map(star, (v, i) => lerp(lerp(v, brain[i] - 2, kind[i]) + fine[i] * .5, torn[i] * 5 - 7, broke[i]) + swell[i] * 11);
    relief(a, h, .9); const s = sky(h, 1.2, [2, 5, 14]); shade(a, s, 1); stain(a, map(s, v => smooth(.6, .25, v)), [.74, .655, .55]); stain(a, mask(noise(5, 321, 5), 0, .8), [.88, .82, .73]); stain(a, times(broke, mask(noise(9, 323, 4), -.5, .5)), [.90, .85, .78]);
    return grade(even(a, 60, .4), { lum: .43, keep: .35, contrast: 1, rough: [.92, 1], floor: .4, steep: .85 });
  },
  async hull() {
    const wood = flatten(await lay('acg:Planks023B', { ao: 1, bump: 1.3 }), 60, .85, .2), a = grade(wood, { lum: .036, keep: .12, contrast: 1, rough: [.52, 1.2], floor: .5, dark: unit([1, 1, .97]), mid: unit([1.06, 1, .91]), light: unit([1.10, 1, .86]) }), swell = noise(6, 343, 4), tar = noise(9, 341, 6), n4 = noise(4, 349, 3), n9 = noise(9, 345, 5);
    // pitch, blistered and run; where it has gone the oak is silver grey along its grain; salt stands in the seams
    const grainy = luma(a), gm = mean(grainy), bald = map(tar, (v, i) => smooth(.24, .42, v + (grainy[i] / gm - 1) * .42)); stain(a, bald, [1.95, 1.92, 1.86], .25); const blister = pitted(70, 342, .35, mask(noise(7, 344, 5), 0, .5)), pitch = map(blister, (v, i) => v * 1.6 * (1 - bald[i]) - bald[i] * .8);
    const l0 = blur(luma(a), 1), l1 = blur(luma(a), 9), seam = map(l0, (v, i) => smooth(.72, .4, v / l1[i])), near = blur(seam, 4), wash = noise([34, 4], 347, 5);
    coat(a, map(near, (v, i) => clamp(v * 2.2) * smooth(.0, .5, n9[i]) * .65), [.36, .355, .33], .95, .5); coat(a, map(wash, (v, i) => smooth(.25, .8, v) * smooth(-.1, .5, n4[i]) * .45), [.26, .255, .235], .95, .6);
    // barnacles: they settle beside each other, so in crowds; each a little volcano of plates, some shut, some empty
    const r = rng(351), n18 = noise(18, 355, 3), crowd = map(noise(9, 359, 5), (v, i) => v * .8 + n18[i] * .5), list = [], add = (x, y, R) => { const n = 6, ph = r() * 6, H = R * (.55 + r() * .5), tilt = (r() - .5) * .6, lop = r() * .25, g = .26 + r() * .26, warm = r() * .06, mouth = .24 + r() * .18, shut = r() < .55, dark = shut ? g * .55 : .045, chipped = r() < .25 ? r() * 6 : 99;
      list.push({ x, y, w: R, l: R * (.80 + r() * .2), turn: r() * 6.3, sink: .6, rough: .88, z: (u, v) => { const d = Math.hypot(u, v), t = Math.atan2(v, u) + ph, edge = 1 - .09 * Math.abs(Math.cos(t * n / 2)) - lop * .3 * (1 + Math.sin(t)) * .5, lip = mouth * (1 + .15 * Math.cos(t * n)); if (d > edge) return NaN; if (d < lip) return shut ? H * (.72 + .12 * Math.abs(u * 6)) : H * (.2 + .3 * (d / lip) ** 2); return H * (1 - ((d - lip) / (edge - lip)) ** 1.2 * .95) * (1 + u * tilt) * (Math.abs(t - chipped) < .5 ? .6 : 1) - .7 * smooth(.88, 1, Math.cos(t * n)) + .4 * Math.cos(t * n * 3) * smooth(lip, .6, d); }, c: (u, v) => { const d = Math.hypot(u, v), t = Math.atan2(v, u) + ph, k = d < mouth ? dark : g * (.70 + .30 * smooth(1, .75, Math.cos(t * n))) * lerp(1.15, .62, d); return [k * 1.04, k, k * (.92 - warm)]; } }); };
    for (let k = 0; k < 12000; k++) { const x = r() * W, y = r() * W, c = crowd[Math.floor(y) * W + Math.floor(x)]; if (c < .34 + (r() - .5) * .24) continue; add(x, y, lerp(2.5, 11, r() ** 2.4) * lerp(.8, 1.5, smooth(.35, .8, c))); } for (let k = 0; k < 110; k++) add(r() * W, r() * W, 3 + r() * 6);
    list.sort((p, q) => p.w - q.w); const t = strew(map(swell, (v, i) => v * 2 + pitch[i]), list); for (let i = 0; i < N; i++) if (t.on[i]) { a.c.set(t.c.subarray(i * 3, i * 3 + 3), i * 3); a.r[i] = t.r[i]; a.n[i * 2] = a.n[i * 2 + 1] = 0; }
    relief(a, t.h, .9); shade(a, sky(t.h, 1.2, [2, 5, 12]), 1); coat(a, map(blur(t.on, 6), (v, i) => clamp(v * 1.5) * (1 - t.on[i]) * .28), [.17, .165, .145], .95, .4);
    return grade(a, { lum: .060, keep: .97, contrast: 1.12, rough: [mean(a.r), 1], floor: .5, steep: .88 });
  },

  /* the ground, seen from above (GROUND says how large one repeat is) */
  async g_sand() {
    const a = mingle(flatten(await lay('acg:Ground059', { ao: .5 }), 46, .95, .8), { f: 4, seed: 401 }), b = flatten(await lay('acg:Ground061', { ao: .5 }), 40, .95, .8), c = flatten(await lay('sandy_gravel', { repeat: 2 }), 40, .97, .6), n5 = noise(6, 405, 5), o = level(even(tone(over(over(a, b, mask(noise(4, 403, 4), -.1, .1)), c, mask(n5, .02, .3)), [1.05, 1, .88], .25), 26, .95), .29), r = rng(407);
    // the last ripples the water left: a hand apart, blunt, broken up, here and there wiped out
    const bend = noise(5, 411, 4), n14 = noise(16, 412, 4), keep = mask(noise(6, 413, 4), -.45, .35), rip = field((x, y, i) => { const p = y / W * 27 + bend[i] * 1.2 + n14[i] * .15, f = p - Math.floor(p); return (f < .62 ? smooth(0, 1, f / .62) : smooth(0, 1, (1 - f) / .38)) * keep[i]; }), h = map(rip, (v, i) => v * 2.5 + bend[i] * 6 + n14[i] * 1.6), low = map(rip, (v, i) => (1 - v) * keep[i]);
    grain(o, flatten(await lay('rock_2', { repeat: 4 }), 30, 1, 1), .22, .2); stain(o, low, [.90, .885, .86]);
    const where = map(noise(6, 409, 5), (v, i) => smooth(-.4, .7, v) * (.35 + .65 * low[i])), dust = map(noise(44, 414, 3), v => .1 + clamp(v) * .7);
    litter(o, h, [...spread(r, 9000, r => ({ ...bit(r, .9 + r() ** 4 * 4.6), c: chalk(r, r() < .22 ? .16 : .48) }), where), ...spread(r, 90, r => ({ ...fan(r, 4 + r() * 5), c: chalk(r, .47) }), where), ...spread(r, 70, r => ({ ...horn(r, 5 + r() * 6), c: chalk(r, .42) }), where), ...spread(r, 120, r => ({ ...twig(r, 3 + r() * 7), c: chalk(r, .47) }), where)], { dark: .9, dusty: dust });
    const n9 = noise(14, 417, 6), n60 = noise(70, 418, 3); stain(o, mask(noise(7, 415, 6), -.1, .8), [.88, .86, .82]); coat(o, map(n9, (v, i) => smooth(.12, .55, v + n60[i] * .3) * .5), [.45, .435, .40], .95, .5);
    return grade(even(o, 46, .75), { lum: .29, keep: .5, contrast: 1.1, rough: [.93, .6], floor: .5, bump: 1.05, mid: unit([1.05, 1, .90]), light: unit([1.03, 1, .93]) });
  },
  async g_mud() {
    const a = mingle(flatten(await lay('mud_cracked_dry_03', { repeat: 2, ao: 1, bump: 1.1 }), 40, .92, .5), { f: 5, seed: 421 }), b = flatten(await lay('mud_cracked_dry_riverbed_002', { ao: 1, bump: 1.1 }), 40, .92, .5), r = rng(425);
    const mid = a => { const l = Array.from(luma(a)).filter((v, i) => i % 37 === 0).sort((p, q) => p - q); return l[Math.floor(l.length * .6)]; }, ka = .2 / mid(a), kb = .19 / mid(b); for (let i = 0; i < N * 3; i++) { a.c[i] *= ka; b.c[i] *= kb; }   // (as light on their plates, whatever their cracks)
    tone(a, [1.05, 1, .89], .05); tone(b, [1.05, 1, .89], .05); const o = over(a, b, mask(noise(5, 423, 5), .06, .12)), n5 = noise(6, 431, 4), h = map(noise(6, 427, 4), v => v * 5);
    litter(o, h, spread(r, 1500, r => ({ ...bit(r, .9 + r() ** 3 * 4), c: chalk(r, .36) }), mask(noise(7, 429, 5), -.1, .9)), { dark: .7 });
    const l = luma(o), low = blur(l, 2), m = mean(l); coat(o, map(low, (v, i) => smooth(.75, .35, v / m) * smooth(-.2, .4, n5[i]) * .5), [.34, .325, .29], .95, .2);   // (salt has crept up through some of the cracks)
    coat(o, map(noise(12, 433, 6), v => smooth(.15, .7, v) * .35), [.36, .345, .31], .95, .5);
    return grade(even(o, 46, .8), { lum: .205, keep: .35, contrast: .92, rough: [.92, .7], floor: .5, bump: 1.05, dark: unit([1.10, 1, .84]), mid: unit([1.05, 1, .90]), light: unit([1.03, 1, .93]) });
  },
  async g_ash() {
    const a = mingle(flatten(await lay('acg:Ground099', { ao: .4, bump: .6 }), 40, .97, .8), { f: 3, seed: 441 }), g = flatten(await lay('burned_ground_01', { repeat: 4 }), 30, .97, .8), o = tone(a, [1, 1, .97], .1), r = rng(443);
    // the wind's own footprints: shallow scoops with a soft lip, all blown one way, none like the next
    const bend = noise(4, 445, 4), wob = noise(12, 447, 4), some = noise([9, 11], 449, 3), n30 = noise(34, 455, 3), n110 = noise(120, 456, 2), scoop = field((x, y, i) => { const p = y / W * 15 + bend[i] * .85 + wob[i] * .26, f = p - Math.floor(p); return (f < .72 ? smooth(0, 1, f / .72) : smooth(0, 1, (1 - f) / .28)) * smooth(-.3, .5, some[i]); }), h = map(scoop, (v, i) => v * 2.7 + bend[i] * 9 + wob[i] * 2.2 + n30[i] * .4);
    grain(o, g, .4, .35); level(o, .14); relief(o, h, .8); shade(o, sky(h, .5, [4, 12]), 1); coat(o, map(scoop, (v, i) => smooth(.55, 1, v) * .5 * smooth(-.5, .3, n30[i])), [.235, .232, .222], .97, .5);   // (the finest and palest lies along the lips)
    litter(o, h, [...spread(r, 4200, r => ({ ...bit(r, .9 + r() ** 5 * 5), c: r() < .6 ? [.030, .028, .026] : [.27, .265, .25] }), mask(noise(6, 451, 5), -.2, .8)), ...spread(r, 420, r => ({ ...twig(r, 3 + r() ** 2 * 9), c: [.034, .031, .029] }), mask(noise(5, 453, 5), 0, .7))], { dark: .7, bump: .9, dusty: map(n30, v => .25 + clamp(v + .3) * .6) }); coat(o, map(n110, v => smooth(.2, .7, v) * .35), [.24, .236, .225], .97, .4);
    return grade(even(o, 50, .7), { lum: .145, keep: .4, contrast: .95, rough: [.95, .5], floor: .5, dark: unit([1.01, 1, .98]), mid: unit([1.02, 1, .955]), light: unit([1.03, 1, .94]) });
  },
  async g_paved() {
    const stone = (await ivory(461)).a, B = 13, r = rng(463), g = W / B; let own, slabs;
    // flags of every size, dealt one by one onto a board that has no edges. Four corners may never meet: it is bad masonry,
    // and it draws a cross. So a board is only taken when none do.
    const sizes = [[3, 2], [2, 3], [3, 3], [2, 2], [4, 2], [2, 4], [4, 3], [3, 4], [2, 2], [1, 2], [2, 1], [1, 1]], cell = (x, y) => wrap(y, B) * B + wrap(x, B);
    const meet = (x, y) => { const q = [own[cell(x, y)], own[cell(x - 1, y)], own[cell(x, y - 1)], own[cell(x - 1, y - 1)]]; return q.every(v => v >= 0) && new Set(q).size === 4; };
    // Lay the free cells with flags in reading order, taking one back at a dead end; false if it is not done within the budget.
    const relay = budget => {
      let steps = 0;
      const next = () => {
        let c = 0; while (c < B * B && own[c] >= 0) c++; if (c === B * B) return true; if (++steps > budget) return false;
        const x = c % B, y = (c - x) / B, order = sizes.map(([w, l]) => { const px = Math.floor(r() * w), py = Math.floor(r() * l); return { x: wrap(x - px, B), y: wrap(y - py, B), w, l, k: r() + (w * l === 1 ? 3 : w * l === 2 ? 1 : 0) }; }).sort((p, q) => p.k - q.k);
        for (const t of order) { const all = []; for (let j = 0; j < t.l; j++) for (let i = 0; i < t.w; i++) all.push(cell(t.x + i, t.y + j)); if (all.some(c => own[c] >= 0)) continue; const id = ++last; for (const c of all) own[c] = id; slabs.push({ ...t, id }); if (next()) return true; slabs.pop(); for (const c of all) own[c] = -1; if (steps > budget) return false; }
        return false;
      };
      return next();
    };
    let last = 0; own = new Int32Array(B * B).fill(-1); slabs = []; while (!relay(2000)) { own.fill(-1); slabs = []; }
    // then mend it: lift the flags round a bad spot, lay them again, keep that when it is no worse
    const faults = () => { const o = []; for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) if (meet(x, y)) o.push([x, y, 10]); for (const t of slabs) if (t.w * t.l === 1) o.push([t.x, t.y, 1]); return o; }, sum = o => o.reduce((s, f) => s + f[2], 0);
    let bad = faults(); for (let turn = 0; turn < 60000 && bad.length; turn++) {
      const [fx, fy] = bad[Math.floor(r() * bad.length)], R = 1 + Math.floor(r() * 3), hit = new Set(); for (let j = -R; j < R; j++) for (let i = -R; i < R; i++) hit.add(own[cell(fx + i, fy + j)]);
      const o0 = own.slice(), s0 = slabs; slabs = slabs.filter(t => !hit.has(t.id)); for (let c = 0; c < B * B; c++) if (hit.has(own[c])) own[c] = -1;
      if (relay(60)) { const now = faults(); if (sum(now) <= sum(bad)) { bad = now; continue; } } own = o0; slabs = s0;
    }
    if (bad.some(f => f[2] === 10)) throw new Error('four flags meet: another seed is needed'); const order = new Map(slabs.map((t, k) => [t.id, k])); own = own.map(v => order.get(v));
    for (const t of slabs) Object.assign(t, { ox: Math.floor(r() * W), oy: Math.floor(r() * W), half: r() < .5, tone: .80 + r() * .34, warm: (r() - .5) * .07, tx: (r() - .5) * .06, ty: (r() - .5) * .06, up: r() * 5, crack: r() < .45 ? r() * 3.14 : -1, cx: .3 + r() * .4, broken: Math.floor(r() * 8), sunk: r() < .22 ? .5 + r() * .5 : 0 });
    const lines = Array.from({ length: B }, () => (r() - .5) * g * .4), cols = Array.from({ length: B }, () => (r() - .5) * g * .4), n1 = noise(9, 465, 5), n2 = noise(9, 467, 5), n3 = noise(40, 469, 4), slow = noise(3, 466, 3), slew = noise(3, 468, 3), o = blank(), h = new Float32Array(N), joint = new Float32Array(N), sunk = new Float32Array(N);
    const line = (list, k) => k * g + list[wrap(k, B)], sit = (list, v) => { let k = Math.floor(v / g); if (v < line(list, k)) k--; else if (v >= line(list, k + 1)) k++; return k; };
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, X = x + slow[i] * 13 + n1[i] * 3 + n3[i] * 2.2, Y = y + slew[i] * 13 + n2[i] * 3 + n3[(i + 5003) % N] * 2.2, ci = sit(cols, X), cj = sit(lines, Y), t = slabs[own[cell(ci, cj)]], i0 = ci - wrap(ci - t.x, B), j0 = cj - wrap(cj - t.y, B), xa = line(cols, i0), xb = line(cols, i0 + t.w), ya = line(lines, j0), yb = line(lines, j0 + t.l);
      const R = 9, px = Math.abs(X - (xa + xb) / 2) - (xb - xa) / 2 + R, py = Math.abs(Y - (ya + yb) / 2) - (yb - ya) / 2 + R; let e = R - Math.hypot(Math.max(px, 0), Math.max(py, 0)) - Math.min(Math.max(px, py), 0) - 2.6;   // (texels in from the flag's edge)
      const U = (X - xa) / (xb - xa), V = (Y - ya) / (yb - ya); if (t.broken < 4) { const u = t.broken & 1 ? 1 - U : U, v = t.broken & 2 ? 1 - V : V; e = Math.min(e, (u * (xb - xa) + v * (yb - ya)) * .7 - 24 - n1[i] * 30 - n3[i] * 5); }
      if (t.crack >= 0) e = Math.min(e, Math.abs((U - t.cx) * (xb - xa) * Math.cos(t.crack) + (V - .5) * (yb - ya) * Math.sin(t.crack) + n2[i] * 40 + n3[i] * 7) - .8);
      joint[i] = smooth(1.4, -.8, e); sunk[i] = t.sunk; h[i] = (t.up + (U - .5) * (xb - xa) * t.tx + (V - .5) * (yb - ya) * t.ty) * (1 - t.sunk * .6) + 4.5 * Math.sqrt(1 - (1 - clamp(e / 8)) ** 2) - joint[i] * 2 + n1[i] * 2 + n3[i] * .6;
      const k = (t.half ? wrap(t.oy - y) : wrap(y + t.oy)) * W + (t.half ? wrap(t.ox - x) : wrap(x + t.ox)), f = t.half ? -1 : 1; for (let q = 0; q < 3; q++) o.c[i * 3 + q] = stone.c[k * 3 + q] * t.tone * (1 + [1, 0, -1.4][q] * t.warm); o.n[i * 2] = stone.n[k * 2] * f; o.n[i * 2 + 1] = stone.n[k * 2 + 1] * f; o.r[i] = stone.r[k] * .8;
    }
    // worn stone; then what the wind brought: sand and salt in every joint, over the low corners, right across the sunken flags
    level(o, .42); const pits = pitted(150, 475, .22, mask(noise(5, 477, 4), -.1, .6)); for (let i = 0; i < N; i++) h[i] -= pits[i] * 1.3 * (1 - joint[i]); relief(o, h, 1); shade(o, sky(h, 1.15, [2, 6, 16]), 1); stain(o, mask(noise(8, 479, 6), 0, .7), [.80, .765, .70]);
    const sand = await lay('sandy_gravel', { repeat: 4 }), sl = luma(flatten(sand, 30, 1, .7)), sm = mean(sl), n6 = noise(5, 471, 6), n60 = noise(64, 473, 3), near = blur(joint, 8), drift = map(near, (v, i) => Math.max(joint[i], smooth(.07, .46, v + n1[i] * .30 + n3[i] * .12 + sunk[i] * .22) * .92, smooth(.02, .7, n6[i] + n60[i] * .3 + sunk[i] * .35) * .7)), white = mask(noise(5, 474, 5), -.1, .35);
    for (let i = 0; i < N; i++) { const k = drift[i], v = .36 * (sl[i] / sm) ** .8 * (1 - .28 * joint[i]) * lerp(.88, 1.18, white[i]); for (let q = 0; q < 3; q++) o.c[i * 3 + q] = lerp(o.c[i * 3 + q], v * lerp([1.07, 1, .86][q], [1.01, 1, .97][q], white[i]), k); o.r[i] = lerp(o.r[i], .95, k); o.n[i * 2] = lerp(o.n[i * 2], sand.n[i * 2] * .6, k * .7); o.n[i * 2 + 1] = lerp(o.n[i * 2 + 1], sand.n[i * 2 + 1] * .6, k * .7); }
    const rr = rng(481); litter(o, map(h, () => 0), spread(rr, 2600, r => ({ ...bit(r, .8 + r() ** 4 * 3.4), c: chalk(r, r() < .3 ? .2 : .5) }), map(drift, v => v * .8)), { dark: .6, bump: .8 });
    return grade(even(o, 90, .5), { lum: .36, keep: .6, contrast: 1.12, rough: [.72, 1], floor: .5 });
  },
  async g_track() {
    const a = mingle(flatten(await lay('sandy_gravel', { repeat: 2 }), 40, .97, .5), { f: 4, seed: 481 }), b = flatten(await lay('acg:Ground058', { repeat: 2 }), 36, .97, .5), o = level(tone(over(a, level(b, mean(luma(a))), mask(noise(6, 483, 5), -.05, .2)), [1.04, 1, .90], .15), .29), r = rng(485), w1 = noise([3, 4], 487, 4), n26 = noise(26, 489, 4), n8 = noise(8, 491, 4), n47 = noise([4, 7], 493, 4);
    // two ruts, 1.6 m apart, wandering a little: packed smooth and a shade darker, loose stuff thrown up along them
    const off = field((x, y, i) => { const X = x / W * 4 + w1[i] * .12; return Math.min(Math.abs(X - 1.2), Math.abs(X - 2.8)) + n26[i] * .07; }), rut = map(off, d => smooth(.33, .06, d)), lip = map(off, d => Math.exp(-(((d - .38) / .10) ** 2)));
    const h = field((x, y, i) => -rut[i] * 8 + lip[i] * 3 + n8[i] * 4 + rut[i] * .9 * Math.max(0, Math.sin(y / W * Math.PI * 2 * 46 + w1[i] * 9)) * smooth(0, .5, n47[i])); for (let i = 0; i < N; i++) { const k = 1 - .6 * rut[i]; o.n[i * 2] *= k; o.n[i * 2 + 1] *= k; }
    stain(o, rut, [.87, .855, .83], -.12); litter(o, h, spread(r, 6000, r => ({ ...bit(r, .9 + r() ** 4 * 5.4), c: chalk(r, r() < .3 ? .18 : .46) }), map(rut, (v, i) => clamp((1 - v) * .5 + lip[i] * .45))), { dark: .85 }); const n60 = noise(64, 497, 3); coat(o, map(noise(13, 495, 6), (v, i) => smooth(.05, .5, v + n60[i] * .3) * .55 * (1 - rut[i] * .7)), [.46, .45, .42], .95, .5);
    return grade(even(o, 60, .5), { lum: .31, keep: .5, contrast: 1.08, rough: [.88, 1], floor: .5 });
  },
  async g_salt() {
    const crust = flatten(await lay('acg:Ground029', { repeat: 2, ao: .8 }), 36, .97, .6), snow = lift(flatten(await lay('acg:Snow014', { repeat: 2 }), 36, .97, .6), .9), o = tone(over(snow, crust, mask(noise(4, 501, 5), -.3, .5)), [1.02, 1, .95], .15), { edge, id } = cells(5, 503, { calm: .42, relax: 1, warp: bendy(12, 505, 5), bend: 26 }), fine = cells(17, 507, { warp: bendy(18, 509, 4), bend: 12 }), n1 = noise(16, 511, 5), n2 = noise(70, 513, 3), n3 = noise(5, 515, 4);
    level(o, .45); // the pan buckles where its plates meet: a crumbled ridge a hand wide, split along its top, rising and dying away
    const ridge = map(edge, (e, i) => smooth(17, 3, e + n1[i] * 9) * (.55 + .45 * smooth(-.4, .3, n3[i]))), split = map(edge, (e, i) => smooth(2.4, .6, e + n1[i] * 1.5)), hair = map(fine.edge, (e, i) => smooth(1.4, .3, e) * smooth(0, .35, n3[(i + 90001) % N]) * (1 - ridge[i])), h = field((x, y, i) => ridge[i] * (9 + n1[i] * 9 + n2[i] * 5) - split[i] * 5 + hash(id[i], 3) * 1.5 * (1 - ridge[i]) - hair[i] * 1.6 + n2[i] * .8);
    stain(o, map(ridge, v => 1 - v), [.90, .885, .85]); relief(o, h, .95); shade(o, sky(h, 1.1, [2, 6, 16]), 1); stain(o, split, [.72, .66, .56]); stain(o, hair, [.80, .75, .66]); stain(o, mask(noise(7, 517, 6), .05, .7), [.84, .81, .75]); stain(o, map(edge, (e, i) => smooth(60, 18, e) * (1 - ridge[i]) * .8), [.88, .86, .81]);
    return grade(even(o, 100, .5), { lum: .46, keep: .4, contrast: 1, rough: [.84, 1], floor: .45, steep: .85, dark: unit([1.06, 1, .90]), mid: unit([1.02, 1, .95]), light: unit([1.01, 1, .98]) });
  },
  async g_wet() {
    const a = mingle(flatten(await lay('damp_beach_sand', { repeat: 2 }), 36, .97, .5), { f: 4, seed: 521 }), g = flatten(await lay('acg:Ground029', { repeat: 2 }), 30, .97, .6), n1 = noise(7, 523, 6), n2 = noise(26, 525, 4), n3 = noise(80, 526, 3), o = level(tone(a, [1.02, 1, .95], .1), .10); grain(o, g, .55, .6);
    // brine stands in the lows as a dark film; round it salt has bloomed in thin laces, one for each day it shrank
    const low = map(n1, (v, i) => v + n2[i] * .30), film = mask(low, -.04, -.12), damp = mask(low, .30, -.05), h = map(low, (v, i) => Math.max(v, -.10) * 17 + n3[i] * .9 * smooth(-.1, .1, v)), crumbs = mask(map(n1, (v, i) => v * .6 + n2[i] * .5 + n3[i] * .35), .22, .5);
    for (let i = 0; i < N; i++) h[i] += crumbs[i] * (2 + n3[i] * 2); relief(o, h, .9); shade(o, sky(h, 1, [2, 6]), 1);
    for (let i = 0; i < N; i++) { const k = 1 - film[i] * .97; o.n[i * 2] *= k; o.n[i * 2 + 1] *= k; o.r[i] = lerp(lerp(.82, .42, damp[i]), .06, film[i]); } stain(o, film, [.60, .625, .635]); stain(o, damp, [.74, .75, .75]);
    const some = mask(noise(9, 527, 4), -.3, .4), lace = map(low, (v, i) => Math.max(Math.exp(-(((v + .035) / .014) ** 2)), .7 * Math.exp(-(((v - .06) / .017) ** 2)), .5 * Math.exp(-(((v - .18) / .022) ** 2))) * some[i] * (.55 + .45 * smooth(-.3, .3, n3[i]))); coat(o, lace, [.36, .358, .345], .9, .5); coat(o, map(crumbs, (v, i) => v * .62 * (1 - film[i])), [.32, .315, .295], .92, .6);
    return grade(even(o, 70, .4), { lum: .115, keep: .6, contrast: .95, rough: [mean(o.r), 1], floor: .6, dark: unit([.97, 1, 1.0]), mid: unit([1.02, 1, .96]), light: unit([1.02, 1, .965]) });
  },
  async g_coral() {
    const s0 = flatten(await lay('shell_floor_01', { repeat: 1 }), 30, .97, .6), o = level(tone(s0, [1.08, 1, .84], .2), .28), r = rng(541), heap = noise(5, 543, 5), h = map(heap, v => v * 12), many = mask(heap, -.7, .3), list = [];
    list.push(...spread(r, 6500, r => ({ ...bit(r, 1.5 + r() ** 3 * 7), c: chalk(r, r() < .25 ? .26 : .46) }), many)); list.push(...spread(r, 1700, r => ({ ...twig(r, 4 + r() ** 2.2 * 30), c: chalk(r, .47) }), many)); list.push(...spread(r, 260, r => { const b = bit(r, 13 + r() ** 1.5 * 20), k = 9 + r() * 8, p = r() * 6; return { ...b, c: chalk(r, .46), z: (u, v) => { const z = b.z(u, v), U = u * b.w, V = v * b.l, q = 6.2 / k; return z - 2.6 * smooth(.25, .75, (Math.cos(U * q) + Math.cos((U * -.5 + V * .866) * q + p) + Math.cos((U * .5 + V * .866) * q)) / 3 + .25); } }; }, many)); list.push(...spread(r, 420, r => ({ ...fan(r, 6 + r() ** 2 * 13), c: chalk(r, r() < .3 ? .32 : .5) }))); list.push(...spread(r, 260, r => ({ ...horn(r, 8 + r() * 14), c: chalk(r, .42) }))); list.push(...spread(r, 130, r => ({ ...bone(r, 12 + r() * 20), c: chalk(r, .5) }))); list.push(...spread(r, 700, r => ({ ...bit(r, 6 + r() ** 2 * 14), c: chalk(r, .42) }), many));
    for (const t of list) t.sink += r() * 3; const t = litter(o, h, list, { dark: 1.15, radii: [2, 5, 14] }), pore = mask(noise(150, 545, 2), .35, .7); stain(o, times(pore, t.on), [.66, .60, .52]); stain(o, mask(noise(6, 547, 5), .05, .8), [.82, .78, .70]);
    return grade(even(o, 40, .7), { lum: .33, keep: .6, contrast: 1, rough: [.90, 1], floor: .4, steep: .88 });
  }
};
// How a layer is packed, where the usual is not right: webp quality of [colour, normal], and how much texel-wide detail goes.
const PACK = {
  marble: { q: [80, 80], relief: .1 }, glyph: { q: [80, 80], relief: .1 }, plaster: { q: [76, 70], relief: .45 }, salt: { q: [72, 66], relief: .5, colour: .2 }, coral: { q: [72, 66], relief: .5, colour: .2 },
  g_mud: { q: [74, 66], relief: .5 }, g_coral: { q: [72, 66], relief: .5, colour: .2 }, g_salt: { q: [76, 70], relief: .4 }, g_wet: { q: [78, 84], relief: .4 }
};

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LAYERS); let big = 0, small = 0;
  for (const name of names) { if (!LAYERS[name]) { console.error('no such layer:', name); process.exitCode = 1; continue; } const s = await write(name, await LAYERS[name](), PACK[name]); big += s[0] + s[1]; small += s[2] + s[3]; }
  console.log(`${names.length} layers: 1024 ${(big / 1e6).toFixed(2)} MB, 512 ${(small / 1e6).toFixed(2)} MB`);
}
