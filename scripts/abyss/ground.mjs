// The ground of The Hollow Heart: nine surfaces, each modelled as a real relief (cave scallops, gravestones, curled clay,
// bones laid in clay, run wax ...) and seen from straight above, with the grain of photo-scanned CC0 stone, clay and leather.
//   public/textures/abyss/g_<name>/c-<size>.webp   colour (sRGB), the shade of its own hollows folded in
//   public/textures/abyss/g_<name>/n-<size>.webp   normal x (R) and y (G, +y up), roughness (B); the shader makes its z
// Sizes 1024 and 512, seamless. floor.js lays them; it takes a texel's height from its light, so what lies high is pale here
// and what lies deep is dark.
//
//   node scripts/abyss/ground.mjs [name ...]           all of them without names; ABYSS_GROUND=<dir> writes elsewhere
//
// Downloads are kept where the plain's are (scripts/plain/surfaces.mjs). Heights and lengths are in metres.
import fs from 'node:fs';
import path from 'node:path';
import { rng, clamp, lerp, smooth, S, carve, put, noise as noise3 } from './kit.mjs';
const { sharp, REPO } = await import('../plain/tools.mjs'), { lay, fit, noise, W } = await import('../plain/surfaces.mjs');

const OUT = process.env.ABYSS_GROUND || path.join(REPO, 'public/textures/abyss'), N = W * W, TAU = Math.PI * 2;
// Metres a repeat (floor.js lays them so: each goes into 64 m a whole number of times).
export const SIZE = Object.freeze({ rock: 64 / 22, flags: 3.2, ash: 64 / 28, bone: 2, skin: 64 / 25, silt: 64 / 24, blood: 2, wax: 64 / 26, loam: 2 });

/* ---------------------------------------------------------------- pictures that repeat */
const wrap = v => v & W - 1, lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b, srgb = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const field = fn => { const o = new Float32Array(N); for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) o[i] = fn(i, x, y); return o; };
const mean = a => { let s = 0; for (const v of a) s += v; return s / a.length; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
function blur(a, r) {                                    // three box blurs; r in texels
  r = Math.max(1, Math.round(r)); const k = 1 / (2 * r + 1); let s = a;
  for (let pass = 0; pass < 3; pass++) for (const [step, line] of [[1, W], [W, 1]]) {
    const o = new Float32Array(N);
    for (let l = 0; l < W; l++) { const b = l * line; let t = 0; for (let q = -r; q <= r; q++) t += s[b + wrap(q) * step]; for (let q = 0; q < W; q++) { o[b + q * step] = t * k; t += s[b + wrap(q + r + 1) * step] - s[b + wrap(q - r) * step]; } }
    s = o;
  }
  return s;
}
// The ground broken into n x n cells, their borders bent by two fields (texels). -> near: how far into its cell (0 at the
// middle, 1 about at the border), edge: texels to the border, id: the cell's number; tall: cells longer than wide.
function cells(n, seed, { bend = null, by = 0, jitter = .8, tall = 1 } = {}) {
  const m = Math.max(1, Math.round(n / tall)), r = rng(seed), px = new Float32Array(n * m), py = new Float32Array(n * m); for (let k = 0; k < n * m; k++) { px[k] = .5 + (r() - .5) * jitter; py[k] = .5 + (r() - .5) * jitter; }
  const near = new Float32Array(N), edge = new Float32Array(N), id = new Uint16Array(N), sx = W / n, sy = W / m, R = n > 30 ? 1 : 2, K = (2 * R + 1) ** 2, cx = new Float32Array(K), cy = new Float32Array(K);   // (small cells: only the next neighbours)
  for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) {
    const u = x + (bend ? bend[0][i] * by : 0), v = y + (bend ? bend[1][i] * by : 0), a = Math.floor(u / sx), b = Math.floor(v / sy); let best = 1e9, k0 = 0, d2 = 1e9;
    for (let q = -R, k = 0; q <= R; q++) for (let p = -R; p <= R; p++, k++) { const i0 = a + p, j0 = b + q, o = ((j0 % m + m) % m) * n + (i0 % n + n) % n, dx = cx[k] = (i0 + px[o]) * sx - u, dy = cy[k] = (j0 + py[o]) * sy - v, d = dx * dx + dy * dy; if (d < best) { best = d; k0 = k; id[i] = o; } }
    for (let k = 0; k < K; k++) if (k !== k0) { const ex = cx[k] - cx[k0], ey = cy[k] - cy[k0], l = Math.sqrt(ex * ex + ey * ey), d = ((cx[k] + cx[k0]) * ex + (cy[k] + cy[k0]) * ey) / (2 * l); if (d < d2) d2 = d; }
    edge[i] = d2; near[i] = Math.sqrt(best) / (Math.sqrt(best) + d2);
  }
  return { near, edge, id, count: n * m };
}
// (the same field from somewhere else, for a second, unrelated one)
const noiseAt = (a, i, by) => a[wrap((i & W - 1) + by) + wrap((i >> 10) + by) * W];
const bends = (f, seed, oct = 4) => [noise(f, seed, oct), noise(f, seed + 50, oct)];

/* ---------------------------------------------------------------- a piece of ground in hand: h (metres), c (linear), r */
class Ground {
  constructor(size) { this.size = size; this.px = size / W; this.h = new Float32Array(N); this.c = new Float32Array(N * 3); this.r = new Float32Array(N).fill(.8); this.who = new Uint16Array(N); this.g = new Float32Array(N).fill(1); this.n = null; }
  paint(fn) { for (let i = 0; i < N; i++) { const v = fn(i, this.h[i]); this.c[i * 3] = v[0]; this.c[i * 3 + 1] = v[1]; this.c[i * 3 + 2] = v[2]; if (v[3] !== undefined) this.r[i] = v[3]; } return this; }
  // A photo's grain over it all: its light and dark (shade), its relief (bump). `fade`: a field, how much of it where.
  async grain(id, { repeat = 1, turn = 0, shade = .6, bump = .6, rough = 0, wide = 40, fade = null } = {}) {
    const a = await lay(id, { repeat, turn }), l = field(i => lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2])), b = blur(l, wide), rm = mean(a.r); if (!this.n) this.n = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const f = (fade ? fade[i] : 1) * this.g[i], k = clamp(l[i] / Math.max(1e-4, b[i]), .15, 4) ** (shade * f); for (let q = 0; q < 3; q++) this.c[i * 3 + q] *= k; this.n[i * 2] += a.n[i * 2] * bump * f; this.n[i * 2 + 1] += a.n[i * 2 + 1] * bump * f; this.r[i] = clamp(this.r[i] + (a.r[i] - rm) * rough * f, .04, 1); }
    return this;
  }
  // A mesh laid on it, seen from above: wherever it stands higher. look(t, z) -> colour and roughness; t: the mesh's own
  // number at that point (mesh.t, 0..1), z: metres above the ground there. grip: how much of the photo's grain it takes.
  lay(m, x, y, z, look, { who = 1, grip = 0 } = {}) {
    const k = 1 / this.px, P = m.p, T = m.t, h = this.h, c = this.c, x0 = x * k, y0 = y * k;
    for (let q = 0; q < m.i.length; q += 3) {
      const a = m.i[q], b = m.i[q + 1], d = m.i[q + 2], ax = x0 + P[a * 3] * k, ay = y0 + P[a * 3 + 2] * k, bx = x0 + P[b * 3] * k, by = y0 + P[b * 3 + 2] * k, dx = x0 + P[d * 3] * k, dy = y0 + P[d * 3 + 2] * k, area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax); if (Math.abs(area) < 1e-6) continue;
      const X0 = Math.ceil(Math.min(ax, bx, dx) - .5), X1 = Math.floor(Math.max(ax, bx, dx) - .5), Y0 = Math.ceil(Math.min(ay, by, dy) - .5), Y1 = Math.floor(Math.max(ay, by, dy) - .5);
      for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) {
        const u = i + .5, v = j + .5, wb = ((u - ax) * (dy - ay) - (v - ay) * (dx - ax)) / area, wd = ((bx - ax) * (v - ay) - (by - ay) * (u - ax)) / area, wa = 1 - wb - wd; if (wa < -1e-6 || wb < -1e-6 || wd < -1e-6) continue;
        const o = wrap(j) * W + wrap(i), top = z + P[a * 3 + 1] * wa + P[b * 3 + 1] * wb + P[d * 3 + 1] * wd; if (top <= h[o]) continue;
        const l = look(T ? T[a] * wa + T[b] * wb + T[d] * wd : 0, top - h[o], o); h[o] = top; c[o * 3] = l[0]; c[o * 3 + 1] = l[1]; c[o * 3 + 2] = l[2]; this.r[o] = l[3]; this.who[o] = who; this.g[o] = grip;
      }
    }
    return this;
  }
  // A round strand through points [[x, y, z, radius], ...] (z: its middle's height).
  strand(points, look, { who = 1, grip = 0 } = {}) {
    const k = 1 / this.px, h = this.h, c = this.c; let run = 0;
    for (let q = 1; q < points.length; q++) {
      const a = points[q - 1], b = points[q], ax = a[0] * k, ay = a[1] * k, ex = b[0] * k - ax, ey = b[1] * k - ay, ll = ex * ex + ey * ey || 1e-9, l = Math.sqrt(ll), R = Math.max(a[3], b[3]) * k + 1;
      for (let j = Math.floor(Math.min(ay, ay + ey) - R); j <= Math.max(ay, ay + ey) + R; j++) for (let i = Math.floor(Math.min(ax, ax + ex) - R); i <= Math.max(ax, ax + ex) + R; i++) {
        const u = i + .5 - ax, v = j + .5 - ay, t = clamp((u * ex + v * ey) / ll), d = Math.hypot(u - ex * t, v - ey * t) * this.px, r = lerp(a[3], b[3], t); if (d >= r) continue;
        const o = wrap(j) * W + wrap(i), top = lerp(a[2], b[2], t) + Math.sqrt(r * r - d * d); if (top <= h[o]) continue;
        const side = (u * ey - v * ex) / l * this.px / r, s = look(run + t * l * this.px, side, o); h[o] = top; c[o * 3] = s[0]; c[o * 3 + 1] = s[1]; c[o * 3 + 2] = s[2]; this.r[o] = s[3]; this.who[o] = who; this.g[o] = grip;
      }
      run += l * this.px;
    }
    return this;
  }
  // How open to the sky each texel lies (0..1), by the horizon in eight directions, `reach` metres round.
  open(reach = .12) {
    const o = new Float32Array(N), R = reach / this.px, steps = []; for (let s = 1.5; s < R; s *= 1.7) steps.push(s);
    for (let k = 0; k < 8; k++) {
      const a = (k + .5) / 8 * TAU, off = steps.map(s => [Math.round(Math.cos(a) * s), Math.round(Math.sin(a) * s)]).map(([x, y]) => [x, y, 1 / (Math.hypot(x, y) * this.px)]);
      for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) { let top = 0; const z = this.h[i]; for (const [dx, dy, d] of off) { const t = (this.h[wrap(y + dy) * W + wrap(x + dx)] - z) * d; if (t > top) top = t; } o[i] += (1 - top / Math.sqrt(1 + top * top)) / 8; }
    }
    return o;
  }
  // Shade in the hollows, the mean colour wanted, and the files. want: linear mean colour; pull: how much of the drift in
  // hue between texels stays (1 all); dark: the power of the hollows' shade; contrast: of light and dark over the whole.
  async write(name, { want, dark = 1, reach = .12, contrast = 1, bump = 1, q = [72, 66], relief = .3, colour = .1, flat = 0 } = {}) {
    const o = this.open(reach), { h, c } = this, sl = new Float32Array(N * 2), k = .5 / this.px * bump, l = new Float32Array(N);
    for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) {
      let sx = (h[y * W + wrap(x - 1)] - h[y * W + wrap(x + 1)]) * k, sy = (h[wrap(y + 1) * W + x] - h[wrap(y - 1) * W + x]) * k; if (this.n) { sx += this.n[i * 2]; sy += this.n[i * 2 + 1]; }
      const d = Math.sqrt(sx * sx + sy * sy), s = 1 / Math.sqrt(1 + d * d); sl[i * 2] = clamp(sx * s, -.95, .95); sl[i * 2 + 1] = clamp(sy * s, -.95, .95);
      const a = o[i] ** dark; for (let j = 0; j < 3; j++) c[i * 3 + j] *= a; l[i] = lum(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
    }
    const m = mean(l); if (flat) { const b = blur(l, .12 / this.px); for (let i = 0; i < N; i++) { const g = (m / Math.max(1e-5, b[i])) ** flat; for (let j = 0; j < 3; j++) c[i * 3 + j] *= g; l[i] *= g; } }
    if (contrast !== 1) for (let i = 0; i < N; i++) { const g = (Math.max(l[i], m * .02) / m) ** (contrast - 1); for (let j = 0; j < 3; j++) c[i * 3 + j] *= g; }
    for (let turn = 0; turn < 5; turn++) for (let j = 0; j < 3; j++) { let s = 0; for (let i = j; i < N * 3; i += 3) s += c[i]; const g = want[j] / (s / N); for (let i = j; i < N * 3; i += 3) c[i] = Math.min(.74, c[i] * g); }
    const soft = (a, n, by) => { const t = new Float32Array(a.length); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let j = 0; j < n; j++) { const at = (p, r) => a[(wrap(y + r) * W + wrap(x + p)) * n + j], v = at(0, 0); t[(y * W + x) * n + j] = lerp(v, (v * 4 + (at(-1, 0) + at(1, 0) + at(0, -1) + at(0, 1)) * 2 + at(-1, -1) + at(1, -1) + at(-1, 1) + at(1, 1)) / 16, by); } return t; };
    const cc = colour ? soft(c, 3, colour) : c, nn = soft(sl, 2, relief), rr = soft(this.r, 1, .8), C = Buffer.alloc(N * 3), M = Buffer.alloc(N * 3), dir = path.join(OUT, 'g_' + name), kb = []; fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < N; i++) { for (let j = 0; j < 3; j++) C[i * 3 + j] = clamp(Math.round(srgb(cc[i * 3 + j])), 0, 255); M[i * 3] = Math.round((nn[i * 2] + 1) * 127.5); M[i * 3 + 1] = Math.round((nn[i * 2 + 1] + 1) * 127.5); M[i * 3 + 2] = Math.round(clamp(rr[i], .03, 1) * 255); }
    for (const size of [W, 512]) for (const [f, b, w] of [['c', C, q[0]], ['n', M, q[1]]]) {
      const d = size === W ? b : Buffer.from(await fit(await sharp(b, { raw: { width: W, height: W, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer(), size, size)), file = path.join(dir, `${f}-${size}.webp`), tmp = file + '.' + process.pid;
      await sharp(d, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: size === W ? w : w + 6, smartSubsample: true, effort: 5 }).toFile(tmp); fs.renameSync(tmp, file); kb.push(Math.round(fs.statSync(file).size / 1024));
    }
    let s2 = 0; for (let i = 0; i < N; i++) s2 += Math.hypot(sl[i * 2], sl[i * 2 + 1]);
    console.log(('g_' + name).padEnd(9), 'mean', [0, 1, 2].map(j => { let s = 0; for (let i = j; i < N * 3; i += 3) s += c[i]; return (s / N).toFixed(3); }).join(' '), '| slope', (s2 / N).toFixed(2), '| KB', kb.join(' '));
  }
}

/* ---------------------------------------------------------------- gravestones underfoot */
// Slabs of many sizes that fill a square of U x U units and its repeats. Laid at random, then a few lifted and laid again,
// over and over, whenever that is better: no four corners meet (that would draw a cross), no joint runs far, few slivers.
// Only at the edge the joint is straight: the shader lays the square in courses, each pushed along (public/abyss/floor.js).
function paving(U, r) {
  const BIG = [[3, 6], [4, 6], [3, 5], [4, 7], [6, 3], [6, 4], [5, 3], [7, 4]], SMALL = [[2, 3], [3, 2], [3, 3], [2, 4], [4, 2], [4, 3], [3, 4], [2, 2]], LAST = [[1, 3], [3, 1], [1, 2], [2, 1], [1, 1]], shuffled = l => l.map(v => [r(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const own = new Int32Array(U * U), at = (x, y) => (y + U) % U * U + (x + U) % U, each = (s, fn) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) fn(at(s.x + i, s.y + j)); }; let best = [], most = -1e9, id = 0;
  for (let turn = 0; turn < 6000; turn++) {
    const cx = Math.floor(r() * U), cy = Math.floor(r() * U), wide = 2 + Math.floor(r() * 5), list = best.filter(s => { let hit = false; each(s, c => { if ((c % U - cx + U) % U < wide && (Math.floor(c / U) - cy + U) % U < wide) hit = true; }); return !hit; }); own.fill(0); for (const s of list) each(s, c => { own[c] = s.id; });
    for (let c = 0; c < U * U; c++) if (!own[c]) for (const [w, h] of [...(r() < .75 ? shuffled(BIG) : []), ...shuffled(SMALL), ...LAST]) { const s = { x: c % U, y: Math.floor(c / U), w, h, id: id + 1 }; let free = s.y + h <= U; each(s, q => { if (own[q]) free = false; }); if (!free) continue; id++; each(s, q => { own[q] = id; }); list.push(s); break; }
    let score = 0; for (const s of list) score += Math.min(s.w, s.h) > 2 && Math.max(s.w, s.h) > 4 ? 5 : s.w * s.h < 3 ? -9 : Math.min(s.w, s.h) < 2 ? -5 : s.w * s.h < 6 ? -1.5 : 0;
    for (let a = 0; a < U; a++) { let p = 0, q = 0; for (let b = 0; b < U * 2; b++) { p = own[at(a, b)] !== own[at(a - 1, b)] ? p + 1 : 0; q = own[at(b, a)] !== own[at(b, a - 1)] ? q + 1 : 0; if (p > 8) score -= 3; if (q > 8) score -= 3; if (b < U && new Set([own[at(a, b)], own[at(a - 1, b)], own[at(a, b - 1)], own[at(a - 1, b - 1)]]).size === 4) score -= 40; } }
    if (score >= most) { most = score; best = list; }
  }
  return best;
}
// What was carved in their heads: (x, y) in half widths of the stone, y toward its top -> how high it stands (0..1), below 0 cut in.
const disc = (x, y, r) => Math.hypot(x, y) - r, limb = (x, y, ax, ay, bx, by, ra, rb = ra) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - ax - dx * t, y - ay - dy * t) - lerp(ra, rb, t); }, swell = (d, w = .09) => d < 0 ? Math.sqrt(1 - (1 - Math.min(1, -d / w)) ** 2) : 0;
const plume = (x, y, from, tip) => { let t = 0; for (let k = 0; k < 5; k++) t = Math.max(t, swell(limb(x, y, from, .02 - k * .04, tip - k * .09, .30 - k * .15, .05, .075), .06) * (1 - k * .09)); return t; };
const SIGNS = {
  skull(x, y) { x = Math.abs(x); const head = Math.min(disc(x, y - .06, .27), Math.max(x - .15, Math.abs(y + .22) - .12)), hole = Math.min(disc(x - .115, y - .02, .082), limb(x, y, 0, -.10, 0, -.14, .03, .045)); return hole < 0 ? -.7 : head < 0 ? swell(head, .16) * (y < -.2 && Math.abs((x * 17) % 1 - .5) < .16 ? .55 : 1) : plume(x, y, .30, .80) * .8; },
  glass(x, y) { const a = Math.abs(y), b = Math.abs(x), bulb = Math.max(b - .05 - .24 * smooth(.02, .36, a), a - .40), plate = Math.max(b - .33, Math.abs(a - .43) - .045), post = Math.max(Math.abs(b - .29) - .03, a - .43); return Math.max(swell(bulb, .14), swell(Math.min(plate, post), .04) * .8); },
  wreath(x, y) { const a = Math.atan2(y, x), d = Math.hypot(x, y); return Math.max(swell(Math.abs(d - .46 - .035 * Math.sin(a * 13)) - .10 * (.7 + .3 * Math.sin(a * 26 + (d > .46 ? 1.6 : 0))), .07), swell(disc(x, y, .17), .12) * .6); },
  eye(x, y) { const lid = Math.max(disc(x, y + .30, .52), disc(x, y - .30, .52)), ball = disc(x, y, .15), a = Math.atan2(y, x), d = Math.hypot(x, y), ray = d > .50 && d < .76 ? smooth(.10, .5, Math.cos(a * 15)) * .6 : 0; return disc(x, y, .06) < 0 ? -.6 : ball < 0 ? swell(ball, .1) : lid < 0 ? (lid > -.045 ? .85 : .25) : ray; },
  hand(x, y) { let t = swell(limb(x, y, 0, -.30, 0, -.08, .17, .20), .10); [[-.15, .26, .052], [-.05, .37, .056], [.055, .35, .055], [.15, .25, .048]].forEach(([fx, fy, w]) => { t = Math.max(t, swell(limb(x, y, fx * .85, -.02, fx * 1.25, fy, w, w * .85), .05)); }); return Math.max(t, swell(limb(x, y, .15, -.18, .34, .04, .06, .045), .05), swell(Math.max(Math.abs(x) - .21, Math.abs(y + .50) - .06), .04) * .8); },
  urn(x, y) { const b = Math.abs(x), w = y > .34 ? 0 : y > .27 ? .12 : y > .20 ? .05 + (.27 - y) * 2 : y > -.18 ? .25 * Math.sqrt(Math.max(0, 1 - ((y - .10) / .32) ** 2)) + .04 : y > -.32 ? .06 : y > -.40 ? .18 : 0, d = w ? b - w : 1; return Math.max(swell(d, .16), swell(Math.abs(Math.hypot(b - .27, y - .10) - .085) - .025, .03) * .7, swell(disc(x, y - .40, .055), .05)); }
};

/* ---------------------------------------------------------------- bones, life-size, lying as they fall */
// Each with a number at every corner (t): how brown and spongy it is there, 0 smooth ivory.
function bones() {
  const { limb: L, sphere, ellipsoid, blend, cut, carve: hollow, rough, box: block, both } = S, r = rng(97), out = {};
  const make = (name, f, a, b, cell, t = () => 0) => { const m = carve(f, a, b, cell); m.t = Float32Array.from({ length: m.p.length / 3 }, (_, v) => clamp(t(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]) + .2 * noise3(m.p[v * 3] * 90, m.p[v * 3 + 1] * 90, m.p[v * 3 + 2] * 90, 5))); out[name] = m; };
  // the shaft of a long bone: one end its joint, the other broken, hollow
  [[.10, .0115, .019], [.075, .0095, .0155], [.12, .010, .0165]].forEach(([l, w, k], q) => { const f = blend(.012, L([-l, 0, 0], [l * .8, .004, .004], w * .92, w), sphere(k * .92, [l * .92, .002, -k * .62]), sphere(k, [l * .95, 0, k * .62])), end = (x, y, z) => x + l * .72 + .014 * noise3(y * 70, z * 70, q, 3) - y * .8; make('shaft_' + 'abc'[q], (x, y, z) => Math.max(hollow(.003, f, L([-l * 1.2, 0, 0], [-l * .2, 0, 0], w * .55))(x, y, z), -end(x, y, z)), [-l * .95, -.03, -.045], [l * 1.2, .03, .045], .0030, x => smooth(l * .7, l * 1.1, x) * .5 + smooth(-l * .6, -l * .75, x) * .6); });
  // ribs: flat in section, a head at one end, the other snapped
  [[.115, 1.9], [.085, 2.3]].forEach(([R, turn], q) => { const p = k => { const a = k / 9 * turn; return [Math.sin(a) * R, .006 * Math.sin(a * 1.6), (Math.cos(a) - .55) * R]; }, f = blend(.004, ...Array.from({ length: 9 }, (_, k) => L(p(k), p(k + 1), .0068 - k * .00022)), sphere(.0098, p(0))); make('rib_' + 'ab'[q], (x, y, z) => f(x, y * 1.35, z), [-.03, -.022, -R * 1.65], [R * 1.12, .024, R * .62], .0028, (x, y, z) => smooth(.03, .0, Math.hypot(x - p(0)[0], z - p(0)[2])) * .5 + smooth(.03, .0, Math.hypot(x - p(9)[0], z - p(9)[2])) * .7); });
  // a joint of the spine: its drum, the arch behind, a spine and two wings
  [[1, 1], [1.15, .8]].forEach(([w, tail], q) => { const f = blend(.005, S.cylinder(.0215 * w, -.012, .012, [0, 0], .004), L([.013, .002, -.018], [.020, .004, -.033], .0068), L([-.013, .002, -.018], [-.020, .004, -.033], .0068), L([.020, .004, -.033], [0, .006, -.044], .0062), L([-.020, .004, -.033], [0, .006, -.044], .0062), L([0, .006, -.044], [0, -.004, -.044 - .036 * tail], .0056, .0076), L([.019, .004, -.031], [.047, .008, -.040], .0058, .0068), L([-.019, .004, -.031], [-.047, .008, -.040], .0058, .0068)); make('vertebra_' + 'ab'[q], hollow(.004, f, ellipsoid([.015 * w, .006, .015 * w], [0, .0145, 0]), sphere(.010, [0, .003, -.030])), [-.06, -.024, -.096], [.06, .026, .032], .0027, (x, y, z) => Math.hypot(x, z) < .018 ? .55 : 0); });
  [[.020, .0050], [.0145, .0056]].forEach(([l, w], q) => make('finger_' + 'ab'[q], blend(.004, L([-l, 0, 0], [l, .001, 0], w, w * .8), ellipsoid([w * 1.1, w * 1.15, w * 1.7], [-l, 0, 0]), sphere(w * 1.1, [l, 0, w * .5]), sphere(w * 1.1, [l, 0, -w * .5])), [-l * 1.6, -.010, -.014], [l * 1.6, .010, .014], .0019, x => smooth(l * .7, l * 1.1, Math.abs(x)) * .5));
  make('knuckle', rough(ellipsoid([.011, .008, .009]), .0035, .010, 7), [-.017, -.014, -.016], [.017, .014, .016], .0019, () => .3);
  // teeth, some of beasts
  make('molar', blend(.003, block([.009, .006, .0075], [0, 0, 0], .004), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => sphere(.0040, [a * .0052, .0052, b * .0042])), L([-.004, -.004, 0], [-.008, -.022, .001], .0052, .0016), L([.004, -.004, 0], [.007, -.021, -.001], .0050, .0016)), [-.015, -.026, -.013], [.015, .013, .013], .0019, (x, y) => smooth(-.003, -.010, y) * .7);
  make('fang', blend(.003, L([0, 0, 0], [.020, .003, .003], .0070, .0074), L([.020, .003, .003], [.038, .003, .011], .0070, .0046), L([.038, .003, .011], [.050, .002, .022], .0044, .0008)), [-.010, -.010, -.010], [.054, .013, .027], .0021, x => smooth(.018, .006, x) * .8);
  make('peg', blend(.002, L([0, 0, 0], [.013, .001, 0], .0032, .0048), block([.006, .0034, .0052], [.017, .001, 0], .003)), [-.006, -.008, -.009], [.026, .010, .009], .0018, x => smooth(.012, .004, x) * .7);
  // half a jaw with what teeth it kept
  { const at = k => [-.045 + k * .0125, .010, -.012 + .0011 * (k - 3) ** 2], teeth = [0, 1, 2, 4, 5, 7].map(k => { const [x, y, z] = at(k); return block([.0048, .0058, .0048], [x, y + .004, z], .003); }), f = blend(.006, L([-.05, 0, 0], [.0, -.002, -.014], .0095, .0100), L([0, -.002, -.014], [.05, 0, .004], .0100, .0092), L([-.05, 0, 0], [-.078, .006, .020], .0092, .0080), L([-.078, .006, .020], [-.086, .008, .036], .0078, .0088)); make('jaw', blend(.0014, f, ...teeth), [-.102, -.020, -.034], [.068, .026, .052], .0028, (x, y) => y > .009 ? 0 : .3); }
  // shards of a skull: a bowl's piece, its edge toothed where the seam was
  [11, 23].forEach((seed, q) => { const bowl = S.shell(sphere(.078, [0, -.070, 0]), .0034), rim = (x, y, z) => Math.hypot(x, z * 1.2) - .040 - .017 * noise3(Math.atan2(z, x) * 1.4 + 9, 0, 0, seed) - .005 * noise3(x * 130, z * 130, 1, seed); make('shard_' + 'ab'[q], both(bowl, rim), [-.066, -.050, -.056], [.066, .016, .056], .0029, (x, y, z) => smooth(-.012, 0, rim(x, y, z)) * .6); });
  [1, 2, 3].forEach(k => { const l = .010 + k * .005; make('chip_' + 'abc'[k - 1], rough(cut(block([l, .0042, .0050 + k * .0008], [0, 0, 0], .0018), S.plane([-.8, .1, .6 - k * .3], .3), L([-l, .006, 0], [l, .006, .002], .0032)), .0040, .011, 30 + k), [-l * 1.5, -.011, -.014], [l * 1.5, .011, .014], .0021, () => .15 + .15 * k); });
  return out;
}

/* ---------------------------------------------------------------- the nine */
export const LAYERS = {
  // Bare cave floor: rock the water went over for ten thousand years, scooped in shallow dishes with keen edges between, a
  // few cracks, lime where drops fall.
  async rock() {
    const g = new Ground(SIZE.rock), P = g.px, b1 = bends(5, 11), big = cells(11, 3, { bend: b1, by: 46, tall: 1.35 }), little = cells(27, 5, { bend: bends(9, 21), by: 26, tall: 1.25 }), swell = noise(2, 31, 3), mix = noise(4, 37, 4), fine = noise(40, 41, 4), rough = noise(12, 43, 5);
    const rift = cells(4, 9, { bend: bends(6, 51, 5), by: 70 }), where = noise(3, 57, 3), vein = noise(4, 61, 6), pit = cells(60, 13, { jitter: 1 }), pits = noise(5, 63, 3);
    const crack = field(i => smooth(4.2, .4, rift.edge[i]) * smooth(-.05, .2, where[i])), line = blur(crack, 1);
    const dish = blur(field(i => { const a = big.near[i], b = little.near[i], k = smooth(-.25, .3, mix[i]); return a * a * .034 * (1 - k * .45) + b * b * .013 * (.35 + k); }), 1.5);
    const hole = field(i => smooth(.62, .2, pit.near[i]) * smooth(.3, .6, pits[i]) * (pit.id[i] % 3 ? 0 : 1));
    for (let i = 0; i < N; i++) g.h[i] = swell[i] * .03 + dish[i] + rough[i] * .0035 + fine[i] * .0009 - line[i] * .016 - hole[i] * .008;
    const low = blur(g.h, .05 / P), drip = field(i => smooth(.035, 0, Math.abs(vein[i] - .1)) * smooth(-.1, .5, noiseAt(where, i, 311)));
    g.paint((i, h) => {
      const up = smooth(-.008, .01, h - low[i]), t = big.id[i] * .618 % 1; let c = mix3([.026, .031, .034], [.060, .066, .066], up * .8 + rough[i] * .25); c = mix3(c, [.052, .047, .040], smooth(.1, .7, mix[i]) * .5);
      c = mix3(c, [.135, .135, .118], drip[i] * .55 * (.4 + up)); const k = (.9 + t * .2) * (1 - .55 * line[i]); return [c[0] * k, c[1] * k, c[2] * k, clamp(.36 + .3 * up + rough[i] * .16 + .2 * drip[i], .12, .9)];
    });
    await g.grain('acg:Rock035', { shade: .5, bump: .42, rough: .35 });
    return g.write('rock', { want: [.045, .050, .052], dark: 1.1, reach: .1, bump: 1.15, flat: .45, q: [74, 60], relief: .5 });
  },
  // Cave clay that dried: plates curled up at their rims, some with a second skin peeling, black damp in the cracks.
  async silt() {
    const g = new Ground(SIZE.silt), P = g.px, b = bends(7, 71, 5), plate = cells(9, 73, { bend: b, by: 30, jitter: .95 }), part = cells(19, 77, { bend: b, by: 30, jitter: .95 }), swell = noise(2, 79, 3), wide = noise(5, 81, 3), fine = noise(34, 83, 4), damp = noise(3, 85, 4), dust = noise(9, 87, 5), dot = cells(70, 89, { jitter: 1 });
    const r = rng(17), own = Array.from({ length: plate.count }, () => ({ z: r.range(-.004, .005), x: r.range(-.05, .05), y: r.range(-.05, .05), curl: r.range(.4, 1.5), peel: r() < .3, k: r.range(.86, 1.12) })), small = Array.from({ length: part.count }, () => ({ z: r.range(-.003, .003), split: r() < .62, k: r.range(.93, 1.06) }));
    const deep = new Float32Array(N), tone = new Float32Array(N);
    for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) {
      const p = own[plate.id[i]], q = small[part.id[i]], w = .0035 + .004 * smooth(-.4, .5, wide[i]), e = plate.edge[i] * P - w, f = q.split ? part.edge[i] * P - w * .45 : 9, d = Math.min(e, f + .001);
      const rim = Math.exp(-Math.max(e, 0) / .022) * .013 * p.curl + (q.split ? Math.exp(-Math.max(f, 0) / .012) * .0045 : 0);
      const skin = p.peel ? smooth(.0, .004, e - .034 - dust[i] * .02) : 1;           // (its upper skin has gone from the rim)
      const cut = smooth(.0025, -.0025, d); deep[i] = cut; tone[i] = p.k * q.k * (skin < .5 ? .82 : 1);
      g.h[i] = swell[i] * .014 + p.z + q.z + rim + (skin - 1) * .004 + fine[i] * .0007 - smooth(.4, .1, dot.near[i]) * (dot.id[i] % 5 ? 0 : .003) - cut * .034;
    }
    g.paint((i) => { const c = mix3([.235, .215, .178], [.150, .134, .108], smooth(-.1, .6, damp[i]) * .8), k = tone[i] * (1 + dust[i] * .16) * (1 - .8 * deep[i]); return [c[0] * k, c[1] * k, c[2] * k, clamp(.86 - .16 * smooth(0, .6, damp[i]) - .25 * deep[i])]; });
    await g.grain('acg:Ground026', { shade: .8, bump: .5, rough: .5, wide: 30 });
    return g.write('silt', { want: [.200, .185, .155], dark: 1.15, reach: .06, flat: .3, q: [74, 62], relief: .4 });
  },
  // Wax that ran for centuries: tongue over tongue, thick at their tips, with wicks drowned in it and candle ends worn to rings.
  async wax() {
    const g = new Ground(SIZE.wax), P = g.px, r = rng(29), wob = noise(12, 91, 3), swell = noise(3, 93, 4), dirt = noise(5, 95, 5), fine = noise(26, 97, 3), way = noise(2, 99, 2), tone = new Float32Array(N).fill(.5), lip = new Float32Array(N), soot = new Float32Array(N);
    for (let i = 0; i < N; i++) g.h[i] = swell[i] * .02;
    let level = blur(g.h, .03 / P);
    // balls: [x, y, radius, thickness] along the run, melted into one another
    const pour = (balls, edge, k, melt = .03) => {
      const x0 = Math.min(...balls.map(b => b[0] - b[2])) - .03, x1 = Math.max(...balls.map(b => b[0] + b[2])) + .03, y0 = Math.min(...balls.map(b => b[1] - b[2])) - .03, y1 = Math.max(...balls.map(b => b[1] + b[2])) + .03;
      for (let j = Math.floor(y0 / P); j < y1 / P; j++) for (let i = Math.floor(x0 / P); i < x1 / P; i++) {
        const o = wrap(j) * W + wrap(i); let d = 1e9, thick = 0; for (const [bx, by, br, bt] of balls) { const v = Math.hypot(i * P - bx, j * P - by) - br, h = d > 1e8 ? 0 : clamp(.5 + .5 * (v - d) / melt); d = d > 1e8 ? v : lerp(v, d, h) - melt * h * (1 - h); thick = lerp(bt, thick, h); }
        d += wob[o] * .010; if (d >= 0) continue; const e = Math.min(1, -d / edge), top = lerp(g.h[o], level[o], .6) + thick * (Math.sqrt(1 - (1 - e) ** 2) + .5 * smooth(0, .07, -d)); if (top <= g.h[o]) continue;
        g.h[o] = top; tone[o] = lerp(tone[o], k, .75); lip[o] = 1 - smooth(0, 1, e); soot[o] *= .25;
      }
    };
    const count = 520;
    for (let n = 0; n < count; n++) {
      if (n % 26 === 0) level = blur(g.h, .035 / P); const big = 1 - n / count, balls = []; let x = r() * g.size, y = r() * g.size; const len = r.range(.10, .5) * (.45 + big * .8), R = r.range(.016, .05) * (.6 + big), steps = Math.max(3, Math.ceil(len / (R * .8))), thick = r.range(.004, .0095) * (.7 + big * .5), lean = r.range(-.35, .35);
      for (let q = 0; q <= steps; q++) { const t = q / steps, a = 1.1 + way[wrap(Math.round(y / P)) * W + wrap(Math.round(x / P))] * 2.4 + lean + Math.sin(q * .9 + n) * .22; balls.push([x, y, R * (.5 + .5 * t + .45 * smooth(.6, 1, t)), thick * (.35 + .5 * t + .5 * smooth(.6, 1, t))]); x += Math.cos(a) * len / steps; y += Math.sin(a) * len / steps; }
      pour(balls, Math.min(R * .7, r.range(.012, .022)), r());
    }
    for (let n = 0; n < 90; n++) pour([[r() * g.size, r() * g.size, r.range(.004, .012), r.range(.003, .005)]], .008, r());         // drops
    const ends = []; for (let n = 0; n < 15; n++) ends.push([r() * g.size, r() * g.size, r.range(.018, .034), r.range(.002, .014), r()]);
    level = blur(g.h, .02 / P);
    for (const [x, y, R, tall, k] of ends) for (let j = -Math.ceil(R * 2.8 / P); j <= R * 2.8 / P; j++) for (let i = -Math.ceil(R * 2.8 / P); i <= R * 2.8 / P; i++) {
      const o = wrap(Math.round(y / P) + j) * W + wrap(Math.round(x / P) + i), d = Math.hypot(i, j) * P + wob[o] * .006; soot[o] = Math.max(soot[o], smooth(R * 2.6, R * .1, d) * k * .8);
      if (d > R * 1.6) continue; const ring = Math.exp(-(((d - R * .85) / (R * .3)) ** 2)), cup = smooth(R * .95, R * .4, d); g.h[o] = lerp(g.h[o], level[o] + tall, smooth(R * 1.6, R * .8, d)) + ring * .003 - cup * .006 * (.4 + k); tone[o] = lerp(tone[o], k, .5);
    }
    const crease = blur(g.h, .012 / P);
    g.paint((i, h) => {
      const low = smooth(0, -.005, h - crease[i]), t = tone[i]; let c = mix3([.52, .45, .305], [.44, .345, .195], smooth(.2, 1, t)); c = mix3(c, [.40, .27, .12], lip[i] * .4); c = mix3(c, [.20, .145, .085], clamp(low * .45 + smooth(.1, .9, dirt[i]) * .4)); c = mix3(c, [.035, .031, .028], soot[i] * (.5 + .4 * smooth(-.3, .4, dirt[i])));
      return [...c, clamp(.33 + .2 * smooth(-.2, .6, dirt[i]) + .2 * low + .08 * fine[i] + soot[i] * .2)];
    });
    for (const [x, y] of ends) {
      const o = wrap(Math.round(y / P)) * W + wrap(Math.round(x / P)), a = r() * TAU, l = r.range(.012, .028), z = g.h[o], pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6, bend = a + t * r.range(.2, .7); pts.push([x + Math.cos(bend) * l * t, y + Math.sin(bend) * l * t, z + .004 * Math.sin(t * 3), .0036 * (1 - t * .3)]); }
      g.strand(pts, () => [.018, .015, .013, .95]);
    }
    return g.write('wax', { want: [.42, .345, .215], dark: .55, reach: .05, bump: 1.35, flat: .4, q: [80, 74], relief: .1 });
  },
  // Black soil between the feet of the great roots: crumbs and clods, and over and under them a felt of roots, forked as roots are.
  async loam() {
    const g = new Ground(SIZE.loam), P = g.px, r = rng(41), swell = noise(3, 101, 4), rough = noise(14, 103, 5), clod = cells(24, 105, { bend: bends(12, 107), by: 14, jitter: 1 }), crumb = cells(64, 109, { bend: bends(30, 117, 2), by: 5, jitter: 1 }), damp = noise(4, 111, 4);
    for (let i = 0; i < N; i++) { const a = clod.near[i], b = crumb.near[i], k = clod.id[i] * .618 % 1, q = crumb.id[i] * .618 % 1; g.h[i] = swell[i] * .016 + rough[i] * .007 + (1 - a * a) * .022 * k * k + (1 - b * b) * .010 * q * q; }
    const top = g.h.slice(), grain = new Float32Array(N); for (let i = 0; i < N; i++) grain[i] = .5 + .9 * (crumb.id[i] * .37 % 1);
    g.paint((i) => { const k = grain[i] * (1 + .4 * rough[i]), c = mix3([.028, .021, .015], [.014, .0115, .010], smooth(-.2, .5, damp[i])); return [c[0] * k, c[1] * k, c[2] * k, clamp(.84 - .3 * smooth(0, .6, damp[i]))]; });
    const at = (x, y) => wrap(Math.round(y / P)) * W + wrap(Math.round(x / P)), COL = [[.075, .057, .038], [.055, .040, .027], [.115, .092, .063], [.045, .033, .024]];
    // A root and what forks off it: r0 its radius, len its length; it wanders about its heading, dives and comes up again.
    const root = (x, y, z0, a, len, r0, col) => {
      const step = Math.max(.007, Math.min(.03, r0 * 1.6)), n = Math.ceil(len / step), pts = [], w1 = r.range(.10, .28), w2 = r.range(.02, .07), p1 = r() * 9, p2 = r() * 9, sag = r.range(.4, 1.5), k = r.range(.75, 1.3), knot = r.range(.02, .05); let drift = 0;
      for (let q = 0; q <= n; q++) {
        const s = q * step, t = q / n, R = Math.max(.0011, r0 * (1 - .78 * t) * (1 + .16 * Math.sin(s / knot + p1) * Math.sin(s / knot * .37 + p2))), o = at(x, y), deep = Math.sin(s / (.05 + r0 * 22) + p1) * r0 * sag - r0 * 3.4 * smooth(.8, 1, t); pts.push([x, y, lerp(z0, top[o] + r0 * .25, smooth(0, .02 + r0 * 9, s)) + deep, R]);
        drift = clamp(drift + r.range(-.09, .09), -.5, .5); const h = a + drift + .5 * Math.sin(s / w1 + p1) + .28 * Math.sin(s / w2 + p2); x += Math.cos(h) * step; y += Math.sin(h) * step;
      }
      g.strand(pts, (s, side, o) => { const v = k * (.82 + .16 * Math.sin(s * 210 + p1) * Math.sin(s * 77) + .3 * rough[o]) * (1 - .5 * side * side); return [col[0] * v, col[1] * v, col[2] * v, .8]; }, { grip: .5 });
      if (r0 > .0021) { const forks = Math.floor(len / (.02 + r0 * 7)); for (let f = 0; f < forks; f++) { const q = 1 + Math.floor(r() * (n - 1)), [fx, fy, fz, fr] = pts[q], h = Math.atan2(pts[q][1] - pts[q - 1][1], pts[q][0] - pts[q - 1][0]); root(fx, fy, fz, h + (r() < .5 ? -1 : 1) * r.range(.35, 1.05), len * r.range(.18, .5), Math.max(.0012, fr * r.range(.25, .6)), col); } }
    };
    for (let n = 0; n < 900; n++) root(r() * g.size, r() * g.size, -.01, r() * TAU, r.range(.1, .4), r.range(.0011, .002), r.pick(COL));
    for (let n = 0; n < 46; n++) root(r() * g.size, r() * g.size, -.01, .5 + r.range(-1.1, 1.1) + (r() < .5 ? Math.PI : 0), r.range(.3, .8), r.range(.0026, .0048), r.pick(COL));
    for (let n = 0; n < 9; n++) root(r() * g.size, n / 9 * g.size, -.045, .5 + r.range(-.7, .7) + (n & 1 ? Math.PI : 0), r.range(1, 2.1), r.range(.009, .016), r.pick(COL.slice(0, 2)));
    await g.grain('acg:Ground084', { shade: .5, bump: .45, rough: .3 });
    return g.write('loam', { want: [.028, .022, .017], dark: 1.2, reach: .05, bump: .85, flat: .45, q: [68, 55], relief: .5, colour: .3 });
  },
  // Living ground: hide with old folds, creased between, pored, and the vessels standing out under it.
  async skin() {
    const g = new Ground(SIZE.skin), P = g.px, r = rng(53), b = bends(4, 121, 4), fold = cells(7, 123, { bend: b, by: 90, tall: .45, jitter: 1 }), crease = cells(24, 127, { bend: bends(7, 125, 4), by: 34, tall: .7, jitter: 1 }), net = cells(74, 129, { bend: bends(16, 131, 3), by: 12, jitter: 1 }), swell = noise(3, 133, 3), wide = noise(5, 135, 4), pale = noise(4, 137, 5), sore = noise(6, 139, 5), pore = cells(52, 141, { jitter: 1 }), loose = noise(3, 143, 2);
    // The vessels are laid on a sheet of their own and seen through the skin.
    const v = new Ground(SIZE.skin), look = () => [0, 0, 0, 1], vessel = (x, y, a, len, R, depth) => {
      const step = .012, n = Math.ceil(len / step), pts = [], p1 = r() * 9, w = r.range(.05, .12); let drift = 0;
      for (let q = 0; q <= n; q++) { const s = q * step; pts.push([x, y, 0, Math.max(.0028, R * (1 - .7 * q / n))]); drift = clamp(drift + r.range(-.14, .14), -.7, .7); const h = a + drift + .75 * Math.sin(s / w + p1); x += Math.cos(h) * step; y += Math.sin(h) * step; }
      v.strand(pts, look); if (depth) for (let f = 0, forks = Math.round(len / .11); f < forks; f++) { const q = 2 + Math.floor(r() * (n - 2)), [fx, fy, , fr] = pts[q], h = Math.atan2(pts[q][1] - pts[q - 1][1], pts[q][0] - pts[q - 1][0]); vessel(fx, fy, h + (r() < .5 ? -1 : 1) * r.range(.4, 1), len * r.range(.3, .55), fr * r.range(.45, .7), depth - 1); }
    };
    for (const [x, y, a] of [[.2, .3, .5], [1.5, 1.2, 3.4], [.9, 2.1, 5.2], [2.2, .5, 2]]) vessel(x, y, a, r.range(1.3, 1.9), .019, 3);
    const vein = blur(v.h, 1.6), under = blur(v.h, 7), groove = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const F = fold.edge[i] * P, C = crease.edge[i] * P, M = net.edge[i] * P, tight = smooth(-.5, .6, wide[i]), deep = Math.exp(-F / .012) * .9 + Math.exp(-C / .0055) * (.35 + .4 * tight); groove[i] = deep;
      g.h[i] = swell[i] * .022 + .030 * (1 - Math.exp(-F / .055)) + .0095 * (1 - Math.exp(-C / .016)) * (.5 + tight) + .0028 * (1 - Math.exp(-M / .0045)) + vein[i] * 1.05 + under[i] * .7 - smooth(.3, .08, pore.near[i]) * (pore.id[i] % 3 ? 0 : .0026);
    }
    g.paint(i => {
      let c = mix3([.115, .052, .047], [.132, .080, .066], smooth(-.1, .6, pale[i])); c = mix3(c, [.062, .030, .036], smooth(.1, .6, sore[i]) * .8); c = mix3(c, [.050, .026, .042], clamp(vein[i] * 95 + under[i] * 50) * .85); c = mix3(c, [.028, .012, .012], clamp(groove[i]) * .7);
      const k = 1 + .25 * loose[i]; return [c[0] * k, c[1] * k, c[2] * k, clamp(.56 - .16 * smooth(0, .6, sore[i]) + .15 * groove[i] - vein[i] * 9)];
    });
    await g.grain('acg:Leather007', { shade: .5, bump: .5, repeat: 2, rough: .4 });
    return g.write('skin', { want: [.085, .046, .042], dark: 1, reach: .06, bump: 1, flat: .35, q: [76, 66], relief: .35 });
  },
  // Where blood has stood and drawn back: a dark wet film, clots under a wrinkled skin, here and there a crust that dried and cracked.
  async blood() {
    const g = new Ground(SIZE.blood), P = g.px, b = bends(6, 151, 5), clot = cells(8, 153, { bend: b, by: 52, jitter: 1 }), bead = cells(25, 155, { bend: bends(10, 157), by: 22, jitter: 1 }), swell = noise(4, 159, 4), tide = noise(4, 161, 5), wide = noise(4, 163, 3), fine = noise(30, 165, 4), flake = cells(36, 167, { bend: bends(20, 169, 3), by: 9, jitter: 1 }), skin = cells(44, 175, { bend: bends(9, 177, 4), by: 40, tall: .5, jitter: 1 });
    const lump = blur(field(i => { const k = clot.id[i] * .618 % 1, q = bead.id[i] * .618 % 1, a = 1 - clot.near[i] ** 2, c = 1 - bead.near[i] ** 2; return a * (.25 + k) + (q > .4 ? c * q * .55 : 0); }), 4), wet = blur(field(i => smooth(-.52, -.26, tide[i] + (lump[i] - .6) * .25)), 2);
    const edge = field(i => { const v = tide[i] + (lump[i] - .6) * .25; return Math.exp(-(((v + .41) / .02) ** 2)) + .5 * Math.exp(-(((v + .56) / .018) ** 2)); });
    const fold = field(i => Math.exp(-skin.edge[i] * P / .0022) * smooth(.45, .95, lump[i]) * smooth(-.35, .25, wide[i]) * wet[i]), chip = field(i => (1 - wet[i]) * smooth(.0035, 0, flake.edge[i] * P));
    for (let i = 0; i < N; i++) g.h[i] = swell[i] * .006 + fine[i] * .0013 * (1 - wet[i]) + lump[i] * .021 * (.45 + .55 * wet[i]) + fold[i] * .0028 + edge[i] * .003 - chip[i] * .004;
    g.paint(i => {
      let c = mix3([.034, .0125, .0105], [.026, .0062, .0056], wet[i]); c = mix3(c, [.036, .0080, .0070], smooth(.5, 1.1, lump[i]) * wet[i]); c = mix3(c, [.016, .0050, .0048], clamp(edge[i]) * .7); const k = 1 + fine[i] * .25 * (1 - wet[i]) + fold[i] * .3 + wide[i] * .2;
      return [c[0] * k, c[1] * k, c[2] * k, clamp(lerp(.46 + fine[i] * .12, .17 + .16 * fold[i] + .07 * wide[i], wet[i]))];
    });
    await g.grain('acg:Ground026', { shade: .4, bump: .3, fade: field(i => 1 - wet[i]) });
    return g.write('blood', { want: [.021, .0076, .0068], dark: 1, reach: .05, bump: 1.25, flat: .3, q: [94, 78], relief: .1 });
  },
  // Paving of old gravestones and slabs, laid as they came: rounded heads and square, carved once, walked smooth since.
  async flags() {
    const g = new Ground(SIZE.flags), P = g.px, r = rng(61), U = 16, unit = g.size / U, rough = noise(16, 181, 5), wide = noise(4, 183, 4), chip = noise(26, 185, 4), stain = noise(5, 187, 5), wax = noise(6, 189, 4), fine = noise(60, 191, 3), wear = noise(5, 193, 3), cob = cells(44, 195, { jitter: .8 }), wob = noise(9, 197, 4);
    const slabs = paving(U, r), own = new Int16Array(U * U); slabs.forEach((s, k) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) own[((s.y + j) % U) * U + (s.x + i) % U] = k; });
    const signs = Object.values(SIGNS); let next = 0;
    for (const s of slabs) {
      const long = Math.max(s.w, s.h), slim = Math.min(s.w, s.h), side = s.w > s.h, grave = long >= 5 && slim >= 3; Object.assign(s, { cx: (s.x + s.w / 2) * unit, cy: (s.y + s.h / 2) * unit, hx: slim * unit / 2, hy: long * unit / 2, side, flip: r() < .5 ? -1 : 1, grave, head: grave ? r.pick(['round', 'round', 'shoulder', 'square', 'ogee']) : 'square', z: r.range(-.006, .006), tx: r.range(-.012, .012), ty: r.range(-.010, .010) });
      s.sign = grave ? signs[next++ % signs.length] : null; s.deep = grave ? r.range(.45, 1) : 0; s.rows = grave && r() < .7; s.crack = r() < .42 ? [r.range(-.5, .5) * s.hy, r.range(-.9, .9), r.range(-.004, .004)] : null;
      s.col = r.pick([[.122, .117, .106], [.142, .132, .112], [.102, .103, .100], [.128, .118, .098], [.088, .090, .089]]).slice(); { const k = r.range(.78, 1.2), warm = r.range(-.035, .035); s.col = [s.col[0] * k * (1 + warm), s.col[1] * k, s.col[2] * k * (1 - warm)]; } s.seed = r() * 99;
    }
    const joint = new Float32Array(N), waxy = new Float32Array(N), cut = new Float32Array(N), who = new Uint16Array(N), dish = new Float32Array(N), hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) {
      const X = (x + .5) * P, Y = (y + .5) * P, k = own[Math.floor(Y / unit) * U + Math.floor(X / unit)], s = slabs[k], half = g.size / 2; who[i] = k; let u = X - s.cx, v = Y - s.cy; if (u > half) u -= g.size; if (u < -half) u += g.size; if (v > half) v -= g.size; if (v < -half) v += g.size;
      if (s.side) [u, v] = [v, -u]; u *= s.flip; v *= s.flip;                               // now the stone stands upright before us: v toward its head
      const gap = .008 + .005 * wob[i], qx = Math.abs(u) - s.hx + gap, qy = Math.abs(v) - s.hy + gap, box = (a, b, c) => Math.hypot(Math.max(a + c, 0), Math.max(b + c, 0)) + Math.min(Math.max(a + c, b + c), 0) - c; let d = box(qx, qy, .02);
      const w = s.hx - gap, neck = s.hy - gap - w;
      if (v > 0 && s.head !== 'square') { if (s.head === 'round') d = v > neck ? Math.hypot(u, v - neck) - w : d; else { const R = w * (s.head === 'ogee' ? .62 : .74), low = s.hy - gap - R * .95, sh = box(Math.abs(u) - w, v - low, .015), arc = Math.hypot(u, v - low) - R; d = Math.max(Math.min(sh, arc), d); if (s.head === 'ogee' && v > low) d = Math.max(d, -(Math.hypot(Math.abs(u) - w, v - low - w * .42) - w * .36)); } }
      d += chip[i] * .0045 * smooth(-.03, 0, d) + Math.max(0, chip[i] - .35) * .03;            // (edges knocked off)
      const inside = smooth(.001, -.003, d), e = Math.max(0, -d), lip = e < .016 ? -.009 * (1 - e / .016) ** 2 : 0, tread = .30 + .70 * smooth(-.25, .45, wear[i]);
      let z = s.z + u * s.tx + v * s.ty - .006 * (1 - clamp(Math.hypot(u / s.hx, v / s.hy))) + rough[i] * .0016 + fine[i] * .0003 + lip;
      if (s.grave) {
        const line = Math.abs(e - .042); z -= .0045 * smooth(.006, .002, line) * tread;
        if (s.sign) { const t = s.sign(u / w, (v - (s.hy - gap - w * 1.02)) / w); z += (.0165 * clamp(t) - (Math.hypot(u, v - (s.hy - gap - w * 1.02)) < w * .84 ? .007 * smooth(w * .84, w * .80, Math.hypot(u, v - (s.hy - gap - w * 1.02))) : 0)) * s.deep * tread; cut[i] = Math.max(0, -t) * s.deep; }
        if (s.rows && v < s.hy - w * 2.05 - gap && v > -s.hy + .1 && Math.abs(u) < w - .075) { const row = Math.floor(v / .05), f = v / .05 - row, q = Math.floor((u + hash(row, s.seed) * .02) / .017), k0 = hash(q, row + s.seed), st = Math.abs((u + hash(row, s.seed) * .02) / .017 - q - .5 + (k0 - .5) * .5 * (f - .5)); if (k0 > .34 && f > .24 && f < (k0 > .8 ? .55 : .76)) z -= .0030 * smooth(.26, .10, st) * tread * smooth(-.05, .35, wear[i] + .3 * rough[i]); }
      } else z += .0007 * Math.sin((u * .8 + v) * 520 + rough[i] * 3) * tread;                  // (a mason's tooling)
      if (s.crack) { const c = v - s.crack[0] - u * s.crack[1] - wob[i] * .022 - chip[i] * .006; z += c > 0 ? s.crack[2] : 0; const m = smooth(.0055, .0012, Math.abs(c)); z -= m * .010; cut[i] = Math.max(cut[i], m); }
      const bed = -.021 + rough[i] * .004 + Math.max(0, 1 - cob.near[i] ** 2) * .013 * smooth(.0, .02, d), run = smooth(.0, .16, wax[i] - .66 + .36 * smooth(-.034, .004, d) + chip[i] * .03) * smooth(.004, .03, Math.min(Y, g.size - Y)); joint[i] = 1 - inside; dish[i] = tread;
      g.h[i] = lerp(bed, z, inside); if (run > 0) { const level = Math.max(g.h[i], -.0045 + s.z) + .0045 * Math.sqrt(run); if (level > g.h[i]) { g.h[i] = lerp(g.h[i], level, smooth(0, .3, run)); waxy[i] = run; } }
    }
    const crease = blur(g.h, .02 / P);
    g.paint((i, h) => {
      const s = slabs[who[i]], low = smooth(.0005, -.006, h - crease[i]); let c = s.col; c = mix3(c, [.155, .148, .128], dish[i] * .35 * smooth(-.3, .5, wear[i])); c = mix3(c, [.050, .052, .049], smooth(.02, .6, stain[i]) * .62); c = mix3(c, [.030, .029, .026], clamp(low * .55 + cut[i] * .6)); const k = 1 + rough[i] * .22; c = [c[0] * k, c[1] * k, c[2] * k];
      c = mix3(c, mix3([.030, .026, .021], [.080, .075, .065], smooth(.25, .75, 1 - cob.near[i]) * (cob.id[i] * .37 % 1)), joint[i]); c = mix3(c, [.25, .205, .130], smooth(.05, .8, waxy[i]) * (.8 - .5 * smooth(-.1, .5, stain[i])));
      return [...c, clamp(lerp(.62 - .20 * dish[i] * smooth(-.3, .5, wear[i]) - .12 * smooth(0, .6, stain[i]), .8, joint[i]) - .22 * smooth(.1, .6, waxy[i]))];
    });
    await g.grain('acg:Rock020', { shade: .5, bump: .35, rough: .5, fade: field(i => 1 - .85 * smooth(.05, .4, waxy[i])) });
    return g.write('flags', { want: [.115, .108, .095], dark: 1.15, reach: .06, bump: 1.25, flat: .15, q: [76, 66], relief: .35 });
  },
  // What thousands of feet left of the dead: shafts, ribs, teeth, joints and shards, pressed into clay with their own meal.
  async bone() {
    const g = new Ground(SIZE.bone), P = g.px, r = rng(71), rough = noise(12, 201, 5), swell = noise(3, 203, 3), fine = noise(44, 205, 4), thin = noise(4, 207, 4), stain = noise(6, 209, 5), crumb = cells(70, 211, { jitter: 1 }), kinds = bones();
    for (let i = 0; i < N; i++) g.h[i] = swell[i] * .012 + rough[i] * .004 + fine[i] * .0008 + (1 - crumb.near[i] ** 2) * .0045 * (crumb.id[i] * .618 % 1) ** 2;
    const bed = g.h.slice(); g.paint(i => { const chalk = (crumb.id[i] * .618 % 1) > .93 ? .4 : 0, c = mix3([.100, .077, .052], [.27, .24, .18], chalk), k = 1 + rough[i] * .3; return [c[0] * k, c[1] * k, c[2] * k, .86]; });
    const scatter = (names, count, [s0, s1], [low, high], flatness) => {
      for (let n = 0; n < count; n++) {
        const x = r() * g.size, y = r() * g.size, o = wrap(Math.floor(y / P)) * W + wrap(Math.floor(x / P)); if (thin[o] < -.32 && r() < .75) continue;
        const kind = kinds[r.pick(names)], s = r.range(s0, s1), m = put(kind, { rot: [r.range(-flatness, flatness), r() * TAU, r.range(-flatness, flatness)], scale: [s * (r() < .5 ? -1 : 1), s, s] }); m.t = kind.t; let top = 0; for (let k = 1; k < m.p.length; k += 3) top = Math.max(top, m.p[k]);
        const age = r(), k = r.range(.72, 1.15), base = mix3([.50, .455, .36], r() < .3 ? [.28, .21, .135] : [.41, .345, .24], age), dark = [.17, .125, .08], z = bed[o] - top * r.range(low, high);
        g.lay(m, x, y, z, (t, up, i) => { const c = mix3(base, dark, clamp(t * .8 + smooth(.1, .7, stain[i]) * .45)), v = k * (1 + rough[i] * .15); return [c[0] * v, c[1] * v, c[2] * v, clamp(.60 + t * .25 - .12 * (1 - age))]; }, { grip: .7 });
      }
    };
    scatter(['chip_a', 'chip_b', 'chip_c'], 2100, [.5, 1.3], [.2, .6], .3);
    scatter(['shard_a', 'shard_b'], 74, [.75, 1.25], [.1, .45], .22);
    scatter(['shaft_a', 'shaft_b', 'shaft_c'], 62, [.75, 1.2], [.2, .55], .08);
    scatter(['rib_a', 'rib_b'], 46, [.85, 1.25], [.0, .35], .12);
    scatter(['jaw'], 9, [.95, 1.15], [.05, .3], .15);
    scatter(['vertebra_a', 'vertebra_b'], 48, [.95, 1.35], [.2, .5], .7);
    scatter(['finger_a', 'finger_b'], 230, [.95, 1.6], [.15, .55], .12);
    scatter(['knuckle'], 190, [.8, 1.7], [.2, .6], 2);
    scatter(['molar', 'fang', 'peg', 'molar'], 210, [1, 1.7], [.1, .5], .8);
    // Trodden: what stands up is worn level, and the clay has risen round what was pressed into it.
    const there = field(i => g.who[i] ? 1 : 0), rim = blur(there, .007 / P);
    for (let i = 0; i < N; i++) { const up = g.h[i] - bed[i]; g.h[i] = there[i] ? bed[i] + (up > .018 ? .018 + (up - .018) * .6 : up) : g.h[i] + .006 * rim[i]; }
    await g.grain('acg:Ground026', { shade: .8, bump: .4, rough: .4 });
    return g.write('bone', { want: [.27, .238, .182], dark: 1.35, reach: .05, bump: 1.1, flat: .3, q: [70, 58], relief: .4 });
  },
  // Black ash: soft drifts, cinders and charcoal, burnt leaves of something thin, a pale bloom where it burned hottest.
  async ash() {
    const g = new Ground(SIZE.ash), P = g.px, r = rng(83), swell = noise(3, 221, 4), rough = noise(15, 223, 5), fine = noise(70, 225, 3), bloom = noise(4, 227, 5), thin = noise(5, 229, 3), crust = cells(22, 231, { bend: bends(12, 233), by: 16, jitter: 1 });
    for (let i = 0; i < N; i++) { const k = smooth(.0, .5, thin[i]); g.h[i] = swell[i] * .022 + rough[i] * .0055 + fine[i] * .0010 + k * .004 * smooth(0, .010, crust.edge[i] * P) + k * .007 * (crust.near[i] ** 2) * (crust.id[i] * .618 % 1); }
    const bed = g.h.slice(); g.paint(i => { const c = mix3([.017, .0168, .0172], [.040, .040, .040], smooth(.1, .9, bloom[i]) * .5), k = 1 + rough[i] * .5 + fine[i] * .25; return [c[0] * k, c[1] * k, c[2] * k, .93]; });
    const lumps = [1, 2, 3, 4, 5].map(k => { const f = S.rough(S.ellipsoid([.5, .34, .42]), .20, .33, 300 + k, 3), m = carve(f, [-.8, -.6, -.75], [.8, .6, .75], .075); m.t = Float32Array.from({ length: m.p.length / 3 }, (_, v) => noise3(m.p[v * 3] * 3, m.p[v * 3 + 1] * 3, m.p[v * 3 + 2] * 3, k) * .5 + .5); return m; });
    const coal = [1, 2].map(k => { const f = S.rough(S.box([.5, .12, .14], [0, 0, 0], .02), .06, .12, 320 + k, 2), m = carve((x, y, z) => Math.max(f(x, y, z), (.004 + .012 * k * smooth(-.2, .5, noise3(x * 5, y * 4, z * 4, k))) - Math.abs((x + k * .1 + .5 + .10 * noise3(x * 3, z * 5, 1, k + 9)) % (.27 + k * .06) - .15)), [-.65, -.25, -.25], [.65, .25, .25], .028); m.t = new Float32Array(m.p.length / 3); return m; });
    const flakes = [1, 2, 3, 4].map(k => { const n = 9, p = [], i = [], t = []; for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const u = a / n - .5, v = b / n - .5, w = .62 + .38 * noise3(Math.atan2(v, u) * 1.3, k * 7, 0, 340), l = Math.max(Math.abs(u), Math.abs(v)) / (Math.hypot(u, v) || 1), x = u * l * w * 2, z = v * l * w * 1.5; p.push(x * .5, .32 * x * x * (k % 2 ? 1 : -.6) + .10 * noise3(x * 2, z * 2, k, 350) + .15 * z * z, z * .5); t.push(Math.hypot(u, v) * 1.6); if (a < n && b < n) { const o = b * (n + 1) + a; i.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1); } } return { p, i, t, n: p.map((_, q) => q % 3 === 1 ? 1 : 0), uv: new Array(p.length / 3 * 2).fill(0) }; });
    const scatter = (list, count, size, sink, tilt, look) => { for (let n = 0; n < count; n++) { const x = r() * g.size, y = r() * g.size, o = wrap(Math.floor(y / P)) * W + wrap(Math.floor(x / P)); if (bloom[o] > .35 && r() < .6) continue; const src = r.pick(list), s = size(), m = put(src, { rot: [r.range(-tilt, tilt), r() * TAU, r.range(-tilt, tilt)], scale: s }); m.t = src.t; g.lay(m, x, y, bed[o] + sink * s, look(), { grip: .5 }); } };
    scatter(lumps, 2600, () => .007 + .014 * r() ** 2, .02, 3, () => { const k = r.range(.4, 1.6); return () => [.026 * k, .025 * k, .025 * k, .85]; });
    scatter(flakes, 950, () => r.range(.018, .052), .10, .35, () => { const pale = r() ** 3, k = r.range(.7, 1.2); return t => { const c = mix3(mix3([.020, .020, .022], [.17, .168, .160], pale), [.10, .10, .098], smooth(.5, 1, t) * .45); return [c[0] * k, c[1] * k, c[2] * k, .72]; }; });
    scatter(lumps, 520, () => .020 + .055 * r() ** 2.4, .08, 3, () => { const k = r.range(.7, 1.3), warm = r() < .25; return t => { const v = k * (.55 + t * .7); return [(warm ? .034 : .029) * v, .029 * v, (warm ? .0265 : .029) * v, .7 + t * .25]; }; });
    scatter(coal, 70, () => r.range(.035, .15), .03, .2, () => { const k = r.range(.6, 1.1); return () => [.015 * k, .015 * k, .017 * k, .46]; });
    // fine ash has settled over it all, most where nothing disturbs it
    const dust = blur(g.h, .02 / P); for (let i = 0; i < N; i++) { const up = clamp((g.h[i] - dust[i]) * 60), k = smooth(.1, .8, bloom[i] * .7 + fine[i] * .25) * .32 * (1 - up * .7); for (let j = 0; j < 3; j++) g.c[i * 3 + j] = lerp(g.c[i * 3 + j], .052, k); }
    await g.grain('burned_ground_01', { repeat: 2, shade: .3, bump: .35, rough: .2 });
    return g.write('ash', { want: [.021, .0208, .0212], dark: 1.2, reach: .05, bump: 1.15, flat: .6, q: [84, 58], relief: .45, colour: .2 });
  },
};
if (process.argv[1] === new URL(import.meta.url).pathname) for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LAYERS)) { const t = Date.now(); await LAYERS[name](); if (process.env.TIME) console.log(name, Date.now() - t, 'ms'); }
