// The Hollow: Helion's remains and small things. What lies on the ground everywhere: rubble, bones, what pilgrims carried,
// what the sea left, what the last living put up, and a few things one would rather not have looked at closely.
//
//   /home/user/helion-tools/build remains [name ...]
//
// How these are made: colours are asked for as the eye should see them (rgb below) and divided by the mean colour of the
// surface they lie on, so run this again when a surface was painted anew. Every colour goes through old(): the same stains,
// the same dust on whatever looks up and the same salt round every foot, so that sixty things from sixty places read as
// having lain through the same drowning. Stones are cut out of blocks by planes (stone), soft things carved (carve), heaps
// laid piece by piece; the furthest level is a hood of a few triangles drawn over the finished heap, in its own mean
// colours (hood), or thinned from it (lighter).
import fs from 'node:fs';
import path from 'node:path';
import { THREE, BVH, MeshoptSimplifier, REPO, sharp } from '../../plain/tools.mjs';
import { Shape, S, box, lathe, tube, sheet, face, fromThree, put, warp, normals, boxUV, thin, compact, carve, extrude, split, TILE, rng, noise, fbm, ridged, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const { PI, sin, cos, abs, hypot, max, min, round, floor, atan2, sqrt } = Math, TAU = PI * 2;

/* ---------------------------------------------------------------- colour */
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, rgb = (r, g, b) => [lin(r / 255), lin(g / 255), lin(b / 255)];
const mix = (a, b, k) => { k = clamp(k); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }, mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const MEAN = { marble: rgb(206, 200, 187), plaster: rgb(204, 198, 185), glyph: rgb(200, 194, 180), salt: rgb(222, 219, 211), coral: rgb(206, 200, 188), verdigris: rgb(88, 112, 98), gold: rgb(168, 128, 66), hull: rgb(58, 52, 46) };
for (const name of Object.keys(TILE)) {
  const f = ['helion', 'plain'].flatMap(r => [512, 1024].map(q => path.join(REPO, 'public/textures', r, name, `c-${q}.webp`))).find(p => fs.existsSync(p));
  if (f) try { const d = await sharp(f).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer(), s = [0, 0, 0]; for (let k = 0; k < d.length; k++) s[k % 3] += lin(d[k] / 255); MEAN[name] = s.map(v => v / (d.length / 3)); } catch (e) { /* being painted this very moment */ }
  if (!MEAN[name]) MEAN[name] = [.2, .2, .2];
}
// A tint that makes `layer` look the colour fn gives (linear), or one plain colour. keep: how much of the surface's own hue stays.
const paint = (layer, fn, keep = .15) => { const m = MEAN[layer], g = (m[0] + m[1] + m[2]) / 3, d = m.map(v => lerp(v, g, keep)); return (...a) => { const c = typeof fn === 'function' ? fn(...a) : fn; return [min(2, c[0] / d[0]), min(2, c[1] / d[1]), min(2, c[2] / d[2])]; }; };
const SALT = rgb(228, 224, 214), IVORY = rgb(208, 200, 184), CHALK = rgb(218, 212, 198), DUST = rgb(202, 194, 178), STAIN = rgb(138, 122, 102), SHADE = rgb(92, 84, 74), RAW = rgb(178, 164, 142);
const BONE = rgb(212, 198, 168), BONE_OLD = rgb(160, 138, 106), HOLE = [.012, .01, .009], WOOD = rgb(150, 138, 120), WOOD_DARK = rgb(86, 74, 62), RUST = rgb(112, 70, 48), RUST_DARK = rgb(60, 42, 34), LINEN = rgb(190, 180, 160), LEATHER = rgb(104, 80, 60), ROPE = rgb(150, 132, 104);
const TILE_RED = rgb(150, 92, 66), RED = rgb(140, 22, 14), GOLD = rgb(204, 170, 104), BRONZE = rgb(96, 118, 102), BROWN = rgb(92, 70, 48), KELP = rgb(34, 31, 28), WAX = rgb(214, 200, 168);
// The one weather everything here has been through. base: a colour or fn(x, y, z, nx, ny, nz); dust: on what looks up; foot:
// how high the salt has climbed (0: it does not stand on the ground); stain: runs down what stands; mottle: unevenness; size:
// how large the thing is (the marks go by it).
const old = (layer, base, { seed = 1, dust = .55, foot = .1, stain = .35, mottle = .3, size = .5, keep = .15 } = {}) => paint(layer, (x, y, z, nx, ny, nz) => {
  const q = 1 / size; let c = typeof base === 'function' ? base(x, y, z, nx, ny, nz) : base;
  c = mul(c, 1 + mottle * fbm(x * 2.1 * q, y * 2.1 * q, z * 2.1 * q, seed, 3) * 1.5);
  c = mix(c, mul(c, .5), stain * smooth(0, .6, noise((x + z * .7) * 6 * q, y * .9 * q, (z - x * .7) * 6 * q, seed + 5)) * (1 - abs(ny)));
  c = mix(c, DUST, dust * smooth(.15, .95, ny) * smooth(-.5, .35, fbm(x * 3 * q, y * 3 * q, z * 3 * q, seed + 7, 2)));
  if (foot > 0) c = mix(c, SALT, .9 * smooth(foot, foot * .15, y + foot * .6 * noise(x * 4 * q, 0, z * 4 * q, seed + 3)));
  return c;
}, keep);

/* ---------------------------------------------------------------- tools */
const blank = () => ({ p: [], n: [], uv: [], i: [] }), P3 = (m, v) => [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const shift = (m, R) => { const u = R() * 3, v = R() * 3; return { ...m, uv: m.uv.map((q, k) => q + (k & 1 ? v : u)) }; };
const merge = (...l) => { const o = blank(); for (const m of l) { const b = o.p.length / 3; o.p.push(...m.p); o.n.push(...m.n); o.uv.push(...m.uv); for (const v of m.i) o.i.push(v + b); } return o; };
// What planes [nx, ny, nz, d] (n . p <= d) leave of a big block: a convex stone with crisp edges, few triangles.
function cut(planes) {
  const B = 9; let F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(n => { const u = unit(cross3(abs(n[1]) > .5 ? [0, 0, 1] : [0, 1, 0], n)), v = cross3(n, u); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add3(add3(mul(n, B), u, a * B), v, b * B)); });
  for (const [a, b, c, d] of planes) {
    const n = [a, b, c], edge = [], next = [];
    for (const p of F) {
      const o = [], e = p.map(q => dot(q, n) - d);
      for (let k = 0; k < p.length; k++) { const j = (k + 1) % p.length; if (e[k] <= 1e-7) o.push(p[k]); if (e[k] < -1e-7 && e[j] > 1e-7 || e[k] > 1e-7 && e[j] < -1e-7) { const t = e[k] / (e[k] - e[j]), q = add3(p[k], sub3(p[j], p[k]), t); o.push(q); edge.push(q); } else if (abs(e[k]) <= 1e-7) edge.push(p[k]); }
      if (o.length > 2) next.push(o);
    }
    if (edge.length > 2) {
      const m = mul(edge.reduce((s, q) => add3(s, q), [0, 0, 0]), 1 / edge.length), u = unit(cross3(abs(b) > .9 ? [1, 0, 0] : [0, 1, 0], n)), v = cross3(n, u), l = edge.map(q => [atan2(dot(sub3(q, m), v), dot(sub3(q, m), u)), q]).sort((p, q) => p[0] - q[0]).map(q => q[1]), cap = l.filter((q, k) => hypot(...sub3(q, l[(k + 1) % l.length])) > 1e-4);
      if (cap.length > 2) next.push(cap);
    }
    F = next;
  }
  const m = blank(); for (const p of F) face(m, p); return m;
}
// A stone w x h x d round the origin, its faces a little out of true and `chips` of its corners struck off. broken: that
// many of its sides are rough breaks, slanting in.
function stone(R, w, h, d, { chips = 2, tilt = .05, broken = 0, deep = .25 } = {}) {
  const H = [w / 2, h / 2, d / 2], pl = []; for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const n = [(R() - .5) * tilt * 2, (R() - .5) * tilt * 2, (R() - .5) * tilt * 2]; n[a] = s; pl.push([...unit(n), H[a]]); }
  const strike = (n, k) => { n = unit(n); pl.push([...n, (abs(n[0]) * H[0] + abs(n[1]) * H[1] + abs(n[2]) * H[2]) * k]); };
  for (let k = 0; k < broken; k++) { const a = R() * TAU; strike([cos(a), (R() - .5) * 1.2, sin(a)], 1 - deep * (.6 + R())); }
  for (let k = 0; k < chips; k++) { const e = R(), n = [R() < .5 ? -1 : 1, R() < .3 ? -1 : 1, R() < .5 ? -1 : 1].map((v, j) => v * (.35 + R()) / (.25 + H[j] / max(...H))); if (e < .5) n[floor(e * 6)] *= .1; strike(n, .8 + R() * .12); }
  return shift(cut(pl), R);
}
// Turns a mesh, sets its lowest point `sink` below y at x, z, and drops the faces nobody will see (they look down on the ground).
function rest(m, x, z, { yaw = 0, pitch = 0, roll = 0, y = 0, sink = 0, open = true } = {}) {
  m = put(m, { rot: [pitch, yaw, roll] }); let low = 1e9; for (let k = 1; k < m.p.length; k += 3) low = min(low, m.p[k]);
  m = put(m, { at: [x, y - low - sink, z] }); if (!open || y > .02) return m;
  const i = []; for (let t = 0; t < m.i.length; t += 3) if (max(P3(m, m.i[t])[1], P3(m, m.i[t + 1])[1], P3(m, m.i[t + 2])[1]) > .012) i.push(m.i[t], m.i[t + 1], m.i[t + 2]); return compact({ ...m, i });
}
// A mound: its middle, rings and a rim that dips into the ground. high(x, z) metres; reach(a): how far its rim lies at angle a.
function mound(high, reach, seg = 9, rings = [.38, .74, 1], { sink = .007, at = [0, 0], cover = null } = {}) {
  const m = blank(), add = (x, z, y) => { m.p.push(at[0] + x, y, at[1] + z); m.n.push(0, 1, 0); m.uv.push(x, -z); return m.p.length / 3 - 1; };
  const mid = add(0, 0, high(0, 0)); let last = null;
  rings.forEach((r, k) => { const ring = []; for (let s = 0; s < seg; s++) { const a = (s + (k & 1) * .5) / seg * TAU, q = reach(a) * r, x = cos(a) * q, z = sin(a) * q; ring.push(add(x, z, r >= 1 ? -sink : high(x, z))); }
    for (let s = 0; s < seg; s++) { const a = ring[s], b = ring[(s + 1) % seg]; if (!last) m.i.push(mid, b, a); else { const o = k & 1 ? 0 : 1, c = last[(s + (o ? 0 : 0)) % seg], d = last[(s + 1) % seg]; if (k & 1) m.i.push(c, d, a, d, b, a); else m.i.push(c, b, a, c, d, b); } } last = ring; });
  if (cover) for (let v = 0; v < m.p.length / 3; v++) { const c = cover(m.p[v * 3], m.p[v * 3 + 2]); if (c !== undefined) m.p[v * 3 + 1] = c; }
  return normals(m, 75);
}
// A skirt of salt blown against something, rx x rz metres and h high; seg corners.
const drift = (rx, rz, h, seg, seed = 1, o = {}) => { const wob = a => 1 + .22 * noise(cos(a) * 1.7, sin(a) * 1.7, seed, seed), reach = a => wob(a) / hypot(cos(a) / rx, sin(a) / rz); return mound((x, z) => { const q = hypot(x / rx, z / rz); return h * smooth(1.02, .1, q) * (1 + .35 * noise(x / rx * 2, z / rz * 2, 3, seed)); }, reach, seg, o.rings || (seg > 7 ? [.55, 1] : [1]), o); };
const salty = (seed = 1, size = .6) => old('salt', SALT, { seed, dust: 0, foot: 0, stain: 0, mottle: .16, size });
// Fewer triangles for a finished shape, all its surfaces competing for them together, form, normals and paint alike.
function lighter(s, count, { error = .08, n = .2, c = .2, hard = 0, loose = count < 500 } = {}) {
  const p = [], at = [], idx = [], range = [];
  for (const [layer, g] of s.groups) { const b = p.length / 3, m = g.p.length / 3; for (const v of g.p) p.push(round(v * 2e4) / 2e4 + 0); for (let v = 0; v < m; v++) at.push(g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2], g.c[v * 4], g.c[v * 4 + 1], g.c[v * 4 + 2]); for (const v of g.i) idx.push(v + b); range.push([layer, g, b, b + m]); }
  let [r] = s.triangles <= count ? [idx] : MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), Float32Array.from(p), 3, Float32Array.from(at), 6, [n, n, n, c, c, c], null, count * 3, error, loose ? ['Prune', 'Permissive'] : ['Prune']);
  if (r.length > count * 3.9) [r] = MeshoptSimplifier.simplifySloppy(Uint32Array.from(idx), Float32Array.from(p), 3, null, count * 3, 1);
  const o = new Shape(); for (const [layer, g, a, b] of range) { const i = []; for (let k = 0; k < r.length; k += 3) if (r[k] >= a && r[k] < b) i.push(r[k] - a, r[k + 1] - a, r[k + 2] - a); if (!i.length) continue; let m = compact({ ...g, i }); if (hard) m = normals(m, hard); o.groups.set(layer, m); } return o;
}
// The same thing from far off: a hood of seg x rings over it, its height and its mean colour read from the finished shape by
// rays from above. top: how much of the highest point a cell keeps (1 all, 0 its mean); jag: how unevenly, for stones.
function hood(s, { seg = 8, rings = [.5, 1], layer = 'plaster', top = .6, rim = .92, y = 0, jag = 0, dim = .9 } = {}) {
  const p = [], idx = [], who = []; for (const [l, g] of s.groups) { const b = p.length / 3; for (const v of g.p) p.push(v); for (let k = 0; k < g.i.length; k++) { idx.push(g.i[k] + b); if (k % 3 === 0) who.push([l, g, g.i[k], g.i[k + 1], g.i[k + 2]]); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(idx); const bvh = new BVH.MeshBVH(geo, { indirect: true }), ray = new THREE.Ray(), { min: lo, max: hi } = s.bounds, cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  const reach = Array.from({ length: seg }, (_, k) => { let r = 0; const a = k / seg * TAU; for (let v = 0; v < p.length; v += 3) { const x = p[v] - cx, z = p[v + 2] - cz, d = x * cos(a) + z * sin(a), e = abs(-x * sin(a) + z * cos(a)); if (d > 0 && e < d * .5 + .02) r = max(r, d); } return r * rim; });
  const look = (x, z) => { ray.origin.set(x, hi[1] + 1, z); ray.direction.set(0, -1, 0); const h = bvh.raycastFirst(ray, THREE.DoubleSide); if (!h) return null; const [l, g, a, b, c] = who[h.faceIndex], q = [0, 1, 2].map(j => (g.c[a * 4 + j] + g.c[b * 4 + j] + g.c[c * 4 + j]) / 3 * MEAN[l][j]); return [hi[1] + 1 - h.distance, q, (g.c[a * 4 + 3] + g.c[b * 4 + 3] + g.c[c * 4 + 3]) / 3]; };
  const at = (x, z, w) => { let n = 0, m = 0, t = y, c = [0, 0, 0], gl = 0; for (let k = 0; k < 24; k++) { const a = k * 2.4, r = w * sqrt((k + .5) / 24), h = look(x + cos(a) * r, z + sin(a) * r); if (!h) continue; n++; m += h[0]; t = max(t, h[0]); c = add3(c, h[1]); gl += h[2]; } return n ? [lerp(m / n, t, clamp(top + jag * 1.6 * noise(x * 5.3 / w, z * 5.3 / w, 1, 9))), mul(c, dim / n), gl / n] : [y, null, 0]; };
  const m = blank(), col = [], add = (x, z, w, down) => { const [h, c, g] = at(x, z, w); m.p.push(x, down ? -.02 : h, z); m.n.push(0, 1, 0); m.uv.push(x, -z); col.push([c, g]); return m.p.length / 3 - 1; }, mean = reach.reduce((a, b) => a + b, 0) / seg, mid = add(cx, cz, mean * rings[0] * .5); let last = null;
  rings.forEach((r, k) => { const ring = reach.map((q, j) => add(cx + cos(j / seg * TAU) * q * r, cz + sin(j / seg * TAU) * q * r, mean * .22, k === rings.length - 1)); for (let j = 0; j < seg; j++) { const a = ring[j], b = ring[(j + 1) % seg]; if (last) m.i.push(last[j], b, a, last[j], last[(j + 1) % seg], b); else m.i.push(mid, b, a); } last = ring; });
  const some = col.filter(c => c[0]), avg = mul(some.reduce((a, c) => add3(a, c[0]), [0, 0, 0]), 1 / some.length), M = MEAN[layer]; m.c = []; for (const [c, g] of col) { const q = c || avg; m.c.push(q[0] / M[0], q[1] / M[1], q[2] / M[2], g); }
  return new Shape().add(normals(m, jag ? 25 : 80), layer);
}
// Three levels: make(0), make(1), and the last a hood, a thinned copy, or make(2) itself. sh: how it is shaded.
function three(make, { far = 'hood', sh = {}, ...o } = {}) {
  const light = { reach: .5, bias: .004, rays: 40, dark: .2, ...sh }, a = make(0).shade(light), b = make(1).shade(light);
  return [a, b, far === 'hood' ? hood(a, o) : far === 'own2' ? long2(a) : typeof far === 'number' ? lighter(b, far, { error: .5, c: .05, n: .08, hard: 80, ...o }) : make(2).shade(light)];
}
// The far level of something long that lies against a wall: three facets along x, their heights and colours read like a hood's.
function long2(s, layer = 'bone') { const h = hood(s, { seg: 10, rings: [.55, 1], layer, top: .5, jag: .3, rim: 1, dim: .85 }); return h; }
// carve() lays texture on as it goes, which splits its vertices; joined again they can be thinned freely.
function weld(m) { const at = new Map(), o = blank(); for (const v of m.i) { const k = m.p[v * 3] + ',' + m.p[v * 3 + 1] + ',' + m.p[v * 3 + 2]; let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); o.p.push(...P3(m, v)); o.n.push(...m.n.slice(v * 3, v * 3 + 3)); o.uv.push(0, 0); } o.i.push(j); } return o; }
function less(m, count, { error = .04, n = .2, hard = 0 } = {}) {
  m = weld(m); const p = Float32Array.from(m.p), I = Uint32Array.from(m.i); let [idx] = MeshoptSimplifier.simplifyWithAttributes(I, p, 3, Float32Array.from(m.n), 3, [n, n, n], null, count * 3, 1, []);
  if (idx.length > count * 4.2) [idx] = MeshoptSimplifier.simplifySloppy(I, p, 3, null, count * 3, 1);
  let r = compact({ ...m, i: Array.from(idx) }); if (hard || count < 60) r = normals(r, hard || 80); return boxUV(r);   // (so few faces turn too far for the old normals)
}
// A sawn board from a to b, w wide and t thick, its face looking `up`; both ends chewed a little.
function board(R, a, b, w, t, up = [0, 1, 0], { chew = .04, seg = 1, bow = 0, taper = 1, caps = 3 } = {}) {
  const d = unit(sub3(b, a)), L = hypot(...sub3(b, a)), r = unit(cross3(d, up)), u = cross3(r, d), m = blank(), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], v0 = R() * 2, u0 = R() * 2, off = C.map(() => [R() * chew, R() * chew]), ring = [];
  for (let k = 0; k <= seg; k++) { const q = k / seg, s = lerp(1, taper, q); ring.push(C.map(([p, e], j) => add3(add3(add3(add3(a, d, L * q + (k ? k === seg ? -off[j][1] : 0 : off[j][0])), u, bow * 4 * q * (1 - q)), r, p * w / 2 * s), u, e * t / 2 * s))); }
  for (let j = 0; j < 4; j++) for (let k = 0; k < seg; k++) { const l = (j + 1) % 4, q = [ring[k][j], ring[k][l], ring[k + 1][l], ring[k + 1][j]], s = m.p.length; face(m, q.slice().reverse(), d); const g = m.p.length / 3; for (let v = s / 3; v < g; v++) { m.uv[v * 2] += u0; m.uv[v * 2 + 1] += v0; } }
  if (caps & 1) face(m, ring[0].slice()); if (caps & 2) face(m, ring[seg].slice().reverse());
  // (whichever way the frame turned out, its faces look outward)
  const c = mul(add3(a, b), .5); if (dot(sub3(P3(m, 0), c), m.n.slice(0, 3)) < 0) { for (let k = 0; k < m.i.length; k += 3) [m.i[k + 1], m.i[k + 2]] = [m.i[k + 2], m.i[k + 1]]; m.n = m.n.map(v => -v); }
  return m;
}
const rod = (pts, seg = 4, cap = false) => compact(tube(pts.map(p => [p[0], p[1], p[2], max(p[3], 1e-4)]), seg, { cap, tile: .5 }));
// Gold leaf laid close: the surface is made for walls, so on small things it is drawn finer, from where most of the leaf is left.
const gilt = (m, k = .35) => { let u = 0, v = 0; for (let j = 0; j < m.uv.length; j += 2) { u += m.uv[j]; v += m.uv[j + 1]; } u /= m.uv.length / 2; v /= m.uv.length / 2; return { ...m, uv: m.uv.map((q, j) => j & 1 ? 1.2 + (q - v) * k : .95 + (q - u) * k) }; };
const parts = {};

/* ---------------------------------------------------------------- rubble */
// A heap of what a white house is made of: the dust and gravel of it, broken stones of the wall, sheets of lime plaster
// that fell in one piece, a splintered beam. high, reach: see mound(). n: how many of each.
function heap(s, R, { high, reach, q, stones, sheets = 0, grit = 0, big = [.22, .5], beams = [], seed = 1, size = .6, core = 9, far = 6, spot }) {
  s.add(mound((x, z) => high(x, z) + .05 * size * noise(x * 9 / size, 0, z * 9 / size, seed), reach, q ? far : core, q ? [far > 6 ? .86 : .5, 1] : [.3, .55, .8, 1]), 'plaster', { tint: old('plaster', mix(RAW, DUST, .45), { seed, dust: .5, foot: .05, size: .18, mottle: .7 }) });
  const slope = (x, z, e = .15) => [-atan2(high(x, z + e) - high(x, z - e), 2 * e), atan2(high(x + e, z) - high(x - e, z), 2 * e)];
  for (let k = 0; k < stones; k++) {                       // (the heaviest rolled furthest; flat ones lie flat on the slope)
    const [x, z] = spot(k / stones, k, R), g = lerp(big[0], big[1], R() ** 1.6) * (k > stones * .75 ? 1.2 : 1), dressed = R() < .34, w = g * R.range(1, 1.7), h = g * R.range(.38, .72), d = g * R.range(.75, 1.05), [a, b] = slope(x, z), o = { pitch: a * .9 + (R() - .5) * .6, roll: b * .9 + (R() - .5) * .6 };
    const m = put(stone(R, w, h, d, { chips: q ? 0 : 2, broken: q ? 1 : dressed ? 1 : 3, tilt: dressed ? .03 : .22, deep: .42 }), { rot: [0, R() * TAU, 0] });
    if (q && k % 2) continue; s.add(rest(m, x, z, { ...o, y: max(0, high(x, z)), sink: h * (q ? .5 : .3), open: false }), dressed ? 'marble' : 'plaster', { tint: old(dressed ? 'marble' : 'plaster', mul(dressed ? CHALK : mix(IVORY, RAW, R() * .7), R.range(.78, 1.08)), { seed: seed + k, size, foot: .07, dust: .45, mottle: .4 }) });
  }
  for (let k = 0; k < (q ? 0 : grit); k++) {               // what fills the gaps: splinters of five or six sides
    const [x, z] = spot(R(), k + 90, R), g = lerp(.09, .24, R() ** 2) * size / .6, m = cut(Array.from({ length: 5 }, (_, j) => [...unit(j ? [cos(j * 1.57 + R()), (R() - .5) * .9 - .2, sin(j * 1.57 + R())] : [(R() - .5) * .6, 1, (R() - .5) * .6]), g * R.range(.35, .7)]).concat([[0, -1, 0, g * .4]])), yaw = R() * TAU;
    s.add(rest(shift(m, R), x * 1.04, z * 1.04, { yaw, y: 0, open: true }), 'plaster', { at: [0, max(0, high(x, z)), 0], tint: old('plaster', mul(R() < .25 ? RAW : IVORY, R.range(.75, 1.1)), { seed: k, size: .3, foot: 0, dust: .3 }) });
  }
  for (let k = 0; k < sheets; k++) {                       // (a flake of plaster: thin, many-sided, lying as it slid)
    const [x, z] = spot(R() * .8 + .15, k + 50, R), g = R.range(.45, .85) * size / .6, pl = [[0, 1, 0, .022], [0, -1, 0, .022]]; for (let j = 0; j < 6; j++) { const a = (j + R() * .7) / 6 * TAU; pl.push([cos(a), 0, sin(a), g * R.range(.32, .55)]); }
    const [a, b] = slope(x, z), m = put(shift(cut(pl), R), { rot: [0, R() * TAU, 0] });
    if (q && k % 2) continue; s.add(put(m, { at: [x, max(.03, high(x, z) + .06), z], rot: [a + (R() - .5) * .35, 0, b + (R() - .5) * .35] }), 'plaster', { tint: old('plaster', (px, py, pz, nx, ny) => ny > .3 ? CHALK : mul(RAW, .8), { seed: seed + k + 30, dust: .2, foot: 0, size }) });
  }
  for (const [a, b, w] of beams) s.add(board(R, a, b, w, w * .8, [0, 1, 0], { chew: w * 1.2, taper: .8 }), 'planks', { tint: old('planks', WOOD, { seed, foot: 0, size: .3, dust: .3 }) });
}
const ringSpot = (rx, rz, tight = .92) => (t, k, R) => { const r = sqrt(t) * tight, a = k * 2.39996 + R() * .5; return [cos(a) * r * rx, sin(a) * r * rz]; };
const dome = (rx, rz, h, seed) => (x, z) => h * smooth(1.05, .08, hypot(x / rx, z / rz)) * (1 + .4 * noise(x * 1.6 / rx, z * 1.6 / rz, 5, seed)) - .02, lobes = (rx, rz, seed) => a => (1 + .2 * noise(cos(a) * 1.6, sin(a) * 1.6, 2, seed)) / hypot(cos(a) / rx, sin(a) / rz);
const rubble = (rx, rz, h, n, sheets, grit, big, beams, seed, size) => three(q => { const s = new Shape(); heap(s, rng(seed), { high: dome(rx, rz, h, seed), reach: lobes(rx, rz, seed), q, stones: n, sheets, grit, big, beams, seed, size, spot: ringSpot(rx, rz) }); return s; }, { rings: [.45, 1], jag: .5, sh: { reach: size * 1.1 } });
parts.rubble_s = () => rubble(.55, .5, .24, 7, 2, 8, [.12, .28], [], 5, .35);
parts.rubble_m = () => rubble(.95, .85, .48, 12, 3, 14, [.16, .42], [[[-.7, .16, .5], [.45, .62, -.1], .09]], 11, .5);
parts.rubble_l = () => rubble(1.6, 1.45, .95, 21, 4, 22, [.2, .66], [[[-1.35, .2, .75], [.1, 1.25, -.35], .15], [[.9, .15, .9], [1.25, .95, -.1], .11]], 23, .75);
// It lies in the angle of two walls: they stand on its -x and -z sides, and its corner is at (-1.1, -1.1).
parts.rubble_corner = () => three(q => {
  const s = new Shape(), seed = 31, high = (x, z) => { const u = x + 1.1, v = z + 1.1; return 1.15 * smooth(2.25, 0, hypot(u, v)) * (1 + .3 * noise(x * 1.2, z * 1.2, 4, seed)) - .02; }, reach = a => { const l = hypot(1, 1), c = cos(a), d = sin(a); return min(c < 0 ? -1.1 / c : 9, d < 0 ? -1.1 / d : 9, 1.02 + .35 * max(0, -cos(a - PI / 4)) + .1 * noise(c * 2, d * 2, 3, seed)); };
  const spot = (t, k, R) => { for (; ;) { const x = R() * 2 - 1, z = R() * 2 - 1, u = x + 1.1, v = z + 1.1; if (hypot(u, v) < 1.25 + t * .7 && x > -.85 && z > -.85) return [x, z]; } };
  heap(s, rng(seed), { high, reach, q, stones: 16, sheets: 3, grit: 14, big: [.18, .52], beams: [[[-.95, .75, .3], [.7, .12, .75], .12]], seed, size: .6, spot, core: 10, far: 8 });     // (eight, so that one ray runs into the corner, where it is highest)
  return s;
}, { rings: [.45, 1], jag: .4, sh: { reach: .6 } });
// A paving slab or table that was dropped: its pieces still lie as they broke, only further apart.
parts.marble_scatter = () => three(q => {
  const s = new Shape(), R = rng(61), sites = []; while (sites.length < 15) { const r = sqrt(R()) * .95, a = R() * TAU, p = [cos(a) * r, sin(a) * r]; if (!sites.some(b => hypot(b[0] - p[0], b[1] - p[1]) < .3)) sites.push(p); }
  sites.forEach((p, k) => {
    const pl = [[0, 1, 0, .06], [0, -1, 0, .06], ...[0, 1, 2, 3, 4].map(j => { const a = j / 5 * TAU + .3; return [cos(a), 0, sin(a), 1.02]; })]; for (const b of sites) if (b !== p) { const n = unit([b[0] - p[0], (R() - .5) * .35 * hypot(b[0] - p[0], b[1] - p[1]), b[1] - p[1]]); pl.push([...n, n[0] * (p[0] + b[0]) / 2 + n[2] * (p[1] + b[1]) / 2]); }
    const m = put(shift(cut(pl), rng(5)), { at: [-p[0], 0, -p[1]] }), far = 1.2 + R() * .35 + hypot(...p) * .22, up = R() < .25; if (q && k % 3 === 2) return;
    s.add(rest(m, p[0] * far, p[1] * far, { yaw: (R() - .5) * .9, pitch: (R() - .5) * (up ? .5 : .12), roll: (R() - .5) * (up ? .5 : .12), sink: up ? .05 : .035 }), 'marble', { tint: old('marble', (x, y, z, nx, ny) => ny > .7 ? CHALK : mul(IVORY, .92), { seed: k, foot: .04, dust: .3, size: .7 }) });
  });
  if (!q) for (let k = 0; k < 13; k++) { const a = R() * TAU, r = R.range(.4, 1.45), g = R.range(.04, .1); s.add(rest(stone(R, g * 1.7, g, g * 1.2, { chips: 0, broken: 2, deep: .5 }), cos(a) * r, sin(a) * r, { yaw: a * 3, sink: g * .2 }), 'marble', { tint: old('marble', CHALK, { seed: k, foot: .02, size: .3 }) }); }
  return s;
}, { layer: 'marble', rings: [.6, 1], top: .3, dim: .8 });
// Barrel tiles of pale clay, fallen from an eave.
parts.tile_shards = () => three(q => {
  const s = new Shape(), R = rng(71), CLAY = rgb(178, 148, 120);
  const curl = (len, r, a0, a1) => { const n = q ? 2 : 3, m = blank(), t = .02, at = (k, z, o) => { const a = lerp(a0, a1, k / n); return [sin(a) * (r + o), cos(a) * (r + o), z]; }, z0 = -len / 2, z1 = len / 2, j = () => (R() - .5) * .12 * len, e0 = Array.from({ length: n + 1 }, () => z0 + j()), e1 = Array.from({ length: n + 1 }, () => z1 + j());
    for (let k = 0; k < n; k++) { const A = at(k, e0[k], t), B = at(k + 1, e0[k + 1], t), C = at(k + 1, e1[k + 1], t), D = at(k, e1[k], t), a = at(k, e0[k], 0), b = at(k + 1, e0[k + 1], 0), c = at(k + 1, e1[k + 1], 0), d = at(k, e1[k], 0); face(m, [A, D, C, B]); if (!q) { face(m, [a, b, c, d]); face(m, [D, d, c, C]); face(m, [A, B, b, a]); } } return m; };
  for (let k = 0; k < 13; k++) {
    if (q && k % 2) continue; const a = k * 2.4, r = sqrt((k + .4) / 13) * .62, whole = k < 3, w = whole ? 1.35 : R.range(.4, .9), m = put(curl(whole ? .42 : R.range(.14, .28), .1, -w, w), { rot: [0, 0, R() < .3 ? PI : (R() - .5) * .8] });
    s.add(rest(m, cos(a) * r, sin(a) * r, { yaw: R() * TAU, pitch: (R() - .5) * .3, sink: .006, y: whole && k === 2 ? .06 : 0, open: false }), 'plaster', { tint: old('plaster', mul(mix(CLAY, IVORY, R() * .45), R.range(.8, 1.1)), { seed: k, foot: .03, size: .3, dust: .5 }) });
  }
  if (!q) for (let k = 0; k < 9; k++) { const a = R() * TAU, r = R.range(.25, .78), g = R.range(.05, .1); s.add(rest(stone(R, g * 1.6, .02, g, { chips: 0, broken: 2, deep: .5 }), cos(a) * r, sin(a) * r, { yaw: a, sink: .003 }), 'plaster', { tint: old('plaster', CLAY, { seed: k, foot: 0, size: .2 }) }); }
  return s;
}, { rings: [1], top: .3, seg: 7, dim: .75, sh: { reach: .25, bias: .002 } });
// Four steps that lead nowhere: each a worn slab on rubble, the last one broken through.
parts.stair_broken = () => three(q => {
  const s = new Shape(), R = rng(81), W = 1.7; if (q === 2) { for (let k = 0; k < 4; k++) s.add(box(W - [0, .02, .5, 1.05][k], .2 * k + .19, .36), 'marble', { at: [[0, 0, -.22, -.3][k], 0, .55 - k * .34], tint: old('marble', (x, y, z, nx, ny) => mul(IVORY, ny > .5 ? .95 : .72), { foot: .09, size: .8 }) }); return s; }
  for (let k = 0; k < 4; k++) {
    const w = W - [0, .02, .5, 1.05][k], x = [0, 0, -.22, -.3][k], y = k * .2, z = .55 - k * .34, m = split(shift(stone(R, w, .2, .42, { chips: q ? 0 : 2, broken: k > 1 ? 1 : 0, tilt: .015, deep: .22 }), R), q ? 9 : .5);
    s.add(warp(m, (px, py, pz) => [px + x, py + y + .1 - (py > .05 ? .028 * smooth(.6, 0, abs(px + x)) * (pz > 0 ? 1 : .6) : 0), pz + z], 35), 'marble', { tint: old('marble', (px, py, pz, nx, ny) => ny > .6 ? CHALK : mul(IVORY, .85), { seed: k, foot: .09, size: .8, stain: .6 }) });
    if (k) s.add(put(box(w - .06, y, .4), { at: [x, 0, z - .02] }), 'plaster', { tint: old('plaster', RAW, { seed: k + 9, size: .3, mottle: .6 }) });
  }
  for (let k = 0; k < (q ? 4 : 11); k++) { const g = R.range(.1, .3), [x, z, y] = k < 5 ? [R.range(.45, .95), R.range(-.75, .1), 0] : [R.range(.1, .8), R.range(-.65, -.2), .12]; s.add(rest(stone(R, g * 1.4, g * .8, g, { chips: q ? 0 : 1, broken: 2, tilt: .2 }), x, z, { yaw: R() * 6, pitch: R() * .6, roll: R() * .6, y, sink: g * .15, open: false }), 'plaster', { tint: old('plaster', mix(IVORY, RAW, R()), { seed: k, foot: .06, size: .4 }) }); }
  return s;
}, { sh: { reach: .7 }, far: 'own' });
// A door's lintel, cut with signs, broken in two where it struck.
parts.lintel_fallen = () => three(q => {
  const s = new Shape(), R = rng(91), sun = r => { const m = blank(), n = q ? 7 : 11, at = (a, d, z) => [cos(a) * d, sin(a) * d, z]; for (let k = 0; k < n; k++) { const a = k / n * PI, b = (k + 1) / n * PI; face(m, [[0, 0, .035], at(a, r * .5, .035), at(b, r * .5, .035)]); face(m, [at(a, r * .5, .035), at(a, r * .56, 0), at(b, r * .56, 0), at(b, r * .5, .035)]); if (!q) { const c = (a + b) / 2; face(m, [at(a + .05, r * .66, .002), at(c, r, .002), at(c, r * .7, .03)]); face(m, [at(c, r, .002), at(b - .05, r * .66, .002), at(c, r * .7, .03)]); } } return m; };
  const beam = (len, side) => { const o = new Shape(), pl = [[0, 1, 0, .19], [0, -1, 0, .19], [0, 0, 1, .2], [0, 0, -1, .2], [side, .02, 0, len / 2], ...[0, 1, 2].map(k => [...unit([-side, (R() - .5) * 1.1, (R() - .5) * 1.1]), len / 2 - .04 + R() * .05]), ...(q ? [] : [[side * .7, .7, .1, len * .35 + .1], [.1, .7, .7, .262], [-.05, -.7, .7, .26]])];
    const m = cut(pl), g = split(m, q ? 9 : .7), f = blank(); o.add(g, 'marble', { tint: old('marble', (x, y, z, nx) => nx * side < -.4 ? mul(RAW, .95) : IVORY, { seed: side + 3, foot: 0, size: .8, stain: .5 }) });
    face(f, [[-len / 2 + .1, -.15, .204], [len / 2 - .1, -.15, .204], [len / 2 - .1, -.02, .204], [-len / 2 + .1, -.02, .204]]); o.add(f, 'glyph', { tint: old('glyph', IVORY, { foot: 0, size: .8 }) }); return o; };
  const a = beam(1.5, -1), b = beam(1.05, 1); a.add(sun(.17), 'marble', { at: [.38, -.0, .2], tint: old('marble', CHALK, { foot: 0, seed: 4, size: .3 }) });
  s.join(a, { at: [-.68, .26, .02], rot: [-.32, .12, .1] }).join(b, { at: [.68, .2, .1], rot: [-1.35, -.3, -.04] });
  s.add(rest(stone(R, .42, .34, .4, { chips: 2, broken: 2 }), -1.05, -.12, { yaw: .4 }), 'plaster', { tint: old('plaster', RAW, { foot: .1 }) });
  for (let k = 0; k < (q ? 2 : 7); k++) { const g = R.range(.07, .2); s.add(rest(stone(R, g * 1.4, g * .8, g, { chips: 1, broken: 2 }), R.range(-.25, .35), R.range(-.45, .5), { yaw: k, pitch: k * .4, sink: g * .15 }), 'marble', { tint: old('marble', IVORY, { seed: k, foot: .05 }) }); }
  s.add(drift(1.35, .55, .12, q ? 7 : 11, 6, { at: [0, -.1] }), 'salt', { tint: salty(6) }); return s;
}, { layer: 'marble', rings: [1], seg: 8 });
// What is left of a house wall, 2.4 m long: rubble between two skins of lime plaster, each broken off at its own height.
parts.wall_stump = () => three(q => {
  const s = new Shape(); if (q === 2) { s.add(extrude([[-1.22, 0], [1.2, 0], [.95, .42], [.35, .86], [-.4, 1.28], [-1.05, 1.26]], .5), 'plaster', { tint: old('plaster', mix(CHALK, RAW, .55), { foot: .2, size: .8 }) }); return s; }
  const T = .21, core = [[-1.2, 0], [1.18, 0], [1.1, .32], [.84, .42], [.62, .7], [.3, .78], [.1, 1.1], [-.3, 1.16], [-.55, 1.32], [-.98, 1.24], [-1.12, .9]], front = [[-1.18, .02], [1.02, .02], [.92, .2], [.7, .26], [.66, .5], [.36, .56], [.2, .92], [-.12, .98], [-.2, .72], [-.42, .8], [-.46, 1.1], [-.92, 1.16], [-1.08, .82]], back = [[-1.1, .02], [1.12, .02], [1.0, .28], [.5, .3], [.42, .62], [-.1, .7], [-.4, 1.08], [-1.0, 1.02]].map(p => [-p[0], p[1]]).reverse().map(p => [-p[0], p[1]]);
  const R = rng(101), stoneTint = old('plaster', mul(RAW, .9), { seed: 3, foot: .12, size: .25, mottle: .9, stain: .5 }), lime = old('plaster', (x, y, z, nx, ny, nz) => abs(nz) > .5 ? CHALK : mul(RAW, 1.05), { seed: 8, foot: .2, size: .8, stain: .7, mottle: .35 });
  s.add(warp(split(extrude(core, T * 2), q ? 9 : .45), (x, y, z) => [x + noise(x * 5, y * 5, z * 5, 3) * .025, y + (y > .1 ? noise(x * 6, z * 6, 1, 4) * .04 : 0), z + noise(x * 4, y * 4, z, 5) * .02], 30), 'plaster', { tint: stoneTint });
  s.add(extrude(front, .035), 'plaster', { at: [0, 0, T + .02], tint: lime }); s.add(extrude(back, .035), 'plaster', { at: [0, 0, -T - .02], tint: lime });
  const top = [[-.95, 1.2], [-.7, 1.27], [-.42, 1.18], [-.1, 1.1], [.2, .92], [.46, .72], [.74, .52], [.96, .36]]; for (const [k, [x, y]] of top.entries()) { if (q && k % 2) continue; for (const z of q ? [0] : [-.09, .1]) { const g = R.range(.16, .24); s.add(put(stone(R, g * 1.3, g * .75, g, { chips: q ? 0 : 1, broken: 1, tilt: .12 }), { at: [x + R() * .08, y + .03, z], rot: [R() * .2, R() * .8, -.25 + R() * .3] }), 'plaster', { tint: old('plaster', mix(RAW, IVORY, R() * .7), { seed: k, foot: 0, size: .4 }) }); } }
  for (let k = 0; k < (q ? 3 : 8); k++) { const g = R.range(.09, .24), e = R() < .5 ? -1 : 1; s.add(rest(stone(R, g * 1.4, g * .8, g, { chips: q ? 0 : 1, broken: 2 }), R.range(-.9, 1.25), e * R.range(.32, .55), { yaw: k, pitch: R(), sink: g * .15 }), 'plaster', { tint: old('plaster', mix(RAW, IVORY, R()), { seed: k + 20, foot: .06, size: .4 }) }); }
  s.add(drift(1.4, .62, .2, q ? 7 : 12, 9), 'salt', { tint: salty(9) }); return s;
}, { sh: { reach: .8 }, far: 'own' });
// Dressed blocks waiting for a mason who is not coming back.
parts.blocks_loose = () => three(q => {
  const s = new Shape(), R = rng(111); if (q === 2) { for (const [x, z, yaw, h, w, y] of [[-.55, .1, .15, .4, .85, 0], [.42, -.3, -.5, .42, .8, 0], [-.42, .02, .42, .36, .78, .4], [.55, .5, 1.1, .4, .6, 0]]) s.add(box(w, h, .45), 'marble', { at: [x, y, z], rot: [0, yaw, 0], tint: old('marble', (a, b, c, nx, ny) => mul(IVORY, ny > .5 ? .95 : .75), { foot: y ? 0 : .1 }) }); return s; }
  for (const [k, [x, z, yaw, w, h, d, y, roll]] of [[-.55, .1, .15, .85, .4, .45, 0, 0], [.42, -.3, -.5, .8, .42, .48, 0, 0], [-.42, .02, .42, .78, .36, .44, .4, 0], [.62, .5, 1.1, .7, .4, .42, 0, .5], [-.35, .72, 2.2, .5, .34, .4, 0, -.12]].entries()) {
    const m = k === 4 ? shift(cut([[1, 0, 0, w / 2], [-.9, .3, .3, w * .3], [0, 1, 0, h / 2], [0, -1, 0, h / 2], [0, 0, 1, d / 2], [0, 0, -1, d / 2], [-.5, .7, -.4, .3]]), R) : put(shift(box(w, h, d, q ? 0 : .02), R), { at: [0, -h / 2, 0] });
    s.add(rest(m, x, z, { yaw, roll, y, sink: k === 3 ? .04 : .01, open: false }), 'marble', { tint: old('marble', mul(k % 2 ? CHALK : IVORY, R.range(.88, 1.05)), { seed: k * 3, foot: y ? 0 : .1, size: .6, stain: .5 }) });
    if (!q && k < 3) { const c = put(box(.1, .012, .035), { at: [0, h - .008, 0] }); s.add(c, 'marble', { at: [x, y, z], rot: [0, yaw, 0], tint: paint('marble', mul(SHADE, .5)) }); }      // the slot for the lifting iron
  }
  for (let k = 0; k < (q ? 0 : 8); k++) { const g = R.range(.04, .12), a = R() * TAU, r = R.range(.5, 1); s.add(rest(stone(R, g * 1.4, g * .7, g, { chips: 0, broken: 2 }), cos(a) * r, sin(a) * r * .8, { yaw: k, sink: .01 }), 'marble', { tint: old('marble', CHALK, { seed: k, foot: .03 }) }); }
  s.add(drift(1.12, .92, .1, q ? 6 : 10, 4), 'salt', { tint: salty(4) }); return s;
}, { far: 'own' });

/* ---------------------------------------------------------------- bones */
const bony = (seed = 1, { base = BONE, foot = .04, dust = .3, size = .3 } = {}) => old('bone', (x, y, z, nx, ny) => mix(mix(base, BONE_OLD, .35 + .8 * noise(x * 9, y * 9, z * 9, seed)), BONE_OLD, .5 * max(0, -ny)), { seed, dust, foot, stain: .4, mottle: .35, size });
// A grown man's skull, the middle of its brain case at the origin, looking to +z. With its jaw it is 21 cm tall.
const both = f => [f(1), f(-1)];
const skullForm = jaw => {
  const head = S.blend(.022, S.ellipsoid([.071, .067, .09], [0, .03, -.018]), S.ellipsoid([.054, .046, .04], [0, .03, .042]), S.ellipsoid([.033, .037, .034], [0, -.054, .054]), ...both(q => S.ellipsoid([.019, .014, .021], [q * .05, -.034, .049]))), brow = S.blend(.012, head, ...both(q => S.limb([q * .012, .006, .079], [q * .05, .002, .06], .0115, .009)), ...both(q => S.limb([q * .055, -.032, .045], [q * .069, -.026, -.012], .0072)), S.limb([0, .004, .078], [0, -.02, .086], .009, .006));
  const f = S.carve(.007, brow, ...both(q => S.ellipsoid([.021, .0185, .034], [q * .031, -.014, .082])), S.ellipsoid([.0115, .019, .026], [0, -.043, .09]), ...both(q => S.ellipsoid([.02, .034, .034], [q * .083, -.006, .034])), S.ellipsoid([.03, .02, .05], [0, -.1, .015]));
  if (!jaw) return f;
  const drop = .006, mouth = S.blend(.012, ...both(q => S.limb([q * .053, -.035, -.012], [q * .049, -.092, .002], .0115, .012)), ...both(q => S.limb([q * .049, -.092, .002], [q * .02, -.112 - drop, .058], .0125, .0115)), S.ellipsoid([.024, .017, .013], [0, -.111 - drop, .066]));
  return S.union(f, mouth);
};
// Its holes keep the dark, however few triangles there are: painted by place, not by shape.
const HOLES = [[.031, -.014, .076, .029], [-.031, -.014, .076, .029], [0, -.045, .09, .019], [0, -.1, .012, .045]];
const hollows = m => { m = { ...m, c: [] }; for (let v = 0; v < m.p.length; v += 3) { let k = 1; for (const [x, y, z, r] of HOLES) k = min(k, lerp(.1, 1, smooth(r * .55, r * 1.12, hypot(m.p[v] - x, m.p[v + 1] - y, m.p[v + 2] - z)))); m.c.push(k, k, k, 0); } return m; };
// The same skull drawn point by point for heaps: 112 triangles, and its sockets are true holes. Half of it; the rest is its mirror.
const PT = { g: [0, .006, .088], n: [0, -.013, .08], nt: [0, -.03, .093], n3: [0, -.057, .084], pr: [0, -.082, .083], o1: [.013, .005, .084], o2: [.032, .01, .079], o3: [.051, .001, .061], o4: [.05, -.025, .058], o5: [.033, -.033, .072], o6: [.014, -.023, .081], oc: [.027, -.011, .038], n2: [.013, -.047, .081], nc: [0, -.044, .06], m1: [.027, -.054, .068], m2: [.026, -.082, .066], z1: [.055, -.037, .046], z2: [.068, -.027, .014], z3: [.066, -.022, -.016],
  f0: [0, .047, .086], f1: [.04, .046, .071], f2: [.057, .028, .038], t0: [0, .098, .028], t1: [.044, .083, .022], t2: [.071, .034, -.014], b0: [0, .09, -.06], b1: [.044, .072, -.06], b2: [.063, .02, -.064], c0: [0, .028, -.109], c1: [.04, -.004, -.088], d0: [0, -.046, -.058], d1: [.043, -.036, -.045], d2: [.054, -.048, -.012], e: [0, -.052, .02], e1: [.028, -.054, .03] };
const TRI = 'g o1 f0,o1 o2 f0,o2 f1 f0,o2 o3 f1,o3 f2 f1,g n o1,n o6 o1,n nt o6,nt n2 o6,o6 n2 m1,o6 m1 o5,n2 n3 m1,n3 pr m1,pr m2 m1,o5 m1 z1,o5 z1 o4,m1 m2 z1,o4 z1 z2,o3 o4 z2,o3 z2 f2,f2 z2 t2,z2 z3 t2,f0 f1 t1,f0 t1 t0,f1 f2 t1,f2 t2 t1,t0 t1 b1,t0 b1 b0,t1 t2 b1,t2 b2 b1,b0 b1 c0,b1 b2 c0,b2 c1 c0,t2 z3 d2,t2 d2 b2,b2 d2 d1,b2 d1 c1,c1 d1 d0,c0 c1 d0,d1 d2 d0,d2 e1 e,d2 e d0,m2 e1 z1,pr e m2,e e1 m2,z1 e1 d2,z1 d2 z3'.split(',').map(t => t.split(' '));
const DEEP = 'o1 o2 oc,o2 o3 oc,o3 o4 oc,o4 o5 oc,o5 o6 oc,o6 o1 oc,nt n2 nc,n2 n3 nc'.split(',').map(t => t.split(' '));
const drawn = (() => {
  const m = blank(), dark = [], tri = (l, ref, d) => { for (const e of [1, -1]) { let q = l.map(k => [PT[k][0] * e, PT[k][1], PT[k][2]]); const n = cross3(sub3(q[1], q[0]), sub3(q[2], q[0])); if (dot(n, ref(q)) < 0) q = [q[0], q[2], q[1]]; const b = m.p.length / 3; face(m, q); for (let v = b; v < m.p.length / 3; v++) dark.push(d); } };
  for (const l of TRI) tri(l, q => sub3(mul(add3(add3(q[0], q[1]), q[2]), 1 / 3), [0, .012, -.01]), l.includes('t2') && l.includes('z2') ? .4 : 1); for (const l of DEEP) tri(l, () => [0, .1, 1], .1);
  m.c = dark.flatMap((d, v) => { const k = d < 1 && m.p[v * 3 + 2] > .055 && d < .3 ? .32 : d; return [k, k, k, 0]; }); return boxUV(normals(m, 58));
})();
const SKULL = {}; const skullMesh = (count, jaw = false) => {
  const key = count + '' + jaw; if (SKULL[key]) return SKULL[key]; let m;
  if (count > 200) { const raw = SKULL[jaw] ||= carve(skullForm(jaw), [-.1, -.14, -.13], [.1, .12, .12], .0065); m = hollows(less(raw, count, { n: .25 })); }
  else { m = drawn; if (jaw) { const j = blank(), up = [[.054, -.032, -.01], [.05, -.066, .008], [.034, -.084, .046], [.016, -.09, .068], [0, -.092, .072]], lo = [[.05, -.04, -.026], [.047, -.092, -.006], [.032, -.108, .042], [.015, -.117, .068], [0, -.118, .073]]; for (const e of [1, -1]) for (let k = 0; k < 4; k++) { const q = [lo[k], lo[k + 1], up[k + 1], up[k]].map(p => [p[0] * e, p[1], p[2]]); face(j, e > 0 ? q.reverse() : q); if (count > 60) face(j, (e > 0 ? q : q.slice()).slice().reverse()); } j.c = new Array(j.p.length / 3).fill([1, 1, 1, 0]).flat(); const g = boxUV(normals(j, 60)), b = m.p.length / 3; m = { p: [...m.p, ...g.p], n: [...m.n, ...g.n], uv: [...m.uv, ...g.uv], c: [...m.c, ...g.c], i: [...m.i, ...g.i.map(v => v + b)] }; }
    if (m.i.length / 3 > count * 1.15) { const s = new Shape(); s.groups.set('bone', { ...m, w: new Array(m.p.length / 3).fill(0) }); m = lighter(s, count, { error: 1, n: .02, c: .25, hard: 70, loose: true }).groups.get('bone'); } }
  return SKULL[key] = m;
};
// The teeth: one little block each. low: the lower row.
const teeth = (n, y, h, R, { wide = .052, z = .083, gap = .06 } = {}) => { const m = blank(); for (let k = 0; k < n; k++) { if (R() < gap) continue; const a = (k + .5) / n * 2 - 1, w = wide / n * .9 * (1 + .2 * R()), x = a * wide / 2 * 1.02, zz = z - a * a * .017, hh = h * R.range(.85, 1.1), P = (i, j, d) => [x + i * w * (j ? .42 : .5), y + (j ? -hh : 0), zz + d + (j ? 0 : -.001)]; face(m, [P(-1, 1, 0), P(1, 1, 0), P(1, 0, 0), P(-1, 0, 0)]); face(m, [P(1, 1, 0), P(1, 1, -.008), P(1, 0, -.008), P(1, 0, 0)]); face(m, [P(-1, 1, -.008), P(-1, 1, 0), P(-1, 0, 0), P(-1, 0, -.008)]); face(m, [P(-1, 1, -.008), P(1, 1, -.008), P(1, 1, 0), P(-1, 1, 0)]); } return m; };
// A long bone of l metres along z, its heads swollen: thigh, shin, arm. seg: its sides.
const long = (l, r, seg = 4, plain = seg < 4) => { const h = l / 2; return rod(plain ? [[0, 0, -h, r * 1.5], [.01, .008, 0, r * .85], [0, 0, h, r * 1.7]] : [[0, 0, -h, r * .6], [0, 0, -h + r * 1.1, r * 1.75], [0, 0, -h + r * 3.6, r * .95], [r * .3, r * .25, 0, r * .8], [0, 0, h - r * 3.6, r * 1], [0, 0, h - r * 1.1, r * 1.9], [0, 0, h, r * .7]], seg, false); };
// The same laid from a to b.
function between(m, a, b) { const d = sub3(b, a), l = hypot(...d); return put(m, { at: mul(add3(a, b), .5), rot: [-Math.asin(clamp(d[1] / l, -1, 1)), atan2(d[0], d[2]), 0] }); }
// A strip of bone or cloth through points, w wide, seen from both sides; `side`: the way its width lies.
function strap(pts, w, side, { back = true, taper = 1 } = {}) {
  const m = blank(), n = pts.length, sd = typeof side === 'function' ? side : () => side, row = pts.map((p, k) => { const s = unit(sd(k)), ww = w / 2 * lerp(1, taper, k / (n - 1)) * (p[3] ?? 1); return [add3(p, s, -ww), add3(p, s, ww)]; });
  for (let k = 0; k + 1 < n; k++) { face(m, [row[k][0], row[k][1], row[k + 1][1], row[k + 1][0]]); if (back) face(m, [row[k + 1][0], row[k + 1][1], row[k][1], row[k][0]]); } return normals(m, 50);
}
// A man's ribs: a hoop from the spine at `o` round to the front, w wide and d deep. q: how simply.
const ribs = (q, frame, n, { from = 0, w = .15, d = .2, bend = 3 } = {}) => { const m = []; for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const t = (k + .5) / n, W = w * (.62 + .45 * sin((t * .75 + .2) * PI)), pts = []; for (let j = 0; j <= bend; j++) { const a = (j / bend) * 2.55; pts.push(frame(s * W * sin(a), -d / 2 * cos(a) + d / 2, t + j / bend * .13)); } m.push(strap(pts, .021, (i => sub3(frame(0, 0, 1), frame(0, 0, 0))), { taper: .8 })); } return merge(...m); };
const hand = (from, dir, spread, R, down = [0, -1, 0]) => { const m = []; for (let k = 0; k < 4; k++) { const f = add3(from, spread, (k - 1.5) * .019), l = [.15, .165, .16, .135][k]; m.push(rod([[...f, .007], [...add3(add3(f, dir, l * .55), down, -.012), .0065], [...add3(add3(f, dir, l), down, .014), .003]], 3)); } return merge(...m); };

parts.skull = () => {
  const make = (n, t) => { const s = new Shape(), R = rng(7), at = { at: [0, .118, 0], rot: [-.03, 0, .05] }; s.add(skullMesh(n, true), 'bone', { ...at, tint: bony(3, { foot: .035 }) }); if (t) { s.add(teeth(t, -.079, .011, R), 'bone', { ...at, tint: paint('bone', BONE) }); s.add(put(teeth(t, 0, .01, R, { wide: .046, z: .076 }), { rot: [0, 0, 0], at: [0, -.094, 0] }), 'bone', { ...at, tint: paint('bone', BONE_OLD) }); } s.add(drift(.15, .15, .022, t ? 8 : 6, 3), 'salt', { tint: salty(3, .2) }); return s; }, sh = { reach: .14, bias: .002, dark: .18 };
  return [make(330, 9).shade(sh), make(90, 0).shade(sh), make(20, 0).shade(sh)];
};
parts.skulls_three = () => three(q => {
  const s = new Shape(), R = rng(9), n = [130, 50, 14][q];
  for (const [k, [x, y, z, yaw, pitch, roll, jaw]] of [[-.13, .105, .03, .25, -.06, .05, 1], [.1, .075, .09, -.5, .12, .5, 0], [.03, .078, -.13, 2.6, -.2, -.25, 0]].entries()) { s.add(skullMesh(n, !!jaw), 'bone', { at: [x, y, z], rot: [pitch, yaw, roll], tint: bony(k + 3, { foot: .03, base: k === 1 ? BONE_OLD : BONE }) }); if (!q) s.add(teeth(8, -.079, .011, R), 'bone', { at: [x, y, z], rot: [pitch, yaw, roll], tint: paint('bone', BONE) }); }
  s.add(drift(.34, .3, .035, [9, 6, 5][q], 5), 'salt', { tint: salty(5, .2) }); return s;
}, { far: 'own', sh: { reach: .16, bias: .002, dark: .18 } });

// It lay down on its back and put its hand over its eyes. Head to -z; the salt has risen to its ribs.
parts.skeleton_lying = () => three(q => {
  const s = new Shape(), R = rng(13), t = bony(13, { foot: .035 }), seg = q ? 3 : 4, add = (m, o = {}) => s.add(m, 'bone', { tint: t, ...o });
  if (q === 2) { add(put(box(.13, .16, .2), { at: [.01, .02, -.7] })); add(put(box(.3, .17, .36), { at: [0, .02, -.28] })); add(strap([[.14, .15, .15], [.15, .2, .55], [.12, .08, 1]], .1, [1, 0, 0], { back: false })); add(strap([[-.12, .13, .15], [-.2, .09, .55], [-.12, .08, 1]], .1, [1, 0, 0], { back: false })); s.add(drift(.52, 1.12, .07, 6, 13, { at: [0, .1] }), 'salt', { tint: salty(13) }); return s; }
  add(skullMesh([150, 60][q], true), { at: [.012, .098, -.66], rot: [-PI / 2 + .12, 0, .16] });
  const frame = (x, y, z) => [x * (1 - .1 * z), .03 + y, lerp(-.44, -.1, z)];
  add(ribs(q, frame, q ? 5 : 8, { w: .155, d: .19, bend: q ? 2 : 3 })); add(put(box(.034, .012, .2), { at: [0, .208, -.36], rot: [.12, 0, 0] })); add(rod([[0, .05, -.52, .022], [0, .06, -.3, .026], [0, .045, -.05, .028], [0, .06, .1, .035]], seg));
  for (const e of [-1, 1]) { if (!q) add(rod([[0, .2, -.47, .009], [e * .09, .185, -.49, .008], [e * .175, .12, -.46, .011]], 3)); add(strap([[e * .02, .06, .02], [e * .13, .14, .05], [e * .11, .07, .17], [e * .03, .05, .2]], .11, [0, .5, 1])); }
  add(between(long(.31, .013, seg), [.18, .1, -.46], [.345, .085, -.71])); add(between(long(.26, .0095, seg, true), [.345, .1, -.71], [.105, .205, -.735])); if (!q) add(between(long(.24, .007, 3, true), [.345, .08, -.725], [.115, .2, -.755])); if (q) add(put(box(.15, .012, .07), { at: [.02, .2, -.735] })); else add(hand([.1, .205, -.74], [-1, .02, .1], [0, 0, 1], R)); if (!q) add(rod([[.1, .2, -.72, .008], [.06, .2, -.68, .007], [.025, .185, -.665, .004]], 3));
  add(between(long(.31, .013, seg), [-.18, .09, -.45], [-.285, .035, -.17])); add(between(long(.25, .009, seg, true), [-.285, .04, -.17], [-.2, .05, .07])); if (!q) add(hand([-.2, .055, .08], [.25, -.1, .95], [1, .1, -.2], R));
  add(between(long(.45, .018, seg), [.1, .1, .15], [.15, .215, .57])); add(between(long(.39, .014, seg), [.15, .205, .59], [.12, .055, .95])); add(between(long(.45, .018, seg), [-.1, .09, .15], [-.21, .065, .58])); add(between(long(.39, .014, seg), [-.21, .06, .6], [-.15, .05, .98]));
  for (const [x, z, o] of [[.12, .97, .3], [-.15, 1, -.7]]) { add(rod([[x, .045, z - .02, .03], [x + o * .05, .07, z + .02, .026]], seg)); if (q) add(rod([[x, .05, z, .024], [x + o * .18, .19, z + .06, .014]], 3)); else add(hand([x + o * .03, .07, z + .015], unit([o, 1, .35]), [1, 0, -o], R, [0, 0, -1])); }
  // what is left of a white robe, fallen in between the hips
  s.add(sheet((u, v) => { const x = (u - .5) * (.36 + v * .24), z = -.06 + v * .54, a = abs(u - .5) * 2, legs = .17 * smooth(.16, .02, abs(x - lerp(.1, .15, v))) * (.6 + .5 * v) + .11 * smooth(.14, .03, abs(x + lerp(.1, .19, v))) * (1 - .3 * v); return [x + noise(v * 4, u * 3, 1, 5) * .03, .035 + legs + .022 * sin(u * 16 + v * 5) * (1 - a * .4) + .025 * noise(u * 5, v * 5, 2, 3), z + noise(u * 5, 4, 1, 6) * .05]; }, q ? 6 : 9, q ? 2 : 6, { width: .5, height: .55, double: false }), 'cloth', { tint: old('cloth', LINEN, { seed: 2, foot: .05, size: .25, dust: .4 }) });
  for (const g of [s.groups.get('cloth')]) for (let k = 0; k < g.i.length; k += 3) { const [a, b, c] = [g.i[k], g.i[k + 1], g.i[k + 2]], n = cross3(sub3(P3(g, b), P3(g, a)), sub3(P3(g, c), P3(g, a))); if (n[1] < 0) { g.i[k + 1] = c; g.i[k + 2] = b; } if (k === 0 && g.n[a * 3 + 1] < 0) for (let j = 0; j < g.n.length; j++) g.n[j] = -g.n[j]; }
  s.add(drift(.52, 1.14, .072, q ? 7 : 13, 13, { at: [0, .1], rings: q ? [.6, 1] : [.4, .75, 1] }), 'salt', { tint: salty(13) }); return s;
}, { far: 'own', sh: { reach: .22, bias: .003, dark: .16 } });
// It sat down against a wall and waited. The wall is at its back (its -z side); a small gold sun is still in its lap.
parts.skeleton_sitting = () => three(q => {
  const s = new Shape(), R = rng(17), t = bony(17, { foot: .03, dust: .4 }), seg = q ? 3 : 4, add = (m, o = {}) => s.add(m, 'bone', { tint: t, ...o });
  const lin2 = old('cloth', LINEN, { seed: 4, foot: .06, size: .3, dust: .45 });
  if (q === 2) { add(put(box(.13, .17, .17), { at: [.05, .64, -.2] })); s.add(cut([[0, -1, 0, 0], [.95, .3, 0, .25], [-.95, .3, 0, .25], [0, .1, -1, .4], [0, .75, .66, .25], [0, 1, 0, .62]]), 'cloth', { tint: lin2 }); s.add(put(box(.4, .12, .75), { at: [0, 0, .3] }), 'cloth', { tint: lin2 }); return s; }
  // the spine, then the ribs that hang from it
  const back = [[0, .1, -.24], [0, .3, -.33], [0, .5, -.33], [.01, .62, -.27], [.02, .68, -.235]]; add(rod(back.map((p, k) => [...p, [.035, .028, .025, .022, .016][k]]), seg));
  const frame = (x, y, z) => [x + .01, lerp(.56, .3, z) - y * .32, lerp(-.315, -.33, z) + y]; add(ribs(q, frame, q ? 5 : 8, { w: .15, d: .18, bend: q ? 2 : 3 })); add(strap([[.01, .5, -.135], [.01, .3, -.14]], .035, [1, 0, 0]));
  add(skullMesh([150, 60][q], true), { at: [.045, .745, -.16], rot: [.5, .32, -.2] });
  for (const e of [-1, 1]) if (!q) { add(rod([[0, .56, -.17, .009], [e * .09, .575, -.18, .008], [e * .18, .55, -.25, .011]], 3)); add(strap([[e * .06, .55, -.345], [e * .14, .5, -.35], [e * .1, .37, -.345]], .09, [1, .2 * e, 0], { taper: .3 })); }
  // its arms, the hands open in its lap
  add(between(long(.31, .013, seg), [.185, .54, -.25], [.25, .26, -.17])); add(between(long(.25, .0095, seg), [.25, .25, -.17], [.08, .2, .02])); add(between(long(.31, .013, seg), [-.18, .54, -.25], [-.27, .27, -.14])); add(between(long(.25, .0095, seg), [-.27, .26, -.14], [-.09, .19, .04]));
  if (!q) { add(hand([.08, .2, .02], unit([-.75, -.1, .6]), [.5, 0, .6], R)); add(hand([-.09, .19, .04], unit([.8, -.05, .5]), [-.5, 0, .7], R)); }
  s.add(put(lathe([[0, 0], [.055, .004], [.05, .012], [0, .018]], q ? 6 : 9, { hard: 30 }), { at: [0, .195, .09], rot: [.25, 0, .1] }), 'gold', { tint: paint('gold', GOLD) });
  // the robe has sunk between the bones of its legs
  const leg = (e, k, a) => S.blend(.05, S.limb([e * .08, .12, -.2], k, .085, .055), S.limb(k, a, .06, .05)), f0 = S.blend(.06, S.ellipsoid([.21, .13, .16], [0, .1, -.24]), leg(1, [.17, .22, .13], [.16, .1, .46]), leg(-1, [-.16, .11, .18], [-.2, .07, .52]), S.box([.2, .03, .22], [0, .05, .08], .03));
  const f = (x, y, z) => { const d = f0(x, y, z); return d > .08 || d < -.08 ? d : d + .012 * sin(x * 60 + sin(z * 9) * 2.5) * smooth(-.3, .1, z) + .014 * noise(x * 14, y * 14, z * 9, 7); };
  s.add(less(ROBE.sit ||= carve(f, [-.36, 0, -.44], [.36, .34, .66], .02, 0, { floor: true }), [230, 80][q], { n: .12 }), 'cloth', { tint: lin2 });
  for (const [x, z, o] of [[.165, .53, .25], [-.21, .59, -.5]]) if (q) add(rod([[x, .06, z - .02, .028], [x + o * .15, .19, z + .04, .014]], 3)); else { add(rod([[x, .05, z - .04, .03], [x, .06, z, .024]], 4)); add(hand([x, .06, z], unit([o, 1, .3]), [1, 0, -o], R, [0, 0, -1])); }
  s.add(drift(.42, .52, .09, q ? 7 : 11, 17, { at: [0, .06] }), 'salt', { tint: salty(17) }); return s;
}, { far: 'own', sh: { reach: .25, bias: .003, dark: .16 } });
const ROBE = {};
// Bones laid over a mound, close as thatch, each beside its neighbours and none across another: a cross is the last thing to
// find here. Only their upper sides are drawn. run(x, z): which way they lie there.
const splint = (l, r, q) => { const h = l / 2, m = blank(), P = q ? [[-h, 1.3], [h, 1.4]] : [[-h, 1.75], [-h + r * 4.5, .9], [h - r * 5, .95], [h, 1.95]], pt = (z, w, j) => j ? [j * r * w, -r * .5, z] : [0, r * w * .8, z]; for (let k = 0; k + 1 < P.length; k++) { const [z0, w0] = P[k], [z1, w1] = P[k + 1]; face(m, [pt(z0, w0, 0), pt(z1, w1, 0), pt(z1, w1, 1), pt(z0, w0, 1)]); face(m, [pt(z0, w0, -1), pt(z1, w1, -1), pt(z1, w1, 0), pt(z0, w0, 0)]); } if (!q) { face(m, [pt(h, 1.95, -1), pt(h, 1.95, 1), pt(h, 1.95, 0)]); face(m, [pt(-h, 1.75, 1), pt(-h, 1.75, -1), pt(-h, 1.75, 0)]); } return boxUV(m); };
function strew(s, R, q, { high, spot, skulls, bones, run, arcs = 0, seed = 1, n = [74, 46] }) {
  const kinds = [[.45, .019], [.4, .016], [.31, .0145], [.25, .011]];
  for (let k = 0; k < bones; k++) {
    const [x, z] = spot(R, k, 1), a = run(x, z) + R.range(-.42, .42), [l, r] = kinds[floor(R() * 4)], e = l * .4, y0 = high(x - sin(a) * e, z - cos(a) * e), y1 = high(x + sin(a) * e, z + cos(a) * e), c = R(), tip = R.range(-.12, .12); if (q && k % 5 > 1) continue;
    s.add(splint(l * (q ? 1.15 : 1), r * (q ? 1.6 : 1.1), q), 'bone', { at: [x, max((y0 + y1) / 2, high(x, z)) + r * .5 + (k / bones) * .05, z], rot: [-atan2(y1 - y0, 2 * e) + tip, a, 0], tint: bony(seed + k, { base: mul(mix(BONE, BONE_OLD, c * .9), .8 + .3 * k / bones), foot: .02, dust: .2 }) });
  }
  for (let k = 0; k < skulls; k++) { const [x, z] = spot(R, k, 0), t = [R.range(-.35, .15), atan2(x, z + .3) + R.range(-1, 1), R.range(-.7, .7)]; if (q && k % 2) continue; s.add(skullMesh(n[q]), 'bone', { at: [x, high(x, z) + .085, z], rot: t, scale: R.range(.95, 1.1), tint: bony(seed + k * 3, { base: mix(BONE, BONE_OLD, R() * .7), foot: .03 }) }); }
  if (!q) for (let k = 0; k < arcs; k++) { const [x, z] = spot(R, k, 1), g = R.range(.09, .13), a = R() * TAU; s.add(strap(Array.from({ length: 5 }, (_, j) => { const b = j / 4 * 2.3 + .2; return [cos(b) * g, sin(b) * g * .8, j * .012]; }), .018, [0, 0, 1]), 'bone', { at: [x, high(x, z), z], rot: [R.range(-.7, .7), a, 0], tint: bony(seed + k) }); }
}
// (what lies under the uppermost bones; from farther off fewer of those are drawn, so it is as light as the heap is on the whole)
const marrow = (seed, q, size = .2) => old('bone', (x, y, z) => mul(mix(BONE_OLD, SHADE, .9 + .6 * noise(x * 11, y * 11, z * 11, seed)), q ? .85 : .4), { seed, dust: .12, foot: .05, size, mottle: .6 });
parts.bone_heap = () => three(q => {
  const s = new Shape(), R = rng(19), high = dome(.8, .74, .44, 19); s.add(mound((x, z) => high(x, z) - .01 + .04 * noise(x * 8, z * 8, 1, 3), lobes(.8, .74, 19), q ? 9 : 13, q ? [.4, .72, 1] : [.3, .55, .8, 1]), 'bone', { tint: marrow(19, q) });
  strew(s, R, q, { high, seed: 19, skulls: 8, bones: q ? 60 : 118, arcs: 5, run: (x, z) => atan2(x, z) + .9 + .5 * noise(x * 2, z * 2, 1, 5), spot: (r, k, kind) => { const a = r() * TAU, d = kind ? sqrt(r()) * .72 : k < 3 ? r() * .2 : .45 + r() * .32; return [cos(a) * d, sin(a) * d * .93]; } });
  s.add(drift(.98, .92, .05, q ? 7 : 11, 19), 'salt', { tint: salty(19) }); return s;
}, { layer: 'bone', rings: [.5, 1], seg: 9, jag: .3, dim: .85, sh: { reach: .3, bias: .003, dark: .14 } });
// Swept together along a wall, 4 m long. The wall is on its -z side, at z = -.55.
parts.bone_drift = () => three(q => {
  const s = new Shape(), R = rng(23), high = (x, z) => .5 * smooth(.62, -.5, z + .16 * noise(x * 1.7, 0, 3, 8)) * (1 + .4 * noise(x * 1.3, z * 2, 1, 9)) * smooth(2.1, 1.35, abs(x + .1)) - .02;
  const nx = q ? 7 : 13, nz = q ? 2 : 4, m = sheet((u, v) => { const x = (u - .5) * 4.1, z = lerp(-.55, .62 + .1 * noise(u * 7, 1, 1, 4), v); return [x, v === 1 || u === 0 || u === 1 ? -.03 : high(x, z), z]; }, nx, nz, { width: 4, height: 1.2, double: false }); s.add(up(m), 'bone', { tint: marrow(23, q) });
  strew(s, R, q, { high, seed: 23, skulls: 13, bones: 92, arcs: 6, run: (x, z) => 1.25 + 1.1 * noise(x * .9, z * .9, 1, 5), spot: (r, k, kind) => kind ? [r.range(-1.75, 1.75), lerp(-.42, .5, r() ** 1.3)] : [(k + r()) / 13 * 3.6 - 1.8, r.range(-.38, .5)] });
  const sm = sheet((u, v) => { const x = (u - .5) * 4.3, z = lerp(-.55, .86 + .2 * noise(u * 5, 2, 1, 4), v); return [x, v === 1 || u === 0 || u === 1 ? -.02 : .1 * (1 - v), z]; }, q ? 5 : 9, 2, { width: 4.3, height: 1.4, double: false }); s.add(up(sm), 'salt', { tint: salty(23) }); return s;
}, { far: 'own2', sh: { reach: .3, bias: .003, dark: .14 } });
// A sheet that lies on the ground looks up, whichever way it was drawn.
function up(m) { let n = 0; for (let k = 1; k < m.n.length; k += 3) n += m.n[k]; if (n >= 0) return m; m = { ...m, n: m.n.map(v => -v), i: m.i.slice() }; for (let k = 0; k < m.i.length; k += 3) [m.i[k + 1], m.i[k + 2]] = [m.i[k + 2], m.i[k + 1]]; return m; }
// An ox, long of horn. It looks to +z.
parts.ox_skull = () => {
  const f = S.carve(.016, S.blend(.03, S.ellipsoid([.1, .075, .1], [0, .11, -.11]), S.limb([0, .1, -.05], [0, .07, .16], .078, .046), S.limb([0, .065, .14], [0, .045, .27], .05, .042), S.ellipsoid([.052, .026, .05], [0, .04, .29]), ...both(q => S.ellipsoid([.032, .03, .042], [q * .088, .1, -.035])), ...both(q => S.limb([q * .08, .13, -.17], [q * .16, .15, -.18], .04, .034))), ...both(q => S.ellipsoid([.03, .028, .032], [q * .103, .098, -.018])), ...both(q => S.ellipsoid([.015, .03, .07], [q * .02, .085, .265])), S.box([.05, .05, .2], [0, -.01, .02], .03));
  const raw = carve(f, [-.2, -.03, -.25], [.2, .22, .36], .013), horn = (q, seg, n) => rod([[.13, .15, -.18, .034], [.25, .16, -.2, .036], [.37, .2, -.18, .031], [.46, .29, -.12, .023], [.49, .4, -.06, .014], [.47, .48, -.03, .002]].filter((_, k) => n > 4 || k % 2 === 0 || k === 5).map(p => [p[0] * q, ...p.slice(1)]), seg), t = bony(29, { foot: .04 });
  const make = (n, seg, k) => { const s = new Shape(), at = { at: [0, .015, 0], rot: [-.06, 0, .05] }; s.add(less(raw, n, { n: .15 }), 'bone', { ...at, tint: (x, y, z, ...m) => mul(t(x, y, z, ...m), min(lerp(.12, 1, smooth(.018, .036, min(hypot(x - .1, y - .1, z + .02), hypot(x + .1, y - .1, z + .02)))), lerp(.2, 1, smooth(.012, .03, hypot(abs(x) - .02, (y - .09) * .7, (z - .29) * .5))))) }); for (const e of [1, -1]) s.add(horn(e, seg, k), 'bone', { ...at, tint: old('bone', (x, y, z) => mix(rgb(120, 100, 78), rgb(44, 37, 32), smooth(.24, .5, abs(x))), { seed: 30, foot: 0, dust: .35, size: .2 }) }); s.add(drift(.24, .36, .04, k > 4 ? 9 : 5, 29), 'salt', { tint: salty(29, .3) }); return s; }, sh = { reach: .2, bias: .003, dark: .2 };
  return [make(300, 6, 6).shade(sh), make(90, 3, 4).shade(sh), make(20, 3, 2).shade(sh)];
};
// The ribs of some draught beast, its spine under the salt. 1.7 m long.
parts.ribcage = () => three(q => {
  const s = new Shape(), R = rng(31), n = q === 2 ? 4 : q ? 7 : 9, t = bony(31, { foot: .16, size: .5 });
  for (let k = 0; k < n; k++) for (const e of [-1, 1]) {
    const u = (k + .5) / n, z = lerp(.78, -.78, u), w = .36 * (.62 + .5 * sin((u * .8 + .15) * PI)), h = .74 * (.62 + .48 * sin((u * .75 + .15) * PI)), lost = !q && (k === 6 && e > 0) || k === 3 && e < 0 && q < 2, top = lost ? .45 : 1, pts = [], b = q ? 3 : 5;
    for (let j = 0; j <= b; j++) { const a = (j / b) * 2.3 * top + .35, bend = R.range(-.012, .012) * (q ? 0 : 1); pts.push([e * w * sin(a) * 1.08 + bend, h * .52 * (1 - cos(a)) - .09, z - .22 * (j / b) ** 1.5 * top + e * .02, lerp(.03, .012, j / b) * (j === b && !lost ? .5 : 1) * (q === 2 ? 1.5 : 1)]); }
    s.add(put(rod(pts, 3 + (q ? 0 : 1)), {}), 'bone', { tint: t });
  }
  if (q < 2) for (let k = 0; k < (q ? 4 : 9); k++) { const z = lerp(.86, -.86, (k + .5) / (q ? 4 : 9)); s.add(put(cut([[1, 0, 0, .045], [-1, 0, 0, .045], [0, 0, 1, .07], [0, 0, -1, .07], [.6, .8, 0, .065], [-.6, .8, 0, .065], [0, .8, .6, .12], [0, -1, 0, .06]]), { at: [R.range(-.015, .015), .055, z], rot: [.25, R.range(-.15, .15), 0] }), 'bone', { tint: t }); }
  s.add(drift(.52, 1.08, .11, [13, 8, 6][q], 31, q ? {} : { rings: [.4, .75, 1] }), 'salt', { tint: salty(31) }); return s;
}, { far: 'own', sh: { reach: .5, dark: .22 } });

/* ---------------------------------------------------------------- what pilgrims carried */
// A sandal, its heel at -z: a sole that has curled as it dried, a thong that parts over the foot.
function sandal(q, R, left = 1, card = false) {
  const L = R.range(.23, .27), curl = R.range(.01, .05), m = blank(), O = q ? [[-.5, .4], [-.14, .5], [.24, .8], [.5, .36]] : [[-.5, .32], [-.38, .56], [-.05, .48], [.22, .74], [.4, .66], [.5, .3]], w = .062, y = t => curl * (t > .1 ? ((t - .1) / .4) ** 2 : 0) + curl * .5 * (t < -.2 ? (-t - .2) / .3 : 0), l = O.map(([t, k]) => [left * .008 * (t > 0 ? 1 : 0) - w * k, y(t), t * L]), r = O.map(([t, k]) => [left * .008 * (t > 0 ? 1 : 0) + w * k * (left > 0 ? .9 : 1.05), y(t), t * L]), T = .013;
  for (let k = 0; k + 1 < O.length; k++) { const up = p => [p[0], p[1] + T, p[2]], q4 = (a, b, c, d) => face(m, [a, b, c, d]); q4(up(l[k]), up(l[k + 1]), up(r[k + 1]), up(r[k])); if (card) continue; q4(r[k], up(r[k]), up(r[k + 1]), r[k + 1]); q4(l[k], l[k + 1], up(l[k + 1]), up(l[k])); if (!q) q4(l[k], r[k], r[k + 1], l[k + 1]); }
  const cap = (a, b) => face(m, [a, b, [b[0], b[1] + T, b[2]], [a[0], a[1] + T, a[2]]]); if (!card) { cap(l[l.length - 1], r[r.length - 1]); cap(r[0], l[0]); }
  const f = boxUV(m); const straps = []; if (q < 2) for (const e of [-1, 1]) straps.push(strap(q ? [[0, y(.3) + T, .3 * L], [e * .04, T, -.12 * L]].map((p, k) => k ? p : [0, p[1] + .03, p[2]]) : [[0, y(.32) + T, .32 * L], [e * .016, .05, .14 * L], [e * .046, T, -.12 * L]], q ? .017 : .012, [e * .4, .5, 1], { back: !q }));
  return [f, ...straps];
}
const HIDE = [rgb(118, 92, 68), rgb(150, 128, 98), rgb(86, 66, 52), rgb(168, 150, 120), rgb(104, 88, 74)];
const shoe = (s, R, q, at, rot, c = R.pick(HIDE), left = 1, dust = .55, card = false) => { const [sole, ...rest2] = sandal(q, R, left, card), k = R() * 90, st = card && k > 45 ? [] : rest2; s.add(sole, 'cloth', { at, rot, scale: card ? 1.22 : 1, tint: old('cloth', (x, y, z, nx, ny) => mul(c, ny > .3 ? 1.05 : .6), { seed: k, dust, foot: .012, size: .2 }) }); for (const m of st) s.add(m, 'cloth', { at, rot, scale: card ? 1.22 : 1, tint: paint('cloth', mul(c, .72)) }); };
parts.sandals = () => three(q => { const s = new Shape(), R = rng(3); shoe(s, R, min(q, 1), [-.068, .006, .01], [0, .08, 0], HIDE[1], -1); shoe(s, R, min(q, 1), [.075, .006, -.035], [0, -.2, 0], HIDE[1], 1); if (q < 2) s.add(drift(.21, .22, .012, q ? 6 : 10, 3), 'salt', { tint: salty(3, .2) }); return s; }, { far: 16, sh: { reach: .12, bias: .002 } });
// All who went in took them off here.
parts.sandal_pile = () => three(q => {
  const s = new Shape(), R = rng(33), high = dome(1, .92, .62, 33), n = q ? 40 : 172; s.add(mound((x, z) => high(x, z) * .97 + .05 * noise(x * 7, z * 7, 1, 3), lobes(.96, .88, 33), q ? 9 : 14, q ? [.4, .72, 1] : [.3, .55, .8, 1]), 'cloth', { tint: old('cloth', (x, y, z) => mul(q ? HIDE[0] : HIDE[2], (q ? .75 : .34) + (q ? .35 : .16) * noise(x * 9, y * 9, z * 9, 3)), { size: .15, dust: .05, mottle: .9, foot: .03 }) });
  for (let k = 0; k < n; k++) {                              // (those at the edge are whole; between the others one sees no sides)
    const r = sqrt(1 - k / n * .985) * .98, a = k * 2.39996, x = cos(a) * r, z = sin(a) * r * .93, e = .1, p = -atan2(high(x, z + e) - high(x, z - e), 2 * e), o = atan2(high(x + e, z) - high(x - e, z), 2 * e), yaw = R() * TAU, c = cos(yaw), d = sin(yaw), flip = R() < .16, up = R() < .1 ? .7 : 0;
    shoe(s, R, 1, [x, max(.004, high(x, z)) + .012 + R() * .045, z], [p * c - o * d + R.range(-.32, .32) - up, yaw, (p * d + o * c) + R.range(-.35, .35) + (flip ? PI : 0)], mul(R.pick(HIDE), R.range(.7, 1.1)), 1, .35, !flip && !up && k > 10 && k % (q ? 7 : 17) > 0);
  }
  s.add(drift(1.18, 1.1, .05, q ? 7 : 11, 33), 'salt', { tint: salty(33) }); return s;
}, { layer: 'cloth', rings: [.5, 1], seg: 9, jag: .3, dim: .8, sh: { reach: .22, bias: .003, dark: .16 } });
// Five staffs leaned against a wall (on their -z side) by people who meant to come back for them. 1.7 m high.
parts.staffs = () => three(q => {
  const s = new Shape(), R = rng(41), n = q === 2 ? 3 : 5;
  for (let k = 0; k < n; k++) {
    const x0 = lerp(-.42, .4, k / (n - 1)) + R.range(-.05, .05), x1 = x0 * .55 + .08, h = [1.62, 1.75, 1.5, 1.68, 1.4][k], r = q === 2 ? .028 : .017, z0 = .26 + R() * .1, tint = old('bark', mul(WOOD, R.range(.7, 1.05)), { seed: k, foot: .12, size: .3, dust: .2 });
    const pts = [0, .35, .7, 1].map((t, j) => [lerp(x0, x1, t) + (q ? 0 : R.range(-.012, .012)), h * t, lerp(z0, -.24, t), r * (j === 3 ? .8 : 1.05)]); s.add(rod(q === 2 ? [pts[0], pts[3]] : pts, q ? 3 : 5), 'bark', { tint });
    if (q === 2) continue; const top = pts[3];
    if (k === 1) s.add(put(lathe([[.045, -.008], [.075, -.006], [.075, .006], [.045, .008], [.045, -.008]], q ? 7 : 12, { hard: 30 }), { rot: [PI / 2 - .3, 0, 0] }), 'verdigris', { at: [top[0], top[1] + .07, top[2]], tint: old('verdigris', BRONZE, { foot: 0, size: .1 }) });      // a sun, open in the middle
    if (k === 3 && !q) { s.add(rod([[top[0], top[1] - .02, top[2], .016], [top[0] + .03, top[1] + .08, top[2] + .01, .016], [top[0] + .1, top[1] + .1, top[2] + .02, .013], [top[0] + .14, top[1] + .03, top[2] + .02, .009]], 4), 'bark', { tint }); }
    if (k === 2 || k === 4) { const p = [lerp(x0, x1, .8), h * .8, lerp(z0, -.24, .8) + .02]; s.add(less(GOURD.m ||= carve(S.blend(.03, S.ellipsoid([.062, .075, .062], [0, -.17, 0]), S.ellipsoid([.036, .045, .036], [0, -.075, 0]), S.limb([0, -.06, 0], [.004, -.01, 0], .016, .012)), [-.08, -.26, -.08], [.08, .02, .08], .012), q ? 28 : 70), 'bone', { at: p, tint: old('bone', BROWN, { size: .1, foot: 0, dust: .4 }) }); s.add(strap([p, [p[0], p[1] + .02, p[2] + .02], [p[0] + .03, p[1] + .06, p[2] - .02]], .01, [1, 0, 0]), 'cloth', { tint: paint('cloth', ROPE) }); }
    if (k === 0 && !q) s.add(strap([0, .25, .5, .75, 1].map(t => [lerp(x0, x1, .83) + .02 + t * .02, h * .83 - t * .3, lerp(z0, -.24, .83) + .03 + .02 * sin(t * 6)]), .05, [1, 0, .4], { taper: .4 }), 'cloth', { tint: old('cloth', LINEN, { foot: 0, size: .1 }), sway: (x, y) => clamp((1.35 - y) * 1.6) * .6 });
  }
  if (q < 2) s.add(drift(.62, .22, .05, q ? 6 : 9, 41, { at: [0, .24] }), 'salt', { tint: salty(41) }); return s;
}, { far: 'own', sh: { reach: .3 } });
const GOURD = {};
parts.satchel = () => {
  const f0 = S.blend(.03, S.ellipsoid([.17, .1, .085], [0, .09, 0]), S.box([.14, .07, .05], [0, .08, 0], .04)), f = (x, y, z) => f0(x, y, z) + .008 * sin(x * 40 + y * 30) * smooth(.2, .05, y) + .008 * noise(x * 14, y * 14, z * 14, 3), raw = carve(f, [-.22, 0, -.14], [.22, .22, .14], .0125, 0, { floor: true }), C = rgb(150, 122, 90);
  const make = q => { const s = new Shape(), t = old('cloth', C, { seed: 5, foot: .04, size: .2, dust: .6 }); s.add(less(raw, [180, 60, 16][q], { n: .12 }), 'cloth', { tint: t }); if (q < 2) { s.add(warp(sheet((u, v) => { const x = (u - .5) * .27, a = v * 1.7; return [x, .1 + .1 * cos(a), .02 + .092 * sin(a) + .012 * sin(u * PI)]; }, q ? 2 : 4, q ? 2 : 4, { width: .27, height: .2, double: true }), (x, y, z) => [x, y + .006, z]), 'cloth', { tint: old('cloth', mul(C, .82), { seed: 6, foot: 0, size: .15, dust: .5 }) }); s.add(strap([[-.15, .13, 0], [-.27, .06, .05], [-.33, .012, .16], [-.2, .01, .27], [.02, .012, .3], [.2, .01, .22], [.24, .05, .1], [.15, .13, 0]].filter((_, k) => !q || k % 2 === 0 || k === 7), .028, k => k > 1 && k < 6 ? [k < 3 ? 1 : k > 4 ? -1 : 0, 0, k < 3 ? .3 : 1] : [0, .3, 1], { back: !q }), 'cloth', { tint: old('cloth', mul(C, .7), { seed: 7, foot: 0, size: .1 }) }); if (!q) s.add(put(gilt(lathe([[0, 0], [.02, .002], [.018, .01], [0, .012]], 7)), { at: [0, .075, .118], rot: [PI / 2 + .1, 0, 0] }), 'gold', { tint: paint('gold', GOLD) }); s.add(drift(.25, .17, .02, q ? 6 : 9, 5), 'salt', { tint: salty(5, .2) }); } return s.shade({ reach: .2, bias: .003, dark: .2 }); };
  return [0, 1, 2].map(make);
};
const bowlOf = (r, h, seg) => lathe([[r * .35, 0], [r * .72, h * .28], [r, h], [r * .92, h * .98], [r * .822, h * .35], [0, h * .2]], seg, { hard: 45 });
parts.begging_bowls = () => three(q => {
  const s = new Shape(), R = rng(51);
  for (const [k, [x, z, r, h, tip, c]] of [[-.16, .03, .1, .075, 0, rgb(120, 104, 84)], [.07, .11, .085, .06, 0, rgb(166, 150, 124)], [.13, -.1, .11, .08, 1.9, rgb(94, 78, 64)], [-.1, -.16, .075, .055, 0, rgb(182, 170, 146)], [-.155, .035, .085, .06, .1, rgb(150, 128, 100)]].entries()) { if (q === 2 && k === 4) continue; const m = bowlOf(r, h, q === 2 ? 4 : q ? 6 : 10), t = old('bone', (px, py, pz, nx, ny) => c, { seed: k, foot: .015, size: .12, dust: .5 }); s.add(rest(m, x, z, { pitch: tip, yaw: k, roll: k === 4 ? .2 : .04 * k, y: k === 4 ? .025 : 0, open: false }), 'bone', { tint: t }); if (q < 2 && (k === 0 || k === 1)) s.add(put(lathe([[r * .72, 0], [0, .014]], q ? 5 : 8), { at: [x, h * .55, z] }), 'salt', { tint: salty(k, .1) }); }
  if (q < 2) s.add(drift(.32, .29, .014, q ? 6 : 10, 51), 'salt', { tint: salty(51, .2) }); return s;
}, { far: 34, sh: { reach: .12, bias: .002, dark: .2 } });
// A string of small suns, thrown down: eleven thin discs of bronze and gilt on a cord.
parts.sun_string = () => three(q => {
  const s = new Shape(), R = rng(61), path = []; for (let k = 0; k <= 22; k++) { const t = k / 22; path.push([lerp(-.55, .55, t) + .05 * sin(t * 9), .012, .2 * sin(t * 7.2) * (1 - .3 * t)]); }
  s.add(rod(path.filter((_, k) => !q ? true : k % 3 === 0 || k === 22).map(p => [...p, q ? .006 : .0045]), 3), 'cloth', { tint: paint('cloth', ROPE) });
  for (let k = 0; k < 11; k++) { const p = path[k * 2 + 1], r = R.range(.036, .052), g = k % 3 === 0; if (q === 2 && k % 2) continue; const n = q ? 5 : 9, m = blank(), o = R() * 6; for (let j = 0; j < n; j++) { const a = o + j / n * TAU, b = o + (j + 1) / n * TAU, c = (a + b) / 2, A = [cos(a) * r, 0, sin(a) * r], B = [cos(b) * r, 0, sin(b) * r]; if (q) { face(m, [[0, .006, 0], B, A]); continue; } face(m, [[0, .007, 0], [cos(b) * r * .82, .004, sin(b) * r * .82], [cos(a) * r * .82, .004, sin(a) * r * .82]]); face(m, [[cos(a) * r * .82, .004, sin(a) * r * .82], [cos(b) * r * .82, .004, sin(b) * r * .82], [cos(c) * r * 1.14, .002, sin(c) * r * 1.14]]); face(m, [[cos(a) * r * .82, 0, sin(a) * r * .82], [cos(c) * r * 1.14, -.003, sin(c) * r * 1.14], [cos(b) * r * .82, 0, sin(b) * r * .82]]); }
    s.add(g ? gilt(m) : m, g ? 'gold' : 'verdigris', { at: [p[0] + .02, .012 + R() * .01, p[2] + .035], rot: [R.range(-.25, .25), 0, R.range(-.25, .25)], tint: g ? paint('gold', GOLD) : old('verdigris', mix(BRONZE, BROWN, R() * .5), { size: .1, foot: .012, dust: .4 }) }); }
  return s;
}, { far: 30, sh: { reach: .08, bias: .001, dark: .4 } });
// A litter the sick were carried on: two poles, linen that sagged and dried in the shape of whoever lay there. It stands on
// four short feet; long along z.
parts.litter = () => three(q => {
  const s = new Shape(), R = rng(71), t = old('bark', WOOD, { seed: 1, foot: .06, size: .3 }), sag = (u, v) => .2 - .115 * sin(u * PI) ** 1.4 * (.55 + .45 * sin(v * PI)) - .035 * (hypot((u - .5) * 3, (v - .16) * 6) < 1 ? 1 - hypot((u - .5) * 3, (v - .16) * 6) : 0);
  for (const e of [-1, 1]) { s.add(rod(q === 2 ? [[e * .31, .21, -1.2, .03], [e * .31, .2, 1.2, .03]] : [[e * .3, .2, -1.2, .021], [e * .315, .205, -.4, .024], [e * .3, .2, .5, .023], [e * .312, .215, 1.2, .02]], q ? 3 : 6), 'bark', { tint: t }); if (q < 2) for (const z of [-.74, .72]) s.add(rod([[e * .31, .23, z, .02], [e * .33, 0, z + .01, .024]], q ? 3 : 5), 'bark', { tint: t }); }
  for (const z of q === 2 ? [] : [-.76, .74]) s.add(rod([[-.31, .175, z, .017], [.31, .172, z, .017]], 3), 'bark', { tint: t });
  s.add((q === 2 ? up : m => m)(sheet((u, v) => { const x = (u - .5) * .64, z = (v - .5) * 1.5; return [x, sag(u, v) + (u === 0 || u === 1 ? .025 : 0) + .012 * sin(v * 23 + u * 4) * sin(u * PI), z + .02 * noise(u * 4, v * 3, 1, 5)]; }, [6, 4, 2][q], [9, 4, 1][q], { width: .7, height: 1.5, double: q < 2 })), 'cloth', { tint: old('cloth', (x, y, z) => mix(LINEN, rgb(120, 100, 78), .8 * smooth(.62, .2, hypot(x * 1.9, z + .1))), { seed: 9, foot: 0, size: .3, dust: .35 }) });
  if (q < 2) { for (const e of [-1, 1]) for (let k = 0; k < (q ? 0 : 6); k++) { const z = -.62 + k * .25; s.add(strap([[e * .27, .185, z], [e * .325, .235, z + .01], [e * .345, .19, z + .02], [e * .3, .165, z]], .035, [0, 0, 1], { back: false }), 'cloth', { tint: old('cloth', ROPE, { foot: 0, size: .1 }) }); } s.add(put(warp(less(PILLOW.m ||= carve(S.rough(S.ellipsoid([.2, .055, .1], [0, .05, 0]), .008, .06, 3), [-.24, -.02, -.14], [.24, .13, .14], .016), q ? 24 : 60), (x, y, z) => [x, y - .02 * smooth(.09, 0, hypot(x, z)), z]), { at: [.01, .1, -.56] }), 'cloth', { tint: old('cloth', LINEN, { seed: 2, foot: 0, size: .1 }) }); shoe(s, R, 1, [.12, .1, .3], [0, .5, .1], HIDE[1]); s.add(drift(.5, 1.0, .05, q ? 6 : 10, 71), 'salt', { tint: salty(71) }); }
  return s;
}, { far: 'own', sh: { reach: .3 } });
const PILLOW = {};
parts.lyre_broken = () => {
  // a tortoise's shell with a skin over it, two horns for arms; one has snapped, its bar hangs by the strings
  const make = q => { const s = new Shape(), seg = q ? 6 : 10, shell = put(lathe([[.13, 0], [.125, .03], [.095, .065], [.05, .085], [0, .09]], seg, { squash: 1.25 }), { rot: [PI, 0, 0], at: [0, .092, .06] }), C = rgb(92, 72, 50), at = { rot: [.16, .3, .1], at: [0, .01, .04] };
    s.add(shell, 'bone', { ...at, tint: old('bone', (x, y, z) => mul(C, .7 + .7 * abs(noise(x * 16, y * 16, z * 16, 4))), { size: .1, foot: .02, dust: .5 }) }); s.add(put(lathe([[.13, 0], [.12, .006], [0, .002]], seg, { squash: 1.25 }), { at: [0, .09, .06] }), 'cloth', { ...at, tint: old('cloth', mix(LINEN, C, .25), { size: .1, foot: 0, dust: .35 }) });
    if (q < 2) { const horn = (e, n) => rod([[e * .07, .09, -.06, .013], [e * .12, .1, -.17, .014], [e * .14, .105, -.27, .012], [e * .11, .11, -.37, .01], [e * .1, .125, -.43, .005]].slice(0, n), q ? 3 : 5, true); s.add(horn(-1, 5), 'bone', { ...at, tint: old('bone', BONE_OLD, { size: .1, foot: 0 }) }); s.add(horn(1, 3), 'bone', { ...at, tint: old('bone', BONE_OLD, { size: .1, foot: 0 }) });
      s.add(rod([[-.16, .1, -.385, .009], [.1, .02, -.31, .008]], q ? 3 : 5, true), 'bark', { ...at, tint: old('bark', WOOD_DARK, { size: .1, foot: 0 }) }); s.add(rod([[.18, .013, -.33, .011], [.15, .016, -.44, .008], [.16, .02, -.49, .003]], q ? 3 : 5, true), 'bone', { tint: old('bone', BONE_OLD, { size: .1, foot: .01 }) });
      if (!q) { for (let k = 0; k < 5; k++) s.add(rod([[-.03 + k * .014, .1, .13, .0016], [-.045 + k * .02, .112, -.05, .0016], [-.1 + k * .038, .095 - k * .014, -.375 + k * .012, .0016]], 3), 'cloth', { ...at, tint: paint('cloth', BONE_OLD) }); s.add(put(box(.09, .014, .01), { at: [0, .095, .1] }), 'bark', { ...at, tint: paint('bark', WOOD_DARK) }); s.add(rod([[.05, .05, -.2, .0016], [.14, .03, -.12, .0016], [.2, .008, -.02, .0016], [.17, .006, .06, .0016]], 3), 'cloth', { tint: paint('cloth', BONE_OLD) }); }
      s.add(drift(.2, .24, .02, q ? 6 : 9, 81), 'salt', { tint: salty(81, .2) }); } return s.shade({ reach: .12, bias: .002, dark: .2 }); }; return [make(0), make(1), make(2)];
};
parts.water_skins = () => {
  const skin = (h, r, s) => S.blend(.035, S.ellipsoid([r, h * .4, r * .75], [0, h * .36, 0]), S.limb([0, h * .7, 0], [r * .3, h * .95, 0], r * .4, r * .14), S.limb([r * .3, h * .95, 0], [r * .42, h * 1.04, 0], r * .12, r * .2)), wr = (f, k) => (x, y, z) => { const d = f(x, y, z); return d > .05 ? d : d + .009 * sin(atan2(z, x) * 7 + y * 14 + k) + .008 * noise(x * 12, y * 12, z * 12, k); };
  const A = carve(wr(skin(.44, .15), 1), [-.22, 0, -.18], [.22, .5, .18], .015, 0, { floor: true }), B = carve(wr(S.move(skin(.38, .13), [0, .1, 0], 0, 0, -1.5), 2), [-.14, 0, -.16], [.44, .24, .16], .015, 0, { floor: true });
  const make = q => { const s = new Shape(), n = [170, 50, 12][q]; s.add(less(A, n, { n: .12 }), 'cloth', { at: [-.12, 0, -.06], rot: [0, .4, 0], tint: old('cloth', rgb(112, 86, 62), { seed: 1, foot: .05, size: .15, dust: .5 }) }); s.add(less(B, n, { n: .12 }), 'cloth', { at: [-.02, 0, .16], rot: [0, -.25, 0], tint: old('cloth', rgb(86, 68, 54), { seed: 2, foot: .05, size: .15, dust: .55 }) }); if (q < 2) { s.add(rod([[-.09, .4, -.07, .007], [-.2, .28, .1, .006], [-.3, .012, .14, .006], [-.16, .008, .27, .006], [.1, .008, .3, .006], [.33, .05, .14, .006]], 3), 'cloth', { tint: paint('cloth', ROPE) }); s.add(drift(.38, .33, .03, q ? 6 : 10, 91), 'salt', { tint: salty(91, .2) }); } return s.shade({ reach: .2, bias: .003 }); }; return [make(0), make(1), make(2)];
};
// A shrine that shuts like a book: three boards, a gilt sun in the middle one, half suns on its wings. Before it, a dish.
parts.altar_folding = () => three(q => {
  const s = new Shape(), R = rng(101), t = old('planks', mul(WOOD, .9), { seed: 3, foot: .06, size: .3, dust: .4 }), top = (w, h, lift) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], ...(q === 2 ? [] : [[w * .25, h + lift * .8]]), [0, h + lift], ...(q === 2 ? [] : [[-w * .25, h + lift * .8]]), [-w / 2, h]], half = e => e > 0 ? [[0, 0], [.21, 0], [.21, .5], [.1, .585], [0, .6]] : [[-.21, 0], [0, 0], [0, .6], [-.1, .585], [-.21, .5]];
  const disc = (n, r, a0, a1, rays) => { const m = blank(); for (let k = 0; k < n; k++) { const a = lerp(a0, a1, k / n), b = lerp(a0, a1, (k + 1) / n), c = (a + b) / 2; face(m, [[0, 0, .016], [cos(a) * r, sin(a) * r, .004], [cos(b) * r, sin(b) * r, .004]]); if (rays) face(m, [[cos(a + .06) * r * 1.16, sin(a + .06) * r * 1.16, .002], [cos(c) * r * (k % 2 ? 1.55 : 1.8), sin(c) * r * (k % 2 ? 1.55 : 1.8), .003], [cos(b - .06) * r * 1.16, sin(b - .06) * r * 1.16, .002]].reverse().reverse()); } return m; }, gold = old('gold', GOLD, { foot: 0, size: .1, dust: .15, stain: .2 });
  const mid = new Shape(); mid.add(extrude(top(.44, .5, .1), .035), 'planks', { tint: t }); mid.add(gilt(disc(q ? 7 : 13, .092, 0, TAU, !q)), 'gold', { at: [0, .31, .018], tint: gold }); if (!q) mid.add(put(box(.44, .025, .05), { at: [0, .03, .02] }), 'planks', { tint: t }); s.join(mid, { at: [0, .02, -.1], rot: [-.06, 0, 0] });
  for (const e of [-1, 1]) { const w = new Shape(); w.add(extrude(half(-e).map(p => [p[0] + (-e > 0 ? 0 : 0), p[1]]), .024), 'planks', { tint: t }); if (!q) w.add(gilt(disc(6, .07, e > 0 ? PI / 2 : -PI / 2, e > 0 ? PI * 1.5 : PI / 2, true)), 'gold', { at: [e > 0 ? -.004 : .004, .3, .013], tint: gold }); s.join(w, { at: [e * (.22 + .21 * cos(.75)) - 0, .015, -.1 + .21 * sin(.75) + (e > 0 ? 0 : .03)], rot: [e < 0 ? -.03 : .02, -e * .75, e * .02] }); }
  if (q < 2) { s.add(bowlOf(.075, .035, q ? 6 : 9), 'verdigris', { at: [.02, .02, .14], tint: old('verdigris', BRONZE, { size: .1, foot: .02 }) }); s.add(drift(.42, .26, .035, q ? 6 : 10, 101), 'salt', { tint: salty(101, .25) }); } return s;
}, { far: 'own', sh: { reach: .25, bias: .003 } });

// Candles for the sun, burnt down where they were set, in one skirt of their own wax. FLAMES says where each one's flame would
// stand; the twin named _lit holds nothing but the flames and the shine on the wax: b.whileLit(lamp, 'votives_a_lit', ...) at the
// same place, with b.lamp at the height given on its row.
const VOTIVES = { votives_a: [[0, 0, .15, .03], [.1, .04, .09, .026], [-.09, .06, .11, .024], [.03, -.11, .2, .027], [-.12, -.07, .06, .03], [.14, -.08, .13, .022], [.03, .13, .05, .032], [-.03, .2, .08, .022], [.2, .05, .045, .028]], votives_b: [[0, 0, .24, .034], [-.16, .05, .1, .03], [.15, .07, .16, .026], [.28, -.03, .07, .032], [-.3, -.02, .18, .025], [-.42, .06, .06, .03], [.43, .04, .11, .026], [.06, .14, .045, .034], [-.08, -.08, .13, .025], [.2, .15, .035, .03], [-.24, .15, .05, .026], [.56, -.02, .05, .026], [-.55, 0, .12, .022]] };
const waxy = seed => old('bone', (x, y, z, nx, ny) => mix(WAX, BONE_OLD, .4 * noise(x * 20, y * 9, z * 20, seed) + (ny > .7 ? .25 : 0)), { seed, foot: .012, size: .15, dust: .3, stain: .15 });
for (const [name, list] of Object.entries(VOTIVES)) {
  const rx = max(...list.map(c => abs(c[0]))) + .07, rz = max(...list.map(c => abs(c[1]))) + .07;
  parts[name] = () => three(q => {
    const s = new Shape(), R = rng(7); if (q === 2) { for (const [k, [x, z, h, r]] of list.entries()) if (k % 2 === 0) s.add(rod([[x, 0, z, r * 1.6], [x, h, z, r * 1.2]], 3, false), 'bone', { tint: waxy(k) }); s.add(mound(() => .02, a => 1 / hypot(cos(a) / rx, sin(a) / rz), 6, [1]), 'bone', { tint: waxy(1) }); return s; }
    s.add(mound((x, z) => .02 + .008 * noise(x * 20, z * 20, 1, 3), a => (1 + .25 * noise(cos(a) * 3, sin(a) * 3, 1, 9)) / hypot(cos(a) / rx, sin(a) / rz), q ? 7 : 13, [.7, 1]), 'bone', { tint: waxy(1) });
    for (const [k, [x, z, h, r]] of list.entries()) { const lean = [(R() - .5) * .16, 0, (R() - .5) * .16], m = lathe(q ? [[r * 1.4, 0], [r * .9, h], [0, h - .003]] : [[r * 1.6, 0], [r * 1.03, min(.03, h * .4)], [r, h - .004], [r * .5, h], [0, h - .009]], q ? 4 : h > .1 ? 7 : 6, { hard: 50 }); s.add(warp(m, (a, y, b) => [a * (1 + .12 * noise(a * 40, y * 12, b * 40, k)), y > h - .01 ? y + .35 * a * (R.s ||= 1) * .6 : y, b * (1 + .12 * noise(b * 40, y * 12, a * 40, k + 4))], 60), 'bone', { at: [x, 0, z], rot: lean, tint: waxy(k) }); if (!q) { s.add(rod([[x, h - .01, z, .0028], [x + .003, h + .007, z, .0026], [x + .009, h + .013, z, .001]], 3), 'cloth', { tint: paint('cloth', HOLE) }); if (k % 2) for (let j = 0; j < 2; j++) { const a = R() * TAU, d = r * 1.04; s.add(rod([[x + cos(a) * d, h - .008, z + sin(a) * d, .005], [x + cos(a) * d * 1.05, h * R.range(.4, .7), z + sin(a) * d * 1.05, .0065], [x + cos(a) * d, h * .3, z + sin(a) * d, .001]], 3), 'bone', { tint: waxy(k + j) }); } } }
    return s;
  }, { far: 'own', sh: { reach: .1, bias: .001, dark: .3 } });
  parts[name + '_lit'] = () => [0, 1, 2].map(q => { const s = new Shape(); for (const [k, [x, z, h, r]] of list.entries()) { if (q === 2 && k % 2) continue; s.add(rod([[x, h + .004, z, .002], [x, h + .016, z, .0085 * (q === 2 ? 2 : 1)], [x + .002, h + .032, z, .005], [x + .001, h + .05, z, .0003]].filter((_, j) => q < 2 || j !== 2), q ? 3 : 5), 'bone', { tint: paint('bone', [1.4, .72, .2]), glow: .95 }); if (!q) s.add(put(lathe([[r * .86, 0], [0, .001]], 6), { at: [x, h + .0015, z] }), 'bone', { tint: paint('bone', [.9, .4, .1]), glow: .4 }); } return s; });
}
// What they brought to eat, and what the salt made of it: a dish of figs, pomegranates and one split open.
parts.salt_fruit = () => three(q => {
  const s = new Shape(), R = rng(111), seg = q === 2 ? 4 : q ? 6 : 11, FR = [[.0, .0, .045, 0], [.085, .015, .04, 1], [-.08, .03, .044, 0], [.02, .088, .038, 1], [-.03, -.085, .042, 1], [.075, -.065, .034, 0], [-.09, -.05, .034, 1], [.0, .02, .04, 0]];
  s.add(lathe([[.06, 0], [.07, .02], [.165, .042], [.19, .062], [.178, .06], [.06, .034], [0, .032]], seg, { hard: 40 }), 'marble', { tint: old('marble', CHALK, { size: .15, foot: .02, dust: .3 }) });
  for (const [k, [x, z, r, kind]] of FR.entries()) { if (q === 2 && k > 2) continue; const m = lathe(q ? [[0, -r], [r, 0], [r * .5, r * .85], [0, r]] : kind ? [[r * .7, -r * .7], [r, 0], [r * .6, r * .64], [r * .13, r * 1.1], [0, r * 1.35]] : [[r * .7, -r * .7], [r, 0], [r * .72, r * .72], [r * .2, r * .95], [r * .32, r * 1.25], [0, r * 1.02]], q ? 4 : 6, { hard: 60 }); s.add(warp(m, (a, b, c) => [a * (1 + .12 * noise(a * 30, b * 30, c * 30, k)), b, c * (1 + .12 * noise(c * 30, b * 30, a * 30, k))], 70), 'salt', { at: [x, .055 + r * .8 + (k === 7 ? .055 : 0) + hypot(x, z) * .12, z], rot: [R.range(-.8, .8), 0, R.range(-.8, .8)], tint: old('salt', (a, y, b, nx, ny) => mix(k % 3 === 0 ? rgb(168, 120, 100) : rgb(186, 176, 160), SALT, .55 + .5 * ny + .4 * noise(a * 25, y * 25, b * 25, k)), { size: .1, foot: 0, dust: 0, mottle: .2, stain: .1 }) }); }
  if (q < 2) s.add(drift(.27, .25, .012, q ? 6 : 10, 111), 'salt', { tint: salty(111, .2) }); return s;
}, { far: 30, sh: { reach: .1, bias: .0015, dark: .25 } });
// Clay lamps no longer than a hand. LAMPS: where each spout burns.
const LAMPS = [[0, 0, .3, 1], [.13, .07, 1.5, .85], [-.12, .08, -.7, .95], [.05, -.14, 2.7, .9], [-.1, -.1, -2, .8]];
const lampAt = ([x, z, yaw, k]) => [x + sin(yaw) * .078 * k, .034 * k, z + cos(yaw) * .078 * k];
parts.clay_lamps = () => three(q => {
  const s = new Shape(), R = rng(121), C = rgb(174, 142, 112); for (const [k, [x, z, yaw, g]] of LAMPS.entries()) { const o = new Shape(), seg = q === 2 ? 4 : q ? 5 : 8, t = old('plaster', (px, py, pz) => mix(mul(C, .85 + .05 * k), HOLE, .92 * smooth(.02, .009, hypot(px, (py - .033) * .8, pz - .086)) + .9 * smooth(.014, .004, hypot(px, pz)) * (py > .02 ? 1 : 0)), { seed: k, size: .1, foot: .01, dust: .45 });
    o.add(lathe(q ? [[.026, 0], [.043, .018], [.03, .034], [0, .028]] : [[.026, 0], [.044, .017], [.036, .032], [.013, .031], [0, .022]], seg + (q ? 0 : 2), { hard: 40 }), 'plaster', { tint: t }); o.add(rod([[0, .017, .03, .02], [0, .019, .062, .015], [0, .026, .08, .0145], [0, .03, .09, .009]].slice(0, q ? 3 : 4), q ? 3 : 5, true), 'plaster', { tint: t }); if (!q) o.add(strap([[0, .03, -.03], [0, .046, -.05], [0, .034, -.066], [0, .014, -.042]], .012, [1, 0, 0]), 'plaster', { tint: t }); s.join(o, { at: [x, 0, z], rot: [0, yaw, 0], scale: g }); }
  if (q < 2) s.add(drift(.25, .24, .01, q ? 6 : 9, 121), 'salt', { tint: salty(121, .2) }); return s;
}, { far: 34, sh: { reach: .06, bias: .001, dark: .3 } });
parts.clay_lamps_lit = () => [0, 1, 2].map(q => { const s = new Shape(); for (const [k, l] of LAMPS.entries()) { if (q === 2 && k % 2) continue; const [x, y, z] = lampAt(l); s.add(rod([[x, y, z, .002], [x, y + .011, z, .008 * (q === 2 ? 2 : 1)], [x + .002, y + .028, z, .0045], [x + .001, y + .044, z, .0003]].filter((_, j) => q < 2 || j !== 2), q ? 3 : 5), 'bone', { tint: paint('bone', [1.4, .72, .2]), glow: .95 }); } return s; });
// A face of gold leaf on plaster, lying on its back with open eyes. Seen from its chin (+z).
parts.mask_gold = () => {
  const face0 = S.blend(.02, S.both(S.ellipsoid([.085, .06, .125], [0, 0, 0]), (x, y) => -y - .002), S.limb([0, .05, -.035], [0, .078, .018], .009, .015), S.limb([-.045, .056, -.045], [-.014, .06, -.04], .008, .007), S.limb([.045, .056, -.045], [.014, .06, -.04], .008, .007), S.ellipsoid([.026, .013, .008], [0, .05, .052]), S.ellipsoid([.023, .013, .009], [0, .047, .064]), S.ellipsoid([.02, .014, .018], [0, .032, .096])), eyes = both(e => S.ellipsoid([.021, .05, .0095], [e * .033, .06, -.022])), mouth = S.box([.017, .02, .0022], [0, .065, .0575]);
  const f = (x, y, z) => max(S.union(S.carve(.004, face0, ...eyes, mouth), S.both(S.shell(S.ellipsoid([.112, .03, .15], [0, -.012, 0]), .004), (a, b) => -b + .001))(x, y, z), -(hypot(x - .1, z + .1) - .035) * .8), raw = carve(f, [-.13, -.01, -.17], [.13, .11, .17], .0065, 0, {}), t = (x, y, z) => { const e = min(hypot((abs(x) - .033) * .5, (z + .022) * 1.1)), k = smooth(.011, .004, e); return k; };
  const g = old('gold', (x, y, z, nx, ny) => mix(mix(GOLD, rgb(150, 92, 60), smooth(.1, .5, noise(x * 26, y * 26, z * 26, 3)) * .8), HOLE, max(t(x, y, z), smooth(.0045, .001, hypot(z - .0575, max(0, abs(x) - .014))))), { size: .1, foot: .012, dust: .35, stain: .15 });
  return [360, 100, 18].map((n, q) => { const s = new Shape(); s.add(gilt(less(raw, n, { n: .22 })), 'gold', { at: [0, .012, 0], rot: [.05, .12, .06], tint: (x, y, z, ...m) => { const c = cos(-.12), d = sin(-.12); return g(x * c + z * d, y - .012, -x * d + z * c, ...m); } }); if (q < 2) s.add(drift(.17, .21, .026, q ? 6 : 10, 131), 'salt', { tint: salty(131, .2) }); return s.shade({ reach: .08, bias: .001, dark: .22 }); });
};
// The shears that cut their hair, and the hair.
const blades = (s, q, o) => { const t = old('iron', mix(RUST, SHADE, .4), { size: .1, foot: .006, dust: .4 }), one = e => { const m = blank(), P = [[0, .0], [.026, .02], [.02, .16], [0, .2]].map(([a, z]) => [e * (.006 + a * .55 + (.2 - z) * .13), z]), T = .006, y = e > 0 ? .008 : .004; const a = P.map(p => [p[0], y, p[1]]), b = P.map(p => [p[0], y + T, p[1]]); const f = e > 0 ? l => l : l => l.slice().reverse(); face(m, f([b[0], b[3], b[2], b[1]])); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; face(m, f([a[k], b[k], b[j], a[j]])); } return m; }; for (const e of [-1, 1]) s.add(one(e), 'iron', { ...o, tint: t }); s.add(rod([[.026, .01, .01, .006], [.036, .012, -.07, .006], [.026, .012, -.125, .008], [0, .012, -.142, .0085], [-.026, .012, -.125, .008], [-.036, .01, -.07, .006], [-.026, .008, .01, .006]].filter((_, k) => q < 1 || k % 2 === 0), q ? 3 : 4), 'iron', { ...o, tint: t }); };
parts.shears = () => [0, 1, 2].map(q => { const s = new Shape(); blades(s, q, { rot: [0, .4, 0] }); if (!q) s.add(drift(.12, .15, .008, 9, 141), 'salt', { tint: salty(141, .1) }); return s.shade({ reach: .06, bias: .001, dark: .35 }); });
parts.hair_braids = () => three(q => {
  const s = new Shape(), R = rng(151), HAIR = [rgb(64, 48, 38), rgb(40, 34, 30), rgb(110, 84, 58), rgb(150, 138, 120), rgb(84, 62, 46)], high = dome(.42, .38, .2, 151), n = q ? 8 : 14; s.add(mound((x, z) => high(x, z) * .8, lobes(.36, .32, 151), q ? 6 : 10, q ? [1] : [.55, 1]), 'cloth', { tint: old('cloth', mul(HAIR[1], .4), { size: .1, dust: 0, foot: .02 }) });
  for (let k = 0; k < n; k++) {                              // a braid swells and narrows with every turn of its three strands
    const a = k * 2.4, r0 = sqrt(k / n) * .3, x = cos(a) * r0, z = sin(a) * r0, d = a + PI / 2 + R.range(-.5, .5), L = R.range(.42, .66), m = q ? 5 : 11, pts = [], b0 = R.range(1.4, 3) * (R() < .3 ? -1 : 1); let px = x - cos(d) * L / 2, pz = z - sin(d) * L / 2, dir = d - b0 / 2;
    for (let j = 0; j <= m; j++) { const t = j / m; pts.push([px, max(.012, high(px, pz) + .025) + (k / n) * .04, pz, (q ? .023 : j % 2 ? .029 : .0185) * (1 - .42 * t) * (j === m ? .5 : 1)]); dir += b0 / m; px += cos(dir) * L / m; pz += sin(dir) * L / m; }
    const c = R.pick(HAIR); s.add(rod(pts, 3, false), 'straw', { tint: old('straw', (px2, py, pz2, nx, ny) => mul(c, .75 + .5 * max(0, ny)), { seed: k, size: .1, dust: .3, foot: .01 }) }); if (!q && k % 2) { const e = pts[m - 1]; s.add(rod([[e[0], e[1], e[2], .013], [pts[m][0], pts[m][1], pts[m][2], .015]], 4), 'cloth', { tint: paint('cloth', k % 4 === 1 ? RED : LINEN) }); }
  }
  if (!q) blades(s, 0, { at: [.4, .0, .2], rot: [0, 2.2, 0] }); if (q < 2) s.add(drift(.52, .46, .02, q ? 6 : 10, 151), 'salt', { tint: salty(151, .3) }); return s;
}, { layer: 'straw', rings: [.5, 1], seg: 7, dim: .8, sh: { reach: .12, bias: .002, dark: .2 } });

/* ---------------------------------------------------------------- what the sea left */
const bleached = (seed, base = rgb(198, 190, 174)) => old('bark', (x, y, z, nx, ny) => mul(base, ny < -.2 ? .7 : 1), { seed, foot: .07, size: .35, dust: .35, stain: .5 });
const tarred = (seed, k = 1) => old('hull', mul(rgb(74, 66, 58), k), { seed, foot: .06, size: .4, dust: .5, stain: .2 });
// A tree that came from another country, barkless and grey: a trunk with the stubs of its roots. 2.4 m along x.
parts.driftwood = () => three(q => {
  const s = new Shape(), t = bleached(1), n = q === 2 ? 3 : q ? 5 : 8, tr = Array.from({ length: n + 1 }, (_, k) => { const u = k / n; return [lerp(-.95, 1.2, u), .15 + .14 * sin(u * 2.7) + .02 * noise(u * 6, 1, 1, 2), .18 * sin(u * 4.2) - .05, lerp(.16, .045, u ** .8) * (1 + .18 * noise(u * 8, 2, 1, 3))]; }), arm = p => s.add(rod(p, q ? 3 : 5), 'bark', { tint: t });
  s.add(warp(tube(tr, q === 2 ? 4 : q ? 5 : 8, { twist: 1.2, tile: .5 }), (x, y, z) => [x, y + .02 * noise(x * 5, y * 16, z * 16, 4), z + .02 * noise(x * 5, z * 16, y * 16, 5)], 60), 'bark', { tint: t });
  for (const [a, b, c, r] of [[-.35, .42, -.22, .07], [-.36, .3, .32, .075], [-.42, -.05, -.34, .065], [-.4, .08, .12, .06]].slice(0, q === 2 ? 2 : 4)) arm([[-.88, .16, -.05, r * 1.5], [-.9 + a * .5, .17 + b * .55, -.05 + c * .6, r], [-.9 + a * .8, max(.03, .15 + b), -.05 + c, r * .35]]);
  if (q < 2) { arm([[.35, .3, -.02, .05], [.5, .42, -.2, .038], [.72, .46, -.34, .02], [.8, .55, -.36, .006]]); arm([[.7, .26, .04, .04], [.9, .2, .22, .03], [1.15, .07, .3, .012]]); s.add(drift(1.15, .42, .09, q ? 7 : 11, 1), 'salt', { tint: salty(1) }); }
  return s;
}, { far: 'own' });
// What was a boat's side. Its planks lie as they were nailed, all much the same way.
parts.wrack_planks = () => three(q => {
  const s = new Shape(), R = rng(5), n = q === 2 ? 4 : q ? 6 : 10; for (let k = 0; k < n; k++) { const L = R.range(1.1, 2.4), a = R.range(-.3, .3) + (k === 3 ? .5 : 0), x = R.range(-.25, .25), z = lerp(-.62, .62, (k + .5) / n) + R.range(-.08, .08), y = .03 + (k % 3) * .055 + R() * .04, up = R.range(-.02, .12) * (k % 2), w = R.range(.16, .26), d = [cos(a) * L / 2, up, sin(a) * L / 2], tar = k % 3 !== 1; s.add(board(R, [x - d[0], y, z - d[2]], [x + d[0], y + up * 2, z + d[2]], w, .035, unit([0, 1, R.range(-.15, .15)]), { chew: .16, seg: q ? 1 : 2, bow: R.range(-.01, .05), caps: 3 }), tar ? 'hull' : 'planks', { tint: tar ? tarred(k, R.range(.8, 1.2)) : old('planks', WOOD, { seed: k, foot: .05, size: .3 }) }); }
  if (q < 2) { s.add(rod([[-.7, .1, -.55, .05], [-.62, .3, -.1, .055], [-.6, .34, .3, .05], [-.7, .16, .7, .04]], q ? 3 : 5, true), 'bark', { tint: bleached(3, WOOD_DARK) }); s.add(drift(1.15, .85, .07, q ? 7 : 11, 5), 'salt', { tint: salty(5) }); } return s;
}, { far: 'own' });
// Netting laid over a field f from above: long diamonds of twine, some torn.
function meshes(f) {
  const top = (x, z) => { let y = .8; for (let k = 0; k < 40 && y > 0; k++) { const d = f(x, y, z); if (d < .004) break; y -= max(.004, d * .7); } return max(.008, y + .012); }, m = blank(), R = rng(3), nx = 13, nz = 9, P = (i, j) => { const x = lerp(-.98, 1, i / nx) + .05 * noise(j * .7, i * .4, 1, 5), z = lerp(-.62, .98, (j + (i % 2) * .5) / nz) + .05 * noise(i * .6, j * .5, 2, 6); return [x, top(x, z), z]; };
  const line = (a, b) => { const d = sub3(b, a), s = mul(unit([-d[2], 0, d[0]]), .0065); face(m, [add3(a, s), add3(b, s), add3(b, s, -1), add3(a, s, -1)]); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (const e of i % 2 ? [0, 1] : [-1, 0]) { const x = lerp(-1, 1, i / nx), z = lerp(-.62, .98, j / nz); if (R() < .07 || hypot(x * .9, (z - .2) * 1.15) > 1.02 || j + e < 0) continue; line(P(i, j), P(i + 1, j + e)); }
  return up(m);
}
// Nets thrown down wet, that dried into one stiff heap; cork floats, and a line that ran out of it.
const NET = {}; parts.nets_dried = () => {
  const f0 = S.blend(.16, S.ellipsoid([.62, .3, .5], [-.12, .1, 0]), S.ellipsoid([.4, .22, .36], [.45, .06, .16]), S.ellipsoid([.3, .2, .3], [-.35, .24, -.12]), S.ellipsoid([.5, .09, .4], [.1, .02, -.4])), f = (x, y, z) => { const d = f0(x, y, z); return d > .16 ? d : d + .055 * ridged(x * 2.4 + y, y * 3.2, z * 2.4 - y * .6, 5, 2) + .014 * ridged(x * 8, y * 8, z * 8, 7, 1); };
  const C = rgb(92, 84, 70), t = old('cloth', (x, y, z, nx, ny) => mul(mix(C, rgb(58, 66, 62), .5 + noise(x * 2, y * 2, z * 2, 3)), .75 + .35 * ny + .5 * ridged(x * 6, y * 6, z * 6, 5, 1) * .5), { seed: 3, foot: .07, size: .25, dust: .45, mottle: .5 }), sh = { reach: .35, dark: .16 };
  const make = q => { const s = new Shape(), R = rng(5); s.add(less(NET.m ||= carve(f, [-1, 0, -1], [1.05, .75, .9], .034, 0, { floor: true }), [250, 100, 24][q], { n: .15 }), 'cloth', { tint: t }); if (!q) s.add(meshes(f), 'straw', { tint: old('straw', ROPE, { seed: 4, foot: .012, size: .2, dust: .3 }) }); if (q < 2) { for (const [x, y, z] of [[-.62, .2, .28], [.12, .34, .16], [.55, .24, .1], [.42, .06, .58], [-.2, .06, .62], [-.72, .05, -.3], [.86, .05, .34]].slice(0, q ? 4 : 7)) s.add(put(lathe([[0, -.06], [.05, -.045], [.058, 0], [.05, .045], [0, .06]], q ? 4 : 7, { hard: 60 }), { at: [x, y, z], rot: [R() * 3, R() * 3, 0] }), 'bone', { tint: old('bone', rgb(156, 122, 88), { seed: 2, foot: 0, size: .1, dust: .4 }) }); s.add(rod([[.5, .2, .3, .014], [.62, .1, .5, .014], [.55, .014, .72, .014], [.2, .014, .82, .014], [-.3, .014, .72, .014], [-.62, .014, .84, .014]], 3), 'straw', { tint: old('straw', ROPE, { size: .2, foot: .01 }) }); s.add(drift(1.02, .92, .05, q ? 7 : 11, 7), 'salt', { tint: salty(7) }); } return s.shade(sh); }; return [make(0), make(1), make(2)];
};
parts.rope_coil = () => three(q => {
  const s = new Shape(), t = old('straw', (x, y, z, nx, ny) => mul(ROPE, .72 + .4 * max(0, ny)), { seed: 2, foot: .03, size: .2, dust: .5 }), r = .027, tail = [[.2, .15, .35, r], [.39, .07, .34, r], [.49, r, .43, r], [.45, r, .56, r], [.26, r, .6, r], [.04, r, .52, r], [-.14, r, .57, r], [-.2, r, .7, r * .9]];
  if (q) s.add(lathe(q === 2 ? [[.34, 0], [.32, .17], [.2, .17], [.18, 0]] : [[.33, 0], [.35, .06], [.32, .09], [.35, .14], [.31, .19], [.2, .17], [.18, 0]], q === 2 ? 6 : 9, { hard: 80, tile: .25 }), 'straw', { tint: t }); if (q === 2) return s;
  if (!q) { const pts = [], turns = 3, n = 40; for (let k = 0; k <= n; k++) { const u = k / n * turns, a = u * TAU + .1; pts.push([sin(a) * (.31 + .022 * sin(u * 9)), r + u * .05 + .006 * sin(a * 3), cos(a) * (.3 + .02 * sin(u * 7 + 1)), r]); } s.add(rod([...pts, ...tail], 4, true), 'straw', { tint: t }); s.add(lathe([[.285, .15], [.24, .17], [.2, .14], [.19, 0]], 10, { hard: 60, tile: .25 }), 'straw', { tint: old('straw', mul(ROPE, .6), { seed: 5, foot: 0, size: .2 }) }); } else s.add(rod([[.03, .18, .3, r], ...tail.filter((_, k) => k !== 4)], 3, true), 'straw', { tint: t });
  s.add(drift(.44, .5, .028, q ? 6 : 10, 3, { at: [0, .08] }), 'salt', { tint: salty(3) }); return s;
}, { far: 'own', sh: { reach: .25, bias: .003 } });

// A fish that lay down on its side in the last inch of water; only its bones are left. 1 m along x, head to +x.
parts.fish_bones = () => three(q => {
  const s = new Shape(), t = bony(3, { foot: .008, dust: .2 }), n = q === 2 ? 6 : q ? 10 : 19, y0 = .028, line = u => [lerp(.26, -.4, u), y0 + .012 * sin(u * 5), .03 * sin(u * 3)];
  s.add(rod(Array.from({ length: q ? 4 : 9 }, (_, k) => { const u = k / (q ? 3 : 8); return [...line(u), lerp(.017, .006, u)]; }), q ? 3 : 4), 'bone', { tint: t });
  const m = blank(); for (let k = 0; k < n; k++) for (const e of [-1, 1]) { const u = (k + .5) / n, p = line(u), l = lerp(.17, .035, u ** 1.2) * (e > 0 && u < .55 ? 1.15 : .85) * (1 - .35 * smooth(.12, 0, u)), w = q ? .011 : .006, back = .07 * (1 - u * .4), tip = [p[0] - back, .008, p[2] + e * l], mid = [p[0] - back * .35, p[1] + .022, p[2] + e * l * .5]; if (!q && k === 7 && e > 0) continue; const T = (a, b, c) => face(m, e > 0 ? [a, b, c] : [a, c, b]); T([p[0] + w, p[1] + .004, p[2]], [p[0] - w, p[1] + .004, p[2]], mid); T([mid[0] + w * .8, mid[1], mid[2]], [mid[0] - w * .8, mid[1], mid[2]], tip); }
  const u0 = up(m); s.add(u0, 'bone', { tint: t });
  // the head: a cheek plate, a jaw, a round hole where it looked at the sky; the tail a fan
  const head = blank(), H = [[.27, .06, -.085], [.36, .075, -.06], [.45, .05, -.012], [.485, .03, .02], [.42, .04, .035], [.34, .05, .08], [.27, .05, .085]], c = [.35, .085, .0]; for (let k = 0; k < H.length; k++) { const a = H[k], b = H[(k + 1) % H.length]; face(head, [c, b, a]); face(head, [a, b, [b[0], 0, b[2]], [a[0], 0, a[2]]]); } s.add(up(normals(head, 50)), 'bone', { tint: (x, y, z, ...r) => mul(t(x, y, z, ...r), 1) }); s.add(put(lathe([[.017, 0], [0, .002]], q ? 5 : 8), { at: [.385, .077, -.02], rot: [.06, 0, -.35] }), 'cloth', { tint: paint('cloth', HOLE) });
  if (q < 2) s.add(up(normals(merge(face(blank(), [[.33, .03, .1], [.47, .025, .045], [.478, .012, .062], [.34, .008, .125]])), 40)), 'bone', { tint: t });
  const tail = blank(); for (let k = 0; k < (q ? 2 : 6); k++) { const a = lerp(-.75, .75, k / (q ? 1 : 5)); face(tail, [[-.385, .026, .012 * sin(3) + (k % 2) * .004], [-.4 - cos(a) * .12, .01, sin(a) * .17 - .014 + .01], [-.4 - cos(a) * .12, .01, sin(a) * .17 + .02]]); } s.add(up(tail), 'bone', { tint: t });
  s.add(drift(.58, .3, .012, q ? 7 : 12, 3), 'salt', { tint: salty(3, .4) }); return s;
}, { far: 'own', sh: { reach: .1, bias: .0015, dark: .25 } });
// Small silver ones, a whole shoal, caught by the same crust and all facing one way.
parts.fish_shoal = () => three(q => {
  const s = new Shape(), R = rng(7), C = rgb(150, 146, 138); s.add(mound((x, z) => .035 + .03 * noise(x * 3, z * 3, 1, 4), a => (1 + .3 * noise(cos(a) * 2, sin(a) * 2, 1, 7)) / hypot(cos(a) / .72, sin(a) / .55), q ? 8 : 14, [.5, .85, 1].slice(q ? 1 : 0)), 'salt', { tint: salty(7) });
  for (let k = 0; k < (q === 2 ? 5 : 17); k++) { const r = sqrt((k + .5) / 17), a = k * 2.4, x = cos(a) * r * .58, z = sin(a) * r * .42, g = R.range(.75, 1.2), m = blank(), P = q ? [[.1, 0, 0], [0, .028, -.03], [0, .028, .03], [-.09, .012, 0], [-.135, .02, -.032], [-.135, .02, .032]] : [[.11, .006, 0], [.03, .034, -.036], [.03, .034, .034], [-.09, .014, 0], [-.14, .02, -.036], [-.135, .02, .036], [.02, .046, 0]], T = (i, j, l) => face(m, [P[i], P[j], P[l]]);
    if (q) { T(0, 1, 2); T(1, 3, 2); T(3, 4, 5); } else { T(0, 1, 6); T(0, 6, 2); T(1, 3, 6); T(6, 3, 2); T(3, 4, 5); const lo = (p, k2) => [p[0], -.02, p[2] * k2]; face(m, [P[0], P[2], lo(P[2], 1.1), lo(P[0], 1)]); face(m, [P[2], P[3], lo(P[3], 1), lo(P[2], 1.1)]); face(m, [P[1], P[0], lo(P[0], 1), lo(P[1], 1.1)]); face(m, [P[3], P[1], lo(P[1], 1.1), lo(P[3], 1)]); }
    if (q && k % 2 && q < 2) continue; s.add(normals(m, 40), 'bone', { at: [x, .035 + R() * .014, z], rot: [R.range(-.12, .12), R.range(-.35, .35) + .3, R.range(-.05, .28)], scale: g, tint: old('bone', (px, py, pz, nx, ny) => mix(mul(C, .55 + .6 * max(0, ny)), HOLE, smooth(.012, .005, hypot(px - x - .07 * g, pz - z))), { seed: k, foot: .045, size: .08, dust: .3, keep: .5 }) }); }
  return s;
}, { far: 'own', sh: { reach: .1, bias: .0015, dark: .25 } });
// Something three metres long that breathed water: dried whole, its hide sunk between its ribs, its mouth still open. Head to +z.
const BIG = {}; parts.fish_mummy = () => {
  const mid = z => .1 * sin(z * 1.5 + .6), body = S.blend(.09, S.limb([0, .3, .75], [0, .32, .1], .27, .33), S.limb([0, .32, .1], [0, .24, -.75], .32, .16), S.limb([0, .24, -.75], [0, .24, -1.15], .15, .075), S.limb([0, .32, .75], [0, .38, 1.22], .25, .13), S.limb([0, .2, .8], [0, .1, 1.18], .2, .075)), flat = (x, y, z) => body(x * 1.45, y, z) * .8;
  const fin = (z0, z1, h, lean) => (x, y, z) => { const u = (z - z0) / (z1 - z0), top = h * sin(clamp(u) * PI) ** .6; return max(abs(x) - .018, y - .58 * 1 - top + abs(u - .5) * .1, z0 - z - lean * (y - .5), z - z1 - lean * (y - .5), .3 - y); }, tail = (x, y, z) => { const u = (-1.05 - z) / .5, w = .1 + .42 * u; return max(abs(x) - .02, -u, u - 1 + .35 * smooth(.3, 0, abs(y - .24) / max(w, .01)), abs(y - .24) - w) * .8; };
  const raw0 = S.union(S.blend(.03, flat, S.both(S.box([.6, .7, 1.6], [0, .4, 0]), fin(-.35, .35, .2, .35))), tail, S.move(S.box([.012, .16, .1], [0, -.1, 0], .01), [.2, .2, .45], .3, -.5, -.6), S.move(S.box([.012, .16, .1], [0, -.1, 0], .01), [-.2, .2, .45], -.3, -.5, .6)), mouth = S.move(S.ellipsoid([.2, .075, .34]), [0, .25, 1.24], 0, .04, 0), eye = [1, -1].map(e => S.ellipsoid([.07, .045, .05], [e * .14, .38, .95]));
  const ribbed = z => smooth(.62, .5, z) * smooth(-.75, -.5, z), f = (x, y, z) => { x -= mid(z); const d = S.cut(raw0, mouth, ...eye)(x, y, z); return d > .06 || d < -.06 ? d : d - .012 * ribbed(z) * abs(sin(z * 24 + y * 5)) * smooth(.12, .3, abs(y - .62)) + .006 + .01 * noise(x * 9, y * 9, z * 9, 3) + .014 * smooth(.02, 0, abs(z - .68 + (y - .3) ** 2 * .6)); };
  const S0 = rgb(126, 118, 106), t = old('bone', (x, y, z, nx, ny) => { const u = x - mid(z); let c = mix(S0, rgb(78, 72, 66), smooth(.35, .62, y) * .8); c = mix(c, rgb(188, 176, 154), smooth(.24, .1, y)); c = mul(c, 1 - .45 * ribbed(z) * smooth(.6, 0, abs(sin(z * 24 + y * 5))) * (1 - abs(ny))); return mix(c, HOLE, max(smooth(.085, .045, hypot(abs(u) - .14, y - .38, z - .95)), smooth(.02, -.06, mouth(u, y, z)))); }, { seed: 3, foot: .12, size: .7, dust: .45, keep: .4 });
  const make = q => { const s = new Shape(); s.add(less(BIG.m ||= carve(f, [-.45, 0, -1.65], [.5, .95, 1.6], .034, 0, { floor: true }), [620, 180, 40][q], { n: .16 }), 'bone', { tint: t }); if (!q) s.add(put(teeth(9, 0, .035, rng(3), { wide: .2, z: 1.31, gap: .2 }), { at: [mid(1.3), .325, 0] }), 'bone', { tint: paint('bone', BONE) }); if (q < 2) s.add(drift(.62, 1.62, .13, q ? 8 : 13, 9), 'salt', { tint: salty(9) }); return s.shade({ reach: .5, dark: .18 }); }; return [make(0), make(1), make(2)];
};
// Kelp, dried black, lying as the last wave combed it. Its strands run along x.
parts.kelp_dried = () => three(q => {
  const s = new Shape(), R = rng(9), n = q === 2 ? 4 : q ? 9 : 15; for (let k = 0; k < n; k++) { const z0 = lerp(-.6, .6, (k + .5) / n) * .7 + R.range(-.1, .1), L = R.range(1.1, 2.1), m = q === 2 ? 2 : q ? 3 : 7, w = R.range(.05, .1) * (q === 2 ? 2.2 : 1), x0 = -1 + R() * .4, ph = R() * 6, y = .012 + (k % 4) * .012, pts = []; for (let j = 0; j <= m; j++) { const u = j / m; pts.push([x0 + u * L, y + (q ? 0 : .028 * max(0, sin(u * 13 + ph))) + .006 * (j % 2), z0 + .2 * sin(u * 3 + ph * .4) * u + .05 * sin(u * 8 + ph), sin((.08 + u * .9) * PI) * .8 + .25]); }
    const st = strap(pts, w, j => [.25 * sin(j * 2 + ph), .35 * sin(j * 1.7 + ph), 1], { back: false }); s.add(up(st), 'cloth', { tint: old('cloth', (x, y2, z, nx, ny) => mix(KELP, rgb(58, 52, 38), .4 * noise(x * 3, k, 1, 4) + .2), { seed: k, size: .2, foot: 0, dust: .16 }) }); }
  if (q < 2) { s.add(rod([[-1.05, .02, .02, .05], [-.98, .05, .04, .034], [-.8, .035, .02, .016]], q ? 3 : 5), 'cloth', { tint: old('cloth', KELP, { size: .1, dust: .3, foot: .02 }) }); for (let k = 0; k < (q ? 0 : 8); k++) s.add(put(lathe([[0, -.03], [.02, 0], [0, .03]], 5, { hard: 80 }), { at: [R.range(-.6, .8), .035, R.range(-.4, .4)], rot: [PI / 2, R() * 3, 0] }), 'cloth', { tint: old('cloth', KELP, { size: .1, dust: .3, foot: 0 }) }); s.add(drift(1.15, .55, .012, q ? 7 : 12, 9), 'salt', { tint: salty(9) }); } return s;
}, { far: 'own', sh: { reach: .12, bias: .003, dark: .4 } });
// Glass that is not see-through, since nothing here is: dark, a pale sky on its shoulder, salt round its foot.
const glassy = (c, foot = .02) => paint('marble', (x, y, z, nx, ny, nz) => mix(mix(mul(c, .5), mul(mix(c, IVORY, .3), 1.05), smooth(.4, .98, ny + .25 * nx)), SALT, .85 * smooth(foot, foot * .3, y + foot * .5 * noise(x * 30, y * 30, z * 30, 3)))), SEA = rgb(74, 100, 92), AMBER = rgb(92, 62, 36), SLATE = rgb(66, 78, 82);
const ball = (r, n) => { const p = []; for (let k = 0; k <= n; k++) { const a = k / n * PI; p.push([sin(a) * r, r - cos(a) * r]); } return p; };
parts.glass_floats = () => three(q => {
  const s = new Shape(), R = rng(11); for (const [k, [x, z, r, c]] of [[-.14, .02, .15, SEA], [.12, .1, .1, SLATE], [.16, -.12, .075, SEA], [-.02, .26, .065, AMBER], [-.3, .24, .06, SEA]].entries()) { if (q === 2 && k > 2) continue; s.add(lathe(ball(r, q === 2 ? 3 : q ? 4 : k ? 5 : 7), q === 2 ? 4 : q ? 6 : k ? 8 : 11, { hard: 180 }), 'marble', { at: [x, -r * .12, z], tint: glassy(c, r * .5) }); if (k > 1 || q === 2) continue; for (let j = 0; j < (q ? 1 : 3); j++) { const a = j * PI / 3 + .5 + k, m = q ? 7 : 11, d = r * 1.03; s.add(rod(Array.from({ length: m + 1 }, (_, i) => { const b = i / m * PI * 1.7 - PI * .85; return [x + cos(a) * sin(b) * d, r * .88 + cos(b) * d, z + sin(a) * sin(b) * d, .007]; }).filter(p => p[1] > -.01), 3), 'straw', { tint: old('straw', ROPE, { size: .1, foot: .02 }) }); } }
  if (q < 2) s.add(drift(.36, .34, .03, q ? 6 : 10, 11, { at: [-.05, .06] }), 'salt', { tint: salty(11, .3) }); return s;
}, { far: 'own', sh: { reach: .15, bias: .002, dark: .3 } });
parts.sea_bottles = () => three(q => {
  const s = new Shape(), R = rng(13), wine = [[.038, 0], [.04, .16], [.034, .185], [.014, .215], [.013, .27], [.017, .275], [.012, .285], [0, .28]], flask = [[.05, 0], [.062, .05], [.055, .1], [.02, .135], [.016, .17], [.022, .176], [0, .178]], low = p => p.filter((_, k) => q === 2 ? k === 0 || k === 2 || k === p.length - 1 : k % 2 === 0 || k === p.length - 1); for (const [k, [x, z, pf, c, rot, y]] of [[-.12, -.04, wine, SEA, [.18, 0, .1], -.03], [.05, .06, flask, AMBER, [0, 0, .06], -.005], [.14, -.1, wine, SLATE, [1.62, .7, 0], .034], [-.05, .14, flask, SEA, [-.5, 0, .4], -.03], [-.2, .12, wine, AMBER, [1.7, -1.1, 0], .034]].entries()) { if (q === 2 && k === 3) continue; s.add(lathe(q ? low(pf) : pf, q === 2 ? 3 : q ? 5 : 9, { hard: 55 }), 'marble', { at: [x, y, z], rot, tint: glassy(c, .025) }); }
  if (q < 2) s.add(drift(.3, .24, .022, q ? 6 : 10, 13), 'salt', { tint: salty(13, .2) }); return s;
}, { far: 'own', sh: { reach: .12, bias: .002, dark: .3 } });
const rusty = (seed, base = RUST, o = {}) => old('iron', (x, y, z, nx, ny) => mix(base, RUST_DARK, .4 + .8 * noise(x * 4, y * 4, z * 4, seed)), { seed, foot: .16, size: .5, dust: .45, stain: .5, ...o });
const dent = (x, y, z) => { const d = .09 * smooth(.42, .1, hypot(y - .5, (x - .2) * 1.2, (z - .22) * 1.2)); return [x - d * .7, y, z - d * .7]; };
// An iron drum, 88 cm: two hoops rolled into it, a dent, its lid gone in. The other lies half under the salt with its mouth open.
const barrel = (q, floor = false) => { const p = [[.02, .01], [.285, .012], [.298, 0], [.292, .03], [.284, .05], [.284, .27], [.298, .29], [.284, .31], [.284, .56], [.298, .58], [.284, .6], [.284, .84], [.298, .87], [.29, .88], [.27, .86], [.268, .39]], l = [[.29, 0], [.284, .29], [.296, .3], [.284, .58], [.296, .59], [.292, .88], [.27, .87], [.268, .39]], k = q === 2 ? [[.29, 0], [.29, .88], [.268, .87], [.262, .39]] : q ? l : p.slice(1); if (floor) k.unshift([0, .02]); return warp(lathe(k, [13, 8, 6][q], { hard: 35 }), dent, 40); };
parts.iron_drum = () => three(q => { const s = new Shape(), at = { rot: [.03, .4, -.05], at: [0, -.03, 0] }, t = rusty(3, mix(RUST, rgb(150, 140, 122), .3)); s.add(barrel(q), 'iron', { ...at, tint: t }); s.add(up(warp(mound((x, z) => .64 + .05 * noise(x * 8, z * 8, 1, 3), () => .274, [13, 8, 6][q], [1], { sink: -.58 }), dent)), 'salt', { ...at, tint: salty(3, .2) }); if (q < 2) s.add(drift(.52, .46, .14, q ? 7 : 11, 3, { at: [.03, .05] }), 'salt', { tint: salty(3) }); return s; }, { far: 'own' });
parts.iron_drum_lying = () => three(q => { const s = new Shape(), t = rusty(5); s.add(put(barrel(q, true), { at: [0, -.44, 0] }), 'iron', { at: [0, .19, 0], rot: [0, .15, 1.5], tint: t }); s.add(put(warp(lathe([[.27, .4], [0, .402]], [13, 8, 6][q]), dent), { at: [0, -.44, 0] }), 'iron', { at: [0, .19, 0], rot: [0, .15, 1.5], tint: paint('iron', mul(RUST_DARK, .35)) }); s.add(drift(.72, .56, .17, [12, 8, 5][q], 5, { at: [.05, .05] }), 'salt', { tint: salty(5) }); return s; }, { far: 'own' });
// A shipping crate, 1.2 m: boards on an outer frame, one side burst, packing straw still in it. The front (+z) is the burst side.
parts.sea_crate = () => three(q => {
  const s = new Shape(), R = rng(17), W = 1.2, H = .82, D = .84, t = k => old('planks', mul(WOOD, R.range(.8, 1.12)), { seed: k, foot: .12, size: .4, stain: .5 }), at = { rot: [0, 0, .035], at: [0, -.02, 0] };
  if (q === 2) { s.add(box(W, H, D), 'planks', { ...at, tint: (x, y, z, nx, ny, nz) => mul(t(1)(x, y, z, nx, ny, nz), nz > .5 && y > .3 ? .5 : 1) }); return s; }
  const n = q ? 2 : 4; for (let k = 0; k < n; k++) { const y = (k + .5) / n * H, w = H / n - .012; s.add(board(R, [-W / 2, y, -D / 2], [W / 2, y, -D / 2], w, .02, [0, 0, -1], { chew: .01 }), 'planks', { ...at, tint: t(k) }); for (const e of [-1, 1]) s.add(board(R, [e * W / 2, y, -D / 2], [e * W / 2, y, D / 2], w, .02, [e, 0, 0], { chew: .01 }), 'planks', { ...at, tint: t(k + 5) }); if (q ? k === 0 : k !== 2) s.add(board(R, k === 3 ? [-W / 2, y - .02, D / 2] : [-W / 2, y, D / 2], k === 3 ? [-.05, y - .16, D / 2 + .1] : k === 1 ? [.2, y - .01, D / 2] : [W / 2, y, D / 2], w, .02, [0, 0, 1], { chew: k ? .1 : .01 }), 'planks', { ...at, tint: t(k + 9) }); }
  for (let k = 0; k < (q ? 2 : 5); k++) { const m = q ? 2 : 5, z = lerp(-D / 2, D / 2, (k + .5) / m), sh = k === 3 ? .5 : 0; s.add(board(R, [-W / 2 - .02 + sh, H + .012 - sh * .1, z], [W / 2 + .02 + sh * .4, H + .012 + sh * .1, z + sh * .06], D / m - .012, .022, [0, 1, 0], { chew: .02 }), 'planks', { ...at, tint: t(k + 13) }); }
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.add(put(box(.07, H + (q ? 0 : .02), .07), { at: [x * (W / 2 + .015), 0, z * (D / 2 + .015)] }), 'planks', { ...at, tint: t(20) });
  s.add(less(CRATE.m ||= carve(S.rough(S.blend(.1, S.box([.5, .2, .3], [0, .2, 0], .08), S.ellipsoid([.34, .16, .2], [.12, .12, .42])), .035, .08, 4), [-.6, 0, -.4], [.6, .5, .75], .04, 0, { floor: true }), q ? 40 : 110), 'straw', { tint: old('straw', rgb(168, 150, 112), { seed: 3, foot: 0, size: .2, dust: .45 }) });
  s.add(drift(.86, .72, .12, q ? 7 : 12, 17, { at: [.05, .05] }), 'salt', { tint: salty(17) }); return s;
}, { far: 'own', sh: { reach: .6, dark: .15 } });
const CRATE = {};
// A ring for the drowning, 75 cm: canvas over cork, three bands of the only red there is. No name on it.
parts.life_ring = () => three(q => { const s = new Shape(), seg = [18, 10, 6][q], n = [6, 4, 3][q], pf = []; for (let k = 0; k <= n; k++) { const a = -PI / 2 + k / n * TAU; pf.push([.3 + cos(a) * .072, .055 + sin(a) * .05]); } s.add(lathe(pf, seg, { hard: 180 }), 'cloth', { rot: [.2, 0, .1], at: [0, .035, 0], tint: old('cloth', (x, y, z) => mix(IVORY, mix(RED, rgb(150, 70, 56), .45), smooth(.5, .72, cos(atan2(x, z) * 3 + .5))), { seed: 5, foot: .035, size: .25, dust: .35 }) }); if (!q) s.add(rod(Array.from({ length: 11 }, (_, k) => { const a = k / 10 * 4.4 + 1; return [sin(a) * (.39 + .03 * sin(a * 3)), .05 + .05 * max(0, sin(a * 3)) - .06 * sin(a) * .2, cos(a) * (.39 + .03 * sin(a * 3)), .008]; }), 3), 'straw', { tint: old('straw', ROPE, { size: .1, foot: .02 }) }); if (q < 2) s.add(drift(.42, .4, .06, q ? 7 : 11, 19, { at: [-.06, .1] }), 'salt', { tint: salty(19, .3) }); return s; }, { far: 'own', sh: { reach: .25, bias: .003 } });
// Marker posts of some mooring: every one has its plate, and every plate is blank. Five of them, 4 m along x.
parts.posts_blank = () => three(q => { const s = new Shape(), R = rng(21); for (let k = 0; k < 5; k++) { const x = -1.9 + k * .95 + R.range(-.06, .06), z = R.range(-.08, .08), h = [1.28, 1.1, 1.34, .62, 1.2][k], lx = R.range(-.12, .12), lz = R.range(-.1, .1), w = q === 2 ? .13 : .11; s.add(put(cut([[1, 0, 0, w / 2], [-1, 0, 0, w / 2], [0, 0, 1, w / 2], [0, 0, -1, w / 2], [0, 1, 0, h], [0, -1, 0, .05], ...(q ? [] : k === 3 ? [[.5, .8, .2, h * .72], [-.6, .7, 0, h * .72]] : [[.2, .9, .3, h * .92]])].map(([a, b, c, d]) => { const l = hypot(a, b, c); return [a / l, b / l, c / l, d]; })), { at: [x, 0, z], rot: [lz, R.range(-.15, .15), lx] }), 'planks', { tint: old('planks', (px, py) => mix(WOOD_DARK, IVORY, py > h * .82 && k !== 3 ? .75 : .12), { seed: k, foot: .22, size: .4, dust: .3, stain: .5 }) }); if (k !== 3 && q < 2) { const o = put(lathe([[.052, 0], [.048, .012], [0, .016]], q ? 6 : 10, { hard: 30 }), { rot: [PI / 2, 0, 0], scale: [.82, 1.5, 1] }); s.add(o, 'iron', { at: [x + sin(-lx) * h * .66, h * .66, z + w / 2 + sin(lz) * h * .66 - .002], rot: [lz, 0, lx], tint: old('iron', mix(IVORY, RUST, .22), { seed: k, foot: 0, size: .1, dust: .1, mottle: .5, keep: .6 }) }); } if (q < 2) s.add(drift(.24, .26, .1, q ? 5 : 8, k, { at: [x, z + .05] }), 'salt', { tint: salty(k) }); } return s; }, { far: 'own', sh: { reach: .5 } });
// A steel cable's wooden drum, 1.5 m across, standing on its rims, its axis along x; a few turns of cable are left.
parts.cable_drum = () => three(q => {
  const s = new Shape(), R = rng(23), R0 = .75, W = .46, seg = [16, 11, 7][q], on = { at: [0, R0 - .09, 0], rot: [.35, 0, .03] }, side = m => put(m, { rot: [0, 0, -PI / 2] }), wood = k => old('planks', mul(WOOD, R.range(.78, 1.12)), { seed: 3 + k, foot: .25, size: .6, stain: .4, dust: .3 });
  for (const e of [-1, 1]) if (q) s.add(boxUV(side(lathe(e > 0 ? [[0, W], [R0, W], [R0, W + .06], [0, W + .06]] : [[0, -W - .06], [R0, -W - .06], [R0, -W], [0, -W]], seg, { hard: 30 }))), 'planks', { ...on, tint: wood(0) });
  else {                                                        // six boards side by side, sawn round together; one has lost its end
    for (let k = 0; k < 6; k++) { const a = -R0 + k * R0 / 3, pl = [[0, 0, -1, -a - .004], [0, 0, 1, a + R0 / 3 - .004], [1, 0, 0, e * (W + .03) + .03 - R() * .006], [-1, 0, 0, -e * (W + .03) + .03]]; for (let j = 0; j < 18; j++) { const b = (j + .5) / 18 * TAU; pl.push([0, sin(b), cos(b), R0]); } if (k === (e > 0 ? 4 : 1)) pl.push([0, .94, .342 * e, .42]); s.add(shift(cut(pl), R), 'planks', { ...on, tint: wood(k) }); }
    s.add(side(lathe(e > 0 ? [[.13, W + .058], [.13, W + .072], [.05, W + .075], [.05, W + .062]] : [[.05, -W - .062], [.05, -W - .075], [.13, -W - .072], [.13, -W - .058]], 9, { hard: 30 })), 'iron', { ...on, tint: rusty(9, RUST, { foot: 0 }) }); s.add(side(lathe(e > 0 ? [[.052, W + .064], [0, W + .063]] : [[0, -W - .063], [.052, -W - .064]], 7)), 'iron', { ...on, tint: paint('iron', HOLE) });
  }
  s.add(side(lathe(q ? [[.37, -W], [.37, W]] : [[.33, -W], [.33, -.3], [.4, -.28], [.4, -.2], [.415, -.12], [.4, -.04], [.415, .04], [.4, .12], [.33, .15], [.33, W]], [14, 9, 6][q], { hard: 50 })), 'iron', { ...on, tint: rusty(7, RUST, { foot: 0 }) });
  if (!q) s.add(rod([[-.02, 1.03, .2, .017], [-.01, .88, .36, .017], [0, .66, .428, .017], [.02, .4, .45, .017], [.08, .16, .55, .017], [.2, .05, .73, .017], [.36, .02, .84, .017], [.54, .018, .83, .017], [.62, .02, .72, .017], [.52, .03, .64, .016]], 4), 'iron', { tint: rusty(8, RUST_DARK, { foot: .02 }) });
  s.add(drift(.8, .74, .2, [12, 8, 6][q], 23), 'salt', { tint: salty(23) }); return s;
}, { far: 'own', sh: { reach: .7 } });
// Four metres of iron pipe, .6 m across, open at both ends, a flange on one. Along x; half full of salt.
parts.pipe_length = () => three(q => {
  const s = new Shape(), r = .3, seg = [14, 9, 6][q], lay2 = { at: [0, r - .08, 0], rot: [0, 0, -PI / 2] }, t = rusty(9, RUST, { foot: .1, size: .6 }), y1 = 2, y0 = -2; s.add(lathe(q === 2 ? [[r, y0], [r, y1], [r - .03, y1], [r - .04, y1 - .5]] : [[r - .03, y0 + 1.4], [r - .026, y0], [r, y0], [r, y0 + .02], [r, -.05], [r + .025, -.04], [r + .025, .04], [r, .05], [r, y1 - .04], [r + .09, y1 - .04], [r + .09, y1], [r - .026, y1], [r - .03, y1 - 1.4]].filter((_, k) => !q || ![3, 5, 6].includes(k)), seg, { hard: 30 }), 'iron', { ...lay2, tint: (x, y, z, nx, ny, nz) => { const c = t(x, y, z, nx, ny, nz), d = hypot(y - lay2.at[1], z), inside = d < r - .01 ? smooth(1.4, .1, 2 - abs(x)) : 1; return mul(c, lerp(.08, 1, inside)); } });
  if (q < 2) for (const e of [-1, 1]) s.add(up(sheet((u, v) => [e * (2.06 - u * 1.3), .035 + .17 * u * (1 - u * .4) + .05 * (1 - (2 * v - 1) ** 2) * u, (v - .5) * lerp(.7, .46, min(1, u * 3))], q ? 2 : 4, q ? 2 : 4, { width: 1.3, height: .5, double: false })), 'salt', { tint: salty(9) });
  s.add(drift(2.0, .56, .13, [13, 8, 6][q], 27, { at: [.1, .1] }), 'salt', { tint: salty(27) }); return s;
}, { far: 'own' });

/* ---------- two cars that came with the water ---------- */
// The round, heavy shape of the fifties, of no maker. Front at +z; 4.4 x 1.75 x 1.52 m. The glass is gone.
const CAR = {}; const carBody = crushed => {
  const taper = f => (x, y, z) => f(x * (1 + .34 * max(0, y - .92)), y, z), low = S.box([.86, .27, 2.12], [0, .6, 0], .2), hood = S.box([.5, .2, .95], [0, .82, 1.1], .17), boot = S.box([.56, .24, .72], [0, .78, -1.38], .2), fend = both(e => S.blend(.1, S.limb([e * .69, .76, 1.93], [e * .73, .7, .2], .185, .09), S.limb([e * .71, .7, -.5], [e * .7, .8, -2.0], .12, .165)));
  const top = taper(S.box([.72, .4, 1.0], [0, 1.1, -.28], .3)), shell = S.blend(.12, low, hood, boot, ...fend, top), room = taper(S.box([.64, .5, .93], [0, .95, -.28], .22)), win = (z0, z1, y0, y1, lean) => (x, y, z) => max(z0 + lean * (y - y0) - z, z - z1 + lean * (y - y0) * .2, y0 - y, y - y1) - .02;
  const holes = [win(-.92, -.36, 1.0, 1.3, .5), (x, y, z) => max(-.26 - z, z - .5 + .75 * (y - 1.0), .99 - y, y - 1.3) - .02], front = S.move(S.box([.52, .15, .3], [0, 0, 0], .05), [0, 1.18, .62], 0, -.5), back = S.move(S.box([.5, .13, .3], [0, 0, 0], .05), [0, 1.18, -1.22], 0, .5), arch = [1.32, -1.32].map(z => (x, y, zz) => max(hypot(y - .34, zz - z) - .39, .52 - abs(x))), eyes = both(e => S.ellipsoid([.105, .105, .12], [e * .69, .77, 2.09])), mouth = S.box([.44, .075, .12], [0, .56, 2.12], .04);
  let f = S.cut(shell, room, ...holes, front, back, ...arch, ...eyes, mouth, S.plane([0, 1, 0], .3)); f = S.union(f, S.box([.8, .035, 2.0], [0, .35, 0], .02), S.blend(.04, S.limb([-.8, .4, 2.13], [.8, .4, 2.13], .055), S.limb([-.8, .4, -2.13], [.8, .4, -2.13], .055)), S.both(S.box([.62, .3, .32], [0, .62, -.62], .1), () => -1)); f = S.union(f, S.box([.62, .22, .1], [0, .8, -.72], .08), S.box([.6, .1, .24], [0, .56, .02], .08));   // seats
  if (crushed) return S.bend(f, (x, y, z) => [x + .1 * smooth(.9, 1.4, y), y > .95 ? .95 + (y - .95) * 1.7 : y, z]); return S.bend(f, (x, y, z) => { const d = .13 * smooth(.6, .1, hypot(x - .8, (y - .75) * 1.2, z - 1.7)); return [x + d, y, z + d * .6]; });
};
// (Iron is too dark a surface to be painted pale, so the bodies wear the city's flaking plaster and are rusted by colour.)
// Chalky paint, eaten from below and wherever it was bent; dark inside.
const enamel = (c, seed, up1 = 1) => (x, y, z, nx, ny, nz) => { const r = fbm(x * 1.6, y * 1.6, z * 1.6, seed, 4) + .55 * smooth(.75, .3, y) + .25 * smooth(.6, 1, ny * up1) * noise(x * 3, z * 3, 1, seed), inside = abs(x) < .72 && abs(z + .28) < .98 && y < 1.36 && y > .37 && (nx * x < 0 || ny * up1 > .6 && y < .9 || abs(nx) < .3 && ny < -.5) ? 1 : 0, paintLeft = smooth(.4, .1, r), p = mix(mix(RUST, RUST_DARK, .5 + noise(x * 5, y * 5, z * 5, seed)), c, paintLeft); return mix(p, HOLE, max(inside * .8, .85 * smooth(.09, .05, hypot(abs(x) - .69, y - .77, (z - 2.12) * .7)), .9 * smooth(.02, -.03, max(abs(x) - .44, abs(y - .56) - .07, 2.0 - z)))); };
const wheelOf = (q, lost) => { const s = new Shape(), n = q ? 7 : 12; s.add(lathe(q ? [[.2, -.08], [.33, -.08], [.33, .08], [.2, .08]] : [[.19, -.085], [.3, -.09], [.335, -.05], [.335, .05], [.3, .09], [.19, .085]], n, { hard: 45 }), 'cloth', { rot: [0, 0, PI / 2], tint: old('cloth', rgb(44, 41, 38), { seed: lost, foot: 0, size: .3, dust: .3 }) }); for (const e of [-1, 1]) s.add(put(lathe([[.2, .055], [.12, .03], [.06, .06], [0, .07]], n), { rot: [0, 0, -e * PI / 2] }), 'iron', { tint: rusty(lost, mix(RUST, IVORY, .2), { foot: 0, size: .3 }) }); return s; };
const carFar = (c, seed) => { const s = new Shape(), side = [[-2.1, .34], [2.1, .34], [2.12, .78], [1.95, .92], [.75, 1.0], [.25, 1.46], [-.7, 1.48], [-1.3, 1.02], [-2.05, .92]].map(([z, y]) => [-z, y]), t = old('plaster', enamel(c, seed), { seed, foot: 0, size: 1, dust: .4 }); s.add(put(extrude(side, 1.62), { rot: [0, PI / 2, 0] }), 'plaster', { tint: t }); const g = blank(); for (const e of [-1, 1]) { const q = [[-1.0, 1.04], [.42, 1.04], [.12, 1.34], [-.68, 1.34]].map(([z, y]) => [e * .815, y, z]); face(g, e > 0 ? q.reverse() : q); } s.add(g, 'iron', { tint: paint('iron', HOLE) }); return s; };
parts.car_sunk = () => {
  const C = rgb(150, 172, 160), t0 = old('plaster', enamel(C, 5), { seed: 5, foot: 0, size: 1.2, dust: .55, stain: .4 }), P = { at: [0, -.4, 0], rot: [.09, 0, -.07] }, raw = CAR.a ||= carve(carBody(false), [-.98, .2, -2.3], [.98, 1.62, 2.3], .036, 0), sh = { reach: .9, dark: .14, rays: 32 };
  return [0, 1, 2].map(q => { const s = new Shape(); if (q === 2) s.join(carFar(C, 5), P); else { s.add(less(raw, [1250, 380][q], { n: .2, hard: q * 60 }), 'plaster', { tint: t0 }); for (const [x, z] of [[.74, 1.32], [-.74, 1.32], [-.74, -1.32]]) s.join(wheelOf(q || 1, 3), { at: [x, .33, z], rot: [0, x > 0 ? .3 : 0, 0] }); const o = new Shape(); o.join(s, P); s.groups = o.groups; }
    // the salt has come in through the windows as well
    s.add(mound((x, z) => { const u = hypot(x / 1.5, z / 2.7); return .34 * smooth(1.02, .45, u) + .12 * smooth(1.6, .2, hypot(x + 1, z + 1.2)) + .04 * noise(x * 1.6, z * 1.6, 1, 5); }, a => (1 + .16 * noise(cos(a) * 2, sin(a) * 2, 1, 5)) / hypot(cos(a) / 1.55, sin(a) / 2.75), [15, 10, 7][q], q === 2 ? [.62, 1] : q ? [.55, 1] : [.3, .58, .8, 1]), 'salt', { tint: salty(5, 1) }); return s.shade(sh); });
};
parts.car_turned = () => {
  const C = rgb(96, 112, 120), t0 = old('plaster', enamel(C, 11, -1), { seed: 11, foot: 0, size: 1.2, dust: 0, stain: .3 }), raw = CAR.b ||= carve(carBody(true), [-1.0, .2, -2.3], [1.0, 1.4, 2.3], .036, 0), sh = { reach: .9, dark: .14, rays: 32 }, P = { at: [0, 1.2, 0], rot: [.07, 0, PI - .1] }, dusty = old('plaster', enamel(C, 11, -1), { seed: 11, foot: 0, size: 1.2, dust: 0 });
  return [0, 1, 2].map(q => { const s = new Shape(), o = new Shape(); if (q === 2) { o.join(carFar(C, 11)); for (const g of o.groups.values()) for (let k = 1; k < g.p.length; k += 3) if (g.p[k] > 1.0) g.p[k] = 1 + (g.p[k] - 1) * .55; for (const [x, z] of [[.7, 1.32], [-.7, 1.32], [-.7, -1.32]]) o.add(put(box(.17, .6, .6), { at: [x, .02, z] }), 'cloth', { tint: paint('cloth', rgb(60, 56, 52)) }); }
    else { o.add(less(raw, [1100, 340][q], { n: .2, hard: q * 60 }), 'plaster', { tint: q ? t0 : dusty }); for (const [x, z, w] of [[.74, 1.32, .35], [-.74, 1.32, .35], [-.74, -1.32, 0]]) o.join(wheelOf(q, 4), { at: [x, .33, z], rot: [0, w, 0] });
      // its belly: a sump, a tank, the exhaust along one side; whatever lay across is left out
      const b = rusty(12, RUST, { foot: 0, dust: 0 }); o.add(put(box(.5, .16, .7, q ? 0 : .04), { at: [.05, .19, 1.05] }), 'iron', { tint: b }); o.add(put(box(.8, .15, .5, q ? 0 : .04), { at: [0, .19, -1.75] }), 'iron', { tint: b }); if (!q) { o.add(rod([[.3, .24, .9, .03], [.36, .27, .2, .03], [.36, .25, -.2, .07], [.37, .25, -.75, .07], [.38, .27, -.95, .03], [.5, .3, -2.2, .03]], 5), 'iron', { tint: b }); for (const x of [-.46, .56]) o.add(put(box(.07, .08, 3.4), { at: [x, .26, 0] }), 'iron', { tint: b }); } }
    s.join(o, P); for (const l of ['iron', 'plaster']) { const g = s.groups.get(l) || { p: [] }; for (let v = 0; v < g.p.length / 3; v++) { const k = .55 * smooth(.3, .95, g.n[v * 3 + 1]) * smooth(-.4, .35, fbm(g.p[v * 3] * 3, 1, g.p[v * 3 + 2] * 3, 4, 2)), d = mul(DUST, .8); for (let j = 0; j < 3; j++) g.c[v * 4 + j] = lerp(g.c[v * 4 + j], min(2, d[j] / MEAN[l][j]), k); } }
    s.add(drift(1.45, 2.65, .34, [15, 10, 7][q], 29, { rings: q ? [.6, 1] : [.4, .72, 1] }), 'salt', { tint: salty(29, 1) }); return s.shade(sh); });
};

/* ---------------------------------------------------------------- made since, by whoever was left */
// A robe with nobody in it on a leaning pole: a warning. Its sleeves hang straight down, its hood is empty. 2.3 m.
const SCARE = {}; parts.robe_warning = () => {
  const lean = y => [.16 * y / 2.2, -.05 * y / 2.2], f0 = S.blend(.05, S.limb([0, 1.42, .0], [0, .62, .02], .15, .27), S.ellipsoid([.2, .09, .13], [0, 1.52, 0]), S.ellipsoid([.125, .17, .15], [0, 1.72, .03]), S.limb([.19, 1.5, 0], [.27, 1.02, .05], .07, .085), S.limb([-.19, 1.5, 0], [-.265, .94, .04], .07, .085)), hood = S.ellipsoid([.085, .125, .12], [0, 1.7, .13]);
  const f = (x, y, z) => { const [a, b] = lean(y); x -= a; z -= b; let d = f0(x, y, z); if (d > .1) return d; const an = atan2(x, z), hem = .66 + .07 * sin(an * 4 + 1) + .05 * sin(an * 9); d += .022 * sin(an * 9 + y * 2 + sin(y * 5)) * smooth(1.45, .8, y) + .008 * noise(x * 12, y * 5, z * 12, 3); d = S.carve(.02, () => d, hood)(x, y, z); d = max(d, (hem - y) * .7, -(S.limb([0, .4, .02], [0, 1.1, .02], .24, .1)(x, y, z))); for (const e of [-1, 1]) d = max(d, -S.limb([e * .272, e > 0 ? .9 : .82, .05], [e * .255, 1.08, .04], .06, .045)(x, y, z)); return d; };
  const C = rgb(196, 186, 164), t = old('cloth', (x, y, z, nx, ny, nz) => { const [a, b] = lean(y), u = x - a, w = z - b; let c = mix(C, rgb(128, 112, 92), smooth(1.1, .62, y) * .8 + .3 * noise(x * 6, y * 3, z * 6, 3)); return mix(c, HOLE, smooth(.03, -.02, hood(u, y, w)) * (nz > -.2 ? 1 : 0) * .95); }, { seed: 3, foot: 0, size: .6, dust: .35, stain: .6 }), sh = { reach: .5, dark: .14 };
  const make = q => { const s = new Shape(), R = rng(3), pole = y => { const [a, b] = lean(y); return [a, y, b]; }; s.add(rod([[...pole(-.02), .034], [...pole(1.2), .03], [...pole(2.28), .022]].filter((_, k) => q < 2 || k !== 1), q ? 3 : 6, true), 'bark', { tint: old('bark', WOOD, { seed: 1, foot: .2, size: .4 }) }); s.add(less(SCARE.m ||= carve(f, [-.5, .5, -.45], [.65, 1.95, .5], .021, 0), [430, 130, 22][q], { n: .16 }), 'cloth', { tint: t, sway: (x, y) => .35 * smooth(1.35, .65, y) });
    if (q < 2) { s.add(gilt(lathe([[.036, -.006], [.085, -.004], [.085, .004], [.036, .006], [.036, -.006]], q ? 7 : 12, { hard: 30 })), 'gold', { at: [lean(2.2)[0], 2.2, .02], rot: [PI / 2 + .1, 0, 0], tint: paint('gold', GOLD) }); for (let k = 0; k < (q ? 3 : 7); k++) { const g = R.range(.09, .17), a = k * .9; s.add(rest(stone(R, g * 1.4, g * .8, g, { chips: 0, broken: 2 }), cos(a) * .15, sin(a) * .15, { yaw: a, sink: .01 }), 'marble', { tint: old('marble', IVORY, { seed: k, foot: .06, size: .3 }) }); } if (!q) { s.add(strap([[.02, 1.5, .16], [.05, 1.28, .197], [.065, 1.1, .218], [.085, .98, .25]], .06, [1, 0, 0], { taper: .6 }), 'cloth', { tint: old('cloth', RED, { seed: 5, foot: 0, size: .2, dust: .2 }), sway: (x, y) => .6 * smooth(1.5, 1.05, y) }); } s.add(drift(.4, .38, .06, q ? 6 : 10, 3), 'salt', { tint: salty(3) }); } return s.shade(sh); }; return [make(0), make(1), make(2)];
};
// Stones set on stones, three piles, the tallest a metre. Somebody counted something with them.
parts.salt_cairns = () => three(q => { const s = new Shape(), R = rng(7); for (const [i, [x, z, n, r]] of [[-.25, 0, 7, .3], [.42, .22, 4, .2], [.3, -.36, 5, .17]].entries()) { let y = 0, ox = x, oz = z; const N = q === 2 ? Math.ceil(n / 3) : n; for (let k = 0; k < N; k++) { const u = k / n * (q === 2 ? 3 : 1), g = r * (1 - u * .72) * R.range(.9, 1.1), h = (q === 2 ? n / N : 1) * [.19, .16, .17, .13, .14, .1, .09][min(6, k)] * r / .28, m = stone(R, g * 2.1, h, g * 1.7, { chips: q ? 0 : 3, broken: [2, 1, 0][q], deep: .3, tilt: .06 }); ox += R.range(-.12, .12) * g; oz += R.range(-.12, .12) * g; s.add(put(m, { at: [ox, y + h / 2 - .008, oz], rot: [R.range(-.06, .06), R() * TAU, R.range(-.06, .06)] }), k % 3 === 1 ? 'salt' : 'marble', { tint: old(k % 3 === 1 ? 'salt' : 'marble', mul(k % 2 ? CHALK : IVORY, R.range(.85, 1.05)), { seed: k + i * 9, foot: .06, size: .25, dust: .3 }) }); y += h * .93; } } if (q < 2) s.add(drift(.78, .66, .05, q ? 7 : 11, 7, { at: [.08, 0] }), 'salt', { tint: salty(7) }); return s; }, { far: 'own', sh: { reach: .4, dark: .16 } });
// A slab leaned on a stone with a sun painted on it by hand, in red: its middle left empty, its rays run. It warns; front +z.
parts.sun_warning = () => three(q => {
  const s = new Shape(), R = rng(9), on = { at: [0, -.02, -.02], rot: [-.24, .05, .03] }, pl = [[0, 0, 1, .06], [0, 0, -1, .06], [1, .04, 0, .52], [-1, .02, 0, .5], [0, -1, 0, 0], [.12, 1, 0, 1.36], [-.8, .75, 0, 1.12], ...(q ? [] : [[.9, .55, 0, 1.0], [.1, .6, .8, .86], [.7, 0, .7, .4], [-.75, -.1, .65, .39]])].map(([a, b, c, d]) => { const l = hypot(a, b, c); return [a / l, b / l, c / l, d]; });
  s.add(cut(pl), 'marble', { ...on, tint: old('marble', CHALK, { seed: 3, foot: .16, size: .7, stain: .55, dust: .2 }) });
  const c = [0, .76], Z = .063, m = blank(), n = [22, 11, 7][q], P = (a, r) => [c[0] + cos(a) * r, c[1] + sin(a) * r * 1.03, Z]; for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, w = j => 1 + .06 * noise(j * 3, 1, 2, 3), r0 = q === 2 ? .12 : .155, r1 = q === 2 ? .3 : .215; face(m, [P(a, r0 * w(k)), P(a, r1 * w(k + 9)), P(b, r1 * w((k + 1) % n + 9)), P(b, r0 * w((k + 1) % n))]); }
  if (q < 2) for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + .15, l = R.range(.1, .17), w = R.range(.055, .085), r = .235 + R() * .015; face(m, [P(a - w, r), P(a - w * .3, r + l), P(a + w * .4, r + l * .95), P(a + w, r)]); if (!q && k % 2 && sin(a) < .5) { const p = P(a, r + (sin(a) < 0 ? l : 0)), d = R.range(.08, .3), e = .006; face(m, [[p[0] - e, p[1], Z], [p[0] - e * .5, p[1] - d, Z], [p[0] + e * .8, p[1] - d * .97, Z], [p[0] + e, p[1], Z]]); } }
  for (let k = 0; k < m.i.length; k += 3) { const a = P3(m, m.i[k]), b = P3(m, m.i[k + 1]), d = P3(m, m.i[k + 2]); if (cross3(sub3(b, a), sub3(d, a))[2] < 0) [m.i[k + 1], m.i[k + 2]] = [m.i[k + 2], m.i[k + 1]]; } for (let k = 0; k < m.n.length; k += 3) { m.n[k] = 0; m.n[k + 1] = 0; m.n[k + 2] = 1; }
  s.add(m, 'plaster', { ...on, tint: paint('plaster', (x, y, z) => mix(RED, rgb(96, 24, 16), .5 + noise(x * 14, y * 14, 1, 5)), .4) });
  s.add(rest(stone(R, .62, .42, .36, { chips: q ? 0 : 2, broken: 1 }), .04, -.42, { yaw: .2 }), 'marble', { tint: old('marble', IVORY, { seed: 4, foot: .1 }) }); if (q < 2) s.add(drift(.72, .5, .11, q ? 7 : 11, 9, { at: [0, -.08] }), 'salt', { tint: salty(9) }); return s;
}, { far: 'own', sh: { reach: .4, dark: .2, bias: .006 } });

// Doors of the houses, a cart on its side, a table, a beam: 4 m, to be fought from behind. Its front is +z.
const door = (q, R, w, h) => { const s = new Shape(), n = q ? 1 : 3, c = mul(mix(WOOD, rgb(120, 134, 128), R() * .5), R.range(.75, 1.05)), sd = floor(R() * 90); for (let k = 0; k < n; k++) { const x = lerp(-w / 2, w / 2, (k + .5) / n); s.add(board(R, [x, 0, 0], [x, h - (q ? 0 : R() * .05), 0], w / n - .008, .045, [0, 0, 1], { chew: .015 }), 'planks', { tint: old('planks', c, { seed: sd + k, foot: .15, size: .6, stain: .6, dust: .3 }) }); } if (q < 2) for (const y of [.16, .84]) s.add(board(R, [-w * .47, h * y, .035], [w * .47, h * y, .035], .12, .03, [0, 0, 1], { chew: .01 }), 'planks', { tint: old('planks', mul(c, .72), { seed: sd, foot: 0, size: .4 }) }); if (!q) s.add(put(lathe([[.028, 0], [.05, .01], [.028, .022], [0, .018]], 7), { at: [w * .36, h * .48, .024], rot: [PI / 2, 0, 0] }), 'verdigris', { tint: old('verdigris', BRONZE, { foot: 0, size: .1 }) }); return s; };
const cartwheel = (q, r = .55) => { const s = new Shape(), n = [16, 10, 7][q], t = old('planks', WOOD, { seed: 5, foot: 0, size: .4 }); s.add(lathe([[r * .8, -.04], [r, -.04], [r, .04], [r * .8, .04], [r * .8, -.04]], n, { hard: 30 }), 'planks', { tint: t }); if (q < 2) { s.add(lathe([[0, -.1], [.08, -.1], [.09, 0], [.08, .1], [0, .1]], 7), 'planks', { tint: t }); for (let k = 0; k < (q ? 5 : 9); k++) { const a = k / (q ? 5 : 9) * TAU; s.add(rod([[cos(a) * .06, 0, sin(a) * .06, .028], [cos(a) * r * .84, 0, sin(a) * r * .84, .022]], 3), 'planks', { tint: t }); } } return s; };
parts.barricade_doors = () => three(q => {
  const s = new Shape(), R = rng(41), D = (x, z, yaw, pitch, roll, w = .92, h = 1.95, y = 0) => s.join(door(q, R, w, h), { at: [x, y - .03, z], rot: [pitch, yaw, roll] });
  D(-1.52, .28, .1, -.2, .05, .95, 1.75); D(-.62, .36, -.12, -.27, -.07, .88, 1.9); D(1.62, .3, -.1, -.22, .1, .9, 1.62); if (q < 2) D(.5, .66, .05, -.62, PI / 2 - .06, .8, 1.7, .46);
  // the cart: its bed for a wall, one wheel in the air
  const b = new Shape(), n = q ? 2 : 4, t = old('planks', WOOD_DARK, { seed: 8, foot: 0, size: .5, dust: .3 }); for (let k = 0; k < n; k++) b.add(board(R, [-.95, (k + .5) / n * 1.05, 0], [.95, (k + .5) / n * 1.05, 0], 1.05 / n - .01, .04, [0, 0, 1], { chew: .05 }), 'planks', { tint: t }); if (q < 2) for (const x of [-.82, .82]) b.add(put(box(.09, 1.05, .1), { at: [x, 0, -.07] }), 'planks', { tint: t }); b.join(cartwheel(q), { at: [.42, .98, -.28], rot: [.12, 0, .16] }); s.join(b, { at: [.62, .02, .02], rot: [-.1, -.06, .035] });
  // behind: what holds it up
  if (q < 2) { for (const [x0, x1, y] of [[-1.7, -1.45, 1.3], [-.7, -.35, 1.42], [1.75, 1.5, 1.15]]) s.add(board(R, [x0, .02, -.72], [x1, y, .02], .13, .09, [0, .6, -.8], { chew: .05 }), 'planks', { tint: t }); for (const [k, [x, z, g]] of [[-1.05, -.25, .4], [-.15, -.35, .46], [1.2, -.4, .42], [-1.85, .1, .34], [1.95, -.02, .32], [-.1, .7, .26], [-1.2, .72, .22]].entries()) s.add(rest(stone(R, g * 1.4, g * .85, g, { chips: q ? 0 : 2, broken: 1 }), x, z, { yaw: k, sink: .03 }), 'marble', { tint: old('marble', IVORY, { seed: k, foot: .1, size: .4 }) }); if (!q) s.join(sackOf(0, 1), { at: [-.95, .3, -.22], rot: [0, .3, 0] }); }
  s.add(drift(2.15, .82, .17, [15, 9, 7][q], 41, { at: [0, .05] }), 'salt', { tint: salty(41, .8) }); return s;
}, { far: 'own', sh: { reach: .8, dark: .16 } });
const SACK = []; const sackOf = (q, k) => { k %= 3; const f0 = S.blend(.05, S.box([.27, .085, .15], [0, .1, 0], .075), S.ellipsoid([.25, .1, .15], [.02, .1, 0])), raw = SACK[k] ||= carve((x, y, z) => { const d = f0(x, y + .03 * cos(x * 5 + k) * (k - 1), z); return d + .008 * noise(x * 13, y * 13, z * 13, k) - .02 * smooth(.2, .32, abs(x)) * sin(atan2(y - .1, z) * 5); }, [-.36, -.03, -.22], [.36, .26, .22], .017), s = new Shape(); s.add(less(raw, [66, 26, 10][q], { n: .14 }), 'cloth', { tint: old('cloth', mul(mix(LINEN, rgb(168, 146, 112), .3 * k), 1 - .08 * k), { seed: k, foot: 0, size: .3, dust: .55, stain: .4 }) }); if (!q) s.add(put(lathe([[.045, 0], [.018, .035], [.05, .085]], 5), { at: [.29, .1, 0], rot: [0, 0, -PI / 2] }), 'cloth', { tint: old('cloth', mul(LINEN, .8), { seed: k, foot: 0, size: .1 }) }); return s; };
// Sacks of salt, three courses in a slight bow, 3.2 m long and 0.6 high: one stands behind it and is covered to the waist.
parts.barricade_sacks = () => three(q => {
  const s = new Shape(), R = rng(43), bow = x => .14 - .06 * x * x; if (q === 2) { for (const [a, b, h, d] of [[-1.55, -.5, .52, .55], [-.5, .6, .68, .6], [.6, 1.5, .46, .55]]) s.add(put(box(b - a, h, d), { at: [(a + b) / 2, 0, bow((a + b) / 2)] }), 'cloth', { tint: old('cloth', mul(LINEN, .85), { foot: .1, size: .4 }) }); return s; }
  let k = 0; for (const [row, n, y] of [[0, 5, 0], [1, 5, .17], [2, 4, .34], [3, 2, .5]]) for (let j = 0; j < n; j++) { const x = (j - (n - 1) / 2) * .6 + (row % 2 ? .28 : 0) + R.range(-.04, .04) - (row === 3 ? .2 : 0); if (row === 2 && j === 3) continue; for (const z of row < 2 ? [-.15, .15] : [0]) { if (row === 1 && z < 0 && q) continue; s.join(sackOf(q ? 1 : 0, k++), { at: [x, y - .015, bow(x) + z + R.range(-.03, .03)], rot: [R.range(-.05, .05), R.range(-.14, .14) - x * .1 + (R() < .5 ? PI : 0), R.range(-.05, .05)] }); } }
  s.join(sackOf(q ? 1 : 0, 1), { at: [1.35, 0, -.42], rot: [0, .9, 0] }); s.add(rest(mound((x, z) => .07 * smooth(.35, 0, hypot(x, z)), () => .34, q ? 6 : 9, [.5, 1]), .95, .62, { open: false }), 'salt', { tint: salty(6, .3) });
  s.add(drift(1.85, .66, .12, q ? 9 : 14, 43, { at: [0, .1] }), 'salt', { tint: salty(43, .8) }); return s;
}, { far: 'own', sh: { reach: .35, dark: .15 } });
// Where somebody slept and did not come back: a bedroll, a tin, a fire that is out, a pack against a stone. A cache lies here:
// put b.loot at (.62, .35) from its middle, beside the pack.
parts.survivor_camp = () => three(q => {
  const s = new Shape(), R = rng(47); if (q === 2) { s.add(put(box(.6, .07, 1.7), { at: [-.55, 0, 0], rot: [0, .12, 0] }), 'cloth', { tint: old('cloth', rgb(120, 116, 100), { foot: .02 }) }); s.add(put(box(.42, .4, .3), { at: [.72, 0, -.5] }), 'cloth', { tint: old('cloth', rgb(112, 104, 82), { foot: .06 }) }); s.add(rod([[.42, 0, .42, .26], [.42, .09, .42, .1]], 5, true), 'earth', { tint: paint('earth', rgb(60, 56, 52)) }); return s; }
  const wool = rgb(116, 112, 98); s.add(up(sheet((u, v) => { const x = (u - .5) * .7, z = (v - .5) * 1.75, e = 1 - abs(2 * u - 1) ** 3; return [x + .04 * noise(v * 4, 1, 1, 3) + .05 * (v < .3 ? noise(u * 3, v * 9, 1, 4) : 0), .012 + e * (.055 + .03 * sin(v * 14 + u * 3) + .03 * noise(u * 5, v * 7, 1, 5)) + (v > .62 && v < .75 ? .05 * e : 0), z]; }, q ? 4 : 8, q ? 5 : 12, { width: .7, height: 1.75, double: false })), 'cloth', { at: [-.55, 0, 0], rot: [0, .12, 0], tint: old('cloth', (x, y, z) => mix(wool, rgb(74, 74, 72), smooth(.0, .06, abs((z + 9) % .52 - .26) - .16)), { seed: 3, foot: .02, size: .3, dust: .4 }) });
  s.join(sackOf(q ? 1 : 0, 0), { at: [-.6, .02, -.82], rot: [.05, .2, 0], scale: [.8, .75, .9] });
  // the fire: a ring of stones, ash, burnt ends
  s.add(mound((x, z) => .03 * smooth(.26, 0, hypot(x, z)) + .004, () => .25, q ? 6 : 10, [.6, 1], { at: [.42, .42] }), 'earth', { tint: paint('earth', (x, y, z) => mix(rgb(150, 146, 138), rgb(38, 35, 32), smooth(.2, .05, hypot(x - .42, z - .42)) + .4 * noise(x * 20, 1, z * 20, 3)), .5) }); for (let k = 0; k < (q ? 5 : 9); k++) { const a = k / (q ? 5 : 9) * TAU + .2, g = R.range(.09, .15); if (k === 4) continue; s.add(rest(stone(R, g * 1.3, g * .75, g, { chips: 0, broken: 2 }), .42 + cos(a) * .28, .42 + sin(a) * .28, { yaw: a, sink: .01 }), 'marble', { tint: old('marble', mix(IVORY, SHADE, .3 + .4 * R()), { seed: k, foot: .02, size: .2 }) }); } if (!q) for (let k = 0; k < 4; k++) { const a = k * 1.35 + .5; s.add(rod([[.42 + cos(a) * .04, .035, .42 + sin(a) * .04, .018], [.42 + cos(a) * .2, .05, .42 + sin(a) * .2, .022]], 4, true), 'bark', { tint: paint('bark', (x, y, z) => mix(rgb(24, 22, 21), WOOD, smooth(.12, .2, hypot(x - .42, z - .42)))) }); }
  // a pack of canvas against a block, a tin, a cup
  const f = S.blend(.05, S.box([.18, .2, .1], [0, .2, 0], .08), S.box([.12, .09, .05], [0, .13, .12], .04), S.ellipsoid([.17, .06, .11], [0, .4, .01])); s.add(less(PACK.m ||= carve((x, y, z) => f(x, y, z) + .008 * noise(x * 14, y * 14, z * 14, 3), [-.24, 0, -.16], [.24, .5, .24], .018, 0, { floor: true }), q ? 46 : 130, { n: .14 }), 'cloth', { at: [.7, 0, -.42], rot: [-.22, -.25, .04], tint: old('cloth', rgb(112, 104, 78), { seed: 4, foot: .05, size: .25, dust: .45 }) }); if (!q) for (const e of [-1, 1]) s.add(strap([[.7 + e * .09, .41, -.38], [.7 + e * .095, .27, -.27], [.72 + e * .1, .1, -.24]], .025, [1, 0, 0], { back: false }), 'cloth', { tint: paint('cloth', rgb(70, 54, 40)) });
  s.add(rest(stone(R, .6, .42, .36, { chips: q ? 0 : 2, broken: 1 }), .72, -.72, { yaw: .15 }), 'marble', { tint: old('marble', IVORY, { seed: 9, foot: .08 }) });
  for (const [x, z, r, h, roll] of [[.05, .55, .05, .11, 0], [.12, .72, .05, .11, 1.57]].slice(0, q ? 1 : 2)) s.add(rest(lathe([[0, .001], [r, 0], [r, h], [r * .9, h], [r * .9, .02], [0, .02]], q ? 5 : 9, { hard: 40 }), x, z, { roll, yaw: .7, open: false }), 'iron', { tint: old('iron', mix(RUST, IVORY, .45), { seed: 2, foot: .02, size: .1, keep: .5 }) });
  s.add(drift(1.12, 1.06, .02, q ? 7 : 12, 47), 'salt', { tint: salty(47, .5) }); return s;
}, { far: 'own', sh: { reach: .3, bias: .003, dark: .18 } });
const PACK = {};

// A chest of the city: pale wood, bronze bands, a gilt sun for its lock. The open twin stands exactly in its place; what is in
// it lies .25 m up. Front +z.
const chestBody = (q, opened) => {
  const s = new Shape(), W = .98, D = .54, H = .4, t = old('planks', mul(WOOD, .95), { seed: 3, foot: .1, size: .4, dust: .35, stain: .5 }), br = old('verdigris', BRONZE, { seed: 4, foot: .06, size: .25, dust: .3 }), lid = new Shape(), n = q ? 3 : 6, arc = k => { const a = k / n * PI; return [-cos(a) * D / 2, sin(a) * .19]; }, X = q === 2 ? [] : [-.36, .36];
  if (opened) { const w = .035; for (const e of [-1, 1]) { s.add(put(box(W, H, w), { at: [0, .03, e * (D - w) / 2] }), 'planks', { tint: t }); s.add(put(box(w, H, D - 2 * w), { at: [e * (W - w) / 2, .03, 0] }), 'planks', { tint: t }); } s.add(put(box(W - .06, .02, D - .06), { at: [0, .1, 0] }), 'cloth', { tint: paint('cloth', RED) }); } else s.add(put(box(W, H, D, q ? 0 : .008), { at: [0, .03, 0] }), 'planks', { tint: t });
  if (q < 2) { s.add(box(W + .04, .06, D + .04, q ? 0 : .01), 'planks', { tint: t }); for (const x of X) for (const [z, d] of opened ? [[D / 2 + .004, .012], [-D / 2 - .004, .012]] : [[0, D + .022]]) s.add(put(box(.065, H - .03, d), { at: [x, .06, z] }), 'verdigris', { tint: br }); }
  const m = blank(), I = blank(), E = blank(), G = blank(); for (let k = 0; k < n; k++) { const [z0, y0] = arc(k), [z1, y1] = arc(k + 1); face(m, [[-W / 2, y0, z0], [-W / 2, y1, z1], [W / 2, y1, z1], [W / 2, y0, z0]], [1, 0, 0]); for (const x of X) { const g = 1.045; face(G, [[x - .033, y0 * g, z0 * g], [x - .033, y1 * g, z1 * g], [x + .033, y1 * g, z1 * g], [x + .033, y0 * g, z0 * g]]); if (!q) for (const e of [-1, 1]) { const p = [[x + e * .033, y0 * g, z0 * g], [x + e * .033, y1 * g, z1 * g], [x + e * .033, y1 * .99, z1 * .99], [x + e * .033, y0 * .99, z0 * .99]]; face(G, e > 0 ? p : p.reverse()); } } if (opened) face(I, [[-W / 2 + .03, y0 * .88, z0 * .88], [W / 2 - .03, y0 * .88, z0 * .88], [W / 2 - .03, y1 * .88, z1 * .88], [-W / 2 + .03, y1 * .88, z1 * .88]]); }
  for (const e of [-1, 1]) { const p = Array.from({ length: n + 1 }, (_, k) => { const [z, y] = arc(k); return [e * W / 2, y, z]; }); face(E, e > 0 ? p.slice().reverse().reverse() : p.reverse()); }
  const out = (g, f) => { for (let k = 0; k < g.i.length; k += 3) { const a = P3(g, g.i[k]), b = P3(g, g.i[k + 1]), c = P3(g, g.i[k + 2]), nn = cross3(sub3(b, a), sub3(c, a)); if (dot(nn, f(mul(add3(add3(a, b), c), 1 / 3))) < 0) [g.i[k + 1], g.i[k + 2]] = [g.i[k + 2], g.i[k + 1]]; } return normals(g, 40); };
  lid.add(out(m, c => [0, c[1], c[2]]), 'planks', { tint: t }); lid.add(out(E, c => [c[0], 0, 0]), 'planks', { tint: t }); if (G.i.length) lid.add(out(G, c => [0, c[1], c[2]]), 'verdigris', { tint: br }); if (opened) lid.add(out(I, c => [0, -c[1], -c[2]]), 'cloth', { tint: paint('cloth', mul(RED, .8)) });
  if (q < 2) { const g = blank(), N = q ? 7 : 11; for (let k = 0; k < N; k++) { const a = k / N * TAU, b = (k + 1) / N * TAU, c = (a + b) / 2; face(g, [[0, 0, .022], [cos(a) * .078, sin(a) * .078, .012], [cos(b) * .078, sin(b) * .078, .012]]); if (!q) face(g, [[cos(a) * .078, sin(a) * .078, .012], [cos(c) * .128, sin(c) * .128, .006], [cos(b) * .078, sin(b) * .078, .012]]); } (opened ? lid : s).add(gilt(g, .2), 'gold', { at: opened ? [0, -.02, D / 2 + .006] : [0, .4, D / 2 + .008], tint: paint('gold', mix(GOLD, IVORY, .22), .5) }); }
  s.join(lid, opened ? { at: [0, .43 + .06, -D / 2 - .1], rot: [-1.72, 0, .02] } : { at: [0, .43, 0] });
  if (q < 2) s.add(drift(.72, .48, .085, q ? 7 : 11, 53, { at: [.04, .02] }), 'salt', { tint: salty(53) }); return s;
};
parts.city_chest = () => three(q => chestBody(q, false), { far: 'own', sh: { reach: .35 } });
parts.city_chest_open = () => three(q => chestBody(q, true), { far: 'own', sh: { reach: .35 } });

/* ---------------------------------------------------------------- small horrors */
// A ledge of plaster into which somebody has set teeth, two rows, in a good even curve. 1 m; its back (-z) goes to a wall or it
// stands on a step.
parts.teeth_ledge = () => three(q => {
  const s = new Shape(), R = rng(61), line = x => .125 + .085 * (x / .42) ** 2, lime = old('plaster', (x, y, z, nx, ny, nz) => mix(CHALK, rgb(116, 78, 68), .85 * smooth(.105, .06, abs(y - line(x))) * smooth(.47, .42, abs(x)) * (nz > .3 ? 1 : 0)), { seed: 3, foot: .025, size: .4, stain: .4 }), W = 1, block = split(cut([[1, 0, 0, W / 2], [-1, .05, 0, W / 2], [0, 1, 0, .29], [0, -1, 0, 0], [0, -.05, 1, .13], [0, 0, -1, .13], ...(q ? [] : [[.6, .75, .3, .51], [-.3, .7, .65, .39]])].map(([a, b, c, d]) => { const l = hypot(a, b, c); return [a / l, b / l, c / l, d]; })), q ? 9 : .19);
  s.add({ ...block, uv: block.uv.map(v => v * .4) }, 'plaster', { tint: lime });
  const m = blank(), Z = y => .13 * 1.00125 + .05 * y, F = (a, b, c, e, row) => face(m, row > 0 ? [a, b, c, e] : [e, c, b, a]);
  if (q === 2) { for (const row of [1, -1]) for (const [a, b] of [[-.4, 0], [0, .4]]) { const P = (x, k) => [x, line(x) + row * (.006 + k * .055), Z(line(x)) + .012]; F(P(a, 0), P(b, 0), P(b, 1), P(a, 1), row); } s.add(m, 'bone', { tint: paint('bone', mul(BONE, .85)) }); return s; }
  // one mouth in two rows: broad ones in front, two longer a side, the back ones square; each its own colour of old
  const n = q ? 8 : 13, hue = []; for (const row of [1, -1]) for (let k = 0; k < n; k++) {
    const u = (k + .5) / n * 2 - 1, x = u * .4, w = .8 / n * (.93 - .1 * R()), eyeT = abs(u) > .34 && abs(u) < .5, h = (row > 0 ? .066 : .054) * (1 - .25 * u * u) * R.range(.9, 1.1) * (eyeT ? 1.28 : 1), y = line(x) + row * .004, d = .018 + .008 * R(), tw = R.range(-.12, .12); if (!q && k === 9 && row > 0) continue; hue.push([x, R()]);
    const P = (i, j, f) => { const py = y + (j ? row * h * (j > 1 ? 1 : .55) : 0); return [x + i * w * (j > 1 ? .3 : j ? .5 : eyeT ? .22 : .44) + tw * (j ? 0 : .01), py, Z(py) - .002 + f * d * (j > 1 ? .35 : j ? 1 : .75)]; };
    for (const j of q ? [0] : [0, 1]) { const e = q ? 2 : j + 1; F(P(-1, j, 1), P(1, j, 1), P(1, e, 1), P(-1, e, 1), row); if (!q) { F(P(1, j, 1), P(1, j, 0), P(1, e, 0), P(1, e, 1), row); F(P(-1, j, 0), P(-1, j, 1), P(-1, e, 1), P(-1, e, 0), row); } } if (!q) F(P(-1, 0, 0), P(1, 0, 0), P(1, 0, 1), P(-1, 0, 1), row); }
  s.add(normals(m, 50), 'bone', { tint: paint('bone', (x, y, z) => mix(rgb(232, 222, 196), rgb(150, 112, 74), smooth(.02, .065, abs(y - line(x))) * .75 + .4 * noise(round(x * 16) * 3.7, y > line(x) ? 1 : 5, 1, 3)), .5) });
  const gap = blank(); for (let k = 0; k < 8; k++) { const a = lerp(-.415, .415, k / 8), b = lerp(-.415, .415, (k + 1) / 8), g = v => [v, line(v), Z(line(v)) + .005]; face(gap, [add3(g(a), [0, -.014, 0]), add3(g(b), [0, -.014, 0]), add3(g(b), [0, .014, 0]), add3(g(a), [0, .014, 0])]); } s.add(gap, 'cloth', { tint: paint('cloth', HOLE) });
  for (const [k, x] of [-.3, -.05, .33].entries()) s.add(rest(cut([[1, 0, 0, .017], [-1, 0, 0, .017], [0, 1, 0, .02], [0, -1, 0, .03], [0, 0, 1, .015], [0, 0, -1, .015], [.7, -.714, 0, .024], [-.7, -.714, 0, .024]]), x, .2 + k * .02, { yaw: k, pitch: 1.4 }), 'bone', { tint: paint('bone', rgb(214, 200, 168)) }); s.add(drift(.62, .24, .025, q ? 6 : 10, 61, { at: [0, .02] }), 'salt', { tint: salty(61, .3) }); return s;
}, { far: 'own', sh: { reach: .08, bias: .002, dark: .25 } });
// Hand bells, all of them, thrown together. None has its clapper.
parts.bell_heap = () => three(q => {
  const s = new Shape(), R = rng(67), high = dome(.4, .36, .24, 67), n = [15, 9, 5][q], P = q ? [[.075, 0], [.045, .08], [0, .1]] : [[.052, .03], [.078, 0], [.057, .035], [.046, .08], [.028, .1], [0, .104]]; for (let k = 0; k < n; k++) { const a = k * 2.4, r = sqrt(1 - (k + .5) / n) * .37 * (q === 2 ? .8 : 1), g = R.range(.8, 1.25) * (q === 2 ? 1.6 : 1), x = cos(a) * r, z = sin(a) * r * .9, o = new Shape(), t = old('verdigris', mix(BRONZE, BROWN, R() * .6), { seed: k, foot: .03, size: .1, dust: .4 }); o.add(lathe(P, q ? 5 : 7, { hard: 50 }), 'verdigris', { tint: (px, py, pz, ...m) => mul(t(px, py, pz, ...m), hypot(px, pz) < .055 && py < .04 ? .12 : 1) }); if (!q) o.add(rod([[-.016, .095, 0, .005], [-.014, .125, 0, .005], [.014, .125, 0, .005], [.016, .095, 0, .005]], 3), 'verdigris', { tint: t }); const tip = R.range(.9, 1.9) * (R() < .5 ? -1 : 1); s.join(o, { at: [x, high(x, z) * .8 + .07 * g, z], rot: [tip, a, 0], scale: g }); }
  s.add(mound((x, z) => high(x, z) * (q ? .72 : .55), lobes(.29, .25, 67), q ? 6 : 9, q === 2 ? [1] : [.55, 1]), 'cloth', { tint: paint('cloth', q ? rgb(62, 66, 54) : rgb(30, 30, 26)) }); if (q < 2) { s.add(drift(.52, .47, .03, q ? 7 : 11, 67), 'salt', { tint: salty(67, .3) }); } return s;
}, { far: 'own', sh: { reach: .18, bias: .002, dark: .16 } });
// Beach pebbles, an eye painted on each. All of them look up, and not one the same way.
parts.eye_pebbles = () => three(q => {
  const s = new Shape(), R = rng(71), n = q === 2 ? 5 : 10; for (let k = 0; k < n; k++) {
    const a = k * 2.4 + .3, r = sqrt((k + .3) / 10) * .3, g = R.range(.052, .082), x = cos(a) * r, z = sin(a) * r, o = new Shape(), at = { at: [x, g * .34, z], rot: [R.range(-.32, .32), R() * TAU, R.range(-.32, .32)] };
    // (lengths are rounded to a millimetre when all is packed, so each coat of paint lies two higher than the last.)
    // (its top is all but flat, so that what is painted there lies close; the stones are dark enough to let the white stare)
    const top = v => g * (.53 - .055 * v), body = boxUV(warp(lathe(q === 2 ? [[g * .95, -g * .3], [g * .9, g * .3], [0, g * .53]] : q ? [[g * .8, -g * .4], [g, 0], [g * .72, g * .485], [0, g * .53]] : [[g * .72, -g * .42], [g, -g * .05], [g * .93, g * .3], [g * .72, g * .485], [0, g * .53]], q === 2 ? 5 : q ? 6 : 8, { hard: 180 }), (a1, b, c) => [a1 * 1.12, b, c * .9]));
    o.add(shift(body, R), 'marble', { tint: old('marble', mix(rgb(140, 128, 110), rgb(96, 92, 88), R()), { seed: k, foot: 0, size: .1, dust: .12, mottle: .4 }) });
    const spot = (rx, rz, lift, N, point, dx, c) => { const m = blank(), e = v => { const w = abs(cos(v)); return [dx + cos(v) * rx, top(hypot(cos(v) * rx, sin(v) * rz) / g) + lift * g, sin(v) * rz * (point ? 1 - .35 * w ** 3 : 1)]; }; for (let j = 0; j < N; j++) face(m, [[dx, top(0) + lift * g, 0], e((j + 1) / N * TAU), e(j / N * TAU)]); m.n = m.n.map((_, i) => i % 3 === 1 ? 1 : 0); o.add(up(m), 'plaster', { tint: paint('plaster', c, .5) }); }, dx = R.range(-.14, .14) * g, INK = rgb(24, 21, 19);
    if (q === 2) { spot(g * .6, g * .32, .05, 4, false, 0, rgb(236, 230, 216)); spot(g * .24, g * .24, .1, 3, false, 0, k === 3 ? RED : INK); }
    else { if (!q) spot(g * .74, g * .43, .03, 8, true, 0, INK); spot(g * .66, g * .345, .062, q ? 6 : 8, true, 0, rgb(238, 232, 218)); spot(g * .27, g * .27, .094, q ? 5 : 8, false, dx, k === 3 ? RED : INK); if (!q) spot(g * .075, g * .075, .125, 4, false, dx - g * .08, rgb(226, 218, 200)); }
    s.join(o, at); }
  if (q < 2) s.add(drift(.38, .36, .012, q ? 6 : 10, 71), 'salt', { tint: salty(71, .2) }); return s;
}, { far: 'own', sh: { reach: .08, bias: .0045, dark: .35 } });
// Wrapped and tied like the dead, by people in a hurry. It is 3.3 m long, and it bends where nobody bends.
const LONG = {}; parts.wrapped_long = () => {
  const path = [[-.1, .17, -1.62, .1], [-.02, .19, -1.42, .13], [.04, .16, -1.25, .085], [.1, .2, -.95, .19], [.1, .2, -.6, .175], [.0, .17, -.2, .13], [-.12, .18, .15, .135], [-.02, .24, .5, .115], [.16, .17, .8, .1], [.12, .15, 1.12, .085], [-.02, .13, 1.42, .075], [-.06, .14, 1.6, .06]], TIES = [-1.27, -.92, -.55, -.2, .16, .5, .84, 1.14, 1.42], at = z => { let k = 1; while (k < path.length - 1 && path[k][2] < z) k++; const t = smooth(path[k - 1][2], path[k][2], z); return path[k].map((v, j) => lerp(path[k - 1][j], v, j === 2 ? 0 : t)); };
  const core = S.blend(.07, ...path.slice(1).map((p, k) => S.limb(path[k].slice(0, 3), p.slice(0, 3), path[k][3], p[3])), S.limb([.1, .3, -.95], [.2, .31, -.45], .05, .04), S.limb([.02, .32, -.9], [-.08, .28, -.2], .045, .035), S.limb([-.06, .14, 1.55], [.0, .2, 1.72], .055, .035)), tie = z => { let n = 9; for (const c of TIES) n = min(n, abs(z - c)); return n; };
  const f = (x, y, z) => { let d = core(x, y, z); if (d > .1 || d < -.1) return d; const p = at(z), an = atan2(x - p[0], y - p[1]), n = tie(z + (x - p[0]) * .3), loose = smooth(0, .12, n); return d + .02 * Math.exp(-((n / .03) ** 2)) + .012 * sin(an * 5 + z * 14) * loose * .8 + .008 * ridged(an, z * 5, 3, 4, 2) * loose; };
  const t = old('cloth', (x, y, z) => { const n = tie(z + (x - at(z)[0]) * .3); let c = mix(LINEN, rgb(142, 126, 100), .5 + .6 * noise(x * 4, y * 4, z * 4, 3)); c = mix(c, rgb(92, 58, 44), .75 * smooth(.35, .7, fbm(x * 2.6 + 4, y * 2.6, z * 1.8, 8, 3) + .25 * smooth(.3, 0, abs(z + .8)))); return mix(c, rgb(84, 70, 54), .8 * smooth(.034, .016, n)); }, { seed: 5, foot: .06, size: .5, dust: .4 });
  return [560, 170, 34].map((n, q) => { const s = new Shape(); s.add(less(LONG.m ||= carve(f, [-.42, 0, -1.8], [.46, .5, 1.8], .024, 0, { floor: true }), n, { n: .16 }), 'cloth', { tint: t }); if (!q) for (const z of [-1.27, -.55, .16, .84, 1.42]) { const p = at(z), r = p[3] + .004; s.add(rod(Array.from({ length: 6 }, (_, k) => { const a = lerp(-1.9, 1.9, k / 5); return [p[0] + sin(a) * r * 1.02, p[1] + cos(a) * r, z - sin(a) * r * .3, .012]; }), 3), 'straw', { tint: old('straw', ROPE, { seed: 2, foot: .02, size: .1 }) }); } if (q < 2) s.add(drift(.52, 1.86, .07, q ? 8 : 14, 73), 'salt', { tint: salty(73, .6) }); return s.shade({ reach: .3, bias: .003, dark: .16 }); });
};
await build(parts);
