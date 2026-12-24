// The Hollow: the Root Forest of The Hollow Heart, and the realm's cave rock. The trees of the hill stand two hundred
// metres overhead; what came through the vault is their roots, thick as houses up there and feeling for the ground.
//
//   path()    a smooth line through hand-set points, each with its radius
//   grown()   many such lines as one body: they run into one another as living roots do (a field, meshed and thinned)
//   rope()    one line as a fluted, knotted tube: whatever hangs free, creeps or grips
//   grain()   lays the bark along the roots, whichever way they run
//
// usage: node scripts/abyss/build/roots.mjs [part ...]
import { Shape, S, box, lathe, tube, extrude, sheet, carve, put, warp, split, thin, normals, boxUV, noise, fbm, ridged, rng, clamp, lerp, smooth, TILE, build } from '../kit.mjs';

const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, atan2 } = Math;
const mixed = (a, b, k) => [0, 1, 2].map(j => lerp(a[j], b[j], k)), times = (a, k) => a.map(v => v * k);

/* ---------------------------------------------------------------- lines */
// Through [[x, y, z, r], ...], a point about every `step` metres; `wild` metres of wandering, none at the first and last.
function path(pts, step = .5, wild = 0, seed = 1) {
  const out = [pts[0].slice()];
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[min(pts.length - 1, k + 2)], n = max(1, Math.round(hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / step));
    for (let j = 1; j <= n; j++) { const t = j / n; out.push([0, 1, 2, 3].map(q => q === 3 ? lerp(b[3], c[3], t) : .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  }
  if (wild) out.forEach((p, k) => { const e = min(1, k / 2, (out.length - 1 - k) / 2), f = 1 / max(.6, step * 3); for (let q = 0; q < 3; q++) p[q] += noise(p[0] * f + q * 17, p[1] * f, p[2] * f + q * 31, seed) * wild * e * (q === 1 ? .5 : 1); });
  return out;
}
// A tube along a path: `flute` ridges run down it, `lump` knots swell it. It ends in a point when its last radius is small.
function rope(line, seg = 6, { flute = .14, ridges = 3, lump = .12, twist = .35, seed = 1, wide = 1, sway = 0, tile = TILE.bark } = {}) {
  const m = tube(line, seg, { tile: max(.3, tile * wide), cap: line[line.length - 1][3] > .05 }), n = line.length, c = []; let run = 0; const at = [];
  line.forEach((p, k) => { if (k) run += hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1], p[2] - line[k - 1][2]); at.push(run); });
  for (let v = 0; v < m.p.length / 3; v++) {
    const k = Math.floor(v / (seg + 1)); if (k >= n) { c.push(.55, .5, .45, 0); continue; }
    const s = v % (seg + 1) % seg, a = s / seg * TAU, q = line[k], f = seg > 4 ? cos(a * ridges + at[k] * twist / max(.25, q[3]) * .3 + seed) * flute : 0, l = noise(at[k] / max(.3, q[3] * 3) + seed * 7, s * .9, seed, seed) * lump, e = 1 + f + l;
    for (let j = 0; j < 3; j++) m.p[v * 3 + j] = q[j] + (m.p[v * 3 + j] - q[j]) * e;
    const g = clamp(.92 + f * 2.2 + l, .5, 1.3); c.push(g, g, g, 0);
  }
  const o = normals({ ...m, c }, 100); if (sway) { const y1 = line[0][1], y0 = line[n - 1][1]; o.w = Array.from({ length: o.p.length / 3 }, (_, v) => sway * clamp((y1 - o.p[v * 3 + 1]) / (y1 - y0 || 1)) ** 1.4); }
  return o;
}

/* ---------------------------------------------------------------- roots grown together */
// Lines as one field; `melt`: metres over which two of them run into one.
function field(lines, melt = .3) {
  const L = lines.map(l => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of l) for (let j = 0; j < 3; j++) { lo[j] = min(lo[j], p[j] - p[3]); hi[j] = max(hi[j], p[j] + p[3]); }
    const s = new Float64Array((l.length - 1) * 9); for (let k = 0; k < l.length - 1; k++) { const a = l[k], b = l[k + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; s.set([a[0], a[1], a[2], d[0], d[1], d[2], d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, a[3], b[3] - a[3]], k * 9); }
    return { lo, hi, s };
  });
  const f = (x, y, z) => {
    let d = 1e3;
    for (const { lo, hi, s } of L) {
      const ax = max(lo[0] - x, x - hi[0], 0), ay = max(lo[1] - y, y - hi[1], 0), az = max(lo[2] - z, z - hi[2], 0), far = Math.sqrt(ax * ax + ay * ay + az * az); if (far > d + melt) continue;
      let v = 1e9; for (let o = 0; o < s.length; o += 9) { const px = x - s[o], py = y - s[o + 1], pz = z - s[o + 2], t = clamp((px * s[o + 3] + py * s[o + 4] + pz * s[o + 5]) / s[o + 6]), qx = px - s[o + 3] * t, qy = py - s[o + 4] * t, qz = pz - s[o + 5] * t, e = Math.sqrt(qx * qx + qy * qy + qz * qz) - s[o + 7] - s[o + 8] * t; if (e < v) v = e; }
      const h = clamp(.5 + .5 * (d - v) / melt); d = lerp(d, v, h) - melt * h * (1 - h);
    }
    return d;
  };
  // the way the nearest root runs
  f.along = (x, y, z) => { let best = 1e9, way = [0, 1, 0]; for (const { s } of L) for (let o = 0; o < s.length; o += 9) { const px = x - s[o], py = y - s[o + 1], pz = z - s[o + 2], t = clamp((px * s[o + 3] + py * s[o + 4] + pz * s[o + 5]) / s[o + 6]), e = hypot(px - s[o + 3] * t, py - s[o + 4] * t, pz - s[o + 5] * t) - s[o + 7] - s[o + 8] * t; if (e < best) { best = e; way = [s[o + 3], s[o + 4], s[o + 5]]; } } return way; };
  f.lo = [0, 1, 2].map(j => min(...L.map(l => l.lo[j]))); f.hi = [0, 1, 2].map(j => max(...L.map(l => l.hi[j]))); return f;
}
// Bark laid along the roots: like boxUV, but on each face turned (by eighths) to the way the root runs. big: how much larger.
function grain(m, along, big = 1) {
  const o = { ...m, p: [], n: [], uv: [], i: [], c: m.c ? [] : undefined }, made = new Map(), P = v => [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]];
  for (let t = 0; t < m.i.length; t += 3) {
    const q = [m.i[t], m.i[t + 1], m.i[t + 2]], s = [0, 1, 2].map(j => m.n[q[0] * 3 + j] + m.n[q[1] * 3 + j] + m.n[q[2] * 3 + j]), a = s.map(abs), ax = a[1] > a[0] * 1.3 && a[1] > a[2] * 1.3 ? 1 : a[0] > a[2] ? 0 : 2, c = [0, 1, 2].map(j => (m.p[q[0] * 3 + j] + m.p[q[1] * 3 + j] + m.p[q[2] * 3 + j]) / 3), w = along(...c);
    const flat = v => ax === 1 ? [v[0], -v[2]] : ax === 0 ? [-v[2] * Math.sign(s[0] || 1), v[1]] : [v[0] * Math.sign(s[2] || 1), v[1]], d = flat(w), k = ((Math.round(atan2(d[0], d[1]) / (TAU / 8)) % 4) + 4) % 4, C = cos(k * TAU / 8), N = sin(k * TAU / 8);
    for (const v of q) { const id = v * 12 + ax * 4 + k; let j = made.get(id); if (j === undefined) { const f = flat(P(v)); j = o.p.length / 3; o.p.push(...P(v)); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push((f[0] * C - f[1] * N) / big, (f[0] * N + f[1] * C) / big); if (m.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); made.set(id, j); } o.i.push(j); }
  }
  return o;
}
// Thins a tall body as if what is above `eye` metres were small and far, which it is: the triangles go to the foot.
function thinned(m, count, error, eye) {
  if (!eye) return thin(m, count, error);
  const f = y => y < eye ? 1 : (eye / y) ** 1.15, at = [0]; for (let y = 1; y <= 80; y++) at.push(at[y - 1] + f(y)); const p = m.p.slice(), c = [];
  for (let v = 0; v < p.length; v += 3) { const y = p[v + 1], k = clamp(Math.floor(y), 0, 78); c.push(p[v], y, p[v + 2], 0); p[v] *= f(y); p[v + 2] *= f(y); p[v + 1] = y < 0 ? y : lerp(at[k], at[k + 1], y - k); }
  const t = thin({ ...m, p, c }, count, error), o = { p: [], n: t.n, uv: t.uv, i: t.i }; for (let v = 0; v < t.c.length; v += 4) o.p.push(t.c[v], t.c[v + 1], t.c[v + 2]); return o;
}
// The body: `count` a list of triangles for the three levels; returns a mesh for each. cut: fields taken out of it (a hollow).
function grown(lines, { melt = .3, cell = .2, counts = [2000, 520, 130], big = 1, floor = true, rough = .05, knots = 1, seed = 1, cut = null, segs = 0, eye = 0, error = [.004, .012, .04] } = {}) {
  const f = field(lines, melt), g = (x, y, z) => { let d = f(x, y, z); if (abs(d) < rough * 4) d += fbm(x / knots, y / knots / 2.4, z / knots, seed, 2) * rough; return cut ? cut(d, x, y, z) : d; }, e = cell * 2;
  const m = carve(g, [f.lo[0] - e, floor ? -e : f.lo[1] - e, f.lo[2] - e], f.hi.map(v => v + e), cell, 0, { floor });
  // (a net of many roots will not thin below its own holes: from afar its stoutest lines, drawn plainly, do as well)
  return counts.map((n, l) => { const t = thinned(m, n, error[l], eye); return l === 2 && t.i.length / 3 > n * 1.4 ? plain(lines, n, big, segs) : grain(t, f.along, big); });
}
function plain(lines, most, big, segs) {
  const stoutest = lines.map(l => ({ l, r: l.reduce((a, p) => a + p[3], 0) / l.length })).sort((a, b) => b.r - a.r), n = segs || max(2, Math.round(max(24, most / lines.length) / 6));
  return tubes(stoutest.slice(0, Math.ceil(most / (n * 6))).map(({ l }) => [Array.from({ length: n + 1 }, (_, k) => l[Math.round(k / n * (l.length - 1))]), 3]), big);
}
// Several lines, [[line, sides], ...], as one mesh of plain tubes.
function tubes(list, big) {
  const o = { p: [], n: [], uv: [], i: [], c: [] };
  for (const [l, sides] of list) { const m = rope(l, sides, { lump: 0 }), b = o.p.length / 3; o.p.push(...m.p); o.n.push(...m.n); o.uv.push(...m.uv.map(v => v / big)); o.c.push(...m.c); o.i.push(...m.i.map(v => v + b)); }
  return o;
}

// One mesh as two, by where each triangle's middle lies: a body of two stuffs.
const parted = (m, test) => { const l = [[], []]; for (let t = 0; t < m.i.length; t += 3) { const c = [0, 1, 2].map(j => (m.p[m.i[t] * 3 + j] + m.p[m.i[t + 1] * 3 + j] + m.p[m.i[t + 2] * 3 + j]) / 3); l[test(...c) ? 0 : 1].push(m.i[t], m.i[t + 1], m.i[t + 2]); } return l.map(i => ({ ...m, i })); };

/* ---------------------------------------------------------------- colour */
// Root bark under the hill: wet and nearly black in its folds, worn pale on what stands out, clay at the foot, and lime
// that dripping water left on whatever looks up.
function bark(seed = 1, { size = 1, foot = .8, lime = .35, dim = 1, melt = 0, warm = 0 } = {}) {
  return (x, y, z, nx, ny, nz) => {
    const n = fbm(x / 2.6 / size, y / 6 / size, z / 2.6 / size, seed, 3), f = fbm(x * 1.7 / size, y * .6 / size, z * 1.7 / size, seed + 9, 2); let c = mixed([.78, .84, .84], [1.9, 1.76, 1.5], clamp(.5 + n * .9 + f * .35));
    c = mixed(c, [1.05, .82, .6], clamp(warm + noise(x / 4, y / 5, z / 4, seed + 3) * .5 - .1) * .6);
    if (lime) c = mixed(c, [1.75, 1.85, 1.75], clamp((ny - .25) * 1.2) * lime * clamp(.6 + f));
    if (foot) c = mixed([.5, .42, .36], c, smooth(-.05, foot, y + f * foot * .4));
    if (melt) c = times(c, 1 - .62 * smooth(melt * .5, melt, y));     // (it goes up into the dark, and nobody sees where it ends)
    return times(c, dim);
  };
}
// Flowstone: runs of cream and rust down a grey body, wet and dark at the foot, bright on every ledge that the drops hit.
function lime(seed = 1, { size = 1, foot = .5, dim = 1 } = {}) {
  return (x, y, z, nx, ny, nz) => {
    const a = atan2(x, z), run = noise(cos(a) * 3 / size + x * .6, y * .16, sin(a) * 3 / size + z * .6, seed) * .6 + noise(x * 2.4 / size, y * .3, z * 2.4 / size, seed + 5) * .4, n = fbm(x * .8, y * .8, z * .8, seed + 2, 2); let c = mixed([.66, .72, .74], [1.24, 1.16, 1], clamp(.5 + run * .8));
    c = mixed(c, [1.05, .78, .55], clamp(run * -1.4 + n - .25) * .55); c = mixed(c, [1.6, 1.58, 1.48], clamp((ny - .2) * 1.3) * .7);
    return times(mixed([.42, .42, .42], c, smooth(-.1, foot, y + n * foot * .5)), dim);
  };
}
// Raw rock: dark, damp below, lime where it looks up.
const stone = (seed, { foot = .6 } = {}) => (x, y, z, nx, ny, nz) => { const n = fbm(x * .7, y * .7, z * .7, seed, 3); let c = mixed([.7, .76, .78], [1.35, 1.36, 1.32], clamp(.5 + n)); c = mixed(c, [1.9, 1.86, 1.7], clamp((ny - .45) * 1.5) * clamp(.35 + n * 1.4)); return mixed([.45, .44, .42], c, smooth(-.05, foot, y + n * foot * .5)); };

/* ---------------------------------------------------------------- loose ends */
// A free root end: from q off toward angle a, `l` metres along the ground.
const toe = (q, a, l, r) => [[q[0], q[1], q[2], r], [q[0] + sin(a) * l * .35, q[1] * .3 + r * .4, q[2] + cos(a) * l * .35, r * .75], [q[0] + sin(a + .2) * l * .7, r * .2, q[2] + cos(a + .2) * l * .7, r * .45], [q[0] + sin(a - .1) * l, -.05, q[2] + cos(a - .1) * l, .02]];
const stout = (thin, l) => l < 2 ? thin : thin.slice().sort((a, b) => b[0][3] - a[0][3]).slice(0, 4);
const laced = (body, thin, tint, { reach = 2, wide = .5, step = .5, hair = [], sway = .2 } = {}) => body.map((m, l) => { const s = new Shape(); s.add(m, 'bark', { tint }); stout(thin, l).forEach((p, k) => s.add(rope(path(p, step * [1, 2, 5][l], l < 2 ? .05 : 0, k), [p[0][3] > .1 ? 5 : 4, 3, 3][l], { wide, seed: k }), 'bark', { tint })); hair.forEach((p, k) => { if (l === 0 || l === 1 && k % 2) s.add(rope(path(p, step), 3, { wide: .25, sway }), 'bark', { tint }); }); return s.shade({ reach }); });

/* ================================================================ the great roots */
// From the vault to the ground: a wrist of strands wound round one another, thick up there, slender where a survivor's
// eye meets it, and at the foot let go into legs that arch out, one can walk between them, and creep off into the soil.
function great({ seed, tall, top, waist, neck, legs, spread, twist = .02, strands = 7, sweep = 1, counts, dangle = 7, cell = .3, flare = 1.7, loose = 3, cut = null, bole = [], crown = 0 }) {
  const rnd = rng(seed), lines = [], thin = [], feet = [], axis = y => { const k = clamp(y / tall); return [sin(k * 5.1 + seed) * sweep * (.4 + k) - sin(seed) * sweep * .4, cos(k * 4.3 + seed * 2) * sweep * (.35 + k) - cos(seed * 2) * sweep * .35]; };
  const thick = y => lerp(waist, top, smooth(neck, tall * 1.1, y) ** flare) * (1 + .1 * noise(0, y / 5, 0, seed)) * (1 + crown * smooth(tall * .78, tall * 1.03, y) ** 2), round = (y, a, o) => { const [x, z] = axis(y); return [x + sin(a) * o, y, z + cos(a) * o]; };
  const core = []; for (let y = tall + 2; y >= neck - .5; y -= 3) { const [x, z] = axis(y); core.push([x, y, z, thick(y) * .58]); } lines.push(path(core, 3));
  // each strand wanders down the core; most become a leg, some die on the way
  for (let s = 0; s < strands; s++) {
    const leg = legs[s % legs.length], twin = s >= legs.length, a0 = leg.a + (twin ? .5 : 0), pts = [], end = twin ? lerp(neck, tall * .45, rnd()) : neck, phase = rnd() * 9, fat = lerp(.36, .5, rnd());
    for (let y = tall + 2; y > end + 1; y -= 4) { const a = a0 + (y - neck) * twist + noise(phase, y / 9, 0, seed) * 1.1 * smooth(neck, neck + 12, y), t = thick(y); pts.push([...round(y, a, t * (.72 + .22 * noise(phase, y / 7, 3, seed))), t * fat]); }
    if (twin) { pts[pts.length - 1][3] *= .4; lines.push(path(pts, 2.2)); continue; }
    const [x, z] = axis(neck), R = leg.r * spread, w = leg.w || 1, bow = leg.bow || 1, bend = leg.bend || 0;
    for (const [o, h, r] of [[.15, .88, .6], [.27, .64, .54], [.4, .4, .47], [.53, .2, .42], [.68, .075, .34], [.84, .012, .22], [1, -.015, .1]]) { const a = leg.a + bend * (1 - h) ** 2 + noise(h * 3, s, 0, seed) * .16; pts.push([lerp(x, 0, 1 - h) + sin(a) * R * o * (h > .1 ? bow : 1), neck * h, lerp(z, 0, 1 - h) + cos(a) * R * o * (h > .1 ? bow : 1), waist * r * w]); }
    lines.push(path(pts, 1.3, .1, seed + s)); const last = pts.slice(-8); feet.push([0, 2, 4, 5, 6].map(k => [...last[k].slice(0, 3), last[k][3] * 1.15]));
    for (let t = 0; t < (leg.toes ?? 2); t++) { const q = pts[pts.length - 4 + t], b = leg.a + bend + (t ? -1 : 1) * rnd.range(.5, 1), l = rnd.range(.8, 1.5); thin.push([[q[0], q[1], q[2], q[3] * .7], [q[0] + sin(b) * l * .5, q[1] * .35 + .06, q[2] + cos(b) * l * .5, q[3] * .5], [q[0] + sin(b) * l * 1.1, .02, q[2] + cos(b) * l * 1.1, q[3] * .3], [q[0] + sin(b + .3) * l * 1.7, -.06, q[2] + cos(b + .3) * l * 1.7, .03]]); }
  }
  // a few run beside the trunk for a while and join it again: light shows between
  for (let k = 0; k < loose; k++) { const y0 = lerp(neck + 7, tall * .72, (k + .5) / loose), h = rnd.range(8, 13), a = rnd() * TAU, t = thick(y0), o = u => t * (.8 + .75 * sin(u * Math.PI)); thin.push([0, .2, .45, .7, 1].map(u => [...round(y0 + h * (.5 - u), a + u * .7, o(u)), t * .2 * (1 - .3 * sin(u * Math.PI))])); }
  const fit = (d, x, y, z) => { d = max(d, y - tall); return cut ? cut(d, x, y, z) : d; }, body = grown(lines, { melt: .2, cell, counts: counts.slice(0, 2), big: 2, rough: .1, knots: 1.6, seed, cut: fit, eye: 12, error: [.02, .05, .12] });
  // from afar: one trunk, and every leg it stands on
  body.push(tubes([[[...bole, ...[neck * .8, neck * 1.5, tall * .42, tall * .6, tall * .8, ...(crown ? [tall * .92] : []), tall].filter(y => !bole.length || y > 11).map(y => [axis(y)[0], y, axis(y)[1], thick(y) * 1.14])], 7], ...feet.map(l => [l, 4])], 2));
  for (let k = 0; k < dangle; k++) { const y = lerp(neck + 1, tall * .6, (k + rnd() * .7) / dangle), a = rnd() * TAU, t = thick(y), l = rnd.range(4, 10), o = rnd.range(.3, .9); thin.push([[...round(y, a, t * .8), .15], [...round(y - l * .1, a, t + o * .6), .12], [...round(y - l * .5, a + .15, t + o), .08], [...round(max(.6, y - l), a + .3, t + o * .9), .015]]); }
  return { body, thin, lines };
}
function greatShape(o, tint, more) {
  const g = great(o); return g.body.map((m, l) => { const s = new Shape(); s.add(m, 'bark', { tint }); stout(g.thin, l).forEach((p, k) => s.add(rope(path(p, [1.4, 3, 6][l], l < 2 ? .06 : 0, k), [p[0][3] > .16 ? 4 : 3, 3, 3][l], { wide: .6, seed: k }), 'bark', { tint })); if (more) more(s, l); return s.shade({ reach: 5, rays: [48, 32, 24][l], dark: .26 }); });
}
const GREAT = { seed: 4, tall: 60, top: 3.7, waist: 1.15, neck: 13, spread: 3.45, twist: .04, strands: 10, sweep: .4, counts: [2500, 740], legs: [{ a: .75, r: 1, w: 1.15, bow: 1.12 }, { a: 1.95, r: .95, w: .8, bend: .4 }, { a: 2.95, r: 1, w: 1.05 }, { a: 4.05, r: 1, w: .72, bend: -.4 }, { a: 5.3, r: 1, w: 1.2, bow: 1.1 }, { a: 6.5, r: .5, w: .42, toes: 0 }] };

// One taproot, slim as a mast, that came down alone and drilled itself in.
const SPEAR = { seed: 9, tall: 58, top: 2.5, waist: .62, neck: 5.5, spread: 1.75, twist: .07, strands: 5, sweep: 1.1, loose: 2, dangle: 6, cell: .2, flare: 1.5, counts: [1200, 360], legs: [{ a: .4, r: 1, w: 1.2, toes: 1 }, { a: 2.5, r: .9, w: 1, toes: 1 }, { a: 4.6, r: 1.1, w: 1.1, toes: 1 }] };
// The greatest of them go all the way up, two hundred metres; one steers by them. (Modelled at less than a third of that.)
const PILLAR = { seed: 27, tall: 60.5, crown: .75, top: 5.2, waist: 1.35, neck: 14, spread: 4.6, twist: .03, strands: 11, sweep: 1, loose: 4, dangle: 9, cell: .34, flare: 2, counts: [4200, 1300], legs: [{ a: .5, r: 1, w: 1 }, { a: 1.6, r: .9, w: .8 }, { a: 2.6, r: 1, w: 1 }, { a: 3.7, r: .95, w: .7 }, { a: 4.7, r: 1.05, w: 1 }, { a: 5.8, r: .9, w: .85 }] };
// The hollow one: its strands closed into a bole, and something ate a room out of it, just large enough to kneel before.
const HOLLOW = { seed: 14, tall: 60, top: 4.4, waist: 1.75, neck: 9.5, spread: 4.1, twist: .03, strands: 11, sweep: .5, loose: 2, dangle: 6, cell: .26, counts: [3000, 860], legs: [.62, 1.5, 2.35, 3.2, 4.05, 4.85, 5.68].map((a, k) => ({ a, r: [1, .95, 1, .9, 1, .92, 1][k], w: .84, bow: 1.25, toes: k % 2 ? 1 : 2 })) };
const hollowed = o => { const room = S.blend(.5, S.ellipsoid([1.15, 1.75, 1.7], [0, 1.35, 1.35]), S.limb([0, 2.1, 1.2], [.1, 3.7, 1.35], .7, .12)), bole = S.blend(.7, S.limb([0, -.5, -.35], [0, 9, 0], 1.95, 1.35), S.limb([0, 3.4, .5], [0, 7, .2], 1.2, 1)); return { ...o, bole: [[0, -.2, -.2, 2.2], [0, 4, -.1, 1.95], [0, 9, 0, 1.75]], cut: (d, x, y, z) => { if (y < 10) { const v = bole(x, y, z) + fbm(x * 1.3, y * .5, z * 1.3, 6, 2) * .22, h = clamp(.5 + .5 * (d - v) / .35); d = lerp(d, v, h) - .35 * h * (1 - h); d = max(d, -room(x, y, z) + fbm(x * 2, y, z * 2, 9, 2) * .12); } return d; } }; };
// Two that found one another in the dark and wound together; at the foot they part, and leave a door nine metres high.
function twine() {
  const lines = [], thin = [], far = [], rnd = rng(31), turn = y => 2.2 - (y - 10) * .085, H = 60;
  for (const q of [0, 1]) {
    const pts = [], at = (y, o = 1) => { const a = turn(max(y, 10)) + q * Math.PI, R = o * (y < 12 ? lerp(3.1, .95, smooth(0, 13, y) ** .8) : lerp(.95, 2.1, smooth(20, H, y))); return [sin(a) * R, cos(a) * R * (y < 12 ? .55 : 1)]; }, fat = y => lerp(.62, 2.5, smooth(4, H * 1.1, y) ** 1.5);
    for (const y of [62, 57, 52, 47, 42, 37, 32, 28, 24, 20, 16.5, 13.5, 10.5, 7.5, 4.8, 2.4, .8, -.3]) { const [x, z] = at(y); pts.push([x, y, z, fat(y) * (y < 2 ? 1.15 : 1)]); } lines.push(path(pts, 1.6, .15, q + 3)); far.push([pts.filter((_, k) => k % 2 === 1).map(([x, y, z, r]) => [x, min(y, H), z, r * lerp(1.1, 1.4, smooth(12, 40, y))]), 6]);
    for (let k = 0; k < 3; k++) { const p = []; for (let y = 62; y > (k ? 14 + k * 9 : 1); y -= 4) { const [x, z] = at(y), a = y * .16 + k * 2.1 + q, t = fat(y); p.push([x + sin(a) * t * .9, y, z + cos(a) * t * .9, t * [.42, .36, .3][k]]); } p[p.length - 1][3] *= .4; lines.push(path(p, 2, .1, k + q * 4)); }
    const [x, z] = at(.6); for (const [a, l, r] of [[.2, 1.9, .4], [1.3, 1.7, .36], [2.5, 2, .4], [3.5, 1.6, .3], [4.6, 1.9, .34], [5.5, 1.5, .28]]) if (cos(a - atan2(-x, -z)) < .75) thin.push(toe([x + sin(a) * .3, .75, z + cos(a) * .3], a, l, r));
    for (let k = 0; k < 4; k++) { const y = rnd.range(12, 34), [u, v] = at(y), a = rnd() * TAU, t = fat(y), l = rnd.range(4, 9); thin.push([[u + sin(a) * t * .8, y, v + cos(a) * t * .8, .14], [u + sin(a) * (t + .5), y - l * .15, v + cos(a) * (t + .5), .11], [u + sin(a) * (t + .8), y - l * .6, v + cos(a) * (t + .8), .07], [u + sin(a) * (t + .7), y - l, v + cos(a) * (t + .7), .015]]); }
  }
  return laced([...grown(lines, { melt: .16, cell: .26, counts: [2200, 640], eye: 13, error: [.02, .05], big: 2, rough: .08, knots: 1.5, seed: 31, cut: (d, x, y) => max(d, y - H) }), tubes(far, 2)], thin, bark(31, { size: 2, foot: 1.2, melt: H }), { reach: 5, step: 1, wide: .6 });
}
// One that came down, found nothing, and climbed back: a slack loop out of the dark, for curtains to hang on.
function swag() {
  const H = 47, lines = [], thin = [], rnd = rng(41), low = 2.2, y = x => 13.4 + (x < low ? (abs(x - low) / 15.5) ** 2.1 * 34 : (abs(x - low) / 11) ** 2.9 * 34) + .5 * noise(x / 3, 4, 0, 7), side = x => noise(x / 5, 1, 0, 5) * 1.7, fat = x => lerp(.72, 2, clamp(abs(x - low) / 13) ** 1.7);
  for (let k = 0; k < 6; k++) { const p = [], from = [-14, -14, -14, -14, -14, -2.5][k], to = [13.8, 13.8, 13.8, 13.8, 4.5, 13.8][k]; for (let x = from; x <= to + 1.5; x += 1.55) { const a = x * .42 + k * 1.3, t = fat(x), o = k ? .95 + .35 * noise(x / 4, k, 0, 3) : 0; p.push([x + sin(a) * t * .5 * clamp(abs(x - low) / 13), y(x) + cos(a) * t * o, side(x) + sin(a) * t * o, t * (k ? [0, .42, .38, .46, .34, .36][k] : .55)]); } if (k === 4) p[p.length - 1][3] = .1; if (k === 5) p[0][3] = .1; lines.push(path(p, 1.1, .12, k).filter(q => q[1] < H + 1.5)); }
  thin.push([-8.5, -5.5, -2, 1, 3.6, 6.4, 8.4].map((x, k) => [x, y(x) - [.6, 2.6, 3.9, 3.8, 3.1, 2, .5][k], side(x) + [.3, .8, .9, .5, -.2, -.5, -.2][k], [.26, .2, .17, .17, .18, .2, .24][k]]), [[-4, y(-4), side(-4), .22], [-5, y(-4) + 3, side(-4) - .9, .2], [-7.4, y(-8) + 2.6, side(-8) - .8, .2], [-9.4, y(-9.4), side(-9.4), .22]]);
  for (let k = 0; k < 15; k++) { const x = lerp(-9.5, 9.5, (k + rnd()) / 15), l = rnd.range(2, 8.5), z = side(x) + rnd.range(-.3, .3), h = y(x) - fat(x) * .6; thin.push([[x, h, z, .11], [x + .1, h - l * .3, z + .1, .09], [x + rnd.range(-.3, .3), h - l * .7, z, .06], [x + rnd.range(-.3, .3), h - l, z, .012]]); }
  return laced(grown(lines, { melt: .14, cell: .22, counts: [1500, 440, 190], segs: 13, eye: 17, error: [.02, .06, .12], big: 1.6, rough: .07, knots: 1.4, seed: 41, floor: false, cut: (d, x, h) => max(d, h - H) }), thin, bark(41, { size: 1.6, foot: 0, lime: .6, melt: H }), { reach: 4, step: 1, wide: .5 });
}

// What a trunk goes on as, from its head (some fifty metres up) to the vault: only ever seen from below and afar, so
// little more than an outline. R: how thick, from inside the trunk to the vault.
const UP = [0, 11, 30, 60, 95, 135, 172], rise = (R, seed) => [[11, UP], [8, [0, 11, 40, 95, 172]], [6, [0, 11, 172]]].map(([seg, ys]) => {
  const wide = y => { let k = 1; while (y > UP[k]) k++; return lerp(R[k - 1], R[k], (y - UP[k - 1]) / (UP[k] - UP[k - 1])); }, sway = y => [sin(y / 47 + seed) * 5 * smooth(0, 70, y), cos(y / 58 + seed * 2) * 4 * smooth(0, 70, y)], tint = bark(seed, { size: 5, foot: 0, lime: 0 }), H = 172;
  return new Shape().add(warp(lathe(ys.map(y => [1, y]), seg, { hard: 180, tile: 4 / R[0] }), (x, y, z) => { const a = atan2(x, z), q = a + y * .022, r = wide(y) * (1 + .15 * sin(q * 4 + seed) + .09 * sin(a * 3 - y * .03 + seed * 3)), o = sway(y); return [sin(a) * r + o[0], y, cos(a) * r + o[1]]; }, 100), 'bark', { tint: (x, y, z, ...n) => { const o = sway(y), a = atan2(x - o[0], z - o[1]) + y * .022; return times(tint(x, y, z, ...n), (.46 + .24 * sin(a * 4 + seed)) * lerp(1, .6, y / H)); } });
});

/* ---------------------------------------------------------------- what hangs */
// A curtain of rootlets from one lying root: strands gathered in folds, a few webs where they grew together, and a place
// near the middle where they are thin and one walks through.
function curtain() {
  const W = 6, H = 14, rnd = rng(21), strands = [], webs = [], beam = path([[-3, -1.5, .1, .12], [-2.5, -.75, .12, .28], [-1.2, -.42, -.1, .4], [.4, -.5, .12, .43], [1.7, -.36, -.06, .34], [2.6, -.62, .06, .22], [2.98, -1.3, -.05, .08]], .55, .1, 3), second = path([[-2.2, -.3, .4, .1], [-1, -.75, .42, .2], [.3, -.28, .3, .22], [1.6, -.82, -.3, .17], [2.5, -.4, -.36, .06]], .6, .1, 5);
  const at = x => { let b = beam[0]; for (const p of beam) if (abs(p[0] - x) < abs(b[0] - x)) b = p; return b; };
  for (let k = 0; k < 46; k++) {
    const u = (k + rnd() * .8) / 46, x0 = lerp(-2.7, 2.75, u), b = at(x0), fold = sin(x0 * 2.1 + 1) * .5, gap = smooth(1.1, .2, abs(x0 - .35)), len = (k % 5 === 0 ? rnd.range(5, 9) : rnd.range(11, 13.6)) * (1 - gap * rnd.range(.2, .55)), pull = -fold * .55 + (x0 > .35 ? 1 : -1) * gap * .5, z0 = b[2] + (k % 2 ? 1 : -1) * .22, zf = sin(x0 * 2.1) * .42 + rnd.range(-.25, .25), r = k % 7 === 0 ? .13 : rnd.range(.045, .085);
    strands.push({ k, r, len, p: [[x0, b[1] + .1, z0 * .6, r * 1.5], [x0 + pull * .2, b[1] - 1.1, z0, r * 1.1], [x0 + pull * .8, -len * .38, lerp(z0, zf, .8), r], [x0 + pull + rnd.range(-.12, .12), -len * .72, zf, r * .8], [x0 + pull * .9 + rnd.range(-.25, .25), -len, zf + rnd.range(-.15, .15), r * .25]] });
  }
  for (let k = 0; k < 9; k++) { const x0 = [-2.45, -1.95, -1.35, -.85, 1.05, 1.5, 1.95, 2.35, -2.1][k], b = at(x0), l = rnd.range(5, 10), w = rnd.range(.22, .42); webs.push({ x0, y0: b[1], z0: sin(x0 * 2.1) * .3, l, w, a: rnd() * 3 }); }
  const tint = bark(21, { foot: 0, lime: .2 }), dim = (x, y, z, nx, ny, nz) => times(tint(x, y * .4, z, nx, ny, nz), lerp(1.35, 1, clamp(-y / H)));
  return [0, 1, 2].map(l => {
    const s = new Shape(); s.add(rope(l ? beam.filter((_, k) => k % (l * 2) === 0 || k === beam.length - 1) : beam, [8, 5, 3][l], { seed: 2 }), 'bark', { tint }); if (l < 2) s.add(rope(second, [6, 3][l], { seed: 4, wide: .5 }), 'bark', { tint });
    for (const q of strands) { if (l === 1 && q.k % 2 && q.r < .12 || l === 2 && q.k % 4) continue; const fat = [1, 1.45, 2.6][l]; s.add(rope(path(q.p.map(p => [p[0], p[1], p[2], p[3] * fat]), [1.5, 3, 6][l], .06, q.k), l || q.r < .1 ? 3 : 5, { wide: .3, seed: q.k, sway: .34 }), 'bark', { tint: dim }); }
    webs.forEach((w, k) => { if (l === 2 && k % 2) return; s.add(sheet((u, v) => { const q = v * (1 - .16 * abs(noise(u * 5, k, 1, 7))), y = w.y0 - .12 - q * w.l, f = w.w * (1 - .55 * v) * (1 + .3 * noise(k, v * 5, 0, 9)); return [w.x0 + (u - .5) * f * 2 + sin(v * 3 + w.a) * .15, y, w.z0 + sin(u * 5 + v * 2 + w.a) * .09 + sin(v * 2.4 + w.a) * .16]; }, [3, 2, 1][l], [7, 4, 2][l], { width: w.w * 2, height: w.l }), 'bark', { tint: (...a) => times(dim(...a), .8), sway: (x, y) => .3 * clamp(-y / H) }); });
    return s.shade({ ground: false, reach: 1.2, rays: 24, dark: .45 });
  });
}

/* ---------------------------------------------------------------- what lies and arches */
function knee() {
  const body = grown([
    path([[-1.6, -.1, .12, .3], [-1.45, .5, .05, .31], [-1, 1.35, -.12, .33], [-.1, 1.76, -.05, .3], [.8, 1.45, .14, .28], [1.3, .7, .22, .3], [1.5, -.1, .2, .27]], .35, .08, 3),
    path([[-1.35, -.1, .55, .15], [-1.2, .6, .4, .17], [-.75, 1.45, .28, .17], [-.1, 1.62, -.3, .17], [.7, 1.68, -.28, .15], [1.25, .9, -.3, .15], [1.5, -.1, -.45, .13]], .35, .06, 5),
    path([[-1.7, -.1, -.4, .13], [-1.35, .75, -.3, .15], [-.6, 1.8, -.1, .15], [.2, 1.86, .22, .15], [1, 1.35, .36, .13], [1.3, .5, .55, .11]], .35, .06, 7), path([[.1, 1.85, 0, .15], [.55, 2.08, -.1, .11], [.85, 2.05, -.2, .05]], .3)
  ], { melt: .07, cell: .062, counts: [1000, 270, 74], error: [.02, .04, .08], rough: .025, knots: .4, seed: 5 });
  const thin = [toe([-1.45, .3, .1], -1.5, .6, .17), toe([-1.4, .25, .3], -.6, .8, .13), toe([-1.45, .3, -.2], -2.5, .85, .14), toe([1.4, .3, .2], 1.4, .62, .16), toe([1.4, .25, .3], .5, .75, .12), toe([1.4, .3, -.2], 2.5, .85, .13), [[-1, 1.2, .3, .05], [-.55, .75, .5, .04], [-.7, .1, .7, .03]]];
  return laced(body, thin, bark(5, { size: .6, foot: .4, lime: .5 }), { reach: 1.4, step: .3, wide: .35, hair: [[-.5, .1, 1], [-.2, -.2, .7], [.1, -.1, .85], [.42, .1, 1.05], [.6, -.2, .6]].map(([x, z, h]) => [[x, 1.55, z, .035], [x + .05, 1.55 - h * .5, z + .05, .028], [x - .04, 1.55 - h, z, .006]]) });
}
// A gate: two feet, and between them roots that met over the way and grew into one.
function arch() {
  const rnd = rng(8), body = grown([
    path([[-3.7, -.2, .3, .5], [-3.65, 1.5, .2, .46], [-3.2, 3.5, 0, .42], [-2, 4.95, -.2, .38], [-.1, 5.4, 0, .34], [1.8, 5, .3, .3], [2.95, 3.7, .35, .24], [3.4, 2, .5, .17]], .6, .15, 3),
    path([[3.65, -.2, -.3, .47], [3.6, 1.4, -.2, .43], [3.2, 3.4, 0, .4], [2.2, 4.65, .1, .35], [.4, 5.15, -.32, .29], [-1.5, 4.7, -.4, .24], [-2.8, 3.6, -.45, .18], [-3.4, 2, -.6, .12]], .6, .15, 5),
    path([[-3.95, -.2, -.5, .3], [-3.5, 1.7, -.4, .28], [-2.9, 3.4, .3, .25], [-1.6, 4.75, .32, .22], [0, 5.75, .3, .2], [1.5, 5.5, -.05, .18], [2.6, 4.7, -.3, .15], [3.45, 3, -.5, .11]], .6, .15, 7),
    path([[3.9, -.2, .5, .28], [3.45, 1.6, .5, .25], [2.9, 3.5, -.35, .22], [1.4, 4.7, -.42, .19], [-.4, 4.95, .42, .17], [-2, 5.3, .2, .15], [-3, 4.2, .35, .12], [-3.6, 2.6, .55, .08]], .6, .15, 9)
  ], { melt: .12, cell: .11, counts: [1900, 500, 130], error: [.012, .025, .06], rough: .05, knots: .7, seed: 6, big: 1.3 });
  const thin = [toe([-3.7, .5, .3], -1.4, .95, .28), toe([-3.6, .5, .4], .3, 1.4, .24), toe([-3.8, .5, -.4], 3.5, 1.2, .22), toe([-3.5, .4, .3], 1.1, 1.1, .16), toe([3.7, .5, -.3], 1.5, .95, .26), toe([3.6, .5, .4], .1, 1.3, .22), toe([3.7, .5, -.4], 2.7, 1.3, .22), toe([3.5, .4, -.2], 4.3, 1, .15),
    [[-3.1, 3.7, .3, .12], [-2.5, 2.9, .8, .1], [-2.9, 1.2, 1, .08], [-3.1, .05, 1.25, .04]], [[2.4, 4.6, .3, .12], [2.6, 3.4, .8, .09], [3.1, 1.8, .85, .07], [2.95, .05, 1.15, .04]], [[.3, 5.7, .2, .12], [1.1, 6, .3, .09], [1.9, 5.7, .4, .03]], [[-1.8, 5.1, 0, .1], [-2.6, 5.4, -.2, .07], [-3.3, 5, -.3, .02]]];
  const hair = Array.from({ length: 15 }, (_, k) => { const x = lerp(-2.7, 2.7, (k + rnd() * .7) / 15), y = 4.95 - x * x * .17, l = rnd.range(.5, 1.6) * (.7 + abs(x) * .35); return [[x, y, rnd.range(-.25, .25), .05], [x + .06, y - l * .5, .05, .038], [x + rnd.range(-.1, .1), y - l, 0, .008]]; });
  return laced(body, thin, bark(6, { size: .9, foot: .7, lime: .5 }), { reach: 2.6, step: .6, hair });
}

/* ---------------------------------------------------------------- what they brought down, and what they keep */
// A wall of roots with a way through: two jambs, a lintel, and everything that wound itself between.
function door() {
  const rnd = rng(17), lines = [
    path([[-1.75, -.2, .1, .34], [-1.6, 1.4, 0, .3], [-1.4, 2.7, .1, .27], [-.6, 3.55, .05, .25], [.6, 3.6, -.1, .22], [1.45, 2.9, -.2, .2], [1.9, 1.6, -.3, .18], [2.2, -.1, -.35, .15]], .35, .1, 1),
    path([[1.7, -.2, .05, .33], [1.6, 1.5, .1, .3], [1.45, 2.8, -.05, .28], [1.15, 4, .1, .22], [1.2, 4.9, .15, .16]], .35, .1, 2), path([[-1.95, -.2, -.3, .26], [-1.8, 2, -.2, .24], [-1.25, 3.7, -.1, .2], [-.95, 4.8, 0, .15]], .35, .1, 3),
    path([[1.35, 3, .25, .17], [.3, 3.9, .3, .19], [-1, 4.3, .1, .18], [-2, 3.4, 0, .16], [-2.3, 1.5, .1, .15], [-2.55, -.1, .25, .13]], .35, .1, 4), path([[-1.4, 3, -.2, .15], [-.2, 4.2, -.2, .17], [.9, 4.7, 0, .16], [1.9, 3.8, .1, .15], [2.3, 2, .2, .14], [2.6, -.1, .3, .12]], .35, .1, 5),
    path([[-1, 4, .1, .15], [-.1, 4.8, .1, .12], [.1, 5.1, 0, .1]], .35, .1, 6)
  ];
  const thin = [toe([-1.7, .4, .2], .2, 1, .2), toe([-1.9, .4, -.3], 3.4, .9, .17), toe([-2.2, .3, .1], 4.6, .75, .14), toe([1.7, .4, .2], -.3, 1, .2), toe([1.8, .4, -.2], 2.8, .9, .17), toe([2.2, .3, .1], 1.6, .75, .13)];
  thin.push([[1.18, 4.6, .13, .16], [1.25, 5.2, .22, .12], [1.62, 5.68, .3, .08], [2.05, 5.6, .2, .05], [2.15, 5.3, .1, .01]], [[-1, 4.6, 0, .15], [-.85, 5.2, .05, .11], [-1.1, 5.7, .1, .07], [-1.5, 5.85, 0, .01]], [[.08, 5, 0, .1], [.35, 5.35, -.05, .07], [.3, 5.75, 0, .01]], [[-1.6, 3.9, 0, .12], [-2.1, 4.3, .1, .09], [-2.3, 4.9, .05, .05], [-2.1, 5.2, 0, .01]]);
  for (let k = 0; k < 9; k++) { const side = k % 2 ? 1 : -1, x = side * rnd.range(1.5, 2.3), y = rnd.range(2.6, 4.2); thin.push([[x * .7, y, rnd.range(-.3, .3), .08], [x, y * .7, rnd.range(-.3, .3), .07], [x + side * rnd.range(-.3, .2), y * .35, rnd.range(-.35, .35), .06], [x + side * rnd.range(0, .3), -.05, rnd.range(-.4, .4), .035]]); }
  const hair = Array.from({ length: 11 }, (_, k) => { const x = lerp(-1.1, 1.15, k / 10) + rnd.range(-.06, .06), l = rnd.range(.35, 1.3) * (1 - .35 * cos(x * 1.4)), y = 3.3 - x * x * .22; return [[x, y, .05, .035], [x + .03, y - l / 2, .1, .025], [x, y - l, .06, .005]]; });
  return laced(grown(lines, { melt: .1, cell: .085, counts: [1700, 460, 130], error: [.012, .025, .06], rough: .03, knots: .5, seed: 17 }), thin, bark(17, { size: .7, foot: .5, lime: .45 }), { reach: 1.8, step: .4, wide: .4, hair });
}
// A headstone that came down with the clod it stood in, and what holds it. Nobody can read it any more.
const stoneTint = seed => (x, y, z, nx, ny, nz) => { const n = fbm(x * 3, y * 3, z * 3, seed, 3), run = noise(x * 7, y * .7, z * 7, seed + 4); let c = mixed([.62, .66, .64], [1.2, 1.18, 1.08], clamp(.55 + n * .8 + run * .25)); c = mixed(c, [.55, .85, .7], clamp(ny * .7 + n) * .4); return mixed([.45, .4, .35], c, smooth(.1, .7, y + n * .3)); };
function grave(kind) {
  const seed = kind ? 53 : 51, at = kind ? [.05, .02, -.05] : [0, .05, 0], rot = kind ? [-.24, -.2, .16] : [.2, .25, -.2], w = v => { const m = put({ p: v.slice(0, 3), n: [0, 1, 0], uv: [0, 0], i: [] }, { at, rot }); return [...m.p, v[3]]; }, out = [];
  if (kind) out.push([-.34, 0], [.34, 0], [.33, .72], [.2, .84], [.1, .74], [-.06, .92], [-.2, .86], [-.33, 1.0]); else { out.push([-.36, 0], [.36, 0], [.36, .82]); for (let k = 1; k < 8; k++) out.push([.36 * cos(k / 8 * Math.PI), .82 + .34 * sin(k / 8 * Math.PI)]); out.push([-.36, .82]); }
  const rim = out.map(([x, y]) => [x * .8, y < .1 ? .3 : (y - .5) * .84 + .5]), lines = kind
    ? [path([[-.75, -.1, .3, .11], [-.55, .4, .28, .09], w([-.42, .5, .06, .07]), w([-.1, .56, .13, .06]), w([.3, .42, .12, .055]), w([.44, .3, -.02, .05]), w([.3, .2, -.14, .05])], .12, .03, 1), path([[.7, -.1, -.3, .1], [.55, .4, -.25, .08], w([.1, .62, -.14, .06]), w([-.3, .8, -.13, .05]), w([-.4, .9, .02, .05]), w([-.25, .95, .12, .05])], .12, .03, 2)]
    : [path([[.7, -.1, .35, .12], [.62, .45, .22, .1], w([.42, .7, .05, .075]), w([.2, .95, .13, .065]), w([-.1, 1.02, .13, .06]), w([-.3, .92, .1, .05]), w([-.42, .8, -.02, .05])], .12, .03, 1), path([[-.7, -.1, -.1, .1], [-.55, .35, .1, .08], w([-.2, .4, .13, .06]), w([.2, .3, .13, .055]), w([.42, .25, .03, .05]), w([.3, .3, -.13, .05])], .12, .03, 2)];
  return laced(grown(lines, { melt: .05, cell: .035, counts: [360, 110, 36], error: [.02, .06, .14], rough: .012, knots: .25, seed, segs: 4 }), [toe([-.7, .1, .1], 4.8, .4, .09), toe([.7, .1, .1], 1.5, .4, .09)], bark(seed, { size: .4, foot: .3, lime: .4 }), { reach: .1, step: .2, wide: .3 }).map((s, l) => {
    const wear = m => warp(m, (x, y, z) => [x + .02 * noise(x * 6, y * 6, z, seed), y, z + .018 * noise(x * 5, y * 5, z * 9, seed + 2)], 40), slab = extrude(out, .15, { bevel: l ? 0 : .022 }); s.add(l ? slab : wear(split(slab, .34)), 'stone', { at, rot, tint: stoneTint(seed) }); if (!l && !kind) s.add(extrude(rim, .012), 'stone', { at: put({ p: [0, 0, .076], n: [0, 1, 0], uv: [0, 0], i: [] }, { at, rot }).p, rot, tint: (...a) => times(stoneTint(seed)(...a), .72) });
    if (kind && l < 2) s.add(extrude([[-.3, 0], [.28, .02], [.3, .2], [.1, .3], [-.05, .2], [-.22, .28]], .14, { bevel: l ? 0 : .02 }), 'stone', { at: [.32, .1, .62], rot: [-1.35, .5, 0], tint: stoneTint(seed) });
    s.add(warp(lathe([[.78, -.05], [.6, .13], [.34, .26], [0, .3]], [11, 8, 5][l], { hard: 180, tile: 2.5 }), (x, y, z) => [x * (1 + .2 * noise(x * 2, 0, z * 2, seed)), y + (y > .05 ? .07 * noise(x * 3, 1, z * 3, seed) : 0), z * (1 + .2 * noise(x * 2, 3, z * 2, seed))]), 'earth', { tint: (x, y, z) => times([.36, .33, .31], .85 + .5 * noise(x * 4, y * 4, z * 4, 9)) }); return s.shade({ reach: .7 });
  });
}
// One that never reached the ground: it turns up there in a noose of roots, eight metres down from where they come from.
function hungCoffin() {
  const at = [0, -7.6, 0], rot = [.3, .2, -.12], w = v => { const m = put({ p: v.slice(0, 3), n: [0, 1, 0], uv: [0, 0], i: [] }, { at, rot }); return [...m.p, v[3]]; }, tint = bark(63, { size: .5, foot: 0, lime: .3 }), loops = [
    [[.05, 0, .02, .1], [-.05, -2.4, .1, .085], [.12, -4.8, -.1, .075], w([.05, 1.3, -.5, .07]), w([-.3, .55, -.62, .065]), w([-.42, .2, -.6, .06]), w([-.2, -.05, -.55, .055]), w([.25, -.05, -.5, .05]), w([.42, .25, -.5, .045]), w([.25, .6, -.55, .04]), w([-.05, .66, -.5, .03])],
    [[-.08, 0, -.04, .09], [.1, -2.2, -.08, .08], [-.12, -4.6, .06, .07], w([.05, 1.5, .1, .065]), w([.3, .6, .42, .06]), w([.36, .2, .5, .055]), w([.15, -.05, .5, .05]), w([-.22, -.05, .45, .045]), w([-.36, .25, .42, .04]), w([-.2, .56, .4, .03])],
    [[0, 0, .08, .07], [.14, -3, .14, .06], [-.05, -5.4, -.12, .05], w([-.1, 1, -.9, .05]), w([0, .5, -1.05, .045]), w([.02, .15, -1.08, .04]), w([0, -.06, -.7, .035]), w([-.05, -.06, .3, .03]), w([-.1, -.4, 1, .02]), w([-.05, -1.1, 1.1, .006])]
  ], hair = [[w([.3, -.05, .5, .03]), w([.36, -.6, .55, .02]), w([.3, -1.3, .5, .004])], [w([-.3, -.05, -.4, .03]), w([-.3, -.7, -.45, .02]), w([-.36, -1.1, -.4, .004])], [[-.1, -2.2, 0, .04], [-.35, -3, .1, .03], [-.3, -4.2, .12, .004]]];
  return [0, 1, 2].map(l => { const s = new Shape(); loops.concat(l ? [] : hair).forEach((p, k) => { if (l === 2 && k > 1) return; s.add(rope(path(p.map(q => [q[0], q[1], q[2], q[3] * [1, 1.1, 1.5][l]]), [.3, .9, 2.4][l], l ? 0 : .05, k), [5, 3, 3][l], { wide: .3, seed: k }), 'bark', { tint }); }); s.join(coffin(l), { at, rot }); return s.shade({ reach: .8, ground: false }); });
}
// A coffin that fell the whole way: it lies half in the soil, its lid beside it, and is empty.
function lost() {
  return [0, 1, 2].map(l => {
    const s = new Shape(), tint = (x, y, z, nx, ny) => times(mixed([.5, .44, .37], [1.15, 1.02, .86], clamp(.5 + fbm(x * 4, y * 4, z * 1.2, 11, 2) * 1.2)), ny > .5 ? 1.1 : .95), foot = [[-.22, -1], [.22, -1], [.36, -.42], [.24, 1], [-.24, 1], [-.36, -.42]], at = [-.1, .13, 0], rot = [.1, .12, .2], bed = foot.map(([x, z]) => [x * .92, -z * .96]).reverse();
    s.add(put(extrude(bed, .05), { rot: [-Math.PI / 2, 0, 0], at: [0, .03, 0] }), 'planks', { at, rot, tint: (...a) => times(tint(...a), .55) });
    foot.forEach(([x, z], k) => { const [u, v] = foot[(k + 1) % 6], L = hypot(u - x, v - z); if (k === 2 && l < 2) { s.add(box(.035, .24, L * .62, l ? 0 : .008), 'planks', { at: put({ p: [(x + u) / 2 + .02, .02, (z + v) / 2 - .2], n: [0, 1, 0], uv: [0, 0], i: [] }, { at, rot }).p, rot: [rot[0], rot[1] + atan2(u - x, v - z), rot[2] - .3], tint }); return; } s.add(box(.035, .4, L + .02, l ? 0 : .008), 'planks', { at: put({ p: [(x + u) / 2, 0, (z + v) / 2], n: [0, 1, 0], uv: [0, 0], i: [] }, { at, rot }).p, rot: [rot[0], rot[1] + atan2(u - x, v - z), rot[2]], tint }); });
    s.add(put(extrude(bed.map(p => times([...p, 0], 1.1).slice(0, 2)), .05, { bevel: l ? 0 : .012 }), { rot: [-Math.PI / 2, 0, 0], at: [0, .025, 0] }), 'planks', { at: [.72, .1, .12], rot: [.05, .42, -.3], tint });
    s.add(warp(lathe([[1.3, -.05], [.95, .08], [.5, .13], [0, .14]], [13, 9, 6][l], { hard: 180, tile: 2.5 }), (x, y, z) => [x * .85 * (1 + .2 * noise(x, 0, z, 3)) + .1, y + (y > 0 ? .08 * noise(x * 2, 1, z * 2, 5) : 0), z * 1.05]), 'earth', { tint: (x, y, z) => times([.36, .33, .31], .85 + .5 * noise(x * 3, y * 3, z * 3, 9)) });
    if (l < 2) for (const [k, p] of [[[-1, -.03, -.6, .05], [-.55, .3, -.5, .05], [-.38, .5, -.42, .045], [-.05, .36, -.35, .04], [.2, .3, -.3, .035], [.45, .48, -.3, .03], [.75, .12, -.45, .03], [1, -.03, -.5, .02]], [[-.9, -.03, .5, .06], [-.42, .34, .45, .05], [-.24, .5, .4, .045], [.05, .3, .5, .04], [.3, .42, .62, .035], [.62, .2, .75, .03], [.8, -.03, 1, .02]], [[-.7, -.03, 1.1, .05], [-.3, .25, 1, .045], [-.05, .5, .98, .04], [.1, .35, .7, .035], [.05, .16, .3, .02]]].entries()) s.add(rope(path(p, l ? .4 : .16, .03, k), l ? 3 : 5, { wide: .3, seed: k }), 'bark', { tint: bark(57, { size: .4, foot: .15, lime: .4 }) });
    return s.shade({ reach: .7 });
  });
}
// The bones of a man, standing, his hands round the bars. (His skull is skulls.js's: the land sets it on his neck.)
function bones(s, l) {
  const pale = (x, y, z) => times(mixed([.95, .82, .62], [1.6, 1.5, 1.28], clamp(.4 + fbm(x * 5, y * 5, z * 5, 3, 2) + y * .25)), 1), limb = (p, seg = 5) => s.add(rope(path(p, l ? .4 : .2), [seg, 4, 3][l], { flute: 0, lump: .1, wide: .3 }), 'bone', { tint: pale }), knob = (x, y, z, r) => { if (l < 2) s.add(lathe([[0, -r], [r * .9, -r * .4], [r, r * .3], [0, r]], l ? 4 : 6, { hard: 180 }), 'bone', { at: [x, y, z], tint: pale }); };
  limb([[0, .92, -.06, .04], [.01, 1.1, -.1, .034], [0, 1.3, -.09, .032], [-.01, 1.5, -.02, .026], [0, 1.6, .05, .022]], 6);
  for (const q of [-1, 1]) {
    for (let k = 0; k < (l === 2 ? 0 : 7); k++) { if (l && k % 2) continue; const y = 1.46 - k * .062, w = [.09, .12, .14, .15, .15, .14, .11][k], d = [.08, .11, .13, .14, .13, .1, .05][k]; limb([[q * .02, y + .02, -.08, .011], [q * w, y, -.09, .012], [q * w * 1.08, y - .05, d * .3, .012], [q * .03, y - .07, d + .02, .009]], 3); }
    limb([[q * .02, 1.45, .1, .013], [q * .18, 1.47, 0, .012]], 4); knob(q * .2, 1.43, -.01, .036); limb([[q * .2, 1.43, -.01, .026], [q * .33, 1.2, .1, .018], [q * .36, 1.16, .14, .026]]); limb([[q * .36, 1.16, .14, .022], [q * .4, 1.36, .36, .014], [q * .42, 1.43, .46, .018]], 4);
    if (l < 2) for (let f = 0; f < 3; f++) limb([[q * .42, 1.43 + f * .02, .46, .009], [q * (.4 - f * .02), 1.48 + f * .015, .55, .008], [q * (.36 - f * .01), 1.45 + f * .02, .6, .005]], 3);
    limb([[q * .05, .98, -.08, .03], [q * .13, .95, -.02, .04], [q * .07, .85, .05, .026]], 5); knob(q * .11, .88, 0, .04); limb([[q * .11, .88, 0, .032], [q * .13, .62, .06, .022], [q * .12, .46, .07, .036]]); limb([[q * .12, .46, .07, .03], [q * .13, .24, .02, .017], [q * .13, .06, 0, .024]], 4); limb([[q * .13, .05, -.03, .022], [q * .15, .03, .16, .014]], 4);
  }
}
function cage() {
  const rnd = rng(23), lines = [], thin = [], n = 7;
  for (let k = 0; k < n; k++) { const a = .62 + k * (TAU - 1.24) / (n - 1), w = [.12, .085, .13, .09, .12, .085, .13][k], t = rnd.range(.25, .6) * (k > 3 ? -1 : 1); lines.push(path([[sin(a) * 1.08, -.15, cos(a) * .98, w * 1.2], [sin(a) * 1.02, .7, cos(a) * .94, w], [sin(a + t * .3) * .95, 1.5, cos(a + t * .3) * .88, w * .92], [sin(a + t * .8) * .7, 2.3, cos(a + t * .8) * .64, w * .9], [sin(a + t * 1.4) * .26, 2.85, cos(a + t * 1.4) * .24, w * .9], [sin(a + t * 3) * .11, 3.2, cos(a + t * 3) * .11, w * .7]], .28, .07, k)); thin.push(toe([sin(a) * 1.08, .25, cos(a) * .98], a + rnd.range(-.4, .4), rnd.range(.35, .6), w)); if (k % 2) thin.push([[sin(a + t * 3) * .11, 3.05, cos(a + t * 3) * .11, w * .75], [sin(a + 1) * .22, 3.4, cos(a + 1) * .2, .05], [sin(a + 1.4) * .5, 3.65 + k * .03, cos(a + 1.4) * .45, .03], [sin(a + 1.8) * .62, 3.45, cos(a + 1.8) * .55, .008]]); }
  for (let k = 0; k < 5; k++) { const a = rnd.range(1, 4.6), y = rnd.range(.5, 1.9), b = a + rnd.range(.8, 1.4), r = .98; thin.push([[sin(a) * r * 1.05, y - .1, cos(a) * r * .98, .008], [sin(a + .15) * r, y, cos(a + .15) * r * .92, .035], [sin((a + b) / 2) * r * 1.07, y + .2, cos((a + b) / 2) * r, .045], [sin(b) * r * .97, y + rnd.range(.1, .4), cos(b) * r * .9, .03], [sin(b + .3) * r * 1.1, y + .3, cos(b + .3) * r, .006]]); }
  thin.push([[.62, .1, -.5, .06], [.2, .55, -.28, .05], [-.14, .98, .02, .04], [.09, 1.2, .16, .03], [.2, 1.62, -.2, .025], [.5, 2.2, -.5, .015]], [[-.6, .1, .1, .05], [-.24, .5, .1, .035], [-.1, .75, -.1, .03], [-.2, 1.5, -.2, .025], [-.5, 2.1, -.45, .015]]);
  return laced(grown(lines, { melt: .07, cell: .05, counts: [1150, 320, 100], error: [.02, .04, .08], rough: .018, knots: .3, seed: 23 }), thin, bark(23, { size: .5, foot: .4, lime: .4 }), { reach: .9, step: .3, wide: .3 }).map((s, l) => { const b = new Shape(); bones(b, l); s.join(b.shade({ reach: .4, rays: 20, dark: .4 }), { at: [0, .04, .16], scale: 1.08 }); return s; });
}
// A coffin, two metres long, foot toward +z, its lid shoved over by what grew in.
function coffin(l) {
  const s = new Shape(), out = (g, y0, h) => { const w = [[-.22 + g, -1 + g], [.22 - g, -1 + g], [.36 - g, -.42], [.24 - g, 1 - g], [-.24 + g, 1 - g], [-.36 + g, -.42]]; return put(extrude(w.map(([x, z]) => [x, -z]).reverse(), h, { bevel: l ? 0 : .012 }), { rot: [-Math.PI / 2, 0, 0], at: [0, y0 + h / 2, 0] }); }, tint = (x, y, z, nx, ny) => times(mixed([.55, .47, .38], [1.2, 1.06, .88], clamp(.5 + fbm(x * 4, y * 4, z * 1.2, 7, 2) * 1.2)), ny > .5 ? 1.12 : .95);
  s.add(out(0, 0, .4), 'planks', { tint }); s.add(out(-.035, .02, .05), 'planks', { tint: (...a) => times(tint(...a), .7) }); s.add(out(-.03, 0, .045), 'planks', { at: [.13, .41, .1], rot: [0, .16, -.05], tint }); if (l < 2) s.add(out(.08, 0, .04), 'planks', { at: [.14, .452, .11], rot: [0, .16, -.05], tint });
  if (l < 2) for (const q of [-1, 1]) for (const z of [-.3, .45]) s.add(tube([[q * .35, .16, z - .1, .012], [q * .41, .13, z - .07, .012], [q * .41, .13, z + .07, .012], [q * .35, .16, z + .1, .012]], 3), 'iron', { tint: [.6, .55, .5] });
  return s;
}
function coffinHeld() {
  const at = [0, 1.62, .1], rot = [1.0, .22, .1], w = v => { const m = put({ p: v.slice(0, 3), n: [0, 1, 0], uv: [0, 0], i: [] }, { at, rot }); return [...m.p, v[3]]; };     // (roots are drawn round the box as it lies, then turned with it)
  // a hand: the wrist comes up behind, the palm lies under the box, five fingers close over it
  const lines = [
    path([[.15, -.2, -1.35, .3], [.1, .55, -1.05, .25], w([.02, -.24, .35, .2]), w([0, -.2, -.35, .17]), w([.03, -.14, -.95, .14]), w([.06, .2, -1.17, .12]), w([.1, .58, -.95, .1]), w([.12, .6, -.6, .06])], .2, .04, 3),
    path([w([.05, -.2, .3, .15]), w([.36, -.08, .42, .12]), w([.44, .2, .4, .1]), w([.36, .5, .32, .09]), w([.02, .58, .26, .075]), w([-.16, .57, .16, .05])], .18, .03, 5), path([w([-.05, -.2, .1, .15]), w([-.42, -.08, .05, .12]), w([-.5, .2, 0, .1]), w([-.4, .5, -.06, .085]), w([-.02, .57, -.12, .06])], .18, .03, 7),
    path([w([.05, -.2, -.35, .13]), w([.42, -.08, -.42, .11]), w([.5, .2, -.44, .09]), w([.4, .58, -.4, .07]), w([.2, .63, -.36, .05])], .18, .03, 9),
    path([[-.95, -.2, .1, .22], [-.75, .5, -.1, .18], w([-.3, -.2, .5, .16]), w([-.05, -.2, .1, .13])], .2, .04, 11), path([[.95, -.2, -.1, .2], [.72, .5, -.2, .17], w([.3, -.2, .5, .14]), w([.05, -.2, .1, .12])], .2, .04, 13), path([[-.2, -.2, 1.15, .13], [-.12, .3, .95, .12], w([-.1, -.12, .75, .12]), w([-.05, -.2, .3, .12])], .2, .04, 15)
  ], thin = [toe([.15, .15, -1.35], 3.1, .5, .2), toe([.3, .15, -1.3], 2, .55, .16), toe([-.95, .15, .1], 4.9, .5, .16), toe([-.85, .15, .15], .2, .5, .12), toe([.95, .15, -.1], 1.6, .5, .15), toe([-.2, .1, 1.15], .3, .4, .1), [w([-.44, .3, -.6, .06]), w([-.4, .7, -.8, .05]), w([-.2, 1, -1.05, .03]), w([.1, 1, -1.2, .008])], [w([.1, -.1, -1, .07]), w([.2, 0, -1.4, .05]), w([.45, .1, -1.6, .03]), w([.5, .35, -1.55, .008])]];
  // an arm that did not stay in
  const arm = l => { const s = new Shape(), tint = [1.35, 1.24, 1.02]; if (l < 2) { s.add(rope([[.22, .38, -.2, .02], [.4, .4, -.12, .016], [.5, .3, .02, .022]], 5, { flute: 0, lump: .1, wide: .3 }), 'bone', { tint }); s.add(rope([[.5, .3, .02, .018], [.56, .22, .22, .012], [.57, .2, .28, .016]], 4, { flute: 0, wide: .3 }), 'bone', { tint }); for (let k = 0; k < 4; k++) s.add(rope([[.57, .2, .28, .009], [.56 + k * .018, .19, .37, .008], [.55 + k * .024, .14 - k * .01, .44, .004]], 3, { flute: 0, wide: .3 }), 'bone', { tint }); } return s; };
  return laced(grown(lines, { melt: .07, cell: .045, counts: [1100, 300, 90], error: [.02, .04, .08], rough: .016, knots: .3, seed: 13 }), thin, bark(13, { size: .5, foot: .35, lime: .4 }), { reach: .1, step: .22, wide: .3 }).map((s, l) => { s.join(coffin(l), { at, rot }).join(arm(l), { at, rot }); return s.shade({ reach: 1 }); });
}
// A root's crook for a lamp: the lantern (wax.js) hangs from the hook at (.62, 2.42, 0).
function crook() {
  const lines = [path([[-.35, -.15, 0, .17], [-.42, .8, .05, .13], [-.3, 1.7, 0, .11], [.02, 2.5, -.03, .09], [.42, 2.78, 0, .07], [.68, 2.62, 0, .045], [.62, 2.42, 0, .03], [.5, 2.5, .02, .015]], .16, .04, 2), path([[-.1, -.15, .22, .1], [-.28, .7, .16, .085], [-.44, 1.4, .02, .075], [-.2, 2.1, -.1, .06], [.05, 2.62, .04, .05], [-.05, 3.05, .1, .035], [.12, 3.35, .08, .01]], .16, .04, 4), path([[-.6, -.15, -.2, .09], [-.5, .6, -.1, .08], [-.3, 1.3, .1, .06], [-.42, 1.9, .06, .02]], .16, .03, 6)];
  return laced(grown(lines, { melt: .05, cell: .04, counts: [560, 160, 46], error: [.02, .05, .1], rough: .014, knots: .2, seed: 3 }), [toe([-.35, .2, 0], 4.4, .55, .1), toe([-.2, .2, .2], .4, .5, .08), toe([-.5, .2, -.2], 3.2, .5, .08), toe([-.3, .15, 0], 1.7, .5, .07)], bark(3, { size: .4, foot: .35, lime: .4 }), { reach: .7, step: .25, wide: .3 });
}
// A crust of rootlets on the ground: they cross, sink and come up again out of the soil they hold.
function mat() {
  const rnd = rng(29), lines = [], swell = (x, z) => .13 * clamp(1 - hypot(x / 2.1, z / 1.95) ** 2 * (1 + .3 * noise(x, z, 0, 3))) + .03 * noise(x * 1.4, 0, z * 1.4, 5);
  for (let k = 0; k < 13; k++) { let a = k * 2.4 + rnd() * .6, x = -sin(a) * rnd.range(1.3, 2) + rnd.range(-.5, .5), z = -cos(a) * rnd.range(1.3, 1.9) + rnd.range(-.5, .5); const p = [], r = k < 4 ? rnd.range(.09, .13) : rnd.range(.045, .07); for (let j = 0; j < 8; j++) { const e = j === 0 || j === 7; p.push([clamp(x, -2.1, 2.1), swell(x, z) + (e ? -.08 : r * rnd.range(-.1, .9)), clamp(z, -1.95, 1.95), r * (1 - j * .06)]); a += rnd.range(-.75, .75); x += sin(a) * .52; z += cos(a) * .52; } lines.push(path(p, .22, .05, k)); }
  const roots = field(lines, .05), f = (x, y, z) => min(roots(x, y, z), (y - swell(x, z)) * .9), m = carve(f, [-2.35, -.12, -2.2], [2.35, .5, 2.2], .055, 0, { floor: true }), tint = bark(29, { size: .5, foot: .1, lime: .7 });
  const dirt = (x, y, z) => times([.33, .31, .3], .85 + .6 * noise(x * 2, 1, z * 2, 9));
  return [0, 1, 2].map(l => {
    const s = new Shape(); if (!l) { const [wood, soil] = parted(thin(m, 760, .05), (x, y, z) => roots(x, y, z) < y - swell(x, z) + .004); s.add(grain(wood, roots.along, .6), 'bark', { tint }); s.add(boxUV(soil), 'earth', { tint: dirt }); return s.shade({ reach: .4 }); }
    s.add(warp(lathe([[2.05, -.04], [1.2, .09], [0, .13]], [0, 9, 6][l], { hard: 180, tile: 2.5 }), (x, y, z) => [x, y > 0 ? swell(x, z) : y, z * .95]), 'earth', { tint: dirt }); lines.forEach((p, k) => { if (k < [0, 9, 3][l]) s.add(rope(p.filter((_, i) => i % [0, 4, 9][l] === 0), 3, { wide: .4, seed: k }), 'bark', { tint }); }); return s.shade({ reach: .4 });
  });
}
// A long root that creeps over the ground and dives: for the edges of things, and for one's feet to find.
function runner() {
  const body = grown([path([[-4.4, -.12, .3, .12], [-3.6, .1, .15, .2], [-2.4, .16, -.3, .25], [-1, .1, -.1, .27], [.4, .2, .4, .27], [1.8, .12, .2, .25], [3, .14, -.35, .22], [4, .05, -.3, .16], [4.5, -.15, -.1, .08]], .4, .06, 3), path([[-1.4, .1, -.1, .18], [-.4, .12, -.6, .17], [.8, .08, -.95, .13], [1.7, -.12, -.9, .07]], .4, .05, 5), path([[-3, .15, 0, .16], [-2, .12, .6, .14], [-.8, .05, .85, .11], [.1, -.1, .95, .05]], .4, .05, 7), path([[1.2, .15, .3, .14], [2.2, .1, .8, .12], [3.2, -.1, 1, .05]], .4)], { melt: .1, cell: .07, counts: [620, 180, 54], error: [.01, .03, .06], rough: .03, knots: .4, seed: 33 });
  return laced(body, [toe([-3.4, .15, .1], 3.6, 1.1, .1), toe([2.8, .15, -.3], 2.6, .9, .1), toe([.2, .2, .3], .2, .9, .08)], bark(33, { size: .6, foot: .16, lime: .5 }), { reach: .7, step: .35, wide: .35 });
}
// A car that fell through the hill with the soil round it. The roots caught it on the way, and have not let go.
function car() {
  const at = [.25, 1.72, 0], rot = [.1, .35, -.72], skew = (x, y, z) => [x - .16 * smooth(1.2, 2.1, x) * (1 + z), y - .12 * smooth(1, 2.2, x) * (1 + z) + .07 * noise(x * 1.7, y * 2, z * 1.7, 4), z * (1 - .06 * smooth(1.2, 2.1, abs(x)))];
  const paint = (x, y, z, nx, ny) => { const n = fbm(x * 1.7, y * 2.4, z * 1.7, 5, 3), r = clamp(n * 2.4 - .22 + smooth(.4, .05, y) * .8); return mixed(mixed([.46, .62, .58], [.74, .88, .8], clamp(.5 + n)), [.52, .27, .15], r).map(v => v * (ny > .6 ? 1.25 : 1)); };
  const hull = l => {
    const s = new Shape(), side = [[-2.1, .28], [-1.75, .2], [1.8, .2], [2.12, .34], [2.1, .62], [1.95, .76], [.95, .86], [-1.2, .88], [-2.05, .8]], roof = [[1, .84], [.42, 1.34], [-.85, 1.38], [-1.45, .86]];
    s.add(warp(split(extrude(side, 1.66, { bevel: l > 1 ? 0 : .06 }), l ? 9 : .75), skew), 'stone', { tint: paint }); s.add(warp(extrude(roof, 1.42, { bevel: l > 1 ? 0 : .05 }), (x, y, z) => [x, y - .14 * smooth(.9, 1.4, y) * smooth(-.6, .9, x + z), z * lerp(1, .84, smooth(.85, 1.35, y))]), 'stone', { tint: paint });
    // windows: dull glass, a little proud of the pillars; then the doors' seams
    const glass = [.2, .29, .3], pane = (pts, out, tint) => { const m = face3(pts); s.add(m.n[0] * out[0] + m.n[1] * out[1] + m.n[2] * out[2] < 0 ? face3(pts.slice().reverse()) : m, 'stone', { tint }); }, dull = (x, y, z) => times(glass, .7 + .9 * clamp(.5 + noise(x * 3, y * 3, z * 3, 3)));
    for (const q of [-1, 1]) { const z = y => q * lerp(.735, .625, smooth(.85, 1.35, y)); for (const p of [[[.88, .9], [.42, 1.23], [-.14, 1.26], [-.14, .92]], [[-.24, .92], [-.24, 1.26], [-.8, 1.28], [-1.24, .92]]]) pane(p.map(([x, y]) => [x, y - .14 * smooth(.9, 1.4, y) * smooth(-.6, .9, x + z(y)), z(y)]), [0, .1, q], dull); if (l < 2) for (const [x, a, b] of [[.92, .3, .84], [-.18, .24, .86], [-1.2, .36, .84]]) pane([[x, a], [x + .028, a], [x + .028, b], [x, b]].map(([u, v]) => { const g = skew(u, v, q * .838); return [g[0], g[1], g[2] * 1.004]; }), [0, 0, q], [.2, .17, .15]); }
    pane([[1.04, .87, -.62], [1.04, .87, .62], [.5, 1.21, .5], [.5, 1.27, -.5]], [1, 1, 0], dull); pane([[-1.5, .89, .62], [-1.5, .89, -.62], [-.92, 1.32, -.52], [-.92, 1.32, .52]], [-1, 1, 0], dull);
    for (const [x, z, t] of [[1.32, .72, .2], [1.32, -.72, 0], [-1.32, .72, 0]]) { s.add(lathe(l > 1 ? [[0, -.1], [.32, -.1], [.32, .1], [0, .1]] : [[0, -.1], [.2, -.1], [.31, -.09], [.33, 0], [.31, .09], [.2, .1], [.17, .05], [0, .06]], [12, 8, 6][l], { hard: 50 }), 'iron', { at: [x, .22, z], rot: [z > 0 ? Math.PI / 2 : -Math.PI / 2, 0, t], tint: (a, b, c) => hypot(a - x, b - .22) < .2 ? [.8, .72, .62] : [.24, .23, .23] }); }
    if (l < 2) { for (const x of [2.13, -2.12]) s.add(box(.1, .13, 1.6, .03), 'iron', { at: [x, .34, 0], tint: [.8, .74, .66] }); for (const z of [-.56, .56]) s.add(lathe([[.11, 0], [.12, .03], [.08, .05], [0, .06]], 8), 'iron', { at: [2.08, .6, z], rot: [0, 0, -Math.PI / 2], tint: [1.3, 1.3, 1.2] }); }
    return s;
  };
  const w = v => { const m = put({ p: v.slice(0, 3), n: [0, 1, 0], uv: [0, 0], i: [] }, { at, rot }); return [...m.p, v[3]]; };
  const lines = [
    // the one that caught it: from behind, under the tail, over the roof and down past the nose
    path([[-2.2, -.2, -.9, .42], [-2.15, 1, -.7, .36], w([-1.9, -.12, -.5, .3]), w([-2.4, .35, -.3, .27]), w([-2.05, 1.06, -.1, .25]), w([-1.35, 1.24, .1, .23]), w([-.6, 1.58, .3, .22]), w([.3, 1.52, .5, .2]), w([.85, 1.05, .74, .19]), w([1.2, .5, 1.02, .19]), [2.1, .5, 1, .22], [2.3, -.2, 1.35, .28]], .34, .06, 3),
    // one went in by a window and out by the other
    path([[-.9, -.2, 1.5, .26], [-.75, .8, 1.35, .2], w([-.5, .5, 1.1, .17]), w([-.35, 1.06, .86, .14]), w([-.5, 1.1, 0, .13]), w([-.62, 1.08, -.85, .13]), w([-.5, .5, -1.05, .13]), w([.1, .05, -1.05, .13]), [.7, .3, -1.35, .15], [.75, -.2, -1.6, .2]], .3, .05, 5),
    // a coil, thin, round the bonnet, and a prop under the tail
    path([w([.5, -.05, -.4, .1]), w([.75, .3, -1, .11]), w([.95, .92, -.72, .11]), w([1.4, 1, 0, .1]), w([1.75, .85, .8, .1]), w([1.7, .3, 1, .09]), w([1.4, .02, .5, .08])], .25, .05, 7), path([[-1.5, -.2, .35, .3], [-1.55, .9, .25, .22], w([-1.55, .1, .2, .17]), w([-.4, .06, -.1, .13])], .3, .05, 9)
  ], thin = [[w([-1.35, 1.2, .1, .14]), w([-1.3, 1.05, -.6, .12]), w([-1.5, .7, -.98, .1]), w([-1.5, .1, -1, .09]), [-1.5, .5, -1.4, .1], [-1.7, -.05, -1.7, .08]], [w([-2, 1.05, -.1, .13]), w([-2.5, 1.5, 0, .1]), w([-2.9, 1.5, .2, .05]), w([-3, 1.2, .3, .01])], [w([-.6, 1.58, .3, .12]), w([-.9, 1.95, .5, .08]), w([-1.5, 2.15, .4, .04]), w([-1.8, 2, .3, .01])], [w([-1.9, .5, .9, .07]), w([-1.95, .1, .95, .06]), w([-1.8, -.5, .85, .04]), w([-1.6, -1, .8, .01])], toe([-2.2, .3, -.9], 4.3, .9, .28), toe([-2.2, .3, -.9], 3, .8, .22), toe([2.3, .2, 1.35], .9, .8, .2), toe([2.2, .2, 1.3], -.2, .7, .15), toe([-.9, .2, 1.5], -.3, .7, .18), toe([.75, .15, -1.6], 2.8, .6, .15), toe([-1.5, .2, .35], .6, .7, .18)];
  return laced(grown(lines, { melt: .09, cell: .075, counts: [1350, 370, 110], error: [.015, .03, .07], rough: .028, knots: .4, seed: 19 }), thin, bark(19, { size: .6, foot: .4, lime: .45 }), { reach: .1, step: .35, wide: .35 }).map((s, l) => { s.join(hull(l), { at, rot }); s.add(lathe([[1.5, -.05], [1.1, .22], [.6, .42], [0, .5]], [12, 8, 5][l], { hard: 180, tile: 2.5 }), 'earth', { at: [1.55, 0, -.35], tint: [.38, .35, .33] }); return s.shade({ reach: 1.4 }); });
}
const face3 = pts => normals({ p: pts.flat(), n: pts.flatMap(() => [0, 1, 0]), uv: pts.flatMap(p => [p[0] + p[2], p[1]]), i: pts.slice(2).flatMap((_, k) => [0, k + 1, k + 2]) });

// What grows in black soil: pale caps on thin necks, a little cold light under them.
function fungi() {
  const rnd = rng(37), caps = Array.from({ length: 8 }, (_, k) => { const a = k * 2.4 + .4, r = .04 + .42 * (k / 8) ** .7, h = [.52, .36, .43, .2, .3, .13, .24, .1, .16, .08][k]; return { x: sin(a) * r, z: cos(a) * r * .9, h, w: [.15, .1, .125, .06, .11, .045, .085, .04, .07, .035][k], l: [sin(a) * h * .35, cos(a) * h * .35], seg: k < 3 ? 8 : 6 }; });
  return [0, 1, 2].map(l => {
    const s = new Shape(); caps.forEach((c, k) => {
      if (l === 2 && k > 5) return; const x = c.x + c.l[0], z = c.z + c.l[1], cold = [.4, 1.05, .95], w = c.w, r = .008 + w * .1;
      s.add(tube(path([[c.x, -.02, c.z, r * 1.5], [c.x + c.l[0] * .25, c.h * .5, c.z + c.l[1] * .25, r], [x, c.h, z, r]], l ? 1 : .25), k < 3 && !l ? 4 : 3, { cap: false }), 'bone', { tint: (a, y) => mixed([.4, .46, .43], [.62, .84, .78], clamp(y / c.h)), glow: (a, y) => .09 * clamp(y / c.h) ** 2 });
      s.add(warp(lathe(l === 2 ? [[w, 0], [0, w * .6]] : [[r, w * .2], [w * .92, -w * .1], [w, .01], ...(l ? [] : [[w * .74, w * .34]]), [w * .3, w * .56], [0, w * .66]], [c.seg, 6, 4][l], { hard: 100 }), (a, y, b) => { const e = 1 + .12 * noise(a / w * 1.2, k, b / w * 1.2, 4); return [a * e, y + w * .12 * noise(a / w * 1.4, k + 5, b / w * 1.4, 6), b * e]; }, 100), 'bone', { at: [x, c.h, z], rot: [c.l[1] * 1.5, 0, -c.l[0] * 1.5], tint: (a, y, b, nx, ny) => ny < 0 ? cold : mixed([.5, .76, .7], [.95, .98, .88], clamp((y - c.h) / w)), glow: (a, y, b, nx, ny) => ny < 0 ? .42 : .045 });
    }); return s.shade({ reach: .3, dark: .5 });
  });
}

// Threads that glow-worms let down, each with its beads: so many hang here, off one root, that they stand in the dark like
// a shaft of light. Hangs: its origin is where the threads are tied, the longest ends 26 metres below.
function veil() {
  const rnd = rng(61), hung = Array.from({ length: 36 }, (_, k) => { const a = k * 2.39996, r = 2.7 * Math.sqrt((k + .5) / 36); return { x: sin(a) * r + rnd.range(-.2, .2), z: cos(a) * r + rnd.range(-.2, .2), l: lerp(26, 13, (r / 2.7) ** 1.4) - rnd() * 5, k }; }), cold = [.55, 1.5, 1.36];
  return [0, 1, 2].map(l => { const s = new Shape(), n = [11, 6, 4][l], fat = [1, 1.9, 3.6][l]; for (const t of hung) { if (l && t.k % [1, 2, 3][l]) continue; const drift = y => [t.x + .16 * sin(y * .3 + t.k), t.z + .16 * cos(y * .27 + t.k)]; if (l < 2) s.add(tube(path([[...[t.x], 0, t.z, .012], [drift(t.l / 2)[0], -t.l / 2, drift(t.l / 2)[1], .009], [drift(t.l)[0], -t.l, drift(t.l)[1], .005]], l ? 99 : 7), 3, { cap: false }), 'silk', { tint: [.8, 1.3, 1.25], glow: .1, sway: (x, y) => .5 * clamp(-y / 26) });
    for (let j = 0; j < n; j++) { const f = ((j + rnd() * .5 + .4) / n) ** .75, y = t.l * min(f, 1), [x, z] = drift(y), r = fat * rnd.range(.018, .034) * (1 + f * .5); s.add(l ? lathe([[r, 0], [0, r * 4]], 3) : lathe([[0, -r * 1.7], [r, 0], [0, r * 3]], 3, { hard: 180 }), 'silk', { at: [x, -y, z], tint: cold, glow: lerp(.45, 1, f), sway: .5 * clamp(y / 26) }); } } return s; });
}

/* ================================================================ cave rock */
// One dripstone pillar. It grew a few hundred years at a time, each time under a thinner drip, so it is stacked: drums with
// round shoulders, each narrower than the last, runs of lime down their flanks. down: it hangs, and is one long taper.
// steps: how many drums; seg: how round.
function cone(R, H, { seed = 1, steps = 4, seg = 12, tip = .16, foot = 1.4, flute = .09, lean = [0, 0], down = false, fine = 1 } = {}) {
  const prof = [], rnd = rng(seed * 31 + 7); let run = 0; const cuts = Array.from({ length: steps }, (_, k) => (run += rnd.range(.6, 1.5) * (1 + k * .12))), wide = t => R * lerp(tip, 1, (1 - t) ** (down ? 1.25 : .82)) * (1 + (foot - 1) * (1 - t) ** (down ? 9 : 6));
  if (down) for (let k = 0; k <= steps * 3 * fine; k++) { const t = k / (steps * 3 * fine); prof.push([wide(t) * (1 + .09 * noise(t * 9, seed, 0, seed)), t * H]); }
  else cuts.forEach((c, k) => {
    const t0 = k ? cuts[k - 1] / run : 0, t1 = c / run, r0 = wide(t0) * (k ? .93 : 1), r1 = wide(t1), h = t1 - t0;
    for (const [q, r] of fine > .8 ? [[0, 1.02], [.3, .97], [.68, 1.03], [.9, .95]] : fine > .4 ? [[0, 1.02], [.75, 1.02]] : [[0, 1]]) prof.push([lerp(r0, r1 * 1.12, q * .8) * r, (t0 + h * q) * H]);
  });
  const e = prof[prof.length - 1], end = down ? R * tip * 3 : e[0] * .9; prof.push([e[0] * (down ? .5 : .78), H + (down ? end * .5 : -.02 * H + end * .35)], [0, H + end * (down ? 1 : .7)]);
  const m = lathe(prof, seg, { hard: 180, tile: 5 / 3 });
  const s = warp(m, (x, y, z) => {
    const a = atan2(x, z), q = hypot(x, z), t = clamp(y / H), f = 1 + flute * (1.3 * noise(cos(a) * 1.3 + seed, y / H * 1.6, sin(a) * 1.3, seed) + noise(cos(a) * 4 + seed, y / H * 1.5, sin(a) * 4, seed + 1)) * 1.3, b = R * .16;
    return [x * f + lean[0] * t ** 1.5 + b * noise(y / R / 2, seed, 0, seed) * t, y + (t < .97 && t > .03 ? R * .18 * noise(cos(a) * 1.6, y / R, sin(a) * 1.6, seed + 3) : 0), z * f + lean[1] * t ** 1.5 + b * noise(y / R / 2, seed, 5, seed) * t];
  }, 80);
  return down ? put(s, { rot: [Math.PI, 0, 0] }) : s;
}
const LEVEL = [{ fine: 1, seg: 1 }, { fine: .5, seg: .62 }, { fine: .3, seg: .42 }];
const cones = (list, tint, o = {}) => [0, 1, 2].map(l => { const s = new Shape(), q = LEVEL[l]; for (const c of list) { if (l === 2 && c.small) continue; s.add(cone(c.R, c.H, { ...c, fine: q.fine, seg: max(5, Math.round((c.seg || 12) * q.seg)) }), 'flow', { at: c.at, tint }); } if (o.more) o.more(s, l); return s.shade({ reach: o.reach || 1.5, ground: !o.hang }); });

// A block that fell out of the vault: broken faces, beds of rock that weathered back between harder ones.
const boulder = (r, seed, { flats = 10, bite = .6, counts, cell, squat = .6, beds = 3 }) => {
  const rnd = rng(seed), planes = Array.from({ length: flats }, (_, k) => { const a = (k + rnd() * .8) / flats * TAU * 2, e = rnd.range(-.25, .8), c = Math.sqrt(1 - e * e); return { n: [sin(a) * c, e, cos(a) * c], d: rnd.range(bite, .95) }; });
  planes.push({ n: [.16, .98, -.1], d: rnd.range(.62, .74) });
  const f = (x, y, z) => { const px = x / r[0], py = (y - r[1] * squat) / r[1], pz = z / r[2]; let d = hypot(px, py, pz) - 1.02; for (const p of planes) d = max(d, px * p.n[0] + py * p.n[1] + pz * p.n[2] - p.d); d *= min(...r); if (abs(d) > .9) return d; const bed = (py + px * .12 + pz * .07) * beds, q = bed - Math.floor(bed); return d + (smooth(0, .12, q) * smooth(1, .7, q) * -.045 + fbm(px * 1.4, py * 1.4, pz * 1.4, seed, 2) * .09 + ridged(px * 2.6, py * 5, pz * 2.6, seed + 3, 2) * .02) * r[0]; };
  const m = carve(f, [-r[0] * 1.3, -cell * 2, -r[2] * 1.3], [r[0] * 1.3, r[1] * 2, r[2] * 1.3], cell, 0, { floor: true });
  return counts.map((n, l) => { const s = new Shape(); s.add(normals(thin(m, n, [.02, .05, .12][l]), 32), 'rock', { tint: stone(seed, { foot: r[1] * .3 }) }); return s.shade({ reach: r[0] }); });
};

// Stalagmite and stalactite met long ago and are one; a piece of the roof it carried is still on its head.
function column() {
  const H = 11.4, rnd = rng(43), ribs = Array.from({ length: 11 }, (_, k) => ({ a: k / 11 * TAU + rnd.range(-.15, .15), r: rnd.range(.22, .42), t: rnd.range(.2, .5) })), R = y => 1.02 + 1 * smooth(4.5, 0, y) ** 1.6 + 1.1 * smooth(6.5, H, y) ** 2.2;
  const f = (x, y, z) => { const a = atan2(x, z), q = hypot(x, z); let d = (q - R(y) * (1 + .1 * noise(cos(a), y / 2.4, sin(a), 5))) * .85; if (abs(d) > 1.2) return d; for (const b of ribs) { const A = b.a + y * .035 + .1 * noise(y / 2, b.a, 0, 3), o = R(y) * .93, e = hypot(x - sin(A) * o, z - cos(A) * o) - b.r * (.75 + b.t * sin(y * 1.1 + b.a * 5) * .6), h = clamp(.5 + .5 * (d - e) / .16); d = lerp(d, e, h) - .16 * h * (1 - h); } const step = y * 1.05 + a * .15 + noise(a, y, 0, 8) * .3, s = step - Math.floor(step); return d - (1 - smooth(0, .5, s)) * .13 * smooth(6, 3, y) + fbm(x * 1.6, y * .7, z * 1.6, 4, 2) * .06; };
  const slab = (x, y, z) => { const u = x / hypot(x, z, .01), v = z / hypot(x, z, .01), e = 2.5 + .75 * noise(u * 1.5, 0, v * 1.5, 6) + .3 * noise(u * 4, 0, v * 4, 7) - (y - H) * .3; return max(hypot(x * .9, z) - e, y - H - .85 - .5 * noise(x * .6, 0, z * .6, 3) - x * .16, H - .3 + .25 * noise(x, 0, z, 9) - y - (hypot(x, z) - 1.6) * .12) * .75; };
  const m = carve(S.blend(.35, f, slab), [-3.8, -.4, -3.6], [3.8, H + 2.2, 3.6], .15, 0, { floor: true }), tint = lime(43, { size: 1.6, foot: .9 }), top = stone(43, { foot: 0 });
  return [1800, 480, 140].map((n, l) => { const s = new Shape(), [head, body] = parted(thin(m, n, [.012, .05, .15][l]), (x, y, z) => y > H - .1 + .3 * noise(x, 0, z, 2)); s.add(normals(head, 40), 'rock', { tint: top }); s.add(body, 'flow', { tint }); if (l < 2) for (let k = 0; k < 9; k++) { const a = k * .72 + .3, o = 2.1 + (k % 3) * .16; s.add(cone(.17 + (k % 3) * .06, 1.1 + (k * 7 % 5) * .4, { seed: k + 50, steps: 2, seg: l ? 5 : 7, tip: .1, foot: 1, down: true, fine: l ? .6 : 1 }), 'flow', { at: [sin(a) * o, H + .35, cos(a) * o], tint }); } return s.shade({ reach: 2.4 }); });
}
// Water has run here for ten thousand years, over one ledge and then the next: folds of stone hang from the lips like
// cloth, and at the foot it has run out into an apron.
function drape() {
  const prof = [[3.5, -.05], [3.42, .16], [3.1, .36], [2.55, .62], [2.3, 1.1], [2.36, 1.7], [2.62, 2.25], [3, 2.66], [3.02, 2.92], [2.6, 3.16], [1.9, 3.34], [1.62, 3.7], [1.72, 4.2], [2.02, 4.56], [1.9, 4.86], [1.2, 5.1], [0, 5.22]], hang = y => max(smooth(.5, 1.6, y) * smooth(3.05, 2.75, y), smooth(3.4, 3.9, y) * smooth(5, 4.7, y)), tint = lime(47, { size: 1.2, foot: .25 });
  const fold = (a, y) => sin(a * 7 + 1.2 * sin(a * 2.3 + (y > 3.2 ? 2 : 0))) * .6 + sin(a * 17 + 2 * noise(a, y * .3, 0, 3)) * .4, shift = (x, y, z) => { const a = atan2(x, z / .46), f = 1 + hang(y) * .13 * fold(a, y) + .16 * noise(cos(a) * 1.1, y * .35, sin(a) * 1.1, 6) + (y < .5 ? .14 * noise(cos(a) * 3, 2, sin(a) * 3, 7) : 0); return [x * f + .62 * smooth(2.9, 4, y) + .25 * noise(y * .5, 0, 0, 9), y + (y > .3 ? .22 * noise(x * .7, y * .3, z, 4) : 0), z * f]; };
  return [0, 1, 2].map(l => { const s = new Shape(), p = prof.filter((_, k) => !l || (l === 1 ? k % 2 === 0 : [0, 3, 7, 10, 13, 16].includes(k))); s.add(warp(lathe(p, [46, 22, 12][l], { hard: 180, squash: .46, tile: 5 / 2 }), shift, 100), 'flow', { tint: (x, y, z, ...q) => times(tint(x, y, z, ...q), 1 + .3 * hang(y) * fold(atan2(x, z / .46), y)) }); if (l < 2) for (let k = 0; k < 15; k++) { const low = k < 9, a = low ? k * .7 + .2 : k * 1.05 + .4, r = low ? 2.78 : 1.84, y = low ? 2.72 : 4.6, q = shift(sin(a) * r, y, cos(a) * r * .46); s.add(cone(.075 + (k % 3) * .025, .55 + (k * 5 % 4) * .24, { seed: k + 70, steps: 1, seg: l ? 4 : 6, tip: .12, foot: 1, down: true, fine: 1 }), 'flow', { at: [q[0] * .97, q[1] + .16, q[2] * .97], tint }); } return s.shade({ reach: 1.6 }); });
}

const parts = {
  root_great: () => greatShape(GREAT, bark(4, { size: 2, foot: 1.4, melt: 60 })),
  root_curtain: curtain, root_knee: knee, root_arch: arch,
  root_spear: () => greatShape(SPEAR, bark(9, { size: 1.6, foot: 1, melt: 58 })), root_hollow: () => greatShape(hollowed(HOLLOW), bark(14, { size: 2, foot: 1.2, melt: 60 })), root_twine: twine, root_swag: swag,
  root_pillar: () => greatShape(PILLAR, bark(27, { size: 2, foot: .8 })).map(s => new Shape().join(s, { scale: 3.4 })),
  root_door: door, root_cage: cage, root_coffin: coffinHeld, root_lantern: crook, root_mat: mat, root_runner: runner, root_car: car, fungi_pale: fungi,
  root_rise: () => rise([3, 5.5, 5.9, 6.5, 7.4, 8.6, 10.5], 3), root_rise_b: () => rise([1.4, 3.3, 3.5, 3.9, 4.5, 5.4, 6.6], 8), root_grave_a: () => grave(0), root_grave_b: () => grave(1), coffin_lost: lost, coffin_hung: hungCoffin, glow_veil: veil,
  stalagmite_a: () => cones([{ R: .5, H: 3.75, seed: 3, steps: 5, seg: 13, lean: [.12, -.05] }, { R: .3, H: 1.35, seed: 5, steps: 3, seg: 9, at: [.4, -.05, .3], lean: [.05, .05] }, { R: .22, H: .7, seed: 8, steps: 2, seg: 8, at: [-.45, -.05, .34], small: true }], lime(3)),
  stalagmite_b: () => cones([{ R: .98, H: 8.6, seed: 11, steps: 7, seg: 16, lean: [-.3, .1] }, { R: .62, H: 5, seed: 13, steps: 5, seg: 12, at: [.75, -.1, .34], lean: [.1, .1] }, { R: .46, H: 2.6, seed: 15, steps: 4, seg: 11, at: [-.78, -.1, .62] }, { R: .38, H: 1.4, seed: 17, steps: 3, seg: 10, at: [.1, -.1, 1], small: true }, { R: .4, H: 1.9, seed: 19, steps: 3, seg: 9, at: [-.4, -.1, -.9], small: true }], lime(11, { size: 1.6, foot: .8 }), { reach: 2.4 }),
  stalactite: () => cones([{ R: .85, H: 11.5, seed: 23, steps: 7, seg: 14, tip: .05, foot: 1.6, down: true, lean: [.1, .1] }, { R: .5, H: 6.6, seed: 25, steps: 5, seg: 11, tip: .06, foot: 1.6, at: [.85, 0, .25], down: true }, { R: .42, H: 4.4, seed: 27, steps: 4, seg: 10, tip: .06, foot: 1.7, at: [-.85, 0, .4], down: true }, { R: .36, H: 3, seed: 29, steps: 3, seg: 9, tip: .07, foot: 1.7, at: [-.3, 0, -.9], down: true }, { R: .3, H: 5.2, seed: 31, steps: 3, seg: 8, tip: .06, foot: 2, at: [.5, 0, -.8], down: true, small: true }, { R: .26, H: 1.9, seed: 33, steps: 2, seg: 8, tip: .08, foot: 1.8, at: [.25, 0, .98], down: true, small: true }], lime(23, { size: 1.6, foot: -99 }), { reach: 2, hang: true }),
  cave_column: column, flow_curtain: drape,
  cave_rock_a: () => boulder([.95, .8, .85], 3, { counts: [340, 120, 40], cell: .07 }),
  cave_rock_b: () => boulder([1.8, 1.5, 1.6], 8, { counts: [620, 200, 60], cell: .12, flats: 13 }),
  cave_rock_c: () => boulder([3.2, 2.7, 2.7], 14, { counts: [1100, 340, 90], cell: .2, flats: 15 })
};
await build(parts);
