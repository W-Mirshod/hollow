// Helion: the Tombs of the Sun Kings and the Idol Quarry. White stone lives by its shadows, so everything here is made of
// single blocks with joints, treads, chips and tool marks one could put a finger in.
//   PLAIN_REALM=helion node scripts/helion/build/tombs.mjs [name ...]
//
// Three ways of making: masonry of real blocks (hull: a box with planes cut off it), quarry faces (cliff: lifts and cells,
// each a field of slanting pick rows as strips of their own), and sculpture (fields meshed fine, painted, shaded, thinned
// last, so that all levels carry the same light). Architecture is written for every level of detail by hand.
import { MeshoptSimplifier } from '../../plain/tools.mjs';
import { Shape, S, lathe, tube, extrude, face, put, warp, split, normals, carve, compact, TILE, rng, noise, fbm, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const { PI, sin, cos, abs, hypot, max, min, round, floor, ceil, atan2, sqrt } = Math, TAU = PI * 2;
const mix = (a, b, k) => { k = clamp(k); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
const mul = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const by = (l, ...v) => v[min(l, v.length - 1)];
const levels = fn => () => [fn(0), fn(1), fn(2)];
const blank = () => ({ p: [], n: [], uv: [], i: [], c: [] });

/* ---------------------------------------------------------------- colour */
// What makes a surface ivory white. Helion's own are so already; the plain's grey limestone has to be bleached.
const BASE = { marble: [1.2, 1.18, 1.13], glyph: [1.24, 1.22, 1.17], salt: [1.02, 1.02, 1.01], stone: [1.7, 1.75, 1.88], bone: [1.05, 1.13, 1.4] };
const STAIN = [.58, .5, .42], CRUST = [1.14, 1.15, 1.15], INK = [.012, .012, .014], WARM = [1.02, .96, .87];
// Old white stone: clouded, streaked with rust-brown where rain ran before the sea came, dusted with salt on its ledges, a
// crust of salt at its foot with the tide's brown ring over it; `tide`: a tall thing, duller below the line at 6.5 m.
const white = (layer = 'marble', { seed = 1, size = 1, foot = .5, rain = .5, dust = .6, patch = .3, tide = false, tone = [1, 1, 1] } = {}) => (x, y, z, nx = 0, ny = 0, nz = 1) => {
  const q = 1 / size, side = 1 - abs(ny); let c = mul(tone, 1 + patch * fbm(x * .7 * q, y * .7 * q, z * .7 * q, seed, 3));
  c = mix(c, mul(c, WARM), smooth(-.1, .5, fbm(x * .4 * q, y * .5 * q, z * .4 * q, seed + 3, 2)));
  c = mix(c, mul(c, STAIN), rain * side * smooth(.05, .6, noise((x + z * .6) * 2.6 * q, y * .16 * q, (z - x * .6) * 2.6 * q, seed + 5)));
  if (tide) { const t = 6.5 + .3 * noise(x * .5, 0, z * .5, seed + 7); c = mix(c, mul(c, [.86, .81, .74]), smooth(t + .2, t - .5, y)); c = mix(c, mul(c, [.55, .47, .38]), .75 * Math.exp(-(((y - t) / .32) ** 2)) * smooth(-.5, .4, noise(x * 1.4, y * 2, z * 1.4, seed + 8))); }
  c = mix(c, mul(tone, CRUST), dust * smooth(.4, .9, ny) * smooth(-.5, .2, noise(x * 1.3 * q, y, z * 1.3 * q, seed + 9)));
  if (foot) { const f = foot * (1 + .5 * noise(x * 1.1, 0, z * 1.1, seed + 11)); c = mix(c, mul(c, STAIN), .55 * smooth(f * 2.1, f * 1.15, y)); c = mix(c, CRUST, .85 * smooth(f * 1.15, f * .55, y)); }
  return mul(BASE[layer] || [1, 1, 1], c);
};
const wood = ({ seed = 1, foot = .3, tone = 1 } = {}) => (x, y, z) => { let c = mix([1.5, 1.42, 1.3], [.8, .72, .62], .5 + .8 * noise(x * 3, y * 1.2, z * 3, seed)); c = mix(c, [2, 2, 2], foot ? .7 * smooth(foot, foot * .2, y) : 0); return mul(c, tone); };
const gold = (seed = 1) => (x, y, z) => mul([1, 1, 1], .92 + .3 * fbm(x * 3, y * 3, z * 3, seed, 2));
const rope = [1.05, .92, .72];

/* ---------------------------------------------------------------- tools */
// A flat face with a colour of its own (kit's face carries none).
function poly(m, pts, col = 1, along) { if (pts.length < 3) return m; const k = m.p.length / 3; face(m, pts, along); for (let v = k; v < m.p.length / 3; v++) m.c.push(...(typeof col === 'number' ? [col, col, col] : col), 0); return m; }
const quad2 = (m, pts, col) => { poly(m, pts, col); poly(m, pts.slice().reverse(), col); };
const join = (...l) => { const m = blank(); for (const q of l) { const b = m.p.length / 3; for (const k of ['p', 'n', 'uv']) for (const v of q[k]) m[k].push(v); if (q.c && q.c.length) for (const v of q.c) m.c.push(v); else for (let v = 0; v < q.p.length / 3; v++) m.c.push(1, 1, 1, 0); for (const v of q.i) m.i.push(v + b); } return m; };
// The part of a flat convex outline where x * a + y * b >= c.
function clip(p, a, b, c) { const o = []; for (let k = 0; k < p.length; k++) { const q = p[k], r = p[(k + 1) % p.length], d = q[0] * a + q[1] * b - c, e = r[0] * a + r[1] * b - c; if (d >= 0) o.push(q); if (d > 0 !== e > 0 && d !== e) o.push([lerp(q[0], r[0], d / (d - e)), lerp(q[1], r[1], d / (d - e))]); } return o; }
// A block of stone: the box from lo to hi with planes [nx, ny, nz, d, colour] cut off it (what lies beyond n.p = d is gone).
// hide: the directions (of the box's own six sides) whose faces nobody will see. fresh: a mesh that takes the broken faces
// (colour over 1.11), for things whose outside is carved.
const SIDES = { right: [1, 0, 0], left: [-1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0], front: [0, 0, 1], back: [0, 0, -1] };
function hull(lo, hi, cuts = [], { hide = [], col = 1, fresh = null } = {}) {
  const [a, b, c] = lo, [d, e, f] = hi; let F = [['right', [[d, b, f], [d, b, c], [d, e, c], [d, e, f]]], ['left', [[a, b, c], [a, b, f], [a, e, f], [a, e, c]]], ['top', [[a, e, f], [d, e, f], [d, e, c], [a, e, c]]], ['bottom', [[a, b, c], [d, b, c], [d, b, f], [a, b, f]]], ['front', [[a, b, f], [d, b, f], [d, e, f], [a, e, f]]], ['back', [[d, b, c], [a, b, c], [a, e, c], [d, e, c]]]].map(([name, pts]) => ({ name, pts, col }));
  for (const [x, y, z, w, k = 1.06] of cuts) {
    const l = hypot(x, y, z), n = [x / l, y / l, z / l], D = w / l, dist = p => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - D, rim = [], out = [];
    for (const g of F) {
      const o = [], P = g.pts;
      for (let j = 0; j < P.length; j++) { const p = P[j], q = P[(j + 1) % P.length], u = dist(p), v = dist(q); if (u <= 1e-7) o.push(p); if (u > 1e-7 !== v > 1e-7) { const t = u / (u - v), r = p.map((s, i) => s + (q[i] - s) * t); if (abs(u) > 1e-6 && abs(v) > 1e-6) o.push(r); rim.push(r); } else if (abs(u) <= 1e-7) rim.push(p); }
      if (o.length > 2) out.push({ ...g, pts: o });
    }
    if (rim.length > 2) {
      const m = [0, 1, 2].map(i => rim.reduce((s, p) => s + p[i], 0) / rim.length), t = abs(n[1]) < .9 ? [n[2], 0, -n[0]] : [0, -n[2], n[1]], tl = hypot(...t), u = t.map(v => v / tl), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const ang = p => { const q = p.map((s, i) => s - m[i]); return atan2(q[0] * v[0] + q[1] * v[1] + q[2] * v[2], q[0] * u[0] + q[1] * u[1] + q[2] * u[2]); }, r = rim.map(p => [ang(p), p]).sort((p, q) => p[0] - q[0]).map(p => p[1]).filter((p, i, l2) => hypot(...p.map((s, j) => s - l2[(i + 1) % l2.length][j])) > 1e-4);
      if (r.length > 2) out.push({ name: k > 1.11 && fresh ? 'fresh' : 'cut', pts: r, col: k * col });
    }
    F = out;
  }
  const m = blank(); for (const g of F) if (!hide.includes(g.name)) poly(g.name === 'fresh' ? fresh : m, g.pts, g.col); return m;
}
// The four edges round a block's front shaved off (two neighbours make a joint in the shape of a V), and chips out of it.
const shave = (lo, hi, b, which = ['top', 'bottom', 'left', 'right']) => which.map(n => { const s = SIDES[n], q = s[0] > 0 ? hi[0] : s[0] < 0 ? -lo[0] : s[1] > 0 ? hi[1] : -lo[1]; return [s[0], s[1], 1, q + hi[2] - b, 1.08]; });
const chip = (lo, hi, R, size) => { const s = R() < .5 ? -1 : 1, t = R() < .7 ? 1 : -1, n = [s * R.range(.15, 1), t * R.range(.3, 1), R.range(.3, 1)], c = [s > 0 ? hi[0] : lo[0], t > 0 ? hi[1] : lo[1], hi[2]], l = hypot(...n); return [...n, c[0] * n[0] + c[1] * n[1] + c[2] * n[2] - size * R.range(.4, 1) * l, 1.13]; };
// A stone nobody dressed: a box with a handful of planes cut off at random.
function rock(w, h, d, R, { cuts = 7, sunk = .12, col = 1 } = {}) {
  const c = []; for (let k = 0; k < cuts; k++) { const a = (k + R() * .8) / cuts * TAU, y = R.range(-.35, 1), n = [cos(a) * sqrt(1 - y * y * .8), y, sin(a) * sqrt(1 - y * y * .8)]; c.push([n[0] / w, n[1] / h, n[2] / d, R.range(.33, .46), R.range(.92, 1.1)]); }
  return put(hull([-w / 2, -h / 2, -d / 2], [w / 2, h / 2, d / 2], c, { col }), { at: [0, h / 2 - h * sunk, 0] });
}
// Rocks heaped: list of [x, y, z, size].
const heap = (s, layer, tint, R, list, o = {}) => { for (const [x, y, z, k] of list) s.add(rock(k * R.range(.9, 1.4), k * R.range(.6, .9), k * R.range(.8, 1.2), R, { cuts: 6, ...o }), layer, { at: [x, y, z], rot: [R.range(-.25, .25), R() * 6, R.range(-.25, .25)], tint }); };
// Salt blown against a foot: a low bank along points [x, z, height, breadth] whose outward side is to the right of the way they run.
function drift(pts, { closed = false, seed = 1 } = {}) {
  const m = blank(), n = pts.length, at = i => pts[(i + n) % n], P = pts.map((p, i) => { const a = closed ? at(i - 1) : pts[max(0, i - 1)], b = closed ? at(i + 1) : pts[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, ox = -(b[1] - a[1]) / l, oz = (b[0] - a[0]) / l, k = 1 + .4 * noise(p[0] * .9, 0, p[1] * .9, seed); return [[p[0] - ox * .08, p[2] * k, p[1] - oz * .08], [p[0] + ox * p[3] * .4 * k, p[2] * k * .38, p[1] + oz * p[3] * .4 * k], [p[0] + ox * p[3] * k, -.03, p[1] + oz * p[3] * k]]; });
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = P[i], b = P[(i + 1) % n]; for (let k = 0; k < 2; k++) poly(m, [a[k], a[k + 1], b[k + 1], b[k]]); }
  return { ...normals(m, 70), c: undefined };
}
// The bank round a rectangle.
const bank = (s, w, d, h, wide, R, { x = 0, z = 0, n = 3 } = {}) => { const p = [], c = [[w, d], [w, -d], [-w, -d], [-w, d]]; for (let k = 0; k < 4; k++) { const [a, b] = [c[k], c[(k + 1) % 4]]; for (let j = 0; j < n; j++) { const t = j / n; p.push([x + lerp(a[0], b[0], t) / 2, z + lerp(a[1], b[1], t) / 2, h * R.range(.25, 1), wide * R.range(.5, 1.1)]); } } s.add(drift(p, { closed: true, seed: 5 }), 'salt', { tint: [1.02, 1.02, 1] }); };
const pole = (pts, seg = 5, cap = true) => tube(pts, seg, { cap });
// The city's own sign: a domed disc and its rays, thirteen of them so that no two make a cross. Looks to +z, its back at z = 0.
function sun(r, { l = 0, rays = 13, deep = .1, long = .75, gone = [] } = {}) {
  const o = [put(lathe(l > 1 ? [[r, 0], [0, deep]] : [[r, 0], [r, deep * .55], [r * .92, deep * .75], [r * .86, deep * .4], [r * .8, deep * .4], [r * .5, deep * .85], [0, deep]], by(l, 26, 13, 8), { hard: 30 }), { rot: [PI / 2, 0, 0] })];
  if (l < 2) for (let k = 0; k < rays; k++) { if (gone.includes(k)) continue; const a = (k + .5) / rays * TAU, w = r * 2.6 / rays, q = (u, v, z) => [sin(a) * u + cos(a) * v, cos(a) * u - sin(a) * v, z], R1 = r * .97, R2 = r * (1 + long * (k & 1 ? .62 : 1)), m = blank(), A = q(R1, w, 0), B = q(R1, -w, 0), T = q(R2, 0, 0), M = q(R1, 0, deep * .5); poly(m, [A, T, M]); poly(m, [T, B, M]); o.push(m); }
  return join(...o);
}

// The surface laid on anew from the side each face truly looks to (thinning leaves the old one behind). k: metres to repeats.
function lay(m, k = 1) {
  const o = { p: [], n: [], uv: [], i: [], c: m.c && [], w: m.w && [] }, made = new Map(), P = v => [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]];
  for (let t = 0; t < m.i.length; t += 3) {
    const [a, b, c] = [P(m.i[t]), P(m.i[t + 1]), P(m.i[t + 2])], e = b.map((v, j) => v - a[j]), f = c.map((v, j) => v - a[j]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], q = n.map(abs), ax = q[1] > q[0] && q[1] > q[2] ? 1 : q[0] > q[2] ? 0 : 2, s = n[ax] < 0 ? -1 : 1;
    for (let j = 0; j < 3; j++) { const v = m.i[t + j], id = v * 6 + ax * 2 + (s > 0 ? 1 : 0); let r = made.get(id); if (r === undefined) { const d = P(v); r = o.p.length / 3; made.set(id, r); o.p.push(...d); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(...(ax === 1 ? [d[0], -d[2] * s] : ax === 0 ? [-d[2] * s, d[1]] : [d[0] * s, d[1]]).map(u => u * k)); if (o.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); if (o.w) o.w.push(m.w[v]); } o.i.push(r); }
  }
  return o;
}
// Fewer triangles for a finished shape. Corners that lie together are joined first (else every seam of the texture would be
// kept), then form, normals and paint compete for the triangles, form first. hard: fresh normals afterwards.
function lighter(s, count, { error = .06, n = .14, c = .08, hard = 0, big = 1 } = {}) {
  const o = new Shape(), all = s.triangles;
  for (const [layer, g] of s.groups) {
    const at = new Map(), p = [], sum = [], idx = [], V = g.p.length / 3, id = new Int32Array(V);
    for (let v = 0; v < V; v++) { const k = round(g.p[v * 3] * 5e3) + ',' + round(g.p[v * 3 + 1] * 5e3) + ',' + round(g.p[v * 3 + 2] * 5e3); let j = at.get(k); if (j === undefined) { at.set(k, j = p.length / 3); p.push(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]); sum.push([0, 0, 0, 0, 0, 0, 0]); } id[v] = j; const q = sum[j]; for (let i = 0; i < 3; i++) { q[i] += g.n[v * 3 + i]; q[3 + i] += g.c[v * 4 + i]; } q[6]++; }
    for (let t = 0; t < g.i.length; t += 3) { const [x, y, z] = [id[g.i[t]], id[g.i[t + 1]], id[g.i[t + 2]]]; if (x !== y && y !== z && z !== x) idx.push(x, y, z); }
    const A = new Float32Array(sum.length * 6); sum.forEach((q, j) => { const l = hypot(q[0], q[1], q[2]) || 1; for (let i = 0; i < 3; i++) { A[j * 6 + i] = q[i] / l; A[j * 6 + 3 + i] = q[3 + i] / q[6]; } });
    const want = max(8, round(count * g.i.length / 3 / all)), P = Float32Array.from(p), I = Uint32Array.from(idx); let r = I;
    if (idx.length / 3 > want) { [r] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 6, [n, n, n, c, c, c], null, want * 3, error, ['Prune', 'Regularize']); if (r.length / 3 > want * 1.3) [r] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 6, [n * .3, n * .3, n * .3, 0, 0, 0], null, want * 3, 1, ['Prune']); }
    if (!r.length) continue; const C = [], N = []; for (let j = 0; j < sum.length; j++) { N.push(A[j * 6], A[j * 6 + 1], A[j * 6 + 2]); C.push(A[j * 6 + 3], A[j * 6 + 4], A[j * 6 + 5], 0); }
    let m = compact({ p, n: N, uv: new Array(sum.length * 2).fill(0), c: C, w: new Array(sum.length).fill(0), i: Array.from(r) }); if (hard) m = normals(m, hard); o.groups.set(layer, lay(m, 1 / TILE[layer] / big));
  }
  return o;
}
// Broken and hewn stone: flat facets that meet at sharp edges, about -1..1. s: the size of one.
const turn = (a, b, c, seed) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1442695041) ^ Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return h ^ (h >>> 16); };
function facets(x, y, z, s, seed) {
  x /= s; y /= s; z /= s; const X = floor(x), Y = floor(y), Z = floor(z); let best = 1e9, v = 0;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const h = turn(X + i, Y + j, Z + k, seed), r = q => ((h >>> q) & 255) / 255, px = x - X - i - r(0), py = y - Y - j - r(8), pz = z - Z - k - r(16), d = px * px + py * py + pz * pz; if (d < best) { best = d; v = (r(4) - .5) * 1.1 + (r(12) - .5) * 1.7 * px + (r(20) - .3) * 1.5 * py + (r(24) - .5) * 1.7 * pz; } }
  return v;
}

/* ================================================================ the quarry's faces */
// A cut face in the plane z between x0..x1, y0..y1. Three kinds: pick rows (slanting strips, each a long shallow plane and a
// short steep one, as a quarryman leaves who stands on the ledge below), a torn one where a block was split off, a sawn one.
function picked(m, c, y0, y1, z, back, amp, R) {
  const n = c.bands || 1, turned = p => back ? p.slice().reverse().map(q => [q[0], q[1], -q[2]]) : p, cut = []; for (let i = 0; i <= n; i++) cut.push(i && i < n ? lerp(y0, y1, (i + R.range(-.12, .12)) / n) : i ? y1 : y0);
  for (let i = 0; i < n; i++) {
    const a0 = cut[i], a1 = cut[i + 1], k = .52 * (i & 1 ? -c.dir : c.dir), h = a1 - a0, out = [[c.x0, a0], [c.x1, a0], [c.x1, a1], [c.x0, a1]], deep = amp * R.range(.6, 1);
    let s = min(c.x0, c.x0 - k * h) - R() * c.pitch, zr = z - R() * deep * .3; const end = max(c.x1, c.x1 - k * h);
    while (s < end) {
      const w = c.pitch * R.range(.65, 1.35), low = z - deep * R.range(.45, 1), zn = z - R() * deep * .35, q0 = s + w * .8, e = s + w, S1 = p => p[0] - k * (p[1] - a0);
      for (const [p, q, zp, zq, col] of [[s, q0, zr, low, 1], [q0, e, low, zn, 1.06]]) { const g = clip(clip(out, 1, -k, p - k * a0), -1, k, -(q - k * a0)); if (g.length > 2) poly(m, turned(g.map(v => [v[0], v[1], lerp(zp, zq, (S1(v) - p) / (q - p))])), col * c.col); }
      s = e; zr = zn;
    }
    if (i) quad2(m, [[c.x0, a0, z], [c.x1, a0, z], [c.x1, a0, z - amp * 1.1], [c.x0, a0, z - amp * 1.1]].map(p => back ? [p[0], p[1], -p[2]] : p), 1.05);
  }
}
function torn(m, c, y0, y1, z, back, amp, R) {
  const nx = max(2, round((c.x1 - c.x0) / 1)), ny = max(2, round((y1 - y0) / .8)), g = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const e = i === 0 || i === nx, f = j === 0 || j === ny; g.push([lerp(c.x0, c.x1, clamp((i + (e ? 0 : R.range(-.3, .3))) / nx)), lerp(y0, y1, clamp((j + (f ? 0 : R.range(-.3, .3))) / ny)), z - amp * (R() * (e || f ? .8 : 2.6))]); }
  const t = (a, b, d) => { const p = [a, b, d].map(v => back ? [v[0], v[1], -v[2]] : v); poly(m, back ? p.reverse() : p, c.col * R.range(.94, 1.1)); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; if (R() < .5) { t(g[a], g[b], g[e]); t(g[a], g[e], g[d]); } else { t(g[a], g[b], g[d]); t(g[b], g[e], g[d]); } }
}
function sawn(m, c, y0, y1, z, back, l, R) {
  const f = p => back ? p.slice().reverse().map(q => [q[0], q[1], -q[2]]) : p, n = l ? 1 : max(1, round((c.x1 - c.x0) / 2.4));
  for (let i = 0; i < n; i++) { const a = lerp(c.x0, c.x1, i / n), b = lerp(c.x0, c.x1, (i + 1) / n); poly(m, f([[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]]), c.col); }
  if (l || back) return;
  // wedge holes along its foot or its head: a dark slot with a lit sill. Some drew a crack upward; there the stone was given up.
  if (c.slots) { const y = c.slots > 0 ? y1 - .42 : y0 + .22, step = R.range(.34, .46); for (let x = c.x0 + .3; x < c.x1 - .3; x += step) { const w = .07, h = .2; poly(m, [[x - w, y, z + .006], [x + w, y, z + .006], [x + w, y + h, z + .006], [x - w, y + h, z + .006]], .1); poly(m, [[x - w, y - .05, z + .008], [x + w, y - .05, z + .008], [x + w, y, z + .008], [x - w, y, z + .008]], 1.2); } }
  if (c.crack) { let x = lerp(c.x0, c.x1, R.range(.3, .7)), y = y1; const p = []; const n = 4; for (let k = 0; k <= n; k++) { p.push([x, y, .035 * (1 - k / n) + .006]); y -= (y1 - y0) / n; x += R.range(-.28, .28); } for (let k = 0; k < n; k++) { const [a, b] = [p[k], p[k + 1]]; poly(m, [[b[0] - b[2], b[1], z + .007], [b[0] + b[2], b[1], z + .007], [a[0] + a[2], a[1], z + .007], [a[0] - a[2], a[1], z + .007]], .16); } }
}
// A body of rock in lifts. rows: [{ y0, y1, cells: [{ x0, x1, f, b, kind, dir, pitch, slots, crack }] }]: f and b are how far its
// front and its back stand from z = 0 (b measured backward); a cell without f is a block taken away. Everything is closed.
function lifts(rows, l, { amp = .07, seed = 1, open = [], fine = true } = {}) {
  const m = blank(), R = rng(seed), A = l ? 0 : amp, z = (p, s) => s ? -p : p;
  const at = (row, x) => row && row.cells.find(c => x > c.x0 && x < c.x1 && c.f !== undefined);
  for (const [j, row] of rows.entries()) {
    const { y0, y1 } = row, C = row.cells;
    for (const c of C) { if (c.f === undefined) continue; c.col ??= 1; for (const back of [0, 1]) { const zz = back ? c.b : c.f, kind = back && (c.kind !== 'torn' || !fine) ? 'sawn' : c.kind; if (l || kind === 'sawn') sawn(m, c, y0, y1, zz - (l && kind !== 'sawn' ? amp * .4 : 0), back, l, R); else (kind === 'torn' ? torn : picked)(m, c, y0, y1, zz, back, A, R); } }
    // the treads and undersides between this lift and the next one up
    const up = rows[j + 1], xs = [...new Set([...C, ...(up ? up.cells : [])].flatMap(c => [c.x0, c.x1]).map(v => round(v * 1e3) / 1e3))].sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k++) {
      const a = xs[k], b = xs[k + 1], x = (a + b) / 2, lo = at(row, x), hi = at(up, x), flat = (p, q, e, col, both) => { const g = [[a, y1, max(p, q)], [b, y1, max(p, q)], [b, y1, min(p, q)], [a, y1, min(p, q)]]; if (both) quad2(m, g, col); else poly(m, e > 0 ? g : g.reverse(), col); };
      if (lo && hi) for (const s of [0, 1]) { const p = s ? lo.b : lo.f, q = s ? hi.b : hi.f; if (abs(p - q) < 1e-4 && !A) continue; const e = p >= q ? 1 : -1; flat(z(min(p, q) - A * 1.1, s), z(max(p, q), s), e, 1.05, A > 0); }
      else if (lo || hi) { const c = lo || hi; flat(-c.b, c.f, lo ? 1 : -1, 1.05); if (A) flat(c.f - A * 1.1, c.f - .001, -1, 2.6); }
    }
    // the returns between neighbours
    const ys = row.cells.map(c => c.x0).concat(C[C.length - 1].x1);
    ys.forEach((x, k) => {
      const a = at(row, x - .01), b = at(row, x + .01), wall = (p, q, e, both, col = 1) => { const g = [[x, y0, max(p, q)], [x, y0, min(p, q)], [x, y1, min(p, q)], [x, y1, max(p, q)]]; if (both) quad2(m, g, col); else poly(m, e > 0 ? g : g.reverse(), col); };
      if (a && b) for (const s of [0, 1]) { const p = s ? a.b : a.f, q = s ? b.b : b.f; if (abs(p - q) < 1e-4 && !A) continue; wall(z(min(p, q) - A * 1.1, s), z(max(p, q), s), p > q ? 1 : -1, A > 0); }
      else if (a || b) { const c = a || b, e = a ? 1 : -1; if (k === 0 && open.includes('left') || k === ys.length - 1 && open.includes('right')) return; wall(-c.b, c.f, e); if (A) wall(c.f - A * 1.1, c.f, -e, false, 2.2); }
    });
  }
  // A lining, a hand behind the faces: the wander and the thinning open a slit here and there, and the sun stands behind.
  if (l < 2 && rows.length > 1) for (const [j, row] of rows.entries()) for (const c of row.cells) if (c.f !== undefined) {
    const G = .3, near = [], air = { l: true, r: true, t: true }; for (const [i, o] of [[j - 1, rows[j - 1]], [j, row], [j + 1, rows[j + 1]]]) if (o) for (const d of o.cells) if (d.f !== undefined && d.x0 < c.x1 + G && d.x1 > c.x0 - G) { near.push(d); if (i === j && d.x1 === c.x0) air.l = false; if (i === j && d.x0 === c.x1) air.r = false; } if (rows[j + 1]) air.t = rows[j + 1].cells.some(d => d.f === undefined && d.x0 < c.x1 + G && d.x1 > c.x0 - G);
    const X0 = c.x0 + (air.l ? .1 : -G), X1 = c.x1 + (air.r ? -.1 : G), Y0 = row.y0 - (j ? G : 0), Y1 = row.y1 + (air.t ? -.1 : G), F = min(...near.map(d => d.f)) - G, B = G - min(...near.map(d => d.b)); if (F < B) continue;
    poly(m, [[X0, Y0, F], [X1, Y0, F], [X1, Y1, F], [X0, Y1, F]], .5); poly(m, [[X1, Y0, B], [X0, Y0, B], [X0, Y1, B], [X1, Y1, B]], .5);
  }
  return m;
}
// Lifts drawn by lot: L long, from x0; heights of the lifts; front(j), rear(j): how far each stands out. The cells at both ends
// keep to that measure so that one cliff runs on into the next. A quarry is eaten from above: no lift stands further out than
// the one it lies on, and now and then one face runs up through two of them.
function draw(R, x0, L, H, front, rear, { cell = 3.1, bite = .8, gone = () => false, end = 1.1, ends = true, pitch = .3, tall = .4 } = {}) {
  const rows = []; let y = 0, dir = 1, below = null;
  H.forEach((h, j) => {
    const cells = [], x1 = x0 + L; let x = x0; dir = -dir;
    while (x < x1 - .01) {
      const first = x === x0, left = x1 - x, same = below && !first && R() < tall ? below.find(c => abs(c.x0 - x) < .01 && c.x1 < x1 - .01 && c.f !== undefined && !c.tight) : null;
      let w = same ? same.x1 - same.x0 : ends && (first || left < end * 1.6) ? (first ? end * R.range(.7, 1.2) : left) : min(left, cell * R.range(.55, 1.5)); if (!same && left - w < end * .7) w = ends && left > end * 1.7 ? left - end : left;
      const last = x + w > x1 - .01, tight = ends && (first || last), t = R(), kind = t < .56 ? 'pick' : t < .8 ? 'torn' : 'sawn';
      let f = front(j) - (tight ? 0 : R() < .4 ? R.range(0, bite * .2) : R.range(bite * .3, bite)); if (below) for (const c of below) if (c.f !== undefined && c.x0 < x + w - .05 && c.x1 > x + .05) f = min(f, c.f - .02);
      const c = same ? { ...same, y0: 0, slots: 0 } : { x0: x, x1: last ? x1 : x + w, f, b: rear(j), tight, kind: tight ? 'pick' : kind, dir: R() < .85 ? dir : -dir, bands: R() < .5 ? 2 : 1, pitch: pitch * R.range(.8, 1.3), slots: R() < .6 ? (R() < .5 ? 1 : -1) : 0, crack: R() < .5, col: R.range(.92, 1.07) };
      if (!tight && R() < gone(j)) c.f = undefined; cells.push(c); x = c.x1;
    }
    rows.push({ y0: y, y1: y + h, cells }); y += h; below = cells;
  });
  // (what lies on nothing falls: a cell over a block taken away is gone too)
  for (let j = 1; j < rows.length; j++) for (const c of rows[j].cells) if (c.f !== undefined && rows[j - 1].cells.some(d => d.f === undefined && d.x0 < c.x1 - .2 && d.x1 > c.x0 + .2)) c.f = undefined;
  return rows;
}
// How high the rock stands at x.
const heightAt = (rows, x) => rows.reduce((h, r) => r.cells.some(c => c.f !== undefined && x > c.x0 && x < c.x1) ? r.y1 : h, 0);
// Slow wander of a whole cliff, nothing at its joints. hold(x, z): 0 where it must stay true.
const wander = (m, amp, size, seed, hold = () => 1) => { const o = { ...m, p: m.p.slice() }; for (let k = 0; k < o.p.length; k += 3) { const [x, y, z] = [m.p[k], m.p[k + 1], m.p[k + 2]], h = hold(x, z) * amp, u = min(1, y); o.p[k] += h * noise(x / size, y / size, z / size, seed); o.p[k + 1] += h * u * (.6 * noise(x / size + 7, y / size, z / size, seed + 1) + 1.6 * noise(x / size / 3.4 + 3, 0, z / size / 3.4, seed + 4)); o.p[k + 2] += h * noise(x / size, y / size + 7, z / size, seed + 2); } return refresh(o); };
// Flat normals again after a warp (every face here has corners of its own).
function refresh(m) { for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [m.i[t] * 3, m.i[t + 1] * 3, m.i[t + 2] * 3], P = m.p, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n); if (l > 1e-9) for (const k of [a, b, c]) for (let q = 0; q < 3; q++) m.n[k + q] = n[q] / l; } return m; }
// Bigger grain for bigger things: the surface's repeats grow with them.
const grain = (m, k) => ({ ...m, uv: m.uv.map(v => v * k) });

const parts = {};
const LIFT = [1.35, 1.55, 1.6, 1.5], STEP = j => [2, 1.8, 1.52, 1.2][j];     // 6 m in four lifts; how far each stands out
const quarryStone = (seed, o = {}) => white('stone', { seed, size: 1.6, foot: .42, rain: .62, dust: .75, patch: .26, ...o });
const cliffs = { rays: 40, reach: 2.4, dark: .3 };
// The far form of a face: two lifts to one, no marks.
const coarse = (H, f, b, x0, x1, n = 2) => { const o = []; let y = 0; for (let j = 0; j < H.length; j += n) { const y1 = y + H.slice(j, j + n).reduce((a, v) => a + v, 0); o.push({ y0: y, y1, cells: [{ x0, x1, f: f(min(j + (n >> 1), H.length - 1)) - .15, b: b(j), kind: 'sawn', col: .92 }] }); y = y1; } return o; };
const footBank = (s, l, x0, x1, z, R, row = null, step = 1.2) => { if (l > 1) return; const p = [[x0, z - .04, .3, .7]], at = x => { let d = z; if (row) for (const c of row.cells) if (c.f !== undefined && x > c.x0 - .35 && x < c.x1 + .35) d = min(d, c.f); return d; }; for (let x = x0 + .6; x < x1 - .5; x += step * (l + 1)) p.push([x, at(x) - .1, R.range(.12, .55), R.range(.5, 1.1) + (z - at(x)) * .6]); p.push([x1, z - .04, .3, .7]); s.add(drift(p, { seed: 4 }), 'salt', { tint: [1, 1, .98] }); };

parts.cliff_step = levels(l => {
  const s = new Shape(), R = rng(115), t = quarryStone(11), full = draw(R, -6, 12, LIFT, STEP, () => 2, { gone: (j, x) => j === 3 && x > .2 && x < 3.2 });
  s.add(grain(wander(lifts(l > 1 ? coarse(LIFT, STEP, () => 2, -6, 6) : full, l, { seed: 3, amp: .06 }), by(l, .12, .04, 0), 2.4, 21, x => smooth(6, 4.8, abs(x))), .6), 'stone', { tint: t });
  footBank(s, l, -6, 6, 2, R, full[0]);
  if (!l) heap(s, 'stone', t, R, [[-3.4, 0, 2.5, .7], [-2.5, 0, 2.75, .4], [2.9, 0, 2.6, .55], [3.6, 0, 2.4, .35], [2.4, heightAt(full, 2.4) - .05, -.7, .8], [-1.7, heightAt(full, -1.7) - .1, -.5, .5]]);
  return s.shade(cliffs);
});
// A corner that looks out both ways: its front (+z) runs on a cliff_step to its left, its right side (+x) one turned by -90 degrees.
parts.cliff_corner = levels(l => {
  const s = new Shape(), R = rng(131), t = quarryStone(13), a = blank(), n = LIFT.length; let y = 0;
  if (l > 1) s.add(lifts(coarse(LIFT, STEP, () => 2, -2, 2).map((r, j) => { r.cells[0].x1 = r.cells[0].f; return r; }), l), 'stone', { tint: t });
  else {
    const rows = LIFT.map((h, j) => { const f = STEP(j), o = { y0: y, y1: y + h, f }; y += h; return o; }), amp = l ? 0 : .06;
    rows.forEach((r, j) => {
      const { f, y0, y1 } = r, one = { x0: -2, x1: f, f, kind: 'pick', dir: j & 1 ? 1 : -1, bands: j & 1 ? 2 : 1, pitch: .3, col: 1 }, two = { ...one, x0: -f, x1: 2, dir: -one.dir, col: .97 }, A = blank(), B = blank();
      if (l) { sawn(A, one, y0, y1, f - .03, 0, l, R); sawn(B, two, y0, y1, f - .03, 0, l, R); } else { picked(A, one, y0, y1, f, 0, amp, R); picked(B, two, y0, y1, f, 0, amp, R); }
      const up = rows[j + 1] ? rows[j + 1].f - amp * 1.1 : -2, T = (x0, x1, z0, z1) => quad2(A, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], 1.05);
      T(-2, f, up, f); if (rows[j + 1]) T(up, f, -2, up); poly(A, [[f, y0, -2], [-2, y0, -2], [-2, y1, -2], [f, y1, -2]], .95); poly(A, [[-2, y0, -2], [-2, y0, f], [-2, y1, f], [-2, y1, -2]], .95);
      s.add(grain(A, .6), 'stone', { tint: t }); s.add(grain(put(B, { rot: [0, PI / 2, 0] }), .6), 'stone', { tint: t });
    });
    if (!l) heap(s, 'stone', t, R, [[2.3, 0, 2.2, .8], [1.5, 0, 2.6, .45], [2.7, 0, 1.2, .5], [.2, 6, .1, .7]]);
  }
  footBank(s, l, -2, 2, 2, R); if (l < 2) { const o = new Shape(); footBank(o, l, -2, 2, 2, R); s.join(o, { rot: [0, PI / 2, 0] }); }
  return s.shade(cliffs);
});
// Two and a half lifts of it, 15 m, in two great benches: what stands at the back of the quarry.
const HIGH = [1.9, 2, 2.1, 1.9, 2.3, 2.4, 2.4], BENCH = j => [4, 3.75, 3.45, 1.9, 1.6, 1.2, .1][j];
parts.cliff_big = levels(l => {
  const s = new Shape(), R = rng(147), t = quarryStone(17, { size: 3, tide: true, foot: .8 }), full = draw(R, -12, 24, HIGH, BENCH, () => 4, { cell: 4.6, bite: 1.5, gone: (j, x) => j === 6 && (x < -4 && x > -9 || x > 4.5 && x < 9) || j === 5 && x > 4.5 && x < 7, end: 1.8, pitch: .5, tall: .5 });
  s.add(grain(wander(lifts(l > 1 ? coarse(HIGH, BENCH, () => 4, -12, 12, 3) : full, l, { seed: 5, amp: .11 }), by(l, .2, .05, 0), 4.4, 23, x => smooth(12, 10, abs(x))), .45), 'stone', { tint: t });
  footBank(s, l, -12, 12, 4, R, full[0], 1.9);
  if (l < 2) heap(s, 'stone', t, R, [[-8, 0, 4.7, 1.3], [-6.9, 0, 5.2, .7], [6.2, 0, 4.8, 1.1], [7.3, 0, 5, .6], [-3.2, HIGH[0] + HIGH[1] + HIGH[2] - .15, 2.3, 1], [6.6, heightAt(full, 6.6) - .2, -1, 1.4]].slice(0, l ? 3 : 6));
  return s.shade({ rays: 40, reach: 5, dark: .3 });
});
// Where a cliff gives out: it joins at its left end (x = -5) and goes to pieces toward +x. Front and back are alike, so that
// turned round (yaw PI) it ends the other side.
parts.cliff_end = levels(l => {
  const s = new Shape(), R = rng(153), t = quarryStone(19), at = [3.2, 1.2, -.9, -2.6]; let y = 0;
  const rows = LIFT.map((h, j) => { const o = { y0: y, y1: y + h, cells: [] }; y += h; let x = -5; while (x < at[j] - .1) { const first = x === -5, w = first ? 1 : min(R.range(1.2, 2.4), at[j] - x), x1 = at[j] - x - w < .7 ? at[j] : x + w, k = first ? 0 : R.range(.1, .75), side = q => STEP(j) - (first ? 0 : q); o.cells.push({ x0: x, x1, f: side(k), b: first ? 2 : side(R.range(.1, .8)), kind: first ? 'pick' : R() < .7 ? 'torn' : 'pick', dir: 1, bands: 1, pitch: .32, col: R.range(.94, 1.08) }); x = x1; } return o; });
  if (l > 1) rows.splice(0, 4, { y0: 0, y1: 2.9, cells: [{ x0: -5, x1: 2.4, f: 1.8, b: 1.8, kind: 'sawn' }] }, { y0: 2.9, y1: 6, cells: [{ x0: -5, x1: -1.8, f: 1.4, b: 1.6, kind: 'sawn' }] });
  s.add(grain(wander(lifts(rows, l, { seed: 8, amp: .06 }), by(l, .28, .09, 0), 1.7, 31, x => smooth(-5, -3.6, x)), .6), 'stone', { tint: t });
  const fallen = [[3.4, -.2, .3, 2.4], [2.2, -.1, 2, 1.9], [2.6, -.1, -1.9, 1.7], [4.6, -.1, 1.6, 1.2], [4.7, -.1, -1.1, 1.4], [.4, -.1, 2.3, 1.2], [.3, -.1, -2.4, 1.1], [1.9, 1.3, .4, 1.5], [.1, 2.9, -.4, 1.4], [-1.8, 4.5, .3, 1.1], [3.6, -.05, 2.9, .7], [5.3, -.05, .4, .8], [1.4, -.05, 3.1, .55], [4.4, -.05, -2.4, .6], [-1.4, -.05, 2.5, .6], [5.6, -.05, 2.3, .45]];
  if (l < 2) heap(s, 'stone', t, R, fallen.slice(0, l ? 10 : 16), { cuts: l ? 4 : 7 }); else heap(s, 'stone', t, R, [[3.2, -.1, 0, 2.6], [2.6, -.1, 1.7, 1.6]], { cuts: 2 });
  if (l < 2) { const p = []; for (let k = 0; k < by(l, 9, 5); k++) { const a = PI * k / by(l, 8, 4); p.push([lerp(2, 5, sin(a)) , 2.4 * -cos(a) * -1, R.range(.1, .35), R.range(.5, 1.1)]); } s.add(drift(p, { seed: 6 }), 'salt', { tint: [1, 1, .98] }); }
  return s.shade(cliffs);
});


// A block fresh from the face: pick rows before and behind, chips off its corners, the halves of the wedge holes in its head.
function quarried(l, w, h, d, R, { slots = true, pitch = .2, amp = .035 } = {}) {
  if (l > 1) return hull([-w / 2, 0, -d / 2], [w / 2, h, d / 2], [], { hide: ['bottom'], col: .95 });
  const lo = [-w / 2, 0, -d / 2], hi = [w / 2, h, d / 2];
  if (l) return hull(lo, hi, shave(lo, hi, .04).concat([[1, 1, .2, (w / 2 + h) - .12, 1.1]]), { hide: ['bottom'] });
  const m = lifts([{ y0: 0, y1: h, cells: [{ x0: -w / 2, x1: w / 2, f: d / 2, b: d / 2, kind: 'pick', bands: 2, dir: 1, pitch, col: 1 }] }], 0, { seed: floor(R() * 99), amp });
  if (slots) for (let x = -w / 2 + .2; x < w / 2 - .1; x += .3) for (const e of [1]) { const z = e * (d / 2 + .004); poly(m, [[x - .05, h - .15, z], [x + .05, h - .15, z], [x + .05, h + .002, z], [x - .05, h + .002, z]], .14); poly(m, [[x - .05, h + .004, z], [x + .05, h + .004, z], [x + .05, h + .004, z - .06], [x - .05, h + .004, z - .06]], .14); }
  return wander(m, .05, .8, 41);
}
parts.block_cut = levels(l => { const s = new Shape(), R = rng(201), t = quarryStone(23, { size: .8, foot: .14 }); s.add(quarried(l, 2, 1.25, 1.35, R), 'stone', { tint: t }); if (!l) heap(s, 'stone', t, R, [[.85, 0, .85, .24], [.5, 0, .95, .14], [-.9, 0, .8, .18]], { cuts: 4 }); return s.shade({ reach: 1, rays: 32 }); });
parts.block_stack = levels(l => {
  const s = new Shape(), R = rng(211), t = quarryStone(25, { size: .8, foot: .16 }), add = (w, h, d, at, rot) => s.add(quarried(l, w, h, d, R, { slots: R() < .6 }), 'stone', { at, rot, tint: t });
  add(2, 1.15, 1.3, [-.65, 0, 0], [0, .06, 0]); add(1.5, 1, 1.25, [1.3, 0, -.1], [0, -.12, 0]); add(1.9, .95, 1.2, [-.15, 1.15, -.05], [0, .24, 0]); add(1.6, .85, .9, [1.75, -.04, 1.05], [.5, .5, .12]);
  if (!l) { for (const x of [-.3, .5]) s.add(pole([[x - .02, 1.12, .75, .06], [x + .04, 1.14, -.72, .055]], 5), 'bark', { tint: wood({ tone: 1.3, foot: 0 }) }); heap(s, 'stone', t, R, [[-1.1, 0, .95, .3], [.35, 0, 1.0, .2], [2.4, 0, .3, .22], [-1.9, 0, .4, .2]], { cuts: 4 }); }
  return s.shade({ reach: 1.4, rays: 32 });
});

/* ================================================================ masonry */
// A row of blocks along x, w long, h high, going back `dep` from its front at z = 0, its foot at y = 0. o: len (a block's length),
// b (how deep the joints are), chips (0..1), gone(k, x) (a block that is not there), ends (which ends are seen), top, back.
function course(m, l, R, { x0, x1, y, h, z = 0, dep = .6, len = 1.1, b = .035, chips = .3, gone = null, ends = [1, 1], top = true, back = false, bottom = false, loose = .014, off = 0, turned = null, both = false, foot = false }) {
  if (l) { const g = hull([x0, y, z - dep], [x1, y + h, z], l > 1 ? [] : shave([x0, y, z - dep], [x1, y + h, z], b * 1.4, ['top']), { hide: [...(top ? [] : ['top']), ...(back ? [] : ['back']), ...(bottom ? [] : ['bottom']), ...(ends[0] ? [] : ['left']), ...(ends[1] ? [] : ['right'])], col: .95 }); m.push(turned ? turned(g) : g); return; }
  const n = max(1, round((x1 - x0) / len)), xs = [x0]; for (let k = 1; k < n; k++) xs.push(lerp(x0, x1, (k + off + R.range(-.16, .16)) / n)); xs.push(x1);
  const not = xs.slice(1).map((x, k) => gone ? gone(k, (x + xs[k]) / 2) : false);
  for (let k = 0; k < n; k++) {
    if (not[k]) continue; const e = R.range(-loose, loose), lo = [xs[k], y, z - dep], hi = [xs[k + 1], y + h, z + e], cuts = shave(lo, hi, b, foot ? ['top', 'left', 'right'] : undefined); if (both) for (const c of shave(lo, hi, b, foot ? ['top', 'left', 'right'] : undefined)) { const q = c[3] - hi[2] - lo[2]; cuts.push([c[0], c[1], -1, q, c[4]]); } if (R() < chips) cuts.push(chip(lo, hi, R, h * .42)); if (R() < chips * .4) cuts.push(chip(lo, hi, R, h * .3));
    const left = k ? not[k - 1] : ends[0], right = k < n - 1 ? not[k + 1] : ends[1], g = hull(lo, hi, cuts, { hide: [...(top ? [] : ['top']), ...(back ? [] : ['back']), ...(bottom ? [] : ['bottom']), ...(left ? [] : ['left']), ...(right ? [] : ['right'])], col: R.range(.9, 1.07) }); m.push(turned ? turned(g) : g);
  }
}
const spin = (m, k) => k ? put(m, { rot: [0, k * PI / 2, 0] }) : m;
// A square ring of blocks: front and back run through, the flanks stand between them, as masons lay it. a, d: half its size.
function ring(l, R, { a, d = a, y, h, dep, gone = () => false, chips = .3, len = 1.1, b = .035, broken = false }) {
  const out = []; for (let k = 0; k < 4; k++) { const odd = k & 1, half = odd ? d - dep : a, z = odd ? a : d; course(out, l, R, { x0: -half, x1: half, y, h, z, dep, len, b, chips, ends: odd && !broken ? [0, 0] : [1, 1], back: broken, bottom: broken, gone: (i, x) => gone(k, x), turned: g => spin(g, k) }); } return out;
}
// A cavetto cornice along x: the hollow moulding that throws the one great shadow of a facade. Front at z = out, back at z = -dep.
const cavetto = (w, h, out, dep, l = 0) => { const p = l > 1 ? [[-dep, 0], [0, 0], [out, h], [-dep, h]] : [[-dep, 0], [.02, 0], [.06, h * .05], [.06, h * .14], [.0, h * .19], ...(l ? [[out * .3, h * .6]] : [[out * .06, h * .38], [out * .22, h * .56], [out * .52, h * .7]]), [out, h * .78], [out, h], [-dep, h]]; return put(extrude(p.map(q => [q[0], q[1]]), w), { rot: [0, -PI / 2, 0] }); };
const slab = (lo, hi, b = .03, o = {}) => hull(lo, hi, b ? [...shave(lo, hi, b), ...['left', 'right'].map(n => [SIDES[n][0], 1, 0, SIDES[n][0] * (n === 'left' ? lo[0] : hi[0]) + hi[1] - b, 1.06])] : [], o);
// (split cuts what a colour of its own cannot follow, so it goes without)
const cutUp = (m, size) => split({ ...m, c: undefined }, size);
const addAll = (s, list, layer, o) => { for (const m of list) s.add(m, layer, o); };

// A leaf of stone w x h, t thick, its foot at y = 0 and its middle at z = 0: a sunk panel, a gold sun, and the seal nobody broke.
function leaf(s, l, w, h, t, { seal = true, tint = white('marble', { foot: .2, seed: 31 }), both = true, r = w * .235 } = {}) {
  const f = w * .1, y1 = h * .63;
  s.add(hull([-w / 2, 0, -t / 2], [w / 2, h, t / 2 - .035], l ? [] : shave([-w / 2, 0, -t / 2], [w / 2, h, t / 2 - .035], .02), {}), 'marble', { tint: (...a) => mul(tint(...a), .86) });
  if (l > 1) { s.add(put(sun(r, { l }), { at: [0, y1, t / 2 - .03] }), 'gold', { tint: gold(2) }); return; }
  for (const [a, b, c, d] of [[-w / 2, -w / 2 + f, 0, h], [w / 2 - f, w / 2, 0, h], [-w / 2 + f, w / 2 - f, h - f, h], [-w / 2 + f, w / 2 - f, 0, f * 1.5]]) s.add(hull([a, c, t / 2 - .06], [b, d, t / 2], l ? [] : shave([a, c, 0], [b, d, t / 2], .014), { hide: ['back'] }), 'marble', { tint });
  s.add(put(sun(r, { l, long: .55, deep: .055 }), { at: [0, y1, t / 2 - .034] }), 'gold', { tint: gold(2) });
  s.add(hull([-w / 2 + f * 1.3, h * .2, 0], [w / 2 - f * 1.3, h * .32, t / 2 - .012], [], { hide: ['back'] }), 'glyph', { tint });
  if (both) s.add(put(sun(r * .8, { l: 1, rays: 9, deep: .04 }), { at: [0, y1, -t / 2 - .001], rot: [0, PI, 0] }), 'gold', { tint: mul([.8, .75, .7], 1) });
  if (seal && !l) { const y = h * .42; s.add(tube([[-w * .4, y + .03, t / 2 + .01, .013], [-w * .15, y - .03, t / 2 + .018, .013], [0, y - .045, t / 2 + .02, .013], [w * .2, y - .02, t / 2 + .018, .013], [w * .4, y + .035, t / 2 + .01, .013]], 4), 'straw', { tint: rope }); s.add(put(cylinderish(.07, .03, 9), { at: [0, y - .05, t / 2 + .012], rot: [PI / 2, 0, 0] }), 'earth', { tint: [1.5, 1, .8] }); s.add(tube([[.02, y - .09, t / 2 + .02, .011], [.04, y - .24, t / 2 + .03, .008]], 4), 'straw', { tint: rope }); }
}
const cylinderish = (r, h, seg) => lathe([[r, 0], [r * .92, h], [0, h * 1.15]], seg, { hard: 30 });
// (for b.door: it stands in tomb_house's doorway, and sinks or rises in it)
parts.tomb_door = levels(l => { const s = new Shape(); leaf(s, l, 1.6, 2.5, .24, { both: true }); return s.shade({ reach: .5, rays: 32, dark: .4 }); });

// The doorway of a tomb that is shut for good: jambs that lean together, a lintel, the hollow cornice with the sun on it.
function portal(s, l, R, { w = 1.6, h = 2.6, jamb = .7, deep = 1.6, z = 0, lintel = .5, cap = .5, tint }) {
  const W = w / 2 + jamb, T = h + lintel, out = [];
  for (const e of [-1, 1]) { const H = l ? [h] : [h * .36, h * .33, h * .31]; let y = 0; H.forEach((q, k) => { const a = e < 0 ? -W : w / 2, b = e < 0 ? -w / 2 : W, lo = [a, y, z - deep], hi = [b, y + q, z]; out.push(hull(lo, hi, l ? [] : [...shave(lo, hi, .03), ...(k === 1 && e > 0 ? [chip(lo, hi, R, .2)] : [])], { hide: ['back', 'bottom', 'top'], col: R.range(.94, 1.05) })); y += q; }); }
  { const lo = [-W, h, z - deep], hi = [W, T, z + .03]; out.push(hull(lo, hi, l ? [] : [...shave(lo, hi, .03), [-.8, -.7, .6, .8 * W - .7 * h + .6 * (z + .03) - .17, 1.12]], { hide: ['back', 'top'] })); }
  addAll(s, out, 'marble', { tint });
  s.add(put(cavetto(W * 2 + .02, cap, .34, deep, l), { at: [0, T, z] }), 'marble', { tint });
  s.add(put(sun(lintel * .55, { l: max(l, 1), rays: 11, long: .5, deep: .1 }), { at: [0, h + lintel * .55, z + .03] }), 'gold', { tint: gold(4) });
  const d = new Shape(); leaf(d, l, w, h, .24, { tint }); s.join(d, { at: [0, 0, z - .42] });
}

parts.stepped_tomb_a = levels(l => {
  const s = new Shape(), R = rng(307), t = white('marble', { seed: 41, foot: .55, tide: true, rain: .7 }), H = .85, z0 = -.35, core = white('stone', { seed: 5, foot: 0, tone: [.6, .58, .55] });
  const lost = (i, k, x) => { const e = [0, 0, .1, .12, .3, .45, .62][i]; return k === 0 && x > 4.5 - .5 * i - 1.9 * e * 2 && i > 2 || k === 1 && x < -(4.5 - .5 * i) + 1.7 * e * 2 && i > 2 || i === 6 && k === 2 && x < -.2; };
  for (let i = 0; i < 7; i++) {
    const a = 4.5 - .5 * i, y = i * H, dep = .85, q = l > 1 ? [hull([-a, y, -a], [a, y + H, a], [], { hide: ['bottom'], col: .94 })] : ring(l, R, { a, y, h: H, dep, len: 1.25, chips: .34, broken: !l && i > 1, gone: (k, x) => !l && lost(i, k, x) });
    addAll(s, q, 'marble', { at: [0, 0, z0], tint: t }); if (!l) s.add(hull([-(a - dep) - .02, y, -(a - dep) - .02], [a - dep + .02, y + H - .06, a - dep + .02], [], { hide: ['bottom'] }), 'stone', { at: [0, 0, z0], tint: core });
    if (l === 1) s.add(hull([-(a - dep), y + H - .3, -(a - dep)], [a - dep, y + H, a - dep], [], { hide: ['bottom'] }), 'marble', { at: [0, 0, z0], tint: t });
  }
  // on its head the sun once stood upright; it still does, a little turned
  s.add(slab([-.7, 0, -.4], [.7, .3, .4], l ? 0 : .04), 'marble', { at: [-.1, H * 7 - .02, z0], rot: [0, .06, 0], tint: t });
  s.add(put(lathe(l > 1 ? [[0, -.12], [.55, 0], [0, .12]] : [[0, -.13], [.44, -.13], [.55, -.09], [.55, .09], [.44, .13], [.4, .09], [0, .15]], by(l, 24, 12, 6), { hard: 30 }), { rot: [PI / 2, 0, 0] }), 'gold', { at: [-.1, H * 7 + .72, z0], rot: [.05, .1, .06], tint: gold(7) });
  const p = new Shape(); portal(p, l, R, { w: 1.7, h: 2.6, deep: 2.2, tint: t }); s.join(p, { at: [0, .3, z0 + 4.85] });
  s.add(slab([-1.9, 0, 0], [1.9, .3, 1.2], l ? 0 : .04), 'marble', { at: [0, 0, z0 + 4.1], tint: t }); if (l < 2) s.add(slab([-1.35, 0, 0], [1.35, .15, .4], l ? 0 : .03), 'marble', { at: [0, 0, z0 + 5.28], tint: t });
  if (l < 2) bank(s, 9, 9, .55, .9, R, { z: z0, n: by(l, 5, 2) });
  if (!l) heap(s, 'marble', t, R, [[5.0, 0, 3.4, .62], [4.6, 0, 4.5, .5], [5.3, 0, 2.4, .35], [3.5, 0, 4.8, .4], [3.1, .8, 3.7, .4], [-4.9, 0, -3.2, .45]]);
  return s.shade({ reach: 2, rays: 40, dark: .27 });
});

// Steep as those of Meroe: twenty-three courses at seventy degrees, a chapel with two leaning towers before it.
parts.stepped_tomb_b = levels(l => {
  const s = new Shape(), R = rng(331), t = white('marble', { seed: 43, foot: .6, tide: true, rain: .75, size: 1.3 }), N = 23, H = .47, z0 = -1.25, A = 3.3, step = .123, core = white('stone', { seed: 5, foot: 0, tone: [.55, .53, .5] });
  const lost = (i, k, x) => { const a = A - i * step; return i > 13 && i < 21 && (k === 0 && x > a - (i - 12) * .16 || k === 1 && x < -a + (i - 12) * .2); };
  if (l < 2) for (let i = 0; i < N; i += l + 1) { const a = A - i * step, h = H * (l + 1); addAll(s, ring(l, R, { a, y: i * H, h, dep: .5, len: 1.15, chips: i % 3 ? .12 : .3, b: .028, broken: !l && i > 12 && i < 22, gone: (k, x) => !l && lost(i, k, x) }), 'marble', { at: [0, 0, z0], tint: t }); if (!l && i > 12) s.add(hull([-(a - .45), i * H, -(a - .45)], [a - .45, i * H + H - .04, a - .45], [], { hide: ['bottom'] }), 'stone', { at: [0, 0, z0], tint: core }); }
  else s.add(cutUp(warp(hull([-1, 0, -1], [1, N * H, 1], [], { hide: ['bottom'] }), (x, y, z) => { const a = y > 1 ? A - N * step : A; return [x * a, y, z * a]; }, 20), 5), 'marble', { at: [0, 0, z0], tint: (...q) => mul(t(...q), .88) });
  const a = A - N * step + .06; s.add(slab([-a - .06, 0, -a - .06], [a + .06, .16, a + .06], l ? 0 : .03), 'marble', { at: [0, N * H, z0], tint: t }); s.add(lathe([[a * 1.3, 0], [0, 1.02]], 4, { hard: 10 }), 'gold', { at: [0, N * H + .16, z0], rot: [0, PI / 4, 0], tint: gold(9) });
  // the chapel
  const Z = z0 + A, c = new Shape(), out = [];
  for (const e of [-1, 1]) { const w = 1.15, n = by(l, 6, 2, 1), hh = 3.9 / n; for (let k = 0; k < n; k++) { const q = (k + .5) * hh * .055, lo = [e < 0 ? -.85 - w + q : .85, k * hh, .2 + q * .4], hi = [e < 0 ? -.85 : .85 + w - q, (k + 1) * hh, 2.5 - q], b = l ? [] : [...shave(lo, hi, .03), ...(R() < .5 ? [chip(lo, hi, R, .2)] : [])]; out.push(hull(lo, hi, b, { hide: ['bottom', ...(k < n - 1 ? ['top'] : [])], col: R.range(.92, 1.06) })); } if (l < 2) c.add(put(cavetto(w - .1, .34, .2, 1.3, l), { at: [e * (.85 + w / 2 - .1), 3.9, 2.28] }), 'marble', { tint: t }); }
  out.push(hull([-1.9, 0, -.6], [1.9, 2.9, 1.2], [], { hide: ['bottom'] }), hull([-.86, 2.35, .4], [.86, 3, 2.3], l ? [] : shave([-.86, 2.35, .4], [.86, 3, 2.3], .03, ['top', 'bottom']))); addAll(c, out, 'marble', { tint: t });
  const d = new Shape(); leaf(d, l, 1.7, 2.36, .24, { tint: t }); c.join(d, { at: [0, 0, 1.75] }); if (l < 2) c.add(put(sun(.24, { l: 1, rays: 9, deep: .07 }), { at: [0, 2.68, 2.3] }), 'gold', { tint: gold(3) });
  s.join(c, { at: [0, 0, Z] });
  if (l < 2) bank(s, 6.7, 6.7, .5, .8, R, { z: z0, n: by(l, 4, 2) });
  if (!l) heap(s, 'marble', t, R, [[3.5, 0, .9, .55], [3.8, 0, -.2, .4], [2.7, 0, 2.9, .5], [3.3, 0, 2.1, .3], [-3.6, 0, -2, .4]]);
  return s.shade({ reach: 2, rays: 40, dark: .27 });
});


/* ================================================================ smaller tombs, and what is in them */
// A wall of blocks from x0 to x1, t thick, seen from both sides, middle at z = 0. holes: [x0, x1, y0, y1] left open (the blocks
// end there). chips and loose as in course().
function wall(l, R, { x0, x1, y0 = 0, rows, t, holes = [], len = 1.05, chips = .25, b = .028, top = false, ends = [1, 1], gone = () => false, both = true }) {
  const out = []; let y = y0;
  rows.forEach((h, j) => { let from = x0, first = true; const cut = holes.filter(q => q[2] < y + h - .02 && q[3] > y + .02).sort((p, q) => p[0] - q[0]);
    for (const q of [...cut, null]) { const to = q ? q[0] : x1; if (to - from > .05) { const over = holes.some(v => v[3] <= y + .02 && v[3] > y - .1 && v[0] < to && v[1] > from); course(out, l, R, { x0: from, x1: to, y, h, z: t / 2, dep: t, len, b, chips, both, foot: y < .05, back: true, bottom: over, off: j & 1 ? .25 : 0, top: top && j === rows.length - 1 || holes.some(v => v[2] > y && v[2] <= y + h + .05 && v[0] < to && v[1] > from), ends: [first ? ends[0] : 1, q ? 1 : ends[1]], gone: (k, x) => gone(j, x) }); } if (q) from = q[1]; first = false; }
    y += h; });
  return out;
}
// The chest of a sun king: plinth, a die with a band of signs, a lid with the disc on it pushed aside; nothing within but black.
function chest(s, l, R, { w = 1.3, h = .95, d = 2.7, shove = [.3, .12], tint, lean = -.1, sunny = true } = {}) {
  const t = .14, H = h - .14, B = (lo, hi, b = .025, o = {}) => hull(lo, hi, l ? [] : [...shave(lo, hi, b), ...(R() < .5 ? [chip(lo, hi, R, .09)] : [])], o);
  s.add(hull([-w / 2 - .1, 0, -d / 2 - .1], [w / 2 + .1, .16, d / 2 + .1], l ? [] : [[1, 1, 0, w / 2 + .1 + .16 - .04], [-1, 1, 0, w / 2 + .1 + .16 - .04], [0, 1, 1, d / 2 + .1 + .16 - .04], [0, 1, -1, d / 2 + .1 + .16 - .04], [1, .8, 1, w / 2 + d / 2 + .18]], { hide: ['bottom'] }), 'marble', { tint });
  if (l > 1) s.add(hull([-w / 2, .16, -d / 2], [w / 2, h, d / 2], [], { hide: ['bottom', 'top'] }), 'marble', { tint });
  else {
    for (const e of [-1, 1]) { s.add(put(B([-d / 2, .16, -t], [d / 2, h, 0], .02, { hide: ['bottom'] }), { rot: [0, e * PI / 2, 0], at: [e * w / 2, 0, 0] }), 'marble', { tint }); s.add(put(B([-w / 2 + t, .16, -t], [w / 2 - t, h, 0], .02, { hide: ['bottom', 'left', 'right'] }), { rot: [0, e > 0 ? 0 : PI, 0], at: [0, 0, e * d / 2] }), 'marble', { tint }); }
    // a band of signs let into its sides, between two fillets
    for (const [len2, at, yaw] of [[d - .24, w / 2, PI / 2], [d - .24, w / 2, -PI / 2], [w - .24, d / 2, 0], [w - .24, d / 2, PI]]) { const m = new Shape(), y0 = .34, y1 = h - .16; m.add(hull([-len2 / 2, y0, 0], [len2 / 2, y1, .012], [], { hide: ['back', 'bottom'] }), 'glyph', { tint }); if (!l) for (const y of [y0 - .05, y1]) m.add(hull([-len2 / 2 - .03, y, 0], [len2 / 2 + .03, y + .05, .04], [[0, 1, 1, y + .05 + .04 - .015]], { hide: ['back'] }), 'marble', { tint }); s.join(m, { rot: [0, yaw, 0], at: [sin(yaw) * at, 0, cos(yaw) * at] }); }
  }
  s.add(poly(blank(), [[-w / 2 + t, .42, d / 2 - t], [w / 2 - t, .42, d / 2 - t], [w / 2 - t, .42, -d / 2 + t], [-w / 2 + t, .42, -d / 2 + t]], 1), 'marble', { tint: INK });
  if (l < 2) for (const [a, b] of [[[-w / 2 + t, d / 2 - t], [w / 2 - t, d / 2 - t]], [[w / 2 - t, d / 2 - t], [w / 2 - t, -d / 2 + t]], [[w / 2 - t, -d / 2 + t], [-w / 2 + t, -d / 2 + t]], [[-w / 2 + t, -d / 2 + t], [-w / 2 + t, d / 2 - t]]]) s.add(poly(blank(), [[b[0], .42, b[1]], [a[0], .42, a[1]], [a[0], h - .03, a[1]], [b[0], h - .03, b[1]]].reverse(), 1), 'marble', { tint: (x, y, z) => mul([.5, .48, .44], smooth(.4, h * 1.1, y) ** 2 + .03) });
  // the lid, slid and tipped
  const L = new Shape(), lw = w + .16, ld = d + .16, th = .2;
  L.add(hull([-lw / 2, 0, -ld / 2], [lw / 2, th, ld / 2], [[.32, 1, 0, lw * .16 + th * .62], [-.32, 1, 0, lw * .16 + th * .62], ...(l ? [] : [[1, .1, 1, lw / 2 + ld / 2 - .16, 1.12], [-1, -.3, -.6, lw / 2 + ld * .3 - .12, 1.12]])]), 'marble', { tint });
  if (sunny && l < 2) L.add(put(sun(lw * .25, { l: max(l, 0), long: .6, deep: .06 }), { rot: [-PI / 2, 0, 0], at: [0, th - .012, -ld * .22] }), 'gold', { tint: gold(5) }); else if (sunny) L.add(put(sun(lw * .3, { l }), { rot: [-PI / 2, 0, 0], at: [0, th, -ld * .22] }), 'gold', { tint: gold(5) });
  s.join(L, { at: [shove[0], h + .015 - lean * -.0 + abs(sin(lean)) * .05, shove[1]], rot: [0, .13, lean] });
}
parts.sarcophagus_sun = levels(l => { const s = new Shape(), R = rng(401), t = white('marble', { seed: 47, foot: .22, size: .6 }); chest(s, l, R, { tint: t, shove: [.36, .16], lean: -.11 }); if (!l) heap(s, 'marble', t, R, [[.9, 0, 1.2, .2], [.75, 0, 1.45, .12]], { cuts: 4 }); if (l < 2) bank(s, 1.5, 2.9, .16, .32, R, { n: by(l, 3, 1) }); return s.shade({ reach: .9, rays: 48, dark: .25 }); });

// A house for one of them: a barrel vault on walls of blocks, 1.5 m of open door toward +z, a round eye in the end wall where
// the sun looks in. Lamp: on the rim of the coffin at [.6, 1, -.6]; it lights the vault.
const HOUSE = { w: 5.2, d: 6.6, t: .5, y: 2.75, rise: 1.75 };
parts.tomb_house = levels(l => {
  const s = new Shape(), R = rng(421), { w, d, t, y, rise } = HOUSE, T = white('marble', { seed: 51, foot: .55, rain: .7 }), I = white('marble', { seed: 52, foot: .4, rain: .3, dust: 0, tone: [.92, .9, .86] }), ROWS = l ? [y] : [.62, .56, .54, .52, .51];
  addAll(s, wall(l, R, { x0: -w / 2, x1: w / 2, rows: l ? [2.45, y - 2.45] : [.66, .62, .6, .57, .3], t, holes: [[-.76, .76, 0, 2.45]] }), 'marble', { at: [0, 0, d / 2 - t / 2], tint: T });
  addAll(s, wall(l, R, { x0: -w / 2, x1: w / 2, rows: ROWS, t }), 'marble', { at: [0, 0, -d / 2 + t / 2], tint: T });
  for (const e of [-1, 1]) addAll(s, wall(l, R, { x0: -d / 2 + t, x1: d / 2 - t, rows: ROWS, t, ends: [0, 0], gone: (j, x) => !l && e > 0 && j === 4 && x < -1.2 }), 'marble', { at: [e * (w / 2 - t / 2), 0, 0], rot: [0, e * PI / 2, 0], tint: T });
  // eaves, gables, the vault in rings of stone
  if (l < 2) for (const e of [-1, 1]) s.add(put(cavetto(d + .3, .26, .2, t, l), { rot: [0, e * PI / 2, 0], at: [e * (w / 2 - .01), y, 0] }), 'marble', { tint: T });
  const Y = y + (l > 1 ? 0 : .22), arc = (rx, ry, n) => Array.from({ length: n + 1 }, (_, k) => { const a = k / n * PI; return [cos(a) * rx, sin(a) * ry]; }), n = by(l, 14, 9, 5), rings = by(l, 6, 1, 1), hole = [];
  for (const e of [-1, 1]) {
    const z = e * (d / 2 - t / 2), eye = e < 0 && l < 2 ? [Array.from({ length: by(l, 14, 8) }, (_, k, q) => { const a = -k / by(l, 14, 8) * TAU; return [cos(a) * .36, .72 + sin(a) * .36]; })] : [];
    s.add(extrude([...arc(w / 2 - .02, rise + .06, n)], t, { holes: eye }), 'marble', { at: [0, Y, z], tint: (...q) => mul(T(...q), .97) });
    if (l < 2) for (let k = 0; k < n; k++) { const a = (k + .06) / n * PI, b = (k + .94) / n * PI, r0 = [w / 2 - .42, rise - .32], r1 = [w / 2 + .1, rise + .2], P = (g, r, zz) => [cos(g) * r[0], Y + sin(g) * r[1], zz], z0 = z + e * t / 2, z1 = z0 + e * (.1 + (l ? 0 : R() * .03)), m = blank(), F = [P(a, r0, z1), P(a, r1, z1), P(b, r1, z1), P(b, r0, z1)], G = [P(a, r0, z0), P(a, r1, z0), P(b, r1, z0), P(b, r0, z0)], f = q => e > 0 ? q : q.slice().reverse(); poly(m, f(F), 1.03); for (let j = 0; j < 4; j++) { const h = (j + 1) % 4; poly(m, f([G[j], G[h], F[h], F[j]]), 1); } poly(m, f(G).reverse(), .9); s.add(m, 'marble', { tint: T }); }
  }
  const zs = d + .08;
  for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) {
    const z0 = -zs / 2 + zs * k / rings + (l ? 0 : .012), z1 = -zs / 2 + zs * (k + 1) / rings - (l ? 0 : .012), q = l ? 0 : R() * .05, a = i / n * PI, b = (i + 1) / n * PI, O = (g, z) => [cos(g) * (w / 2 + q), Y + sin(g) * (rise + .1 + q), z], m = blank(); poly(m, [O(a, z1), O(a, z0), O(b, z0), O(b, z1)], l ? 1 : R.range(.93, 1.06));
    if (!l) for (const [z, f] of [[z1, 1], [z0, -1]]) { const L = g => [cos(g) * (w / 2 - .1), Y + sin(g) * rise, z], p = [O(a, z), O(b, z), L(b), L(a)]; poly(m, f > 0 ? p : p.reverse(), .8); }
    if (!l) for (const [g, f] of [[a, 1], [b, -1]]) { const L = z => [cos(g) * (w / 2 - .06), Y + sin(g) * (rise + .04), z], p = [O(g, z1), L(z1), L(z0), O(g, z0)]; poly(m, f > 0 ? p : p.reverse(), .8); }
    s.add(m, 'marble', { tint: T });
  }
  if (l < 2) { const m = blank(), nz = by(l, 4, 1), W2 = w / 2 - t; for (let i = 0; i < n; i++) for (let k = 0; k < nz; k++) { const a = i / n * PI, b = (i + 1) / n * PI, z0 = -d / 2 + t - .06 + (d - 2 * t + .12) * k / nz, z1 = z0 + (d - 2 * t + .12) / nz, O = (g, z) => [cos(g) * W2, Y - .02 + sin(g) * (rise - .3), z]; poly(m, [O(b, z1), O(b, z0), O(a, z0), O(a, z1)], 1); } s.add(m, 'marble', { tint: I }); for (const e of [-1, 1]) s.add(hull([-(w / 2) + .1, y - .02, e > 0 ? d / 2 - t - .001 : -d / 2 + .1], [w / 2 - .1, Y + .02, e > 0 ? d / 2 - .1 : -d / 2 + t + .001]), 'marble', { tint: I }); for (const e of [-1, 1]) s.add(poly(blank(), [[e * W2, y - .02, d / 2 - t], [e * W2, y - .02, -d / 2 + t], [e * W2, Y, -d / 2 + t], [e * W2, Y, d / 2 - t]][e > 0 ? 'slice' : 'reverse'](), 1), 'marble', { tint: I }); }
  // the door's own frame, a step, and the sun over it
  if (l < 2) { for (const e of [-1, 1]) s.add(hull([e < 0 ? -1.02 : .76, 0, 0], [e < 0 ? -.76 : 1.02, 2.45, .14], l ? [] : [[-1, 0, 1, e < 0 ? 1.02 + .14 - .04 : -.76 + .14 - .04], [1, 0, 1, e < 0 ? -.76 + .14 - .04 : 1.02 + .14 - .04]], { hide: ['back', 'bottom'] }), 'marble', { at: [0, 0, d / 2 - .001], tint: T }); s.add(hull([-1.12, 2.45, 0], [1.12, 2.75, .18], l ? [] : [[0, -1, 1, -2.45 + .18 - .04], [1, 1, .4, 1.12 + 2.75 + .07 - .1, 1.12]], { hide: ['back'] }), 'marble', { at: [0, 0, d / 2 - .001], tint: T }); }
  s.add(put(sun(.55, { l, long: .8, deep: .12 }), { at: [0, Y + .78, d / 2 + .0] }), 'gold', { tint: gold(6) });
  s.add(slab([-1.25, 0, d / 2 - .02], [1.25, .12, d / 2 + .62], l ? 0 : .03), 'marble', { tint: T });
  s.add(poly(blank(), [[-w / 2 + t - .04, .03, d / 2], [w / 2 - t + .04, .03, d / 2], [w / 2 - t + .04, .03, -d / 2 + t - .04], [-w / 2 + t - .04, .03, -d / 2 + t - .04]], 1), 'marble', { tint: mul(BASE.marble, .8) });
  if (l < 2) { const c = new Shape(); chest(c, l, rng(9), { w: 1.15, h: .92, d: 2.4, tint: I, shove: [-.42, .1], lean: .16 }); s.join(c, { at: [.1, .03, -1.05], rot: [0, .06, 0] }); }
  if (!l) { s.add(drift([[-2.08, 2.7, .3, .5], [-2.08, 1.2, .42, 1.1], [-2.08, -.6, .2, .6], [-2.08, -2.7, .34, .7]].reverse(), { seed: 3 }), 'salt', { tint: [.95, .95, .95] }); s.add(drift([[2.08, 2.7, .4, .8], [2.08, 1.6, .2, .5], [2.08, .2, .05, .3]], { seed: 3 }), 'salt', { tint: [.95, .95, .95] }); heap(s, 'marble', I, R, [[-1.6, 0, 1.4, .22], [1.7, 0, .8, .3], [1.85, 0, 1.2, .18]], { cuts: 4 }); }
  if (l < 2) bank(s, w, d, .5, .75, R, { n: by(l, 4, 2) });
  return s.shade({ reach: 2.2, rays: 48, dark: .24 });
});

/* ---------- needles ---------- */
// A four-sided shaft from half-width a at y0 to b at y1, in drums so that it can carry stains; its arrises shaved and bitten.
function shaft(l, R, a, b, y0, y1, { n = by(l, 6, 2, 1), bites = .7, fresh = null } = {}) {
  const m = [], slope = (a - b) / (y1 - y0), g = hypot(1, slope), W = y => a - slope * (y - y0);
  for (let k = 0; k < n; k++) {
    const u = lerp(y0, y1, k / n), v = lerp(y0, y1, (k + 1) / n), cuts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => [x, slope, z, a + slope * y0, 1]);
    if (l < 2) for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) cuts.push([x, slope * 2, z, 2 * (a + slope * y0) - a * .1, 1.08]);
    if (!l) for (let q = 0; q < 2; q++) if (R() < bites) { const x = R() < .5 ? 1 : -1, z = R() < .5 ? 1 : -1, y = R.range(u, v), e = R.range(-.8, .8), w = W(y); cuts.push([x, e, z, w * 2 + e * y - a * R.range(.16, .34), 1.12]); }
    m.push(hull([-a, u, -a], [a, v, a], cuts, { fresh, hide: ['bottom', 'top'] }));
  }
  return m;
}
const needleFoot = (s, l, R, t, w = .95) => { let y = 0; for (const [a, h] of [[w + .5, .34], [w + .2, .32], [w, .74], [w + .1, .2]].slice(0, l > 1 ? 3 : 4)) { s.add(slab([-a, y, -a], [a, y + h, a], l ? 0 : .04, { hide: ['bottom'] }), 'marble', { tint: t }); y += h; } return y; };
parts.obelisk_sun = levels(l => {
  const s = new Shape(), R = rng(451), t = white('marble', { seed: 61, foot: .55, tide: true, rain: .7 }), g = white('glyph', { seed: 61, foot: 0, tide: true, rain: .75 }), y = needleFoot(s, l, R, t);
  const raw = blank(); addAll(s, shaft(l, R, .7, .5, y, 9.6, { fresh: raw }), 'glyph', { tint: g }); s.add(raw, 'marble', { tint: t }); s.add(slab([-.56, 9.58, -.56], [.56, 9.7, .56], l ? 0 : .03), 'marble', { tint: t });
  s.add(lathe(l > 1 ? [[.76, 0], [0, 1.32]] : [[.76, 0], [.7, .12], [0, 1.32]], 4, { hard: 10 }), 'gold', { at: [0, 9.7, 0], rot: [0, PI / 4, 0], tint: gold(11) });
  if (l < 2) for (let k = 0; k < 4; k++) s.add(put(sun(.24, { l: max(1, l), rays: 11, deep: .05 }), { at: [0, 1.0, .952], rot: [0, 0, 0] }), 'gold', { rot: [0, k * PI / 2, 0], tint: gold(8) });
  if (l < 2) bank(s, 2.9, 2.9, .4, .6, R, { n: by(l, 3, 1) }); if (!l) heap(s, 'marble', t, R, [[1.7, 0, 1.1, .35], [1.3, 0, 1.8, .2]]);
  return s.shade({ reach: 1.6, rays: 40, dark: .3 });
});
// The same, thrown down: its stump on the foot, the shaft in two, the gold end furthest off (toward +x). It lies along x.
parts.obelisk_fallen = levels(l => {
  const s = new Shape(), R = rng(457), t = white('marble', { seed: 63, foot: .4, rain: .5 }), g = white('glyph', { seed: 63, foot: 0, rain: .6, dust: .2 }), f = new Shape();
  const y = needleFoot(f, l, R, t), broke = ([list, raw]) => { addAll(f, list, 'glyph', { tint: g }); f.add(raw, 'marble', { tint: white('marble', { seed: 63, foot: 0 }) }); };
  const snap = (a, b, y0, y1, seed, lowEnd, highEnd) => { const r = rng(seed), sl = (a - b) / (y1 - y0), side = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => [x, sl, z, a + sl * y0, 1]), ed = l ? [] : [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [x, sl * 2, z, 2 * (a + sl * y0) - a * .1, 1.08]), n = by(l, 3, 1, 1), br = by(l, 4, 2, 1), out = [], raw = blank(); for (let k = 0; k < n; k++) { const u = lerp(y0, y1, k / n), v = lerp(y0, y1, (k + 1) / n), c = [...side, ...ed]; if (!l && r() < .8) { const x = r() < .5 ? 1 : -1, z = r() < .5 ? 1 : -1, q = r.range(-.6, .6), yy = (u + v) / 2; c.push([x, q, z, 2 * (a - sl * (yy - y0)) + q * yy - a * .3, 1.12]); } for (let j = 0; j < br; j++) { const h = j * TAU / br + r(), nx = cos(h) * r.range(.3, .7), nz = sin(h) * r.range(.3, .7); if (lowEnd && !k) c.push([nx, -1, nz, -u - .1 + r() * .1, 1.14]); if (highEnd && k === n - 1) c.push([nx, 1, nz, v - .1 + r() * .1, 1.14]); } out.push(hull([-a, u, -a], [a, v, a], c, { fresh: raw, hide: [k ? 'bottom' : '', k < n - 1 ? 'top' : ''] })); } return [out, raw]; };
  broke(snap(.7, .655, y, y + 1.5, 3, false, true)); s.join(f, { at: [-4.4, 0, 0], rot: [0, .12, 0] });
  const lie = ([list, raw], len, at, rot, tip) => { const o = new Shape(); addAll(o, list, 'glyph', { tint: g }); o.add(raw, 'marble', { tint: white('marble', { seed: 64, foot: 0 }) }); if (tip) { o.add(slab([-.56, len, -.56], [.56, len + .12, .56], l ? 0 : .03), 'marble', { tint: t }); o.add(lathe([[.76, 0], [0, 1.32]], 4, { hard: 10 }), 'gold', { at: [0, len + .12, 0], rot: [0, PI / 4, 0], tint: gold(11) }); } const q = new Shape(); q.join(o, { rot: [0, 0, -PI / 2] }); s.join(q, { at, rot }); };
  lie(snap(.65, .59, 0, 2.9, 5, true, true), 0, [-2.2, .6, .35], [.1, -.16, -.035]); lie(snap(.58, .5, 0, 3.5, 7, true, false), 3.5, [1.3, .5, -.1], [-.22, .14, -.02], true);
  if (l < 2) { for (const [x, z, w, d] of [[-4.4, 0, 2.9, 2.9], [-.8, .1, 2.6, 1.3], [3.2, -.4, 3.6, 1.1]]) bank(s, w, d, .3, .55, R, { x, z, n: by(l, 2, 1) }); }
  if (!l) heap(s, 'marble', t, R, [[-2.6, 0, 1.3, .5], [-2.3, 0, -.7, .4], [.9, 0, .9, .45], [1.0, 0, -.9, .35], [-3, 0, .7, .3], [.6, 0, 1.4, .2]]);
  return s.shade({ reach: 1.4, rays: 40, dark: .3 });
});


/* ================================================================ sculpture */
// A figure is meshed and shaded once, fine; the three levels are thinned from that.
const FINE = new Map(), fine = (key, make) => { if (!FINE.has(key)) FINE.set(key, make()); return FINE.get(key); };
// A head one metre high, chin at y = 0, looking to +z, its eyes shut: the face every king of the city was given. worn 0..1:
// how much the salt has taken of it.
function head({ worn = 0, cap = true } = {}) {
  const skull = S.blend(.07, S.ellipsoid([.335, .42, .4], [0, .6, -.08]), S.ellipsoid([.27, .4, .3], [0, .42, .1]), S.ellipsoid([.12, .1, .12], [0, .09, .27]), S.mirror(S.limb([.2, .28, .04], [.02, .09, .26], .1, .08)), S.mirror(S.ellipsoid([.1, .1, .09], [.155, .37, .27])));
  if (worn > .85) return S.blend(.05, skull, S.ellipsoid([.05, .15, .06], [0, .43, .36]), S.mirror(S.ellipsoid([.05, .13, .08], [.33, .44, -.04])));
  const eyes = S.carve(.05, skull, S.mirror(S.ellipsoid([.105, .06, .075], [.135, .505, .4])));
  const f = S.blend(.028, eyes, S.mirror(S.limb([.03, .585, .375], [.215, .572, .27], .032, .02)), S.limb([0, .59, .365], [0, .365, .465], .026, .042), S.mirror(S.ellipsoid([.03, .028, .04], [.04, .35, .425])), S.ellipsoid([.098, .03, .05], [0, .247, .372]), S.ellipsoid([.08, .034, .052], [0, .198, .366]), S.mirror(S.ellipsoid([.045, .12, .075], [.335, .45, -.03])));
  const lids = S.mirror(S.ellipsoid([.082, .044, .05], [.135, .5, .315])), slit = S.mirror((x, y, z) => { const a = (x - .135) / .085; return abs(a) > 1.1 ? .05 : max(hypot((y - .478 - a * a * .02) , (z - .355 + a * a * .02)) - .012, abs(x - .135) - .08); }), mouth = (x, y, z) => max(hypot(y - .224 + .012 * cos(x * 30), z - .425) - .011, abs(x) - .1);
  const g = S.carve(.012, S.blend(.018, f, lids), slit, mouth); if (!cap) return g;
  const band = (x, y, z) => max(skull(x, y, z) - .035, .7 - .1 * z - y + (z < 0 ? 0 : 0), y - .78 + .1 * z), dome = (x, y, z) => max(skull(x, y, z) - .018, .72 - .1 * z - y);
  return S.union(g, band, dome);
}
// The rays that stood behind their heads: a ring and thirteen blades in the plane z = 0, round (0, 0). from: where the lowest are (radians).
function halo(r, long, { rays = 13, t = .05, from = .35, gone = [], short = [], l = 0 } = {}) {
  const m = blank(), top = TAU - from, n = by(l, 20, 10, 6), P = (a, q, z) => [sin(a + PI) * q, cos(a + PI) * q, z];
  for (let k = 0; k < n; k++) { const a = lerp(from, top, k / n), b = lerp(from, top, (k + 1) / n), r0 = r * .5; poly(m, [P(b, r0, t), P(b, r, t), P(a, r, t), P(a, r0, t)].reverse()); poly(m, [P(b, r0, -t), P(b, r, -t), P(a, r, -t), P(a, r0, -t)]); if (l < 2) { poly(m, [P(b, r, t), P(b, r, -t), P(a, r, -t), P(a, r, t)].reverse()); poly(m, [P(b, r0, t), P(b, r0, -t), P(a, r0, -t), P(a, r0, t)]); } }
  if (l < 2) for (const [a, e] of [[from, 1], [top, -1]]) { const q = [P(a, r * .5, t), P(a, r, t), P(a, r, -t), P(a, r * .5, -t)]; poly(m, e > 0 ? q : q.reverse()); }
  for (let k = 0; k < rays; k++) { if (gone.includes(k)) continue; const a = lerp(from, top, (k + .5) / rays), w = (top - from) / rays * .36, q = r + long * (k & 1 ? .68 : 1) * (short.includes(k) ? .4 : 1), r1 = r * (l > 1 ? .84 : .98), A = P(a - w, r1, 0), B = P(a + w, r1, 0), T = P(a, q, 0), F = P(a, r1, t * 1.1), G = P(a, r1, -t * 1.1); for (const p of [[A, T, F], [F, T, B], [T, A, G], [T, G, B]]) poly(m, p); }
  return m;
}
const folds = (u, d, seed) => { const v = u + .35 * noise(u * .7, d, 3, seed); return abs(sin(v * PI)) ** .6 - .6; };       // cloth in stone: sharp valleys between round ridges
const statue = (seed, o = {}) => white('marble', { seed, size: .9, foot: 0, rain: .75, dust: .8, patch: .22, ...o });

// A king on his bed of stone, three metres long, his head toward -z, a wheel of rays behind it; no face: they were kissed away
// before the sea came. His hands hold the disc on his breast.
function lying(l, { broken = false } = {}) {
  const s = new Shape(), R = rng(501), top = .92, t = statue(71, { size: .5 }), bed = white('marble', { seed: 72, foot: .3, size: .7 }), K = .9;
  const body = S.blend(.08,
    S.ellipsoid([.44, .25, .5], [0, .2, -.6]), S.ellipsoid([.38, .23, .42], [0, .18, -.12]), S.mirror(S.ellipsoid([.2, .19, .18], [.42, .2, -.86])), S.limb([0, .2, -.95], [0, .22, -1.12], .16, .14),
    (x, y, z) => { const q = clamp((z + .1) / 1.35), w = lerp(.41, .36, q) + .1 * smooth(.75, 1, q), h = lerp(.25, .21, q), e = hypot(x / w, (y - h * .72) / h); return max((e - 1) * h * .8, -.15 - z, z - 1.36); },
    S.mirror(S.limb([.15, .27, .05], [.14, .24, 1.1], .14, .11)), S.mirror(S.limb([.12, .2, 1.24], [.16, .47, 1.4], .1, .075)));
  const arms = S.blend(.05, S.mirror(S.limb([.52, .2, -.82], [.55, .18, -.3], .13, .13)), S.mirror(S.limb([.54, .2, -.3], [.24, .44, -.5], .13, .08)), S.mirror(S.ellipsoid([.09, .055, .13], [.19, .485, -.55])));
  const skull = S.union(S.move(head({ worn: 1, cap: true }), [0, .23, -1.05], 0, -PI / 2, 0, .56), S.mirror(S.limb([.2, .2, -1.45], [.27, .12, -.9], .07, .1)), S.limb([0, .3, -1.02], [0, .42, -.78], .06, .08));
  const cloth = (x, y, z) => { const leg = smooth(-.3, .05, z) * smooth(1.4, 1.3, z), side = smooth(.02, .3, y); return .036 * folds(x * 10.5 + (z - .4) * x * 1.6, z * .5, 5) * leg * (.4 + side) + .02 * folds(z * 8 - x * x * 9, x, 7) * smooth(-.3, -.42, z) * smooth(-.95, -.8, z) * smooth(.42, .3, abs(x)) + .03 * smooth(-.36, -.38, z) * smooth(-.99, -.97, z) * smooth(.3, .31, abs(x)); };
  let f = S.blend(.03, (x, y, z) => body(x, y, z) - cloth(x, y, z), arms, broken ? S.sphere(.02, [0, .2, -1]) : skull);
  f = S.rough(f, .006, .09, 9, 2);
  // the breaks: at the neck, and across the knees
  const neck = (x, y, z) => -1.0 + .12 * facets(x, y, z, .16, 3) * .5 - z, knee = (x, y, z) => z + .16 * x - .32 + .07 * facets(x, y, z, .2, 4);
  if (broken) { const g = f; f = (x, y, z) => max(g(x, y, z), neck(x, y, z)); }
  const make = (g, z0, z1) => fine('lying' + broken + z0, () => { const o = new Shape(); o.add(carve(g, [-.7, -.03, z0], [.7, .86, z1], .02, 22000, { error: .002, floor: true }), 'marble', { tint: t }); return o.shade({ rays: 28, reach: .7, dark: .28 }); });
  const disc = new Shape(); disc.add(put(sun(.19, { l, long: .5, deep: .05 }), { rot: [-PI / 2, 0, 0] }), 'gold', { tint: gold(4) });
  const chestOf = (lo, hi, o) => { s.add(hull([lo[0] - .06, 0, lo[1] - .06], [hi[0] + .06, .16, hi[1] + .06], l ? [] : [[0, 1, 1, hi[1] + .06 + .16 - .04], [1, 1, 0, hi[0] + .06 + .16 - .04], [-1, 1, 0, -lo[0] + .06 + .16 - .04], [0, 1, -1, -lo[1] + .06 + .16 - .04]], { hide: ['bottom'] }), 'marble', { tint: bed }); s.add(hull([lo[0] + .05, .16, lo[1] + .05], [hi[0] - .05, top - .14, hi[1] - .05], [], { hide: ['bottom', 'top'] }), 'glyph', { tint: white('glyph', { seed: 72, foot: .3, size: .7 }) }); s.add(slab([lo[0], top - .14, lo[1]], [hi[0], top, hi[1]], l ? 0 : .025, o), 'marble', { tint: bed }); if (l < 2) for (const x of [lo[0] + .1, hi[0] - .1]) for (const z of [lo[1] + .1, hi[1] - .1]) s.add(hull([x - .09, .14, z - .09], [x + .09, top - .13, z + .09], l ? [] : [[x > 0 ? 1 : -1, 0, z > 0 ? 1 : -1, abs(x) + abs(z) + .18 - .035]], { hide: ['top', 'bottom'] }), 'marble', { tint: bed }); };
  const counts = broken ? [[1050, 300, 64], [640, 190, 40], [260, 90, 26]] : [[1750, 460, 96]];
  const fig = (o, k, at) => { s.join(lighter(o, counts[k][l], { hard: 50, error: by(l, .05, .12, .4) }), at); };
  if (!broken) {
    chestOf([-.74, -1.72], [.74, 1.72]); s.add(put(halo(.46, .24, { l, from: .5 }), { rot: [-PI / 2, 0, 0], at: [0, top + .05, -1.22] }), 'gold', { tint: gold(3) });
    fig(make(f, -1.75, 1.52), 0, { at: [0, top, 0], scale: 1.03 }); s.join(disc, { at: [0, top + .5, -.58], rot: [.06, .2, 0] });
  } else {
    chestOf([-.74, -1.72], [.74, .28]); const cut = new Shape();
    // the foot of the bed has sunk and gone aside, and his legs with it
    cut.add(slab([-.74, 0, -.72], [.74, .16, .72], l ? 0 : .025), 'marble', { tint: bed }); cut.add(hull([-.69, .16, -.66], [.69, .78, .66], [[-.1, .2, -1, .62, 1.12], [1, .3, -.5, .9, 1.12]], { hide: ['bottom', 'top'] }), 'glyph', { tint: white('glyph', { seed: 73, foot: .3, size: .7 }) }); cut.add(hull([-.74, .78, -.72], [.74, .92, .72], l ? [] : [[-.2, .1, -1, .72, 1.12], [1, .2, -.8, 1.12, 1.12]]), 'marble', { tint: bed });
    s.join(cut, { at: [.22, -.17, 1.22], rot: [.1, .13, .07] });
    fig(make((x, y, z) => max(f(x, y, z), knee(x, y, z)), -1.1, .5), 0, { at: [0, top, 0] }); fig(make((x, y, z) => max(f(x, y, z), .05 - knee(x, y, z)), 0, 1.52), 1, { at: [.33, top - .16, .28], rot: [.1, .13, .07] });
    s.join(disc, { at: [.92, .035, -.1], rot: [.1, .5, -.05] }); s.add(put(halo(.46, .24, { l, from: .5, gone: [1, 2, 6], short: [9] }), { rot: [-PI / 2, 0, 0], at: [0, top + .05, -1.22] }), 'gold', { tint: gold(3) });
    // his head lies in the salt beside him
    const h = fine('lost head', () => { const o = new Shape(); o.add(carve(S.rough(S.both(head({ worn: 1 }), (x, y, z) => .02 - y + .1 * facets(x, y, z, .2, 6)), .012, .16, 4, 2), [-.45, -.05, -.55], [.45, 1.1, .5], .034, 9000, { error: .004 }), 'marble', { tint: t }); return o.shade({ rays: 28, reach: .5 }); }); s.join(lighter(h, counts[2][l], { hard: 50, error: by(l, .05, .12, .4) }), { at: [-1.12, .2, -.95], rot: [-1.2, .7, .3], scale: .5 });
    if (l < 2) heap(s, 'marble', bed, R, [[-.95, 0, .5, .3], [.75, 0, .35, .26], [-.85, 0, .85, .18], [1.1, 0, .5, .16], [-1.3, 0, -.45, .14]].slice(0, l ? 2 : 5), { cuts: 4 });
  }
  if (l < 2) bank(s, broken ? 1.7 : 1.6, 3.6, .2, .36, R, { n: by(l, 3, 1), z: broken ? .1 : 0 });
  return s;
}
// (the figures were shaded while they were fine; this is the shade things throw on one another)
const laid = o => l => lying(l, o).shade({ reach: .8, rays: 32, dark: .4 });
parts.king_lying = levels(laid({})); parts.king_lying_broken = levels(laid({ broken: true }));

// Five metres of king, hands on his knees, as they sat before every gate. With a head and its wheel of rays, or without.
const THRONE = (s, l, R) => {
  const t = white('marble', { seed: 81, foot: .5, rain: .7, size: .8 }), g = white('glyph', { seed: 81, foot: .5, rain: .7, size: .8 });
  s.add(slab([-1.35, 0, -1.55], [1.35, .34, 1.72], l ? 0 : .04, { hide: ['bottom'] }), 'marble', { tint: t });
  s.add(hull([-1.12, .34, -1.3], [1.12, 1.78, .52], [], { hide: ['bottom', 'top'] }), 'glyph', { tint: g }); s.add(slab([-1.2, 1.78, -1.38], [1.2, 1.98, .6], l ? 0 : .03), 'marble', { tint: t });
  s.add(hull([-1.12, 1.98, -1.38], [1.12, 3.15, -.98], l ? [] : [...shave([-1.12, 1.98, -1.38], [1.12, 3.15, -.98], .035, ['top', 'left', 'right']), [1, 1.1, .3, 1.12 + 3.15 * 1.1 - .3 - .42, 1.12]], { hide: ['bottom'] }), 'marble', { tint: t });
  if (l < 2) for (const e of [-1, 1]) s.add(slab([e * 1.12 - .09, .34, .34], [e * 1.12 + .09, 1.8, .56], l ? 0 : .03, { hide: ['bottom', 'top'] }), 'marble', { tint: t });
};
// The far forms of the figures are put together by hand: thinned any further they fall to splinters. A round of a profile, made flat.
const lump = (profile, n, at, squash = 1, rot = [0, 0, 0]) => put(lathe(profile, n, { hard: 62 }), { at, rot, scale: [1, 1, squash] });
const bothArms = (n, ...p) => join(...[-1, 1].map(e => tube(p.map(([x, y, z, r]) => [x * e, y, z, r]), n)));
function seated(l, { crowned = true } = {}) {
  const s = new Shape(), R = rng(521), t = statue(83, { size: .8 }); THRONE(s, l, R);
  const drapery = (x, y, z) => { const leg = smooth(1.98, 1.72, y) * smooth(.3, .5, z), lap = smooth(1.8, 2.05, y) * smooth(-.2, .1, z) * smooth(2.7, 2.4, y); return .1 * folds(x * 3.7 + (1.7 - y) * x * .4, y * .4, 5) * leg * (.55 + .45 * smooth(1.9, .5, y)) + .04 * folds(x * 3.7, z, 5) * lap + .026 * folds(y * 5.5 - x * x * 2.4, x * .6, 8) * smooth(2.2, 2.4, y) * smooth(3.0, 2.8, y) * smooth(-.5, -.2, z); };
  const robe = S.box([.86, .82, .26], [0, 1.17, .8], .22), flare = (x, y, z) => { const k = 1 + .14 * smooth(1.5, .4, y); return robe(x / k, y, .8 + (z - .8) / k); };
  const f0 = S.blend(.14, S.ellipsoid([.8, .58, .46], [0, 3.0, -.46]), S.ellipsoid([.64, .66, .44], [0, 2.4, -.44]), S.mirror(S.ellipsoid([.34, .3, .34], [.76, 3.3, -.46])), S.box([.84, .32, .8], [0, 1.96, .14], .26), S.mirror(S.ellipsoid([.36, .3, .32], [.44, 2.02, .8])), flare, S.limb([0, 3.4, -.44], [0, 3.9, -.38], .34, .27));
  const arms = S.blend(.08, S.mirror(S.limb([.92, 3.2, -.46], [1.0, 2.52, -.34], .24, .24)), S.mirror(S.limb([1.0, 2.46, -.32], [.62, 2.46, .5], .27, .19)), S.mirror(S.limb([.6, 2.44, .5], [.5, 2.4, .72], .13, .12)), S.mirror(S.ellipsoid([.17, .075, .27], [.48, 2.36, .92]))), feet = S.mirror(S.ellipsoid([.2, .15, .34], [.36, .44, 1.2]));
  const fingers = (x, y, z) => z > .9 && y > 2.2 && y < 2.6 ? .018 * smooth(.9, 1, z) * abs(cos((abs(x) - .48) * 34)) : 0;
  // the mantle over his shoulders ends in a hard edge that throws a shadow; a broad collar of rays lies on it
  const cape = (x, y, z) => max(S0(x, y, z), 2.72 + .3 * smooth(.2, 1, abs(x)) * (z > -.4 ? 1 : .2) - y), S0 = S.ellipsoid([1.06, .7, .56], [0, 2.98, -.46]);
  const collar = (x, y, z) => { const d = hypot(x, (y - 3.7) * 1.02); return d < .82 && z > -.5 && y > 2.6 ? .035 + .022 * smooth(.3, .6, d) * cos(atan2(x, 3.7 - y) * 17) : 0; };
  let f = S.union(S.blend(.04, (x, y, z) => f0(x, y, z) - drapery(x, y, z), (x, y, z) => arms(x, y, z) + fingers(x, y, z), feet), (x, y, z) => cape(x, y, z) - collar(x, y, z));
  if (crowned) {
    const h = S.move(head({ worn: .3 }), [0, 3.72, -.34], 0, .05, 0, 1.16), veil = (x, y, z) => S1(x, y, z) - .014 * cos(y * 40) * smooth(4.5, 4.2, y), S1 = S.blend(.08, S.mirror(S.limb([.33, 4.55, -.46], [.5, 3.3, -.14], .13, .19)), S.limb([0, 4.4, -.66], [0, 3.2, -.86], .34, .42)), beard = (x, y, z) => S2(x, y, z) - .012 * cos(y * 34), S2 = S.limb([0, 3.84, -.02], [0, 3.36, .06], .1, .14);
    f = S.blend(.03, f, h, veil, beard);
  } else { const g = f; f = (x, y, z) => max(g(x, y, z), y - 3.7 + .22 * x + .12 * facets(x, y, z, .22, 3)); }
  const bites = [S.move(S.box([.16, .2, .3]), [.56, 2.5, 1.12], .4, .3, .5), S.move(S.box([.3, .2, .2]), [-.62, .4, 1.5], .5, .2, .4), S.move(S.box([.12, .3, .3]), [-1.05, 2.9, -.3], .3, .2, .3)];
  // (the head is a stone of its own: a face needs smaller triangles than a robe)
  const CUT = crowned ? 3.74 : 9, whole = S.rough(S.cut(f, ...bites.map(q => S.rough(q, .05, .2, 3, 2))), .012, .2, 9, 2), stone = (key, g, lo, hi, cell, n) => fine(key + crowned, () => { const o = new Shape(); o.add(carve(g, lo, hi, cell, n, { error: .0015 }), 'marble', { tint: t }); return o; });
  const both2 = fine('seated' + crowned, () => { const b1 = stone('body', (x, y, z) => max(whole(x, y, z), y - CUT), [-1.32, .3, -1.32], [1.32, crowned ? 3.8 : 3.95, 1.66], .036, 30000), h1 = crowned ? stone('face', (x, y, z) => max(whole(x, y, z), CUT - .03 - y), [-.8, 3.66, -1.32], [.8, 4.98, .4], .024, 20000) : null; for (const q of [b1, h1]) if (q) q.shade({ rays: 28, reach: 1.1, dark: .26 }); return [b1, h1]; });
  if (l < 2) { s.join(lighter(both2[0], by(l, 2300, 620), { hard: 48, error: by(l, .05, .12) })); if (crowned) s.join(lighter(both2[1], by(l, 1500, 340), { hard: 48, error: by(l, .05, .12), c: .12 })); }
  else {
    const m = [hull([-.95, .34, .5], [.95, 2.0, 1.06], [[1, .16, 0, 1.12], [-1, .16, 0, 1.12]], { hide: ['bottom', 'back'] }), hull([-.86, 1.7, -.7], [.86, 2.28, 1.1], [[0, 1, 1, 3.2]], { hide: ['bottom', 'back'] }), lump([[.62, 2.1], [.62, 2.68], [1.02, 2.72], [1.04, 3.1], [.72, 3.52], ...(crowned ? [[.4, 3.7]] : [[.34, 3.66], [0, 3.72]])], 7, [0, 0, -.46], .54), bothArms(4, [.92, 3.15, -.46, .32], [1.0, 2.5, -.32, .32], [.52, 2.42, .9, .19])];
    if (crowned) m.push(lump([[.6, 3.35], [.52, 4.1], [.5, 4.65], [.3, 4.95], [0, 5.02]], 7, [0, 0, -.46], .85), lump([[.1, 3.4], [.26, 3.85], [.36, 4.3], [.3, 4.7], [0, 4.8]], 6, [0, 0, -.06], .8));
    s.add(join(...m), 'marble', { tint: t });
  }
  if (crowned) s.add(put(halo(.84, .44, { l, t: .07, from: .85, gone: [3, 10], short: [7] }), { at: [0, 4.36, -.78], rot: [.04, 0, .02] }), 'gold', { tint: gold(12) });
  else if (l < 2) { const h = fine('fallen head', () => { const o = new Shape(); o.add(carve(S.rough(S.both(head({ worn: .6 }), (x, y, z) => .0 - y + .12 * facets(x, y, z, .25, 6)), .01, .16, 4, 2), [-.45, -.08, -.55], [.45, 1.1, .5], .026, 14000, { error: .004 }), 'marble', { tint: t }); return o.shade({ rays: 28, reach: .5 }); }); s.join(lighter(h, by(l, 460, 130), { hard: 50, error: .06 }), { at: [1.55, .32, 1.25], rot: [.4, .9, 1.45], scale: 1.12 }); }
  if (l < 2) { bank(s, 2.7, 3.3, .34, .5, R, { n: by(l, 3, 1), z: .1 }); if (!l) heap(s, 'marble', t, R, [[-1.6, 0, 1.6, .3], [-1.3, 0, 1.95, .18], [1.0, .3, 1.5, .16]], { cuts: 5 }); }
  return s.shade({ reach: 1.2, rays: 32, dark: .36 });
}
parts.king_seated = levels(l => seated(l)); parts.king_headless = levels(l => seated(l, { crowned: false }));


/* ================================================================ the necropolis: walls, gates, small things */
// Stands with a niche in it take a wall apart: piers, a sill, a head. A niche looks to +z and is as deep as the wall is not.
parts.tomb_wall = levels(l => {
  const s = new Shape(), R = rng(601), t = white('marble', { seed: 91, foot: .5, rain: .75 }), T = .9, niches = [-1.9, 0, 1.9], holes = niches.map(x => [x - .52, x + .52, .92, 2.3]);
  if (l > 1) { s.add(hull([-3, 0, -T / 2], [3, 3.05, T / 2], [], { hide: ['bottom'] }), 'marble', { tint: (...q) => mul(t(...q), .9) }); for (const [a, b, c, d] of holes) s.add(poly(blank(), [[a, c, T / 2 + .01], [b, c, T / 2 + .01], [b, d, T / 2 + .01], [a, d, T / 2 + .01]], .22), 'marble', { tint: t }); }
  else {
    addAll(s, wall(l, R, { x0: -3, x1: 3, rows: [.46, .46, .5, .46, .42], t: T, holes, len: .95, top: true, gone: () => false }), 'marble', { tint: t });
    s.add(hull([-2.9, .9, -T / 2 + .02], [2.9, 2.32, -T / 2 + .3], [], { hide: ['bottom', 'top'] }), 'marble', { tint: (x, y, z, ...q) => mul(t(x, y, z, ...q), z < -T / 2 + .1 ? .96 : .8) });
    // a coping, one stone of it gone
    const cap = []; course(cap, l, R, { x0: -3, x1: 3, y: 2.3, h: .5, z: T / 2, dep: T, back: true, len: 1.2, off: .2, both: true, gone: null }); course(cap, l, R, { x0: -3, x1: 3, y: 2.8, h: .24, z: T / 2 + .1, dep: T + .2, back: true, bottom: true, len: 1.4, both: true, gone: l ? null : (k, x) => x > .8 && x < 2 }); addAll(s, cap, 'marble', { tint: t });
    for (const x of niches) for (const [a, b, c, d] of [[-.64, -.5, .86, 2.38], [.5, .64, .86, 2.38], [-.5, .5, 2.26, 2.38], [-.7, .7, .8, .92]]) s.add(hull([x + a, c, T / 2 - .02], [x + b, d, T / 2 + (c < .85 ? .14 : .07)], l ? [] : shave([x + a, c, 0], [x + b, d, T / 2 + (c < .85 ? .14 : .07)], .018), { hide: ['back'] }), 'marble', { tint: t });
    for (const x of niches) s.add(put(sun(.13, { l: max(l, 1), rays: 9 }), { at: [x, 2.54, T / 2 + .005] }), 'gold', { tint: gold(x + 5) });
    // in them: an urn, nothing, a small king who sits
    if (!l) { s.add(urn(l), 'marble', { at: [-1.9, .92, .08], tint: t }); s.add(urn(l), 'marble', { at: [1.78, .92, .02], rot: [0, 1, 0], scale: .8, tint: t }); s.add(put(urn(l), { rot: [0, .7, 1.45], at: [2.12, 1.08, .16], scale: .62 }), 'marble', { tint: t }); heap(s, 'marble', t, R, [[-.2, .92, .1, .22], [.15, .92, .2, .15], [.1, .92, -.02, .26], [1.4, 0, .75, .42], [1.95, 0, .85, .25], [1.1, 0, .7, .2]], { cuts: 5 }); }
  }
  if (l < 2) { const p = []; for (let x = -3; x <= 3; x += by(l, 1, 2)) p.push([x, T / 2 - .02, R.range(.15, .5), R.range(.4, .9)]); s.add(drift(p, { seed: 9 }), 'salt', { tint: [1, 1, .98] }); s.add(put(drift(p, { seed: 11 }), { rot: [0, PI, 0] }), 'salt', { tint: [1, 1, .98] }); }
  return s.shade({ reach: 1.3, rays: 48, dark: .24 });
});
function urn(l) { return lathe(l ? [[.12, 0], [.24, .3], [.12, .55], [0, .6]] : [[0, 0], [.13, 0], [.11, .05], [.2, .16], [.25, .32], [.21, .46], [.11, .54], [.1, .58], [.15, .61], [.15, .65], [.07, .72], [.03, .8], [0, .81]], by(l, 12, 7), { hard: 50 }); }

// Four metres clear between two leaning towers; over them a beam, the hollow cornice, the sun. Seen from both sides.
parts.tomb_gate = levels(l => {
  const s = new Shape(), R = rng(611), t = white('marble', { seed: 93, foot: .6, rain: .8, tide: true }), n = by(l, 9, 3, 1), H = 5.2 / n, D = .9;
  for (const e of [-1, 1]) {
    for (let k = 0; k < n; k++) { const q = (k + .5) * H * .045, lo = [e < 0 ? -3.95 + q : 2, k * H, -D + q * .5], hi = [e < 0 ? -2 : 3.95 - q, (k + 1) * H, D - q * .5], c = l ? [] : [...shave(lo, hi, .035), ...shave(lo, hi, .035).map(v => [v[0], v[1], -1, v[3] - hi[2] - lo[2], v[4]]), ...(R() < .55 ? [chip(lo, hi, R, .24)] : [])]; s.add(hull(lo, hi, c, { hide: [k < n - 1 ? 'top' : '', 'bottom'], col: R.range(.92, 1.06) }), k === floor(n * .45) && l < 2 ? 'glyph' : 'marble', { tint: k === floor(n * .45) && l < 2 ? white('glyph', { seed: 93, foot: 0, rain: .7 }) : t }); }
  }
  s.add(hull([-3.75, 5.2, -.92], [3.75, 6.05, .92], l ? [] : [...shave([-3.75, 5.2, -.92], [3.75, 6.05, .92], .04), [.8, -.5, .7, 3.75 * .8 - 5.2 * .5 + .92 * .7 - .3, 1.12]]), l > 1 ? 'marble' : 'glyph', { tint: white('glyph', { seed: 95, foot: 0, rain: .8 }) });
  for (const e of l > 1 ? [1] : [1, -1]) s.add(put(cavetto(7.6, .62, .42, l > 1 ? 1.84 : .92, l), { at: [0, 6.05, e * .92], rot: [0, e > 0 ? 0 : PI, 0] }), 'marble', { tint: t });
  for (const e of [1, -1]) s.add(put(sun(.5, { l, long: .8, deep: .16 }), { at: [0, 5.72, e * .93], rot: [0, e > 0 ? 0 : PI, 0] }), 'gold', { tint: gold(3) });
  if (l < 2) for (const e of [-1, 1]) bank(s, 2, 1.85, .5, .7, R, { x: e * 2.98, n: by(l, 3, 1) });
  if (!l) heap(s, 'marble', t, R, [[4.2, 0, 1.2, .5], [3.6, 0, 1.6, .3], [-4.2, 0, -1, .4]]);
  return s.shade({ reach: 2.2, rays: 40, dark: .27 });
});

parts.offering_table = levels(l => {
  const s = new Shape(), R = rng(621), t = white('marble', { seed: 95, foot: .12, size: .5 });
  s.add(slab([-.62, 0, -.42], [.62, .14, .42], l ? 0 : .025, { hide: ['bottom'] }), 'marble', { tint: t }); for (const e of [-1, 1]) s.add(l ? hull([e * .36 - .12, .14, -.3], [e * .36 + .12, .74, .3], [], { hide: ['top', 'bottom'] }) : put(extrude([[-.3, 0], [.3, 0], [.22, .12], [.17, .3], [.22, .48], [.32, .6], [-.32, .6], [-.22, .48], [-.17, .3], [-.22, .12]].map(p => p), .24), { rot: [0, PI / 2, 0], at: [e * .36, .14, 0] }), 'marble', { tint: t });
  s.add(hull([-.8, .74, -.48], [.8, .92, .48], l ? [] : [...shave([-.8, .74, -.48], [.8, .92, .48], .025), [.9, .3, .8, .8 * .9 + .92 * .3 + .48 * .8 - .13, 1.12]]), 'marble', { tint: t });
  // the bowl sunk in it has the form of the sun; its spout let the oil run toward the dead (+z)
  s.add(put(lathe(l > 1 ? [[.3, 0], [0, .02]] : [[.36, 0], [.36, .045], [.31, .05], [.29, .012], [0, .008]], by(l, 20, 10, 6), { hard: 30 }), { at: [0, .918, -.02] }), l > 1 ? 'gold' : 'marble', { tint: (x, y, z) => mul(t(x, y, z, 0, 1, 0), hypot(x, z) < .29 && y < .935 ? [.42, .33, .24] : 1) });
  if (!l) {
    s.add(put(sun(.36, { l: 1, long: .5, deep: .001 }), { rot: [-PI / 2, 0, 0], at: [0, .922, -.02] }), 'gold', { tint: gold(2) }); s.add(poly(blank(), [[-.045, .924, .48], [.045, .924, .48], [.045, .924, .3], [-.045, .924, .3]], .3), 'marble', { tint: t }); s.add(poly(blank(), [[-.03, .74, .483], [.03, .74, .483], [.045, .92, .483], [-.045, .92, .483]], .35), 'marble', { tint: t });
    s.add(urn(1), 'verdigris', { at: [-.58, .92, -.14], scale: .42 }); s.add(put(lathe([[.05, 0], [.12, .02], [.16, .075], [.14, .08], [.1, .03], [0, .02]], 10, { hard: 40 }), { at: [.57, .92, .12] }), 'verdigris'); s.add(put(lathe([[.05, 0], [.1, .02], [.13, .06], [.11, .06], [0, .02]], 9, { hard: 40 }), { at: [.42, .97, -.26], rot: [0, 0, .5] }), 'gold', { tint: gold(1) }); heap(s, 'marble', t, R, [[.85, 0, .5, .14], [.74, 0, .62, .09]], { cuts: 4 });
  }
  if (l < 2) bank(s, 1.24, .84, .1, .24, R, { n: by(l, 3, 1) });
  return s.shade({ reach: .8, rays: 48, dark: .25 });
});

// What was taken out of them: five jars on a step, each stopped with a sign: disc, rays, half disc, wave; the last is broken.
parts.canopic_jars = levels(l => {
  const s = new Shape(), R = rng(631), t = white('marble', { seed: 97, foot: .06, size: .4, rain: .6 }), seg = by(l, 12, 7, 4), J = l > 1 ? [[.13, 0], [.19, .34], [.1, .5]] : l ? [[.12, 0], [.19, .3], [.18, .42], [.1, .5]] : [[.11, 0], [.12, .03], [.165, .16], [.19, .3], [.185, .39], [.13, .47], [.13, .5]];
  s.add(slab([-1.02, 0, -.26], [1.02, .16, .26], l ? 0 : .02, { hide: ['bottom'] }), 'marble', { tint: t });
  [-.8, -.4, .01, .41, .8].forEach((x, k) => {
    const o = new Shape(), a = R.range(-.05, .05), tone = R.range(.86, 1.06), c = (...q) => mul(t(...q), tone);
    if (k === 4) { o.add(lathe(l ? [[.12, 0], [.18, .2]] : [[.11, 0], [.12, .03], [.165, .16], [.18, .24]], seg), 'marble', { tint: c }); if (l < 2) o.add(put(lathe([[.15, .23], [.1, .1], [0, .08]].reverse(), seg), {}), 'marble', { tint: [.2, .18, .16] }); if (!l) { heap(o, 'marble', c, R, [[.16, 0, .16, .1], [-.1, 0, .2, .08]], { cuts: 4 }); } }
    else {
      o.add(lathe([...J, [0, .5]], seg, { hard: 50 }), 'marble', { tint: c }); if (!l) o.add(lathe([[.136, .455], [.15, .47], [.136, .485]], seg, { hard: 80 }), 'gold', { tint: gold(k) });
      if (k === 0) o.add(put(lathe([[0, -.035], [.12, -.035], [.12, .035], [0, .035]], by(l, 14, 8, 5), { hard: 30 }), { rot: [PI / 2, 0, 0], at: [0, .61, 0] }), 'gold', { tint: gold(1) });
      if (k === 1) o.add(lathe([[.15, .5], [.15, .54], [0, .76]], by(l, 7, 5, 4), { hard: 20 }), 'marble', { tint: c });
      if (k === 2) o.add(put(extrude(Array.from({ length: by(l, 9, 6, 4) }, (_, i) => { const g = i / (by(l, 9, 6, 4) - 1) * PI; return [cos(g) * .15, sin(g) * .15]; }), .07, { bevel: l ? 0 : .012 }), { at: [0, .5, 0] }), 'marble', { tint: c });
      if (k === 3) o.add(lathe(l ? [[.14, .5], [.12, .6], [0, .66]] : [[.14, .5], [.15, .53], [.1, .56], [.12, .6], [.07, .63], [.08, .67], [0, .71]], seg, { hard: 60 }), 'marble', { tint: c });
      if (!l && k !== 1) o.add(put(sun(.055, { l: 1, rays: 9 }), { at: [0, .27, .185], rot: [-.08, 0, 0] }), 'gold', { tint: gold(k) });
    }
    s.join(o, { at: [x, .16, R.range(-.03, .03)], rot: [a, R.range(-.3, .3), a] });
  });
  if (l < 2) bank(s, 2.04, .52, .1, .22, R, { n: by(l, 3, 1) });
  return s.shade({ reach: .6, rays: 40, dark: .28 });
});

// Skulls set in niches; the salt that fell on them stays on their crowns like snow.
const SKULLS = new Map();
function skull(l, seed) {
  const key = l + ':' + seed; if (SKULLS.has(key)) return SKULLS.get(key);
  const r = rng(seed), k = r.range(.94, 1.06), f = S.cut(S.blend(.025, S.ellipsoid([.075, .082 * k, .098], [0, .125, -.018]), S.ellipsoid([.052, .05, .05], [0, .07, .05]), S.mirror(S.limb([.058, .092, .05], [.07, .085, -.005], .014, .01)), S.box([.032, .02, .02], [0, .028, .062], .012), S.mirror(S.limb([.055, .055, -.01], [.02, .012, .062], .014, .014))), S.mirror(S.ellipsoid([.021, .02, .03], [.031, .1, .085])), S.mirror(S.limb([.004, .078, .1], [.009, .058, .1], .005, .008)), S.box([.03, .004, .03], [0, .034, .08]));
  const o = new Shape(); o.add(carve(f, [-.1, 0, -.13], [.1, .22, .11], .0085, 4000, { error: .004 }), 'bone', { tint: (x, y, z) => { const eye = min(hypot(abs(x) - .031, y - .1), hypot(x, y - .068) + .006), c = mix([1.1, 1.12, 1.3], [.6, .5, .42], smooth(.09, .02, y) * .7 + .3 * noise(x * 40, y * 40, z * 40, seed)); return mul(c, eye < .021 && z > .035 ? .12 : 1); } }); o.shade({ rays: 24, reach: .12, ground: false });
  const m = lighter(o, by(l, 86, 30), { hard: 55, error: .2, n: .06, c: .2 }); SKULLS.set(key, m); return m;
}
parts.skull_niche_wall = levels(l => {
  const s = new Shape(), R = rng(641), t = white('marble', { seed: 99, foot: .35, rain: .7, size: .8 }), W = 2, D = .32, rows = 4, cols = 6, y0 = .42, ch = .5, cw = .6, dark = (...q) => mul(t(...q), .5);
  s.add(slab([-W - .1, 0, -D - .08], [W + .1, y0, D + .1], l ? 0 : .035, { hide: ['bottom'] }), 'marble', { tint: t });
  if (l > 1) { s.add(hull([-W, y0, -D], [W, 2.62, D - .02], [], { hide: ['bottom'] }), 'marble', { tint: (...q) => mul(t(...q), .8) }); for (let j = 0; j < rows; j++) s.add(poly(blank(), [[-1.8, y0 + j * ch + .1, D], [1.8, y0 + j * ch + .1, D], [1.8, y0 + j * ch + .42, D], [-1.8, y0 + j * ch + .42, D]], .3), 'marble', { tint: t }); s.add(slab([-W - .1, 2.42, -D - .06], [W + .1, 2.7, D + .12], 0), 'marble', { tint: t }); return s.shade({ reach: 1, rays: 32 }); }
  s.add(hull([-W, y0, -D], [W, y0 + rows * ch, -.02], [], { hide: ['bottom', 'top'] }), 'marble', { tint: dark });
  for (let j = 0; j <= rows; j++) s.add(hull([-W, y0 + j * ch - (j ? .035 : .03), -.03], [W, y0 + j * ch + .035, D], l ? [] : shave([-W, y0 + j * ch - .035, 0], [W, y0 + j * ch + .035, D], .012, ['top', 'bottom']), { hide: ['back'] }), 'marble', { tint: t });
  // the shelves are laid like brickwork, each row half a niche on, so that post never stands on post
  const niches = j => ({ o: (j & 1) * cw / 2, n: cols - (j & 1) });
  for (let j = 0; j < rows; j++) { const { o, n } = niches(j); for (let i = 0; i <= n; i++) { const x = -W + .2 + o + i * cw, a = i ? x - .05 : -W, b = i < n ? x + .05 : W; s.add(hull([a, y0 + j * ch + .03, -.03], [b, y0 + (j + 1) * ch - .03, D - .012], l ? [] : shave([a, 0, 0], [b, 9, D - .012], .012, ['left', 'right']), { hide: ['back', 'top', 'bottom'] }), 'marble', { tint: t }); } }
  s.add(slab([-W - .1, y0 + rows * ch + .03, -D - .06], [W + .1, y0 + rows * ch + .3, D + .12], l ? 0 : .035), 'marble', { tint: t }); if (!l) s.add(put(sun(.1, { l: 1, rays: 9 }), { at: [0, y0 + rows * ch + .165, D + .12] }), 'gold', { tint: gold(2) });
  for (let j = 0; j < rows; j++) for (let i = 0; i < niches(j).n; i++) { const x = -W + .2 + niches(j).o + (i + .5) * cw + R.range(-.05, .05), y = y0 + j * ch + .035, q = R(), yaw = R.range(-.35, .35), k = R.range(1.35, 1.55); if (q < .13) { if (!l && q < .07) heap(s, 'bone', [.9, .92, 1.05], R, [[x, y, .15, .1], [x + .08, y, .2, .07]], { cuts: 4 }); continue; } s.join(skull(l, 1 + (i * 7 + j * 5) % 3), { at: [x, y, .16], rot: [0, yaw, R.range(-.06, .06)], scale: k }); if (q > .3) s.add(put(lathe(l ? [[.1, 0], [0, .045]] : [[.105, -.012], [.085, .022], [.045, .042], [0, .05]], by(l, 7, 5), { hard: 70 }), { at: [x + sin(yaw) * -.02, y + .176 * k, .16 - .025 * k], rot: [R.range(-.12, .12), yaw, 0], scale: [k * .78, k * .8, k] }), 'salt', { tint: [1.1, 1.1, 1.1] }); }
  if (!l) s.add(drift([[-1.9, D + .08, .1, .3], [-1, D + .08, .4, .6], [.2, D + .08, .2, .4], [1.3, D + .08, .45, .7], [2, D + .08, .1, .3]], { seed: 3 }), 'salt', { tint: [1, 1, .98] });
  return s.shade({ reach: .7, rays: 40, dark: .2 });
});

parts.stele_row = levels(l => {
  const s = new Shape(), R = rng(651), t = white('marble', { seed: 101, foot: .3, rain: .8, size: .7 }), g = white('glyph', { seed: 101, foot: .3, rain: .8, size: .7 });
  [[-2.05, 1.85, .72], [-1.05, 2.25, .8], [-.02, 1.6, .66], [.95, 2.05, .78], [2.0, 1.25, .7]].forEach(([x, h, w], k) => {
    const o = new Shape(), T = .2 + k % 2 * .04, stub = k === 4, n = by(l, 9, 5, 3), top = Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * PI; return [cos(a) * w / 2, h - w * .42 + sin(a) * w * .42]; });
    if (stub) o.add(hull([-w / 2, 0, -T / 2], [w / 2, h, T / 2], l ? [[.5, 1, .1, h * .86, 1.12]] : [[.5, 1, .2, h * .84, 1.12], [-.6, 1, -.1, h * .95, 1.12], ...shave([-w / 2, 0, -T / 2], [w / 2, h + 9, T / 2], .02, ['left', 'right'])], { hide: ['bottom'] }), 'marble', { tint: t });
    else o.add(extrude([[w / 2, 0], ...top, [-w / 2, 0]].filter((p, i, a) => i === 0 || hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .01), T, { bevel: l ? 0 : .02 }), 'marble', { tint: t });
    if (l < 2) { o.add(hull([-w * .37, h * (stub ? .12 : .16), 0], [w * .37, h * (stub ? .55 : .62), T / 2 + .004], [], { hide: ['back', 'bottom', 'top'] }), 'glyph', { tint: g }); if (!stub) o.add(put(sun(w * .19, { l, long: .6, deep: .035, gone: k === 2 ? [2, 3, 4] : [] }), { at: [0, h - w * .42, T / 2 - .004] }), 'gold', { tint: gold(k) }); }
    s.join(o, { at: [x, -.05, R.range(-.08, .08)], rot: [R.range(-.09, .07), R.range(-.12, .12), k === 3 ? .09 : R.range(-.03, .03)] });
  });
  if (l < 2) bank(s, 4.9, .3, .3, .45, R, { n: by(l, 5, 3) }); if (!l) heap(s, 'marble', t, R, [[2.15, 0, .5, .42], [1.6, 0, .55, .2], [2.6, 0, .3, .22]]);
  return s.shade({ reach: 1, rays: 40, dark: .28 });
});

// A shaft down to one who has no monument. Its curb is knee high and goes all round; within, the light gives out.
parts.burial_shaft = levels(l => {
  const s = new Shape(), R = rng(661), t = white('marble', { seed: 103, foot: .25, size: .7 }), a = 1.5, r = 1.02, h = .52;
  const out = []; for (let k = 0; k < 4; k++) { const odd = k & 1, half = odd ? a - (a - r) : a; course(out, l, R, { x0: -half, x1: half, y: 0, h, z: a, dep: a - r, len: .95, back: true, b: .03, chips: .45, foot: true, ends: odd ? [0, 0] : [1, 1], turned: g => spin(g, k) }); } addAll(s, out, 'marble', { tint: t });
  const m = blank(), n = 3; for (let k = 0; k < 4; k++) for (let j = 0; j < n; j++) { const q = blank(), y1 = lerp(h - .05, .03, j / n), y0 = lerp(h - .05, .03, (j + 1) / n), z = -r + .012; poly(q, [[-r, y0, z], [r, y0, z], [r, y1, z], [-r, y1, z]], 1); const v = spin(q, k); s.add(v, 'marble', { tint: (x, y) => { const d = clamp((y - .03) / (h - .08)); return mul([.62, .58, .52], .015 + .9 * d ** 2.2); } }); }
  s.add(poly(m, [[-r, .07, r], [r, .07, r], [r, .07, -r], [-r, .07, -r]], 1), 'marble', { tint: [.004, .004, .005] });
  // the slab that closed it lies half across, and a rope goes down
  s.add(hull([-.62, 0, -1.55], [.62, .2, 1.55], l ? [] : [...shave([-.62, 0, -1.55], [.62, .2, 1.55], .025), [1, .3, 1, .62 + .06 + 1.55 - .3, 1.12]]), 'marble', { at: [-1.02, h - .0, .06], rot: [0, .16, .07], tint: t });
  if (!l) { s.add(tube([[1.9, .05, .8, .022], [1.62, .3, .72, .022], [1.42, h + .02, .62, .022], [1.05, h + .015, .5, .022], [.98, h - .1, .48, .022], [.95, .05, .46, .022]], 5), 'straw', { tint: (x, y) => mul(rope, x < 1 ? smooth(.05, h, y) : 1) }); s.add(tube(Array.from({ length: 12 }, (_, k) => { const q = k * .62; return [2.0 + cos(q) * .2, .03 + k * .006, .9 + sin(q) * .2, .022]; }), 4), 'straw', { tint: rope }); heap(s, 'marble', t, R, [[1.7, 0, -.6, .26], [1.85, 0, -.3, .16], [-.4, 0, 1.85, .2]], { cuts: 5 }); }
  if (l < 2) bank(s, 3, 3, .2, .5, R, { n: by(l, 3, 1) });
  return s.shade({ reach: 1, rays: 40, dark: .3 });
});


// A facade cut into the living rock, after Petra: six columns and a gable below; above, a gable broken open for a round
// tower with the sun on it. Rough rock stands left on both sides and over it. Its back is flat, for a cliff to stand at.
parts.tomb_front = levels(l => {
  const s = new Shape(), R = rng(701), t = white('marble', { seed: 111, foot: .7, rain: .85, tide: true, size: 1.4 }), rk = quarryStone(27, { size: 2, tide: true, foot: .7 }), Z = .7, wallZ = Z - 1.0;      // Z: where the columns stand; wallZ: the wall behind them
  // the rock it was cut out of: two flanks with the pick still on them, a brow over the whole
  if (l > 1) { for (const e of [-1, 1]) s.add(hull([e < 0 ? -7 : 5.7, 0, -2], [e < 0 ? -5.7 : 7, 15.2, 1.75], [], { hide: ['bottom'] }), 'stone', { tint: rk }); s.add(hull([-7, 14.7, -2], [7, 16, 1.5], []), 'stone', { tint: rk }); }
  else {
    for (const e of [-1, 1]) { let y = 0; const rows = [2.1, 2.2, 2.3, 2.2, 2.4, 2.2, 1.6].map((h, k) => { const o = { y0: y, y1: y + h, cells: [{ x0: e < 0 ? -7 : 5.65 + R.range(-.05, .12), x1: e < 0 ? -5.65 - R.range(-.05, .12) : 7, f: 2 - k * .07 - R() * .16, b: 2, kind: k === 3 ? 'torn' : 'pick', dir: k & 1 ? 1 : -1, bands: 2, pitch: .34, col: R.range(.94, 1.06) }] }; y += h; return o; }); s.add(grain(wander(lifts(rows, l, { seed: 3 + e, amp: .08 }), l ? 0 : .1, 2, 5 + e), .55), 'stone', { tint: rk }); }
    s.add(grain(wander(lifts([{ y0: 14.85, y1: 16, cells: [-7, -4.1, -.6, 2.7, 7].slice(0, 4).map((x, k, a) => ({ x0: x, x1: [-4.1, -.6, 2.7, 7][k], f: R.range(1.35, 1.75), b: 2, kind: k & 1 ? 'torn' : 'pick', dir: 1, bands: 1, pitch: .36, col: 1 })) }], l, { seed: 9, amp: .08 }), l ? 0 : .12, 2, 8), .55), 'stone', { tint: rk });
  }
  // the wall behind the columns, the steps before them
  s.add(cutUp(hull([-5.7, 0, -2], [5.7, 14.9, wallZ], [], { hide: ['bottom', 'top', 'back', 'left', 'right'] }), by(l, 2.4, 6, 20)), 'marble', { tint: t }); s.add(poly(blank(), [[-6.9, 14.87, -2], [6.9, 14.87, -2], [6.9, 14.87, 1.36], [-6.9, 14.87, 1.36]], .9), 'stone', { tint: rk }); s.add(poly(blank(), [[7, 0, -2], [-7, 0, -2], [-7, 15.4, -2], [7, 15.4, -2]], .9), 'stone', { tint: rk });
  s.add(slab([-5.7, 0, -1], [5.7, .32, Z + .95], l ? 0 : .05, { hide: ['bottom', 'back'] }), 'marble', { tint: t }); if (l < 2) s.add(slab([-5.7, .32, -1], [5.7, .62, Z + .55], l ? 0 : .05, { hide: ['bottom', 'back'] }), 'marble', { tint: t });
  const col = (x, y, h, r, z = Z, broken = false) => {                               // a column with the horned capital of the desert masons
    const seg = by(l, 11, 7, 4), sh = h * .8, o = new Shape();
    if (l > 1) { o.add(lathe([[r * 1.15, 0], [r * .92, sh], [r * 1.5, h]], 4, { hard: 20 }), 'marble', { tint: t }); s.join(o, { at: [x, y, z], rot: [0, PI / 4, 0] }); return; }
    const pts = [[r * 1.35, 0], [r * 1.35, h * .03], [r * 1.1, h * .045], [r * 1.18, h * .06], [r, h * .075], [r * .99, sh * .45], [r * .9, sh], ...(broken ? [] : [[r * 1.04, sh + .02], [r * 1.04, sh + h * .02]])].filter((p, i) => !l || [0, 1, 4, 6].includes(i));
    let m = lathe(broken ? pts.map(p => [p[0], min(p[1], h * .42)]).slice(0, 6).concat([[0, h * .42]]) : pts, seg, { hard: 34 }); if (!l) m = warp(m, (a, b, c) => { const k = max(0, noise(a * 3 + x, b * 1.6, c * 3, 7) - .25) * .3; return [a * (1 - k), b + (broken && b > h * .4 ? noise(a * 4, 1, c * 4, 3) * .3 : 0), c * (1 - k)]; }, 34); o.add(m, 'marble', { tint: t });
    if (!broken) { const y1 = sh + (l ? 0 : h * .02), H = h - y1, b = r * .98, c = r * 1.62; o.add(lathe([[b * 1.3, y1], [b * 1.36, y1 + H * .42], [c * 1.34, y1 + H * .8], [c * 1.34, h]], 4, { hard: 20 }), 'marble', { rot: [0, PI / 4, 0], tint: t }); if (!l) o.add(put(sun(r * .4, { l: 1, rays: 7, deep: .04 }), { at: [0, y1 + H * .42, b * 1.0], rot: [-.35, 0, 0] }), 'marble', { tint: t }); }
    s.join(o, { at: [x, y, z] });
  };
  const beam = (x0, x1, y, h, z, dep, layer = 'marble', b = .05) => s.add(hull([x0, y, z - dep], [x1, y + h, z], l ? [] : shave([x0, y, z - dep], [x1, y + h, z], b, ['top', 'bottom']), { hide: ['back'] }), layer, { tint: layer === 'glyph' ? white('glyph', { seed: 111, foot: 0, rain: .8, tide: true }) : t });
  const cornice = (x0, x1, y, h, out, z) => s.add(put(cavetto(x1 - x0, h, out, z - wallZ, l), { at: [(x0 + x1) / 2, y, z] }), 'marble', { tint: t });
  // below: columns, one of them eaten half through, a beam with signs, a low gable over the middle four
  const y0 = l > 1 ? .32 : .62; for (const x of [-4.75, -3.05, -1.35, 1.35, 3.05, 4.75]) col(x, y0, 5.5, .43, Z, x === 3.05);
  beam(-5.65, 5.65, 6.12, .42, Z + .42, 1.6); beam(-5.65, 5.65, 6.54, .6, Z + .36, 1.5, 'glyph'); cornice(-5.7, 5.7, 7.14, .42, .34, Z + .36);
  const gable = (x0, x1, y, h, z, side = 0) => { const dep = z - wallZ + .02, w = x1 - x0, P = side ? side < 0 ? [[x0, y], [x1, y], [x1, y + h]] : [[x0, y], [x1, y], [x0, y + h]] : [[x0, y], [x1, y], [(x0 + x1) / 2, y + h]]; s.add(put(extrude(P, dep), { at: [0, 0, z - dep / 2] }), 'marble', { tint: (...q) => mul(t(...q), .92) });
    const rake = (a, b) => { const L = hypot(b[0] - a[0], b[1] - a[1]), g = atan2(b[1] - a[1], b[0] - a[0]); s.add(put(put(cavetto(L + .14, .34, .26, dep, l), { at: [L / 2, 0, 0] }), { rot: [0, 0, g], at: [a[0], a[1] - .06, z] }), 'marble', { tint: t }); };
    if (side <= 0) rake(P[0], P[2]); if (side >= 0) rake(P[2], P[1]); };
  gable(-3.7, 3.7, 7.56, 1.35, Z + .2); if (l < 2) s.add(put(sun(.42, { l, long: .75, deep: .12 }), { at: [0, 8.02, Z + .2] }), 'gold', { tint: gold(2) });
  // the door: tall, black, framed; a leaf of stone stands deep in it, shut
  const dw = .95, dh = 4.1; s.add(poly(blank(), [[-dw, y0, wallZ + .012], [dw, y0, wallZ + .012], [dw * .92, y0 + dh, wallZ + .012], [-dw * .92, y0 + dh, wallZ + .012]], 1), 'marble', { tint: (x, y) => mul([.3, .27, .23], .1 + .5 * smooth(y0 + 2.6, y0, y)) });
  if (l < 2) { for (const e of [-1, 1]) s.add(hull([e < 0 ? -dw - .34 : dw - .04, y0, wallZ], [e < 0 ? -dw + .04 : dw + .34, y0 + dh, wallZ + .3], l ? [] : shave([e < 0 ? -dw - .34 : dw - .04, y0, 0], [e < 0 ? -dw + .04 : dw + .34, 99, wallZ + .3], .05, ['left', 'right']), { hide: ['back', 'bottom'] }), 'marble', { tint: t }); beam(-dw - .5, dw + .5, y0 + dh, .42, wallZ + .36, .36); s.add(put(sun(.34, { l: max(1, l), rays: 11, long: .7 }), { at: [0, y0 + dh * .66, wallZ + .03] }), 'gold', { tint: mul([.8, .7, .6], 1) }); s.add(put(cavetto(dw * 2 + 1.1, .3, .22, .36, l), { at: [0, y0 + dh + .42, wallZ + .36] }), 'marble', { tint: t }); }
  // above: a plinth course, two half gables on pairs of columns, the round tower between them
  const Y = 8.75, y1 = Y + .55; beam(-5.6, 5.6, Y - .35, .9, Z + .05, 1); for (const x of [-4.95, -3.0, 3.0, 4.95]) col(x, y1, 3.5, .33, Z - .05);
  for (const e of [-1, 1]) { const a = e < 0 ? -5.55 : 2.45, b = e < 0 ? -2.45 : 5.55; beam(a, b, y1 + 3.5, .42, Z + .24, 1.2, 'glyph'); cornice(a, b, y1 + 3.92, .28, .24, Z + .24); gable(a, b, y1 + 4.2, .95, Z + .16, e < 0 ? -1 : 1); }
  { const o = new Shape(), r = 1.32, seg = by(l, 16, 9, 6), half = { from: -PI / 2, sweep: PI }; o.add(lathe([[r * 1.12, 0], [r * 1.12, .16], [r, .22], [r * .98, 3.35], [r * 1.05, 3.4], [r * 1.05, 3.75], [r * 1.24, 3.95], [r * 1.24, 4.12], ...(l ? [[r * .3, 5.0]] : [[r * .98, 4.34], [r * .66, 4.72], [r * .34, 5.0]]), [.2, 5.06]], seg, { hard: 34, ...half }), 'marble', { tint: t }); s.join(o, { at: [0, y1, wallZ + .1] });
    if (l < 2) for (const a of [-1.02, -.34, .34, 1.02]) col(sin(a) * 1.36, y1, 3.4, .2, wallZ + .1 + cos(a) * 1.36);
    s.add(put(sun(.52, { l, long: .7, deep: .14 }), { at: [0, y1 + 1.95, wallZ + .1 + r * .98 - .02] }), 'gold', { tint: gold(3) });
    s.add(put(lathe(l > 1 ? [[0, -.12], [.5, 0], [0, .12]] : [[0, -.13], [.44, -.13], [.54, -.07], [.54, .07], [.44, .13], [0, .15]], by(l, 20, 10, 6), { hard: 30 }), { rot: [PI / 2, 0, 0], at: [0, y1 + 5.42, wallZ + .5] }), 'gold', { tint: gold(4) }); if (l < 2) s.add(slab([-.3, y1 + 4.9, wallZ], [.3, y1 + 5.08, wallZ + .9], .02), 'marble', { tint: t }); }
  if (l < 2) { const p = [[-7, 1.95, .5, 1]]; for (let x = -6; x < 6.5; x += by(l, 1.3, 3)) p.push([x, abs(x) > 5.6 ? 1.95 : Z + .95, R.range(.15, .5), R.range(.5, 1.1)]); p.push([7, 1.95, .5, 1]); s.add(drift(p, { seed: 14 }), 'salt', { tint: [1, 1, .98] }); }
  if (!l) heap(s, 'marble', t, R, [[3.0, .3, 1.7, .6], [3.8, 0, 2.2, .8], [2.2, 0, 2.4, .45], [4.6, 0, 2.6, .35], [-5.4, 0, 2.3, .6], [2.9, 0, 2.9, .3]]);
  return s.shade({ reach: 3, rays: 40, dark: .22 });
});

/* ================================================================ the idols that were never born */
// Stone under the point chisel: planes the size of a hand, and over them the slant of the pick. grows: how much stock is left on.
const hewn = (f, { size = .5, amp = .06, stock = .05, row = .34, seed = 1 } = {}) => (x, y, z) => { const d = f(x, y, z); if (abs(d) > .5) return d; const s = (x * .84 + y * .5 + z * .22) / row, w = s - floor(s); return d - stock + amp * facets(x, y, z, size, seed) * .6 + amp * .5 * (w < .8 ? w / .8 : (1 - w) / .2); };
const idolStone = (seed, o = {}) => white('stone', { seed, size: 1.8, foot: 0, rain: .7, dust: .7, patch: .24, ...o });
const carved = (key, f, lo, hi, cell, n, layer, tint, shade) => fine(key, () => { const o = new Shape(); o.add(carve(f, lo, hi, cell, n, { error: .0015 }), layer, { tint }); return o.shade({ rays: 28, dark: .26, ...shade }); });

// A giant freed down to his waist. Behind him the rock still holds him by the spine; the wheel of his rays is blocked out round a
// head without a face: that was to be cut last, by one man, facing the sun.
parts.idol_half = levels(l => {
  const s = new Shape(), R = rng(801), t = quarryStone(31, { size: 2, foot: .7, tide: true }), ti = idolStone(33, { tide: true });
  const f = S.blend(.32, S.ellipsoid([1.95, 1.7, 1.15], [0, 6.0, -.1]), S.ellipsoid([1.7, 2.2, 1.1], [0, 4.2, 0]), S.mirror(S.ellipsoid([.8, .7, .85], [1.95, 6.85, -.15])), S.mirror(S.limb([2.2, 6.7, -.15], [2.3, 4.7, .25], .62, .5)), S.mirror(S.limb([2.3, 4.6, .35], [1.15, 5.5, 1.35], .5, .34)), S.limb([0, 7.0, -.15], [0, 8.2, -.2], .8, .58));
  // his hood falls to the shoulders in two broad laps; within its rim the face is an egg, no more
  const rim = S.blend(.3, S.ellipsoid([1.3, 1.45, 1.2], [0, 9.35, -.35]), S.mirror(S.limb([.8, 9.3, -.25], [1.18, 6.7, .55], .55, .4)), S.limb([0, 9.2, -.8], [0, 7.2, -.8], 1.0, 1.2)), hood = S.carve(.08, rim, S.ellipsoid([.92, 1.32, 1.0], [0, 9.0, .75])), face = S.blend(.2, S.ellipsoid([.78, 1.12, .9], [0, 9.22, .0]), S.ellipsoid([.62, .8, .7], [0, 8.72, .3]));
  const disc = (x, y, z) => { const r = hypot(x, y - 9.1), a = atan2(x, y - 9.1), k = 13 / TAU * a, w = abs(k - round(k)) * 2, begun = smooth(.25, .5, a) * smooth(2.5, 2.2, a); return max(max(r - (3.25 - lerp(.75, 1.15 * w, begun)), abs(z + 1.1) - .36), 6.9 - y); };
  const keel = S.box([1.35, 2.6, .9], [0, 6, -1.6], .2), lap = S.cylinder(.92, 1.42, 1.78, [0, 0], .06), plate = (x, y, z) => lap(x, z - .12 * (y - 5.7), y - 5.7), hands = S.mirror(S.ellipsoid([.3, .42, .26], [.98, 5.62, 1.6]));
  const g = carved('idol_half', S.union(hewn(S.union(f, keel, disc), { size: .8, amp: .13, stock: .04, row: .42, seed: 3 }), hewn(hood, { size: .6, amp: .08, stock: 0, row: .36, seed: 4 }), hewn(face, { size: .5, amp: .045, stock: .0, row: .3, seed: 5 }), hewn(S.union(plate, hands), { size: .5, amp: .05, stock: 0, row: .3, seed: 7 })), [-4, 2.6, -2.3], [4, 12.4, 2.3], .105, 34000, 'stone', ti, { reach: 2.2 });
  if (l < 2) s.join(lighter(g, by(l, 7200, 1900), { hard: 32, error: by(l, .03, .08), big: 1.4 }));
  else {
    const wheel = []; for (let a = 2.35; a > -2.4; a -= PI / 13) { const k = round(a * 13 / PI), sharp = k > 1 && k < 10, q = k / 13 * PI, d = sharp ? k & 1 ? 2.15 : 3.2 : 2.55; wheel.push([sin(q) * d, max(6.8, 9.1 + cos(q) * d)]); }
    s.add(join(extrude(wheel.reverse().filter((p, i) => !(i & 1) || p[0] > .3), .7), blank()), 'stone', { at: [0, 0, -1.1], tint: ti });
    s.add(join(lump([[1.5, 2.9], [1.7, 4.2], [1.95, 6.0], [1.75, 7.0], [.8, 7.9], [0, 8.1]], 8, [0, 0, -.05], .66), bothArms(5, [1.95, 6.75, -.15, .95], [2.3, 4.75, .3, .7], [.95, 5.6, 1.4, .45]), lump([[1.4, -.14], [1.4, .14], [0, .16]], 8, [0, 5.7, 1.72], 1, [PI / 2, 0, 0]), lump([[1.5, 6.75], [1.3, 8.4], [1.3, 9.6], [.85, 10.5], [0, 10.85]], 8, [0, 0, -.4], .82), lump([[0, 7.9], [.55, 8.2], [.76, 9.2], [.5, 10.1], [0, 10.3]], 7, [0, 0, .42], .8)), 'stone', { tint: ti });
  }
  // the bed he grows out of: lifts cut away round him, a wall left standing behind
  const H = [1.5, 1.6], body = [{ y0: 0, y1: H[0], cells: [[-5.2, -2.6, 3.3], [-2.6, .4, 3.0], [.4, 2.9, 3.25], [2.9, 5.2, 2.7]].map(([x0, x1, f1], k) => ({ x0, x1, f: f1, b: 3.4, kind: ['pick', 'sawn', 'pick', 'torn'][k], bands: 1 + (k & 1), dir: 1, pitch: .34, slots: 1, crack: true, col: 1 })) }, { y0: H[0], y1: H[0] + H[1], cells: [[-5.2, -3.1, 1.6], [-3.1, 2.2, 2.35], [2.2, 3.7, 1.9], [3.7, 5.2, .3]].map(([x0, x1, f1], k) => ({ x0, x1, f: f1, b: 3.4, kind: ['pick', 'pick', 'sawn', 'torn'][k], bands: 2, dir: -1, pitch: .34, slots: 1, col: 1 })) }];
  const back = [[3.1, 5.0, -5.2, 5.2], [5.0, 6.8, -5.2, 4.0], [6.8, 8.5, -4.3, 3.1]].map(([y, y2, a, b], j) => ({ y0: y, y1: y2, cells: [[a, -1.9], [-1.9, 1.3], [1.3, b]].map(([x0, x1], k) => ({ x0, x1, f: -1.75 - .16 * j - (k === 1 ? 0 : .22), b: 3.4 - .2 * j, kind: ['pick', 'sawn', 'pick'][(k + j) % 3], bands: 2, dir: j & 1 ? 1 : -1, pitch: .36, col: 1 })) }));
  const rows = l > 1 ? [{ y0: 0, y1: 3.1, cells: [{ x0: -5.2, x1: 5.2, f: 2.3, b: 3.4, kind: 'sawn' }] }, { y0: 3.1, y1: 7.6, cells: [{ x0: -5, x1: 4, f: -1.9, b: 3.2, kind: 'sawn' }] }] : [...body, ...back];
  s.add(grain(wander(lifts(rows, l, { seed: 6, amp: .07 }), by(l, .16, .05, 0), 2.6, 27), .55), 'stone', { tint: t });
  footBank(s, l, -5.2, 5.2, 3.3, R, l > 1 ? null : body[0]); if (!l) heap(s, 'stone', t, R, [[-4.2, 3.05, .5, .8], [-3.3, 3.05, 1.0, .45], [4.3, 3.05, -.6, .7], [4.6, 0, 3.4, .9], [3.7, 0, 3.7, .5], [-1.4, 0, 3.7, .4], [3.4, 6.7, -2.6, .7]]);
  return s.shade({ reach: 3, rays: 32, dark: .36 });
});

// A face five metres long that looks at the sky, a ditch cut round it. Its left half (x < 0) is done, to the lashes; the right
// is still planes and pick marks. Chin toward +z.
parts.idol_face = levels(l => {
  const s = new Shape(), R = rng(821), t = quarryStone(37, { size: 1.5, foot: 0, rain: .3 }), K = 4.9, y0 = .55, z1 = 2.35;
  const h = head({ worn: 0, cap: true }), at = (x, y, z) => h(x / K, (z1 - z) / K, (y - y0) / K) * K, rough1 = hewn(at, { size: .95, amp: .12, stock: .13, row: .5, seed: 9 }), edge = (x, y, z) => x - .22 - .22 * noise(z * .9, 1, 0, 5) - .1 * noise(z * 3, 2, 0, 6);
  const faceF = (x, y, z) => { const a = at(x, y, z); return edge(x, y, z) < 0 ? a : rough1(x, y, z); };
  const bed = (x, y, z) => { const q = max(abs(x) - 3.55 + .25 * noise(z * .6, 0, 1, 3), abs(z) - 4.1 + .3 * noise(x * .5, 0, 2, 4), y - 1.25 - .12 * noise(x * .7, 0, z * .7, 8)), r = hypot(x / 2.35, (z + .1) / 3.15); return max(q, -(max((r - 1) * 2.3, .25 - y + .3 * smooth(.7, 1.1, r)))); };
  const f = S.union(faceF, hewn(bed, { size: 1.1, amp: .09, stock: 0, row: .55, seed: 11 }), S.box([1.4, .5, 2.4], [0, .3, -.3], .2));
  const mark = (x, y, z) => { const c = idolStone(39, { dust: .5, rain: .25, size: 1.2 })(x, y, z, 0, 1, 0), inFace = hypot(x / 2.0, (z + .3) / 2.9) < 1 && y > .7; return inFace && x < .2 ? mul(c, [1.08, 1.08, 1.08]) : mul(c, .95); };
  const g = carved('idol_face', f, [-3.95, -.06, -4.5], [3.95, 3.4, 4.5], .085, 44000, 'stone', mark, { reach: 1.6 });
  s.join(lighter(g, by(l, 5200, 1900, 170), { hard: 36, error: by(l, .03, .1, .4), n: .16, c: .12, big: 1.4 }));
  if (!l) { heap(s, 'stone', t, R, [[2.4, .5, 2.4, .5], [-2.6, .4, 2.6, .35], [2.8, 1.2, -2, .5], [3.9, 0, 1.6, .7], [-3.9, 0, -1.2, .5], [1.6, .3, 3.0, .25]], { cuts: 5 }); }
  if (l < 2) bank(s, 7, 8, .3, .7, R, { n: by(l, 5, 2) });
  return s.shade({ reach: 1.4, rays: 28, dark: .45 });
});

// One who got as far as standing. Eight metres, his limbs only guessed at, ropes still round him; he waits on his sledge block.
parts.idol_standing = levels(l => {
  const s = new Shape(), R = rng(841), ti = idolStone(43, { foot: .5, tide: true });
  const B = (h, c, r) => S.box(h, c, r), legs = S.carve(.08, B([.82, 1.95, .56], [0, 2.25, .04], .22), S.box([.045, 1.5, .4], [0, 1.9, .72], .02)), kilt = B([.94, .62, .64], [0, 3.35, .03], .16);
  const f = S.blend(.09, legs, kilt, S.blend(.2, B([1.0, .85, .58], [0, 5.05, 0], .34), B([.8, .9, .52], [0, 4.3, 0], .28)), S.mirror(B([.27, .98, .36], [1.16, 4.75, 0], .17)), S.mirror(S.move(B([.2, .2, .56], [0, 0, 0], .1), [.98, 3.98, .4], -.45, 0, 0)), B([.36, .5, .34], [0, 6.2, 0], .16));
  const skull = S.blend(.06, S.ellipsoid([.47, .68, .52], [0, 7.02, .04]), S.limb([0, 7.24, .5], [0, 6.95, .62], .05, .1), S.limb([-.26, 7.32, .42], [.26, 7.32, .42], .07), S.limb([0, 6.6, .45], [0, 5.95, .52], .17, .2)), cloth = S.carve(.06, S.blend(.12, S.ellipsoid([.74, .72, .62], [0, 7.2, -.1]), S.mirror(B([.2, .62, .3], [.62, 6.55, -.05], .12)), B([.62, .8, .22], [0, 6.6, -.42], .14)), S.ellipsoid([.5, .8, .8], [0, 6.92, .36]));
  const stump = S.box([1.35, .45, 1.15], [0, .4, 0], .08), whole = S.union(hewn(S.union(f, stump, B([.8, 2.4, .3], [0, 2.8, -.62], .08)), { size: .62, amp: .085, stock: .02, row: .3, seed: 13 }), hewn(S.union(skull, cloth), { size: .4, amp: .04, stock: .0, row: .22, seed: 15 })), broken = (x, y, z) => max(whole(x, y, z), -(S.box([.5, .4, .5], [-1.45, 5.75, .3], .05)(x, y, z)) + .06 * facets(x, y, z, .3, 5));
  const g = carved('idol_standing', broken, [-1.75, -.06, -1.45], [1.75, 8.2, 1.45], .068, 34000, 'stone', ti, { reach: 1.5 });
  if (l < 2) s.join(lighter(g, by(l, 4200, 1050), { hard: 32, error: by(l, .03, .1), big: 1.3 }));
  else s.add(join(hull([-1.35, -.05, -1.15], [1.35, .85, 1.15], [], { hide: ['bottom'] }), hull([-.82, .8, -.9], [.82, 3.9, .6], [], { hide: ['bottom'] }), hull([-1.0, 3.7, -.56], [1.0, 5.9, .58], [[1, 1, 0, 6.55], [-1, 1, 0, 6.55]]), ...[-1, 1].flatMap(e => [hull([e * 1.16 - .27, 3.78, -.36], [e * 1.16 + .27, 5.7, .36], []), hull([e * 1.0 - .2, 3.75, .3], [e * 1.0 + .2, 4.2, 1.0], [], { hide: ['back'] })]), lump([[.7, 5.85], [.84, 6.5], [.76, 7.3], [.45, 7.85], [0, 7.95]], 7, [0, 0, -.14], .74), lump([[.12, 5.85], [.42, 6.6], [.46, 7.2], [0, 7.6]], 5, [0, 0, .22], .8)), 'stone', { tint: ti });
  // the ropes: each lies on him wherever it goes round, found by feeling inward for the stone
  if (l < 2) {
    const reach = (a, y, cy) => { const dx = sin(a), dz = cos(a); let d = 2.2; while (d > .1 && broken(dx * d, y, dz * d) > .03) d -= .03; return [dx * d, y, dz * d]; }, n = by(l, 18, 9), sg = by(l, 5, 3);
    const hoop = (y, tilt, r) => tube(Array.from({ length: n + 1 }, (_, k) => { const a = k / n * TAU, p = reach(a, y + sin(a + tilt * 9) * tilt); return [...p, r]; }), sg, { cap: false, twist: 2 });
    for (const [y, q] of [[4.75, .1], [4.88, .12], [2.75, -.1], [2.62, -.08], [2.86, -.06], [6.32, .05]].slice(0, l ? 4 : 6)) s.add(hoop(y, q, by(l, .05, .06)), 'straw', { tint: mul(rope, .9) });
    const p = reach(.5, 2.7); s.add(tube([[...p, .05], [p[0] + .16, 1.9, p[2] + .2, .05], [1.35, .95, 1.3, .05], [1.62, .3, 1.55, .05], [1.85, .06, 1.8, .05], [2.15, .05, 2.05, .05], [2.36, .05, 2.4, .05], [2.36, .05, 2.75, .05], [2.2, .05, 3.0, .05], [2.24, .05, 3.3, .04]].slice(0, l ? 5 : 10), sg), 'straw', { tint: mul(rope, .9) }); const b = reach(-2.6, 4.8); s.add(tube([[...b, .05], [b[0] - .15, 3.4, b[2] - .3, .05], [b[0] - .2, 1.7, b[2] - .35, .045]], sg), 'straw', { tint: mul(rope, .9) });
  }
  if (l < 2) { bank(s, 2.8, 2.4, .35, .7, R, { n: by(l, 3, 1) }); if (!l) heap(s, 'stone', quarryStone(23, { foot: .15 }), R, [[-1.7, 0, 1.0, .5], [-1.4, 0, 1.5, .3], [1.5, 0, -1.3, .4]]); }
  return s.shade({ reach: 1.6, rays: 32, dark: .4 });
});


/* ================================================================ the quarrymen's things */
const timber = (seed, o = {}) => wood({ seed, foot: .25, tone: .95, ...o }), HEMP = mul(rope, .95);
// A few turns of rope round a pole at p, across the way it runs (d).
const lashing = (p, d, r, l, turns = 3) => { if (l) return null; const n = hypot(...d), z = d.map(v => v / n), x = abs(z[1]) < .9 ? [z[2], 0, -z[0]] : [1, 0, 0], xl = hypot(...x), u = x.map(v => v / xl), v = [z[1] * u[2] - z[2] * u[1], z[2] * u[0] - z[0] * u[2], z[0] * u[1] - z[1] * u[0]], k = 6 * turns; return tube(Array.from({ length: k + 1 }, (_, i) => { const a = i / 6 * TAU, q = (i / k - .5) * .05 * turns; return [...[0, 1, 2].map(j => p[j] + (u[j] * cos(a) + v[j] * sin(a)) * r + z[j] * q), .024]; }), 3, { cap: false }); };
const lash = (s, l, p, d, r, turns) => { const m = lashing(p, d, r, l, turns); if (m) s.add(m, 'straw', { tint: HEMP }); };
const trunk = (s, l, a, b, ra, rb, seed, seg = by(l, 6, 4, 3)) => { const n = by(l, 5, 2, 1); s.add(tube(Array.from({ length: n + 1 }, (_, k) => { const t = k / n, w = sin(t * PI) * hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * .012; return [lerp(a[0], b[0], t) + (l ? 0 : noise(t * 3, seed, 0, 3) * w), lerp(a[1], b[1], t) + (l ? 0 : noise(t * 3, seed, 5, 4) * w), lerp(a[2], b[2], t) + (l ? 0 : noise(t * 3, seed, 9, 5) * w), lerp(ra, rb, t)]; }), seg, { tile: 1.2 }), 'bark', { tint: timber(seed, { tone: 1.7 }) }); };
const beamOf = (s, lo, hi, seed, o = {}) => s.add(hull(lo, hi, [], { hide: o.hide || [] }), 'planks', { tint: timber(seed), ...o });

// A sledge with its block, hauled no further. It goes toward +z; its ropes lie out before it.
parts.quarry_sledge = levels(l => {
  const s = new Shape(), R = rng(901), t = quarryStone(47, { size: .8, foot: 0 });
  for (const e of [-1, 1]) { const run = [[-1.75, .3], [-1.7, .06], [1.35, .0], [1.8, .16], [2.05, .5], [1.92, .6], [1.62, .34], [1.3, .26], [-1.6, .3]]; s.add(put(extrude((l > 1 ? [run[1], run[2], run[4], run[7], run[8]] : run).map(p => [p[0], p[1]]), .2, { bevel: l ? 0 : .015 }), { rot: [0, -PI / 2, 0], at: [e * .62, 0, 0] }), 'planks', { tint: timber(3 + e) }); }
  if (l < 2) for (const z of [-1.35, -.5, .4, 1.2]) beamOf(s, [-.6, .27, z - .09], [.6, .4, z + .09], floor(z * 9) + 40);
  s.add(quarried(l, 1.25, 1.15, 2.3, R, { slots: false }), 'stone', { at: [0, .4, -.1], rot: [0, .04, 0], tint: t });
  if (l < 2) for (const z of [-.75, .55]) s.add(tube([[-.66, .3, z], [-.68, .8, z + .02], [-.62, 1.57, z + .03], [0, 1.6, z + .05], [.62, 1.57, z + .02], [.68, .8, z], [.66, .3, z]].map(p => [...p, .03]), by(l, 4, 3), { cap: false }), 'straw', { tint: HEMP });
  if (!l) { for (const e of [-1, 1]) s.add(tube([[e * .62, .42, 1.95, .03], [e * .55, .2, 2.4, .03], [e * .6, .035, 2.9, .03], [e * .35, .03, 3.4, .03], [e * .62, .03, 3.9, .03], [e * .5 + .2, .03, 4.3, .028]], 4), 'straw', { tint: HEMP }); s.add(tube([[.62, .42, 1.95, .035], [0, .36, 2.02, .035], [-.62, .42, 1.95, .035]], 4), 'straw', { tint: HEMP }); }
  if (l < 2) bank(s, 1.5, 3.4, .12, .3, R, { n: by(l, 3, 1) });
  return s.shade({ reach: 1, rays: 32, dark: .3 });
});
parts.quarry_rollers = levels(l => {
  const s = new Shape(), R = rng(911), q = []; for (let k = 0; k < 6; k++) q.push([(k - 2.5) * .52 + R.range(-.08, .08), .13, R.range(-.12, .12), R.range(-.09, .09)]); q.push([-.75, .37, .1, .16]); if (!l) q.push([1.75, .12, -.2, .5]);
  q.forEach(([x, y, z, a], k) => { const L = 1.15 + (k % 3) * .06, r = .125 - (k % 2) * .008; trunk(s, l, [x - sin(a) * L, y, z - cos(a) * L], [x + sin(a) * L, y, z + cos(a) * L], r, r * .93, k + 3, by(l, 8, 5, 3)); if (!l) for (const e of [-1, 1]) s.add(put(lathe([[r * .93, 0], [r * .5, .012], [0, .006]], 8), { rot: [PI / 2 * e, 0, 0], at: [0, 0, 0] }), 'planks', { at: [x + sin(a) * L * e, y, z + cos(a) * L * e], rot: [0, a, 0], tint: [2, 1.9, 1.7] }); });
  return s.shade({ reach: .6, rays: 32, dark: .3 });
});

// The great hoist: two trunks that meet at the top like a pair of compasses, leaning out over the work (+z) and held by ropes
// behind; between their feet the drum and its spokes; a block still hangs a hand above the ground.
parts.quarry_crane = levels(l => {
  const s = new Shape(), R = rng(921), top = [0, 8.6, 2.2], t = quarryStone(53, { size: .8, foot: 0 });
  for (const e of [-1, 1]) { trunk(s, l, [e * 2.35, 0, 0], [e * .1, 9.0, 2.32], .23, .15, 5 + e); if (l < 2) s.add(slab([e * 2.35 - .45, 0, -.45], [e * 2.35 + .45, .22, .45], l ? 0 : .03, { hide: ['bottom'] }), 'planks', { tint: timber(8) }); }
  if (l < 2) { for (const y of [8.3, 8.55]) s.add(tube(Array.from({ length: by(l, 13, 7) }, (_, k) => { const a = k / by(l, 12, 6) * TAU; return [cos(a) * .36, y + sin(a) * .05, 2.13 + (y - 8.3) * .25 + sin(a) * .24, .04]; }), 3, { cap: false }), 'straw', { tint: HEMP }); }
  // the drum: it turns in two forks on the inner side of the feet; two spokes at each end, leaning apart, never through it
  trunk(s, l, [-1.95, 1.15, .32], [1.95, 1.15, .32], .15, .15, 21, by(l, 9, 5, 3)); if (!l) for (const x of [-1.3, 1.3]) for (const [k, a] of [[0, -.85], [1, .7]]) { s.add(pole([[x, 1.15, .32, .045], [x + .05, 1.15 + cos(a) * .75, .32 + sin(a) * .75, .035]], 5), 'planks', { tint: timber(k) }); }
  if (!l) s.add(tube(Array.from({ length: 43 }, (_, k) => { const a = k / 6 * TAU; return [-.3 + k * .0145, 1.15 + cos(a) * .185, .32 + sin(a) * .185, .035]; }), 3, { cap: false }), 'straw', { tint: HEMP }); else s.add(tube([[-.3, 1.15, .32, .2], [.3, 1.15, .32, .2]], by(l, 6, 6, 4)), 'straw', { tint: HEMP });
  // ropes: up from the drum over the head and down to the stone; two stays to pegs far behind
  const rp = (pts, r = .035) => s.add(tube(pts.map(p => [...p, r]), by(l, 4, 3, 3), { cap: false }), 'straw', { tint: HEMP }), hook = [0, 2.35, 2.42];
  rp([[.1, 1.33, .4], [.03, 5, 1.4], [0, 8.42, 2.42]]); for (const x of l ? [0] : [-.09, .09]) rp([[x, 8.4, 2.44], [x, 3.0, 2.43]]);
  for (const e of [-1, 1]) { rp(l ? [[0, 8.6, 2.1], [e * 3.1, .1, -4.6]] : [[0, 8.6, 2.1], [e * .95, 5.7, -.1], [e * 2.1, 2.7, -2.5], [e * 3.1, .1, -4.6]], by(l, .035, .035, .05)); if (l < 2) s.add(pole([[e * 3.05, -.1, -4.5, .09], [e * 3.25, .6, -4.85, .07]], 5), 'planks', { tint: timber(2) }); }
  if (l < 2) { s.add(put(lathe([[0, -.13], [.24, -.13], [.17, 0], [.24, .13], [0, .13]], by(l, 10, 6), { hard: 30 }), { rot: [0, 0, PI / 2], at: [0, 2.85, 2.43] }), 'planks', { tint: timber(4) }); for (const x of [-.17, .17]) s.add(hull([x - .03, 2.45, 2.35], [x + .03, 3.1, 2.51]), 'planks', { tint: timber(5) }); }
  s.add(quarried(l, 1.5, .95, 1.15, R, { slots: false }), 'stone', { at: [0, .3, 2.4], rot: [.03, .35, .05], tint: t });
  if (l < 2) for (const [x, z] of [[-.7, 2.1], [.72, 2.65], [-.45, 2.85], [.42, 1.95]]) rp([hook, [x * .95, 1.29, z], [x * .9, .3, z]], .03); if (!l) heap(s, 'stone', t, R, [[1.2, 0, 2.9, .35], [-1.2, 0, 1.9, .28], [.7, 0, 3.3, .2], [-.9, 0, 3.2, .16]], { cuts: 5 });
  return s.shade({ reach: 1.4, rays: 32, dark: .34 });
});

// A causeway of rubble the blocks were dragged up, packed between two rough kerbs, sleepers across it. It rises toward -z to 2.9 m,
// so that it leans on a cliff_step. (The ground of this world is flat: nobody walks up it.)
parts.quarry_ramp = levels(l => {
  const s = new Shape(), R = rng(931), t = quarryStone(59, { size: 1.1, foot: .25 }), W = 2.1, L = 5.2, H = 2.9, y = z => H * clamp((L - z) / (2 * L)), n = by(l, 10, 5, 1), wb = z => W + .45 + y(z) * .28;
  const m = blank(), P = (x, z, k) => { const h = y(z); return [x, k ? 0 : h * (1 - .03 * abs(x)) + (l > 1 ? 0 : .09 * noise(x * 1.7, z * 1.7, 0, 5)), z]; }, xs = l > 1 ? [-W, W] : [-W, -W / 2.6, W / 2.8, W];
  for (let k = 0; k < n; k++) { const z0 = L - 2 * L * k / n, z1 = L - 2 * L * (k + 1) / n; for (let i = 0; i + 1 < xs.length; i++) poly(m, [P(xs[i], z0), P(xs[i + 1], z0), P(xs[i + 1], z1), P(xs[i], z1)], R.range(.9, 1.06)); for (const e of [-1, 1]) { const q = [[e * W, P(e * W, z0)[1], z0], [e * wb(z0), 0, z0], [e * wb(z1), 0, z1], [e * W, P(e * W, z1)[1], z1]]; poly(m, e > 0 ? q : q.reverse(), .85); } }
  poly(m, [[wb(-L), 0, -L], [-wb(-L), 0, -L], [-W, H * .94, -L], [W, H * .94, -L]], .85); s.add(m, 'stone', { tint: t });
  if (l < 2) for (const e of [-1, 1]) for (let z = L - .5; z > -L + .2; z -= by(l, .78, 1.7)) { const h = y(z), k = by(l, R.range(.5, .85), 1.3); for (let v = 0; v < max(1, h * by(l, 1.15, .7)); v++) s.add(rock(k * R.range(.9, 1.3), k * R.range(.7, .95), k * R.range(.9, 1.3), R, { cuts: by(l, 6, 4), sunk: 0 }), 'stone', { at: [e * (lerp(wb(z), W, v / max(1, h * 1.15)) - .12), max(0, v * .72 - .05), z + R.range(-.2, .2)], rot: [R.range(-.2, .2), R() * 6, R.range(-.2, .2)], tint: t }); }
  if (!l) { for (let z = L - 1.2; z > -L + .5; z -= 1.15) trunk(s, 1, [-W + .35, y(z) + .06, z + R.range(-.08, .08)], [W - .35, y(z) + .07, z + R.range(-.08, .08)], .11, .1, floor(z * 7) + 50, 5); heap(s, 'stone', t, R, [[2.9, 0, 4.6, .4], [-2.8, 0, 4.9, .3], [3.6, 0, -1, .5], [-3.5, 0, 1.4, .45], [0, .05, 5.4, .25]], { cuts: 5 }); }
  if (l < 2) for (const e of [-1, 1]) { const p = []; for (let z = 5; z > -5.1; z -= by(l, 2, 5)) p.push([e * (wb(z) - .1), e > 0 ? z : -z, R.range(.1, .4), R.range(.4, .8)]); s.add(drift(e > 0 ? p : p.map(q => [-(wb(q[1]) - .1), q[1], q[2], q[3]]), { seed: 3 }), 'salt', { tint: [1, 1, .98] }); }
  return s.shade({ reach: 1.6, rays: 32, dark: .3 });
});

// Bound poles leaning on a face (the face is behind it, at z = -.9, 6 m high). The ledgers run up and down in a zigzag from foot to
// head of the next pole and end where they are tied, and no way of planks runs on past a pole that stands higher, so nothing here is crossed.
parts.quarry_scaffold = levels(l => {
  const s = new Shape(), R = rng(941), xs = [-2.6, -.85, .9, 2.6], at = (k, y) => { const t = y / 6.1; return [xs[k] + (k - 1.5) * -.05 * t, y, lerp(.85, -.72, t)]; };
  xs.forEach((x, k) => { const h = [6.1, 5.7, 4.78, 5.4][k], a = at(k, 0), b = at(k, h); trunk(s, l, [a[0], -.05, a[2]], b, .095, .06, 60 + k); });
  const web = [[0, .5, 1, 2.35], [1, 2.35, 2, .75], [2, .75, 3, 2.5], [0, 2.9, 1, 4.5], [1, 4.5, 2, 3.0], [2, 3.0, 3, 4.6]];
  if (l < 2) web.forEach(([i, a, j, b], k) => { const p = at(i, a), q = at(j, b); trunk(s, l, [p[0], p[1], p[2] + .11], [q[0], q[1], q[2] + .11], .055, .05, 70 + k); lash(s, l, [p[0], p[1], p[2] + .05], [0, 6.1, -1.57], .125, 3); lash(s, l, [q[0], q[1], q[2] + .05], [0, 6.1, -1.57], .12, 3); });
  // two hanging ways for the feet, planks laid between the poles and the stone, on short bearers
  for (const [y, i, j] of [[2.55, 0, 1], [4.75, 1, 3]]) { const a = at(i, y), b = at(j, y), z = a[2]; for (let q = 0; q < by(l, 3, 1); q++) { const w = by(l, .24, .78); beamOf(s, [a[0] + .08 + R() * .06, y + .06, z - .16 - q * .26 - w], [b[0] - .08 - R() * .06, y + .11, z - .16 - q * .26], 80 + q); } if (!l) for (const k of [i, j]) { const p = at(k, y); s.add(pole([[p[0] + .1, y + .01, p[2] + .06, .05], [p[0] + .1, y + .03, -.88, .045]], 5), 'bark', { tint: timber(9, { tone: 1.6 }) }); } }
  if (!l) { const p = at(2, 4.7); s.add(tube([[p[0], 4.7, p[2] + .1, .022], [p[0] + .02, 3, p[2] + .3, .022], [p[0], .9, p[2] + .35, .022]], 3), 'straw', { tint: HEMP }); s.add(basket(l, R), 'straw', { at: [p[0], .45, p[2] + .35], scale: .8, tint: [1, .95, .85] }); heap(s, 'stone', quarryStone(3, { foot: .1 }), R, [[-1.8, 0, .9, .3], [-1.4, 0, 1.1, .2], [1.8, 0, .9, .25], [.2, 4.86, -.35, .18]], { cuts: 5 }); }
  return s.shade({ reach: 1, rays: 24, dark: .4 });
});
function basket(l, R) { return lathe(l > 1 ? [[.2, 0], [.3, .4], [.0, .36]] : [[0, .01], [.2, 0], [.25, .13], [.24, .15], [.31, .37], [.33, .42], [.28, .41], [.25, .3], [0, .29]].filter((_, i) => !l || i !== 3), by(l, 9, 6, 5), { hard: 35 }); }
parts.chip_baskets = levels(l => {
  const s = new Shape(), R = rng(951), t = quarryStone(61, { size: .5, foot: 0 }), f = (x, z, tip, k) => { const o = new Shape(); o.add(basket(l, R), 'straw', { tint: (x2, y) => mul([1.05, .95, .8], lerp(.75, 1.05, smooth(0, .3, y))) }); if (l < 2) for (let q = 0; q < by(l, 4, 3); q++) { const a = q * 2.4, d = .18 * sqrt(q / 4); o.add(rock(.16, .13, .14, R, { cuts: 2 }), 'stone', { at: [cos(a) * d, .28 + (.2 - d) * .4, sin(a) * d], rot: [R(), R() * 6, R()], scale: by(l, 1, 1.7), tint: t }); } if (!l) for (const e of [-1, 1]) o.add(tube([[e * .3, .38, -.09, .016], [e * .39, .51, 0, .018], [e * .3, .38, .09, .016]], 3), 'straw', { tint: HEMP }); s.join(o, { at: [x, tip ? .29 : 0, z], rot: tip ? [0, k, 1.5] : [0, k, .03], scale: 1.05 }); };
  f(-.5, 0, false, .4); f(.15, -.28, false, 1.9); if (l < 2) f(.42, .32, true, -.5); else s.add(basket(l, R), 'straw', { at: [.45, 0, .3] });
  if (l < 2) for (let q = 0; q < by(l, 5, 3); q++) s.add(rock(.16, .1, .14, R, { cuts: 2 }), 'stone', { at: [.1 - q * .05 + R() * .25, -.01, .42 + R() * .35 - q * .02], rot: [0, R() * 6, 0], tint: t });
  return s.shade({ reach: .5, rays: 32, dark: .3 });
});
const mallet = (l, k) => { const o = new Shape(); o.add(lathe([[0, 0], [.085, 0], [.1, .04], [.105, .16], [.09, .24], [0, .25]].slice(l ? 1 : 0, l ? 5 : 6), by(l, 9, 5), { hard: 40 }), 'planks', { at: [0, .4, 0], tint: timber(k, { tone: .9, foot: 0 }) }); o.add(pole([[0, 0, 0, .021], [0, .42, 0, .024]], by(l, 6, 3)), 'planks', { tint: timber(k + 2, { tone: 1.2, foot: 0 }) }); return o; };
// Two mallets, points and a square left lying on a flat stone, as they were put down that day.
parts.quarry_tools = levels(l => {
  const s = new Shape(), R = rng(961), t = quarryStone(67, { size: .5, foot: .06 }); s.add(put(quarried(l, 1.3, .32, .8, R, { slots: false, pitch: .16, amp: .02 }), { at: [0, 0, 0], rot: [0, .1, 0] }), 'stone', { tint: t }); if (l > 1) return s.shade({ reach: .4 });
  s.join(mallet(l, 1), { at: [.1, .345, -.17], rot: [0, .3, 1.4] }); s.join(mallet(l, 5), { at: [.8, .02, .3], rot: [0, 1.2, 1.4] }); 
  for (const [x, z, a, h] of [[.1, .15, .3, .36], [.2, .19, .42, .32], [.32, .2, .2, .4], [.05, -.2, -1.0, .34]].slice(0, by(l, 4, 2))) s.add(put(tube([[0, 0, 0, .006], [0, .07, 0, .017], [0, h, 0, .017], [0, h + .01, 0, .022]], by(l, 6, 3)), { rot: [0, a, PI / 2], at: [x, .345, z] }), 'iron', { tint: [1.5, 1.4, 1.35] });
  if (!l) { s.add(tube(Array.from({ length: 15 }, (_, k) => { const a = k * .72; return [.42 + cos(a) * (.12 + k * .001), .34 + k * .0035, -.2 + sin(a) * .12, .014]; }), 3), 'straw', { tint: HEMP }); heap(s, 'stone', t, R, [[-.75, 0, .4, .13], [-.6, 0, .55, .09], [.4, 0, .6, .1], [-.05, .32, -.05, .06], [-.15, .32, .2, .05]], { cuts: 4 }); }
  return s.shade({ reach: .5, rays: 40, dark: .32 });
});
// A row of wedges driven into the living stone along a line; the crack has begun to run.
parts.wedge_row = levels(l => {
  const s = new Shape(), R = rng(971), t = quarryStone(71, { size: .7, foot: .05 }), h = .42; s.add(wander(lifts([{ y0: 0, y1: h, cells: [{ x0: -1.4, x1: -.3, f: .52, b: .5, kind: 'pick', dir: 1, bands: 1, pitch: .17, col: 1 }, { x0: -.3, x1: 1.4, f: .44, b: .55, kind: 'torn', dir: 1, bands: 1, pitch: .17, col: 1.03 }] }], l, { seed: 3, amp: .03 }), l ? 0 : .05, .7, 9), 'stone', { tint: t }); if (l > 1) return s.shade({ reach: .5 });
  const z = x => .06 * sin(x * 3) - .02; for (let k = 0; k < 7; k++) { const x = -1.17 + k * .39, y = h - .05 + (k > 3 ? .02 : .07) + R() * .03; s.add(hull([-.05, 0, -.028], [.05, .17, .028], [[0, .12, 1, .028, 1], [0, .12, -1, .028, 1]]), k % 3 ? 'planks' : 'iron', { at: [x, y, z(x)], rot: [R.range(-.12, .12), .1, R.range(-.1, .1)], tint: k % 3 ? timber(k, { foot: 0 }) : [1.5, 1.4, 1.35] }); }
  if (!l) for (let k = 0; k < 6; k++) { const a = -1.12 + k * .39, b = a + .29, m = blank(), y = x => h + .012; poly(m, [[a, y(a), z(a) + .012], [b, y(b), z(b) + .012], [b, y(b), z(b) - .012], [a, y(a), z(a) - .012]], .12); s.add(m, 'stone', { tint: t }); }
  if (!l) { s.join(mallet(l, 3), { at: [.9, .02, .75], rot: [0, .4, 1.4] }); heap(s, 'stone', t, R, [[-.6, 0, .65, .16], [-.35, 0, .72, .1], [.3, 0, .62, .12]], { cuts: 4 }); }
  if (l < 2) bank(s, 2.8, 1, .1, .24, R, { n: by(l, 4, 1) });
  return s.shade({ reach: .5, rays: 32, dark: .3 });
});
// What came off all of it.
parts.chip_heap = levels(l => {
  const s = new Shape(), R = rng(981), t = quarryStone(73, { size: .7, foot: .1 }), seg = by(l, 11, 7, 5), hh = (x, z) => .78 * max(0, 1 - hypot(x / 1.45, z / 1.2)) ** .8;
  const cone = warp(lathe([[1.5, -.04], [1.05, .26], [.55, .58], [.18, .76], [0, .8]], seg, { hard: 10 }), (x, y, z) => { const k = 1 + (l > 1 ? .1 : .22) * noise(x * 1.4, 0, z * 1.4, 7); return [x * k, y * (1 + .25 * noise(x * 2, 1, z * 2, 8)), z * .85 * k]; }, 20); s.add(cone, 'stone', { tint: (...q) => mul(t(...q), .82) });
  if (l < 2) for (let k = 0; k < by(l, 34, 9); k++) { const a = k * 2.4, d = sqrt((k + .5) / by(l, 34, 9)) * 1.38, x = cos(a) * d, z = sin(a) * d * .84, q = R.range(.16, .34) * by(l, 1, 1.6); s.add(rock(q * 1.3, q * .7, q, R, { cuts: by(l, 5, 3), sunk: 0 }), 'stone', { at: [x, hh(x, z) * .9 - q * .15, z], rot: [z * .5 + R.range(-.3, .3), R() * 6, -x * .5 + R.range(-.3, .3)], tint: t }); }
  return s.shade({ reach: .6, rays: 32, dark: .3 });
});

// Where they slept at noon: a cloth-and-reed roof on poles, leaning on nothing now, low behind and high in front (+z). Under it a
// bench, a jar, straw. Lamp: on the hook under the front beam at [.9, 1.85, .95].
parts.quarry_leanto = levels(l => {
  const s = new Shape(), R = rng(991), W = 2.1, zf = 1.25, zb = -1.35, hf = 2.45, hb = 1.45, y = z => lerp(hb, hf, (z - zb) / (zf - zb));
  for (const [x, z, h] of [[-W, zf, hf], [0, zf, hf], [W, zf, hf], [-W, zb, hb], [W, zb, hb]]) { trunk(s, l, [x + R.range(-.05, .05), -.05, z], [x, h + .1, z], .075, .06, floor(x * 5 + z * 9) + 30); }
  if (l < 2) { trunk(s, l, [-W - .25, hf, zf + .1], [W + .3, hf - .04, zf + .1], .065, .055, 91); trunk(s, l, [-W - .2, hb, zb - .1], [W + .25, hb + .03, zb - .1], .06, .05, 92); if (!l) for (const x of [-W, 0, W]) lash(s, l, [x, hf - .01, zf + .05], [0, 1, 0], .11, 3); }
  // the roof sags between its rafters, straw on it, eaten at one corner
  const nu = by(l, 14, 4, 1), nv = by(l, 5, 2, 1), rag = (u, v) => l > 1 ? 0 : (.3 * noise(u * 19, v * 2, 0, 5)), at = (u, v) => { const x = lerp(-W - .35, W + .35, u), z = lerp(zf + .5, zb - .4, v) + rag(u, v) * (v < .01 || v > .99 ? 1 : 0); return [x, y(z) + .12 - .1 * sin(u * PI * 2) ** 2 * sin(v * PI) + (l ? 0 : .025 * noise(u * 12, v * 8, 0, 3)), z]; };
  const m = blank(); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { if (!l && (i === nu - 1 && j < 1 || i === nu - 1 && j === 1)) continue; const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => at(a / nu, b / nv)); poly(m, p, R.range(.85, 1.08), [0, .4, -1]); poly(m, p.map(q => [q[0], q[1] - .12, q[2]]).reverse(), .6, [0, .4, -1]); }
  s.add(m, 'straw', { tint: (x, yy, z, nx, ny) => mul(ny > 0 ? mix([1.15, 1.1, 1.05], [1.9, 2, 2], smooth(0, .5, noise(x * 1.2, 0, z * 1.2, 5))) : [.9, .82, .7], 1) });
  { const e = blank(), edge = (a, b) => quad2(e, [a, b, [b[0], b[1] - .12, b[2]], [a[0], a[1] - .12, a[2]]], .8), lim = l ? nu : nu - 1; for (let i = 0; i < lim; i++) edge(at(i / nu, 0), at((i + 1) / nu, 0)); if (l < 2) { for (let i = 0; i < nu; i++) edge(at(i / nu, 1), at((i + 1) / nu, 1)); for (let j = 0; j < nv; j++) edge(at(0, j / nv), at(0, (j + 1) / nv)); if (!l) { edge(at((nu - 1) / nu, 0), at((nu - 1) / nu, 1 / nv)); edge(at((nu - 1) / nu, 1 / nv), at((nu - 1) / nu, 2 / nv)); edge(at((nu - 1) / nu, 2 / nv), at(1, 2 / nv)); for (let j = 2; j < nv; j++) edge(at(1, j / nv), at(1, (j + 1) / nv)); } } s.add(e, 'straw', { tint: [1.2, 1.1, .95] }); }
  if (!l) {
    for (let k = 0; k < 5; k++) { const x = lerp(-W + .1, W - .1, k / 4); trunk(s, 1, [x, y(zf + .3) - .09, zf + .3], [x + .04, y(zb - .25) - .07, zb - .25], .045, .04, 95 + k, 5); }
    s.add(put(quarried(0, 1.7, .4, .45, R, { slots: false, pitch: .17, amp: .02 }), { at: [-.7, 0, -.75], rot: [0, .05, 0] }), 'stone', { tint: quarryStone(5, { size: .5, foot: .05 }) }); s.add(urn(0), 'earth', { at: [1.45, 0, -.8], scale: .85, tint: [1.7, 1.35, 1.1] }); s.add(put(basket(0, R), { at: [1.0, 0, -.95] }), 'straw', { tint: [1, .9, .8] });
    s.add(put(lathe([[.95, -.02], [.6, .1], [.25, .16], [0, .17]], 9), { at: [.35, 0, .0], scale: [1, 1, .6] }), 'straw', { tint: [1.1, 1, .8] }); s.add(pole([[.9, 2.36, 1.34, .012], [.9, 1.95, 1.3, .012]], 3), 'iron');
  }
  if (l < 2) s.add(drift([[-2.3, -1.5, .2, .4], [-1.2, -1.55, .3, .5], [.2, -1.55, .55, .9], [1.4, -1.55, .5, .8], [2.3, -1.5, .3, .5]], { seed: 8 }), 'salt', { tint: [1, 1, .98] });
  return s.shade({ reach: 1.4, rays: 40, dark: .3 });
});

await build(parts);
