// The Hollow: the Dead Reef of Helion, and everything salt grew into. The filler of all open country, so the small ones are
// cheap; the great ones carry the horror, which lies in what looks almost like something else.
//
//   PLAIN_REALM=helion node scripts/helion/build/reef.mjs [name ...]
//
//   folds()   the labyrinth of a brain coral, grown on the shape itself: every point is drawn up by what is near it and
//             pushed down by what is a little farther off, until ridges and valleys of one width have found their places
//   dye()     gives a coarser level the colours of the finest one, baked shade and all, so nothing changes tone as one walks up
//   crust()   whatever lies below a wavering line near the ground becomes salt
import { Shape, S, box, lathe, tube, sheet, put, warp, normals, boxUV, thin, compact, carve, rng, noise, fbm, ridged, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const PI = Math.PI, TAU = PI * 2, hyp = Math.hypot;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hyp(...a) || 1; return a.map(v => v / l); };
const by = (l, ...v) => v[Math.min(l, v.length - 1)];           // a number for each level of detail

/* ---------------------------------------------------------------- tools of this workshop */
// carve() lays texture on as it goes, which splits its vertices; joined again they can be thinned and grown on.
function weld(m) {
  const at = new Map(), o = { p: [], n: [], uv: [], i: [], c: m.c ? [] : undefined };
  for (const v of m.i) { const k = Math.round(m.p[v * 3] * 1e4) + ',' + Math.round(m.p[v * 3 + 1] * 1e4) + ',' + Math.round(m.p[v * 3 + 2] * 1e4); let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); o.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(0, 0); if (m.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); } o.i.push(j); }
  const i = []; for (let t = 0; t < o.i.length; t += 3) { const [a, b, c] = o.i.slice(t, t + 3); if (a !== b && b !== c && c !== a) i.push(a, b, c); } o.i = i; return o;
}
// A field turned to a mesh, thinned to `count`, its edges sharper than `hard` degrees kept.
// With hard = 0 the few corners left keep the roundness of the fine shape (its own normals), as a sculptor's low relief does.
const solid = (f, min, max, cell, count, { hard = 0, error = .02, floor = true } = {}) => { const m = weld(carve(f, min, max, cell, 0, { floor })), t = count ? thin(m, count, error) : m; return boxUV(hard ? normals(t, hard) : t); };
// The labyrinth: for each vertex of a (welded, even) mesh a number -1 (valley) .. 1 (ridge). long: metres from ridge to ridge.
function folds(m, long, seed, rounds = 22) {
  const N = m.p.length / 3, s1 = long * .175, s2 = long * .28, R = s2 * 2.4, r = rng(seed), cells = new Map(), key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512, C = v => Math.floor(v / R);
  for (let v = 0; v < N; v++) { const k = key(C(m.p[v * 3]), C(m.p[v * 3 + 1]), C(m.p[v * 3 + 2])); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(v); }
  const near = [], w = [];
  for (let v = 0; v < N; v++) {
    const x = m.p[v * 3], y = m.p[v * 3 + 1], z = m.p[v * 3 + 2], ids = [], a = [], b = []; let sa = 0, sb = 0;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of cells.get(key(C(x) + i, C(y) + j, C(z) + k)) || []) {
      const d = (m.p[q * 3] - x) ** 2 + (m.p[q * 3 + 1] - y) ** 2 + (m.p[q * 3 + 2] - z) ** 2; if (d > R * R || m.n[q * 3] * m.n[v * 3] + m.n[q * 3 + 1] * m.n[v * 3 + 1] + m.n[q * 3 + 2] * m.n[v * 3 + 2] < .1) continue;
      const e = Math.exp(-d / (2 * s1 * s1)), f = Math.exp(-d / (2 * s2 * s2)); ids.push(q); a.push(e); b.push(f); sa += e; sb += f;
    }
    near.push(ids); w.push(a.map((e, k) => e / sa - b[k] / sb));
  }
  let u = Float32Array.from({ length: N }, () => r() * 2 - 1);
  for (let n = 0; n < rounds; n++) { const o = new Float32Array(N); for (let v = 0; v < N; v++) { let s = 0; const l = near[v], a = w[v]; for (let k = 0; k < l.length; k++) s += u[l[k]] * a[k]; o[v] = Math.tanh(s * 7); } u = o; }
  return u;
}
// A brain coral's skin on a field: ridges `deep` metres high; bare(x, y, z) 0..1 where nothing grows (a broken flank, a face).
// Returns a mesh whose own colour is pale on the ridges and dark in the valleys.
function brain(f, min, max, { cell, long, deep, count, seed, bare = () => 0, low = [.36, .3, .27], error = .035 }) {
  let m = weld(carve(f, min, max, cell, 0, { floor: true })); const u = folds(m, long, seed); m.c = [];
  for (let v = 0; v < u.length; v++) {
    const o = v * 3, b = bare(m.p[o], m.p[o + 1], m.p[o + 2], m.n[o], m.n[o + 1], m.n[o + 2]), h = smooth(-.95, .1, u[v]) * lerp(.86, 1, smooth(1, .6, u[v])), k = lerp(h, .55, b), foot = smooth(0, .25, m.p[o + 1]);
    for (let q = 0; q < 3; q++) m.p[o + q] += m.n[o + q] * (k - .6) * deep * foot; if (m.p[o + 1] < .02) m.p[o + 1] = 0;
    m.c.push(...mix3(low, [1.06, 1.04, 1], lerp(k, .9, b * .6)), 0);
  }
  return boxUV(thin(weld(normals(m, 180)), count, error));
}
// Adds a mesh so that what lies below a wavering line `high` metres up is salt, the rest its own surface; more(x, y, z):
// other places where salt has settled.
function crust(s, m, layer, tint, high = .3, seed = 5, saltTint = SALT, more = null) {
  const a = [], b = [];
  for (let t = 0; t < m.i.length; t += 3) { const q = m.i.slice(t, t + 3), c = [0, 1, 2].map(k => (m.p[q[0] * 3 + k] + m.p[q[1] * 3 + k] + m.p[q[2] * 3 + k]) / 3); (more && more(...c) || c[1] < high * (1 + .8 * noise(c[0] * 1.6 / Math.max(.6, high), 3, c[2] * 1.6 / Math.max(.6, high), seed)) ? a : b).push(...q); }
  if (b.length) s.add(compact({ ...m, i: b }), layer, { tint }); if (a.length) { const g = compact({ ...m, i: a }); if (g.c) g.c = g.c.map((v, k) => k % 4 === 3 ? v : lerp(v, 1, .7)); s.add(g, 'salt', { tint: saltTint }); } return s;
}
// Bakes the sky's shade, then what a sculptor does with a dirty rag: hollows darker, ridges paler. Whoever walks north sees
// everything here from its shaded side, where no sun draws the form, so the form has to be in the colour. cut: how strongly.
function bake(s, { cut = 1, ...o } = {}) {
  s.shade(o);
  const id = new Map(), P = [], near = [], all = []; for (const g of s.groups.values()) { const own = []; for (let v = 0; v < g.p.length / 3; v++) { const k = Math.round(g.p[v * 3] * 1e3) + ',' + Math.round(g.p[v * 3 + 1] * 1e3) + ',' + Math.round(g.p[v * 3 + 2] * 1e3); let j = id.get(k); if (j === undefined) { id.set(k, j = P.length); P.push(g.p.slice(v * 3, v * 3 + 3)); near.push(new Set()); all.push([0, 0, 0]); } own.push(j); for (let q = 0; q < 3; q++) all[j][q] += g.n[v * 3 + q]; } for (let t = 0; t < g.i.length; t += 3) for (let k = 0; k < 3; k++) { const a = own[g.i[t + k]], b = own[g.i[t + (k + 1) % 3]]; if (a !== b) { near[a].add(b); near[b].add(a); } } g.own = own; }
  let c = P.map((p, j) => { const n = unit(all[j]); let h = 0, L = 0; for (const q of near[j]) { const d = sub(P[q], p); h += dot(d, n); L += hyp(...d); } return L ? h / L : 0; }); c = c.map((v, j) => { let a = v * 2, w = 2; for (const q of near[j]) { a += c[q]; w++; } return a / w; });
  for (const g of s.groups.values()) { g.own.forEach((j, v) => { const k = clamp(1 - c[j] * 1.5 * cut, .5, 1.22); for (let q = 0; q < 3; q++) g.c[v * 4 + q] *= k; }); delete g.own; } return s;
}
// Colours a coarse level like the finest: each corner takes the mean of what lies near it on the fine one and looks its way.
function dye(low, high, reach = .3, { n = 5000, k = 1 } = {}) {
  const pts = [], T = [];
  for (const g of high.groups.values()) for (let t = 0; t < g.i.length; t += 3) { const [a, b, c] = [0, 1, 2].map(j => g.p.slice(g.i[t + j] * 3, g.i[t + j] * 3 + 3)), ar = hyp(...cross(sub(b, a), sub(c, a))); T.push([g, t, ar]); }
  const all = T.reduce((a, t) => a + t[2], 0); let run = 0, j = 0, seen = 0;
  for (const [g, t, ar] of T) { run += ar; const lim = run / all * n; for (; j < lim; j++) { let u = (j * .7548777) % 1, v = (j * .5698403) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = [1 - u - v, u, v], at = (arr, wide, o) => w.reduce((s, q, e) => s + arr[g.i[t + e] * wide + o] * q, 0); pts.push([at(g.p, 3, 0), at(g.p, 3, 1), at(g.p, 3, 2), at(g.n, 3, 0), at(g.n, 3, 1), at(g.n, 3, 2), at(g.c, 4, 0), at(g.c, 4, 1), at(g.c, 4, 2)]); seen++; } }
  for (const g of low.groups.values()) for (let v = 0; v < g.p.length / 3; v++) {
    const o = v * 3; let s = [0, 0, 0], w = 0, r = reach;
    for (let go = 0; go < 4 && w < .5; go++, r *= 1.8) { s = [0, 0, 0]; w = 0; for (const q of pts) { const d = (q[0] - g.p[o]) ** 2 + (q[1] - g.p[o + 1]) ** 2 + (q[2] - g.p[o + 2]) ** 2; if (d > r * r * 4) continue; const f = q[3] * g.n[o] + q[4] * g.n[o + 1] + q[5] * g.n[o + 2]; if (f < 0) continue; const e = Math.exp(-d / (r * r)) * (.15 + f); s[0] += q[6] * e; s[1] += q[7] * e; s[2] += q[8] * e; w += e; } }
    if (w > 0) for (let e = 0; e < 3; e++) g.c[v * 4 + e] = s[e] / w * k;
  }
  return low;
}
// A coarse level by thinning, dyed afterwards.
const coarse = (m, layer, count, high, reach, { error = .06, hard = 0 } = {}) => { const s = new Shape(), t = thin(weld(m), count, error); s.add(boxUV(hard ? normals(t, hard) : t), layer); return dye(s, high, reach); };

// A tube that ends in a blunt tip instead of a lid: branches, horns, spines.
function horn(pts, seg, blunt = .8) {
  const m = tube(pts, seg, { cap: false }), n = pts.length, a = pts[n - 2], b = pts[n - 1], d = unit(sub(b, a)), v = m.p.length / 3, o = (n - 1) * (seg + 1);
  m.p.push(b[0] + d[0] * b[3] * blunt, b[1] + d[1] * b[3] * blunt, b[2] + d[2] * b[3] * blunt); m.n.push(...d); m.uv.push(m.uv[o * 2], m.uv[o * 2 + 1] + b[3]);
  for (let k = 0; k < seg; k++) m.i.push(o + k, o + k + 1, v); return m;
}
// A needle: three sides from a base to a point; through m, with radius rm there, when it has a knee.
function needle(a, b, r, m = null, rm = 0) {
  const o = tube(m ? [[...a, r], [...m, rm]] : [[...a, r], [...b, r * .02]], 3, { cap: false }); if (!m) { o.i = [0, 1, 4, 1, 2, 5, 2, 3, 6]; return o; }
  const d = unit(sub(b, m)), v = o.p.length / 3; o.p.push(...b); o.n.push(...d); o.uv.push(o.uv[8], o.uv[9] + hyp(...sub(b, m))); for (let k = 0; k < 3; k++) o.i.push(4 + k, 5 + k, v); return o;
}
// One leaf of three corners, seen from both sides.
const tri2 = (a, b, c) => { const n = unit(cross(sub(b, a), sub(c, a))), m = n.map(v => -v); return { p: [...a, ...b, ...c, ...a, ...c, ...b], n: [...n, ...n, ...n, ...m, ...m, ...m], uv: [0, 0, 0, .05, .1, 0, 0, 0, .1, 0, 0, .05], i: [0, 1, 2, 3, 4, 5] }; };
// What has run down and lies about a foot: a low irregular heap, its rim just under the ground.
const spill = (R, h, seg, seed) => { const T = seg > 8 ? [[1, -.02], [.82, .2], [.55, .62], [.25, .95], [0, 1]] : [[1, -.02], [.6, .55], [0, 1]]; return boxUV(warp(weld(lathe(T.map(([r, y]) => [r * R, y * h]), seg)), (x, y, z) => { const a = Math.atan2(x, z), k = 1 + .1 * Math.sin(a * 3 + seed) + .2 * noise(Math.sin(a) * 2, seed, Math.cos(a) * 2, seed); return [x * k, y > 0 ? y * (1 + .5 * noise(x * 2 / R, seed, z * 2 / R, 3)) : y, z * k]; }, 80)); };

/* ---------------------------------------------------------------- colours */
const SALT = (x, y, z, nx, ny) => { const k = noise(x * 2.3, y * 2.3, z * 2.3, 41); return mix3([1.16, 1.13, 1.08], [.94, .88, .82], smooth(-.1, .6, k) * .6 + smooth(.1, -.6, ny) * .4); };
const PALE = [1.06, 1.01, .94], ROSE = [1.02, .87, .83], ASH = [.8, .76, .73], CORAL = 1.32;      // (the coral surface is full of small dark cups: lifted to bone white)
// Shells and whale bone: the plain's bone, its yellow washed out.
const boneTint = (seed, size = 1.2, k = 1) => (x, y, z, nx, ny) => { const a = fbm(x / size, y / size, z / size, seed, 3); return mul3(mix3(mix3([1.22, 1.26, 1.4], [1.14, 1.06, 1.14], smooth(-.1, .5, a)), [.84, .85, .92], smooth(.05, .5, fbm(x / size * 1.5 + 5, y / size * 1.5, z / size * 1.5, seed + 2, 3)) * .8), k * lerp(.84, 1.08, smooth(-.6, .8, ny))); };
// Dead coral: bone white on the crowns, pale rose and grey in slow patches, grey-brown where rain never washed it.
const coralTint = (seed, size = .8, k = 1) => (x, y, z, nx, ny) => { const a = fbm(x / size, y / size, z / size, seed, 3); let c = mix3(PALE, ROSE, smooth(-.1, .45, a) * .85); c = mix3(c, ASH, smooth(.1, .5, fbm(x / size * 1.7 + 9, y / size * 1.7, z / size * 1.7, seed + 3, 3)) * .8); return mul3(c, k * CORAL * lerp(.86, 1.08, smooth(-.6, .8, ny))); };

const parts = {};

// An open pipe: an outer wall, a lip that catches light, and dark within. flare: how much wider its mouth is.
function pipe(s, l, { x, z, h, r, lean = 0, dir = 0, flare = 1.15, seg = 8, seed = 1, tint, ridge = 0, layer = 'coral', bent = .4, deep = 1.3 }) {
  const n = by(l, seg, Math.max(5, seg - 3), 4), prof = by(l, [[r * .72, -.05], [r * .84, h * .3], [r, h * .68], [r * flare, h - r * .2], [r * flare * .9, h], [r * flare * .6, h - r * .16], [r * .56, h - r * .7], [r * .6, h - r * deep], [0, h - r * deep]], [[r * .74, -.05], [r, h * .65], [r * flare, h], [r * flare * .6, h - r * .12], [r * .55, h - r], [0, h - r]], [[r * .8, 0], [r * flare, h], [0, h - r * .4]]);
  // its own colour, row by row: paler to the lip, black down the throat
  const lip = by(l, 4, 2, 1), raw = lathe(prof, n), dim = prof.map((q, k) => k <= lip ? lerp(.8, 1.12, smooth(.1, .95, q[1] / h)) : l > 1 ? .2 : [.62, .3, .09, .06][k - lip - 1]); raw.c = [];
  for (let k = 0; k < prof.length - 1; k++) for (let q = 0; q <= n; q++) for (const d of [dim[k], dim[k + 1]]) raw.c.push(d, d, d, 0);
  let m = weld(raw); m = warp(m, (px, py, pz) => { const a = Math.atan2(px, pz), k = 1 + (ridge && l < 2 ? ridge * Math.cos(a * Math.round(n / 4)) : 0) + .1 * noise(px * 3 + seed, py * 2.2, pz * 3, seed), t = py / h, o = lean * h * Math.pow(Math.max(0, t), 1 + bent); return [px * k + Math.sin(dir) * o, py + (py > h * .8 ? .12 * r * Math.sin(a * 2 + seed) + .16 * r * noise(px * 5, seed, pz * 5, 4) : 0), pz * k + Math.cos(dir) * o]; }, 75);
  s.add(boxUV(m), layer, { at: [x, 0, z], tint });
}

/* ================================================================ brain corals */
{
  // An old head has died back in places and been gnawed there: a scoop out of the flank with the rings of its years.
  const scoop = (c, r) => (x, y, z) => smooth(r * 1.12, r * .88, hyp(x - c[0], y - c[1], z - c[2]));
  const years = (t, c, r, o) => { const k = scoop(c, r); return (x, y, z, nx, ny, nz) => { const a = t(x, y, z, nx, ny, nz), q = k(x, y, z); return q ? mix3(a, mul3([.92, .82, .74], .8 + .25 * Math.sin(hyp(x - o[0], y - o[1], z - o[2]) * 34)), q) : a; }; };
  // three levels of one head
  const head = (m, tint, high, counts, reach, more) => { const s = new Shape(); crust(s, m, 'coral', tint, high, 5, SALT, more); bake(s, { reach: .9, dark: .3, cut: .8 }); return [s, coarse(m, 'coral', counts[0], s, reach), coarse(m, 'coral', counts[1], s, reach * 3.4, { error: .3 })]; };
  parts.coral_head = () => {
    const bite = [1.3, .85, .8], f = S.rough(S.carve(.1, S.blend(.3, S.ellipsoid([1.08, 1.08, 1.05], [.02, .95, -.02]), S.ellipsoid([.62, .55, .6], [-.52, 1.1, .3]), S.ellipsoid([.55, .4, .6], [.45, 1.3, -.4]), S.ellipsoid([1.1, .42, 1.08], [0, .1, 0])), S.sphere(.62, bite)), .09, .8, 11);
    return head(brain(f, [-1.4, -.1, -1.4], [1.4, 2.3, 1.4], { cell: .045, long: .36, deep: .13, count: 2500, seed: 4, bare: scoop(bite, .66) }), years(coralTint(3, .9), bite, .7, [.2, .5, 0]), .2, [620, 70], .09);
  };
  // The small one, for hundreds: a knee-high knob, a labyrinth of few folds.
  parts.coral_knob = () => {
    const f = S.rough(S.blend(.2, S.ellipsoid([.56, .52, .52], [0, .3, 0]), S.ellipsoid([.34, .3, .32], [.3, .2, .22]), S.ellipsoid([.6, .2, .58], [0, .04, 0])), .05, .4, 21);
    const m = brain(f, [-.9, -.06, -.9], [.9, 1, .9], { cell: .03, long: .32, deep: .1, count: 296, seed: 9, error: .2 }), s = new Shape(); crust(s, m, 'coral', coralTint(23, .5), .08); s.shade({ reach: .5, dark: .34 });
    return [s, coarse(m, 'coral', 90, s, .08, { error: .3 }), coarse(m, 'coral', 26, s, .3, { error: .5 })];
  };
  // Someone lay down here while the coral still grew. It is only a likeness; one sees it from one side, in one light.
  parts.coral_head_face = () => {
    const at = f => S.move(f, [0, 1.02, .62], 0, -.28, .1);       // the face's own space: looks along +z, y up its brow; a little tipped back
    const L = S.limb, face = at(S.blend(.07, S.ellipsoid([.5, .68, .34], [0, 0, .12]), L([-.3, .24, .34], [-.06, .2, .45], .075, .07), L([.3, .24, .34], [.06, .2, .45], .075, .07), L([0, .2, .42], [0, -.08, .54], .05, .085), S.ellipsoid([.16, .12, .12], [-.28, -.08, .33]), S.ellipsoid([.16, .12, .12], [.28, -.08, .33]), L([-.13, -.255, .42], [.13, -.255, .42], .042), L([-.1, -.345, .4], [.1, -.345, .4], .05), S.sphere(.14, [0, -.5, .3])));
    const holes = [at(S.ellipsoid([.15, .075, .12], [-.19, .115, .46])), at(S.ellipsoid([.15, .075, .12], [.19, .115, .46])), at(S.ellipsoid([.13, .028, .16], [0, -.3, .46]))], lids = at(S.union(S.sphere(.105, [-.19, .1, .33]), S.sphere(.105, [.19, .1, .33])));
    const f = S.blend(.02, S.carve(.05, S.blend(.13, S.rough(S.blend(.3, S.ellipsoid([1.12, 1.12, .95], [0, .95, -.1]), S.ellipsoid([.6, .5, .5], [-.55, 1.45, .0]), S.ellipsoid([1.15, .4, 1.05], [0, .1, 0])), .07, .8, 31), face), ...holes), lids);
    const on = (x, y, z) => smooth(.98, .7, hyp(x / .62, (y - 1.02 - (z - .9) * .28) / .82)) * smooth(.45, .7, z);
    return head(brain(f, [-1.5, -.1, -1.4], [1.5, 2.3, 1.7], { cell: .042, long: .33, deep: .13, count: 3000, seed: 14, bare: (x, y, z) => on(x, y, z) * .8, error: .03 }), coralTint(33, .9), .2, [800, 80], .08, (x, y, z) => on(x, y, z) > .72 + .5 * noise(x * 4, y * 4, z * 4, 9));      // (salt has settled on it: smooth where the rest is pitted)
  };
  // Five metres across and hollowed under its rim by the tide that is gone: toward +z one can stand beneath it.
  parts.coral_head_big = () => {
    const c = [.1, -.85], under = (x, z) => { const q = hyp(x - c[0], z - c[1]), a = Math.atan2(x - c[0], z - c[1]); return 2.32 * smooth(1.05, 1.75, q + .12 * Math.sin(a * 7 + 1) + .1 * Math.sin(a * 3)) - .18 * smooth(1.9, 3, q) + .1 * noise(x * 1.3, 2, z * 1.3, 8); };
    const dome = S.rough(S.blend(.5, S.ellipsoid([2.4, 1.75, 2.3], [0, 2.05, .05]), S.ellipsoid([1.3, .9, 1.2], [-1.0, 2.9, -.5]), S.ellipsoid([1.2, .8, 1.3], [1.05, 2.6, .55]), S.ellipsoid([1.9, .8, 1.5], [0, .3, -.75])), .16, 1.5, 51), foot = S.ellipsoid([1.75, .5, 1.5], [.1, .05, -.85]);
    const f = S.blend(.25, (x, y, z) => { const a = dome(x, y, z), b = (under(x, z) - y) * .5, k = .16, h = clamp(.5 - .5 * (b - a) / k); return a > 1 ? a : lerp(b, a, h) + k * h * (1 - h); }, foot);
    const m = brain(f, [-2.9, -.1, -2.9], [2.9, 4.2, 2.9], { cell: .078, long: .56, deep: .22, count: 4600, seed: 24, bare: (x, y, z, nx, ny) => smooth(-.05, -.45, ny) * smooth(.4, .8, y), error: .02 });
    const base = coralTint(53, 1.8), s = new Shape();
    crust(s, m, 'coral', (x, y, z, nx, ny, nz) => { const k = smooth(-.1, -.5, ny), q = hyp(x - c[0], z - c[1]); return mix3(base(x, y, z, nx, ny, nz), mul3([.86, .74, .67], .82 + .2 * Math.sin(q * 15 + noise(x, 1, z, 4) * 2)), k); }, .4);
    // salt that dripped from the rim and stayed
    const r = rng(6); for (let k = 0; k < 26; k++) { const a = (r() - .5) * 3.6, q = 2.05 + r() * .95, x = c[0] + Math.sin(a) * q, z = c[1] + Math.cos(a) * q, L = .12 + r() * r() * .5; if (dome(x, 2.25, z) > -.22) continue; s.add(needle([x, under(x, z) + .1, z], [x + r() * .03, under(x, z) - L, z + .04], .05), 'salt', { tint: [1.15, 1.12, 1.06] }); }
    bake(s, { reach: 2.2, dark: .24, cut: .8 });
    return [s, coarse(m, 'coral', 1250, s, .14, { error: .05 }), coarse(m, 'coral', 130, s, .5, { error: .3 })];
  };
}

/* ================================================================ table and staghorn */
{
  const TAUS = n => Array.from({ length: n + 1 }, (_, k) => k / n * TAU);
  // One plate: its outline runs out in lobes and is broken in one place; above it bristles, below it runs in ribs from the stem.
  function plate(s, l, { at, R, seed, gap, lift = .28, thick = .1, spikes, tint }) {
    const seg = by(l, 44, 20, 9), rings = by(l, [.0, .16, .4, .64, .84, .96], [0, .3, .7, .96], [0, .96]), out = a => R * (1 + .11 * Math.sin(a * 3 + seed) + .07 * Math.sin(a * 5 + seed * 2.3) + .06 * noise(Math.sin(a) * 3, seed, Math.cos(a) * 3, 9)) * (1 - .34 * smooth(.42, .1, Math.abs(((a - gap + PI * 5) % TAU) - PI)));
    const top = (t, a) => { const q = t * out(a); return [at[0] + Math.sin(a) * q, at[1] + lift * t * t + .05 * noise(Math.sin(a) * q * 1.4, seed, Math.cos(a) * q * 1.4, 3) * (l ? 1 : 1.6), at[2] + Math.cos(a) * q]; };
    const low = (t, a, k) => { const p = top(t, a), rib = l ? 0 : (k % 2 ? .035 : -.03) * smooth(.1, .4, t); return [p[0], p[1] - lerp(.34, thick * .5, Math.pow(t, .55)) + rib, p[2]]; };
    const m = { p: [], n: [], uv: [], i: [] }, V = (p, n) => { m.p.push(...p); m.n.push(...n); m.uv.push(0, 0); return m.p.length / 3 - 1; }, A = TAUS(seg);
    for (const [fn, sg] of [[top, 1], [low, -1]]) {
      const id = rings.map(t => A.map((a, k) => V(fn(t, a, k % seg), [0, sg, 0])));
      for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < seg; k++) { const [a, b, c, d] = [id[j][k], id[j][k + 1], id[j + 1][k + 1], id[j + 1][k]]; for (const t of [j ? [a, d, c] : null, [a, c, b]]) if (t) m.i.push(...(sg > 0 ? (j ? t : [id[0][k], id[1][k], id[1][k + 1]]) : (j ? t.slice().reverse() : [id[0][k], id[1][k + 1], id[1][k]]))); }
      m[sg > 0 ? 'T' : 'B'] = id[rings.length - 1];
    }
    for (let k = 0; k < seg; k++) { const a = m.T[k], b = m.T[k + 1], c = m.B[k + 1], d = m.B[k], q = [a, d, c, a, c, b].map(v => V(m.p.slice(v * 3, v * 3 + 3), [0, 0, 0])); m.i.push(...q); }
    const { p, n, uv, i } = m; s.add(boxUV(normals(weld({ p, n, uv, i }), 75)), 'coral', { tint });
    // the bristle: short branchlets standing on it, fingers reaching past its edge
    const r = rng(seed * 7 + 1), c = tint;
    for (let k = 0; k < by(l, spikes, Math.round(spikes * .22), 0); k++) {
      const edge = k % 5 < 2, t = edge ? .9 + r() * .06 : Math.sqrt(r()) * .9, a = r() * TAU, q = top(t, a), L = (edge ? .1 + r() * .13 : .06 + r() * .09) * by(l, 1, 1.5), w = (.042 + r() * .022) * by(l, 1, 1.9), g = edge ? .9 : .25 * t, up = edge ? .5 : 1;
      s.add(needle([q[0], q[1] - .05, q[2]], [q[0] + (Math.sin(a) * g + (r() - .5) * .4) * L, q[1] + up * L, q[2] + (Math.cos(a) * g + (r() - .5) * .4) * L], w * 1.15), 'coral', { tint: (x, y, z, nx, ny, nz) => mul3(c(x, y, z, nx, ny, nz), lerp(.92, 1.16, smooth(0, .12, y - q[1]))) });
    }
  }
  // Four metres of plate on a stem as thick as a man, a second plate over it: one walks under.
  parts.coral_table = () => {
    const tint = coralTint(63, 1.2), make = l => {
      const s = new Shape(), under = (x, y, z, nx, ny, nz) => { const c = tint(x, y, z, nx, ny, nz); return ny < -.2 ? mul3(mix3(c, [.8, .68, .62], .6), .86) : c; };
      plate(s, l, { at: [0, 2.32, 0], R: 1.93, seed: 3, gap: 2.2, lift: .26, thick: .11, spikes: 190, tint: under });
      plate(s, l, { at: [-.42, 2.86, -.3], R: .92, seed: 8, gap: 5, lift: .16, thick: .09, spikes: 60, tint: under });
      const stem = lathe([[.62, 0], [.44, .22], [.3, .7], [.26, 1.25], [.34, 1.75], [.62, 2.12], [1.0, 2.3]], by(l, 14, 8, 5), { hard: 70 });
      s.add(warp(stem, (x, y, z) => { const a = Math.atan2(x, z), k = l > 1 ? 1 : 1 + .16 * Math.sin(a * 5 + y * 1.6) + .12 * noise(x * 3, y * 1.4, z * 3, 6); return [x * k + .1 * Math.sin(y * 1.5), y, z * k - .06 * y * (1.9 - y) * .5]; }, 80), 'coral', { tint: (x, y, z, nx, ny, nz) => mul3(tint(x, y, z, nx, ny, nz), lerp(.95, .8, smooth(1, 2.2, y))) });
      s.add(lathe([[.3, 2.4], [.24, 2.6], [.3, 2.74], [.5, 2.86]], by(l, 8, 6, 4)), 'coral', { at: [-.42, 0, -.3], tint: mul3(PALE, .9) });
      if (l < 2) s.add(spill(1.0, .3, by(l, 15, 8), 4), 'salt', { tint: SALT });
      return s;
    }, s = make(0).shade({ reach: 1.6, dark: .3 });
    return [s, dye(make(1), s, .15), dye(make(2), s, .4)];
  };

  // Staghorn. A branch goes on, forks at a wide angle, bends up toward the light it had; pale blunt tips.
  function stag(seed, { stems, tall, wide, R }) {
    const r = rng(seed), out = [];
    const go = (p, d, len, rad, depth) => {
      const pts = [[...p, rad]], n = depth ? 2 : 3; let q = p.slice(), e = d.slice();
      for (let k = 1; k <= n; k++) { e = unit([e[0] + (r() - .5) * .45, e[1] + .2 + (r() - .5) * .3, e[2] + (r() - .5) * .45]); q = [0, 1, 2].map(j => q[j] + e[j] * len / n); pts.push([...q, rad * lerp(1, .62, k / n)]); }
      if (q[1] > tall || hyp(q[0], q[2]) > wide) { out.push({ pts, depth, tip: true }); return; }
      const more = depth < 3 && rad > .02; out.push({ pts, depth, tip: !more }); if (!more) return;
      const a = r() * TAU, kids = r() < .35 ? 3 : 2, side = unit(cross(e, [0, .3, 1])), up = cross(e, side);
      for (let k = 0; k < kids; k++) { const t = a + k * TAU / kids, o = [0, 1, 2].map(j => side[j] * Math.cos(t) + up[j] * Math.sin(t)), s = .75 + r() * .35; go(q, unit([0, 1, 2].map(j => e[j] + o[j] * s)), len * (.62 + r() * .3), rad * .74, depth + 1); }
    };
    for (let k = 0; k < stems; k++) { const a = k * 2.4 + r() * .6, q = Math.sqrt((k + .4) / stems) * wide * .42, t = .2 + q / wide * 1.7; go([Math.sin(a) * q, -.02, Math.cos(a) * q], unit([Math.sin(a) * t, 1, Math.cos(a) * t]), tall * (.42 + r() * .16), R * (.8 + r() * .4), 0); }
    return out;
  }
  const antler = (B, l, { tint, tall, reach = 1.9 }) => {
    const s = new Shape();
    for (const b of B) {
      if (l === 1 && b.depth > 2 || l === 2 && b.depth > 1) continue;
      if (l > 1 && b.depth) { const a = b.pts[0], e = b.pts[b.pts.length - 1], q = [0, 1, 2].map(j => a[j] + (e[j] - a[j]) * reach); s.add(needle(a, q, a[3] * 2.2), 'coral', { tint }); continue; }      // far off one long thorn stands for all that grew on it
      const fat = by(l, 1, 1.35, 1.9), pts = (l ? [b.pts[0], b.pts[b.pts.length - 1]] : b.pts).map(p => [p[0], p[1], p[2], p[3] * fat]); if (b.tip || l && b.depth === by(l, 3, 2, 1)) { const e = pts[pts.length - 1]; e[3] *= .72; }
      s.add((b.tip ? horn : (q, n) => tube(q, n, { cap: false }))(pts, by(l, b.depth < 1 ? 5 : b.depth < 2 ? 4 : 3, 3)), 'coral', { tint: (x, y, z, nx, ny, nz) => mul3(mix3([.62, .54, .5], tint(x, y, z, nx, ny, nz), smooth(.05, .5, y / tall)), b.tip && y > pts[pts.length - 1][1] - .05 ? 1.18 : 1) });
    }
    return s;
  };
  parts.coral_stag = () => {
    const B = stag(7, { stems: 11, tall: 1.6, wide: 1.1, R: .095 }), o = { tint: coralTint(73, .8), tall: 1.9 };
    const make = l => { const s = antler(B, l, o); s.add(spill(.95, .3, by(l, 14, 7, 5), 2), 'salt', { tint: mul3([1.05, 1, .95], .9) }); return s; }, s = make(0).shade({ reach: .8, dark: .3 });
    return [s, dye(make(1), s, .12), dye(make(2), s, .3)];
  };
  parts.coral_sprig = () => {
    const B = stag(12, { stems: 7, tall: .66, wide: .44, R: .036 }).filter(b => b.depth < 2).map(b => ({ ...b, tip: b.depth === 1 })), o = { tint: coralTint(83, .4), tall: .7 }, s = antler(B.map(b => ({ ...b, pts: [b.pts[0], b.pts[b.pts.length - 1]] })), 0, o).shade({ reach: .4, dark: .36 });
    return [s, dye(antler(B, 1, o), s, .06), dye(antler(B, 2, { ...o, reach: 1.1 }), s, .15)];
  };
}

/* ================================================================ fans, tubes, sponges, clams */
{
  // A gorgonian: three metres of lace, thin as a net. Rings of knots about the foot; every knot hangs from the nearest one
  // below it, so the strands fork as they run out, and neighbours are tied across. A strand is as thick as what it carries.
  function lace(seed, { step, tall, half, tear }) {
    const r = rng(seed), rings = [[{ a: 0, q: 0, p: [0, .3], w: 0, up: null }]], N = Math.ceil(tall / step), out = a => tall * (.66 + .34 * Math.cos(a * 1.05)) * (1 + .07 * Math.sin(a * 7 + seed) + .05 * Math.sin(a * 13));
    const links = [];
    for (let i = 1; i <= N; i++) {
      const q = i * step, n = Math.max(2, Math.round(2 * half * Math.pow(i / N, .72) * q / step / .92 + 1)), ring = [];
      for (let k = 0; k < n; k++) {
        const wide = half * smooth(-.6, 3.2, i), a = lerp(-wide, wide, n < 2 ? .5 : (k + (i % 2 ? .5 : 0) * .6 + .2) / n) + (r() - .5) * .62 * step / q, d = q + (r() - .5) * .5 * step; if (d > out(a) || tear.some(([ta, tq, tr]) => hyp((a - ta) * q, q - tq) < tr * (.8 + .4 * r()))) continue;
        const p = [Math.sin(a) * d, .3 * (i > 0 ? 1 : 0) + Math.cos(a) * d * .93]; let up = null, best = 1e9; for (const o of rings[i - 1]) { const e = hyp(o.p[0] - p[0], o.p[1] - p[1]); if (e < best) { best = e; up = o; } } if (!up || best > step * 2.1) continue;
        ring.push({ a, q: d, p, w: 0, up, i });
      }
      for (let k = 1; k < ring.length; k++) if (hyp(ring[k].p[0] - ring[k - 1].p[0], ring[k].p[1] - ring[k - 1].p[1]) < step * 1.7 && r() < .74) links.push([ring[k - 1], ring[k]]);
      rings.push(ring);
    }
    for (let i = rings.length - 1; i > 0; i--) for (const n of rings[i]) { n.w += 1; n.up.w += n.w; }
    return { rings, links, out };
  }
  // It stood across the current: a shallow bowl with a slow wave through it.
  const bowl = (x, y) => .16 * x * x - .1 + .12 * Math.sin(x * 1.7 + y * 1.1) * smooth(.3, 2, y);
  parts.coral_fan = () => {
    const tear = [[-.5, 1.9, .3], [.62, 2.35, .28], [.2, 1.35, .12]], L = lace(5, { step: .135, tall: 2.75, half: 1.0, tear }), M = lace(5, { step: .27, tall: 2.75, half: 1.0, tear }), tint = coralTint(93, .9), P = p => [p[0], p[1], bowl(p[0], p[1])], thick = n => clamp(.0085 * Math.pow(n.w, .42), .0105, .075);
    const color = (x, y, z, nx, ny, nz) => mul3(mix3([.72, .62, .58], tint(x, y, z, nx, ny, nz), smooth(.1, 1.2, y)), 1.04);
    // A strand is a flat ribbon in the plane of the fan, seen from both sides; only the stem and its first forks are round.
    const strand = (a, b, wa, wb) => { const d = unit(sub(b, a)), q = [-d[1], d[0], 0], e = [0, 1, 2].map(j => d[j] * wb * .7), n = unit([-(b[2] - a[2]) * d[0] * 3 - q[0] * .0, .12, 1]), P = [[a, -wa], [a, wa], [b, wb], [b, -wb]].map(([p, w], k) => [0, 1, 2].map(j => p[j] + q[j] * w + (k > 1 ? e[j] : -e[j]))), m = { p: [], n: [], uv: [], i: [0, 3, 2, 0, 2, 1, 4, 6, 7, 4, 5, 6] }; for (const g of [1, -1]) for (const v of P) { m.p.push(...v); m.n.push(...n.map(t => t * g)); m.uv.push(v[0], v[1]); } return m; };
    const net = l => {
      const s = new Shape(), N = l ? M : L, k = l ? 1.9 : 1, wide = n => k * clamp(.017 * Math.pow(n.w, .3), .019, .07);
      for (const g of N.rings) for (const n of g) if (n.up) { const a = P(n.up.p), b = P(n.p); if (!l && n.w > 22) s.add(tube([[...a, thick(n.up.w > n.w * 3 ? n : n.up)], [...b, thick(n)]], 5, { cap: false }), 'coral', { tint: color }); else s.add(strand(a, b, wide(n.up.w > n.w * 3 ? n : n.up), wide(n)), 'coral', { tint: color }); }
      for (const [a, b] of N.links) s.add(strand(P(a.p), P(b.p), .017 * k, .017 * k), 'coral', { tint: color });
      s.add(tube([[.03, -.02, bowl(0, 0), .13], [-.01, .14, bowl(0, 0), .085], [0, .31, bowl(0, .3), .072]], by(l, 6, 4), { cap: false }), 'coral', { tint: color }); s.add(spill(.5, .2, by(l, 9, 6), 3), 'salt', { tint: SALT }); return s;
    };
    // Farther off the net is a skin: the same outline, its holes bitten out of it.
    const skin = (na, nq, bite) => {
      const m = { p: [], n: [], uv: [], i: [] }, A = .98, at = (u, v) => { const a = lerp(-A, A, u), q = lerp(.12, L.out(a) * (1 + (bite ? .05 * ((u * na | 0) % 2 ? -1 : 1) : 0)), v), k = v < .3 ? lerp(.35, 1, v / .3) : 1; const x = Math.sin(a * k) * q, y = .3 + Math.cos(a * k) * q * .93; return [x, y, bowl(x, y)]; };
      for (let j = 0; j <= nq; j++) for (let i = 0; i <= na; i++) { m.p.push(...at(i / na, j / nq)); m.n.push(0, 0, 1); m.uv.push(0, 0); }
      for (let j = 0; j < nq; j++) for (let i = 0; i < na; i++) { const u = (i + .5) / na, v = (j + .5) / nq, a = lerp(-A, A, u), q = lerp(.12, L.out(a), v); if (bite && [[-.5, 1.9, .3], [.62, 2.35, .26]].some(([ta, tq, tr]) => hyp((a - ta) * q, q - tq) < tr)) continue; const b = j * (na + 1) + i; m.i.push(b, b + 1, b + na + 2, b, b + na + 2, b + na + 1); }
      const f = normals(compact(m), 180), k = f.p.length / 3, t = f.i.length; f.p.push(...f.p); f.uv.push(...f.uv); f.n.push(...f.n.map(v => -v)); for (let q = 0; q < t; q += 3) f.i.push(f.i[q] + k, f.i[q + 2] + k, f.i[q + 1] + k);
      const s = new Shape(); s.add(boxUV(f), 'coral', { tint: (x, y, z) => mul3(color(x, y, z, 0, 0, 1), bite ? .72 : .68) }); s.add(tube([[0, 0, bowl(0, 0), .09], [0, .5, bowl(0, .5), .06]], 4, { cap: false }), 'coral', { tint: mul3(ROSE, .8) }); if (bite) s.add(spill(.5, .2, 6, 3), 'salt', { tint: SALT }); return s;
    };
    return [net(0), net(1), skin(9, 4, false)];
  };

  parts.coral_tubes = () => {
    const r = rng(31), list = [], tint = coralTint(103, 1.1);
    for (let k = 0; k < 15; k++) { const a = k * 2.4 + r() * .4, q = .17 + .235 * Math.sqrt(k) * 1.0, x = Math.sin(a) * q, z = Math.cos(a) * q * .85; list.push({ x, z, h: [3.45, 2.95, 3.2, 2.5, 2.7, 1.9, 2.25, 1.5, 2.4, 1.1, 1.75, .8, 1.3, .6, .95][k], r: .15 + r() * .07, lean: .03 + q * .16 * (.6 + r()), dir: a, seed: k + 1, flare: 1.1 + r() * .25, seg: k < 9 ? 9 : 7, tint }); }
    const make = l => { const s = new Shape(); list.forEach((o, k) => { if (l > 1 && k > 10 && k % 2) return; pipe(s, l, l > 1 ? { ...o, r: o.r * 1.12 } : o); }); s.add(spill(1.15, .34, by(l, 15, 8, 6), 6), 'salt', { tint: SALT }); return s; }, s = make(0).shade({ reach: .9, dark: .26 });
    return [s, dye(make(1), s, .1), dye(make(2), s, .25)];
  };
  // Barrel sponges: ribbed like fluted columns, a pit in each. Three of a family.
  parts.sponge_barrels = () => {
    const tint0 = coralTint(113, .7), tint = (...a) => mul3([tint0(...a)[0] * .98, tint0(...a)[1] * .93, tint0(...a)[2] * .9], .96), list = [{ x: -.35, z: -.15, h: 1.55, r: .62, lean: .06, dir: 4, seed: 3 }, { x: .72, z: .25, h: 1.0, r: .46, lean: .12, dir: 1.3, seed: 5 }, { x: .05, z: .82, h: .58, r: .33, lean: .15, dir: .2, seed: 8 }].map(o => ({ ...o, flare: .94, seg: 28, ridge: .07, tint, bent: .2, deep: 1.6 }));
    const make = l => { const s = new Shape(); for (const o of list) pipe(s, l, { ...o, seg: l === 1 ? 15 : 28 }); s.add(spill(1.35, .26, by(l, 14, 8, 6), 9), 'salt', { tint: SALT }); return s; }, s = make(0).shade({ reach: 1, dark: .22 });
    return [s, dye(make(1), s, .12), dye(make(2), s, .3)];
  };
  // One that has fallen on its side and swollen shut along a line. From the front it is a mouth, a little open, as in sleep.
  parts.sponge_mouth = () => {
    // the lips: a closed line of beads, thick in the middle, tucked in at the corners
    const lips = Array.from({ length: 27 }, (_, k) => { const a = k / 26 * TAU, c = Math.cos(a), t = Math.sin(a), up = t > 0; return [c * .56, .74 + (up ? .15 * Math.pow(t, .8) - .05 * Math.exp(-c * c * 14) : -.15 * Math.pow(-t, .8)) - .1 * c * c, .64 - .3 * c * c, .1 + (up ? .035 : .06) * Math.abs(t)]; }), ring = lips.slice(1).map((b, k) => S.limb(lips[k], b, lips[k][3], b[3]));
    const body = S.blend(.2, S.ellipsoid([.98, .8, .82], [0, .7, -.2]), S.ellipsoid([.8, .3, .8], [0, .1, -.1])), throat = S.ellipsoid([.42, .1, .8], [0, .7, .55]), lipAll = (x, y, z) => { let d = 1e9; for (const g of ring) d = Math.min(d, g(x, y, z)); return d; };
    const f = (x, y, z) => {
      let d = body(x, y, z); const ang = Math.atan2(x, y - .74), q = hyp(x, y - .74); d += .04 * Math.sin(ang * 12 + noise(x * 2, y * 2, z * 2, 5) * 1.4) * smooth(.5, .8, q) * smooth(.7, .2, z) + fbm(x * 3, y * 3, z * 3, 7, 3) * .03;
      if (z > -.1) { const v = lipAll(x, y, z), k = .13, h = clamp(.5 + .5 * (v - d) / k); d = lerp(v, d, h) - k * h * (1 - h); } return Math.max(d, -throat(x, y + .1 * x * x, z));
    };
    const m = solid(f, [-1.3, -.08, -1.2], [1.3, 1.7, 1.05], .042, 1500, { error: .03 }), tint = coralTint(123, .7), s = new Shape();
    const c = (x, y, z, nx, ny, nz) => { const t = tint(x, y, z, nx, ny, nz), q = hyp(x / .62, (y - .72 + .1 * x * x) / .32), red = smooth(1.2, .8, q) * smooth(.2, .4, z), d = smooth(.62, .4, z) * smooth(.66, .5, hyp(x / .62, (y - .7 + .1 * x * x) / .26)) * smooth(-.35, -.1, z); return mul3(mix3(t, [1.28, .98, .9], red * .8), lerp(1, .07, d)); };
    crust(s, m, 'coral', c, .16); bake(s, { reach: .9, dark: .2 });
    return [s, coarse(m, 'coral', 400, s, .08), coarse(m, 'coral', 64, s, .25, { error: .3 })];
  };

  // The giant clam: two valves in five deep folds, scaled like roof tiles outside. The lips are one wave, so that shut they
  // close like teeth. gape: radians each valve has fallen back.
  function valve(l, side, gape) {
    const nu = by(l, 40, 20, 10), nv = by(l, 6, 4, 2), o = { p: [], n: [], uv: [], i: [] }, cg = Math.cos(gape), sg = Math.sin(gape);
    const at = (u, v, inn) => {                       // u -1..1 along the hinge, v 0 (hinge) .. 1 (lip)
      const wave = Math.cos(u * 5 * PI), e = Math.abs(u) ** 2.4, w = Math.pow(v, .8), x = u * lerp(.4, .93, Math.pow(v, .55)) * (1 - .05 * v * v * e), y = (1 - .34 * e) * v * (1 + .05 * wave * side * v) - .05 * v * wave * wave;
      const belly = .43 * Math.sin(PI * Math.pow(v, .82)) * (1 - .45 * e) + .03, tile = l || inn ? 0 : .032 * ((v * 5.99) % 1) * smooth(-.3, .7, wave * side) * smooth(.05, .3, v), thick = lerp(.09, .045, v);
      const z = side * Math.max(.0, belly + tile - (inn ? thick : 0)) + wave * lerp(.03, .125, w) * (1 - .3 * e) * smooth(0, .3, v), q = z * side; return [x, .02 + y * cg - q * sg, side * (q * cg + y * sg)];
    };
    const grid = inn => { const id = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu * 2 - 1, v = j / nv; id.push(o.p.length / 3); o.p.push(...at(u, v, inn)); o.n.push(0, 0, 0); o.uv.push(0, 0); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = id[j * (nu + 1) + i], b = a + 1, c = a + nu + 1, d = c + 1; (side > 0) !== inn ? o.i.push(a, b, d, a, d, c) : o.i.push(a, d, b, a, c, d); } return id; };
    const A = grid(false), B = grid(true), rim = (a, b, c, d) => side > 0 ? o.i.push(a, b, d, a, d, c) : o.i.push(a, d, b, a, c, d);
    const top = nv * (nu + 1); for (let i = 0; i < nu; i++) rim(A[top + i], A[top + i + 1], B[top + i], B[top + i + 1]);
    for (let j = 0; j < nv; j++) { const a = j * (nu + 1), e = a + nu; rim(A[a + nu + 1], A[a], B[a + nu + 1], B[a]); rim(A[e], A[e + nu + 1], B[e], B[e + nu + 1]); }
    o.c = o.p.length ? Array.from({ length: o.p.length / 3 }, (_, k) => { const inn = k >= A.length, v = Math.floor((k % A.length) / (nu + 1)) / nv, u = (k % (nu + 1)) / nu * 2 - 1, d = inn && gape > .05 ? lerp(.06, 1.02, smooth(.3, .95, v)) : lerp(.74, 1.08, smooth(.05, .9, v)) * lerp(.86, 1.06, smooth(-1, 1, Math.cos(u * 5 * PI) * side)); return inn && gape > .05 ? [d, d * .9, d * .87, 0] : [d, d, d, 0]; }).flat() : [];
    return boxUV(normals(weld(o), 70));
  }
  const clam = (l, gape, fill) => {
    const s = new Shape(), tint = boneTint(133, .7);
    for (const side of [1, -1]) s.add(valve(l, side, gape), 'bone', { at: [0, -.1, 0], tint });
    // the flesh is long gone; what fills it now is dark
    if (fill && l < 2) s.add(sheet((u, v) => { const x = (u * 2 - 1) * .68, z = (v * 2 - 1) * .3 * (1 - Math.pow(Math.abs(u * 2 - 1), 3) * .6); return [x, .3 + .03 * Math.sin(u * 9) * (l ? 0 : 1), -z]; }, by(l, 8, 3), by(l, 3, 1), { double: false }), 'bone', { tint: [.06, .05, .055] });
    s.add(spill(1.0, .3, by(l, 15, 7, 5), 3), 'salt', { tint: SALT, scale: [1.05, 1, .8] });
    return s;
  };
  parts.clam = () => { const s = bake(clam(0, .5, true), { reach: .7, dark: .26, cut: .7 }); return [s, dye(clam(1, .5, true), s, .09), dye(clam(2, .5, true), s, .16)]; };
  parts.clam_shut = () => { const s = bake(clam(0, 0, false), { reach: .7, dark: .26, cut: .7 }); return [s, dye(clam(1, 0, false), s, .09), dye(clam(2, 0, false), s, .16)]; };
}

/* ================================================================ the reef itself: wall, end, arch, rubble */
{
  // Reef rock: old coral on old coral. Ledges where the plates lay, knobs where the heads were, small pits everywhere.
  const grown = (d, x, y, z, seed) => d > .7 || d < -.7 ? d : d + .1 * Math.sin(y * 7.5 + 2.2 * noise(x * .8, y * .5, z * .8, seed)) * smooth(-.3, .5, noise(x * .7, y * .9, z * .7, seed + 1)) - .16 * smooth(.1, .75, ridged(x * .9, y * .9, z * .9, seed + 2, 2)) + .07 * fbm(x * 2.6, y * 2.6, z * 2.6, seed + 3, 3);
  const heads = list => S.union(...list.map(([x, y, z, r, q = .8]) => S.ellipsoid([r, r * q, r], [x, y, z])));
  const rockTint = (seed, high) => { const c = coralTint(seed, 1.5), stain = [.84, .74, .68]; return (x, y, z, nx, ny, nz) => { const a = c(x, y, z, nx, ny, nz), under = smooth(.0, -.6, ny), wet = smooth(.1, .5, fbm(x * .7, y * .35, z * .7, seed + 7, 2)); return mul3(mix3(a, mul3(stain, 1.05), clamp(under * .8 + wet * .4)), lerp(.88, 1.06, smooth(.2, high, y))); }; };
  // At its ends (x = -4 and 4) the wall is always this: a smooth back 1.5 m thick at the foot, 3.7 m high. So each piece meets the next.
  const END = (y, z) => { const t = clamp(y / 3.7), hz = .78 - .3 * t * t; return S.box([1, 3.7, hz], [0, 0, 0], .3)(0, y, z); };
  // What still stands on the rock and gives it its size: shelves of plate coral, a few pipes, antlers. Each level its own.
  const garnish = (s, l, tint, { shelves = [], pipes = [], horns = [] }) => {
    for (const [x, y, z, R, k] of shelves) if (l < 2) R > 0 && s.add(shelf(l, R, k), 'coral', { at: [x, y, z], tint: (a, b, c, nx, ny, nz) => { const t = tint(a, b, c, nx, ny, nz); return ny < -.2 ? mul3(t, .72) : t; } });
    for (const [x, y, z, h, r, dir] of pipes) if (l < 2 || h > .8) { const o = new Shape(); pipe(o, l, { x: 0, z: 0, h, r, dir, lean: .16, seg: 7, seed: h * 9, tint, flare: 1.2 }); s.join(o, { at: [x, y, z] }); }
    for (const [x, y, z, L, seed] of horns) if (l < 2) { const r = rng(seed); for (let k = 0; k < by(l, 7, 4); k++) { const a = k * 2.4, t = .3 + r() * .5, e = [x + Math.sin(a) * t * L * .6, y + L * .5, z + Math.cos(a) * t * L * .6], w = L * by(l, .055, .08); s.add(horn([[x, y - .1, z, w * 1.2], [...e, w], [e[0] + (r() - .3) * Math.sin(a) * L * .5, e[1] + L * (.3 + r() * .25), e[2] + (r() - .3) * Math.cos(a) * L * .5, w * .7]], 3), 'coral', { tint: (...p) => mul3(tint(...p), 1.12) }); } }
  };
  // A shelf: a thin disc, its rim lobed and drooping, thicker toward the rock it grew from.
  const shelf = (l, R, seed) => { const m = weld(lathe(by(l, [[0, -.3 * R], [R * .5, -.16 * R], [R * .95, -.05], [R, 0], [R * .9, .02], [R * .4, .05], [0, .08]], [[0, -.3 * R], [R, -.03], [0, .07]]), by(l, 15, 8))); return boxUV(warp(m, (x, y, z) => { const a = Math.atan2(x, z), q = hyp(x, z) / R, k = 1 + .12 * Math.sin(a * 4 + seed) + .1 * Math.sin(a * 7 + seed * 2); return [x * k, y + .09 * R * Math.sin(a * 5 + seed) * q * q, z * k]; }, 60)); };

  parts.reef_wall = () => {
    // The doorway is 1.3 m wide and 2.2 m high, at x = -1.35; two windows, one high, one at the height of the eyes.
    const mass = S.blend(.35, S.box([4.3, 2.8, .72], [0, .7, 0], .35), S.ellipsoid([1.5, 1.0, .8], [-2.6, 3.0, 0]), S.ellipsoid([1.7, 1.05, .85], [1.9, 2.95, -.05]), S.ellipsoid([.9, 1.5, 1.0], [.6, .9, .15]), S.ellipsoid([.9, 1.2, .95], [-3, .7, -.1]), S.ellipsoid([1.0, .9, 1.0], [2.9, .5, .15]));
    const lumps = heads([[-3.1, 2.1, .55, .5], [-.2, 3.45, .1, .62, .7], [1.2, 2.2, .72, .42], [2.6, 1.9, -.68, .5], [3.0, 2.4, .5, .4], [-.4, 1.0, -.62, .5], [-2.3, 3.55, -.3, .45]]), holes = [S.ellipsoid([.72, 1.4, 3], [-1.35, .92, 0]), S.move(S.ellipsoid([.55, .42, 3], [0, 0, 0]), [1.75, 1.55, 0], 0, 0, .3), S.move(S.ellipsoid([.42, .62, 3], [0, 0, 0]), [.35, 2.7, 0], 0, 0, -.4), S.move(S.ellipsoid([.26, .3, 3], [0, 0, 0]), [2.95, 2.75, 0])];
    const f = (x, y, z) => { if (Math.abs(z) > 1.7) return Math.abs(z) - 1.2; let d = S.blend(.12, mass, lumps)(x, y, z); d = grown(d, x, y, z, 61); for (const h of holes) { const v = -(h(x, y, z) + .06 * noise(x * 2.2, y * 2.2, z * 2.2, 8)), k = .22, g = clamp(.5 - .5 * (v - d) / k); d = lerp(v, d, g) + k * g * (1 - g); } const e = smooth(3.15, 3.95, Math.abs(x)); return Math.max(lerp(d, END(y, z), e), Math.abs(x) - 4); };
    const m = solid(f, [-4.15, -.2, -1.6], [4.15, 4.4, 1.6], .1, 3300, { error: .014 }), tint = rockTint(141, 3.8), s = new Shape(), more = { shelves: [[-2.7, 1.55, .8, .62, 1], [-3.2, 2.75, .62, .5, 4], [2.4, 2.35, .72, .75, 2], [1.0, 1.05, .85, .5, 3], [.2, 1.9, -.7, .62, 5], [-2.8, 2.2, -.7, .7, 6], [2.9, 1.2, -.75, .55, 7]], pipes: [[1.6, 3.7, -.1, .95, .14, 1], [1.95, 3.65, .1, .7, .12, 2.2], [1.75, 3.65, .3, .5, .11, .3], [2.3, 3.6, -.15, .45, .1, 4]], horns: [[-2.9, 3.9, .1, .62, 3], [-.45, 3.8, 0, .5, 8]] };
    crust(s, m, 'coral', tint, .42); garnish(s, 0, tint, more); bake(s, { reach: 1.6, dark: .24 });
    const low = (n, l, e) => { const o = new Shape(); o.add(boxUV(thin(weld(m), n, e)), 'coral'); garnish(o, l, tint, more); return dye(o, s, by(l, 0, .2, .55)); };
    return [s, low(950, 1, .03), low(230, 2, .06)];
  };
  // The wall runs out: joined at x = -4, gone at x = 4, a last knuckle of it standing apart.
  parts.reef_wall_end = () => {
    const mass = S.blend(.4, S.box([1.6, 2.95, .72], [-3.2, .75, 0], .35), S.ellipsoid([1.7, 1.75, .95], [-1.3, .9, .05]), S.ellipsoid([1.3, .95, .9], [.5, .45, -.1]), S.ellipsoid([.7, .85, .65], [2.8, .45, .1]), S.ellipsoid([1.2, .35, .8], [2, .05, 0])), lumps = heads([[-2.1, 2.7, .25, .55], [-.4, 1.9, -.35, .5], [1.1, 1.15, .3, .42], [2.75, 1.25, .1, .36]]), hole = S.move(S.ellipsoid([.4, .55, 3], [0, 0, 0]), [-2.2, 1.5, 0], 0, 0, .4);
    const f = (x, y, z) => { let d = grown(S.blend(.12, mass, lumps)(x, y, z), x, y, z, 67); const v = -hole(x, y, z), k = .2, g = clamp(.5 - .5 * (v - d) / k); d = lerp(v, d, g) + k * g * (1 - g); const e = smooth(-3.15, -3.95, x); return Math.max(lerp(d, END(y, z), e), -x - 4); };
    const m = solid(f, [-4.15, -.2, -1.6], [4.15, 4.2, 1.6], .1, 2600, { error: .014 }), tint = rockTint(149, 3.8), s = new Shape(); crust(s, m, 'coral', tint, .36); bake(s, { reach: 1.6, dark: .24 });
    return [s, coarse(m, 'coral', 700, s, .2, { error: .04 }), coarse(m, 'coral', 100, s, .55, { error: .14 })];
  };
  // Seven metres wide, a gate the current ate. Clear: 4.2 m wide at the wheels, 3.1 m high in the middle.
  parts.reef_arch = () => {
    const P0 = []; for (let k = 0; k <= 14; k++) { const a = k / 14 * PI, c = Math.cos(a), t = Math.sin(a); P0.push([-c * 2.72 + .12 * Math.sin(k * 2.1), .15 + 3.95 * Math.pow(t, .72) + .1 * Math.sin(k * 1.7), .1 * Math.sin(k * .9), .78 - .16 * t + .07 * Math.sin(k * 2.6)]); }
    const bow = S.blend(.25, ...P0.slice(1).map((b, k) => S.limb(P0[k], b, P0[k][3], b[3]))), feet = S.blend(.3, S.ellipsoid([.85, .9, 1.15], [-2.75, .25, 0]), S.ellipsoid([.82, .7, 1.05], [2.8, .2, .1])), lumps = heads([[-3.0, 2.3, .5, .55], [-1.6, 4.3, .2, .62, .7], [.6, 4.75, -.1, .7, .6], [2.4, 3.5, .45, .55], [3.05, 1.5, -.5, .5], [-2.9, 1.2, -.6, .5]]), clear = S.box([2.1, 2.5, 4], [0, -.05, 0], .9), high = S.ellipsoid([1.75, 1.2, 4], [0, 2.05, 0]);
    const f = (x, y, z) => { let d = grown(S.blend(.18, S.blend(.35, bow, feet), lumps)(x, y, z), x, y, z, 71); return Math.max(d, -clear(x, y, z), -high(x, y, z)); };
    const m = solid(f, [-4.2, -.2, -1.9], [4.2, 5.6, 1.9], .1, 3000, { error: .014 }), tint = rockTint(157, 4.5), s = new Shape(); crust(s, m, 'coral', tint, .4);
    const r = rng(19); for (let k = 0; k < 20; k++) { const x = (r() - .5) * 3, z = (r() - .5) * 1.0; let y = 3.2; while (y < 5 && f(x, y, z) > 0) y += .05; if (y > 4.8) continue; const L = .1 + r() * r() * .55; s.add(needle([x, y + .08, z], [x + .02, y - L, z], .055), 'salt', { tint: [1.12, 1.1, 1.04] }); }
    const more = { shelves: [[-2.95, 1.9, .75, .7, 1], [-2.6, 3.2, .55, .55, 2], [2.85, 2.5, .6, .72, 3], [-3.0, 2.6, -.6, .6, 4], [2.7, 1.3, -.8, .6, 5], [1.7, 4.4, -.45, .6, 6]], pipes: [[-.75, 4.6, 0, .85, .13, 5], [-.45, 4.6, .15, .6, .11, .4], [-.98, 4.55, .12, .45, .1, 5.8]], horns: [[-2.0, 4.45, .05, .55, 5], [2.1, 4.4, .1, .5, 6]] };
    garnish(s, 0, tint, more); bake(s, { reach: 1.7, dark: .24 });
    const low = (n, l, e) => { const o = new Shape(); o.add(boxUV(thin(weld(m), n, e)), 'coral'); garnish(o, l, tint, more); return dye(o, s, by(l, 0, .2, .55)); };
    return [s, low(850, 1, .03), low(140, 2, .12)];
  };
  // A heap of broken coral: fingers, a knob, plates.
  parts.reef_rubble = () => {
    const f = S.rough(S.blend(.15, S.ellipsoid([.95, .2, .8], [0, .03, 0]), S.ellipsoid([.3, .26, .3], [.28, .14, -.12]), S.ellipsoid([.26, .16, .3], [-.45, .14, .2])), .08, .35, 77, 3), top = (x, z) => { let y = .7; while (y > 0 && f(x, y, z) > 0) y -= .02; return y; }, m = solid(f, [-1.4, -.06, -1.2], [1.4, .9, 1.2], .045, 90, { error: .2, hard: 50 }), tint = coralTint(163, .5);
    const make = l => { const s = new Shape(); if (l < 2) crust(s, l ? thin(m, 60, .3) : m, 'coral', tint, .1); else s.add(thin(m, 26, .5), 'coral', { tint }); const q = rng(5); for (let k = 0; k < by(l, 19, 8, 0); k++) { const a = q() * TAU, d = .1 + q() * .8, x = Math.sin(a) * d, z = Math.cos(a) * d * .85, L = .24 + q() * .36, b = q() * TAU, w = by(l, .042, .06) + q() * .025, x2 = x + Math.sin(b) * L, z2 = z + Math.cos(b) * L; s.add(horn([[x, top(x, z) + w * .4, z, w], [x2, Math.max(top(x2, z2) + w * .5, .03) + (k % 4 ? 0 : .18), z2, w * .75]], 3), 'coral', { tint: (...p) => mul3(tint(...p), 1.08) }); } return s; }, s = make(0).shade({ reach: .5, dark: .36 });
    return [s, dye(make(1), s, .12), dye(make(2), s, .3)];
  };
}

/* ================================================================ shells, stars, urchins, sea lilies */
{
  // A whelk .55 m long: whorls stepped like a stair, wound by a twist, lying on its side with its dark mouth toward +z.
  const whelk = l => { const prof = by(l, [[0, 0], [.03, .02], [.07, .12], [.155, .22], [.17, .3], [.115, .335], [.125, .39], [.075, .425], [.08, .465], [.04, .5], [.0, .56]], [[0, 0], [.07, .12], [.17, .28], [.12, .38], [0, .56]], [[0, 0], [.17, .26], [0, .56]]), seg = by(l, 8, 6, 3); const m = weld(lathe(prof, seg)); return boxUV(put(warp(m, (x, y, z) => { const a = Math.atan2(x, z) / TAU; return [x * (1 + .16 * a), y + (y > .1 && y < .5 ? a * .07 : 0), z * (1 + .16 * a)]; }, 45), { rot: [PI / 2 - .12, 0, PI / 2], at: [.26, .15, 0] })); };
  const cup = (R, h, n) => { const s = sheet((u, v) => { const a = lerp(-1.25, 1.25, u), q = v * R * (1 + .06 * Math.cos(u * n * PI)), k = 1 - .3 * (a / 1.25) ** 2; return [Math.sin(a) * q * k, h * Math.sin(Math.pow(v, .7) * PI * .92) + .01 + (u * n | 0) % 2 * .012, Math.cos(a) * q * k - R * .45]; }, n, 3, { double: true }); return s; };
  parts.shells = () => {
    const tint = boneTint(171, .3, 1.02), make = l => { const s = new Shape(), at = (m, x, z, yaw, k, c = [1, 1, 1], y = 0, roll = 0) => s.add(m, 'bone', { at: [x, y, z], rot: [roll, yaw, 0], scale: k, tint: (...a) => { const t = tint(...a); return [t[0] * c[0], t[1] * c[1], t[2] * c[2]]; } });
      if (l < 2) { at(cup(.24, .08, by(l, 6, 4)), -.6, .3, .4, 1); at(cup(.2, .07, by(l, 5, 3)), .7, -.35, 2.6, 1, [1.02, .86, .82]); at(whelk(l), .05, .1, .5, 1, [1, .93, .88]); if (l < 1) { s.add(sheet((u, v) => { const a = (u - .5) * 2.6, q = (v - .5) * .17; return [Math.sin(a) * .1, .13 + q * Math.cos(a) * .9, .012]; }, 4, 1, { double: false }), 'bone', { at: [.13, 0, .22], rot: [-.1, .5, 0], tint: [.1, .075, .07] }); at(cup(.2, .07, 5), .35, .75, 4.4, .65); } } else at(whelk(2), .05, .1, .5, 1, [1, .93, .88]);
      return s; }, s = make(0).shade({ reach: .3, dark: .4 }); return [s, dye(make(1), s, .06), dye(make(2), s, .2)];
  };
  parts.starfish = () => {
    // five arms dried to leather, tips curled off the ground
    const star = (l, R, seed) => { const m = { p: [], n: [], uv: [], i: [] }, r = rng(seed), rows = by(l, 3, 1), V = (...p) => { m.p.push(...p); m.n.push(0, 1, 0); m.uv.push(0, 0); return m.p.length / 3 - 1; }, top = V(0, R * .16, 0); const root = Array.from({ length: 10 }, (_, k) => { const a = k / 10 * TAU, q = k % 2 ? R * .24 : R * .3; return V(Math.sin(a) * q, k % 2 ? .0 : R * .12, Math.cos(a) * q); });
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, bend = (r() - .5) * .7, curl = r() * .3; let A = root[(k * 2 + 9) % 10], B = root[k * 2], C = root[k * 2 + 1]; m.i.push(top, A, B, top, B, C); for (let j = 1; j <= rows; j++) { const t = j / rows, q = R * lerp(.3, 1, t), b = a + bend * t * t, w = R * .13 * (1 - t), y = curl * R * t * t * t; if (j === rows) { const T = V(Math.sin(b) * q, y + .01, Math.cos(b) * q); m.i.push(A, T, B, B, T, C); break; } const a2 = V(Math.sin(b) * q - Math.cos(b) * w, y, Math.cos(b) * q + Math.sin(b) * w), b2 = V(Math.sin(b) * q, y + R * .1 * (1 - t * .6), Math.cos(b) * q), c2 = V(Math.sin(b) * q + Math.cos(b) * w, y, Math.cos(b) * q - Math.sin(b) * w); m.i.push(A, a2, b2, A, b2, B, B, b2, c2, B, c2, C); A = a2; B = b2; C = c2; } }
      return boxUV(normals(m, 50)); };
    const tint = coralTint(181, .2), make = l => { const s = new Shape(); [[0, 0, .4, 1.1, 1], [.62, .45, .27, .2, 2], [-.5, .5, .2, 2, 3]].slice(0, by(l, 3, 3, 2)).forEach(([x, z, R, yaw, q]) => s.add(star(l ? 1 : 0, R, q), 'bone', { at: [x, .005, z], rot: [0, yaw, 0], tint: (a, y, b, nx, ny, nz) => { const t = tint(a, y, b, nx, ny, nz); return [t[0] * .82, t[1] * .58, t[2] * .5].map(v => v * lerp(.75, 1.15, smooth(0, R * .15, y))); } })); return s; }, s = make(0).shade({ reach: .3, dark: .45 });
    return [s, dye(make(1), s, .05), dye(make(2), s, .1)];
  };
  // Urchins that died where they grazed; the one dark thing out here. Spines of burnt violet.
  parts.urchins = () => {
    const list = [[-.15, .3, .22, 26], [.38, .52, .15, 16], [.1, -.32, .17, 18], [-.82, .05, .13, 14], [.85, -.62, .19, 20]], dark = [.2, .15, .18];
    const make = l => { const s = new Shape(), r = rng(8); for (const [x, z, R, n] of list) { const cy = R * .62, N = by(l, n, Math.round(n * .4), 0); if (l < 2) s.add(lathe(by(l, [[R * .7, 0], [R, R * .5], [R * .6, R * 1.0], [0, R * 1.12]], [[R, 0], [0, R * 1.1]]), by(l, 6, 4)), 'bone', { at: [x, 0, z], tint: [.3, .23, .26] }); else s.add(lathe([[R * 1.7, 0], [0, R * 2.0]], 4), 'bone', { at: [x, 0, z], tint: mul3(dark, 1.2) });
      for (let k = 0; k < N; k++) { const u = (k + .5) / N, e = Math.acos(1 - u * 1.02), a = k * 2.4 + r() * .3, d = [Math.sin(a) * Math.sin(e), Math.cos(e) + .04, Math.cos(a) * Math.sin(e)], L = R * (1.0 + r() * 1.1), w = by(l, .012, .024); if (r() < .12) continue; const p = d.map((v, j) => v * R * .8 + [x, cy * .6, z][j]), q = p.map((v, j) => v + d[j] * L); q[1] = Math.max(.012, q[1]); s.add(needle(p, q, w * 1.15), 'bone', { tint: mix3(dark, [.6, .46, .5], r() * r() * .8) }); } } return s; }, s = make(0).shade({ reach: .3, dark: .5 });
    return [s, dye(make(1), s, .06), dye(make(2), s, .2)];
  };
  // Sea lilies: a stalk of small discs, and at its top ten feathered arms, half shut. In the wrong light, a hand on a wrist.
  parts.sea_lily = () => {
    const tint = boneTint(191, .5), make = l => { const s = new Shape(); [[0, 0, 2.05, .055, .4, 1], [.42, .3, 1.35, .042, 2.2, 2], [-.36, .22, 1.62, .046, 4.6, 3]].forEach(([x, z, h, w, dir, seed], j) => {
      const r = rng(seed), lean = .16, at = t => [x + Math.sin(dir) * lean * h * t * t, h * t, z + Math.cos(dir) * lean * h * t * t], top = at(1);
      const n = by(l, 8, 4, 2), pts = []; for (let k = 0; k <= n; k++) { const t = k / n; pts.push([...at(t), w * (1 - .25 * t) * (l ? 1 : k % 2 ? .82 : 1.16)]); } s.add(tube(pts, by(l, 5, 4, 3), { cap: false }), 'bone', { tint: (...a) => mul3(tint(...a), lerp(.8, 1, smooth(0, h, a[1]))) });
      const R = w * 6.2, arms = by(l, 10, 7, 4); s.add(lathe([[w * .7, -.02], [w * 1.7, w * 1.5], [w * 1.2, w * 2.4], [0, w * 2.2]], by(l, 7, 5, 4)), 'bone', { at: top, tint });
      for (let k = 0; k < arms; k++) { const a = k / arms * TAU + seed, L = R * (2.0 + r() * .5), droop = k === 3 && j === 0, q = by(l, 4, 2, 1), P = t => { const o = droop ? .5 + 2.4 * t : 1.45 * Math.sin(Math.min(1, t * 1.05) * 2.5) + .25, y = droop ? t * .5 - t * t * 1.5 : t * 1.0; return [top[0] + Math.sin(a) * o * R * .55, top[1] + w * 1.6 + y * L, top[2] + Math.cos(a) * o * R * .55]; }, ps = []; for (let e = 0; e <= q; e++) ps.push([...P(e / q), w * by(l, .42, .6, 1.4) * (1 - .8 * e / q)]);
        s.add(tube(ps, 3, { cap: false }), 'bone', { tint: (...b) => mul3(tint(...b), 1.05) });
        if (l < 1) for (let e = 1; e < 4; e++) for (const g of [-1, 1]) { const c = P(e / 4), d = P(e / 4 + .2), o = [c[0] * .55 + top[0] * .0 + d[0] * .45, d[1], c[2] * .55 + d[2] * .45], t = [Math.cos(a) * g * R * .3, .0, -Math.sin(a) * g * R * .3]; s.add(tri2([c[0], c[1] - w * .5, c[2]], [c[0], c[1] + w * .7, c[2]], [o[0] + t[0], o[1] + t[1], o[2] + t[2]]), 'bone', { tint }); } } }); if (l < 2) s.add(spill(.62, .16, by(l, 9, 6), 5), 'salt', { tint: SALT }); return s; }, s = make(0).shade({ reach: .5, dark: .4 });
    return [s, dye(make(1), s, .08), dye(make(2), s, .2)];
  };
}

/* ================================================================ whale falls */
{
  const chainOf = (pts, k = .1) => S.blend(k, ...pts.slice(1).map((b, i) => S.limb(pts[i], b, pts[i][3], b[3])));
  // One rib: a blade, not a stick. It leaves the ground leaning back, then curls over toward +x, most sharply where it met
  // the spine. curl: radians it turns in all.
  const ribLine = (H, curl, n = 40) => { const P = [[0, 0]]; let x = 0, y = 0, top = 0; for (let k = 1; k <= n; k++) { const t = (k - .5) / n, a = -.34 + (curl + .34) * Math.pow(t, 1.7); x += Math.sin(a) / n; y += Math.cos(a) / n; top = Math.max(top, y); P.push([x, y]); } return P.map(p => [p[0] / top * H, p[1] / top * H]); };
  const rib = (l, H, curl, w, flat, seed) => {
    const P = ribLine(H + .1, curl), n = by(l, 15, 7, 4), at = t => { const k = clamp(t) * 40, i = Math.min(39, Math.floor(k)), f = k - i; return [lerp(P[i][0], P[i + 1][0], f), lerp(P[i][1], P[i + 1][1], f) - .1]; };
    // rings laid by hand: thin in the plane of its bow, wide across; a groove down its hollow side; a knuckle at the top
    const seg = by(l, 9, 6, 4), m = { p: [], n: [], uv: [], i: [] };
    for (let k = 0; k <= n; k++) { const t = k / n, [x, y] = at(t), a = at(Math.max(0, t - .02)), b = at(Math.min(1, t + .02)), d = unit([b[0] - a[0], b[1] - a[1], 0]), fat = w * (lerp(.86, .62, t) + .3 * Math.sin(t * PI)) * (t > .97 ? .8 : t > .88 ? 1.22 : 1) * (1 + (l ? 0 : .06 * noise(t * 9, seed, 0, 3))), z = .16 * Math.sin(t * 3 + seed) * w * 3;
      for (let e = 0; e < seg; e++) { const g = (e + .5) / seg * TAU, c = Math.cos(g), v = Math.sin(g), thin1 = fat * (c < -.3 && l < 1 ? .66 : .9); m.p.push(x + d[1] * c * thin1, y - d[0] * c * thin1, z + v * fat * lerp(1.1, flat, smooth(0, .25, t) * smooth(1, .8, t))); m.n.push(0, 1, 0); m.uv.push(0, 0); } }
    for (let k = 0; k < n; k++) for (let e = 0; e < seg; e++) { const o = k * seg, f = (e + 1) % seg; m.i.push(o + e, o + f + seg, o + f, o + e, o + e + seg, o + f + seg); }
    const [x, y] = at(1), c = m.p.length / 3; m.p.push(x + .03, y, .16 * Math.sin(3 + seed) * w * 3); m.n.push(1, 0, 0); m.uv.push(0, 0); for (let e = 0; e < seg; e++) m.i.push(c, n * seg + (e + 1) % seg, n * seg + e);
    return boxUV(normals(m, 65));
  };
  const ribTint = (seed, H) => { const c = boneTint(seed, 1.1); return (x, y, z, nx, ny, nz) => { const t = c(x, y, z, nx, ny, nz), streak = smooth(.1, .6, noise(x * 2, y * .5, z * 7, seed + 4)); return mul3(mix3(t, [.78, .68, .6], streak * .4 + smooth(.8, 0, y) * .35), lerp(.86, 1.06, smooth(0, H * .7, y))); }; };
  parts.whale_rib = () => { const tint = ribTint(201, 5), make = l => { const s = new Shape(); s.add(rib(l, 5, 2.15, .19, 1.7, 2), 'bone', { at: [-.95, 0, 0], tint }); s.add(spill(.75, .3, by(l, 13, 7, 5), 4), 'salt', { at: [-.95, 0, 0], tint: SALT }); return s; }, s = make(0).shade({ reach: 1, dark: .42 }); return [s, dye(make(1), s, .15), dye(make(2), s, .4)]; };
  // Five of them where the flank fell: four that stand and curl over, one short and set apart. Nobody has to say what it looks like.
  parts.whale_hand = () => {
    const tint = ribTint(211, 4), set = [[-1.4, -.4, 3.2, 2.2, .3], [-.5, -.78, 4.0, 2.35, .1], [.45, -.8, 4.35, 2.25, -.08], [1.35, -.5, 3.6, 2.45, -.3], [2.0, .75, 2.1, 1.7, -1.05]];
    const make = l => { const s = new Shape(); set.forEach(([x, z, H, curl, yaw], k) => s.add(rib(l, H, curl, .125 + H * .014, 1.5, k + 3), 'bone', { at: [x, 0, z], rot: [0, -PI / 2 + yaw, 0], tint })); s.add(spill(1.9, .42, by(l, 18, 10, 6), 8), 'salt', { at: [.2, 0, -.25], scale: [1.12, 1, .68], tint: SALT }); return s; }, s = make(0).shade({ reach: 1.2, dark: .36 }); return [s, dye(make(1), s, .15), dye(make(2), s, .4)];
  };
  // A run of the back, half sunk, 9 m: drums with two wings and a blade each, growing smaller toward -x (the tail).
  parts.whale_spine = () => {
    const N = 11, tint = boneTint(221, .9), stain = (x, y, z, nx, ny, nz) => mul3(mix3(tint(x, y, z, nx, ny, nz), [.7, .6, .54], smooth(.45, .05, y) * .5), 1);
    const make = l => { const s = new Shape(), r = rng(4); for (let k = 0; k < N; k++) {
      const t = k / (N - 1), g = lerp(1.05, .56, t), x = lerp(4.0, -4.1, Math.pow(t, .9)), y = .3 * g + .1 + .12 * Math.sin(k * 1.3), z = .5 * Math.sin(t * 3.4) - .1 + (r() - .5) * .12, yaw = -.45 * Math.cos(t * 3.4) + (r() - .5) * .2, roll = (r() - .5) * .5 + (k === 6 ? .9 : 0), o = new Shape(), R = .32 * g, W = .3 * g;
      const drum = put(lathe(by(l, [[0, -W], [R * .8, -W], [R, -W * .86], [R * .87, -W * .3], [R * .87, W * .3], [R, W * .86], [R * .8, W], [0, W]], [[0, -W], [R, -W], [R * .8, 0], [R, W], [0, W]], [[0, -W], [R, -W], [R, W], [0, W]]), by(l, 9, 6, 5), { hard: 50 }), { rot: [0, 0, PI / 2] });
      o.add(drum, 'bone', { tint: (a, b, c, nx, ny, nz) => Math.abs(nx) > .8 ? [.86, .76, .7] : [1, 1, 1] });
      // wings and blade: flat tapering plates
      const plate = (a, b, w0, w1, th) => { const d = unit(sub(b, a)), sd = [1, 0, 0], up = cross(d, sd), c = [0, 1, 2].map(j => lerp(a[j], b[j], .86) + (j === 0 ? -.03 : 0)), P = [[a, w0, 1], ...(l ? [] : [[c, w1 * 1.12, .7]]), [b, w1 * (l ? .9 : .5), .4]].map(([p, w, f]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [0, 1, 2].map(j => p[j] + sd[j] * u * w + up[j] * v * th * f))), m = { p: [], n: [], uv: [], i: [] }, q = pts => { const v = m.p.length / 3; for (const e of pts) { m.p.push(...e); m.n.push(0, 1, 0); m.uv.push(0, 0); } m.i.push(v, v + 1, v + 2, v, v + 2, v + 3); }; for (let h = 1; h < P.length; h++) for (let e = 0; e < 4; e++) q([P[h - 1][e], P[h - 1][(e + 1) % 4], P[h][(e + 1) % 4], P[h][e]]); q(P[P.length - 1]); return boxUV(normals(m, 40)); };
      if (l < 2 || k % 2 === 0) { o.add(plate([0, R * .6, 0], [-.2 * g, R + .66 * g, 0], .17 * g, .15 * g, .05 * g), 'bone', { tint: [1.03, 1.03, 1.03] }); for (const e of [-1, 1]) if (!(k === 3 && e > 0)) o.add(plate([0, .02, R * .7 * e], [.02, -.02 + .06 * g, e * (R + .5 * g)], .15 * g, .21 * g, .045 * g), 'bone'); }
      s.join(o, { at: [x, y, z], rot: [roll, yaw, 0], tint: stain }); }
      s.add(spill(1, .26, by(l, 20, 11, 7), 7), 'salt', { scale: [4.3, 1, .95], tint: SALT }); return s; }, s = make(0).shade({ reach: 1, dark: .34 });
    return [s, dye(make(1), s, .15), dye(make(2), s, .4)];
  };
  // The skull, five metres of it, its beak toward +z: the narrow arched upper jaw, the flared sockets, and the two jawbones
  // fallen outward on either side like a bow.
  parts.whale_skull = () => {
    const L = S.limb, m2 = f => (x, y, z) => f(Math.abs(x), y, z);
    const beak = (x, y, z) => { const t = clamp((z + .9) / 3.4), w = lerp(.52, .07, Math.pow(t, .8)), c = 1.42 - .98 * t * t + .1 * Math.sin(t * PI), h = lerp(.27, .07, t); return S.box([w, h, 2], [0, c, .8], .06)(x, y, z) * .8 + .035 * smooth(.09, 0, Math.abs(x)) * smooth(0, .2, y - c); };
    const brain = S.blend(.25, S.ellipsoid([.78, .62, .62], [0, 1.12, -1.7]), S.ellipsoid([.5, .34, .5], [0, .62, -2.05]), m2(L([.3, 1.3, -1.35], [1.12, 1.02, -1.15], .3, .2)), m2(L([1.12, 1.02, -1.15], [1.22, .72, -1.62], .19, .15)), m2(L([1.12, 1.04, -1.1], [.62, 1.1, -.35], .13, .1))), socket = m2(S.ellipsoid([.34, .22, .24], [.93, .8, -1.02])), blow = m2(L([.12, 1.85, -.95], [.1, 1.3, -.45], .13, .1)), inside = S.ellipsoid([.34, .3, .5], [0, .66, -1.25]);
    const f = (x, y, z) => { let d = S.blend(.16, brain, beak)(x, y, z); d = S.carve(.06, () => d, socket, blow, inside)(x, y, z); return d + fbm(x * 2.4, y * 2.4, z * 2.4, 5, 3) * .03; };
    const jaw = sd => { const pts = []; for (let k = 0; k <= 9; k++) { const t = k / 9; pts.push([sd * (1.28 + .62 * Math.sin(t * PI * .95) - .75 * t * t), .24 + (t < .12 ? .16 : 0) + .05 * Math.sin(t * 5), lerp(-1.5, 2.45, t), .19 - .08 * t + (t < .1 ? .06 : 0) + (k === 2 ? .05 : 0)]); } const e = pts[9]; pts.push([e[0] - sd * .06, e[1] - .02, e[2] + .13, .035]); return pts; };
    const head = solid(f, [-1.6, -.05, -2.6], [1.6, 2.1, 2.7], .062, 3000, { error: .01 }), tint = boneTint(231, 1.0), c = (x, y, z, nx, ny, nz) => { const hole = clamp(smooth(.05, -.08, socket(x, y, z)) + smooth(.05, -.06, blow(x, y, z)) + smooth(.08, -.05, inside(x, y, z))); return mul3(mix3(tint(x, y, z, nx, ny, nz), [.74, .64, .57], smooth(.9, .1, y) * .4), lerp(1, .18, hole)); };
    const rest = (s, l) => { for (const sd of [-1, 1]) { const p = jaw(sd); s.add(tube(l ? p.filter((_, k) => k % by(l, 1, 2, 3) === 0 || k === 10) : p, by(l, 8, 5, 4)), 'bone', { tint: c }); } s.add(spill(1, .3, by(l, 20, 11, 7), 3), 'salt', { at: [0, 0, -.1], scale: [1.75, 1.2, 2.5], tint: SALT }); return s; };
    const s = bake(rest(new Shape().add(head, 'bone', { tint: c }), 0), { reach: 1.3, dark: .26 }), low = (n, l, e) => dye(rest(new Shape().add(boxUV(thin(weld(head), n, e)), 'bone'), l), s, by(l, .1, .15, .35));
    return [s, low(750, 1, .05), low(84, 2, .25)];
  };
}

/* ================================================================ salt */
{
  // Salt never looks like snow: it has been wet and dry a thousand times. Layers, fluted by drips, blistered like cauliflower.
  const blister = (x, y, z, s, seed) => { const a = noise(x / s, y / s, z / s, seed), b = noise(x / s * 2.1, y / s * 2.1, z / s * 2.1, seed + 1); return (Math.abs(a) - .3) * .7 + (Math.abs(b) - .3) * .3; };      // rounded lumps, sharp creases: about -.3 .. .7
  const saltTint = (seed, high, { ochre = .5, k = 1 } = {}) => (x, y, z, nx, ny) => { const a = noise(x * 1.1 + seed, y * 1.1, z * 1.1, seed), band = noise(x * .25, y * 5.5 + noise(x, y, z, seed + 2) * .5, z * .25, seed + 1), low = smooth(high * .55, 0, y); let c = mix3([1.2, 1.18, 1.13], [1.0, .95, .9], smooth(-.2, .5, a) * .55 + smooth(.1, -.6, ny) * .35); c = mix3(c, [.92, .78, .64], ochre * clamp(low * .55 + smooth(.1, .6, band) * .5)); return mul3(c, k); };
  // Three levels of a carved lump of salt.
  const lump = (m, tint, counts, { reach = .8, dark = .36, near = .1, far = .4, more = null } = {}) => { const s = new Shape(); s.add(m, 'salt', { tint }); if (more) more(s); bake(s, { reach, dark, cut: 1.25 }); return [s, ...counts.map((n, k) => coarse(m, 'salt', n, s, near * (k ? 3 : 1), { error: k ? far : .15 }))]; };
  const spike = needle;

  // Halite grows in cubes. A few of them, half out of the lump: [x, y, z, size, seed].
  const cubes = (s, list) => { for (const [x, y, z, g, k] of list) s.add(box(g, g, g), 'salt', { at: [x, y - g / 2, z], rot: [.5 * Math.sin(k * 7), k * 1.9, .6 * Math.cos(k * 3)], tint: [1.3, 1.29, 1.26] }); };

  /* ---------- heaps ---------- */
  // Raked up by hand, crusted over since, a little slumped; the rake's furrows still show.
  const cone = (l, seed, R = 1.12, H = 1.3) => { const seg = by(l, 16, 9, 6), T = by(l, [[1.08, -.02], [.93, .1], [.66, .4], [.36, .73], [.12, .96], [0, 1]], [[1.05, -.02], [.62, .45], [0, 1]], [[1.03, 0], [0, .98]]); return boxUV(warp(weld(lathe(T.map(([r, y]) => [r * R, y * H]), seg)), (x, y, z) => { const a = Math.atan2(x, z), t = clamp(y / H), k = 1 + (l ? .3 : 1) * (.06 * Math.cos(a * 8 + t * 2) * smooth(1, .2, t) + .09 * noise(Math.sin(a) * 1.8, t * 2, Math.cos(a) * 1.8, seed)); return [x * k + .1 * t * Math.sin(seed), y - .06 * H * (1 - t) * noise(x * 2, seed, z * 2, 4) * (y > 0 ? 1 : 0), z * k + .08 * t]; }, 80)); };
  const heap = saltTint(5, 1.2, { ochre: .45 });
  const cones = list => { const make = l => { const s = new Shape(); list.forEach(([x, z, k, seed]) => s.add(cone(l, seed), 'salt', { at: [x, 0, z], rot: [0, seed * 1.7, 0], scale: [k, k * (1 + .06 * Math.sin(seed * 5)), k], tint: heap })); return s; }, s = make(0).shade({ reach: 1.2, dark: .42 }); return [s, dye(make(1), s, .25), dye(make(2), s, .4)]; };
  parts.salt_cone = () => cones([[0, 0, 1, 3]]);
  // Four in a row, one half carted off.
  parts.salt_cone_row = () => cones([[-4.1, .1, .98, 4], [-1.4, -.12, 1.04, 7], [1.35, .1, .7, 9], [4.05, -.05, 1.0, 12]]);

  /* ---------- what lies flat ---------- */
  // The seams where the crust of the plain pushes itself up: a few cells of a net whose ends run out into the ground.
  const polygons = (seed, cells) => {
    const r = rng(seed), key = (x, z) => Math.round(x * 50) + ',' + Math.round(z * 50), node = new Map(), edges = new Map(), R = 1.22;
    for (const [q, w] of cells) { const cx = R * 1.732 * (q + w / 2), cz = R * 1.5 * w, c = Array.from({ length: 6 }, (_, k) => { const a = k * TAU / 6, x = cx + Math.sin(a) * R, z = cz + Math.cos(a) * R, id = key(x, z); if (!node.has(id)) node.set(id, { x: x + (r() - .5) * .62, z: z + (r() - .5) * .62, n: 0, h: .08 + r() * .05, w: .13 + r() * .05 }); return id; }); for (let k = 0; k < 6; k++) { const a = c[k], b = c[(k + 1) % 6], id = a < b ? a + b : b + a; if (!edges.has(id)) { edges.set(id, [a, b]); } } }
    for (const [a, b] of edges.values()) { node.get(a).n++; node.get(b).n++; }
    const make = l => { const s = new Shape(), q = rng(seed + 1); for (const [ia, ib] of edges.values()) {
      const a = node.get(ia), b = node.get(ib); if (l > 1 && a.n + b.n < 6) continue; const n = by(l, 2, 1), dx = b.x - a.x, dz = b.z - a.z, L = hyp(dx, dz), u = [dx / L, dz / L], o = [-u[1], u[0]], m = { p: [], n: [], uv: [], i: [] }, bend = (q() - .5) * .3, hi = .085 + q() * .06;
      for (let k = 0; k <= n; k++) { const t = k / n, w = Math.sin(t * PI) * bend, x = a.x + dx * t + o[0] * w, z = a.z + dz * t + o[1] * w, end = k === 0 ? a.n < 3 : k === n ? b.n < 3 : false, own = k === 0 ? a : k === n ? b : null, y = end ? .005 : own ? own.h : hi * (.85 + .3 * q()), wd = end ? .04 : own ? own.w : .12 + .05 * q(), tip = own ? 0 : (q() - .5) * .1; for (const [g, yy] of [[-wd, -.012], [tip, y], [wd, -.012]]) { m.p.push(x + o[0] * g, yy, z + o[1] * g); m.n.push(0, 1, 0); m.uv.push(0, 0); } }
      for (let k = 0; k < n; k++) for (let e = 0; e < 2; e++) { const v = k * 3 + e; m.i.push(v, v + 1, v + 4, v, v + 4, v + 3); }
      s.add(boxUV(normals(m, by(l, 40, 180))), 'salt', { tint: (x, y, z) => mul3([1.22, 1.2, 1.15], lerp(.72, 1.05, smooth(0, .09, y))) }); } return s; };
    const s = make(0); return [s, dye(make(1), s, .1), dye(make(2), s, .2)];
  };
  parts.salt_polygons_a = () => polygons(3, [[0, 0], [1, 0], [0, 1], [-1, 1], [0, -1], [1, -1]]);
  parts.salt_polygons_b = () => polygons(8, [[0, 0], [1, 0], [2, -1], [1, 1]]);
  // The rim of a pool of brine, five metres across: shelves of crust, highest where the wind drove the water. The water is the ground's.
  parts.brine_rim = () => {
    const make = l => { const seg = by(l, 34, 18, 10), prof = by(l, [[-.62, -.02], [-.3, .05], [-.04, .15], [.12, .13], [.2, .05], [.42, .03], [.55, -.03]], [[-.55, -.02], [0, .14], [.5, -.03]], [[-.5, -.02], [0, .12], [.45, -.03]]), m = { p: [], n: [], uv: [], i: [] };
      for (let k = 0; k <= seg; k++) { const a = (k % seg) / seg * TAU, R = 2.12 + .22 * Math.sin(a * 2 + 1) + .15 * Math.sin(a * 5) + .12 * noise(Math.sin(a) * 3, 1, Math.cos(a) * 3, 6), hi = 1 + .6 * Math.cos(a) + .35 * noise(Math.sin(a) * 4, 2, Math.cos(a) * 4, 7), wd = 1 + .4 * noise(Math.sin(a) * 5, 3, Math.cos(a) * 5, 8); for (const [q, y] of prof) { const rr = R - q * wd; m.p.push(Math.sin(a) * rr * .9, y > 0 ? y * Math.max(.35, hi) * (1 + .3 * noise(a * 9, q * 5, 0, 4) * (l ? 0 : 1)) : y, Math.cos(a) * rr * .87); m.n.push(0, 1, 0); m.uv.push(0, 0); } }
      const n = prof.length; for (let k = 0; k < seg; k++) for (let j = 0; j < n - 1; j++) { const v = k * n + j; m.i.push(v, v + n, v + n + 1, v, v + n + 1, v + 1); }
      const s = new Shape(); s.add(boxUV(normals(weld(m), 50)), 'salt', { tint: (x, y, z) => { const q = hyp(x, z); return mul3(mix3([1.2, 1.18, 1.14], [1.0, .8, .72], smooth(2.2, 1.6, q) * .7), lerp(.82, 1.05, smooth(0, .16, y))); } }); return s; }, s = make(0).shade({ reach: .4, dark: .5 });
    return [s, dye(make(1), s, .15), dye(make(2), s, .3)];
  };

  /* ---------- drifts ---------- */
  // A drift eight metres long that lies along a wall: its back at z = -1.15 stands upright against the stone, it slopes to +z
  // and runs out at both ends. prof(x): how high, how far out.
  const bank = (long, high, deep, seed, count, cell) => { const f = (x, y, z) => { const u = x / long * 2 - .16, e = smooth(1.17, .1, u > 0 ? u * 1.38 : -u), w = 1 + .22 * noise(x * 9 / long, 1, 0, seed), h = high * Math.pow(e, .72) * w * (1.04 + .1 * Math.cos(x * 13 / long + seed)), d = deep * (.35 + .65 * e) * (1 + .25 * noise(x * .7, 5, 0, seed + 1)), t = clamp((z + deep / 2) / d), top = h * Math.pow(1 - t, 1.7) * (1 + .1 * smooth(.05, .2, t) * smooth(.45, .2, t)) + .075 * high * Math.sin((z * 1.0 + .35 * Math.sin(x * 11 / long + seed)) * 11 / deep + noise(x * .8, 0, z, seed) * 3) * smooth(0, .2, t) * smooth(1, .7, t) * e + .09 * high * fbm(x * 14 / long, 0, z * 4 / deep, seed, 2) * e; return Math.max((y - top + .015) * .72, -z - deep / 2, Math.abs(x) - long / 2); }; return solid(f, [-long / 2 - .1, -.1, -deep / 2 - .1], [long / 2 + .1, high * 1.5, deep / 2 + .5], cell, count, { error: .03 }); };
  parts.salt_bank = () => lump(bank(8, 1.4, 2.3, 3, 440, .09), saltTint(7, 1.2, { ochre: .35 }), [130, 40], { reach: 1, near: .25, dark: .45 });
  parts.salt_drift_small = () => lump(bank(2.6, .5, 1.1, 9, 120, .045), saltTint(9, .5, { ochre: .3 }), [44, 16], { reach: .5, near: .15, dark: .5 });

  /* ---------- things that stand ---------- */
  parts.salt_mushroom = () => {
    const f = (x, y, z) => { const b = blister(x, y, z, .3, 12), stem = S.blend(.2, S.limb([0, 0, 0], [.05, 1.0, -.03], .3, .2), S.ellipsoid([.62, .16, .58], [0, .02, 0])), cap = S.blend(.16, S.ellipsoid([.78, .3, .72], [.04, 1.24, 0]), S.ellipsoid([.42, .22, .4], [-.24, 1.4, .1]), S.ellipsoid([.34, .2, .36], [.36, 1.34, -.16])), d = S.blend(.1, stem, cap)(x, y, z); return Math.max(d - b * .15 * smooth(.02, .35, y), y < 1.08 && hyp(x, z) > .34 ? (1.02 - y) * .5 * (y > .5 ? 1 : -9) : -9); };
    return lump(solid(f, [-1.2, -.06, -1.2], [1.2, 1.9, 1.2], .045, 300, { error: .2 }), (x, y, z, nx, ny, nz) => mul3(saltTint(13, 1.3, { ochre: .8 })(x, y, z, nx, ny, nz), ny < -.3 ? .7 : 1), [96, 32], { reach: .8, dark: .3 });
  };
  parts.salt_boulder = () => { const f = (x, y, z) => S.blend(.15, S.ellipsoid([.72, .6, .62], [0, .34, 0]), S.ellipsoid([.4, .36, .42], [.45, .3, .3]), S.ellipsoid([.36, .3, .34], [-.42, .5, -.25]))(x, y, z) - blister(x, y, z, .34, 22) * .15; return lump(solid(f, [-1.3, -.06, -1.2], [1.3, 1.4, 1.2], .05, 210, { error: .2 }), saltTint(23, .9, { ochre: .5 }), [80, 26], { reach: .7, more: s => cubes(s, [[.5, .62, .3, .2, 1], [.72, .42, .45, .15, 2], [-.52, .72, .1, .17, 3], [-.1, .9, .1, .13, 4], [.1, .3, .72, .2, 5]]) }); };
  // Pillars. Somebody turned round to look, and stayed. Only the outline says so: a bowed head, a shoulder, a hem; no face.
  // Rain has cut flutes down them and the brine, year after year, a shelf round them here and there. calm: 0..1 about the head.
  const layered = (d, x, y, z, seed, flute, calm) => {
    if (d > .8) return d; const a = Math.atan2(x, z), q = 1 - calm, s = y * 1.75 + noise(x * .9, y * .4, z * .9, seed) * .7, saw = s - Math.floor(s), ledge = smooth(0, .75, saw) * smooth(1, .9, saw), where = smooth(-.15, .45, noise(x * .7, y * .8, z * .7, seed + 1));
    return d - .13 * ledge * where * q + flute * Math.pow(.5 + .5 * Math.sin(a * 7 + noise(x * .8, y * .45, z * .8, seed + 2) * 4), 3) * lerp(.5, 1, q) - blister(x, y * .55, z, .42, seed + 3) * .13 * lerp(.4, 1, q);
  };
  parts.salt_pillar_a = () => {
    const robe = S.blend(.35, S.limb([0, 0, -.05], [.06, 2.5, 0], .9, .52), S.limb([.06, 2.4, 0], [.02, 3.35, .06], .54, .42), S.ellipsoid([1.25, .5, 1.15], [0, .05, .1]), S.ellipsoid([.5, .85, .45], [.62, .5, -.35])), arms = S.blend(.16, S.limb([-.4, 3.32, .04], [.44, 3.42, -.02], .24, .27), S.limb([-.46, 3.2, .1], [-.36, 2.55, .36], .2, .16), S.limb([.5, 3.3, 0], [.6, 2.45, .2], .22, .18)), head = S.blend(.16, S.limb([.0, 3.5, .0], [-.03, 4.05, .1], .29, .24), S.ellipsoid([.3, .36, .34], [-.05, 4.2, .2]));
    const f = (x, y, z) => layered(S.blend(.2, S.blend(.18, robe, arms), head)(x, y, z), x, y, z, 31, .1, .75 * smooth(3.6, 4.1, y));
    return lump(solid(f, [-1.8, -.1, -1.7], [1.8, 5.2, 1.8], .07, 1600, { error: .02 }), saltTint(33, 4, { ochre: .8 }), [440, 140], { reach: 1.1, dark: .26, near: .13, far: .06, more: s => cubes(s, [[.95, .35, .75, .3, 1], [1.2, .2, .55, .2, 2], [-.9, .3, .9, .22, 6]]) });
  };
  parts.salt_pillar_b = () => {                     // seven metres, its weight on one side, its hem trailing toward -x; the head looks back that way
    const robe = S.blend(.4, S.limb([.3, 0, -.05], [.3, 3.6, -.05], 1.15, .66), S.limb([.3, 3.6, -.05], [.12, 5.2, 0], .66, .46), S.limb([-.3, .5, .1], [-1.5, .1, .15], .85, .5), S.limb([-.5, 2.2, .2], [-1.0, .3, .3], .45, .7), S.ellipsoid([1.7, .55, 1.4], [0, .02, .05])), arms = S.blend(.18, S.limb([-.38, 5.02, .02], [.6, 5.3, -.05], .27, .29), S.limb([-.45, 4.95, .06], [-.72, 3.9, .25], .24, .2), S.limb([.7, 5.2, -.05], [.86, 4.1, .1], .25, .2)), head = S.blend(.18, S.limb([.12, 5.4, 0], [.02, 6.05, .06], .33, .27), S.ellipsoid([.38, .4, .35], [-.12, 6.3, .1]));
    const f = (x, y, z) => layered(S.blend(.22, S.blend(.2, robe, arms), head)(x, y, z), x, y, z, 37, .12, .75 * smooth(5.4, 6, y));
    return lump(solid(f, [-2.5, -.1, -2], [2.5, 7.4, 2.1], .09, 2300, { error: .016 }), saltTint(39, 6, { ochre: .85 }), [600, 160], { reach: 1.4, dark: .26, near: .18, far: .06, more: s => cubes(s, [[1.35, .4, .95, .36, 1], [1.6, .2, .6, .24, 2], [-1.6, .3, .9, .3, 6]]) });
  };

  /* ---------- spray that froze as it flew ---------- */
  // Every thorn points away from the wind: up a little, and toward +z (the south, where the sea was going).
  const thorns = (n, long, wide, seed, rise) => {
    const r = rng(seed), list = []; for (let k = 0; k < n; k++) { const t = r(), x = (r() - .5) * wide * (1 - t * .4), z = -long * .32 + r() * long * .28, L = long * (.3 + .5 * r() * (1 - Math.abs(x) / wide * .8)), up = (.42 + r() * .85) * rise, d = unit([x / wide * .8 + (r() - .5) * .3, up, 1]), y = -.02 + r() * .08; list.push({ L, w: (.05 + L * .034) * (.7 + r() * .6), a: [x, y, z], m: [x + d[0] * L * .55, y + d[1] * L * .55, z + d[2] * L * .55], b: [x + d[0] * L * .98, y + d[1] * L * .8, z + d[2] * L + L * .1], twig: [(r() - .5) * .3, .2 * r(), .42] }); }
    list.sort((p, q) => q.L - p.L);                 // the long ones make the outline: they stay the longest
    const make = l => { const s = new Shape(), fat = by(l, 1, 1.7, 2.7), tint = (L, y0) => (x, y, z, nx, ny) => mul3(mix3([1.0, .95, .88], [1.26, 1.25, 1.2], smooth(y0, y0 + L * .5, y + z * .4)), lerp(.86, 1.06, smooth(-.5, .8, ny)));
      list.slice(0, by(l, n, Math.round(n * .5), Math.round(n * .22))).forEach(({ L, w, a, m, b, twig }, k) => { s.add(l ? needle(a, b, w * fat) : needle(a, b, w, m, w * .58), 'salt', { tint: tint(L, a[1]) }); if (l < 1 && k % 3 === 0) { const q = [0, 1, 2].map(j => lerp(a[j], m[j], .8)); s.add(spike(q, q.map((v, j) => v + twig[j] * L), w * .5), 'salt', { tint: tint(L, a[1]) }); } });
      s.add(boxUV(warp(weld(lathe(by(l, [[1, -.02], [.6, .11], [0, .17]], [[1, -.02], [0, .15]]), by(l, 9, 6, 4))), (x, y, z) => [x * wide * .55, y * long * .5, z * long * .36 - long * .12])), 'salt', { tint: SALT }); return s; };
    const s = make(0).shade({ reach: long * .3, dark: .42 }); return [s, dye(make(1), s, .12), dye(make(2), s, .3)]; };
  parts.salt_thorns_low = () => thorns(22, 1.8, 1.5, 5, 1.2);
  parts.salt_thorns = () => thorns(56, 3.6, 2.7, 6, 1.75);
  // A bush that brine climbed until only salt was left: each twig a string of clots, furred with needles.
  parts.salt_tree = () => { const r0 = rng(17), twigs = []; for (let k = 0; k < 9; k++) { const a = k * 2.4 + r0() * .5, t = .3 + .7 * Math.sqrt((k + .5) / 9), L = 1.45 - t * .45 + r0() * .25, dir = [Math.sin(a), Math.cos(a)], P = u => [dir[0] * t * L * .62 * Math.pow(u, 1.25), L * u * (1 - .1 * u) - .03, dir[1] * t * L * .62 * Math.pow(u, 1.25)]; twigs.push({ P, L, a, w: .044 + r0() * .02 }); }
    const make = l => { const s = new Shape(), r = rng(2), tint = (x, y, z, nx, ny) => mul3(mix3([1.0, .9, .8], [1.26, 1.24, 1.2], smooth(.05, .7, y + ny * .15)), 1); for (const { P, L, a, w } of twigs) {
      const n = by(l, 4, 2, 1), pts = Array.from({ length: n + 1 }, (_, k) => { const u = k / n, p = P(u); return [...p, k === n ? .012 : w * by(l, 1, 1.4, 2.6) * (k % 2 ? 1.75 : .8) * (1.1 - .35 * u)]; }); s.add(tube(pts, 3, { cap: false }), 'salt', { tint });
      for (let k = 0; k < by(l, 5, 3, 0); k++) { const u = .35 + .65 * (k + r()) / by(l, 5, 3), p = P(u), b = a + (r() - .5) * 4, q = L * (.1 + r() * .14) * by(l, 1, 1.5); s.add(spike(p, [p[0] + Math.sin(b) * q, p[1] + q * (.3 + r() * .8), p[2] + Math.cos(b) * q], by(l, .026, .045)), 'salt', { tint: [1.28, 1.26, 1.22] }); } } s.add(spill(.6, .15, by(l, 8, 5, 4), 6), 'salt', { tint: SALT }); return s; }, s = make(0).shade({ reach: .5, dark: .42 }); return [s, dye(make(1), s, .1), dye(make(2), s, .25)]; };
  // Hangs from an arch or a hull, its origin where it holds on: a crust along the edge, and from it blades and needles.
  parts.salt_curtain = () => { const make = l => { const s = new Shape(), r = rng(9), n = by(l, 26, 13, 6), tint = (x, y, z, nx, ny) => mul3(mix3([1.22, 1.2, 1.15], [.98, .92, .86], smooth(-.4, .0, y) * .6), .95); for (let k = 0; k < n; k++) { const t = (k + .5) / n, x = lerp(-1.15, 1.15, t) + (r() - .5) * .08, z = (r() - .5) * .22, L = (.45 + 1.75 * Math.pow(Math.abs(Math.sin(t * 6.1 + .7)), 1.6) * (.55 + r() * .55)) * (1 - .35 * Math.abs(t - .5)), w = (.045 + L * .024) * by(l, 1, 1.6, 2.8);
      { const e = [x + (r() - .5) * .06, -L, z + (r() - .5) * .06]; s.add(l > 1 ? needle([x, .02, z], e, w) : needle([x, .02, z], e, w * 1.3, [x + (r() - .5) * .03, -L * .45, z], w * .72), 'salt', { tint }); } }
    s.add(boxUV(warp(weld(tube(Array.from({ length: by(l, 13, 6, 3) }, (_, k, n = by(l, 12, 5, 2)) => [lerp(-1.25, 1.25, k / n), -.02, .02 * Math.sin(k * 2), (k && k < n ? .15 + (l ? 0 : .05 * Math.sin(k * 2.4)) : .03)]), by(l, 6, 4, 4))), (x, y, z) => [x, y > 0 ? y * .4 : y * (1 + .5 * noise(x * 3, 1, z * 3, 5)), z], 70)), 'salt', { tint: SALT }); return s; }, s = make(0).shade({ reach: .5, dark: .45, ground: false }); return [s, dye(make(1), s, .12), dye(make(2), s, .3)]; };
}

/* ================================================================ the salt workers' things */
{
  // A squared timber from a to b, w wide and h thick, its boards' grain along it.
  const beam = (a, b, w, h, { roll = 0, taper = 1, side = null } = {}) => { const d = unit(sub(b, a)), s0 = side || (Math.abs(d[1]) > .95 ? [1, 0, 0] : [0, 1, 0]); let u = unit(cross(s0, d)), v = cross(d, u); if (roll) { const c = Math.cos(roll), e = Math.sin(roll), u2 = u.map((q, k) => q * c + v[k] * e); v = v.map((q, k) => q * c - u[k] * e); u = u2; }
    const m = { p: [], n: [], uv: [], i: [] }, L = hyp(...sub(b, a)), P = [[a, 1], [b, taper]].map(([p, k]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map(q => p[q] + u[q] * i * w / 2 * k + v[q] * j * h / 2 * k))), off = (a[0] * 1.3 + a[1] * .7 + a[2] * 1.9 + 50) % 2;
    const quad = (pts, n, uv) => { const o = m.p.length / 3; pts.forEach((p, k) => { m.p.push(...p); m.n.push(...n); m.uv.push(...uv[k]); }); m.i.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    const N = [v.map(q => -q), u, v, u.map(q => -q)], W = [w, h, w, h]; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; quad([P[0][k], P[0][j], P[1][j], P[1][k]], N[k], [[off, 0], [off + W[k], 0], [off + W[k], L], [off, L]]); } quad([P[0][3], P[0][2], P[0][1], P[0][0]], d.map(q => -q), [[off, 0], [off + w, 0], [off + w, h], [off, h]]); quad(P[1], d, [[off, 0], [off + w, 0], [off + w, h], [off, h]]); return m; };
  // Bleached grey wood, white where brine dried on it, brown where iron wept.
  const wood = (seed, high = 1, k = 1) => (x, y, z, nx, ny) => { const a = noise(x * 1.7 + seed, y * 1.7, z * 1.7, seed), salt = smooth(high * .5, 0, y + .15 * a) * .8 + smooth(.5, 1, ny) * .3; return mul3(mix3(mix3([1.95, 1.88, 1.76], [1.5, 1.38, 1.24], smooth(-.2, .5, a)), [2, 1.98, 1.92], clamp(salt)), k); };
  const IRON = (x, y, z) => mix3([1.0, .82, .7], [.7, .6, .56], smooth(-.3, .4, noise(x * 5, y * 5, z * 5, 3)));
  // salt on a post's foot, or anywhere a little of it caught
  const collar = (s, x, z, r, h, l, seed) => { if (l < 2) s.add(spill(r, h, by(l, 7, 4), seed), 'salt', { at: [x, 0, z], tint: SALT }); };

  // Two boards on edge, pegged, banked with salt on both sides: one side of a drying pan. Joins its own kind end to end.
  parts.pan_edge = () => {
    const tint = wood(3, .3), make = l => { const s = new Shape(); if (l < 2) { for (const [a, b, h, y, lean] of [[-4, -1.36, .36, .19, .012], [-1.34, 1.28, .34, .17, -.02], [1.3, 4, .36, .19, .008]]) s.add(beam([a, y, lean], [b, y + lean * .6, -lean], .06, h, { side: [0, 1, 0] }), 'planks', { tint }); for (const x of by(l, [-3.4, -1.35, .4, 1.29, 3.3], [-3.4, .4, 3.3])) s.add(beam([x, -.05, x % 1 > 0 ? .07 : -.07], [x + .02, .44, x % 1 > 0 ? .07 : -.07], .08, .07), 'planks', { tint: (...a) => mul3(tint(...a), .9) }); } else s.add(beam([-4, .18, 0], [4, .18, 0], .07, .36, { side: [0, 1, 0] }), 'planks', { tint });
      const m = { p: [], n: [], uv: [], i: [] }, n = by(l, 16, 7, 2); for (const g of [-1, 1]) { const o = m.p.length / 3; for (let k = 0; k <= n; k++) { const x = lerp(-4, 4, k / n), end = k === 0 || k === n, w = end ? .3 : .3 + .16 * noise(x * 1.2, g, 0, 6), h = end ? .18 : .18 + .09 * noise(x * 1.5, g, 4, 7); m.p.push(x, h, g * .03, x, h * .35, g * w * .55, x, -.02, g * w); for (let q = 0; q < 3; q++) { m.n.push(0, 1, 0); m.uv.push(0, 0); } } for (let k = 0; k < n; k++) for (let e = 0; e < 2; e++) { const v = o + k * 3 + e; g > 0 ? m.i.push(v, v + 1, v + 4, v, v + 4, v + 3) : m.i.push(v, v + 4, v + 1, v, v + 3, v + 4); } }
      s.add(boxUV(normals(m, 60)), 'salt', { tint: (x, y, z) => mul3([1.2, 1.18, 1.13], lerp(1.02, .84, smooth(.0, .2, y))) }); return s; }, s = make(0).shade({ reach: .4, dark: .5 }); return [s, dye(make(1), s, .2), dye(make(2), s, .4)];
  };
  // The gate between two pans: planks in a grooved frame, drawn up by a wooden screw with a wheel to turn it.
  parts.salt_sluice = () => {
    const tint = wood(7, .8), make = l => { const s = new Shape(), T = (k = 1) => (...a) => mul3(tint(...a), k), low = l > 1;
      for (const g of [-1, 1]) { s.add(beam([g * .78, -.05, 0], [g * .76, 1.44, .02], .2, .18), 'planks', { tint: T() }); if (!low) { s.add(beam([g * 1.02, -.05, -.02], [g * .86, .95, 0], .1, .1), 'planks', { tint: T(.85) }); } s.add(beam([g * .86, .26, 0], [g * 1.62, .22, .02 * g], .07, .56, { side: [0, 1, 0] }), 'planks', { tint: T(.95) }); if (l < 1) s.add(beam([g * 1.5, -.05, .08], [g * 1.52, .6, .07], .1, .1), 'planks', { tint: T(.9) }); }
      // (the head beam lies on the posts and ends with them: nothing here may stand out into a cross)
      s.add(beam([-.87, 1.5, .01], [.87, 1.53, .01], .3, .15, { side: [0, 1, 0] }), 'planks', { tint: T(1.05) });
      // the gate itself, drawn half up; the water stopped long ago
      const n = by(l, 5, 1, 1); for (let k = 0; k < n; k++) { const w = 1.32 / n, x = -.66 + w * (k + .5); s.add(beam([x, .3 + (n > 1 ? .025 * Math.sin(k * 4) : 0), 0], [x, 1.12 + (n > 1 ? .03 * Math.sin(k * 7) : 0), 0], w * .96, .055, { side: [0, 0, 1] }), 'planks', { tint: T(.78 + .1 * Math.sin(k * 5)) }); } if (l < 1) for (const y of [.48, .95]) s.add(beam([-.64, y, .045], [.64, y + .02, .045], .035, .09, { side: [0, 1, 0] }), 'iron', { tint: IRON });
      s.add(tube([[0, .9, .0, .045], [0, 1.82, .0, .045]], by(l, 6, 4, 3), { cap: false }), 'planks', { tint: T(.8) });
      // the wheel lies flat on the screw: a rim of felloes, five spokes, one of them gone
      const R = .46, Y = 1.8, m = put(tube(Array.from({ length: by(l, 13, 9, 6) + 0 }, (_, k, q = by(l, 12, 8, 5)) => [Math.sin(k / q * TAU) * R, 0, Math.cos(k / q * TAU) * R, .034]), 4, { cap: false }), { scale: [1, 1.2, 1], at: [0, Y, 0] }); s.add(m, 'planks', { tint: T(1.1) }); if (!low) for (let k = 0; k < 5; k++) if (k !== 3) { const a = k / 5 * TAU + .3; s.add(beam([Math.sin(a) * .03, Y, Math.cos(a) * .03], [Math.sin(a) * R, Y, Math.cos(a) * R], .055, .04), 'planks', { tint: T(1) }); } s.add(lathe([[0, Y - .06], [.09, Y - .05], [.09, Y + .06], [0, Y + .09]], by(l, 6, 4, 3)), 'iron', { tint: IRON });
      for (const [x, z, r, h] of [[-.82, .1, .5, .3], [.85, -.1, .55, .34], [1.5, .1, .35, .2], [-1.5, 0, .38, .22]]) collar(s, x, z, r, h, l, x * 3); return s; }, s = make(0).shade({ reach: .8, dark: .34 }); return [s, dye(make(1), s, .1), dye(make(2), s, .25)];
  };
  // The windpump that lifted brine from pan to pan. Seven sails once; four hang on, of the others only the arms, or less.
  parts.windpump = () => {
    const tint = wood(11, 2.2, .96), H = 6.6, leg = (i, j, y) => { const k = lerp(1.32, .36, y / H); return [i * k + .1 * Math.pow(y / H, 2), y, j * k]; };
    const make = l => { const s = new Shape(), T = (k = 1) => (...a) => mul3(tint(...a), k), r = rng(3), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], W = by(l, .19, .21, .26);
      for (const [i, j] of C) s.add(beam(leg(i, j, -.1), leg(i, j, H), W, W, { taper: .8 }), 'planks', { tint: T() });
      const Y = by(l, [.5, 2.5, 4.4, 6.0], [.5, 2.5, 4.4, 6.0], [2.5]); for (const [n, y] of Y.entries()) for (let e = 0; e < 4; e++) { if (n === 1 && e === 2 && l < 2) continue; const a = C[e], b = C[(e + 1) % 4]; s.add(beam(leg(...a, y), leg(...b, y + .04 * Math.sin(e * 5 + n)), .07, by(l, .14, .15, .2), { side: [0, 1, 0] }), 'planks', { tint: T(.92) }); }
      // one brace a panel; those of the front and of the back climb the same way, so that one never sees them crossed
      if (l < 2) for (let n = 0; n < 3; n++) for (let e = 0; e < 4; e++) { if (n === 0 && e === 2 || n === 1 && e === 0) continue; const up = e < 2 ? 0 : 1, a = C[(e + up) % 4], b = C[(e + 1 - up) % 4]; s.add(beam(leg(...a, Y[n] + .12), leg(...b, Y[n + 1] - .12), .05, .11), 'planks', { tint: T(.85) }); }
      // the cap: a platform, the shaft, a broken tail
      s.add(beam([.1, H + .02, -.62], [.1, H + .02, .62], 1.25, .1, { side: [0, 1, 0], }), 'planks', { tint: T(.9) }); const hub = [.1, 7.0, .98];
      s.add(beam([.1, 7.0, -1.5], [.1, 7.0, 1.0], .2, .2), 'planks', { tint: T(.85) }); for (const z of by(l, [-.4, .42], [-.4, .42], [.0])) s.add(beam([.1, H, z], [.1, 7.0, z], .3, .16), 'planks', { tint: T(.95) });
      s.add(beam([.1, 7.02, -1.35], [.14, 6.7, -2.35], .05, .12), 'planks', { tint: T(.9) }); if (l < 2) s.add(beam([.13, 6.86, -1.9], [.16, 6.72, -2.5], .035, .62, { side: [0, 1, 0] }), 'planks', { tint: T(1.02) });
      s.add(put(lathe([[0, -.16], [.2, -.14], [.24, .04], [.12, .2], [0, .24]], by(l, 8, 6, 4)), { rot: [PI / 2, 0, 0], at: hub }), 'iron', { tint: IRON });
      const R = 2.05, sail = [1, 1, .55, 0, 1, .2, .8]; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + .22 + (k === 4 ? .1 : 0), u = [Math.sin(a), Math.cos(a), 0], len = [1, 1, 1, .32, 1, .95, .9][k] * R, sag = k === 4 ? .22 : 0, P = q => [hub[0] + u[0] * q, hub[1] + u[1] * q, hub[2] + .06 + sag * q * .3]; s.add(beam(P(.1), P(len), by(l, .085, .1, .12), .07, { taper: .7 }), 'planks', { tint: T(.92) }); if (!sail[k]) continue;
        const c = Math.cos(a), e = Math.sin(a), wide = .62, n = by(l, 3, 1, 1), end = lerp(.62, len - .04, sail[k]); for (let q = 0; q < n; q++) { const w = wide / n, o = .07 + w * (q + .5), cut = l ? 1 : 1 - .16 * r() - (q === 2 ? .2 * r() : 0), tw = .22; const A = P(.6), B = P(lerp(.6, end, cut)); for (const p of [A, B]) { p[0] += c * o; p[1] -= e * o; p[2] += o * tw; } s.add(beam(A, B, w * .93, .028, { side: unit([c, -e, tw]), roll: PI / 2 }), 'planks', { tint: T(1.12 - .12 * q) }); } if (l < 1) for (const q of [.8, lerp(.6, end, .72)]) { const A = P(q), B = P(q); B[0] += c * wide; B[1] -= e * wide; B[2] += wide * .22; A[2] += .035; B[2] += .035; s.add(beam(A, B, .06, .03), 'planks', { tint: T(.8) }); } }
      // the pump: a barrel of staves, its rod broken off, a trough; and a ladder that ends halfway
      s.add(lathe([[.2, -.02], [.23, .5], [.2, 1.05], [.15, 1.05], [.14, .85], [0, .85]], by(l, 9, 6, 4)), 'planks', { tint: (x, y, z, nx, ny, nz) => mul3(tint(x, y, z, nx, ny, nz), y > .8 && hyp(x, z) < .16 ? .25 : .85) }); if (l < 1) for (const y of [.25, .8]) s.add(lathe([[.236, y - .03], [.24, y + .03]], 9), 'iron', { tint: IRON });
      if (l < 2) { s.add(beam([.0, .62, .2], [.02, .5, 1.75], .05, .3, { side: [0, 1, 0], roll: PI / 2 }), 'planks', { tint: T(.8) }); for (const g of [-1, 1]) s.add(beam([g * .16, .68, .2], [g * .16 + .02, .57, 1.75], .04, .2, { side: [0, 1, 0] }), 'planks', { tint: T(1) }); s.add(beam([0, 0, 1.55], [0, .5, 1.55], .3, .1, { side: [0, 0, 1] }), 'planks', { tint: T(1) }); }
      if (l < 1) { for (const g of [0, .42]) s.add(beam([1.46 + g * .02, 0, -.25 + g], [.98, 2.9 - g * 1.2, -.2 + g * .95], .06, .06), 'planks', { tint: T(1) }); for (let k = 1; k < 7; k++) { if (k === 4) continue; const t = k / 7.2, x = lerp(1.46, .98, t); s.add(beam([x, 2.9 * t, -.25], [x, 2.9 * t + (k === 5 ? -.14 : 0), .18], .045, .04), 'planks', { tint: T(1.1) }); } }
      for (const [i, j] of C) collar(s, ...[leg(i, j, 0)[0], leg(i, j, 0)[2]], .5, .36, l, i + j * 2 + 4); return s; }, s = make(0).shade({ reach: 1.4, dark: .36 }); return [s, dye(make(1), s, .15), dye(make(2), s, .4)];
  };
  // Left where the day's work stopped: two wooden shovels in a heap, a rake against it.
  parts.salt_tools = () => {
    const tint = wood(17, .1, .95), make = l => { const s = new Shape(), pole = (a, b, r) => s.add(tube([[...a, r], [...b, r * .85]], by(l, 5, 3), { cap: l < 1 }), 'planks', { tint });
      const h = boxUV(warp(weld(lathe(by(l, [[.86, -.02], [.66, .13], [.36, .42], [.12, .57], [0, .6]], [[.86, -.02], [.4, .38], [0, .6]], [[.86, 0], [0, .6]]), by(l, 11, 7, 5))), (x, y, z) => { const k = 1 + .22 * noise(x * 2.4, y * 3, z * 2.4, 6); return [x * k, y > 0 ? y * (1 + .1 * noise(x * 4, 1, z * 4, 2)) : y, z * k]; }, 70)); s.add(h, 'salt', { tint: (x, y) => mul3([1.2, 1.18, 1.13], lerp(.88, 1.03, smooth(0, .3, y))) });
      if (l < 2) { pole([-.2, .42, .12], [-.52, 1.5, .02], .022); s.add(beam([-.16, .3, .13], [-.25, .6, .1], .26, .03, { side: [.3, 0, 1] }), 'planks', { tint }); pole([.16, .45, -.12], [.34, 1.42, -.42], .022); s.add(beam([.33, 1.41, -.41], [.42, 1.74, -.53], .25, .03), 'planks', { tint: (...a) => mul3(tint(...a), 1.1) });
        pole([.98, .06, .62], [-.1, .74, -.55], .02); s.add(beam([.72, .07, .9], [1.26, .06, .4], .05, .13, { side: [0, 1, 0] }), 'planks', { tint }); if (l < 1) for (let k = 0; k < 6; k++) { const t = (k + .5) / 6, x = lerp(.72, 1.26, t), z = lerp(.9, .4, t); s.add(needle([x, .06, z], [x + .03, -.02, z + .04], .018), 'planks', { tint }); } }
      else s.add(beam([-.2, .4, .1], [-.5, 1.5, 0], .07, .05), 'planks', { tint }); return s; }, s = make(0).shade({ reach: .6, dark: .4 }); return [s, dye(make(1), s, .1), dye(make(2), s, .2)];
  };
  // Salt is cut from the crust in slabs like paving and stacked to be carried: courses laid across one another, some slipped.
  parts.salt_blocks = () => {
    const r = rng(23), B = []; for (let c = 0; c < 5; c++) { const n = c < 4 ? 3 - (c > 2) : 1, turn = c % 2; for (let k = 0; k < n; k++) for (let e = 0; e < (c < 3 ? 2 : 1); e++) { if (c === 2 && k === 2 && e === 1) continue; const u = (k - (n - 1) / 2) * .47 + (r() - .5) * .05, v = c < 3 ? (e - .5) * .72 + (r() - .5) * .05 : .1 * (r() - .5); B.push({ at: turn ? [v, c * .2, u * 1.02] : [u, c * .2, v], yaw: (turn ? PI / 2 : 0) + (r() - .5) * .14, w: .44, d: .68, y: .19 }); } } B.push({ at: [1.05, 0, .35], yaw: .5, w: .44, d: .68, y: .19 }, { at: [.98, .13, -.32], yaw: 1.9, w: .44, d: .66, y: .19, tip: -.5 });
    const tint = saltTone(29), make = l => { const s = new Shape(); if (l > 1) { s.add(box(1.38, .8, 1.42), 'salt', { tint }); s.add(box(.48, .2, .7), 'salt', { at: [1.02, 0, .2], rot: [0, .5, 0], tint }); return s; } B.forEach((b, k) => { let m = box(b.w, b.y, b.d); if (l < 1) m = warp(m, (x, y, z) => [x * (1 + .1 * noise(x * 9 + k, y * 9, z * 9, 3)), y * (1 + .08 * noise(x * 7, k, z * 7, 4)), z * (1 + .08 * noise(x * 9, y * 9 + k, z * 9, 5))], 30); if (b.at[1] === 0 || l) { const keep = []; for (let t = 0; t < m.i.length; t += 3) if (m.n[m.i[t] * 3 + 1] > -.8) keep.push(m.i[t], m.i[t + 1], m.i[t + 2]); m = compact({ ...m, i: keep }); } s.add(m, 'salt', { at: b.at, rot: [b.tip || 0, b.yaw, 0], tint: (x, y, z, nx, ny, nz) => mul3(tint(x, y, z, nx, ny, nz), .93 + .07 * Math.sin(k * 5)) }); }); return s; }, s = make(0).shade({ reach: .35, dark: .34 }); return [s, dye(make(1), s, .1), dye(make(2), s, .25)];
  };
  function saltTone(seed) { return (x, y, z, nx, ny) => { const a = noise(x * 2 + seed, y * 9, z * 2, seed); return mix3([1.2, 1.18, 1.13], [.98, .88, .78], smooth(.0, .6, a) * (Math.abs(ny) < .5 ? .8 : .2)); }; }
  // Four metres of walk between the pans, along z, joining its own kind; a board gone, a board sprung.
  parts.salt_walk = () => {
    const tint = wood(31, .0, .97), make = l => { const s = new Shape(), r = rng(8), n = by(l, 13, 7, 1); if (l > 1) { s.add(beam([0, .17, -2], [0, .17, 2], 1.18, .05, { side: [0, 1, 0] }), 'planks', { tint: (...a) => mul3(tint(...a), .85) }); return s; }
      for (const g of [-1, 1]) s.add(beam([g * .42, .1, -2], [g * .42, .1, 2], .1, .11), 'planks', { tint: (...a) => mul3(tint(...a), .7) });
      for (let k = 0; k < n; k++) { if (!l && k === 8) continue; const z = lerp(-2, 2, (k + .5) / n), w = 4 / n, a = (r() - .5) * .07, sp = !l && k === 4; s.add(beam([-.6 - r() * .05, .175 + (sp ? .1 : 0), z - a], [.6 + r() * .05, .175 + (r() - .5) * .02, z + a], w * .9, .035, { side: [0, 1, 0] }), 'planks', { tint: (...q) => mul3(tint(...q), .82 + .22 * r()) }); }
      if (!l) for (const [x, z] of [[-.5, -1.6], [.5, -.3], [-.5, 1.1], [.52, 1.7]]) s.add(beam([x, -.05, z], [x + .01, .33, z + .02], .1, .1), 'planks', { tint }); s.add(spill(.55, .15, by(l, 8, 5), 5), 'salt', { at: [-.55, 0, .3], tint: SALT, scale: [.7, 1, 1.3] }); return s; }, s = make(0).shade({ reach: .4, dark: .45 }); return [s, dye(make(1), s, .12), dye(make(2), s, .3)];
  };
}

/* ================================================================ */
await build(parts);
