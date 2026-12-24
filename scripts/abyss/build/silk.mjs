// The Hollow: the Cocoon Rows of The Hollow Heart. The dead in silk, one by one and in clusters, what they hang from, and
// the web that has grown over everything else.
//
//   node scripts/abyss/build/silk.mjs [name ...]
//
// How the dead are made: a body of signed distance fields, and a shroud drawn tight round it (shroud): it lies on what
// stands out and spans what does not, as wound silk does, and is darker where a body lies right under it. Then bands are
// wound round it, stays run up to the thread, tatters hang from its foot. Web is a surface with a field of holes cut out of
// it (web), so its edges are torn round, as if pulled, and stay smooth however few triangles it has.
import { Shape, S, box, lathe, tube, extrude, put, normals, thin, rng, noise, fbm, clamp, lerp, smooth, build, flame } from '../kit.mjs';

const PI = Math.PI, TAU = PI * 2, hyp = Math.hypot;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
// Values from a list of [y, v ...] rows, eased between them.
const rows = list => y => { if (y <= list[0][0]) return list[0].slice(1); for (let i = 1; i < list.length; i++) if (y < list[i][0]) { const a = list[i - 1], b = list[i], t = smooth(a[0], b[0], y); return a.slice(1).map((v, k) => lerp(v, b[k + 1], t)); } return list[list.length - 1].slice(1); };
const along = list => { const f = rows(list); return y => f(y)[0]; };      // (one value)
const PALE = [1.16, 1.12, 1.02], DUST = [.74, .74, .7], UNDER = [.6, .5, .4], AGED = [.88, .8, .66], DRIED = [.3, .2, .15];

// The same thing at its three levels.
const levels = make => () => [0, 1, 2].map(make);
// Writes a colour, a glow and a freedom into a mesh, so they go with it wherever it is put.
function paint(m, tint = [1, 1, 1], { glow = 0, sway = 0 } = {}) {
  const c = [], w = [];
  for (let v = 0; v < m.p.length / 3; v++) { const a = [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2], m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]], t = typeof tint === 'function' ? tint(...a) : tint; c.push(t[0], t[1], t[2], typeof glow === 'function' ? glow(...a) : glow); w.push(typeof sway === 'function' ? sway(...a) : sway); }
  return { ...m, c, w };
}

/* ---------------------------------------------------------------- thread, ribbon, web */
// One thread from a to b, hanging through by `sag`: three sides, thinner to its ends if r1 says so.
function thread(a, b, r0, r1 = r0, { sag = 0, segs = 1, sides = 3 } = {}) {
  const pts = []; for (let k = 0; k <= segs; k++) { const t = k / segs; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t), lerp(r0, r1, t)]); }
  return tube(pts, sides, { cap: false });
}
const strand = (pts, sides = 3) => tube(pts, sides, { cap: false });
// A flat ribbon along pts [x, y, z, half width], lying across `side`; seen from both sides.
function ribbon(pts, side, double = true) {
  const m = { p: [], n: [], uv: [], i: [] }; let run = 0;
  pts.forEach((p, k) => { if (k) run += hyp(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]); const s = typeof side === 'function' ? side(k / (pts.length - 1)) : side; for (const q of [-1, 1]) { m.p.push(p[0] + s[0] * p[3] * q, p[1] + s[1] * p[3] * q, p[2] + s[2] * p[3] * q); m.uv.push(q * p[3], run); m.n.push(0, 0, 1); } });
  for (let k = 0; k < pts.length - 1; k++) { const o = k * 2; m.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  return double ? both(normals(m, 180)) : normals(m, 180);
}
// Gives a surface its other side.
function both(m) {
  const k = m.p.length / 3, o = { ...m, p: [...m.p, ...m.p], n: [...m.n, ...m.n.map(v => -v)], uv: [...m.uv, ...m.uv], i: m.i.slice() };
  for (let q = 0; q < m.i.length; q += 3) o.i.push(m.i[q] + k, m.i[q + 2] + k, m.i[q + 1] + k);
  return o;
}
// A sheet of web: fn(u, v) -> [x, y, z] over a grid, there where left(u, v) > 0; the edge of a hole runs clean through the
// grid's cells. uv in metres, the strands along v (across: along u). double: seen from behind too.
function web(fn, left, nu, nv, { width = 1, height = 1, double = true, across = false } = {}) {
  const m = { p: [], n: [], uv: [], i: [] }, at = new Map(), D = new Float32Array((nu + 1) * (nv + 1));
  for (let j = 0, q = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) D[q++] = left(i / nu, j / nv);
  const V = (i, j) => { const key = Math.round(i * 1e3) * 1e7 + Math.round(j * 1e3); let v = at.get(key); if (v === undefined) { at.set(key, v = m.p.length / 3); m.p.push(...fn(i / nu, j / nv)); m.n.push(0, 0, 1); const a = i / nu * width, b = j / nv * height; m.uv.push(across ? b : a, across ? a : b); } return v; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], d = c.map(q => D[q[1] * (nu + 1) + q[0]]), poly = [];
    for (let k = 0; k < 4; k++) { const e = (k + 1) & 3; if (d[k] > 0) poly.push(V(...c[k])); if (d[k] > 0 !== d[e] > 0) { const t = clamp(d[k] / (d[k] - d[e]), .02, .98); poly.push(V(lerp(c[k][0], c[e][0], t), lerp(c[k][1], c[e][1], t))); } }
    for (let k = 2; k < poly.length; k++) m.i.push(poly[0], poly[k - 1], poly[k]);
  }
  scraps(m); return double ? both(normals(m, 180)) : normals(m, 180);
}
// Takes away what hangs on nothing: pieces cut off all round, smaller than a twentieth of the whole.
function scraps(m) {
  const up = Array.from({ length: m.p.length / 3 }, (_, k) => k), root = v => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; }, n = new Map(), all = m.i.length / 3;
  for (let k = 0; k < m.i.length; k += 3) { up[root(m.i[k + 1])] = root(m.i[k]); up[root(m.i[k + 2])] = root(m.i[k]); }
  for (let k = 0; k < m.i.length; k += 3) { const q = root(m.i[k]); n.set(q, (n.get(q) || 0) + 1); }
  m.i = m.i.filter((_, k) => n.get(root(m.i[k - k % 3])) >= all * .05);
}

// How web tears: round holes, pulled long, that leave strands and corners between them. x, y in metres; size: from hole to
// hole; tall: how many times longer than wide; most: the widest hole's radius against that; share: how many there are.
function pierced(x, y, size, seed, { tall = 1.5, most = .5, share = .85 } = {}) {
  x = x / size + .22 * noise(x / size, y / size, 1, seed); y = y / size / tall; const X = Math.floor(x), Y = Math.floor(y); let best = 9;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = k => .5 + .5 * noise((X + i) * 7.31 + .5, (Y + j) * 5.17 + .5, k * 3.7 + .5, seed), r = q(3) > share ? -.6 : lerp(.2, most, q(4)), d = hyp(x - X - i - .5 - (q(1) - .5) * .9, y - Y - j - .5 - (q(2) - .5) * .9) - r; if (d < best) best = d; }
  return best;
}
// How a sheet's free edge hangs: arcs between points that have been pulled long. -> (u) how far down it reaches there, 0..1
function points(n, seed, least = .12) {
  const rnd = rng(seed * 61 + 3), list = Array.from({ length: n }, (_, k) => [(k + .15 + rnd() * .7) / n, rnd.range(.45, 1), rnd.range(2.2, 4.2) * n]);
  return Object.assign(u => { let h = least; for (const [t, l, w] of list) h = Math.max(h, l * Math.exp(-Math.abs(u - t) * w)); return h; }, { list });
}

/* ---------------------------------------------------------------- a shroud */
// Silk drawn round a field, measured from an axis that may wander: ring upon ring of radii. pull: how far it spans the
// hollows of a ring (0 lies in them, 1 is stretched over them); hang: the same up and down.
//   r(t, y), gap(t, y)    the silk's radius at the angle t (0: +z) and height y; how far it stands off what it covers
//   (both may differ with the height)
//   mesh(cols, ys, front) its skin: columns round it (closer together at the front), the heights of its rows
function shroud(field, { axis = () => [0, 0], from, to, reach = .7, cols = 60, step = .022, pull = () => .55, hang = () => .5, span = .36 }) {
  const n = Math.ceil((to - from) / step) + 1, bare = new Float32Array(cols * n), R = new Float32Array(cols * n), sn = [], cs = [], ax = [];
  for (let i = 0; i < cols; i++) { sn.push(Math.sin(i / cols * TAU)); cs.push(Math.cos(i / cols * TAU)); }
  for (let j = 0; j < n; j++) {
    const y = from + j * step, c = axis(y), o = j * cols, tight = pull(y); ax.push(c);
    for (let i = 0; i < cols; i++) { let r = reach; for (let k = 0; k < 60; k++) { const d = field(c[0] + sn[i] * r, y, c[1] + cs[i] * r); if (d < .0015) break; r -= Math.max(d, .002) * .95; if (r < .008) { r = .008; break; } } bare[o + i] = r; }
    // the ring's own hull: the least of the lines that lean on it from outside
    const sup = new Float32Array(cols); for (let f = 0; f < cols; f++) { let h = 0; for (let q = 0; q < cols; q++) h = Math.max(h, bare[o + q] * (cs[f] * cs[q] + sn[f] * sn[q])); sup[f] = h; }
    for (let i = 0; i < cols; i++) { let h = 1e9; for (let f = 0; f < cols; f++) { const c1 = cs[f] * cs[i] + sn[f] * sn[i]; if (c1 > .1) h = Math.min(h, sup[f] / c1); } R[o + i] = lerp(bare[o + i], h, tight); }
  }
  const W = Math.round(span / step), flat = R.slice();
  for (let i = 0; i < cols; i++) {
    const out = j => flat[j * cols + i] + ax[j][0] * sn[i] + ax[j][1] * cs[i];
    for (let j = 0; j < n; j++) { const v = out(j); let best = v; for (let a = Math.max(0, j - W); a < j; a++) { const p = out(a); for (let b = j + 1; b <= Math.min(n - 1, a + W); b++) { const h = p + (out(b) - p) * (j - a) / (b - a); if (h > best) best = h; } } R[j * cols + i] += (best - v) * hang(from + j * step); }
  }
  const read = (A, t, y) => { const u = ((t / TAU % 1) + 1) % 1 * cols, v = clamp((y - from) / step, 0, n - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, i1 = (i + 1) % cols; return lerp(lerp(A[j * cols + i], A[j * cols + i1], f), lerp(A[(j + 1) * cols + i], A[(j + 1) * cols + i1], f), g); };
  const r = (t, y) => read(R, t, y), gap = (t, y) => r(t, y) - read(bare, t, y), point = (t, y, off = 0) => { const c = axis(y), q = r(t, y) + off; return [c[0] + Math.sin(t) * q, y, c[1] + Math.cos(t) * q]; };
  const mesh = (nu, ys, { front = 0, round = 2, left = null, double = false, fold = null } = {}) => { const ny = ys.length - 1, Y = v => { const k = Math.min(ny - 1, v * ny | 0); return lerp(ys[k], ys[k + 1], v * ny - k); }, T = u => { const a = (u - .5) * TAU; return a - front * Math.sin(a); }; return web((u, v) => { const t = T(u), y = Y(v); return point(t, y, fold ? fold(t, y) : 0); }, left ? (u, v) => left(T(u), Y(v)) : () => 1, nu, ny, { width: round, height: ys[ny] - ys[0], double }); };
  return { r, gap, point, axis, mesh, from, to };
}
const even = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => lerp(a, b, k / n));

/* ---------------------------------------------------------------- the dead */
// A grown body, 1.78 m from its soles (y = 0) to its crown, face to +z, feet pointing down as they hang.
//   arms   'crossed' on the breast, 'bound' at the sides, 'face' (hands before the face), 'push' (one hand against the silk)
//   bow, roll, turn   how the head hangs; knees: how far they are drawn up; hips: metres it hangs out to one side
//   sat    its thighs lie forward, its feet on the ground: it sits .46 m high
function dead({ arms = 'crossed', bow = .5, roll = 0, turn = 0, knees = .03, hips = 0, sat = false } = {}) {
  const H = [roll * .1, 1.6 - bow * .025, .03 + bow * .1], two = f => [f(1), f(-1)], h = hips;
  const head = S.move(S.carve(.018, S.blend(.03, S.ellipsoid([.08, .102, .098], [0, .025, -.005]), S.ellipsoid([.056, .062, .068], [0, -.07, .03]), S.limb([0, .03, .09], [0, -.022, .118], .009, .016), S.limb([-.045, .043, .078], [.045, .043, .078], .014)),
    S.ellipsoid([.024, .02, .03], [.036, .008, .1]), S.ellipsoid([.024, .02, .03], [-.036, .008, .1]), S.ellipsoid([.023, .032, .03], [0, -.082, .1])), H, turn, bow, roll, 1.1);
  const trunk = S.blend(.07, S.ellipsoid([.165, .2, .118], [0, 1.29, .005]), S.ellipsoid([.122, .17, .09], [h * .6, 1.1, 0]), S.ellipsoid([.158, .115, .108], [h, .94, -.01]), S.limb([-.168, 1.425, -.01], [.168, 1.425, -.01], .06));
  const neck = S.limb([0, 1.42, .005], [H[0] * .8, 1.54, H[2] * .7], .055, .05), legs = sat ? two(s => S.blend(.03, S.limb([s * .09, .92, .02], [s * .11, .9, .42], .085, .06), S.limb([s * .11, .9, .42], [s * .08, .5, .4], .056, .04), S.limb([s * .08, .49, .38], [s * .09, .47, .54], .042, .034))) : two(s => S.blend(.03, S.limb([h + s * .083, .92, 0], [h * .8 + s * .066, .5, .035 + knees], .085, .056), S.limb([h * .8 + s * .066, .5, .03 + knees], [s * .045, .1, -.02], .054, .036), S.limb([s * .045, .1, -.015], [s * .038, -.03, .075], .036, .026)));
  const arm = (s, e, w, hand = .036) => S.blend(.03, S.limb([s * .19, 1.42, -.01], e, .052, .04), S.limb(e, w, .038, .028), S.sphere(hand, w));
  const A = arms === 'crossed' ? [arm(1, [.222, 1.15, .045], [-.075, 1.27, .15]), arm(-1, [-.222, 1.13, .045], [.07, 1.2, .155])]
    : arms === 'bound' ? [arm(1, [.232, 1.13, -.02], [h + .185, .87, .05]), arm(-1, [-.232, 1.13, -.02], [h - .185, .87, .05])]
    : arms === 'face' ? [arm(1, [.2, 1.17, .13], [.062, 1.47, .2]), arm(-1, [-.2, 1.19, .13], [-.055, 1.5, .2])]
    : [arm(1, [.25, 1.25, .1], [.15, 1.33, .33]), arm(-1, [-.225, 1.14, .04], [.04, 1.17, .15]), ...[-.55, -.2, .1, .4, 1.25].map((a, k) => S.limb([.15 - Math.sin(a) * .02, 1.34, .335], [.15 - Math.sin(a) * [.1, .11, .115, .1, .08][k], 1.34 + Math.cos(a) * [.1, .115, .11, .095, .07][k], .35], .014, .011))];
  return Object.assign(S.blend(.045, S.blend(.025, S.union(trunk, neck), head), ...A, S.blend(.05, ...legs)), { H, h });
}
// The dead one in silk, once made kept: other things are hung with the same few.
const kept = new Map();
function wound(name) {
  if (kept.has(name)) return kept.get(name);
  const pose = { cross: { bow: .62, roll: .22 }, bound: { arms: 'bound', bow: .85, roll: -.35, hips: .035, knees: .05 }, face: { arms: 'face', bow: .3, knees: .09, turn: .2 }, push: { arms: 'push', bow: -.12, roll: -.18, turn: -.25, knees: .07, hips: -.03 }, down: { arms: 'face', bow: .15, turn: .3, knees: .05 }, stood: { arms: 'cross', bow: .8, roll: -.2, turn: -.15 }, stood_b: { arms: 'face', bow: .55, roll: .3, knees: .06 }, sat: { bow: .95, roll: .15, sat: true } }[name], down = name === 'down', stands = /^stood/.test(name), sat = name === 'sat', short = stands || sat;
  const body = dead(pose), H = body.H, inflate = (x, y, z) => body(x, y, z) - .013;
  const up = stands || sat ? S.limb([H[0], H[1] + .08, H[2] - .03], [H[0] * .7, 1.75, H[2] - .1], .05, .02) : down ? S.limb([0, .04, .03], [0, -.52, 0], .06, .016) : S.limb([H[0], H[1] + .06, H[2] - .02], [0, 2.2, 0], .05, .014), tail = sat ? S.ellipsoid([.21, .05, .3], [0, .46, .24]) : stands ? S.limb([0, .3, .02], [0, -.05, .02], .1, .19) : down ? S.limb([H[0], 1.68, H[2]], [0, 1.9, 0], .06, .012) : S.limb([0, .02, .03], [0, -.12, .02], .045, .012);
  const axis = sat ? rows([[.4, 0, .2], [.9, 0, .16], [1.1, 0, .02], [1.38, 0, .01], [1.6, H[0], H[2]], [1.78, H[0] * .8, H[2] * .7], [1.8, H[0] * .7, H[2] - .08]]) : rows([[-.5, 0, 0], [0, 0, .03], [.5, body.h * .8, .03], [.95, body.h, 0], [1.38, 0, .01], [1.6, H[0], H[2]], [1.78, H[0] * .8, H[2] * .7], ...(short ? [[1.8, H[0] * .7, H[2] - .08]] : [[2.2, 0, 0]])]);
  const w = shroud(S.blend(.045, inflate, up, tail), { axis, from: down ? -.5 : sat ? .42 : stands ? 0 : -.1, to: down ? 1.88 : short ? 1.79 : 2.2, pull: y => lerp(.46, .22, smooth(1.4, 1.5, y) * smooth(1.86, 1.74, y)), hang: y => lerp(.42, .16, smooth(1.36, 1.5, y) * smooth(1.8, 1.7, y)) });
  // (between body and thread the silk is gathered in folds)
  w.fold = (t, y) => { const k = down ? smooth(.02, -.12, y) * smooth(-.5, -.3, y) : smooth(1.72, 1.86, y) * smooth(w.to, w.to - .2, y); return k * .012 * Math.cos(t * 7 + y * 6) + .004 * Math.cos(t * 11 + noise(y * 3, t, 0, 5) * 4) * smooth(.02, .05, w.gap(t, y)); };
  w.down = down; w.body = body; w.short = short; kept.set(name, w); return w;
}
// The great one: nine dead round a common middle, wound into one. It is made standing and laid on its side: its height runs
// to -x, its own x is up.
// It hangs through like a hammock: bend, how far its ends are drawn up.
const bend = y => .62 * (y / 3.3) ** 2; let greatOne = null;
function great() {
  if (greatOne) return greatOne;
  const thick = along([[-3.3, .08], [-2.8, .3], [-2, .56], [-.8, .8], [.4, .96], [1.5, .95], [2.4, .68], [2.95, .34], [3.3, .09]]), core = (x, y, z) => (hyp(x - bend(y), z) - thick(y) * (1 + .1 * noise(y * 1.3, x, z, 57))) * .8, list = [core];
  const poses = [{ arms: 'push', bow: -.2, turn: .2 }, { arms: 'face', bow: -.1, roll: .3 }, { arms: 'crossed', bow: .1, roll: -.4 }, { arms: 'push', bow: -.1, roll: .3 }, { arms: 'bound', bow: 0, knees: .1 }], round = [[.15, -1.05, 0, 0], [.75, 1, 1, 1], [1.5, -.7, 0, 2], [2.2, .9, 1, 1], [2.95, -.95, 0, 4], [3.6, .75, 1, 0], [4.35, -.85, 0, 1], [5, 1.05, 1, 3], [5.6, -.1, 0, 2]];
  for (const [t, y, down, k] of round) {
    // (their feet lie deep in it, their heads are what shows most)
    const pose = poses[k], r = thick(y) - .14, c = [Math.sin(t) * r + bend(y), y, Math.cos(t) * r], b = S.move(dead(pose), [c[0], y + (down ? 1.2 : -1.2), c[2]], t, down ? -.2 : .2, down ? PI : 0, 1.26);
    list.push((x, q, z) => { const d = hyp(x - c[0], q - y, z - c[2]) - 1.4; return d > .2 ? d : b(x, q, z); });
  }
  return greatOne = Object.assign(shroud(S.blend(.085, ...list), { axis: y => [bend(y), 0], from: -3.3, to: 3.3, reach: 1.9, cols: 170, step: .03, pull: () => .2, hang: () => .16, span: .45 }), { thick });
}
// Colour of the silk on a body: dark where it lies on it, pale where it spans; stained where the dead have run out below.
const silkOf = (w, seed, age = 0) => (x, y, z) => {
  const c = w.axis(y), t = Math.atan2(x - c[0], z - c[1]), near = 1 - smooth(.004, .05, w.gap(t, y)), n = fbm(x * 3, y * 2.4, z * 3, seed), foot = w.down ? smooth(1.5, 1.85, y) : smooth(.42, -.05, y);
  let k = mix3(PALE, UNDER, near * .62); k = mix3(k, AGED, clamp(.25 + n * .7 + age)); return mix3(k, DRIED, foot * clamp(.45 + n * .8));
};
// Hangs a dead one in silk into s: at: where the soles are; lod 0..2; bands, stays: how many are wound round it and run up to
// its thread. sway: a function of the body's own height (0 at the thread).
function hang(s, name, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, lod = 0, count = [1000, 300, 0], bands = [13, 4, 0], stays = [7, 3, 0], seed = 1, age = 0, sway = 0, tail = true, colour = null } = {}) {
  const w = wound(name), rnd = rng(seed * 97 + 5), tint = colour || silkOf(w, seed, age), go = { at, rot, scale };
  let m;
  if (lod === 2 && !count[2]) m = w.mesh(6, w.down ? [-.5, -.1, .1, .5, .95, 1.38, 1.62, 1.88] : [w.from, Math.max(w.from + .08, .08), Math.max(w.from + .14, .5), .95, 1.2, 1.42, 1.5, 1.68, 1.8, w.to], {});
  else m = thin(w.mesh(lod ? 20 : 40, even(w.from, w.to, lod ? 44 : 96), { front: .3, fold: w.fold }), count[lod], count[lod] < 150 ? .3 : .03);
  s.add(paint(m, tint, { sway }), 'silk', go);
  for (let k = 0; k < bands[lod]; k++) {               // wound silk: a band lies a finger's breadth off the shroud, its ends let go
    const thin1 = k % 3 === 1, lo = w.from + (w.down ? .34 : .12), hi = w.down ? 1.42 : 1.4, y0 = lerp(lo, hi, (k + rnd() * .9) / bands[lod]), rise = rnd.range(-.3, .3), turn0 = rnd() * TAU, span = rnd.range(1, 2.1) * PI, half = thin1 ? .006 : rnd.range(.018, .04), n = Math.max(3, Math.round(span * (lod ? 1.1 : 2.3))), tone = rnd.range(.84, 1.16);
    const b = { p: [], n: [], uv: [], i: [] };
    for (let q = 0; q <= n; q++) { const u = q / n, t = turn0 + u * span, y = clamp(y0 + rise * (u - .5), w.from + .03, w.to - .03), end = smooth(0, .14, u) * smooth(1, .86, u), off = .012 + (1 - end) * .012, e = half * (.1 + .9 * end); for (const g of [-1, 1]) { b.p.push(...w.point(t, clamp(y + g * e, w.from, w.to), off)); b.n.push(0, 0, 1); b.uv.push(g * e, u * span * .22); } if (q < n) { const o = q * 2; b.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
    const c = (x, y, z) => mul3(tint(x, y, z), tone); s.add(paint(normals(b, 180), c, { sway }), 'silk', go);
  }
  const top = w.down ? -.5 : 2.2, dir = w.down ? -1 : 1;
  if (!w.short) for (let k = 0; k < stays[lod]; k++) {
    const t = (k + rnd() * .7) / stays[lod] * TAU, y = w.down ? rnd.range(.02, .5) : rnd.range(1.32, 1.5), p = w.point(t, y, .004), e = top + dir * rnd.range(.1, .7);
    s.add(paint(thread(p, [Math.sin(t) * .012, e, Math.cos(t) * .012], lod ? .008 : .0055, .003), PALE, { sway }), 'silk', go);
  }
  if (tail && !w.short) for (let k = 0; k < [6, 2, 0][lod]; k++) {
    const t = rnd() * TAU, y = w.down ? rnd.range(1.55, 1.85) : rnd.range(-.08, .3), p = w.point(t, y, -.005), l = rnd.range(.12, .36), out = rnd.range(.04, .2), d = [Math.sin(t), Math.cos(t)];
    s.add(paint(ribbon([[p[0], p[1], p[2], .02], [p[0] + d[0] * out * .6, p[1] - dir * l * .5, p[2] + d[1] * out * .6, .013], [p[0] + d[0] * out, p[1] - dir * l, p[2] + d[1] * out, .002]], [d[1], 0, -d[0]]), AGED, { sway: 1 }), 'silk', go);
  }
  return s;
}
// How a hung one swings: not at its thread's top (y = 0), most at its feet.
const swing = (most, long = 3.4) => (x, y) => most * clamp(-y / long) ** 1.3;
// A hung cocoon: the body at the end of a metre of thread that comes down from the origin, room under it for its tatters.
function hung(name, { swings = .45, scale = 1, seed = 1, age = 0, long = 3.4 } = {}) {
  return levels(lod => {
    const s = new Shape(), w = wound(name), top = w.down ? -.5 : 2.2, low = w.down ? 1.9 : -.12, len = Math.abs(top - low) * scale, rnd = rng(seed), foot = long - .19, go = w.down ? { at: [0, -foot + low * scale, 0], rot: [0, 0, PI] } : { at: [0, -foot - low * scale, 0] }, own = swing(swings, long);
    hang(s, name, { ...go, scale, lod, seed, age });
    const cord = []; for (let k = 0; k <= [4, 2, 1][lod]; k++) { const t = k / [4, 2, 1][lod]; cord.push([Math.sin(t * PI) * rnd.range(-.03, .03), lerp(-foot + len - .02, 0, t), Math.sin(t * PI) * rnd.range(-.03, .03), lerp(.017, .012, t) * [1, 1.15, 1.5][lod]]); }
    s.add(strand(cord, lod ? 3 : 4), 'silk', { tint: mul3(PALE, .9) });
    if (!lod) for (let k = 0; k < 3; k++) { const a = rnd() * TAU, r = rnd.range(.03, .06), q = rnd.range(.35, .8) * (foot - len); s.add(ribbon([[0, -q, 0, .02], [Math.sin(a) * r * 1.6, -q - .16, Math.cos(a) * r * 1.6, .016], [Math.sin(a) * r * 2, -q - rnd.range(.3, .5), Math.cos(a) * r * 2, .003]], [Math.cos(a), 0, -Math.sin(a)]), 'silk', { tint: AGED }); }
    for (const g of s.groups.values()) for (let v = 0; v < g.w.length; v++) g.w[v] = Math.max(own(0, g.p[v * 3 + 1]), g.w[v] * .5);
    return s.shade({ ground: false, reach: .9, dark: .34 });
  });
}

// The other side of a surface, for what is seen from inside in another colour.
const turned = m => { const o = { ...m, n: m.n.map(v => -v), i: m.i.slice() }; for (let k = 0; k < o.i.length; k += 3) [o.i[k + 1], o.i[k + 2]] = [m.i[k + 2], m.i[k + 1]]; return o; };
// A shroud burst open from inside: torn from the breast to the thighs, its lips bent out, the shape of the dead still in it.
const INSIDE = [.62, .5, .36];
function burst(s, name, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, lod = 0, seed = 1, count = [800, 260, 90], wide = .95, from = .5, to = 1.66, sway = 0 } = {}) {
  const w = wound(name), rnd = rng(seed * 31 + 7), go = { at, rot, scale }, mid = rnd.range(-.15, .15), tint = silkOf(w, seed, .2);
  const lip = y => wide * smooth(from, from + .35, y) ** .6 * smooth(to, to - .3, y) ** .6 * (1 + .34 * noise(y * 7, seed, 0, 3)), open = (t, y) => { const d = Math.abs(((t - mid) + 3 * PI) % TAU - PI); return y < from || y > to ? .3 : d - lip(y); };
  const bend = (t, y) => { const d = open(t, y); return (w.fold ? w.fold(t, y) : 0) + (y > from && y < to ? .075 * smooth(.42, 0, d) ** 2 : 0); };
  const m = thin(w.mesh([34, 18, 9][lod], even(w.from, w.to, [70, 30, 11][lod]), { left: open, fold: bend }), count[lod], count[lod] < 120 ? .3 : .03);
  s.add(paint(m, tint, { sway }), 'silk', go); s.add(paint(turned(m), (x, y, z) => mul3(INSIDE, .8 + .5 * fbm(x * 5, y * 4, z * 5, 3)), { sway }), 'silk', go);
  if (lod < 2) for (let k = 0; k < [7, 3][lod]; k++) {   // strands across the tear, and what hangs out of it
    const y = rnd.range(from + .2, to - .12), a = mid - lip(y), b = mid + lip(y), p = w.point(a, y, .06), q = w.point(b, y + rnd.range(-.25, .25), .06);
    if (k % 2) s.add(paint(thread(p, q, .006, .003, { sag: rnd.range(.03, .12), segs: 2 }), PALE, { sway }), 'silk', go);
    else { const l = rnd.range(.2, .5), o = [Math.sin(k % 4 ? a : b), Math.cos(k % 4 ? a : b)], r = k % 4 ? p : q; s.add(paint(ribbon([[r[0], r[1], r[2], .035], [r[0] + o[0] * .12, r[1] - l * .4, r[2] + o[1] * .12, .028], [r[0] + o[0] * .1, r[1] - l, r[2] + o[1] * .1, .004]], [o[1], 0, -o[0]]), AGED, { sway: Math.max(sway, .6) }), 'silk', go); }
  }
  return s;
}

/* ---------------------------------------------------------------- web on the ground and over things */
// A patch of web that lies on whatever high(x, z) says, its rim drawn out into fingers that hold the ground, no two alike.
//   rx, rz   its half width and depth; fingers: how many; holes: how torn it is (0..1); size: from hole to hole
function patch(high, { rx, rz, nu = 40, nv = 9, fingers = 11, holes = .5, seed = 1, size = .7 }) {
  const rnd = rng(seed * 13 + 1), list = Array.from({ length: fingers }, (_, k) => [(k + rnd() * .75) / fingers * TAU, rnd.range(.12, .44), rnd.range(3, 9)]), q = rnd() * PI, c = Math.cos(q), n = Math.sin(q);
  const rim = t => { let h = 0; for (const [a, l, w] of list) h = Math.max(h, l * Math.exp(-Math.abs(((t - a + 5 * PI) % TAU + TAU) % TAU - PI) * w)); return .56 + h + .07 * noise(Math.cos(t) * 3, Math.sin(t) * 3, seed); };
  const at = (u, v) => { const t = -u * TAU, r = (.015 + .985 * v) * rim(t); return [Math.sin(t) * r * rx, Math.cos(t) * r * rz]; };
  const m = web((u, v) => { const [x, z] = at(u, v); return [x, high(x, z) * smooth(1.02, .5, v) + .012, z]; }, (u, v) => { const [x, z] = at(u, v); return holes ? .6 * pierced(x + 20, z + 20, size, seed + 2, { tall: 1.2, most: .3 + .35 * holes, share: .5 + .5 * holes }) + .16 - .2 * holes * v : 1; }, nu, nv, { double: false });
  for (let k = 0; k < m.p.length / 3; k++) { const x = m.p[k * 3], z = m.p[k * 3 + 2]; m.uv[k * 2] = x * c - z * n; m.uv[k * 2 + 1] = x * n + z * c + m.p[k * 3 + 1] * .7; }
  return m;
}
const mottled = (seed, deep = .5) => (x, y, z) => mix3(mix3(PALE, DUST, clamp(.5 + fbm(x * 1.1, y * 1.1, z * 1.1, seed) * 1.1)), AGED, clamp(fbm(x * .7 + 9, y * .7, z * .7, seed + 5) * 1.6) * deep);
// Lumps under a cloth: the highest of some round things [x, z, radius along x, along z, height, turn], drawn together.
const lumps = list => (x, z) => { let h = 0; for (const [a, b, rx, rz, top, q = 0] of list) { const c = Math.cos(q), n = Math.sin(q), u = ((x - a) * c + (z - b) * n) / rx, v = ((z - b) * c - (x - a) * n) / rz, d = u * u + v * v; if (d < 1.7) { const e = top * Math.max(0, 1 - d * .58) ** .7; h = Math.max(h, e) + .22 * Math.min(h, e); } } return h; };

// Web that hangs from a line (x -> y), in arcs and points, with a thread let down from the longest.
function fringe(s, lod, { from, to, line, long, n, seed, z = 0, cells = [34, 15, 6] }) {
  const hem = points(n, seed), w = to - from, at = (u, v) => { const x = lerp(from, to, u); return [x, line(x) - .02 - v * long, .06 * Math.sin(u * w * 2.6 + v) * v * w * .3 + z]; }, sway = (x, y) => .65 * smooth(0, long, line(x) - y);
  s.add(web(at, (u, v) => Math.min(hem(u) - v, .4 * pierced(u * w, v * long, .5, seed) + .16 * (1 - v)), cells[lod], [6, 3, 2][lod], { width: w, height: long }), 'silk', { tint: mottled(seed), sway });
  if (!lod) for (const [t, l] of hem.list) if (l > .6) { const p = at(t, l * .8); s.add(thread(p, [p[0] + .03, p[1] - long * .45, p[2] + .02], .009, .004), 'silk', { tint: PALE, sway: 1 }); }
}

/* ---------------------------------------------------------------- wood and bone to hang them from */
function pole(a, b, r0, r1, seed, segs = 6, sides = 5) {
  const pts = [], l = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (let k = 0; k <= segs; k++) { const t = k / segs, w = l * .018 * Math.sin(t * PI) + .012; pts.push([lerp(a[0], b[0], t) + noise(t * 4, seed, 0) * w * 2, lerp(a[1], b[1], t) + noise(t * 4, seed, 5) * w, lerp(a[2], b[2], t) + noise(t * 4, seed, 9) * w * 2, lerp(r0, r1, t) * (1 + .18 * noise(t * 9, seed, 3))]); }
  return tube(pts, sides);
}
const WOOD = (x, y, z) => mul3([.92, .86, .78], .75 + .3 * fbm(x * 2, y * 2, z * 2, 4)), BONE = (x, y, z) => mix3([1.05, 1, .88], [.52, .42, .3], clamp(.3 + fbm(x * 1.6, y * 1.6, z * 1.6, 6) - y * .06));
// Silk wound round a joint or a pole at p, `r` thick, `h` high.
const knot = (p, r, h, dir = [0, 0, 0]) => put(lathe([[r * .75, -h / 2], [r * 1.12, -h * .2], [r * 1.05, h * .2], [r * .7, h / 2]], 7, { hard: 180 }), { at: p, rot: dir });

function stood(name, seed) {
  return levels(lod => {
    const s = new Shape(), rnd = rng(seed);
    hang(s, name, { lod, seed, count: [900, 280, 90], bands: [11, 4, 0] });
    for (let k = 0; k < [8, 4, 0][lod]; k++) { const t = (k + rnd() * .6) / [8, 4][lod] * TAU, p = wound(name).point(t, rnd.range(.75, 1.42), -.004), r = rnd.range(.33, .4); s.add(thread(p, [Math.sin(t) * r, 0, Math.cos(t) * r * .88], .007, .004), 'silk', { tint: PALE }); }
    const e = wound(name).point(0, 1.74, 0); s.add(strand([[e[0], 1.72, e[2] - .1, .014], [e[0] - .04, 1.88, e[2] - .14, .008], [e[0] - .01, 2, e[2] - .24, .003]]), 'silk', { tint: AGED });
    if (lod < 2) s.add(patch((x, z) => .34 * smooth(.3, .08, hyp(x, z)), { rx: .42, rz: .37, nu: [32, 16][lod], nv: 4, fingers: 8, holes: .3, seed }), 'silk', { tint: mottled(seed) });
    return s.shade({ reach: .8, dark: .32 });
  });
}

const parts = {
  cocoon_hung: hung('cross', { seed: 1 }),
  cocoon_hung_b: hung('bound', { seed: 2, age: .12 }),
  cocoon_down: hung('down', { seed: 3, age: .05 }),
  cocoon_alive: hung('push', { seed: 4, swings: 1.6, age: -.1 }),
  cocoon_burst: levels(lod => {
    const s = new Shape(), own = swing(.9);
    burst(s, 'bound', { at: [0, -3.1, 0], lod, seed: 6 });
    s.add(strand([[0, -.92, 0, .017], [.02, -.5, .01, .014], [0, 0, 0, .012]], lod ? 3 : 4), 'silk', { tint: PALE });
    if (lod < 2) hang(s, 'bound', { at: [0, -3.1, 0], lod, count: [1, 1, 1], bands: [0, 0, 0], stays: [6, 3, 0], seed: 6 });
    for (const g of s.groups.values()) for (let v = 0; v < g.w.length; v++) g.w[v] = Math.max(own(0, g.p[v * 3 + 1]), g.w[v] * .6);
    return s.shade({ ground: false, reach: .8, dark: .3 });
  }),
  // One left standing, its silk run out over the floor.
  cocoon_stood: stood('stood', 11), cocoon_stood_b: stood('stood_b', 12),
  // One that sat down to wait. It sits .46 m high, its back to -z.
  cocoon_sat: levels(lod => {
    const s = new Shape(); hang(s, 'sat', { at: [0, -.44, -.18], lod, seed: 14, count: [900, 260, 90], bands: [9, 3, 0] });
    if (lod < 2) for (let k = 0; k < [6, 3][lod]; k++) { const x = lerp(-.3, .3, k / [5, 2][lod]); s.add(thread([x * .5, .9 - Math.abs(x), .05], [x * 1.1, .01, -.34 - .08 * Math.cos(x * 9)], .007, .004), 'silk', { tint: PALE }); }
    return s.shade({ reach: .8, dark: .32 });
  }),
  // One whose thread gave way, on its back, held down by new web.
  cocoon_fallen: levels(lod => {
    const s = new Shape(); hang(s, 'cross', { at: [0, .17, 1.02], rot: [-PI / 2, 0, .12], lod, seed: 16, count: [800, 240, 80], bands: [9, 3, 0], stays: [4, 0, 0], age: .15 });
    if (lod < 2) s.add(patch((x, z) => .3 * smooth(.45, .1, Math.abs(x)) * smooth(1, .7, Math.abs(z)), { rx: .75, rz: 1.35, nu: [30, 16][lod], nv: 5, fingers: 9, holes: 1, seed: 3 }), 'silk', { tint: mottled(4) });
    return s.shade({ reach: .7, dark: .32 });
  }),
  // An empty one, flat on the ground.
  cocoon_husk: levels(lod => { const s = new Shape(); burst(s, 'cross', { at: [0, .13, 1], rot: [-PI / 2, 0, -.2], lod, seed: 18, wide: 1.25, count: [620, 200, 70] }); return s.shade({ reach: .7, dark: .3 }); }),

  /* ---------- racks: the bare frame; the land hangs the dead on it one by one (hooks: silk.js RACKS) ---------- */
  // Crooked poles set in the ground and a ridge that sags between them, all of it overgrown: at either end the web has run
  // down to the floor in a fan and stiffened there.
  cocoon_rack: levels(lod => {
    const s = new Shape(), rnd = rng(23), sd = [6, 4, 3][lod], sg = [8, 4, 2][lod], bark = (a, b, r0, r1, seed, n = sg) => s.add(pole(a, b, r0, r1, seed, n, sd), 'bark', { tint: WOOD }), ridge = x => 4.36 - .2 * (1 - (x / 3) ** 2) + .05 * noise(x * 1.3, 1, 0);
    bark([-3.12, 0, .5], [-2.84, 4.36, 0], .13, .07, 4); bark([3.2, 0, -.42], [2.84, 4.36, 0], .12, .07, 11); if (lod < 2) { bark([-2.5, 0, -.72], [-2.88, 4.3, .04], .085, .05, 8); bark([2.5, 0, .7], [2.88, 4.3, 0], .08, .045, 15); }
    bark([-2.86, ridge(-2.86), 0], [2.86, ridge(2.86), 0], .085, .06, 21);
    if (lod < 2) for (const [x, l] of [[-2.1, 1.3], [-.35, .9], [1.5, 1.8]]) s.add(knot([x, ridge(x), 0], .12, l, [0, 0, PI / 2]), 'silk', { tint: mottled(x + 5) });
    for (const q of [-1, 1]) {
      const top = [q * 2.82, 4.5, 0], foot = u => { const a = (u - .5) * 2.7; return [q * (2.7 + 1.35 * Math.cos(a)), 0, 1.15 * Math.sin(a)]; }, at = (u, v) => { const p = foot(u), k = (1 - v) ** 1.7; return [lerp(top[0], p[0], k), top[1] * v, lerp(top[2], p[2], k)]; }, tint = (x, y, z) => mix3(mottled(q + 3, .7)(x, y, z), DRIED, .55 * smooth(1, 0, y));
      s.add(web(at, (u, v) => Math.min(.6 * pierced(u * 2.4 + 7, v * 4.4, .62, q + 4, { tall: 2, most: .62, share: .95 }) + .3 * v - .02, 6 * (v - .02 - .3 * noise(u * 7, q, 3) ** 2)), [10, 5, 3][lod], [14, 7, 3][lod], { width: 2.4, height: 4.4 }), 'silk', { tint });
      for (let k = 0; k < [6, 3, 1][lod]; k++) { const u = clamp((k + rnd() * .7) / [5, 2, 1][lod]), n = [5, 3, 2][lod], pts = []; for (let j = 0; j <= n; j++) pts.push([...at(u, j / n), lerp(.03, .045, j / n) * (lod ? 1.4 : 1)]); s.add(strand(pts), 'silk', { tint }); }
      if (lod < 2) s.add(knot([q * 2.86, 4.3, 0], .24, .9, [0, 0, q * .12]), 'silk', { tint: mottled(3) });
    }
    fringe(s, lod, { from: -2.8, to: 2.8, line: ridge, long: 1.5, n: 8, seed: 9 });
    return s.shade({ reach: 1.3 });
  }),
  // Threads that go up into the dark from whatever hangs on them, spread like the strings of a harp. Stands on its origin.
  silk_harp: levels(lod => {
    const s = new Shape(), rnd = rng(27), N = [11, 7, 4][lod], H = 19, dark = (x, y, z) => mul3(mottled(28)(x, y, z), lerp(.95, .42, smooth(3, H, y))), at = (u, v) => { const a = lerp(-2.7, 2.7, u); return [a * (1 - .45 * Math.sin(v * PI * .62) ** 2) + .5 * v * v * Math.sin(u * 9), v * H, .5 * Math.sin(u * 14) * v]; };
    for (let k = 0; k < N; k++) { const u = (k + .2 + rnd() * .6) / N, n = [6, 4, 2][lod], h = rnd.range(.72, 1), pts = []; for (let j = 0; j <= n; j++) { const v = j / n * h; pts.push([...at(u, v), lerp(rnd.range(.016, .034), .006, j / n) * [1, 1.3, 2][lod]]); } s.add(strand(pts), 'silk', { tint: dark }); }
    if (lod < 2) s.add(web((u, v) => at(u, v * .42), (u, v) => Math.min(.5 * pierced(u * 4.4, v * 8, .7, 29, { tall: 2.6, most: .6, share: 1 }) + .02 - .24 * v, .9 - v - .8 * noise(u * 6, 1, 4) ** 2), [18, 9][lod], [16, 8][lod], { width: 5, height: 8 }), 'silk', { tint: dark });
    return s;
  }),
  // The same of two great ribs that lean together, a rope of thread across them.
  cocoon_rack_rib: levels(lod => {
    const s = new Shape(), n = [11, 6, 3][lod], sd = [7, 5, 3][lod];
    for (const q of [-1, 1]) {
      const pts = []; for (let k = 0; k <= n; k++) { const t = k / n, a = t * 1.5; pts.push([q * (3.3 * Math.cos(a) ** .8 * (1 + .06 * Math.sin(a * 2))), 5.35 * Math.sin(a) ** .92 * (q > 0 ? 1 : .955), q * .12 * t, lerp(.21, .075, t ** .8) * (1 + .1 * noise(t * 7, q, 2))]); }
      s.add(put(tube(pts, sd), { scale: [1, 1, .66] }), 'bone', { tint: BONE });
    }
    const line = x => 4.18 - .34 * (1 - (x / 2.1) ** 2), m = [8, 5, 2][lod];
    for (const [o, r] of lod ? [[0, .05]] : [[.03, .035], [-.03, .028]]) { const pts = []; for (let k = 0; k <= m; k++) { const x = lerp(-2.05, 2.05, k / m); pts.push([x, line(x) + o * Math.cos(k * 1.7), o * Math.sin(k * 1.7), r]); } s.add(strand(pts, 4), 'silk', { tint: PALE }); }
    if (lod < 2) { for (const q of [-1, 1]) s.add(knot([q * 2.03, 4.2, 0], .21, .5, [0, 0, q * .75]), 'silk', { tint: mottled(q + 4) }); s.add(knot([0, 5.24, 0], .2, .42, [0, 0, PI / 2]), 'silk', { tint: mottled(6) }); }
    // the web in the crook under the crown
    s.add(web((u, v) => { const y = lerp(line(0) + .1, 5.2, v), w = 1.95 * Math.sqrt(Math.max(0, 1 - ((y - 3.4) / 2) ** 2)); return [lerp(-w, w, u), y - .3 * Math.sin(u * PI) * (1 - v), .06 * Math.sin(u * 9 + v * 4)]; }, (u, v) => pierced(u * 3.6, v * 1.3, .5, 8, { tall: 1.1 }) + .04 + .12 * v, [24, 11, 4][lod], [9, 4, 2][lod], { width: 3.4, height: 1.2 }), 'silk', { tint: mottled(12) });
    fringe(s, lod, { from: -1.9, to: 1.9, line, long: 1.2, n: 6, seed: 15 });
    return s.shade({ reach: 1.4 });
  }),

  /* ---------- great web ---------- */
  // A column of strands: spread over the floor, gathered at the waist, spread again and gone into the dark above.
  silk_column: levels(lod => {
    const s = new Shape(), rnd = rng(31), N = [17, 10, 6][lod], M = [7, 5, 4][lod], H = 18, S1 = [];
    // (the threads are taut: straight from the floor to the waist, and straight on from there)
    const out = y => .2 + hyp(.17, y < 5.4 ? (5.4 - y) * .375 : (y - 5.4) * .178), fat = along([[0, .035], [1.5, .075], [4, .105], [6.5, .105], [9, .075], [13, .045], [18, .01]]);
    const dim = (x, y, z) => mul3(mix3(mottled(5, .8)(x, y, z), DRIED, smooth(1.1, 0, y) * .45), lerp(1, .5, smooth(11, 18, y)));
    for (let i = 0; i < N; i++) {
      const a0 = (i + rnd() * .6) / N * TAU, tw = rnd.range(-.09, .09), k1 = rnd.range(.62, 1.12), k2 = rnd.range(.6, 1.15), f = rnd.range(.6, 1.35) * (lod === 2 ? 1.6 : lod ? 1.2 : 1), at = y => { const a = a0 + tw * y, r = out(y) * lerp(1, y < 5.4 ? k1 : k2, clamp(Math.abs(y - 5.4) / 3)); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
      S1.push(at); const pts = []; for (let k = 0; k <= M; k++) { const y = H * (k / M) ** 1.25 * (k === M ? rnd.range(.86, 1) : 1); pts.push([...at(y), fat(y) * f]); } s.add(strand(pts, i % 3 && !lod ? 4 : 3), 'silk', { tint: dim });
    }
    // (from afar the membranes between the threads are one skirt and one funnel)
    s.add(lathe(lod === 2 ? [[1.75, .7], [.9, 2.9], [.36, 5], [.5, 7.6], [1.25, 13]] : [[.6, 2.8], [.34, 4.2], [.3, 5.4], [.38, 7.6], [.6, 9.6]], [8, 6, 5][lod], { hard: 180 }), 'silk', { tint: (x, y, z) => mul3(dim(x, y, z), .7) });
    if (lod < 2) for (let i = 0; i < N; i++) for (const [lo, hi, seed] of [[.05, 4.4, 1], [7, 15, 2]]) {   // membranes between neighbours, torn
      if (rnd() < .22) continue; const A = S1[i], B = S1[(i + 1) % N];
      s.add(web((u, v) => { const y = lerp(lo, hi, v), a = A(y), b = B(y), c = 1 - .12 * Math.sin(u * PI); return [lerp(a[0], b[0], u) * c, y, lerp(a[2], b[2], u) * c]; }, (u, v) => (seed === 1 ? v : 1 - v) * 1.5 - .5 + .6 * pierced(u * .7 + i * 3, v * (hi - lo), .8, i + seed, { tall: 2.2, most: .58 }) + .4 * (Math.abs(u - .5) * 2) ** 3, [3, 2][lod], [6, 4][lod], { width: .8, height: hi - lo }), 'silk', { tint: dim });
    }
    for (let k = 0; k < [2, 1, 0][lod]; k++) {               // and what is wound about the waist
      const y0 = [4, 5.7][k], a0 = k * 1.9, n = [20, 10][lod], pts = []; for (let q = 0; q <= n; q++) { const u = q / n, y = y0 + u * 1.1 + .15 * Math.sin(u * 9), r = out(y) + .16 + .02 * Math.sin(u * 20 + k), a = a0 + u * TAU * 1.6; pts.push([Math.sin(a) * r, y, Math.cos(a) * r, .13 * Math.sin(u * PI) ** .5 + .01]); }
      s.add(ribbon(pts, [0, -1, 0], false), 'silk', { tint: PALE });
    }
    return s.shade({ reach: 1.6, dark: .3, rays: 32 });
  }),
  // An arch of the same, 5 m clear, ragged drapes hanging from its crown.
  silk_arch: levels(lod => {
    const s = new Shape(), rnd = rng(8), N = [9, 6, 4][lod], M = [16, 10, 6][lod], way = t => { const a = t * PI, w = Math.cos(a); return [3.75 * Math.sign(w) * Math.abs(w) ** .82, 6.3 * Math.sin(a) ** .78, .25 * Math.sin(a * 2)]; }, spread = along([[0, 1.05], [.1, .62], [.3, .34], [.5, .27], [.7, .36], [.9, .66], [1, 1.05]]), fat = along([[0, .05], [.1, .15], [.35, .12], [.5, .085], [.65, .12], [.9, .15], [1, .05]]);
    for (let i = 0; i < N; i++) {
      const a0 = i / N * TAU, tw = rnd.range(1.5, 4) * (i % 2 ? 1 : -1), pts = [];
      for (let k = 0; k <= M; k++) { const t = k / M, p = way(t), q = spread(t) * (.6 + .4 * noise(t * 5, i, 3) + .3), a = a0 + tw * t; pts.push([p[0] + Math.cos(a) * q * .75, Math.max(0, p[1] + Math.cos(a) * q * .5 * smooth(0, .15, t) * smooth(1, .85, t)), p[2] + Math.sin(a) * q, fat(t) * rnd.range(.8, 1.2) * (lod === 2 ? 1.6 : 1)]); }
      s.add(strand(pts, [5, 4, 3][lod]), 'silk', { tint: (x, y, z) => mix3(mottled(7, .7)(x, y, z), DRIED, smooth(1, 0, y) * .45) });
    }
    // skin over the strands, and the drapes: long at the feet, short over the way
    s.add(web((u, v) => { const t = lerp(.05, .95, u), p = way(t), q = spread(t) * .8, a = v * TAU; return [p[0] + Math.cos(a) * q * .7, p[1] + Math.cos(a) * q * .45, p[2] + Math.sin(a) * q]; }, (u, v) => pierced(v * 3, u * 13, .7, 5, { tall: 1.9, most: .6, share: .95 }) - .04, [30, 14, 6][lod], [9, 5, 3][lod], { width: 14, height: 3, across: true }), 'silk', { tint: mottled(8) });
    for (const [z, seed, long] of lod === 2 ? [[0, 1, 1]] : [[.22, 1, 1], [-.26, 2, .8]]) {
      const hem = points(9, seed + 3, .3), w = [34, 16, 7][lod];
      s.add(web((u, v) => { const t = lerp(.1, .9, u), p = way(t), l = (1.7 + 6 * Math.abs(u - .5) ** 1.5) * long; return [p[0] * (1 - .05 * v), p[1] + .1 - v * l, p[2] + z + .12 * Math.sin(u * 21 + v * 2) * v]; }, (u, v) => Math.min(hem(u) - v, .5 * pierced(u * 11, v * 2, .7, seed + 20) + .12 * (1 - v)), w, [6, 3, 2][lod], { width: 10, height: 2 }), 'silk', { tint: mottled(9 + seed), sway: (x, y) => .5 * smooth(.2, 1.6, 6.3 * Math.sqrt(Math.max(0, 1 - (x / 3.9) ** 2)) - y) });
    }
    return s.shade({ reach: 1.5, rays: 36 });
  }),
  // Nine metres of a way through silk: hoops, a skin drawn in between them, torn. 5 m clear, 3.9 m high.
  silk_tunnel: levels(lod => {
    const s = new Shape(), rnd = rng(12), hoop = z => .5 + .5 * Math.cos((z + 4.4) / 2.2 * TAU), ring = (u, z, o = 0) => { const a = u * PI, k = 1 - .085 * (1 - hoop(z)) + .03 * noise(z * .9, u * 3, 4) + o; return [Math.cos(a) * 3.02 * k * (1 + .07 * Math.sin(a * 2) ** 2), 4.35 * Math.sin(a) ** .82 * (1 - .1 * (1 - hoop(z))) + o * 2, z]; }, tone = (x, y, z) => mix3(mottled(10, .8)(x, y, z), DRIED, smooth(.7, 0, y) * .5);
    const torn = (u, v) => Math.min(.7 * pierced(v * 8.8, u * 9.6, 1.25, 6, { tall: 1.15, most: .5, share: .9 }) + .1 * hoop(lerp(-4.4, 4.4, v)) + .16 * smooth(.3, 0, Math.min(u, 1 - u)), 3 * Math.min(v - .13 * noise(u * 9, 1, 2) - .05, 1 - v - .13 * noise(u * 9, 5, 2) - .05));
    s.add(web((u, v) => ring(u, lerp(-4.4, 4.4, v)), torn, [26, 14, 8][lod], [23, 12, 5][lod], { width: 9.6, height: 8.8 }), 'silk', { tint: tone });
    // hoops, no two upright, and strands that run askew from one to the next
    for (let k = 0; k < 10; k++) {
      if (lod === 2 && k % 2 || lod && k > 6) continue; const askew = k > 4, z = askew ? 0 : -4.3 + k * 2.15, n = askew ? 8 : [13, 9, 6][lod], pts = [], a = askew ? rnd.range(-4.2, 4.2) : rnd.range(-.35, .35), b = askew ? rnd.range(-4.2, 4.2) : rnd.range(-.35, .35), c = rnd.range(-.3, .3);
      for (let q = 0; q <= n; q++) { const u = q / n; pts.push([...ring(u, clamp(z + lerp(a, b, u) + c * Math.sin(u * PI * 2), -4.45, 4.45), .012), (askew ? .03 : .045) + (askew ? .02 : .085) * Math.abs(u - .5) * (1 + .6 * noise(u * 9, k, 1))]); }
      s.add(strand(pts, [askew ? 3 : 5, askew ? 3 : 4, 3][lod]), 'silk', { tint: tone });
    }
    // sails of web from the hoops out to the ground, so it lies like something that grew there
    for (const [q, z, w, l, k] of [[1, -3.2, 1.3, 4.7, 1], [1, .4, 1.7, 5.1, 2], [1, 3.4, 1, 4.5, 3], [-1, -1.6, 1.6, 5, 4], [-1, 2.2, 1.4, 4.7, 5], [-1, -4, .8, 4.4, 6]]) {
      if (lod === 2 && k % 3 !== 2) continue; const up = u => ring(q > 0 ? lerp(.26, .34, Math.sin(u * PI)) : lerp(.74, .66, Math.sin(u * PI)), clamp(z + (u - .5) * w, -4.4, 4.4), .02);
      s.add(web((u, v) => { const p = up(u), g = [q * l * (1 - .1 * Math.cos(u * PI * 4)), 0, z + (u - .5) * w * 1.7], e = (1 - v) ** 1.8; return [lerp(p[0], g[0], e), p[1] * v, lerp(p[2], g[2], e)]; }, (u, v) => Math.min(.6 * pierced(u * w + k * 3, v * 3, .55, 13, { tall: 2, most: .6 }) + .12, 1.4 * (v + .1 - .5 * Math.sin(u * PI * 3) ** 2 * (1 - v)) + 1.2 * Math.abs(u - .5) - .45), [8, 5, 2][lod], [8, 5, 2][lod], { width: w, height: 3.4 }), 'silk', { tint: tone });
    }
    if (lod < 2) for (let k = 0; k < [16, 6][lod]; k++) {     // stays to the ground outside, strands along the vault, rags inside
      const q = k % 2 ? 1 : -1, z = rnd.range(-4.2, 4.2), u = q > 0 ? rnd.range(.16, .34) : rnd.range(.66, .84), p = ring(u, z);
      if (k % 4 < 2) s.add(thread(p, [q * rnd.range(3.35, 3.7), 0, z + rnd.range(-.5, .5)], .016, .01), 'silk', { tint: PALE });
      else { const w = rnd.range(.3, .7), t = ring(rnd.range(.3, .7), z); s.add(ribbon([[t[0], t[1], z, .07], [t[0] + .04, t[1] - w * .5, z + .05, .05], [t[0], t[1] - w, z, .006]], [Math.cos(k), 0, Math.sin(k)]), 'silk', { tint: AGED, sway: (x, y) => .6 * smooth(t[1], t[1] - w, y) }); }
    }
    return s.shade({ reach: 1.4, dark: .42, rays: 32 });
  }),
  // A cable from column to column, 14 m, hung with web: the dead hang from it too (how far it sags: silk.js spanAt).
  silk_span: levels(lod => {
    const s = new Shape(), n = [14, 8, 4][lod], line = x => -1.7 * (1 - (x / 7) ** 2);
    for (const [r, o, k] of lod ? [[.075, 0, 0]] : [[.05, .05, 1.3], [.04, .06, -1.1], [.03, .09, 2.2]]) { const pts = []; for (let q = 0; q <= n; q++) { const x = lerp(-7, 7, q / n); pts.push([x, line(x) + o * Math.sin(x * k), o * Math.cos(x * k), r]); } s.add(strand(pts, lod === 2 ? 3 : 4), 'silk', { tint: PALE }); }
    if (lod < 2) for (const q of [-1, 1]) for (const [x, y] of [[2.4, .9], [3.8, .2]].slice(0, 2 - lod)) s.add(thread([q * 7, y - .15, 0], [q * x, line(x), 0], .02, .012, { sag: .12, segs: 3 }), 'silk', { tint: PALE });
    fringe(s, lod, { from: -6.4, to: 6.4, line, long: 2.2, n: 13, seed: 17, cells: [56, 24, 9] });
    return s.shade({ ground: false, reach: 1 });
  }),
  // One rope that goes up into the dark. (The dead hang from its foot.)
  silk_rope: levels(lod => {
    const s = new Shape(), n = [9, 5, 2][lod]; for (const [r, o, k] of [[.03, .05, 1], [.02, .11, -1.4]].slice(0, lod ? 1 : 2)) { const pts = []; for (let q = 0; q <= n; q++) { const t = q / n, e = o * Math.sin(t * PI); pts.push([e * Math.sin(t * 9 * k), t * 30, e * Math.cos(t * 7 * k), lerp(r, .006, t) * (lod === 2 ? 1.7 : 1)]); } s.add(strand(pts, 3), 'silk', { tint: (x, y) => mul3(PALE, lerp(.95, .4, smooth(6, 28, y))) }); }
    return s;
  }),
  // A curtain of web 5 x 6 m, held at its upper corners, its foot in points a man can pass between.
  silk_sheet: levels(lod => {
    const s = new Shape(), hem = points(7, 5, 0), top = u => 5.98 - .75 * Math.sin(u * PI) - .25 * Math.sin(u * PI * 2), foot = u => 1.5 - 4.6 * (u - .5) ** 2, at = (u, v) => { const w = 2.45 * (1 - .24 * Math.sin(v * PI) ** .8); return [lerp(-w, w, u), lerp(foot(u), top(u), v), .15 * Math.sin(u * 11 + v * 2.4) * (1 - v * .5)]; };
    s.add(web(at, (u, v) => Math.min(.6 * pierced(u * 5, v * 4.6, .78, 33, { tall: 2, most: .6, share: .96 }) + lerp(-.09, .2, v ** 2) + .5 * Math.max(0, Math.abs(u - .5) * 2 - .85), (v - .3 + .34 * hem(u)) * 1.4), [28, 13, 6][lod], [24, 11, 5][lod], { width: 5, height: 5 }), 'silk', { tint: mottled(21), sway: (x, y) => .5 * smooth(4.5, 1, y) });
    const rnd = rng(5); for (let k = 0; k < [24, 9, 3][lod]; k++) { const u = (k + rnd() * .7) / [24, 9, 3][lod], v = rnd.range(.02, .5), p = at(u, v), q = at(clamp(u + rnd.range(-.16, .16)), rnd.range(.65, 1)); s.add(k % 3 ? thread(p, q, .009, .006) : thread(p, [p[0] * 1.02 + rnd.range(-.2, .2), 0, rnd.range(-.18, .18)], .01, .006), 'silk', { tint: PALE }); }
    for (const q of [0, 1]) for (let k = 0; k < [3, 2, 1][lod]; k++) { const p = at(q, 1 - k * .22), x = (q ? 1 : -1) * (2.5 - .35 * k); s.add(thread(p, [x, 0, k ? (k - 1.5) * .3 : 0], [.02, .025, .035][lod], .01, { sag: .04, segs: 2 }), 'silk', { tint: PALE }); }
    return s.shade({ ground: false, reach: 1, dark: .4 });
  }),
  silk_floor: levels(lod => { const s = new Shape(); s.add(patch((x, z) => .045 + .03 * noise(x * 2, z * 2, 1), { rx: 2.33, rz: 2.3, nu: [52, 26, 12][lod], nv: [9, 5, 3][lod], fingers: 13, holes: .62, seed: 7 }), 'silk', { tint: mottled(24, .8) }); return s; }),
  // Rags on a slack thread.
  silk_tatters: levels(lod => {
    const s = new Shape(), rnd = rng(17), line = x => -.42 * (1 - (x / 1.5) ** 2); s.add(strand([-1.5, -.75, 0, .75, 1.5].map(x => [x, line(x), 0, .016]), 3), 'silk', { tint: PALE });
    for (let k = 0; k < [6, 4, 2][lod]; k++) { const n = [6, 4, 2][lod], x = lerp(-1.3, 1.3, (k + rnd() * .6) / n), w = rnd.range(.16, .34) * (lod === 2 ? 1.5 : 1), l = rnd.range(.9, 2.1); s.add(web((u, v) => [x + (u - .5) * w * (1.3 - v * .5) + .06 * Math.sin(v * 5 + k), line(x) + .02 - v * l, .08 * Math.sin(v * 4 + k * 2) + .05 * Math.sin(u * 5)], (u, v) => Math.min((1 - v) * 1.1 - Math.abs(u - .5) * (.4 + v * 1.5), .5 * pierced(u * w * 2, v * l, .3, k + 40, { tall: 2, share: .6 }) + .05), [5, 3, 1][lod], [10, 5, 3][lod], { width: w, height: l }), 'silk', { tint: mottled(k + 30), sway: (a, y) => smooth(0, 1.8, -y) }); }
    return s.shade({ ground: false, reach: .5 });
  }),

  /* ---------- the ones that break the rows ---------- */
  // Nine hung close, like grapes on one stem.
  cocoon_cluster: levels(lod => {
    const s = new Shape(), rnd = rng(41), rag = points(8, 45, .3), names = ['cross', 'bound', 'face', 'push'];
    for (let k = 0; k < 9; k++) {
      const ring = k < 1 ? 0 : k < 5 ? 1 : 2, a = ring === 2 ? (k - 5) / 4 * TAU + .8 : (k - 1) / 4 * TAU + rnd() * .3, r = [0, .5, .78][ring], y = [-5.05, -4.35, -3.3][ring] + rnd.range(-.18, .18), out = [Math.sin(a) * r, Math.cos(a) * r], yaw = a + rnd.range(-.5, .5), lean = -.1 * ring;
      hang(s, names[(k * 3 + 1) % 4], { at: [out[0] * 1.1, y, out[1] * 1.1], rot: [lean, yaw, 0], lod: lod ? 1 : 0, count: lod === 2 ? [0, 30] : lod ? [0, 104] : [330], bands: lod ? [0, 0, 0] : [4], stays: [0, 0, 0], tail: !lod && k % 2 === 0, seed: 40 + k, age: .1 * (k % 3) });
      const up = y + 2.05; s.add(strand([[out[0] * .98, up, out[1] * .98, .034], [out[0] * .6, lerp(up, -.5, .6), out[1] * .6, .03], [out[0] * .1, -.42, out[1] * .1, .026]], 3), 'silk', { tint: PALE });
    }
    s.add(strand([[.02, -1.2, 0, .1], [0, -.45, 0, .13], [0, -.2, 0, .06], [0, 0, 0, .05]], [6, 4, 3][lod]), 'silk', { tint: PALE });
    // the web that has grown between them
    if (lod < 2) s.add(web((u, v) => { const a = u * TAU, r = lerp(.1, 1.0, v ** .75) + .1 * noise(u * 9, v * 4, 3) * v; return [-Math.sin(a) * r, lerp(-.42, -2.6, v), Math.cos(a) * r]; }, (u, v) => Math.min(.5 * pierced(u * 6, v * 2.2, .75, 44, { share: .95 }) + .1, 1.6 * (rag(u) - v)), [30, 14][lod], [9, 4][lod], { width: 6, height: 2 }), 'silk', { tint: mottled(44) });
    const own = swing(.35, 5.2); for (const g of s.groups.values()) for (let v = 0; v < g.w.length; v++) g.w[v] = own(0, g.p[v * 3 + 1]);
    return s.shade({ ground: false, reach: 1.1, dark: .3, rays: 32 });
  }),
  // As big as a cart, slung a foot off the ground: many were wound into it together, and they press against it from inside.
  cocoon_great: levels(lod => {
    const s = new Shape(), w = great(), tint = (x, y, z) => { const c = w.axis(y), t = Math.atan2(x - c[0], z - c[1]), near = smooth(.04, .2, w.r(t, y) - w.thick(y)), n = fbm(x * 1.4, y * 1.2, z * 1.4, 51); return mix3(mix3(mix3(PALE, AGED, clamp(.2 + n)), [.4, .3, .22], near * .85 * smooth(3.1, 2.2, Math.abs(y))), DRIED, .5 * smooth(-.6, -1.2, x)); };
    const go = { at: [0, 1.6, 0], rot: [0, 0, PI / 2] };
    s.add(paint(thin(w.mesh([150, 60, 14][lod], even(w.from, w.to, [190, 70, 14][lod]), { round: 8, fold: lod ? null : (t, y) => .012 * Math.cos(t * 23 + noise(y, t * 2, 0, 5) * 6) * smooth(.03, .12, w.gap(t, y)) }), [4300, 1000, 230][lod], .02), tint), 'silk', go);
    const rnd = rng(52);
    if (lod < 2) for (let k = 0; k < [10, 5][lod]; k++) {   // bands wound about it, askew
      const y0 = lerp(-2.7, 2.7, (k + rnd() * .8) / [10, 5][lod]), slant = rnd.range(-.7, .7), a = rnd() * TAU, span = rnd.range(2.2, 5), half = k % 3 ? rnd.range(.03, .06) : .1, n = Math.round(span * [4.5, 2.5][lod]), b = { p: [], n: [], uv: [], i: [] };
      for (let q = 0; q <= n; q++) { const u = q / n, t = a + u * span, y = clamp(y0 + slant * (u - .5) + .1 * Math.sin(u * 7), w.from, w.to), e = half * Math.sin(u * PI) ** .4; for (const g of [-1, 1]) { b.p.push(...w.point(t, y + g * e, .025)); b.n.push(0, 0, 1); b.uv.push(g * e, u * span); } if (q < n) { const o = q * 2; b.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
      const tone = rnd.range(.9, 1.15); s.add(paint(normals(b, 180), (x, y, z) => mul3(tint(x, y, z), tone)), 'silk', go);
    }
    // slings up into the dark, stays to the floor
    for (const q of [-1, 1]) {
      const N = [8, 4, 2][lod], low = u => { const x = lerp(.7, 3.25, u); return [q * x, 1.6 + bend(x) + .85 * Math.sqrt(Math.max(0, 1 - (x / 3.35) ** 2)) - .08, .3 * Math.cos(u * 9)]; }, high = u => [q * lerp(2.5, 3.9, u), 7.7 - .5 * noise(u * 7, q, 3), .35 * Math.sin(u * 8)], at = (u, v) => { const a = low(u), b = high(u), k = v * v * (1 - v) * .9; return [lerp(a[0], b[0], v ** 1.6), lerp(a[1], b[1], v), lerp(a[2], b[2], v) + k]; }, dark = (x, y, z) => mul3(mottled(55)(x, y, z), lerp(1, .55, smooth(4, 7.6, y)));
      for (let k = 0; k < N; k++) { const u = clamp((k + .3 * rnd()) / (N - 1)), n = [5, 3, 2][lod], pts = []; for (let j = 0; j <= n; j++) pts.push([...at(u, j / n), lerp(rnd.range(.03, .055), .01, j / n) * (lod ? 1.3 : 1)]); s.add(strand(pts, 3), 'silk', { tint: dark }); }
      if (lod < 2) s.add(web(at, (u, v) => Math.min(.5 * pierced(u * 2.2 + 3, v * 6, .62, 56 + q, { tall: 2.4, most: .58, share: .95 }) + .12 - .3 * v, 2 * (.85 - v)), [12, 6][lod], [14, 7][lod], { width: 1.6, height: 6 }), 'silk', { tint: dark });
    }
    if (lod < 2) for (let k = 0; k < [18, 8][lod]; k++) { const x = lerp(-3, 3, (k + rnd()) / [18, 8][lod]), side = k % 2 ? 1 : -1, r = 1.25 * Math.sqrt(Math.max(.05, 1 - (x / 3.4) ** 2)); s.add(thread([x, 1.6 + bend(x) + r * rnd.range(-.5, .3), side * r * .86], [x * 1.12 + rnd.range(-.3, .3), 0, side * rnd.range(1.7, 2.3)], .022, .012, { sag: .06, segs: 2 }), 'silk', { tint: PALE }); }
    if (lod < 2) s.add(patch((x, z) => .06 + .42 * smooth(2.4, .4, hyp(x * .6, z)), { rx: 3.7, rz: 2.4, nu: [42, 22][lod], nv: [7, 4][lod], fingers: 15, holes: .5, seed: 53 }), 'silk', { tint: mottled(54, .8) });
    return s.shade({ reach: 1.5, dark: .3, rays: 32 });
  }),
  // A lantern that web has closed round: the silk nearest to it glows. Hangs from its origin.
  silk_lantern: levels(lod => {
    const s = new Shape(), rnd = rng(61), y0 = -1.55, lit = (x, y, z) => clamp(1.05 - hyp(x, (y - y0) * .8, z) / .62), warm = (x, y, z) => mix3(mottled(62)(x, y, z), [1.5, .84, .34], lit(x, y, z) ** .6), glow = (x, y, z) => .55 * lit(x, y, z) ** 1.5, go = { tint: warm, glow, sway: (x, y) => .25 * clamp(-y / 2.4) };
    flame(s, 0, y0 - .1, 0, .16, { lod, sway: .05 });
    s.add(lathe([[0, .3], [.1, .24], [.13, .2]], [8, 5, 4][lod]), 'iron', { at: [0, y0, 0], tint: [.6, .56, .5] }); s.add(lathe([[0, -.2], [.12, -.2], [.12, -.15], [0, -.15]], [8, 5, 4][lod]), 'iron', { at: [0, y0, 0], tint: [.6, .56, .5] });
    if (lod < 2) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + .4; s.add(tube([[Math.sin(a) * .11, y0 - .16, Math.cos(a) * .11, .008], [Math.sin(a) * .11, y0 + .22, Math.cos(a) * .11, .008]], 3, { cap: false }), 'iron', { tint: [.5, .46, .4] }); }
    // the bag, open in places
    const bag = along([[-2.5, .015], [-2.1, .07], [-1.8, .2], [-1.5, .27], [-1.2, .2], [-.85, .06], [-.5, .025]]);
    s.add(web((u, v) => { const a = u * TAU, y = lerp(-2.45, -.5, v), r = bag(y) * (1 + .12 * Math.cos(a * 7 + y * 4)); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, (u, v) => .5 * pierced(u * 1.6, v * 2, .4, 63, { most: .56 }) + .1 * Math.abs(v - .5), [24, 12, 6][lod], [16, 8, 4][lod], { width: 1.6, height: 2 }), 'silk', go);
    s.add(strand([[0, -.6, 0, .02], [0, 0, 0, .014]], 3), 'silk', { tint: PALE });
    // and the wheel of threads it was caught in
    const spokes = [9, 6, 4][lod], end = []; for (let k = 0; k < spokes; k++) { const a = (k + rnd() * .5) / spokes * TAU, l = rnd.range(.72, .95), p = [Math.sin(a) * l, y0 + Math.cos(a) * l * 1.05, rnd.range(-.14, .14)]; end.push(p); s.add(thread([0, y0 + Math.cos(a) * .2, 0].map((v, j) => j ? v : Math.sin(a) * .2), p, lod ? .008 : .006, .004), 'silk', go); }
    if (lod < 2) for (const f of lod ? [.6] : [.42, .6, .82]) for (let k = 0; k < spokes; k++) { const a = end[k], b = end[(k + 1) % spokes], q = p => [p[0] * f, y0 + (p[1] - y0) * f, p[2] * f]; if (noise(k * 1.7, f * 9, 1) > -.45) s.add(thread(q(a), q(b), .005, .005, { sag: .03, segs: 2 }), 'silk', go); }
    return s.shade({ ground: false, reach: .5, dark: .6 });
  }),
  // A shrine wrapped whole; its candles burn on behind the tear, before the one who was set in it.
  silk_shrine: levels(lod => {
    const s = new Shape(), gable = S.both(S.plane([.64, .77, 0], 2.36), S.plane([-.64, .77, 0], 2.36), S.box([1.12, 1.6, .84], [0, 1.9, 0]), S.plane([0, -1, 0], -2.05)), frame = S.union(S.box([1.15, .2, .95], [0, .2, 0]), S.box([.98, .85, .76], [0, 1.2, -.02], .08), gable, S.limb([0, 2.9, 0], [0, 3.55, 0], .1, .03));
    const w = shroud(S.blend(.12, frame, S.limb([0, .1, 0], [0, .1, .2], 1.05, 1.05)), { from: 0, to: 3.6, reach: 2, cols: 72, step: .045, pull: () => .12, hang: y => .7 * smooth(3.4, 2.6, y), span: 1.3 });
    const gap = (t, y) => { const x = Math.sin(t) * w.r(t, y), front = Math.cos(t) > .3 ? 1 : 0; return Math.min(front ? hyp(x / .66, (y > 1.35 ? y - 1.35 : (y - 1.35) * .75) / .72) - 1 + .1 * noise(x * 5, y * 4, 1, 66) : 1, .55 * pierced(t * 1.3 + 9, y, .62, 67, { share: .6 }) + .16); };
    const m = thin(w.mesh([72, 34, 14][lod], even(0, 3.6, [58, 26, 11][lod]), { left: gap, round: 8, fold: (t, y) => .03 * Math.cos(t * 17 + noise(y * 1.2, t * 2, 0, 5) * 4) * smooth(3.4, 1.5, y) }), [1000, 420, 120][lod], .03);
    const lit = (x, y, z) => smooth(1.25, .3, hyp(x, y - 1.05, z - .45)), out = (x, y, z) => mix3(mix3(mottled(68)(x, y, z), DRIED, .5 * smooth(.6, 0, y)), [1.3, .8, .36], lit(x, y, z) * .6);
    s.add(m, 'silk', { tint: out, glow: (x, y, z) => .1 * lit(x, y, z) ** 2 }); s.add(turned(m), 'silk', { tint: (x, y, z) => mix3([.5, .42, .3], [1.5, .84, .34], lit(x, y, z)), glow: (x, y, z) => .3 * lit(x, y, z) });
    // what stands in it: a step, the candles, one of the dead
    s.add(box(1.7, .4, 1.3, .03), 'stone', { at: [0, 0, 0], tint: [.6, .58, .54] }); for (const q of [-1, 1]) s.add(lathe([[.13, .38], [.09, .5], [.085, 1.95], [.14, 2.1]], [8, 5, 3][lod]), 'stone', { at: [q * .78, 0, .52], tint: [.7, .68, .62] });
    hang(s, 'sat', { at: [0, .26, -.42], lod, count: [420, 170, 60], bands: [4, 0, 0], seed: 69, age: .2 }); s.add(box(.8, .42, .5, lod ? 0 : .02), 'stone', { at: [0, .38, -.3], tint: [.5, .48, .44] });
    const rnd = rng(70); for (let k = 0; k < [9, 6, 3][lod]; k++) { const x = lerp(-.5, .5, (k + rnd() * .5) / [9, 6, 3][lod]), z = .42 + .12 * Math.cos(k * 2.4), h = rnd.range(.1, .3), q = rnd.range(.024, .036); s.add(lathe([[q * 1.7, 0], [q, .03], [q * .9, h], [0, h - .008]], [6, 4, 3][lod]), 'wax', { at: [x, .4, z], tint: [1.1, .98, .76], glow: (a, b) => .3 * smooth(.4, .4 + h, b) }); flame(s, x, .4 + h, z, lod === 2 ? .12 : .075, { lod }); }
    if (lod < 2) for (let k = 0; k < [10, 5][lod]; k++) { const a = (k + rnd() * .6) / [10, 5][lod] * TAU, p = w.point(a, rnd.range(1.2, 2.6)); s.add(thread(p, [Math.sin(a) * 1.62, 0, Math.cos(a) * 1.5], .012, .007, { sag: .05, segs: 2 }), 'silk', { tint: PALE }); }
    return s.shade({ reach: 1, dark: .36, rays: 36 });
  }),
  // Two benches under one web. (Those who sit on them, cocoon_sat, the land seats: PEWS in silk.js.)
  silk_pews: levels(lod => {
    const s = new Shape(), wood = (x, y, z) => mul3([.62, .55, .47], .8 + .35 * fbm(x * 2, y * 3, z * 2, 72));
    for (const z of [-.95, .75]) { s.add(put(box(2.9, .05, .42, lod ? 0 : .012, { along: [1, 0, 0] }), { at: [0, .42, z] }), 'planks', { tint: wood }); s.add(put(box(2.9, .3, .045, lod ? 0 : .012, { along: [1, 0, 0] }), { at: [0, .52, z - .24], rot: [-.14, 0, 0] }), 'planks', { tint: wood }); for (const q of [-1, 1]) s.add(put(extrude([[-.27, 0], [.25, 0], [.23, .44], [-.12, .52], [-.22, .86], [-.32, .83]].map(p => [-p[0], p[1]]).reverse(), .06), { at: [q * 1.45, 0, z], rot: [0, PI / 2, 0] }), 'planks', { tint: wood }); }
    const high = (x, z) => { let h = 0; for (const b of [-.95, .75]) { const d = z - b + .28; h = Math.max(h, .88 * Math.exp(-Math.abs(d) * (d > 0 ? 1.2 : 2.4))); } return h * (1 - .09 * Math.sin((x + 1.45) / 2.9 * PI)) * smooth(1.8, 1.42, Math.abs(x)); };
    s.add(web((u, v) => { const x = lerp(-1.85, 1.85, u), z = lerp(1.9, -1.95, v); return [x, high(x, z) + .015, z]; }, (u, v) => { const x = lerp(-1.85, 1.85, u), z = lerp(1.9, -1.95, v), e = Math.min(u, 1 - u, v, 1 - v); return Math.min(.6 * pierced(x + 5, z + 5, .75, 74, { tall: 1.1, most: .68, share: 1 }) - .02, e * 5 - .5 * (.6 + noise(x * 2.2, z * 2.2, 75))); }, [26, 13, 6][lod], [26, 13, 7][lod], { width: 3.7, height: 5 }), 'silk', { tint: mottled(76, .8) });
    return s.shade({ reach: .9, dark: .34 });
  }),
  // A piece of wall laid of skulls, three niches in it as high as a man.
  silk_niches: levels(lod => {
    const s = new Shape(), rnd = rng(81), arc = (x, n) => Array.from({ length: n + 1 }, (_, k) => { const a = PI * k / n; return [x + .62 * Math.cos(a), 1.85 + .68 * Math.sin(a)]; }), n = [7, 5, 3][lod], shape = [[-2.75, 0]];
    for (const x of [-1.72, 0, 1.72]) shape.push([x - .62, 0], ...arc(x, n).reverse(), [x + .62, 0]);
    shape.push([2.75, 0]); const crest = [9, 6, 3][lod]; for (let k = 0; k <= crest; k++) { const x = lerp(2.75, -2.75, k / crest); shape.push([x, 3.75 + .34 * noise(x * 1.7, 3, 5) - .5 * smooth(1.6, 2.75, x)]); }
    const age = (x, y, z) => mix3(mul3([1, .96, .88], .82 + .3 * fbm(x, y, z, 82)), [.34, .31, .26], clamp(smooth(.8, 0, y) * .7 + .3 * fbm(x * 1.4, y * .5, z, 83)));
    s.add(extrude(shape, .84), 'skulls', { at: [0, 0, .13], tint: age }); s.add(box(5.4, 3.3, .3), 'skulls', { at: [0, 0, -.42], tint: (x, y, z, a, b, c) => mul3(age(x, y, z), c > .5 ? .5 : 1) });
    if (lod < 2) for (const x of [-1.72, 0, 1.72]) { const m = [12, 7][lod], pts = [[x - .68, 0, .56, .075]]; for (let k = 0; k <= m; k++) { const a = PI * (1 - k / m); pts.push([x + .68 * Math.cos(a), 1.85 + .74 * Math.sin(a), .57, .07 + .02 * noise(k * 1.9, x, 1)]); } pts.push([x + .68, 0, .56, .075]); s.add(tube(pts, [5, 3][lod]), 'bone', { tint: BONE }); }
    // web in the corners of the niches and down from the crest
    if (lod < 2) for (const [x, q, k] of [[-1.72, 1, 1], [0, -1, 2], [1.72, 1, 3]]) s.add(web((u, v) => [x + q * lerp(-.62, .62, u), lerp(.9, 2.5, v), .5 + .06 * Math.sin(u * 5)], (u, v) => Math.min(v * 1.5 - u * 1.7 - .1 + .25 * noise(u * 4, v * 4, k + 85), .5 * pierced(u * 1.2, v * 1.6, .4, k + 86) + .1, 1 - hyp((u - .5) * 2, Math.max(0, (lerp(.9, 2.5, v) - 1.85) / .68))), [10, 6][lod], [12, 6][lod], { width: 1.2, height: 1.6 }), 'silk', { tint: mottled(k + 87) });
    fringe(s, lod, { from: -2.5, to: 2.3, line: x => 3.6 + .3 * noise(x * 1.7, 3, 5) - .5 * smooth(1.6, 2.75, x), long: 1.5, n: 7, seed: 88, z: .6 });
    if (!lod) for (let k = 0; k < 7; k++) { const x = rnd.range(-2.6, 2.6); s.add(thread([x, rnd.range(2.6, 3.5), .57], [x + rnd.range(-.7, .7), 0, rnd.range(.85, 1.1)], .012, .008, { sag: .08, segs: 2 }), 'silk', { tint: PALE }); }
    return s.shade({ reach: 1.2, dark: .3 });
  }),
  // Where the burst ones were thrown: a bank that rises to the back, grown over, husks laid down its slope. Set shoulder to
  // shoulder they make one long bank, set behind one another a hill.
  husk_heap: levels(lod => {
    const s = new Shape(), rnd = rng(91), list = []; for (let k = 0; k < 26; k++) list.push([rnd.range(-3.8, 3.8), rnd.range(-2, 2.6), .26, .95, .42, rnd() * PI]);
    const bodies = lumps(list), H = (x, z) => (2.7 * smooth(3.3, -1.3, z) * smooth(-3.2, -1.9, z) * (1 - .32 * (x / 4.4) ** 2) + bodies(x, z)) * (1 + .13 * noise(x * .8, z * .8, 4)) * smooth(4.9, 3.6, Math.abs(x));
    const m = patch(H, { rx: 5.4, rz: 3.9, nu: [58, 30, 14][lod], nv: [13, 7, 4][lod], fingers: 17, holes: .3, seed: 92 });
    s.add(m, 'silk', { tint: (x, y, z) => mix3(mottled(93, .9)(x, y, z), DRIED, .55 * smooth(.5, 0, y)) });
    const slope = (x, z) => Math.atan((H(x, z - .7) - H(x, z + .7)) / 1.4);
    for (const [x, z, yaw, up, name, k] of [[-2.3, 1.3, .25, 0, 'cross', 1], [.4, 1.6, -.2, 0, 'bound', 2], [2.6, .9, -.35, .1, 'face', 3], [-.8, .1, .4, .08, 'cross', 4], [1.6, -.7, .1, .5, 'bound', 5], [-3, -.5, -.2, .2, 'face', 6]]) if (lod < 2 || k < 5) burst(s, name, { at: [x, H(x, z) - .02, z], rot: [-PI / 2 + slope(x, z) + up, yaw, .25 * noise(k * 3.1, 1, 1)], lod: lod ? 1 : 0, seed: 93 + k, wide: 1.2, count: lod === 2 ? [0, 26] : lod ? [0, 80] : [180] });
    return s.shade({ reach: 1, dark: .3, rays: 32 });
  }),
  // Something low under web, an arm of it still outside.
  silk_mound: levels(lod => {
    const s = new Shape(), high = lumps([[-.4, .1, 1.2, .8, .85], [.75, -.2, .85, .7, .62], [-.9, -.5, .7, .6, .6], [.2, .75, .3, .95, .5, .9], [1.2, .5, .28, .8, .42, -.6]]);
    s.add(patch((x, z) => high(x, z) * (1 + .12 * noise(x * 3, z * 3, 5)), { rx: 2.15, rz: 1.75, nu: [44, 22, 10][lod], nv: [9, 5, 3][lod], fingers: 11, holes: .35, seed: 101 }), 'silk', { tint: mottled(102, .9) });
    if (lod < 2) { const arm = [[.7, .2, .7, .05], [.98, .62, .95, .034], [1.06, .98, 1.02, .028], [1.05, 1.06, 1.05, .04]]; s.add(tube(arm, [5, 3][lod]), 'bone', { tint: BONE }); if (!lod) for (let k = 0; k < 4; k++) { const a = -.5 + k * .33; s.add(tube([[1.05, 1.06, 1.05, .013], [1.05 + Math.sin(a) * .09, 1.14, 1.09, .011], [1.05 + Math.sin(a) * .13, 1.17 - .03 * k, 1.16, .006]], 3), 'bone', { tint: BONE }); } }
    return s.shade({ reach: .8, dark: .34 });
  })
};

await build(parts);
