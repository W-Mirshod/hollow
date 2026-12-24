// The Hollow: the workshop for the plain's shapes. Small modelling tools (no Blender needed) used by build/*.mjs:
// polygons (box, slab, lathe, tube, extrude, sheet), sculpture (signed distance fields, meshed and thinned), a Shape
// that joins meshes under named surfaces with tint, glow and sway, shade baked per vertex, and the part file pack.mjs reads.
//
// A mesh is { p: [x, y, z ...], n: [...], uv: [...] in metres, i: [...] }. Metres, y up, the front toward +z, the foot at y = 0.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { THREE, BVH, MeshoptSimplifier, core, io, PARTS_DIR, REPO, REALM } from './tools.mjs';

// The tileable surfaces, and how many metres one repeat covers. Every material name in a part file is one of these
// (or the name of an atlas skin, for scanned props with a texture of their own: see scans.mjs). Another world has these
// and up to eight of its own (textures/<realm>/<name>/), named in scripts/<realm>/tiles.mjs:
//   export const TILE = { marble: 2.4, bronze: 1.5 };       metres a repeat
//   export const METAL = { bronze: .9 };                    how much of a metal a surface is (none when not named)
const own = path.join(REPO, 'scripts', REALM, 'tiles.mjs'), more = REALM !== 'plain' && fs.existsSync(own) ? await import(pathToFileURL(own).href) : {};
export const OWN = Object.freeze({ ...more.TILE }), METAL = Object.freeze({ ...more.METAL });
export const TILE = Object.freeze({
  stone: 2.2,     // carved, weathered limestone: headstones, tombs, statues, the cathedral
  rock: 5,        // raw dark basalt: the Crown, menhirs, cliffs, boulders
  wall: 3,        // old plaster fallen from masonry
  brick: 2,       // sooted brick
  slate: 2,       // roof slates (rows run along u)
  planks: 2,      // weathered boards (the boards run along v)
  bark: 1.2,      // dead bark (grain runs along v)
  iron: 1.5,      // rusted iron, flaked paint
  bone: 1.6,      // old bone, chalk and ivory
  cloth: 1.2,     // burial linen, sacking, canvas
  earth: 2.5,     // turned clay with roots and small stones
  straw: 1.5,     // straw, thatch, dead reed (stalks run along v)
  ...OWN
});

/* ---------------------------------------------------------------- numbers */
export function rng(seed = 1) { let a = seed >>> 0; const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.range = (lo, hi) => lo + f() * (hi - lo); f.pick = l => l[Math.floor(f() * l.length)]; return f; }
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const h3 = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Smooth 3D value noise, -1..1.
export function noise(x, y, z, seed = 1) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h);
  const c = (a, b, d) => h3(i + a, j + b, k + d, seed);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
export function fbm(x, y, z, seed = 1, octaves = 4) { let a = .5, s = 0, t = 0; for (let o = 0; o < octaves; o++) { s += noise(x, y, z, seed + o) * a; t += a; a *= .5; x *= 2.03; y *= 2.03; z *= 2.03; } return s / t; }
export const ridged = (x, y, z, seed = 1, octaves = 4) => { let a = .5, s = 0, t = 0; for (let o = 0; o < octaves; o++) { s += (1 - Math.abs(noise(x, y, z, seed + o))) * a; t += a; a *= .5; x *= 2.07; y *= 2.07; z *= 2.07; } return s / t * 2 - 1; };

/* ---------------------------------------------------------------- polygons */
const mesh = () => ({ p: [], n: [], uv: [], i: [] });
const V = (m, p, n, uv) => { m.p.push(...p); m.n.push(...n); m.uv.push(...uv); return m.p.length / 3 - 1; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// A flat face from its corners (anticlockwise seen from its front); texture laid flat on it, `along` = the direction of v.
export function face(m, pts, along) {
  const n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  let v = along || (Math.abs(n[1]) > .9 ? [0, 0, -1] : [0, 1, 0]); const u = norm(cross(v, n)); v = cross(n, u);
  const id = pts.map(p => V(m, p, n, [p[0] * u[0] + p[1] * u[1] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]]));
  for (let k = 2; k < id.length; k++) m.i.push(id[0], id[k - 1], id[k]);
  return m;
}
// A block w x h x d standing on y = 0, centred in x and z; bevel: metres shaved off its edges (its corners catch light).
export function box(w, h, d, bevel = 0, { along } = {}) {
  const m = mesh(), x = w / 2, z = d / 2, b = Math.min(bevel, w / 2.01, h / 2.01, d / 2.01);
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], half = [x, h / 2, z];
  const P = v => [v[0], v[1] + h / 2, v[2]];
  for (const n of dirs) {
    const a = n.findIndex(v => v), u = (a + 1) % 3, w2 = (a + 2) % 3, s = n[a];
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const o = [0, 0, 0]; o[a] = s * half[a]; o[u] = p * (half[u] - b); o[w2] = q * (half[w2] - b); return P(o); });
    face(m, s > 0 ? c : c.reverse(), along);
  }
  if (b > 0) {
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const t of [-1, 1]) {     // twelve edges
      const u = (a + 1) % 3, w2 = (a + 2) % 3, q = (l, eu, ew) => { const o = [0, 0, 0]; o[a] = l * (half[a] - b); o[u] = s * (half[u] - eu); o[w2] = t * (half[w2] - ew); return P(o); };
      const c = [q(-1, 0, b), q(1, 0, b), q(1, b, 0), q(-1, b, 0)]; face(m, s * t > 0 ? c.reverse() : c, along); fix(m, c, a, s, t, u, w2);
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const s = [sx, sy, sz], c = [0, 1, 2].map(k => P(s.map((v, j) => v * (half[j] - (j === k ? 0 : b))))); face(m, sx * sy * sz > 0 ? c : c.reverse(), along);
    }
  }
  return m;
}
function fix(m, c, a, s, t, u, w2) {                       // (an edge's face must look outward: turn it if it does not)
  const k = m.i.length - 6, v = m.i[k] * 3, n = [m.n[v], m.n[v + 1], m.n[v + 2]]; if (n[u] * s + n[w2] * t > 0) return;
  for (let j = k; j < m.i.length; j += 3) [m.i[j + 1], m.i[j + 2]] = [m.i[j + 2], m.i[j + 1]];
  const from = Math.min(...m.i.slice(k)) * 3; for (let j = from; j < m.n.length; j++) m.n[j] = -m.n[j];
}
// A profile [[radius, y], ...] from foot to top turned round y. Corners sharper than `hard` degrees stay sharp.
export function lathe(profile, seg = 16, { hard = 40, squash = 1, tile = 1, from = 0, sweep = Math.PI * 2 } = {}) {
  const m = mesh(), full = sweep > 6.28, max = Math.max(...profile.map(p => p[0])), reps = Math.max(1, Math.round(max * sweep / tile));
  const cs = Math.cos(hard * Math.PI / 180), dirs = profile.slice(1).map((p, k) => { const dx = p[0] - profile[k][0], dy = p[1] - profile[k][1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  let run = 0;
  for (let k = 0; k < dirs.length; k++) {
    const a = profile[k], b = profile[k + 1], d = dirs[k], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const na = k && dirs[k - 1][0] * d[0] + dirs[k - 1][1] * d[1] > cs ? norm([dirs[k - 1][0] + d[0], dirs[k - 1][1] + d[1], 0]) : d;
    const nb = k + 1 < dirs.length && dirs[k + 1][0] * d[0] + dirs[k + 1][1] * d[1] > cs ? norm([dirs[k + 1][0] + d[0], dirs[k + 1][1] + d[1], 0]) : d;
    const base = m.p.length / 3;
    for (let s = 0; s <= seg; s++) {
      const t = from + s / seg * sweep, c = Math.sin(t), e = Math.cos(t), u = s / seg * reps * tile;
      for (const [q, nn, v] of [[a, na, run], [b, nb, run + len]]) V(m, [c * q[0], q[1], e * q[0] * squash], norm([c * nn[0], nn[1], e * nn[0] / squash]), [u, v]);
    }
    for (let s = 0; s < seg; s++) { const o = base + s * 2; if (a[0] > 1e-5) m.i.push(o, o + 2, o + 1); if (b[0] > 1e-5) m.i.push(o + 1, o + 2, o + 3); }
    run += len;
  }
  return m;
}
export const cylinder = (r, h, seg = 12, { top = r, caps = true, tile = 1 } = {}) => lathe([...(caps ? [[0, 0]] : []), [r, 0], [top, h], ...(caps ? [[0, h]] : [])], seg, { tile });
// A tube along points [[x, y, z, radius], ...]: branches, ribs, ropes. seg round it; u wraps in whole tiles.
export function tube(points, seg = 6, { tile = 1, cap = true, twist = 0 } = {}) {
  const m = mesh(), n = points.length; let run = 0, side = null;
  const big = Math.max(...points.map(p => p[3])), reps = Math.max(1, Math.round(big * 6.283 / tile));
  for (let k = 0; k < n; k++) {
    const p = points[k], a = points[Math.max(0, k - 1)], b = points[Math.min(n - 1, k + 1)], d = norm(sub(b, a));
    if (!side) side = norm(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); else side = norm(sub(side, d.map(v => v * (side[0] * d[0] + side[1] * d[1] + side[2] * d[2]))));
    const up = cross(d, side); if (k) run += Math.hypot(...sub(p, points[k - 1]).slice(0, 3));
    for (let s = 0; s <= seg; s++) {
      const t = s / seg * Math.PI * 2 + twist * run, c = Math.cos(t), e = Math.sin(t), o = [0, 1, 2].map(j => side[j] * c + up[j] * e);
      V(m, [p[0] + o[0] * p[3], p[1] + o[1] * p[3], p[2] + o[2] * p[3]], o, [s / seg * reps * tile, run]);
    }
  }
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < seg; s++) { const o = k * (seg + 1) + s, q = o + seg + 1; m.i.push(o, o + 1, q, o + 1, q + 1, q); }
  if (cap) for (const k of [0, n - 1]) {
    if (points[k][3] < .004) continue;
    const d = norm(sub(points[k ? k : 1], points[k ? k - 1 : 0])).map(v => k ? v : -v), c = V(m, points[k].slice(0, 3), d, [0, 0]), base = m.p.length / 3;
    for (let s = 0; s <= seg; s++) { const o = (k * (seg + 1) + s) * 3; V(m, [m.p[o], m.p[o + 1], m.p[o + 2]], d, [m.p[o] - points[k][0], m.p[o + 2] - points[k][2]]); }
    for (let s = 0; s < seg; s++) k ? m.i.push(c, base + s, base + s + 1) : m.i.push(c, base + s + 1, base + s);
  }
  return m;
}
// A flat outline [[x, y], ...] (anticlockwise, holes clockwise in `holes`) pushed `depth` metres along z, centred on it.
export function extrude(outline, depth, { holes = [], bevel = 0 } = {}) {
  const s = new THREE.Shape(outline.map(p => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p))));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2 + bevel);
  return boxUV(soup(g));
}
// A sheet: fn(u, v) -> [x, y, z] over a grid (cloth, roofs, sails); both sides when `double`.
export function sheet(fn, nu, nv, { width = 1, height = 1, double = true } = {}) {
  const m = mesh();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) V(m, fn(i / nu, j / nv), [0, 0, 1], [i / nu * width, j / nv * height]);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; m.i.push(a, b, c, b, c + 1, c); }
  Object.assign(m, normals(m, 180));
  if (double) { const k = m.p.length / 3, t = m.i.length; m.p.push(...m.p); m.uv.push(...m.uv); m.n.push(...m.n.map(v => -v)); for (let q = 0; q < t; q += 3) m.i.push(m.i[q] + k, m.i[q + 2] + k, m.i[q + 1] + k); }
  return m;
}
const soup = g => { const q = g.index ? g : g, a = q.attributes, m = mesh(); m.p = Array.from(a.position.array); m.n = Array.from(a.normal.array); m.uv = new Array(m.p.length / 3 * 2).fill(0); m.i = q.index ? Array.from(q.index.array) : m.p.length ? Array.from({ length: m.p.length / 3 }, (_, k) => k) : []; return m; };
export const fromThree = soup;

/* ---------------------------------------------------------------- changing a mesh */
// Moves, turns (radians, YXZ) and scales (a number or [x, y, z]); returns a new mesh.
export function put(m, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
  const s = Array.isArray(scale) ? scale : [scale, scale, scale], M = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')), new THREE.Vector3(...s));
  const N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), o = { ...m, p: new Array(m.p.length), n: new Array(m.n.length), uv: m.uv.slice(), i: m.i.slice() };
  for (let k = 0; k < m.p.length; k += 3) { v.set(m.p[k], m.p[k + 1], m.p[k + 2]).applyMatrix4(M); o.p[k] = v.x; o.p[k + 1] = v.y; o.p[k + 2] = v.z; v.set(m.n[k], m.n[k + 1], m.n[k + 2]).applyMatrix3(N).normalize(); o.n[k] = v.x; o.n[k + 1] = v.y; o.n[k + 2] = v.z; }
  if (s[0] * s[1] * s[2] < 0) for (let k = 0; k < o.i.length; k += 3) [o.i[k + 1], o.i[k + 2]] = [o.i[k + 2], o.i[k + 1]];
  return o;
}
// Moves every vertex: fn(x, y, z, nx, ny, nz) -> [x, y, z]; then normals are made anew.
export function warp(m, fn, hard = 60) { const o = { ...m, p: m.p.slice(), n: m.n.slice(), uv: m.uv.slice(), i: m.i.slice() }; for (let k = 0; k < o.p.length; k += 3) { const v = fn(o.p[k], o.p[k + 1], o.p[k + 2], o.n[k], o.n[k + 1], o.n[k + 2]); o.p[k] = v[0]; o.p[k + 1] = v[1]; o.p[k + 2] = v[2]; } return normals(o, hard); }
// Cuts every triangle's long edges until none is longer than `max` metres (so it can be warped, or take baked shade).
export function split(m, max) {
  let guard = 0; m = { ...m, p: m.p.slice(), n: m.n.slice(), uv: m.uv.slice(), i: m.i.slice() };
  for (;;) {
    const mid = new Map(), out = []; let cut = false;
    const half = (a, b) => { const key = a < b ? a * 1e7 + b : b * 1e7 + a; let v = mid.get(key); if (v === undefined) { v = m.p.length / 3; for (const [l, n] of [[m.p, 3], [m.n, 3], [m.uv, 2]]) for (let j = 0; j < n; j++) l.push((l[a * n + j] + l[b * n + j]) / 2); mid.set(key, v); } return v; };
    const len = (a, b) => Math.hypot(m.p[a * 3] - m.p[b * 3], m.p[a * 3 + 1] - m.p[b * 3 + 1], m.p[a * 3 + 2] - m.p[b * 3 + 2]) > max;
    for (let k = 0; k < m.i.length; k += 3) {
      let t = [m.i[k], m.i[k + 1], m.i[k + 2]]; const e = [len(t[0], t[1]), len(t[1], t[2]), len(t[2], t[0])], c = e[0] + e[1] + e[2];
      if (!c) { out.push(...t); continue; } cut = true;
      if (c === 3) { const a = half(t[0], t[1]), b = half(t[1], t[2]), d = half(t[2], t[0]); out.push(t[0], a, d, a, t[1], b, d, b, t[2], a, b, d); continue; }
      while (!(c === 1 ? e[0] : e[0] && e[1])) { t = [t[1], t[2], t[0]]; e.push(e.shift()); }
      const a = half(t[0], t[1]); if (c === 1) out.push(t[0], a, t[2], a, t[1], t[2]); else { const b = half(t[1], t[2]); out.push(a, t[1], b, t[0], a, b, t[0], b, t[2]); }
    }
    m.i = out; if (!cut || ++guard > 12) return m;
  }
}
// The great stones cast no shadow, on themselves neither, and the sun stands low behind the northern ones: left alone, it
// would catch the flank of every column through solid rock, in slivers of white. So a corner's normal leans toward the way
// that whole side of the cliff looks, and what contrast the columns lose is painted on (one flank darker than the other).
export function lean(s, by, side = null, flank = .2) {
  for (const g of s.groups.values()) for (let v = 0; v < g.p.length / 3; v++) {
    const o = v * 3, f = side ? side(g.p[o], g.p[o + 1], g.p[o + 2], g.n[o + 2]) : [g.p[o] / 420, 0, g.p[o + 2] / 100], l = Math.hypot(...f) || 1, paint = 1 - flank * g.n[o] * Math.sign(f[2] || 1) + .05 * g.n[o + 1];
    const n = [0, 1, 2].map(k => g.n[o + k] + f[k] / l * by), q = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) { g.n[o + k] = n[k] / q; g.c[v * 4 + k] *= paint; }
  }
  return s;
}
// Fresh normals: faces meeting at less than `hard` degrees are smoothed together.
export function normals(m, hard = 40) {
  const T = m.i.length / 3, fn = [], at = new Map(), cs = Math.cos(hard * Math.PI / 180), key = v => Math.round(m.p[v * 3] * 2e3) + ',' + Math.round(m.p[v * 3 + 1] * 2e3) + ',' + Math.round(m.p[v * 3 + 2] * 2e3);
  const P = v => [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]];
  for (let t = 0; t < T; t++) { const [a, b, c] = [P(m.i[t * 3]), P(m.i[t * 3 + 1]), P(m.i[t * 3 + 2])]; fn.push(cross(sub(b, a), sub(c, a))); for (let k = 0; k < 3; k++) { const q = key(m.i[t * 3 + k]); let l = at.get(q); if (!l) at.set(q, l = []); l.push(t); } }
  const o = { ...m, p: [], n: [], uv: [], i: [], c: m.c ? [] : undefined, w: m.w ? [] : undefined }, made = new Map();
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const v = m.i[t * 3 + k], f = norm(fn[t]); let s = [0, 0, 0];
    for (const q of at.get(key(v))) { const g = norm(fn[q]); if (g[0] * f[0] + g[1] * f[1] + g[2] * f[2] >= cs) s = [s[0] + fn[q][0], s[1] + fn[q][1], s[2] + fn[q][2]]; }
    s = norm(s); const id = v + '|' + Math.round(s[0] * 200) + ',' + Math.round(s[1] * 200) + ',' + Math.round(s[2] * 200); let j = made.get(id);
    if (j === undefined) { j = o.p.length / 3; o.p.push(...P(v)); o.n.push(...s); o.uv.push(m.uv[v * 2], m.uv[v * 2 + 1]); if (m.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); if (m.w) o.w.push(m.w[v]); made.set(id, j); }
    o.i.push(j);
  }
  return o;
}
// Texture laid on in metres from the side each face looks to (for sculpture and rough stone).
export function boxUV(m) {
  const o = { ...m, p: [], n: [], uv: [], i: [], c: m.c ? [] : undefined, w: m.w ? [] : undefined }, made = new Map(), P = v => [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]];
  for (let t = 0; t < m.i.length; t += 3) {
    const q = [m.i[t], m.i[t + 1], m.i[t + 2]], s = [0, 1, 2].map(j => m.n[q[0] * 3 + j] + m.n[q[1] * 3 + j] + m.n[q[2] * 3 + j]), a = s.map(Math.abs), ax = a[1] > a[0] && a[1] > a[2] ? 1 : a[0] > a[2] ? 0 : 2;
    for (const v of q) { const id = v * 3 + ax; let j = made.get(id); if (j === undefined) { const p = P(v); j = o.p.length / 3; o.p.push(...p); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(...(ax === 1 ? [p[0], -p[2] * Math.sign(s[1] || 1)] : ax === 0 ? [-p[2] * Math.sign(s[0]), p[1]] : [p[0] * Math.sign(s[2] || 1), p[1]])); if (m.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); if (m.w) o.w.push(m.w[v]); made.set(id, j); } o.i.push(j); }
  }
  return o;
}
// Fewer triangles, keeping the form (meshoptimizer). `count`: how many triangles to aim for.
export function thin(m, count, error = .02) {
  if (m.i.length / 3 <= count) return m;
  const p = Float32Array.from(m.p), at = Float32Array.from(m.n), [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(m.i), p, 3, at, 3, [.35, .35, .35], null, count * 3, error, []);
  return compact({ ...m, i: Array.from(idx) });
}
export function compact(m) { const map = new Map(), o = { ...m, p: [], n: [], uv: [], i: [], c: m.c ? [] : undefined, w: m.w ? [] : undefined }; for (const v of m.i) { let j = map.get(v); if (j === undefined) { j = o.p.length / 3; map.set(v, j); o.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(m.uv[v * 2], m.uv[v * 2 + 1]); if (m.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); if (m.w) o.w.push(m.w[v]); } o.i.push(j); } return o; }

/* ---------------------------------------------------------------- sculpture: signed distance fields */
// A field is f(x, y, z) -> metres to the surface, negative inside. Combine them, then carve() makes the mesh.
export const S = {
  sphere: (r, c = [0, 0, 0]) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r,
  ellipsoid: (r, c = [0, 0, 0]) => (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const k = Math.hypot(x / r[0], y / r[1], z / r[2]), q = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return q > 0 ? k * (k - 1) / q : -Math.min(...r); },
  box: (h, c = [0, 0, 0], round = 0) => (x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + round, b = Math.abs(y - c[1]) - h[1] + round, d = Math.abs(z - c[2]) - h[2] + round; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - round; },
  // from a to b, radius ra to rb (a tapered limb)
  limb: (a, b, ra, rb = ra) => { const d = sub(b, a), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1; return (x, y, z) => { const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l); return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - lerp(ra, rb, t); }; },
  cylinder: (r, y0, y1, c = [0, 0], round = 0) => (x, y, z) => { const a = Math.hypot(x - c[0], z - c[1]) - r + round, b = Math.max(y0 - y, y - y1) + round; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - round; },
  torus: (R, r, c = [0, 0, 0]) => (x, y, z) => Math.hypot(Math.hypot(x - c[0], z - c[2]) - R, y - c[1]) - r,
  plane: (n, d) => (x, y, z) => x * n[0] + y * n[1] + z * n[2] - d,
  union: (...f) => (x, y, z) => { let d = 1e9; for (const g of f) { const v = g(x, y, z); if (v < d) d = v; } return d; },
  blend: (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let j = 1; j < f.length; j++) { const v = f[j](x, y, z), h = clamp(.5 + .5 * (v - d) / k); d = lerp(v, d, h) - k * h * (1 - h); } return d; },
  cut: (f, ...g) => (x, y, z) => { let d = f(x, y, z); for (const c of g) d = Math.max(d, -c(x, y, z)); return d; },
  carve: (k, f, ...g) => (x, y, z) => { let d = f(x, y, z); for (const c of g) { const v = -c(x, y, z), h = clamp(.5 - .5 * (v - d) / k); d = lerp(v, d, h) + k * h * (1 - h); } return d; },   // a cut with a soft lip
  both: (...f) => (x, y, z) => { let d = -1e9; for (const g of f) d = Math.max(d, g(x, y, z)); return d; },
  shell: (f, t) => (x, y, z) => Math.abs(f(x, y, z)) - t,
  rough: (f, amp, size, seed = 1, oct = 3) => (x, y, z) => { const d = f(x, y, z); return d > amp * 3 || d < -amp * 3 ? d : d + fbm(x / size, y / size, z / size, seed, oct) * amp; },
  move: (f, at, yaw = 0, pitch = 0, roll = 0, s = 1) => { const q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).elements; return (x, y, z) => { x -= at[0]; y -= at[1]; z -= at[2]; return f((q[0] * x + q[1] * y + q[2] * z) / s, (q[4] * x + q[5] * y + q[6] * z) / s, (q[8] * x + q[9] * y + q[10] * z) / s) * s; }; },
  bend: (f, fn) => (x, y, z) => f(...fn(x, y, z)),                // fn undoes the bend: a point in the world -> where it was
  mirror: f => (x, y, z) => f(Math.abs(x), y, z)
};
// Meshes a field inside [min, max] with cells of `cell` metres (surface nets: smooth, few slivers), then thins it to
// about `count` triangles. Fields should be near true distances for a clean surface.
export function carve(f, min, max, cell, count = 0, { error = .015, hard = 0, floor = false } = {}) {
  const g = floor ? (x, y, z) => Math.max(f(x, y, z), -y) : f;     // floor: cut flat at y = 0 (its underside is dropped)
  const N = [0, 1, 2].map(k => Math.ceil((max[k] - min[k]) / cell) + 1), [nx, ny, nz] = N, D = new Float32Array(nx * ny * nz), I = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) { const v = g(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell); D[I(i, j, k)] = v; const skip = Math.floor((Math.abs(v) - cell * 3) / cell / 1.5); if (skip > 1) for (let s = 0; s < skip && i + 1 < nx; s++) D[I(++i, j, k)] = v; } }
  const m = mesh(), id = new Int32Array(nx * ny * nz).fill(-1), E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = []; let sign = 0; for (let q = 0; q < 8; q++) { const v = D[I(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; c.push(v); if (v < 0) sign |= 1 << q; }
    if (!sign || sign === 255) continue; let n = 0, p = [0, 0, 0];
    for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); for (let q = 0; q < 3; q++) p[q] += (a >> q & 1) + ((b >> q & 1) - (a >> q & 1)) * t; n++; }
    const w = [min[0] + (i + p[0] / n) * cell, min[1] + (j + p[1] / n) * cell, min[2] + (k + p[2] / n) * cell], e = cell * .35;
    id[I(i, j, k)] = V(m, w, norm([g(w[0] + e, w[1], w[2]) - g(w[0] - e, w[1], w[2]), g(w[0], w[1] + e, w[2]) - g(w[0], w[1] - e, w[2]), g(w[0], w[1], w[2] + e) - g(w[0], w[1], w[2] - e)]), [0, 0]);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = D[I(i, j, k)] < 0;
    for (let ax = 0; ax < 3; ax++) {
      const o = [i, j, k]; o[ax]++; const b = D[I(...o)] < 0; if (a === b) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, q = (du, dv) => { const c = [i, j, k]; c[u] -= du; c[v] -= dv; return id[I(...c)]; }, l = [q(0, 0), q(1, 0), q(1, 1), q(0, 1)]; if (l.includes(-1)) continue;
      if (!a) l.reverse(); m.i.push(l[0], l[1], l[2], l[0], l[2], l[3]);
    }
  }
  let r = m;
  if (floor) { const keep = []; for (let t = 0; t < r.i.length; t += 3) if (Math.max(r.p[r.i[t] * 3 + 1], r.p[r.i[t + 1] * 3 + 1], r.p[r.i[t + 2] * 3 + 1]) > min[1] + cell * 0 + .02) keep.push(r.i[t], r.i[t + 1], r.i[t + 2]); r = compact({ ...r, i: keep }); }
  if (count) r = thin(r, count, error);
  if (hard) r = normals(r, hard);
  return boxUV(r);
}

/* ---------------------------------------------------------------- a part */
// Joins meshes under named surfaces. add(mesh, layer, { at, rot, scale, tint, glow, sway }):
//   tint   [r, g, b] multiplier (linear, about .4 to 1.4), or fn(x, y, z, nx, ny, nz) -> [r, g, b] (moss, soot, damp)
//   glow   0..1 (or fn): gives its own light, brighter as night falls (embers, windows, eyes)
//   sway   0..1 (or fn): how far the wind moves it (cloth, reeds, twigs)
export class Shape {
  constructor() { this.groups = new Map(); }
  add(m, layer, { at, rot, scale, tint = [1, 1, 1], glow = 0, sway = 0 } = {}) {
    if (at || rot || scale) m = put(m, { at, rot, scale });
    let g = this.groups.get(layer); if (!g) this.groups.set(layer, g = { p: [], n: [], uv: [], c: [], w: [], i: [] });
    const base = g.p.length / 3, k = 1 / (TILE[layer] || 1);
    for (let v = 0; v < m.p.length / 3; v++) {
      const a = [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2], m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]], t = typeof tint === 'function' ? tint(...a) : tint;
      g.p.push(a[0], a[1], a[2]); g.n.push(a[3], a[4], a[5]); g.uv.push(m.uv[v * 2] * k, m.uv[v * 2 + 1] * k);
      const o = m.c ? m.c.slice(v * 4, v * 4 + 4) : [1, 1, 1, 0];
      g.c.push(t[0] * o[0], t[1] * o[1], t[2] * o[2], Math.max(o[3], typeof glow === 'function' ? glow(...a) : glow)); g.w.push(m.w ? m.w[v] : typeof sway === 'function' ? sway(...a) : sway);
    }
    for (const v of m.i) g.i.push(v + base);
    return this;
  }
  join(other, o = {}) { for (const [layer, g] of other.groups) { const k = TILE[layer] || 1; this.add({ p: g.p, n: g.n, uv: g.uv.map(v => v * k), i: g.i, c: g.c, w: g.w }, layer, o); } return this; }
  get triangles() { let n = 0; for (const g of this.groups.values()) n += g.i.length / 3; return n; }
  get bounds() { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const g of this.groups.values()) for (let k = 0; k < g.p.length; k++) { a[k % 3] = Math.min(a[k % 3], g.p[k]); b[k % 3] = Math.max(b[k % 3], g.p[k]); } return { min: a, max: b, size: b.map((v, k) => v - a[k]) }; }
  // Bakes how much sky each vertex sees into its tint. reach: metres; dark: the least light left; ground: the earth hides half the sky.
  shade({ rays = 48, reach = 2, dark = .28, ground = true, bias = .02 } = {}) {
    const g = new THREE.BufferGeometry(), p = [], idx = []; for (const q of this.groups.values()) { const b = p.length / 3; for (const v of q.p) p.push(v); for (const v of q.i) idx.push(v + b); }
    if (ground) { const b = p.length / 3, r = 1e3; p.push(-r, -.01, -r, r, -.01, -r, r, -.01, r, -r, -.01, r); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
    const bvh = new BVH.MeshBVH(g), ray = new THREE.Ray(), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(1, 0, 0), dirs = [];
    for (let k = 0; k < rays; k++) { const u = (k + .5) / rays, f = k * 2.399963; dirs.push([Math.sqrt(u) * Math.cos(f), Math.sqrt(u) * Math.sin(f), Math.sqrt(1 - u)]); }
    for (const q of this.groups.values()) for (let v = 0; v < q.p.length / 3; v++) {
      n.set(q.n[v * 3], q.n[v * 3 + 1], q.n[v * 3 + 2]); t.copy(Math.abs(n.y) < .9 ? up : side).cross(n).normalize(); b.copy(n).cross(t);
      let open = 0;
      for (const d of dirs) { ray.origin.set(q.p[v * 3], q.p[v * 3 + 1], q.p[v * 3 + 2]).addScaledVector(n, bias); ray.direction.set(0, 0, 0).addScaledVector(t, d[0]).addScaledVector(b, d[1]).addScaledVector(n, d[2]).normalize(); const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, reach); open += hit ? (hit.distance / reach) ** 2 * .7 : 1; }
      const k = dark + (1 - dark) * open / rays; for (let j = 0; j < 3; j++) q.c[v * 4 + j] *= k;
    }
    return this;
  }
}

// Writes parts/<name>.glb: one node '<name>@<lod>' a level of detail given (pack.mjs makes the missing ones by thinning).
// Colours may go above 1 in tint: they are stored halved (pack.mjs and the shader know).
export async function write(name, shapes, dir = PARTS_DIR) {
  if (!Array.isArray(shapes)) shapes = [shapes];
  const doc = new core.Document(), buf = doc.createBuffer(), scene = doc.createScene(), mats = new Map();
  shapes.forEach((s, lod) => {
    const me = doc.createMesh(name);
    for (const [layer, g] of s.groups) {
      if (!g.i.length) continue;
      let mat = mats.get(layer); if (!mat) mats.set(layer, mat = doc.createMaterial(layer));
      const A = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
      me.addPrimitive(doc.createPrimitive().setMaterial(mat).setIndices(A('SCALAR', Uint32Array.from(g.i)))
        .setAttribute('POSITION', A('VEC3', Float32Array.from(g.p))).setAttribute('NORMAL', A('VEC3', Float32Array.from(g.n))).setAttribute('TEXCOORD_0', A('VEC2', Float32Array.from(g.uv)))
        .setAttribute('COLOR_0', A('VEC4', Float32Array.from(g.c, (v, k) => k % 4 === 3 ? clamp(v) : clamp(v / 2)))).setAttribute('_SWAY', A('SCALAR', Float32Array.from(g.w))));
    }
    scene.addChild(doc.createNode(name + '@' + lod).setMesh(me));
  });
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name + '.glb'), tmp = file + '.' + process.pid; fs.writeFileSync(tmp, await io().writeBinary(doc)); fs.renameSync(tmp, file);
  const b = shapes[0].bounds; console.log(name.padEnd(20), shapes.map(s => String(s.triangles)).join(' / ').padEnd(22), 'triangles', b.size.map(v => v.toFixed(2)).join(' x '), 'm', 'foot', b.min[1].toFixed(2), [...shapes[0].groups.keys()].join(' '));
}
// Runs a builder file: `parts` maps a name to fn() -> Shape or [lod0, lod1, lod2]. With names on the command line only those are built.
export async function build(parts) { const want = process.argv.slice(2).filter(a => !a.startsWith('-')); for (const [name, make] of Object.entries(parts)) if (!want.length || want.some(w => name === w || w.endsWith('*') && name.startsWith(w.slice(0, -1)))) await write(name, await make()); }
