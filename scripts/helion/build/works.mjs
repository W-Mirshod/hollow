// The Hollow: Helion's great works: the aqueducts, the city wall and the Arena (public/helion/parts-works.js has their
// rows, aqueducts.js puts them down).
//   PLAIN_REALM=helion node scripts/helion/build/works.mjs [name ...]
// Seen by the hundred, so every face is set by hand: no corner that is not seen, courses that step in and out by a hand so
// that the low sun draws their joints, and blocks each in a tone of their own. Every maker takes a level of detail
// (0 fine, 1, 2 coarse). Below the tide line (6.5 m) stone is stained; above it, clean.
import { Shape, box, lathe, tube, face, extrude, carve, S, rng, noise, fbm, warp, split, normals, put, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const TAU = Math.PI * 2, TIDE = 6.5, { sin, cos, abs, tan, max, min, hypot, floor, round } = Math;
const mul = (a, k) => typeof k === 'number' ? [a[0] * k, a[1] * k, a[2] * k] : [a[0] * k[0], a[1] * k[1], a[2] * k[2]], mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[min(l, v.length - 1)], blank = () => ({ p: [], n: [], uv: [], i: [] });

/* ---------------------------------------------------------------- colour */
const IVORY = [1.1, 1.08, 1.03], SALT = [1.15, 1.13, 1.1], TIDEMARK = [.6, .5, .42];
// Sea-washed marble. k: the block's own tone; rain: heights under which dark streaks begin (cornices).
const ivory = (k = 1, { rain = [], salt = 1, tide = TIDE, seed = 3, base = IVORY } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul(base, k * (1 + fbm(x / 4, y / 3, z / 4, seed) * .2));
  const wet = smooth(tide + .5, tide - .4, y + noise(x * .8, 1, z * .8, seed + 2) * .35);
  c = mix(c, mul(c, [.8, .73, .64]), wet * .8); c = mix(c, TIDEMARK, smooth(.7, .1, abs(y - tide + .1)) * .5 * (1 - abs(ny)));
  if (abs(ny) < .5) for (const h of rain) if (y < h + .05) c = mix(c, mul(c, [.52, .47, .42]), smooth(.0, .55, noise(x * 1.7, 4, z * 1.7, seed + 5) + .15) * smooth(4.5, 0, h - y) * .75);
  if (ny < -.5) c = mul(c, [.7, .66, .62]);
  return mix(c, SALT, smooth(1.5, .1, y + noise(x, 2, z, seed + 7) * .6) * .75 * salt);
};
const saltTint = (x, y, z, nx, ny) => mul(SALT, (ny < -.2 ? .78 : .95) + fbm(x * .9, y * .5, z * .9, 21) * .22);

/* ---------------------------------------------------------------- faces */
// A flat face from its corners in order, turned so that it looks toward `out`. Corners that fall together are dropped.
function Q(m, pts, out) {
  pts = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > .004; }); if (pts.length < 3) return m;
  const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return face(m, n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? pts.slice().reverse() : pts);
}
// A stone of its own: its veins do not run on into its neighbour's, which draws the joint without a triangle.
function stone(s, m, r, tint, layer = 'marble') { const a = r() * 3, b = r() * 3; for (let k = 0; k < m.uv.length; k += 2) { m.uv[k] += a; m.uv[k + 1] += b; } return s.add(m, layer, { tint }); }
// A square lathe: rings [y, x0, x1, z0, z1] from the foot up, joined on the sides asked for (l: -x, r: +x, b: -z, f: +z). A
// course is two rings alike, a ledge two rings at one height.
function post(m, rings, { sides = 'lrbf', cap = true, foot = false } = {}) {
  for (let k = 0; k + 1 < rings.length; k++) {
    const [ya, a0, a1, a2, a3] = rings[k], [yb, b0, b1, b2, b3] = rings[k + 1], flat = abs(ya - yb) < 1e-6, up = sg => flat ? [0, sg, 0] : null;
    if (sides.includes('f')) Q(m, [[a0, ya, a3], [a1, ya, a3], [b1, yb, b3], [b0, yb, b3]], up(a3 - b3) || [0, 0, 1]);
    if (sides.includes('b')) Q(m, [[a0, ya, a2], [a1, ya, a2], [b1, yb, b2], [b0, yb, b2]], up(b2 - a2) || [0, 0, -1]);
    if (sides.includes('r')) Q(m, [[a1, ya, a2], [a1, ya, a3], [b1, yb, b3], [b1, yb, b2]], up(a1 - b1) || [1, 0, 0]);
    if (sides.includes('l')) Q(m, [[a0, ya, a2], [a0, ya, a3], [b0, yb, b3], [b0, yb, b2]], up(b0 - a0) || [-1, 0, 0]);
  }
  const lid = (r, d) => Q(m, [[r[1], r[0], r[3]], [r[2], r[0], r[3]], [r[2], r[0], r[4]], [r[1], r[0], r[4]]], [0, d, 0]);
  if (cap) lid(rings[rings.length - 1], 1); if (foot) lid(rings[0], -1);
  return m;
}
// A spike of salt hanging (h > 0) or standing (h < 0): three faces, its root inside what it grows from.
function spike(m, x, y, z, r, h, turn = 0, dx = 0, dz = 0) { const t = [x + dx, y - h, z + dz], P = k => [x + sin(turn + k * TAU / 3) * r, y, z + cos(turn + k * TAU / 3) * r]; for (let k = 0; k < 3; k++) { const a = P(k), b = P(k + 1); Q(m, [a, b, t], [a[0] + b[0] - 2 * x, 0, a[2] + b[2] - 2 * z]); } return m; }
// A bank of salt lying against a wall: path [[x, z, nx, nz], ...] along the wall's foot with the way out of it; how far it
// reaches and how high it climbs are functions of the path's number.
function bank(m, path, wide, high, rows = 2) {
  const at = (i, j) => { const [x, z, nx, nz] = path[i], t = j / rows, w = wide(i) * (1 - t) ** 1.0, h = high(i) * t ** 1.7; return [x + nx * w, j ? h : -.06, z + nz * w]; };
  for (let i = 0; i + 1 < path.length; i++) for (let j = 0; j < rows; j++) Q(m, [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], [path[i][2] + path[i + 1][2], 1.5, path[i][3] + path[i + 1][3]]);
  return normals(m, 75);
}
// Dressed blocks lying where they fell: [[x, y, z, length, height, depth, yaw, tilt x, tilt z], ...]
function blocks(s, list, l, layer = 'marble', o = {}) {
  list.forEach(([x, y, z, w, h, d, yaw = 0, tx = 0, tz = 0], i) => {
    let b = box(w, h, d, l ? 0 : min(w, h, d) * .07); if (!l && w > 1.1) b = warp(split(b, 1.3), (px, py, pz) => { const k = noise(px * 1.3 + i * 7, py * 1.3, pz * 1.3, 31) * .09; return [px * (1 + k), py * (1 + k * .6), pz * (1 - k)]; }, 35);
    s.add(b, layer, { at: [x, y, z], rot: [tx, yaw, tz], tint: ivory(.86 + .26 * noise(i * 3.7, 1, 2, 9) ** 2 + .06, { seed: i, ...o }) });
  });
}
const heap = (r, n, w, d, [lo, hi], tall = () => 0) => Array.from({ length: n }, () => { const x = r.range(-w, w), z = r.range(-d, d), k = r.range(lo, hi); return [x, max(-.12 * k, tall(x, z) - k * .3), z, k * r.range(1, 1.8), k * r.range(.55, .8), k * r.range(.7, 1.1), r() * TAU, r.range(-.35, .35), r.range(-.35, .35)]; });

const parts = {};

/* ================================================================ the aqueducts */
// Heights they all share: the great arches spring at the tide line, a cornice at 12 m carries the small arcade, the channel
// lies over it. Half thicknesses: the pier's foot, the spandrels, the arcade, the channel.
const AQ = { impost: 6.3, spring: 6.75, cornice: 12, arcade: 12.45, small: 14.1, wall: 15.75, roof: 17, foot: 1.72, span: 1.42, upper: 1.02, lip: 1.42 };
const RAIN = [AQ.cornice, AQ.wall + .1, AQ.impost];
// How a pier's courses stand: [top, how far it stands out of the line]
const COURSES = [[.95, .3], [2.15, .05], [3.25, .0], [4.4, .06], [5.4, -.02], [6.3, .03]];
// One pier, from x0 to x1 (its hidden side given up when it joins the next bay's), up to `top` courses.
function pier(s, l, x0, x1, { sides, seed = 1, top = 9, ys = AQ.spring }) {
  const r = rng(seed * 77), q = ys / AQ.spring, z = AQ.foot, L = sides.includes('l'), R = sides.includes('r');
  if (l) {
    const g = (y, o, zz = z) => [y, x0 - (L ? o : 0), x1 + (R ? o : 0), -zz - o, zz + o];
    s.add(post(blank(), l > 1 ? [g(0, .1), g(ys, 0, AQ.span)] : [g(0, .26), g(ys - .5, 0, 1.66), g(ys - .5, .26, 1.6), g(ys, .26, 1.6), g(ys, 0, AQ.span)], { sides, cap: false }), 'marble', { tint: ivory(l > 1 ? .84 : .9, { rain: RAIN }) }); return;
  }
  let y = 0, last = null;
  COURSES.slice(0, top).forEach(([h, o], i) => {
    h = i ? h * q : h;
    o += r.range(-.06, .06); const k = i ? r.range(.95, 1.04) : 1, zz = z - (i ? y * .018 : 0) + o, a = x0 - (L ? o : 0), b = x1 + (R ? o : 0), ring = v => [v, a, b, -zz, zz], m = blank();
    if (last) post(m, [[y, ...last], ring(y)], { sides, cap: false });
    post(m, [ring(y), ring(h)], { sides: sides.replace(/[bf]/g, ''), cap: top <= i + 1 }); s.add(m, 'marble', { tint: ivory(k, { rain: RAIN, seed: 3 }) });
    // each face of a course is two or three blocks, each of its own tone
    for (const f of ['f', 'b']) { const n = blank(), e = blank(), c = lerp(a, b, r.range(.36, .64)); post(n, [[y, a, c, -zz, zz], [h, a, c, -zz, zz]], { sides: f, cap: false }); post(e, [[y, c, b, -zz, zz], [h, c, b, -zz, zz]], { sides: f, cap: false }); stone(s, n, r, ivory(k * r.range(.93, 1.05), { rain: RAIN })); stone(s, e, r, ivory(k * r.range(.93, 1.05), { rain: RAIN })); }
    last = ring(0).slice(1); y = h;
  });
  if (top < COURSES.length) return;
  // the impost the arch springs from
  const g = (yy, o, zz = 1.6) => [yy, x0 - (L ? o : 0), x1 + (R ? o : 0), -zz - o, zz + o];
  s.add(post(blank(), [[y, ...last], g(y + .02, .1), g(ys - .23, .32), g(ys, .32), g(ys, 0, AQ.span)], { sides, cap: false }), 'marble', { tint: ivory(.94, { rain: RAIN }) });
}
// The great arch from the angle ta to tb (0: its foot at +x, PI: at -x): voussoirs that stand out unevenly, and the wall over
// them up to top(x). a, b: half its width, its rise.
function vault(s, l, { a, b, n, ys = AQ.spring, ta = 0, tb = Math.PI, H, top = () => AQ.cornice, seed = 5, ends = false }) {
  const r = rng(seed), t = by(l, .85, 0, 0), D = AQ.span, P = (k, o) => { const q = lerp(ta, tb, k / n); return [cos(q) * (a + o), ys + sin(q) * (b + o)]; }, off = Array.from({ length: n }, (_, k) => l ? 0 : (k % 2 ? .1 : .19) + r.range(-.02, .03));
  if (n % 2 && !l && ta === 0 && tb === Math.PI) off[n >> 1] = .3;               // the keystone
  for (let k = 0; k < n; k++) {
    const [x0, y0] = P(k, 0), [x1, y1] = P(k + 1, 0), z = D + off[k], m = blank(), c = [-(x0 + x1), -(y0 + y1 - 2 * ys) - .1, 0];
    Q(m, [[x0, y0, -z], [x0, y0, z], [x1, y1, z], [x1, y1, -z]], c);
    if (!l) {
      const [X0, Y0] = P(k, t), [X1, Y1] = P(k + 1, t);
      for (const f of [-1, 1]) {
        Q(m, [[x0, y0, f * z], [X0, Y0, f * z], [X1, Y1, f * z], [x1, y1, f * z]], [0, 0, f]);
        Q(m, [[X0, Y0, f * z], [X0, Y0, f * D], [X1, Y1, f * D], [X1, Y1, f * z]], [X0 + X1, Y0 + Y1 - 2 * ys, 0]);
        // the step to the next stone
        if (k + 1 < n || ends) { const w = k + 1 < n ? D + off[k + 1] : D, d = z > w ? 1 : -1, dir = [-sin(lerp(ta, tb, (k + 1) / n)) * d, cos(lerp(ta, tb, (k + 1) / n)) * d, 0]; Q(m, [[x1, y1, f * z], [X1, Y1, f * z], [X1, Y1, f * w], [x1, y1, f * w]], dir); }
      }
    }
    stone(s, m, r, ivory(l ? 1 : r.range(1, 1.14), { rain: RAIN }));
  }
  if (ta > 0) { const [x0, y0] = P(0, 0), [x1, y1] = P(0, t || .85), z = D + off[0]; s.add(Q(blank(), [[x0, y0, -z], [x0, y0, z], [x1, y1, z], [x1, y1, -z]], [1, 0, 0]), 'marble', { tint: ivory(.95) }); }
  // the wall above, in upright strips between the arch and the cornice
  const pts = Array.from({ length: n + 1 }, (_, k) => P(k, t)); if (ta === 0) pts.unshift([H, ys]); if (tb === Math.PI) pts.push([-H, ys]);
  for (let k = 0; k + 1 < pts.length; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], h0 = top((x0 + x1) / 2), h = l > 1 && h0 === AQ.cornice ? AQ.arcade : h0, m = blank(); if (abs(x0 - x1) < .01) continue;   // (from afar the ledge is left out, its height is not)
    if (h < max(y0, y1) + .05) { if (h < AQ.cornice - .01) s.add(Q(m, [[x0, y0, -D - .1], [x0, y0, D + .1], [x1, y1, D + .1], [x1, y1, -D - .1]], [x0 + x1, y0 + y1 - 2 * ys, 0]), 'marble', { tint: ivory(1) }); continue; }
    for (const f of [-1, 1]) Q(m, [[x0, min(y0, h), f * D], [x0, h, f * D], [x1, h, f * D], [x1, min(y1, h), f * D]], [0, 0, f]);
    if (h < AQ.cornice - .01) { Q(m, [[x0, h, -D], [x0, h, D], [x1, h, D], [x1, h, -D]], [0, 1, 0]); const p = k ? top((pts[k - 1][0] + x0) / 2) : h, q = k + 2 < pts.length ? top((pts[k + 2][0] + x1) / 2) : max(y1, 0); if (p < h) Q(m, [[x0, p, -D], [x0, p, D], [x0, h, D], [x0, h, -D]], [1, 0, 0]); if (q < h) Q(m, [[x1, q, -D], [x1, q, D], [x1, h, D], [x1, h, -D]], [-1, 0, 0]); }
    stone(s, m, r, ivory(l ? .97 : r.range(.93, 1.03), { rain: RAIN }));
  }
}
// The small arcade and the channel over it from x0 to x1; arches 4 m apart, a pier's middle at x0. broken: where it ends in the air.
function arcade(s, l, x0, x1, { broken = 0, seed = 9, slabs = true, gone = -1 } = {}) {
  const r = rng(seed), D = AQ.upper, w = 1.32, base = AQ.arcade, sp = AQ.small, top = AQ.wall, seg = by(l, 6, 2, 1), m = blank(), end = broken || x1;
  const arch = u => sp + (l > 1 ? w * .8 : Math.sqrt(max(0, w * w - u * u)));
  for (let c = x0; c < end - .1; c += 4) {
    const a = c + (4 - w * 2) / 2, b = a + w * 2, mid = c + 2;
    for (const f of [-1, 1]) {
      const Z = f * D; Q(m, [[c, base, Z], [a, base, Z], [a, top, Z], [c, top, Z]], [0, 0, f]);
      if (b < end) Q(m, [[b, base, Z], [min(c + 4, end), base, Z], [min(c + 4, end), top, Z], [b, top, Z]], [0, 0, f]);
    }
    for (let k = 0; k < seg; k++) {
      const u0 = l > 1 ? -w : -w * cos(k / seg * Math.PI), u1 = l > 1 ? w : -w * cos((k + 1) / seg * Math.PI); if (mid + u1 > end + .05) break;
      for (const f of [-1, 1]) Q(m, [[mid + u0, arch(u0), f * D], [mid + u1, arch(u1), f * D], [mid + u1, top, f * D], [mid + u0, top, f * D]], [0, 0, f]);
      if (l < 2 || broken) Q(m, [[mid + u0, arch(u0), -D], [mid + u0, arch(u0), D], [mid + u1, arch(u1), D], [mid + u1, arch(u1), -D]], [-(u0 + u1), -1, 0]);
    }
    if (l < 2) { Q(m, [[a, base, -D], [a, base, D], [a, sp, D], [a, sp, -D]], [1, 0, 0]); if (b < end) Q(m, [[b, base, -D], [b, base, D], [b, sp, D], [b, sp, -D]], [-1, 0, 0]); }
  }
  if (broken) Q(m, [[end, base, -D], [end, base, D], [end, top, D], [end, top, -D]], [1, 0, 0]);
  s.add(m, 'marble', { tint: ivory(1, { rain: [AQ.wall] }) });
  const e = min(end, x1), L = AQ.lip, ring = (y, z) => [y, x0, e, -z, z], sides = broken ? 'rbf' : 'bf';
  s.add(post(blank(), l > 1 ? [ring(top, 1.2), ring(AQ.roof - .1, 1.2)] : l ? [ring(top, D), ring(top + .12, L), ring(top + .4, L), ring(top + .4, 1.16), ring(16.75, 1.16)] : [ring(top, D), ring(top + .1, L - .14), ring(top + .3, L), ring(top + .42, L), ring(top + .42, 1.16), ring(16.72, 1.16)], { sides }), 'marble', { tint: ivory(1.02, { rain: [16.7] }) });
  // the slabs that cover the channel, some shifted, some gone
  if (!l && slabs) { const n = round((e - x0) / 2.4), step = (e - x0) / n; for (let k = 0; k < n; k++) { if (k === gone) { s.add(post(blank(), [[16.73, x0 + k * step, x0 + (k + 1) * step, -.55, .55]], { sides: '' }), 'marble', { tint: [.3, .29, .28] }); continue; } const q = x0 + k * step, z = r.range(-.08, .08), h = r.range(.2, .32), o = r.range(.02, .07); stone(s, post(blank(), [[16.68, q + .02, q + step - o, z - 1.3, z + 1.3], [16.72 + h, q + .05, q + step - o - .04, z - 1.26, z + 1.26]], { foot: true }), r, ivory(r.range(.92, 1.08))); } }
}
// The ledge between the arches and the arcade: in lengths that have settled apart, one of them broken off.
function cornice(s, l, x0, x1, { sides = 'bf', seed = 2 } = {}) {
  const D = AQ.span, c = AQ.cornice, r = rng(seed);
  if (l) { const g = (y, z) => [y, x0, x1, -z, z]; s.add(post(blank(), [g(c, D), g(c + .1, D + .3), g(AQ.arcade, D + .3), g(AQ.arcade, AQ.upper)], { sides, cap: false }), 'marble', { tint: ivory(1.03, { rain: [AQ.arcade] }) }); return; }
  for (const f of sides) {
    const n = max(1, round((x1 - x0) / 3.2)), cut = Array.from({ length: n + 1 }, (_, i) => lerp(x0, x1, i / n) + (i % n ? r.range(-.6, .6) : 0)), lost = floor(r() * n * 1.5);
    for (let i = 0; i < n; i++) { const e = i === lost ? .07 : .33 + r.range(-.04, .04), d = r.range(-.03, .03), g = (y, z) => f === 'f' ? [y, cut[i], cut[i + 1], 0, z] : [y, cut[i], cut[i + 1], -z, 0]; stone(s, post(blank(), [g(c - .03, D - .01), g(c + .07 + d, D + e * .5), g(c + .2 + d, D + e), g(AQ.arcade + d, D + e), g(AQ.arcade + d, AQ.upper)], { sides: f + 'lr', cap: false }), r, ivory(r.range(.97, 1.06), { rain: [AQ.arcade] })); }
  }
}
// Salt that ran out of the channel's joints and froze: rows of spikes under both ledges, thick where there is a leak.
function icicles(s, l, x0, x1, n, seed, room = () => true) {
  const r = rng(seed), m = blank();
  for (let k = 0; k < n; k++) {                    // a long one, and shorter ones close about it
    const up = r() < .6, f = r() < .6 ? 1 : -1, x = r.range(x0 + .5, x1 - .5), h = r.range(.7, 2.1) * (up ? 1 : .8), many = 4 + floor(r() * 3); if (!room(x)) continue;
    for (let j = 0; j < many; j++) { const e = j ? (j % 2 ? 1 : -1) * Math.ceil(j / 2) * r.range(.13, .2) : 0, q = j ? h * r.range(.25, .62) / Math.ceil(j / 2) ** .5 : h; spike(m, x + e, up ? AQ.wall + .16 : AQ.cornice + .1, f * (up ? AQ.lip - r.range(.1, .22) : AQ.span + r.range(.1, .2)), .05 + q * .055, q, r() * 6); }
  }
  s.add(m, 'salt', { tint: (x, y) => mul(SALT, 1.02) });
}
const foot = (x0, x1, sides, seed, lee = 1) => {   // the salt round a pier's foot, deeper on the lee side (+z)
  const z = AQ.foot + .24, a = x0 - .24, b = x1 + .24, path = [];
  if (sides.includes('l')) path.push([x0, z, 0, 1], [a, z, -.6, .8], [a, 0, -1, 0], [a, -z, -.6, -.8], [x0, -z, 0, -1]);
  else path.push([x0, -z, 0, -1], [b, -z, .6, -.8], [b, 0, 1, 0], [b, z, .6, .8], [x0, z, 0, 1]);
  const r = rng(seed); const w = path.map(p => (.75 + max(0, p[3]) * .8 * lee) * r.range(.8, 1.25)), h = path.map(p => (.55 + max(0, p[3]) * .75 * lee) * r.range(.8, 1.2));
  return bank(blank(), path, i => w[i], i => h[i]);
};
const seam = (s, l, at = -6) => {                            // the spur that covers the joint between two bays
  if (l > 1) return; const D = 1.4; for (const f of [-1, 1]) { const g = (y, w, z) => f > 0 ? [y, at - w, at + w, D, z] : [y, at - w, at + w, -z, -D]; s.add(post(blank(), l ? [g(0, .55, 2.15), g(10.9, .5, 1.75), g(11.6, .5, 1.45)] : [g(0, .62, 2.3), g(1.1, .62, 2.3), g(1.35, .52, 2.12), g(6.4, .5, 1.98), g(10.9, .46, 1.84), g(11.6, .46, 1.44)], { sides: 'lr' + (f > 0 ? 'f' : 'b'), cap: false }), 'marble', { tint: ivory(.98, { rain: RAIN }) }); }
};
// A whole bay: L half its length, a and b the great arch, n its stones.
function bay(l, { L = 6, a = 4.25, b = 4.1, ys = AQ.spring, n = 11, seed = 1, gone = 3, ice = 7 } = {}) {
  const s = new Shape();
  for (const f of [-1, 1]) pier(s, l, f < 0 ? -L : a, f < 0 ? -a : L, { sides: f < 0 ? 'rbf' : 'lbf', seed: seed + f + 2, ys });
  if (l > 1) { vault(s, 2, { a, b, n: L > 6 ? 5 : 3, H: L, ys, seed }); arcade(s, 2, -L, L); }
  else { vault(s, l, { a, b, n: by(l, n, L > 6 ? 8 : 5), H: L, ys, seed }); cornice(s, l, -L, L, { seed }); arcade(s, l, -L, L, { seed: seed + 3, gone }); }
  seam(s, l, -L);
  if (!l) { icicles(s, l, -L, L, ice, seed + 11); for (const f of [-1, 1]) s.add(f < 0 ? foot(-L, -a, 'r', seed + 4) : foot(a, L, 'l', seed + 6), 'salt', { tint: saltTint });
    // stones left standing out for the scaffold that is never coming back
    const m = blank(), r = rng(seed + 20); for (const [x, y] of [[-3.7, 11.1], [4.1, 11.25]]) for (const f of [1]) { const h = r.range(.32, .42), w = r.range(.3, .45); post(m, f > 0 ? [[y, x - w / 2, x + w / 2, 1.4, 1.86], [y + h, x - w / 2, x + w / 2, 1.4, 1.8]] : [[y, x - w / 2, x + w / 2, -1.86, -1.4], [y + h, x - w / 2, x + w / 2, -1.8, -1.4]], { sides: 'lr' + (f > 0 ? 'f' : 'b'), foot: true }); } s.add(m, 'marble', { tint: ivory(1.05, { rain: RAIN }) }); }
  return s;
}
const finish = (s, l, reach = 3.4) => s.shade({ reach, dark: .3, bias: .14, rays: by(l, 40, 28, 20) });
parts.aqueduct_bay = levels(l => finish(bay(l), l));
// Over a road: twice as long, one low wide arch; the arcade above runs on as if nothing were there.
parts.aqueduct_road = levels(l => finish(bay(l, { L: 12, a: 9.5, b: 5.6, ys: 5.2, n: 19, seed: 4, gone: 7, ice: 11 }), l));

// A bank of salt on open ground: rings of corners round its middle.
function dune(rx, rz, h, seed, n = 10, rows = 2) {
  const m = blank(), P = (i, j) => { const a = i / n * TAU, t = j / rows, k = (1 - t) * (.86 + .3 * noise(sin(a) * 1.4, cos(a) * 1.4, 0, seed)), x = sin(a) * rx * k, z = cos(a) * rz * k; return [x, j ? h * smooth(0, 1, t) * (.8 + .4 * noise(x * .6, 0, z * .6, seed + 1)) * (j < rows ? 1.1 : 1) : -.06, z]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) Q(m, j + 1 < rows ? [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)] : [P(i, j), P(i + 1, j), [0, h, 0]], [0, 1, 0]);
  return normals(m, 80);
}
const salted = (s, m, at) => s.add(m, 'salt', { at, tint: saltTint });
// A piece of the great arch that came down whole: a few stones of it, still keyed together, lying on its side or its back.
function fragment(s, l, at, rot, n, seed) {
  const g = new Shape(), r = rng(seed); for (let k = 0; k < n; k++) { const m = blank(), q0 = 1.15 + k * .285, q1 = q0 + .275, z = .95 + r.range(-.12, .16), P = (q, R) => [cos(q) * R, sin(q) * R - 3.4], c = [P(q0, 4.1), P(q0, 5), P(q1, 5), P(q1, 4.1)], v = f => c.map(p => [p[0], p[1], f * z]); Q(m, v(1), [0, 0, 1]); Q(m, v(-1), [0, 0, -1]); const mid = [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2]; for (let e = 0; e < 4; e++) { const a = c[e], b = c[(e + 1) % 4]; Q(m, [[...a, -z], [...a, z], [...b, z], [...b, -z]], [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1], 0]); } stone(g, m, r, ivory(r.range(.95, 1.1))); }
  s.join(g, { at, rot });
}
// Half of its arch gone, the arcade broken off over the gap. The whole pier is at -x: turned by PI it ends the other side.
parts.aqueduct_broken = levels(l => {
  const s = new Shape(), r = rng(8); pier(s, l, -6.04, -4.25, { sides: 'rbf', seed: 6 });
  vault(s, l, { a: 4.25, b: 4.1, n: by(l, 6, 4, 2), ta: 1.68, H: 6.04, top: x => x < -1.75 ? AQ.cornice : 0, seed: 12, ends: true });
  if (l < 2) cornice(s, l, -6.04, -1.75, { sides: l ? 'bfr' : 'bf', seed: 5 }); arcade(s, l, -6, 6, { broken: -1.75, seed: 21, gone: 1 });
  Q(s.end = blank(), [[-1.75, 10.6, -AQ.span], [-1.75, 10.6, AQ.span], [-1.75, 12.4, AQ.span], [-1.75, 12.4, -AQ.span]], [1, 0, 0]); s.add(s.end, 'marble', { tint: ivory(.9) });
  if (!l) { icicles(s, l, -5.8, -1.9, 5, 14); s.add(foot(-6, -4.25, 'r', 15), 'salt', { tint: saltTint }); }
  salted(s, dune(4.4, 3.4, .9, 6, by(l, 12, 8, 5), by(l, 3, 2, 1)), [2, 0, .3]);
  if (l < 2) fragment(s, l, [1.9, 1.15, -.5], [.5, .7, .35], 4, 31);
  blocks(s, [[-.6, .1, 1.8, 1.5, .9, 1, .5, .2, .1], [3.6, .35, 1.3, 1.9, .9, 1.2, -.4, -.15, .25], [4.4, .05, -1.7, 1.3, .8, .9, 1.1, .1, -.2], [.3, .25, -2.2, 1.2, .8, 1, 2.1, .3, 0], [2.6, .7, 2.4, 1, .7, .8, .3, .4, .2], [5, -.1, 2.9, .9, .6, .7, 1.9], [-1.9, -.1, -1.2, .8, .55, .7, .8, .1, .2], [1.5, -.05, 3.6, .7, .5, .6, 2.4]].slice(0, by(l, 8, 5, 2)), l);
  return finish(s, l);
});
// What holds when both its neighbours fell: a pier, with the beginnings of two arches on its shoulders.
parts.aqueduct_pier = levels(l => {
  const s = new Shape(), r = rng(19), W = 1.75; pier(s, l, -W, W, { sides: 'lrbf', seed: 9 });
  const up = [[6.75, 0, 0, 1.42], [7.9, .16, .1, 1.42], [7.9, .26, .02, 1.34], [9, .62, .42, 1.38], [9, .5, .5, 1.44], [10, .9, .3, 1.4], [10, .84, -.3, 1.3], [10.9, 1.25, -.5, 1.26], [10.9, .2, -.9, 1.32], [11.9, .1, -1.1, 1.2], [11.9, -.9, -1.3, .9], [12.7, -1, -1.5, .8]].filter((_, i) => l < 2 || [0, 5, 6, 9].includes(i));
  for (let i = 0; i + 1 < up.length; i += l > 1 ? 1 : 1) { const g = u => [u[0], -W - u[1], W + u[2], -u[3], u[3]]; stone(s, post(blank(), [g(up[i]), g(up[i + 1])], { cap: i + 2 === up.length }), r, ivory(r.range(.92, 1.06), { rain: RAIN })); }
  if (l < 2) {
    // the first stones of both arches, standing out of the shoulder
    for (const f of [-1, 1]) for (let k = 0; k < (f < 0 ? 4 : 3); k++) { const q0 = k * .265, q1 = q0 + .265, z = 1.42 + (k % 2 ? .1 : .19), P = (q, o) => [f * (6 - cos(q) * (4.25 + o)), 6.75 + sin(q) * (4.1 + o)], a = P(q0, 0), b = P(q1, 0), c = P(q1, .85), d = P(q0, .85), m = blank(); for (const e of [-1, 1]) { Q(m, [[...a, e * z], [...b, e * z], [...c, e * z], [...d, e * z]], [0, 0, e]); if (!l) Q(m, [[...d, e * 1.2], [...d, e * z], [...c, e * z], [...c, e * 1.2]], [-f, .3, 0]); } Q(m, [[...a, -z], [...a, z], [...b, z], [...b, -z]], [f, -.3, 0]); Q(m, [[...b, -z], [...b, z], [...c, z], [...c, -z]], [f * .3, 1, 0]); stone(s, m, r, ivory(r.range(1, 1.12), { rain: RAIN })); }
    s.add(foot(0, W, 'r', 22), 'salt', { tint: saltTint }); s.add(foot(-W, 0, 'l', 23), 'salt', { tint: saltTint });
  }
  if (!l) blocks(s, [[3.1, .05, 1, 1.4, .8, .9, .4, .2, .1], [-2.9, .1, -1.6, 1.2, .8, .9, 1.4, -.1, .2], [2.6, -.05, -2, .9, .6, .8, 2.2, 0, .2], [-3.3, -.1, 1.5, .8, .55, .7, .2, .2]], l);
  return finish(s, l);
});
// A bay that came down all at once: its arch, its channel and what was in it, under twenty centuries of salt.
parts.aqueduct_fallen = levels(l => {
  const s = new Shape(), r = rng(33), tall = (x, z) => 1.7 * smooth(5.4, .4, hypot(x * .85, z * 1.5));
  salted(s, dune(6, 3.5, 1.5, 11, by(l, 16, 9, 6), by(l, 4, 2, 1)), [0, 0, .2]);
  if (l < 2) { fragment(s, l, [-2.3, 1.9, .2], [.25, .4, -.5], 5, 41); fragment(s, l, [3.1, 1.3, -.7], [-1.2, .3, .2], 3, 43);
    // a length of the channel, tipped on its side
    const g = new Shape(); g.add(post(blank(), [[0, -1.9, 1.7, -1.1, 1.1], [.8, -1.9, 1.7, -1.1, 1.1], [.8, -1.9, 1.7, -.5, .5]], { cap: false, foot: true }), 'marble', { tint: ivory(1.02) }); g.add(post(blank(), [[.8, -1.9, 1.7, -.5, .5], [.35, -1.9, 1.7, -.5, .5]], { sides: '' }), 'salt', { tint: mul(SALT, .8) }); s.join(g, { at: [.8, 1.35, .9], rot: [.7, -.5, .22] }); }
  blocks(s, l > 1 ? [[-2, .8, .2, 2.6, 1.6, 1.8, .4, .2, .3], [1.6, .7, .3, 3, 1.5, 1.7, -.4, .3, .1], [4.2, 0, -.4, 1.7, 1, 1.4, .8]] : heap(r, by(l, 19, 8), 5.4, 2.6, [.6, 1.15], tall), l);
  return finish(s, l, 2.6);
});
// Where the channel leaked the salt grew: a frozen fall over the pier and half the arch. One passes beside it, at +x.
parts.aqueduct_leak = levels(l => {
  const s = bay(l, { seed: 7, gone: 1, ice: 5 }), r = rng(51), tint = (x, y, z, nx, ny, nz) => { const k = fbm(x * 1.6, y * .22, z * 1.6, 52); return mix(mul(SALT, 1 + k * .3), [.86, .74, .6], smooth(.12, .5, k) * .5 + smooth(-.1, -.8, ny) * .35); };
  // strands that have grown into each other: [x, z, where it ends, how thick], all from the lip of the channel
  const strands = [[-6, 1.7, 0, .5], [-5.35, 2.15, 0, .62], [-4.6, 2.3, 0, .72], [-3.85, 2.05, 0, .55], [-3.2, 1.75, 0, .42], [-2.65, 1.6, 2.6, .42], [-2.1, 1.55, 5.2, .36], [-1.6, 1.5, 3.9, .3], [-1.1, 1.5, 7.4, .32], [-.6, 1.5, 8.8, .25], [-.1, 1.5, 8, .2], [.5, 1.5, 11, .2], [1.1, 1.45, 10.6, .13], [-5, -1.75, 0, .5], [-5.7, -1.65, 2.2, .36], [-4.3, -1.65, 3.6, .34], [-3.6, -1.6, 6.8, .28]];
  const chain = ([x, z, end, w], i) => {
    const n = 7, f = z < 0 ? -1 : 1, P = k => { const t = k / n, y = lerp(16.45, end, t); return [x + noise(i * 2.7, y * .35, 1, 53) * .22 * min(1, t * 4), y, f * lerp(abs(z), lerp(1.3, 1.62, smooth(16.4, 15.6, y)), smooth(8, 13, y)) + noise(i * 1.9, y * .5, 5, 54) * .1 * min(1, t * 3)]; }, R = k => { const t = k / n; return w * (end ? 1.05 - t : 1 + smooth(.3, 0, 1 - t) * .9 - .25 * sin(t * Math.PI)) * (.88 + .24 * noise(i * 3.1, k * .9, 0, 55)) + .03; };
    return S.union(...Array.from({ length: n }, (_, k) => S.limb(P(k), P(k + 1), R(k), R(k + 1))));
  };
  if (l < 2) for (const f of [1, -1]) {
    const own = strands.filter(q => q[1] * f > 0), fall = S.blend(.34, ...own.map((q, i) => chain(q, i + (f < 0 ? 40 : 0)))), flutes = (x, y, z) => { const d = fall(x, y, z); return d > .5 || d < -.5 ? d : d + abs(sin(x * 7.5 + noise(x * .8, y * .3, z, 58) * 3)) * .07 - .03 + noise(x * 1.5, y * 2.4, z * 1.5, 59) * .045; };
    s.add(carve(flutes, [-7.4, -.3, f > 0 ? .9 : -3.4], [1.6, 17.1, f > 0 ? 4 : -.9], by(l, .17, .3), by(l, f > 0 ? 1050 : 420, f > 0 ? 230 : 90), { error: by(l, .02, .05) }), 'salt', { tint });
  } else for (const [x, z, end, w] of strands.filter((_, i) => i === 1 || i === 3 || i === 6)) s.add(tube([[x, 16.5, 1.5, w * 1.5], [x, end || -.1, z, end ? .1 : w * 2.4]], 4, { cap: false }), 'salt', { tint: mul(SALT, .95) });
  salted(s, dune(3.6, 3, 1.5, 57, by(l, 13, 8, 5), by(l, 3, 2, 1)), [-4.7, 0, 2]);
  return finish(s, l);
});

/* ================================================================ the city wall */
// 3 m thick, 9 m high with its crest of half discs: suns that rise all along it. +z is outward (niches, crest), -z the
// walk's side. Pieces are 12 m long and open at their ends: a spur at x -6 covers the joint; a wall that ends has a
// wall_end or a wall_tower standing with its middle on the end.
const WALLRAIN = [7.3, 5.1];
const WR = [[0, 1.74], [.85, 1.72], [1.05, 1.54], [5.1, 1.42], [5.1, 1.32], [6.6, 1.3], [6.6, 1.46], [7.2, 1.42], [7.3, 1.6], [7.45, 1.74], [7.6, 1.76]];
// A half disc on the wall's crest, r metres in radius, `cut`: how much of it is left.
function crest(m, x, y, z, r, t, n, cut = 1) {
  const e = max(2, round(n * cut)), P = k => [x - cos(k / n * Math.PI) * r, y + sin(k / n * Math.PI) * r * 1.08], mid = [x, y];
  for (let k = 0; k < e; k++) { const a = P(k), b = P(k + 1); for (const f of [-1, 1]) Q(m, [[...mid, z + f * t], [...a, z + f * t], [...b, z + f * t]], [0, 0, f]); Q(m, [[...a, z - t], [...a, z + t], [...b, z + t], [...b, z - t]], [a[0] + b[0] - 2 * x, a[1] + b[1] - 2 * y, 0]); }
  if (e < n) { const a = P(e); Q(m, [[...mid, z - t], [...mid, z + t], [...a, z + t], [...a, z - t]], [1, .5, 0]); } return m;
}
// The body of the wall from x0 to x1, no higher than h, its ends closed where `ends` says (l, r).
function body(s, l, x0, x1, h, ends, r, front = 'bf') {
  const k = l > 1 ? [WR[0], WR[8], WR[10]] : l ? [WR[0], WR[2], WR[3], WR[4], WR[5], WR[6], WR[7], WR[9], WR[10]] : WR, low = k.filter(q => q[0] < h - .02), g = q => [q[0], x0, x1, -q[1], q[1]]; if (low.length < k.length) low.push([h, low[low.length - 1][1]]);
  for (let i = 0; i + 1 < low.length; i++) {
    const sign = low[i][0] === 5.1 && low[i + 1][0] > 5.2, cap = i + 2 === low.length;
    // (long courses are split in two blocks at lod 0)
    const cuts = !l && low[i + 1][0] - low[i][0] > 1 && !sign ? [x0, lerp(x0, x1, r.range(.35, .65)), x1] : [x0, x1];
    for (let c = 0; c + 1 < cuts.length; c++) { const a = [low[i][0], cuts[c], cuts[c + 1], -low[i][1], low[i][1]], b = [low[i + 1][0], cuts[c], cuts[c + 1], -low[i + 1][1], low[i + 1][1]], m = post(blank(), [a, b], { sides: front, cap }); if (sign) s.add(m, 'glyph', { tint: ivory(1.04, { rain: WALLRAIN, tide: 6 }) }); else stone(s, m, r, ivory(r.range(.95, 1.05), { rain: WALLRAIN })); }
  }
  // where it is torn open one sees what it is filled with
  if (ends) { const m = blank(); post(m, low.map(g), { sides: ends, cap: false }); s.add(m, 'stone', { tint: ivory(.92) }); }
}
// The lower outer face between two spurs (1.05 to 5.1 m), a niche with a round head let into it: its reveals make the wall's shadows.
function wallFace(s, l, x0, x1, r, sun) {
  const w = .82, y0 = 1.55, y1 = 3.75, x = (x0 + x1) / 2, n = by(l, 6, 3), zf = y => lerp(1.54, 1.42, (y - 1.05) / 4.05), P = k => [x - cos(k / n * Math.PI) * w, y1 + sin(k / n * Math.PI) * w], Z = .98, V = (a, z) => [a[0], a[1], z ?? zf(a[1])], out = [0, 0, 1];
  const put1 = (pts, k = r.range(.95, 1.05)) => stone(s, Q(blank(), pts, out), r, ivory(k, { rain: WALLRAIN }));
  put1([V([x0, 1.05]), V([x1, 1.05]), V([x1, y0]), V([x0, y0])]); for (const [a, b] of [[x0, x - w], [x + w, x1]]) { put1([V([a, y0]), V([b, y0]), V([b, 2.7]), V([a, 2.7])]); put1([V([a, 2.7]), V([b, 2.7]), V([b, y1]), V([a, y1])]); put1([V([a, y1]), V([b, y1]), V([b, 5.1]), V([a, 5.1])]); }
  const top = blank(), rev = blank(), back = blank(); for (let k = 0; k < n; k++) { const a = P(k), b = P(k + 1); Q(top, [V(a), V(b), V([b[0], 5.1]), V([a[0], 5.1])], out); Q(rev, [V(a), V(b), V(b, Z), V(a, Z)], [x - (a[0] + b[0]) / 2, y1 - (a[1] + b[1]) / 2, 0]); Q(back, [V(a, Z), V(b, Z), V([x, y1], Z)], out); }
  for (const f of [-1, 1]) Q(rev, [V([x + f * w, y0]), V([x + f * w, y1]), V([x + f * w, y1], Z), V([x + f * w, y0], Z)], [-f, 0, 0]); Q(rev, [V([x - w, y0]), V([x + w, y0]), V([x + w, y0], Z), V([x - w, y0], Z)], [0, 1, 0]); Q(back, [V([x - w, y0], Z), V([x + w, y0], Z), V([x + w, y1], Z), V([x - w, y1], Z)], out);
  stone(s, top, r, ivory(1.02, { rain: WALLRAIN })); s.add(rev, 'marble', { tint: ivory(.92) }); s.add(back, 'marble', { tint: ivory(.86, { rain: [4.4] }) });
  if (sun && l < 2) {                               // a rising sun cut in the niche: half a disc and seven rays
    const m = blank(), q = [x, 2.55]; crest(m, q[0], q[1], Z, .34, .1, by(l, 6, 4)); for (let k = 0; k < 7; k++) { const a = (k + .5) / 7 * Math.PI, u = [cos(a), sin(a)], v = [-u[1], u[0]], c = (d, e) => [q[0] + u[0] * d + v[0] * e, q[1] + u[1] * d + v[1] * e, Z + .07]; if (!l || k % 2 === 0) { const tri = [c(.44, .055), c(.44, -.055), c(k % 2 ? .66 : .74, 0)]; Q(m, tri, out); for (const [i, j] of [[0, 2], [1, 2]]) Q(m, [tri[i], tri[j], [tri[j][0], tri[j][1], Z], [tri[i][0], tri[i][1], Z]], i ? [-v[0], -v[1], 0] : [v[0], v[1], 0]); } }
    s.add(m, 'marble', { tint: ivory(1.1) });
  }
}
function spur(s, l, x, r, sides = [1, -1], hi = 7.35) {
  if (l > 1) return; for (const f of sides) { const g = (y, w, z) => f > 0 ? [y, x - w, x + w, 1.2, z] : [y, x - w, x + w, -z, -1.2], q = (l ? [[0, .56, 1.98], [6.7, .46, 1.72], [7.25, .6, 1.9]] : [[0, .6, 2.04], [.95, .6, 2.02], [1.15, .5, 1.86], [4.95, .47, 1.76], [6.75, .45, 1.72], [6.95, .56, 1.86], [7.32, .6, 1.92]]).filter(v => v[0] < hi); stone(s, post(blank(), q.map(v => g(...v)), { sides: 'lr' + (f > 0 ? 'f' : 'b'), cap: hi < 7 }), r, ivory(r.range(.98, 1.06), { rain: [6.9] })); }
}
// The crest: a low parapet with half discs on the outer side, a bare one on the walk's side.
function parapet(s, l, x0, x1, r, { miss = [], pitch = 2 } = {}) {
  const n = round((x1 - x0) / pitch), m = blank(), y = 7.6; for (const [z, h, side] of [[1.36, 8.12, 1], [-1.44, 8.2, -1]]) {
    post(m, [[y, x0, x1, z - .3, z + .3], [h, x0, x1, z - .28, z + .28]], { sides: l > 1 ? (side > 0 ? 'f' : 'b') : 'bf' });
    if (side < 0) continue;
    for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * pitch; if (miss.includes(i)) { if (!l) post(m, [[h, x - .5, x + .3, z - .26, z + .24], [h + .2, x - .4, x + .1, z - .2, z + .2]], {}); continue; } crest(m, x, h - .02, z, .84, l > 1 ? .2 : .24, by(l, 6, 4, 3), !l && r() < .25 ? .7 : 1); }
  }
  s.add(m, 'marble', { tint: ivory(1.06, { rain: [8] }) });
}
const wallBank = (x0, x1, f, n, seed, hi = 1) => bank(blank(), Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), f * 1.72, 0, f]), i => (f > 0 ? 1.5 : .9) * (.7 + .6 * noise(i * .9, f, 1, seed)), i => hi * (f > 0 ? 1.05 : .6) * (.75 + .6 * noise(i * .8, f, 4, seed + 1)));
parts.city_wall = levels(l => {
  const s = new Shape(), r = rng(71);
  if (l > 1) body(s, l, -6, 6, 9, '', r);
  else { const xs = [-6, -2, 2, 6]; for (let k = 0; k < 3; k++) { wallFace(s, l, xs[k], xs[k + 1], r, k === 1); spur(s, l, xs[k], r); }
    // everything but the lower outer face, which has the niches
    for (const [a, b] of l ? [[-6, 6]] : [[-6, -2], [-2, 2], [2, 6]]) { body(s, l, a, b, 9, '', r, 'b'); const up = WR.slice(3); for (let i = 0; i + 1 < up.length; i++) { if (l && i > 4 && i < 6) continue; const m = post(blank(), [[up[i][0], a, b, 0, up[i][1]], [up[l && i === 4 ? i + 2 : i + 1][0], a, b, 0, up[l && i === 4 ? i + 2 : i + 1][1]]], { sides: 'f', cap: false }); if (i === 1) s.add(m, 'glyph', { tint: ivory(1.04, { rain: WALLRAIN, tide: 6 }) }); else stone(s, m, r, ivory(r.range(.98, 1.06), { rain: WALLRAIN })); }
      s.add(post(blank(), [WR[0], WR[1], WR[2]].filter((_, i) => !l || i !== 1).map(q => [q[0], a, b, 0, q[1]]), { sides: 'f', cap: false }), 'marble', { tint: ivory(1.02) }); } }
  parapet(s, l, -6, 6, r, { miss: [4] });
  if (l < 2) for (const f of [1, -1]) s.add(wallBank(-6, 6, f, by(l, 9, 4), 74), 'salt', { tint: saltTint });
  return finish(s, l, 2.4);
});
// Something came through here. 6 m clear in the middle; what fell lies before and behind the stumps.
parts.wall_breach = levels(l => {
  const s = new Shape(), r = rng(82);
  for (const f of [-1, 1]) {
    for (const [a, b, h] of l > 1 ? [[6, 4.5, f < 0 ? 9 : 6.5], [4.5, 3.05, 3]] : [[6, 5, f < 0 ? 9 : 7.4]]) body(s, l, f < 0 ? -a : b, f < 0 ? -b : a, h, f < 0 ? 'r' : 'l', r);
    // the torn end: whole blocks missing, and the rubble the wall is filled with
    if (l < 2) {
      const high = f < 0 ? 8.2 : 7, torn = (x, y, z) => { const c = floor(y / .62), q = floor(z / .9 + (c & 1) * .5); return 3.02 + 2.1 * smooth(.6, high, y) ** 1.25 + (noise(c * 5.3, q * 3.1, f, 83) * .5 + .5) * .75 * smooth(0, 1.4, y) + fbm(x * 1.6, y * 1.6, z * 1.6, 86) * .16; };
      const lump = (x, y, z) => { x *= f; const w = y < 1 ? 1.7 : lerp(1.52, 1.4, clamp((y - 1.05) / 6)); return max(abs(z) - w, x - 5.4, y - high, (torn(x, y, z) - x) * .75); };
      s.add(carve(lump, f < 0 ? [-5.6, 0, -1.9] : [2.7, 0, -1.9], f < 0 ? [-2.7, 8.4, 1.9] : [5.6, 8.4, 1.9], by(l, .13, .26), by(l, 560, 130), { error: by(l, .02, .06), hard: 34, floor: true }), 'marble', { tint: (x, y, z, nx, ny, nz) => { const c = ivory(1, { rain: WALLRAIN })(x, y, z, nx, ny, nz); return nx * f < -.35 && abs(nz) < .8 ? mul(c, [.78, .72, .64]) : c; } });
    }
    if (l < 2) spur(s, l, -6, r); 
    if (l < 2) for (const e of [-1, 1]) s.add(wallBank(f < 0 ? -6 : 3.2, f < 0 ? -3.2 : 6, e, 4, 84 + f, 1.2), 'salt', { tint: saltTint });
    salted(s, dune(2.1, 1.7, 1.15, 85 + f, by(l, 9, 6, 5), by(l, 3, 2, 1)), [f * 4.9, 0, f * 2.9]);
  }
  if (l < 2) parapet(s, l, -6, -5, r, { pitch: 1, miss: [0] });
  const pile = [[4.8, .9, 2.6, 1.7, .9, 1.1, .5, .25, -.2], [5.3, .2, 3.9, 1.2, .8, .9, 1.4, -.2, .1], [3.9, .3, 3.4, 1.1, .7, .8, 2.3, .2, .3], [5.5, .5, 1.9, 1, .7, .8, .1, .3, 0], [4.2, .1, -2.2, 1.2, .8, .9, 2.8, .1, .3], [5.4, .1, -2.6, .9, .6, .7, .9, .2, 0], [-4.7, .95, -2.7, 1.8, 1, 1.2, .8, -.2, .25], [-5.4, .25, -3.8, 1.2, .7, .9, 2, .2, -.1], [-3.9, .2, -3.2, 1.1, .7, .9, .2, -.2, .2], [-5.4, .4, -1.9, 1, .7, .7, 1.1, .1, .4], [-4.3, .05, 2.3, 1.1, .7, .9, .5, .2, .2], [-5.3, .05, 2.7, .8, .6, .7, 1.8]];
  blocks(s, l > 1 ? [pile[0], pile[6], pile[2]] : l ? pile.slice(0, 9) : pile, l);
  if (!l) blocks(s, Array.from({ length: 9 }, (_, i) => { const x = r.range(-2.7, 2.7), z = r.range(-3, 3), k = r.range(.25, .45); return [x, -k * .25, z, k * 1.5, k * .75, k, r() * 6, .1, .1]; }), 1);
  return finish(s, l, 2.4);
});
// Closes a wall, or stands as a gate's post: its middle on the wall's end. A gold sun looks out both ways.
parts.wall_end = levels(l => {
  const s = new Shape(), r = rng(91), X = 1.3, g = (y, x, z) => [y, -x, x, -z, z], R = [[0, 1.62, 2.4], [1, 1.6, 2.38], [1.25, 1.36, 2.16], [5.1, 1.24, 2.04], [5.1, 1.16, 1.94], [6.6, 1.14, 1.92], [6.6, 1.26, 2.06], [7.6, 1.24, 2.02], [7.75, 1.5, 2.28], [8.05, 1.54, 2.32], [8.05, 1.2, 1.9], [8.6, 1.14, 1.8]].filter((_, i) => l < 2 ? !l || i !== 1 && i !== 9 : [0, 7, 9, 11].includes(i));
  for (let i = 0; i + 1 < R.length; i++) { const m = post(blank(), [g(...R[i]), g(...R[i + 1])], { cap: i + 2 === R.length }); if (l < 2 && R[i][0] === 5.1 && R[i + 1][0] === 6.6) s.add(m, 'glyph', { tint: ivory(1.05, { rain: WALLRAIN, tide: 6 }) }); else stone(s, m, r, ivory(r.range(.97, 1.06), { rain: [7.6, 5.1] })); }
  const m = blank(); crest(m, 0, 8.56, 0, 1.12, l > 1 ? .3 : .36, by(l, 10, 6, 4)); s.add(m, 'marble', { tint: ivory(1.08) });
  if (l < 2) for (const f of [-1, 1]) { const d = blank(); crest(d, 0, 8.62, f * .36, .62, .06, by(l, 9, 6)); s.add(d, 'gold', { tint: [1.1, 1.05, 1] }); if (!l) { const q = blank(); for (let k = 0; k < 9; k++) { const a = (k + .5) / 9 * Math.PI, u = [cos(a), sin(a)], v = [-u[1], u[0]], c = (e, o) => [u[0] * e + v[0] * o, 8.62 + u[1] * e + v[1] * o, f * .385]; Q(q, [c(.7, .06), c(.7, -.06), c(.98, 0)], [0, 0, f]); } s.add(q, 'gold', { tint: [1.1, 1.05, 1] }); } }
  if (!l) { s.add(bank(blank(), [[1.5, -2.3, .5, -1], [1.6, 0, 1, 0], [1.5, 2.3, .5, 1], [0, 2.4, 0, 1], [-1.5, 2.3, -.5, 1], [-1.6, 0, -1, 0], [-1.5, -2.3, -.5, -1], [0, -2.4, 0, -1], [1.5, -2.3, .5, -1]], i => [.7, .8, 1.1, 1.3, 1, .7, .6, .7, .7][i], i => [.5, .6, .9, 1, .8, .5, .4, .5, .5][i]), 'salt', { tint: saltTint }); }
  return finish(s, l, 2.4);
});
// A drum of the wall. Twelve ribs, slits between them, a band of signs, a crest of suns; on its roof a bowl for fire.
function drum(m, rings, n, ribs = 0, deep = 0, width = .3) {
  const A = []; for (let k = 0; k < n; k++) { const a = k / n * TAU, h = width * TAU / n / 2; if (ribs) A.push([a - h, 0], [a - h, deep], [a + h, deep], [a + h, 0]); else A.push([a, 0]); } const N = A.length, P = (i, q) => { const [a, d] = A[i % N]; return [sin(a) * (q[1] + d), q[0], cos(a) * (q[1] + d)]; };
  const round = max(1, Math.round(rings[0][1] * TAU / 12)) * 12;             // whole repeats of any surface round it
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) { const from = m.p.length / 3, a = P(i, rings[k]), b = P(i + 1, rings[k]), c = P(i + 1, rings[k + 1]), d = P(i, rings[k + 1]), mx = a[0] + b[0], mz = a[2] + b[2], flat = abs(rings[k][0] - rings[k + 1][0]) < 1e-6, step = ribs && i % 2 === 0; Q(m, [a, b, c, d], flat ? [0, rings[k][1] > rings[k + 1][1] ? 1 : -1, 0] : step ? (i % 4 === 0 ? [-mz, 0, mx].map(v => -v) : [-mz, 0, mx]).map(v => -v) : [mx, 0, mz]);
    if (!step && !flat) for (let v = from; v < m.p.length / 3; v++) { let q = Math.atan2(m.p[v * 3], m.p[v * 3 + 2]) / TAU; const c = Math.atan2(mx, mz) / TAU; if (q - c > .5) q--; if (c - q > .5) q++; m.uv[v * 2] = q * round; m.uv[v * 2 + 1] = m.p[v * 3 + 1]; } }
  return m;
}
parts.wall_tower = levels(l => {
  const s = new Shape(), r = rng(101), n = by(l, 24, 14, 8), add = (rings, k = 1, layer = 'marble', o = {}) => s.add(normals(drum(blank(), rings, n), 30), layer, { tint: ivory(k, { rain: [12, 8.6, 7.2], ...o }) });
  if (l > 1) { add([[0, 4.5], [7.4, 4], [12.6, 3.8]]); const top = blank(); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; Q(top, [[sin(a) * 3.8, 12.6, cos(a) * 3.8], [sin(b) * 3.8, 12.6, cos(b) * 3.8], [0, 12.4, 0]], [0, 1, 0]); } s.add(top, 'marble', { tint: ivory(.9) }); }
  else {
    add([[0, 4.55], [.9, 4.5], [1.1, 4.12]], 1.02); s.add(drum(blank(), [[1.1, 4.02], [6.95, 3.66]], 12, 1, .24, .34), 'marble', { tint: ivory(.99, { rain: [7.2] }) });
    add([[6.95, 3.95], [7.2, 4.2], [7.3, 4.2], [7.3, 4.32], [7.6, 4.34], [7.6, 3.66], [8.7, 3.6]], 1.04); add([[8.7, 3.6], [8.7, 3.5], [10.2, 3.47], [10.2, 3.6]], 1.05, 'glyph', { tide: -9 }); add([[10.2, 3.6], [11.3, 3.56], [11.3, 3.72], [11.6, 3.72], [11.6, 3.9], [11.9, 3.9], [11.9, 4.08], [12.9, 4.06], [12.9, 3.6], [12.3, 3.58]].filter((_, i) => !l || i !== 2 && i !== 3), 1.05);
    const top = blank(); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; Q(top, [[sin(a) * 3.6, 12.3, cos(a) * 3.6], [sin(b) * 3.6, 12.3, cos(b) * 3.6], [0, 12.4, 0]], [0, 1, 0]); } s.add(top, 'marble', { tint: ivory(.85) });
    // slits: a frame round the dark
    for (let k = 0; k < 6; k++) { const a = (k + .25) / 6 * TAU, g = new Shape(), y = k % 2 ? 3 : 3.9, dark = blank(); g.add(post(blank(), [[y - .22, -.4, .4, 3.6, 4.16], [y, -.4, .4, 3.6, 4.16]], { foot: true, sides: 'lrf' }), 'marble', { tint: ivory(1.08) }); for (const f of [-1, 1]) g.add(post(blank(), [[y, f * .29 - .1, f * .29 + .1, 3.6, 4.14], [y + 1.5, f * .29 - .1, f * .29 + .1, 3.6, 4.1]], { sides: 'lrf', cap: false }), 'marble', { tint: ivory(1.05) }); g.add(post(blank(), [[y + 1.5, -.42, .42, 3.6, 4.16], [y + 1.75, -.42, .42, 3.6, 4.16]], { foot: true, sides: 'lrf' }), 'marble', { tint: ivory(1.08) }); Q(dark, [[-.19, y, 3.98], [.19, y, 3.98], [.19, y + 1.5, 3.9], [-.19, y + 1.5, 3.9]], [0, 0, 1]); g.add(dark, 'marble', { tint: [.1, .1, .11] }); s.join(g, { rot: [0, a, 0] }); }
  }
  for (let k = 0; k < 12; k++) { if (k === 7) continue; const a = (k + .5) / 12 * TAU, m = crest(blank(), 0, 0, 0, l > 1 ? 1 : .86, .2, by(l, 6, 4, 3), k === 3 && !l ? .6 : 1); s.add(m, 'marble', { at: [sin(a) * 3.82, l > 1 ? 12.6 : 12.88, cos(a) * 3.82], rot: [0, a, 0], tint: ivory(1.08) }); }
  if (l < 2) { const v = normals(drum(blank(), [[12.35, .7], [12.7, .5], [13.1, .55], [13.45, 1.02], [13.55, 1.05], [13.55, .92], [13.35, .5], [13.3, .01]], by(l, 12, 7)), 50); s.add(v, 'verdigris', { tint: (x, y) => hypot(x) < .8 && y > 13.2 && y < 13.5 ? [.4, .36, .34] : [1.05, 1.05, 1.05] }); }
  s.add(bank(blank(), Array.from({ length: by(l, 14, 7, 5) + 1 }, (_, i, q) => { const a = i / by(l, 14, 7, 5) * TAU; return [sin(a) * 4.46, cos(a) * 4.46, sin(a), cos(a)]; }), i => { const a = i / by(l, 14, 7, 5) * TAU; return (1.3 + .8 * cos(a)) * (.8 + .5 * noise(sin(a) * 2, cos(a) * 2, 1, 103)); }, i => { const a = i / by(l, 14, 7, 5) * TAU; return (.9 + .5 * cos(a)) * (.8 + .5 * noise(sin(a) * 2, cos(a) * 2, 4, 104)); }, by(l, 2, 1, 1)), 'salt', { tint: saltTint });
  return finish(s, l, 2.6);
});

/* ================================================================ the Arena */
// A ring of 28 bays of 11 degrees and four gates of 13. Every piece is made round the ring's own middle and then moved, so
// that its origin lies 47.5 m out, half way through the stands; +z looks outward. Seen from the sand outward: the podium
// (39.3 m), five tiers of a foot ledge and a seat, the gallery at the tide line, the outer wall (53.5 to 55 m), under the
// gallery a passage that runs all the way round.
const AR = { C: 47.5, bay: 11 * Math.PI / 180, gate: 13 * Math.PI / 180, wall: 55, inner: 53.5, seat0: 39.75, rise: .9, run: 1.9, y0: 1.8, floor: 6.45, amb: 50, ceil: 5.2 };
const ledge = i => ({ r: AR.seat0 + AR.run * i, y: AR.y0 + AR.rise * i });
// The stands' section from the sand up: [radius, height]; what is built lies to its right.
const section = l => {
  const p = l > 1 ? [[39.3, 0], [39.3, 2.4]] : l ? [[39.35, 0], [39.35, 2.4], [39.75, 2.4], [39.75, 1.8]] : [[39.25, 0], [39.25, .32], [39.5, .42], [39.5, 1.86], [39.25, 1.98], [39.25, 2.4], [39.75, 2.42], [39.75, 1.8]];
  for (let i = 0; i < 5; i++) { const { r, y } = ledge(i); if (l > 1) p.push([r + 1, y + (i ? 0 : .6)], [r + 1.05, y + .9]); else if (l) p.push([r + 1.05, y], [r + 1.05, y + .45], [r + 1.9, y + .45], [r + 1.9, y + .9]); else p.push([r + 1.08, y], [r + 1.1, y + .32], [r + 1, y + .33], [r + 1, y + .45], [r + 1.9, y + .43], [r + 1.92, y + .9]); }
  p.push([49.3, 6.3], [49.3, AR.floor], [AR.inner, AR.floor]); return p;
};
const pol = (t, r, y) => [sin(t) * r, y, cos(t) * r - AR.C];
// Sweeps a section round the ring from t0 to t1 in n steps; `side` -1 when what is built lies to its left.
function sweep(m, sec, t0, t1, n, side = 1, wear = 0, seed = 1, at = pol) {
  const w = (t, r, y) => { if (!wear) return at(t, r, y); const u = (t - t0) / (t1 - t0) * 2 - 1, k = wear * (1 - u ** 6); return at(t, r + noise(t * 60, r, y * 2, seed) * k * .8, y < .05 ? y : y - max(0, noise(t * 45, r * .8, y, seed + 1)) * k * 1.6); };
  for (let k = 0; k < n; k++) { const a = lerp(t0, t1, k / n), b = lerp(t0, t1, (k + 1) / n), q = (a + b) / 2; for (let i = 0; i + 1 < sec.length; i++) { const [r0, y0] = sec[i], [r1, y1] = sec[i + 1], dr = r1 - r0, dy = y1 - y0; Q(m, [w(a, r0, y0), w(b, r0, y0), w(b, r1, y1), w(a, r1, y1)], [-dy * sin(q) * side, dr * side, -dy * cos(q) * side]); } }
  return m;
}
// The stands cut through at an angle (or along the line x = `x`): what shows where they end. dir: which way it looks.
function cutFace(m, sec, at, dir) { for (let i = 0; i + 1 < sec.length; i++) { const [r0, y0] = sec[i], [r1, y1] = sec[i + 1]; if (r1 - r0 < .06) continue; Q(m, [at(r0, 0), at(r1, 0), at(r1, y1), at(r0, y0)], dir); } return m; }
const ARAIN = [5.8, 12.1, 13.4], stands = (k = 1) => { const c = ivory(k, { salt: 0 }); return (x, y, z, nx, ny, nz) => { let q = c(x, y, z, nx, ny, nz); if (ny > .6) q = mix(q, SALT, .35 + .35 * smooth(-.2, .3, fbm(x * .6, y, z * .6, 121))); return y < .8 ? mix(q, SALT, smooth(.8, .1, y) * .6) : q; }; };
// One arch of the outer wall, flat: h half its width, w half the opening's; from y0 to y1, or as high as top(x) says.
// Closed at its left (l) and right (r) end when asked.
function cell(s, l, { h = 2.645, w = 1.6, y0 = 0, y1 = 6, spring = 3.3, sill = 0, top = null, ends = '', seed = 1, sg = by(l, 8, 4, 2) }) {
  const r = rng(seed), T = AR.wall - AR.inner, k = AR.inner / AR.wall, arch = u => spring + Math.sqrt(max(0, w * w - u * u)), xs = [-h, -w, ...Array.from({ length: sg - 1 }, (_, i) => -w * cos((i + 1) / sg * Math.PI)), w, h], H = xs.slice(1).map((x, i) => min(y1, top ? max(y0, top((x + xs[i]) / 2)) : y1));
  // of a torn arch only what still rests on its own side is left hanging
  if (top) { const N = H.length, keep = new Set([0, N - 1]), up = i => H[i] > max(arch(xs[i]), arch(xs[i + 1])) + .5; if (H[0] > spring + .3) for (let i = 1; i < N - 1 && up(i); i++) keep.add(i); if (H[N - 1] > spring + .3) for (let i = N - 2; i > 0 && up(i); i--) keep.add(i); for (let i = 0; i < N; i++) if (!keep.has(i)) H[i] = 0; }
  const quad = (a, b, lo0, lo1, hi, kk) => { const m = blank(); Q(m, [[a, lo0, 0], [b, lo1, 0], [b, hi, 0], [a, hi, 0]], [0, 0, 1]); Q(m, [[a * k, lo0, -T], [b * k, lo1, -T], [b * k, hi, -T], [a * k, hi, -T]], [0, 0, -1]); if (hi < y1 - .01) Q(m, [[a, hi, 0], [b, hi, 0], [b * k, hi, -T], [a * k, hi, -T]], [0, 1, 0]); stone(s, m, r, ivory(kk, { rain: ARAIN })); }, base = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], b = xs[i + 1], open = i > 0 && i < xs.length - 2;
    if (!open) { const mid = l || H[i] < (y0 + y1) / 2 + .6 ? null : (y0 + y1) / 2 + r.range(-.5, .3); if (H[i] > y0 + .05) { if (mid) { quad(a, b, y0, y0, mid, r.range(.95, 1.04)); quad(a, b, mid, mid, H[i], r.range(.95, 1.04)); } else quad(a, b, y0, y0, H[i], 1); } base.push(y0); continue; }
    const p = arch(a), q = arch(b); base.push(max(p, q)); if (H[i] < max(p, q) + .12) { H[i] = 0; continue; }
    quad(a, b, p, q, H[i], r.range(.96, 1.05));
    s.add(Q(blank(), [[a, p, 0], [b, q, 0], [b * k, q, -T], [a * k, p, -T]], [-(a + b), -1.2, 0]), 'marble', { tint: ivory(.9) });
    if (!l && !top) { const o = .3, z = .1, P = (u, e) => [u * (1 + e / w), spring + Math.sqrt(max(0, w * w - u * u)) * (1 + e / w), z], A = P(a, 0), B = P(b, 0), c = P(b, o), d = P(a, o), m = Q(blank(), [A, B, c, d], [0, 0, 1]); Q(m, [d, c, [c[0], c[1], 0], [d[0], d[1], 0]], [c[0] + d[0], 1, 0]); stone(s, m, r, ivory(r.range(1.02, 1.12), { rain: ARAIN })); }
  }
  for (const f of [-1, 1]) if (l < 2 || !sill) s.add(Q(blank(), [[f * w, y0, 0], [f * w, min(spring, H[f < 0 ? 0 : H.length - 1]), 0], [f * w * k, min(spring, H[f < 0 ? 0 : H.length - 1]), -T], [f * w * k, y0, -T]], [-f, 0, 0]), 'marble', { tint: ivory(.93) });
  // torn edges: where one strip stands higher than the next
  if (top) for (let i = 0; i + 1 < H.length; i++) { const A = H[i], B = H[i + 1], x = xs[i + 1]; if (abs(A - B) < .02) continue; const lo = max(min(A, B), A > B ? base[i] : base[i + 1]), hi = max(A, B); if (hi > lo) s.add(Q(blank(), [[x, lo, 0], [x, hi, 0], [x * k, hi, -T], [x * k, lo, -T]], [A > B ? 1 : -1, 0, 0]), 'marble', { tint: ivory(.86) }); }
  for (const [e, x, i] of [['l', -h, 0], ['r', h, H.length - 1]]) if (ends.includes(e) && H[i] > y0) s.add(Q(blank(), [[x, y0, 0], [x, H[i], 0], [x * k, H[i], -T], [x * k, y0, -T]], [x, 0, 0]), 'marble', { tint: ivory(.84) });
  if (sill && l < 2) s.add(post(blank(), [[y0, -w - .02, w + .02, -.62, -.12], [y0 + sill, -w - .02, w + .02, -.6, -.14]], { sides: 'bf' }), 'marble', { tint: ivory(1.04, { rain: [y0 + sill] }) });
}
// Half a column against the wall, from y0 to y1 (its middle at the origin, standing out toward +z).
function halfColumn(s, l, y0, y1, rad = .4, brokenAt = 0) {
  if (l > 1) return; const n = by(l, 6, 3), hi = brokenAt || y1, prof = l ? [[y0, rad * 1.1], [y1, rad]] : [[y0 + .5, rad * 1.12], [y0 + .62, rad], [min(hi, y1 - .55), rad * .88], ...(brokenAt ? [] : [[y1 - .5, rad * 1.02], [y1 - .3, rad * 1.45]])], m = blank();
  for (let i = 0; i + 1 < prof.length; i++) for (let k = 0; k < n; k++) { const a = (k / n - .5) * Math.PI, b = ((k + 1) / n - .5) * Math.PI, P = (t, q) => [sin(t) * q[1], q[0], cos(t) * q[1] * 1.15]; Q(m, [P(a, prof[i]), P(b, prof[i]), P(b, prof[i + 1]), P(a, prof[i + 1])], [sin((a + b) / 2), 0, cos((a + b) / 2)]); }
  s.add(normals(m, 50), 'marble', { tint: ivory(1.05, { rain: ARAIN }) }); const q = blank(), w = rad * 1.4; if (!l) { post(q, [[y0, -w, w, -.1, w * 1.1], [y0 + .5, -w, w, -.1, w * 1.1]], { sides: 'lrf' }); if (!brokenAt) post(q, [[y1 - .3, -w * 1.05, w * 1.05, -.1, w * 1.15], [y1, -w * 1.05, w * 1.05, -.1, w * 1.15]], { sides: 'lrf', cap: false, foot: true }); s.add(q, 'marble', { tint: ivory(1.03, { rain: ARAIN }) }); }
}
const belt = [[55, 5.72], [55.16, 5.8], [55.2, 6.02], [55.5, 6.14], [55.54, 6.4], [55, 6.5]], eaves = [[55, 12], [55.16, 12.08], [55.2, 12.3], [55.55, 12.46], [55.6, 12.75], [55.12, 12.82], [55.1, 13.55], [55.3, 13.65], [55.3, 13.95], [53.4, 13.95], [53.4, 12.1]];
// Joins a flat piece made against the wall's outer face at angle t.
const against = (s, g, t) => s.join(g, { rot: [0, t, 0], at: [sin(t) * AR.wall * cos(AR.bay / 4), 0, cos(t) * AR.wall * cos(AR.bay / 4) - AR.C] });
// The outer wall of a bay. fall: 0 whole; 1: its upper storey falls away toward +x; -1: toward -x.
function outerWall(s, l, fall, seed) {
  const D = AR.bay, half = D / 2;
  [-1, 1].forEach((f, i) => {
    const g = new Shape(), t = f * D / 4; cell(g, l, { y1: 5.8, seed: seed + i });
    const slope = fall ? x => 12.9 - (f * 2.645 + x + 5.29) * fall * .62 * 1.15 + (fall < 0 ? -6.9 : 0) + round(noise(x * 1.7 + f * 3, 1, seed, 131) * 3) * .45 : null;
    cell(g, l, { w: 1.42, y0: 6.45, y1: 12.1, spring: 9.6, sill: .75, top: slope, seed: seed + 5 + i, ends: fall > 0 && f > 0 ? 'r' : fall < 0 && f < 0 ? 'l' : '' }); against(s, g, t);
  });
  for (const t of [-half, 0]) { const g = new Shape(); halfColumn(g, l, 0, 5.75, .42); const cut = !fall ? 0 : fall > 0 ? (t < 0 ? 0 : 9.4) : (t < 0 ? 7.4 : 8.9); halfColumn(g, l, 6.45, 12.05, .36, cut); s.join(g, { rot: [0, t, 0], at: [sin(t) * AR.wall, 0, cos(t) * AR.wall - AR.C] }); }
  const n = by(l, 2, 2, 1), pick = (sec, ids) => l ? ids.map(i => sec[i]) : sec;
  s.add(sweep(blank(), l > 1 ? [[55, 5.8], [55.4, 6.2], [55, 6.5]] : pick(belt, [0, 3, 4, 5]), -half, half, n, -1), 'marble', { tint: ivory(1.05, { rain: [6.4] }) });
  // a ledge along the inner face, under the open sky
  if (l < 2 && !fall) s.add(sweep(blank(), l ? [[53.45, 12.1], [53.05, 12.35], [53.45, 12.7]] : [[53.45, 12.05], [53.3, 12.12], [53.05, 12.4], [53.05, 12.62], [53.45, 12.7]], -half, half, n, 1), 'marble', { tint: ivory(1.05, { rain: [12.6] }) });
  const a = fall < 0 ? half * .76 : -half, b = fall > 0 ? -half * .76 : half; if (!fall || l < 2) { const sec = l > 1 ? [[55, 12.1], [55.3, 13.95], [53.4, 13.95], [53.4, 12.1]] : pick(eaves, [0, 3, 4, 5, 8, 9, 10]), m = sweep(blank(), sec, a, b, fall ? 1 : n, -1); if (fall) for (let i = 1; i + 1 < sec.length; i++) { const t = fall > 0 ? b : a; Q(m, [pol(t, ...sec[0]), pol(t, ...sec[i]), pol(t, ...sec[i + 1])], [fall * cos(t), 0, 0]); } s.add(m, 'marble', { tint: ivory(1.06, { rain: [12.7, 13.9] }) }); }
}
// The passage under the gallery, and the gallery's own floor.
function passage(s, l) { const h = AR.bay / 2, m = blank(), n = by(l, 2, 2, 1); sweep(m, l > 1 ? [[50, 0], [50, 5.2]] : [[50, 0], [50, 4.3], [50.6, 5.05], [51.75, 5.3], [52.9, 5.05], [53.5, 4.3]].filter((_, i) => !l || i !== 2 && i !== 4), -h, h, n, -1); s.add(m, 'marble', { tint: ivory(.8) }); }
function aisle(s, l) {                              // the stair between two wedges of seats, on the joint at -x
  if (l) return; const g = new Shape(), m = blank(); for (let i = 0; i < 5; i++) { const { r, y } = ledge(i); for (const [a, b, c, d] of [[r + .55, r + 1.12, y, y + .225], [r + 1.42, r + 1.93, y + .4, y + .675]]) post(m, [[c, -.6, .6, a - AR.C, b - AR.C], [d, -.6, .6, a - AR.C + .02, b - AR.C]], { sides: 'lrb' }); }
  g.add(m, 'marble', { tint: stands(1.06) }); const t = -AR.bay / 2; s.join(g, { rot: [0, t, 0], at: [-sin(-t) * AR.C, 0, cos(t) * AR.C - AR.C] });
}
const footBank = (s, l, seed) => { if (l > 1) return; const n = by(l, 10, 4), path = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n - .5) * AR.bay; return [sin(t) * 55.35, cos(t) * 55.35 - AR.C, sin(t), cos(t)]; }), k = i => (i === 0 || i === n ? .95 : .85 + .45 * noise(i * .6, seed, 0, 140)); s.add(bank(blank(), path, i => 1.7 * k(i), i => (i % 5 === 0 ? 1.1 : .28) * k(i) + .1), 'salt', { tint: saltTint }); };
function arenaBay(l, fall, seed) {
  const s = new Shape(), h = AR.bay / 2, sec = section(l);
  if (l) s.add(sweep(blank(), sec, -h, h, by(l, 4, 2, 1), 1), 'marble', { tint: stands() });
  else for (let k = 0, r = rng(seed); k < 4; k++) for (const [i0, i1] of [[0, 7], [7, 13], [13, 19], [19, 25], [25, 31], [31, 37], [37, sec.length - 1]]) stone(s, sweep(blank(), sec.slice(i0, i1 + 1), lerp(-h, h, k / 4), lerp(-h, h, (k + 1) / 4), 1, 1), r, stands(r.range(.95, 1.05)));
  aisle(s, l); passage(s, l); outerWall(s, l, fall, seed); footBank(s, l, seed);
  if (fall) { const m = blank(); cutFace(m, sec.slice(0, -1), (r, y) => pol(fall * h, r, y), [fall, 0, 0]); Q(m, [pol(fall * h, 50, 5.1), pol(fall * h, AR.inner, 5.1), pol(fall * h, AR.inner, AR.floor), pol(fall * h, 50, AR.floor)], [fall, 0, 0]); s.add(split(m, l ? 9 : 2.2), 'stone', { tint: (x, y, z, ...q) => mul(ivory(1.05, {})(x, y, z, ...q), .85 + noise(z * 1.5, y * 1.5, 3, 141) * .25) });
    if (l < 2) { const [x, , z] = pol(fall * h * .93, 51.7, 0); salted(s, dune(1.8, 1.9, 1.9, 142, by(l, 9, 6), 2), [x, 0, z]); blocks(s, [[x - fall * .7, .5, z - .8, 1.2, .8, .9, .6, .3, .2], [x - fall * .3, 1.3, z + .5, 1.1, .7, .8, 2, .2, .4], [x - fall * 1.5, 0, z + .8, .8, .6, .7, 1.2]], l); } const r = rng(seed + 9), list = []; for (let i = 0; i < by(l, 13, 5, 0); i++) { const k = floor(r() * 5), q = ledge(k), t = fall * h * r.range(0, .95), w = r.range(.55, 1.05); const p = pol(t, q.r + .6, q.y + .1); list.push([p[0], p[1], p[2], w * 1.4, w * .7, w, r() * 6, r.range(-.2, .2), r.range(-.2, .2)]); } blocks(s, list, l); }
  return finish(s, l, 2.6);
}
parts.arena_bay = levels(l => arenaBay(l, 0, 110));
parts.arena_bay_broken = levels(l => arenaBay(l, 1, 120));
parts.arena_bay_broken_b = levels(l => arenaBay(l, -1, 130));
// Where it came down altogether: the first two tiers, then a slope of rubble and salt that runs out through the outer wall.
parts.arena_bay_ruin = levels(l => {
  const s = new Shape(), h = AR.bay / 2, r = rng(150), full = section(l), cut = full.findIndex(p => p[0] > ledge(2).r + .5), sec = full.slice(0, cut);
  s.add(sweep(blank(), sec, -h, h, by(l, 4, 2, 1), 1), 'marble', { tint: stands(.98) });
  // the slope: blocks and dust, steep toward the stands, long toward the outside
  const H = (x, z) => { const rr = z + AR.C, c = floor(x / 1.1), q = floor(z / .9), low = lerp(4.1, 1.2, smooth(43, 50, rr)) * smooth(60, 53.5, rr + abs(x) * .3); return max(-.2, low + (noise(c * 4.1, q * 3.3, 1, 151) * .55 + fbm(x * .5, 1, z * .5, 152) * 1.1) * smooth(59, 55, rr)); };
  if (l < 2) s.add(carve((x, y, z) => max((y - H(x, z)) * .7, 43.4 - AR.C - z, abs(x) - tan(h) * (z + AR.C) - .3), [-6.4, 0, -4.4], [6.4, 5.8, 12], by(l, .28, .5), by(l, 900, 210), { error: .03, hard: 36, floor: true }), 'marble', { tint: (x, y, z, nx, ny, nz) => { const c = ivory(.92)(x, y, z, nx, ny, nz); return ny > .7 ? mix(c, SALT, smooth(-.15, .25, fbm(x * .4, y, z * .4, 153)) * .8) : c; } });
  else { const m = blank(); for (const f of [[43.5, 4.3, 47, 3.2], [47, 3.2, 51, 1.7], [51, 1.7, 57, -.05]]) { const [a, y0, b, y1] = f; Q(m, [pol(-h, a, y0), pol(h, a, y0), pol(h, b, y1), pol(-h, b, y1)], [0, 1, 0]); } s.add(m, 'marble', { tint: ivory(1.02) }); }
  // stumps of the outer wall
  [-1, 1].forEach((f, i) => { const g = new Shape(); cell(g, min(l, 1), { y1: 5.8, seed: 160 + i, sg: 3, top: x => 3.6 - i * 1.4 + round(noise(x * 2.1, i, 3, 161) * 3) * .5, ends: 'lr' }); if (l < 2) against(s, g, f * AR.bay / 4); });
  if (l < 2) { fragment(s, l, [2.2, 2.1, 7.6], [.5, .8, .3], 4, 162); fragment(s, l, [-2.6, 2.6, 2.2], [-.4, -1.1, .5], 3, 163); }
  const list = []; for (let i = 0; i < by(l, 24, 10, 4); i++) { const t = r.range(-h, h) * .95, q = r.range(44, 59), p = pol(t, q, 0), w = r.range(.6, 1.35); list.push([p[0], max(-.1, H(p[0], p[2]) - w * .2), p[2], w * r.range(1.1, 1.8), w * .7, w, r() * 6, r.range(-.4, .4), r.range(-.4, .4)]); } blocks(s, list, l);
  if (l < 2) { const drum1 = tube([[-3.6, 1.2, 9.5, .42], [-1, .75, 10.4, .38]], by(l, 9, 6), {}); s.add(drum1, 'marble', { tint: ivory(1.05) }); }
  return finish(s, l, 2.6);
});
// The way in: 8 m clear between the stands, open to the sky as far as the gallery, then a vault through a portal that
// stands over the ring, a gold sun over it on both sides. Doors on either hand lead into the passage round the ring.
parts.arena_gate = levels(l => {
  const s = new Shape(), r = rng(170), h = AR.gate / 2, sec = section(l), X = 4, Z = q => q - AR.C, W = 6.22, F = 56.3, B = 49.3, TOP = 15.2, SP = 5.3, n = by(l, 12, 7, 4);
  for (const f of [-1, 1]) {
    // the ends of the stands: from the way's edge to the joint
    const at = (u, q, y) => { const e = tan(h) * q; return [f * lerp(X, e, u), y, Z(q) - (u ? q * (1 - cos(h)) : q * (1 - cos(h)))]; }, m = blank(); for (let i = 0; i + 1 < sec.length - 1; i++) { const [r0, y0] = sec[i], [r1, y1] = sec[i + 1]; Q(m, [at(0, r0, y0), at(1, r0, y0), at(1, r1, y1), at(0, r1, y1)], [0, r1 - r0, -(y1 - y0)]); } s.add(m, 'marble', { tint: stands() });
    const c = blank(); cutFace(c, sec.slice(0, -1), (q, y) => [f * X, y, Z(q)], [-f, 0, 0]); s.add(c, 'marble', { tint: ivory(.95, { rain: [6] }) });
    // a coping that climbs with them, a block at its foot
    const slab = blank(), y = q => 2.75 + (q - 39.2) * .47, x0 = f > 0 ? 3.96 : -4.5, x1 = f > 0 ? 4.5 : -3.96; for (const [a, b] of l ? [[39.2, 49.4]] : [[39.2, 42.5], [42.5, 46], [46, 49.4]]) { const P = (q, x, o) => [x, y(q) + o, Z(q)]; Q(slab, [P(a, x0, 0), P(a, x1, 0), P(b, x1, 0), P(b, x0, 0)], [0, 1, 0]); for (const [x, d] of [[x0, -1], [x1, 1]]) Q(slab, [P(a, x, 0), P(b, x, 0), P(b, x, -1.6), P(a, x, max(-1.6, -2.7))], [d, 0, 0]); if (a === 39.2) Q(slab, [P(a, x0, 0), P(a, x1, 0), P(a, x1, -.95), P(a, x0, -.95)], [0, 0, -1]); } s.add(slab, 'marble', { tint: ivory(1.07) });
    if (l < 2) { const g = blank(), a = min(f * 3.9, f * 5), b = max(f * 3.9, f * 5); post(g, [[0, a, b, Z(38.7), Z(39.6)], [.4, a, b, Z(38.7), Z(39.6)], [.4, a + .06, b - .06, Z(38.78), Z(39.6)], [3, a + .1, b - .1, Z(38.82), Z(39.6)], [3, a - .06, b + .06, Z(38.66), Z(39.7)], [3.3, a - .06, b + .06, Z(38.66), Z(39.7)]], {}); s.add(g, 'marble', { tint: ivory(1.05, { rain: [3] }) }); }
    // the portal's flank: the wall of the way and the outer cheek, a door through both
    const d0 = 50.4, d1 = 53.1, dh = 3.7, side = (x, q0, q1, lo, hi, dx) => s.add(Q(blank(), [[x, lo, Z(q0)], [x, lo, Z(q1)], [x, hi, Z(q1)], [x, hi, Z(q0)]], [dx, 0, 0]), 'marble', { tint: ivory(r.range(.95, 1.04), { rain: [SP, 14] }) });
    side(f * X, B, d0, 0, SP, -f); side(f * X, d1, F, 0, SP, -f); side(f * X, d0, d1, dh, SP, -f);
    side(f * W, B, F, 6.4, TOP, f); if (l < 2) { side(f * W, d1, F, 0, 6.4, f); side(f * W, d0, d1, dh, 6.4, f); side(f * W, B, d0, 0, 6.4, f); for (const [q, d] of [[d0, 1], [d1, -1]]) s.add(Q(blank(), [[f * X, 0, Z(q)], [f * W, 0, Z(q)], [f * W, dh, Z(q)], [f * X, dh, Z(q)]], [0, 0, d]), 'marble', { tint: ivory(.85) }); s.add(Q(blank(), [[f * X, dh, Z(d0)], [f * W, dh, Z(d0)], [f * W, dh, Z(d1)], [f * X, dh, Z(d1)]], [0, -1, 0]), 'marble', { tint: ivory(.7) }); }
  }
  // both faces of the portal, the vault between them
  const P = k => [-cos(k / n * Math.PI) * X, SP + sin(k / n * Math.PI) * X];
  for (const [z, d] of [[Z(F), 1], [Z(B), -1]]) {
    for (const f of [-1, 1]) for (const [a, b] of l ? [[0, SP], [SP, TOP]] : [[0, 2.7], [2.7, SP], [SP, 9.8], [9.8, TOP]]) stone(s, Q(blank(), [[f * X, a, z], [f * W, a, z], [f * W, b, z], [f * X, b, z]], [0, 0, d]), r, ivory(r.range(.95, 1.05), { rain: [SP, 11, 14] }));
    for (let k = 0; k < n; k++) { const a = P(k), b = P(k + 1); stone(s, Q(blank(), [[...a, z], [...b, z], [b[0], TOP, z], [a[0], TOP, z]], [0, 0, d]), r, ivory(r.range(.96, 1.04), { rain: [11, 14] })); if (l > 1) continue;
      const o = 1.2, u = v => [v[0] * o, SP + (v[1] - SP) * o], e = d * (.16 + (l ? 0 : (k % 2) * .1)), m = Q(blank(), [[...a, z + e], [...b, z + e], [...u(b), z + e], [...u(a), z + e]], [0, 0, d]); Q(m, [[...u(a), z + e], [...u(b), z + e], [...u(b), z], [...u(a), z]], [a[0] + b[0], 2, 0]); Q(m, [[...a, z + e], [...b, z + e], [...b, z], [...a, z]], [-a[0] - b[0], -2, 0]); if (!l) for (const [v, g] of [[a, -1], [b, 1]]) Q(m, [[...v, z + e], [...u(v), z + e], [...u(v), z], [...v, z]], [g * (v[1] - SP), -g * v[0], 0]); stone(s, m, r, ivory(r.range(1.02, 1.12), { rain: [11] })); }
  }
  for (let k = 0; k < n; k++) { const a = P(k), b = P(k + 1), m = blank(); for (const [q0, q1] of l ? [[B, F]] : [[B, 51.6], [51.6, 54], [54, F]]) Q(m, [[...a, Z(q0)], [...b, Z(q0)], [...b, Z(q1)], [...a, Z(q1)]], [-a[0] - b[0], -1, 0]); s.add(m, 'marble', { tint: ivory(.9) }); }
  // plinths, impost, the crown of the portal
  const all = (rings, k = 1.05, sides = 'lrbf', cap = false) => s.add(post(blank(), rings.map(([y, o]) => [y, -W - o, W + o, Z(B) - o, Z(F) + o]), { sides, cap }), 'marble', { tint: ivory(k, { rain: [13.8, 15] }) });
  if (l > 1) all([[TOP - .6, 0], [TOP - .5, .5], [TOP, .5]], 1.05, 'lrbf', true); else { all([[13.6, 0], [13.75, .16], [14.05, .2], [14.3, .55], [14.75, .6], [14.75, .1], [TOP, .06]], 1.05, 'lrbf', true);
    for (const f of [-1, 1]) for (const [z, d] of [[Z(F), 1], [Z(B), -1]]) { const a = min(f * 3.96, f * 6.3), b = max(f * 3.96, f * 6.3), g = (y, o) => d > 0 ? [y, a - (f < 0 ? o : 0), b + (f > 0 ? o : 0), z - .05, z + .1 + o] : [y, a - (f < 0 ? o : 0), b + (f > 0 ? o : 0), z - .1 - o, z + .05]; if (d > 0) s.add(post(blank(), [g(0, .3), g(1, .28), g(1.2, .06)], {}), 'marble', { tint: ivory(1.03) }); s.add(post(blank(), [g(SP - .4, .02), g(SP - .3, .22), g(SP, .24)], { foot: true }), 'marble', { tint: ivory(1.06, { rain: [SP] }) }); }
    for (const f of [-1, 1]) { const g = new Shape(); halfColumn(g, l, 1.1, 13.7, .5); s.join(g, { at: [f * 5.35, 0, Z(F)] }); } }
  // the rising sun over it: a half disc of stone, a disc of gold with its rays on either face
  const m = blank(); crest(m, 0, TOP - .05, Z((B + F) / 2), 3.1, 1.1, by(l, 14, 9, 6)); s.add(m, 'marble', { tint: ivory(1.08, { rain: [18] }) });
  for (const [z, d] of [[Z(F), 1], [Z(B), -1]]) { const g = blank(), c = 11.7, k = by(l, 18, 12, 8); for (let i = 0; i < k; i++) { const a = i / k * TAU, b = (i + 1) / k * TAU, p = (q, t, e) => [sin(q) * t, c + cos(q) * t, z + d * e]; Q(g, [p(a, 1.02, .16), p(b, 1.02, .16), p(0, 0, .3)], [0, 0, d]); if (l < 2) Q(g, [p(a, 1.02, .16), p(b, 1.02, .16), p(b, 1.1, 0), p(a, 1.1, 0)], [sin((a + b) / 2), cos((a + b) / 2), d * .3]); }
    if (l < 2) for (let i = 0; i < 17; i++) { const a = (i + .5) / 17 * TAU, u = [sin(a), cos(a)], v = [u[1], -u[0]], q = (e, o, y) => [u[0] * e + v[0] * o, c + u[1] * e + v[1] * o, z + d * y], L = i % 2 ? 1.6 : 1.85; Q(g, [q(1.18, .1, .1), q(1.18, -.1, .1), q(L, 0, .04)], [0, 0, d]); } s.add(g, 'gold', { tint: [1.15, 1.1, 1.05] }); }
  if (l < 2) for (const f of [-1, 1]) s.add(bank(blank(), [[f * 4.1, Z(56.7), f * -.7, .8], [f * 5.2, Z(56.8), 0, 1], [f * 6.4, Z(56.6), f * .7, .7]], i => [1.2, 1.9, 1.6][i], i => [.6, 1.3, 1.1][i]), 'salt', { tint: saltTint });
  return finish(s, l, 3);
});

/* ---------- those who watch ---------- */
// Five in a row, feet at the origin's height, the seat .45 over it; they came to see something and never got up. Each row of
// `poses`: [x, how far bent forward, head turned, head bowed, left hand, right hand, lean to a neighbour]; hands: 0 on the
// knee, 1 to the mouth, 2 shading the eyes, 3 fallen between the knees; head null: gone.
const POSES = {
  a: [[-1.42, .1, .1, .12, 0, 0, 0], [-.72, .34, -.1, .3, 3, 3, .04], [-.02, .04, 0, -.05, 0, 2, 0], [.66, .2, .35, .2, 0, 0, .16], [1.4, .16, -.25, .1, 1, 0, 0]],
  b: [[-1.4, .5, 0, .6, 3, 3, 0], [-.7, .12, .2, .05, 0, 0, -.05], [.04, .16, null, 0, 0, 0, .02], [.72, .08, -.2, 0, 1, 1, 0], [1.38, .26, -.5, .25, 0, 3, -.2]],
  c: [[-1.36, .14, .4, .15, 0, 0, .22], [-.74, .06, -.05, -.08, 2, 0, 0], [.7, .3, .1, .35, 0, 0, 0], [1.4, .1, 0, .06, 0, 1, 0]]          // (a place left empty)
};
function sitter([x, bend, turn, bow, left, right, tip], i) {
  const n = (k, a = .05) => noise(i * 7.3, k * 3.1, x * 2, 180) * a, H = 1 + n(1, .09), hip = [x, .56, -.24], chest = [x + tip * .5, .56 + .42 * H, -.27 + bend * .5], neck = [x + tip * .72, chest[1] + .15 - bend * .06, chest[2] + bend * .16 + .01], head = [neck[0] + sin(turn || 0) * .03, neck[1] + .13 - max(0, bow) * .08, neck[2] + .03 + bow * .16];
  const f = [], knee = e => [x + e * (.13 + n(2 + e, .05)), .53, .2 + n(4 + e, .06)], foot = e => [x + e * (.13 + n(6 + e, .06)), .05, .22 + n(8 + e, .12)];
  const robe = S.blend(.09, S.limb(hip, chest, .2, .175), S.limb([chest[0] - .13, chest[1] + .05, chest[2]], [chest[0] + .13, chest[1] + .05, chest[2]], .1), S.ellipsoid([.24, .16, .22], [x, .55, -.22]), ...[-1, 1].flatMap(e => [S.limb([x + e * .09, .56, -.2], knee(e), .115, .085), S.limb(knee(e), foot(e), .085, .06), S.limb(foot(e), [foot(e)[0], .04, foot(e)[2] + .13], .055, .04)]), S.limb([x - .12, .3, .1], [x + .12, .3, .1], .1));
  const arm = (e, how) => { const sh = [chest[0] + e * .2, chest[1] + .05, chest[2] + .01], el = how === 2 ? [sh[0] + e * .16, sh[1] + .02, sh[2] + .2] : how === 1 ? [sh[0] + e * .04, sh[1] - .26, sh[2] + .16] : [sh[0] + e * .07, .74, sh[2] + .14], k = knee(e), hand = how === 2 ? [head[0] + e * .05, head[1] + .07, head[2] + .17] : how === 1 ? [head[0] + e * .03, head[1] - .1, head[2] + .13] : how === 3 ? [x + e * .03, .46, .24] : [k[0], k[1] + .1, k[2] - .02]; return S.blend(.03, S.limb(sh, el, .07, .052), S.limb(el, hand, .052, .04)); };
  f.push(robe, arm(-1, left), arm(1, right));
  f.push(S.limb(neck, turn === null ? [neck[0], neck[1] + .02, neck[2]] : [head[0], head[1] - .06, head[2]], .068, .052));
  // the head apart, so that the thinner leaves it its face: brow, sockets, a jaw that has dropped
  const skull = turn === null ? null : { at: head, f: S.move(S.blend(.02, S.carve(.018, S.blend(.03, S.ellipsoid([.09, .112, .112], [0, .035, -.01]), S.ellipsoid([.058, .075, .07], [0, -.07, .035]), S.ellipsoid([.075, .02, .03], [0, .045, .085])), S.ellipsoid([.026, .024, .04], [.036, .008, .105]), S.ellipsoid([.026, .024, .04], [-.036, .008, .105]), S.ellipsoid([.024, .03, .05], [0, -.095, .1])), S.limb([0, .03, .1], [0, -.03, .122], .012, .02)), head, turn, bow * .8) };
  return { body: S.blend(.045, ...f), skull };
}
for (const [name, poses] of Object.entries(POSES)) parts['arena_spectator_' + name] = levels(l => {
  const s = new Shape(), tint = (x, y, z, nx, ny, nz) => { const k = fbm(x * 5, y * 5, z * 5, 183); let c = mul([1.02, 1, .95], 1 + k * .35); c = mix(c, [.62, .55, .47], smooth(.15, -.4, ny) * .55); return mix(c, SALT, smooth(.45, .9, ny) * .7); };
  if (l > 1) { for (const [i, [x, bend, turn, bow, , , tip]] of poses.entries()) { const m = blank(), cx = x + tip * .6, cz = -.25 + bend * .5; // a back, a lap, a head: seventeen faces
      Q(m, [[x - .2, 0, .22], [x + .2, 0, .22], [x + .2, .6, .24], [x - .2, .6, .24]], [0, 0, 1]); Q(m, [[x - .2, .6, .24], [x + .2, .6, .24], [cx + .2, .66, -.1], [cx - .2, .66, -.1]], [0, 1, 0]);
      Q(m, [[x - .23, .58, 0], [x + .23, .58, 0], [cx + .2, 1.12, cz + .12], [cx - .2, 1.12, cz + .12]], [0, 0, 1]); Q(m, [[x - .24, .4, -.42], [x + .24, .4, -.42], [cx + .2, 1.12, cz - .1], [cx - .2, 1.12, cz - .1]], [0, 0, -1]); for (const f of [-1, 1]) Q(m, [[x + f * .24, .4, -.42], [x + f * .23, .5, .2], [cx + f * .2, 1.12, cz + .12], [cx + f * .2, 1.12, cz - .1]], [f, 0, 0]); Q(m, [[cx - .2, 1.12, cz - .1], [cx + .2, 1.12, cz - .1], [cx + .2, 1.12, cz + .12], [cx - .2, 1.12, cz + .12]], [0, 1, 0]);
      if (turn !== null) post(m, [[1.08, cx - .07, cx + .07, cz - .06 + bow * .16, cz + .1 + bow * .16], [1.38 - bow * .1, cx - .075, cx + .075, cz - .05 + bow * .16, cz + .12 + bow * .16]], { sides: 'lrbf' }); s.add(m, 'salt', { tint: mul([1, .98, .93], .82 + noise(i * 3, 1, 1, 184) * .1) }); }
    return s.shade({ reach: .5, dark: .45, rays: 20 }); }
  const all = poses.map((q, i) => sitter(q, i + name.charCodeAt(0) * 5)), field = S.union(...all.map(q => q.body)), folds = l ? field : (x, y, z) => { const d = field(x, y, z); return abs(d) > .12 ? d : d + abs(sin(y * 17 + sin(x * 9 + z * 5) * 2.2)) * .014 * smooth(1.15, .9, y) + noise(x * 11, y * 11, z * 11, 185) * .012; };
  const x0 = min(...poses.map(q => q[0])) - .5, x1 = max(...poses.map(q => q[0])) + .5; const fine = m => { m.uv = m.uv.map(v => v * 2.2); return m; };     // (its needles are small beside a hand)
  s.add(fine(carve(folds, [x0, 0, -.62], [x1, 1.62, .55], by(l, .036, .058), by(l, 1060, 270), { error: by(l, .05, .09), floor: true })), 'salt', { tint });
  for (const { skull: k } of all) if (k) s.add(fine(carve(k.f, k.at.map((v, i) => v - [.16, .22, .17][i]), k.at.map((v, i) => v + [.16, .2, .2][i]), by(l, .02, .036), by(l, 110, 26), { error: .2 })), 'salt', { tint: mul([1.04, 1.02, .97], 1) });
  // crust that joined them to their seat
  s.add(bank(blank(), Array.from({ length: by(l, 9, 4) }, (_, i) => [lerp(-1.75, 1.75, i / by(l, 8, 3)), -.2, 0, 1]), i => .28 * (.6 + noise(i, 1, 1, 186) * .6), i => .52, 1), 'salt', { tint: mul(SALT, .95) });
  return s.shade({ reach: .5, dark: .25, bias: .01, rays: by(l, 40, 28) });
});

/* ---------- in the sand, and on it ---------- */
// The sun the sand was swept round: bronze, its rays of three lengths, gold in its rings. The salt has begun to take it.
parts.arena_sun = levels(l => {
  const s = new Shape(), n = by(l, 48, 24, 12), green = (x, y, z) => { const k = fbm(x * .7, 0, z * .7, 190); return mix([1.1, 1.08, 1.05], [.62, .5, .42], smooth(0, .4, k) * .8); };
  const ring = (a, b, y0, y1, layer, tint) => { const m = blank(); for (let k = 0; k < n; k++) { const u = k / n * TAU, v = (k + 1) / n * TAU, P = (t, q, y) => [sin(t) * q, y, cos(t) * q]; Q(m, [P(u, a, y0), P(v, a, y0), P(v, b, y1), P(u, b, y1)], [0, 1, 0]); } s.add(m, layer, { tint }); };
  if (l > 1) { ring(0, 3.4, .07, .07, 'verdigris', green); ring(3.4, 4, .07, .07, 'gold', [1, .95, .9]); ring(4, 6, .07, .06, 'verdigris', green); }
  else { ring(0, 1.1, .1, .09, 'gold', [1.1, 1.05, 1]); ring(1.1, 1.25, .09, .04, 'verdigris', [.5, .42, .4]); ring(1.25, 3.3, .06, .08, 'verdigris', green); ring(3.3, 3.42, .08, .035, 'verdigris', [.4, .36, .34]); ring(3.42, 4.05, .06, .06, 'gold', [1.08, 1.03, 1]); ring(4.05, 4.18, .035, .08, 'verdigris', [.4, .36, .34]); ring(4.18, 5.7, .08, .07, 'verdigris', green); ring(5.7, 5.95, .07, -.04, 'verdigris', [.55, .5, .46]); }
  // the way of its rays goes round: an eclipse has already begun on its western side. They stand a hand above the floor,
  // with sides, or the sand would swallow them
  const m = blank(), rays = by(l, 30, 30, 15); for (let k = 0; k < rays; k++) { const i = l > 1 ? k * 2 : k, a = (i + .5) / 30 * TAU, L = [9.6, 7.6, 8.6][i % 3], P = (q, o, y) => [sin(a) * q + cos(a) * o, y, cos(a) * q - sin(a) * o], w = by(l, .42, .42, .6); if (i % 11 === 7) continue; if (l > 1) Q(m, [P(5.9, -w, .09), P(5.9, w, .09), P(L, 0, .08)], [0, 1, 0]); else for (const f of [-1, 1]) { Q(m, [P(5.95, 0, .17), P(5.95, f * w, .08), P(L, 0, .09)], [f * cos(a), 3, -f * sin(a)]); if (!l) Q(m, [P(5.95, f * w, .08), P(L, 0, .09), P(L, 0, -.06), P(5.95, f * w, -.06)], [f * cos(a), 0, -f * sin(a)]); } }
  s.add(m, 'verdigris', { tint: green });
  if (l < 2) for (const [x, z, a, b, h, q] of [[-4.6, 3.4, 3.4, 2.2, .2, 191], [6.8, -3.4, 2.4, 1.7, .16, 192]]) salted(s, dune(a, b, h, q, by(l, 11, 7), 2), [x, 0, z]);
  return s.shade({ reach: .4, dark: .5, rays: 20 });
});
// A bowl on a white foot, held by nothing but its own weight; coals that did not go out.
parts.arena_bowl = levels(l => {
  const s = new Shape(), n = by(l, 14, 8, 5); s.add(lathe(by(l, [[.5, 0], [.5, .14], [.42, .2], [.24, .3], [.2, .62], [.24, .9], [.34, 1.02], [.34, 1.1], [.12, 1.12]], [[.5, 0], [.44, .2], [.21, .4], [.3, 1.1], [.1, 1.12]], [[.46, 0], [.22, .4], [.28, 1.1]]), n, { hard: 35 }), 'marble', { tint: ivory(1.06, { rain: [1] }) });
  s.add(lathe(by(l, [[.12, 1.1], [.34, 1.18], [.55, 1.36], [.62, 1.56], [.66, 1.58], [.64, 1.63], [.56, 1.6], [.46, 1.5]], [[.12, 1.1], [.5, 1.3], [.64, 1.6], [.46, 1.5]], [[.2, 1.1], [.62, 1.6], [.4, 1.5]]), n, { hard: 40 }), 'verdigris', { tint: (x, y, z) => mix([1.05, 1.05, 1.02], [.55, .45, .4], smooth(.1, .5, noise(x * 5, y * 4, z * 5, 194))) });
  const coals = lathe([[.5, 1.5], [.36, 1.57], [.16, 1.66], [0, 1.68]], n, { hard: 60 }); s.add(l ? coals : warp(coals, (x, y, z) => [x, y + noise(x * 9, 1, z * 9, 195) * .06, z], 20), 'rock', { tint: [.9, .4, .2], glow: (x, y, z) => .35 + noise(x * 7, y * 7, z * 7, 196) * .35 });
  if (l < 2) s.add(bank(blank(), Array.from({ length: by(l, 9, 6) + 1 }, (_, i) => { const a = i / by(l, 9, 6) * TAU; return [sin(a) * .48, cos(a) * .48, sin(a), cos(a)]; }), i => .35 + .2 * noise(i % by(l, 9, 6), 2, 3, 197), i => .2, 1), 'salt', { tint: saltTint });
  return s.shade({ reach: .8, dark: .35, rays: 28 });
});
// A drift the wind laid against the wall: long and soft toward +z, steep and curled at -z.
parts.arena_salt = levels(l => {
  const s = new Shape(), W = 4.5, D = 3.2, high = (x, z) => { const u = x / W, v = (z + D) / (2 * D), crest = .3 + noise(x * .4, 3, 1, 200) * .08, up = v < crest ? smooth(0, 1, v / crest) ** .8 : (1 - (v - crest) / (1 - crest)) ** 1.5; return 2.6 * up * (1 - u * u) ** 1.1 * (.86 + .22 * noise(x * .6, 1, z * .3, 201)) + abs(sin(z * 5 + noise(x * .7, 1, z, 202) * 3)) * .05 * (1 - u * u); };
  const nx = by(l, 16, 8, 4), nz = by(l, 14, 7, 4), P = (i, j) => { const x = (i / nx * 2 - 1) * W, z = (j / nz * 2 - 1) * D, k = Math.sqrt(max(0, 1 - (x / W) ** 2 * .55)); const h = high(x, z * k); return [x, i % nx && j % nz ? h : -.06, z * k]; }, m = blank();
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) Q(m, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], [0, 1, 0]);
  s.add(normals(m, 80), 'salt', { tint: (x, y, z, nx, ny) => mul(saltTint(x, y, z, nx, ny), .9 + .12 * smooth(0, 2.4, y)) }); return finish(s, l, 2);
});

// The masts that carried an awning over the seats: bare poles round the crown of the ring, like the rays of the thing they
// were meant to keep off. The other has a rag of the awning left, streaming toward +z.
const mast = (s, l, H) => s.add(tube(Array.from({ length: by(l, 6, 3, 2) }, (_, i) => { const k = i / (by(l, 6, 3, 2) - 1); return [sin(k * 2.4) * .16, k * H, sin(k * 1.7 + 1) * .1 - .08, lerp(.16, .075, k) * by(l, 1, 1.05, 1.5)]; }), by(l, 7, 5, 3), { cap: l < 2 }), 'planks', { tint: (x, y, z) => mul([1.25, 1.2, 1.1], .8 + noise(x * 4, y * .6, z * 4, 210) * .3) });
parts.arena_mast = levels(l => { const s = new Shape(); mast(s, l, 9.4); if (l < 2) { s.add(lathe([[.17, .0], [.27, .06], [.27, .3], [.17, .36]], by(l, 8, 5)), 'verdigris'); s.add(lathe([[.1, 9.1], [.17, 9.25], [.12, 9.45], [0, 9.75]], by(l, 8, 5)), 'verdigris'); } return s.shade({ reach: .6, dark: .6, rays: 20 }); });
parts.arena_mast_rag = levels(l => {
  const s = new Shape(); mast(s, l, 9.4); if (l < 2) s.add(lathe([[.17, .0], [.27, .06], [.27, .3], [.17, .36]], by(l, 8, 5)), 'verdigris');
  const nu = by(l, 12, 6, 3), nv = by(l, 7, 4, 1), P = (i, j) => { const u = i / nu, v = j / nv, wide = lerp(3.6, 2.1, u) * (1 - .45 * u * noise(v * 4, 2, 1, 212)); return [sin(u * 6 + v * 1.3) * .34 * u + .1, 9 - v * wide - u * u * (1.7 + v * .5), .06 + u * (4.6 + .8 * noise(v * 5, 1, 1, 213)) - v * u * .5]; }, m = blank();
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { if (l < 2 && noise(i * .55 + 3, j * .8, 2, 214) * .9 + i / nu * .5 > .52) continue; const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; Q(m, q, [1, 0, 0]); Q(m, q, [-1, 0, 0]); }
  s.add(normals(m, 60), 'cloth', { tint: (x, y, z) => mul([1.15, 1.1, 1], .75 + noise(x, y * .9, z * .9, 215) * .3), sway: (x, y, z) => clamp(z / 5) * .8 }); return s.shade({ reach: .8, dark: .55, rays: 20 });
});

await build(parts);
