// The Folded Town's market square: the mast, the landing, the town hall with its clock, the market hall and what stands on the
// setts. Numbers: public/town/parts-market.js. Where it stands: public/town/places-market.js.
//   node scripts/town/build/market.mjs [part ...]
// Every shape is a function of (Shape, level, dice): 0 near, 1 a street away, 2 from the bus. Nothing here may look like a
// cross against the sky: the mast is braced by single slants, its lamps sit close to its legs, wheels have nine spokes.
import { createRequire } from 'node:module';
import { Shape, box, put, face, extrude, tube, cylinder, lathe, split, normals, rng, clamp, lerp, fbm, smooth, build } from '../../plain/kit.mjs';
import { Town, shell, rooms, lit, done, skin, rail, slat, pane, weathered, plank, framed, downpipe } from '../house.mjs';
import { furnish, glowShades } from '../stuff.mjs';
const P = Town(); createRequire(import.meta.url)('../../../public/town/parts-market.js');
const M = P.MARKET, { PI, sin, cos, abs, min, max, round, floor, hypot, atan2 } = Math, H = PI / 2, TAU = PI * 2;
const blank = () => ({ p: [], n: [], uv: [], i: [] }), times = (a, k) => a.map(v => v * k), mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

/* ---------------------------------------------------------------- colours, drained and wet */
const C = {
  green: [.05, .115, .08], ox: [.26, .045, .03], red: [.34, .055, .035], cream: [.6, .53, .38], ivory: [.72, .67, .54], white: [.6, .58, .52], black: [.03, .032, .035], iron: [.42, .42, .42], zinc: [.52, .55, .56], rust: [.8, .5, .36], brass: [.5, .35, .13], bronze: [.3, .2, .1], copper: [.2, .42, .36], wood: [1.05, .68, .42], pole: [.85, .72, .55], teal: [.06, .16, .16],
  stone: [.66, .61, .5], soot: [.34, .32, .28], concrete: [.52, .52, .48], brick: [.86, .5, .4], tarp: [.16, .24, .2], tarp2: [.34, .3, .2], glass: [.8, .9, 1]
};
const B = (t, x, y, z, w, h, d, layer, tint, o = {}) => t.add(o.bevel ? box(w, h, d, o.bevel) : slat(w, h, d, o.back ?? true), layer, { at: [x, y, z], rot: o.rot, tint, glow: o.glow });
const Pn = (t, x, y, z, w, h, layer, tint, o = {}) => t.add(pane(w, h), layer, { at: [x, y, z], rot: o.rot, tint, glow: o.glow });
const flat = (t, x, y, z, w, d, layer, tint, yaw = 0) => t.add(put(pane(w, d), { at: [0, 0, d / 2], rot: [-H, 0, 0] }), layer, { at: [x, y, z], rot: [0, yaw, 0], tint });
const rod = (t, a, b, r, layer, tint, o = {}) => t.add(tube([[...a, r], [...b, o.r1 ?? r]], o.seg ?? 4, { cap: !!o.cap }), layer, { tint, glow: o.glow });
const pipe = (t, pts, r, layer, tint, seg = 4) => t.add(tube(pts.map(p => [p[0], p[1], p[2], p[3] ?? r]), seg, { cap: false }), layer, { tint });
const turn = (t, prof, seg, x, y, z, layer, tint, o = {}) => t.add(lathe(prof, seg, o), layer, { at: [x, y, z], rot: o.rot, tint, glow: o.glow });
const double = m => { const k = m.p.length / 3, o = { p: [...m.p, ...m.p], n: [...m.n, ...m.n.map(v => -v)], uv: [...m.uv, ...m.uv], i: m.i.slice() }; for (let q = 0; q < m.i.length; q += 3) o.i.push(m.i[q] + k, m.i[q + 2] + k, m.i[q + 1] + k); return o; };
const ring = (r, n, a0 = 0) => Array.from({ length: n }, (_, i) => [cos(a0 + i / n * TAU) * r, sin(a0 + i / n * TAU) * r]);
const wet = (tint, seed = 5, k = .55) => (x, y, z, nx, ny) => { const n = fbm(x * 1.1, y * .9, z * 1.1, seed, 3), foot = 1 - smooth(0, .5, y); return times(tint, (.88 + n * k) * (1 - foot * .4) * (ny > .5 ? 1.12 : 1)); };
const rusty = (tint, seed = 3, k = .5) => (x, y, z) => { const n = smooth(.02, .4, fbm(x * 1.7, y * 1.1, z * 1.7, seed, 3)); return mix(times(tint, .85 + .3 * fbm(x * 5, y * 3, z * 5, seed + 1, 2)), [.36, .19, .11], n * k); };
// Boxes for a list of walls (parts-market.js): the same ones the rules have.
const walls = (s, list, top, at, paint, layer = 'brick') => { for (const w of list) for (const o of P.wallSolids(w, top)) s.add(slat(o.hx * 2, o.h - (o.y0 || 0), o.hz * 2, true), layer, { at: [at.x + o.x, o.y0 || 0, at.z + o.z], tint: paint }); };
const loose = (fn, o = {}) => () => done([0, 1, 2].map(q => { const s = new Shape(); fn(s, q, rng(o.seed ?? 5)); return s; }), { reach: .8, dark: .4, ...o });
const glows = fn => () => [0, 1, 2].map(q => { const s = new Shape(); fn(s, q, rng(5)); return s; });

/* ---------------------------------------------------------------- the mast */
const { MAST } = M, legAt = (i, y) => { const r = MAST.r(y), [x, z] = MAST.legs[i]; return [x * r, y, z * r]; };
// The heights where a ring of struts goes round, closer as it grows thinner. Up to the first one it is open: one walks in.
const RINGS = (() => { const l = [2.95]; while (l[l.length - 1] < 46.9) l.push(l[l.length - 1] + clamp(MAST.r(l[l.length - 1]) * 1.12, 1.35, 3.1)); l[l.length - 1] = 48; return l; })();
// Painted red and white by turns, forty years ago.
const banded = q => (x, y, z) => { const i = floor(y / 7.44), n = smooth(.05, .42, fbm(x * 1.3 + i, y * .8, z * 1.3, 4, 3)), c = i % 2 ? C.white : C.red; return mix(times(c, (q ? .85 : .75) + .45 * fbm(x * 3, y * 2, z * 3, 8, 2)), [.3, .16, .09], n * (q ? .35 : .6)); };
function mast(s, q) {
  const T = { tint: banded(q) }, n = q === 2 ? 4 : 3, thick = q === 2 ? 2.6 : q ? 1.7 : 1, add = (a, b, r) => s.add(tube([[...a, r * thick], [...b, r * thick]], 3, { cap: false }), 'iron', T), Y = q === 2 ? RINGS.filter((_, i) => i % 3 === 0 || i === RINGS.length - 1) : RINGS;
  for (let i = 0; i < 3; i++) s.add(tube([0, ...(q === 2 ? [10, 24, 48] : Y.filter((_, k) => q ? k % 3 === 0 : true))].map(y => [...legAt(i, min(y, 48)), lerp(.105, .05, min(1, y / 48)) * thick]), n === 4 ? 3 : 4, { cap: false }), 'iron', T);
  for (let k = 0; k < Y.length; k++) for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, y = Y[k], a = legAt(i, y), b = legAt(j, y); if (q < 2 || k % 2 === 0) add(a, b, .035); if (k + 1 === Y.length) continue;
    const c = legAt(i, Y[k + 1]), d = legAt(j, Y[k + 1]);
    // low down two slants meet at the middle of the strut above; higher up one goes to and fro
    if (y < 23 && q < 2) { const m = c.map((v, u) => (v + d[u]) / 2); add(a, m, .032); add(b, m, .032); if (!q && y < 13) { const h = (y + Y[k + 1]) / 2, e = legAt(i, h), f = legAt(j, h); add(e, a.map((v, u) => (v + m[u]) / 2), .02); add(f, b.map((v, u) => (v + m[u]) / 2), .02); } }
    else if (k % 2) add(a, d, .03); else add(b, c, .03);
  }
  // the pole on top, thinner and thinner, and the rods of the aerial held off it on slanting stays
  rod(s, [0, 47.4, 0], [0, 52, 0], .07 * thick, 'iron', T.tint, { r1: .04 * thick, seg: q ? 3 : 6 });
  if (q < 2) for (let i = 0; i < 4; i++) { const a = i * 1.7 + .4, x = sin(a) * .62, z = cos(a) * .62, y = 47.9 + i * .72; rod(s, [x, y, z], [x, y + 1.7, z], .022, 'iron', C.zinc, { seg: 3 }); rod(s, [0, y - .1, 0], [x, y + .55, z], .016, 'iron', C.zinc, { seg: 3 }); }
  // two drums that listened to other towns, each on its own side
  for (const [y, i, r, d] of [[30.5, 2, .95, .6], [37.6, 1, .72, .5]]) { const [x, , z] = legAt(i, y), a = atan2(x, z), g = r * .4 + .35, m = q === 2 ? 6 : q ? 9 : 18; s.add(put(lathe([[0, -d / 2], [r * .7, -d / 2], [r, -d * .1], [r, d / 2], [0, d / 2 + .08]], m), { rot: [H, 0, 0] }), 'paint', { at: [x + sin(a) * g, y, z + cos(a) * g], rot: [0, a, 0], tint: rusty([.5, .5, .46], 5) }); if (!q) rod(s, [x, y - .5, z], [x + sin(a) * .3, y - .1, z + cos(a) * .3], .04, 'iron', C.iron); }
  // lamps: a housing at each, dark when one sees it from near
  for (const [y, legs] of MAST.lamps) if (q < 2) for (const [x, z] of legs ? [0, 1, 2].map(i => { const p = legAt(i, y); return [p[0] * 1.14 + sign(p[0]) * .22, p[2] * 1.14 + sign(p[2]) * .22]; }) : [[0, 0]]) { turn(s, [[.0, -.2], [.3, -.2], [.34, -.02], [.05, .02]], q ? 5 : 9, x, y - (legs ? .28 : .43), z, 'iron', C.black); }
  if (q) return;
  // the ladder, up the inside of the north leg; three feeders up another
  const L = y => { const p = legAt(0, y); return [p[0], y, p[2] + .28]; }; for (const e of [-.19, .19]) pipe(s, [2.4, 12, 24, 36, 47].map(y => { const p = L(y); return [p[0] + e, y, p[2]]; }), .018, 'iron', C.zinc, 3);
  for (let y = 2.6; y < 47; y += .42) { const p = L(y); s.add(pane(.38, .035), 'iron', { at: [p[0], y, p[2]], tint: C.zinc }); }
  for (let k = 0; k < 3; k++) pipe(s, [3.2, 8, 15, 23, 30 + k * 3.6].map((y, i) => { const p = legAt(2, y); return [p[0] * .9 + .05 * k, y, p[2] * .9 + .07 * k + (i % 2) * .03]; }), .03 - k * .005, 'cloth', C.black, 3);
  // a floor inside it, half way, where somebody's flask still stands
  const y = 23.4, t = blank(), c = [0, 1, 2].map(i => legAt(i, y)); face(t, [c[0], c[2], c[1]]); s.add(double(t), 'iron', { tint: [.3, .3, .3] }); for (let i = 0; i < 3; i++) rod(s, legAt(i, y + 1), legAt((i + 1) % 3, y + 1), .022, 'iron', C.zinc, { seg: 3 });
}
const sign = v => v < 0 ? -1 : v > 0 ? 1 : 0;
// Its lamps: as large as a barrel, so that they are still red points over the roofs from the far end of the street. (Growing them
// with the distance does not help: a level that differs from the near one is only shown farther off.)
function mastGlow(s, q) {
  for (const [y, legs] of MAST.lamps) for (const [x, z] of legs ? [0, 1, 2].map(i => { const p = legAt(i, y); return [p[0] * 1.14 + sign(p[0]) * .22, p[2] * 1.14 + sign(p[2]) * .22]; }) : [[0, 0]]) {
    const r = legs ? .4 : .62; turn(s, q === 2 ? [[0, -r], [r * .9, 0], [0, r]] : [[0, -r * .7], [r * .8, -r * .4], [r, r * .3], [r * .6, r * .9], [0, r * 1.2]], q === 2 ? 4 : q ? 5 : 9, x, y, z, 'paint', [.62, 0, 0], { glow: .7, hard: 80 });      // (a pure red: anything brighter turns to peach in the lens)
  }
}
/* ---------------------------------------------------------------- its foot */
function base(s, q, r) {
  const con = wet(C.concrete, 3), { CABIN: K, MOTOR: G } = M;
  // the slab: poured in fields, its edge a hand high would trip one, so it is worn flush; drains, plates over the cable trench
  if (q < 2) for (const [x, z, w, d] of [[-4.9, -1.2, 8.9, 8.6], [4.7, -1.2, 10, 8.6]]) flat(s, x, .022, z, w - .06, d, 'concrete', con); else flat(s, 0, .022, -1.2, 19, 8.6, 'concrete', C.concrete);
  for (const [x, z] of MAST.legs) { const X = x * 3.37, Z = z * 3.37; s.add(q === 2 ? slat(.9, .75, .9) : lathe([[.62, 0], [.6, .3], [.36, .8], [0, .82]], 4, { from: PI / 4 }), 'concrete', { at: [X, 0, Z], tint: con }); if (!q) { B(s, X, .78, Z, .42, .07, .42, 'iron', C.rust); for (const e of [-1, 1]) turn(s, [[.03, 0], [.03, .1], [0, .11]], 5, X + e * .15, .84, Z + e * .13, 'iron', C.rust); } }
  // the panel: a steel cupboard with its doors laid open, four holders for fuses, a throw as long as an arm
  const box0 = rusty([.2, .27, .24], 7, .7); B(s, 0, .12, 0, 1.36, 1.78, .44, 'paint', box0, { bevel: q ? 0 : .015 }); B(s, 0, 0, 0, 1.5, .13, .56, 'concrete', con);
  if (q < 2) {
    B(s, 0, 1.9, .03, 1.52, .06, .62, 'paint', box0); Pn(s, 0, .26, .226, 1.2, 1.52, 'paint', [.05, .055, .05]); for (const e of [-1, 1]) s.add(slat(.66, 1.6, .035, true), 'paint', { at: [e * .95, .22, .38], rot: [0, e * -2.1 + (e > 0 ? PI : -PI) + .0, 0], tint: box0 });
    if (!q) {
      for (let i = 0; i < 4; i++) { const x = -.42 + i * .28; B(s, x, .92, .25, .17, .3, .05, 'paint', C.ivory, { bevel: .008 }); for (const y of [.95, 1.14]) B(s, x, y, .29, .07, .05, .04, 'iron', C.brass); }
      B(s, .28, .4, .25, .3, .36, .05, 'paint', [.12, .12, .12]); rod(s, [.28, .56, .28], [.28, .86, .5], .022, 'iron', C.iron, { seg: 5 }); turn(s, [[0, 0], [.05, .02], [.055, .07], [0, .1]], 7, .28, .84, .48, 'paint', C.red, { rot: [.6, 0, 0] });
      for (const [x, y] of [[-.4, 1.5], [-.1, 1.5], [.36, 1.5]]) { s.add(put(lathe([[0, .03], [.09, .03], [.1, 0]], 12), { rot: [H, 0, 0] }), 'paint', { at: [x, y, .24], tint: C.ivory }); B(s, x + .02, y, .276, .012, .07, .004, 'paint', C.black, { rot: [0, 0, -.7] }); }
      for (let i = 0; i < 5; i++) pipe(s, [[-.45 + i * .13, .9, .25], [-.5 + i * .14, .5, .27], [-.4 + i * .1, .28, .25]], .012, 'cloth', times(i % 2 ? C.ox : C.black, 1), 3);
    }
  }
  // the cabin: brick, a flat roof that sweats, sets of valves inside
  const at = { x: K.x, z: K.z }; walls(s, K.walls, K.h, at, q === 2 ? times(C.brick, .55) : weathered(times(C.brick, .78), { h: 2.8, seed: 4 })); B(s, K.x, K.h, K.z, K.w + .5, .2, K.d + .5, 'concrete', con, { bevel: q ? 0 : .02 });
  if (q < 2) {
    for (const e of [-1, 1]) { B(s, K.x, 0, K.z + e * 1.49, 4.04, .12, .08, 'planks', [.12, .09, .07]); B(s, K.x + e * 1.99, 0, K.z, .08, .12, 2.96, 'planks', [.12, .09, .07]); }      // (over the pale line the moon draws along the foot of a thin wall)
    flat(s, K.x, .03, K.z, 4.2, 3.2, 'lino', [.3, .32, .3]); for (const [x, z, w, d] of [[-1.72, -.5, .56, 1.9], [.5, -1.26, 2.2, .46]]) { const X = K.x + x, Z = K.z + z, along = w > d; B(s, X, 0, Z, w, 1.9, d, 'paint', [.13, .16, .15]); const n = along ? 4 : 3; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (along ? w : d) / n, X2 = along ? X + u : X + w / 2 + .005, Z2 = along ? Z + d / 2 + .005 : Z - u, rot = [0, along ? 0 : H, 0]; for (let j = 0; j < (q ? 1 : 3); j++) Pn(s, X2, .2 + j * .56, Z2, .48, .48, 'paint', times([.34, .36, .32], .7 + r() * .5), { rot }); if (!q) for (let j = 0; j < 3; j++) B(s, X2, .36 + j * .56, Z2, .3, .1, .03, 'glass', C.glass, { rot }); } }
    B(s, K.x - .8, .74, K.z + 1.24, 1.24, .06, .52, 'planks', C.wood); for (const e of [-1, 1]) B(s, K.x - .8 + e * .55, 0, K.z + 1.24, .06, .74, .48, 'planks', times(C.wood, .7)); B(s, K.x - .6, .8, K.z + 1.24, .4, .26, .3, 'iron', [.2, .22, .2]); // a set on the table, still listening
    if (!q) { pipe(s, [[K.x - .3, .86, K.z + 1.2], [K.x - .1, .82, K.z + 1.1], [K.x + .05, .84, K.z + 1.2]], .012, 'cloth', C.black, 3); B(s, K.x + 1.62, .02, K.z + 1.3, .62, .04, .3, 'cloth', times(C.tarp2, .9), { rot: [0, .4, 0] }); B(s, K.x + 1.1, 2.12, K.z + 1.73, 1.2, .1, .3, 'concrete', con); }
  }
  // the bridge its cables cross by, from the cabin's roof to the leg, and the bights they hang in
  const a = [K.x + 2.2, 2.9, K.z + .3], b = [-2.75, 3.15, 1.4], dir = [b[0] - a[0], b[2] - a[2]], l = hypot(...dir), yaw = -atan2(dir[1], dir[0]);
  s.add(slat(l, .05, .42, true), 'iron', { at: [(a[0] + b[0]) / 2, 2.98, (a[2] + b[2]) / 2], rot: [0, yaw, 0], tint: C.rust }); if (q < 2) for (let i = 0; i < (q ? 2 : 5); i++) { const k = (i - 2) * .075; pipe(s, [0, .2, .4, .6, .8, 1].map((t, j) => [lerp(a[0], b[0], t) - dir[1] / l * k, 3.06 + (j % 2 ? -.1 - i * .03 : .03) + (j === 0 ? -.2 : 0), lerp(a[2], b[2], t) + dir[0] / l * k]), .033, 'cloth', C.black, q ? 3 : 4); }
  if (!q) for (let i = 0; i < 7; i++) flat(s, -5.0 + i * .74, .034, .42 + sin(i) * .01, .7, .5, 'iron', times(C.rust, .7 + r() * .4), .01 * (r() - .5));
  // the motor in its housing, on a cart's wheels, a drum of oil beside
  const g = rusty([.3, .27, .1], 9, .6), X = G.x, Z = G.z; B(s, X, .42, Z, 2.3, .95, 1.1, 'paint', g, { bevel: q ? 0 : .03 }); B(s, X, 1.36, Z, 2.42, .07, 1.22, 'paint', times([.3, .27, .1], .8)); B(s, X, .3, Z, 2.5, .13, .8, 'iron', C.iron);
  if (q < 2) { for (const e of [-1, 1]) { for (const u of [-.8, .8]) s.add(put(cylinder(.3, .16, q ? 7 : 12), { at: [0, -.08, 0], rot: [H, 0, 0] }), 'cloth', { at: [X + u, .3, Z + e * .56], tint: [.12, .12, .12] }); for (let i = 0; i < (q ? 0 : 7); i++) B(s, X - .7 + i * .16, .62, Z + e * .555, .07, .5, .02, 'iron', [.12, .12, .11]); } rod(s, [X + .7, 1.4, Z], [X + .7, 2.05, Z], .05, 'iron', C.rust, { seg: 5 }); rod(s, [X - 1.2, .36, Z], [X - 2.1, .16, Z], .035, 'iron', C.iron); turn(s, [[.29, 0], [.29, .86], [.25, .88], [0, .86]], q ? 6 : 12, X + 1.75, 0, Z - .1, 'iron', rusty([.24, .09, .06], 3, .8)); }
}
function baseGlow(s, q) {
  const K = M.CABIN, r = rng(3); for (const [x, c] of [[-.52, [1.7, .1, .05]], [.52, [1.5, .75, .15]]]) turn(s, [[0, 0], [.05, .01], [.045, .05], [0, .07]], q ? 4 : 7, x, 1.66, .235, 'paint', c, { glow: .7, rot: [H, 0, 0] }); if (q === 2) { Pn(s, K.x - .75, 1.1, K.z + 1.6, 1.2, .8, 'paint', [1, .6, .3], { glow: .3 }); return; }
  // valves, a dozen behind each slot, some of them out
  for (const [x, z, w, d] of [[-1.72, -.5, .56, 1.9], [.5, -1.26, 2.2, .46]]) { const along = w > d, n = along ? 4 : 3; for (let j = 0; j < 3; j++) for (let i = 0; i < n * 4; i++) { if (r() < .35) continue; const u = (floor(i / 4) - (n - 1) / 2) * (along ? w : d) / n + (i % 4 - 1.5) * .07; Pn(s, K.x + (along ? x + u : x + w / 2 + .03), .38 + j * .56, K.z + (along ? z + d / 2 + .03 : z - u), .034, .06, 'paint', [1.2, .34, .06], { glow: .3, rot: [0, along ? 0 : H, 0] }); } }
  Pn(s, K.x - .6, .86, K.z + 1.24 - .155, .28, .1, 'paint', [1.1, .8, .3], { glow: .5, rot: [0, PI, 0] }); turn(s, [[0, 0], [.04, .03], [.045, .07], [.02, .11]], q ? 5 : 8, K.x, 2.26, K.z, 'paint', [1.5, 1.1, .65], { glow: 1 });
}

/* ---------------------------------------------------------------- the landing */
// White paint of last year on wet setts: a ring with one notch in it, and where the flares go three rings no wider than a hand is long.
function pad(s, q, r) {
  const R = M.PAD.r, n = q === 2 ? 20 : 44, w = .62, gap = .3; const patch = (a0, a1, r0, r1, k, cx = 0, cz = 0, y = .02) => { const m = blank(), p = (a, d) => [cx + sin(a) * d, y, cz + cos(a) * d]; face(m, [p(a0, r1), p(a1, r1), p(a1, r0), p(a0, r0)]); s.add(m, 'paint', { tint: times([.95, .95, .9], k) }); };
  for (let i = 0; i < n; i++) {
    const a = PI + gap + (TAU - gap * 2) * i / n, b = a + (TAU - gap * 2) / n; if (q === 2) { patch(a, b, R - w, R, .75); continue; }
    // (three strips, each worn through in places of its own)
    for (let j = 0; j < 3; j++) { const k = fbm(sin(a) * 2.2 + j, 3, cos(a) * 2.2, 7, 2); if (k < -.32 || r() < .03) continue; const u = r() * .35, e = lerp(a, b, k < -.1 ? u : 0), f = lerp(a, b, k < -.04 ? 1 - r() * .3 : 1); patch(e, f, R - w + j * w / 3, R - w + (j + 1) * w / 3 - (r() < .3 ? .03 : 0), .55 + .4 * clamp(k + .5)); }
  }
  for (const e of [-1, 1]) patch(PI + e * gap - .02, PI + e * gap + .02, R - w, R + .55, .7);     // the notch's two lips
  for (const [x, z] of M.PAD.flares) for (let i = 0; i < 10; i++) if (q || r() > .12) patch(i / 10 * TAU, (i + .92) / 10 * TAU, .3, .42, .6 + r() * .25, x, z);
}

/* ---------------------------------------------------------------- the dry fountain, the empty plinth */
function fountain(s, q, r) {
  const R = M.RIM, st = wet(times(C.stone, .92), 11, .7), prof = [[.3, 0], [.3, .1], [.22, .14], [.2, .52], [.3, .6], [.32, .72], [.26, .78], [-.22, .78], [-.24, .7], [-.18, .66], [-.18, .02]];
  // the floor of it, a step round it cut from one ring of flags: flat, but its edge is dark with wet
  const disc = (r0, r1, y, layer, tint) => { const m = blank(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU, p = (t, d) => [sin(t) * d, y, cos(t) * d]; face(m, r0 ? [p(a, r1), p(b, r1), p(b, r0), p(a, r0)] : [p(a, r1), p(b, r1), [0, y, 0]]); } s.add(m, layer, { tint }); };
  disc(R + .05, 4.72, .024, 'stone', (x, y, z) => times(C.stone, .6 + .3 * fbm(x, 0, z, 4, 3))); if (!q) disc(4.72, 4.79, .021, 'stone', [.1, .1, .09]); disc(0, R - .1, .02, 'concrete', (x, y, z) => mix([.3, .32, .28], [.14, .2, .13], smooth(-.1, .3, fbm(x * .8, 0, z * .8, 6, 3))));
  for (const i of [0, 1, 2, 4, 5, 6]) {
    const a = i / 8 * TAU, b = (i + 1) / 8 * TAU, m = blank(), P2 = (t, [o, y]) => { const d = (R * .924 + o) / cos(abs(t - (a + b) / 2)); return [sin(t) * d, y, cos(t) * d]; }, pr = q === 2 ? [[.3, 0], [.3, .78], [-.2, .78], [-.2, 0]] : q ? prof.filter((_, k) => [0, 3, 5, 6, 7, 10].includes(k)) : prof, n = q ? 1 : 3;
    for (let k = 0; k + 1 < pr.length; k++) for (let j = 0; j < n; j++) { const u = lerp(a, b, j / n), v = lerp(a, b, (j + 1) / n); face(m, [P2(u, pr[k]), P2(v, pr[k]), P2(v, pr[k + 1]), P2(u, pr[k + 1])], abs(pr[k + 1][1] - pr[k][1]) > .02 ? [0, 1, 0] : [0, 0, 1]); }
    for (const [t, e] of [[a, 1], [b, -1]]) if ([3, 7].includes((i + (e > 0 ? 7 : 1)) % 8)) face(m, (e > 0 ? pr.slice() : pr.slice().reverse()).map(p => P2(t, p)));
    s.add(m, 'stone', { tint: st });
  }
  // what is left of the two pieces: stumps, and one stone lying where it fell
  if (q < 2) for (const [x, z, t, w] of [[.9, 4.5, .5, .7], [-.6, -4.75, 1.2, .55], [-1.4, 4.9, .2, .4]]) s.add(split(box(w, .24, .34, .04), .4), 'stone', { at: [x, 0, z], rot: [.06, t, .04], tint: st });
  // the shaft with its four spouts, and a globe of iron that never was a lamp
  const g = rusty([.09, .15, .12], 5, .5); turn(s, q === 2 ? [[.62, 0], [.5, .4], [.3, 1], [.22, 2.2], [.5, 2.4], [0, 2.7]] : [[.62, 0], [.62, .22], [.5, .3], [.46, .8], [.56, .92], [.3, 1.04], [.2, 1.3], [.17, 2.0], [.24, 2.16], [.62, 2.34], [.66, 2.42], [.2, 2.48], [.12, 2.7], [.1, 2.8]], q === 2 ? 5 : q ? 8 : 16, 0, 0, 0, 'iron', g);
  turn(s, [[0, 0], [.2, .06], [.27, .27], [.2, .48], [0, .54]], q === 2 ? 5 : q ? 7 : 14, 0, 2.76, 0, 'iron', g, { hard: 80 });
  if (!q) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .785; pipe(s, [[sin(a) * .42, .66, cos(a) * .42], [sin(a) * .66, .72, cos(a) * .66], [sin(a) * .74, .62, cos(a) * .74]], .035, 'iron', C.brass, 5); }
  if (q < 2) for (let i = 0; i < (q ? 5 : 16); i++) { const a = r() * TAU, d = 1 + r() * 2.5, m = blank(); face(m, [[0, 0, .1], [.045, .012, .02], [.02, 0, -.06], [-.03, .014, -.05], [-.05, 0, .03]]); s.add(m, 'earth', { at: [sin(a) * d, .035, cos(a) * d], rot: [0, r() * 6, 0], scale: .7 + r() * .7, tint: times([1.3, .75, .32], .3 + r() * .5) }); }
}
// Somebody stood here in bronze. The bolts are sheared, his shoes are left, and wet prints go down the step.
function plinth(s, q, r) {
  const st = wet(C.stone, 21, .6); if (q < 2) { flat(s, 0, .024, 0, 5.1, 5.1, 'stone', (x, y, z) => times(C.stone, .55 + .3 * fbm(x * .8, 0, z * .8, 4, 3))); for (let i = 0; i < 4; i++) { const a = i * H; flat(s, sin(a) * 2.58, .021, cos(a) * 2.58, 5.2, .08, 'stone', [.1, .1, .09], a); } }
  if (q === 2) { B(s, 0, 0, 0, 1.96, .5, 1.96, 'stone', times(C.stone, .7)); B(s, 0, .5, 0, 1.5, 1.7, 1.5, 'stone', times(C.stone, .75)); return; }
  const sq = pr => lathe(pr.map(([a, y]) => [a * Math.SQRT2, y]), 4, { from: PI / 4 }); s.add(split(sq([[.98, 0], [.98, .3], [.9, .36], [.84, .5], [.74, .56]]), q ? 9 : .9), 'stone', { tint: st }); s.add(split(sq([[.7, .55], [.68, 1.8]]), q ? 9 : .7), 'stone', { tint: st }); s.add(split(sq([[.68, 1.8], [.74, 1.86], [.88, 1.98], [.9, 2.12], [.84, 2.2], [0, 2.2]]), q ? 9 : .9), 'stone', { tint: st });
  Pn(s, 0, .95, .708, .92, .56, 'stone', times(C.stone, .55)); if (!q) for (let i = 0; i < 5; i++) for (let x = -.38; x < .34;) { const w = .05 + r() * .13; if (r() < .7) Pn(s, x + w / 2, 1.38 - i * .09, .712, w, .022, 'stone', [.16, .15, .13]); x += w + .04; }
  if (q) return; for (const e of [-1, 1]) { const x = e * .16, f = rusty(C.bronze, 4, .25); s.add(normals(warpShoe(), 60), 'iron', { at: [x, 2.2, .04 + e * .05], rot: [0, e * .16, 0], tint: f }); turn(s, [[.06, 0], [.055, .06], [.035, .075], [0, .05]], 7, x, 2.29, -.05 + e * .05, 'iron', [.5, .36, .18]); }
  for (const [x, z] of [[-.4, -.35], [.42, -.3], [.36, .42]]) turn(s, [[.03, 0], [.025, .07], [0, .06]], 5, x, 2.2, z, 'iron', C.rust);
}
function warpShoe() { const m = blank(), o = [[-.05, -.13], [.05, -.13], [.06, 0], [.065, .12], [.04, .2], [-.03, .2], [-.055, .12], [-.05, 0]], h = [.1, .1, .085, .055, .035, .035, .055, .085], n = o.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(m, [[o[j][0], 0, o[j][1]], [o[i][0], 0, o[i][1]], [o[i][0] * .8, h[i], o[i][1] * .92], [o[j][0] * .8, h[j], o[j][1] * .92]].reverse()); } face(m, o.map(([x, z], i) => [x * .8, h[i], z * .92]).reverse()); return m; }

/* ---------------------------------------------------------------- stalls, barrows, bulbs */
// Goods under a tarpaulin: a hump of cloth hanging in points from its ropes, black where the rain has stood in it.
function stall(s, q, r) {
  const n = q === 2 ? 3 : q ? 6 : 13, m = q === 2 ? 2 : q ? 5 : 9, W = 1.32, D = .72, hump = (u, v) => { const x = u * 2 - 1, z = v * 2 - 1, e = max(abs(x) ** 3.2, abs(z) ** 3.2), top = 1.24 + .16 * fbm(x * 2.1, 1, z * 1.6, 31, 2) + .12 * sin(u * 9) * (1 - e), side = smooth(.62, 1, max(abs(x), abs(z))), hang = .3 + .14 * sin((abs(x) > abs(z) ? z : x) * 9.4); return [x * W * (1 + side * .05 + .03 * sin(v * 14)), lerp(top, hang, side ** 1.6), z * D * (1 + side * .1 + .05 * sin(u * 17))]; };
  const g = blank(), V = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) V.push(hump(q === 2 ? i / n : .5 - .5 * cos(i / n * PI), q === 2 ? j / m : .5 - .5 * cos(j / m * PI))); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = V[i * (m + 1) + j], b = V[(i + 1) * (m + 1) + j], c = V[(i + 1) * (m + 1) + j + 1], d = V[i * (m + 1) + j + 1]; face(g, [d, c, b, a]); }
  s.add(normals(g, 50), 'cloth', { tint: (x, y, z) => mix(times(C.tarp, 1.1 + .9 * fbm(x * 1.6, y * 2, z * 1.6, 9, 3)), [.05, .06, .06], .5 * smooth(.9, .5, y)) }); if (q === 2) return;
  for (const x of [-1.05, 1.05]) for (const z of [-.48, .48]) B(s, x, 0, z, .07, .6, .07, 'planks', C.pole); B(s, 0, .5, 0, 2.3, .05, 1.1, 'planks', times(C.pole, .8)); if (q) return;
  for (const x of [-.7, 0, .66]) { const p = []; for (let j = 0; j <= 10; j++) { const h = hump((x / W + 1) / 2, .5 - .5 * cos(j / 10 * PI)); p.push([h[0], h[1] + .018, h[2] * 1.02]); } pipe(s, p, .013, 'cloth', [1.1, .9, .6], 3); }
  for (const [x, z] of [[-1.5, .7], [1.45, -.72]]) { B(s, x, 0, z, .24, .2, .24, 'concrete', C.concrete); rod(s, [x * .87, .42, z * .95], [x, .2, z], .01, 'cloth', [1.1, .9, .6], { seg: 3 }); } B(s, .2, .02, .2, .5, .3, .36, 'planks', times(C.wood, .7), { rot: [0, .2, 0] });
}
// A stand of coats. Under its striped cover they hang as people stand, shoulder to shoulder, and none of them has a head.
function coats(s, q, r) {
  for (const x of [-1.36, 1.36]) for (const [z, y] of [[-.8, 2.15], [1, 2.45]]) rod(s, [x, 0, z], [x, y, z], .032, 'iron', C.zinc, { seg: q ? 3 : 5 }); B(s, 0, .84, .15, 2.62, .05, .98, 'planks', times(C.pole, .9)); if (q < 2) { Pn(s, 0, .1, .645, 2.6, .74, 'cloth', [.12, .13, .2]); Pn(s, 0, .1, -.34, 2.6, .74, 'cloth', [.1, .1, .16], { rot: [0, PI, 0] }); }
  const n = q === 2 ? 1 : 8, at = (x, v) => [x, lerp(2.5, 2.16, v) - .13 * sin(v * PI) - .06 * sin((x + 1.4) * 2.2) ** 2, lerp(1.12, -.92, v)], cols = [[.3, .055, .045], [.95, .88, .7]];
  for (let i = 0; i < n; i++) { const x0 = -1.46 + 2.92 * i / n, x1 = x0 + 2.92 / n, c = q === 2 ? [.6, .42, .34] : cols[i % 2], g = blank(), m = q ? 1 : 4; for (let j = 0; j < m; j++) face(g, [at(x0, j / m), at(x1, j / m), at(x1, (j + 1) / m), at(x0, (j + 1) / m)]); face(g, [[x0, 2.24, 1.14], [(x0 + x1) / 2, 2.16, 1.14], [x1, 2.24, 1.14], at(x1, 0), at(x0, 0)]); s.add(double(g), 'cloth', { tint: (x, y, z) => times(c, .55 + .45 * smooth(-1, 1.1, z)) }); }
  // the rail of coats along the back and one that hangs out in front
  const coat = (x, y, z, yaw, c, h, open) => { const o = q ? [[.2, 0], [.2, h * .6], [.24, h * .9], [.1, h]] : [[.23, 0], [.19, h * .35], [.18, h * .6], [.25, h * .88], [.2, h * .96], [.07, h]]; const g = lathe(o, q ? 5 : 9, { squash: .42, hard: 70 }); s.add(g, 'carpet', { at: [x, y, z], rot: [0, yaw, 0], tint: (a, b, d) => times(c, .6 + .5 * fbm(a * 9, b * 1.4, d * 9, 6, 2) + .25) }); if (!q) for (const e of [-1, 1]) s.add(tube([[e * .22, h * .9, 0, .07], [e * .27, h * .62, .03, .062], [e * .25, h * .36, .07, .055]], 5, { cap: true }), 'carpet', { at: [x, y, z], rot: [0, yaw, 0], tint: times(c, .85) }); void open; };
  if (q === 2) { B(s, 0, .95, -.55, 2.4, 1.1, .3, 'carpet', [.16, .14, .13]); return; } const K = [[.2, .19, .17], [.09, .1, .15], [.24, .16, .1], [.1, .14, .11], [.17, .06, .05], [.26, .24, .2], [.07, .07, .08]];
  for (let i = 0; i < 6; i++) coat(-1.12 + i * .45, .98 + (i % 2) * .06, -.62, (r() - .5) * .5, K[i], 1.06, 0); coat(1.5, .92, 1.12, .5, K[6], 1.3, 1); rod(s, [-1.36, 2.08, -.62], [1.36, 2.08, -.62], .018, 'iron', C.zinc, { seg: 3 });
  if (q) return; for (let i = 0; i < 9; i++) { const x = -1.05 + (i % 5) * .5 + r() * .1, z = .02 + floor(i / 5) * .36; turn(s, [[.15, 0], [.15, .012], [.09, .03], [.085, .1], [.04, .125], [0, .115]], 9, x, .89, z, 'carpet', times(K[(i * 3) % 7], 1.1), { rot: [0, r() * 6, .05], hard: 50 }); }        // hats
}
function barrow(s, q, r) {
  const wood = (x, y, z) => times([.55, .36, .22], .7 + .5 * fbm(x * 3, y * 5, z * 3, 4, 2)); for (const e of [-1, 1]) { s.add(tube([[-1.4, .82, e * .4, .032], [-.9, .7, e * .44, .04], [1.15, .66, e * .44, .04]], q ? 3 : 5, { cap: true }), 'planks', { tint: wood }); if (q < 2) B(s, -.62, 0, e * .4, .06, .66, .06, 'planks', wood); }
  B(s, .16, .68, 0, 1.9, .06, .98, 'planks', wood); for (const e of [-1, 1]) B(s, .16, .74, e * .47, 1.9, .2, .04, 'planks', times([.16, .22, .16], 1)); 
  for (const e of [-1, 1]) { const Z = e * .57, R = .47, n = q === 2 ? 6 : q ? 9 : 18; s.add(put(lathe([[R - .055, -.03], [R, -.035], [R, .035], [R - .055, .03]], n), { rot: [H, 0, 0] }), 'planks', { at: [.45, R, Z], tint: wood }); if (q === 2) { Pn(s, .45, .05, Z, .7, .8, 'planks', times([.5, .33, .2], .5)); continue; } s.add(put(cylinder(.07, .14, q ? 5 : 8), { at: [0, 0, -.07], rot: [H, 0, 0] }), 'iron', { at: [.45, R, Z], tint: C.rust }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2 * e; rod(s, [.45, R, Z], [.45 + cos(a) * (R - .04), R + sin(a) * (R - .04), Z], .016, 'planks', [.4, .27, .17], { seg: 3 }); } }
  // its load, roped under a sack
  const n = q === 2 ? 2 : q ? 4 : 8, m = q === 2 ? 2 : q ? 3 : 5, g = blank(), at = (u, v) => { const x = u * 2 - 1, z = v * 2 - 1, e = max(abs(x), abs(z)); return [.16 + x * .92, .78 + (1 - smooth(.55, 1, e)) * (.36 + .14 * fbm(x * 3, 2, z * 3, 14, 2)) + .06, z * .46]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) face(g, [at(i / n, (j + 1) / m), at((i + 1) / n, (j + 1) / m), at((i + 1) / n, j / m), at(i / n, j / m)]); s.add(normals(g, 50), 'cloth', { tint: (x, y, z) => times(C.tarp2, .9 + .8 * fbm(x * 2, y * 2, z * 2, 3, 3)) }); void r;
}
const SPAN = 24, BULBS = Array.from({ length: 21 }, (_, i) => { const u = (i + .5) / 21; return [(u - .5) * SPAN * .98, -1.6 * (1 - (2 * u - 1) ** 2), [1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0][i]]; });
function bulbs(s, q, glow) {
  if (!glow) { const n = q === 2 ? 4 : q ? 7 : 14; pipe(s, Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [(u - .5) * SPAN, -1.6 * (1 - (2 * u - 1) ** 2), 0]; }), .013, 'iron', C.black, 3); if (q === 2) return; for (const [x, y, on] of BULBS) { turn(s, [[.03, -.09], [.032, 0]], q ? 3 : 5, x, y, 0, 'iron', C.black); if (!on) turn(s, [[0, -.24], [.05, -.19], [.045, -.13], [.024, -.09]], q ? 4 : 6, x, y, 0, 'glass', [.9, .8, .6], { hard: 80 }); } return; }
  BULBS.forEach(([x, y, on], i) => { if (on) turn(s, [[0, -.245], [.055, -.19], [.048, -.13], [.024, -.09]], q ? 4 : 6, x, y, 0, 'paint', [[1.3, .56, .13], [1.3, .3, .07], [1.25, .66, .22]][i % 3], { hard: 80, glow: q === 2 ? .4 : .16 }); });
}
function poleUp(s, q) { const paint = (x, y, z) => times(mix(C.pole, C.green.map(v => v * 4), y < 1.6 ? .8 : 0), .75 + .4 * fbm(x * 8, y, z * 8, 4, 2)); turn(s, [[.33, 0], [.33, .46], [.3, .5], [0, .5]], q === 2 ? 5 : q ? 7 : 12, 0, 0, 0, 'concrete', wet(C.concrete, 8)); rod(s, [0, .4, 0], [.05, 6.85, 0], .062, 'planks', paint, { r1: .045, seg: q ? 3 : 6 }); if (!q) { turn(s, [[.06, 0], [.075, .04], [0, .12]], 6, .05, 6.82, 0, 'iron', C.iron); pipe(s, [[.1, 6.6, 0], [.12, 4, .05], [.09, 1.2, .03], [.2, .5, .1]], .014, 'cloth', C.black, 3); } }

/* ---------------------------------------------------------------- the market hall */
function arcade(s, q, r) {
  const A = M.HALL6, X = A.w / 2, Z = A.d / 2, green = rusty(times(C.green, 1.5), 6, .45), n = A.bays, brick = q === 2 ? times(C.brick, .5) : weathered(times(C.brick, .8), { h: 6, seed: 9, soot: .4 }), rise = A.ridge - A.eaves;
  // the wall behind, and its two ends with their gables
  s.add(skin('x', -5.8, -X, X, 0, A.eaves + .4, 1, .2, [], q ? 9 : 1.7), 'brick', { tint: brick }); s.add(skin('x', -5.8, -X, X, 0, A.eaves + .4, -1, .2, [], q ? 9 : 3), 'brick', { tint: brick });
  for (const e of [-1, 1]) { for (const [z0, z1] of [[-5.8, -2.4], [3.6, 5.8]]) B(s, e * 17.85, 0, (z0 + z1) / 2, .34, A.eaves, z1 - z0, 'brick', brick); B(s, e * 17.85, 3.5, .6, .34, A.eaves - 3.5, 6, 'brick', brick); const g = extrude([[-Z + .1, 0], [Z - .1, 0], [Z - .1, .25], [0, rise + .35], [-Z + .1, .25]], .34); s.add(put(g, { rot: [0, H, 0] }), 'brick', { at: [e * 17.85, A.eaves, 0], tint: brick }); if (q < 2) for (const d of [-1, 1]) { const l = hypot(Z, rise) + .2; s.add(slat(.46, .12, l, true), 'stone', { at: [e * 17.85, A.eaves + .3 + rise / 2 + .03, d * Z / 2], rot: [d * atan2(rise, Z), 0, 0], tint: times(C.stone, .7) }); } if (!q) s.add(put(lathe([[.5, 0], [.62, .02], [.62, .1], [.5, .12]], 14), { rot: [0, 0, -e * H] }), 'stone', { at: [e * 18.02, A.eaves + 1.5, 0], tint: C.stone }); }
  // that wall from the lane behind: piers, a coping, and what the fishmongers had painted there: one behind the other they go to market, and the last has shoes on
  if (q < 2) {
    const back = -X, bk = -6.0, white = [1.5, 1.42, 1.2], on = (pts, tint, d) => { const m = blank(); face(m, pts.map(([x, y]) => [x, y, 0])); s.add(m, 'brick', { at: [0, 0, bk - d], rot: [0, PI, 0], tint: (x, y, z) => times(tint, .62 + .5 * fbm(x * .9, y * .9, 3, 22, 3)) }); };
    B(s, 0, A.eaves + .4, -5.86, A.w, .14, .5, 'stone', times(C.stone, .75)); for (let i = 0; i <= 6; i++) { const x = back + .3 + i * (A.w - .6) / 6; B(s, x, 0, bk - .07, .56, A.eaves + .4, .16, 'brick', brick); B(s, x, 0, bk - .08, .66, .5, .22, 'stone', times(C.stone, .6)); }
    [[-14.6, 1.05], [-9.4, .95], [-3.6, 1.15], [3.0, 1.35]].forEach(([x, k], i) => {
      const y = 2.35 + (i % 2) * .2, N = q ? 10 : 20, ell = (cx, cy, a, b, m = N) => Array.from({ length: m }, (_, j) => [cx + cos(j / m * TAU) * a, cy + sin(j / m * TAU) * b]), body = [[.62, .86, .92], [.95, .62, .42], [.60, .82, .62], [.80, .80, .72]][i];
      on([[x - 1.35 * k, y], [x - 2.25 * k, y + .72 * k], [x - 2.05 * k, y], [x - 2.25 * k, y - .72 * k]], times(body, .8), .012); on(ell(x, y, 1.65 * k, .72 * k), body, .02); on(ell(x + 1.05 * k, y + .2 * k, .2 * k, .2 * k, 10), white, .03); on(ell(x + 1.1 * k, y + .2 * k, .09 * k, .09 * k, 8), [.08, .08, .08], .04); if (q) return;
      for (let j = 0; j < 4; j++) { const g = (u, v) => [x + (u - j * .42) * k, y + v * k]; on([g(.45, .34), g(.39, .34), g(.26, 0), g(.33, 0)], times(body, .45), .03); on([g(.33, 0), g(.26, 0), g(.39, -.34), g(.45, -.34)], times(body, .45), .03); }
      if (i === 3) for (const e of [-.55, .35]) { on([[x + e - .09, y - .62 * k], [x + e - .09, y - 1.32 * k], [x + e + .09, y - 1.32 * k], [x + e + .09, y - .62 * k]], times(body, .9), .02); on(ell(x + e + .14, y - 1.36 * k, .32, .12, 10), [.75, .12, .08], .03); }
    });
  }
  // the shops along the wall: tiles and a slab each, shutters down, one half up
  for (let i = 0; i < n; i++) { const x = (M.colAt(i) + M.colAt(i + 1)) / 2, tile = [[.55, .58, .48], [.26, .42, .36], [.6, .54, .4], [.5, .52, .56], [.34, .2, .14], [.56, .56, .5]][i], up = i === 2 ? 1.1 : 0; if (q === 2) { Pn(s, x, .1, -5.58, 4.9, 3, 'paint', times([.3, .34, .33], .7 + (i % 3) * .16)); continue; }
    s.add(pane(5.5, .95), 'lino', { at: [x, 0, -5.585], tint: tile }); s.add(pane(5.5, 1), 'paint', { at: [x, 3.1, -5.57], tint: times([C.ox, C.green, C.teal, C.ox, C.black, C.green][i], 1.1) }); if (up) Pn(s, x, .95, -5.58, 4.7, up, 'paint', [.02, .02, .022]); const m = blank(), k = q ? 1 : 15, y0 = .95 + up, h = (3.1 - y0) / k; for (let j = 0; j < k; j++) { const y = y0 + j * h, a = q ? 0 : .03; face(m, [[-2.35, y, a], [2.35, y, a], [2.35, y + h, 0], [-2.35, y + h, 0]]); } s.add(m, 'paint', { at: [x, 0, -5.57], tint: wet(times([.3, .36, .36], .8 + r() * .5), i + 3) });
    if (q) continue; for (const e of [-1, 1]) B(s, x + e * 2.6, 0, -5.54, .28, 4.1, .1, 'lino', times(tile, .8), { back: false }); for (let j = 0, u = -1.9; u < 1.8; j++) { const w = .16 + r() * .12; if (r() < .72) Pn(s, x + u, 3.42 + r() * .03, -5.565, w * .38, .34, 'paint', times(C.brass, .5 + r() * .8)); if (r() < .5) Pn(s, x + u + w * .4, 3.42 + (r() < .5 ? .28 : 0), -5.565, w * .7, .07, 'paint', times(C.brass, .5 + r() * .6)); u += w + .14; } }
  // iron: columns with their brackets, a beam on each row, trusses that are one tie and two slants
  for (const z of q === 2 ? [A.cols[0]] : A.cols) { for (let i = 0; i <= n; i++) { const x = M.colAt(i); if ((i === 0 || i === n)) continue; turn(s, q === 2 ? [[.13, 0], [.11, 4.3]] : [[.26, 0], [.26, .3], [.2, .36], [.15, .5], [.12, .62], [.1, 3.3], [.12, 3.34], [.12, 3.42], [.2, 3.66], [.21, 3.74]], q === 2 ? 4 : q ? 5 : 8, x, 0, z, 'iron', green); if (q < 2) for (const e of [-1, 1]) { const p = []; for (let k = 0; k <= (q ? 2 : 6); k++) { const a = k / (q ? 2 : 6) * H; p.push([x + e * (.1 + (1 - cos(a)) * 1.15), 3.3 + sin(a) * 1.05, z, .034]); } s.add(tube(p, q ? 3 : 4, { cap: false }), 'iron', { tint: green }); if (!q) turn(s, [[.2, -.02], [.24, -.02], [.24, .02], [.2, .02]], 7, x + e * .42, 4.06, z, 'iron', green, { rot: [H, 0, 0] }); } } B(s, 0, 4.36, z, A.w - .5, .26, .12, 'iron', green); }
  B(s, 0, 4.36, Z - .02, A.w + .2, .13, .34, 'iron', green); // the gutter
  if (q < 2) for (let i = 1; i < n; i++) { const x = M.colAt(i); B(s, x, A.eaves, 0, .09, .1, A.d - .4, 'iron', green); for (const e of [-1, 1]) { rod(s, [x, A.eaves + .1, e * (Z - .2)], [x, A.ridge - .05, 0], .05, 'iron', C.green, { seg: 3 }); if (!q) rod(s, [x, A.eaves + .05, e * .3], [x, A.eaves + rise * .52, e * Z * .46], .03, 'iron', C.green, { seg: 3 }); } }
  // glass gone black: rows of panes between iron bars; some are out, and there the bars show the sky
  const bays = q === 2 ? 1 : q ? 6 : 24; for (const e of [-1, 1]) for (let j = 0; j < (q ? 1 : 3); j++) for (let i = 0; i < bays; i++) { const gone = !q && r() < .085, k = q ? 1 : 3, x0 = -X + .2 + (A.w - .4) * i / bays, x1 = -X + .2 + (A.w - .4) * (i + 1) / bays, a = j / k, b = (j + 1) / k, P3 = (x, t) => [x, lerp(A.eaves + .16, A.ridge, t) + (q ? 0 : sin(x * 1.7 + t * 5) * .014), e * lerp(Z + .12, .55, t)]; if (gone) continue; const g = blank(); face(g, e > 0 ? [P3(x0, a), P3(x1, a), P3(x1, b), P3(x0, b)] : [P3(x1, a), P3(x0, a), P3(x0, b), P3(x1, b)], [0, 1, 0]); const c = times(C.glass, .7 + r() * .7); s.add(double(g), 'glass', { tint: c }); }
  if (!q) for (const e of [-1, 1]) for (let i = 0; i <= 24; i++) { const x = -X + .2 + (A.w - .4) * i / 24; rod(s, [x, A.eaves + .19, e * (Z + .12)], [x, A.ridge + .03, e * .55], .028, 'iron', times(C.green, 1.2), { seg: 3 }); }
  // the lantern along the ridge, where the heat of the crowd went out
  for (const e of [-1, 1]) { Pn(s, 0, A.ridge, e * .55, A.w - 1.4, .62, 'glass', C.glass, { rot: [0, e > 0 ? 0 : PI, 0] }); if (!q) for (let i = 0; i <= 18; i++) B(s, -X + .9 + (A.w - 1.8) * i / 18, A.ridge, e * .56, .06, .62, .06, 'iron', C.green); }
  for (const e of [-1, 1]) s.add(slat(A.w - 1, .06, .86, true), 'slate', { at: [0, A.ridge + .74, e * .36], rot: [e * .5, 0, 0], tint: [.6, .62, .66] }); for (const e of [-1, 1]) Pn(s, e * (X - .7), A.ridge, 0, 1.1, .8, 'paint', C.green, { rot: [0, e * H, 0] });
  // the slabs under it: marble on brick, what was sold there gone, a block, hooks on a rail
  A.slabs.forEach(([x, z], i) => { B(s, x, 0, z, 2.5, .84, .94, i % 2 ? 'lino' : 'brick', i % 2 ? [.5, .55, .48] : times(C.brick, .7), { back: true }); B(s, x, .84, z, 2.72, .08, 1.12, 'stone', wet([.92, .9, .84], i + 4)); if (q) return; if (i % 3 === 0) { rod(s, [x - 1.2, 2.3, z], [x + 1.2, 2.3, z], .022, 'iron', C.iron, { seg: 3 }); for (const e of [-1, 1]) rod(s, [x + e * 1.2, .9, z], [x + e * 1.2, 2.3, z], .022, 'iron', C.iron, { seg: 3 }); for (let k = 0; k < 7; k++) pipe(s, [[x - 1 + k * .33, 2.3, z], [x - 1 + k * .33, 2.16, z], [x - .97 + k * .33, 2.1, z + .03], [x - .94 + k * .33, 2.15, z + .04]], .009, 'iron', C.zinc, 3); } else { B(s, x + .4, .92, z, .5, .16, .36, 'planks', times(C.wood, .8), { rot: [0, .3, 0] }); B(s, x - .7, .92, z + .1, .34, .3, .24, 'iron', [.4, .44, .44]); } });
  if (q < 2) for (const x of [-12, 0, 12]) { rod(s, [x, 3.3, 2.7], [x, A.eaves + rise * .5, 2.7], .012, 'iron', C.black, { seg: 3 }); turn(s, [[.28, 0], [.12, .12], [.05, .22]], q ? 6 : 12, x, 3.12, 2.7, 'paint', C.green); turn(s, [[.27, .01], [.11, .12], [0, .14]].reverse(), q ? 6 : 12, x, 3.12, 2.7, 'paint', C.ivory); }
}
const arcadeGlow = (s, q) => { for (const x of [-12, 0, 12]) { turn(s, [[0, -.1], [.07, -.05], [.075, .02], [.03, .1]], q ? 5 : 9, x, 3.13, 2.7, 'paint', [1.4, 1, .55], { glow: 1 }); if (q === 2) Pn(s, x, 3, 2.7, .5, .25, 'paint', [1.3, .8, .35], { glow: .7 }); } };

/* ---------------------------------------------------------------- the weighing house */
function weigh(s, q, r) {
  const W = M.WEIGH, br = q === 2 ? times(C.brick, .6) : weathered(times(C.brick, 1.02), { h: 3, seed: 12 }), green = rusty(times(C.green, 1.7), 4, .25), at = { x: 0, z: 0 };
  walls(s, W.walls, W.h, at, br); if (q < 2) { flat(s, 0, .03, 0, 4, 4, 'planks', [.5, .38, .26]); for (const w of W.walls) for (const [m, ow, sill, head, kind] of w[5]) { const x = w[0] === 'x', p = (u, y, o) => ({ at: x ? [m + u, y, w[1] + sign(w[1]) * o] : [w[1] + sign(w[1]) * o, y, m + u], rot: [0, x ? (w[1] > 0 ? 0 : PI) : sign(w[1]) * H, 0] }); if (kind === 'open') { s.add(framed(ow, head - sill, .07, .09, true), 'paint', { ...p(0, sill, .06), tint: green }); s.add(slat(ow + .2, .08, .36, true), 'stone', { ...p(0, sill - .05, .06), tint: C.stone }); if (!q) for (const e of [-1, 1]) s.add(slat(.045, head - sill - .1, .05, true), 'paint', { ...p(e * ow / 6, sill + .05, .06), tint: green }); } if (!q) s.add(slat(ow + .4, .2, .06), 'stone', { ...p(0, head, .13), tint: C.stone }); } }
  // its roof: a slate hat on brackets, a turret for the bell that says a load is weighed
  const R = 2.75, y = W.h, T = 4.3, m = blank(); for (let i = 0; i < 4; i++) { const c = [[-R, y, R], [R, y, R], [R, y, -R], [-R, y, -R]], a = c[i], b = c[(i + 1) % 4], k = .42, u = [a[0] * k / R, T, a[2] * k / R], v = [b[0] * k / R, T, b[2] * k / R]; face(m, [a, b, v, u], [0, 1, 0]); } s.add(q ? m : split(m, 1.3), 'slate', { tint: q === 2 ? [.55, .57, .6] : weathered([.62, .64, .68], { h: 9, seed: 6, foot: 0 }) }); flat(s, 0, y - .01, 0, .01, .01, 'paint', C.cream); { const u = blank(); face(u, [[-R, y - .02, -R], [R, y - .02, -R], [R, y - .02, R], [-R, y - .02, R]]); s.add(u, 'planks', { tint: [.42, .38, .3] }); } for (let i = 0; i < 4; i++) { const a = i * H; B(s, sin(a) * R, y - .1, cos(a) * R, R * 2 + .06, .16, .07, 'paint', green, { rot: [0, a, 0] }); }
  B(s, 0, T - .1, 0, .72, .62, .72, 'paint', green); s.add(lathe([[.66, 0], [.5, .12], [.08, .52], [.05, .72], [0, .76]].map(([a, b]) => [a, b]), 4, { from: PI / 4 }), 'slate', { at: [0, T + .5, 0], tint: [.5, .56, .54] }); if (q < 2) for (let i = 0; i < 4; i++) { const a = i * H; Pn(s, sin(a) * .365, T + .1, cos(a) * .365, .46, .34, 'paint', C.black, { rot: [0, a, 0] }); if (!q) for (let j = 0; j < 4; j++) B(s, sin(a) * .37, T + .12 + j * .085, cos(a) * .37, .46, .03, .05, 'paint', green, { rot: [0, a, 0] }); }
  // the plate before it, that carts were driven on to: two leaves of ribbed iron in a stone kerb laid level
  flat(s, 0, .024, 3.2 + .02, 3.9, 2.2, 'stone', times(C.stone, .55)); for (const e of [-1, 1]) flat(s, e * .87, .032, 3.22, 1.7, 1.9, 'iron', rusty([.34, .34, .34], 5, .7)); if (!q) for (let i = 0; i < 15; i++) flat(s, 0, .037, 2.36 + i * .124, 3.4, .025, 'iron', [.62, .62, .6]);
  if (q === 2) return;
  // the clerk's things: his desk under the window, the great dial, a stove, a stool he left
  B(s, -.5, .82, 1.55, 2.2, .07, .6, 'planks', times(C.wood, .7)); B(s, -.5, 0, 1.6, 2.1, .82, .44, 'planks', times(C.wood, .45)); turn(s, [[.3, 0], [.26, .1], [.2, .86], [.3, .94], [.32, 1.02], [.28, 1.1], [0, 1.1]], q ? 6 : 10, -1.55, 0, -1.5, 'iron', [.2, .2, .2]); if (!q) { rod(s, [-1.55, 1.1, -1.5], [-1.55, W.h, -1.5], .07, 'iron', C.iron, { seg: 6 }); s.add(put(lathe([[0, .06], [.33, .06], [.36, .03], [.36, 0]], 18), { rot: [H, 0, 0] }), 'paint', { at: [.3, 1.5, -1.94], tint: C.ivory }); for (let i = 0; i < 11; i++) { const a = -2.4 + i * .48; Pn(s, .3 + sin(a) * .27, 1.5 + cos(a) * .27 - .02, -1.87, .014, .045, 'paint', C.black); } B(s, .27, 1.38, -1.868, .02, .24, .004, 'paint', C.red, { rot: [0, 0, .5] }); B(s, .3, 0, -1.9, .22, 1.2, .12, 'iron', C.green); turn(s, [[.17, 0], [.17, .04], [0, .05]], 9, .2, .56, .7, 'planks', C.wood); for (let i = 0; i < 3; i++) { const a = i * 2.1; rod(s, [.2 + sin(a) * .2, 0, .7 + cos(a) * .2], [.2 + sin(a) * .1, .57, .7 + cos(a) * .1], .018, 'planks', C.wood, { seg: 3 }); } B(s, -.9, .89, 1.5, .46, .03, .34, 'paint', C.ivory, { rot: [0, .15, 0] }); B(s, .2, .89, 1.56, .2, .16, .2, 'iron', C.brass); } void r;
}
const weighGlow = (s, q) => { turn(s, [[0, -.12], [.06, -.07], [.06, 0], [.02, .06]], q ? 5 : 9, 0, 2.42, .2, 'paint', [1.4, 1, .55], { glow: 1 }); if (!q) rod(s, [0, 2.46, .2], [0, 2.7, .2], .008, 'iron', C.black, { seg: 3 }); if (q === 2) Pn(s, -.35, 1, 1.95, 2, 1.05, 'paint', [1, .6, .26], { glow: .4 }); };

/* ---------------------------------------------------------------- the town hall */
const PLAN = P.HOUSES.get('mark_hall'), F = PLAN.d / 2, STONE = { layer: 'stone', tint: C.stone }, HALL = {
  seed: 14, wall: { layer: 'brick', tint: [.92, .53, .42] }, foot: { layer: 'stone', tint: times(C.stone, .55), h: .7 }, trim: { layer: 'paint', tint: [.62, .6, .52] }, sill: { layer: 'stone', tint: times(C.stone, .85) }, lintel: { layer: 'stone', tint: times(C.stone, .95), kind: 'wedge', doors: false }, door: { layer: 'paint', tint: [.1, .07, .05] }, core: [.17, .14, .1],
  roof: { kind: 'hip', pitch: .5, over: .32, tint: [.56, .6, .64] }, chimneys: [{ x: 6, z: -3, w: 1.5, d: .8, h: .8, pots: 4 }, { x: -4, z: -4, w: 1.2, d: .7, h: .2, pots: 3 }], bars: 1
};
const course = (s, prof, x0, x1, y, z, tint, q, n = 1) => s.add(rail(prof, x0, x1, n), 'stone', { at: [0, y, z], tint });
// (profiles run from the wall over the top to the front and back under)
const CORNICE = (o, h) => [[-.1, h], [o, h * .94], [o, h * .66], [o * .55, h * .5], [o * .4, h * .2], [0, 0]], STRING = [[-.05, .2], [.1, .17], [.1, .06], [0, 0]];
// A rail of turned balusters between dies: from x0 to x1 at z, its foot at y.
function balustrade(s, x0, x1, y, z, h, q, dies = 2, yaw = 0, at = [0, 0, 0]) {
  const t = new Shape(), st = wet(times(C.stone, .95), 5, .4), w = x1 - x0, m = (x0 + x1) / 2; B(t, m, 0, 0, w, .12, .3, 'stone', st); B(t, m, h - .12, 0, w, .13, .32, 'stone', st); for (let i = 0; i < dies; i++) B(t, lerp(x0 + .2, x1 - .2, dies > 1 ? i / (dies - 1) : .5), .1, 0, .4, h + .02, .36, 'stone', st);
  if (q === 2) Pn(t, m, .1, 0, w, h - .2, 'stone', times(C.stone, .5));
  else { const n = round(w / (q ? .66 : .42)); for (let i = 0; i < n; i++) { const x = lerp(x0, x1, (i + .5) / n); B(t, x, .12, 0, .15, h - .22, .15, 'stone', st, { back: false }); if (!q && yaw === 0 && y < 9) B(t, x, .3, 0, .21, .2, .21, 'stone', st, { back: false }); } }
  s.join(t, { at: [at[0], y, z], rot: [0, yaw, 0] });
}
function hall() {
  const list = shell(PLAN, HALL);
  list.forEach((s, q) => {
    const st = q === 2 ? times(C.stone, .75) : weathered(C.stone, { h: 13, seed: 3, foot: .5, soot: .45 }), r = rng(4);
    // the ground floor's face in cut stone, in courses; bands, corners, the crown
    const gf = PLAN.out[0][5].map(h => [h[0], h[1], h[2], h[3]]); s.add(skin('x', F + .06, -15, 15, 0, 5.3, 1, 0, gf, q ? 9 : 1.5), 'stone', { tint: st });
    if (!q) for (let y = .7; y < 5.2; y += .66) for (const [a, b] of spans(-15, 15, gf.filter(h => y > h[2] - .06 && y < h[3] + .06))) Pn(s, (a + b) / 2, y, F + .068, b - a, .045, 'stone', [.13, .125, .11]);
    for (const [y, prof] of [[5.3, CORNICE(.3, .34)], [9.35, STRING], [12.45, CORNICE(.62, .62)]]) { course(s, q === 2 ? [prof[0], prof[1], prof[prof.length - 1]] : prof, -15.02, 15.02, y, F + .02, st, q); if (y > 5.4 || q < 2) for (const e of [-1, 1]) s.add(rail(q ? [prof[0], prof[1], prof[prof.length - 1]] : prof, -F, F, 1), 'stone', { at: [e * 15, y, 0], rot: [0, e * H, 0], tint: st }); }
    if (!q) for (let i = 0; i < 46; i++) B(s, -14.7 + i * .653, 12.22, F + .2, .2, .26, .34, 'stone', times(C.stone, .7), { back: false });
    // the tower's foot and the pavilion stand proud of the front: piers at their corners
    for (const x of [-14.72, -9.6, 9.6, 14.72]) { B(s, x, 0, F + .1, .62, 12.5, .3, 'stone', st, { back: false }); if (q < 2) { B(s, x, 5.25, F + .16, .76, .5, .42, 'stone', st, { back: false }); B(s, x, 11.9, F + .16, .76, .34, .42, 'stone', st, { back: false }); } } if (q < 2) for (const e of [-1, 1]) for (const z of [-8.75, 8.75]) B(s, e * 15.02, 0, z, .26, 12.4, .6, 'stone', st);
    for (const x of [-5.7, -1.85, 1.85, 5.7]) if (q < 2) { B(s, x, 5.7, F + .06, .42, 6.6, .16, 'stone', st, { back: false }); if (!q) { B(s, x, 11.95, F + .1, .56, .34, .24, 'stone', st, { back: false }); B(s, x, 5.7, F + .1, .54, .3, .24, 'stone', st, { back: false }); } }
    // hoods over the windows of the council's floor, and their aprons
    for (const x of [-7.7, -3.65, 0, 3.65, 7.7, 12.15]) { const w = (x > 12 ? 1.9 : 1.2) + .66; if (q < 2) { s.add(extrude([[-w / 2, 0], [w / 2, 0], [w / 2, .1], [0, .52], [-w / 2, .1]], .3), 'stone', { at: [x, 9.08, F + .14], tint: st }); if (!q) for (const e of [-1, 1]) B(s, x + e * (w / 2 - .16), 6.2, F + .05, .2, 2.9, .12, 'stone', st, { back: false }); } }
    // the pavilion's gable, with a shield nobody can read
    { const g = extrude([[-2.9, 0], [2.9, 0], [0, 1.75]], .4); s.add(g, 'stone', { at: [12.15, 13.05, F - .1], tint: st }); if (q < 2) for (const e of [-1, 1]) s.add(slat(3.5, .2, .62, true), 'stone', { at: [12.15 + e * 1.5, 13.05 + .84, F + .02], rot: [0, 0, -e * .543], tint: st }); }
    // over the middle a parapet with a tablet
    balustrade(s, -9.2, 9.2, 13.05, F - .1, .95, q === 0 ? 1 : 2, 4); if (q < 2) { s.add(extrude([[-1.7, 0], [1.7, 0], [1.7, 1], [1.2, 1.2], [.8, 1.75], [-.8, 1.75], [-1.2, 1.2], [-1.7, 1]], .5), 'stone', { at: [0, 13.05, F], tint: st }); s.add(put(lathe([[0, .1], [.3, .1], [.52, .05], [.56, 0]], q ? 8 : 16), { rot: [H, 0, 0] }), 'stone', { at: [0, 13.95, F + .24], tint: times(C.stone, .7) }); }
    // the portico: four columns, what they carry, a balcony on it
    const [c0, z0] = M.COLUMNS[0]; for (const [x, z] of M.COLUMNS) { turn(s, q === 2 ? [[.42, 0], [.34, 5]] : q ? [[.52, 0], [.5, .3], [.42, .4], [.41, 1.7], [.34, 4.6], [.5, 4.85], [.5, 5]] : [[.54, .22], [.54, .3], [.47, .36], [.5, .42], [.44, .5], [.42, .56], [.425, 1.7], [.4, 3], [.345, 4.55], [.38, 4.58], [.38, 4.64], [.35, 4.68], [.46, 4.8], [.46, 4.84]], q === 2 ? 5 : q ? 7 : 12, x, 0, z, 'stone', st, { hard: 45 }); if (!q) { B(s, x, 0, z, 1.1, .22, 1.1, 'stone', st); B(s, x, 4.84, z, .98, .16, .98, 'stone', st); } }
    if (q < 2) for (const e of [-1, 1]) B(s, e * abs(c0), 0, F + .2, .8, 5, .24, 'stone', st, { back: false });
    B(s, 0, 5, (F + z0) / 2 + .24, 12, .52, z0 - F + .5, 'stone', st); course(s, q === 2 ? [[-.1, .3], [.34, .28], [0, 0]] : CORNICE(.34, .36), -6.3, 6.3, 5.5, z0 + .48, st, q); for (const e of [-1, 1]) s.add(rail(q ? [[-.1, .3], [.34, .28], [0, 0]] : CORNICE(.34, .36), -1.42, 1.42, 1), 'stone', { at: [e * 6, 5.5, F + 1.42], rot: [0, e * H, 0], tint: st }); flat(s, 0, 5.8, F + 1.5, 12.2, 3, 'stone', times(C.stone, .5));
    balustrade(s, -5.9, 5.9, 5.84, z0 + .3, .9, q, 4); for (const e of [-1, 1]) balustrade(s, -1.25, 1.1, 5.84, F + 1.42, .9, q ? max(q, 1) : 1, 1, e * H, [e * 5.75, 0, 0]);
    // the steps: the world is flat, so they are flags with worn dark noses, one within the other
    if (q < 2) for (const [w, d, k] of [[14.6, 5, .5], [13.7, 4.4, .62], [12.8, 3.8, .74]]) { const y = .012 + (15 - w) * .008; flat(s, 0, y, F + d / 2 - .1, w, d, 'stone', (x, a, z) => times(C.stone, k * (.8 + .4 * fbm(x * .9, 0, z * .9, 7, 3)))); if (!q) { flat(s, 0, y + .003, F + d - .14, w, .09, 'stone', [.09, .09, .08]); flat(s, 0, y + .004, F + d - .24, w, .07, 'stone', times(C.stone, .95)); } }
    // the fanlight over the doors, the lantern that hangs before it, pipes, a board of notices, sooted glass lamps
    if (q < 2) { s.add(framed(2.7, 1.1, .1, .16), 'paint', { at: [0, 2.42, F + .07], tint: HALL.door.tint }); Pn(s, 0, 2.5, F + .075, 2.5, .95, 'glass', C.glass); if (!q) for (const x of [-.75, -.25, .25, .75]) s.add(slat(.05, .95, .05), 'paint', { at: [x * 1.2, 2.5, F + .09], rot: [0, 0, -x * .16], tint: HALL.door.tint }); for (const x of [-9.05, 9.05]) downpipe(s, { x, z: F + .06, y1: 12.2, r: .06, tint: C.iron }, q); }
    if (!q) { for (const e of [-1, 1]) { B(s, e * 3.6, 4.35, 10.3, .3, .06, .3, 'iron', C.black); rod(s, [e * 3.6, 4.4, 10.3], [e * 3.6, 5, 10.3], .014, 'iron', C.black, { seg: 3 }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rod(s, [e * 3.6 + a * .1, 3.92, 10.3 + b * .1], [e * 3.6 + a * .14, 4.36, 10.3 + b * .14], .01, 'iron', C.black, { seg: 3 }); } B(s, -5.68, 1.2, F + .1, 1.3, 1.1, .07, 'planks', C.wood, { back: false }); for (let i = 0; i < 7; i++) Pn(s, -6.12 + (i % 4) * .29, 1.32 + floor(i / 4) * .46 + r() * .05, F + .142, .2 + r() * .06, .3 + r() * .08, 'paint', times([.62, .58, .46], .7 + r() * .5), { rot: [0, 0, (r() - .5) * .14] }); }
  });
  return done(list, { reach: 2.2, dark: .32 });
}
const spans = (a, b, holes) => { const out = []; let u = a; for (const [m, w] of holes.slice().sort((p, q) => p[0] - q[0])) { if (m - w / 2 > u + .02) out.push([u, m - w / 2]); u = max(u, m + w / 2); } if (b > u + .02) out.push([u, b]); return out; };
function hallLit() {
  const l = lit(PLAN, HALL, { seed: 5, stands: 0, tv: 0, which: (k, [m], up) => up ? m === 0 || abs(m) === 3.65 ? 'curtains' : null : null });
  [l[0], l[2]].forEach((s, q) => { for (const e of [-1, 1]) if (e > 0 || !q) turn(s, [[0, 0], [.05, .03], [.05, .1], [0, .14]], 6, e * 3.6, 4.06, 10.3, 'paint', e > 0 ? [1.5, 1.05, .6] : [.3, .25, .2], { glow: e > 0 ? 1 : 0 }); if (q) for (const x of [-7.7, 7.7, 12.15]) Pn(s, x, 1.1, F - .1, 1.2, 2.4, 'paint', [1, .62, .26], { glow: .3 }); if (q) return; });
  // the shade over the council's table, the bowl in the hall, seen through the open door
  const s = l[0]; turn(s, [[.36, 0], [.16, .2], [.05, .3]], 12, 0, 2.95, -6.05, 'paint', [.1, .24, .15], { glow: .25 }); turn(s, [[0, 0], [.07, .04], [.06, .12], [0, .16]], 7, 0, 2.93, -6.05, 'paint', [1.6, 1.15, .65], { glow: 1 }); rod(s, [0, 3.23, -6.05], [0, 5.2, -6.05], .01, 'iron', C.black, { seg: 3 }); turn(s, [[0, 0], [.3, .08], [.42, .24], [.42, .28]], 12, 0, 3.86, 6.3, 'paint', [1.25, .9, .5], { glow: .7 }); for (const a of [0, 2.1, 4.2]) rod(s, [sin(a) * .4, 4.14, 6.3 + cos(a) * .4], [0, 5.2, 6.3], .008, 'iron', C.brass, { seg: 3 });
  glowShades(l[0], PLAN, { seed: 0 }); return l;
}
/* ---------------------------------------------------------------- its rooms */
const OAK = { layer: 'planks', tint: [.36, .2, .11] }, INSIDE = {
  seed: 14, trim: { layer: 'planks', tint: [.34, .2, .12] }, skirting: { layer: 'planks', tint: [.3, .18, .1] }, ceiling: { layer: 'render', tint: [.62, .56, .44] },
  papers: {
    chamber: { lining: { layer: 'paper', tint: [.3, .1, .08] }, dado: { h: 1.5, ...OAK }, floor: { layer: 'planks', tint: [.42, .28, .18] }, ceiling: { layer: 'planks', tint: [.34, .21, .12] } }, hall: { lining: { layer: 'render', tint: [.62, .56, .42] }, dado: { h: 1.35, layer: 'lino', tint: [.12, .24, .19], rail: [.3, .24, .1] }, floor: { layer: 'lino', tint: [.5, .44, .34] } },
    office: { lining: { layer: 'paint', tint: [.52, .54, .42] }, dado: { h: 1.2, layer: 'paint', tint: [.14, .22, .18] }, floor: { layer: 'lino', tint: [.34, .26, .2] } }, papers: { lining: { layer: 'render', tint: [.5, .48, .4] }, floor: { layer: 'planks', tint: [.4, .3, .2] } }, stair: { lining: { layer: 'brick', tint: [.62, .5, .42] }, floor: { layer: 'stone', tint: times(C.stone, .7) } }, cloaks: { lining: { layer: 'paint', tint: [.5, .5, .42] }, dado: { h: 1.4, layer: 'lino', tint: [.5, .5, .42] }, floor: { layer: 'lino', tint: [.3, .3, .28] } }
  }
};
function dress(s, plan, q) {
  furnish(s, plan, q, 'a', { tints: { armchair: [.2, .04, .03], counter: [.4, .24, .14] } }); const r = rng(8), wood = (x, y, z) => times([.4, .23, .13], .75 + .5 * fbm(x * 2, y * 4, z * 2, 4, 2)); if (q === 2) return;
  // where the council sat: a carpet with a brass edge, dark oak behind it, five backs higher than any man
  flat(s, 0, .04, -6.5, 13.4, 3.9, 'carpet', [.26, .05, .04]); flat(s, 0, .044, -4.52, 13.4, .06, 'iron', C.brass); flat(s, 0, .036, -.6, 2.2, 7.8, 'carpet', [.22, .045, .038]);
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 1.85; B(s, x, 0, -8.52, 1.7, i === 2 ? 4.5 : 3.6, .1, 'planks', wood, { back: false }); if (!q) { B(s, x, i === 2 ? 4.5 : 3.6, -8.48, 1.84, .14, .24, 'planks', wood); Pn(s, x, .3, -8.46, 1.2, i === 2 ? 3.8 : 2.9, 'planks', [.2, .11, .065]); } }
  // the book of names lies open under the lamp; whoever wrote the last one has only just put the pen down
  B(s, 0, .74, -6.02, .84, .05, .56, 'cloth', [.2, .05, .04], { rot: [0, 0, 0] }); for (const e of [-1, 1]) { const m = blank(); for (let i = 0; i < (q ? 1 : 4); i++) { const n = q ? 1 : 4, a = i / n, b = (i + 1) / n, h = t => .8 + .035 * sin(min(1, t * 1.6) * PI * .62) ; const X = t => e * (.005 + t * .39), f = [[X(a), h(a), -5.77], [X(b), h(b), -5.77], [X(b), h(b), -6.27], [X(a), h(a), -6.27]]; face(m, e > 0 ? f : f.reverse()); } s.add(m, 'paint', { tint: [.95, .88, .7] }); }
  if (!q) { for (const e of [-1, 1]) for (let i = 0; i < 13; i++) { if (e > 0 && i > 7) continue; const w = .12 + r() * .16; flat(s, e * .2 - .16 + w / 2 + (e > 0 ? .02 : 0), .842, -6.22 + i * .034, w, .009, 'paint', e > 0 && i === 7 ? [.4, .02, .015] : [.1, .09, .1]); } rod(s, [.34, .85, -5.86], [.5, .87, -5.98], .006, 'planks', C.black, { seg: 3 }); turn(s, [[.04, 0], [.045, .05], [.02, .07], [0, .06]], 7, .58, .74, -6.1, 'glass', [1, 1, 1.2]); }
  // the gallery over the way in: its front, its floor, and hats on the pegs of nobody's coats
  B(s, 0, 2.92, 2.78, 18.5, .2, 1.9, 'planks', wood); B(s, 0, 2.86, 1.84, 18.5, .34, .14, 'planks', times([.4, .23, .13], 1.15)); B(s, 0, 4.02, 1.84, 18.5, .1, .24, 'planks', times([.42, .25, .14], 1.2)); for (let i = 0; i < (q ? 0 : 12); i++) { B(s, -8.5 + i * 1.545, 3.2, 1.84, 1.3, .8, .06, 'planks', wood); } if (q) B(s, 0, 3.2, 1.84, 18.5, .82, .06, 'planks', wood);
  for (const x of [-7.1, -2.5, 2.5, 7.1]) { turn(s, q ? [[.09, 0], [.07, 2.9]] : [[.17, 0], [.17, .1], [.1, .2], [.075, .4], [.065, 2.4], [.08, 2.44], [.16, 2.7], [.18, 2.86]], q ? 5 : 9, x, 0, 1.85, 'iron', [.1, .14, .11]); }
  // the public's pews, each place with its cushion, every one of them turned to the table
  for (const e of PLAN.insides.a) if (e.pew !== undefined) { B(s, e.x, .36, e.z - .02, 6.04, .05, .46, 'planks', wood); B(s, e.x, .1, e.z + .25, 6.1, .84, .05, 'planks', wood); B(s, e.x, .92, e.z + .25, 6.14, .06, .1, 'planks', times([.4, .23, .13], 1.25)); for (const d of [-1, 0, 1]) B(s, e.x + d * 3.02, 0, e.z, .06, d ? .96 : .36, .6, 'planks', wood); if (!q) for (let i = 0; i < 10; i++) if (r() < .86) flat(s, e.x - 2.7 + i * .6, .425, e.z - .03, .5, .38, 'carpet', times([.3, .055, .045], .6 + r() * .6), (r() - .5) * .1); }
  // on every fourth place a hat; up in the gallery one coat that sits straighter than the others
  if (!q) { const hat = (x, y, z) => turn(s, [[.15, 0], [.095, .025], [.085, .1], [0, .118]], 6, x, y, z, 'carpet', times([.2, .18, .16], .5 + r() * .7), { rot: [0, r() * 6, 0], hard: 50 }); for (const e of PLAN.insides.a) if (e.pew !== undefined) for (let i = 0; i < 10; i++) if (r() < .24) hat(e.x - 2.7 + i * .6, .43, e.z - .04); turn(s, [[.2, 0], [.25, .3], [.24, .5], [.1, .62], [.06, .66]], 8, 5.6, 3.35, 2.7, 'carpet', [.07, .07, .08], { squash: .6, hard: 70 }); turn(s, [[0, 0], [.09, .06], [.1, .16], [.05, .24], [0, .25]], 8, 5.6, 3.98, 2.68, 'cloth', [.62, .55, .44], { hard: 80 }); hat(5.6, 4.16, 2.68); }
  // the hall: six who were mayors, each in his frame, and a clock that the one in the tower drives: it stands where that stands
  // (nothing here lies closer than a finger's breadth on what it is fixed to: a part of thirty metres has no finer places)
  for (const x of [-6.1, -4.5, -2.9, 2.9, 4.5, 6.1]) {
    if (q) { Pn(s, x, 2.2, 3.93, 1.1, 1.5, 'paint', [.07, .055, .04]); continue; } B(s, x, 2.2, 3.94, 1.12, 1.52, .07, 'planks', [.5, .32, .14], { back: false }); Pn(s, x, 2.3, 3.995, .92, 1.32, 'paint', (a, b) => times([.075, .06, .045], .6 + .8 * smooth(1.2, .2, hypot(a - x, b - 3.1)))); if (x === -2.9) continue;   // (one of them has gone out of his picture)
    const face1 = blank(), coat1 = blank(); face(face1, ring(1, 9).map(([a, b]) => [a * .13, 3.16 + b * .18, 0])); face(coat1, [[-.4, 2.31, 0], [.4, 2.31, 0], [.36, 2.72, 0], [.12, 2.93, 0], [-.12, 2.93, 0], [-.36, 2.72, 0]]); s.add(coat1, 'paint', { at: [x, 0, 4.012], tint: [.03, .028, .03] }); s.add(face1, 'paint', { at: [x + (r() - .5) * .05, 0, 4.028], tint: (a, b) => mix([.34, .24, .16], [.1, .06, .04], smooth(3.2, 3.02, b)) });
  }
  { s.add(put(lathe([[0, .06], [.34, .06], [.38, .04], [.4, 0]], q ? 9 : 20), { rot: [H, 0, 0] }), 'planks', { at: [1.78, 3.72, 3.92], tint: [.3, .17, .08] }); const g = blank(); face(g, ring(.31, q ? 9 : 20).map(([a, b]) => [a, b, 0])); s.add(g, 'paint', { at: [1.78, 3.72, 4], tint: [.7, .64, .48] }); if (!q) { for (let k = 0; k < 12; k++) s.add(put(pane(.018, .05), { at: [0, .235, 0] }), 'paint', { at: [1.78, 3.72, 4.014], rot: [0, 0, -k * PI / 6], tint: C.black }); for (const [a, l, w] of [[PI / 3, .24, .02], [PI * (2 + 1 / 6) / 6, .15, .032]]) s.add(put(pane(w, l), { at: [0, -.03, 0] }), 'paint', { at: [1.78, 3.72, 4.03], rot: [0, 0, -a], tint: C.black }); } }
  // the clock's room: its weights on their ropes, the pendulum that hangs still
  if (!q) { for (const [x, y] of [[-11.6, 1.5], [-11.1, 2.3]]) { rod(s, [x, y, 5.2], [x, 5.2, 5.2], .016, 'cloth', [1, .82, .6], { seg: 3 }); turn(s, [[0, 0], [.14, .02], [.14, .7], [.05, .76], [0, .8]], 9, x, y - .78, 5.2, 'iron', [.3, .3, .3]); } rod(s, [-12.4, 1.1, 4.4], [-12.4, 5.2, 4.4], .02, 'iron', C.brass, { seg: 4 }); s.add(put(lathe([[0, -.06], [.2, -.03], [.24, 0], [.2, .03], [0, .06]], 12), { rot: [H, 0, 0] }), 'iron', { at: [-12.4, 1, 4.4], tint: C.brass }); for (let i = 0; i < 5; i++) Pn(s, -8 + i * .3, 1.5 + r() * .1, 8.585, .21, .3, 'paint', [.7, .66, .52], { rot: [0, PI, 0] }); }
}
/* ---------------------------------------------------------------- the clock tower, from the eaves up */
function tower(s, q) {
  const st = q === 2 ? times(C.stone, .8) : weathered(times(C.stone, 1.06), { h: 22, seed: 5, foot: 0, soot: .4 }), br = q === 2 ? [.7, .4, .32] : weathered([.92, .53, .42], { h: 12, seed: 7, foot: 0, soot: .3 }), W = 2.65, each = fn => { for (let i = 0; i < 4; i++) { const t = new Shape(); fn(t, i); s.join(t, { rot: [0, i * H, 0] }); } }, slab = (w, y, h, tint = st) => s.add(q ? slat(w, h, w, true) : box(w, h, w, .02), 'stone', { at: [0, y, 0], tint });
  // the shaft: brick between stone corners, two slits a side; a cornice; the stage of the faces; another; a drum of louvres; a dome
  each(t => { t.add(skin('x', W, -W, W, 0, 9.5, 1, 0, [], q ? 12 : 1.6), 'brick', { tint: br }); for (const e of [-1, 1]) { if (q) Pn(t, e * (W - .22), 0, W + .02, .46, 9.5, 'stone', st); else for (let y = 0, i = 0; y < 9.4; y += .44, i++) { const l = i % 2 ? .38 : .58; B(t, e * (W + .02 - l / 2), y, W + .01, l, .4, .07, 'stone', st, { back: false }); } }
    if (q < 2) for (const y of [2.4, 5.7]) { Pn(t, 0, y, W + .02, .62, 1.9, 'glass', times(C.glass, .8)); if (!q) { for (const e of [-1, 1]) B(t, e * .4, y - .05, W + .03, .2, 2.05, .1, 'stone', st, { back: false }); B(t, 0, y - .16, W + .06, 1.1, .16, .22, 'stone', st, { back: false }); t.add(extrude([[-.62, 0], [.62, 0], [.5, .34], [0, .5], [-.5, .34]], .14), 'stone', { at: [0, y + 1.98, W + .05], tint: st }); } } });
  slab(5.7, 9.4, .22); slab(6.15, 9.62, .2); slab(5.5, 9.8, 5.5); 
  each(t => { const Z = 2.76, R = M.TOWER.r, n = q === 2 ? 10 : q ? 14 : 22; t.add(put(lathe([[R - .02, .16], [R, .3], [R + .1, .34], [R + .24, .26], [R + .28, 0]], n), { rot: [H, 0, 0] }), 'stone', { at: [0, 12.4 - 0, Z - .01], tint: times(C.stone, 1.1) }); if (q < 2) { for (const e of [-1, 1]) { B(t, e * 2.42, 9.85, Z, .5, 5.2, .24, 'stone', st, { back: false }); B(t, e * 2.42, 14.7, Z + .02, .62, .34, .36, 'stone', st, { back: false }); } } });
  slab(5.95, 15.15, .2); slab(6.6, 15.35, .26); slab(6.2, 15.61, .14);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { if (q === 2) { B(s, x * 2.6, 15.7, z * 2.6, .5, 1.5, .5, 'stone', st); continue; } B(s, x * 2.6, 15.7, z * 2.6, .66, .7, .66, 'stone', st); turn(s, [[.14, 0], [.2, .1], [.32, .34], [.34, .56], [.12, .8], [.1, .92], [0, 1.12]], q ? 5 : 9, x * 2.6, 16.38, z * 2.6, 'stone', st, { hard: 60 }); }
  const oct = (pr, layer, tint, o) => s.add(lathe(pr, 8, { from: PI / 8, hard: 30, ...o }), layer, { tint }); oct([[2.05, 15.7], [2.05, 16.1], [1.86, 16.2], [1.86, 18.5], [2.1, 18.6], [2.24, 18.78], [2.24, 18.9]], 'stone', st); if (q < 2) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, d = 1.86 * cos(PI / 8) + .012; Pn(s, sin(a) * d, 16.4, cos(a) * d, .92, 1.8, 'paint', C.black, { rot: [0, a, 0] }); if (!q) for (let j = 0; j < 6; j++) s.add(slat(.92, .05, .2, true), 'slate', { at: [sin(a) * (d + .05), 16.52 + j * .28, cos(a) * (d + .05)], rot: [.5, a, 0], order: 'YXZ', tint: [.42, .46, .46] }); }
  const cu = (x, y, z) => times(C.copper, .72 + .5 * fbm(x * 1.4, y * 1.1, z * 1.4, 6, 3) + (y > 20 ? .1 : 0)); s.add(lathe(q === 2 ? [[2.2, 18.9], [1.7, 20], [.4, 20.9], [0, 22.3]] : [[2.26, 18.88], [2.12, 19.02], [2.06, 19.4], [1.82, 19.95], [1.36, 20.45], [.7, 20.8], [.4, 20.92], [.36, 21.2], [.44, 21.3], [.12, 21.48], [.07, 21.62]], 8, { from: PI / 8, hard: 50 }), 'paint', { tint: cu }); if (q < 2) { turn(s, [[0, 0], [.17, .06], [.22, .22], [.16, .38], [0, .44]], q ? 6 : 10, 0, 21.55, 0, 'iron', [.62, .46, .2], { hard: 80 }); rod(s, [0, 21.95, 0], [0, 22.4, 0], .025, 'iron', C.brass, { r1: .006, seg: 3 }); }
}
function faces(s, q) {
  const { TOWER: T } = M, n = q === 2 ? 10 : q ? 16 : 30; for (let i = 0; i < 4; i++) { const t = new Shape(), g = blank(); face(g, ring(T.r, n).map(([x, y]) => [x, y, T.out - .02])); t.add(g, 'paint', { tint: [1, .74, .38], glow: q === 2 ? .24 : (x, y) => .2 + .08 * fbm(x * 1.2, y * 1.2, i, 3, 2) }); if (q < 2) for (let k = 0; k < 12; k++) { const a = k * PI / 6, long = k % 3 ? .2 : .32, m = put(pane(k % 3 ? .07 : .1, long), { at: [0, T.r - .12 - long, 0] }); t.add(put(m, { rot: [0, 0, -a] }), 'paint', { at: [0, 0, T.out - .008], tint: [.05, .045, .04] }); } s.join(t, { at: [0, T.face, 0], rot: [0, i * H, 0] }); }
}
// A hand pointing straight up from its pivot, a counterweight behind it.
const hand = (s, l, w, q, a = 0, z = .012) => { const g = blank(); face(g, [[-w * .5, -l * .2, 0], [w * .5, -l * .2, 0], [w * .34, 0, 0], [w * .5, l * .6, 0], [0, l, 0], [-w * .5, l * .6, 0], [-w * .34, 0, 0]].map(p => [p[0], p[1], z])); s.add(put(g, { rot: [0, 0, -a] }), 'paint', { tint: [.035, .03, .03] }); if (!q) turn(s, [[.11, 0], [.09, .03], [0, .035]], 8, 0, 0, z, 'paint', [.04, .035, .035], { rot: [H, 0, 0] }); };

/* ---------------------------------------------------------------- all of them */
const air = { ground: false, dark: .6 };
await build({
  mark_mast: loose(mast, { ground: false, dark: .7, reach: .5 }), mark_mast_glow: glows(mastGlow), mark_base: loose(base, { reach: 1 }), mark_base_glow: glows(baseGlow), mark_pad: () => [0, 1, 2].map(q => { const s = new Shape(); pad(s, q, rng(6)); return s; }),
  mark_fountain: loose(fountain), mark_plinth: loose(plinth), mark_stall: loose(stall), mark_stall_b: loose(coats), mark_barrow: loose(barrow), mark_pole: loose(poleUp), mark_string: loose((s, q) => bulbs(s, q), air), mark_string_glow: glows((s, q) => bulbs(s, q, true)),
  mark_arcade: loose(arcade, { reach: 2.4, dark: .34 }), mark_arcade_glow: glows(arcadeGlow), mark_weigh: loose(weigh, { reach: 1.2 }), mark_weigh_glow: glows(weighGlow),
  mark_hall: hall, mark_hall_in_a: () => done(rooms(PLAN, INSIDE, dress), { reach: 1.4, dark: .42, ground: false }), mark_hall_lit_a: hallLit, mark_tower: loose(tower, { reach: 1.4, ground: false, dark: .45 }), mark_clock_glow: glows(faces),
  mark_clock_hands: glows((s, q) => { hand(s, 1.42, .13, q, PI / 3, .03); hand(s, .92, .19, q, PI * (2 + 1 / 6) / 6, .012); }), mark_clock_hour: glows((s, q) => hand(s, .92, .19, q)), mark_clock_min: glows((s, q) => hand(s, 1.42, .13, q))
});
