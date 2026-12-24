// The Hollow: the shapes of the far landmarks of The Hollow Heart, first half (public/abyss/places-a.js puts them down).
//   node scripts/abyss/build/places-a.mjs [name ...]
// Each is one or two great parts, known by its outline from a kilometre off. Every maker takes a level of detail (0 fine,
// 1, 2 coarse) and is written for all three. The lamps of the world light only what stands low (light.js), so candlelight
// high up on a giant is painted here (candlelit), and every candle keeps its flame at all three levels.
import { Shape, box, lathe, tube, extrude, sheet as kitSheet, carve, S, rng, noise, fbm, warp, split, normals, thin, put, clamp, lerp, smooth, flame, build } from '../kit.mjs';

const { sin, cos, PI, hypot, atan2, sqrt, abs, max, min, round, floor } = Math, TAU = PI * 2;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const levels = fn => () => [fn(0), fn(1), fn(2)];
const by = (l, ...v) => v[min(l, v.length - 1)];
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const merge = (...list) => { const m = blank(); for (const q of list) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
// Shares a mesh's triangles out by where they lie: which(x, y, z) -> a name; returns { name: mesh }.
const share = (m, which) => { const o = {}; for (let t = 0; t < m.i.length; t += 3) { const q = [0, 1, 2].map(k => (m.p[m.i[t] * 3 + k] + m.p[m.i[t + 1] * 3 + k] + m.p[m.i[t + 2] * 3 + k]) / 3), n = which(...q); (o[n] ||= { ...m, i: [] }).i.push(m.i[t], m.i[t + 1], m.i[t + 2]); } return o; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
// kit's sheet with normals of its own form, on one side or both
const sheet = (fn, nu, nv, o = {}) => { const m = normals(kitSheet(fn, nu, nv, { ...o, double: false }), 180); return o.double === false ? m : merge(m, flip(m)); };

/* ---------------------------------------------------------------- lines and limbs */
const V3 = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit: a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
// A smooth line through points of any number of values (Catmull-Rom), n + 1 of them.
function curve(pts, n) {
  const out = [], K = pts.length - 1;
  for (let j = 0; j <= n; j++) {
    const t = j / n * K, i = min(K - 1, floor(t)), f = t - i, a = pts[max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[min(K, i + 2)];
    out.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)));
  }
  return out;
}
// A limb of oval section along [[x, y, z, wide, thick], ...]: ribs, tusks, timbers, straps. `face` is the way its thickness
// looks. v runs along it in metres.
function limb(pts, seg = 6, face = [0, 0, 1], { cap = true, hard = 50, tile = 1.6 } = {}) {
  const m = blank(), n = pts.length; let run = 0; const big = max(...pts.map(p => max(p[3], p[4]))), reps = max(1, round(big * 5 / tile)) * tile;
  for (let k = 0; k < n; k++) {
    const p = pts[k], d = V3.unit(V3.sub(pts[min(n - 1, k + 1)], pts[max(0, k - 1)])), f = V3.unit(V3.add(face, d, -V3.dot(face, d))), w = V3.cross(f, d); if (k) run += hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]);
    for (let s = 0; s <= seg; s++) { const a = s / seg * TAU, c = cos(a), e = sin(a), o = V3.add(V3.add([0, 0, 0], w, c * p[3]), f, e * p[4]); m.p.push(p[0] + o[0], p[1] + o[1], p[2] + o[2]); m.n.push(...V3.unit(V3.add(V3.add([0, 0, 0], w, c * p[4]), f, e * p[3]))); m.uv.push(s / seg * reps, run); }
  }
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < seg; s++) { const o = k * (seg + 1) + s, q = o + seg + 1; m.i.push(o, o + 1, q, o + 1, q + 1, q); }
  if (cap) for (const k of [0, n - 1]) {
    if (max(pts[k][3], pts[k][4]) < .03) continue; const d = V3.unit(V3.sub(pts[k ? k : 1], pts[k ? k - 1 : 0])).map(v => k ? v : -v), b = m.p.length / 3;
    for (let s = 0; s < seg; s++) { const o = (k * (seg + 1) + s) * 3; m.p.push(m.p[o], m.p[o + 1], m.p[o + 2]); m.n.push(...d); m.uv.push(m.p[o] - pts[k][0], m.p[o + 2] - pts[k][2]); }
    for (let s = 1; s < seg - 1; s++) k ? m.i.push(b, b + s, b + s + 1) : m.i.push(b, b + s + 1, b + s);
  }
  return m;
}

// kit's thin(), its normals made anew
const thin2 = (m, count, error) => normals(thin(m, count, error), 60);
// A small skull a metre high, for rows of them (its face to +z).
const heads = []; const skullish = l => heads[l] ||= carve(S.carve(.05, S.blend(.1, S.ellipsoid([.4, .42, .5], [0, .1, -.06]), S.box([.23, .26, .2], [0, -.3, .3], .1)), S.ellipsoid([.14, .13, .16], [-.17, -.06, .44]), S.ellipsoid([.14, .13, .16], [.17, -.06, .44]), S.ellipsoid([.06, .1, .12], [0, -.22, .52])), [-.55, -.7, -.7], [.55, .65, .7], by(l, .075, .15), by(l, 100, 40), { hard: 60, error: .03 });

/* ---------------------------------------------------------------- weather and candlelight */
const STONE = [.86, .9, .92], BONE = [1.02, .97, .86], WAX = [1.16, 1.04, .82], BRONZE = [.42, .5, .42], WARM = [1.6, 1.04, .56], CORPSE = [.5, 1.35, 1.25];
// What a thousand years down here do: dark and wet at the foot, black runs under whatever drips, pale lime on what looks up.
const age = ({ base = [1, 1, 1], foot = 3, damp = .55, run = .5, patch = .35, lime = .3, size = 1, seed = 3 } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul3(base, 1 + fbm(x / (5 * size), y / (4 * size), z / (5 * size), seed) * patch * 1.6);
  const side = 1 - abs(ny), streak = smooth(.02, .5, noise(x * 1.2 / size, y * .08 / size, z * 1.2 / size, seed + 7)) * side; c = mix3(c, mul3(c, [.42, .5, .52]), streak * run);
  const low = smooth(foot, 0, y + noise(x * .6, 0, z * .6, seed + 9) * foot * .5); c = mix3(c, mul3(base, [.36, .42, .42]), low * damp);
  const top = smooth(.3, .85, ny) * smooth(-.4, .3, fbm(x / 2.6 / size, y / 2, z / 2.6 / size, seed + 11)); c = mix3(c, mul3(base, [1.25, 1.28, 1.2]), top * lime);
  return ny < -.3 ? mul3(c, .8) : c;
};
// Light of flames painted on a shape: [x, y, z, reach, strength] each. (Done after shade(), before the flames are set.)
function candlelit(s, lights, { most = .5, hue = WARM } = {}) {
  for (const g of s.groups.values()) for (let v = 0; v < g.p.length / 3; v++) {
    const x = g.p[v * 3], y = g.p[v * 3 + 1], z = g.p[v * 3 + 2]; let e = 0;
    for (const [lx, ly, lz, r, k] of lights) { const ax = lx - x, ay = ly - y, az = lz - z, d = hypot(ax, ay, az); if (d > r) continue; e += k * max(0, (g.n[v * 3] * ax + g.n[v * 3 + 1] * ay + g.n[v * 3 + 2] * az) / (d || 1) * .85 + .15) * (1 - d / r) ** 2; }
    if (e < .004) continue; const q = min(1, e * 5), o = v * 4; for (let k = 0; k < 3; k++) g.c[o + k] *= lerp(1, hue[k], q * .85); g.c[o + 3] = max(g.c[o + 3], min(most, e));
  }
  return s;
}
// A candle as thick as a tree: run wax, a hollow top, its flame. Returns where the flame stands.
function taper(s, x, y, z, h, r, l, { lit = true, tilt = [0, 0], seed = 1, size = r * 2.6 } = {}) {
  const top = [x + tilt[0] * h, y + h, z + tilt[1] * h];
  if (l < 2) {
    const prof = l ? [[r * 1.25, -.1 * r], [r, h * .5], [r * .96, h], [0, h * .985]] : [[r * 1.5, -.3 * r], [r * 1.16, h * .12], [r * 1.02, h * .4], [r * .97, h * .8], [r * 1.06, h * .97], [r * .8, h], [r * .3, h - r * .3], [0, h - r * .3]];
    s.add(warp(lathe(prof, by(l, 8, 5), { tile: 2 }), (a, b, c) => { const k = b / h, n = 1 + noise(a * 2 / r + seed * 7, b * .25 / r, c * 2 / r, seed) * .16; return [a * n + x + tilt[0] * h * k, b + y, c * n + z + tilt[1] * h * k]; }, 70), 'wax', { tint: (a, b) => mul3(WAX, .62 + .5 * smooth(0, 1, (b - y) / h)), glow: lit ? (a, b) => .3 * smooth(.45, 1, (b - y) / h) : 0 });
  } else s.add(lathe([[r * 1.1, 0], [r, h]], 3), 'wax', { at: [x, y, z], tint: WAX, glow: lit ? .16 : 0 });
  return { x: top[0], y: top[1] - (l ? 0 : r * .3), z: top[2], size, lit };
}
// The flames, larger the farther off they are drawn: from a kilometre a true one would be less than a dot.
const light = (s, wicks, l) => { for (const w of wicks) if (w.lit) flame(s, w.x, w.y, w.z, w.size * by(l, 1, 1.4, 1.7), { lod: l }); return s; };

const parts = {}, FERRYBENCH = [-.56, -.38, -.2, -.02, .16, .34, .52];

/* ================================================================ the Seated Giant */
// A king who sat down to wait and turned to stone. The candles of his crown have run down over his eyes; one long arm hangs
// to the ground, the hand open, and a stair leads up to it. Front +z; his right hand is on the -x side.
const KING = { crown: [0, 31.15, 4.3], lean: .3, palm: [-7.7, 2.7, 21] };
const crownRing = i => { const a = i / 13 * TAU + .12, R = 2.35; return [sin(a) * R, cos(a) * R * 1.05]; };
parts.giant_king = levels(l => {
  const s = new Shape(), both = (a, b, r0, r1) => [S.limb(a, b, r0, r1), S.limb([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r0, r1)];
  // the body: a bare, starved chest over a robe that has flowed into the rock
  const chest = S.blend(1.1, S.ellipsoid([5, 5.4, 3.5], [0, 19.2, .7]), S.limb([0, 17, -.2], [0, 11.4, -1], 3.1, 4.2), S.limb([-6.2, 23, 1.7], [6.3, 23.5, .7], 1.75, 1.75), S.limb([0, 22.5, .4], [0, 25.6, 3.2], 2.3, 1.45));
  const ribs = (x, y, z) => z > -1 && y > 13.6 && y < 22.4 ? max(0, sin(y * 3.1 + abs(x) * .95 + .6)) * .34 * smooth(13.6, 15.6, y) * smooth(22.4, 20.8, y) * smooth(.35, 1.4, abs(x)) * smooth(5.2, 3.6, abs(x)) : 0;
  const belly = S.ellipsoid([2.7, 2.6, 1.5], [0, 14.6, 3.5]);
  const legs = S.blend(1.6, ...both([3.1, 11.4, -.5], [4.7, 12.9, 11.2], 3, 2.35), ...both([4.7, 12.9, 11.2], [4.8, 1.5, 12.2], 2.3, 2.6), S.box([5.6, 5.8, 1.1], [0, 6.4, 10.4], .8), S.box([7.6, 4.6, 6.2], [0, 6.6, 4], 1.5));
  const fold = (x, y, z) => { const k = smooth(13.4, 9.5, y) * smooth(2, 7, z), u = x * 1.02 + noise(x * .25, y * .11, 0, 4) * 2.1; return (1 - abs(sin(u))) ** 1.4 * 1.25 * k + (1 - abs(sin(z * .85 + noise(z * .3, y * .12, 5, 4) * 2))) * .5 * smooth(12.5, 8, y) * smooth(4.6, 6.5, abs(x)) + abs(sin(y * .9 - abs(x) * .8)) * .3 * smooth(10.5, 12.4, y) * smooth(3, 8, z); };
  const hem = S.blend(1.2, S.box([8, .9, 3], [0, .5, 11.6], .8), S.ellipsoid([3, 1.2, 2.4], [-3.5, .5, 14.4]), S.ellipsoid([3.4, 1, 2.2], [4.2, .4, 14.2]));
  const feet = S.union(...[-1, 1].flatMap(f => [S.limb([f * 4.8, 1.5, 13], [f * 5.1, .85, 16.4], 1.25, .8), ...[-1, 0, 1].map(t => S.limb([f * 5.1 + t * .62, .85, 16], [f * 5.2 + t * .8, .5, 17.7], .42, .34))]));
  const arms = S.blend(.5, S.limb([-6.4, 23, 1.7], [-9.7, 14.6, 8.4], 1.6, 1.15), S.limb([-9.7, 14.6, 8.4], [-8.1, 4.6, 16.4], 1.3, .85), S.limb([-8.1, 4.6, 16.4], [-7.9, 3.1, 18.4], .85, .75), S.ellipsoid([1.3, 1.5, 1.3], [-9.75, 14.4, 8.4]), S.limb([6.5, 23.4, .7], [10.6, 15.4, -.2], 1.6, 1.15), S.limb([10.6, 15.2, -.2], [10.2, 14.7, 8.2], 1.25, .75), S.ellipsoid([1.3, 1.3, 1.4], [10.7, 15.2, -.3]));
  const bodyF = S.rough(S.blend(.7, (x, y, z) => chest(x, y, z) + ribs(x, y, z), (x, y, z) => S.blend(1.2, legs, hem)(x, y, z) + fold(x, y, z), feet, arms), .2, 1.6, 11, 3), hollow = S.carve(.6, bodyF, belly);
  const stone = age({ base: STONE, foot: 3, seed: 21, size: 2.2, lime: .45, run: .6 });
  const body = share(carve(hollow, [-13.5, -.6, -6], [13.5, 26.6, 19.8], by(l, .34, .6, 1.3), by(l, 4700, 1100, 104), { floor: true, error: by(l, .01, .04, .3), hard: by(l, 40, 55, 75) }), (x, y, z) => y > 13.2 + noise(x, 0, z, 2) * .5 - smooth(4, 0, z) * 3 || abs(x) > 7.9 && y > 3 && (x > 0 || z > 8) || y < 2.1 && z > 13.6 && abs(abs(x) - 5) < 1.7 ? 'stone' : 'robe');
  for (const [layer, m] of Object.entries(body)) s.add(m, 'stone', { tint: (x, y, z, nx, ny, nz) => mul3(stone(x, y, z, nx, ny, nz), layer === 'stone' ? 1 - ribs(x, y, z) * 1.7 : .74 - fold(x, y, z) * .5) });
  // the head: bowed, eaten away, the eyes under wax
  const H = [0, 28.7, 5.1], head = S.move(S.blend(.3,
    S.ellipsoid([2.15, 2.5, 2.5], [0, .7, -.35]), S.limb([0, -1.2, .5], [0, -2.35, 1.15], 1.35, .72), S.limb([-1.35, .15, 1.15], [1.35, .15, 1.15], .62), S.limb([0, .5, 2], [0, -.85, 2.75], .3, .44),
    S.limb([-1.5, -.45, 1], [-.95, -1.8, 1.1], .5, .4), S.limb([1.5, -.45, 1], [.95, -1.8, 1.1], .5, .4), S.limb([-.6, -1.62, 1.85], [.6, -1.62, 1.85], .26), S.ellipsoid([.3, .75, .5], [-2.1, -.1, -.2]), S.ellipsoid([.3, .75, .5], [2.1, -.1, -.2])), [0, 0, 0]);
  const face = S.move(S.carve(.22, head, S.ellipsoid([.62, .5, .7], [-.88, -.28, 2.15]), S.ellipsoid([.62, .5, .7], [.88, -.28, 2.15]), S.ellipsoid([.62, .8, .5], [-1.75, -1.05, 1.5]), S.ellipsoid([.62, .8, .5], [1.75, -1.05, 1.5]), S.ellipsoid([.75, .17, .6], [0, -1.98, 2.2])), H, 0, KING.lean);
  s.add(carve(S.rough(face, .07, .6, 5, 3), [-3, 25, 1], [3, 32.4, 9.4], by(l, .17, .32, .7), by(l, 1700, 380, 36), { error: by(l, .012, .04, .3), hard: by(l, 46, 60, 80) }), 'stone', { tint: (x, y, z, nx, ny, nz) => mul3(stone(x, y, z, nx, ny, nz), 1.1) });
  // the open hand, and the one that holds on
  const hand = (c, yaw, curl, up) => { const f = [], tip = [], bones = [[-1.45, 3.1], [-.5, 3.7], [.5, 3.6], [1.45, 2.8]]; bones.forEach(([x, len], i) => { const a = [x * .95, .1, 1.5], b = [x * 1.12, .1 + curl[0] * len * .5, 1.5 + len * .52 * up], d = [x * 1.16, .1 + curl[1] * len, 1.5 + len * (up * .96 - max(0, abs(curl[1]) - .4) * .5)]; f.push(S.limb(a, b, .5, .43), S.limb(b, d, .42, .27)); }); f.push(S.limb([-1.6, .15, -1.2], [-2.7, .6, .5], .58, .5), S.limb([-2.7, .6, .5], [-2.9, 1.3, 2], .48, .3)); return S.move(S.blend(.24, S.box([1.75, .55, 1.75], [0, 0, 0], .5), S.limb([0, .1, -1.4], [0, .3, -3.6], .95, .75), ...f), c, yaw, .12); };
  const cup = S.carve(.5, hand(KING.palm, .08, [.1, .34], 1), S.ellipsoid([1.4, .75, 1.6], [KING.palm[0], 3.6, 21.1]));
  s.add(carve(S.rough(cup, .06, .7, 9, 2), [-12, 1.4, 16.4], [-4, 6, 27], by(l, .17, .3, .6), by(l, 1500, 360, 44), { error: by(l, .012, .05, .3), hard: by(l, 46, 60, 80) }), 'stone', { tint: (x, y, z, nx, ny, nz) => mul3(stone(x, y, z, nx, ny, nz), 1.06) });
  s.add(carve(S.rough(hand([10.1, 14.6, 10.6], 0, [-.3, -.85], .62), .06, .7, 9, 2), [6.4, 10.4, 6.6], [13.8, 16.6, 15.6], by(l, .2, .36, .8), by(l, 900, 220, 24), { error: by(l, .015, .05, .3), hard: by(l, 46, 60, 80) }), 'stone', { tint: (x, y, z, nx, ny, nz) => mul3(stone(x, y, z, nx, ny, nz), 1.04) });
  // the crown's wax: a rim on the brow, runs over the eyes, a beard of it down to the lap, a mantle on the shoulders
  const r = rng(5), runs = [], C = KING.crown, on = (x, z) => [x, C[1] - z * KING.lean, C[2] + z];
  for (let i = 0; i < 13; i++) { const [x, z] = crownRing(i); const a = on(x, z); runs.push(S.ellipsoid([.85, .5, .85], a)); }
  const drip = (...p) => { for (let k = 0; k + 1 < p.length; k++) runs.push(S.limb(p[k].slice(0, 3), p[k + 1].slice(0, 3), p[k][3], p[k + 1][3])); };
  drip([-1.1, 30.3, 7.1, .5], [-1.15, 28.6, 7.6, .55], [-1.2, 26.7, 7.3, .3], [-1.25, 25.5, 7.3, .1]); drip([1, 30.4, 7.1, .5], [.95, 28.5, 7.65, .6], [.95, 27, 7.4, .36], [1, 24.4, 7.5, .12]);
  drip([-.2, 30.5, 7.3, .4], [-.25, 29.4, 7.6, .3], [-.3, 28.8, 7.9, .1]); drip([2.2, 30.8, 5, .55], [2.35, 28.2, 5.4, .42], [2.3, 25.8, 5.2, .5], [3.1, 24.2, 3.4, .9], [4.4, 23.8, 2.6, .8], [5.6, 22.2, 3, .3], [5.8, 20.4, 3.1, .1]);
  drip([-2.2, 30.9, 4.8, .55], [-2.4, 28, 5.1, .4], [-2.3, 25.7, 4.8, .55], [-3.4, 24.3, 3, 1], [-5, 23.9, 2.7, .8], [-6.8, 22.4, 3.6, .3], [-7, 20.6, 4.2, .1]); drip([0, 31, 2, .7], [0, 28.4, 2, .6], [0, 25.8, 1.2, .9], [0, 23.4, -2, .6]);
  for (let i = 0; i < 8; i++) { const x = (i - 3.5) * .36, len = 3.4 + (1 - abs(i - 3.5) / 4) * 4.6 + r() * 1.4; drip([x * .8, 26.7, 7.4 - abs(x) * .3, .34], [x * 1.1, 26.6 - len * .45, 7.2, .3], [x * 1.2, 26.6 - len, 6.9, .08]); }
  const wax = S.blend(.35, (x, y, z) => { const q = hypot(x, (z - C[2]) / 1.05); return max(abs(q - 2.35) - .55, abs(y - C[1] + (z - C[2]) * KING.lean) - .42) * .8; }, ...runs);
  s.add(carve(S.rough(wax, .05, .5, 3, 2), [-7.8, 17.4, -3.2], [6.8, 32.8, 9], by(l, .19, .36, .8), by(l, 1900, 500, 40), { error: by(l, .012, .05, .3), hard: by(l, 55, 65, 85) }), 'wax', { tint: (x, y, z) => mul3(WAX, .8 + fbm(x, y * .4, z, 3) * .4) });
  s.shade({ reach: 7, dark: .2, bias: .12, rays: by(l, 40, 32, 24) });
  // the light of the crown on brow and shoulders, of the hand on the wrist and the knees
  candlelit(s, [[0, 35, 4.6, 13, .5], [0, 31.5, 8.6, 9, .3], [-7.7, 6.4, 21.4, 12, .42], [-7.7, 6, 18, 7, .16], [-4, 25.6, 3.4, 4.5, .4], [4.4, 25.2, 3, 4.5, .35], [4.9, 16.8, 11.6, 6, .35]]);
  const wicks = []; for (let i = 0; i < 13; i++) { const [x, z] = crownRing(i), a = on(x, z), h = [4.6, 2.7, 3.9, 2.1, 3.3, 5.1, 2.5, 4.2, 3, 5.3, 2.2, 3.6, 2.9][i]; wicks.push(taper(s, a[0], a[1] + .2, a[2], h, .34 + (i % 3) * .05, l, { lit: i !== 3, tilt: [x * .035, .06 + z * .03], seed: i, size: 1.35 })); }
  for (const [x, y, z, h, w] of [[-3.8, 24.9, 2.9, 1.5, .24], [-4.7, 24.6, 2.6, .9, .22], [4, 24.6, 2.7, 1.2, .24], [4.7, 15, 11.5, 1.6, .3], [5.6, 14.7, 10.6, 1, .26], [4, 15, 10.2, .7, .26]]) wicks.push(taper(s, x, y, z, h, w, l, { seed: x, size: .8 }));
  return light(s, wicks, l);
});
// His throne: a fan of ribs taller than he, a spine up the middle, piers of laid bone under his arms, a plinth of skulls.
parts.giant_throne = levels(l => {
  const s = new Shape(), bone = age({ base: BONE, foot: 6, damp: .75, size: 2.4, seed: 31, run: .6, lime: .2 }), seg = by(l, 7, 5, 3), r = rng(17);
  for (const f of [-1, 1]) for (let i = 0; i < 6; i++) {
    const t = i / 5, top = lerp(42, 19, t ** 1.25) + (f > 0 ? -1.2 : .9) * (i % 2), out = 3 + i * 3.3, w = 1.15 - t * .25, gone = f > 0 && i === 2 ? .66 : 1;       // (one is broken off short)
    let pts = [[f * (2.2 + i * 1.75), 0, -5 - i * .15, w * 1.15, w * .95], [f * (out * .95 + 1.4), top * .3, -6.6 - i * .1, w * 1.05, w * .7], [f * (out * 1.22 + 1.7), top * .62, -7.2, w * .9, w * .55], [f * (out * 1.12 + 1.6), top * .87, -6, w * .62, w * .4], [f * (out * .84 + .7), top, -4, w * .14, w * .1]];
    let line = curve(pts, by(l, 13, 7, 3)); if (gone < 1) { line = line.slice(0, round(line.length * gone)); }
    s.add(l ? limb(line, seg) : warp(limb(line, seg), (x, y, z, nx, ny, nz) => { const n = noise(x * .5, y * .35, z * .5, 7 + i) * .16; return [x + nx * n, y + ny * n, z + nz * n]; }, 60), 'bone', { tint: bone });
  }
  // the spine
  const n = by(l, 13, 13, 4), high = 33;
  for (let i = 0; i < n; i++) {
    const y = i / n * high, k = 1.5 - i / n * .55, z = -7.4 + sin(i / n * 3) * .9, h = high / n;
    if (l < 2) { s.add(lathe([[k * .8, 0], [k * .98, h * .1], [k * .76, h * .45], [k * .98, h * .84], [k * .7, h * .94]], by(l, 9, 5)), 'bone', { at: [0, y, z], tint: bone }); s.add(limb([[0, y + h * .5, z - k * .6, .3 * k, .55 * k], [0, y + h * .3, z - k * 2.2, .16 * k, .34 * k]], by(l, 5, 3), [0, 1, 0]), 'bone', { tint: bone }); if (!l) for (const f of [-1, 1]) s.add(limb([[f * k * .7, y + h * .5, z, .4 * k, .3 * k], [f * k * 2.1, y + h * .72, z - .5, .2 * k, .22 * k]], 5), 'bone', { tint: bone }); }
    else s.add(limb([[0, y, z, k, k], [0, y + h, z, k * .8, k * .8]], 3), 'bone', { tint: mul3(BONE, .7) });
  }
  // piers of long bones, a great skull at the end of one, the other fallen in
  const pier = (x, h, d, z) => { const m = l ? box(3.1, h, d) : warp(split(box(3.1, h, d, .2), 2.6), (a, b, c) => { const q = noise(a * .4 + x, b * .4, c * .4, 6) * .3; return [a * (1 + q * .25), b + (b > h - .4 ? q : 0), c + q]; }, 34); s.add(m, 'femurs', { at: [x, 0, z], tint: (a, b, c, nx, ny, nz) => mul3(bone(a, b, c, nx, ny, nz), .92) }); };
  pier(10.4, 13.2, 13, 2.4); pier(-10.6, 11.4, 9.4, .4); pier(-10.9, 6.2, 4, 7);
  s.add(l ? box(26, 1.7, 19.5) : warp(split(box(26, 1.7, 19.5, .22), 3), (a, b, c) => { const q = noise(a * .3, b, c * .3, 8); return [a + q * .3 * (abs(a) > 12), b - max(0, q) * .4 * (b > 1), c + q * .5 * (abs(c) > 9)]; }, 34), 'skulls', { at: [0, 0, 1.4], tint: age({ base: BONE, foot: 1.6, seed: 5 }) });
  if (l < 2) {
    // the skull under his left hand, jaw on the pier
    const skull = S.blend(.3, S.ellipsoid([1.7, 1.75, 2.1], [0, 1.9, 0]), S.box([1.05, .9, .9], [0, .75, 1.5], .4)), f = S.carve(.15, skull, S.ellipsoid([.5, .48, .6], [-.66, 1.5, 2.05]), S.ellipsoid([.5, .48, .6], [.66, 1.5, 2.05]), S.ellipsoid([.24, .36, .5], [0, .95, 2.4]), ...[-3, -2, -1, 0, 1, 2, 3].map(k => S.box([.045, .38, .3], [k * .26, .2, 2.4])));
    s.add(carve(S.rough(f, .05, .6, 4, 2), [-2.2, -.4, -2.6], [2.2, 4, 3], by(l, .17, .34), by(l, 900, 160), { hard: 50 }), 'bone', { at: [10.4, 11.2, 9.4], tint: mul3(BONE, .95) });
  }
  s.shade({ reach: 8, dark: .2, bias: .12, rays: by(l, 32, 32, 24) });
  return candlelit(s, [[0, 36, 3, 14, .34], [-7.7, 5.4, 21, 14, .5], [-10.9, 8, 9.5, 6, .4]]);
});

// The stair to his palm: worn slabs between two cheeks of laid skulls. It climbs toward -z.
parts.giant_stair = levels(l => {
  const s = new Shape(), r = rng(3), n = by(l, 11, 11, 4), tint = age({ base: [.95, .98, 1], foot: .5, size: .5, seed: 4, damp: .4 });
  for (let i = 0; i < n; i++) { const h = (i + 1) / n * 2.7, d = 5.4 / n, z = 2.7 - (i + .5) * d, m = box(2.7 + r.range(-.12, .12), h, d + .1, l ? 0 : .045); s.add(l ? m : warp(split(m, 1.5), (x, y, a) => [x, y - (y > h - .1 ? .05 * smooth(1.1, 0, abs(x)) * (a > 0) + max(0, noise(x * 1.6, i, a, 2)) * .07 : 0), a], 34), 'stone', { at: [0, 0, z], rot: [0, r.range(-.025, .025), 0], tint }); }
  for (const f of [-1, 1]) { const side = extrude([[-2.9, 0], [2.75, 0], [2.7, .75], [-2.6, 3.35], [-2.9, 3.3]].map(([z, y]) => [-z, y]).reverse(), .62, { bevel: l ? 0 : .06 }); s.add(put(side, { rot: [0, PI / 2, 0], at: [f * 1.66, 0, 0] }), 'skulls', { tint: age({ base: BONE, foot: .6, size: .6, seed: 6 }) }); }
  s.shade({ reach: 1.6 }); return candlelit(s, [[0, 4.2, -5, 7, .16], [0, 1, 4.4, 4, .1]]);
});

/* ================================================================ the Great Bell */
// It came down on its rim and sank; its own clapper, torn out by the fall, stands under the lip and holds it up. The metal is
// green with age, a frieze of the climbing dead runs round the waist, and one shard has burst out of the skirt.
const BELL = { R: 12, tilt: .42, sink: .5 };
const bellOut = [[11.75, 0], [12.1, .35], [12, .9], [11.45, 1.35], [11.3, 1.75], [10.35, 3.4], [10.15, 3.9], [9.35, 5.7], [8.65, 7.8], [8.6, 8.25], [8.15, 10.4], [7.85, 12.6], [7.9, 13.05], [7.55, 14.7], [7.2, 16], [6.3, 17.1], [4.7, 17.9], [3, 18.3], [0, 18.5]];
const bellIn = [[11.1, .1], [10.5, .8], [10.2, 1.3], [9.9, 2], [9.7, 2.6], [9.1, 4], [8.95, 4.4], [8.3, 6], [7.8, 7.9], [7.7, 8.4], [7.35, 10.4], [7.1, 12.4], [7.05, 12.9], [6.75, 14.3], [6.3, 15.5], [5.4, 16.4], [4, 17], [2.6, 17.3], [0, 17.4]];
// From the bell's own upright place to where it lies: turned about the back of its lip.
const bellLies = ([x, y, z]) => { const c = cos(BELL.tilt), n = sin(BELL.tilt), w = z + BELL.R; return [x, y * c + w * n - BELL.sink, w * c - y * n - BELL.R + 2.2]; };
parts.great_bell = levels(l => {
  const s = new Shape(), N = by(l, 44, 22, 9), rows = by(l, bellOut.map((_, i) => i), [0, 2, 4, 6, 8, 9, 12, 14, 16, 18], [0, 4, 8, 13, 18]), K = rows.length, H = by(l, 1, 1, 2);
  const O = [], I = []; for (let k = 0; k < K; k++) for (let h = 0; h < (k + 1 < K && bellOut[rows[k]][1] < 11 ? by(l, 2, 1, 1) : 1); h++) { const q = h / 2, a = rows[k], b = rows[min(K - 1, k + 1)]; O.push([lerp(bellOut[a][0], bellOut[b][0], q), lerp(bellOut[a][1], bellOut[b][1], q)]); I.push([lerp(bellIn[a][0], bellIn[b][0], q), lerp(bellIn[a][1], bellIn[b][1], q)]); }
  // The wall runs once round, from one side of the hole to the other: a ragged gap in the skirt, left of the front, that
  // closes upward into a crack. half(y): how far it stands open there, as an angle.
  const jag = rng(4), HOLE = .98, rag = O.map(() => [jag.range(-.045, .045), jag.range(-.045, .045)]), half = y => y > 13.4 ? 0 : max(.42 * (1 - y / 9.4) ** .8 || 0, .012);
  const at = (Q, k, i, P0) => { const y = O[k][1], w = half(y), e = smooth(9.5, 7, y), a0 = w + rag[k][0] * e, a1 = w + rag[k][1] * e, b = i / N, a = HOLE + lerp(y * -.012, 0, b) + a0 + b * (TAU - a0 - a1); return [sin(a) * P0[0], P0[1], cos(a) * P0[0]]; };
  const g = { iron: blank(), dead: blank(), inside: blank(), broken: blank() }, quad = (m, a, b, c, d, uv) => { const q = m.p.length / 3; m.p.push(...a, ...b, ...c, ...d); m.n.push(...new Array(12).fill(0)); m.uv.push(...uv); m.i.push(q, q + 1, q + 2, q, q + 2, q + 3); };
  const run = [0]; for (let k = 1; k < O.length; k++) run.push(run[k - 1] + hypot(O[k][0] - O[k - 1][0], O[k][1] - O[k - 1][1]));
  const o = (k, i) => at(0, k, i, O[k]), n = (k, i) => at(0, k, i, I[k]);
  for (let k = 0; k + 1 < O.length; k++) {
    const y = (O[k][1] + O[k + 1][1]) / 2, frieze = y > 8.2 && y < 12.6, U = frieze ? 54 : 48, r0 = run[k], r1 = run[k + 1];
    for (let i = 0; i < N; i++) {
      const u0 = i / N * U, u1 = (i + 1) / N * U; quad(frieze ? g.dead : g.iron, o(k, i), o(k, i + 1), o(k + 1, i + 1), o(k + 1, i), [u0, r0, u1, r0, u1, r1, u0, r1]);
      quad(g.inside, n(k, i + 1), n(k, i), n(k + 1, i), n(k + 1, i + 1), [u1, r0, u0, r0, u0, r1, u1, r1]);
      if (!k) quad(g.iron, n(0, i), n(0, i + 1), o(0, i + 1), o(0, i), [u0, 0, u1, 0, u1, .8, u0, .8]);
    }
    if (half(O[k][1])) { quad(g.broken, n(k, 0), o(k, 0), o(k + 1, 0), n(k + 1, 0), [0, r0, 1, r0, 1, r1, 0, r1]); quad(g.broken, o(k, N), n(k, N), n(k + 1, N), o(k + 1, N), [0, r0, 1, r0, 1, r1, 0, r1]); }
  }
  const lay = (m, hard = 34) => warp(m, (x, y, z) => { const a = atan2(x, z), q = 1 + noise(a * 5, y * .7, 3, 4) * .008; return bellLies([x * q, y, z * q]); }, hard);
  // brown bronze under runs of verdigris, thickest below every moulding
  const green = (x, y, z, nx, ny, nz) => { const v = V3.sub([x, y, z], [0, 0, 0]), h = (v[1] + BELL.sink) * cos(BELL.tilt) - (v[2] + BELL.R - 2.2) * sin(BELL.tilt), a = atan2(x, z + 3); let c = mul3([.8, .74, .6], 1 + fbm(x / 6, y / 5, z / 6, 9) * .7); const runs = smooth(-.1, .5, noise(a * 13, h * .13, 0, 5) + .35 * smooth(1.6, 0, abs(h - 7)) + .4 * smooth(2.6, 0, abs(h - 14.4)) + .3 * smooth(2, .4, h)); c = mix3(c, [1.15, 1.95, 1.8], runs * .82); c = mix3(c, [.35, .42, .4], smooth(3.2, 0, y + noise(x * .5, 0, z * .5, 2)) * .75); for (const m of [1.5, 3.7, 8, 12.9]) c = mul3(c, 1 - .5 * smooth(.28, 0, abs(h - m))); return ny > .6 ? mul3(c, 1.15) : c; };
  s.add(lay(g.iron), 'iron', { tint: green }); s.add(lay(g.dead), 'dead', { tint: (...a) => mul3(green(...a), .95) });
  s.add(lay(g.inside), 'iron', { tint: (x, y, z) => mul3([1.05, 1, .86], 1 + fbm(x / 4, y / 5, z / 4, 3) * .7) }); s.add(lay(g.broken, 20), 'iron', { tint: [1.5, 1.35, 1] });
  // the crown it hung by: loops as thick as a man, and three links of the chain that let go
  const loop = (a, w, h) => curve([[w, 18, 0], [w * 1.12, 18 + h * .5, 0], [w * .7, 18 + h, 0], [0, 18 + h * 1.1, 0], [-w * .7, 18 + h, 0], [-w * 1.12, 18 + h * .5, 0], [-w, 18, 0]], by(l, 12, 7, 4)).map(([x, y]) => bellLies([x * cos(a), y, x * sin(a)]));
  for (const [a, w, h] of l > 1 ? [[.3, 2.4, 3.4]] : [[.2, 2.5, 3], [1.25, 2.3, 3], [2.3, 2.5, 3], [.75, 1.1, 3.9]]) s.add(tube(loop(a, w, h).map(p => [...p, .46]), by(l, 7, 4, 3), { cap: false }), 'iron', { tint: green });
  const link = (c, d, up) => { const w = V3.unit(V3.cross(d, up)), n = by(l, 14, 8), pts = []; for (let k = 0; k <= n; k++) { const t = k / n * TAU; pts.push([...V3.add(V3.add(c, d, cos(t) * 2.1), w, sin(t) * 1.15), .36]); } return tube(pts, by(l, 6, 4), { cap: false }); };
  if (l < 2) { const top = bellLies([0, 21.6, 0]); for (let k = 0, p = V3.add(top, [0, .5, -1]), d = [.1, -.35, -1]; k < 7; k++) { d = V3.unit([d[0] + .12, p[1] > 1.6 ? d[1] - .42 : 0, d[2]]); p = V3.add(p, d, 1.55); if (p[1] < .5) p[1] = k % 2 ? .45 : 1.1; s.add(link(p, d, k % 2 ? [0, 1, .1] : [1, .15, 0]), 'iron', { tint: [.85, .8, .72] }); p = V3.add(p, d, 1.55); } }
  // the clapper: ball on the ground, neck under the lip
  const lip = bellLies([3.4, .4, 10.9]), foot = [5.4, 1.35, lip[2] + 1.1], long = hypot(...V3.sub(lip, foot)), up = V3.unit(V3.sub(lip, foot)), clap = [[-1.5, .3], [-1.25, 1.1], [-.4, 1.7], [.5, 1.75], [1.4, 1.2], [2.3, .74], [5, .62], [long - 1.8, .56], [long - 1.2, .66], [long - .7, .95], [long - .1, 1], [long + .2, .4]].map(([t, w]) => [...V3.add(foot, up, t), w]);
  s.add(tube(l > 1 ? clap.filter((_, i) => [0, 3, 5, 10].includes(i)) : clap, by(l, 12, 7, 3)), 'iron', { tint: (x, y, z) => mul3([1.05, .98, .9], .8 + fbm(x, y * .4, z, 5) * .5) });
  s.shade({ reach: 9, dark: .24, bias: .12, rays: by(l, 40, 32, 24) });
  const ring = Array.from({ length: 9 }, (_, i) => [sin(i / 9 * TAU) * 6, 1.2, cos(i / 9 * TAU) * 6 - 1.6, 12, .085]);
  return candlelit(s, [...ring, [0, 2, -1.6, 24, .16], [9.4, 2, 9.4, 8, .3]], { most: .42 });
});
// The piece that burst out of it, on its back in the wax.
parts.bell_shard = levels(l => {
  const s = new Shape(), n = by(l, 9, 5, 2), W = v => 4.1 * (1 - v) ** .8 * (1 + .12 * sin(v * 19)), f = (u, v, d) => { const x = (u - .5) * 2 * W(v) + v * .7, q = x / 11; return [sin(q) * (11 + d), v * 8.4, cos(q) * (11 + d) - 11]; };
  const m = merge(kitSheet((u, v) => f(u, v, .5), n, n, { width: 7, height: 8, double: false }), flip(kitSheet((u, v) => f(u, v, -.5), n, n, { width: 7, height: 8, double: false })), ...[0, 1].map(e => { const q = kitSheet((u, v) => f(e, v, (u - .5) * (e ? -1 : 1)), 1, n, { width: 1, height: 8, double: false }); return q; }), flip(kitSheet((u, v) => f(u, 0, v - .5), n, 1, { width: 7, height: 1, double: false })));
  const c = cos(-1.13), e = sin(-1.13);
  s.add(warp(m, (x, y, z) => [x, y * c - z * e + .35, y * e + z * c + 3.6], 40), 'iron', { tint: (x, y, z, nx, ny) => mix3([.8, .74, .6], [1.15, 1.95, 1.8], smooth(-.1, .5, fbm(x * .6, y * .6, z * .6, 4)) * .85) });
  return s.shade({ reach: 3 });
});

/* ================================================================ the Eye */
// It looks out of the hill between two lids of stone skin, and never closes: rows of ribs are its lashes, and along the
// lower lid the pilgrims have stood their candles so that it can see them. The ball is a part of its own (it may turn).
const EYE = { r: 7, y: 6.3 }, almond = az => { const k = max(0, cos(az * 1.18)); return [.62 * k ** .62, -.56 * k ** .75]; };   // (how far up and down it stands open, by bearing)
const onEye = (az, el, d) => [sin(az) * cos(el) * d, EYE.y + sin(el) * d, cos(az) * cos(el) * d];
parts.eye_socket = levels(l => {
  const s = new Shape(), ball = S.sphere(EYE.r + .12, [0, EYE.y, 0]), r = rng(3);
  const hill = S.blend(2, S.ellipsoid([14.5, 10.5, 8], [0, 3.6, -4.6]), S.limb([-9.4, 9, -1.4], [-4.4, 13.1, .9], 2.1, 2.5), S.limb([-4.4, 13.1, .9], [5, 13.3, .8], 2.5, 2.3), S.limb([5, 13.3, .8], [10.4, 8.4, -1.6], 2.3, 1.8), S.ellipsoid([18, 3.6, 13], [0, -.4, -2]), S.limb([-10, 7.6, .4], [-14.4, .4, 3.2], 1.6, 2.4), S.limb([10.4, 7.2, .2], [15.4, .2, 1.8], 1.4, 2.2), S.limb([-7, 1.8, 5.6], [0, .2, 8.8], 1.1, 1.5), S.limb([0, .2, 8.8], [7.4, 1.9, 5.4], 1.5, 1));
  // skin in folds: round the opening above and below it, and like rays out of both corners
  const wrinkle = (x, y, z) => { if (z < -5) return 0; const h = hypot(x, z), az = atan2(x, z), el = atan2(y - EYE.y, h), [u, w] = almond(az), d = hypot(x, y - EYE.y, z), near = smooth(-5, -1, z) * smooth(14, 8.6, d), k = smooth(.95, 1.35, abs(az)); return near * ((1 - k) * (1 - abs(sin((el > 0 ? el - u : w - el) * 9.5 + sin(az * 3.1) * .55))) ** 2 + k * (1 - abs(sin(atan2(y - EYE.y, abs(x) - 5) * 7))) ** 2) * .62; };
  const lids = (x, y, z) => { const d = hypot(x, y - EYE.y, z), el = atan2(y - EYE.y, hypot(x, z)), [u, w] = almond(atan2(x, z)); return abs(d - EYE.r - .8) - .72 - .5 * smooth(.2, 0, abs(el - u - .07)) - .4 * smooth(.17, 0, abs(el - w + .06)); };
  const open = (x, y, z) => { if (z < -1) return 5; const az = atan2(x, z), el = atan2(y - EYE.y, hypot(x, z)), [u, w] = almond(az); return max(el - u, w - el) * (EYE.r + 1); };
  // (behind it is only a hill: broken rock in steps)
  const crag = (x, y, z) => { const k = smooth(-1, -5, z) * smooth(-.4, 2, y); return k ? k * (noise(x * .3, y * .42, z * .3, 8) * 1.7 + (1 - abs(sin(y * 1.25 + noise(x * .25, 0, z * .25, 9) * 2.4))) * .7 - .3) : 0; };
  const f = S.carve(.3, (x, y, z) => { const a = lids(x, y, z), b = hill(x, y, z), k = 1.3, h = clamp(.5 + .5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h) + wrinkle(x, y, z) + crag(x, y, z); }, open, ball);
  const skin = share(carve(S.rough(f, .3, 2.6, 5, 3), [-19, -.6, -14], [19, 17.5, 11.5], by(l, .4, .7, 1.4), by(l, 6600, 1400, 120), { floor: true, error: by(l, .009, .035, .25), hard: by(l, 44, 60, 80) }), (x, y, z) => hypot(x, (y - EYE.y) * 1.15, z) > 10.6 + noise(x * .45, y * .45, z * .45, 6) * 1.7 || z < -2 ? 'rock' : 'hide');
  const wet = (x, y, z) => smooth(.55, .1, abs(x + 5.6 + (y - 3) * .1 + sin(y * .9) * .25)) * smooth(5.6, 4.4, y) * (z > 0);
  for (const [layer, m] of Object.entries(skin)) s.add(m, layer, { tint: (x, y, z, nx, ny, nz) => { const c = age({ base: layer === 'hide' ? [1.02, 1.5, 1.95] : [2, 2.05, 2.1], foot: 2.6, size: 1.6, seed: 8, lime: .3 })(x, y, z, nx, ny, nz), rim = smooth(9.3, 7.6, hypot(x, y - EYE.y, z)) * (z > 1); return mul3(mix3(c, [.72, .86, 1.05], rim * .7), (1 - wrinkle(x, y, z) * 1.1) * (1 - .8 * wet(x, y, z))); } });
  // the lashes: above, ribs grown out of the rim of the lid; the outer ones shorter
  const n = by(l, 13, 13, 9); for (let i = 0; i < n; i++) {
    const t = (i + .5) / n * 2 - 1, az = t * 1.16 + r.range(-.03, .03), [u] = almond(az), len = (10.4 - 4.6 * t * t) * r.range(.86, 1.1) * (i === 9 ? .42 : 1), a = onEye(az, u + .1, EYE.r + 1), out = V3.unit([sin(az) * 1.05, .5, cos(az)]), w = .46 * r.range(.85, 1.1);
    const pts = [[...V3.add(a, out, -.8), w * 1.2, w], [...V3.add(V3.add(a, out, len * .3), [0, 1, 0], len * .02), w, w * .8], [...V3.add(V3.add(a, out, len * .52), [0, 1, 0], len * .3), w * .7, w * .6], [...V3.add(V3.add(a, out, len * .56), [0, 1, 0], len * .68), w * .16, w * .14]];
    s.add(limb(curve(pts, by(l, 7, 4, 2)), by(l, 6, 4, 3), [cos(az), 0, -sin(az)]), 'bone', { tint: (x, y, z) => mul3(BONE, .8 + fbm(x, y * .4, z, 5) * .4 - .35 * smooth(a[1] + 1.4, a[1], y)) });
  }
  // the veins that feed it, out over the ground
  const vein = (a, len, w, k) => { const pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5, b = a + sin(t * 4 + k) * .16 * t + (k % 2 ? .1 : -.1) * t; pts.push([sin(b) * (9.5 + t * len), lerp(1.4, -.12, t ** .45) + (1 - t) * .4 * sin(t * 9 + k), cos(b) * (8.2 + t * len) - 1.6, w * lerp(1, .22, t)]); } return pts; };
  const V = [[-1.05, 13, 1], [-1.6, 17, 1.2], [-2.1, 13, .9], [-2.65, 18, 1.15], [3.05, 15, 1.4], [2.5, 17, 1], [2, 13, 1.1], [1.55, 18, 1.2], [1.05, 12, .9]];
  V.forEach(([a, len, w], k) => { if (l > 1 && k % 2) return; const m = vein(a, len, w, k); s.add(tube(curve(m, by(l, 12, 6, 2)), by(l, 7, 5, 3), { cap: false }), 'hide', { tint: (x, y, z, nx, ny) => mul3([.8, 1.05, 1.3], .8 + fbm(x * .7, y, z * .7, k) * .5 + ny * .2) }); if (l < 1) { const q = curve(m, 12)[5], b = a + (k % 2 ? .4 : -.4); s.add(tube(curve([[q[0], q[1], q[2], q[3] * .7], [q[0] + sin(b) * 3, .35, q[2] + cos(b) * 3, .4], [q[0] + sin(b + .3) * 7, -.1, q[2] + cos(b + .3) * 7, .16]], 6), 5, { cap: false }), 'hide', { tint: [.7, .95, 1.15] }); } });
  // its nerve: strands as thick as a man is tall, wound round one another, out of the back of the hill and down into the ground
  for (let k = 0; k < by(l, 4, 3, 1); k++) { const line = [[-.6, 8.4, -9], [0, 7.4, -12.6], [1.2, 3.4, -16.4], [3.4, 1.1, -21], [7.6, .5, -25.4], [12.6, -1.3, -28.6]].map(([x, y, z], i) => { const a = i * 1.15 + k * TAU / by(l, 4, 3, 1), w = l > 1 ? 0 : by(i, .9, 1, .95, .85, .7, .3); return [x + cos(a) * w, y + sin(a) * w * .8, z, by(l, .82, .95, 1.7) * by(i, 1.25, 1.1, .95, .85, .7, .4)]; }); s.add(tube(curve(line, by(l, 16, 8, 3)), by(l, 8, 5, 4), { cap: false }), 'hide', { tint: (x, y, z, nx, ny) => mul3([.86, 1.12, 1.35], .72 + fbm(x * .8, y * .8, z * .5, k) * .5 + ny * .22) }); }
  s.shade({ reach: 6, dark: .22, bias: .12, rays: by(l, 40, 32, 24) });
  // candles along the lower lid
  const wicks = [], lights = [], C = by(l, 17, 17, 9); for (let i = 0; i < C; i++) { const az = ((i + .5) / C * 2 - 1) * 1.02, p = onEye(az, almond(az)[1] - .085, EYE.r + 1.15); lights.push([p[0] * 1.02, p[1] + 1.4, p[2] * 1.02, 5, .1]); if (i % 6 !== 4) wicks.push([p, .7 + ((i * 7) % 5) * .26]); }
  candlelit(s, [...lights, [0, 5, 13, 12, .12]], { most: .45 });
  return light(s, wicks.map(([p, h], i) => taper(s, p[0], p[1], p[2], h, .19 + (i % 3) * .04, l, { seed: i, size: by(l, .62, .68, .95) })), l);
});
parts.eye_ball = levels(l => {
  const s = new Shape(), R = EYE.r, seg = by(l, 56, 28, 12), iris = .5, pupil = .235;                      // (angles from the way it looks)
  // (built round +y and laid down to look along +z; the foot of the shape is the ball's own lowest point)
  const lay = m => put(m, { rot: [PI / 2, 0, 0], at: [0, R, 0] }), cap = (a0, a1, n, dent = () => 0) => { const p = []; for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n), q = R - dent(a); p.push([sin(a) * q, cos(a) * q]); } return lathe(p.reverse(), seg, { hard: 170, tile: 1 }); };
  const low = y => smooth(9.5, 1.5, y) * .1, ang = (x, y, z) => Math.acos(clamp(z / hypot(x, y - R, z), -1, 1)), turn = (x, y) => atan2(x, y - R);
  s.add(lay(cap(iris, PI - .02, by(l, 13, 8, 4))), 'wax', { tint: (x, y, z) => { const a = ang(x, y, z), b = turn(x, y), k = smooth(.55, 1.5, a); let c = mix3([.66, .76, .78], [.4, .5, .55], k * .9 + fbm(x * .35, y * .35, z * .35, 4) * .4); c = mix3(c, [.4, .34, .42], smooth(.25, .75, noise(b * 7, a * 2.4, 0, 6)) * k * .7); return mix3(c, [.2, .26, .26], smooth(iris + .1, iris, a) * .85); }, glow: (x, y, z) => .025 + low(y) * (z > 0) });
  const fibre = (x, y) => .5 + .5 * noise(turn(x, y) * 9, 1, 0, 12), amber = (x, y, z) => { const k = clamp((ang(x, y, z) - pupil) / (iris - pupil)), f = fibre(x, y); let c = mix3([2, 1.3, .42], [.86, .56, .24], smooth(.05, .5, k + (f - .5) * .5)); c = mix3(c, [.4, .5, .42], smooth(.45, .8, k + (f - .5) * .4) * .7); c = mix3(c, [.07, .09, .1], smooth(.78, .97, k)); return mul3(c, .22 + f * .72); };
  s.add(lay(cap(pupil, iris, by(l, 5, 3, 1), a => .16 * sin(clamp((a - pupil) / (iris - pupil)) * PI))), 'silk', { tint: amber, glow: (x, y, z) => by(l, .19, .26, .5) * smooth(.9, .05, (ang(x, y, z) - pupil) / (iris - pupil)) * (.2 + fibre(x, y)) + .035 });
  s.add(lay(cap(.001, pupil, by(l, 3, 2, 1), a => .5 * (1 - a / pupil))), 'earth', { tint: [.05, .1, .14] });
  if (l < 2) {
    // what it sees: the candles, small, in the wet black
    for (const [x, y, q] of [-.8, -.55, -.33, -.05, .2, .42, .66, .88].map((x, i) => [x, -.62 - .22 * cos(x * 1.5) + (i % 3) * .05, .045 + (i % 3) * .02])) { const z = sqrt(R * R - x * x - y * y) + .03; s.add(lathe([[q, 0], [0, .02]], 5), 'wax', { at: [x, R + y, z], rot: [PI / 2, 0, 0], scale: [1, 1, 2.4], tint: [2, 1.4, .7], glow: .7 }); }
    // vessels, from behind toward the iris
    const r = rng(9), n = by(l, 22, 10); for (let i = 0; i < n; i++) {
      let b = i / n * TAU + r.range(-.12, .12), a = r.range(1.5, 1.8), w = r.range(.07, .2); const end = r.range(.6, 1.05), line = [], K = by(l, 9, 4), out = []; for (let k = 0; k <= K; k++) { line.push([a, b, w * (1 - k / K * .75)]); a -= (1.65 - end) / K; b += sin(k * 1.3 + i * 2) * .045 + r.range(-.02, .02); }
      const at = ([a, b, w]) => [sin(b) * sin(a) * (R + .01), R + cos(b) * sin(a) * (R + .01), cos(a) * (R + .01), w]; s.add(tube(curve(line, by(l, 14, 5)).map(at), 3, { cap: false }), 'wax', { tint: [.24, .17, .25] });
      if (!l) { let [a2, b2, w2] = line[4]; const f = r() < .5 ? 1 : -1; for (let k = 0; k < 5; k++) { out.push([a2, b2, w2 * (.8 - k * .13)]); a2 -= .09; b2 += f * r.range(.03, .1); } s.add(tube(out.map(at), 3, { cap: false }), 'wax', { tint: [.28, .2, .28] }); }
    }
  }
  return s;
});

/* ================================================================ the Throat */
// A mouth forty metres wide that lifts its hinder lip out of the ground: rows of teeth slant down into it. Its near lip lies
// low (one looks over it), its far one stands twenty metres high. Front +z.
const MAW = { R: 21, tilt: .5, low: 1 };
parts.throat_maw = levels(l => {
  const s = new Shape(), T = MAW.tilt, n = [0, cos(T), sin(T)], f = [0, -sin(T), cos(T)], C = [0, MAW.low + MAW.R * sin(T), 0], rnd = rng(8);
  const on = (a, r, d) => { const p = V3.add(V3.add(V3.add(C, n, -d), [1, 0, 0], sin(a) * r), f, cos(a) * r); return [p[0], max(p[1], .1), p[2]]; };
  // the skin: from the ground up the outside, over the lip, down the gullet; depth goes 0 (outside) .. 1 (the bottom)
  const N = by(l, 104, 52, 16), foot = a => [sin(a) * 28.5, -.5, cos(a) * 25.5 - 4.5 - 3 * (1 - cos(a))], out = (a, t) => { const p = on(a, 23.4, 1.2), q = foot(a), k = t * t * (1.4 - .4 * t); return [lerp(p[0], q[0], k), lerp(p[1], q[1], t), lerp(p[2], q[2], k)]; };
  const rings = [...by(l, [1, .8, .6, .42, .26, .12], [1, .66, .3], [1, .4]).map(t => [a => out(a, t), 0, (1 - t) * .9 + .25]), ...by(l, [[23.4, 1.1, .02, 1], [23.1, -.3, .05, .8], [22, -.95, .1, .55], [20.8, -.5, .16, .4], [19.8, 1, .25, .6], [18.1, 2.4, .36, .6], [15.6, 4, .5, .5], [12.8, 5.5, .64, .4], [9.6, 7.2, .78, .3], [6, 9.1, .9, .15], [2.4, 11, .97, 0], [.01, 12.2, 1, 0]], [[23.4, 1.1, .02, 1], [22.8, -.5, .05, .7], [21.4, -.8, .13, .5], [19.8, 1, .25, .5], [15.6, 4, .5, .4], [9.6, 7.2, .78, .2], [2.4, 11, .97, 0], [.01, 12.2, 1, 0]], [[23, 0, .05, 0], [20.5, 0, .2, 0], [10, 7, .75, 0], [.01, 12.2, 1, 0]]).map(([r, d, t, w]) => [a => on(a, r, d), t, w])];
  const folds = (a, w) => (1 - abs(sin(a * 13 + noise(sin(a) * 4, cos(a) * 4, 1, 3) * 1.2))) ** 1.6 * 1.15 * w + noise(sin(a) * 9, cos(a) * 9, w, 6) * .3 * w, K = rings.length;
  const m = { hide: blank(), flesh: blank() }, depth = new Map();
  for (const layer of ['hide', 'flesh']) { const q = m[layer]; let run = 0; const idx = [];
    for (let k = 0; k < K; k++) { const [g, t, w] = rings[k]; if (k) run += hypot(...V3.sub(g(2), rings[k - 1][0](2))); if (layer === 'hide' ? t > .06 : t < .05) continue; const row = q.p.length / 3; idx.push(row); for (let i = 0; i <= N; i++) { const a = i / N * TAU, p = g(a), mid = C, o = V3.unit(V3.sub(p, mid)), h = folds(a, w) * (l > 1 ? 0 : 1) * (t > .3 ? -.6 : 1); q.p.push(p[0] + o[0] * h, max(p[1] + o[1] * h, k ? .06 : -.5), p[2] + o[2] * h); q.n.push(0, 1, 0); q.uv.push(i / N * 132, run); depth.set(layer + (row + i), t); } }
    for (let j = 0; j + 1 < idx.length; j++) for (let i = 0; i < N; i++) { const a = idx[j] + i, b = idx[j + 1] + i; q.i.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const deep = p => { const q = V3.sub(p, C), d = -V3.dot(q, n), r = hypot(...V3.add(q, n, d)); return clamp(max((d - .5) / 10, (20.5 - r) / 20.5)); };
  s.add(normals(m.hide, 50), 'hide', { tint: (x, y, z, nx, ny, nz) => { const a = atan2(x, z), w = folds(a, 1); return mul3(age({ base: [1.05, 1.5, 1.9], foot: 4, size: 2, seed: 12, damp: .7 })(x, y, z, nx, ny, nz), .62 + .5 * clamp(w)); } });
  s.add(normals(m.flesh, 60), 'hide', { tint: (x, y, z) => { const k = deep([x, y, z]), v = .85 + noise(x * .6, y * .6, z * .6, 3) * .4; return mix3(mul3([.98, .92, 1.25], v * (.6 + .5 * clamp(folds(atan2(x, z), 1)))), [.03, .1, .13], smooth(.04, .5, k)); } });
  // the teeth, five rows; each leans in over the hole, and each row leans further
  const rows = [[28, 20.9, -.6, 6.4, .95, .5, 1], [25, 19.4, 1.4, 4.9, .8, .85, .75], [21, 16.7, 3.3, 3.8, .66, 1.1, .5], [16, 13.2, 5.3, 2.9, .52, 1.3, .25], [10, 9, 7.6, 2, .4, 1.4, .1]];
  rows.slice(0, by(l, 5, 4, 1)).forEach(([count, r, d, len, w, lean, up], j) => { for (let i = 0; i < (l > 1 ? 20 : count); i++) {
    const a = (i + (j % 2) * .5 + rnd.range(-.16, .16)) / (l > 1 ? 20 : count) * TAU, snap = rnd() < .1, L = len * rnd.range(.72, 1.18) * (snap ? .45 : 1) * (j ? 1 : .74 + 1.5 * (.5 - .5 * cos(a)) ** 1.5), p = on(a, r, d), inw = V3.unit(V3.sub(on(a, r - 4, d), p)), dir = V3.unit(V3.add(V3.add([0, 0, 0], n, up), inw, lean * .8)), side = V3.cross(n, inw);
    if (p[1] < .3 && j > 1) continue;
    const c = V3.add(V3.add(p, dir, -.8), side, rnd.range(-.2, .2)), W = w * rnd.range(.85, 1.2) * (j ? 1 : (L / len) ** .45) * (l > 1 ? 1.7 : 1), pts = [[...c, W, W * .8], [...V3.add(V3.add(c, dir, L * .42), n, .05 * L), W * .92, W * .72], [...V3.add(V3.add(c, dir, L * .8), inw, L * .1), W * .5, W * .4], [...V3.add(V3.add(c, dir, L * 1.08), inw, L * .26), snap ? W * .4 : W * .06, snap ? W * .3 : W * .05]];
    s.add(limb(l > 1 ? [pts[0], pts[3]] : l ? [pts[0], pts[2], pts[3]] : pts, by(l, 6, 4, 3), inw, { cap: snap }), 'bone', { tint: (x, y, z) => { const t = clamp(V3.dot(V3.sub([x, y, z], c), dir) / L), k = 1 - .82 * smooth(.35, 1, deep(V3.add(c, dir, L * .5)) * 1.25); return mul3(mix3([.5, .42, .3], BONE, smooth(.1, .5, t)), k * (.85 + noise(i, j, t * 2, 5) * .25)); } });
  } });
  s.shade({ reach: 7, dark: .16, bias: .12, rays: by(l, 40, 32, 24) });
  // whoever dared has set a candle in the gum between two teeth, all the way round: from afar they are a ring of lights
  const wicks = [], lights = []; for (let i = 0; i < 28; i++) { if (i % 9 === 4 || l > 1 && i % 2) continue; const a = (i + .5) / 28 * TAU + noise(i, 0, 0, 5) * .05, p = on(a, 21.9, -.75), h = 1 + ((i * 11) % 7) * .2; wicks.push([p, h, i]); lights.push([p[0] * .97, p[1] + h + .5, p[2] * .97, 6.5, .3]); }
  candlelit(s, [...lights, [-9, 2.6, 21, 11, .3], [9, 2.6, 21, 11, .3]], { most: .4 }); light(s, wicks.map(([p, h, i]) => taper(s, p[0], p[1], p[2], h, .26 + (i % 3) * .05, l, { seed: i, size: by(l, .85, .95, 1.6) })), l);
  return candlelit(s, [[0, 6.5, -5, 17, .055]], { most: .06, hue: CORPSE });      // (the breath of it: just light enough to see that it goes on)
});

/* ================================================================ the Ferry */
// A ship made of a ribcage, clinker planks between the bones, aground and heeled toward whoever comes. Prow +x, its open side
// +z. Its ferryman still leans on his pole; the souls on the benches are parts of their own (places-a.js seats them; it must know the same heel and benches).
const FERRY = { half: 23, heel: .23, sink: .7 };
const ferryLies = ([x, y, z, ...o]) => { const c = cos(FERRY.heel), n = sin(FERRY.heel); return [x, y * c - z * n + 1.15 - FERRY.sink, y * n + z * c, ...o]; };
const hull = { w: t => 5 * max(0, 1 - abs(t) ** 2.5) ** .72 + .12, keel: t => .1 + (t > 0 ? 9.5 : 7) * abs(t) ** 6, sheer: t => 3.5 + (t > 0 ? 10.5 : 7.6) * abs(t) ** 3.1 };
const onHull = (t, s, side, out = 0) => { const k = hull.keel(t), g = hull.sheer(t), a = s * PI / 2; return [FERRY.half * t, lerp(k, g, 1 - cos(a) ** .85) - out * .3 * (1 - s), side * ((hull.w(t)) * sin(a) ** .72 + out)]; };
parts.ferry_hull = levels(l => {
  const s = new Shape(), r = rng(6), wood = (x, y, z, nx, ny) => { const g = fbm(x * .12, y * 1.3, z * .5, 7); return mul3(mix3([.95, 1, 1], [1.7, 1.75, 1.7], smooth(-.1, .5, g + ny * .2)), .85 + .3 * smooth(0, 4, y)); };
  const lay = (m, o) => warp(m, (x, y, z) => ferryLies([x, y, z]), o ?? 45), n = by(l, 14, 7, 5), J = by(l, 7, 4, 2);
  const lengths = () => { const a = -.35 + r.range(-.1, .1), b = .31 + r.range(-.12, .12); return [[-.97, a], [a, b], [b, .97]]; };
  for (const side of [1, -1]) for (let j = 0; j < J; j++) {
    // each plank in two or three lengths, some sprung, some gone: on the near side there is a hole one looks in through
    for (const [t0, t1] of l > 1 ? [[-.97, .97]] : lengths()) {
      const s0 = (j + .04) / J, s1 = (j + 1.14) / J; if (l < 2 && (side > 0 && t0 > -.5 && t0 < .1 && (j / J > .5 && j / J < .8) || r() < .07)) continue;
      const sp = r() < .16 && l < 2 ? r.range(.2, .7) : 0, m = sheet((u, v) => { const t = lerp(t0, t1, side > 0 ? u : 1 - u), e = sp * smooth(.55, 1, side > 0 ? u : 1 - u); return onHull(t, min(1, lerp(s0, s1, v)) , side, .16 + .1 * (1 - v) + e); }, max(1, round(n * (t1 - t0) / 1.94 * 1.2)), 1, { width: (t1 - t0) * 23, height: 1 });
      s.add({ ...lay(m), uv: m.uv.flatMap((v, i, a) => i % 2 ? [] : [a[i + 1], v]) }, 'planks', { tint: wood });
    }
  }
  // the ribs, and how they stand on above the gunwale and close over the benches
  const R = by(l, 15, 15, 5), bone = age({ base: BONE, foot: 2, damp: .6, size: 1.4, seed: 14, lime: .2 });
  for (const side of [1, -1]) for (let i = 0; i < R; i++) {
    const t = (i / (R - 1) * 2 - 1) * .86, q = 1 - abs(t), up = (3.2 + 6.4 * q ** .7) * r.range(.9, 1.08) * (side > 0 ? .8 : 1.06), broke = l < 2 && (side > 0 && (i === 6 || i === 10) || side < 0 && i === 4), g = onHull(t, 1, side), pts = [];
    if (l < 2) for (const u of [.12, .4, .7]) pts.push([...onHull(t, u, side, -.3), .3, .24]);
    pts.push([...onHull(t, 1, side, -.34), .3, .24], [g[0] + t * .5, g[1] + up * .45, g[2] * 1.02, .27, .22], [g[0] + t * 1.1, g[1] + up * .85, g[2] * .8, .2, .16], [g[0] + t * 1.5, g[1] + up, g[2] * .36, .07, .06]);
    let c = curve(pts, by(l, 11, 6, 2)); if (broke) c = c.slice(0, round(c.length * .72)); s.add(limb(c.map(p => ferryLies(p)), by(l, 6, 3), [1, 0, 0], { cap: !l }), 'bone', { tint: bone });
  }
  // a mast of long bones and one slanting yard; the sail is a skin, slack and torn, with the lanterns' light behind it
  const MAST = [[1.5, .4, 0, .46, .46], [1.1, 9, 0, .34, .34], [.95, 10, 0, .5, .5], [.7, 11, 0, .33, .33], [.1, 20, 0, .26, .26], [0, 20.8, 0, .4, .4], [-.3, 24.5, 0, .2, .2]], YARD = [[12.6, 10.2, 1, .3, .3], [6, 17, .8, .28, .28], [-.4, 24, .5, .26, .26], [-6.4, 30.4, .4, .18, .18], [-10.6, 34.6, .4, .07, .07]], yard = t => { const k = clamp(t) * 4, i = min(3, floor(k)); return [0, 1, 2].map(q => lerp(YARD[i][q], YARD[i + 1][q], k - i)); };
  for (const line of [MAST, YARD]) s.add(limb(line.filter((_, i) => l < 2 || i % 2 === 0).map(p => ferryLies(p)), by(l, 7, 5, 3), [0, 0, 1]), 'bone', { tint: bone });
  const clew = [-16.4, 9.2], sail = (u, v) => { const a = yard(.06 + u * .86), t = yard(.06), q = [lerp(t[0], clew[0], u), lerp(t[1] - .6, clew[1], u) + sin(u * PI) * 1.1 + (l > 1 ? 0 : noise(u * 9, 0, 1, 15) * 1.8)], belly = sin(v * PI) * sin(u * PI * .9 + .3) * 2.7 + sin(u * 23 + v * 4) * .14; return [lerp(a[0], q[0], v), lerp(a[1], q[1], v), lerp(a[2], 2, v) + belly + .2]; };
  { const nu = by(l, 26, 12, 4), nv = by(l, 18, 8, 3), m = sheet(sail, nu, nv, { width: 18, height: 14, double: false }), keep = []; for (let t = 0; t < m.i.length; t += 3) { const v = m.i[t], u = m.uv[v * 2] / 18, w = m.uv[v * 2 + 1] / 14; if (l < 2 && w > .25 && w < .97 && noise(u * 6, w * 5, 2, 21) > .44) continue; keep.push(m.i[t], m.i[t + 1], m.i[t + 2]); }
    const skin = { ...m, i: keep }, look = { tint: (x, y, z) => { const row = floor((y + x * .5) / 2.6), a = (y + x * .5) / 2.6 - row, b = x / 3.1 + (row & 1) * .5 + 40, k = floor(b), seam = smooth(.13, .04, min(a, 1 - a, b - k, 1 - b + k)); return mul3(mix3([1, .86, .66], [.62, .5, .4], clamp(.5 + noise(row, k, 0, 9) * .8)), (1 - .55 * seam) * (.85 + fbm(x * .5, y * .5, z, 5) * .5)); }, glow: (x, y) => .02 + .09 * smooth(24, 9, y) };
    for (const q of [skin, flip(skin)]) s.add(warp(q, (x, y, z) => ferryLies([x, y, z]), 180), 'silk', look); }                                   // (many hides, sewn together)
  // keel and stems: a spine that curls over the prow and holds the lantern out
  const stem = curve([[-26.2, 17.6, 0, .28, .24], [-25.4, 14.4, 0, .5, .42], [-22.6, 7.6, 0, .62, .5], [-17, 1.6, 0, .6, .5], [0, .05, 0, .55, .5], [17, 1.6, 0, .62, .5], [22.6, 9, 0, .7, .55], [26.2, 17, 0, .6, .5], [25.6, 21.4, 0, .46, .4], [22.4, 22.8, 0, .32, .3], [20.4, 21.2, 0, .12, .12]], by(l, 34, 20, 9));
  s.add(limb(stem.map(p => ferryLies(p)), by(l, 7, 5, 3), [0, 0, 1]), 'bone', { tint: bone });
  if (l < 2) for (let i = 22; i < by(l, 34, 20); i++) { const p = stem[i], d = V3.unit(V3.sub(stem[min(stem.length - 1, i + 1)], stem[i - 1])), o = [d[1], -d[0], 0]; if (p[1] > 4) s.add(limb([V3.add(p, o, .3), V3.add(p, o, 1.5 - abs(i - 26) * .07)].map((q, k) => ferryLies([...q, by(k, .3, .1), by(k, .3, .1)])), 4, [0, 0, 1]), 'bone', { tint: bone }); }
  // deck and benches
  if (l < 2) { s.add(lay(sheet((u, v) => { const t = lerp(-.8, .8, u); return [t * FERRY.half, 2.75 + abs(t) ** 4 * 2.2, (v - .5) * 1.86 * hull.w(t) * -1 * .92]; }, by(l, 12, 6), by(l, 4, 2), { width: 6, height: 37 })), 'planks', { tint: mul3([1.1, 1.05, .95], .75) }); for (const t of FERRYBENCH) { const w = hull.w(t) * .98; s.add(lay(put(split(box(.62, .14, w * 2, 0, { along: [0, 0, 1] }), 3), { at: [t * FERRY.half, 3.35, 0] })), 'planks', { tint: wood }); } }
  // the ferryman, twice a man's height, stone to the bone
  const body = S.blend(.25, S.limb([0, .1, 0], [0, 2.3, 0], .95, .62), S.limb([0, 2.3, 0], [.12, 3.7, 0], .62, .78), S.limb([.1, 3.8, -.55], [.1, 3.8, .55], .36), S.limb([0, .2, 0], [-.7, -.2, .1], .7, .6)), hood = S.carve(.08, S.blend(.15, S.ellipsoid([.52, .62, .48], [.45, 4.5, 0]), S.limb([-.1, 4.95, 0], [.1, 3.9, 0], .2, .5)), S.ellipsoid([.4, .42, .3], [.88, 4.38, 0]));
  const sleeve = S.blend(.12, S.limb([.1, 3.7, .6], [.9, 2.9, 1], .34, .3), S.limb([.9, 2.9, 1], [1.5, 3.6, .9], .3, .14), S.limb([.1, 3.7, -.6], [.9, 2.6, -.4], .34, .3), S.limb([.9, 2.6, -.4], [1.6, 2.4, .55], .3, .14), S.limb([.9, 2.9, 1], [.8, 1.6, 1.05], .26, .06)), drape = (x, y, z) => (1 - abs(sin(atan2(z, x) * 5 + noise(y * .5, atan2(z, x), 0, 3) * 1.4))) * .15 * smooth(3.4, 1.2, y);
  const man = carve(S.rough((x, y, z) => S.blend(.12, S.blend(.1, body, sleeve), hood)(x, y, z) + drape(x, y, z), .03, .4, 6, 2), [-1.7, -.7, -1.4], [2.2, 5.5, 1.7], by(l, .1, .17, .4), by(l, 1500, 360, 40), { error: by(l, .012, .04, .25), hard: by(l, 45, 60, 80) }), MAN = [-19.6, 7.7, 0], pole = [[-17.9, 17.6, 1.05], [-18.7, 6.9, 4.4], [-19.2, .4, 6.2]];
  s.add(warp(put(man, { at: MAN, scale: 1.1 }), (x, y, z) => ferryLies([x, y, z]), by(l, 45, 60, 80)), 'stone', { tint: (x, y, z, nx, ny, nz) => { const c = age({ base: STONE, foot: 0, size: .7, seed: 3 })(x, y, z, nx, ny, nz), p = [x, y, z], h = ferryLies(V3.add(MAN, [.95, 4.8, 0])); return hypot(...V3.sub(p, h)) < .52 ? mul3(c, .2) : c; } });
  s.add(limb(pole.map((p, k) => ferryLies([p[0], p[1], p[2], .13, .13])), by(l, 5, 4, 3), [1, 0, 0]), 'planks', { tint: [1.6, 1.6, 1.5] });
  s.add(limb([[-20.6, 7.7, 0], [-17.4, 7.3, 0]].map(([x, y, z]) => ferryLies([x, y, z, 1.5, .1])), 4, [0, 1, 0]), 'planks', { tint: wood });
  s.shade({ reach: 5, dark: .22, bias: .08, rays: by(l, 40, 32, 24) });
  // its lanterns: the great one at the prow, smaller ones under the ribs, one at the ferryman's knee
  const lamps = [[20.4, 20.9, 0, 1.5], [11.6, 9.6, -1.2, .8], [3.4, 11.2, -1, .8], [-4.8, 11, -1.1, .8], [-12.4, 9.4, -1, .8], [-17.2, 10.6, 1.6, .7]].map(([x, y, z, k]) => [...ferryLies([x, y, z]), k]);
  candlelit(s, lamps.flatMap(([x, y, z, k]) => [[x, y - k * 1.6, z, 6 + k * 4, .3 + k * .1]]));
  for (const [x, y, z, k] of lamps) {                                      // (they hang plumb though the ship does not)
    const h = k * 1.5, w = k * .52; s.add(limb([[x, y, z, .05, .05], [x, y - k * .7, z, .05, .05]], 3), 'iron');
    if (l > 1) { s.add(lathe([[0, -h * 1.1], [w, -h * .6], [0, 0]], 3), 'wax', { at: [x, y - k * .7, z], tint: [2, 1.3, .55], glow: .9 }); continue; }
    s.add(lathe([[w * .3, 0], [w * 1.15, -h * .22], [w * 1.2, -h * .3], [w, -h * .3]].reverse(), 6), 'iron', { at: [x, y - k * .7, z], tint: [1, 1, .9] }); s.add(lathe([[w * .8, -h * 1.06], [w * 1.1, -h], [w * .85, -h * .94], [0, -h * .94]], 6), 'iron', { at: [x, y - k * .7, z] });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; s.add(limb([-1, -.28].map(q => [x + sin(a) * w * .95, y - k * .7 + h * q, z + cos(a) * w * .95, .045 * k, .045 * k]), 3, [1, 0, 0], { cap: false }), 'iron'); }
    s.add(lathe([[w * .5, -h * .95], [w * .72, -h * .62], [w * .55, -h * .3]], 6), 'wax', { at: [x, y - k * .7, z], tint: [1.9, 1.25, .55], glow: .55 }); flame(s, x, y - k * .7 - h * .9, z, h * by(l, .62, .85), { lod: l });
  }
  return s;
});
// Souls who paid for the crossing: hooded, seated, long since stone. A bench is .5 m high; the foot is where the feet are.
const soul = (head, lean, turn, hands) => levels(l => {
  const s = new Shape(), k = lean, robe = S.blend(.12, S.limb([0, .62, -.02], [0, 1.02, k * .5], .27, .23), S.limb([-.2, 1.1, k * .6], [.2, 1.1, k * .6], .13), S.limb([-.13, .58, .05], [-.16, .56, .46], .16, .14), S.limb([.13, .58, .05], [.16, .56, .46], .16, .14), S.limb([-.16, .55, .46], [-.17, .08, .5], .14, .15), S.limb([.16, .55, .46], [.17, .08, .5], .14, .15), S.box([.27, .26, .1], [0, .3, .47], .08), S.ellipsoid([.34, .1, .26], [0, .03, .42]));
  const h = [turn * .1, 1.36 + head * .02, k + .06 - head * .02], hood = S.carve(.03, S.blend(.06, S.ellipsoid([.155, .19, .175], h), S.limb([h[0] - turn * .05, h[1] + .13, h[2] - .1], [0, 1.1, k * .55], .06, .15)), S.ellipsoid([.1, .135, .1], [h[0] + turn * .09, h[1] - .06, h[2] + .15]));
  const arms = S.blend(.05, ...hands.flatMap(([side, ex, ey, ez, hx, hy, hz]) => [S.limb([side * .24, 1.08, k * .6], [ex, ey, ez], .1, .085), S.limb([ex, ey, ez], [hx, hy, hz], .085, .045), S.limb([ex, ey, ez], [ex * 1.02, ey - .26, ez + .02], .07, .02)]));
  const fold = (x, y, z) => (1 - abs(sin(x * 16 + noise(x * 3, y * 2, 0, 4) * 1.6))) * .035 * smooth(.62, .4, y) + (1 - abs(sin(y * 13 + x * 5))) * .018 * smooth(.6, .8, y) * smooth(1.2, 1, y);
  s.add(carve(S.rough((x, y, z) => S.blend(.04, S.blend(.04, robe, arms), hood)(x, y, z) + fold(x, y, z), .012, .14, 5, 2), [-.5, -.05, -.42], [.5, 1.68, .95], by(l, .034, .06, .13), by(l, 900, 230, 50), { floor: true, error: by(l, .014, .05, .25), hard: by(l, 45, 60, 80) }), 'stone', { tint: (x, y, z, nx, ny, nz) => { const c = age({ base: [.8, .86, .88], foot: .3, size: .3, seed: 7 })(x, y, z, nx, ny, nz); return hypot((x - h[0] - turn * .09) / .1, (y - h[1] + .06) / .135, (z - h[2] - .13) / .11) < 1.15 ? mul3(c, .2) : mul3(c, 1 - fold(x, y, z) * 9); } });
  return s.shade({ reach: .7, dark: .25 });
});
parts.ferry_soul_a = soul(-2, .16, 0, [[-1, -.33, .78, .12, -.05, .64, .38], [1, .33, .78, .12, .06, .67, .36]]);            // hands in the lap, head bowed
parts.ferry_soul_b = soul(1, .02, .8, [[-1, -.31, .8, -.02, -.16, .68, .3], [1, .36, .84, .16, .1, 1.1, .3]]);             // looks aside, a hand at the breast
parts.ferry_soul_c = soul(-4, .3, -.3, [[-1, -.3, .74, .34, -.08, 1.14, .5], [1, .3, .74, .34, .08, 1.15, .5]]);           // the face in the hands

/* ================================================================ the Loom */
// Two bundles of ribs and a spine for a beam; from it hangs a sheet of web in which the dead are woven, rank under rank. The
// lowest rank is not finished: below the hips its figures are loose threads still, each bundle held down by one of the dead.
const LOOM = { half: 13.6, beam: 27, edge: 12.4 };
const hem = x => LOOM.edge + .5 * sin(x * .8 + 1) + 1.1 * smooth(3, 9, x) + .35 * noise(x * 1.7, 0, 0, 4);
// One woven figure, in its own frame (feet at 0, a head higher than 1): how near the middle of a limb a point is, 0..1.
const dolls = [
  [[0, .52, 0, .8, .1], [-.05, .52, -.12, 0, .055], [.05, .52, .14, .02, .055], [-.1, .8, -.2, 1.12, .04], [.1, .8, .24, .62, .04]], [[0, .5, .02, .8, .105], [-.05, .5, -.06, 0, .055], [.05, .5, .1, .02, .055], [-.1, .79, -.26, .98, .04], [.12, .79, .22, 1.14, .04]],
  [[0, .52, -.03, .8, .1], [-.05, .52, -.15, .02, .055], [.05, .52, .06, 0, .055], [-.1, .8, -.05, .56, .04], [.08, .8, .27, .93, .04]], [[.02, .5, 0, .78, .12], [-.06, .5, -.08, 0, .07], [.06, .5, .08, 0, .07], [-.12, .78, -.16, .45, .045], [.12, .78, .16, .47, .045]]];
const doll = (k, x, y) => { let d = hypot(x - (k === 2 ? -.03 : 0), y - .94) - .085; for (const [a, b, c, e, w] of dolls[k]) { const vx = c - a, vy = e - b, t = clamp(((x - a) * vx + (y - b) * vy) / (vx * vx + vy * vy)); d = min(d, hypot(x - a - vx * t, y - b - vy * t) - w * 1.15); } return smooth(.02, -.045, d); };
const woven = (x, y) => { let h = 0; for (let j = 0; j < 2; j++) { const tall = 5.6, y0 = 20 - j * 6.7; for (let i = 0; i < 7; i++) { const cx = -9.6 + i * 3.2 + noise(i, j, 0, 5) * .3; if (abs(x - cx) > 2.4 || y < y0 - .4 || y > y0 + 6.8) continue; h = max(h, doll((i * 3 + j) % 4, (x - cx) / tall * (i % 3 === 1 ? -1 : 1), (y - y0) / tall * (1 + noise(i, j, 3, 2) * .08))); } } return h; };
parts.loom_frame = levels(l => {
  const s = new Shape(), bone = age({ base: BONE, foot: 5, damp: .7, size: 2, seed: 23, lime: .25 }), r = rng(12), H = LOOM.half, B = LOOM.beam;
  // the posts: three ribs each, splayed at the foot, bound where the beam lies on them, their tips running on like horns
  const posts = f => [[f * (H + 4.6), 1.6, 5.6, f * (H - 3.2), 35.4, -1.6, 1], [f * (H + 5.2), -.4, -4.8, f * (H - .4), 37.4, 2.6, .92], [f * (H + .3), .4, .4, f * (H + 5), 33.6, -1, .8]];
  for (const f of [-1, 1]) posts(f).forEach(([x, , z, tx, ty, tz, w], i) => {
    const pts = [[x, -.4, z, 1.02 * w, .86 * w], [lerp(x, f * H, .3) + f * 1.2, B * .34, z * .74, .96 * w, .76 * w], [f * (H + .5) + (i - 1) * .55, B * .74, z * .3, .84 * w, .66 * w], [f * H + (i - 1) * .4, B + .6, (i - 1) * .5, .7 * w, .58 * w], [lerp(f * H, tx, .62), lerp(B, ty, .66), tz * .6, .42 * w, .36 * w], [tx, ty, tz, .09, .08]];
    s.add(limb(curve(pts, by(l, 14, 7, 3)), by(l, 7, 5, 3), [f, 0, 0], { cap: l < 2 }), 'bone', { tint: bone });
  });
  if (l < 2) for (const f of [-1, 1]) for (const [y, w, h] of [[B - 1.6, 1.9, 1.5]]) s.add(warp(lathe([[w * .86, 0], [w, h * .25], [w * .94, h * .55], [w * 1.02, h * .8], [w * .84, h]], by(l, 11, 6)), (x, a, z) => { const q = 1 + noise(x * 2, a * 2.4, z * 2, 3) * .14; return [x * q, a, z * q]; }, 60), 'silk', { at: [f * (H + .1), y, 0], tint: [.62, .7, .68] });
  // the beam: a spine laid across, sagging
  const n = by(l, 19, 19, 3), sag = x => B - .5 * cos(x / H * 1.5);
  for (let i = 0; i < n; i++) { const w = H * 2.3 / n, x = -H * 1.15 + (i + .5) * w, k = 1 + noise(i, 1, 1, 2) * .1; if (l > 1) { s.add(limb([[x - w / 2, sag(x), 0, .8, .8], [x + w / 2, sag(x), 0, .8, .8]], 4), 'bone', { tint: mul3(BONE, .8) }); continue; }
    s.add(put(lathe([[.5, -.49], [.86, -.42], [.58, 0], [.86, .4], [.5, .48]].map(([q, y]) => [q * k, y * w]), by(l, 9, 5)), { rot: [0, 0, -PI / 2], at: [x, sag(x), 0] }), 'bone', { tint: bone }); s.add(limb([[x, sag(x) + .5, 0, .34, .2], [x + .2, sag(x) + 1.9 * k, -.3, .12, .08]], by(l, 5, 3)), 'bone', { tint: bone }); if (!l) for (const f of [-1, 1]) s.add(limb([[x, sag(x) + .2, f * .5, .22, .2], [x, sag(x) + .5, f * 1.7, .1, .1]], 4, [0, 1, 0]), 'bone', { tint: bone }); }
  // the rods that part the threads: two long bones on forks, a shuttle left in the shed with its thread trailing
  for (const [y, z, w] of [[9.3, .5, .3], [10.6, -.55, .24]]) s.add(limb([[-H - 1.4, y + .2, z, w * 2, w * 1.7], [-H - .5, y + .15, z, w, w], [0, y - .18, z, w * .86, w * .86], [H + .5, y + .1, z, w, w], [H + 1.4, y, z, w * 2.1, w * 1.7]].filter((_, i) => l < 2 || i % 2), by(l, 7, 5, 3), [0, 1, 0]), 'bone', { tint: bone });
  if (l < 2) s.add(limb(curve([[3.6, 11.1, .5, .16, .5], [5, 11.3, .4, .3, .34], [8, 11.9, .2, .3, .32], [9.6, 12.2, .1, .16, .52], [10, 12.3, .1, .1, .2]], by(l, 8, 5)), 6, [0, 0, 1]), 'bone', { tint: bone });
  // the threads, five to a weight; and the weights: the dead, wound up to the chin
  const G = 13, each = by(l, 6, 3, 1);
  for (let i = 0; i < G; i++) {
    const cx = -10.6 + i * 21.2 / (G - 1) + r.range(-.2, .2), down = i === 3 || i === 9, y = down ? .7 : r.range(2.2, 3.5), z = r.range(-.35, .35) + (down ? 1.6 : 0), top = y + (down ? .3 : 2.5), cut = i === 9;
    for (let j = 0; j < each; j++) { const x = cx + ((j + .5) / each - .5) * 1.7, shed = (j % 2 ? .5 : -.5), w = by(l, .035, .05, .11), y0 = hem(x) + .6, mid = cut ? 7.4 + r() * 2 : 9.8; if (r() < .05) continue;
      const line = l > 1 ? [[x, y0 + 1, 0], [lerp(cx, x, .3), top, z]] : cut ? [[x, y0, 0], [x + .15, mid, shed], [x + r.range(-.8, .8), mid - r.range(1, 3), shed + r.range(-.5, .9)]] : [[x, y0, 0], [x, mid, shed], [lerp(cx, x, .35), top + 2.4, z + shed * .3], [cx, top, z]];
      s.add(limb(line.map(p => [...p, w, w]), 3, [0, 0, 1], { cap: false }), 'silk', { tint: (a, b) => mul3([1.2, 1.24, 1.16], .7 + .4 * smooth(4, 14, b)), glow: (a, b) => .1 * smooth(5, 13, b) }); }
    if (l > 1) { s.add(limb([[cx, y, z, .4, .34], [cx, y + 1.8, z, .3, .26]], 3, [0, 0, 1], { cap: false }), 'silk', { tint: [.6, .64, .62] }); continue; }
    const lie = down ? { rot: [PI / 2 - .16, r.range(-.6, .6), 0], at: [cx, .44, z] } : { rot: [r.range(-.08, .08), r() * 6, r.range(-.08, .08)], at: [cx, y, z] }, R = [[0, .1, .09], [.14, .13, .12], [.45, .17, .15], [.72, .2, .17], [.95, .22, .17], [1.2, .27, .2], [1.42, .29, .19], [1.52, .13, .13], [1.58, .1, .11], [1.7, .125, .145], [1.84, .11, .13], [1.95, .03, .03]].filter((_, k) => !l || k % 2 || k === 8);
    s.add(put(limb(R.map(([t, a, b], k) => [sin(t * 2 + i) * .03, t, 0, a * 1.35 * (1 + (k % 2) * .09), b * 1.35 * (1 + (k % 2) * .09)]), by(l, 7, 5)), { ...lie, scale: 1.3 }), 'silk', { tint: (a, b, c) => mul3([.92, .92, .84], .6 + .5 * abs(sin(b * 9 + a * 3))) });
  }
  // the sheet itself: thin where it is only web (light comes through), thick and dark where somebody is in it
  const top = B - .4, at = (u, v) => { const x = (u - .5) * 22.6 * (1 - .035 * sin(v * PI)), y = lerp(top, hem(x), v); return [x, y]; }, nu = by(l, 120, 40, 6), nv = by(l, 80, 26, 3);
  let web = sheet((u, v) => { const [x, y] = at(u, 1 - v); return [x, y, (l > 1 ? 0 : woven(x, y) * .7) + noise(x * .35, y * .3, 0, 3) * .5 + sin(x * .9) * .16]; }, nu, nv, { width: 22.6, height: 14.4, double: false });
  if (l < 2) web = thin2(web, by(l, 2700, 620), by(l, .006, .03));
  const band = y => max(smooth(.22, .1, abs(y - 19.72)), smooth(.12, .05, abs(y - 19.25)), smooth(.25, .1, abs(y - 26.2)));       // (dark courses between the ranks)
  const light = (x, y) => { const k = 1 - woven(x, y); return (.09 + .25 * smooth(25, 12.5, y + abs(x) * .2)) * (.1 + .9 * k) * (.8 + noise(x * 1.2, y * 1.2, 0, 8) * .3) * (1 - .6 * band(y)); };
  const far = by(l, 1, 1.25, 1.7), dye = (x, y) => { const k = woven(x, y); return mul3(mix3([1.4, .98, .54], [.42, .36, .3], max(k, band(y) * .8)), .85 + noise(x * .5, y * 3, 0, 5) * .25); };
  s.add(web, 'silk', { tint: dye, glow: (x, y) => light(x, y) * far }); s.add(put(flip(web), { at: [0, 0, -.05] }), 'silk', { tint: (x, y) => mul3(dye(x, y), 1.1), glow: (x, y) => light(x, y) * 1.25 * far });
  s.shade({ reach: 3.4, dark: .34, bias: .12, rays: by(l, 32, 24, 16) });
  return candlelit(s, [[-7, 1.5, -5, 15, .3], [6, 1.5, -5.6, 15, .3], [0, 2, 6, 11, .16], [-15, 1.5, 7, 8, .3]], { most: .4 });
});
// A shuttle: a giant's long bone, notched, wound with web; and the ball the thread comes from.
parts.loom_shuttle = levels(l => {
  const s = new Shape(), bone = age({ base: BONE, foot: .5, size: .6, seed: 4 }), y = .52;
  s.add(limb(curve([[-2.9, y, 0, .3, .3], [-2.6, y, .1, .5, .46], [-2.1, y, 0, .27, .25], [0, y + .05, 0, .2, .2], [2.1, y, 0, .25, .24], [2.6, y, -.08, .5, .42], [2.95, y, .05, .24, .24]], by(l, 13, 7, 4)), by(l, 9, 6, 3), [0, 1, 0]), 'bone', { tint: bone });
  if (l < 2) { for (const [x, z] of [[-2.75, .3], [-2.75, -.26], [2.75, .26], [2.75, -.3]]) s.add(warp(lathe([[0, -.3], [.24, -.16], [.3, 0], [.22, .2], [0, .3]], by(l, 7, 5)), (a, b, c) => [a + x, b + y, c + z], 90), 'bone', { tint: bone }); }
  s.add(limb([[-1.35, y, 0, .16, .16], [-1.1, y, 0, .4, .4], [-.3, y, 0, .5, .48], [.5, y, 0, .46, .48], [1.15, y, 0, .36, .36], [1.4, y, 0, .16, .16]].filter((_, i) => l < 2 || i % 2 === 0), by(l, 10, 6, 4), [0, 1, 0]), 'silk', { tint: (a, b, c, nx, ny) => mul3([.9, .95, .9], .7 + .3 * ny) });
  return s.shade({ reach: 1 });
});
parts.loom_ball = levels(l => {
  const s = new Shape(), r = rng(9); s.add(carve(S.rough(S.ellipsoid([1.5, 1.36, 1.46], [0, 1.24, 0]), .07, .5, 3, 2), [-1.75, -.1, -1.75], [1.75, 2.8, 1.75], by(l, .16, .3, .6), by(l, 700, 180, 40), { floor: true }), 'silk', { tint: (x, y, z, nx, ny) => mul3([.95, 1, .95], .62 + .4 * ny) });
  if (l < 2) for (let i = 0; i < by(l, 16, 6); i++) { const a = r() * TAU, b = r.range(-1.1, 1.1), c = V3.unit([cos(a), b, sin(a)]), u = V3.unit(V3.cross(c, [.2, 1, .1])), w = V3.cross(c, u), p = []; for (let k = 0; k <= 9; k++) { const t = k / 9 * 4.4 + i, q = V3.add(V3.add([0, 0, 0], u, cos(t)), w, sin(t)); p.push([q[0] * 1.5, max(.05, 1.24 + q[1] * 1.37), q[2] * 1.46, .055, .055]); } s.add(limb(p, 3, c, { cap: false }), 'silk', { tint: [1.15, 1.2, 1.12] }); }
  return s.shade({ reach: 1.5 });
});

/* ================================================================ the Fallen Chandelier */
// Once it hung in the vault and lit a whole country. It came down on one side; the arms under it folded, the others stand up
// like a wheel, and half its candles have never gone out. Modelled as it hung, then laid as it lies (its face to +z).
const LAMP = { tilt: .52, up: 1.9 };
const lampLies = ([x, y, z, ...o]) => { const c = cos(LAMP.tilt), n = sin(LAMP.tilt); return [x, y * c - z * n + LAMP.up, y * n + z * c, ...o]; };
parts.chandelier = levels(l => {
  const s = new Shape(), r = rng(2), bronze = (x, y, z, nx, ny, nz) => { const g = smooth(-.15, .45, fbm(x * .5, y * .4, z * .5, 6) + ny * .15); return mul3(mix3([.72, .72, .55], [.95, 1.8, 1.75], g * .8), .8 + .3 * noise(x * 2, y * 2, z * 2, 4)); }, bone = age({ base: BONE, foot: 1, size: .8, seed: 9, lime: .2 });
  const lay = (m, hard = 50) => warp(m, (x, y, z) => { const p = lampLies([x, y, z]); return [p[0], max(p[1], -.2), p[2]]; }, hard), lit = [], wicks = [];
  // the stem: bulbs and rings one over another, a spike below that has gone into the ground
  const stem = [[0, -2.8], [.26, -2.3], [.5, -1.7], [.3, -1.3], [1, -.9], [1.55, 0], [1.3, .9], [.7, 1.3], [.62, 2.2], [1.05, 2.6], [1.1, 3], [.55, 3.4], [.5, 5.2], [.9, 5.9], [1.25, 6.8], [.8, 7.7], [.42, 8.2], [.4, 10.2], [.8, 10.6], [.75, 11], [.36, 11.4], [.3, 13], [.62, 13.4], [.5, 13.9], [0, 14.1]];
  s.add(lay(lathe(l > 1 ? [[0, -2.8], [1.55, 0], [.55, 3.4], [1.25, 6.8], [.4, 10], [0, 14.1]] : l ? stem.filter((_, i) => i % 2 === 0 || i === 5) : stem, by(l, 12, 7, 4)), 40), 'iron', { tint: bronze });
  // two tiers of arms, each a long S with a pan and a candle at its end
  const tier = (count, R, y0, y1, w, off, cup) => { for (let i = 0; i < count; i++) {
    const a = (i + off) / count * TAU, C = cos(a), N = sin(a), P = (q, y, k = w) => [N * q, y, C * q, k, k * .8], down = C > .55 && R > 9, missing = R > 9 && i === 8;
    // (the arms it fell on were pushed up through the ring)
    let pts = [P(1.1, y0 + .8), P(R * .32, y0 - .7), P(R * .62, y0 - .9, w * .9), P(R * .88, y0 + .4, w * .75), P(R, lerp(y0, y1, .7), w * .6), P(R * .985, y1, w * .5)]; if (down) pts = pts.map((p, k) => { const q = k / 5; return [p[0] * (1 - q * q * .1) + N * q * .4, p[1] + q * q * 4.4 * (C - .3), p[2] * (1 - q * q * .2), p[3], p[4]]; }); if (missing) pts = pts.slice(0, 4);
    if (l < 2 || R > 9) s.add(lay(limb(curve(pts, by(l, 9, 4, 2)), by(l, 6, 4, 3), [0, 1, 0], { cap: l < 2 }), 60), 'iron', { tint: bronze }); if (missing) continue;
    const end = pts[pts.length - 1], tip = lampLies(end);
    if (l < 2) {
      // a leaf of bone under each arm, a skull where it bends, a string of bones between it and the next
      s.add(lay(limb(curve([P(R * .3, y0 - 1.1, w * .9), P(R * .5, y0 - 2.1, w * .7), P(R * .66, y0 - 1.7, w * .35), P(R * .7, y0 - 1.1, w * .1)], by(l, 6, 3)), by(l, 5, 3), [0, 1, 0]), 60), 'bone', { tint: bone });
      s.add(put(lathe([[0, -.1], [cup * .7, .02], [cup * 1.1, .3], [cup * 1.16, .36], [cup * .5, .3], [cup * .4, .5], [0, .5]], by(l, 10, 6)), { at: [tip[0], max(.2, tip[1]), tip[2]], rot: down ? [.7 * C, 0, .5 * N] : [LAMP.tilt * .45, 0, 0] }), 'iron', { tint: bronze });
      if (R > 9 && !down) { const n = (i + 1 + off) / count * TAU, q0 = lampLies([N * R * .97, y1 - .3, C * R * .97]), q1 = lampLies([sin(n) * R * .97, y1 - .3, cos(n) * R * .97]), m = by(l, 9, 4), line = []; for (let k = 0; k <= m; k++) { const t = k / m; line.push([lerp(q0[0], q1[0], t), max(.12, lerp(q0[1], q1[1], t) - sin(t * PI) * 2.6), lerp(q0[2], q1[2], t), .17 + (k % 2) * .09, .17 + (k % 2) * .09]); } if (cos(n) < .55 && i !== 7) s.add(limb(line, by(l, 5, 3), [0, 1, 0]), 'bone', { tint: bone }); }
    }
    const on = !down && ((i * 5 + 1) % 7 < 5), h = (R > 9 ? 2.7 : 2) * r.range(.55, 1.15);
    if (down) continue; wicks.push([tip, h, cup, on, i]); if (on) lit.push([tip[0], tip[1] + h + 1, tip[2], 7, .34]);
  } };
  tier(14, 13, 1.6, 4.6, .52, .5, .8); tier(7, 6.6, 7.4, 9.6, .36, .2, .6);
  // the hoop that tied the arms, with ribs standing on it like a crown's points, and skulls between
  const hoop = [], M = by(l, 42, 21, 8); for (let k = 0; k <= M; k++) { const a = k / M * TAU; hoop.push([sin(a) * 9.3, .9 + max(0, cos(a) - .55) * 3, cos(a) * 9.3, .3, .5]); }
  s.add(lay(limb(hoop, by(l, 5, 4, 3), [0, 1, 0], { cap: false }), 60), 'iron', { tint: bronze });
  if (l < 2) for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, C = cos(a), N = sin(a), y = 1 + max(0, C - .55) * 3; s.add(lay(limb(curve([[N * 9.3, y, C * 9.3, .24, .16], [N * 9.9, y + 1.5, C * 9.9, .2, .14], [N * 9.5, y + 2.9, C * 9.5, .04, .04]], by(l, 5, 2)), by(l, 5, 3), [N, 0, C]), 60), 'bone', { tint: bone }); s.add(lay(put(skullish(l), { at: [sin(a + .22) * 9.7, y + .15, cos(a + .22) * 9.7], rot: [0, a + .22, 0], scale: 1.25 }), 60), 'bone', { tint: (...p) => mul3(bone(...p), .85) }); }
  // its chain, down behind it over the ground
  if (l < 2) { let p = lampLies([0, 14.6, 0]), d = [.25, -.2, -1]; for (let k = 0; k < 9; k++) { d = V3.unit([d[0] + .1, p[1] > 1.4 ? d[1] - .5 : 0, d[2] + (k > 4 ? .35 : 0)]); p = V3.add(p, d, 1.05); if (p[1] < .4) p[1] = k % 2 ? .32 : .75; const w = V3.unit(V3.cross(d, k % 2 ? [0, 1, .1] : [1, .2, 0])), n = by(l, 10, 6), q = []; for (let t = 0; t <= n; t++) q.push([...V3.add(V3.add(p, d, cos(t / n * TAU) * 1.4), w, sin(t / n * TAU) * .75), .24, .24]); s.add(limb(q, by(l, 4, 3), V3.cross(d, w), { cap: false }), 'iron', { tint: bronze }); p = V3.add(p, d, 1.05); } }
  s.shade({ reach: 4, dark: .26, bias: .08, rays: by(l, 40, 32, 24) }); candlelit(s, [...lit, [0, 2.4, 9, 9, .2]], { most: .45 });
  return light(s, wicks.map(([p, h, cup, on, i]) => taper(s, p[0], max(.3, p[1] + .35), p[2], h, cup * .44, l, { lit: on, seed: i, size: by(l, 1, 1.05, 1.5), tilt: [noise(i, 1, 1, 3) * .12, noise(i, 2, 1, 3) * .12] })), l);
});

/* ================================================================ the Lung */
// Two lobes of dark sponge that still draw breath, and the windpipe between them: a pipe of pale rings that stands open to the
// vault and forks into an arch one walks under. The lobes are parts of their own (they swell); each looks inward along +x.
const lobe = (kind) => levels(l => {
  const two = kind === 1, body = S.blend(2.2, S.ellipsoid([7.2, 13, 8.4], [-.8, 11.2, 0]), S.ellipsoid([8, 7, 9.4], [-.2, 5.4, .4]), S.ellipsoid([5, 6, 5.4], [-.4, 18, -.6])), inner = S.plane([-1, 0, 0], -5.6 - .0), notch = S.ellipsoid([5.4, 5.2, 6], [7.4, 7, 6.6]);
  // the clefts between its lobes, slanting down toward the front
  const cleft = (y0, k) => (x, y, z) => abs(y - y0 - z * k - noise(x * .2, 0, z * .2, 4) * 1.2) - .1, cut = two ? [cleft(12.4, -.62)] : [cleft(14.6, -.34), cleft(8.8, -.7)], groove = (x, y, z) => { let g = 0; for (const c of cut) g = max(g, smooth(.95, 0, c(x, y, z))); return g; };
  const cell = (x, y, z) => { const n = abs(noise(x * .62, y * .62, z * .62, 3)), m = noise(x * 1.35, y * 1.35, z * 1.35, 8); return smooth(.32, 0, n) * .34 + max(0, m) * .2; };
  const f0 = S.both(body, S.plane([1, .1, 0], 6)), f = (x, y, z) => { const d = f0(x, y, z); if (d > 2.4 || d < -3) return d; return d + groove(x, y, z) * 1.25 + (l > 1 ? 0 : cell(x, y, z)) * smooth(-1, 1, y) + fbm(x / 3.4, y / 3.4, z / 3.4, 6) * .5; };
  const solid = two ? S.carve(1.2, f, notch) : f, s = new Shape();
  s.add(carve(solid, [-9.4, -.6, -11], [8.4, 26, 11], by(l, .42, .7, 1.4), by(l, 6400, 1500, 130), { floor: true, error: by(l, .008, .03, .25), hard: by(l, 52, 65, 85) }), 'hide', { tint: (x, y, z, nx, ny, nz) => { const c = cell(x, y, z), g = groove(x, y, z), v = .9 + fbm(x / 4, y / 5, z / 4, 9) * .7, top = smooth(-.2, .8, ny); return mul3(mix3([.42, .66, .92], [.95, 1.35, 1.6], smooth(.3, .02, c) * .45 + top * .35), v * (1 - g * .6) * (.55 + .45 * smooth(0, 4, y))); } });
  // the pale tree of its airways, crept out over the skin from the root (at the inner side)
  if (l < 2) { const r = rng(kind * 7), grad = p => V3.unit([solid(p[0] + .2, p[1], p[2]) - solid(p[0] - .2, p[1], p[2]), solid(p[0], p[1] + .2, p[2]) - solid(p[0], p[1] - .2, p[2]), solid(p[0], p[1], p[2] + .2) - solid(p[0], p[1], p[2] - .2)]), land = p => { for (let k = 0; k < 4; k++) p = V3.add(p, grad(p), -solid(...p)); return p; };
    const grow = (p, d, w, n, deep) => { const line = [[...p, w, w]]; for (let k = 0; k < n; k++) { const g = grad(p); d = V3.unit(V3.add(V3.add(d, g, -V3.dot(d, g)), [0, r.range(-.3, .3), r.range(-.3, .3)], .9)); p = land(V3.add(p, d, 1.25)); w *= .86; line.push([...p, w, w * .8]); if (deep && k > 0 && r() < .62) { const side = V3.cross(d, g), f = r() < .5 ? 1 : -1; grow(p, V3.unit(V3.add(d, side, f * 1.1)), w * .74, by(l, 4, 2), deep - 1); } } s.add(limb(line, by(l, 5, 3), [0, 0, 1], { cap: false }), 'bone', { tint: [.74, .82, .8] }); };
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; grow(land([5.6, 13 + sin(a) * 1.4, cos(a) * 1.6]), [-.2, sin(a), cos(a)], .34, by(l, 8, 5), l ? 0 : 1); } }
  s.shade({ reach: 5, dark: .2, bias: .1, rays: by(l, 40, 32, 24) });
  return candlelit(candlelit(s, [[7.5, 3, 0, 13, .16], [6, 14, 6, 9, .05]], { hue: CORPSE, most: .3 }), [[1, 1.5, two ? 11.5 : -11.5, 9, .22]]);
});
parts.lung_lobe_a = lobe(1);
parts.lung_lobe_b = lobe(2);
parts.lung_windpipe = levels(l => {
  const s = new Shape(), seg = by(l, 12, 8, 4), pale = age({ base: [.98, 1, .92], foot: 0, size: 1, seed: 5, run: .7, lime: .2 });
  // a pipe: a skin and its rings, open at the back as a windpipe's are
  const pipe = (pts, n, rings) => { const c = curve(pts, n); s.add(limb(c, seg, [0, 0, 1], { cap: false, hard: 80 }), 'hide', { tint: (x, y, z) => mul3([.6, .9, 1.1], .75 + noise(x, y, z, 3) * .3) }); if (l > 1) return; const t = curve(pts, rings); for (let k = 1; k < rings; k++) { const p = t[k], d = V3.unit(V3.sub(t[k + 1], t[k - 1])), u = V3.unit(V3.cross([0, 0, 1], d)), v = V3.cross(d, u), R = p[3] * 1.02, m = by(l, 11, 6), line = []; for (let q = 0; q <= m; q++) { const a = (q / m - .5) * 4.9 + PI / 2, e = 1 + noise(k, q * .5, 0, 5) * .05; line.push([...V3.add(V3.add(p, u, cos(a) * R * e), v, sin(a) * R * e), .34 * sin(clamp(q / m, .04, .96) * PI) ** .4, .24]); } s.add(limb(line, by(l, 5, 3), d), 'bone', { tint: pale }); } };
  pipe([[.3, 15.6, 0, 2.2, 2.1], [-.1, 20, -.2, 2.15, 2.05], [.3, 26, .1, 2.2, 2.1], [.1, 31, 0, 2.3, 2.2]], by(l, 10, 5, 2), 13);
  pipe([[.4, 17.4, 0, 2.1, 2], [-2.2, 14.8, .1, 1.9, 1.8], [-4.8, 13.4, .2, 1.7, 1.6], [-8.4, 13, 0, 1.6, 1.5]], by(l, 8, 5, 2), 7); pipe([[-.2, 17.4, 0, 2.1, 2], [2.4, 15.1, -.1, 1.9, 1.8], [5, 14, -.2, 1.7, 1.6], [8.6, 13.4, 0, 1.6, 1.5]], by(l, 8, 5, 2), 7);
  // the throat's own bones on top: a shield of gristle, two horns, and the dark opening
  if (l < 2) { const f = S.cut(S.rough(S.blend(.7, S.ellipsoid([3.1, 3.1, 2.9], [.1, 33, .2]), S.limb([-1.9, 34, -.8], [-3.2, 38.6, -1.8], .75, .22), S.limb([2.1, 34, -.8], [3.5, 38, -1.6], .75, .2), S.limb([0, 31.8, 2.4], [0, 35.4, 3.5], .8, .4)), .16, .9, 4, 2), S.limb([.1, 30, 0], [.1, 38, -.4], 1.85, 2.2)); s.add(carve(f, [-4.6, 29.6, -4], [5, 39.4, 5], by(l, .3, .5), by(l, 1500, 380), { hard: 55, error: .012 }), 'bone', { tint: (...p) => mul3(pale(...p), .92) }); }
  else for (const e of [-1, 1]) s.add(limb([[e * 1.6, 30.5, 0, 1.4, 2.2], [e * 2.1, 34.6, -.6, .8, 1.1], [e * 3.4, 38.4, -1.7, .2, .2]], 3), 'bone', { tint: BONE });
  // threads of slime down from the arch, each with a cold drop of light at its end
  const wicks = []; if (l < 2) for (const [x, y, len] of [[-4.6, 11.8, 3.2], [-2.6, 12.9, 5.4], [-.7, 14.2, 3.9], [1.2, 14, 6.6], [3, 13.2, 4.2], [5.4, 12.4, 2.8]]) { s.add(limb([[x, y + .6, 0, .14, .14], [x + .06, y - len * .5, .05, .05, .05], [x, y - len, 0, .05, .05]], 3, [1, 0, 0], { cap: false }), 'silk', { tint: [.7, 1.1, 1.05], glow: .05 }); wicks.push([x, y - len, 0]); }
  s.shade({ reach: 4, dark: .24, bias: .08, rays: by(l, 40, 32, 24) }); candlelit(s, [[0, 9, 0, 12, .22], [0, 36, 0, 7, .5]], { hue: CORPSE, most: .3 });
  for (const [x, y, z, k] of l > 1 ? [[0, 35, 0, 2.6]] : [[.5, 33.2, .2, 1.5], [-.7, 32.6, -.4, 1.1], [.1, 34.4, -.5, .8]]) s.add(lathe([[0, -k], [k * .8, -k * .2], [k * .7, k * .5], [0, k]], by(l, 9, 6, 4)), 'silk', { at: [x, y, z], tint: [.7, 2, 1.8], glow: .5 });
  for (const [x, y, z] of wicks) s.add(lathe([[0, -.26], [.17, -.12], [.13, .06], [0, .3]], by(l, 6, 4)), 'silk', { at: [x, y, z], tint: [.7, 2, 1.8], glow: .75 });
  return s;
});

/* ---------------------------------------------------------------- */
await build(parts);
