// The Hollow: Helion's wonders far out, kilometres from the city (public/helion/landmarks-wonders.js puts them down).
//   /home/user/helion-tools/build wonders [name ...]
// Every maker takes a level of detail (0 fine, 1, 2 coarse) and is written for all three. The sun stands in the north, 21
// degrees up, and does not move: some of these places are built round that one ray. Nothing here may read as a cross.
import { Shape, box, lathe, cylinder, tube, sheet as kitSheet, face, extrude, carve, S, rng, noise, fbm, warp, split, normals, boxUV, put, clamp, lerp, smooth, thin } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const { sin, cos, tan, abs, min, max, hypot, atan2, sqrt, floor, ceil, round, PI } = Math, TAU = PI * 2, UP = 21 * PI / 180;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const levels = fn => () => [fn(0), fn(1), fn(2)];
const by = (l, ...v) => v[min(l, v.length - 1)];
const blank = () => ({ p: [], n: [], uv: [], i: [], c: [] });
// A number 0..1 from three whole ones, always the same.
const dice = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// A face of its own shade: no two stones of a wall are quite alike.
const quad = (m, pts, k = 1, along) => { const n = m.p.length / 3; face(m, pts, along); for (let v = n; v < m.p.length / 3; v++) m.c.push(k, k, k, 0); return m; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
const merge = (...list) => { const m = { p: [], n: [], uv: [], i: [] }; for (const q of list) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
// A sheet with normals of its own form; `hard`: sharper folds than that stay sharp.
const sheet = (fn, nu, nv, { hard = 180, ...o } = {}) => { const m = normals(kitSheet(fn, nu, nv, { ...o, double: false }), hard); return o.double ? merge(m, flip(m)) : m; };
const rod = (pts, r, seg = 4, cap = false, tile = 1) => tube(pts.map(p => [p[0], p[1], p[2], p[3] ?? r]), seg, { cap, tile });
const ring = (R, y, n, from = 0, sweep = TAU) => Array.from({ length: n + 1 }, (_, i) => { const a = from + i / n * sweep; return [sin(a) * R, y, cos(a) * R]; });

// A wall of blocks: cells between us (left to right, seen from outside) and vs (bottom to top), each set back by depth(i, j)
// metres (null: a hole, its sides `thick` deep). at(u, v, d) says where a point d metres inside the face lies. Flanks and
// ledges come where neighbours differ; cap: every top is covered that far inward.
function ashlar(m, { us, vs, depth, at, shade = () => 1, thick = 1, cap = 0, foot = false }) {
  const N = us.length - 1, M = vs.length - 1, D = [], K = []; for (let j = 0; j < M; j++) { D.push([]); K.push([]); for (let i = 0; i < N; i++) { D[j].push(depth(i, j)); K[j].push(shade(i, j)); } }
  const go = d => d === null ? thick : d, put4 = (a, b, c, e, k) => quad(m, [at(...a), at(...b), at(...c), at(...e)], k);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const d = D[j][i], [u0, u1, v0, v1, k] = [us[i], us[i + 1], vs[j], vs[j + 1], K[j][i]];
    if (d !== null) put4([u0, v0, d], [u1, v0, d], [u1, v1, d], [u0, v1, d], k);
    if (i + 1 < N) { const a = go(d), b = go(D[j][i + 1]); if (a > b + .01) put4([u1, v0, a], [u1, v0, b], [u1, v1, b], [u1, v1, a], K[j][i + 1]); else if (b > a + .01) put4([u1, v0, a], [u1, v0, b], [u1, v1, b], [u1, v1, a], k); }
    if (j + 1 < M) { const a = go(d), b = go(D[j + 1][i]); if (b > a + .01) put4([u0, v1, a], [u1, v1, a], [u1, v1, b], [u0, v1, b], k); else if (a > b + .01) put4([u0, v1, a], [u1, v1, a], [u1, v1, b], [u0, v1, b], K[j + 1][i] * .8); }
    else if (cap && d !== null && cap > d) put4([u0, v1, d], [u1, v1, d], [u1, v1, cap], [u0, v1, cap], k);
    if (foot && !j && d !== null) put4([u0, v0, thick], [u1, v0, thick], [u1, v0, d], [u0, v0, d], k * .7);
  }
  return m;
}
// The same surface laid on several times its size, for what is looked at from a hundred metres.
const large = (m, k) => { m.uv = m.uv.map(v => v * k); return m; };
const steps = (a, b, n, jig = 0, seed = 0) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n) + (i && i < n ? (dice(i, n, seed) - .5) * jig * (b - a) / n : 0));

/* ---------------------------------------------------------------- what the sea did */
// Colours of white stone: cut ivory, duller below the tide line that runs round everything tall at 6.5 m, streaked under
// ledges by what ran down when the water left, salt on every top and every foot.
const IVORY = [1, .97, .9], TIDE = 6.5, STAIN = [.6, .5, .42], SALT = [1.16, 1.14, 1.1];
const sea = ({ base = IVORY, tide = TIDE, foot = .9, rain = .5, patch = .2, crust = .5, seed = 3, size = 1 } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul3(base, 1 + fbm(x / (4 * size), y / (3 * size), z / (4 * size), seed) * patch * 2);
  const side = 1 - abs(ny), streak = smooth(.08, .55, noise(x * 1.3 / size, y * .06 / size, z * 1.3 / size, seed + 7)) * side;
  c = mix3(c, mul3(c, [.62, .55, .48]), streak * rain);
  if (tide) {
    const t = tide + noise(x * .35, 1, z * .35, seed + 5) * .5, under = smooth(t + .15, t - .5, y);
    c = mix3(c, mul3(c, [.84, .79, .73]), under * (.75 + noise(x * .8, y * .8, z * .8, seed + 6) * .25)); c = mix3(c, mul3(base, STAIN), smooth(.75, .1, abs(y - t + .25)) * .7 * side);
  }
  if (foot) c = mix3(c, SALT, smooth(foot, 0, y + noise(x * .9, 0, z * .9, seed + 9) * foot * .6) * .8);
  c = mix3(c, SALT, smooth(.45, .9, ny) * smooth(-.3, .3, fbm(x / 2, y / 2, z / 2, seed + 11)) * crust);
  return ny < -.5 ? mul3(c, .82) : c;
};
// Old bronze: green where the sea lay, brown where hands and wind have been, bright on its edges.
const bronze = (seed = 5, k = 1) => (x, y, z, nx, ny, nz) => { const f = fbm(x * .8, y * .5, z * .8, seed), run = smooth(.1, .6, noise(x * 2.4, y * .16, z * 2.4, seed + 3)) * (1 - abs(ny)); let c = mix3([.95, .98, .94], [.62, .52, .4], smooth(-.05, .4, f)); c = mix3(c, [1.22, 1.3, 1.2], run * .45); return mul3(c, k * (ny < -.4 ? .8 : 1)); };
const rust = (seed = 5, base = [.95, .82, .72]) => (x, y, z, nx, ny) => { const f = fbm(x * .9, y * .6, z * .9, seed); let c = mix3(base, [1.15, .78, .55], smooth(-.1, .4, f)); c = mix3(c, [.5, .42, .38], smooth(.1, .5, noise(x * 2, y * .2, z * 2, seed + 2)) * (1 - abs(ny)) * .7); return mix3(c, SALT, smooth(.6, 0, y) * .5 + smooth(.6, .95, ny) * .25); };
// Salt the wind has laid against something: a long low back, w wide, h high, d deep, its steep side at z = 0.
const drift = (w, h, d, seed, nu = 10, nv = 5) => boxUV(sheet((u, v) => { const a = u * 2 - 1, e = max(0, 1 - a * a), q = 1 - v, D = d * sqrt(e) * (1 + noise(u * 5, 1, 0, seed) * .3); return [-a * w / 2, h * e * (1 + noise(u * 4, 2, v * 2, seed) * .4) * q * q - .08, v * D]; }, nu, nv, { hard: 60 }));
const saltTint = (seed = 2) => (x, y, z) => mul3([1.02, 1.01, .99], .95 + fbm(x * .7, y, z * .7, seed) * .25);
// A field cut to a mesh with its texture laid on, coarser for the farther levels.
const cut = (f, a, b, l, cell, count, o = {}) => carve(f, a, b, by(l, ...cell), by(l, ...count), { error: by(l, .012, .04, .2), hard: by(l, 42, 52, 70), ...o });

const parts = {};

/* ================================================================ small things that belong to all of them */
// A cut stone fallen out of something great: 1.7 x .85 x 1.1 m, a corner gone.
parts.wonder_block = levels(l => {
  const s = new Shape(); if (l > 1) { s.add(box(1.62, .8, 1.02), 'marble', { tint: [.9, .86, .8] }); return s.shade({ reach: .8 }); }
  const m = warp(split(box(1.7, .85, 1.1, .05), by(l, .6, 9)), (x, y, z) => { const k = noise(x * 1.2, y * 1.2, z * 1.2, 8) * .07, q = max(0, x * .7 + y * .6 + z * .55 - 1.08); return [x - q * .7 + k, y - q * .7 + (y > .3 ? k : 0), z - q * .5 + k * .6]; }, 30);
  s.add(m, 'marble', { tint: sea({ tide: 0, foot: .3, seed: 12, size: .5 }) }); return s.shade({ reach: .8, dark: .4 });
});
// A bronze bowl on a white foot, in it a handful of embers that will not go out. (lamp: [0, 1.02, 0])
parts.wonder_bowl = levels(l => {
  const s = new Shape(), n = by(l, 14, 8, 5);
  s.add(lathe(by(l, [[.3, 0], [.3, .08], [.2, .14], [.13, .3], [.12, .52], [.2, .64], [.22, .68]], [[.3, 0], [.13, .3], [.22, .68]], [[.26, 0], [.17, .68]]), n, { hard: 30 }), 'marble', { tint: sea({ tide: 0, foot: .25, seed: 14, size: .3 }) });
  s.add(lathe(by(l, [[.1, .66], [.34, .74], [.44, .88], [.45, .93], [.4, .93], [.36, .86], [0, .8]], [[.1, .66], [.44, .88], [.42, .93], [0, .82]], [[.1, .66], [.44, .92], [0, .84]]), n, { hard: 30 }), 'verdigris', { tint: bronze(4) });
  s.add(warp(lathe([[.35, .82], [.24, .93], [0, .97]], by(l, 9, 6, 4)), (x, y, z) => [x, y + noise(x * 9, 0, z * 9, 3) * .06, z], 20), 'rock', { tint: [.7, .5, .45], glow: (x, y, z) => .35 + .5 * smooth(-.2, .4, noise(x * 8, 1, z * 8, 6)) });
  return s.shade({ reach: .4, dark: .4 });
});

/* ================================================================ 1. the Pharos */
// Three towers one on the other, square, eight-sided and round, 46 m, and a crack through all three from the lamp to the
// foot. It runs north and south, so the light behind the tower burns in it like a red thread; at the ground it is a door.
// The western half has sunk and leans away. Inside: a shaft to the top, stubs of a stair, and far up the ember in its cage.
const PH = { door: .98, w1: 7.4, w2: 6.7, y1: 19.6, a1: 4.95, a2: 4.5, y2: 33.6, r1: 3.15, r2: 2.95, y3: 39.8 };
const phPath = y => (abs(((y * .121 + .18) % 1 + 1) % 1 - .5) * 4 - 1) * lerp(1.15, .5, smooth(3, 34, y)) * smooth(1.5, 6, y) + noise(y * .45, 3, 0, 21) * .4 * smooth(2, 6, y);
const phGap = y => y < 3 ? PH.door : lerp(PH.door, .24, smooth(3, 8.5, y)) + smooth(14, 40, y) * .2 + abs(noise(y * .8, 1, 0, 22)) * .16;
const LEAN = [{ rot: [0, 0, -.006], at: [0, 0, 0] }, { rot: [.004, 0, .024], at: [-.12, -.5, 0] }];   // the eastern half, the western
parts.pharos_tower = levels(l => {
  const s = new Shape(), H = by(l, .871, 2.45, 6.53), tint = sea({ seed: 31, size: 1.6, foot: 1.6, rain: .7, patch: .16 }), dark = sea({ base: [.78, .74, .68], seed: 33, size: 1.2, foot: 1.2, rain: .3 });
  const half = y => y < PH.y1 ? lerp(PH.w1, PH.w2, y / PH.y1) : 0, tier = y => y < PH.y1 - .01 ? 0 : y < PH.y2 - .01 ? 1 : 2, shaft = [4.3, 3.2, 1.9];
  const oct = y => lerp(PH.a1, PH.a2, (y - PH.y1) / (PH.y2 - PH.y1)), rnd = y => lerp(PH.r1, PH.r2, (y - PH.y2) / (PH.y3 - PH.y2));
  // the outline of one half at a height, from its southern crack round to its northern one (the eastern half; the other is mirrored)
  const outer = (y, t, xs, xn) => {
    if (t === 0) { const w = half(min(y, PH.y1 - .001)), q = by(l, [.5, 0, -.5], [0], []), e = by(l, [.42, .7], [], []); return [[xs, w], ...e.map(k => [w * k, w]), [w, w], ...q.map(k => [w, w * k]), [w, -w], ...e.map(k => [w * k, -w]).reverse(), [xn, -w]]; }
    if (t === 1) { const a = oct(y), h = a * .414; return [[xs, a], [h, a], [a, h], [a, -h], [h, -a], [xn, -a]]; }
    return bow(rnd(y), xs, xn);
  };
  // (round, but flat for a step on either side of the crack, so that courses which end at different places still meet)
  const bow = (r, xs, xn) => { const n = by(l, 7, 4, 2); return [[xs, r], ...Array.from({ length: n + 1 }, (_, i) => { const a = lerp(PI / 8, PI * 7 / 8, i / n); return [sin(a) * r * 1.0824, cos(a) * r * 1.0824]; }), [xn, -r]]; };
  const inner = (t, xs, xn) => bow(shaft[t], xs, xn);
  for (const f of [1, -1]) {
    const M = { rot: LEAN[f > 0 ? 0 : 1].rot, at: LEAN[f > 0 ? 0 : 1].at }, out = blank(), inn = blank(), brk = blank();
    const q3 = (m, a, b, c, d, k) => { const P = [a, b, c, d].map(p => [p[0] * f, p[1], p[2]]); quad(m, f > 0 ? P : P.reverse(), k); };
    const ys = []; for (const [a, b] of [[0, PH.y1], [PH.y1, PH.y2], [PH.y2, PH.y3]]) { const n = max(1, round((b - a) / H)); for (let j = 0; j < n; j++) ys.push(lerp(a, b, j / n)); } ys.push(PH.y3);
    // where a course of stones ends at the crack: every stone of it broken a little farther in or out
    const K = by(l, 2, 1, 1), end = (j, side, k) => { const y = (ys[j] + ys[j + 1]) / 2, c = phPath(y - (side < 0 ? 1.6 : 0)) * f, g = phGap(y) * (side < 0 && y < 4 ? .84 : 1); return c + g + (y < 2.8 ? dice(j, k, side) * .16 : (dice(j * 7 + f, k, side + 4) - .4) * by(l, .5, .3, 0)); };
    let was = null;
    for (let j = 0; j + 1 < ys.length; j++) {
      const y0 = ys[j], y1 = ys[j + 1], t = tier(y0), S0 = Array.from({ length: K }, (_, k) => end(j, 1, k)), N0 = Array.from({ length: K }, (_, k) => end(j, -1, k)), jut = 0;
      const A = outer(y0, t, S0[0], N0[0]), B = outer(y1 - .002, t, S0[0], N0[0]), push = p => { const q = hypot(...p); return [p[0] * (1 + jut / q), p[1] * (1 + jut / q)]; };
      for (let i = 0; i + 1 < A.length; i++) { const a = push(A[i]), b = push(A[i + 1]), c = push(B[i + 1]), d = push(B[i]), k = .94 + dice(j, i, f + 11) * .11; q3(out, [a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], k); }
      if (l < 2) { const I = inner(t, S0[K - 1], N0[K - 1]); for (let i = 0; i + 1 < I.length; i++) q3(inn, [I[i + 1][0], y0, I[i + 1][1]], [I[i][0], y0, I[i][1]], [I[i][0], y1, I[i][1]], [I[i + 1][0], y1, I[i + 1][1]], .92 + dice(j, i, f + 17) * .14);
        // the crack's own walls, stone by stone
        for (const [E, sd] of [[S0, 1], [N0, -1]]) {
          const zo = abs(push(sd > 0 ? A[0] : A[A.length - 1])[1]), zi = shaft[t], Z = Array.from({ length: K + 1 }, (_, k) => lerp(zo, zi, k / K) * sd), T = sd > 0 ? q3 : (m, a, b, c, d, k) => q3(m, b, a, d, c, k);
          for (let k = 0; k < K; k++) {
            const w = .86 + dice(j, k, f + 23) * .2; T(brk, [E[k], y0, Z[k + 1]], [E[k], y0, Z[k]], [E[k], y1, Z[k]], [E[k], y1, Z[k + 1]], w);
            if (k + 1 < K && abs(E[k + 1] - E[k]) > .02) { const lo = min(E[k], E[k + 1]), hi = max(E[k], E[k + 1]), z = Z[k + 1]; if (E[k + 1] < E[k]) T(brk, [lo, y0, z], [hi, y0, z], [hi, y1, z], [lo, y1, z], w * .9); else T(brk, [hi, y0, z], [lo, y0, z], [lo, y1, z], [hi, y1, z], w * .9); }
            const o = was && was.t === t && was[sd][k]; if (o !== null && o !== undefined && o !== false && abs(o - E[k]) > .02) { const lo = min(o, E[k]), hi = max(o, E[k]); if (o < E[k]) T(brk, [lo, y0, Z[k]], [hi, y0, Z[k]], [hi, y0, Z[k + 1]], [lo, y0, Z[k + 1]], w); else T(brk, [hi, y0, Z[k]], [lo, y0, Z[k]], [lo, y0, Z[k + 1]], [hi, y0, Z[k + 1]], w * .7); }
          }
        } }
      was = { t, 1: S0, '-1': N0 };
    }
    // where the shaft narrows, and the cornices: a gutter, a jutting slab, a low wall round each terrace
    if (l < 2) for (const t of [0, 1]) { const y = [PH.y1, PH.y2][t], a = inner(t, .7, .7), b = inner(t + 1, .7, .7); for (let i = 0; i + 1 < a.length; i++) q3(inn, [a[i][0], y, a[i][1]], [a[i + 1][0], y, a[i + 1][1]], [b[i + 1][0], y, b[i + 1][1]], [b[i][0], y, b[i][1]], .7); }
    const band = (y0, y1, o0, o1, t, m = out) => { const c = phPath(y0) * f + phGap(y0) + .12, A = outer(t === 0 ? min(y0, PH.y1 - .01) : y0, t, c, c), g = (p, o) => { const r = t === 0 ? max(abs(p[0]), abs(p[1])) : hypot(...p), k = (r + o) / r; return [max(c, p[0] * k), p[1] * k]; };
      for (let i = 0; i + 1 < A.length; i++) { const a = g(A[i], o0), b = g(A[i + 1], o0), d = g(A[i], o1), e = g(A[i + 1], o1); q3(m, [a[0], y0, a[1]], [b[0], y0, b[1]], [e[0], y1, e[1]], [d[0], y1, d[1]], .96 + dice(i, round(y0), 3) * .08); }
      if (l < 2) for (const i of [0, A.length - 1]) { const a = g(A[i], o0), d = g(A[i], o1), b = g(A[i], -.4), sd = i ? -1 : 1; if (y1 - y0 > .1) { const Q = [[a[0], y0, b[1]], [a[0], y0, a[1]], [d[0], y1, d[1]], [d[0], y1, b[1]]]; q3(m, ...(sd > 0 ? Q : [Q[1], Q[0], Q[3], Q[2]]), .8); } } };
    const cornice = (y, t, o, h) => { if (l > 1) { band(y - h, y + h * .8, o, o, t); band(y + h * .8, y + h * .8 + .001, o, -.5, t); return; } band(y - h, y - h * .3, .02, o * .75, t); band(y - h * .3, y - h * .3 + .001, o * .75, o, t); band(y - h * .3, y + h * .15, o, o, t); band(y + h * .15, y + h * .15 + .001, o, o * .45, t); band(y + h * .15, y + h * 1.05, o * .45, o * .4, t); band(y + h * 1.05, y + h * 1.05 + .001, o * .4, -.35, t); };
    cornice(PH.y1, 0, .75, 1.1); cornice(PH.y2, 1, .55, .8); cornice(PH.y3, 2, .55, .55); if (l < 2) { band(0, .5, .55, .5, 0); band(.5, .501, .5, .02, 0); band(8.3, 8.75, .16, .16, 0); band(8.75, 8.751, .16, 0, 0); band(8.299, 8.3, 0, .16, 0); }
    // the terrace behind the wall
    for (const [y, t] of [[PH.y1 + .3, 0], [PH.y2 + .2, 1], [PH.y3 + .1, 2]]) { const c = phPath(y) * f + phGap(y), A = outer(t === 0 ? PH.y1 - .01 : y, t, c, c), r = [4.6, 2.8, 1.35][t], B = A.map(p => { const q = hypot(...p); return [max(c, p[0] / q * r), p[1] / q * r]; }); for (let i = 0; i + 1 < A.length; i++) q3(out, [A[i][0], y, A[i][1]], [A[i + 1][0], y, A[i + 1][1]], [B[i + 1][0], y, B[i + 1][1]], [B[i][0], y, B[i][1]], .9); if (t === 2 && l < 2) for (let i = 0; i + 1 < A.length; i++) q3(out, [A[i + 1][0], y - .5, A[i + 1][1]], [A[i][0], y - .5, A[i][1]], [B[i][0], y - .5, B[i][1]], [B[i + 1][0], y - .5, B[i + 1][1]], .6); }
    // a sun as wide as a house on the southern face, cut by the crack: its two halves no longer meet
    if (l < 2) { const Y = 13.4, n = by(l, 12, 6), sun = blank();
      for (const [R, th] of [[3.7, .5], [2.35, .85]]) for (let i = 0; i < n; i++) { const v0 = -R + 2 * R * i / n, v1 = -R + 2 * R * (i + 1) / n, h0 = sqrt(max(0, R * R - v0 * v0)), h1 = sqrt(max(0, R * R - v1 * v1)), c = phPath(Y + (v0 + v1) / 2) * f + phGap(Y + (v0 + v1) / 2) + dice(i, 5, f + 3) * .2, z = (v, o) => half(Y + v) + o, a = max(c, h0), b = max(c, h1);
        q3(sun, [c, Y + v0, z(v0, th)], [a, Y + v0, z(v0, th)], [b, Y + v1, z(v1, th)], [c, Y + v1, z(v1, th)], 1.02); q3(sun, [a, Y + v0, z(v0, th)], [a, Y + v0, z(v0, -.1)], [b, Y + v1, z(v1, -.1)], [b, Y + v1, z(v1, th)], .9); q3(sun, [c, Y + v0, z(v0, -.1)], [c, Y + v0, z(v0, th)], [c, Y + v1, z(v1, th)], [c, Y + v1, z(v1, -.1)], .8); }
      s.add(sun, 'glyph', { ...M, tint }); if (!l) for (let i = 0; i < 13; i++) { const a = (i + .5) / 13 * PI, x = sin(a) * 4.45, y = Y - cos(a) * 4.45; if (x < phPath(y) * f + phGap(y) + .5) continue; s.add(put(warp(box(.34, 1.05, .42), (x, y, z) => [x * (1 - y * .55), y, z]), { rot: [0, 0, 0] }), 'marble', { ...M, tint, at: undefined }); const g = put(put(warp(box(.36, 1.05, .42), (x, y, z) => [x * (1 - y * .55), y, z]), { rot: [0, 0, -(PI - a) * f] }), { at: [x * f, y, half(y) + .1] }); s.add(g, 'marble', { ...M, tint }); } }
    // slits for the stair's light
    if (l < 2) for (const [a, y, t] of [[1, 6, 0], [1, 15.4, 0], [1, 24, 1], [1, 29.5, 1], [1, 36.6, 2]]) { const w = (t === 0 ? half(y) : t === 1 ? oct(y) : rnd(y) * 1.05) - .02; s.add(put(box(.1, 1.9, .55), { at: [w * f, y, 0] }), 'marble', { ...M, tint: [.1, .09, .09] }); if (!l) for (const [dy, h, dz, g] of [[-.35, .3, 0, 1.15], [1.95, .35, 0, 1.15], [-.05, 2, .42, .24], [-.05, 2, -.42, .24]]) s.add(put(box(.5, h, g, .04), { at: [w * f, y + dy, dz] }), 'marble', { ...M, tint }); }
    // half suns on the corners of the first terrace, one of them gone
    if (l < 2) for (const z of [1, -1]) { if (f < 0 && z < 0) continue; const w = PH.w2 + .1, y = PH.y1 + 1.1, d = put(lathe([[0, 0], [1.25, 0], [1.25, .5], [0, .5]], by(l, 8, 5), { from: -PI / 2, sweep: PI, hard: 20 }), { rot: [-PI / 2, 0, 0], at: [0, 0, -.25] }); s.add(put(d, { rot: [0, f * z > 0 ? PI / 4 : -PI / 4, 0], at: [w * f, y, w * z] }), 'marble', { ...M, tint }); for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * PI - PI / 2; s.add(put(put(warp(box(.42, .7, .3), (x, y, z) => [x * (1 - y * .8), y, z]), { at: [sin(a) * 1.3, cos(a) * 1.3, 0], rot: [0, 0, -a] }), { rot: [0, f * z > 0 ? PI / 4 : -PI / 4, 0], at: [w * f, y, w * z] }), 'marble', { ...M, tint }); } }
    s.add(out, 'marble', { ...M, tint }); if (inn.i.length) s.add(inn, 'marble', { ...M, tint: dark }); if (brk.i.length) s.add(brk, 'stone', { ...M, tint: sea({ base: [1.05, 1, .92], seed: 35, size: .8, foot: 1.2, rain: .35 }) });
    // stubs of the stair, going round inside: gone below, where the sea took it, and where the crack is
    if (l < 2) { const n = by(l, 74, 26); for (let i = 0; i < n; i++) { const y = lerp(3.6, 32.2, i / n), t = tier(y), a = i / n * 74 * .235 + .5, r = shaft[t], e = sin(a) * f; if (e < .3 || dice(i, 7) < .1) continue; const len = t ? 1.05 : 1.35; s.add(put(box(by(l, .74, 1.6), .2, len + .3), { at: [sin(a) * (r - len / 2 + .15), y, cos(a) * (r - len / 2 + .15)], rot: [0, a, 0] }), 'marble', { ...M, tint: mul3(IVORY, .8 + dice(i, 3) * .15) }); } }
  }
  // (no hoop round its waist: a bar over a rib is a cross against the sky)
  // the cage: ribs of bronze that swell and close again over the ember, held on the eastern half and leaning with it
  const E = LEAN[0], G = PH.y3 + .1, n = by(l, 11, 9, 5), rib = [[1.95, 0], [2.5, 1.4], [2.55, 2.6], [2.1, 3.9], [1.2, 4.85], [.35, 5.3]];
  const B = { rot: [.05, 0, -.045], at: [E.at[0] + .5, G - .1, 0] };
  for (let i = 0; i < n; i++) { const a = (i + .3) / n * TAU, bent = i === 3 && l < 2, pts = rib.slice(0, bent ? 3 : 6).filter((_, k) => l < 1 || k % 2 === 0 || k === 5).map(([r, y], k) => [sin(a + (bent ? k * .16 : 0)) * (r + (bent ? k * .3 : 0)), y, cos(a) * (r + (bent ? k * .3 : 0))]); s.add(rod(pts, by(l, .1, .13, .2), by(l, 5, 3, 3), bent), 'verdigris', { ...B, tint: bronze(7) }); }
  for (const [r, y, q] of by(l, [[2, .1, .16], [1.28, 4.75, .12]], [[2, .1, .2]], [[2, .1, .22]])) s.add(rod(ring(r, y, by(l, 22, 11, 5)), q, by(l, 5, 3, 3)), 'verdigris', { ...B, tint: bronze(8) });
  s.add(lathe(by(l, [[1.5, 4.6], [1.62, 4.7], [1.3, 5.25], [.6, 5.6], [.2, 5.75], [.16, 6.1], [.3, 6.25], [.1, 6.5], [0, 6.5]], [[1.55, 4.65], [1.2, 5.3], [.2, 5.75], [0, 6.5]], [[1.6, 4.65], [0, 6.4]]), by(l, 16, 9, 5), { hard: 30 }), 'gold', { ...B, tint: [1.05, 1, .95] });
  if (l < 2) s.add(lathe([[0, 4.62], [1.5, 4.6]], by(l, 14, 8)), 'verdigris', { ...B, tint: [.4, .4, .38] });
  // salt against its southern side, higher than a man, and what fell out of the crack
  for (const [x, w, h, d] of [[6.6, 8.5, 2.7, 6], [-7.2, 9, 3.1, 6.5]]) s.add(drift(w, h, d, 40 + x, by(l, 14, 8, 4), by(l, 6, 3, 2)), 'salt', { at: [x, 0, PH.w1 - .2], tint: saltTint(3) });
  return s.shade({ reach: 4.5, dark: .3, rays: by(l, 40, 32, 24) });
});
// What still burns up there: a lump of ember in a turning bronze shutter. (lamp and beacon at [0, 0, 0])
parts.pharos_ember = levels(l => {
  const s = new Shape(); s.add(warp(lathe([[0, -.8], [.55, -.5], [.75, 0], [.5, .5], [0, .75]], by(l, 10, 7, 5)), (x, y, z) => { const k = 1 + noise(x * 3, y * 3, z * 3, 4) * .3; return [x * k, y * k, z * k]; }, 20), 'rock', { tint: [1.1, .55, .4], glow: (x, y, z) => .55 + .45 * smooth(-.3, .3, noise(x * 3, y * 3, z * 3, 7)) });
  if (l < 2) { s.add(lathe([[1.05, -.95], [1.12, 0], [1.05, .95]], by(l, 12, 7), { from: .5, sweep: 4.1 }), 'verdigris', { tint: bronze(9) }); s.add(flip(lathe([[1.02, -.95], [1.08, 0], [1.02, .95]], by(l, 12, 7), { from: .5, sweep: 4.1 })), 'gold', { tint: [1.2, .9, .7], glow: .18 }); s.add(rod([[0, -2.4, 0], [0, -.8, 0]], .09, 5), 'verdigris', { tint: bronze(9) }); }
  return s;
});

/* ================================================================ 2. the Tomb of the First King */
// Eight giant's steps of white stone, 34 m, and in their southern side one black slot. Straight behind it lie a corridor and
// a corbelled room, and through the whole northern half of the mountain runs a shaft cut along the sun's own ray: its light
// falls on the throne at the shaft's other end, and on nothing else.
const FK = { x: 41, z: 36, up: [5.4, 5, 4.6, 4.4, 4.1, 3.8, 3.4, 3.3], ix: 4.45, iz: 3.8, slot: 1.15, door: 37.4 };
const FKY = FK.up.reduce((a, h) => [...a, a[a.length - 1] + h], [0]);
const SHAFT = { y: 13.85, z: 28.4, half: 1.15 }, ray = z => SHAFT.y + (z + SHAFT.z) * -tan(UP);      // (height of the shaft's middle line at a depth z)
// The mountain has slumped at its north-western corner, and settled unevenly everywhere.
const settle = (x, y, z) => { const k = smooth(-16, -46, (x * .8 + z * .75) * .92) * smooth(0, 10, y); return [x + k * 3.4 + noise(x * .07, y * .05, z * .07, 51) * .5 * min(1, y / 4), y * (1 - k * .16) + noise(x * .05, 0, z * .05, 52) * .45 * min(1, y / 4), z + k * 3 + noise(x * .07, y * .05, z * .07, 53) * .4 * min(1, y / 4) * (abs(x) < 6 ? 0 : 1)]; };
parts.firstking_mountain = levels(l => {
  const s = new Shape(), m = blank(), r = rng(61), tint = sea({ seed: 62, size: 2.6, foot: 1.6, rain: .75, patch: .2, crust: .8 });
  FK.up.forEach((h, t) => {
    const X = FK.x - t * FK.ix, Z = FK.z - t * FK.iz, y0 = FKY[t], y1 = FKY[t + 1], rows = by(l, 2, 1, 1), lean = .55, last = t === 7;
    for (let q = 0; q < 4; q++) {
      const a = q * PI / 2, L = q % 2 ? Z : X, W = q % 2 ? X : Z, n = max(2, round(L * 2 / by(l, 5.2, 14, 60))), us = steps(-L, L, n, .45, t * 9 + q).map(u => l < 1 ? u : u);
      const north = q === 2 && t === 2 && l < 2, south = q === 0 && t < 4 && l < 2; let U = us;
      if (north) U = [...us.filter(u => abs(u) > 2.4), -SHAFT.half, SHAFT.half].sort((p, v) => p - v); if (south) U = [...us.filter(u => abs(u) > 6), -4.9, 4.9].sort((p, v) => p - v);
      const V = north ? [y0, 12.65, y1] : steps(y0, y1, rows, .25, t + q);
      const c = cos(a), e = sin(a), at = (u, v, d) => { const w = 1 - (v - y0) / h * lean / W, k = 1 - (v - y0) / h * lean / L, U2 = u * k, W2 = W * w - d; return [U2 * c + W2 * e, v, W2 * c - U2 * e]; };
      ashlar(m, { us: U, vs: V, at, thick: 1.6, cap: last ? 3 : (q % 2 ? FK.ix : FK.iz) + 1.6, shade: (i, j) => .93 + dice(i + q * 50, j, t) * .13,
        depth: (i, j) => { const mid = (U[i] + U[i + 1]) / 2; if ((north && j === 1 || south) && abs(mid) < 1.2) return null; if (l || !i || i === U.length - 2) return 0; const top = j === V.length - 2, v = dice(i, j + t * 4, q + 70); return top && v < .13 ? 1.3 : v < .3 ? .32 : v > .93 ? -.22 : 0; } });
    }
    if (last) quad(m, [[-6, y1 - .02, 6], [6, y1 - .02, 6], [6, y1 - .02, -6], [-6, y1 - .02, -6]]);
  });
  s.add(warp(large(m, .32), settle, 24), 'glyph', { tint });          // (its steps are carved from end to end, in suns as tall as a man)
  // the gate tower: one battered slab that stands out of the steps, and the slot in it, four men high above the door
  { const g = blank(), T = 19.4, wide = y => 5.7 - y * .05, front = y => FK.door - y * .075, rows = by(l, 9, 3, 1), vs = [...new Set([...steps(0, 13.2, rows, 0), 13.2, ...by(l, [15.2, 17.3], [], []), T])].sort((a, b) => a - b);
    const us = by(l, [-1, -.62, -FK.slot / 5.7, FK.slot / 5.7, .62, 1], [-1, -FK.slot / 5.7, FK.slot / 5.7, 1], [-1, -.22, .22, 1]);
    ashlar(g, { us, vs, thick: 4.2, cap: 12, at: (u, v, d) => [abs(u) < .3 ? u * 5.7 : u * wide(v), v, front(v) - d], shade: (i, j) => .95 + dice(i, j, 81) * .1, depth: (i, j) => abs((us[i] + us[i + 1]) / 2) < .1 && vs[j + 1] < 13.3 ? null : l ? 0 : dice(i, j, 82) < .14 ? .1 : 0 });
    for (const f of [-1, 1]) for (let j = 0; j + 1 < vs.length; j++) { const P = [[wide(vs[j]) * f, vs[j], front(vs[j])], [wide(vs[j]) * f, vs[j], 20], [wide(vs[j + 1]) * f, vs[j + 1], 20], [wide(vs[j + 1]) * f, vs[j + 1], front(vs[j + 1])]]; quad(g, f > 0 ? P : P.reverse(), .95 + dice(j, f + 3) * .08); }
    s.add(g, 'marble', { tint: sea({ seed: 63, size: 1.7, foot: 1.4, rain: .6, patch: .14 }) });
    // over the door's roof the slot is only a shadow
    s.add(box(FK.slot * 2, 13.2 - 4.3, .3), 'marble', { at: [0, 4.3, FK.door - 4.9], tint: [.07, .06, .06] });
    if (l < 2) { for (const [y, h, o] of [[T, .9, .5], [13.5, .5, .3]]) s.add(box((wide(y) + o) * 2, h, 1.3, .1), 'marble', { at: [0, y - .1, front(y) - .3], tint: sea({ seed: 64, foot: 0 }) });
      // rays run out from the slot's head like a crown; the disc they belong to has slipped and hangs by its edge
      for (let i = 0; i < 9; i++) { const a = (i - 4) * .36; s.add(put(warp(box(.34, 1.9, .3), (x, y, z) => [x * (1 - y * .42), y, z]), { rot: [0, 0, -a], at: [sin(a) * 1.75, 15.1 + cos(a) * 1.75, front(16) + .05] }), 'marble', { tint: sea({ seed: 65, foot: 0 }) }); }
      s.add(put(lathe([[0, -.16], [1.35, -.16], [1.5, 0], [1.35, .16], [.5, .22], [0, .34]], by(l, 22, 10), { hard: 30 }), { rot: [PI / 2 - .16, 0, .2], at: [.22, 14.9, front(15) + .28] }), 'gold', { tint: [1.05, 1, .95] }); }
    else s.add(cylinder(1.5, .4, 7), 'gold', { rot: [PI / 2, 0, 0], at: [0, 15, front(15)] }); }
  // the lip of the shaft, a brow of stone in the north
  if (l < 2) for (const [w, h, x, y] of [[4.6, 1, 0, 15.1], [.95, 3.3, -1.7, 12.1], [.95, 3.3, 1.7, 12.1], [4.4, .7, 0, 11.9]]) s.add(box(w, h, 2.4, l ? 0 : .1), 'marble', { at: [x, y, -28.1], tint: sea({ seed: 66, foot: 0 }) });
  // what came down with the corner, and loose stones on the steps; salt blown against the south
  if (l < 2) { const N = by(l, 74, 16); for (let i = 0; i < N; i++) { const slide = i < N * .7, k = sqrt(r()), a = r.range(-.9, .9) + atan2(-.8, -.75), q = lerp(56, 30, k * r()), x0 = slide ? sin(a) * q * .98 : (r() * 2 - 1) * 36, z0 = slide ? cos(a) * q * .9 : (r() * 2 - 1) * 32; if (!slide && abs(x0) < 8) continue; const t = min(7, max(-1, min(floor((FK.x - abs(x0)) / FK.ix), floor((FK.z - abs(z0)) / FK.iz)))), base = t < 0 ? 0 : FKY[t + 1]; const p = settle(x0, base, z0), q2 = by(l, 1, 1.7) * r.range(.9, 2.1);
      s.add(box(q2 * 1.5, q2 * .8, q2, l ? 0 : q2 * .06), 'stone', { at: [p[0], p[1] - .2, p[2]], rot: [r.range(-.5, .5), r() * 6, r.range(-.5, .5)], tint }); }
    s.add(put(drift(40, 5.4, 15, 71, by(l, 16, 8), by(l, 6, 3)), { rot: [0, atan2(-.8, -.75), 0], at: [-33, 0, -30] }), 'stone', { tint }); }
  for (const [x, w, h, d] of [[-24, 30, 3.4, 9], [23, 26, 2.8, 8]]) s.add(drift(w, h, d, 70 + x, by(l, 14, 8, 4), by(l, 5, 3, 2)), 'salt', { at: [x, 0, FK.z - .3], tint: saltTint(5) });
  if (l < 2) for (const [x, t, w] of [[-20, 0, 12], [14, 0, 9], [-9, 1, 6], [18, 1, 8], [-13, 2, 9], [11, 3, 7]]) s.add(drift(w, 2.2, 3.3, x + t, by(l, 8, 5), by(l, 4, 2)), 'salt', { at: [x, FKY[t + 1], FK.z - (t + 1) * FK.iz - .2], tint: saltTint(6) });
  return s.shade({ reach: 7, dark: .34, rays: by(l, 40, 32, 24) });
});
// All that is inside: the corridor (z 37 to 9), the room under its stepped vault (13 m by 18), the shaft of the ray.
// Lamps: [-1, 1.75, 27] and [1, 1.75, 16] in the corridor's two niches.
parts.firstking_hall = levels(l => {
  const s = new Shape(), m = blank(), glyph = blank(), W = FK.slot, RX = 6.4, Z0 = 9, Z1 = -9.2, H = 4.3, dark = sea({ base: [.86, .82, .76], tide: 0, foot: .5, rain: .35, seed: 72, size: 1, crust: .2 });
  if (l > 1) { quad(m, [[-W, 0, 36], [-W, H, 36], [-W, H, Z0], [-W, 0, Z0]].reverse(), .4); quad(m, [[W, 0, Z0], [W, H, Z0], [W, H, 36], [W, 0, 36]].reverse(), .4); s.add(m, 'marble', { tint: dark }); return s; }
  // corridor: two walls with a niche each, a roof of great beams, every fourth one lower than the rest
  for (const f of [-1, 1]) { const us = [...steps(Z0, 36.6, by(l, 13, 4), .2, f + 3)], niche = f < 0 ? 27 : 16; const U = [...us.filter(u => abs(u - niche) > .9), niche - .38, niche + .38].sort((a, b) => a - b), vs = [0, .9, 1.25, 2.15, 3.1, H];
    ashlar(glyph, { us: f < 0 ? U.map(u => -u).reverse() : U, vs, thick: .5, at: (u, v, d) => f > 0 ? [W + d, v, u] : [-W - d, v, -u], shade: (i, j) => .9 + dice(i, j, f + 90) * .16, depth: (i, j) => { const A = f < 0 ? U.map(u => -u).reverse() : U, mid = abs((A[i] + A[i + 1]) / 2); return j === 2 && abs(mid - niche) < .1 ? .5 : dice(i, j, f + 93) < .16 ? .07 : 0; } }); }
  for (let i = 0, n = by(l, 14, 5); i < n; i++) { const z = lerp(Z0 + 1, 35.8, i / (n - 1)), d = 27.6 / n; s.add(box(W * 2 + .5, .6, d * .985), 'marble', { at: [0, H - (i % 4 === 1 ? .3 : 0) + dice(i, 1) * .06, z], tint: mul3([.62, .58, .54], .9 + dice(i, 2) * .2) }); }
  // the room: three straight courses, then eight that close over it
  const y = [0, 1.6, 3.2, 4.9, 6.2, 7.4, 8.6, 9.7, 10.8, 11.8, 12.7, 13.5], w = j => j < 3 ? RX : RX - (j - 2) * .74, nz = by(l, 7, 3);
  for (let j = 0; j + 1 < y.length; j++) for (const f of [-1, 1]) {
    const x = w(j) * f, us = steps(Z1, Z0, nz, .3, j * 2 + f); for (let i = 0; i < nz; i++) { const P = [[x, y[j], us[i]], [x, y[j], us[i + 1]], [x, y[j + 1], us[i + 1]], [x, y[j + 1], us[i]]]; quad(m, f > 0 ? P : P.reverse(), (.9 + dice(i, j, f + 97) * .16) * 1); }
    if (j > 1) { const o = w(j + 1) * f, q = x + f * 1.2, P = [[q, y[j + 1], Z1], [o, y[j + 1], Z1], [o, y[j + 1], Z0], [q, y[j + 1], Z0]]; quad(m, f > 0 ? P.reverse() : P, .8); }
  }
  // (the north wall and the ledges run on behind the side walls, or the sun would draw a line down every corner)
  // its end walls: the door in the south one, the shaft's mouth in the north one
  const hy = ray(Z1), S0 = hy - SHAFT.half, S1 = hy + SHAFT.half, Y = [...new Set([...y, S0, S1, H])].sort((a, b) => a - b);
  for (let j = 0; j + 1 < Y.length; j++) { const v = (Y[j] + Y[j + 1]) / 2, k = y.findIndex(q => q > v) - 1;
    for (const [z, f, hole] of [[Z1, 1, v > S0 && v < S1 ? SHAFT.half : 0], [Z0, -1, v < H ? W : 0]]) { const X = w(k) + (f > 0 ? 1.2 : 0); for (const [a, b] of hole ? [[-X, -hole], [hole, X]] : [[-X, X]]) for (let i = 0, n = b - a > 7 ? 3 : 2; i < n; i++) { const p = lerp(a, b, i / n), q = lerp(a, b, (i + 1) / n), P = [[p, Y[j], z], [q, Y[j], z], [q, Y[j + 1], z], [p, Y[j + 1], z]]; quad(m, f > 0 ? P : P.reverse(), .92 + dice(i, j, f + 99) * .14); } } }
  quad(m, [[-w(11) - 1, 13.5, Z1], [w(11) + 1, 13.5, Z1], [w(11) + 1, 13.5, Z0], [-w(11) - 1, 13.5, Z0]], .7);
  // the shaft: four sides that look inward, brighter toward the day
  { const n = by(l, 6, 3), h = SHAFT.half, zs = steps(Z1, -28.6, n); for (let i = 0; i < n; i++) { const [a, b] = [zs[i], zs[i + 1]], A = ray(a), B = ray(b), k = lerp(.8, 1.15, i / n);
    for (const f of [-1, 1]) { const P = [[h * f, A - h, a], [h * f, B - h, b], [h * f, B + h, b], [h * f, A + h, a]]; quad(m, f > 0 ? P.reverse() : P, k); }
    quad(m, [[-h, A - h, a], [h, A - h, a], [h, B - h, b], [-h, B - h, b]], k * 1.05); quad(m, [[-h, B + h, b], [h, B + h, b], [h, A + h, a], [-h, A + h, a]], k * .85); } }
  s.add(m, 'marble', { tint: dark }); s.add(glyph, 'glyph', { tint: dark });
  for (const [f, z] of [[-1, 27], [1, 16]]) s.add(put(lathe([[.05, 0], [.16, .06], [.19, .13], [.16, .13], [0, .09]], by(l, 9, 5)), { at: [(W + .2) * f, 1.25, z] }), 'verdigris', { tint: bronze(12) }), s.add(put(lathe([[.05, .08], [.045, .16], [0, .3]], 5), { at: [(W + .2) * f, 1.25, z] }), 'bone', { tint: [1.6, 1, .5], glow: 1 });
  // dust of salt in the corners, and before the shaft's mouth
  for (const [x, z, a, W2, h] of [[-RX, 3, PI / 2, 9, .8], [RX, -4, -PI / 2, 8, .9], [0, Z1, 0, 9, 1.1]]) s.add(put(drift(W2, h, 2.2, 80 + x, by(l, 8, 5), by(l, 4, 2)), { rot: [0, a, 0], at: [x, 0, z] }), 'salt', { tint: saltTint(7) });
  return s.shade({ reach: 3, dark: .3, ground: true, rays: by(l, 40, 24) });
});
// The seat of a man three times a man's size. Its front is +z; its gold is worn off where hands could reach.
parts.firstking_throne = levels(l => {
  const s = new Shape(), t = sea({ tide: 0, foot: .4, seed: 74, size: .8, patch: .14, crust: .35 }), b = by(l, .06, .04, 0), add = (w, h, d, x, y, z, layer = 'marble', o = {}) => s.add(l ? box(w, h, d, b) : split(box(w, h, d, b), 1.1), layer, { at: [x, y, z], tint: t, ...o });
  if (l > 1) { add(2.9, .3, 3.2, 0, 0, 0); add(2.3, 1.2, 2, 0, .2, .1); add(2.4, 4, .5, 0, 1.2, -.9); s.add(cylinder(1.1, .35, 7), 'gold', { rot: [PI / 2, 0, 0], at: [0, 5.1, -1.05], tint: [1, .95, .9] }); return s.shade(); }
  add(3.3, .14, 3.7, 0, 0, .1); add(2.9, .16, 3.2, 0, .14, 0); add(2.1, 1.05, 1.9, 0, .3, .05); add(1.5, .34, .8, 0, .3, 1.32);
  const seat = l ? box(2.2, .2, 1.7, .04) : warp(split(box(2.2, .22, 1.7, .05), .4), (x, y, z) => [x, y - (y > .15 ? .1 * smooth(1, .1, hypot(x / 1.05, (z + .1) / .8)) : 0), z], 50); s.add(seat, 'marble', { at: [0, 1.32, .1], tint: t });
  // the back: a tall slab that widens upward, a sunk panel of signs, a sun of gold over it with one side beaten in
  const back = [[-.98, 0], [.98, 0], [1.18, 3.05], [.82, 3.5], [-.82, 3.5], [-1.18, 3.05]]; s.add(extrude(back, .5, { bevel: b }), 'marble', { at: [0, 1.35, -1], rot: [-.05, 0, 0], tint: t });
  for (const f of [1, -1]) s.add(put(extrude([[-.72, 0], [.72, 0], [.86, 2.5], [-.86, 2.5]], .06), { at: [0, .45, f * .26] }), 'glyph', { at: [0, 1.35, -1], rot: [-.05, 0, 0], tint: mul3(IVORY, .85) });
  const disc = lathe([[0, -.1], [.95, -.12], [1.08, 0], [.95, .12], [.62, .1], [.58, .17], [0, .24]], by(l, 26, 12), { hard: 30 }); s.add(l ? disc : warp(disc, (x, y, z) => { const k = smooth(.35, 1, x * .8 + z * .5); return [x * (1 - k * .12), y - k * .3, z]; }, 30), 'gold', { rot: [PI / 2, 0, 0], at: [0, 5.35, -1.16], tint: [1.05, 1, .95] });
  for (let i = 0; i < by(l, 13, 7); i++) { const a = lerp(-2.2, 2.2, i / by(l, 12, 6)); s.add(put(warp(box(.17, .62, .12), (x, y, z) => [x * (1 - y), y, z]), { rot: [0, 0, -a], at: [sin(a) * 1.08, 5.35 + cos(a) * 1.08, -1.16] }), 'gold', { tint: [1, .95, .88] }); }
  // arms: two waves that rise, curl at the front and never break
  for (const f of [-1, 1]) { const pts = l ? [[-1, 0], [.95, 0], [1.05, .85], [.8, 1.2], [.35, .95], [-1, 1]] : [[-1, 0], [.92, 0], [1.06, .42], [1.12, .85], [1, 1.16], [.74, 1.27], [.52, 1.15], [.47, .95], [.6, .86], [.7, .95], [.78, .9], [.66, .68], [.3, .72], [-.2, .9], [-1, 1.02]];
    s.add(put(extrude(pts, .34, { bevel: l ? 0 : .04 }), { rot: [0, -PI / 2, 0], at: [f * 1.2, 1.3, -.02] }), 'marble', { tint: t }); s.add(box(.36, 1.02, 1.95, b), 'marble', { at: [f * 1.2, .3, .03], tint: t }); }
  return s.shade({ reach: 1.4, dark: .3 });
});

/* ================================================================ 3. the Temple of the Wheel */
// A round temple for one stone wheel, 30 m across. The wheel has come off its axle in the temple's middle, broken through the
// southern columns and come to rest on them, leaning north: whoever stands under it sees the sun through a thousand slits.
const WH = { R: 15, tilt: 27 * PI / 180, foot: 23.4, sunk: .9 };
// a point of the wheel's own plane (x to the right, y up from its hub, z off its face) -> the world
const lay = (x, y, z) => { const c = cos(WH.tilt), n = sin(WH.tilt), Y = y + WH.R; return [x, Y * c + z * n - WH.sunk, WH.foot - Y * n + z * c]; };
const laid = m => { const o = { ...m, p: m.p.slice(), n: m.n.slice() }, a = lay(0, 0, 0); for (let k = 0; k < o.p.length; k += 3) { const q = lay(m.p[k], m.p[k + 1], m.p[k + 2]), w = lay(m.n[k], m.n[k + 1], m.n[k + 2]); for (let j = 0; j < 3; j++) { o.p[k + j] = q[j]; o.n[k + j] = w[j] - a[j]; } } return o; };
parts.wheeltemple_wheel = levels(l => {
  const s = new Shape(), tint0 = sea({ seed: 92, size: 1.3, foot: 1.2, rain: .5, patch: .22 }), T = by(l, .85, .85, .85);
  const seg = by(l, 48, 24, 12), hoop = (prof, layer, skip = () => false, k = 1) => { const m = blank(); for (let i = 0; i < seg; i++) { if (skip(i / seg)) continue; const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, w = k * (.93 + dice(i >> 1, prof.length, 7) * .13); for (let j = 0; j < prof.length; j++) { const [r0, z0] = prof[j], [r1, z1] = prof[(j + 1) % prof.length], g = (r, z, a) => [sin(a) * r, cos(a) * r, z]; quad(m, [g(r0, z0, a0), g(r0, z0, a1), g(r1, z1, a1), g(r1, z1, a0)], w); }
      for (const [q, f] of [[(i + 1) % seg, 1], [(i + seg - 1) % seg, -1]]) if (skip(q / seg)) { const a = f > 0 ? a1 : a0, P = prof.map(([r, z]) => [sin(a) * r, cos(a) * r, z]); quad(m, f > 0 ? P : P.reverse(), .85); } } s.add(laid(m), layer, { tint: tint0 }); };
  // where the rim broke as it came down: two stones gone out of its upper left, the spokes behind them with it
  const gone = a => l < 2 && a > .845 && a < .905;
  // the rim: a tyre with a raised lip on both edges, a carved band between; a second ring; the nave
  hoop(by(l, [[15, .85], [15, -.85], [14.55, -1], [14.3, -.86], [13.45, -.86], [13.2, -.7], [13.2, .7], [13.45, .86], [14.3, .86], [14.55, 1]], [[15, .85], [15, -.85], [13.2, -.85], [13.2, .85]], [[15, .85], [15, -.85], [13, -.85], [13, .85]]).map(p => p), 'marble', gone);
  hoop(by(l, [[9.35, .62], [9.35, -.62], [9.1, -.74], [8.75, -.74], [8.5, -.62], [8.5, .62], [8.75, .74], [9.1, .74]], [[9.35, .7], [9.35, -.7], [8.5, -.7], [8.5, .7]], [[9.5, .7], [9.5, -.7], [8.4, -.7], [8.4, .7]]), 'marble');
  hoop(by(l, [[3.9, .8], [3.9, -.8], [3.3, -1.15], [2.3, -1.3], [1.55, -1.1], [1.55, 1.1], [2.3, 1.3], [3.3, 1.15]], [[3.9, .8], [3.9, -.8], [2.3, -1.3], [1.55, -1.1], [1.55, 1.1], [2.3, 1.3]], [[3.9, 1], [3.9, -1], [1.5, -1], [1.5, 1]]), 'marble');
  // beads round the rim, one for each day it was to turn
  if (l < 2) { const n = by(l, 72, 24); for (let i = 0; i < n; i++) { const a = (i + .5) / n; if (gone(a)) continue; for (const f of l ? [1] : [1, -1]) { const m = l ? box(1.2, .55, .2) : lathe([[.27, 0], [.2, .13], [0, .2]], 5, { hard: 50 }), q = a * TAU; s.add(laid(l ? put(put(m, { at: [0, -.27, 0] }), { rot: [0, 0, -q], at: [sin(q) * 13.88, cos(q) * 13.88, .92] }) : put(m, { rot: [f * PI / 2, 0, 0], at: [sin(q) * 13.88, cos(q) * 13.88, .86 * f] })), 'marble', { tint: tint0 }); } } }
  // the spokes: blades set edge on, twice as many in the outer ring; some are out, a few hang broken
  const blades = (n, r0, r1, w, d, seed) => { const m = blank(); for (let i = 0; i < n; i++) { const t = (i + .5) / n, v = dice(i, n, seed); if (r1 > 10 && gone(t + .004) || l < 2 && noise(cos(t * TAU) * 2.2, sin(t * TAU) * 2.2, r0, 14) > .52) continue; const out = v < .05 && l < 2 ? lerp(r0, r1, .55) : r1, a = t * TAU, c = cos(a), e = sin(a), P = (u, r, z) => [e * r + c * u, c * r - e * u, z], W0 = w * lerp(.85, 1.1, dice(i, 3)), k = .9 + dice(i, 5) * .16;
      const A = [[-W0, d], [W0, d], [W0, -d], [-W0, -d]], q = l ? 0 : 1; for (let j = 0; j < 4; j++) { const [u0, z0] = A[j], [u1, z1] = A[(j + 1) % 4]; quad(m, [P(u0, r0, z0), P(u1, r0, z1), P(u1 * .8, out, z1 * .85), P(u0 * .8, out, z0 * .85)], k * (j % 2 ? .82 : 1)); } if (out < r1) quad(m, A.map(([u, z]) => P(u * .8, out, z * .85)), .8); } return m; };
  s.add(laid(blades(by(l, 168, 84, 28), 9.2, 13.4, by(l, .1, .2, .6), .5, 1)), 'marble', { tint: tint0 }); s.add(laid(blades(by(l, 84, 42, 14), 3.7, 8.7, by(l, .1, .2, .6), .5, 2)), 'marble', { tint: tint0 });
  // salt has come up round its foot
  for (const [z, a, w, h] of [[WH.foot + .5, 0, 13, 1.7], [WH.foot - .6, PI, 11, 1.2]]) s.add(put(drift(w, h, 4.4, z, by(l, 12, 7, 4), by(l, 5, 3, 2)), { rot: [0, a, 0], at: [0, 0, z] }), 'salt', { tint: saltTint(4) });
  return s.shade({ reach: 2.4, dark: .36, rays: by(l, 32, 32, 24) });
});
// The temple itself: fourteen columns on a ring of 15 m, their beam still whole in the north. The two under the wheel are
// crushed to stumps, those beside them hold it. In the middle the pier with the axle's broken stub, before it an altar.
const COLS = 14, colAngle = i => (i + .5) / COLS * TAU;             // 0 looks south: columns 0 and 13 stood where the wheel is now
const COLH = [3.1, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 6.4, 11, 1.6];
parts.wheeltemple_ring = levels(l => {
  const s = new Shape(), tint = sea({ seed: 95, size: 1.2, foot: 1, rain: .55, patch: .2 }), r = rng(7);
  if (l < 2) s.add(lathe(l ? [[18.4, 0], [18.3, .1], [0, .12]] : [[18.6, 0], [18.6, .05], [17.9, .055], [17.9, .1], [17.2, .105], [17.2, .15], [2, .15]], by(l, 42, 21), { hard: 20 }), 'marble', { tint: (x, y, z, nx, ny, nz) => mul3(tint(x, y, z, nx, ny, nz), .9 + dice(floor(x / 1.6), floor(z / 1.6), 3) * .1) });
  // fluted, swelling a little, a cushion and a slab on top; drums that no longer sit quite on each other
  const column = (h, i) => { const n = by(l, 13, 8, 4), whole = h > 10, R = y => lerp(.86, .68, Math.pow(y / 11, 1.4)), pr = [[1.18, .1], [1.18, .4], [1.02, .55], [R(.6) + .02, .62]]; if (l < 2) for (let y = .62, k = 0; y < h - 1.3; k++) { const y1 = min(h - (whole ? 1.25 : .1), y + by(l, 1.55, 5)); if (!l) pr.push([R(y), y + .03], [R(y1), y1 - .03], [R(y1) - .035, y1]); else pr.push([R(y1), y1]); y = y1; if (y1 > h - 1.35) break; }
    if (whole) pr.push(...by(l, [[.66, h - 1.25], [.95, h - .75], [1.18, h - .62], [1.2, h - .5]], [[.68, h - 1.25], [1.18, h - .55]], [[.7, h - 1], [1.15, h - .5]])); const m = l > 1 ? lathe([[.95, 0], [.72, h], ...(whole ? [] : [[0, h]])], 4) : lathe([...pr, ...(whole ? [] : [[0, h - .05]])], n, { hard: 24 });
    const q = l ? m : warp(m, (x, y, z) => { const a = atan2(x, z), k = floor((y - .6) / 1.55), f = y > .7 && y < 9.7 ? 1 - .05 * abs(sin(a * 7)) : 1, b = !whole && y > h - 1.7 ? (noise(x * 1.6, i, z * 1.6, 5) * 1.3) : 0; return [x * f + (dice(k, i, 1) - .5) * .09 * (y > .7 ? 1 : 0), y + b, z * f + (dice(k, i, 2) - .5) * .09 * (y > .7 ? 1 : 0)]; }, 26);
    return whole && l < 2 ? merge(q, put(box(2.5, .52, 2.5, l ? 0 : .06), { at: [0, h - .5, 0] })) : q; };
  for (let i = 0; i < COLS; i++) { const a = colAngle(i), lean = i === 1 || i === 12 ? .035 : 0; s.add(put(column(COLH[i], i), { rot: [lean, a, 0], at: [sin(a) * 15, .1, cos(a) * 15] }), 'marble', { tint }); }
  // the beam over them, broken from the west-south-west round to the south-east; its frieze is cut with signs
  { const from = 1.5, to = 11.35, n = by(l, 30, 14, 7), beam = blank(), fr = blank(), g = (q, a, y) => [sin(a) * q, y, cos(a) * q]; const A = i => (from + (to - from) * i / n + .5) / COLS * TAU;
    for (const [m, y0, y1, o, q] of by(l, [[beam, 11.12, 12, 1.02, 1.02], [fr, 12, 12.95, .92, .92], [beam, 12.95, 13.2, 1.15, 1.02], [beam, 13.2, 13.65, 1.5, 1.05]], [[beam, 11.12, 12.95, 1, 1], [beam, 12.95, 13.65, 1.4, 1.05]], [[beam, 11, 13.6, 1.2, 1]])) for (let i = 0; i < n; i++) {
      const j = k => (i === 0 && k < 0 || i === n - 1 && k > 0) ? (dice(round(y0 * 3), i, 8) - .3) * .12 * -k : 0, a = A(i) + j(-1), b = A(i + 1) + j(1), w = .92 + dice(i, round(y0 * 5), 9) * .14, R1 = 15 + o, R0 = 15 - q;
      quad(m, [g(R1, a, y0), g(R1, b, y0), g(R1, b, y1), g(R1, a, y1)], w); quad(m, [g(R0, b, y0), g(R0, a, y0), g(R0, a, y1), g(R0, b, y1)], w); quad(m, [g(R1, a, y1), g(R1, b, y1), g(R0, b, y1), g(R0, a, y1)], w); quad(m, [g(R0, a, y0), g(R0, b, y0), g(R1, b, y0), g(R1, a, y0)], w * .8);
      if (i === 0) quad(m, [g(R0, a, y0), g(R1, a, y0), g(R1, a, y1), g(R0, a, y1)], .85); if (i === n - 1) quad(m, [g(R1, b, y0), g(R0, b, y0), g(R0, b, y1), g(R1, b, y1)], .85); }
    s.add(beam, 'marble', { tint }); if (fr.i.length) s.add(fr, 'glyph', { tint });
    // antefixes: small suns along the gutter
    if (!l) for (let i = 1; i < 28; i++) { if (dice(i, 6) < .2) continue; const a = A(i + .5); s.add(put(put(lathe([[.05, 0], [.34, 0], [.34, .14], [0, .16]], 6, { from: -PI / 2, sweep: PI, hard: 20 }), { rot: [-PI / 2, 0, 0] }), { rot: [0, a, 0], at: [sin(a) * 16.2, 13.64, cos(a) * 16.2] }), 'gold', { tint: [1, .95, .9] }); } }
  // the pier: eight sides, 12 m, on its southern face the axle snapped off a man's length out
  s.add(lathe(by(l, [[2.5, .1], [2.5, .7], [2.05, 1], [1.8, 10.6], [2.25, 11.2], [2.25, 12], [1.2, 12.5], [0, 12.6]], [[2.5, .1], [2, 1], [1.8, 10.8], [2.25, 11.4], [2.2, 12], [0, 12.5]], [[2.2, 0], [1.9, 12.2], [0, 12.5]]), 8, { hard: 20, from: PI / 8, tile: 1 }), 'marble', { tint });
  s.add(put(lathe(by(l, [[1.65, 0], [1.65, .5], [1.3, .6], [1.25, 2.9], [1.05, 3.3], [.5, 3.1], [0, 3.6]], [[1.6, 0], [1.3, .6], [1.2, 3], [0, 3.4]], [[1.4, 0], [1.2, 3.2], [0, 3.2]]), by(l, 14, 8, 5), { hard: 30 }), { rot: [PI / 2 - .08, 0, .04], at: [0, 9.6, 1.6] }), 'verdigris', { tint: bronze(21) });
  if (l < 2) { s.add(box(3.1, .32, 1.5, l ? 0 : .06), 'marble', { at: [0, .15, 4.6], tint }); s.add(box(2.5, .62, 1, l ? 0 : .05), 'glyph', { at: [0, .45, 4.6], tint }); s.add(box(2.9, .22, 1.35, l ? 0 : .06), 'marble', { at: [0, 1.05, 4.6], tint });
    // drums of the two that fell, lying where they rolled
    for (const [x, z, a, k] of by(l, [[-9.6, 9.2, .5, 1], [-7.4, 12.3, 1.3, .96], [5.8, 11, 2.4, 1], [8.4, 9.6, .2, .95], [-13.4, 3.4, 1.9, 1], [11.9, 6.4, 1.2, .94], [-4.6, 19.8, 2.2, .97]], [[-9.6, 9.2, .5, 1], [5.8, 11, 2.4, 1], [8.4, 9.6, .2, .95]])) s.add(put(put(lathe([[0, 0], [.78, 0], [.82, .05], [.8, 1.4], [.76, 1.45], [0, 1.45]], by(l, 12, 7), { hard: 30 }), { rot: [PI / 2, 0, 0], at: [0, .72 * k, -.72] }), { rot: [.05, a, 0], at: [x, .1, z] }), 'marble', { tint }); }
  return s.shade({ reach: 3, dark: .34, rays: by(l, 40, 32, 24) });
});

/* ================================================================ 4. the Orrery */
// The sky as they knew it, in bronze: worlds on arms round a black sun, each on a wheeled foot that ran on a rail in the
// ground. It has stopped. An arm is made for its own reach (the rail's radius), so its planet stands at z = reach.
const BRASS = [.95, .98, .94];
parts.orrery_sun = levels(l => {
  const s = new Shape(), n = by(l, 30, 16, 8), b = bronze(31);
  // a drum of white stone, on it wheels of bronze one over the other, a tapering stem, and the sun: a black ball held by claws
  s.add(lathe(by(l, [[6.6, 0], [6.6, .25], [6, .3], [6, .6], [5.4, .65], [4.7, 1], [4.4, 3], [4.7, 3.3], [4.7, 3.7], [0, 3.75]], [[6.5, 0], [5.4, .6], [4.4, 1.2], [4.7, 3.7], [0, 3.75]], [[5.6, 0], [4.6, 3.7], [0, 3.7]]), n, { hard: 25 }), 'marble', { tint: sea({ seed: 32, size: 1, foot: .8 }) });
  const cog = (R, y, h, t) => { if (l > 1) return lathe([[R, y], [R, y + h], [0, y + h]], 8); const N = l ? n : t * 4, pts = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, q = l ? R : i % 4 < 2 ? R + .22 : R - .16; pts.push([sin(a) * q, cos(a) * q]); } return put(extrude(pts.reverse(), h, { bevel: 0 }), { rot: [-PI / 2, 0, 0], at: [0, y + h / 2, 0] }); };
  for (const [R, y, h, t] of [[4.2, 3.75, .42, 22], [3.4, 4.6, .4, 18], [2.7, 5.5, .4, 14], [2.1, 6.4, .36, 11]]) { if (l > 1 && R < 3) continue; s.add(cog(R, y, h, t), 'verdigris', { tint: b }); if (l < 2) s.add(lathe([[R * .62, y + h], [R * .58, y + h + .5]], by(l, 12, 8)), 'verdigris', { tint: mul3(BRASS, .7) }); }
  s.add(lathe(by(l, [[1.5, 3.7], [1.45, 7.2], [1.9, 7.5], [1.9, 7.9], [1.2, 8.3], [.95, 9.6], [1.5, 10.3]], [[1.5, 3.7], [1.8, 7.7], [.95, 9.6], [1.5, 10.3]], [[1.6, 3.7], [1.2, 10.3]]), by(l, 14, 8, 5), { hard: 30 }), 'verdigris', { tint: b });
  const Y = 15.3, R = 5.2, ball = l > 1 ? lathe([[0, -R], [R * .72, -R * .7], [R, 0], [R * .72, R * .7], [0, R]], 8, { hard: 60 }) : warp(lathe(Array.from({ length: by(l, 15, 8) }, (_, i) => { const a = i / by(l, 14, 7) * PI; return [sin(a) * R, -cos(a) * R]; }), by(l, 28, 14), { hard: 60 }), (x, y, z) => { const k = 1 - max(0, ridged3(x, y, z)) * .045; return [x * k, y * k, z * k]; }, 40);
  // it is not all black: a fire was let into the cracks, and there is a last redness in the deepest of them
  s.add(put(ball, { at: [0, Y, 0] }), 'rock', { tint: (x, y, z) => mul3([.2, .185, .18], 1 + fbm(x * .7, y * .7, z * .7, 8) * .6), glow: (x, y, z) => l > 1 ? .02 : .3 * smooth(.8, .99, ridged3(x, y - Y, z)) });
  // five claws hold it from below; they end under the crown, so that nothing crosses on the black
  for (let i = 0, N = by(l, 5, 5, 3); i < N; i++) { const a = i / N * TAU + .3, P = by(l, [0, .2, .4, .6, .8, 1], [0, .33, .66, 1], [0, .5, 1]).map(t => { const e = -PI / 2 + .3 + t * .76, q = R + .28 + .3 * sin(t * PI); return [sin(a) * cos(e) * q, Y + sin(e) * q, cos(a) * cos(e) * q, lerp(.42, .09, t)]; }); s.add(tube(P, by(l, 6, 4, 3)), 'verdigris', { tint: b }); }
  s.add(rod(ring(R + 1.5, 0, by(l, 40, 20, 10)), by(l, .13, .16, .3), by(l, 5, 3, 3)), 'gold', { rot: [.42, 0, .2], at: [0, Y, 0], tint: [1.05, 1, .92] });
  // broad flat rays in gold leaf, set edge to edge round that ring like the rim of a dial; three are lost
  if (l < 2) for (let i = 0, N = 30; i < N; i++) { const a = i / N * TAU, k = i % 2 ? .95 : 1.45, o = [[-.66, 0], [.66, 0], [0, k]]; if (i === 9 || i === 10 || i === 21) continue; const ray = l ? (q => merge(q, flip(q)))(face({ p: [], n: [], uv: [], i: [] }, o.map(p => [...p, 0]))) : extrude(o, .12); s.add(put(put(ray, { rot: [PI / 2, a, 0], at: [sin(a) * (R + 1.5), 0, cos(a) * (R + 1.5)] }), { rot: [.42, 0, .2], at: [0, Y, 0] }), 'gold', { tint: [1.05, 1, .92] }); }
  return s.shade({ reach: 3, dark: .36, rays: by(l, 40, 32, 24) });
});
const ridged3 = (x, y, z) => 1 - abs(noise(x * .42, y * .42, z * .42, 33)) * 2.4 - abs(noise(x * .9, y * .9, z * .9, 34)) * .5;
// An arm: out from its collar on the stem at height h, down to a wheeled foot on the rail at `reach`, and up to the pin the
// planet sits on (at `pin` metres). Its own space: the stem at the origin, the planet out along +z.
const orreryArm = (l, reach, h, pin, seed) => {
  const s = new Shape(), b = bronze(seed), k = by(l, 1, 1.25, 2), F = (t) => [0, lerp(h, 2.5, smooth(.1, 1, t)) + sin(t * PI) * reach * .055, lerp(1.6, reach, t)], n = by(l, 9, 5, 2), sd = by(l, 6, 4, 3);
  s.add(tube(Array.from({ length: n + 1 }, (_, i) => [...F(i / n), lerp(.42, .24, i / n) * k]), sd), 'verdigris', { tint: b });
  if (l < 2) { // a lighter rod below it, tied by hoops: a bow, not a lattice
    s.add(tube(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = F(t); return [p[0], p[1] - .25 - sin(t * PI) * 1.05, p[2], .1 * k]; }), by(l, 5, 3)), 'verdigris', { tint: b });
    for (let i = 1; i < by(l, 7, 4); i++) { const t = i / by(l, 7, 4), p = F(t), d = .25 + sin(t * PI) * 1.05; s.add(rod([[0, p[1] - d, p[2]], [0, p[1], p[2]]], .07 * k, by(l, 4, 3)), 'verdigris', { tint: b }); s.add(put(lathe([[lerp(.5, .32, t), -.14], [lerp(.54, .36, t), 0], [lerp(.5, .32, t), .14]], by(l, 8, 5)), { rot: [PI / 2, 0, 0], at: p }), 'verdigris', { tint: BRASS }); }
    s.add(lathe([[1.62, h - .55], [1.85, h - .5], [1.85, h + .5], [1.62, h + .55]], by(l, 12, 7), { hard: 25 }), 'verdigris', { tint: b }); }
  // the foot: a fork, a wheel in it that runs along x (the way of the rail)
  if (l < 2) { for (const f of [-1, 1]) s.add(rod([[0, 2.6, reach], [0, 1.5, reach + f * .42], [0, .62, reach + f * .4]], .12 * k, by(l, 5, 3), true), 'verdigris', { tint: b }); s.add(put(lathe([[0, -.17], [.5, -.17], [.62, -.2], [.62, .2], [.5, .17], [0, .17]], by(l, 14, 8), { hard: 25 }), { rot: [PI / 2, 0, 0], at: [0, .66, reach] }), 'verdigris', { tint: BRASS }); }
  s.add(lathe(l > 1 ? [[.4, 0], [.2, pin]] : [[.5, 2.2], [.62, 2.5], [.5, 2.9], [.26, 3.1], [.2, pin - .3], [.34, pin]], by(l, 9, 6, 3), { hard: 30 }), 'verdigris', { at: [0, 0, reach], tint: b });
  return s.shade({ reach: 1.6, dark: .4, rays: by(l, 32, 24, 16) });
};
parts.orrery_arm_a = levels(l => orreryArm(l, 15, 5, 4.4, 41));
parts.orrery_arm_b = levels(l => orreryArm(l, 25, 6.1, 5.6, 42));
parts.orrery_arm_c = levels(l => orreryArm(l, 36, 7.4, 6.6, 43));
// The longest of them again, lying on its side: its collar at z = 0, its foot on the ground at z = 36.
parts.orrery_arm_fallen = levels(l => { const s = new Shape(); s.join(orreryArm(l, 36, 7.4, 3.3, 43), { rot: [.012, 0, 1.4], at: [0, .72, 0] }); return s; });
// Worlds, made one metre in radius: they are scaled where they are put (1 to 4.5). Foot at y = 0, so the middle is at 1.
const globe = (l, fn, seg = by(l, 30, 16, 8), rows = by(l, 16, 9, 5)) => { const m = lathe(Array.from({ length: rows + 1 }, (_, i) => { const a = i / rows * PI; return [sin(a), 1 - cos(a)]; }), seg, { hard: 60 }); return fn ? warp(m, (x, y, z) => { const k = 1 + fn(x, y - 1, z); return [x * k, 1 + (y - 1) * k, z * k]; }, 34) : m; };
parts.orrery_world_a = levels(l => {   // beaten sheets of bronze riveted in bands, its seas laid in gold
  const s = new Shape(), n = by(l, 24, 14, 8), pr = by(l, [[0, 0], [.35, .06], [.62, .22], [.63, .2], [.86, .49], [.88, .48], [.985, .82], [1.005, .81], [1.005, 1.19], [.985, 1.18], [.88, 1.52], [.86, 1.51], [.63, 1.8], [.62, 1.78], [.35, 1.94], [0, 2]], [[0, 0], [.62, .22], [.98, .8], [.98, 1.2], [.62, 1.78], [0, 2]], [[0, 0], [.72, .3], [1, 1], [.72, 1.7], [0, 2]]);
  s.add(lathe(pr, n, { hard: 14 }), 'verdigris', { tint: (x, y, z, nx, ny, nz) => { const land = fbm(x * 1.6, y * 1.6, z * 1.6, 51); return mix3(bronze(44)(x * 3, y * 3, z * 3, nx, ny, nz), [1.5, 1.12, .55], smooth(.12, .2, land)); } });
  if (!l) for (let j = 0; j < 3; j++) for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, y = [.81, 1.19, 1.52][j], r = [1.01, 1.01, .885][j]; if (dice(i, j, 3) < .12) continue; s.add(put(lathe([[.022, 0], [0, .02]], 4), { rot: [PI / 2 - (y - 1), a, 0], at: [sin(a) * r, y + .035 - (j === 1 ? .07 : 0), cos(a) * r] }), 'verdigris', { tint: [1.2, 1.2, 1.1] }); }
  return s.shade({ reach: .6, dark: .5 });
});
parts.orrery_world_b = levels(l => {   // a pocked one, beaten from behind
  const s = new Shape(), pits = Array.from({ length: 26 }, (_, i) => { const y = dice(i, 1, 9) * 2 - 1, a = dice(i, 2, 9) * TAU, q = sqrt(1 - y * y); return [sin(a) * q, y, cos(a) * q, .1 + dice(i, 3, 9) ** 2 * .3]; });
  const dent = (x, y, z) => { let d = 0; for (const p of pits) { const e = hypot(x - p[0], y - p[1], z - p[2]) / p[3]; if (e < 1.25) d += e < 1 ? -(1 - e * e) * p[3] * .22 : .012 * (1 - abs(e - 1.1) / .15); } return d + noise(x * 2, y * 2, z * 2, 6) * .012; };
  s.add(globe(l, l > 1 ? null : dent, by(l, 40, 20, 8), by(l, 24, 12, 5)), 'verdigris', { tint: (x, y, z, nx, ny, nz) => mul3(bronze(45)(x * 3, y * 3, z * 3, nx, ny, nz), 1 + clamp(dent(x, y - 1, z) * 8, -.4, .2)) }); return s.shade({ reach: .5, dark: .4 });
});
parts.orrery_world_c = levels(l => {   // the ringed one: three hoops of gold, thin as coins, tilted
  const s = new Shape(); s.add(globe(l, null, by(l, 24, 14, 8), by(l, 14, 8, 5)), 'verdigris', { tint: (x, y, z, nx, ny, nz) => mul3(bronze(46)(x * 3, y * 3, z * 3, nx, ny, nz), .9 + .22 * sin(y * 17)) });
  for (const [a, b] of by(l, [[1.32, 1.55], [1.6, 1.86], [1.92, 2.08]], [[1.32, 1.86], [1.92, 2.08]], [[1.35, 2.05]])) s.add(lathe([[a, .02], [a, -.02], [b, -.015], [b, .015], [a, .02]], by(l, 44, 22, 12), { hard: 20 }), 'gold', { rot: [.36, 0, .22], at: [0, 1, 0], tint: (x, y, z) => mul3([1.05, 1, .92], .9 + fbm(x * 2, y, z * 2, 5) * .4) });
  return s.shade({ reach: .6, dark: .5, ground: false });
});
// The hollow one, 9 m across, sunk a hand deep in the salt: a plate as tall as a man and a half has come out of its southern
// side, and stars are punched through its shell, the same ones that stood in the sky that day. (lamp inside at [0, 2.2, -.6])
parts.orrery_world_open = levels(l => {
  const s = new Shape(), R = 4.5, Y = 2.95, out = blank(), inn = blank(), n = by(l, 28, 16, 10), rows = by(l, 14, 9, 6), P = (a, e, r) => [sin(a) * cos(e) * r, Y + sin(e) * r, cos(a) * cos(e) * r], e0 = -Math.asin(Y / R) + .02, T = .13;
  const A = i => i / n * TAU + PI / n, E = j => lerp(e0, PI / 2, j / rows), open = (i, j) => { const a = ((A(i) + A(i + 1)) / 2 + PI) % TAU - PI, y = P(0, (E(j) + E(j + 1)) / 2, R)[1]; return abs(a) < .42 && y < 2.9; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { if (open(i, j)) continue; const c = [[A(i), E(j)], [A(i + 1), E(j)], [A(i + 1), E(j + 1)], [A(i), E(j + 1)]], o = c.map(q => P(...q, R)), q = c.map(v => P(...v, R - T)), k = .92 + dice(i >> 1, j >> 1, 61) * .15, top = j === rows - 1;
    const star = l < 1 && j > 4 && j < rows - 1 && dice(i, j, 63) < .62, face4 = (m, v, f) => { const w = f ? v : v.slice().reverse(); quad(m, top ? [w[0], w[1], w[2]].filter(Boolean) : w, k); };
    if (!star) { if (top) { quad(out, [o[0], o[1], o[2]], k); if (l < 2) quad(inn, [q[2], q[1], q[0]], k); } else { face4(out, o, 1); if (l < 2) face4(inn, q, 0); } }
    else { // a hole of four corners, turned as each star likes
      const u = .28 + dice(i, j, 64) * .44, v = .28 + dice(i, j, 65) * .44, h = .07 + dice(i, j, 66) ** 2 * .13, t = dice(i, j, 67) * 1.5, sp = (r, ang) => { const g = ang + t, uu = u + sin(g) * h * (cos((E(j) + E(j + 1)) / 2) > .5 ? 1 : 1.5), vv = v + cos(g) * h * 1.1; return P(lerp(A(i), A(i + 1), clamp(uu, .04, .96)), lerp(E(j), E(j + 1), clamp(vv, .04, .96)), r); }, H = [5, 3, 1, 7].map(z => z * PI / 4).map(g => -g);
      const hole = r => [PI * 1.25, PI * .75, PI * .25, -PI * .25].map(g => sp(r, g)), ho = hole(R), hi = hole(R - T);   // (from lower left round to upper left)
      for (let z = 0; z < 4; z++) { const y = (z + 1) % 4; quad(out, [o[z], o[y], ho[y], ho[z]], k); quad(inn, [q[y], q[z], hi[z], hi[y]], k); quad(out, [ho[z], ho[y], hi[y], hi[z]], .6); } }
    // the torn edge of the opening
    if (l < 2) for (const [di, dj, x, y] of [[1, 0, 1, 2], [-1, 0, 3, 0], [0, -1, 0, 1], [0, 1, 2, 3]]) if (j + dj >= 0 && j + dj < rows && open((i + di + n) % n, j + dj)) quad(out, [o[x], q[x], q[y], o[y]].reverse(), .7); }
  s.add(normals(out, 22), 'verdigris', { tint: bronze(47) }); if (inn.i.length) s.add(normals(inn, 22), 'gold', { tint: [.95, .82, .66] }); if (l > 1) s.add(flip(out), 'verdigris', { tint: [.2, .2, .2] });
  if (l < 2) { // ribs within (no hoop: nothing may cross them), a hoop round its waist; outside, the plate that came away
    for (let i = 0; i < by(l, 9, 5); i++) { const a = (i + .5) / by(l, 9, 5) * TAU + .2; if (abs(((a + PI) % TAU) - PI) < .5) continue; s.add(rod(Array.from({ length: by(l, 9, 6) }, (_, j) => P(a, lerp(e0, PI / 2 - .06, j / by(l, 8, 5)), R - T - .06)), .09, 4), 'verdigris', { tint: bronze(48) }); }
    s.add(rod(ring(R + .05, Y, by(l, 32, 16)), .16, by(l, 5, 4)), 'verdigris', { tint: BRASS });
    s.add(lathe([[3.35, .02], [2.2, .07], [0, .09]], by(l, 16, 9), { hard: 60 }), 'salt', { tint: saltTint(8) });
    s.add(put(sheet((u, v) => { const a = (u - .5) * .95, e = (v - .5) * .85; return [sin(a) * 4.5, sin(e) * 4.5, cos(a) * cos(e) * 4.5 - 4.5]; }, by(l, 6, 3), by(l, 5, 3), { double: true, width: 4, height: 3.6 }), { rot: [-PI / 2 + .13, .5, 0], at: [3.6, .52, 6.6] }), 'verdigris', { tint: bronze(49) });
    s.add(drift(6.5, 1.1, 2.6, 66, by(l, 10, 6), by(l, 4, 2)), 'salt', { at: [-2.6, 0, 2.3], rot: [0, -.85, 0], tint: saltTint(3) }); s.add(drift(5, .8, 2.2, 67, by(l, 8, 5), by(l, 4, 2)), 'salt', { at: [1.2, 0, -3.1], rot: [0, 2.8, 0], tint: saltTint(3) }); }
  return s.shade({ reach: 2.2, dark: .4, rays: by(l, 40, 32, 16) });
});
// A sixth of a rail 30 m in radius, middle of the ring at the origin: six make a ring; scaled for the others.
parts.orrery_rail = levels(l => { const s = new Shape(), n = by(l, 14, 7, 4); s.add(lathe(by(l, [[29.45, 0], [29.5, .09], [29.8, .1], [29.84, .2], [30.16, .2], [30.2, .1], [30.5, .09], [30.55, 0]].reverse(), [[29.5, 0], [29.8, .15], [30.2, .15], [30.5, 0]].reverse(), [[29.6, .1], [30.4, .1]].reverse()), n, { from: -PI / 6, sweep: PI / 3, hard: 20, tile: 2 }), 'verdigris', { tint: (x, y, z, nx, ny, nz) => mul3(bronze(50)(x, y, z, nx, ny, nz), y > .15 ? 1.15 : .85) }); return s; });

/* ================================================================ 5. the Choir of Buoys */
// Forty sea buoys stand in rings and bow to the middle. Iron, three kinds, and one as big as a chapel that one can enter.
// Their paint was red once, and white; the sea and the salt have had it. Fronts (the way they bow) are +z.
const paint = (seed, c, k = .5) => (x, y, z, nx, ny, nz) => { const r = rust(seed)(x, y, z, nx, ny, nz), f = fbm(x * 1.1, y * .8, z * 1.1, seed + 20); return mix3(r, mul3(c, .9 + f * .5), smooth(.12, -.1, f - (k - .5) * .5) * smooth(.3, 1.1, y) * .85); };
const REDS = [1.5, .5, .4], PALE = [1.7, 1.6, 1.42];
const crusted = (s, l, R, h, n, seed, door = 0) => { if (l) return; for (let i = 0; i < n; i++) { const a = dice(i, 1, seed) * TAU, y = dice(i, 2, seed) ** 1.5 * h, k = .06 + dice(i, 3, seed) * .13; if (abs(((a + PI) % TAU) - PI) < door) continue; s.add(put(lathe([[1, 0], [.62, .8], [.42, .75], [.3, .3]], 5, { hard: 60 }), { scale: k, rot: [PI / 2, a, 0], at: [sin(a) * R(y), y, cos(a) * R(y)] }), 'coral', { tint: mul3([1, .97, .9], .8 + dice(i, 4) * .3) }); } };
const bell = (l, r, h) => lathe(by(l, [[0, h], [.32 * r, h], [.5 * r, h * .9], [.6 * r, h * .5], [.78 * r, h * .16], [r, 0], [.92 * r, 0], [.7 * r, h * .2], [.5 * r, h * .6], [0, h * .8]], [[0, h], [.5 * r, h * .9], [.7 * r, h * .25], [r, 0], [.6 * r, h * .3], [0, h * .8]], [[0, h], [.5 * r, h * .9], [r, 0]]).reverse(), by(l, 14, 8, 5), { hard: 30 });
// The light on top: a drum with a lens in it, under a cap. Its middle is .36 over its foot.
// (The bars of its cage lean, and all ties of the frames below climb: nothing level crosses anything upright.)
const seaLamp = (s, l, at, k = 1) => { const n = by(l, 9, 6, 4); s.add(lathe(by(l, [[.2, 0], [.2, .14], [.26, .16], [.26, .2]], [[.2, 0], [.25, .2]], [[.2, 0], [.2, .2]]), n), 'iron', { at, scale: k, tint: rust(9) }); s.add(lathe(by(l, [[.19, .2], [.19, .52]], [[.18, .2], [.18, .52]], [[.2, .2], [.2, .52]]), n), 'bone', { at, scale: k, tint: [1.7, 1.05, .5], glow: .8 }); s.add(lathe([[.27, .52], [.27, .57], [.1, .72], [0, .74]], n, { hard: 30 }), 'iron', { at, scale: k, tint: rust(9) }); if (!l) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; s.add(rod([[sin(a) * .24, .18, cos(a) * .24], [sin(a + .4) * .245, .36, cos(a + .4) * .245], [sin(a + .8) * .24, .54, cos(a + .8) * .24]], .016, 3), 'iron', { at, scale: k, tint: rust(9) }); } };
parts.choir_bell = levels(l => {      // a float like a spinning top, a tripod on it, a bell in the tripod; lamp at [0, 5.76, 0]
  const s = new Shape(), n = by(l, 18, 10, 6), t = paint(3, REDS, .55);
  s.add(lathe(by(l, [[0, 0], [.55, .02], [.95, .3], [1.2, .75], [1.24, 1.25], [1.36, 1.28], [1.36, 1.42], [1.22, 1.45], [1.1, 1.62], [.6, 1.78], [0, 1.8]], [[0, 0], [.6, .05], [1.2, .75], [1.3, 1.35], [1.1, 1.62], [0, 1.8]], [[.5, 0], [1.25, .8], [1.25, 1.45], [0, 1.8]]), n, { hard: 28 }), 'iron', { tint: t });
  const at = (a, y) => { const q = lerp(.92, .3, (y - 1.6) / 3.6); return [sin(a) * q, y, cos(a) * q]; };
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; s.add(rod([at(a, 1.6), at(a, 5.2)], by(l, .06, .08, .13), by(l, 5, 3, 3)), 'iron', { tint: t }); if (l < 2) for (const y of by(l, [2.3, 3.7], [3])) s.add(rod([at(a, y), at(a + TAU / 3, y + .8)], by(l, .035, .06), 3), 'iron', { tint: t }); }
  s.add(put(bell(l, .46, .72), { rot: [.12, 0, .05], at: [0, 2.72, 0] }), 'verdigris', { tint: bronze(52) }); if (!l) { s.add(rod([[0, 3.4, 0], [.02, 3.62, 0]], .04, 4), 'iron'); s.add(put(rod([[0, 0, 0], [0, .5, 0], [0, .62, 0, .07]], .02, 4, true), { rot: [.5, 0, .05], at: [0, 2.62, .28] }), 'iron', { tint: rust(4) }); }
  s.add(lathe([[0, 5.16], [.42, 5.18], [.42, 5.26], [.2, 5.4]], by(l, 10, 6, 4), { hard: 25 }), 'iron', { tint: t }); seaLamp(s, l, [0, 5.38, 0], 1.05); if (!l) s.add(rod([[1.3, 1.4, .3], [1.45, 1.75, .33], [1.3, 1.4, -.3]].map(p => p), .04, 4), 'iron', { tint: rust(5) });
  crusted(s, l, y => lerp(.7, 1.2, min(1, y / .8)), 1, 26, 5); return s.shade({ reach: 1.4, dark: .36 });
});
parts.choir_can = levels(l => {       // a drum with a dome, split along one seam; a small bell under a hoop on its head
  const s = new Shape(), n = by(l, 18, 10, 6), t = paint(6, PALE, .5), R = y => y < .5 ? lerp(.8, 1.16, y / .5) : 1.16;
  const m = lathe(by(l, [[0, 0], [.8, .02], [1.16, .5], [1.16, 1.1], [1.2, 1.12], [1.2, 1.2], [1.16, 1.22], [1.16, 2], [1.16, 2.5], [1.2, 2.52], [1.2, 2.6], [1.14, 2.64], [.9, 2.98], [.45, 3.16], [0, 3.2]], [[0, 0], [.8, .02], [1.16, .5], [1.16, 2.6], [.8, 3.05], [0, 3.2]], [[.9, 0], [1.16, .5], [1.16, 2.6], [0, 3.2]]), n, { hard: 28 });
  s.add(l ? m : warp(m, (x, y, z) => { const a = atan2(x, z), d = max(0, noise(a * 1.3, y * .9, 2, 6) - .25) * .5 * smooth(0, .5, y); return [x * (1 - d), y, z * (1 - d)]; }, 28), 'iron', { tint: (x, y, z, nx, ny, nz) => { const a = atan2(x, z); return mul3(t(x, y, z, nx, ny, nz), smooth(.05, .16, abs(a - 1.1 - noise(y, 0, 0, 3) * .15)) * .75 + .25); } });
  if (l < 2) { s.add(rod(Array.from({ length: by(l, 9, 5) }, (_, i) => { const a = i / by(l, 8, 4) * PI; return [cos(a) * .62, 3 + sin(a) * 1.15, 0]; }), by(l, .05, .07), by(l, 5, 3)), 'iron', { tint: rust(7) }); s.add(put(bell(l, .34, .52), { rot: [.1, 0, .1], at: [0, 3.36, 0] }), 'verdigris', { tint: bronze(53) }); }
  seaLamp(s, l, [0, 4.12, 0], .9); crusted(s, l, R, 1.5, 30, 6); return s.shade({ reach: 1.4, dark: .36 });
});
parts.choir_spar = levels(l => {      // a ball on a flat foot, a tall mast with two cages like lungs; lamp at [0, 7.05, 0]
  const s = new Shape(), n = by(l, 16, 9, 6), t = paint(9, [1.1, .75, .62], .45);
  s.add(lathe(by(l, [[1.05, 0], [1.05, .14], [.75, .2], [.8, .4], [1.12, .9], [1.2, 1.35], [1.12, 1.8], [.8, 2.2], [.32, 2.4], [.24, 2.6]], [[1.05, 0], [.8, .3], [1.2, 1.35], [.8, 2.2], [.24, 2.6]], [[.9, 0], [1.2, 1.3], [.2, 2.5]]), n, { hard: 30 }), 'iron', { tint: t });
  s.add(rod([[0, 2.4, 0, .17], [.03, 4.6, 0, .13], [0, 6.7, 0, .1]], .1, by(l, 7, 4, 3)), 'iron', { tint: t });
  for (const [y, h, r] of [[3, 1.5, .5], [4.8, 1.3, .4]]) for (let i = 0, N = by(l, 7, 5, 3); i < N; i++) { const a = i / N * TAU; if (dice(i, round(y)) < .1) continue; s.add(rod(by(l, [0, .2, .5, .8, 1], [0, .5, 1], [0, .5, 1]).map(q => [sin(a) * (r * sin(q * PI) ** .6 + .08), y + q * h, cos(a) * (r * sin(q * PI) ** .6 + .08)]), by(l, .028, .05, .09), 3), 'iron', { tint: rust(8) }); }
  if (l < 2) { s.add(put(bell(l, .3, .5), { at: [0, 3.35, 0] }), 'verdigris', { tint: bronze(54) }); s.add(lathe([[0, 6.6], [.3, 6.62], [.3, 6.7]], by(l, 8, 5)), 'iron', { tint: t }); } seaLamp(s, l, [0, 6.68, 0], 1); crusted(s, l, y => lerp(.85, 1.18, smooth(.2, 1.2, y)), 1.4, 24, 8); return s.shade({ reach: 1.4, dark: .36 });
});
// The one they face: a float 7 m across, its flank cut open in the south (+z), over it a tower on five legs with a bell as
// big as a man and a light. Inside it is a room. Lamps: [0, 13.2, 0] on top, one within at [0, 2.2, -1.6].
parts.choir_mother = levels(l => {
  const s = new Shape(), n = by(l, 30, 15, 8), t = paint(12, REDS, .5), out = blank(), inn = blank(), pr = by(l, [[3.05, 0], [3.3, .6], [3.45, 1.5], [3.5, 2.5], [3.42, 3.1], [2.9, 3.62], [1.6, 3.95], [0, 4.05]], [[3.05, 0], [3.5, 2], [3.42, 3.1], [2.6, 3.72], [0, 4.05]], [[3.05, 0], [3.5, 2.4], [2.6, 3.72], [0, 4.05]]);
  const A = i => (i + .5) / n * TAU, g = (r, y, a) => [sin(a) * r, y, cos(a) * r], open = i => l < 2 && abs(((A(i) + A(i + 1)) / 2 + PI) % TAU - PI) < .3;
  for (let j = 0; j + 1 < pr.length; j++) for (let i = 0; i < n; i++) { const hole = open(i) && pr[j + 1][1] < 3.2, [r0, y0] = pr[j], [r1, y1] = pr[j + 1], a = A(i), b = A(i + 1), k = .92 + dice(i >> 1, j, 71) * .14, o = .09; if (hole) { continue; }
    quad(out, r1 ? [g(r0, y0, a), g(r0, y0, b), g(r1, y1, b), g(r1, y1, a)] : [g(r0, y0, a), g(r0, y0, b), g(0, y1, 0)], k); if (l < 2) { const h0 = y0 - (y0 > 3.2 ? o : 0), h1 = y1 - (y1 > 3.2 ? o : 0); quad(inn, r1 ? [g(r0 - o, h0, b), g(r0 - o, h0, a), g(r1 - o, h1, a), g(r1 - o, h1, b)] : [g(r0 - o, h0, b), g(r0 - o, h0, a), g(0, h1, 0)], k); }
    for (const [e, f] of [[(i + 1) % n, 1], [(i + n - 1) % n, -1]]) if (l < 2 && open(e) && pr[j + 1][1] < 3.2) { const c = f > 0 ? b : a, P = [g(r0, y0, c), g(r0 - o, y0, c), g(r1 - o, y1, c), g(r1, y1, c)]; quad(out, f > 0 ? P : P.reverse(), .6); }
    if (l < 2 && open(i) && pr[j][1] > 3 && pr[j][1] < 3.2) quad(out, [g(r0 - o, y0, a), g(r0 - o, y0, b), g(r0, y0, b), g(r0, y0, a)], .5); }
  s.add(normals(out, 24), 'iron', { tint: t }); if (inn.i.length) s.add(normals(inn, 24), 'iron', { tint: rust(13, [.7, .6, .55]) });
  if (l < 2) { for (const y of [1.5, 3.12]) s.add(rod(ring(y < 2 ? 3.5 : 3.5, y, by(l, 30, 15)).filter(p => y > 3 || p[2] < 3.2), .1, by(l, 5, 3)), 'iron', { tint: t }); for (let i = 0; i < by(l, 9, 0); i++) { const a = (i + 1) / 10 * TAU; s.add(rod([g(3, .05, a), g(3.36, 1.6, a), g(3.3, 3, a), g(1.5, 3.8, a)], .06, 4), 'iron', { tint: rust(14) }); }
    // the plate cut out of it, laid before the door like a step
    s.add(put(sheet((u, v) => { const a = (u - .5) * .62; return [sin(a) * 3.4, .1 + dice(3) * .02 + (1 - cos(a)) * -1.4 + .16, (v - .5) * 3]; }, by(l, 6, 3), 1, { double: true, width: 2, height: 3 }), { rot: [0, .5, .04], at: [2.4, 0, 6.2] }), 'iron', { tint: t }); }
  const at = (a, y) => { const q = lerp(2.3, .75, (y - 3.8) / 7.6); return [sin(a) * q, y, cos(a) * q]; }, L = by(l, 5, 5, 3);
  for (let i = 0; i < L; i++) { const a = (i + .5) / L * TAU, b = (i + 1.5) / L * TAU; s.add(rod([at(a, 3.75), at(a, 11.5)], by(l, .13, .16, .26), by(l, 6, 4, 3)), 'iron', { tint: t }); if (l < 2) for (const y of by(l, [4.8, 6.9, 9.2], [5, 8.6])) s.add(rod([at(a, y), at(b, y + 1.5)], by(l, .07, .1), by(l, 4, 3)), 'iron', { tint: t }); }
  s.add(put(bell(l, 1.05, 1.75), { rot: [.05, 0, .07], at: [0, 7, 0] }), 'verdigris', { tint: bronze(55) }); if (l < 2) { s.add(rod([[0, 8.7, 0], [0, 9.05, 0]], .1, 5), 'iron'); s.add(rod([at(.63, 9.3), at(.63 + PI, 8.75)], .09, 4), 'iron', { tint: t }); s.add(rod([[.1, 8, .05, .05], [.32, 6.75, .15, .06], [.34, 6.6, .16, .17]], .05, 5, true), 'iron', { tint: rust(15) }); }
  s.add(lathe(by(l, [[0, 11.4], [1.25, 11.45], [1.3, 11.62], [.6, 11.7], [.5, 12.3]], [[0, 11.4], [1.3, 11.6], [.5, 12.3]], [[1.2, 11.5], [.5, 12.3]]), by(l, 14, 8, 5), { hard: 25 }), 'iron', { tint: t }); if (!l) { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; s.add(rod([g(1.22, 11.6, a), g(1.22, 12.4, a)], .03, 3), 'iron', { tint: t }); } s.add(rod(ring(1.22, 12.4, 14), .03, 3), 'iron', { tint: t }); } seaLamp(s, l, [0, 12.3, 0], 2.4);
  crusted(s, l, y => lerp(3.08, 3.5, min(1, y / 2)), 2.6, 48, 11, .42); if (l < 2) for (const a of [1.9, 3.6, 5]) s.add(put(drift(4.6, 1.1, 2.2, 70 + a, by(l, 8, 5), by(l, 4, 2)), { rot: [0, a, 0], at: [sin(a) * 2.95, 0, cos(a) * 2.95] }), 'salt', { tint: saltTint(9) });
  return s.shade({ reach: 3, dark: .34, rays: by(l, 40, 32, 24) });
});
// Nine metres of chain lying on the ground along z, thick as an arm.
parts.choir_chain = levels(l => { const s = new Shape(), P = 21, pitch = 9 / P, w = z => sin(z * .9) * .3 + noise(z * .5, 1, 0, 4) * .3; if (l > 1) { s.add(box(.2, .1, 9), 'iron', { tint: rust(3) }); return s; }
  for (let i = 0; i < P; i++) { const z = (i + .5) * pitch - 4.5, a = atan2(w(z + .1) - w(z - .1), .2), flat = i % 2; const link = l ? box(flat ? .22 : .08, flat ? .07 : .2, pitch * 1.25) : put(tube([[-.09, -.17], [-.09, .17], [0, .26], [.09, .17], [.09, -.17], [0, -.26], [-.09, -.17]].map(([x, q]) => [x, 0, q, .036]), 4, { cap: false }), { rot: [0, 0, flat ? 0 : PI / 2 - .3] }); s.add(link, 'iron', { at: [w(z), l ? 0 : flat ? .05 : .1, z], rot: [0, a, 0], tint: rust(3) }); } return s.shade({ reach: .3, dark: .5 }); });

/* ================================================================ 6. the Stair to Nothing */
// Two hundred steps, 42 m up toward the sun, on nothing. Its foot is one block at z = +33 (south); it rises northward, and
// ends in the air at z = -31. The steps are worn hollow. Through the foot runs a chamber, open to the west and the east.
const ST = { z0: 33, z1: -31, h: 42, n: 200, room: [24.6, 21.8] };
const stairW = t => lerp(3.3, 2.05, t), stairY = z => clamp((ST.z0 - z) / (ST.z0 - ST.z1)) * ST.h;
// its belly: straight down to the ground as far as the foot reaches, then a long hollow curve that thins to a blade
const belly = z => { const q = 18.4 - z; if (q < 0) return 0; const k = clamp(q / 49.4), y = stairY(z), thick = lerp(9.6, 1.05, Math.pow(k, .36)); return max(0, y - thick); };
parts.stair_nothing = levels(l => {
  const s = new Shape(), top = blank(), side = blank(), N = by(l, ST.n, 50, 9), nu = by(l, 6, 2, 1), run = (ST.z0 - ST.z1) / N, rise = ST.h / N, tint = sea({ seed: 102, size: 1.7, foot: 1.6, rain: .6, patch: .2, crust: .55 });
  // how deep the feet have gone, metres: most in the middle, wandering a little from flight to flight, gone by the top
  const worn = (u, i) => l ? 0 : .17 * Math.exp(-(((u - .5 - noise(i * .05, 1, 0, 9) * .12) / .2) ** 2)) * (.75 + noise(i * .31, u * 3, 0, 10) * .5) * smooth(1.02, .7, i / N);
  const lost = i => l < 2 && i > N * .965 ? (dice(i, 4) * .5 + (i / N - .965) * 14) : 0;     // the last steps have lost their western ends
  for (let i = 0; i < N; i++) {
    const z0 = ST.z0 - i * run, z1 = z0 - run, y0 = i * rise, y1 = y0 + rise, W = stairW((i + .5) / N), xl = -W + lost(i), xr = W - (l < 2 && dice(i, 6) < .06 ? .16 : 0), k = .92 + dice(i, 1, 5) * .13, X = u => lerp(xl, xr, u);
    if (l > 1) { quad(top, [[xl, y0, z0], [xr, y0, z0], [xr, y1, z1], [xl, y1, z1]], .8); }
    else for (let c = 0; c < nu; c++) { const u0 = c / nu, u1 = (c + 1) / nu, a = worn(u0, i), b = worn(u1, i), pa = i ? worn(u0, i - 1) : 0, pb = i ? worn(u1, i - 1) : 0, ba = a * .75, bb = b * .75, na = i + 1 < N ? worn(u0, i + 1) * .75 : 0, nb = i + 1 < N ? worn(u1, i + 1) * .75 : 0;
      quad(top, [[X(u0), y0 - pa, z0 - ba], [X(u1), y0 - pb, z0 - bb], [X(u1), y1 - b, z0 - bb], [X(u0), y1 - a, z0 - ba]], k * .9); quad(top, [[X(u0), y1 - a, z0 - ba], [X(u1), y1 - b, z0 - bb], [X(u1), y1 - b, z1 - nb], [X(u0), y1 - a, z1 - na]], k); }
    // flanks, stone by stone (every fifth step a joint), and the belly
    const b0 = belly(z0), b1 = belly(z1), j = floor(i / by(l, 5, 2, 1)), room = l < 2 && z0 - run / 2 < ST.room[0] && z0 - run / 2 > ST.room[1], kk = .92 + dice(j, 2, 5) * .14, lo = room ? 2.6 : b0, lo1 = room ? 2.6 : b1;
    const mid0 = lerp(b0, y0, .5), cutY = !l && y1 - b0 > 5 ? [mid0] : [];
    for (const [x, f] of [[xl, -1], [xr, 1]]) { let p0 = lo, p1 = lo1; for (const t of [...cutY.filter(v => v > lo), null]) { const q0 = t ?? (l > 1 ? y0 : y1), q1 = t ?? y1, P = [[x, p0, z0], [x, p1, z1], [x, q1, z1], [x, q0, z0]]; quad(side, f > 0 ? P : P.reverse(), kk); p0 = q0; p1 = q1; } }
    if (b1 > 0) quad(side, [[xl, b1, z1], [xr, b1, z1], [xr, b0, z0], [xl, b0, z0]], .9);
    if (lost(i) && i) { const was = -stairW((i - .5) / N) + lost(i - 1); if (xl > was + .02) { const bz = belly(z0); quad(side, [[xl, bz, z0], [was, bz, z0], [was, y0, z0], [xl, y0, z0]], .8); } }
    if (i === N - 1) quad(side, [[xr, b1, z1], [xl, b1, z1], [xl, y1, z1], [xr, y1, z1]], .85);
  }
  s.add(side, 'marble', { tint }); s.add(top, 'marble', { tint: (x, y, z, nx, ny, nz) => { const c = tint(x, y, z, nx, ny, nz), w = smooth(.55, .1, abs(x) / stairW((33 - z) / 64)); return ny > .5 ? mix3(c, [1.12, 1.08, 1], w * .5) : mul3(c, 1 - w * .12); } });
  if (l < 2) { // a string of stone along each flank, so that the edge of the stair draws one line into the sky
    for (const f of [-1, 1]) { const m = blank(), K = by(l, 24, 8); for (let i = 0; i < K; i++) { const t0 = i / K, t1 = min(f < 0 ? .955 : 1, (i + 1) / K); if (t0 >= t1 || dice(i, f + 5) < .06 && !l) continue; const Z0 = lerp(ST.z0 - .7, ST.z1, t0), Z1 = lerp(ST.z0 - .7, ST.z1, t1), q = (z, o, d) => [f * (stairW((ST.z0 - z) / 64) + o), max(0, stairY(z) - d), z], k = .95 + dice(i, f + 8) * .1, F = (a, b, c, d) => quad(m, f > 0 ? [a, b, c, d] : [d, c, b, a], k);
        F(q(Z0, .22, .95), q(Z1, .22, .95), q(Z1, .22, .5), q(Z0, .22, .5)); F(q(Z0, .22, .5), q(Z1, .22, .5), q(Z1, -.02, .38), q(Z0, -.02, .38)); F(q(Z0, -.02, 1.05), q(Z1, -.02, 1.05), q(Z1, .22, .95), q(Z0, .22, .95)); }
      s.add(m, 'marble', { tint }); }
    // the chamber: walls, a roof of three slabs, jambs
    const [a, b] = ST.room, W = stairW(.14), c = blank(); quad(c, [[-W, 0, b], [W, 0, b], [W, 2.6, b], [-W, 2.6, b]], .7); quad(c, [[W, 0, a], [-W, 0, a], [-W, 2.6, a], [W, 2.6, a]], .7); for (let i = 0; i < 3; i++) { const x0 = lerp(-W, W, i / 3), x1 = lerp(-W, W, (i + 1) / 3), y = 2.6 - (i === 1 ? .12 : 0); quad(c, [[x0, y, b], [x1, y, b], [x1, y, a], [x0, y, a]], .6); } s.add(c, 'glyph', { tint: sea({ base: [.82, .78, .72], tide: 0, foot: .4, seed: 103 }) });
    for (const f of [-1, 1]) for (const z of [a, b]) s.add(box(.36, 2.75, .34, l ? 0 : .05), 'marble', { at: [f * (W + .02), 0, z + (z === a ? .12 : -.12)], tint }); for (const f of [-1, 1]) s.add(box(.42, .42, 3.7, l ? 0 : .06), 'marble', { at: [f * (W + .03), 2.62, (a + b) / 2], tint });
    // what dripped from its belly while the water ran off: teeth of salt, longest over the hollow
    const M = by(l, 74, 20); for (let i = 0; i < M; i++) { const t = .2 + .78 * dice(i, 1, 31) ** .9, z = lerp(ST.z0, ST.z1, t), W2 = stairW(t) - .25, x = (dice(i, 2, 31) * 2 - 1) * W2, y = belly(z), len = (.35 + dice(i, 3, 31) ** 3 * 4.2) * (.5 + sin(t * PI) * .8), r = .05 + len * .045; if (y < len + 2.4 || x < -W2 + lost(floor(t * N))) continue; s.add(lathe([[0, -len], [r * .45, -len * .55], [r, 0]], by(l, 5, 3), { hard: 70 }), 'salt', { at: [x, y + .05, z], tint: saltTint(10) }); } }
  for (const [x, z, a, w, h] of [[3.1, 26, PI / 2, 10, 1.1], [-3.1, 25, -PI / 2, 12, 1.3]]) if (l < 2) for (const e of [-1, 1]) s.add(put(drift(w * .52, h, 2.6, z + e, by(l, 8, 5), by(l, 4, 2)), { rot: [0, a, 0], at: [x, 0, 23.2 + e * w * .43] }), 'salt', { tint: saltTint(11) });
  return s.shade({ reach: 3, dark: .36, rays: by(l, 36, 32, 24) });
});

/* ================================================================ 7. the Thousand Suns */
// Every house in Helion had one over its hearth. Three patterns, 2 m across as made (scaled .25 to 3 where they are put),
// standing upright on their lower edge, face +z; tilt -PI / 2 about x lays one on its back.
const goldTint = (seed, k = 1) => (x, y, z, nx, ny, nz) => { const f = fbm(x * 1.7, y * 1.7, z * 1.7, seed), c = mix3([1.06, 1, .9], [.86, .66, .5], smooth(0, .42, f)); return mul3(c, k * (.95 + f * .2)); };
const disc = (l, prof, seg) => put(lathe(prof, seg, { hard: 26, tile: 1 }), { rot: [PI / 2, 0, 0], at: [0, 1, 0] });
const bent = (m, k, seed) => warp(m, (x, y, z) => [x, y, z + noise(x * 1.1, y * 1.1, 0, seed) * k + (x * .6 + (y - 1) * .8 > .55 ? -((x * .6 + (y - 1) * .8 - .55) ** 2) * k * 3 : 0)], 32);
parts.sun_flame = levels(l => {      // tongues of flame, long and short, round a plain face with a rising brow of rings
  const s = new Shape(), N = by(l, 16, 16, 8), m = []; m.push(disc(l, by(l, [[0, -.035], [.63, -.045], [.66, 0], [.62, .05], [.52, .045], [.5, .075], [.44, .075], [.42, .05], [.2, .09], [0, .13]], [[0, -.04], [.65, -.03], [.62, .05], [0, .12]], [[0, -.03], [.72, 0], [0, .1]]), by(l, 26, 13, 7)));
  for (let i = 0; i < N; i++) { const a = i / N * TAU, L = i % 2 ? .3 : .42, w = by(l, .115, .12, .22); if (l < 2 && (i === 5 || i === 6)) continue; const o = l ? [[-w, 0], [w, 0], [0, L]] : i % 2 ? [[-w, 0], [w, 0], [w * .5, L * .5], [0, L], [-w * .6, L * .5]] : [[-w, 0], [w, 0], [w * 1.05, L * .3], [w * .3, L * .55], [w * .55, L], [-w * .55, L * .68], [-w * .75, L * .35]]; m.push(put(l > 1 ? (q => merge(q, flip(q)))(face({ p: [], n: [], uv: [], i: [] }, o.map(p => [...p, 0]))) : extrude(o, .045), { at: [sin(a) * .58, 1 + cos(a) * .58, 0], rot: [0, 0, -a] })); }
  s.add(l > 1 ? merge(...m) : bent(merge(...m), .1, 3), 'gold', { tint: goldTint(4) }); return s.shade({ reach: .4, dark: .45, ground: false }); });
parts.sun_spear = levels(l => {      // a small hub, eighteen spears of three lengths, a hoop that binds them
  const s = new Shape(), N = by(l, 18, 18, 9), m = [disc(l, by(l, [[0, -.05], [.3, -.05], [.34, 0], [.3, .06], [.22, .06], [.16, .12], [0, .15]], [[0, -.05], [.33, 0], [0, .14]], [[0, -.05], [.4, 0], [0, .1]]), by(l, 18, 10, 6))];
  for (let i = 0; i < N; i++) { const a = i / N * TAU, L = [.72, .5, .6][i % 3]; if (l < 2 && dice(i, 8) < .1) continue; const w = by(l, .07, .08, .16), q = face({ p: [], n: [], uv: [], i: [] }, [[-w, 0, .02], [w, 0, .02], [0, L, .01]]); if (!l) { m.push(put(merge(face(face(blankMesh(), [[-w, 0, 0], [0, 0, .05], [0, L, .01]]), [[0, 0, .05], [w, 0, 0], [0, L, .01]]), face(blankMesh(), [[w, 0, 0], [-w, 0, 0], [0, L, 0]])), { at: [sin(a) * .28, 1 + cos(a) * .28, 0], rot: [0, 0, -a] })); } else m.push(put(merge(q, flip(q)), { at: [sin(a) * .28, 1 + cos(a) * .28, 0], rot: [0, 0, -a] })); }
  if (l < 2) m.push(put(lathe([[.52, -.03], [.58, -.03], [.58, .04], [.52, .04], [.52, -.03]], by(l, 28, 14), { hard: 20 }), { rot: [PI / 2, 0, 0], at: [0, 1, 0] })); s.add(l > 1 ? merge(...m) : bent(merge(...m), .16, 6), 'gold', { tint: goldTint(5, .97) }); return s.shade({ reach: .3, dark: .5, ground: false }); });
const blankMesh = () => ({ p: [], n: [], uv: [], i: [] });
parts.sun_plain = levels(l => {      // a beaten dish with a rolled rim, dented; the poor had these
  const s = new Shape(), m = disc(l, by(l, [[0, -.12], [.5, -.09], [.9, 0], [.97, .05], [1, .03], [1, .08], [.93, .1], [.86, .04], [.5, -.05], [.2, -.06], [.18, -.02], [0, 0]], [[0, -.11], [.9, 0], [1, .06], [.86, .04], [0, -.06]], [[0, -.08], [1, .05], [0, -.04]]), by(l, 26, 13, 8)); s.add(l > 1 ? m : bent(m, .14, 9), 'gold', { tint: goldTint(6, .95) }); return s.shade({ reach: .4, dark: .45, ground: false }); });
// The heap, 18 m high and 40 across, nothing but suns, thrown on one another for as long as the city stood. A cleft runs into
// its southern side, roofed by the greatest of them leaning together: one walks 9 m in. Lamp there: [0, 1.6, 12].
// (its suns are cheap ones, a fan or a star with a raised middle; those that stand up show both faces)
const token = (kind, n, both) => { const m = blankMesh(), P = [], N = kind === 1 ? n * 2 : n; for (let i = 0; i < N; i++) { const a = -i / N * TAU, q = kind === 1 ? (i % 2 ? .62 : 1) : kind === 2 && i % 3 === 1 ? .78 : 1; P.push([sin(a) * q, cos(a) * q, kind === 0 ? .07 : 0]); } for (let i = 0; i < N; i++) { const a = P[i], b = P[(i + 1) % N]; face(m, [[0, 0, kind === 0 ? -.06 : .15], a, b]); if (both) face(m, [[0, 0, kind === 0 ? -.1 : 0], b, a]); } return m; };
parts.suns_heap = levels(l => {
  const s = new Shape(), H = 15.6, R = 20, cleft = (x, z) => z > 9 ? smooth(1.55, 3.1, abs(x)) : smooth(1.55, 3.1, hypot(x, z - 9 - 1.4)), high = (x, z) => { const a = atan2(x, z), edge = R * (1 + noise(sin(a) * 1.6, cos(a) * 1.6, 0, 111) * .16), k = clamp(1 - hypot(x, z) / edge); return H * Math.pow(sin(k * PI / 2), 1.32) * (1 + noise(x * .22, z * .22, 1, 112) * .26) * cleft(x, z); };
  const nu = by(l, 44, 22, 9), nv = by(l, 13, 7, 4), m = sheet((u, v) => { const a = -u * TAU, q = Math.pow(v, .85) * R * 1.06, x = sin(a) * q, z = cos(a) * q, h = high(x, z); return [x, h - (v === 1 || h < .15 ? .3 : 0), z]; }, nu, nv, { hard: 60 });
  s.add(boxUV(m), 'gold', { tint: (x, y, z) => mul3(goldTint(7)(x * .4, y * .4, z * .4), l > 1 ? 1.3 : 1 + noise(x * 1.4, y * 1.4, z * 1.4, 114) * .4) });
  const pile = new Shape(), n = by(l, 420, 150, 30), kinds = [0, 1, 2].map(k => [token(k, by(l, [11, 9, 13][k], [7, 6, 7][k], [6, 5, 6][k]), false), token(k, by(l, [11, 9, 13][k], [7, 6, 7][k], [6, 5, 6][k]), true)]);
  for (let i = 0; i < n; i++) { const a = i * 2.39996 + dice(i, 1) * .5, q = sqrt((i + .5) / n) * R * 1.04, x = sin(a) * q, z = cos(a) * q; if (cleft(x, z) < .97) continue;
    const y = high(x, z), k = lerp(1, 2.7, dice(i, 2) ** 2) * by(l, 1, 1.55, 3), e = .7, gx = (high(x + e, z) - high(x - e, z)) / 2 / e, gz = (high(x, z + e) - high(x, z - e)) / 2 / e, slope = atan2(hypot(gx, gz), 1), yaw = atan2(-gx, -gz), stand = dice(i, 3) < .13 && l < 2, lean = (dice(i, 4) - .4) * .8, tilt = stand ? -.3 - dice(i, 4) * .5 : -PI / 2 + slope + lean;
    pile.add(put(kinds[floor(dice(i, 7) * 3)][stand ? 1 : 0], { rot: [0, 0, dice(i, 6) * 6], scale: k }), 'gold', { rot: [tilt, yaw + (dice(i, 5) - .5) * 1.5, 0], at: [x, y + (stand ? k * .35 : k * (.1 + abs(lean) * .45) + .06), z], tint: goldTint(i % 5 + 5, 1.1 + dice(i, 8) ** 2 * .95) }); }
  // great ones that broke the outline, whole and finely made; and the roof of the cleft, pairs leaning brow to brow
  if (l < 2) { const [F, G] = [l, 1].map(q => [parts.sun_flame, parts.sun_spear, parts.sun_plain].map(f => f()[q]));
    for (const [x, z, k, w, r, yaw] of [[1.4, -1.2, 2.4, 0, -.16, .2], [-7.5, 4.2, 2.1, 1, -.5, -.6], [8.4, 5.6, 2.3, 0, -.62, .9], [-3.4, -9.5, 2.2, 0, -.5, 2.9], [11.5, -6, 2, 1, -.4, 2.1]]) s.join(G[w], { scale: k, rot: [r, yaw, r * .6], at: [x, high(x, z) - k * .45, z] });
    for (const [z, f, k, t, w] of [[18.4, -1, 2.9, .5, 0], [17.6, 1, 3, .56, 2], [14.6, -1, 3, .6, 2], [13.8, 1, 2.8, .52, 0], [10.8, -1, 3, .5, 1], [10.6, 1, 3, .58, 0]]) s.join(F[w], { scale: k, rot: [-t, f * -PI / 2 + PI, 0], at: [f * 2.55, -.35, z] }); }
  // (the small ones are shaded among themselves: against the mound they lie on, their hidden edges would blacken them)
  s.shade({ reach: 2, dark: .45, rays: by(l, 32, 28, 20) }); return s.join(pile.shade({ reach: 1.4, dark: .66, ground: false, rays: by(l, 28, 24, 16) }));
});

/* ================================================================ 8. the Brine Mirror */
// A table laid in the middle of a still pool; nine guests of salt; a tenth chair, drawn back. All of it stands on y = 0 and is
// put down .2 m into the brine. The table runs along z, its empty place at the southern end (+z). Candles: [0, 1.36, -2.6] and [0, 1.36, 2.2].
const crystal = (seed, base = [1.02, 1.01, 1]) => (x, y, z, nx, ny) => { const f = fbm(x * 2.2, y * 2.2, z * 2.2, seed), low = smooth(.55, .15, y); return mul3(mix3(base, [.8, .7, .62], smooth(.05, .45, f) * .55 + low * .3), ny < -.3 ? .85 : 1); };
parts.brine_table = levels(l => {
  const s = new Shape(), L = 5.4, W = .86, H = .8, nu = by(l, 54, 22, 6), hang = (z, f) => (.42 + noise(z * .9, f, 0, 122) * .16) , fold = (z, f, v) => (noise(z * 3.1, f * 3, 0, 123) * .1 + sin(z * 9 + f) * .03) * v;
  // the cloth, stiff as plaster: top, both long falls, both ends
  const top = sheet((u, v) => { const z = (u - .5) * 2 * L, x = (v - .5) * 2 * W; return [x, H + noise(x * 1.2, z * .6, 0, 121) * .025 - (l ? 0 : smooth(.75, 1, abs(x) / W) * .015), z]; }, nu, by(l, 6, 3, 1), { hard: 60 });
  s.add(boxUV(top), 'salt', { tint: crystal(3) });
  for (const f of [-1, 1]) { const fall = sheet((u, v) => { const z = (u - .5) * 2 * L * -f, d = hang(z, f) * v; return [f * (W + fold(z, f, v) + .02 * sin(v * PI)), H + noise(f * W * 1.2, z * .6, 0, 121) * .025 - (l ? 0 : .015) - d, z]; }, nu, by(l, 4, 2, 1), { hard: 60, double: true }); s.add(boxUV(fall), 'salt', { tint: crystal(4, [.97, .95, .92]) });
    const end = sheet((u, v) => { const x = (u - .5) * 2 * W * f, d = (.5 + noise(x * 2, f, 1, 124) * .14) * v; return [x, H - d, f * (L + (noise(x * 4, f, 0, 125) * .07 + .02) * v)]; }, by(l, 10, 5, 1), by(l, 4, 2, 1), { hard: 60, double: true }); s.add(boxUV(end), 'salt', { tint: crystal(4, [.97, .95, .92]) });
    // the hem has run and frozen: threads of salt down to the water
    if (l < 2) for (let i = 0, n = by(l, 34, 10); i < n; i++) { const z = lerp(-L, L, (i + dice(i, f + 2)) / n), d = hang(z, f), k = .1 + dice(i, f + 4) ** 2 * .45, x = f * (W + fold(z, f, 1)); s.add(lathe([[0, -k], [.014, -k * .5], [.035, .03]], by(l, 4, 3), { hard: 70 }), 'salt', { at: [x, H - d + .01, z], tint: crystal(5) }); } }
  for (const z of [-4.9, 0, 4.9]) s.add(box(1.2, H - .05, .3), 'salt', { at: [0, 0, z], tint: [.75, .73, .7] });
  if (l < 2) for (const x of [-1, 1]) for (const z of [-1, 1]) s.add(lathe([[.19, 0], [.12, .07], [.065, .2], [.055, .42], [.1, H - .04]], by(l, 7, 4), { hard: 40 }), 'salt', { at: [x * .8, 0, z * 5.36], tint: crystal(5) });   // where it ran down the corners longest, the salt has reached the ground
  if (l < 2) { // the last meal: plates, cups on stems, one great dish; the plate at the empty place is gold, and clean
    const plate = lathe([[.1, 0], [.17, .035], [.18, .045], [.12, .025], [0, .02]], by(l, 12, 7), { hard: 30 }), cup = lathe(by(l, [[.055, 0], [.05, .015], [.012, .03], [.012, .1], [.045, .13], [.06, .2], [.05, .2], [0, .14]], [[.055, 0], [.015, .05], [.06, .2], [0, .15]]), by(l, 8, 5), { hard: 30 });
    for (let i = 0; i < 4; i++) for (const f of [-1, 1]) { const z = -3.75 + i * 2.5; s.add(plate, 'salt', { at: [f * .56, H + .005, z], tint: crystal(6) }); if (dice(i, f + 7) < .8) s.add(put(cup, dice(i, f + 8) < .25 ? { rot: [PI / 2, dice(i) * 6, 0], at: [0, .05, 0] } : {}), dice(i, f + 9) < .3 ? 'verdigris' : 'salt', { at: [f * .5, H + .01, z - .32], tint: crystal(7) }); }
    s.add(plate, 'salt', { at: [0, H + .005, -5], tint: crystal(6) }); s.add(plate, 'gold', { at: [0, H + .01, 4.95], tint: [1.15, 1.1, 1] }); s.add(cup, 'gold', { at: [.3, H + .01, 4.8], tint: [1.15, 1.1, 1] });
    s.add(lathe([[.16, 0], [.12, .06], [.42, .16], [.46, .2], [.4, .2], [0, .1]], by(l, 16, 8), { hard: 30 }), 'verdigris', { at: [0, H, -.2], tint: bronze(56) }); for (let i = 0; i < by(l, 9, 0); i++) s.add(warp(box(.13, .12, .13, .03), (x, y, z) => [x + noise(x * 9, y * 9, i, 3) * .05, y, z]), 'salt', { at: [sin(i * 2.4) * .2, H + .13 + (i % 3) * .05, -.2 + cos(i * 2.4) * .2], rot: [i, i * 2, 0], tint: crystal(8) });
    for (const [z, h] of [[-2.6, .5], [2.2, .5], [.9, .34], [-1.5, .28]]) { s.add(lathe(by(l, [[.13, 0], [.12, .03], [.03, .06], [.03, h - .18], [.07, h - .16], [.045, h - .14], [.045, h], [0, h]], [[.13, 0], [.03, .06], [.04, h], [0, h]]), by(l, 8, 5), { hard: 30 }), 'salt', { at: [0, H, z], tint: crystal(9) }); if (h > .45) s.add(lathe([[.012, 0], [.026, .035], [0, .11]], 5), 'bone', { at: [0, H + h, z], tint: [1.8, 1.1, .5], glow: 1 }); } }
  return s.shade({ reach: .7, dark: .4 });
});
// A chair for a judge: a back five metres tall, five staves drawn together under a small sun. Its front is +z; the seat is at .47.
parts.brine_chair = levels(l => {
  const s = new Shape(), t = crystal(10), n = by(l, 5, 4, 3), k = by(l, 1, 1.2, 1.9), staves = by(l, 5, 5, 3);
  s.add(l ? box(.62, .07, .6) : warp(split(box(.62, .08, .6, .02), .2), (x, y, z) => [x + noise(x * 5, y, z * 5, 4) * .02, y + noise(x * 5, 1, z * 5, 5) * .02, z], 40), 'salt', { at: [0, .41, 0], tint: t });
  for (const x of [-1, 1]) for (const z of l > 1 ? [] : [-1, 1]) s.add(rod([[x * .27, .43, z * .25], [x * .29, .2, z * .27], [x * .27, 0, z * .29]], .034 * k, n), 'salt', { tint: t });
  for (let i = 0; i < staves; i++) { const u = staves > 1 ? i / (staves - 1) * 2 - 1 : 0, P = q => [u * lerp(.29, .07, q * q) + sin(q * PI) * u * .1, lerp(l > 1 ? 0 : .42, 4.72, q), -.29 - q * .3 + sin(q * 2.4) * .06, lerp(.034, .02, q) * k]; s.add(tube((l ? [0, .5, 1] : [0, .2, .4, .6, .8, 1]).map(P), n, { cap: false }), 'salt', { tint: t }); }
  s.add(put(lathe(l > 1 ? [[0, 0], [.24, .02], [0, .1]] : [[0, -.03], [.19, -.03], [.22, 0], [.19, .04], [.12, .035], [0, .07]], by(l, 14, 8, 5), { hard: 28 }), { rot: [PI / 2, 0, 0], at: [0, 4.92, -.56] }), 'gold', { tint: [1, .97, .92] });
  if (l < 2) for (let i = 0; i < by(l, 11, 7); i++) { const N = by(l, 11, 7), a = i / N * TAU; s.add(lathe([[.03, 0], [0, .17 + (i % 2) * .08]], 3), 'salt', { rot: [0, 0, -a], at: [sin(a) * .2, 4.92 + cos(a) * .2, -.56], tint: t }); }
  // salt has grown on it where the water stood, and hung threads from the seat
  if (!l) { for (let i = 0; i < 16; i++) { const a = dice(i, 1, 41) * TAU; s.add(lathe([[0, -.08 - dice(i, 2, 41) * .22], [.02, .02]], 3), 'salt', { at: [clamp(sin(a) * .42, -.3, .3), .43, clamp(cos(a) * .42, -.29, .29)], tint: t }); } for (let i = 0; i < 12; i++) { const u = floor(dice(i, 3, 41) * 5) / 2 - 1, y = .5 + dice(i, 4, 41) ** 2 * 2.6, q = (y - .42) / 4.3, r = .035 + dice(i, 5, 41) * .05; s.add(lathe([[0, -r * 1.6], [r, 0], [r * .5, r * .8], [0, r]], 4), 'salt', { at: [u * lerp(.29, .07, q * q) + sin(q * PI) * u * .1, y, -.29 - q * .3 + sin(q * 2.4) * .06], tint: t }); } }
  return s.shade({ reach: .5, dark: .45 });
});
// The guests sit on such a chair (same place, same turn): grown-up people once, robed, the salt has eaten what made each one
// somebody. a: bowed over joined hands. b: lifts a cup toward the one opposite. c: head thrown back, mouth open to the sky.
const guest = pose => levels(l => {
  const s = new Shape(), both = f => [f(1), f(-1)], L = S.limb;
  const lean = { a: .16, b: .02, c: -.09 }[pose], neck = [0, 1.13, .02 + lean * .7], head = { a: [0, 1.27, .2], b: [.015, 1.36, .07], c: [-.02, 1.33, -.12] }[pose], pitch = { a: .75, b: .05, c: -.85 }[pose];
  const torso = S.blend(.09, L([0, .6, -.06], [0, .84, -.03 + lean * .4], .165, .17), L([0, .84, -.03 + lean * .4], [0, 1.03, lean * .62], .17, .15), L([-.165, 1.06, lean * .66], [.165, 1.06, lean * .66], .085), ...both(f => S.ellipsoid([.11, .09, .12], [f * .09, 1, .05 + lean * .62])));
  const lap = S.blend(.1, ...both(f => L([f * .1, .58, -.05], [f * .15, .575, .4], .115, .085)), ...both(f => L([f * .15, .57, .4], [f * .16, .05, .42], .085, .07)), S.ellipsoid([.25, .13, .22], [0, .55, -.05]), ...both(f => L([f * .17, .05, .4], [f * .19, .04, .58], .06, .04)));
  // the robe between the knees and down to the feet, pleated
  const robe = (x, y, z) => { const w = lerp(.3, .24, clamp(y / .55)), d = max(abs(x) - w, abs(z - .17) - .3, y - .56) - .02, p = abs(sin(x * 30 + noise(x * 4, y * 2, z * 3, 7) * 3)) * .02 * smooth(.56, .3, y); return d + p; };
  const hand = (p, f) => S.blend(.02, S.ellipsoid([.04, .022, .065], p), ...[-.024, -.008, .008, .024].map(q => L([p[0] + q, p[1], p[2] + .05], [p[0] + q * 1.3, p[1] - .012, p[2] + .115], .0105, .008)));
  const sh = f => [f * .2, 1.03, lean * .66], arms = { a: both(f => S.blend(.03, L(sh(f), [f * .27, .8, .22], .066, .052), L([f * .27, .8, .22], [f * .045, .96, .44], .05, .03), S.ellipsoid([.03, .075, .05], [f * .025, 1.02, .46]))),
    b: [S.blend(.03, L(sh(1), [.31, .98, .27], .066, .052), L([.31, .98, .27], [.2, 1.27, .47], .05, .03), S.sphere(.045, [.19, 1.31, .48])), S.blend(.03, L(sh(-1), [-.29, .8, .16], .066, .052), L([-.29, .8, .16], [-.17, .845, .44], .05, .03), hand([-.16, .85, .47], -1))],
    c: both(f => S.blend(.03, L(sh(f), [f * .31, .8, .1], .066, .052), L([f * .31, .8, .1], [f * .24, .86, .42], .05, .03), hand([f * .24, .86, .46], f))) }[pose];
  const sleeves = { a: both(f => L([f * .2, .85, .28], [f * .16, .72, .3], .06, .02)), b: [L([.27, 1.02, .34], [.26, .82, .32], .06, .015), L([-.24, .82, .3], [-.25, .7, .28], .055, .02)], c: both(f => L([f * .28, .82, .25], [f * .3, .66, .22], .055, .015)) }[pose];
  const face = S.move(S.carve(.02, S.blend(.025, S.ellipsoid([.088, .118, .105], [0, .02, 0]), S.ellipsoid([.062, .06, .07], [0, -.075, .035]), L([0, .03, .09], [0, -.022, .118], .014, .02), S.ellipsoid([.07, .02, .03], [0, .045, .083])), ...both(f => S.ellipsoid([.027, .021, .03], [f * .036, .018, .1])), S.ellipsoid(pose === 'c' ? [.026, .034, .04] : [.026, .007, .02], [0, -.075, .1])), head, 0, pitch, pose === 'b' ? .08 : 0);
  // a veil or hair, long grown one with the back
  const veil = S.blend(.05, S.move(S.cut(S.ellipsoid([.112, .135, .125], [0, .035, -.02]), S.box([.2, .2, .2], [0, -.09, .22])), head, 0, pitch), L([head[0], head[1] - .02, head[2] - .1], [0, 1, lean * .5 - .1], .085, .1), L([0, 1, lean * .5 - .1], [0, .66, -.14], .11, .1));
  const f = S.blend(.035, torso, lap, robe, L([0, 1.05, lean * .68], [head[0], head[1] - .08, head[2] - .02], .058, .052), ...arms, ...sleeves, veil, face), keep = (x, y, z) => smooth(.13, .22, hypot(x - head[0], y - head[1], z - head[2] - .05));
  const g = (x, y, z) => { const d = f(x, y, z); if (abs(d) > .09) return d; const up = noise(x * 6, y * 6, z * 6, 131), k = keep(x, y, z); return d - max(0, up) * .03 * k + noise(x * 26, y * 26, z * 26, 132) * .006 * (.4 + k) - abs(sin(atan2(x, z) * 9 + y * 6)) * .008 * k * smooth(1.05, .7, y); };
  s.add(carve(g, [-.46, -.03, -.42], [.46, 1.6, .74], by(l, .021, .038, .085), by(l, 2150, 620, 110), { floor: true, error: by(l, .02, .05, .3), hard: by(l, 48, 58, 75) }), 'salt', { tint: (x, y, z, nx, ny, nz) => { const c = crystal(11, [1.04, 1.03, 1.02])(x, y, z, nx, ny), e = hypot(x - head[0], y - head[1], z - head[2]); return mul3(c, e < .16 && f(x + nx * .03, y + ny * .03, z + nz * .03) < .012 ? .5 : 1); } });
  if (l < 2) { if (pose === 'b') s.add(lathe([[.045, 0], [.012, .025], [.012, .09], [.045, .12], [.06, .2], [.05, .2], [0, .14]], by(l, 8, 5), { hard: 30 }), 'gold', { at: [.19, 1.3, .485], rot: [.12, 0, .1] }); for (let i = 0; i < by(l, 22, 6); i++) { const f2 = dice(i, 1, 51) < .5 ? 1 : -1, k = .06 + dice(i, 2, 51) ** 2 * .22, [x, y, z] = i % 3 ? [f2 * lerp(.05, .28, dice(i, 3, 51)), .52, lerp(-.2, .46, dice(i, 4, 51))] : [f2 * .28, .78, lerp(.05, .3, dice(i, 4, 51))]; s.add(lathe([[0, -k], [.012, 0]], 3), 'salt', { at: [x, y, z], tint: crystal(5) }); } }
  return s.shade({ reach: .5, dark: .3 });
});
parts.brine_guest_a = guest('a'); parts.brine_guest_b = guest('b'); parts.brine_guest_c = guest('c');
// The shore: a length of upheaved crust that belongs on a ring of 46 m round the origin of the pool; its own middle is at the
// ring (12 m along x, hollow side toward -z). Twenty-four make the whole ring.
parts.brine_crust = levels(l => {
  const s = new Shape(), R = 46, a1 = PI / 24, seedy = sheet((u, v) => { const a = (u * 2 - 1) * a1 * 1.02, w = v * 2 - 1, r = R + w * 2.9 + noise(u * 5, 1, 0, 141) * .7, h = .34 * (1 - w * w) * (1 + noise(u * 9, v * 4, 0, 142) * .8) - .05; return [sin(a) * r, h, cos(a) * r - R]; }, by(l, 20, 10, 4), by(l, 6, 4, 2), { hard: 34 });
  s.add(flip(boxUV(seedy)), 'salt', { tint: saltTint(12) });
  if (l < 2) for (let i = 0, n = by(l, 26, 9); i < n; i++) { const a = (dice(i, 1, 61) * 2 - 1) * a1, r = R + (dice(i, 2, 61) - .55) * 3.6, k = .5 + dice(i, 3, 61) ** 2 * 1.5, N = 5 + floor(dice(i, 4, 61) * 2), P = Array.from({ length: N }, (_, j) => { const g = j / N * TAU, q = k * (.75 + dice(i, j, 62) * .4); return [cos(g) * q, sin(g) * q]; }); s.add(extrude(P, .11 + k * .05), 'salt', { at: [sin(a) * r, .1 + k * .28, cos(a) * r - R], rot: [-PI / 2 + (dice(i, 5, 61) < .5 ? 1 : -1) * (.35 + dice(i, 6, 61) * .55), dice(i, 7, 61) * 6, 0], tint: mul3([1.06, 1.05, 1.02], .85 + dice(i, 8, 61) * .2) }); }
  return s.shade({ reach: .8, dark: .45 });
});

/* ================================================================ 9. the Flagship */
// A ship of war, 58 m, black with tar, standing on her keel in the salt. Her bow is +z, her stern -z. Shores hold her up. A hole
// goes right through her hold from flank to flank (z -4.2 to 2.4): one walks in at one side and out at the other. The
// stair up her side is only to be seen. Lamps: [0, 3, 6.5] and [-1.5, 2.6, -8] in the hold, [0, 19.8, -29.2] the lantern over her stern.
const FS = { z0: -27, z1: 31, deck: 5, hold: [-11, 9], hole: [-4.2, 2.4] };
const fsRail = t => lerp(11.8, 12.4, abs(t - .45) * 2) + smooth(.34, .02, t) * 6 + smooth(.72, 1, t) * 2.6, FSK = -.55;
// half her breadth at station t (0 stern, 1 bow) and at v (0 keel .. 1 rail)
const fsHalf = (t, v) => {
  const full = lerp(.62, .5, 0), aft = 1 - Math.pow(clamp((.42 - t) / .42), lerp(1.5, 3.4, smooth(.12, .6, v))) * lerp(1, .3, smooth(.18, .62, v)), fore = 1 - Math.pow(clamp((t - .58) / .42), lerp(1.7, 3.3, smooth(.05, .8, v)));
  const m = v < .46 ? Math.pow(sin(v / .46 * PI / 2), .74) : 1 - .25 * Math.pow((v - .46) / .54, 1.5); return max(.16, 7.7 * m * max(0, aft) * max(0, fore) * (full ? 1 : 1)); };
const fsAt = (t, v, off = 0) => { const y = lerp(FSK, fsRail(t), v), z = lerp(FS.z0, FS.z1, t) + (t > .9 ? (t - .9) * 10 * v * 3.4 : 0) - (t < .1 ? (.1 - t) * 10 * v * 2.2 : 0); return [fsHalf(t, v) + off, y, z]; };
const fsT = z => (z - FS.z0) / (FS.z1 - FS.z0);
parts.flagship_hull = levels(l => {
  const s = new Shape(), nt = by(l, 46, 24, 11), vs = by(l, [0, .05, .11, .18, .26, .34, .42, .5, .6, .7, .8, .9, 1], [0, .11, .22, .34, .46, .7, 1], [0, .22, .46, 1]), out = blank(), inn = blank(), low = 4.9;
  const ts = [...new Set([...steps(0, 1, nt), ...(l < 2 ? [FS.hole[0], FS.hole[1], ...FS.hold].map(fsT) : [])])].sort((a, b) => a - b).filter((t, i, A) => !i || t - A[i - 1] > .004);
  const torn = (z, y) => l < 2 && z > FS.hole[0] - .01 && z < FS.hole[1] + .01 && y < low - .6;   // (the hole is as high as her orlop deck)
  const salted = (x, y, z, nx, ny) => { const f = fbm(x * .5, y * .4, z * .5, 171); let c = mix3([1.05, 1, .95], [1.7, 1.62, 1.5], smooth(.0, .45, f) * .5); c = mix3(c, [2.3, 2.25, 2.15], smooth(5.4, 1.2, y + noise(x * .4, 0, z * .5, 172) * 2.2) * .55 + smooth(.4, .9, ny) * .4); return mul3(c, 1 - smooth(.1, .5, noise(z * 1.6, y * .12, x > 0 ? 1 : 5, 173)) * .35); };
  const strakes = (m, a, b, c, d, f, k) => quad(m, f > 0 ? [a, b, c, d] : [b, a, d, c], k, [0, 1, 0]);
  for (let i = 0; i + 1 < ts.length; i++) for (let j = 0; j + 1 < vs.length; j++) for (const f of [1, -1]) {
    const [t0, t1, v0, v1] = [ts[i], ts[i + 1], vs[j], vs[j + 1]], g = (t, v, o = 0) => { const p = fsAt(t, v, o); return [p[0] * f, p[1], p[2]]; }, zm = lerp(FS.z0, FS.z1, (t0 + t1) / 2), ym = g((t0 + t1) / 2, (v0 + v1) / 2)[1], k = .92 + dice(i >> 1, j, f + 5) * .14;
    if (torn(zm, ym)) continue; strakes(out, g(t1, v0), g(t0, v0), g(t0, v1), g(t1, v1), f, k);
    if (l < 2 && zm > FS.hold[0] && zm < FS.hold[1] && ym < low + .4) strakes(inn, g(t0, v0, -.34), g(t1, v0, -.34), g(t1, v1, -.34), g(t0, v1, -.34), f, k);
    // the thickness of her planks shows all round the hole
    if (l < 2) { const beside = d => torn(lerp(FS.z0, FS.z1, (ts[clamp(i + d, 0, ts.length - 2)] + ts[clamp(i + d, 0, ts.length - 2) + 1]) / 2), ym); if (beside(1)) strakes(out, g(t1, v0, -.34), g(t1, v0), g(t1, v1), g(t1, v1, -.34), f, .8); if (beside(-1)) strakes(out, g(t0, v0), g(t0, v0, -.34), g(t0, v1, -.34), g(t0, v1), f, .8); const under = j > 0 && torn(zm, g((t0 + t1) / 2, (vs[j - 1] + v0) / 2)[1]); if (under) strakes(out, g(t1, v0, -.34), g(t0, v0, -.34), g(t0, v0), g(t1, v0), f, .7); }
  }
  s.add(normals(out, 32), 'hull', { tint: salted }); if (inn.i.length) s.add(normals(inn, 32), 'hull', { tint: mul3([1.15, 1.05, .95], 1) });
  // keel, stem and rudder; the flat of her stern
  s.add(box(.55, 1.1, 54), 'hull', { at: [0, FSK - .75, 1], tint: salted }); { const stem = l > 1 ? [0, 1] : [0, .15, .35, .6, .85, 1]; s.add(tube(stem.map(v => { const p = fsAt(1, v); return [0, p[1], p[2] + .1, .42]; }), by(l, 5, 4, 3), { cap: false }), 'hull', { tint: salted }); if (l < 2) s.add(tube([[0, .2, FS.z0 - .3, .3], [0, 8.6, FS.z0 - 1.6, .24]], 4), 'hull', { tint: salted }); if (l < 2) s.add(box(.24, 7.6, 1.9), 'hull', { at: [0, .1, FS.z0 - 1.3], rot: [-.1, .16, 0], tint: salted }); }
  { const m = blank(); for (let j = 0; j + 1 < vs.length; j++) { const a = fsAt(0, vs[j]), b = fsAt(0, vs[j + 1]); quad(m, [[a[0], a[1], a[2]], [-a[0], a[1], a[2]], [-b[0], b[1], b[2]], [b[0], b[1], b[2]]], .92, [0, 1, 0]); } s.add(m, 'hull', { tint: salted }); }
  // decks: her weather deck two steps under the rail, the deck over the hold, bulkheads fore and aft of it
  { const m = blank(), T = by(l, steps(0, 1, 14), steps(0, 1, 8), ts), y = t => fsRail(t) - (l > 1 ? 0 : 1.15); for (let i = 0; i + 1 < T.length; i++) { const a = T[i], b = T[i + 1], va = clamp((y(a) - FSK) / (fsRail(a) - FSK)), vb = clamp((y(b) - FSK) / (fsRail(b) - FSK)), A = fsAt(a, va, l > 1 ? 0 : -.05), B = fsAt(b, vb, l > 1 ? 0 : -.05); quad(m, [[-A[0], A[1], A[2]], [A[0], A[1], A[2]], [B[0], B[1], B[2]], [-B[0], B[1], B[2]]].reverse(), .9, [1, 0, 0]); }
    if (l < 2) { const [h0, h1] = FS.hold; for (let i = 0, n = 5; i < n; i++) { const z0 = lerp(h0, h1, i / n), z1 = lerp(h0, h1, (i + 1) / n), w = z => fsAt(fsT(z), (low + .3 - FSK) / (fsRail(fsT(z)) - FSK), -.08)[0]; quad(m, [[-w(z0), low + .2, z0], [w(z0), low + .2, z0], [w(z1), low + .2, z1], [-w(z1), low + .2, z1]], .55, [1, 0, 0]); quad(m, [[-w(z0), low + .5, z0], [w(z0), low + .5, z0], [w(z1), low + .5, z1], [-w(z1), low + .5, z1]].reverse(), .55, [1, 0, 0]); }
      for (const [z, f] of [[h0, 1], [h1, -1]]) { const t = fsT(z), Y = [0, 1.6, 3.2, low + .5]; for (let j = 0; j < 3; j++) { const a = fsAt(t, (max(Y[j], .05) - FSK) / (fsRail(t) - FSK), -.08)[0], b = fsAt(t, (Y[j + 1] - FSK) / (fsRail(t) - FSK), -.08)[0], P = [[-a, Y[j], z], [a, Y[j], z], [b, Y[j + 1], z], [-b, Y[j + 1], z]]; quad(m, f > 0 ? P : P.reverse(), .8, [0, 1, 0]); } } }
    s.add(m, 'planks', { tint: (x, y, z, nx, ny) => ny > .5 && y > 8 ? [1.25, 1.2, 1.1] : [.62, .56, .5] }); }
  if (l < 2) { // her frames, bare in the hold; those the hole tore hang down from the deck like broken ribs
    for (let i = 0; i < by(l, 15, 7); i++) { const z = lerp(FS.hold[0] + .7, FS.hold[1] - .7, i / by(l, 14, 6)), t = fsT(z), inHole = z > FS.hole[0] - .1 && z < FS.hole[1] + .1, Y = inHole ? [low - .9 - dice(i, 1, 81) * 1.3, low + .3] : [.05, 1, 2.2, 3.6, low + .3]; for (const f of [-1, 1]) s.add(tube(Y.map((y, q) => { const p = fsAt(t, (y - FSK) / (fsRail(t) - FSK), -.42); return [p[0] * f, y, z, inHole && !q ? .05 : .19]; }), 4), 'planks', { tint: [.75, .68, .6] }); s.add(box(9, .3, .34), 'planks', { at: [0, low - .1, z], tint: [.6, .54, .48] }); }
    // wales: three heavy belts along her side; a cap on the rail
    const T = steps(.015, .985, by(l, 34, 12)); for (const [v, w, o] of by(l, [[.44, .5, .16], [.6, .4, .14], [.79, .34, .13], [.985, .32, .16]], [[.44, .6, .16], [.985, .5, .16]])) for (const f of [-1, 1]) { const m = blank(); for (let i = 0; i + 1 < T.length; i++) { const g = (t, dy, off) => { const H = fsRail(t) - FSK, p = fsAt(t, min(1, v + dy / H), off); return [p[0] * f, p[1], p[2]]; }; const [a, b] = [T[i], T[i + 1]]; strakes(m, g(b, 0, o), g(a, 0, o), g(a, w, o), g(b, w, o), f, .95); strakes(m, g(b, w, o), g(a, w, o), g(a, w, -.12), g(b, w, -.12), f, 1.1); strakes(m, g(b, 0, -.05), g(a, 0, -.05), g(a, 0, o), g(b, 0, o), f, .7); if (v > .95) strakes(m, g(a, 0, -.14), g(b, 0, -.14), g(b, w, -.14), g(a, w, -.14), f, .7); } s.add(normals(m, 30), 'hull', { tint: v > .95 ? mul3(IVORY, 2) : (x, y, z, nx, ny) => mul3(salted(x, y, z, nx, ny), .9) }); }
    // two rows of ports, their lids up, most of them; behind some a gun still looks out
    for (const [v, n, a0, a1] of [[.525, 12, .2, .84], [.7, 13, .14, .88]]) for (let i = 0; i < n; i++) for (const f of [-1, 1]) { if (l && i % 2) continue; const t = lerp(a0, a1, (i + .5) / n), p = fsAt(t, v), q = fsAt(t + .01, v), yaw = atan2((q[0] - p[0]) * f, q[2] - p[2]), M = m => put(m, { rot: [0, yaw + f * PI / 2, 0], at: [p[0] * f, p[1], p[2]] }); s.add(M(put(box(1, .95, .3), { at: [0, -.1, -.08] })), 'hull', { tint: [.12, .11, .11] }); if (l) continue; for (const x of [-.56, .56]) s.add(M(put(box(.13, 1.1, .2), { at: [x, -.18, .06] })), 'hull', { tint: salted }); if (dice(i, n, f + 9) < .82) s.add(M(put(box(1.05, .1, .95), { at: [0, .92, .5], rot: [-.35 - dice(i, f + 3) * .3, 0, 0] })), 'hull', { tint: [2.1, 1, .85] }); if (dice(i, n, f + 12) < .3) s.add(M(put(lathe([[.17, 0], [.13, 1.1], [.19, 1.15], [.19, 1.25], [.09, 1.26], [.08, 1]], 7), { rot: [PI / 2 - .05, 0, 0], at: [0, .3, -.1] })), 'iron', { tint: rust(18, [.6, .56, .54]) }); }
    // the stern: three rows of windows under gold ledges, a balcony, and over them her sun
    const B = v => fsAt(0, v), lean = atan2(B(1)[2] - B(.5)[2], B(1)[1] - B(.5)[1]); for (const [v, n, h] of by(l, [[.52, 5, 1.15], [.66, 6, 1.35], [.8, 5, 1.1]], [[.52, 3, 1.15], [.66, 3, 1.35]])) { const [w, y, z] = B(v); s.add(box(w * 2 + .5, .22, .7), 'gold', { at: [0, y - .3, z - .2], tint: [.95, .88, .8] }); for (let i = 0; i < n; i++) { const x = ((i + .5) / n * 2 - 1) * (w - .35), lit = dice(i, n, 91) < .35; s.add(put(box(w * 1.36 / n, h, .1), { rot: [lean, 0, 0], at: [x, y, z - .03] }), 'bone', { tint: lit ? [1.5, .85, .4] : [.16, .15, .15], glow: lit ? .35 : 0 }); if (!l) for (const e of [-1, 1]) s.add(put(box(.14, h + .1, .3), { rot: [lean, 0, 0], at: [x + e * w * .76 / n, y - .05, z - .06] }), 'gold', { tint: [.9, .82, .75] }); } }
    { const [w, y, z] = B(.93); s.join(parts.sun_flame()[by(l, 0, 1)], { scale: 1.75, rot: [lean, PI, .1], at: [0, y - 1.3, z - .15] }); s.add(box(w * 2 + .7, .3, 1), 'gold', { at: [0, B(1)[1] - .1, B(1)[2]], tint: [.95, .88, .8] }); if (!l) for (let i = 0; i < 13; i++) s.add(rod([[(i / 12 * 2 - 1) * B(.66)[0], B(.66)[1] - .2, B(.66)[2] - .9], [(i / 12 * 2 - 1) * B(.66)[0], B(.66)[1] + .6, B(.66)[2] - .95]], .05, 3), 'gold', { tint: [.9, .82, .75] }); s.add(box(B(.66)[0] * 2, .12, .2), 'gold', { at: [0, B(.66)[1] + .6, B(.66)[2] - .95], tint: [.9, .82, .75] }); s.add(box(B(.66)[0] * 2 + .2, .16, 1), 'hull', { at: [0, B(.66)[1] - .32, B(.66)[2] - .55], tint: salted }); }
    // at the bow the same sun, cut in the round, thrust out over a broken spar
    { const p = fsAt(1, 1); s.join(parts.sun_spear()[by(l, 0, 1)], { scale: 1.6, rot: [-.35, 0, .1], at: [0, p[1] - 3.6, p[2] + 1.6] }); s.add(tube([[0, p[1] - 1, p[2] - 2, .42], [0, p[1] + 1.3, p[2] + 4.2, .33], [.1, p[1] + 1.8, p[2] + 5.6, .2]], by(l, 8, 5)), 'planks', { tint: [1.5, 1.42, 1.3] }); }
    // salt has drifted into the hold's corners and along her southern side; some of her cargo
    for (const [x, z, a, w, h] of [[0, 8.95, PI, 3.1, .8], [.3, -10.95, 0, 2.6, .7]]) s.add(put(drift(w, h, 1.7, 90 + x, by(l, 8, 5), by(l, 4, 2)), { rot: [0, a, 0], at: [x, 0, z] }), 'salt', { tint: saltTint(13) }); for (const [x, z, k] of by(l, [[-.25, 8.35, 1], [-1.15, 8.2, .92], [-.8, -10.1, 1], [.15, -10.35, .95], [-.36, -10.2, .9]], [])) s.add(lathe([[0, 0], [.34, 0], [.42, .3], [.44, .5], [.42, .7], [.34, 1], [.3, .97], [0, .95]], 9, { hard: 30 }), 'planks', { at: [x, k === .9 && x < 0 ? 1 : 0, z], scale: k, tint: [.9, .82, .72] }); }
  seaLamp(s, l, [0, 18.9, -29.2], 2.4);
  return s.shade({ reach: 3.2, dark: .4, rays: by(l, 40, 32, 24) });
});
// What stands above her and climbs her: three poles that were masts, no two at one angle; slack ropes; the stair on her
// western flank (x < 0), two flights on trestles. The same place and turn as the hull.
parts.flagship_rig = levels(l => {
  const s = new Shape(), pole = [1.55, 1.45, 1.3], n = by(l, 9, 6, 4), M = [[13.5, 33, .06, .05, .5], [-1, 38, -.035, -.03, .55], [-17.5, 27, -.13, .045, .42]];
  for (const [z, h, lx, lz, r] of M) { const y0 = 10, P = q => [lz * -q * (h - y0) * 1 + noise(q * 2, z, 0, 181) * .12, y0 + q * (h - y0), z + lx * q * (h - y0), lerp(r, r * .45, q)]; s.add(tube(by(l, [0, .2, .4, .6, .8, .97, 1], [0, .5, 1], [0, 1]).map((q, i, A) => { const p = P(q); return i === A.length - 1 && l < 2 ? [p[0] + .1, p[1] + .6, p[2], .06] : p; }), n), 'planks', { tint: (x, y, w) => mul3(pole, .85 + noise(x, y * .5, w, 182) * .25) });
    if (l < 2) { for (const q of by(l, [.12, .33, .55, .74], [.3, .7])) { const p = P(q), a = P(q + .02); s.add(put(lathe([[p[3] + .03, 0], [p[3] + .07, .04], [p[3] + .07, .26], [p[3] + .03, .3]], n), { at: [p[0], p[1], p[2]], rot: [lx, 0, lz] }), 'iron', { tint: rust(19) }); }
      // stays that nobody has hauled tight again
      const top = P(.9); for (const [x, dz, sag] of by(l, [[-6.2, -4, 1.6], [6.2, -3, 2.2], [6.1, 3.4, 1.4]], [[6.2, -3, 2]])) { const t = fsT(clamp(z + dz, -24, 26)), e = [x / 6.2 * fsHalf(t, 1), fsRail(t), z + dz]; s.add(rod(Array.from({ length: by(l, 8, 4) }, (_, i) => { const q = i / by(l, 7, 3); return [lerp(top[0], e[0], q), lerp(top[1], e[1], q) - sin(q * PI) * sag, lerp(top[2], e[2], q)]; }), by(l, .045, .07), 3), 'straw', { tint: [.8, .72, .62] }); } } }
  if (l < 2) { // the stair: from the ground at z = -5 aft to a landing, then on to the rail at z = -21
    const X = -12.6, legs = [[-5.6, 0, -13, 6.6], [-14.6, 6.6, -21.4, 12.4]], wood = (x, y, z) => mul3([1.35, 1.24, 1.08], .85 + noise(x * 3, y * 3, z * 3, 183) * .3);
    for (const [z0, y0, z1, y1] of legs) { const N = by(l, 20, 7); for (const f of [-1, 1]) s.add(rod([[X + f * .8, y0 + .05, z0], [X + f * .8, y1, z1]], .13, 4, true), 'planks', { tint: wood }); for (let i = 0; i < N; i++) { if (dice(i, round(y0), 3) < .08) continue; const q = (i + .6) / N; s.add(box(1.7, .07, by(l, .32, .7)), 'planks', { at: [X, lerp(y0, y1, q), lerp(z0, z1, q)], rot: [0, 0, (dice(i, 4) - .5) * .06], tint: wood }); } if (!l) s.add(rod([[X - .85, y0 + 1, z0], [X - .85, y1 + 1, z1]], .05, 4), 'planks', { tint: wood }); }
    s.add(box(2.5, .12, 2), 'planks', { at: [X + .3, 6.55, -13.8], tint: wood }); s.add(box(7.4, .14, 1.7), 'planks', { at: [X + 2.8, 12.5, -22.2], tint: wood }); for (const z of [-21.5, -22.9]) s.add(rod([[X + 6, 9.2, z], [X + 1.6, 12.5, z]], .1, 4), 'planks', { tint: wood }); for (const [x, z, h] of [[X - .8, -13, 6.6], [X + .9, -14.6, 6.6], [X - .8, -21.6, 12.3], [X - .8, -22.9, 12.3], [X - .8, -9.3, 3.2]]) s.add(rod([[x - .25, 0, z], [x, h, z]], .13, by(l, 6, 4), true), 'planks', { tint: wood }); }
  return s.shade({ reach: 1.4, dark: .45, rays: by(l, 28, 24, 16) });
});
// A shore: a trunk that leans from its foot (the origin) to where it meets the hull, 8.5 m up and 4 m in (toward -z).
parts.flagship_shore = levels(l => {
  const s = new Shape(), t = (x, y, z) => mul3([1.3, 1.22, 1.1], .8 + noise(x * 2, y * .7, z * 2, 184) * .3 + smooth(1, 0, y) * .25), P = [[0, 0, .1, .21], [.03, 2.6, -1.15, .2], [-.03, 5.6, -2.6, .175], [0, 8.55, -4, .15]];
  s.add(tube(l ? [P[0], P[3]] : P, by(l, 8, 5, 3)), 'planks', { tint: t }); if (l < 2) { s.add(box(1.1, .16, .8, l ? 0 : .02), 'planks', { at: [0, 0, .12], rot: [0, .08, 0], tint: t }); s.add(extrude([[-.3, 0], [.42, 0], [-.3, .3]], .24), 'planks', { at: [0, .15, .42], rot: [0, -PI / 2, 0], tint: t }); }
  if (!l) { s.add(put(lathe([[.2, -.1], [.235, -.1], [.235, .1], [.2, .1]], 8), { rot: [-.45, 0, 0], at: [0, 8, -3.74] }), 'iron', { tint: rust(4) }); s.add(warp(lathe([[.6, 0], [.42, .22], [0, .34]], 7), (x, y, z) => [x + noise(x * 3, y, z * 3, 1) * .1, y, z]), 'salt', { at: [0, 0, -.15], tint: saltTint(3) }); } return s.shade({ reach: .8, dark: .5 });
});

/* ================================================================ 10. the Unfinished Idol */
// A face 30 m high in a cut cliff. One half is finished and smooth; the other still stands in the blocks it was roughed out
// in. The eyes are two blank swellings: they were to be opened last. Front +z (turned to the sun). Trenches a man wide part the
// head from the cliff, and under the chin a gallery runs from one to the other (x -11 to 11, z -3.4 to -.9, 2.6 m high).
const L3 = S.limb, two = f => [f(1), f(-1)];
const idolFace = S.carve(.5, S.blend(1.3,
    S.ellipsoid([9.7, 14.4, 9.2], [0, 19.6, -1.6]), S.ellipsoid([7.4, 8.2, 7.6], [0, 11.2, -.6]), S.ellipsoid([2.7, 2.2, 2.2], [0, 5.7, 5]),
    ...two(f => S.ellipsoid([3.3, 3, 2.5], [f * 4.2, 17, 3.7])),
    ...two(f => L3([f * 1.4, 23.4, 7.3], [f * 5, 24, 6], .85, .8)), ...two(f => L3([f * 5, 24, 6], [f * 8, 22.6, 2.6], .8, .5)),
    L3([0, 24, 7.2], [0, 16.2, 10.1], .95, 1.3), S.ellipsoid([1.45, 1.25, 1.5], [0, 15.7, 9.9]), ...two(f => S.ellipsoid([1.05, .95, 1.25], [f * 1.5, 15.3, 8.7]))),
  ...two(f => S.ellipsoid([3.1, 2, 1.7], [f * 4.3, 21, 8.2])));
const idolParts = S.blend(.45, idolFace,
  // lids: one smooth swelling each, no slit in it
  ...two(f => S.ellipsoid([3.05, 1.6, 1.65], [f * 4.2, 20.7, 5.45])),
  L3([-2.9, 11.9, 6.6], [-.7, 12.75, 7.9], .42, .72), L3([2.9, 11.9, 6.6], [.7, 12.75, 7.9], .42, .72), L3([-.7, 12.75, 7.9], [.7, 12.75, 7.9], .6), L3([-2.6, 11.7, 6.5], [0, 10.9, 7.75], .4, 1), L3([2.6, 11.7, 6.5], [0, 10.9, 7.75], .4, 1));
const mouth = S.blend(.1, L3([-3.3, 11.95, 7.1], [-.9, 11.85, 8.9], .12, .14), L3([3.3, 11.95, 7.1], [.9, 11.85, 8.9], .12, .14), L3([-.9, 11.85, 8.9], [.9, 11.85, 8.9], .15));
const smoothHalf = S.carve(.25, idolParts, mouth, ...two(f => S.ellipsoid([.5, .42, .8], [f * .75, 14.75, 9.5])), L3([0, 14.4, 9.3], [0, 13.6, 8.8], .22));
// what is left to cut away: the same face, a pace thicker, in steps as the masons take a block down
const stepped = (x, y, z) => { const q = 2.4, h = 2.1, j = floor(y / h), o = (j & 1) * .5; return smoothHalf((floor(x / q + o) + .5 - o) * q, (j + .5) * h, (floor(z / 1.5) + .5) * 1.5) - 1.1; };
const border = (x, y) => x - 1.1 - noise(y * .16, 1, 0, 151) * 4.5 - (floor(y / 2.1) % 2 ? .5 : 0) + smooth(26, 33, y) * 9 + smooth(9, 3, y) * 7;   // > 0: still rough
// where a line drawn on the finished half lies
const onFace = (x, y) => { let z = 13; for (let k = 0; k < 60; k++) { const d = smoothHalf(x, y, z); if (d < .01) break; z -= d * .7; } return [x, y, z]; };
parts.wonder_idol_face = levels(l => {
  const s = new Shape(), gallery = S.box([14, 1.32, 1.25], [0, 1.28, -2.15]), plinth = (x, y, z) => { const q = 1.6, X = (floor(x / q) + .5) * q, Y = (floor(y / 1.5) + .5) * 1.5, Z = (floor(z / q) + .5) * q; return S.box([8.8, 4.3, 6], [0, 1, -1.2])(X, Y, Z) - .7 + noise(X, Y, Z, 152) * .8; }, back = S.box([8.6, 15.5, 6], [0, 16.5, -8]), crown = S.box([9.1, 3.6, 7.4], [0, 34.2, -2.6]);
  const stepTop = (g, x, y, z) => { const q = 2.6, h = 2.1; return g((floor(x / q) + .5) * q, (floor(y / h) + .5) * h, (floor(z / q) + .5) * q) - .7 + noise(floor(x / q), floor(y / h), floor(z / q), 153) * 1.1; };
  // two solids, one sunk into the other along the border: the finished half gets the finer net
  const rough = (x, y, z) => { const b = border(x, y), d = min(b > 0 ? stepped(x, y, z) : 1 - b * .2, plinth(x, y, z), back(x, y, z), y > 28 ? stepTop(crown, x, y, z) : 9); return max(d, -gallery(x, y, z), -7.9 - z); };
  const done = (x, y, z) => max(smoothHalf(x, y, z), border(x, y) * .5 - .5, 4 - y, -4.6 - z);
  const m = merge(carve(rough, [-13.4, -.4, by(l, -8.5, -8.5, -10.6)], [13.4, 39.6, 14.6], by(l, .32, .52, 1.05), by(l, 4900, 1350, 430), { floor: true, error: by(l, .009, .03, .05), hard: 30 }), carve(done, [-11, 3.4, -5.4], [8, 35, 13.2], by(l, .25, .42, .8), by(l, 5500, 1650, 260), { error: by(l, .0045, .012, .04), hard: 62 }));
  const tint = sea({ seed: 154, size: 2.4, foot: 1.4, rain: .75, patch: .16, crust: .5 });
  s.add(m, 'marble', { tint: (x, y, z, nx, ny, nz) => { let c = tint(x, y, z, nx, ny, nz); const b = border(x, y), raw = z < 0 || y < 4.5 || y > 32 || b > 0; if (raw) return mul3(c, .84 + noise(x * .6, y * 5, z * .6, 155) * .1);
    // on the finished half: dark in every fold, a charcoal line across each lid where the chisel was to go
    const deep = smoothHalf(x + nx * 1.1, y + ny * 1.1, z + nz * 1.1); return mul3(c, lerp(.62, 1.04, smooth(.25, 1, deep))); } });
  // drawn in charcoal, never cut: the slit of the one lid that is finished, the fold over it, the edge the chisel had to reach
  if (l < 2) for (const [y0, w, h, r] of [[20.1, 2.75, -.42, .085], [21.75, 2.9, .75, .05]]) { const n = by(l, 12, 6), pts = []; for (let k = 0; k <= n; k++) { const u = k / n * 2 - 1, p = onFace(-4.2 + u * w, y0 + h * (1 - u * u)); if (border(p[0], p[1]) < 0) pts.push(p); } s.add(rod(pts, r, by(l, 5, 3)), 'marble', { tint: [.16, .14, .13] }); }
  return s.shade({ reach: 6, dark: .3, rays: by(l, 40, 32, 24) });
});
// The cliff it is held in: cut down in benches, 92 m long; a niche for the head in its middle, its floor at y = 0.
parts.wonder_idol_cliff = levels(l => {
  const s = new Shape(), m = blank(), cw = by(l, 3.05, 6.1, 15), rh = by(l, 2.75, 5.5, 11), tint = sea({ seed: 161, size: 2.6, foot: 1.6, rain: .85, patch: .22, crust: .6 }), HALF = 45.8, FR = 9.5;
  const sky = x => 37 - max(0, abs(x) - 16) * .28 + noise(x * .13, 1, 0, 162) * 6 + (abs(x) < 13 ? 2 : 0), us = [...new Set([...steps(-HALF, -12.2, round(33.6 / cw)), ...by(l, [-12.2, -8, -4, 0, 4, 8, 12.2], [-12.2, 0, 12.2], [-12.2, 12.2]), ...steps(12.2, HALF, round(33.6 / cw))])], vs = steps(0, by(l, 41.25, 38.5, 44), round(by(l, 41.25, 38.5, 44) / rh));
  const bench = (x, y) => { const k = floor(y / 8.25 + .001), n = noise(x * .06 + k * 3, k, 0, 163); return k * 2.6 * (abs(x) > 24 ? 1.5 : .55) + round(n * 2.4) * 1.1; };
  const fore = { us, vs, thick: 24, at: (u, v, d) => [u, v, FR - d], shade: (i, j) => .9 + dice(i, j, 164) * .17, depth: (i, j) => { const x = (us[i] + us[i + 1]) / 2, y = (vs[j] + vs[j + 1]) / 2; if (y > sky(x)) return null; if (abs(x) < 12.2) return 17.4; const g = dice(i, floor(j / 2), 165); return max(0, bench(x, y) + (l ? 0 : g < .14 ? 1.6 : g > .9 ? -.8 : 0) + (abs(x) < 16 ? 0 : max(0, abs(x) - 36) * .5)); } }; ashlar(m, fore);
  // the back of the mountain, in greater steps
  const n = by(l, 14, 7, 4), bu = steps(-HALF, HALF, n, .4, 5), bv = steps(0, 36, by(l, 6, 4, 3));
  const aft = { us: bu, vs: bv, thick: 15, at: (u, v, d) => [-u, v, -26 + d], shade: (i, j) => .9 + dice(i, j, 166) * .15, depth: (i, j) => { const x = -(bu[i] + bu[i + 1]) / 2, y = (bv[j] + bv[j + 1]) / 2; return y > sky(x) - 2 ? null : j * 2.2 + round(noise(x * .05, j, 3, 167) * 3) * 1.2 + 1.2; } }; ashlar(m, aft);
  // each half is closed behind (where it stands higher than the other) and on top, and shut at its two ends
  for (const { us: U, vs: V, thick, at, depth, shade } of [fore, aft]) for (let i = 0; i + 1 < U.length; i++) {
    let j = 0; while (j + 1 < V.length && depth(i, j) !== null) { for (const [e, u] of [[0, U[0]], [U.length - 2, U[U.length - 1]]]) if (i === e) { const P = [at(u, V[j], depth(i, j)), at(u, V[j], thick), at(u, V[j + 1], thick), at(u, V[j + 1], depth(i, j))]; quad(m, e ? P : P.reverse(), shade(i, j)); } j++; }
    if (!j) continue; const q = V[max(0, j - by(l, 5, 3, 2))]; quad(m, [at(U[i + 1], q, thick), at(U[i], q, thick), at(U[i], V[j], thick), at(U[i + 1], V[j], thick)], shade(i, j)); if (j + 1 === V.length) quad(m, [at(U[i], V[j], depth(i, j - 1)), at(U[i + 1], V[j], depth(i, j - 1)), at(U[i + 1], V[j], thick), at(U[i], V[j], thick)], 1);
  }
  s.add(large(m, .27), 'marble', { tint: (x, y, z, nx, ny, nz) => mul3(tint(x, y, z, nx, ny, nz), 1.02 - (abs(nz) > .5 ? abs(noise(x * .4, y * 1.3, 0, 168)) * .16 : 0)) });
  if (l < 2) { // beams they stood on, in rows; one cradle still hangs before the right eye
    for (let i = 0; i < by(l, 22, 9); i++) { const f = i % 2 ? 1 : -1, x = f * (13.6 + dice(i, 1, 71) * 16), y = 5 + (i % 5) * 5.6, z = FR - bench(x, y); if (y > sky(x) - 3) continue; s.add(box(.34, .34, 3.2 + dice(i, 2, 71) * 1.6), 'planks', { at: [x, y, z + .3], rot: [(dice(i, 3, 71) - .4) * .16, 0, 0], tint: [1.1, 1, .9] }); }
    s.add(box(4.6, .16, 1, l ? 0 : .02), 'planks', { at: [4.2, 17.4, 10.6], rot: [0, .06, .05], tint: [1.15, 1.05, .95] }); for (const x of [2.1, 6.3]) s.add(rod([[x, 17.4 + (x - 4.2) * .05, 10.6], [x + .1, 28, 9.6], [x + .3, 37.6, 4.6]], .05, by(l, 4, 3)), 'straw', { tint: [1.1, 1, .9] }); }
  // rubble at its foot, kept off the trenches' mouths; salt on the ledges
  if (l < 2) { const r = rng(17); for (let i = 0; i < by(l, 60, 18); i++) { const f = r() < .5 ? -1 : 1, x = f * r.range(15, 44), k = r.range(.7, 2.4) * by(l, 1, 1.5), z = FR + r.range(-1, 6) * (1 - k * .15); s.add(box(k * 1.5, k * .8, k, l ? 0 : k * .06), 'stone', { at: [x, -.15, z], rot: [r.range(-.4, .4), r() * 6, r.range(-.4, .4)], tint }); } for (const [x, w, h] of [[-26, 20, 3.6], [29, 22, 3.2]]) s.add(drift(w, h, 7.5, x, by(l, 12, 7), by(l, 5, 3)), 'stone', { at: [x, 0, FR - .6], tint }); }
  return s.shade({ reach: 7, dark: .32, rays: by(l, 36, 28, 20) });
});

await build(parts);
