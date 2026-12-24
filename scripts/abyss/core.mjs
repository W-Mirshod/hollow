// The Hollow: makes the Heart of the Rib Cathedral and the four arteries that run from it to the belfries, with everything
// public/abyss/core.js needs to draw them:
//   public/models/abyss/heart.glb, heart_lo.glb       nodes 'heart', 'artery0' .. 'artery3' (the coarse file is the phones')
//   public/textures/abyss/heart/{c,n,t}-<size>.webp   the Heart's own skin (lo-...: the coarse one's): colour; which way it faces (in the world's own
//                                                     axes); how thin its wall is, how rough, how much candlelight lies on it
//   public/textures/abyss/heart/wall-{c,n}-<size>.webp   the arteries' wall, tileable; n: normal x, y and how thin
//   public/textures/abyss/heart/grain-512.webp           fine grain for the Heart seen close: normal x, y and how light
//
//   node scripts/abyss/core.mjs [heart] [heart_lo] [wall] [--draft] [--unpainted]      all of it takes two minutes
//
// The Heart is a body of smoothly joined round forms (a distance field), laid out after anatomical plates: two ventricles
// twisted about each other, atria with their ear-shaped auricles, the aorta's arch with its three branches, the pulmonary
// trunk, the great veins. Its coronary vessels grow over it like roots, by walking on its surface. It is meshed, thinned,
// laid flat and painted here; the seams along which it will tear open are cut into it already.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { rng, clamp, lerp, smooth, noise, fbm, ridged } from './kit.mjs';
const { sharp, REPO, core, io, functions, ALL_EXTENSIONS, MeshoptEncoder, MeshoptSimplifier } = await import('../plain/tools.mjs');

const require = createRequire(import.meta.url), argv = process.argv.slice(2), DRAFT = argv.includes('--draft'), only = argv.filter(a => !a.startsWith('--')), wants = n => !only.length || only.includes(n);
const TEX = process.env.CORE_TEX || path.join(REPO, 'public/textures/abyss/heart'), OUT = process.env.CORE_OUT || path.join(REPO, 'public/models/abyss');
const P = require(path.join(REPO, 'public/abyss/map.js'));
const t0 = performance.now(), say = (...a) => console.log(((performance.now() - t0) / 1000).toFixed(1).padStart(5) + ' s ', ...a);

/* ================================================================ vectors */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
// A smooth curve through points of any number of values: [[x, y, z, r], ...], n steps between two of them.
function curve(pts, n = 6) {
  const out = [], at = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push(b.map((v, j) => .5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t * t + (3 * v - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  out.push(pts[pts.length - 1].slice()); return out;
}

/* ================================================================ the Heart's form */
// Metres in the world, the Heart hanging over (0, 0), its front (the right ventricle's side) to the south, where one comes from.
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const limb = (a, b, ra, rb) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = 1 / (dx * dx + dy * dy + dz * dz || 1); return (x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; let t = (x * dx + y * dy + z * dz) * l; t = t < 0 ? 0 : t > 1 ? 1 : t; const p = x - dx * t, q = y - dy * t, r = z - dz * t; return Math.sqrt(p * p + q * q + r * r) - ra - (rb - ra) * t; }; };
const egg = (c, r) => (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const k = Math.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2), q = Math.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2); return q > 0 ? k * (k - 1) / q : -Math.min(...r); };
// A tube along points, tested against its box first.
function pipe(pts, n = 5) {
  const c = curve(pts, n), l = c.slice(1).map((p, i) => limb(c[i], p, c[i][3], p[3])), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of c) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - p[3]); hi[k] = Math.max(hi[k], p[k] + p[3]); }
  const f = (x, y, z) => { const a = Math.max(lo[0] - x, 0, x - hi[0]), b = Math.max(lo[1] - y, 0, y - hi[1]), d = Math.max(lo[2] - z, 0, z - hi[2]), far = Math.sqrt(a * a + b * b + d * d); if (far > 5) return far; let m = 1e9; for (const g of l) { const v = g(x, y, z); if (v < m) m = v; } return m; };
  f.path = c; return f;
}
const TWIST = .024;                                  // radians a metre the ventricles are wrung by, below y = 38
const wring = f => (x, y, z) => { if (y > 38) return f(x, y, z); const a = (38 - y) * TWIST, c = Math.cos(a), s = Math.sin(a), px = x - 3, pz = z - .6; return f(3 + px * c - pz * s, y, .6 + px * s + pz * c); };
// (a ventricle: a drop, widest a third of the way down)
const drop = (a, b, ra, rm, rb, at = .3) => { const m = mix3(a, b, at), f = limb(a, m, ra, rm), g = limb(m, b, rm, rb); return (x, y, z) => smin(f(x, y, z), g(x, y, z), 1.5); };
const LV = wring(drop([5.4, 37.5, -3.4], [5.4, 14.8, -.2], 9.4, 10.8, 4.9, .34)), RV0 = drop([-4.6, 36.5, 3], [.8, 18.8, 2.6], 9, 10.2, 4.8, .28), CONUS = limb([-2.6, 38, 6.6], [1.6, 47, 7.4], 6.4, 4.3), RV = wring((x, y, z) => smin(RV0(x, y, z), CONUS(x, y, z), 3.4));
const RA = egg([-12, 43.2, -1.6], [6.8, 8.6, 8]), LA = egg([4.4, 44.6, -8.2], [9.6, 6.6, 6.6]);
// The auricles: ears folded forward round the roots of the great vessels, thin, cupped, their rims notched. pts: [x, y, z,
// half its width]; out: the way its outer side looks.
function ear(pts, out, lobes) {
  const c = curve(pts, 7), n = c.length - 1, segs = c.slice(1).map((q, i) => { const p = c[i], d = norm(sub(q, p)), o = norm(out[0] ? add(out, d, -dot(out, d)) : out), rim = cross(d, o); return { p, d, o, rim, l: len(sub(q, p)), w0: p[3], w1: q[3], t: i / n }; });
  return (x, y, z) => {
    let m = 1e9; for (const s of segs) {
      const a = x - s.p[0], b = y - s.p[1], e = z - s.p[2], raw = a * s.d[0] + b * s.d[1] + e * s.d[2], k = clamp(raw, 0, s.l), t = s.t + k / s.l / n, u = a * s.rim[0] + b * s.rim[1] + e * s.rim[2], over = raw - k;
      const notch = Math.abs(Math.sin(t * Math.PI * lobes + (u > 0 ? .9 : 0))), w = lerp(s.w0, s.w1, k / s.l) * (.76 + .36 * notch ** .55), v = a * s.o[0] + b * s.o[1] + e * s.o[2] + u * u / w * .34, h = w * (.34 + .1 * notch), q = Math.sqrt((u / w) ** 2 + (v / h) ** 2 + (over / w) ** 2);
      const d = q > .3 ? (q - 1) * Math.sqrt(u * u + v * v + over * over + .01) / q : -h * .7; if (d < m) m = d;
    } return m;
  };
}
const EAR_R = ear([[-14.4, 45.6, 4.4, 4.6], [-11.4, 47.4, 8.4, 5], [-7, 47.6, 10.6, 4.3], [-2.9, 45.4, 11.4, 2.5]], [-.25, .3, 1], 5), EAR_L = ear([[14.2, 45, -5, 4.2], [15.4, 45.6, .4, 4.2], [13, 45.4, 5.6, 3.4], [9.4, 44, 8.6, 2]], [1, .35, .5], 4);
const AORTA = pipe([[-1.2, 42, 1.4, 4], [-2.8, 47, 2.6, 4.5], [-4, 52.5, 3, 4], [-3.9, 59, 2.4, 3.8], [-1.6, 64.6, .6, 3.7], [2.6, 66.8, -2.4, 3.5], [6.6, 64.4, -6.8, 3.3], [9.6, 57, -13, 3.1], [10.8, 48, -17.4, 2.9], [11.2, 38, -18.2, 2.75], [11.8, 30.5, -17, 2.65], [12.6, 27.2, -15.9, 2.7], [12.9, 26, -15.5, 3.35], [13.2, 25.1, -15.2, 2.95]]);
const TRUNK = pipe([[1.6, 46.5, 7.6, 4.1], [2.9, 52, 6.2, 4.1], [4.2, 57.4, 2.6, 3.8], [8, 62, -.8, 3], [12.2, 68, -3, 2.5], [14.4, 78, -4, 2], [18.4, 93, -5, 1.5]]);
const PIPES = [AORTA, TRUNK,
  pipe([[4, 57.6, 2, 3.2], [-.5, 60.4, -4.4, 2.8], [-7.6, 62.8, -6.4, 2.5], [-12.4, 71, -7.4, 2], [-14.4, 93, -8.4, 1.4]]), pipe([[-7.6, 62.8, -6.6, 1.9], [-12.6, 65.2, -10.4, 1.4], [-15.6, 78, -12.6, 1], [-16.5, 93, -14, .8]]), pipe([[12.2, 67.6, -3, 1.9], [17.2, 74, -.6, 1.4], [21, 93, .6, 1]]),
  pipe([[-2.6, 65, 1.2, 2.3], [-5, 72, 2.8, 2], [-9.2, 80, 3.6, 1.5], [-11.4, 93, 4.4, 1.1]]), pipe([[-4.8, 71, 2.6, 1.6], [-4.4, 80, 4.6, 1.3], [-4.6, 93, 5.8, 1]]), pipe([[1.2, 67.4, -1.2, 1.9], [1.5, 77, 0, 1.6], [2.8, 93, 1, 1.2]]), pipe([[4.8, 66.4, -4.6, 1.9], [7.6, 74, -5.4, 1.7], [9.6, 83, -6.2, 1.3], [10.2, 93, -7.4, 1]]), pipe([[7.4, 73.4, -5.4, 1.3], [11.6, 79, -8.4, 1], [14.2, 93, -10.4, .8]]),
  pipe([[-11.4, 46, -2, 3.4], [-12.1, 53, -1.6, 3.1], [-11.7, 60.6, -1, 3.1], [-14.8, 69, 0, 2.4], [-19, 79, 1.2, 1.9], [-21, 93, 1.8, 1.4]]), pipe([[-11.8, 59.6, -1, 2.6], [-8.6, 66, 4, 2.3], [-1.6, 70.6, 6, 2.1], [6.2, 74.6, 5, 1.9], [10.6, 82, 3.8, 1.6], [12.2, 93, 3, 1.3]])];
// Below: the lower great vein and the aorta feed the two rear arteries, two great roots out of the ventricles the front ones.
const ROOTS = [pipe([[-12.6, 38.5, -6, 3.8], [-15, 31, -9.2, 2.9], [-15.6, 27.6, -10.3, 2.7], [-15.8, 26.4, -10.6, 3.35], [-15.9, 25.5, -10.8, 2.95]]), null, pipe([[7, 27, 3, 4.5], [10.2, 26, 7.2, 3.4], [12, 24.8, 9.8, 2.8], [13, 23.6, 11.2, 3.4], [13.6, 22.9, 12, 2.95]]), pipe([[-4, 27, 5.6, 4.5], [-8.2, 26, 9.4, 3.4], [-10.4, 24.8, 11.4, 2.8], [-11.6, 23.4, 12.4, 3.4], [-12.2, 22.7, 12.9, 2.95]])];
// Where the lungs' veins entered at the back: tied off with cord, dried ends beyond the knot.
const STUMPS = [[[7, 46, -10], [11.4, 48.4, -14.6]], [[8.6, 42, -10.4], [13.4, 41.6, -15]], [[-1.4, 46, -11], [-5.4, 49, -15.4]], [[-1.6, 42, -11.4], [-6, 41.4, -16.2]]].map(([a, b]) => { const at = t => mix3(a, b, t); return pipe([[...at(0), 2.2], [...at(.45), 1.7], [...at(.72), .75], [...at(.86), 1.25], [...at(1), .55]], 4); });

const ventricles = (x, y, z) => smin(LV(x, y, z), RV(x, y, z), y < 24 ? 1.5 + (24 - y) * .16 : 1.5), atria = (x, y, z) => { let d = smin(RA(x, y, z), LA(x, y, z), 1.4); if (y > 38 && y < 54) d = smin(smin(d, EAR_R(x, y, z), 1.1), EAR_L(x, y, z), 1.1); return d; };
function form(x, y, z) {
  let d = y < 54 ? smin(ventricles(x, y, z), atria(x, y, z), 1.1) : 1e9;
  for (const r of ROOTS) if (r && y < 44) d = smin(d, r(x, y, z), 3.4);
  let v = 1e9; for (const p of PIPES) { const q = p(x, y, z); if (q < 6 || q < v) v = Math.min(v, q) > 5 ? Math.min(v, q) : smin(v, q, 1.1); }
  d = smin(d, v, 1.7); if (z < -8 && y < 52 && y > 36) for (const s of STUMPS) d = smin(d, s(x, y, z), 1);
  // nothing that lived is smooth: slow swellings, and finer ones over them
  if (d < 2 && d > -2) d += noise(x * .23, y * .19, z * .23, 11) * .42 + noise(x * .62, y * .5, z * .62, 12) * .15;
  return d;
}
const BOX = { min: [-24, 8.5, -22.5], max: [24, 92, 18] };

// The form kept as numbers on a grid (first by whole cells of 8, so that the empty air costs nothing), read back smoothly.
function field(f, cell, { min, max } = BOX) {
  const B = 6, N = [0, 1, 2].map(k => Math.ceil((max[k] - min[k]) / cell / B) * B + 1), [nx, ny, nz] = N, D = new Float32Array(nx * ny * nz), r = cell * B * .5 * 1.7321;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const m = f(min[0] + (i + B / 2) * cell, min[1] + (j + B / 2) * cell, min[2] + (k + B / 2) * cell), far = Math.abs(m) > r * 1.5 + 1.2;
    for (let c = k; c < Math.min(k + B, nz); c++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i, o = (c * ny + b) * nx + i; a < Math.min(i + B, nx); a++, o++) D[o] = far ? m : f(min[0] + a * cell, min[1] + b * cell, min[2] + c * cell);
  }
  const at = (x, y, z) => { x = clamp((x - min[0]) / cell, 0, nx - 1.001); y = clamp((y - min[1]) / cell, 0, ny - 1.001); z = clamp((z - min[2]) / cell, 0, nz - 1.001); const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, o = (k * ny + j) * nx + i, q = o + nx * ny; const a = D[o] + (D[o + 1] - D[o]) * u, b = D[o + nx] + (D[o + nx + 1] - D[o + nx]) * u, c = D[q] + (D[q + 1] - D[q]) * u, d = D[q + nx] + (D[q + nx + 1] - D[q + nx]) * u, e = a + (b - a) * v; return e + (c + (d - c) * v - e) * w; };
  const slope = (x, y, z, e = cell) => norm([at(x + e, y, z) - at(x - e, y, z), at(x, y + e, z) - at(x, y - e, z), at(x, y, z + e) - at(x, y, z - e)]);
  return { D, N, cell, min, at, slope };
}
// The surface of such a grid as triangles (surface nets).
function skinOf(g) {
  const { D, N: [nx, ny, nz], cell, min } = g, p = [], idx = [], id = new Int32Array(D.length).fill(-1), E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = (k * ny + j) * nx + i; let s = 0; for (let q = 0; q < 8; q++) { c[q] = D[o + off[q]]; if (c[q] < 0) s |= 1 << q; } if (!s || s === 255) continue;
    let n = 0, x = 0, y = 0, z = 0; for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    id[o] = p.length / 3; p.push(min[0] + (i + x / n) * cell, min[1] + (j + y / n) * cell, min[2] + (k + z / n) * cell);
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = (k * ny + j) * nx + i, a = D[o] < 0; for (let ax = 0; ax < 3; ax++) { if (a === (D[o + step[ax]] < 0)) continue; const u = step[(ax + 1) % 3], v = step[(ax + 2) % 3], q = [id[o], id[o - u], id[o - u - v], id[o - v]]; if (q.includes(-1)) continue; if (!a) q.reverse(); idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); } }
  return { p, i: idx };
}

/* ================================================================ what grows on it */
const DOWN = [0, -1, 0], APEX = [5.4, 10, 0];
// Lines on the surface, found again quickly from any point near them: pieces { a, b, ra, rb, ... } in cubes of `size` metres.
class Lines {
  constructor(size, reach) { this.size = size; this.reach = reach; this.map = new Map(); this.all = []; }
  add(a, b, ra, rb, more = {}) { const s = { a, b, ra, rb, dx: b[0] - a[0], dy: b[1] - a[1], dz: b[2] - a[2], ...more }; s.l2 = 1 / (s.dx * s.dx + s.dy * s.dy + s.dz * s.dz || 1); this.all.push(s); const r = this.reach + Math.max(ra, rb), I = (q, k) => Math.floor(q / this.size) + 64; for (let i = I(Math.min(a[0], b[0]) - r); i <= I(Math.max(a[0], b[0]) + r); i++) for (let j = I(Math.min(a[1], b[1]) - r); j <= I(Math.max(a[1], b[1]) + r); j++) for (let k = I(Math.min(a[2], b[2]) - r); k <= I(Math.max(a[2], b[2]) + r); k++) { const c = (i * 128 + j) * 128 + k; let l = this.map.get(c); if (!l) this.map.set(c, l = []); l.push(s); } return s; }
  path(pts, more) { let run = 0; for (let i = 1; i < pts.length; i++) { this.add(pts[i - 1], pts[i], pts[i - 1][3], pts[i][3], { ...more, run }); run += len(sub(pts[i], pts[i - 1])); } }
  // fn(piece, distance to its middle line, its radius there, share of the way along it) for every piece near a point
  near(x, y, z, fn) { const l = this.map.get(((Math.floor(x / this.size) + 64) * 128 + Math.floor(y / this.size) + 64) * 128 + Math.floor(z / this.size) + 64); if (l) for (const s of l) { const p = x - s.a[0], q = y - s.a[1], r = z - s.a[2]; let t = (p * s.dx + q * s.dy + r * s.dz) * s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = p - s.dx * t, v = q - s.dy * t, w = r - s.dz * t; fn(s, Math.sqrt(u * u + v * v + w * w), s.ra + (s.rb - s.ra) * t, t); } }
}
let G0 = null;                                      // the bare form as a grid
const onto = (p, n = 4) => { for (let k = 0; k < n; k++) { const d = G0.at(p[0], p[1], p[2]), g = G0.slope(p[0], p[1], p[2]); p = add(p, g, -clamp(d, -1, 1)); } return p; };
const along = (d, n) => norm(add(d, n, -dot(d, n)));   // a direction laid flat on the surface
// Follows the crease where two forms meet (g = 0 on the surface), a step at a time.
function crease(g, from, dir, step, n) {
  const out = []; let p = from.slice(), d = dir;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 7; k++) { p = onto(p, 1); const v = g(...p), e = .25, q = [g(p[0] + e, p[1], p[2]) - g(p[0] - e, p[1], p[2]), g(p[0], p[1] + e, p[2]) - g(p[0], p[1] - e, p[2]), g(p[0], p[1], p[2] + e) - g(p[0], p[1], p[2] - e)].map(v => v / (2 * e)), N = G0.slope(...p), t = add(q, N, -dot(q, N)), l = dot(t, t); if (l > .01) p = add(p, t, -clamp(v / l, -.7 / Math.sqrt(l), .7 / Math.sqrt(l)) * .8); }
    if (out.length) { const m = sub(p, out[out.length - 1]); if (len(m) < step * .2) break; d = norm(add(d, norm(m), .8)); } out.push(p); p = add(p, along(d, G0.slope(...p)), step);
  }
  return out;
}
const R = rng(4711);
function grow() {
  const veins = new Lines(.9, .55), fat = new Lines(2.4, 4.4), wax = new Lines(1, 1.3), scars = new Lines(1.5, 1.6), girdle = new Lines(1.5, 2.2), stats = { n: 0 };
  // A vessel walks over the surface toward `aim`, winding, sending out branches that do the same.
  function walk(p, dir, r, long, aim, { kind = 0, depth = 0, pull = .12, fork = 2.6, r1 = r * .35 } = {}) {
    const step = Math.max(.34, Math.min(.8, r * 2.4)), n = Math.ceil(long / step), pts = [], sd = R() * 99; let d = dir, next = fork * R.range(.4, 1), side = R() < .5 ? 1 : -1;
    for (let i = 0; i <= n; i++) {
      p = onto(p, 2); const N = G0.slope(...p), t = i / n, rr = lerp(r, r1, t); pts.push([...add(p, N, rr * .3), rr]); if (p[1] > 90) break;
      const goal = Array.isArray(aim) ? norm(sub(aim, p)) : aim(p, N), w = noise(sd, i * step * .55 / (.4 + r), 1, 31) * .62; d = along(add(add(d, goal, pull), cross(N, d), w), N);
      next -= step; if (next < 0 && depth < 4 && rr > .055 && i < n - 1) { next = fork * R.range(.55, 1.45) * (.6 + rr); side = R() < .74 ? -side : side; const a = R.range(.55, 1.05) * side, q = along(add(d, cross(N, d), Math.tan(a)), N); walk(p, q, rr * R.range(.5, .72), long * (1 - t * .7) * R.range(.28, .5), aim, { kind, depth: depth + 1, pull: pull * .8, fork: fork * .8 }); }
      p = add(p, d, step);
    }
    veins.path(pts, { kind, line: ++stats.n }); return pts;
  }
  const toApex = (p, N) => norm(add(sub(APEX, p), [p[0] - 3, 0, p[2]], .5));
  // the two grooves between the ventricles, and the one all round between them and the atria; fat fills them
  const between = (x, y, z) => LV(x, y, z) - RV(x, y, z), rim = (x, y, z) => ventricles(x, y, z) - atria(x, y, z);
  const toTip = l => { for (let i = 0; i < 60; i++) { const p = l[l.length - 1]; if (len(sub(p, APEX)) < 3) break; l.push(onto(add(p, along(toApex(p), G0.slope(...p)), .8), 3)); } return l; };
  const front = toTip(crease(between, [7, 43, 7], DOWN, .8, 40)), back = toTip(crease(between, [-4, 38, -10], DOWN, .8, 30)), rimR = crease(rim, [-6, 41, 11], [-1, 0, 0], .8, 42), rimL = crease(rim, [12, 40, 7], [1, 0, -.4], .8, 40);
  const lay = (l, w0, w1) => fat.path(l.map((p, i) => [...p, lerp(w0, w1, (i / l.length) ** .7)]), {}); lay(front, 2.3, .7); lay(back, 2, .7); lay(rimR, 2.2, 2); lay(rimL, 2.3, 2);
  for (const [a, b] of [[[1.6, 45, 11.4], [-3, 48, 7]], [[6, 47, 9], [5, 50, 4]], [[-6, 50, 3], [0, 52, 6.6]], [[-14, 51, -1], [-9, 50, -3]], [[-15, 42, 6], [-17, 36, 3]]]) fat.path([[...onto(a), 1.5], [...onto(mix3(a, b, .5)), 2], [...onto(b), 1.1]], {});
  const lineOf = (l, r0, r1, kind, shift = 0) => { const pts = l.map((p, i) => { const N = G0.slope(...p), d = along(sub(l[Math.min(i + 1, l.length - 1)], l[Math.max(i - 1, 0)]), N), r = lerp(r0, r1, i / (l.length - 1)), q = onto(add(p, cross(N, d), shift + noise(i * .32, kind, 5, 41) * .42)); return [...add(q, G0.slope(...q), r * .55 + .22), r]; }); veins.path(pts, { kind, line: ++stats.n, big: true }); return pts; };
  // arteries (kind 0) and the veins beside them (kind 1); from each, branches toward the tip
  const lad = lineOf(front, .84, .3, 0), ladV = lineOf(front, .66, .26, 1, 1.25), pda = lineOf(back, .7, .26, 0), pdaV = lineOf(back, .8, .26, 1, -1.25), rca = lineOf(rimR, .86, .66, 0), cx = lineOf(rimL, .74, .54, 0), sinus = lineOf(rimL.slice(8), .6, 1.15, 1, 1.2);
  const offs = (l, every, first, side, r, long, kind) => { for (let i = first; i < l.length - 4; i += Math.max(2, every + (R() * 3 | 0) - 1)) { const p = l[i].slice(0, 3), N = G0.slope(...p), d = along(sub(l[i + 1], l[i - 1]), N), out = cross(N, d); for (const s of side ? [side] : [-1, 1]) walk(p, along(add(out.map(v => v * s), d, R.range(.5, 1.1)), N), r * R.range(.75, 1.15), long * R.range(.7, 1.25), toApex, { kind }); } };
  offs(lad, 5, 4, 0, .46, 17, 0); offs(ladV, 8, 7, 0, .32, 14, 1); offs(pda, 6, 3, 0, .42, 15, 0); offs(pdaV, 7, 5, 0, .34, 14, 1); offs(rca, 7, 4, 0, .5, 27, 0); offs(cx, 7, 3, 0, .52, 28, 0); offs(sinus, 9, 4, 0, .34, 20, 1);
  // fine red nets on the atria and the walls of the great vessels
  const wander = up => (p, N) => norm([Math.sin(p[1] * .7 + p[0]), up, Math.cos(p[1] * .6 + p[2])]);
  for (let i = 0; i < 150; i++) { const y = i < 60 ? R.range(37, 52) : R.range(48, 88), c = i < 60 ? [R.range(-18, 14), y, R.range(-14, 11)] : (l => l[Math.floor(R() * l.length)])(R.pick(PIPES).path.filter(p => p[1] > 46)).slice(0, 3).map(v => v + R.range(-1, 1)); let p = c; for (let k = 0; k < 14; k++) p = onto(p, 1); if (Math.abs(G0.at(...p)) > .2) continue; const u = R() < .5 ? 1 : -1; walk(p, along([R.range(-1, 1), u, R.range(-1, 1)], G0.slope(...p)), R.range(.09, .17), R.range(5, 11), wander(u), { kind: R() < .6 ? 0 : 1, depth: 1, pull: .2, fork: 1.8 }); }
  // old wounds, drawn together
  for (const [a, b] of [[[-10.6, 36, 8], [-3.6, 28.6, 12]], [[1.8, 33, 13], [3.4, 24.4, 10]], [[14.6, 37, 4], [15.6, 28, -3]], [[1, 32, -13], [7, 24, -11]], [[-13, 34, 3], [-11, 24.6, -2]], [[9, 20, 6], [3, 15.6, 6.4]]]) scars.path(Array.from({ length: 15 }, (_, i) => { const t = i / 14, p = onto(add(mix3(a, b, t), [Math.sin(t * 7 + a[0]) * .7, Math.cos(t * 5 + a[2]) * .5, 0]), 6); return [...p, .16 + .34 * Math.sin(t * Math.PI) ** .7]; }), { bend: a[0] });
  // the great chain it once was hung by: laid slantwise round the ventricles, and the flesh has closed over most of it
  const ring = []; for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2, d = [Math.sin(a), 0, Math.cos(a)]; let p = [2.4 + d[0] * 20, 0, .4 + d[2] * 20]; for (let k = 0; k < 40; k++) { p[1] = 31.4 + (p[0] - 2) * .36 + Math.sin(a * 2 + .7) * 1.1; const q = ventricles(...p); p = [p[0] - d[0] * q * .8, p[1], p[2] - d[2] * q * .8]; } ring.push(p); }
  const loop = []; let run = 0; for (let i = 0; i <= 90; i++) { const p = ring[i % 90]; if (i) run += len(sub(p, ring[i - 1])); loop.push([...p, run]); }
  loop.forEach((p, i) => { if (i) girdle.add(loop[i - 1].slice(0, 3), p.slice(0, 3), 1, 1, { run: loop[i - 1][3], long: p[3] - loop[i - 1][3] }); });
  return { veins, fat, wax, scars, girdle, loop, grooves: { front, back, rimR, rimL }, count: stats.n, toApex };
}
// How deep the great chain lies at a place along it: 0 bare iron in a groove, 1 wholly overgrown.
const over = run => smooth(-.12, .3, noise(run * .16, 3, 7, 77) + noise(run * .5, 9, 7, 78) * .25);
// The windows: where the wall has worn so thin that one sees the light and the cords inside. at, half its height, half its width.
const WINDOWS = [{ at: [-5.8, 30.6, 12.4], r: [4.6, 3.3], turn: .5 }, { at: [16, 31.6, 1.4], r: [4.4, 3], turn: -.35 }, { at: [.6, 33, -13], r: [4.2, 3.4], turn: .3 }, { at: [-18.6, 44, -1.2], r: [3, 2.4], turn: 0 }];
function setWindows() { for (const w of WINDOWS) { w.p = onto(w.at, 20); w.n = G0.slope(...w.p); const up = along([Math.sin(w.turn), Math.cos(w.turn), 0], w.n); w.v = up; w.u = cross(up, w.n); } }
// How far inside a window: 0 outside, 1 within; and its rim.
function pane(x, y, z) {
  let best = 0, rim = 0, at = null, mid = 0; for (const w of WINDOWS) { const a = x - w.p[0], b = y - w.p[1], c = z - w.p[2]; if (a * a + b * b + c * c > 50) continue; const u = a * w.u[0] + b * w.u[1] + c * w.u[2], v = a * w.v[0] + b * w.v[1] + c * w.v[2], e = Math.sqrt((u / w.r[1]) ** 2 + (v / w.r[0]) ** 2) + fbm(x * .42, y * .42, z * .42, 61, 3) * .42 + noise(x * 1.7, y * 1.7, z * 1.7, 62) * .06; const k = smooth(1.02, .8, e); if (k > best) best = k; const q = Math.exp(-(((e - 1.04) / .13) ** 2)); if (q > rim) rim = q; if (e < 1.4) { at = [u, v]; mid = smooth(1, .15, e); } }
  return { k: best, rim, at, mid };
}
// Cells: how far to the nearest two of a cloud of points, one a cube (bones of webs, lobes of fat).
const hash3 = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return h ^ (h >>> 16); };
function cells(x, y, z, seed) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9; for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) for (let e = -1; e < 2; e++) { const h = hash3(i + c, j + d, k + e, seed), p = i + c + (h & 1023) / 1023 - x, q = j + d + (h >>> 10 & 1023) / 1023 - y, r = k + e + (h >>> 20 & 1023) / 1023 - z, l = p * p + q * q + r * r; if (l < a) { b = a; a = l; } else if (l < b) b = l; } return [Math.sqrt(a), Math.sqrt(b)]; }

// How high the surface stands over the bare form at a point of it: what is big enough to be modelled (`fine` 0), and all
// the rest for the picture of its relief. `o`, when given, is told what is there.
function relief(g, x, y, z, fine, o) {
  // fat, in lobes
  let f = 0; g.fat.near(x, y, z, (s, d, r) => { const v = Math.exp(-((d / (r * .82)) ** 2)); if (v > f) f = v; }); f = clamp(f * 1.25 + (f > .05 ? fbm(x * .5, y * .5, z * .5, 21, 3) * .4 : 0)); let h = f * .42;
  // the vessels: the thickest at a place stands over the rest
  let v = 0, vk = 0, vd = 9, vr = 0; g.veins.near(x, y, z, (s, d, r) => { if (!fine && r < .24) return; const q = d / r; if (q > 2.2) return; const t = q < 1 ? r * (Math.sqrt(1 - q * q) * .92 + .5) : r * .5 * Math.max(0, 1 - (q - 1) / 1.2) ** 2; if (t > v) { v = t; vk = s.kind; vr = r; } if (q < vd) vd = q; });
  h = Math.max(h, h * .72 + v);
  // the great chain's bed: a trench with swollen lips, or a ridge where it is overgrown
  let ch = 0, lip = 0, deep = 0; g.girdle.near(x, y, z, (s, d, r, t) => { const c = over(s.run + s.long * t), k = Math.exp(-((d / .72) ** 2)), l = Math.exp(-(((d - 1.25) / .62) ** 2)); if (l + k > lip + ch) { ch = k; lip = l; deep = c; } }); h += lip * (.55 + deep * .1) * 1 + ch * lerp(-.62, .75, deep); h -= ch * f * .2;
  for (const k of g.hooks) { const a = x - k.p[0], b = y - k.p[1], c = z - k.p[2], d = a * a + b * b + c * c; if (d < 9) h += Math.exp(-d / 1.5) * .95; }
  // muscle in great bundles that climb round it slantwise, as if it had been wrung
  const muscle = clamp(1.15 - f * 1.4) * smooth(56, 47, y), turn = Math.atan2(x - 3, z - .6) + (y - 30) * (y > 39 ? .02 : .085), mx = Math.cos(turn) * 10.5, mz = Math.sin(turn) * 10.5; if (muscle > .02) h += muscle * smooth(40, 34, y) * (ridged(mx * .3, y * .035, mz * .3, 25, 2) * .3 + noise(mx * .13, y * .06, mz * .13, 26) * .5);
  const w = pane(x, y, z); h = lerp(h, v * .2 - .16, w.k); h += w.rim * .34;
  if (!fine) return h;
  if (f > .04) { const [a, b] = cells(x * 1.15, y * 1.15, z * 1.15, 22); h += f * ((1 - a) * .3 - Math.exp(-(b - a) * 9) * .1); }
  // the fibres of the muscle; on the great vessels rings and long folds
  const tall = smooth(46, 54, y);
  let fib = 0; if (muscle > .02) { fib = ridged(mx * .62, y * .1, mz * .62, 23, 3) * .6 + ridged(mx * 1.9, y * .22, mz * 1.9, 27, 2) * .4; h += muscle * (1 - w.k) * fib * .17; }
  if (tall > 0) { const fold = noise(x * .3, y * 2.1, z * .3, 28) * .06 + noise(x * 1.6, y * .16, z * 1.6, 29) * .07; h += tall * fold * (1 - clamp(v * 3)); }
  const wr = fbm(x * 1.5, y * 1.5, z * 1.5, 24, 4); h += wr * .07 * (1 - w.k * .7);
  let sc = 0, st = 0; g.scars.near(x, y, z, (s, d, r, t) => { const k = Math.exp(-((d / (r * 1.1)) ** 2)), run = s.run + t * .8; if (k > sc) { sc = k; st = Math.max(0, Math.sin(run * 5.2)) * smooth(r * 3.2, r * .6, d); } }); h += sc * .13 + st * .11 - (sc > .82 ? (sc - .82) * .9 : 0);
  let wx = 0, wa = 0; g.wax.near(x, y, z, (s, d, r) => { const q = d / r, t = q < 1 ? Math.sqrt(1 - q * q) * r * .8 : 0; if (t > wx) wx = t; if (q < 1.15) wa = Math.max(wa, smooth(1.15, .85, q)); }); if (wa) h = lerp(h, h * .5 + wx + .05, wa);
  if (o) { o.fat = f; o.vein = v ? smooth(1.25, .85, vd) : 0; o.kind = vk; o.vr = vr; o.near = smooth(2.2, 1, vd); o.lip = lip; o.chain = ch; o.deep = deep; o.pane = w; o.fib = fib; o.tall = tall; o.scar = Math.max(sc, st * .8); o.wax = wa; o.wr = wr; }
  return h;
}

/* ================================================================ a mesh, its seams, its unfolding */
// Thinned to about `count` triangles: G is the form with everything that is modelled on it.
function thinned(G, count) {
  const m = skinOf(G), V = m.p.length / 3, P32 = Float32Array.from(m.p), at = new Float32Array(V * 3); for (let v = 0; v < V; v++) at.set(G.slope(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]), v * 3);
  // (what hangs far up in the dark need not be fine: it is made smaller while the thinner works, so that its errors weigh less)
  for (let v = 0; v < V; v++) { const k = 1 / (1 + smooth(54, 78, P32[v * 3 + 1]) * 1.4); for (let j = 0; j < 3; j++) at[v * 3 + j] *= k; }
  const [ix] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(m.i), P32, 3, at, 3, [.5, .5, .5], null, count * 3, .1, []);
  const map = new Map(), p = [], i = []; for (const v of ix) { let j = map.get(v); if (j === undefined) { map.set(v, j = p.length / 3); p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); } i.push(j); } return { p, i };
}
const at3 = (l, v) => [l[v * 3], l[v * 3 + 1], l[v * 3 + 2]];
// Cuts the surface into pieces that lie nearly flat, lays each on a plane and packs them into the unit square. Leaves
// a margin at the right for the swatches of iron, wax and sinew. Returns corners' uv and each triangle's chart.
const SWATCH = .06;
function unfold(m, size) {
  const T = m.i.length / 3, fn = [], area = [], adj = Array.from({ length: T }, () => []), edge = new Map();
  for (let t = 0; t < T; t++) { const [a, b, c] = [0, 1, 2].map(k => at3(m.p, m.i[t * 3 + k])), n = cross(sub(b, a), sub(c, a)); area.push(len(n) / 2); fn.push(norm(n)); for (let k = 0; k < 3; k++) { const u = m.i[t * 3 + k], v = m.i[t * 3 + (k + 1) % 3], q = u < v ? u * 1e6 + v : v * 1e6 + u, o = edge.get(q); if (o === undefined) edge.set(q, t); else { adj[t].push(o); adj[o].push(t); } } }
  const chart = new Int32Array(T).fill(-1), order = Array.from({ length: T }, (_, t) => t).sort((a, b) => area[b] - area[a]), charts = [], mid = t => { const [a, b, c] = [0, 1, 2].map(k => at3(m.p, m.i[t * 3 + k])); return a.map((v, k) => (v + b[k] + c[k]) / 3); };
  for (const seed of order) {
    if (chart[seed] >= 0) continue; const id = charts.length, list = [seed]; let sum = fn[seed].map(v => v * area[seed]), n = fn[seed]; const c0 = mid(seed); chart[seed] = id; let open = [seed];
    while (open.length) { const next = []; for (const t of open) for (const o of adj[t]) { if (chart[o] >= 0 || dot(fn[o], n) < .62 || dot(fn[o], fn[seed]) < .5) continue; const q = sub(mid(o), c0); if (dot(q, q) > 81) continue; chart[o] = id; list.push(o); sum = add(sum, fn[o], area[o]); next.push(o); } n = norm(sum); open = next; }
    charts.push({ id, list, n });
  }
  // small leftovers join the neighbour they fold least against
  for (const c of charts) if (c.list.length < 5) { let best = .3, to = -1; for (const t of c.list) for (const o of adj[t]) if (chart[o] !== c.id && charts[chart[o]].list.length >= 5) { const d = Math.min(...c.list.map(q => dot(fn[q], charts[chart[o]].n))); if (d > best) { best = d; to = chart[o]; } } if (to >= 0) { for (const t of c.list) { chart[t] = to; charts[to].list.push(t); } c.list = []; } }
  const real = charts.filter(c => c.list.length);
  for (const c of real) {
    const u = norm(cross(Math.abs(c.n[1]) < .9 ? [0, 1, 0] : [0, 0, 1], c.n)), v = cross(c.n, u), pts = new Map(); let k = 0; for (const t of c.list) k += clamp(1 - smooth(52, 74, mid(t)[1]) * .62, .1); c.k = k / c.list.length;
    for (const t of c.list) for (let q = 0; q < 3; q++) { const w = m.i[t * 3 + q]; if (!pts.has(w)) { const p = at3(m.p, w); pts.set(w, [dot(p, u), dot(p, v)]); } }
    // turned so that its box is the smallest
    let best = null; for (let a = 0; a < 12; a++) { const cs = Math.cos(a * Math.PI / 24), sn = Math.sin(a * Math.PI / 24); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts.values()) { const X = x * cs - y * sn, Y = x * sn + y * cs; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } const A = (x1 - x0) * (y1 - y0); if (!best || A < best.A) best = { A, cs, sn, x0, y0, w: x1 - x0, h: y1 - y0 }; }
    c.pts = pts; c.box = best;
  }
  // packed on a coarse raster, tallest first, each at the first place its own shape fits
  const Q = 512, stamp = (c, scale) => { const b = c.box, w = Math.ceil(b.w * c.k * scale * Q) + 3, h = Math.ceil(b.h * c.k * scale * Q) + 3, g = new Uint8Array(w * h), X = (q) => { const [x, y] = c.pts.get(q); return [(x * b.cs - y * b.sn - b.x0) * c.k * scale * Q + 1.5, (x * b.sn + y * b.cs - b.y0) * c.k * scale * Q + 1.5]; };
    for (const t of c.list) { const [a, d, e] = [0, 1, 2].map(k => X(m.i[t * 3 + k])), x0 = Math.floor(Math.min(a[0], d[0], e[0]) - 1.2), x1 = Math.ceil(Math.max(a[0], d[0], e[0]) + 1.2), y0 = Math.floor(Math.min(a[1], d[1], e[1]) - 1.2), y1 = Math.ceil(Math.max(a[1], d[1], e[1]) + 1.2), A = (d[0] - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (d[1] - a[1]), lim = l => -1.3 * l / Math.max(1e-6, Math.abs(A)), l0 = lim(Math.hypot(d[0] - e[0], d[1] - e[1])), l1 = lim(Math.hypot(a[0] - e[0], a[1] - e[1])), l2 = lim(Math.hypot(a[0] - d[0], a[1] - d[1]));
      for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) { const px = x + .5, py = y + .5, w0 = ((d[0] - px) * (e[1] - py) - (e[0] - px) * (d[1] - py)) / A, w1 = ((e[0] - px) * (a[1] - py) - (a[0] - px) * (e[1] - py)) / A; if (w0 >= l0 && w1 >= l1 && 1 - w0 - w1 >= l2) g[y * w + x] = 1; } }
    return { w, h, g }; };
  real.sort((a, b) => b.box.h * b.k - a.box.h * a.k); const right = Math.floor(Q * (1 - SWATCH));
  const pack = scale => { const map = new Uint8Array(Q * Q); let floor = 0; for (const c of real) { const s = stamp(c, scale); if (s.w > right) return false; let done = false; for (let y = 0; y + s.h <= Q && !done; y += 2) for (let x = 0; x + s.w <= right && !done; x += 2) { let hit = false; for (let j = 0; j < s.h && !hit; j++) { const o = (y + j) * Q + x, q = j * s.w; for (let i = 0; i < s.w; i++) if (s.g[q + i] && map[o + i]) { hit = true; break; } } if (hit) continue; for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.g[j * s.w + i]) map[(y + j) * Q + x + i] = 1; c.at = [x, y]; done = true; } if (!done) return false; } return true; };
  const all = real.reduce((n, c) => n + c.list.reduce((k, t) => k + area[t], 0) * c.k * c.k, 0); let scale = Math.sqrt(.82 / all); while (!pack(scale)) scale *= .955;
  for (const c of real) { const b = c.box; for (const [w, [x, y]] of c.pts) c.pts.set(w, [((x * b.cs - y * b.sn - b.x0) * c.k * scale * Q + 1.5 + c.at[0]) / Q, ((x * b.sn + y * b.cs - b.y0) * c.k * scale * Q + 1.5 + c.at[1]) / Q]); }
  const uv = new Float32Array(T * 6); for (const c of real) for (const t of c.list) for (let k = 0; k < 3; k++) { const q = c.pts.get(m.i[t * 3 + k]); uv[t * 6 + k * 2] = q[0]; uv[t * 6 + k * 2 + 1] = q[1]; }
  const id = new Int32Array(T); for (const c of real) for (const t of c.list) id[t] = c.id;
  say(`unfolded: ${real.length} pieces, ${(1 / scale / size * 100).toFixed(1)} cm a texel`); return { uv, chart: id };
}

/* ================================================================ its picture */
const save = async (name, S, ch, data, q) => { const f = path.join(TEX, name); fs.mkdirSync(TEX, { recursive: true }); await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width: S, height: S, channels: ch } }).webp({ quality: q, smartSubsample: true, effort: 5 }).toFile(f); say(name, (fs.statSync(f).size / 1024).toFixed(0) + ' KB'); };
const gam = v => { v = clamp(v); return (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255 + .5; };
async function paint(g, G, m, map, S, lo) {
  const T = m.i.length / 3, near = new Float32Array(S * S).fill(9), tri = new Int32Array(S * S).fill(-1), pos = new Float32Array(S * S * 3), PAD = 3;
  for (let t = 0; t < T; t++) {
    const u = [0, 1, 2].map(k => [map.uv[t * 6 + k * 2] * S, (1 - map.uv[t * 6 + k * 2 + 1]) * S]), [a, b, c] = u, A = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(A) < 1e-9) continue;
    const pa = at3(m.p, m.i[t * 3]), pb = at3(m.p, m.i[t * 3 + 1]), pc = at3(m.p, m.i[t * 3 + 2]), h = [[b, c], [c, a], [a, b]].map(([p, q]) => Math.abs(A) / (Math.hypot(p[0] - q[0], p[1] - q[1]) || 1));
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - PAD)); y < Math.min(S, Math.max(a[1], b[1], c[1]) + PAD); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - PAD)); x < Math.min(S, Math.max(a[0], b[0], c[0]) + PAD); x++) {
      const px = x + .5, py = y + .5, w0 = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / A, w1 = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / A, w2 = 1 - w0 - w1, out = Math.max(0, -w0 * h[0], -w1 * h[1], -w2 * h[2]), o = y * S + x;
      if (out > PAD || out >= near[o]) continue; near[o] = out; tri[o] = t; for (let k = 0; k < 3; k++) pos[o * 3 + k] = pa[k] * w0 + pb[k] * w1 + pc[k] * w2;
    }
  }
  const H = new Float32Array(S * S), nor = new Float32Array(S * S * 3), C = new Uint8Array(S * S * 3), N = new Uint8Array(S * S * 3).fill(128), Tm = new Uint8Array(S * S * 3), O = { }; let n = 0;
  const candles = new Lines(3, 4.6); for (const c of g.candles) candles.add(c.p, c.p, .1, .1);
  for (let o = 0; o < S * S; o++) {
    if (tri[o] < 0) continue; n++; let p = [pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]]; p = onto(p, 3); const G3 = G0.slope(...p), [x, y, z] = p; pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; nor[o * 3] = G3[0]; nor[o * 3 + 1] = G3[1]; nor[o * 3 + 2] = G3[2];
    const h = H[o] = relief(g, x, y, z, 1, O), q = add(p, G3, clamp(h, -.6, 1.3)); let ao = 1; for (const d of [.7, 1.6, 3.4, 6.5]) ao *= .55 + .45 * clamp(G.at(q[0] + G3[0] * d, q[1] + G3[1] * d, q[2] + G3[2] * d) / d + .12);
    // what it is made of. Numbers are linear light.
    const big = fbm(x * .16, y * .16, z * .16, 51, 3), mid = fbm(x * .7, y * .7, z * .7, 52, 3), fine = fbm(x * 3.1, y * 3.1, z * 3.1, 53, 3), up = clamp(G3[1]), atr = y < 60 ? smooth(.9, -.9, atria(x, y, z) - ventricles(x, y, z)) * smooth(56, 50, y) : 0;
    let c = mix3([.165, .026, .022], [.29, .058, .036], clamp(.5 + big * .9 + O.fib * .28)); c = mix3(c, [.105, .022, .038], clamp(-big * 1.5 + mid * .5 - .1) * .75); c = mix3(c, mix3([.17, .045, .058], [.3, .11, .1], clamp(.5 + mid)), atr * .8);
    let rough = .34 + fine * .16 + clamp(-O.fib) * .1, thin = .02 + clamp(.5 - O.fib * .9 + mid * .4) * .06 + clamp(big * 1.7 - .35) * .16 + atr * .08;
    // the walls of the great vessels: ivory and rose where it is an artery, blue and slack where a vein
    if (O.tall > 0) { let art = 1e9, vei = 1e9; PIPES.forEach((f, i) => { const d = f(x, y, z); if (i === 0 || i >= 5 && i <= 9) art = Math.min(art, d); else vei = Math.min(vei, d); }); const k = smooth(-.7, .7, vei - art); c = mix3(c, mix3([.19, .075, .085], [.44, .23, .16], k).map(v => v * (1 + mid * .5 + fine * .25)), O.tall * .86); rough += O.tall * .06; thin = lerp(thin, .12 + clamp(mid + .3) * .14, O.tall); }
    // the thin blood in the skin, fat, vessels, scars
    c = mix3(c, [.36, .035, .025], clamp(fine * 1.6 + mid * .8 - .35) * .5);
    const f = clamp(O.fat * 1.25 - .12 + fine * .3); c = mix3(c, mix3([.50, .32, .20], [.70, .55, .40], clamp(.5 + fine + mid * .5)), f * .85); rough = lerp(rough, .3, f); thin *= 1 - f * .85;
    if (O.near > 0 && !O.vein) c = mix3(c, [.075, .012, .014], O.near * .42);
    if (O.vein > 0) { c = mix3(c, O.kind ? mix3([.052, .022, .05], [.12, .05, .085], clamp(.5 + fine)) : mix3([.36, .085, .055], [.56, .2, .125], clamp(.5 + fine + big * .4)), O.vein * .93); rough = lerp(rough, .24, O.vein); thin *= 1 - O.vein * (O.kind ? .97 : .8); }
    c = mix3(c, [.055, .012, .012], clamp(-O.wr - .12) * .9 * (1 - f)); if (O.scar > .02) { c = mix3(c, [.52, .33, .27], clamp(O.scar) * .82); rough = lerp(rough, .42, O.scar); }
    // round the buried chain the flesh is swollen and dark, stained by rust below it
    if (O.lip + O.chain > .02) { c = mix3(c, [.2, .03, .035], O.lip * .5 * (1 - O.deep)); c = mix3(c, [.05, .016, .008], O.chain * (1 - O.deep) * .9); c = mix3(c, [.44, .24, .2], O.chain * O.deep * .7); thin *= 1 - O.lip * .6; }
    // a window: skin stretched to nothing, and the web of cords behind it
    if (O.pane.k > 0 || O.pane.rim > .02) { const w = O.pane; c = mix3(c, [.42, .16, .12], w.rim * .8 * (1 - w.k)); if (w.k > 0) { const [a, b] = w.at, s = noise(x * .5, y * .5, z * .5, 91) * .9, e = noise(x * .5, y * .5, z * .5, 92) * .9, [l0, l1] = cells((a + s) * .46, (b + e) * .3, 3.5, 93), [k0, k1] = cells((a + e) * 1.05, (b + s) * .72, 7.5, 94), thick = clamp(.5 + noise(x * .9, y * .9, z * .9, 95)) * .13, cord = Math.max(smooth(.3 + thick, thick, l1 - l0), smooth(.24 + thick * .5, .02, k1 - k0) * .6 * clamp(.4 + noise(x * .6, y * .6, z * .6, 96) * 1.6)), hole = 1 - cord; thin = lerp(thin, .14 + hole * (.28 + w.mid * .5) * (.8 + fine * .5) + w.mid * .06 - O.vein * .3, w.k); c = mix3(c, mix3([.10, .014, .012], [.4, .075, .04], hole), w.k * .92 * (1 - O.vein)); rough = lerp(rough, .16, w.k); H[o] += w.k * cord * .1; } }
    // a thousand years: chalk drips from the vault on whatever looks up, soot and wax round the candles
    const chalk = smooth(.42, .95, up + mid * .5) * smooth(38, 46, y) * (1 - O.pane.k); c = mix3(c, mix3([.2, .19, .17], [.42, .4, .35], clamp(.5 + fine)), chalk * .62); rough = lerp(rough, .72, chalk * .7); thin *= 1 - chalk * .5;
    let warm = 0; candles.near(q[0], q[1], q[2], (s, d) => { const l = norm(sub(add(s.a, [0, .9, 0]), q)); warm += (clamp(dot(l, G3) * .8 + .3)) / (1 + d * d * .8) * smooth(4.6, 2.5, d); }); 
    if (O.wax) { c = mix3(c, mix3([.52, .4, .24], [.7, .6, .42], clamp(.5 + mid + fine)), O.wax * .94); rough = lerp(rough, .4, O.wax); thin *= 1 - O.wax * .8; }
    const cut = .3 + .7 * ao; C[o * 3] = gam(c[0] * cut); C[o * 3 + 1] = gam(c[1] * cut); C[o * 3 + 2] = gam(c[2] * cut); Tm[o * 3] = clamp(thin) * 255; Tm[o * 3 + 1] = clamp(rough, .08, 1) * 255; Tm[o * 3 + 2] = clamp(warm * .55) * 255;
  }
  say(`painted ${(n / 1e6).toFixed(2)} million texels, ${(n / S / S * 100).toFixed(0)} % of the picture`);
  // the relief's slope: how the height changes over the surface between neighbours of one piece
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = y * S + x; if (tri[o] < 0) continue; const id = map.chart[tri[o]], ok = q => tri[q] >= 0 && map.chart[tri[q]] === id, n0 = at3(nor, o); let a = x + 1 < S && ok(o + 1) ? o + 1 : o, b = x && ok(o - 1) ? o - 1 : o, c = y + 1 < S && ok(o + S) ? o + S : o, d = y && ok(o - S) ? o - S : o, r = n0;
    if (a !== b && c !== d) { const t1 = sub(at3(pos, a), at3(pos, b)), t2 = sub(at3(pos, c), at3(pos, d)), h1 = H[a] - H[b], h2 = H[c] - H[d], e = dot(t1, t1), f = dot(t1, t2), g2 = dot(t2, t2), D = e * g2 - f * f; if (D > 1e-12) { const u = (h1 * g2 - h2 * f) / D, v = (h2 * e - h1 * f) / D; let gr = add(t1.map(q => q * u), t2, v); const l = len(gr); if (l > 1.7) gr = gr.map(q => q * 1.7 / l); r = norm(sub(n0, gr)); } }
    N[o * 3] = (r[0] * .5 + .5) * 255 + .5; N[o * 3 + 1] = (r[1] * .5 + .5) * 255 + .5; N[o * 3 + 2] = (r[2] * .5 + .5) * 255 + .5;
  }
  swatches(S, C, N, Tm);
  // (round the pieces their colours run on, so that no dark seam shows from afar)
  for (let pass = 0; pass < 4; pass++) { const was = Int32Array.from(tri); for (let y = 0; y < S; y++) for (let x = 0; x < Math.floor(S * (1 - SWATCH)); x++) { const o = y * S + x; if (was[o] !== -1) continue; for (const q of [o - 1, o + 1, o - S, o + S]) if (q >= 0 && q < S * S && was[q] !== -1) { tri[o] = -2; for (let k = 0; k < 3; k++) { C[o * 3 + k] = C[q * 3 + k]; N[o * 3 + k] = N[q * 3 + k]; Tm[o * 3 + k] = Tm[q * 3 + k]; } break; } } }
  const own = lo ? 'lo-' : '', thinner = half(Tm, S); await save(`${own}c-${S}.webp`, S, 3, C, 84); await save(`${own}n-${S}.webp`, S, 3, N, 84); await save(`${own}t-${S / 2}.webp`, S / 2, 3, thinner, 82);
  if (!lo && !DRAFT) { await save(`c-${S / 2}.webp`, S / 2, 3, half(C, S), 84); await save(`n-${S / 2}.webp`, S / 2, 3, half(N, S), 84); await save(`t-${S / 4}.webp`, S / 4, 3, half(thinner, S / 2), 82); }
}
function half(d, S) { const n = S / 2, o = new Uint8Array(n * n * 3); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 3; k++) { const q = (y * 2 * S + x * 2) * 3 + k; o[(y * n + x) * 3 + k] = (d[q] + d[q + 3] + d[q + S * 3] + d[q + S * 3 + 3]) / 4; } return o; }
// Down the right edge: rusted iron, wax, cord and sinew, black blood; a quarter of the height each, mapped in metres.
const SKINS = { iron: 0, wax: 1, sinew: 2, blood: 3 };
function swatches(S, C, N, Tm) {
  const x0 = Math.ceil(S * (1 - SWATCH)); for (let y = 0; y < S; y++) for (let x = x0; x < S; x++) {
    const o = (y * S + x) * 3, k = Math.min(3, Math.floor((1 - (y + .5) / S) * 4)), u = (x - x0) / (S - x0) * 6.2832, v = y / S * 40, a = fbm(Math.cos(u) * 1.6, Math.sin(u) * 1.6, v * 1.2, 71 + k, 4), b = fbm(Math.cos(u) * 5, Math.sin(u) * 5, v * 4, 81 + k, 3);
    const c = [mix3([.05, .042, .038], [.21, .085, .032], clamp(.42 + a * 1.4 + b * .6)), mix3([.46, .35, .2], [.7, .6, .42], clamp(.5 + a + b * .5)), mix3([.3, .12, .09], [.55, .36, .27], clamp(.5 + a * 1.3 + b * .4)), mix3([.02, .003, .004], [.05, .008, .008], clamp(.5 + a))][k];
    for (let j = 0; j < 3; j++) C[o + j] = gam(c[j]); Tm[o] = [0, 40, 30, 0][k]; Tm[o + 1] = [.7 + a * .3, .42 + b * .2, .3 + b * .2, .12][k] * 255; Tm[o + 2] = 0; N[o] = N[o + 1] = 128; N[o + 2] = 255;
  }
}

/* ================================================================ iron, candles, cords: what is not flesh */
// Where the hooks bite, and the far ends of their chains, on the ribs of the cage (nave.js: P.CAGE).
const HOOKS = [[[-18, 47, 3], [-18.6, 79.4, 5]], [[17, 47.6, 0], [18.2, 68.6, 9.1]], [[7, 50, -13], [6.2, 75.6, -17]], [[-9, 50, -9], [-12.8, 79, -9.2]], [[4, 41, 14], [4.2, 77, 15.8]]];
function furnish(g) {
  g.hooks = HOOKS.map(([a, b]) => { const p = onto(a, 24); return { p, n: G0.slope(...p), to: b }; });
  // ledges: what looks up, not under anything, and lies high enough to be seen from the ground
  const spots = []; for (let i = 0; i < 9000 && spots.length < 15; i++) { let p = [R.range(-21, 19), R.range(33, 53), R.range(-16, 16)]; if (Math.abs(G0.at(...p)) > 2) continue; p = onto(p, 5); const n = G0.slope(...p); if (n[1] < .74 || p[1] > 54 || G0.at(p[0], p[1] + 2.6, p[2]) < 1.7) continue; if (spots.some(q => len(sub(q.p, p)) < 3.4)) continue; spots.push({ p, n }); }
  g.candles = []; for (const s of spots) { const n = 2 + (R() * 5 | 0); for (let i = 0; i < n; i++) { const a = R() * 6.28, r = i ? R.range(.4, 1.5) : 0, p = onto([s.p[0] + Math.cos(a) * r, s.p[1] + .2, s.p[2] + Math.sin(a) * r], 5), N = G0.slope(...p); if (N[1] < .55 || g.candles.some(c => len(sub(c.p, p)) < .42)) continue; g.candles.push({ p, h: R.range(.35, 1.25) * (i ? 1 : 1.25), r: R.range(.13, .21), f: R.range(.42, .62) }); }
    // wax has run from every ledge for as long as anyone has climbed there
    for (let i = 0; i < 6; i++) { const a = R() * 6.28; let p = onto([s.p[0] + Math.cos(a) * .7, s.p[1], s.p[2] + Math.sin(a) * .7], 4); const r = R.range(.13, .27), long = R.range(3, 13), pts = []; let d = [Math.cos(a), -.4, Math.sin(a)]; for (let q = 0; q < long / .45; q++) { const N = G0.slope(...p); pts.push([...p, r * (q > long / .45 - 2 ? 1.5 : 1) * (.8 + .3 * Math.sin(q * .9 + a))]); d = along(add(d, DOWN, .9), N); if (N[1] < -.55) break; p = onto(add(p, d, .45), 2); } if (pts.length > 2) g.wax.path(pts, {}); }
    for (let i = 0; i < 7; i++) { const a = i * .9, p = onto([s.p[0] + Math.cos(a) * .75, s.p[1] + .1, s.p[2] + Math.sin(a) * .75], 4), q = onto([s.p[0], s.p[1] + .1, s.p[2]], 4); g.wax.add([...p], [...q], .62, .85, {}); } }
}
// Meshes with every corner's own numbers: v: [x, y, z, nx, ny, nz, u, v, (tags)].
const tubeOf = (pts, seg, put, { cap = false } = {}) => { let side = null; const n = pts.length, at = []; for (let k = 0; k < n; k++) { const p = pts[k], d = norm(sub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)])); side = side ? along(side, d) : norm(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); const up = cross(d, side), row = []; for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, o = add(side.map(v => v * Math.cos(a)), up, Math.sin(a)); row.push(put.corner(add(p, o, p[3]), o, s / seg, k / (n - 1), k)); } at.push(row); } for (let k = 0; k < n - 1; k++) for (let s = 0; s < seg; s++) { const a = at[k][s], b = at[k][s + 1], c = at[k + 1][s], d = at[k + 1][s + 1]; put.tri(a, b, c); put.tri(b, d, c); } if (cap) { const p = pts[n - 1], q = put.corner(add(p, norm(sub(p, pts[n - 2])), p[3] * .4), norm(sub(p, pts[n - 2])), .5, 1, n - 1); for (let s = 0; s < seg; s++) put.tri(at[n - 1][s], at[n - 1][s + 1], q); } };
class Mesh {
  constructor() { this.p = []; this.n = []; this.uv = []; this.a = []; this.b = []; this.i = []; }
  add(p, n, uv, a, b) { this.p.push(...p); this.n.push(...n); this.uv.push(...uv); this.a.push(...a); this.b.push(...b); return this.p.length / 3 - 1; }
  get triangles() { return this.i.length / 3; }
}

/* ================================================================ the seams, and how each corner moves */
// Below its hinge the wall is five flaps: angles round its axis (0 south, east is positive) where it tears.
const TEARS = [.17, 1.45, 2.62, 3.75, 4.86], HINGE = [34, 37, 34.5, 36, 33], TIP = 10;
const axis = y => { const t = clamp((37 - y) / 27); return [lerp(3, 5.4, t), lerp(.6, -.2, t)]; };
const turnAt = (p, i) => { const [ax, az] = axis(p[1]); let a = Math.atan2(p[0] - ax, p[2] - az) - TEARS[i] - noise(p[1] * .42, i * 7.3, 1, 55) * .42 - noise(p[1] * 1.3, i * 3.1, 2, 56) * .13; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const flapOf = p => { let best = 0, near = 1e9; for (let i = 0; i < 5; i++) { let a = turnAt(p, i); if (a < 0) a += Math.PI * 2; if (a < near) { near = a; best = i; } } return best; };
const hinge = p => { const [ax, az] = axis(p[1]); let a = Math.atan2(p[0] - ax, p[2] - az); if (a < TEARS[0]) a += Math.PI * 2; let i = 4; while (i && a < TEARS[i]) i--; const b = i < 4 ? TEARS[i + 1] : TEARS[0] + Math.PI * 2, t = smooth(0, 1, (a - TEARS[i]) / (b - TEARS[i])); return lerp(HINGE[i], HINGE[(i + 1) % 5], t); };
const GROUP = [0, 3, 1, 1, 3, 4, 4, 0, 2, 2, 4, 3];   // which side's death empties a great vessel (1 ash, 2 chains, 3 drowned, 4 whispers)
// What a place on the Heart is: { u: 0 at the hinge .. 1 at the tip, r: a vessel's radius, atr: an atrium, side }.
function tag(p) {
  const [x, y, z] = p, body = y < 56 ? Math.min(ventricles(x, y, z), atria(x, y, z), ROOTS[2](x, y, z), ROOTS[3](x, y, z)) : 9; let v = 9, at = -1; [...PIPES, ROOTS[0]].forEach((f, i) => { const d = f(x, y, z); if (d < v) { v = d; at = i; } });
  let r = 0, side = 0; if (v < body - .15) { const f = at === PIPES.length ? ROOTS[0] : PIPES[at]; let best = 1e9; for (const q of f.path) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (d < best) { best = d; r = q[3]; } } r *= smooth(-.15, -1.1, v - body); side = at === PIPES.length ? 1 : GROUP[at]; }
  const low = body - v < .3 ? clamp((hinge(p) - y) / (hinge(p) - TIP)) : 0; return { u: low, r, side, atr: y < 56 ? smooth(1.2, -1.2, atria(x, y, z) - ventricles(x, y, z)) * smooth(56, 50, y) : 0 };
}
const KIND = { flesh: 0, thing: .25, blood: .5, flame: 1 };
function assemble(g, G, m, map, lo) {
  const M = new Mesh(), T = m.i.length / 3, V = m.p.length / 3, tags = [], nor = []; for (let v = 0; v < V; v++) { const p = at3(m.p, v); tags.push(tag(p)); nor.push(G.slope(...p)); }
  // corners as lists of numbers, so that a cut is a mix of two: position 3, normal 3, uv 2, then hinge share, radius, atrium, window, side
  let tris = []; for (let t = 0; t < T; t++) tris.push([0, 1, 2].map(k => { const v = m.i[t * 3 + k], p = at3(m.p, v), q = tags[v]; return Object.assign([...p, ...nor[v], map.uv[t * 6 + k * 2], map.uv[t * 6 + k * 2 + 1], q.u, q.r, q.atr, pane(...p).k, q.side], { id: v }); }));
  const edges = []; let cuts = 0;
  for (let i = 0; i < 5; i++) { const out = [], made = new Map(); for (const t of tris) {
    const f = t.map(c => turnAt(c, i)); if (!t.some(c => c[8] > 0) || Math.max(...f) - Math.min(...f) > 2 || f.every(v => v >= 0) || f.every(v => v < 0)) { out.push(t); continue; }
    let k = 0; while ((f[k] < 0) === (f[(k + 1) % 3] < 0) || (f[k] < 0) === (f[(k + 2) % 3] < 0)) k++;      // the corner alone on its side
    const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], fa = f[k], cut = (q, fq) => { const e = fa / (fa - fq), key = (a.id < q.id ? a.id + ':' + q.id : q.id + ':' + a.id), r = a.map((v, j) => lerp(v, q[j], e)); r[12] = a[12]; let n = made.get(key); if (!n) made.set(key, n = 'c' + cuts++); return Object.assign(r, { id: n }); }, p = cut(b, f[(k + 1) % 3]), q = cut(c, f[(k + 2) % 3]);
    out.push([a, p, q], [p, b, c], [p, c, q]); if (Math.max(p[8], q[8]) > .01) edges.push([p, q, a, b]);
  } tris = out; }
  const done = new Map(), corner = (c, flap) => { const key = c.id + '|' + flap + '|' + Math.round(c[6] * 8192) + ',' + Math.round(c[7] * 8192); let v = done.get(key); if (v === undefined) done.set(key, v = M.add(c.slice(0, 3), norm(c.slice(3, 6)), [c[6], c[7]], [c[8] > 0 ? flap / 8 : 0, c[8], c[9] / 6, 1], [c[10], c[11], KIND.flesh, c[12] / 5])); return v; };
  for (const t of tris) { const mid = [0, 1, 2].map(k => (t[0][k] + t[1][k] + t[2][k]) / 3), low = t.some(c => c[8] > 0), flap = low ? flapOf(mid) : 0; for (const c of t) M.i.push(corner(c, c[8] > 0 ? flap : 0)); }
  say(`body ${M.triangles} triangles, ${cuts} cut corners`);
  // the wall's thickness, seen where it tears: a strip inward along both lips, pale and stringy
  const sw = (name, u, v) => [1 - SWATCH + .004 + (SWATCH - .008) * clamp(u), (SKINS[name] + .04 + .92 * clamp(v)) / 4];
  for (const [p, q, a, b] of edges) for (const s of [a, b]) { const flap = flapOf([0, 1, 2].map(k => (p[k] + q[k] + s[k]) / 3)), inw = c => add(c.slice(0, 3), norm(c.slice(3, 6)), -1.1), nn = norm(sub(mix3(p, q, .5), s)), at = (c, deep) => M.add(deep ? inw(c) : c.slice(0, 3), nn, sw('sinew', deep, c[1] * .4 % 1), [c[8] > 0 ? flap / 8 : 0, c[8], 0, 1], [0, 0, KIND.thing, 0]), i0 = at(p, 0), i1 = at(q, 0), i2 = at(p, 1), i3 = at(q, 1); if (dot(cross(sub(q, p), sub(inw(p), p)), nn) > 0) M.i.push(i0, i1, i2, i1, i3, i2); else M.i.push(i0, i2, i1, i1, i2, i3); }
  // things fastened to the flesh go with the place they are fastened to
  const hold = (p, skin, kind, follow = () => 1, more = () => 0, uvk = 1) => { const t = tag(p), flap = t.u > 0 ? flapOf(p) : 0; return { corner: (q, n, u, v, k) => M.add(q, n, sw(skin, u, v * uvk), [flap / 8, t.u, 0, follow(v, k)], [t.atr, more(v, k), kind, 0]), tri: (a, b, c) => M.i.push(a, b, c) }; };
  const link = (c, d, w, L, W, r, put) => { const n = lo ? 4 : 6, h = cross(d, w), ring = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), e = Math.max(0, Math.abs(x) - .0) * Math.sign(x) * (L / 2 - W / 2); ring.push([add(add(c, d, x * W / 2 + e), w, y * W / 2), norm(add(d.map(v => v * x), w, y))]); } const S = 3, rows = ring.map(([p, o], i) => Array.from({ length: S }, (_, s) => { const a = s / S * Math.PI * 2 + .5, q = add(o.map(v => v * Math.cos(a)), h, Math.sin(a)); return put.corner(add(p, q, r), q, s / S, (i % 2) * .1 + (c[1] * .13 % .8 + .8) % .8, 0); })); for (let i = 0; i < n; i++) for (let s = 0; s < S; s++) { const a = rows[i][s], b = rows[i][(s + 1) % S], e = rows[(i + 1) % n][s], f = rows[(i + 1) % n][(s + 1) % S]; put.tri(a, e, b); put.tri(b, e, f); } };
  for (const k of g.hooks) {
    const up = norm(sub(k.to, k.p)), o = along(k.n, up), h = lo ? .46 : .4, put = hold(k.p, 'iron', KIND.thing), at = (u, n) => add(add(k.p, up, u), o, n);
    tubeOf([[...at(3.4, .5), h * .9], [...at(2, 1), h], [...at(.5, 1.7), h], [...at(-1, 1.5), h * .95], [...at(-1.6, .4), h * .8], [...at(-1.3, -.9), h * .6]], lo ? 4 : 6, put, {});
    const a = at(4.2, .4), span = sub(k.to, a), pitch = lo ? 4.4 : 2.1, n = Math.floor(len(span) / pitch), w0 = norm(cross(up, [0, 1, .3])); for (let i = 0; i < n; i++) { const t = i / n, sag = p => add(p, [0, -1, 0], Math.sin(clamp((p[1] - a[1]) / span[1]) * Math.PI) * 3.2), c = sag(add(a, span, (i + .5) / n)), d = norm(sub(sag(add(a, span, (i + 1) / n)), sag(add(a, span, t)))), q = along(w0, d); link(c, d, i % 2 ? q : cross(d, q), pitch * 1.42, lo ? 1.5 : 1.15, lo ? .24 : .17, hold(k.p, 'iron', KIND.thing, () => (1 - t) ** 1.3)); }
  }
  // the great chain, where it still shows
  { const l = g.loop, all = l[l.length - 1][3], pitch = lo ? 5 : 2.4, n = Math.round(all / pitch / 2) * 2; const at = run => { run = (run + all) % all; let i = 1; while (l[i][3] < run) i++; const t = (run - l[i - 1][3]) / (l[i][3] - l[i - 1][3]); return mix3(l[i - 1], l[i], t); }; for (let i = 0; i < n; i++) { const run = (i + .5) / n * all, c = over(run); if (c > .72 || pane(...at(run)).k > .3) continue; const p = onto(at(run), 3), N = G0.slope(...p), d = along(sub(at(run + .8), at(run - .8)), N), w = cross(N, d), tilt = i % 2 ? w : norm(add(N, w, .35)); link(add(p, N, lerp(.12, -.5, c)), d, tilt, pitch * 1.42, 1.3, .2, hold(p, 'iron', KIND.thing)); } }
  g.candles.forEach((c, i) => { if (lo && i % 2) return; const n = G0.slope(...c.p), foot = add(c.p, n, -.25), top = add(c.p, [0, c.h, 0]), s = lo ? 1.35 : 1, put = hold(c.p, 'wax', KIND.thing), lit = hold(c.p, 'wax', KIND.flame, () => 1, v => v); tubeOf(lo ? [[...foot, c.r * 1.7 * s], [...top, c.r * s]] : [[...foot, c.r * 2.4], [...add(c.p, [0, c.h * .3, 0]), c.r * 1.15], [...top, c.r]], lo ? 3 : 5, put, { cap: true }); const f = c.f * s; tubeOf([[...add(top, [0, .06, 0]), f * .1], [...add(top, [0, f * .34, 0]), f * .22], [...add(top, [0, f * 1.1, 0]), .005]], lo ? 3 : 4, lit); });
  // the great vessels go on up, dividing, like roots into rock (the vault over the Heart hangs 160 to 175 m high)
  PIPES.forEach((f, i) => {
    const e = f.path[f.path.length - 1]; if (e[1] < 90) return; const q = f.path[f.path.length - 4], rr = rng(70 + i), d = norm(sub(e, q)), side = GROUP[i], n = lo ? 3 : 6, seg = lo ? 3 : 5;
    const rise = (from, dir, r, top, r1) => { const pts = []; let p = from.slice(0, 3); const h = (top - p[1]) / n, a = rr.range(0, 6.28); for (let k = 0; k <= n; k++) { pts.push([...p, lerp(r, r1, k / n)]); const w = Math.sin(k * 1.7 + a) * .16; p = [p[0] + (dir[0] / Math.max(dir[1], .5) + w) * h, p[1] + h, p[2] + (dir[2] / Math.max(dir[1], .5) - w * .7) * h]; dir = [dir[0] * .8, dir[1], dir[2] * .8]; } tubeOf(pts, seg, { corner: (c, o, u, v, k) => M.add(c, o, sw('sinew', u, (v * 3.1 + i * .13) % 1), [0, 0, pts[k][3] / 6, 1], [0, 0, KIND.thing, side / 5]), tri: (a, b, c) => M.i.push(a, b, c) }); return pts; };
    const p = rise(add(e, d, -4), d, e[3] * 1.02, 179, e[3] * .4), f1 = p[lo ? 1 : 2]; if (i % 2 || !lo) rise(f1, [rr.range(.25, .5) * (i % 2 ? 1 : -1), 1, rr.range(-.4, .4)], f1[3] * .7, 179, e[3] * .25);
  });
  // inside: the cords that held the valves, slung from the vault of the chambers to the walls; and what will run out
  for (let i = 0; i < (lo ? 8 : 18); i++) { const a = i * 2.4, y = 14 + (i * 7.7 % 13), [ax, az] = axis(y), d = [Math.sin(a), 0, Math.cos(a)]; let p = [ax, y, az]; for (let k = 0; k < 40 && G0.at(...p) < -.7; k++) p = add(p, d, .3); const t = tag(p), flap = flapOf(p), q = [ax - 2 + d[0] * 3.4, 38 + i % 3, az + d[2] * 3.4], mid = add(mix3(p, q, .5), [Math.cos(a) * .8, -1, Math.sin(a) * .8]), pts = curve([[...p, .5], [...mid, .16], [...q, .5]], lo ? 1 : 3), k = pts.length - 1; tubeOf(pts, 3, { corner: (c, n, u, v) => M.add(c, n, sw('sinew', u, v), [flap / 8, t.u * (1 - v), 0, 1], [0, 0, KIND.thing, 0]), tri: (a, b, c) => M.i.push(a, b, c) }); }
  for (let i = 0; i < (lo ? 7 : 15); i++) { const a = i * 2.4 + .4, y = 10.8 + (i * 5.3 % 9), [ax, az] = axis(y), d = [Math.sin(a), 0, Math.cos(a)]; let p = [ax, y, az]; for (let k = 0; k < 40 && G0.at(...p) < -.4; k++) p = add(p, d, .3); const t = tag(p), flap = flapOf(p), long = 9 + i * 3.7 % 16, w = .16 + i * .37 % .3; tubeOf([[...p, w], [...add(p, [0, -.02, 0]), w * .5], [...add(p, [0, -.04, 0]), w * .32], [...add(p, [0, -.06, 0]), w * .8]], 3, { corner: (c, n, u, v) => M.add(c, n, sw('blood', u, v), [flap / 8, t.u, 0, 1], [0, v * long / 40, KIND.blood, 0]), tri: (a, b, c) => M.i.push(a, b, c) }, { cap: true }); }
  say(`with its iron, candles and cords ${M.triangles} triangles, ${M.p.length / 3} corners`); return M;
}

/* ================================================================ the arteries */
// Each: a bow from the Heart down to the ground (map.js says where it lands), then along map.js's curve to the belfry: a hose
// of rings half sunk in the ground, its edge run out into a skirt, roots gripping the earth on either side, stout legs under
// both ends of every arch. Corners: uv in whole tiles, uv2: metres along it from the Heart's middle, which artery; tags: its
// radius there, how far it goes with the Heart, shade, how thin its wall is.
const RING = 2.4, TILEV = RING * 4;
function bowOf(k) { const A = P.ARTERIES[k], L = A.at(A.from), M = A.at(A.from + .5), dir = norm([M.x - L.x, M.y - L.y, M.z - L.z]), path = (k === 1 ? AORTA : ROOTS[k]).path, e = path[path.length - 1], q = path[path.length - 3], T = norm(sub(e, q)), p0 = add(e, T, -1.3).slice(0, 3), p1 = add(p0, T, k > 1 ? 7 : 8), p3 = [L.x, L.y, L.z], p2 = add(p3, dir, -7); return t => { const a = 1 - t; return [0, 1, 2].map(j => a * a * a * p0[j] + 3 * a * a * t * p1[j] + 3 * a * t * t * p2[j] + t * t * t * p3[j]); }; }
function artery(k, lo) {
  const A = P.ARTERIES[k], rnd = rng(900 + k), M = new Mesh(), bow = bowOf(k), step = lo ? 2.4 : 1, SEG = lo ? 8 : 12, r0 = A.at(A.from).r;
  // its middle line: t < 0 on the bow
  let longBow = 0; { let p = bow(0); for (let i = 1; i <= 40; i++) { const q = bow(i / 40); longBow += len(sub(q, p)); p = q; } }
  const nb = Math.round(longBow / step), na = Math.round((A.to - A.from) / step), line = []; for (let i = 0; i < nb; i++) { const t = i / nb, p = bow(t); line.push({ p, r: lerp(2.5, r0, smooth(.1, 1, t)), s: A.from - (1 - t) * longBow, w: (1 - t) }); } for (let i = 0; i <= na; i++) { const s = lerp(A.from, A.to, i / na), q = A.at(s); line.push({ p: [q.x, q.y, q.z], r: q.r, s, w: 0 }); }
  line.forEach((c, i) => { const a = line[Math.max(0, i - 1)].p, b = line[Math.min(line.length - 1, i + 1)].p; c.d = norm(sub(b, a)); c.side = norm(cross([0, 1, 0], c.d)); if (len(cross([0, 1, 0], c.d)) < .35) c.side = line[i - 1] ? along(line[i - 1].side, c.d) : [1, 0, 0]; if (i) c.side = norm(add(along(line[i - 1].side, c.d), along(c.side, c.d), .5)); c.up = cross(c.d, c.side); });
  // where it is drawn in: at no fixed distance, never as deep all round, some only half round
  const tight = []; for (let s = A.from - longBow; s < A.to;) { s += rnd.range(1.7, 4.6); tight.push({ s, deep: rnd.range(.03, .13), wide: rnd.range(.35, .8), a: rnd.range(0, 6.28), part: rnd.range(.2, .9), lean: rnd.range(-.7, .7) }); }
  const waist = (s, th) => { let d = 0; for (const t of tight) { const x = s - t.s - Math.sin(th + t.a) * t.lean; if (x > 3 || x < -3) continue; d += t.deep * (1 - t.part * (.5 + .5 * Math.cos(th - t.a))) * (Math.exp(-((x / t.wide) ** 2)) - .55 * Math.exp(-(((Math.abs(x) - t.wide * 1.9) / t.wide) ** 2))); } return d; };
  // round it at an angle (0: its top). Where it lies in the ground only what shows is made, and its foot runs out as a skirt.
  const spot = (c, th) => { const wob = 1 + noise(c.s * .11, Math.cos(th) * .7, k + Math.sin(th) * .7, 101) * .15 + noise(c.s * .42, Math.cos(th) * 1.4, k + Math.sin(th) * 1.4, 102) * .06, r = c.r * wob * (1 - waist(c.s, th) * (lo ? .7 : 1)), n = add(c.up.map(v => v * Math.cos(th)), c.side, Math.sin(th)); return { p: add(c.p, n, r), n }; };
  const N = SEG + 1, row = c => { const open = Math.max(smooth(-.55, .1, c.p[1] - c.r), smooth(.2, .5, Math.abs(c.d[1]))), low = Math.acos(clamp(-(c.p[1] - .04) / c.r, -1, 1)), out = []; for (let q = 0; q < N; q++) { const e = q / SEG * 2 - 1, sk = Math.abs(e) > .999, whole = e * Math.PI, sunk = clamp(e / (1 - 2 / SEG), -1, 1) * low, th = lerp(sunk, whole, open), o = spot(c, th); if (sk && open < 1) { const far = .5 + (noise(c.s * .4, e, k, 103) * .5 + .5) * 1.5, f = add(o.p, c.side, Math.sign(e) * far); f[1] = -.12; o.p = mix3(f, o.p, open); o.n = norm(mix3([c.side[0] * e * .4, 1, c.side[2] * e * .4], o.n, open)); }
    const shade = clamp(lerp(.34 + .66 * smooth(-.1, 1.6, o.p[1]), .72 + .28 * Math.cos(th), open)); out.push(M.add(o.p, o.n, [q / SEG * 2 + c.s / 90, c.s / TILEV + 40 + k * .37], [c.r / 4, c.w, shade, sk && open < .5 ? .1 : lerp(smooth(-.05, .9, o.p[1]), 1, open)], [c.s, k])); } return out; };
  let last = null; line.forEach((c, i) => { const now = row(c); if (last) for (let q = 0; q < SEG; q++) M.i.push(last[q], now[q], last[q + 1], last[q + 1], now[q], now[q + 1]); last = now; });
  const at = s => { let i = 0; while (i < line.length - 2 && line[i + 1].s < s) i++; const a = line[i], b = line[i + 1], t = clamp((s - a.s) / (b.s - a.s)); return { p: mix3(a.p, b.p, t), r: lerp(a.r, b.r, t), s, d: a.d, side: a.side, up: a.up, w: lerp(a.w, b.w, t), i }; };
  // (a cord's folds run along it, not round it: it is laid across the wall's picture)
  const cord = (pts, s, seg, thin = .25) => { const run = [0]; for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + len(sub(pts[i], pts[i - 1]))); tubeOf(pts, seg, { corner: (p, n, u, v, q) => { const g = clamp(p[1] * 1.4 + .35, .3, 1); return M.add(p, n, [run[q] / 5 + s * .37, u * Math.max(.25, pts[0][3] * .5) + s * .21], [pts[q][3] / 4, 0, g, thin * g], [s, k]); }, tri: (a, b, c) => M.i.push(a, b, c) }, { cap: true }); };
  // what creeps over the ground from p, into it at last
  const creep = (p, dir, r, long, n) => { const out = []; let q = [p[0], 0, p[2]], d = dir; const a = rnd.range(0, 6.28); for (let i = 1; i <= n; i++) { d = norm(add(d, cross([0, 1, 0], d), Math.sin(i * 1.9 + a) * .5)); q = add(q, d, long / n); const t = i / n; out.push([q[0], lerp(r * .5, -.06, t ** 2) + Math.max(0, Math.sin(i * 2.3 + a)) * r * .35 * (1 - t), q[2], r * lerp(.95, .16, t)]); } return { out, d }; };
  // roots: down its flank, then winding over the ground and into it, forking as they go
  for (let s = A.from + 3; s < A.to - 4; s += lo ? 9 : rnd.range(1, 2.8)) {
    const c = at(s); if (c.p[1] - c.r > .4) continue; const e = rnd() < .5 ? 1 : -1, lean = rnd.range(-1.6, 1.6), r = rnd.range(.16, .46) * (lo ? 1.5 : 1), up = rnd.range(.25, 1), side = c.side.map(v => v * e), pts = [];
    for (let q = 0; q < 3; q++) { const t = q / 2, d = at(s + lean * t), th = e * lerp(up, Math.acos(clamp(-(d.p[1] - .3) / d.r, -1, 1)), t), n = add(d.up.map(v => v * Math.cos(th)), d.side, Math.sin(th)); pts.push([...add(d.p, n, d.r * .99 + r * .2), r * (.55 + t * .5)]); }
    const foot = pts[2], main = creep(foot, norm(add(side, c.d, lean * .35)), r, rnd.range(2.2, 6.4), lo ? 2 : 4); cord([...pts, ...main.out], s, lo ? 3 : 4);
    if (!lo) for (const [q, k] of [[1, .6], [2, .5]]) if (rnd() < .55) { const f = main.out[q], w = f[3] * .8; cord([[f[0], f[1], f[2], w], ...creep(f, norm(add(side, c.d, (rnd() < .5 ? 1 : -1) * rnd.range(.6, 1.6))), w, rnd.range(1.2, 3.4) * k * 1.6, 3).out], s, 3); }
  }
  // legs under the arches' ends, two to a side, spread like a great tree's
  for (const a of A.arches) for (const e of [-1, 1]) for (const q of [-1, 1]) {
    const s = a + e * 7.7, c = at(s), side = c.side.map(v => v * q), f = at(a + e * 8.6), foot = add([f.p[0], 0, f.p[2]], side, 3.7), hip = add(add(c.p, side, c.r * .96), c.up, -c.r * .2), knee = add(add(mix3(hip, foot, .5), side, .5), c.d, rnd.range(-.4, .4)), w = rnd.range(.88, 1.12);
    cord([[...add(add(c.p, side, c.r * .35), c.up, c.r * .3), .8 * w], [...hip, .92 * w], [...knee, .62 * w], [...add(foot, [0, .75, 0]), .7 * w], [...add(foot, [0, -.12, 0]), 1.45 * w]], s, lo ? 4 : 7, .4);
    if (!lo) for (const t of [-1, 1]) cord([[...add(add(foot, [0, .7, 0]), c.d, t * .3), .4], ...creep(add(foot, c.d, t * .9), norm(add(side, c.d, t * rnd.range(.8, 1.8))), .42, rnd.range(1.6, 3.2), 3).out], s, 4);
  }
  say(`artery ${k}: ${M.triangles} triangles, ${M.p.length / 3} corners`); return M;
}

/* ================================================================ the arteries' wall, a tile */
async function wall(S) {
  const h2 = (x, y, s) => (hash3(x, y, 7, s) & 65535) / 65535, wrap = (v, n) => ((v % n) + n) % n;
  const pn = (x, y, px, py, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = wrap(i, px), b = wrap(i + 1, px), c = wrap(j, py), d = wrap(j + 1, py); return lerp(lerp(h2(a, c, s), h2(b, c, s), u), lerp(h2(a, d, s), h2(b, d, s), u), v) * 2 - 1; };
  const pf = (x, y, px, py, s, o = 4) => { let a = .5, t = 0, n = 0; for (let k = 0; k < o; k++) { n += pn(x * px, y * py, px, py, s + k) * a; t += a; a *= .5; px *= 2; py *= 2; } return n / t; };
  const web = (x, y, px, py, s) => { x *= px; y *= py; const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) { const u = wrap(i + c, px), v = wrap(j + d, py), p = i + c + .1 + .8 * h2(u, v, s) - x, q = j + d + .1 + .8 * h2(u, v, s + 1) - y, l = Math.sqrt(p * p + q * q); if (l < a) { b = a; a = l; } else if (l < b) b = l; } return b - a; };
  // (smooth noise on the tube itself: R how fine round it, K along it, laid over its own end so that it closes)
  const loop = (u, v, R, K, s) => { const a = u * 6.2832, x = Math.cos(a) * R, y = Math.sin(a) * R, b = smooth(.75, 1, v), p = noise(x, y, v * K, s); return b ? (p * (1 - b) + noise(x, y, (v - 1) * K, s) * b) / Math.sqrt(b * b + (1 - b) * (1 - b)) : p; };
  const H = new Float32Array(S * S), C = new Uint8Array(S * S * 3), N = new Uint8Array(S * S * 3);
  // folds that run round it, parting and meeting; long sinews that bind them; branching vessels in its skin
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = 1 - (y + .5) / S, w1 = pf(u, v, 3, 3, 1), w2 = pf(u, v, 4, 4, 11), w3 = pf(u, v, 9, 9, 15, 3), big = pf(u, v, 2, 3, 51, 3), wr = pf(u, v, 10, 14, 31), fine = pf(u, v, 34, 44, 41, 3), fib = pf(u + w2 * .02, v, 30, 3, 21, 3);
    const f1 = Math.abs(loop(u + w3 * .012, v + w2 * .012 + w3 * .006, .42, 9.5, 461) + loop(u, v + w3 * .004, .9, 17, 463) * .32) * 1.9, f2 = Math.abs(loop(u + w3 * .012, v + w3 * .006, 1.1, 34, 466)) * 1.7, crease = smooth(.16, 0, f1) * clamp(.7 + big * 1.4), belly = smooth(0, .62, f1), small = smooth(.2, 0, f2);
    let sinew = 0; for (const [c, k, n, w] of [[.2, 1, .05, .018], [.55, -1, .06, .013], [.83, 1, .03, .021]]) { const d = u - c - Math.sin((v + c) * 6.2832) * n * k - w1 * .05 - w3 * .012, q = Math.abs(d - Math.round(d)); sinew = Math.max(sinew, smooth(w * (1.5 + big), w * .3, q)); }
    const n1 = web(u + w3 * .05 + w1 * .06, v + w3 * .04, 3, 4, 71), n2 = web(u + w3 * .03, v + w3 * .025 + w2 * .02, 9, 11, 75), vein = smooth(.085, .015, n1) * smooth(-.25, .1, w1 + w2 * .5) * (1 - crease * .7), hair = smooth(.12, .02, n2) * smooth(-.1, .3, w2 + wr * .5) * (1 - vein);
    H[y * S + x] = belly * .24 - crease * .06 - small * .05 + sinew * .1 + fib * .03 + wr * .07 + fine * .02 + vein * .1 + hair * .025;
    let c = mix3([.13, .042, .042], [.33, .15, .125], clamp(.5 + big * .8 + fib * .4 + wr * .5)); c = mix3(c, [.36, .235, .20], clamp(belly * .5 + wr * .8 - .2) * .6); c = mix3(c, [.05, .017, .02], Math.max(crease, small * .4) * .8); c = mix3(c, [.52, .40, .31], sinew * clamp(.5 + fib * .7 + wr) * .8); c = mix3(c, w1 > .05 ? [.065, .03, .06] : [.30, .07, .055], vein * .85); c = mix3(c, [.32, .07, .055], hair * .5); const g = 1 + fine * .4; for (let j = 0; j < 3; j++) C[(y * S + x) * 3 + j] = gam(c[j] * g);
    N[(y * S + x) * 3 + 2] = clamp((.1 + belly * .42 + clamp(big * 1.5 + w1 * .5) * .6 + wr * .22) * (1 - crease * .85) * (1 - sinew * .8) * (1 - vein * .75) * (1 - hair * .35) * (1 - small * .3)) * 255;
  }
  const mx = S / 7.2, my = S / TILEV; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x, dx = (H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S]) * mx / 2, dy = (H[((y + S - 1) % S) * S + x] - H[((y + 1) % S) * S + x]) * my / 2, l = 1 / Math.sqrt(dx * dx * 2.6 + dy * dy * 2.6 + 1); N[o * 3] = (-dx * 1.6 * l * .5 + .5) * 255 + .5; N[o * 3 + 1] = (-dy * 1.6 * l * .5 + .5) * 255 + .5; }
  await save(`wall-c-${S}.webp`, S, 3, C, 84); await save(`wall-n-${S}.webp`, S, 3, N, 86);
  // the Heart's fine grain: pores, creases and hair vessels that run no particular way; blue is how light it is
  if (S !== 512) return; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = 1 - (y + .5) / S, a = pf(u, v, 6, 6, 201, 5), b = pf(u, v, 22, 22, 211, 3), e = web(u + a * .03, v + b * .01, 9, 9, 221), q = web(u + b * .012, v + a * .02, 23, 23, 231), hair = smooth(.13, .02, e), pore = smooth(.2, .03, q); H[y * S + x] = a * .10 + b * .035 + hair * .05 - pore * .035; N[(y * S + x) * 3 + 2] = clamp(.5 + a * .45 + b * .3 - hair * .2 - pore * .12) * 255; }
  const m = S / 3.1; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x, dx = (H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S]) * m / 2, dy = (H[((y + S - 1) % S) * S + x] - H[((y + 1) % S) * S + x]) * m / 2, l = 1 / Math.sqrt(dx * dx + dy * dy + 1); N[o * 3] = (-dx * l * .5 + .5) * 255 + .5; N[o * 3 + 1] = (-dy * l * .5 + .5) * 255 + .5; }
  await save('grain-512.webp', S, 3, N, 82);
}

/* ================================================================ the files */
async function writeAll(file, meshes) {
  const doc = new core.Document().setLogger(new core.Logger(core.Verbosity.WARN)), buf = doc.createBuffer(), scene = doc.createScene(), A = (type, arr, unit = false) => doc.createAccessor().setType(type).setArray(arr).setNormalized(unit).setBuffer(buf), b8 = l => Uint8Array.from(l, v => Math.round(clamp(v) * 255));
  for (const [name, m] of Object.entries(meshes)) {
    const V = m.p.length / 3, heart = name === 'heart', grain = heart ? 180 : 108, pr = doc.createPrimitive().setIndices(A('SCALAR', V > 65535 ? Uint32Array.from(m.i) : Uint16Array.from(m.i)));
    pr.setAttribute('POSITION', A('VEC3', Int16Array.from(m.p, v => Math.round(v * grain)))).setAttribute('NORMAL', A('VEC3', Int8Array.from(m.n, v => Math.round(clamp(v, -1, 1) * 127)), true)).setAttribute('_A', A('VEC4', b8(m.a), true));
    if (heart) pr.setAttribute('TEXCOORD_0', A('VEC2', Uint16Array.from(m.uv, v => Math.round(clamp(v) * 65535)), true)).setAttribute('_B', A('VEC4', b8(m.b), true));
    else pr.setAttribute('TEXCOORD_0', A('VEC2', Float32Array.from(m.uv, v => Math.round(v * 256) / 256))).setAttribute('TEXCOORD_1', A('VEC2', Float32Array.from(m.b, v => Math.round(v * 16) / 16)));
    scene.addChild(doc.createNode(name).setScale([1 / grain, 1 / grain, 1 / grain]).setMesh(doc.createMesh(name).addPrimitive(pr)));
  }
  await doc.transform(functions.reorder({ encoder: MeshoptEncoder, target: 'size' }));
  for (const [n, o] of [['KHR_mesh_quantization', null], ['EXT_meshopt_compression', { method: 'quantize' }]]) { const e = doc.createExtension(ALL_EXTENSIONS.find(e => e.EXTENSION_NAME === n)).setRequired(true); if (o) e.setEncoderOptions(o); }
  fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, file); fs.writeFileSync(f, await io().writeBinary(doc)); say(file, (fs.statSync(f).size / 1024).toFixed(0) + ' KB', Object.entries(meshes).map(([n, m]) => n + ' ' + m.triangles).join(', '));
}

/* ===== MAKE ===== */
if (wants('wall')) { await wall(DRAFT ? 512 : 1024); if (!DRAFT) await wall(512); }
const files = [wants('heart') && ['heart.glb', 15800, DRAFT ? 1024 : 2048, false], wants('heart_lo') && ['heart_lo.glb', 3300, DRAFT ? 512 : 1024, true]].filter(Boolean);
if (files.length) {
  G0 = field(form, .4); setWindows(); const g = grow(); furnish(g); say('grown:', g.count, 'vessels,', g.candles.length, 'candles');
  const G = field((x, y, z) => { const d = G0.at(x, y, z); return Math.abs(d) < 1.6 ? d - relief(g, x, y, z, 0) : d - Math.sign(d) * .2; }, .32);
  for (const [file, count, S, lo] of files) { const m = thinned(G, count), map = unfold(m, S); if (!argv.includes('--unpainted')) await paint(g, G, m, map, S, lo); await writeAll(file, { heart: assemble(g, G, m, map, lo), ...Object.fromEntries([0, 1, 2, 3].map(k => ['artery' + k, artery(k, lo)])) }); }
}
