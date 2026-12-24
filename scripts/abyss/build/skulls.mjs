// The Hollow: every bone of The Hollow Heart, and the Streets of Skulls that are laid of them.
//   node scripts/abyss/build/skulls.mjs [part ...]
//
// One skull and one long bone are sculpted here, thinned to a handful of weights, and everything else is laid of them the way
// the Paris quarrymen and the woodcarver of Sedlec did it: a facing of long bones, knobs outward, bands of skulls between,
// and rubble behind that nobody sees.
import { Shape, S, TILE, rng, clamp, lerp, smooth, noise, fbm, box, lathe, tube, sheet, put, warp, carve, compact, normals, boxUV, split, flame, build } from '../kit.mjs';
import { MeshoptSimplifier } from '../../plain/tools.mjs';

const { PI, sin, cos, hypot, abs, max, min, round, floor, atan2 } = Math, TAU = PI * 2;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/* ---------------------------------------------------------------- the one skull, the one long bone */
// Fewer triangles without losing what is painted on: the dark of a socket weighs as much as its rim.
function less(m, count, error = .2) {
  if (m.i.length / 3 <= count) return m;
  const n = m.p.length / 3, at = new Float32Array(n * 4); for (let v = 0; v < n; v++) { at[v * 4] = m.n[v * 3]; at[v * 4 + 1] = m.n[v * 3 + 1]; at[v * 4 + 2] = m.n[v * 3 + 2]; at[v * 4 + 3] = m.c ? m.c[v * 4] : 0; }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(m.i), Float32Array.from(m.p), 3, at, 4, [.3, .3, .3, .5], null, count * 3, error, []);
  return compact({ ...m, i: Array.from(idx) });
}
// carve() lays its texture box-wise and so doubles corners along the seams; before thinning they are joined again.
function weld(m) {
  const at = new Map(), to = [], o = { p: [], n: [], uv: [], i: [], c: m.c ? [] : undefined };
  for (let v = 0; v < m.p.length / 3; v++) { const k = [0, 1, 2].map(j => round(m.p[v * 3 + j] * 1e5)).join(); let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); o.p.push(...m.p.slice(v * 3, v * 3 + 3)); o.n.push(...m.n.slice(v * 3, v * 3 + 3)); o.uv.push(m.uv[v * 2], m.uv[v * 2 + 1]); if (m.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); } to.push(j); }
  for (let t = 0; t < m.i.length; t += 3) { const a = to[m.i[t]], b = to[m.i[t + 1]], c = to[m.i[t + 2]]; if (a !== b && b !== c && c !== a) o.i.push(a, b, c); }
  return o;
}
const paint = (m, f) => { m.c = []; for (let v = 0; v < m.p.length; v += 3) { const k = f(m.p[v], m.p[v + 1], m.p[v + 2], m.n[v], m.n[v + 1], m.n[v + 2]); m.c.push(...(Array.isArray(k) ? k : [k, k, k]), 0); } return m; };

// A man's skull, its foot at the jaw, facing +z: .17 x .2 x .22.
// A light one has no gaps behind the cheekbones and no hollow jaw: those cost triangles nobody counts at five metres.
const eye = [.0325, .1, .083], headField = (jaw, light, whole) => {
  const both = f => [f(1), f(-1)], L = S.limb, E = S.ellipsoid;
  const vault = S.blend(.028, E([.071, .064, .085], [0, .136, -.018]), E([.056, .05, .05], [0, .144, .034]), E([.05, .046, .04], [0, .116, -.068]), ...both(a => S.sphere(.046, [a * .036, .136, -.034])));
  const muzzle = S.blend(.012, E([.034, .034, .034], [0, .074, .062]), E([.03, .014, .03], [0, .058, .07]), L([0, .114, .088], [0, .095, .104], .009, .0065));
  const brow = S.blend(.01, ...both(a => L([a * .012, .117, .092], [a * .052, .115, .074], .0095, .008)), ...both(a => L([a * .054, .113, .072], [a * .061, .088, .058], .0075, .0085)));
  const cheek = S.blend(.008, ...both(a => L([a * .028, .072, .079], [a * .06, .083, .058], .0095, .0115)), ...both(a => L([a * .062, .084, .054], [a * .075, .09, .018], .0085, .006)), ...both(a => L([a * .075, .09, .018], [a * .068, .094, -.012], .006, .009)), ...both(a => E([.011, .02, .012], [a * .06, .074, -.022])));
  let f = S.blend(.012, vault, S.blend(.009, brow, cheek, muzzle, E(light ? [.06, .036, .05] : [.056, .032, .034], [0, .097, .018])));
  f = S.carve(.012, f, ...both(a => E([.02, .03, .032], [a * .084, light ? .124 : .112, .042])));
  if (whole) return f;
  const deep = light ? .02 : .034;
  f = S.carve(.0045, f, ...both(a => S.move(E([.0205, .0175, deep], [0, 0, 0]), eye.map((v, k) => k ? v : a * v), a * .16, 0, a * -.22)), E([.0105, .0135, deep * .85], [0, .076, .1]), E([.0055, .012, deep * .8], [0, .088, .1]));
  if (!jaw) return light ? f : S.carve(.008, f, E([.026, .016, .036], [0, .046, .038]));
  const mandible = S.blend(.008, L([0, .013, .083], [.034, .014, .058], .0125, .0115), L([0, .013, .083], [-.034, .014, .058], .0125, .0115), ...both(a => L([a * .034, .014, .058], [a * .054, .026, .012], .0115, .011)), ...both(a => L([a * .054, .026, .012], [a * .062, .076, -.002], .0105, .0075)), L([-.02, .03, .078], [.02, .03, .078], .0085));
  return S.union(light ? f : S.carve(.006, f, E([.022, .012, .032], [0, .045, .036])), mandible);
};
// The dark a skull holds: how deep under the face as it was before the sockets were cut; then under the cheekbones and in the jaw.
const socket = whole => (x, y, z) => {
  const q = abs(x), in2 = smooth(.0295, .0235, hypot(q - eye[0], (y - eye[1] + (q - eye[0]) * .22) * 1.16)), eyes = z > .02 ? in2 * smooth(0, .007, .086 - (q - .02) * .45 - z) : 0, nose = z > .05 && y > .06 && q < .014 ? smooth(-.002, -.008, whole(x, y, z)) : 0;
  return min(lerp(1, .06, max(eyes, nose)), lerp(.55, 1, smooth(.014, .034, hypot(q - .072, y - .098, z - .04))), y < .075 && z < .05 ? lerp(.25, 1, smooth(.05, .085, hypot(q, (y - .03) * .8, z - .02))) : 1);
};
const sculpt = (jaw, light) => paint(weld(carve(headField(jaw, light), [-.1, jaw ? -.012 : .03, -.125], [.1, .215, .125], .0052)), socket(headField(0, light, 1)));
const HEADS = {}, head = (jaw, light) => HEADS[+jaw + ',' + +light] ||= sculpt(jaw, light), TEETH = .044;      // (without its jaw it stands on its teeth, that much lower)
// Two rows of teeth on a curve: each a bent quad, dark in the gaps.
function teeth(y, h, r, n, up) {
  const m = { p: [], n: [], uv: [], i: [], c: [] };
  for (let k = 0; k <= n * 2; k++) {
    const a = (k / n / 2 - .5) * 1.9, gap = k % 2 === 0, q = r + (gap ? 0 : .0025), x = sin(a) * q * .84, z = .054 + cos(a) * q, c = gap ? .3 : 1.12, long = gap ? h * .8 : h * (.92 + .12 * sin(k * 5.1));
    for (const j of [0, 1]) { m.p.push(x, y + (up ? -1 : 1) * j * long, z - j * .002); m.n.push(sin(a), 0, cos(a)); m.uv.push(k * .004, j * .01); const d = j ? 1 : .72; m.c.push(c * d, c * d * .97, c * d * .88, 0); }
    if (k) { const o = k * 2; m.i.push(...(up ? [o - 2, o - 1, o, o, o - 1, o + 1] : [o - 2, o, o - 1, o, o + 1, o - 1])); }
  }
  return m;
}
const join = (...l) => { const o = { p: [], n: [], uv: [], i: [], c: [] }; for (const m of l) { const b = o.p.length / 3; for (const k of ['p', 'n', 'uv']) for (const v of m[k]) o[k].push(v); for (const v of m.c || Array.from({ length: m.p.length / 3 * 4 }, (_, k) => k % 4 < 3 ? 1 : 0)) o.c.push(v); for (const v of m.i) o.i.push(v + b); } return o; };
// The far ones are drawn by hand, corner by corner, right half first: [x, y, z, how dark]. Sockets and nose are dark patches
// a hair before the face, so that a skull of fifty triangles still looks at one.
const mirrored = (V, T, patches) => {
  let m = { p: [], n: [], uv: [], i: [], c: [] }; const left = V.map(([x], k) => x === 0 ? k : -1); let n = V.length;
  V.forEach(([x, y, z, d = 1]) => { m.p.push(x, y, z); m.c.push(d, d, d, 0); }); V.forEach(([x, y, z, d = 1], k) => { if (left[k] < 0) { left[k] = n++; m.p.push(-x, y, z); m.c.push(d, d, d, 0); } });
  const out = ([a, b, c]) => { const [p, q, r] = [V[a], V[b], V[c]], u = [0, 1, 2].map(k => q[k] - p[k]), w = [0, 1, 2].map(k => r[k] - p[k]), at = [0, 1, 2].map(k => (p[k] + q[k] + r[k]) / 3); return (u[1] * w[2] - u[2] * w[1]) * at[0] + (u[2] * w[0] - u[0] * w[2]) * (at[1] - clamp(at[1], .09, .13)) + (u[0] * w[1] - u[1] * w[0]) * (at[2] + .01) > 0 ? [a, b, c] : [a, c, b]; };
  for (const [a, b, c] of T.map(out)) { m.i.push(a, b, c); if ([a, b, c].some(v => V[v][0])) m.i.push(left[a], left[c], left[b]); }
  m.uv = m.p.filter((_, k) => k % 3 < 2); m.n = m.p.map(() => 0); m = normals(m, 180);
  for (const l of patches) for (const side of l.every(q => q[0] > 0) ? [1, -1] : [1]) { const o = m.p.length / 3; for (const [x, y, z] of l) { m.p.push(x * side, y, z); m.n.push(0, 0, 1); m.uv.push(x, y); m.c.push(.05, .05, .055, 0); } for (let k = 2; k < l.length; k++) m.i.push(o, ...(side > 0 ? [o + k, o + k - 1] : [o + k - 1, o + k])); }
  return m;
};
const JAW = [[[0, .037, .084], [0, .002, .09], [.026, .036, .07, .8], [.032, .003, .064], [.054, .016, .012], [.05, .034, .012, .5], [.064, .08, -.004], [.054, .078, .008, .5]], [[0, 1, 3], [0, 3, 2], [2, 3, 4], [2, 4, 5], [5, 4, 6], [5, 6, 7]]];
const HAND = {
  60: [[[0, .2, -.02], [0, .184, .05], [.046, .176, .036], [0, .122, .099], [.052, .121, .078], [.031, .1, .062], [.068, .083, .05], [.028, .074, .088], [0, .086, .092], [.026, .045, .078, .85], [0, .045, .092, .85], [.075, .15, -.03], [.066, .076, -.03, .6], [.045, .178, -.075], [0, .128, -.11], [.03, .068, -.06, .45], [.064, .122, .034, .7]],
    [[0, 2, 1], [1, 2, 3], [2, 4, 3], [2, 16, 4], [3, 4, 5], [4, 6, 5], [5, 6, 7], [3, 5, 8], [5, 7, 8], [8, 7, 10], [7, 9, 10], [7, 6, 9], [4, 16, 6], [16, 12, 6], [16, 11, 12], [2, 11, 16], [0, 11, 2], [0, 13, 11], [0, 14, 13], [13, 14, 12], [13, 12, 11], [14, 15, 12], [6, 12, 9], [9, 12, 15]],
    [[[.012, .112, .0925], [.034, .1165, .087], [.053, .109, .074], [.052, .092, .069], [.034, .0835, .08], [.014, .094, .0905]], [[0, .092, .0965], [.0105, .071, .0955], [0, .067, .0975], [-.0105, .071, .0955]]]],
  20: [[[0, .197, -.01], [0, .158, .08], [.066, .124, .054], [.062, .08, .056], [0, .09, .096], [.024, .045, .078, .8], [.078, .135, -.035], [0, .125, -.11], [.055, .066, -.035, .5]],
    [[0, 2, 1], [1, 2, 4], [2, 3, 4], [4, 3, 5], [0, 6, 2], [2, 6, 3], [0, 7, 6], [6, 7, 8], [6, 8, 3]],
    [[[.013, .114, .0985], [.05, .11, .0745], [.047, .088, .0715], [.017, .09, .0965]], [[0, .088, .1], [.011, .069, .0945], [-.011, .069, .0945]]]]
};
const DRAWN = {}; for (const n in HAND) { const [V, T, P] = HAND[n]; DRAWN[n] = mirrored(V, T, P); DRAWN[n + 'f'] = mirrored(V, T.filter(t => !t.some(v => n > 20 ? v > 13 && v < 16 : v > 6)), P); if (n > 20) DRAWN[n + 'j'] = mirrored([...V, ...JAW[0]], [...T, ...JAW[1].map(t => t.map(v => v + V.length))], P); }
const down = (m, y) => ({ ...m, p: m.p.map((v, k) => k % 3 === 1 ? v - y : v) });
// From fifty metres a skull in a row is a pale bump: four triangles, a metre high and wide.
const CAP = lathe([[.72, 0], [0, 1]], 4, { hard: 180 });
const cached = make => { const at = new Map(); return (...a) => { const k = a.join(); if (!at.has(k)) at.set(k, make(...a)); return at.get(k); }; };
// skull(triangles, jaw): the same head at any weight, looking at +z. Without a jaw it stands on its teeth, .155 high.
const skull = cached((n, jaw = 0) => {
  if (DRAWN[n]) return jaw ? DRAWN[n + 'j'] : down(DRAWN[n], TEETH);
  const m = less(head(jaw, n < 300), n - (n > 200 ? jaw ? 80 : 40 : 0));
  return boxUV(down(n > 200 ? join(m, teeth(.0535, .0125, .0365, 10, true), ...(jaw ? [teeth(.0285, .0115, .0345, 10, false)] : [])) : m, jaw ? 0 : TEETH));
});
// Only what shows of one that is built into a wall.
const face = cached(n => { if (DRAWN[n]) return down(DRAWN[n + 'f'], TEETH); const m = head(0, 1), keep = []; for (let t = 0; t < m.i.length; t += 3) if (max(m.p[m.i[t] * 3 + 2], m.p[m.i[t + 1] * 3 + 2], m.p[m.i[t + 2] * 3 + 2]) > -.012) keep.push(m.i[t], m.i[t + 1], m.i[t + 2]); return boxUV(down(less(compact({ ...m, i: keep }), n), TEETH)); });

// A thighbone along z, .46 long, its middle at the origin: a ball on a neck at one end, two knuckles at the other.
const LONG = weld(carve(S.blend(.016, S.limb([0, 0, -.19], [.006, .008, 0], .0165, .0125), S.limb([.006, .008, 0], [0, 0, .18], .0125, .018), S.limb([-.002, 0, -.18], [.03, .004, -.212], .013, .0125), S.sphere(.0225, [.036, .005, -.215]), S.ellipsoid([.018, .018, .024], [-.012, 0, -.2]), S.ellipsoid([.021, .023, .024], [.019, -.004, .206]), S.ellipsoid([.021, .023, .024], [-.019, -.004, .206])), [-.05, -.045, -.25], [.07, .045, .24], .0075));
paint(LONG, (x, y, z) => .8 + .2 * smooth(.17, .2, abs(z)));
// (the lightest is three-sided: a stick with two knobs)
const STICK = lathe([[0, -.235], [.034, -.215], [.013, -.15], [.013, .15], [.036, .215], [0, .235]], 3, { hard: 180 });
const femur = cached(n => n > 20 ? boxUV(less(LONG, n, .6)) : put(STICK, { rot: [PI / 2, 0, 0] }));
// A small rib (bent stick), a vertebra as big as a fist, half a jaw: what lies between.
const riblet = cached((n, bend = 1) => { const k = n > 30 ? 6 : 3, l = []; for (let j = 0; j <= k; j++) { const a = (j / k - .5) * 2.1 * bend; l.push([sin(a) * .15 / bend, 0, (cos(a) - 1) * .15 / bend, lerp(.0125, .007, abs(j / k - .35) * 1.4)]); } return warp(tube(l, n > 30 ? 5 : 3, { cap: n > 30 }), (x, y, z) => [x, y * 1.5, z], 180); });
const knuckle = cached(n => { const m = lathe([[0, -.02], [.03, -.02], [.024, 0], [.03, .02], [0, .02]], n > 30 ? 7 : 4, { hard: 50 }); return join(m, put(box(.012, .02, .05, 0), { at: [0, -.01, -.045] }), ...(n > 30 ? [1, -1].map(a => put(box(.05, .012, .014, 0), { at: [a * .035, -.006, -.012], rot: [0, a * .4, 0] })) : [])); });

/* ---------------------------------------------------------------- how old bone looks */
// Every bone has its own age: ivory, tallow, tea, grey. `at` picks one; soot, damp and moss are laid over by place.
const AGES = [[1.06, 1.04, 1.0], [1.0, .95, .86], [.92, .83, .68], [.84, .84, .82], [1.12, 1.09, 1.04], [.78, .68, .54], [.95, .9, .8], [.72, .74, .72]];
const age = (k, dim = 1) => { k = floor(k); const a = AGES[abs(k) % AGES.length], b = .98 + ((k * 37) % 11) / 50; return mul3(a, b * dim); };
const cold = [.5, .62, .6], moss = [.42, .52, .4];
// The whole wall's weather: dark and damp at the foot, pale where the drip falls, a slow stain through everything.
function weather(x, y, z, h = 2.6, seed = 5) {
  const n = fbm(x * .9, y * .9, z * .9, seed, 3), run = noise(x * 5, y * .5, z * 5, seed + 3);
  const patch = smooth(.02, .42, fbm(x * .45 + 7, y * .7, z * .45, seed + 11, 3)), drip = smooth(.1, .55, noise(x * 3.1, y * .22, z * 3.1, seed + 5)) * smooth(.15 * h, .8 * h, y);
  let c = mix3([1.08, 1.03, .94], [.82, .68, .48], smooth(-.05, .45, n) * .8); c = mix3(c, [.62, .68, .6], patch * .65); c = mix3(c, [.44, .5, .46], drip * .6); c = mix3(c, cold, smooth(.2, .6, run) * .4); c = mix3(c, [.34, .36, .31], smooth(.26 * h + .3, 0, y + n * .7) * .8); return mul3(c, 1 + .12 * n + .06 * smooth(0, h, y));
}
const worn = (h, seed, k = 1) => (x, y, z) => mul3(weather(x, y, z, h, seed), k);

/* ---------------------------------------------------------------- laying */
// The walls' skulls are laid a quarter larger than life, as the surface `skulls` has them.
const BIG = 1.24, WIDE = .225, SKULLS = [60, 20, 20], LONGS = [44, 14, 14];
const lay = (s, m, at, yaw = 0, { pitch = 0, roll = 0, size = BIG, tint = [1, 1, 1] } = {}) => s.add(m, 'bone', { at, rot: [pitch, yaw, roll], scale: size, tint });
// A course of a wall from x0 to x1, y0 to y1, `d` deep, both faces, ends and top, standing `out` before its neighbours.
// Its faces belly and sag (not at its ends, so that walls join), its texture is laid in metres: the rows of skulls sit at .3.
function course(s, layer, x0, x1, y0, y1, d, { out = 0, nx = 6, ny = 2, seed = 1, tint, belly = .05, cx = 0, cz = 0, ends = true, back = true, sag = null, joins = false } = {}) {
  if (!joins) { x0 -= out; x1 += out; }                              // (one that joins its like has its ends flush)
  const w = x1 - x0, h = y1 - y0, calm = x => smooth(0, .45, min(x - x0, x1 - x)), zf = (x, y) => d / 2 + out + belly * calm(x) * noise(x * .8 + 3, y * .9, seed, seed), up = x => sag ? sag(x) : 0;
  const S1 = (fn, u, v) => s.add(boxUV(sheet(fn, u, v, { double: false })), layer, { at: [cx, 0, cz], tint });
  S1((u, v) => { const x = x0 + w * u, y = y0 + h * v; return [x, y + up(x) * v, zf(x, y)]; }, nx, ny);
  if (back) S1((u, v) => { const x = x1 - w * u, y = y0 + h * v; return [x, y + up(x) * v, -zf(x, y + 7)]; }, nx, ny);
  S1((u, v) => { const x = x0 + w * u; return [x, y1 + up(x), lerp(zf(x, y1), -zf(x, y1 + 7), v)]; }, nx, 1);
  if (out > 0 && y0 > .3) S1((u, v) => { const x = x0 + w * u; return [x, y0, lerp(-zf(x, y0 + 7), zf(x, y0), v)]; }, nx, 1);
  if (ends) for (const e of [1, -1]) S1((u, v) => { const x = e > 0 ? x1 : x0, y = y0 + h * v; return [x, y + up(x) * v, e * lerp(d / 2 + out, -d / 2 - out, u)]; }, 1, ny);
}
// A row of skulls set side by side from a to b (points), looking `yaw`: every one a little askew, now and then one gone or turned.
function row(s, a, b, yaw, lod, { seed = 1, gone = .06, turned = .07, step = WIDE, size = BIG, tint = null, rise = .02, h = 2.6, weight = SKULLS[lod] } = {}) {
  const R = rng(seed), far = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = max(1, round(far / step)), each = lod === 2 ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const t = (k + .5) / n, q = [R(), R(), R(), R(), R(), R(), R()]; if (q[0] < gone || k % each) continue;
    const at = [0, 1, 2].map(j => lerp(a[j], b[j], t)), z = size * (each > 1 ? 1.7 : .92 + q[1] * .16); at[1] += (q[2] - .5) * rise - (q[0] < gone * 2 ? .03 : 0);
    const w = weather(...at, h, 3), c = age(floor(q[3] * 97), 1);
    if (weight === 0) { s.add(CAP, 'bone', { at, rot: [0, .78 + q[4], 0], scale: [z * .23, z * .125, z * .23], tint: [c[0] * w[0], c[1] * w[1], c[2] * w[2]] }); continue; }
    lay(s, skull(weight), at, yaw + (q[4] - .5) * .5 + (q[5] < turned ? (q[6] - .5) * 3 : 0), { size: z, roll: (q[6] - .5) * .22, pitch: (q[1] - .5) * .2, tint: tint || [c[0] * w[0], c[1] * w[1], c[2] * w[2]] });
  }
}
// Skulls round a ring, looking out.
function ringOf(s, y, r, n, lod, { seed = 1, tilt = 0, size = BIG, from = 0, h = 2.6, squash = 1 } = {}) {
  const R = rng(seed);
  for (let k = 0; k < n; k++) { const a = from + (k + (R() - .5) * .16) / n * TAU, w = weather(sin(a) * r, y, cos(a) * r, h, 3), c = age(floor(R() * 97)); lay(s, skull(SKULLS[lod]), [sin(a) * r, y + (R() - .5) * .02, cos(a) * r * squash], a + (R() - .5) * .3, { size: size * (.94 + R() * .12), pitch: tilt + (R() - .5) * .12, roll: (R() - .5) * .16, tint: [c[0] * w[0], c[1] * w[1], c[2] * w[2]] }); }
}
// Round things: rings of [r, y] with `n` sides, its edge never quite true.
const drum = (profile, n, seed = 1, rough = .03) => boxUV(warp(lathe(profile, n, { hard: 30 }), (x, y, z) => { const k = 1 + rough * noise(x * 2.2, y * 1.4, z * 2.2, seed); return [x * k, y, z * k]; }, 50));
// A mound: high(x, z) metres over the ground, over an ellipse rx by rz.
function mound(s, layer, rx, rz, high, rings, seg, tint) {
  const m = { p: [], n: [], uv: [], i: [] };
  for (let j = 0; j <= rings; j++) for (let k = 0; k <= seg; k++) { const a = k / seg * TAU, q = j / rings * (1 + .13 * noise(sin(a) * 2.2 + rx, cos(a) * 2.2, 3, 12) * (j / rings)), x = sin(a) * rx * q, z = cos(a) * rz * q; m.p.push(x, j === rings ? -.03 : high(x, z), z); m.n.push(0, 1, 0); m.uv.push(x, z); }
  for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) { const o = j * (seg + 1) + k, q = o + seg + 1; if (j) m.i.push(o, q, o + 1); m.i.push(o + 1, q, q + 1); }
  s.add(boxUV(normals(m, 60)), layer, { tint });
}
// A candle standing in its own drippings; its flame moves and shines.
function candle(s, x, y, z, h, lod, r = .024) {
  if (lod < 2) s.add(lathe(lod ? [[r * 1.3, 0], [r, h], [0, h]] : [[r * 1.9, 0], [r * 1.05, h * .22], [r, h], [0, h * .985]], lod ? 3 : 6, { hard: 60 }), 'wax', { at: [x, y, z], tint: (a, b) => mix3([1.02, .96, .82], [1.7, 1.2, .62], smooth(h * .35, h, b - y)), glow: (a, b) => .22 * smooth(h * .4, h, b - y) });
  flame(s, x, y + h + .008, z, .075 + .02 * ((x * 53 + z * 31) % 1), { lod });
}
const dome = (H, rx, rz, seed, k = 1.7) => (x, z) => { const r = hypot(x / rx, z / rz); return H * max(0, 1 - r ** k) * (1 + .22 * noise(x * 1.7, z * 1.7, seed, seed)) + .02; };
// The way the ground of a mound leans: { pitch, roll } for something lying flat on it, unturned.
const slope = (f, x, z) => ({ pitch: atan2(-(f(x, z + .08) - f(x, z - .08)), .16) * -1, roll: atan2(f(x + .08, z) - f(x - .08, z), .16) });

/* ---------------------------------------------------------------- the parts */
const three = fn => [0, 1, 2].map(fn);
const parts = {
  skull() { const old = (x, y, z) => mix3([1.06, 1.02, .93], [.72, .6, .44], smooth(.25, .75, fbm(x * 14, y * 14, z * 14, 3, 3) + .3 * smooth(.07, 0, y))); return [560, 60, 60].map(n => new Shape().add(skull(n, 1), 'bone', { tint: old }).shade({ reach: .16, dark: .4, bias: .002 })); },
  // 4 x 2.6 x .7: long bones, two rows of skulls, long bones, and skulls along the top, both ways.
  skull_wall() { return three(lod => wall(lod, 4, [['stone', 0, .2, .05], ['femurs', .2, .9, 0], ['skulls', .9, 1.5, .035], ['femurs', 1.5, 2.1, 0], ['skulls', 2.1, 2.4, .03]], 11)); },
  skull_wall_low() { return three(lod => wall(lod, 4, [['stone', 0, .16, .05], ['femurs', .16, .6, 0], ['skulls', .6, 1.02, .03]], 23)); },
  // 1.1 x 3.4 x 1.1: three storeys of upright long bones between rings of skulls, a crowd of them at its head.
  skull_pillar() {
    return three(lod => {
      const s = new Shape(), n = [10, 7, 5][lod], seg = [12, 8, 6][lod], T = worn(3.4, 9), tiers = [.42, 1.32, 2.22];
      s.add(drum([[.5, 0], [.52, .08], [.46, .2], [.4, .24]], seg, 3, .04), 'stone', { tint: T });
      // the shaft: upright long bones side by side, so many ridges with the dark between
      const F = [44, 24, 7][lod], ridge = (x, z) => .5 + .5 * cos(atan2(x, z) * F / 2 + .4); s.add(boxUV(warp(lathe([[.335, .2], [.33, 1.3], [.325, 2.3], [.36, 2.96], [.3, 3.16], [0, 3.24]], F, { hard: 20 }), (x, y, z) => { const k = lod === 2 ? 1 : lerp(.9, 1.09, ridge(x, z)) + .03 * noise(x * 3, y * 2, z * 3, 7); return [x * k, y, z * k]; }, lod ? 60 : 30)), 'bone', { tint: (x, y, z) => mul3(T(x, y, z), lod === 2 ? .95 : lerp(.42, 1.02, ridge(x, z)) * (y > 3.1 ? .6 : 1)) });
      if (lod === 2) { for (const [y, h] of [[.24, .2], [1.05, .22], [1.95, .22], [2.85, .36]]) s.add(lathe([[.36, y], [.48, y + h * .3], [.46, y + h * .8], [.34, y + h]], 7), 'skulls', { tint: T }); return s.shade({ reach: .9, dark: .4 }); }
      ringOf(s, .24, .37, [11, 7][lod], lod, { seed: 4, h: 3.4, size: lod ? 1.7 : BIG }); tiers.forEach((y, t) => {
        for (let k = 0, N = [9, 0][lod]; k < N; k++) { const a = (k + t * .5 + h01(k, t + 5) * .5) / N * TAU, q = h01(k, t); s.add(femur(LONGS[lod]), 'bone', { at: [sin(a) * .37, y + .3 + (q - .5) * .05, cos(a) * .37], rot: [q > .5 ? PI / 2 : -PI / 2, a, 0], scale: [1.35, 1.35, 1.42], tint: mul3(age(k * 5 + t * 3, .95), 1) }); }
        ringOf(s, y + .63, t === 2 ? .39 : .36, [10, 7][lod], lod, { seed: 7 + t, from: t * .3, h: 3.4, size: lod ? 1.7 : BIG });
      });
      ringOf(s, 3.02, .28, [7, 5][lod], lod, { seed: 21, tilt: -.25, size: lod ? 1.7 : BIG }); lay(s, skull(SKULLS[lod]), [.02, 3.19, 0], .3);
      return s.shade({ reach: .9, dark: .3 });
    });
  },
  // 6.4 x 6 x 1.2, four metres clear: the way into a side street.
  skull_arch() { return three(arch); },
  femur_stack() {
    return three(lod => {
      const s = new Shape(), top = x => 1.4 * (1 - smooth(.62, 1.42, abs(x + .08)) * .88) + .08 * noise(x * 2.1, 3, 1, 4), nx = [16, 10, 6][lod], R = rng(9), T = worn(1.6, 4);
      for (const e of [1, -1]) s.add(boxUV(sheet((u, v) => { const x = (u - .5) * 2.84 * e; return [x, top(x) * v, e * (.34 + .05 * noise(x * 2, v * 3, e, 6))]; }, nx, lod ? 2 : 4, { double: false })), 'femurs', { tint: T });
      s.add(boxUV(sheet((u, v) => { const x = (u - .5) * 2.86; return [x, top(x) - .01, .4 - .8 * v]; }, nx, 1, { double: false })), 'bone', { tint: mul3([.8, .74, .62], .5) });
      const lie = (x, y, z, k, yaw = 0, pitch = 0) => s.add(femur(LONGS[lod] + (lod ? 0 : 16)), 'bone', { at: [x, y, z], rot: [pitch, (k % 2 ? PI : 0) + yaw, R() * 6], scale: 1.62 + (k % 5) * .03, tint: age(k * 3 + 1) });
      const n = [27, 20, 8][lod]; for (let k = 0; k < n; k++) { const x = (k / (n - 1) - .5) * 2.74; lie(x, max(.05, top(x) + .035 + (R() - .5) * .05), (R() - .5) * .16, k, (R() - .5) * .16); }
      if (lod < 2) for (const [x, z, k, a] of [[-.9, .1, 3, .5], [.3, -.06, 6, -.8], [.05, .05, 9, 1.2]]) lie(x, top(x) + .13, z, k, a, .05);
      if (!lod) for (let k = 0; k < 9; k++) { const x = (R() - .5) * 2, y = R.range(.12, .8) * top(x); lie(x, y, R.range(.12, .2) * (k % 3 ? 1 : -1), k + 40, (R() - .5) * .3, (R() - .5) * .2); }
      return s.shade({ reach: .7, dark: .3 });
    });
  },
  skull_heap() {
    return three(lod => {
      const s = new Shape(), f = dome(.62, .78, .73, 5, 1.6), R = rng(31), n = [40, 38, 9][lod];
      mound(s, 'skulls', .74, .69, (x, z) => f(x, z) * .86, [5, 3, 2][lod], [16, 10, 7][lod], (x, y, z) => mul3(weather(x, y, z, 1, 8), .6 + .25 * smooth(0, .6, y)));
      for (let k = 0; k < n; k++) { const q = sqrt01((k + .4) / n), a = k * 2.39996 + R() * .4, x = sin(a) * q * .68, z = cos(a) * q * .63, big = !lod && k % 9 === 2, l = R() < .22; lay(s, skull(big ? 240 : SKULLS[lod]), [x, f(x, z) - .05 + (l ? .08 : 0), z], a + R.range(-.9, .9), { size: lod === 2 ? 2.2 : R.range(1.1, 1.34), pitch: R.range(-.5, .35), roll: l ? R.range(1.1, 1.9) * (R() < .5 ? -1 : 1) : R.range(-.4, .4), tint: age(floor(R() * 99), .72 + .4 * smooth(0, .45, f(x, z))) }); }
      return s.shade({ reach: .5, dark: .26 });
    });
  },
  bone_heap() {
    return three(lod => {
      const s = new Shape(), f = dome(.62, 1.18, 1.08, 9, 1.4), R = rng(77), W = LONGS[lod];
      mound(s, 'femurs', 1.14, 1.04, (x, z) => f(x, z) * (lod ? 1 : .94) + .07 * noise(x * 4.3, z * 4.3, 2, 6) * smooth(1, .7, hypot(x, z)), [6, 3, 3][lod], [22, 12, 8][lod], (x, y, z) => mul3(weather(x, y, z, .8, 4), .5 + .4 * smooth(.05, .5, y)));
      const at = (k, n, spread = 1) => { const q = sqrt01((k + .5) / n) * spread, a = k * 2.39996 + R() * .8; return [sin(a) * q * 1.05, cos(a) * q * .96, a]; };
      for (let k = 0, n = [50, 26, 9][lod]; k < n; k++) { const [x, z, a] = at(k, n), g = slope(f, x, z), yaw = R() * TAU; s.add(femur(lod ? W : k % 3 ? 26 : 44), 'bone', { at: [x, f(x, z) + .035 + R() * .05, z], rot: [g.pitch * cos(yaw) - g.roll * sin(yaw) + R.range(-.15, .15), yaw, R() * 6], scale: R.range(1, 1.45) * (lod === 2 ? 1.5 : 1), tint: age(k * 7, .75 + .35 * smooth(0, .5, f(x, z))) }); }
      if (lod < 2) for (let k = 0, n = [16, 8][lod]; k < n; k++) { const [x, z] = at(k + .3, n); s.add(riblet(lod ? 20 : 40), 'bone', { at: [x, f(x, z) + .05, z], rot: [R.range(-.6, .6), R() * TAU, R.range(-.6, .6) + PI / 2], scale: R.range(1.2, 1.7), tint: age(k * 3 + 2, .95) }); }
      for (let k = 0, n = [11, 9, 4][lod]; k < n; k++) { const [x, z, a] = at(k * 1.7 + .2, 20); lay(s, skull(!lod && k < 3 ? 240 : SKULLS[lod]), [x, f(x, z) - .01, z], a + R.range(-1, 1), { size: lod === 2 ? 2 : R.range(1.05, 1.3), pitch: R.range(-.4, .5), roll: R.range(-.7, .7), tint: age(k * 5 + 4) }); }
      if (!lod) for (let k = 0; k < 9; k++) { const [x, z] = at(k * 2.1, 19); s.add(knuckle(40), 'bone', { at: [x, f(x, z) + .05, z], rot: [R() * 3, R() * 6, R() * 3], scale: R.range(1.1, 1.6), tint: age(k * 11) }); }
      return s.shade({ reach: .5, dark: .28 });
    });
  },
  // What lies about: long bones, ribs, chips, half a head sunk in the ground.
  bones_loose() {
    return three(lod => {
      const s = new Shape(), R = rng(5), n = [9, 7, 5][lod];
      for (let k = 0; k < n; k++) { const a = k * 2.4 + .3, q = sqrt01((k + .3) / n) * .62; s.add(femur(LONGS[lod]), 'bone', { at: [sin(a) * q, .02 + R() * .012, cos(a) * q * .85], rot: [R.range(-.05, .05), R() * TAU, R() * 6], scale: R.range(.8, 1.05), tint: age(k * 5 + 1, .92) }); }
      if (lod < 2) for (let k = 0; k < [9, 5][lod]; k++) { const a = k * 2.1 + 1, q = .2 + R() * .45; s.add(riblet(lod ? 20 : 40), 'bone', { at: [sin(a) * q, .018, cos(a) * q * .85], rot: [PI / 2 + R.range(-.1, .1), R() * TAU, 0], scale: R.range(.8, 1.15), tint: age(k * 3 + 2, .9) }); }
      if (!lod) for (let k = 0; k < 7; k++) { const a = k * 1.7, q = .15 + R() * .5; s.add(knuckle(40), 'bone', { at: [sin(a) * q, .022, cos(a) * q * .85], rot: [R.range(-.4, .4), R() * 6, k % 2 ? 1.5 : 0], tint: age(k * 7 + 3, .9) }); }
      lay(s, skull(lod ? 20 : 240), [.12, -.035, .1], .7, { size: 1.06, pitch: .25, roll: .35, tint: [.98, .92, .8] }); if (lod < 2) lay(s, skull(SKULLS[lod]), [-.42, -.075, -.3], 2.4, { size: 1, pitch: -.5, roll: -.5, tint: [.9, .84, .7] });
      return s.shade({ reach: .25, dark: .42, bias: .005 });
    });
  },
  rib_small() { return three(lod => rib(lod, { w: 2.6, h: 4.4, d: .8, seed: 3, sides: [9, 6, 4][lod], steps: [18, 11, 6][lod] })); },
  rib_great() { return three(lod => rib(lod, { w: 12, h: 22, d: 3, seed: 8, sides: [14, 8, 5][lod], steps: [40, 20, 9][lod] })); },
  vertebra() { return vertebra(); },
  niche_shrine() { return three(shrine); },
  bone_lamp() { return three(boneLamp); },
  // The city itself: a house, a tower with a fire in its lantern, a tomb, arcades, a stair to nowhere, a heap laid like a bell.
  bone_house() { return three(house); },
  bone_tower() { return three(tower); },
  bone_tomb() { return three(tomb); },
  skull_arcade() { return three(arcade); },
  femur_stair() { return three(stair); },
  skull_chandelier() { return three(chandelier); },
  skull_pyramid() { return three(pyramid); },
  corner_shrine() { return three(corner); },
  bone_wall_high() { return three(lod => highWall(lod, false)); },
  bone_wall_lit() { return three(lod => highWall(lod, true)); }
};
const sqrt01 = v => Math.sqrt(clamp(v));
function h01(a, b) { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); }

// A length of wall: its courses ([layer, y0, y1, out]), skulls along the top looking both ways, bones that stand out of its
// face, a gap where a skull fell out. Its two ends are plain, so that lengths of it join into streets.
function wall(lod, w, courses, seed) {
  const s = new Shape(), R = rng(seed), top = courses[courses.length - 1][2], h = top + .2, T = worn(h, seed), X = w / 2, sag = x => .035 * sin(x * 2.1 + seed) * smooth(0, .5, X - abs(x));
  if (lod === 2) { const mid = courses[1][2]; course(s, 'femurs', -X, X, 0, mid, .62, { nx: 2, ny: 1, tint: T, belly: 0 }); course(s, 'skulls', -X, X, mid, top, .64, { nx: 2, ny: 1, tint: T, belly: 0 }); crumbs(s, -X, X, top, .5, 11, seed); return s.shade({ reach: 1, dark: .4 }); }
  for (const [layer, y0, y1, out] of courses) course(s, layer, -X, X, y0, y1, .6, { out, nx: lod ? 3 : 8, ny: y1 - y0 > .35 && !lod ? 2 : 1, seed, tint: T, sag: y1 === top ? sag : null, joins: true });
  if (lod) { row(s, [-X + .02, top - .015, 0], [X - .02, top - .015, 0], 0, lod, { seed: seed + 1, h, rise: .06, turned: .5, size: 1.34 }); return s.shade({ reach: .8, dark: .3 }); }
  for (const e of [1, -1]) row(s, [-X + .02, top - .015, e * .19], [X - .02, top - .015, e * .19], e > 0 ? 0 : PI, lod, { seed: seed + 1 + e, h, rise: .05 });
  for (let k = 0; k < 4; k++) lay(s, skull(60), [R.range(-X + .3, X - .3), top + .12, R.range(-.1, .1)], R() * 6, { pitch: R.range(-.5, .2), roll: R.range(-.6, .6), tint: age(k * 7 + 2) });
  for (const [layer, y0, y1, out] of courses) for (const e of [1, -1]) {
    if (layer === 'skulls' && y1 - y0 > .35) for (let k = 0; k < 3; k++) { const x = (floor(R.range(-X / .3 + 1, X / .3 - 1)) + .5) * .3, y = y0 + .04 + (k % 2) * .3 * (y1 - y0 > .55); lay(s, face(120), [x, y, e * (.3 + out - .03 + R() * .05)], (e > 0 ? 0 : PI) + R.range(-.3, .3), { size: 1.42, pitch: R.range(-.05, .2), roll: R.range(-.15, .15), tint: age(k * 3 + seed) }); }
    if (layer === 'femurs') for (let k = 0; k < 4; k++) { const x = R.range(-X + .15, X - .15), y = R.range(y0 + .08, y1 - .08); s.add(femur(44), 'bone', { at: [x, y, e * R.range(.02, .09)], rot: [R.range(-.12, .12), (k % 2 ? PI : 0) + R.range(-.15, .15), R() * 6], scale: 1.3, tint: age(k * 5 + seed) }); }
  }
  return s.shade({ reach: .8, dark: .3 });
}
// From far off a row of skulls is a row of bumps: a pointed cap of four faces each.
function crumbs(s, x0, x1, y, d, n, seed) { for (let k = 0; k < n; k++) { const q = h01(k, seed); if (q < .1) continue; s.add(CAP, 'bone', { at: [lerp(x0, x1, (k + .5) / n), y - .03, (q - .5) * .1], rot: [0, .78, 0], scale: [(x1 - x0) / n * .62, .17 + q * .07, d * .5], tint: age(k * 3 + seed, .95) }); } }

function arch(lod) {
  const s = new Shape(), T = worn(6, 13), IN = 2.02, OUT = 2.98, SY = 2.7, D = 1, n = [11, 7, 5][lod], X = 2.58, W = 1.06;
  for (const e of [1, -1]) {
    const o = { cx: e * X, nx: lod ? 1 : 2, tint: T, belly: .03, seed: 5 + e }, C = (layer, y0, y1, out, ny = 1) => course(s, layer, -W / 2, W / 2, y0, y1, D, { ...o, out, ny: lod ? 1 : ny });
    C('stone', 0, .3, .07); C('femurs', .3, 1.2, 0, 3); C('skulls', 1.2, 1.8, .03, 2); C('femurs', 1.8, SY - .12, 0, 3); C('stone', SY - .12, SY + .04, .06);
  }
  // the ring: faces, belly and back
  const at = (a, r) => [-cos(a) * r, SY + sin(a) * r], fat = a => OUT + .1 * sin(a) + .03 * sin(a * 9);
  const band = (layer, r0, r1, out) => { for (const e of [1, -1]) s.add(boxUV(sheet((u, v) => { const a = (e > 0 ? u : 1 - u) * PI, [x, y] = at(a, lerp(r0, r1 || fat(a), 1 - v)); return [x, y, e * (D / 2 + out + .025 * noise(x * 2, y * 2, e, 4))]; }, n * 2, 1, { double: false })), layer, { tint: T }); };
  band('skulls', IN, 2.56, 0); band('femurs', 2.54, 0, .05);
  s.add(sheet((u, v) => { const [x, y] = at((1 - u) * PI, IN); return [x, y, (.5 - v) * D]; }, n * 2, lod ? 1 : 2, { width: PI * IN, height: D, double: false }), 'femurs', { tint: (x, y, z) => mul3(T(x, y, z), .8) });
  s.add(sheet((u, v) => { const a = u * PI, [x, y] = at(a, fat(a)); return [x, y, (v - .5) * D]; }, n * 2, 1, { width: PI * OUT, height: D, double: false }), 'femurs', { tint: (x, y, z) => mul3(T(x, y, z), .85) });
  // skulls set round the mouth of it, and marching over its back
  const N = [28, 14, 0][lod], M = [30, 20, 11][lod], big = BIG;
  for (const e of [1, -1]) for (let k = 0; k < N; k++) { const a = (k + .5) / N * PI, [x, y] = at(a, IN + .13), q = h01(k, e); if (q < .04) continue; s.add(face(SKULLS[lod]), 'bone', { at: [x, y, e * (D / 2 - .06)], rot: [(q - .5) * .2, e > 0 ? 0 : PI, e * (PI / 2 - a) * 1 + (q - .5) * .2], scale: big * (lod ? 1.7 : 1.05), tint: age(k * 3 + e, 1) }); }
  for (let k = 0; k < M; k++) { const a = (k + .5) / M * PI, q = h01(k, 9), e = lod ? 1 : k % 2 ? 1 : -1, [x, y] = at(a, fat(a) - .03); if (q < .06 || abs(x) < .45) continue; s.add(lod ? CAP : skull(20), 'bone', { at: [x, y + (q - .5) * .03, e * (.2 + q * .1) * (lod < 2)], rot: [(q - .5) * .25, (e > 0 ? 0 : PI) + (q - .5) * .7, e * (PI / 2 - a) * .85], scale: lod ? [.4, .2, .44] : big * (1.12 + q * .16), tint: age(k * 5 + 2, .95) }); }
  // the crown: a sun of long bones behind one giant's head
  for (const e of lod ? [0] : [1, -1]) for (let k = 0, K = [11, 9, 5][lod]; k < K; k++) { const a = lerp(-1.42, 1.42, k / (K - 1)), l = 1.15 + .25 * (k % 2) - .12 * abs(a); s.add(put(femur(lod ? 14 : 26), { rot: [-PI / 2, 0, 0], scale: [1.5, 1.5, l] }), 'bone', { at: [sin(a) * .5 * l, 5.4 + cos(a) * .34 * l, e * (D / 2 - .1)], rot: [0, 0, -a], tint: age(k * 3 + 1) }); }
  for (const e of [1, -1]) lay(s, face([150, 60, 20][lod]), [0, 4.98, e * (D / 2 - .1)], e > 0 ? 0 : PI, { size: 3.5, pitch: .14, tint: [1.08, 1.05, .97] });
  return s.shade({ reach: 1.2, dark: .3 });
}

// A rib of something that was too large: it stands on its root, leans back a little and comes over toward +x. A strap, broad
// across, with a round back, a groove along its belly and a knuckle low down where it met the spine.
function rib(lod, { w, h, d, seed, sides, steps }) {
  const s = new Shape(), line = []; let x = 0, y = 0; const K = 200;
  for (let k = 0; k <= K; k++) { line.push([x, y]); const t = k / K, a = lerp(-.24, 2.02, t ** 1.55); x += sin(a); y += cos(a); }
  const lo = min(...line.map(p => p[0])), hi = max(...line.map(p => p[0])), top = max(...line.map(p => p[1])), thick = t => d * (.36 * (1 - t) ** .75 + .055 + .05 * bump(t, .1, .07)), broad = t => d * (.47 * (1 - .74 * t ** 1.25) * (1 - .16 * bump(t, .1, .1)) + .06 * bump(t, .03, .05)) * Math.sqrt(smooth(1.02, .93, t)) + .01;
  const X = v => (v - lo) / (hi - lo) * (w - d * .42) - w * .5 + d * .23 + w * .5 - d * .28 - 0, Y = v => v / top * (h - d * .2);
  const m = { p: [], n: [], uv: [], i: [] }; let run = 0, prev = null;
  for (let j = 0; j <= steps; j++) {
    const t = j / steps, q = t * K, k = min(K - 1, floor(q)), f = q - k, px = X(lerp(line[k][0], line[k + 1][0], f)), py = Y(lerp(line[k][1], line[k + 1][1], f)), dx = X(line[k + 1][0]) - X(line[k][0]), dy = Y(line[k + 1][1]) - Y(line[k][1]), l = hypot(dx, dy), ox = dy / l, oy = -dx / l;   // (o: toward the belly)
    if (prev) run += hypot(px - prev[0], py - prev[1]); prev = [px, py];
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * TAU, c = cos(a), e = sin(a), groove = c > 0 ? .3 * c ** 6 * smooth(0, .15, t) : 0, chip = 1 + .07 * fbm(i % sides * 1.7, run / d * 1.6, seed, seed, 3) - .22 * smooth(.42, .7, noise(i % sides * 2.3 + seed, run / d * 2.2, 5, seed)), th = thick(t) * (c > 0 ? .8 : 1) * (1 - groove), z = Math.sign(e) * abs(e) ** .88 * broad(t) * chip * (1 + .05 * sin(run / d * 1.1));
      const r = c * th * chip; m.p.push(px + ox * r, j ? py + oy * r : -.03 * d, z + d * .05 * sin(t * 5 + seed) * t); m.n.push(0, 0, 0); m.uv.push(a / TAU * max(1.6, round(d * 2.6 / 1.6) * 1.6), run);
    }
  }
  for (let j = 0; j < steps; j++) for (let i = 0; i < sides; i++) { const o = j * (sides + 1) + i, q = o + sides + 1; m.i.push(o, q, o + 1, o + 1, q, q + 1); }
  const flip = normals(m, 75), high = v => clamp(v / h);
  const tint = (x, y, z, nx, ny) => {
    const u = y / d, n = fbm(x / d * 1.4, u * .9, z / d * 1.4, seed, 4), crack = smooth(.66, .86, 1 - abs(noise(z / d * 4.2 + .6 * noise(u * .8, 1, 2, 5), u * .32, seed, 7))), flake = smooth(.16, .34, fbm(x / d * 2.3, u * 1.6, z / d * 2.3, seed + 9, 3));
    let c = mix3([1.05, 1.01, .93], [.7, .62, .48], smooth(-.1, .45, n)); c = mix3(c, [1.16, 1.14, 1.08], flake * .6); c = mix3(c, [.34, .31, .26], crack * .62 * smooth(1, .5, high(y) * .7)); c = mix3(c, cold, smooth(.1, -.6, ny) * .3); return mix3(c, [.32, .35, .31], smooth(d * 1.3, 0, y + n * d * .7) * .85);
  };
  s.add(flip, 'bone', { tint }); if (lod < 2) s.add(put(drum([[.62 * d, -.03 * d], [.5 * d, .07 * d], [.3 * d, .2 * d]], lod ? 7 : 11, seed, .35), { at: [X(0), 0, 0], scale: [.9, 1, 1.15] }), 'rock', { tint: [1.3, 1.25, 1.1] });
  return s.shade({ reach: d * .9, dark: .45 });
}
function bump(t, at, wide) { const q = (t - at) / wide; return Math.exp(-q * q); }

function vertebra() {
  const E = S.ellipsoid, L = S.limb, both = f => [f(1), f(-1)];
  const disc = (x, y, z) => { const r = hypot(x * .86, (y - .82) * 1.02), a = abs(z - .55) - .62, q = .72 + .11 * smooth(.2, .62, abs(z - .55)); return hypot(max(r - q, 0), max(a, 0)) + min(max(r - q, a), 0) - .05; };
  let f = S.blend(.16, disc, ...both(a => L([a * .55, 1.35, .3], [a * .62, 1.72, -.1], .26, .22)), ...both(a => L([a * .6, 1.6, -.1], [a * 1.24, 1.72, -.52], .24, .13)), ...both(a => L([a * .5, 1.75, .1], [a * .42, 1.98, .42], .19, .15)), ...both(a => L([a * .45, 1.6, -.25], [a * .4, 1.5, -.82], .18, .15)), L([0, 1.95, -.25], [0, 2.24, -1.45], .2, .12), ...both(a => L([a * .5, 1.78, -.05], [0, 2.02, -.3], .2, .2)));
  f = S.carve(.08, f, S.limb([0, 1.62, 1], [0, 1.62, -1.4], .3, .3), E([.62, .6, .14], [0, .82, 1.24]), E([.5, .5, .12], [0, .82, -.14]));
  f = S.rough(f, .05, .5, 4); const m = weld(carve(f, [-1.5, -.02, -1.7], [1.5, 2.6, 1.4], .062, 0, { floor: true })), tint = (x, y, z, nx, ny, nz) => { const n = fbm(x * .9, y * .9, z * .9, 6, 4); let c = mix3([1.04, 1, .92], [.7, .62, .48], smooth(-.1, .5, n)); c = mix3(c, [.5, .42, .32], smooth(.18, .36, fbm(x * 3, y * 3, z * 3, 8, 2)) * smooth(.8, 1, abs(nz)) * .8); return mix3(c, [.34, .37, .32], smooth(.7, 0, y + n * .5) * .85); };
  return [1500, 420, 90].map(n => new Shape().add(boxUV(less(m, n, .4)), 'bone', { tint }).shade({ reach: 1.2, dark: .28 }));
}

// A small house for a light: long bones below, an arched niche full of candles, skulls round its mouth, wax down its front.
function shrine(lod) {
  const s = new Shape(), T = worn(2.6, 17), W = .74, D = .68, SY = 1.42, IN = .46, n = [10, 6, 4][lod], big = lod === 2 ? 2 : BIG;
  if (lod === 2) {
    course(s, 'femurs', -W, W, 0, 1.9, D, { nx: 1, ny: 1, tint: T, belly: 0 }); for (const e of [1, -1]) s.add(boxUV(sheet((u, v) => [(u - .5) * W * 2 * e, 1.9 + v * .39 * (1 - abs(u - .5) * 2), e * D / 2], 2, 1, { double: false })), 'skulls', { tint: T });
    s.add(boxUV(sheet((u, v) => { const x = (u - .5) * IN * 2; return [x, lerp(.84, SY + Math.sqrt(max(0, IN * IN - x * x)), v), D / 2 + .02]; }, 4, 2, { double: false })), 'wax', { tint: (x, y) => mix3([.9, .55, .26], HOT, smooth(.8, .1, hypot(x, y - 1.05))), glow: (x, y) => .2 + .5 * smooth(.6, 0, hypot(x, y - 1)) });
    for (const e of [1, -1]) for (let k = 0; k < 2; k++) s.add(CAP, 'bone', { at: [e * (.2 + k * .42), 2.22 - k * .2, 0], scale: [.4, .26, .55], tint: age(k + e + 3) }); s.add(CAP, 'bone', { at: [0, 2.26, 0], scale: [.36, .32, .4] });
    for (const [x, y] of [[-.3, 1.05], [-.1, 1.12], [.12, 1.1], [.3, 1.02], [0, 1.22], [.56, .2]]) flame(s, x, y, .42, .11, { lod }); return s.shade({ reach: .7, dark: .4 });
  }
  const warm = (x, y, z, ...q) => { const k = smooth(.75, .1, hypot(x, y - 1.15)) * smooth(.36, .1, z); return mix3(T(x, y, z, ...q), [1.9, 1.25, .62], k * .75); };
  course(s, 'stone', -W, W, 0, .14, D, { out: .06, nx: 2, ny: 1, tint: T, belly: .02 }); course(s, 'femurs', -W, W, .14, .74, D, { nx: lod ? 2 : 4, ny: lod ? 1 : 2, tint: T, belly: .03 }); course(s, 'stone', -W, W, .74, .84, D, { out: .04, nx: 2, ny: 1, tint: warm, belly: .02 });
  // piers, the wall over the arch, vault and back of the niche
  const rim = a => [-cos(a) * IN, SY + sin(a) * IN], roofY = x => 2.3 - abs(x) * .52;
  for (const e of [1, -1]) course(s, 'femurs', -.14, .14, .84, roofY(W - .14), D, { cx: e * (W - .14), nx: 1, ny: lod ? 1 : 2, tint: warm, belly: 0, sag: x => -.52 * e * x });
  s.add(boxUV(sheet((u, v) => { const [x, y] = rim(u * PI); return [x, lerp(y, roofY(x), v), D / 2 + .004]; }, n, 1, { double: false })), 'skulls', { tint: warm });
  s.add(sheet((u, v) => { const [x, y] = rim((1 - u) * PI); return [x, y, D / 2 - v * .52]; }, n, lod ? 1 : 2, { width: 1.4, height: .5, double: false }), 'femurs', { tint: warm, glow: .1 });
  s.add(boxUV(sheet((u, v) => [(u - .5) * IN * 2.1, .84 + v * 1.12, -.17], lod ? 2 : 4, lod ? 2 : 4, { double: false })), 'skulls', { tint: (x, y, z) => mix3([1.9, 1.3, .7], [.5, .36, .24], smooth(.15, .75, hypot(x, y - 1.05))), glow: (x, y) => .3 * smooth(.7, .1, hypot(x, y - 1.05)) });
  s.add(boxUV(sheet((u, v) => { const x = (.5 - u) * W * 2; return [x, lerp(.84, roofY(x), v), -D / 2]; }, lod ? 2 : 4, lod ? 1 : 2, { double: false })), 'skulls', { tint: T });
  for (const e of [1, -1]) s.add(put(box(W * 1.22, .07, D + .12, .012), { at: [e * W * .52, roofY(W * .52) - .02, 0], rot: [0, 0, -e * .48] }), 'stone', { tint: T });
  // skulls round the mouth, along the gable, one great one looking down
  const N = [9, 8, 5][lod]; for (let k = 0; k < N; k++) { const a = (k + .5) / N * PI, [x, y] = [-cos(a) * (IN + .1), SY + .0 + sin(a) * (IN + .09)], q = h01(k, 3); s.add(skull(SKULLS[lod]), 'bone', { at: [x, y, D / 2 - .03], rot: [.05, (q - .5) * .4, PI / 2 - a], scale: big * .94, tint: warm }); }
  for (const e of [1, -1]) for (let k = 0; k < 4; k++) { const x = e * (.18 + k * .185), q = h01(k, e); if (lod) s.add(CAP, 'bone', { at: [x, roofY(x) - .03, 0], scale: [.26, .24, .5], tint: age(k * 5 + e + 3) }); else for (const [z, yaw] of [[.17, 0], [-.17, PI]]) lay(s, skull(SKULLS[lod]), [x, roofY(x) - .03, z], yaw + (q - .5) * .5, { size: big * (.95 + q * .1), roll: -e * .18, tint: age(k * 5 + e + 3) }); }
  lay(s, skull(lod ? SKULLS[lod] : 240, 0), [0, 2.27, .06], 0, { size: lod === 2 ? 2 : 1.75, pitch: .16, tint: [1.08, 1.04, .94] });
  // candles in three ranks, wax over the sill
  const C = [[0, .24, .34], [-.17, .12, .26], [.17, .13, .27], [-.31, .2, .16], [.32, .22, .2], [-.09, .05, .15], [.1, .04, .19], [-.24, .02, .11], [.25, .01, .14], [-.38, .0, .13], [.02, -.06, .22]]; const K = [11, 9][lod];
  C.slice(0, K).forEach(([x, z, h]) => candle(s, x, .84, .02 + z * .95, h, lod, .027)); if (!lod) for (const [x, h] of [[-.56, .12], [.5, .16], [.62, .08]]) candle(s, x, .02, .42, h, lod);
  if (lod < 2) for (let k = 0; k < [9, 3][lod]; k++) { const x = lerp(-.4, .4, k / [8, 2][lod]) + (h01(k, 1) - .5) * .06, l = .12 + h01(k, 2) * .5; s.add(tube([[x, .855, .16, .02], [x, .862, .375, .034], [x, .8, .4, .03], [x + .01, .84 - l * .6, .375, .02], [x, .84 - l, .37, .012]], lod ? 3 : 5, { cap: false }), 'wax', { tint: [1.12, 1.02, .82], glow: .04 }); }
  return s.shade({ reach: .7, dark: .36 });
}

// A standing light: three long bones for feet, a spine for a stem, a skull on it with a candle on its crown and four on ribs.
function boneLamp(lod) {
  const s = new Shape(), old = k => age(k, 1), side = [40, 20, 20][lod];
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + .3; s.add(femur(LONGS[lod] + (lod ? 0 : 16)), 'bone', { at: [sin(a) * .11, .2, cos(a) * .11], rot: [1.08, a, 0], scale: [1.05, 1.05, 1], tint: old(k + 1) }); }
  if (lod < 2) for (let k = 0, n = 27; k < n; k++) { const y = .34 + k * .054, t = k / n; if (lod && k % 2) continue; s.add(knuckle(side), 'bone', { at: [.022 * sin(y * 3.1), y, .016 * cos(y * 2.6)], rot: [.12 * cos(y * 3), .3 + t * 2.4, .1 * sin(y * 4)], scale: [1.35 - t * .35, lod ? 2.4 : 1.3, 1.35 - t * .35], tint: old(k * 3) }); }
  else s.add(lathe([[.05, .3], [.036, 1.8]], 4), 'bone', { tint: [.9, .84, .72] });
  const heads = lod === 2 ? 2 : 4;
  for (let k = 0; k < heads; k++) { const a = k / heads * TAU + .5, l = []; for (let j = 0, n = lod ? 2 : 4; j <= n; j++) { const t = j / n; l.push([sin(a) * .2 * sin(t * 1.9) * 1.05, 1.62 + .34 * t ** 1.7, cos(a) * .2 * sin(t * 1.9) * 1.05, lerp(.019, .011, t)]); } s.add(tube(l, lod ? 3 : 5), 'bone', { tint: old(k * 3 + 1) }); const e = l[l.length - 1]; candle(s, e[0], e[1] - .01, e[2], .1 + .05 * h01(k, 4), lod, .021); }
  lay(s, skull(lod ? SKULLS[lod] : 240, lod ? 0 : 1), [0, 1.8, .02], 0, { size: 1.3, pitch: .06, tint: (x, y, z) => mix3([1.05, 1, .9], [1.3, 1.1, .72], smooth(1.92, 2.06, y)) });
  if (lod < 2) s.add(lathe([[.075, 0], [.06, .045], [.03, .07]], lod ? 5 : 8, { hard: 60 }), 'wax', { at: [0, 2.03, 0], tint: [1.15, 1.02, .8], glow: .08 }); candle(s, 0, 2.07, 0, .22, lod, .03);
  return s.shade({ reach: .4, dark: .42, bias: .008 });
}

/* ---------------------------------------------------------------- the city */
const HOT = [2.3, 1.32, .5], warmth = (x, y, r) => smooth(r, 0, hypot(x, y));
// An opening in a wall, its foot at the origin, looking +z: jambs of long bones, an arch of skulls, and in it a lit window
// (a skin stretched for a pane) behind upright bones, or a slab with the dead carved on it, or a blind niche.
function opening(lod, { w = 1.2, spring = 1.6, kind = 'door', bars = 4, tint, sill = true, size = BIG, seed = 1, fine = 0 }) {
  const s = new Shape(), r = w / 2, nu = [8, 4, 2][lod], T = tint || worn(3, 5), mid = spring * .55, top = x => spring + Math.sqrt(max(0, r * r - x * x));
  const lit = kind === 'lit', layer = lit ? 'hide' : kind === 'door' ? 'dead' : 'skulls';
  const shade = lit ? (x, y) => mix3([1.5, .62, .2], [4.2, 2.9, 1.35], warmth(x, y - mid * .6, w * 1.1) ** 1.2) : (x, y, z) => mul3(mix3(T(x, y, z), [.5, .62, .64], .5), lerp(.62, .26, smooth(0, spring + r, y)) + .3 * smooth(.35, 0, y));
  s.add(boxUV(sheet((u, v) => { const x = (u - .5) * w; return [x, top(x) * v, .07]; }, nu, lod ? 1 : 4, { double: false })), layer, { tint: shade, glow: lit ? (x, y) => .2 + .6 * warmth(x, y - mid * .7, w) : 0 });
  if (lod < 2) for (const e of [1, -1]) course(s, 'femurs', -.11, .11, 0, spring, .32, { cx: e * (r + .11), nx: 1, ny: lod ? 1 : 2, tint: T, belly: 0, back: false });
  if (sill && lod < 2) course(s, 'stone', -r - .3, r + .3, -.14, 0, .62, { nx: lod ? 1 : 2, ny: 1, tint: lit ? (x, y, z) => mix3(T(x, y, z), HOT, .4) : T, belly: 0, back: false });
  if (lit && !lod && bars) for (const [x, h] of [[-.27, .2], [.05, .28], [.24, .15]]) candle(s, x * w, 0, .2, h, 0, .03);
  if (lit && !lod) for (let k = 0; k < bars; k++) { const x = ((k + .5) / bars - .5) * w, h = top(x); s.add(put(femur(LONGS[lod]), { rot: [PI / 2, 0, 0] }), 'bone', { at: [x, h / 2, .12], scale: [1.25, h / .47, 1.25], tint: [.32, .25, .18] }); }
  if (lod === 2 || lod && !fine) { s.add(sheet((u, v) => { const a = (1 - u) * PI, q = r + .24 * v; return [cos(a) * q, spring + sin(a) * q, .17]; }, lod === 2 ? 4 : 7, 1, { width: 3, height: .3, double: false }), 'skulls', { tint: T }); return s; }
  const n = max(5, round(PI * (r + .12) / (WIDE * size / BIG * 1.04)));
  for (let k = 0; k < n; k++) { const a = (k + .5) / n * PI, q = h01(k, seed); s.add(face(fine ? SKULLS[lod] : 20), 'bone', { at: [-cos(a) * (r + .11), spring + sin(a) * (r + .11), .1], rot: [.06, (q - .5) * .4, PI / 2 - a], scale: size * (.96 + q * .1), tint: lit ? (x, y, z) => mix3(age(k * 3 + seed), HOT, .35) : age(k * 3 + seed) }); }
  return s;
}
// A rose laid on a wall: a head, long bones round it like rays, a ring of heads.
function rose(lod, r = .7, { n = 11, seed = 2, hot = 0 } = {}) {
  const s = new Shape(); if (lod) return s.add(sheet((u, v) => [sin(u * TAU) * r * v, cos(u * TAU) * r * v, .12 * v], [0, 12, 6][lod], 1, { width: 2.4, height: .8, double: false }), 'skulls', { tint: [.9, .86, .78] });
  for (let k = 0; k < n; k++) { const a = k / n * TAU; s.add(put(femur(26), { rot: [-PI / 2, 0, 0], scale: [1.35, 1.35, r * 1.35] }), 'bone', { at: [sin(a) * r * .55, cos(a) * r * .55, .03], rot: [0, 0, -a], tint: age(k * 3 + seed) }); }
  const m = max(8, round(TAU * r / WIDE)); for (let k = 0; k < m; k++) { const a = (k + .5) / m * TAU; s.add(face(20), 'bone', { at: [sin(a) * r * .98, cos(a) * r * .98 - .1, 0], rot: [0, (h01(k, seed) - .5) * .4, 0], scale: [BIG, BIG, BIG * .8], tint: age(k * 5 + seed) }); }
  return s.add(face(60), 'bone', { at: [0, -.2, .02], scale: [2.5, 2.5, 1.35], tint: mix3([1.06, 1.02, .94], HOT, hot) });
}
const onto = (s, sub, x, y, z, yaw = 0) => s.join(sub, { at: [x, y, z], rot: [0, yaw, 0] });
const cone = (s, x, y, z, w, h, lod, k = 1) => s.add(drum([[w * .5, 0], [w * .42, h * .25], [w * .16, h * .72], [0, h]], lod === 2 ? 4 : 6, k, .1), 'bone', { at: [x, y, z], tint: age(k) });

// 7.6 x 7.2 x 5.6: somebody still has a light on.
function house(lod) {
  const s = new Shape(), T = worn(5.5, 31), W = 3.6, D = 5.1, n = [8, 4, 2][lod], C = (layer, y0, y1, out = 0, ny = 1, o = {}) => course(s, layer, -W, W, y0, y1, D, { out, nx: n, ny: lod ? 1 : ny, seed: 31, tint: T, belly: .07, ...o });
  if (lod === 2) { C('femurs', 0, 1.5); C('skulls', 1.5, 2.1); C('femurs', 2.1, 3.3); C('skulls', 3.3, 4.1, .05); }
  else { C('stone', 0, .3, .08); C('femurs', .3, 1.5, 0, 3); C('skulls', 1.5, 2.1, .04); C('femurs', 2.1, 3.3, 0, 3); C('stone', 3.3, 3.45, .14); C('skulls', 3.45, 4.05, .04, 2); }
  // two stepped gables and a roof of long bones between
  const steps = [[3.1, 4.75, 'femurs'], [2.15, 5.35, 'skulls'], [1.15, 5.95, 'femurs'], [.45, 6.45, 'skulls']];
  for (const e of [1, -1]) { let y = 4.05; for (const [w, y1, layer] of steps) { course(s, layer, -w, w, y, y1, .62, { cz: e * (D / 2 - .33), nx: lod ? 2 : 4, ny: 1, seed: 7, tint: T, belly: .02 }); y = y1; } }
  for (const e of [1, -1]) s.add(boxUV(sheet((u, v) => { const x = e * lerp(3.75, 0, v), z = (u - .5) * (D - 1) * e * -1; return [x, lerp(4.06, 5.9, v) - .14 * sin(v * PI) * (1 + noise(z, v, e, 4)), z]; }, lod ? 2 : 6, lod ? 1 : 3, { double: false })), 'femurs', { tint: (x, y, z) => mul3(T(x, y, z), .7) });
  // the front: a door nobody opens, a window with a light, a rose in the gable
  const z = D / 2; onto(s, opening(lod, { w: 1.24, spring: 1.75, kind: 'door', tint: T, seed: 3, fine: 1 }), -1.75, .16, z + .02); onto(s, opening(lod, { w: 1.15, spring: 1.1, kind: 'lit', tint: T, seed: 5, fine: 1 }), 1.55, 1.25, z + .02);
  onto(s, rose(lod, .62, { seed: 4 }), 0, 4.72, z - .02); onto(s, opening(lod, { w: .8, spring: .9, kind: 'blind', tint: T, seed: 9 }), 1.2, 1.5, -z - .02, PI); onto(s, opening(lod, { w: 1, spring: 1.4, kind: 'blind', tint: T, seed: 8 }), W + .02, .9, .4, PI / 2); onto(s, opening(lod, { w: 1, spring: 1.4, kind: 'blind', tint: T, seed: 7 }), -W - .02, .9, -.5, -PI / 2);
  // skulls on every edge that would be a straight line
  const big = { step: lod ? .42 : .3, size: lod ? 2.1 : 1.55, h: 5.5, weight: lod ? 0 : 20 };
  if (lod < 2) for (const e of [1, -1]) {
    row(s, [-W, 3.45, e * (z + .04)], [W, 3.45, e * (z + .04)], e > 0 ? 0 : PI, lod, { ...big, seed: 3 + e }); row(s, [e * (W + .02), 4.04, -z + .8], [e * (W + .02), 4.04, z - .8], e * PI / 2, lod, { ...big, seed: 13 + e });
    let y = 4.05, last = W; for (const [w, y1] of steps) { for (const q of [1, -1]) row(s, [q * w, y - .01, e * (z - .3)], [q * last, y - .01, e * (z - .3)], e > 0 ? 0 : PI, lod, { ...big, seed: floor(w * 9) + q + e, gone: 0 }); y = y1; last = w; }
    row(s, [-.45, 6.44, e * (z - .3)], [.45, 6.44, e * (z - .3)], e > 0 ? 0 : PI, lod, { ...big, gone: 0 });
  } else for (const e of [1, -1]) for (const [w, y1] of steps) for (const q of [1, -1]) s.add(CAP, 'bone', { at: [q * (w - .2), y1 - .02, e * (z - .3)], scale: [.4, .28, .4], tint: [1, .95, .85] });
  // and up its corners, where they are bonded in like quoins
  if (!lod) for (const [q, e] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let k = 0; k < 10; k++) lay(s, face(k < 7 && e > 0 ? 60 : 20), [q * (W - .11), .28 + k * .3, e * (z - .11)], atan2(q, e) + (h01(k, q + e * 2) - .5) * .9, { size: 1.75 + .3 * h01(k, 5), roll: (h01(k, 3) - .5) * .25, tint: age(k * 3 + q + 2) });
  cone(s, 0, 6.6, z - .3, .3, .75, lod); if (!lod) for (const [x, h] of [[-2.7, .2], [-2.5, .12], [-.95, .16]]) candle(s, x, .02, z + .5, h, lod, .035);
  return s.shade({ reach: 1.6, dark: .3, rays: 40 });
}

// 5.4 x 15.6 x 5.4, round: two storeys, a lantern on pillars with a fire in it, a cap of skulls and the claws of a hand.
function tower(lod) {
  const s = new Shape(), seg = [18, 10, 7][lod], T = worn(9, 41), C = (layer, y0, y1, r0, r1 = r0, rough = .025) => s.add(warp(lathe([[r0, y0], [r1, y1]], seg, { hard: 60, tile: TILE[layer] }), (x, y, z) => { const k = 1 + rough * noise(x, y * .8, z, 41) + (y > .1 && y < 8 ? .012 * noise(x * 3, y * 2, z * 3, 4) : 0); return [x * k, y, z * k]; }, 60), layer, { tint: T });
  const lip = (y, r, h = .2) => lod === 2 || s.add(drum([[r - .3, y], [r, y + .02], [r + .02, y + h - .02], [r - .4, y + h]], seg, 3, .02), 'stone', { tint: T });
  const crown = (y, r, size, tilt = 0) => { const n = round(TAU * r / (.182 * size)); if (lod) { const m = [0, 22, 9][lod]; for (let k = 0; k < m; k++) { const a = k / m * TAU; s.add(CAP, 'bone', { at: [sin(a) * r, y, cos(a) * r], rot: [0, a, 0], scale: [6 / m, .22, 6 / m], tint: age(k * 3) }); } return; } const m = n, R = rng(round(y * 10)); for (let k = 0; k < m; k++) { const a = k / m * TAU; if (R() < .05) continue; lay(s, skull(20), [sin(a) * r, y + (R() - .5) * .03, cos(a) * r], a + (R() - .5) * .4, { size: size * (.94 + R() * .12), pitch: tilt, roll: (R() - .5) * .16, tint: age(floor(R() * 99)) }); } };
  C('stone', 0, .4, 2.62, 2.55); C('femurs', .4, 1.5, 2.42, 2.38); C('skulls', 1.5, 2.4, 2.42, 2.4); C('femurs', 2.4, 3.9, 2.36, 2.3); lip(3.9, 2.62); crown(4.08, 2.42, 1.9);
  C('femurs', 4.1, 5.4, 2.02, 1.98); C('skulls', 5.4, 6.6, 2.02, 2); C('femurs', 6.6, 8.1, 1.96, 1.9); lip(8.1, 2.3); crown(8.28, 2.1, 2);
  // the lantern
  const L = 7; for (let k = 0; k < L; k++) { const a = (k + .5) / L * TAU, F = [10, 5, 3][lod]; s.add(boxUV(lathe(lod ? [[.24, 8.28], [.2, 10.8]] : [[.26, 8.28], [.2, 8.45], [.17, 10.5], [.28, 10.8]], F, { hard: 30 })), 'femurs', { at: [sin(a) * 1.62, 0, cos(a) * 1.62], tint: (x, y, z) => mix3(T(x, y, z), HOT, .5 * smooth(1.75, 1.45, hypot(x, z)) * smooth(10.8, 8.6, y)) }); if (!lod) s.add(face(20), 'bone', { at: [sin(a) * 1.72, 10.3, cos(a) * 1.72], rot: [.1, a, 0], scale: 2, tint: age(k * 3) }); }
  s.add(drum([[1.95, 8.2], [1.95, 8.3], [.7, 8.36], [.62, 8.8], [.86, 9.05], [.6, 9.0], [0, 8.95]], [12, 7, 5][lod], 5, .03), 'stone', { tint: (x, y, z) => mix3([.8, .76, .68], HOT, smooth(1.9, .5, hypot(x, z)) * .9), glow: (x, y, z) => .55 * smooth(.9, .3, hypot(x, z)) * smooth(8.5, 8.9, y) });
  for (let k = 0, n = [9, 6, 3][lod]; k < n; k++) { const a = k * 2.4, q = .13 * Math.sqrt(k); flame(s, sin(a) * q, 8.96, cos(a) * q, 1.05 - q * .7, { lod, wide: .16 }); }
  s.add(drum([[1.6, 10.72], [2.02, 10.78], [2.05, 11], [1.7, 11.08]], seg, 6, .02), 'stone', { tint: T }); s.add(lathe([[0, 10.76], [1.8, 10.77]].reverse(), seg), 'stone', { tint: (x, y, z) => mix3([.6, .55, .5], HOT, smooth(1.9, .2, hypot(x, z)) * .7), glow: .12 });
  C('skulls', 11.05, 12, 1.72, 1.3, .03); C('skulls', 12, 13.1, 1.3, .62, .03); C('femurs', 13.1, 13.8, .62, .34, .03); crown(11.05, 1.76, 2.1, -.1); if (!lod) { crown(11.95, 1.3, 2, -.3); crown(12.95, .7, 1.8, -.3); }
  for (let k = 0, n = [5, 5, 3][lod]; k < n; k++) { const a = k / n * TAU + .3, l = []; for (let j = 0, m = lod ? 3 : 6; j <= m; j++) { const t = j / m; l.push([sin(a) * (.26 + .34 * sin(t * 2.3)), 13.6 + 1.9 * t, cos(a) * (.26 + .34 * sin(t * 2.3)), lerp(.1, .02, t)]); } s.add(tube(l, lod ? 3 : 5), 'bone', { tint: [1.05, 1, .9] }); }
  onto(s, opening(lod, { w: 1.3, spring: 1.9, kind: 'door', tint: T, seed: 3, fine: 1 }), 0, .16, 2.45); for (const [a, y] of [[.4, 5.05], [2.5, 5.35], [4.5, 5.05]]) onto(s, opening(lod, { w: .72, spring: 1.05, kind: 'lit', bars: 3, tint: T, sill: false, seed: 5 }), sin(a) * 2.03, y, cos(a) * 2.03, a);
  if (lod < 2) for (const a of [1.5, 3.1, 4.7]) onto(s, rose(lod, .6, { seed: round(a) }), sin(a) * 2.42, 2.85, cos(a) * 2.42, a);
  return s.shade({ reach: 1.6, dark: .32, rays: 40 });
}

// 4.8 x 5.2 x 2.4: a tomb front. Two pillars, a gable, and between them a door into the hill of bones, three steps down.
function tomb(lod) {
  const s = new Shape(), T = worn(4.5, 51), W = 2.2, D = 1.7, r = .72, SY = 1.85, z = D / 2, n = [10, 6, 4][lod], roofY = x => 4.55 - abs(x) * .52, back = -.55;
  for (const e of [1, -1]) { const o = { cx: e * (W + r) / 2, nx: lod ? 1 : 3, seed: 51 + e, tint: T, belly: .04 }, H = (W - r) / 2, C = (layer, y0, y1, out, ny = 1) => course(s, layer, -H, H, y0, y1, D, { ...o, out, ny: lod ? 1 : ny }); if (lod === 2) { C('femurs', 0, 1.5, 0); C('skulls', 1.5, 3.1, 0); } else { C('stone', 0, .25, .06); C('femurs', .25, 1.2, 0, 2); C('skulls', 1.2, 1.8, .03); C('femurs', 1.8, 3.1, 0, 2); } }
  const rim = a => [-cos(a) * r, SY + sin(a) * r]; s.add(boxUV(sheet((u, v) => { const [x, y] = rim(u * PI); return [x, lerp(y, 3.1, v), z + .01]; }, n, 1, { double: false })), 'skulls', { tint: T });
  course(s, 'femurs', -r, r, 2.62, 3.1, D, { nx: 1, ny: 1, tint: T, belly: 0, ends: false }); course(s, 'stone', -W, W, 3.1, 3.28, D, { out: .14, nx: lod ? 2 : 4, ny: 1, tint: T, belly: .02 });
  // gable
  for (const e of [1, -1]) s.add(boxUV(sheet((u, v) => { const x = (u - .5) * W * 2 * e; return [x, lerp(3.28, roofY(x), v), e * z * .92]; }, lod ? 2 : 6, 1, { double: false })), 'skulls', { tint: T });
  for (const e of [1, -1]) s.add(put(box(W * 1.2, .13, D + .16, .02), { at: [e * W * .53, roofY(W * .53) + .02, 0], rot: [0, 0, -e * .48] }), 'stone', { tint: T });
  // the way in: jambs, vault, dark that is still teal, and the slab at its end with the dead climbing on it
  const deep = (x, y, z2) => mix3([.2, .29, .31], T(x, y, z2), smooth(back - .1, z, z2) ** 1.3);
  s.add(sheet((u, v) => { const t = u * (PI * r + SY * 2), q = lerp(z, back, v); const p = t < SY ? [r, t] : t < SY + PI * r ? [cos((t - SY) / r) * r, SY + sin((t - SY) / r) * r] : [-r, SY * 2 + PI * r - t]; return [p[0], p[1], q]; }, [16, 9, 5][lod], lod ? 1 : 3, { width: 6, height: 1.4, double: false }), 'femurs', { tint: deep });
  s.add(boxUV(sheet((u, v) => { const x = (u - .5) * r * 2; return [x, v * (SY + Math.sqrt(max(0, r * r - x * x))), back]; }, n, lod ? 2 : 4, { double: false })), 'dead', { tint: (x, y) => mix3([.34, .45, .47], [1.5, .85, .4], .75 * smooth(1.1, .1, hypot(x, y - .25))) });
  if (lod < 2) for (let k = 0; k < 2; k++) s.add(box(r * 2, .12 * (k + 1), .34, lod ? 0 : .01), 'stone', { at: [0, 0, back + .2 + .3 * (1 - k)], tint: deep });
  if (lod < 2) { for (let k = 0, m = [12, 9][lod]; k < m; k++) { const a = (k + .5) / m * PI, q = h01(k, 6); s.add(face(SKULLS[lod]), 'bone', { at: [-cos(a) * (r + .12), SY + sin(a) * (r + .12), z - .02], rot: [.05, (q - .5) * .3, PI / 2 - a], scale: BIG * 1.1, tint: age(k * 3) }); } }
  // pillars, rose, the row along the cornice, heads up the gable
  for (const e of [1, -1]) { const F = [28, 9, 4][lod], x = e * 1.5; s.add(boxUV(warp(lathe(lod === 2 ? [[.28, 0], [.28, 3.08]] : [[.3, 0], [.24, .25], [.22, 2.7], [.32, 3.08]], F, { hard: 25 }), (a, y, b) => { const k = lod ? 1 : 1 + .09 * cos(atan2(a, b) * F / 2); return [a * k, y, b * k]; }, 30)), 'bone', { at: [x, 0, z + .22], tint: (a, y, b) => mul3(T(a, y, b), lod ? .9 : .72 + .4 * smooth(.2, .28, hypot(a - x, b - z - .22))) }); if (!lod) for (const y of [1.45, 2.78]) for (let k = 0; k < 4; k++) { const a = (k - 1.5) * 1.05; lay(s, face(60), [x + sin(a) * .22, y, z + .22 + cos(a) * .22], a, { tint: age(k * 3 + round(y * 7)) }); } }
  onto(s, rose(lod, .46, { seed: 6 }), 0, 3.8, z * .92 + .06); if (lod < 2) row(s, [-W, 3.27, z + .02], [W, 3.27, z + .02], 0, lod, { seed: 8, h: 4.5, weight: lod ? 0 : 20, size: lod ? 2 : BIG, step: lod ? .42 : WIDE });
  for (const e of [1, -1]) for (let k = 0, m = [8, 6, 3][lod]; k < m; k++) { const x = e * lerp(.28, W + .1, (k + .5) / m); if (lod) s.add(CAP, 'bone', { at: [x, roofY(x) + .05, 0], scale: [.55, .22, .7], tint: age(k) }); else for (const q of lod ? [0] : [.55, -.55]) lay(s, skull(20), [x, roofY(x) + .07, q], q < 0 ? PI : 0, { size: lod ? 2.1 : 1.6, roll: -e * .3, tint: age(k * 5 + e) }); }
  lay(s, skull(lod ? 20 : 240), [0, 4.55, .3], 0, { size: 2.6, pitch: .2, tint: [1.08, 1.04, .95] });
  const C2 = [[-.5, .1, .28], [-.34, .28, .18], [.52, .16, .34], [.36, .34, .14], [-.62, .4, .12], [.62, .42, .2], [-1.98, .62, .3], [2.0, .58, .22], [-.44, -.2, .22], [.46, -.14, .2]]; C2.slice(0, [10, 7, 4][lod]).forEach(([x, q, h]) => candle(s, x, .02, z + q - .3, h, lod, .035));
  return s.shade({ reach: 1.5, dark: .3 });
}

// 8 x 5 x 1.1, two bays of nearly three metres: a walk under skulls.
function arcade(lod) {
  const s = new Shape(), T = worn(4.6, 61), r = 1.45, SY = 2.35, D = .8, top = 4.4, n = [9, 6, 4][lod], X = [-3.55, 0, 3.55];
  for (const x of X) {
    const F = [24, 8, 4][lod]; s.add(boxUV(warp(lathe(lod === 2 ? [[.32, 0], [.32, SY]] : [[.34, .22], [.3, .4], [.27, 1.9], [.36, SY - .12]], F, { hard: 25 }), (a, y, b) => { const k = lod ? 1 : 1 + .08 * cos(atan2(a, b) * F / 2); return [a * k, y, b * k]; }, 30)), 'bone', { at: [x, 0, 0], tint: (a, y, b) => mul3(T(a, y, b), lod ? .95 : .7 + .4 * smooth(.25, .34, hypot(a - x, b))) });
    if (lod < 2) { s.add(box(.86, .24, .86, lod ? 0 : .04), 'stone', { at: [x, 0, 0], tint: T }); s.add(box(.8, .16, .84, lod ? 0 : .03), 'stone', { at: [x, SY - .14, 0], tint: T }); }
    if (!lod) for (const y of [1.1, SY - .42]) for (let k = 0, m = 8; k < m; k++) { const a = k / m * TAU + y; lay(s, face(y < 1.5 ? 20 : 60), [x + sin(a) * .26, y, cos(a) * .26], a, { tint: age(k * 3 + round(x * 2 + y * 9)) }); }
  }
  for (const c of [-1.775, 1.775]) {
    const rim = a => [c - cos(a) * r, SY + sin(a) * r];
    const out = Math.sign(c), wide = x => (x - c) * out > 0 ? c + (x - c) * (3.95 - 1.775) / r : c + (x - c) * 1.775 / r;
    for (const e of [1, -1]) s.add(boxUV(sheet((u, v) => { const a = (e > 0 ? u : 1 - u) * PI, [x, y] = rim(a); return [lerp(x, wide(x), min(1, v * 2)), lerp(y, top - .5, v < 1 ? v * .1 : 1), e * (D / 2 + .03 * noise(x, y, e, 3))]; }, [18, 10, 6][lod], 2, { double: false })), 'skulls', { tint: T });
    s.add(sheet((u, v) => { const [x, y] = rim((1 - u) * PI); return [x, y, (.5 - v) * D]; }, [18, 10, 6][lod], lod ? 1 : 2, { width: 4.8, height: D, double: false }), 'femurs', { tint: (x, y, z) => mul3(T(x, y, z), .8) });
    if (lod < 2) for (const e of [1, -1]) for (let k = 0, m = [17, 9][lod]; k < m; k++) { const a = (k + .5) / m * PI, [x, y] = [c - cos(a) * (r + .12), SY + sin(a) * (r + .12)], q = h01(k, c + e); if (q < .05) continue; s.add(face(lod || k % 2 ? 20 : 60), 'bone', { at: [x, y, e * (D / 2 - .04)], rot: [(q - .5) * .2, e > 0 ? 0 : PI, e * (PI / 2 - a)], scale: lod ? 2 : 1.4, tint: age(k * 3 + e) }); }
  }
  for (const e of [1, -1]) s.add(boxUV(sheet((u, v) => [e * 3.55, 0, 0].map((q, j) => j === 0 ? e * 3.95 : j === 1 ? lerp(SY, top - .5, v) : e * lerp(D / 2, -D / 2, u)), 1, 1, { double: false })), 'femurs', { tint: T });
  course(s, 'femurs', -3.95, 3.95, top - .52, top - .08, D, { out: .03, nx: lod ? 2 : 6, ny: 1, seed: 6, tint: T }); course(s, 'stone', -3.97, 3.97, top - .08, top + .06, D, { out: .08, nx: lod ? 2 : 6, ny: 1, seed: 6, tint: T, sag: x => .04 * sin(x * 1.7) });
  for (const e of [1, -1]) if (lod < 2) for (const x of [-3.55, 0, 3.55]) lay(s, face(lod ? 20 : 120), [x, 2.95, e * (D / 2 - .06)], e > 0 ? 0 : PI, { size: 2.4, pitch: .12, tint: [1.06, 1.02, .94] });
  if (lod === 2) crumbs(s, -3.9, 3.9, top + .06, .5, 12, 5); else row(s, [-3.9, top + .05, 0], [3.9, top + .05, 0], 0, lod, { seed: 6, h: 4.6, step: lod ? .42 : .3, size: lod ? 2.1 : 1.6, turned: .5, weight: lod ? 0 : 20 });
  return s.shade({ reach: 1.2, dark: .3 });
}

// 3.2 x 4.4 x 6: a stair that goes up to where there is nothing, its last steps fallen, and a light left on the highest.
function stair(lod) {
  const s = new Shape(), T = worn(4, 71), W = 1.4, N = 12, rise = .3, run = .44, z0 = 2.8, high = k => min(k, N) * rise;
  for (let k = 0; k < N; k++) {
    if (lod === 2 && k % 2) continue; const m = lod === 2 ? 2 : 1, y1 = (k + m) * rise, z1 = z0 - k * run, tilt = (h01(k, 3) - .5) * .02;
    s.add(boxUV(sheet((u, v) => [(u - .5) * W * 2, k * rise + v * rise * m, z1 + .02 * noise(u * 5, k, 1, 4)], lod ? 1 : 4, 1, { double: false })), 'femurs', { tint: T });
    s.add(boxUV(sheet((u, v) => [(u - .5) * W * 2, y1 + tilt * (u - .5) - .05 * sin(u * PI) * (k < 8), z1 - v * run * m], lod ? 1 : 4, 1, { double: false })), 'stone', { tint: (x, y, z) => mul3(T(x, y, z), .8 + .25 * smooth(1.2, .3, abs(x))) });
    if (!lod) for (let j = 0; j < 4; j++) { if (h01(k * 7 + j, 2) < .14) continue; s.add(femur(26), 'bone', { at: [(j - 1.5) * .68 + (h01(k, j) - .5) * .06, y1 - .035 - .04 * (k < 8 && (j === 1 || j === 2)), z1 + .02], rot: [0, PI / 2 + (j % 2) * PI, k + j], scale: [1.5, 1.5, 1.42], tint: age(k * 3 + j) }); }
  }
  const zEnd = z0 - N * run;
  for (const e of [1, -1]) { const m = { p: [], n: [], uv: [], i: [] }; for (let k = 0; k < N; k += lod === 2 ? 2 : 1) { const w = lod === 2 ? 2 : 1, b = m.p.length / 3, a0 = z0 - k * run, a1 = a0 - run * w, y = (k + w) * rise; m.p.push(e * W, 0, a0, e * W, 0, a1, e * W, y, a1, e * W, y, a0); for (let q = 0; q < 4; q++) { m.n.push(e, 0, 0); m.uv.push(0, 0); } m.i.push(...(e > 0 ? [b, b + 1, b + 2, b, b + 2, b + 3] : [b, b + 2, b + 1, b, b + 3, b + 2])); } s.add(boxUV(m), 'skulls', { tint: T }); if (lod < 2) for (let k = 0; k < N; k++) for (let j = 0; j < (lod ? 1 : 2); j++) if (h01(k, e + j) > .12) lay(s, skull(20), [e * (W - .02), (k + 1) * rise, z0 - (k + (lod ? .5 : .27 + j * .5)) * run], e * PI / 2 + (h01(k, j + 5) - .5) * .6, { size: lod ? 1.9 : 1.45, tint: age(k * 5 + j) }); }
  s.add(boxUV(sheet((u, v) => { const x = (.5 - u) * W * 2; return [x, v * (N * rise - .25 * smooth(-.4, 1.2, x)), zEnd - .06 + .12 * noise(x * 2, v * 4, 1, 6)]; }, lod ? 2 : 5, lod ? 2 : 6, { double: false })), 'skulls', { tint: T });
  // broken off: bones still sticking out where the next step was
  if (lod < 2) for (let k = 0; k < [16, 7][lod]; k++) s.add(femur(LONGS[lod]), 'bone', { at: [(h01(k, 1) - .5) * 2.5, 1.2 + h01(k, 2) * 2.3, zEnd - .12 - h01(k, 3) * .1], rot: [(h01(k, 4) - .5) * .5, (h01(k, 5) - .5) * .5, k], scale: 1.4, tint: age(k * 3) });
  for (const [x, z, h] of [[.3, .2, .3], [.52, .3, .18], [.12, .32, .14], [-.9, .25, .1]].slice(0, lod === 2 ? 2 : 4)) candle(s, x, N * rise - .03, zEnd + z, h, lod, .04); if (!lod) for (const [k, x, h] of [[2, 1.1, .2], [5, -1.12, .26], [7, 1.15, .16]]) candle(s, x, (k + 1) * rise, z0 - (k + .5) * run, h, lod, .035);
  return s.shade({ reach: 1.2, dark: .32 });
}

// 3 x 4.2 x 3, hanging by its top: every bone there is, eight arms with a head and a candle on each, strings of skulls between.
function chandelier(lod) {
  const s = new Shape(), n = lod === 2 ? 6 : 8, r = 1.3, yA = -2.6; let y = 0;
  if (lod < 2) for (let k = 0; k < 9; k++) { const l = []; for (let j = 0, m = lod ? 4 : 6; j <= m; j++) { const a = j / m * TAU; l.push([sin(a) * .045, y - .085 + cos(a) * .085, 0, .013]); } s.add(tube(l, 3, { cap: false }), 'iron', { rot: [0, k * PI / 2, 0], tint: [.75, .7, .66] }); y -= .135; } else s.add(tube([[0, 0, 0, .03], [0, -1.2, 0, .03]], 3), 'iron', { tint: [.5, .47, .45] });
  // the stem: heads, a spine, a basket of ribs, a tassel
  s.add(lathe([[0, -3.6], [.08, -3.5], [.17, -2.95], [.1, -2.5], [.14, -1.9], [.06, -1.2], [0, -1.15]], lod ? 5 : 9), 'bone', { tint: [.7, .64, .54] });
  for (const [yy, m, q, size] of [[-1.62, 5, .13, 1.05], [-2.05, 7, .17, 1.15], [-2.95, 8, .22, 1.3]]) if (!lod) for (let k = 0; k < m; k++) { const a = k / m * TAU + yy; lay(s, face(20), [sin(a) * q, yy, cos(a) * q], a, { size, tint: age(k * 3 + round(yy * 7)) }); }
  if (lod < 2) for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; s.add(femur(lod ? 14 : 26), 'bone', { at: [sin(a) * .1, -3.42 - .12 * (k % 3), cos(a) * .1], rot: [PI / 2 + .12, a, 0], scale: 1.15, tint: age(k * 5) }); }
  lay(s, skull(lod ? 20 : 240), [0, -4.12, .02], 0, { size: 1.6, tint: [1.06, 1, .9] });
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU + .2, l = [], m = lod ? 4 : 8; for (let j = 0; j <= m; j++) { const t = j / m, q = lerp(.1, r, t) , d = yA - .42 * sin(t * 2.6) + .5 * t * t; l.push([sin(a) * q, d, cos(a) * q, lerp(.045, .028, t) * (1 + .3 * ((j % 2) - .5))]); }
    s.add(tube(l, lod ? 3 : 5), 'bone', { tint: age(k * 3 + 1) }); const e = l[m]; lay(s, skull(SKULLS[lod]), [e[0], e[1] + .01, e[2]], a, { size: lod === 2 ? 1.9 : 1.3, tint: (x, yy) => mix3([1, .95, .85], HOT, .35 * smooth(e[1] + .05, e[1] + .22, yy)) }); candle(s, e[0], e[1] + .19, e[2], .17 + .05 * h01(k, 2), lod, .03);
    if (lod < 2) { const b = a + TAU / n, m2 = lod ? 3 : 6; for (let j = 1; j < m2; j++) { const t = j / m2, g = [lerp(sin(a), sin(b), t) * r, e[1] - .05 - .62 * sin(t * PI) ** .8, lerp(cos(a), cos(b), t) * r]; lay(s, skull(20), g, lerp(a, b, t), { size: (.95 + .2 * sin(t * PI)) * (lod ? 1.5 : 1), pitch: .1, tint: age(k * 7 + j) }); } }
    if (lod < 2) { const l2 = [[sin(a) * r * .96, e[1], cos(a) * r * .96, .008], [sin(a) * r * .5, lerp(e[1], -1.3, .42), cos(a) * r * .5, .008], [0, -1.25, 0, .008]]; s.add(tube(l2, 3, { cap: false }), 'iron', { tint: [.6, .56, .52] }); }
  }
  return s.shade({ reach: .7, dark: .42, ground: false });
}

// 4.8 x 5 x 4.8: skulls laid like a bell, as at Sedlec: thousands, dry, nothing holding them. A light burns in its throat.
function pyramid(lod) {
  const s = new Shape(), T = worn(4, 81), seg = [20, 12, 8][lod], prof = [[2.3, 0], [2.24, .3], [2.0, 1.2], [1.62, 2.1], [1.14, 3], [.66, 3.8], [.4, 4.15]], R = rng(8), rad = y => { for (let k = 1; k < prof.length; k++) if (y <= prof[k][1]) return lerp(prof[k - 1][0], prof[k][0], (y - prof[k - 1][1]) / (prof[k][1] - prof[k - 1][1])); return .4; }, sq = a => { const c = abs(cos(a)), e = abs(sin(a)); return .94 / (c ** 4 + e ** 4) ** .25; };
  s.add(boxUV(warp(lathe(lod === 2 ? [prof[0], prof[3], prof[6], [0, 4.2]] : [...prof, [0, 4.2]], seg, { hard: 60 }), (x, y, z) => { const a = atan2(x, z), k = sq(a) * (1 + .03 * noise(x * 1.4, y * 1.4, z * 1.4, 8)); return [x * k, y, z * k]; }, 60)), 'skulls', { tint: T });
  course(s, 'stone', -2.24, 2.24, 0, .16, 4.48, { nx: 2, ny: 1, tint: T, belly: 0 });
  for (let q = 0, m = [8, 5, 0][lod]; q < m; q++) { const y = .2 + q * 3.7 / m, r = rad(y), n = round(TAU * r / (lod ? 1 : .42)); for (let k = 0; k < n; k++) { const a = (k + (q % 2) / 2 + (R() - .5) * .3) / n * TAU, w = r * sq(a) - .03; if (R() < .22 || y < 1.9 && abs(atan2(sin(a), cos(a))) < .42) continue; lay(s, face(y < 1.5 && !lod ? 60 : 20), [sin(a) * w, y + (R() - .5) * .1, cos(a) * w], a + (R() - .5) * .3, { size: R.range(1.3, 1.5) * (lod ? 1.3 : 1), pitch: -.32 - y * .03 + R() * .2, roll: (R() - .5) * .3, tint: age(floor(R() * 99)) }); } }
  if (lod === 2) crumbs(s, -1.2, 1.2, 3, 2.2, 3, 4);
  // the throat, the lamp in it, and the head on the top with its rays
  onto(s, opening(lod, { w: .92, spring: .95, kind: 'lit', bars: 0, tint: T, seed: 4, sill: true, fine: 1 }), 0, .42, 2.06); for (const [x, z, h] of [[-.28, 2.3, .3], [-.1, 2.36, .18], [.1, 2.3, .36], [.3, 2.35, .22]].slice(0, lod === 2 ? 2 : 4)) candle(s, x, .42, z, h, lod, .034);
  if (lod < 2) for (let k = 0, K = [13, 7][lod]; k < K; k++) { const a = lerp(-1.8, 1.8, k / (K - 1)); s.add(put(femur(LONGS[lod]), { rot: [-PI / 2, 0, 0], scale: [1.5, 1.5, 1.2] }), 'bone', { at: [sin(a) * .44, 4.45 + cos(a) * .44, -.05], rot: [0, 0, -a], tint: age(k * 3) }); }
  lay(s, skull(lod ? 20 : 240), [0, 4.12, .02], 0, { size: 2.9, pitch: .1, tint: [1.08, 1.04, .95] });
  return s.shade({ reach: 1.2, dark: .32 });
}

// 1.4 x 4.6 x 1.4: what stands where two streets meet, a light to either side (+z and +x).
function corner(lod) {
  const s = new Shape(), T = worn(4, 91), W = .5, D = 1, C = (layer, y0, y1, out, ny = 1) => course(s, layer, -W, W, y0, y1, D, { out, nx: lod ? 1 : 2, ny: lod ? 1 : ny, seed: 91, tint: T, belly: .02 });
  if (lod === 2) { C('femurs', 0, 1.1, .04); C('skulls', 1.1, 3.1, 0); } else { C('stone', 0, .24, .12); C('femurs', .24, .96, .06, 2); C('stone', .96, 1.08, .13); C('skulls', 1.08, 2.28, 0, 2); C('stone', 2.28, 2.42, .12); C('femurs', 2.42, 3.1, 0, 2); }
  C('stone', 3.1, 3.26, .13); s.add(boxUV(warp(lathe([[.82, 3.26], [.62, 3.6], [.3, 4.02], [0, 4.1]], 4, { hard: 30 }), (x, y, z) => { const c = Math.SQRT1_2; return [(x + z) * c, y, (z - x) * c]; }, 30)), 'skulls', { tint: T });
  for (const yaw of [0, PI / 2]) { const sub = opening(lod, { w: .52, spring: .62, kind: 'lit', bars: 0, tint: T, size: 1.05, seed: 3 + yaw }); for (const [x, z, h] of [[-.14, .2, .2], [.02, .23, .3], [.16, .19, .14]].slice(0, lod === 2 ? 1 : 3)) candle(sub, x, 0, z, h, lod, .028); onto(s, sub, sin(yaw) * .5, 1.24, cos(yaw) * .5, yaw); }
  if (lod < 2) for (let q = 0; q < 4; q++) { const a = q * PI / 2; row(s, [sin(a) * .56 - cos(a) * .56, 3.25, cos(a) * .56 + sin(a) * .56], [sin(a) * .56 + cos(a) * .5, 3.25, cos(a) * .56 - sin(a) * .5], a, lod, { seed: q + 2, h: 4, size: lod ? 1.7 : BIG, step: lod ? .3 : WIDE }); if (!lod) row(s, [sin(a) * .34 - cos(a) * .34, 3.6, cos(a) * .34 + sin(a) * .34], [sin(a) * .34 + cos(a) * .28, 3.6, cos(a) * .34 - sin(a) * .28], a, lod, { seed: q + 9, h: 4 }); }
  lay(s, skull(lod ? 20 : 240), [0, 4.0, 0], PI / 4, { size: 2.4, pitch: .08, tint: [1.08, 1.04, .95] });
  return s.shade({ reach: .9, dark: .32 });
}

// 8 x 5.4 x 1.1: a street's tall wall. Three blind arches and a rose; or bare, with one lit window high up.
function highWall(lod, lit) {
  const s = new Shape(), T = worn(5, lit ? 103 : 101), X = 4, D = .84, joins = true, seed = lit ? 21 : 19, sag = x => .06 * sin(x * 1.3 + seed) * smooth(0, .6, X - abs(x)), C = (layer, y0, y1, out = 0, ny = 1, o = {}) => course(s, layer, -X, X, y0, y1, D, { out, nx: [10, 5, 2][lod], ny: lod ? 1 : ny, seed, tint: T, belly: .07, joins, ...o });
  if (lod === 2) { C('femurs', 0, 1.8); C('skulls', 1.8, 3); C('femurs', 3, 4.2); C('skulls', 4.2, 5.05, .04); crumbs(s, -X, X, 5.03, .5, 13, seed); }
  else { C('stone', 0, .28, .08); C('femurs', .28, 1.8, 0, 3); C('skulls', 1.8, lit ? 2.4 : 3, .03, 2); C('femurs', lit ? 2.4 : 3, 4.05, 0, 3); C('stone', 4.05, 4.2, .12); C('skulls', 4.2, 4.8, .03); C('femurs', 4.8, 5.05, 0, 1, { sag }); }
  const z = D / 2 + .02, B = { h: 5, weight: lod ? 0 : 20, size: lod ? 2.1 : 1.55, step: lod ? .42 : .3 }, faces = [[z, 0], [-z, PI]];
  if (lit) { onto(s, opening(lod, { w: 1.3, spring: 1.35, kind: 'lit', bars: 4, tint: T, seed: 7, fine: 1 }), .6, 1.95, z); onto(s, opening(lod, { w: 1.1, spring: 1.5, kind: 'blind', tint: T, seed: 7 }), .2, .7, -z, PI); for (const x of [-2.7, 3.1]) for (const [q, yaw] of faces) { course(s, 'femurs', -.3, .3, 0, 2.6, .5, { cx: x, cz: q, nx: 1, ny: lod ? 1 : 3, seed, tint: T, belly: 0 }); if (lod < 2) lay(s, skull(lod ? 20 : 60), [x, 2.58, q + cos(yaw) * .08], yaw, { size: 2.6, tint: [1.05, 1, .92] }); } }
  else for (const [q, yaw] of faces) { for (const x of [-2.6, 0, 2.6]) onto(s, opening(lod, { w: x ? 1.5 : 1.7, spring: x ? 1.5 : 1.75, kind: x ? 'blind' : 'door', tint: T, sill: false, seed: 5 + round(x) }), x, .3, q, yaw); }
  for (const [q, yaw] of faces) if (lod < 2) { onto(s, rose(lod, .5, { seed: 3, n: 9 }), (lit ? -1.2 : 1.35) * cos(yaw), 3.4, q + .02 * cos(yaw), yaw); if (!lit) onto(s, rose(lod, .5, { seed: 8, n: 9 }), -1.35 * cos(yaw), 3.4, q + .02 * cos(yaw), yaw); row(s, [-X + .04, 4.19, q + cos(yaw) * .02], [X - .04, 4.19, q + cos(yaw) * .02], yaw, lod, { ...B, seed: 4 + round(yaw) }); }
  if (lod < 2) row(s, [-X + .02, 5.02, 0], [X - .02, 5.02, 0], 0, lod, { ...B, seed: 11, rise: .06, turned: .5 });
  return s.shade({ reach: 1.2, dark: .3, rays: 40 });
}
await build(parts);
