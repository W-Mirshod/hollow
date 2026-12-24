// The Hollow: the shapes of the two southern belfries (public/abyss/belfry-water.js puts them down): the Drowned one with
// its lake, dam and sunken nave, and the one of Whispers with its silk and its four chimes.
//   node scripts/abyss/build/belfry-water.mjs [name ...]
// Every maker takes a level of detail (0 fine, 1, 2 coarse). Nothing here may read as a cross: ribs come in fives and
// eights, windows have petals instead of transoms, bracing runs one way only.
import { Shape, box, lathe, cylinder, tube, sheet as kitSheet, extrude, carve, S, rng, noise, fbm, warp, split, normals, put, clamp, lerp, smooth, build } from '../kit.mjs';

const { sin, cos, abs, max, min, hypot, atan2, sqrt, floor, round, PI } = Math, TAU = PI * 2, { range } = { range: (n, f) => Array.from({ length: n }, (_, i) => f(i)) };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[min(l, v.length - 1)];
const merge = (...list) => { const m = { p: [], n: [], uv: [], i: [] }; for (const q of list) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
const sheet = (fn, nu, nv, o = {}) => { const m = normals(kitSheet(fn, nu, nv, { ...o, double: false }), 180); return o.double === false ? m : merge(m, flip(m)); };
const uvs = (m, k) => ({ ...m, uv: m.uv.map(v => v * k) });       // the surface drawn larger (k < 1)
const rod = (pts, r, seg = 4, cap = false) => tube(pts.map(p => [p[0], p[1], p[2], p[3] ?? r]), seg, { cap });
// Points of a curve through `pts` (each [x, y, z, r]), n a piece.
const curve = (pts, n) => { const out = []; for (let k = 0; k + 1 < pts.length; k++) { const [a, b, c, d] = [pts[max(0, k - 1)], pts[k], pts[k + 1], pts[min(pts.length - 1, k + 2)]]; for (let i = 0; i < n; i++) { const t = i / n; out.push(b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); } } out.push(pts[pts.length - 1]); return out; };

/* ---------------------------------------------------------------- pointed openings, cut into a wall */
const arch = (u, w, k = 2) => { const R = w * k, d = abs(u) + R - w; return sqrt(max(0, R * R - d * d)); };
const pointed = (x, y0, w, spring, k = 2, n = 4) => [[x - w, y0], [x + w, y0], ...range(2 * n + 1, i => { const u = w * cos(i / (2 * n) * PI); return [x + u, spring + arch(u, w, k)]; })];
const archLine = (w, spring, k, n) => range(2 * n + 1, i => { const u = w * cos(i / (2 * n) * PI); return [u, spring + arch(u, w, k)]; });
// An upright wall along x, its middle at x = 0: top is its height, or its broken top edge as points from right to left.
const wall = (w, y0, top, thick, holes = [], cell = 2.4, course = .5) => split(uvs(extrude([[-w / 2, y0], [w / 2, y0], ...(typeof top === 'number' ? [[w / 2, top], [-w / 2, top]] : top)], thick, { holes }), course), cell);
const round4 = k => { const a = k * PI / 2; return (d, y = 0) => ({ at: [sin(a) * d, y, cos(a) * d], rot: [0, a, 0] }); };

/* ---------------------------------------------------------------- weather */
// Pale stone below ground: grey crust, water running down, and on what stood in the lake the marks of every level it had.
const BLOOD = [.2, .075, .06], STONE = [1.02, 1.03, 1.04], ASHLAR = [1.95, 1.9, 1.8];
const stained = ({ base = STONE, tides = [1.3], up = 0, streak = .45, patch = .3, size = 1, seed = 3, crust = .35 } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul3(base, 1 + fbm(x / (4 * size), y / (3 * size), z / (4 * size), seed) * patch * 2);
  const side = 1 - abs(ny), run = smooth(.02, .6, noise(x * 1.3 / size, y * .08 / size, z * 1.3 / size, seed + 7)) * side;
  c = mix3(c, mul3(c, [.44, .46, .46]), run * streak);
  c = mix3(c, mul3(base, [1.25, 1.24, 1.18]), smooth(.5, .95, ny) * smooth(-.2, .3, fbm(x / 1.6, y, z / 1.6, seed + 11)) * crust);
  const w = noise(x * .8, 0, z * .8, seed + 3) * .12, drip = max(0, noise(x * 2.6, y * .1, z * 2.6, seed + 5));
  tides.forEach((t, i) => {
    const d = y - t - w;
    if (i === 0) c = mix3(c, mul3(base, BLOOD), smooth(.3, -.25, d) * .86);
    else c = mix3(c, mul3(base, BLOOD), (smooth(.16, .02, abs(d)) * .7 + smooth(-2.2 * (.3 + drip), 0, d) * (d < 0 ? 1 : 0) * .5) * side);
  });
  if (up) c = mix3(c, mul3(base, [.62, .42, .36]), smooth(up, 0, y + noise(x * .5, y * .2, z * .5, seed + 8) * up * .4) * .7);
  return c;
};
const flesh = (x, y, z) => mul3([.62, .6, .62], .8 + fbm(x * 1.4, y * .8, z * 1.4, 21) * .7);

const parts = {};

/* ================================================================ the Drowned Belfry */
// A square tower of three stages, its open bell stage and what is left of a spire of bare stone ribs, sunk on one side
// until it leans 9.5 degrees out over the lake (toward -x +z). The artery comes in from behind (-z), breaks the wall and
// climbs to the bells. The bell fell through the side it leans to.
const LEAN = { a: 9.5 * PI / 180, x: -.72, z: .694 };
function leaning(s) {
  const c = cos(LEAN.a), n = sin(LEAN.a), { x: ux, z: uz } = LEAN, turn = (a, k, point) => { const u = a[k] * ux + a[k + 2] * uz, y = a[k + 1], u1 = u * c + y * n, y1 = y * c - u * n; a[k] += (u1 - u) * ux; a[k + 2] += (u1 - u) * uz; a[k + 1] = point ? max(-.12, y1) : y1; };
  for (const g of s.groups.values()) for (let k = 0; k < g.p.length; k += 3) { turn(g.p, k, true); turn(g.n, k, false); }
  return s;
}
parts.belfry_drowned = levels(l => {
  const s = new Shape(), r = rng(5), cell = by(l, 5.4, 8, 30), arcs = by(l, 4, 2, 1), T = stained({ base: ASHLAR, tides: [1.35, 3.5, 5.4, 8.6], up: 13, seed: 4, size: 1.7, patch: .34 }), T2 = stained({ tides: [1.35, 3.5, 5.4, 8.6], up: 13, seed: 9, size: 1.4 });
  const ashlar = (m, o, tint = T) => s.add(m, 'slate', { ...o, tint }), trim = (m, o, tint = T2) => s.add(m, 'stone', { ...o, tint });
  const shut = mul3(ASHLAR, .36);
  for (let k = 0; k < 4; k++) {
    const on = round4(k);
    // the foot: thick walls, the portal in front, a blind arch on the sides
    ashlar(wall(k % 2 ? 8.8 : 12, -1.6, 10, 1.7, k === 0 ? [pointed(0, -1.6, 1.95, 3.1, 1.75, arcs + 1)] : [], cell), on(5.15));
    if (l < 2 && k % 2) for (const e of [1, .62]) trim(rod(archLine(2.6 * e, 4.4, 1.9, arcs).map(p => [p[0], p[1], 0]).concat([[-2.6 * e, -1, 0]]), .2 * e, 4), on(6.05));
    // the middle stage: three deep lancets a side, closed long ago
    ashlar(wall(9.9, 10, 22.4, .7, by(l, [-2.45, 0, 2.45], [-2.45, 0, 2.45], []).map(x => pointed(x, 12, .8, 18.2 + (x ? 0 : 1), 2, arcs)), cell), on(4.65));
    if (l < 2) ashlar(wall(7.8, 11.4, 21.6, .3, [], cell * 2), on(4), shut);
    // the bell stage: open on every side; toward the lake (3) the bell took the pillar between the two openings with it
    const torn = [[-3.1, 24.6], [2.7, 24.2], [3.3, 26.4], [2.9, 28.2], [3.5, 30.4], [2.2, 32.3], [.7, 31.7], [-.3, 32.9], [-1.9, 32.2], [-2.6, 30.2], [-3.4, 27.6]];
    ashlar(wall(9, 22.4, 34.4, 1, k === 3 ? [torn] : [-1.9, 1.9].map(x => pointed(x, 24.6, 1.18, 29.6, 2, arcs)), cell), on(4));
    if (l < 2 && k !== 3) for (const x of [-1.9, 1.9]) trim(rod([[x + 1.34, 24.4, 0], ...archLine(1.34, 29.6, 2, arcs).map(p => [p[0] + x, p[1], 0]), [x - 1.34, 24.4, 0]], .16, by(l, 4, 3)), on(4.55));
    // ledges between the stages
    for (const [y, w, h] of by(l, [[10, 12.7, .5], [22.2, 10.6, .55], [34.2, 9.9, .7], [23.1, 10, .25]], [[10, 12.7, .5], [22.2, 10.6, .55], [34.2, 9.9, .7]], [[22.2, 10.4, .5], [34.2, 9.9, .7]])) trim(split(box(w, h, 1.1), by(l, 4.5, 9, 99)), on(w / 2 - .55, y));
    // a parapet of pointed teeth, some gone
    if (l < 2) for (let i = 0; i < 7; i++) if (!(k === 3 && i > 1 && i < 5) && !(k === 0 && i < 2) && r() > .1) { const h = 1.5 + r() * .5; trim(warp(box(.95, h, .5), (x, y, z) => [x * (y > h * .6 ? .1 : 1), y, z * (y > h * .6 ? .4 : 1)]), { at: [sin(k * PI / 2) * 4.45 + cos(k * PI / 2) * (i - 3) * 1.2, 34.9, cos(k * PI / 2) * 4.45 - sin(k * PI / 2) * (i - 3) * 1.2], rot: [0, k * PI / 2, 0] }); }
  }
  // the portal: three orders of round stone, a steep gable over them, an eye in it
  for (const [w, z, q] of by(l, [[2.12, 6.05, .24], [2.5, 6.35, .26], [2.92, 6.62, .3]], [[2.12, 6.05, .24], [2.8, 6.5, .34]], [])) trim(rod([[w, -1, 0], ...archLine(w, 3.1, 1.75, by(l, 6, 3)).map(p => [p[0], p[1], 0]), [-w, -1, 0]], q, by(l, 5, 4)), { at: [0, 0, z] });
  if (l < 2) {
    for (const e of [-1, 1]) trim(split(box(.55, 7.6, .8, .08), by(l, 2.4, 9)), { at: [e * 3.55, 5.1, 6.2], rot: [0, 0, e * .5] });
    trim(extrude([[-2.9, 6.1], [0, 6.9], [2.9, 6.1], [0, 11.3]], .5), { at: [0, 0, 5.9] });
    trim(lathe([[.5, 0], [.86, .06], [.9, .2], [.62, .3], [.5, .16]], by(l, 14, 8)), { at: [0, 8.5, 6.1], rot: [PI / 2, 0, 0] });
    trim(cylinder(.34, 2, 5, { top: .02 }), { at: [0, 11.2, 6.1] });
  }
  // buttresses, stepping in at every stage, a pinnacle on each corner but the two the spire broke off
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const [d, y0, y1, w] of by(l, [[1.5, -1.6, 9.2, 1.6], [1.05, 9.2, 20.8, 1.35], [.62, 20.8, 31, 1.15]], [[1.5, -1.6, 9.2, 1.6], [1.05, 9.2, 20.8, 1.35], [.62, 20.8, 31, 1.15]], [[1.4, -1.6, 14, 1.6], [.8, 14, 31, 1.3]])) for (const q of [0, 1]) {
      const half = y0 < 9 ? 6 : y0 < 20 ? 5 : 4.5, m = uvs(split(box(w, y1 - y0, d + 1), by(l, 5.2, 9, 99)), .5), slope = warp(m, (x, y, z) => [x, y > y1 - y0 - .01 && z > 0 ? y - d * 1.15 : y, z], 30);
      ashlar(slope, { at: q ? [sx * (half + d / 2 - .5), y0, sz * (half - w / 2 - .05)] : [sx * (half - w / 2 - .05), y0, sz * (half + d / 2 - .5)], rot: [0, q ? sx * PI / 2 : sz > 0 ? 0 : PI, 0] });
    }
    const whole = sx > 0 || sz < 0, h = sx > 0 && sz > 0 ? 3.4 : 7.6; if (!whole) continue;
    trim(lathe([[.85, 0], [.85, h * .42], [1.02, h * .44], [1.02, h * .5], [.7, h * .52], ...(h > 5 ? [[.06, h]] : [[.6, h], [0, h - .4]])], by(l, 8, 6, 4), { hard: 30 }), { at: [sx * 4.3, 33.6, sz * 4.3] });
    if (!l && h > 5) for (let i = 0; i < 6; i++) { const y = lerp(h * .56, h * .95, i / 6), q = lerp(.66, .1, i / 9), a = i * 2.4; trim(box(.2, .22, .2), { at: [sx * 4.3 + sin(a) * q, 33.6 + y, sz * 4.3 + cos(a) * q], rot: [.6, a, .3] }); }
  }
  // the spire: eight bare ribs and the rings that held them; it snapped toward the lake
  const top = 60, foot = 34.4, R = y => 4.1 * (1 - (y - foot) / (top - foot)) ** .92, at = (k, y, o = 0) => { const a = (k + .5) / 8 * TAU, q = R(y) + o; return [sin(a) * q, y, cos(a) * q]; };
  const ends = [39.4, 47.5, 55.2, 56.4, 54.8, 48.6, 41.2, 37.6];        // (k = 0 looks to +z, then round by +x: the far side stands tallest)
  ends.forEach((e, k) => {
    const n = by(l, 6, 4, 2); trim(rod(range(n + 1, i => { const y = lerp(foot, e, i / n), p = at(k, y), j = l > 1 ? 0 : .1; return [p[0] + noise(y, k, 1, 3) * j, y, p[2] + noise(y, k, 5, 3) * j, lerp(.42, .2, (y - foot) / (top - foot))]; }), .3, by(l, 5, 4, 3), true));
    if (!l) for (let y = foot + 1.6; y < e - .8; y += 2.6) { const p = at(k, y, .5), a = (k + .5) / 8 * TAU; trim(warp(box(.3, .34, .62), (x, yy, z) => [x * (z > 0 ? .4 : 1), yy + (z > 0 ? .3 : 0), z]), { at: p, rot: [0, a, 0] }); }
  });
  for (const y of by(l, [38, 42.6, 47, 51], [38, 42.6, 47, 51], [42.6, 47])) for (let k = 0; k < 8; k++) {
    if (ends[k] < y || ends[(k + 1) % 8] < y) continue; const a = at(k, y), b = at((k + 1) % 8, y); trim(rod([a, b], .2, by(l, 4, 3)));
    const y1 = y + 3.6; if (l || ends[k] < y1 || ends[(k + 1) % 8] < y1) continue;   // a pointed light between two ribs
    const c = at(k, y1), d = at((k + 1) % 8, y1), m = a.map((v, j) => (v + b[j] + c[j] + d[j]) / 4); trim(rod([a, [lerp(a[0], c[0], .55) * .97, y + 2, lerp(a[2], c[2], .55) * .97], [(c[0] + d[0]) / 2, y1 - .3, (c[2] + d[2]) / 2], [lerp(b[0], d[0], .55) * .97, y + 2, lerp(b[2], d[2], .55) * .97], b], .11, 3)); trim(rod([[(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2], m], .09, 3));
  }
  if (l < 2) trim(lathe([[0, 0], [4.4, 0], [4.4, .5], [3.4, .7], [3.3, .5], [0, .45]], 8, { from: PI / 8, hard: 30 }), { at: [0, 34, 0] });
  // inside the bell stage: the floor, the beam the bell hung from, broken, its rope still down the wall
  s.add(box(7.4, .5, 7.4), 'planks', { at: [0, 23.2, 0], tint: [.55, .5, .47] });
  if (l < 2) {
    for (const [z, x0, x1, dip] of [[-1.9, -3.8, 3.8, 0], [1.7, -5.6, 3.8, -1.5]]) s.add(split(box(x1 - x0, .7, .6, .06), 2), 'planks', { at: [(x0 + x1) / 2, 31.4 + dip / 2, z], rot: [0, 0, -dip / 9], tint: [.8, .72, .66] });
    s.add(rod(curve([[-5.1, 29.8, 1.7, .07], [-5.5, 27, 2, .07], [-5.4, 23.5, 2.1, .07], [-5.6, 16, 1.7, .07], [-6.35, 9.6, 1.9, .07], [-6.7, 5.4, 1.7, .07]], by(l, 4, 2)), .07, 3), 'iron', { tint: [.7, .62, .56] });
  }
  // the foot's room: a ceiling of joists, two ledges for candles above every tide
  s.add(box(9, .3, 9), 'planks', { at: [0, 9, 0], tint: [.5, .44, .4] });
  if (!l) { for (let i = -3; i <= 3; i++) s.add(box(.34, .4, 8.8), 'planks', { at: [i * 1.25, 8.62, 0], tint: [.72, .64, .58] }); for (const e of [-1, 1]) trim(split(box(.7, .3, 5.4, .05), 1.5), { at: [e * 4.05, 2.2, .3] }); }
  // the artery: a torn lip of masonry and flesh where it goes in, vessels up the wall to the bells, where they knot
  const lip = lathe([[3.2, -.4], [3.15, .3], [2.75, 1.3], [2.2, 2.3], [1.95, 2.9], [1.7, 3.1]], by(l, 22, 12, 7), { hard: 180 });
  s.add(warp(lip, (x, y, z) => { const a = atan2(x, z), k = 1 + noise(sin(a) * 2.2, y * .7, cos(a) * 2.2, 14) * .24 * (y < 2.6 ? 1 : .3); return [x * k, y + noise(sin(a) * 3, 1, cos(a) * 3, 15) * .3, z * k]; }, 180), 'flesh', { at: [0, .7, -5.9], rot: [-PI / 2, 0, 0], tint: flesh });
  if (l < 2) for (let i = 0; i < by(l, 17, 8); i++) { const a = (i / by(l, 17, 8) - .5) * PI * 1.25, q = 3.1 + r() * .55, b = .5 + r() * .75; trim(box(b * 1.3, b * .7, b, .06), { at: [sin(a) * q, .5 + cos(a) * q, -6 - r() * .7], rot: [r() - .5, r() * 3, -a + (r() - .5) * .5] }); }
  if (l < 2) s.add(warp(lathe([[2.1, -.2], [1.8, .5], [1, 1.15], [0, 1.4]], by(l, 14, 8), { hard: 180 }), (x, y, z) => { const k = 1 + noise(x, y * 2, z, 31) * .35; return [x * k, y * k, z * k]; }, 180), 'flesh', { at: [0, 1.1, -4.4], rot: [PI / 2, 0, 0], tint: flesh });
  const out = y => -(y < 10 ? 6 : y < 22.4 ? 5 : 4.5) - .1, veins = [[[-.6, 2], [-1.5, 7], [-.4, 13], [-1.9, 19], [-2, 24.8]], [[.5, 2.4], [1.2, 8.5], [2.6, 14], [1.5, 20], [2.1, 25]], [[1.7, 1.6], [3.2, 6], [3.3, 11], [3.5, 17.5], [2.8, 22.8], [2.4, 26]], [[-1.8, 1.4], [-3.3, 5], [-2.9, 11], [-3.6, 16.5], [-3, 23], [-2.4, 27]], [[-.4, 13], [.4, 17], [-.1, 22.6], [1.2, 25]]];
  veins.slice(0, by(l, 5, 4, 2)).forEach((v, i) => {
    const n = v.length, pts = v.map(([x, y], j) => { const q = lerp([.56, .5, .38, .34, .2][i], [.2, .18, .13, .12, .1][i], j / (n - 1)); return [x, y, out(y) - q * .45 - (abs(y - 10) < 1.6 || abs(y - 22.5) < 1.6 ? .35 : 0), q]; }), e = pts[n - 1];
    s.add(tube(curve([...pts, [e[0] * .8, 27.6, -3.6, e[3]], [e[0] * .2, 28.4, -.5, e[3] * 1.2]], by(l, 3, 2, 1)), by(l, 6, 5, 3), { cap: false }), 'flesh', { tint: flesh });
  });
  if (!l) for (let i = 0; i < 9; i++) { let x = (i - 4) * .85, y = 5 + (i * 7 % 5) * 2.6; const n = range(5, j => { const q = [x, y, out(y) - .06 - (abs(y - 10) < 1 || abs(y - 22.5) < 1 ? .3 : 0), .13 - j * .025]; x = clamp(x + (r() - .5) * 2.4, -3.4, 3.4); y += 1.2 + r() * 1.3; return q; }); s.add(tube(curve(n, 2), 3, { cap: false }), 'flesh', { tint: flesh }); }
  s.add(warp(lathe([[0, -1.2], [.75, -.8], [1.05, 0], [.8, .85], [0, 1.25]], by(l, 12, 7, 5), { hard: 180 }), (x, y, z) => { const k = 1 + noise(x * 1.5, y * 1.5, z * 1.5, 41) * .4; return [x * k, y * k, z * k]; }, 180), 'flesh', { at: [0, 28.6, 0], tint: flesh });
  return leaning(s).shade({ rays: by(l, 28, 28, 40), reach: 5, dark: .34 });
});

/* ---------- the lake's rim: low walls that hold it in ---------- */
// Coursed stone with a coping, a band of laid skulls let into its outer side (+z). The lake has run over them for years.
const spilt = (seed, tides = [.2]) => { const T = stained({ base: ASHLAR, tides, seed, patch: .4, crust: .5 }); return (x, y, z, nx, ny, nz) => { let c = T(x, y, z, nx, ny, nz); const over = smooth(.12, .42, noise(x * 1.15, y * .12, 0, seed + 20)); return mix3(c, mul3(ASHLAR, BLOOD), over * smooth(0, 1.2, y) * .85); }; };
for (const [name, seed, gap] of [['lake_wall_a', 11, -1], ['lake_wall_b', 12, 3]]) parts[name] = levels(l => {
  const s = new Shape(), r = rng(seed), T = spilt(seed), C = (x, y, z, nx, ny, nz) => mul3(T(x, y, z, nx, ny, nz), .6);
  s.add(warp(uvs(split(box(6.2, 1.34, .92), by(l, 1.3, 3.2, 99)), .62), (x, y, z) => [x, y, z * (1.24 - .24 * smooth(0, .6, y)) + noise(x * .9, y, z, seed) * .05]), 'slate', { tint: T });
  if (l < 2) s.add(box(5.6, .7, .06), 'skulls', { at: [0, .3, .485], tint: (x, y, z) => mix3([.78, .74, .68], BLOOD, smooth(.05, .45, noise(x * 1.15, y * .12, 0, seed + 20)) * .8) });
  if (l < 2) { for (const y of [.2, .98]) s.add(box(5.9, .11, .2, l ? 0 : .02), 'stone', { at: [0, y, .5], tint: C }); for (const x of [-2.86, -.95, .95, 2.86]) s.add(box(.2, .7, .19), 'stone', { at: [x, .3, .5], tint: C }); }
  if (l) s.add(split(box(6.2, .22, 1.24), by(l, 1.5, 1.5, 99)), 'stone', { at: [0, 1.3, 0], tint: C });
  else for (let i = 0, x = -3.1; i < 6; i++) { const w = i === 5 ? 3.1 - x : .8 + r() * .5, lost = i === gap; s.add(warp(split(box(w - .03, .2 + r() * .07, 1.2 + r() * .14, .035), .9), (a, b, c) => [a, b + noise(a * 2 + i, b, c * 2, seed) * .03, c]), 'stone', { at: lost ? [x + w / 2, .1, 1.05] : [x + w / 2, 1.3 + r() * .03, (r() - .5) * .08], rot: lost ? [1.05, .2, .1] : [(r() - .5) * .05, (r() - .5) * .04, (r() - .5) * .05], tint: C }); x += w; }
  if (!l) for (let i = 0; i < 5; i++) s.add(box(.5 + r() * .5, .26 + r() * .2, .3 + r() * .2, .05), 'stone', { at: [-2.7 + i * 1.3 + r() * .3, 0, (r() < .5 ? -1 : 1) * (.62 + r() * .1)], rot: [(r() - .5) * .3, r() * .6, (r() - .5) * .3], tint: C });
  return s.shade({ reach: 1.2, dark: .3 });
});
// A pier at either side of a way in: a stone post with a shallow dish on its head, for fire.
parts.lake_pier = levels(l => {
  const s = new Shape(), T = stained({ tides: [.35, 1.35], seed: 17, up: 2 }), A = stained({ base: ASHLAR, tides: [.35, 1.35], seed: 16, up: 2 });
  s.add(warp(uvs(split(box(1.05, 1.75, 1.05, l ? 0 : .05), by(l, .9, 9)), .62), (x, y, z) => { const k = 1.12 - .12 * smooth(0, .5, y); return [x * k + noise(x, y * 1.4, z, 5) * .03, y, z * k]; }), 'slate', { tint: A });
  s.add(lathe([[.74, 0], [.76, .16], [.56, .24], [.42, .3], [.4, .42], [.62, .56], [.72, .7], [.66, .72], [.5, .62], [0, .58]].filter((_, i) => l < 2 || i % 2 === 0), by(l, 12, 8, 5), { hard: 30 }), 'stone', { at: [0, 1.72, 0], tint: T });
  if (l < 2) for (const e of [-1, 1]) s.add(warp(box(.12, 1.7, .22), (x, y, z) => [x, y, z * (y > 1 ? .7 : 1)]), 'iron', { at: [e * .58, 0, 0], tint: [.8, .7, .62] });
  return s.shade({ reach: .9 });
});
// The leaf between two piers: five planks one on the other, iron-bound. It sinks into its slot when the lake has gone.
parts.lake_leaf = levels(l => {
  const s = new Shape(), T = (x, y, z) => mix3(mul3([.86, .76, .68], 1 + noise(x * .4, floor(y / .3) * 3, 1, 6) * .4), [.3, .13, .1], smooth(.1, .5, noise(x * 1.4, y * .3, 2, 9) + .16) * .8);
  if (l) s.add(split(box(4.4, 1.5, .24), by(l, 1.5, 99)), 'planks', { tint: T }); else for (let i = 0; i < 5; i++) s.add(warp(split(box(4.4, .285, .22, .02), 1.2), (x, y, z) => [x, y + noise(x, i, 0, 3) * .02, z + noise(x * .5, i * 3, 0, 4) * .03]), 'planks', { at: [0, i * .3, 0], rot: [0, 0, 0], tint: T });
  if (l < 2) for (const x of [-1.5, 0, 1.5]) { s.add(box(.14, 1.52, .3, l ? 0 : .02), 'iron', { at: [x, 0, 0], tint: [.75, .66, .6] }); if (!l) for (let i = 0; i < 5; i++) s.add(lathe([[.045, 0], [.03, .03], [0, .035]], 5), 'iron', { at: [x, .15 + i * .3, .15], rot: [PI / 2, 0, 0] }); }
  return s.shade({ reach: .6 });
});
// Two broad worn steps across the way in, no higher than a kerb.
parts.lake_steps = levels(l => {
  const s = new Shape(), T = stained({ tides: [.02], seed: 23, crust: .5 });
  for (const [z, w, d, h] of [[.95, 4.6, 1.5, .1], [-.95, 4.4, 1.5, .08]]) s.add(warp(split(box(w, h, d, l ? 0 : .03), by(l, .8, 99)), (x, y, z) => [x + noise(z * 2, x, 0, 3) * .08, y > .05 ? y - .05 * smooth(1.6, 0, abs(x)) : y, z + noise(x * 1.5, 1, z, 5) * .1]), 'stone', { at: [0, 0, z], tint: T });
  return s.shade({ reach: .5 });
});

/* ---------- the dam: a wall that weeps, a face in it whose mouth is the sluice ---------- */
const DAM_TOP = x => 3.5 + 2.2 * Math.exp(-((x / 4.4) ** 2)) + .55 * smooth(11, 12.4, abs(x)), GATE_W = 1.12;
parts.lake_dam = levels(l => {
  const s = new Shape(), r = rng(8), n = by(l, 26, 13, 5), T0 = stained({ base: ASHLAR, tides: [.25, 2.1], seed: 31, up: 2.5, patch: .4 });
  const weep = (x, y) => smooth(.1, .45, noise(x * 1.5, y * .1, 0, 37)) * smooth(DAM_TOP(x) + .2, 1, y) * .7, T = (x, y, z, ...q) => mix3(T0(x, y, z, ...q), mul3(ASHLAR, BLOOD), weep(x, y));
  const crest = range(n + 1, i => { const x = 13 - i / n * 26; return [x, DAM_TOP(x) + (l || i % n === 0 ? 0 : (r() - .5) * .24)]; }), batter = m => warp(m, (x, y, z) => [x, y, z + Math.sign(z) * .42 * (1 - y / 5.2)], 34);
  s.add(batter(wall(26, 0, crest, 1.9, [pointed(0, 0, GATE_W, .95, 1.15, by(l, 3, 2, 1))], by(l, 1.5, 3.6, 30), .55)), 'slate', { tint: T });
  const W = stained({ tides: [.25, 2.1], seed: 33, up: 2.5 });
  // the crest: slabs, some slid
  const slabs = by(l, 20, 10, 5); for (let i = 0; i < slabs; i++) { const w = 26 / slabs, x = -13 + (i + .5) * w, a = Math.atan((DAM_TOP(x + .3) - DAM_TOP(x - .3)) / .6); s.add(split(box(w - (l ? 0 : .05), .26, 2.5, l ? 0 : .05), by(l, 1.6, 9)), 'stone', { at: [x, DAM_TOP(x) - .06, (r() - .5) * (l ? 0 : .22)], rot: [(r() - .5) * .05, (r() - .5) * .04, a + (l ? 0 : (r() - .5) * .05)], tint: W }); }
  for (const e of [-1, 1]) {   // the end piers
    s.add(batter(uvs(split(box(1.9, 4.5, 2.7, l ? 0 : .08), by(l, 1.8, 9, 99)), .55)), 'slate', { at: [e * 12.4, 0, 0], tint: T });
    s.add(lathe([[1.3, 0], [1.3, .2], [.9, .45], [.5, .6], [.52, .75], [.95, 1.05], [1.05, 1.25], [.92, 1.28], [.7, 1.12], [0, 1.05]].filter((_, i) => l < 2 || i % 2 === 0), by(l, 14, 8, 5), { hard: 30 }), 'stone', { at: [e * 12.4, 4.45, 0], tint: W });
  }
  // the face: an old river god's, hollow-eyed, weeping, his mouth as wide as a man is high, his beard run into the wall
  const two = f => (x, y, z) => f(abs(x), y, z), strand = (x, y, z) => { const a = atan2(x, y - 2.7), q = hypot(x, y - 2.7); return sin(a * 23 + sin(q * 2.2 + a * 2) * 1.5) * .075; };
  let face = S.blend(.3, S.ellipsoid([2.15, 2.65, 1.5], [0, 3, .45]), two(S.limb([1.6, 3.62, 1.35], [.3, 4.16, 1.9], .2, .26)), S.limb([0, 4.1, 1.8], [0, 2.95, 2.42], .18, .3), two(S.ellipsoid([.24, .19, .24], [.33, 2.84, 2.14])), two(S.ellipsoid([.6, .36, .46], [1.4, 3.08, 1.42])));
  face = S.carve(.2, face, two(S.ellipsoid([.58, .36, .5], [.93, 3.52, 1.98])), two(S.ellipsoid([.3, .75, .42], [1.72, 2.35, 1.5])), two(S.limb([.52, 2.95, 2.16], [1.42, 2, 1.82], .09, .13)), S.limb([-.12, 4.35, 2.1], [-.16, 4.75, 2], .05), S.limb([.12, 4.35, 2.1], [.16, 4.75, 2], .05));
  face = S.blend(.06, face, two(S.ellipsoid([.4, .2, .3], [.92, 3.52, 1.5]))); face = S.cut(face, two(S.move(S.box([.36, .035, .3], [0, 0, 0], .03), [.92, 3.42, 1.74], .25, 0, -.14)));
  const lined = face, wrinkled = (x, y, z) => lined(x, y, z) + (smooth(4.25, 4.5, y) * smooth(5.4, 5, y) * sin(y * 17 + abs(x) * 2.2) * .045 + smooth(.5, .1, abs(y - 3.3)) * smooth(1.35, 1.6, abs(x)) * sin((y - 3.4) * 22 / (.4 + abs(x) * .6)) * .03);
  const mouth = (x, y, z) => max(hypot(x / GATE_W, max(0, y - .95) / 1.12) * 1.1 - 1.1, -z - 3);
  const lips = (x, y, z) => max(abs(mouth(x, y, z)) - .15, z - 2 + max(0, 1.6 - y) * .28);
  const mane = (x, y, z) => { const q = hypot(x, (y - 2.7) * .94), f = strand(x, y, z); return max(abs(q - 2.42 + f) - .42 - f, z - 1.55 - f * 1.6 + (q - 2.2) * .35, -y); };
  const beard = (x, y, z) => { const e = abs(x), f = sin(e * 10 + sin(y * 2.6 + e * 2) * 1.5) * .075; return max(abs(e - 1.95 - .1 * smooth(2, 0, y)) - .78 - f, y - 2.7, z - 1.62 - f * 1.5 + abs(e - 1.5) * .3 + (.5 - y) * .06, -y); };
  const tash = two(S.limb([.1, 2.55, 2.14], [1.45, 1.95, 1.72], .2, .3)), god = S.carve(.1, S.blend(.13, wrinkled, mane, beard, (x, y, z) => tash(x, y, z) + sin(x * 13 + y * 9) * .03, lips), mouth);
  s.add(carve(S.rough(god, .03, .5, 6, 2), [-3.05, 0, .55], [3.05, 5.85, 2.95], by(l, .085, .14, .26), by(l, 3600, 900, 190), { error: .03, floor: true }), 'stone', {
    tint: (x, y, z, ...q) => { const e = abs(x), track = smooth(.24 + .06 * noise(y * 3, x > 0 ? 1 : 5, 0, 3), .02, abs(e - .95 - (3.3 - y) * .13 - noise(y * 1.3, x > 0 ? 2 : 7, 0, 6) * .1)) * smooth(3.55, 3.3, y) * smooth(-2, 2, y), socket = smooth(.62, .3, hypot((e - .93) / 1, (y - 3.45) * 1.5)) * smooth(2.1, 1.7, z), chin = smooth(1.5, 1.05, hypot(x / 1.12, max(0, y - .95) / 1.12)); return mix3(mul3(W(x, y, z, ...q), 1.15), mul3(STONE, [.16, .05, .04]), max(track, socket * .8, chin * .85)); } });
  if (l < 2) for (let i = -3; i <= 3; i++) s.add(warp(box(.29, .42 - abs(i) * .03 + (i === 1 ? -.2 : 0), .26, l ? 0 : .05), (x, y, z) => [x * (y < .1 ? .8 : 1), y, z]), 'bone', { at: [i * .31, 1.66 + (i === 1 ? .2 : 0) - i * i * .045, 1.62], rot: [.1, 0, -i * .09], tint: [.9, .78, .66] });
  // iron: the pulley on the crest and the chain down to the wheel
  if (l < 2) {
    for (const e of [-.16, .16]) s.add(box(.07, .95, .3), 'iron', { at: [3.3 + e, 4, .95], rot: [.5, 0, 0], tint: [.8, .7, .62] });
    s.add(lathe([[.1, -.1], [.32, -.09], [.22, 0], [.32, .09], [.1, .1]], by(l, 12, 7)), 'iron', { at: [3.3, 4.78, 1.36], rot: [0, 0, PI / 2], tint: [.8, .7, .62] });
    s.add(rod([[3.3, 4.85, 1.66], [3.42, 3, 2.42], [3.5, 1, 3.12]], .05, 4), 'iron', { tint: [.8, .7, .62] }); if (!l) for (let i = 0; i < 12; i++) { const k = i / 12, q = k < .5 ? [lerp(3.3, 3.42, k * 2), lerp(4.85, 3, k * 2), lerp(1.66, 2.42, k * 2)] : [lerp(3.42, 3.5, k * 2 - 1), lerp(3, 1, k * 2 - 1), lerp(2.42, 3.12, k * 2 - 1)]; s.add(box(i % 2 ? .16 : .06, .2, i % 2 ? .06 : .16), 'iron', { at: q, rot: [.33, 0, 0] }); }
  }
  return s.shade({ rays: by(l, 36, 36, 40), reach: 2.4, dark: .28 });
});
// The gate behind its teeth: an iron plate with ribs, wet to a hand below its top.
parts.sluice_gate = levels(l => {
  const s = new Shape(), T = (x, y, z) => mix3([1, .85, .74], [.34, .13, .1], smooth(1.7, .2, y + noise(x * 3, y, 0, 4) * .5) * .85);
  s.add(split(box(2.3, 2.05, .09), by(l, .8, 9)), 'iron', { tint: T });
  if (l < 2) { for (let i = -3; i <= 3; i++) s.add(l ? box(.1, 2.2, .1) : lathe([[.06, 0], [.06, 2.05], [.12, 2.1], [0, 2.4]], 5), 'iron', { at: [i * .32, 0, .1], tint: T }); for (const y of [.45, 1.55]) s.add(box(2.3, .16, .14, l ? 0 : .02), 'iron', { at: [0, y, .1], tint: T }); }
  return s.shade({ reach: .5 });
});
// The wheel lies flat on its spindle, as on every sluice: a survivor walks round it, turning.
parts.sluice_wheel = levels(l => {
  const s = new Shape(), seg = by(l, 22, 12, 7), T = (x, y, z) => mix3([1.15, .95, .8], [1.5, 1.4, 1.25], smooth(.62, .78, hypot(x, z)) * .7);
  s.add(rod(range(seg + 1, i => [sin(i / seg * TAU) * .72, .1, cos(i / seg * TAU) * .72]), .055, by(l, 6, 4, 3)), 'iron', { tint: T });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; s.add(rod([[0, .06, 0, .06], [sin(a + .25) * .38, .15, cos(a + .25) * .38, .04], [sin(a) * .7, .1, cos(a) * .7, .035]], .04, by(l, 5, 4, 3)), 'iron', { tint: T }); if (l < 2) s.add(lathe([[.03, 0], [.05, .06], [.05, .2], [0, .24]], by(l, 7, 4)), 'iron', { at: [sin(a) * .72, .12, cos(a) * .72], tint: T }); }
  s.add(lathe([[.16, 0], [.16, .2], [.09, .26], [0, .27]], by(l, 10, 6, 4)), 'iron', { tint: T });
  return s.shade({ reach: .35, ground: false });
});
parts.sluice_post = levels(l => {
  const s = new Shape(), T = stained({ tides: [.15], seed: 41, up: 1 }), I = [.85, .74, .66];
  s.add(lathe([[.56, 0], [.56, .14], [.42, .22], [.34, .3], [.32, .66], [.42, .74], [.42, .84], [0, .86]].filter((_, i) => l < 2 || i % 2 === 0), by(l, 8, 8, 5), { hard: 30 }), 'stone', { tint: T });
  s.add(lathe([[.07, 0], [.07, .3], [.13, .3], [.13, .36], [0, .36]], by(l, 8, 5, 3)), 'iron', { at: [0, .8, 0], tint: I });
  if (l < 2) { s.add(box(.2, .3, .5, .02), 'iron', { at: [0, .82, -.2], tint: I }); for (let i = 0; i < by(l, 6, 0); i++) s.add(lathe([[.05, 0], [.03, .04], [0, .05]], 5), 'iron', { at: [sin(i / 6 * TAU) * .36, .85, cos(i / 6 * TAU) * .36], tint: I }); }
  return s.shade({ reach: .5 });
});
// The runnel that carries the lake away: two rows of kerbs, worn hollow between.
parts.sluice_runnel = levels(l => {
  const s = new Shape(), r = rng(3), T = stained({ tides: [.14], seed: 43, crust: .5 }), n = by(l, 9, 4, 1);
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const d = 10 / n; s.add(warp(box(.42, .2 + (l ? 0 : r() * .08), d - .06, l ? 0 : .04), (x, y, z) => [x, y, z]), 'stone', { at: [e * 1.35 + (l ? 0 : (r() - .5) * .12), -.03, -5 + (i + .5) * d], rot: [(l ? 0 : (r() - .5) * .04), (l ? 0 : (r() - .5) * .1), 0], tint: T }); }
  return s.shade({ reach: .4 });
});

/* ---------- robes: figures of stone and of the dead ---------- */
const both = (a, b, r0, r1) => [S.limb(a, b, r0, r1), S.limb([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r0, r1)];
// The penitents who hold the dam: backs to whoever comes, shoulder, brow and hands against the wall (at -z), feet dug in.
for (const [name, seed, m] of [['dam_bearer_a', 51, 1], ['dam_bearer_b', 52, -1]]) parts[name] = levels(l => {
  const s = new Shape(), B = seed === 52, hip = B ? [0, 1.55, .3] : [0, 1.7, .25], chest = B ? [.05, 2.35, -.35] : [0, 2.62, -.38];
  const body = S.blend(.22, S.limb(hip, chest, .4, .46), S.limb(hip, [-.32, .12, .5], .36, .3), S.limb(hip, [.3, .1, 1.05], .36, .26), S.limb([.28, .2, .9], [-.1, .1, .5], .3), S.ellipsoid([.62, .3, .4], [chest[0], chest[1] + .18, chest[2]]));
  const arms = S.blend(.1, S.limb([-.52, chest[1] + .2, chest[2]], [-.74, chest[1] + (B ? -.1 : .35), -.78], .2, .15), S.limb([-.74, chest[1] + (B ? -.1 : .35), -.78], [-.6, chest[1] + (B ? .3 : .9), -1.02], .15, .09), S.limb([.52, chest[1] + .2, chest[2]], [.8, chest[1] - .15, -.72], .2, .15), S.limb([.8, chest[1] - .15, -.72], [.66, chest[1] + .2, -1.02], .15, .09), ...[-.6, .66].map((x, j) => { const y = chest[1] + (j ? .2 : B ? .3 : .9); return S.blend(.03, S.ellipsoid([.13, .13, .06], [x, y + .08, -1.05]), ...[-.1, -.035, .035, .1].map((d, i) => S.limb([x + d, y + .12, -1.07], [x + d * 1.5, y + .36 - abs(i - 1.4) * .035, -1.09], .036, .026))); }));
  const head = S.blend(.12, S.ellipsoid([.3, .36, .36], [.02, chest[1] + .56, -.74]), S.limb([0, chest[1] + .7, -.6], [0, chest[1] + .1, -.1], .24, .36));
  const fold = (x, y, z) => { const a = atan2(x, z - .4); return (abs(sin(a * 5.5 + noise(a * 2, y * .5, 0, seed) * 1.8)) - .6) * .11 * smooth(2.4, .7, y) + noise(x * 3, y * 1.4, z * 3, seed) * .03; };
  const f = S.blend(.08, (x, y, z) => body(x, y, z) + fold(x, y, z), arms, head), rope = (x, y, z) => max(abs(body(x, y, z) - .05) - .05, abs(y - hip[1] - .22 + (z - .2) * .3) - .05);
  s.add(carve((x, y, z) => min(f(x * m, y, z), rope(x * m, y, z)), [-1.25, 0, -1.2], [1.25, 4, 1.6], by(l, .075, .12, .2), by(l, 1500, 380, 90), { error: .03, floor: true }), 'stone', { tint: (() => { const T = stained({ base: mul3(STONE, 1.1), tides: [.3], up: 1.6, seed, crust: .8 }); return T; })() });
  return s.shade({ reach: 1.2, dark: .26 });
});
// The drowned at prayer: adults, wrapped from head to foot, sitting where the blood found them. Their crowns just break
// the lake's surface (1.3 m).
const SOAKED = seed => (x, y, z, nx, ny) => { let c = mul3([.84, .83, .8], 1 + fbm(x * 3, y * 3, z * 3, seed) * .6); c = mix3(c, [.26, .12, .1], smooth(-.05, .45, noise(x * 2.4, y * .7, z * 2.4, seed + 2)) * .7); return mix3(c, [.2, .085, .07], smooth(.55, .05, y) * .7 + (ny < -.2 ? .3 : 0)); };
const sitter = (seed, bow, tall, turn) => {
  const neck = [turn * .05, 1 * tall, -.03 + bow * .08], brow = [turn * .1, 1.19 * tall, .02 + bow * .17], nose = [turn * .12, 1.15 * tall, .11 + bow * .2];
  const sheet = S.blend(.1, S.limb([0, .55, -.14], [turn * .03, .9 * tall, -.07 + bow * .05], .21, .18), S.ellipsoid([.25, .085, .14], [turn * .035, .95 * tall, -.05 + bow * .05]), S.limb(neck, brow, .115, .1), S.limb(brow, nose, .098, .05), S.limb([turn * .08, 1.12 * tall, .06 + bow * .14], [turn * .04, .84 * tall, .08 + bow * .1], .07, .13), S.box([.19, .08, .26], [0, .53, .12], .07), S.box([.2, .27, .06], [0, .27, .38], .05));
  const knees = S.blend(.05, ...both([.1, .57, .1], [.11, .56, .36], .08, .085)), wrist = S.limb([-.13, .7, .16], [.13, .72, .17], .07);
  // folds: down the shins, round the neck, and the cords that hold it all
  return (x, y, z) => { const d = min(sheet(x, y, z), S.blend(.07, sheet, knees, wrist)(x, y, z)), low = smooth(.62, .3, y), cords = [.36, .79, 1.02].reduce((q, h) => max(q, smooth(.022, .004, abs(y - h * tall - sin(x * 7 + seed) * .012))), 0); return d + (abs(sin(x * 24 + sin(y * 5 + seed) * 1.3)) - .55) * .034 * low + sin((y * 1.3 + x * .5 * (seed % 2 ? 1 : -1)) * 38 + sin(z * 8)) * .006 * (1 - low) + cords * .014; };
};
for (const [name, seats, seed] of [['pew_drowned_a', [[-.84, 1, 1.02, 0], [-.02, .6, 1, -.5], [.8, 1.15, .97, .4]], 61], ['pew_drowned_b', [[-.78, .85, .98, .8], [-.28, 1.2, 1.01, -.9], [.72, .3, 1.03, 0]], 67], ['pew_drowned_c', [[.62, 1.3, 1, .9]], 73]]) parts[name] = levels(l => {
  const s = new Shape(), W = (x, y, z) => mix3([.62, .5, .44], [.26, .13, .11], smooth(-.1, .4, noise(x * 1.2, y * 2, z * 2, seed)) * .8), n = by(l, 1.1, 9);
  const plank = (w, h, d, at, rot = [0, 0, 0]) => s.add(warp(split(box(w, h, d, l ? 0 : .015), n), (x, y, z) => [x, y + noise(x * 1.2, z, seed, 3) * .025, z + noise(x, y * 3, seed, 4) * .02]), 'planks', { at, rot, tint: W });
  plank(2.6, .07, .46, [0, .44, -.12]); plank(2.6, .34, .06, [0, .62, -.4], [-.14, 0, 0]); if (l < 2) for (const e of [-1, 1]) s.add(warp(box(.09, 1.02, .66, l ? 0 : .02), (x, y, z) => [x, y, y > .6 ? z * .55 - .16 : z]), 'planks', { at: [e * 1.27, 0, -.1], tint: W });
  seats.forEach(([x, bow, tall, turn], i) => { const f = sitter(seed + i * 5, bow, tall, turn); s.add(carve(f, [-.42, 0, -.42], [.42, 1.42, .56], by(l, .036, .06, .12), by(l, 420, 110, 30), { error: .05, floor: true }), 'cloth', { at: [x, 0, 0], rot: [0, turn * .16, 0], tint: SOAKED(seed + i) }); });
  return s.shade({ reach: .7, dark: .3 });
});
// Who led the prayer: he stands before the bell, his face covered, a hand bell held up before it.
parts.drowned_prior = levels(l => {
  const s = new Shape(), B = [0, 1.62, .02], seed = 81;
  const robe = S.blend(.12, S.limb([0, .1, 0], [0, 1.05, -.02], .42, .25), S.limb([0, 1.05, -.02], [0, 1.5, -.02], .24, .2), S.ellipsoid([.33, .12, .19], [0, 1.5, -.02])), head = S.blend(.06, S.ellipsoid([.125, .165, .15], [0, 1.82, .03]), S.limb([0, 1.5, 0], [0, 1.7, .02], .09), S.limb([0, 1.92, -.02], [0, 1.5, -.13], .1, .16));
  const arms = S.blend(.06, ...both([.32, 1.46, 0], [.34, 1.18, .2], .1, .1), ...both([.34, 1.18, .2], [.07, 1.42, .42], .1, .055), ...both([.32, 1.16, .2], [.28, .82, .24], .1, .02));
  const fold = (x, y, z) => { const a = atan2(x, z); return (abs(sin(a * 7 + noise(a * 2, y * .8, 0, seed) * 1.6)) - .6) * .06 * smooth(1.4, .5, y) + sin(y * 30 + sin(a * 3) * 2) * .004; };
  s.add(carve(S.blend(.05, (x, y, z) => robe(x, y, z) + fold(x, y, z), head, arms), [-.6, 0, -.6], [.6, 2.05, .62], by(l, .04, .07, .13), by(l, 1300, 340, 80), { error: .03, floor: true }), 'cloth', { tint: SOAKED(seed) });
  if (l < 2) s.add(lathe([[.1, 0], [.075, .04], [.06, .12], [.02, .16], [.02, .26], [0, .27]], by(l, 9, 5)), 'iron', { at: [0, 1.36, .47], tint: [1.3, 1, .6] });
  return s.shade({ reach: .8 });
});

/* ---------- what stands of the nave ---------- */
const TIDES = [1.3, 2.4, 3.7], shaft = (s, l, h, T, { at = [0, 0, 0], broken = 1, r = rng(2) } = {}) => {
  // a cluster of round shafts on a stepped foot; its top breaks off slantwise
  const core = [[-.42, 0, .3], [.42, 0, .3], [0, .42, .3], [0, -.42, .3], ...(l ? [] : [[.33, .33, .16], [-.33, .33, .16], [.33, -.33, .16], [-.33, -.33, .16]])], n = by(l, 5, 3, 1);
  s.add(lathe([[.98, 0], [.98, .3], [.84, .4], [.84, .62], [.68, .74], [.5, .76]].filter((_, i) => l < 2 || i % 2 === 0), by(l, 8, 8, 5), { hard: 30 }), 'stone', { at, tint: T });
  for (const [x, z, q] of l > 1 ? [[0, 0, .6]] : core) { const e = h - (broken ? (x * .9 + z * .5 + .3 + r() * .5) * broken : 0); s.add(rod(range(n + 1, i => [at[0] + x, at[1] + lerp(.6, e, i / n), at[2] + z]), q, by(l, 7, 5, 5), true), 'stone', { tint: T }); }
};
for (const [name, h, seed] of [['drowned_pier_a', 5.6, 91], ['drowned_pier_b', 2.7, 92]]) parts[name] = levels(l => {
  const s = new Shape(), r = rng(seed), T = stained({ tides: TIDES, seed, up: 6, streak: .6 });
  shaft(s, l, h, T, { r, broken: 1 });
  if (!l) for (let i = 0; i < 4; i++) { const a = r() * TAU; s.add(warp(box(.5, .4, .45, .06), (x, y, z) => [x * (1 + noise(x * 3, y * 3, z, seed + i) * .4), y, z]), 'stone', { at: [sin(a) * .92, -.05, cos(a) * .92], rot: [r() - .5, r() * 3, r() - .5], tint: T }); }
  return s.shade({ reach: 1.2 });
});
// One bay of the arcade still up: two piers, a pointed arch, the wall over it broken off, a sill of small arches.
parts.drowned_arcade = levels(l => {
  const s = new Shape(), r = rng(95), T = stained({ tides: TIDES, seed: 95, up: 7, streak: .6 }), A = stained({ base: ASHLAR, tides: TIDES, seed: 96, up: 7, streak: .6 }), a = by(l, 5, 3, 1);
  for (const e of [-1, 1]) { shaft(s, l, 4.7, T, { at: [e * 2.8, 0, 0], broken: 0 }); s.add(lathe([[.62, 0], [.66, .12], [.94, .5], [.94, .72], [0, .72]].filter((_, i) => l < 2 || i !== 1), by(l, 8, 8, 5), { hard: 30 }), 'stone', { at: [e * 2.8, 4.5, 0], tint: T }); }
  const jag = [[3.6, 7.2], [2.7, 7.9], [2.1, 9.7], [1.2, 10.5], [.3, 10], [-.9, 9.2], [-1.6, 9.5], [-2.6, 7.6], [-3.6, 6.6]];
  s.add(wall(7.2, 5.1, l > 1 ? [[3.6, 7.2], [1.2, 10.5], [-3.6, 6.6]] : jag, 1, [pointed(0, 5.05, 2, 5.1, 1.5, a)], by(l, 1.7, 3.4, 30), .6), 'slate', { tint: A });
  for (const [w, q, z] of by(l, [[2.02, .16, .5], [2.02, .16, -.5], [2.26, .13, .56], [2.26, .13, -.56]], [[2.1, .2, .5], [2.1, .2, -.5]], [])) s.add(rod(archLine(w, 5.1, 1.5, a).map(p => [p[0], p[1], 0]), q, by(l, 5, 3)), 'stone', { at: [0, 0, z], tint: T });
  if (!l) for (let i = 0; i < 5; i++) s.add(box(.5 + r() * .5, .4 + r() * .3, .5, .06), 'stone', { at: [(r() - .5) * 1 + (i % 2 ? 3.9 : -3.7), -.05, (r() - .5) * 2], rot: [r() - .5, r() * 3, r() - .5], tint: T });
  return s.shade({ reach: 2, dark: .3 });
});
// The far wall: a great round window like an eye, eleven petals round a ring, a third of it gone.
parts.drowned_rose = levels(l => {
  const s = new Shape(), r = rng(99), T = stained({ tides: TIDES, seed: 99, up: 8, streak: .6 }), A = stained({ base: ASHLAR, tides: TIDES, seed: 98, up: 8, streak: .6 }), cy = 7.7, R = 3.15, seg = by(l, 22, 14, 8);
  const top = l > 1 ? [[6, 5], [4.6, 9.5], [2.5, 12.6], [-1.5, 13.4], [-5, 10.5], [-6, 6.2]] : [[6, 3.4], [5.4, 4.4], [5.5, 6.2], [4.7, 7], [4.6, 9.3], [3.7, 10.2], [3.4, 11.9], [2.2, 12.3], [1.5, 13.6], [0, 14.1], [-1.4, 13.2], [-2.8, 13], [-3.6, 11.5], [-4.7, 11], [-5.2, 8.8], [-6, 7.6]];
  s.add(wall(12, 0, top, 1.1, [range(seg, i => [sin(-i / seg * TAU) * R, cy + cos(-i / seg * TAU) * R]).reverse()], by(l, 2, 4, 30), .6), 'slate', { tint: A });
  const ring = (q, w, z, g = seg) => s.add(rod(range(g + 1, i => [sin(i / g * TAU) * q, cy + cos(i / g * TAU) * q, 0]), w, by(l, 5, 4, 3)), 'stone', { at: [0, 0, z], tint: T });
  ring(R, .24, 0); if (l < 2) { ring(R + .32, .16, .55); ring(R + .32, .16, -.55); } ring(1.05, .16, 0, by(l, 14, 9, 6));
  for (let i = 0; i < 11; i++) { if (i > 1 && i < 5) { if (l < 2) { const a = (i + .5) / 11 * TAU, e = i === 3 ? 1.6 : 2.1; s.add(rod([[sin(a) * 1.05, cy + cos(a) * 1.05, 0], [sin(a) * e, cy + cos(a) * e, 0]], .1, 4, true), 'stone', { tint: T }); } continue; }
    const a = (i + .5) / 11 * TAU, b = (i + 1.5) / 11 * TAU, m = (a + b) / 2; s.add(rod([[sin(a) * 1.05, cy + cos(a) * 1.05, 0], [sin(a) * 2.3, cy + cos(a) * 2.3, 0], ...(l > 1 ? [] : [[sin(m) * 2.95, cy + cos(m) * 2.95, 0], [sin(b) * 2.3, cy + cos(b) * 2.3, 0]])], .1, by(l, 4, 3)), 'stone', { tint: T }); }
  // buttresses at its ends, a shelf for candles over the old tides, blind arches under it
  for (const e of [-1, 1]) s.add(warp(uvs(split(box(1.3, e < 0 ? 7.8 : 4.4, 2.6), by(l, 1.8, 5, 99)), .6), (x, y, z) => [x, y > 4 ? y - abs(z) * .9 : y, y > 4 ? z * .8 : z]), 'slate', { at: [e * 5.5, 0, 0], tint: A });
  if (l < 2) { s.add(split(box(8.6, .3, .8, l ? 0 : .06), 1.6), 'stone', { at: [0, 3.5, -.75], tint: T }); for (let i = -2; i <= 2; i++) s.add(rod([[-.7, 0, 0], ...archLine(.7, 2.1, 1.8, by(l, 3, 2)).reverse().map(p => [p[0], p[1], 0]), [.7, 0, 0]], .11, by(l, 4, 3)), 'stone', { at: [i * 1.68, 0, -.58], tint: T }); }
  if (!l) for (let i = 0; i < 9; i++) { const k = .4 + r() * .6; s.add(box(k * 1.4, k * .8, k, .07), 'stone', { at: [1.5 + (r() - .3) * 4.5, -.08, (r() < .6 ? 1 : -1) * (1 + r() * 1)], rot: [r() - .5, r() * 3, r() - .5], tint: T }); }
  return s.shade({ reach: 2.4, dark: .3 });
});
// Where the bell came down: its beam, crushed pews and floor slabs thrown up in a ring; the bell lies in the hollow.
parts.bell_wreck = levels(l => {
  const s = new Shape(), r = rng(103), T = stained({ tides: [1.3], seed: 103, up: 2 }), W = (x, y, z) => mix3([.68, .56, .5], [.28, .13, .11], smooth(-.1, .4, noise(x * 1.2, y * 2, z * 2, 7)) * .8);
  for (let i = 0; i < by(l, 15, 9, 6); i++) { const a = i / by(l, 15, 9, 6) * TAU + r() * .3, open = cos(a - .1) > .72; if (open) continue; const q = 1.85 + r() * .5, w = .9 + r() * .7; s.add(split(box(w, .2, .9 + r() * .4, l ? 0 : .04), by(l, .8, 9)), 'stone', { at: [sin(a) * q, .02 + r() * .2, cos(a) * q], rot: [-.45 - r() * .5, a, (r() - .5) * .3], tint: T }); }
  const beam = (p, rot, w, d) => s.add(split(box(w, d, d, l ? 0 : .04), by(l, 1.2, 9)), 'planks', { at: p, rot, tint: W });
  beam([-1.3, .5, -1.7], [.1, .5, .32], 4.4, .5); beam([1.7, .1, -1.3], [0, -.9, -.24], 3, .32); if (l < 2) for (let i = 0; i < by(l, 9, 4); i++) beam([(r() - .5) * 4.4, .08 + r() * .3, -1 - r() * 1.4], [r() * .5, r() * 3, r() * .7 - .35], 1 + r() * 1.2, .1 + r() * .06);
  return s.shade({ reach: 1.2 });
});

/* ================================================================ the Belfry of Whispers */
// A slender eight-sided tower wound in silk like a spindle: a fat cop of thread round its middle with the dead wound into
// it, above that the whorl, a round gallery they hang from, then an open lantern for the light, a needle, a hook. The
// artery (+x) is one more thread: it is wrapped at the foot and wound up to the light. The door is in front (+z).
const SILK = [1.02, 1.03, 1.02], DUST = [.52, .54, .55];
const spun = (seed, foot = 0) => (x, y, z, nx, ny, nz) => { let c = mul3(SILK, .9 + fbm(x * .5, y * .35, z * .5, seed) * .55); c = mix3(c, DUST, smooth(-.1, .5, fbm(x * .9, y * 1.6, z * .9, seed + 3)) * .55); c = mix3(c, mul3(SILK, [1.2, 1.2, 1.16]), smooth(.3, .9, ny) * .5); return foot ? mix3(c, [.3, .28, .27], smooth(foot, 0, y) * .6) : c; };
// One of the dead, bound: a low lathe with a head, laid along `dir` (radians from upright) on a round wall.
const bound = (h, w, l) => warp(lathe(by(l, [[0, 0], [.5, .16], [1, .5], [.92, .73], [.45, .83], [.55, .92], [0, 1]], [[0, 0], [.6, .2], [1, .52], [.42, .83], [0, 1]], [[0, 0], [1, .5], [0, 1]]).map(([q, y]) => [q * w, y * h]), by(l, 5, 4, 3), { hard: 180 }), (x, y, z) => [x, y, z * .8], 180);
const COP = y => { const t = clamp((y - 6) / 30); return 5 + 2.6 * sin(min(1, t * 1.9) * PI / 2) ** 1.3 * (1 - smooth(.38, .95, t)) - 1.5 * smooth(.2, 1, t); };
parts.belfry_whispers = levels(l => {
  const s = new Shape(), r = rng(7), T = stained({ base: ASHLAR, tides: [], seed: 114, size: 1.6 }), T2 = stained({ tides: [], seed: 115, size: 1.3 }), web = spun(116), arcs = by(l, 4, 2, 1);
  const trim = (m, o) => s.add(m, 'stone', { ...o, tint: T2 }), silk = (m, o, tint = web) => s.add(m, 'silk', { ...o, tint });
  // the foot: eight walls a metre thick, a pointed door in the first, stone shafts on the corners
  for (let k = 0; k < 8; k++) { const a = k * PI / 4; s.add(wall(4.12, 0, 9.4, 1, k ? [] : [pointed(0, 0, 1.75, 2.9, 1.7, arcs)], by(l, 2.6, 5, 30)), 'slate', { at: [sin(a) * 4.45, 0, cos(a) * 4.45], rot: [0, a, 0], tint: T }); }
  for (let k = 0; k < 8; k++) { const a = (k + .5) * PI / 4, n = by(l, 7, 4, 2); trim(rod(range(n + 1, i => { const y = i / n * 37, q = lerp(5.42, 3.5, smooth(0, 1, y / 37)); return [sin(a) * q, y, cos(a) * q, lerp(.42, .26, i / n)]; }), .4, by(l, 6, 5, 3))); if (l < 2) trim(lathe([[.72, 0], [.7, .5], [.5, .8], [.42, .85]], by(l, 8, 5), { hard: 30 }), { at: [sin(a) * 5.42, 0, cos(a) * 5.42] }); }
  if (l < 2) { for (const [w, z, q] of by(l, [[1.9, 4.95, .2], [2.16, 5.15, .2]], [[2, 5, .28]])) trim(rod([[w, 0, 0], ...archLine(w, 2.9, 1.7, by(l, 5, 3)).map(p => [p[0], p[1], 0]), [-w, 0, 0]], q, by(l, 6, 4)), { at: [0, 0, z] }); }
  s.add(uvs(split(lathe([[4.75, 9.2], [4.2, 14], [3.7, 28], [3.4, 37]], 8, { hard: 30, from: PI / 8 }), by(l, 5, 12, 99)), .5), 'slate', { tint: T });
  // the cop: thread on thread, ridged where it was laid, torn open where the stone looks through; it lifts off door and slab
  const nu = by(l, 36, 24, 12), nv = by(l, 22, 14, 7), low = a => 6.2 + noise(sin(a) * 2, 1, cos(a) * 2, 3) * 1 + smooth(1.5, .95, abs(a - .35)) * 3.6;
  const lay = (a, y) => sin(y * 3.1 + a * 2) * .13 + sin(y * 1.9 - a * 3 + 1) * .12 + noise(sin(a) * 2.6, y * .5, cos(a) * 2.6, 8) * .5;
  const cop = sheet((u, v) => { const a = u * TAU, wrap = a > PI ? a - TAU : a, y = lerp(low(wrap), 36, v ** .92), q = COP(y) + (l > 1 ? 0 : lay(a, y)); return [sin(a) * q, y, cos(a) * q]; }, nu, nv, { double: false }), torn = [];
  for (let k = 0; k < cop.uv.length; k += 2) { const a = cop.uv[k] * TAU, y = cop.p[k / 2 * 3 + 1]; cop.uv[k] = y * 1.05 + a * .5; cop.uv[k + 1] = a * 6.3 / TAU * 6; }
  for (let t = 0; t < cop.i.length; t += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = cop.i[t + j] * 3; x += cop.p[v] / 3; y += cop.p[v + 1] / 3; z += cop.p[v + 2] / 3; } if (l > 1 || noise(x * .28, y * .2, z * .28, 77) < .5) torn.push(cop.i[t], cop.i[t + 1], cop.i[t + 2]); }
  silk({ ...cop, i: torn });
  // threads as thick as an arm, wound over it; three of them are the artery's
  const wind = (a0, y0, y1, turns, q0, q1, n, off, wave = .5) => range(n + 1, i => { const t = i / n, y = lerp(y0, y1, t) + sin(t * 9 + a0 * 3) * wave, a = a0 + t * turns * TAU, q = (y > 33 ? lerp(COP(33), 2.7, smooth(33, 38, y)) : COP(y)) + off; return [sin(a) * q, y, cos(a) * q, lerp(q0, q1, t)]; });
  for (const [a, y0, y1, n, q] of [[2.2, 8, 30, 2.3, .16], [4, 7, 26, -2, .2], [5.2, 12, 34, 2.6, .13], [3, 16, 34, -2.4, .14], [1, 14, 24, 1.4, .18]].slice(0, by(l, 5, 3, 0))) silk(tube(wind(a, y0, y1, n, q, q * .7, by(l, 30, 18), .12), 3, { cap: false }));
  // (the first two reach the lantern and close in it to a knot, the size of a man, where the light is)
  [[PI / 2, 1.6, 40.2, 1.65, .5], [PI / 2 + .3, 1.2, 39.6, 1.35, .38], [PI / 2 + .1, 2.4, 33, 1.95, .3]].slice(0, by(l, 3, 3, 2)).forEach(([a, y0, y1, n, q], k) => {
    const up = wind(a, y0, y1, n, q, q * .42, by(l, 42, 26, 13), .22, .9), [x, y, z, w] = up[up.length - 1]; if (k < 2) up.push([x * .72, y + 1, z * .72, w * .95], [x * .1, y + 1.5, z * .1, w * .9]);
    s.add(tube(up, by(l, 5, 4, 3), { cap: false }), 'flesh', { tint: flesh });
  });
  s.add(warp(lathe([[0, -1], [.6, -.7], [.85, 0], [.62, .7], [0, 1.05]], by(l, 10, 6, 4), { hard: 180 }), (x, y, z) => { const k = 1 + noise(x * 1.7, y * 1.7, z * 1.7, 43) * .4; return [x * k, y * k, z * k]; }, 180), 'flesh', { at: [0, 41.6, 0], tint: flesh });
  // the dead wound into the cop: three rings of them side by side, each ring laid the other way
  if (l < 2) [[11.4, 17, .34], [16.2, 19, -.3], [21, 17, .36]].forEach(([y0, n, tip], j) => { for (let i = 0; i < n; i++) { const a = (i + j * .5) / n * TAU, w = a > PI ? a - TAU : a, h = 2.7 + r() * .7, y = y0 + (r() - .5) * .9; if (j === 0 && w > -.5 && w < 1.2 || r() < .08) continue; const q = COP(y + 1.3) + .3, up = (COP(y + 2.6) - COP(y)) / 2.6; silk(put(bound(h, .56, by(l, 0, 1)), { rot: [0, 0, tip + (r() - .5) * .2] }), { at: [sin(a) * q, y, cos(a) * q], rot: [Math.atan(up), a, 0] }, spun(130 + i + j * 30)); } });
  // the whorl: a gallery on ribs, the best of the catch hung from its rim
  trim(lathe([[3.3, 34.6], [4.4, 35.4], [6.3, 36.4], [6.7, 36.6], [6.7, 37.15], [6.3, 37.3], [6.2, 37.1], [3, 37.2]].filter((_, i) => !l || [0, 2, 4, 7].includes(i)), by(l, 24, 16, 8), { hard: 25 }));
  for (let i = 0; i < by(l, 16, 8, 0); i++) { const a = i / by(l, 16, 8) * TAU; trim(rod([[sin(a) * 3.4, 33.4, cos(a) * 3.4, .16], [sin(a) * 5, 35.2, cos(a) * 5, .15], [sin(a) * 6.6, 36.5, cos(a) * 6.6, .13]], .15, by(l, 4, 3))); if (!l) trim(rod([[sin(a) * 6.45, 37.1, cos(a) * 6.45, .1], [sin(a) * 6.5, 38.2, cos(a) * 6.5, .06], [sin(a) * 6.3, 39, cos(a) * 6.3, .01]], .1, 4)); }
  for (let i = 0; i < by(l, 15, 12, 7); i++) { const a = i / by(l, 15, 12, 7) * TAU + .15 + (l ? 0 : (r() - .5) * .16), h = 2.6 + r() * .7, d = .5 + r() * 2.4; silk(put(bound(h, .52, by(l, 0, 1, 2)), { scale: [1, -1, 1] }), { at: [sin(a) * 6.35, 36.4 - d, cos(a) * 6.35], sway: .1 }, spun(170 + i)); if (l < 2) silk(rod([[sin(a) * 6.35, 36.5, cos(a) * 6.35], [sin(a) * 6.35, 36.35 - d, cos(a) * 6.35]], .06, 3)); }
  // the lantern: eight thin piers and pointed arches round the light, web in some of them; the needle and its hook
  for (let k = 0; k < 8; k++) {
    const a = (k + .5) * PI / 4, b = (k + 1.5) * PI / 4, m = (a + b) / 2, R = 2.65; trim(rod([[sin(a) * R, 37, cos(a) * R], [sin(a) * R, 46, cos(a) * R]], .24, by(l, 6, 4, 3)));
    if (l < 2) trim(rod([[sin(a) * R, 43, cos(a) * R], [lerp(sin(a), sin(m), .55) * R, 44.4, lerp(cos(a), cos(m), .55) * R], [sin(m) * R * .94, 45.2, cos(m) * R * .94], [lerp(sin(b), sin(m), .55) * R, 44.4, lerp(cos(b), cos(m), .55) * R], [sin(b) * R, 43, cos(b) * R]], .15, by(l, 4, 3)));
    if (l < 2) trim(lathe([[.3, 0], [.05, 2.2], [0, 2.2]], 5), { at: [sin(a) * 2.9, 46.6, cos(a) * 2.9] });
  }
  trim(lathe([[2.4, 45.2], [3.2, 45.8], [3.2, 46.6], [2.5, 46.8], [1.5, 50], [.8, 54], [.32, 58], [.2, 58.4]].filter((_, i) => l < 2 || i % 2 === 1), by(l, 8, 8, 5), { hard: 30, from: PI / 8 }));
  trim(rod(curve([[0, 57.8, 0, .24], [0, 59, 0, .17], [.55, 59.75, 0, .14], [1.05, 59.2, 0, .1], [.75, 58.6, 0, .04]], by(l, 4, 2, 1)), .15, by(l, 5, 4, 3)));
  silk(warp(lathe([[1.9, 47.2], [2.15, 48.6], [2, 50.5], [1.3, 53], [.6, 55.6], [.4, 56.4]], by(l, 16, 9, 6), { hard: 180 }), (x, y, z) => { const a = atan2(x, z), k = 1 + sin(y * 4 + a) * .05 + noise(sin(a) * 2, y * .6, cos(a) * 2, 9) * .16; return [x * k, y, z * k]; }, 180));
  // inside: a funnel of web over the bell, its threads to the walls
  if (l < 2) {
    silk(flip(warp(split(lathe([[3.95, 6.4], [3.5, 7.8], [2.7, 9.6], [1.9, 12.5], [1.5, 16], [0, 16.4]], by(l, 16, 8), { hard: 180 }), by(l, 2, 9)), (x, y, z) => { const k = 1 + noise(x * .8, y * .8, z * .8, 12) * .2; return [x * k, y < 6.8 ? y + noise(x * 1.7, 0, z * 1.7, 13) * .9 : y, z * k]; }, 180)));
    for (let i = 0; i < by(l, 11, 6); i++) { const a = i / by(l, 11, 6) * TAU + r() * .3, y = 3.4 + r() * 4; silk(rod([[sin(a) * .3, 8.1, cos(a) * .3], [sin(a) * 2.1, lerp(8.1, y, .5) - .35, cos(a) * 2.1], [sin(a) * 4, y, cos(a) * 4]], .035, 3)); }
  }
  // the artery's end, bound: white wrappings, open in places on what beats under them
  const WRAP = [[2.7, 0], [2.75, .8], [2.4, 1.9], [2.1, 2.9], [2, 3.6], [1.8, 4]], girth = y => { const k = max(1, WRAP.findIndex(p => p[1] >= min(y, 4))), [a, b] = [WRAP[k - 1], WRAP[k]]; return lerp(a[0], b[0], (min(y, 4) - a[1]) / (b[1] - a[1])); };
  const swell = (a, y) => 1 + sin(y * 5 + a * 2) * .025 + noise(sin(a) * 2, y * .8, cos(a) * 2, 19) * .14, on = m => { const q = put(m, { at: [4.5, .7, 0], rot: [0, 0, -PI / 2] }), i = []; for (let t = 0; t < q.i.length; t += 3) if (q.p[q.i[t] * 3 + 1] > -.1 || q.p[q.i[t + 1] * 3 + 1] > -.1 || q.p[q.i[t + 2] * 3 + 1] > -.1) i.push(q.i[t], q.i[t + 1], q.i[t + 2]); return { ...q, i, p: q.p.map((v, k) => k % 3 === 1 ? max(v, -.12) : v) }; };
  s.add(on(warp(lathe(WRAP.map(([q, y]) => [q * .95, y]), by(l, 18, 12, 7), { hard: 180 }), (x, y, z) => { const k = swell(atan2(x, z), y); return [x * k, y, z * k]; }, 180)), 'flesh', { tint: flesh });
  for (let i = 0; i < by(l, 7, 6, 0); i++) silk(on(sheet((u, v) => { const a = u * TAU, y = clamp(.22 + i * .58 + sin(a + i * 2.1) * .24 + (v - .5) * (.62 + noise(sin(a) * 1.4, i * 3, cos(a) * 1.4, 23) * .5), 0, 4.1), q = girth(y) * swell(a, y) * (.985 + sin(v * PI) * .05 + (i % 3) * .012); return [sin(a) * q, y, cos(a) * q]; }, by(l, 20, 12), by(l, 3, 2), { double: false, width: 9, height: .6 })), {}, spun(240 + i));
  return s.shade({ rays: by(l, 28, 28, 40), reach: 4, dark: .36 });
});
// A stay: a cable of silk from the ground (+z) up to the tower (-z), smaller ones to either side, a torn veil hung on it.
const STAY = t => [0, 25 * t ** 1.32, 9 - 18 * t];
parts.silk_stay = levels(l => {
  const s = new Shape(), r = rng(141), web = spun(141, 3), n = by(l, 12, 6, 3), silk = (m, o) => s.add(m, 'silk', { ...o, tint: web });
  silk(tube(range(n + 1, i => { const p = STAY(i / n); return [...p, .13 + .12 * abs(i / n - .4)]; }), by(l, 6, 4, 3), { cap: false }));
  silk(warp(lathe([[.85, 0], [.7, .4], [.42, 1.1], [.26, 1.7], [0, 1.95]], by(l, 9, 6, 4), { hard: 180 }), (x, y, z) => [x * (1 + noise(x * 2, y * 2, z, 5) * .25), y, z - y * .3]), { at: [0, 0, 9.15] });
  if (l < 2) for (const [t, x, z, q] of [[.42, -2.6, 8.2, .06], [.42, 2.3, 7.4, .07], [.66, 3.2, 5.2, .06], [.7, -3.4, 4.4, .05], [.25, 1.3, 8.8, .06]].slice(0, by(l, 5, 3))) { const a = STAY(t); silk(rod([[...a, q], [lerp(a[0], x, .5), a[1] * .42, lerp(a[2], z, .5), q * .8], [x, 0, z, q * 1.6]], q, 3)); if (!l) silk(lathe([[.3, 0], [.14, .3], [0, .7]], 5), { at: [x, 0, z] }); }
  const veil = (t0, t1, deep, side, seed) => sheet((u, v) => { const a = STAY(lerp(t0, t1, u)), h = deep * sin(u * PI) ** .6 * (.75 + noise(u * 7, seed, 0, 3) * .6), k = v * h; return [a[0] + side * k * .22 + sin(u * 11 + v * 3) * .1 * v, a[1] - k, a[2] + noise(u * 3, v * 2, seed, 4) * .5 * v]; }, by(l, 12, 7, 3), by(l, 4, 2, 1), { width: 9, height: deep });
  const T = (x, y, z, ...q) => mul3(web(x, y, z, ...q), .85); s.add(veil(.2, .55, 3.6, 1, 2), 'silk', { tint: T, sway: .12 }); if (l < 2) s.add(veil(.5, .84, 5.4, -1, 9), 'silk', { tint: T, sway: .1 });
  return s.shade({ reach: 1.6, dark: .45 });
});

/* ---------- four signs ---------- */
// Flat fields d(x, y), half a metre from the middle to the edge: an open eye, a hand, a moon, a key.
const seg2 = (ax, ay, bx, by, ra, rb = ra) => { const dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy; return (x, y) => { const t = clamp(((x - ax) * dx + (y - ay) * dy) / q); return hypot(x - ax - dx * t, y - ay - dy * t) - lerp(ra, rb, t); }; };
const any = (...f) => (x, y) => min(...f.map(g => g(x, y)));
const SIGN = {
  eye: any((x, y) => abs(max(hypot(x, y + .24) - .5, hypot(x, y + -.12) - .5) + .035) - .042, (x, y) => hypot(x, y + .06) - .135, ...[-2, -1, 0, 1, 2].map(i => seg2(sin(i * .36) * .4, cos(i * .36) * .4 - .06, sin(i * .4) * .53, cos(i * .4) * .53 - .04, .034, .024))),
  hand: any((x, y) => hypot(x / 1, (y + .15) / 1.08) - .185, seg2(0, -.2, 0, -.47, .125, .115), seg2(-.125, -.08, -.235, .27, .05, .044), seg2(-.045, -.02, -.08, .43, .052, .046), seg2(.045, -.02, .075, .42, .052, .046), seg2(.125, -.08, .215, .3, .048, .042), seg2(.1, -.26, .37, .02, .062, .048)),
  moon: (x, y) => max(hypot(x + .03, y) - .47, .375 - hypot(x - .17, y - .07)),
  key: any((x, y) => abs(hypot(x, y - .26) - .165) - .052, seg2(0, .06, 0, -.46, .046), seg2(0, -.44, .22, -.44, .045), seg2(0, -.28, .17, -.28, .045), seg2(-.07, .06, .07, .06, .05))
};
// A sign raised out of whatever is behind it (its face at z = 0): k its size, h how far it stands out.
const raised = (sign, k, h) => (x, y, z) => { const d = SIGN[sign](x / k, y / k) * k, e = abs(z) - h; return min(max(d, e), 0) + hypot(max(d + .02, 0), max(e + .02, 0)) - .02; };
const PALE = [1.75, 1.7, 1.55], signed = (sign, k, y0, ground, seed) => (x, y, z, nx, ny, nz) => { const on = smooth(.012, -.004, SIGN[sign](x / k, (y - y0) / k) * k) * (nz > -.3 ? 1 : 0), c = 1 + fbm(x * 3, y * 3, z * 3, seed) * .35; return mix3(mul3(ground, c), mul3(PALE, .92 + (c - 1) * .5), on); };
Object.keys(SIGN).forEach((sign, i) => {
  // the plaque that comes to one of the four niches on the tower: foot at y = 0, 1.1 m high
  parts['sign_' + sign] = levels(l => {
    const s = new Shape(), f = raised(sign, 1.02, .085), slab = S.box([.55, .55, .05], [0, 0, 0], .045), chip = (x, y, z) => slab(x, y, z) + max(0, noise(x * 4, y * 4, i * 7, 150) - .45) * .1;
    const T = signed(sign, 1.02, .55, [.42, .43, .45], 151 + i), whole = (x, y, z) => f(x, y - .55, z - .05); if (l > 1) s.add(box(1.1, 1.1, .1), 'stone', { tint: T });
    s.add(carve(l > 1 ? whole : (x, y, z) => min(chip(x, y - .55, z), whole(x, y, z)), [-.62, -.06, l > 1 ? .02 : -.12], [.62, 1.16, .22], by(l, .026, .034, .034), by(l, 900, 360, 130), { error: by(l, .012, .04, .06) }), 'stone', { tint: T });
    return s.shade({ reach: .3, dark: .45, ground: false });
  });
  // the stone beside its chime: a slab with a broken head, the sign as tall as a man's reach
  parts['chime_stone_' + sign] = levels(l => {
    const s = new Shape(), r = rng(160 + i), T = stained({ base: [.62, .64, .67], tides: [], up: 1, seed: 160 + i, streak: .6 }), tops = [[[1.05, 3.1], [.5, 3.5], [-.3, 3.62], [-1.02, 3.2]], [[1.1, 2.9], [.7, 3.45], [.1, 3.3], [-.6, 3.6], [-1.05, 3.05]], [[1, 3.35], [.2, 3.7], [-.7, 3.5], [-1.1, 2.9]], [[1.08, 3.3], [.6, 3.6], [0, 3.72], [-.7, 3.3], [-1, 3]]][i];
    s.add(warp(split(extrude([[-1.12, 0], [1.12, 0], ...tops], .46, { holes: [] }), by(l, .7, 1.6, 9)), (x, y, z) => [x + noise(y * 1.2, z, i, 3) * .06, y, z + noise(x * 1.3, y * 1.3, i, 4) * .05 * (z < 0 ? 1 : .2) + (z > 0 ? 0 : (3.6 - y) * -.05)]), 'stone', { tint: T });
    s.add(split(box(2.7, .34, 1.1, l ? 0 : .06), by(l, 1, 9)), 'stone', { at: [0, 0, .12], tint: T });
    if (l < 2) s.add(rod(range(by(l, 25, 13), k => [sin(k / by(l, 24, 12) * TAU) * .98, 2.12 + cos(k / by(l, 24, 12) * TAU) * .98, .24]), .055, 4), 'stone', { tint: mul3(PALE, .72) });
    const f = raised(sign, 1.72, .1); s.add(carve((x, y, z) => f(x, y - 2.12, z - .24), [-.92, 1.2, .1], [.92, 3.04, .4], by(l, .042, .06, .06), by(l, 640, 240, 150), { error: by(l, .02, .05, .1) }), 'stone', { tint: (x, y, z) => mul3(PALE, .95 + fbm(x * 3, y * 3, z, 5) * .3) });
    return s.shade({ reach: .7, dark: .4 });
  });
});
// The tall slab on the tower's face, its four niches empty, a bell over them.
const NICHES = [6, 4.66, 3.32, 1.98];
parts.order_slab = levels(l => {
  const s = new Shape(), T = stained({ base: [.86, .87, .88], tides: [], up: 1.6, seed: 181, streak: .5 }), n = by(l, 1.2, 3, 99), b = by(l, .05, 0), add = (w, h, d, at, tint = T) => s.add(split(box(w, h, d, b), n), 'stone', { at, tint });
  add(1.9, 7.4, .3, [0, .3, -.25], (x, y, z, ...q) => mul3(T(x, y, z, ...q), abs(x) < .64 && y > 1.8 && y < 7.3 ? .4 : 1));
  for (const e of [-1, 1]) add(.36, 7, .62, [e * .82, .3, .05]);
  for (const y of [1.6, ...NICHES.slice().reverse().map(y => y + 1.17)]) add(1.34, y === 1.6 ? .38 : .17, .66, [0, y, .06]);
  add(2.5, .34, 1.3, [0, 0, .1]); add(2.1, .5, .8, [0, 7.3, .02]);
  s.add(extrude([[-1.05, 7.8], [1.05, 7.8], [.5, 9], [0, 9.55], [-.5, 9]], .5), 'stone', { tint: T });
  const d = (x, y) => { const w = y > .22 ? .235 * sqrt(max(0, 1 - ((y - .22) / .2) ** 2)) : lerp(.235, .4, smooth(.1, -.36, y)); return min(max((abs(x) - w) * .85, y - .43, -.36 - y), hypot(x, y + .42) - .1, abs(hypot(x, y - .47) - .08) - .03); };
  if (l < 2) s.add(carve((x, y, z) => max(d(x, y - 8.45), abs(z - .25) - .12), [-.5, 7.8, .1], [.5, 9.1, .42], by(l, .045, .08), by(l, 420, 140), { error: .02 }), 'stone', { tint: mul3(PALE, .8) });
  return s.shade({ reach: .8, dark: .34 });
});

/* ---------- the chimes and the four places they hang in ---------- */
// Long bones and little bells on a hoop of bone, a shoulder blade under them for the draught to take. Hangs from its top.
parts.chime = levels(l => {
  const s = new Shape(), r = rng(191), bone = (x, y, z) => mul3([1.12, 1.05, .92], .9 + fbm(x * 9, y * 4, z * 9, 3) * .5), sway = (x, y) => .55 * clamp(-y / 1.4), at = (a, q, y) => [sin(a) * q, y, cos(a) * q];
  s.add(rod(range(by(l, 15, 9, 6), i => at(i / by(l, 14, 8, 5) * TAU, .3, -.36 + sin(i * 2.1) * .01)), .032, by(l, 5, 3)), 'bone', { tint: bone, sway });
  if (l < 2) for (let i = 0; i < 3; i++) s.add(rod([[0, 0, 0], at(i / 3 * TAU, .3, -.36)], .012, 3), 'silk', { tint: SILK, sway }); else s.add(rod([[0, 0, 0], [0, -.36, 0]], .04, 3), 'silk', { tint: SILK });
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, h = .5 + ((i * 4) % 9) / 9 * .42, k = .034, top = -.46, p = at(a, .29, 0), pts = by(l, [[k * 1.5, 0], [k * 1.6, .05], [k, .12], [k * .85, .5], [k, .88], [k * 1.7, .95], [k * 1.4, 1]], [[k * 1.6, 0], [k, .3], [k * 1.5, 1]], [[k * 1.4, 0], [k * 1.4, 1]]); s.add(tube(pts.map(([q, t]) => [p[0] + sin(t * 3 + i) * .008, top - h * t, p[2], q]), by(l, 5, 4, 3)), 'bone', { tint: bone, sway }); if (!l) s.add(rod([[p[0], -.36, p[2]], [p[0], top, p[2]]], .008, 3), 'silk', { tint: SILK, sway }); }
  for (let i = 0; i < by(l, 5, 5, 0); i++) { const a = (i + .3) / 5 * TAU, p = at(a, .16, -.66 - (i % 3) * .1); s.add(lathe([[.075, 0], [.05, .05], [.036, .1], [0, .13]].map(([q, y]) => [q, y - .13]), by(l, 8, 5)), 'iron', { at: p, tint: [1.7, 1.35, .75], sway }); if (!l) { s.add(rod([[p[0], p[1], p[2]], [p[0], -.36, p[2]]], .007, 3), 'silk', { tint: SILK, sway }); s.add(lathe([[0, -.18], [.02, -.15], [0, -.11]], 5), 'iron', { at: p, tint: [1, .8, .5], sway }); } }
  s.add(rod([[0, -.36, 0], [0, -1.12, 0]], .012, 3), 'silk', { tint: SILK, sway });
  s.add(warp(extrude([[-.13, -1.4], [0, -1.34], [.15, -1.12], [.02, -1.06], [-.1, -1.1]], .025), (x, y, z) => [x, y, z + x * x * 1.4]), 'bone', { tint: bone, sway });
  return s.shade({ reach: .25, ground: false, dark: .4 });
});
// The eye: a hoop of bound poles like an eye on end, the chime hung in it for a pupil, threads all round to the lid.
const LID = (t, e) => { const y = cos(t * PI), q = 1.85 * (1 - y * y) ** .72; return [e * q, 2.95 + y * 3.15, 0]; };
parts.chime_eye = levels(l => {
  const s = new Shape(), r = rng(201), web = spun(201, 1.4), n = by(l, 16, 9, 5);
  for (const e of [-1, 1]) s.add(tube(range(n + 1, i => { const t = i / n, p = LID(t, e); return [p[0] + (l ? 0 : noise(t * 6, e, 0, 4) * .1), p[1], noise(t * 4, e * 5, 0, 5) * .14, .2 + .06 * sin(t * PI) + (l ? 0 : abs(sin(t * 31)) * .035)]; }), by(l, 7, 5, 3), { cap: false }), 'silk', { tint: web });
  s.add(rod(curve([[0, 5.9, 0, .2], [.1, 6.5, .1, .12], [-.1, 7.1, .1, .04]], by(l, 3, 1)), .2, by(l, 6, 4, 3)), 'silk', { tint: web });
  if (l < 2) for (let i = 0; i < by(l, 17, 9); i++) { const t = .06 + (i % 9) / 9 * .62, e = i < 9 ? 1 : -1, p = LID(t, e), q = atan2(p[0], p[1] - 3); s.add(rod([[p[0], p[1], 0], [sin(q) * .3, 3.22 + cos(q) * .1, 0]], .02, 3), 'silk', { tint: SILK }); }
  s.add(rod([[0, 6, 0], [0, 3.58, 0]], .03, 3), 'silk', { tint: SILK });
  s.add(warp(lathe([[1.5, 0], [1.2, .16], [.6, .34], [0, .42]], by(l, 12, 7, 5), { hard: 180 }), (x, y, z) => [x * (1 + noise(x, y, z, 6) * .3), y, z * .62]), 'silk', { tint: web });
  return s.shade({ reach: .9, dark: .4 });
});
// The hand: five colossal finger bones out of the ground, closing over the chime; open toward +z.
// (turned from +z, joints from the root as [out, up], how thick)
const FINGERS = [[66, [[3.2, -.3], [3.7, 1.9], [2.5, 3.6]], .4], [128, [[3.2, -.3], [3.75, 2.5], [2.85, 4.6], [1.15, 5.1]], .36], [180, [[3.2, -.3], [3.8, 2.9], [2.9, 5.2], [1.1, 5.8]], .38], [230, [[3.2, -.3], [3.75, 2.7], [2.8, 4.85], [1.1, 5.35]], .36], [284, [[3.2, -.3], [3.6, 2.2], [2.7, 4], [1.25, 4.5]], .3]];
parts.chime_hand = levels(l => {
  const s = new Shape(), bone = (x, y, z, nx, ny) => { let c = mul3([1.02, .99, .9], .9 + fbm(x * .9, y * .7, z * .9, 211) * .6); c = mix3(c, [.36, .31, .27], smooth(1.5, 0, y + noise(x * 2, y, z * 2, 3) * .5) * .75); return mix3(c, [1.3, 1.28, 1.2], smooth(.4, .9, ny) * .3); };
  for (const [deg, joints, w] of FINGERS) {
    const a = deg * PI / 180, at = ([q, y]) => [sin(a) * q, y, cos(a) * q];
    // one long bone from joint to joint, thick at both ends; the last runs to a point
    for (let j = 0; j + 1 < joints.length; j++) { const A = at(joints[j]), B = at(joints[j + 1]), last = j + 2 === joints.length, k = w * (1 - j * .2), prof = by(l, [[0, .7], [.04, 1.05], [.1, 1], [.22, .66], [.5, .56], [.8, .64], [.9, .95], [.97, .98], [1, .6]], [[0, .9], [.1, 1], [.3, .6], [.75, .6], [.92, .97], [1, .6]], [[0, 1], [.5, .6], [1, .9]]).map(([t, q]) => [t, last && t > .5 ? lerp(.6, .16, (t - .5) * 2) : q]); s.add(tube(prof.map(([t, q]) => [...A.map((v, i) => lerp(v, B[i], t) + (i === 1 ? sin(t * PI) * .12 : 0)), q * k]), by(l, 8, 5, 4)), 'bone', { tint: bone }); }
    const tip = joints[joints.length - 1]; if (l < 2) s.add(rod([[sin(a) * tip[0], tip[1], cos(a) * tip[0], .03], [sin(a) * tip[0] * .4, (tip[1] + 3.7) / 2 - .1, cos(a) * tip[0] * .4, .022], [0, 3.62, 0, .03]], .03, 3), 'silk', { tint: SILK });
    if (l < 2) s.add(warp(lathe([[.95, 0], [.8, .22], [.42, .46], [0, .5]], by(l, 9, 6), { hard: 180 }), (x, y, z) => { const k = 1 + noise(x * 2 + deg, y * 3, z * 2, 5) * .5; return [x * k, y * k, z * k]; }), 'bone', { at: [sin(a) * 3.35, -.06, cos(a) * 3.35], tint: (x, y, z) => mul3(bone(x, y, z, 0, 0), .7) });
  }
  return s.shade({ reach: 1.4, dark: .36 });
});
// The moon: a stone crescent on end beside a dry well; something pale lies at the bottom of the shaft.
parts.chime_well = levels(l => {
  const s = new Shape(), n = by(l, 26, 14, 7), T = stained({ base: [1.25, 1.24, 1.2], tides: [], up: 1.3, seed: 221, streak: .5 }), D = stained({ base: [.7, .72, .74], tides: [], up: .5, seed: 222 }), out = [], inn = [];
  for (let i = 0; i <= n; i++) { const a = lerp(-3.5, .72, i / n), k = sin(i / n * PI) ** .85; out.push([sin(a) * 3.05 + .1, 2.95 + cos(a) * 3]); inn.unshift([sin(a) * (3.02 - 1.35 * k) + .1, 2.95 + cos(a) * (2.97 - 1.35 * k)]); }
  const outline = [...inn, ...out].filter(p => p[1] > -.4);
  s.add(warp(split(extrude(outline, .56, { bevel: l ? 0 : .07 }), by(l, .7, 1.8, 9)), (x, y, z) => { const c = noise(x * 1.5, y * 1.5, 3, 9), k = l > 1 ? 0 : max(0, c - .25) * .22 + noise(x * 4, y * 4, z, 4) * .025; return [x, y, z - Math.sign(z) * k]; }), 'stone', { tint: T });
  s.add(rod([[0, 5.75, 0], [0, 3.58, 0]], .03, 3), 'silk', { tint: SILK });
  const seg = by(l, 18, 11, 7); s.add(lathe([[1.24, 0], [1.16, .72]], seg), 'skulls', { tint: [.85, .8, .74] }); s.add(flip(lathe([[.82, 0], [.82, .9]], seg)), 'slate', { tint: [.8, .85, .9] });
  s.add(warp(lathe([[1.16, .7], [1.32, .74], [1.32, .92], [1.24, .97], [.84, .97], [.8, .9]].filter((_, i) => l < 2 || i % 2), seg, { hard: 30 }), (x, y, z) => { const a = atan2(x, z), j = noise(sin(a) * 4, 0, cos(a) * 4, 7); return [x * (1 + j * .03), y + j * .04, z * (1 + j * .03)]; }), 'stone', { tint: D });
  s.add(lathe([[.82, .12], [.5, .1], [0, .1]], seg), 'stone', { tint: [.35, 1, .9], glow: .55 });
  return s.shade({ reach: 1.1, dark: .36 });
});
// The keyhole: two winged mourners of stone hold the chime up between them; one passes under their joined hands.
parts.chime_keyhole = levels(l => {
  // One of them upright, looking to +x, crowned, its arms lifted; then leaned a little toward the other.
  const s = new Shape(), figure = (seed, nod) => {
    const fold = (x, y, z) => { const a = atan2(x, z); return (abs(sin(a * 6 + noise(a * 2, y * .5, 0, seed) * 1.7)) - .6) * .11 * smooth(3, .8, y) + noise(x * 2.4, y * 1.2, z * 2.4, seed) * .035; };
    const robe = S.blend(.22, S.limb([0, .15, 0], [0, 2.25, 0], .74, .38), S.limb([0, 2.25, 0], [.05, 3.05, 0], .38, .42), S.limb([.05, 3.3, -.45], [.05, 3.3, .45], .27), S.limb([-.4, .1, 0], [-1, .05, 0], .5, .22));
    const head = S.blend(.06, S.ellipsoid([.25, .34, .23], [.2 + nod, 4.14, 0]), S.limb([.42 + nod, 4.2, 0], [.5 + nod, 4.05, 0], .04, .065), S.ellipsoid([.11, .09, .11], [.37 + nod, 3.88, 0]), S.limb([.05, 3.4, 0], [.14 + nod, 3.95, 0], .17, .16));
    const veil = S.carve(.05, S.blend(.14, S.limb([.06 + nod, 4.28, 0], [-.38, 3.45, 0], .33, .44), S.limb([-.38, 3.45, 0], [-.62, 1.5, 0], .4, .2)), S.ellipsoid([.34, .42, .22], [.5 + nod, 4.08, 0]));
    const crown = range(by(l, 9, 9, 0), k => { const a = (k + .5) / 9 * TAU; return S.limb([.08 + nod + sin(a) * .29, 4.4, cos(a) * .29], [.06 + nod + sin(a) * .4, 4.82 + (k % 2) * .14, cos(a) * .4], .07, .03); });
    const arms = [-1, 1].flatMap(q => [S.limb([.05, 3.32, q * .5], [.74, 3.88, q * .52], .2, .17), S.limb([.74, 3.88, q * .52], [1.56, 4.68, q * .13], .16, .1), S.limb([1.56, 4.68, q * .13], [1.84, 4.86, q * .05], .11, .07), S.limb([.74, 3.86, q * .52], [.6, 2.75, q * .56], .19, .05), S.limb([1.14, 4.26, q * .34], [.86, 3.3, q * .46], .13, .05)]);
    const wings = [-1, 1].flatMap(q => [S.limb([-.2, 3.2, q * .3], [-.66, 4.5, q * .58], .16, .15), ...range(by(l, 5, 5, 2), k => S.limb([-.66 + k * .09, 4.5 - k * .3, q * (.58 - k * .03)], [-1.32 + k * .1, .75 + k * .52, q * (.5 + k * .05)], by(l, .17, .17, .3), by(l, .07, .07, .14)))]);
    const socket = S.union(S.sphere(.07, [.42 + nod, 4.2, .09]), S.sphere(.07, [.42 + nod, 4.2, -.09]));
    return S.union(S.blend(.07, (x, y, z) => robe(x, y, z) + fold(x, y, z), ...arms, S.carve(.03, head, socket), veil), ...crown, ...wings);
  };
  const left = S.move(figure(231, .04), [-2.22, 0, .04], 0, 0, -.1), right = S.move(figure(236, 0), [-2.2, 0, .05], 0, 0, -.095), pair = (x, y, z) => min(left(x, y, z), right(-x, y, -z));
  s.add(carve(pair, [-3.7, 0, -1.1], [3.7, 5.2, 1.1], by(l, .075, .13, .24), by(l, 4200, 1000, 230), { error: .025, floor: true }), 'stone', { tint: stained({ base: [.98, .99, 1], tides: [], up: 2.2, seed: 231, streak: .7, crust: .8 }) });
  s.add(rod([[-.3, 4.62, 0, .05], [-.12, 4.7, 0, .09], [0, 4.6, 0, .11], [.12, 4.7, 0, .09], [.3, 4.62, 0, .05]], .06, by(l, 5, 4, 3)), 'silk', { tint: spun(233) });
  s.add(rod([[0, 4.6, 0], [0, 3.58, 0]], .035, 3), 'silk', { tint: SILK });
  return s.shade({ reach: 1.5, dark: .32 });
});

await build(parts);
