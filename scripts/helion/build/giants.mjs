// The Hollow: the three giants on the sea floor of Helion (public/helion/landmarks-giants.js puts them down).
//   PLAIN_REALM=helion node scripts/helion/build/giants.mjs [name ...]
//
//   Fallen Helios   a colossus of bronze plates riveted over iron and stone, broken where he fell
//   The Whale       half a skeleton, half tarred leather, in a street
//   Leviathan       what was coming through the wave when it stopped
//
// How they are made: a body of signed distance fields, carved once at a fine grain, thinned three times. Bronze is then
// cut along the seams of its plates, and each plate gets its own age. Everything small is colour and normals.
import { MeshoptSimplifier } from '../../plain/tools.mjs';
import { Shape, S, box, extrude, lathe, cylinder, tube, sheet as kitSheet, split, put, normals, carve, thin, compact, boxUV, warp, rng, noise, fbm, ridged, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const { sin, cos, abs, min, max, hypot, atan2, floor, PI, sqrt } = Math, TAU = PI * 2, by = (l, ...v) => v[min(l, v.length - 1)];
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const once = fn => { let v; return () => v || (v = fn()); }, levels = fn => () => [fn(0), fn(1), fn(2)];

/* ---------------------------------------------------------------- tools of this workshop */
// A chain of points [x, y, z, r] as one limb.
function chain(pts, k = 0) {
  const seg = pts.slice(1).map((b, i) => { const a = pts[i], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return { a, d, l: d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, ra: a[3], rb: b[3] }; });
  return (x, y, z) => {
    let best = 1e9;
    for (const s of seg) { const t = clamp(((x - s.a[0]) * s.d[0] + (y - s.a[1]) * s.d[1] + (z - s.a[2]) * s.d[2]) / s.l), v = hypot(x - s.a[0] - s.d[0] * t, y - s.a[1] - s.d[1] * t, z - s.a[2] - s.d[2] * t) - s.ra - (s.rb - s.ra) * t; if (k && best < 1e8) { const h = clamp(.5 + .5 * (v - best) / k); best = lerp(v, best, h) - k * h * (1 - h); } else if (v < best) best = v; }
    return best;
  };
}
// Points on a smooth curve through `pts` (each may carry more numbers, a radius say), n to a span.
function curve(pts, n = 6) {
  const out = [], at = i => pts[clamp(i, 0, pts.length - 1)], sp = (a, b, c, d, t) => b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < n; s++) out.push(sp(at(i - 1), at(i), at(i + 1), at(i + 2), s / n));
  out.push(pts[pts.length - 1].slice()); return out;
}
// A body with many small forms on it, each asked only where it can matter. forms: [{ f, c, r, k, cut }]: a field, the ball it
// lies in, how softly it joins (k), and whether it is taken away rather than added.
const ball = pts => { const c = [0, 1, 2].map(k => (min(...pts.map(p => p[k])) + max(...pts.map(p => p[k]))) / 2); return { c, r: max(...pts.map(p => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + p[3])) }; };
const limb = (pts, k = .2, more) => ({ f: chain(pts, .02), ...ball(pts), k, ...more }), blob = (c, r, k = .2, more) => ({ f: S.ellipsoid(Array.isArray(r) ? r : [r, r, r], c), c, r: max(...[r].flat()), k, ...more });
const twin = f => { const m = o => ({ ...o, c: [-o.c[0], o.c[1], o.c[2]], f: (x, y, z) => o.f(-x, y, z) }); return f.flatMap(o => [o, m(o)]); };
const body = (base, forms) => (x, y, z) => {
  let d = base(x, y, z);
  for (const o of forms) {
    const far = hypot(x - o.c[0], y - o.c[1], z - o.c[2]) - o.r, k = o.k;
    if (o.cut) { if (far > k + 1 && -far < d) { if (d > -far - k) continue; } if (-far < d - k) continue; const v = -o.f(x, y, z), h = clamp(.5 - .5 * (v - d) / k); d = lerp(v, d, h) + k * h * (1 - h); continue; }
    if (far > d + k) continue; const v = o.f(x, y, z), h = clamp(.5 + .5 * (v - d) / k); d = lerp(v, d, h) - k * h * (1 - h);
  }
  return d;
};
// carve() lays texture on as it goes, which splits its vertices; joined again they can be thinned and cut freely.
function weld(m) {
  const at = new Map(), o = { p: [], n: [], uv: [], i: [] };
  for (const v of m.i) { const k = m.p[v * 3] + ',' + m.p[v * 3 + 1] + ',' + m.p[v * 3 + 2]; let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); o.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(0, 0); } o.i.push(j); }
  return o;
}
// Crumbs that a cut left hanging in the air are dropped: pieces of fewer than `least` triangles.
function whole(m, least = 60) {
  const up = Int32Array.from({ length: m.p.length / 3 }, (_, v) => v), top = v => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; }, n = new Map();
  for (let t = 0; t < m.i.length; t += 3) { const a = top(m.i[t]); up[top(m.i[t + 1])] = a; up[top(m.i[t + 2])] = a; }
  for (let t = 0; t < m.i.length; t += 3) { const a = top(m.i[t]); n.set(a, (n.get(a) || 0) + 1); }
  const i = []; for (let t = 0; t < m.i.length; t += 3) if (n.get(top(m.i[t])) >= least) i.push(m.i[t], m.i[t + 1], m.i[t + 2]); return compact({ ...m, i });
}
// The same form in about `count` triangles. care: how much its normals count; edge: leave its open rims as they are.
function less(m, count, { care = .3, error = 1, edge = false } = {}) {
  if (m.i.length / 3 <= count) return m;
  const p = Float32Array.from(m.p), n = Float32Array.from(m.n), I = Uint32Array.from(m.i), flags = edge ? ['LockBorder'] : [];
  let [idx] = MeshoptSimplifier.simplifyWithAttributes(I, p, 3, n, 3, [care, care, care], null, count * 3, error, flags);
  if (idx.length > count * 4 && !edge) [idx] = MeshoptSimplifier.simplifySloppy(I, p, 3, null, count * 3, 1);
  return compact({ ...m, i: Array.from(idx) });
}
// Normals read from a finer field than the mesh was made of: wrinkles that cost no triangles. put them on after thinning.
const relief = (m, f, e = .05, k = 1) => { const o = { ...m, n: m.n.slice() }; for (let v = 0; v < m.p.length; v += 3) { const [x, y, z] = [m.p[v], m.p[v + 1], m.p[v + 2]], g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = hypot(...g) || 1, q = [0, 1, 2].map(j => lerp(m.n[v + j], g[j] / l, k)), w = hypot(...q) || 1; for (let j = 0; j < 3; j++) o.n[v + j] = q[j] / w; } return o; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
const merge = (...list) => { const m = { p: [], n: [], uv: [], i: [] }, c = list.some(q => q.c); if (c) m.c = []; for (const q of list) { const b = m.p.length / 3; for (const k of ['p', 'n', 'uv']) for (const v of q[k]) m[k].push(v); if (c) for (let v = 0; v < q.p.length / 3; v++) m.c.push(...(q.c ? q.c.slice(v * 4, v * 4 + 4) : [1, 1, 1, 0])); for (const v of q.i) m.i.push(v + b); } return m; };
// Colour laid on a mesh in its own space, before it is turned and put down. fn(x, y, z, nx, ny, nz) -> [r, g, b, glow?]
const dye = (m, fn) => { const c = []; for (let v = 0; v < m.p.length; v += 3) { const t = fn(m.p[v], m.p[v + 1], m.p[v + 2], m.n[v], m.n[v + 1], m.n[v + 2]), o = m.c ? m.c.slice(v / 3 * 4, v / 3 * 4 + 4) : [1, 1, 1, 0]; c.push(t[0] * o[0], t[1] * o[1], t[2] * o[2], max(o[3], t[3] || 0)); } return { ...m, c }; };
const scaleUV = (m, k) => ({ ...m, uv: m.uv.map(v => v * k) });
const bigUV = m => scaleUV(boxUV(m), .5);                    // for his skin: its runs and patches as wide as a giant's, not a door's
const pick = (m, keep) => { const i = []; for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [m.i[t] * 3, m.i[t + 1] * 3, m.i[t + 2] * 3]; if (keep((m.p[a] + m.p[b] + m.p[c]) / 3, (m.p[a + 1] + m.p[b + 1] + m.p[c + 1]) / 3, (m.p[a + 2] + m.p[b + 2] + m.p[c + 2]) / 3)) i.push(m.i[t], m.i[t + 1], m.i[t + 2]); } return compact({ ...m, i }); };
// Cuts a mesh along g(x, y, z) = 0: no triangle lies across it afterwards.
function cut(m, g, eps = 1e-3) {
  const o = { p: m.p.slice(), n: m.n.slice(), uv: m.uv.slice(), c: m.c ? m.c.slice() : undefined, i: [] }, d = []; for (let v = 0; v < m.p.length; v += 3) { const q = g(m.p[v], m.p[v + 1], m.p[v + 2]); d.push(abs(q) < eps ? 0 : q); }
  const mid = new Map(), at = (a, b) => {
    const k = a < b ? a * 1e7 + b : b * 1e7 + a; let j = mid.get(k); if (j !== undefined) return j; const t = d[a] / (d[a] - d[b]); j = o.p.length / 3; mid.set(k, j);
    for (const [q, n] of [['p', 3], ['n', 3], ['uv', 2], ['c', 4]]) if (o[q]) for (let e = 0; e < n; e++) o[q].push(lerp(o[q][a * n + e], o[q][b * n + e], t));
    const l = hypot(o.n[j * 3], o.n[j * 3 + 1], o.n[j * 3 + 2]) || 1; for (let e = 0; e < 3; e++) o.n[j * 3 + e] /= l; return j;
  };
  for (let t = 0; t < m.i.length; t += 3) {
    let v = [m.i[t], m.i[t + 1], m.i[t + 2]]; const s = v.map(q => Math.sign(d[q])); if (max(...s) <= 0 || min(...s) >= 0) { o.i.push(...v); continue; }
    while (!(Math.sign(d[v[0]]) !== 0 && Math.sign(d[v[0]]) !== Math.sign(d[v[1]]) && Math.sign(d[v[0]]) !== Math.sign(d[v[2]]))) v = [v[1], v[2], v[0]];
    const [a, b, c] = v, p = d[b] === 0 ? b : at(a, b), q = d[c] === 0 ? c : at(a, c); o.i.push(a, p, q); if (p !== b) o.i.push(p, b, q); if (q !== c) o.i.push(b, c, q);
  }
  return compact(o);
}
// What lies under the ground goes.
const ground = (m, y = -.04) => pick(cut(m, (_, q) => q - y), (_, q) => q > y);
// kit's sheet with normals of its own form, seen from both sides.
const sheet = (fn, nu, nv, o = {}) => { const m = normals(kitSheet(fn, nu, nv, { ...o, double: false }), 180); return o.double === false ? m : merge(m, flip(m)); };
const rod = (pts, r, seg = 4, cap = false) => tube(pts.map(p => [p[0], p[1], p[2], p[3] ?? r]), seg, { cap });

// Salt blown against a thing: highest where it stands, gone `wide` metres from it. near(x, z): metres to its foot.
function drift(near, half, { high = .9, wide = 3, cell = .42, count = 500, seed = 1, gaps = [], south = .5 } = {}) {
  const h = (x, z) => { const d = near(x, z); if (d > wide) return -.05 - (d - wide) * .15; let q = high * (1 - south / 2 + south * smooth(-half[1], half[1], z)) * (.62 + .6 * noise(x / 3.1, z / 3.1, 1, seed)); for (const [gx, gz, r] of gaps) q *= smooth(r * .55, r, hypot(x - gx, z - gz)); return q * smooth(wide, -.2, d) ** 1.4 - .05 + noise(x / .8, z / .8, 2, seed) * .03; };
  return carve((x, y, z) => (y - h(x, z)) * .75, [-half[0] - wide, -.3, -half[1] - wide], [half[0] + wide, high * 1.6 + .4, half[1] + wide], cell, count, { floor: true, error: .2, hard: 70 });
}
const SALT = (x, y, z, nx, ny) => mul3([1.2, 1.18, 1.14], .92 + noise(x * .9, y, z * .9, 3) * .14 - (1 - ny) * .12);

/* ---------------------------------------------------------------- bronze */
// The Greeks cast such a figure in courses, from the feet up, of plates a man and a half wide, riveted and pinned to iron
// inside. plates() cuts a skin along those seams (courses `step` high along y, `count(j)` plates round the axis) and says
// what becomes of each: how(j, i) -> null (it has fallen off) or { tint }.
function plates(m, { step = 1.5, from = 0, count = () => 8, axis = () => [0, 0], seam = .04, how = () => ({}) }) {
  const y1 = max(...m.p.filter((_, k) => k % 3 === 1)), y0 = min(...m.p.filter((_, k) => k % 3 === 1)), list = [];
  const j0 = floor((y0 - from) / step), j1 = floor((y1 - from) / step);
  for (let j = j0 + 1; j <= j1; j++) for (const e of seam ? [-seam, seam] : [0]) m = cut(m, (x, y) => y - from - j * step - e);
  for (let j = j0; j <= j1; j++) {
    const lo = from + j * step, n = count(j), [ax, az] = axis(lo + step / 2), off = (j & 1) * .5; let c = pick(m, (x, y) => y > lo - (seam || 0) && y <= lo + step - (seam || 0)); if (!c.i.length) continue;
    const flat = i => { const a = (i + off) / n * TAU, C = cos(a), Q = sin(a); return (x, y, z) => (x - ax) * C - (z - az) * Q; };
    for (let i = 0; i < n / 2; i++) { const g = flat(i); for (const e of seam ? [-seam, seam] : [0]) c = cut(c, (x, y, z) => g(x, y, z) - e); }
    const which = (x, y, z) => { if (seam && y < lo + seam) return -1; const a = ((atan2(x - ax, z - az) / TAU * n - off) % n + n) % n; if (seam) for (const q of [floor(a), Math.ceil(a)]) if (abs(flat(q)(x, y, z)) < seam) return -1; return floor(a); };
    const groups = new Map(); for (let t = 0; t < c.i.length; t += 3) { const v = [0, 1, 2].map(k => (c.p[c.i[t] * 3 + k] + c.p[c.i[t + 1] * 3 + k] + c.p[c.i[t + 2] * 3 + k]) / 3), a = ((atan2(v[0] - ax, v[2] - az) / TAU * n - off) % n + n) % n, w = which(...v), k = floor(a) * 2 + (w < 0 ? 1 : 0); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c.i[t], c.i[t + 1], c.i[t + 2]); }
    for (const [k, i] of groups) { const h = how(j, k >> 1); if (h) list.push({ mesh: compact({ ...c, i }), seam: k & 1, j, i: k >> 1, ...h }); }
  }
  return list;
}
// From the ground a thing lies on back to its own space.
const seen = ({ at, rot }) => { let q = null; S.move((x, y, z) => { q = [x, y, z]; return 0; }, [0, 0, 0])(0, 0, 0); const f = S.move((x, y, z) => { q = [x, y, z]; return 0; }, at, rot[1], rot[0], rot[2]); return (x, y, z) => { f(x, y, z); return q; }; };
const roll = (a, b, s) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(s | 0, 1442695041); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// What two thousand years and one flood do to it: pale green where rain ran, brown where it was rubbed, salt at the foot.
const bronze = (seed, { foot = 1.4, salt = 1, base = [1.5, 1.78, 1.72] } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul3(base, 1 + fbm(x / 2.1, y / 2.6, z / 2.1, seed) * .5);
  const run = smooth(.05, .5, noise(x * 1.6, y * .12, z * 1.6, seed + 3)) * (1 - abs(ny)); c = mix3(c, mul3(c, [1.5, 1.55, 1.45]), run * .55);
  const dark = smooth(.1, .55, noise(x * .9 + 4, y * .16, z * .9, seed + 5)) * (1 - abs(ny)); c = mix3(c, mul3(c, [.5, .42, .36]), dark * .7);
  const s = smooth(foot, 0, y + noise(x * .8, 3, z * .8, seed + 7) * foot * .55) * salt; c = mix3(c, [2.4, 2.35, 2.25], s * .85);
  const top = smooth(.55, .95, ny) * smooth(-.1, .35, fbm(x / 1.7, 1, z / 1.7, seed + 9)) * salt; return mix3(c, [2.3, 2.25, 2.15], top * .7);
};
const age = (j, i, s) => { const a = roll(j, i, s), b = roll(j, i, s + 1); return mul3(mix3([1.05, 1.08, 1.02], [.72, .6, .5], b * b), .78 + a * .42); };   // each plate its own

const parts = {};

/* ================================================================ Fallen Helios: the head */
// In its own space: chin at y = 0, the face to +z, 9 m to the top of the skull. A bronze of the great age: heavy lids, a
// straight nose, lips parted; what was once a breath is now a door. The eyes were set in, marble and gold; one is left.
const HEAD = { at: [0, -1.86, .35], rot: [-.25, 0, .1] };
const head = once(() => {
  const EX = 1.28, EY = 5.62;
  const base = S.blend(.7, S.ellipsoid([3.0, 3.15, 3.65], [0, 5.95, -1.0]), S.ellipsoid([2.55, 3.9, 2.9], [0, 4.1, .35]), S.ellipsoid([1.75, 1.35, 1.6], [0, 1.25, 1.25]), S.limb([0, 2.2, -1.4], [0, -2.6, -2.2], 2.15, 2.35));
  const face = twin([
    blob([1.62, 4.35, 1.75], [.92, .8, .95], .6), blob([1.75, 2.0, .75], [.75, 1.25, 1.2], .6),                         // cheekbone, jaw
    limb([[.42, 6.42, 3.0, .3], [1.15, 6.68, 2.83, .33], [1.95, 6.45, 2.25, .3], [2.4, 5.95, 1.5, .24]], .32),           // the brow
    blob([EX, EY - .02, 3.02], [.98, .62, .72], .28, { cut: true }), blob([.55, 5.5, 3.35], [.34, .5, .5], .25, { cut: true })   // the socket, the corner by the nose
  ]);
  const nose = [limb([[0, 6.55, 2.95, .36], [0, 5.6, 3.22, .34], [0, 4.55, 3.72, .46]], .22), blob([0, 4.42, 3.78], [.46, .42, .46], .18), ...twin([blob([.44, 4.32, 3.4], [.32, .31, .42], .14), limb([[.24, 4.02, 3.62, .15], [.22, 4.3, 3.5, .15]], .08, { cut: true }), limb([[.72, 4.35, 3.1, .1], [1.3, 3.75, 2.75, .13], [1.65, 3.1, 2.2, .1]], .22, { cut: true })])];
  // lids: a thick rim above and below the hollow the eye sat in
  const lid = (s, up) => { const r = .93, pts = []; for (let i = 0; i <= 6; i++) { const a = lerp(-1.1, 1.05, i / 6), u = sin(a) * r, h = up ? .47 * cos(a * 1.25) + .1 : -.34 * cos(a * 1.2) + .04; pts.push([s * (EX + u), EY + h - (up ? 0 : .02), 2.5 + cos(a) * .55 - (s * u > 0 ? .12 : 0) * abs(u) - max(0, u) * .32, up ? .17 : .12]); } return limb(pts, .07); };
  const lids = [lid(1, 1), lid(1, 0), lid(-1, 1), lid(-1, 0)];
  // the mouth: an oval cut right through, its lips drawn round it
  const MY = 2.42, W = 1.42, H = 1.3, lipZ = (x, y) => 3.12 - x * x * .34 - (y - MY) * (y > MY ? -.02 : -.1) + (y < MY ? -.16 : .12), ring = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU, x = sin(a) * W * 1.04, up = cos(a), y = MY + up * H * 1.02 - (up > .7 ? .16 * Math.exp(-((x / .3) ** 2)) : 0); ring.push([x, y, lipZ(x, y), up > 0 ? .3 - abs(sin(a)) * .13 : .37 - abs(sin(a)) * .2]); }
  const lips = { f: chain(ring, .03), c: [0, MY, 2.8], r: 2.4, k: .2 };
  const chin = [blob([0, .72, 2.35], [.85, .62, .62], .35), limb([[-.75, 1.0, 2.72, .1], [0, .95, 2.95, .12], [.75, 1.0, 2.72, .1]], .22, { cut: true })];
  // hair flung back from the face like flames: three rows of locks, and a whorl behind
  const r = rng(77), locks = [];
  for (const [n, z0, r0, out, long, tw, t0] of [[17, 1.15, .5, 1.0, 1.0, .9, 2.35], [15, -.15, .66, 1.25, 1.5, -.8, 2.5], [13, -1.6, .72, .9, 1.9, .7, 2.6]]) for (let i = 0; i < n; i++) {
    const a = lerp(-t0, t0, (i + .5) / n) + r.range(-.05, .05), R = q => { const c = cos(a), s = sin(a); return [s * (2.68 + q), 4.75 + c * (c > 0 ? 3.35 : 2.6) + c * q * .8]; }, w = tw * (i % 2 ? 1 : .55), pts = [];
    for (let k = 0; k <= 5; k++) { const t = k / 5, q = lerp(-.15, out * .8, sin(t * 2.2)) + r.range(-.05, .05), [x, y] = R(q), side = sin(t * 4.6 + i) * .34 * w; pts.push([x + cos(a) * side, y - sin(a) * side - t * t * (.25 + abs(sin(a)) * .9), z0 - t * long + sin(t * 5 + i * 2) * .1, r0 * (1 - t * .72) * r.range(.9, 1.08)]); }
    locks.push(limb(curve(pts, 2), .16));
  }
  // (the hairline's own curls, before the crown)
  for (let i = 0; i < 15; i++) { const a = lerp(-1.72, 1.72, (i + .5) / 15), s = sin(a), c = cos(a), turn = i % 2 ? 1 : -1, pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6, q = 2.48 + sin(t * 2.4) * .78 + r.range(-.04, .04), side = sin(t * 5) * .34 * turn; pts.push([s * q * 1.03 + c * side, 5.3 + c * q - s * side, 1.95 + sin(t * 3) * .22 - t * 1.25 - abs(s) * .3, lerp(.5, .3, t) * r.range(.9, 1.1)]); } locks.push(limb(curve(pts, 2), .05)); }
  // (behind: two rings of long waves from a whorl)
  for (const [n, p0, p1, r0, o] of [[9, .12, .95, .42, .16], [15, .8, 1.75, .5, .24]]) for (let i = 0; i < n; i++) { const a = (i + r.range(-.12, .12)) / n * TAU, pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6, p = lerp(p0, p1, t), b = a + t * .5 + sin(t * 6 + i * 1.7) * .16 / max(.4, sin(p)), R = 1 + (o + sin(t * PI) * .12) / 3.2; pts.push([sin(p) * sin(b) * 3.0 * R, 5.95 + sin(p) * cos(b) * 3.15 * R, -1 - cos(p) * 3.65 * R, r0 * (1 - t * .5)]); } locks.push(limb(curve(pts, 2), .1)); }
  const f0 = body(base, [...face, ...chin, ...nose, lips, ...lids]), f1 = body(f0, locks.map(o => o));
  // what is missing: the neck's jagged end, a breach low in the back of the skull, the empty eye
  const throat = (x, y, z) => { const a = (x / W) ** 2 + ((y - MY) / H) ** 2, d = (sqrt(a) - 1) * min(W, H); return max(d, 1.2 - z); };
  const eye = s => S.ellipsoid([.74, .4, 1.5], [s * EX, EY + .02, 2.6]);
  const breach = S.rough(S.ellipsoid([1.45, 2.3, 2.1], [1.35, 3.7, -4.1]), .4, 1.3, 5, 3);
  const f = (x, y, z) => { let d = f1(x, y, z) + fbm(x / .9, y / .9, z / .9, 9, 2) * .035; d = max(d, -throat(x, y, z)); if (z > 0) { d = max(d, -eye(1)(x, y, z)); d = max(d, -eye(-1)(x, y, z)); } return max(d, -breach(x, y, z)); };
  // the inside is wanted hollow: a skin .2 m thick
  return { f, solid: f1, hair: (x, y, z) => smooth(.03, .14, f0(x, y, z)), open: { throat, breach }, EX, EY, mesh: once(() => { const hollow = (x, y, z) => { const v = f(x, y, z); return v < .3 ? max(v, -(f1(x, y, z) + .3)) : v; }; return whole(weld(carve(hollow, [-4.6, .9, -5.6], [4.6, 10.4, 4.6], .115)), 400); }) };
});

const RAYS = 11;
parts.helios_head = levels(l => {
  const s = new Shape(), H = head(), m0 = less(H.mesh(), by(l, 5560, 2250, 420), { care: by(l, .2, .15, .06), error: .5 }), place = { at: HEAD.at, rot: HEAD.rot };
  const inside = (x, y, z) => H.solid(x, y, z) < -.16;
  const paint = m => dye(m, (x, y, z, nx, ny, nz) => { if (inside(x, y, z)) return [.42, .38, .34]; const hair = H.hair(x, y, z), deep = smooth(.75, 0, H.hair(x, y, z)) * smooth(.2, -.2, noise(x * 1.2, y * 1.2, z * 1.2, 41)); return mix3(mul3([1.12, 1.12, 1.06], 1 - deep * .1), [.66, .56, .42], hair * .85); });
  const world = bronze(31, { foot: 1.6 });
  if (l === 0) {
    const skin = pick(m0, (x, y, z) => !inside(x, y, z)), inner = less(pick(m0, inside), 1500, { care: .1, edge: true });
    s.add(ground(put(bigUV(paint(inner)), place)), 'verdigris', { tint: [.8, .8, .8] });
    for (const q of plates(skin, { step: 1.85, from: .55, count: () => 6, axis: () => [0, -.6], seam: .025, how: (j, i) => ({ tint: age(j, i, 5) }) })) s.add(ground(put(bigUV(paint(q.mesh)), place)), 'verdigris', { tint: (...p) => mul3(world(...p), q.seam ? mul3(q.tint, .5) : q.tint) });
  }
  else s.add(ground(put(bigUV(paint(m0)), place)), 'verdigris', { tint: (...p) => mul3(world(...p), .84) });
  if (l < 2) { const M = seen(HEAD); s.add(drift((x, z) => H.solid(...M(x, .25, z)), [4.4, 5], { high: 1.15, wide: 3.2, cell: by(l, .34, .6), count: by(l, 560, 180), seed: 6, gaps: [[0, 0, 3.6], [-.2, 3.4, 2.7], [-.3, 5.6, 2.8], [1.3, -3.8, 2.4], [1.7, -6, 2.6]] }), 'salt', { tint: SALT }); }
  // the eye that is left stares at the sun
  const eye = put(lathe(l > 1 ? [[.8, 0], [.62, .5], [0, .8]] : [[.86, 0], [.8, .32], [.62, .58], [.42, .74]], by(l, 20, 10, 5), { hard: 60 }), { rot: [PI / 2, 0, 0] }), iris = lathe([[.44, .735], [.36, .79], [.19, .8]], by(l, 20, 10, 5)), pupil = lathe([[.2, .8], [.17, .74], [0, .7]], by(l, 14, 8, 5));
  const EYE = m => put(put(m, { rot: [-.1, -.06, 0], at: [H.EX, H.EY + .02, 1.98] }), place);
  s.add(EYE(eye), 'marble', { tint: (x, y, z) => mul3([1.25, 1.2, 1.1], 1 + noise(x * 3, y * 3, z * 3, 4) * .16) });
  if (l < 2) { s.add(EYE(put(iris, { rot: [PI / 2, 0, 0] })), 'gold', { tint: [1.25, 1.1, .9] }); s.add(EYE(put(pupil, { rot: [PI / 2, 0, 0] })), 'rock', { tint: [.12, .1, .1] }); }
  // the crown: a band through the hair, and rays; he fell on some of them
  const R = rng(8), band = []; for (let i = 0; i <= by(l, 40, 16, 8); i++) { const a = lerp(-1.95, 1.95, i / by(l, 40, 16, 8)); band.push([sin(a) * 3.16, 5.35 + cos(a) * 3.2, .55 + cos(a) * .1]); }
  const strap = sheet((u, v) => { const k = u * (band.length - 1), i = min(band.length - 2, floor(k)), p = [0, 1, 2].map(q => lerp(band[i][q], band[i + 1][q], k - i)), g = hypot(p[0], p[1] - 5.35); return [p[0] * (1 + .2 / g * sin(v * PI)), p[1] + (p[1] - 5.35) * .2 / g * sin(v * PI), p[2] + (v - .5) * .72]; }, band.length - 1, by(l, 4, 2, 1), { width: 13, height: 1 });
  const golden = (x, y, z) => mul3(mix3([1.15, 1.02, .85], [.62, .7, .6], smooth(-.1, .4, fbm(x * .8, y * .8, z * .8, 12))), 1 + noise(x * 2, y * 2, z * 2, 3) * .15);
  s.add(put(strap, place), 'gold', { tint: golden });
  for (let i = 0; i < RAYS; i++) {
    const a = lerp(-1.42, 1.42, i / (RAYS - 1)), long = [2.4, 3.4, .9, 3.8, 4.3, 4.6, 1.8, 4.3, 3.9, 3.4, .5][i], stub = long < 2, x = sin(a), y = cos(a), at = [x * 3.2, 5.35 + y * 3.25, .58 + y * .1], bend = [0, .1, 0, 0, .05, 0, 0, 0, -.22, .08, 0][i], w = .42, pts = [];
    const nose3 = stub ? .6 : .03, n = by(l, stub ? 1 : 3, 1, 1), g = { p: [], n: [], uv: [], i: [] };
    for (let k = 0; k <= n; k++) { const t = k / n, c = w * lerp(1, nose3, t), q = -.25 + long * t, b = bend * t * t * long; for (const [e, f] of [[c, 0], [0, .17 * lerp(1, .2, t)], [-c, 0], [0, -.17 * lerp(1, .2, t)]]) { g.p.push(at[0] + x * q + y * (e + b), at[1] + y * q - x * (e + b), at[2] + f - t * .25); g.n.push(0, 0, 1); g.uv.push(e, q); } }
    for (let k = 0; k < n; k++) for (let e = 0; e < 4; e++) { const o = k * 4 + e, p = k * 4 + (e + 1) % 4; g.i.push(o, o + 4, p, p, o + 4, p + 4); }
    if (stub) g.i.push(n * 4, n * 4 + 2, n * 4 + 1, n * 4, n * 4 + 3, n * 4 + 2);
    s.add(put(boxUV(normals(g, 20)), place), 'gold', { tint: golden });
  }
  return s.shade({ reach: 3.2, dark: .2, rays: by(l, 48, 40, 32) });
});

// Inside the skull: iron ribs that follow the skin as in every hollow giant, short struts between them, and what is left of
// the pillar of stone that stood in him.
parts.helios_skull = levels(l => {
  const s = new Shape(), H = head(), place = { at: HEAD.at, rot: HEAD.rot }, r = rng(5), NR = 11, wall = (a, y, off = .42) => { const c = sin(a), d = cos(a); let t = .3; for (let k = 0; k < 40; k++) { const v = H.solid(c * t, y, -.7 + d * t) + off; if (v > -.02) break; t += max(.03, -v * .7); } return [c * t, y, -.7 + d * t]; };
  const RUST = (x, y, z) => mul3([.8, .72, .66], .8 + noise(x * 2, y * 2, z * 2, 6) * .4), hole = p => max(0, .6 - H.open.throat(...p)) + max(0, .9 - H.open.breach(...p));
  const line = Array.from({ length: NR }, (_, i) => Array.from({ length: 9 }, (_, j) => { const y = 1.7 + j * .82; return wall((i + .25) / NR * TAU + r.range(-.04, .04), y); }));
  line.forEach((p, i) => { let run = []; const flush = () => { if (run.length > 1) s.add(put(rod(run, .085, by(l, 4, 3)), place), 'iron', { tint: RUST }); run = []; }; for (const q of l ? p.filter((_, k) => k % 2 === 0) : p) { if (hole(q) > .05 || roll(i, q[1] * 10, 3) < .06) flush(); else run.push(q); } flush(); });
  if (l < 2) for (let i = 0; i < NR; i++) for (let j = 0; j < 8; j++) { const a = line[i][j], b = line[(i + 1) % NR][j + 1 - (i + j) % 2 * 1]; if ((i + j) % 2 || roll(i, j, 9) < .22 || hole(a) > .05 || hole(b) > .05) continue; s.add(put(rod([a, b], .05, 3), place), 'iron', { tint: RUST }); }
  // stone blocks: the pillar's foot, and its upper half lying in the back
  const st = (x, z, y, w, h, d, yaw, tx = 0) => s.add(box(w, h, d, l ? 0 : .06), 'stone', { at: [x, y, z], rot: [tx, yaw, tx * .6], tint: (X, Y, Z, nx, ny) => mul3([1.1, 1.06, .98], .75 + noise(X * 2, Y * 2, Z * 2, 8) * .3 + ny * .12) });
  st(-1.35, -1.0, -.05, 1.25, .72, 1.1, .2); st(-1.3, -1.05, .66, 1.12, .6, 1.02, .34); st(-1.42, -.95, 1.25, 1.0, .66, .9, .12); st(-1.2, -1.15, 1.9, .82, .5, .8, .6, .12); if (l < 2) { st(-.35, -1.9, -.08, .8, .5, .6, 1.1, .1); st(-2.0, .35, -.06, .7, .42, .8, 2.2, -.08); }
  return s.shade({ reach: 2.4, dark: .3, rays: 40 });
});

/* ================================================================ Fallen Helios: the hand */
// The right hand he shaded his eyes with, now all that is left above ground of an arm: 9 m from the salt to the longest
// finger, the palm to +z. Its little finger has snapped; iron sticks out of it.
const HAND = { at: [0, -1.7, -.1], rot: [-.12, 0, .09] };
const hand = once(() => {
  // a finger: from its knuckle, spread by `a`, bent forward at each joint, bones as long as `L`
  const finger = (x, y, z, a, bends, L, R) => { let p = [x, y, z], t = 0; const pts = [[...p, R * 1.06]], J = []; bends.forEach((b, i) => { t += b; const d = [sin(a) * cos(t), cos(a) * cos(t), sin(t)], q = p.map((v, k) => v + d[k] * L[i]), m = p.map((v, k) => v + d[k] * L[i] * .5), r1 = R * [.97, .86, .74][i]; pts.push([...m, lerp(R * [1.06, .97, .86][i], r1, .5) * .9], [...q, r1]); J.push({ p: q, d, t }); p = q; }); return { pts, J, end: p, d: J[J.length - 1].d, R }; };
  const F = [finger(1.42, 5.15, .05, .17, [.1, .22, .2], [2.0, 1.35, .95], .55), finger(.42, 5.45, 0, .03, [.02, .12, .16], [2.25, 1.55, 1.05], .58), finger(-.62, 5.3, .02, -.1, [.16, .34, .3], [2.05, 1.45, 1.0], .54), finger(-1.62, 4.8, .1, -.3, [.2, .3], [1.3, .6], .47)];
  const thumb = finger(1.62, 2.35, .5, .82, [.35, -.02, .16], [1.7, 1.35, 1.0], .6);
  const palm = S.blend(.5, S.box([1.72, 1.75, .62], [0, 3.5, 0], .55), S.limb([0, 2.2, -.05], [0, -.4, -.1], 1.22, 1.18), S.limb([.9, 1.9, .35], [1.25, 3.2, .45], .85, .7), S.limb([-1.1, 2.0, .3], [-1.3, 3.9, .3], .75, .62));
  const forms = [...F, thumb].flatMap((g, i) => { const o = [limb(g.pts, .3)]; g.J.slice(0, i === 3 ? 1 : 2).forEach(j => { o.push(blob([j.p[0] - j.d[0] * .05, j.p[1], j.p[2] - g.R * .3], [g.R * .84, g.R * .5, g.R * .8], .16)); });     // knuckles
    if (i !== 3) { const e = g.end, n = [0, -g.d[2], 1]; o.push(blob([e[0], e[1] - .12, e[2] + .02], g.R * .8, .25)); const back = [e[0] - g.d[0] * .1, e[1] - g.d[1] * .08, e[2] - g.R * .62]; o.push(blob(back, [g.R * .46, g.R * .72, .16], .04)); } return o; });
  const lines = [limb([[-1.7, 4.35, .95, .09], [-.4, 4.0, .72, .1], [1.0, 4.4, .72, .08], [1.6, 4.9, .7, .06]], .16, { cut: true }), limb([[1.75, 3.6, 1.1, .09], [.4, 3.4, .75, .1], [-.2, 2.35, .98, .06]], .16, { cut: true }), limb([[1.6, 3.9, 1.0, .08], [-.2, 3.75, .7, .09], [-1.5, 2.9, .95, .07]], .16, { cut: true }), ...F.slice(0, 3).map(g => limb([[g.pts[0][0], 4.2, -.62, .16], [g.pts[0][0] * .55, 2.4, -.95, .1]], .3)), blob([.05, 3.5, 1.35], [1.0, 1.15, .75], .55, { cut: true })];
  const f1 = body(palm, [...forms, ...lines]), e = F[3].end, snap = S.rough(S.plane([-F[3].d[0], -F[3].d[1], -F[3].d[2]], -(F[3].d[0] * e[0] + F[3].d[1] * e[1] + F[3].d[2] * e[2]) + .25), .16, .5, 4, 2), f = (x, y, z) => { const d = f1(x, y, z) + fbm(x / .8, y / .8, z / .8, 19, 2) * .03; return x < e[0] + .72 && hypot(x - e[0], y - e[1], z - e[2]) < 1.6 ? max(d, -snap(x, y, z)) : d; };
  return { f, snap: e, dir: F[3].d, tips: F.slice(0, 3), mesh: once(() => whole(weld(carve(f, [-3.8, .7, -2.2], [5.4, 12, 3.8], .1)), 400)) };
});
parts.helios_hand = levels(l => {
  const s = new Shape(), H = hand(), m0 = less(H.mesh(), by(l, 3700, 1500, 260), { care: by(l, .2, .12, .05), error: .5 }), place = { at: HAND.at, rot: HAND.rot }, world = bronze(51, { foot: 2.1 });
  const paint = m => dye(m, (x, y, z, nx, ny, nz) => { const e = H.snap, k = smooth(.95, .5, hypot(x - e[0], y - e[1], z - e[2])) * smooth(.3, .7, ny); return mix3([1, 1, 1], [.34, .3, .27], k); });
  if (l === 0) for (const q of plates(m0, { step: 1.9, from: .7, count: () => 2, axis: () => [0, 0], seam: .022, how: (j, i) => ({ tint: age(j, i, 15) }) })) s.add(ground(put(bigUV(paint(q.mesh)), place)), 'verdigris', { tint: (...p) => mul3(world(...p), q.seam ? mul3(q.tint, .5) : q.tint) });
  else s.add(ground(put(bigUV(paint(m0)), place)), 'verdigris', { tint: (...p) => mul3(world(...p), .84) });
  if (l < 2) { const e = H.snap, d = H.dir; for (const [a, b, n] of [[.16, .1, .8], [-.2, .05, .55], [.02, -.18, 1.05]]) s.add(put(rod([[e[0] + a, e[1] - .4, e[2] + b], [e[0] + a + d[0] * n * .5, e[1] + d[1] * n * .5, e[2] + b], [e[0] + a * 2.2 + d[0] * n, e[1] + d[1] * n * .85, e[2] + b * 2 + .1]], .05, by(l, 5, 3)), place), 'iron', { tint: [.8, .7, .62] }); }
  if (l < 2) { const M = seen(HAND); s.add(drift((x, z) => H.f(...M(x, .2, z)), [2, 1.6], { high: 1.0, wide: 2.6, cell: by(l, .3, .5), count: by(l, 420, 140), seed: 16 }), 'salt', { tint: SALT }); }
  return s.shade({ reach: 2.6, dark: .22, rays: by(l, 48, 36, 32) });
});

/* ================================================================ Fallen Helios: the breast */
// The front of his trunk from the loins to the collar, lying on its back: a vault of bronze on iron hoops, 15 m long, that
// one walks under from one end to the other. In its own space he stands (y up, the breast to +z); put down, his neck is at
// -z and the light falls through where plates are gone.
const CHEST = { at: [0, .15, 7.4], rot: [-PI / 2, 0, 0] };
const chest = once(() => {
  const base = S.blend(1.2, S.ellipsoid([6.2, 6.2, 5.0], [0, 9.2, 0]), S.ellipsoid([5.0, 6.6, 4.3], [0, 3.2, -.1]), S.ellipsoid([7.2, 2.6, 3.4], [0, 12.4, -.4]), S.limb([0, 13, -.6], [0, 18, -.3], 2.3, 2.2));
  const forms = [...twin([
    blob([2.85, 10.35, 3.35], [2.85, 2.05, 1.75], .55), blob([6.7, 12.1, .2], [1.9, 2.2, 2.3], .6),                              // breast, shoulder
    limb([[.5, 13.35, 3.0, .34], [3.2, 13.8, 2.5, .36], [6.4, 13.6, 1.2, .4]], .35),                                             // collar bone
    limb([[.35, 7.9, 4.75, .2], [1.8, 7.0, 4.55, .3], [3.4, 5.4, 3.7, .32], [4.6, 4.0, 2.2, .3]], .45),                             // the arch of the ribs
    blob([1.12, 6.25, 4.3], [.98, .86, .62], .22), blob([1.15, 4.55, 4.15], [1.02, .82, .62], .22), blob([1.15, 2.85, 4.05], [1.02, .85, .6], .22), blob([1.0, .9, 3.8], [.95, 1.2, .62], .28),   // the belly's muscles
    ...[0, 1, 2, 3].map(i => limb([[5.35 - i * .12, 8.6 - i * 1.25, 2.1 - i * .1, .3], [4.3, 7.9 - i * 1.25, 3.5 - i * .12, .24]], .28)),                                     // serrated flank
    blob([2.9, 9.75, 5.12], [.42, .42, .2], .12)
  ]), limb([[0, 12.9, 3.9, .22], [0, 9.6, 4.95, .26], [0, 7.6, 5.0, .22], [0, 5, 4.75, .15], [0, 1.4, 4.4, .13]], .4, { cut: true }), blob([0, 2.0, 4.75], [.36, .5, .55], .16, { cut: true }), blob([0, 13.7, 3.2], [.75, .55, .7], .4, { cut: true })];
  const f1 = body(base, forms);
  // broken edges: the waist, the neck, the arms' holes, and two great holes where the ribs show
  const waist = S.rough(S.plane([0, -1, 0], -.55), .75, 1.7, 6, 3), neck = S.rough(S.plane([0, 1, 0], 14.6), .6, 1.2, 7, 3), arms = twin([{ f: S.rough(S.ellipsoid([1.9, 1.75, 3.2], [7.7, 11.9, -.2]), .3, 1, 8, 2), c: [0, 0, 0], r: 0, k: 0 }]);
  const holes = S.union(S.rough(S.ellipsoid([1.7, 2.1, 2.4], [-3.7, 6.3, 3.3]), .45, 1.1, 14, 3), S.rough(S.ellipsoid([1.15, 1.5, 2], [2.0, 12.3, 3.4]), .35, 1, 15, 3), S.rough(S.ellipsoid([1.0, .8, 1.6], [3.4, 2.4, 3.6]), .3, .9, 16, 2));
  const f = (x, y, z) => { let d = f1(x, y, z) + fbm(x / 1.4, y / 1.4, z / 1.4, 29, 2) * .06; d = max(d, waist(x, y, z), neck(x, y, z)); for (const a of arms) d = max(d, -a.f(x, y, z)); return max(d, -holes(x, y, z)); };
  return { f, solid: f1, waist, holes, mesh: once(() => whole(weld(carve((x, y, z) => { const v = f(x, y, z); return v < .4 ? max(v, -(f1(x, y, z) + .34)) : v; }, [-9, -.6, -.45], [9, 15.6, 6.4], .15)), 600)) };
});
parts.helios_chest = levels(l => {
  const s = new Shape(), H = chest(), m0 = less(H.mesh(), by(l, 4300, 1800, 360), { care: by(l, .2, .12, .05), error: .8 }), place = { at: CHEST.at, rot: CHEST.rot }, world = bronze(71, { foot: 1.3 }), M = seen(CHEST);
  const inside = (x, y, z) => H.solid(x, y, z) < -.18, low = m => ground(put(m, place));
  if (l === 0) {
    s.add(low(bigUV(less(pick(m0, inside), 1500, { care: .1, edge: true }))), 'verdigris', { tint: [.46, .42, .38] });
    for (const q of plates(pick(m0, (x, y, z) => !inside(x, y, z)), { step: 2.1, from: .4, count: () => 14, axis: () => [0, -3.5], seam: .03, how: (j, i) => ({ tint: age(j, i, 25) }) })) s.add(low(bigUV(q.mesh)), 'verdigris', { tint: (...p) => mul3(world(...p), q.seam ? mul3(q.tint, .5) : q.tint) });
  } else s.add(low(bigUV(dye(m0, (x, y, z) => inside(x, y, z) ? [.46, .42, .38] : [.84, .84, .84]))), 'verdigris', { tint: world });
  // the hoops he was hung on: they follow the skin, a hand inside it, and cross the holes
  const RUST = (x, y, z) => mul3([.8, .72, .66], .8 + noise(x * 2, y * 2, z * 2, 6) * .4), R = rng(3);
  for (let i = 0; i < 9; i++) {
    if (l === 2 && i % 3) continue; const y = 1.5 + i * 1.52, pts = [], gone = i === 3 ? .55 : 9;
    for (let k = 0; k <= by(l, 14, 8, 5); k++) { const a = lerp(-1.62, 1.62, k / by(l, 14, 8, 5)), c = sin(a), d = cos(a); let t = .5; for (let g = 0; g < 40; g++) { const v = H.solid(c * t, y, d * t) + .5; if (v > -.02) break; t += max(.04, -v * .7); } if (a > gone) break; pts.push([c * t, y + R.range(-.04, .04), max(-.2, d * t)]); }
    s.add(low(rod(pts, .12, by(l, 4, 3))), 'iron', { tint: RUST });
  }
  if (l < 2) { for (const x of [-2.6, 2.4]) s.add(low(rod(Array.from({ length: 9 }, (_, k) => { const y = .8 + k * 1.6; let z = 0; for (let g = 0; g < 40; g++) { const v = H.solid(x, y, z) + .62; if (v > -.02) break; z += max(.04, -v * .7); } return [x + noise(k, x, 0, 4) * .2, y, z]; }), .09, by(l, 4, 3))), 'iron', { tint: RUST }); }
  if (l < 2) s.add(drift((x, z) => min(...[-1, 1].map(q => hypot(max(0, abs(x - q * 6.1) - .5), max(0, abs(z - .4) - 6)))), [6.6, 6.4], { high: 1.0, wide: 2.3, cell: by(l, .45, .7), count: by(l, 700, 240), seed: 26, gaps: [[-7.4, -4.6, 1.6], [7.4, -4.6, 1.6]] }), 'salt', { tint: SALT });
  return s.shade({ reach: 4, dark: .22, rays: by(l, 48, 36, 32) });
});

/* ================================================================ Fallen Helios: foot, plinth, shin */
// He broke at the ankles, as such figures do. The left foot never left its place; of the right there are the pins.
const foot = once(() => {
  const base = S.blend(.7, S.ellipsoid([1.35, 1.25, 1.55], [0, 1.15, -3.0]), S.ellipsoid([1.72, .95, 1.75], [.05, .85, 2.15]), S.limb([0, 4.3, -2.25], [-.12, 1.45, 1.7], 1.2, .78), S.limb([0, 3.2, -2.35], [0, 6.6, -2.45], 1.25, 1.42), S.limb([.75, .7, -2.4], [.9, .65, 2], .72, .75));
  const toe = (x, z, L, R, a) => [limb([[x, .72 * R + .22, z, R], [x + sin(a) * L * .5, .85 * R + .3, z + L * .5, R * .92], [x + sin(a) * L, .62 * R + .06, z + L, R * .9]], .22), blob([x + sin(a) * L * .98, R * 1.24, z + L * 1.05], [R * .56, .14, R * .5], .04)];
  const forms = [...toe(-1.05, 3.35, 1.35, .64, -.04), ...toe(-.12, 3.7, 1.25, .43, .02), ...toe(.58, 3.55, 1.1, .4, .06), ...toe(1.17, 3.2, .98, .37, .1), ...toe(1.66, 2.75, .8, .34, .16),
    blob([-1.12, 3.0, -2.35], [.42, .55, .6], .35), blob([1.1, 2.7, -2.55], [.42, .55, .6], .35), blob([-1.55, .95, -.2], [.75, .85, 1.9], .6, { cut: true }), ...[-.95, -.2, .5, 1.05].map((x, i) => limb([[x * .35, 2.95, -1.0, .1], [x * .8, 1.95, 1.2, .12], [x, 1.35, 3.0, .12]], .25)),
    blob([.95, 2.9, -3.7], [.55, 1.6, .6], .4, { cut: true }), blob([-.95, 2.9, -3.7], [.55, 1.6, .6], .4, { cut: true })];
  const f1 = body(base, forms), top = S.rough(S.plane([.16, 1, .22], 5.0), .5, 1.1, 12, 3), core = (x, y, z) => hypot(x, z + 2.4) - .78;
  const f = (x, y, z) => { const d = f1(x, y, z) + fbm(x / .8, y / .8, z / .8, 39, 2) * .03; return max(d, top(x, y, z), y > 3.4 ? -max(d + .26, 3.7 - y) : -9); };
  return { f, mesh: once(() => whole(weld(carve(f, [-2.7, -.3, -5], [2.8, 6, 5.6], .1)), 400)) };
});
const PLINTH = 2.9;
parts.helios_foot = levels(l => {
  const s = new Shape(), H = foot(), r = rng(61), world = bronze(91, { foot: .01 }), at = [-2.3, PLINTH, .35];
  const m0 = less(pick(H.mesh(), (x, y) => y > -.02), by(l, 2100, 1200, 220), { care: by(l, .2, .12, .05), error: .5 }), place = { at, rot: [0, .1, 0] };
  const paint = m => dye(m, (x, y, z) => y > 3.75 && hypot(x, z + 2.4) < 1.12 ? [.36, .32, .3] : [1, 1, 1]);
  if (l === 0) for (const q of plates(m0, { step: 1.7, from: -.1, count: () => 4, axis: y => [0, y < 2 ? 0 : -2.3], seam: .022, how: (j, i) => ({ tint: age(j, i, 35) }) })) s.add(put(bigUV(paint(q.mesh)), place), 'verdigris', { tint: (...p) => mul3(world(...p), q.seam ? mul3(q.tint, .5) : q.tint) });
  else s.add(put(bigUV(paint(m0)), place), 'verdigris', { tint: (...p) => mul3(world(...p), .84) });
  // the stone in the ankle, and the iron it was pinned with
  s.add(put(cylinder(.72, 1.5, by(l, 9, 6, 4), { top: .6 }), { at: [at[0] - .22, PLINTH + 3.75, at[2] - 2.35], rot: [.1, 0, .12] }), 'stone', { tint: [.95, .9, .82] });
  const pin = (x, y, z, h, a, b) => s.add(rod([[x, y, z], [x + a * .4, y + h * .6, z + b * .3], [x + a, y + h, z + b]], .085, by(l, 5, 3)), 'iron', { tint: [.8, .7, .62] });
  if (l < 2) { pin(at[0] - .6, PLINTH + 4.6, -2.6, 1.9, -.2, -.3); pin(at[0] + .3, PLINTH + 4.6, -2.1, 1.3, .5, .3); pin(at[0] - .1, PLINTH + 4.6, -1.4, 1.6, .1, .7); pin(at[0] + .55, PLINTH + 4.4, -2.9, 1.1, .3, -.5); }
  // the plinth: courses of white blocks round a rubble heart, two steps, its south-east corner gone
  const W = 5.6, D = 5.9, tint = (x, y, z, nx, ny, nz) => { const c = mul3([1.06, 1.02, .94], .9 + fbm(x * .5, y * .5, z * .5, 21) * .4), run = smooth(.05, .5, noise(x * 1.4, y * .16, z * 1.4, 23)) * (1 - abs(ny)); return mix3(mix3(c, mul3(c, [.6, .52, .42]), run * .6), [1.35, 1.32, 1.26], smooth(1.1, 0, y + noise(x, 0, z, 4) * .5) * .8); };
  const gone = (x, y, z) => x > W - 3.4 * (y / PLINTH + .15) && z > D - 3.8 * (y / PLINTH + .1);
  if (l === 2) { s.add(box(W * 2, PLINTH, D * 2), 'marble', { tint }); s.add(box(W * 2 + 2, .7, D * 2 + 2), 'marble', { tint }); }
  else {
    s.add(box(W * 2 - 1.3, PLINTH - .06, D * 2 - 1.3), 'stone', { tint: [.8, .76, .7] });
    const rowsY = [0, .72, 1.42, 2.12, PLINTH];
    for (let c = 0; c < 4; c++) for (const [ax, L, off] of [['x', W, D], ['x', W, -D], ['z', D, W], ['z', D, -W]]) { const h = rowsY[c + 1] - rowsY[c]; let t = -L + (c & 1 ? .9 : 0); if (c & 1) t = -L; for (let k = 0; t < L - .05; k++) { let w = c & 1 && !k ? 1.1 : r.range(1.9, 2.5); if (l) w *= 1.6; if (L - t - w < .8) w = L - t; const m = t + w / 2, x = ax === 'x' ? m : off, z = ax === 'x' ? off : m; t += w; if (gone(x, rowsY[c] + .2, z) || roll(c, m * 7, off > 0 ? 3 : 4) < .035) continue; const e = c === 3 ? .16 : c === 0 ? .12 : 0, jut = r.range(-.03, .03); s.add(box((ax === 'x' ? w : .95 + e) - .025, h - .02, (ax === 'x' ? .95 + e : w) - .025, l ? 0 : .045), 'marble', { at: [x - (ax === 'z' ? Math.sign(off) * (.475 - e / 2 - jut) : 0), rowsY[c], z - (ax === 'x' ? Math.sign(off) * (.475 - e / 2 - jut) : 0)], tint }); } }
    // paving on top, and the steps
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = -W + .6 + (i + .5) * (W * 2 - 1.2) / 4, z = -D + .6 + (j + .5) * (D * 2 - 1.2) / 4; if (gone(x + .8, PLINTH, z + .8)) continue; s.add(box((W * 2 - 1.2) / 4 - .03, .24, (D * 2 - 1.2) / 4 - .03, 0), 'marble', { at: [x, PLINTH - .24 + r.range(-.02, .02), z], tint }); }
    for (const [h, o] of [[.34, 1.1]]) for (const [ax, L, off] of [['x', W + o, D + o / 2], ['x', W + o, -D - o / 2], ['z', D, W + o / 2], ['z', D, -W - o / 2]]) { let t = -L; while (t < L - .05) { let w = r.range(2.2, 3.1); if (L - t - w < 1) w = L - t; const m = t + w / 2; t += w; if (roll(m * 5, off, 8) < .1) continue; s.add(box(ax === 'x' ? w - .03 : o, h, ax === 'x' ? o : w - .03, l ? 0 : .04), 'marble', { at: [ax === 'x' ? m : off, r.range(-.05, .01), ax === 'x' ? off : m], rot: [r.range(-.02, .02), 0, r.range(-.02, .02)], tint }); } }
    // the corner's blocks at its foot; the holes where the other foot was pinned
    for (let i = 0; i < by(l, 9, 4); i++) { const a = r.range(-.2, 1.7), q = r.range(4.6, 8.6); s.add(box(r.range(.7, 1.9), r.range(.5, .75), r.range(.7, 1.1), l ? 0 : .06), 'marble', { at: [2.8 + sin(a) * q * .75, r.range(-.2, .05), 2.6 + cos(a) * q * .75], rot: [r.range(-.3, .3), r() * 6, r.range(-.3, .3)], tint }); }
    const HOLE = [.2, .18, .17]; for (const [x, z] of [[2.2, -2.6], [2.9, -2.3], [2.4, -1.9], [2.3, 1.0], [3.1, .7]]) s.add(put(cylinder(.17, .02, 8, {}), { at: [x, PLINTH + .015, z] }), 'rock', { tint: HOLE });
    pin(2.55, PLINTH, -2.2, .9, .4, -.2); pin(2.9, PLINTH, .3, .5, .3, .2);
    const wash = drift((x, z) => max(abs(x) - W - 1, abs(z) - D - 1), [W + 1, D + 1], { high: .9, wide: 2.4, cell: by(l, .5, .8), count: by(l, 520, 200), seed: 36 }); s.add(wash, 'salt', { tint: SALT });
  }
  return s.shade({ reach: 3, dark: .25, rays: by(l, 40, 36, 32) });
});
// A leg from the knee to the ankle, on its side, open at both ends. It serves as a forearm too, smaller. Along x, the knee at -x.
const SHIN = { at: [6.0, 1.2, 0], rot: [-.5, 0, PI / 2] };
const shin = once(() => {
  const base = S.blend(.8, S.limb([0, 12.6, 0], [0, 9.2, -.25], 1.75, 1.82), S.limb([0, 9.2, -.35], [0, 4.4, -.15], 1.75, 1.18), S.limb([0, 4.4, -.1], [0, -.5, 0], 1.15, 1.08));
  const forms = [blob([-.62, 8.6, -1.15], [1.15, 2.7, 1.15], .5), blob([.75, 8.2, -1.05], [1.05, 2.3, 1.05], .5), limb([[0, 10.6, 1.35, .35], [.1, 7.5, 1.2, .3], [.05, 3.5, .72, .24], [0, 1.2, .7, .2]], .35), blob([0, 11.6, 1.25], [.95, 1.05, .75], .3), blob([-.75, 10.7, 1.05], [.4, .5, .4], .25, { cut: true }), blob([.75, 10.7, 1.05], [.4, .5, .4], .25, { cut: true })];
  const f1 = body(base, forms), a = S.rough(S.plane([.1, 1, -.15], 12.1), .55, 1.1, 22, 3), b = S.rough(S.plane([0, -1, .2], -.6), .4, .9, 23, 3), gap = S.rough(S.ellipsoid([.8, 1.3, 1.2], [1.35, 5.9, .4]), .3, .8, 24, 2);
  const f = (x, y, z) => { const d = f1(x, y, z) + fbm(x / .9, y / .9, z / .9, 49, 2) * .035; return max(d, a(x, y, z), b(x, y, z), -gap(x, y, z), -(d + .24)); };
  return { f, solid: f1, mesh: once(() => whole(weld(carve(f, [-2.6, -.3, -2.8], [2.6, 13.2, 2.4], .105)), 400)) };
});
parts.helios_shin = levels(l => {
  const s = new Shape(), H = shin(), m0 = less(H.mesh(), by(l, 2520, 1300, 220), { care: by(l, .18, .12, .05), error: .5 }), place = { at: SHIN.at, rot: SHIN.rot }, world = bronze(101, { foot: 1.0 });
  const inside = (x, y, z) => H.solid(x, y, z) < -.13;
  if (l === 0) { s.add(ground(put(bigUV(less(pick(m0, inside), 700, { care: .1, edge: true })), place)), 'verdigris', { tint: [.42, .38, .35] }); for (const q of plates(pick(m0, (x, y, z) => !inside(x, y, z)), { step: 1.6, from: .2, count: () => 4, seam: .022, how: (j, i) => ({ tint: age(j, i, 45) }) })) s.add(ground(put(bigUV(q.mesh), place)), 'verdigris', { tint: (...p) => mul3(world(...p), q.seam ? mul3(q.tint, .5) : q.tint) }); }
  else s.add(ground(put(bigUV(dye(m0, (x, y, z) => inside(x, y, z) ? [.42, .38, .35] : [.84, .84, .84])), place)), 'verdigris', { tint: world });
  // stone still in it, and the iron that held both
  const r = rng(9), TS = (x, y, z) => mul3([1.02, .97, .88], .8 + noise(x * 1.5, y * 1.5, z * 1.5, 8) * .35);
  if (l < 2) { const heart = S.rough(S.both(S.limb([0, 13, 0], [0, .1, .05], 1.22, .78), S.plane([.2, 1, .3], 12.2), S.plane([0, -1, 0], -.55)), .22, .9, 25, 3); s.add(whole(ground(put(boxUV(less(weld(carve(heart, [-1.7, 0, -1.7], [1.7, 13, 1.7], by(l, .17, .3))), by(l, 620, 200), { error: .4 })), place)), 20), 'stone', { tint: TS }); }
  else s.add(ground(put(cylinder(.8, 11, 5, { top: 1.1 }), place)), 'stone', { tint: TS });
  if (l < 2) for (const [x, z, y0, y1, bx, bz] of [[.5, .3, 11, 13.6, .5, .3], [-.6, -.5, 11, 13.1, -.5, -.1], [.1, .7, 11, 12.9, -.2, .7], [.3, -.3, 1.4, -.9, .3, -.3], [-.4, .2, 1.4, -.4, -.5, .4]]) s.add(ground(put(rod([[x, y0, z], [x + bx * .3, lerp(y0, y1, .6), z + bz * .3], [x + bx, y1, z + bz]], .08, by(l, 5, 3)), place)), 'iron', { tint: [.8, .7, .62] });
  if (l < 2) { const M = seen(SHIN); s.add(drift((x, z) => H.solid(...M(x, .3, z)), [6.6, 1.9], { high: .95, wide: 2.2, cell: by(l, .36, .6), count: by(l, 480, 170), seed: 46 }), 'salt', { tint: SALT }); }
  return s.shade({ reach: 2.4, dark: .22, rays: by(l, 44, 36, 32) });
});
// One ray of the crown, thrown clear and stuck in the ground; and a few plates of his skin, bent, lying about.
parts.helios_ray = levels(l => {
  const s = new Shape(), n = by(l, 5, 2, 1), g = { p: [], n: [], uv: [], i: [] }, L = 4.9, gold = (x, y, z) => mix3([1.1, .98, .8], [.6, .66, .56], smooth(-.15, .35, fbm(x * .9, y * .9, z * .9, 12)));
  for (let k = 0; k <= n; k++) { const t = k / n, c = .46 * lerp(1, .05, t), b = .5 * t * t; for (const [e, f] of [[c, 0], [0, .19 * lerp(1, .3, t)], [-c, 0], [0, -.19 * lerp(1, .3, t)]]) { g.p.push(e + b, L * t, f); g.n.push(0, 0, 1); g.uv.push(e, L * t); } }
  for (let k = 0; k < n; k++) for (let e = 0; e < 4; e++) { const o = k * 4 + e, p = k * 4 + (e + 1) % 4; g.i.push(o, p, o + 4, p, p + 4, o + 4); } g.i.push(0, 2, 1, 0, 3, 2);
  s.add(ground(put(boxUV(normals(g, 20)), { at: [.35, 4.0, 0], rot: [.2, 0, PI - .3] })), 'gold', { tint: gold });
  if (l < 2) s.add(drift((x, z) => hypot(x + .85, z + .2) - .4, [1.2, 1], { high: .5, wide: 1.5, cell: by(l, .22, .4), count: by(l, 170, 60), seed: 56 }), 'salt', { tint: SALT });
  return s.shade({ reach: 1.2 });
});
parts.helios_plates = levels(l => {
  const s = new Shape(), r = rng(19), world = bronze(111, { foot: .3 });
  for (const [x, z, y, yaw, tx, tz, w, d, c] of [[0, 0, .3, .3, -.35, .1, 1.7, 1.6, .5], [1.5, .8, .1, 1.4, .1, .06, 1.5, 1.45, .3], [-1.3, .9, .12, 2.3, .12, -.16, 1.6, 1.2, .4]]) {
    const n = by(l, 5, 2, 1), jag = i => noise(i * 1.7, x, z, 5) * .16;
    s.add(ground(put(sheet((u, v) => { const a = (u - .5) * c * 2.4; return [sin(a) / (c * 2.4) * w + (u === 0 || u === 1 ? jag(v * 6 + u * 9) : 0), cos(a) * .5 * w * c - .3 * c + noise(u * 3, v * 3, x, 6) * .1, (v - .5) * d + (v === 0 || v === 1 ? jag(u * 6 + v * 5) : 0)]; }, n, n, { width: w, height: d }), { at: [x, y, z], rot: [tx, yaw, tz] })), 'verdigris', { tint: (...p) => mul3(world(...p), age(x * 9, z * 9, 3)) });
  }
  return s.shade({ reach: 1 });
});

/* ================================================================ The Whale */
// 30 m of rorqual on its belly, the head to +z. One side is still in its hide, tarred by its own oil and drawn tight over
// the ribs; the other is open, and the ribs stand like the pillars of an aisle. All its parts are modelled in one space and
// each is moved to its own middle: WHALE says by how much along z (landmarks-giants.js puts them back).
const WHALE = { ribs: 1.4, skin: 1.9, head: 11.6, tail: -10.2 };
const GAP = 1.3, RIBS = 10, ribZ = i => 6.6 - i * GAP;
const spineAt = z => { const P = [[-15.6, .32, -1.7], [-13, .62, -1.25], [-10.4, 1.3, -.75], [-7.8, 2.5, -.3], [-5, 4.0, -.05], [-2, 5.0, 0], [1.5, 5.4, 0], [5, 5.15, 0], [7.6, 4.55, 0], [9, 4.3, 0]]; let k = 0; while (k < P.length - 2 && z > P[k + 1][0]) k++; const t = clamp((z - P[k][0]) / (P[k + 1][0] - P[k][0])), q = i => P[clamp(i, 0, P.length - 1)], sp = j => { const [a, b, c, d] = [q(k - 1)[j], q(k)[j], q(k + 1)[j], q(k + 2)[j]]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }; return [sp(2), sp(1)]; };
const wide = z => lerp(1.9, 3.15, smooth(-6.5, 1.5, z)) - smooth(4, 8.5, z) * .55;
// From the spine (v = 0) over the flank to the ground (v = 1), one side: [out, up].
const FLANK = curve([[.1, 1], [.5, .985], [.85, .8], [1, .5], [.965, .22], [.86, -.03]], 8), flank = (z, v) => { const [, H] = spineAt(z), W = wide(z), q = clamp(v) * (FLANK.length - 1), i = min(FLANK.length - 2, floor(q)), t = q - i; return [lerp(FLANK[i][0], FLANK[i + 1][0], t) * W, lerp(FLANK[i][1], FLANK[i + 1][1], t) * H]; };
// A bone of flattened section: points [x, y, z, across, along z].
function blade(pts, seg = 6) {
  const m = { p: [], n: [], uv: [], i: [] }; let run = 0;
  pts.forEach((p, k) => { const a = pts[max(0, k - 1)], b = pts[min(pts.length - 1, k + 1)], d = [b[0] - a[0], b[1] - a[1]], l = hypot(...d) || 1, u = [d[1] / l, -d[0] / l]; if (k) run += hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]); for (let s = 0; s <= seg; s++) { const t = s / seg * TAU, c = cos(t), e = sin(t); m.p.push(p[0] + u[0] * c * p[3], p[1] + u[1] * c * p[3], p[2] + e * p[4]); m.n.push(u[0] * c, u[1] * c, e); m.uv.push(s / seg * 1.4, run); } });
  for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < seg; s++) { const o = k * (seg + 1) + s, q = o + seg + 1; m.i.push(o, q, o + 1, o + 1, q, q + 1); }
  for (const k of [0, pts.length - 1]) { const c = m.p.length / 3; m.p.push(...pts[k].slice(0, 3)); m.n.push(0, k ? -1 : 1, 0); m.uv.push(0, 0); for (let s = 0; s < seg; s++) { const o = k * (seg + 1) + s; k ? m.i.push(c, o + 1, o) : m.i.push(c, o, o + 1); } }
  const a = [0, 1, 2].map(j => m.i[j] * 3), P = q => m.p.slice(q, q + 3), e1 = P(a[1]).map((v, j) => v - P(a[0])[j]), e2 = P(a[2]).map((v, j) => v - P(a[0])[j]), N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (N[0] * m.n[a[0]] + N[1] * m.n[a[0] + 1] + N[2] * m.n[a[0] + 2] < 0) for (let t = 0; t < m.i.length; t += 3) [m.i[t + 1], m.i[t + 2]] = [m.i[t + 2], m.i[t + 1]];
  return m;
}
const BONE = (x, y, z, nx, ny, nz) => { const c = mul3([1.12, 1.07, .98], .86 + fbm(x * .7, y * .7, z * .7, 5) * .5), oil = smooth(.0, .5, fbm(x * .5 + 3, y * .35, z * .5, 7)); return mix3(mix3(c, mul3(c, [.5, .4, .3]), oil * .65), [1.4, 1.38, 1.3], smooth(.8, 0, y + noise(x * 2, 0, z * 2, 3) * .3) * .7); };
// Hide: near black, a brown shine where it is drawn over bone, salt in every hollow and all along the back.
const HIDE = (x, y, z, nx, ny, nz) => { const c = mix3([.5, .4, .33], [.95, .74, .56], smooth(-.1, .5, fbm(x * .5, y * .5, z * .5, 13))), run = smooth(.1, .5, noise(x * .7, y * .16, z * 1.7, 15)) * (1 - abs(ny)); return mix3(mix3(c, [1.9, 1.86, 1.76], run * .4), [2.5, 2.46, 2.34], max(smooth(.62, .95, ny) * smooth(-.35, .25, fbm(x * .9, 2, z * .9, 17)) * .85, smooth(.7, 0, y + noise(x * 1.4, 1, z * 1.4, 19) * .35) * .75)); };
// Which ribs of the open side still reach the ground (1), are broken short (share of their length), or are gone (0).
const OPEN = [1, 1, .42, 1, .3, .0, 1, 1, .5, 1];
parts.whale_ribs = levels(l => {
  const s = new Shape(), r = rng(12), at = [0, 0, -WHALE.ribs], n = by(l, 13, 7, 4), seg = by(l, 6, 4, 3);
  for (let i = 0; i < RIBS; i++) for (const f of [-1, 1]) {
    const share = f > 0 ? OPEN[i] : 1; if (!share || l === 2 && f < 0 && i % 2) continue; const z = ribZ(i), [sx] = spineAt(z), lean = r.range(-.05, .05) + (f > 0 ? r.range(-.16, .16) : 0), pts = [], in1 = f < 0 ? .93 : 1;
    for (let k = 0; k <= n; k++) { const v = k / n * share, [o, h] = flank(z, v), w = 1 - .35 * v - (share < 1 && k === n ? .3 : 0); pts.push([sx + f * o * in1, h - (v < .1 ? .12 : 0), z + (h - 5) * lean - v * .25 + sin(v * 3) * .1, by(l, .105, .11, .14) * w, by(l, .2, .2, .23) * w]); }
    s.add(blade(pts, seg), 'bone', { at, tint: BONE });
  }
  if (l < 2) for (const [x, z, y, a, L] of [[2.9, .1, .1, 1.1, 2.6], [3.6, 3.2, .08, .3, 2.0], [1.2, -1.6, .1, 2.4, 1.7]]) s.add(blade(Array.from({ length: 6 }, (_, k) => { const t = k / 5; return [(t - .5) * L, sin(t * PI) * .32, 0, .1 * (1 - t * .4), .19 * (1 - t * .4)]; }), seg), 'bone', { at: [x, y, z - WHALE.ribs], rot: [0, a, 0], tint: BONE });
  // the backbone: drums with a crest on each and two short wings
  const step = by(l, .62, 1.24, 2.6);
  for (let z = 7.5, k = 0; z > -5.2; z -= step, k++) {
    const [x, y] = spineAt(z), big = lerp(.7, 1, smooth(-5, 0, z)), tilt = -atan2(spineAt(z + .4)[1] - spineAt(z - .4)[1], .8);
    s.add(put(cylinder(.3 * big, step * by(l, .82, .9, 1), by(l, 9, 6, 4), { caps: l < 2 }), { at: [0, 0, -step * .4], rot: [PI / 2, 0, 0] }), 'bone', { at: [x, y + .02, z - WHALE.ribs], rot: [tilt, 0, 0], tint: BONE });
    if (l < 2 && r() > .1) { const h = r.range(.5, .8) * big, w = by(l, .3, .5); s.add(warp(box(.09, h, w), (a, b, c) => [a * (1 - b / h * .5), b, c * (1 - b / h * .35) - b * .35]), 'bone', { at: [x + r.range(-.03, .03), y + .2, z - WHALE.ribs], rot: [tilt, 0, r.range(-.08, .08)], tint: BONE }); if (!l) for (const f of [-1, 1]) s.add(box(.5 * big, .08, .26), 'bone', { at: [x + f * .42 * big, y - .02, z - WHALE.ribs], rot: [tilt, 0, f * -.25], tint: BONE }); }
  }
  return s.shade({ reach: 2.2, dark: .3, rays: by(l, 40, 36, 32) });
});
parts.whale_skin = levels(l => {
  const s = new Shape(), at = [0, 0, -WHALE.skin], nu = by(l, 54, 20, 8), nv = by(l, 26, 11, 5), Z0 = 8.7, Z1 = -5.3;
  // u: from the neck back; v: -.32 is the torn edge hanging on the open side, 0 the spine, 1 the ground, on to 1.14 where it lies in folds
  const P = (u, w) => {
    const z = lerp(Z0, Z1, u), v = lerp(-.34, 1.14, w), f = v < 0 ? 1 : -1, a = min(1, abs(v)), [sx] = spineAt(z), [o, h] = flank(z, a), k = (6.6 - z) / GAP, between = abs(sin(k * PI)), sag = between ** 1.5 * smooth(.02, .22, a) * smooth(1.15, .5, a) * .3, pleat = v > .5 ? abs(sin(v * 46)) * .07 * smooth(.5, .68, v) * smooth(.35, 0, u) : 0;
    let x = o + .1 - sag - pleat + noise(z * .5, v * 3, 2, 31) * .16, y = h + (a < .12 ? .16 : .05) - sag * .3 + noise(z * .7, v * 4, 5, 33) * .08;
    if (v > 1) { x += (v - 1) * 5 + noise(z * .8, v * 6, 0, 35) * .3; y = .03 + max(0, noise(z * 1.3, v * 9, 4, 37)) * .26; }
    if (v < 0) { const q = -v / .34; y -= q * q * .5 + noise(z * 1.4, 0, 9, 39) * .2 * q; x += q * .12; }
    return [sx + f * x, max(.02, y), z + noise(z * .6, v * 3, 8, 41) * .14];
  };
  // where it has torn (below nought): its ragged edges, and holes that let the red light in
  const torn = (z, v) => { const edge = -.13 + noise(z * .75, 1, 0, 43) * .2 + noise(z * 2.6, 2, 0, 44) * .07, e = noise(z * .52 + 4, v * 3.1, 0, 47) + noise(z * 2.2, v * 9, 0, 48) * .3; return min(v - edge, .97 + noise(z * 1.1, 3, 0, 45) * .16 - v, max((.5 - e) * .4, .1 - v, v - .85), (7.5 + noise(v * 5, 0, 0, 49) * 1.1 - z) * .1); };
  // (cut out flat first, along the very line of the tear, then hung over the ribs)
  const flat = weld(kitSheet((u, v) => [u, v, 0], nu, nv, { width: 14, height: 9, double: false })), at2 = (u, w) => torn(lerp(Z0, Z1, u), lerp(-.34, 1.14, w));
  let m = l < 2 ? pick(cut(flat, at2), (u, w) => at2(u, w) > 0) : pick(flat, (u, w) => at2(u, w) > 0); m.uv = Array.from({ length: m.p.length / 3 }, (_, k) => [m.p[k * 3] * 14, m.p[k * 3 + 1] * 9]).flat();
  m = normals({ ...m, p: Array.from({ length: m.p.length / 3 }, (_, k) => P(m.p[k * 3], m.p[k * 3 + 1])).flat() }, 180); const inner = flip(m);
  s.add(m, 'rock', { at, tint: HIDE }); s.add(inner, 'rock', { at, tint: (...p) => mul3(mix3(HIDE(...p), [.62, .46, .36], .75), .9) });
  return s.shade({ reach: 2.4, dark: .3, rays: by(l, 40, 36, 32) });
});
const whaleHead = once(() => {
  // the skull: a brain case with two heavy wings, and a long roof of a snout, arched, that rests on what it broke
  const base = S.blend(.5, S.ellipsoid([1.15, .8, 1.15], [0, 4.0, 8.6]), S.limb([-1.75, 3.45, 8.9], [1.75, 3.45, 8.9], .5), S.limb([0, 4.45, 8.2], [0, 4.5, 9.8], .62, .5));
  const forms = [...twin([
    limb([[1.85, 3.35, 8.7, .48], [2.05, 3.1, 9.5, .36], [1.75, 3.5, 10.4, .3], [1.2, 3.85, 10.9, .3]], .25), blob([1.75, 2.85, 8.5], [.5, .55, .6], .25), blob([1.55, 3.95, 9.75], [.42, .3, .5], .2, { cut: true }),
    { f: (x, y, z) => { const t = clamp((z - 9.4) / 6), c = lerp(4.05, 3.35, t) - t * t * .25 + sin(t * PI) * .28, w = lerp(1.35, .2, t ** 1.15), o = hypot(max(0, abs(x - w * .52) - w * .48), (y - c - .1 + (x / 1.5) ** 2 * .22) * 1.15) - lerp(.2, .13, t); return max(o, abs(z - 12.4) - 3) * .8; }, c: [.7, 3.8, 12.4], r: 3.6, k: .15 }
  ]), limb([[0, 4.5, 9.4, .24], [0, 4.25, 12, .2], [0, 3.6, 15.1, .14]], .16), limb([[.22, 4.75, 9.9, .16], [.16, 4.5, 11.2, .14]], .1, { cut: true }), limb([[-.22, 4.75, 9.9, .16], [-.16, 4.5, 11.2, .14]], .1, { cut: true }), blob([0, 3.85, 7.6], [.42, .4, .5], .15, { cut: true })];
  const f1 = body(base, forms), f = (x, y, z) => f1(x, y, z) + fbm(x / .6, y / .6, z / .6, 55, 2) * .03;
  return { f, mesh: once(() => whole(weld(carve(f, [-3, 2, 7], [3, 5.6, 15.9], .085)), 200)) };
});
// The jaws have dropped and lie apart: the way in.
const JAWS = [[[-1.95, 2.55, 8.7, .3], [-2.55, 1.45, 10.1, .34], [-2.75, .72, 11.8, .33], [-2.3, .34, 13.7, .29], [-1.45, .26, 15.4, .22], [-1.2, .24, 15.75, .06]], [[2.0, 2.4, 8.8, .3], [3.0, 1.25, 10.0, .34], [3.55, .5, 11.6, .33], [3.45, .28, 13.5, .29], [2.75, .22, 15.3, .22], [2.55, .2, 15.65, .06]]];
parts.whale_head = levels(l => {
  const s = new Shape(), H = whaleHead(), at = [0, 0, -WHALE.head], r = rng(33);
  s.add(boxUV(less(H.mesh(), by(l, 3800, 1100, 180), { care: by(l, .2, .1, .04), error: .5 })), 'bone', { at, tint: BONE });
  for (const J of JAWS) s.add(tube(curve(J, by(l, 5, 2, 1)), by(l, 9, 6, 4), { tile: 1.6, cap: true }), 'bone', { at, tint: BONE });
  // whalebone: black plates hung side by side from the edge of the palate, frayed below; whole lengths have fallen out
  const dark = (x, y, z) => mix3([.5, .42, .35], [1.1, .95, .75], smooth(3.2, 1.2, y) * .8 + noise(z * 9, y, x, 5) * .2);
  for (const f of [-1, 1]) for (let z = 9.9, k = 0; z < 15; z += by(l, .115, .3, .95), k++) {
    const t = (z - 9.4) / 6, w = lerp(1.35, .3, t ** 1.15), top = lerp(4.05, 3.35, t) - t * t * .25 + sin(t * PI) * .28 - .28, L = (1.15 + sin(clamp((z - 9.6) / 5.4) * PI) * 1.45) * (1 + noise(z * 2.3, f, 0, 5) * .28), hole = noise(z * .85 + f * 7, 0, 0, 9); if (hole > .42 || l === 0 && r() < .05) continue;
    const a = r.range(-.12, .12), W = by(l, .36, .4, .5), g = { p: [], n: [], uv: [], i: [] }, th = by(l, .02, .11, .4), n = by(l, 3, 1, 1);
    for (let q = 0; q <= n; q++) { const v = q / n, half = W * (1 - v * .62) / 2, X = f * (w - .06 - v * v * .22 * W + v * .1), Y = top - v * L, Zz = z + a * v * .6 + sin(v * 4 + k) * .03 * v; g.p.push(X - half, Y, Zz + th, X + half, Y + (v ? .08 * f : 0), Zz + th, X - half, Y, Zz - th, X + half, Y + (v ? .08 * f : 0), Zz - th); g.n.push(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1); for (let e = 0; e < 4; e++) g.uv.push(e % 2 * W, v * L); }
    for (let q = 0; q < n; q++) { const o = q * 4; g.i.push(o, o + 4, o + 1, o + 1, o + 4, o + 5, o + 2, o + 3, o + 6, o + 3, o + 7, o + 6); if (l) g.i.push(o, o + 2, o + 4, o + 2, o + 6, o + 4, o + 1, o + 5, o + 3, o + 3, o + 5, o + 7); }
    s.add(g, 'straw', { at, tint: dark, sway: (x, y) => clamp((3.6 - y) / 3) * .16 });
  }
  return s.shade({ reach: 2, dark: .3, rays: by(l, 36, 32, 32) });
});
const whaleTail = once(() => {
  // hide sunk in upon the bones: a ridge of knuckles along the top, hollow flanks, a keel; and flukes flat on the ground
  const at = z => spineAt(z), forms = [];
  const base = (x, y, z) => { const [sx, sy] = at(z), t = smooth(-4.2, -15, z), H = sy, W = lerp(2.0, .34, t ** .7), c = H * .5, u = (x - sx) / W, v = (y - c) / (H * .5 + .06), hollow = 1 - .16 * smooth(.1, .5, v) * smooth(.95, .6, v) - .12 * Math.exp(-(((v + .1) / .3) ** 2)); const d = (hypot(u / hollow, v) - 1) * min(W * hollow, H * .5) * .75; return max(d, z + 4.35 + ((x / 2) ** 2 + ((y - 2.2) / 2.4) ** 2) * -1.1 + 1.1, -15.4 - z); };
  for (let z = -4.9; z > -14.8; z -= .78) { const [x, y] = at(z), k = lerp(.27, .13, smooth(-5, -14, z)); forms.push(blob([x, y - k * .1, z], [k * .8, k, k * 1.25], .14)); }
  const [tx, ty] = at(-15), fluke = f => ({ f: (x, y, z) => { const X = (x - tx) * f, t = clamp(X / 3.7), mid = -14.7 - t * t * 1.55 - t * .15, half = lerp(1.05, .12, t ** 1.3), lift = .24 + t * t * (f > 0 ? .95 : .12) + sin(z * 3 + x * 2) * .05; return max(hypot(max(0, abs(z - mid) - half), (y - lift)) - lerp(.17, .05, t), -X - .3, X - 3.75) * .8; }, c: [tx + f * 1.9, .5, -15.2], r: 2.9, k: .22 });
  forms.push(fluke(1), fluke(-1)); for (let k = 0; k < 7; k++) { const z = -6 - k * 1.15, [x, y] = at(z); for (const f of [-1, 1]) forms.push(limb([[x + f * .1, y - .1, z, .1], [x + f * lerp(1.35, .35, k / 6), y * .62, z - .35, .09], [x + f * lerp(1.7, .36, k / 6), y * .3, z - .55, .06]], .2)); }
  const f1 = body(base, forms), rip = S.rough(S.ellipsoid([.9, .75, 1.3], [1.35, 1.75, -7.3]), .25, .7, 57, 3), f = (x, y, z) => max(f1(x, y, z) + fbm(x / .7, y / .7, z / .7, 59, 3) * .06, -rip(x, y, z));
  return { f, mesh: once(() => whole(weld(carve(f, [-6.2, -.12, -17.6], [2.9, 5.2, -4], .11, 0, { floor: true })), 200)) };
});
parts.whale_tail = levels(l => {
  const s = new Shape(), H = whaleTail(), at = [1.6, 0, -WHALE.tail];
  s.add(boxUV(less(H.mesh(), by(l, 4600, 1300, 220), { care: by(l, .2, .1, .04), error: .5 })), 'rock', { at, tint: HIDE });
  if (l < 2) s.add(drift((x, z) => H.f(x - 1.6, .25, z + WHALE.tail), [4.6, 7], { high: .55, wide: 1.7, cell: by(l, .42, .7), count: by(l, 460, 160), seed: 66 }), 'salt', { tint: SALT });
  return s.shade({ reach: 2.2, dark: .3, rays: by(l, 40, 36, 32) });
});

/* ---------- what people brought to it ---------- */
// A candle: a stump of wax with its runs, a flame that shows in the dark.
const WAX = (x, y, z) => mul3([1.35, 1.24, 1.0], .85 + noise(x * 9, y * 5, z * 9, 3) * .2);
function candle(s, x, y, z, h, r0, l, lit = true) {
  s.add(cylinder(r0 * 1.12, h, by(l, 6, 4, 3), { top: r0 * .9 }), 'bone', { at: [x, y, z], tint: WAX }); if (!lit) return;
  s.add(lathe([[0, 0], [r0 * .42, .035], [r0 * .3, .075], [0, .15]], by(l, 4, 3, 3)), 'bone', { at: [x, y + h, z], tint: [2, 1.15, .45], glow: 1 });
}
// Set in what was its belly: three drums of its own spine for a table, a gilded sun leaning on them, candles on every ledge.
// Front to +z. Flames burn at about (0, 1.5, 0), (-1.1, .6, .5) and (1.1, .6, .5).
parts.whale_shrine = levels(l => {
  const s = new Shape(), r = rng(71), drum = (x, y, z, R, h, yaw) => s.add(warp(cylinder(R, h, by(l, 14, 9, 6), { top: R * .97 }), (a, b, c) => [a * (1 + noise(a * 2, b * 3, c * 2, x * 9 + 5) * .1) * (1 - sin(b / h * PI) * .08), b, c * (1 - sin(b / h * PI) * .08)]), 'bone', { at: [x, y, z], rot: [0, yaw, 0], tint: (a, b, c, nx, ny) => mul3(BONE(a, b + 1, c, nx, ny), ny > .6 ? .92 : .75) });
  drum(0, 0, -.35, .82, .56, 0); drum(.03, .56, -.42, .66, .5, 1); drum(-1.12, 0, .12, .5, .42, 2); drum(1.1, 0, .18, .54, .36, 3); drum(.1, 0, .72, .42, .2, 2);
  // the sun: a disc hammered from a bowl, thirteen rays
  const disc = l > 1 ? cylinder(.55, .06, 7) : lathe([[0, 0], [.42, .02], [.5, .06], [.5, .09], [.4, .1], [.36, .06], [0, .12]], by(l, 26, 13)), put1 = m => put(put(m, { rot: [PI / 2 - .16, 0, .08] }), { at: [.02, 1.72, -.62] }), gold = (x, y, z) => mix3([1.35, 1.2, .95], [.8, .75, .6], smooth(0, .5, noise(x * 5, y * 5, z * 5, 4)));
  s.add(put1(disc), 'gold', { tint: gold }); if (l < 2) for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, L = i % 2 ? .3 : .44; s.add(put1(put(warp(box(.12, .04, L), (x, y, z) => [x * (.55 - z / L), y, z]), { at: [sin(a) * (.5 + L / 2), .02, cos(a) * (.5 + L / 2)], rot: [0, a, 0] })), 'gold', { tint: gold }); }
  s.add(box(.18, .7, .16), 'planks', { at: [0, 1.05, -.8], rot: [.15, 0, 0], tint: [.7, .62, .55] });
  // candles, thickest on the table; wax has run together under them
  for (const [x, y, z, R, n] of [[0, 1.06, -.38, .5, 13], [-1.12, .42, .12, .36, 8], [1.1, .36, .18, .4, 8], [.1, .2, .72, .3, 5], [-.55, 0, .85, .4, 6], [.8, 0, .95, .4, 6]]) {
    s.add(warp(cylinder(R * .95, .05, by(l, 9, 6, 4), { top: R * .8 }), (a, b, c) => [a * (1 + noise(a * 5, 1, c * 5, 7) * .3), b, c * (1 + noise(a * 5, 4, c * 5, 7) * .3)]), 'bone', { at: [x, y - .01, z], tint: WAX });
    for (let i = 0; i < by(l, n, floor(n / 2), 2); i++) { const a = i * 2.4 + x, q = R * sqrt((i + .5) / n) * .92; candle(s, x + sin(a) * q, y + .02, z + cos(a) * q, r.range(.1, .42), r.range(.028, .05) * by(l, 1, 1.3, 1.8), l, r() > .14); }
  }
  if (l < 2) for (const [x, z, k] of [[-.5, 1.32, .16], [.42, 1.36, .13], [1.5, .8, .15]]) s.add(lathe([[0, .02], [k * .6, 0], [k, k * .55], [k * .92, k * .55], [k * .5, .04], [0, .04]], by(l, 10, 6)), 'plaster', { at: [x, 0, z], tint: [.95, .9, .82] });   // bowls
  return s.shade({ reach: .9, dark: .35, rays: 32 });
});
// A handful of candles in their own wax, for the salt before a giant. The flame at .3 m.
parts.giants_candles = levels(l => { const s = new Shape(), r = rng(81); s.add(warp(cylinder(.36, .06, by(l, 9, 6, 4), { top: .26 }), (a, b, c) => [a * (1 + noise(a * 5, 1, c * 5, 7) * .3), b, c * (1 + noise(a * 5, 4, c * 5, 7) * .3)]), 'bone', { tint: WAX }); for (let i = 0; i < by(l, 8, 4, 2); i++) { const a = i * 2.4, q = .28 * sqrt((i + .4) / 8); candle(s, sin(a) * q, .03, cos(a) * q, r.range(.1, .34), .034 * by(l, 1, 1.4, 2), l, i !== 4); } return s.shade({ reach: .5, dark: .4, rays: 24 }); });
// The corner of a house that stood in the way: two walls of lime over rubble, one window left; it leans from the blow.
const LIME = (x, y, z, nx, ny, nz) => { const c = mul3([1.05, 1.02, .95], .9 + fbm(x * .6, y * .6, z * .6, 61) * .35), run = smooth(.05, .5, noise(x * 1.8, y * .2, z * 1.8, 63)) * (1 - abs(ny)); return mix3(mix3(c, mul3(c, [.62, .52, .42]), run * .55), [1.25, 1.22, 1.16], smooth(.9, 0, y) * .7); };
parts.whale_wall = levels(l => {
  const s = new Shape(), r = rng(91), jag = (seed, a, b, h) => { const o = [], n = by(l, 9, 5, 2); for (let k = 0; k <= n; k++) { const t = 1 - k / n; o.push([lerp(a, b, t), h(t) + (l < 2 ? noise(k * 1.3, seed, 0, 3) * .55 : 0)]); if (l < 2 && k < n) o.push([lerp(a, b, t - .5 / n), h(t) + noise(k * 1.3, seed, 0, 3) * .55]); } return o; };
  const wall = (a, b, h, seed, holes) => extrude([[a, -.2], [b, -.2], ...jag(seed, a, b, h)], .46, { holes: l < 2 ? holes : [], bevel: l ? 0 : .035 });
  s.add(split(wall(-2.6, 2.6, t => lerp(1.2, 4.3, smooth(.1, .75, t)), 5, [[[.35, 1.25], [.35, 2.6], [.6, 2.85], [1.0, 2.85], [1.25, 2.6], [1.25, 1.25]]]), l ? 9 : 1.2), 'plaster', { rot: [-.07, 0, 0], tint: LIME });
  s.add(split(wall(-2, 2, t => lerp(3.9, .7, smooth(.05, .8, 1 - t)), 8, []), l ? 9 : 1.2), 'plaster', { at: [2.4, 0, -2.0], rot: [0, PI / 2, .06], tint: LIME });
  for (let i = 0; i < by(l, 26, 11, 3); i++) { const a = r() * TAU, q = sqrt(r()) * 2.5, k = r.range(.25, .75); s.add(box(k * r.range(.9, 1.7), k * r.range(.5, .8), k, l ? 0 : .04), r() < .4 ? 'stone' : 'plaster', { at: [sin(a) * q * 1.1 - .3, r.range(-.12, .12) * k + max(0, .5 - q * .25), cos(a) * q * .75 - 1], rot: [r.range(-.4, .4), r() * 6, r.range(-.4, .4)], tint: LIME }); }
  if (l < 2) for (const [x, z, y, yaw, tz, L] of [[-1, -1.2, .9, .6, .35, 3.6], [.9, -.6, .5, 2.3, -.22, 3]]) s.add(box(L, .17, .2, 0), 'planks', { at: [x, y, z], rot: [0, yaw, tz], tint: [.75, .68, .6] });
  return s.shade({ reach: 2, dark: .3, rays: 36 });
});
// Low heap of the same: lime, stones, laths. Walked over at its edge, round at its middle.
parts.whale_rubble = levels(l => {
  const s = new Shape(), r = rng(95); s.add(drift((x, z) => hypot(x / 1.7, z / 1.2) - .5, [1.6, 1.2], { high: .75, wide: 1.1, cell: by(l, .3, .5, .8), count: by(l, 260, 110, 40), seed: 76, south: 0 }), 'plaster', { tint: (x, y, z, nx, ny) => mul3(LIME(x, y + .5, z, nx, ny, 0), .8) });
  for (let i = 0; i < by(l, 30, 13, 4); i++) { const a = r() * TAU, q = sqrt(r()), k = r.range(.22, .72) * (l > 1 ? 1.4 : 1); s.add(box(k * r.range(.9, 1.7), k * r.range(.45, .8), k, l ? 0 : .035), r() < .4 ? 'stone' : 'plaster', { at: [sin(a) * q * 2.1, max(-.1, .5 - q * .6), cos(a) * q * 1.5], rot: [r.range(-.5, .5), r() * 6, r.range(-.5, .5)], tint: LIME }); }
  if (l < 2) for (const [x, z, y, yaw, tz] of [[-.4, .3, .55, .5, .28], [.7, -.3, .5, 1.9, -.2]]) s.add(box(2.7, .13, .16), 'planks', { at: [x, y, z], rot: [0, yaw, tz], tint: [.75, .68, .6] });
  return s.shade({ reach: 1.2, dark: .32, rays: 32 });
});

/* ================================================================ Leviathan */
// Not a whale. It was coming through the wave with its head down and its mouth open when the sea stopped. One space for all
// of it: the foot of the sea at z = 0, the land toward +z. The neck leaves the water 26 m up and comes down over the head;
// the head hangs with the snout at 43 m; the two halves of the lower jaw have come apart and stand on the salt, and the way
// between them, under the palate and out beneath the throat, is five metres wide and more. LEV: where each part's middle is.
const LEV = { neck: [0, -8.5], head: [0, 32], jaw: [0, 30], arm: [-18.5, -9], reach: [18.5, -.5] };
const PALE = (x, y, z, nx, ny, nz) => {      // drowned skin: ivory below, slate on the back, dark water runs, salt where it dried
  const n = fbm(x * .16, y * .16, z * .16, 101), back = smooth(-.15, .75, ny + n * .5), c = mix3([1.16, 1.24, 1.3], [.4, .46, .54], back * .85), run = smooth(.1, .55, noise(x * .8, y * .07, z * .8, 103)) * (1 - abs(ny));
  return mix3(mix3(mul3(c, .92 + n * .3), [.3, .32, .37], run * .6), [1.6, 1.62, 1.6], max(smooth(.25, .6, fbm(x * .4, y * .4, z * .4, 105)) * .45 * smooth(-.2, .6, ny), smooth(2.6, 0, y + noise(x * .5, 0, z * .5, 107) * 1.4) * .85));
};
const skinUV = m => scaleUV(boxUV(m), .3);
// An eye that has grown shut: a shallow orbit, the ball under its lid, the seam bowed down as in sleep and a crease over it.
// c: a point near the skin of `f`; R: half its height (it is 1.45 times as wide, along t). Remembered in EYES for its colours.
const EYES = [];
const sealed = (f, c, R, t = [0, 0, 1]) => {
  const grad = p => { const e = .15, g = [0, 1, 2].map(k => { const a = p.slice(), b = p.slice(); a[k] += e; b[k] -= e; return f(...a) - f(...b); }), l = hypot(...g) || 1; return g.map(v => v / l); };
  let n = grad(c); for (let k = 0; k < 6; k++) { const d = f(...c); c = c.map((v, j) => v - n[j] * d); n = grad(c); }
  const d = t[0] * n[0] + t[1] * n[1] + t[2] * n[2]; t = t.map((v, k) => v - n[k] * d); const q = hypot(...t); t = t.map(v => v / q);
  let b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]; if (b[1] < 0) b = b.map(v => -v);
  const W = 1.45, o = c.map((v, k) => v - n[k] * R * .5), e = { c: o, n, t, b, R, W }; EYES.push(e);
  const egg = (cc, r) => (x, y, z) => { const p = [x - cc[0], y - cc[1], z - cc[2]], u = p[0] * t[0] + p[1] * t[1] + p[2] * t[2], v = p[0] * b[0] + p[1] * b[1] + p[2] * b[2], w = p[0] * n[0] + p[1] * n[1] + p[2] * n[2], k = hypot(u / r[0], v / r[1], w / r[2]), g = hypot(u / r[0] ** 2, v / r[1] ** 2, w / r[2] ** 2); return g > 1e-6 ? k * (k - 1) / g : -min(...r); };
  const at = (u, v, w) => [0, 1, 2].map(k => o[k] + t[k] * u * R * W + b[k] * v * R + n[k] * w * R), line = (fn, r, u1 = .9) => Array.from({ length: 9 }, (_, i) => { const u = lerp(-u1, u1, i / 8), v = fn(u); return [...at(u, v, sqrt(max(0, 1 - u * u - v * v)) * 1.01), r * R * (1 - abs(u) * .4)]; });
  const rim = c.map((v, k) => v + n[k] * R * .16);
  return [{ f: egg(rim, [R * W * 1.45, R * 1.5, R * .42]), c: rim, r: R * W * 1.5, k: R * .45, cut: true }, { f: egg(o, [R * W, R, R]), c: o, r: R * W, k: R * .16 }, limb(line(u => .1 - .42 * (1 - u * u), .085), R * .05, { cut: true }), limb(line(u => -.06 - .42 * (1 - u * u), .1, .8), R * .14), limb(line(u => .28 + .34 * (1 - u * u), .05, .78), R * .1, { cut: true })];
};
// The same eyes in colour: dark in the seam, raw at the lid's edge.
const seams = (own, c, x, y, z) => { for (const e of own) { const d = [x - e.c[0], y - e.c[1], z - e.c[2]]; if (hypot(...d) > e.R * 2.2) continue; const D = q => (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / e.R, u = D(e.t) / e.W, v = D(e.b), w = D(e.n); if (w < 0) continue; const q = hypot(u, v), s1 = abs(v - (.1 - .42 * (1 - u * u))), s2 = abs(v - (.28 + .34 * (1 - u * u))); c = mix3(c, [.27, .22, .25], smooth(1.6, 1.0, q) * smooth(.8, 1.0, q) * .85); if (q < 1.05) { c = mix3(c, [1.62, 1.44, 1.4], .8); c = mix3(c, [.12, .06, .07], smooth(.2, .05, s1) * smooth(1, .85, abs(u)) * .95); c = mix3(c, [.5, .38, .36], smooth(.13, .03, s2) * smooth(.9, .7, abs(u)) * .7); } } return c; };
// Gaunt skin: long folds that run with the limb.
const folds = (x, y, z, sx, sy, sz, seed) => ridged(x / sx, y / sy, z / sz, seed, 2);
// Meshes a great body: fine enough for its folds, then the finest folds into the normals alone.
const grow = (f, lo, hi, cell, least = 300) => once(() => whole(weld(carve(f, lo, hi, cell)), least));
const levHead = once(() => {
  // Down the middle: [z, y of the brow, y of the palate, half width].
  const L = [[17, 28.6, 15.8, 6.4], [22, 30.2, 14.6, 7.7], [26, 29.2, 13.6, 7.8], [31, 26.2, 12.4, 7.1], [36, 22.6, 11.2, 6.2], [41, 18.9, 10.2, 5.2], [46, 15.6, 9.7, 4.2]], row = z => { let k = 0; while (k < L.length - 2 && z > L[k + 1][0]) k++; const t = smooth(L[k][0], L[k + 1][0], z) * .6 + clamp((z - L[k][0]) / (L[k + 1][0] - L[k][0])) * .4; return L[k].map((v, j) => lerp(v, L[k + 1][j], t)); };
  const base = (x, y, z) => { let [, top, pal, w] = row(z); const end = sqrt(max(.02, 1 - clamp((z - 39.5) / 6) ** 2.4)); w *= lerp(.35, 1, end); top = lerp(pal + 2.2, top, end); const mid = lerp(pal, top, .36), v = y > mid ? (y - mid) / (top - mid) : (mid - y) / (mid - pal), u = abs(x) / (w * (y > mid ? 1 : 1 - .05 * v)), e = y > mid ? 2.1 : 6; const q = (u ** e + v ** e) ** (1 / e); return max((q - 1) * min(w, (top - pal) * .5) * .72, z - 45.4, 17.5 - z); };
  const forms = [...twin([
    limb([[6.4, 20.5, 19, 2.3], [7.3, 17.8, 22.5, 2.1], [7.0, 15.4, 27, 1.3]], 1.4),                                                 // cheek, where the jaw hangs
    limb([[7.2, 14.4, 25, .8], [6.8, 12.9, 30, .75], [6.0, 11.6, 35.5, .7], [4.9, 10.6, 40.5, .66], [2.6, 10.1, 44.2, .62], [0, 10.0, 45.3, .62]], .7),        // the lip, all round
    ...Array.from({ length: 7 }, (_, i) => { const a = .1 + i * .21, X = sin(a), Z = cos(a); return limb([[X * 4.6, 10.9, 40.6 + Z * 5.2, .1], [X * 4.5, 12.4 + i % 2 * .5, 40.3 + Z * 4.9, .17], [X * 4.1, 14.2 + i % 3 * .8, 39.6 + Z * 4.2, .08]], .75, { cut: true }); })      // an old mouth's wrinkles
  ]), limb([[0, 30.2, 20, .5], [0, 28.8, 27, .6], [0, 24.0, 34.5, .45], [0, 19.0, 41, .25]], 1.6, { cut: true }), limb([[-3.2, 29.8, 19.4, .5], [0, 30.6, 18.6, .6], [3.2, 29.8, 19.4, .5]], 1.4, { cut: true }),
  { f: (x, y, z) => { const [, , pal, w] = row(z), a = (x / (w * .7)) ** 2, roof = pal + 2.7 * (1 - a) - .55 * abs(sin(z * 1.15)) * (1 - a * .6); return max(y - roof, abs(x) - w * .71, z - 43) * .7; }, c: [0, 12, 30], r: 16, k: .5, cut: true }];     // the palate, vaulted and ribbed
  // the eyes: great ones in a row under the brow, smaller ones over it and along the lip, down to the snout
  EYES.length = 0; const flesh = body(base, forms); forms.length += 0;
  const eye = (x, z, R, y = null) => { const [, top, pal, w] = row(z), mid = lerp(pal, top, .36), u = clamp(abs(x) / w, 0, .98); forms.push(...sealed(flesh, [x, y ?? mid + (top - mid) * (1 - u ** 2.1) ** (1 / 2.1), z], R, [Math.sign(x) * -.3, -.22, 1])); };
  for (const [x, z, R, y] of [[6.4, 25.6, 2.1], [5.75, 31.6, 1.65], [4.75, 36.6, 1.25], [3.6, 40.5, .9], [3.3, 28.8, 1.25], [2.9, 33.6, .95], [2.1, 37.6, .7], [3.6, 23.2, 1.3], [7.4, 29.2, .8, 17.4], [6.7, 34.6, .68, 15.0], [5.6, 38.9, .55, 13.4]]) { eye(x, z, R, y); eye(-x, z + noise(z, 4, 0, 5) * 1.1, R * (1 + noise(z, 8, 0, 7) * .22), y); }
  const own = EYES.slice();
  const f1 = body(base, forms), f = (x, y, z) => f1(x, y, z) + fbm(x / 1.9, y / 1.9, z / 1.9, 111, 3) * .1 + folds(x, y, z, 3.2, 2.2, 7, 115) * .2;
  const fine = (x, y, z) => f(x, y, z) + ridged(x / 1.5, y / 1.1, z / 2.4, 113, 3) * .11;
  return { f, fine, row, own, mesh: grow(f, [-10.6, 8.4, 17], [10.6, 32.6, 46.4], .25) };
});
// Teeth: long, thin, none like its neighbour; ivory, dark at the root.
const tooth = (s, l, p, dir, L, R, at, bend = .2) => { const n = by(l, 4, 2, 1), pts = []; for (let k = 0; k <= n; k++) { const t = k / n; pts.push([p[0] + dir[0] * L * t, p[1] + dir[1] * L * t, p[2] + dir[2] * L * t - bend * L * t * t, max(.02, R * (1 - t) ** .8)]); } s.add(tube(pts, by(l, 6, 4, 3), { cap: false, tile: 1.6 }), 'bone', { at, tint: (x, y, z) => { const t = clamp(hypot(x - at[0] - p[0], y - at[1] - p[1], z - at[2] - p[2]) / L); return mix3([.55, .44, .36], [1.4, 1.34, 1.2], smooth(0, .4, t)); } }); };
parts.leviathan_head = levels(l => {
  const s = new Shape(), H = levHead(), at = [-LEV.head[0], 0, -LEV.head[1]], r = rng(121), dark = (x, y, z) => { const [, , pal, w] = H.row(z); return smooth(pal + 3.2, pal - .2, y) * smooth(w * .8, w * .66, abs(x)) * smooth(44, 42, z); };
  let m = less(H.mesh(), by(l, 7700, 2300, 420), { care: by(l, .3, .15, .06), error: 1.5 }); if (l < 2) m = relief(m, H.fine, .22, .8);
  const inMouth = (x, y, z, ny) => dark(x, y, z) * smooth(.35, -.1, ny);
  m = dye(m, (x, y, z, nx, ny, nz) => {
    const k = inMouth(x, y, z, ny), c = seams(H.own, mix3(PALE(x, y + 6, z, nx, ny, nz), mix3([.42, .27, .25], [.75, .56, .5], abs(sin(z * 1.15)) ** 3), k), x, y, z);
    return c;
  });
  s.add(skinUV(m), 'bone', { at });
  for (let i = 0; i < by(l, 24, 13, 6); i++) { const f = i % 2 ? 1 : -1, t = (floor(i / 2) + .5) / by(l, 12, 6.5, 3), z = lerp(25.5, 43.2, t) + r.range(-.4, .4), [, , pal, w] = H.row(z); if (l === 0 && r() < .12) continue; tooth(s, l, [f * w * .86 * (z > 41 ? 1 - (z - 41) * .13 : 1), pal + .35, z], [f * r.range(-.08, .1), -1, r.range(-.05, .16)], r.range(1.6, 4.4) * lerp(1.1, .75, t), r.range(.24, .4) * by(l, 1, 1.2, 1.6), at); }
  // sea that ran from its lips and turned to salt on the way down
  for (let i = 0; i < by(l, 22, 10, 0); i++) { const f = r() < .5 ? 1 : -1, z = r.range(24, 41), [, , pal, w] = H.row(z), L = r.range(.8, 3.4); s.add(tube([[f * w * .97, pal + .5, z, r.range(.1, .2)], [f * w * .97, pal + .5 - L * .5, z, .07], [f * w * .97, pal + .5 - L, z, .015]], by(l, 4, 3), { cap: false }), 'salt', { at, tint: [1.2, 1.2, 1.2] }); }
  return s.shade({ reach: 6, dark: .2, bias: .06, rays: by(l, 48, 40, 32) });
});
// The lower jaw in two halves, each a pillar that leans in to its hinge, the torn floor of the mouth hanging between them.
const JAW = f => [[f * 7.3, 18.2, 20.0, 2.3], [f * 8.1, 13.8, 22.4, 2.25], [f * 8.2, 9.0, 26.4, 1.95], [f * 7.5, 5.0, 31.6, 1.7], [f * 6.5, 2.2, 36.8, 1.55], [f * 5.7, .7, 41.0, 1.45]];
const levJaw = once(() => {
  const bone = [-1, 1].map(f => limb(curve(JAW(f), 4), .3)), forms = [];
  for (const f of [-1, 1]) { const J = curve(JAW(f), 4); forms.push(limb(J.map(p => [p[0] - f * .35, p[1] + p[3] * .62, p[2] + .35, p[3] * .42]), .35)); forms.push(limb(J.slice(2).map(p => [p[0] + f * p[3] * .85, p[1] - .1, p[2], .24]), .5, { cut: true })); forms.push(blob([f * 5.75, .6, 41.3], [1.8, 1.3, 2.1], .7)); }
  // the floor of the mouth, from half to half behind the chins: a sheet that sags, torn open down its middle
  const web = { f: (x, y, z) => { let best = 1e9; for (const f of [-1, 1]) { const J = JAW(f); for (let k = 0; k < J.length - 1; k++) { const a = J[k], b = J[k + 1], t = clamp((z - a[2]) / (b[2] - a[2])), jx = lerp(a[0], b[0], t), jy = lerp(a[1], b[1], t); if (z < a[2] - .5 || z > b[2] + .5) continue; const inn = (jx - x) * f, hang = 1.5 + 1.1 * noise(z * .5, f, 0, 131) + .5 * noise(z * 1.7, f, 0, 133), u = clamp(inn / hang), ys = jy - .35 - u * u * 1.9 - u * .3; if (inn < -.5) continue; best = min(best, max(abs(y - ys) - lerp(.42, .2, u), inn - hang) * .6); } } return best; }, c: [0, 9, 30], r: 17, k: .25 };
  // the cheeks: skin drawn out between the lip and the jaw until it gave, in strings and oval holes
  const cheek = { f: (x, y, z) => { const f = x < 0 ? -1 : 1, t = clamp((z - 20) / 12), yt = lerp(16.4, 12.4, t), k = clamp((z - 22.4) / 9), yb = lerp(13.8, 5.4, k), xt = lerp(7.2, 6.5, t), xb = lerp(8.1, 7.6, k), v = clamp((yt - y) / max(.5, yt - yb)), xs = lerp(xt, xb, v) - sin(v * PI) * .9, edge = 31.2 - sin(v * PI) * 5.6 + noise(y * .5, f, 0, 143) * 1.1, hole = noise(z * .55, y * .23, f * 3, 145) - .16; return max(abs(abs(x) - xs) - .22, z - edge, 20 - z, y - yt - .4, yb - .6 - y, z > 24 ? hole * 1.6 : -1) * .6; }, c: [0, 11, 26], r: 14, k: .4 };
  const f1 = body((x, y, z) => min(bone[0].f(x, y, z), bone[1].f(x, y, z)), [...forms, web, cheek]), f = (x, y, z) => f1(x, y, z) + fbm(x / 1.4, y / 1.4, z / 1.4, 135, 3) * .1;
  return { f, fine: (x, y, z) => f(x, y, z) + ridged(x / 1.2, y / 1.4, z / 1.2, 137, 3) * .08, mesh: grow(f, [-11.2, -.2, 17.4], [11.2, 21, 44], .21) };
});
parts.leviathan_jaw = levels(l => {
  const s = new Shape(), H = levJaw(), at = [0, 0, -LEV.jaw[1]], r = rng(141);
  let m = ground(less(H.mesh(), by(l, 5900, 2000, 380), { care: by(l, .28, .14, .05), error: 1 })); if (l < 2) m = relief(m, H.fine, .2, .7);
  s.add(skinUV(dye(m, (x, y, z, nx, ny, nz) => { const J = JAW(x < 0 ? -1 : 1), inn = 7.9 - abs(x); return mix3(PALE(x, y, z, nx, ny, nz), [.62, .42, .37], smooth(1.1, 2.6, inn - (z - 26) * .1) * smooth(.9, .2, ny * .5 + .5) * .6); })), 'bone', { at });
  for (const f of [-1, 1]) { const J = curve(JAW(f), 6); for (let i = 0; i < by(l, 13, 7, 3); i++) { const k = 11 + floor((i + .5) / by(l, 13, 7, 3) * 19), p = J[min(k, J.length - 1)]; if (l === 0 && r() < .15) continue; tooth(s, l, [p[0] - f * .4, p[1] + p[3] * .85, p[2] + .5], [f * r.range(-.05, .2), 1, r.range(.05, .4)], r.range(1.2, 3.1), r.range(.17, .28) * by(l, 1, 1.2, 1.6), at, .14); } }
  if (l < 2) s.add(drift((x, z) => min(hypot(x - 5.8, z - 11.6) - 1.7, hypot(x + 5.8, z - 11.6) - 1.7), [7.4, 13.4], { high: 1.0, wide: 2.6, cell: by(l, .45, .75), count: by(l, 460, 170), seed: 146 }), 'salt', { tint: SALT });
  return s.shade({ reach: 4, dark: .22, bias: .05, rays: by(l, 44, 36, 32) });
});
// The wave stands hollow: thirty metres up its face is forty and more behind its foot. So neck and shoulders go back that far.
const NECK = [[0, 17.0, -39, 11.8], [0, 20.5, -30, 11.2], [0, 23.2, -21, 10.2], [0, 26.0, -13, 9.4], [0, 28.2, -6, 8.8], [0, 29.4, 2, 8.0], [0, 28.2, 10, 7.5], [0, 25.2, 17, 7.3], [0, 22.6, 22, 6.9]];
const levNeck = once(() => {
  const C = curve(NECK, 6), forms = [], sect = z => { let k = 0; while (k < C.length - 2 && z > C[k + 1][2]) k++; const t = clamp((z - C[k][2]) / (C[k + 1][2] - C[k][2])); return C[k].map((v, j) => lerp(v, C[k + 1][j], t)); };
  const base = (x, y, z) => { const [, cy, , R] = sect(z), d = hypot(x * 1.12, (y - cy) * (y > cy ? .92 : 1.04)); return max((d - R) * .82, -38 - z, z - 21.5); };
  for (const f of [-1, 1]) {
    for (const [a, w] of [[.9, .75], [1.75, .95], [2.45, .7]]) forms.push(limb(C.map((p, k) => { const b = a + sin(k * .22) * .16, R = p[3] * .94; return [f * sin(b) * R / 1.12, p[1] + cos(b) * R, p[2], w * (1 + sin(k * .5 + a * 3) * .16)]; }), 1.0));                       // sinews
    for (let g = 0; g < 5; g++) { const z = 11.5 + g * 1.75, [, cy, , R] = sect(z); forms.push(limb(Array.from({ length: 6 }, (_, k) => { const b = 1.45 + k * .22; return [f * sin(b) * R * .93, cy + cos(b) * R * .98, z - k * .34, .34 - abs(k - 2.5) * .06]; }), .4, { cut: true })); }     // slits it breathed through
  }
  for (let k = 0; k < 14; k++) { const z = -29 + k * 3.6, [, cy, , R] = sect(z); forms.push(blob([noise(k, 1, 0, 3) * .5, cy + R * 1.0, z], [1.7, 1.0, 1.75], 1.5)); }      // the backbone, under the skin
  EYES.length = 0; const flesh = body(base, forms.slice()), eye = (a, z, R) => { const [, cy, , Q] = sect(z); forms.push(...sealed(flesh, [sin(a) * Q / 1.12, cy + cos(a) * Q, z], R, [0, -.3, 1])); };
  for (const [a, z, R] of [[1.0, 14.6, 1.5], [1.25, 9.4, 1.25], [.62, 10.4, .85], [1.05, 4.4, 1.0], [1.45, .6, .75], [.7, -.4, .7], [1.15, -4.6, .6]]) { eye(a, z, R); eye(-a - .1, z + .9, R * .92); }
  const own = EYES.slice(), f1 = body(base, forms), f = (x, y, z) => f1(x, y, z) + fbm(x / 2.1, y / 2.1, z / 2.1, 151, 3) * .12 + folds(x, y, z, 5, 5, 1.7, 155) * .2;
  return { f, own, sect, fine: (x, y, z) => f(x, y, z) + ridged(x / 2.2, y / 2.2, z / 1.1, 153, 3) * .13, mesh: grow(f, [-13, 4, -38.4], [13, 40, 22], .31) };
});
parts.leviathan_neck = levels(l => {
  const s = new Shape(), H = levNeck(), at = [0, 0, -LEV.neck[1]], r = rng(161);
  let m = less(H.mesh(), by(l, 5500, 1900, 380), { care: by(l, .28, .14, .05), error: 1.5 }); if (l < 2) m = relief(m, H.fine, .25, .75);
  s.add(skinUV(dye(m, (x, y, z, nx, ny, nz) => seams(H.own, PALE(x, y + 6, z, nx, ny, nz), x, y, z))), 'bone', { at });
  // the sea it brought with it, hanging from its throat in frozen strings and curtains
  for (let i = 0; i < by(l, 54, 26, 8); i++) { const z = r.range(-21, 19), [, cy, , R] = H.sect(z), a = PI + r.range(-.85, .85), L = r.range(1.5, 7.5) * (1 - abs(a - PI) * .5), x = sin(a) * R * .86, y = cy + cos(a) * R * .97 + .5, w = r.range(.12, .32) * by(l, 1, 1.4, 2.6); s.add(tube(by(l, [[x, y, z, w * 1.5], [x, y - L * .35, z, w], [x, y - L * .7, z + .05, w * .5], [x, y - L, z, .02]], [[x, y, z, w * 1.4], [x, y - L, z, .02]]), by(l, 5, 3, 3), { cap: false }), 'salt', { at, tint: [1.25, 1.24, 1.22] }); }
  return s.shade({ reach: 6, dark: .25, bias: .06, ground: true, rays: by(l, 44, 36, 32) });
});
// The arms. One is a pier: it comes out of the water at the shoulder and goes straight down. The other has reached for the
// land and leans on its hand. Five fingers, a joint too many in each, the web between them.
function arm(bones, H, spread, seed) {
  const forms = [], [hx, hy, hz] = H.at, C = curve(bones, 5), k0 = bones.length - 1;
  forms.push(limb(C.map((p, i) => [p[0] + noise(i * .5, 1, 0, seed) * .3, p[1], p[2] - p[3] * .78, p[3] * .4]), .5), limb(C.map((p, i) => [p[0] + p[3] * .7, p[1], p[2] + p[3] * .5, p[3] * .36]), .45), limb(C.map((p, i) => [p[0] - p[3] * .78, p[1], p[2] + p[3] * .3, p[3] * .34]), .45));
  const e = bones[H.elbow]; forms.push(blob([e[0], e[1] + e[3] * .55, e[2] - e[3] * .2], [e[3] * .95, e[3] * .8, e[3] * 1.0], .9), blob([e[0], e[1] + e[3] * 1.2, e[2] - e[3] * .55], [.55, 1.1, .6], .7));
  forms.push(blob([hx, 2.1, hz], [3.0, 1.9, 3.0], 1.2));
  for (const [t, a, w] of [[.3, .9, 1], [.6, .6, .9], [.67, -1.2, .8], [.73, 2.4, .85]]) { const i = floor(t * (C.length - 1)), p = C[i], q = C[min(C.length - 1, i + 7)]; forms.push(limb([[p[0] + sin(a) * p[3] * .7, p[1], p[2] + cos(a) * p[3] * .7, w * .5], [(p[0] + q[0]) / 2 + sin(a) * p[3] * .8, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + cos(a) * p[3] * .8, w], [q[0] + sin(a) * q[3] * .6, q[1], q[2] + cos(a) * q[3] * .6, w * .4]], .9)); }     // the long muscles
  const F = [-1, -.52, -.05, .42, .95].map((q, i) => { const a = H.yaw + q * spread, L = [6.3, 8.2, 8.8, 8.0, 5.6][i] * H.size, p = (t, y, r) => [hx + sin(a + q * .12 * t) * (1.4 + L * t), y, hz + cos(a + q * .12 * t) * (1.4 + L * t), r]; return [p(0, 2.4, 1.3), p(.24, 3.3, 1.05), p(.5, 1.8, .88), p(.72, 2.1, .74), p(.9, .8, .55), p(1.02, .1, .18)]; });
  F.forEach(p => { forms.push(limb(curve(p, 3), .45)); for (const j of [1, 3]) forms.push(blob([p[j][0], p[j][1] + p[j][3] * .4, p[j][2]], [p[j][3] * 1.1, p[j][3] * .8, p[j][3] * 1.1], .3)); });
  for (let i = 0; i < 4; i++) { const A = F[i], B = F[i + 1]; forms.push({ f: (x, y, z) => { const dx = x - hx, dz = z - hz, r0 = hypot(dx, dz), a = atan2(dx, dz), a0 = atan2(A[2][0] - hx, A[2][2] - hz), a1 = atan2(B[2][0] - hx, B[2][2] - hz), t = (a - a0) / (a1 - a0); if (t < -.2 || t > 1.2) return 3; const far = 5.6 * H.size * (1 - .42 * sin(clamp(t) * PI)), yy = lerp(2.3, .5, clamp((r0 - 1.5) / far)) - .5 * sin(clamp(t) * PI); return max(abs(y - yy) - .13, r0 - far, abs(t - .5) - .62) * .7; }, c: [hx + sin(H.yaw) * 3, 1.5, hz + cos(H.yaw) * 3], r: 8, k: .35 }); }
  const base = chain(C.map(p => [p[0], p[1], p[2], p[3]]), .2), f1 = body(base, forms), f = (x, y, z) => f1(x, y, z) + fbm(x / 1.5, y / 1.8, z / 1.5, seed, 3) * .08 + folds(x, y, z, 2.1, 9, 2.1, seed + 5) * .34 * smooth(2.5, 5, y) + (y < 7 ? max(0, fbm(x / .8, y / .8, z / .8, seed + 7, 2)) * .3 * smooth(6.8, 5.4, y) : 0);
  return { f, fine: (x, y, z) => f(x, y, z) + ridged(x / 1.1, y / 2.6, z / 1.1, seed + 3, 3) * .11, F };
}
const armA = once(() => { const A = arm([[-16.4, 15.6, -38.6, 6.4], [-15.6, 19.5, -29.5, 5.8], [-14, 23.6, -20, 5.2], [-13.6, 26.8, -11, 4.7], [-16.2, 29.4, -4.6, 4.3], [-18.6, 28.4, 2.2, 3.9], [-19.2, 23.4, 4.8, 3.35], [-19.3, 17, 5.6, 3.3], [-19.0, 9, 6.2, 2.5], [-18.8, 4.6, 6.6, 2.15], [-18.7, 2.4, 7.2, 2.3]], { at: [-18.7, 0, 7.8], elbow: 5, yaw: .14, size: 1.12 }, .78, 171); return { ...A, mesh: grow(A.f, [-30, -.2, -38], [-7, 36, 20.5], .27) }; });
const armB = once(() => { const A = arm([[15.4, 14.8, -38.6, 6.4], [14.6, 18.5, -29.5, 5.8], [13.4, 22.8, -20, 5.2], [13.8, 26, -11, 4.7], [16.8, 29, -3.6, 4.3], [20.8, 28.8, 5.0, 3.9], [21.4, 23.0, 10.6, 3.4], [20.8, 16.4, 15.4, 3.25], [19.6, 8.6, 20.4, 2.45], [19.0, 4.4, 22.8, 2.15], [18.8, 2.4, 24.4, 2.3]], { at: [18.6, 0, 25.2], elbow: 5, yaw: -.3, size: 1.2 }, .82, 181); return { ...A, mesh: grow(A.f, [6.5, -.2, -38], [31.5, 36, 40], .28) }; });
const armPart = (H, c, gaps, seed) => levels(l => {
  const s = new Shape(), at = [-c[0], 0, -c[1]], A = H(), r = rng(seed); let m = ground(less(A.mesh(), by(l, 6300, 2100, 400), { care: by(l, .28, .14, .05), error: 1.2 })); if (l < 2) m = relief(m, A.fine, .22, .8);
  s.add(skinUV(dye(m, PALE)), 'bone', { at });
  for (const p of A.F) { const a = p[4], b = p[5], d = [b[0] - a[0], 0, b[2] - a[2]], q = hypot(...d); if (l < 2) s.add(tube([[a[0], a[1] + .14, a[2], .42], [a[0] + d[0] / q * 1.0, .55, a[2] + d[2] / q * 1.0, .32], [a[0] + d[0] / q * 2.4, -.1, a[2] + d[2] / q * 2.4, .03]], by(l, 6, 4), { cap: false, tile: 1.6 }), 'bone', { at, tint: [.5, .42, .38] }); }     // nails
  for (let i = 0; i < by(l, 26, 12, 4); i++) { const z = r.range(-20, seed === 191 ? 3 : 8), t = r(); let y = 0, x = c[0] + r.range(-1.6, 1.6) + (z < 0 ? (c[0] < 0 ? 2 : -2) : 0); for (y = 14; y < 31; y += .4) if (A.f(x, y, z) < 0) break; if (y >= 31) continue; const L = r.range(1.2, 6), w = r.range(.1, .28) * by(l, 1, 1.4, 2.4); s.add(tube(by(l, [[x, y + .5, z, w * 1.5], [x, y - L * .5, z, w * .8], [x, y - L, z, .02]], [[x, y + .5, z, w * 1.4], [x, y - L, z, .02]]), by(l, 5, 3, 3), { cap: false }), 'salt', { at, tint: [1.25, 1.24, 1.22] }); }
  if (l < 2) s.add(drift((x, z) => A.f(x + c[0], .5, z + c[1]), seed === 191 ? [10.5, 17] : [11, 26], { high: 1.1, wide: 2.8, cell: by(l, .55, .9), count: by(l, 560, 200), seed: seed + 1, south: .1 }), 'salt', { tint: SALT });
  return s.shade({ reach: 5, dark: .22, bias: .06, rays: by(l, 44, 36, 32) });
});
parts.leviathan_arm = armPart(armA, LEV.arm, [], 191);
parts.leviathan_reach = armPart(armB, LEV.reach, [], 201);
// Spray that froze as it struck: a crown of salt thorns leaning out from what fell in it. The splash leans to +z.
parts.leviathan_spray = levels(l => {
  const s = new Shape(), r = rng(211); for (let i = 0; i < by(l, 26, 15, 7); i++) { const a = r.range(-1.5, 1.5), q = r.range(.2, 2.4), h = r.range(.8, 4.6) * (1 - abs(a) * .3), x = sin(a) * q, z = cos(a) * q - .8, w = r.range(.1, .3) * by(l, 1, 1.3, 1.9); s.add(tube(by(l, [[x, -.1, z, w * 1.6], [x + sin(a) * h * .2, h * .5, z + cos(a) * h * .22, w * .8], [x + sin(a) * h * .55, h, z + cos(a) * h * .6, .02]], [[x, -.1, z, w * 1.5], [x + sin(a) * h * .5, h, z + cos(a) * h * .55, .02]]), by(l, 5, 4, 3), { cap: false }), 'salt', { tint: (X, Y) => mul3([1.25, 1.24, 1.22], .72 + smooth(0, 3, Y) * .3) }); }
  if (l < 2) s.add(drift((x, z) => hypot(x, z - .3) - 1.2, [2.6, 2.4], { high: .7, wide: 1.6, cell: by(l, .3, .5), count: by(l, 240, 90), seed: 216, south: 0 }), 'salt', { tint: SALT });
  return s.shade({ reach: 1.6, dark: .35, rays: 32 });
});
// Where a neck or an arm goes through the skin of the sea: a crown of water torn out of it and frozen. Round the z axis, for
// a limb of 10 m half thickness; the torn ends reach out and forward (+z). Its middle is its origin.
parts.leviathan_crown = levels(l => {
  const s = new Shape(), r = rng(221), n = by(l, 40, 24, 14), around = by(l, 30, 20, 12);
  // the lip of the wound: a thick, uneven roll of foam
  const lump = (a, k) => noise(sin(a) * 3, cos(a) * 3, k, 223);
  s.add(boxUV(normals(sheet((u, v) => { const a = u * TAU, b = v * TAU, w = 1.5 + lump(a, 0) * .9 + noise(sin(a) * 9, cos(a) * 9, sin(b) * 2, 224) * .5, q = 10.4 + cos(b) * w * 1.5 + lump(a, 4) * .5; return [sin(a) * q, cos(a) * q, sin(b) * w * 1.1 + lump(a, 8) * .8]; }, around, by(l, 8, 6, 4), { width: 66, height: 9 }), 60)), 'salt', { tint: (x, y, z) => mul3([1.5, 1.46, 1.42], .75 + smooth(-1.5, 2, z) * .3) });
  for (let i = 0; i < n; i++) {
    const a = (i + r.range(-.4, .4)) / n * TAU, big = i % 3 === 0 ? 1 : r.range(.4, .75), L = r.range(5, 9.5) * big, R = 10.6 + r.range(-.4, 1.4), out = r.range(.5, 1.1), w = r.range(.4, .75) * (.5 + big * .5) * by(l, 1, 1.25, 2), turn = r.range(-.14, .14), z0 = r.range(-.6, .6);
    const p = t => { const q = R + L * out * t ** 1.4, b = a + turn * t; return [sin(b) * q, cos(b) * q - L * .1 * t * t, z0 + L * (t - .32 * t * t) * .95]; };
    s.add(tube(by(l, [0, .3, .62, 1], [0, .5, 1], [0, 1]).map(t => [...p(t), w * (1 - t) ** .75 + .02]), by(l, 6, 4, 3), { cap: false }), 'salt', { tint: (x, y, z) => mul3([1.5, 1.46, 1.42], .7 + smooth(-1, 5, z) * .35) });
  }
  return s.shade({ reach: 3, dark: .4, rays: 32 });
});

await build(parts);
