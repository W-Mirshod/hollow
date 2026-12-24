// The Hollow: the shapes of the plain's unique places (public/plain/landmarks.js puts them down).
//   node scripts/plain/build/landmarks.mjs [name ...]
// Every maker takes a level of detail (0 fine, 1, 2 coarse) and is written for all three: thinning by machine tears
// architecture and lattices apart. Nothing here may read as a cross: bracing zigzags, windows have no transoms.
import { Shape, box, lathe, cylinder, tube, sheet as kitSheet, face, extrude, carve, S, rng, noise, fbm, warp, split, normals, boxUV, put, clamp, lerp, smooth, thin, build } from '../kit.mjs';

const TAU = Math.PI * 2, mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const levels = fn => () => [fn(0), fn(1), fn(2)];
const by = (l, ...v) => v[Math.min(l, v.length - 1)];
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const merge = (...list) => { const m = blank(); for (const q of list) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
// The same mesh seen from its other side.
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
// kit's sheet with normals of its own form (the kit works them out and lets them go: a sheet of its own looks to +z everywhere).
const sheet = (fn, nu, nv, o = {}) => { const m = normals(kitSheet(fn, nu, nv, { ...o, double: false }), 180); return o.double === false ? m : merge(m, flip(m)); };
// Struts of lattices: three sides, no caps (six triangles).
const strut = (a, b, r, seg = 3) => tube([[...a, r], [...b, r]], seg, { cap: false });
const rod = (pts, r, seg = 4, cap = false) => tube(pts.map(p => [p[0], p[1], p[2], p[3] ?? r]), seg, { cap });

/* ---------------------------------------------------------------- weather */
// The colours stand for what weather does: damp and moss at the foot and on ledges, rain streaks, bleached edges.
const STONE = [.78, .84, .92], MOSS = [.5, .66, .4], DAMP = [.42, .47, .42], BLOOD = [.5, .2, .14];
const weather = ({ base = [1, 1, 1], moss = .6, foot = 2.2, damp = .6, rain = .45, patch = .3, seed = 3, size = 1, soot = null } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul3(base, 1 + fbm(x / (5 * size), y / (4 * size), z / (5 * size), seed) * patch * 2);
  const side = 1 - Math.abs(ny), streak = smooth(.05, .55, noise(x * 1.1 / size, y * .07 / size, z * 1.1 / size, seed + 7)) * side;
  c = mix3(c, mul3(c, [.5, .54, .52]), streak * rain);
  const low = smooth(foot, 0, y + noise(x * .7, 0, z * .7, seed + 9) * foot * .5); c = mix3(c, mul3(base, DAMP), low * damp);
  const top = smooth(.35, .85, ny) * smooth(-.35, .25, fbm(x / 2.3 / size, y / 2, z / 2.3 / size, seed + 11)); c = mix3(c, mul3(base, MOSS), top * moss);
  if (soot) { const k = soot(x, y, z); c = mix3(c, mul3(c, [.2, .19, .18]), k); }
  return c;
};

/* ---------------------------------------------------------------- masonry */
// A wall made of upright strips, so any of it may be broken away: cols = [{ x0, x1, spans: [[b0, b1, t0, t1], ...] }], a span
// being solid from its underside (at x0, at x1) to its top. Lies along x, centred on z = 0.
function masonry(cols, thick, { cell = 2.6, ends = true } = {}) {
  const m = blank(), h = thick / 2, cuts = (a, b) => { const l = [a]; for (let y = Math.ceil((a + .25) / cell) * cell; y < b - .25; y += cell) l.push(y); l.push(b); return l; };
  for (const c of cols) for (const [b0, b1, t0, t1] of c.spans) {
    const lo = Math.max(b0, b1), hi = Math.min(t0, t1); if (hi - lo < .02 && Math.max(t0, t1) - Math.min(b0, b1) < .05) continue;
    const mid = hi > lo ? cuts(lo, hi).slice(1, -1) : [], L = [b0, ...mid, t0], R = [b1, ...mid, t1];
    for (let k = 0; k + 1 < L.length; k++) {
      face(m, [[c.x0, L[k], h], [c.x1, R[k], h], [c.x1, R[k + 1], h], [c.x0, L[k + 1], h]]);
      face(m, [[c.x1, R[k], -h], [c.x0, L[k], -h], [c.x0, L[k + 1], -h], [c.x1, R[k + 1], -h]]);
    }
    face(m, [[c.x0, t0, h], [c.x1, t1, h], [c.x1, t1, -h], [c.x0, t0, -h]]);
    if (lo > .02) face(m, [[c.x0, b0, -h], [c.x1, b1, -h], [c.x1, b1, h], [c.x0, b0, h]]);
  }
  // where one strip stands and its neighbour does not
  const minus = (A, B) => { let out = A.map(s => s.slice()); for (const [p, q] of B) out = out.flatMap(([a, b]) => q <= a || p >= b ? [[a, b]] : [[a, p], [q, b]].filter(s => s[1] - s[0] > .02)); return out; };
  for (let k = 0; k <= cols.length; k++) {
    const A = cols[k - 1], B = cols[k], x = B ? B.x0 : A.x1; if (!ends && (!A || !B)) continue;
    const a = A ? A.spans.map(s => [s[1], s[3]]) : [], b = B ? B.spans.map(s => [s[0], s[2]]) : [];
    for (const [l, d] of [[minus(a, b), 1], [minus(b, a), -1]]) for (const [y0, y1] of l) { const c = cuts(y0, y1); for (let j = 0; j + 1 < c.length; j++) face(m, d > 0 ? [[x, c[j], h], [x, c[j], -h], [x, c[j + 1], -h], [x, c[j + 1], h]] : [[x, c[j], -h], [x, c[j], h], [x, c[j + 1], h], [x, c[j + 1], -h]]); }
  }
  return m;
}
// Height of a pointed arch over its springing, `u` metres from its middle: w half its width, k how steep (1 round, 2 pointed).
const arch = (u, w, k = 2) => { const R = w * k, d = Math.abs(u) + R - w; return Math.sqrt(Math.max(0, R * R - d * d)); };
// Points along an arch, foot to foot.
const archLine = (w, k, n) => Array.from({ length: n + 1 }, (_, i) => { const u = -w * Math.cos(i / n * Math.PI); return [u, arch(u, w, k)]; });
// A wall from a to b with openings [{ x, w, sill, spring, k }], standing up to top(x); its broken top steps from course to course.
function wall(a, b, top, openings, thick, { step = 1.1, course = .45, arcs = 4, cell = 2.6, seed = 1, ends = true } = {}) {
  const r = rng(seed), marks = new Set([a, b]), add = v => { if (v > a + .02 && v < b - .02) marks.add(v); };
  for (const o of openings) for (let i = -arcs; i <= arcs; i++) add(o.x + o.w * Math.sin(i / arcs * Math.PI / 2));
  let xs = [...marks].sort((p, q) => p - q); const all = [];
  for (let k = 0; k + 1 < xs.length; k++) { all.push(xs[k]); const w = xs[k + 1] - xs[k], n = Math.max(1, Math.round(w / step)); for (let j = 1; j < n; j++) all.push(xs[k] + w * (j + (r() - .5) * .5) / n); } all.push(b);
  const cols = [];
  for (let k = 0; k + 1 < all.length; k++) {
    const x0 = all[k], x1 = all[k + 1], x = (x0 + x1) / 2, t = Math.max(0, Math.round(top(x) / course) * course), o = openings.find(o => Math.abs(x - o.x) < o.w), spans = [];
    if (!o) spans.push([0, 0, t, t]);
    else {
      const f = v => o.spring + arch(v - o.x, o.w, o.k ?? 2), l = f(x0), q = f(x1);
      if (o.sill > 0) spans.push([0, 0, Math.min(o.sill, t), Math.min(o.sill, t)]);
      if (t > Math.max(l, q) + course * .8) spans.push([l, q, t, t]);
    }
    cols.push({ x0, x1, spans });
  }
  return masonry(cols, thick, { cell, ends });
}
// Rough hands and long years: a slow wander of every surface. Walls of strips give their `cell`: between its courses the wander
// runs straight, so strips cut at different heights still meet without a gap.
const wander = (m, amp, size, seed = 5, hard = 34, cell = 0) => {
  const off = (x, y, z) => { const k = Math.min(1, y / 1.5 + .3) * amp; return [noise(x / size, y / size, z / size, seed) * k, noise(x / size + 9, y / size, z / size, seed + 1) * .5 * k, noise(x / size, y / size + 5, z / size, seed + 2) * k]; };
  return warp(m, (x, y, z) => { let d; if (cell) { const j = Math.floor(y / cell + 1e-6); d = mix3(off(x, j * cell, z), off(x, (j + 1) * cell, z), y / cell - j); } else d = off(x, y, z); return [x + d[0], y + d[1], z + d[2]]; }, hard);
};
// Loose blocks lying about: list of [x, y, z, size]
const blocks = (s, list, layer, tint, r, l) => { for (const [x, y, z, k] of list) s.add(box(k * r.range(.9, 1.7), k * r.range(.5, .8), k * r.range(.8, 1.2), l || k < .85 ? 0 : k * .06), layer, { at: [x, y, z], rot: [r.range(-.35, .35), r() * 6, r.range(-.35, .35)], tint }); };

const parts = {};

/* ================================================================ the altar */
// Seven bowed backs carry a dish, on three low steps cut with rays: the eclipse seen from above.
parts.altar = levels(l => {
  const s = new Shape(), seg = by(l, 56, 28, 14), base = [.74, .78, .84];
  const steps = lathe([[3.7, 0], [3.68, .13], [3.62, .15], [3.02, .16], [3, .28], [2.95, .3], [2.32, .31], [2.3, .43], [2.24, .45], [0, .46]].filter((p, i) => !l || [0, 1, 3, 4, 6, 7, 9].includes(i)), seg, { hard: 30 });
  const ray = a => { const t = ((a / TAU * 14) % 1 + 1) % 1; return Math.abs(t - .5) * 2; };
  const chip = l > 1 ? steps : warp(steps, (x, y, z) => { const r = Math.hypot(x, z), a = Math.atan2(x, z), k = noise(a * 9, r * 3, 0, 4); return y > .02 && k > .32 ? [x * (1 - (k - .32) * .12), y - (k - .32) * .1, z * (1 - (k - .32) * .12)] : [x, y, z]; }, 28);
  s.add(l ? chip : split(chip, .8), 'stone', { tint: (x, y, z, nx, ny) => { const r = Math.hypot(x, z), a = Math.atan2(x, z), w = 1 + fbm(x * 1.2, y, z * 1.2, 8) * .5; let c = mul3(base, w); if (ny > .6) c = mix3(c, mul3(base, [.55, .24, .17]), smooth(.35, .75, ray(a)) * smooth(3.7, 1.3, r) * .85 + smooth(2, 1.1, r) * .5); else c = mix3(c, mul3(base, DAMP), .5); return c; } });
  // the bearers
  const one = (cx, cz, a) => S.move(S.blend(.12,
    S.ellipsoid([.26, .27, .34], [0, .3, .02]), S.ellipsoid([.17, .16, .19], [0, .36, .34]),           // the back and the bowed head
    S.limb([-.2, .36, .16], [-.23, .04, .4], .09, .06), S.limb([.2, .36, .16], [.23, .04, .4], .09, .06), S.ellipsoid([.25, .15, .3], [0, .1, -.12])), [cx, .44, cz], a);
  const seven = Array.from({ length: 7 }, (_, i) => { const a = (i + .5) / 7 * TAU; return one(Math.sin(a) * .74, Math.cos(a) * .74, a); });
  if (l < 2) s.add(carve(S.rough(S.union(...seven, S.cylinder(.56, .4, 1.1)), .02, .16, 3, 2), [-1.35, .38, -1.35], [1.35, 1.16, 1.35], by(l, .042, .08), by(l, 2900, 620), { error: .02 }), 'stone', { tint: (x, y, z, nx, ny) => mix3(mul3(base, .92 + fbm(x * 3, y * 3, z * 3, 2) * .4), mul3(base, [.4, .2, .16]), smooth(.62, .1, noise(Math.atan2(x, z) * 5, y * .4, 1, 3) + .4) * smooth(.5, 1.05, y) * .8) });
  else s.add(cylinder(.95, .62, 7, { top: .8, caps: false }), 'stone', { at: [0, .44, 0], tint: mul3(base, .55) });
  const dish = lathe(l > 1 ? [[.7, .96], [1.25, 1.24], [1.1, 1.38], [0, 1.06]] : [[.5, .9], [.86, .98], [1.12, 1.1], [1.25, 1.24], [1.25, 1.33], [1.17, 1.4], [1.06, 1.38], [.98, 1.28], [.7, 1.13], [.35, 1.06], [0, 1.04]], by(l, 42, 21, 10), { hard: 34 });
  s.add(l ? dish : warp(dish, (x, y, z) => { const a = Math.atan2(x, z), n = Math.max(0, noise(a * 3.2, 2, 0, 6) - .28); return y > 1.2 ? [x * (1 - n * .12), y - n * .22, z * (1 - n * .12)] : [x, y, z]; }, 30), 'stone', {
    tint: (x, y, z, nx, ny) => { const r = Math.hypot(x, z), inn = r < 1.12 && y > 1 && ny > -.2; return inn ? mix3([.34, .1, .07], [.12, .05, .04], smooth(.9, .1, r)) : mix3(mul3(base, 1.05), mul3(base, [.42, .18, .13]), smooth(.1, .5, noise(Math.atan2(x, z) * 4, 0, 3, 5) + .1) * .9); },
    glow: (x, y, z, nx, ny) => { const r = Math.hypot(x, z); return ny > .2 && y < 1.2 && r < .85 && y > 1 ? .16 * smooth(.85, .2, r) * (.5 + noise(x * 5, 0, z * 5, 9)) : 0; } });
  return s.shade({ reach: .9, dark: .22 });
});

/* ---------- a kneeling stone: a mourner left half in the block ---------- */
parts.kneeler = levels(l => {
  const s = new Shape(), base = [.74, .8, .88], both = (a, b, r0, r1) => [S.limb(a, b, r0, r1), S.limb([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r0, r1)];
  const robe = S.blend(.16, S.limb([0, 1.5, -.22], [0, .55, -.12], .43, .74), S.ellipsoid([.66, .42, .72], [0, .62, .28]), S.ellipsoid([.7, .36, .74], [0, .5, -.72]), S.limb([0, 1.25, -.24], [0, 2.2, -.06], .46, .42), ...both([.4, 2.26, -.02], [.3, 2.3, 0], .27, .28));
  const hood = S.blend(.1, S.ellipsoid([.36, .43, .43], [0, 2.78, .3]), S.limb([0, 3.12, .02], [0, 2.4, -.22], .17, .34), S.limb([-.2, 2.45, .3], [.2, 2.45, .3], .24)), hollow = S.ellipsoid([.235, .36, .36], [0, 2.62, .72]);
  const arms = S.blend(.07, ...both([.5, 2.2, .04], [.47, 1.62, .42], .215, .19), ...both([.47, 1.62, .42], [.1, 1.98, .82], .19, .125), ...both([.45, 1.6, .44], [.4, 1.02, .5], .17, .05), ...both([.06, 1.96, .82], [.03, 2.36, .86], .085, .045));
  const fold = (x, y, z) => { const a = Math.atan2(x, z + .15), k = smooth(2.4, .9, y); return (1 - Math.abs(Math.sin(a * 6.5 + noise(a * 2, y * .5, 0, 4) * 1.6))) * .085 * k + Math.abs(Math.sin(y * 7 + z * 5)) * .022 * smooth(1.1, 1.6, y); };
  const figure = S.blend(.05, (x, y, z) => robe(x, y, z) + fold(x, y, z), arms, S.carve(.03, hood, hollow));
  const block = S.rough(S.box([.92, .22, 1.24], [0, .1, -.12], .05), .06, .5, 12, 2), back = S.rough(S.both(S.box([.62, 1.15, .3], [0, 1.1, -.74], .1), S.plane([0, .35, -.6], .72)), .1, .5, 14, 3);
  const f = S.rough(S.blend(.06, figure, block, back), .022, .24, 11, 2);
  s.add(carve(f, [-1.1, -.12, -1.55], [1.1, 3.55, 1.35], by(l, .055, .09, .19), by(l, 2700, 640, 130), { floor: true, error: by(l, .02, .06, .25), hard: by(l, 42, 55, 70) }), 'stone', {
    tint: (x, y, z, nx, ny, nz) => { const c = weather({ base, moss: .75, foot: .9, rain: .7, seed: 21, size: .45 })(x, y, z, nx, ny, nz), dark = Math.hypot(x / .25, (y - 2.62) / .38, (z - .66) / .4) < 1.04 && z < .98; return mul3(c, dark ? .22 : 1 - smooth(.02, .08, fold(x, y, z)) * .4 * smooth(2.4, 1, y)); } });
  return s.shade({ reach: 1.2, dark: .18 });
});

/* ================================================================ the roofless cathedral */
// Nave along z, its front to +z. A drive leads in under the great door (7 m clear), up the nave between the piers and out
// through the breach in the end wall, under the rose: a black disc in a ring of light, the eclipse in stone.
const COURSE = .5;
parts.cathedral = levels(l => {
  const s = new Shape(), r = rng(41), base = STONE, cell = by(l, 5.2, 40, 40), arcs = by(l, 3, 2, 1), step = by(l, 2.15, 8, 20);
  const soot = (x, y, z) => smooth(.1, .5, noise(x * .23, y * .12, z * .23, 77)) * smooth(2, 9, y) * smooth(26, 12, y) * .55;
  const tint = weather({ base, foot: 3.4, moss: .75, rain: .75, patch: .32, seed: 31, size: 1.7, soot }), dark = weather({ base: mul3(base, .6), foot: 3, seed: 33, size: 1.4 });
  const add = (m, o = {}, t = tint) => s.add(m, 'stone', { tint: t, ...o });
  // The walls are laid in courses of cut stone: the brick surface, three times its size and bleached of its red.
  const laid = (m, o = {}, t = tint) => s.add({ ...m, uv: m.uv.map(v => v * .3) }, 'brick', { tint: (...p) => mul3(t(...p), [1.75, 2, 2.3]), ...o });
  const rough = l ? m => m : m => wander(m, .13, 2.6, 17, 30, cell);
  // The side walls: six bays of lancets, the roofline eaten away; the right one breached.
  const BAY = 6.6, Z0 = -23, bays = [0, 1, 2, 3, 4, 5].map(i => Z0 + 3.6 + i * BAY);
  const jag = (seed, amp) => t => (noise(t * .7, seed, 0, 50) * .7 + noise(t * 1.9, seed, 3, 51) * .3) * amp;
  const jl = jag(1, 2.6), jr = jag(2, 3.4);
  const profiles = [
    z => { const k = z; return k < -17 ? 17.6 : lerp(17.6, 12.2, smooth(-17, -9, k)) + smooth(-6, 14, k) * 6.4 + jl(z) * smooth(-19, -14, k) * smooth(17, 13, k); },
    z => { const k = z; return k > 6 ? 18.2 + jr(z) * .25 : k > -4 ? lerp(1.6, 17.5, smooth(-3.2, 5.5, k)) + jr(z) * .8 : k > -11 ? 1 + Math.abs(jr(z)) * .5 : lerp(13.6, 1.2, smooth(-20, -10.6, k)) + jr(z) * .7; }
  ];
  const lance = z => ({ x: z, w: 1.35, sill: 4.2, spring: 10.4, k: 1.9 });
  [-1, 1].forEach((side, i) => {
    const m = rough(wall(-23, 18.4, profiles[i], (l > 1 ? bays.filter((_, b) => b % 2 === i) : bays).map(lance), 1.7, { step, course: by(l, .45, .9, 1), arcs, cell, seed: 7 + i }));
    // (the wall lies along x: turned to run along z)
    laid(m, { at: [side * 11, 0, 0], rot: [0, -Math.PI / 2, 0] });
    if (l < 2) bays.forEach((z, b) => {
      const top = profiles[i](z), whole = top > 15.4;
      if (whole) {
        for (const f of l ? [1] : [-1, 1]) add(rod(archLine(1.5, 1.9, by(l, 8, 4)).map(([u, h]) => [side * (11 + f * .92), 10.4 + h, z + u]), .19, 3));
        // tracery: one mullion and two small heads, half of them gone
        if (r() < .75) { const st = r() < .7; add(rod([[side * 11, 4.2, z], [side * 11, st ? 10.6 : 7.4 + r() * 2, z]], .12, by(l, 4, 3)), {}, dark); if (st) for (const f of [-1, 1]) if (r() < .8) add(rod(archLine(.66, 2, by(l, 6, 2)).map(([u, h]) => [side * 11, 10.4 + h, z + f * .68 + u]), .11, 3), {}, dark); }
      }
    });
    // Buttresses between the bays, in three steps back, capped with slopes; a finial where the wall is whole.
    for (let b = 0; b <= 6; b++) {
      const z = Z0 + .3 + b * BAY, h = profiles[i](clamp(z, -22.6, 18)); if (h < 3 || l > 1) continue;
      const tiers = [[1.5, 0, Math.min(6.2, h - .6)], [1.05, 6.2, Math.min(11.4, h - .8)], [.6, 11.4, Math.min(16, h - .9)]].slice(0, by(l, 3, 2));
      for (const [d, y0, y1] of tiers) { if (y1 - y0 < 1.2) continue; const wz = 1.25, x0 = side * 11.7, X = x0 + side * d; const lo = y1 - (l > 1 ? 0 : .8);
        const m = blank(), q = (a, b2, c, e) => face(m, side > 0 ? [a, b2, c, e] : [e, c, b2, a]);
        q([X, y0, wz / 2], [X, y0, -wz / 2], [X, lo, -wz / 2], [X, lo, wz / 2]); q([x0, y0, wz / 2], [X, y0, wz / 2], [X, lo, wz / 2], [x0, y1 + .1, wz / 2]); q([X, y0, -wz / 2], [x0, y0, -wz / 2], [x0, y1 + .1, -wz / 2], [X, lo, -wz / 2]); q([X, lo, wz / 2], [X, lo, -wz / 2], [x0, y1 + .1, -wz / 2], [x0, y1 + .1, wz / 2]);
        laid(l ? m : split(m, 6), { at: [0, 0, z] }); }
      if (h > 16.4 && l < 2 && b % 2 === i) add(lathe([[.62, 0], [.62, 1.5], [.78, 1.55], [.7, 1.75], [.1, 4.1], [0, 4.2]], 4, { hard: 20 }), { at: [side * 11.6, h - .2, z], rot: [0, Math.PI / 4, r.range(-.05, .05)] });
    }
    if (l < 2) for (const [z0, z1] of i ? [[7, 18]] : [[-23, 18]]) { add(l ? box(.35, .3, z1 - z0) : split(box(.35, .3, z1 - z0), 8), { at: [side * 11.95, 3.75, (z0 + z1) / 2] }); add(box(.3, .3, z1 - z0), { at: [side * 10.05, 3.75, (z0 + z1) / 2] }); }
  });
  // The end wall: the rose, a gable broken on its right shoulder, and the breach one drives out through.
  const RY = 16.6, RR = 5.1, je = jag(5, 1.7);
  const gable = x => { const g = 28.2 - Math.abs(x + .6) * 1.02; return x > 3.4 ? Math.min(g, lerp(24.2, 14.8, smooth(3.2, 9.5, x)) + je(x)) : x < -8 ? 19.4 + je(x) * .4 : g + je(x) * .25; };
  {
    const n = by(l, 7, 4, 2), marks = new Set([-12, 12]); for (let i = -n; i <= n; i++) marks.add(RR * Math.sin(i / n * Math.PI / 2)); const bw = 3.3, breach = x => 8.2 + noise(x * .9, 3, 0, 61) * 1.6 - Math.abs(x) * .75 - (x > 0 ? .8 : 0);
    for (let i = 0; i <= by(l, 6, 3, 1); i++) marks.add(-bw + 2 * bw * i / by(l, 6, 3, 1));
    const xs = [...marks].sort((a, b) => a - b), all = []; for (let k = 0; k + 1 < xs.length; k++) { const w = xs[k + 1] - xs[k]; if (w < .02) continue; const c = Math.max(1, Math.round(w / step)); for (let j = 0; j < c; j++) all.push(xs[k] + w * j / c); } all.push(12);
    const cols = []; for (let k = 0; k + 1 < all.length; k++) { const a = all[k], b = all[k + 1], x = (a + b) / 2, t = Math.round(gable(x) / .45) * .45, inR = Math.abs(x) < RR, inB = Math.abs(x) < bw, hr = v => Math.sqrt(Math.max(0, RR * RR - v * v)), low = inB ? (l > 1 ? 6.8 : Math.round(breach(x) / .45) * .45) : 0; cols.push({ x0: a, x1: b, spans: inR ? [[low, low, RY - hr(a), RY - hr(b)], [RY + hr(a), RY + hr(b), t, t]] : [[low, low, t, t]] }); }
    laid(rough(masonry(cols, 1.8, { cell })), { at: [0, 0, -24] });
    // The black sun and its ring, held by thin rays (thirteen, so no two of them ever make a cross).
    const disc = lathe(l ? [[0, -.4], [2.72, -.3], [2.72, .3], [0, .4]] : [[0, -.42], [2.55, -.42], [2.75, -.25], [2.75, .25], [2.55, .42], [0, .42]], by(l, 26, 14, 8), { hard: 30 });
    s.add(put(disc, { rot: [Math.PI / 2, 0, 0], at: [.12, RY + .1, -24] }), 'rock', { tint: [.5, .56, .62] });
    if (l < 2) for (const f of l ? [1] : [-1, 1]) { add(rod(Array.from({ length: by(l, 25, 13) }, (_, i) => { const a = i / by(l, 24, 12) * TAU; return [Math.sin(a) * (RR + .12), RY + Math.cos(a) * (RR + .12), -24 + f * .95]; }), .26, 3)); }
    if (l < 2) add(rod(Array.from({ length: by(l, 25, 13) }, (_, i) => { const a = i / by(l, 24, 12) * TAU; return [.12 + Math.sin(a) * 3.35, RY + .1 + Math.cos(a) * 3.35, -24]; }), .09, 3), {}, dark);
    for (let i = 0; i < 13; i++) { if (i === 3 || i === 4 || l > 1 && i % 4) continue; const a = (i + .35) / 13 * TAU, S1 = Math.sin(a), C1 = Math.cos(a), long = i === 9 ? .6 : 1; add(rod([[.12 + S1 * 2.6, RY + .1 + C1 * 2.6, -24, .17], [S1 * lerp(2.6, RR + .1, long), RY + C1 * lerp(2.6, RR + .1, long), -24, .09]], .1, by(l, 4, 3, 2)), {}, dark); }
  }
  // The front: great door, broken gable falling away from the standing tower.
  const jf = jag(8, 1.6), fr = x => lerp(25.4, 12.2, smooth(-4.4, 5.4, x)) + jf(x) * 1.1;
  laid(rough(wall(-5.2, 5.4, fr, [{ x: 0, w: 3.5, sill: 0, spring: 5, k: 1.35 }], 2, { step, course: by(l, .45, .9, 1), arcs: by(l, 7, 4, 2), cell, seed: 12 })), { at: [0, 0, 24] });
  if (l < 2) for (const [w, d, q] of by(l, [[3.68, 1.12, .24], [4.06, 1.02, .26], [4.42, .95, .24]], [[3.8, 1.1, .4]])) { const A = archLine(w, 1.35, by(l, 12, 6)).map(([u, h]) => [u, 5 + h, 24 + d]); add(rod([[-w, 0, 24 + d], ...A, [w, 0, 24 + d]], q, by(l, 4, 3))); }
  // Towers: one up to its broken crown, one a stump.
  const tower = (X, Z, H, crown, belfry) => {
    const W = 3.3, t = weather({ base, foot: 3.4, moss: .7, rain: .85, patch: .34, seed: 35, size: 1.8, soot: (x, y, z) => smooth(belfry ? 22 : 99, belfry ? 30 : 100, y) * smooth(44, 34, y) * .5 * smooth(-.2, .4, noise(x * .4, y * .2, z * .4, 5)) });
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, ops = belfry ? (l > 1 ? [{ x: 0, w: 1.5, sill: 24.5, spring: 31, k: 1.8 }] : [{ x: -1.15, w: .8, sill: 24.5, spring: 31.5, k: 1.9 }, { x: 1.15, w: .8, sill: 24.5, spring: 31.5, k: 1.9 }]) : [];
      if (!l) ops.push(...(belfry ? [] : [{ x: 0, w: .55, sill: 8.5, spring: 11.5, k: 1.9 }]));
      let m = wall(-W, W, x => crown(k, x), ops, .9, { step: by(l, 1.7, 6.6, 7), course: by(l, .45, .9, 1), arcs: by(l, 3, 1, 1), cell: by(l, 5.8, 20, 60), seed: 20 + k + X, ends: true });
      { const below = belfry ? 23 : 8.8, keep = []; for (let q = 0; q < m.i.length; q += 3) { const v = m.i.slice(q, q + 3); if (m.n[v[0] * 3 + 2] > -.5 || v.some(j => m.p[j * 3 + 1] > below)) keep.push(...v); } m = { ...m, i: keep }; }   // (nobody sees the inside under its floor)
      laid(l ? m : wander(m, .09, 2.6, 19 + k, 30, 5.8), { at: [X + Math.sin(a) * (W - .45), 0, Z + Math.cos(a) * (W - .45)], rot: [0, a, 0] }, t);
      if (l < 2) for (const y of belfry ? by(l, [7.6, 15.8, 23.4, 36.4], [15.8, 36.4]) : by(l, [7.6], [])) add(box(W * 2 + .5, by(l, .42, .5), .36, l ? 0 : .1), { at: [X + Math.sin(a) * (W + .06), y, Z + Math.cos(a) * (W + .06)], rot: [0, a, 0] }, t);
      if (!l && belfry) { // blind arches on the lower stages, and hoods over the bell openings
        for (const [y, hh, n] of [[9.2, 4, 3], [17.2, 3.9, 3]]) for (let q = 0; q < n; q++) { const u = (q - 1) * 1.9; const pts = [[u - .7, y], ...archLine(.7, 1.9, 4).map(([v, h]) => [u + v, y + hh + h]), [u + .7, y]].map(([p, h]) => [X + Math.sin(a) * (W + .1) + Math.cos(a) * p, h, Z + Math.cos(a) * (W + .1) - Math.sin(a) * p]); if (k < 2 || q !== 1) add(rod(pts, .13, 3), {}, t); }
        for (const u of [-1.15, 1.15]) add(rod(archLine(.98, 1.9, 6).map(([v, h]) => [X + Math.sin(a) * (W + .12) + Math.cos(a) * (u + v), 31.5 + h, Z + Math.cos(a) * (W + .12) - Math.sin(a) * (u + v)]), .16, 3), {}, t);
      }
    }
    // stepped buttresses on the corners
    if (l < 2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [d, y0, y1] of belfry ? [[.62, 0, 15.6], [.36, 15.6, 30]] : [[.55, 0, Math.min(9, H - 3)]]) laid(l ? box(1, y1 - y0, 1) : split(box(1.15, y1 - y0, 1.15), 8), { at: [X + sx * (W + d - .5), y0, Z + sz * (W + d - .5)] }, t);
    if (belfry && l < 2) add(box(W * 2 - .8, .5, W * 2 - .8), { at: [X, 23.2, Z] }, mul3(base, .3)); else if (l < 2) add(box(W * 2 - .8, 1, W * 2 - .8), { at: [X, 9, Z] }, mul3(base, .35));
  };
  const jt = jag(11, 2);
  tower(-8.5, 21.2, 46, (k, x) => { const u = k === 0 ? x : k === 2 ? -x : k === 1 ? 3.3 : -3.3, v = k === 0 ? 3.3 : k === 2 ? -3.3 : k === 1 ? -x : x; return 39.4 - smooth(-1, 4.5, u - v * .4) * 4.4 + (l > 1 ? 0 : jt(u + v * 1.7) * .8); }, true);
  // what is left of its spire: a torn paper crown of eight leaves
  { const n = 8, m = blank(), tops = [46, 44.6, 42.2, 40.6, 39.7, 41, 43.4, 45]; for (let k = 0; k < n; k++) { const a0 = k / n * TAU + Math.PI / 8, a1 = a0 + TAU / n, q = (a, y) => { const rr = 3 * (1 - (y - 38) / 15.5); return [-8.5 + Math.sin(a) * rr, y, 21.2 + Math.cos(a) * rr]; }, t0 = tops[k], t1 = tops[(k + 1) % n], c = by(l, 3, 1, 1);
    for (let j = 0; j < c; j++) { const y = (t, f) => lerp(38, t, f); const A = [q(a0, y(t0, j / c)), q(a1, y(t1, j / c)), q(a1, y(t1, (j + 1) / c)), q(a0, y(t0, (j + 1) / c))]; face(m, A); face(m, A.slice().reverse()); } }
    add(m); if (l < 2) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; if (k === 1) continue; add(lathe([[.6, 0], [.55, 2.4], [.72, 2.5], [.66, 2.7], [.06, 5.6], [0, 5.6]], 4, { hard: 20 }), { at: [-8.5 + Math.sin(a) * 4, 37.4, 21.2 + Math.cos(a) * 4] }); } }
  tower(8.5, 21.2, 17, (k, x) => { const u = k === 0 ? x : k === 2 ? -x : k === 1 ? 3.3 : -3.3, v = k === 0 ? 3.3 : k === 2 ? -3.3 : k === 1 ? -x : x; return 15.2 - u * .8 - v * .7 + (l > 1 ? 0 : jt(u * 1.3 + v * 1.1 + 7) * 1.5); }, false);
  // Piers of the nave, whole and broken, and what still springs from them.
  const PX = 6.1, rows = [-17, -10.4, -3.8, 2.8, 9.4], H = [[13.6, 13.6, 13.6, 5.2, 2.4], [13.6, 13.6, 1.6, 7.4, 13.6]];
  const pier = (h, whole) => l > 1 ? lathe([[1.1, 0], [.95, h], [0, h]], 4) : lathe([[1.25, 0], ...(l ? [] : [[1.25, .5]]), [1.02, .85], ...(l ? [] : [[.92, 1]]), [.8, h - (whole ? 1.3 : 0)], ...(whole ? l ? [[1.3, h - .3], [1.3, h]] : [[.86, h - 1.2], [1.2, h - .5], [1.3, h - .4], [1.3, h]] : []), [0, h + (whole ? 0 : .3)]], by(l, 9, 5, 5), { hard: 30 });
  [-1, 1].forEach((side, i) => rows.forEach((z, k) => { const h = H[i][k]; if (l > 1 && h < 13) return; add(l ? pier(h, h > 13) : wander(split(pier(h, h > 13), 7), .1, 1.6, 23 + k, 32), { at: [side * PX, 0, z] }); }));
  // two great arches still cross the nave, a third ends in the air
  const rib = (z, from, to, q = .62) => add(rod(Array.from({ length: by(l, 12, 6, 4) }, (_, i) => { const t = lerp(from, to, i / by(l, 11, 5, 3)), u = -PX * Math.cos(t * Math.PI); return [u, 13.4 + arch(u, PX, 1.45), z]; }), q, by(l, 6, 4, 3), l < 2));
  rib(-17, 0, 1); rib(-10.4, 0, 1); if (l < 2) { rib(-3.8, 0, .4, .56); rib(9.4, .72, 1, .56); }
  if (l < 2) for (const side of [-1, 1]) for (const [z0, z1] of side < 0 ? [[-17, -10.4], [-10.4, -3.8]] : [[-17, -10.4]]) add(rod(archLine((z1 - z0) / 2, 1.5, by(l, 8, 5)).map(([u, h]) => [side * PX, 13.4 + h * .72, (z0 + z1) / 2 + u]), .5, by(l, 5, 3)));
  // Fallen vault: drums, wedges and heaps along the sides; the way down the middle stays open.
  if (l < 2) {
    const heap = (x, z, R, h, n) => {
      const edge = a => R * (1 + noise(Math.sin(a) * 2 + x, z, Math.cos(a) * 2, 9) * .3), high = (X, Z) => { const k = Math.max(0, 1 - Math.hypot(X, Z) / edge(Math.atan2(X, Z))); return h * k * k * (3 - 2 * k) * (1 + noise(X * .8 + x, 0, Z * .8 + z, 12) * .7) + noise(X * 2.3 + x, 1, Z * 2.3 + z, 13) * .5 * Math.min(1, k * 3) - .05; };
      const m = boxUV(normals(sheet((u, v) => { const a = u * TAU, q = edge(a) * v, X = Math.sin(a) * q, Z = Math.cos(a) * q; return [X, high(X, Z), Z]; }, by(l, 14, 6), by(l, 5, 2), { double: false }), 24)); s.add(put(flip(m), { at: [x, 0, z] }), 'rock', { tint: weather({ base: [2.4, 2.4, 2.5], foot: .6, seed: 44, size: .5 }) });
      const list = []; for (let i = 0; i < n; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * R * 1.05; const X = Math.sin(a) * q, Z = Math.cos(a) * q, k = r.range(.35, 1.05); list.push([x + X, Math.max(-.08, high(X, Z) - k * .22), z + Z, k]); } blocks(s, list, 'stone', tint, r, l); };
    heap(-8, 5.4, 3.1, 2, by(l, 9, 0)); heap(8.1, -5.6, 3.6, 2.4, by(l, 10, 0)); heap(7.6, 13.4, 2.4, 1.3, by(l, 6, 0)); if (!l) { heap(-8.3, -19.6, 2.4, 1.4, 5); heap(5.6, -21, 2.2, 1.2, 5); } heap(13, -7.4, 2.6, 1.4, by(l, 6, 0));
    if (!l) for (const [x, z, a] of [[-4.6, 6.6, .5], [-6.4, 11.6, 1.8], [4.7, -2, 2.5]]) add(put(pier(2.4, false), { rot: [Math.PI / 2 - .06, a, 0] }), { at: [x, .85, z] });
  }
  return s.shade({ reach: 5, dark: .24, rays: by(l, 48, 40, 32) });
});

/* ================================================================ the line of pylons */
const RUST = (x, y, z) => { const k = noise(x * .5, y * .22, z * .5, 61); return mix3([.62, .6, .6], [.95, .66, .5], smooth(-.2, .5, k)); };
// One lattice tower, drawn through `at`, which bends it: four legs to a waist, then two horns that hold a beam between them,
// so its outline is a horned head and never a cross. The beam carries three wires, the horns' tips two more (see wire).
const HANG = [[-6.1, 28.2], [0, 28.2], [6.1, 28.2]], TIPS = [[-4.4, 34], [4.4, 34]], WIRE_Y = 1.6;
function pylon(l, at, { hung = [1, 1, 1] } = {}) {
  const s = new Shape(), k = by(l, 1, 1.5, 3), half = y => lerp(3, .85, Math.pow(y / 19.4, .85)), add = (a, b, r) => s.add(strut(at(...a), at(...b), r * k), 'iron', { tint: RUST }), C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const ys = by(l, [0, 4.8, 8.8, 12.1, 14.9, 17.3, 19.4], [0, 6.6, 12.4, 16.6, 19.4], [0, 10.5, 19.4]);
  for (let j = 0; j + 1 < ys.length; j++) {
    const y0 = ys[j], y1 = ys[j + 1], a = half(y0), b = half(y1);
    for (const [sx, sz] of C) add([sx * a, y0, sz * a], [sx * b, y1, sz * b], .1);
    for (let q = 0; q < 4; q++) {
      if (l > 1 && (q & 1 || !j)) continue;
      const p = C[q], n = C[(q + 1) % 4], g = j & 1 ? [p, n] : [n, p], A = [g[0][0] * a, y0, g[0][1] * a], B = [g[1][0] * b, y1, g[1][1] * b]; add(A, B, .05);
      if (l < 2 && (!l || j === 3)) add([p[0] * b, y1, p[1] * b], [n[0] * b, y1, n[1] * b], .045);
      if (!l && j < 3) { const mid = A.map((v, i) => (v + B[i]) / 2); add(mid, [g[0][0] * b, y1, g[0][1] * b], .035); add(mid, [g[1][0] * a, y0, g[1][1] * a], .035); }
    }
  }
  // the horns: each a tapering lattice from the waist outward and up, curving in again at the beam
  const N = by(l, 5, 3, 2), out = t => .85 + 3.7 * Math.sin(Math.min(1, t * 1.06) * 1.5), Y = t => 19.4 + 9 * t, wd = t => lerp(.85, .42, t);
  for (const sx of [-1, 1]) {
    for (let j = 0; j < N; j++) { const t0 = j / N, t1 = (j + 1) / N, i0 = Math.max(0, out(t0) - lerp(1.7, .8, t0)), i1 = Math.max(0, out(t1) - lerp(1.7, .8, t1));
      for (const sz of l > 1 ? [0] : [-1, 1]) { add([sx * out(t0), Y(t0), sz * wd(t0)], [sx * out(t1), Y(t1), sz * wd(t1)], .08); add([sx * i0, Y(t0), sz * wd(t0)], [sx * i1, Y(t1), sz * wd(t1)], .07);
        if (l < 2) add([sx * (j & 1 ? i0 : out(t0)), Y(t0), sz * wd(t0)], [sx * (j & 1 ? out(t1) : i1), Y(t1), sz * wd(t1)], .04); }
      if (!l) { add([sx * out(t0), Y(t0), wd(t0) * (j & 1 ? 1 : -1)], [sx * out(t1), Y(t1), wd(t1) * (j & 1 ? -1 : 1)], .035); add([sx * out(t1), Y(t1), -wd(t1)], [sx * out(t1), Y(t1), wd(t1)], .035); } }
    // the horn's tip above the beam
    for (const [x, z] of l > 1 ? [[3.6, 0]] : [[4.6, .42], [4.6, -.42], [3.4, 0]]) add([sx * x, 29.6, z], [sx * 4.4, 34, 0], .06);
    // the beam's end
    for (const z of l > 1 ? [0] : [-.42, .42]) { add([sx * 4.55, 28.4, z], [sx * 6.5, 28.7, 0], .06); add([sx * 4.55, 29.7, z], [sx * 6.5, 28.7, 0], .05); }
  }
  for (const z of l > 1 ? [0] : [-.42, .42]) { add([-4.6, 28.4, z], [4.6, 28.4, z], .06); add([-4.6, 29.7, z], [4.6, 29.7, z], .06); const n = by(l, 8, 4, 0); for (let i = 0; i < n; i++) add([-4.6 + i * 9.2 / n, i & 1 ? 29.7 : 28.4, z], [-4.6 + (i + 1) * 9.2 / n, i & 1 ? 28.4 : 29.7, z], .035); }
  if (!l) for (let i = 0; i <= 6; i++) add([-4.6 + i * 9.2 / 6, 28.4, i & 1 ? .42 : -.42], [-4.6 + Math.min(6, i + 1) * 9.2 / 6, 28.4, i & 1 ? -.42 : .42], .03);
  if (l < 2) HANG.forEach(([x, y], i) => { if (!hung[i]) return; const e = at(x, y + .3, 0), h = -WIRE_Y - .3; s.add(l ? strut(e, [e[0], e[1] + h, e[2]], .1) : lathe([[.03, h], [.14, h + .1], [.05, h + .3], [.14, h + .42], [.05, h + .62], [.14, h + .74], [.05, h + .94], [.14, h + 1.06], [.03, 0]], 5, { hard: 80 }), l ? 'iron' : 'bone', { at: l ? undefined : e, tint: [.6, .72, .66] }); });
  if (l < 2) for (const [sx, sz] of C) { const p = at(sx * 3.02, 0, sz * 3.02); s.add(box(.9, .5, .9, l ? 0 : .06), 'stone', { at: [p[0], 0, p[2]], tint: [.62, .66, .66] }); }
  return l ? s : s.shade({ reach: 1, dark: .5, rays: 24 });
}
parts.pylon = levels(l => pylon(l, (x, y, z) => [x + noise(y * .2, x, 0, 3) * .06, y, z]));
// The bent one: something leaned on it. It folds at the waist and hangs its horned head.
parts.pylon_bent = levels(l => {
  const spine = []; { let z = -1.5, y = 0; for (let i = 0; i <= 340; i++) { const t = i / 10, a = smooth(9, 22, t) * 1.9 + t * .003; spine.push([z, y, a]); z += Math.sin(a) * .1; y += Math.cos(a) * .1; } }
  const at = (x, y, z) => { const [sz, sy, a] = spine[clamp(Math.round(y * 10), 0, 340)], q = z * (1 - smooth(10, 14, y) * smooth(19, 15, y) * .5) + (y > 9 && y < 17 ? noise(y, x, 0, 7) * .3 : 0); return [x * (1 + smooth(12, 15, y) * smooth(19, 15, y) * .25) + smooth(12, 30, y) * 1.3, sy - Math.sin(a) * q, sz + Math.cos(a) * q]; };
  return pylon(l, at, { hung: [1, 0, 1] });
});
// Five sagging lines from pylon to pylon, 100 m along z, at their true height (put at y = 0, half way between two pylons).
parts.wire = levels(l => {
  const s = new Shape(), n = by(l, 12, 7, 4), r = by(l, .024, .05, .1);
  for (const [x, y, sag] of [...HANG.map(([x, y]) => [x, y - WIRE_Y, 4.4 + x * .06]), ...TIPS.map(([x, y]) => [x, y, 3.2])]) s.add(tube(Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 2 - 1; return [x, y - sag * (1 - t * t), t * 50, r]; }), l > 1 ? 2 : 3, { cap: false }), 'iron', { tint: [.42, .42, .44] });
  return s;
});

/* ================================================================ the radio mast */
// Sixty metres of ladder held up by three ropes of wire, a crown of rods, and four great horns that listen.
parts.radio_mast = levels(l => {
  const s = new Shape(), k = by(l, 1, 1.35, 2.3), R = .72, H = 58, paint = (x, y, z) => mul3(RUST(x, y, z), Math.floor(y / 7.25) % 2 ? [1.5, 1.32, 1.2] : [.95, .5, .42]);
  const c = [0, 1, 2].map(i => [Math.sin(i / 3 * TAU) * R, Math.cos(i / 3 * TAU) * R]), add = (a, b, r, t = paint, seg = 3) => s.add(strut(a, b, r * k, seg), 'iron', { tint: t });
  const sway = y => Math.sin(y / 58 * 2.2) * .5 * (y / 58), p = (q, y, f = 1) => [q[0] * f + sway(y), y, q[1] * f], N = by(l, 32, 16, 4), M = by(l, 16, 8, 4);
  for (const q of c) for (let j = 0; j < M; j++) add(p(q, 1 + j * (H - 1) / M), p(q, 1 + (j + 1) * (H - 1) / M), .085);
  for (let j = 0; j < N; j++) for (let i = 0; i < 3; i++) { if (l > 1 && i) continue; const y0 = 1 + j * (H - 1) / N, y1 = 1 + (j + 1) * (H - 1) / N, a = c[i], b = c[(i + 1) % 3]; add(p(j & 1 ? a : b, y0), p(j & 1 ? b : a, y1), .042); }
  s.add(lathe([[.1, 0], [.12, 1.1], [.5, 1.12]], by(l, 6, 5, 3), { hard: 20 }), 'iron', { tint: [.6, .55, .5] }); s.add(box(1.7, .55, 1.7, l ? 0 : .08), 'stone', { tint: [.5, .54, .54] });
  // guys: three ways, at three heights, to blocks 20 m out
  for (let i = 0; i < 3; i++) { const a = (i / 3 + 1 / 6) * TAU, X = Math.sin(a) * 20, Z = Math.cos(a) * 20; for (const y of [19, 38, 56]) { const top = p([Math.sin(a) * .5, Math.cos(a) * .5], y), n = by(l, 5, 3, 1); let was = top; for (let j = 1; j <= n; j++) { const t = j / n, now = [lerp(top[0], X, t), lerp(y, .8, t) - Math.sin(t * Math.PI) * (.7 + y * .02), lerp(top[2], Z, t)]; add(was, now, by(l, .03, .035, .024), [.4, .4, .42]); was = now; } }
    s.add(box(1.3, 1, 1.3, l ? 0 : .08), 'stone', { at: [X, 0, Z], rot: [0, a, 0], tint: [.52, .56, .54] }); }
  // the crown: a cage of rods and one tall one
  add([sway(H), H, 0], [sway(H), 62, 0], .05); const n = by(l, 9, 7, 0); for (let i = 0; i < n; i++) { const a = i / n * TAU; add([sway(H), H + .4, 0], [sway(H) + Math.sin(a) * 2.6, H + 1.1, Math.cos(a) * 2.6], .025); add([sway(H) + Math.sin(a) * 2.6, H + 1.1, Math.cos(a) * 2.6], [sway(H) + Math.sin(a) * 2.9, H - 1.5, Math.cos(a) * 2.9], .02); }
  // horns: ears of iron, bell mouths down and outward
  const some = p => p.filter((_, i) => l < 2 || i % 3 === 0 || i === p.length - 1);
  const horn = lathe(some([[.12, 0], [.16, .7], [.3, 1.4], [.62, 2.1], [1.15, 2.6], [1.42, 2.72]]), by(l, 16, 9, 5), { hard: 70 }), inn = lathe(some([[1.42, 2.72], [1.1, 2.55], [.56, 2.02], [.2, 1.3], [.02, .8]]), by(l, 16, 9, 5), { hard: 70 });
  for (const [a, y, sc] of [[.4, 9.4, 1], [2.3, 8.3, .92], [4.5, 10.4, 1.05], [5.4, 7.2, .8]]) { const o = { at: [Math.sin(a) * .55 + sway(y), y, Math.cos(a) * .55], rot: [Math.PI / 2 + .16, a, 0], scale: sc }; s.add(horn, 'iron', { ...o, tint: (x, y, z) => mul3(RUST(x, y, z), [1.1, 1.1, .95]) }); s.add(inn, 'iron', { ...o, tint: [.22, .19, .17] }); }
  return l ? s : s.shade({ reach: 1, dark: .45, rays: 24 });
});

/* ================================================================ the water tower */
parts.water_tower = levels(l => {
  const s = new Shape(), k = by(l, 1, 1.3, 2), add = (a, b, r, o = {}) => s.add(strut(a, b, r * k, by(l, 4, 3, 3)), 'iron', { tint: RUST, ...o }), foot = 2.65, top = 1.9, H = 15;
  const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]], at = (q, y) => { const w = lerp(foot, top, y / H); return [q[0] * w, y, q[1] * w]; }, ys = l > 1 ? [0, 7.5, 15] : [0, 5, 10, 15];
  for (const q of c) { add(at(q, 0), at(q, H), .16); if (l < 2) s.add(box(.95, .45, .95, l ? 0 : .06), 'stone', { at: [q[0] * foot, 0, q[1] * foot], tint: [.52, .55, .54] }); }
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], f = (i + j) & 1; if (!(j === 1 && i === 2)) add(at(f ? a : b, ys[j]), at(f ? b : a, ys[j + 1]), .07); if (l < 2) add(at(a, ys[j + 1]), at(b, ys[j + 1]), .09); }
  // the tank: staves and hoops, one stave sprung; a cone of slates with a hole in it
  const seg = by(l, 20, 12, 7), stave = lathe([[3.05, 15.5], [3.25, 17.4], [3.25, 19.4], [3.1, 21.2]], seg, { hard: 60 }), out = blank();
  Object.assign(out, stave); s.add(l ? stave : warp(stave, (x, y, z) => { const a = Math.atan2(x, z), n = noise(a * 9, 0, 0, 5) * .05; return [x * (1 + n), y, z * (1 + n)]; }, 50), 'planks', { tint: (x, y, z) => { const a = Math.atan2(x, z), wet = smooth(.1, .5, noise(a * 2.4, y * .08, 1, 8)); return mix3([1.7, 1.75, 1.8], [.62, .72, .62], wet * .8); } });
  s.add(lathe([[0, 15.35], [3.2, 15.35], [3.2, 15.55], [3.05, 15.55]], seg, { hard: 30 }), 'planks', { tint: [.7, .7, .7] });
  if (l < 2) for (const y of [16.1, 17.4, 18.8, 20.2]) s.add(lathe([[3.27, y], [3.31, y + .05], [3.31, y + .16], [3.27, y + .2]], seg, { hard: 60 }), 'iron', { tint: [.8, .62, .52] });
  const roof = lathe([[3.6, 21], [1.9, 22.5], [.16, 23.9], [.1, 24.1]], seg, { hard: 60, tile: 2 }), hole = { ...roof, i: [] }; for (let t = 0; t < roof.i.length; t += 3) { const q = [0, 1, 2].reduce((v, j) => [v[0] + roof.p[roof.i[t + j] * 3] / 3, v[1] + roof.p[roof.i[t + j] * 3 + 1] / 3, v[2] + roof.p[roof.i[t + j] * 3 + 2] / 3], [0, 0, 0]); const a = Math.atan2(q[0], q[2]); if (!(l < 2 && a > .5 && a < 1.35 && q[1] < 22.6)) hole.i.push(roof.i[t], roof.i[t + 1], roof.i[t + 2]); }
  s.add(hole, 'slate', { tint: weather({ base: [.9, .92, .95], foot: 0, seed: 4, moss: .5 }) }); s.add({ ...hole, n: hole.n.map(v => -v), i: hole.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) }, 'planks', { tint: [.5, .5, .5] });
  if (l < 2) { s.add(lathe([[0, 21], [3.1, 21]], seg), 'earth', { rot: [0, 0, 0], tint: [.18, .2, .2] });
    // the pipe, a ladder with rungs, a rope with nothing on it
    add([0, 0, 0], [0, 15.4, 0], .22); const lx = 2.2; for (const f of [-.24, .24]) add([lx + .9, 0, f], [3.42, 21, f], .035); for (let y = .5; y < 21; y += by(l, .55, 1.6)) { const x = lerp(lx + .9, 3.42, y / 21); add([x, y, -.24], [x, y, .24], .025); }
    s.add(lathe([[4, 15.1], [4, 15.2], [3.1, 15.2]], seg, { hard: 30 }), 'planks', { tint: [.9, .85, .8] }); s.add(lathe([[3.1, 15.09], [4, 15.09]], seg), 'planks', { tint: [.4, .4, .4] });
    for (let i = 0; i < by(l, 12, 6); i++) { const a = i / by(l, 12, 6) * TAU; if (i % 5 === 3) continue; add([Math.sin(a) * 3.95, 15.2, Math.cos(a) * 3.95], [Math.sin(a) * 3.95, 16.2, Math.cos(a) * 3.95], .03); }
    if (!l) s.add(rod(Array.from({ length: 19 }, (_, i) => { const a = (i + 3.6) / 21 * TAU; return [Math.sin(a) * 3.95, 16.2 - Math.abs(noise(i * .8, 0, 0, 2)) * .2, Math.cos(a) * 3.95]; }), .03, 3), 'iron', { tint: RUST }); }
  return s.shade({ reach: 2.4, dark: .3, rays: by(l, 40, 32, 20) });
});

/* ================================================================ the dry filling station */
const FADED = [1.55, 1.42, 1.2], ENAMEL = (x, y, z, nx, ny) => { const k = fbm(x * .9, y * .7, z * .9, 71), drip = smooth(.05, .5, noise(x * 3, y * .25, z * 3, 9)); let c = mix3([1.75, 1.85, 1.7], [.75, .5, .4], smooth(.02, .3, k)); c = mix3(c, [.7, .46, .36], drip * .5); return ny > .5 ? mul3(c, [.7, .8, .62]) : c; };
// A wing on two legs, its far corner fallen: x is its length, cars passed along z.
parts.fuel_canopy = levels(l => {
  const s = new Shape(), nu = by(l, 13, 7, 3), nv = by(l, 9, 5, 2), sag = (x, z) => { const k = smooth(2.2, 6.6, x) * smooth(-1.2, 4.6, z); return -k * 2.1; };
  const top = (x, z) => 4.75 + Math.abs(z) ** 1.6 * .075 + sag(x, z) + (l ? 0 : noise(x * .8, 0, z * .8, 6) * .05), X = u => (u - .5) * 13, Z = v => (v - .5) * 9;
  const up = sheet((u, v) => [X(u), top(X(u), Z(v)) + .2, -Z(v)], nu, nv, { width: 13, height: 9, double: false }), down = sheet((u, v) => [X(u), top(X(u), Z(v)) - .04, Z(v)], nu, nv, { width: 13, height: 9, double: false });
  s.add(up, 'wall', { tint: weather({ base: [1.3, 1.35, 1.3], foot: 0, moss: .9, seed: 14 }) }); s.add(down, 'wall', { tint: (x, y, z) => mix3([1.9, 1.85, 1.7], [.7, .62, .5], smooth(-.1, .35, fbm(x * .6, 0, z * .6, 15))) });
  // the lip all round, with a faded stripe
  const rim = []; for (let i = 0; i < nu; i++) rim.push([X(i / nu), 4.5]); for (let i = 0; i < nv; i++) rim.push([6.5, 4.5 - i / nv * 9]); for (let i = 0; i < nu; i++) rim.push([6.5 - i / nu * 13, -4.5]); for (let i = 0; i < nv; i++) rim.push([-6.5, -4.5 + i / nv * 9]); rim.push(rim[0]);
  const lip = blank(); for (let i = 0; i + 1 < rim.length; i++) { const a = rim[i], b = rim[i + 1], ya = top(...a), yb = top(...b); for (const [lo, hi] of l ? [[-.3, .3]] : [[-.3, 0], [0, .3]]) face(lip, [[a[0], ya + lo, a[1]], [b[0], yb + lo, b[1]], [b[0], yb + hi, b[1]], [a[0], ya + hi, a[1]]]); }
  s.add(lip, 'iron', { tint: (x, y, z) => { const h = y - top(x, z); return mul3(ENAMEL(x, y, z, 0, 0), h > .05 ? [1, .96, .86] : [.55, .85, .8]); } });
  if (l < 2) s.add(flip(lip), 'iron', { tint: [.4, .36, .32] });
  for (const x of [-4.4, 4.4]) { const h = top(x, 0); s.add(lathe([[.42, 0], [.42, .22], [.24, .3], [.2, h * .72], [.34, h - .34], [.72, h - .02]], by(l, 10, 7, 4), { hard: 40 }), 'wall', { at: [x, 0, 0], rot: [0, 0, x > 0 ? .02 : 0], tint: (px, y, pz) => mix3([1.7, 1.7, 1.6], [.45, .42, .36], smooth(1.2, .1, y + noise(px * 3, y, pz * 3, 3) * .6)) }); }
  if (l < 2) { // what fell out of the broken corner: laths and a hanging sheet
    const r = rng(8); for (let i = 0; i < by(l, 9, 4); i++) { const x = r.range(4.4, 6.3), z = r.range(1, 4.2), y = top(x, z); s.add(strut([x, y, z], [x + r.range(-.5, .5), y - r.range(.4, 1.5), z + r.range(-.4, .5)], .03), 'planks', { tint: [1.2, 1.1, 1] }); }
    s.add(sheet((u, v) => [5.9 + u * .5 + Math.sin(v * 3) * .1, top(6, 3) - .1 - v * 1.5, 2.2 + u * 1.3 + v * .2], 3, 4, { width: 1.3, height: 1.5 }), 'cloth', { tint: [.8, .75, .62], sway: (x, y) => clamp((3.4 - y) / 2) }); }
  return s.shade({ reach: 3, dark: .3, rays: by(l, 40, 32, 24) });
});
// A pump of the good years: round shoulders, a glass globe on its head, a hose that hangs to the ground.
parts.fuel_pump = levels(l => {
  const s = new Shape(), paint = (x, y, z, nx, ny, nz) => { const k = fbm(x * 4, y * 3, z * 4, 31), rust = smooth(.0, .3, k) * .8 + smooth(.4, 0, y) * .5; return mix3(y > .86 ? [2, 1.9, 1.62] : [.62, 1.12, 1.04], [.85, .52, .4], clamp(rust)); };
  s.add(box(.78, .12, .58, l ? 0 : .02), 'stone', { tint: [.7, .74, .74] });
  if (l < 2) { const w = .31, out = [[-w, .12], [w, .12], [w, 1.12], ...Array.from({ length: by(l, 7, 3) }, (_, i) => { const a = i / by(l, 6, 2) * Math.PI; return [Math.cos(a) * w, 1.12 + Math.sin(a) * .26]; }), [-w, 1.12]].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .001), m = blank();
    for (const [z, f] of [[.21, 1], [-.21, -1]]) { const q = out.map(([x, y]) => [x, y, z]); face(m, f > 0 ? q : q.reverse()); } for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; face(m, [[a[0], a[1], .21], [a[0], a[1], -.21], [b[0], b[1], -.21], [b[0], b[1], .21]]); }
    s.add(split(m, by(l, .4, .6)), 'iron', { tint: paint });
    for (const f of [-1, 1]) { s.add(put(cylinder(.17, .03, by(l, 14, 8)), { rot: [f * Math.PI / 2, 0, 0], at: [0, 1.1, f * .205] }), 'bone', { tint: (x, y, z) => mix3([1.5, 1.45, 1.2], [.25, .22, .2], smooth(.0, .4, noise(x * 9, y * 9, z, 4))) }); if (!l) { s.add(strut([0, 1.1, f * .245], [.08, 1.2, f * .245], .012), 'iron', { tint: [.3, .25, .25] }); s.add(box(.42, .3, .02), 'iron', { at: [0, .5, f * .215], tint: [.5, .5, .46] }); } }
    s.add(rod(Array.from({ length: by(l, 11, 6) }, (_, i) => { const t = i / by(l, 10, 5); return [.33 + Math.sin(t * Math.PI) * .1, 1 - Math.sin(t * Math.PI * .92) * .94 + t * .05, .12 - t * .24]; }), .022, by(l, 5, 3)), 'iron', { tint: [.2, .2, .2] }); s.add(box(.06, .26, .1, .01), 'iron', { at: [.35, .86, -.12], rot: [.3, 0, 0], tint: [.7, .7, .68] });
    s.add(lathe([[0, 1.36], [.07, 1.37], [.07, 1.42], [.15, 1.46], [.175, 1.57], [.13, 1.68], [0, 1.72]], by(l, 12, 7), { hard: 60 }), 'bone', { tint: (x, y, z, nx) => mix3([1.75, 1.6, 1.3], [.6, .5, .4], smooth(0, .5, noise(x * 7, y * 7, z * 7, 5))), glow: .05 });
  } else { s.add(box(.62, 1.24, .42), 'iron', { at: [0, .12, 0], tint: (x, y) => y > .8 ? [1.5, 1.3, 1.1] : [.66, .88, .8] }); s.add(box(.26, .34, .26), 'bone', { at: [0, 1.36, 0], tint: [1.4, 1.3, 1.1] }); }
  return s.shade({ reach: .7, dark: .3 });
});
// The shop: a flat roof with a rounded corner, a broken window front, a counter inside. One may walk in (door toward +z).
parts.fuel_shop = levels(l => {
  const s = new Shape(), W = 4.5, D = 3, H = 3.2, t = .24, base = [1.55, 1.55, 1.42], cell = by(l, 1.5, 4, 9);
  const tint = weather({ base, foot: 1.1, damp: .75, moss: .5, rain: .7, patch: .35, seed: 51, size: .6 }), band = (x, y, z, nx, ny, nz) => y > .95 && y < 1.2 ? mul3(tint(x, y, z, nx, ny, nz), [.4, .62, .6]) : tint(x, y, z, nx, ny, nz);
  const flat = (a, b, spans) => masonry(spans(a, b), t, { cell }), side = (len, holes = []) => { const xs = [-len / 2, ...holes.flatMap(h => [h.x - h.w, h.x + h.w]), len / 2], cols = []; for (let k = 0; k + 1 < xs.length; k++) { const n = l ? 1 : Math.max(1, Math.round((xs[k + 1] - xs[k]) / 1.4)); for (let j = 0; j < n; j++) { const a = lerp(xs[k], xs[k + 1], j / n), b = lerp(xs[k], xs[k + 1], (j + 1) / n), h = holes.find(h => Math.abs((a + b) / 2 - h.x) < h.w); cols.push({ x0: a, x1: b, spans: h ? [...(h.lo > 0 ? [[0, 0, h.lo, h.lo]] : []), [h.hi, h.hi, H, H]] : [[0, 0, H, H]] }); } } return masonry(cols, t, { cell }); };
  // front: door (1.5 m) left of the middle, a wide window right of it; back whole, sides with one window each
  s.add(side(W * 2, [{ x: -2.3, w: .75, lo: 0, hi: 2.3 }, { x: 1.5, w: 2.1, lo: .75, hi: 2.4 }]), 'wall', { at: [0, 0, D - t / 2], tint: band });
  s.add(side(W * 2), 'wall', { at: [0, 0, -D + t / 2], rot: [0, Math.PI, 0], tint: band });
  for (const f of [-1, 1]) s.add(side(D * 2 - t * 2, f > 0 ? [{ x: .9, w: .8, lo: 1, hi: 2.3 }] : []), 'wall', { at: [f * (W - t / 2), 0, 0], rot: [0, f * Math.PI / 2, 0], tint: band });
  // the roof slab with its lip, a sagging hole at the back corner letting light in
  const slab = l ? box(W * 2 + .9, .34, D * 2 + .9) : split(box(W * 2 + .9, .34, D * 2 + .9, .05), 1.6); s.add(slab, 'wall', { at: [0, H, .1], rot: [0, 0, .012], tint: weather({ base: mul3(base, .92), foot: 0, moss: .95, seed: 52, size: .7 }) });
  s.add(box(W * 2 + 1, .16, D * 2 + 1), 'iron', { at: [0, H + .1, .1], rot: [0, 0, .012], tint: (x, y, z) => mul3(ENAMEL(x, y, z, 0, 0), [.5, .82, .78]) });
  if (l < 2) {
    for (let i = 0; i < 4; i++) { const x = -.6 + i * 1.4; s.add(strut([x, .75, D - .12], [x, 2.4, D - .12], .035), 'iron', { tint: RUST }); }
    // teeth of glass left in the frame, two boards across
    const glass = blank(); for (const [a, b, c] of by(l, [[[-.6, .75], [.2, .75], [-.5, 1.5]], [[.8, .75], [1.5, .75], [1.6, 1.15]], [[2.2, 2.4], [3, 2.4], [2.9, 1.6]], [[3.6, .75], [3.6, 1.7], [2.9, .75]], [[-.6, 2.4], [-.6, 1.9], [.3, 2.4]]], [[[3.6, .75], [3.6, 1.7], [2.9, .75]]])) for (const z of [0, 1]) { const q = [a, b, c].map(p => [p[0], p[1], D - .12]); const n = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]); face(glass, n > 0 === !z ? q : q.slice().reverse()); } s.add(glass, 'slate', { tint: [.5, .62, .6] });
    s.add(box(2.6, .2, .05), 'planks', { at: [.9, 1.55, D + .02], rot: [0, 0, .17], tint: [1.6, 1.5, 1.4] }); s.add(box(2.2, .2, .05), 'planks', { at: [2.5, 1.1, D + .03], rot: [0, 0, -.1], tint: [1.4, 1.35, 1.3] });
    // the counter, a fallen shelf, the door ajar
    s.add(box(2.6, .95, .6, l ? 0 : .03), 'planks', { at: [1.6, 0, -1.4], tint: [1.1, .95, .85] }); s.add(box(2.7, .06, .7), 'wall', { at: [1.6, .95, -1.4], tint: [1.2, 1.2, 1.1] });
    for (const y of [.5, 1.1, 1.7]) s.add(box(3, .05, .4), 'planks', { at: [1.8, y, -2.5], rot: [0, 0, y > 1.4 ? .12 : 0], tint: [1.1, 1, .9] }); if (!l) { const r = rng(6); for (let i = 0; i < 9; i++) s.add(cylinder(.07, .2, 6), 'iron', { at: [.5 + r() * 2.6, r.pick([.55, 1.15]), -2.5 + r.range(-.1, .1)], tint: [r.range(.6, 1.4), r.range(.6, 1.1), .7] }); }
    s.add(box(1.35, 2.2, .06, l ? 0 : .01), 'planks', { at: [-3.5, 0, D + .4], rot: [0, -.95, .03], tint: [.75, 1.05, 1] });
  }
  s.add(box(W * 2 - .4, .04, D * 2 - .4), 'wall', { tint: [.6, .56, .5] });
  return s.shade({ reach: 2.6, dark: .24, rays: by(l, 40, 32, 24) });
});
// The sign by the road: no words, a black disc in a ring.
parts.fuel_sign = levels(l => {
  const s = new Shape(), seg = by(l, 22, 13, 8), y = 8.4, tilt = -.09, o = { rot: [0, 0, tilt], at: [.35, 0, 0] };
  s.add(lathe([[.16, 0], [.13, .4], [.1, y - 1.2]], by(l, 7, 5, 3)), 'iron', { ...o, tint: RUST }); s.add(box(.7, .3, .7, l ? 0 : .05), 'stone', { tint: [.6, .62, .62] });
  s.add(put(lathe([[0, -.13], [1.36, -.13], [1.44, -.07], [1.44, .07], [1.36, .13], [0, .13]], seg, { hard: 30 }), { rot: [Math.PI / 2, 0, 0], at: [0, y, 0] }), 'iron', { ...o, tint: (x, yy, z) => ENAMEL(x, yy, z, 0, 0) });
  for (const f of [-1, 1]) { s.add(put(lathe([[.82, .02], [0, .02]].map(p => [p[0], p[1]]), seg), { rot: [f * Math.PI / 2, 0, 0], at: [.08, y - .05, f * .14] }), 'iron', { ...o, tint: [.17, .15, .15] }); if (l < 2) s.add(rod(Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * TAU; return [.08 + Math.sin(a) * .98, y - .05 + Math.cos(a) * .98, f * .15]; }), .035, 3), 'iron', { ...o, tint: [1.2, .55, .35] }); }
  return s.shade({ reach: 1, dark: .5, rays: 20 });
});

/* ================================================================ the lighthouse */
// A sea light with no sea. Plaster falls from its bricks; the lamp still burns.
parts.lighthouse = levels(l => {
  const s = new Shape(), seg = by(l, 26, 14, 8), R = y => lerp(4.3, 2.55, Math.pow(y / 29, .9)), ys = by(l, 15, 7, 3), prof = [[4.95, 0], [4.95, .7], [4.5, .95]], EDGE = [5.83, 10.53, 15.23, 19.93, 24.63], rows = new Set([.95, 28.95]);
  for (const y of EDGE) { rows.add(y - .04); rows.add(y + .04); } if (!l) for (let j = 1; j < 21; j++) { const y = .95 + j * 28 / 21; if (EDGE.every(e => Math.abs(e - y) > .5)) rows.add(y); }
  for (const y of [...rows].sort((a, b) => a - b)) prof.push([R(y), y]);
  const turned = lathe(l ? prof.filter((_, i) => i) : prof, seg, { hard: 30, tile: 3 }), plain = l ? turned : warp(turned, (x, y, z) => {   // (uneven cells, so what has fallen off has ragged edges)
    const a = Math.atan2(x, z), q = Math.hypot(x, z), b = a + noise(Math.sin(a) * 9, y * 1.7, Math.cos(a) * 9, 73) * .3 * (y > 1 && y < 28.9 ? 1 : 0), h = y > 1.2 && y < 28.9 && EDGE.every(e => Math.abs(e - y) > .1) ? noise(Math.sin(a) * 9, y * 1.7, Math.cos(a) * 9, 74) * 1.1 : 0; return [Math.sin(b) * q, y + h, Math.cos(b) * q]; }), tower = { ...plain, uv: plain.uv.slice() }, white = blank(), red = blank();
  for (let v = 0; v < tower.uv.length / 2; v++) { const y = tower.p[v * 3 + 1], a = Math.atan2(tower.p[v * 3], tower.p[v * 3 + 2]); tower.uv[v * 2] += noise(y * .17, Math.sin(a), Math.cos(a), 71) * 1.5; tower.uv[v * 2 + 1] = y * .8 + noise(y * .15, Math.sin(a) * 1.1, Math.cos(a) * 1.1, 72) * 1.5; }
  // where the plaster has gone the bricks show
  for (let t = 0; t < tower.i.length; t += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = tower.i[t + j] * 3; x += tower.p[v] / 3; y += tower.p[v + 1] / 3; z += tower.p[v + 2] / 3; } const a = Math.atan2(x, z), bare = fbm(Math.sin(a) * 1.5, y * .2, Math.cos(a) * 1.5, 88) + smooth(9, 0, y) * .16; (bare > .19 && l < 2 && y > .9 ? red : white).i.push(tower.i[t], tower.i[t + 1], tower.i[t + 2]); }
  const stripe = (x, y, z) => { const a = Math.atan2(x, z) / TAU, band = ((y / 9.4 - .12) % 1 + 1) % 1 < .5; return band; };
  const base = (x, y, z, nx, ny, nz) => { const w = weather({ base: stripe(x, y, z) ? [2.35, 2.35, 2.25] : [.62, .6, .62], foot: 4.5, damp: .8, rain: .85, moss: .5, seed: 90, size: 1.3 })(x, y, z, nx, ny, nz); return w; };
  for (const [m, layer, t] of [[white, 'wall', base], [red, 'brick', weather({ base: [1.25, 1.12, 1.05], foot: 4, seed: 91, size: 1.2 })]]) if (m.i.length) s.add({ ...tower, i: m.i }, layer, { tint: t });
  // the gallery and its rail, brackets under it, the lamp room, the cap
  const G = 28.9; s.add(lathe([[2.5, G - 1.2], [2.8, G - .7], [3.7, G - .1], [3.75, G + .18], [1.8, G + .2]], seg, { hard: 30 }), 'stone', { tint: weather({ base: mul3(STONE, 1.05), foot: 0, seed: 92 }) });
  const n = by(l, 13, 9, 6); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (q, r, y) => [Math.sin(q) * r, y, Math.cos(q) * r]; if (i % 6 !== 4) s.add(strut(p(a, 3.6, G + .15), p(a, 3.6, G + 1.3), by(l, .035, .05, .08)), 'iron', { tint: RUST }); if (i % 6 !== 3) for (const y of l ? [1.3] : [.75, 1.3]) s.add(strut(p(a, 3.6, G + y), p(b, 3.6, G + y), by(l, .03, .05, .08)), 'iron', { tint: RUST }); }
  s.add(lathe([[2.05, G + .15], [2.05, G + 1.3], [2.2, G + 1.35], [2.2, G + 1.5], [1.9, G + 1.5]], by(l, 16, 10, 6), { hard: 25 }), 'iron', { tint: (x, y, z) => mul3(ENAMEL(x, y, z, 0, 0), [.6, .72, .7]) });
  // the lens burns: a beehive of glass
  s.add(lathe([[.5, G + 1.5], [.95, G + 2.1], [1.12, G + 2.9], [.95, G + 3.7], [.5, G + 4.3]], by(l, 12, 8, 6), { hard: 20 }), 'bone', { tint: [2, 1.62, 1], glow: (x, y) => .55 + .45 * smooth(1.2, .1, Math.abs(y - G - 2.9)) });
  const m = by(l, 10, 8, 5); for (let i = 0; i < m; i++) { const a = i / m * TAU, b = (i + 1) / m * TAU, p = (q, y) => [Math.sin(q) * 2, y, Math.cos(q) * 2]; s.add(strut(p(a, G + 1.5), p(a, G + 4.6), by(l, .06, .08, .12)), 'iron', { tint: [.5, .5, .5] }); if (!l && i !== 2) s.add(strut(p(a, G + (i & 1 ? 1.5 : 4.6)), p(b, G + (i & 1 ? 4.6 : 1.5)), .025), 'iron', { tint: [.5, .5, .5] }); }
  s.add(lathe([[1.7, G + 4.6], [2.4, G + 4.6], [2.45, G + 4.8], [1.9, G + 5.9], [.8, G + 7], [.42, G + 7.2], [.5, G + 7.6], [.3, G + 7.95], [.05, G + 8.2], [.03, G + 9.1]], by(l, 16, 10, 6), { hard: 34 }), 'iron', { tint: weather({ base: [.75, .95, .85], foot: 0, seed: 93, moss: .3 }) });
  s.add(lathe([[0, G + 4.58], [2.35, G + 4.58]].reverse(), by(l, 16, 10, 6)), 'iron', { tint: [1.4, 1, .6], glow: .12 });
  // door, three small windows climbing with the stair, a cracked step
  const hole = (y, a, w, h) => { const r = R(y) - .02, o = { rot: [Math.atan2(R(y) - R(y + h), h) * -1, a, 0], at: [Math.sin(a) * r, y, Math.cos(a) * r] }; s.add(box(w, h, .16), 'planks', { ...o, tint: [.2, .19, .18] }); if (!l) { s.add(rod([[-w / 2 - .1, 0, .12], [-w / 2 - .1, h * .75, .12], ...archLine(w / 2 + .1, 1.2, 5).map(([u, q]) => [u, h * .75 + q, .12]), [w / 2 + .1, 0, .12]], .12, 4), 'stone', { ...o, tint: STONE }); } };
  if (l < 2) { hole(9.5, .7, .8, 1.5); hole(16, 2.5, .75, 1.4); hole(22, 4.5, .7, 1.3); hole(21.2, .35, .7, 1.3); }
  { const z = 4.25; if (l < 2) { for (const f of [-1, 1]) s.add(box(.5, 3, 1.1, l ? 0 : .06), 'stone', { at: [f * 1.05, 0, z], tint: STONE }); s.add(rod(archLine(1.05, 1.1, by(l, 8, 5)).map(([u, h]) => [u, 2.9 + h, z + .05]), .5, 5, true), 'stone', { tint: STONE }); s.add(box(1.7, 3.6, .3), 'planks', { at: [0, 0, z + .1], tint: [.42, .5, .5] }); s.add(box(2.6, .22, 1.4, l ? 0 : .05), 'stone', { at: [.1, 0, z + 1.1], rot: [0, .06, .02], tint: DAMP }); } }
  return s.shade({ reach: 3.2, dark: .32, rays: by(l, 40, 32, 24) });
});

/* ================================================================ the carnival */
const PAINTS = [[1.5, .42, .34], [1.7, 1.5, 1.05], [.55, .95, .95], [1.55, 1.05, .4]], peel = (c, seed = 1) => (x, y, z, nx, ny) => { const k = fbm(x * 1.3, y * 1.1, z * 1.3, seed); let v = mix3(c, [.85, .55, .42], smooth(-.02, .3, k)); return ny > .6 ? mul3(v, [.7, .78, .62]) : v; };
// The wheel stands across the view (it turns about z). Two rims, spokes, twelve cars, two of them gone, one side buckled.
parts.ferris_wheel = levels(l => {
  const s = new Shape(), k = by(l, 1, 1.4, 2.6), HY = 19.4, R = 15, seg = by(l, 24, 24, 12), add = (a, b, r, t = RUST, sd = 3) => s.add(strut(a, b, r * k, sd), 'iron', { tint: t });
  // (the rim has given way on one side: it bellies out and sags)
  const at = (a, r, z) => { const bad = smooth(.75, 0, Math.abs(((a - 1.95 + Math.PI) % TAU + TAU) % TAU - Math.PI)) * r / R; return [Math.sin(a) * (r - bad * 1.9), HY + Math.cos(a) * (r - bad * 1.1) - bad * .6, z + bad * 1.9]; };
  const red = peel([1.35, .5, .42], 3), pale = peel([1.5, 1.4, 1.15], 4);
  for (const z of l > 1 ? [0] : [-1.15, 1.15]) {
    for (let i = 0; i < seg; i++) { const a = i / seg * TAU, b = (i + 1) / seg * TAU; if (i !== seg * 7 / 24) add(at(a, R, z), at(b, R, z), .11, red); if (l < 2) add(at(a, R - 2.2, z), at(b, R - 2.2, z), .06, red); if (!l) add(at(a, i & 1 ? R : R - 2.2, z), at(b, i & 1 ? R - 2.2 : R, z), .04, red); }
    const n = l > 1 ? 6 : 12; for (let i = 0; i < n; i++) { const a = i / n * TAU; if (i === 4 && l < 2 && z > 0) { add(at(a, 1, z), at(a, 8, z), .05, pale); continue; } add([Math.sin(a) * .8, HY + Math.cos(a) * .8, z * 1.25], at(a, R, z), .055, pale); }
  }
  if (l < 2) for (let i = 0; i < seg; i += by(l, 1, 2)) { const a = i / seg * TAU; add(at(a, R, -1.15), at(a, R, 1.15), .05); if (!l) add(at(a, R - 2.2, -1.15), at(a, R - 2.2, 1.15), .04); }
  s.add(put(cylinder(1.05, 4.2, by(l, 14, 9, 6)), { rot: [Math.PI / 2, 0, 0], at: [0, HY, -2.1] }), 'iron', { tint: RUST });
  if (l < 2) for (const f of [-1, 1]) s.add(put(lathe([[1.7, 0], [1.6, .12], [.8, .2], [0, .24]], by(l, 14, 9)), { rot: [f * Math.PI / 2, 0, 0], at: [0, HY, f * 1.75] }), 'iron', { tint: pale });
  // legs: two frames, each two legs of a narrow lattice
  for (const z of [-2.7, 2.7]) for (const f of [-1, 1]) {
    const foot = [f * 7.2, 0, z * 1.12], top = [f * .5, HY + .3, z * .8]; const p = (t, d) => [lerp(foot[0], top[0], t) + d * .5 * (1 - t * .6), lerp(0, top[1], t), lerp(foot[2], top[2], t)];
    for (const d of l > 1 ? [0] : [-1, 1]) add(p(0, d), p(1, d), .13); if (l < 2) { const n = by(l, 10, 6); for (let j = 0; j < n; j++) add(p(j / n, j & 1 ? 1 : -1), p((j + 1) / n, j & 1 ? -1 : 1), .05); s.add(box(1.8, .7, 1.5, l ? 0 : .08), 'stone', { at: [foot[0], 0, foot[2]], tint: [.62, .66, .64] }); }
  }
  // the cars: little open boats under a scalloped hat
  const car = (c, seed, hat = true, boat = true) => { const g = new Shape(), t = peel(c, seed); if (l > 1) { g.add(box(1.6, 1.1, 1.7), 'iron', { at: [0, -2.2, 0], tint: mul3(c, .8) }); return g; }
    const n = by(l, 8, 6); if (boat) { g.add(lathe([[0, -2.36], [.45, -2.35], [.86, -2.05], [.95, -1.35]], n, { hard: 30 }), 'iron', { tint: t }); g.add(lathe([[.93, -1.35], [.82, -2], [0, -2.1]], n, { hard: 30 }), 'iron', { tint: [.5, .4, .35] }); } if (!hat) return g; g.add(lathe([[1.1, -.42], [.55, -.1], [0, 0]], n, { hard: 60 }), 'iron', { tint: t }); g.add(lathe([[0, -.1], [1.08, -.44]], n), 'iron', { tint: [.5, .42, .36] });
    for (let i = 0; i < by(l, 4, 2); i++) { const a = (i + .5) / by(l, 4, 2) * TAU; g.add(strut([Math.sin(a) * .88, -1.38, Math.cos(a) * .88], [Math.sin(a) * .88, -.4, Math.cos(a) * .88], .03), 'iron', { tint: [.7, .6, .5] }); } return g; };
  for (let i = 0; i < 12; i++) { if (i === 3 || i === 8) continue; const a = i / 12 * TAU, p = at(a, R, 0); s.join(car(PAINTS[i % 4], i), { at: [p[0], p[1] + .1, p[2]], rot: [0, 0, i === 4 ? .9 : Math.sin(i * 5) * .1] }); }
  if (l < 2) { s.join(car(PAINTS[0], 3, false), { at: [10.2, .52, .5], rot: [1.95, .5, 0] }); const lid = car(PAINTS[0], 3, true, false); s.join(lid, { at: [12.3, .02, 4.6], rot: [Math.PI - .12, 0, .1] }); }
  return s.shade({ reach: 1.6, dark: .4, rays: 24 });
});
// A wooden horse of the roundabout: old paint, bared teeth, a socket where its pole went.
const horse = (l, seed = 1) => {
  const f = S.blend(.07, S.ellipsoid([.2, .25, .5], [0, 1.18, 0]), S.ellipsoid([.2, .25, .24], [0, 1.2, -.36]), S.limb([0, 1.24, .34], [0, 1.68, .66], .18, .1), S.limb([0, 1.72, .64], [0, 1.52, .98], .1, .062), S.limb([.05, 1.8, .6], [.06, 1.92, .58], .025, .01), S.limb([-.05, 1.8, .6], [-.06, 1.92, .58], .025, .01),
    S.limb([.11, 1.06, .36], [.12, .84, .66], .08, .05), S.limb([.12, .84, .66], [.12, .52, .5], .05, .04), S.limb([-.11, 1.06, .36], [-.12, .78, .56], .08, .05), S.limb([-.12, .78, .56], [-.12, .5, .34], .05, .04),
    S.limb([.11, 1.06, -.42], [.13, .74, -.62], .1, .055), S.limb([.13, .74, -.62], [.13, .4, -.84], .05, .04), S.limb([-.11, 1.06, -.42], [-.13, .7, -.5], .1, .055), S.limb([-.13, .7, -.5], [-.13, .34, -.62], .05, .04),
    S.limb([0, 1.34, -.56], [0, 1.02, -.86], .07, .03));
  const mane = (x, y, z) => Math.min(f(x, y, z), S.limb([0, 1.42, .3], [0, 1.86, .52], .07, .05)(x, y, z));
  return carve(mane, [-.35, .2, -1], [.35, 2.02, 1.15], by(l, .04, .055, .11), by(l, 620, 260, 70), { error: .05, hard: 60 });
};
const horseTint = seed => (x, y, z, nx, ny) => { const k = fbm(x * 5, y * 5, z * 5, seed); let c = [1.75, 1.62, 1.35]; if (Math.abs(z) < .2 && y > 1.22) c = PAINTS[seed % 4]; if (z > .28 && z < .62 && y > 1.45 && Math.abs(x) < .05 && ny > -.3) c = [.7, .42, .25]; if (Math.hypot(y - 1.7, z - .74) < .045) c = [.1, .08, .08]; return mix3(c, [.42, .36, .3], smooth(.02, .3, k)); };
parts.carousel_horse = levels(l => { const s = new Shape(); s.add(horse(l), 'planks', { tint: horseTint(1) }); for (const [a, b] of [[1.4, 2.15], [0, .98]]) s.add(strut([0, a, 0], [0, b, 0], by(l, .03, .03, .045), by(l, 6, 4, 3)), 'iron', { tint: [1.5, 1.2, .6] }); return s.shade({ reach: .8, dark: .35, rays: 24 }); });
parts.carousel = levels(l => {
  const s = new Shape(), seg = by(l, 24, 14, 8), tilt = (x, y, z) => [x, y + (z * .035 - x * .02) * smooth(0, 2, y), z];
  const deck = blank(), skirt = [blank(), blank()]; for (let i = 0; i < seg; i++) { const a = i / seg * TAU, b = (i + 1) / seg * TAU, p = (q, r, y) => [Math.sin(q) * r, y, Math.cos(q) * r]; face(deck, [p(a, 5.3, .5), p(b, 5.3, .5), p(b, 1.3, .52), p(a, 1.3, .52)], p((a + b) / 2, 1, 0).map((v, k, q) => k === 1 ? 0 : k ? -q[0] : q[2])); face(skirt[i & 1], [p(a, 5.3, 0), p(b, 5.3, 0), p(b, 5.3, .5), p(a, 5.3, .5)]); }
  s.add(deck, 'planks', { tint: (x, y, z) => mul3([1.15, 1.1, 1], 1 + fbm(x, 0, z, 6)) }); skirt.forEach((m, i) => s.add(m, 'iron', { tint: peel(PAINTS[i], 5) }));
  // the drum in the middle, its panels blind mirrors
  s.add(lathe([[1.35, .5], [1.35, 3.9], [1.7, 4.2]], by(l, 10, 8, 5), { hard: 20 }), 'planks', { tint: (x, y, z) => mix3(PAINTS[(Math.round(Math.atan2(x, z) / TAU * 10) + 20) % 2 ? 3 : 1], [.4, .36, .32], smooth(-.05, .3, fbm(x * 2, y * 1.4, z * 2, 17))) });
  if (l < 2) for (let i = 0; i < 10; i += 2) { const a = (i + .5) / 10 * TAU; s.add(box(.55, 1.7, .05), 'slate', { at: [Math.sin(a) * 1.31, 1.5, Math.cos(a) * 1.31], rot: [0, a, 0], tint: [.75, .9, .9] }); }
  // the canopy: stripes, a torn sector, scallops round its edge
  const N = by(l, 24, 16, 8), torn = i => l < 2 && (i === Math.round(N * .2) || i === Math.round(N * .2) + 1), top = blank(), low = blank(), hem = blank(), Pt = (a, r, y) => tilt(Math.sin(a) * r, y, Math.cos(a) * r);
  for (let i = 0; i < N; i++) { if (torn(i)) continue; const a = i / N * TAU, b = (i + 1) / N * TAU, A = [[5.5, 4.35], [3.2, 5.15 - .18], [.35, 6.7]]; for (let j = 0; j < 2; j++) { const q = [Pt(a, ...A[j]), Pt(b, ...A[j]), Pt(b, ...A[j + 1]), Pt(a, ...A[j + 1])]; face(top, q); face(low, q.slice().reverse()); }
    if (l < 2) { const m = (a + b) / 2, h = by(l, .55, .45), q = [Pt(a, 5.52, 4.38), Pt(a, 5.52, 4.38 - h * .55), Pt(m, 5.52, 4.38 - h), Pt(b, 5.52, 4.38 - h * .55), Pt(b, 5.52, 4.38)]; if (i % 7 !== 3) { face(hem, q); face(hem, q.slice().reverse()); } } }
  const stripe = (x, y, z) => { const i = Math.floor(((Math.atan2(x, z) / TAU % 1) + 1) % 1 * N + .001); return i; };
  { let v = 0; const col = (m, dim) => { const o = { ...m, c: [] }; for (let q = 0; q < m.p.length / 3; q += 4) { let cx = 0, cz = 0; for (let j = 0; j < 4; j++) { cx += m.p[(q + j) * 3]; cz += m.p[(q + j) * 3 + 2]; } const c = PAINTS[stripe(cx, 0, cz) & 1]; for (let j = 0; j < 4; j++) { const x = m.p[(q + j) * 3], y = m.p[(q + j) * 3 + 1], z = m.p[(q + j) * 3 + 2], k = mix3(c, [.42, .44, .34], smooth(-.1, .3, fbm(x * .8, y * .8, z * .8, 23))); o.c.push(k[0] * dim, k[1] * dim, k[2] * dim, 0); } } return o; }; s.add(col(top, .95), 'cloth'); s.add(col(low, .4), 'cloth'); }
  if (hem.i.length) s.add(hem, 'iron', { tint: peel([1.75, 1.3, .6], 6) });
  s.add(lathe([[.1, 6.55], [.34, 6.7], [.2, 6.95], [.02, 7.1]], by(l, 8, 6, 4)), 'iron', { tint: [1.5, 1.1, .45] });
  // poles and horses; the ones that are missing have walked away (landmarks.js)
  const n = by(l, 12, 12, 6), body = horse(l ? 2 : 1); for (let i = 0; i < n; i++) { const a = i / n * TAU + .13, r = i & 1 ? 4.5 : 3, x = Math.sin(a) * r, z = Math.cos(a) * r, gone = [1, 4, 5, 8].includes(i), top = tilt(x, 4.7, z); s.add(strut([x, .5, z], top, by(l, .035, .04, .07), by(l, 5, 3)), 'iron', { tint: [1.5, 1.2, .6] }); if (!gone && l < 2) { const fall = i === 9; s.add(body, 'planks', { at: [x, fall ? .62 : .32 + (i % 3) * .28, z], rot: [fall ? .5 : 0, a + Math.PI / 2, fall ? 1.3 : 0], scale: r > 4 ? 1 : .92, tint: (px, y, pz) => mix3([1.7, 1.55, 1.3], mix3(PAINTS[i % 4], [.4, .34, .3], .5), smooth(-.1, .28, fbm(px * 3, y * 3, pz * 3, i))) }); } }
  return s.shade({ reach: 2, dark: .26, rays: by(l, 40, 28, 20) });
});
// The big top: canvas on two king poles, half of it come down. Open on the sides: one walks under it.
parts.tent = levels(l => {
  const s = new Shape(), nu = by(l, 32, 16, 8), nv = by(l, 16, 8, 4), K = [[-3.4, 9], [3.2, 7.2]], r = rng(12);
  const h = (x, z) => { let y = 0; for (const [kx, ky] of K) { const d = Math.hypot((x - kx) / 1.18, z); y = Math.max(y, 2.7 + (ky - 2.7) * Math.pow(clamp(1 - d / 6.4), 1.5)); } const down = smooth(1.5, 8, x + z * .55); return lerp(y, .5 + Math.abs(noise(x * .55, z * .55, 2, 5)) * 1.2, down) + noise(x * .5, z * .5, 7, 6) * .3; };
  const P = (u, v) => { const x = (u - .5) * 16, z = (v - .5) * 12; const q = Math.pow(Math.pow(Math.abs(x / 8), 4) + Math.pow(Math.abs(z / 6), 4), .25), k = q > .001 ? Math.max(Math.abs(x / 8), Math.abs(z / 6)) / q : 1, X = x * k, Z = z * k; return [X, h(X, Z), Z]; };
  const m = sheet(P, nu, nv, { width: 16, height: 12, double: false }), keep = [], c = [];
  for (let t = 0; t < m.i.length; t += 6) { let x = 0, z = 0; for (let j = 0; j < 6; j++) { x += m.p[m.i[t + j] * 3] / 6; z += m.p[m.i[t + j] * 3 + 2] / 6; } const hole = noise(x * .5, z * .5, 3, 14); if (hole < .5 || l > 1) for (let j = 0; j < 6; j++) keep.push(m.i[t + j]); }
  const tint = (dim, st) => (x, y, z) => { return mul3(mix3(st ? [.92, .27, .22] : [1.16, 1.08, .84], [.32, .34, .27], smooth(-.15, .35, fbm(x * .35, y * .3, z * .35, 33) + smooth(1.6, 0, y) * .3)), dim); }, sway = (x, y, z) => clamp((Math.hypot(x / 8, z / 6) - .55) * .7);
  for (const st of [0, 1]) { const own = []; for (let t = 0; t < keep.length; t += 3) { const u = (m.uv[keep[t] * 2] + m.uv[keep[t + 1] * 2] + m.uv[keep[t + 2] * 2]) / 48; if ((Math.floor(u * 8) & 1) === st) own.push(keep[t], keep[t + 1], keep[t + 2]); }
    s.add(flip({ ...m, i: own }), 'cloth', { tint: tint(1, st), sway }); s.add({ ...m, i: own }, 'cloth', { tint: tint(.45, st), sway }); }
  for (const [x, y] of K) s.add(strut([x, 0, 0], [x + (x > 0 ? .5 : 0), y + .75, 0], by(l, .13, .14, .2), by(l, 7, 4)), 'planks', { tint: [1.3, 1.2, 1.1] });
  if (l < 2) for (let i = 0; i < by(l, 14, 8); i++) { const a = i / by(l, 14, 8) * TAU, x = Math.sin(a) * 7.3, z = Math.cos(a) * 5.5, y = h(x, z); if (y < 1.6) continue; s.add(strut([x, 0, z], [x, y, z], .06), 'planks', { tint: [1.1, 1, .9] }); s.add(strut([x, y - .05, z], [x * 1.09 + Math.sin(a) * .2, .1, z * 1.08], .018), 'straw', { tint: [1.3, 1.2, 1] }); }
  // a pennant on each pole, a string of dead bulbs
  if (l < 2) for (const [x, y] of K) { const X = x + (x > 0 ? .5 : 0); s.add(sheet((u, v) => [X + u * 1.1, y + .7 - v * .4 * (1 - u) - u * .28, Math.sin(u * 5) * .1], by(l, 4, 2), 1, { width: 1.1, height: .4 }), 'cloth', { tint: [1.3, .4, .3], sway: (px) => clamp((px - X) / 1.2) }); }
  if (!l) { const a = [-3.4, 8.8, 0], b = [-7.6, 2.4, 5.4]; for (let i = 0; i < 8; i++) { const t = i / 8, u = (i + 1) / 8, q = t => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * 3.14) * .5 + .4, lerp(a[2], b[2], t)]; s.add(strut(q(t), q(u), .012), 'iron', { tint: [.3, .3, .3] }); const p = q(u); s.add(lathe([[0, -.16], [.05, -.1], [.02, 0]], 4), 'bone', { at: p, tint: [1.6, 1.4, 1] }); } }
  return s.shade({ reach: 3, dark: .3, rays: by(l, 36, 28, 20) });
});

/* ================================================================ the chantry of the bone-builders */
const BONE = [1.9, 1.86, 1.7], ivory = (seed = 5, dirt = .8) => (x, y, z, nx, ny) => { const k = fbm(x * 1.4, y * 1.1, z * 1.4, seed), c = mix3(BONE, [1.05, .96, .74], smooth(-.25, .3, k)); return mix3(c, [.5, .46, .36], clamp(smooth(1.6, 0, y) * .7 + smooth(.12, .5, k) * dirt * .6)); };
// A small skull facing +z, .3 m tall, foot at its jaw: brow, cheeks, a jaw, and holes where the light does not go.
const skull = l => {
  const s = new Shape(); if (l) return s.add(box(.24, .3, .27), 'bone', { tint: (x, y, z, nx, ny, nz) => mul3(BONE, nz > .5 ? .5 : .85) });
  const pale = (x, y, z) => mul3(BONE, .82 + noise(x * 9, y * 9, z * 9, 3) * .22);
  s.add(put(lathe([[.09, -.08], [.128, .02], [.085, .11], [0, .135]], 6, { hard: 80, squash: 1.2 }), { rot: [.1, .45, 0], at: [0, .195, -.02] }), 'bone', { tint: pale });
  const m = blank(), q = (...p) => face(m, p), w = .083, j = .052; q([-w, .13, .13], [w, .13, .13], [w, .235, .125], [-w, .235, .125]); q([-j, 0, .13], [j, 0, .13], [w, .13, .13], [-w, .13, .13]); q([j, 0, .13], [j, .02, .02], [w + .02, .14, .03], [w, .13, .13]); q([-j, .02, .02], [-j, 0, .13], [-w, .13, .13], [-w - .02, .14, .03]); q([w, .13, .13], [w + .02, .14, .03], [w + .02, .235, .05], [w, .235, .125]); q([-w - .02, .14, .03], [-w, .13, .13], [-w, .235, .125], [-w - .02, .235, .05]);
  s.add(m, 'bone', { tint: (x, y, z) => mul3(BONE, lerp(.42, .86, smooth(0, .2, y))) });
  const d = blank(); for (const f of [-1, 1]) { const e = [[.012, .15], [.066, .145], [.074, .19], [.045, .214], [.014, .2]].map(([x, y]) => [f * x, y, .1335]); face(d, f > 0 ? e : e.reverse()); } face(d, [[-.017, .092, .1335], [.017, .092, .1335], [0, .135, .1335]]); face(d, [[-.045, .03, .1325], [.045, .03, .1325], [.05, .048, .1325], [-.05, .048, .1325]]);
  return s.add(d, 'bone', { tint: [.13, .1, .08] });
};
// Eight walls of stacked thighbones and rows of skulls; over them eight ribs of something larger close like fingers round
// a light. One side is a doorway (toward +z, 1.7 m wide): inside, a heap of skulls serves as the altar.
parts.chantry = levels(l => {
  const s = new Shape(), R = 5.1, A = 8, sideW = 2 * R * Math.tan(Math.PI / A), r = rng(77), body = ivory(5), H = 5.4;
  const place = (m, k, o = {}, layer = 'bone', tint = body, y = 0, u = 0, d = 0) => { const a = k / A * TAU; s.add(m, layer, { at: [Math.sin(a) * (R + d) + Math.cos(a) * u, y, Math.cos(a) * (R + d) - Math.sin(a) * u], rot: [0, a, 0], tint, ...o }); };
  const sm = l < 2 ? skull(l) : null;
  for (let k = 0; k < A; k++) {
    const door = k === 0, w = sideW / 2 + .22;
    // the wall behind the bones
    const cols = door ? [{ x0: -w, x1: -.85, spans: [[0, 0, H, H]] }, { x0: -.85, x1: 0, spans: [[2.5, 3.5, H, H]] }, { x0: 0, x1: .85, spans: [[3.5, 2.5, H, H]] }, { x0: .85, x1: w, spans: [[0, 0, H, H]] }] : [{ x0: -w, x1: w, spans: [[0, 0, H, H]] }];
    place(masonry(cols, .6, { cell: by(l, 1.4, 3, 9) }), k, {}, 'bone', (x, y, z, nx, ny) => mul3(body(x, y, z, nx, ny), Math.hypot(x, z) < R ? .8 : .42));
    if (l > 1) { place(box(.7, H + .2, .7), k + .5, {}, 'bone', mul3(BONE, .6)); continue; }
    // courses of bones laid like bricks, ends outward and shafts along
    for (let j = 0; j < by(l, 8, 4); j++) { const y = .22 + j * by(l, .3, .6), gapD = door && y < 3; for (const sd of door ? [-1, 1] : [0]) { const len = door ? (w - .95) : w * 2 - .1, cx = door ? sd * (.95 + len / 2) : 0; if (door && !gapD) continue; place(put(tube(l ? [[-len / 2, 0, 0, .2], [len / 2, 0, 0, .2]] : [[-len / 2, 0, 0, .12], [-len / 2 + .16, 0, 0, .085], [len / 2 - .16, 0, 0, .08], [len / 2, 0, 0, .12]], by(l, 4, 3), { cap: false }), { rot: [0, 0, (r() - .5) * .05] }), k, {}, 'bone', body, y, cx, .36 + (j & 1) * .05); } }
    // rows of skulls at two heights, some fallen out
    for (const [y, n0] of [[2.72, 6], [4.62, 7]]) { const n = by(l, n0, 4); for (let i = 0; i < n; i++) { if (door && y < 3 || r() < .14) continue; const u = (i + .5) / n * (sideW - .3) - (sideW - .3) / 2, a = k / A * TAU; s.join(sm, { at: [Math.sin(a) * (R + .33) + Math.cos(a) * u, y + r() * .04, Math.cos(a) * (R + .33) - Math.sin(a) * u], rot: [r() * .2, a + (r() - .5) * .7, (r() - .5) * .35], scale: by(l, 1.72, 1.9) }); } }
    for (const y of by(l, [2.55, 3.2, 4.45, 5.25], [2.55, 5.25])) if (!door || y > 4) place(box(sideW + .5, .14, .3, 0), k, {}, 'stone', [.62, .66, .66], y, 0, .3);
    if (!door) { const n = by(l, 9, 4); for (let i = 0; i < n; i++) { const u = (i + .5) / n * (sideW - .2) - (sideW - .2) / 2; place(tube(l ? [[0, 3.34, 0, .12], [0, 4.42, 0, .12]] : [[0, 3.34, 0, .1], [0, 3.5, .02, .06], [0, 4.25, .02, .055], [0, 4.42, 0, .1]], by(l, 4, 3), { cap: false }), k, {}, 'bone', body, 0, u, .34); } }
    // corner posts: stacked vertebrae
    place(lathe(Array.from({ length: by(l, 15, 5) }, (_, i) => [i & 1 ? .24 : .36, i / by(l, 14, 4) * (H + .3)]), by(l, 6, 4), { hard: 80 }), k + .5, {}, 'bone', body, 0, 0, .74);
  }
  // the door's own arch: two tusks
  if (l < 2) for (const f of [-1, 1]) s.add(tube(Array.from({ length: by(l, 8, 5) }, (_, i) => { const t = i / by(l, 7, 4); return [f * (1.12 - Math.pow(t, 2.4) * 1.02), t * 4.05, R + .5 + Math.sin(t * 3) * .2, lerp(.2, .05, t)]; }), by(l, 7, 4)), 'bone', { tint: body });
  // the crown of ribs: a closed bud, one finger broken off
  for (let k = 0; k < A; k++) { const a = (k + .5) / A * TAU, broken = k === 5, n = by(l, 13, 7, 5), last = broken ? .5 : 1, P = t => { const q = lerp(5.3, .22, Math.pow(t, 1.9)) + Math.sin(t * Math.PI) * 1.25, y = 4.6 + 14.4 * (1 - Math.pow(1 - t, 1.35)); const tw = a + t * t * .7; return [Math.sin(tw) * q, y, Math.cos(tw) * q, lerp(.42, .1, t) * (1 + Math.sin(t * 9 + k) * .06)]; };
    s.add(tube([...(l > 1 ? [] : [[Math.sin(a) * 4.92, 0, Math.cos(a) * 4.92, .34], [Math.sin(a) * 4.9, 3.4, Math.cos(a) * 4.9, .3]]), ...Array.from({ length: n + 1 }, (_, i) => P(i / n * last))], by(l, 7, 4, 3)), 'bone', { tint: (x, y, z) => mul3(ivory(9 + k, .9)(x, y, z, 0, 0), lerp(1.05, .8, smooth(9, 18, y))) });
    // rings of small ribs tie them, like a basket
    if (l < 2 && k !== 5) for (const t of by(l, [.3, .5, .68, .83], [.5])) { const b = ((k + 1) % A + .5) / A * TAU, q = lerp(5.3, .22, Math.pow(t, 1.9)) + Math.sin(t * Math.PI) * 1.25, y = 4.6 + 14.4 * (1 - Math.pow(1 - t, 1.35)), a0 = a + t * t * .7, a1 = a0 + TAU / A; if (k === 4) continue; s.add(tube(Array.from({ length: by(l, 6, 4) }, (_, i) => { const u = i / by(l, 5, 3), w = lerp(a0, a1, u), dip = Math.sin(u * Math.PI) * .3; return [Math.sin(w) * q * (1 + dip * .06), y - dip, Math.cos(w) * q * (1 + dip * .06), .09]; }), by(l, 4, 3), { cap: false }), 'bone', { tint: body }); } }
  // the light they hold
  s.add(lathe([[0, 9.2], [.5, 9.5], [.72, 10.2], [.5, 10.9], [0, 11.3]], by(l, 10, 7, 5), { hard: 60 }), 'bone', { tint: [1.8, .62, .22], glow: .9 });
  if (l < 2) { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4, y = 10.8; s.add(strut([Math.sin(a) * .5, y, Math.cos(a) * .5], [Math.sin(a) * 3.6, 13.4, Math.cos(a) * 3.6], .03), 'iron', { tint: [.4, .36, .34] }); }
    // inside: a heap of skulls with a niche, and light on its top
    const n = by(l, 23, 0); for (let i = 0; i < n; i++) { const t = i / n, a = i * 2.4, q = 1.45 * Math.sqrt(1 - t) + .05, y = t * 1.35; s.join(sm, { at: [Math.sin(a) * q, y, -2.7 + Math.cos(a) * q * .7], rot: [-.1, Math.sin(a) * 1.05 + (r() - .5) * .6, (r() - .5) * .5], scale: 1.65 }); } s.add(lathe([[1.4, 0], [1.05, .7], [.3, 1.3], [0, 1.4]], 8), 'bone', { at: [0, 0, -2.7], scale: [1, 1, .7], tint: [.5, .44, .36] });
    s.add(lathe([[5.2, .02], [0, .03]].map(p => p), by(l, 16, 8)), 'earth', { tint: [.8, .72, .62] }); }
  return s.shade({ reach: 2.6, dark: .24, rays: by(l, 36, 28, 20) });
});

/* ================================================================ the dial */
// One black blade leaning over the plain, pierced near its tip: the disc of sun it lets through walks over the graves.
parts.dial = levels(l => {
  const s = new Shape(), tint = weather({ base: [2.3, 2.45, 2.6], foot: 3, moss: .35, rain: .55, patch: .4, seed: 64, size: 1.8 });
  // the blade rises from -x to +x; its slope is what casts the hours
  const eye = [8.2, 19.2], edge = (x, k) => noise(x * .5, k, 0, 65) * .35 + noise(x * 1.6, k, 2, 66) * .12, n = by(l, 26, 12, 6), out = [];
  const low = x => x < -3 ? 0 : Math.pow((x + 3) / 15.5, 1.18) * 21.5, high = x => 26 * Math.pow(clamp((x + 15) / 28), .86);
  for (let i = 0; i <= n; i++) { const x = lerp(-3, 12.6, i / n); out.push([x, Math.max(0, low(x) + (i && i < n ? edge(x, 1) * (l > 1 ? 0 : 1) : 0))]); } out.push([13.6, 25.6]);
  for (let i = n; i >= 0; i--) { const x = lerp(-15, 13, i / n); out.push([x, Math.max(0, high(x) + (i && i < n ? edge(x, 5) * (l > 1 ? 0 : 1) : 0))]); }
  const outline = out.filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .02), hs = by(l, 18, 10, 6), hole = Array.from({ length: hs }, (_, i) => { const a = -i / hs * TAU; return [eye[0] + Math.cos(a) * 1.7, eye[1] + Math.sin(a) * 1.7]; });
  const T = 2.7, thick = (x, y) => lerp(1, .42, smooth(0, 26, y)), blade = extrude(outline, T, { holes: [hole], bevel: l ? 0 : .16 });
  const cut = l ? blade : split(blade, 3.2); s.add(warp(cut, (x, y, z) => { const k = thick(x, y), f = l > 1 ? 0 : fbm(x * .35, y * .35, z > 0 ? 3 : 9, 67, 3) * .32; return [x, y, (z + Math.sign(z) * f) * k]; }, by(l, 28, 32, 40)), 'rock', { tint });
  // a ring of pale stone round the eye
  if (l < 2) for (const f of [-1, 1]) s.add(rod(Array.from({ length: by(l, 21, 11) }, (_, i) => { const a = i / by(l, 20, 10) * TAU; return [eye[0] + Math.cos(a) * 1.86, eye[1] + Math.sin(a) * 1.86, f * T / 2 * thick(0, eye[1])]; }), .2, by(l, 5, 3)), 'stone', { tint: [1, 1.04, 1.05] });
  // the plinth, cracked by its weight
  for (const [w, h, d, y] of l > 1 ? [[17, 1.1, 5.4, 0]] : [[18.6, .5, 6, 0], [16.4, .5, 5, .5]]) s.add(l ? box(w, h, d) : warp(split(box(w, h, d, .08), 2.4), (x, yy, z) => [x, yy + (noise(x * .3, y, z * .3, 6) * .1 - smooth(4, 9, x) * .12) * Math.min(1, yy * 3), z + noise(x * .7, 0, 1, 5) * .12], 30), 'stone', { at: [-4.6, y, 0], tint: weather({ base: STONE, foot: 1, seed: 68 }) });
  return s.shade({ reach: 4, dark: .36, rays: by(l, 36, 28, 20) });
});

/* ================================================================ where the sun came down */
// The black disc itself, fallen on its edge and half in the ground, a piece bitten out of it, its rays bent and broken
// (all of different lengths, so no two of them ever make a cross). What burns in its cracks has not gone out.
parts.fallen_sun = levels(l => {
  const s = new Shape(), R = 5.5, H = 3.3, TILT = -.3, lean = (x, y, z) => { const c = Math.cos(TILT), n = Math.sin(TILT); return [x, H + y * c - z * n, z * c + y * n]; };
  const bite = S.union(S.ellipsoid([1.9, 1.5, 2], [3.6, 4.2, .2]), S.ellipsoid([1.1, 1.3, 2], [2.3, 5.4, -.2]), S.ellipsoid([.8, .7, 2], [-5.4, 1.7, 0]));
  const plate = (x, y, z) => { const q = Math.hypot(x, y), d = Math.max(q - R, Math.abs(z) - lerp(1.05, .55, clamp(q / R))); return d; };
  const f = S.rough(S.carve(.1, S.rough(plate, .16, 1.1, 5, 3), bite), .05, .3, 8, 2);
  if (l < 2) { const m = carve(f, [-6.2, -3.6, -1.6], [6.2, 6.2, 1.6], by(l, .2, .36), by(l, 1700, 460), { error: by(l, .03, .09), hard: 38 }); s.add(warp(m, lean, 38), 'rock', { tint: (x, y, z, nx, ny) => { const c = weather({ base: [.5, .53, .6], foot: .8, damp: .4, moss: 0, rain: .3, patch: .4, seed: 71 })(x, y, z, nx, ny, 0); return c; } }); }
  else s.add(warp(extrude(Array.from({ length: 16 }, (_, i) => { const a = -i / 16 * TAU + 1.75, q = i === 2 ? 3.5 : i === 1 ? 4.7 : i === 3 ? 5.1 : R; return [Math.cos(a) * q, Math.sin(a) * q]; }), 1.7), lean, 34), 'rock', { tint: [.48, .51, .58] });
  // cracks of fire run from its heart to its rim, on both faces (five and their branches: never four)
  if (l < 2) for (const side of [1, -1]) for (let i = 0; i < 5; i++) {
    const r = rng(40 + i * 7 + side), run = (a, q, w, n) => { const pts = []; for (let j = 0; j <= n; j++) { const x = Math.sin(a) * q, y = Math.cos(a) * q, p = lean(x, y, side * lerp(1.05, .55, q / R)); if (bite(x, y, 0) < .15 || p[1] < .1 || q > R * .97) break; pts.push([...p, w * (1.15 - j / n)]); q += R / 9 * r.range(.7, 1.2); a += r.range(-.5, .5) / (1 + j * .2); }
      if (pts.length > 1) s.add(tube(l ? pts.filter((_, k) => k % 2 === 0 || k === pts.length - 1) : pts, 3, { cap: false }), 'bone', { tint: [1.9, .46, .09], glow: (x, y, z) => .7 + noise(x * 2, y * 2, z * 2, 6) * .5 }); return pts.length; };
    const a = (i + .3 * side) / 5 * TAU + r.range(-.2, .2); run(a, .1, .15, 10); if (!l) for (let k = 0; k < 2; k++) run(a + r.range(-.35, .35), r.range(1.6, 3.4), .07, 5); }
  // the corona: spikes of black iron driven out of its rim, long and short
  for (let i = 0; i < 27; i++) {
    const r = rng(300 + i), a = (i + r.range(-.3, .3)) / 27 * TAU, long = [1.8, 6.4, 1.2, 2.9, 1.5, 4.6, 1, 2.2, 3.7, 1.3, 5.4][(i + 8) % 11] * r.range(.85, 1.15), S1 = Math.sin(a), C1 = Math.cos(a), root = lean(S1 * R * .95, C1 * R * .95, 0); if (root[1] < .3 || bite(S1 * R * .95, C1 * R * .95, 0) < .2 || l > 1 && long < 2) continue;
    const bend = r.range(-.4, .4), sag = r.range(-.9, .9), n = by(l, 5, 3, 1), snapped = i % 7 === 4 ? .55 : 1;
    s.add(tube(Array.from({ length: n + 1 }, (_, j) => { const t = j / n * snapped, q = R * .93 + long * t, b = a + bend * t * t * .35; return [...lean(Math.sin(b) * q, Math.cos(b) * q, sag * t * t), Math.max(.025, lerp(by(l, .2, .2, .26) + long * .02, .03, t))]; }), by(l, 5, 4, 3)), 'iron', { tint: (x, y, z) => mul3(RUST(x, y, z), [.62, .58, .6]) });
  }
  // the lip of earth it threw up
  if (l < 2) { const n = by(l, 26, 12), m = blank(), ring = (a, k) => { const q = [1, 1.28, 1.75][k], h = [.1, 1.15, -.1][k] * (k === 1 ? .55 + .6 * Math.abs(noise(Math.sin(a) * 2, Math.cos(a) * 2, 1, 73)) + .5 * noise(Math.sin(a) * 5, Math.cos(a) * 5, 0, 74) : 1); return [Math.sin(a) * 5.6 * q * (k ? 1 : .8), h, Math.cos(a) * 2.5 * q * (k ? 1 : .2) + .7]; };
    for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; for (const k of [0, 1]) face(m, [ring(a, k + 1), ring(b, k + 1), ring(b, k), ring(a, k)]); } s.add(normals(m, 42), 'earth', { tint: (x, y, z) => mix3([.62, .5, .42], [.24, .2, .19], smooth(-.2, .4, fbm(x * .6, y, z * .6, 75))) }); }
  return s.shade({ reach: 2.4, dark: .3, rays: by(l, 36, 28, 20) });
});

/* ================================================================ the convoy, the camp, the grave diggers' tackle */
// A lorry of the old war: bonnet, open cab, hoops with the rags of a hood. Front toward +z.
parts.lorry = levels(l => {
  const s = new Shape(), paint = (x, y, z, nx, ny, nz) => { const k = fbm(x * 1.1, y * 1.3, z * 1.1, 47); let c = mix3([.88, .98, .78], [.85, .52, .4], smooth(-.02, .24, k)); c = mix3(c, [.3, .27, .24], smooth(1, .3, y) * .6); return ny > .7 ? mul3(c, [.82, .9, .7]) : c; }, B = (w, h, d, at, o = {}, layer = 'iron') => s.add(l ? box(w, h, d) : split(box(w, h, d, .04), 1.1), layer, { at, tint: paint, ...o });
  const lean = .05;
  if (l < 2) for (const f of [-1, 1]) B(.12, .2, 6, [f * .5, .72, -.1], { tint: [.42, .36, .32] });
  // wheels, one gone, one flat
  const wheel = merge(put(lathe([[.2, -.12], [.34, -.13], [.47, -.13], [.5, -.06], [.5, .06], [.47, .13], [.34, .13], [.2, .12]], by(l, 14, 9, 6), { hard: 35 }), { rot: [0, 0, Math.PI / 2] }), put(lathe([[0, .05], [.36, .04]].reverse(), by(l, 14, 9, 6)), { rot: [0, 0, -Math.PI / 2] }), put(lathe([[0, .05], [.36, .04]].reverse(), by(l, 14, 9, 6)), { rot: [0, 0, Math.PI / 2] }));
  for (const [x, z, y, t] of [[-.98, 2.05, .5, 0], [.98, 2.05, .36, .28], [-.98, -1.75, .5, 0]]) s.add(wheel, 'iron', { at: [x, y, z], rot: [0, 0, t], tint: (px, py, pz) => mul3([.36, .34, .33], 1 + noise(px * 4, py * 4, pz * 4, 8) * .5) });
  B(1.05, .72, 1.45, [0, .82, 2.28]); if (l < 2) { B(.95, .62, .1, [0, .86, 3.04], { tint: [.4, .36, .32] }); for (const f of [-1, 1]) { s.add(put(cylinder(.15, .16, by(l, 9, 6)), { rot: [Math.PI / 2, 0, 0] }), 'iron', { at: [f * .66, 1.32, 2.92], tint: paint }); s.add(sheet((u, v) => { const a = u * 2.4 - .1; return [f * (.74 + v * .5), .5 + Math.sin(a) * .62, 2.05 + Math.cos(a) * .72]; }, by(l, 6, 4), 1, { width: 1.6, height: .5 }), 'iron', { tint: paint }); } B(1.9, .16, .14, [0, .55, 3.12], { tint: [.5, .42, .38] }); }
  // the cab: a scuttle, a frame without its glass, a bench, a torn roof
  B(1.75, .95, .14, [0, .82, 1.5]); if (l < 2) { for (const f of [-1, 1]) { B(.08, .95, .08, [f * .82, 1.7, 1.45]); B(.1, .62, 1, [f * .84, .82, .92]); } B(1.7, .08, .1, [0, 2.6, 1.42]); B(1.6, .42, .5, [0, .82, .45], { tint: [.55, .46, .4] }); s.add(rod(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * TAU; return [-.4 + Math.sin(a) * .2, 1.72 + Math.cos(a) * .14, 1.12 + Math.cos(a) * .14]; }), .02, 3), 'iron', { tint: [.3, .3, .3] }); }
  // the bed: boards, sides, five hoops, what is left of the canvas
  B(2.05, .12, 3.5, [0, .94, -1.45], {}, 'planks'); for (const f of [-1, 1]) if (l < 2) { for (const y of [1.08, 1.34]) B(.06, .22, y > 1.2 && f > 0 ? 2.2 : 3.4, [f * 1, y, y > 1.2 && f > 0 ? -.8 : -1.45], { tint: [1.15, 1.1, .95] }, 'planks'); } else B(.08, .5, 3.4, [f, 1.06, -1.45]);
  const hoop = t => Array.from({ length: by(l, 9, 6) }, (_, i) => { const a = i / by(l, 8, 5) * Math.PI; return [-Math.cos(a) * 1, 1.5 + Math.pow(Math.sin(a), .6) * 1.3, t]; });
  if (l < 2) for (let i = 0; i < 5; i++) { const q = hoop(.1 - i * .78); s.add(rod([[-1, 1.05, .1 - i * .78], ...(i === 3 ? q.slice(0, 6) : [...q, [1, 1.05, .1 - i * .78]])], .028, 3), 'iron', { tint: [.6, .5, .42] }); }
  const cloth = sheet((u, v) => { const a = u * Math.PI, z = .14 - v * 3.2, dip = Math.abs(Math.sin(v * Math.PI * 4.1)) * .1; return [-Math.cos(a) * (1.02 - dip * .6), 1.5 + Math.pow(Math.max(0, Math.sin(a)), .6) * (1.32 - dip) - smooth(.55, 1, v) * smooth(.35, .8, u) * .9, z]; }, by(l, 12, 7, 4), by(l, 9, 5, 2), { width: 4, height: 3.2 }), keep = []; for (let t = 0; t < cloth.i.length; t += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = cloth.i[t + j] * 3; x += cloth.p[v] / 3; y += cloth.p[v + 1] / 3; z += cloth.p[v + 2] / 3; } if (l > 1 || noise(x * 1.5 + 3, y * 1.4, z * 1.5, 12) < .16 + smooth(-1, .3, z) * .4) keep.push(cloth.i[t], cloth.i[t + 1], cloth.i[t + 2]); }
  s.add({ ...cloth, i: keep }, 'cloth', { tint: (x, y, z) => mul3([.82, .86, .7], .8 + fbm(x, y, z, 5) * .8), sway: (x, y) => clamp((2.2 - y) * .3) });
  const g = new Shape(); g.join(s, { rot: [-.015, 0, lean], at: [0, -.02, 0] }); return g.shade({ reach: 1.4, dark: .26, rays: by(l, 36, 28, 20) });
});
// Shear-legs over an open grave: two leaning frames, a beam, a wheel and rope, a cradle waiting at the end of it.
parts.hoist = levels(l => {
  const s = new Shape(), wood = (x, y, z) => mul3([1.25, 1.2, 1.1], .75 + fbm(x * 1.5, y * .7, z * 1.5, 41) * .8), pole = (a, b, r) => s.add(l ? strut(a, b, r * by(l, 1, 1.1, 1.4), 4) : warp(tube([[...a, r * 1.12], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r], [...b, r * .8]], 6), (x, y, z) => [x + noise(x, y * .8, z, 4) * .05, y, z + noise(x, y * .8, z, 5) * .05], 60), 'bark', { tint: mul3([1.5, 1.45, 1.4], 1) });
  const H = 4.9; for (const z of [-1.9, 1.9]) for (const f of [-1, 1]) pole([f * 1.75, 0, z * 1.12], [-f * .22, H + .55, z], .12); pole([0, H + .02, -2.6], [.05, H - .06, 2.7], .13);
  if (l < 2) { for (const z of [-1.9, 1.9]) s.add(rod(Array.from({ length: 6 }, (_, i) => { const a = i / 5 * TAU; return [Math.sin(a) * .22, H - .05 + Math.cos(a) * .26, z + (i & 1 ? .07 : -.07)]; }), .035, 3), 'straw', { tint: [1.1, 1, .85] });
    s.add(put(lathe([[.05, -.05], [.26, -.06], [.21, 0], [.26, .06], [.05, .05]], by(l, 12, 8), { hard: 30 }), { rot: [0, 0, Math.PI / 2] }), 'iron', { at: [0, H - .5, .1], tint: RUST }); s.add(strut([0, H - .1, .1], [0, H - .5, .1], .03), 'iron', { tint: RUST });
    const rope = pts => s.add(rod(pts, .022, 3), 'straw', { tint: [1.25, 1.12, .9] }); rope([[0, H - .5, .34], [0, 1.95, .34]]); rope([[0, H - .5, -.14], [-.5, 2.6, -1], [-1.45, 1, -2]]);
    // the cradle: two slings and a board, tipped
    const c = [[-.42, 1.02, -.6], [.42, 1.1, -.6], [-.42, 1.32, 1.3], [.42, 1.4, 1.3]]; for (const p of c) rope([[0, 1.95, .34], p]); s.add(box(.8, .07, 2.3), 'planks', { at: [0, 1.13, .35], rot: [-.155, 0, .08], tint: wood });
    s.add(put(cylinder(.13, .9, by(l, 7, 5)), { rot: [0, 0, Math.PI / 2], at: [.45, 0, 0] }), 'bark', { at: [-1.45, .95, -2.05], tint: wood }); s.add(rod([[-1.92, .95, -2.05], [-1.98, .95, -2.05], [-1.98, 1.25, -1.9], [-2.1, 1.25, -1.9]], .025, 3), 'iron', { tint: RUST }); }
  else { s.add(strut([0, H - .4, .34], [0, 1.3, .34], .04), 'straw', { tint: [1.2, 1.1, .9] }); s.add(box(.8, .1, 2.3), 'planks', { at: [0, 1.1, .35], tint: wood }); }
  return s.shade({ reach: 1.2, dark: .4, rays: 24 });
});
// A ridge tent of the ambulance: heavy canvas gone green, one flap tied back, straw on its floor. One may walk in from +z.
parts.army_tent = levels(l => {
  const s = new Shape(), W = 2.35, L = 3.2, nu = by(l, 20, 10, 4), nv = by(l, 10, 5, 2), eave = 1.15, top = 2.85;
  const prof = u => { const t = u * 4; return t < 1 ? [-W - .08, lerp(0, eave, t)] : t < 2 ? [lerp(-W, 0, t - 1), lerp(eave, top, t - 1)] : t < 3 ? [lerp(0, W, t - 2), lerp(top, eave, t - 2)] : [W + .08, lerp(eave, 0, t - 3)]; };
  const roof = sheet((u, v) => { const [x, y] = prof(u), z = (v - .5) * 2 * L, k = Math.sin(v * Math.PI), slope = Math.sin(((u * 4) % 1) * Math.PI) * (u > .25 && u < .75 ? 1 : .3); return [x * (1 - k * .02), Math.max(0, y - k * (y > 2.6 ? .22 : .1) - slope * .16 * (.6 + .4 * Math.sin(v * 19)) + (l ? 0 : noise(x * 2, z * 2, 0, 3) * .04)), z]; }, nu, nv, { width: 7.5, height: L * 2, double: false });
  const tint = dim => (x, y, z, nx, ny) => { const k = fbm(x * .7, y * .8, z * .7, 27); let c = mix3([.98, 1.02, .82], [.55, .58, .42], smooth(-.15, .35, k)); c = mix3(c, [.35, .32, .26], smooth(.75, .05, y + noise(x * 2, 0, z * 2, 5) * .3)); return mul3(c, dim); }, sway = (x, y, z) => clamp(.25 * Math.sin(clamp(y / 2.9) * Math.PI));
  const upward = roof.n.reduce((q, v, i) => i % 3 === 1 ? q + v : q, 0) > 0; s.add(upward ? roof : flip(roof), 'cloth', { tint: tint(1), sway }); s.add(upward ? flip(roof) : roof, 'cloth', { tint: tint(.42), sway });
  const flat = (pts, t = 1) => { const m = blank(); face(m, pts); face(m, pts.slice().reverse()); s.add(l ? m : split(m, .9), 'cloth', { tint: tint(t), sway: .06 }); };
  flat([[-W, 0, -L + .05], [-W, eave, -L + .05], [0, top - .02, -L + .05], [W, eave, -L + .05], [W, 0, -L + .05]], .8);
  flat([[-W, 0, L - .05], [-.95, 0, L + .15], [-.5, 2.1, L], [0, top - .05, L - .02], [-W, eave, L - .05]]); flat([[W, 0, L - .05], [W, eave, L - .05], [0, top - .05, L - .02], [1.05, 1.9, L + .1], [1.55, .9, L + .42], [1.7, 0, L + .3]]);
  for (const z of [-L + .15, L - .12]) s.add(strut([0, 0, z], [0, top + .35, z], by(l, .055, .06, .09), 5), 'planks', { tint: [1.4, 1.3, 1.15] });
  if (l < 2) { for (const z of [-L, -L * .36, L * .36, L]) for (const f of [-1, 1]) { s.add(strut([f * W, eave, z], [f * (W + 1.15), .05, z * 1.08], .014), 'straw', { tint: [1.5, 1.4, 1.2] }); if (!l) s.add(strut([f * (W + 1.12), -.05, z * 1.08], [f * (W + 1.24), .3, z * 1.08], .025, 4), 'planks', { tint: [1.1, 1, .9] }); }
  }
  s.add(box(W * 2 - .2, .03, L * 2 - .2), 'straw', { tint: (x, y, z) => mul3([.62, .58, .48], .8 + noise(x * 2, 0, z * 2, 8) * .4) });
  return s.shade({ reach: 1.8, dark: .26, rays: by(l, 40, 28, 20) });
});

await build(parts);
