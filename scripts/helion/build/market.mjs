// The Hollow: the Shadow Market of Helion, a covered bazaar that drowned in the middle of a day of trade and dried, and
// every lantern and lamp of the city.
//
//   /home/user/helion-tools/build market [name ...]      names may end in *      (rows: public/helion/parts-market.js)
//
// How a lamp is made. Each is made twice from the same numbers: `d`, the dead lamp (bronze, and behind its pierced plates a
// lining of dark glass), and `g`, its light alone (the same lining a few millimetres nearer the bronze, glowing). The plates
// stand in front of both, so what one sees burning is only what the holes let out. At the far level the bronze keeps
// behind the lining, so that the light shows whichever level either of the two is drawn at.
// Every maker takes q, the level of detail: 0 near, 1 middle, 2 far. The same seeds at every level.
// No crosses: bars end on the hoops they meet, frames are trestles and arches, wheels have an odd number of spokes.
import { Shape, box, lathe, tube, sheet, normals, put, face, warp, split, carve, S, rng, noise, fbm, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';
import { THREE } from '../../plain/tools.mjs';

/* ---------------------------------------------------------------- small tools */
const TAU = Math.PI * 2, PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max, min = Math.min;
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub3 = (a, b) => add3(a, b, -1), dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const empty = () => ({ p: [], n: [], uv: [], i: [] });
const lods = make => [0, 1, 2].map(make), by = (q, ...v) => v[min(q, v.length - 1)];
const parts = {};
const two = () => ({ d: new Shape(), g: new Shape() });
// The light of a lamp keeps its glow and gives up its paint: a dark skin, or the lamp beside it would wash the amber out to straw.
const glowing = s => { let top = .33; for (const g of s.groups.values()) for (let k = 3; k < g.c.length; k += 4) top = max(top, g.c[k]); top = min(1, top); for (const g of s.groups.values()) for (let k = 0; k < g.c.length; k++) g.c[k] = k % 4 === 3 ? min(1, g.c[k] / top) : g.c[k] * top; return s; };
const lamp = (name, make, shade = {}) => { parts[name] = () => lods(q => make(q).d.shade({ reach: .4, dark: .32, bias: .004, ...shade })); parts[name + '_lit'] = () => lods(q => glowing(make(q).g)); };
// Another shape's pieces put into this one, for both halves of a lamp.
const joinTwo = (T, o, how) => { T.d.join(o.d, how); T.g.join(o.g, how); };
// How far the wind moves each point of a finished shape: the same for a lamp and for its light, or they would part.
const wave = (s, fn) => { for (const g of s.groups.values()) for (let v = 0; v < g.w.length; v++) g.w[v] = clamp(fn(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2])); return s; };
const bend = (s, fn) => { for (const g of s.groups.values()) for (let k = 0; k < g.p.length; k += 3) { const v = fn(g.p[k], g.p[k + 1], g.p[k + 2]); g.p[k] = v[0]; g.p[k + 1] = v[1]; g.p[k + 2] = v[2]; } return s; };
const turned = m => ({ ...m, i: m.i.map((_, k) => m.i[k - k % 3 + [0, 2, 1][k % 3]]), n: m.n.map(v => -v) });
// The mesh turned right side out: look(centre of a face) -> which way it ought to look.
function facing(m, look) { let s = 0; for (let t = 0; t < m.i.length; t += 3) { const P = k => m.p.slice(m.i[t + k] * 3, m.i[t + k] * 3 + 3), a = P(0); s += dot3(cross3(sub3(P(1), a), sub3(P(2), a)), look(...a)); } return s >= 0 ? m : turned(m); }
const flat = (...pts) => face(empty(), pts);

/* ---------- paint: small brushes that change a colour, put together by hue() ---------- */
const hue = (...b) => { const t = (x, y, z, nx, ny, nz) => { const c = [1, 1, 1]; for (let f of b) { if (f.done) f = f(x, y, z, nx, ny, nz); typeof f === 'function' ? f(c, x, y, z, nx, ny, nz) : (c[0] *= f[0], c[1] *= f[1], c[2] *= f[2]); } return c; }; t.done = true; return t; };
const into = (c, to, k) => { for (let j = 0; j < 3; j++) c[j] += (to[j] - c[j]) * k; };
const grain = (amp = .2, size = .8, seed = 3) => (c, x, y, z) => { const k = 1 + fbm(x / size, y / size, z / size, seed, 3) * amp * 1.6; c[0] *= k; c[1] *= k; c[2] *= k; };
const patch = (col, k, size, seed, from = .05, to = .4) => (c, x, y, z) => into(c, col, k * smooth(from, to, fbm(x / size, y / size, z / size, seed, 3)));
const foot = (h = .4, k = .7, col = [1.9, 1.86, 1.8]) => (c, x, y, z) => into(c, col, k * (1 - smooth(0, h * (1 + .7 * noise(x * 2.3, 0, z * 2.3, 8)), y)));
const dusted = (k = .5, col = [1.9, 1.87, 1.8], from = .4) => (c, x, y, z, nx, ny) => into(c, col, k * smooth(from, .95, ny) * smooth(-.35, .3, fbm(x * 2.1, y * 2.1, z * 2.1, 21, 3)));
const streak = (k = .35, col = [.62, .55, .46]) => (c, x, y, z, nx, ny) => into(c, col, k * (1 - abs(ny)) * smooth(.05, .6, noise(x * 5.1, y * .5, z * 5.1, 31)));

const C = {
  wood: [1.72, 1.6, 1.42], dark: [1.0, .9, .78], linen: [1.62, 1.66, 1.8], ash: [1.2, 1.17, 1.08], madder: [.92, .44, .42], ochre: [1.3, 1.04, .78], indigo: [.52, .62, .72], rope: [1.12, 1.2, 1.55],
  clay: [1.3, .98, .82], pale: [1.55, 1.3, 1.14], salt: [1.12, 1.11, 1.09], marble: [1.02, .99, .93], plaster: [1.02, .98, .9], bone: [1.55, 1.52, 1.42], black: [.13, .12, .11]
};
const T = {
  wood: hue(C.wood, grain(.3, .6), streak(.3, [1.05, .95, .82]), foot(.3, .55, [1.95, 1.9, 1.82]), dusted(.4)),
  dark: hue(C.dark, grain(.35, .5), foot(.3, .5), dusted(.45)),
  clay: hue(C.clay, grain(.25, .3), patch([1.75, 1.66, 1.52], .75, .34, 11, -.05, .4), foot(.22, .7), dusted(.55)),
  rope: hue(C.rope, grain(.3, .2)),
  salt: hue(C.salt, grain(.12, .4)),
  marble: hue(C.marble, grain(.12, .7), streak(.35, [.74, .66, .56]), foot(.45, .55, [1.15, 1.13, 1.1])),
  plaster: hue(C.plaster, grain(.14, .8), streak(.4, [.72, .62, .5]), foot(.35, .5, [1.15, 1.13, 1.1])),
  bronze: hue([1.62, 1.6, 1.55], grain(.3, .16), patch([1.1, .86, .62], .5, .13, 17, .1, .45), dusted(.6, [2, 2, 1.95], .45)),
  bone: hue(C.bone, grain(.2, .25), patch([1.0, .84, .62], .55, .2, 9, .1, .5), dusted(.3)),
  gold: hue([1.1, 1.05, .95], grain(.25, .2), dusted(.3, [1.5, 1.45, 1.3], .6))
};

/* ---------- forms ---------- */
// A squared timber from a to b, w wide (level) and h deep, sagging by `bow`, splintered by `chew`. (from the plain's village)
const SEAMS = [0, .25, .489, .7, .917, 1.128, 1.328, 1.556, 1.772, 2];
function beam(a, b, w, h, { seg = 1, bow = 0, roll = 0, taper = 1, chew = 0, caps = 3, rnd = Math.random, bottom = true } = {}) {
  const m = empty(), d = unit(sub3(b, a)), L = Math.hypot(...sub3(b, a)); let r = unit(cross3(d, abs(d[1]) > .97 ? [0, 0, 1] : [0, 1, 0])), up = cross3(r, d);
  if (roll) { const c = cos(roll), s = sin(roll), q = r; r = add3(mul3(q, c), up, s); up = add3(mul3(up, c), q, -s); }
  const K = [[-1, -1], [1, -1], [1, 1], [-1, 1]], seam = Math.floor(rnd() * 9), u0 = SEAMS[seam] + .015, room = SEAMS[seam + 1] - SEAMS[seam] - .03, v0 = rnd() * 2, ring = [], chop = K.map(() => [rnd() * chew, rnd() * chew]);
  for (let k = 0; k <= seg; k++) { const t = k / seg, s = lerp(1, taper, t), c = add3(add3(a, sub3(b, a), t), up, bow * 4 * t * (1 - t)); ring.push(K.map(([p, q], j) => add3(add3(add3(c, r, p * w / 2 * s), up, q * h / 2 * s), d, k === 0 ? chop[j][0] : k === seg ? -chop[j][1] : 0))); }
  const quad = (q, n, uv) => { const o = m.p.length / 3, f = cross3(sub3(q[1], q[0]), sub3(q[2], q[0])); for (let j = 0; j < 4; j++) { m.p.push(...q[j]); m.n.push(...n); m.uv.push(...uv[j]); } dot3(f, n) > 0 ? m.i.push(o, o + 1, o + 2, o, o + 2, o + 3) : m.i.push(o, o + 2, o + 1, o, o + 3, o + 2); };
  const N = [mul3(up, -1), r, up, mul3(r, -1)], wide = [w, h, w, h];
  for (let j = bottom ? 0 : 1; j < 4; j++) for (let k = 0; k < seg; k++) { const l = (j + 1) % 4, span = wide[j] > .45 ? wide[j] : min(wide[j], room), y0 = v0 + L * k / seg, y1 = v0 + L * (k + 1) / seg; quad([ring[k][j], ring[k][l], ring[k + 1][l], ring[k + 1][j]], N[j], [[u0, y0], [u0 + span, y0], [u0 + span, y1], [u0, y1]]); }
  const end = [[u0, 0], [u0 + w, 0], [u0 + w, h * .3], [u0, h * .3]]; if (caps & 1) quad(ring[0], mul3(d, -1), end); if (caps & 2) quad(ring[seg], d, end);
  return m;
}
// A crooked pole.
function pole(a, b, r0, r1, q, rnd, bow = .03) { const n = by(q, 4, 2, 1), pts = []; for (let k = 0; k <= n; k++) { const t = k / n, e = k && k < n ? bow : 0, p = mix3(a, b, t); pts.push([p[0] + (rnd() - .5) * 2 * e, p[1], p[2] + (rnd() - .5) * 2 * e, lerp(r0, r1, t) * (.94 + rnd() * .12)]); } return tube(pts, by(q, 6, 4, 3), { tile: .5, cap: q < 2 }); }
// A rope hanging from a to b.
const sagging = (a, b, sag, t) => { const p = mix3(a, b, t); return [p[0], p[1] - sag * 4 * t * (1 - t), p[2]]; };
const rope = (a, b, sag, n, r = .012, sides = 3) => tube(Array.from({ length: n + 1 }, (_, k) => [...sagging(a, b, sag, k / n), r]), sides, { tile: .2, cap: false });
// Threads and strips torn loose: leaves seen from both sides.
function tuft(at, dir, n, len, spread, wide, rnd, droop = .3) {
  const m = empty();
  for (let k = 0; k < n; k++) {
    const d = unit(add3(dir, [rnd() - .5, rnd() - .5, rnd() - .5], spread * 2)), l = len * (.5 + rnd() * .7), a = add3(at, [rnd() - .5, rnd() - .5, rnd() - .5], wide * 3), s = unit(cross3(d, [rnd() - .5, rnd(), rnd() - .5])), b = add3(add3(a, d, l), [0, -1, 0], l * droop * rnd());
    const A = add3(a, s, wide), B = add3(a, s, -wide), n0 = unit(cross3(sub3(B, A), sub3(b, A))); for (const g of [1, -1]) { const o = m.p.length / 3; for (const [p, uv] of [[A, [0, 0]], [B, [wide * 2, 0]], [b, [wide, l]]]) { m.p.push(...p); m.n.push(...mul3(n0, g)); m.uv.push(...uv); } g > 0 ? m.i.push(o, o + 1, o + 2) : m.i.push(o, o + 2, o + 1); }
  }
  return m;
}
// A heap or a drift: rings of a mound with a ragged edge, seen from above.
function drift(rx, rz, h, seed, seg = 10, { rough = .3, peak = 1.7, rings = [1, .62, .28] } = {}) {
  const m = empty(), n = rings.length, R = (a, t) => t * (1 + rough * (noise(cos(a) * 1.7, sin(a) * 1.7, t * 2, seed) + (t === 1 && seg > 14 ? .4 * noise(cos(a) * 3.4, sin(a) * 3.4, seed, 7) : 0))); m.p.push(0, h, 0); m.uv.push(0, 0); m.n.push(0, 1, 0);
  for (const t of rings) for (let k = 0; k < seg; k++) { const a = k / seg * TAU, r = R(a, t); m.p.push(cos(a) * r * rx, t === 1 ? 0 : h * Math.pow(1 - t * t, peak) * (1 + rough * noise(cos(a) * 3, t * 5, sin(a) * 3, seed + 3)), sin(a) * r * rz); m.uv.push(cos(a) * r * rx * 1.6, sin(a) * r * rz * 1.6); m.n.push(0, 1, 0); }
  for (let j = 0; j < n; j++) for (let k = 0; k < seg; k++) { const a = 1 + j * seg + k, b = 1 + j * seg + (k + 1) % seg; if (j === n - 1) m.i.push(a, 0, b); else m.i.push(a, a + seg, b, b, a + seg, b + seg); }
  return normals(m, 70);
}
// A small lump of salt; a thorn of salt from a to b.
const lump = (r, rnd, h = .6) => put(lathe([[r, -r * .2 * h], [r * .72, r * h * .8], [0, r * h * 1.1]], 5, { hard: 30 }), { rot: [(rnd() - .5) * .5, rnd() * 6, (rnd() - .5) * .5], scale: [1, 1, .7 + rnd() * .5] });
const thorn = (at, len, r, sides = 4) => tube([[at[0], at[1] + .01, at[2], r], [at[0] + len * .04, at[1] - len * .45, at[2], r * .5], [at[0], at[1] - len, at[2] + len * .03, 0]], sides, { tile: .3, cap: false });

// Salt where the sea lay on things: whatever looks up in the shape so far gets a skin of salt, in patches cut along a noise.
// most: -1 none .. 1 all of it; fine: metres, large faces are cut smaller first; skip: surfaces left bare.
function crust(s, q, { seed = 1, most = .12, size = .3, from = .5, lift = .006, fine = 0, skip = ['salt', 'gold', 'verdigris'] } = {}) {
  if (q === 2) return s; const out = { ...empty(), w: [] };
  for (const [layer, g] of s.groups) {
    if (skip.includes(layer)) continue; const pick = { p: g.p, n: g.n, uv: Array(g.p.length / 3 * 2).fill(0), i: [] };
    for (let t = 0; t < g.i.length; t += 3) { const P = k => g.p.slice(g.i[t + k] * 3, g.i[t + k] * 3 + 3), a = P(0), n = unit(cross3(sub3(P(1), a), sub3(P(2), a))); if (n[1] > from) pick.i.push(g.i[t], g.i[t + 1], g.i[t + 2]); }
    if (!pick.i.length) continue; const m = fine && !q ? split({ ...pick, p: pick.p.slice(), n: pick.n.slice() }, fine) : pick;
    for (let t = 0; t < m.i.length; t += 3) {
      const V = [0, 1, 2].map(k => { const v = m.i[t + k], a = m.p.slice(v * 3, v * 3 + 3); return { a, n: m.n.slice(v * 3, v * 3 + 3), f: most + fbm(a[0] / size, a[1] / size, a[2] / size, seed + 40, 3), w: v < g.w.length ? g.w[v] : 0 }; }), poly = [];
      for (let k = 0; k < 3; k++) { const a = V[k], b = V[(k + 1) % 3]; if (a.f > 0) poly.push(a); if (a.f > 0 !== b.f > 0) { const e = a.f / (a.f - b.f); poly.push({ a: mix3(a.a, b.a, e), n: mix3(a.n, b.n, e), f: 0, w: lerp(a.w, b.w, e) }); } }
      if (poly.length < 3) continue; const o = out.p.length / 3; for (const v of poly) { const l = v.f === 0 ? .001 : lift, n = unit(v.n), r = add3(v.a, n, l); out.p.push(...r); out.n.push(...n); out.uv.push(r[0] * 3.1, r[2] * 3.1); out.w.push(v.w); } for (let k = 2; k < poly.length; k++) out.i.push(o, o + k - 1, o + k);
    }
  }
  if (out.i.length) s.add(out, 'salt', { tint: C.salt }); return s;
}

/* ---------- torn cloth ---------- */
// A cloth W x H metres over a grid nu x nv, cut along field(u, v) = 0 (metres; what is below 0 stays): map(u, v) -> [x, y, z].
// Gives one side; where the cut runs: cut [[u, v]].
function torn(map, W, H, nu, nv, field = null, crook = .4) {
  const pts = [], polys = [], id = new Map(), F = new Map(), cut = [], val = (i, j) => { const k = i * 512 + j; let v = F.get(k); if (v === undefined) F.set(k, v = field ? field(i / nu, j / nv) : -1); return v; };
  const at = (key, u, v, c) => { let k = id.get(key); if (k === undefined) { id.set(key, k = pts.length); pts.push([u, v]); if (c) cut.push([u, v]); } return k; };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], f = c.map(q => val(...q)), poly = [];
    for (let k = 0; k < 4; k++) {
      const a = c[k], n = (k + 1) % 4, b = c[n]; if (f[k] < 0) poly.push(at(a.join(), a[0] / nu, a[1] / nv));
      if (f[k] < 0 !== f[n] < 0) { const [p, q, fp, fq] = a[0] + a[1] < b[0] + b[1] ? [a, b, f[k], f[n]] : [b, a, f[n], f[k]], t = clamp(fp / (fp - fq) + crook * noise(p[0] * 7.7, p[1] * 7.7, 3, 61) * .8, .05, .95); poly.push(at(p.join() + '>' + q.join(), lerp(p[0], q[0], t) / nu, lerp(p[1], q[1], t) / nv, true)); }
    }
    if (poly.length > 2) polys.push(poly);
  }
  const m = empty(); for (const [u, v] of pts) { m.p.push(...map(u, v)); m.n.push(0, 1, 0); m.uv.push(u * W, v * H); } for (const p of polys) for (let k = 2; k < p.length; k++) m.i.push(p[0], p[k - 1], p[k]);
  const out = m.i.length ? normals(m, 85) : m; out.cut = cut; return out;
}
// Both sides of a cloth: `top` looks along `look`, the other side is a little darker.
function cloth(s, m, tint, { look = () => [0, 1, 0], under = .72, layer = 'cloth', sway = 0 } = {}) { m = facing(m, look); s.add(m, layer, { tint, sway }); s.add(turned(m), layer, { tint: (...a) => mul3(tint(...a), under), sway }); return m; }
// A length of cloth thrown over a rail at y (along x from x0 to x1), its two ends hanging `a` in front and `b` behind, folded.
function thrown(s, q, { x0, x1, y, z = 0, a, b, seed = 1, tint, deep = .05, folds = 2.5, hem = .12, sway = .25, r = .03 }) {
  const W = x1 - x0, H = a + b, nu = by(q, 9, 4, 1), nv = by(q, 9, 5, 2), at = a / H;
  const map = (u, v) => { const l = (v - at) * H, h = max(0, abs(l) - r), side = Math.sign(l) || 1, f = smooth(0, .5, h), w = sin(u * folds * TAU + seed) * deep + noise(u * 5, seed, h, seed) * deep * .8; return [x0 + W * lerp(u, .5 + (u - .5) * .9, f) + noise(h * 2, u * 2, seed, seed) * .04 * f, y + r - h - (abs(l) < r ? 0 : 0), z - side * (min(abs(l), r) + (w * f + .02 * f) * (q === 2 ? 0 : 1))]; };
  return cloth(s, torn(map, W, H, nu, nv, q === 2 ? null : (u, v) => { const e = min(v, 1 - v) * H; return hem * (.3 + 1.1 * fbm(u * 3.1, v * 2, seed, seed + 4, 2)) - e; }), tint, { look: (x, yy, zz) => [0, .3, zz - z], under: .6, sway: (x, yy) => sway * smooth(0, 1, y - yy) });
}

/* ---------------------------------------------------------------- lanterns
   The amber: deep and warm. h: how hot, 0 the far corner of a pane, 1 behind which the flame stands. */
const amber = h => mix3([1.3, .13, .008], [2, .42, .032], clamp(h)), heat = h => lerp(.07, .31, clamp(h));
const GLASS = hue([.17, .15, .13], grain(.4, .08), (c, x, y, z) => into(c, [.62, .6, .55], .7 * smooth(.1, .5, fbm(x * 13, y * 9, z * 13, 5, 2))));
// The light of a mesh: hottest near the flame at `f`, cooling over `reach` metres.
const lit = (g, m, f, reach, o = {}) => { const h = (x, y, z) => 1 - Math.hypot((x - f[0]) * .6, y - f[1], (z - f[2]) * .6) / reach; g.add(m, 'bone', { ...o, tint: (x, y, z) => amber(h(x, y, z)), glow: (x, y, z) => heat(h(x, y, z)) * (o.dim || 1) }); };
const HOLE = [[.14, .07], [.86, .07], [.86, .56], [.74, .78], [.5, .95], [.26, .78], [.14, .56]];           // the window of a plate: a pointed arch
const WINDOW = THREE.ShapeUtils.triangulateShape([[0, 0], [1, 0], [1, 1], [0, 1]].map(p => new THREE.Vector2(...p)), [HOLE.slice().reverse().map(p => new THREE.Vector2(...p))]);
const EDGE = [[0, 0], [1, 0], [1, 1], [0, 1], ...HOLE.slice().reverse()];
// The body of a lantern: n plates with a pointed window each, in it a half sun and its rays, from radius r0 at y0 up to r1
// at y1. dead / live: how far behind the plates the dark glass and the glowing one stand.
function cage(L, q, { n = 6, r0, y0, r1, y1, dead = .011, live = .006, rays = 3, glow = 1, rim = q === 0 }) {
  const f = [0, lerp(y0, y1, .4), 0], P = (k, r, y) => [sin(k / n * TAU) * r, y, cos(k / n * TAU) * r];
  for (let k = 0; k < n; k++) {
    const A = P(k, r0, y0), B = P(k + 1, r0, y0), D = P(k + 1, r1, y1), E = P(k, r1, y1), N = unit(cross3(sub3(B, A), sub3(E, A)));
    const at = (u, v, d = 0) => add3(mix3(mix3(A, B, u), mix3(E, D, u), v), N, -d), pane = (d, nu, nv) => { const m = empty(), g = d / r0 * .9; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const U = t => lerp(-g * 0, 1, t), c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => at(U(a / nu), b / nv, d)); face(m, c); } return m; };
    L.d.add(pane(dead, 1, 1), q === 2 ? 'verdigris' : 'bone', { tint: q === 2 ? hue([.42, .4, .36], grain(.3, .1)) : GLASS });
    lit(L.g, pane(live, by(q, 2, 1, 1), by(q, 4, 2, 1)), f, (y1 - y0) * .85, { dim: glow * by(q, 1, 1, .7) });
    if (q === 2) continue;
    const m = empty(); if (q === 0 || n > 4) for (const t of WINDOW) face(m, t.map(j => at(...EDGE[j]))); L.d.add(m, 'verdigris', { tint: T.bronze });
    if (rim) { const e = empty(); HOLE.forEach((p, j) => { const o = HOLE[(j + 1) % 7]; face(e, [at(...p), at(...p, live * .8), at(...o, live * .8), at(...o)]); }); L.d.add(turned(turned(e)), 'verdigris', { tint: hue([.55, .5, .44]) }); }
    if (!rays || q) continue;
    const sun = empty(), h = live * .45, c = [.5, .07]; face(sun, [at(.33, .07, h), at(.67, .07, h), at(.62, .2, h), at(.5, .26, h), at(.38, .2, h)]);
    for (const [u, v] of rays > 1 ? [[.2, .67], [.5, .95], [.8, .67]] : [[.5, .95]]) { const d = unit([v - c[1], -(u - c[0]), 0]), w = .032; face(sun, [at(c[0] + d[0] * w, c[1] + d[1] * w, h), at(u + d[0] * w * .6, v + d[1] * w * .6, h), at(u - d[0] * w * .6, v - d[1] * w * .6, h), at(c[0] - d[0] * w, c[1] - d[1] * w, h)].reverse()); }
    L.d.add(facing(sun, () => N), 'verdigris', { tint: T.bronze });
  }
}
// Little pierced drops in a curved skin: dark in the dead lamp, a grain higher and glowing in its light.
function dots(L, list, f, reach) { for (const [p, n, w, h] of list) { const N = unit(n), side = unit(cross3([0, 1, 0], N)), up = cross3(N, side), d = l => flat(add3(add3(p, N, l), up, -h), add3(add3(p, N, l), side, w), add3(add3(p, N, l), up, h * 1.3), add3(add3(p, N, l), side, -w)); L.d.add(d(.0012), 'bone', { tint: C.black }); lit(L.g, d(.0035), f, reach); } }
// A ring of small leaves standing on a cornice.
function leaves(s, n, r, y, h, out = .25, wide = .8) { const m = empty(); for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, w = (b - a) * wide / 2, c = (a + b) / 2, P = (t, R, Y) => [sin(t) * R, Y, cos(t) * R], q = [P(c - w, r, y), P(c + w, r, y), P(c, r + h * out, y + h)]; face(m, q); face(m, q.slice().reverse()); } s.add(m, 'verdigris', { tint: T.bronze }); }
const bronze = (s, prof, n, o = {}) => s.add(lathe(prof, n, { tile: .3, ...o }), 'verdigris', { tint: o.tint || T.bronze });
const hoop = (r, w, y, n, sides = 3, tilt = 0) => tube(Array.from({ length: n + 1 }, (_, k) => { const a = k / n * TAU; return [sin(a) * r, y - cos(a) * r, sin(a) * r * tilt, w]; }), sides, { cap: false });

// The six-sided lantern, hung from (0, 0, 0): k its scale (1: 45 cm).
function hexLantern(q, { k = 1, hook = true, thorns = true } = {}) {
  const L = two(), n = by(q, 12, 6, 6), P = l => l.map(([r, y]) => [r * k, y * k]), R = .118, r = .094, f = [0, -.285 * k, 0];
  if (hook) { if (q < 2) L.d.add(hoop(.024 * k, .0055 * k, -.028 * k, by(q, 8, 4)), 'verdigris', { tint: T.bronze }); else L.d.add(tube([[0, -.09 * k, 0, .012 * k], [0, 0, 0, .012 * k]], 3, { cap: false }), 'verdigris', { tint: T.bronze }); }
  if (q === 0) bronze(L.d, P([[.016, -.092], [.007, -.082], [.02, -.074], [.02, -.064], [.006, -.052], [0, -.05]]), 6);
  bronze(L.d, P(by(q, [[R * .9, -.183], [R * 1.3, -.174], [R * 1.3, -.163], [R * .98, -.154], [R * .97, -.138], [R * .72, -.116], [R * .34, -.101], [.012, -.09]], [[R * .9, -.183], [R * 1.3, -.168], [R * .95, -.145], [R * .6, -.11], [0, -.085]], [[R * .9, -.183], [R * 1.25, -.17], [0, -.08]])), n, { hard: 50 });
  cage(L, q, { r0: r * k, y0: -.362 * k, r1: R * k, y1: -.18 * k, dead: .011 * k, live: .0055 * k });
  bronze(L.d, P(by(q, [[0, -.45], [.012, -.44], [.014, -.43], [.006, -.421], [.03, -.411], [r * .82, -.394], [r * 1.2, -.378], [r * 1.2, -.367], [r * .96, -.36]], [[0, -.45], [.02, -.415], [r * .82, -.394], [r * 1.2, -.372], [r * .96, -.36]], [[0, -.44], [r * 1.15, -.372], [r * .9, -.36]])), 6, { hard: 30 });
  if (q === 0) {
    leaves(L.d, 12, R * 1.28 * k, -.164 * k, .026 * k);
    dots(L, Array.from({ length: 6 }, (_, j) => { const a = (j + .5) / 6 * TAU, s = sin(a), c = cos(a); return [[s * R * .84 * k, -.127 * k, c * R * .84 * k], [s, 1.1, c], .008 * k, .012 * k]; }), f, .32 * k);
    dots(L, Array.from({ length: 6 }, (_, j) => { const a = (j + .5) / 6 * TAU, s = sin(a), c = cos(a); return [[s * r * .56 * k, -.4025 * k, c * r * .56 * k], [s * .28, -1, c * .28], .009 * k, .011 * k]; }), f, .28 * k);
    if (thorns) for (const [a, l] of [[.4, .05], [2.3, .035], [4.4, .06]]) L.d.add(thorn([sin(a) * r * 1.12 * k, -.372 * k, cos(a) * r * 1.12 * k], l * k, .007 * k, 3), 'salt', { tint: C.salt });
  }
  return L;
}
lamp('lantern_a', q => { const L = hexLantern(q); for (const s of [L.d, L.g]) wave(s, (x, y) => .3 * -y); return L; }, { ground: false });

// The great globe: skin pierced in a net of drops, three chains to a crown, a gallery of leaves, a fringe of drops. 80 cm.
const GLOBE = [[.088, -.655], [.15, -.622], [.208, -.565], [.238, -.49], [.236, -.41], [.2, -.335], [.142, -.283]];
const along = (prof, t) => { t = clamp(t) * (prof.length - 1); const k = min(prof.length - 2, Math.floor(t)), a = prof[max(0, k - 1)], b = prof[k], c = prof[k + 1], d = prof[min(prof.length - 1, k + 2)], f = t - k; return [0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f)); };
// A turned skin cut into a net of lozenges with a drop-shaped hole in each. cols round it, rows up it (even).
function pierced(prof, cols, rows, hole = .6) {
  const m = empty(), P = (a, t) => { const [r, y] = along(prof, t), w = a / cols * TAU; return [sin(w) * r, y, cos(w) * r]; }, at = (a, t) => P(a, t / rows), tri = (...l) => face(m, l);
  for (let j = 0; j <= rows; j++) for (let i = 0; i < cols; i++) {
    const a = i + (j & 1) / 2, c = a + .5, K = [[a, j], [c, j - 1], [a + 1, j], [c, j + 1]];
    if (j === 0) { tri(at(...K[0]), at(...K[2]), at(...K[3])); continue; } if (j === rows) { tri(at(...K[0]), at(...K[1]), at(...K[2])); continue; }
    const H = K.map(([u, v], n) => [lerp(c, u, hole), lerp(j, v, hole * (n === 3 ? 1.06 : .86))]);
    for (let n = 0; n < 4; n++) { const o = (n + 1) % 4; tri(at(...K[n]), at(...K[o]), at(...H[o])); tri(at(...K[n]), at(...H[o]), at(...H[n])); }
  }
  return normals(m, 55);
}
const inside = (prof, d, n) => Array.from({ length: n + 1 }, (_, k) => { const [r, y] = along(prof, k / n); return [r - d, y]; });
function globeLantern(q) {
  const L = two(), f = [0, -.47, 0], n = by(q, 12, 8, 6);
  if (q < 2) L.d.add(hoop(.03, .0065, -.034, by(q, 10, 5)), 'verdigris', { tint: T.bronze });
  bronze(L.d, by(q, [[.0, -.118], [.05, -.112], [.056, -.1], [.03, -.088], [.012, -.075], [.018, -.066], [0, -.06]], [[0, -.118], [.055, -.106], [.012, -.075], [0, -.06]], [[0, -.12], [.05, -.1], [.01, 0]]), by(q, 8, 5, 3));
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * TAU + .3, A = [sin(a) * .046, -.108, cos(a) * .046], B = [sin(a) * .178, -.262, cos(a) * .178];
    if (q) { L.d.add(tube([[...A, .006], [...B, .006]], 3, { cap: false }), 'verdigris', { tint: T.bronze }); continue; }
    for (let j = 0; j < 5; j++) { const p = mix3(A, B, (j + .02) / 5), o = mix3(A, B, (j + .98) / 5), g = j & 1 ? 1 : -1, w = [cos(a) * .006 * g, 0, -sin(a) * .006 * g]; L.d.add(tube([[...p, .0032], [...add3(mix3(p, o, .5), w), .0085], [...o, .0032]], 3, { cap: false }), 'verdigris', { tint: T.bronze }); }
  }
  // the gallery round its shoulder, the skin, the foot
  bronze(L.d, by(q, [[.13, -.292], [.155, -.288], [.192, -.272], [.196, -.258], [.176, -.252], [.15, -.258], [.142, -.283]], [[.14, -.29], [.195, -.265], [.14, -.262]], [[.14, -.29], [.19, -.262], [.12, -.258]]), n, { hard: 40 });
  { const lid = lathe([[.146, -.258], [.1, -.236], [.055, -.226], [.05, -.2], [0, -.19]].slice(0, by(q, 5, 3, 3)).concat(q ? [[0, -.215]] : []), by(q, 10, 6, 4)); L.d.add(lid, 'verdigris', { tint: hue([.8, .76, .7], T.bronze) }); }
  if (q < 2) { leaves(L.d, by(q, 14, 8), .186, -.257, .036, .3); L.d.add(pierced(GLOBE, by(q, 13, 7), by(q, 6, 4), by(q, .6, .6)), 'verdigris', { tint: T.bronze }); }
  L.d.add(lathe(inside(GLOBE, .017, by(q, 6, 4, 3)), by(q, 11, 7, 6), { hard: 80 }), q === 2 ? 'verdigris' : 'bone', { tint: q === 2 ? hue([.45, .42, .38]) : GLASS });
  lit(L.g, lathe(inside(GLOBE, .011, by(q, 8, 5, 3)), by(q, 11, 7, 6), { hard: 80 }), f, .27, { dim: by(q, 1, 1, .75) });
  bronze(L.d, by(q, [[0, -.8], [.012, -.788], [.018, -.772], [.008, -.755], [.03, -.742], [.036, -.724], [.014, -.706], [.05, -.69], [.098, -.668], [.104, -.656], [.09, -.648]], [[0, -.8], [.03, -.735], [.014, -.706], [.1, -.66], [.09, -.648]], [[0, -.78], [.095, -.655]]), by(q, 8, 5, 4));
  if (!q) for (let k = 0; k < 7; k++) { const a = (k + .5) / 7 * TAU, x = sin(a) * .1, z = cos(a) * .1; if (k === 4) continue; L.d.add(tube([[x, -.662, z, .002], [x, -.695, z, .002]], 3, { cap: false }), 'verdigris', { tint: T.bronze }); L.d.add(lathe([[0, -.738], [.0095, -.724], [.0065, -.708], [.001, -.694]], 4), 'verdigris', { at: [x, 0, z], tint: T.gold }); }
  // a stud on every knot of the net: what is left of its gold
  if (!q) { const m = empty(); for (let j = 1; j < 6; j++) for (let i = 0; i < 13; i++) { if (noise(i * 3.1, j * 2.7, 1, 5) > .55) continue; const t = (i + (j & 1) / 2) / 13 * TAU, [r, y] = along(GLOBE, j / 6), N = [sin(t), 0, cos(t)], U = [cos(t), 0, -sin(t)], c = [N[0] * r, y, N[2] * r], w = .0115, top = add3(c, N, .009), k = [add3(c, U, -w), [c[0], c[1] - w, c[2]], add3(c, U, w), [c[0], c[1] + w, c[2]]]; for (let e = 0; e < 4; e++) face(m, [k[e], k[(e + 1) % 4], top]); } L.d.add(m, 'gold', { tint: T.gold }); }
  if (!q) for (const [a, l] of [[1.1, .07], [3.0, .05], [5.2, .08]]) L.d.add(thorn([sin(a) * .15, -.622, cos(a) * .15], l, .011, 4), 'salt', { tint: C.salt });
  return L;
}
lamp('lantern_b', q => { const L = globeLantern(q); for (const s of [L.d, L.g]) wave(s, (x, y) => .25 * -y); return L; }, { ground: false });

// A white post of the streets: a stepped foot, an eight-sided shaft with a sun cut into it, a bronze lantern on a lotus.
lamp('lantern_post', q => {
  const L = two(), s = L.d, rnd = rng(3), k = 1.62, up = 2.66, chip = m => q ? m : warp(split(m, .22), (x, y, z) => { const a = .012 * fbm(x * 7, y * 4, z * 7, 6, 3), h = smooth(.45, .75, noise(x * 5 + 2, y * 3.1, z * 5, 12)) * .03 * smooth(.09, .15, Math.hypot(x, z)); return [x * (1 + a - h * 1.6), y, z * (1 + a - h * 1.6)]; }, 35);
  s.add(chip(box(.62, .15, .62, by(q, .018, 0))), 'marble', { tint: T.marble }); s.add(chip(box(.46, .34, .46, by(q, .016, 0))), 'marble', { at: [0, .14, 0], tint: T.marble });
  const col = by(q, [[.205, .47], [.205, .52], [.18, .55], [.167, .6], [.158, 1.0], [.148, 1.6], [.136, 2.2], [.13, 2.3], [.15, 2.32], [.15, 2.36], [.128, 2.38], [.135, 2.43], [.19, 2.55], [.235, 2.6], [.235, 2.66], [0, 2.67]], [[.2, .47], [.165, .58], [.13, 2.34], [.135, 2.42], [.235, 2.6], [.235, 2.66], [0, 2.67]], [[.17, .47], [.13, 2.4], [.23, 2.6], [0, 2.67]]);
  const n = by(q, 8, 8, 4); s.add(lathe(col, n, { hard: 28, from: PI / n }), 'marble', { tint: hue(T.marble, (c, x, y, z) => { const a = Math.atan2(x, z) / TAU * 8; into(c, [.7, .64, .56], .35 * smooth(.35, .5, abs(a - Math.round(a))) * smooth(.4, .6, y)); }) });
  // a half sun on each side of its foot, some gold still in it
  if (q < 2) for (let f = 0; f < 4; f++) { const m = empty(), N = by(q, 9, 5), P = (a, r, z) => [cos(a) * r, .2 + sin(a) * r, .23 + z]; for (let j = 0; j < N; j++) { const a = j / N * PI, b = (j + 1) / N * PI, c = (a + b) / 2, w = (b - a) * .33; if (!q || j & 1 || true) face(m, [P(0, 0, .014), P(a, .062, .009), P(b, .062, .009)]); if (!q) face(m, [P(c - w, .076, .006), P(c, j % 2 ? .165 : .2, .0025), P(c + w, .076, .006)]); if (!q) { const e = empty(); face(e, [P(c - w * 1.3, .072, .0012), P(c, j % 2 ? .178 : .213, .001), P(c + w * 1.3, .072, .0012)].map(p => p)); s.add(facing(e, () => [0, 0, 1]), 'marble', { rot: [0, f * PI / 2, 0], tint: [.42, .36, .3] }); } } s.add(facing(m, () => [0, 0, 1]), 'gold', { rot: [0, f * PI / 2, 0], tint: T.gold }); }
  // the lantern, a finial that is a small sun
  const b = P => P.map(([r, y]) => [r * k, up + y * k]); cage(L, q, { r0: .128 * k, y0: up + .05 * k, r1: .148 * k, y1: up + .262 * k, dead: .012 * k, live: .006 * k });
  bronze(s, b(by(q, [[.09, 0], [.1, .012], [.15, .026], [.15, .04], [.126, .05]], [[.09, 0], [.15, .03], [.126, .05]], [[.1, 0], [.15, .045], [.12, .05]])), 6, { hard: 30 });
  bronze(s, b(by(q, [[.13, .258], [.186, .268], [.188, .28], [.15, .29], [.146, .305], [.112, .335], [.056, .356], [.03, .372], [.012, .386], [.02, .394], [.014, .404], [0, .406]], [[.13, .258], [.187, .274], [.146, .3], [.06, .354], [0, .404]], [[.13, .258], [.185, .27], [0, .4]])), by(q, 12, 6, 6), { hard: 45 });
  if (!q) { leaves(s, 12, .184 * k, up + .279 * k, .03 * k); dots(L, Array.from({ length: 6 }, (_, j) => { const a = (j + .5) / 6 * TAU; return [[sin(a) * .131 * k, up + .319 * k, cos(a) * .131 * k], [sin(a), 1.1, cos(a)], .011 * k, .015 * k]; }), [0, up + .14 * k, 0], .32 * k); }
  { const y = up + .43 * k, r = .026 * k, m = empty(), P = (a, d, z) => [sin(a) * d, y + cos(a) * d, z]; for (const f of [1, -1]) for (let j = 0; j < by(q, 9, 5, 0); j++) { const N = by(q, 9, 5), a = -j / N * TAU, c = -(j + 1) / N * TAU, h = (a + c) / 2, t = [[0, y, f * .012], P(a, r, 0), P(c, r, 0)], v = [P(a, r, 0), P(h, r * (j % 2 ? 1.7 : 2.1), 0), P(c, r, 0)]; face(m, f > 0 ? t : t.reverse()); if (!q) face(m, f > 0 ? v : v.reverse()); } if (m.i.length) s.add(m, 'gold', { tint: T.gold }); }
  s.add(drift(.44, .42, .13, 5, by(q, 11, 7, 5), { rings: by(q, [1, .62, .28], [1, .5], [1]) }), 'salt', { tint: T.salt });
  if (!q) for (let j = 0; j < 7; j++) { const a = rnd() * TAU; s.add(lump(.03 + rnd() * .05, rnd), 'salt', { at: [cos(a) * (.3 + rnd() * .16), .01, sin(a) * (.3 + rnd() * .16)], tint: C.salt }); }
  return L;
}, { reach: .9 });

// On a wall (the wall's face is z = 0): a sun of bronze, and out of it an arm that carries the six-sided lantern at z = .5.
lamp('lantern_wall', q => {
  const L = two(), s = L.d, y = -.2, m = empty(), n = by(q, 11, 7, 5), P = (a, r, z) => [sin(a) * r, y + cos(a) * r, z];
  for (let j = 0; j < n; j++) { const a = -j / n * TAU, b = -(j + 1) / n * TAU, c = (a + b) / 2; face(m, [[0, y, .045], P(a, .085, .022), P(b, .085, .022)]); face(m, [P(b, .085, .022), P(a, .085, .022), P(a, .095, 0), P(b, .095, 0)]); if (q < 2) { const R = j % 2 ? .15 : .19; face(m, [P(a - .07, .088, .012), P(c, R, .006), P(b + .07, .088, .012)]); } }
  s.add(normals(facing(m, () => [0, 0, 1]), 35), 'verdigris', { tint: T.bronze });
  const arm = [[0, -.2, .03, .017], [0, -.215, .12, .015], [0, -.17, .24, .014], [0, -.07, .35, .013], [0, -.02, .45, .012], [0, -.045, .53, .011], [0, -.095, .535, .009], [0, -.1, .495, .007]], use = by(q, arm, [arm[0], arm[2], arm[4], arm[6]], [arm[0], arm[4]]);
  s.add(tube(use, by(q, 6, 4, 3), { cap: false }), 'verdigris', { tint: T.bronze });
  if (q < 2) s.add(tube(by(q, [[0, -.3, .02, .011], [0, -.32, .1, .01], [0, -.25, .2, .009], [0, -.17, .22, .008], [0, -.15, .17, .007], [0, -.185, .145, .006]], [[0, -.3, .02, .01], [0, -.25, .2, .009], [0, -.16, .2, .008]]), by(q, 5, 3), { cap: false }), 'verdigris', { tint: T.bronze });
  joinTwo(L, hexLantern(q, { k: .92 }), { at: [0, -.085, .515], rot: [0, .2, 0] });
  for (const g of [L.d, L.g]) wave(g, (x, yy, z) => z > .36 && yy < -.12 ? .22 * (-yy - .1) : 0); return L;
}, { ground: false });

// The small lanterns of the strings and the lantern seller: three kinds, about a hand high; hung from (0, 0, 0).
function little(q, kind, k = 1) {
  const L = two(), f = [0, -.17 * k, 0], P = l => l.map(([r, y]) => [r * k, y * k]);
  if (q === 2) { const b = P([[0, -.29], [.07, -.2], [.066, -.13], [0, -.06]]), n = 4; L.d.add(lathe(b, n), 'verdigris', { tint: [.8, .78, .72] }); lit(L.g, lathe([[b[1][0] * .5, -.245 * k], [b[1][0] + .008, b[1][1]], [b[2][0] + .008, b[2][1]]], n), f, .17 * k, { dim: .7 }); return L; }
  L.d.add(tube([[0, 0, 0, .0045 * k], [0, -.065 * k, 0, .0045 * k]], 3, { cap: false }), 'verdigris', { tint: T.bronze });
  if (kind === 0) {          // six windows under a cap
    bronze(L.d, P(by(q, [[.066, -.112], [.094, -.104], [.06, -.084], [.018, -.068], [0, -.055]], [[.066, -.112], [.092, -.1], [0, -.06]])), 6, { hard: 45 }); cage(L, q ? 2 : 0, { r0: .058 * k, y0: -.23 * k, r1: .07 * k, y1: -.11 * k, dead: .012 * k, live: .006 * k, rays: 0, rim: false });
    bronze(L.d, P(by(q, [[0, -.286], [.012, -.27], [.03, -.256], [.074, -.238], [.058, -.228]], [[0, -.28], [.072, -.238], [.056, -.228]])), by(q, 6, 6, 4), { hard: 30 });
  } else {                   // a pierced egg; a long drop
    const prof = kind === 1 ? [[.03, -.262], [.075, -.235], [.096, -.185], [.082, -.132], [.045, -.1]] : [[.02, -.33], [.05, -.275], [.072, -.2], [.066, -.14], [.034, -.1]], n = by(q, 7, 6, 5); prof.forEach(v => { v[0] *= k; v[1] *= k; });
    if (q < 1) L.d.add(pierced(prof, 7, kind === 1 ? 3 : 4, .6), 'verdigris', { tint: T.bronze }); L.d.add(lathe(inside(prof, .013, by(q, 3, 2)), n, { hard: 80 }), q ? 'verdigris' : 'bone', { tint: q ? hue([.6, .56, .5]) : GLASS });
    lit(L.g, lathe(inside(prof, .006, by(q, 4, 2)), n, { hard: 80 }), [0, prof[2][1], 0], .15 * k, { dim: q ? .6 : 1 });
    bronze(L.d, P([[.045, -.104], [.052, -.094], [.015, -.074], [0, -.055]].slice(0, by(q, 4, 4))), by(q, 7, 4), { hard: 40 }); bronze(L.d, [[0, prof[0][1] - .034], [.012, prof[0][1] - .018], [prof[0][0] + .004, prof[0][1] + .004]], by(q, 6, 4));
  }
  return L;
}
// A rope between two houses, 2 x half metres apart, hung (from its two ends' height) with n small lanterns.
const string = (half, sag, n, seed) => q => {
  const L = two(), rnd = rng(seed), a = [-half, 0, 0], b = [half, 0, 0], N = by(q, half * 5, half * 2, 6); L.d.add(rope(a, b, sag, N, .013, by(q, 4, 3)), 'straw', { tint: T.rope });
  if (!q) L.d.add(rope([-half, .0, .01], [half, 0, -.01], sag + .02, N, .008, 3), 'straw', { tint: hue(T.rope, [.7, .66, .6]) });
  for (let k = 0; k < n; k++) {
    const t = (k + .5) / n + (rnd() - .5) * .22 / n, p = sagging(a, b, sag, t), kind = [0, 1, 2, 1, 0, 2, 0][k % 7], drop = .06 + rnd() * .3, tilt = (rnd() - .5) * .22, turn = rnd() * 6, kk = 1.1 + rnd() * .35;
    L.d.add(tube([[...p, .005], [p[0], p[1] - drop, p[2], .005]], 3, { cap: false }), 'straw', { tint: T.rope });
    const o = little(q, kind, kk); joinTwo(L, o, { at: [p[0], p[1] - drop, p[2]], rot: [tilt * .5, turn, tilt] });
  }
  // a few rags and thorns of salt between them
  if (q < 2) for (let k = 0; k < by(q, n * 2, 3); k++) { const p = sagging(a, b, sag, .04 + rnd() * .92); L.d.add(tuft(p, [0, -1, 0], 1, .3, .12, .03, rnd), 'cloth', { tint: hue(rnd() < .3 ? C.madder : C.linen, grain(.3, .3)) }); if (!q && k % 2) L.d.add(thorn(sagging(a, b, sag, rnd()), .05 + rnd() * .06, .01, 3), 'salt', { tint: C.salt }); }
  for (const s of [L.d, L.g]) wave(s, (x, y) => { const t = clamp(.5 + x / half / 2), r = sagging(a, b, sag, t)[1]; return .55 * 4 * t * (1 - t) + .35 * max(0, r - y); }); return L;
};
lamp('lantern_string_6', string(3, .42, 5, 21), { ground: false }); lamp('lantern_string_9', string(4.5, .62, 7, 33), { ground: false });

// A bronze bowl on three legs, 1.2 m high: coals under ash, or embers with a low fire over them.
const flame = (h, r, seg = 5) => lathe(seg > 4 ? [[r * .5, 0], [r, h * .2], [r * .72, h * .5], [r * .28, h * .8], [0, h]] : [[r * .5, 0], [r, h * .25], [r * .5, h * .62], [0, h]].slice(seg === 3 ? 1 : 0), seg, { hard: 80 });
lamp('brazier', q => {
  const L = two(), s = L.d, rnd = rng(8), n = by(q, 18, 10, 7), g = L.g;
  bronze(s, by(q, [[0, .8], [.1, .805], [.22, .84], [.34, .92], [.41, 1.03], [.425, 1.08], [.47, 1.1], [.475, 1.13], [.44, 1.145], [.4, 1.135], [.385, 1.06], [.3, .98]], [[0, .8], [.22, .84], [.4, 1.02], [.475, 1.12], [.39, 1.13], [.33, 1.0]], [[0, .8], [.4, 1.0], [.475, 1.13], [.3, 1.04]]), n, { hard: 35 });
  // rays round its rim, a belt of small suns
  if (q < 2) { const m = empty(), N = by(q, 16, 9); for (let k = 0; k < N; k++) { if (k === 5 && !q) continue; const a = k / N * TAU, w = .1, P = (t, r, y) => [sin(t) * r, y, cos(t) * r], f = [P(a - w, .468, 1.125), P(a + w, .468, 1.125), P(a, .52, 1.215 - (k & 1) * .03)]; face(m, f); face(m, f.slice().reverse()); } s.add(m, 'verdigris', { tint: T.bronze }); }
  if (!q) for (let k = 0; k < 9; k++) { const a = (k + .5) / 9 * TAU, R = .392; s.add(lathe([[.036, -.004], [.034, .006], [.016, .012], [0, .02]], 7, { hard: 30 }), k % 4 === 1 ? 'verdigris' : 'gold', { rot: [PI / 2 + .55, a, 0], at: [sin(a) * R, .985, cos(a) * R], tint: k % 4 === 1 ? T.bronze : T.gold }); }
  // legs like an animal's, a hoop that binds them
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + .5, P = (r, y, w) => [sin(a) * r, y, cos(a) * r, w], l = [P(.33, .93, .035), P(.4, .8, .036), P(.33, .52, .024), P(.29, .3, .02), P(.33, .12, .022), P(.41, .04, .034), P(.47, .025, .024)]; s.add(tube(by(q, l, [l[0], l[1], l[3], l[5]], [l[0], l[5]]), by(q, 6, 4, 3), { cap: q === 0 }), 'verdigris', { tint: T.bronze }); }
  if (q < 2) s.add(tube(Array.from({ length: by(q, 15, 6) + 1 }, (_, k) => { const a = k / by(q, 15, 6) * TAU; return [sin(a) * .295, .34, cos(a) * .295, .013]; }), by(q, 4, 3), { cap: false }), 'verdigris', { tint: T.bronze });
  const bed = up => { const m = drift(.39, .39, .1, 9, by(q, 14, 8, 6), { rough: .06, rings: by(q, [1, .72, .44, .2], [1, .5], [1]) }); return put(m, { at: [0, 1.045 + up, 0] }); };
  s.add(bed(0), 'salt', { tint: (x, y, z) => mix3([.2, .19, .18], [.95, .93, .9], smooth(-.2, .3, fbm(x * 9, y, z * 9, 4, 3))) });
  if (q < 2) for (let k = 0; k < by(q, 13, 5); k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * .28, r = .035 + rnd() * .035; const c = put(box(r * 2.4, r * 1.3, r * 1.4), { at: [cos(a) * d, 1.1 - d * .16, sin(a) * d], rot: [rnd() - .5, rnd() * 6, rnd() - .5] }); if (q) s.add(c, 'rock', { tint: [.8, .76, .74] }); else s.add(c, 'rock', { tint: hue([.75, .72, .7], (t, x, y, z, nx, ny) => into(t, [4, 3.9, 3.7], .35 * max(0, ny))) }); if (!q) g.add(put(c, { at: [cos(a) * d * -.012, -1.1 * .012, sin(a) * d * -.012], scale: 1.012 }), 'bone', { tint: (x, y, z, nx, ny) => mix3([2, .36, .03], [.35, .06, .02], smooth(-.2, .8, ny + noise(x * 30, y * 30, z * 30, 3) * .6)), glow: (x, y, z, nx, ny) => .32 * smooth(.8, -.4, ny + noise(x * 30, y * 30, z * 30, 3) * .6) }); }
  g.add(bed(.007), 'bone', { tint: (x, y, z) => { const h = smooth(-.35, .3, fbm(x * 11, y, z * 11, 14, 3)) * smooth(.4, .24, Math.hypot(x, z)); return mix3([.24, .05, .02], [2, .42, .035], h); }, glow: (x, y, z) =>   .04 + .3 * smooth(-.3, .35, fbm(x * 11, y, z * 11, 14, 3)) * smooth(.4, .2, Math.hypot(x, z)) });
  for (let k = 0; k < by(q, 9, 5, 2); k++) { const a = k * 2.4, d = q === 2 ? .06 : .05 + .22 * Math.sqrt(k / 9), h = (.13 + rnd() * .13) * (1 - d * 1.6) * by(q, 1, 1.1, 1.3), r = (.03 + rnd() * .02) * by(q, 1, 1.3, 2.4), x = cos(a) * d, z = sin(a) * d; g.add(put(flame(h, r, by(q, 5, 4, 3)), { at: [x, 1.12 - d * .2, z], rot: [(rnd() - .5) * .3, 0, (rnd() - .5) * .3 + x * .5] }), 'bone', { tint: (X, y) => mix3([2, .46, .035], [1.7, .15, .01], smooth(1.14, 1.12 + h, y)), glow: .3, sway: (X, y) => .7 * smooth(1.14, 1.12 + h, y) }); }
  if (!q) for (const [a, l] of [[.2, .09], [1.9, .05], [2.4, .12], [4.4, .07]]) s.add(thorn([sin(a) * .478, 1.12, cos(a) * .478], l, .014, 4), 'salt', { tint: C.salt });
  if (q < 2) for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + .5; s.add(lump(.075, rnd, .7), 'salt', { at: [sin(a) * .43, 0, cos(a) * .43], tint: C.salt }); }
  return L;
}, { reach: .6 });

// Clay lamps left on a worn step of marble, one of them on its side; salt has grown them to the stone.
const wick = (g, p, h, q, dim = 1) => g.add(put(flame(h, h * by(q, .2, .2, .26), by(q, 5, 4, 3)), { at: p }), 'bone', { tint: (x, y) => mix3([2, .3, .015], [2, .62, .07], smooth(0, .35, (y - p[1]) / h) * smooth(1.2, .5, (y - p[1]) / h)), glow: (x, y) => dim * lerp(.22, .48, smooth(.05, .4, (y - p[1]) / h)), sway: (x, y) => .12 * smooth(0, 1, (y - p[1]) / h) });
lamp('oil_lamps', q => {
  const L = two(), s = L.d, rnd = rng(12);
  const step = box(.96, .17, .42, by(q, .02, 0)); s.add(q ? step : warp(split(step, .4), (x, y, z) => [x + noise(x * 6, y * 6, z * 6, 2) * .008, y - .02 * smooth(.35, 0, abs(x + .08)) * smooth(.1, .17, y) - .06 * smooth(.32, .48, x) * smooth(.06, .2, z) * smooth(.05, .17, y), z + noise(x * 6, y * 6, z * 6, 4) * .008], 35), 'marble', { tint: T.marble });
  for (const [x, z, yaw, k, on] of [[-.33, .02, .4, 1, 1], [-.12, -.07, -.5, 1.25, 1], [.06, .08, .15, .9, 1], [.24, -.05, -.25, 1.1, 1], [-.22, .14, 1.9, .8, 0]]) {
    const o = new Shape(), n = by(q, 9, 6, 5); if (q === 2 && !on) continue;
    o.add(lathe(by(q, [[.03, 0], [.036, .008], [.062, .03], [.057, .043], [.046, .05], [.041, .0465], [.011, .049], [.008, .04], [0, .036]], [[.034, 0], [.062, .03], [.035, .05], [0, .042]], [[.036, 0], [.06, .03], [0, .05]]), n, { hard: 60 }), 'stone', { tint: T.clay });
    if (q < 2) { o.add(tube([[0, .026, .035, .024], [0, .031, .09, .019], [0, .04, .122, .017]], by(q, 6, 4)), 'stone', { tint: hue(T.clay, (c, X, y, Z) => into(c, [.2, .17, .15], .8 * smooth(.1, .125, Z))) }); }
    if (!q) o.add(tube([[0, .02, -.055, .007], [0, .04, -.085, .008], [0, .062, -.075, .008], [0, .052, -.045, .006]], 4), 'stone', { tint: T.clay });
    s.join(o, { at: [x, on ? .158 : .19, z], rot: on ? [0, yaw, 0] : [.2, yaw, 1.35], scale: k }); if (on) wick(L.g, [x + sin(yaw) * .118 * k, .158 + .052 * k, z + cos(yaw) * .118 * k], .075 * k, q);
  }
  for (let k = 0; k < by(q, 9, 3, 0); k++) s.add(lump(.018 + rnd() * .03, rnd, .5), 'salt', { at: [(rnd() - .5) * .85, .152, (rnd() - .5) * .3], tint: C.salt });
  s.add(drift(.62, .36, .085, 14, by(q, 11, 7, 5), { rings: by(q, [1, .82], [1], [1]) }), 'salt', { at: [0, 0, .03], tint: T.salt });
  if (!q) for (const [x, l] of [[-.3, .07], [-.05, .05], [.18, .09]]) s.add(thorn([x, .155, .212], l, .012, 4), 'salt', { tint: C.salt });
  return L;
}, { reach: .3 });

// Candles by the score, burnt together on one spot until wax and salt had made one hill of them.
lamp('salt_candles', q => {
  const L = two(), s = L.d, rnd = rng(19), list = []; for (let k = 0; k < 60 && list.length < 21; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * .33, x = cos(a) * d, z = sin(a) * d * .85, r = .017 + rnd() * .016; if (list.some(c => Math.hypot(c.x - x, c.z - z) < c.r + r + .006)) continue; list.push({ x, z, r, h: (.4 - d * .75) * (.55 + rnd() * .65) + .05, a: rnd() }); }
  const wax = hue([1.75, 1.66, 1.45], grain(.15, .1), (c, x, y) => into(c, [2, 1.96, 1.9], .5 * smooth(.2, 0, y)));
  s.add(drift(.52, .46, .15, 7, by(q, 13, 8, 6), { rings: by(q, [1, .7, .42, .2], [1, .55], [1]), rough: .45, peak: 1.1 }), 'salt', { tint: T.salt });
  list.sort((a, b) => b.h - a.h).slice(0, by(q, 21, 21, 6)).forEach((c, k) => {
    const n = by(q, 6, 3, 3), top = c.h, R = c.r * by(q, 1, 1.15, 1.9), lean = (c.a - .5) * .12, X = c.x + lean * top; s.add(tube(by(q, [[c.x, 0, c.z, R * 1.5], [c.x + lean * top * .3, top * .3, c.z, R * 1.12], [X, top - .012, c.z, R], [X, top, c.z, R * .72]], [[c.x, 0, c.z, R * 1.4], [X, top, c.z, R]], [[c.x, 0, c.z, R * 1.3], [X, top, c.z, R]]), n, { tile: .3 }), 'plaster', { tint: wax });
    if (!q && c.a > .3) { const a = c.a * 40; s.add(tube([[X + cos(a) * R, top - .004, c.z + sin(a) * R, .006], [X + cos(a) * R * 1.1 - lean * top * .3, top * .62, c.z + sin(a) * R * 1.1, .009], [X + cos(a) * R * 1.15 - lean * top * .5, top * .45, c.z + sin(a) * R * 1.15, .002]], 3, { cap: false }), 'plaster', { tint: wax }); }
    if (k % 7 === 5) return; if (!q) s.add(tube([[X, top, c.z, .002], [X + .003, top + .012, c.z, .0015]], 3, { cap: false }), 'bone', { tint: C.black });
    wick(L.g, [X, top + .006, c.z], (.05 + c.a * .02) * by(q, 1, 1.05, 1.5), q + 1);
    // the wax under each flame lets its light through
    if (!q) L.g.add(tube([[c.x + lean * top * .55, top * .55, c.z, R * 1.13], [X, top + .0012, c.z, R * 1.08]], n, { tile: .3 }), 'bone', { tint: (x, y) => mix3([1.75, 1.3, .8], [2, .5, .06], smooth(top * .6, top, y)), glow: (x, y) => .2 * smooth(top * .55, top, y) });
  });
  for (let k = 0; k < by(q, 16, 5, 0); k++) { const a = rnd() * TAU, d = .3 + rnd() * .2; s.add(lump(.02 + rnd() * .045, rnd, .8), 'salt', { at: [cos(a) * d, .005, sin(a) * d * .88], tint: C.salt }); }
  return L;
}, { reach: .25 });

/* ---------------------------------------------------------------- jars, bales, baskets */
const POTS = [      // foot to lip, then a little way in: amphora; round store jar; jug; small covered pot
  [[.018, 0], [.04, .03], [.048, .09], [.1, .2], [.165, .4], [.19, .58], [.175, .7], [.1, .81], [.06, .87], [.054, .95], [.074, .972], [.074, 1], [.05, .995], [.044, .93]],
  [[.12, 0], [.2, .1], [.265, .27], [.26, .42], [.19, .55], [.145, .6], [.15, .635], [.185, .66], [.18, .69], [.135, .68], [.125, .6]],
  [[.07, 0], [.11, .06], [.15, .2], [.14, .32], [.07, .43], [.052, .52], [.07, .6], [.054, .6], [.04, .52]],
  [[.08, 0], [.13, .05], [.15, .14], [.125, .22], [.135, .235], [.1, .27], [.03, .3], [.03, .325], [0, .335]]
];
const few = (l, n) => n >= l.length ? l : Array.from({ length: n }, (_, k) => l[Math.round(k * (l.length - 1) / (n - 1))]);
const CLAYS = [C.clay, [1.5, 1.22, 1.04], [1.12, .82, .68], [1.62, 1.48, 1.34]];
const clay = (k, seed = 1) => hue(CLAYS[k % 4], grain(.25, .25, seed), patch([1.78, 1.7, 1.58], .8, .3, seed + 11, -.1, .35), dusted(.6), streak(.25, [.8, .6, .46]));
function pot(q, kind, k = 1, { tone = 0, seed = 1, n = by(q, 11, 7, 5), sealed = false } = {}) {
  const s = new Shape(), P = POTS[kind].map(([r, y]) => [r * k, y * k]), use = q === 0 ? P : kind === 0 ? by(q - 1, [P[0], P[3], P[5], P[7], P[9], P[11], P[13]], [P[0], P[5], P[7], P[11]]) : few(P, by(q, 99, 6, 4)), t = clay(tone, seed), top = use[use.length - 1];
  s.add(lathe(use, n, { hard: 50, tile: .8 }), 'stone', { tint: t }); if (top[0] > .001) s.add(flat(...Array.from({ length: n }, (_, j) => { const a = j / n * TAU; return [sin(a) * top[0], top[1], cos(a) * top[0]]; })), sealed ? 'salt' : 'stone', { at: [0, sealed ? .03 * k : 0, 0], tint: sealed ? C.salt : C.black });
  const ear = (f, l) => s.add(tube(l.map(([r, y, w]) => [f * r * k, y * k, 0, w * k]), by(q, 5, 3), { cap: false, tile: .5 }), 'stone', { tint: t });
  if (kind === 0 && q < 2) for (const f of [1, -1]) ear(f, by(q, [[.05, .93, .017], [.11, .95, .016], [.14, .89, .015], [.13, .74, .018]], [[.05, .93, .018], [.135, .92, .018], [.13, .74, .018]]));
  if (kind === 2 && q < 2) ear(1, [[.055, .56, .014], [.13, .56, .013], [.16, .46, .013], [.125, .34, .015]]);
  return s;
}
// A broken pot: its shell torn along a field, seen from both sides. a: round it, t: 0 foot .. 1 lip.
function shard(q, kind, k, field, { tone = 0, seed = 1 } = {}) {
  const P = POTS[kind].slice(0, kind ? -2 : -2), s = new Shape(), R = .2 * k, H = P[P.length - 1][1] * k, map = (u, v) => { const [r, y] = along(P, v), a = u * TAU; return [sin(a) * r * k, y * k, cos(a) * r * k]; };
  const m = torn(map, TAU * R, H, by(q, 14, 8, 6), by(q, 9, 6, 4), (u, v) => field(u, v), .3), t = clay(tone, seed); m.i.length && cloth(s, m, t, { look: (x, y, z) => [x, 0, z], under: .5, layer: 'stone' }); return s;
}
const crumb = (k, rnd, tone = 0) => { const a = .5 + rnd() * .5, s = new Shape(); cloth(s, sheet((u, v) => [(u - .5) * k * (1 - v * .4), .012 + .22 * k * (1 - (2 * u - 1) ** 2) * a, (v - .5) * k * .8 * (.7 + .5 * u)], 2, 1, { width: k, height: k, double: false }), clay(tone, 3), { layer: 'stone', under: .55 }); return s; };

parts.amphora = () => lods(q => {
  const s = new Shape(); s.join(pot(q, 0, 1.04), { at: [.035, -.03, 0], rot: [.05, .6, .1] });
  s.add(drift(.32, .3, .2, 4, by(q, 11, 7, 5), { rings: by(q, [1, .72, .4], [1, .5], [1]) }), 'salt', { tint: T.salt }); if (!q) { const r = rng(4); for (let k = 0; k < 5; k++) { const a = r() * TAU; s.add(lump(.025 + r() * .03, r), 'salt', { at: [cos(a) * .25, .02, sin(a) * .25], tint: C.salt }); } }
  return crust(s, q, { seed: 2, most: .15, size: .16, from: .25, lift: .005 }).shade({ reach: .5 });
});
parts.amphora_broken = () => lods(q => {
  const s = new Shape(), rnd = rng(14);
  s.join(shard(q, 0, 1.05, (u, v) => max(v - .72 - .1 * sin(u * TAU + 1), .16 - Math.hypot((((u - .1) % 1 + 1.5) % 1 - .5) * 1.2, (v - .5) * 1.0)) , { tone: 0 }), { at: [-.42, .16, -.02], rot: [PI / 2 - .06, 1.25, 0] });
  const neck = shard(q, 0, 1.05, (u, v) => .8 - v + .05 * sin(u * 9), { tone: 0 }); s.join(neck, { at: [.92, .055, -.62], rot: [PI / 2, -1.0, .2] });
  for (let k = 0; k < by(q, 8, 3, 0); k++) { const a = rnd() * TAU, d = .25 + rnd() * .3; s.join(crumb(.1 + rnd() * .13, rnd, 0), { at: [.12 + cos(a) * d, 0, .12 + sin(a) * d * .9], rot: [0, rnd() * 6, (rnd() - .5) * .3] }); }
  s.add(put(drift(.48, .34, .1, 8, by(q, 11, 7, 5), { rings: by(q, [1, .66, .3], [1, .5], [1]) }), { at: [.26, 0, .02] }), 'salt', { tint: T.salt });
  return crust(s, q, { seed: 5, most: .1, size: .16, from: .3, lift: .005 }).shade({ reach: .5 });
});
parts.amphora_rack = () => lods(q => {
  // five leaning in a trestle rack; the fourth has lost its neck
  const s = new Shape(), rnd = rng(31), w = 1.0;
  for (const x of [-w, w]) { s.add(beam([x, 0, .3], [x * .985, .72, .05], .06, .07, { chew: .02, rnd }), 'planks', { tint: T.wood }); s.add(beam([x, 0, -.32], [x * .985, .72, -.03], .06, .07, { chew: .02, rnd }), 'planks', { tint: T.wood }); }
  s.add(beam([-w - .07, .3, .235], [w + .07, .33, .235], .035, .075, { seg: by(q, 3, 1), bow: -.02, chew: .03, rnd }), 'planks', { tint: T.wood }); s.add(beam([-w - .05, .56, -.14], [w + .08, .55, -.14], .035, .075, { seg: by(q, 3, 1), bow: -.015, chew: .03, rnd }), 'planks', { tint: T.wood });
  for (let k = 0; k < 5; k++) { const x = -.8 + k * .4, how = { at: [x + (rnd() - .5) * .03, .01, .13], rot: [-.17 + (rnd() - .5) * .06, rnd() * .9 - .45, (rnd() - .5) * .1] }; s.join(k === 3 ? shard(q, 0, .98, (u, v) => v - .74 - .08 * sin(u * TAU * 2) - .06 * sin(u * 23), { tone: 2, seed: 5 }) : pot(q, 0, .94 + rnd() * .1, { tone: [0, 1, 0, 2, 3][k], seed: k + 2, sealed: k === 1 }), how); }
  s.add(drift(1.24, .4, .17, 6, by(q, 18, 8, 6), { rings: by(q, [1, .75, .4], [1], [1]) }), 'salt', { tint: T.salt }); return crust(s, q, { seed: 8, most: .16, size: .18, from: .3, lift: .005 }).shade({ reach: .6 });
});
// A bale: a sack sewn round its goods and pulled in by two ropes.
function bale(q, w, h, d, seed, tint, { cords = 2 } = {}) {
  const s = new Shape(), rnd = rng(seed), at = cords === 2 ? [-.24, .26] : [.02], pinch = x => at.reduce((k, c) => k + Math.exp(-(((x / w - c) * 9) ** 2)), 0);
  const skin = (x, y, z) => { const X = x / w * 2, Y = y / h * 2 - 1, Z = z / d * 2, e = 4.5, l = Math.pow(Math.pow(abs(X), e) + Math.pow(abs(Y), e) + Math.pow(abs(Z), e), 1 / e) || 1, m = max(abs(X), abs(Y), abs(Z)) / l, f = m * (1 - .07 * pinch(x) + .05 * fbm(x * 4, y * 4, z * 4, seed, 2)) * (1 + .03 * (1 - X * X)); return [x * f, h / 2 + (y - h / 2) * f * (Y < 0 ? 1 / max(m, .85) * .98 : 1), z * f]; };
  const m = split(box(w, h, d), by(q, .19, .34, .9)); s.add(q === 2 ? warp(m, skin, 40) : warp(m, skin, 75), 'cloth', { tint });
  if (q < 2) for (const c of at) { const n = by(q, 14, 8), pts = []; for (let k = 0; k <= n; k++) { const a = k / n * TAU, e = 4.5, C1 = cos(a), S1 = sin(a), l = Math.pow(Math.pow(abs(C1), e) + Math.pow(abs(S1), e), -1 / e), g = 1 - .07 + .036; pts.push([c * w + (rnd() - .5) * .012, h / 2 + S1 * l * h / 2 * g, C1 * l * d / 2 * g, .011]); } s.add(tube(pts, 3, { cap: false, tile: .2 }), 'straw', { tint: T.rope }); }
  return s;
}
const sack = (c, seed = 1) => hue(c, grain(.22, .5, seed), patch(mul3(c, .62), .6, .5, seed + 7, .05, .45), foot(.22, .7), dusted(.6));
parts.bales = () => lods(q => {
  const s = new Shape(); s.join(bale(q, .95, .58, .7, 3, sack([1.36, 1.36, 1.4])), { at: [-.5, 0, 0], rot: [0, .12, 0] }); s.join(bale(q, .88, .55, .68, 5, sack([1.52, 1.52, 1.6])), { at: [.5, -.01, .04], rot: [0, -.2, 0] }); s.join(bale(q, .92, .5, .64, 7, sack([1.02, .6, .56])), { at: [-.12, .555, -.02], rot: [.02, .38, .05] });
  s.add(drift(1.2, .66, .2, 3, by(q, 17, 9, 6), { rings: by(q, [1, .8, .5], [1], [1]) }), 'salt', { tint: T.salt });
  return crust(s, q, { seed: 3, most: .1, size: .45 }).shade({ reach: .8 });
});
// A coiled basket. fill: how high what is in it stands (salt now).
function basket(q, r, h, seed, { fill = 0, tint = C.rope, open = 1.12 } = {}) {
  const s = new Shape(), rnd = rng(seed), n = by(q, 14, 9, 6), rows = by(q, 5, 2, 1), out = [[r * .8, 0]]; for (let k = 1; k <= rows; k++) { const t = k / rows; if (!q) out.push([r * lerp(.8, open, t) * (1 + .1 * sin(t * PI)) + .008, h * (t - .5 / rows)]); out.push([r * lerp(.8, open, t) * (1 + .1 * sin(t * PI)), h * t]); }
  const weave = hue(tint, grain(.3, .15, seed), (c, x, y, z) => { const a = Math.atan2(x, z), k = 1 + .22 * sin(a * 22 + Math.floor(y / h * 9) * PI) * (q ? 0 : 1); for (let j = 0; j < 3; j++) c[j] *= k; }, foot(.1, .5), dusted(.4));
  s.add(lathe(out, n, { hard: 60, tile: .5 }), 'straw', { tint: weave }); const R = r * open; s.add(tube(Array.from({ length: n + 1 }, (_, k) => { const a = k / n * TAU; return [sin(a) * R, h + .004 * sin(a * 3), cos(a) * R, r * .07]; }), by(q, 4, 3), { cap: false, tile: .3 }), 'straw', { tint: weave });
  s.add(lathe([[R, h], [r * .88, h * .3], [0, h * .28]].reverse().map(p => p), n, { hard: 40 }), 'straw', { tint: hue(tint, [.42, .4, .36]) });
  if (fill) { s.add(put(drift(R * .96, R * .96, h * fill, seed, n, { rough: .12, rings: by(q, [1, .66, .3], [1, .5], [1]) }), { at: [0, h * .78, 0] }), 'salt', { tint: T.salt }); }
  return s;
}
parts.baskets = () => lods(q => {
  const s = new Shape(), rnd = rng(17); s.join(basket(q, .3, .36, 2, { fill: .5 }), { at: [-.42, 0, -.08], rot: [.03, 0, -.04] }); s.join(basket(q, .24, .42, 5, { tint: [.95, .92, .98], open: .98 }), { at: [.14, 0, -.28] });
  s.join(basket(q, .26, .3, 9, { tint: [1.3, 1.36, 1.7] }), { at: [.42, .27, .18], rot: [1.32, .7, 0] });
  // what was in it rolled out and is salt
  if (q < 2) for (let k = 0; k < by(q, 13, 4); k++) { const a = .7 + (rnd() - .5) * 1.1, d = .16 + rnd() * .5, r = .035 + rnd() * .016; s.add(lathe([[0, 0], [r * .85, r * .35], [r * .9, r * 1.2], [0, r * 1.8]], by(q, 6, 4), { hard: 80 }), 'salt', { at: [.52 + sin(a) * d, 0, .3 + cos(a) * d], rot: [0, rnd() * 6, 0], tint: hue(C.salt, [1, .93 - rnd() * .12, .84 - rnd() * .2]) }); }
  s.add(drift(.88, .64, .13, 9, by(q, 17, 7, 5), { rings: by(q, [1, .7, .35], [1], [1]) }), 'salt', { at: [0, 0, 0], tint: T.salt }); return crust(s, q, { seed: 4, most: .1, size: .12 }).shade({ reach: .45 });
});

/* ---------- cages ---------- */
// Upright bars between two hoops, and a second row above that begins between the first's ends: no bar ever crosses a hoop.
const bars = (n, a0, line, w, q, sides = 3) => { const out = []; for (let k = 0; k < n; k++) { const a = a0 + k / n * TAU; out.push(tube(line(k).map(([r, y, f = 1]) => [sin(a) * r, y, cos(a) * r, w * f]), sides, { cap: false })); } return out; };
const band = (r, y, h, n, t = .006) => lathe([[r - t, y], [r, y], [r, y + h], [r - t, y + h], [r - t, y]], n, { hard: 30 });
parts.birdcage = () => lods(q => {
  const s = new Shape(), n = by(q, 12, 8, 6), w = by(q, .0055, .007, .011), all = l => { for (const m of l) s.add(m, 'verdigris', { tint: T.bronze }); }, rows = by(q, 13, 7, 5);
  s.add(lathe(by(q, [[.16, 0], [.2, .012], [.225, .03], [.225, .05], [.2, .058], [0, .058]], [[.2, 0], [.225, .05], [0, .058]], [[.21, 0], [.21, .055], [0, .055]]), n, { hard: 35 }), 'planks', { tint: T.wood });
  all(bars(rows, .1, k => k === 3 && q < 2 ? [[.205, .055], [.215, .2]] : k === 2 || k === 4 ? [[.205, .055], [.212, .335]] : [[.205, .055], [.215, .2], [.205, .335]].slice(0, by(q, 3, 3, 3)), w, q)); s.add(band(.21, .332, .018, n), 'verdigris', { tint: T.bronze });
  all(bars(rows, .1 + PI / rows, () => by(q, [[.205, .345], [.17, .45], [.1, .53], [.018, .565]], [[.205, .345], [.15, .48], [.018, .565]], [[.205, .345], [.02, .565]]), w, q));
  bronze(s, [[.03, .555], [.034, .572], [.012, .59], [0, .592]], by(q, 7, 4)); if (q < 2) s.add(hoop(.026, .005, .618, by(q, 8, 5)), 'verdigris', { tint: T.bronze });
  // its little door stands open; on a swing nobody sits; salt on the floor
  if (q < 2) { const a = .1 + 3 / rows * TAU, h = [sin(a - .24) * .208, cos(a - .24) * .208], d = unit([sin(a + .9), 0, cos(a + .9)]), P = (u, y) => [h[0] + d[0] * u, y, h[1] + d[2] * u, .0055]; s.add(tube([P(0, .09), P(.095, .09), P(.1, .19), P(.05, .235), P(0, .215)], 3, { cap: false }), 'verdigris', { tint: T.bronze }); for (const u of [.033, .066]) s.add(tube([P(u, .09), P(u, .215)], 3, { cap: false }), 'verdigris', { tint: T.bronze }); }
  if (!q) { s.add(tube([[0, .56, 0, .002], [-.055, .3, .01, .002], [.05, .285, .02, .006], [0, .56, 0, .002]], 3, { cap: false }), 'verdigris', { tint: T.bronze }); }
  if (q < 2) s.add(put(drift(.19, .17, .05, 3, by(q, 9, 6), { rings: [1, .5] }), { at: [.01, .055, 0] }), 'salt', { tint: T.salt }); return s.shade({ reach: .2, dark: .5 });
});
// As tall as a man, hung by a chain: the hook is (0, 0, 0), its floor 2.55 m below. What it held is a heap of rags.
parts.cage_man = () => lods(q => {
  const s = new Shape(), rnd = rng(5), n = by(q, 16, 9, 6), k = by(q, 9, 9, 5), w = by(q, .015, .018, .03), iron = hue([1.3, 1.2, 1.1], grain(.35, .2), patch([1.6, 1.9, 1.7], .5, .2, 5, .1, .5), dusted(.5));
  if (q < 2) for (let j = 0; j < by(q, 4, 2); j++) s.add(put(hoop(.045, .0115, 0, by(q, 7, 4)), { scale: [.7, 1, 1], rot: [0, j * PI / 2 + .3, 0], at: [0, -.045 - j * by(q, .074, .15), 0] }), 'iron', { tint: iron }); else s.add(tube([[0, 0, 0, .015], [0, -.36, 0, .02]], 3, { cap: false }), 'iron', { tint: iron });
  s.add(lathe([[.1, -.385], [.105, -.36], [.04, -.335], [0, -.33]], by(q, 9, 6, 4), { hard: 40 }), 'iron', { tint: iron });
  for (const m of bars(k, .2, () => by(q, [[.075, -.36], [.24, -.45], [.37, -.62], [.42, -.86], [.43, -1.12]], [[.08, -.36], [.33, -.55], [.43, -1.12]], [[.08, -.36], [.36, -.6], [.43, -1.12]]), w, q, by(q, 4, 3))) s.add(m, 'iron', { tint: iron });
  s.add(band(.435, -1.2, .09, n, .012), 'iron', { tint: iron });
  for (const m of bars(k, .2 + PI / k, j => { const b = j === 4 && q < 2; return b ? [[.43, -1.18], [.52, -1.4], [.66, -1.62]] : by(q, [[.43, -1.18], [.425, -1.6], [.39, -2.1], [.36, -2.44]], [[.43, -1.18], [.36, -2.44]], [[.43, -1.18], [.36, -2.44]]); }, w, q, by(q, 4, 3))) s.add(m, 'iron', { tint: iron });
  s.add(lathe([[0, -2.55], [.1, -2.53], [.33, -2.5], [.385, -2.48], [.385, -2.42], [.36, -2.42], [.34, -2.455], [0, -2.455]], n, { hard: 35 }), 'iron', { tint: iron });
  s.add(put(drift(.32, .3, .3, 6, by(q, 11, 7, 5), { rough: .5, rings: by(q, [1, .72, .42, .2], [1, .5], [1]), peak: .8 }), { at: [.02, -2.46, -.03] }), 'cloth', { tint: hue([1.0, .92, .8], grain(.4, .15), dusted(.8)) });
  if (q < 2) { for (const [a, b, r] of [[[-.2, -2.35, .16], [.18, -2.3, .22], .016], [[.05, -2.33, .24], [.26, -2.38, -.1], .014], [[-.28, -2.38, .02], [-.1, -2.28, .27], .013]]) s.add(tube([[...a, r * 1.7], [...mix3(a, b, .15), r], [...mix3(a, b, .85), r], [...b, r * 1.8]], by(q, 5, 3)), 'bone', { tint: T.bone }); for (let j = 0; j < by(q, 5, 2); j++) { const a = rnd() * TAU; s.add(tuft([sin(a) * .36, -2.44, cos(a) * .36], [sin(a) * .4, -1, cos(a) * .4], 1, .5, .15, .03, rnd), 'cloth', { tint: hue([1.1, 1, .88], grain(.3, .2)), sway: .5 }); } }
  if (!q) for (let j = 0; j < 7; j++) { const a = rnd() * TAU; s.add(thorn([sin(a) * .37, -2.49, cos(a) * .37], .06 + rnd() * .14, .016, 4), 'salt', { tint: C.salt }); }
  return wave(s.shade({ reach: .5, dark: .42, ground: false }), (x, y) => .28 * -y / 2.55);
});

/* ---------- rugs, scales, crates, carts ---------- */
// The pattern of a rug by its own measures (u across, v along, both 0..1): borders, a field of lozenges, a sun in the middle.
const DYES = [[C.madder, C.linen, [.42, .46, .52]], [[.52, .3, .27], C.ochre, C.linen], [[.44, .5, .58], C.linen, C.madder]];
const weaveOf = (dye, u, v) => { const e = min(u, 1 - u, (min(v, 1 - v)) * 1.6), [a, b, c] = DYES[dye]; if (e < .045) return b; if (e < .1) return a; if (e < .145) return ((u + v) * 13 % 1 + 1) % 1 < .5 ? b : c; const d = abs(u - .5) * 5 % 1 + abs(v - .5) * 8 % 1; return d < .5 ? b : d < .75 ? c : a; };
const worn = (c, x, y, z, s = 5) => { const k = smooth(-.05, .4, fbm(x * 1.7, y * 1.7, z * 1.7, s, 3)); return mul3(mix3(c, [1.5, 1.42, 1.28], .22 + .5 * k), .92 + .25 * noise(x * 9, y * 9, z * 9, 4)); };
function rugRoll(q, len, r, dye, seed) {
  const s = new Shape(), n = by(q, 11, 7, 5), m = lathe(by(q, [0, .05, .11, .15, .25, .35, .5, .65, .75, .85, .89, .95, 1], [0, .15, .85, 1], [0, 1]).map((t, j) => [r * (1 + .015 * sin(j * 2.1)), len * t]), n, { tile: .6 }), t = (x, y, z) => { const v = y / len; return mul3(worn(q === 2 ? DYES[dye][0] : v < .05 || v > .95 ? DYES[dye][1] : v < .11 || v > .89 ? DYES[dye][0] : v < .15 || v > .85 ? DYES[dye][2] : abs(((v * 5) % 1) - .5) > .33 ? DYES[dye][1] : DYES[dye][0], x + seed, y, z), 1); };
  s.add(m, 'cloth', { tint: t }); for (const [y, f] of [[0, -1], [len, 1]]) { const rings = by(q, 4, 2, 1), e = empty(); for (let j = 0; j < rings; j++) for (let k = 0; k < n; k++) { const P = (i, a) => [sin(a / n * TAU) * r * i / rings, y + (i & 1 ? f * .012 : -f * .004) * (i < rings ? 1 : 0), cos(a / n * TAU) * r * i / rings], g = [P(j, k), P(j, k + 1), P(j + 1, k + 1), P(j + 1, k)]; j ? face(e, g) : face(e, [g[0], g[2], g[3]]); } s.add(facing(e, () => [0, f, 0]), 'cloth', { tint: (x, yy, z) => { const d = Math.hypot(x, z) / r * rings; return mul3(DYES[dye][1], Math.round(d) & 1 ? .4 : .95); } }); }
  return s;
}
parts.rugs = () => lods(q => {
  const s = new Shape(), rnd = rng(6); const roll = (x, y, z, len, r, dye, yaw, tilt = 0) => s.join(rugRoll(q, len, r, dye, x), { at: [x - cos(yaw) * len / 2, y, z + sin(yaw) * len / 2], rot: [0, yaw, -PI / 2 + tilt] });
  roll(0, .15, -.32, 1.85, .155, 0, .04); roll(.05, .14, .0, 1.7, .145, 1, -.05); roll(-.06, .16, .33, 1.95, .16, 2, .03); roll(.02, .395, -.15, 1.8, .14, 2, -.07); roll(-.04, .41, .17, 1.75, .15, 0, .05);
  // one spread over them, stiff with salt, down to the ground in front
  const W = 1.05, H = 1.55, map = (u, v) => { const x = (u - .5) * W + .16, d = v * H, back = -.36, over = .78, fall = .5; let y, z; if (d < over) { z = back + d * .95; y = .585 + .035 * cos((d - .1) * 9) - .12 * smooth(.2, 0, d); } else { const f = d - over; z = back + over * .95 + .09 * sin(min(1, f / .2) * PI / 2) + f * .16; y = .585 - .02 - f; } if (y < .02) { z += (.02 - y) * .9; y = .016 + .02 * sin(u * 9) * (f => f)(1); } return [x + .02 * sin(v * 7), y + .012 * noise(u * 6, v * 6, 1, 4), z + .025 * sin(u * 11 + v * 3) * smooth(.5, .8, v)]; };
  const m = torn(map, W, H, by(q, 11, 5, 2), by(q, 17, 8, 4), q ? null : (u, v) => max(.06 - Math.hypot((u - .75) * W, (v - .8) * H) + .03 * noise(u * 20, v * 20, 1, 2), .02 * noise(u * 14, v * 14, 0, 8) - min(u, 1 - u) * W * 1)), t0 = (x, y, z) => [x, y, z];
  { const fm = facing(m, (x, y, z) => [0, 1, .6]); for (const [k, g] of [[1, fm], [.55, turned(fm)]]) { const c = []; for (let j = 0; j < g.p.length / 3; j++) c.push(...mul3(worn(q === 2 ? C.madder : weaveOf(0, g.uv[j * 2] / W, g.uv[j * 2 + 1] / H), g.p[j * 3], g.p[j * 3 + 1], g.p[j * 3 + 2], 9), k), 0); s.add({ ...g, c }, 'cloth'); } }
  if (!q) for (let k = 0; k < 14; k++) { const p = map(.03 + k / 14 * .95, 1); s.add(tuft([p[0], .012, p[2]], [0, 0, 1], 1, .09, .2, .012, rnd, 0), 'cloth', { tint: C.linen }); }
  s.add(drift(1.2, .74, .2, 12, by(q, 17, 8, 6), { rings: by(q, [1, .8, .5], [1], [1]) }), 'salt', { at: [0, 0, -.02], tint: T.salt }); return crust(s, q, { seed: 11, most: .02, size: .3 }).shade({ reach: .5 });
});
// A balance whose beam is bowed like two necks: one pan is full of salt and has gone down.
function balance(q, k = 1) {
  const s = new Shape(), t = T.bronze, tip = -.2, H = .56, P = (r, z = 0) => [cos(tip) * r, H + sin(tip) * r + .05 * sin(PI * min(1, abs(r) / .3)), z];
  s.add(lathe(by(q, [[.15, 0], [.15, .025], [.1, .04], [.05, .06], [.022, .09], [.018, .3], [.03, .32], [.018, .34], [.014, H - .02], [.022, H], [0, H + .02]], [[.15, 0], [.05, .06], [.018, .1], [.016, H], [0, H + .02]], [[.14, 0], [.02, .07], [.016, H]]), by(q, 9, 6, 4), { hard: 40 }), 'verdigris', { tint: t });
  s.add(tube(by(q, [-.3, -.22, -.12, 0, .12, .22, .3], [-.3, -.15, 0, .15, .3]).map(r => [...P(r), .012 - .012 * abs(r)]), by(q, 5, 3, 3), { cap: false }), 'verdigris', { tint: t });
  for (const f of [-1, 1]) { const top = P(f * .3), y = top[1] - .27, n = by(q, 11, 7, 5); if (q < 2) for (let j = 0; j < 3; j++) { const a = j / 3 * TAU + .4; s.add(tube([[...top, .0028], [top[0] + sin(a) * .1, y + .012, cos(a) * .1, .0028]], 3, { cap: false }), 'verdigris', { tint: t }); }
    s.add(lathe([[0, y - .016], [.07, y - .006], [.108, y + .014], [.1, y + .014], [.066, y + .002], [0, y - .006]], n, { hard: 60 }), 'verdigris', { at: [top[0], 0, 0], tint: t }); if (f > 0) s.add(put(drift(.092, .09, .07, 5, by(q, 8, 5), { rings: by(q, [1, .55], [1]), rough: .15 }), { at: [top[0], y + .004, 0] }), 'salt', { tint: C.salt }); else if (!q) for (let j = 0; j < 3; j++) s.add(lathe([[.02, 0], [.02, .012], [0, .014]], 6, { hard: 30 }), 'gold', { at: [top[0] + (j - 1) * .035, y - .002, (j % 2) * .04 - .02], tint: T.gold }); }
  if (k !== 1) return new Shape().join(s, { scale: k }); return s;
}
parts.scales = () => lods(q => { const s = balance(q); if (q < 2) s.add(drift(.2, .19, .035, 2, by(q, 9, 6), { rings: [1, .8] }), 'salt', { tint: T.salt }); return s.shade({ reach: .3, dark: .4 }); });
// A crate of the city: boards between corner posts, a gold disc on its front. lid: false leaves it open on its straw.
function crate(q, w, h, d, seed, { lid = true, sun = true } = {}) {
  const s = new Shape(), rnd = rng(seed), t = hue(rnd() < .5 ? [1.6, 1.46, 1.26] : [1.85, 1.75, 1.58], grain(.3, .4, seed), foot(.2, .6), dusted(.5), streak(.3, [1, .88, .74]));
  if (q === 2) { s.add(beam([-w / 2, h / 2, 0], [w / 2, h / 2, 0], d, h, { rnd, caps: 2, chew: 0 }), 'planks', { tint: t }); return s; }   // (a beam, so that the boards still lie down)
  const e = .045; s.add(box(w - .05, h - .03, d - .05), 'planks', { at: [0, .01, 0], tint: hue(t, [.72, .7, .66]) });
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.add(beam([x * (w / 2 - e / 2), 0, z * (d / 2 - e / 2)], [x * (w / 2 - e / 2), h - (lid ? 0 : rnd() * .02), z * (d / 2 - e / 2)], e, e, { rnd, caps: 2 }), 'planks', { tint: t });
  const rows = by(q, 3, 1); for (let j = 0; j < rows; j++) { const y = h * (j + .5) / rows, b = h / rows * by(q, .9, 1); for (const f of [-1, 1]) { if (j === 1 && f < 0 && seed & 1) continue; const g = (rnd() - .5) * .02; s.add(beam([-w / 2 + e * .3, y + g, f * (d / 2 - .006)], [w / 2 - e * .3, y - g, f * (d / 2 - .006)], .018, b, { rnd, caps: 0, chew: 0 }), 'planks', { tint: t }); s.add(beam([f * (w / 2 - .006), y, -d / 2 + e * .3], [f * (w / 2 - .006), y + g, d / 2 - e * .3], .018, b, { rnd, caps: 0 }), 'planks', { tint: t }); } }
  if (lid) for (let j = 0; j < by(q, 4, 1); j++) { const N = by(q, 4, 1), z = -d / 2 + d * (j + .5) / N; s.add(beam([-w / 2 - .015, h + .012, z], [w / 2 + .015, h + .012 + (rnd() - .5) * .012, z], d / N * .95, .026, { rnd, chew: .012 }), 'planks', { tint: t }); }
  else { s.add(put(drift(w * .44, d * .44, .12, seed, by(q, 9, 6), { rings: [1, .5], rough: .2 }), { at: [0, h - .05, 0] }), 'straw', { tint: hue([1.2, 1.26, 1.6], grain(.3, .2)) }); if (!q) s.add(tuft([0, h, d * .3], [0, .4, 1], 7, .2, .7, .008, rnd, .8), 'straw', { tint: C.rope }); }
  if (sun) { const m = empty(), R = min(w, h) * .2, N = by(q, 11, 7), z = d / 2 + .0065, P = (a, r) => [sin(a) * r, h * .5 + cos(a) * r, z]; face(m, Array.from({ length: N }, (_, j) => P(-j / N * TAU, R * .55))); if (!q) for (let j = 0; j < N; j++) { const a = -(j + .5) / N * TAU; face(m, [P(a + .16, R * .68), P(a - .16, R * .68), P(a, R * 1.15)]); } s.add(facing(m, () => [0, 0, 1]), 'gold', { tint: hue([.8, .72, .62], grain(.4, .1)) }); }
  return s;
}
parts.crates = () => lods(q => {
  const s = new Shape(); s.join(crate(q, .8, .55, .6, 2), { at: [-.42, 0, 0], rot: [0, .08, 0] }); s.join(crate(q, .7, .5, .58, 5, { lid: false }), { at: [.44, 0, .06], rot: [0, -.24, 0] }); s.join(crate(q, .6, .42, .48, 7), { at: [-.36, .578, -.03], rot: [0, .42, 0] });
  s.add(drift(1.1, .62, .2, 21, by(q, 17, 8, 6), { rings: by(q, [1, .82, .5], [1], [1]) }), 'salt', { tint: T.salt }); return crust(s, q, { seed: 6, most: .1, size: .3, fine: .16 }).shade({ reach: .6 });
});
// A cart's wheel in the plane x = 0: an odd number of spokes, one or two of them lost.
function wheel(q, r, spokes, lost = [], seed = 1) {
  const s = new Shape(), rnd = rng(seed), t = hue(C.wood, grain(.3, .3), foot(.2, .4), dusted(.4)), seg = by(q, spokes * 2, 9, 7), P = (a, d, x) => [x, cos(a) * d, sin(a) * d], w = .035;
  const m = empty(); for (let k = 0; k < seg; k++) { const a = k / seg * TAU, b = (k + 1) / seg * TAU, i = r * .85; face(m, [P(a, r, w), P(b, r, w), P(b, i, w), P(a, i, w)]); face(m, [P(a, i, -w), P(b, i, -w), P(b, r, -w), P(a, r, -w)]); face(m, [P(a, r, -w), P(b, r, -w), P(b, r, w), P(a, r, w)]); if (q < 2) face(m, [P(a, i, w), P(b, i, w), P(b, i, -w), P(a, i, -w)]); }
  s.add(m, 'planks', { tint: t }); if (q < 2) s.add(put(lathe([[0, -.13], [.055, -.12], [.08, -.05], [.08, .05], [.055, .12], [0, .13]], by(q, 8, 5)), { rot: [0, 0, PI / 2] }), 'planks', { tint: t });
  for (let k = 0; k < by(q, spokes, 7, 5); k++) { if (q < 2 && lost.includes(k)) continue; const a = (k + .5) / by(q, spokes, 7, 5) * TAU; s.add(beam(P(a, .06, 0), P(a, r * .87, 0), .038, .034, { caps: 0, taper: .8, rnd, bottom: q < 2 }), 'planks', { tint: t }); } return s;
}
// A cart's bed: floor along z from -L/2 to L/2, low sides leaning out, two shafts forward (+z).
function bed(q, L, W, seed, { shaft = 1.35, gone = 0 } = {}) {
  const s = new Shape(), rnd = rng(seed), n = by(q, 6, 2, 1);
  for (let k = 0; k < n; k++) { if (!q && gone && k === 2) continue; const x = ((k + .5) / n - .5) * W; s.add(beam([x, .02, -L / 2 + rnd() * .04], [x, .02, L / 2 - rnd() * .08], W / n - .012, .032, { chew: q ? 0 : .06, rnd }), 'planks', { tint: T.wood }); }
  for (const x of [-1, 1]) {
    s.add(beam([x * W * .43, -.05, -L / 2], [x * W * .36, -.05, L / 2 + shaft], .06, .085, { seg: by(q, 3, 1), bow: .03, taper: .72, rnd, caps: by(q, 3, 0, 0) }), 'planks', { tint: T.wood }); if (q === 2) { s.add(beam([x * (W / 2 + .06), .2, -L / 2], [x * (W / 2 + .06), .2, L / 2], .03, .34, { rnd, caps: 0, roll: x * -.2 }), 'planks', { tint: T.wood }); continue; }
    for (const z of by(q, [-.46, 0, .46], [-.46, .46])) s.add(beam([x * W / 2, -.04, z * L], [x * (W / 2 + .1), .42, z * L], .04, .045, { rnd, caps: 2, chew: .03 }), 'planks', { tint: T.wood });
    for (const [y, a, b] of x > 0 || !gone ? [[.16, -.5, .5], [.34, -.5, .48]] : [[.16, -.5, .42]]) s.add(beam([x * (W / 2 + .025 + y * .22), y, a * L], [x * (W / 2 + .025 + y * .22), y + (rnd() - .5) * .02, b * L], .026, .13, { chew: q ? 0 : .05, rnd, roll: x * -.2 }), 'planks', { tint: T.wood });
  }
  if (q < 2) { s.add(beam([-W / 2 - .2, -.13, 0], [W / 2 + .2, -.13, 0], .075, .085, { rnd }), 'planks', { tint: T.dark }); s.add(beam([-W / 2 - .05, .16, -L / 2], [W / 2 + .05, .17, -L / 2], .026, .26, { rnd, chew: .03 }), 'planks', { tint: T.wood }); }
  return s;
}
parts.market_cart = () => lods(q => {
  const s = new Shape(), o = new Shape(), rnd = rng(15), tip = .14; o.join(bed(q, 1.85, 1.02, 4), {});
  o.join(bale(max(q, 1), .8, .46, .6, 3, sack([1.36, 1.36, 1.4])), { at: [-.05, .03, -.52], rot: [0, .1, 0] }); o.join(bale(max(q, 1), .7, .42, .55, 8, sack([.98, .56, .52])), { at: [.05, .03, .14], rot: [0, -.2, 0] });
  if (q < 2) { o.join(pot(q, 0, .82, { tone: 1 }), { at: [.32, .12, .8], rot: [-1.45, .9, 0] }); o.join(pot(q, 1, .55, { tone: 0 }), { at: [-.26, .03, .66] }); } o.add(put(drift(.46, .84, .16, 5, by(q, 11, 7, 5), { rings: [1, .55].slice(0, by(q, 2, 1, 1)) }), { at: [0, .03, 0] }), 'salt', { tint: T.salt });
  s.join(o, { at: [0, .73, -.42], rot: [tip, 0, .03] });
  for (const x of [-1, 1]) s.join(wheel(q, .58, 9, x > 0 ? [3] : [], x + 2), { at: [x * .67, .56, -.4], rot: [x > 0 ? .4 : 0, 0, x * -.05] });
  for (const x of [-1, 1]) s.add(put(drift(.36, .46, .2, 7 + x, by(q, 9, 6, 5), { rings: by(q, [1, .6], [1], [1]) }), { at: [x * .68, 0, -.36] }), 'salt', { tint: T.salt });
  return crust(s, q, { seed: 9, most: .06, size: .35 }).shade({ reach: .9 });
});
parts.handcart_over = () => lods(q => {
  // a barrow with two small wheels, thrown on its side: one wheel in the air, its fruit across the lane
  const s = new Shape(), rnd = rng(25), o = new Shape(); o.join(bed(q, 1.3, .8, 9, { shaft: .85, gone: 1 })); o.join(wheel(q, .36, 7, [], 2), { at: [.56, -.13, 0] }); o.join(wheel(q, .36, 7, [2, 5], 3), { at: [-.54, -.13, 0], rot: [.3, .14, .1] });
  s.join(o, { at: [-.12, .5, -.3], rot: [0, .5, -1.86] }); const b = s.bounds; bend(s, (x, y, z) => [x, y - b.min[1] - .02, z]);
  for (let k = 0; k < by(q, 26, 8, 0); k++) { const a = -.5 + (rnd() - .5) * 1.7, d = .25 + Math.pow(rnd(), .7) * 1.0, r = .036 + rnd() * .018; s.add(lathe([[0, 0], [r * .85, r * .35], [r * .9, r * 1.2], [0, r * 1.8]], by(q, 6, 4), { hard: 80 }), 'salt', { at: [.35 + cos(a) * d * .8, 0, .25 - sin(a) * d * .7], rot: [0, rnd() * 6, 0], tint: hue(C.salt, [1, .92 - rnd() * .15, .84 - rnd() * .25]) }); }
  s.add(put(drift(.98, .82, .15, 17, by(q, 18, 7, 5), { rings: by(q, [1, .7, .3], [1], [1]) }), { at: [.1, 0, .1] }), 'salt', { tint: T.salt }); return crust(s, q, { seed: 10, most: .12, size: .3 }).shade({ reach: .7 });
});

/* ---------------------------------------------------------------- the stalls: about 3 x 2 m, their front toward +z */
// A sheet of cloth stretched between four corners [back left, back right, front right, front left], hanging in between,
// with a torn valance in front. holes: [[u, v, r]].
function canopy(s, q, K, { sag = .22, tint, seed = 1, holes = [], valance = .28, rag = .05, nu = by(q, 11, 6, 2), nv = by(q, 8, 4, 2) } = {}) {
  const W = Math.hypot(...sub3(K[1], K[0])), H = Math.hypot(...sub3(K[3], K[0])), at = (u, v) => { const p = mix3(mix3(K[0], K[1], u), mix3(K[3], K[2], u), v), e = 4 * u * (1 - u), f = 4 * v * (1 - v); return [p[0], p[1] - sag * (e * .55 + e * f * .75) - (q === 2 ? 0 : .035 * sin(u * 17 + seed) * (.3 + f) + .05 * noise(u * 4, v * 4, seed, seed)), p[2]]; };
  const field = q === 2 ? null : (u, v) => { let d = -9; for (const [a, b, r] of holes) d = max(d, r - Math.hypot((u - a) * W, (v - b) * H) + r * .8 * noise(u * W * 3, v * H * 3, seed, seed + 2)); return max(d, rag * (.6 + fbm(u * W * 2.4, v * H * 2.4, seed, 7, 2)) - min(u * W, (1 - u) * W, v * H)); };
  const m = torn(at, W, H, nu, nv, field); cloth(s, m, tint, { under: .95, sway: .12 });
  if (!q) { const r = rng(seed + 60); for (const [u, v] of m.cut) if (r() < .16) s.add(tuft(at(u, v), [0, -1, .1], 1, .1 + r() * .22, .3, .012 + r() * .02, r), 'cloth', { tint, sway: .4 }); }
  if (valance) { const n = by(q, 10, 6, 2), map = (u, v) => { const p = at(u, 1), w = valance * (.75 + .25 * abs(sin(u * PI * 6))); return [p[0], p[1] - v * w, p[2] + .02 + .03 * sin(u * 23) * v]; }; cloth(s, torn(map, W, valance, n, by(q, 3, 2, 1), q === 2 ? null : (u, v) => max(v * valance - valance * (.62 + .38 * abs(sin(u * PI * 6))) * (.7 + .5 * noise(u * 5, 2, seed, 3)), .11 - Math.hypot((u - .32) * W, (v - 1.1) * valance)), .2), tint, { look: () => [0, 0, 1], under: .6, sway: (x, y, z) => .3 }); }
  return at;
}
const stripes = (a, b, n, axis = 0, seed = 3) => (...p) => { const t = p[axis] * n, k = smooth(.42, .5, abs(((t % 1) + 1) % 1 - .5) * 2 * .5 + .24), c = mix3(a, b, k > .5 ? 1 : 0); return hue(c, grain(.2, .5, seed), patch([1.72, 1.74, 1.84], .75, .55, seed + 5, -.15, .35), patch([.95, .9, .86], .5, .7, seed + 9, .1, .5))(...p); };
const linen = (seed = 3, c = C.linen) => hue(c, grain(.2, .5, seed), patch([1.12, 1.0, .9], .6, .7, seed + 9, .05, .5), patch([1.9, 1.9, 1.95], .5, .4, seed + 5, 0, .35));
const plank = (s, a, b, w, h, rnd, q, t = T.wood, o = {}) => s.add(beam(a, b, w, h, { chew: q ? 0 : .02, rnd, ...o }), 'planks', { tint: t });
// Boards laid from x0 to x1 at height y, front to back along x.
function deck(s, q, x0, x1, z0, z1, y, rnd, n = 5, t = T.wood) { n = by(q, n, 2, 1); for (let k = 0; k < n; k++) { const z = lerp(z0, z1, (k + .5) / n), g = q ? 0 : (rnd() - .5) * .04; plank(s, [x0 + g, y + g * .2, z], [x1 + g, y - g * .2, z], (z1 - z0) / n - .008, .035, rnd, q, t); } }
const heap = (s, q, x, y, z, r, h, tone, seed, n = by(q, 12, 8, 5)) => s.add(put(drift(r, r, h, seed, n, { rough: .1, peak: .95, rings: by(q, [1, .72, .46, .22], [1, .5], [1]) }), { at: [x, y, z] }), 'salt', { tint: (X, Y, Z) => mix3(mul3(tone, 1.05), C.salt, smooth(.02, h * .8, Y - y + .05 * noise(X * 9, Y * 9, Z * 9, seed))) });
const mound = (s, q, rx, rz, h, seed, at = [0, 0, 0]) => s.add(put(drift(rx, rz, h, seed, by(q, 28, 12, 7), { rings: by(q, [1, .82, .55, .25], [1, .6], [1]) }), { at }), 'salt', { tint: T.salt });
const grit = (s, q, n, rnd, where, size = .05) => { if (!q) for (let k = 0; k < n; k++) s.add(lump(size * (.5 + rnd()), rnd), 'salt', { at: where(rnd), tint: C.salt }); };

// A cookshop's counter as at Pompeii: masonry under lime, a top of broken marble, four jars sunk in it, a wing to the back.
parts.stall_jars = () => lods(q => {
  const s = new Shape(), rnd = rng(41), H = .92, wall = m => q ? m : warp(split(m, .62), (x, y, z) => [x + .02 * noise(x * 3, y * 3, z * 3, 5), y, z + .025 * noise(x * 3, y * 3, z * 3, 9)], 45);
  const lime = hue(T.plaster, (c, x, y, z, nx, ny, nz) => { const k = smooth(.02, .12, fbm(x * 1.6, y * 1.6, z * 1.6, 77, 3) - .1 + .25 * smooth(.35, 0, y)); into(c, [.6, .54, .47], k * .4); }, (c, x, y, z, nx, ny, nz) => { if (y > .12 && y < .16 + .012 * noise(x * 9, 0, z, 2) || y > .7 && y < .725) into(c, [.62, .3, .25], .7); });
  s.add(wall(box(2.9, H - .05, .66, by(q, .015, 0))), 'plaster', { at: [0, 0, .56], tint: lime }); s.add(wall(box(.62, H - .05, 1.12, 0)), 'plaster', { at: [-1.14, 0, -.32], tint: lime });
  // the top: slabs, each a little off
  const slab = (x, z, w, d) => s.add(box(w, .055, d, by(q, .009, 0)), 'marble', { at: [x, H - .05, z], rot: [0, (rnd() - .5) * .02, (rnd() - .5) * .012], tint: hue(T.marble, mul3([1, 1, 1], .86 + rnd() * .22)) });
  if (q === 2) { slab(0, .56, 2.98, .74); slab(-1.14, -.32, .68, 1.1); } else { let x = -1.49; for (const w of [.52, .7, .44, .74, .58]) { slab(x + w / 2, .56, w - .006, .73); x += w; } slab(-1.14, -.1, .69, .6); slab(-1.14, -.63, .67, .48); }
  // the jars' mouths: a lip, and dark below; one still holds its fill, gone to salt; one is broken
  for (const [k, x] of [-.98, -.3, .38, 1.06].entries()) {
    const r = .185, n = by(q, 14, 9, 6); s.add(put(lathe(by(q, [[r + .035, 0], [r + .038, .02], [r + .012, .036], [r - .012, .03], [r - .03, -.01]], [[r + .035, 0], [r + .01, .034], [r - .03, -.01]], [[r + .035, 0], [r, .03]]), n, { hard: 60 }), { at: [x, H + .004, .56] }), 'stone', { tint: clay(k, k) });
    s.add(put(lathe([[0, 0], [r, 0]].reverse().map(p => p), n), { at: [x, H + (k === 1 ? .02 : .0062), .56] }), 'stone', { tint: [.09, .08, .075] }); const lid = flat(...Array.from({ length: n }, (_, j) => { const a = j / n * TAU; return [x + sin(a) * r, H + .0068, .56 + cos(a) * r]; })); s.add(lid, 'stone', { tint: [.1, .09, .08] });
    if (k === 1) heap(s, q, x, H + .008, .56, r - .008, .16, [1.05, .95, .8], 4, n); if (k === 3 && q < 2) s.join(pot(q, 2, .55, { tone: 1 }), { at: [x - .38, H + .005, .72], rot: [0, 2, 0] });
  }
  // three steps for cups on the wing, a few still there
  if (q < 2) for (let j = 0; j < 3; j++) s.add(box(.6, .12, .2, by(q, .01, 0)), 'marble', { at: [-1.14, H + .005 + j * .12, -.46 - j * .17], tint: T.marble }); else s.add(box(.6, .3, .45), 'marble', { at: [-1.14, H, -.62], tint: T.marble });
  if (!q) for (const [x, j, k] of [[-1.3, 0, .3], [-1.12, 0, .34], [-.95, 1, .3], [-1.28, 1, .36], [-1.1, 2, .42], [-.96, 2, .3]]) s.join(pot(1, k > .33 ? 1 : 2, k, { tone: j, seed: j + 3, n: 7 }), { at: [x, H + .125 + j * .12, -.46 - j * .17], rot: [0, x * 9, 0] });
  // at the back amphorae lean on a rail; over all of it what is left of an awning
  plank(s, [-.62, .74, -.88], [1.5, .7, -.86], .05, .08, rnd, q); for (const x of [-.2, .55, 1.38]) if (q < 2) plank(s, [x, 0, -.93], [x, .72, -.88], .05, .06, rnd, q);
  for (let k = 0; k < by(q, 5, 4, 2); k++) s.join(pot(q || (k % 2 ? 0 : 1), 0, .92 + rnd() * .12, { tone: k, seed: k, n: by(q, 9, 7, 5) }), { at: [q === 2 ? .1 + k * .8 : -.4 + k * .42, 0, -.68 + rnd() * .04], rot: [-.17, rnd(), (rnd() - .5) * .1] });
  const post = [[-1.42, .93], [1.43, .93], [1.45, -.93], [-1.44, -.95]], top = [2.2, 2.32, 2.62, 2.5]; post.forEach(([x, z], k) => s.add(pole([x, 0, z], [x * .985, top[k], z * .97], .048, .036, q, rnd, .02), 'planks', { tint: T.wood }));
  canopy(s, q, [[-1.44, 2.48, -.94], [1.45, 2.6, -.92], [1.42, 2.3, .95], [-1.41, 2.18, .95]], { sag: .26, seed: 6, tint: linen(6), holes: [[.68, .55, .34], [.2, .85, .2], [.9, .2, .16]] });
  mound(s, q, 1.72, .5, .17, 9, [0, 0, .78]); grit(s, q, 9, rnd, r => [(r() - .5) * 2.9, .03, .95 + r() * .2]);
  return crust(s, q, { seed: 21, most: .06, size: .35, fine: .45 }).shade({ reach: 1.0 });
});

// A cloth seller: a low stage of boards, a ridge between two trestles with lengths thrown over it, bolts, folded stacks.
parts.stall_cloth = () => lods(q => {
  const s = new Shape(), rnd = rng(52), y = .46; deck(s, q, -1.45, 1.45, -.92, .9, y, rnd, 7); if (q < 2) for (const [x, z] of [[-1.36, .82], [0, .84], [1.36, .82], [-1.36, -.84], [0, -.84], [1.36, -.84]]) plank(s, [x, 0, z], [x, y - .02, z], .09, .09, rnd, q, T.dark); plank(s, [-1.46, y - .09, .86], [1.46, y - .1, .87], .05, .14, rnd, q, T.wood); plank(s, [-1.46, y - .1, -.86], [1.46, y - .09, -.88], .05, .14, rnd, q, T.wood);
  if (q < 2) s.add(flat([-1.4, .02, .8], [1.4, .02, .8], [1.4, y - .03, .8], [-1.4, y - .03, .8]), 'planks', { tint: [.16, .15, .14] });
  // two trestles; their legs meet under the ridge
  for (const x of [-1.38, 1.38]) for (const z of [-.86, .12]) s.add(pole([x, 0, z], [x * .985, 2.4, -.37], .046, .036, q, rnd, .015), 'planks', { tint: T.wood }); s.add(pole([-1.62, 2.44, -.37], [1.6, 2.41, -.37], .042, .036, q, rnd, .012), 'planks', { tint: T.wood });
  const lengths = [[-1.3, -.66, 1.72, 1.0, C.linen], [-.72, -.12, 1.3, 1.5, C.madder], [-.06, .62, 1.86, .8, C.linen], [.6, 1.0, 1.05, 1.2, C.ochre], [.98, 1.34, 1.6, 1.0, C.indigo]];
  lengths.forEach(([x0, x1, a, b, c], k) => (q < 2 || k !== 3) && thrown(s, q, { x0, x1, y: 2.44, z: -.37, a, b, seed: k + 2, tint: linen(k + 4, c), folds: 1.4 + k % 3 * .5, deep: .05, sway: .22 }));
  // folded stacks; bolts leaning in the corner
  const folded = (x, z, n, w, d, yaw) => { let h = y + .018; const sag = (X, Z) => .022 * ((X / w * 2) ** 2 + (Z / d * 2) ** 2) * (1 - q * .5); n = by(q, n + 2, 2, 1); for (let k = 0; k < n; k++) { const t = by(q, .034 + rnd() * .022, .13, .26), W = w * (.88 + rnd() * .16), D = d * (.86 + rnd() * .16), sd = rnd() * 90, m = q ? box(W, t, D) : box(W, t, D, t * .42); s.add(warp(m, (X, Y, Z) => [X + .012 * noise(X * 7, k, Z * 7, 3), Y - sag(X, Z) * smooth(0, .02, h - y - .018 + Y) + .012 * noise(X * 6 + sd, 1, Z * 6, 2), Z + .012 * noise(X * 7, k + 5, Z * 7, 9)], 70), 'cloth', { at: [x + (rnd() - .5) * .05, h, z + (rnd() - .5) * .05], rot: [0, yaw + (rnd() - .5) * .14, 0], tint: linen(k + 7, rnd.pick([C.linen, C.madder, C.linen, C.ash, C.indigo, C.linen])) }); h += t * .93; } };
  folded(-1.02, .52, 6, .5, .4, .1); folded(-.36, .58, 4, .52, .42, -.12); folded(.98, .5, 7, .46, .4, .05); if (q < 2) folded(.36, .5, 3, .5, .38, .2);
  for (let k = 0; k < by(q, 4, 2, 0); k++) { const x = 1.24 - k * .15, l = 1.15 + rnd() * .3; s.join(rugRoll(max(q, 1), l, .066, k % 3, k), { at: [x, y + .02, -.5 - k * .02], rot: [-.14, 0, -.1 - rnd() * .06] }); }
  // one length pulled down over the edge, stiff on the ground
  if (q < 2) { const W = .7, H = 1.5, map = (u, v) => { const d = v * H, e = .52; let yy, z; if (d < e) { yy = y + .035 + .02 * sin(u * 9 + v * 5); z = .4 + d; } else if (d < e + .42) { yy = y + .03 - (d - e); z = .93 + .03 * sin(u * 11) + (d - e) * .16; } else { yy = .02 + .03 * abs(sin(u * 8 + d * 6)); z = .99 + (d - e - .42); } return [-.0 + (u - .5) * W + .06 * sin(v * 4), yy, z]; }; cloth(s, torn(map, W, H, by(q, 6, 3), by(q, 13, 6), q ? null : (u, v) => .04 + .05 * noise(u * 9, v * 9, 1, 3) - (1 - v) * H), linen(9, C.madder), { look: (x, yy, z) => [0, 1, z > .8 ? 1 : 0], under: .5 }); }
  mound(s, q, 1.75, 1.25, .2, 13, [0, 0, 0]); grit(s, q, 8, rnd, r => [(r() - .5) * 2.9, .04, .95 + r() * .15]);
  return crust(s, q, { seed: 23, most: .02, size: .35, skip: ['salt', 'gold', 'cloth'] }).shade({ reach: 1.0 });
});

// A seller of bones: two ribs of something from the sea are his posts, more are his wares; a table of skulls and spines.
const rib = (x, z, h, reach, r, q) => tube(Array.from({ length: by(q, 9, 5, 4) }, (_, k, n = by(q, 9, 5, 4) - 1) => { const t = k / n, a = t * 1.9; return [x + reach * (sin(a * .82) - .0) * .5 * -Math.sign(x) * t * 1.6, h * sin(min(PI / 2, t * PI / 2 * 1.02)), z + .06 * sin(t * 5), r * lerp(1, .32, t) * (k === 0 ? 1.15 : 1)]; }), by(q, 7, 5, 3), { tile: .8 });
function beast(q, k = 1) {      // the skull of a long-jawed fish-lizard nobody has named, nose toward +z, foot on the table
  const s = new Shape(), n = by(q, 9, 6, 4), t = T.bone; s.add(put(lathe([[.05, -.2], [.105, -.1], [.12, 0], [.085, .13], [.05, .26], [.036, .42], [.012, .5], [0, .505]], n, { hard: 80 }), { rot: [PI / 2 + .06, 0, 0], scale: [1, 1, 1], at: [0, .1, 0] }), 'bone', { scale: [1, .85, 1], tint: hue(t, (c, x, y, z) => into(c, [.3, .25, .2], .8 * smooth(.02, -.03, y - .05))) });
  if (q < 2) { for (const f of [1, -1]) s.add(lathe([[.034, 0], [.026, .012], [0, .003]], by(q, 7, 5), { hard: 80 }), 'bone', { at: [f * .1, .115, .03], rot: [0, 0, f * -1.25], tint: [.2, .17, .15] }); if (!q) for (let j = 0; j < 7; j++) for (const f of [1, -1]) s.add(tube([[f * (.052 - j * .004), .068, .16 + j * .045, .008], [f * (.054 - j * .004), .02, .165 + j * .045, 0]], 3, { cap: false }), 'bone', { tint: C.bone }); }
  return k === 1 ? s : new Shape().join(s, { scale: k });
}
const vertebra = (s, q, at, k, rot) => { const o = new Shape(); o.add(put(lathe([[0, -.05], [.06, -.05], [.045, 0], [.06, .05], [0, .05]], by(q, 7, 5, 4), { hard: 40 }), { rot: [PI / 2, 0, 0], at: [0, .06, 0] }), 'bone', { tint: T.bone }); if (q < 2) for (const a of [0, 2.1, -2.1]) o.add(tube([[sin(a) * .04, .06 + cos(a) * .04, 0, .02], [sin(a) * .15, .06 + cos(a) * .15, -.03, .006]], 3), 'bone', { tint: T.bone }); s.join(o, { at, rot, scale: k }); };
parts.stall_bones = () => lods(q => {
  const s = new Shape(), rnd = rng(63), y = .84; deck(s, q, -1.32, 1.3, .1, .84, y, rnd, 4); for (const x of [-1.05, 1.05]) for (const f of [-1, 1]) plank(s, [x, 0, .47 + f * .36], [x * .98, y - .03, .47 + f * .13], .06, .07, rnd, q, T.wood);
  if (q < 2) plank(s, [-1.05, .3, .47], [1.05, .32, .47], .05, .07, rnd, q, T.dark);
  // his roof stands on ribs that lean to each other and do not meet
  for (const [x, z, h, w, r] of [[-1.42, .86, 2.5, 1.35, .075], [1.42, .84, 2.42, 1.3, .072], [-1.42, -.86, 2.72, 1.3, .08], [1.42, -.88, 2.6, 1.36, .078]]) s.add(rib(x, z, h, w, r, q), 'bone', { tint: T.bone });
  canopy(s, q, [[-1.1, 2.36, -.92], [1.12, 2.28, -.92], [1.08, 2.1, .95], [-1.06, 2.2, .95]], { sag: .3, seed: 12, tint: linen(12, C.ash), holes: [[.35, .4, .3], [.8, .75, .26]], valance: .2, rag: .09 });
  // on the table: three long skulls, spines like beads, a jaw standing open
  s.join(beast(q, 1.15), { at: [-.92, y + .02, .42], rot: [0, .3, 0] }); s.join(beast(q, .8), { at: [-.38, y + .02, .4], rot: [0, -.18, 0] }); if (q < 2) s.join(beast(q, .62), { at: [-.05, y + .02, .46], rot: [0, .15, .05] });
  for (let k = 0; k < by(q, 7, 4, 2); k++) vertebra(s, q, [.34 + k * by(q, .13, .22, .4), y + .025, .62 + .05 * sin(k * 1.4)], by(q, 1, 1.2, 1.8) * (1 - k * .05), [0, PI / 2 + .3 * sin(k), 0]);
  for (const [x, f] of [[.62, -1], [.98, 1]]) if (q < 2) s.add(tube([[x, y + .02, .22, .03], [x + f * .05, y + .28, .24, .026], [x - f * .02, y + .5, .3, .018], [x - f * .1, y + .62, .38, .004]], by(q, 6, 4)), 'bone', { tint: T.bone });
  // below and behind: great vertebrae, a sheaf of ribs leaning on the back, long bones hung from a string
  vertebra(s, q, [-.78, 0, .98], 2.5, [0, .4, 0]); if (q < 2) vertebra(s, q, [.86, 0, 1.0], 1.9, [.1, -.6, 0]);
  for (let k = 0; k < by(q, 6, 3, 1); k++) { const x = -.95 + k * by(q, .3, .6, 1); s.add(tube([[x, 0, -.5, .034], [x + .04, .6, -.68, .036], [x + .1, 1.15, -.82, .028], [x + .24, 1.55, -.84, .008]], by(q, 6, 4, 3)), 'bone', { tint: T.bone }); }
  s.add(rope([-1.12, 1.86, .9], [1.1, 1.78, .9], .14, by(q, 10, 5, 2), .009), 'straw', { tint: T.rope });
  if (q < 2) for (let k = 0; k < by(q, 9, 4); k++) { const t = (k + .6) / by(q, 9, 4) * .95, p = sagging([-1.12, 1.86, .9], [1.1, 1.78, .9], .14, t), l = .16 + rnd() * .26, r = .011 + rnd() * .006; s.add(tube([[p[0], p[1] + .02, p[2], r * .7], [p[0], p[1] - .06, p[2], r * 1.7], [p[0] + .01, p[1] - .09, p[2], r], [p[0] + (rnd() - .5) * .04, p[1] - .06 - l * .9, p[2], r], [p[0], p[1] - .06 - l, p[2], r * 1.8]], by(q, 5, 3)), 'bone', { tint: T.bone, sway: (x, yy) => .3 * (p[1] - yy) }); }
  mound(s, q, 1.7, 1.2, .19, 17); grit(s, q, 8, rnd, r => [(r() - .5) * 2.6, .05, .9 + r() * .25]);
  return crust(s, q, { seed: 25, most: .06, size: .3 }).shade({ reach: 1.0 });
});

// The lantern seller, hung full. His light (stall_lanterns_lit) is two out of three of what hangs there.
lamp('stall_lanterns', q => {
  const L = two(), s = L.d, rnd = rng(74), y = .8; deck(s, q, -1.4, 1.4, -.02, .62, y, rnd, 4); if (q < 2) { for (const x of [-1.3, 1.3]) for (const z of [.05, .55]) plank(s, [x, 0, z], [x, y, z], .07, .07, rnd, q); for (let k = 0; k < by(q, 9, 3); k++) { const N = by(q, 9, 3), x = lerp(-1.3, 1.3, (k + .5) / N); if (k === 6 && !q) continue; plank(s, [x, .06 + rnd() * .03, .585], [x + (rnd() - .5) * .02, y - .02, .59], 2.6 / N - .01, .022, rnd, q, T.wood); } } else s.add(box(2.7, .78, .1), 'planks', { at: [0, 0, .5], tint: T.wood });
  // four posts carry a flat roof of boards; two rails under it, bare of anything but hooks
  const P = [[-1.42, .88, 2.42], [1.42, .88, 2.48], [1.42, -.88, 2.62], [-1.42, -.88, 2.56]]; for (const [x, z, h] of P) s.add(pole([x, 0, z], [x, h, z], .05, .04, q, rnd, .015), 'planks', { tint: T.wood });
  const roofAt = (x, z) => lerp(lerp(2.44, 2.58, (.88 - z) / 1.76), lerp(2.5, 2.64, (.88 - z) / 1.76), (x + 1.42) / 2.84); for (let k = 0; k < by(q, 9, 4, 1); k++) { const N = by(q, 9, 4, 1), x = lerp(-1.56, 1.56, (k + .5) / N); if (!q && (k === 5)) continue; plank(s, [x, roofAt(x, 1.06), 1.06 + rnd() * .08], [x + (rnd() - .5) * .03, roofAt(x, -1.04) + (k === 2 ? .05 : 0), -1.04 - rnd() * .06], 3.12 / N - .015, .026, rnd, q); }
  for (const [z, g] of [[.7, 0], [-.1, .05]]) plank(s, [-1.4, 2.36 + g, z], [1.4, 2.42 + g, z], .045, .06, rnd, q);
  if (q < 2) for (let k = 0; k < by(q, 8, 5); k++) { const N = by(q, 8, 5), x = lerp(-1.5, 1.5, (k + .5) / N), w = 3 / N; cloth(s, torn((u, v) => [x + (u - .5) * w * .96, roofAt(x, 1.05) - .02 - v * (.2 + .1 * noise(k * 3, 1, 1, 5)) * (1 - .35 * abs(u - .5) * 2), 1.08 + .02 * sin(u * 5 + k)], w, .25, 2, 1), linen(k, k % 2 ? C.madder : C.linen), { look: () => [0, 0, 1], under: .6, sway: .1 }); }
  // the wares: great ones, six-sided ones, small ones, on three heights
  const hang = (o, x, top, drop, z, yaw, off) => { if (drop > .01) s.add(tube([[x, top, z, .0045], [x, top - drop, z, .0045]], 3, { cap: false }), 'straw', { tint: T.rope }); s.join(o.d, { at: [x, top - drop, z], rot: [0, yaw, 0] }); if (!off) L.g.join(o.g, { at: [x, top - drop, z], rot: [0, yaw, 0] }); };
  const near = max(q, 1), small = (k, kk) => little(q, k, kk); hang(globeLantern(near), -.92, 2.36, .06, .7, .3); hang(hexLantern(near, { k: 1.25 }), -.36, 2.37, .2, .7, .2); hang(hexLantern(near), 1.12, 2.39, .16, .7, .5, true);
  const wares = [[.0, .08, .7, 1], [.28, .34, .7, 0], [.54, .1, .7, 2], [.8, .3, .7, 1], [-.62, .1, .7, 2], [-1.22, .42, .7, 0], [-1.1, .1, -.1, 0], [-.72, .32, -.1, 1], [-.36, .08, -.1, 2], [.02, .3, -.1, 0], [.4, .06, -.1, 1], [.74, .28, -.1, 2], [1.1, .1, -.1, 1]];
  wares.slice(0, by(q, 13, 13, 8)).forEach(([x, d, z, k], j) => hang(small(k, 1.25 + rnd() * .5), x, 2.37 + x * .02 + (z < 0 ? .05 : 0), d, z, rnd() * 6, j % 4 === 3));
  // on the counter and on the ground
  const stand = (o, x, yy, z, h, yaw, tilt, off) => { const how = { at: [x, yy + h, z], rot: [0, yaw, tilt] }; s.join(o.d, how); if (!off) L.g.join(o.g, how); };
  stand(hexLantern(near, { k: 1.1, hook: false }), -.98, y + .02, .3, .49, .3, 0, false); if (q < 2) { stand(small(0, 1.5), -.45, y + .02, .36, .4, 1, 0, true); stand(small(0, 1.3), .1, y + .015, .2, .34, 2, 0, false); s.join(little(q, 1, 1.5).d, { at: [.86, y + .12, .3], rot: [0, .5, 1.45] }); s.join(hexLantern(1, { k: 1.2 }).d, { at: [1.02, .13, 1.0], rot: [0, .9, 1.5] }); }
  mound(s, q, 1.72, 1.15, .18, 19); grit(s, q, 8, rnd, r => [(r() - .5) * 2.7, .04, .85 + r() * .25]);
  crust(s, q, { seed: 27, most: .05, size: .35, fine: .5, skip: ['salt', 'gold', 'verdigris', 'bone', 'straw', 'cloth'] }); return L;
}, { reach: .9, bias: .01 });

// The spice seller: trays on a stepped bank, each with its cone. All of it is salt now; only the feet remember a colour.
const SPICE = [[1.05, .62, .22], [.98, .4, .22], [.72, .24, .18], [1.0, .82, .5], [.62, .5, .34], [.9, .5, .38], [.5, .46, .4]];
parts.stall_spice = () => lods(q => {
  const s = new Shape(), rnd = rng(85), rows = [[.42, .62], [.66, .16], [.92, -.3]];
  rows.forEach(([y, z], j) => { deck(s, q, -1.4, 1.4, z - .24, z + .24, y, rnd, 2); if (q < 2) plank(s, [-1.4, y * .5, z + .2], [1.4, y * .5, z + .2], .022, y * .86, rnd, q, T.dark); for (const x of [-1.34, 1.34]) if (q < 2) plank(s, [x, 0, z - .1], [x, y, z - .1], .06, .09, rnd, q); });
  if (q === 2) s.add(beam([-1.35, .4, -.05], [1.35, .4, -.05], .9, .8, { rnd, caps: 2, chew: 0 }), 'planks', { tint: T.dark });
  rows.forEach(([y, z], j) => { const n = by(q, 5, 5, 3); for (let k = 0; k < n; k++) { const x = lerp(-1.14, 1.14, n > 1 ? k / (n - 1) : .5) + (rnd() - .5) * .05, r = .2 + rnd() * .025, h = .22 + rnd() * .12, tone = SPICE[(k * 3 + j * 2) % 7], m = by(q, 13, 8, 5); if (j === 0 && k === 3 && !q) { s.join(basket(1, .17, .1, 5, { tint: C.rope }), { at: [x + .1, y + .1, z + .1], rot: [1.1, .4, 0] }); heap(s, q, x, y + .018, z + .02, .24, .1, tone, k); continue; }
    if (q < 2) s.add(lathe(by(q, [[r * .8, 0], [r, .055], [r * 1.05, .07], [r * .93, .055]], [[r * .8, 0], [r * 1.04, .07], [r * .93, .045]]), m, { tile: .4 }), 'straw', { at: [x, y + .018, z], tint: hue(C.rope, grain(.3, .15)) }); heap(s, q, x, y + .06, z, r * .96, h, tone, k + j * 5, m);
    if (!q && k % 2 === 0) s.add(tube([[x + .05, y + .1 + h * .5, z + .05, .012], [x + .13, y + .2 + h * .62, z + .1, .008]], 4), 'planks', { tint: T.wood }); } });
  // a balance on the top step; two leaning posts and a peaked awning in faded bands
  if (q < 2) s.join(balance(q, .8), { at: [.55, .94, -.3], rot: [0, .3, 0] });
  const P = [[-1.42, .96, 1.98], [1.42, .96, 2.06], [1.42, -.9, 2.3], [-1.42, -.9, 2.24]]; for (const [x, z, h] of P) s.add(pole([x, 0, z], [x * .98, h, z], .046, .036, q, rnd, .02), 'planks', { tint: T.wood });
  canopy(s, q, [[-1.4, 2.22, -.94], [1.4, 2.28, -.94], [1.39, 2.04, 1.0], [-1.39, 1.96, 1.0]], { sag: .2, seed: 15, tint: stripes(C.linen, C.madder, 1.6, 0, 15), holes: [[.24, .5, .28], [.62, .3, .16]], valance: .3, nu: by(q, 16, 7, 3) });
  mound(s, q, 1.72, 1.2, .2, 23); grit(s, q, 10, rnd, r => [(r() - .5) * 2.7, .05, .92 + r() * .2]);
  return crust(s, q, { seed: 29, most: -.02, size: .35, skip: ['salt', 'gold', 'verdigris', 'straw'] }).shade({ reach: .9 });
});

// A stall the water threw down: one post still stands, the roof lies on the counter, the wares are out on the ground.
parts.stall_crushed = () => lods(q => {
  const s = new Shape(), rnd = rng(96); const top = new Shape(); deck(top, q, -1.35, 1.2, -.36, .36, 0, rnd, 4); if (q < 2) for (const x of [-1.1, 1.0]) plank(top, [x, -.05, -.34], [x, -.05, .34], .06, .07, rnd, q, T.dark); s.join(top, { at: [-.05, .44, .12], rot: [.1, .06, -.34] });
  plank(s, [-1.18, 0, -.12], [-1.12, .84, -.1], .08, .08, rnd, q); if (q < 2) { plank(s, [-1.2, 0, .42], [-1.16, .8, .36], .08, .08, rnd, q); plank(s, [.62, .05, .7], [1.45, .04, .46], .075, .08, rnd, q, T.wood, { chew: .08 }); }
  s.add(pole([-1.4, 0, -.82], [-1.3, 2.35, -.86], .05, .038, q, rnd, .02), 'planks', { tint: T.wood }); s.add(pole([1.3, 0, -.8], [1.02, .95, -.62], .05, .046, q, rnd, .02), 'planks', { tint: T.wood }); s.add(pole([1.16, .98, -.56], [-.1, .08, .98], .046, .036, q, rnd, .03), 'planks', { tint: T.wood });
  // the roof's cloth, still tied to the one post, over all of it down to the ground
  const W = 2.9, H = 2.5, map = (u, v) => { const x = -1.34 + u * 2.85 - v * .15, z = -.88 + v * 2.0, high = 2.26 * Math.pow(1 - clamp(Math.hypot(u, v * .8) * 1.05), 1.35), over = .52 - .3 * (x + .05) * .9; let y = max(high, .06 + (z < .62 ? max(0, over) * smooth(.75, .3, z) : 0), .62 * Math.exp(-((x - 1.0) ** 2 + (z + .5) ** 2) * 4)); y += .03 * sin(u * 13 + v * 5) + .05 * noise(u * 5, v * 5, 1, 4); return [x, max(.018, y), z]; };
  const m = torn(map, W, H, by(q, 17, 8, 4), by(q, 14, 7, 3), q === 2 ? null : (u, v) => max(.34 - Math.hypot((u - .32) * W, (v - .66) * H) + .22 * noise(u * 9, v * 9, 1, 6), .3 - Math.hypot((u - .74) * W, (v - .3) * H) + .2 * noise(u * 9, v * 9, 2, 8), .07 * (.6 + noise(u * 12, v * 12, 3, 4)) - min(u * W + .1, (1 - u) * W, v * H, (1 - v) * H))); cloth(s, m, linen(31), { under: .55 });
  if (!q) for (const [u, v] of m.cut) if (rnd() < .14) s.add(tuft(map(u, v), [0, -1, .3], 1, .12 + rnd() * .2, .4, .014, rnd), 'cloth', { tint: linen(31), sway: .3 });
  // spilled: jars, a tray, cones trodden flat, a lantern that will not burn again
  s.join(pot(q, 1, .8, { tone: 1, seed: 4 }), { at: [.7, .2, .98], rot: [1.45, 1.2, 0] }); s.join(pot(q, 0, .85, { tone: 0, seed: 6 }), { at: [-.95, .16, 1.0], rot: [1.52, -1.1, 0] }); if (q < 2) { s.join(pot(q, 2, .7, { tone: 2 }), { at: [1.36, .1, .1], rot: [1.45, 2.6, 0] }); s.join(little(1, 0, 1.6).d, { at: [.05, .12, 1.06], rot: [0, .4, 1.5] }); for (let k = 0; k < by(q, 6, 2); k++) s.join(crumb(.1 + rnd() * .1, rnd, k), { at: [.2 + rnd() * .9, .02, .8 + rnd() * .35], rot: [0, rnd() * 6, 0] }); }
  mound(s, q, 1.7, 1.25, .26, 27); heap(s, q, .1, .02, .85, .34, .13, SPICE[1], 3); grit(s, q, 14, rnd, r => [(r() - .5) * 3, .04, (r() - .4) * 2]);
  return crust(s, q, { seed: 31, most: -.08, size: .35 }).shade({ reach: .9 });
});

/* ---------------------------------------------------------------- over the lanes: awnings, rags, mats of reed
   Awnings, ropes and strings hang from (0, 0, 0), the height their ropes are tied at on either house, and reach from one
   house to the other along x. */
// half: half the lane; D: metres along it; sag: how deep the belly hangs; loose: a corner that has torn off.
function awning(q, { half, D, sag, seed, tint, holes, slits = [], nu, nv, belly = [.45, .55], loose = null, strips = 7, ties = 4 }) {
  const s = new Shape(), rnd = rng(seed), W = (half - .32) * 2, H = D, bow = (u, v) => { const e = 4 * u * (1 - u), f = 4 * v * (1 - v), g = Math.exp(-(((u - belly[0]) * W) ** 2 + ((v - belly[1]) * H) ** 2) / (W * .38)); return sag * (e * (.55 + .2 * f) + g * .42 * Math.sqrt(e * f)); };
  const at = (u, v) => {
    const tie = abs(sin(v * PI * (ties - 1))), edge = 1 - 4 * u * (1 - u), fold = q === 2 ? 0 : (.05 * sin(v * 21 + u * 5 + seed) + .035 * sin(v * 37 - u * 4)) * (.35 + edge) + .09 * noise(u * W * .8, v * H * .8, seed, seed);
    let x = (u - .5) * W, y = -.16 - bow(u, v) - edge * edge * tie * .13 + fold, z = (v - .5) * H + .05 * noise(u * 6, v * 3, 3, seed);
    if (loose) { const k = smooth(loose.from, 1.02, (loose.u ? u : 1 - u) * .56 + (loose.v ? v : 1 - v) * .56); y -= loose.drop * k * k; x -= (loose.u ? 1 : -1) * k * loose.drop * .42; z -= (loose.v ? 1 : -1) * k * loose.drop * .2; }
    return [x, y, z];
  };
  const field = (u, v) => { let d = -9; const X = u * W, Z = v * H, n = noise(X * 1.7, Z * 1.7, seed, seed + 2), f = noise(X * 5, Z * 5, seed, seed + 3); for (const [a, b, r, l = 1] of holes) d = max(d, r - Math.hypot((u - a) * W / l, (v - b) * H) + r * (.55 * n + .3 * f)); for (const [a, b, len, w] of slits) d = max(d, min(w * (1 - ((v - b) * H / len) ** 2), len) - abs((u - a) * W + .12 * sin(v * 14))); return max(d, .12 * (.55 + n + .7 * f) - min(v * H, (1 - v) * H), .035 + .05 * f - min(u * W, (1 - u) * W)); };
  const m = torn(at, W, H, nu, nv, field); cloth(s, m, tint, { under: .95 });
  // ropes: at each tie to the wall, and one sewn along both hems
  for (const f of [-1, 1]) for (let k = 0; k < ties; k++) { const v = clamp(k / (ties - 1), .02, .98), p = at(f > 0 ? 1 : 0, v); if (loose && (loose.u ? f > 0 : f < 0) && (loose.v ? k === ties - 1 : k === 0)) continue; s.add(rope([p[0] - f * .06, p[1], p[2]], [f * (half + .06), .02 + (rnd() - .5) * .12, p[2] + (rnd() - .5) * .3], .03, by(q, 3, 1), by(q, .013, .016, .022), 3), 'straw', { tint: T.rope }); }
  if (q < 2) for (const v of [0, 1]) if (!loose || v !== loose.v) s.add(tube(Array.from({ length: by(q, 13, 7) }, (_, k) => { const p = at(k / by(q, 12, 6), v ? .985 : .015); return [p[0], p[1] - .004, p[2], .012]; }), 3, { cap: false, tile: .2 }), 'straw', { tint: T.rope });
  // strips and threads hang from every tear
  if (q < 2) {
    const cut = m.cut.filter(([u, v]) => field(u, v) > -.2);
    for (let k = 0; k < by(q, strips, 4) && cut.length; k++) { const [u, v] = cut[Math.floor(rnd() * cut.length)], p = at(u, v), l = .35 + rnd() * .85, w = .05 + rnd() * .09, a = rnd() * PI, t = rnd() * 9; cloth(s, sheet((g, h) => [p[0] + cos(a) * (g - .5) * w * (1 - h * .6) + .06 * sin(h * 5 + t) * h, p[1] + .02 - h * l, p[2] + sin(a) * (g - .5) * w * (1 - h * .6) + .06 * cos(h * 4 + t) * h], 1, by(q, 4, 2), { width: w, height: l, double: false }), tint, { look: () => [sin(a), 0, cos(a)], under: .8 }); }
    if (!q) for (const [u, v] of m.cut) if (rnd() < .2) s.add(tuft(at(u, v), [0, -1, 0], 1, .1 + rnd() * .3, .35, .008 + rnd() * .014, rnd), 'cloth', { tint });
    // the sea left its salt in the belly: a crust on top, thorns where it dripped through
    crust(s, q, { seed: seed + 3, most: -.06, size: .8, skip: ['straw', 'salt'] });
    for (let k = 0; k < by(q, 22, 7); k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * .95, u = belly[0] + cos(a) * d / W, v = belly[1] + sin(a) * d / H; if (field(u, v) > -.06) continue; const p = at(u, v); s.add(thorn([p[0], p[1] - .005, p[2]], (.1 + rnd() * .42) * (1.1 - d * .7), .022 + rnd() * .018, by(q, 5, 3)), 'salt', { tint: C.salt }); }
  }
  return wave(s.shade({ reach: 1.4, dark: .5, ground: false }), (x, y, z) => { const e = clamp(1 - (x / half) ** 2), d = bow(clamp(x / W + .5), clamp(z / H + .5)); return .42 * e + (e > 0 ? .3 * max(0, -y - .2 - d) : 0); });
}
const madderBands = (w, seed) => (...p) => { const t = p[0] / w + .15 * noise(p[0], p[2], 1, 4), b = abs(((t % 1) + 1) % 1 - .5) < .2; return hue(b ? C.madder : C.linen, grain(.2, .6, seed), patch([1.75, 1.76, 1.85], .8, .9, seed + 5, -.12, .35), patch([.98, .92, .88], .5, 1.1, seed + 9, .1, .5))(...p); };
parts.awning_6 = () => lods(q => awning(q, { half: 3, D: 4.6, sag: .95, seed: 11, tint: linen(11), nu: by(q, 17, 9, 6), nv: by(q, 14, 8, 4), holes: q === 2 ? [[.72, .28, .6]] : [[.72, .28, .5, 1.2], [.2, .72, .24], [.3, .2, .15], [.86, .8, .2]], slits: q === 2 ? [] : [[.55, .74, .75, .07]] }));
parts.awning_9 = () => lods(q => awning(q, { half: 4.5, D: 7.2, sag: 1.35, seed: 27, tint: madderBands(2.1, 27), nu: by(q, 22, 11, 7), nv: by(q, 17, 9, 5), belly: [.4, .46], ties: 5, strips: 11, loose: { u: 1, v: 1, from: .72, drop: 2.6 }, holes: q === 2 ? [[.66, .3, .9]] : [[.67, .3, .8, 1.3], [.2, .7, .4], [.24, .2, .26], [.5, .82, .22], [.9, .5, .24]], slits: q === 2 ? [] : [[.45, .2, .9, .08], [.8, .62, .7, .07]] }));

// Two ropes across a lane with rags and small tin suns tied to them, for luck. Hung like an awning.
parts.rag_rope_6 = () => lods(q => {
  const s = new Shape(), rnd = rng(37), lines = [[[-3.05, 0, -.5], [3.05, -.22, .1], .42], [[-3.05, -.3, .5], [3.05, .02, .35], .5]];
  for (const [a, b, sag] of lines) {
    s.add(rope(a, b, sag, by(q, 14, 7, 4), by(q, .012, .013, .017), 3), 'straw', { tint: T.rope }); const n = 13;
    for (let k = 0; k < n; k++) {
      const t = (k + .3 + rnd() * .5) / n, p = sagging(a, b, sag, t), l = .24 + rnd() * .42, w = by(q, 1, 1.05, 1.9) * (.1 + rnd() * .14), c = rnd.pick([C.linen, C.madder, C.linen, C.ash, C.linen, C.indigo]), ph = rnd() * 9; if (q === 2 && k & 1) continue;
      if (q < 2 && k % 5 === 3) {
        s.add(tube([[...p, .003], [p[0], p[1] - .12, p[2], .003]], 3, { cap: false }), 'straw', { tint: T.rope }); const m = empty(), N = by(q, 7, 5), P = (g, r) => [p[0] + sin(g) * r, p[1] - .19 + cos(g) * r, p[2]];
        for (let e = 0; e < N; e++) { const g = e / N * TAU, h = (e + 1) / N * TAU, f = [[p[0], p[1] - .19, p[2] + .008], P(h, .042), P((g + h) / 2, .078), P(g, .042)]; face(m, f); face(m, f.map(v => [v[0], v[1], 2 * p[2] - v[2]]).reverse()); } s.add(m, 'gold', { tint: T.gold }); continue;
      }
      cloth(s, torn((u, v) => [p[0] + (u - .5) * w * (1 - .25 * v), p[1] + .015 - v * l - .02 * abs(u - .5), p[2] + .05 * sin(u * 4 + v * 5 + ph) * v], w, l, by(q, 2, 1), by(q, 4, 2, 1), q ? null : (u, v) => v * l - l * (.72 + .28 * sin(u * 9 + ph)), .3), linen(k + 3, c), { look: () => [0, 0, 1], under: .85 });
    }
  }
  if (q < 2) for (let k = 0; k < by(q, 9, 3); k++) { const [a, b, g] = lines[k % 2], p = sagging(a, b, g, .1 + rnd() * .8); s.add(thorn(p, .06 + rnd() * .1, .011, 3), 'salt', { tint: C.salt }); }
  return wave(s.shade({ reach: .4, dark: .5, ground: false }), (x, y) => { const e = clamp(1 - (x / 3.05) ** 2); return .4 * e + .8 * clamp(-y - .12 - .47 * e, 0, .7); });
});

// Reed mats on poles, 4 m across the lane and 6 along it: the light falls through in bars. One may walk under it (2.6 m).
parts.reed_roof = () => lods(q => {
  const s = new Shape(), rnd = rng(43), X = 1.82, Z = 2.82, top = (x, z) => 2.72 + .05 * sin(z * 1.7) - .1 * (1 - (x / 2) ** 2) + .06 * noise(z * .7, x, 1, 4) + (z > 1.6 && x > 0 ? -.16 * (z - 1.6) * x / 2 : 0), reed = hue([1.18, 1.26, 1.62], grain(.35, .3), patch([1.75, 1.78, 1.95], .6, .5, 8, 0, .4));
  for (const x of [-X, X]) for (const z of [-Z, 0, Z]) s.add(pole([x * 1.02, 0, z], [x, top(x, z) - .1, z * .99], .058, .046, q, rnd, .025), 'planks', { tint: T.wood });
  const n0 = by(q, 6, 3, 2); for (const x of [-X, 0, X]) s.add(tube(Array.from({ length: n0 }, (_, k) => { const z = lerp(-Z - .12, Z + .12, k / (n0 - 1)); return [x, top(x, z) - .05, z, .04]; }), by(q, 5, 4, 3), { cap: q < 2 }), 'planks', { tint: T.wood });
  if (q < 2) for (const z of [-Z, Z]) s.add(tube([[-X - .1, top(-X, z) - .1, z, .036], [0, top(0, z) - .1, z, .038], [X + .1, top(X, z) - .1, z, .036]], by(q, 5, 4)), 'planks', { tint: T.wood });
  // flat reeds in bundles of three with a hand's breadth of air between: the low sun comes through and lies in bars below
  const lay = [], step = .425; for (let k = 0; k < 14; k++) for (let j = 0; j < 3; j++) lay.push([-2.92 + k * step + j * .092, k]);
  if (q === 2) { for (let k = 0; k < 14; k++) { const z = -2.92 + k * step + .092; if (k !== 9) s.add(sheet((u, v) => [(u - .5) * 4.1, top((u - .5) * 4.1, z) + .01, z + (v - .5) * .27], 1, 1, { width: 4, height: .27 }), 'straw', { tint: reed }); } return s.shade({ reach: 1.5, dark: .5 }); }
  for (const [n, [z0, k]] of lay.entries()) {
    if (q && n % 3 === 2) continue; const z = z0 + (rnd() - .5) * .03 + (q ? .046 : 0), hole = k === 9 || k === 2 && n % 3 === 0, cut = rnd(), at = rnd(), skew = (rnd() - .5) * .09; let a = -2.04 - rnd() * .12, b = 2.04 + rnd() * .12; if (hole && cut < .75) { cut < .38 ? b = -.1 - at * .7 : a = .2 + at * .8; if (at < .3) continue; }
    const w = by(q, .066 + rnd() * .018, .12), P = t => { const x = lerp(a, b, t); return [x, top(x, z) + .012 + (n % 3) * .004, z + skew * (t - .5)]; }, g = by(q, 3, 1); for (let e = 0; e < g; e++) s.add(beam(P(e / g), P((e + 1) / g), w, .013, { caps: q ? 0 : (e === 0 ? 1 : 0) | (e === g - 1 ? 2 : 0), rnd }), 'straw', { tint: (...p) => mul3(reed(...p), .78 + .44 * ((n * .618) % 1)) });
  }
  // some have slipped and hang
  if (!q) { for (const [x, z, l, g] of [[.55, 1.2, 1.1, .3], [.2, 1.0, .8, -.5], [-1.2, -1.9, .6, .4], [.95, .92, .55, .1]]) s.add(tube([[x, top(x, z), z, .02], [x + g * .3, top(x, z) - l * .5, z + .04, .02], [x + g * .5, top(x, z) - l, z + .05, .016]], 3, { tile: .3 }), 'straw', { tint: reed, sway: .25 }); for (let k = 0; k < 10; k++) s.add(tuft([(rnd() - .5) * 3.9, 2.66, (rnd() < .5 ? -1 : 1) * 2.95], [0, -1, .3], 1, .3, .3, .008, rnd), 'straw', { tint: reed, sway: .4 }); }
  for (const x of [-X, X]) for (const z of [-Z, 0, Z]) mound(s, q + 1, .26, .24, .1, 3 + x + z, [x * 1.02, 0, z]);
  return s.shade({ reach: 1.2, dark: .42 });
});

/* ---------------------------------------------------------------- what lies on the market's floor */
// An awning that came down with its poles over something nobody has looked at.
parts.canopy_fallen = () => lods(q => {
  const s = new Shape(), rnd = rng(58), W = 4.3, H = 3.3, L = (x, z, a, b, h0, h1, w) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); return lerp(h0, h1, t) * Math.exp(-((d / w) ** 1.6)); };
  const B = (x, z, cx, cz, hx, hz, h, w) => h * smooth(w, 0, Math.hypot(max(0, abs(x - cx) - hx), max(0, abs(z - cz) - hz))), under = (x, z) => B(x, z, -.72, -.25, .36, .3, .86, .75), top = (x, z) => max(under(x, z), B(x, z, .8, .42, .3, .26, .5, .62), L(x, z, [-1.9, .9], [1.3, -1.1], .34, 1.02, .4), L(x, z, [-1.5, -1.3], [.9, 1.3], .1, .4, .3), .02) + .035 * (1 + noise(x * 2.2, z * 2.2, 1, 5)) + .022 * sin(x * 9 + z * 4) * smooth(.05, .4, under(x, z) + .2);
  const map = (u, v) => { const x = (u - .5) * W + .1 * noise(u * 3, v * 3, 1, 9), z = (v - .5) * H + .1 * noise(u * 3, v * 3, 2, 9); return [x, max(.012, top(x, z) - .03 * smooth(.4, .5, max(abs(u - .5), abs(v - .5)))), z]; };
  const m = torn(map, W, H, by(q, 21, 10, 5), by(q, 17, 8, 4), q === 2 ? null : (u, v) => { const x = (u - .5) * W, z = (v - .5) * H, n = noise(x * 3, z * 3, 1, 6); return max(.3 - Math.hypot(x - .15, (z + .4) * 1.4) + .25 * n, .2 - Math.hypot(x + 1.5, z - .7) + .2 * n, .16 * (.7 + 1.2 * noise(x * 1.7, z * 1.7, 5, 3)) - min(min(u, 1 - u) * W, min(v, 1 - v) * H)); }); cloth(s, m, stripes(C.linen, C.madder, 1.3, 0, 58), { under: .6 });
  s.add(pole([-2.1, .06, 1.02], [1.5, .98, -1.22], .046, .04, q, rnd, .02), 'planks', { tint: T.wood });
  if (q < 2) { s.add(pole([1.45, .05, 1.42], [.4, .3, .3], .045, .04, q, rnd, .02), 'planks', { tint: T.wood }); s.add(rope([1.5, .96, -1.22], [2.0, .02, -1.5], .1, by(q, 5, 2), .012), 'straw', { tint: T.rope }); s.add(tube([[1.98, .02, -1.5, .012], [2.12, .015, -1.2, .012], [1.95, .015, -.9, .012], [2.1, .015, -.66, .012]], 3, { cap: false }), 'straw', { tint: T.rope }); }
  // what shows beside it: the corner of a crate under the tear, a jar that rolled clear
  s.join(crate(max(q, 1), .7, .78, .6, 5, { sun: false }), { at: [-.72, 0, -.25] }); if (q < 2) s.join(pot(q, 1, .62, { tone: 1 }), { at: [1.35, .17, .98], rot: [1.5, .8, 0] });
  if (!q) for (const [u, v] of m.cut) if (rnd() < .12) s.add(tuft(map(u, v), [0, -.4, 1], 1, .1 + rnd() * .16, .5, .012, rnd, 0), 'cloth', { tint: C.linen });
  mound(s, q, 2.15, 1.65, .16, 33); return crust(s, q, { seed: 33, most: -.16, size: .4 }).shade({ reach: .8 });
});
parts.jars_spilled = () => lods(q => {
  const s = new Shape(), rnd = rng(64); s.join(shard(q, 1, 1.15, (u, v) => .13 - Math.hypot((((u + .75) % 1) - .5) * 1.4, (v - .35) * .7) + .03 * sin(u * 40), { tone: 0, seed: 3 }), { at: [-.36, .28, -.12], rot: [1.42, .55, 0] }); s.join(pot(q, 0, 1.0, { tone: 1, seed: 7 }), { at: [.62, .17, -.5], rot: [1.5, 2.2, 0] }); s.join(pot(q, 1, .74, { tone: 2, seed: 9, sealed: true }), { at: [.42, -.02, -.16], rot: [.06, 0, -.09] });
  // what ran out of them has set
  const tongue = (at, yaw, len, wide, seed, tone) => s.add(put(facing(normals(sheet((u, v) => { const a = (u - .5) * 2, b = wide * (.35 + .8 * Math.sqrt(v)) * Math.sqrt(1.02 - v ** 4) * (1 + .3 * noise(v * 4, a, seed, seed)); return [a * b, v > .99 ? 0 : .11 * (1 - a * a) * (1 - v * .75) * (1 + .35 * noise(a * 3, v * 6, 1, seed)), v * len]; }, by(q, 6, 4, 2), by(q, 9, 5, 3), { width: wide * 2, height: len, double: false }), 70), () => [0, 1, 0]), { rot: [0, yaw, 0], at }), 'salt', { tint: (x, y) => mix3(tone, C.salt, smooth(0, .07, y)) });
  tongue([-.18, 0, .22], .5, .95, .27, 3, [.98, .5, .3]); tongue([.3, 0, -.12], -.5, .5, .15, 5, [1.0, .86, .62]); if (!q) for (let k = 0; k < 8; k++) s.join(crumb(.07 + rnd() * .1, rnd, k), { at: [-.6 + rnd() * .5, 0, .05 + rnd() * .4], rot: [0, rnd() * 6, 0] });
  mound(s, q, .95, .72, .12, 35, [.05, 0, -.12]); return crust(s, q, { seed: 35, most: .1, size: .2, from: .35 }).shade({ reach: .5 });
});
const coin = (s, q, at, n = 1, tilt = 0, yaw = 0) => s.add(lathe([[.017, 0], [.017, .0045 * n], [0, .0045 * n]], by(q, 7, 5), { hard: 30 }), 'gold', { at, rot: [tilt, yaw, 0], tint: hue([1.15, 1.05, .9], grain(.3, .05)) });
// The money changer's table, as he left it: stacks, a balance, a box on its side; his stool has fallen.
parts.changer_table = () => lods(q => {
  const s = new Shape(), rnd = rng(71), y = .64; deck(s, q, -.66, .66, -.3, .3, y, rnd, 3); for (const x of [-.5, .5]) for (const f of [-1, 1]) plank(s, [x * 1.04, 0, f * .32], [x, y - .02, f * .1], .05, .06, rnd, q); if (q < 2) plank(s, [-.5, .26, 0], [.5, .27, 0], .04, .07, rnd, q, T.dark);
  // a cloth over it, hanging in front; the sun he swore by is worked into it in gold
  const map = (u, v) => { const d = v * 1.02, x = (u - .5) - .04; return d < .62 ? [x, y + .024 + .006 * sin(u * 14 + v * 9), -.3 + d] : [x * (1 - .06 * (d - .62)), y + .02 - (d - .62), .325 + .02 * sin(u * 17) * (d - .62) * 4]; }; cloth(s, torn(map, 1, 1.02, by(q, 10, 5, 2), by(q, 12, 6, 3), q ? null : (u, v) => .05 + .09 * noise(u * 6, v * 2, 1, 3) - (1 - v) * 1.02), linen(17, C.madder), { look: (x, yy, z) => [0, 1, z > .3 ? 2 : 0], under: .5 });
  if (q < 2) { const m = empty(), N = by(q, 11, 7), c = [-.04, .43, .355], P = (a, r) => [c[0] + sin(a) * r, c[1] + cos(a) * r, c[2]]; for (let k = 0; k < N; k++) { const a = -k / N * TAU, b = -(k + 1) / N * TAU; face(m, [c, P(a, .055), P(b, .055)]); if (!q) face(m, [P(a - .1, .07), P((a + b) / 2, .115), P(b + .1, .07)].reverse()); } s.add(facing(m, () => [0, 0, 1]), 'gold', { tint: T.gold }); }
  s.join(balance(q, .72), { at: [.36, y + .024, -.08], rot: [0, .2, 0] });
  if (!q) { for (let k = 0; k < 9; k++) coin(s, q, [-.44 + (k % 5) * .062, y + .028, -.12 + Math.floor(k / 5) * .066 + rnd() * .01], 2 + Math.floor(rnd() * 8)); for (let k = 0; k < 12; k++) coin(s, q, [-.3 + rnd() * .5, y + .03, .04 + rnd() * .2], 1, (rnd() - .5) * .2); for (let k = 0; k < 17; k++) { const a = rnd() * 2.2 - .3, d = rnd() * .5; coin(s, q, [-.5 + sin(a) * d, .012, .5 + cos(a) * d * .5], 1, (rnd() - .5) * .3, rnd() * 6); } } else if (q === 1) for (let k = 0; k < 3; k++) coin(s, q, [-.4 + k * .1, y + .028, -.1], 9);
  // the strongbox and the stool behind
  s.join(crate(max(q, 1), .42, .26, .3, 9, { lid: false, sun: false }), { at: [-.52, .15, -.62], rot: [0, .5, -1.25] }); if (q < 2) { const st = new Shape(); st.add(box(.34, .045, .34, by(q, .008, 0)), 'planks', { at: [0, .4, 0], tint: T.wood }); for (const a of [.8, 2.9, 5]) plank(st, [sin(a) * .2, 0, cos(a) * .2], [sin(a) * .11, .41, cos(a) * .11], .035, .035, rnd, q); s.join(st, { at: [.42, .16, -.66], rot: [1.42, .5, 0] }); }
  mound(s, q, .95, .8, .13, 37, [0, 0, -.12]); return crust(s, q, { seed: 37, most: 0, size: .25, fine: .2 }).shade({ reach: .5 });
});
// A sign that is only a sun: on an arm from the wall (the wall's face is z = 0), its disc looks both ways along the lane.
parts.sign_sun = () => lods(q => {
  const s = new Shape(), n = by(q, 13, 9, 7), t = T.bronze, c = [0, -.55, .5], R = .24; s.add(put(lathe([[.075, 0], [.07, .018], [.03, .03], [0, .032]], by(q, 8, 5, 4), { hard: 40 }), { rot: [PI / 2, 0, 0], at: [0, -.1, 0] }), 'verdigris', { tint: t });
  s.add(tube(by(q, [[0, -.1, 0, .016], [0, -.06, .2, .015], [0, -.03, .45, .014], [0, -.03, .7, .012], [0, -.06, .86, .011], [0, -.11, .87, .009], [0, -.12, .83, .006]], [[0, -.1, 0, .016], [0, -.03, .45, .014], [0, -.05, .86, .01]], [[0, -.1, 0, .018], [0, -.04, .84, .014]]), by(q, 5, 4, 3), { cap: false }), 'verdigris', { tint: t }); if (q < 2) s.add(tube([[0, -.42, .01, .01], [0, -.3, .13, .01], [0, -.1, .27, .009]], by(q, 4, 3), { cap: false }), 'verdigris', { tint: t });
  if (q < 2) for (const f of [-1, 1]) s.add(tube([[0, -.035, .5 + f * .09, .005], [0, -.33, .5 + f * .07, .005]], 3, { cap: false }), 'verdigris', { tint: t });
  const m = empty(), rays = empty(), P = (a, r, x = 0) => [x, c[1] + cos(a) * r, c[2] + sin(a) * r];
  for (const f of [1, -1]) for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, h = (a + b) / 2, add = (o, l) => face(o, f > 0 ? l : l.slice().reverse()); add(m, [[f * .05, c[1], c[2]], P(b, R * .55, f * .038), P(a, R * .55, f * .038)]); add(m, [P(a, R * .55, f * .038), P(b, R * .55, f * .038), P(b, R, f * .008), P(a, R, f * .008)]); if (k === 4 && q < 2) continue; const l = k % 2 ? .37 : .43; add(rays, [P(a + .05, R + .004, f * .006), P(h, R + .004, f * .016), P(h, l, 0)]); add(rays, [P(h, R + .004, f * .016), P(b - .05, R + .004, f * .006), P(h, l, 0)]); if (q < 2) add(rays, [P(a, R, f * .008), P(b, R, f * .008), P(b, R + .012, f * .005), P(a, R + .012, f * .005)]); }
  s.add(normals(m, 40), 'gold', { tint: T.gold }); s.add(rays, 'verdigris', { tint: t }); if (!q) for (const [a, l] of [[2.6, .07], [3.3, .1], [3.9, .05]]) s.add(thorn(P(a, .25), l, .01, 4), 'salt', { tint: C.salt });
  return wave(s.shade({ reach: .3, dark: .45, ground: false }), (x, y, z) => z > .2 && y < -.12 ? .22 * (-y - .1) : 0);
});

/* ---------------------------------------------------------------- the great bell of Bell Square */
// The bell hangs from (0, 0, 0): 3 m high, 2.6 m across its lip. The lip is cracked, and the crack runs up into the waist.
const BELL = [[1.285, -3.0], [1.3, -2.98], [1.22, -2.84], [1.1, -2.6], [.98, -2.28], [.89, -1.9], [.83, -1.5], [.79, -1.1], [.75, -.72], [.7, -.5], [.62, -.4], [.5, -.36]];
const bellAt = y => { for (let k = 0; k < BELL.length - 1; k++) if (y <= BELL[k + 1][1]) return lerp(BELL[k][0], BELL[k + 1][0], clamp((y - BELL[k][1]) / (BELL[k + 1][1] - BELL[k][1]))); return .5; };
parts.bell_great = () => lods(q => {
  const s = new Shape(), n = by(q, 40, 20, 9), A0 = .5, open = y => .06 * Math.pow(smooth(-1.75, -3.0, y), 1.1), zig = y => .05 * noise(y * 5.5, 1, 1, 4) * smooth(-1.4, -1.9, y) + .02 * noise(y * 17, 2, 1, 5) * smooth(-1.6, -2, y), thick = y => .05 + .07 * smooth(-2.2, -2.9, y);
  const skin = hue([1.55, 1.52, 1.45], grain(.3, .5), patch([1.15, .9, .66], .6, .55, 17, .05, .4), (c, x, y, z) => { const a = Math.atan2(x, z); into(c, [2, 2, 1.95], .5 * smooth(.1, .55, noise(a * 7, y * .5, 3, 31)) * smooth(-.5, -1.1, y)); into(c, [1.9, 1.88, 1.8], .85 * smooth(-2.55 + .2 * noise(a * 3, 1, 1, 6), -2.95, y)); });
  const some = by(q, BELL, few(BELL, 7), few(BELL, 5)), rows = q ? some : some.flatMap((p, k) => k ? [[(some[k - 1][0] + p[0]) / 2, (some[k - 1][1] + p[1]) / 2], p] : [p]);
  const P = (k, r, y) => { const g = open(y) / max(r, .3) * 1.2, a = A0 + zig(y) + g / 2 + (TAU - g) * k / n; return [sin(a) * r, y, cos(a) * r]; };
  const wall = inner => { const m = empty(), w = n + 1; for (const [r, y] of rows) for (let k = 0; k <= n; k++) { const p = P(k, inner ? max(.02, r - thick(y)) : r, inner ? min(y, -.44) : y); m.p.push(...p); m.n.push(0, 1, 0); m.uv.push(k / n * TAU * .9 * (inner ? -1 : 1), p[1]); } for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < n; k++) { const a = j * w + k; m.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } return normals(facing(m, (x, y, z) => inner ? [-x, 0, -z] : [x, 0, z]), 50); };
  s.add(wall(false), 'verdigris', { tint: skin }); s.add(wall(true), 'verdigris', { tint: hue([.95, .92, .86], grain(.3, .5), (c, x, y) => into(c, [1.6, 1.58, 1.5], .6 * smooth(-2.6, -2.98, y))) }); s.add(lathe([[0, -.44], [.5, -.44]].reverse(), by(q, 20, 12, 7)), 'verdigris', { tint: [.7, .66, .6] });
  { const m = empty(), y = -3.0, r = 1.285; for (let k = 0; k < n; k++) face(m, [P(k, r, y), P(k + 1, r, y), P(k + 1, r - thick(y), y), P(k, r - thick(y), y)]); s.add(facing(m, () => [0, -1, 0]), 'verdigris', { tint: skin });
    if (q < 2) for (const k of [0, n]) { const e = empty(); for (let j = 0; j < rows.length - 1 && rows[j][1] < -1.6; j++) { const [r0, y0] = rows[j], [r1, y1] = rows[j + 1]; face(e, [P(k, r0, y0), P(k, r0 - thick(y0), y0), P(k, r1 - thick(y1), y1), P(k, r1, y1)]); } const f = k ? 1 : -1; s.add(facing(e, () => [cos(A0) * f, 0, -sin(A0) * f]), 'verdigris', { tint: [1.5, .95, .55] }); } }
  // mouldings, the shoulder, the crown with its loops
  if (q < 2) for (const [y, h, d] of [[-.74, .022, .02], [-.82, .012, .014], [-1.5, .014, .016], [-1.58, .024, .022]]) { const r = bellAt(y) - .008; s.add(lathe([[r, y - h], [r + d, y - h * .6], [r + d, y + h * .6], [r, y + h]], n, { hard: 60, from: A0 }), 'verdigris', { tint: hue(skin, [1.1, 1.08, 1.04]) }); }
  s.add(lathe(by(q, [[.55, -.38], [.42, -.33], [.3, -.31], [.24, -.27], [.2, -.2], [0, -.18]], [[.52, -.37], [.26, -.29], [0, -.18]], [[.52, -.37], [0, -.2]]), by(q, 24, 14, 9), { hard: 50 }), 'verdigris', { tint: skin });
  if (q < 2) for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; s.add(tube(by(q, [[.3, -.33, .05], [.33, -.2, .046], [.27, -.08, .044], [.13, -.02, .042], [0, -.015, .045]], [[.3, -.33, .05], [.3, -.12, .046], [0, -.015, .045]]).map(([r, y, w]) => [sin(a) * r, y, cos(a) * r, w]), by(q, 6, 4), { cap: false }), 'verdigris', { tint: skin }); } else s.add(lathe([[.3, -.35], [.28, -.1], [0, 0]], 5), 'verdigris', { tint: skin });
  // the frieze: whole suns and half ones in turn, some gilt left in them
  if (q < 2) for (let k = 0; k < 8; k++) {
    const a = A0 + (k + .5) / 8 * TAU, half = k & 1, R = .145, disc = empty(), rays = empty(), N = by(q, half ? 7 : 12, half ? 4 : 6), span = half ? PI : TAU, o = (t, r, h) => { const y = -1.17 + sin(t) * r - (half ? .13 : 0), d = bellAt(y) + h, g = a + cos(t) * r / d; return [sin(g) * d, y, cos(g) * d]; };
    for (let j = 0; j < N; j++) { const b = j / N * span, c = (j + 1) / N * span, m = (b + c) / 2, w = (c - b) * .34; face(disc, [o(0, 0, .034), o(b, R, .012), o(c, R, .012)]); if (q) continue; face(disc, [o(b, R, .012), o(b, R + .008, 0), o(c, R + .008, 0), o(c, R, .012)]); const l = j % 2 ? .245 : .3; face(rays, [o(m - w, R + .022, .002), o(m, l, .004), o(m, R + .03, .032)]); face(rays, [o(m, R + .03, .032), o(m, l, .004), o(m + w, R + .022, .002)]); }
    const out = () => [sin(a), 0, cos(a)], plain = k % 3 === 2; s.add(facing(disc, out), plain ? 'verdigris' : 'gold', { tint: plain ? hue(skin, [1.2, 1.15, 1.1]) : T.gold }); if (rays.i.length) s.add(facing(rays, out), 'verdigris', { tint: hue(skin, [1.25, 1.22, 1.16]) });
  }
  // the clapper: a rod and a pear of bronze, seen by whoever walks under it
  s.add(lathe(by(q, [[0, -3.12], [.07, -3.08], [.09, -3.0], [.11, -2.9], [.19, -2.78], [.2, -2.66], [.12, -2.52], [.055, -2.4], [.045, -1.5], [.045, -.44]], [[0, -3.12], [.1, -2.98], [.2, -2.7], [.05, -2.4], [.045, -.44]], [[0, -3.1], [.18, -2.72], [.04, -.44]]), by(q, 10, 6, 4), { hard: 50 }), 'verdigris', { at: [.05, 0, .03], tint: hue([1.3, 1.1, .92], grain(.3, .3)) });
  if (!q) { const rnd = rng(9); for (let k = 0; k < 26; k++) { const a = A0 + .15 + rnd() * (TAU - .3); s.add(thorn([sin(a) * 1.24, -2.985, cos(a) * 1.24], .05 + rnd() * .26, .018 + rnd() * .022, 5), 'salt', { tint: C.salt }); } for (let k = 0; k < 40; k++) { const a = A0 + .2 + rnd() * (TAU - .4), y = -2.94 + Math.pow(rnd(), 2) * .5, r = bellAt(y); s.add(lump(.03 + rnd() * .05, rnd, .7), rnd() < .5 ? 'salt' : 'coral', { rot: [PI / 2, a, 0], at: [sin(a) * r, y, cos(a) * r], tint: C.salt }); } }
  return s.shade({ reach: 1.1, dark: .3, ground: false });
});

// Its frame, 7 m high: two trestles of white stone, each an arch one can walk through, a beam that sags, a gable with half
// a sun. The bell hangs from the beam at (0, 5.2, 0), swings toward +z and -z, and clears the ground by 2.1 m.
parts.bell_frame = () => lods(q => {
  const s = new Shape(), rnd = rng(77), X = 2.2, wide = 1.0, H = 4.72, rough = (m, a = .022, max0 = .75) => q ? m : warp(split(m, max0), (x, y, z) => [x + a * fbm(x * 2.3, y * 2.3, z * 2.3, 3, 3), y, z + a * fbm(x * 2.3, y * 2.3, z * 2.3, 8, 3)], 38);
  const stone = hue([1.04, 1.01, .95], grain(.12, 1.1), streak(.4, [.72, .64, .55]), patch([.72, .66, .58], .5, 1.0, 13, .1, .5), foot(.8, .6, [1.15, 1.13, 1.1]));
  // a trestle seen from the side: splayed legs, a pointed arch between them, 1.5 m wide and 2.9 m high
  const N = by(q, 9, 5, 2), arch = Array.from({ length: N + 1 }, (_, k) => { const t = k / N * 2 - 1, e = 1 - abs(t); return [-Math.sign(t) * .78 * (1 - e ** 2.2), 1.45 + 1.45 * e ** .72]; });
  const outline = [[1.55, 0], [1.42, .55], [1.36, .55], [.74, H], [-.74, H], [-1.36, .55], [-1.42, .55], [-1.55, 0], [-.78, 0], ...arch.slice().reverse(), [.78, 0]], side = () => { const b = by(q, .03, 0), g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(p => new THREE.Vector2(...p))), { depth: wide - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 }), m = { p: Array.from(g.attributes.position.array), n: Array.from(g.attributes.normal.array), uv: [], i: [] }; for (let k = 0; k < m.p.length / 3; k++) { m.i.push(k); const [x, y, z] = m.p.slice(k * 3, k * 3 + 3), a = m.n.slice(k * 3, k * 3 + 3).map(abs); m.uv.push(...(a[2] > .6 ? [x, y] : a[1] > .7 ? [x, z] : [z, y])); } return put(m, { at: [0, 0, -(wide - 2 * b) / 2] }); };
  for (const f of [-1, 1]) {
    s.add(put(rough(side()), { rot: [0, PI / 2, 0], at: [f * X, 0, 0] }), 'marble', { tint: stone }); s.add(rough(box(wide + .3, .2, 1.95, by(q, .03, 0)), .015), 'marble', { at: [f * X, H - .01, 0], tint: stone }); s.add(rough(box(wide + .1, .22, 1.35, by(q, .03, 0)), .015), 'marble', { at: [f * X, H + .19, 0], tint: stone });
    // a frieze of the city's signs on its outer and inner face, over the arch
    if (q < 2) for (const e of [1, -1]) { const y0 = 3.42, y1 = 4.36, zz = y => lerp(1.36, .74, (y - .55) / (H - .55)) - .09, m = flat([.018, y0, zz(y0)], [.018, y0, -zz(y0)], [.018, y1, -zz(y1)], [.018, y1, zz(y1)]); m.uv = [[-zz(y0), .03], [zz(y0), .03], [zz(y1), .97], [-zz(y1), .97]].flatMap(([a, b]) => [a + .3, b]); s.add(e > 0 ? m : put(m, { rot: [0, PI, 0] }), 'glyph', { at: [f * X + e * wide / 2, 0, 0], tint: hue(stone, [.96, .94, .9]) }); }
  }
  // the beam: two great timbers side by side that have sagged, bronze straps where the bell hangs
  const timber = hue([1.62, 1.52, 1.36], grain(.25, .9), streak(.3, [1.0, .9, .78]), dusted(.5)), yb = 5.4; for (const z of by(q, [-.25, .25], [-.25, .25], [0])) s.add(beam([-3.12, yb + .1, z], [3.12, yb + .06, z], by(q, .44, .44, .9), .54, { seg: by(q, 7, 3, 1), bow: -.06, chew: q ? 0 : .05, rnd }), 'planks', { tint: timber });
  if (q < 2) { for (const x of [-.3, .3]) s.add(tube([[x, 5.7, -.52, .035], [x, 5.74, 0, .035], [x, 5.7, .52, .035], [x, 5.3, .52, .035], [x, 5.1, .3, .035], [x, 5.13, 0, .04], [x, 5.1, -.3, .035], [x, 5.3, -.52, .035], [x, 5.7, -.52, .035]], by(q, 5, 4), { cap: false }), 'verdigris', { tint: T.bronze }); s.add(tube([[-.42, 5.185, 0, .055], [.42, 5.185, 0, .055]], by(q, 7, 5)), 'verdigris', { tint: T.bronze }); }
  // the gable: two raking timbers, and between them half a sun of bronze that looks both ways
  const apex = 6.98; for (const f of [-1, 1]) for (const z of by(q, [-.3, .3], [0], [0])) s.add(beam([f * 3.0, yb + .34, z], [f * .1, apex - .14, z], by(q, .26, .7, .7), .3, { seg: by(q, 3, 1), bow: .03, rnd, caps: by(q, 3, 0), chew: q ? 0 : .04 }), 'planks', { tint: timber }); s.add(box(.44, .34, 1.02, by(q, .04, 0)), 'marble', { at: [0, apex - .34, 0], tint: stone });
  { const c = yb + .33, r = .62, n = by(q, 14, 7, 4), disc = empty(), rays = empty(), P = (a, d, x) => [cos(a) * d, c + sin(a) * d, x]; for (const f of [1, -1]) for (let k = 0; k < n; k++) { const a = k / n * PI, b = (k + 1) / n * PI, m = (a + b) / 2, F = (o, l) => face(o, f > 0 ? l : l.slice().reverse()), x = f * .13; F(disc, [P(a, r, x), P(b, r, x), [0, c, f * .24]]); if (f > 0) face(disc, [P(b, r, -x), P(b, r, x), P(a, r, x), P(a, r, -x)].reverse()); if (q === 2) continue; const l = k % 2 ? .98 : 1.14, w = (b - a) * .3; F(rays, [P(m - w, r + .06, f * .02), P(m, l, 0), P(m, r + .06, f * .09)].reverse()); F(rays, [P(m, r + .06, f * .09), P(m, l, 0), P(m + w, r + .06, f * .02)].reverse()); } s.add(normals(disc, 35), 'gold', { tint: T.gold }); if (rays.i.length) s.add(rays, 'verdigris', { tint: T.bronze }); }
  for (const f of [-1, 1]) s.add(put(drift(1.0, 1.9, .42, 40 + f, by(q, 18, 10, 6), { rings: by(q, [1, .82, .55, .25], [1, .6], [1]) }), { at: [f * X, 0, .12] }), 'salt', { tint: T.salt }); if (!q) for (let k = 0; k < 22; k++) { const f = rnd() < .5 ? -1 : 1, a = rnd() * TAU; s.add(lump(.06 + rnd() * .1, rnd), 'salt', { at: [f * X + cos(a) * .75, .02, sin(a) * 1.7], tint: C.salt }); }
  return crust(s, q, { seed: 41, most: .04, size: .6, fine: .4 }).shade({ reach: 2.2, dark: .3 });
});

// What is seen from afar keeps the colour it had near by: with few corners a brush hits a stain or misses it, and a roof
// would turn red as one walks off. Each surface of the second and third level is brought to the mean of the first.
const mean = g => { const m = [0, 0, 0]; let all = 1e-9; for (let t = 0; t < g.i.length; t += 3) { const v = [0, 1, 2].map(k => g.i[t + k]), P = v.map(k => g.p.slice(k * 3, k * 3 + 3)), a = Math.hypot(...cross3(sub3(P[1], P[0]), sub3(P[2], P[0]))); all += a; for (const k of v) for (let j = 0; j < 3; j++) m[j] += g.c[k * 4 + j] * a / 3; } return m.map(v => v / all); };
for (const [name, make] of Object.entries(parts)) if (!name.endsWith('_lit')) parts[name] = () => {
  const L = make(); for (const s of L.slice(1)) for (const [layer, g] of s.groups) { const near = L[0].groups.get(layer); if (!near) continue; const a = mean(near), b = mean(g), k = a.map((v, j) => min(1.7, max(.6, v / max(b[j], .01)))); for (let v = 0; v < g.c.length; v++) if (v % 4 < 3) g.c[v] = min(2, g.c[v] * k[v % 4]); }
  return L;
};

await build(parts);
