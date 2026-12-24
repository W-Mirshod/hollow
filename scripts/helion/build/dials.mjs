// The Hollow: Helion's instruments of time (rows: public/helion/parts-dials.js): the great sundial of the Hall of Hours, the
// dials of the Garden of Hours, bronze instruments, the split dome of the Observatory.
//   node scripts/helion/build/dials.mjs [name ...]
// After the Jantar Mantar of Jaipur and Delhi. Every gnomon's edge climbs 27 degrees toward the north (-z), away from who
// comes from the south, so with the sun standing in the north all shadows of the garden lie the same way: straight to +z.
// Every maker takes a level of detail (0 fine, 1, 2 coarse). Nothing may read as a cross: rings are held by bows and by
// three or five uneven arms, never by four.
import { Shape, box, lathe, cylinder, tube, face, extrude, carve, S, rng, noise, fbm, warp, split, normals, boxUV, put, clamp, lerp, smooth, thin } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const TAU = Math.PI * 2, RAD = Math.PI / 180, LAT = 27 * RAD, SLOPE = Math.tan(LAT), POLE = [0, Math.sin(LAT), -Math.cos(LAT)], DOWN = [0, -Math.cos(LAT), -Math.sin(LAT)];
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[Math.min(l, v.length - 1)], sides = [-1, 1];
const blank = () => ({ p: [], n: [], uv: [], i: [], c: [] });
const merge = (...list) => { const m = blank(); for (const q of list) { const b = m.p.length / 3; for (const k of ['p', 'n', 'uv']) for (const v of q[k]) m[k].push(v); if (q.c && q.c.length) for (const v of q.c) m.c.push(v); else for (let v = 0; v < q.p.length / 3; v++) m.c.push(1, 1, 1, 0); for (const v of q.i) m.i.push(v + b); } return m; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
// Moves a mesh made in (along, up, out) to its place in the world and gives it normals of that form.
const bent = (m, fn, hard = 24) => normals({ ...m, p: m.p.reduce((o, v, k, a) => { if (k % 3 === 0) o.push(...fn(v, a[k + 1], a[k + 2])); return o; }, []) }, hard);
// One flat piece with one colour, its texture shifted so that no two blocks carry the same vein.
function quad(m, pts, c, du = 0, dv = 0) {
  const e = [0, 1, 2].map(j => pts[1][j] - pts[0][j]), f = [0, 1, 2].map(j => pts[2][j] - pts[0][j]), nx = Math.abs(e[1] * f[2] - e[2] * f[1]), ny = Math.abs(e[2] * f[0] - e[0] * f[2]), nz = Math.abs(e[0] * f[1] - e[1] * f[0]), U = nx > nz && nx > ny ? 2 : 0, W = ny > nx && ny > nz ? 2 : 1;
  const b = m.p.length / 3; for (const [k, p] of pts.entries()) { m.p.push(...p); m.n.push(0, 0, 1); m.uv.push(p[U] + du, p[W] + dv); const t = Array.isArray(c[0]) ? c[k] : c; m.c.push(t[0], t[1], t[2], 0); }
  for (let k = 2; k < pts.length; k++) m.i.push(b, b + k - 1, b + k);
}

/* ---------------------------------------------------------------- weather */
// Ivory marble that stood under water: bright salt at the foot, a stained tide line at 6.5 m and duller stone below it, rain
// and rust-brown streaks on what stands upright, green tears under bronze (green(x, y, z) -> 0..1).
const IVORY = [1.1, 1.06, .985], SALTED = [1.24, 1.22, 1.18], STAIN = [.6, .5, .41], TIDE = 6.5;
const marble = ({ base = IVORY, foot = .7, rain = .5, seed = 3, tide = true, green = null, patch = .16, size = 1 } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul3(base, 1 + fbm(x / (3.1 * size), y / (2.4 * size), z / (3.1 * size), seed) * patch);
  const side = 1 - Math.abs(ny), streak = smooth(.12, .6, noise(x * 1.5 / size, y * .11 / size, z * 1.5 / size, seed + 7) + .25 * noise(x * 4.1 / size, y * .2 / size, z * 4.1 / size, seed + 8)) * side;
  c = mix3(c, mul3(c, [.66, .58, .49]), streak * rain);
  if (tide) { const e = y - TIDE - noise(x / 2.2, 1, z / 2.2, seed + 3) * .45; c = mul3(c, mix3([1, 1, 1], [.87, .82, .74], smooth(.5, -.4, e))); c = mix3(c, mul3(base, STAIN), Math.exp(-(e * e) / .16) * .5 * side); }
  if (green) { const g = green(x, y, z, nx, ny, nz); if (g > 0) c = mix3(c, mul3(c, [.52, .8, .7]), g); }
  const top = smooth(.5, .9, ny); c = mix3(c, mul3(base, [.84, .78, .69]), top * smooth(-.1, .5, fbm(x / 1.3 / size, y, z / 1.3 / size, seed + 11)) * .7);
  return mix3(c, SALTED, smooth(foot, foot * .1, y + noise(x * .9, 0, z * .9, seed + 9) * foot * .45) * .85);
};
// Old bronze: green where nothing touches it, brown and warm where wind and hands do.
const bronze = ({ worn = .4, seed = 5, size = 1, foot = .3 } = {}) => (x, y, z, nx, ny, nz) => {
  const n = fbm(x / (.7 * size), y / (.7 * size), z / (.7 * size), seed), k = smooth(.25 - worn, .5 - worn * .5, n);
  const c = mix3([1.22, 1.3, 1.24], [1.6, 1.16, .8], k * .75), run = smooth(.1, .6, noise(x * 5 / size, y * .5 / size, z * 5 / size, seed + 3)) * (1 - Math.abs(ny));
  return mix3(mul3(c, 1 - run * .3), [1.05, 1.1, 1.06], smooth(foot, 0, y) * .5);
};
const sn27 = Math.sin(LAT), cs27 = Math.cos(LAT);
const SHADOW = [.2, .18, .165];

/* ---------------------------------------------------------------- masonry */
// Height of a pointed arch over its springing, `d` metres from its middle: w half its width, k how steep (1 round).
// An opening is { u (its middle), w, y0 (sill), spring, k }; `g` grows it on all sides.
const halfAt = (o, y, g = 0) => { if (y < o.y0) return 0; if (y <= o.spring) return o.w + g; const R = o.w * (o.k || 1.2), v = (R + g) ** 2 - (y - o.spring) ** 2; return v > 0 ? Math.max(0, Math.sqrt(v) - (R - o.w)) : 0; };
const crown = (o, g = 0) => { const R = o.w * (o.k || 1.2); return o.spring + Math.sqrt((R + g) ** 2 - (R - o.w) ** 2); };
// A dressed face of blocks laid in courses, in (along, up, out). rows: the heights of the beds; from(y), to(y): its ends;
// relief: how far a block stands out of its joints (0: one flat piece a block); lost: the share of blocks fallen out.
function ashlar({ rows, from, to, holes = [], len = 1.7, relief = .03, gap = .035, seed = 1, vary = .12, lost = 0, grow = .28, calm = 1e9, breaks = [] }) {
  const m = blank(), r = rng(seed), E = 1e-4;
  for (let j = 0; j + 1 < rows.length; j++) {
    const y0 = rows[j], y1 = rows[j + 1]; let list = [[from(y0 + E), from(y1 - E), to(y0 + E), to(y1 - E)]];
    for (const o of holes) { const a = halfAt(o, y0 + E, grow), b = halfAt(o, y1 - E, grow); if (a <= 0 && b <= 0) continue; list = list.flatMap(([a0, a1, b0, b1]) => o.u < Math.min(a0, a1) || o.u > Math.max(b0, b1) ? [[a0, a1, b0, b1]] : [[a0, a1, o.u - a, o.u - b], [o.u + a, o.u + b, b0, b1]]); }
    for (let [a0, a1, b0, b1] of list) {
      if (b0 - a0 < .03 && b1 - a1 < .03) continue; if (a1 > b1) a1 = b1 = Math.min(Math.max(a1, b0), Math.max(b1, a0)); if (a0 > b0) a0 = b0 = (a0 + b0) / 2;
      const cuts = [], lo = Math.max(a0, a1) + .4, hi = Math.min(b0, b1) - .4; for (let k = Math.floor(lo / len) - 1; k * len < hi; k++) { const u = (k + (j & 1) * .5 + (r() - .5) * .3) * len; if (u > lo && u < hi && !breaks.some(b => Math.abs(b - u) < .45)) cuts.push(u); } if (breaks.length) { cuts.push(...breaks.filter(b => b > lo - .3 && b < hi + .3)); cuts.sort((p, q) => p - q); }
      const L = [[a0, a1], ...cuts.map(u => [u, u])], R = [...cuts.map(u => [u, u]), [b0, b1]];
      L.forEach((a, k) => {
        const b = R[k], tone = 1 + (r() - .5) * 2 * vary * (r() < .12 ? 1.8 : 1), warm = (r() - .5) * .05, c = [tone + warm, tone, tone - warm], du = r() * 9, dv = r() * 9, gone = r() < lost, rel = gone ? -.26 : y0 < calm ? relief * (.7 + r() * .6) : 0;
        const P = (p, y, d) => [p, y, d], edge = [P(a[0], y0, 0), P(b[0], y0, 0), P(b[1], y1, 0), P(a[1], y1, 0)];
        if (!rel) { quad(m, edge, c, du, dv); return; }
        const g = Math.min(gap, (b[0] - a[0]) * .3 + .004, (b[1] - a[1]) * .3 + .004), chip = !gone && r() < .22 ? 1 + Math.floor(r() * 4) : 0, bite = k => k === chip ? r.range(.08, .2) : 0;
        const q = [1, 2, 3, 4].map(bite), top = gone ? mul3(c, .5) : c, dark = mul3(c, gone ? .4 : .5);
        const inn = [P(a[0] + g + q[0], y0 + gap + q[0] * .6, rel), P(b[0] - g - q[1], y0 + gap + q[1] * .6, rel), P(b[1] - g - q[2], y1 - gap - q[2] * .6, rel), P(a[1] + g + q[3], y1 - gap - q[3] * .6, rel)];
        quad(m, inn, top, du, dv); for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; quad(m, [edge[e], edge[f], inn[f], inn[e]], [dark, dark, mul3(c, .92), mul3(c, .92)], du, dv); }
      });
    }
  }
  return m;
}
// Beds from y0 to y1 about `step` apart, with one at every height in `at`.
function beds(y0, y1, step, at = []) { const m = [y0, ...at.filter(v => v > y0 + .2 && v < y1 - .2).sort((a, b) => a - b), y1], out = [y0]; for (let k = 0; k + 1 < m.length; k++) { const n = Math.max(1, Math.round((m[k + 1] - m[k]) / step)); for (let j = 1; j <= n; j++) out.push(lerp(m[k], m[k + 1], j / n)); } return out; }
// The dark heart of a wall that curves. Its blocks are straight, so that the courses miss one another by a finger's breadth, and
// sky and sun would come through the joints: a sheet in the middle of the wall, seen from both sides, stops them.
function core(map, { from, to, holes = [], H, cell = 1.3, step = 9 }) {
  const m = blank(), rows = beds(0, H, step, holes.flatMap(o => [o.spring, (o.spring + crown(o)) / 2, crown(o, .1)]));
  for (let j = 0; j + 1 < rows.length; j++) {
    const y0 = rows[j], y1 = rows[j + 1]; let list = [[Math.max(from(y0 + .01), from(y1 - .01)), Math.min(to(y0 + .01), to(y1 - .01))]];
    for (const o of holes) { const w = Math.max(halfAt(o, y0 + .01, .08), halfAt(o, y1 - .01, .08)); if (w) list = list.flatMap(([a, b]) => [[a, Math.min(b, o.u - w)], [Math.max(a, o.u + w), b]]); }
    for (const [a, b] of list) { if (b - a < .05) continue; const n = Math.ceil((b - a) / cell); for (let k = 0; k < n; k++) { const q = [[lerp(a, b, k / n), y0, 0], [lerp(a, b, (k + 1) / n), y0, 0], [lerp(a, b, (k + 1) / n), y1, 0], [lerp(a, b, k / n), y1, 0]]; quad(m, q, [.3, .28, .25]); quad(m, [...q].reverse(), [.3, .28, .25]); } }
  }
  return bent(m, map);
}
// The dressed stones round an opening. profile: [[grow, out], ...] walked from the face of the wall into the opening and out
// again on its other side; seg: stones over the arch. Each stone keeps a colour of its own.
function surround(o, profile, seg = 9, { seed = 1, jambs = 2, vary = .1 } = {}) {
  const m = blank(), r = rng(seed), R = o.w * (o.k || 1.2), line = g => { const a0 = Math.acos((R - o.w) / (R + g)), out = []; for (let j = 0; j < jambs; j++) out.push([-o.w - g, lerp(o.y0, o.spring, j / jambs)]); for (let s = 0; s <= seg; s++) { const t = s / seg * 2 - 1, a = a0 * (1 - Math.abs(t)); out.push([Math.sign(t) * ((R + g) * Math.cos(a) - (R - o.w)), o.spring + (R + g) * Math.sin(a)]); } for (let j = jambs - 1; j >= 0; j--) out.push([o.w + g, lerp(o.y0, o.spring, j / jambs)]); return out; };
  const lines = profile.map(q => line(q[0]));
  for (let s = 0; s + 1 < lines[0].length; s++) {
    const t = 1 + (r() - .5) * 2 * vary, c = [t, t, t], jig = (r() - .5) * .025, du = r() * 9, D = d => d + (Math.abs(d) < .3 && d > .01 ? jig : 0);
    for (let k = 0; k + 1 < profile.length; k++) { const A = lines[k], B = lines[k + 1], a = D(profile[k][1]), b = D(profile[k + 1][1]); quad(m, [[o.u + A[s][0], A[s][1], a], [o.u + A[s + 1][0], A[s + 1][1], a], [o.u + B[s + 1][0], B[s + 1][1], b], [o.u + B[s][0], B[s][1], b]].reverse(), c, du, k * .7); }
  }
  return m;
}
// A crack: a dark jagged ribbon laid on a face, from point to point [along, up], `w` wide in its middle.
function crack(pts, w, out = .04, seed = 1) {
  const m = blank(), r = rng(seed), line = []; for (let k = 0; k + 1 < pts.length; k++) for (let j = 0; j < 3; j++) { const t = j / 3; line.push([lerp(pts[k][0], pts[k + 1][0], t) + (r() - .5) * w * 7, lerp(pts[k][1], pts[k + 1][1], t) + (r() - .5) * w * 5]); } line.push(pts[pts.length - 1]);
  for (let k = 0; k + 1 < line.length; k++) { const a = line[k], b = line[k + 1], n = line.length - 1, wa = w * Math.sin(k / n * Math.PI) + .004, wb = w * Math.sin((k + 1) / n * Math.PI) + .004, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l, y = (b[0] - a[0]) / l; quad(m, [[a[0] - x * wa, a[1] - y * wa, out], [b[0] - x * wb, b[1] - y * wb, out], [b[0] + x * wb, b[1] + y * wb, out], [a[0] + x * wa, a[1] + y * wa, out]], SHADOW); }
  return m;
}
/* ---------------------------------------------------------------- stones, salt */
// A block with worn, bitten edges (its middle does not move, so it may carry others).
const worn = (w, h, d, { cell = .5, bite = .08, seed = 1, bevel = .03, size = .5 } = {}) => warp(split(box(w, h, d, bevel), cell), (x, y, z) => { const e = [Math.abs(x) / (w / 2), Math.abs(y - h / 2) / (h / 2), Math.abs(z) / (d / 2)].sort((a, b) => b - a), n = Math.max(0, noise(x / size + seed, y / size, z / size, seed) - .12) * smooth(.6, .95, e[1]), k = 1 - n * bite * 2 / Math.min(w, d, 1); return [x * k, y > h / 2 ? y - n * bite : y, z * k]; }, 28);
// The same for few triangles (20): a block with its upper edges broken off, its corners never quite square. One that lies flat on
// the ground needs no underside (under: false); one that juts out over a wall does, or the sky shows through it.
function cut(w, h, d, { bevel = .04, jag = .03, bite = 0, seed = 1, under = true } = {}) {
  const m = blank(), r = rng(seed * 977 + 13), hurt = r() < bite ? Math.floor(r() * 4) : -1, X = [-1, 1, 1, -1], Z = [1, 1, -1, -1], j = () => (r() - .5) * jag, c = [1, 1, 1], low = [.8, .8, .8];
  const at = (k, y, e) => [X[k] * (w / 2 - e), y, Z[k] * (d / 2 - e)], A = X.map((q, k) => at(k, 0, 0)), J = X.map(() => [j(), j(), j()]), H = k => k === hurt ? Math.min(w, h, d) * .45 : 0;
  const B = X.map((q, k) => { const v = at(k, h - bevel - H(k), H(k) * .2); return [v[0] + J[k][0], v[1] + J[k][1], v[2] + J[k][2]]; }), T = X.map((q, k) => { const v = at(k, h, bevel + H(k) * 1.1); return [v[0] + J[k][0], v[1] + J[k][1] * .4, v[2] + J[k][2]]; });
  const du = r() * 9, dv = r() * 9; for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; quad(m, [A[k], A[n], B[n], B[k]], [low, low, c, c], du, dv); quad(m, [B[k], B[n], T[n], T[k]], [1.06, 1.06, 1.05], du, dv); } quad(m, T, c, du, dv); if (under) quad(m, [...A].reverse(), [.6, .6, .6], du, dv);
  return normals(m, 12);
}
// A bank of blown salt: rx, rz across, h high.
const drift = (s, x, z, rx, rz, h, l, seed = 1, yaw = 0) => {
  if (l > 1) return; const n = l ? 7 : 13, rings = l ? [1, .45] : [1, .72, .42], m = blank(), P = (k, q) => { const a = k / n * TAU, w = 1 + noise(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7, 3, seed) * .35 * q; return [Math.sin(a) * rx * q * w, q > .99 ? -.03 : h * (1 - q * q) * (1 + noise(a * 2, q * 5, seed, 4) * .3), Math.cos(a) * rz * q * w]; };
  for (let k = 0; k < n; k++) { rings.forEach((q, j) => { const p = rings[j + 1]; if (p) quad(m, [P(k, q), P(k + 1, q), P(k + 1, p), P(k, p)], [1, 1, 1]); else quad(m, [P(k, q), P(k + 1, q), [0, h, 0]], [1, 1, 1]); }); }
  m.uv = m.p.reduce((o, v, k, a) => { if (k % 3 === 0) o.push(v, a[k + 2]); return o; }, []);
  s.add(normals(m, 75), 'salt', { at: [x, 0, z], rot: [0, yaw, 0], tint: (px, y) => mix3([.92, .9, .87], [1.08, 1.06, 1.03], smooth(0, h, y)) });
};
// Broken pieces lying about: [[x, y, z, size], ...]
const rubble = (s, list, l, seed, tint, layer = 'marble') => { const r = rng(seed); for (const [x, y, z, k] of list) { const m = box(k * r.range(.9, 1.7), k * r.range(.5, .8), k * r.range(.8, 1.2), l ? 0 : k * .07), a = [r.range(-.4, .4), r() * 6, r.range(-.4, .4)]; if (l < 2 || k > .7) s.add(m, layer, { at: [x, y, z], rot: a, tint }); } };
// Marks of the scales: a low bar of bronze (two sides and a top), along x in its own space, l long, w wide, h proud.
const tick = (l, w, h) => { const m = blank(), x = l / 2, z = w / 2; quad(m, [[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]], [1, 1, 1]); quad(m, [[-x, 0, z + h * .7], [x, 0, z + h * .7], [x, h, z], [-x, h, z]], [.7, .7, .7]); quad(m, [[x, 0, -z - h * .7], [-x, 0, -z - h * .7], [-x, h, -z], [x, h, -z]], [.7, .7, .7]); return normals(m, 20); };

const parts = {};

/* ================================================================ the wall that is a stair: gnomons from 12 m to 27 m */
// Two parapets and a stair between them, climbing north. Everything is measured along u = -z: the foot at -L/2, the head at L/2.
// flat: how long the level top is; arches: openings through it from side to side; end: where it is broken off, or nothing.
function gnomon(l, { L, T, stair = .95, f0 = .9, flat = 4, arches, course = .9, len = 1.8, seed = 1, calm = 5.4, cope = .26, end = null, ticks = .5, lostCope = [], green = 1, cracks = [] }) {
  const s = new Shape(), run = L - flat, top = f0 + run * SLOPE, h = T / 2, foot = -L / 2, cop = u => f0 + clamp(u - foot, 0, run) * SLOPE;
  const all = beds(0, top - cope, by(l, course, course * 2.4, course * (end ? 2.4 : 6)), [...arches.flatMap(o => [o.y0, o.spring, crown(o, by(l, .28, .2, 0))]), ...(l > 1 ? [] : [TIDE])]);
  let rows = l > 1 ? all.filter((y, k) => !k || y - all[k - 1] > .5) : all; const bed = y => { let k = 0; while (k + 2 < rows.length && rows[k + 1] <= y) k++; return k; };
  const broken = y => end.u + end.lean * (1 - y / top) + noise(rows[bed(y)] * .55, 3, 1, end.seed) * end.rag, to = y => end ? Math.min(L / 2, broken(y)) : L / 2;
  const from = y => y + cope <= f0 ? foot : foot + (y + cope - f0) / SLOPE;
  // A broken one has no course above the place where the break meets the slope.
  if (end) { const j = rows.findIndex((y, k) => k + 1 < rows.length && to(y + .01) < from(rows[k + 1]) + .1); if (j > 0) { const meet = f0 - cope + (to(rows[j] + .01) - foot) * SLOPE; rows = [...rows.slice(0, j + 1), ...(meet > rows[j] + .15 ? [meet] : [])]; } }
  const tint = marble({ seed, foot: .8, rain: .62, green: (x, y, z) => { const d = cop(-z) - y; return Math.abs(x) > h - .3 && d > 0 && d < 4 ? smooth(4, .2, d) * smooth(.05, .5, noise(z * 2.3, y * .1, 3, seed + 2)) * .75 * green : 0; } });
  for (const f of sides) {
    const face1 = bent(ashlar({ rows, from, to, holes: arches, len: by(l, len, len * 2.2, 30), relief: l ? 0 : .035, seed: seed + (f > 0 ? 1 : 2), calm, lost: l ? 0 : .012, grow: by(l, .28, .2, 0), vary: by(l, .13, .07, .03) }), (u, y, d) => [h + d, y, -u]);
    const m = f > 0 ? face1 : put(face1, { scale: [-1, 1, 1] }); s.add(m, 'marble', { tint });
    if (!l) for (const c of cracks) if (c.side === f) s.add(put(bent(crack(c.pts, c.w, .05, seed), (u, y, d) => [h + d, y, -u]), { scale: [f, 1, 1] }), 'marble');
  }
  const over = end ? arches.filter(o => o.u + o.w < end.u) : arches;
  for (const [k, o] of over.entries()) {
    const b = o.w > 1.6 ? .5 : .4, p = .1, q = .45, i = -.28;
    const prof = l > 1 ? [[0, 0], [0, -T]] : l ? [[b, 0], [b, p], [i, p], [i, -T - p], [b, -T - p], [b, -T]] : [[b, 0], [b, p], [0, p], [0, -q], [i, -q], [i, -T + q], [0, -T + q], [0, -T - p], [b, -T - p], [b, -T]];
    s.add(bent(surround(o, prof, l > 1 ? 2 : l ? 4 : o.w > 2.2 ? 12 : 8, { seed: seed + 30 + k, jambs: by(l, o.spring - o.y0 > 3 ? 4 : 3, 1, 1), vary: by(l, .1, .04, 0) }), (u, y, d) => [h + d, y, -u], 20), 'marble', { tint });
    if (o.y0 > .1) s.add(box(T + (l ? 0 : .5), .22, o.w * 2 + (l ? 0 : .5)), 'marble', { at: [0, o.y0 - .2, -o.u], tint });
  }
  // The head: a tall blind niche in its northern face, or the torn end of the masonry.
  if (end) {
    const m = blank(); for (let j = 0; j + 1 < rows.length; j++) { const u = to(rows[j] + .01), y0 = rows[j], y1 = rows[j + 1]; const up = to(y1 - .01), v = j + 2 < rows.length ? to(rows[j + 1] + .01) : up - 1.5, n = by(l, 5, 2, 1); for (let k = 0; k < n; k++) { const xa = lerp(h, -h, k / n), xb = lerp(h, -h, (k + 1) / n), g = q => l ? 0 : noise(q * 1.3, y0, 2, seed) * .35 * Math.sin(clamp((h - q) / T) * Math.PI), t = 1 + noise(xa * 3, y0 * 2, 1, seed) * .16; quad(m, [[xa, y0, -u - g(xa)], [xb, y0, -u - g(xb)], [xb, y1, -up - g(xb)], [xa, y1, -up - g(xa)]], [t, t, t]); if (up < from(y1) + .1) continue; quad(m, [[xa, y1, -up - g(xa)], [xb, y1, -up - g(xb)], [xb, y1, -v], [xa, y1, -v]].map(q => q), [t, t, t]); if (v > up) { m.i.splice(-6, 6, ...m.i.slice(-6).reduce((o, x, i, a) => { o.push(i % 3 === 1 ? a[i + 1] : i % 3 === 2 ? a[i - 1] : x); return o; }, [])); } } }
    s.add(normals(m, 20), 'stone', { tint: marble({ base: [1.06, 1, .9], seed: seed + 4, foot: 1 }) });
  } else {
    const o = { u: 0, w: T * .24, y0: 2.2, spring: top * .62, k: 1.2 }, m = (u, y, d) => [-u, y, -L / 2 - d];
    s.add(bent(ashlar({ rows, from: () => -h, to: () => h, holes: l > 1 ? [] : [o], len: by(l, 1.4, 4, 9), relief: l ? 0 : .035, seed: seed + 3, calm: calm * .6, grow: by(l, .2, .15, 0) }), m), 'marble', { tint });
    if (l < 2) { s.add(bent(surround(o, l ? [[.3, 0], [.3, .1], [0, .1], [0, -.6]] : [[.35, 0], [.35, .1], [0, .1], [0, -.7]], by(l, 8, 4), { seed: seed + 4, jambs: by(l, 5, 2) }), m, 20), 'marble', { tint }); s.add(bent(ashlar({ rows: beds(2.2, crown(o), by(l, 1.6, 5)), from: () => -o.w, to: () => o.w, len: 9, relief: 0 }), (u, y, d) => m(u, y, d - .6)), 'marble', { tint: (...a) => mul3(tint(...a), .7) }); }
  }
  // The stair, worn in its middle; the inner faces of the parapets; the level top.
  let last = run; if (end) { last = 1; while (last < run && foot + last + .15 < to(cop(foot + last) - cope - .25)) last += .1; }
  const n = by(l, Math.round(run / .4), Math.round(run / 1.6), 1), st = blank(), dip = l ? 0 : .035, rise = (top - f0) / n, go = (run - .3) / n;
  for (let k = 0; k < n; k++) {
    const u0 = foot + .3 + k * go, u1 = u0 + go, y0 = k * rise, y1 = y0 + rise, t = 1 + noise(k * 1.7, 0, 0, seed) * .14; if (u0 > foot + last) break; if (l > 1) { quad(st, [[-h, 0, -foot], [h, 0, -foot], [h, last * SLOPE, -foot - last], [-h, last * SLOPE, -foot - last]], [.92, .92, .92]); break; }
    const miss = !l && noise(k * .9, 5, 0, seed + 5) > .62 ? rise * .7 : 0, low = l ? .06 : rise * .75 + dip, X = l ? [-stair, stair] : [-stair, 0, stair], Y = X.map(x => y1 - (x ? 0 : dip) - miss);
    for (let q = 0; q + 1 < X.length; q++) { quad(st, [[X[q], y0 - low, -u0], [X[q + 1], y0 - low, -u0], [X[q + 1], Y[q + 1], -u0], [X[q], Y[q], -u0]], [t * .84, t * .84, t * .84]); quad(st, [[X[q], Y[q], -u0], [X[q + 1], Y[q + 1], -u0], [X[q + 1], Y[q + 1], -u1], [X[q], Y[q], -u1]], [t, t, t]); }
  }
  s.add(normals(st, 20), 'marble', { tint: marble({ seed: seed + 6, foot: .5, rain: .3 }) });
  if (l < 2) for (const f of sides) { const m = blank(), k0 = by(l, 2, 8); for (let u = foot; u < foot + last - .01; u += k0) { const v = Math.min(u + k0, foot + last), t = 1 + noise(u * 3, f, 0, seed) * .16, c = [t, t, t]; quad(m, [[-f * stair, cop(u) - f0 - .3, -u], [-f * stair, cop(v) - f0 - .3, -v], [-f * stair, cop(v) - cope + .02, -v], [-f * stair, cop(u) - cope + .02, -u]], c, u); } s.add(normals(f < 0 ? m : flip(m), 20), 'marble', { tint: marble({ seed: seed + 8, foot: .4, tide: false }) }); }
  if (!end) s.add(box(T, cope + .01, flat), 'marble', { at: [0, top - cope, -(L / 2 - flat / 2)], tint });
  if (!end) s.add(box(T, .3, flat), 'marble', { at: [0, top - f0 - .3 + .02, -(L / 2 - flat / 2)], tint: [.95, .92, .85] });
  // The coping: slabs of marble with a bronze scale along the outer edge. Some have slid off, some of the bronze was torn out.
  const w = h - stair + .13, slab = by(l, len * 1.3, len * 4, 1e3), r = rng(seed + 60), C = Math.cos(LAT);
  for (const f of sides) for (let u = foot - .05, k = 0; u < foot + last - .05; k++) {
    const v = Math.min(u + slab * (l ? 1 : .85 + r() * .3), foot + last), mid = (u + v) / 2, gone = l < 2 && lostCope.some(q => q[0] === f && mid > q[1] && mid < q[2]), long = (v - u) / C, t = 1 + (r() - .5) * .16; u = v; if (gone) { const g = blank(), a = mid - long * C / 2, b = mid + long * C / 2; quad(g, [[f * h, cop(a) - cope, -a], [f * stair, cop(a) - cope - .1, -a], [f * stair, cop(b) - cope - .06, -b], [f * h, cop(b) - cope, -b]], [.8, .77, .72]); s.add(normals(f > 0 ? flip(g) : g, 20), 'stone', { tint: IVORY }); continue; }
    const at = [f * (stair + w / 2 - .05), cop(mid) - cope, -mid], rot = [LAT, 0, 0], sub = new Shape();
    sub.add(l ? box(w, cope, long + .02) : cut(w, cope, long - .025, { bite: .3, seed: seed + k * 3 + f, bevel: .035 }), 'marble', { tint: mul3(IVORY, t) });
    if (l < 2) {
      const ox = f * (w / 2 - .2), torn = !l && r() < .2;
      sub.add(torn ? tick(.2, long * .96, .008) : tick(.2, long * .97, .02), torn ? 'marble' : 'verdigris', { at: [ox, cope, 0], tint: torn ? [.42, .37, .31] : [1, .95, .85] });
      if (!l) { const step = cop(mid) < 8 ? ticks / 2 : ticks * 2, cnt = Math.max(1, Math.round(long / step)); for (let q = 0; q < cnt; q++) { const z = ((q + .5) / cnt - .5) * long, big = q === 0; if (!torn || r() < .3) sub.add(tick(big ? .62 : .3, big ? .045 : .028, .034), 'verdigris', { at: [f * (w / 2 - (big ? .36 : .2)), cope, z], tint: big ? [1.25, .95, .66] : [1.1, .85, .6] }); } if (cop(mid) < 12) sub.add(lathe([[.075, 0], [.06, .03], [0, .04]], 7), 'verdigris', { at: [f * w / 2, cope / 2, 0], rot: [0, 0, -f * Math.PI / 2], tint: [1.2, .95, .7] }); }
    }
    s.join(sub, { at, rot });
  }
  return { s, top, cop, foot, h, tint, stair, end: foot + last };
}
// A small open pavilion: eight thin columns, a wide eave, a ribbed dome with a sun on it. r: to its columns, h: to its eave.
function pavilion(l, { r = 1.6, h = 2.2, gold = true, seed = 1 } = {}) {
  const s = new Shape(), seg = by(l, 8, 8, 6), tint = marble({ seed, foot: .01, tide: false, rain: .5 }), q = r * 1.12;
  s.add(lathe([[q + .12, 0], [q + .12, .16], [q, .2], [0, .2]], seg, { hard: 20 }), 'marble', { tint, rot: [0, Math.PI / 8, 0] });
  for (let k = 0; k < 8; k++) { if (l > 1 && k % 2) continue; const a = (k + .5) / 8 * TAU + (l > 1 ? .39 : 0), m = l > 1 ? cylinder(.2, h - .2, 3, { caps: false }) : lathe(l ? [[.17, 0], [.12, .3], [.11, h - .5], [.24, h - .2]] : [[.2, 0], [.2, .22], [.13, .3], [.15, .55], [.12, .62], [.1, h - .72], [.15, h - .64], [.13, h - .55], [.26, h - .24], [.26, h - .2]], by(l, 6, 5)); s.add(m, 'marble', { at: [Math.sin(a) * r * .94, .2, Math.cos(a) * r * .94], tint }); }
  s.add(lathe(l > 1 ? [[0, h], [q * 1.42, h + .02], [q, h + .45], [q * .9, h + 1.2], [0, h + 1.9]] : [[0, h - .02], [q, h - .02], [q, h + .16], [q * 1.45, h + .02], [q * 1.45, h + .08], [q * 1.02, h + .34], [q * 1.02, h + .56], [q * .94, h + .6], [q * .97, h + .85], [q * .86, h + 1.2], [q * .6, h + 1.52], [q * .24, h + 1.72], [.14, h + 1.8], [0, h + 1.82]], by(l, 16, 8, 6), { hard: 34 }), 'marble', { tint });
  if (l < 2) { for (let k = 0; !l && k < 16; k++) { const a = k / 16 * TAU, p = [[.955, .62], [.985, .86], [.875, 1.21], [.615, 1.54], [.25, 1.75]].map(([e, y]) => [Math.sin(a) * q * e, h + y, Math.cos(a) * q * e, .045]); s.add(tube(p, 3, { cap: false }), 'marble', { tint: mul3(IVORY, .9) }); }
    s.add(lathe([[.1, h + 1.78], [.05, h + 1.95], [.15, h + 2.08], [.05, h + 2.2], [.02, h + 2.6]], by(l, 8, 5)), gold ? 'gold' : 'verdigris'); }
  return s;
}

/* ---------------------------------------------------------------- the great sundial of the Hall of Hours */
const HALL = { L: 46, T: 4, stair: .95, f0: .9, flat: 4.2, arches: [
  { u: -13.5, w: 1.5, y0: 0, spring: 2, k: 1.2 }, { u: -6, w: 2.95, y0: 0, spring: 3, k: 1.2 }, { u: 1.3, w: 2.05, y0: 0, spring: 5, k: 1.25 }, { u: 18, w: 2.05, y0: 0, spring: 6, k: 1.25 },
  { u: 6, w: 1.15, y0: 9.4, spring: 11.4, k: 1.25 }, { u: 11.1, w: 1.4, y0: 9.4, spring: 13.6, k: 1.25 }, { u: 17.2, w: 1.55, y0: 11, spring: 15.6, k: 1.25 }] };
parts.hours_gnomon = levels(l => {
  const { s, top, tint, foot, h } = gnomon(l, { ...HALL, seed: 11, lostCope: [[-1, 3.2, 7.6], [1, 12.5, 14.6], [1, -16.4, -14.5]], cracks: [{ side: 1, w: .05, pts: [[-19.5, .2], [-18.6, 1.2], [-17.2, 1.9]] }, { side: 1, w: .07, pts: [[3.9, 7.4], [5.4, 9.2], [6.4, 13.4], [7.6, 16.1]] }, { side: -1, w: .08, pts: [[10.4, 1.2], [9.4, 4.4], [10.6, 7.2], [10.9, 9.3]] }, { side: -1, w: .05, pts: [[-10.6, 0], [-10.2, 2.4], [-9.4, 5.6]] }] });
  // the balcony of the pavilion, borne by three rows of corbels
  const z = -(23 - 2.1), y = top - .02;
  for (const [k, w] of (l > 1 ? [[2, 5.2]] : [[0, 4.35], [1, 4.75], [2, 5.2]])) s.add(box(w, .3, w + .1, l ? 0 : .04), 'marble', { at: [0, y - .9 + k * .3, z], tint });
  if (!l) for (const f of sides) for (let k = -2; k <= 2; k++) s.add(extrude([[0, 0], [.62, .9], [.62, 1.15], [0, 1.15]], .34), 'marble', { at: [f * h, y - 2, z + k * .95], rot: [0, f > 0 ? 0 : Math.PI, 0], tint });
  if (l < 2) for (const [x, zz, w, d] of [[-2.45, 0, .16, 5.2], [2.45, .7, .16, 3.8], [0, -2.5, 5, .16]]) s.add(l ? box(w, .8, d) : cut(w, .8, d, { bite: 1, seed: 7 + x }), 'marble', { at: [x, y, z + zz], tint });
  s.join(pavilion(l, { r: 1.75, h: 2.35, seed: 5 }), { at: [0, y, z] });
  // the foot of the stair: two posts, each with half a golden sun rising out of it
  for (const f of sides) { const at = [f * 1.62, 0, -foot + .1]; s.add(l ? box(1.5, 1.5, 1.5) : worn(1.5, 1.5, 1.5, { cell: 1, bite: .16, seed: 4 + f, bevel: .05 }), 'marble', { at, tint }); if (l < 2) { s.add(box(1.76, .18, 1.76), 'marble', { at: [at[0], 1.42, at[2]], tint }); s.add(box(1.8, .3, 1.8, .06), 'marble', { at, tint }); s.add(lathe([[.52, 1.6], [.5, 1.72], [.4, 1.76], [.36, 1.95], [.2, 2.1], [0, 2.14]], by(l, 12, 7), { hard: 30 }), f > 0 ? 'gold' : 'verdigris', { at: [at[0], 0, at[2]] }); } }
  // the plinth between the arches, broken here and there; salt banked against it
  const gaps = [[-22.1, -15.1], [-11.9, -9.1], [-2.9, -.9], [3.5, 9], [13.2, 15.8], [20.2, 23.2]], r = rng(5);
  for (const f of sides) for (const [a, b] of gaps) { if (l > 1) { s.add(box(.3, .55, b - a), 'marble', { at: [f * (h + .14), 0, -(a + b) / 2], tint: SALTED }); continue; } const n = Math.max(1, Math.round((b - a) / by(l, 1.7, 9))); for (let k = 0; k < n; k++) { if (!l && r() < .14) continue; const w = (b - a) / n; s.add(l ? box(.34, .56, w) : cut(.36, .56, w - .03, { under: false, bite: .3, seed: k * 7 + a, bevel: .07 }), 'marble', { at: [f * (h + .13), 0, -(a + (k + .5) * w)], tint }); } }
  for (const [x, zz, rx, rz, hh, sd] of [[2.6, 19, 1.5, 3, .5, 1], [-2.7, 17.5, 1.6, 3.6, .6, 2], [2.7, 10.4, 1.2, 1.6, .4, 3], [-2.8, 1.8, 1.4, 1.2, .5, 4], [2.6, -6, 1.3, 2.6, .55, 5], [-2.6, -14.6, 1.4, 1.5, .5, 6], [0, 24.4, 2.6, 1.2, .3, 7]]) drift(s, x, zz, rx, rz, hh, l, sd);
  rubble(s, [[-4.6, -.1, -5.2, .9], [-5.6, -.1, -6.4, .5], [-3.9, -.05, -7, .4], [4.4, -.1, 14.8, .7], [3.7, -.05, 16.1, .35], [4.4, -.1, -13.4, .8]], l, 9, tint);
  return bake(s, { reach: 3, dark: .4, rays: by(l, 40, 32, 24), bias: .03 });
});
/* ---------- its quadrants ---------- */
// Half a great bowl of marble: an arc of 15.15 m radius round the gnomon's edge, leaning as the sky does, a stair on either
// hand of it. Measured in the gnomon's own space; the finished part is moved by OFF so that it stands over its own middle.
const OFF = [10.6, 0, -6.9];
function quadrant(l, { seed = 1, stop = 90, rag = 0, side = 1 }) {
  const s = new Shape(), R = 15.15, EY = HALL.f0 + (4 + HALL.L / 2) * SLOPE, EZ = -4, X0 = HALL.T / 2, W = 1.42, SW = 2.2, r = rng(seed), A1 = stop * RAD, sn = Math.sin(LAT), cs = Math.cos(LAT);
  const at = (a, q, w) => [X0 + Math.sin(a) * q, EY + w * sn - Math.cos(a) * q * cs, EZ - w * cs - Math.cos(a) * q * sn];      // a: from its foot at the wall; q: from the edge; w: along the edge, up and north
  const green = (x, y, z) => smooth(.1, .55, noise(x * 1.9, y * .13, z * 1.9, seed + 2)) * .5, tint = marble({ seed, foot: .9, rain: .65, green }), deep = marble({ seed: seed + 1, foot: .7, rain: .4, tide: false, patch: .2 });
  // the marble face, slab by slab: rims, the beds of the scales, the smooth middle where the shadow walks
  const n = by(l, 24, 12, 6), nA = Math.max(1, Math.round(n * stop / 90)), band = blank(), cross = by(l, [[-W - .12, .5], [-W - .12, -.1], [-W + .06, -.1], [-W + .1, 0], [0, 0], [W - .1, 0], [W - .06, -.1], [W + .12, -.1], [W + .12, .5]], [[-W - .12, .5], [-W - .12, -.08], [W + .12, -.08], [W + .12, .5]], [[-SW, .3], [-SW, 0], [SW, 0], [SW, .3]]);
  const rot = stop < 90 ? (w, k) => l ? 0 : (noise(w * 1.3, k, 3, seed) * .05 - .02) : () => 0;
  for (let j = 0; j < nA; j++) { const a0 = j / nA * A1, a1 = (j + 1) / nA * A1, t = 1 + (r() - .5) * .14, du = r() * 9, sunk = !l && r() < .14 ? .03 : 0; for (let k = 0; k + 1 < cross.length; k++) { const [w0, q0] = cross[k], [w1, q1] = cross[k + 1], e = j === nA - 1; quad(band, [at(a0, R + q0 + sunk, w0), at(a0, R + q1 + sunk, w1), at(a1 + (e ? rot(w1, k) : 0), R + q1 + sunk, w1), at(a1 + (e ? rot(w0, k) : 0), R + q0 + sunk, w0)], [t, t, t], du); } }
  s.add(normals(flip(band), 16), 'marble', { tint: (...p) => mul3(deep(...p), [1.03, 1.02, 1]) });
  // The scales: bronze let into the marble along both rims, a tick every degree, longer ones every five, a bar at every hour with
  // the sign of that hour beside it (as many dots as hours, under a small sun).
  if (l < 2) {
    const mark = (a, w, long, wide, h, layer, t) => { const m = tick(wide, long, h), A = at(a, R - (l ? .045 : .004), w), T = [Math.cos(a), Math.sin(a) * cs, Math.sin(a) * sn], N = [-Math.sin(a), Math.cos(a) * cs, Math.cos(a) * sn]; s.add(bent(m, (x, y, z) => [0, 1, 2].map(k => A[k] + T[k] * x + N[k] * y - POLE[k] * z), 20), layer, { tint: t }); };
    for (const f of sides) { const w = f * (W - .33), step = by(l, 2.5, 7.5); for (let d = 0; d + step <= stop; d += step) { const torn = !l && noise(d * .21, f * 3, 0, seed + 4) > .3, a = (d + step / 2) * RAD, wide = R * step * RAD * .985; mark(a, w, .4, wide, torn ? .006 : .02, torn ? 'marble' : 'verdigris', torn ? [.38, .33, .27] : [1, .96, .86]); if (torn && !l) for (const v of [-.12, .12]) mark(a, w + v, .05, .05, .02, 'verdigris', [.6, .55, .45]); } }
    if (!l) for (let d = 1; d < stop - 1; d++) { if (d % 15 === 0) continue; const five = d % 5 === 0; for (const f of sides) if (noise(d * .21, f * 3, 0, seed + 4) < .34) mark(d * RAD, f * (W - (five ? .42 : .33)), five ? .6 : .36, .045, .036, 'verdigris', five ? [1.3, .98, .66] : [1.15, .88, .62]); }
    for (let d = 15; d < stop; d += 15) { mark(d * RAD, 0, W * 2 - .24, .09, .03, 'gold', [1, 1, 1]); if (l) continue; for (let k = 0; k < d / 15; k++) mark((d - 3.6 - (k % 3) * 1.1) * RAD, -.12 + Math.floor(k / 3) * .3, .13, .13, .03, 'verdigris', [1.1, .9, .66]); }
  }
  // the stairs beside it
  const steps = by(l, Math.round(44 * Math.min(1, (EY - at(A1, R, 0)[1] < .1 ? 1 : at(A1, R, 0)[1] / EY))), 14, 0), st = blank(), Q = R + .06, low = at(0, Q, 0)[1], high = at(A1, Q, 0)[1], angle = y => Math.acos(clamp((EY - y) / (Q * cs), -1, 1));
  for (const f of l > 1 ? [] : sides) for (let k = 0; k < steps; k++) {
    const y0 = lerp(low, high, k / steps), y1 = lerp(low, high, (k + 1) / steps), a = angle(y0 + .001), b = angle(y1), w0 = f * (W + .1), w1 = f * SW, t = 1 + noise(k * 1.7, f, 0, seed) * .2, lift = .1, P = (g, w, y) => { const p = at(g, Q, w); return [p[0], y + w * sn + lift, p[2]]; }, c = [t, t, t], d = mul3(c, .8), side = f > 0 ? 1 : 0;
    const Z = [quadR(P(a, w0, y0 - .05), P(a, w1, y0 - .05), P(a, w1, y1), P(a, w0, y1), side), quadR(P(a, w0, y1), P(a, w1, y1), P(b, w1, y1), P(b, w0, y1), side), quadR(P(a, w1, y0 - .5), P(b, w1, y0 - .5), P(b, w1, y1), P(a, w1, y1), side)];
    quad(st, Z[0], d); quad(st, Z[1], c); quad(st, Z[2], c);
  }
  if (l < 2) s.add(normals(st, 20), 'marble', { tint: marble({ seed: seed + 3, foot: .7, rain: .3 }) });
  // The masonry under it, as wide as the stairs, laid along the arc: `u` is metres of arc (Q x angle), straight on beyond its
  // end. Its two long faces lean along with the arc; one can go through an arch under its end.
  const QUARTER = Q * Math.PI / 2, END = QUARTER + 2.1, HIGH = EY + SW * sn + .5, plan = (u, w) => u < QUARTER ? [X0 + Math.sin(u / Q) * Q, EZ - w * cs - Math.cos(u / Q) * Q * sn] : [X0 + Q + u - QUARTER, EZ - w * cs];
  const o = { u: 13.8, w: 2.1, y0: 0, spring: 1.95, k: 1.1 }, whole = stop >= 90, through = 2 * SW * cs;
  const broken = y => Q * A1 + .7 - y * .09 + noise(Math.floor(y / 1.1) * .7, 1, 1, seed) * rag, to = y => whole ? END : broken(y);
  const under = (w, y) => { const c = (EY + w * sn - y - (l ? .1 : -.02)) / (Q * cs); return c >= 1 ? 0 : c <= 0 ? QUARTER : Math.acos(c) * Q; };
  if (l < 2) s.add(core((u, y) => { const p = plan(u, 0); return [p[0], y, p[1]]; }, { from: y => under(0, y), to: y => to(y) - (whole ? .1 : .5), holes: [o], H: whole ? HIGH - 1 : at(A1, Q, 0)[1] - .3, cell: by(l, 1.3, 3), step: by(l, 1.4, 3) }), 'marble');
  for (const f of sides) {
    const w = f * SW, high = whole ? HIGH : at(A1, Q, w)[1] + .3, rows = beds(0, high, by(l, .95, 2.4, 5), [o.spring, crown(o, by(l, .28, .2, 0)), ...(l > 1 ? [] : [TIDE])]), map = (u, y, d) => { const p = plan(u, w); return [p[0], y, p[1] - f * d]; };
    let m = bent(ashlar({ rows, from: y => under(w, y), to, holes: [o], breaks: whole ? [QUARTER] : [], len: by(l, 1.7, 3.4, 7), relief: l ? 0 : .035, seed: seed + 10 + f, calm: 5, lost: l ? 0 : .015, grow: by(l, .28, .2, 0), vary: by(l, .13, .07, .03) }), map); s.add(f > 0 ? flip(m) : m, 'marble', { tint });
    if (f > 0) continue;
    const t = through; m = bent(surround(o, l > 1 ? [[0, 0], [0, -t]] : l ? [[.42, 0], [.42, .1], [-.2, .1], [-.2, -t - .1], [.42, -t - .1], [.42, -t]] : [[.42, 0], [.42, .1], [0, .1], [0, -.4], [-.2, -.4], [-.2, -t + .4], [0, -t + .4], [0, -t - .1], [.42, -t - .1], [.42, -t]], l > 1 ? 2 : l ? 4 : 10, { seed: seed + 5, jambs: by(l, 3, 1, 1) }), map, 20); s.add(m, 'marble', { tint });
  }
  if (whole) {
    // Its outer end stands like a tower: a blind niche, a cornice, a small stone cap.
    const xe = plan(END, 0)[0], half = SW * cs, x0 = X0 + Q, niche = { u: 0, w: .8, y0: 2.4, spring: 9.2, k: 1.2 }, map = (u, y, d) => [xe + d, y, EZ - u];
    s.add(bent(ashlar({ rows: beds(0, HIGH, by(l, .95, 2.6, 5), l > 1 ? [] : [niche.y0, TIDE, crown(niche, by(l, .22, .15))]), from: () => -half, to: () => half, holes: l > 1 ? [] : [niche], len: by(l, 1.5, 4, 20), relief: l ? 0 : .035, seed: seed + 14, calm: 5, grow: by(l, .22, .15, 0) }), map), 'marble', { tint });
    if (l < 2) { s.add(bent(surround(niche, l ? [[.3, 0], [.3, .1], [0, .1], [0, -.5]] : [[.36, 0], [.36, .1], [0, .1], [0, -.55]], by(l, 8, 4), { seed: seed + 15, jambs: by(l, 4, 2) }), map, 20), 'marble', { tint }); s.add(bent(ashlar({ rows: beds(2.4, crown(niche), by(l, 1.6, 5)), from: () => -.8, to: () => .8, len: 9, relief: 0 }), (u, y, d) => map(u, y, d - .5)), 'marble', { tint: (...p) => mul3(tint(...p), .65) }); }
    const inner = blank(); quad(inner, [[x0, EY - 1.6, -half + EZ], [x0, EY - 1.6, half + EZ], [x0, HIGH, half + EZ], [x0, HIGH, -half + EZ]], [1, 1, 1]); s.add(normals(inner), 'marble', { tint });
    const cx = (x0 + xe) / 2, wx = xe - x0; s.add(l ? box(wx + .7, .34, half * 2 + .6) : cut(wx + .7, .34, half * 2 + .6, { bite: 1, seed, bevel: .08 }), 'marble', { at: [cx, HIGH, EZ], tint }); if (l < 2) s.add(box(wx + .3, .3, half * 2 + .25), 'marble', { at: [cx, HIGH - .28, EZ], tint });
    s.add(lathe(l > 1 ? [[1.1, 0], [.9, .8], [0, 1.5]] : [[1.28, 0], [1.28, .2], [1.12, .26], [1.08, .55], [.95, .9], [.66, 1.2], [.28, 1.4], [.1, 1.46], [.05, 1.62], [.14, 1.76], [.03, 1.9], [0, 2.2]], by(l, 14, 8, 5), { hard: 32 }), 'marble', { at: [cx, HIGH + .32, EZ], tint });
  } else {
    // Torn off: the rough heart of the wall in broken steps, and a piece of the arc lying where it fell.
    const m = blank(), rows = beds(0, 9, by(l, .95, 2.4, 5)), n = by(l, 6, 2, 1), P = (u, y, w) => { const p = plan(u, w); return [p[0], y, p[1]]; };
    for (let k = 0; k < n; k++) {
      const wa = lerp(-SW, SW, k / n), wb = lerp(-SW, SW, (k + 1) / n), top = at(A1, Q, (wa + wb) / 2)[1] + .1, g = (w, j) => l || Math.abs(w) > SW - .01 ? 0 : noise(w * 1.4, j * 3, 2, seed) * .45;
      for (let j = 0; j + 1 < rows.length && rows[j] < top; j++) { const y0 = rows[j], y1 = Math.min(rows[j + 1], top), u = to(y0 + .01), up = to(y1 - .01), v = rows[j + 1] < top ? to(rows[j + 1] + .01) : Q * A1 - .5, t = 1 + noise(wa * 3, y0 * 2, 1, seed) * .16, c = [t, t, t]; quad(m, [P(u + g(wa, j), y0, wa), P(u + g(wb, j), y0, wb), P(up + g(wb, j), y1, wb), P(up + g(wa, j), y1, wa)], c); const q = [P(up + g(wa, j), y1, wa), P(up + g(wb, j), y1, wb), P(v + g(wb, j + 1), y1, wb), P(v + g(wa, j + 1), y1, wa)]; quad(m, v > up ? q.reverse() : q, mul3(c, 1.05)); }
    }
    s.add(normals(m, 20), 'stone', { tint: marble({ base: [1.06, 1, .9], seed: seed + 4, foot: 1 }) });
    rubble(s, [[18.4, -.2, -5.6, 1.3], [17.6, -.1, -2.6, .9], [16.9, -.1, -.9, .8], [19.8, -.05, -6.4, .5], [18.1, -.05, .2, .4], [16.2, -.05, -11.2, .6], [20.3, -.04, -4.6, .35]], l, seed, tint);
    const fell = new Shape(), a = 12 * RAD; fell.add(lathe([[R + .55, 0], [R + .55, 2.9], [R, 2.9], [R, 0], [R + .55, 0]], by(l, 4, 2, 1), { from: -a / 2, sweep: a, hard: 20 }), 'marble', { tint: [1, .96, .88] });
    for (const f of sides) { const e = [Math.sin(f * a / 2), Math.cos(a / 2)], c = [[R, 0], [R + .55, 0], [R + .55, 2.9], [R, 2.9]].map(([q, y]) => [e[0] * q, y, e[1] * q]), m2 = blank(); quad(m2, f > 0 ? c.reverse() : c, [.8, .77, .72]); fell.add(normals(m2), 'stone'); }
    if (l < 2) for (const y of [.5, 2.4]) for (let k = 0; k < by(l, 7, 1); k++) { const b = l ? 0 : (k - 3) / 7 * a; fell.add(tick(l ? 3 : .34, .36, .02), 'verdigris', { at: [Math.sin(b) * (R - .01), y, Math.cos(b) * (R - .01)], rot: [-Math.PI / 2, 0, 0] }); }
    s.join(fell, { at: [18.6, 1.1 + R * Math.sin(1.12) , -3.4 - R * Math.cos(1.12)], rot: [1.12, .16, 0] });
  }
  for (const [x, z, rx, rz, h, sd] of [[8.5, -6.4, 3.4, 1.1, .5, 3], [3.4, -8, 1.4, 1.2, .6, 5], [17.8, -1.6, 1.8, .9, .4, 6], [7, -13.6, 2.6, 1, .35, 7], [20, -4, .8, 2, .4, 8]]) if (stop >= 90 || x < 17) drift(s, x, z, rx, rz, h, l, sd + seed);
  const out = new Shape(); out.join(s, { at: [-OFF[0], 0, -OFF[2]] });
  if (side < 0) { const w = new Shape(); w.join(out, { scale: [-1, 1, 1] }); return bake(w, { reach: 3, dark: .4, rays: by(l, 40, 32, 24), bias: .03 }); }
  return bake(out, { reach: 3, dark: .4, rays: by(l, 40, 32, 24), bias: .03 });
}
const quadR = (a, b, c, d, other) => other ? [d, c, b, a] : [a, b, c, d];
parts.hours_quadrant = levels(l => quadrant(l, { seed: 23 }));
parts.hours_quadrant_b = levels(l => quadrant(l, { seed: 37, stop: 66, rag: 1.1, side: -1 }));
/* ---------- the wall of its court ---------- */
// The court is itself a dial: 24 pieces of 15 degrees, an hour each, in a ring of 60 m. The front of a piece looks to the
// middle. Every piece has a pier at its left end, which hides the joint with its neighbour.
const RING = 60, HOUR = RING * 15 * RAD / 2, ringed = (u, y, d) => [Math.sin(u / RING) * (RING - d), y, RING - Math.cos(u / RING) * (RING - d)];
const place = u => ({ x: Math.sin(u / RING) * RING, z: RING - Math.cos(u / RING) * RING, yaw: -u / RING });
// parts of it: [from(y), to(y)] pieces that stand; niches: blind arches on the front.
function court(l, { T = 1.3, H = 6, pieces, niches, seed = 1, hourly = true, torn = false }) {
  const s = new Shape(), h = T / 2, r = rng(seed), green = (x, y, z) => y > 3.2 && y < 5.1 && z > 0 ? smooth(3.2, 5, y) * smooth(.1, .5, noise(x * 2.3, y * .1, 1, seed)) * .6 : 0, tint = marble({ seed, foot: .8, rain: .65, green });
  const rows = beds(0, H - .3, by(l, .82, 2, 3), l > 1 ? [] : [.6, ...(niches.length ? [crown(niches[0], by(l, .24, .16))] : []), 4.95]), back = (u, y, d) => ringed(u, y, d);
  for (const [k, [from, to]] of pieces.entries()) {
    const near = niches.filter(o => o.u - o.w > from(2) - .3 && o.u + o.w < to(4.5) + .3);
    s.add(bent(ashlar({ rows, from, to, holes: l > 1 ? [] : near, len: by(l, 1.55, 3.6, 5.3), relief: l ? 0 : .032, seed: seed + k, calm: 4.9, grow: by(l, .24, .16, 0), vary: by(l, .13, .07, .03), lost: l ? 0 : .01 }), (u, y, d) => ringed(u, y, h + d)), 'marble', { tint });
    s.add(flip(bent(ashlar({ rows, from, to, len: by(l, 1.7, 3.6, 5.3), relief: l ? 0 : .032, seed: seed + 9 + k, calm: 3.4, vary: by(l, .13, .07, .03), lost: l ? 0 : .015 }), (u, y, d) => ringed(u, y, -h - d))), 'marble', { tint });
    if (l < 2) s.add(core((u, y) => ringed(u, y, 0), { from: y => from(y) + (torn ? .4 : 0), to: y => to(y) - (torn ? .4 : 0), H: H - .3, cell: by(l, 1.6, 4), step: torn ? 1.4 : 9 }), 'marble');
    if (l > 1) for (const o of near) { const m = blank(); quad(m, [[o.u - o.w, o.y0, .02], [o.u + o.w, o.y0, .02], [o.u + o.w, o.spring, .02], [o.u, crown(o), .02], [o.u - o.w, o.spring, .02]], [.5, .47, .43]); s.add(bent(m, (u, y, d) => ringed(u, y, h + d + .05)), 'marble', { tint }); }
    if (l < 2) for (const [j, o] of near.entries()) {
      s.add(bent(surround(o, l ? [[.24, 0], [.24, .08], [0, .08], [0, -.5]] : [[.34, 0], [.34, .1], [.06, .1], [.06, -.14], [-.14, -.14], [-.14, -.55]], by(l, 8, 4), { seed: seed + 20 + j, jambs: by(l, 2, 1) }), (u, y, d) => ringed(u, y, h + d), 20), 'marble', { tint });
      s.add(bent(ashlar({ rows: beds(o.y0, crown(o), by(l, 1.1, 5)), from: () => o.u - o.w, to: () => o.u + o.w, len: 1.4, relief: 0, seed: seed + j }), (u, y, d) => ringed(u, y, h + d - .5)), 'marble', { tint: (...p) => mul3(tint(...p), .62) });
      const q = place(o.u); s.add(l ? box(o.w * 2 + .5, .2, .7) : cut(o.w * 2 + .7, .22, .75, { bite: .4, seed: seed + j }), 'marble', { at: [q.x, o.y0 - .2, q.z + h - .2], rot: [0, q.yaw, 0], tint });
      // the sign of the hour in it: a half sun of bronze over a row of dots
      if (!l) { s.add(lathe([[.5, 0], [.46, .07], [.2, .1], [0, .13]], 12, { sweep: Math.PI, from: Math.PI / 2, hard: 30 }), 'verdigris', { at: [q.x, o.spring + .3, q.z + h - .5], rot: [Math.PI / 2, 0, 0], tint: bronze({ seed: j }) }); for (let d = 0; d <= j; d++) s.add(lathe([[.08, 0], [.06, .04], [0, .05]], 6), 'verdigris', { at: [q.x + (d - j / 2) * .32, o.spring, q.z + h - .5], rot: [Math.PI / 2, 0, 0] }); }
    }
    // the frieze with the minutes of this hour, the cornice, the coping; torn where the wall is
    const a = from(H - .5), b = to(H - .5), cnt = Math.max(1, Math.round((b - a) / by(l, 1.45, 5, 20))), w = (b - a) / cnt;
    for (let j = 0; j < cnt; j++) {
      const u = a + (j + .5) * w, q = place(u), rot = [0, q.yaw, 0], ok = l || !torn || r() > .25;
      if (l < 2) for (const f of l ? [1] : sides) s.add(box(w + .01, .62, .07), 'glyph', { at: [q.x, 5.02, q.z + f * (h + .03)], rot, tint: [1, .96, .88] });
      if (ok) s.add(l ? box(w + .02, .34, T + .5) : cut(w - .02, .34, T + .56, { bite: .25, seed: seed + j * 3 + k, bevel: .09 }), 'marble', { at: [q.x, H - .3, q.z], rot, tint });
      if (l < 2 && ok) s.add(box(w, .12, T + .3), 'marble', { at: [q.x, H - .42, q.z], rot, tint: mul3(IVORY, .94) });
      if (!l && hourly) for (let d = 0; d < 3; d++) { if (r() < .16) continue; const v = place(u + (d - 1) * w / 3); s.add(box(d ? .035 : .06, d ? .26 : .46, .05), 'verdigris', { at: [v.x, d ? 5.2 : 5.1, v.z + h + .08], rot, tint: d ? [1.05, .9, .7] : [1.25, .98, .68] }); }
      if (l < 2 && r() > .1) s.add(l ? box(w, .5, .3) : cut(w - .04, .5, .26, { under: false, bite: .3, seed: seed + j * 5, bevel: .08 }), 'marble', { at: [q.x, 0, q.z + h + .1], rot, tint });
    }
    if (torn) for (const [e, f] of [[from, -1], [to, 1]]) { if (Math.abs(e(1) - f * HOUR) < .1) continue; const m = blank(); for (let j = 0; j + 1 < rows.length; j++) { const u = e(rows[j] + .01), up = e(rows[j + 1] - .01), v = j + 2 < rows.length ? e(rows[j + 1] + .01) : up - f * .5, t = 1 + noise(j, 1, 1, seed) * .16, c = [t, t, t], n = by(l, 3, 1), g = z => l || Math.abs(z) > h - .01 ? 0 : noise(z * 2, j * 2, 1, seed) * .35; for (let i = 0; i < n; i++) { const z0 = lerp(-h, h, i / n), z1 = lerp(-h, h, (i + 1) / n), A = [ringed(u + g(z0), rows[j], z0), ringed(u + g(z1), rows[j], z1), ringed(up + g(z1), rows[j + 1], z1), ringed(up + g(z0), rows[j + 1], z0)], B = [ringed(up + g(z0), rows[j + 1], z0), ringed(up + g(z1), rows[j + 1], z1), ringed(v, rows[j + 1], z1), ringed(v, rows[j + 1], z0)]; quad(m, f > 0 ? A.reverse() : A, c); quad(m, (f > 0) === (up > v) ? B : B.reverse(), c); } } s.add(normals(m, 20), 'stone', { tint: marble({ base: [1.06, 1, .9], seed: seed + 4 }) }); }
  }
  return { s, tint, h };
}
// A pier of the ring at `u`: a shaft with a foot and a cap, on it a small dome.
const pier = (s, l, u, w, T, H, tint, seed, dome = true) => {
  const q = place(u), o = (m, y, more) => s.add(m, 'marble', { at: [q.x, y, q.z], rot: [0, q.yaw, 0], tint, ...more });
  o(l ? box(w, H, T) : worn(w, H, T, { cell: 1.5, bite: .12, seed, bevel: .05, size: .8 }), 0); if (l < 2) { o(l ? box(w + .3, .7, T + .3) : cut(w + .3, .7, T + .3, { bite: .6, seed, bevel: .1 }), 0); o(l ? box(w + .36, .26, T + .36) : cut(w + .36, .26, T + .36, { bite: .3, seed: seed + 1, bevel: .07 }), H - .26); }
  if (dome) o(lathe(l > 1 ? [[w * .5, 0], [w * .4, w * .4], [0, w * .7]] : [[w * .52, 0], [w * .52, .1], [w * .45, .14], [w * .47, w * .26], [w * .4, w * .45], [w * .22, w * .62], [.05, w * .7], [.03, w * .8], [.08, w * .88], [0, w * 1.1]], by(l, 12, 7, 4), { hard: 32 }), H);
};
const NICHES = [-4.5, .3, 5.1].map(u => ({ u, w: 1.62, y0: .75, spring: 2.6, k: 1.2 }));
parts.hours_wall = levels(l => {
  const { s, tint } = court(l, { pieces: [[() => -HOUR, () => HOUR]], niches: NICHES, seed: 51 }); pier(s, l, -HOUR, 1.5, 2, 6.7, tint, 3);
  drift(s, -2.4, .9, 2.4, .8, .42, l, 3); drift(s, 5, 1, 1.6, .7, .3, l, 5); drift(s, 1.5, -1, 3.4, .8, .55, l, 7);
  return bake(s, { reach: 2.2, dark: .4, rays: by(l, 40, 32, 24), bias: .03 });
});
// The same, fallen in: a gap in its middle to run through, 4 m wide between the stumps.
parts.hours_wall_broken = levels(l => {
  const n = (y, k) => noise(Math.floor(y / .85) * .9, k, 0, 5) * .9, { s, tint } = court(l, { pieces: [[() => -HOUR, y => -1.9 - smooth(0, 6, y) * 1.9 + n(y, 1)], [y => 2.9 + smooth(0, 6, y) * 1.5 + n(y, 2), () => HOUR]], niches: [-5.35, 5.65].map(u => ({ ...NICHES[0], u, w: 1.4 })), seed: 53, torn: true }); pier(s, l, -HOUR, 1.5, 2, 6.7, tint, 5, false);
  rubble(s, [[-1.1, -.2, 1.5, .8], [2.6, -.1, 1.9, .7], [1.2, -.08, 2.8, .45], [-.2, -.06, 2.3, .4], [2.5, -.1, -1.6, .8], [-1.5, -.1, -1.7, .6], [.7, -.05, -2.4, .35], [3.6, -.05, 2.6, .4]], l, 5, tint);
  const c = place(1.4); s.add(l ? box(1.6, .34, 1.8) : cut(1.6, .34, 1.85, { bite: 1, seed: 8, bevel: .09 }), 'marble', { at: [-1, .14, c.z + 2.6], rot: [.1, .5, .12], tint });
  drift(s, .7, .3, 1.7, 1.5, .16, l, 3); drift(s, -5, -1, 2.4, .8, .5, l, 7); drift(s, 5.4, 1, 1.8, .7, .35, l, 9);
  return bake(s, { reach: 2.2, dark: .4, rays: by(l, 40, 32, 24), bias: .03 });
});
// The gate of the court, for a street of 8 m: a pointed arch 7.6 m clear and 8 m high between two piers, a golden half sun over it.
parts.hours_door = levels(l => {
  const s = new Shape(), T = 2.6, h = T / 2, H = 11, seed = 57, tint = marble({ seed, foot: .8, rain: .65 }), o = { u: 0, w: 4.05, y0: 0, spring: 3.9, k: 1.12 }, big = 6;
  const A = o.w * o.k, waist = o.spring + A * Math.sin(Math.acos((A - o.w) / A) / 2);          // (half way up the arch, where the far shape has a corner)
  const rows = beds(0, H - .4, by(l, .95, 2.3, 4), [o.spring, ...(l > 1 ? [waist] : []), crown(o, by(l, .3, .22, 0)), ...(l > 1 ? [] : [TIDE])]);
  for (const f of sides) { const m = bent(ashlar({ rows, from: () => -big, to: () => big, holes: [o], len: by(l, 1.7, 3.8, 7), relief: l ? 0 : .035, seed: seed + f, calm: 7, grow: by(l, .3, .22, 0), vary: by(l, .13, .07, .03), lost: l ? 0 : .012 }), (u, y, d) => [u, y, h + d]); s.add(f > 0 ? m : put(m, { rot: [0, Math.PI, 0] }), 'marble', { tint }); }
  s.add(bent(surround(o, l > 1 ? [[0, 0], [0, -T]] : l ? [[.5, 0], [.5, .12], [-.25, .12], [-.25, -T - .12], [.5, -T - .12], [.5, -T]] : [[.55, 0], [.55, .14], [.06, .14], [0, .02], [0, -.5], [-.25, -.5], [-.25, -T + .5], [0, -T + .5], [0, -T - .02], [.06, -T - .14], [.55, -T - .14], [.55, -T]], l > 1 ? 4 : l ? 6 : 14, { seed, jambs: by(l, 4, 1, 1) }), (u, y, d) => [u, y, h + d], 20), 'marble', { tint });
  // half a sun, its rays laid round the top of the arch, on both sides
  if (l < 2) for (const f of sides) { s.add(box(5.4, .8, .1), 'glyph', { at: [0, H - 1.3, f * (h + .03)], tint: [1, .96, .88] }); if (!l) for (let k = 0; k < 13; k++) { const a = (k / 12 - .5) * Math.PI * .86; if (f < 0 && k === 9) continue; s.add(extrude([[-.1, 0], [.1, 0], [.02, k % 2 ? .5 : .85], [-.02, k % 2 ? .5 : .85]], .07), 'gold', { at: [Math.sin(a) * 4.75, o.spring - .35 + Math.cos(a) * 5.05, f * (h + .05)], rot: [0, 0, -a] }); } }
  const n = by(l, 7, 2, 1); for (let k = 0; k < n; k++) { const w = big * 2 / n, x = (k + .5) * w - big; if (!l && k === 4) continue; s.add(l ? box(w, .5, T + .7) : cut(w - .03, .5, T + .75, { bite: .4, seed: k + 3, bevel: .12 }), 'marble', { at: [x, H - .4, 0], tint }); } s.add(box(big * 2, .2, T + .3), 'marble', { at: [0, H - .6, 0], tint });
  for (const f of sides) { pier(s, l, f * (HOUR - .75), 2.6, 3.4, 9, tint, 5 + f, true); if (l < 2) for (const e of sides) { const q = { u: f * (HOUR - .75), w: .62, y0: 1.2, spring: 4.6, k: 1.2 }, z = place(q.u).z; s.add(put(bent(surround(q, l ? [[.2, 0], [.2, .1], [0, .1], [0, -.02]] : [[.24, 0], [.24, .12], [.04, .12], [0, -.02]], by(l, 8, 4), { seed: 3, jambs: 2 }), (u, y, d) => [u - q.u, y, 1.7 + d], 20), { rot: [0, e > 0 ? 0 : Math.PI, 0], at: [q.u, 0, z] }), 'marble', { tint }); if (!l) s.add(put(ashlar({ rows: [1.2, 3, crown(q)], from: () => -.6, to: () => .6, len: 4, relief: 0 }), { rot: [0, e > 0 ? 0 : Math.PI, 0], at: [q.u, 0, z + e * 1.715] }), 'marble', { tint: mul3(IVORY, .5) }); } }
  drift(s, 5.6, 2, 2.2, .9, .5, l, 3); drift(s, -6, 2.1, 1.8, .9, .4, l, 4); drift(s, -5.4, -1.9, 2, .9, .55, l, 5);
  return bake(s, { reach: 2.6, dark: .4, rays: by(l, 40, 32, 24), bias: .03 });
});
/* ================================================================ the dials of the garden */
// A piece of a turned form: the profile walked from the axis (or from its inner foot) to the axis again, closed where it is cut.
const sector = (profile, seg, from, sweep, { hard = 34, cap = [.82, .8, .76] } = {}) => { const m = merge(lathe(profile, seg, { from, sweep, hard })); for (const [a, f] of [[from, -1], [from + sweep, 1]]) { const c = profile.map(([r, y]) => [Math.sin(a) * r, y, Math.cos(a) * r]), e = blank(); quad(e, f > 0 ? c.reverse() : c, cap); const n = [f * Math.cos(a), 0, -f * Math.sin(a)]; e.n = e.n.map((v, k) => n[k % 3]); m.i.push(...e.i.map(v => v + m.p.length / 3)); for (const k of ['p', 'n', 'uv', 'c']) m[k].push(...e[k]); } return m; };
// A band of metal bent round: radius r, w wide along its axis, t thick.
const hoop = (r, w, t, seg, from = 0, sweep = TAU) => put(lathe([[r + t, 0], [r + t, w], [r, w], [r, 0], [r + t, 0]], seg, { from, sweep, hard: 20 }), { at: [0, -w / 2, 0] });
// A flat ring standing upright, its axis along z.
const hoopFlat = (r0, r1, w, seg) => put(hoop(r0, w, r1 - r0, seg), { rot: [Math.PI / 2, 0, 0] });
// What lies under the ground is not kept.
const bury = s => { for (const g of s.groups.values()) { const o = []; for (let k = 0; k < g.i.length; k += 3) if (Math.max(g.p[g.i[k] * 3 + 1], g.p[g.i[k + 1] * 3 + 1], g.p[g.i[k + 2] * 3 + 1]) > -.02) o.push(g.i[k], g.i[k + 1], g.i[k + 2]); g.i = o; } return s; };
// The three-cornered blade that throws the shadow: `len` long, its edge climbing north at 27 degrees, a curl cut out of it.
const blade = (len, t, { hole = true, back = .06 } = {}) => { const h = len * SLOPE, a = [len * .72, h * .3], q = Math.min(len, h * 2) * .2; return put(extrude([[0, 0], [len + back, 0], [len, h * .55], [len, h], [len - .02 * len, h]], t, { holes: hole ? [Array.from({ length: 7 }, (_, k) => { const g = -k / 7 * TAU; return [a[0] + Math.cos(g) * q, a[1] + Math.sin(g) * q * .8]; })] : [] }), { rot: [0, Math.PI / 2, 0], at: [0, 0, len / 2] }); };
const small = (seed, foot = .22) => marble({ seed, foot, tide: false, size: .4, rain: .6 });
// The kit's baked shade, with one care more: the corner of a block that hides behind a moulding is black, and would darken the
// whole of a stone that lies in the open. Such corners take the light of the stone's others. (Plaster is one smooth skin, where
// this would only draw streaks.)
function bake(s, o) {
  const was = [...s.groups.values()].map(g => g.c.slice()); s.shade(o); let i = 0;
  for (const [name, g] of s.groups) {
    const old = was[i++], k = Float32Array.from({ length: g.p.length / 3 }, (_, v) => { const q = old[v * 4] + old[v * 4 + 1] + old[v * 4 + 2]; return q > 0 ? (g.c[v * 4] + g.c[v * 4 + 1] + g.c[v * 4 + 2]) / q : 1; }), far = (a, b) => Math.hypot(g.p[a * 3] - g.p[b * 3], g.p[a * 3 + 1] - g.p[b * 3 + 1], g.p[a * 3 + 2] - g.p[b * 3 + 2]) > .4;
    if (!String(name).includes('plaster')) for (let turn = 0; turn < 2; turn++) for (let t = 0; t < g.i.length; t += 3) { const v = [g.i[t], g.i[t + 1], g.i[t + 2]]; if (!far(v[0], v[1]) && !far(v[1], v[2])) continue; const most = Math.max(k[v[0]], k[v[1]], k[v[2]]); for (const q of v) if (k[q] < most * .62) k[q] = most * .72; }
    // A stone narrow enough to hide all its corners has no bright one to borrow from: `least` is the light such a wall keeps.
    if (o.least && name === 'marble') for (let v = 0; v < k.length; v++) if (Math.abs(g.n[v * 3 + 1]) < .3) k[v] = Math.max(k[v], o.least);
    for (let v = 0; v < k.length; v++) for (let j = 0; j < 3; j++) g.c[v * 4 + j] = old[v * 4 + j] * k[v];
  }
  return s;
}
const done = (s, l, reach, least = 0) => bake(s, { reach, least, dark: .36, rays: by(l, 48, 32, 24), bias: reach * .012 });

/* ---------- a horizontal dial on its baluster ---------- */
const BALUSTER = [[.3, .2], [.29, .25], [.2, .29], [.15, .36], [.17, .46], [.215, .56], [.21, .66], [.15, .78], [.13, .85], [.19, .89], [.2, .93], [.16, .95], [.3, 1.0]];
function plate(s, l, at, rot, seed) {
  const q = new Shape(), t = small(seed);
  q.add(lathe(l > 1 ? [[0, 0], [.46, .02], [.46, .1], [0, .1]] : [[0, 0], [.4, 0], [.47, .03], [.47, .09], [.44, .11], [0, .11]], by(l, 20, 10, 6), { hard: 30 }), 'marble', { tint: t });
  if (l < 2) q.add(lathe([[.405, .11], [.4, .125], [0, .125]], by(l, 20, 10), { hard: 30 }), 'verdigris', { tint: bronze({ seed, size: .4, foot: 0 }) });
  if (!l) for (let k = -8; k <= 8; k++) { const a = Math.atan(Math.tan(k * 7.5 * RAD * .98) / .7), r0 = k % 2 ? .3 : .2, r1 = .385; q.add(tick(r1 - r0, .012, .012), 'verdigris', { at: [Math.sin(a) * (r0 + r1) / 2, .123, Math.cos(a) * (r0 + r1) / 2], rot: [0, a - Math.PI / 2, 0], tint: [1.35, 1, .66] }); }
  q.add(blade(.46, .03, { hole: !l }), 'verdigris', { at: [0, .12, -.03], tint: bronze({ seed: seed + 2, size: .3, worn: .55, foot: 0 }) });
  s.join(q, { at, rot });
}
parts.dial_pedestal = levels(l => {
  const s = new Shape(), t = small(61);
  s.add(l ? box(.86, .17, .86) : cut(.86, .17, .86, { bite: 1, seed: 4, bevel: .03 }), 'marble', { tint: t }); if (l < 2) s.add(l ? box(.68, .1, .68) : cut(.68, .1, .68, { seed: 5, bevel: .02 }), 'marble', { at: [.01, .15, 0], tint: t });
  s.add(lathe(l > 1 ? [[.24, .15], [.17, .5], [.16, .85], [.3, 1]] : l ? BALUSTER.filter((p, k) => k % 2 === 0) : BALUSTER, by(l, 12, 7, 4), { hard: 38 }), 'marble', { tint: t }); plate(s, l, [0, .98, 0], [.02, 0, -.03], 6); drift(s, .22, .3, .42, .26, .09, l, 4);
  return done(s, l, .6);
});
// The same kind, thrown down: its shaft in two, the dial on its face, the blade bent into the ground.
parts.dial_fallen = levels(l => {
  const s = new Shape(), t = small(67), n = by(l, 12, 7, 4), piece = (from, to) => BALUSTER.filter(p => p[1] >= from && p[1] <= to);
  s.add(l ? box(.86, .17, .86) : cut(.86, .17, .86, { bite: 1, seed: 9, bevel: .03 }), 'marble', { at: [-.62, -.05, -.1], rot: [.06, .3, .1], tint: t }); const low = piece(.2, .57), end = low[low.length - 1];
  s.add(lathe([...low, [end[0] * .5, .66], [0, .6]], n, { hard: 38 }), 'marble', { at: [-.6, -.06, -.1], rot: [.06, .3, .1], tint: t });
  s.add(lathe([[0, .5], ...piece(.56, 1.01), [0, 1.02]], n, { hard: 38 }), 'marble', { at: [-.42, .2, .34], rot: [Math.PI / 2 - .06, 1.9, 0], tint: t });
  const q = new Shape(); plate(q, l, [0, 0, 0], [0, 0, 0], 16); s.join(q, { at: [.72, .33, .16], rot: [Math.PI - .32, .5, .16] });
  rubble(s, [[-.1, 0, -.3, .1], [.1, 0, -.42, .07], [-.2, 0, .1, .06]], l, 5, t); drift(s, .72, .1, .62, .5, .12, l, 4);
  return done(bury(s), l, .6);
});

/* ---------- a stone that counts ---------- */
// A kerb stone with the number of an hour in dots on each of its faces: 3 in front (+z), 5 to the right (+x), 8 behind, 1 to the left.
parts.hour_stone = levels(l => {
  const s = new Shape(), t = small(71, .18), w = .44, d = .36, h = .78;
  const m = l > 1 ? box(w, h, d) : warp(split(box(w, h, d, .04), by(l, .24, .6)), (x, y, z) => { const top = smooth(h * .72, h, y); return [x * (1 - top * .1) + noise(x * 4, y * 3, z * 4, 5) * .02, y - top * (x / w) ** 2 * .34 - Math.max(0, noise(x * 5, y * 5, z * 5, 6) - .3) * .1, z * (1 - top * .12) + noise(x * 4, y * 3, z * 4, 7) * .018]; }, 36);
  s.add(m, 'marble', { tint: t, rot: [.03, 0, -.025] });
  if (!l) for (const [k, a] of [[3, 0], [5, 1], [8, 2], [1, 3]]) { const yaw = a * Math.PI / 2, out = (a % 2 ? w : d) / 2 + .002, dots = Array.from({ length: k }, (_, j) => k === 1 ? [0, .42] : k === 3 ? [(j - 1) * .1, .42] : k === 5 ? [((j % 3) - (j < 3 ? 1 : .5)) * .09, .47 - Math.floor(j / 3) * .1] : [((j % 3) - (j < 6 ? 1 : .5)) * .1, .5 - Math.floor(j / 3) * .1]); for (const [x, y] of dots) s.add(lathe([[.034, 0], [.028, .012], [0, .018]], 6), 'verdigris', { at: [Math.cos(yaw) * x + Math.sin(yaw) * out, y, -Math.sin(yaw) * x + Math.cos(yaw) * out], rot: [Math.PI / 2, yaw, 0], tint: [1.1, .95, .75] }); }
  if (!l) s.add(lathe([[.11, 0], [.1, .014], [0, .02]], 10, { from: Math.PI / 2, sweep: Math.PI }), 'verdigris', { at: [0, .57, d / 2 - .004], rot: [Math.PI / 2, 0, 0], tint: [1.1, .95, .75] });
  drift(s, .05, .2, .34, .2, .1, l, 4);
  return done(s, l, .5);
});

/* ---------- an equatorial dial: a bow of bronze and its string ---------- */
parts.dial_equatorial = levels(l => {
  const s = new Shape(), C = [0, 2.02, 0], r = 1.5, t = small(73, .35), b = bronze({ seed: 7, worn: .45 }), P = (q, a, w) => [0, 1, 2].map(k => C[k] + (k ? 0 : Math.sin(a) * q) + DOWN[k] * Math.cos(a) * q + POLE[k] * w);
  // the band of the hours: its horns end below the rod (above it they would make a cross with it, seen from the side)
  const a0 = -84 * RAD, a1 = 77 * RAD, n = by(l, 26, 12, 7), m = blank(), ring = [[r + .055, -.31], [r + .055, .31], [r, .31], [r - .02, .27], [r - .02, -.27], [r, -.31]], pr = l > 1 ? [[r + .05, -.3], [r + .05, .3], [r, .3], [r, -.3]] : l ? [ring[0], ring[1], ring[2], ring[5]] : ring;
  for (let j = 0; j < n; j++) { const u = lerp(a0, a1, j / n), v = lerp(a0, a1, (j + 1) / n); for (let k = 0; k < pr.length; k++) { const p = pr[k], q = pr[(k + 1) % pr.length]; quad(m, [P(p[0], u, p[1]), P(p[0], v, p[1]), P(q[0], v, q[1]), P(q[0], u, q[1])], [1, 1, 1], .3); } }
  for (const [a, f] of [[a0, 1], [a1, -1]]) { const c = pr.map(([q, w]) => P(q, a, w)); quad(m, f > 0 ? c : c.reverse(), [.8, .8, .8]); }
  s.add(normals(m, 24), 'verdigris', { tint: b });
  const mark = (a, w, long, wide, tt) => s.add(bent(tick(wide, long, .014), (x, y, z) => { const p = P(r - .022 - y, a + x / r, w + z); return p; }, 20), 'verdigris', { tint: tt });
  if (!l) for (let k = 0; k <= 31; k++) { const a = a0 + .06 + k * 5 * RAD, big = k % 3 === 0; if (noise(k * .7, 1, 1, 3) > .5) continue; mark(a, big ? 0 : -.16, big ? .5 : .2, big ? .028 : .016, [1.4, 1.02, .66]); }
  // the bow that carries it from below, and the string: a rod along the axis of the sky, with a sun for its tail
  const B = r + .075, many = by(l, 17, 9, 5), line = Array.from({ length: many }, (_, k) => { const g = lerp(-1, 1, k / (many - 1)) * 93 * RAD, q = B + .08; return [0, C[1] + DOWN[1] * Math.cos(g) * q + POLE[1] * Math.sin(g) * q, DOWN[2] * Math.cos(g) * q + POLE[2] * Math.sin(g) * q, .062]; });
  s.add(tube(line, by(l, 6, 4, 3)), 'verdigris', { tint: b });
  const rod = [-1.86, 1.95].map((q, k) => [0, C[1] + POLE[1] * q, POLE[2] * q, k ? .022 : .034]); s.add(tube(rod, by(l, 6, 4, 3)), 'verdigris', { tint: [1.2, .92, .66] });
  if (l < 2) { s.add(lathe([[0, 0], [.09, .02], [.03, .26], [0, .34]], by(l, 7, 4)), 'gold', { at: [0, C[1] + POLE[1] * 1.9, POLE[2] * 1.9], rot: [-(Math.PI / 2 - LAT), 0, 0] }); s.add(lathe([[0, 0], [.2, .02], [.24, .045], [.2, .07], [0, .1]], by(l, 14, 7)), 'gold', { at: [0, C[1] - POLE[1] * 1.9, -POLE[2] * 1.9], rot: [-(Math.PI / 2 - LAT), 0, 0] }); }
  // the marble cradle
  s.add(l ? box(1.9, .24, 1.9) : cut(1.9, .24, 1.9, { bite: 1, seed: 7, bevel: .05 }), 'marble', { tint: t }); if (l < 2) s.add(l ? box(1.4, .18, 1.5) : cut(1.4, .18, 1.5, { bite: 1, seed: 11, bevel: .04 }), 'marble', { at: [0, .22, 0], tint: t });
  s.add(l > 1 ? box(.8, .5, .9) : put(extrude([[-.62, 0], [.62, 0], [.5, .12], [.46, .34], [.66, .52], [.6, .6], [.3, .47], [0, .42], [-.3, .47], [-.6, .6], [-.66, .52], [-.46, .34], [-.5, .12]], .8, { bevel: l ? 0 : .03 }), { at: [0, .38, -.42], rot: [0, 0, 0] }), 'marble', { at: l > 1 ? [0, .24, -.4] : [0, 0, 0], tint: t });
  drift(s, .3, .9, 1.2, .5, .22, l, 6);
  return done(s, l, 1.1);
});

/* ---------- a scaphe: the sky turned inside out in a block of marble ---------- */
parts.dial_scaphe = levels(l => {
  const s = new Shape(), t = small(79, .3), c = [0, 1.5, .1], r = .84;
  const block = S.both(S.box([1.02, .5, .86], [0, .92, 0], .05), S.plane([0, Math.cos(.5), Math.sin(.5)], 1.44)), foot = S.blend(.05, S.box([.98, .12, .82], [0, .1, 0], .04), S.box([.72, .26, .6], [0, .36, 0], .12)), whole = S.blend(.06, block, foot);
  const lost = S.move(S.box([.3, .3, .3]), [1.02, 1.44, .3], .5, .4, .7), f = S.rough(S.cut(whole, S.sphere(r, c), lost, S.cylinder(.1, -1, .2, [1.05, .9])), .014, .22, 9, 2);
  s.add(carve(f, [-1.15, -.08, -1], [1.15, 1.6, 1], by(l, .05, .09, .2), by(l, 1700, 420, 90), { floor: true, error: by(l, .012, .05, .2), hard: by(l, 40, 50, 60) }), 'marble', { tint: (x, y, z, nx, ny, nz) => { const e = Math.hypot(x - c[0], y - c[1], z - c[2]) - r, k = t(x, y, z, nx, ny, nz); return Math.abs(e) < .03 && y < 1.44 ? mix3(k, mul3(IVORY, [.8, .74, .66]), smooth(1.3, .75, y) * .8) : k; } });
  if (l < 2) {
    // the lines of the hours fan out from the root of the pin; three rings of the seasons cross them low in the bowl
    const on = (a, e) => { const d = [Math.sin(a) * Math.cos(e), -Math.sin(e), Math.cos(a) * Math.cos(e)]; return [0, 1, 2].map(k => c[k] + d[k] * (r - .004)); }, inside = p => p[1] * Math.cos(.5) + p[2] * Math.sin(.5) < 1.42;
    for (let k = 0; k < by(l, 11, 5); k++) { const h = (k / by(l, 10, 4) - .5) * 2.4, pts = []; for (let j = 0; j <= by(l, 5, 2); j++) { const g = lerp(.5, 2.55, j / by(l, 5, 2)), p = [Math.sin(h) * Math.sin(g) , -Math.cos(h) * Math.sin(g), Math.cos(g)], q = [p[0], p[1] * cs27 - p[2] * sn27, p[1] * sn27 + p[2] * cs27], e = [0, 1, 2].map(i => c[i] + q[i] * (r - .004)); if (inside(e)) pts.push([...e, .011]); } if (pts.length > 1) s.add(tube(pts, 3, { cap: false }), 'verdigris', { tint: [.95, .85, .7] }); }
    s.add(tube([[0, 1.36, -.72, .035], [0, 1.5, -.3, .026], [0, 1.52, .08, .012]], by(l, 6, 3)), 'verdigris', { tint: bronze({ seed: 3, size: .3, worn: .6, foot: 0 }) });
  }
  drift(s, -.2, .78, .8, .34, .16, l, 6);
  return done(s, l, .9);
});

/* ---------- an obelisk and the line its shadow lies on ---------- */
parts.dial_obelisk = levels(l => {
  const s = new Shape(), t = marble({ seed: 83, foot: .6, size: .7, rain: .7, tide: false }), H = 4.15, y0 = 1.24;
  s.add(l ? box(2.4, .3, 2.4) : cut(2.4, .3, 2.4, { bite: 1, seed: 3, bevel: .06 }), 'marble', { tint: t }); if (l < 2) s.add(l ? box(1.86, .26, 1.86) : cut(1.86, .26, 1.86, { bite: 1, seed: 6, bevel: .05 }), 'marble', { at: [0, .29, 0], tint: t });
  s.add(l ? box(1.36, .6, 1.36) : worn(1.36, .6, 1.36, { cell: .5, bite: .16, seed: 5, bevel: .03, size: .4 }), l > 1 ? 'marble' : 'glyph', { at: [0, l > 1 ? .4 : .54, 0], tint: t }); if (l < 2) s.add(l ? box(1.5, .13, 1.5) : cut(1.5, .13, 1.5, { bite: .6, seed: 7, bevel: .05 }), 'marble', { at: [0, 1.12, 0], tint: t });
  const k = y => lerp(1, .68, y / H), shaft = l ? box(1.02, H, 1.02, l > 1 ? 0 : .03) : split(box(1.02, H, 1.02, .05), .62);
  s.add(warp(shaft, (x, y, z) => { const e = Math.min(Math.abs(x), Math.abs(z)) / .51, c = l ? 0 : Math.max(0, noise(x * 2.1, y * 1.6, z * 2.1, 8) - .1) * smooth(.75, 1, e) * .24 * smooth(H, H - .7, y); return [x * k(y) * (1 - c), y, z * k(y) * (1 - c)]; }, 30), 'glyph', { at: [0, y0, 0], tint: t });
  const w = 1.02 * k(H) / 2; s.add(lathe(l ? [[w * 1.38, 0], [0, .62]] : [[w * 1.3, 0], [w * 1.42, .03], [w * 1.36, .07], [0, .66]], 4, { hard: 10 }), 'gold', { at: [0, y0 + H - .01, 0], rot: [0, Math.PI / 4, 0] });
  drift(s, .3, 1.2, 1.3, .6, .24, l, 5); drift(s, -1.2, .2, .5, .9, .2, l, 8);
  return done(s, l, 1.3);
});
// Four metres of paving with the noon line let into it, along z: the shadow of whatever stands north of it lies on the bronze.
parts.dial_line = levels(l => {
  const s = new Shape(), t = marble({ seed: 89, foot: .001, size: .5, tide: false }), r = rng(4);
  if (l > 1) { s.add(box(1.4, .045, 4), 'marble', { tint: [.93, .89, .81] }); s.add(tick(.12, 3.9, .008), 'verdigris', { at: [0, .045, 0] }); return s; }
  const n = by(l, 5, 2); for (let k = 0; k < n; k++) for (const f of sides) { const d = 4 / n, w = .7; if (l) s.add(box(w, .045, d), 'marble', { at: [f * w / 2, 0, (k + .5) * d - 2], tint: t }); else s.add(cut(w - .012, .045 + (r() - .5) * .016, d - .012, { under: false, bite: .16, seed: k * 2 + f, bevel: .008, jag: .012 }), 'marble', { at: [f * w / 2, 0, (k + .5) * d - 2], rot: [(r() - .5) * .008, 0, (r() - .5) * .01], tint: t }); }
  for (let k = 0; k < by(l, 5, 1); k++) { const torn = !l && k === 3; s.add(tick(.11, 4 / by(l, 5, 1) - .02, torn ? .003 : .012), torn ? 'marble' : 'verdigris', { at: [0, .046, (k + .5) * 4 / by(l, 5, 1) - 2], tint: torn ? [.4, .34, .28] : [1.1, .92, .74] }); }
  if (!l) { for (let k = 0; k < 16; k++) { const big = k % 4 === 0; for (const f of sides) if (r() > .12) s.add(tick(big ? .34 : .16, .025, .012), 'verdigris', { at: [f * (big ? .26 : .17), .047, k / 4 - 1.875], tint: [1.15, .9, .66] }); } for (const f of sides) s.add(lathe([[.09, 0], [.075, .014], [0, .02]], 8), 'verdigris', { at: [f * .52, .046, -1.875], tint: [1.2, .95, .7] }); }
  return s.shade({ reach: .3, dark: .5, rays: 24, bias: .004 });
});
/* ---------- a great disc of marble leaning on a wedge ---------- */
// Five metres across, tilted 27 degrees to who comes from the south; its blade lies along the axis of the sky. Split in two.
parts.dial_disc = levels(l => {
  const s = new Shape(), t = marble({ seed: 97, foot: .4, tide: false, size: .7, rain: .5 }), y0 = 1.42, th = .4, R = 2.5, q = new Shape(), prof = l > 1 ? [[0, 0], [R, 0], [R, th], [0, th]] : l ? [[0, 0], [R, 0], [R, th], [R - .3, th], [R - .32, th - .05], [0, th - .05]] : [[0, 0], [R - .12, 0], [R, .1], [R, th - .06], [R - .06, th], [R - .34, th], [R - .37, th - .05], [1.0, th - .05], [.98, th], [.86, th], [.84, th - .05], [0, th - .05]];
  const rim = m => l ? boxUV(m) : warp(boxUV(m), (x, y, z) => { const d = Math.hypot(x, z), a = Math.atan2(x, z), k = Math.max(0, noise(Math.sin(a) * 5, y * 2, Math.cos(a) * 5, 4) - .16) * smooth(R - .5, R, d); return [x * (1 - k * .2), y - k * .12, z * (1 - k * .2)]; }, 26);
  const pieces = [[.5, 3.62, [0, 0, 0], [0, 0, 0]], [4.12, 2.663, [.05, -.07, .03], [.035, 0, .03]]], g = by(l, 38, 16, 9);
  for (const [a, w, at, rot] of pieces) {
    const h = new Shape(); h.add(rim(sector(prof, Math.round(g * w / TAU), a, w)), 'marble', { tint: t });
    if (l < 2) for (let k = 0; k < by(l, 48, 12); k++) { const e = (k + .5) / by(l, 48, 12) * TAU, d = ((e - a) % TAU + TAU) % TAU; if (d > w - .05 || d < .05) continue; const long = l || k % 4 === 1, north = Math.abs(Math.abs(e - Math.PI) - Math.PI) < .1; if (!l && noise(k * .8, 3, 1, 5) > .42) continue; h.add(tick(long ? 1.05 : .34, long ? .06 : .035, .022), k % 12 === 1 ? 'gold' : 'verdigris', { at: [Math.sin(e) * (long ? 1.6 : 1.96), th - .052, Math.cos(e) * (long ? 1.6 : 1.96)], rot: [0, e - Math.PI / 2, 0], tint: north ? [1.3, 1, .7] : [1.05, .92, .74] }); if (!l && long) h.add(lathe([[.075, 0], [.06, .022], [0, .032]], 6), 'verdigris', { at: [Math.sin(e) * 2.31, th - .002, Math.cos(e) * 2.31], tint: [1.1, .92, .7] }); }
    q.join(h, { at, rot });
  }
  // the sun in its middle: gold, half of it torn off; and the blade
  if (l < 2) q.add(sector([[0, 0], [.8, 0], [.76, .06], [.4, .12], [0, .15]], by(l, 14, 7), 2.3, 4.4), 'gold', { at: [0, th - .06, 0] });
  q.add(l > 1 ? box(.1, .56, 2.1) : put(extrude([[-1.25, 0], [1.25, 0], [1.13, .1], [1.04, .3], [1.02, .56], [-1.02, .56], [-1.04, .3], [-1.13, .1]], .07, { holes: l ? [] : [[-.6, .16], [0, .2], [.6, .16]].map(([x, q]) => Array.from({ length: 9 }, (_, k) => [x + Math.cos(k / 9 * TAU) * q, .3 - Math.sin(k / 9 * TAU) * q])) }), { rot: [0, Math.PI / 2, 0] }), 'verdigris', { at: [0, th - .07, 0], tint: bronze({ seed: 9, worn: .5, foot: 0 }) });
  s.join(q, { at: [0, y0, 0], rot: [LAT, 0, 0] });
  // the wedge: stepped courses under its high side
  const course = (w, h, d, y, z, k) => s.add(l ? box(w, h, d) : cut(w, h, d, { bite: 1, seed: k, bevel: .05 }), 'marble', { at: [0, y, z], tint: t });
  if (l > 1) { course(3, 1.7, 1.4, 0, -.9, 1); course(3, .6, 2.4, 0, .5, 1); } else { course(3.7, .42, 3.9, 0, -.1, 1); course(3.2, .5, 2.7, .4, -.55, 2); course(2.8, .5, 1.75, .88, -.95, 3); course(2.4, .42, .95, 1.36, -1.32, 6); }
  drift(s, .2, 2, 1.7, .5, .3, l, 5); drift(s, -1.7, -1.6, .7, 1, .3, l, 6); rubble(s, [[2.1, -.04, 1.9, .24], [2.4, -.03, 1.3, .14]], l, 3, t);
  return done(s, l, 1.3);
});

/* ---------- half a sky sunk in the ground ---------- */
// After the Jai Prakash: a bowl of marble 6 m across behind a ring wall of 1 m, cut through from south to north by the way one
// walks in. Its eastern half has settled and split.
parts.dial_bowl = levels(l => {
  const s = new Shape(), t = marble({ seed: 101, foot: .3, tide: false, size: .7, rain: .55 }), inner = l > 1 ? [[2.62, .98], [1.9, .42], [.6, .03]] : l ? [[2.66, .97], [2.3, .68], [1.75, .32], [.6, .03]] : [[2.66, .97], [2.45, .78], [2.15, .55], [1.8, .34], [1.4, .17], [1, .07], [.6, .02]];
  const prof = [[.6, 0], [3, 0], ...(l > 1 ? [[3, 1]] : [[3, .16], [2.93, .2], [2.93, .8], [3.05, .84], [3.05, 1]]), [2.7, 1], ...inner];
  const n = by(l, 9, 4, 3), gap = .86;
  for (const f of sides) {
    const h = new Shape(); for (let k = 0; k < n; k++) {
      const w = (Math.PI - .52) / n, a = (f > 0 ? .26 : Math.PI + .26) + k * w, lost = !l && f < 0 && k === 6, sunk = l ? 0 : noise(k * 1.3, f, 1, 5) * .035, open = l ? 0 : .012, tone = 1 + noise(k * 2.7, f * 3, 0, 9) * .16;
      let m = sector(lost ? prof.map(([r, y]) => [r, Math.min(y, .42 + (r - 2) * .08)]) : prof, by(l, 2, 1, 1), a + open, w - 2 * open); m = warp(m, (x, y, z) => { const e = Math.abs(x) < gap && Math.abs(z) > .5 ? gap * f : x, b = l ? 0 : Math.max(0, noise(x * 2.4, y * 3, z * 2.4, 6) - .3) * smooth(.8, 1, y); return [e, y + (y > .02 ? sunk : 0) - b * .3, z]; }, 26);
      h.add(m, 'marble', { tint: (...p) => mul3(t(...p), tone) });
    }
    if (l < 2) for (let k = 1; k < by(l, 9, 4) * 2; k++) { const a = (f > 0 ? .26 : Math.PI + .26) + k * (Math.PI - .52) / (by(l, 9, 4) * 2), big = k % 2 === 0; if (l && !big || !l && noise(k, f, 3, 6) > .45) continue; const pts = [[2.62, .95], [2.3, .67], [1.8, .345], ...(big ? [[1.3, .145]] : [])].map(([r, y]) => [Math.sin(a) * r, y + .006, Math.cos(a) * r, .014]); if (!l) h.add(tube(pts, 3, { cap: false }), 'verdigris', { tint: [1, .86, .7] }); h.add(tick(.2, .05, .02), big ? 'gold' : 'verdigris', { at: [Math.sin(a) * 2.88, 1.0, Math.cos(a) * 2.88], rot: [0, a - Math.PI / 2, 0], tint: [1.15, .95, .75] }); }
    s.join(h, f > 0 ? { at: [.06, -.06, 0], rot: [0, .02, -.035] } : { at: [0, 0, 0] });
  }
  if (l < 2) s.add(lathe([[.5, 0], [.46, .05], [.2, .09], [0, .1]], by(l, 14, 7)), 'gold', { at: [.02, 0, 0] });
  drift(s, .1, .1, 1.1, 1.4, .06, l, 4); drift(s, 1.6, 2.7, 1.3, .5, .3, l, 5); drift(s, -2, 2.4, 1.2, .5, .34, l, 9); drift(s, -1.9, -.4, .7, .9, .5, l, 7); rubble(s, [[-3.3, -.03, 1.1, .34], [-3.6, -.03, .5, .2], [-2.4, .3, 1, .3]], l, 5, t);
  return done(bury(s), l, 1.2);
});

/* ---------- gnomon walls ---------- */
// The great sundial's younger brothers, 23.4 m long and 12 m high at their northern end; the second is broken off at half its height.
const LESSER = { L: 23.4, T: 2.2, stair: .52, f0: .7, flat: 1.7, course: .78, len: 1.5, cope: .2, ticks: .7, calm: 5 };
parts.dial_wall = levels(l => {
  const { s, top, tint, foot, h } = gnomon(l, { ...LESSER, seed: 107, arches: [{ u: -2.6, w: 1.25, y0: 0, spring: 1.9, k: 1.2 }, { u: 2.2, w: 1.55, y0: 0, spring: 3.1, k: 1.2 }, { u: 8, w: 1.45, y0: 0, spring: 4.2, k: 1.25 }, { u: 8, w: .8, y0: 7, spring: 8.1, k: 1.25 }], lostCope: [[-1, 1.5, 3.4], [1, -7.6, -5.8]], cracks: [{ side: 1, w: .04, pts: [[-8.4, .2], [-7, 1.2], [-6.2, 2.4]] }, { side: -1, w: .05, pts: [[5, .4], [4.4, 3], [5.4, 5.8], [5.2, 8]] }] });
  // at its head a wheel of bronze as wide as the wall: the sun it was built for
  const z = -(23.4 / 2 - .85), y = top; s.add(l ? box(2.5, .34, 2) : cut(2.5, .34, 2.1, { bite: 1, seed: 4, bevel: .07 }), 'marble', { at: [0, y - .02, z], tint });
  s.add(l > 1 ? cylinder(.75, .2, 7) : lathe([[0, 0], [.74, 0], [.8, .05], [.74, .16], [.5, .2], [.44, .26], [0, .32]], by(l, 18, 9), { hard: 30 }), 'gold', { at: [0, y + 1.06, z - .05], rot: [Math.PI / 2, 0, 0] });
  if (!l) for (let k = 0; k < 11; k++) { const a = (k + .5) / 11 * TAU; if (k === 7) continue; s.add(extrude([[-.09, 0], [.09, 0], [0, k % 2 ? .24 : .36]], .06), 'gold', { at: [Math.sin(a) * .74, y + 1.06 + Math.cos(a) * .74, z + .02], rot: [0, 0, -a] }); }
  for (const f of sides) { const w = [f * .95, 0, -foot + .05]; s.add(l ? box(.9, 1.15, .9) : cut(.9, 1.15, .9, { bite: 1, seed: 6 + f, bevel: .06 }), 'marble', { at: w, tint }); if (l < 2) { s.add(box(1.06, .16, 1.06, l ? 0 : .03), 'marble', { at: w, tint }); s.add(lathe([[.3, 0], [.28, .1], [.16, .24], [0, .28]], by(l, 10, 6)), 'verdigris', { at: [w[0], 1.13, w[2]] }); } }
  const gaps = [[-10.9, -4.2], [-1.1, .3], [4, 6.2], [9.8, 11.8]]; if (l < 2) for (const f of sides) for (const [a, b] of gaps) { const n = Math.max(1, Math.round((b - a) / by(l, 1.4, 9))), w = (b - a) / n; for (let k = 0; k < n; k++) { if (!l && noise(k + a, f, 1, 3) > .4) continue; s.add(l ? box(.26, .42, w) : cut(.28, .42, w - .025, { under: false, bite: .35, seed: k * 7 + a, bevel: .06 }), 'marble', { at: [f * (h + .09), 0, -(a + (k + .5) * w)], tint }); } }
  drift(s, 1.5, 7.6, 1, 2.2, .4, l, 2); drift(s, -1.6, 6.4, 1, 1.8, .45, l, 3); drift(s, 1.5, -5.2, .8, 1.2, .35, l, 4); drift(s, -1.4, -10.4, .8, 1.2, .3, l, 6); rubble(s, [[2.3, -.08, 6.2, .5], [2.8, -.04, 7, .28], [-2.2, -.06, -2.6, .55]], l, 9, tint);
  return bake(s, { reach: 2.2, dark: .4, rays: by(l, 40, 32, 24), bias: .025 });
});
parts.dial_wall_broken = levels(l => {
  const mid = 4.3, { s, tint, foot, h } = gnomon(l, { ...LESSER, seed: 113, arches: [{ u: -2.6, w: 1.25, y0: 0, spring: 1.9, k: 1.2 }], end: { u: .6, lean: 2.2, rag: 1.5, seed: 3 }, lostCope: [[1, -4.6, -2.9], [-1, -.6, 4]], cracks: [{ side: 1, w: .06, pts: [[-1.6, 3.9], [-1.1, 4.4], [-.8, 5]] }, { side: -1, w: .04, pts: [[-6.6, .1], [-6, 1.2], [-5.4, 2.6]] }] });
  for (const f of sides) { if (f < 0) continue; s.add(l ? box(.9, 1.15, .9) : cut(.9, 1.15, .9, { bite: 1, seed: 16 + f, bevel: .06 }), 'marble', { at: [f * .95, 0, -foot + .05], tint }); }
  // what fell lies on to the north of it, a length of the parapet whole
  if (l < 2) { const p = new Shape(); p.add(l ? box(.72, .9, 2.6) : worn(.72, .9, 2.6, { cell: .7, bite: .3, seed: 6, bevel: .03 }), 'marble', { tint }); p.add(l ? box(.8, .2, 2.5) : cut(.8, .2, 2.5, { bite: 1, seed: 8 }), 'marble', { at: [0, .9, 0], tint }); p.add(tick(.2, 2.4, .02), 'verdigris', { at: [.2, 1.1, 0] }); s.join(p, { at: [1.5, .28, -4.7], rot: [.12, .5, 1.25] }); }
  rubble(s, [[-.6, -.2, -4.6, 1.1], [.5, -.15, -5.8, .8], [-1.4, -.1, -5.6, .6], [2.2, -.08, -2.9, .55], [-1.9, -.05, -3.4, .4], [.2, -.05, -7, .42], [1.3, -.04, -7.4, .28], [2.9, -.04, -4.2, .3]], l, 5, tint);
  if (l > 1) s.add(box(2.4, .7, 2.6), 'marble', { at: [0, 0, -4.7], tint: IVORY });
  drift(s, 1.5, 7.2, 1, 2.4, .45, l, 2); drift(s, -1.6, 8, 1, 2, .4, l, 3); drift(s, -.4, -4.4, 1.7, 1.6, .3, l, 4);
  const out = new Shape(); out.join(s, { at: [0, 0, -mid + 1.2] }); return bake(bury(out), { reach: 2.2, dark: .4, rays: by(l, 40, 32, 24), bias: .025 });
});

/* ---------- the open round building of radiating slabs ---------- */
// A sixth of a ring after the Rama Yantra: a curved wall with two tall openings, and inside it wedges of marble at the height of
// the hip, graven with degrees, all pointing at the middle: one before the pier between the openings, one before the left joint.
// The ring's middle lies 4.6 m behind this piece's middle (toward -z); the wall is the front.
const FAR = 4.6, DRUM = 6.7;
parts.dial_slabs = levels(l => {
  const s = new Shape(), t = marble({ seed: 127, foot: .5, tide: false, size: .8, rain: .6 }), q = new Shape(), T = .62, H = 5.4, half = DRUM * 30 * RAD, map = (u, y, d) => [Math.sin(u / DRUM) * (DRUM + d), y, Math.cos(u / DRUM) * (DRUM + d)];
  const holes = sides.map(f => ({ u: f * DRUM * 15 * RAD, w: 1.02, y0: 0, spring: 2.75, k: 1.25 })), rows = beds(0, H, by(l, .72, 2, 3), [holes[0].spring, crown(holes[0], by(l, .2, .16, 0))]), o = { rows, from: () => -half, to: () => half, holes, len: by(l, 1.05, 2.4, 9), breaks: l > 1 ? [-2.6, 0, 2.6] : l ? [0] : [], relief: l ? 0 : .026, gap: .028, grow: by(l, .2, .16, 0), vary: by(l, .08, .05, .02) };
  q.add(bent(ashlar({ ...o, seed: 5, lost: l ? 0 : .02 }), (u, y, d) => map(u, y, T / 2 + d)), 'marble', { tint: t }); q.add(flip(bent(ashlar({ ...o, seed: 8 }), (u, y, d) => map(u, y, -T / 2 - d))), 'marble', { tint: t });
  if (l < 2) q.add(core((u, y) => map(u, y, 0), { from: o.from, to: o.to, holes, H, cell: by(l, 1.2, 2.4) }), 'marble');
  for (const [k, v] of holes.entries()) q.add(bent(surround(v, l > 1 ? [[0, 0], [0, -T]] : l ? [[.28, 0], [.28, .08], [-.05, .08], [-.05, -T - .08], [.28, -T - .08], [.28, -T]] : [[.3, 0], [.3, .09], [.05, .09], [-.05, 0], [-.05, -T], [.05, -T - .09], [.3, -T - .09], [.3, -T]], by(l, 8, 4, 2), { seed: 9 + k, jambs: by(l, 3, 1, 1) }), (u, y, d) => map(u, y, T / 2 + d), 20), 'marble', { tint: t });
  const n = by(l, 6, 3, 2); for (let k = 0; k < n; k++) { const a = lerp(-30, 30, (k + .5) / n) * RAD, w = 2 * (DRUM + .4) * Math.tan(30 / n * RAD); if (l < 2 && k !== n - 1) q.add(l ? box(w, .36, 1.05) : cut(w - .03, .36, 1.05, { bite: .4, seed: k * 3, bevel: .07 }), 'marble', { at: [Math.sin(a) * DRUM, H, Math.cos(a) * DRUM], rot: [0, a, 0], tint: t }); q.add(box(w, .16, .8), 'marble', { at: [Math.sin(a) * DRUM, H - .1, Math.cos(a) * DRUM], rot: [0, a, 0], tint: t }); }
  for (const f of sides) { const e = blank(), u = f * half; quad(e, [map(u, 0, T / 2), map(u, 0, -T / 2), map(u, H, -T / 2), map(u, H, T / 2)], [.9, .88, .84]); q.add(normals(f > 0 ? e : flip(e)), 'marble', { tint: t }); }
  for (const [i, a] of [0, -30].entries()) {
    const h = new Shape(), g = 7.5 * RAD, w0 = 2 * Math.tan(g), w1 = 6 * Math.tan(g), broke = i > 0, top = 1.0;
    h.add(put(l > 1 ? extrude([[-w0, 2], [w0, 2], [w1, 6], [-w1, 6]], .2) : extrude(broke ? [[-w0 * 1.5, 2.9], [-.12, 3.1], [.1, 2.8], [.42, 3.25], [w1, 6], [-w1, 6]] : [[-w0, 2], [w0, 2], [w1, 6], [-w1, 6]], .2, { bevel: l ? 0 : .025 }), { rot: [Math.PI / 2, 0, 0] }), 'marble', { at: [0, top, 0], tint: t });
    for (const z of broke ? [3.7, 5.3] : [2.6, 5]) { const w = z * Math.tan(g) * 1.5; h.add(l ? box(w, .92, .3) : cut(w, .92, .32, { under: false, bite: .6, seed: z * 9, bevel: .03 }), 'marble', { at: [0, 0, z], tint: t }); }
    if (!l) {
      for (let k = 0; k < 12; k++) { const z = 3.45 + k * .2, w = z * Math.tan(g), big = k % 5 === 0; h.add(tick(big ? w * 1.5 : .22, big ? .04 : .024, .014), 'verdigris', { at: [big ? 0 : -w + .2, top + .1, z], tint: [1.2, .95, .7] }); }
      for (let k = 0; k < 2 + i; k++) h.add(lathe([[.05, 0], [.04, .015], [0, .02]], 6), 'verdigris', { at: [.14, top + .1, 5.2 + k * .16] });
      if (broke) h.add(put(extrude([[-.2, 0], [.22, .1], [.3, 1], [-.32, 1.1]], .2, { bevel: .025 }), { rot: [Math.PI / 2 - .5, .3, 0] }), 'marble', { at: [.05, .42, 2.3], tint: t });
      // the upright scale on the inner face of the pier
      h.add(box(.16, 3.5, .03), 'verdigris', { at: [0, 1.15, DRUM - T / 2 - .06], tint: bronze({ seed: 5, foot: 0 }) }); for (let k = 0; k < 17; k++) h.add(box(k % 4 ? .13 : .36, .03, .05), 'verdigris', { at: [k % 4 ? .1 : 0, 1.25 + k * .2, DRUM - T / 2 - .08], tint: [1.2, .95, .68] });
    }
    q.join(h, { rot: [0, a * RAD, 0] });
  }
  s.join(q, { at: [0, 0, -FAR] });
  if (l < 2) { s.add(l ? box(1.2, .36, 1) : cut(1.2, .36, 1, { bite: 1, seed: 6, bevel: .06 }), 'marble', { at: [2.6, .05, 2.6], rot: [.2, .9, .1], tint: t }); drift(s, 0, 2.7, 1.2, .5, .3, l, 5); drift(s, -3.2, 1.6, 1, .6, .26, l, 6); } rubble(s, [[2.2, -.03, 3, .22], [3.4, -.03, 2.1, .16]], l, 8, t);
  return done(s, l, 1.5, .62);
});

/* ================================================================ bronze */
/* ---------- an armillary sphere ---------- */
// Rings for the meridian, the equator, one tropic and the ecliptic, round a small golden sun. Not one of them lies level, no
// two are square to each other seen from where a man stands, and no rod runs through: a wheel with a cross in it must not come of it.
parts.dial_armillary = levels(l => {
  const s = new Shape(), t = small(131, .35), b = k => bronze({ seed: k, worn: .42, size: .8, foot: 0 }), C = [0, 2.2, 0], seg = by(l, 32, 16, 9), TO = -(Math.PI / 2 - LAT);
  const ring = (r, w, th, rot, k, from = 0, sweep = TAU, layer = 'verdigris') => s.add(l > 1 ? put(merge(lathe([[r, 0], [r, w]], seg, { from, sweep }), flip(lathe([[r, 0], [r, w]], seg, { from, sweep }))), { at: [0, -w / 2, 0] }) : hoop(r, w, th, Math.max(3, Math.round(seg * sweep / TAU)), from, sweep), layer, { at: C, rot, tint: b(k) });
  ring(1.24, .13, .07, [0, .16, Math.PI / 2], 3); ring(1.13, .22, .035, [TO, 0, 0], 5, .5, TAU - .75); ring(1.0, .07, .03, [TO, 0, 0], 6);
  s.join((() => { const q = new Shape(); q.add(l > 1 ? put(merge(lathe([[1.06, 0], [1.06, .2]], seg), flip(lathe([[1.06, 0], [1.06, .2]], seg))), { at: [0, -.1, 0] }) : hoop(1.06, .2, .03, seg), 'gold', { rot: [.36, .5, .2] }); return q; })(), { at: C, rot: [TO, 0, 0] });
  if (!l) for (let k = 0; k < 36; k++) { const a = k * 10 * RAD + .12, m = tick(k % 3 ? .06 : .12, .02, .014); if (k % 7 !== 3) s.add(put(m, { rot: [Math.PI / 2, 0, 0], at: [0, 0, 1.31] }), 'verdigris', { at: [C[0] + 0, C[1], C[2]], rot: [a, .16 + Math.PI / 2 * 0, 0], tint: [1.4, 1.02, .66] }); }
  // pins at the two poles outside the rings, and the small sun on a thread of bronze from the lower one
  for (const f of sides) s.add(tube([[0, C[1] + POLE[1] * f * 1.22, POLE[2] * f * 1.22, .05], [0, C[1] + POLE[1] * f * 1.52, POLE[2] * f * 1.52, .012]], by(l, 6, 4, 3)), 'verdigris', { tint: [1.2, .92, .65] });
  s.add(tube([[0, C[1] - POLE[1] * 1.22, -POLE[2] * 1.22, .022], [0, C[1] - .3, .35, .017], [0, C[1], 0, .017]], by(l, 5, 3, 3), { cap: false }), 'verdigris'); s.add(lathe([[0, -.2], [.12, -.16], [.2, 0], [.12, .16], [0, .2]], by(l, 12, 7, 5), { hard: 60 }), 'gold', { at: C });
  // three uneven arms bear it, rising like stems out of the marble
  for (const [a, r1, y1] of [[.25, 1.1, 1.45], [2.45, .92, 1.27], [4.2, 1.02, 1.36]]) { const c = Math.sin(a), e = Math.cos(a), line = [[.2, .86, .07], [.52, .9, .075], [.72, 1.06, .062], [.62, 1.22, .052], [.78, 1.36 - (1.45 - y1), .046], [r1, y1 + .05, .036]]; s.add(tube((l > 1 ? [line[0], line[2], line[5]] : l ? line.filter((p, k) => k !== 1 && k !== 3) : line).map(([r, y, w]) => [c * r, y, e * r, w]), by(l, 6, 4, 3)), 'verdigris', { tint: b(9) }); if (!l) s.add(lathe([[0, -.07], [.075, 0], [0, .07]], 7), 'verdigris', { at: [c * .57, 1.12, e * .57], tint: [1.25, .95, .66] }); }
  s.add(l ? box(1.8, .2, 1.8) : cut(1.8, .2, 1.8, { bite: 1, seed: 3, bevel: .05 }), 'marble', { tint: t }); s.add(lathe(l > 1 ? [[.7, .15], [.5, .5], [.56, .9], [0, .9]] : l ? [[.72, .18], [.7, .32], [.48, .42], [.45, .68], [.62, .8], [.6, .9], [0, .9]] : [[.74, .19], [.76, .26], [.72, .33], [.56, .38], [.48, .46], [.45, .56], [.46, .66], [.54, .72], [.64, .78], [.65, .86], [.6, .9], [.3, .92], [0, .92]], by(l, 18, 9, 6), { hard: 34 }), 'marble', { tint: t });
  drift(s, .3, .8, 1, .5, .22, l, 5); if (l < 2) s.add(put(hoop(.86, .1, .03, by(l, 10, 5), 0, 2.4), { rot: [.24, .4, .1] }), 'verdigris', { at: [.35, .1, .75], tint: b(4) });
  return done(bury(s), l, 1.1);
});

/* ---------- a giant astrolabe against a stump of wall ---------- */
parts.dial_astrolabe = levels(l => {
  const s = new Shape(), t = marble({ seed: 137, foot: .5, tide: false, size: .8 }), q = new Shape(), R = 2, seg = by(l, 40, 18, 10), b = bronze({ seed: 4, worn: .35, foot: 0, size: 1.4 }), P = put;
  // the wall: courses torn at both ends
  const rows = by(l, [[-1.75, 1.7, 0, .62], [-1.62, 1.78, .62, 1.2], [-1.7, 1.42, 1.2, 1.8], [-1.35, 1.5, 1.8, 2.35], [-1.22, .84, 2.35, 2.9], [-.5, .62, 2.9, 3.3]], [[-1.7, 1.72, 0, 1.2], [-1.55, 1.45, 1.2, 2.35], [-1.1, .8, 2.35, 3.1]], [[-1.7, 1.72, 0, 1.6], [-1.3, 1.2, 1.6, 3]]);
  for (const [k, [x0, x1, y0, y1]] of rows.entries()) { if (l) { s.add(box(x1 - x0, y1 - y0, .72), 'marble', { at: [(x0 + x1) / 2, y0, -.72], tint: t }); continue; } const n = Math.max(1, Math.round((x1 - x0) / 1.05)), off = (k % 2) * .3; let x = x0; for (let j = 0; j < n; j++) { const e = j === n - 1 ? x1 : x0 + (j + 1) * (x1 - x0) / n + (off - .15) * .8; s.add(cut(e - x - .02, y1 - y0 - .015, .72 + noise(k, j, 1, 3) * .1, { bite: .35, seed: k * 5 + j, bevel: .035 }), 'marble', { at: [(x + e) / 2, y0, -.72 + noise(j, k, 2, 3) * .05], tint: t }); x = e; } }
  // the disc, made lying on its back, then stood up: +y is its face
  q.add(boxUV(lathe(l > 1 ? [[0, 0], [R, 0], [R, .14], [0, .1]] : [[0, 0], [R - .05, 0], [R, .05], [R, .15], [R - .04, .18], [R - .3, .18], [R - .33, .11], [0, .11]], seg, { hard: 30 })), 'verdigris', { tint: (x, y, z, nx, ny, nz) => mul3(b(x, y, z, nx, ny, nz), ny < -.5 ? 2.4 : 1) });     // (its back sees next to no sky)
  if (l < 2) {
    // the net of the stars: circles that do not share a middle, and tongues of flame that each point at a star
    const flat = (r, w, at, k, layer = 'verdigris', from = 0, sweep = TAU) => q.add(lathe([[r + w, 0], [r + w, .035], [r, .035], [r, 0]], by(l, 26, 12), { from, sweep, hard: 30 }), layer, { at: [at[0], .11, at[1]], tint: k });
    flat(1.0, .1, [.06, -.52], [1.25, .96, .7], 'gold'); flat(1.46, .07, [0, 0], [1.2, .95, .72]); flat(.6, .055, [-.1, .18], [1.15, .92, .72]); if (!l) flat(.3, .05, [.7, .62], [1.1, .92, .74]);
    if (!l) { for (const [x, z, a, k] of [[-1.1, .3, 1.2, 1], [-.8, .9, 2.3, .8], [.95, -.1, -1, .9], [.2, 1.1, 2.9, 1.1], [1.1, .75, .4, .8], [-.55, -.35, .2, .7], [.4, .35, -2.2, .8]]) q.add(P(extrude([[-.05, 0], [.06, 0], [.12, .14], [.05, .3], [.09, .44], [0, .56], [-.02, .4], [-.08, .26]], .03), { rot: [-Math.PI / 2, 0, 0], scale: k }), 'verdigris', { at: [x, .13, z], rot: [0, a, 0], tint: [1.3, .98, .68] }); }
    if (!l) for (let k = 0; k < 72; k++) { const a = k * 5 * RAD, big = k % 6 === 0; if (noise(k * .6, 1, 1, 8) > .52) continue; q.add(tick(big ? .26 : .13, big ? .04 : .02, .02), 'verdigris', { at: [Math.sin(a) * 1.83, .175, Math.cos(a) * 1.83], rot: [0, a - Math.PI / 2, 0], tint: [1.35, 1.02, .68] }); }
    q.add(P(extrude([[-1.9, 0], [-1.6, -.05], [-.2, -.1], [.2, -.1], [1.7, -.04], [1.92, 0], [1.6, .05], [.16, .12], [-.16, .12], [-1.66, .05]], .05), { rot: [-Math.PI / 2, 0, 0] }), 'verdigris', { at: [0, .19, 0], rot: [0, .72, 0], tint: [1.25, .95, .64] });
    q.add(lathe([[.17, 0], [.17, .1], [.1, .16], [0, .2]], by(l, 10, 6)), 'gold', { at: [0, .16, 0] });
    // the throne and the ring it once hung from
    q.add(P(extrude([[-.5, 0], [.5, 0], [.3, .16], [.34, .3], [.12, .34], [0, .5], [-.12, .34], [-.34, .3], [-.3, .16]], .14), { rot: [-Math.PI / 2, 0, 0] }), 'verdigris', { at: [0, .09, -R + .03], tint: b }); q.add(P(hoop(.17, .05, .045, by(l, 12, 6)), { rot: [.4, 0, .1] }), 'verdigris', { at: [.02, .12, -R - .52], tint: b });
  }
  s.join(q, { at: [.12, R * Math.cos(.24) - .22, .32], rot: [Math.PI / 2 - .24, -.12, 0] });
  drift(s, .3, 1.0, 1.7, .55, .34, l, 5); drift(s, -1.7, -.3, .5, .8, .3, l, 8); rubble(s, [[2.05, -.05, -.5, .42], [2.3, -.04, .2, .26], [-2, -.04, .3, .2]], l, 7, t);
  return done(bury(s), l, 1.3);
});

/* ---------- a quadrant with its sighting arm ---------- */
parts.dial_quadrant = levels(l => {
  const s = new Shape(), t = small(139, .35), C = [-1.05, 3.0, 0], R = 2.35, b = bronze({ seed: 6, worn: .4, foot: 0 }), at = (a, r) => [C[0] + Math.sin(a) * r, C[1] - Math.cos(a) * r], n = by(l, 14, 7, 4);
  // the limb: a quarter of a ring standing upright, east and west, from straight below its middle to level with it
  const strip = (r0, r1, a0, a1, th, k, z = 0, layer = 'verdigris', tone = b) => { const o = []; for (let j = 0; j <= k; j++) o.push(at(lerp(a0, a1, j / k), r1)); for (let j = k; j >= 0; j--) o.push(at(lerp(a0, a1, j / k), r0)); s.add(extrude(o, th), layer, { at: [0, 0, z], tint: tone }); };
  strip(R - .26, R, -.03, Math.PI / 2 + .03, .1, n); if (l < 2) { strip(R - .2, R - .05, .02, Math.PI / 2 - .02, .03, n, .06, 'gold', [1, 1, 1]); strip(R * .5, R * .5 + .07, 0, Math.PI / 2, .05, by(l, 9, 4)); }
  if (!l) for (let k = 0; k <= 45; k++) { const a = k * 2 * RAD, big = k % 5 === 0, p = at(a, R - (big ? .12 : .08)); if (noise(k * .5, 2, 1, 4) < .5) s.add(box(.018, big ? .24 : .13, .02), 'verdigris', { at: [p[0], p[1], .075], rot: [0, 0, a], tint: [1.3, 1, .68] }); }
  const bar = (p, q, w, th, z = 0, tone = b) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); s.add(put(box(w, L, th), { rot: [0, 0, -Math.atan2(dx, dy)], at: [p[0], p[1], z] }), 'verdigris', { tint: tone }); };
  bar(at(0, R), at(0, -.1), .13, .11); bar(C, at(Math.PI / 2, R), .11, .09);
  // the arm, turned to the one height the sun has kept since that day: 21 degrees over the horizon
  const arm = Math.PI / 2 - 21 * RAD; bar(at(arm, -.45), at(arm, R + .22), .1, .05, .13, [1.25, .96, .68]); if (l < 2) { for (const r of [.35, R - .3]) { const p = at(arm, r); s.add(put(box(.2, .2, .05), { at: [0, -.1, 0] }), 'verdigris', { at: [p[0], p[1], .2], rot: [0, 0, arm], tint: [1.2, .95, .7] }); } s.add(lathe([[.2, 0], [.18, .08], [.08, .12], [0, .16]], by(l, 12, 6)), 'gold', { at: [C[0], C[1], .13], rot: [Math.PI / 2, 0, 0] }); }
  // it is carried by a post under its middle and a curled bracket under its limb
  const p = at(.95, R); s.add(tube([[-.5, .62, 0, .07], [.1, .66, 0, .075], [.62, .84, 0, .065], [.74, 1.14, 0, .055], [p[0], p[1] - .02, 0, .045]].filter((q, k) => l < 2 || k !== 1 && k !== 3), by(l, 6, 4, 3)), 'verdigris', { tint: b });
  s.add(l ? box(2.9, .24, 1.15) : cut(2.9, .24, 1.15, { bite: 1, seed: 5, bevel: .05 }), 'marble', { at: [-.05, 0, 0], tint: t }); s.add(l ? box(2.0, .42, .7) : cut(2.0, .42, .72, { bite: 1, seed: 8, bevel: .05 }), 'marble', { at: [-.3, .23, 0], tint: t });
  drift(s, .4, .55, 1.2, .4, .2, l, 5);
  return done(s, l, 1);
});

/* ---------- small bronze: a gear, a pointer, an arm of an orrery ---------- */
parts.dial_gear = levels(l => {
  const s = new Shape(), n = by(l, 26, 13, 9), R = 1.1, o = [], b = bronze({ seed: 8, worn: .5, foot: .15 }), q = new Shape();
  for (let k = 0; k < n; k++) { const gone = !l && (k === 4 || k === 5); for (const [e, r] of l > 1 ? [[0, R]] : [[-.27, R - .13], [-.15, R], [.15, R], [.27, R - .13]]) { const a = (k + e) / n * TAU; o.push([Math.cos(a) * (gone ? R - .14 : r), Math.sin(a) * (gone ? R - .14 : r)]); } }
  const inner = Array.from({ length: by(l, 20, 10, 7) }, (_, k, a) => k).map((k, j, a) => { const g = -k / a.length * TAU; return [Math.cos(g) * .8, Math.sin(g) * .8]; });
  q.add(extrude(o, .16, { holes: [inner] }), 'verdigris', { tint: b }); if (l < 2) q.add(hoopFlat(.8, .9, .24, by(l, 22, 10)), 'verdigris', { tint: b });
  for (const a of l > 1 ? [.6, 2.0, 3.3, 5.6] : [.45, 1.62, 2.7, 4.95]) q.add(put(box(.13, .7, .09), { at: [0, .14, 0] }), 'verdigris', { rot: [0, 0, a], tint: b });       // five there were, 72 degrees apart or nearly; one has gone
  q.add(put(cylinder(.21, .32, by(l, 12, 7, 5)), { at: [0, -.16, 0], rot: [Math.PI / 2, 0, 0] }), 'verdigris', { at: [0, 0, -.0], tint: b }); if (!l) q.add(put(cylinder(.09, .38, 7), { rot: [Math.PI / 2, 0, 0], at: [0, 0, -.19] }), 'gold');
  s.join(q, { at: [0, .28, .02], rot: [-.3, .22, .1] }); drift(s, .2, .42, .95, .42, .26, l, 5); drift(s, -.3, -.4, .9, .4, .2, l, 7);
  return done(bury(s), l, .8);
});
parts.dial_pointer = levels(l => {
  const s = new Shape(), t = small(149, .3), b = bronze({ seed: 9, worn: .5, foot: .1 }), q = new Shape(), circle = (x, y, r, n) => Array.from({ length: n }, (_, k) => [x + Math.cos(-k / n * TAU) * r, y + Math.sin(-k / n * TAU) * r]);
  // made flat, its point toward +y; then laid along the axis of the sky, point to the north
  const o = [[-.09, .5], [-.12, 1.6], [-.2, 2.3], [-.34, 2.62], [-.16, 2.9], [-.11, 3.6], [-.24, 4.02], [-.1, 4.2], [0, 5], [.1, 4.2], [.24, 4.02], [.11, 3.6], [.16, 2.9], [.34, 2.62], [.2, 2.3], [.12, 1.6], [.09, .5]].reverse(), disc = Array.from({ length: by(l, 18, 10, 6) }, (_, k) => k);
  q.add(extrude(l > 1 ? [[.1, .5], [.3, 2.62], [0, 5], [-.3, 2.62], [-.1, .5]] : o, .09, { holes: l ? [] : [circle(0, 2.6, .13, 9)], bevel: l ? 0 : .02 }), 'verdigris', { tint: b });
  q.add(extrude(disc.map(k => [Math.cos(k / disc.length * TAU) * .46, .1 + Math.sin(k / disc.length * TAU) * .46]), .1, { holes: l ? [] : [circle(0, .1, .27, 12)] }), l ? 'verdigris' : 'gold'); if (!l) for (let k = 0; k < 9; k++) { const a = (k + .5) / 9 * TAU; if (Math.abs(a - Math.PI) < .3) continue; q.add(extrude([[-.06, 0], [.06, 0], [0, .2]], .07), 'gold', { at: [Math.sin(-a + Math.PI) * .44, .1 + Math.cos(-a + Math.PI) * .44, 0], rot: [0, 0, a - Math.PI] }); }
  s.join(q, { at: [0, .42, 2.0], rot: [-(Math.PI / 2 - LAT), 0, .0] });
  // it rests in a notched block, its tail in a smaller one
  s.add(l ? box(1.3, .3, 1.1) : cut(1.3, .3, 1.1, { bite: 1, seed: 4, bevel: .04 }), 'marble', { at: [0, 0, .28], tint: t }); for (const f of l > 1 ? [0] : sides) s.add(l > 1 ? box(.7, 1.0, .6) : l ? box(.24, 1.15, .6) : cut(.26, 1.2, .62, { bite: 1, seed: 9 + f, bevel: .04 }), 'marble', { at: [f * .29, .26, .28], tint: t }); if (l < 2) s.add(l ? box(.4, .8, .56) : cut(.4, .8, .56, { seed: 3 }), 'marble', { at: [0, .26, .28], tint: t });
  s.add(l ? box(1.1, .26, 1) : cut(1.1, .26, 1, { bite: 1, seed: 7, bevel: .05 }), 'marble', { at: [0, -.04, 2.05], tint: t });
  drift(s, .2, 2.4, .9, .5, .16, l, 5); drift(s, -.5, .7, .6, .5, .2, l, 6);
  const out = new Shape(); out.join(s, { at: [0, 0, -.05] }); return done(bury(out), l, .9);
});
// A post of bronze that grows into a bent arm with a world at its end and a small moon beside it. A lamp could hang there; none does.
parts.dial_orrery = levels(l => {
  const s = new Shape(), t = small(151, .25), b = bronze({ seed: 11, worn: .45, foot: 0 }), end = [1.12, 2.42, .1];
  const arm = [[-.42, .5, 0, .085], [-.44, 1.2, 0, .066], [-.4, 1.8, 0, .06], [-.2, 2.3, .03, .054], [.2, 2.52, .05, .05], [.7, 2.36, .08, .044], [1.0, 1.98, .1, .038], [end[0], end[1] - .52, end[2], .034]];
  s.add(tube(l > 1 ? [arm[0], arm[2], arm[4], arm[7]] : l ? arm.filter((p, k) => k % 2 === 0 || k === 7) : arm, by(l, 8, 5, 3)), 'verdigris', { tint: b });
  s.add(lathe([[0, -.33], [.17, -.28], [.3, -.12], [.33, 0], [.3, .12], [.17, .28], [0, .33]], by(l, 16, 9, 6), { hard: 60 }), 'gold', { at: end, rot: [.3, 0, .35] });
  if (l < 2) { s.add(put(hoop(.4, .05, .025, by(l, 20, 10)), { rot: [.35, 0, .42] }), 'verdigris', { at: end, tint: [1.25, .95, .68] }); s.add(tube([[end[0], end[1] + .3, end[2], .02], [end[0] - .12, end[1] + .52, end[2] + .16, .018], [end[0] - .36, end[1] + .56, end[2] + .3, .016]], by(l, 4, 3)), 'verdigris', { tint: b }); s.add(lathe([[0, -.09], [.08, -.04], [.08, .04], [0, .09]], by(l, 8, 5), { hard: 60 }), 'verdigris', { at: [end[0] - .38, end[1] + .56, end[2] + .32], tint: [1.3, 1, .75] }); }
  if (!l) for (const [k, y] of [.62, 1.2, 1.78].entries()) s.add(lathe([[0, -.05], [.12 - k * .012, -.02], [.12 - k * .012, .03], [0, .06]], 9, { hard: 30 }), 'verdigris', { at: [[-.424, -.44, -.4][k], y, 0], tint: [1.25, .95, .68] });
  s.add(l ? box(1.05, .2, 1.05) : cut(1.05, .2, 1.05, { bite: 1, seed: 4, bevel: .04 }), 'marble', { at: [-.42, 0, 0], tint: t }); s.add(lathe(l > 1 ? [[.36, .15], [.3, .56], [0, .56]] : [[.38, .19], [.4, .26], [.28, .34], [.26, .44], [.34, .5], [.34, .56], [0, .58]], by(l, 12, 7, 5)), 'marble', { at: [-.42, 0, 0], tint: t });
  drift(s, -.3, .5, .6, .3, .13, l, 5);
  return done(s, l, .7);
});
/* ================================================================ the Observatory */
// A dome 12 m across, burst like an egg: two half shells of bronze sheet on a drum of marble, stars of gold inside. One walks in
// through the split (+z, 2.4 m wide) or by a door in either flank (1.9 m). The western half has sunk and leans away.
parts.obs_dome = levels(l => {
  const s = new Shape(), R = 6, D = 3, TH = .5, nT = by(l, 10, 5, 3), nC = by(l, 11, 6, 4), tint = marble({ seed: 163, foot: .7, tide: false, rain: .6 }), copper = bronze({ seed: 12, worn: .26, foot: 0, size: 2.6 });
  const shell = (g, th = 0) => { const a = g * Math.PI / 2, r = (R - .12 - th) * Math.cos(a) ** .92, y = D + (g > 0 ? .32 : 0) + (5.9 - th) * Math.sin(a) ** 1.02; return [r, y]; };      // its foot goes down behind the cornice, or light comes in between
  const half = (f, seed) => {
    const h = new Shape(), rag = (k, q) => noise(k * 1.7, q, 0, seed) * .4;
    const front = (y, k) => (y < D + .3 ? 1.2 + y * .04 : 1.32 + (y - D) * .16) + (l > 1 ? 0 : rag(k, 1) * (y < 1 ? .2 : 1)), back = (y, k) => y < D + .4 ? 0 : (y - D) * .15 + (l > 1 ? 0 : rag(k, 4) * .7 + .05);
    const ends = (g, k) => { const [r, y] = shell(g), a = Math.asin(clamp(Math.max(.02, front(y, k)) / Math.max(r, .01), 0, 1)), b = Math.PI - Math.asin(clamp(Math.max(0, back(y, k)) / Math.max(r, .01), 0, 1)); return [Math.min(a, b), Math.max(a, b)]; };
    const P = (g, c, k, th) => { const [a, b] = ends(g, k), p = lerp(a, b, c), [r, y] = shell(g, th); return [Math.sin(p) * r, y, Math.cos(p) * r]; };
    // the shell: sheets of bronze with raised seams outside, plaster within, its torn edge between them
    const out = blank(), inn = blank(), rim = blank(), top = .93;
    for (let j = 0; j < nT; j++) {
      const g0 = j / nT * top, g1 = (j + 1) / nT * top;
      for (let c = 0; c < nC; c++) {
        const A = (g, e, k, th) => P(g, e / nC, k, th), t = 1 + noise(j * 2.1, c * 1.7, f, seed + 3) * .3, col = [t, t, t], o = [A(g0, c, j, 0), A(g0, c + 1, j, 0), A(g1, c + 1, j + 1, 0), A(g1, c, j + 1, 0)];
        if (l) quad(out, o, col, c, j); else { const m = [0, 1, 2].map(k => (o[0][k] + o[1][k] + o[2][k] + o[3][k]) / 4), n = Math.hypot(m[0], m[1] - D, m[2]), lost = noise(j * 1.3, c * 2.1, f * 2, seed + 7) > .58, d = lost ? -.16 : -.035, q = o.map(v => { const e = [0, 1, 2].map(k => m[k] - v[k]), L = Math.hypot(...e) || 1, w = Math.min(.07, L * .2) / L; return [v[0] + e[0] * w + m[0] / n * d, v[1] + e[1] * w + (m[1] - D) / n * d, v[2] + e[2] * w + m[2] / n * d]; }); quad(out, q, lost ? [.3, .27, .24] : col, c * 1.3, j); for (let k = 0; k < 4; k++) { const e = (k + 1) % 4; quad(out, [o[k], o[e], q[e], q[k]], mul3(col, .72), c, j); } }
        quad(inn, [A(g0, c, j, TH), A(g1, c, j + 1, TH), A(g1, c + 1, j + 1, TH), A(g0, c + 1, j, TH)], [1, 1, 1], c, j);
      }
      for (const e of [0, 1]) { const q = [P(g0, e, j, 0), P(g1, e, j + 1, 0), P(g1, e, j + 1, TH), P(g0, e, j, TH)]; quad(rim, e ? q.reverse() : q, [1, 1, 1]); }
    }
    for (let c = 0; c < nC; c++) quad(rim, [P(top, c / nC, nT, 0), P(top, (c + 1) / nC, nT, 0), P(top, (c + 1) / nC, nT, TH), P(top, c / nC, nT, TH)], [1, 1, 1]);
    h.add(normals(out, 26), 'verdigris', { tint: copper }); h.add(normals(inn, 40), 'plaster', { tint: (x, y, z) => mul3([1.5, 1.46, 1.36], 1 + fbm(x, y, z, 4) * .3) }); h.add(normals(rim, 20), 'stone', { tint: [1, .94, .85] });
    if (!l) { const r = rng(seed + 9); for (let k = 0; k < 24; k++) { const g = .08 + r() * .68, c = .08 + r() * .84, p = P(g, c, Math.round(g / top * nT), TH + .03), n = [-p[0], (D - p[1]) * .9, -p[2]], L = Math.hypot(...n), pitch = Math.acos(n[1] / L), yaw = Math.atan2(n[0], n[2]); h.add(lathe([[k % 5 ? .1 : .19, 0], [0, .035]], k % 5 ? 5 : 8), 'gold', { at: p, rot: [pitch, yaw, 0], tint: [1.7, 1.6, 1.4], glow: .3 }); } }
    // the drum, its door, the cornice
    const door = { u: Math.PI / 2 * R, w: 1.02, y0: 0, spring: 1.6, k: 1.15 }, map = (u, y, d) => [Math.sin(u / R) * (R + d), y, Math.cos(u / R) * (R + d)], rows = beds(0, D, by(l, .75, 1.6, 3), [door.spring, crown(door, by(l, .26, .2, 0))]), from = y => Math.asin(front(y, 0) / R) * R, to = () => Math.PI * R;
    h.add(bent(ashlar({ rows, from, to, holes: [door], len: by(l, 1.35, 2.8, 4), relief: l ? 0 : .032, seed, lost: l ? 0 : .02, grow: by(l, .26, .2, 0) }), map), 'marble', { tint }); h.add(flip(bent(ashlar({ rows, from, to, holes: [door], len: by(l, 1.9, 2.8, 4), relief: 0, seed: seed + 1, grow: by(l, .26, .2, 0) }), (u, y, d) => map(u, y, -TH - .1 - d))), 'marble', { tint: (...p) => mul3(tint(...p), .92) });
    if (l < 2) h.add(core((u, y) => map(u, y, -.32), { from, to, holes: [door], H: D, cell: by(l, 1.1, 2.4) }), 'marble');
    const W = TH + .1; h.add(bent(surround(door, l > 1 ? [[0, 0], [0, -W]] : [[.34, 0], [.34, .1], [-.07, .1], [-.07, -W - .06], [.34, -W - .06], [.34, -W]], by(l, 8, 4, 2), { seed, jambs: by(l, 3, 1, 1) }), map, 20), 'marble', { tint });
    const e0 = blank(), u0 = from(1.5); quad(e0, [map(u0, 0, 0), map(u0, D, 0), map(u0, D, -W), map(u0, 0, -W)], [.85, .82, .76]); h.add(normals(e0), 'stone', { tint: marble({ base: [1.05, 1, .9], tide: false }) });
    const a0 = u0 / R, n = by(l, 13, 6, 4); for (let k = 0; k < n; k++) { const a = lerp(a0, Math.PI, (k + .5) / n), w = (Math.PI - a0) / n * (R + .2); if (!l && k === (f > 0 ? 0 : 5)) continue; h.add(l ? box(w, .36, .95) : cut(w - .02, .36, .95, { bite: .4, seed: seed + k, bevel: .08 }), 'marble', { at: [Math.sin(a) * (R - .14), D - .03, Math.cos(a) * (R - .14)], rot: [0, a, 0], tint }); }
    return h;
  };
  s.join(half(1, 5)); const west = new Shape(); west.join(half(-1, 9), { scale: [-1, 1, 1] }); s.join(west, { at: [-.1, -.16, .05], rot: [0, 0, .03] });
  // the floor inside: a great dial laid flat; pieces of the shell on it and before the split
  s.add(lathe([[5.3, 0], [5.3, .04], [0, .05]], by(l, 28, 14, 8), { hard: 20 }), 'marble', { tint: marble({ seed: 5, foot: .001, tide: false, size: .7 }) });
  if (!l) { for (let k = 0; k < 24; k++) { const a = (k + .5) / 24 * TAU; s.add(tick(k % 3 ? .6 : 2.2, .06, .02), k % 3 ? 'verdigris' : 'gold', { at: [Math.sin(a) * (k % 3 ? 4.4 : 3.6), .045, Math.cos(a) * (k % 3 ? 4.4 : 3.6)], rot: [0, a - Math.PI / 2, 0] }); } s.add(put(hoop(4.8, .02, .07, 28), { at: [0, .05, 0] }), 'verdigris'); }
  const plateOf = (w, d, at, rot, k) => { const n = by(l, 3, 1), m = blank(), q = (x, z, o) => [x * w * (1 + noise(z * 3, o, k, 3) * .2), (1 - (x * x + z * z) * 1.6) * .22 * w + o, z * d * (1 + noise(x * 3, o, k, 4) * .2)]; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x0 = i / n - .5, x1 = (i + 1) / n - .5, z0 = j / n - .5, z1 = (j + 1) / n - .5; quad(m, [q(x0, z1, .2), q(x1, z1, .2), q(x1, z0, .2), q(x0, z0, .2)], [1, 1, 1]); quad(m, [q(x0, z0, -.12), q(x1, z0, -.12), q(x1, z1, -.12), q(x0, z1, -.12)], [.8, .8, .8]); } const e = blank(); for (const [a, b] of [[[-.5, .5], [.5, .5]], [[.5, .5], [.5, -.5]], [[.5, -.5], [-.5, -.5]], [[-.5, -.5], [-.5, .5]]]) for (let i = 0; i < n; i++) { const A = [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)], B = [lerp(a[0], b[0], (i + 1) / n), lerp(a[1], b[1], (i + 1) / n)]; quad(e, [q(...A, -.12), q(...B, -.12), q(...B, .2), q(...A, .2)], [1, 1, 1]); } s.add(normals(m, 40), 'verdigris', { at, rot, tint: copper }); s.add(normals(e, 20), 'stone', { at, rot, tint: [1, .94, .85] }); };
  if (l < 2) { plateOf(2.2, 1.5, [2.5, .1, 7], [.1, .5, .12], 1); plateOf(1.5, 1.2, [-2.3, .22, 6.8], [Math.PI + .2, 1.1, .1], 2); plateOf(1.6, 1.3, [-2.6, .12, -1.6], [.05, 2, -.1], 3); }
  rubble(s, [[1.7, -.04, 7.9, .35], [-1.4, -.03, 7.5, .24], [3.4, -.05, 6.2, .4], [-1.6, -.02, -2.4, .3], [-3.6, -.02, -1, .22]], l, 6, tint);
  drift(s, 4.4, 4.7, 1.6, .8, .5, l, 5, .75); drift(s, -4.5, 4.7, 1.8, .8, .6, l, 6, -.75); drift(s, 1.8, -5.9, 2.6, .8, .5, l, 7, 2.85); drift(s, 0, -4.4, 2.4, .9, .5, l, 8);
  return bake(bury(s), { reach: 3, dark: .42, rays: by(l, 40, 32, 24), bias: .03 });
});
// A round floor of cut marble, 9.2 m across, no higher than a doorstep's edge (6 cm): one walks over it. Every kind of tile,
// twelve rays of bronze, a sun in the middle; some tiles are gone and salt fills their beds.
parts.obs_platform = levels(l => {
  const s = new Shape(), t = marble({ seed: 173, foot: .001, tide: false, size: .7, patch: .22 }), r = rng(3);
  if (l > 1) { s.add(lathe([[4.6, 0], [4.55, .06], [0, .06]], 12, { hard: 20 }), 'marble', { tint: [.92, .88, .8] }); return s; }
  s.add(lathe([[4.3, .02], [0, .03]], by(l, 24, 12)), 'salt', { tint: [.7, .66, .6] });
  const tile = (r0, r1, a0, a1, y, layer, tone) => { const m = blank(), n = l ? 1 : r1 > 2 ? 2 : 1, g = .014, P = (q, a, h) => [Math.sin(a) * q, h, Math.cos(a) * q]; for (let k = 0; k < n; k++) { const a = lerp(a0 + g / r1, a1 - g / r1, k / n), b = lerp(a0 + g / r1, a1 - g / r1, (k + 1) / n); quad(m, [P(r0 + g, a, y), P(r1 - g, a, y), P(r1 - g, b, y), P(r0 + g, b, y)], [1, 1, 1]); if (!l) { quad(m, [P(r1 - g, a, 0), P(r1 - g, b, 0), P(r1 - g, b, y), P(r1 - g, a, y)], [.5, .5, .5]); quad(m, [P(r0 + g, b, 0), P(r0 + g, a, 0), P(r0 + g, a, y), P(r0 + g, b, y)], [.5, .5, .5]); if (!k) quad(m, [P(r0 + g, a, 0), P(r1 - g, a, 0), P(r1 - g, a, y), P(r0 + g, a, y)], [.5, .5, .5]); if (k === n - 1) quad(m, [P(r1 - g, b, 0), P(r0 + g, b, 0), P(r0 + g, b, y), P(r1 - g, b, y)], [.5, .5, .5]); } } m.uv = m.p.reduce((o, v, k, a) => { if (k % 3 === 0) o.push(v, -a[k + 2]); return o; }, []); s.add(normals(m, 20), layer, { tint: tone }); };
  for (const [j, [r0, r1, n]] of [[.95, 1.9, 9], [1.9, 3.1, 15], [3.1, 4.25, 24]].entries()) for (let k = 0; k < n; k++) { const w = TAU / n; if (!l && r() < .07) continue; const c = .9 + r() * .2, dark = (k + j) % 3 === 0; tile(r0, r1, k * w, (k + 1) * w, .045 + (l ? 0 : (r() - .5) * .012), j === 1 && k % 5 === 2 ? 'glyph' : 'marble', (...p) => mul3(t(...p), dark ? [c * .74, c * .7, c * .66] : [c, c, c])); }
  const n = by(l, 22, 11); for (let k = 0; k < n; k++) { const a = (k + .5) / n * TAU, w = TAU / n * 4.45; if (!l && (k === 6 || k === 15)) continue; s.add(l ? box(w, .07, .36) : cut(w - .02, .065 + r() * .012, .36, { under: false, bite: .3, seed: k, bevel: .02, jag: .015 }), 'marble', { at: [Math.sin(a) * 4.42, 0, Math.cos(a) * 4.42], rot: [0, a, 0], tint: t }); }
  s.add(lathe([[.93, 0], [.93, .05], [.86, .062], [.5, .066], [.47, .075], [0, .085]], by(l, 20, 10), { hard: 30 }), 'gold');
  if (!l) for (let k = 0; k < 12; k++) { const a = (k + .5) / 12 * TAU; if (k === 4) continue; s.add(tick(3, .055, .014), 'verdigris', { at: [Math.sin(a) * 2.6, .046, Math.cos(a) * 2.6], rot: [0, a - Math.PI / 2, 0], tint: [1.15, .92, .7] }); }
  return s.shade({ reach: .3, dark: .5, rays: 24, bias: .004 });
});
//END
await build(parts);            // the last line: every maker above is known by now
