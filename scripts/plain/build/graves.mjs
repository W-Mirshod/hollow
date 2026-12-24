// The Hollow: the kirkyard and the war cemetery. War stones, tombs, the mausoleum, coffins, mounds, open pits, the shrouded
// dead, lights, iron fences and the cemetery's own small gate.   usage: node scripts/plain/build/graves.mjs [name ...]
//
// How these are made: colours are asked for as the eye should see them (rgb below) and divided by the mean colour of the
// surface they lie on, so a tint survives when a texture is made anew: run this file again after changing the surfaces.
// Sculpted things are meshed fine, painted and shaded, and only then thinned to each level of detail, so all three levels
// carry the same light and the same stains.
import fs from 'node:fs';
import path from 'node:path';
import { THREE, MeshoptSimplifier, REPO, sharp } from '../tools.mjs';
import { Shape, box, lathe, tube, extrude, sheet, face, fromThree, put, warp, split, normals, boxUV, thin, compact, carve, S, TILE, rng, noise, fbm, ridged, clamp, lerp, smooth, build } from '../kit.mjs';

const { PI, sin, cos, abs, hypot, max, min, round, floor, atan2 } = Math, TAU = PI * 2;

/* ---------------------------------------------------------------- colour */
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const rgb = (r, g, b) => [lin(r / 255), lin(g / 255), lin(b / 255)];
const mix = (a, b, k) => { k = clamp(k); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const MEAN = {};
for (const name of Object.keys(TILE)) {
  const f = path.join(REPO, 'public/textures/plain', name, 'c-512.webp');
  MEAN[name] = fs.existsSync(f) ? await sharp(f).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer().then(d => { const s = [0, 0, 0]; for (let k = 0; k < d.length; k++) s[k % 3] += lin(d[k] / 255); return s.map(v => v / (d.length / 3)); }) : [.2, .2, .2];
}
// A tint that makes `layer` look the colour fn gives (linear), or one plain colour. `keep`: how much of the surface's own hue stays.
const paint = (layer, fn, keep = .12) => {
  const m = MEAN[layer], g = (m[0] + m[1] + m[2]) / 3, d = m.map(v => lerp(v, g, keep));
  return (...a) => { const c = typeof fn === 'function' ? fn(...a) : fn; return [min(2, c[0] / d[0]), min(2, c[1] / d[1]), min(2, c[2] / d[2])]; };
};
const PALE = rgb(174, 171, 158), GREY = rgb(126, 126, 118), DAMP = rgb(78, 78, 66), MOSS = rgb(80, 84, 44), LICHEN = rgb(172, 152, 92), SOOT = rgb(46, 45, 42);
const BLACK = [.0025, .0025, .003], CLAY = rgb(99, 88, 73), CLAY_WET = rgb(56, 49, 41), CLAY_DRY = rgb(134, 122, 103), LINEN = rgb(172, 164, 146), LINEN_OLD = rgb(122, 113, 96), BLOOD = rgb(66, 34, 26);
const WOOD = rgb(112, 98, 80), WOOD_DARK = rgb(62, 50, 40), WOOD_PALE = rgb(142, 130, 108), IRON = rgb(50, 48, 46), RUST = rgb(94, 64, 46), ROPE = rgb(116, 102, 80), WAX = rgb(206, 190, 148);
const low = (foot, y) => foot > 0 ? smooth(foot, 0, y) : 0;       // 1 at the ground, 0 from `foot` up; no foot: it never touched the ground
// Old stone in the open: pale where the sun and rain keep it clean, streaked below ledges, damp and mossy at the foot.
const stone = ({ pale = PALE, grey = GREY, foot = .5, moss = .6, streak = .5, lichen = .4, seed = 1, size = 1 } = {}) => paint('stone', (x, y, z, nx, ny, nz) => {
  const q = 1 / size;
  let c = mix(pale, grey, .45 + .75 * fbm(x * 1.9 * q, y * 1.9 * q, z * 1.9 * q, seed));
  c = mix(c, DAMP, streak * smooth(.05, .6, noise((x + z * .7) * 13 * q, y * .8 * q, (z - x * .7) * 13 * q, seed + 5)) * (1 - abs(ny)) * .8);
  c = mix(c, LICHEN, lichen * smooth(.42, .62, noise(x * 11 * q, y * 11 * q, z * 11 * q, seed + 9)) * .8);
  c = mix(c, DAMP, .85 * low(foot, y + .25 * foot * noise(x * 6 * q, y * 3 * q, z * 6 * q, seed + 3)));
  c = mix(c, MOSS, moss * max(smooth(.45, .9, ny) * smooth(-.25, .35, fbm(x * 3 * q, y * 3 * q, z * 3 * q, seed + 7)), .8 * low(foot * .7, y) * smooth(-.1, .4, noise(x * 7 * q, y * 7 * q, z * 7 * q, seed + 8))));
  return c;
});
const wood = ({ base = WOOD, seed = 1, foot = .12 } = {}) => paint('planks', (x, y, z, nx, ny) => {
  let c = mix(base, WOOD_DARK, .35 + .7 * noise(x * 5, y * 5, z * 1.1, seed)); c = mix(c, WOOD_PALE, .45 * smooth(.5, 1, ny) * smooth(-.2, .5, noise(x * 3, y * 3, z * 2, seed + 2)));
  return mix(c, WOOD_DARK, .7 * low(foot, y));
});
const iron = ({ seed = 1, rust = .75, foot = .3 } = {}) => paint('iron', (x, y, z) => mix(IRON, RUST, rust * smooth(-.25, .5, fbm(x * 2.3, y * 2.3, z * 2.3, seed)) + .5 * low(foot, y)), .1);
const earth = ({ seed = 1, dark = 0 } = {}) => paint('earth', (x, y, z, nx, ny) => mix(mix(mix(CLAY, CLAY_WET, .4 + .8 * fbm(x * 3, y * 3, z * 3, seed)), CLAY_DRY, .55 * smooth(.6, 1, ny) * smooth(0, .5, noise(x * 5, y * 5, z * 5, seed + 1))), CLAY_WET, dark));

/* ---------------------------------------------------------------- tools */
// The surface laid on anew from the side each face truly looks to (kit's boxUV goes by the normals, which thinning leaves behind).
function lay(m, k = 1) {
  const o = { p: [], n: [], uv: [], i: [], c: m.c && [], w: m.w && [] }, made = new Map(), P = v => [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]];
  for (let t = 0; t < m.i.length; t += 3) {
    const [a, b, c] = [P(m.i[t]), P(m.i[t + 1]), P(m.i[t + 2])], e = b.map((v, j) => v - a[j]), f = c.map((v, j) => v - a[j]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], q = n.map(abs), ax = q[1] > q[0] && q[1] > q[2] ? 1 : q[0] > q[2] ? 0 : 2, s = n[ax] < 0 ? -1 : 1;
    for (let j = 0; j < 3; j++) { const v = m.i[t + j], id = v * 6 + ax * 2 + (s > 0 ? 1 : 0); let r = made.get(id); if (r === undefined) { const d = P(v); r = o.p.length / 3; made.set(id, r); o.p.push(...d); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(...(ax === 1 ? [d[0], -d[2] * s] : ax === 0 ? [-d[2] * s, d[1]] : [d[0] * s, d[1]]).map(u => u * k)); if (o.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); if (o.w) o.w.push(m.w[v]); } o.i.push(r); }
  }
  return o;
}
// Fewer triangles for a finished shape: all its surfaces compete for them together, form, normals and paint alike.
// hard: make the normals anew afterwards, faces meeting at less than so many degrees smoothed (big faces weigh more).
function lighter(s, count, { error = .06, n = .3, c = .25, hard = 0, loose = count < 900, remap = ['stone', 'earth', 'rock'] } = {}) {
  const p = [], at = [], idx = [], range = [];
  for (const [layer, g] of s.groups) { const b = p.length / 3, m = g.p.length / 3; for (const v of g.p) p.push(round(v * 2e4) / 2e4 + 0); for (let v = 0; v < m; v++) at.push(g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2], g.c[v * 4], g.c[v * 4 + 1], g.c[v * 4 + 2]); for (const v of g.i) idx.push(v + b); range.push([layer, g, b, b + m]); }
  const [r] = s.triangles <= count ? [idx] : MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), Float32Array.from(p), 3, Float32Array.from(at), 6, [n, n, n, c, c, c], null, count * 3, error, loose ? ['Prune', 'Permissive'] : ['Prune']);
  const o = new Shape();
  for (const [layer, g, a, b] of range) {
    const i = []; for (let k = 0; k < r.length; k += 3) if (r[k] >= a && r[k] < b) i.push(r[k] - a, r[k + 1] - a, r[k + 2] - a);
    if (!i.length) continue; let m = compact({ ...g, i }); if (hard) m = normals(m, hard); if (remap.includes(layer)) m = lay(m, 1 / TILE[layer]); o.groups.set(layer, m);
  }
  return o;
}
// Three levels from one fine shape. counts: triangles of each; hard: see lighter (a number, or one for each level).
const levels = (s, counts, o = {}) => counts.map((c, k) => lighter(s, c, { ...o, ...(k === 2 ? { error: .3, c: .06, n: .12 } : {}), hard: Array.isArray(o.hard) ? o.hard[k] : o.hard }));
const clean = m => { const i = [], P = v => new THREE.Vector3(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); for (let k = 0; k < m.i.length; k += 3) { const [a, b, c] = [P(m.i[k]), P(m.i[k + 1]), P(m.i[k + 2])]; if (b.sub(a).cross(c.sub(a)).length() > 1e-7) i.push(m.i[k], m.i[k + 1], m.i[k + 2]); } return compact({ ...m, i }); };
// A bar along points [x, y, z, radius], as cheap as it can be (radius 0: a point).
const bar = (pts, seg = 4, cap = false) => clean(tube(pts.map(p => [p[0], p[1], p[2], max(p[3], 1e-6)]), seg, { cap }));
const clod = (r, seed, squash = .7) => { const m = fromThree(new THREE.IcosahedronGeometry(r, 0)); return boxUV(warp(m, (x, y, z) => { const k = 1 + .45 * noise(x / r * 1.3 + seed * 3.1, y / r * 1.3, z / r * 1.3, seed); return [x * k, y * k * squash, z * k]; }, 25)); };
// A sawn board from a to b, w wide, t thick; `up` is the way its face looks. Its ends are never quite square.
function board(a, b, w, t, up, R, { long = 0, rough = .012, bevel = 0 } = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), z = B.clone().sub(A), L = z.length(); z.normalize(); const y = new THREE.Vector3(...up), x = y.clone().cross(z).normalize(); y.copy(z).cross(x).normalize();
  let m = box(w, t, L, bevel, { along: [0, 0, 1] }); if (long) m = split(m, long);
  const e = [0, 1, 2, 3, 4, 5].map(() => (R() - .5) * 2 * rough), sag = (R() - .5) * rough * 1.4;
  m = warp(m, (px, py, pz) => { const k = pz / L; return [px + (k > 0 ? e[0] : e[1]) * .5 + (px > 0 ? 1 : -1) * e[2] * k, py - t / 2 + sag * (1 - 4 * k * k) + (px / w) * e[3] * .7, pz + (k > 0 ? 1 : -1) * (px / w) * e[4] * 2 + e[5]]; }, 30);
  const M = new THREE.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(.5)), N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), o = { ...m, p: [], n: [] };
  for (let k = 0; k < m.p.length; k += 3) { v.set(m.p[k], m.p[k + 1], m.p[k + 2]).applyMatrix4(M); o.p.push(v.x, v.y, v.z); v.set(m.n[k], m.n[k + 1], m.n[k + 2]).applyMatrix3(N).normalize(); o.n.push(v.x, v.y, v.z); }
  const off = R() * 2; o.uv = m.uv.map((u, k) => k & 1 ? u + off : u + floor(off * 8) / 8);
  return o;
}
// A sheet with the normals of its own form; both: seen from both sides (a cloth a hair thick).
function skin(fn, nu, nv, o = {}, both = false) { const m = normals(sheet(fn, nu, nv, { ...o, double: false }), o.hard || 180); if (!both) return m; const k = m.p.length / 3, b = { p: [...m.p, ...m.p.map((v, j) => v - m.n[j] * .004)], n: [...m.n, ...m.n.map(v => -v)], uv: [...m.uv, ...m.uv], i: [...m.i] }; for (let t = 0; t < m.i.length; t += 3) b.i.push(m.i[t] + k, m.i[t + 2] + k, m.i[t + 1] + k); return b; }
// The part of a flat convex outline where x * a + y * b > c; and the part between two x.
function clip(p, a, b, c) { const o = []; for (let k = 0; k < p.length; k++) { const q = p[k], r = p[(k + 1) % p.length], d = q[0] * a + q[1] * b - c, e = r[0] * a + r[1] * b - c; if (d >= 0) o.push(q); if (d > 0 !== e > 0 && d !== e) o.push([lerp(q[0], r[0], d / (d - e)), lerp(q[1], r[1], d / (d - e))]); } return o; }
const strip = (p, x0, x1) => clip(clip(p, 1, 0, x0), -1, 0, -x1);
const flat = (m, y = 0) => put(m, { rot: [-PI / 2, 0, 0], at: [0, y, 0] });       // an outline drawn in x, y laid down: its y becomes -z

/* ---------------------------------------------------------------- relief */
// A laurel wreath round a flower of five petals (never four), leaves of four triangles, some worn away. Its middle at 0, 0;
// it looks to +z, its back at z = 0.
function laurel(R, tint, { seed = 1, leaves = 9, flower = true } = {}) {
  const o = new Shape(), q = rng(seed * 13), blade = (x, y, g, len, wide, lift, k) => { const d = [cos(g), sin(g)], P = (u, v, z) => [x + d[0] * u - d[1] * v, y + d[1] * u + d[0] * v, z], p = [P(0, 0, 0), P(len * .45, -wide, 0), P(len, 0, lift * .3), P(len * .45, wide, 0), P(len * .42, 0, lift)], m = { p: [], n: [], uv: [], i: [] }; for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) face(m, [p[i], p[j], p[4]]); o.add(m, 'stone', { tint: (...a) => mul(tint(...a), k) }); };
  for (const e of [-1, 1]) for (let k = 0; k < leaves; k++) for (const side of [-1, 1]) { if (q() < .1) continue; const a = .22 + (k + (side > 0 ? .3 : 0)) * 2.55 / leaves, r = R * (1 + side * .05), t = a - side * .42; blade(e * sin(a) * r, -cos(a) * r, e > 0 ? t : PI - t, R * (side < 0 ? .46 : .4) * (.92 + q() * .16), R * .125, R * .15, .82 + q() * .36); }
  if (flower) for (let k = 0; k < 5; k++) {
    const g = k * TAU / 5 + .4, w = .56 + q() * .1, P = (u, v, z) => [cos(g) * u * R - sin(g) * v * R, sin(g) * u * R + cos(g) * v * R, z * R], p = [P(.08, 0, .02), P(.34, -.26, .03), P(w, -.17, .13), P(w + .05, .02, .09), P(w, .2, .14), P(.32, .27, .06)], c = P(.36, 0, .05), m = { p: [], n: [], uv: [], i: [] }, z = .85 + q() * .3;
    for (let j = 0; j < 6; j++) face(m, [p[j], p[(j + 1) % 6], c]); o.add(m, 'stone', { tint: (x, y, ...r) => mul(tint(x, y, ...r), z * lerp(.5, 1.1, smooth(.1, .55, hypot(x, y) / R))) });
  }
  return o;
}
// The carving of a war stone, metres of height at (x, y): a sunk round for its wreath, then lines where names were.
const LINES = [[.485, .33], [.436, .27], [.387, .35], [.338, .2], [.289, .3]], ROUND = .142;
function relief(x, y, seed = 1) {
  const r = hypot(x, y - .7); let h = -.012 * smooth(ROUND + .006, ROUND - .004, r);
  for (const [ly, w] of LINES) { const d = max(abs(y - ly) - .0095, abs(x) - w / 2); if (d < .004) h -= .01 * smooth(.004, -.003, d) * smooth(-1, -.35, noise(x * 7, ly * 30, 3, seed + 4)); }
  return h;
}

const PLAIN = stone({ foot: 0, moss: .2 });

/* ---------------------------------------------------------------- the shrouded dead */
// A wrapped body lying along z, head at -z, its back at y = 0, the linen gathered and tied beyond the head and the feet.
const CORDS = [-.86, -.6, -.3, .02, .36, .66, .86];
function body(seed = 1, { rest = true } = {}) {
  const R = rng(seed * 77), a = (R() - .5) * .06, b = (R() - .5) * .07, k = R() * .04;
  const f = S.blend(.09, S.ellipsoid([.098, .125, .135], [a, .185, -.71]), S.ellipsoid([.235, .145, .29], [0, .165, -.38]), S.limb([-.2, .25, -.42], [.09, .29 + k, -.16], .048), S.limb([.2, .25, -.4], [-.07, .285, -.1], .048), S.ellipsoid([.19, .13, .25], [0, .15, .06]),
    S.limb([-.075, .15, .12], [-.055 + b, .15 + k, .4], .098, .078), S.limb([-.055 + b, .15 + k, .4], [-.05 + b, .13, .72], .078, .06), S.limb([.08, .15, .12], [.055 + b, .14, .72], .1, .062), S.ellipsoid([.095, .13, .08], [b, .19, .76]));
  const tail = S.blend(.05, S.limb([a, .14, -.8], [a * 1.4, .1, -.9], .06, .034), S.limb([a * 1.4, .1, -.89], [a * 2, .1, -.98], .034, .074), S.limb([b, .13, .82], [b * 1.3, .08, .89], .05, .03), S.limb([b * 1.3, .08, .88], [b * 1.6, .08, .97], .03, .066));
  const g = S.blend(.05, f, tail);
  return (x, y, z) => {
    let d = g(x, y, z); if (d > .12 || d < -.12) return rest ? max(d, -y) : d;
    let near = 9; for (const c of CORDS) near = min(near, abs(z - c - x * .22));
    const an = atan2(x, y - .15), loose = smooth(0, .13, near), end = smooth(.8, .88, abs(z));
    d += .016 * Math.exp(-((near / .03) ** 2)) * (1 - end) - .012 * loose * (1 - end) + .013 * ridged(an * 1.3 + z * 1.6, z * 3.6, seed, seed, 2) * loose + .009 * cos(an * 8 + z * 6 + seed) * max(1 - loose, end);
    return rest ? max(d, -y) : d;
  };
}
// How far the surface lies from the axis (height cy) at z, looking to angle a.
function reachOut(f, z, a, cy, slant = 0) { const dx = sin(a), dy = -cos(a); let t = .4, s = .02; while (t > .01 && f(dx * t, cy + dy * t, z + dx * t * slant) > 0) t -= s; for (let k = 0; k < 6; k++) { s /= 2; t += f(dx * t, cy + dy * t, z + dx * t * slant) > 0 ? -s : s; } return [dx * t, cy + dy * t, z + dx * t * slant, t]; }
// The body as rings laid by hand round its field: even, cheap, and it bends well.
function rolled(f, zs, seg, { cy = .13 } = {}) {
  const pts = zs.map(z => Array.from({ length: seg + 1 }, (_, k) => reachOut(f, z, k / seg * TAU, cy, abs(z) < .9 ? .22 : 0).slice(0, 3))), m = skin((u, v) => pts[round(v * (zs.length - 1))][round(u * seg)], seg, zs.length - 1, { width: 1.1, height: 1.95 });
  for (const e of [0, zs.length - 1]) { const c = pts[e], q = m.p.length / 3, mid = [c.reduce((n, p) => n + p[0], 0) / c.length, c.reduce((n, p) => n + p[1], 0) / c.length, zs[e] - .03 * Math.sign(zs[e])]; for (const p of [mid, ...c]) { m.p.push(...p); m.n.push(0, 0, Math.sign(zs[e])); m.uv.push(p[0], p[1]); } for (let k = 0; k < seg; k++) m.i.push(...(e ? [q, q + k + 2, q + k + 1] : [q, q + k + 1, q + k + 2])); }
  return m;
}
// A strip of cloth bound round it: a ridge from the linen, out, and back to it.
function cord(f, z, { r = .013, w = .017, n = 10, cy = .13 } = {}) {
  const ring = Array.from({ length: n + 1 }, (_, k) => { const a = k / n * TAU, out = d => { const [x, y, zz, t] = reachOut(f, z, a, cy, .22), q = (t + d) / t; return [x * q, cy + (y - cy) * q, zz]; }, p = out(-.004), t = out(r); return [[p[0], p[1], p[2] - w], t, [p[0], p[1], p[2] + w]]; });
  return skin((u, v) => ring[round(u * n)][round(v * 2)], n, 2, { width: 1, height: .05 });
}
// blood: where it came through; the back is wet with the ground.
const linen = ({ seed = 1, blood = .8, cy = .13 } = {}) => paint('cloth', (x, y, z, nx, ny) => {
  let c = mix(LINEN, LINEN_OLD, .35 + .8 * fbm(x * 4, y * 4, z * 4, seed)); c = mix(c, DAMP, .8 * smooth(.09, 0, y + .04 * noise(x * 8, 0, z * 8, seed)));
  let near = 9; for (const q of CORDS) near = min(near, abs(z - q - x * .22)); c = mul(c, 1 - .38 * smooth(.05, 0, near));
  return mix(c, BLOOD, blood * smooth(.1, .42, fbm(x * 2.8 + 3, y * 2.8, z * 2.8, seed + 11, 3)));
});
const RINGS = [
  [-.97, -.91, -.86, -.74, -.65, -.6, -.55, -.42, -.3, -.25, -.12, .02, .07, .2, .3, .36, .41, .54, .66, .7, .78, .86, .91, .97],
  [-.935, -.88, -.79, -.68, -.6, -.48, -.3, -.12, .02, .2, .36, .5, .66, .77, .87, .93],
  [-.97, -.87, -.73, -.6, -.4, -.02, .4, .77, .87, .96],
  [-.95, -.6, -.36, .1, .77, .95]
];
// level 0..3; cords: which of them are drawn as cord (the rest are only pulled in)
function shroud(level, seed, { rest = true, tint = linen({ seed }), cords = level ? [] : [0, 1, 2, 3, 4, 5], seg = [10, 8, 5, 4][level], n = seg } = {}) {
  const f = body(seed, { rest }), s = new Shape(); s.add(rolled(f, RINGS[level], seg), 'cloth', { tint }); for (const c of cords) s.add(cord(f, CORDS[c], { n }), 'cloth', { tint: paint('cloth', ROPE) }); return s;
}

/* ---------------------------------------------------------------- coffins */
// Seen from above, head at -z: narrow, broad at the shoulders, narrow at the feet. x, -z of each corner (anticlockwise).
const PLAN = (k = 0) => [[-.15 - k, -1 - k], [.15 + k, -1 - k], [.33 + k, .52 + k * .3], [.2 + k, 1 + k], [-.2 - k, 1 + k], [-.33 - k, .52 + k * .3]];
const H = .42;
function trunk(s, R, tint, { inside = false, y = .02 } = {}) {
  const P = PLAN(), n = P.length;
  for (let k = 0; k < n; k++) {
    const a = P[k], b = P[(k + 1) % n], out = [b[1] - a[1], 0, b[0] - a[0]], l = hypot(out[0], out[2]), nx = out[0] / l, nz = out[2] / l;
    for (const [y0, w] of [[0, .2], [.212, .2]]) { const j = (R() - .5) * .014, yy = y + y0 + w / 2; s.add(board([a[0] + nx * j, yy, -a[1] + nz * j], [b[0] + nx * j, yy, -b[1] + nz * j], w - .004 - R() * .012, .026, [nx, 0, nz], R, { rough: .01 }), 'planks', { tint }); }
  }
  if (!inside) s.add(flat(extrude(PLAN(-.03), H - .05), y + H / 2), 'cloth', { tint: BLACK });
}
function nail(x, y, z, nx, ny, nz, r = .011) { const d = new THREE.Vector3(nx, ny, nz), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), 'YXZ'); return put(clean(lathe([[r, 0], [0, r * .8]], 4)), { at: [x, y, z], rot: [q.x, q.y, q.z] }); }
// Three boards, never four: a gap down the middle under a batten would draw a sign nobody wants here.
function lid(s, R, tint, { at = [0, 0, 0], rot = [0, 0, 0], nails = 1, boards = 3 } = {}) {
  const o = new Shape(), P = PLAN(.025), cut = [-.36]; for (let k = 1; k < boards; k++) cut.push(-.36 + .72 * k / boards + (R() - .5) * .05); cut.push(.36);
  for (let k = 0; k < boards; k++) { const q = strip(P, cut[k] + .005 + R() * .004, cut[k + 1] - .005); if (q.length < 3) continue; const t = (R() - .5) * .016, u = (R() - .5) * .02; o.add(warp(put(flat(extrude(q, .024)), { at: [0, .012 + R() * .006, (R() - .5) * .03] }), (x, y, z) => [x, y + t * z + u * x, z], 30), 'planks', { tint }); }
  for (const z of [-.68, .64]) o.add(board([-.3 + abs(z) * .02 + (z > 0 ? .07 : .03), .044, z], [.3 - (z > 0 ? .07 : .03), .044, z + (R() - .5) * .05], .085, .022, [0, 1, 0], R), 'planks', { tint });
  if (nails) for (const z of [-.68, .64]) for (const x of [-.18, -.06, .06, .17]) o.add(nail(x, .046, z + (R() - .5) * .04, 0, 1, 0), 'iron', { tint: paint('iron', RUST, 0) });
  s.join(o, { at, rot });
}
// The same from further off: six sides and a lid, the gaps between its boards drawn as dark stripes. level 1 or 2.
function coffinFar(level, tint, { open = false } = {}) {
  const s = new Shape(), P = PLAN(), Q = PLAN(.025), m = { p: [], n: [], uv: [], i: [] }, at = ([x, y], h) => [x, h, -y], y0 = .02, y1 = H + y0, top = y1 + .03, dark = (...a) => mul(tint(...a), .12);
  const side = (p, q, a, b, o) => face(o, [at(p, a), at(q, a), at(q, b), at(p, b)], norm3([q[0] - p[0], 0, p[1] - q[1]]));
  for (let k = 0; k < 6; k++) { const a = P[k], b = P[(k + 1) % 6]; side(a, b, y0, y1, m); if (open) side(b, a, y0 + .1, y1, m); else if (level === 1) side(Q[k], Q[(k + 1) % 6], y1, top, m); }
  if (open) { s.add(face({ p: [], n: [], uv: [], i: [] }, P.map(p => at(p, y0 + .1))), 'planks', { tint: dark }); if (level === 1) for (let k = 0; k < 6; k++) { const a = P[k], b = P[(k + 1) % 6], i = PLAN(-.03); face(m, [at(a, y1), at(b, y1), at(i[(k + 1) % 6], y1), at(i[k], y1)]); } }
  else face(m, Q.map(p => at(p, top)), [0, 0, 1]);
  s.add(m, 'planks', { tint: (x, y, z, nx, ny, nz) => mul(tint(x, y, z, nx, ny, nz), ny > .5 ? .8 : 1) });
  if (level === 1 && !open) { const g = { p: [], n: [], uv: [], i: [] }; for (const x of [-.12, .125]) { const q = strip(Q, x - .007, x + .007); face(g, q.map(p => at(p, top + .003))); } for (let k = 0; k < 6; k++) { const a = P[k], b = P[(k + 1) % 6], n = norm3([b[1] - a[1], 0, b[0] - a[0]]), o = p => [p[0] + n[0] * .003, p[1] - n[2] * .003]; side(o(a), o(b), y0 + .205, y0 + .216, g); } s.add(g, 'planks', { tint: dark }); for (const z of [-.68, .64]) s.add(put(box(z < 0 ? .52 : .42, .024, .085), { at: [0, top, z] }), 'planks', { tint }); }
  return s;
}
const norm3 = v => { const l = hypot(...v) || 1; return v.map(q => q / l); };
function handles(s, R, y = .26) {
  for (const x of [-1, 1]) for (const z of [-.42, .42]) {
    const w = z < 0 ? .318 : .25, pts = []; for (let k = 0; k <= 5; k++) { const a = k / 5, zz = z + (a - .5) * .2; pts.push([x * (w + .013 - (zz - z) * .085 + .045 * sin(a * PI)), y - .1 * sin(a * PI) + (R() - .5) * .008, zz, k % 5 ? .013 : .019]); }
    s.add(tube(pts, 4, { cap: false }), 'cloth', { tint: paint('cloth', ROPE) });
  }
}

/* ---------------------------------------------------------------- iron */
// A flat rail along x, its two ends open (they are inside the posts).
function rail(y, h, t, n = 1) { const m = { p: [], n: [], uv: [], i: [] }, c = [[h / 2, t / 2], [h / 2, -t / 2], [-h / 2, -t / 2], [-h / 2, t / 2]]; for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) { const a = -1.45 + 2.9 * k / n, b = a + 2.9 / n, p = c[j], q = c[(j + 1) % 4]; face(m, [[a, y + p[0], p[1]], [b, y + p[0], p[1]], [b, y + q[0], q[1]], [a, y + q[0], q[1]]]); } return m; }
// A run of railings from x = -1.45 to 1.45: bars with spear heads through two rails, and a short bar between every two
// below. level 0..2 (the last: seven thicker bars that cover as much sky as the fifteen). gone, bent: numbers of bars.
// bend(x, y, z) -> where the years have put that point.
function railing(level, { seed = 1, gone = [], bent = {}, bend = null, height = 1.62 } = {}) {
  const R = rng(seed), s = new Shape(), n = level === 2 ? 7 : 14, step = 2.9 / n, rad = [.017, .019, .036][level], seg = level ? 3 : 4;
  const tint = iron({ seed, foot: .35 }), put1 = (m, o) => s.add(bend ? warp(m, bend, 80) : m, 'iron', { tint, ...o });
  for (let k = 0; k < n; k++) {
    const x = -1.45 + step * (k + .5) + (R() - .5) * .012, id = level === 2 ? k * 2 : k, stub = gone.includes(id), q = bent[id] || 0, tall = height + (id % 2 ? 0 : .13), pts = [[x, -.06, 0, rad]];
    if (stub) { if (level < 2) put1(bar([...pts, [x + .02, .34 + R() * .2, .03, rad]], seg)); continue; }
    if (q) pts.push([x + q * .35, tall * .3, abs(q) * .5, rad], [x + q, tall * .62, abs(q) * .9, rad]); 
    const tx = x + q * .5, tz = -abs(q) * .3; pts.push([tx, tall - .02, tz, rad]);
    if (level === 0) pts.push([tx, tall + .06, tz, rad * 2]);
    pts.push([tx, tall + .21, tz, 0]); put1(bar(pts, seg));
  }
  if (level === 0) for (let k = 0; k < n - 1; k++) { if (k === 5 || k === 8) continue; const x = -1.45 + step * (k + 1), h = .62 + (R() - .5) * .01; put1(bar([[x, -.06, 0, .011], [x, h, 0, .011], [x, h + .09, 0, 0]], 3)); }
  for (const [y, w] of [[.2, .05], [height - .17, .05], ...(level === 0 ? [[.55, .035]] : [])]) put1(rail(y, level === 2 ? w * 1.3 : w, level === 2 ? .035 : .024, bend ? [5, 4, 2][level] : 1));
  return s;
}

/* ---------------------------------------------------------------- the parts */
const parts = {
  war_stone() { return [slab(3, false, 700), slabFar(1, 3), slabFar(2, 3)]; },
  war_stone_fallen() { return [slab(8, true, 700), slabFar(1, 8, true), slabFar(2, 8, true)]; },

  sarcophagus() {
    const s = new Shape(), t = stone({ seed: 21, foot: .3, streak: .7 });
    // the chest: a moulded foot and rim, blind arches down its sides, a wreath on each end
    const arch = (z, y, w, h) => max(abs(z) - w, y - h > 0 ? hypot(z, y - h) - w : -y);
    const carved = (x, y, z) => { const side = abs(x) > .36 && abs(z) < .88, q = y - .27; if (side) { const c = .43, u = z - round((z - c / 2) / c) * c - c / 2; return .032 * smooth(.012, -.006, arch(u, q, .15, .17)) * (abs(z) < .86 ? 1 : 0); } if (abs(z) > .9 && abs(x) < .34) return .02 * smooth(.012, -.004, max(abs(x) - .3, abs(y - .43) - .17)); return 0; };
    const form = S.cut(S.union(S.box([.5, .07, 1.05], [0, .07, 0], .012), S.box([.455, .04, 1.005], [0, .17, 0], .016), S.box([.4, .26, .95], [0, .42, 0], .006), S.box([.43, .02, .98], [0, .645, 0], .01), S.box([.465, .035, 1.015], [0, .69, 0], .01)), S.box([.31, .5, .86], [0, .65, 0]), S.move(S.box([.1, .09, .1]), [-.5, .74, .98], .5, .4, .3), S.move(S.box([.12, .05, .09]), [.52, .15, -.7], .3, .4, .6));
    const dirt = (x, y, z, ...n) => { const k = carved(x, y, z); return mul(t(x, y, z, ...n), y > .24 && y < .62 && k > .008 ? .5 : 1); };
    s.add(carve(S.rough((x, y, z) => form(x, y, z) + carved(x, y, z) * .9, .006, .16, 3, 2), [-.56, -.03, -1.12], [.56, .78, 1.12], .0135, 26000, { error: .003 }), 'stone', { tint: dirt });
    s.add(put(box(.64, .02, 1.74), { at: [0, .13, 0] }), 'cloth', { tint: BLACK });
    // the lid: a coped slab dragged half off, a corner broken from it
    const cope = S.both(S.box([.44, .12, .99], [0, .12, 0]), (x, y) => (y - .2 + abs(x) * .3) * .95, (x, y, z) => (y - .2 + max(0, abs(z) - .72) * .42) * .92);
    const top = S.cut(S.union(S.box([.5, .042, 1.05], [0, .042, 0], .014), cope), S.move(S.box([.2, .3, .13]), [.46, .05, 1.02], .7, .1, .1), S.move(S.box([.012, .3, .5]), [-.2, .12, -.62], .9, 0, .12));
    s.add(carve(S.rough(top, .007, .2, 5, 2), [-.56, -.05, -1.12], [.56, .3, 1.12], .0135, 14000, { error: .003 }), 'stone', { at: [.35, .74, .03], rot: [0, .2, -.13], tint: stone({ seed: 22, foot: -1, moss: .5, lichen: .8 }) });
    s.add(carve(S.rough(S.both(S.box([.13, .06, .16], [0, .05, 0], .01), S.plane([.7, 0, .7], .1)), .02, .1, 7), [-.2, -.03, -.22], [.2, .16, .22], .016), 'stone', { at: [.62, 0, 1.02], rot: [0, 1.1, 0], tint: t });
    const far = new Shape(), t2 = stone({ seed: 22, foot: -1, moss: .5, lichen: .8 }), slab = extrude([[-.5, 0], [.5, 0], [.5, .08], [0, .2], [-.5, .08]], 2.04);
    for (const [w, h, d, y] of [[1, .16, 2.1, -.02], [.93, .07, 2.03, .655]]) far.add(put(box(w, h, d), { at: [0, y, 0] }), 'stone', { tint: t }); far.add(upright(square(0, 0, .41, .96), [.14, .24, .56, .66]), 'stone', { tint: (...a) => mul(t(...a), .82) });
    far.add(face({ p: [], n: [], uv: [], i: [] }, [[-.31, .73, .86], [.31, .73, .86], [.31, .73, -.86], [-.31, .73, -.86]]), 'cloth', { tint: BLACK }); far.add(slab, 'stone', { at: [.35, .74, .03], rot: [0, .2, -.13], tint: t2 });
    const near = levels(s.shade({ rays: 24 }), [1950, 560], { hard: [42, 45], c: .16, error: .08 }), end = laurel(.115, (...a) => mul(PLAIN(...a), .9), { seed: 3 });
    for (const e of [1, -1]) near[0].join(end, { at: [0, .43, e * .932], rot: [0, e > 0 ? 0 : PI, 0] });
    return [...near, far.shade()];
  },

  mausoleum() { return [0, 1, 2].map(tomb); },

  obelisk() {
    const s = new Shape(), pillar = new Shape(), top = new Shape(), t = stone({ seed: 41, foot: .5, size: 1.4, streak: .8 }), t2 = stone({ seed: 42, foot: -1, moss: .22, size: 1.4, streak: .3 }), R = rng(41);
    const front = (x, y) => .02 * smooth(.012, -.004, max(abs(x) - .27, abs(y - .9) - .33)) + (abs(x) < .2 ? [.78, .72, .66].reduce((n, q, k) => n + .015 * smooth(.012, .002, abs(y - q)) * smooth(.19 - k * .03, .17 - k * .03, abs(x)), 0) : 0);
    const foot = S.cut(S.union(S.box([.55, .11, .55], [0, .11, 0], .016), S.box([.45, .11, .45], [0, .33, 0], .016), S.box([.39, .03, .39], [0, .465, 0], .02), S.box([.34, .46, .34], [0, .9, 0], .008), S.box([.38, .03, .38], [0, 1.36, 0], .016), S.box([.43, .045, .43], [0, 1.43, 0], .012), S.box([.33, .03, .33], [0, 1.49, 0], .02)), S.move(S.box([.16, .1, .13]), [.55, .22, .5], .6, .3, .4), S.move(S.box([.07, .1, .1]), [-.44, 1.46, .4], .5, .4, .5));
    const cut = (x, y, z) => { const a = abs(x) > abs(z) ? z : x, d = abs(x) > abs(z) ? -1 : z; return y < .5 || y > 1.32 ? 0 : d > 0 ? front(x, y) : .016 * smooth(.012, -.004, max(abs(a) - .26, abs(y - .9) - .33)); };
    s.add(carve(S.rough((x, y, z) => foot(x, y, z) + cut(x, y, z), .006, .2, 3, 2), [-.6, -.03, -.6], [.6, 1.56, .6], .0145, 20000, { error: .002 }), 'stone', { tint: (x, y, z, ...n) => mul(t(x, y, z, ...n), z > .3 && y > .56 && y < 1.24 && abs(x) < .28 ? lerp(1.15, .4, smooth(-.012, .016, cut(x, y, z))) : 1) });
    // the shaft tapers, its arrises bitten by a hundred and fifty winters
    const bites = Array.from({ length: 8 }, (_, k) => S.move(S.box([.035 + R() * .03, .05 + R() * .09, .035 + R() * .03]), [(R() < .5 ? -1 : 1) * .27, 1.7 + k * .31 + R() * .2, (R() < .5 ? -1 : 1) * .27], R() * 3, R(), R()));
    const shaft = (x, y, z) => { const w = .285 - .032 * (y - 1.5); return (max(abs(x), abs(z)) - w + .002) * .99; };
    pillar.add(carve(S.rough(S.both(S.cut(shaft, ...bites.map(b => (x, y, z) => b(x * (.27 / (.285 - .032 * (y - 1.5))), y, z * (.27 / (.285 - .032 * (y - 1.5)))))), S.plane([0, 1, 0], 4.12), S.plane([0, -1, 0], -1.48)), .006, .3, 6, 2), [-.33, 1.44, -.33], [.33, 4.14, .33], .0165, 12000, { error: .002 }), 'stone', { tint: t });
    // a jutting cap, on it an urn with one of its ears left, and a mourning cloth of stone thrown over: it slips off its shoulder and falls past the cap
    const along = (P, y) => { let k = 1; while (k < P.length - 1 && P[k][0] < y) k++; const [a, b] = [P[k - 1], P[k]]; return lerp(a[1], b[1], min(1, max(0, (y - a[0]) / (b[0] - a[0])))); };
    const URN = [[4.3, .15], [4.35, .15], [4.38, .065], [4.44, .06], [4.6, .19], [4.73, .25], [4.82, .215], [4.89, .1], [4.94, .1], [4.99, .165], [5.03, .165], [5.05, .12], [5.12, .085], [5.15, .04], [5.21, .062], [5.33, .008]];
    const DRAPE = [[3.6, .3], [3.9, .345], [4.12, .365], [4.28, .36], [4.45, .315], [4.7, .29], [4.86, .225], [5, .195], [5.06, .15], [5.1, .04]];
    const vase = (x, y, z) => max((hypot(x, z) - along(URN, y)) * .6, 4.29 - y, y - 5.33), cap = S.cut(S.union(S.box([.235, .035, .235], [0, 4.12, 0], .008), S.box([.31, .05, .31], [0, 4.2, 0], .012), S.box([.235, .03, .235], [0, 4.275, 0], .01)), S.move(S.box([.09, .09, .07]), [-.31, 4.2, .3], .4, .3, .5));
    const ear = (x, y, z) => { const a = atan2(y - 4.86, -x - .17); return hypot(hypot(-x - .17, y - 4.86) - .115 - .012 * sin(a * 2), z) - .021; };
    const veil = (x, y, z) => { const side = lerp(.2, .27, smooth(4.2, 4.8, y)) + .03 * sin(y * 7), fold = .024 * cos(z * 46 + 1.6 * sin(y * 3.1)) * smooth(5.05, 4.6, y) + .01 * cos(z * 95 + y * 6), hem = 3.74 + .55 * abs(z + .05) + .05 * sin(z * 30), r = y > 4.4 ? hypot(x, z * .92) : x; return max((r - along(DRAPE, y) - fold) * .7, abs(z) - side, .02 + .12 * smooth(4.7, 5.1, y) * -1 - x + .04 * sin(y * 11), (hem - y) * .8, y - 5.1); };
    top.add(carve(S.rough(S.blend(.012, cap, vase, ear, veil), .004, .12, 4, 2), [-.38, 3.66, -.36], [.44, 5.36, .36], .0125, 16000, { error: .002 }), 'stone', { tint: t2 });
    const far = new Shape();
    for (const [w, h, y] of [[1.1, .24, -.02], [.9, .22, .22], [.86, .1, 1.39]]) far.add(put(box(w, h, w), { at: [0, y, 0] }), 'stone', { tint: t });
    far.add(upright(square(0, 0, .345), [.44, .58, 1.25, 1.39]), 'stone', { tint: t }); far.add(warp(upright(square(0, 0, .285), [1.48, 1.75, 3, 4.12]), (x, y, z) => { const k = 1 - .112 * (y - 1.48); return [x * k, y, z * k]; }, 30), 'stone', { tint: t }); far.add(put(box(.6, .18, .6), { at: [0, 4.1, 0] }), 'stone', { tint: t }); far.add(lathe([[.15, 4.28], [.06, 4.42], [.25, 4.73], [.1, 4.9], [.16, 5.02], [0, 5.32]], 6), 'stone', { tint: t2 });
    { const m = { p: [], n: [], uv: [], i: [] }, A = [[.2, 3.8, .16], [.3, 4.3, .17], [.0, 5.04, .13]], F = [[.33, 3.76, .16], [.37, 4.2, .18], [.3, 4.7, .2], [.16, 5.04, .13]]; for (let k = 1; k < 4; k++) { const [a, b] = [F[k - 1], F[k]]; face(m, [[a[0], a[1], a[2]], [a[0], a[1], -a[2]], [b[0], b[1], -b[2]], [b[0], b[1], b[2]]]); for (const e of [1, -1]) { const c = A[k - 1], q = [[a[0], a[1], e * a[2]], [b[0], b[1], e * b[2]], [c[0], c[1], e * c[2]]]; face(m, e > 0 ? q : q.reverse()); } } far.add(m, 'stone', { tint: t2 }); }
    for (const o of [s, pillar, top]) o.shade({ rays: 24, reach: 1.5 });
    const each = (a, b, c) => { const o = new Shape(), k = { c: .14, error: .05, hard: 46 }; o.join(lighter(s, a, { ...k, c: .2 })); o.join(lighter(pillar, b, k)); return o.join(lighter(top, c, { ...k, hard: 62 })); };
    return [each(1200, 360, 880).join(laurel(.15, (...a) => mul(PLAIN(...a), .95), { seed: 5 }), { at: [.0, 1.02, .322] }), each(320, 90, 260), far.shade()];
  },

  coffin() {
    const R = rng(51), s = new Shape(), t = wood({ seed: 5 }); trunk(s, R, t); lid(s, R, t, { at: [0, H + .02, 0] }); handles(s, R);
    return [s.shade(), coffinFar(1, t).shade(), coffinFar(2, t).shade()];
  },

  coffin_open() {
    const t = wood({ seed: 6 }), at = [.44, .25, .12], rot = [.03, .1, -1.02], cloth = linen({ seed: 9, blood: .9 });
    // the winding sheet has been dragged out over the side and down into the grass
    const spill = (u, v) => { const w = (u - .5) * (.5 + .55 * v), f = .035 * sin(u * 17 + v * 3) + .02 * sin(u * 31 + 1), k = v * 5, P = [[-.02, .33], [-.2, .4], [-.34, .47], [-.43, .3], [-.5, .06], [-.72, .025]], j = min(4, floor(k)), q = k - j, x = lerp(P[j][0], P[j + 1][0], q), y = lerp(P[j][1], P[j + 1][1], q), out = smooth(.45, .75, v); return [x - f * out - .1 * max(0, v - .85) * sin(u * 5), max(.012, y + f * (v > .8 ? .5 : .3) * smooth(1.6, .2, abs(k - 2) * (v < .55 ? 1 : 0))), .12 + w + .12 * v]; };
    return [0, 1, 2].map(l => {
      const R = rng(52), s = new Shape();
      if (!l) { trunk(s, R, t, { inside: true }); s.add(flat(extrude(PLAN(-.02), .03), .05), 'planks', { tint: (...a) => mul(t(...a), .3) }); lid(s, R, t, { at, rot }); handles(s, R); }
      else { s.join(coffinFar(l, t, { open: true })); const P = PLAN(.025); s.add(flat(extrude(P, .026)), 'planks', { at, rot, tint: t }); if (l === 1) for (const z of [-.68, .64]) s.add(put(box(z < 0 ? .52 : .42, .024, .085), { at: [0, .012, z] }), 'planks', { at, rot, tint: t }); }
      s.join(shroud(l + 1, 9, { cords: l ? [] : [1, 2, 4] }), { at: [0, .07, .02], scale: [.94, .95, .97] });
      s.add(skin(spill, [11, 6, 3][l], [10, 6, 4][l], { width: 1, height: 1.1 }, true), 'cloth', { tint: (x, y, z, ...n) => cloth(x, y + .015, z, ...n) });
      return s.shade();
    });
  },

  coffin_stack() {
    const LAY = [[-.38, 0, 0, .04, 0, 0], [.38, 0, .02, PI - .05, 0, 0], [-.32, .5, .03, PI + .1, 0, 0], [.42, .5, -.04, -.07, 0, 0], [.03, 1, .02, .36, .035, .02]];
    return [0, 1, 2].map(l => {
      const s = new Shape(); LAY.forEach(([x, y, z, yaw, roll, pitch], k) => {
        const R = rng(60 + k), t = wood({ seed: 8 + k, base: mix(WOOD, WOOD_DARK, k % 3 * .2), foot: y ? -1 : .12 }); let o;
        if (l) o = coffinFar(l, t); else { o = new Shape(); trunk(o, R, t); lid(o, R, t, { at: [0, H + .02, 0], nails: 0 }); if (k > 1) handles(o, R); }
        s.join(o, { at: [x, y, z], rot: [pitch, yaw, roll] });
      });
      return s.shade();
    });
  },

  mound() {
    const R = rng(71), base = new Shape(), t = earth({ seed: 3 }), rand = [];
    const h = (x, z) => { const k = min(.999, (abs(x) / .53) ** 2.4 + (abs(z) / 1.08) ** 3.2); return .3 * (1 - k) ** .7 * (1 + .55 * fbm(x * 4, 0, z * 4, 3)) + .06 * noise(x * 11, 0, z * 11, 4) * (1 - k) - .01; };
    base.add(skin((u, v) => { const a = u * TAU, c = cos(a), e = sin(a), r = (1 - v) * (1 + .05 * noise(c * 2, e * 2, 0, 9)), x = Math.sign(c) * abs(c) ** (2 / 2.4) * .53 * r, z = Math.sign(e) * abs(e) ** (2 / 3.2) * 1.08 * r; return [x, v ? h(x, -z) : -.03, -z]; }, 56, 16), 'earth', { tint: t });
    for (let k = 0; k < 16; k++) { const a = k * 2.4 + R(), r = .45 + R() * .56; rand.push([sin(a) * .5 * r, cos(a) * 1.02 * r, .035 + R() ** 3 * .075, R() * 6, R() * 6]); }
    return [380, 110, 34].map((n, l) => {
      const s = new Shape(), q = rng(5); s.join(lighter(base, n));
      rand.forEach(([x, z, r, a, b], k) => { if (k < [11, 4, 0][l]) s.add(clod(r * (l ? 1.3 : 1), k), 'earth', { at: [x, max(0, h(x, z)) + r * .2, z], rot: [a, b, 0], tint: earth({ seed: 3, dark: .25 * (k % 3) }) }); });
      // what marks it: one split board driven in at the head, a rag knotted to it
      const w = wood({ seed: 4 }); if (l === 2) s.add(bar([[.03, 0, -.98, .045], [.09, .84, -1.03, .03]], 3), 'planks', { tint: w });
      else { s.add(warp(board([.03, -.02, -.98], [.09, .84, -1.03], .1, .032, [0, 0, 1], q, l ? {} : { long: .32 }), (x, y, z) => [x, y > .7 ? y - .09 * smooth(.03, .14, x) - .03 * smooth(.09, .05, x) : y, z], 30), 'planks', { tint: w }); }
      if (!l) { s.add(tube([[.02, .6, -.99, .014], [.075, .605, -.975, .016], [.14, .59, -1, .014], [.08, .6, -1.045, .014], [.02, .6, -.99, .014]], 4, { cap: false }), 'cloth', { tint: paint('cloth', LINEN_OLD) }); s.add(skin((u, v) => [.09 + (u - .5) * .07 * (1 + v) + .02 * sin(v * 5), .6 - v * .26, -.965 + .02 * sin(u * 6 + v * 4)], 3, 4, { width: .1, height: .28 }, true), 'cloth', { tint: paint('cloth', LINEN_OLD), sway: (x, y) => .5 * smooth(.6, .34, y) }); }
      return s.shade();
    });
  },

  pit() {
    return hole(81, .8, 1.35, .21, [560, 170, 60], (s, l, R) => {
      const w = wood({ seed: 14 }); for (const z of [-.5, .56]) l < 2 ? s.add(board([-.76, .27, z], [.74, .26, z + .06], .13, .05, [0, 1, 0], R, { rough: .02 }), 'planks', { tint: w }) : s.add(rung([-.76, .25, z], [.74, .24, z + .06], .07), 'planks', { tint: w });
      // the ropes that let it down
      if (l < 2) for (const [z, x] of [[-.22, 1], [.25, -1]]) s.add(tube([[x * .84, .03, z - .1, .014], [x * .62, .2, z + .02, .014], [x * .45, .235, z, .014], [x * .4, .12, z, .014], [x * .3, .045, z + .05, .014]].slice(0, 5 - l), l ? 3 : 4), 'cloth', { tint: (x, y, z) => mul(paint('cloth', ROPE)(), abs(x) < .43 ? smooth(.06, .24, y) : 1) });
    });
  },
  pit_long() {
    const w = wood({ seed: 15 });
    return hole(82, 1.7, 7, .4, [1150, 330, 110], (s, l, R) => {
      // the dead of one night, laid side by side, going down into the dark; the far half still waits
      const deep = f => (x, y, z, ...n) => mul(f(x, y, z, ...n), .015 + .34 * smooth(.06, .42, y) ** 1.5);
      for (let k = 0; k < 9; k++) { if (l && k % 3 === 2) continue; const o = shroud(l ? 3 : 2, 20 + k % 4, { tint: () => [1, 1, 1] }), t = linen({ seed: 20 + k, blood: .4 }); s.join(o, { at: [(R() - .5) * .22, -.02 - (k > 6 ? .06 : 0) + R() * .06, -5.9 + k * .56], rot: [0, PI / 2 + (R() - .5) * .3 + (k % 4 === 1 ? PI : 0), 0], scale: .98, tint: deep((x, y, z) => t(z, y, x)) }); }
      for (const [z, a] of [[-.4, .1], [3.1, -.16]]) for (const d of l < 2 ? [-.13, .13] : [0]) s.add(board([-1.5, .5, z + d - a], [1.52, .47, z + d + a], l < 2 ? .22 : .46, .05, [0, 1, 0], R, { rough: .03, long: l ? 0 : 1.1 }), 'planks', { tint: w });
      // a ladder stands in it: nothing says deep like a ladder
      const foot = [.35, .05, 5.7], head = [.5, 1.15, 6.62], at = (k, x) => [lerp(foot[0], head[0], k) + x, lerp(foot[1], head[1], k), lerp(foot[2], head[2], k)], down = (x, y, z, ...n) => mul(w(x, y, z, ...n), .03 + .97 * smooth(.12, .5, y));
      for (const x of [-.22, .22]) s.add(l < 2 ? board(at(-.02, x * 1.1), at(1 + x * .1, x), .07, .04, [0, .5, -1], R) : rung(at(0, x), at(1, x), .06), 'planks', { tint: down });
      for (let k = 0; k < 6; k++) s.add(rung(at(.1 + k * .165, -.23), at(.1 + k * .165 + (k === 4 ? -.05 : 0), .23), .035), 'planks', { tint: down });
    });
  },

  shroud() { return [0, 1, 2].map(l => shroud(l, 2).shade({ rays: 40 })); },

  shroud_pile() {
    // thrown off a cart: two layers of them across one another, the last ones hanging over the heap
    const LAY = [[-.8, 0, .1, .15, 0], [-.27, 0, -.12, 3.35, 0], [.26, 0, .1, -.1, 0], [.8, 0, 0, 3, 0], [-.52, .235, .1, .5, .1], [.02, .25, -.12, 2.6, .12], [.6, .235, .12, .32, .1], [.1, .49, .04, 5.35, .3]];
    return [0, 1, 2].map(l => { const s = new Shape(); LAY.forEach(([x, y, z, yaw, droop], k) => { if (l === 2 && k % 4 === 1) return; const o = shroud(l + 1, 3 + k % 4, { cords: l || k < 2 ? [] : [2, 4], seg: l ? undefined : 9 }); for (const [, g] of o.groups) { const w = warp(g, (a, b, c) => [a + .05 * sin(c * 2 + k), b - droop * (c - (k === 7 ? .15 : 0)) ** 2, c], 180); Object.assign(g, w); } s.join(o, { at: [x, y, z], rot: [0, yaw, k > 3 ? .1 * sin(k * 2) : 0] }); }); return s.shade({ rays: 32 }); });
  },

  shroud_hung() {
    const sway = (x, y) => clamp(-y / 2.2) ** 1.3;
    return [0, 1, 2].map(l => {
      const s = new Shape(), o = new Shape(), b = shroud(l, 6, { rest: false, cords: l ? [] : [0, 1, 2, 3, 4, 5, 6] }); o.join(b, { at: [0, -1.21, -.13], rot: [PI / 2, 0, 0] });
      for (const [, g] of o.groups) g.w = g.w.map((_, k) => sway(0, g.p[k * 3 + 1])); s.join(o);
      s.add(tube([[0, 0, 0, .015], [.012, -.17, 0, .015], [0, -.34, -.03, .022]], l ? 3 : 5), 'cloth', { tint: paint('cloth', ROPE), sway });
      return s.shade({ ground: false });
    });
  },

  candles() {
    const R = rng(101), all = Array.from({ length: 8 }, (_, k) => { const a = k * 2.4, r = k ? .05 + .045 * k ** .5 + R() * .03 : 0; return [sin(a) * r, cos(a) * r, k ? .05 + R() ** 1.4 * .17 : .23, .019 + R() * .014, (R() - .5) * .12, (R() - .5) * .12]; });
    const flame = paint('stone', [.52, .22, .045], 0), hot = [.6, .32, .1];
    return [0, 1, 2].map(l => {
      const s = new Shape(), seg = [8, 5, 3][l], wax = h => paint('bone', (x, y) => mix(mix(WAX, LINEN_OLD, .5 * smooth(.05, 0, y)), hot, .55 * smooth(h - .06, h, y)));
      if (l < 2) s.add(warp(lathe([[.25, 0], [.17, .008], [.1, .02], [0, .024]], l ? 8 : 14), (x, y, z) => { const k = 1 + .28 * noise(x * 9, 0, z * 9, 3); return [x * k, y, z * k]; }, 80), 'bone', { tint: wax(9) });
      all.forEach(([x, z, h, q, tx, tz], k) => {
        if (l === 2 && k % 2) return; const w = [q * 2, 0], glow = (a, y) => .26 * smooth(h - .06, h, y) ** 1.5;
        const m = lathe(l === 2 ? [[q * 1.3, 0], [q, h]] : l ? [w, [q, .03], [q, h], [0, h - .006]] : [w, [q * 1.15, .022], [q, .06 < h ? h * .55 : .035], [q * 1.12, h - .012], [q * .8, h], [0, h - .012]], seg, { hard: 70 });
        s.add(warp(m, (a, y, b) => { const n = 1 + (l ? 0 : .22 * noise(a * 60, y * 14, b * 60, k)); return [x + a * n + tx * y, y - (l ? 0 : max(0, y - h + .03) * .35 * (a > 0 ? 1 : 0)), z + b * n + tz * y]; }, 70), 'bone', { tint: wax(h), glow });
        if (l === 2 ? k < 5 : k !== 5) s.add(bar([[x + tx * h, h - .006, z + tz * h, .003], [x + tx * h, h + .02, z + tz * h, .0085], [x + tx * h, h + .06, z + tz * h, 0]].slice(l === 2 ? 1 : 0), l ? 3 : 4), 'stone', { tint: flame, glow: 1, sway: (a, y) => .07 * smooth(h, h + .06, y) });
      });
      if (!l) for (const [x, z] of [[.17, .1], [-.2, .05]]) s.add(lathe([[.026, 0], [.02, .026], [0, .03]], 6), 'bone', { at: [x, 0, z], tint: wax(9) });   // two that have burnt down
      return s.shade({ reach: .5, dark: .45 });
    });
  },

  lantern() {
    const horn = paint('bone', (x, y) => mix([.62, .27, .06], [.3, .11, .025], smooth(.05, .15, abs(y - .16))), 0), t = iron({ seed: 4, foot: 0, rust: .5 });
    return [0, 1, 2].map(l => {
      const s = new Shape(), n = [8, 6, 5][l], post = l ? 3 : 4;
      s.add(lathe([[0, 0], [.128, 0], [.128, .018], [.105, .034], [.1, .05]].slice(l === 2 ? 1 : 0), n), 'iron', { tint: t });
      s.add(lathe([[.082, .045], [.092, .16], [.082, .285]].slice(0, l === 2 ? 2 : 3).map(([r, y], k) => [r, l === 2 && k ? .285 : y]), n, { hard: 80 }), 'bone', { tint: horn, glow: (x, y) => .55 - 2.2 * abs(y - .15) });
      if (l < 2) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + .4; s.add(bar([[sin(a) * .108, .03, cos(a) * .108, .009], [sin(a) * .108, .295, cos(a) * .108, .009]], post), 'iron', { tint: t }); }
      s.add(lathe(l === 2 ? [[.135, .285], [.05, .37], [0, .41]] : [[.1, .28], [.138, .284], [.13, .3], [.055, .365], [.055, .395], [.068, .398], [.03, .425], [0, .43]], n), 'iron', { tint: t });
      const ring = []; for (let k = 0; k <= (l ? 5 : 9); k++) { const a = k / (l ? 5 : 9) * TAU; ring.push([sin(a) * .046, .462 - cos(a) * .04, .012 * sin(a), .0055]); } s.add(tube(ring, 3, { cap: false }), 'iron', { tint: t });
      return s.shade({ reach: .5, dark: .4 });
    });
  },

  iron_fence() { return [0, 1, 2].map(l => railing(l, { seed: 5, gone: [9], bent: { 4: .07 } }).shade({ rays: 24 })); },
  iron_fence_broken() {
    // one end has come off its post: it hangs forward and drags in the grass
    const bend = (x, y, z) => { const k = smooth(-1.2, 1.35, x), w = max(0, y / 1.7); return [x + .16 * w * k, y * (1 - .3 * k) - .1 * sin((x + 1.45) / 2.9 * PI) * w - .05 * k, z + .5 * k * w ** 1.6 - .05 * k]; };
    return [0, 1, 2].map(l => { const s = railing(l, { seed: 6, gone: [3, 7, 10], bent: { 4: .1, 9: -.13, 12: .06 }, bend }), t = iron({ seed: 8 }); if (l < 2) for (const [a, b] of [[[-.2, .02, .24], [.95, .03, .34]], [[.5, .02, .1], [1.3, .05, .3]]]) s.add(bar([[...a, .017], [lerp(a[0], b[0], .5), .05, lerp(a[2], b[2], .5) + .04, .017], [...b, .017], [b[0] + .15, .02, b[2] + .03, 0]], 4 - l), 'iron', { tint: t }); return s.shade({ rays: 24 }); });
  },
  iron_post() {
    const t = iron({ seed: 7 }), foot = stone({ seed: 9, foot: .3, moss: .8 });
    return [0, 1, 2].map(l => {
      const s = new Shape(), on = (m, y, layer = 'iron', tint = t) => s.add(put(m, { at: [0, y, 0] }), layer, { tint });
      on(l ? box(.4, .3, .4) : warp(box(.4, .3, .4, .035), (x, y, z) => { const k = 1 + .09 * noise(x * 6, y * 6, z * 6, 3); return [x * k, y * (y > .2 ? k : 1), z * k]; }, 35), -.07, 'stone', foot);
      if (l === 2) { s.add(bar([[0, .2, 0, .085], [0, 1.95, 0, .085], [0, 2.1, 0, .1], [0, 2.4, 0, 0]], 4), 'iron', { tint: t }); return s.shade(); }
      on(l ? upright(square(0, 0, .062), [.2, .4, 1.75, 1.95]) : split(box(.124, 1.75, .124, .014), 1), l ? 0 : .2); if (!l) on(box(.17, .1, .17, .02), .22); on(box(.2, .06, .2, l ? 0 : .015), 1.93);
      on(lathe(l ? [[.05, 0], [.085, .13], [0, .41]] : [[.05, 0], [.04, .05], [.085, .13], [.07, .22], [.03, .3], [0, .41]], l ? 5 : 8), 1.99); return s.shade();
    });
  },

  gate_arch() {
    const t = stone({ seed: 12, foot: .9, size: 1.6, streak: .8 }), q = iron({ seed: 13, foot: 0 });
    return [0, 1, 2].map(l => {
      const s = new Shape(), R = rng(120);
      for (const e of [-1, 1]) {
        const o = new Shape(), stack = (w, h, d, y, bevel = .03, z = 0) => o.add(put(l ? box(w, h, d) : box(w, h, d, bevel), { at: [(R() - .5) * .03, y, (R() - .5) * .03 + z], rot: [0, (R() - .5) * .03, 0] }), 'stone', { tint: t });
        stack(1, .4, .9, -.04, .035); stack(.92, .1, .82, .36, .04);
        if (l < 2) for (let k = 0; k < 6; k++) stack(k % 2 ? .82 : .85, .42, k % 2 ? .74 : .77, .46 + k * .42, .032); else stack(.84, 2.52, .76, .46);
        if (l < 2) stack(.9, .08, .82, 2.98, .02); stack(1.04, .16, .94, 3.06, .05); stack(.8, .12, .72, 3.22, .04);
        // one pier keeps its stone ball; the other's has rolled to its foot
        const ball = l === 2 ? [[.2, 0], [.13, .12], [.27, .35], [0, .62]] : [[.24, 0], [.24, .05], [.11, .1], [.13, .17], [.25, .27], [.29, .42], [.25, .57], [.13, .68], [0, .71]];
        o.add(put(lathe(ball.map(([r, y]) => e < 0 ? [r, y] : [min(r, .24 - y), min(y, .14)]).filter(([r], k, a) => e < 0 || k < 4 || r >= 0).slice(0, e < 0 ? 9 : 3).concat(e < 0 ? [] : [[0, .13]]), [12, 8, 5][l]), { at: [0, 3.34, 0] }), 'stone', { tint: t });
        if (e > 0 && l < 2) s.add(put(fromThree(new THREE.IcosahedronGeometry(.28, l ? 0 : 1)), { at: [2.72, .22, .62] }), 'stone', { tint: t });
        s.join(o, { at: [e * 2.5, 0, 0], rot: [0, 0, e * -.012] });
      }
      // the arch: two bands with rings between them, spikes along its back; it has settled to one side
      const bend = (x, y, z) => [x + .05 * (y - 3) * .5, y - .07 * sin((x + 2.1) / 4.2 * PI) * (x > 0 ? 1.2 : .6), z + .06 * sin(x * 1.3 + 1) * smooth(3, 4.4, y)], put1 = m => s.add(warp(m, bend, 80), 'iron', { tint: q });
      const at = (k, up) => { const a = k * PI; return [-cos(a) * (2.06 + up), 3.05 + sin(a) * (1.32 + up), 0]; }, N = [9, 6, 4][l], seg = l ? 3 : 4;
      for (const up of [0, .34]) for (const e of [0, 1]) put1(tube(Array.from({ length: N + 1 }, (_, k) => { const f = lerp(up ? .06 : 0, up ? .449 : .466, k / N); return [...at(e ? 1 - f : f, up), l === 2 ? .045 : .032]; }), seg, { cap: false }));
      const rings = l === 2 ? 0 : 13; for (let k = 0; k < rings; k++) { if (abs(k - 6) < 2 || k === 9) continue; const [x, y] = at((k + 1) / (rings + 1), .17), n = l ? 5 : 8; put1(tube(Array.from({ length: n + 1 }, (_, j) => [x + sin(j / n * TAU) * .135, y + cos(j / n * TAU) * .135, 0, .014]), 3, { cap: false })); }
      for (let k = 0; k < [15, 15, 7][l]; k++) { const n = [15, 15, 7][l], f = (k + .5) / n; if (abs(f - .5) < .12 || k === 12) continue; const a = at(lerp(.07, .93, f), .34), b = at(lerp(.07, .93, f), .6); put1(bar(l ? [[...a, .02 + .02 * (l - 1)], [...b, 0]] : [[...a, .014], [lerp(a[0], b[0], .4), lerp(a[1], b[1], .4), 0, .034], [...b, 0]], seg)); }
      // at its crown a laurel wreath, and in the wreath an hourglass
      const c = [.03, 4.72, 0], leaf = (a, r, tilt, size) => { const x = c[0] + sin(a) * r, y = c[1] - cos(a) * r, g = a + (a > 0 ? 1 : -1) * tilt, d = [cos(g) * (a > 0 ? 1 : 1), sin(g)], dir = a > 0 ? [cos(a + tilt - .2), sin(a + tilt - .2)] : [-cos(-a + tilt - .2), sin(-a + tilt - .2)], n = [-dir[1], dir[0]], P = (u, v, z) => [x + dir[0] * u + n[0] * v, y + dir[1] * u + n[1] * v, z], m = { p: [], n: [], uv: [], i: [] }, w = size * .3; for (const z of [1, -1]) { const p = [P(0, 0, 0), P(size * .45, -w, 0), P(size, 0, .01 * z), P(size * .45, w, 0), P(size * .45, 0, .03 * z)]; for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) face(m, z > 0 ? [p[i], p[j], p[4]] : [p[j], p[i], p[4]]); } return m; };
      put1(tube(Array.from({ length: [15, 9, 7][l] }, (_, k) => { const a = lerp(-2.75, 2.75, k / ([15, 9, 7][l] - 1)); return [c[0] + sin(a) * .4, c[1] - cos(a) * .4, 0, l === 2 ? .06 : .018]; }), 3, { cap: false }));
      if (l < 2) for (let k = 0; k < [13, 7][l]; k++) for (const e of [-1, 1]) for (const side of [-.12, .75]) { const a = e * (.18 + k * 2.6 / [13, 7][l]); s.add(warp(leaf(a, side < 0 ? .385 : .415, side, [.17, .27][l]), bend, 30), 'iron', { tint: paint('iron', (x, y, z) => mix(rgb(58, 62, 52), RUST, .7 * smooth(-.1, .5, noise(x * 5, y * 5, 2, 4)))) }); }
      const glass = [[.15, -.25], [.15, -.215], [.115, -.2], [.12, -.12], [.022, 0], [.12, .12], [.115, .2], [.15, .215], [.15, .25]]; put1(put(clean(lathe(l === 2 ? [[.15, -.25], [.02, 0], [.15, .25]] : [[0, -.25], ...glass, [0, .25]], [9, 6, 4][l], { hard: 50 })), { at: c }));
      if (!l) for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + .3; put1(bar([[c[0] + sin(a) * .135, c[1] - .22, cos(a) * .135, .01], [c[0] + sin(a) * .135, c[1] + .22, cos(a) * .135, .01]], 3)); }
      if (l < 2) for (const e of [-1, 1]) for (const y of [1, 2.5]) s.add(put(box(.16, .07, .09), { at: [e * 2.03, y, .1] }), 'iron', { tint: q });   // where the leaves of the gate hung
      return s.shade({ reach: 1.5 });
    });
  }
};

// A war stone: a pale slab, its head a shallow curve, chipped and worn. fallen: on its back, snapped in two, half taken by the ground.
function slab(seed, fallen, count) {
  const thinned = o => lighter(o, count - 148, { hard: 38, c: .16 });
  const R = rng(seed), bites = []; for (let k = 0; k < 6; k++) { const side = R() < .5 ? -1 : 1, y = .16 + R() * .74; bites.push(S.move(S.box([.05 + R() * .03, .04 + R() * .04, .05]), [side * (.292 + R() * .02), y, (R() < .4 ? -1 : 1) * (.075 + R() * .02)], R() * 3, R() * 3, R() * 3)); }
  bites.push(S.move(S.box([.09, .06, .2]), [.27, .97, 0], .2, .3, .55 + R() * .3), S.move(S.box([.1, .05, .06]), [-.1, 1, .07], .1, .5, .1));
  const form = S.both(S.box([.25, .53, .065], [0, .43, 0], .008), (x, y) => hypot(x, y - .32) - .63);
  const rough = S.rough(S.cut(form, ...bites), .006, .12, seed, 2), t = stone({ seed, foot: .24, moss: .8, lichen: .5, streak: .8 });
  const f = (x, y, z) => rough(x, y, z > 0 ? z - relief(x, y, seed) : z);
  const badge = laurel(.098, (x, y, z, ...n) => mul(t(x, y + .7, z, ...n), .92), { seed });
  // the hollows hold dirt, what stands out is rubbed bright; the wreath lies in a stain
  const grime = (x, y, z, nx, ny, nz) => { const c = t(x, y, z, nx, ny, nz); if (nz < .3 || y < .1) return c; const h = relief(x, y, seed), r = hypot(x, y - .7); return mul(c, r < ROUND + .003 ? .42 : h < -.002 ? .3 : 1.04); };
  const s = new Shape(), lo = [-.3, fallen ? -.13 : -.1, -.1], hi = [.3, 1.02, .11];
  if (!fallen) return thinned(lighter(s.add(carve(f, lo, hi, .0062), 'stone', { tint: grime }).shade({ rays: 24 }), 6000, { error: .004 })).join(badge, { at: [0, .7, .053] });
  const crack = (x, z) => .565 + x * .22 + .03 * noise(x * 9, z * 9, 1, seed) + .012 * noise(x * 31, z * 31, 1, seed);
  for (const [side, at, rot] of HALVES) {
    const m = carve((x, y, z) => max(f(x, y, z), side * (crack(x, z) - y) + .004), lo, hi, .0062), M = new Shape().add(m, 'stone', { tint: grime }), g = M.groups.get('stone');
    // (moss creeps in from the crack and the low side)
    for (let v = 0; v < g.p.length / 3; v++) { const k = .85 * smooth(.1, 0, abs(g.p[v * 3 + 1] - crack(g.p[v * 3], 0)) + .05 * noise(g.p[v * 3] * 12, g.p[v * 3 + 1] * 12, 0, 5)), q = DIRT(); for (let j = 0; j < 3; j++) g.c[v * 4 + j] = lerp(g.c[v * 4 + j], q[j], k); }
    s.join(M, { at, rot });
  }
  const [, at, rot] = HALVES[1]; return thinned(lighter(s.shade({ rays: 24 }), 7000, { error: .004 })).join(new Shape().join(badge, { at: [0, .7, .053] }), { at, rot });
}
const DIRT = paint('stone', mix(DAMP, MOSS, .4)), HALVES = [[-1, [0, .075, .475], [-PI / 2 - .035, 0, .03]], [1, [.02, .05, .455], [-PI / 2 + .06, .03, -.05]]];
// The same stone from further off, laid by hand: an outline, and its carving as flat stains just before the face.
function slabFar(level, seed, fallen = false) {
  const s = new Shape(), t = stone({ seed, foot: .24, moss: .8, lichen: .3, streak: .5 }), arc = level === 1 ? 6 : 4, foot = fallen ? -.1 : -.08, p = [[-.25, foot], [.25, foot]], dark = mark => (...a) => mul(t(...a), mark);
  if (level === 1) p.push([.25, .2]); p.push([.25, .8], [.2, .897]);
  for (let k = arc - 1; k >= 0; k--) { const x = -.25 + .45 * k / (arc - 1); p.push([x, .32 + (.63 ** 2 - x * x) ** .5]); } if (level === 1) p.push([-.25, .2]);
  const o = [], add = (poly, sink, tint) => { if (poly.length > 2) o.push([poly, sink, tint]); };
  const quad = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (const [y, w] of level === 1 ? LINES : LINES.filter((_, k) => k % 2 < 1 && k < 4)) add(quad(-w / 2, y - (level === 1 ? .009 : .013), w / 2, y + (level === 1 ? .009 : .013)), .067, dark(level === 1 ? .32 : .46));
  const disc = (r, n, z, k) => add(Array.from({ length: n }, (_, j) => [sin(j / n * TAU + .3) * r, .7 - cos(j / n * TAU + .3) * r]), z, dark(k));
  if (level === 1) { disc(ROUND, 11, .067, .46); disc(.105, 9, .069, .78); disc(.068, 7, .071, .5); } else disc(.13, 6, .067, .66);
  const lay = (cut, place) => {
    s.add(clean(extrude(cut(p), .13)), 'stone', { ...place, tint: (x, y, z, nx, ny, nz) => fallen ? mul(t(x, .6, z, nx, ny, nz), .82) : t(x, y, z, nx, ny, nz) });
    for (const [poly, z, tint] of o) { const q = cut(poly); if (q.length > 2) s.add(face({ p: [], n: [], uv: [], i: [] }, q.map(v => [v[0], v[1], z])), 'stone', { ...place, tint }); }
  };
  if (fallen) for (const [side, at, rot] of HALVES) lay(q => clip(q, side * -.22, side, side * .565 + .008), { at, rot }); else lay(q => q, {});
  return s.shade({ rays: 32 });
}

/* ---------------------------------------------------------------- the mausoleum */
// A broken lump, half sizes r, thinned hard: what a wall is made of where its face has gone. more: a field it is cut by.
const lump = (r, seed, count, more) => { const f = S.rough(more ? S.both(S.box(r, [0, 0, 0], min(...r) * .12), more) : S.box(r, [0, 0, 0], min(...r) * .12), min(...r) * .3, max(...r) * .7, seed), e = r.map(v => v * 1.45); return normals(thin(carve(f, e.map(v => -v), e, max(...r) / 11), count, .3), 34); };
// A profile [[out, y], ...] (foot to top) run round a rectangle, mitred at its corners. n: pieces a side. skip(x, z): leaves a piece out.
function mould(profile, hx, hz, { cz = 0, n = 1, skip = null } = {}) {
  const m = { p: [], n: [], uv: [], i: [] }, C = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let e = 0; e < 4; e++) for (let j = 0; j < n; j++) {
    const P = (f, [o, y]) => { const a = C[e], b = C[(e + 1) % 4]; return [lerp(a[0], b[0], f) * hx + lerp(a[0], b[0], f) * (e % 2 ? 1 : 0) * o + (e % 2 ? 0 : a[0] * o), y, cz + lerp(a[1], b[1], f) * hz + (e % 2 ? a[1] * o : lerp(a[1], b[1], f) * o)]; };
    const f = j / n, g = (j + 1) / n, mid = P((f + g) / 2, profile[0]); if (skip && skip(mid[0], mid[2])) continue;
    for (let k = 1; k < profile.length; k++) face(m, [P(f, profile[k - 1]), P(g, profile[k - 1]), P(g, profile[k]), P(f, profile[k])]);
    if (skip) for (const [h, s] of [[f, -1], [g, 1]]) { const q = P(h + s / n / 2, profile[0]); if (h > 0 && h < 1 && skip(q[0], q[2])) { for (let k = 1; k < profile.length; k++) { const [a, b] = [profile[k - 1], profile[k]], q = [P(h, [-.3, a[1]]), P(h, a), P(h, b), P(h, [-.3, b[1]])]; if (b[1] > a[1]) face(m, s > 0 ? q : q.reverse()); } } }
  }
  return m;
}
// Upright faces over an outline [[x, z], ...] (clockwise from above), with rings at the heights ys: the rings next to the ends
// take the dark of the corner, so that the middle stays light.
function upright(poly, ys, lean = () => 0) { const m = { p: [], n: [], uv: [], i: [] }; for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length]; for (let j = 1; j < ys.length; j++) face(m, [[b, j - 1], [a, j - 1], [a, j], [b, j]].map(([p, q]) => [p[0] + lean(ys[q]), ys[q], p[1]])); } return m; }
const square = (x, z, w, d = w, c = 0) => (c ? [[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] : [[-w, -d], [w, -d], [w, d], [-w, d]]).map(v => [v[0] + x, v[1] + z]);
// A wall of squared blocks from a to b ([x, z]; its face to the left of the way) between y0 and y1, leaning back by `batter`
// a metre (ends: which of its two ends meet another such wall). Every block sits a little in or out and has a shade of its own. leave(u, y): no stone here.
function ashlar(s, a, b, y0, y1, courses, len, R, tint, { batter = 0, ends = [1, 1], gap = .022, deep = .035, leave = null } = {}) {
  const L = hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], out = [-d[1], d[0]].map(v => -v), h = (y1 - y0) / courses;
  const P = (u, y, o) => { const b = batter * (y - y0), k = o - b; u += b * (ends[0] * (1 - u / L) - ends[1] * u / L); return [a[0] + d[0] * u + out[0] * k, y, a[1] + d[1] * u + out[1] * k]; };
  for (let c = 0; c < courses; c++) {
    let u = 0; const cuts = [0]; u = len * (c % 2 ? .5 : 1) * (.85 + R() * .3); while (u < L - len * .45) { cuts.push(u); u += len * (.8 + R() * .4); } cuts.push(L);
    for (let k = 1; k < cuts.length; k++) {
      const u0 = cuts[k - 1], u1 = cuts[k], v0 = y0 + c * h, v1 = v0 + h, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, m = { p: [], n: [], uv: [], i: [] }, lost = leave && leave(um, vm);
      const o = lost ? -.3 : deep + (R() - .5) * .025, g = lost ? .02 : gap, tilt = (R() - .5) * .012, core = lost === 2, q = [P(u1 - g, v0 + g, o - tilt), P(u0 + g, v0 + g, o + tilt), P(u0 + g, v1 - g, o + tilt), P(u1 - g, v1 - g, o - tilt)], e = [P(u1, v0, 0), P(u0, v0, 0), P(u0, v1, 0), P(u1, v1, 0)];
      if (R() < .22 && !lost) { const j = floor(R() * 4), r = .09 + R() * .12; q[j] = q[j].map((v, n) => v + (q[(j + 2) % 4][n] - v) * r); }
      if (core) { R(); R(); continue; }
      face(m, q); for (let j = 0; j < 4; j++) face(m, [e[j], e[(j + 1) % 4], q[(j + 1) % 4], q[j]]);
      const shade = .8 + R() * .34, warm = (R() - .5) * .07; s.add(m, 'stone', { tint: (...v) => { const t = tint(...v); return lost ? mul(t, .12) : [t[0] * shade * (1 + warm), t[1] * shade, t[2] * shade * (1 - warm)]; } });
    }
  }
}
const urnProfile = [[.2, 0], [.2, .06], [.07, .13], [.2, .33], [.26, .5], [.23, .63], [.12, .72], [.19, .79], [.16, .85], [.06, .93], [0, 1.02]];
function urn(level, at, size, tint, R, rot = [0, 0, 0]) { const p = level === 2 ? [[.2, 0], [.08, .15], [.26, .5], [.13, .78], [0, 1]] : level === 1 ? [[.2, 0], [.08, .14], [.26, .5], [.12, .72], [.19, .8], [0, 1]] : urnProfile; return [put(lathe(p.map(v => v.map(q => q * size)), [10, 6, 4][level]), { at, rot }), 'stone', { tint }]; }

// Five courses of plinth leaning inward, pilasters under a heavy cornice, a stepped roof with an urn on it. One corner has
// split from cornice to foot and shed its stones; dead roots hold the wall on the other side.
function tomb(l) {
  const s = new Shape(), R = rng(31), cz = -.35, base = stone({ seed: 31, foot: 1.1, size: 3, moss: .45, streak: .75, lichen: .5 }), corner = [3.4, 3.05];
  // what the rain does: black tongues under every ledge, and a pale lip where it runs off
  const t = (x, y, z, nx, ny, nz) => { const c = base(x, y, z, nx, ny, nz), u = (x + z) * 2.3, run = smooth(-.15, .55, noise(u * 1.7, 3, y * .12, 7)) * (smooth(3.1, 4.95, y) * (y < 5.1 ? 1 : 0) + .8 * smooth(.2, 1.1, y) * (y < 1.2 ? 1 : 0)) * (1 - abs(ny)); return mul(c, 1 - .62 * run); };
  const add = (m, o = {}, layer = 'stone') => s.add(m, layer, { tint: t, ...o }), B = (w, h, d, x, y, z, bevel = 0, o = {}) => add(put(box(w, h, d, l ? 0 : bevel), { at: [x, y, z] }), o);
  const near = (x, z, r) => hypot(x - corner[0], z - corner[1]) < r, X = 3.28, Z = 3.42, front = cz + Z, back = cz - Z;            // the body's half sizes
  // the plinth, open in front where the steps go up
  const px = 3.95, pz = 3.98, f = cz + pz, sx = 1.75, walls = [[[-sx, f], [-px, f], [0, 1]], [[px, f], [sx, f], [1, 0]], [[-px, f], [-px, cz - pz], [1, 1]], [[-px, cz - pz], [px, cz - pz], [1, 1]], [[px, cz - pz], [px, f], [1, 1]]];
  const batter = .28, deck = 1.12;
  if (!l) for (const [a, b, ends] of walls) ashlar(s, a, b, 0, deck, 3, 1.25, R, t, { batter, ends, gap: .03, deep: .05 });
  else for (const [a, b, ends] of walls) { const L = hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], o = [d[1], -d[0]], P = (q, y, e) => { const k = .04 - batter * y; return [q[0] + o[0] * k + d[0] * e * (.04 * -1 + batter * y), y, q[1] + o[1] * k + d[1] * e * (-.04 + batter * y)]; }, m = face({ p: [], n: [], uv: [], i: [] }, [P(b, -.02, -ends[1]), P(a, -.02, ends[0]), P(a, deck, ends[0]), P(b, deck, -ends[1])]); add(l === 1 ? split(m, 2.2) : m); }
  add(mould([[.02, deck - .02], [.08, deck + .02], [.08, deck + .12], [0, deck + .17], [-.55, deck + .17]], px - batter * deck, pz - batter * deck, { cz, n: l ? 1 : 3, skip: (x, z) => z > f - .6 && abs(x) < 1.4 }));
  // steps between two cheeks
  const floorY = deck + .1; for (let k = 0; k < (l === 2 ? 2 : 5); k++) { const n = l === 2 ? 2 : 5, h = floorY * (k + 1) / n, d = 1.25 / n; B(2.7, h + .02, d + .1, (R() - .5) * .04, -.02, 4.4 - (k + .5) * d, .025); }
  for (const e of [-1, 1]) { B(.42, deck + .14, 1.05, e * 1.54, -.02, 3.62, .04); if (l < 2) s.add(...urn(l, [e * 1.54, deck + .1, 3.72], e > 0 ? .62 : .66, t, R)); }
  // walls
  const y0 = deck + .12, y1 = 5.02, dw = .92, dh = y0 + 2.95, W = [[[-X, front], [-X, back], 0], [[-X, back], [X, back], 0], [[X, back], [X, front], 1], [[-1.02, front], [-X, front], 0], [[X, front], [1.02, front], 2]];
  if (!l) {
    for (const [a, b, k] of W) { const L = hypot(b[0] - a[0], b[1] - a[1]); ashlar(s, a, b, y0, y1, 6, 1.35, R, t, { leave: k ? (u, y) => { const q = k === 1 ? L - u : u; return q < 1.1 && y > 4.3 ? 2 : q > 1 && q < 1.5 && y > 3.6 && y < 4.2; } : null }); }
    ashlar(s, [1.02, front], [-1.02, front], dh + .3, y1, 1, 1.1, R, t);
  } else { for (const [a, b] of W) { const m = face({ p: [], n: [], uv: [], i: [] }, [[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]]); add(split(m, l === 1 ? 2 : 3.4)); } add(face({ p: [], n: [], uv: [], i: [] }, [[-1.02, dh, front], [1.02, dh, front], [1.02, y1, front], [-1.02, y1, front]])); }
  // pilasters: foot, shaft, two slabs for a head
  const P = [[-X, front], [X, front], [-X, back], [X, back], [-1.62, front], [1.62, front], ...(l === 2 ? [] : [[-X, cz - .05], [X, cz - .05], [0, back]])];
  P.forEach(([x, z], k) => {
    const w = k < 4 ? .78 : .56, cut = k === 1 && l < 2, g = l === 2 ? [[0, 1, y0, y1]] : [[.16, 1, y0, y0 + .3], [0, 1, y0 + .3, cut ? 3.9 : y1 - .34], ...(cut ? [] : [[.1, 1, y1 - .34, y1 - .2], [.2, 1, y1 - .2, y1]])];
    for (const [o, , a, b] of g) {
      if (o) { add(put(box(w + o, b - a, w + o), { at: [x, a, z] })); continue; }
      const m = upright(square(x, z, w / 2, w / 2, l ? 0 : .05), l === 2 ? [a, a + .5, b - .5, b] : [a, a + .22, b - .22, b]); add(l ? m : warp(m, (u, v, q) => [u + .03 * noise(u * 4, v * .6, q * 4, k), v, q + .03 * noise(u * 4, v * .6, q * 4, k + 9)], 30));
    }
  });
  // the entablature: two bands, a row of teeth, the cornice; its broken corner shows the rubble core
  const gone = l === 2 ? null : (x, z) => near(x, z, 1.35), ent = l === 2 ? [[.1, y1 - .02], [.16, y1 + .5], [.55, y1 + .72], [.55, y1 + .95], [-.3, y1 + 1]] : [[.02, y1 - .02], [.12, y1], [.12, y1 + .2], [.16, y1 + .22], [.16, y1 + .44], [.24, y1 + .5], [.3, y1 + .62], [.52, y1 + .7], [.52, y1 + .84], [.6, y1 + .9], [.6, y1 + .97], [-.3, y1 + 1.06]];
  add(warp(mould(ent, X + .1, Z + .1, { cz, n: [7, 6, 1][l], skip: gone }), (x, y, z) => [x + .03 * noise(x, y * 2, z, 5), y - .06 * smooth(4, 0, hypot(x - corner[0], z - corner[1])) + (l ? 0 : .02 * noise(x * 2, y * 2, z * 2, 6)), z + .03 * noise(x, y * 2, z, 8)], 35));
  if (l < 2) for (let c = 0; c < 6; c++) {
    const y = 4.12 + c * .33, back = [.12, .2, .36, .3, .42, .56][c], Q = rng(300 + c), n = c > 2 ? 3 : 2;
    for (let k = -n + 1; k < n; k++) {                                              // k: 0 is the corner itself, the others go back along its two sides
      const L = .78, u = abs(k) * .7 + (abs(k) ? .1 * (c % 2) : 0), d = back * (abs(k) ? max(.1, 1 - abs(k) * .45) : 1) + Q() * .09, m = put(split(box(L + .04, .35, L, 0), l ? 9 : .45), { rot: [(Q() - .5) * .07, (Q() - .5) * .16, (Q() - .5) * .07], at: [X - L / 2 - (k > 0 ? u : d), y, front - L / 2 - (k < 0 ? u : d)] });
      add(l ? m : warp(m, (x, v, z) => [x + .07 * noise(x * 3, v * 5, z * 3, 40 + c), v + .025 * noise(x * 4, v * 4, z * 4, 50 + k), z + .07 * noise(x * 3, v * 5, z * 3, 60 + c)], 28), { tint: (...a) => mul(t(...a), .6 + Q() * .02 + .16 * ((c * 5 + k * 3 + 12) % 4) / 3) });
    }
  }
  if (!l) for (let e = 0; e < 4; e++) for (let k = 0; k < 15; k++) { const h = (e % 2 ? X : Z) + .1, u = -h + .2 + k * (2 * h - .4) / 14, o = (e % 2 ? Z : X) + .32, x = [o, u, -o, u][e], z = cz + [u, -o, u, o][e]; if (e === 1 && k % 2 || near(x, z, 1.5) || R() < .07) continue; add(put(box(e % 2 ? .2 : .18, .15, e % 2 ? .18 : .2), { at: [x, y1 + .46, z] })); }
  // the roof goes up in steps
  const y2 = y1 + 1.02; for (let k = 0; k < (l === 2 ? 3 : 5); k++) { const n = l === 2 ? 3 : 5, h = 1.36 / n, q = (k + (l === 2 ? .35 : 0)) * .56 * 5 / n; const w = 3.35 - q, d = 3.45 - q, y = y2 - .04 + k * h; if (l) { add(mould([[0, y], [0, y + h], [k === n - 1 ? -w : -.7, y + h]], w, d, { cz })); continue; }
    add(warp(mould([[0, y], [0, y + h - .035], [-.035, y + h], [k === n - 1 ? -w : -.75, y + h + .01]], w, d, { cz, n: k < 3 ? 5 : 2 }), (x, v, z) => { const c = smooth(1.7, .4, hypot(x - 3.1, z - 2.8) / (1 + k * .1)); return [x - c * .5 + .04 * noise(x * 2, k, z * 2, 1), v - c * .3 + .03 * noise(x, v * 3, z, k), z - c * .5 + .04 * noise(x * 2, k, z * 2, 2)]; }, 35)); }
  B(1.05, .3, 1.05, 0, y2 + 1.3, cz, .04); s.add(...urn(l, [0, y2 + 1.58, cz], .86, t, R));
  if (l < 2) for (const [x, z] of [[-3.3, front], [-3.3, back], [3.3, back]]) s.add(...urn(l, [x, y2 - .05, z * .96], .8, t, R, [0, 0, (R() - .5) * .06]));
  B(2.05, .07, .55, 0, floorY - .03, front + .02, .015);
  // the door: a leaning frame, a hood, two leaves of bronze and nothing but black behind them
  const black = { tint: BLACK }, q0 = (pts, o) => { const m = face({ p: [], n: [], uv: [], i: [] }, pts); s.add(face(m, [...pts].reverse()), 'cloth', o); }, dz = front - .75;
  q0([[-dw - .1, floorY, dz], [dw + .1, floorY, dz], [dw + .1, dh + .1, dz], [-dw - .1, dh + .1, dz]], black);
  for (const e of [-1, 1]) q0([[e * dw, floorY, e > 0 ? front : dz], [e * dw, floorY, e > 0 ? dz : front], [e * dw, dh, e > 0 ? dz : front], [e * dw, dh, e > 0 ? front : dz]], black); q0([[-dw, dh, dz], [dw, dh, dz], [dw, dh, front], [-dw, dh, front]], black); q0([[-dw, floorY + .02, front], [dw, floorY + .02, front], [dw, floorY + .02, dz], [-dw, floorY + .02, dz]], black);
  for (const e of [-1, 1]) add(upright(square(e * (dw + .1), front + .02, .15, .17, l ? 0 : .03), [floorY, floorY + .2, dh - .25, dh + .02], y => -e * .05 * (y - floorY) / 2.95));
  B(2.5, .3, .42, 0, dh, front + .04, .035); if (l < 2) { add(mould([[0, dh + .3], [.1, dh + .36], [.24, dh + .4], [.24, dh + .5], [0, dh + .56], [-.2, dh + .56]], 1.2, .24, { cz: front + .04 })); }
  const bronze = paint('iron', (x, y, z, nx, ny, nz) => { let c = mix(rgb(58, 52, 40), rgb(74, 100, 86), .85 * smooth(-.25, .4, fbm(x * 3, y * 1.2, z * 3, 5) + .25 * noise(x * 14, y * .7, 1, 6))); return mix(c, rgb(120, 104, 70), .3 * smooth(.3, .6, noise(x * 9, y * 9, z * 9, 7))); }, .05);
  for (const [e, a] of [[-1, .05], [1, .8]]) {
    const o = new Shape(), w = dw - .03, h = dh - floorY - .06; o.add(put(box(w, h, .06), { at: [w / 2, 0, 0] }), 'iron', { tint: bronze });
    if (l < 2) for (const [x, W2] of [[.06, .12], [w - .06, .12]]) o.add(put(box(W2, h, .1), { at: [x, 0, 0] }), 'iron', { tint: bronze });
    // bosses one above another, and a ring to pull it by
    if (!l) for (let k = 0; k < 4; k++) o.add(put(lathe([[.24, 0], [.23, .04], [.15, .012], [.06, .04], [0, .07]], 9), { at: [w / 2, .42 + k * .68, .03], rot: [PI / 2, 0, 0] }), 'iron', { tint: bronze });
    else if (l === 1) for (let k = 0; k < 4; k++) o.add(put(clean(lathe([[.24, .02], [0, .06]], 6)), { at: [w / 2, .42 + k * .68, .02], rot: [PI / 2, 0, 0] }), 'iron', { tint: bronze });
    if (!l) o.add(tube(Array.from({ length: 9 }, (_, k) => [w - .14 + sin(k / 8 * TAU) * .09, 1.32 + cos(k / 8 * TAU) * .09, .085, .013]), 4, { cap: false }), 'iron', { tint: bronze });
    s.join(o, e < 0 ? { at: [-dw + .02, floorY + .03, front - .16], rot: [0, a, 0] } : { at: [dw - .02, floorY + .03, front - .16], rot: [0, -a, 0], scale: [-1, 1, 1] });
  }
  // a tablet over the door, its lines worn blank; a barred eye in each side wall
  if (l < 2) { B(1.5, .42, .06, 0, dh + .62, front + .045, .015); for (const [y, w] of [[.3, 1.1], [.2, .8], [.1, 1]]) s.add(put(box(w, .035, .01), { at: [0, dh + .62 + y - .01, front + .075] }), 'stone', { tint: (...a) => mul(t(...a), .42) }); }
  if (l < 2) for (const e of [-1, 1]) for (const z of [cz - 1.7, ...(e < 0 ? [cz + 1.62] : [])]) {
    const n = l ? 7 : 12; s.add(put(lathe([[.52, 0], [.5, .1], [.42, .13], [.33, .09], [.33, .03]].slice(l ? 1 : 0), n), { at: [e * (X + .02), 3.75, z], rot: [0, 0, -e * PI / 2] }), 'stone', { tint: t }); s.add(put(lathe([[.4, .06], [0, .061]], n), { at: [e * (X + .02), 3.75, z], rot: [0, 0, -e * PI / 2] }), 'cloth', black);
    if (!l) for (const u of [-.17, 0, .17]) s.add(bar([[e * (X + .1), 3.75 - (.115 - u * u) ** .5, z + u, .018], [e * (X + .1), 3.75 + (.115 - u * u) ** .5, z + u, .018]]), 'iron', { tint: iron({ foot: 0 }) });
  }
  if (l < 2) {
    // the split: a black seam from the broken cornice down to the plinth, on both faces of the corner
    const seam = (side) => { const pts = []; let u = .75; for (let k = 0; k <= 9; k++) { pts.push([u, lerp(4.75, .5, k / 9), .075 * (1 - (k / 9) ** 1.6) + .012]); u += (R() - .45) * .3; } const m = { p: [], n: [], uv: [], i: [] }, Q = ([u, y, w], e) => { const o = y > y0 ? .062 : .1 + .28 * (deck - min(deck, y)) + (px - X - batter * deck), v = u + w * e * (.7 + R() * .6); return side ? [X + o, y, front - v] : [X - v, y, front + o]; }; for (let k = 1; k < pts.length; k++) { const c = [Q(pts[k - 1], -1), Q(pts[k - 1], 1), Q(pts[k], 1), Q(pts[k], -1)]; face(m, side ? c : c.reverse()); } s.add(m, 'cloth', black); };
    if (!l) { seam(true); seam(false); }
    // what fell lies where it fell
    for (const [x, z, r, k] of l ? [[4, 3.6, .34, 0], [3.5, 4.15, .28, 1]] : [[4.02, 3.55, .34, 0], [3.45, 4.12, .3, 1], [4.05, 2.7, .22, 2], [2.75, 4.2, .2, 3], [3.9, 4.15, .17, 4], [4.2, 3.05, .13, 5]]) add(lump([r, r * .62, r * .8], 20 + k, l ? 24 : 60), { rot: [.1, k * 1.9, .1], at: [x, r * .5, z] });
    if (!l) add(warp(split(extrude([[-.35, 0], [.12, 0], [.12, .2], [.24, .28], [.3, .4], [.52, .48], [.52, .62], [.6, .68], [.6, .75], [-.35, .84]].map(v => v.map(q => q * .85)), .95), .5), (x, y, z) => [x + .05 * noise(x * 4, y * 4, z * 4, 2), y + .05 * noise(x * 4, y * 4, z * 4, 3), z * (1 + .25 * noise(x * 3, y * 3, 0, 4))], 30), { at: [3.05, .3, 4.02], rot: [0, .55, -1.2] });
  }
  // dead ivy: roots as thick as an arm climb the west wall out of the ground and finger out under the cornice
  if (l < 2) {
    const Q = rng(77), bark = paint('bark', (x, y, z) => mix(rgb(96, 86, 72), rgb(52, 46, 40), .5 + .6 * noise(x * 4, y * 2, z * 4, 3))), wall = y => y < deck ? -px + batter * y - .06 : y < deck + .2 ? -px + batter * deck - .1 : y > y1 - .05 ? -X - .28 - .4 * smooth(y1, y1 + .6, y) : -X - .06;
    const grow = (y, z, r, a, len, deep) => {
      const pts = [], st = l ? .8 : .5; let n = 0;
      while (n < len && r > .007 && y < y1 + .5) {
        pts.push([wall(y) - r * .35, y, z, r]); a += (Q() - .5) * .8 - a * .14; y += cos(a) * st; z = min(cz + 3.3, max(cz - 3.4, z + sin(a) * st)); r *= l ? .8 : .875; n += st;
        if (deep < 2 && r > .014 && Q() < (l ? .26 : .36) - deep * .16) grow(y, z, r * .66, a + (Q() < .5 ? -1 : 1) * (.55 + Q() * .6), len * .5, deep + 1);
      }
      if (pts.length > 1) { pts[pts.length - 1][3] = .004; s.add(bar(pts, !deep && !l ? 4 : 3), 'bark', { tint: bark }); }
    };
    for (const [z, r, a] of [[-2.7, .12, .2], [-2.2, .08, -.3], [-.5, .15, .1], [.25, .07, .5], [1.9, .1, -.35]].slice(0, l ? 4 : 5)) grow(-.06, cz + z, r, a, 6.6, 0);
  }
  return s.shade({ reach: 3.2, dark: .24, rays: l ? 48 : 40 });
}

// A plain square bar from a to b (no ends): rungs, far-off boards.
const rung = (a, b, w) => bar([[...a, w * .7], [...b, w * .7]], 4);
// An open grave: the plain cannot have holes, so clay is thrown up round a floor of darkness, and its inner wall falls
// from lit earth to black within a hand's breadth. more(shape, level, rnd): what lies on it.
function hole(seed, hx, hz, crest, counts, more) {
  const s = new Shape(), per = 2 * (hx + hz), nu = round(per * (hz > 3 ? 7 : 14)), t = earth({ seed }), ix = hx - .36, iz = hz - .36;
  const at = (u, v) => {
    const q = u * 4, side = floor(q) % 4, w = q - floor(q), a = [[ix, -iz], [ix, iz], [-ix, iz], [-ix, -iz]][side], b = [[ix, iz], [-ix, iz], [-ix, -iz], [ix, -iz]][side], L = v < .7 ? 1 - v / .7 : 0, turn = lerp(1, -1, w) ** 5;
    let x = lerp(a[0], b[0], w), z = lerp(a[1], b[1], w); const ox = [1, turn, -1, -turn][side], oz = [-turn, 1, turn, -1][side], round4 = 1 - .22 * abs(turn);
    const j = .06 * noise(x * 3, 0, z * 3, seed) + .03 * noise(x * 8, 0, z * 8, seed); x += ox * (L * .36 * round4 + j); z += oz * (L * .36 * round4 + j);
    const top = crest * (1 + .5 * fbm(x * 1.6, 2, z * 1.6, seed + 2) + (hz > 3 ? .22 * sin(z * .7 + ox) : .2 * ox)), y = v < .7 ? top * sin(min(1, (1 - L) * 1.15) * PI / 2) ** 1.3 + .045 * noise(x * 9, 1, z * 9, seed) * sin(v / .7 * PI) : lerp(top, .05, (v - .7) / .3);
    return [x, v === 0 ? -.03 : max(.045, y), z];
  };
  const inn = (x, z, e = .05) => abs(x) < ix + e && abs(z) < iz + e;
  s.add(skin((u, v) => at(1 - u, v), nu, 10), 'earth', { tint: (x, y, z, nx, ny, nz) => mul(t(x, y, z, nx, ny, nz), inn(x, z) ? .015 + .985 * smooth(crest * .4, crest * .95, y) ** 1.6 : 1) });
  const R = rng(seed), clods = []; for (let k = 0; k < (hz > 3 ? 40 : 22); k++) { const u = R(), v = .08 + R() * .6, p = at(u, v); clods.push([p, .03 + R() ** 3 * .1, R() * 6, R() * 6]); }
  return counts.map((n, l) => {
    const o = new Shape(); o.join(lighter(s, n)); o.add(put(box(ix * 2 + .14, .02, iz * 2 + .14), { at: [0, .03, 0] }), 'cloth', { tint: BLACK });
    clods.forEach(([p, r, a, b], k) => { if (k < clods.length * [.6, .2, 0][l]) o.add(clod(r, k), 'earth', { at: p, rot: [a, b, 0], tint: (x, y, z, ...n) => mul(earth({ seed: 3, dark: .3 * (k % 3) })(x, y, z, ...n), inn(x, z, .02) ? .3 : 1) }); });
    more(o, l, rng(seed + 1)); return o.shade({ dark: .4 });
  });
}

await build(parts);
