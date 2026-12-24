// The Folded Town's own surfaces, made the way the plain's are (scripts/plain/surfaces.mjs, read its head): photo-scanned CC0
// textures of Poly Haven and ambientCG, mixed, flattened and graded to a known mean albedo; cracks, rain, algae, prints and
// drops are drawn here, wrapping at the edges, so that every tile is seamless.
//   public/textures/town/<name>/c-<size>.webp   base colour (sRGB), ambient occlusion folded in
//   public/textures/town/<name>/n-<size>.webp   normal X (R) and Y (G, +Y up), roughness (B)
// Sizes 1024 and 512. <name>: those of tiles.mjs, which also says how many metres a repeat covers. Tint them freely (.4 to 1.4).
// brick, slate and planks stand in for the plain's of that name (stream.js and pack.mjs take the town's folder first): the same
// two metres a repeat and nearly the same mean colour, so tints chosen against the plain's stay right.
//
//   node scripts/town/surfaces.mjs [name ...]          all without names; TOWN_SURFACES=<dir> writes elsewhere
//
// How rough: the engine shows .25 + .75 of what is written here, so .30 in the picture is the .48 of a wet wall. What stands
// out of doors is written between .25 (running wet) and .65 (sheltered), so that the lamps lie on it in long smears.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { sharp, REPO, RAW_DIR } from '../plain/tools.mjs';
import { source, lay, fit, grade, noise, W } from '../plain/surfaces.mjs';

const OUT = process.env.TOWN_SURFACES || path.join(REPO, 'public/textures/town'), N = W * W, TOP = .75;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrap = v => v & (W - 1), lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const srgb = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const random = (a = 1) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------------------------------------------------------------- a surface in hand: { c: linear rgb, n: normal x y, r: roughness } */
const blank = () => ({ c: new Float32Array(N * 3), n: new Float32Array(N * 2), r: new Float32Array(N) });
const plane = (f = () => 0) => { const o = new Float32Array(N); for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) o[i] = f(x, y, i); return o; };
const luma = a => plane((x, y, i) => lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2]));
const mean = a => { let s = 0; for (const v of a) s += v; return s / a.length; };
const mask = (n, lo, hi) => Float32Array.from(n, v => smooth(lo, hi, v)), times = (a, b, k = 1) => a.map((v, i) => v * b[i] * k), most = (a, b) => a.map((v, i) => Math.max(v, b[i]));
// The same surface from elsewhere on its endless tiling, turned half way round or not.
function move(a, dx, dy, half = false) {
  const o = blank(), f = half ? -1 : 1;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, s = wrap(f * y + dy) * W + wrap(f * x + dx); for (let q = 0; q < 3; q++) o.c[i * 3 + q] = a.c[s * 3 + q]; o.n[i * 2] = f * a.n[s * 2]; o.n[i * 2 + 1] = f * a.n[s * 2 + 1]; o.r[i] = a.r[s]; }
  return o;
}
// A soft blur that wraps (three box blurs), rx and ry pixels wide.
function blur(a, rx, ry = rx) {
  let s = a;
  for (let pass = 0; pass < 3; pass++) for (const [r, across] of [[Math.round(rx), true], [Math.round(ry), false]]) {
    if (r < 1) continue;
    const o = new Float32Array(N), k = 1 / (2 * r + 1), at = across ? (l, q) => l * W + wrap(q) : (l, q) => wrap(q) * W + l;
    for (let l = 0; l < W; l++) { let t = 0; for (let q = -r; q <= r; q++) t += s[at(l, q)]; for (let q = 0; q < W; q++) { o[at(l, q)] = t * k; t += s[at(l, q + r + 1)] - s[at(l, q - r)]; } }
    s = o;
  }
  return s;
}
// Evens out slow changes of brightness, colour and relief, so that no repeat shows (r: pixels; k: how much).
function flatten(a, r = 60, k = .92, relief = .4) {
  for (let q = 0; q < 3; q++) { const b = blur(plane((x, y, i) => a.c[i * 3 + q]), r), m = mean(b); for (let i = 0; i < N; i++) a.c[i * 3 + q] *= (m / Math.max(1e-4, b[i])) ** k; }
  if (relief) for (let q = 0; q < 2; q++) { const b = blur(plane((x, y, i) => a.n[i * 2 + q]), r / 2); for (let i = 0; i < N; i++) a.n[i * 2 + q] -= b[i] * relief; }
  return a;
}
function even(a, r = 45, k = .8) { const b = blur(luma(a), r), m = mean(b); for (let i = 0; i < N; i++) { const g = (m / Math.max(1e-4, b[i])) ** k; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= g; } return a; }
// Holds the brightest and darkest places of a scan (`lo` and `hi` times its mean): a lone pale knot is known again at once.
function tame(a, lo, hi) { const l = luma(a), m = mean(l); for (let i = 0; i < N; i++) { const k = clamp(l[i], lo * m, hi * m) / Math.max(1e-4, l[i]); for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= k; } return a; }
// b over a where the mask is 1.
function over(a, b, m) { const o = blank(); for (let i = 0; i < N; i++) { const k = m[i]; for (let q = 0; q < 3; q++) o.c[i * 3 + q] = lerp(a.c[i * 3 + q], b.c[i * 3 + q], k); for (let q = 0; q < 2; q++) o.n[i * 2 + q] = lerp(a.n[i * 2 + q], b.n[i * 2 + q], k); o.r[i] = lerp(a.r[i], b.r[i], k); } return o; }
// Breaks a scan's own repeat: patches of it from elsewhere, joined along its dark places.
function mingle(a, { f = 3, seed = 5, dx = 397, dy = 611, half = true, soft = .12 } = {}) { const b = move(a, dx, dy, half), n = noise(f, seed, 4), la = luma(a), lb = luma(b), m = mean(la); return over(a, b, plane((x, y, i) => smooth(-soft, soft, n[i] + clamp((lb[i] - la[i]) / m, -1, 1) * .16))); }
// Lays b's grain on a: its light and dark, and its relief.
function grain(a, b, shade = .5, bump = .5) { const l = luma(b), m = mean(l); for (let i = 0; i < N; i++) { const k = Math.max(.02, l[i] / m) ** shade; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= k; a.n[i * 2] += b.n[i * 2] * bump; a.n[i * 2 + 1] += b.n[i * 2 + 1] * bump; } return a; }
// Multiplies the colour toward `col` where the mask is 1; paints it with a colour; draws how rough it is toward a value.
function stain(a, m, col, k = 1) { for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= lerp(1, col[q], m[i] * k); return a; }
function coat(a, m, col, k = 1) { for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) a.c[i * 3 + q] = lerp(a.c[i * 3 + q], col[q], m[i] * k); return a; }
function gloss(a, m, r, k = 1) { for (let i = 0; i < N; i++) a.r[i] = lerp(a.r[i], r, clamp(m[i] * k)); return a; }
// Relief from a height picture (in pixels, high = toward you).
function emboss(a, h, k = 1) { for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x; a.n[i * 2] -= (h[y * W + wrap(x + 1)] - h[y * W + wrap(x - 1)]) * .5 * k; a.n[i * 2 + 1] += (h[wrap(y + 1) * W + x] - h[wrap(y - 1) * W + x]) * .5 * k; } return a; }
// Draws a surface's own hue toward one colour, keeping its light and dark (and `keep` of what it had).
function tone(a, col, keep = .3) { const m = lum(...col); for (let i = 0; i < N; i++) { const l = Math.max(1e-5, lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2])); for (let q = 0; q < 3; q++) a.c[i * 3 + q] = l * lerp(col[q] / m, a.c[i * 3 + q] / l, keep); } return a; }
// Brings the mean back to `want` after stains were laid on a finished grade.
function level(a, want) { for (let turn = 0; turn < 5; turn++) { const k = want / mean(luma(a)); for (let i = 0; i < N * 3; i++) a.c[i] = Math.min(TOP, a.c[i] * k); } return a; }

/* ---------------------------------------------------------------- what weather and hands leave */
// Noise drawn out along v (up and down) or u: brush marks, runs, nap. long: how many times longer than wide.
function drawn(f, long, seed, octaves = 4) { const n = noise(f, seed, octaves), o = new Float32Array(N), m = blur(n, 0, long); let d = 0; for (const v of m) d += v * v; d = .35 / Math.sqrt(d / N || 1); for (let i = 0; i < N; i++) o[i] = clamp(m[i] * d, -1, 1); return o; }
// Runs of water: each starts somewhere, wanders down and fades. Many weak ones, so that none is known again.
function runs(count, seed, { long = [90, 420], wide = [1.5, 7], sway = 3 } = {}) {
  const r = random(seed), o = new Float32Array(N), w = noise(6, seed + 9, 4);
  for (let k = 0; k < count; k++) {
    let x = r() * W; const y0 = Math.floor(r() * W), L = lerp(...long, r() ** 1.6), B = lerp(...wide, r() ** 2), a = .35 + .65 * r(), R = Math.ceil(B * 2.4);
    for (let q = 0; q < L; q++) {
      const y = wrap(y0 + q), t = q / L, fade = Math.min(1, q / (6 + B * 2)) * (1 - t) ** 1.2 * a, b = B * (1 - .55 * t); x += w[y * W + wrap(Math.round(x))] * sway * .045;
      const c = Math.round(x); for (let d = -R; d <= R; d++) { const g = Math.exp(-(((c + d - x) / b) ** 2)) * fade, i = y * W + wrap(c + d); if (g > o[i]) o[i] = g; }
    }
  }
  return o;
}
// Hairline cracks: each walks its own way, a little off line, forks now and then and thins out. up: 1 = most run up and down.
function cracks(count, seed, { long = [80, 420], wide = .8, up = .6, wander = .16, fork = .006, only = null } = {}) {
  const r = random(seed), o = new Float32Array(N);
  const walk = (x, y, way, L, b, deep) => {
    let turn = way, aim = way; const x0 = x, y0 = y;
    for (let q = 0; q < L; q++) {
      if (r() < .02) aim = way + (r() - .5) * 1.5; turn += (aim - turn) * .12 + (r() - .5) * wander * 2; x += Math.cos(turn); y += Math.sin(turn);
      const t = q / L, w = b * (.55 + .45 * r()) * Math.min(1, (1 - t) * 3, .3 + t * 8), cx = Math.round(x), cy = Math.round(y); if (only && !only(x0, y0, x, y)) return;
      for (let c = -2; c <= 2; c++) for (let d = -2; d <= 2; d++) { const g = clamp(w + .5 - Math.hypot(cx + d - x, cy + c - y)), i = wrap(cy + c) * W + wrap(cx + d); if (g > o[i]) o[i] = g; }
      if (deep < 2 && r() < fork) walk(x, y, turn + (r() < .5 ? -1 : 1) * (.5 + r() * .8), (L - q) * (.25 + .5 * r()), b * .75, deep + 1);
    }
  };
  for (let k = 0; k < count; k++) walk(r() * W, r() * W, r() < up ? Math.PI / 2 + (r() - .5) * .6 : r() * Math.PI * 2, lerp(...long, r() ** 1.5), wide * (.6 + .6 * r()), 0);
  return o;
}

// A mosaic of crooked flakes, `across` by `down` a tile: { id: whose flake a pixel is in, rim: how far (in pixels) its edge is }.
function flakes(across, down, seed, crook = 5) {
  const r = random(seed), w = W / across, h = W / down, pts = Float32Array.from({ length: across * down * 2 }, () => .08 + .84 * r()), bx = noise(20, seed + 1, 4), by = noise(20, seed + 2, 4), id = new Int32Array(N), rim = new Float32Array(N);
  for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) {
    const X = x + bx[i] * crook, Y = y + by[i] * crook, cx = Math.floor(X / w), cy = Math.floor(Y / h); let a = 1e9, b = 1e9, best = 0;
    for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const gx = ((cx + k) % across + across) % across, gy = ((cy + j) % down + down) % down, q = gy * across + gx, d = ((cx + k + pts[q * 2]) * w - X) ** 2 + (((cy + j + pts[q * 2 + 1]) * h - Y) * w / h) ** 2; if (d < a) { b = a; a = d; best = q; } else if (d < b) b = d; }
    id[i] = best; rim[i] = (Math.sqrt(b) - Math.sqrt(a)) * .5;
  }
  return { id, rim, across, down };
}

/* ---------------------------------------------------------------- built by hand: every brick, slate and board a face out of a photograph */
// Cuts pieces out of a scan, each to w x h pixels. rects: [x0, y0, x1, y1] in thousandths of the scan (turned: of the scan
// after a quarter turn). A piece: { c, n, r } as a surface has them, colour divided by the piece's own mean (kept in `own`).
async function cut(id, rects, w, h, { turned = false, ao = .5 } = {}) {
  const f = await source(id), raw = async p => { const q = sharp(p).removeAlpha().toColourspace('srgb'), { data, info } = await (turned ? q.rotate(90) : q).raw().toBuffer({ resolveWithObject: true }); return { data, info }; };
  const maps = { c: await raw(f.diff), n: await raw(f.nor), a: f.arm ? await raw(f.arm) : null }, out = [];
  for (const [x0, y0, x1, y1] of rects) {
    const get = async m => { const W0 = m.info.width, H0 = m.info.height, left = Math.round(x0 / 1000 * W0), top = Math.round(y0 / 1000 * H0); return sharp(m.data, { raw: { width: W0, height: H0, channels: m.info.channels } }).extract({ left, top, width: Math.min(W0, Math.round(x1 / 1000 * W0)) - left, height: Math.min(H0, Math.round(y1 / 1000 * H0)) - top }).resize(w, h, { kernel: 'lanczos3', fit: 'fill' }).raw().toBuffer(); };
    const [c, n, a] = [await get(maps.c), await get(maps.n), maps.a && await get(maps.a)], o = { c: new Float32Array(w * h * 3), n: new Float32Array(w * h * 2), r: new Float32Array(w * h), own: [0, 0, 0], w, h };
    for (let i = 0; i < w * h; i++) { const k = a ? 1 - ao + ao * a[i * 3] / 255 : 1; for (let q = 0; q < 3; q++) o.own[q] += (o.c[i * 3 + q] = lin(c[i * 3 + q]) * k) / (w * h); const x = n[i * 3] / 127.5 - 1, y = n[i * 3 + 1] / 127.5 - 1; o.n[i * 2] = turned ? y : x; o.n[i * 2 + 1] = turned ? -x : y; o.r[i] = a ? a[i * 3 + 1] / 255 : .8; }
    for (let i = 0; i < w * h * 3; i++) o.c[i] /= Math.max(1e-4, o.own[i % 3]);
    out.push(o);
  }
  return out;
}
// Lays one piece: its middle at (cx, cy), w x h pixels, its corners round by `round`, its edge crooked by `crook` (pictures of
// noise), turned by `lean`. put(i, a, k, u, v, sd): what it does to pixel i: a, the place in the piece's pictures; k, how much it covers it.
function lay1({ w: pw, h: ph }, { cx, cy, w, h, lean = 0, round = 2, crook = null, way = 1, soft = .7, flip = 1, tall = 1 }, put) {
  const X = Math.ceil(w / 2 + 3), Y = Math.ceil(h / 2 + 3), c = Math.cos(lean), s = Math.sin(lean), x0 = Math.round(cx), y0 = Math.round(cy);
  for (let b = -Y; b <= Y; b++) for (let a = -X; a <= X; a++) {
    const i = wrap(y0 + b) * W + wrap(x0 + a), dx = x0 + a - cx, dy = y0 + b - cy, ox = crook ? crook[0][i] * way : 0, oy = crook ? crook[1][i] * way : 0, u = dx * c + dy * s + ox, v = dy * c - dx * s + oy;
    const qx = Math.abs(u) - w / 2 + round, qy = Math.abs(v) - h / 2 + round, sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round, k = smooth(soft, -soft, sd); if (k <= 0) continue;
    const px = clamp(Math.round((u * flip / w + .5) * (pw - 1)), 0, pw - 1), py = clamp(Math.round((v * tall / h + .5) * (ph - 1)), 0, ph - 1); put(i, py * pw + px, k, u / w, v / h, sd);
  }
}
// Each channel brought to its own mean, so that a tint chosen against the plain's surface of this name stays right.
function cast(a, want) { for (let turn = 0; turn < 4; turn++) for (let q = 0; q < 3; q++) { let m = 0; for (let i = 0; i < N; i++) m += a.c[i * 3 + q] / N; const k = want[q] / m; for (let i = 0; i < N; i++) a.c[i * 3 + q] = Math.min(TOP, a.c[i * 3 + q] * k); } return a; }
// Rows (or columns) all of one mean brightness: a course a shade darker than its neighbours is a stripe a street away.
function rows(a, count, k = .85, columns = false) { const l = luma(a), m = mean(l), H = W / count; const s = new Float32Array(count), n = new Float32Array(count), of = (x, y) => Math.min(count - 1, Math.floor((columns ? x : y) / H)); for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) { s[of(x, y)] += l[i]; n[of(x, y)]++; } for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) { const g = (m * n[of(x, y)] / s[of(x, y)]) ** k; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= g; } return a; }
const gauss = r => { let s = -3; for (let k = 0; k < 6; k++) s += r(); return s / .7; };
// (boards of wood_floor_worn, a quarter turned: between its seams)
const BOARDS = [40, 118, 194, 272, 348, 425, 502, 585, 655, 734, 810, 892, 964].slice(0, -1).map((x, i, l) => [x + 8, 0, [118, 194, 272, 348, 425, 502, 585, 655, 734, 810, 892, 964][i] - 8, 1000]);
// The faces in the scans, measured in their pictures (thousandths).
const FACES = {
  // red_brick: twenty courses of six; the joints of the even ones and of the odd ones
  red: Array.from({ length: 19 }, (_, k) => (k & 1 ? [118, 286, 452, 612, 780, 949] : [36, 204, 368, 529, 699, 867]).slice(0, 5).map((x, i, l) => { const to = (k & 1 ? [286, 452, 612, 780, 949] : [204, 368, 529, 699, 867])[i]; return [x + 14, 26 + k * 50 - 13, to - 10, 26 + k * 50 + 13]; })).flat(),
  // brick_wall_001: clamp-fired, kissed black where they touched
  burnt: [[48, [[95, 275], [285, 470], [480, 672], [688, 878]]], [118, [[0, 186], [203, 381], [400, 577], [596, 778], [794, 981]]], [188, [[101, 280], [291, 482], [492, 686], [706, 880]]], [261, [[1, 185], [195, 380], [386, 585], [601, 786], [806, 991]]], [331, [[70, 250], [267, 450], [471, 665], [677, 853]]], [402, [[0, 178], [189, 378], [389, 573], [588, 774], [790, 978]]], [474, [[84, 267], [281, 461], [481, 682], [687, 875]]], [547, [[158, 343], [364, 542], [559, 746], [764, 947]]], [616, [[64, 246], [265, 446], [472, 664], [674, 854]]], [690, [[162, 348], [362, 543], [557, 754], [766, 946]]], [762, [[75, 261], [272, 462], [475, 658], [672, 859]]], [833, [[185, 378], [393, 573], [580, 766], [778, 965]]], [903, [[72, 254], [267, 450], [467, 669], [683, 870]]]].flatMap(([y, l]) => l.map(([a, b]) => [a + 9, y - 21, b - 9, y + 21])),
  // grey_roof_tiles_02: Welsh slates, eleven courses
  slate: [[53, [[64, 168], [172, 278], [284, 388], [391, 520], [526, 626], [628, 733], [735, 840], [845, 950]]], [143, [[14, 118], [125, 227], [232, 337], [341, 444], [450, 573], [578, 683], [686, 790], [796, 900]]], [234, [[74, 180], [185, 286], [290, 395], [400, 527], [531, 633], [638, 743], [748, 853], [858, 962]]], [322, [[90, 193], [197, 290], [293, 422], [428, 536], [541, 643], [649, 754], [758, 862], [867, 973]]], [416, [[12, 116], [121, 225], [230, 338], [344, 446], [452, 580], [585, 687], [690, 793], [798, 901]]], [505, [[73, 176], [181, 286], [291, 394], [402, 525], [530, 634], [638, 740], [745, 850], [854, 960]]], [595, [[12, 119], [124, 226], [231, 336], [340, 445], [450, 578], [584, 686], [691, 790], [795, 897]]], [684, [[68, 176], [181, 289], [293, 397], [402, 519], [523, 627], [631, 733], [738, 842], [847, 955]]], [775, [[22, 130], [134, 236], [241, 333], [338, 443], [448, 577], [583, 692], [696, 799], [804, 908]]], [868, [[76, 175], [180, 284], [289, 384], [390, 528], [533, 635], [640, 745], [750, 858], [863, 965]]]].flatMap(([y, l]) => l.map(([a, b]) => [a + 4, y - 38, b - 4, y + 36]))
};

/* ---------------------------------------------------------------- the file */
// Softens what is only a texel wide: it shimmers in motion, is gone one mip down, and is most of a file's weight.
function soften(a, stride, k) {
  if (!k) return a; const o = new Float32Array(a.length), at = (x, y, q) => a[(wrap(y) * W + wrap(x)) * stride + q];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let q = 0; q < stride; q++) { const v = at(x, y, q), b = (v * 4 + (at(x - 1, y, q) + at(x + 1, y, q) + at(x, y - 1, q) + at(x, y + 1, q)) * 2 + at(x - 1, y - 1, q) + at(x + 1, y - 1, q) + at(x - 1, y + 1, q) + at(x + 1, y + 1, q)) / 16; o[(y * W + x) * stride + q] = lerp(v, b, k); }
  return o;
}
async function write(name, a, { q = [74, 70], relief = .35, colour = 0 } = {}) {
  a.n = soften(a.n, 2, relief); a.r = soften(a.r, 1, .6); a.c = soften(a.c, 3, colour);
  const c = Buffer.alloc(N * 3), n = Buffer.alloc(N * 3), dir = path.join(OUT, name), sizes = [], avg = [0, 0, 0]; fs.mkdirSync(dir, { recursive: true }); let lo = 1, hi = 0, rm = 0;
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < 3; k++) { const v = a.c[i * 3 + k]; avg[k] += v / N; c[i * 3 + k] = clamp(Math.round(srgb(v)), 0, 255); }
    let x = a.n[i * 2], y = a.n[i * 2 + 1]; const l = Math.hypot(x, y); if (l > .9) { x *= .9 / l; y *= .9 / l; } const r = clamp(a.r[i], .04, 1); lo = Math.min(lo, r); hi = Math.max(hi, r); rm += r / N;
    n[i * 3] = Math.round((x + 1) * 127.5); n[i * 3 + 1] = Math.round((y + 1) * 127.5); n[i * 3 + 2] = Math.round(r * 255);
  }
  for (const size of [1024, 512]) for (const [f, b, k] of [['c', c, q[0]], ['n', n, q[1]]]) {
    const d = size === W ? b : Buffer.from(await fit(await sharp(b, { raw: { width: W, height: W, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer(), size, size)), file = path.join(dir, `${f}-${size}.webp`), tmp = file + '.' + process.pid;
    await sharp(d, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: size === W ? k : k + 4, smartSubsample: true, effort: 6 }).toFile(tmp); fs.renameSync(tmp, file); sizes.push(fs.statSync(file).size);   // (renamed into place: others are looking at these files)
  }
  console.log(name.padEnd(9), 'albedo', lum(...avg).toFixed(3), 'rgb', avg.map(v => v.toFixed(3)).join(' '), '| rough', lo.toFixed(2), rm.toFixed(2), hi.toFixed(2), '| KB', sizes.map(v => (v / 1024).toFixed(0)).join(' '));
  return sizes;
}

/* ---------------------------------------------------------------- the surfaces */
export const LAYERS = {
  // Roughcast under old masonry paint: hairline cracks, rain down from sills that are not in the picture, algae where it stays wet.
  async render() {
    const a = mingle(flatten(await lay('acg:PaintedPlaster017', { repeat: [1, 2], bump: 1.1 }), 60, .95, .5), { f: 3 }), g = mingle(flatten(await lay('white_stucco_02', { ao: .9 }), 40, .95, .5), { f: 4, seed: 8 }), dirt = flatten(await lay('worn_mossy_plasterwall', { ao: .5 }), 60, .95, .3);
    const o = grade(even(grain(a, g, .75, .6), 50, .8), { lum: .38, keep: .12, contrast: .95, rough: [.60, .5], floor: .8, steep: .55 }), ld = luma(dirt), md = mean(ld);
    const slow = noise(4, 21, 5), wet = drawn(9, 34, 27, 5), foul = drawn(11, 26, 29, 5), rain = most(runs(190, 4, { long: [70, 420], wide: [1.4, 6] }), runs(60, 5, { long: [160, 620], wide: [6, 20], sway: 5 }).map(v => v * .6)), crack = cracks(15, 31, { long: [90, 520], wide: .75 });
    const spots = plane((x, y, i) => smooth(.95, .5, ld[i] / md) * smooth(-.2, .5, foul[i] + rain[i] * .3)), algae = plane((x, y, i) => smooth(.05, .8, wet[i] + rain[i] * .35 + (1 - ld[i] / md) * .6));
    stain(o, mask(slow, -.6, .8), [.88, .88, .85]); stain(o, rain, [.56, .57, .53], .8); stain(o, algae, [.78, .81, .69], .6); stain(o, spots, [.50, .52, .45], .5);
    emboss(o, crack, -1.5); stain(o, crack, [.36, .35, .32], .8); stain(o, blur(crack, 2, 5), [.6, .6, .55], .6);
    gloss(o, mask(slow, -.3, .6), .44, .8); gloss(o, rain, .27, .95); gloss(o, algae, .38, .7);
    return level(even(o, 60, .65), .36);
  },
  // Shuttered concrete: the boards' print, here and there the skin gone to the gravel, lime and rust that ran.
  async concrete() {
    const a = flatten(await lay('acg:Concrete044A', { bump: 1.2 }), 60, .9, .3), b = flatten(await lay('acg:Concrete044B', { bump: 1.2 }), 40, .92, .2), h = flatten(await lay('concrete_layers_02', { repeat: 1, turn: 1 }), 60, .92, .3);
    const o = grade(even(grain(over(a, b, mask(noise(5, 41, 4), .0, .2)), h, .45, .35), 60, .6), { lum: .26, keep: .15, contrast: 1.15, rough: [.58, .6], floor: .5, steep: .8 });
    const slow = noise(3, 43, 5), rain = most(runs(70, 14, { long: [150, 600] }), runs(30, 15, { long: [250, 800], wide: [8, 26], sway: 4 }).map(v => v * .7)), lime = times(runs(26, 16, { long: [80, 330], wide: [1.5, 5] }), mask(noise(5, 47, 3), -.1, .3)), crack = cracks(9, 49, { long: [100, 460], wide: .8, up: .4, wander: .2 });
    stain(o, mask(slow, -.5, .7), [.74, .77, .75]); stain(o, rain, [.55, .57, .55], .8); coat(o, lime, [.40, .39, .35], .5); emboss(o, crack, -1.5); stain(o, crack, [.38, .38, .37], .8); stain(o, blur(crack, 2, 6), [.7, .7, .68], .5);
    gloss(o, mask(slow, -.2, .6), .38, .9); gloss(o, rain, .27, .9);
    return level(o, .25);
  },
  // Gloss paint, brushed on many times over: near white, chipped to a pale primer round a dark middle, so that a chip shows
  // on a cream frame as on a bottle green door.
  async paint() {
    const w = tame(flatten(await lay('acg:PaintedWood008A', { turn: 1, bump: .5 }), 30, .98, .6), .4, 1.18), s = flatten(await lay('acg:PaintedMetal004'), 60, .5, .3), o = blank(), brush = drawn(40, 60, 61, 4), broad = drawn(16, 90, 62, 3), slow = noise(4, 63, 5);
    for (let i = 0; i < N; i++) { o.c.fill(.5, i * 3, i * 3 + 3); o.r[i] = .24 + brush[i] * .04 + slow[i] * .06; } grain(o, w, .4, .5); emboss(o, brush, .7); emboss(o, broad, .7);
    const scr = plane((x, y, i) => smooth(.10, .5, s.c[i * 3 + 1])), few = mask(noise(5, 65, 4), -.05, .5), crack = cracks(110, 69, { long: [20, 190], wide: .42, up: .97, wander: .05, fork: .008 });
    // (paint leaves in flakes, a few to the primer, more to the bare wood; round where they went the rest is crazed)
    const F = flakes(160, 100, 66, 3), n = drawn(44, 2, 70, 4), where = noise(8, 77, 5), r = random(71), of = Array.from({ length: 160 * 100 }, (_, q) => { const i = Math.floor(((q / 160 | 0) + .5) * W / 100) * W + Math.floor((q % 160 + .5) * W / 160); return Math.min(.70, n[i] * .56) + where[i] * .52 + r() * .14; });
    const gone = blur(plane((x, y, i) => of[F.id[i]] > .70 ? 1 : 0), 1).map(v => smooth(.35, .7, v)), round = blur(gone, 5), deep = blur(plane((x, y, i) => of[F.id[i]] > .76 ? 1 : 0), 1).map(v => smooth(.4, .75, v)), craze = plane((x, y, i) => of[F.id[i]] > .60 ? smooth(.8, .2, F.rim[i]) * (1 - gone[i]) * smooth(.02, .2, round[i]) * .8 : 0), lines = most(crack, craze);
    stain(o, mask(broad, -.5, .9), [.94, .93, .90]); stain(o, mask(slow, -.3, .9), [.89, .88, .83]); stain(o, runs(90, 64, { long: [40, 260], wide: [1.2, 5] }), [.74, .72, .65], .6); stain(o, times(scr, few), [.70, .69, .66], .7);
    emboss(o, gone, -.7); emboss(o, lines, -.7); stain(o, lines, [.45, .43, .40], .75); stain(o, blur(gone, 4, 9), [.74, .70, .62], .6);
    coat(o, gone, [.58, .56, .51], .9); coat(o, deep, [.17, .14, .11], .9); gloss(o, gone, .62); gloss(o, deep, .8); gloss(o, times(scr, few), .45, .6); gloss(o, lines, .6);
    return level(o, .42);
  },
  // Wallpaper of the fifties, printed with sprigs between pairs of stripes, two widths of it a tile; sun, damp and hands on it.
  async paper() {
    const a = flatten(await lay('acg:Wallpaper001C', { ao: 0 }), 60, .6, .3), m = flatten(await lay('acg:Wallpaper002B', { ao: 0 }), 90, .5, 0), old = flatten(await lay('decrepit_wallpaper', { bump: .7 }), 40, .96, .5), o = grain(grain(a, old, .22, .35), m, .55, 0);
    const leaf = (x, y, r, l, w, c) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 0C${w} ${-l * .3} ${w * .9} ${-l * .75} 0 ${-l}C${-w * .7} ${-l * .7} ${-w * .8} ${-l * .3} 0 0" fill="${c}"/>`;
    const sprig = f => `<g transform="scale(${f} 1)"><path d="M-9 34C-2 18 4 4 1 -20C0 -28 5 -33 9 -36" fill="none" stroke="#7f8569" stroke-width="2.4"/>${leaf(-4, 22, -58, 21, 8, '#8d9476')}${leaf(2, 8, 52, 24, 9, '#7f8769')}${leaf(2, -4, -44, 20, 8, '#99a083')}${leaf(2, -16, 66, 15, 6, '#8d9476')}<circle cx="11" cy="-38" r="7.5" fill="#b98d84"/><circle cx="8.5" cy="-41" r="4" fill="#caa49a"/><circle cx="14" cy="-34" r="2.6" fill="#a17269"/>${leaf(-3, -20, -28, 13, 4, '#b98d84')}</g>`;
    let art = ''; const cols = 8, rows = 6, cw = W / cols, rh = W / rows;
    for (let k = 0; k < cols; k++) { const x = k * cw; art += `<path d="M${x + 5} 0V${W}M${x + 12} 0V${W}" stroke="#b4ad97" stroke-width="2.2"/><path d="M${x + 8.5} 0V${W}" stroke="#a9b09c" stroke-width="1.1"/>`; for (let j = -1; j <= rows; j++) art += `<g transform="translate(${x + cw / 2 + 8} ${(j + (k & 1 ? .5 : 0) + .25) * rh})">${sprig(k & 1 ? -1 : 1)}</g>`; }
    const print = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}"><rect width="${W}" height="${W}" fill="#fff"/>${art}</svg>`)).removeAlpha().blur(.7).raw().toBuffer();
    const g = tone(grade(o, { lum: .44, keep: .15, contrast: .8, rough: [.80, .5], floor: 1 }), [1.07, 1, .84], .3), fade = noise(4, 71, 5), worn = noise(60, 72, 3), damp = noise(4, 73, 6), tide = Float32Array.from(damp, v => Math.exp(-(((v - .42) / .018) ** 2)));
    for (let i = 0; i < N; i++) { const k = clamp(.70 + fade[i] * .24 - Math.max(0, worn[i] - .25) * 1.1, .15, 1); for (let q = 0; q < 3; q++) g.c[i * 3 + q] *= lerp(1, lin(print[i * 3 + q]), k); }
    const seam = plane(x => Math.exp(-((((x + 40) % (W / 2)) - 3) ** 2) / 3)), lift = plane((x, y, i) => seam[i] * smooth(-.1, .5, fade[i]));
    stain(g, mask(damp, .25, .95), [.90, .85, .74]); stain(g, tide, [.84, .78, .66], .6); stain(g, mask(noise(3, 75, 5), -.3, .9), [.90, .87, .80]); stain(g, lift, [.6, .57, .5], .8); emboss(g, lift, 1.2); stain(g, runs(26, 76, { long: [150, 600], wide: [3, 14] }), [.90, .86, .75], .7);
    return level(even(g, 50, .7), .38);
  },
  // White glazed tiles of twelve centimetres, no two of one firing, brown in the joints.
  async lino() {
    const a = await lay('acg:Tiles036', { bump: 1 }), cell = W / 10, off = 0, r = random(81), tone = Array.from({ length: 100 }, () => [r(), r(), r(), r()]), slow = noise(4, 82, 5), fine = noise(30, 83, 4);
    const id = (x, y) => Math.floor(wrap(x + off) / cell) + 10 * Math.floor(wrap(y + off) / cell), edge = plane((x, y) => { const u = (x + off) % cell, v = (y + off) % cell; return Math.min(u, cell - u, v, cell - v); }), joint = Float32Array.from(edge, v => smooth(4.2, 1.6, v)), near = Float32Array.from(edge, v => smooth(16, 2, v));
    const o = grade(a, { lum: .46, keep: .1, hue: [1.03, 1, .93], contrast: .7, rough: [.2, .5], floor: .5 });
    for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) { const t = tone[id(x, y)], k = .88 + t[0] * .2 - (t[1] > .94 ? .1 : 0); for (let q = 0; q < 3; q++) o.c[i * 3 + q] *= k * (1 - (t[2] > .7 ? [0, .03, .13][q] : 0)); o.r[i] = .17 + t[3] * .12 + slow[i] * .07 + fine[i] * .03; o.n[i * 2] += (t[1] - .5) * .05 * (1 - joint[i]); o.n[i * 2 + 1] += (t[2] - .5) * .05 * (1 - joint[i]); }
    const craze = cracks(9, 85, { long: [50, 130], wide: .5, up: .3, wander: .1, fork: .012, only: (a, b, x, y) => id(Math.floor(a), Math.floor(b)) === id(Math.floor(x), Math.floor(y)) });
    stain(o, near, [.72, .66, .54], .6); stain(o, mask(slow, -.2, .9), [.91, .89, .83]); stain(o, joint, [.36, .30, .23], .85); stain(o, craze, [.45, .4, .33], .8); emboss(o, craze, -.6); gloss(o, joint, .8); gloss(o, craze, .6);
    return level(o, .40);
  },
  // Old drawn glass with the night behind it: a little wavy, a film of soot, drops that stand and drops that ran.
  async glass() {
    const o = blank(), slow = noise(3, 91, 4), film = drawn(18, 40, 92, 4), g = flatten(await lay('white_plaster_02'), 60, .9, 0), lg = luma(g), m = mean(lg), h = new Float32Array(N), r = random(94);
    const drop = (x, y, R, sq = 1) => { const q = Math.ceil(R * 1.4) + 1, cx = Math.round(x), cy = Math.round(y); for (let b = -q; b <= q; b++) for (let c = -q; c <= q; c++) { const d = ((cx + c - x) / R) ** 2 + ((cy + b - y) / (R * sq)) ** 2; if (d < 1) { const i = wrap(cy + b) * W + wrap(cx + c), v = R * .75 * Math.sqrt(1 - d); if (v > h[i]) h[i] = v; } } };
    for (let k = 0; k < 1500; k++) drop(r() * W, r() * W, 1.5 + 3 * r() ** 4, 1 + .25 * r());
    const trail = new Float32Array(N); for (let k = 0; k < 34; k++) { let x = r() * W; const y0 = r() * W, L = 80 + 380 * r(), R = 2.6 + 2 * r(); for (let q = 0; q < L; q++) { x += (r() - .5) * .9; const y = y0 + q, cx = Math.round(x); for (let c = -4; c <= 4; c++) { const i = wrap(Math.round(y)) * W + wrap(cx + c), t = Math.exp(-(((cx + c - x) / 2) ** 2)); h[i] = Math.max(h[i] * (1 - t), t * .8 * q / L); trail[i] = Math.max(trail[i], t); } if (r() < .05) drop(x, y, 1.2 + r()); } drop(x, y0 + L, R, 1.35); }
    for (let i = 0; i < N; i++) { const k = 1 + film[i] * .5 + slow[i] * .4 + (lg[i] / m - 1) * .8; o.c[i * 3] = .011 * k; o.c[i * 3 + 1] = .0158 * k; o.c[i * 3 + 2] = .0172 * k; o.r[i] = clamp(.115 + film[i] * .03 + slow[i] * .02 + (lg[i] / m - 1) * .06, .08, .15); }
    emboss(o, blur(slow, 14), 8); emboss(o, drawn(5, 60, 95, 2), 2.5); emboss(o, h, .55); gloss(o, mask(h, .3, 1), .13); gloss(o, trail, .08, .8);
    return level(o, .015);
  },
  // Privet: sprigs of small leaves laid over one another from the dark inside outward, each layer shading the last.
  async hedge() {
    const S = 320, atlas = await sprites('acg:LeafSet022', S), r = random(101), o = blank(), deep = new Float32Array(N).fill(-60), slow = noise(5, 103, 4), PX = W / 1.4; o.r.fill(.8);
    const unit = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sum = (a, j, b, k) => [a[0] * j + b[0] * k, a[1] * j + b[1] * k, a[2] * j + b[2] * k];
    // One leaf (x right, y down, z toward you): from its foot at `p` along `L`, its upper face toward `up`.
    const leaf = (p, L, up, long, wide, col) => {
      const s = atlas.list[Math.floor(r() * atlas.list.length)], X = unit(cross(L, up)), F = cross(X, L), face = F[2] < 0 ? -1 : 1, d = L[0] * X[1] - L[1] * X[0]; if (Math.abs(d) < .12) return;
      const R = Math.ceil(long + wide), px = Math.round(p[0]), py = Math.round(p[1]);
      for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
        const x = px + a - p[0], y = py + b - p[1], t = (x * X[1] - y * X[0]) / d / long, u = (L[0] * y - L[1] * x) / d / wide; if (t < 0 || t >= 1 || u <= -.5 || u >= .5) continue;
        const q = Math.floor(lerp(s.y1 - 1, s.y0, t)) * S + Math.floor(s.cx + u * s.w); if (atlas.a[q] < .5) continue;
        const bend = Math.abs(u) * 2, z = p[2] + (t * L[2] * long + u * X[2] * wide) + (bend * bend * .10 * wide - t * t * .16 * long) * face, i = wrap(py + b) * W + wrap(px + a); if (z <= deep[i]) continue; deep[i] = z;
        const nx = atlas.n[q * 2] * .7 - Math.sign(u) * bend * .28, ny = atlas.n[q * 2 + 1] * .7 + t * .3, nz = Math.sqrt(Math.max(.1, 1 - nx * nx - ny * ny)), n = [0, 1, 2].map(k => (X[k] * nx + L[k] * ny + F[k] * nz) * face);
        for (let k = 0; k < 3; k++) o.c[i * 3 + k] = atlas.c[q * 3 + k] * col[k]; o.n[i * 2] = n[0]; o.n[i * 2 + 1] = -n[1]; o.r[i] = (face > 0 ? .30 : .55) + atlas.r[q] * .18;
      }
    };
    for (let k = 0; k < 4400; k++) {                                                                                // (a shoot: pairs of leaves, each pair a quarter turn from the last, largest in the middle; the first thousand close the dark behind)
      const D = unit([(r() - .5) * 1.7, (r() - .75) * 1.5, .25 + r()]), side = unit(cross(D, [r() - .5, r() - .5, r() - .5])), other = cross(D, side), at = k < 1024 ? [(k % 32 + r()) * 32, ((k >> 5) + r()) * 32, -44 - r() * 8] : [r() * W, r() * W, -r() * 34], pairs = 3 + Math.floor(r() * 3), step = (.011 + r() * .006) * PX, tone = .65 + r() * .7, young = r() < .18, green = young ? [1.25 * tone, 1.2 * tone, .8 * tone] : [.8 * tone, .9 * tone, .95 * tone], dead = [1.7 * tone, .75 * tone, .5 * tone];
      for (let j = 0; j < pairs; j++) for (const w of [-1, 1]) { const A = j & 1 ? other : side, open = lerp(1.25, .45, j / (pairs - 1)) + (r() - .5) * .3, L = unit(sum(D, Math.cos(open), A, w * Math.sin(open))), long = (.030 + .016 * Math.sin((j + 1) / (pairs + 1) * Math.PI) + r() * .008) * PX; leaf(sum(at, 1, D, j * step), L, sum(D, 1, [r() - .5, r() - .5, r() - .5], .35), long, long * (.40 + r() * .1), r() < .008 ? dead : green); }
    }
    const low = blur(deep, 9), wide = blur(deep, 26), shade = plane((x, y, i) => clamp(.5 + (deep[i] - low[i]) * .028 + (deep[i] - wide[i]) * .016, .10, 1.1));      // (what lies behind its neighbours is in their shade)
    for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) o.c[i * 3 + q] *= shade[i];
    stain(o, mask(slow, -.4, .8), [.82, .86, .84]);
    return level(grade(even(o, 60, .5), { lum: .06, keep: .6, hue: [.82, 1.05, .66], contrast: 1, rough: [.45, 1], floor: .10, steep: .95 }), .06);
  },
  // Machine-made brick of the eighties of the last century but one, English garden-wall bond: a course of headers after every
  // five or six of stretchers. 27 courses and nine stretchers in two metres: 212 x 65 mm and joints of 9, as it was laid.
  async brick() {
    const red = await cut('red_brick', FACES.red, 110, 34), burnt = await cut('brick_wall_001', FACES.burnt, 110, 34), lime = flatten(await lay('white_plaster_rough_01', { ao: .5 }), 30, .95, .5), o = blank(), h = new Float32Array(N), r = random(131), CH = W / 27, CW = W / 9, HEAD = new Set([6, 13, 20, 26]);
    const crook = [noise(28, 132, 4).map(v => v * 1.0), noise(28, 133, 4).map(v => v * .8)], pit = noise(60, 134, 4), slow = noise(5, 135, 4), ll = luma(lime), lm = mean(ll);
    for (let i = 0; i < N; i++) { const k = clamp((ll[i] / lm) ** .8, .5, 1.6) * (1 + slow[i] * .22); for (let q = 0; q < 3; q++) o.c[i * 3 + q] = [.090, .106, .098][q] * k; o.r[i] = .66 + pit[i] * .05; o.n[i * 2] = lime.n[i * 2] * .3; o.n[i * 2 + 1] = lime.n[i * 2 + 1] * .3; h[i] = -1.55 + pit[i] * .35 + slow[i] * .35; }
    let odd = 0;
    for (let row = 0; row < 27; row++) {
      const head = HEAD.has(row), many = head ? 18 : 9, pitch = W / many, start = head ? CW * .25 : (odd++ % 2) * CW * .5, bag = [];
      for (let k = 0; k < many; k++) {
        // (no two dark ones side by side in a course: a cluster is known again two metres on)
        const pick = r(), f = pick < .62 ? red[Math.floor(r() * red.length)] : burnt[Math.floor(r() * burnt.length)], own = lum(...f.own), last = bag[bag.length - 1] || 1; let t = Math.exp(gauss(r) * .20) * (pick < .62 ? 1 : clamp((own / .085) ** .45, .62, 1.3)); if (r() < (head ? .2 : .11)) t *= .56; if (last < .75 && t < .75) t += .3; bag.push(t);
        const hue = gauss(r), base = [.188 * t, .128 * t * (1 + hue * .11), .086 * t * (1 + hue * .15)], cool = clamp((.8 - t) * 1.6); base[0] *= 1 - cool * .22; base[2] *= 1 + cool * .16;
        const half = head && r() < .5 ? 1 : 0, out = gauss(r) * .22, tx = gauss(r) * .022, ty = gauss(r) * .03, wet = r(), keep = pick < .62 ? 1.05 : .72, w = pitch - 5 + gauss(r) * .55, sh = 33.2 + gauss(r) * .4;
        lay1(f, { cx: start + (k + .5) * pitch + gauss(r) * .55, cy: (row + .5) * CH + gauss(r) * .35, w: head ? w : w, h: sh, lean: gauss(r) * .003, round: 2.2, crook, way: 1, flip: r() < .5 ? -1 : 1, tall: r() < .5 ? -1 : 1 }, (i, a, cover, u, v, sd) => {
          if (head) { const px = a % f.w, py = (a - px) / f.w; a = py * f.w + Math.floor(px * .48) + half * Math.floor(f.w * .5); }
          const rim = smooth(-3.6, -.2, sd); const g = clamp(lum(f.c[a * 3], f.c[a * 3 + 1], f.c[a * 3 + 2]), .2, 1.35); for (let q = 0; q < 3; q++) o.c[i * 3 + q] = lerp(o.c[i * 3 + q], base[q] * lerp(g, clamp(f.c[a * 3 + q], .2, 1.5), .45) ** keep * (1 - rim * .26), cover);
          o.n[i * 2] = lerp(o.n[i * 2], clamp(f.n[a * 2] * .55, -.4, .4) + tx, cover); o.n[i * 2 + 1] = lerp(o.n[i * 2 + 1], clamp(f.n[a * 2 + 1] * .55, -.4, .4) + ty, cover); o.r[i] = lerp(o.r[i], .57 + (f.r[a] - .8) * .35 + (wet - .5) * .09, cover); h[i] = lerp(h[i], out - Math.exp(clamp(sd, -9, 0) / 1.5) * .8, cover);
        });
      }
    }
    // Eighty years of chimneys: soot in the pores and on every upper edge, rain that washed it down, a little bloom of lime.
    const soot = noise(8, 136, 5), grime = noise(22, 141, 4), fine = noise(70, 137, 3), rain = runs(120, 138, { long: [60, 260], wide: [1.6, 7] }), damp = noise(7, 139, 5), bloom = times(mask(noise(11, 140, 5), .42, .8), mask(fine, -.3, .5));
    const skin = plane((x, y, i) => smooth(-.35, .75, soot[i] * .75 + grime[i] * .55 + fine[i] * .22)); coat(o, skin, [.056, .060, .060], .50); stain(o, mask(fine, .0, .8), [.80, .80, .81], .8); stain(o, rain, [.80, .81, .82], .55); coat(o, bloom, [.24, .235, .215], .20);
    emboss(o, blur(h, .6), .85); gloss(o, mask(damp, -.1, .7), .43, .8); gloss(o, rain, .36, .75);
    return cast(rows(even(o, 40, .82), 27, .9), [.160, .1385, .1015]);
  },
  // Welsh slates, ten inches by eight showing: ten courses of eight in two metres. Each hangs a little its own way, and one in
  // fifteen shines more than the rest, but only just: slates that throw the moon back lie on a roof like snow. Darker than the plain's
  // for the same reason. Two have slipped, moss sits along the lower edges.
  async slate() {
    const faces = await cut('grey_roof_tiles_02', FACES.slate, 124, 104, { ao: .3 }), o = blank(), h = new Float32Array(N).fill(-3.4), r = random(151), CH = W / 10, CW = W / 8, crook = [noise(24, 152, 4).map(v => v * 1.1), noise(30, 153, 5).map(v => v * 1.5)], damp = noise(6, 154, 5), riven = noise(18, 155, 5);
    for (let i = 0; i < N; i++) { for (let q = 0; q < 3; q++) o.c[i * 3 + q] = [.022, .024, .022][q]; o.r[i] = .6; }
    const SLIP = { 27: [13, .035], 62: [9, -.028] }, order = Array.from({ length: faces.length }, (_, k) => k).sort(() => r() - .5);
    // (from the eaves up: every course lies on the one below it)
    for (let row = 9; row >= 0; row--) for (let k = 0; k < 8; k++) {
      const id = row * 8 + k, f = faces[order[id % faces.length]], [down, lean] = SLIP[id] || [0, 0], g = gauss(r), t = Math.exp(g * .16), kind = r(), hue = kind < .22 ? [1.05, .975, 1.04] : kind < .34 ? [.975, 1.015, .975] : [1, 1, 1.01], tx = gauss(r) * .012, ty = gauss(r) * .016, wet = r() < .07 ? -.12 : r() * .16, broken = r() < .06 ? (r() < .5 ? -1 : 1) : 0;
      lay1(f, { cx: (k + .5 + (row & 1) * .5) * CW + gauss(r) * .8, cy: (row + .5) * CH + down - 5, w: CW - 2.6 + gauss(r) * .5, h: CH + 10, lean: lean + gauss(r) * .0025, round: 1.4, crook, soft: .6, flip: r() < .5 ? -1 : 1 }, (i, a, cover, u, v, sd) => {
        if (broken && u * broken + v > .78 + crook[0][i] * .05) return; const low = smooth(.40, .5, v), under = smooth(-.40, -.47, v);
        for (let q = 0; q < 3; q++) o.c[i * 3 + q] = lerp(o.c[i * 3 + q], [.112, .1125, .108][q] * t * hue[q] * clamp(lerp(lum(f.c[a * 3], f.c[a * 3 + 1], f.c[a * 3 + 2]), f.c[a * 3 + q], .5), .35, 1.35) ** .9 * (1 - low * .18), cover);
        o.n[i * 2] = lerp(o.n[i * 2], clamp(f.n[a * 2] * .5, -.3, .3) + tx, cover); o.n[i * 2 + 1] = lerp(o.n[i * 2 + 1], clamp(f.n[a * 2 + 1] * .5, -.3, .3) + ty, cover); o.r[i] = lerp(o.r[i], .70 + wet + (f.r[a] - .7) * .2, cover);
        h[i] = lerp(h[i], (v + .5) * 2.6 - Math.exp(clamp(sd, -9, 0) / .9) * .5 - under * 1.2, cover);
      });
    }
    // The shade each slate throws on the next, moss and dirt that settled there, damp in broad drifts.
    const lie = blur(h, 1, 3), shade = plane((x, y, i) => smooth(.15, 1.3, lie[wrap(y - 3) * W + x] - h[i])), moss = times(mask(noise(26, 156, 5), .12, .5), blur(shade, 5, 4).map(v => smooth(.10, .5, v))), crust = times(mask(noise(40, 157, 4), .46, .6), mask(noise(5, 158, 4), -.2, .5));
    stain(o, shade, [.34, .35, .35], .9); stain(o, mask(riven, -.4, .8), [.86, .87, .88]); coat(o, crust, [.17, .175, .15], .35); coat(o, moss, [.042, .054, .020], .8); emboss(o, blur(h, .7), .62); stain(o, mask(damp, -.3, .9), [.84, .86, .88]);
    gloss(o, mask(damp, .1, .8), .62, .5); gloss(o, moss, .92, .9); gloss(o, crust, .6, .6); gloss(o, shade, .6, .6);
    return cast(rows(even(o, 50, .8), 10, .85), [.0635, .067, .0665]);
  },
  // Deal boards of fourteen centimetres, tongued and grooved, straight as the mill cut them, nailed to a joist every forty; what
  // is left of varnish and lampblack on them, worn to the grain where feet and hands went. Neutral: the tint says tarred, scrubbed or painted.
  async planks() {
    const PITCH = W / 14, faces = await cut('wood_floor_worn', BOARDS, 72, W, { turned: true, ao: .4 }), o = blank(), h = new Float32Array(N), r = random(171), worn = noise(5, 172, 5), film = drawn(20, 60, 173, 4), fine = drawn(56, 40, 174, 3), order = Array.from({ length: faces.length }, (_, k) => k).sort(() => r() - .5);
    for (let k = 0; k < 14; k++) {
      const f = faces[order[k % faces.length]], off = Math.floor(r() * W), t = Math.exp(gauss(r) * .13), half = r() < .5, hue = gauss(r) * .05, tx = gauss(r) * .02, up = gauss(r) * .25, x0 = k * PITCH;
      for (let x = Math.floor(x0); x < x0 + PITCH; x++) for (let y = 0; y < W; y++) {
        const i = y * W + wrap(x), u = (x + .5 - x0) / PITCH, e = Math.min(u, 1 - u) * PITCH, px = clamp(Math.floor((half ? 1 - u : u) * 72), 0, 71), a = wrap(half ? off - y : y + off) * 72 + px, seam = smooth(1.5, .5, e);
        for (let q = 0; q < 3; q++) { const own = f.c[a * 3 + q], grey = lum(f.c[a * 3], f.c[a * 3 + 1], f.c[a * 3 + 2]); o.c[i * 3 + q] = [.176, .163, .141][q] * t * (1 + [hue, 0, -hue][q]) * clamp(lerp(grey, own, .22), .46, 1.4) ** .95; }
        o.n[i * 2] = (half ? -1 : 1) * clamp(f.n[a * 2], -.3, .3) * .8 + tx; o.n[i * 2 + 1] = (half ? -1 : 1) * clamp(f.n[a * 2 + 1], -.3, .3) * .8; o.r[i] = .55 + film[i] * .05; h[i] = up - Math.exp(-e / 1.1) * 1.3 - seam * 1.6;
        const j = Math.abs(((y + 102) % 204.8) - 102.4), n = Math.min(Math.abs(u - .22), Math.abs(u - .78)) * PITCH, nail = smooth(2.1, 1.1, Math.hypot(j - 2 * Math.sin(k * 5 + (u > .5 ? 2 : 0)), n)); if (nail) { for (let q = 0; q < 3; q++) o.c[i * 3 + q] *= 1 - nail * .5; h[i] -= nail * .8; o.r[i] += nail * .1; }
        for (let q = 0; q < 3; q++) o.c[i * 3 + q] *= 1 - seam * .80;
      }
    }
    // (the ends of boards: half of them are joined somewhere in the picture, over a joist)
    for (let k = 0; k < 14; k++) if (r() < .5) { const y0 = Math.round((Math.floor(r() * 5) + .5) * 204.8 + .5), x0 = Math.ceil(k * PITCH + 1), x1 = Math.floor((k + 1) * PITCH - 1); for (let x = x0; x < x1; x++) for (let b = -1; b <= 1; b++) { const i = wrap(y0 + b) * W + x; for (let q = 0; q < 3; q++) o.c[i * 3 + q] *= b ? .75 : .3; h[i] -= b ? .4 : 1.2; } }
    const rim = plane((x, y, i) => { const u = (x + .5) % PITCH, e = Math.min(u, PITCH - u); return smooth(13 + fine[i] * 8, 1, e); }), old = drawn(9, 90, 175, 5), foot = noise(7, 176, 5); stain(o, rim, [.70, .69, .68], .75); stain(o, mask(old, -.3, .7), [.72, .71, .70]);
    const scuff = mask(worn, -.1, .7), black = mask(film, .05, .8);
    stain(o, black, [.76, .76, .78]); coat(o, times(scuff, mask(foot, -.3, .5)), [.23, .215, .19], .34); stain(o, mask(fine, .1, .9), [.80, .80, .80]); emboss(o, h, .8); emboss(o, fine, .5);
    gloss(o, scuff, .66, .7); gloss(o, black, .44, .7);
    return cast(rows(even(o, 60, .7), 14, .5, true), [.170, .160, .1395]);
  },
  // Woven pile with thirty years of feet on it: napped this way and that, thin where it was walked.
  async carpet() {
    const a = mingle(flatten(await lay('acg:Carpet016', { repeat: 2, bump: 1.3 }), 30, .97, .7), { f: 4 }), f = flatten(await lay('acg:Fabric030', { repeat: 2, bump: 1.2 }), 30, .97, .6), o = grade(even(grain(a, f, .8, .6), 24, .9), { lum: .34, keep: .1, hue: [1.04, 1, .92], contrast: 1.2, rough: [.93, .4], floor: .4 });
    const nap = noise(6, 111, 5), slow = noise(4, 113, 5), wear = mask(noise(5, 115, 5), .1, .6), spill = noise(5, 117, 6), fleck = noise(90, 119, 2);
    stain(o, mask(nap, -.25, .25), [.93, .93, .94]); stain(o, mask(slow, -.4, .9), [.90, .88, .84]); stain(o, mask(fleck, .3, .6), [.72, .70, .66], .6); coat(o, wear, [.36, .345, .31], .16); stain(o, Float32Array.from(spill, v => Math.exp(-(((v - .5) / .03) ** 2))), [.80, .75, .66], .5);
    for (let i = 0; i < N; i++) { const k = 1 - wear[i] * .45; o.n[i * 2] *= k; o.n[i * 2 + 1] *= k; } gloss(o, wear, .8);
    return level(o, .32);
  }
};
// The cut-out sprigs of an ambientCG leaf atlas, at size S: where each lies, its colour, normal, roughness and opacity.
async function sprites(id, S) {
  const f = await source(id), name = id.slice(4), dir = path.join(RAW_DIR, 'textures', id.replace(':', '_')), at = path.join(dir, 'Opacity.jpg');
  if (!fs.existsSync(at)) fs.writeFileSync(at, unzip(fs.readFileSync(path.join(dir, name + '.zip')), '_Opacity.jpg'));
  const [c, n, r, o] = await Promise.all([f.diff, f.nor, f.rough, at].map(p => fit(p, S, S))), M = S * S, a = Float32Array.from({ length: M }, (_, i) => o[i * 3] / 255), id2 = new Int32Array(M).fill(-1), list = [];
  for (let s = 0; s < M; s++) if (a[s] >= .5 && id2[s] < 0) {                                                       // (each island of the cut-out is one sprig)
    const b = { x0: S, y0: S, x1: 0, y1: 0 }, todo = [s]; let count = 0; id2[s] = list.length;
    while (todo.length) { const p = todo.pop(), x = p % S, y = (p - x) / S; count++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x + 1); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y + 1); for (const q of [p - 1, p + 1, p - S, p + S]) if (q >= 0 && q < M && a[q] >= .5 && id2[q] < 0) { id2[q] = list.length; todo.push(q); } }
    if (count > M * .002) list.push({ ...b, w: b.x1 - b.x0, h: b.y1 - b.y0, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 });
  }
  return { list, a, c: Float32Array.from(c, lin), n: Float32Array.from({ length: M * 2 }, (_, i) => n[(i >> 1) * 3 + (i & 1)] / 127.5 - 1), r: Float32Array.from({ length: M }, (_, i) => r[i * 3] / 255) };
}
// One file out of a zip, by the end of its name (only its bytes are used, never its path).
function unzip(b, tail) {
  let e = b.length - 22; while (e > 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  for (let k = 0, p = b.readUInt32LE(e + 16), n = b.readUInt16LE(e + 10); k < n; k++) {
    const len = b.readUInt16LE(p + 28), name = b.toString('utf8', p + 46, p + 46 + len);
    if (name.endsWith(tail)) { const at = b.readUInt32LE(p + 42), from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), d = b.subarray(from, from + b.readUInt32LE(p + 20)); return b.readUInt16LE(p + 10) ? zlib.inflateRawSync(d) : d; }
    p += 46 + len + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  throw new Error('no ' + tail + ' in the zip');
}
// How a surface is packed, where the usual is not right: webp quality of [colour, normal], and how much texel-wide detail goes.
const PACK = { brick: { q: [82, 78], relief: .35, colour: .12 }, slate: { q: [82, 80], relief: .3, colour: .1 }, planks: { q: [80, 74], relief: .4, colour: .15 }, render: { q: [80, 74], relief: .5 }, concrete: { q: [84, 84], relief: .3 }, paint: { q: [86, 86], relief: .2 }, paper: { q: [84, 74], relief: .5 }, lino: { q: [88, 88], relief: .2 }, glass: { q: [80, 94], relief: 0 }, hedge: { q: [78, 74], relief: .3, colour: .1 }, carpet: { q: [70, 64], relief: .8, colour: .4 } };

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LAYERS); let big = 0, small = 0;
  for (const name of names) { if (!LAYERS[name]) { console.error('no such surface:', name); process.exitCode = 1; continue; } const s = await write(name, await LAYERS[name](), PACK[name]); big += s[0] + s[1]; small += s[2] + s[3]; }
  console.log(`${names.length} surfaces: 1024 ${(big / 1e6).toFixed(2)} MB, 512 ${(small / 1e6).toFixed(2)} MB`);
}
