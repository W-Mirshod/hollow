// The Hollow: the shapes of the Rib Cathedral, the four altars and the forecourt (public/abyss/nave.js puts them down).
//   node scripts/abyss/build/nave.mjs [part ...]
// The cage's own lines come from nave.js (P.CAGE), so that what is built here stands where the rules say it does. Thin and
// repeated things are written for all three levels of detail; sculpture is carved once and thinned.
import { createRequire } from 'node:module';
import { Shape, box, lathe, tube, sheet as kitSheet, extrude, carve, S, rng, noise, fbm, ridged, warp, split, normals, boxUV, put, clamp, lerp, smooth, thin, flame, build } from '../kit.mjs';

const require = createRequire(import.meta.url), P = require('../../../public/abyss/map.js'); require('../../../public/abyss/nave.js');
const { RIBS, rib, spine } = P.CAGE, TAU = Math.PI * 2;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, k) => typeof k === 'number' ? [a[0] * k, a[1] * k, a[2] * k] : [a[0] * k[0], a[1] * k[1], a[2] * k[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const by = (l, ...v) => v[Math.min(l, v.length - 1)], levels = fn => () => [fn(0), fn(1), fn(2)];
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const merge = (...list) => { const m = blank(); for (const q of list) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
const keys = (list, k) => { for (let j = 1; j < list.length; j++) if (k <= list[j][0]) { const [a, b] = [list[j - 1], list[j]], t = (k - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], t * t * (3 - 2 * t)); } return list[list.length - 1][1]; };

// A carved shape at a lower level: its seams closed first (they would hold the thinning back), its texture laid on again after.
function fewer(m, count, error = 1) {
  const at = new Map(), o = blank(), to = []; for (let v = 0; v < m.p.length / 3; v++) { const key = m.p.slice(v * 3, v * 3 + 3).map(q => Math.round(q * 1e3)).join(), j = at.get(key); if (j !== undefined) { to.push(j); continue; } at.set(key, o.p.length / 3); to.push(o.p.length / 3); o.p.push(...m.p.slice(v * 3, v * 3 + 3)); o.n.push(...m.n.slice(v * 3, v * 3 + 3)); o.uv.push(0, 0); }
  for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [to[m.i[t]], to[m.i[t + 1]], to[m.i[t + 2]]]; if (a !== b && b !== c && c !== a) o.i.push(a, b, c); }
  return boxUV(normals(thin(o, count | 0, error), 75));
}

/* ---------------------------------------------------------------- colours: what a thousand years of candles did */
const IVORY = [.95, .9, .8], AGED = [.62, .57, .49], SOOT = [.2, .2, .21], DAMP = [.4, .47, .47], WAX = [1.02, .95, .78], IRON = [.62, .58, .55];
// Old bone: patches, grooves gone dark, damp at the foot. size: how large its marks are, foot: how high the damp rises.
const old = ({ base = IVORY, size = 1, foot = 1, dark = .5, seed = 5, soot = null } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul3(base, 1 + fbm(x / size, y / size, z / size, seed) * .3);
  c = mix3(c, mul3(base, [.52, .46, .38]), smooth(.15, .7, ridged(x / size * .8, y / size * .5, z / size * .8, seed + 4)) * dark);
  c = mix3(c, mul3(base, DAMP), smooth(foot, 0, y + noise(x / size, 1, z / size, seed + 9) * foot * .6) * .6);
  if (ny < -.3) c = mul3(c, .8); if (soot) c = mix3(c, SOOT, soot(x, y, z, nx, ny, nz)); return c;
};

/* ---------------------------------------------------------------- the great ribs */
// A long bone through `at(k)` = { p, side, out, w, t }: the middle, the ways its breadth and its thickness lie, half of each.
// Its inner face carries the groove a real rib has. Broken ends are jagged, with the dark marrow set back in them.
function bone(at, rings, seg, { from = 0, to = 1, jag0 = 0, jag1 = 0, seed = 1, groove = .3 } = {}) {
  const m = blank(), marrow = blank(); let run = 0, last = null; const P0 = [], ring = [];
  for (let k = 0; k <= rings; k++) {
    const u = lerp(from, to, k / rings), q = at(u), dir = unit(cross(q.side, q.out)); if (last) run += Math.hypot(...sub(q.p, last)); last = q.p; const row = [];
    for (let s = 0; s <= seg; s++) {
      const a = (s % seg) / seg * TAU, c = Math.cos(a), e = Math.sin(a), n = 2 / 2.3; let x = Math.sign(c) * Math.abs(c) ** n * q.w, y = Math.sign(e) * Math.abs(e) ** n * q.t;
      if (e < -.5) y += q.t * groove * smooth(-.5, -1, e) * (c > -.1 ? 1.5 : .5);                      // the groove, on the side that looks in
      const rough = 1 + fbm(q.p[0] / 5 + c * 1.3, q.p[1] / 5 + seed, q.p[2] / 5 + e * 1.3, seed, 3) * .13; x *= rough; y *= rough;
      let end = 0; if (jag0 && k === 0) end = -jag0 * (.5 + .9 * noise(c * 2.3, e * 2.3, seed, 31)); if (jag1 && k === rings) end = jag1 * (.5 + .9 * noise(c * 2.3, e * 2.3, seed + 5, 33));
      const v = add(add(add(q.p, q.side, x), q.out, y), dir, end); row.push(m.p.length / 3); m.p.push(...v); m.n.push(0, 1, 0); m.uv.push(s / seg * Math.max(1, Math.round((q.w + q.t) * 3 / 1.6)) * 1.6, run);
    }
    ring.push(row); P0.push({ q, dir });
    if (k) for (let s = 0; s < seg; s++) { const a = ring[k - 1][s], b = ring[k - 1][s + 1], c = ring[k][s], d = ring[k][s + 1]; m.i.push(a, b, d, a, d, c); }
  }
  for (const [k, j] of [[0, jag0], [rings, jag1]]) if (j) {
    const { q, dir } = P0[k], s0 = k ? -1 : 1, wall = [], M = marrow, mid = add(q.p, dir, s0 * j * .9);
    for (let s = 0; s <= seg; s++) { const v = m.p.slice(ring[k][s] * 3, ring[k][s] * 3 + 3), inn = add(add(q.p, sub(v, q.p), .66), dir, s0 * j * .35), deep = add(add(q.p, sub(v, q.p), .5), dir, s0 * j * .85); wall.push([v, inn, deep].map(p => { M.p.push(...p); M.n.push(0, 1, 0); M.uv.push(p[0] + p[2], p[1]); return M.p.length / 3 - 1; })); }
    M.p.push(...mid); M.n.push(0, 1, 0); M.uv.push(0, 0); const c = M.p.length / 3 - 1;
    for (let s = 0; s < seg; s++) for (let r = 0; r < 3; r++) { const [a, b] = [wall[s][r], wall[s + 1][r]], [d, e] = r < 2 ? [wall[s][r + 1], wall[s + 1][r + 1]] : [c, c]; const f = r < 2 ? [a, d, e, a, e, b] : [a, d, b]; if (k) for (let t = 0; t < f.length; t += 3) [f[t + 1], f[t + 2]] = [f[t + 2], f[t + 1]]; M.i.push(...f); }
  }
  // (turned the right way round, whichever way the line runs)
  const right = q => q.i.length ? normals(q, 100) : q;
  let vol = 0; for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [0, 1, 2].map(j => sub(m.p.slice(m.i[t + j] * 3, m.i[t + j] * 3 + 3), P0[rings >> 1].q.p)); vol += dot(a, cross(b, c)); }
  const turn = q => { if (vol < 0) for (let t = 0; t < q.i.length; t += 3) [q.i[t + 1], q.i[t + 2]] = [q.i[t + 2], q.i[t + 1]]; return right(q); };
  return { m: turn(m), marrow: turn(marrow) };
}
// The frame of rib r at k: breadth along the ring at its foot, along the spine at its head.
const WIDE = [[0, 2.05], [.05, 1.6], [.2, 2], [.42, 2.25], [.7, 1.7], [.9, 1.15], [1, 1.5]], DEEP = [[0, 1.6], [.05, 1.25], [.3, 1.45], [.6, 1.2], [.88, .85], [1, 1.1]];
function frame(r, k) {
  const e = .004, a = rib(r, Math.max(0, k - e)), b = rib(r, Math.min(1, k + e)), p = rib(r, k), T = unit([b.x - a.x, b.y - a.y, b.z - a.z]), foot = [Math.cos(r.a), 0, Math.sin(r.a)], top = [0, 0, Math.sin(r.a) > 0 ? 1 : -1];
  const twist = Math.sin(r.i * 1.9) * .22 * Math.sin(k * 3), raw = unit(mix3(foot, top, smooth(.3, .95, k))), side = unit(sub(raw, mul3(T, dot(raw, T)))), out = cross(T, side), o = add(mul3(out, Math.cos(twist)), side, Math.sin(twist)), sd = add(mul3(side, Math.cos(twist)), out, -Math.sin(twist));
  return { p: [p.x, p.y, p.z], T, side: unit(sd), out: unit(o), w: keys(WIDE, k) * (1 + Math.sin(r.i * 4.3) * .08), t: keys(DEEP, k) };
}
const BONE = (x, y, z, nx, ny, nz) => {                                    // pale at the foot where candles and hands are, smoked above
  let c = old({ size: 7, foot: 2.5, dark: .42, seed: 11 })(x, y, z, nx, ny, nz); const h = smooth(8, 74, y + noise(x / 9, y / 9, z / 9, 21) * 14); c = mix3(c, mul3(c, [.5, .53, .57]), h);
  return mix3(c, mul3(c, [.42, .4, .4]), smooth(.1, .8, noise(x / 2.6, y / 21, z / 2.6, 23)) * .5);
};
// A blade that grows out of a bone and curves away: the hook of a bird's rib, a thorn, a process of the spine.
function hook(p, dir, bend, len, w, t, wide, seg = 5, n = 4) {
  const pts = [], side0 = unit(cross(dir, wide)); const m = blank(); let run = 0;
  for (let k = 0; k <= n; k++) { const u = k / n, c = add(add(p, dir, len * u), bend, len * u * u * .55), taper = (1 - u) ** .8 * (1 + .5 * (1 - u) ** 5), T = unit(add(dir, bend, 1.1 * u)), a = unit(sub(wide, mul3(T, dot(wide, T)))), b = cross(T, a); run = len * u; pts.push(c); for (let s = 0; s <= seg; s++) { const q = s / seg * TAU, x = Math.cos(q) * w * taper, y = Math.sin(q) * t * taper; m.p.push(...add(add(c, a, x), b, y)); m.n.push(0, 1, 0); m.uv.push(s / seg * 1.6, run); if (k && s < seg) { const o = k * (seg + 1) + s, j = o - seg - 1; k === n ? m.i.push(j, j + 1, o) : m.i.push(j, j + 1, o + 1, j, o + 1, o); } } }
  return normals(m, 70);
}
// Old skin between two ribs, from k0 to k1 of their height: held at its corners, drawn in between them like a bat's wing,
// torn through. waist: how far its two free edges come together in the middle.
function web(ra, rb, k0, k1, nu, nv, seed, { sag = 3, torn = .3, waist = [.5, .1] } = {}) {
  const j = (a, b, n) => noise(a * 3.7 + seed, b * 3.1, n, 45), fn = (u0, v0) => {
    const u = clamp(u0 + (u0 > .01 && u0 < .99 ? j(u0 * nu, v0 * nv, 1) * .42 / nu : 0)), v = clamp(v0 + j(u0 * nu, v0 * nv, 2) * .42 / nv * (v0 < .99 ? 1 : 0), -.12, 1), s = Math.sin(u * Math.PI) ** .8, lo = k0 + (k1 - k0) * waist[0] * s, hi = k1 - (k1 - k0) * waist[1] * s;
    const k = clamp(lerp(lo, hi, v), .02, .97), a = frame(ra, k), b = frame(rb, k), p = mix3(a.p, b.p, u);
    return add(add(p, unit(add(a.out, b.out)), -sag * s * (.4 + .6 * v) + noise(u * 5, v * 6, seed, 41) * .9 * s), [0, -1, 0], s * 1.4);
  };
  const m = kitSheet(fn, nu, nv, { width: 9, height: 18, double: false }), keep = [];
  for (let q = 0; q < nv; q++) for (let i = 0; i < nu; i++) for (let t = 0; t < 2; t++) { const hole = nu > 3 && noise((i + t * .5) * .8 + seed, q * .62, seed, 43) > .62 - torn + (i === 0 || i === nu - 1 ? .3 : 0) + .4 * q / nv; if (!hole) keep.push(...m.i.slice((q * nu + i) * 6 + t * 3, (q * nu + i) * 6 + t * 3 + 3)); }
  const n = normals({ ...m, i: keep }, 180); return merge(n, flip(n));
}
const SKIN = (x, y, z) => { const k = fbm(x / 6, y / 6, z / 6, 51); return mul3(mix3([.95, .8, .62], [.42, .36, .34], smooth(-.3, .5, k)), lerp(1, .55, smooth(30, 74, y))); };

/* ---------------------------------------------------------------- the cage in four quarters, and the spine */
const quarter = (x, z) => l => {
  const s = new Shape(), ribs = RIBS.filter(r => Math.sign(Math.sin(r.a)) === x && Math.sign(-Math.cos(r.a)) === z);
  for (const r of ribs) {
    const from = r.whole ? 0 : .8, g = bone(k => frame(r, k), r.whole ? by(l, 38, 18, 9) : by(l, 8, 4, 2), by(l, 14, 8, 5), { from, jag0: r.whole ? 0 : 2.6, seed: r.i + 1 });
    s.add(g.m, 'bone', { tint: BONE }); if (g.marrow.i.length) s.add(g.marrow, 'bone', { tint: [.24, .21, .19] });
    // hooks that reach back over the next rib, thorns along the outer edge
    const back = r.i % 2 ? 1 : -1;
    for (const [k, len] of r.whole ? [[.3 + r.i % 3 * .03, 8.5], [.52 + r.i % 4 * .02, 7]] : []) { const f = frame(r, k), d = unit(add(add(mul3(f.side, back * .8), f.T, .8), f.out, .3)); s.add(hook(add(f.p, f.side, back * f.w * .6), d, unit(add(f.T, f.out, -.35)), len, 1.7, .5, f.T, by(l, 6, 4, 3), by(l, 5, 3, 2)), 'bone', { tint: BONE }); }
    if (l < 2) for (let k = r.whole ? .5 : .84, j = 0; k < .96; k += l ? .1 : .052, j++) { const f = frame(r, k); s.add(hook(add(f.p, f.out, f.t * .7), unit(add(f.out, f.T, -.25)), unit(mul3(f.T, 1)), 1.7 + noise(j, r.i, 1, 61) * .8, .5, .24, f.T, 4, 2), 'bone', { tint: BONE }); }
  }
  // old skin and web between neighbours, high up; none over the four ways, so that the Heart is seen from them
  for (let j = 0; j + 1 < ribs.length; j++) {
    const [a, b] = [ribs[j], ribs[j + 1]]; if (!a.whole || !b.whole) continue;
    s.add(web(a, b, .46 + (a.i * 7 % 5) * .03, .9, by(l, 9, 5, 3), by(l, 10, 5, 2), a.i + 1, { torn: .3 }), 'hide', { tint: SKIN });
    if (a.i % 2 === 0) s.add(web(a, b, .2, .42, by(l, 8, 4, 2), by(l, 6, 3, 1), a.i + 30, { sag: 1.6, torn: .25, waist: [.42, .34] }), 'hide', { tint: SKIN });
    if (l < 2) for (let q = 0; q < by(l, 9, 4); q++) { const u = noise(q * 3.1, a.i, 2, 71) * .5 + .5, k = .22 + u * .5, f = frame(a, k), g = frame(b, k + noise(q, a.i, 5, 73) * .1), n = by(l, 4, 2), pts = []; for (let t = 0; t <= n; t++) { const w = t / n, p = mix3(f.p, g.p, w); pts.push([p[0], p[1] - Math.sin(w * Math.PI) * (1 + u * 3), p[2], .05 + .04 * u]); } s.add(tube(pts, 3, { cap: false }), 'silk', { tint: [.7, .74, .72] }); }
  }
  return s.shade({ rays: 24, reach: 14, dark: .42, ground: false, bias: .2 });
};

const parts = {}, middle = (name, all) => {                                  // (a shape turns and is culled round its own middle: nave.js puts it back)
  const b = all[0].bounds, mx = (b.min[0] + b.max[0]) / 2, mz = (b.min[2] + b.max[2]) / 2; console.log(`${name}: middle ${mx.toFixed(2)}, ${mz.toFixed(2)}`);
  for (const s of all) for (const g of s.groups.values()) for (let k = 0; k < g.p.length; k += 3) { g.p[k] -= mx; g.p[k + 2] -= mz; } return all;
};
for (const [name, x, z] of [['cage_ne', 1, -1], ['cage_se', 1, 1], ['cage_sw', -1, 1], ['cage_nw', -1, -1]]) parts[name] = () => middle(name, levels(quarter(x, z))());

/* ---------------------------------------------------------------- vertebrae */
// One of the beast's, its body's radius 1, its axis along z, spine up. lean: how far the blade over it lies back.
const vertebra = (seed = 1, { lean = .8, blade = 2.7, wings = 2, short = .8, worn = .05 } = {}) => {
  const body = (x, y, z) => { const t = Math.abs(z) / .62, r = 1 - .16 * (1 - Math.min(1, t * t)) + .03 * Math.sin(Math.atan2(y, x) * 7 + seed); return Math.max(Math.hypot(x, y * 1.08) - r, Math.abs(z) - .62 + .1 * smooth(.75, 0, Math.hypot(x, y))); };
  const thinIn = (f, axis, k) => (x, y, z) => f(axis === 0 ? x * k : x, y, axis === 2 ? z * k : z) / (1 + (k - 1) * .6);
  // (never upright and level: a blade with two arms would read as a cross. The wings sweep up like horns, one is shorter)
  const wing = (q, len) => { const a = [q * .6, 1.02, -.05], b = [q * (.6 + 1.02 * len * wings / 2), 1.02 + 1.18 * len, -.1 - .62 * len]; return thinIn(S.blend(.12, S.limb(a, b, .3, .2), S.ellipsoid([.2, .3, .4], b)), 2, 1.25); };
  const arch = S.cut(S.ellipsoid([.72, .72, .52], [0, 1.18, -.1]), S.limb([0, 1.16, -2], [0, 1.2, 2], .34)), tip = [0, blade, -lean], spike = thinIn(S.blend(.15, S.limb([0, 1.6, -.1], tip, .5, .42), S.ellipsoid([.46, .26, .62], tip)), 0, 2.4);
  const f = S.blend(.16, body, arch, spike, wing(1, 1), wing(-1, short), S.ellipsoid([.17, .3, .2], [.5, 1.36, .5]), S.ellipsoid([.17, .3, .2], [-.5, 1.36, .5]));
  return S.rough(f, worn, .55, seed + 60);
};
const vertebraMesh = (count, o, seed) => carve(vertebra(seed, o), [-2.6, -1.2, -2.2], [2.6, 5, 1.1], count > 900 ? .085 : .13, count, { error: count > 900 ? .01 : .06 });

parts.cage_spine = () => {
  const N = 24, z0 = -39, z1 = 37, kinds = [0, 1, 2].map(q => { const m = vertebraMesh(180, { blade: 3.3 + q * .5, lean: 1 + q * .25 }, q + 3); return [m, fewer(m, 70)]; });
  return middle('cage_spine', [0, 1, 2].map(l => {
    const s = new Shape(), pts = [];
    for (let k = 0; k < N; k++) {
      const u = k / (N - 1), z = lerp(z0, z1, u), p = spine(z), q = spine(z + .5), yaw = Math.atan2(q.x - p.x, .5), pitch = -Math.atan2(q.y - p.y, .5), r = 1.35 + .95 * Math.sin(u * Math.PI) ** .7 + noise(k, 1, 1, 81) * .1;
      const last = k === 0 || k === N - 1, at = [p.x + noise(k, 5, 2, 82) * .3, p.y - (last ? 1.2 : 0), z]; pts.push([at[0], at[1], at[2], r * .8]);
      if (l < 2) s.add(kinds[k % 3][l], 'bone', { at, rot: [pitch, yaw, noise(k, 3, 7, 83) * .22 + (last ? .5 : 0)], scale: [r, r, r * (z1 - z0) / N / 2.1 / 1.24 * .92], tint: BONE });
      else s.add(hook([at[0], at[1] + r * .6, z], [0, .93, -.36], [0, 0, -.3], r * 2.6, r * .8, r * .34, [0, 0, 1], 3, 1), 'bone', { tint: BONE });
      if (l < 2 && k && k < N - 1) for (const e of [-1, 1]) if (l === 0 || k % 2) { const g = spine(lerp(z0, z1, (k + 1) / (N - 1))); s.add(tube([[p.x + e * r * 1.7, p.y + r * 1.1, z, .16], [(p.x + g.x) / 2 + e * r * 1.5, (p.y + g.y) / 2 + r * .7, (z + g.z) / 2, .1], [g.x + e * r * 1.7, g.y + r * 1.1, g.z, .16]], 3, { cap: false }), 'hide', { tint: [.5, .42, .36] }); }
    }
    if (l === 2) s.add(tube(pts.filter((_, k) => k % 3 === 0 || k === N - 1).map(p => [p[0], p[1], p[2], p[3] * 1.25]), 5), 'bone', { tint: BONE });
    return s.shade({ rays: 24, reach: 8, dark: .4, ground: false, bias: .15 });
  }));
};

/* ---------------------------------------------------------------- small bones, laid and hung */
// A long bone from a to b, r its shaft's radius; a skull .2 m high looking to +z, foot at 0, at three sizes of effort.
const shaft = (a, b, r, l = 0) => { const at = l === 0 ? [[0, 1.2], [.06, 1.9], [.18, .95], [.82, .95], [.94, 1.9], [1, 1.2]] : l === 1 ? [[0, 1.7], [.14, 1], [.86, 1], [1, 1.7]] : [[0, 1.4], [1, 1.4]]; return tube(at.map(([t, k]) => [...mix3(a, b, t), r * k]), by(l, 5, 4, 3), { cap: !l }); };
const skullField = S.carve(.02, S.blend(.03, S.ellipsoid([.075, .072, .095], [0, .135, -.012]), S.ellipsoid([.058, .05, .05], [0, .085, .048]), S.box([.036, .03, .03], [0, .03, .058], .016), S.ellipsoid([.075, .016, .03], [0, .106, .055])), S.ellipsoid([.022, .02, .03], [.031, .1, .092]), S.ellipsoid([.022, .02, .03], [-.031, .1, .092]), S.ellipsoid([.012, .02, .02], [0, .07, .1]));
const SKULL = [150, 56, 22].map((n, l) => carve(skullField, [-.1, -.02, -.13], [.1, .23, .14], by(l, .0125, .02, .034), n, { error: by(l, .02, .06, .2) }));
const skullTint = (k = 1, seed = 1) => (x, y, z, nx, ny, nz) => mul3([1, .94, .82], k * (.86 + .22 * noise(x * 9, y * 9, z * 9, seed)) * (ny < -.4 ? .7 : 1));
const skull = (s, l, x, y, z, yaw, size = 1, { pitch = 0, roll = 0, k = 1 } = {}) => s.add(SKULL[l], 'bone', { at: [x, y, z], rot: [pitch, yaw, roll], scale: size, tint: skullTint(k, Math.round(x * 97 + z * 31)) });
// uv spread or drawn together: a relief made for a cliff, on a panel one stands before.
const uvBy = (m, k) => ({ ...m, uv: m.uv.map(v => v * k) });
const STONE = (base = [.86, .86, .84], foot = .7, seed = 7) => (x, y, z, nx, ny, nz) => { let c = mul3(base, 1 + fbm(x * 1.1, y * 1.1, z * 1.1, seed) * .34); c = mix3(c, mul3(base, DAMP), smooth(foot, 0, y + noise(x * 2, 0, z * 2, seed) * foot * .5) * .7); return ny > .7 ? mul3(c, 1.1) : ny < -.4 ? mul3(c, .7) : c; };

/* ---------------------------------------------------------------- stumps and what fell */
// Both are carved: whoever takes cover there has them before his eyes. A field for a length of rib: `where(x, y, z)` gives
// [along, across, through, half its breadth, half its thickness]; ends: metres along where it broke, [from, to].
const lump = (where, [a, b], seed, { split: rift = 1 } = {}) => (x, y, z) => {
  const [u, v, w, W, T] = where(x, y, z), n = Math.hypot(v / W, w / T), e = 2.3, q = (Math.abs(v / W) ** e + Math.abs(w / T) ** e) ** (1 / e); let d = (q - 1) * Math.min(W, T) * (n > 1 ? 1 : .9);
  d += fbm(u * .55, v * .9, w * .9, seed, 3) * .16 + Math.max(0, .09 - Math.abs(noise(u * .13, v * 1.1, w * 1.1, seed + 3))) * 1.1 * rift;                // hollows, and cracks that run with the grain
  const saw = noise(v * 1.7, w * 1.7, u * .12, seed + 7) * .9 + Math.abs(noise(v * 3.6, w * 3.6, 0, seed + 8)) * .5, rim = smooth(.3, .75, q), long = saw * (.6 + rim * .4) + rim * .2, out = Math.max(u - b + .5 - long, a + .5 - long - u);
  return Math.max(d, out * .6);
};
const chipped = (ends, where, seed, foot) => { const t = old({ size: 2.6, foot, dark: .6, seed }); return (x, y, z, ...n) => { const [u, v, w, W, T] = where(x, y, z), q = Math.hypot(v / W, w / T), c = t(x, y, z, ...n), k = smooth(.93, .7, q) * Math.max(smooth(ends[0] + 2.2, ends[0] + 1, u), smooth(ends[1] - 2.2, ends[1] - 1, u)); return mix3(c, mul3([.42, .32, .25], .8 + .5 * noise(x * 4, y * 4, z * 4, 9)), k); }; };
const cut3 = (m, tint, n1, n2, reach) => [m, fewer(m, n1), fewer(m, n2)].map(q => new Shape().add(q, 'bone', { tint }).shade({ reach }));
const FOOT = { i: 2, deg: 0, a: 0, at: 0, whole: true }, footAt = Array.from({ length: 60 }, (_, j) => { const f = frame(FOOT, j / 59 * .2); f.p[2] += P.HEART.ring; return f; });
const stump = (high, seed) => () => {
  const where = (x, y, z) => { let j = 0; while (j < 58 && footAt[j + 1].p[1] < y) j++; const A = footAt[j], B = footAt[j + 1], t = clamp((y - A.p[1]) / (B.p[1] - A.p[1]), -2, 1), d = sub([x, y, z], mix3(A.p, B.p, t)); return [y, dot(d, A.side), dot(d, A.out), lerp(A.w, B.w, clamp(t)), lerp(A.t, B.t, clamp(t))]; };
  const ends = [-9, high], m = carve(lump(where, ends, seed), [-2.7, -.1, -high * .62 - 2.4], [2.7, high + 1.8, 2.3], .14, 1150, { floor: true, error: .03 }); return cut3(m, chipped(ends, where, seed, 1.8), 330, 90, 2.6);
};
parts.rib_stump_a = stump(10.5, 4);
parts.rib_stump_b = stump(5.2, 9);
const fallen = (len, bow, tilt, seed, count) => () => {                       // on its broad side, bowed, one end higher
  const where = (x, y, z) => { const u = x / len * 2, c = bow * (1 - u * u) - bow * .5, s = 1 / Math.sqrt(1 + (4 * bow * u / len) ** 2); return [x, (z - c) * s, y - 1.02 - tilt * u, 2.05 - .35 * u, 1.24 - .1 * u]; };
  const ends = [-len / 2, len / 2], m = carve(lump(where, ends, seed, { split: 1.3 }), [-len / 2 - 1, -.1, -Math.abs(bow) * .6 - 2.7], [len / 2 + 1, 2.9 + Math.abs(tilt), Math.abs(bow) * .6 + 2.7], .13, count, { floor: true, error: .035 }); return cut3(m, chipped(ends, where, seed, 1), count * .28, 100, 2.2);
};
parts.rib_fallen_a = fallen(11, 1.1, .12, 12, 1250);
parts.rib_fallen_b = fallen(6.4, -.5, .3, 21, 850);
// What grips the ground where a rib goes down into it: sinews that climb its shaft and splay over the floor like the roots
// of a fig, skulls caught between them, wax run down over the side that looks to the Heart.
const root = seed => () => {
  const r = rng(seed), cords = [], N = 13, on = (a, y) => { let j = 0; while (j < 58 && footAt[j + 1].p[1] < y) j++; const A = footAt[j], c = Math.cos(a), e = Math.sin(a), R = 1 / Math.hypot(c / A.w, e / A.t); return add(add([A.p[0], y, A.p[2]], A.side, c * R), A.out, e * R); };
  for (let k = 0; k < N; k++) {
    const a = (k + r.range(-.3, .3)) / N * TAU, high = r.range(1.1, 2.9), top = on(a + r.range(-.3, .3), high), mid = on(a, .8), low = on(a, .25), d = unit([low[0], 0, low[2] + .1]), len = r.range(.9, 1.5), foot = add(low, d, len * .55), end = add(add(low, d, len), [-d[2], 0, d[0]], r.range(-.5, .5)), w = r.range(.2, .42);
    cords.push(S.limb(top, mid, .07, w * .8), S.limb(mid, [foot[0], .22, foot[2]], w * .85, w * .8), S.limb([foot[0], .2, foot[2]], [end[0], -.02, end[2]], w * .75, .1)); if (w > .32) cords.push(S.limb([foot[0], .16, foot[2]], add([foot[0], -.02, foot[2]], unit([d[0] - d[2] * .9, 0, d[2] + d[0] * .9]), .9), w * .5, .08));
  }
  const heap = (x, y, z) => Math.max(S.ellipsoid([2.35, .5, 2.1], [0, 0, -.25])(x, y, z), y - .42), f = S.rough(S.blend(.16, ...cords, heap), .1, .45, seed), m = carve(f, [-3, -.1, -3.1], [3, 3.1, 2.7], .11, 950, { floor: true, error: .06 });
  const spots = []; for (let k = 0; k < 14; k++) { const a = r.range(0, TAU), p = on(a, .3), d = unit([p[0], 0, p[2] + .1]), q = add(p, d, r.range(.25, .75)); spots.push([q[0], r.range(.18, .34) + (k % 4 === 0 ? .18 : 0), q[2], Math.atan2(d[0], d[2]) + r.range(-.6, .6), r.range(1.05, 1.35), r.range(-.4, .4)]); }
  const drip = []; for (let k = 0; k < 8; k++) { const a = Math.PI * 1.5 + r.range(-1.1, 1.1), p = on(a, r.range(1, 2.1)), g = on(a, .1), d = unit([g[0], 0, g[2] + .1]), e = add(g, d, r.range(.5, 1.1)); drip.push(S.limb(p, [g[0] + d[0] * .15, .5, g[2] + d[2] * .15], .1, .17), S.limb([g[0] + d[0] * .15, .5, g[2] + d[2] * .15], [e[0], .05, e[2]], .2, r.range(.14, .28))); }
  const w = carve(S.rough(S.blend(.2, ...drip), .04, .35, seed + 5), [-2.6, -.1, -1], [2.6, 2.4, 2.8], .1, 260, { floor: true, error: .06 });
  return [0, 1, 2].map(l => { const s = new Shape().add(l ? fewer(m, by(l, 0, 380, 90)) : m, 'bone', { tint: old({ base: [.8, .73, .63], size: 1.2, foot: 1, dark: .75, seed }) }).add(l ? fewer(w, by(l, 0, 120, 36)) : w, 'wax', { tint: (x, y, z) => mul3(WAX, .86 + .2 * noise(x * 2, y * 2, z * 2, 3)) }); for (const [k, q] of spots.entries()) if (l === 0 || l === 1 && k < 7) skull(s, l || k % 4 ? l + 1 : 0, q[0], q[1], q[2], q[3], q[4], { roll: q[5], k: .9 }); return s.shade({ reach: 1.4 }); });
};
parts.rib_root_a = root(31);
parts.rib_root_b = root(47);
parts.vertebra_vast_a = () => { const m = put(vertebraMesh(1700, { blade: 2.75, lean: 1.3, wings: 2, short: .45 }, 7), { at: [0, 1.62, .5], rot: [-.12, 0, .1], scale: 1.78 }); return [m, fewer(m, 440), fewer(m, 110)].map(q => new Shape().add(q, 'bone', { tint: old({ size: 2.4, foot: 1.7, dark: .6, seed: 14 }) }).shade({ reach: 2.4 })); };
parts.vertebra_vast_b = () => { const m = put(vertebraMesh(1700, { blade: 2.6, lean: 1.1, wings: 2, short: .7, worn: .08 }, 19), { at: [1.6, 1.5, 0], rot: [.35, .2, 1.28], scale: 1.72 }); return [m, fewer(m, 440), fewer(m, 110)].map(q => new Shape().add(q, 'bone', { tint: old({ size: 2.2, foot: 1.7, dark: .65, seed: 24 }) }).shade({ reach: 2.4 })); };

/* ---------------------------------------------------------------- the kneeling dead */
// Grown men and women in hooded cloaks, kneeling to the Heart (+z), long since stone. pose: how the trunk bows (metres its
// top goes forward and down), where the hands are, whether the brow is on the ground.
function kneeler({ seed = 1, bow = [.12, 0], hands = 'pray', prone = false, wide = 1 }) {
  const sh = [0, .98 - bow[1], .02 + bow[0]], hd = [0, sh[1] + .2 - bow[1] * .5, sh[2] + .13 + bow[0] * .55], limbs = [], hand = [];
  const both = fn => [fn(1), fn(-1)];
  if (prone) { limbs.push(...both(q => S.limb([q * .22, .3, .34], [q * .3, .13, .74], .1, .085)), ...both(q => S.limb([q * .3, .13, .74], [q * .13, .07, 1.06], .085, .06))); hand.push(...both(q => S.ellipsoid([.045, .026, .09], [q * .1, .045, 1.15]))); }
  else if (hands === 'pray') { limbs.push(...both(q => S.limb([q * .25 * wide, sh[1] - .05, sh[2]], [q * .27, sh[1] - .36, sh[2] + .2], .1, .095)), ...both(q => S.limb([q * .27, sh[1] - .36, sh[2] + .2], [q * .05, sh[1] - .16, sh[2] + .4], .1, .065))); hand.push(S.blend(.01, S.limb([.02, sh[1] - .15, sh[2] + .41], [.012, sh[1] + .05, sh[2] + .46], .032, .016), S.limb([-.02, sh[1] - .15, sh[2] + .41], [-.012, sh[1] + .05, sh[2] + .46], .032, .016))); }
  else { limbs.push(...both(q => S.limb([q * .24, sh[1] - .03, sh[2]], [q * .4, sh[1] + .12, sh[2] + .22], .1, .1)), ...both(q => S.limb([q * .4, sh[1] + .12, sh[2] + .22], [q * .36, sh[1] + .44, sh[2] + .34], .13, .075))); hand.push(...both(q => S.blend(.015, S.limb([q * .36, sh[1] + .44, sh[2] + .34], [q * .35, sh[1] + .6, sh[2] + .38], .032, .04), ...[-1, 0, 1].map(j => S.limb([q * .35 + j * .022, sh[1] + .6, sh[2] + .38], [q * .34 + j * .045, sh[1] + .72 - Math.abs(j) * .02, sh[2] + .43], .016, .01))))); }
  const back = prone ? S.blend(.12, S.ellipsoid([.27, .24, .34], [0, .36, -.32]), S.limb([0, .4, -.2], [0, .3, .3], .25, .2), S.ellipsoid([.26, .15, .18], [0, .3, .3])) : S.blend(.12, S.limb([0, .42, -.16], [0, sh[1] - .12, sh[2] - .02], .25, .2), S.ellipsoid([.29 * wide, .15, .17], sh));
  const legs = S.blend(.1, S.ellipsoid([.34, .24, .42], [0, .16, -.1]), S.ellipsoid([.42, .09, .6], [0, .03, -.16]), S.ellipsoid([.15, .13, .2], [.17, .12, .26]), S.ellipsoid([.15, .13, .2], [-.17, .12, .26]));
  const h = prone ? [0, .2, .56] : hd, tilt = prone ? 1.25 : .25 + bow[1] * 2.2 - (hands === 'raise' ? .75 : 0);
  const hood = S.move(S.carve(.02, S.blend(.05, S.ellipsoid([.16, .2, .185], [0, .025, 0]), S.limb([0, .13, -.06], [0, .16, -.19], .08, .03), S.ellipsoid([.2, .1, .17], [0, -.15, -.04])), S.ellipsoid([.088, .118, .12], [0, -.025, .15])), h, 0, tilt), face = S.move(S.blend(.02, S.ellipsoid([.075, .1, .08], [0, 0, .05]), S.ellipsoid([.012, .035, .02], [0, 0, .128])), h, 0, tilt);
  const fold = f => (x, y, z) => { const d = f(x, y, z); if (d > .15 || d < -.15) return d; const a = Math.atan2(x, z + .1), k = smooth(1.05, .15, y); return d + (Math.sin(a * 13 + noise(a * 2, y * 2.5, seed, 3) * 3.4) * .5 + noise(a * 6, y * 1.7, seed, 5)) * .021 * (k + .25); };
  const cloak = fold(S.blend(.07, back, legs, ...limbs)), lo = [-.62, -.05, -.85], hi = [.62, hands === 'raise' ? 1.85 : 1.55, prone ? 1.35 : .8];
  return { cloth: S.blend(.03, cloak, hood), skin: S.union(face, ...hand), lo, hi };
}
const petrified = seed => (x, y, z, nx, ny, nz) => {                          // stone, wetter low down, wax and dust where it settles
  let c = mul3([.84, .84, .82], 1 + fbm(x * 2.2, y * 2.2, z * 2.2, seed) * .42); c = mix3(c, mul3(DAMP, .9), smooth(.45, 0, y + noise(x * 3, 1, z * 3, seed) * .2) * .6);
  return mix3(c, [1.08, 1.02, .9], smooth(.35, .9, ny + noise(x * 5, y * 5, z * 5, seed + 2) * .3) * .75);
};
// From afar: a robe, a hood, the arms, of a few sides each.
const mark = (o, l) => {
  const s = new Shape(), n = l ? 4 : 7, bow = o.bow, sh = [0, .98 - bow[1], .02 + bow[0]], hd = [0, sh[1] + .2 - bow[1] * .5, sh[2] + .13 + bow[0] * .55], tint = petrified(o.seed), skin = { tint: [.72, .68, .6] };
  if (o.prone) { s.add(tube([[0, .02, -.72, .12], [0, .3, -.4, .34], [0, .34, 0, .3], [0, .24, .42, .21], [0, .16, .74, .08]], n), 'stone', { tint }); for (const q of [-1, 1]) s.add(tube([[q * .26, .14, .4, .1], [q * .12, .05, 1.16, .05]], 3), 'stone', { tint }); return s; }
  s.add(tube([[0, 0, -.12, .52], [0, .2, -.12, .4], [0, .55, -.06 + bow[0] * .4, .27], [sh[0], sh[1] + .02, sh[2], .25], [0, sh[1] + .12, sh[2] + .06, .13], [...hd, .165], [0, hd[1] + .2, hd[2] - .08, .03]], n, { cap: false }), 'stone', { tint });
  for (const q of [-1, 1]) { const up = o.hands === 'raise', a = [q * .25, sh[1] - .04, sh[2]], e = up ? [q * .39, sh[1] + .14, sh[2] + .22] : [q * .27, sh[1] - .34, sh[2] + .2], h = up ? [q * .35, sh[1] + .5, sh[2] + .35] : [q * .04, sh[1] - .14, sh[2] + .4], t = up ? [q * .34, sh[1] + .74, sh[2] + .42] : [q * .012, sh[1] + .06, sh[2] + .46]; s.add(tube([[...a, .11], [...e, .11], [...h, .07]], l ? 3 : 4, { cap: false }), 'stone', { tint }).add(tube([[...h, .045], [...t, .012]], 3, { cap: false }), 'bone', skin); }
  return s;
};
const carved = new Map(), figure = (key, o) => {                              // near, in a rank, afar, a mark on the horizon
  if (!carved.has(key)) { const k = kneeler(o), c = carve(k.cloth, k.lo, k.hi, .036, 560, { floor: true, error: .03 }), h = carve(k.skin, k.lo, k.hi, .021, 110, { floor: true, error: .06 }), of = (a, b) => new Shape().add(a, 'stone', { tint: petrified(o.seed) }).add(b, 'bone', { tint: [.72, .68, .6] }); carved.set(key, [of(c, h), of(fewer(c, 260, .2), fewer(h, 44)), mark(o, 0), mark(o, 1)]); }
  return carved.get(key);
};
const POSES = {
  a: { seed: 3, bow: [.16, .06], hands: 'pray' }, b: { seed: 8, bow: [.02, 0], hands: 'raise', wide: 1.05 }, c: { seed: 13, prone: true, bow: [0, 0] }, d: { seed: 21, bow: [.34, .2], hands: 'pray', wide: 1.08 }
};
const alone = key => () => figure(key, POSES[key]).filter((_, k) => k !== 2).map(s => new Shape().join(s).shade({ reach: 1, rays: 40, dark: .22 }));
parts.kneeler_a = alone('a'); parts.kneeler_b = alone('b'); parts.kneeler_c = alone('c'); parts.kneeler_d = alone('d');
// Four in a row, no two alike: what the long ranks are made of.
parts.kneelers = () => [0, 1, 2].map(l => { const s = new Shape(); [['a', -1.75, .1, .12, 1], ['d', -.55, -.12, -.16, 1.04], ['a', .62, .06, -.05, .94], ['b', 1.8, -.05, .1, .97]].forEach(([k, x, z, yaw, q]) => s.join(figure(k, POSES[k])[l + 1], { at: [x, 0, z], rot: [0, yaw, 0], scale: q })); return s.shade({ reach: 1, rays: 32, dark: .22 }); });

/* ---------------------------------------------------------------- choir stalls */
// Three seats of bone against a high back of laid bones, under a canopy of small ribs that close over the sitter like fingers.
const stall = ruined => l => {
  const s = new Shape(), r = rng(ruined ? 77 : 70), W = 3.5, dark = old({ base: [.86, .79, .68], size: 1.2, foot: .8, dark: .6, seed: 33 }), pale = old({ base: [1, .94, .84], size: 1, foot: .5, dark: .4, seed: 35 });
  s.add(box(W, .2, 1.25, .03), 'stone', { tint: STONE([.7, .7, .7]) });
  for (let k = 0; k < 3; k++) {                                              // seat, its front, its back
    const x = (k - 1) * 1.14, gone = ruined && k === 2, top = gone ? 1.1 : 2.45 + (k === 1 ? .22 : 0);
    if (!gone) s.add(box(.98, .1, .62, .03), 'bone', { at: [x, .62, .06], rot: [ruined && k === 0 ? .3 : 0, 0, 0], tint: pale });
    s.add(uvBy(box(.98, .44, .1), 1), 'femurs', { at: [x, .2, .3], tint: dark }).add(uvBy(box(1.02, top - .2, .14, l ? 0 : .02), 1), 'femurs', { at: [x, .2, -.46], tint: dark });
    if (!gone && l < 2) for (let j = 0; j < by(l, 5, 3); j++) { const u = (j + .5) / by(l, 5, 3) - .5, a = u * 1.5; s.add(tube([[x + u * .95, top - .12, -.44, .045], [x + u * 1.02, top + .36, -.24, .05], [x + u * .8, top + .56, .16, .036], [x + u * .5, top + .42, .5, .012]], by(l, 5, 3), { cap: false }), 'bone', { tint: pale }); }
    if (!gone) skull(s, Math.min(2, l + 1), x, top + .02, -.34, 0, 1.25, { pitch: .15 });
    if (l < 2 && !gone) for (const q of [-.3, .3]) s.add(shaft([x + q, .22, -.57], [x + q * .8, top - .1, -.57], .05, l + 1), 'bone', { tint: dark });
  }
  for (let k = 0; k < 4; k++) {                                              // the arms between them: a great bone each, a skull on its end
    const x = (k - 1.5) * 1.14, short = ruined && k === 3; s.add(shaft([x, .1, .36], [x, short ? .7 : 1.08, .4], .062, l), 'bone', { tint: pale });
    s.add(shaft([x, short ? .75 : 1.02, .42], [x, 1.02, -.4], .055, l), 'bone', { tint: pale }).add(shaft([x, .15, -.36], [x, short ? 1.4 : 2.75, -.36], .07, l), 'bone', { tint: pale });
    if (!short) skull(s, l ? 2 : k % 3 ? 1 : 0, x, 1.09, .42, r.range(-.3, .3), 1.05);
  }
  if (ruined && l < 2) for (let k = 0; k < 6; k++) { const x = r.range(.7, 1.9), z = r.range(.1, .8), a = r() * 3; s.add(shaft([x - Math.cos(a) * .24, .06, z - Math.sin(a) * .24], [x + Math.cos(a) * .24, .07 + r() * .2, z + Math.sin(a) * .24], .034, l + 1), 'bone', { tint: dark }); }
  return s.shade({ reach: 1.3, rays: 40, dark: .2 });
};
parts.choir_stall_a = levels(stall(false));
parts.choir_stall_b = levels(stall(true));

/* ---------------------------------------------------------------- what hangs */
// The chandelier: a spine for its stem, a crown of ribs over it, arms of two long bones each that carry skulls with fat
// candles on them, small bones strung from one to the next. Hangs from its top.
parts.bone_chandelier = levels(l => {
  const s = new Shape(), pale = old({ base: [1, .95, .86], size: .9, foot: -9, dark: .5, seed: 41 }), N = 10, wax = [1.05, .96, .76];
  for (let k = 0; k < by(l, 9, 5, 3); k++) { const u = k / (by(l, 9, 5, 3) - 1), y = -.75 - u * 3.35, r = .17 + .13 * Math.sin(u * 3.1) + (k % 5 === 2 ? .05 : 0); s.add(lathe([[0, -.1], [r, -.13], [r * .72, 0], [r, .13], [0, .1]], by(l, 7, 5, 4), { hard: 50 }), 'bone', { at: [0, y, 0], scale: [1, by(l, 1.25, 2.3, 5), 1], tint: pale }); if (l < 1) for (let j = 0; j < 3; j++) { const a = k * .5 + j * 2.1; s.add(hook([Math.sin(a) * r * .6, y, Math.cos(a) * r * .6], [Math.sin(a) * .9, .4, Math.cos(a) * .9], [0, .4, 0], .3, .06, .035, [0, 1, 0], 3, 1), 'bone', { tint: pale }); } }
  s.add(tube([[0, 0, 0, .05], [0, -.7, 0, .06]], 3 + (l < 1), { cap: false }), 'iron', { tint: IRON });
  const candle = (x, y, z, h, r) => { if (l < 2) s.add(lathe([[r * 1.5, 0], [r * 1.05, .05], [r * .92, h], [0, h - .015]], by(l, 6, 4), { hard: 60 }), 'wax', { at: [x, y, z], tint: wax, glow: (px, py) => .3 * smooth(y, y + h, py) }); flame(s, x, y + h, z, .22, { lod: l, sway: .25 }); };
  for (let k = 0; k < N; k++) {
    const a = k / N * TAU, c = Math.sin(a), e = Math.cos(a), at = (r, y) => [c * r, y, e * r], big = k % 2 === 0, R = big ? 2.45 : 1.6, Y = big ? -2.3 : -3.15, hip = at(.2, big ? -2.35 : -3.75), knee = at(R * .56, Y - .78);
    s.add(shaft(hip, knee, .075, l), 'bone', { tint: pale }).add(shaft(knee, at(R, Y - .06), .06, l || 1), 'bone', { tint: pale });
    skull(s, Math.min(2, l + 1), ...at(R, Y - .02), a, 1.75, { k: .95 }); candle(...at(R - .03, Y + .32), big ? .34 : .24, .065); if (l < 1 && big) candle(...at(R * .56, Y - .7), .2, .05);
    if (big) s.add(hook(at(.12, -.5), unit([c * 1.25, .35, e * 1.25]), [0, -1.9, 0], 1.55, .1, .055, [e, 0, -c], by(l, 5, 4, 3), by(l, 5, 3, 2)), 'bone', { tint: pale });
    if (l < 2) {
      const b = (k + 1) / N * TAU, R2 = big ? 1.6 : 2.45, Y2 = big ? -3.15 : -2.3, p = t => { const q = mix3(at(R, Y - .04), [Math.sin(b) * R2, Y2 - .04, Math.cos(b) * R2], t); return [q[0], q[1] - Math.sin(t * Math.PI) * .5, q[2]]; }, n = big ? by(l, 3, 1) : 1;
      for (let j = 0; j < n; j++) s.add(shaft(p(j / n + .03), p((j + 1) / n - .03), .028, 2 - (l < 1 && big)), 'bone', { tint: pale }); if (big && !l) s.add(shaft(at(R, Y - .1), at(R, Y - .72), .035, 1), 'bone', { tint: pale });
    }
  }
  for (let k = 0; k < by(l, 5, 4, 0); k++) { const a = k / by(l, 5, 4) * TAU + .3; s.add(shaft([Math.sin(a) * .2, -4, Math.cos(a) * .2], [Math.sin(a) * .3, -4.85 - (k % 2) * .35, Math.cos(a) * .3], .05, 1), 'bone', { tint: pale }); }
  if (l < 2) skull(s, l, 0, -4.55, .02, 0, 2.1);
  return s.shade({ reach: 1.2, rays: 32, dark: .34, ground: false });
});
// Old skin hung between two ribs as a church hangs cloth: laced to a sinew at its top, gathered, torn at its foot.
parts.skin_curtain = levels(l => {
  const s = new Shape(), W = 7.4, H = 14.5, nu = by(l, 16, 8, 4), nv = by(l, 12, 6, 3), low = u => H * (.72 + .26 * noise(u * 3.1, 1, 1, 67) + .07 * noise(u * 9, 2, 1, 62) - .16 * Math.sin(u * Math.PI)), top = u => -.35 - 1.5 * Math.sin(u * Math.PI) - (l ? 0 : .2 * Math.abs(Math.sin(u * Math.PI * 7)));
  const fn = (u0, v0) => { const j = n => l < 2 ? noise(u0 * nu * 3.7, v0 * nv * 3.1, n, 45) * .4 : 0, u = u0 + (u0 > .01 && u0 < .99 ? j(1) / nu : 0), v = v0 + (v0 > .01 ? j(2) / nv : 0), pull = Math.sin(u * Math.PI); return [(u - .5) * W * (1 - .2 * v * (1 - .4 * pull)) + noise(u * 3, v * 3, 4, 63) * .3 * v, lerp(top(u), -low(u), v), Math.sin(u * 19 + noise(u * 3, v * 1.4, 2, 64) * 3) * (.12 + .16 * v) + Math.sin(v * 3.1) * .7 * pull]; };
  const m = kitSheet(fn, nu, nv, { width: W, height: -H, double: false }), keep = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (let t = 0; t < 2; t++) if (l === 2 || noise((i + t * .5) / nu * 7, j / nv * 6, 7, 65) < .62 - .3 * j / nv) keep.push(...m.i.slice((j * nu + i) * 6 + t * 3, (j * nu + i) * 6 + t * 3 + 3));
  const n = normals({ ...m, i: keep }, 180), tint = (x, y, z) => mul3(mix3([1.05, .84, .62], [.5, .38, .32], smooth(-.35, .45, fbm(x * .5, y * .3, z * .5, 66))), lerp(.62, 1.1, smooth(0, -H, y)));
  s.add(merge(n, flip(n)), 'hide', { tint, sway: (x, y) => .55 * smooth(-1.5, -H, y) });
  s.add(tube(Array.from({ length: by(l, 9, 5, 3) }, (_, k) => { const u = k / (by(l, 9, 5, 3) - 1); return [(u - .5) * (W + 1.6), -1.4 * Math.sin(u * Math.PI), 0, .055]; }), 3, { cap: false }), 'hide', { tint: [.5, .4, .34] });
  if (l < 2) for (let k = 0; k <= by(l, 7, 4); k++) { const u = k / by(l, 7, 4); s.add(tube([[(u - .5) * (W + .6), -1.42 * Math.sin(u * Math.PI), 0, .03], [(u - .5) * W, top(u) - .1, 0, .03]], 3, { cap: false }), 'silk', { tint: [.6, .55, .48] }); }
  return s.shade({ reach: 1.4, rays: 28, dark: .4, ground: false });
});

/* ---------------------------------------------------------------- the four altars */
// Each stands on two steps, three metres by two, and carries a bowl at one height (P.ALTAR_BOWL) for the flame.
const BOWL = P.ALTAR_BOWL.y, INK = [.1, .03, .035];
const steps = (s, l, seed) => { const r = rng(seed); for (const [w, d, y, h] of [[4.6, 3.6, 0, .12], [3.8, 2.8, .12, .16]]) for (let k = 0; k < by(l, 3, 3, 1); k++) { const n = by(l, 3, 3, 1), q = w / n; s.add(box(q - (l < 2 ? .025 : 0), h - r() * .02, d - r() * .05, l ? 0 : .025), 'stone', { at: [(k - (n - 1) / 2) * q, y, 0], rot: [0, l < 2 ? r.range(-.008, .008) : 0, l < 2 ? r.range(-.004, .004) : 0], tint: STONE([.74, .74, .72], .1, seed + k) }); } };
const bowl = (s, l, layer, tint, { r = .56, foot = 1.42, coal = .5 } = {}) => {
  s.add(lathe([[.2, foot], [.12, foot + .07], [.1, BOWL - .2], [r * .62, BOWL - .1], [r, BOWL + .06], [r - .06, BOWL + .07], [r * .6, BOWL - .04], [0, BOWL - .06]], by(l, 14, 9, 5), { hard: 50 }), layer, { tint });
  if (l < 2) { const q = rng(5); for (let k = 0; k < by(l, 13, 6); k++) { const a = q() * TAU, d = Math.sqrt(q()) * r * .72; s.add(box(q.range(.08, .16), q.range(.05, .1), q.range(.07, .13)), 'rock', { at: [Math.sin(a) * d, BOWL - .06, Math.cos(a) * d], rot: [q() - .5, q() * 3, q() - .5], tint: k % 3 ? [.35, .3, .3] : [1.9, .75, .2], glow: k % 3 ? 0 : coal }); } }
};
// Chain links along a line: rings turned a quarter each; far off, one thin rod.
const chain = (s, l, pts, size, tint, o = {}) => {
  if (l > 1) return; if (l === 1) { s.add(tube(pts.map(p => [...p, size * .3]), 3, { cap: false }), 'iron', { tint, ...o }); return; }
  for (let k = 0; k + 1 < pts.length; k++) { const len = Math.hypot(...sub(pts[k + 1], pts[k])), n = Math.max(1, Math.round(len / size / 1.45)); for (let j = 0; j < n; j++) { const a = mix3(pts[k], pts[k + 1], j / n), b = mix3(pts[k], pts[k + 1], (j + 1) / n), T = unit(sub(b, a)), U = unit(cross(T, Math.abs(T[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), W = cross(T, U), c = mix3(a, b, .5), V = (j + k) % 2 ? W : mix3(U, W, .2); s.add(tube(Array.from({ length: 6 }, (_, i) => { const t = i / 5 * TAU; return [...add(add(c, T, Math.cos(t) * size), unit(V), Math.sin(t) * size * .55), size * .17]; }), 3, { cap: false }), 'iron', { tint, ...o }); } }
};
parts.altar_ash = levels(l => {
  const s = new Shape(), r = rng(12), char = (x, y, z) => { const k = fbm(x * 1.4, y * 1.4, z * 1.4, 71); return mul3([.5, .47, .46], 1 + k * .7); };
  steps(s, l, 1);
  s.add(split(box(2.86, .98, 1.86, l ? 0 : .05), by(l, .7, 9)), 'rock', { at: [0, .28, 0], tint: (x, y, z) => mul3(char(x, y, z), 1.5) });
  for (const [yaw, w, d] of [[0, 2.5, .94], [Math.PI, 2.5, .94], [Math.PI / 2, 1.5, 1.44], [-Math.PI / 2, 1.5, 1.44]]) s.add(uvBy(split(box(w, .72, .06, l ? 0 : .02), by(l, .5, 9)), 2.6), 'dead', { at: [Math.sin(yaw) * d, .4, Math.cos(yaw) * d], rot: [0, yaw, 0], tint: (x, y, z) => mul3([.72, .68, .66], .45 + .8 * smooth(.3, 1.2, y)) });
  s.add(warp(split(box(3.1, .16, 2.1, l ? 0 : .04), by(l, .8, 9)), (x, y, z) => [x + noise(x * 2, y, z * 2, 3) * .03, y + noise(x * 1.3, 0, z * 1.3, 4) * .02, z]), 'slate', { at: [0, 1.26, 0], tint: char });
  // the brazier: iron claws round a bed of cinders, ash spilled over the slab and down to the steps
  bowl(s, l, 'iron', IRON, { r: .62, coal: .9 });
  for (let k = 0; k < by(l, 9, 6, 0); k++) { const a = k / by(l, 9, 6) * TAU + .2, at = (q, y) => [Math.sin(a) * q, y, Math.cos(a) * q]; s.add(tube([[...at(.3, 1.42), .035], [...at(.68, BOWL - .1), .03], [...at(.72, BOWL + .16), .024], [...at(.6, BOWL + .34), .006]], by(l, 4, 3), { cap: false }), 'iron', { tint: IRON }); }
  if (l < 2) for (const [x, z, q, y] of [[-1.05, .3, .5, 1.42], [.95, -.45, .55, 1.42], [1.9, 1.1, .75, .1], [-1.8, -1.3, .8, .1], [.2, 1.75, .6, 0], [-1.75, 1.25, .55, .12]]) s.add(warp(lathe([[q, 0], [q * .6, q * .16], [q * .2, q * .34], [0, q * .36]], by(l, 9, 6), { hard: 120 }), (a, b, c) => [a * (1 + noise(a * 3 + x, c * 3, z, 8) * .4), b, c * (1 + noise(a * 3, c * 3 + x, z, 9) * .4)]), 'earth', { at: [x, y, z], tint: (a, b, c) => mul3([.5, .55, .62], .9 + noise(a * 5, b * 5, c * 5, 3) * .3) });
  if (l < 2) for (let k = 0; k < by(l, 18, 8); k++) { const a = r() * TAU, d = r.range(.6, 1.15), up = k % 3 === 0, x = up ? Math.sin(a) * d * 1.1 : Math.sin(a) * 2.1, z = up ? Math.cos(a) * d * .7 : Math.cos(a) * 1.6; s.add(box(r.range(.06, .12), .06, r.range(.05, .1)), 'rock', { at: [x, up ? 1.44 : .13, z], rot: [r(), r() * 6, r()], tint: k % 2 ? [1.8, .66, .16] : [.3, .28, .28], glow: k % 2 ? .75 : 0 }); }
  // urns of the burnt at the corners, their lids sealed
  for (const [x, z, h, y] of [[1.2, .72, 1, 1.42], [1.32, .36, .7, 1.42], [-1.22, -.7, .9, 1.42], [-2, .95, 1.25, .12], [2.02, -.6, 1.1, .12]]) if (l < 2 || h > 1.05) s.add(lathe([[.1, 0], [.18, .1], [.21, .24], [.13, .38], [.1, .42], [.13, .44], [.09, .5], [0, .54]].filter((_, k) => !l || k % 2 === 0 || k === 7), by(l, 9, 6, 4), { hard: 60 }), 'stone', { at: [x, y, z], scale: h, rot: [0, x, noise(x, z, 3, 2) * .1], tint: [.42, .38, .36] });
  return s.shade({ reach: 1.4, dark: .26 });
});
parts.altar_chains = levels(l => {
  const s = new Shape(), rust = (x, y, z) => mix3([.72, .66, .62], [1.05, .62, .4], smooth(-.1, .5, fbm(x * 2, y * 2, z * 2, 81))), dark = (x, y, z) => mul3(rust(x, y, z), .7);
  steps(s, l, 2);
  s.add(split(box(3, .15, 2, l ? 0 : .025), by(l, .6, 9)), 'iron', { at: [0, 1.27, 0], tint: (x, y, z) => mix3(rust(x, y, z), INK, smooth(.3, .75, noise(x * 1.3, 3, z * 1.6, 83) + (Math.abs(z) < .5 ? .25 : 0)) * .8) });
  for (const x of [-1, 1]) for (const z of [-1, 1]) { s.add(box(.24, .99, .24, l ? 0 : .03), 'iron', { at: [x * 1.28, .28, z * .8], tint: rust }); if (l < 2) s.add(box(.36, .1, .36, .02), 'iron', { at: [x * 1.28, .28, z * .8], tint: dark }); }
  s.add(uvBy(box(1.7, .99, 1.04, l ? 0 : .02), 1), 'iron', { at: [0, .28, 0], tint: dark });
  for (const z of [-1, 1]) if (l < 2) for (const x of [-.55, 0, .55]) s.add(box(.44, .8, .05, l ? 0 : .015), 'iron', { at: [x, .37, z * .53], rot: [0, 0, x * .02], tint: rust });
  // a wheel with its pawl on either end, as the winches in the yards have: five spokes, twelve teeth
  for (const q of [-1, 1]) {
    const R = .44, n = by(l, 12, 12, 7), rim = []; for (let k = 0; k < n; k++) for (const [t, d] of l < 2 ? [[0, 1], [.3, 1], [.42, 1.17], [.72, 1.17], [.84, 1]] : [[0, 1.1]]) { const a = (k + t) / n * TAU; rim.push([Math.cos(a) * R * d, Math.sin(a) * R * d]); }
    const holes = l < 2 ? Array.from({ length: 5 }, (_, k) => [.2, .5, .8].flatMap(t => [[t, .8]]).concat([[.7, .36], [.3, .36]]).map(([t, d]) => { const a = (k + t) / 5 * TAU; return [Math.cos(a) * R * d, Math.sin(a) * R * d]; }).reverse()) : [];
    s.add(extrude(rim, .1, { holes }), 'iron', { at: [q * 1.56, .8, 0], rot: [0, Math.PI / 2, 0], tint: rust }).add(put(lathe([[.1, -.2], [.1, .2], [0, .2]], by(l, 8, 6, 4)), { rot: [0, 0, -q * Math.PI / 2], at: [q * 1.42, .8, 0] }), 'iron', { tint: dark });
  }
  bowl(s, l, 'iron', rust);
  // shackles at the corners, their chains down over the edge to the steps, one across the slab to the bowl
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const e = [x * 1.22, 1.45, z * .82], k = x * z > 0; if (l < 2) s.add(tube(Array.from({ length: by(l, 9, 6) }, (_, i) => { const t = i / by(l, 8, 5) * TAU * .86 + .4; return [e[0] + Math.cos(t) * .13, 1.5, e[2] + Math.sin(t) * .13, .032]; }), by(l, 5, 3)), 'iron', { tint: rust });
    chain(s, l, [[x * 1.3, 1.46, z * .9], [x * 1.42, 1.42, z * 1.04], [x * 1.46, .85, z * 1.1], [x * (k ? 1.6 : 1.4), .34, z * 1.16], [x * (k ? 1.95 : 1.2), .32, z * 1.32]], .075, rust, { sway: 0 });
  }
  chain(s, l, [[-1.1, 1.46, .7], [-.75, 1.46, .1], [-.5, 1.6, .06], [-.2, 1.62, .34], [.3, 1.6, .3]], .07, dark); chain(s, l, [[.5, 1.46, -.6], [.9, 1.45, -.2], [1.1, 1.45, .5]], .07, dark);
  return s.shade({ reach: 1.4, dark: .26 });
});
parts.altar_drowned = () => {
  // a font as long as a man, its foot narrow, its brim worn by those who drank; hands come up out of it and hold the bowl
  const r = rng(9), lip = (x, z) => 1.4 - .05 * smooth(.2, .9, noise(x * 1.5, 0, z * 1.5, 91)), oval = (x, z, a, b) => (Math.pow(Math.abs(x / a) ** 2.6 + Math.abs(z / b) ** 2.6, 1 / 2.6) - 1) * Math.min(a, b);
  const body = (x, y, z) => { const k = keys([[.28, 1], [.46, .97], [.62, .8], [.95, .92], [1.25, 1.02], [1.45, 1.03]], y), a = Math.atan2(z * 1.4, x), fl = Math.cos(a * 18) * .035 * smooth(.5, .7, y) * smooth(1.28, 1.05, y); return Math.max(oval(x, z, 1.5 * k + fl, 1 * k + fl), y - lip(x, z), .2 - y) * .8; };
  const inside = (x, y, z) => Math.max(oval(x, z, 1.32, .82), 1.1 - y), font = S.rough(S.cut(body, inside), .02, .3, 92), arms = [], N = 7;
  for (let k = 0; k < N; k++) { const a = k / N * TAU + r.range(-.12, .12), at = (q, y) => [Math.sin(a) * q * 1.1, y, Math.cos(a) * q], w = r.range(.02, .1); arms.push(S.limb(at(.5 + w, 1.2), at(.4, BOWL - .16), .062, .045), S.limb(at(.4, BOWL - .16), at(.5, BOWL - .02), .05, .042), ...[-1, 0, 1].map(j => { const b = a + j * .075; return S.limb([Math.sin(b) * .53, BOWL - .04, Math.cos(b) * .51], [Math.sin(b) * .55, BOWL + .1, Math.cos(b) * .55], .02, .015); })); }
  const f0 = carve(font, [-1.7, .1, -1.2], [1.7, 1.5, 1.2], .062, 1500, { error: .012 }), a0 = carve(S.blend(.025, ...arms), [-.8, 1.15, -.8], [.8, 2.05, .8], .026, 900, { error: .02 });
  return [0, 1, 2].map(l => {
    const s = new Shape(); steps(s, l, 3); const stone = (x, y, z, ...n) => { const c = STONE([.92, .94, .9], .6, 93)(x, y, z, ...n), run = smooth(.12, .4, noise(Math.atan2(z * 1.4, x) * 4.6, y * .25, 0, 94)) * smooth(.2, .6, Math.hypot(n[0], n[2])); return mix3(c, INK, Math.max(run * .95, smooth(1.3, 1.38, y) * .5)); };
    s.add(l ? fewer(f0, by(l, 0, 420, 110)) : f0, 'stone', { tint: stone });
    s.add(lathe([[1, 1.355], [.5, 1.362], [0, 1.365]], by(l, 22, 14, 8), { hard: 180 }), 'flow', { scale: [1.36, 1, .86], tint: INK });
    for (const [x, z, a, q] of [[1.75, .5, .9, .55], [-.6, 1.32, .5, .7], [-1.72, -.4, .7, .5], [.7, -1.3, 1, .6]]) s.add(lathe([[1, .001], [.7, .012], [0, .016]], by(l, 10, 7, 5), { hard: 180 }), 'flow', { at: [x, .28, z], scale: [q * a, 1, q * .55], tint: INK });
    s.add(l ? fewer(a0, by(l, 0, 260, 60)) : a0, 'bone', { tint: (x, y, z) => mix3(INK, mul3([.86, .82, .74], 1 + noise(x * 9, y * 9, z * 9, 4) * .2), smooth(1.42, 1.62, y + noise(x * 14, y * 3, z * 14, 5) * .1)) });
    s.add(lathe([[.1, BOWL - .2], [.36, BOWL - .1], [.56, BOWL + .06], [.5, BOWL + .07], [.34, BOWL - .04], [0, BOWL - .06]], by(l, 16, 9, 5), { hard: 50 }), 'stone', { tint: [.6, .62, .6] });
    return s.shade({ reach: 1.4, dark: .26 });
  });
};
parts.altar_whispers = () => {
  const r = rng(6), wrap = (x, y, z) => { const k = 1 + .03 * Math.sin(y * 17 + noise(x * 2, y * 2, z * 2, 95) * 5) + noise(x * 1.6, y * 2.4, z * 1.6, 96) * .05, w = keys([[.2, 1.1], [.5, .94], [1, .92], [1.42, 1]], y); return S.box([1.44 * w * k, .62, .94 * w * k], [0, .84, 0], .22)(x, y, z); };
  const m = carve(S.blend(.12, wrap, S.limb([-1.7, .3, .9], [-1.2, 1.2, .7], .06, .1), S.limb([1.75, .3, -.8], [1.25, 1.25, -.7], .06, .1), S.limb([1.6, .3, 1.1], [1.1, 1.1, .8], .05, .09), S.limb([-1.5, .3, -1.15], [-1.1, 1.1, -.8], .05, .09)), [-1.95, .2, -1.35], [1.95, 1.6, 1.35], .062, 1150, { error: .02 });
  return [0, 1, 2].map(l => {
    const s = new Shape(), web = (x, y, z) => mul3([.98, 1, .98], lerp(.62, 1, smooth(.3, 1.4, y)) * (1 + noise(x * 3, y * 5, z * 3, 97) * .16)), bell = [1.15, .95, .55]; steps(s, l, 4);
    s.add(l ? fewer(m, by(l, 0, 330, 90)) : m, 'silk', { tint: web });
    s.add(lathe([[.3, 1.36], [.16, 1.5], [.14, BOWL - .2], [.34, BOWL - .1], [.54, BOWL + .06], [.48, BOWL + .07], [.32, BOWL - .04], [0, BOWL - .06]], by(l, 14, 9, 5), { hard: 50 }), 'bone', { tint: old({ size: .5, foot: 0, seed: 8 }) });
    // the cage: ribs from the block's edge that lean in and open again above the flame; bells on threads between them
    const N = 10, line = k => { const a = (k + .5) / N * TAU, c = Math.sin(a), e = Math.cos(a), sq = 1 / Math.max(Math.abs(c) / 1.34, Math.abs(e) / .86), out = [[0, 1], [.28, 1.34], [.55, 1.22], [.8, .82], [.9, .84], [1, 1.14]]; return Array.from({ length: 10 }, (_, j) => { const u = j / 9, R = keys(out, u), r = smooth(0, .3, u); return [lerp(c * sq, c * R, r), 1.32 + 2.6 * u, lerp(e * sq, e * R * .92, r)]; }); };
    for (let k = 0; k < N; k++) {
      const p = line(k), q = line(k + 1); s.add(tube(p.map((v, j) => [...v, (.062 - .052 * (j / 9) ** 1.6) * (j === 0 ? 1.5 : l > 1 ? 1.4 : 1)]).filter((_, j) => j % by(l, 1, 2, 3) === 0 || j === 9), by(l, 6, 4, 3), { cap: false }), 'bone', { tint: old({ base: [1.05, 1, .92], size: .6, foot: 0, dark: .4, seed: 12 }) });
      if (l < 2) for (const [j, sag] of [[2, .16], [4, .12], [6, .06]]) s.add(tube([0, .5, 1].map(t => { const v = mix3(p[j], q[j], t); return [v[0], v[1] - Math.sin(t * Math.PI) * sag, v[2], .009]; }), 3, { cap: false }), 'silk', { tint: [.95, 1, .98] });
      if (l < 2 || k % 2) for (const [j, f, d, z] of [[2, .5, .16, .11], [4, .5, .12, .09], [4, .2, .05, .07]]) if ((k + j / 2 + (f < .5)) % 3) { const v = mix3(p[j], q[j], f), y = v[1] - d - r.range(.05, .22); s.add(tube([[v[0], v[1] - d, v[2], .005], [v[0], y, v[2], .005]], 3, { cap: false }), 'silk', { tint: [.9, .95, .93] }).add(lathe([[z * 1.05, -z * 1.7], [z * .72, -z * 1.1], [z * .5, -z * .35], [0, 0]], by(l, 8, 5, 3), { hard: 60 }), 'iron', { at: [v[0], y, v[2]], tint: bell }).add(lathe([[0, -z * 1.75], [z * 1, -z * 1.68]], by(l, 8, 5, 3)), 'iron', { at: [v[0], y, v[2]], tint: [.3, .26, .18] }); }
    }
    return s.shade({ reach: 1.2, dark: .3 });
  });
};
// The flame that is kindled in the bowls: tongues that lean on each other, white at the root, amber at the tip.
parts.altar_flame = levels(l => {
  const s = new Shape(), r = rng(3), hot = (x, y) => { const k = clamp(y / 1.55); return [2, lerp(1.72, .62, smooth(.05, .85, k)), lerp(1.05, .1, smooth(0, .5, k))]; }, N = by(l, 9, 5, 3);
  for (let k = 0; k < N; k++) {
    const mid = k === 0, a = k * 2.4, d = mid ? 0 : r.range(.08, .2), h = mid ? 1.6 : r.range(.6, 1.25), w = mid ? .24 : r.range(.09, .15), turn = r.range(1, 2.6) * (k % 2 ? 1 : -1), n = by(l, 8, 4, 2), pts = [];
    for (let j = 0; j <= n; j++) { const u = j / n, q = d * (1 + .9 * Math.sin(u * 2.6)) * (1 - u * .55), t = a + u * turn; pts.push([Math.sin(t) * q + Math.sin(u * 7 + k) * .05 * u, u * h, Math.cos(t) * q + Math.cos(u * 6 + k * 2) * .05 * u, Math.max(.004, w * keys([[0, .45], [.22, 1], [.55, .62], [.8, .3], [1, .01]], u))]); }
    s.add(tube(pts, by(l, 6, 4, 3), { cap: false }), 'wax', { tint: hot, glow: 1, sway: (x, y) => .55 * clamp(y / 1.5) });
  }
  if (!l) for (let k = 0; k < 9; k++) { const a = r() * TAU, q = r.range(.05, .3), y = r.range(1, 1.55), z = r.range(.012, .024); s.add(lathe([[0, -z], [z, 0], [0, z * 2]], 3), 'wax', { at: [Math.sin(a) * q, y, Math.cos(a) * q], tint: [2, .8, .2], glow: 1, sway: .9 }); }
  return s;
});

/* ---------------------------------------------------------------- the floor, the walls and the hands of the forecourt */
const slab = (outline, h) => put(extrude(outline.map(([x, z]) => [x, -z]).reverse(), h), { rot: [-Math.PI / 2, 0, 0], at: [0, h / 2, 0] });
// The floor under the Heart: a great eye. Rings of slabs that turn as they near the middle, a row of brows sunk in the
// stone, and an iris of ribs round the drain everything here runs to.
parts.nave_rose = levels(l => {
  const s = new Shape(), r = rng(5), ring = (r0, r1, n, twist, h, layer, tint, gap = .035, sub = 2) => {
    for (let k = 0; k < n; k++) {
      const a0 = k / n * TAU, a1 = (k + 1) / n * TAU, q = by(l, sub, 1), g = l > 1 ? 0 : gap, e = twist ? by(l, 4, 2, 1) : 1, out = [], at = (R, a) => { const t = a + (R - r0) / (r1 - r0) * twist; return [Math.sin(t) * R, Math.cos(t) * R]; };
      for (let j = 0; j <= q; j++) out.push(at(r1, lerp(a0 + g / r1, a1 - g / r1, j / q))); for (let j = 1; j < e; j++) { const R = lerp(r1, r0, j / e); out.push(at(R, a1 - g / R)); } for (let j = q; j >= 0; j--) out.push(at(r0, lerp(a0 + g / r0, a1 - g / r0, j / q))); for (let j = 1; j < e; j++) { const R = lerp(r0, r1, j / e); out.push(at(R, a0 + g / R)); }
      const y = h * r.range(.55, 1), c = r.range(.82, 1.08); s.add(slab(out, y), layer, { tint: (x, yy, z, ...e) => mul3(tint(x, yy, z, ...e), c) }); }
  };
  const flag = STONE([.8, .8, .78], 0, 101), pale = old({ base: [.98, .92, .82], size: 1.4, foot: 0, dark: .5, seed: 103 }), wet = (x, y, z) => mix3(flag(x, y, z, 0, 1, 0), INK, smooth(4.6, 2.4, Math.hypot(x, z) + noise(x, 0, z, 7) * .9) * .85);
  ring(6.9, 7.9, by(l, 26, 18, 9), 0, .07, 'stone', flag); ring(6.45, 6.82, by(l, 26, 18, 9), 0, .085, 'femurs', pale, .02); ring(5.02, 6.38, by(l, 26, 13, 9), .24, .07, 'stone', flag, .03); ring(3.55, 4.95, by(l, 13, 13, 9), .34, .08, 'stone', wet, .05, 3);
  if (l < 2) for (let k = 0; k < 13; k++) { const a = k / 13 * TAU, p = [0, .25, .5, .75, 1].map(u => { const R = lerp(3.62, 4.9, u), t = a + u * .34; return [Math.sin(t) * R, .055, Math.cos(t) * R, .06 * (1.2 - .5 * Math.sin(u * Math.PI))]; }); s.add(tube(p.filter((_, j) => !l || j % 2 === 0), by(l, 5, 3), { cap: false }), 'bone', { tint: pale }); }
  for (let k = 0; k < by(l, 30, 18, 0); k++) { const a = k / by(l, 30, 18) * TAU; s.add(lathe([[.135, -.02], [.115, .055], [.06, .092], [0, .1]], by(l, 7, 4), { hard: 180 }), 'bone', { at: [Math.sin(a) * 3.25, 0, Math.cos(a) * 3.25], scale: [1, 1, 1.2], rot: [0, a, 0], tint: pale }); }
  s.add(lathe([[3.55, .028], [2.4, .02], [0, .012]], by(l, 26, 16, 9), { hard: 180 }), 'flow', { tint: INK });
  for (let k = 0; k < by(l, 11, 11, 7); k++) { const a = k / by(l, 11, 11, 7) * TAU, p = [0, .2, .4, .6, .8, 1].map(u => { const R = lerp(2.95, .42, u), t = a - u * u * 1.5; return [Math.sin(t) * R, .03 + .035 * Math.sin(u * 3), Math.cos(t) * R, .085 * (1 - u * .65)]; }); s.add(tube(p.filter((_, j) => j % by(l, 1, 2, 5) === 0 || j === 5), by(l, 5, 3, 3), { cap: false }), 'bone', { tint: (x, y, z, ...e) => mix3(pale(x, y, z, ...e), INK, smooth(1.6, .3, Math.hypot(x, z)) * .8) }); }
  return s.shade({ reach: .5, rays: 24, dark: .45 });
});
// Five metres of the gutters that run to it: kerbs of worn stone, black wet between them.
parts.nave_drain = levels(l => {
  const s = new Shape(), r = rng(15), L = 5; if (l < 2) for (const q of [-1, 1]) { let z = -L / 2; for (let k = 0; k < by(l, 6, 2); k++) { const d = L / by(l, 6, 2), h = r.range(.055, .1); s.add(box(r.range(.17, .23), h, d - .03, l ? 0 : .02), 'stone', { at: [q * r.range(.36, .4), 0, z + d / 2], rot: [0, r.range(-.03, .03), r.range(-.06, .06)], tint: STONE([.78, .78, .76], 0, k + 7) }); z += d; } } else for (const q of [-1, 1]) s.add(box(.2, .08, L), 'stone', { at: [q * .38, 0, 0], tint: [.6, .6, .58] });
  s.add(kitSheet((u, v) => [(u - .5) * .6, .012 + noise(v * 9, u * 3, 1, 5) * .004, (.5 - v) * L], 1, by(l, 6, 3, 1), { width: .6, height: L, double: false }), 'flow', { tint: INK }); return s.shade({ reach: .4, rays: 24, dark: .4 });
});
// A low wall of the forecourt: plinth, three sunk panels of the climbing dead, worn coping. The other one is broken down.
const wall = ruined => l => {
  const s = new Shape(), r = rng(ruined ? 8 : 4), W = 4.2, tint = STONE([.88, .88, .85], .45, ruined ? 111 : 107), low = x => ruined ? keys([[-2.1, 1], [-.5, 1], [.35, .52], [2.1, .28]], x) : 1;
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * 1.4, h = .66 * low(x + (ruined ? .5 : 0)); s.add(box(1.39, .2, .66, l ? 0 : .025), 'stone', { at: [x, 0, r.range(-.015, .015)], tint });
    s.add(box(1.39, h, .42, l ? 0 : .012), 'stone', { at: [x, .2, 0], tint }); if (h > .5) for (const q of [-1, 1]) { s.add(uvBy(box(.98, h - .16, .03), 3), 'dead', { at: [x, .28, q * .215], tint: [.8, .82, .8] }); if (l < 1) for (const e of [-1, 1]) s.add(box(.2, h, .08, .012), 'stone', { at: [x + e * .6, .2, q * .23], tint }); }
    if (low(x + .3) > .9) s.add(box(1.4 - r() * .03, .15, .7, l ? 0 : .035), 'stone', { at: [x, .2 + h, r.range(-.02, .02)], rot: [r.range(-.02, .02), r.range(-.02, .02), r.range(-.02, .02)], tint });
  }
  if (ruined) for (let k = 0; k < by(l, 9, 5, 2); k++) { const q = r.range(.2, .46); s.add(warp(split(box(q * 1.5, q, q * 1.1, l ? 0 : .04), by(l, .3, 9)), (x, y, z) => [x + noise(x * 3, y * 3, z * 3 + k, 5) * .06, y, z + noise(z * 3, y * 3, x * 3 + k, 6) * .06]), 'stone', { at: [r.range(-.1, 2.1), r() < .3 ? .25 : -.02, (k % 2 ? 1 : -1) * r.range(.35, .95)], rot: [r.range(-.3, .3), r() * 6, r.range(-.3, .3)], tint }); }
  return s.shade({ reach: 1, dark: .26 });
};
parts.nave_wall_a = levels(wall(false));
parts.nave_wall_b = levels(wall(true));
// A great stone hand come up out of the floor, open to the Heart: candles stand in its palm.
parts.stone_hand = () => {
  const bent = (a, b, c, r) => S.blend(.05, S.limb(a, b, r, r * .88), S.limb(b, c, r * .92, r * .62), S.ellipsoid([r * 1.08, r * 1.08, r * 1.08], b)), F = [-.3, -.1, .1, .29];
  const fingers = F.map((x, k) => { const h = [.86, 1, .95, .74][k], x2 = x * 1.28; return k === 2 ? S.blend(.05, S.limb([x, 1.8, .46], [x2, 2.08, .7], .1, .09)) : bent([x, 1.78, .44], [x2, 1.8 + .42 * h, .78], [x2 * .94, 1.8 + 1.02 * h, .66], .098); }), thumb = bent([-.36, 1.68, .06], [-.66, 2, .16], [-.58, 2.42, .34], .112);
  const palm = S.carve(.1, S.blend(.14, S.ellipsoid([.42, .2, .42], [0, 1.72, .14]), S.limb([0, .4, -.18], [0, 1.6, -.06], .24, .2), S.ellipsoid([.17, .2, .22], [-.24, 1.68, -.02])), S.ellipsoid([.3, .17, .3], [0, 1.98, .2]));
  const sleeve = (x, y, z) => { const a = Math.atan2(x, z + .18), d = S.limb([0, 0, -.22], [0, 1.02, -.12], .5, .33)(x, y, z); return Math.max(d + Math.sin(a * 9 + noise(a, y * 2, 1, 5) * 3) * .03, y - .98 - noise(a * 2, 0, 1, 6) * .07); }, hollow = S.limb([0, .9, -.13], [0, 1.3, -.1], .27, .3);
  const f = S.rough(S.blend(.03, S.blend(.05, palm, ...fingers, thumb), S.cut(sleeve, hollow)), .022, .22, 121), m = carve(f, [-.85, -.05, -.85], [.65, 3.05, 1.05], .05, 950, { floor: true, error: .025 }), tint = STONE([.94, .94, .9], .7, 123);
  return [0, 1, 2].map(l => new Shape().add(l ? fewer(m, by(l, 0, 260, 64)) : m, 'stone', { tint: (x, y, z, ...e) => mix3(tint(x, y, z, ...e), WAX, smooth(1.9, 1.75, y) * smooth(1.2, 1.5, y) * smooth(-.1, .4, z + noise(x * 5, y, z, 3) * .2) * .6) }).shade({ reach: 1.4, dark: .26 }));
};

await build(parts);
