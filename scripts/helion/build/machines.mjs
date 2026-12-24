// The Hollow: the machines of Helion's story. The three heliostats, the lens over the Sun Altar and the two bronze arms that
// hold it, the Sun Gate, and the gate tower the survivor comes out of (public/helion/parts-machines.js has their rows: how
// they join, where their pivots are).
//
//   PLAIN_REALM=helion node scripts/helion/build/machines.mjs [name ...]
//
// Every maker takes a level of detail (0 fine, 1, 2 coarse) and is written for all three. A priesthood built these: white
// stone laid in great blocks, bronze gone green, gold leaf where the sun should look. Nothing here may read as a cross:
// spokes come in threes, sixes and twelves, ribs wind one way only, no bars over openings.
import { MeshoptSimplifier, THREE } from '../../plain/tools.mjs';
import { Shape, box, lathe, cylinder, tube, sheet as kitSheet, face, carve, S, rng, noise, fbm, warp, split, normals, boxUV, put, compact, clamp, lerp, smooth, thin } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const TAU = Math.PI * 2, PI = Math.PI, hyp = Math.hypot, sin = Math.sin, cos = Math.cos;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = hyp(...a) || 1; return a.map(v => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[Math.min(l, v.length - 1)], range = n => Array.from({ length: n }, (_, i) => i);
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const merge = (...list) => { const m = blank(); for (const q of list.flat()) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
const both = m => merge(m, flip(m));

/* ---------------------------------------------------------------- tools of this workshop */
// A closed section [[u, v], ...] (anticlockwise) carried along stations { p, x, y, k }: u goes along x, v along y, times k (a
// number or [ku, kv]). Mouldings, ribs, forks, arcs: all that is drawn through a die.
function sweep(st, sec, { hard = 35, caps = true, loop = false } = {}) {
  const m = blank(), n = sec.length, per = [0]; for (let j = 0; j < n; j++) per.push(per[j] + hyp(sec[(j + 1) % n][0] - sec[j][0], sec[(j + 1) % n][1] - sec[j][1]));
  const at = s => { const [a, b] = Array.isArray(s.k) ? s.k : [s.k ?? 1, s.k ?? 1]; return (s.sec || sec).map(([u, v]) => [0, 1, 2].map(q => s.p[q] + s.x[q] * u * a + s.y[q] * v * b)); };
  const P = st.map(at), N = st.length, turn = st.length > 2 && hyp(...sub(st[1].p, st[0].p)) < 1e-6 ? null : dot(cross(st[0].x, st[0].y), sub(st[1].p, st[0].p)), area = sec.reduce((a, p, j) => { const q = sec[(j + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), away = (turn ?? 1) * area < 0; let run = 0;
  const V = (p, u, v) => { m.p.push(...p); m.n.push(0, 1, 0); m.uv.push(u, v); return m.p.length / 3 - 1; }, tri = (a, b, c) => away ? m.i.push(a, c, b) : m.i.push(a, b, c);
  for (let k = 0; k < (loop ? N : N - 1); k++) {
    const A = P[k], B = P[(k + 1) % N], d = hyp(...sub(st[(k + 1) % N].p, st[k].p)) || .1;
    for (let j = 0; j < n; j++) { const q = (j + 1) % n, a = V(A[j], per[j], run), b = V(A[q], per[j + 1], run), c = V(B[q], per[j + 1], run + d), e = V(B[j], per[j], run + d); tri(a, b, c); tri(a, c, e); }
    run += d;
  }
  if (caps && !loop) { const T = THREE.ShapeUtils.triangulateShape(sec.map(p => new THREE.Vector2(...p)), []); for (const [L, first] of [[P[0], true], [P[N - 1], false]]) { const id = L.map((p, j) => V(p, ...sec[j])); for (const [a, b, c] of T) first ? tri(id[a], id[c], id[b]) : tri(id[a], id[b], id[c]); } }
  return normals(m, hard);
}
// A piece of a ring lying in x, y (facing +z): its section is [[radius, z], ...]. Angles go clockwise from the top.
const arc = (sec, a0, a1, seg, o) => { const full = Math.abs(a1 - a0) > TAU - .01; return sweep(range(full ? seg : seg + 1).map(k => { const a = lerp(a0, a1, k / seg); return { p: [0, 0, 0], x: [sin(a), cos(a), 0], y: [0, 0, 1] }; }), sec, { loop: full, ...o }); };
const slab = (r0, r1, z0, z1, b = 0) => b ? [[r0, z0], [r1, z0], [r1, z1 - b], [r1 - b, z1], [r0 + b, z1], [r0, z1 - b]] : [[r0, z0], [r1, z0], [r1, z1], [r0, z1]];
// (arc's run is measured along its middle, or its texture would lie on one spot)
const arcUV = (m, r) => { for (let v = 0; v < m.p.length / 3; v++) { const x = m.p[v * 3], y = m.p[v * 3 + 1]; m.uv[v * 2] = Math.atan2(x, y) * r; m.uv[v * 2 + 1] = hyp(x, y) + m.p[v * 3 + 2]; } return m; };
// A ray, a petal, a flame: a ridge along +y over z = 0, stations [[y, half width, height, sideways], ...]. back: how high its
// other side stands (0: flat, null: open, it lies on something).
function blade(st, { back = null, hard = 25 } = {}) {
  const m = blank(), side = (h, w) => { for (let k = 0; k + 1 < st.length; k++) { const [y0, w0, h0, o0 = 0] = st[k], [y1, w1, h1, o1 = 0] = st[k + 1]; for (const q of [-1, 1]) { const e = [[o0 + q * w0, y0, 0], [o0, y0, h0 * h], [o1, y1, h1 * h], [o1 + q * w1, y1, 0]]; if (w1 < 1e-4) e.pop(); if (w0 < 1e-4) e.shift(); face(m, q * w > 0 ? e.reverse() : e); } } const [y, a, b, o = 0] = st[0]; if (a > 1e-3) face(m, w > 0 ? [[o - a, y, 0], [o + a, y, 0], [o, y, b * h]] : [[o + a, y, 0], [o - a, y, 0], [o, y, b * h]]); };
  side(1, 1); if (back !== null) side(-back || -1e-3, -1); return normals(m, hard);
}
const spin = (m, a, at = [0, 0, 0]) => put(m, { rot: [0, 0, -a], at });         // turned clockwise about z by a
// A front of great blocks. bands: [{ y0, y1, cells: [[x0, x1, z], ...] }] from the foot up, z = null leaves a hole. Every block
// has its edges shaved by b, so joints and corners catch light; where neighbours stand at different depths the step between
// them is closed, holes as deep as `back`. rough: how unevenly the blocks sit.
function facade(bands, { b = .06, back = 0, rough = 0, seed = 1, chip = 0, ends = true } = {}) {
  const m = blank(), r = rng(seed), Z = c => !c || c[2] === null || c[2] === undefined ? null : c[2];
  for (const B of bands) for (const c of B.cells) {
    const z = Z(c); if (z === null) continue; const [x0, x1] = c, { y0, y1 } = B, q = Math.min(b, (x1 - x0) / 9 + .02, (y1 - y0) / 6), j = () => z + (r() - .5) * rough;
    if (!q) { face(m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]); continue; }
    const O = [[x0, y0, z - q], [x1, y0, z - q], [x1, y1, z - q], [x0, y1, z - q]], I = [[x0 + q, y0 + q, j()], [x1 - q, y0 + q, j()], [x1 - q, y1 - q, j()], [x0 + q, y1 - q, j()]];
    if (chip && r() < chip && x1 - x0 > 1.1 && y1 - y0 > .7) { const k = r() * 4 | 0, e = r.range(1.2, 3) * q, sx = k === 0 || k === 3 ? 1 : -1, sy = k < 2 ? 1 : -1; I[k] = [I[k][0] + sx * e * r(), I[k][1] + sy * e * r(), z - q * .4]; }
    face(m, I); for (let k = 0; k < 4; k++) face(m, [O[k], O[(k + 1) % 4], I[(k + 1) % 4], I[k]]);
  }
  const wall = (z0, z1, f) => { if (Math.abs(z0 - z1) > .004) f(); };
  for (const B of bands) for (let k = 0; k <= B.cells.length; k++) {
    const L = B.cells[k - 1], R = B.cells[k], x = R ? R[0] : L[1], zl = Z(L), zr = Z(R); if (zl === null && zr === null || !ends && (!L || !R)) continue; const a = zl === null ? back : zl - b, c = zr === null ? back : zr - b;
    wall(a, c, () => face(m, a > c ? [[x, B.y0, a], [x, B.y0, c], [x, B.y1, c], [x, B.y1, a]] : [[x, B.y0, a], [x, B.y0, c], [x, B.y1, c], [x, B.y1, a]]));
  }
  for (let k = 0; k <= bands.length; k++) {
    const D = bands[k - 1], U = bands[k], y = U ? U.y0 : D.y1, cuts = [...new Set([...(D ? D.cells : []), ...(U ? U.cells : [])].flatMap(c => [c[0], c[1]]))].sort((p, q) => p - q), get = (B, x) => B ? Z(B.cells.find(c => x > c[0] && x < c[1])) : null;
    for (let j = 0; j + 1 < cuts.length; j++) { const x0 = cuts[j], x1 = cuts[j + 1], x = (x0 + x1) / 2; if (x1 - x0 < .004) continue; const zd = get(D, x), zu = get(U, x); if (zd === null && zu === null || k === 0) continue; const a = zd === null ? back : zd - b, c = zu === null ? back : zu - b; wall(a, c, () => face(m, a > c ? [[x0, y, a], [x1, y, a], [x1, y, c], [x0, y, c]] : [[x0, y, a], [x1, y, a], [x1, y, c], [x0, y, c]])); }
  }
  return m;
}
// Courses of blocks for facade(): from a to b, cut about every `step` metres, no joint above another. z: fn(x middle, y middle).
function course(y0, y1, cuts, step, z, r) {
  const out = []; cuts = [...cuts].sort((p, q) => p - q);
  for (let k = 0; k + 1 < cuts.length; k++) { const a = cuts[k], w = cuts[k + 1] - a, n = Math.max(1, Math.round(w / step)), e = [a]; for (let j = 1; j < n; j++) e.push(a + w * (j + (r ? (r() - .5) * .55 : 0)) / n); e.push(a + w); for (let j = 0; j < n; j++) out.push([e[j], e[j + 1], z((e[j] + e[j + 1]) / 2, (y0 + y1) / 2)]); }
  return { y0, y1, cells: out };
}
// Salt heaped round a foot: a lumpy skirt along the closed line of points [x, z] (clockwise seen from above), h high, out wide.
function skirt(line, h, out, seed, tint = [1.15, 1.13, 1.1]) {
  const m = blank(), n = line.length, dir = line.map((p, k) => { const a = line[(k + n - 1) % n], b = line[(k + 1) % n], d = [b[0] - a[0], b[1] - a[1]], l = hyp(...d) || 1; return [-d[1] / l, d[0] / l]; });
  let area = 0; for (let k = 0; k < n; k++) { const a = line[k], b = line[(k + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } const s = area > 0 ? -1 : 1;
  const row = [[1, 0], [.62, .3], [.24, .62], [-.12, 1]].map(([o, y]) => line.map((p, k) => { const g = .55 + .75 * clamp(.5 + noise(p[0] * 1.3, o * 2, p[1] * 1.3, seed)) + (noise(p[0] * 4, y * 3, p[1] * 4, seed + 1)) * .3, w = Math.max(.05, g) * out * o; return [p[0] + s * dir[k][0] * w, y ? h * y * Math.max(.2, g) : -.03, p[1] + s * dir[k][1] * w]; }));
  for (let j = 0; j < 3; j++) for (let k = 0; k < n; k++) { const q = (k + 1) % n, e = [row[j][k], row[j][q], row[j + 1][q], row[j + 1][k]]; for (const t of [[e[0], e[1], e[2]], [e[0], e[2], e[3]]]) face(m, s > 0 ? t : t.reverse()); }
  return boxUV(normals(m, 50));
}
const circle = (r, n, cx = 0, cz = 0) => range(n).map(k => [cx + sin(k / n * TAU) * r, cz + cos(k / n * TAU) * r]);
const oblong = (hx, hz, step, cx = 0, cz = 0) => { const c = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]], out = []; c.forEach((a, k) => { const b = c[(k + 1) % 4], n = Math.max(1, Math.round(hyp(b[0] - a[0], b[1] - a[1]) / step)); for (let j = 0; j < n; j++) out.push([cx + lerp(a[0], b[0], j / n), cz + lerp(a[1], b[1], j / n)]); }); return out; };
// Salt that ran down and froze: thorns hanging from points [x, y, z, length, thickness].
const thorns = (list, seg = 4) => merge(list.map(([x, y, z, h, r], i) => tube([[x, y + r, z, r], [x + noise(i, 1, 2) * r, y - h * .4, z + noise(i, 5, 2) * r, r * .6], [x + noise(i, 3, 2) * r, y - h, z, .004]], seg, { cap: false })));
// A toothed wheel lying level: teeth all the way round between r0 (their foot) and r1.
const cog = (r0, r1, y0, y1, n, inner = r0 * .8) => { const q = range(n * 4).map(k => { const a = (Math.floor(k / 4) + [.0, .3, .5, .8][k % 4]) / n * TAU, r = k % 4 === 1 || k % 4 === 2 ? r1 : r0; return [sin(a) * r, cos(a) * r]; }), m = blank(); q.forEach((p, k) => { const e = q[(k + 1) % q.length]; face(m, [[p[0], y0, p[1]], [e[0], y0, e[1]], [e[0], y1, e[1]], [p[0], y1, p[1]]]); }); for (const [y, up] of [[y1, 1], [y0, -1]]) for (let k = 0; k < n; k++) { const T = [q[k * 4], q[k * 4 + 1], q[k * 4 + 2], q[k * 4 + 3]].map(p => [p[0], y, p[1]]), a = k / n * TAU, b = (k + 1) / n * TAU, c = (k + .8) / n * TAU, i0 = [sin(a) * inner, y, cos(a) * inner], i1 = [sin(b) * inner, y, cos(b) * inner], o = [q[(k * 4 + 4) % (n * 4)][0], y, q[(k * 4 + 4) % (n * 4)][1]]; for (const f of [T, [i0, T[0], T[3], o, i1]]) face(m, up > 0 ? f : f.slice().reverse()); } return m; };

// carve() splits its vertices by texture; joined again they thin well. The first level with care, the others by form alone.
function less(m, count, lod = 0, error = .03) {
  const at = new Map(), o = blank(); for (const v of m.i) { const k = m.p[v * 3] + ',' + m.p[v * 3 + 1] + ',' + m.p[v * 3 + 2]; let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); o.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(0, 0); } o.i.push(j); }
  if (!lod) return boxUV(thin(o, count, error));
  const p = Float32Array.from(o.p), n = Float32Array.from(o.n), I = Uint32Array.from(o.i); let [idx] = MeshoptSimplifier.simplifyWithAttributes(I, p, 3, n, 3, [.12, .12, .12], null, count * 3, 1, []);
  if (idx.length > count * 4.5) [idx] = MeshoptSimplifier.simplifySloppy(I, p, 3, null, count * 3, 1);
  return boxUV(compact({ ...o, i: Array.from(idx) }));
}

/* ---------------------------------------------------------------- weather */
const IVORY = [1.1, 1.08, 1.03], SALT = [1.15, 1.13, 1.1], STAIN = [.7, .63, .56], TIDE = 6.5;
// White stone: rain-brown streaks, a duller, crusted half below the tide line and a dark lip along it, salt at the foot and
// on whatever looks up. up: how high its y = 0 stands above the sea floor.
const ivory = ({ seed = 1, size = 1, foot = 1, base = IVORY, stain = .55, up = 0, tide = TIDE } = {}) => (x, y, z, nx, ny, nz) => {
  const Y = y + up, side = 1 - Math.abs(ny), g = fbm(x / 2.6 / size, Y / 3 / size, z / 2.6 / size, seed, 3);
  let c = mul3(base, 1 + g * .26 + noise(x * 2.3 / size, Y * 2.3 / size, z * 2.3 / size, seed + 5) * .05);
  c = mix3(c, mul3(c, STAIN), smooth(.02, .6, noise(x * 1.5 / size, Y * .08 / size, z * 1.5 / size, seed + 7) + g * .3) * side * stain);
  if (tide) { const e = tide + noise(x * .4, 2, z * .4, seed + 3) * .22, k = smooth(e + .12, e - .12, Y); c = mix3(c, mul3(c, [.84, .8, .74]), k); c = mix3(c, mul3(c, [.62, .54, .46]), smooth(.75, .05, Math.abs(Y - e + .25)) * .65); }
  c = mix3(c, SALT, clamp(smooth(foot, 0, Y + noise(x, 0, z, seed + 9) * foot * .6) * .8 + smooth(.55, .95, ny) * .4 * smooth(-.3, .3, g)));
  return ny < -.4 ? mul3(c, [.8, .74, .68]) : c;
};
// Old bronze: brown where it is worn, pale runs of salt, darker in patches. worn(x, y, z, n...) 0..1: rubbed bright.
const bronze = ({ seed = 1, size = 1, base = [1, 1, 1], worn = null, run = .5 } = {}) => (x, y, z, nx, ny, nz) => {
  const g = fbm(x * 1.1 / size, y * .8 / size, z * 1.1 / size, seed, 3); let c = mul3(base, 1 + g * .4);
  c = mix3(c, mul3(base, [.5, .38, .28]), smooth(.05, .5, g + noise(x * 3 / size, y * 2 / size, z * 3 / size, seed + 4) * .4) * .6);
  c = mix3(c, mul3(base, [1.35, 1.4, 1.35]), smooth(.12, .6, noise(x * 2.4 / size, y * .22 / size, z * 2.4 / size, seed + 8)) * (1 - Math.abs(ny)) * run);
  if (worn) c = mix3(c, [1.7, 1.12, .55], clamp(worn(x, y, z, nx, ny, nz))); return c;
};
const leaf = ({ seed = 1, size = 1, base = [1, 1, 1] } = {}) => (x, y, z, nx, ny, nz) => { const g = fbm(x * 1.6 / size, y * 1.2 / size, z * 1.6 / size, seed, 3); return mix3(mul3(base, 1.08 + g * .3), mul3(base, [.5, .42, .36]), smooth(.1, .55, g + noise(x * 2 / size, y * .3 / size, z * 2 / size, seed + 2) * .4) * .55); };
const glass = d => (x, y, z) => mul3([.8 * d, .64 * d, d], .8 + noise(x * 1.2, y * 2, z * 1.2, 5) * .5);

const parts = {}, part = (name, fn) => { parts[name] = levels(fn); };

/* ================================================================ the heliostat */
// The tower: a round foot with blind niches, a cage of eight ribs that wind up like a rope, and in it, open to the wind, the
// bronze shaft that carries the turning of the crank up to the yoke. y 20 is the race the yoke sits on.
const TOWER = { foot: 5.3, neck: 16.2, wind: 3.5, ribs: 8 };
part('helio_tower', l => {
  const s = new Shape(), st = ivory({ seed: 11, size: 1.3, foot: 1.2 }), seg = by(l, 48, 20, 8), few = by(l, 40, 20, 8), { foot, neck, wind, ribs } = TOWER;
  const base = by(l, [[2.5, 0], [2.5, .42], [2.46, .47], [2.36, .48], [2.36, .86], [2.32, .91], [2.2, .93], [2.27, 1.02], [2.28, 1.1], [2.22, 1.21], [2.1, 1.25], [2.04, 1.38]], [[2.5, 0], [2.5, .45], [2.36, .48], [2.36, .9], [2.24, 1], [2.04, 1.38]], [[2.5, 0], [2.4, .9], [2, 1.35], [2, 4.4]]);
  const lid = by(l, [[1.7, 4.3], [2.1, 4.3], [2.11, 4.42], [2.19, 4.47], [2.21, 4.6], [2.3, 4.72], [2.46, 4.84], [2.5, 4.88], [2.5, 5.12], [2.45, 5.19], [1.9, 5.3], [.6, 5.36]], [[1.7, 4.3], [2.1, 4.3], [2.2, 4.6], [2.48, 4.84], [2.5, 5.1], [2.2, 5.28], [.6, 5.36]], [[2, 4.35], [2.45, 4.8], [2.45, 5.15], [.5, 5.36]]);
  const worn = m => l ? m : warp(m, (x, y, z) => { const k = Math.max(0, noise(x * 2.1, y * 2.6, z * 2.1, 41) - .42) * smooth(1.9, 2.2, hyp(x, z)); return [x * (1 - k * .22), y - k * .12, z * (1 - k * .22)]; }, 32);
  s.add(worn(lathe(base, few, { hard: 30 })), 'marble', { tint: st }); s.add(worn(lathe(lid, few, { hard: 30 })), 'marble', { tint: st });
  // eight blind niches between flat pilasters, cut with sun signs, a gold sun in each that was not stolen
  if (l < 2) for (const k of range(8)) {
    const a = (k + .5) / 8 * TAU, h = .135, n = l ? 1 : 3, wide = TAU / 8 - 2 * h, P = (r, t) => [sin(t) * r, 0, cos(t) * r];
    const plan = [P(1.8, a - h), P(2.06, a - h), P(2.09, a - h * .5), P(2.09, a + h * .5), P(2.06, a + h), P(1.8, a + h)];
    s.add(sweep([1.3, 2.8, 4.34].map(y => ({ p: [0, y, 0], x: [1, 0, 0], y: [0, 0, 1] })), plan.map(p => [p[0], p[2]]), { caps: false }), 'marble', { tint: st });
    s.add(lathe([[1.84, 1.3], [1.84, 2.8], [1.84, 4.34]], n, { from: a + h, sweep: wide }), 'glyph', { tint: ivory({ seed: 12, stain: .7, foot: 1.6 }) });
    const m = a + TAU / 16, at = [sin(m) * 1.83, 3.3, cos(m) * 1.83]; if (l || k === 2 || k === 5) { if (l) continue; }
    if (!l) s.add(put(lathe([[.4, 0], [.4, .05], [.36, .08], [.3, .06], [.27, .05], [.2, .12], [0, .16]], 14), { rot: [PI / 2, 0, 0] }), k === 2 || k === 5 ? 'marble' : 'gold', { at, rot: [0, m, 0], tint: k === 2 || k === 5 ? [.62, .56, .5] : leaf({ seed: 5 + k }) });
  }
  // the ribs: all wind one way; one of them is broken
  const R = t => 1.6 + .37 * (2 * t - 1) ** 2, sec = by(l, [[-.32, -.16], [.16, -.27], [.3, -.21], [.3, -.09], [.23, 0], [.3, .09], [.3, .21], [.16, .27], [-.32, .16]], [[-.3, -.17], [.3, -.25], [.3, .25], [-.3, .17]], [[-.3, 0], [.26, -.3], [.26, .3]]), n = by(l, 20, 9, 4);
  for (const k of range(by(l, ribs, ribs, 5))) {
    const a0 = k / by(l, ribs, ribs, 5) * TAU, at = t => { const a = a0 + wind * t, r = R(t); return [sin(a) * r, lerp(foot - .1, neck + .25, t), cos(a) * r]; };
    const station = t => { const a = a0 + wind * t, T = norm(sub(at(t + .01), at(t - .01))), x = [sin(a), 0, cos(a)], X = norm(sub(x, T.map(v => v * dot(x, T)))), w = 1 + .32 * Math.abs(2 * t - 1) ** 6; return { p: at(t), x: X, y: cross(T, X), k: [w, w * 1.05] }; };
    const run = (a, b) => { const c = Math.max(2, Math.round(n * (b - a))), q = range(c + 1).map(j => station(lerp(a, b, j / c))); return q; };
    const lay = q => s.add(sweep(q, sec, { hard: 28 }), 'marble', { tint: (x, y, z, ...N) => { const c = st(x, y, z, ...N), r = hyp(x, z), i = R((y - foot) / (neck - foot)); return mul3(c, lerp(.74, 1.04, smooth(i - .25, i + .2, r))); } });
    if (k === 2 && l < 2) { const a = run(0, .37), b = run(.6, 1); a[a.length - 1].p[1] += .1; a[a.length - 1].k = [.55, .7]; b[0].k = [.6, .5]; b[0].p[0] += .06; lay(a); lay(b); } else lay(run(0, 1));
  }
  // the shaft, thick enough to hide the ribs behind it: a screw thread, three geared collars, bands of gold
  const collar = y => by(l, [[.6, y - .3], [.76, y - .26], [.76, y - .16], [.92, y - .1], [.95, y], [.92, y + .1], [.76, y + .16], [.76, y + .26], [.6, y + .3]], [[.6, y - .26], [.92, y - .12], [.92, y + .12], [.6, y + .26]], [[.8, y]]);
  const br = bronze({ seed: 21, size: .9 }), prof = by(l, [[1.25, foot], [1.25, foot + .12], [1.1, foot + .2], [.98, foot + .45], [.7, foot + .75], [.6, foot + .9]], [[1.2, foot], [1.1, foot + .2], [.6, foot + .9]], [[.8, foot - .2]]);
  s.add(lathe([...prof, ...collar(8.2), ...collar(10.9), ...collar(13.6), ...by(l, [[.6, 15.2], [.72, 15.4], [1.02, 16.1], [1.02, 17]], [[.6, 15.3], [1, 17]], [[.8, 17]])], by(l, 20, 9, 5), { hard: 34 }), 'verdigris', { tint: br });
  if (l < 2) for (const [y, r] of [[8.2, .97], [10.9, .97], [13.6, .97]]) s.add(lathe([[r - .04, y - .05], [r, y - .035], [r, y + .035], [r - .04, y + .05]], by(l, 20, 9)), 'gold', { tint: leaf({ seed: 9 }) });
  if (!l) { const turns = 9.5, N = 124; s.add(sweep(range(N + 1).map(k => { const t = k / N, a = t * turns * TAU; return { p: [0, lerp(foot + .8, 15.2, t), 0], x: [sin(a), 0, cos(a)], y: [0, 1, 0] }; }), [[.58, -.1], [.74, 0], [.58, .1]], { hard: 50, caps: false }), 'verdigris', { tint: bronze({ seed: 22, worn: (x, y, z) => .5 * smooth(.66, .74, hyp(x, z)) }) }); }
  // the head: a bell of sixteen leaves under a round gallery
  const bell = [[1.4, neck - .05], [2.44, neck - .05], [2.5, neck + .04], [2.48, neck + .2], [2.3, neck + .28], [2.0, neck + .33], [1.86, neck + .42], [1.78, neck + .8], [1.86, neck + 1.45], [2.06, neck + 2.1], [2.4, neck + 2.62], [2.62, neck + 2.78]], head = l > 1 ? [[1.4, neck - .05], [2.1, neck], [1.8, neck + .8], [2.6, neck + 2.75], [2.75, neck + 2.9], [2.75, 19.85], [0, 20]] : bell;
  s.add(warp(lathe(head, seg, { hard: 34 }), (x, y, z) => { if (l || y < neck + .38 || y > neck + 2.7) return [x, y, z]; const a = Math.atan2(x, z), u = ((a / TAU * 16) % 1 + 1) % 1, k = (u < .02 || u > .98 ? -.085 : .035) * smooth(neck + .38, neck + 1.2, y); return [x * (1 + k), y, z * (1 + k)]; }, 24), 'marble', { tint: (x, y, z, ...N) => { const a = Math.atan2(x, z), u = ((a / TAU * 16) % 1 + 1) % 1; return mul3(st(x, y, z, ...N), !l && y > neck + .3 && y < neck + 2.7 && (u < .02 || u > .98) ? .5 : 1); } });
  if (l < 2) s.add(worn(lathe(by(l, [[1.9, neck + 2.74], [2.64, neck + 2.74], [2.66, neck + 2.86], [2.74, neck + 2.94], [2.76, neck + 3], [2.76, 19.62], [2.72, 19.68], [2.5, 19.7], [2.5, 19.84], [2.44, 19.88], [1.98, 19.9], [1.98, 20], [0, 20]], [[1.9, neck + 2.74], [2.72, neck + 2.9], [2.76, 19.65], [2.5, 19.7], [2.45, 19.88], [1.98, 20], [0, 20]]), few, { hard: 30 })), 'marble', { tint: st });
  if (l < 2) s.add(skirt(circle(2.46, by(l, 34, 16)), .5, .62, 31), 'salt', { tint: [1.12, 1.1, 1.06] });
  if (!l) {
    const r = rng(8), hang = (rad, y, a, w, len, n) => range(n).map(() => { const b = a + (r() - .5) * w; return [sin(b) * rad, y, cos(b) * rad, len * (.25 + r() ** 2), .05 + .05 * r()]; });
    s.add(thorns([...hang(2.42, 4.86, 2.6, 1.7, .9, 13), ...hang(2.68, 19.0, 3.3, 1.5, 1.5, 11), ...hang(2.4, 16.15, 3.6, 1.2, .9, 6)]), 'salt', { tint: SALT });
    s.add(merge(range(24).map(k => put(box(.16, .1, .16, .03), { at: [sin(k / 24 * TAU) * 2.24, 19.86, cos(k / 24 * TAU) * 2.24], rot: [0, k / 24 * TAU, 0] }))), 'verdigris', { tint: bronze({ seed: 3 }) });
  }
  return s.shade({ reach: 2.2, dark: .2 });
});

// What the survivor turns: a capstan wheel. y 0 is the block's top (.8 m over the ground); it spins about y.
part('helio_crank', l => {
  const s = new Shape(), seg = by(l, 36, 18, 9), grip = (x, y, z) => { const r = hyp(x, z); return smooth(.8, .88, r) * .95; }, br = bronze({ seed: 31, size: .35, worn: grip });
  s.add(lathe(by(l, [[0, 0], [.2, 0], [.2, .05], [.13, .09], [.12, .15], [.17, .19]], [[.18, 0], [.12, .15], [.17, .19]], [[.14, 0], [.14, .19]]), by(l, 18, 9, 6), { hard: 34 }), 'verdigris', { tint: br });
  // the rim: worn on its top by hands, notched below
  s.add(lathe(by(l, [[.635, .24], [.655, .2], [.72, .19], [.75, .215], [.755, .28], [.735, .315], [.68, .33], [.64, .31], [.635, .24]], [[.64, .2], [.75, .2], [.75, .31], [.64, .31], [.64, .2]], [[.63, .2], [.76, .25], [.63, .32]]), seg, { hard: 50 }), 'verdigris', { tint: bronze({ seed: 32, size: .3, worn: (x, y) => smooth(.29, .33, y) * .7 }) });
  if (!l) s.add(merge(range(24).map(k => put(lathe([[.026, 0], [.02, .016], [0, .02]], 6), { at: [sin((k + .5) / 24 * TAU) * .752, .25, cos((k + .5) / 24 * TAU) * .752], rot: [PI / 2, (k + .5) / 24 * TAU, 0] }))), 'gold', { tint: leaf({ seed: 3, size: .3 }) });
  // three bars, through the rim and out to the hands
  const bar = by(l, [[.12, .036], [.3, .042], [.56, .05], [.6, .064], [.79, .064], [.81, .05], [.83, .036], [.86, .044], [.93, .05], [1, .044], [1.025, .034], [1.03, .054], [1.055, .062], [1.08, .04]], [[.12, .04], [.6, .055], [.82, .05], [1.07, .05]], [[.1, .05], [1.07, .05]]);
  for (const k of range(3)) { const a = k / 3 * TAU + .3; const T = q => tube(q.map(([r, w]) => [sin(a) * r, .262, cos(a) * r, w]), by(l, 8, 5, 3)); if (l > 1) s.add(T(bar), 'verdigris', { tint: br }); else { const e = by(l, 6, 2); s.add(T(bar.slice(0, e + 1)), 'verdigris', { tint: br }); s.add(T(bar.slice(e)), 'gold', { tint: (x, y, z) => mul3([.86, .66, .46], .9 + noise(x * 22, y * 22, z * 22, 5) * .35) }); } }
  // the face: a dial of twenty-four rays round a gold sun that has been touched for luck
  const face0 = by(l, [[0, .18], [.36, .18], [.4, .21], [.4, .265], [.375, .285], [.35, .275], [.335, .262], [.0, .262]], [[.17, .18], [.4, .2], [.4, .28], [0, .28]], [[.17, .18], [.4, .24], [0, .3]]); s.add(lathe(face0, by(l, 30, 14, 7), { hard: 30 }), 'verdigris', { tint: (x, y, z, ...n) => mul3(bronze({ seed: 33, size: .25 })(x, y, z, ...n), y < .27 && y > .25 ? .62 : 1) });
  if (l < 2) s.add(merge(range(by(l, 24, 12)).map(k => put(spin(blade([[.155, .017, .02], [k % 2 ? .27 : .325, .005, .008]]), k / by(l, 24, 12) * TAU), { rot: [-PI / 2, 0, 0], at: [0, .262, 0] }))), 'gold', { tint: leaf({ seed: 4, size: .2 }) });
  if (l < 2) s.add(lathe(by(l, [[.15, .262], [.15, .3], [.135, .32], [.12, .315], [.105, .31], [.09, .345], [.06, .375], [0, .39]], [[.15, .262], [.13, .32], [0, .385]]), by(l, 20, 10), { hard: 34 }), 'gold', { tint: (x, y, z) => mul3([1.3, 1.2, 1], .9 + noise(x * 30, y * 30, z * 30, 3) * .3) });
  return s.shade({ reach: .35, dark: .3, ground: false });
});

// Its block: a drum of fluted stone on a square step, cut on its front (+z) with a rising sun, a ratchet of bronze on top,
// and behind it the trough in which the shaft runs off to the tower.
part('helio_block', l => {
  const s = new Shape(), st = ivory({ seed: 14, size: .5, foot: .35, tide: 0, stain: .7 }), n = by(l, 48, 16, 8);
  s.add(split(box(1.12, .16, 1.12, l ? 0 : .025), l ? 9 : .4), 'marble', { tint: st });
  const prof = by(l, [[.52, .15], [.52, .2], [.49, .23], [.455, .235], [.43, .27], [.405, .33], [.4, .52], [.42, .58], [.45, .615], [.45, .63], [.5, .645], [.515, .67], [.515, .75], [.49, .775], [.44, .78], [0, .78]], [[.52, .15], [.5, .22], [.4, .3], [.4, .54], [.51, .66], [.5, .78], [0, .78]], [[.5, .15], [.4, .4], [.5, .78], [0, .78]]);
  s.add(warp(lathe(prof, n, { hard: 32 }), (x, y, z) => { const a = Math.atan2(x, z), u = ((a / TAU * 16) % 1 + 1) % 1, k = !l && y > .28 && y < .56 && (u < .01 || u > .99) ? -.09 : 0, c = l ? 0 : Math.max(0, noise(x * 5, y * 6, z * 5, 6) - .4) * .22; return [x * (1 + k - c), y - c * .1, z * (1 + k - c)]; }, 26), 'marble', { tint: (x, y, z, ...N) => { const u = ((Math.atan2(x, z) / TAU * 16) % 1 + 1) % 1; return mul3(st(x, y, z, ...N), !l && y > .28 && y < .56 && (u < .01 || u > .99) ? .5 : 1); } });
  if (!l) {
    // the sun on its front, on a square boss
    s.add(box(.46, .4, .16, .02), 'marble', { at: [0, .2, .4], tint: st });
    s.add(merge(range(9).map(k => spin(blade([[.115, .014, .012], [k % 2 ? .165 : .195, .003, .006]]), (k - 4) / 9 * PI * 1.02, [0, .32, .482]))), 'gold', { tint: leaf({ seed: 6, size: .3 }) });
    s.add(put(lathe([[.1, -.01], [.1, .012], [.085, .022], [.05, .03], [0, .034]], 16, { from: PI / 2, sweep: PI }), { rot: [PI / 2, 0, 0], at: [0, .32, .48] }), 'gold', { tint: [1.25, 1.15, 1], rot: [0, 0, 0] });
    s.add(put(cog(.3, .33, 0, .035, 24, .2), { at: [0, .78, 0] }), 'verdigris', { tint: bronze({ seed: 34, size: .3, worn: () => .35 }) });
    s.add(sweep([[.36, .8, .1], [.4, .815, .02], [.33, .8, -.1]].map(([x, y, z]) => ({ p: [x, y, z], x: [1, 0, 0], y: [0, 1, 0] })), [[-.02, -.02], [.02, -.02], [.02, .02], [-.02, .02]]), 'verdigris', { tint: bronze({ seed: 35, size: .3 }) });
  }
  if (l < 2) s.add(skirt(oblong(.55, .55, by(l, .16, .4)), .16, .2, 32), 'salt', { tint: SALT });
  s.add(box(.34, .3, .5, l ? 0 : .02), 'marble', { at: [0, 0, -.62], tint: st }); if (!l) { s.add(put(lathe([[.12, 0], [.12, .05], [.1, .07], [.07, .075]], 14, { hard: 34 }), { rot: [-PI / 2, 0, 0], at: [0, .15, -.86] }), 'verdigris', { tint: bronze({ seed: 36, size: .3 }) }); s.add(tube([[0, .15, -.86, .07], [0, .14, -1.08, .07], [0, .06, -1.3, .07], [0, -.12, -1.46, .07]], 9, { cap: false }), 'verdigris', { tint: bronze({ seed: 37, size: .3 }) }); }
  return s.shade({ reach: .5, dark: .26 });
});

// The fork on the tower's top; it turns about y, y 0 is the race it stands on. The mirror's axle lies along x at y 4.
part('helio_yoke', l => {
  const s = new Shape(), br = bronze({ seed: 41, size: 1.2 }), gold = leaf({ seed: 42 });
  s.add(lathe(by(l, [[0, 0], [1.86, 0], [1.86, .1], [1.8, .14], [1.62, .15]], [[1.86, 0], [1.8, .14], [1.6, .15]], [[1.85, 0], [1.5, .42], [0, .5]]), by(l, 40, 16, 8), { hard: 34 }), 'verdigris', { tint: br });
  if (l < 2) { s.add(by(l, cog(1.62, 1.74, .15, .34, 48, 1.2), cylinder(1.68, .34, 16)), 'verdigris', { tint: bronze({ seed: 43, worn: (x, y, z) => smooth(1.6, 1.74, hyp(x, z)) * .5 }) }); s.add(lathe(by(l, [[1.22, .34], [1.22, .4], [1.16, .43], [.95, .47], [.6, .6], [0, .63]], [[1.2, .34], [0, .62]]), by(l, 28, 12), { hard: 34 }), 'verdigris', { tint: br }); }
  // two arms like a lyre's, I in section, thick at the root
  const line = [[0, .42], [1.15, .43], [2.05, .62], [2.8, 1.08], [3.38, 1.85], [3.68, 2.7], [3.8, 3.4], [3.82, 4]], N = by(l, 14, 6, 4), P = t => { const f = clamp(t * 7, 0, 6.999), k = f | 0, u = f - k, g = i => line[clamp(i, 0, 7)]; return [0, 1].map(q => .5 * (2 * g(k)[q] + (g(k + 1)[q] - g(k - 1)[q]) * u + (2 * g(k - 1)[q] - 5 * g(k)[q] + 4 * g(k + 1)[q] - g(k + 2)[q]) * u * u + (3 * g(k)[q] - g(k - 1)[q] - 3 * g(k + 1)[q] + g(k + 2)[q]) * u ** 3)); };
  const I = by(l, [[-.2, -.36], [.2, -.36], [.2, -.22], [.09, -.17], [.09, .17], [.2, .22], [.2, .36], [-.2, .36], [-.2, .22], [-.09, .17], [-.09, -.17], [-.2, -.22]], [[-.2, -.34], [.2, -.34], [.2, .34], [-.2, .34]], [[-.2, -.3], [.2, -.3], [0, .36]]);
  for (const q of [-1, 1]) {
    s.add(sweep(range(N + 1).map(k => { const t = k / N, [x, y] = P(t), [a, b] = P(Math.min(1, t + .02)), [c, d] = P(Math.max(0, t - .02)), L = hyp(a - c, b - d) || 1, w = lerp(1.35, .82, smooth(0, .9, t)); return { p: [q * x, y, 0], x: [q * (b - d) / L, -(a - c) / L, 0], y: [0, 0, 1], k: [w * .95, w] }; }), I, { hard: 30 }), 'verdigris', { tint: bronze({ seed: 44 + q, worn: (x, y, z, nx, ny, nz) => .3 * smooth(.2, .35, Math.abs(z)) }) });
    // the bearing, a gold sun on its cap, a horn of flame above it
    const ax = q > 0 ? -PI / 2 : PI / 2, hub = by(l, [[0, -.26], [.44, -.26], [.52, -.2], [.52, .16], [.46, .22], [.4, .22], [.4, .28], [.34, .32]], [[0, -.26], [.52, -.22], [.52, .18], [.36, .3]], [[0, -.24], [.52, -.2], [.45, .28], [0, .3]]);
    s.add(put(lathe(hub, by(l, 20, 10, 6), { hard: 34 }), { rot: [0, 0, ax], at: [q * 3.82, 4, 0] }), 'verdigris', { tint: br });
    if (l < 2) s.add(put(lathe(by(l, [[.34, .32], [.3, .36], [.2, .37], [.18, .42], [0, .47]], [[.34, .3], [0, .45]]), by(l, 20, 8), { hard: 30 }), { rot: [0, 0, ax], at: [q * 3.82, 4, 0] }), 'gold', { tint: gold });
    s.add(put(blade(by(l, [[0, .2, .16], [.35, .26, .17], [.8, .2, .12, .05 * q], [1.3, .1, .07, .02 * q], [1.75, 0, 0, -.1 * q]], [[0, .2, .16], [.7, .22, .14, .05 * q], [1.75, 0, 0, -.1 * q]], [[0, .24, .16], [1.75, 0, 0, -.1 * q]]), { back: 1 }), { at: [q * 3.82, 4.42, 0] }), 'gold', { tint: gold });
    if (!l) s.add(merge(range(8).map(k => put(cylinder(.05, .06, 6), { rot: [0, 0, ax], at: [q * (3.82 + .2), 4 + cos(k / 8 * TAU + .39) * .45, sin(k / 8 * TAU + .39) * .45] }))), 'verdigris', { tint: bronze({ seed: 3, worn: () => .4 }) });
  }
  if (l > 1) s.add(tube([[0, .3, -.7, .4], [0, 1.95, -1.45, .28]], 3), 'verdigris', { tint: br });
  // the pinion that tips the mirror: it bites the toothed arc on the mirror's back
  const c = [0, 4 - 2.6 * cos(.61), -2.6 * sin(.61)];
  if (l < 2) { for (const x of [-.3, .3]) s.add(sweep([{ p: [x - .05, 0, 0], x: [0, 0, 1], y: [0, 1, 0] }, { p: [x + .05, 0, 0], x: [0, 0, 1], y: [0, 1, 0] }], [[-1.25, .3], [-.35, .45], [c[2] + .26, c[1] + .1], [c[2] + .1, c[1] + .26], [c[2] - .14, c[1] + .24], [c[2] - .26, c[1] + .05]].reverse()), 'verdigris', { tint: br });
    s.add(by(l, put(cog(.2, .29, -.22, .22, 9, .06), { rot: [0, 0, PI / 2], at: c }), put(cylinder(.26, .44, 7), { rot: [0, 0, PI / 2], at: [.22, c[1], c[2]] })), 'verdigris', { tint: bronze({ seed: 46, worn: () => .6 }) });
    s.add(put(cylinder(.07, .9, 8), { rot: [0, 0, PI / 2], at: [.45, c[1], c[2]] }), 'verdigris', { tint: br }); }
  return s.shade({ reach: 1.4, dark: .26 });
});

// The mirror. Its pivot is the origin; it looks to +z and tips about x. dull: before it is turned, when the salt has it.
const dish = dull => l => {
  const s = new Shape(), r = rng(51), seg = by(l, 60, 24, 12);
  const salted = (x, y, z) => dull ? smooth(-.12, .3, fbm(x / 1.1, y / 1.1, z, 61, 3) + (-.1 - y * .09)) : 0;
  const coat = (t, shine = 0) => (x, y, z, ...n) => { let c = t(x, y, z, ...n); if (dull) c = mix3(mul3(c, [.82, .84, .84]), [1.05, 1.03, 1], salted(x, y, z) * .85); return c; };
  const br = coat(bronze({ seed: 52, size: 1, base: dull ? [1, 1, 1] : [1.1, 1, .86], worn: dull ? null : () => .25 })), gold = coat(leaf({ seed: 53, base: dull ? [.9, .9, .9] : [1.25, 1.15, 1] })), front = m => put(m, { rot: [PI / 2, 0, 0] });
  // rim and back
  s.add(front(lathe(by(l, [[2.98, -.13], [3.12, -.18], [3.22, -.13], [3.25, -.04], [3.25, .1], [3.21, .17], [3.12, .2], [3.03, .17], [2.98, .08], [2.98, -.13]], [[2.98, -.14], [3.2, -.15], [3.25, .1], [3.12, .2], [2.98, .1], [2.98, -.14]], [[2.95, -.15], [3.25, -.05], [3.1, .2], [2.95, .1]]), seg, { hard: 46 })), 'verdigris', { tint: br });
  s.add(front(flip(lathe(by(l, [[3, -.06], [2.2, -.1], [1.2, -.16], [.5, -.2], [0, -.2]], [[3, -.06], [1.2, -.16], [0, -.2]], [[3, -.1], [0, -.2]]), by(l, 40, 20, 12)))), 'verdigris', { tint: br });
  s.add(front(lathe(by(l, [[3, .02], [2.2, -.02], [1.3, -.04]], [[3, .02], [1.3, -.04]], [[3, .08], [1.35, .1]]), by(l, 40, 20, 12))), by(l, 'verdigris', 'verdigris', 'gold'), { tint: l > 1 ? gold : (x, y, z, ...n) => mul3(br(x, y, z, ...n), .45) });
  // the petals: twenty-four long ones of gold, twenty-four short ones of bronze upon their seams
  if (l < 2) {
    const n = 24, gone = dull ? [5, 11, 12, 16, 17] : [], caked = a => cos(a) + noise(a * 3, 1, 1, 65) * .9 < -.12; for (const k of range(n)) {
      const a = k / n * TAU, bent = dull && (k === 4 || k === 18) ? .16 : 0;
      if (!gone.includes(k)) s.add(spin(put(blade(by(l, [[1.36, .15, .1], [1.7, .22, .15], [2.3, .3, .15], [2.75, .31, .11], [2.98, .2, .07], [3.1, .04, .05]], [[1.36, .15, .1], [2.4, .32, .15], [3.08, .05, .05]])), { rot: [bent, 0, dull ? (r() - .5) * .03 : 0] }), a, [0, 0, .02]), dull && !l && caked(a) ? 'salt' : 'gold', { tint: dull ? caked(a) ? (x, y, z) => mul3([.98, .96, .92], .85 + noise(x * 3, y * 3, z, 64) * .25) : (...p) => mul3(gold(...p), [.86, .82, .76]) : gold, glow: dull ? 0 : (x, y) => .1 * smooth(3.1, 1.3, hyp(x, y)) });
      if (dull && (k === 7 || k === 15 || k === 22)) continue;
      s.add(spin(blade(by(l, [[1.34, .1, .15], [1.62, .16, .2], [1.95, .13, .19], [2.35, .02, .14]], [[1.34, .12, .16], [1.8, .14, .2], [2.35, .02, .14]])), a + PI / n, [0, 0, .02]), 'verdigris', { tint: dull ? br : coat(bronze({ seed: 54, worn: () => .8 })) });
    }
  }
  // the dark glass in its bezel
  s.add(front(lathe(by(l, [[1.22, .02], [1.44, .02], [1.46, .12], [1.42, .2], [1.35, .24], [1.27, .22], [1.22, .16]], [[1.22, .02], [1.46, .05], [1.42, .2], [1.24, .2]], [[1.45, .08], [1.3, .24], [1.2, .15]]), by(l, 40, 20, 12), { hard: 46 })), 'gold', { tint: gold });
  if (!l) s.add(merge(range(24).map(k => spin(put(box(.07, .07, .05, .016), { at: [0, 1.31, .22] }), (k + .5) / 24 * TAU))), 'verdigris', { tint: br });
  s.add(boxUV(front(lathe(by(l, [[1.24, .1], [1.05, .17], [.78, .235], [.45, .275], [.2, .29], [0, .295]], [[1.24, .1], [.7, .24], [0, .295]], [[1.24, .12], [0, .3]]), by(l, 32, 16, 10)))), 'marble', { tint: (x, y, z, ...n) => dull ? mix3([.16, .15, .16], [.95, .94, .92], smooth(-.25, .25, fbm(x * 1.6, y * 1.6, 0, 63, 3) - y * .15) * .9) : glass(.045)(x, y, z, ...n), glow: 0 });
  // its back: twelve ribs run out from a boss, a hoop ties them; the axle; the toothed arc by which it is tipped
  if (l < 2) {
    s.add(merge(range(12).map(k => spin(put(blade([[.4, .09, .22], [1.8, .075, .17], [2.98, .05, .07]]), { rot: [0, PI, 0], at: [0, 0, -.1] }), (k + .5) / 12 * TAU))), 'verdigris', { tint: br });
    if (!l) s.add(front(lathe([[2.02, -.1], [2.05, -.27], [2.15, -.27], [2.18, -.1]].reverse().map(([a, b]) => [a, b]), 40)), 'verdigris', { tint: br });
    s.add(put(lathe(by(l, [[.55, .1], [.55, .3], [.48, .36], [.3, .38], [.26, .5], [0, .54]], [[.55, .1], [.5, .36], [0, .5]]), by(l, 20, 10), { hard: 34 }), { rot: [-PI / 2, 0, 0] }), 'verdigris', { tint: br });
  }
  for (const q of [-1, 1]) s.add(put(lathe(by(l, [[.38, -.1], [.38, .12], [.3, .16], [.3, .3], [.24, .34], [.24, .66], [0, .66]], [[.38, -.1], [.36, .14], [.25, .2], [.25, .66]], [[.32, -.1], [.26, .66]]), by(l, 14, 8, 5), { hard: 34 }), { rot: [0, 0, -q * PI / 2], at: [q * 3.1, 0, 0] }), 'verdigris', { tint: br });
  const A = 2.32, a0 = .09, a1 = PI - .09, P = (a, r) => [0, -cos(a) * r, -sin(a) * r], NA = by(l, 26, 10, 5);
  s.add(sweep(range(NA + 1).map(k => { const a = lerp(a0, a1, k / NA); return { p: [0, 0, 0].map((v, i) => P(a, A - .09)[i]), x: P(a, 1), y: [1, 0, 0] }; }), by(l, [[-.09, -.13], [.07, -.13], [.07, .13], [-.09, .13]], [[-.09, -.12], [.09, -.12], [.09, .12], [-.09, .12]], [[-.09, -.12], [.09, 0], [-.09, .12]])), 'verdigris', { tint: br });
  if (!l) s.add(merge(range(46).map(k => { const a = lerp(a0 + .02, a1 - .02, k / 45); return sweep([-.1, .1].map(x => ({ p: [x, 0, 0], x: [0, -sin(a), cos(a)].map(v => -v), y: P(a, 1) })), [[-.05, A - .04], [.05, A - .04], [.022, A + .06], [-.022, A + .06]]); })), 'verdigris', { tint: dull ? br : coat(bronze({ seed: 55, worn: () => .7 })) });
  if (l < 2) for (const a of [PI / 4, PI / 2, PI * 3 / 4]) s.add(tube([[...P(a, .3), .075], [...P(a, 1.2), .06], [...P(a, A - .15), .085]], by(l, 7, 4), { cap: false }), 'verdigris', { tint: br });
  // salt: it runs over the lower half and hangs from every edge
  if (dull && l < 2) {
    // (one crust, thick at the foot of the bowl, that dives under the petals where it ends: its edge is wherever they come through)
    const thick = (x, y) => { const f = fbm(x * .9, y * .9, 1, 66, 3) * .75 + noise(x * 3.1, y * 3.1, 2, 67) * .16; return smooth(.12, .85, f + .32 - y * .34 - 1.05 * smooth(2.95, 3.3, hyp(x, y))) * (.34 + .16 * noise(x * 2.3, y * 2.3, 3, 68)); };
    if (!l) { const U = 34, V = 9, m = { p: [], n: [], uv: [], i: [] }; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const a = PI + (i / U - .5) * 3.7, r = lerp(.75, 3.12, (j / V) ** .8) + noise(i * .9, j * 1.3, 0, 69) * .09, x = sin(a) * r, y = cos(a) * r; m.p.push(x, y, .02 + thick(x, y)); m.n.push(0, 0, 1); m.uv.push(x, y); if (i < U && j < V) { const k = j * (U + 1) + i, q = k + U + 1; m.i.push(...((i + j) % 2 ? [k, q, k + 1, k + 1, q, q + 1] : [k, q, q + 1, k, q + 1, k + 1])); } }
      // (what lies wholly under the petals is not made)
      const over = v => m.p[v * 3 + 2] > .1, kept = []; for (let k = 0; k < m.i.length; k += 3) if (over(m.i[k]) || over(m.i[k + 1]) || over(m.i[k + 2])) kept.push(m.i[k], m.i[k + 1], m.i[k + 2]);
      const A = m.i.slice(0, 3).map(v => m.p.slice(v * 3, v * 3 + 3)), up = (A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[1][1] - A[0][1]) * (A[2][0] - A[0][0]); if (up < 0) for (let k = 0; k < kept.length; k += 3) [kept[k + 1], kept[k + 2]] = [kept[k + 2], kept[k + 1]];
      s.add(normals(compact({ ...m, i: kept }), 60), 'salt', { tint: (x, y, z, ...n) => mul3(SALT, .82 + .5 * smooth(.02, .4, z) + noise(x * 4, y * 4, 1, 70) * .12) });
      s.add(thorns(range(30).map(k => { const a = PI + (r() - .5) * 2.1; return [sin(a) * 3.14, cos(a) * 3.14 - .04, .02 + (r() - .5) * .2, .2 + r() ** 2 * 1, .04 + r() * .04]; })), 'salt', { tint: SALT }); }
  }
  return s.shade({ reach: .9, dark: .26, ground: false });
};
part('helio_dish', dish(false));
part('helio_dish_dull', dish(true));

/* ================================================================ the Sun Altar */
// Three round steps, their risers cut with sun signs, gold let into the floor. One walks round it, never on it.
const STEP = [[7, .37], [6.05, .74], [5.1, 1.1]];
part('altar_dais', l => {
  const s = new Shape(), seg = by(l, 72, 30, 14), st = ivory({ seed: 71, size: 1.5, foot: .5, tide: 0, stain: .7 });
  const chips = (x, y, z) => { const a = Math.atan2(x, z), r = hyp(x, z), k = Math.max(0, noise(a * 7, r * .7, 3, 72) - .34) + Math.max(0, noise(a * 21, r, 9, 73) - .5) * .5; return [x * (1 - k * .045), y - k * .2, z * (1 - k * .045)]; };
  STEP.forEach(([r, h], k) => {
    const lo = k ? STEP[k - 1][1] : 0, inn = k < 2 ? STEP[k + 1][0] - .12 : 0;
    // tread and nosing; its riser a band of signs set back beneath it
    const top = by(l, [[r - .1, h - .1], [r - .02, h - .1], [r, h - .08], [r, h - .03], [r - .04, h], [r - .5, h], ...(k < 2 ? [[inn, h]] : [[3.8, h], [2.4, h], [1.1, h], [0, h]])], [[r - .06, h - .1], [r, h - .07], [r - .04, h], [inn, h]], [[r, lo], [r, h], [inn, h]]);
    const m = lathe(top, seg, { hard: 30 }); s.add(l ? m : warp(m, (x, y, z) => hyp(x, z) > r - .3 ? chips(x, y, z) : [x, y, z], 30), 'marble', { tint: st });
    if (l < 2) s.add(lathe([[r - .075, lo - .01], [r - .075, h - .1]], seg), 'glyph', { tint: ivory({ seed: 74 + k, foot: .3, tide: 0, stain: .9 }) });
  });
  // rays of gold in the floor, and round them the ring the shadow of the lens falls on
  const y = 1.1; if (l < 2) for (const k of range(24)) { const a = (k + .5) / 24 * TAU, long = k % 2; s.add(put(spin(blade(by(l, [[1.7, .12, .025], [3, .1, .025], [long ? 4.6 : 3.7, .012, .012]], [[1.7, .12, .02], [long ? 4.6 : 3.7, .012, .012]])), a), { rot: [-PI / 2, 0, 0], at: [0, y - .004, 0] }), k === 7 || k === 18 ? 'verdigris' : 'gold', { tint: k === 7 || k === 18 ? [.6, .55, .5] : leaf({ seed: 75 }) }); }
  if (l < 2) for (const [a, b] of [[1.35, 1.55], [4.72, 4.86]]) s.add(lathe([[b, y], [b, y + .02], [a, y + .02], [a, y]], by(l, 60, 30)), 'verdigris', { tint: bronze({ seed: 76, size: .7 }) });
  if (l < 2) s.add(skirt(circle(6.96, by(l, 76, 28)), .17, .5, 77), 'salt', { tint: SALT });
  if (!l) {
    const r = rng(9);
    s.add(merge(range(11).map(() => { const a = r() * TAU, R = r.range(7.1, 7.7), k = r.range(.1, .3); return put(box(k * 1.6, k * .7, k, k * .1), { at: [sin(a) * R, -.02, cos(a) * R], rot: [r.range(-.2, .2), r() * 6, r.range(-.2, .2)] }); })), 'marble', { tint: st });
  }
  return s.shade({ reach: 1, dark: .3 });
});

// A block of black stone, its top tipped toward the south (+z) so that from beside the dais one sees into its three hollows:
// they stand at x -1.12, 0, 1.12, their middles .9 m over its foot and .2 m before its middle.
const TABLE = { tip: .56, at: [0, .93, .1], r: .4, x: [-1.12, 0, 1.12] };
part('altar_table', l => {
  const s = new Shape(), { tip, at, r, x: X } = TABLE, n = [0, cos(tip), sin(tip)], g = (x, y, z) => { y -= at[1]; z -= at[2]; return [x, y * cos(tip) + z * sin(tip), z * cos(tip) - y * sin(tip)]; };      // into the slope's own space: x, up from it, down along it
  const black = (x, y, z, nx, ny, nz) => { const f = fbm(x * 1.3, y * 1.3, z * 1.3, 81, 3), e = smooth(.25, 0, y + noise(x * 3, 0, z * 3, 82) * .15); return mix3(mul3([.13, .12, .13], 1 + f * .5), mul3(SALT, .8), clamp(e * .9 + smooth(.42, .65, noise(x * 2.4, y * 1.2, z * 2.4, 83)) * .07)); };
  if (l > 1) { s.add(warp(box(3.8, 1.32, 1.7), (x, y, z) => [x, y > 1 ? at[1] - (z - at[2]) * Math.tan(tip) : y, z], 30), 'marble', { tint: [.1, .09, .1] }); for (const x of X) s.add(put(lathe([[r + .1, .05], [r - .05, .06], [0, .05]], 6), { rot: [tip, 0, 0], at: [x, at[1], at[2]] }), 'gold', { tint: [.8, .7, .6] }); return s.shade({ reach: 1 }); }
  const body = S.both(S.box([1.9, .8, .85], [0, .6, 0], .05), (x, y, z) => (x * 0 + g(x, y, z)[1])), foot = S.box([2.05, .11, 1], [0, .1, 0], .03), neck = S.box([1.86, .035, .81], [0, .245, 0], 0);
  const waist = S.shell(S.box([1.93, .035, .88], [0, .28, 0], 0), .02), bowls = X.map(x => (a, b, c) => { const q = g(a, b, c); return Math.max(hyp(q[0] - x, (q[1] - .05) * 1.35, q[2]) - r, -1); });
  const f = S.union(foot, S.cut(S.rough(body, .012, .22, 84, 3), waist, ...bowls));
  s.add(less(carve(f, [-2.15, -.08, -1.1], [2.15, 1.5, 1.1], by(l, .045, .08), 0, { floor: true }), by(l, 1750, 480), l, .006), 'marble', { tint: (x, y, z, ...N) => { const q = g(x, y, z), d = Math.min(...X.map(v => hyp(q[0] - v, q[2]))); return mul3(black(x, y, z, ...N), d < r * .97 && q[1] < -.02 ? .6 : 1); } });
  // round each hollow a rim of gold, and at its bottom what belongs there: the whole sun, the half, the last sliver
  const rim = lathe(by(l, [[r - .015, -.02], [r + .075, -.01], [r + .08, .02], [r + .05, .035], [r + .01, .02], [r - .015, -.02]], [[r + .08, -.01], [r + .05, .035], [r - .01, -.01]]), by(l, 26, 12), { hard: 50 }), gold = leaf({ seed: 85, size: .4 }), lay = (m, x, up = 0) => put(m, { rot: [tip, 0, 0], at: [x, at[1] + up * n[1], at[2] + up * n[2]] });
  X.forEach((x, k) => {
    s.add(lay(rim, x), 'gold', { tint: gold }); if (l) return;
    s.add(lay(put([lathe([[.17, 0], [.16, .025], [0, .035]], 18), lathe([[.17, 0], [.16, .025], [0, .035]], 10, { from: -PI / 2, sweep: PI }), arcFlat(.17, .1)][k], { at: [0, -.262 + (k ? .01 : 0), 0] }), x), 'gold', { tint: mul3([1.2, 1.1, .9], .75) });
    s.add(lay(put(merge(range(16).map(j => spin(blade([[r + .1, .016, .012], [r + (j % 2 ? .19 : .15), .003, .006]]), j / 16 * TAU))), { rot: [-PI / 2, 0, 0] }), x, .004), 'gold', { tint: gold });
  });
  if (!l) s.add(skirt(oblong(2.03, .98, .24), .16, .2, 86), 'salt', { tint: SALT });
  return s.shade({ reach: .9, dark: .26 });
});
// a crescent lying flat: the sun's last sliver
function arcFlat(R, r) { const m = blank(), P = range(13).map(k => { const a = lerp(-1.15, 1.15, k / 12); return [sin(a) * R, cos(a) * R]; }), Q = range(13).map(k => { const a = lerp(-1.15, 1.15, k / 12), w = R - (R - r) * cos(a * PI / 2.3) * 1.1; return [sin(a) * w, cos(a) * w]; }); for (let k = 0; k < 12; k++) face(m, [[Q[k][0], .03, Q[k][1]], [P[k][0], .03, P[k][1]], [P[k + 1][0], .03, P[k + 1][1]], [Q[k + 1][0], .03, Q[k + 1][1]]]); return m; }

// One of the two arms of the giant who lies under the plaza. Its origin is the middle of its foot; it bends over toward -x and
// closes its hand on the ring: the ring's axis is at x -ARM, its outer edge at x 7 - ARM. The other arm is the same, turned.
const ARM = 12.5, HUNG = 22;
const chain = pts => limbOf(pts.map(([x, y, z, r]) => [x, y, z, r, 1]), { k: .5 });
function limbOf(pts, { k = 0 } = {}) {       // points [x, y, z, r, width]: a limb wider along z than deep
  const seg = pts.slice(1).map((b, i) => { const a = pts[i], d = sub(b, a); return { a, d, L: d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, b }; });
  return (x, y, z) => { let best = 1e9; for (const { a, b, d, L } of seg) { const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / L), r = lerp(a[3], b[3], t), w = lerp(a[4] ?? 1, b[4] ?? 1, t), px = x - a[0] - d[0] * t, py = y - a[1] - d[1] * t, pz = (z - a[2] - d[2] * t), q = hyp(px, py), e = hyp(q / r, pz / (r * w)), g = hyp(q / (r * r), pz / (r * r * w * w)), v = g > 1e-6 ? e * (e - 1) / g : -r; if (k && best < 1e8) { const h = clamp(.5 + .5 * (v - best) / k); best = lerp(v, best, h) - k * h * (1 - h); } else best = Math.min(best, v); } return best; };
}
part('altar_arm', l => {
  const s = new Shape(), q = 7 - ARM;                                        // q: where the ring's edge is
  // the forearm: a swelling of muscle below, two bones at the wrist, the hand bent in
  const bone = limbOf([[-.1, -1, 0, 1.85, 1.15], [.6, 3, 0, 2.15, 1.12], [1.25, 7, 0, 2.05, 1.12], [1.35, 11, 0, 1.5, 1.15], [.95, 14.5, 0, 1.08, 1.32], [.35, 17.6, 0, .98, 1.46]], { k: .7 });
  const cords = S.union(chain([[1.6, 0, 1.0, .9], [2.75, 5, 1.0, 1.2], [2.7, 8.5, .8, .9], [1.75, 13.5, .5, .36]]), chain([[-1.1, 0, -.7, .9], [-.85, 5, -1.0, 1.25], [.1, 9.5, -.9, .75], [.25, 14.2, -.6, .33]]), chain([[1.4, 0, -1.6, .8], [2.4, 6.5, -1.55, 1.0], [2.2, 10.5, -1.35, .55], [1.5, 15, -1.0, .33]]), chain([[-.9, 1, 1.2, .8], [-.55, 6, 1.45, 1.1], [.35, 10.5, 1.25, .6], [.35, 15, .9, .33]]), S.ellipsoid([.55, .75, .6], [1.05, 17.1, -1.15]), S.ellipsoid([.45, .6, .5], [.9, 17.3, 1.15]));
  const Z = [-1.68, -.56, .56, 1.66], KN = [[-2.75, 22.55], [-3.0, 22.95], [-2.95, 22.9], [-2.6, 22.45]], palm = S.blend(.7, limbOf([[.35, 17.6, 0, 1.02, 1.45], [-.55, 19.6, 0, .92, 2.0], [-2.5, 22.1, 0, .74, 2.75]], { k: .5 }), S.ellipsoid([1, 1.5, .9], [-1.3, 19.6, 1.35]));
  const tendons = S.union(...Z.map((z, i) => S.limb([.95, 18.4, z * .45], [KN[i][0] + .45, KN[i][1] + .05, z], .3, .34)));
  // fingers over the ring's top, their tips on its inner lip; the thumb beneath it
  const L = [.94, 1.04, 1, .82], R = [.5, .53, .51, .43], fingers = Z.map((z, i) => { const [kx, ky] = KN[i], k = L[i], r = R[i], a = [q - .35 * k + [.3, 0, -.05, -.25][i], 23.8 + [-.22, .02, .16, .34][i]], b = [q - [.95, 1.2, 1.25, 1.3][i], 22.98 + [-.02, .02, .05, .1][i]], z1 = z * 1.03;
    return S.blend(.14, S.ellipsoid([r * 1.18, r * 1.12, r * 1.1], [kx, ky, z]), limbOf([[kx, ky, z, r * 1.04], [(kx + a[0]) / 2, (ky + a[1]) / 2 + .16, z, r * .92], [a[0], a[1], z1, r * .96]]), S.ellipsoid([r * 1.04, r * 1.04, r * 1.05], [a[0], a[1], z1]), limbOf([[a[0], a[1], z1, r * .92], [b[0], b[1], z1, r * .72]]), S.ellipsoid([r * .5, r * .22, r * .5], [b[0] - .1, b[1] + r * .52, z1])); });
  const thumb = S.blend(.22, limbOf([[-.6, 19, 1.5, .85], [-2.3, 20.3, 1.75, .68], [-3.9, 20.75, 1.45, .6]]), limbOf([[-3.9, 20.75, 1.45, .62], [q - .75, 21.12, .8, .43]]));
  const seams = [3.1, 6.3, 9.4, 12.3], nail = (x, y, z) => { let d = 9; for (const h of seams) d = Math.min(d, Math.abs(y - h - .07 * x) - .045); return Math.max(d, -9); };
  const soft = S.blend(.3, bone, cords), handF = S.blend(.22, palm, tendons), whole = S.blend(.18, S.blend(.5, soft, handF), S.union(...fingers), thumb);
  const form = l ? whole : (x, y, z) => { let d = whole(x, y, z); if (d > .8 || d < -.8) return d; if (y < 15) { const e = nail(x, y, z); if (e < .05) d = Math.max(d, -Math.max(e, -d - .11)); } return d + fbm(x / .9, y / 1.4, z / .9, 91, 2) * .05; };
  const tint = bronze({ seed: 92, size: 2.6, run: .8, base: [1.3, 1.3, 1.24], worn: (x, y, z, nx, ny) => y > 20 ? .28 * smooth(.2, .9, ny) : 0 });
  const dark = (x, y, z, ...N) => { let c = tint(x, y, z, ...N); if (y < 15.2) for (const h of seams) c = mul3(c, lerp(.42, 1, smooth(.03, .14, Math.abs(y - h - .07 * x)))); return mix3(c, [1.25, 1.24, 1.15], smooth(1.6, 0, y + noise(x, 0, z, 93)) * .5 + (y < TIDE ? .12 : 0)); };
  // the arm and its hand are thinned apart, or the forearm would eat the fingers' share
  const cut = 16.2, lo = [q - 2.2, -.35, -3], hi = [3.8, 24.8, 3], cell = by(l, .13, .2, .3);
  s.add(less(carve((x, y, z) => Math.max(form(x, y, z), y - cut - .2), lo, [hi[0], cut + 1, hi[2]], by(l, .16, .26, .4), 0, { floor: true }), by(l, 3400, 750, 100), l, .006), 'verdigris', { tint: dark });
  s.add(less(carve((x, y, z) => Math.max(form(x, y, z), cut - y), [lo[0], cut - 1, lo[2]], hi, cell), by(l, 4700, 1300, 210), l, .008), 'verdigris', { tint: dark });
  // rivets along the seams, a bracelet of gold and bronze at the wrist
  const axis = y => { const k = clamp((y - 13) / 3); return [lerp(1.12, .66, k), lerp(1.3, 1.08, k), lerp(1.24, 1.4, k)]; };
  const cuff = (y0, y1, out, layer, tn) => { const pr = by(l, [[0, 0], [out, .08], [out + .06, .2], [out + .06, (y1 - y0) - .2], [out, (y1 - y0) - .08], [0, y1 - y0]], [[0, 0], [out + .05, .15], [out + .05, y1 - y0 - .15], [0, y1 - y0]], [[out, 0], [out, y1 - y0]]), n = by(l, 34, 14, 7), m = blank(), pt = (j, k) => { const y = y0 + pr[j][1], [cx, r, w] = axis(y), a = k / n * TAU, R = r + .12 + pr[j][0]; return [cx + sin(a) * R, y - (sin(a) * R) * .13, cos(a) * (r * w + .12 + pr[j][0])]; }; for (let j = 0; j + 1 < pr.length; j++) for (let k = 0; k < n; k++) face(m, [pt(j, k), pt(j, k + 1), pt(j + 1, k + 1), pt(j + 1, k)]); s.add(boxUV(normals(m, 34)), layer, { tint: tn }); };
  cuff(13.2, 13.75, .16, 'gold', leaf({ seed: 94, size: 1.4 })); cuff(13.75, 15.5, .06, 'verdigris', bronze({ seed: 95, size: 1.2, worn: () => .3 })); cuff(15.5, 16.05, .16, 'gold', leaf({ seed: 96, size: 1.4 }));
  if (l < 2) { // a sun upon the cuff, looking away from the ring, and rays right round
    const w = [2.36, 14.45, 0]; s.add(put(lathe([[.78, -.35], [.78, .02], [.7, .1], [.5, .08], [.45, .12], [.3, .24], [0, .32]], by(l, 22, 10), { hard: 34 }), { rot: [0, 0, -PI / 2 - .12], at: [w[0] - .05, w[1], w[2]] }), 'gold', { tint: leaf({ seed: 97 }) });
    if (!l) s.add(merge(range(20).filter(k => k).map(k => { const a = PI / 2 + k / 20 * TAU, [cx, r, ww] = axis(14.6), R = r + .2; return put(blade([[0, .17, .1], [1.15, .02, .05]]), { rot: [-.04, Math.atan2(sin(a) * ww, cos(a)), 0], at: [cx + sin(a) * R, 14.02 - sin(a) * R * .13, cos(a) * (r * ww + .16)] }); })), 'gold', { tint: leaf({ seed: 98 }) });
  }
  if (!l) s.add(merge(seams.slice(0, 4).flatMap((h, j) => range(14).map(k => { const a = k / 14 * TAU + j, d = [sin(a), 0, cos(a)]; let R = 0; while (R < 4 && whole(.9 + d[0] * R, h + .3, d[2] * R) < 0) R += .04; return put(lathe([[.09, 0], [.075, .06], [0, .085]], 5), { rot: [PI / 2, a, 0], at: [.9 + d[0] * (R - .03), h + .3 + .07 * d[0] * R, d[2] * (R - .03)] }); }))), 'verdigris', { tint: bronze({ seed: 99, worn: () => .35 }) });
  // where it broke through the paving: slabs thrown up all round it, rubble, salt
  const r = rng(19), st = ivory({ seed: 90, foot: .4, tide: 0 }), N = by(l, 13, 9, 6);
  for (const k of range(N)) { const a = (k + r() * .4) / N * TAU, R = r.range(2.9, 3.35), w = r.range(1.1, 1.7), t = r.range(.25, .75); s.add(put(box(w, .3, r.range(1.2, 1.8), l ? 0 : .05), { rot: [-t, a, r.range(-.15, .15)], at: [.35 + sin(a) * R, .1 + .28 * t, cos(a) * R] }), 'marble', { tint: st }); }
  if (!l) { s.add(merge(range(16).map(() => { const a = r() * TAU, R = r.range(3.4, 4.7), k = r.range(.12, .42); return put(box(k * 1.4, k * .8, k, k * .12), { rot: [r.range(-.4, .4), r() * 6, r.range(-.4, .4)], at: [.35 + sin(a) * R, -.03, cos(a) * R] }); })), 'marble', { tint: st }); }
  if (l < 2) s.add(skirt(circle(2.35, by(l, 26, 14), .4), .9, 1.2, 97), 'salt', { tint: SALT });
  return s.shade({ reach: 3, dark: .22 });
});

// The lens ring, lying level: 14 m across, its origin in its middle (y 0 is half its height). Gold outside, cut with rays, a
// crown of flames on it but where the hands take hold (at x -7 and 7), teeth on its underside, twelve claws that hold the glass.
part('lens_ring', l => {
  const s = new Shape(), seg = by(l, 84, 36, 16), gold = leaf({ seed: 101, size: 1.6 }), br = bronze({ seed: 102, size: 1.6 });
  s.add(lathe(by(l, [[6.72, -.44], [6.86, -.42], [6.92, -.34], [6.88, -.28], [6.88, .2], [6.92, .26], [7, .32], [7, .4], [6.92, .45], [6.6, .45]], [[6.72, -.44], [6.92, -.36], [6.88, .2], [7, .34], [6.9, .45], [6.6, .45]], [[6.7, -.44], [7, .3], [6.6, .45]]), seg, { hard: 30 }), 'gold', { tint: gold });
  s.add(lathe(by(l, [[6.6, .45], [6.55, .4], [6.12, .4], [6.06, .45], [5.9, .45], [5.8, .34], [5.8, .12], [5.92, .06], [5.92, -.1], [5.8, -.16], [5.8, -.3], [5.88, -.38], [6.08, -.38], [6.1, -.46], [6.3, -.46], [6.32, -.38], [6.62, -.38], [6.66, -.44], [6.72, -.44]], [[6.6, .45], [5.9, .45], [5.8, .3], [5.8, -.3], [5.9, -.4], [6.72, -.44]], [[6.6, .45], [5.8, .3], [5.85, -.4], [6.7, -.44]]), seg, { hard: 30 }), 'verdigris', { tint: br });
  if (l < 2) {
    // rays right round the outside, alternately long and short; studs over them
    const n = by(l, 72, 36); s.add(merge(range(n).map(k => put(blade([[0, .16, .07], [k % 2 ? .3 : .42, .015, .03]]), { rot: [0, k / n * TAU, 0], at: [sin(k / n * TAU) * 6.87, -.24, cos(k / n * TAU) * 6.87] }))), 'verdigris', { tint: bronze({ seed: 103, worn: () => .45 }) });
    const free = range(48).filter(k => Math.abs(cos((k + .5) / 48 * TAU)) > .42);             // (the hands hold it at x -7 and 7)
    s.add(merge(free.map((k, i) => { const a = (k + .5) / 48 * TAU, h = [1.15, .62, .85, .62][k % 4] * (i % 13 === 5 ? .45 : 1); return put(blade(by(l, [[0, .1, .06], [h * .35, .15, .07, .02], [h * .7, .08, .04, -.03], [h, .002, .01, .03]], [[0, .13, .06], [h, .002, .01]]), { back: 1 }), { rot: [.12, a, 0], at: [sin(a) * 6.78, .43, cos(a) * 6.78] }); })), 'gold', { tint: gold });
    // teeth below, the wheel it was once turned by
    if (!l) s.add(merge(range(60).map(k => put(box(.24, .12, .22, 0), { rot: [0, k / 60 * TAU, 0], at: [sin(k / 60 * TAU) * 6.47, -.5, cos(k / 60 * TAU) * 6.47] }))), 'verdigris', { tint: bronze({ seed: 104, worn: () => .3 }) });
    // the claws
    for (const k of range(12)) { const a = (k + .5) / 12 * TAU; for (const y of [-1, 1]) s.add(put(blade([[0, .2, .16], [.4, .17, .15], [.85, .05, .06]], { back: 1 }), { rot: [y > 0 ? -PI / 2 + .1 : -PI / 2 - .1, a + PI, 0], at: [sin(a) * 5.95, y * .3, cos(a) * 5.95] }), 'gold', { tint: gold }); }
  }
  if (!l) { const r = rng(6); s.add(thorns(range(34).map(k => { const a = [.4, 3.3, 5.2][k % 3] + (r() - .5) * 1.1, R = k % 2 ? 6.8 : 5.95; return [sin(a) * R, -.38, cos(a) * R, .25 + r() ** 2 * 1.5, .05 + r() * .06]; })), 'salt', { tint: SALT }); }
  return s.shade({ reach: 1, dark: .28, ground: false });
});

// The lens: one dark crystal, ground like a lighthouse's into rings of prisms round a bull's eye, domed above and below. Its
// origin is its middle, as the ring's. lit: the same, burning.
const lens = lit => l => {
  const s = new Shape(), seg = by(l, 48, 28, 14), R = 5.86, h = r => .62 * (1 - (r / R) ** 2) + .05, steps = by(l, [5.86, 4.95, 4.1, 3.3, 2.5], [5.86, 4.35, 2.6], []), top = [];
  steps.forEach((r, k) => { const inn = (steps[k + 1] ?? (l ? 2.2 : 1.5)) + .03; top.push([r, h(r) - .1 * (k ? 1 : .4)], [(r + inn) / 2, h((r + inn) / 2)], [inn, h(inn) + .05]); });
  top.push(...by(l, [[1.5, h(1.5) - .1], [1.35, h(1.3) + .04], [.9, h(.9) + .11], [.45, h(.4) + .15], [0, h(0) + .16]], [[2.2, h(2.2) - .05], [1.1, h(1.1) + .08], [0, h(0) + .16]], [[R, .06], [3, h(3)], [0, h(0) + .1]]));
  const m = lathe(top, seg, { hard: 14 }), crest = (x, y, z) => smooth(-.1, .07, Math.abs(y) - h(hyp(x, z))), dress = lit ? { tint: (x, y, z) => mul3(mix3([1.9, 1.3, .6], [1.5, .62, .16], smooth(.5, R, hyp(x, z))), lerp(.35, 1, crest(x, y, z))), glow: (x, y, z) => lerp(.62, .22, smooth(0, R, hyp(x, z))) } : { tint: glass(.1) }; s.add(boxUV(m), 'marble', dress); s.add(boxUV(put(m, { scale: [1, -1, 1] })), 'marble', dress);
  return lit ? s : s.shade({ reach: .3, dark: .5, ground: false });
};
part('lens_glass', lens(0)); part('lens_glass_lit', lens(1));

// A stand for fire: three lion's legs, a hoop that ties them, a bowl. The flame burns at y 1.35.
part('altar_brazier', l => {
  const s = new Shape(), br = bronze({ seed: 111, size: .45 }), gold = leaf({ seed: 112, size: .4 });
  const leg = by(l, [[.37, .02, .07], [.4, .1, .065], [.34, .22, .035], [.27, .42, .03], [.24, .62, .034], [.27, .82, .045], [.34, .98, .055], [.4, 1.08, .06], [.4, 1.18, .045]], [[.4, .04, .07], [.27, .42, .035], [.25, .66, .035], [.4, 1.14, .055]], [[.4, 0, .06], [.25, .5, .05], [.4, 1.1, .06]]);
  for (const k of range(3)) { const a = k / 3 * TAU + PI, P = r => [sin(a) * r, cos(a) * r]; s.add(tube(leg.map(([r, y, w]) => { const [x, z] = P(r); return [x, y, z, w]; }), by(l, 7, 5, 3)), 'verdigris', { tint: br });
    if (!l) { const [x, z] = P(.44); s.add(merge([-1, 0, 1].map(q => put(lathe([[.045, 0], [.05, .03], [.035, .07], [0, .085]], 6), { at: [x + cos(a) * q * .055, 0, z - sin(a) * q * .055] }))), 'verdigris', { tint: br }); s.add(put(lathe([[.075, 0], [.07, .025], [.03, .045], [0, .05]], 9), { rot: [PI / 2 - .3, a, 0], at: [P(.44)[0], 1.08, P(.44)[1]] }), 'gold', { tint: gold }); } }
  if (l < 2) s.add(lathe([[.215, .5], [.25, .48], [.265, .52], [.25, .56], [.215, .54], [.215, .5]], by(l, 18, 9), { hard: 50 }), 'gold', { tint: gold });
  if (!l) s.add(put(lathe([[0, 0], [.03, .04], [.045, .09], [.03, .13], [.05, .16], [0, .2]], 8), { at: [0, .43, 0] }), 'verdigris', { tint: br });
  s.add(lathe(by(l, [[0, 1.0], [.13, 1.01], [.3, 1.07], [.43, 1.17], [.49, 1.27], [.53, 1.3], [.545, 1.335], [.52, 1.36], [.48, 1.35], [.45, 1.3], [.36, 1.22], [.2, 1.17], [0, 1.16]], [[0, 1], [.3, 1.07], [.48, 1.25], [.54, 1.34], [.47, 1.33], [.3, 1.2], [0, 1.18]], [[.1, 1], [.54, 1.32], [0, 1.24]]), by(l, 24, 12, 6), { hard: 32 }), 'verdigris', { tint: (x, y, z, nx, ny, nz) => mul3(br(x, y, z, nx, ny, nz), ny > .2 && hyp(x, z) < .46 ? .35 : 1) });
  if (!l) s.add(merge(range(16).map(k => put(blade([[0, .055, .025], [.17, .008, .012]]), { rot: [.75, k / 16 * TAU, 0], at: [sin(k / 16 * TAU) * .37, 1.115, cos(k / 16 * TAU) * .37] }))), 'gold', { tint: gold });
  if (l < 2) { const r = rng(4); s.add(merge(range(by(l, 13, 5)).map(k => { const a = k * 2.4, R = .092 * Math.sqrt(k) + .02, q = r.range(.07, .13); return put(box(q * 1.3, q, q), { rot: [r() * 2, r() * 6, r() * 2], at: [sin(a) * R, 1.17 + r() * .05, cos(a) * R] }); })), 'rock', { tint: (x, y, z) => mul3([.34, .3, .3], 1 + noise(x * 20, y * 20, z * 20, 4) * .5) }); }
  return s.shade({ reach: .5, dark: .26 });
});
// The coals in it, alight: placed with the same numbers as the stand, only while its lamp burns.
part('altar_embers', l => {
  const s = new Shape(), r = rng(24), n = by(l, 16, 13, 6); s.add(merge(range(n).map(k => { const a = k * 2.4, R = .41 * Math.sqrt((k + .3) / n), q = r.range(.07, .14) * by(l, 1, 1.5, 2); return put(box(q * 1.4, q, q, l ? 0 : .014), { rot: [r() * 2, r() * 6, r() * 2], at: [sin(a) * R, -R * .05 + r() * .05, cos(a) * R] }); })), 'rock', { tint: (x, y, z, nx, ny) => mix3([2, .7, .2], [.5, .14, .06], smooth(-.2, .5, noise(x * 14, y * 14, z * 14, 7) + ny * .2)), glow: (x, y, z, nx, ny) => lerp(.95, .25, smooth(-.2, .5, noise(x * 14, y * 14, z * 14, 7) + ny * .2)) }); return s;
});

// A ray let into the plaza, 18 m long along z: its broad root (1.3 m) at z -9, turned to the altar, its tip at z 9.
part('altar_ray', l => {
  const s = new Shape(), n = by(l, 9, 3, 1), W = z => lerp(.65, .07, (z + 9) / 18), bar = (a, b, y0, y1, layer, tint) => { const m = blank(); for (const k of range(n)) { const z0 = lerp(-9, 9, k / n), z1 = lerp(-9, 9, (k + 1) / n), A = q => [W(q) * a, W(q) * b], [p, q] = A(z0), [u, v] = A(z1); face(m, [[p, y1, z0], [u, y1, z1], [v, y1, z1], [q, y1, z0]].map(([x, y, z]) => [x, y, z])); if (l < 2) { if (a <= -1) face(m, [[p, 0, z0], [u, 0, z1], [u, y1, z1], [p, y1, z0]]); if (b >= 1) face(m, [[q, y1, z0], [v, y1, z1], [v, 0, z1], [q, 0, z0]]); } } s.add(m, layer, { tint }); };
  const br = bronze({ seed: 121, size: 1.4 }), gold = (x, y, z, ...N) => mix3(leaf({ seed: 122, size: 1.2 })(x, y, z, ...N), [1.05, 1, .92], smooth(.2, .6, noise(x * .6, 0, z * .5, 123)) * .7);
  if (l > 1) bar(-1, 1, 0, .03, 'gold', mul3([1, .95, .85], .8)); else { bar(-1, -.8, 0, .03, 'verdigris', br); bar(-.8, .8, 0, .022, 'gold', gold); bar(.8, 1, 0, .03, 'verdigris', br); }
  for (const [z, w, d] of [[-9, W(-9), -1], [9, W(9), 1]]) { const m = blank(); face(m, d > 0 ? [[-w, 0, z], [w, 0, z], [w, .03, z], [-w, .03, z]] : [[w, 0, z], [-w, 0, z], [-w, .03, z], [w, .03, z]]); s.add(m, 'verdigris', { tint: br }); }
  return s;
});

/* ================================================================ the Sun Gate */
// Two giants in long robes lean with all their weight against the flanks of the gate, their heads bowed to the stone: they
// hold it shut, or they mourn. Made facing +z, their feet at the origin; way 0: both arms thrown up against the wall, one hand
// lost; way 1: the face hidden in the crook of an arm.
function leaner(way) {
  const q3 = (x, y, z) => [way ? -x : x, y, z], axis = y => y < 10.5 ? .9 * y / 10.5 : lerp(.9, 2.7, clamp((y - 10.5) / 6.5));
  const body = S.blend(1.1, S.limb([0, -.5, -.1], [0, 10.5, .8], 2.75, 1.95), S.limb([0, 10.5, .8], [0, 16.4, 2.4], 1.95, 2.0), S.limb([-2, 16.6, 2.6], [2, 16.6, 2.6], 1.35), S.limb(q3(1.1, 9.5, .3), q3(1.2, -.5, -2.6), 1.6, 1.7), S.limb(q3(-.9, 9.8, 1.4), q3(-1.0, 5.2, 3.0), 1.55, 1.35), S.limb(q3(-1, 5.2, 3.0), q3(-1.1, -.5, 2.3), 1.35, 1.6));
  const hood = S.blend(.7, S.move(S.ellipsoid([1.42, 1.95, 1.62], [0, 0, 0]), [0, 19.7, 4.2], 0, .55), S.limb([0, 20.2, 3.2], [0, 16.2, 1.5], 1.25, 1.85), S.limb([0, 20.9, 4.2], [0, 20.5, 5.7], 1.0, .62), S.limb([-.95, 20, 5.2], [-.7, 17.2, 4.9], .5, .4), S.limb([.95, 20, 5.2], [.7, 17.2, 4.9], .5, .4)), dark = S.move(S.ellipsoid([.86, 1.75, 1.5]), [0, 18.7, 5.6], 0, .25);
  const arm = (a, b, c, r) => S.blend(.35, S.limb(a, b, r, r * .82), S.limb(b, c, r * .84, r * .56)), hand = (c, up) => S.blend(.18, S.move(S.ellipsoid([.62, .95, .32]), c, 0, up), ...[-.42, -.14, .14, .42].map((x, i) => S.limb([c[0] + x, c[1] + .5, c[2] + .05], [c[0] + x * 1.25, c[1] + 1.75 - Math.abs(i - 1.4) * .22, c[2] + .28], .17, .13)));
  const sleeve = (a, b, c) => S.blend(.5, S.limb(a, b, .7, .4), S.limb(a, c, .55, .32), S.limb([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], c, .5, .32));
  const stub = S.rough((x, y, z) => Math.max(S.limb([2.5, 16.8, 2.9], [2.8, 20.4, 5.3], 1.12, .9)(x, y, z), (x - 2.7) * .35 + (y - 18.7) * .75 + (z - 4.6) * .55), .2, .55, 141, 3), limbs = way
    ? [arm([-2.5, 16.8, 2.9], [-2.7, 20.1, 4.7], [-2.3, 23.0, 5.3], 1.1), hand([-2.25, 23.4, 5.3], .1), arm([2.4, 16.7, 2.9], [2.6, 17.4, 5.2], [-.9, 18.7, 5.8], 1.1), sleeve([-2.7, 20, 4.6], [-2.3, 22.1, 5.1], [-2.7, 13.6, 3.2]), sleeve([2.5, 17.3, 5.1], [.2, 18, 5.6], [1.9, 11.6, 3.7])]
    : [arm([-2.5, 16.8, 2.9], [-2.75, 19.7, 4.8], [-2.2, 22.6, 5.4], 1.1), hand([-2.15, 23, 5.4], .1), stub, sleeve([-2.75, 19.6, 4.7], [-2.25, 21.8, 5.2], [-2.8, 12.8, 3]), sleeve([2.75, 18.8, 4.6], [2.7, 18.2, 4.2], [2.6, 12.4, 2.6])];
  // folds: they start at the shoulders, deepen as they fall, and gather where a knee stands out
  const fold = (x, y, z) => { const a = Math.atan2(x, z - axis(y)), k = smooth(16.5, 5, y), n = noise(Math.cos(a) * 1.4, y * .07, Math.sin(a) * 1.4, 142 + way), w = Math.abs(sin(a * 9 + n * 5 + y * .05)), v = Math.abs(sin(a * 4 - n * 3 + 1)); return (1 - w ** .75) * (.12 + .5 * k) * smooth(18, 14.5, y) + (1 - v ** .6) * .3 * k + Math.max(0, 1 - y / 1.6) * -.55; };
  const drop = (x, y, z) => (1 - Math.abs(sin(x * 3.4 + z * 2.2 + noise(x, y * .2, z, 145) * 2)) ** .7) * .14;          // finer ones in what hangs from the arms
  const all = S.union(...limbs);
  return { dark, field: (x, y, z) => { let d = body(x, y, z); if (d < 1.4) d += fold(x, y, z); const h = hood(x, y, z), a = all(x, y, z) + (y < 19 ? drop(x, y, z) : 0); const j = (p, q, k) => { const t = clamp(.5 + .5 * (q - p) / k); return lerp(q, p, t) - k * t * (1 - t); }; d = j(d, h + (y < 19 ? (1 - Math.abs(sin(Math.atan2(x, z - 2.6) * 6)) ** .7) * .16 : 0), .35); d = Math.max(d, -dark(x, y, z)); d = j(d, a, .3); return Math.max(d, -y); } };
}
const PORTAL = { half: 4.5, head: 20, front: 5, back: -4, door: 1.4 };
part('gate_portal', l => {
  const s = new Shape(), st = ivory({ seed: 131, size: 2.6, foot: 1.6, stain: .75 }), r = rng(47), { back } = PORTAL;
  // the front, block by block: how far each stands out (z), nothing where the way leads through or where it has fallen
  const gone = (x, y) => x > 11.2 && y > 28.2 || x > 9.6 && y > 31.6 || x < -13 && y > 31;
  const Z = (x, y) => {
    const a = Math.abs(x); if (gone(x, y)) return null;
    if (a < 4.5 && y < 20) return null;
    if (y < 23.4 && a < 7.8) return a < 5.3 && y < 20.8 ? 2.6 : a < 6.1 && y < 21.6 ? 3.5 : a < 6.9 && y < 22.4 ? 4.3 : 5;
    if (a < 7.8) { if (y < 25.2) return 4.7; if (y < 26) return 5.35; if (y < 26.9) return 5.8; }
    if (y < 2.4) return a < 15 ? 2.9 : null;
    if (y < 33.4) return a < 5.7 && y > 26.9 ? 1.6 : a < (y < 13 ? 15 : y < 26 ? 14.5 : 14) ? (a > 12.2 ? 2.4 : a > 9 ? 1.5 : 2.4) : null;       // (a shallow bay behind each giant)
    if (y < 34.3) return a < 14.4 ? 3.0 : null; if (y < 35.1) return a < 14.8 ? 3.7 : null;
    if (y < 36.8) return a < 10.4 ? 2.1 : null; return a < 5.6 ? 1.5 : null;
  };
  const ys = by(l, [0, 1.3, 2.4, 4.6, 6.7, 8.9, 11, 13, 15.2, 17.5, 20, 20.8, 21.6, 22.4, 23.4, 25.2, 26, 26.9, 28.2, 30.1, 31.6, 33.4, 34.3, 35.1, 36.8, 37.9], [0, 2.4, 6.7, 11, 13, 17.5, 20, 20.8, 21.6, 22.4, 23.4, 25.2, 26, 26.9, 28.2, 31.6, 33.4, 34.3, 35.1, 36.8, 37.9], [0, 20, 23.4, 26.9, 28.2, 33.4, 35.1, 37.9]);
  const cuts = y => { const e = [4.5, 7.8]; if (y < 23.4 && l < 2) e.push(5.3, 6.1, 6.9); if (y > 26.9 && y < 33.4) e.push(5.7); if (y < 33.4 && l < 2) e.push(9, 12.2); if (y > 35 && y < 36.8) e.push(10.4); if (y > 36.8) e.push(5.6); e.push(y < 13 || l > 1 ? 15 : y < 26 ? 14.5 : y < 33.4 ? 14 : y < 34.3 ? 14.4 : 14.8, 11.2, 9.6, 13); const all = [...new Set(e.flatMap(v => [v, -v]))].sort((a, b) => a - b); return all.filter(v => Math.abs(v) <= 15.01 && (![9.6, 11.2, 13].includes(Math.abs(v)) || y > 26 && v > 0 || v === -13 && y > 31 && y < 35.1)); };
  const bands = off => ys.slice(1).map((y1, k) => { const y0 = ys[k], y = (y0 + y1) / 2, c = course(y0, y1, cuts(y), by(l, 2.7, 6, 40), (x, yy) => { const z = Z(off * x, yy); return z === null ? null : off > 0 ? z + (l ? 0 : (r() - .5) * .07) : -back; }, l ? null : r); return c; });
  const front = facade(bands(1), { b: by(l, .1, 0), back, rough: by(l, .04, 0), chip: by(l, .3, 0), seed: 48 }), rear = put(facade(bands(-1), { b: 0, back: -back }), { rot: [0, PI, 0] });
  s.add(l ? front : split(front, 6), 'marble', { tint: (x, y, z, ...N) => mul3(st(x, y, z, ...N), z < back + 6.8 && Math.abs(x) < 4.6 && y < 20.1 ? .8 : 1) }); s.add(rear, 'marble', { tint: st });
  // sun signs: up both jambs and across the lintel
  const gl = ivory({ seed: 132, size: 2, stain: .8 }), strip = (w, h, x, y, z) => s.add(split(box(w, h, .16, 0), l ? 30 : 5), 'glyph', { at: [x, y, z], tint: gl });
  if (l < 2) { for (const q of [-1, 1]) strip(.62, 19.4, q * 7.35, 2.6, 5); strip(15, 1.5, 0, 23.55, 4.74); }
  // over the lintel a sun half risen in a round-headed bay: arches, fan of rays, disc
  const at = [0, 26.95, 1.6], half = [-PI / 2, PI / 2], n = by(l, 26, 12, 6);
  s.add(arcUV(arc(by(l, [[4.95, 0], [5.75, 0], [5.75, 1.7], [5.6, 1.85], [5.3, 1.85], [5.2, 1.6], [5.0, 1.5]], [[5, 0], [5.75, 0], [5.75, 1.8], [5.1, 1.6]], [[5, 0], [5.75, 0], [5.75, 1.8], [5.1, 1.6]]), ...half, n), 5.4), 'marble', { at, tint: st });
  for (const q of [-1, 1]) if (l < 2) { const m = blank(), P = range(9).map(k => { const a = k / 8 * PI / 2; return [q * sin(a) * 5.75, 26.95 + cos(a) * 5.75, 1.6 + 1.1]; }); const c = [q * 5.75, 33.4, 2.7]; for (let k = 0; k < 8; k++) { const f = [c, P[k], P[k + 1]]; face(m, q > 0 ? f.reverse() : f); } s.add(m, 'marble', { tint: st }); }
  if (l < 2) s.add(merge(range(by(l, 17, 9)).map(k => { const N = by(l, 16, 8), a = (k / N - .5) * PI * .96; return spin(blade(by(l, [[1.9, .22, .34], [3.4, .3, .4], [k % 2 ? 4.0 : 4.8, .04, .08]], [[1.9, .3, .34], [4.7, .05, .08]])), a); })), 'gold', { at, tint: leaf({ seed: 133, size: 2 }) });
  s.add(put(lathe(by(l, [[1.95, 0], [1.95, .4], [1.8, .52], [1.55, .5], [1.45, .56], [.9, .85], [0, 1]], [[1.95, 0], [1.9, .45], [0, 1]], [[4.4, 0], [1.9, .5], [0, 1]]), by(l, 22, 12, 6), { from: PI / 2, sweep: PI, hard: 32 }), { rot: [PI / 2, 0, 0] }), 'gold', { at: [at[0], at[1], at[2]], tint: leaf({ seed: 134, size: 2 }), rot: [0, 0, 0] });
  // the cradle on top in which the gold ring stands (see gate_ring)
  for (const q of [-1, 1]) s.add(box(1.5, 1.7, 2.2, l ? 0 : .1), 'marble', { at: [q * 2.1, 37.7, .1], rot: [0, 0, q * .12], tint: st });
  // the giants on their plinths
  for (const q of [-1, 1]) {
    s.add(l < 2 ? split(box(6.4, 2.5, 5.8, l ? 0 : .12), l ? 99 : 2.6) : box(6.4, 2.5, 5.8), 'marble', { at: [q * 12.1, 0, 5.0], tint: st });
    const { field, dark } = leaner(q > 0 ? 0 : 1), m = less(carve(l ? field : S.rough(field, .05, .5, 143, 2), [-4.8, -.2, -5.4], [4.8, 25.4, 7.4], by(l, .17, .26, .4), 0), by(l, 2350, 620, 130), l, .012), stone = ivory({ seed: 135 + q, size: 2.4, foot: 1, up: 2.5, stain: .9 });
    m.c = range(m.p.length / 3).flatMap(v => { const k = dark(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]) < .16 ? .13 : 1; return [k, k, k, 0]; });      // (nothing at all in the cowl)
    s.add(m, 'marble', { at: [q * 13.75, 2.48, 5.0], rot: [0, q > 0 ? -PI / 2 + .3 : PI / 2 - .3, 0], tint: stone });
  }
  // veils of salt: they ran over the cornices while the sea stood here, and froze
  const veil = (x0, x1, y, z, len, seed, nu = 14, nv = 6) => { const m = kitSheet((u, v) => { const L = len * (.28 + .9 * Math.max(0, .45 + noise(u * 5 + seed, 1, 2, seed)) + .22 * noise(u * 19, 3, seed, seed)) * smooth(-.02, .16, u) * smooth(1.02, .84, u), x = lerp(x0, x1, u) + noise(u * 7, v * 2, seed, 3) * .15 * v; return [x, y + .1 - L * v ** 1.15, z + .1 + Math.sin(v * PI) * .22 + noise(u * 12, v * 1.5, seed, 7) * .28 * (1 - v * .4) - v * .2]; }, nu, nv, { width: x1 - x0, height: len, double: false }); return flip(normals(m, 70)); };
  if (l < 2) { const V = [[-7.7, -2.4, 26.0, 5.75, 5.6, 1], [3.1, 7.7, 26.0, 5.75, 8.6, 2], [-13.6, -8.4, 34.4, 3.65, 8, 3], [5.9, 9.4, 34.4, 3.65, 6.4, 4]]; s.add(merge(V.map(([a, b, y, z, L, k]) => veil(a, b, y, z, L, k, by(l, 13, 7), by(l, 5, 3)))), 'salt', { tint: (x, y, z, nx, ny, nz) => mul3(SALT, .8 + .2 * nz + noise(x * 3, y * .3, z * 3, 6) * .18) }); }
  if (!l) {
    const q = rng(12); s.add(thorns(range(22).map(k => { const [x0, x1, y, z] = [[-7.7, 7.7, 25.3, 5.6], [-14.4, 9.4, 34.35, 3.5], [-6, 6, 22.5, 4.8]][k % 3]; return [q.range(x0, x1), y, z, .4 + q() ** 2 * 2.3, .07 + q() * .08]; })), 'salt', { tint: SALT });
    for (const e of [-1, 1]) s.add(skirt(oblong(3.2, 2.9, 1, e * 12.1, 5.0), 1.0, 1.3, 137 + e), 'salt', { tint: SALT });
    s.add(merge([[12.2, 28.3, 0, 1.2], [13.6, 28.2, -1.2, .9], [10.4, 31.7, .3, 1.1], [11, 31.7, -2, .8], [13.4, 28.3, .9, .7], [-13.6, 31.1, 0, 1.1]].map(([x, y, z, k]) => put(box(k * 1.8, k, k * 1.3, .1), { rot: [q.range(-.2, .2), q() * 6, q.range(-.25, .25)], at: [x, y, z] }))), 'marble', { tint: st });
    s.add(merge(range(9).map(() => { const k = q.range(.4, 1.1); return put(box(k * 1.7, k, k * 1.1, k * .1), { rot: [q.range(-.4, .4), q() * 6, q.range(-.4, .4)], at: [q.range(9, 15.4), -.05, q.range(8.6, 10.6)] }); })), 'marble', { tint: st });
  }
  return s.shade({ reach: 4.5, dark: .2, rays: 56 });
});

// One leaf of the door: hinge at x 0, z 0, its free edge at x 4.5. It is the same before and behind, so the other leaf is this
// one turned half round (yaw PI) at the other jamb: their halves of the sun meet in the middle.
part('gate_leaf', l => {
  const s = new Shape(), W = 4.5, C = [W, 9.6, 0], br = bronze({ seed: 151, size: 1.8, run: .7 }), T = .2, side = new Shape();
  const lift = (x, y) => { if (x < .42 || x > W - .22 && Math.abs(y - 9.6) > 4.9 || y < .5 || y > 19.5) return T; for (const f of [2.6, 4.7, 14.5, 16.9]) if (Math.abs(y - f) < .2) return T; if (y > 4.9 && y < 14.3) return null; const p = [[.7, 2.2], [3, 4.3], [14.9, 16.5], [17.3, 19.1]].some(([a, b]) => y > a && y < b) && x > .72 && x < W - .52; return p ? .17 : .05; };
  const ys = [0, .5, .72, 2.18, 2.4, 2.8, 3.02, 4.28, 4.5, 4.9, 9.6, 14.3, 14.7, 14.92, 16.48, 16.7, 17.1, 17.32, 19.08, 19.5, 20], xs = [0, .42, .72, W - .52, W - .22, W];
  const bands = l > 1 ? [{ y0: 0, y1: 20, cells: [[0, W, .15]] }] : ys.slice(1).map((y1, k) => ({ y0: ys[k], y1, cells: xs.slice(1).map((x1, j) => [xs[j], x1, lift((xs[j] + x1) / 2, (ys[k] + y1) / 2)]) }));
  const dress = { tint: (x, y, z, ...N) => mul3(br(x, y, z, ...N), mix3([1, 1, 1], [1.2, 1.2, 1.15], smooth(TIDE + .3, TIDE - .3, y) * .6)) };
  side.add(l ? facade(bands, { b: 0 }) : split(facade(bands, { b: .035 }), 5), 'verdigris', dress);
  if (l < 2) { const m = blank(), I = by(l, 7, 2), J = by(l, 14, 4), X = i => lerp(.42, W, i / I), Y = j => lerp(4.9, 14.3, j / J); for (const j of range(J)) for (const i of range(I)) face(m, [[X(i), Y(j), .06], [X(i + 1), Y(j), .06], [X(i + 1), Y(j + 1), .06], [X(i), Y(j + 1), .06]]); side.add(m, 'verdigris', { tint: (x, y, z, ...N) => mul3(dress.tint(x, y, z, ...N), .82) }); }
  // the lock: a sun of three rings, one in the other, their notches out of line; only when they agree will it open
  const half = [-PI, 0], n = by(l, 20, 12, 6), gold = leaf({ seed: 152, size: 1.3 }), ring = (r0, r1, z, layer, tint, b = .07) => side.add(arcUV(arc(l > 1 ? slab(r0, r1, .05, z) : [[r0, .04], [r1, .04], [r1, z - b], [r1 - b, z], ...(l ? [] : [[(r0 + r1) / 2, z - .05]]), [r0 + b, z], [r0, z - b]], ...half, n), (r0 + r1) / 2), layer, { at: C, tint });
  if (l < 2) { ring(2.62, 3.1, .3, 'verdigris', br); ring(1.86, 2.44, .4, 'gold', gold); ring(1.12, 1.7, .5, 'verdigris', bronze({ seed: 153, size: 1, worn: () => .35 })); } else ring(1.1, 3.1, .4, 'gold', mul3([1, .9, .7], .8));
  side.add(put(lathe(by(l, [[.98, .05], [.98, .5], [.9, .58], [.76, .56], [.7, .6], [.4, .74], [0, .8]], [[.98, .05], [.95, .55], [0, .8]], [[.98, .05], [0, .8]]), by(l, 14, 8, 4), { from: -PI, sweep: PI, hard: 32 }), { rot: [PI / 2, 0, 0], at: C }), 'gold', { tint: gold });
  if (!l) {
    side.add(merge(range(20).map(k => spin(put(box(.12, .14, .1), { at: [0, 2.5, .22], rot: [PI / 2, 0, 0] }), -(k + .5) / 20 * PI))), 'verdigris', { at: C, tint: bronze({ seed: 154, worn: () => .5 }) });      // teeth between the rings
    side.add(merge(range(9).map(k => spin(put(lathe([[.1, 0], [0, .07]], 6), { rot: [PI / 2, 0, 0], at: [0, 2.15, .355] }), -(k + .5) / 9 * PI))), 'verdigris', { at: C, tint: br });
    side.add(merge([-.6, -1.9, -2.6].map((a, i) => spin(put(box([.3, .24, .2][i], .62, .12, .03), { at: [0, [1.1, 1.85, 2.6][i], [.46, .36, .26][i]] }), a))), 'gold', { at: C, tint: gold });     // the notches' keys
  }
  // its rays, long and short in turn, as far as the leaf reaches
  if (l < 2) { const N = by(l, 19, 9); side.add(merge(range(N).map(k => { const a = -(k + .5) / N * PI, far = Math.min(4.08 / Math.abs(sin(a)), 4.72), e = k % 2 ? lerp(3.2, far, .62) : far; return spin(blade(by(l, [[3.16, .14, .1], [lerp(3.16, e, .5), .17, .13], [e, .015, .03]], [[3.16, .2, .12], [e, .02, .03]])), a, [0, 0, .06]); })), 'gold', { at: C, tint: gold }); }
  // studs on the frame, a round boss in each panel: the moon as it goes
  if (!l) {
    const stud = lathe([[.09, 0], [0, .075]], 5), up = (x, y, z) => put(stud, { rot: [PI / 2, 0, 0], at: [x, y, z] }); side.add(merge([...range(20).map(k => up(.2, .35 + k * 1.015, T)), ...[2.6, 4.7, 14.5, 16.9].flatMap(y => range(5).map(k => up(.85 + k * .7, y, T)))]), 'verdigris', { tint: bronze({ seed: 155, worn: () => .5 }) });
    [[1.45, 2.4], [3.65, 3.4], [15.7, .9], [18.2, 0]].forEach(([y, k], i) => { side.add(put(lathe([[.46, 0], [.44, .06], [.37, .05], [0, .05]], 14, { hard: 30 }), { rot: [PI / 2, 0, 0], at: [2.35, y, .17] }), 'verdigris', { tint: br }); side.add(put(lathe([[.34, .03], [.3, .1], [0, .13]], 8, { from: -PI / 2 - i * .5, sweep: PI }), { rot: [PI / 2, 0, 0], at: [2.35, y, .18] }), 'gold', { tint: gold }); });
  }
  s.join(side); s.join(side, { scale: [1, 1, -1] });
  // edges, and the pins it turns on
  s.add(sweepY([[0, T - .035], [W, T - .035], [W, -T + .035], [0, -T + .035]], 0, 20, l), 'verdigris', { tint: br }); if (l < 2) for (const y of [.3, 9.0, 18.3]) s.add(cylinder(.3, 1.3, by(l, 14, 7)), 'verdigris', { at: [0, y, 0], tint: bronze({ seed: 156, worn: () => .3 }) });
  if (!l) s.add(thorns(range(9).map(k => [.4 + k * .47, k % 2 ? 4.55 : 2.42, .22, .2 + .5 * Math.abs(sin(k * 5)), .035])), 'salt', { tint: SALT });
  return s.shade({ reach: .6, dark: .34 });
});
// the two narrow edges and the top of a standing plate
function sweepY(plan, y0, y1, l) { const m = blank(), N = l ? 1 : 5; for (let k = 0; k < plan.length; k++) { const [a, b] = plan[k], [c, d] = plan[(k + 1) % plan.length]; if (Math.abs(a - c) > .01) continue; for (let j = 0; j < N; j++) { const u = lerp(y0, y1, j / N), v = lerp(y0, y1, (j + 1) / N); face(m, [[a, u, b], [c, u, d], [c, v, d], [a, v, b]].reverse()); } } face(m, plan.map(([x, z]) => [x, y1, z])); return m.i.length ? fixOut(m, plan) : m; }
// (faces of a standing prism turned to look away from its middle)
function fixOut(m, plan) { const cx = plan.reduce((a, p) => a + p[0], 0) / plan.length, cz = plan.reduce((a, p) => a + p[1], 0) / plan.length; for (let t = 0; t < m.i.length; t += 3) { const v = m.i[t] * 3, n = [m.n[v], m.n[v + 1], m.n[v + 2]], out = Math.abs(n[1]) > .9 ? n[1] : n[0] * (m.p[v] - cx) + n[2] * (m.p[v + 2] - cz); if (out < 0) { [m.i[t + 1], m.i[t + 2]] = [m.i[t + 2], m.i[t + 1]]; for (const q of [m.i[t], m.i[t + 1], m.i[t + 2]]) if (m.n[q * 3] === n[0] && m.n[q * 3 + 1] === n[1] && m.n[q * 3 + 2] === n[2]) m.n.splice(q * 3, 3, -n[0], -n[1], -n[2]); } } return m; }

// The gold sun ring over the gate, 17 m across, seen through from both sides. Its origin is its lowest point.
part('gate_ring', l => {
  const s = new Shape(), at = [0, 8.5, 0], gold = leaf({ seed: 161, size: 2.4 }), br = bronze({ seed: 162, size: 2 }), n = by(l, 64, 28, 14);
  s.add(arcUV(arc(by(l, [[5.0, -.3], [5.16, -.42], [5.5, -.36], [5.62, -.5], [5.9, -.5], [6.02, -.36], [6.02, .36], [5.9, .5], [5.62, .5], [5.5, .36], [5.16, .42], [5.0, .3]], [[5, -.4], [6, -.5], [6, .5], [5, .4]], [[4.9, 0], [6.1, -.6], [6.1, .6]]), 0, TAU, n, { hard: 40 }), 5.5), 'gold', { at, tint: gold });
  const N = 32; s.add(merge(range(N).filter(k => ![5, 6, 21].includes(k * 32 / N)).map(k => { const a = (k + .5) / N * TAU, long = k % 2, e = long ? 8.5 : 7.4, o = long ? .16 : 0, w = by(l, 1, 1, 1.2); return spin(blade(by(l, [[5.95, .34, .3], [lerp(5.95, e, .4), .3, .24, o], [lerp(5.95, e, .75), .17, .15, -o * .7], [e, .02, .04, o * .5]], [[5.95, .36, .3], [lerp(5.95, e, .5), .28, .2, o], [e, .02, .04]], [[5.95, .36 * w, .3], [e, .02, .04]]), { back: 1 }), a, at); })), 'gold', { tint: gold });
  s.add(merge([[5, .5], [6, .28], [21, .4]].map(([k, h]) => spin(blade([[5.95, .34, .3], [5.95 + h * 1.6, .27, .2]], { back: 1 }), (k + .5) / 32 * TAU, at))), 'gold', { tint: gold });     // (three have broken off)
  const tip = m => put(m, { rot: [0, .5, .35], at }); if (l > 1) s.add(tip(arc([[4.4, -.3], [4.62, 0], [4.4, .3]], 0, TAU, 14)), 'verdigris', { tint: br });
  if (l < 2) {
    // an inner hoop, tipped like the path of the sun, with its divisions, held by two pins s.add(tip(arcUV(arc(by(l, [[4.42, -.3], [4.56, -.3], [4.6, -.2], [4.6, .2], [4.56, .3], [4.42, .3]], [[4.4, -.3], [4.6, -.3], [4.6, .3], [4.4, .3]]), 0, TAU, by(l, 48, 24)), 4.5)), 'verdigris', { tint: br });
    for (const e of [0, PI]) s.add(tip(spin(tube([[0, 4.5, 0, .14], [0, 5.3, 0, .11]], by(l, 7, 4)), e)), 'verdigris', { tint: br });
    if (!l) { s.add(tip(merge(range(48).map(k => spin(put(box(.08, .06, .46, 0), { at: [0, 4.6, -.0] }), k / 48 * TAU)).map(m => put(m, { at: [0, 0, 0] })))), 'gold', { tint: gold }); s.add(merge(range(64).flatMap(k => [-1, 1].map(q => spin(put(lathe([[.09, 0], [0, .08]], 5), { rot: [q * PI / 2, 0, 0], at: [0, 5.33, q * .37] }), k / 64 * TAU, at)))), 'verdigris', { tint: bronze({ seed: 163, worn: () => .5 }) }); s.add(thorns(range(16).map(k => { const a = PI + (k - 7.5) * .13; return [sin(a) * 5.0, 8.5 + cos(a) * 5.0 + (Math.abs(k - 7.5) < 9 ? .0 : 0), 0, .2, .04]; })), 'salt', { tint: SALT }); }
  }
  // its foot: a clamp of bronze in the cradle of the portal
  s.add(put(box(2.6, 1.3, 1.5, l ? 0 : .1), { at: [0, 1.7, 0] }), 'verdigris', { tint: br });
  return s.shade({ reach: 1.6, dark: .3, ground: false });
});

// The stair through the parted sea: it begins at z 15 and climbs north to z -15, 12 m up: at z its height is .4 * (15 - z).
part('gate_stair', l => {
  const s = new Shape(), st = ivory({ seed: 171, size: 1.8, foot: .1, tide: 0, stain: .6 }), N = by(l, 40, 20, 5), nx = by(l, 6, 1, 1), H = 12, D = 30, m = blank(), wear = (x, k) => l ? 0 : .055 * smooth(3.4, 0, Math.abs(x + sin(k * .6) * .3)) + Math.max(0, noise(x * 1.1, k * .9, 3, 172) - .45) * .25;
  for (const k of range(N)) { const y0 = k / N * H, y1 = (k + 1) / N * H, z0 = 15 - k / N * D, z1 = 15 - (k + 1) / N * D; for (const j of range(nx)) { const a = lerp(-4.5, 4.5, j / nx), b = lerp(-4.5, 4.5, (j + 1) / nx), p = y1 - wear(a, k), q = y1 - wear(b, k);
    if (l) { face(m, [[a, y0, z0], [b, y0, z0], [b, y1, z0], [a, y1, z0]]); } else { const u = y0 - (k ? wear(a, k - 1) : 0), v = y0 - (k ? wear(b, k - 1) : 0); face(m, [[a, u - .03, z0 - .025], [b, v - .03, z0 - .025], [b, q - .09, z0 - .025], [a, p - .09, z0 - .025]]); face(m, [[a, p - .09, z0 - .025], [b, q - .09, z0 - .025], [b, q - .06, z0], [a, p - .06, z0]]); face(m, [[a, p - .06, z0], [b, q - .06, z0], [b, q, z0 - .05], [a, p, z0 - .05]]); }
    face(m, [[a, p, z0 - (l ? 0 : .05)], [b, q, z0 - (l ? 0 : .05)], [b, q, z1 - .03], [a, p, z1 - .03]]); } }
  if (l > 1) { m.p.length = m.n.length = m.uv.length = m.i.length = 0; face(m, [[-4.5, .2, 15], [4.5, .2, 15], [4.5, H, -15], [-4.5, H, -15]]); }
  s.add(m, 'marble', { tint: (x, y, z, nx2, ny, nz) => mul3(st(x, y, z, nx2, ny, nz), ny > .7 ? lerp(1.04, .86, smooth(1.4, 0, Math.abs(x)) * .5) : .92) });
  // cheeks on both sides, broken, stepped like the stair; at the head two white posts with a gold sun on each, and the light
  if (l > 1) for (const q of [-1, 1]) s.add(warp(box(1.1, 1, D), (x, y, z) => [x, y > .5 ? .4 * (15 - z) + 1.35 : 0, z], 30), 'marble', { at: [q * 5.03, 0, 0], tint: ivory({ seed: 174, size: 1.4, foot: .5, stain: .8 }) });
  else for (const q of [-1, 1]) for (const k of range(10)) { const n = 10, z = 15 - (k + .5) / n * D, h = (k + 1) / n * H + (noise(k * 1.7, q, 3, 173) * .3 + .75); s.add(box(1.1, h, D / n - (l ? 0 : .03), l ? 0 : .06), 'marble', { at: [q * 5.03, 0, z], tint: ivory({ seed: 174, size: 1.4, foot: .5, stain: .8 }) }); }
  for (const q of [-1, 1]) { s.add(put(box(1.3, 6.2, 1.3, l ? 0 : .07), { scale: [1, 1, 1] }), 'marble', { at: [q * 5.05, H + .6, -14.6], tint: st }); if (l < 2) s.add(put(lathe([[.7, -.18], [.7, .1], [.55, .16], [0, .3]], by(l, 20, 9), { hard: 30 }), { rot: [PI / 2, 0, 0], at: [q * 5.05, H + 5.2, -13.9] }), 'gold', { tint: leaf({ seed: 175 }) }); }
  { const b = blank(); face(b, [[4.5, 0, -15], [-4.5, 0, -15], [-4.5, H, -15], [4.5, H, -15]]); s.add(b, 'marble', { tint: st }); }
  if (!l) { const r = rng(5); for (const q of [-1, 1]) s.add(merge(range(30).map(k => { const z = r.range(-15, 15), y = .4 * (15 - z) + .8, a = r.range(.5, 1.9); return put(tube([[0, 0, 0, .11], [q * .1, a * .5, 0, .07], [q * r.range(-.4, .3), a, r.range(-.3, .3), .008]], 4, { cap: false }), { at: [q * r.range(5, 5.5), y, z] }); })), 'salt', { tint: SALT }); }
  return s.shade({ reach: 1.6, dark: .46 });
});

/* ================================================================ the Pilgrims' Stair */
// A wall that is broken away on top, seen from both sides: its front at z = depth / 2, block by block, `top(x)` how high it
// still stands at x. more: { z(x, y), cuts, ys } for what stands out of it or is cut from it (z null: a hole).
function ruin(a, b, thick, top, l, { ys, z = () => 0, cuts = [], step = 1.7, seed = 1, bevel = .07, ends = true, chip = .3, inner = false, from = 0 } = {}) {
  if (l > 1) {      // (seen from far off: upright strips, each as high as its courses go)
    const m = blank(), n = Math.round((b - a) / step / 1.1), w = (b - a) / n, H = range(n).map(k => { const x = a + (k + .5) * w, hole = cuts.length && x > cuts[0] && x < cuts[1] ? 7.6 : 0, y = ys.slice(1).reduce((v, y1, j) => (ys[j] + y1) / 2 + (y1 - ys[j]) * .45 <= top(x) ? y1 : v, 0); return [hole, Math.max(hole, y)]; }), d = thick / 2, side = (x, y0, y1, q) => { if (y1 - y0 > .01) face(m, q > 0 ? [[x, y0, d], [x, y0, -d], [x, y1, -d], [x, y1, d]] : [[x, y0, -d], [x, y0, d], [x, y1, d], [x, y1, -d]]); };
    H.forEach(([y0, y1], k) => { if (y1 <= y0) return; const p = a + k * w, q = p + w, L = H[k - 1], R = H[k + 1]; face(m, [[p, y0, d], [q, y0, d], [q, y1, d], [p, y1, d]]); face(m, [[q, Math.max(y0, from), -d], [p, Math.max(y0, from), -d], [p, y1, -d], [q, y1, -d]]); face(m, [[p, y1, d], [q, y1, d], [q, y1, -d], [p, y1, -d]]); if (L || ends) side(p, L ? L[1] : 0, y1, -1); if (R || ends) side(q, R ? R[1] : 0, y1, 1); }); return m;
  }
  const r = rng(seed), rows = ys.slice(1).map((y1, k) => { const h = y1 - ys[k], c = course(ys[k], y1, [a, b, ...cuts], step, (x, y) => y + h * .45 > top(x) ? null : z(x, y), r); for (const q of c.cells) if (q[2] !== null) q[2] += thick / 2 + (r() - .5) * (l ? 0 : .05); return c; });
  const F = { b: by(l, bevel, 0), back: 0, rough: by(l, .03, 0), chip: by(l, chip, 0), seed: seed + 1, ends }, behind = rows.map(({ y0, y1, cells }) => ({ y0, y1, cells: cells.map(([x0, x1, v]) => [-x1, -x0, v === null || y1 <= from ? null : thick / 2 + (inner ? 0 : v - thick / 2)]).reverse() }));
  return merge(facade(rows, F), put(facade(behind, inner ? { ...F, b: 0, rough: 0, chip: 0 } : { ...F, seed: seed + 2 }), { rot: [0, PI, 0] }));
}
part('arrival_tower', l => {
  const s = new Shape(), st = ivory({ seed: 181, size: 1.6, foot: 1.1, stain: .7 }), W = 6.5, D = 5, T = 1.5, half = 2.5, spring = 4.1, r = rng(77);
  // how high it still stands: whole at one corner, fallen at the other
  const H = (x, z) => 11.4 + 7.4 * smooth(4.5, -6, x + z * .5) + noise(x * .55, 3, z * .55, 182) * 1.7;
  const ys = [0, 1.1, 2.5, 3.9, 5.3, 6.6, 7.6, 8.6, 9.9, 10.5, 11.8, 13.1, 14.4, 15.7, 17, 18.3, 19.4];
  const out = (x, y) => y < 1.1 ? .28 : y > 8.6 && y < 9.9 ? -.05 : y > 9.9 && y < 10.5 ? .4 : 0;
  const put4 = (w, d, face0) => { for (const q of [-1, 1]) { const f = face0(q); const m = ruin(-w, w, T, x => H(...f.at(x)), l, { ys, z: (x, y) => f.hole && Math.abs(x) < 3.25 && y < 7.6 ? null : out(x, y), cuts: f.hole ? [-3.25, 3.25] : [], seed: 183 + d + q, ends: false, step: 2.1, inner: true, from: 8.7 }); s.add(m, 'marble', { ...f.put, tint: st }); } };
  put4(W, 1, q => ({ hole: q > 0, at: x => [x * q, q * D], put: { at: [0, 0, q * (D - T / 2)], rot: [0, q > 0 ? 0 : PI, 0] } }));
  put4(D, 3, q => ({ at: x => [q * W, -x * q], put: { at: [q * (W - T / 2), 0, 0], rot: [0, q * PI / 2, 0] } }));
  // the arch: thirteen wedges, each a little out of place; the corners over them
  const n = by(l, 13, 7, 5), seg = by(l, 2, 1, 1); for (const k of range(n)) { const a0 = (k / n - .5) * PI, a1 = ((k + 1) / n - .5) * PI, key = l < 2 && k === (n - 1) / 2 ? .22 : 0, z = .1 + (l ? 0 : (r() - .5) * .08) + key; s.add(arcUV(arc(by(l, [[half, -1.2], [3.32 + key, -1.2], [3.32 + key, z - .06], [3.26 + key, z], [half + .06, z], [half, z - .06]], slab(half, 3.32 + key, -1, z)), a0 + (l ? 0 : .008), a1 - (l ? 0 : .008), seg), 2.9), 'marble', { at: [0, spring, D], tint: st }); }
  for (const q of [-1, 1]) { const m = blank(), N = by(l, 8, 4, 3), P = range(N + 1).map(k => { const a = k / N * PI / 2; return [q * sin(a) * 3.3, spring + cos(a) * 3.3, D]; }), c = [q * 3.3, 7.62, D]; for (let k = 0; k < N; k++) face(m, q > 0 ? [c, P[k + 1], P[k]].reverse() : [c, P[k + 1], P[k]]); face(m, q > 0 ? [c, P[0], [0, 7.62, D]].reverse() : [c, P[0], [0, 7.62, D]]); s.add(both(m), 'marble', { tint: st });
    // imposts, and a flat pillar on either hand
    s.add(box(1.15, .42, 1.6, l ? 0 : .06), 'marble', { at: [q * 3.0, spring - .42, D - .55], tint: st }); s.add(box(.8, spring - .42, 1.5, l ? 0 : .05), 'marble', { at: [q * 2.9, 0, D - .6], tint: st });
    if (l < 2) s.add(split(box(1.1, 7.5, .5, l ? 0 : .06), l ? 9 : 1.6), 'glyph', { at: [q * 5.3, 1.1, D + .05], tint: ivory({ seed: 186, stain: .8, foot: 1.6 }) }); }
  if (l < 2) s.add(split(box(12.7, 1.1, .2, .02), l ? 13 : 2.2), 'glyph', { at: [0, 8.7, D - .05], tint: ivory({ seed: 187, stain: .8 }) });
  if (l < 2) { s.add(put(lathe(by(l, [[.78, -.1], [.78, .12], [.66, .2], [.5, .14], [.42, .2], [0, .36]], [[.78, -.1], [.7, .2], [0, .36]]), by(l, 22, 10), { hard: 32 }), { rot: [PI / 2, 0, 0], at: [0, 9.25, D + .52] }), 'gold', { tint: leaf({ seed: 188 }) }); s.add(put(cylinder(.96, .55, by(l, 18, 9)), { rot: [PI / 2, 0, 0], at: [0, 9.25, D - .05] }), 'marble', { tint: st }); s.add(merge(range(by(l, 20, 10)).map(k => spin(blade([[.76, .1, .08], [k % 2 ? 1.15 : 1.45, .01, .03]], { back: .3 }), (k + .5) / by(l, 20, 10) * TAU, [0, 9.25, D + .5]))), 'gold', { tint: leaf({ seed: 189 }) }); }
  // within: a barrel vault, a flat threshold, then the stair, and what fell on it
  const inside = m => s.add(m, 'marble', { tint: (x, y, z, ...N) => mul3(st(x, y, z, ...N), lerp(.12, .82, smooth(-3.6, 4.6, z)) * (y > 5 ? .85 : 1)) }), vz = by(l, [D - 1, 2.6, .6, -1.4, -3.4, -5.2], [D - 1, 0, -5.2], [D - 1, -5.2]), va = by(l, 10, 6, 4), v = blank(), ring = [[-half, 0], ...range(va + 1).map(k => { const a = (k / va - .5) * PI; return [sin(a) * half, spring + cos(a) * half]; }), [half, 0]];
  for (let j = 0; j + 1 < vz.length; j++) for (let k = 0; k + 1 < ring.length; k++) { const [a, b] = ring[k], [c, d] = ring[k + 1], cutUp = l || k && k < ring.length - 2 ? [0, 1] : [0, .5, 1]; for (let i = 0; i + 1 < cutUp.length; i++) { const f = t => [lerp(a, c, t), lerp(b, d, t)], p = f(cutUp[i]), q = f(cutUp[i + 1]); face(v, [[p[0], p[1], vz[j]], [p[0], p[1], vz[j + 1]], [q[0], q[1], vz[j + 1]], [q[0], q[1], vz[j]]]); } }
  inside(v); const N = by(l, 13, 6, 1), S0 = .9, rise = 4.3, run = 5.9, w = blank(); for (const k of range(N)) { const y0 = k / N * rise, y1 = (k + 1) / N * rise, z0 = S0 - k / N * run, z1 = S0 - (k + 1) / N * run, d = l ? 0 : .04; for (const j of range(by(l, 3, 1))) { const M = by(l, 3, 1), a = lerp(-half, half, j / M), b = lerp(-half, half, (j + 1) / M), e = x => l ? 0 : -.05 * smooth(1.9, .2, Math.abs(x)); face(w, [[a, y0 - .06, z0], [b, y0 - .06, z0], [b, y1 + e(b) - d, z0], [a, y1 + e(a) - d, z0]]); if (d) face(w, [[a, y1 + e(a) - d, z0], [b, y1 + e(b) - d, z0], [b, y1 + e(b), z0 - d], [a, y1 + e(a), z0 - d]]); face(w, [[a, y1 + e(a), z0 - d], [b, y1 + e(b), z0 - d], [b, y1 + e(b), z1], [a, y1 + e(a), z1]]); } } inside(w);
  { const m = blank(); face(m, [[-half, 0, -5.1], [half, 0, -5.1], [half, 6.7, -5.1], [-half, 6.7, -5.1]]); s.add(m, 'rock', { tint: [.05, .045, .05] }); }
  const rock = (x, y, z, k, seed, cut) => { const m = l > 1 ? box(k * 1.7, k * 1.3, k * 1.4) : warp(put(split(box(1.7, 1.25, 1.4), l ? 9 : 1.1), { at: [0, -.6, 0] }), (a, b, c) => { const g = 1 - .1 * hyp(a / .85, b / .62, c / .7) + noise(a * .9, b * .9 + seed * 7, c * .9, 190) * .3; return [a * g + b * .12, b * g, c * g]; }, 30); return put(m, { rot: [r.range(-.5, .5), r() * 6, r.range(-.5, .5)], at: [x, y, z], scale: l > 1 ? 1 : k }); };
  s.add(merge([[-1.5, 2.3, -2.3, 1.05], [.5, 2.6, -2.7, 1.3], [1.8, 2.7, -2.4, .8], [-.7, 4.2, -3.6, 1.35], [1.3, 4.6, -3.8, 1.3], [-1.8, 5.2, -4.0, 1.1], [.3, 5.8, -4.2, 1.2], ...(l ? [] : [[-.3, 1.35, -1.2, .5], [1.5, 1.2, -.9, .42], [-1.7, .75, -.1, .36], [.8, .35, .9, .3], [2.0, .18, 1.9, .26], [-1.2, .14, 2.2, .2]])].map(([x, y, z, k], i) => rock(x, y, z, k, i))), 'marble', { tint: (x, y, z, ...N) => mul3(st(x, y + 3, z, ...N), lerp(.16, .95, smooth(-4.4, .4, z))) });
  // behind it the stair climbs on in the shell of its gallery, out of the city, and breaks off in the air
  const G = by(l, 6, 6, 3); for (const k of range(G)) { const z = -D - (k + .5) / G * 12, h = 7.7 + (k + .7) / G * 5.6, e = l ? 0 : noise(k * 2.3, 1, 1, 191) * .3; s.add(l ? box(7.4, h, 12 / G) : split(box(7.4 + e * .4, h, 12 / G - .06, .09), 3.4), 'marble', { at: [e * .3, 0, z], tint: st }); if (l < 2) s.add(box(7.9, .5, 12 / G - .02, l ? 0 : .07), 'marble', { at: [e * .3, h - .9, z], tint: st }); }
  if (!l) { const hi = z => 7.7 + (clamp((-D - z) / 12, 0, .999) * G | 0) / G * 5.6 + .7 / G * 5.6 - .9, rows = [0, 1.4, 2.9, 4.4, 5.9, 7.4, 8.9, 10.4, 11.6]; for (const q of [-1, 1]) s.add(facade(rows.slice(1).map((y1, k) => course(rows[k], y1, [-6, 6], 2.6, (x, y) => rows[k] + .5 > hi(-11 - q * x) ? null : 3.8 + (r() - .5) * .06, r)), { b: .07, back: 3.6, rough: .03, chip: .3, seed: 194 + q }), 'marble', { rot: [0, q * PI / 2, 0], at: [0, 0, -11], tint: st });
    s.add(put(facade(rows.slice(1).map((y1, k) => course(rows[k], y1, [-3.8, 3.8], 2.5, () => 6.12 + (r() - .5) * .08, r)), { b: .07, back: 5.8, rough: .03, chip: .3, seed: 197 }), { rot: [0, PI, 0], at: [0, 0, -11] }), 'marble', { tint: st }); }
  if (l < 2) s.add(merge(range(by(l, 12, 5)).map(k => { const f = k < 5; return rock(f ? r.range(-3, 3) : r.range(-4, 4), f ? 12.7 + r.range(0, .8) : .2, f ? r.range(-16.6, -13) : r.range(-20, -17.4), f ? r.range(.6, 1.2) : r.range(.6, 1.7), k + 20); })), 'marble', { tint: st });
  // blocks at its foot, salt on its ledges and in its corners
  if (!l) {
    s.add(merge([[7.6, .35, 3.4, .9], [8.4, .3, 1, .7], [7.4, .3, -2.4, .8], [6.4, .25, 6.6, .6], [-7.6, .2, 5.6, .45], [8.9, .15, 4.4, .4], [7.2, .15, 5.6, .35]].map(([x, y, z, k], i) => rock(x, y, z, k, i + 40))), 'marble', { tint: st });
    const lip = (x, z) => ys.slice(1).reduce((a, y1, k) => (ys[k] + y1) / 2 + (y1 - ys[k]) * .45 <= H(x, z) ? y1 : a, 0); s.add(merge([[4.9, 4.25], [5.75, 2.2], [2.6, 4.25], [5.75, -1.2], [5.75, -3.6]].map(([x, z], k) => rock(x, lip(x, z) + .3, z, .5 + .07 * k, k + 60))), 'marble', { tint: st });
    s.add(thorns(range(30).map(k => { const f = k % 3; return f ? [r.range(-6.2, 6.2), 9.9, D + .3, .3 + r() ** 2 * 1.5, .06 + r() * .05] : [r.range(-6.2, 6.2), 9.95, D + .32, .2 + r() * .5, .05]; })), 'salt', { tint: SALT });
    for (const q of [-1, 1]) s.add(skirt(oblong(2.1, 5.2, .8, q * 4.7, 0), .7, .9, 192 + q), 'salt', { tint: SALT }); s.add(skirt(oblong(3.7, 6.2, 1, 0, -11), .8, 1, 195), 'salt', { tint: SALT });
  }
  return s.shade({ reach: 3.4, dark: .2, rays: 56 });
});

// Pieces of the wall that ran off from the tower on both hands, 9 m long, along x. _a stands, _b has fallen toward its +x end.
for (const [name, low, seed] of [['arrival_wall_a', 0, 201], ['arrival_wall_b', 1, 211]]) part(name, l => {
  const s = new Shape(), st = ivory({ seed, size: 1.4, foot: 1, stain: .75 }), r = rng(seed), top = x => (low ? lerp(6.4, .9, smooth(-3.4, 4.2, x)) : 6.9) + noise(x * .75, seed, 1, 6) * (low ? .7 : 1.1);
  const ys = [0, .8, 2, 3.2, 4.2, 4.7, 5.7, 6.7, 7.6];
  s.add(ruin(-4.5, 4.5, 1.3, top, l, { ys, seed, step: 1.5, z: (x, y) => y < .8 ? .2 : y > 4.2 && y < 4.7 ? .22 : 0 }), 'marble', { tint: st });
  if (l < 2) { const w = low ? 4 : 8.6; for (const q of [-1, 1]) s.add(split(box(w, .85, .12, .02), l ? 9 : 1.8), 'glyph', { at: [low ? -2.4 : 0, 3.28, q * .655], tint: ivory({ seed: seed + 3, stain: .85 }) }); }
  if (l < 2) {
    const lump = (x, y, z, k) => put(warp(l ? box(1.6, 1, 1.2) : split(box(1.6, 1, 1.2), 1), (a, b, c) => { const g = 1.05 - .1 * hyp(a / .8, (b - .5) / .5, c / .6) + noise(a * .9 + x, b * .9, c * .9 + z, seed) * .3; return [a * g, b * g, c * g]; }, 34), { rot: [r.range(-.5, .5), r() * 6, r.range(-.5, .5)], at: [x, y, z], scale: k });
    s.add(merge((low ? [[3.4, .5, 1.2, .8], [2.3, -.1, 1.6, .6], [4.4, -.1, -1.2, .8], [1, -.1, -1.4, .5], [5, -.1, .5, .55], [3.4, -.1, 2.4, .4]] : [[2.4, -.1, 1.3, .55], [3.2, -.1, 1.8, .34], [-1.8, -.1, -1.3, .5]]).map(a => lump(...a))), 'marble', { tint: st });
    s.add(skirt(oblong(4.6, .85, l ? 1.8 : .6), .6, .7, seed + 5), 'salt', { tint: SALT }); if (!l) s.add(thorns(range(12).map(() => [r.range(-4.2, low ? -.5 : 4.2), 4.24, (r() < .6 ? 1 : -1) * .84, .2 + r() ** 2 * .9, .05])), 'salt', { tint: SALT });
  }
  return s.shade({ reach: 2, dark: .22 });
});

// Where pilgrims waited: a slab on two scrolled feet, worn hollow, one corner gone.
part('arrival_bench', l => {
  const s = new Shape(), st = ivory({ seed: 221, size: .6, foot: .3, tide: 0, stain: .7 });
  const seat = l ? box(2.6, .15, .72) : warp(split(box(2.6, .15, .72, .025), .22), (x, y, z) => { const c = x > .95 && z > .1 ? Math.max(0, (x - .95) + (z - .1) * .8 - .32) : 0, d = y > .07 ? -.022 * smooth(1.1, .2, Math.abs(x)) * smooth(.36, .1, Math.abs(z)) : 0; return [x - c * .7, y + d + noise(x * 3, y, z * 3, 222) * .006, z - c * .5]; }, 30);
  s.add(seat, 'marble', { at: [0, .36, 0], tint: st }); if (l < 2) s.add(box(2.3, .07, .56), 'marble', { at: [0, .3, 0], tint: (...a) => mul3(st(...a), .75) });
  const foot = [[-.27, 0], [.27, 0], [.29, .05], [.23, .08], [.16, .15], [.17, .22], [.27, .26], [.29, .31], [-.29, .31], [-.27, .26], [-.17, .22], [-.16, .15], [-.23, .08], [-.29, .05]];
  for (const x of [-.88, .88]) if (l > 1) s.add(box(.24, .31, .5), 'marble', { at: [x, 0, 0], tint: st }); else { s.add(sweep([-.12, .12].map(d => ({ p: [x + d, 0, 0], x: [0, 0, 1], y: [0, 1, 0] })), foot, { hard: 40 }), 'marble', { tint: st }); if (!l) for (const q of [-1, 1]) s.add(put(lathe([[.07, 0], [.07, .018], [.045, .03], [0, .032]], 12), { rot: [0, 0, -q * PI / 2], at: [x + q * .12, .19, 0] }), 'gold', { tint: leaf({ seed: 223, size: .3 }) }); }
  if (!l) { s.add(skirt(oblong(.14, .3, .15, -.88), .12, .16, 224), 'salt', { tint: SALT }); s.add(skirt(oblong(.14, .3, .15, .88), .1, .2, 225), 'salt', { tint: SALT }); s.add(thorns(range(9).map(k => [-1.1 + k * .22, .37, .33, .05 + .12 * Math.abs(sin(k * 7)), .012])), 'salt', { tint: SALT }); }
  return s.shade({ reach: .5, dark: .25 });
});

// A light for pilgrims: a stone with a round-headed niche in it, in the niche a bronze lamp. The flame: x 0, y 1.42, z .12.
part('arrival_lamp', l => {
  const s = new Shape(), st = ivory({ seed: 231, size: .6, foot: .5, tide: 0, stain: .8 }), soot = (x, y, z, ...N) => mul3(st(x, y, z, ...N), lerp(1, .22, smooth(.42, .05, Math.abs(x)) * smooth(1.45, 1.75, y) * smooth(2.35, 1.9, y) * (z > -.2 ? 1 : 0))), D = .33, w = .3, sp = 1.66, n = by(l, 8, 4, 3);
  s.add(box(1.16, .22, .92, l ? 0 : .03), 'marble', { tint: st }); s.add(split(box(.98, 1.0, .7, l ? 0 : .025), l ? 9 : .5), 'marble', { at: [0, .2, 0], tint: st });
  // the stone round the niche: jambs and a face pierced by the arch, then the hollow itself
  const m = blank(), Y0 = 1.2, Y1 = 2.24, X = .47, arch = range(n + 1).map(k => { const a = (k / n - .5) * PI; return [sin(a) * w, sp + cos(a) * w]; }), hole = [[-w, Y0], ...arch, [w, Y0]], frame = hole.map(([x, y], i) => i === 0 ? [-X, Y0] : i === hole.length - 1 ? [X, Y0] : y < sp + .01 ? [x < 0 ? -X : X, sp] : Math.abs(x) > w * .72 ? [x < 0 ? -X : X, Y1 - (Math.abs(x) - w * .72)] : [x / (w * .72) * X, Y1]);
  for (let k = 0; k + 1 < hole.length; k++) { const a = hole[k], b = hole[k + 1], c = frame[k + 1], d = frame[k]; face(m, [[a[0], a[1], D], [d[0], d[1], D], [c[0], c[1], D], [b[0], b[1], D]].reverse()); face(m, [[a[0], a[1], -.12], [a[0], a[1], D], [b[0], b[1], D], [b[0], b[1], -.12]]); }
  face(m, [[-w, Y0, -.12], [w, Y0, -.12], [w, sp, -.12], [-w, sp, -.12]]); face(m, arch.slice().reverse().map(([x, y]) => [x, y, -.12]));
  for (const q of [-1, 1]) face(m, q > 0 ? [[X, Y0, D], [X, Y0, -D], [X, Y1, -D], [X, Y1, D]] : [[-X, Y0, -D], [-X, Y0, D], [-X, Y1, D], [-X, Y1, -D]]); face(m, [[X, Y0, -D], [-X, Y0, -D], [-X, Y1, -D], [X, Y1, -D]]);
  const back = m.i; m.i = back; s.add(l ? m : split(m, .3), 'marble', { tint: soot });
  if (l < 2) s.add(arc(by(l, [[w + .02, 0], [w + .1, 0], [w + .1, .03], [w + .07, .05], [w + .04, .05], [w + .02, .03]], slab(w + .02, w + .1, 0, .04)), -PI / 2, PI / 2, by(l, 12, 5)), 'marble', { at: [0, sp, D], tint: st });
  s.add(box(1.1, .12, .8, l ? 0 : .03), 'marble', { at: [0, Y1, 0], tint: st }); s.add(l ? box(.9, .22, .6) : warp(split(box(.94, .26, .64, .04), .3), (x, y, z) => [x * (1 - y * .8), y, z * (1 - y * .8)], 30), 'marble', { at: [0, Y1 + .12, 0], tint: st });
  if (!l) { s.add(merge(range(9).map(k => spin(blade([[.13, .016, .02], [k % 2 ? .2 : .25, .003, .008]]), (k - 4) / 9 * PI, [0, .62, .35]))), 'gold', { tint: leaf({ seed: 232, size: .3 }) }); s.add(put(lathe([[.11, 0], [.1, .025], [0, .04]], 14, { from: PI / 2, sweep: PI }), { rot: [PI / 2, 0, 0], at: [0, .62, .35] }), 'gold', { tint: leaf({ seed: 233, size: .3 }) }); }
  // the lamp: a boat-shaped bowl on a foot
  s.add(lathe(by(l, [[.1, 0], [.09, .025], [.03, .04], [.03, .09], [.08, .11], [.14, .15], [.165, .2], [.15, .215], [.12, .19], [0, .17]], [[.1, 0], [.03, .05], [.16, .2], [0, .18]], [[.08, 0], [.16, .2], [0, .18]]), by(l, 16, 8, 5), { hard: 34 }), 'verdigris', { at: [0, Y0, .1], tint: bronze({ seed: 234, size: .3 }) }); if (!l) s.add(tube([[0, .19, .1, .03], [0, .21, .2, .028], [0, .24, .27, .02]], 7), 'verdigris', { at: [0, Y0, .05], tint: bronze({ seed: 235, size: .3 }) });
  if (!l) { s.add(skirt(oblong(.57, .45, .18), .2, .22, 236), 'salt', { tint: SALT }); s.add(thorns(range(10).map(k => [-.48 + k * .105, Y1 + .01, .37, .06 + .2 * sin(k * 5) ** 2, .014])), 'salt', { tint: SALT }); s.add(merge([[-.2, .05], [.19, .04]].map(([x, h]) => cylinder(.035, h, 7, { top: .025 })).map((q, i) => put(q, { at: [[-.2, .2][i], Y0, .2] }))), 'bone', { tint: [1.1, 1, .85] }); }
  return s.shade({ reach: .7, dark: .22 });
});

await build(parts);
