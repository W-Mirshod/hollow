// The Hollow: the temple architecture of Helion. Columns whole and fallen, walls, steps, the pavilion, the arch, and the
// Wheel round the altar with the stones that rise and sink in its gateways.
//   PLAIN_REALM=helion node scripts/helion/build/temple.mjs [name ...]
//
// The order is Helion's own: a fluted shaft that widens a little on its way up, and a capital that is a sun: a ball held in
// petals (the first order, 9 m), or half risen out of a ring of breaking waves (the second, 13 m). Every maker takes a level
// of detail and is written for all three, since thinning by machine eats flutes and petals first. White stone lives by
// shadow, so joints, reveals and undercuts are real geometry and flat fields are left alone.
import { THREE } from '../../plain/tools.mjs';
import { Shape, box, lathe, tube, face, sheet, rng, noise, fbm, ridged, warp, split, normals, boxUV, put, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const { PI, sin, cos, abs, hypot, max, min, round, floor, atan2, sqrt, tan, asin } = Math, TAU = PI * 2, RAD = PI / 180;
// (a level of .5 is the finest one of something that stands three times in one part: rounded like level 1, but cut as deep)
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[min(floor(l + .5), v.length - 1)];
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const merge = (...list) => { const m = blank(); for (const q of list.flat()) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
// One side of a sheet fn(u, v) -> [x, y, z], seen from where u runs right and v runs up; normals of its own form.
const grid = (fn, nu, nv, { w = 1, h = 1, hard = 60 } = {}) => tidy(normals(sheet(fn, nu, nv, { width: w, height: h, double: false }), hard));
// Without the triangles that have no face (the tips of petals, the middle of a cap).
const tidy = m => { const i = [], P = v => m.p.slice(v * 3, v * 3 + 3); for (let k = 0; k < m.i.length; k += 3) { const [a, b, c] = [P(m.i[k]), P(m.i[k + 1]), P(m.i[k + 2])], u = b.map((v, j) => v - a[j]), w = c.map((v, j) => v - a[j]); if (hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 1e-6) i.push(m.i[k], m.i[k + 1], m.i[k + 2]); } return { ...m, i }; };
// A flat outline (anticlockwise seen from +z, holes clockwise or not) at depth z, looking to +z.
function plate(outline, holes = [], z = 0) {
  const v = l => l.map(p => new THREE.Vector2(p[0], p[1])), c = v(outline), h = holes.map(v); if (THREE.ShapeUtils.isClockWise(c)) c.reverse(); for (const q of h) if (!THREE.ShapeUtils.isClockWise(q)) q.reverse();
  const all = [...c, ...h.flat()], m = blank(); for (const p of all) { m.p.push(p.x, p.y, z); m.n.push(0, 0, 1); m.uv.push(p.x, p.y); }
  for (const t of THREE.ShapeUtils.triangulateShape(c, h)) m.i.push(...t); return m;
}
const ring = (r, n, { a0 = 0, a1 = TAU, x = 0, y = 0, sy = 1 } = {}) => Array.from({ length: a1 - a0 > 6.28 ? n : n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [x + cos(a) * r, y + sin(a) * r * sy]; });

/* ---------------------------------------------------------------- weather */
// Ivory where the rain and the sand keep it clean; below the tide line duller, stained, streaked; salt on every foot.
const IVORY = [1, .97, .9], SALT = [1.15, 1.13, 1.1], STAIN = [.6, .5, .42], DULL = [.84, .8, .74], SHADE = [.62, .6, .57];
const TIDE = 6.5;
const white = ({ base = IVORY, foot = .45, tide = TIDE, seed = 3, size = 1, streak = .5, patch = .2, wet = 0, dust = .5 } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul(base, 1 + fbm(x / 1.7 / size, y / 2.3 / size, z / 1.7 / size, seed) * patch * 2);
  const side = 1 - abs(ny), run = smooth(.1, .6, noise(x * 1.9 / size, y * .16 / size, z * 1.9 / size, seed + 7)) * side;
  c = mix(c, mul(c, [.66, .62, .57]), run * streak);
  if (tide) {
    const d = tide - y + noise(x * .8, 2, z * .8, seed + 4) * .1, line = Math.exp(-(((d - .04) / .13) ** 2)), under = smooth(-.02, .1, d);
    c = mix(c, mul(c, DULL), under * (.8 + .5 * noise(x * 1.3, y * .7, z * 1.3, seed + 5))); c = mix(c, mul(base, STAIN), line * .62);
    c = mix(c, mul(c, [.8, .74, .66]), under * smooth(1.3, 0, d) * smooth(-.1, .5, noise(x * 3, y * .4, z * 3, seed + 6)) * .8);
  }
  if (foot) { const h = foot * (1 + .7 * noise(x * 1.6, 0, z * 1.6, seed + 9)); c = mix(c, mul(c, [.74, .68, .6]), smooth(h * 2.6, h, y) * .75); c = mix(c, SALT, smooth(h, h * .55, y) * .9); }
  if (wet) { const h = y + noise(x * .9, 1, z * .9, seed + 12) * .22; c = mix(c, mul(c, [.3, .28, .27]), smooth(wet * 1.3, wet * .85, h)); c = mix(c, mul(SALT, .9), .55 * smooth(.16, 0, abs(h - wet * 1.32)) * smooth(-.2, .3, noise(x * 3, y * 2, z * 3, seed + 13))); }
  if (ny > .5) c = mix(c, mul(SALT, .95), dust * (ny - .5) * 2 * smooth(-.3, .3, noise(x * 1.7, y, z * 1.7, seed + 11)));
  return c;
};
const salted = (seed = 1, k = 1) => (x, y, z) => mul([1, .985, .955], k * (.98 + .22 * fbm(x * 1.7, y * 2, z * 1.7, seed)));
const fresh = (seed = 1) => (x, y, z) => mul([1.08, 1.06, 1.02], .96 + .2 * noise(x * 4, y * 4, z * 4, seed));       // a broken face: sugar white

/* ---------------------------------------------------------------- hewn blocks */
// Edges and corners knocked off: a point near an edge of the block [w, h, d] (standing on y0) is drawn in where the noise says so.
const chipped = (w, h, d, { y0 = 0, amp = .12, size = .7, seed = 1, at = .12, reach = .22, wave = .008 } = {}) => (x, y, z) => {
  const q = [w / 2 - abs(x), min(y - y0, y0 + h - y), d / 2 - abs(z)].map(v => max(0, v)).sort((a, b) => a - b), e = q[1];
  const n = noise(x / size + seed * 7.3, y / size, z / size, seed), k = smooth(at, at + .5, n) * smooth(reach, 0, e) * amp, c = [0, y0 + h / 2, 0], l = [x / w, (y - c[1]) / h, z / d], s = hypot(...l) || 1;
  const v = noise(x * 1.1, y * 1.1, z * 1.1, seed + 5) * wave;
  return [x - l[0] / s * k * 1.4 + v, y - l[1] / s * k * 1.4, z - l[2] / s * k * 1.4 + v];
};
// A block w x h x d on y = 0 with worn edges. cell: how fine its edges are cut to take the chips (0: a plain bevelled box).
const hewn = (w, h, d, { bevel = .03, cell = .6, seed = 1, amp = .12, hard = 32, ...o } = {}) => { const b = box(w, h, d, bevel); return cell ? warp(split(b, cell), chipped(w, h, d, { amp, seed, ...o }), hard) : b; };
// A chip of stone, twenty faces.
const clod = (r, seed, squash = .7, wild = .5, hard = 20) => { const g = new THREE.IcosahedronGeometry(r, 0), m = blank(); m.p = Array.from(g.attributes.position.array); m.n = Array.from(g.attributes.normal.array); m.uv = new Array(m.p.length / 3 * 2).fill(0); m.i = Array.from({ length: m.p.length / 3 }, (_, k) => k); return boxUV(warp(m, (x, y, z) => { const k = 1 + wild * noise(x / r * 1.3 + seed * 3.1, y / r * 1.3, z / r * 1.3, seed); return [x * k, y * k * squash, z * k]; }, hard)); };
const rubble = (s, list, tint, seed = 1) => { const r = rng(seed); for (const [x, z, k] of list) s.add(clod(k, floor(r() * 99), .6), 'marble', { at: [x, k * .3, z], rot: [r() * .4, r() * 6, r() * .4], tint }); };
// Dead coral that took hold of a foot or a ledge while the city lay under the sea: [x, y, z, size].
const coral = (s, l, list) => { if (l < 2) list.forEach(([x, y, z, k], j) => s.add(clod(k, j * 7 + floor(k * 90), .85, .3, 75), 'coral', { at: [x, y, z], rot: [j, j * 2.1, j * .7], tint: (a, b, c, nx, ny) => mul([1, .97, .92], .8 + .25 * ny) })); };
// Salt banked against a foot: a skirt from radius ra(a) to rb(a) round the y axis, hh high. sq: how square its plan is.
function skirt(ra, rb, hh, seg, { seed = 1, at = [0, 0], from = 0, sweep = TAU } = {}) {
  const f = (a, v) => { const n = noise(cos(a) * 1.6 + at[0], 5, sin(a) * 1.6 + at[1], seed) * 1.5, m = noise(cos(a) * 4 + at[0], 9, sin(a) * 4 + at[1], seed + 1), A = typeof ra === 'function' ? ra(a) : ra, B = typeof rb === 'function' ? rb(a) : rb, H = hh * (1 + .7 * n), r = lerp(B * (1 + .16 * n + .07 * m), A, v); return [sin(a) * r, v === 0 ? -.03 : H * (v === 1 ? 1 : .34 + .12 * m), cos(a) * r]; };
  return grid((u, v) => f(from + u * sweep, [0, .55, 1][round(v * 2)]), seg, 2, { w: round(sweep * (typeof rb === 'function' ? rb(0) : rb)), h: .8, hard: 75 });
}

/* ---------------------------------------------------------------- the order */
// A fluted shaft from its rings [y, radius, how deep the flutes run there 0..1]. n flutes of `per` faces, `depth` metres deep.
// wear knocks the ridges off in patches; top(x, z): the height it is broken off at.
const SCOOP = { 1: [.62], 2: [0, 1], 3: [0, .9, .9], 4: [0, .75, 1, .75] };
function fluted(rings, n, per, depth, { wear = .6, seed = 1, top = null, hard = 36, tile = 3 } = {}) {
  const seg = n * per, scoop = SCOOP[per], R = max(...rings.map(r => r[1])), reps = max(1, round(R * TAU / tile)) * tile, last = rings.length - 1;
  return grid((u, v) => {
    const k = round(v * last), s = round(u * seg) % seg, a = s / seg * TAU, [y, r, f = 1] = rings[k], sx = sin(a), cz = cos(a);
    const w = smooth(.12, .55, fbm(sx * R * 1.3, y * .8, cz * R * 1.3, seed, 3)) * wear, d = max(depth * f * scoop[s % per], w * depth * 1.15), q = r - d;
    let yy = y; if (top) { const t = top(sx * q, cz * q); yy = k === last ? t : min(y, t - .03 * (last - k)); }
    return [sx * q, yy, cz * q];
  }, seg, last, { w: reps, h: 1, hard });
}
// (its texture must run in metres up the shaft, not evenly over the rings)
const upright = m => { for (let v = 0; v < m.p.length / 3; v++) m.uv[v * 2 + 1] = m.p[v * 3 + 1]; return m; };
// The face where a shaft is broken off: heights h(x, z) inside an outline out(a) -> radius.
const broken = (h, out, seg, rings = 4, o = {}) => boxUV(grid((u, v) => { const a = u * TAU, r = out(a) * (1 - v), x = sin(a) * r, z = cos(a) * r; return [x, h(x, z), z]; }, seg, rings, { hard: 24, ...o }));
// Marble breaks in steps and shells: a slope with ledges in it and a tongue left standing on one side.
const fracture = (y, { tilt = [.3, .1], tongue = .5, seed = 1, size = .5 } = {}) => (x, z) => { const s = x * tilt[0] + z * tilt[1], q = ridged(x / size + seed, 3, z / size, seed, 3) * .13 + noise(x / size * .6, 7, z / size * .6 + seed, seed + 2) * .22, step = smooth(.12, .3, x * .8 - z * .5 + noise(x * 2, 1, z * 2, seed) * .2); return y + s + q + step * tongue; };

// A petal growing from (r, y) on the +z side, leaning out more and more; closed, its two faces meeting along its rim.
function petal(r, y, { len = 1, wide = .5, lean = .2, curl = 1.5, thick = .09, nu = 2, nv = 5, keel = .06, pow = 1.7 } = {}) {
  const N = 24, S = [[r, y]]; for (let k = 0; k < N; k++) { const t = lean + curl * ((k + .5) / N) ** pow; S.push([S[k][0] + sin(t) * len / N, S[k][1] + cos(t) * len / N]); }
  const spine = v => { const k = min(N - 1, floor(v * N)), f = v * N - k, a = S[k], b = S[k + 1], l = len / N; return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), (b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };   // point, and the way out of its back
  const w = v => wide * (v < .52 ? lerp(.62, 1, smooth(0, .52, v)) : max(0, 1 - ((v - .52) / .48) ** 2.1) ** .72);
  const side = o => grid((u, vv) => { const v = 1 - (1 - vv) ** 1.35, q = (u * 2 - 1) * (o > 0 ? 1 : -1), [a, b, nx, ny] = spine(v), e = 1 - q * q, t = (o > 0 ? thick * .55 + keel * (1 - v * .5) : -thick * .45) * e - (1 - e) * .05 * wide / .5, x = q * w(v); const R = a + nx * t; return [x, b + ny * t, sqrt(max(0, R * R - x * x * .55)) ]; }, nu, nv, { w: wide * 2, h: len, hard: o > 0 ? 50 : 80 });
  return tidy(merge(side(1), side(-1)));
}
const round_ = (m, n, turn = 0) => merge(Array.from({ length: n }, (_, k) => put(m, { rot: [0, (k + turn) / n * TAU, 0] })));

/* ---------- the first order: a sun in petals; 9 m, the shaft 1.24 to 1.38 m through ---------- */
const A = { h: 9, neck: 7.12, foot: .52, r0: .62, r1: .69, flutes: 18, deep: .062 };
const baseA = l => lathe(by(l, [[.98, 0], [.98, .16], [.93, .2], [.86, .2], [.9, .25], [.92, .33], [.86, .41], [.75, .43], [.7, .47], [.58, .53]], [[.98, 0], [.98, .17], [.86, .2], [.92, .33], [.74, .43], [.58, .53]], [[.96, 0], [.9, .4], [.63, .55]]), by(l, 24, 16, 7), { hard: 42, tile: 3 });
const capitalA = l => {                                      // foot of the neck at y = 0, 1.88 m tall
  const m = [];
  if (l > 1) return lathe([[.69, 0], [.78, .4], [1.16, .82], [.74, 1.0], [.98, 1.6], [.98, 1.88], [0, 1.88]], 7, { hard: 30, tile: 3 });
  m.push(lathe(by(l, [[.69, 0], [.76, .03], [.78, .08], [.76, .13], [.7, .16], [.76, .42], [.84, .62], [.6, .74]], [[.69, 0], [.77, .08], [.7, .16], [.84, .62], [.6, .74]]), by(l, 18, 14), { hard: 44, tile: 3 }));
  m.push(round_(petal(.7, .17, { len: 1.06, wide: .34, lean: .05, curl: 2.35, nv: by(l, 7, 3), keel: .07, pow: 2.1 }), 8));                                                     // the outer petals bow down
  m.push(round_(petal(.69, .22, { len: 1.12, wide: .37, lean: .3, curl: .35, nv: by(l, 5, 2), keel: .05, pow: 2.4 }), 8, .5));                                    // the inner ones hold the ball
  m.push(warp(lathe(Array.from({ length: by(l, 7, 4) }, (_, k, n = by(l, 6, 3)) => { const a = lerp(-.32, .98, k / n); return [cos(a) * .83, 1.04 + sin(a) * .72]; }), by(l, 32, 14), { hard: 80, tile: 3 }), (x, y, z) => { const a = atan2(x, z), g = l ? 0 : .018 * (abs(sin(a * 8)) - 1) * smooth(1.6, 1.3, y); return [x * (1 + g), y, z * (1 + g)]; }, 60));       // the ball, cut in gores
  m.push(lathe(by(l, [[.44, 1.58], [.86, 1.58], [.9, 1.61], [.9, 1.66], [.99, 1.7], [1.01, 1.74], [1.01, 1.84], [.97, 1.88], [0, 1.88]], [[.44, 1.58], [.88, 1.58], [1.01, 1.72], [1.01, 1.84], [.97, 1.88], [0, 1.88]]), by(l, 24, 14), { hard: 30, tile: 3 }));
  return merge(m);
};
// The rings of a shaft from y0 to y1 with joints at `cuts`; the drums do not sit quite true on one another.
function shaftRings(y0, y1, r0, r1, l, cuts, { ends = true } = {}) {
  const R = y => lerp(r0, r1, clamp((y - y0) / (y1 - y0))) + .012 * sin(clamp((y - y0) / (y1 - y0)) * PI), o = [];
  if (l > 1) return [[y0, r0, 1], [(y0 + y1) / 2, R((y0 + y1) / 2), 1], [y1, r1, 1]];       // (the middle one keeps the shade of both ends where it belongs)
  if (ends && l < 1) o.push([y0, r0, 0], [y0 + .07, R(y0 + .07), .8]); else o.push([y0, r0, 1]);
  for (const c of cuts) { if (l) o.push([c, R(c), 1]); else o.push([c - .025, R(c), 1], [c, R(c) - .035, 1], [c + .025, R(c) + .006, 1]); }
  if (l === 1 && ends) o.push([y0 + .4, R(y0 + .4), 1], [y1 - .4, R(y1 - .4), 1]);
  const all = [y0 + .3, ...cuts, y1 - .2]; if (!l) for (let k = 0; k + 1 < all.length; k++) if (all[k + 1] - all[k] > 1.6) { const y = lerp(all[k], all[k + 1], .5 + .16 * sin(k * 5)); o.push([y, R(y), 1]); }
  if (ends && l < 1) o.push([y1 - .09, R(y1), .8], [y1, r1, 0]); else o.push([y1, r1, 1]);
  return o.sort((a, b) => a[0] - b[0]);
}
const shaftA = (l, { y0 = A.foot, y1 = A.neck, cuts = [2.25, 3.9, 5.48], seed = 1, ends = true, wear = .7, top = null } = {}) => upright(fluted(shaftRings(y0, y1, lerp(A.r0, A.r1, (y0 - A.foot) / (A.neck - A.foot)), lerp(A.r0, A.r1, (y1 - A.foot) / (A.neck - A.foot)), l, cuts, { ends }), l > 1 ? 7 : A.flutes, by(l, 3, 2, 1), A.deep, { seed, wear, top }));
// Salt at a column's foot, more of it on one side.
const crust = (s, l, seed, r = 1) => { if (l < 2) s.add(skirt(r * .9, r * 1.2, .2 * r, by(l, 22, 9), { seed }), 'salt', { tint: salted(seed) }); };


/* ---------------------------------------------------------------- figures drawn in the flat */
// The rows of signs of the glyph surface, metres from its foot (one repeat is 4 m): a frieze shows whole rows, never cut ones.
const ROW = { large: [2.72, 3.94], small: [2.11, 2.67], rings: [1.51, 2.06], middle: [.58, 1.46], foot: [-.02, .51] };
const signs = (m, y0, y1, row, shift = 0) => { const [a, b] = ROW[row], k = (b - a) / (y1 - y0), o = { ...m, uv: m.uv.slice() }; for (let v = 0; v < m.p.length / 3; v++) { o.uv[v * 2 + 1] = a + (m.p[v * 3 + 1] - y0) * k; o.uv[v * 2] = m.uv[v * 2] * (k > .85 && k < 1.18 ? 1 : k) + shift; } return o; };
// A smooth line through points, n steps between two of them.
const curve = (pts, n = 3, close = false) => { if (n < 2) return pts.map(p => p.slice(0, 2)); const o = [], N = pts.length, P = k => close ? pts[(k + N) % N] : pts[clamp(k, 0, N - 1)]; for (let k = 0; k < (close ? N : N - 1); k++) for (let j = 0; j < n; j++) { const t = j / n, [a, b, c, d] = [P(k - 1), P(k), P(k + 1), P(k + 2)]; o.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } if (!close) o.push(pts[N - 1].slice(0, 2)); return o; };
const area = o => o.reduce((s, p, k) => { const q = o[(k + 1) % o.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const inset = (o, d) => o.map((p, k) => { const a = o[(k + o.length - 1) % o.length], b = o[(k + 1) % o.length], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], l = hypot(...u) || 1, m = hypot(...v) || 1, n = [-(u[1] / l + v[1] / m), u[0] / l + v[0] / m], c = hypot(...n) || 1, s = min(2.2, 2 / c); return [p[0] + n[0] / c * d * s, p[1] + n[1] / c * d * s]; });
// A figure standing out of the plane z = 0: prof = [[inset, z], ...] from its foot to its flat top. Its back is open (it lies on something).
function raise(outline, prof, { cap = true, hard = 38 } = {}) {
  const o = area(outline) < 0 ? outline.slice().reverse() : outline, R = prof.map(([d]) => d ? inset(o, d) : o), n = o.length, m = blank();
  for (let k = 0; k + 1 < prof.length; k++) for (let j = 0; j < n; j++) { const q = (j + 1) % n, A = [...R[k][j], prof[k][1]], B = [...R[k][q], prof[k][1]], C = [...R[k + 1][q], prof[k + 1][1]], D = [...R[k + 1][j], prof[k + 1][1]]; face(m, [A, B, C, D]); }
  const w = tidy(normals(m, hard)); return cap ? merge(w, plate(R[R.length - 1], [], prof[prof.length - 1][1])) : w;
}
// Helion's wave: it runs to the right and breaks. In a square of 1 x 1; it may lie over the back of the next one.
const WAVE = [[0, 0], [.17, .09], [.32, .27], [.43, .52], [.53, .77], [.68, .95], [.85, 1], [1.0, .93], [1.08, .77], [1.05, .58], [.98, .68], [.88, .73], [.78, .68], [.72, .55], [.73, .36], [.82, .16], [1, 0]];
const WAVE1 = [[0, 0], [.32, .27], [.53, .77], [.85, 1], [1.08, .77], [1.02, .58], [.86, .72], [.72, .5], [.82, .16], [1, 0]], WAVE2 = [[0, 0], [.5, .8], [.85, 1], [1.06, .62], [.74, .45], [1, 0]];
const wave = (l, w, h, x = 0, y = 0) => by(l, WAVE, WAVE1, WAVE2).map(p => [x + p[0] * w, y + p[1] * h]);
// Lays a flat figure round the y axis: x runs round (`full` metres are the whole circle), z stands out of the radius r(y).
const wrap = (m, full, r) => warp(m, (x, y, z) => { const a = x / full * TAU, R = r(y) + z; return [sin(a) * R, y, cos(a) * R]; }, 40);

/* ---------- the second order: a sun half risen out of breaking waves; 13 m, the shaft 1.9 to 2.1 m through ---------- */
const B = { h: 13, neck: 10.5, foot: 1.12, r0: .95, r1: 1.05, flutes: 20, deep: .085 };
// Its base is a bell of hanging petals.
const baseB = l => {
  const n = 12, m = lathe(by(l, [[1.52, 0], [1.52, .15], [1.44, .2], [1.3, .21], [1.46, .3], [1.45, .42], [1.34, .66], [1.17, .88], [1.08, .97], [1.13, 1.0], [.88, 1.14]], [[1.52, 0], [1.5, .17], [1.32, .22], [1.45, .36], [1.17, .88], [1.13, 1.06], [.88, 1.14]], [[1.52, 0], [1.42, .45], [.93, 1.12]]), by(l, 60, 24, 8), { hard: 42, tile: 3 });
  return l ? m : warp(m, (x, y, z) => { const a = atan2(x, z), r = hypot(x, z), q = abs(sin(a * n / 2)), k = smooth(1.0, .55, y) * (y > .205 && r > 1.31 ? 1 : 0); return [x * (1 + k * .1 * (q ** .6 - .8)), y + (y < .5 ? k * .16 * (1 - q) : 0), z * (1 + k * .1 * (q ** .6 - .8))]; }, 38);
};
const bellB = y => 1.08 + .72 * smooth(-.1, 1.5, y) ** 1.6;
const capitalB = l => {                                      // foot of the neck at y = 0, 2.5 m tall
  if (l > 1) return lathe([[1.05, 0], [1.3, .75], [2.0, 1.5], [1.55, 1.62], [1.05, 2.16], [1.35, 2.2], [1.35, 2.5], [0, 2.5]], 8, { hard: 30, tile: 3 });
  const m = [], n = 8, H = 1.16, y0 = .42, out = y => bellB(min(y, 1.45)) + max(0, y - 1.05) * .42;
  m.push(lathe([[1.05, 0], ...by(l, [[1.13, .03], [1.16, .1], [1.13, .17]], [[1.15, .08]]), [1.08, .2], ...by(l, [.36, .55, .8, 1.05, 1.3, 1.45], [.55, 1.0, 1.45]).map(y => [bellB(y), y]), [bellB(1.45) - .1, 1.48], [1.4, 1.34]], by(l, 40, 16), { hard: 44, tile: 3 }));
  const one = split(raise(wave(l, 1, H, 0, y0), by(l, [[-.03, -.06], [0, .13], [.045, .2]], [[0, -.05], [.03, .18]])), by(l, .5, 9)), back = flip(put(plate(wave(l, 1, H, 0, y0).filter(p => p[1] > y0 + H * .2)), { at: [0, 0, -.05] }));
  for (let k = 0; k < n; k++) for (const q of [one, back]) m.push(wrap(put(q, { at: [k, 0, 0] }), n, out));
  m.push(warp(lathe(Array.from({ length: by(l, 6, 4) }, (_, k, q = by(l, 5, 3)) => { const a = lerp(0, 1.02, k / q); return [cos(a) * 1.42, 1.34 + sin(a) * 1.0]; }), by(l, 40, 20), { hard: 80, tile: 3 }), (x, y, z) => { const a = atan2(x, z), g = l ? 0 : .03 * (abs(sin(a * 10)) - 1) * smooth(2.2, 1.9, y); return [x * (1 + g), y, z * (1 + g)]; }, 60));   // the sun, with its rays
  m.push(lathe(by(l, [[.66, 2.14], [1.2, 2.14], [1.24, 2.18], [1.24, 2.24], [1.34, 2.28], [1.36, 2.33], [1.36, 2.45], [1.31, 2.5], [0, 2.5]], [[.66, 2.14], [1.22, 2.16], [1.36, 2.3], [1.36, 2.45], [1.31, 2.5], [0, 2.5]]), by(l, 32, 14), { hard: 30, tile: 3 }));
  return merge(m);
};
// Its shaft carries a band of sun signs, unfluted, at the height of a hand held up on horseback.
const BAND = [2.6, 4.04];
function shaftB(s, l, tint, { seed = 1, at } = {}) {
  const R = y => lerp(B.r0, B.r1, (y - B.foot) / (B.neck - B.foot)), F = (a, b, cuts, sd) => s.add(upright(fluted(shaftRings(a, b, R(a), R(b), l, cuts), l > 1 ? 8 : B.flutes, by(l, 3, 2, 1), B.deep, { seed: sd, wear: .7 })), 'marble', { tint, at });
  if (l > 1) { F(B.foot, B.neck, [], seed); return; }
  F(B.foot, BAND[0], [], seed); F(BAND[1], B.neck, [6.5, 8.6], seed + 1);
  s.add(upright(lathe([[R(3) - .05, BAND[0] - .04], [R(3) + .03, BAND[0]], [R(3) + .03, BAND[0] + .1]], by(l, 32, 18), { hard: 30, tile: 3 })), 'marble', { tint, at }); s.add(upright(lathe([[R(4) + .03, BAND[1] - .1], [R(4) + .03, BAND[1]], [R(4) - .05, BAND[1] + .04]], by(l, 32, 18), { hard: 30, tile: 3 })), 'marble', { tint, at });
  s.add(upright(lathe([[R(3) + .03, BAND[0] + .1], [R(3), BAND[0] + .12], [R(4), BAND[1] - .12], [R(4) + .03, BAND[1] - .1]], by(l, 32, 18), { hard: 30, tile: 4 })), 'glyph', { tint, at });
}

/* ---------- a drum by itself, and the face where two of them met ---------- */
// The joint face: a smooth margin that carries, a roughened middle that does not, and the hole of the dowel.
const jointFace = (R, seg, l, seed = 1) => boxUV(grid((u, v) => { const k = round(v * by(l, 5, 2)), r = by(l, [R, R * .8, R * .77, .13, .11, 0], [R, R * .3, 0])[k], a = u * TAU, x = sin(a) * r, z = cos(a) * r; return [x, by(l, [0, 0, -.035, -.03, -.16, -.16], [0, -.03, -.1])[k] + (l || k < 2 || k > 3 ? 0 : noise(x * 5, 1, z * 5, seed) * .015), z]; }, seg, by(l, 5, 2), { hard: 24 }));
// h metres of the first order's shaft between y0 and y0 + h, standing on y = 0, closed at both ends. cut(x, z): broken off there instead.
function drum(l, y0, h, seed = 1, { wear = 1 } = {}) {
  const R = y => lerp(A.r0, A.r1, clamp((y0 + y - A.foot) / (A.neck - A.foot))), n = l > 1 ? 7 : A.flutes, per = by(l, 3, 2, 1), D = A.deep, q = r => (r - D - .005) / cos(PI / 18);
  const rings = l ? [[0, R(0), 1], [h, R(h), 1]] : [[0, R(0) - D - .005, 0], [.045, R(0), 1], [h - .045, R(h), 1], [h, R(h) - D - .005, 0]], m = [upright(fluted(rings, n, per, D, { seed, wear: l ? 0 : wear }))];
  const end = (r, k) => l ? boxUV(grid((u, v) => { const j = round(u * n * per) % (n * per), a = j / (n * per) * TAU, f = (r - D * SCOOP[per][j % per]) * (1 - v); return [sin(a) * f, 0, cos(a) * f]; }, n * per, 1, { hard: 20 })) : jointFace(q(r), 18, l, k);
  return merge([...m, put(end(R(0), seed), { scale: [1, -1, 1] }), put(end(R(h), seed + 3), { at: [0, h, 0] })]);
}
const lie = (h, R, { tilt = 0 } = {}) => R * cos(tilt) + h / 2 * sin(tilt);

const parts = {};

/* ================================================================ columns */
parts.column_a = levels(l => {
  const s = new Shape(), t = white({ seed: 11 });
  s.add(baseA(l), 'marble', { tint: t }); s.add(shaftA(l, { seed: 4 }), 'marble', { tint: t }); s.add(capitalA(l), 'marble', { at: [0, A.neck, 0], tint: t });
  crust(s, l, 21);
  return s.shade({ reach: 1.1, dark: .26 });
});
parts.column_b = levels(l => {
  const s = new Shape(), t = white({ seed: 17, foot: .6 });
  s.add(baseB(l), 'marble', { tint: t }); shaftB(s, l, t, { seed: 8 }); s.add(capitalB(l), 'marble', { at: [0, B.neck, 0], tint: t });
  crust(s, l, 23, 1.5); coral(s, l, [[1.3, .42, .55, .26], [1.42, .2, .95, .34], [1.05, .3, 1.15, .22], [-1.45, .25, -.6, .3]]);
  return s.shade({ reach: 1.5, dark: .26 });
});
// Broken off: at 5 m with a tongue left standing, and at 2 m.
const stump = (top, H, cuts, seed) => levels(l => {
  const s = new Shape(), t = white({ seed }), f = by(l, top, top, (x, z) => H + x * .3), y1 = H + 1.2, R = lerp(A.r0, A.r1, (H - A.foot) / (A.neck - A.foot));
  s.add(baseA(l), 'marble', { tint: t });
  s.add(shaftA(l, { y1: H, cuts, seed, ends: false, wear: 1, top: f }), 'marble', { tint: t });
  s.add(broken(f, a => { const k = ((a / TAU * A.flutes) % 1 + 1) % 1, q = l > 1 ? .62 : 1 - (2 * abs(k - .5)) ** 2; return R - A.deep * q; }, by(l, A.flutes * 3, A.flutes * 2, 7), by(l, 4, 1, 1)), 'marble', { tint: fresh(seed) });
  if (l < 2) rubble(s, [[1.15, .5, .2], [1.3, -.25, .13], [-.7, 1.15, .24], [-1.2, -.5, .15], [.2, -1.3, .18]], fresh(seed + 1), seed);
  crust(s, l, seed + 5);
  return s.shade({ reach: 1, dark: .26 });
});
parts.column_a_broken = stump(fracture(4.55, { tilt: [.45, .2], tongue: .75, seed: 5 }), 4.6, [2.25, 3.62], 31);
parts.column_a_stump = stump(fracture(1.75, { tilt: [-.35, .25], tongue: .42, seed: 9 }), 1.8, [], 37);

// Fallen toward +x: its base still stands, the drums lie as they rolled apart, like slices of a cut fruit, the capital last.
// One steps through between the third drum and the fourth.
const SLICES = [[-3.02, .02, .92, .05, .12], [-1.98, -.05, .9, .5, -.05], [-.86, .06, .95, -.12, .1], [1.3, -.12, .98, .03, .24], [2.42, .1, .92, .62, -.16]];   // x, z, thick, leant back, turned
parts.column_fallen = levels(l => {
  const s = new Shape(), t = white({ seed: 41, tide: 0, foot: .3 }), y0 = [1.1, 2.2, 3.4, 4.6, 5.7];
  s.add(baseA(l), 'marble', { at: [-4.35, 0, 0], tint: t }); s.add(put(jointFace(.6, by(l, 18, 9, 7), l), { at: [-4.35, .55, 0] }), 'marble', { tint: t });
  SLICES.forEach(([x, z, h, lean, turn], k) => { const R = lerp(A.r0, A.r1, y0[k] / 7); s.add(put(drum(l, y0[k], h, 50 + k), { at: [0, -h / 2, 0] }), 'marble', { rot: [0, turn, -PI / 2 + lean], at: [x, lie(h, R, { tilt: abs(lean) }) - .04, z], tint: t }); });
  s.add(put(merge(capitalA(l), put(jointFace(.69, by(l, 24, 14, 7), l), { scale: [1, -1, 1] })), { at: [0, -.9, 0] }), 'marble', { rot: [.1, .2, -PI / 2 - .13], at: [4.2, 1.0, .1], tint: t });
  if (l < 2) { rubble(s, [[-1.5, .95, .2], [.2, .7, .16], [.35, -.55, .24], [2, 1, .17], [3.1, -1, .22], [-2.6, -1, .15]], fresh(3), 8); for (const [x, sd] of [[-4.35, 1], [-1.9, 2], [1.9, 3], [4.1, 4]]) s.add(skirt(sd === 1 ? .85 : .4, sd === 1 ? 1.15 : .84, .22, by(l, 14, 7), { seed: sd * 7, at: [x, 0] }), 'salt', { at: [x, 0, 0], tint: salted(sd) }); }
  return s.shade({ reach: 1.1, dark: .24 });
});

// Two of a row, 5 m apart: the left one has gone over on the edge of its base and lies in the arms of its neighbour.
const LEAN = 22.6 * RAD;
parts.column_leaning = levels(l => {
  const s = new Shape(), t = white({ seed: 43 }), px = -2.5 + .56, turn = m => put(put(m, { at: [.56 - 1.12, -.5, 0] }), { rot: [0, 0, -LEAN], at: [px, .5, 0] });
  for (const x of [-2.5, 2.5]) s.add(baseA(l || .5), 'marble', { at: [x, 0, 0], tint: t });
  s.add(put(jointFace(.6, by(l, 18, 9, 7), l), { at: [-2.5, .53, 0] }), 'marble', { tint: t });
  s.add(turn(shaftA(l, { seed: 9 })), 'marble', { tint: t }); s.add(turn(put(jointFace(.6, by(l, 18, 9, 7), l), { scale: [1, -1, 1], at: [0, .52, 0] })), 'marble', { tint: t }); s.add(turn(put(capitalA(l), { at: [0, A.neck, 0] })), 'marble', { tint: t });
  s.add(shaftA(l, { seed: 13 }), 'marble', { at: [2.5, 0, 0], tint: t }); s.add(capitalA(l), 'marble', { at: [2.5, A.neck, 0], rot: [0, .2, 0], tint: t });
  if (l < 2) { rubble(s, [[1.2, .5, .22], [.7, -.4, .16], [1.6, -1, .19], [-3.6, .3, .17]], fresh(5), 6); for (const x of [-2.5, 2.5]) s.add(skirt(.9, 1.2, .2, by(l, 20, 9), { seed: 30 + x, at: [x, 0] }), 'salt', { at: [x, 0, 0], tint: salted(6) }); }
  return s.shade({ reach: 1.1, dark: .24 });
});

parts.column_drum = levels(l => {
  const s = new Shape(), t = white({ seed: 47, tide: 0, foot: .26 }), R = .655;
  s.add(put(drum(l, 3.2, .98, 61, { wear: 1.2 }), { at: [0, -.49, 0], rot: [0, 0, 0] }), 'marble', { rot: [PI / 2 - .1, .0, 0], at: [0, lie(.98, R, { tilt: .1 }) - .06, 0], tint: t });
  if (l < 2) { rubble(s, [[.72, .5, .14], [-.78, -.2, .11]], fresh(7), 3); s.add(put(skirt(.42, .72, .16, by(l, 16, 8), { seed: 9 }), { scale: [1.05, 1, .8] }), 'salt', { tint: salted(9) }); }
  return s.shade({ reach: .9, dark: .26 });
});
parts.column_capital = levels(l => {
  const s = new Shape(), t = white({ seed: 53, tide: 0, foot: .3 });
  s.add(put(merge(capitalA(l), put(jointFace(.69, by(l, 24, 14, 7), l), { scale: [1, -1, 1] })), { at: [0, -.95, 0] }), 'marble', { rot: [.45, .5, 1.95], at: [0, 1.0, 0], tint: t });
  if (l < 2) { rubble(s, [[1.2, .3, .16], [-.6, 1.1, .2], [-1, -.7, .13]], fresh(9), 5); s.add(skirt(.75, 1.15, .24, by(l, 18, 9), { seed: 12 }), 'salt', { tint: salted(12) }); }
  return s.shade({ reach: 1, dark: .24 });
});

/* ================================================================ masonry */
// A profile [[z, y], ...] climbed on the front (+z), swept along x from x0 to x1. bow(x, k): moves its k-th corner.
function moulding(pts, x0, x1, nx, { hard = 34, bow = null } = {}) {
  let run = 0; const V = pts.map((p, k) => run += k ? hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : pts[0][1]);
  const m = grid((u, v) => { const k = round(v * (pts.length - 1)), x = lerp(x0, x1, u), [z, y] = bow ? bow(x, k, pts[k]) : pts[k]; return [x, y, z]; }, nx, pts.length - 1, { hard });
  // (its texture: metres along x, metres climbed up the profile)
  const at = new Map(pts.map((p, k) => [k, p])); for (let v = 0; v < m.p.length / 3; v++) { const k = round(m.uv[v * 2 + 1] * (pts.length - 1)); m.uv[v * 2] = m.p[v * 3]; m.uv[v * 2 + 1] = V[k]; } return m;
}
const turned = m => put(m, { rot: [0, PI, 0] });
// The end of a wall whose profile is pts (both sides alike): closed at x = x0, looking to -x (or +x when side > 0).
const endOf = (pts, x, side) => { const o = [...pts.map(([z, y]) => [-z, y]), ...pts.slice().reverse().map(([z, y]) => [z, y])].filter((p, k, l) => !k || hypot(p[0] - l[k - 1][0], p[1] - l[k - 1][1]) > .001); return side > 0 ? put(plate(o), { rot: [0, PI / 2, 0], at: [x, 0, 0] }) : put(plate(o), { rot: [0, -PI / 2, 0], at: [x, 0, 0] }); };
// One stone of a wall's face: [x0, y0, x1, y1] at depth z with a joint of g metres round it, cut d deep. jut: it stands out, or in.
function stone(m, [x0, y0, x1, y1], z, { g = .028, d = .035, jut = 0 } = {}) {
  const A = [[x0, y0, z - d], [x1, y0, z - d], [x1, y1, z - d], [x0, y1, z - d]], q = z + jut, B = [[x0 + g, y0 + g, q], [x1 - g, y0 + g, q], [x1 - g, y1 - g, q], [x0 + g, y1 - g, q]];
  face(m, B); for (let k = 0; k < 4; k++) face(m, [A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]]); return m;
}
// Courses of stones filling a field; holes: [x0, x1, y0, y1] left out. Returns rows of rectangles.
function courses(x0, x1, y0, y1, { h = 1.15, w = 1.7, seed = 1, holes = [] } = {}) {
  const r = rng(seed), n = max(1, round((y1 - y0) / h)), o = [];
  for (let j = 0; j < n; j++) { const a = lerp(y0, y1, j / n), b = lerp(y0, y1, (j + 1) / n), k = max(1, round((x1 - x0) / w)), cut = [x0]; for (let i = 0; i < k; i++) { const x = x0 + (x1 - x0) * (i + (j % 2 ? .5 : 1) + (r() - .5) * .3) / k; if (x < x1 - .3) cut.push(x); } cut.push(x1);
    for (let i = 0; i + 1 < cut.length; i++) { let spans = [[cut[i], cut[i + 1]]]; for (const [p, q, c, d] of holes) if (c < b - .02 && d > a + .02) spans = spans.flatMap(([u, v]) => q <= u || p >= v ? [[u, v]] : [[u, p], [q, v]].filter(s => s[1] - s[0] > .04)); for (const [u, v] of spans) o.push([u, a, v, b]); } }
  return o;
}
// The face of a wall laid with stones, every one a little different in tone.
function laid(s, l, rects, z, tint, { seed = 1, back = false } = {}) {
  const r = rng(seed); if (l > 1) return;
  for (const q of rects) { const k = .86 + r() * .22, m = blank(), warmth = r() * .06, gone = !l && r() < .05; stone(m, q, z, { jut: gone ? -.05 : (r() - .5) * .024, ...(l ? { g: .02, d: .012 } : {}) }); s.add(back ? turned(m) : m, 'marble', { tint: (...a) => mul(tint(...a), [k, k * (1 - warmth * .4), k * (1 - warmth)]) }); }
}

// The temple wall in section: z, y of its front. Plinth, field (laid with stones), frieze of signs, a hollow cornice cut in petals.
const T0 = .42, PLINTH = [[.62, 0], [.62, .4], [.57, .47], [.5, .5], [.5, .56], [T0 - .06, .6]], UNDER = [[T0 - .06, 4.02], [.52, 4.1], [.52, 4.2]], FRIEZE = [[.52, 4.2], [.47, 4.23], [.47, 5.11], [.52, 5.14]];
const CORNICE = [[.52, 5.14], [.58, 5.17], [.58, 5.26], [.53, 5.3], [.58, 5.48], [.7, 5.66], [.86, 5.77], [.86, 5.93], [.8, 6], [.5, 6]], CROWN1 = [[.52, 5.14], [.58, 5.2], [.55, 5.32], [.68, 5.62], [.86, 5.77], [.86, 5.95], [.8, 6], [.5, 6]];
// Petals in the hollow of a cornice, and its nose knocked off here and there.
const petals = (n, w, wear, seed) => (x, k, [z, y]) => { const p = k >= 4 && k <= 6 ? -.035 * (1 - abs(sin(x * PI * n / w))) : 0, c = wear * smooth(.2, .55, noise(x * 1.3 + seed, 3, 1, seed)) * (k > 8 ? 0 : k >= 6 ? 1 : k === 5 ? .4 : 0); return [z + p - c * .22 - (k >= 6 ? c * .05 * noise(x * 6, k, 2, seed) : 0), y - (k === 7 || k === 8 ? c * .1 : 0)]; };
const run = (s, l, x0, x1, tint, { back = false, seed = 1, plinth = true, high = true, wear = 1 } = {}) => {
  const w = x1 - x0, f = back ? turned : m => m, n = l => max(1, round(w / l)), [a, b] = back ? [-x1, -x0] : [x0, x1];
  if (l > 1) { if (plinth) s.add(f(moulding([[.62, 0], [.5, .56], [T0, .6], ...(high === false && x1 - x0 > 2 ? [[0, .6]] : [[T0, 4.1]])], a, b, 1)), 'marble', { tint }); if (high) { s.add(f(moulding([[T0 - .06, 4.1], [.5, 4.1]], a, b, 1)), 'marble', { tint }); s.add(f(signs(moulding([[.5, 4.1], [.5, 5.14]], a, b, 1), 4.2, 5.14, 'middle')), 'glyph', { tint }); s.add(f(moulding([[.5, 5.14], [.56, 5.3], [.86, 5.8], [.86, 6], [.5, 6]], a, b, 1)), 'marble', { tint }); } return; }
  if (plinth) s.add(f(moulding(by(l, PLINTH, [[.62, 0], [.62, .42], [.5, .5], [T0 - .06, .6]]), a, b, by(l, n(.75), 2), { bow: l ? null : (x, k, [z, y]) => [z - (k && k < 4 ? .06 * smooth(.1, .5, noise(x * 1.7, k * .3, 4, seed)) : 0), y] })), 'marble', { tint });
  if (high) {
    s.add(f(moulding(l ? [UNDER[0], UNDER[2]] : UNDER, a, b, by(l, 3, 1))), 'marble', { tint }); s.add(f(signs(moulding(l ? [[.5, 4.2], [.5, 5.14]] : FRIEZE, a, b, by(l, 5, 2)), 4.2, 5.14, 'middle', seed * 1.3)), 'glyph', { tint });
    s.add(f(moulding(by(l, CORNICE, CROWN1), a, b, by(l, 4 * n(.75), n(1.5)), { bow: petals(n(.75) * 2, w, by(l, wear, 0), seed) })), 'marble', { tint });
  }
};
const lid = (x0, x1, y, z = .56) => { const m = blank(); return face(m, [[x0, y, z], [x1, y, z], [x1, y, -z], [x0, y, -z]]); };
const PROFILE = l => l > 1 ? [[.62, 0], [.5, .56], [T0, .6], [T0, 4.1], [.5, 4.1], [.5, 5.14], [.56, 5.3], [.86, 5.8], [.86, 6]] : [...PLINTH, ...UNDER, [.47, 4.23], [.47, 5.11], ...CORNICE];
// A flat strip that stands out of the wall (a pilaster) from y0 to y1.
const strip = (x0, x1, y0, y1, z, depth = .16) => { const m = blank(); face(m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]); face(m, [[x0, y0, z - depth], [x0, y0, z], [x0, y1, z], [x0, y1, z - depth]]); face(m, [[x1, y0, z], [x1, y0, z - depth], [x1, y1, z - depth], [x1, y1, z]]); return m; };
// A sun disc in relief on a wall, at z, looking to +z: a rim, a groove, a swelling ball; rays round it.
function sunDisc(l, R, { rays = 0, r1 = 1.5, z = 0, deep = .1, a0 = 0, a1 = TAU, seg = 28 } = {}) {
  const n = by(l, seg, 14, 7), m = [put(lathe(by(l, [[R, 0], [R * .97, deep], [R * .83, deep], [R * .78, deep * .45], [R * .7, deep * .5], [R * .45, deep * 1.4], [0, deep * 1.75]], [[R, 0], [R * .96, deep], [R * .8, deep * .6], [R * .55, deep * 1.3], [0, deep * 1.7]], [[R, 0], [R * .9, deep], [0, deep * 1.4]]), n, { hard: 40, tile: 3 }), { rot: [PI / 2, 0, 0], at: [0, 0, z] })];
  for (let k = 0; k < rays; k++) { const a = a0 + (k + .5) / rays * (a1 - a0), w = .5 * (a1 - a0) / rays * R * .95, q = R * (k % 2 ? r1 : lerp(1, r1, .68)), c = cos(a), e = sin(a), P = (u, v, h) => [c * u - e * v, e * u + c * v, z + h], b = blank(), g = lerp(R, q, .55), A = P(R * 1.03, -w * .75, 0), B1 = P(g, -w, 0), C = P(q, 0, 0), D = P(g, w, 0), E = P(R * 1.03, w * .75, 0), T1 = P(R * 1.03, 0, deep * .75), T2 = P(g, 0, deep * .95); for (const f of [[A, B1, T2, T1], [B1, C, T2], [C, D, T2], [D, E, T1, T2], [E, A, T1]]) face(b, f); m.push(b); }
  return boxUV(merge(m));
}

parts.temple_wall = levels(l => {
  const s = new Shape(), t = white({ seed: 61, tide: 0 });
  for (const back of [false, true]) {
    run(s, l, -3, 3, t, { back, seed: 3 + back }); laid(s, l, courses(-2.62, 2.62, .6, 4.02, { seed: 5 + back }), T0, t, { seed: 7 + back, back });
    if (l < 2) for (const e of [-1, 1]) { const m = strip(min(e * 3, e * 2.6), max(e * 3, e * 2.6), .56, by(l, 4.1, 4.2), .52); s.add(back ? turned(m) : m, 'marble', { tint: t }); }
  }
  s.add(lid(-3, 3, 6), 'marble', { tint: t }); for (const e of [-1, 1]) s.add(endOf(PROFILE(l), e * 3, e), 'marble', { tint: t });
  if (l < 2) for (const e of [-1, 1]) s.add(put(skirt(.3, .62, .22, by(l, 12, 5), { seed: 5 + e, from: -PI / 2, sweep: PI }), { scale: [4.2, 1, 1], rot: [0, e > 0 ? 0 : PI, 0], at: [e * .5, 0, e * .34] }), 'salt', { tint: salted(5) });
  return s.shade({ reach: 1.2, dark: .26 });
});

// The wall broken away toward +x, course by course, its stones at its foot; it joins a whole wall at x = -3.
const STEPS = [2.75, 2.1, 1.15, .1, -.8, -1.7], LEVEL = [0, .6, 1.74, 2.88, 4.02, 5.14, 6];
parts.temple_wall_broken = levels(l => {
  const s = new Shape(), t = white({ seed: 67, tide: 0 }), raw = fresh(4), cut = (k, seed) => by(l, seed, 0) * noise(k * 3, seed, 1, 5) * .14;
  // stones right through the wall, closed all round
  for (let j = 1; j < 4; j++) {
    const x1 = STEPS[j], w = x1 + 3, n = max(1, round(w / 1.7)), y0 = LEVEL[j], h = LEVEL[j + 1] - y0;
    if (l > 1) { s.add(box(w, h, T0 * 2), 'marble', { at: [-3 + w / 2, y0, 0], tint: t }); continue; }
    let x = -3; for (let k = 0; k < n; k++) { const e = k === n - 1 ? x1 : -3 + w * (k + 1 + (j % 2 ? .2 : -.15)) / n, b = e - x, last = k === n - 1; s.add(hewn(b, h, T0 * 2, { bevel: by(l, .03, 0), cell: last && !l ? .5 : 0, amp: .13, seed: j * 7 + k, at: -.15, reach: .5, hard: 24 }), 'marble', { at: [x + b / 2, y0, 0], tint: (...a) => mul(t(...a), .88 + .2 * noise(j * 3, k * 5, 1, 2)) }); x = e; }
  }
  for (const back of [false, true]) {
    run(s, l, -3, STEPS[0], t, { back, seed: 13 + back, high: false });
    if (l < 2) { const f = back ? turned : m => m; s.add(f(strip(...(back ? [2.6, 3] : [-3, -2.6]), .56, by(l, 4.1, 4.2), .52)), 'marble', { tint: t }); }
    { const f = back ? turned : m => m, [a, b] = back ? [-STEPS[4], 3] : [-3, STEPS[4]], [c, d] = back ? [-STEPS[5], 3] : [-3, STEPS[5]];
      s.add(f(signs(moulding(l ? [[.5, 4.1], [.5, 5.14]] : [...UNDER.slice(1), ...FRIEZE], a, b, 2), 4.2, 5.14, 'middle', 2)), 'glyph', { tint: t });
      s.add(f(moulding(l > 1 ? [[.5, 5.14], [.86, 5.8], [.86, 6], [.5, 6]] : by(l, CORNICE, CROWN1), c, d, by(l, 10, 1, 1), { bow: l ? null : petals(4, 1.5, 1.6, 21) })), 'marble', { tint: t }); }
  }
  s.add(lid(-3, STEPS[0], .6, .5), 'marble', { tint: t }); s.add(lid(-3, STEPS[4], 5.14, .52), 'marble', { tint: raw }); s.add(lid(-3, STEPS[5], 6), 'marble', { tint: t });
  s.add(endOf(PROFILE(l), -3, -1), 'marble', { tint: t }); s.add(endOf(PLINTH, STEPS[0], 1), 'marble', { tint: raw }); s.add(endOf([[.52, 4.02], [.52, 5.14]], STEPS[4], 1), 'marble', { tint: raw }); s.add(endOf([...CORNICE], STEPS[5], 1), 'marble', { tint: raw });
  s.add(put(plate([[-3, -.52], [STEPS[4], -.52], [STEPS[4], .52], [-3, .52]]), { rot: [PI / 2, 0, 0], at: [0, 4.1, 0] }), 'marble', { tint: t });
  if (l < 2) for (const [x, y, z, w, h, d, yaw, tx, tz] of [[1.9, 0, 1.25, 1.35, .8, .8, .5, .08, .12], [2.4, .56, -.05, .95, .7, .7, .3, 0, .1], [.9, 0, -1.2, 1.1, .75, .8, -.4, .1, -.05], [3.1, 0, .2, .8, .5, .7, 1.1, .2, .1]]) s.add(hewn(w, h, d, { cell: by(l, .5, 0), seed: x * 9 | 0, amp: .09, at: 0 }), 'marble', { at: [x, y - .04, z], rot: [tx, yaw, tz], tint: t });
  if (l < 2) rubble(s, [[1.1, 1.5, .2], [2.6, 1.7, .17], [.2, 1, .14], [1.8, -1.3, .22], [3.2, -.9, .16], [-.4, -1, .13]], raw, 5);
  return s.shade({ reach: 1.2, dark: .26 });
});

// A square pier that stands where two walls meet, or closes one: 1.5 m wide, its ball a sun.
const square = (pts, hard = 30) => normals(put(lathe(pts.map(([r, y]) => [r * Math.SQRT2, y]), 4, { hard: 1, tile: 1 }), { rot: [0, PI / 4, 0] }), hard);
const metric = m => boxUV(m);
parts.temple_corner = levels(l => {
  const s = new Shape(), t = white({ seed: 71, tide: 0 }), P = by(l, [[.94, 0], [.94, .42], [.88, .5], [.8, .53], [.8, .6], [.74, .64], [.74, 4.06], [.82, 4.14], [.82, 4.22], [.76, 4.22]], [[.94, 0], [.94, .44], [.8, .54], [.74, .64], [.74, 4.06], [.82, 4.2], [.76, 4.2]], [[.94, 0], [.78, .6], [.74, .64], [.74, 4.2]]), Q = by(l, [[.76, 5.12], [.82, 5.12], [.88, 5.16], [.88, 5.26], [.83, 5.3], [.88, 5.48], [1.0, 5.66], [1.14, 5.77], [1.14, 5.95], [1.08, 6.02], [.72, 6.1], [.72, 6.24], [.5, 6.3], [0, 6.3]], [[.76, 5.12], [.82, 5.12], [.88, 5.2], [.85, 5.32], [1.14, 5.77], [1.14, 5.97], [.72, 6.1], [.72, 6.24], [.5, 6.3], [0, 6.3]], [[.76, 5.12], [.82, 5.12], [1.14, 5.8], [1.14, 6], [.6, 6.28], [0, 6.3]]);
  s.add(metric(square(P)), 'marble', { tint: t }); s.add(metric(square(Q)), 'marble', { tint: t });
  for (let k = 0; k < 4; k++) { const g = blank(); face(g, l ? [[-.8, 4.2, .8], [.8, 4.2, .8], [.8, 5.14, .8], [-.8, 5.14, .8]] : [[-.79, 4.22, .79], [.79, 4.22, .79], [.79, 5.12, .79], [-.79, 5.12, .79]]); s.add(put(signs(g, 4.2, 5.14, 'middle', k * .97 + .4), { rot: [0, k * PI / 2, 0] }), 'glyph', { tint: t }); if (!l) s.add(put(raise([[-.5, .95], [.5, .95], [.5, 3.75], [-.5, 3.75]], [[0, 0], [.05, .06], [.12, .06], [.17, .0]], { cap: false }), { at: [0, 0, 0] }), 'marble', { rot: [0, k * PI / 2, 0], at: [sin(k * PI / 2) * .74, 0, cos(k * PI / 2) * .74], tint: t }); if (l < 2) s.add(put(sunDisc(l, .34, { deep: .07, seg: 18 }), { at: [0, 3.1, .745] }), 'marble', { rot: [0, k * PI / 2, 0], tint: t }); }
  s.add(lathe(by(l, [[.46, 6.24], [.36, 6.34], [.53, 6.6], [.56, 6.78], [.5, 7.0], [.34, 7.18], [0, 7.26]], [[.4, 6.24], [.55, 6.7], [.36, 7.14], [0, 7.26]], [[.4, 6.2], [.55, 6.75], [0, 7.26]]), by(l, 16, 9, 5), { hard: 70 }), 'marble', { tint: t });
  crust(s, l, 14, 1.12);
  return s.shade({ reach: 1, dark: .26 });
});

// A doorway 3 m clear and 4.1 m high; the frieze runs on over it, and a sun sits on the lintel, on both sides.
parts.temple_wall_door = levels(l => {
  const s = new Shape(), t = white({ seed: 73, tide: 0 }), top = 4.12;
  for (const back of [false, true]) {
    const f = back ? turned : m => m;
    run(s, l, -3, -1.86, t, { back, seed: 23 + back, high: false }); run(s, l, 1.86, 3, t, { back, seed: 25 + back, high: false }); run(s, l, -3, 3, t, { back, seed: 27 + back, plinth: false });
    laid(s, l, [...courses(-2.62, -1.86, .6, 4.02, { seed: 8, w: 1.1 }), ...courses(1.86, 2.62, .6, 4.02, { seed: 9, w: 1.1 })], T0, t, { seed: 17 + back, back });
    if (l < 2) for (const e of [-1, 1]) s.add(f(strip(min(e * 3, e * 2.6), max(e * 3, e * 2.6), .56, by(l, 4.1, 4.2), .52)), 'marble', { tint: t });
    // the frame: two fasciae round the opening
    const door = (w, h) => [[-w, 0], [-w, h], [w, h], [w, 0]], F = [[1.5, top, .5], ...(l > 1 ? [] : [[1.56, top + .06, .56], [1.68, top + .18, .56], [1.7, top + .2, .62], [1.84, top + .34, .62]]), [1.88, top + .38, T0 - .06]];
    const fr = blank(); for (let k = 0; k + 1 < F.length; k++) { const A = door(F[k][0], F[k][1]), B1 = door(F[k + 1][0], F[k + 1][1]); for (let j = 0; j < 3; j++) face(fr, [[...A[j], F[k][2]], [...A[j + 1], F[k][2]], [...B1[j + 1], F[k + 1][2]], [...B1[j], F[k + 1][2]]]); }
    s.add(f(l ? fr : split(fr, 1.4)), 'marble', { tint: t });
    if (l < 2) { s.add(f(put(sunDisc(l, .46, { deep: .12, seg: 22 }), { at: [0, 4.72, .5] })), 'marble', { tint: mul(IVORY, .97) }); for (const e of [-1, 1]) for (let k = 0; k < 3; k++) s.add(f(put(raise(wave(max(l, 1), .42, .4), [[0, 0], [.03, .09]]), { at: [e * (.55 + k * .44), 4.5, .5], scale: [e, 1, 1] })), 'marble', { tint: t }); }
  }
  // the inside of the opening
  const m = blank(), z = .5; for (const e of [-1, 1]) face(m, e < 0 ? [[-1.5, 0, z], [-1.5, 0, -z], [-1.5, top, -z], [-1.5, top, z]] : [[1.5, 0, -z], [1.5, 0, z], [1.5, top, z], [1.5, top, -z]]); face(m, [[-1.5, top, z], [-1.5, top, -z], [1.5, top, -z], [1.5, top, z]]); s.add(l ? m : split(m, 1.1), 'marble', { tint: t });
  s.add(lid(-3, 3, 6), 'marble', { tint: t }); for (const e of [-1, 1]) s.add(endOf(PROFILE(l), e * 3, e), 'marble', { tint: t });
  return s.shade({ reach: 1.2, dark: .24 });
});

// A low parapet: a row of sun discs that carry a rail. One has fallen out.
parts.temple_balustrade = levels(l => {
  const s = new Shape(), t = white({ seed: 79, tide: 0, foot: .2 });
  const base = l > 1 ? box(4, .2, .5) : hewn(4, .2, .52, { cell: by(l, .8, 0), bevel: .03, seed: 2 }), rail = l > 1 ? box(4, .2, .46) : hewn(4, .2, .46, { cell: by(l, .5, 0), bevel: .035, seed: 5, amp: .14 });
  s.add(base, 'marble', { tint: t }); s.add(rail, 'marble', { at: [0, .84, 0], tint: t });
  for (const e of [-1, 1]) s.add(l > 1 ? box(.34, .66, .36) : hewn(.34, .66, .36, { cell: 0, bevel: .03 }), 'marble', { at: [e * 1.83, .19, 0], tint: t });
  for (let k = 0; k < 5; k++) { if (k === 3) continue; const x = -1.32 + k * .66, d = l > 1 ? put(lathe([[0, -.1], [.33, -.09], [.33, .09], [0, .1]], 6, { hard: 30 }), { rot: [PI / 2, 0, 0] }) : merge(sunDisc(l, .33, { deep: .06, seg: 14, z: .04 }), turned(sunDisc(l, .33, { deep: .06, seg: 14, z: .04 })), put(lathe([[.33, -.045], [.33, .045]], 14), { rot: [PI / 2, 0, 0] })); s.add(d, 'marble', { at: [x, .52, 0], tint: t }); }
  if (!l) s.add(merge(sunDisc(0, .33, { deep: .06, seg: 14, z: .04 }), put(lathe([[.33, -.045], [.33, .045]], 14), { rot: [PI / 2, 0, 0] })), 'marble', { at: [.85, .1, .56], rot: [-PI / 2 + .12, .4, 0], tint: t });
  return s.shade({ reach: .7, dark: .26 });
});

/* ================================================================ steps */
// The edge of a paved floor: three low steps climbing toward -z, 45 cm in all, worn hollow by feet.
const worn = (x, y, z) => [x, y - .03 * smooth(.35, -.2, noise(x * .55, 1, z * .3, 9)) * smooth(.08, .15, y), z];
parts.temple_steps = levels(l => {
  const s = new Shape(), t = white({ seed: 83, tide: 0, foot: .1, dust: .75 }), Z = [1.15, .72, .29, -1.15];
  if (l > 1) { const P = [[1.15, 0], [1.15, .15], [.72, .15], [.72, .3], [.29, .3], [.29, .45], [-1.15, .45], [-1.15, 0]]; s.add(moulding(P, -3, 3, 1), 'marble', { tint: t }); for (const e of [-1, 1]) s.add(put(plate(P.map(([z, y]) => [-e * z, y])), { rot: [0, e * PI / 2, 0], at: [e * 3, 0, 0] }), 'marble', { tint: t }); return s.shade({ reach: .8 }); }
  for (let j = 0; j < 3; j++) { const r = rng(j + 4), n = 4, d = j < 2 ? .7 : 1.44; let x = -3; for (let k = 0; k < n; k++) { const e = k === n - 1 ? 3 : -3 + 6 * (k + 1 + (r() - .5) * .4) / n, w = e - x; s.add(warp(put(hewn(w, .17, d, { bevel: .022, cell: by(l, .85, 0), seed: j * 5 + k, amp: .05, at: .08, reach: .3, wave: .004 }), { at: [x + w / 2, j * .15 - .02, Z[j] - d / 2] }), l ? (a, b, c) => [a, b, c] : (a, b, c) => { const q = worn(a, b - j * .15, c); return [q[0], q[1] + j * .15, q[2]]; }, 30), 'marble', { tint: (...a) => mul(t(...a), .88 + .24 * noise(j * 3.3, k * 5.1, 1, 3)) }); x = e; } }
  return s.shade({ reach: .6, dark: .3 });
});

// Nine steps between two cheeks, climbing toward -z to a landing that leads nowhere: 1.8 m high, scenery.
parts.temple_stair = levels(l => {
  const s = new Shape(), t = white({ seed: 89, tide: 0, dust: .8 }), n = 9, rise = .2, go = .36, z0 = 2.3, pts = [];
  for (let k = 0; k < n; k++) { pts.push([z0 - k * go, k * rise], [z0 - k * go, (k + 1) * rise]); } pts.push([-2.3, n * rise], [-2.3, 0]);
  const P = l > 1 ? [[z0, 0], [z0 - (n - 1) * go, n * rise], [-2.3, n * rise], [-2.3, 0]] : pts;
  s.add(moulding(P, -2.2, 2.2, by(l, 6, 1), { hard: 20, bow: l ? null : (x, k, [z, y]) => [z + (k % 2 && k < 18 ? .03 * smooth(.1, .6, noise(x * 1.4, k, 2, 4)) * -1 : 0), y - (y > .1 && k > 0 ? .03 * smooth(1.5, 0, abs(x + .2 * sin(k))) : 0)] }), 'marble', { tint: t });
  for (const e of [-1, 1]) {
    const o = [[z0 + .35, 0], [z0 + .35, .72], ...(l > 1 ? [] : [[z0 + .1, .82]]), [-.9, 2.5], [-2.32, 2.5], [-2.32, 0]];
    for (const f of [-1, 1]) s.add(put(raise(o.map(([z, y]) => [-f * z, y]), by(l, [[0, 0], [0, .24], [.04, .28]], [[0, 0], [0, .28]]), { hard: 24 }), { rot: [0, f * PI / 2, 0], at: [e * 2.48, 0, 0] }), 'marble', { tint: t });
    if (l < 2) s.add(put(merge(...[1, -1].map(q => put(raise(wave(l, 1.0, .9), by(l, [[0, 0], [0, .15], [.04, .2]], [[0, 0], [.02, .2]])), { scale: [q, 1, 1], rot: [0, q > 0 ? 0 : PI, 0] }))), { rot: [0, -PI / 2, 0], at: [e * 2.48, .66, z0 - .72 + .02] }), 'marble', { tint: t });
  }
  return s.shade({ reach: 1, dark: .26 });
});

/* ================================================================ what columns carry */
// The beam of the first order in section (z, y from its own foot): two fasciae, a row of signs, a crown. 1.2 m high.
const BEAM = [[.46, 0], [.46, .3], [.5, .32], [.5, .56], [.54, .58], [.54, .62]], BEAMTOP = [[.54, 1.0], [.6, 1.03], [.64, 1.12], [.64, 1.2]];
function beam(s, l, x0, x1, tint, { at = [0, 0, 0], seed = 1, wear = 1, bed = 1, ends = [1, 1], rows = 'small' } = {}) {
  const nx = max(1, round((x1 - x0) / by(l, .45, 2.5, 99))), low = l > 1 ? [[.46, 0], [.54, .62]] : l ? [BEAM[0], BEAM[1], BEAM[3], BEAM[5]] : BEAM, up = l > 1 ? [[.54, 1.0], [.64, 1.2]] : l ? [BEAMTOP[0], BEAMTOP[2], BEAMTOP[3]] : BEAMTOP;
  const bite = (x, k, [z, y], e = 1) => { const c = e * lost(x, y > 1 ? 1.2 : y < .6 ? 0 : -1); return [z - c * .17, y < .1 ? y + c * .1 : y > 1.1 ? y - c * .1 : y]; }, rim = x => smooth(0, .3, min(x - x0, x1 - x)), lost = (x, y) => y < 0 ? 0 : wear * (y ? bed : 1) * smooth(.24, .36, noise(x * .9 + seed, y * 1.4, seed, seed));
  for (const back of [false, true]) { const f = back ? turned : m => m, [a, b] = back ? [-x1, -x0] : [x0, x1], o = l ? {} : { bow: (x, k, p) => bite(back ? -x + 40 : x, k, p, rim(back ? -x : x)) };
    s.add(f(moulding(low, a, b, nx, o)), 'marble', { tint, at }); s.add(f(signs(moulding([[.54, .62], [.54, 1.0]], a, b, nx, o), .62, 1.0, rows, seed * .7)), 'glyph', { tint, at }); s.add(f(moulding(up, a, b, nx, o)), 'marble', { tint, at }); }
  const flat = (y, z) => grid((u, v) => { const x = lerp(x0, x1, u), q = v < .5 ? 1 : -1, c = l ? 0 : rim(x) * lost(q > 0 ? x : x + 40, y); return [x, y > 1 ? y - c * .1 : y + c * .1, (z - c * .17) * q]; }, nx, 1, { w: x1 - x0, h: z * 2 });
  s.add(flat(1.2, .64), 'marble', { tint, at }); s.add(flip(flat(0, .46)), 'marble', { tint: (...a) => mul(tint(...a), .85), at });
  const P = [...(l > 1 ? [[.46, 0], [.54, .62]] : BEAM), ...(l > 1 ? [[.54, 1], [.64, 1.2]] : BEAMTOP)];
  if (ends[0]) s.add(endOf(P, x0, -1), 'marble', { tint, at }); if (ends[1]) s.add(endOf(P, x1, 1), 'marble', { tint, at });
}
parts.temple_architrave = levels(l => {
  const s = new Shape(); beam(s, l, -2.49, 2.49, white({ seed: 97, tide: 0, foot: 0 }), { seed: 3, wear: .9 });
  if (!l) for (const back of [0, 1]) for (const x of [-1.6, 1.6]) s.add(put(sunDisc(1, .2, { deep: .07 }), { at: [x, .8, .54] }), 'marble', { rot: [0, back * PI, 0], tint: white({ tide: 0, foot: 0 }) });
  return s.shade({ reach: .8, dark: .3, ground: false });
});

// Three of the second order, 6.4 m apart, still carrying their beam and a cornice that is gone at the one end: 16 m tall,
// a silhouette for half a kilometre. The sky's side and the city's are alike.
const GAP = 6.4;
parts.colonnade_run = levels(l => {
  const s = new Shape(), t = white({ seed: 101, foot: .6 });
  for (let j = -1; j < 2; j++) {
    const base = baseB(l), cap = capitalB(l ? l : .5);
    s.add(base, 'marble', { at: [j * GAP, 0, 0], tint: t }); s.add(cap, 'marble', { at: [j * GAP, B.neck, 0], rot: [0, j * .13, 0], tint: t });
    const tt = white({ seed: 101 + j, foot: .6 }); shaftB(s, l ? l : .5, tt, { seed: 20 + j * 3, at: [j * GAP, 0, 0] }); if (l < 2) s.add(skirt(1.35, 1.75, .3, by(l, 18, 9), { seed: 50 + j }), 'salt', { at: [j * GAP, 0, 0], tint: salted(9) });
  }
  // the beam, 1.5 times the first order's; two stones, one of them cracked through and sagging
  const big = new Shape(), T1 = white({ seed: 105, tide: 0, foot: 0 }); beam(big, l, -GAP * .72, 0, T1, { seed: 5, wear: 1.2, bed: .15, rows: 'middle' }); s.join(big, { at: [0, B.h - .02, 0], scale: [1.5, 1.5, 1.5] });
  const two = new Shape(); beam(two, l, .01, GAP * .7, T1, { seed: 8, wear: 1.4, bed: .3, rows: 'middle' }); s.join(two, { at: [0, B.h - .02, 0], rot: [0, 0, 0], scale: [1.5, 1.5, 1.5] });
  // the cornice: whole over the first span, breaking off over the second
  const y = B.h + 1.74, C = by(l, [[.86, 0], [.92, .08], [.86, .14], [.95, .36], [1.12, .6], [1.36, .76], [1.36, 1.0], [1.28, 1.1], [.8, 1.1]], [[.86, 0], [.86, .14], [1.0, .45], [1.36, .76], [1.36, 1.1], [.8, 1.1]], [[.86, 0], [1.36, .76], [1.36, 1.1], [.8, 1.1]]), end = x => 2.6;
  for (const back of [false, true]) { const [a, b] = back ? [-2.9, GAP * 1.08] : [-GAP * 1.08, 2.9], e = back ? turned : m => m; s.add(e(moulding(C.map(([z, h]) => [z, h + y]), a, b, by(l, 30, 6, 1), { bow: l ? null : (x, k, [z, h]) => { const X = back ? -x : x, c = 1.1 * smooth(.12, .5, noise(X * .8 + back * 9, 2, back * 5, 13)) * (k > 7 ? 0 : k >= 5 ? 1 : k === 4 ? .5 : 0), p = k >= 3 && k <= 5 ? -.07 * (1 - abs(sin(x * PI / .55))) : 0; return [z - c * .4 + p, h - (k === 7 ? c * .15 : 0)]; } })), 'marble', { tint: T1 }); }
  s.add(lid(-GAP * 1.08, 2.9, y + 1.095, .86), 'marble', { tint: T1 }); const ring_ = C.map(([z, h]) => [z, h + y]); s.add(endOf(ring_, -GAP * 1.08, -1), 'marble', { tint: T1 }); s.add(l ? endOf(ring_, 2.9, 1) : put(raise([[-1.3, y], [1.3, y], [1.3, y + .9], [.4, y + 1.06], [-1.3, y + 1.0]], [[0, -.3], [.12, .25], [.3, .5]], { hard: 10 }), { rot: [0, PI / 2, 0], at: [2.9, 0, 0] }), 'marble', { tint: l ? T1 : fresh(3) });
  if (l < 2) { for (const [x, h, w, a] of [[4.1, .5, 1.1, .2], [5.6, .42, .8, -.3]]) s.add(hewn(w, h, 1.5, { cell: by(l, .5, 0), amp: .2, seed: x * 3 | 0 }), 'marble', { at: [x, y, .05], rot: [0, a, 0], tint: T1 }); s.add(hewn(1.9, .8, 1.1, { cell: by(l, .6, 0), amp: .25, seed: 7 }), 'marble', { at: [3.3, -.1, 1.7], rot: [.1, .5, .16], tint: white({ tide: 0 }) }); rubble(s, [[4.4, 1.5, .3], [2.4, 1.1, .24], [3.6, -1.6, .3], [-1.6, 1.7, .2]], fresh(2), 4); }
  return s.shade({ reach: 2, dark: .26 });
});

/* ================================================================ the pavilion */
// Outer and inner skin of something built of cells, some of them gone: skin(u, v, side) -> point; keep(i, j) says which stand.
function shell(fn, nu, nv, keep, { closed = true, hard = 40, rim = true } = {}) {
  const P = (i, j, o) => fn(i / nu, j / nv, o), a = blank(), b = blank(), c = blank(), has = (i, j) => j >= 0 && j < nv && (closed || (i >= 0 && i < nu)) && keep(((i % nu) + nu) % nu, j);
  const q = (m, l) => { face(m, l); };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (has(i, j)) {
    q(a, [P(i, j, 1), P(i + 1, j, 1), P(i + 1, j + 1, 1), P(i, j + 1, 1)]); q(b, [P(i + 1, j, 0), P(i, j, 0), P(i, j + 1, 0), P(i + 1, j + 1, 0)]);
    if (rim) { if (!has(i + 1, j)) q(c, [P(i + 1, j, 1), P(i + 1, j, 0), P(i + 1, j + 1, 0), P(i + 1, j + 1, 1)]); if (!has(i - 1, j)) q(c, [P(i, j, 0), P(i, j, 1), P(i, j + 1, 1), P(i, j + 1, 0)]); if (!has(i, j + 1)) q(c, [P(i, j + 1, 1), P(i + 1, j + 1, 1), P(i + 1, j + 1, 0), P(i, j + 1, 0)]); if (!has(i, j - 1)) q(c, [P(i, j, 0), P(i + 1, j, 0), P(i + 1, j, 1), P(i, j, 1)]); }
  }
  return [normals(tidy(a), hard), normals(tidy(b), hard), tidy(c)];
}
// A small column for the pavilion, the niche and the like: h metres tall, r its radius.
function slim(l, h, r, { flutes = 10 } = {}) {
  const c = r * 2.1; if (l > 1) return lathe([[r * 1.4, 0], [r, r], [r * 1.08, h - c], [r * 1.75, h - r * .7], [r * 1.6, h]], 5, { hard: 30 });
  const m = [lathe(by(l, [[r * 1.5, 0], [r * 1.5, r * .3], [r * 1.35, r * .42], [r * 1.42, r * .62], [r * 1.05, r * .85], [r * .9, r]], [[r * 1.5, 0], [r * 1.42, r * .5], [r * .9, r]]), by(l, 14, 8), { hard: 40 }), upright(fluted([[r * .85, r, 0], [r * 1.2, r, 1], [h - c - r * .3, r * 1.1, 1], [h - c, r * 1.1, 0]], flutes, by(l, 2, 1), r * .13, { wear: .4, seed: h * 7 | 0 }))];
  m.push(lathe(by(l, [[r * 1.1, h - c], [r * 1.26, h - c + r * .1], [r * 1.14, h - c + r * .22], [r * 1.5, h - r * 1.05], [r * 1.3, h - r * .5]], [[r * 1.1, h - c], [r * 1.5, h - r], [r * 1.3, h - r * .5]]), by(l, 12, 7), { hard: 40 }));
  if (!l) m.push(round_(petal(r * 1.12, h - c + r * .2, { len: r * 1.35, wide: r * .44, lean: .1, curl: 1.9, nv: 2, thick: .04, keel: .02 }), 7));
  m.push(lathe([[r * 1.2, h - r * .5], [r * 1.66, h - r * .42], [r * 1.66, h - .04], [r * 1.6, h], [0, h]], by(l, 14, 8), { hard: 30 })); return merge(m);
}
// Eight columns round a floor 6.6 m across under a dome that has fallen in on the one side (toward +x, a little to the front);
// one steps in between any two of them. A bronze sun hangs on under its eye.
parts.temple_rotunda = levels(l => {
  const s = new Shape(), t = white({ seed: 107, tide: 0, dust: .8 }), R = 3.55, H = 4.5, n = 8, seg = by(l, 40, 24, 8), gone = 2;
  s.add(boxUV(lathe(l > 1 ? [[4.4, 0], [4.35, .14], [0, .14]] : [[4.45, 0], [4.45, .06], [4.4, .08], [4.12, .08], [4.12, .14], [4.06, .16], [2.6, .16], [2.56, .14], [1.3, .15], [0, .15]], seg, { hard: 24 })), 'marble', { tint: (x, y, z, nx, ny, nz) => { const r = hypot(x, z), c = t(x, y, z, nx, ny, nz); return ny > .5 && r < 2.6 && r > 1.2 ? mul(c, [.8, .77, .72]) : c; } });
  for (let k = 0; k < n; k++) { const a = (k + .5) / n * TAU, at = [sin(a) * R, .14, cos(a) * R]; if (k === gone) { if (l < 2) { const f = fracture(1.5, { tilt: [.5, -.3], tongue: .3, seed: 6, size: .3 }); s.add(upright(fluted([[0, .42, 0], [.3, .3, 1], [1.6, .31, 1]], 10, by(l, 2, 1), .04, { top: f, seed: 3 })), 'marble', { at, tint: t }); s.add(broken(f, () => .29, by(l, 20, 10), by(l, 3, 1)), 'marble', { at, tint: fresh(3) }); } continue; } s.add(slim(l, H - .14, .3), 'marble', { at, rot: [0, a, 0], tint: t }); }
  // the ring they carry, whole but for a bite over the lost column
  const arc = (gone + .5) / n, near = u => { let d = abs(u - arc); return min(d, 1 - d); }, prof = l > 1 ? [[3.98, 4.5], [4.3, 5.7]] : [[3.92, 4.5], [3.92, 4.74], [3.98, 4.78], [3.98, 5.3], [4.06, 5.34], [4.04, 5.42], [4.34, 5.62], [4.34, 5.78], [4.26, 5.84]], pin = l > 1 ? [[3.16, 4.5], [3.16, 5.7]] : [[3.18, 4.5], [3.18, 4.74], [3.12, 4.78], [3.12, 5.3], [3.1, 5.34], [3.1, 5.42], [3.1, 5.62], [3.1, 5.78], [3.1, 5.84]];
  const N = by(l, 32, 24, 8), lost = by(l, .068, .068, .07), ko = i => near((i + .5) / N) > lost;
  const [o, i, c] = shell((u, v, side) => { const k = round(v * (prof.length - 1)), [r, y] = (side ? prof : pin)[k], a = u * TAU, q = l ? 0 : smooth(.12, .07, near(u)) * noise(u * 40, k, side, 4) * .12; return [sin(a) * (r + q), y, cos(a) * (r + q)]; }, N, prof.length - 1, i => ko(i), { hard: 34 });
  const F = m => ({ ...m, uv: m.uv.map((v, k) => k & 1 ? m.p[(k >> 1) * 3 + 1] : atan2(m.p[(k >> 1) * 3], m.p[(k >> 1) * 3 + 2]) * 4) });
  s.add(boxUV(o), 'marble', { tint: t }); s.add(boxUV(i), 'marble', { tint: t }); s.add(boxUV(c), 'marble', { tint: fresh(4) });
  if (l < 2) for (let k = 0; k < 7; k++) { const a = arc * TAU + (k + 1) / 8 * TAU; s.add(put(sunDisc(max(l, 1), .19, { deep: .06 }), { at: [0, 5.04, 3.985] }), 'marble', { rot: [0, a, 0], tint: t }); }
  // the dome: ribs outside, sun rays inside, an open eye; the breach runs from the eye to the ring
  const nu = by(l, 32, 32, 8), nv = by(l, 7, 4, 3), eye = 12 * RAD, D = (u, v, side) => { const i = round(u * nu), j = round(v * nv), g = near(u), jag = l > 1 ? 0 : smooth(.2, .13, abs(g - .11 - .1 * v)) * .8, e = lerp(0, PI / 2 - eye, clamp(v + (j && j < nv ? jag * noise(i * 1.7, j * 2.3, 1, 7) / nv : 0))), a = (u + jag * noise(i * 2.1, j * 1.9, 5, 8) / nu) * TAU, gore = l > 1 ? 0 : i % 2 ? .24 : 0, r = side ? 3.95 - gore * cos(e) ** .7 : 3.6 - (gore ? .1 : 0); return [sin(a) * r * cos(e), 5.82 + sin(e) * r * .86, cos(a) * r * cos(e)]; };
  const breach = (i, j) => { const u = (i + .5) / nu, v = (j + .5) / nv; return near(u) > .1 + .11 * v + (l ? 0 : .055 * noise(j * .9, 3, u < arc ? 1 : 5, 9)); };
  const [d0, d1, d2] = shell(D, nu, nv, breach, { hard: 20 }); s.add(boxUV(d0), 'marble', { tint: t }); s.add(boxUV(d1), 'marble', { tint: (x, y, z, nx, ny, nz) => mul(t(x, y, z, nx, ny, nz), [.92, .86, .78]) }); s.add(boxUV(d2), 'marble', { tint: fresh(6) });
  if (l < 2) { s.add(lathe([[.72, 9.12], [.98, 9.14], [1.0, 9.26], [.78, 9.3], [.72, 9.12]], by(l, 20, 10), { hard: 20 }), 'verdigris', {});
    for (const [x, z, w, yaw, tx] of [[2.2, 1.7, 1.3, .3, .3], [3.5, .4, 1.1, 1.1, -.2], [4.3, 1.5, .9, 2, .24], [3.1, 2.9, 1, -.6, .16]]) s.add(hewn(w, .36, w * .8, { cell: by(l, .4, 0), amp: .16, seed: w * 9 | 0, hard: 24 }), 'marble', { at: [x, x * x + z * z < 16 ? .12 : -.04, z], rot: [tx, yaw, tx * .6], tint: t }); rubble(s, [[2.9, 1.1, .3], [1.5, 2.3, .22], [4.7, .7, .25], [3.9, 2.4, .2], [2.6, .2, .24]], fresh(8), 5); }
  return s.shade({ reach: 2.2, dark: .24 });
});

/* ================================================================ the arch over the avenue */
// 14 m wide, 12.6 m high, 4 m deep; one drives through its opening of 7 m, 8.8 m high to the crown. One shoulder is gone (+x).
parts.temple_arch = levels(l => {
  const s = new Shape(), t = white({ seed: 109, foot: .6, size: 1.4 }), W = 7, w = 3.5, sp = 5.3, D = 1.8, na = by(l, 18, 10, 6), top = 10.9;
  const ar = Array.from({ length: na + 1 }, (_, k) => { const a = PI * (1 - k / na); return [cos(a) * w, sp + sin(a) * w]; });
  const crest = l > 1 ? [[W - .2, 9.2], [5.75, 9.6], [5.65, 11.9], [-W + .2, 11.95]] : [[W - .2, 8.9], [W - .5, 9.35], [6.15, 9.5], [6.0, 10.3], [5.8, 10.5], [5.78, 11.52], [4.9, 11.6], [4.7, 11.95], [-W + .2, 11.95]];
  // body, front and back: the piers and what is over the arch, with the opening cut out
  const body = plate([[-W + .2, 0], [-w, 0], ...ar, [w, 0], [W - .2, 0], ...crest.slice(0, -1), [-W + .2, 11.95]]), bodyS = by(l, 0, 0, 1) ? body : split(body, by(l, 2.9, 5));
  const tb = (x, y, z, nx, ny, nz) => t(x, y, z, nx, ny, nz);
  for (const back of [0, 1]) { const f = back ? m => put(m, { scale: [-1, 1, 1], rot: [0, PI, 0] }) : m => m; s.add(f(put(bodyS, { at: [0, 0, D] })), 'marble', { tint: tb }); }
  // its broken crest and sides
  { const o = [[W - .2, 0], ...crest, [-W + .2, 0]], m = blank(); for (let k = 0; k + 1 < o.length; k++) face(m, [[o[k][0], o[k][1], D], [o[k][0], o[k][1], -D], [o[k + 1][0], o[k + 1][1], -D], [o[k + 1][0], o[k + 1][1], D]]); s.add(l > 1 ? m : split(m, by(l, 2, 5)), 'marble', { tint: (x, y, z, nx, ny, nz) => x > 4.6 && y > 8.6 && abs(ny) < 2 ? fresh(3)(x, y, z) : tb(x, y, z, nx, ny, nz) }); }
  // the inside of the opening: coffers of light and dark
  { const o = [[-w, 0], [-w, sp * .5], ...ar, [w, sp * .5], [w, 0]], m = blank(); for (let k = 0; k + 1 < o.length; k++) face(m, [[o[k][0], o[k][1], D], [o[k][0], o[k][1], -D], [o[k + 1][0], o[k + 1][1], -D], [o[k + 1][0], o[k + 1][1], D]]); s.add(l > 1 ? m : split(normals(m, 30), by(l, 1.6, 4)), 'marble', { tint: (...a) => mul(tb(...a), .92) }); }
  for (const back of [0, 1]) {
    const f = m => put(m, { rot: [0, back * PI, 0] }), z = D;
    // a ring of wedge stones, a sun for its keystone
    if (l < 2) { const nw = 13; for (let k = 0; k < nw; k++) { const a0 = PI * k / nw, a1 = PI * (k + 1) / nw, g = .008, e = 3.5, r = 4.3 + (k % 2 ? .0 : .1), P = (a, q) => [cos(a) * q, sp + sin(a) * q], o = [P(a0 + g, e), P(a0 + g, r), P((a0 + a1) / 2, r * 1.004), P(a1 - g, r), P(a1 - g, e), P((a0 + a1) / 2, e)]; s.add(f(put(raise(o, [[0, 0], [.035, .17]], { hard: 24 }), { at: [0, 0, z] })), 'marble', { tint: (...q) => mul(tb(...q), .9 + .2 * noise(k * 3.7, 1, back, 5)) }); }
      s.add(f(put(sunDisc(l, .78, { deep: .2, seg: 22, z: .16 }), { at: [0, sp + 3.98, z] })), 'marble', { tint: tb }); }
    else s.add(f(put(sunDisc(2, .85, { deep: .3 }), { at: [0, sp + 3.98, z] })), 'marble', { tint: tb });
    // two engaged columns on every pier, on one plinth, with a panel of signs between them
    for (const e of [-1, 1]) {
      const lost = (back ? -e : e) > 0; s.add(f(l > 1 ? put(box(3.4, 1.3, .9), { at: [e * 5.25, 0, z + .3] }) : put(merge(hewn(3.4, .3, 1.0, { cell: by(l, 1.1, 0), seed: 3 }), put(hewn(3.24, .96, .8, { cell: 0 }), { at: [0, .28, -.05] }), put(hewn(3.4, .2, 1.0, { cell: by(l, .9, 0), seed: 5 }), { at: [0, 1.2, -.02] })), { at: [e * 5.25, 0, z + .32] })), 'marble', { tint: tb });
      for (const x of [4.15, 6.3]) { if (lost && x > 5 && l > 1) { s.add(f(put(lathe([[.5, 0], [.42, 2.4], [0, 2.3]], 5, { hard: 30 }), { at: [e * x, 1.4, z + .36] })), 'marble', { tint: tb }); continue; } if (lost && x > 5) { const q = fracture(3.4, { tilt: [.4, .5], tongue: .5, seed: 4 + back, size: .4 }); s.add(f(put(merge(upright(fluted([[0, .5, 0], [.4, .4, 1], [2.2, .41, 1], [3.6, .42, 1]], 12, by(l, 2, 1), .05, { top: q, seed: 5 })), broken(q, () => .39, by(l, 24, 10), by(l, 3, 1))), { at: [e * x, 1.4, z + .36] })), 'marble', { tint: tb }); continue; } s.add(f(put(slim(l, 7.85, .42), { at: [e * x, 1.4, z + .36] })), 'marble', { tint: tb }); }
      if (l < 2) { const g = blank(); face(g, [[e * 5.22 - .62, 2.72, z + .05], [e * 5.22 + .62, 2.72, z + .05], [e * 5.22 + .62, 6.66, z + .05], [e * 5.22 - .62, 6.66, z + .05]]); s.add(f(l ? g : split(g, 1.2)), 'glyph', { tint: tb }); const fr = [[e * 5.22 - .74, 2.6], [e * 5.22 + .74, 2.6], [e * 5.22 + .74, 6.78], [e * 5.22 - .74, 6.78]], rm = blank(), A = fr, B1 = inset(fr, .12); for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; face(rm, [[...A[k], z + .1], [...A[q], z + .1], [...B1[q], z + .1], [...B1[k], z + .1]]); face(rm, [[...B1[k], z + .1], [...B1[q], z + .1], [...B1[q], z + .04], [...B1[k], z + .04]]); face(rm, [[...A[k], z], [...A[q], z], [...A[q], z + .1], [...A[k], z + .1]]); } s.add(f(rm), 'marble', { tint: tb }); s.add(f(put(sunDisc(l, .38, { deep: .13, seg: 16, rays: by(l, 12, 0), r1: 1.75 }), { at: [e * 5.22, 7.75, z] })), 'marble', { tint: tb }); }
    }
    // the entablature: stops where the shoulder broke
    const x1 = by(l, 5.75, 5.75, 5.6), a = back ? -x1 : -W, b = back ? W : x1, E = by(l, [[D, 9.25], [D + .82, 9.25], [D + .82, 9.5], [D + .88, 9.54], [D + .88, 9.7], [D + .8, 9.74]], [[D, 9.25], [D + .84, 9.25], [D + .88, 9.7], [D + .8, 9.74]], [[D, 9.25], [D + .84, 9.25], [D + .84, 9.74]]), G = [[D + .8, 9.74], [D + .8, 10.62]], C = by(l, [[D + .8, 10.62], [D + .9, 10.66], [D + .86, 10.76], [D + .98, 11.0], [D + 1.26, 11.18], [D + 1.26, 11.38], [D + 1.18, 11.46], [D, 11.5]], [[D + .8, 10.62], [D + .86, 10.76], [D + 1.26, 11.18], [D + 1.26, 11.42], [D, 11.5]], [[D + .84, 10.62], [D + 1.26, 11.2], [D, 11.5]]);
    const eat = l ? null : (x, k, [q, y]) => { const c = smooth(.24, .34, noise((back ? -x : x) * .75, y > 10.6 ? 3 : 1, back * 4, 17)) * (q > D + .5 ? 1 : 0) * smooth(0, .3, min(x - a, b - x)); return [q - c * (y > 10.9 ? .36 : y > 9.6 ? 0 : .1), y < 9.3 && q > D + .5 ? y + c * .1 : y]; };
    s.add(f(moulding(E, a, b, by(l, 16, 5, 1), { bow: eat })), 'marble', { tint: tb }); s.add(f(signs(moulding(G, a, b, by(l, 8, 5, 1), { bow: eat }), 9.74, 10.62, 'middle', back * 1.7)), 'glyph', { tint: tb }); s.add(f(moulding(C, a, b, by(l, 32, 8, 1), { bow: l ? null : (x, k, p) => { const q = eat(x, k, p); return k >= 2 && k <= 4 ? [q[0] - .05 * (1 - abs(sin(x * PI / .5))), q[1]] : q; } })), 'marble', { tint: tb });
    const prof = [...E, G[1], ...C.slice(1)]; for (const [x, sd] of [[a, -1], [b, 1]]) { const m = plate(prof.map(([q, y]) => [q * -sd, y])); s.add(f(put(m, { rot: [0, sd * PI / 2, 0], at: [x, 0, 0] })), 'marble', { tint: (sd > 0) !== !!back ? fresh(5) : tb }); }
  }
  // what stands on it: waves running to a sun, half of them lost
  const y = 11.9; if (l < 2) { const base = hewn(8.6, .5, 2.2, { cell: by(l, 1.2, 0), seed: 9, amp: .16 }); s.add(base, 'marble', { at: [-1.4, y - .06, 0], tint: tb }); }
  if (l < 2) for (let k = 0; k < 4; k++) { const m = raise(wave(l, 1.05, .92), by(l, [[.03, -.26], [0, -.2], [0, .2], [.05, .26]], [[0, -.25], [0, .25]])), o = plate(wave(l, 1.05, .92)); s.add(put(merge(m, flip(put(o, { at: [0, 0, by(l, -.26, -.25)] }))), { at: [-5.6 + k * 1.02, y + .42, 0] }), 'marble', { tint: tb }); }
  // (far off a plain round disc: a star of few points would be somebody's sign)
  const star = l > 1 ? ring(1.5, 10, { a0: .1, a1: .1 + TAU }) : Array.from({ length: 36 }, (_, k, q = 36) => { const a = (k + .5) / q * TAU, r = k % 2 ? 1.86 - (k * 7 % 5 === 1 ? .34 : 0) : 1.3; return [cos(a) * r, sin(a) * r]; }), rays = raise(star, by(l, [[0, 0], [0, .1], [.06, .15]], [[0, 0], [.03, .15]]), { hard: 20 });
  if (l > 1) s.add(box(8.6, .75, 1.6), 'marble', { at: [-1.4, y - .06, 0], tint: tb });
  const disc = merge(rays, turned(raise(star.map(([a, b]) => [-a, b]), by(l, [[0, 0], [0, .1], [.06, .15]], [[0, 0], [.03, .15]]), { hard: 20 })), sunDisc(l, 1.18, { deep: .2, seg: 20, z: .13 }), turned(sunDisc(l, 1.18, { deep: .2, seg: 20, z: .13 }))); s.add(disc, 'marble', { at: [-.25, y + 1.95, 0], tint: tb });
  if (l < 2) { for (const [x, z, a, h, c, yaw] of [[6.4, 3.4, 1.7, .9, 1.1, .5], [7.4, 2.2, 1.1, .7, .8, -.3], [6.6, -3.3, 1.4, .8, 1, .9]]) s.add(hewn(a, h, c, { cell: by(l, .6, 0), amp: .2, seed: a * 9 | 0 }), 'marble', { at: [x, -.06, z], rot: [.1, yaw, .14], tint: white({ tide: 0 }) }); rubble(s, [[5.6, 3.9, .34], [7.5, 3.4, .28], [5.3, -3.5, .3], [7.4, -2.5, .25]], fresh(6), 7); }
  coral(s, l, [[-6.7, .22, 2.5, .42], [-6.35, 1.38, 2.35, .28], [-6.95, .25, 1.7, .4], [-4.2, .2, 2.62, .3], [6.8, .3, -2.4, .36]]);
  return s.shade({ reach: 2.4, dark: .24 });
});

/* ================================================================ the empty throne, the burner, the basin */
// A niche 5 m wide, 6.5 m high, its front to +z: a half dome cut in rays over a throne nobody sits on.
parts.temple_niche = levels(l => {
  const s = new Shape(), t = white({ seed: 113, tide: 0 }), r = 1.55, sp = 3.35, Z = 1.1, H = 5.35, n = by(l, 18, 10, 6), dim = (...a) => mul(t(...a), .94);
  const ar = Array.from({ length: n + 1 }, (_, k) => { const a = PI * (1 - k / n); return [cos(a) * r, sp + sin(a) * r]; });
  const front = plate([[-2.3, 0], [-r, 0], ...ar, [r, 0], [2.3, 0], [2.3, H], [-2.3, H]]); s.add(put(l ? front : split(front, 1.1), { at: [0, 0, Z] }), 'marble', { tint: t });
  // the hollow: a straight reveal, then half a drum and a quarter ball cut like a shell; drum and ball share one
  // fluting that runs out before the reveal, or daylight shows between them
  const flute = u => l ? 0 : .055 * (1 - abs(sin(u * PI * 8))) * smooth(.05, .4, sin(u * PI));
  const hol = (u, y) => { const a = PI * u, rr = r * (1 - flute(u)); return [-cos(a) * rr, y, .1 - sin(a) * r * .8 * (rr / r)]; };
  s.add(boxUV(grid((u, v) => hol(u, v * sp), by(l, 32, 10, 5), by(l, 3, 1, 1), { hard: 50 })), 'marble', { tint: dim });
  s.add(boxUV(grid((u, v) => { const e = v * PI / 2, a = PI * u, ray = 1 - flute(u) * max(cos(e), 0) ** .5; return [-cos(a) * r * cos(e) * ray, sp + sin(e) * r * ray, .1 - sin(a) * r * .8 * cos(e) * ray]; }, by(l, 32, 10, 5), n / 2, { hard: 40 })), 'marble', { tint: dim });
  { const o = [[-r, 0], ...ar, [r, 0]], m = blank(); for (let k = 0; k + 1 < o.length; k++) face(m, [[o[k][0], o[k][1], Z], [o[k][0], o[k][1], .1], [o[k + 1][0], o[k + 1][1], .1], [o[k + 1][0], o[k + 1][1], Z]]); s.add(boxUV(normals(m, 30)), 'marble', { tint: dim }); }
  // sides, back, a cornice all round
  { const m = blank(), z1 = -1.5; face(m, [[2.3, 0, Z], [2.3, 0, z1], [2.3, H, z1], [2.3, H, Z]]); face(m, [[-2.3, 0, z1], [-2.3, 0, Z], [-2.3, H, Z], [-2.3, H, z1]]); s.add(l ? m : split(m, 1.8), 'marble', { tint: t }); if (l < 2) { const b = blank(); for (const q of courses(-2.3, 2.3, 0, H, { seed: 6 })) stone(b, q, 1.5); s.add(turned(b), 'marble', { tint: t }); } else s.add(turned(put(plate([[-2.3, 0], [2.3, 0], [2.3, H], [-2.3, H]]), { at: [0, 0, 1.5] })), 'marble', { tint: t }); }
  { const C = by(l, [[0, 5.2], [.1, 5.22], [.1, 5.34], [.05, 5.4]], [[0, 5.2], [.1, 5.3], [.05, 5.4]], []), K = by(l, [[.05, 5.96], [.12, 6.0], [.12, 6.1], [.2, 6.26], [.38, 6.4], [.38, 6.56], [.3, 6.62]], [[.05, 5.96], [.12, 6.05], [.38, 6.4], [.38, 6.6]], [[0, 5.2], [.05, 5.96], [.38, 6.4], [.38, 6.6]]), box4 = (P, band) => { const m = blank(); for (let k = 0; k + 1 < P.length; k++) { const c = q => { const x = 2.3 + q[0]; return [[-x, q[1], Z + q[0]], [x, q[1], Z + q[0]], [x, q[1], -1.5 - q[0]], [-x, q[1], -1.5 - q[0]]]; }, A = c(P[k]), B1 = c(P[k + 1]); for (let j = 0; j < 4; j++) face(m, [A[j], A[(j + 1) % 4], B1[(j + 1) % 4], B1[j]]); } return l ? m : split(m, 1.2); };
    if (C.length) { s.add(box4(C), 'marble', { tint: t }); s.add(signs(box4([[.05, 5.4], [.05, 5.96]]), 5.4, 5.96, 'small'), 'glyph', { tint: t }); } s.add(box4(K), 'marble', { tint: t }); { const g = by(l, .29, .37); s.add(put(plate([[-2.3 - g, -Z - g], [2.3 + g, -Z - g], [2.3 + g, 1.5 + g], [-2.3 - g, 1.5 + g]]), { rot: [-PI / 2, 0, 0], at: [0, by(l, 6.61, 6.6), 0] }), 'marble', { tint: t }); } }
  if (l < 2) { for (const e of [-1, 1]) s.add(slim(l, 5.05, .27), 'marble', { at: [e * 1.98, .16, Z + .22], tint: t }); for (const e of [-1, 1]) s.add(hewn(.84, .18, .84, { cell: 0 }), 'marble', { at: [e * 1.98, 0, Z + .24], tint: t });
    s.add(put(merge(...ar.slice(0, -1).map((p, k) => { const q = ar[k + 1], f = 1.12, m = blank(), o = (a, b) => [a[0] * b, sp + (a[1] - sp) * b]; face(m, [[...p, .1], [...q, .1], [...o(q, f), .1], [...o(p, f), .1]]); face(m, [[...o(p, f), 0], [...o(p, f), .1], [...o(q, f), .1], [...o(q, f), 0]]); return m; })), { at: [0, 0, Z] }), 'marble', { tint: t }); s.add(put(sunDisc(l, .42, { deep: .12, seg: 20 }), { at: [0, 5.0, Z + .06] }), 'gold', { tint: [.95, .92, .85] }); }
  // two steps and the throne: a seat between two waves, its back a sun
  const T = by(l, 0, 1, 2); s.add(hewn(2.5, .2, 1.9, { cell: 0 }), 'marble', { at: [0, 0, .2], tint: t }); if (l < 2) s.add(hewn(1.9, .2, 1.3, { cell: 0 }), 'marble', { at: [0, .19, .02], tint: t });
  s.add(hewn(1.0, .5, .82, { cell: l ? 0 : .5, amp: .06 }), 'marble', { at: [0, .38, -.12], tint: t });
  s.add(hewn(1.06, 1.5, .24, { cell: 0 }), 'marble', { at: [0, .38, -.6], tint: t }); s.add(put(merge(sunDisc(T, .62, { deep: .1, seg: 26, rays: by(l, 14, 0, 0), r1: 1.9, z: .06 }), put(lathe([[.62, -.1], [.62, .12]], by(l, 26, 12, 6)), { rot: [PI / 2, 0, 0] })), { at: [0, 2.3, -.55] }), 'gold', { tint: [.92, .9, .84] });
  if (l < 2) { for (const e of [-1, 1]) s.add(put(merge(...[1, -1].map(q => put(raise(wave(l, .84, .62), l ? [[0, 0], [.02, .09]] : [[0, 0], [0, .06], [.02, .09]]), { scale: [q, 1, 1], rot: [0, q > 0 ? 0 : PI, 0] }))), { rot: [0, -PI / 2, 0], at: [e * .5, .8, -.5] }), 'marble', { tint: t });
    s.add(put(skirt(.2, 1.1, .4, by(l, 16, 8), { seed: 8, from: -PI / 2, sweep: PI }), { scale: [1.3, .7, .9] }), 'salt', { at: [.5, .0, 1.1], tint: salted(8) }); }
  return s.shade({ reach: 1.8, dark: .22 });
});

// A burner of bronze on three legs, 2.9 m tall. The fire lies in the bowl under its lid: lamp at y = 1.95.
parts.temple_burner = levels(l => {
  const s = new Shape(), t = white({ seed: 127, tide: 0, foot: .12 }), n = by(l, 20, 12, 6), green = (x, y, z, nx, ny) => { const k = 1 + .25 * fbm(x * 3, y * 2, z * 3, 5), c = mul([1, 1, 1], k); return mix(c, [.32, .3, .28], smooth(1.9, 2.3, y) * smooth(.3, -.4, ny) * .7 + smooth(.1, .5, noise(x * 5, y, z * 5, 3)) * .2); };
  s.add(lathe(l > 1 ? [[.72, 0], [.6, .34], [0, .34]] : [[.78, 0], [.78, .12], [.72, .15], [.62, .15], [.62, .27], [.57, .32], [0, .32]], n, { hard: 28 }), 'marble', { tint: t });
  if (l < 2) for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + PI, leg = [[.34, .32, .055], [.44, .4, .05], [.4, .7, .036], [.3, 1.05, .034], [.36, 1.38, .044], [.5, 1.56, .05]].filter((p, i) => !l || i % 2 === 0 || i === 5); s.add(tube(leg.map(([r, y, w]) => [sin(a) * r, y, cos(a) * r, w]), by(l, 6, 4)), 'verdigris', { tint: green }); if (!l) s.add(put(sunDisc(1, .1, { deep: .03 }), { rot: [0, 0, 0], at: [0, 1.12, .33] }), 'verdigris', { rot: [0, a, 0], tint: green }); }
  else s.add(lathe([[.4, .34], [.26, 1], [.45, 1.5], [0, 1.52]], 4), 'verdigris', { tint: mul([1, 1, 1], .7) });
  if (l < 2) s.add(lathe([[.35, .98], [.385, 1.01], [.35, 1.04], [.35, .98]], n, { hard: 20 }), 'verdigris', { tint: green });
  s.add(lathe(by(l, [[0, 1.4], [.2, 1.42], [.42, 1.52], [.6, 1.7], [.66, 1.84], [.72, 1.86], [.72, 1.92], [.62, 1.92], [.54, 1.78], [0, 1.74]], [[0, 1.4], [.42, 1.52], [.66, 1.84], [.72, 1.9], [.6, 1.9], [0, 1.74]], [[0, 1.4], [.7, 1.9], [0, 1.76]]), n, { hard: 40 }), 'verdigris', { tint: green });
  if (l < 2) { s.add(round_(petal(.5, 1.6, { len: .42, wide: .15, lean: .5, curl: 1.3, nv: by(l, 3, 2), thick: .03, keel: .015 }), by(l, 11, 7)), 'verdigris', { tint: green }); s.add(lathe([[.56, 1.8], [.3, 1.85], [0, 1.87]], by(l, 12, 7)), 'earth', { tint: [.35, .3, .27], glow: (x, y, z) => .55 * smooth(.5, .1, hypot(x, z)) * (.6 + .4 * noise(x * 9, 1, z * 9, 2)) }); }
  // the lid stands on three rods, pierced by nothing but the gap under it; soot on its belly, a sun on its top
  if (l < 2) for (let k = 0; k < 3; k++) { const a = k * TAU / 3; s.add(tube([[sin(a) * .62, 1.9, cos(a) * .62, .024], [sin(a) * .56, 2.22, cos(a) * .56, .024]], 4, { cap: false }), 'verdigris', { tint: green }); }
  s.add(lathe(by(l, [[0, 2.3], [.5, 2.2], [.66, 2.16], [.68, 2.2], [.6, 2.3], [.42, 2.44], [.2, 2.54], [.08, 2.58], [.07, 2.66], [0, 2.66]], [[0, 2.28], [.66, 2.17], [.62, 2.28], [.2, 2.54], [0, 2.66]], [[0, 2.2], [.68, 2.18], [0, 2.66]]), n, { hard: 40 }), 'verdigris', { tint: green });
  s.add(merge(put(lathe([[.17, -.03], [.17, .03]], by(l, 14, 8, 5)), { rot: [PI / 2, 0, 0] }), sunDisc(max(l, 1), .17, { deep: .03, z: .03 }), put(sunDisc(max(l, 1), .17, { deep: .03, z: .03 }), { rot: [0, PI, 0] })), 'gold', { at: [0, 2.8, 0] });
  return s.shade({ reach: .8, dark: .24 });
});

// A basin 5.2 m across, dry: a rim of petals, salt where the water stood, a bowl on a stem in the middle.
parts.temple_basin = levels(l => {
  const s = new Shape(), t = white({ seed: 131, tide: 0, foot: .2 }), n = by(l, 48, 22, 9), scal = (m, k) => l ? m : warp(m, (x, y, z) => { const a = atan2(x, z), r = hypot(x, z), q = r > 1.5 ? 1 + k * smooth(.1, .3, y) * (abs(sin(a * 8)) ** .7 - .8) * smooth(.84, .7, y) * (r > 2.2 ? 1 : 0) : 1; return [x * q, y, z * q]; }, 40);
  s.add(scal(lathe(by(l, [[2.62, 0], [2.62, .1], [2.5, .14], [2.36, .16], [2.42, .34], [2.52, .56], [2.54, .7], [2.62, .72], [2.66, .78], [2.6, .86], [2.3, .87], [2.24, .8], [2.2, .3], [2.0, .14]], [[2.62, 0], [2.6, .12], [2.38, .18], [2.54, .68], [2.66, .78], [2.28, .87], [2.2, .3], [2.0, .14]], [[2.6, 0], [2.42, .3], [2.62, .84], [2.26, .84], [2.1, .14]]), n, { hard: 38 }), .07), 'marble', { tint: (x, y, z, nx, ny, nz) => { const c = t(x, y, z, nx, ny, nz), r = hypot(x, z); return r < 2.3 && y < .7 ? mix(c, mul(c, [.66, .62, .55]), smooth(.7, .5, y)) : c; } });
  s.add(grid((u, v) => { const a = u * TAU, r = 2.24 * (1 - v); return [sin(a) * r, .16 + (l ? 0 : .07 * noise(sin(a) * r * 1.6, 1, cos(a) * r * 1.6, 3)) + (v ? 0 : .06), cos(a) * r]; }, n, by(l, 4, 2, 1), { w: 7.5, h: 2.5 }), 'salt', { tint: (x, y, z) => mul([1.02, 1, .97], .78 + .34 * smooth(.2, 1.9, hypot(x, z)) + .2 * noise(x * 1.7, 1, z * 1.7, 4)) });
  s.add(lathe(by(l, [[.62, .14], [.6, .3], [.36, .42], [.25, .7], [.25, 1.0], [.36, 1.16], [.3, 1.2], [.52, 1.32], [.86, 1.5], [.95, 1.66], [.9, 1.7], [.74, 1.56], [0, 1.48]], [[.62, .14], [.34, .42], [.26, 1.0], [.4, 1.24], [.95, 1.66], [.74, 1.56], [0, 1.48]], [[.55, .1], [.25, .8], [.95, 1.68], [0, 1.5]]), by(l, 20, 11, 6), { hard: 40 }), 'marble', { tint: t });
  if (l < 2) s.add(round_(petal(.4, 1.2, { len: .72, wide: .22, lean: .85, curl: .55, nv: by(l, 4, 2), thick: .05, keel: .03 }), 10), 'marble', { tint: t });
  if (l < 2) s.add(put(sunDisc(l, .3, { deep: .06, seg: 16 }), { rot: [-PI / 2, 0, 0], at: [0, 1.48, 0] }), 'gold', {});
  if (!l) s.add(skirt(2.56, 2.78, .16, 26, { seed: 6 }), 'salt', { tint: salted(3) });
  return s.shade({ reach: 1, dark: .26 });
});

/* ================================================================ the Wheel */
// The ring wall round the altar, radius 92. A gateway is 8 m clear; a pier stands on either side of it (4 to 7.4 m from its
// axis), and the wall begins inside the pier, 5 m from the axis. What is left of the 45 degrees is cut in six pieces alike.
const RING = 92, FROM = asin(5 / RING), PIECE = (PI / 4 - 2 * FROM) / 6, LEN = PIECE * RING, HL = LEN / 2;      // 6.4615 degrees, 10.375 m
const bend = m => { const o = { ...m, p: m.p.slice(), n: m.n.slice() }; for (let k = 0; k < m.p.length; k += 3) { const a = m.p[k] / RING, r = RING + m.p[k + 2], c = cos(a), e = sin(a); o.p[k] = e * r; o.p[k + 2] = c * r - RING; o.n[k] = m.n[k] * c + m.n[k + 2] * e; o.n[k + 2] = m.n[k + 2] * c - m.n[k] * e; } return o; };
const W0 = .92, WP = [[1.25, 0], [1.25, .66], [1.18, .76], [1.06, .82], [1.06, .92], [W0 - .07, .98]], WU = [[W0 - .07, 5.66], [1.04, 5.76], [1.04, 5.88]], WF = [[1.04, 5.88], [1.0, 5.91], [1.0, 7.11], [1.04, 7.14]], WC = [[1.04, 7.14], [1.1, 7.18], [1.1, 7.29], [1.05, 7.34], [1.12, 7.54], [1.27, 7.74], [1.42, 7.84], [1.42, 8.02], [1.34, 8.1], [.9, 8.1]];
const WC1 = [[1.04, 7.14], [1.1, 7.2], [1.07, 7.36], [1.24, 7.7], [1.42, 7.84], [1.42, 8.04], [1.34, 8.1], [.9, 8.1]], WPROF = [...WP, ...WU, [1, 5.91], [1, 7.11], ...WC];
// Plinth, frieze and cornice of the ring wall along [a, b] on the one face.
function hoop(s, l, a, b, t, { back = false, seed = 1, wear = 1, high = true, plinth = true } = {}) {
  const f = m => bend(back ? turned(m) : m), [p, q] = back ? [-b, -a] : [a, b], w = b - a, n = c => max(1, round(w / c)), nose = petals(n(1.04) * 2, w, wear, seed);
  if (plinth) s.add(f(moulding(l > 1 ? [[1.25, 0], [1.1, .85], [W0, .98]] : l ? [WP[0], WP[1], WP[3], WP[5]] : WP, p, q, by(l, n(1.1), 3, 1), { bow: l ? null : (x, k, [z, y]) => [z - (k && k < 4 ? .08 * smooth(.15, .45, noise(x * 1.5, k * .3, 4, seed)) : 0), y] })), 'marble', { tint: t });
  if (!high) return;
  if (l < 2) s.add(f(moulding(l ? [WU[0], WU[2]] : WU, p, q, by(l, 4, 2))), 'marble', { tint: t });
  s.add(f(signs(moulding(l ? [[1.02, 5.7], [1.02, 7.14]] : WF, p, q, by(l, 6, 2, 1)), 5.88, 7.14, 'large', seed * 1.21)), 'glyph', { tint: t });
  s.add(f(moulding(l > 1 ? [[1.04, 7.14], [1.12, 7.5], [1.42, 7.9], [1.42, 8.1], [.9, 8.1]] : by(l, WC, WC1), p, q, by(l, 4 * n(1.04), n(1.3), 1), { bow: l ? null : (x, k, P) => nose(x, k === 0 ? 0 : k, P) })), 'marble', { tint: t });
}
const crown = (l, r) => { const o = [[-r, 0], ...ring(r, by(l, 12, 7, 3), { a0: PI, a1: 0 }).slice(1, -1), [r, 0]], d = .2, m = [raise(o, by(l, [[0, 0], [0, d - .04], [.05, d]], [[0, 0], [0, d]], [[0, 0], [0, d]]), { hard: 24 })]; if (!l) m.push(put(raise([[-r * .5, .1], ...ring(r * .5, 7, { a0: PI, a1: 0, y: .1 }).slice(1, -1), [r * .5, .1]], [[0, 0], [.06, .07]]), { at: [0, 0, d] })); const q = merge(m); return merge(q, turned(q)); };   // half a sun, standing
// Outer face +z: buttress in the middle, signs; inner face: two niches with votive suns. Half suns along its top.
const NICHE = [2.62, .86, .98, 3.35];                         // x, half its width, sill, springing
parts.wheel_wall = levels(l => {
  const s = new Shape(), t = white({ seed: 137, foot: .55, size: 1.2 }), J = [0, 1, 2, 3, 5, 6];
  for (const back of [false, true]) hoop(s, l, -HL, HL, t, { back, seed: 31 + back });
  // outer field, and the buttress before it
  const fieldOf = (rects, back, seed) => { if (l > 1) return; const r = rng(seed); for (const q of rects) { const k = .86 + r() * .22, w = r() * .06, m = blank(); stone(m, q, W0, l ? { g: .02, d: .012 } : { jut: (r() - .5) * .03, g: .032, d: .045 }); s.add(bend(back ? turned(m) : m), 'marble', { tint: (...a) => mul(t(...a), [k, k * (1 - w * .4), k * (1 - w)]) }); } };
  fieldOf(courses(-HL, HL, .98, 5.66, { h: 1.17, w: 2.1, seed: 4 }), false, 5); if (l > 1) s.add(bend(moulding([[W0, .98], [W0, 5.7]], -HL, HL, 1)), 'marble', { tint: t });
  { const P = (x, y, z) => [x, y, z], w0 = .95, w1 = .78, z0 = 1.9, z1 = 1.5, m = blank(), Y = l > 1 ? [0, 5.2] : [0, .9, 1.0, 3.2, 5.2], sec = Y.map((y, k) => { const v = y / 5.2, g = !l && k < 2 ? .16 : l === 1 && k < 2 ? .14 : 0; return [y, lerp(w0, w1, v) + g, lerp(z0, z1, v) + g]; });
    for (let k = 0; k + 1 < sec.length; k++) { const [a, w, z] = sec[k], [b, u, q] = sec[k + 1]; face(m, [P(-w, a, z), P(w, a, z), P(u, b, q), P(-u, b, q)]); face(m, [P(w, a, z), P(w, a, .8), P(u, b, .8), P(u, b, q)]); face(m, [P(-w, a, .8), P(-w, a, z), P(-u, b, q), P(-u, b, .8)]); }
    face(m, [P(-w1, 5.2, z1), P(w1, 5.2, z1), P(w1, 5.74, W0), P(-w1, 5.74, W0)]); face(m, [P(w1, 5.2, z1), P(w1, 5.2, .8), P(w1, 5.74, W0)]); face(m, [P(-w1, 5.2, .8), P(-w1, 5.2, z1), P(-w1, 5.74, W0)]);
    s.add(l ? m : warp(split(m, 1.3), (x, y, z) => { const c = z > 1.3 ? smooth(.2, .5, noise(x * 2 + 3, y * 1.1, z, 6)) * smooth(.45, .75, abs(x)) * .12 : 0; return [x - sign(x) * c, y, z - c]; }, 26), 'marble', { tint: t }); if (l < 2) s.add(put(sunDisc(l, .44, { deep: .12, seg: 20, rays: by(l, 12, 0), r1: 1.75 }), { rot: [-atan2(z0 - z1, 5.2), 0, 0], at: [0, 3.95, lerp(z0, z1, 3.95 / 5.2) - .01] }), 'marble', { tint: t }); }
  // inner field with its niches
  const [nx, nw, sill, sp] = NICHE, na = by(l, 12, 7, 4), pane = [nx - 1.3, nx + 1.3, sill, 4.49];
  fieldOf(courses(-HL, HL, .98, 5.66, { h: 1.17, w: 2.1, seed: 14, holes: l ? [pane, [-pane[1], -pane[0], pane[2], pane[3]]] : [pane, [-pane[1], -pane[0], pane[2], pane[3]]] }), true, 15); if (l > 1) s.add(bend(turned(moulding([[W0, .98], [W0, 5.7]], -HL, HL, 1))), 'marble', { tint: t });
  for (const e of [-1, 1]) {
    const x = e * nx, ar = Array.from({ length: na + 1 }, (_, k) => { const a = PI * (1 - k / na); return [cos(a) * nw, sp + sin(a) * nw]; }), f = m => bend(turned(put(m, { at: [x, 0, 0] })));
    if (l > 1) { s.add(f(put(plate([[-nw, sill], ...ar, [nw, sill]]), { at: [0, 0, W0 + .02] })), 'marble', { tint: [.3, .29, .27] }); continue; }
    s.add(f(put(plate([[-1.3, sill], [-nw, sill], ...ar, [nw, sill], [1.3, sill], [1.3, 4.49], [-1.3, 4.49]]), { at: [0, 0, W0] })), 'marble', { tint: t });
    const H = (u, y, k = 1) => { const a = PI * u; return [-cos(a) * nw * k, y, W0 - sin(a) * .78 * k]; }, dim = (...a) => mul(t(...a), .9);
    s.add(f(boxUV(grid((u, v) => H(u, lerp(sill, sp, v)), by(l, 10, 5), by(l, 2, 1), { hard: 50 }))), 'marble', { tint: dim }); s.add(f(boxUV(grid((u, v) => { const g = v * PI / 2, q = cos(g) * (l ? 1 : 1 - .1 * (round(u * 12) % 2) * cos(g)); return [-cos(PI * u) * nw * q, sp + sin(g) * nw * (l ? 1 : 1 - .1 * (round(u * 12) % 2) * cos(g)), W0 - sin(PI * u) * .78 * q]; }, by(l, 12, 5), by(l, 3, 2), { hard: 30 }))), 'marble', { tint: dim });
    s.add(f(put(plate([[-nw, 0], [nw, 0], [nw * .72, .56], [0, .8], [-nw * .72, .56]]), { rot: [-PI / 2, 0, 0], at: [0, sill, W0] })), 'marble', { tint: t });
    // its arch, standing out; a votive sun on a block, one of them gone
    const rim = blank(); for (let k = 0; k < na; k++) { const O = (p, q) => [p[0] * q, sp + (p[1] - sp) * q], A = ar[k], B1 = ar[k + 1], C = O(A, 1.24), D = O(B1, 1.24); face(rim, [[...A, W0 + .1], [...B1, W0 + .1], [...D, W0 + .1], [...C, W0 + .1]]); face(rim, [[...C, W0 + .1], [...D, W0 + .1], [...D, W0], [...C, W0]]); face(rim, [[...B1, W0 + .1], [...A, W0 + .1], [...A, W0 - .05], [...B1, W0 - .05]]); } s.add(f(normals(rim, 30)), 'marble', { tint: t });
    s.add(f(put(hewn(.95, .34, .5, { cell: 0 }), { at: [0, sill, .52] })), 'marble', { tint: t }); if (e > 0) s.add(f(put(merge(sunDisc(l, .46, { deep: .08, seg: 18, z: .07 }), put(lathe([[.46, -.08], [.46, .07]], by(l, 18, 14)), { rot: [PI / 2, 0, 0] })), { rot: [-.12, 0, .06], at: [.04, sill + .8, .46] })), 'gold', { tint: [.95, .92, .86] }); else if (!l) s.add(f(put(clod(.2, 5), { at: [.1, sill + .42, .55] })), 'marble', { tint: fresh(3) });
  }
  s.add(bend(put(grid((u, v) => [lerp(-HL, HL, u), 0, lerp(.96, -.96, v)], by(l, 4, 2, 1), 1, { w: LEN, h: 1.9 }), { at: [0, 8.09, 0] })), 'marble', { tint: t }); for (const e of [-1, 1]) s.add(bend(endOf(l ? [[1.25, 0], [1.25, .66], [W0, .98], [W0, 5.66], [1.02, 5.88], [1.04, 7.14], [1.42, 7.84], [1.34, 8.1]] : WPROF, e * HL, e)), 'marble', { tint: t });
  for (const k of J) s.add(bend(put(crown(l, k === 5 ? .7 : .72), { at: [-HL + (k + .5) * LEN / 7, 8.06, 0], rot: [0, 0, k === 2 ? .05 : 0] })), 'marble', { tint: t }); if (!l) s.add(bend(put(hewn(.9, .3, .4, { cell: .35, amp: .2, seed: 3 }), { at: [-HL + 4.5 * LEN / 7, 8.02, 0] })), 'marble', { tint: fresh(4) });
  if (l < 2) for (const [e, x] of [[1, -3.2], [1, 3.4], [-1, .4]]) s.add(bend(put(skirt(.3, .72, .3, by(l, 12, 5), { seed: 5 + x, from: -PI / 2, sweep: PI, at: [x, 0] }), { scale: [3, 1, 1], rot: [0, e > 0 ? 0 : PI, 0], at: [x, 0, e * .94] })), 'salt', { tint: salted(5) });
  coral(s, l, [[1.1, .2, 1.5, .34], [1.35, .95, 1.12, .24], [1.55, .3, 1.35, .28], [-4.1, .25, 1.35, .3], [2.2, .85, -1.1, .2], [4.6, .2, -1.3, .3]]);
  return s.shade({ reach: 1.7, dark: .24 });
});

// The same wall with its crown fallen in: 4.5 m high in the middle, whole at both ends, its stones before it (+z).
parts.wheel_wall_fallen = levels(l => {
  const s = new Shape(), t = white({ seed: 139, foot: .55, size: 1.2 }), raw = fresh(6), L = -HL, Y = [.98, 2.15, 3.32, 4.49, 5.66], cutL = [HL, HL, HL, -1.9, -2.5, -3.3], cutR = [HL, HL, HL, 1.5, 2.3, 2.9];
  for (const back of [false, true]) { hoop(s, l, L, HL, t, { back, seed: 41 + back, high: false }); hoop(s, l, L, cutL[4], t, { back, seed: 43 + back, plinth: false, wear: 1.6 }); hoop(s, l, cutR[4], HL, t, { back, seed: 45 + back, plinth: false, wear: 1.6 }); }
  const r = rng(12), course = (j, a, b) => { const n = max(1, round((b - a) / 2)), h = Y[j + 1] - Y[j]; let x = a; for (let k = 0; k < n; k++) { const e = k === n - 1 ? b : a + (b - a) * (k + 1 + (j % 2 ? .25 : -.2)) / n, w = e - x, torn = j > 1 && (e < 2.6 && x > -3), q = .86 + r() * .22; s.add(bend(put(l > 1 ? box(w, h, W0 * 2) : hewn(w, h, W0 * 2, { bevel: by(l, .035, 0), cell: torn && !l ? .55 : 0, amp: .12, at: -.1, reach: .5, seed: j * 9 + k, hard: 24 }), { at: [x + w / 2, Y[j], 0] })), 'marble', { tint: (...a) => mul(t(...a), q) }); x = e; } };
  if (l > 1) { s.add(bend(put(box(LEN, Y[3] - Y[0], W0 * 2), { at: [0, Y[0], 0] })), 'marble', { tint: t }); course(3, L, cutL[3]); course(3, cutR[3], HL); } else { course(0, L, HL); course(1, L, HL); course(2, L, HL); course(3, L, cutL[3]); course(3, cutR[3], HL); }
  const P = l ? [[W0, 5.66], [1.02, 5.88], [1.04, 7.14], [1.42, 7.84], [1.34, 8.1]] : [...WU, [1, 5.91], [1, 7.11], ...WC];
  for (const [a, b, inner] of [[L, cutL[4], 1], [cutR[4], HL, -1]]) { s.add(bend(put(grid((u, v) => [lerp(a, b, u), 0, lerp(.96, -.96, v)], 1, 1), { at: [0, 8.09, 0] })), 'marble', { tint: t }); s.add(bend(endOf(P, inner > 0 ? b : a, inner)), 'marble', { tint: raw }); s.add(bend(endOf(l ? [[1.25, 0], [W0, .98], [W0, 5.66], [1.04, 7.14], [1.42, 7.84], [1.34, 8.1]] : WPROF, inner > 0 ? a : b, -inner)), 'marble', { tint: t }); s.add(bend(flip(put(grid((u, v) => [lerp(a, b, u), 0, lerp(W0, -W0, v)], 1, 1), { at: [0, 5.66, 0] }))), 'marble', { tint: t }); }
  s.add(bend(put(crown(l, .72), { at: [-HL + LEN / 14, 8.06, 0] })), 'marble', { tint: t }); s.add(bend(put(crown(l, .72), { at: [HL - LEN / 14, 8.06, 0], rot: [0, 0, -.06] })), 'marble', { tint: t });
  if (l < 2) { for (const [x, y, z, w, h, d, a, b, c] of [[-1.2, 0, 2.4, 1.7, .95, 1.1, .3, .08, .1], [.8, 0, 2.1, 1.3, .8, 1, -.5, .1, -.14], [-.1, .7, 1.9, 1.5, .7, .9, .9, -.3, .2], [2.4, 0, 2.7, 1.1, .7, .9, 1.2, .12, .1], [-2.6, 0, 2.2, .9, .6, .8, .7, -.1, .1], [.4, 0, -1.9, 1.2, .7, .9, .4, .1, .08], [.9, 4.44, .1, 1.1, .55, 1.2, .2, 0, .06]]) s.add(hewn(w, h, d, { cell: by(l, .5, 0), amp: .09, at: 0, seed: x * 9 + 40 | 0, hard: 26 }), 'marble', { at: [x, y - (y ? 0 : .07), z], rot: [b, a, c], tint: white({ seed: 7, tide: 0 }) }); s.add(put(crown(l, .72), { at: [1.9, .12, 3.5], rot: [-1.35, .5, 0] }), 'marble', { tint: white({ seed: 8, tide: 0 }) }); rubble(s, [[-2, 3.2, .32], [.4, 3.3, .26], [1.6, 1.7, .3], [3.3, 2, .22], [-.4, -2.6, .3], [1.6, -1.7, .24], [-3.4, 1.8, .2]], raw, 9); }
  return s.shade({ reach: 1.7, dark: .24 });
});

// One of the two towers of a gateway, 3.4 m wide, 3.8 deep, 12.3 m tall. Its side toward the gateway is -x: smooth, with the
// groove the slab runs in. The other tower is the same one turned about. Front and back are alike.
const GROOVE = .6;
parts.wheel_pier = levels(l => {
  const s = new Shape(), t = white({ seed: 149, foot: .6, size: 1.2 }), X = 1.7, Z = 1.9, plan = [[-X, Z], [-X, GROOVE], [-X + .18, GROOVE], [-X + .18, -GROOVE], [-X, -GROOVE], [-X, -Z], [X, -Z], [X, Z]].reverse();
  const prism = (o, rings, grow) => { const m = blank(), P = (p, k) => { const [y, g] = rings[k], q = grow(p, g); return [q[0], y, q[1]]; }; for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < o.length; j++) { const A = o[j], B1 = o[(j + 1) % o.length]; face(m, [P(A, k), P(B1, k), P(B1, k + 1), P(A, k + 1)]); } return tidy(normals(m, 24)); };
  const out = ([x, z], g) => [x > 0 ? x + g : x, abs(z) > 1 ? z + sign(z) * g : z], all = ([x, z], g) => [x + sign(x) * g, z + sign(z) * g], rect = [[-X, Z], [-X, -Z], [X, -Z], [X, Z]].reverse();
  const body = prism(plan, by(l, [[0, .34], [.8, .34], [.94, .22], [1.06, .2], [1.16, .1], [5, .05], [9.06, 0]], [[0, .34], [.85, .34], [1.1, .1], [9.06, 0]], [[0, .3], [1.1, .08], [9.06, 0]]), out);
  s.add(l ? body : warp(split(body, 1.9), (x, y, z) => { const e = min(abs(abs(z) - Z), abs(x - X)), c = x > 0 || abs(z) > 1.6 ? smooth(.25, .5, noise(x * 1.2, y * .9, z * 1.2, 8)) * smooth(.3, 0, max(abs(abs(z) - Z), abs(abs(x) - X))) * .1 : 0; return [x - (x > 0 ? c : -0), y, z - sign(z) * c]; }, 26), 'marble', { tint: t });
  const cor = by(l, [[9.06, .02], [9.12, .1], [9.24, .1], [9.3, .04], [9.52, .12], [9.74, .28], [9.84, .4], [10.04, .4], [10.12, .32]], [[9.06, .02], [9.2, .1], [9.32, .05], [9.84, .4], [10.06, .4], [10.12, .32]], [[9.06, .02], [9.84, .4], [10.12, .36]]); s.add(prism(rect, cor, all), 'marble', { tint: t });
  s.add(put(plate(rect.map(([x, z]) => [x * 1.01, z * 1.01])), { rot: [PI / 2, 0, 0], at: [0, 9.07, 0] }), 'marble', { tint: t }); s.add(put(plate(rect.map(([x, z]) => [x + sign(x) * .33, z + sign(z) * .33])), { rot: [-PI / 2, 0, 0], at: [0, 10.12, 0] }), 'marble', { tint: t });
  s.add(put(box(1.9, .34, 1.1, by(l, .04, 0)), { at: [0, 10.1, 0] }), 'marble', { tint: t });
  // its sun: gilded, on a block of waves
  s.add(put(merge(put(lathe([[.92, -.16], [.92, .16]], by(l, 28, 16, 7)), { rot: [PI / 2, 0, 0] }), sunDisc(l, .92, { deep: .13, seg: 28, z: .13 }), turned(sunDisc(l, .92, { deep: .13, seg: 28, z: .13 }))), { at: [0, 11.32, 0] }), 'gold', { tint: [.96, .93, .86] });
  if (l < 2) for (const b of [0, 1]) for (const e of [-1, 1]) s.add(put(merge(raise(wave(l, .74, .62), [[0, 0], [.03, .16]]), turned(plate(wave(l, .74, .62).map(([x, y]) => [-x, y])))), { at: [e * .34, 10.38, .3], scale: [e, 1, 1] }), 'marble', { rot: [0, b * PI, 0], tint: t });
  // on front and back a panel of signs in a frame, a sun over it; the panel leans with the wall, or the wall swallows its
  // lower half and leaves a cut sign that says something else
  for (const b of [0, 1]) {
    const f = m => put({ ...m, p: m.p.map((q, k) => k % 3 === 2 ? q + .1 * max(0, 9.06 - m.p[k - 1]) / 7.9 : q) }, { rot: [0, b * PI, 0] }), z = Z + by(l, .01, .015, .03), o = [[-1.05, 1.75], [1.05, 1.75], [1.05, 6.4], [-1.05, 6.4]], inn = inset(o, .16), g = blank(), fr = blank();
    face(g, inn.map(p => [...p, .015])); s.add(f(put(l ? g : split(g, 1.6), { at: [0, 0, z] })), 'glyph', { tint: t }); if (l > 1) continue;
    for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; face(fr, [[...o[k], -.03], [...o[q], -.03], [...o[q], .1], [...o[k], .1]]); face(fr, [[...o[k], .1], [...o[q], .1], [...inn[q], .1], [...inn[k], .1]]); face(fr, [[...inn[k], .1], [...inn[q], .1], [...inn[q], .01], [...inn[k], .01]]); } s.add(f(put(l ? fr : split(fr, 1.8), { at: [0, 0, z] })), 'marble', { tint: t });
    s.add(f(put(sunDisc(l, .62, { deep: .16, seg: 22, rays: by(l, 14, 0), r1: 1.95 }), { at: [0, 7.75, Z - .02] })), 'marble', { tint: t });
  }
  if (l < 2) s.add(put(skirt(.3, .75, .32, by(l, 14, 6), { seed: 5, from: -PI / 2, sweep: PI }), { scale: [2, 1, 1] }), 'salt', { at: [.1, 0, Z + .2], tint: salted(5) });
  coral(s, l, [[1.5, .25, Z + .4, .36], [1.75, 1.0, Z + .2, .26], [1.95, .3, 1.6, .3], [-1.2, .2, -Z - .42, .3], [-.9, .75, -Z - .32, .2]]);
  return s.shade({ reach: 1.8, dark: .24 });
});

/* ---------- the stones that rise and sink ---------- */
// A slab w x h x t standing on y = 0, alike on both faces: a border, a panel sunk `deep` between y = foot and the border, and
// below that rough stone, wet, which stands in the ground. Returns the depth of the panel's floor.
function slab(s, l, { w, h, t, deep = .25, foot = 1, seed = 1, rim = .4, signs: marks = false, tint }) {
  const X = w / 2, xs = by(l, [-X, -X + .07, -X + rim - .08, -X + rim, -X * .3, X * .3, X - rim, X - rim + .08, X - .07, X], [-X, -X + rim - .06, -X + rim, X - rim, X - rim + .06, X], [-X, X]), ph = h - rim, ys = by(l, [0, foot * .5, foot, foot + .1, lerp(foot, ph, .5), ph - .08, ph, h - .07, h], [0, foot * .9, foot + .1, ph - .06, ph, h], [0, foot, h]);
  const Z = t / 2, inX = x => abs(x) < X - rim + .01 - (l > 1 ? 9 : 0), inY = y => y > foot + .05 && y < ph - .02, f = (i, j) => { let x = xs[i], y = ys[j], z = Z; const edge = i === 0 || i === xs.length - 1 || j === ys.length - 1; if (edge) z -= l ? .02 : .07; else if (inX(x) && inY(y)) z -= deep; if (l > 1) return [x, y, z];
    if (!l) { if (y < foot * .9) z += (noise(x * 1.3, y * 2.1, seed, seed) * .06 - .06) * (edge ? .4 : 1); const near = min(X - abs(x), h - y), c = near < .5 && y > .5 ? smooth(.2, .45, noise(x * .9 + seed * 3, y * .9, 1, seed)) * smooth(.45, 0, near) * .16 : 0; x -= sign(x) * c * (X - abs(x) < .5 ? 1 : 0); y -= h - y < .5 ? c * .8 : 0; } return [x, y, z]; };
  const front = blank(), panel = blank(); for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) { const q = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)], in4 = inX(xs[i]) && inX(xs[i + 1]) && inY(ys[j]) && inY(ys[j + 1]); face(marks && (in4 || l > 1 && j === 1) ? panel : front, q); }
  const rimM = blank(), path = []; for (let j = 0; j < ys.length; j++) path.push(f(xs.length - 1, j)); for (let i = xs.length - 2; i >= 0; i--) path.push(f(i, ys.length - 1)); for (let j = ys.length - 2; j >= 0; j--) path.push(f(0, j));
  for (let k = 0; k + 1 < path.length; k++) { const a = path[k], b = path[k + 1]; face(rimM, [a, [a[0], a[1], -a[2]], [b[0], b[1], -b[2]], b]); }
  const fr = normals(front, 24), M = m => flip({ ...m, p: m.p.map((v, k) => k % 3 === 2 ? -v : v), n: m.n.map((v, k) => k % 3 === 2 ? -v : v).map(v => -v) });
  s.add(fr, 'marble', { tint }); s.add(M(fr), 'marble', { tint }); s.add(normals(rimM, 24), 'marble', { tint });
  if (panel.i.length) { const p = l > 1 ? put(panel, { at: [0, 0, .001] }) : panel, up = { ...p, uv: p.uv.map((v, k) => k & 1 ? p.p[(k >> 1) * 3 + 1] - ph + 3.98 : v) }; s.add(up, 'glyph', { tint }); const q = M(up); q.uv = q.uv.map((v, k) => k & 1 ? v : 1.7 - v); s.add(q, 'glyph', { tint }); }
  return Z - (l > 1 ? 0 : deep);
}
const sign = v => v < 0 ? -1 : 1;
// A strip of varying width along a line: [x, y, half its width] -> outline.
const ribbon = pts => { const L = [], Q = []; pts.forEach(([x, y, w], k) => { const a = pts[max(0, k - 1)], b = pts[min(pts.length - 1, k + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; L.push([x + n[0] * w, y + n[1] * w]); Q.unshift([x - n[0] * w, y - n[1] * w]); }); return [...Q, ...L]; };
const taper = (pts, n, w) => { let c = curve(pts, n); if (n > 4) { const k = round(pts.length * 1.45); c = Array.from({ length: k }, (_, j) => c[round(j / (k - 1) * (c.length - 1))]); } return ribbon(c.map((p, k) => [...p, w * (.18 + .82 * sin(PI * clamp((k + .35) / (c.length - .3))) ** .7)])); };
const spike = (x, y, a, r0, r1, w) => { const c = cos(a), e = sin(a), P = (u, v) => [x + c * u - e * v, y + e * u + c * v]; return [P(r0, -w * .55), P(lerp(r0, r1, .72), -w), P(r1, 0), P(lerp(r0, r1, .72), w), P(r0, w * .55)]; };
const surf = (l, y, w, h, n, x0 = -3.6) => Array.from({ length: n }, (_, k) => raise(wave(max(l, 1), w, h, x0 + k * w, y), [[-.02, .04], [.04, .25]]));
const TALL = (h, e = .07) => l => by(l, [[0, 0], [.02, h * .72], [e, h]], [[0, 0], [e * .8, h]], [[0, h]]);
// The figures, each drawn once and laid on both faces: [mesh, surface].
const FIGURE = {
  // the sun swallowed: jaws of the sea close round it
  a(l) {
    const n = by(l, 2, 1, 1), up = [[-3.62, 8.3], [-2.4, 8.5], [-1.0, 8.42], [.5, 8.05], [1.8, 7.35], [2.75, 6.4], [3.15, 5.35]], inUp = [[2.45, 5.95], [1.7, 6.55], [.8, 6.88], [-.2, 6.75], [-1.05, 6.2], [-1.5, 5.3]], inLow = [[-1.45, 4.3], [-.95, 3.4], [-.1, 2.88], [.9, 2.72], [1.8, 2.95], [2.6, 3.6]], low = [[2.4, 2.75], [1.6, 2.15], [.5, 1.85], [-.8, 1.85], [-2.2, 2.1], [-3.62, 2.35]];
    const head = [...curve(up, n), ...curve([...inUp, ...inLow], n), ...curve(low, 1)], out = [[raise(head, by(l, [[0, 0], [.13, .19]], [[0, 0], [.1, .19]], [[0, .16]])), 'marble'], [put(sunDisc(l, 1.3, { deep: .14, seg: 16 }), { at: [.78, 4.8, 0] }), 'gold']];
    if (l > 1) return out;
    const teeth = (line, r) => { const c = curve(line, 2); for (let k = 2; k + 1 < c.length; k++) { const a = c[k], b = [(c[k + 1][0] + a[0]) / 2, (c[k + 1][1] + a[1]) / 2], q = [(c[k - 1][0] + a[0]) / 2, (c[k - 1][1] + a[1]) / 2], d = [.78 - a[0], 4.8 - a[1]], L = hypot(...d), o = m => [m[0] - d[0] / L * .12, m[1] - d[1] / L * .12]; out.push([raise([o(q), [a[0] + d[0] / L * r, a[1] + d[1] / L * r], o(b)], [[0, .0], [.07, .235]], { hard: 10 }), 'marble']); } };
    if (!l) { teeth(inUp, .46); teeth(inLow, .4); }
    for (let k = 0; k < 4; k++) { const a = (k - 1.5) * .4 + .02; out.push([raise(spike(.78, 4.8, a, 1.4, k % 2 ? 2.2 : 2.75, .19), [[0, 0], [.05, .1]]), 'marble']); }
    out.push([put(sunDisc(1, .42, { deep: .05, z: .17 }), { at: [-1.25, 7.5, 0] }), 'marble']);
    for (let k = 0; k < 3; k++) out.push([raise(taper([[-2.1 - k * .5, 7.6 - k * .1], [-2.35 - k * .42, 6.3], [-2.3 - k * .42, 4.8], [-2.0 - k * .5, 3.3 + k * .12]], 1, .14), [[0, .15], [.05, .255]]), 'marble']);
    out.push(...surf(l, 1.12, 1.03, .78, 7).map(m => [m, 'marble'])); return out;
  },
  // the wave, breaking over a small sun
  b(l) {
    const n = by(l, 2, 1, 1), body = [[-3.62, 1.12], [-3.62, 6.1], ...curve([[-3.3, 6.75], [-2.3, 7.8], [-.9, 8.42], [.6, 8.38], [1.8, 7.85], [2.8, 6.8], [3.2, 5.5]], n), ...curve([[2.55, 5.95], [1.6, 6.6], [.6, 6.72], [-.4, 6.35], [-1.05, 5.5], [-1.15, 4.4], [-.6, 3.35], [.6, 2.6], [2.0, 2.2], [3.62, 2.05]], n), [3.62, 1.12]];
    const out = [[raise(body, by(l, [[0, 0], [.11, .15]], [[0, 0], [.09, .15]], [[0, .14]])), 'marble'], [put(sunDisc(l, .82, { deep: .14, seg: 14, rays: by(l, 12, 0, 0), r1: 1.9 }), { at: [1.05, 4.5, 0] }), 'gold']];
    if (l > 1) return out;
    for (const [p, w] of [[[[-3.5, 3.9], [-3.0, 5.4], [-2.2, 6.9], [-.8, 7.9], [.6, 7.95], [1.8, 7.3], [2.6, 6.4]], .15], [[[-3.4, 2.4], [-2.7, 3.9], [-2.2, 5.5], [-1.4, 6.8], [-.2, 7.4], [1.0, 7.35], [1.95, 6.75]], .15], [[[-2.7, 1.9], [-1.95, 3.1], [-1.75, 4.6], [-1.35, 5.9], [-.5, 6.8], [.5, 7.0]], .13], [[[-1.6, 2.0], [-1.3, 2.9], [-1.5, 4.0], [-1.45, 5.0]], .1]]) out.push([raise(taper(p, by(l, 8, 1), w), [[0, .13], [.055, .25]]), 'marble']);
    // claws of foam hanging from the lip
    const claw = (x, y, a, k) => [[0, -.17], [.4, -.22], [.8, -.08], [1.02, .24], [.62, .13], [.3, .13], [0, .2]].map(([u, v]) => [x + (cos(a) * u - sin(a) * v) * k, y + (sin(a) * u + cos(a) * v) * k]);
    if (!l) for (const [x, y, a, k] of [[3.0, 6.0, -1.75, .85], [2.5, 6.12, -1.95, .8], [2.0, 6.5, -1.9, .75], [1.45, 6.75, -1.8, .7], [.85, 6.85, -1.7, .62], [.25, 6.75, -1.5, .55]]) out.push([raise(claw(x, y, a, k), [[0, .02], [.05, .24]], { hard: 20 }), 'marble']);
    out.push(...surf(l, 1.12, 1.2, 1.1, 6).map(m => [m, 'marble'])); return out;
  },
  // the eye: its iris a sun, its lashes rays, its tears a sea
  c(l) {
    const N = by(l, 8, 5, 3), arc = (w, h, up, y = 4.75) => Array.from({ length: N + 1 }, (_, k) => { const u = k / N * 2 - 1; return [u * w, y + up * h * (1 - abs(u) ** 1.8)]; }), almond = [...arc(2.7, 1.2, -1), ...arc(2.7, 1.45, 1).reverse().slice(1, -1)], out = [[raise(almond, by(l, [[0, 0], [.3, .09]], [[0, 0], [.3, .09]], [[0, .1]])), 'marble']];
    out.push([put(sunDisc(l, 1.04, { deep: .11, seg: 18, z: by(l, .06, .06, .1) }), { at: [0, 4.86, 0] }), 'gold']); if (l > 1) return out;
    out.push([put(lathe([[.43, .2], [.38, .255], [0, .255]], by(l, 12, 8), { hard: 30 }), { rot: [PI / 2, 0, 0], at: [0, 4.86, 0] }), 'marble', .22]);
    const lid = (w, h, up, th) => ribbon(arc(w, h, up).map(([x, y], k) => [x, y, th * (.35 + .65 * sin(PI * clamp((k + .3) / (N + .6))))]));
    out.push([raise(lid(3.25, 1.74, 1, .22), [[0, 0], [.055, .25]]), 'marble'], [raise(lid(3.25, 1.46, -1, .18), [[0, 0], [.055, .25]]), 'marble']);
    for (let k = 0; k < 11; k++) { const u = k / 10 * 2 - 1, x = u * 2.75, y = 4.75 + 1.74 * (1 - abs(u) ** 1.8) + .3, a = PI / 2 - u * .92, far = min((3.5 - abs(x)) / max(.01, abs(cos(a))), (8.52 - y) / sin(a)); out.push([raise(spike(x, y, a, 0, far * (k % 2 ? .62 : .97), k % 2 ? .13 : .18), [[0, 0], [.06, .2]], { hard: 20 }), 'marble']); }
    for (const x of [-1.3, 0, 1.3]) out.push([raise(ribbon(Array.from({ length: by(l, 6, 4) }, (_, k, q = by(l, 5, 3)) => [x * (1 + k / q * .2) + .09 * sin(k / q * 5 + x), lerp(3.12 + (x ? .3 : 0), 1.6, k / q), .07 + .13 * (k / q) ** 1.5])), [[0, 0], [.045, .17]]), 'marble']);
    out.push(...surf(l, 1.12, 1.03, .9, 7).map(m => [m, 'marble'])); return out;
  }
};
const wheelSlab = (id, seed) => levels(l => {
  const s = new Shape(), t = white({ seed, foot: 0, wet: 1.05, tide: 0, size: 1.2, streak: .7, dust: .3 }), z = slab(s, l, { w: 8, h: 9, t: 1.1, seed, tint: t });
  for (const back of [0, 1]) for (const [m, layer, k = 1] of FIGURE[id](l)) s.add(put(m, { at: [0, 0, z - .004] }), layer, { rot: [0, back * PI, 0], tint: layer === 'gold' ? (...a) => mul(t(...a), .95) : k === 1 ? t : (...a) => mul(t(...a), k) });
  return s.shade({ reach: .9, dark: .2 });
});
parts.wheel_slab_a = wheelSlab('a', 151); parts.wheel_slab_b = wheelSlab('b', 157); parts.wheel_slab_c = wheelSlab('c', 163);

// The slot it runs in: a frame of bronze let into the paving, 8 m long inside, dark within. Put it where the slab stands.
parts.wheel_slot = levels(l => {
  const s = new Shape(), X = 4.02, Z = .6, F = .24, g = blank(), m = blank(), green = (x, y, z) => mul([1, 1, 1], .8 + .4 * noise(x * 1.7, 1, z * 3, 3));
  const loop = (a, b, y) => [[-X - a, y, Z + b], [X + a, y, Z + b], [X + a, y, -Z - b], [-X - a, y, -Z - b]], L = l > 1 ? [[F, F, .004], [.03, .03, .035], [0, 0, .008]] : [[F + .02, F + .02, .0], [F - .02, F - .02, .035], [.05, .05, .035], [0, 0, .008]];
  for (let k = 0; k + 1 < L.length; k++) { const A = loop(...L[k]), B1 = loop(...L[k + 1]); for (let j = 0; j < 4; j++) face(m, [A[j], A[(j + 1) % 4], B1[(j + 1) % 4], B1[j]]); } face(g, loop(0, 0, .009));
  s.add(l ? m : split(m, 1.4), 'verdigris', { tint: green }); s.add(g, 'marble', { tint: [.02, .019, .018] });
  if (!l) for (const e of [-1, 1]) for (let k = 0; k < 9; k++) s.add(cone(.05, .025), 'verdigris', { at: [-3.6 + k * .9, .034, e * (Z + .13)], tint: green });
  return s;
});
const cone = (r, h) => lathe([[r, 0], [r * .6, h], [0, h]], 6, { hard: 30 });

// Plain sisters of the slabs for the lanes: 5 m tall, covered with rows of signs, a sun in the middle.
const laneSlab = (w, seed) => levels(l => {
  const s = new Shape(), t = white({ seed, foot: 0, wet: .85, tide: 0, streak: .7, dust: .3 }), z = slab(s, l, { w, h: 5, t: .8, deep: .09, foot: .85, rim: .3, seed, signs: true, tint: t });
  for (const back of [0, 1]) s.add(put(sunDisc(l, .72, { deep: .13, seg: 24, rays: by(l, 16, 0, 0), r1: 1.95 }), { at: [0, 2.85, z] }), 'marble', { rot: [0, back * PI, 0], tint: t });
  return s.shade({ reach: .7, dark: .24 });
});
parts.glyph_wall_6 = laneSlab(6, 167); parts.glyph_wall_4 = laneSlab(4, 173);

await build(parts);
