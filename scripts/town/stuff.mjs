// The Folded Town: the workshop's furniture. The list in a plan's `insides` (P.stuff(...), head of public/town/parts-stuff.js:
// names, sizes, placing) is drawn here, so a room is written once:
//
//   import { furnish } from '../stuff.mjs';
//   terr_a_in_a: () => done(rooms(plan, look, (s, plan, q) => furnish(s, plan, q, 'a')), { reach: 1, dark: .45 }),
//
//   furnish(shape, plan, q, variant, { tints, lights, seed })   draws every entry of plan.insides[variant] and a shade with its
//                 flex at each of plan.lamps (a lamp with bare: true has none; lights: false: none at all). At q 0 it says on the console what stands in a
//                 wall or in a doorway. q: 0 everything, 1 a few boxes and nothing small, 2 only the great pieces, as one box.
//                 tints: { sofa: [r, g, b], ... } the colours of this house's things; seed: another look of each
//   place(shape, entry, q)      one thing: place(s, P.stuff('table', 1, 2, .3), 0)
//   F.table(shape, { x, z, yaw, q, seed, tint, w })      the same by its name; returns the entry, which is its solid
//   glowShades(shape, plan, { seed, variant })     the same shades burning: add it to what lit() gives (lit(...)[0]: one Shape for all three
//                 levels). Without it a lit room's shade is dark cloth round a bright bulb.
// `tint` colours the main stuff of a thing (cloth of a sofa, paint of a cupboard, wood of a table); everything has a good
// colour of its own already, and `seed` (its place, when not given) picks among them.
import { createRequire } from 'node:module';
import { Shape, face, put, extrude, tube, lathe, normals, rng, clamp, lerp, fbm, smooth } from '../plain/kit.mjs';
import { Town } from './house.mjs';
const P = Town(); createRequire(import.meta.url)('../../public/town/parts-stuff.js');

/* ---------------------------------------------------------------- the workshop */
const none = () => ({ p: [], n: [], uv: [], i: [] }), mul = (a, k) => typeof k === 'number' ? [a[0] * k, a[1] * k, a[2] * k] : [a[0] * k[0], a[1] * k[1], a[2] * k[2]], mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const PI = Math.PI, WALLS = { k: 1, f: 1, l: 1, r: 1 };
// A box standing on y = 0 without the faces nobody sees: no: letters of b(ottom), t(op), k (its back, -z), f(ront), l(eft), r(ight).
// along: the way the grain runs (upright, or away from one on top, when not said).
function crate(w, h, d, no = 'b', along = undefined) {
  const m = none(), x = w / 2, z = d / 2, F = { f: [[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]], k: [[x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]], r: [[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]], l: [[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]], t: [[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]], b: [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]] };
  for (const k of 'tfrlkb') if (!no.includes(k)) face(m, F[k], along);
  return m;
}
// Something soft: a box whose upper edges are taken off and whose top swells; shaded round. 20 triangles.
function pillow(w, h, d, b, puff = 0, foot = 0) {
  const m = none(), x = w / 2, z = d / 2, V = (X, y, Z) => { m.p.push(X, y, Z); m.n.push(0, 1, 0); m.uv.push(X + y * .7, Z + y * .7); return m.p.length / 3 - 1; }, ring = (e, y) => [V(-x + e, y, z - e), V(x - e, y, z - e), V(x - e, y, -z + e), V(-x + e, y, -z + e)];
  const A = ring(foot, 0), B = ring(0, h - b), C = ring(b, h), c = V(0, h + puff, 0), join = (p, q) => { for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; m.i.push(p[k], p[n], q[n], p[k], q[n], q[k]); } };
  join(A, B); join(B, C); for (let k = 0; k < 4; k++) m.i.push(C[k], C[(k + 1) % 4], c);
  return normals(m, 75);
}
// A cupboard open to the front, in two meshes: its outside with the rim, and its inside.
function shell(w, h, d, t = .025) {
  const out = none(), hold = none(), x = w / 2, z = d / 2, a = x - t, c = h - t, k = -z + t, o = (...f) => face(out, f), n = (...f) => face(hold, f);
  o([x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]); o([-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]); o([-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]);
  o([-x, 0, z], [-a, 0, z], [-a, h, z], [-x, h, z]); o([a, 0, z], [x, 0, z], [x, h, z], [a, h, z]); o([-a, c, z], [a, c, z], [a, h, z], [-a, h, z]); o([-a, 0, z], [a, 0, z], [a, t, z], [-a, t, z]);
  n([-a, t, z], [-a, t, k], [-a, c, k], [-a, c, z]); n([a, t, k], [a, t, z], [a, c, z], [a, c, k]); n([-a, t, k], [a, t, k], [a, c, k], [-a, c, k]); n([-a, t, z], [a, t, z], [a, t, k], [-a, t, k]); n([-a, c, k], [a, c, k], [a, c, z], [-a, c, z]);
  return [out, hold];
}
// Ovals one above another, [y, rx, rz, x, z] each, joined to a skin: coats, sacks, meat, bathtubs. cap: closes the last.
function loft(rings, seg = 8, { cap = false, hard = 80, back = false } = {}) {
  const m = none(); let run = 0;
  rings.forEach(([y, rx, rz, x = 0, z = 0], j) => { if (j) run += Math.hypot(y - rings[j - 1][0], rx - rings[j - 1][1]); for (let i = 0; i <= seg; i++) { const a = i / seg * PI * 2; m.p.push(x + Math.sin(a) * rx, y, z + Math.cos(a) * rz); m.n.push(0, 0, 1); m.uv.push(i / seg * PI * (rings[0][1] + rings[0][2]), run); } });
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1; m.i.push(a, b, c + 1, a, c + 1, c); }
  if (cap) { const [y, , , x = 0, z = 0] = rings[rings.length - 1], b = (rings.length - 1) * (seg + 1), c = m.p.length / 3; m.p.push(x, y, z); m.n.push(0, 1, 0); m.uv.push(0, 0); for (let i = 0; i < seg; i++) m.i.push(b + i, b + i + 1, c); }
  if (back) for (let k = 0; k < m.i.length; k += 3) [m.i[k + 1], m.i[k + 2]] = [m.i[k + 2], m.i[k + 1]];
  return normals(m, hard);
}
// A cloth over a grid: fn(u, v) -> [x, y, z], seen from the side its corners run anticlockwise (u to the right, v up or away).
function cloth(fn, nu, nv, { width = 1, height = 1, both = false } = {}) {
  const m = none(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { m.p.push(...fn(i / nu, j / nv)); m.n.push(0, 1, 0); m.uv.push(i / nu * width, j / nv * height); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; m.i.push(a, b, c + 1, a, c + 1, c); }
  const o = normals(m, 100); return both ? double(o) : o;
}
function double(m) { const k = m.p.length / 3, o = { p: [...m.p, ...m.p], n: [...m.n, ...m.n.map(v => -v)], uv: [...m.uv, ...m.uv], i: m.i.slice() }; for (let q = 0; q < m.i.length; q += 3) o.i.push(m.i[q] + k, m.i[q + 2] + k, m.i[q + 1] + k); return o; }
// A flat outline [[x, y], ...] seen from +z (anticlockwise, bulging outward from its first corner).
const plate = pts => { const m = none(); face(m, pts.map(([x, y]) => [x, y, 0])); return m; };
const ring = (r, n, k = 1, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * PI * 2; return [Math.cos(a) * r, Math.sin(a) * r * k]; });
// A hoop lying round y: wheels, seats, rims.
const hoop = (R, r, seg = 12, n = 4) => lathe(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * PI * 2 - PI / 2; return [R + Math.cos(a) * r, Math.sin(a) * r]; }), seg, { hard: 95 });

// What things are made of, and their colours (linear; paint is a near white coat, planks and iron bring a brown of their own).
const C = {
  oak: [1.05, .66, .42], mahogany: [1.15, .52, .32], teak: [1.8, 1.05, .56], pine: [1.9, 1.35, .8], black: [.32, .28, .26],
  walnut: [.135, .076, .042], rosy: [.17, .066, .04], honey: [.27, .165, .085],                             // veneer: under a coat of varnish (paint)
  cream: [.62, .56, .4], white: [.72, .72, .68], enamel: [.78, .79, .76], green: [.24, .38, .29], blue: [.24, .33, .4], grey: [.36, .38, .38], bottle: [.07, .14, .09], oxblood: [.2, .045, .035], brown: [.16, .09, .055],
  chrome: [1.5, 1.6, 1.7], steel: [.42, .44, .45], brass: [.62, .42, .14], iron: [.85, .85, .9], rust: [1, .8, .7], dark: [.045, .04, .038], soot: [.02, .02, .022],
  skin: [.5, .42, .34], paper: [.62, .57, .44], linen: [1.35, 1.35, 1.35], dirty: [1.05, .98, .85], china: [.8, .79, .74], bake: [.09, .045, .03]
};
// Cloth of sofas, curtains, blankets, coats: drained colours of the time.
const STUFFS = [[.42, .24, .1], [.2, .27, .17], [.36, .11, .08], [.3, .27, .2], [.17, .22, .29], [.4, .33, .16]], COATS = [[.17, .165, .18], [.3, .225, .15], [.19, .225, .27], [.38, .31, .21]], WOODS = [C.walnut, C.rosy, C.honey, C.walnut];

// One thing being made: its size, how fine, its own chances, and short words for the shapes. Its back at -z, y up.
class Bench {
  constructor(e, q, own) {
    const n = Math.abs(Math.round(((e.seed ?? 0) + 1) * 7919 + e.x * 1009 + e.z * 9176)); Object.assign(this, { s: new Shape(), e, q, w: e.hx * 2, d: e.hz * 2, h: e.h, r: rng(n), n, own, tint: e.tint || null });
  }
  // Its main colour: what the plan says, or one of these, the same for all things of that kind in one house.
  base(list, key = e => e) { return this.tint || list[(this.own + key.length) % list.length]; }
  rand(a, b) { return a + this.r() * (b - a); }
  add(m, layer, tint, o = {}) { this.s.add(m, layer, { ...o, tint }); return this; }
  box(w, h, d, x, y, z, layer, tint, o = {}) { return this.add(crate(w, h, d, o.no ?? 'b'), layer, tint, { at: [x, y, z], rot: o.rot, glow: o.glow }); }
  pad(w, h, d, x, y, z, layer, tint, o = {}) { return this.add(this.q ? crate(w, h, d) : pillow(w, h, d, o.b ?? Math.min(w, h, d) * .32, o.puff ?? 0, o.foot ?? 0), layer, tint, { at: [x, y, z], rot: o.rot }); }
  quad(w, h, x, y, z, layer, tint, o = {}) { return this.add(plate([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]), layer, tint, { at: [x, y, z], rot: o.rot, glow: o.glow }); }
  flat(w, d, x, y, z, layer, tint, yaw = 0, o = {}) { return this.add(put(plate([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]), { rot: [-PI / 2, 0, 0] }), layer, tint, { at: [x, y, z], rot: [0, yaw, 0], glow: o.glow }); }
  // From one point to another, four-sided (three from far): legs, rails, posts.
  rod(a, b, r, layer, tint, o = {}) { return this.add(tube([[...a, r], [...b, o.r1 ?? r]], o.seg ?? (this.q ? 3 : 4), { cap: o.cap ?? false }), layer, tint, { glow: o.glow }); }
  pipe(points, r, layer, tint, seg = 4) { return this.add(tube((this.q ? points.filter((_, i) => i === 0 || i === points.length - 1 || i % 2 === 0) : points).map(p => [p[0], p[1], p[2], p[3] ?? r]), this.q ? 3 : seg, { cap: false }), layer, tint); }
  legs(w, d, h, r, layer, tint, { r1 = r * .65, splay = 0, y = 0, z = 0 } = {}) { for (const a of [-1, 1]) for (const b of [-1, 1]) this.rod([a * w / 2, y + h, z + b * d / 2], [a * (w / 2 + splay), y, z + b * (d / 2 + splay)], r, layer, tint, { r1 }); return this; }
  turn(profile, seg, x, y, z, layer, tint, o = {}) { return this.add(lathe(profile, this.q ? Math.max(5, seg >> 1) : seg, { hard: o.hard ?? 40 }), layer, tint, { at: [x, y, z], rot: o.rot, glow: o.glow, scale: o.scale ?? 1 }); }
  can(r, h, seg, x, y, z, layer, tint, o = {}) { return this.turn([[r, 0], [o.top ?? r, h], ...(o.open ? [] : [[0, h]])], seg, x, y, z, layer, tint, o); }
  knob(x, y, z, r = .014, tint = C.brass, layer = 'paint') { return this.q ? this : this.add(put(crate(r * 2, r * 2, r * 2, 'k'), { at: [0, -r, r] }), layer, tint, { at: [x, y, z] }); }
  grip(x, y, z, w = .1, tint = C.brass) { return this.q ? this : this.box(w, .014, .02, x, y, z + .01, 'paint', tint, { no: 'bk' }); }
  // A panel standing proud of a front at z: a door, a drawer.
  panel(w, h, x, y, z, layer, tint, t = .014) { return this.q ? this : this.box(w, h, t, x, y, z + t / 2, layer, tint, { no: 'kb' }); }
  shell(w, h, d, x, y, z, layer, tint, inside = mul(tint, .4), t = .025, o = {}) { const [a, b] = shell(w, h, d, t); return this.add(a, layer, tint, { at: [x, y, z], rot: o.rot }).add(b, o.lining || layer, inside, { at: [x, y, z], rot: o.rot, glow: o.glow }); }
  // A door leaf on its hinge at (x, z) turned open by a (radians), w to the right of the hinge (left when w < 0).
  leaf(w, h, x, y, z, a, layer, tint, t = .022) { const m = put(crate(Math.abs(w), h, t, ''), { at: [w / 2, 0, 0] }); return this.add(m, layer, tint, { at: [x, y, z], rot: [0, -a * Math.sign(w), 0] }); }
}

// A picture of somebody whose face was scratched out: its middle's foot at (x, y, z), looking to +z. people: 1 or 2.
function portrait(t, x, y, z, w, h, { rot = [0, 0, 0], frame = C.walnut, people = 1, stand = false } = {}) {
  const m = new Shape(), r = t.r, sepia = [.34, .27, .17], put1 = (pts, layer, tint, o) => m.add(plate(pts), layer, { ...o, tint });
  m.add(crate(w, h, .022, stand ? 'b' : 'bk'), 'paint', { tint: frame }); m.add(plate([[-w / 2 + .018, .018], [w / 2 - .018, .018], [w / 2 - .018, h - .018], [-w / 2 + .018, h - .018]]), 'paper', { at: [0, 0, .0125], tint: mul(sepia, .8 + r() * .5) });
  if (!t.q) for (let i = 0; i < people; i++) {
    const k = Math.min(w, h * .9) * (people > 1 ? .8 : 1), X = people > 1 ? (i - .5) * w * .42 : 0, Y = h * (.56 + (people > 1 && i ? .06 : 0)); put1([[X - k * .33, .02], [X + k * .33, .02], [X + k * .3, h * .24], [X + k * .1, h * .38], [X - k * .1, h * .38], [X - k * .3, h * .24]], 'paint', [.05, .045, .04], { at: [0, 0, .0135] });
    put1(ring(k * .15, 7, 1.25).map(([a, b]) => [a + X, b + Y]), 'paint', [.36, .3, .22], { at: [0, 0, .0145] });
    for (let j = 0; j < 5; j++) { const a = -.5 + r() * 1 + (j % 2 ? .25 : -.25), l = k * (.16 + r() * .08), u = X + (r() - .5) * k * .1, v = Y + (j - 2) * k * .06, c = Math.cos(a) * l, s = Math.sin(a) * l, b = .003 + r() * .004; put1([[u - c, v - s - b], [u + c, v + s - b * .4], [u + c, v + s + b * .4], [u - c, v - s + b]], 'paper', [.95, .9, .78], { at: [0, 0, .0155 + j * .0004] }); }
  }
  t.s.join(m, { at: [x, y, z], rot }); return t;
}
// Books, files, packets in a row from x0 to x1: backs of their own colours and heights, some missing, the last ones leaning.
function row(t, x0, x1, y, z, { h = .22, d = .17, thick = .045, colors = [[.2, .07, .05], [.09, .13, .1], [.12, .1, .16], [.34, .27, .16], [.07, .07, .08]], gaps = .15, layer = 'paint', vary = .2 } = {}) {
  let x = x0, beside = false; while (x < x1 - thick * .6) { const w = thick * (.7 + t.r() * .8); if (t.r() < gaps) { beside = false; x += w * (1 + t.r() * 3); continue; } if (x + w > x1) break; const k = h * (1 - t.r() * vary); t.box(w * .96, k, d, x + w / 2, y, z, layer, mul(t.r.pick(colors), .7 + t.r() * .6), { no: beside ? 'bkl' : 'bk' }); beside = true; x += w; }
}
function bottle(t, x, y, z, k = 1, tint = GLASS[0], seg = 5, layer = 'paint', rot) { return t.turn([[.038 * k, 0], [.038 * k, .17 * k], [.014 * k, .23 * k], [.013 * k, .3 * k]], seg, x, y, z, layer, tint, { hard: 60, rot }); }
const GLASS = [[.045, .1, .055], [.15, .065, .02], [.27, .3, .28], [.035, .04, .04]];      // green, brown, clear, black: a coat of paint takes a colour, the panes' glass is nearly black

const MAKE = {};
/* ---------------------------------------------------------------- living room and hall */
function seat(t, places) {                                  // sofa and armchair
  const { w, d, r } = t, C1 = t.base(STUFFS), worn = mul(C1, [1.25, 1.2, 1.15]), arm = w > 1.2 ? .2 : .17, in1 = w - arm * 2, sw = in1 / places;
  const soil = (x, y, z) => mul(C1, .7 + .3 * smooth(.05, .5, y) + fbm(x * 4, y * 4, z * 4, t.n % 90, 2) * .14);
  t.box(w - .06, .24, d - .12, 0, .09, -.02, 'carpet', soil); t.pad(in1 + .06, h2(t) - .34, .22, 0, .34, -d / 2 + .13, 'carpet', soil, { rot: [-.1, 0, 0], b: .08 });
  for (const e of [-1, 1]) t.pad(arm, .52, d - .06, e * (w / 2 - arm / 2), .09, .01, 'carpet', (x, y, z, nx, ny) => mul(soil(x, y, z), ny > .5 ? 1.2 : 1), { b: .055, puff: .012 });
  for (let i = 0; i < places; i++) {
    const x = -in1 / 2 + sw * (i + .5), sunk = i === t.n % places;                     // (somebody sat here until just now)
    t.pad(sw - .012, .15, d - .27, x, .31 - (sunk ? .025 : 0), .1, 'carpet', worn, { b: .05, puff: sunk ? -.045 : .02, rot: [.02, 0, (r() - .5) * .04] });
    if (!t.q) t.pad(sw - .03, .4, .15, x, .43, -d / 2 + .27, 'carpet', mul(worn, .92), { b: .055, puff: .01, rot: [-.2 + r() * .06, 0, (r() - .5) * .05] });
  }
  if (t.q) return;
  t.legs(w - .16, d - .2, .1, .025, 'paint', C.walnut, { r1: .016 });
  for (let i = 0; i < places; i += 2) t.add(cloth((u, v) => [(u - .5) * (v ? .3 : .27) + (r() - .5) * .012, [.655, t.h + .004, t.h + .012][v * 2], -d / 2 + [.345, .285, .1][v * 2]], 2, 2, { width: .36, height: .45 }), 'cloth', mul(C.linen, [.62, .58, .5]), { at: [-in1 / 2 + sw * (i + .5) + (i ? .02 : -.01), 0, 0] });     // lace over its back
}
const h2 = t => t.h;
MAKE.sofa = t => { seat(t, 3); if (t.q) return; const c = t.r.pick(STUFFS); t.pad(.38, .13, .36, t.w / 2 - .42, .5, .02, 'carpet', c, { b: .05, puff: .02, foot: .05, rot: [1.15, -.4, .1] }); };
MAKE.armchair = t => { seat(t, 1); if (t.q) return; if (t.n % 2) t.add(cloth((u, v) => [t.w / 2 - .19 + u * .22, .625 - Math.abs(u - .4) ** 2 * .5, .3 - v * .3], 3, 1), 'paper', C.paper, {}); };       // a newspaper over its arm
MAKE.pouffe = t => { const c = t.base(STUFFS); t.add(loft([[0, .2, .2], [.05, .23, .23], [.27, .23, .23], [.34, .19, .19], [.35, .02, .02]], t.q ? 6 : 10), 'carpet', (x, y, z) => mul(c, Math.atan2(x, z) * 5 / PI % 1 > .5 ? 1.15 : .8)); };
MAKE.coffee_table = t => {
  const c = t.base([C.honey, C.walnut]), H = .42; t.pad(t.w, .035, t.d, 0, H - .035, 0, 'paint', c, { b: .012 }); t.legs(t.w - .16, t.d - .14, H - .035, .018, 'paint', c, { splay: .05, r1: .01 }); if (t.q) return;
  t.flat(.3, .22, -.28, H + .006, .03, 'paper', C.paper, .3); t.flat(.29, .21, -.26, H + .011, .02, 'paper', mul(C.paper, .8), .12); cup(t, .08, H, .08); t.can(.055, .025, 7, .3, H, -.06, 'glass', [1.2, .7, .3]); t.rod([.33, H + .03, -.06], [.25, H + .035, -.03], .004, 'paint', [.8, .75, .65], { seg: 3 });
};
function cup(t, x, y, z, tea = true) { t.turn([[.024, 0], [.041, .065], [.034, .05], [0, .05]], 6, x, y, z, 'paint', (px, py, pz) => tea && Math.hypot(px - x, pz - z) < .01 ? C.bake : C.china, { hard: 60 }); return t; }
MAKE.lamp_standard = t => {
  const wood = t.base([C.walnut, C.honey]), c = t.r.pick([[.5, .36, .2], [.42, .2, .13], [.5, .45, .3]]);
  t.turn([[.17, 0], [.17, .025], [.05, .055], [.026, .1], [.03, .3], [.018, .36], [.022, .9], [.034, 1], [.016, 1.05], [.013, 1.34]], 7, 0, 0, 0, 'paint', wood); shade(t, 0, 1.32, 0, .1, .2, .27, c, false);
  if (!t.q) t.rod([.05, 1.4, .02], [.055, 1.14, .02], .003, 'paint', C.brass, { seg: 3 });
};
// A lampshade, its lower edge at y, seen from both sides; burning: with its bulb.
function shade(t, x, y, z, r0, r1, h, c, burning, layer = 'cloth') {
  const s = t.q ? 6 : 10, m = lathe([[r1, 0], [r0, h]], s), o = { at: [x, y, z] }; if (burning) { t.add(double(m), layer, mul(c, [1.25, .95, .6]), { ...o, glow: (a, b) => .07 + .13 * (1 - (b - y) / h) }); return t.turn([[0, 0], [.03, .02], [.03, .05], [0, .09]], 6, x, y + h * .3, z, 'paint', [1.6, 1.2, .7], { glow: 1 }); }
  t.add(double(m), layer, (a, b) => mul(c, 1 - .35 * (b - y) / h), o); return t;
}
function tv(t, live) {
  const wood = t.base(WOODS, () => 'tv'), H = .3, bh = .5, z = t.d / 2 - .03; t.pad(t.w, bh, t.d - .1, 0, H, 0, 'paint', wood, { b: .02 }); if (!t.q) t.box(t.w * .7, .3, .1, -.02, H + .1, -t.d / 2 + .02, 'paint', C.dark, { no: 'bf' });
  t.legs(t.w - .16, t.d - .2, H, .02, 'paint', C.walnut, { splay: .05, r1: .011 }); t.box(t.w - .05, bh - .05, .012, 0, H + .025, z - .012, 'paint', mul(C.cream, .75), { no: 'bk' });
  // The tube: a swollen pane. What is on: snow, and somebody's head and shoulders, quite still.
  const W = .5, Hh = .38, X = -.075, Y = H + .06, n = t.q ? 1 : 4, seed = t.n % 97, grey = (x, y) => { const k = .55 + .5 * fbm(x * 30, y * 90, 1, seed, 2) + .5 * (1 - smooth(.05, .32, Math.hypot(x - X, y - Y - Hh / 2))); return [.2 * k, .33 * k, .46 * k]; };
  t.add(cloth((u, v) => [X + (u - .5) * W * (1 - .1 * Math.abs(v - .5) ** 2 * 4), Y + v * Hh, z + .004 + .035 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2)], n, n), live ? 'paint' : 'glass', live ? grey : [1.1, 1.2, 1.2], { glow: live ? .55 : 0 });
  if (t.q) return; if (live) t.add(plate([[-.15, 0], [.15, 0], [.13, .1], [.05, .15], [.065, .21], [.05, .27], [0, .295], [-.05, .27], [-.065, .21], [-.05, .15], [-.13, .1]]), 'paint', [.03, .045, .06], { at: [X + .02, Y + .005, z + .043], glow: .4 });
  for (let i = 0; i < 2; i++) t.can(.022, .02, 8, t.w / 2 - .1, H + .36 - i * .08, z, 'paint', C.brown, { rot: [PI / 2, 0, 0] }); for (let i = 0; i < 5; i++) t.box(.09, .008, .006, t.w / 2 - .1, H + .08 + i * .03, z, 'paint', C.dark, { no: 'bk' });
  t.box(.16, .03, .1, .05, H + bh, -.04, 'paint', C.dark); t.rod([.03, H + bh + .02, -.04], [-.16, t.h, -.08], .004, 'paint', C.steel, { seg: 3 }); t.rod([.07, H + bh + .02, -.04], [.27, t.h - .03, -.03], .004, 'paint', C.steel, { seg: 3 });
}
MAKE.tv = t => tv(t, false); MAKE.tv_on = t => tv(t, true);
MAKE.radiogram = t => {
  const c = t.base(WOODS, () => 'tv'), { w, d, h } = t, z = d / 2; t.legs(w - .2, d - .14, .2, .022, 'paint', c, { splay: .04, r1: .012 }); t.box(w, h - .2, d, 0, .2, 0, 'paint', c, { no: 'bt' }); t.flat(w * .52, d, -w * .24, h, 0, 'paint', mul(c, 1.15));
  if (t.q) { t.flat(w * .48, d, w * .26, h, 0, 'paint', c); return; }
  // Its lid stands open over the turntable; a record lies there, stopped.
  t.box(w * .48, .02, d, w * .26, h - .1, 0, 'paint', C.dark); t.box(w * .48, d - .04, .018, w * .26, h, -d / 2 + .012, 'paint', c, { no: 'b', rot: [-.12, 0, 0] }); t.can(.15, .02, 12, w * .24, h - .08, .01, 'paint', C.soot); t.can(.045, .004, 8, w * .24, h - .06, .01, 'paper', [.7, .16, .1]); t.pipe([[w * .42, h - .05, -.12], [w * .41, h - .03, .02], [w * .33, h - .035, .06]], .007, 'paint', C.chrome);
  t.panel(w * .44, .46, -w * .25, .27, z, 'carpet', [.42, .33, .2]); t.panel(w * .44, .46, w * .25, .27, z, 'paint', mul(c, .7)); t.panel(w * .36, .12, w * .25, .56, z + .012, 'paint', [.5, .44, .3]); for (let i = 0; i < 4; i++) t.box(.035, .02, .02, w * .12 + i * .1, .48, z + .02, 'paint', C.cream, { no: 'k' });
};
MAKE.piano = t => {
  const c = t.base([C.walnut, C.rosy], () => 'piano'), { w, d, h } = t, z = -d / 2; t.box(w, h, .3, 0, 0, z + .15, 'paint', c); t.box(w + .02, .03, .34, 0, h, z + .16, 'paint', mul(c, 1.2)); t.box(w, .13, d - .32, 0, .6, z + .3 + (d - .32) / 2, 'paint', c, { no: 'k' });
  for (const e of [-1, 1]) { t.box(.07, .2, d - .3, e * (w / 2 - .035), .7, z + .3 + (d - .3) / 2, 'paint', c, { no: 'bk' }); t.box(.08, .6, .08, e * (w / 2 - .05), 0, d / 2 - .07, 'paint', c, { no: 'bt' }); }
  const kw = w - .16; t.flat(kw, .14, 0, .735, d / 2 - .1, 'paint', [.74, .68, .52]); if (t.q) return;
  t.panel(w - .2, .36, 0, .82, z + .3, 'paint', mul(c, 1.3)); t.box(kw, .16, .015, 0, .74, z + .33, 'paint', mul(c, .8), { no: 'bk', rot: [-.15, 0, 0] });
  for (let i = 0, n = 0; i < 28; i++) if (i % 7 !== 2 && i % 7 !== 6 && n < 20) { const x = -kw / 2 + (i + 1) * kw / 28, gone = i === 9 + t.n % 5; n++; if (!gone) t.box(.016, .02, .085, x, .735, d / 2 - .128, 'paint', C.soot, { no: 'bk' }); }
  for (const e of [-1, 1]) t.pad(.02, .02, .05, e * .06, .05, z + .33, 'paint', C.brass, { b: .004 }); t.quad(.22, .3, -.12, .87, z + .33, 'paper', C.paper, { rot: [-.12, 0, 0] }); t.quad(.21, .29, .11, .87, z + .332, 'paper', mul(C.paper, .85), { rot: [-.12, 0, .06] });
  portrait(t, .5, h + .03, z + .16, .17, .22, { rot: [-.15, -.3, 0], stand: true }); bottle(t, -.52, h + .03, z + .14, .8, GLASS[1]);
};
MAKE.jukebox = t => {
  const { w, d, h } = t, arch = (W, H, n = 8) => [[-W / 2, 0], [W / 2, 0], ...Array.from({ length: n + 1 }, (_, i) => { const a = i / n * PI; return [Math.cos(a) * W / 2, H - W / 2 + Math.sin(a) * W / 2]; })], a = t.q ? 4 : 8, z = d / 2 - .04;
  t.add(extrude(arch(w, h, a), d - .08), 'paint', C.rosy, { at: [0, 0, -.04] }); t.add(plate(arch(w - .06, h - .05, a)), 'paint', (x, y) => mix([.5, .16, .05], [.62, .4, .1], smooth(.2, 1.2, y)), { at: [0, .02, z + .002], glow: (x, y) => .12 + .16 * smooth(.3, h, y) }); t.add(plate(arch(w - .2, h - .15, a)), 'paint', C.dark, { at: [0, .05, z + .006] }); if (t.q) return;
  t.add(plate(arch(w - .3, .55, a)), 'paint', [.5, .4, .22], { at: [0, .74, z + .01], glow: .1 }); for (let i = 0; i < 9; i++) t.box(.012, .2, .02, -.2 + i * .05, .78, z + .02, 'paint', C.soot, { no: 'bk' });      // the records, on end
  t.box(w - .16, .09, .14, 0, .62, z + .05, 'paint', C.chrome, { rot: [.3, 0, 0] }); for (let i = 0; i < 12; i++) t.box(.024, .02, .02, -.22 + i * .04, .69, z + .1, 'paint', i % 5 === 3 ? [.8, .2, .08] : C.cream, { no: 'k', glow: i % 5 === 3 ? .4 : 0 });
  for (let i = 0; i < 9; i++) t.box(.018, .46, .015, -.24 + i * .06, .1, z + .012, 'paint', i % 2 ? C.brass : C.chrome, { no: 'bk' });
};
function clock(t, x, y, z, yaw = 0) {                        // every clock of this town stands at five past two
  const m = new Shape(), c = WOODS[t.n % 3]; m.add(put(crate(.28, .19, .09), {}), 'paint', { tint: c }); m.add(crate(.34, .025, .11), 'paint', { tint: mul(c, .8) }); if (!t.q) dial(m, 0, .11, .047, .07); t.s.join(m, { at: [x, y, z], rot: [0, yaw, 0] }); return t;
}
function dial(m, x, y, z, r) {
  m.add(plate(ring(r, 10)), 'paint', { at: [x, y, z], tint: [.72, .68, .52] }); const hand = (a, l, b) => { const c = Math.sin(a), s = Math.cos(a); m.add(plate([[-s * b - c * r * .12, c * b - s * r * .12], [s * b - c * r * .12, -c * b - s * r * .12], [c * l, s * l]]), 'paint', { at: [x, y, z + .008], tint: C.soot }); }; hand(62.5 / 180 * PI, r * .55, r * .08); hand(30 / 180 * PI, r * .85, r * .06);
}
MAKE.sideboard = t => {
  const c = t.base(WOODS), { w, h } = t, d = t.d - .02, z = d / 2; t.legs(w - .16, d - .1, .16, .024, 'paint', c, { r1: .014, splay: .02 }); t.box(w, h - .18, d, 0, .16, 0, 'paint', c, { no: 'bt' }); t.pad(w + .03, .025, d + .02, 0, h - .025, 0, 'paint', mul(c, 1.25), { b: .008 }); if (t.q) return;
  for (const e of [-1, 1]) { t.panel(.4, .54, e * (w / 2 - .23), .2, z, 'paint', mul(c, 1.35)); t.knob(e * (w / 2 - .46), .47, z + .012); } for (let i = 0; i < 3; i++) { t.panel(.42, .16, 0, .2 + i * .185, z + (i === 1 ? .1 : 0), 'paint', mul(c, 1.35), i === 1 ? .11 : .014); t.grip(0, .28 + i * .185, z + (i === 1 ? .112 : .014)); }
  t.add(cloth((u, v) => [(u - .5) * .8, h + .003 - (v < .1 ? .1 : 0), z + .012 - v * .34], 1, 2), 'cloth', C.linen, {}); clock(t, .02, h, -.06, .08); portrait(t, -.42, h, -.05, .19, .25, { rot: [-.12, .3, 0], stand: true }); portrait(t, .4, h, -.07, .24, .2, { rot: [-.12, -.22, 0], stand: true, people: 2 }); portrait(t, .58, h, .06, .12, .16, { rot: [-.14, -.5, 0], stand: true });
};
MAKE.china_cabinet = t => {
  const c = t.base(WOODS), { w, d, h } = t, z = d / 2; t.legs(w - .1, d - .08, .22, .022, 'paint', c); t.shell(w, h - .22, d, 0, .22, 0, 'paint', c, [.3, .22, .13]); if (t.q) return;
  for (let i = 0; i < 2; i++) { const y = .22 + (h - .22) * (i + 1) / 3; t.box(w - .06, .014, d - .06, 0, y, -.01, 'paint', mul(c, 1.4), { no: 'kb' }); } for (let i = 0; i < 3; i++) { const y = .245 + (h - .22) * i / 3 + (i ? -.01 : 0); for (let k = 0; k < 4; k++) if (t.r() < .8) k % 2 ? cup(t, -.3 + k * .19, y, -.02 + t.r() * .06, false) : t.add(plate(ring(.085, 8)), 'paint', C.china, { at: [-.3 + k * .19, y + .08, -.1], rot: [-.25, 0, 0] }); }
  t.box(.03, h - .26, .015, 0, .24, z, 'paint', c, { no: 'bk' }); t.knob(.04, .8, z + .01);
};
MAKE.bookcase = t => {
  const c = t.base(WOODS), { w, d, h } = t, n = 4, m = Math.max(1, Math.round(w / 1.1)); t.shell(w, h, d, 0, 0, 0, 'paint', c, mul(c, .5)); if (t.q) { for (let i = 0; i < n; i++) t.box(w * .7, .22, d * .6, -w * .08, .06 + i * (h - .06) / n, 0, 'paint', [.13, .09, .07], { no: 'bk' }); return; }
  for (let i = 0; i < n; i++) { const y = .05 + i * (h - .06) / n; if (i) t.box(w - .05, .02, d - .03, 0, y - .02, .005, 'paint', c, { no: 'bk' }); for (let k = 0; k < m; k++) { const a = -w / 2 + .04 + k * (w - .08) / m, b = a + (w - .08) / m * (.45 + t.r() * .5); row(t, a, b, y, .03, { h: .26, d: .19, thick: .055, gaps: .1 }); t.box(.04, .235, .17, b + .06, y + .006, .02, 'paint', [.24, .09, .06], { no: 'k', rot: [0, 0, .3] }); } }
};
function hearth(t, burning) {
  const c = t.base([[.5, .42, .28], [.42, .38, .3], [.3, .36, .3]]), { w, d, h } = t, k = -d / 2, bd = .16, tile = [.62, .55, .42];
  t.box(w, .05, d, 0, 0, 0, 'lino', mul(tile, .55)); for (const e of [-1, 1]) { t.box(.36, h - .2, bd, e * (w / 2 - .18), .05, k + bd / 2, 'lino', c, { no: 'bk' }); if (!t.q) t.box(.24, h - .06, bd - .04, e * (w / 2 - .3), .05, k + bd / 2 - .02, 'lino', mul(c, 1.12), { no: 'bk' }); }
  t.box(w - .72, h - .7, bd, 0, .66, k + bd / 2, 'lino', mul(c, 1.12), { no: 'k' }); t.pad(w - .1, .045, .24, 0, h - .045, k + .12, 'paint', mul(c, .9), { b: .01 }); t.quad(w - .72, .62, 0, .05, k + .04, 'paint', C.soot);
  // The gas fire that was put in it: a tin case and its clay bars, glowing or cold.
  t.box(.52, .5, .2, 0, .05, k + .12, 'paint', C.brown, { no: 'bk' }); t.quad(.42, .3, 0, .16, k + .222, 'paint', burning ? [1.2, .3, .05] : C.dark, { glow: burning ? .28 : 0 }); if (t.q) return;
  for (let i = 0; i < 6; i++) t.box(.05, .27, .03, -.175 + i * .07, .175, k + .235, 'paint', burning ? (x, y) => mix([1.6, .7, .28], [1.4, .3, .08], smooth(.18, .42, y)) : [.7, .66, .6], { no: 'bk', glow: burning ? (x, y) => .75 - .55 * smooth(.2, .45, y) : 0 }); for (const y of [.13, .5]) t.box(.46, .014, .02, 0, y, k + .25, 'paint', C.chrome, { no: 'k' });
  clock(t, .02, h, k + .11); t.turn([[.05, 0], [.018, .03], [.018, .13], [.035, .16]], 5, -.42, h, k + .12, 'paint', C.brass); t.turn([[.035, 0], [.045, .07], [.015, .13], [.03, .17]], 5, .4, h, k + .12, 'paint', [.12, .2, .26]); portrait(t, .24, h, k + .1, .11, .15, { rot: [-.15, -.2, 0], stand: true });
}
MAKE.fireplace = t => hearth(t, true); MAKE.fireplace_cold = t => hearth(t, false);
MAKE.rug = t => {
  const c = t.base([[.34, .09, .07], [.14, .18, .24], [.26, .2, .12], [.16, .22, .14]]), { w, d } = t, edge = mul(c, .5), pale = [.42, .34, .2]; if (t.q) { t.flat(w, d, 0, .008, 0, 'carpet', mul(c, .9)); return; }
  const frame = (a, b, tint) => { const x = w / 2, z = d / 2, m = none(), q = (u, v) => [[-x + u, .008, z - u], [x - u, .008, z - u], [x - u, .008, -z + u], [-x + u, .008, -z + u]], A = q(a), B = q(b); for (let k = 0; k < 4; k++) face(m, [A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]]); t.add(m, 'carpet', tint); };
  frame(0, .09, edge); frame(.09, .13, pale); frame(.13, .24, c); t.flat(w - .48, d - .48, 0, .008, 0, 'carpet', mul(c, .72));
  const n = Math.max(1, Math.round((w - .6) / .45)); for (let i = 0; i < n; i++) t.add(put(plate(ring(.17, 4, .8)), { rot: [-PI / 2, 0, 0] }), 'carpet', pale, { at: [(i - (n - 1) / 2) * .45, .011, 0] });
  for (const e of [-1, 1]) for (let i = 0; i < 9; i++) t.add(plate([[-.012, 0], [.012, 0], [.004 + (t.r() - .5) * .03, .05]]), 'cloth', C.dirty, { at: [e * (w / 2 + .001), .008, -d / 2 + (i + .5) * d / 9], rot: [-PI / 2, e * -PI / 2, 0] });
};
MAKE.mirror = t => {
  const { w, h } = t, m = new Shape(), c = t.base([C.brass, C.walnut, C.honey]); m.add(crate(w, h, .03, 'k'), 'paint', { tint: c }); m.add(plate([[-w / 2 + .04, .04], [w / 2 - .04, .04], [w / 2 - .04, h - .04], [-w / 2 + .04, h - .04]]), 'glass', { at: [0, 0, .017], tint: [1.3, 1.45, 1.5] });
  if (!t.q && t.n % 2) m.add(plate([[-.17, .04], [.13, .04], [.12, .2], [.03, .29], [.05, .36], [.03, .45], [-.03, .475], [-.09, .45], [-.11, .36], [-.09, .29], [-.17, .2]]), 'glass', { at: [.07, 0, .019], tint: [.35, .38, .4] });       // (somebody stands behind you)
  t.s.join(m, { rot: [.05, 0, t.q ? 0 : (t.r() - .5) * .05] });
};
MAKE.pictures = t => { portrait(t, -.32, .1, 0, .3, .4, { rot: [.04, 0, .02] }); portrait(t, .06, .2, 0, .26, .34, { rot: [.04, 0, -.16], people: 2 }); portrait(t, .38, .02, 0, .24, .32, { rot: [.04, 0, .01], frame: C.brass }); };
MAKE.clock_wall = t => { t.can(.17, .06, t.q ? 6 : 14, 0, .17, -.04, 'paint', C.walnut, { rot: [PI / 2, 0, 0] }); if (!t.q) dial(t.s, 0, .17, .032, .14); };
MAKE.telephone = t => phone(t, 0, 0, 0, true);
function phone(t, x, y, z, whole) {                         // whole: the receiver lies on it
  t.add(loft([[0, .1, .085], [.04, .09, .075], [.085, .045, .035]], t.q ? 5 : 8, { cap: true }), 'paint', C.soot, { at: [x, y, z] }); if (t.q) return; t.add(put(plate(ring(.042, 8)), { rot: [-.9, 0, 0] }), 'paint', [.6, .56, .45], { at: [x, y + .055, z + .064] });
  if (whole) handset(t, [x, y + .1, z - .005], [0, 0, 0]);
}
function handset(t, at, rot) { const m = new Shape(); m.add(crate(.2, .022, .024, ''), 'paint', { tint: C.soot }); for (const e of [-1, 1]) m.add(crate(.05, .034, .05, 't'), 'paint', { at: [e * .085, -.026, 0], tint: C.soot }); t.s.join(m, { at, rot }); }
MAKE.telephone_table = t => {
  const c = t.base(WOODS), { w, d, h } = t; t.legs(w - .06, d - .06, h, .018, 'paint', c, { r1: .012 }); t.box(w, .025, d, 0, h - .025, 0, 'paint', mul(c, 1.2)); t.box(w - .06, .02, d - .06, 0, .3, 0, 'paint', c); if (t.q) return;
  phone(t, -.16, h, -.02, false); t.pad(.24, .06, .3, .2, .32, 0, 'paper', [.5, .42, .2], { b: .006 }); t.pad(.2, .05, .27, .19, .38, .01, 'paper', [.34, .4, .42], { b: .006, rot: [0, .2, 0] }); t.flat(.14, .2, .14, h + .004, .03, 'paper', C.paper, .3);
  t.pipe([[-.08, h + .04, .06], [-.05, h + .05, .17], [-.05, h - .04, .215], [-.055, h - .2, .22], [-.05, .34, .22]], .006, 'paint', C.soot, 3); handset(t, [-.05, .245, .222], [0, .4, PI / 2 + .06]);       // it hangs, and turns a little
};
// Coats that keep the shape of whoever wore them. hat: 0 none, 1 a trilby, 2 a scarf.
function coat(t, x, y, z, k, c, hat) {
  const s = t.q ? 5 : 7, u = v => v * k; t.add(loft([[y, u(.2), u(.095), 0, .01], [y + u(.5), u(.165), u(.085)], [y + u(1.02), u(.2), u(.1)], [y + u(1.19), u(.12), u(.08)], [y + u(1.28), u(.06), u(.06)]].map(([a, b, d, e = 0, f = 0]) => [a, b, d, x + e, z + f]), s), 'carpet', (px, py) => mul(c, .75 + .35 * smooth(y, y + 1.2 * k, py)));
  if (t.q) return; for (const e of [-1, 1]) t.pipe([[x + e * u(.17), y + u(1.12), z, u(.06)], [x + e * u(.235), y + u(.85), z + .02, u(.055)], [x + e * u(.225), y + u(.5), z + .045, u(.05)]], .05, 'carpet', mul(c, .85), 4);
  t.quad(u(.012), u(.9), x + .01, y + .05, z + u(.1), 'carpet', mul(c, .35), { rot: [-.03, 0, 0] });
  if (hat === 1) t.turn([[u(.145), 0], [u(.1), u(.02)], [u(.088), u(.105)], [0, u(.1)]], 8, x, y + u(1.33), z + .02, 'carpet', mul(c, .6), { rot: [.12, 0, .06], hard: 50 }); if (hat === 2) t.pipe([[x - .06, y + u(.7), z + u(.12)], [x - .05, y + u(1.15), z + u(.11)], [x, y + u(1.26), z - .02], [x + .06, y + u(1.15), z + u(.11)], [x + .07, y + u(.85), z + u(.12)]], .03, 'carpet', [.34, .1, .07], 3);
}
MAKE.coat_hooks = t => {
  const { w, d } = t, k = -d / 2; t.box(w, .12, .022, 0, 1.36, k + .012, 'paint', t.base(WOODS), { no: 'k' }); const a = t.n % 4; coat(t, -.36, .06, k + .13, 1.02, COATS[a], 1); coat(t, .06, .2, k + .13, .93, COATS[(a + 1) % 4], 2); coat(t, .42, .62, k + .11, .6, COATS[(a + 3) % 4], 0);
  if (!t.q) for (const x of [-.14, .26]) t.box(.016, .016, .07, x, 1.41, k + .05, 'paint', C.brass, { no: 'k' });
};
MAKE.umbrella_stand = t => {
  t.add(double(lathe([[.1, 0], [.13, .5]], t.q ? 5 : 9)), 'lino', t.base([[.12, .22, .2], [.3, .24, .14]])); if (t.q) return; for (const [a, r, c] of [[0, .05, C.soot], [2.2, .06, [.12, .05, .05]], [4, .05, C.soot]]) { const x = Math.sin(a) * r, z = Math.cos(a) * r; t.pipe([[x * .6, .02, z * .6, .012], [x * 1.5, .5, z * 1.5, .028], [x * 1.7, .62, z * 1.7, .012], [x * 1.9, .81, z * 1.9, .012], [x * 1.9 + .06, .79, z * 1.9, .012]], .012, 'carpet', c, 3); }
};
MAKE.shoes = t => {                                          // in a row, toes to the wall; the last one alone
  for (let i = 0; i < 7; i++) { if (t.q && i % 2) continue; const k = i < 4 ? 1 : .62, x = -.36 + i * .115 + (i > 1 ? .03 : 0) + (i > 3 ? .02 : 0), c = [C.soot, C.brown, C.oxblood, C.soot][i >> 1]; if (i > 3) t.box(.05, .034, .16, x, 0, -.04, 'paint', c, { rot: [0, (t.r() - .5) * .24, 0] }); else t.pad(.085 * k, .05 * k, .26 * k, x, 0, -.02 + (1 - k) * -.05, 'paint', c, { b: .02, rot: [0, (t.r() - .5) * .24, 0] }); if (!t.q) t.box(.074 * k, .055 * k, .11 * k, x, .045 * k, .05 * k, 'paint', mul(c, .7)); }
};
MAKE.stairs = t => {
  const { w, d, h } = t, side = t.e.side ?? 1, n = 11, rise = h / n, go = d / n, wood = t.base([[.36, .26, .165], [.46, .4, .29], [.3, .165, .09]]), run = t.r.pick([[.46, .125, .09], [.3, .33, .24], [.36, .28, .32]]), Z = i => d / 2 - i * go, x = w / 2, m = none(), c = none();
  for (let i = 0; i < n; i++) { const y = i * rise, z = Z(i), k = x - .15; face(m, [[-x, y, z], [x, y, z], [x, y + rise, z], [-x, y + rise, z]]); face(m, [[-x, y + rise, z], [x, y + rise, z], [x, y + rise, z - go], [-x, y + rise, z - go]]); if (t.q) continue; face(c, [[-k, y, z + .006], [k, y, z + .006], [k, y + rise + .006, z + .006], [-k, y + rise + .006, z + .006]]); face(c, [[-k, y + rise + .006, z + .006], [k, y + rise + .006, z + .006], [k, y + rise + .006, z - go], [-k, y + rise + .006, z - go]]); }
  t.add(m, 'paint', (X, y) => mul(wood, 1 - .3 * smooth(1, 2.1, y))); if (!t.q) t.add(c, 'carpet', (X, y) => mul(run, (Math.abs(X) > x - .2 ? .5 : 1) * (1 - .45 * smooth(1, 2.1, y))));
  t.quad(w, 2.57, 0, 0, -d / 2 + .005, 'paper', t.e.wall || [.5, .44, .33]);                            // where they end: a plain wall
  for (const e of side ? [side] : []) {
    const X = e * (x + .012), a = [[d / 2 + .03, 0], [-d / 2, 0], [-d / 2, h], [d / 2 + .03, rise + .04]], f = none(); face(f, (e > 0 ? a : a.slice().reverse()).map(([z, y]) => [X, y, z])); t.add(f, 'paint', mul(wood, 1.1)); if (t.q) { t.rod([X, 1, d / 2], [X, 2.5, -d / 2 + .8], .03, 'paint', wood); continue; }
    const up = z => (d / 2 - z) / go * rise, nx = e * (x - .04); t.box(.09, 1.08, .09, nx, 0, d / 2 + .02, 'paint', wood); t.pad(.12, .06, .12, nx, 1.08, d / 2 + .02, 'paint', wood, { b: .025, foot: .02, puff: .02 }); const zt = d / 2 - (2.52 - .95) / rise * go; t.rod([nx, .98, d / 2], [nx, 2.52, zt], .032, 'paint', mul(wood, 1.3));
    for (let i = 0; i < 8; i++) { const z = d / 2 - .1 - (i + .5) / 8 * (d / 2 - zt - .1); if (i === 5) continue; t.rod([nx, up(z), z], [nx, up(z) + .93, z], .013, 'paint', wood, { seg: 3 }); }
  }
  // Wet feet went up. None came down.
  if (!t.q && t.n % 2) for (let i = 0; i < 9; i++) t.flat(.075, .19, (i % 2 ? .08 : -.08), i * rise + rise + .01, Z(i) - go * .5, 'carpet', mul(run, .3), (i % 2 ? -.1 : .12));
};
function drape(t, shut) {
  const { w, h } = t, c = t.base([[.3, .11, .07], [.36, .27, .12], [.18, .23, .17], [.26, .2, .22]]), n = Math.max(1, w / 1.7), body = shut && !t.q && t.e.y < .35 && t.n % 3 === 0, bx = (t.r() - .5) * w * .4;
  const half = (x0, x1, folds) => t.add(cloth((u, v) => { const x = lerp(x0, x1, u), a = u * folds * PI, k = .028 + .012 * (1 - v), b = body ? .15 * Math.exp(-(((x - bx) / .24) ** 2)) * smooth(1.84, 1.62, v * h + t.e.y) * (v * h + t.e.y > 1.5 ? .7 : 1) : 0; return [x, v * h + (v ? 0 : Math.sin(a * 1.7) * .02), Math.sin(a) * k + b - .02]; }, Math.round(folds * (t.q ? 1 : 2)), t.q ? 1 : body ? 5 : 2, { width: Math.abs(x1 - x0) * 1.3, height: h }), 'carpet', (x, y, z) => mul(c, (.62 + 9 * clamp(z + .05, 0, .06)) * (.8 + .2 * smooth(0, .5, y))));
  if (shut) { const gap = body ? 0 : .03; half(-w / 2, -gap, Math.round(6 * n)); half(gap, w / 2, Math.round(6 * n)); } else { const k = Math.min(.42, w * .22); half(-w / 2, -w / 2 + k, 4); half(w / 2 - k, w / 2, 4); }
  t.box(w + .06, t.q ? .1 : .13, .11, 0, h - .1, 0, 'carpet', mul(c, .8), { no: 'k' }); if (body) for (const e of [-1, 1]) t.pad(.09, .055, .2, bx + e * .09, -(t.e.y || 0) + .005, .1, 'paint', C.soot, { b: .02, rot: [0, e * .15, 0] });       // (shoes)
}
MAKE.curtains = t => drape(t, false); MAKE.curtains_shut = t => drape(t, true);

/* ---------------------------------------------------------------- kitchen */
const TOPS = [[.62, .56, .4], [.34, .42, .36], [.6, .3, .2], [.42, .5, .54]];      // formica, oilcloth
MAKE.table = t => {
  const { w, d, h } = t, c = t.base([C.pine, C.oak, C.teak], () => 'table'), laid = t.e.stuff === 'table_laid', top = !t.tint && t.own % 3 && TOPS[t.own % 4]; t.legs(w - .16, d - .16, h - .03, .03, 'planks', mul(c, .85), { r1: .018 }); if (laid && !t.q) return;
  if (top) t.pad(w, .032, d, 0, h - .032, 0, 'paint', top, { b: .008 }); else t.box(w, .032, d, 0, h - .032, 0, 'planks', c, { no: '' }); t.box(w - .14, .09, d - .14, 0, h - .122, 0, 'planks', mul(c, .8), { no: 'bt' }); if (!t.q) { t.panel(.34, .07, .1, h - .115, d / 2 - .07, 'planks', c, .01); t.knob(.1, h - .08, d / 2 - .06, .014, C.brass); }
};
const dish = (t, x, y, z, rot) => t.turn([[.125, .022], [.08, .008], [0, .008]], 8, x, y, z, 'paint', C.china, { rot });      // (its upper side: nobody sees the other)
function plateful(t, x, y, z, food) {
  dish(t, x, y, z); t.add(put(plate(ring(.062, 6, 1, x * 9)), { rot: [-PI / 2, 0, 0] }), 'paint', food ? [.16, .08, .035] : [.36, .25, .13], { at: [x + .006, y + .0105, z] });
  if (food) { t.pad(.07, .035, .06, x - .03, y + .01, z + .02, 'paint', [.62, .53, .3], { b: .016, puff: .008 }); t.pad(.08, .025, .045, x + .03, y + .01, z - .015, 'paint', [.13, .055, .03], { b: .01, rot: [0, .5, 0] }); t.pad(.05, .022, .05, x - .015, y + .01, z - .045, 'paint', [.1, .17, .05], { b: .012 }); }
}
MAKE.table_laid = t => {
  const { w, d, h } = t, c = t.r.pick(TOPS), k = (u, a) => (u - .5) * a; MAKE.table(t); if (t.q) { t.flat(w + .02, d + .02, 0, h + .006, 0, 'cloth', mul(c, 1.25)); return; }
  t.flat(w + .03, d + .03, 0, h + .004, 0, 'cloth', mul(c, 1.25)); for (const [a, l, yaw] of [[d / 2, w, 0], [d / 2, w, PI], [w / 2, d, PI / 2], [w / 2, d, -PI / 2]]) t.add(cloth((u, v) => [k(u, l + .03), h + .004 - (1 - v) * (.17 + .02 * Math.sin(u * 19)), a + .015 + (1 - v) * (.012 + .012 * Math.sin(u * 16 + a))], 5, 1), 'cloth', (x, y) => mul(c, .95 + 1.8 * clamp(y - h + .17, 0, .17)), { rot: [0, yaw, 0] });
  const full = t.n % 4; [[-.3, .24, 0], [.3, .24, 0], [-.3, -.24, PI], [.3, -.24, PI]].forEach(([x, z, yaw], i) => {
    plateful(t, x, h + .006, z * .82, i === full); const s = z > 0 ? 1 : -1; for (const e of [-1, 1]) t.flat(.014, .17, x + e * (i === full ? .15 : .15 - (e > 0 ? .06 : 0)), h + (i === full || e < 0 ? .008 : .03), z * .84 + s * .01, 'paint', C.chrome, i === full ? 0 : e * .35 * (t.r() + .3)); cup(t, x + .16 * s, h + .005, z * .82 - s * .13, i !== full);
  });
  teapot(t, .02, h + .005, 0); t.turn([[.03, 0], [.03, .07], [.012, .1]], 5, -.09, h + .005, .05, 'paint', C.oxblood); t.flat(.2, .13, -.52, h + .02, .02, 'planks', C.pine, .2); t.pad(.17, .08, .1, -.52, h + .02, .02, 'paint', [.42, .23, .09], { b: .035, puff: .008 });
};
MAKE.table_small = t => { const { w, d, h } = t, c = t.base(TOPS, () => 'small'); t.pad(w, .03, d, 0, h - .03, 0, 'paint', c, { b: .008 }); t.legs(w - .1, d - .1, h - .03, .015, 'paint', C.chrome, { r1: .013, splay: .02 }); if (!t.q) { t.box(w - .06, .05, d - .06, 0, h - .08, 0, 'paint', C.chrome, { no: 'bt' }); cup(t, .15, h, .1); t.flat(.3, .22, -.13, h + .004, .02, 'paper', C.paper, .4); } };
function chair(t, m) {
  const s = t.s; t.s = m; const kind = t.own % 2, c = t.base([C.oak, C.pine, [1, 1.05, .8]], () => 'table'), S = .45, W = .39, D = .38, under = (a, b, l, k) => { if (t.e.stuff === 'chair_down') t.add(put(plate([[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]]), { rot: [PI / 2, 0, 0] }), l, k, { at: [0, S - .03, .01] }); };
  if (kind) {                                                // a kitchen chair of wood: three rails across its back
    t.pad(W + .02, .035, D + .03, 0, S - .02, .01, 'planks', c, { b: .01, puff: -.008 }); under(W + .02, D + .03, 'planks', mul(c, .7)); for (const e of [-1, 1]) { t.rod([e * (W / 2 - .03), S - .02, D / 2 - .03], [e * W / 2, 0, D / 2], .021, 'planks', c, { r1: .014 }); t.rod([e * (W / 2 - .02), S - .02, -D / 2 + .02], [e * W / 2, 0, -D / 2 - .03], .021, 'planks', c, { r1: .014 }); t.rod([e * (W / 2 - .02), S - .02, -D / 2 + .02], [e * (W / 2 - .01), .9, -D / 2 - .05], .017, 'planks', c); if (!t.q) t.rod([e * (W / 2 - .01), .17, D / 2 - .01], [e * (W / 2 - .01), .17, -D / 2 - .015], .009, 'planks', c, { seg: 3 }); }
    for (const [y, k] of t.q ? [[.8, .1]] : [[.6, .045], [.71, .045], [.82, .075]]) t.box(W - .04, k, .016, 0, y, -D / 2 - .012 - (y - .6) * .09, 'planks', mul(c, 1.1), { rot: [-.1, 0, 0], no: '' });
  } else {                                                    // or of steel tube, its seat and back in plastic
    const v = t.tint || [[.5, .08, .05], [.12, .22, .26], [.55, .45, .2]][t.own % 3]; t.pad(W, .055, D, 0, S - .035, .01, 'paint', v, { b: .02, puff: .012 }); under(W, D, 'planks', C.oak); t.pad(W - .02, .2, .045, 0, .67, -D / 2 - .035, 'paint', v, { b: .018, rot: [-.12, 0, 0] });
    for (const e of [-1, 1]) { t.rod([e * (W / 2 - .02), S - .03, D / 2 - .03], [e * W / 2, 0, D / 2 + .01], .012, 'paint', C.chrome); t.pipe([[e * W / 2, 0, -D / 2 - .03], [e * (W / 2 - .01), S - .02, -D / 2 + .01], [e * (W / 2 - .015), .84, -D / 2 - .055]], .012, 'paint', C.chrome); }
  }
  t.s = s;
}
MAKE.chair = t => chair(t, t.s);
MAKE.chair_down = t => { const m = new Shape(); chair(t, m); t.s.join(m, { at: [0, .305, .43], rot: [-PI / 2 - .06, 0, 0] }); };
MAKE.stool = t => { const c = t.base([C.oak, C.pine]), h = t.h; t.can(.165, .035, t.q ? 6 : 10, 0, h - .035, 0, 'planks', c); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 + .5; t.rod([Math.sin(a) * .1, h - .03, Math.cos(a) * .1], [Math.sin(a) * .17, 0, Math.cos(a) * .17], .018, 'planks', c); if (!t.q) { const b = a + PI * 2 / 3; t.rod([Math.sin(a) * .145, .18, Math.cos(a) * .145], [Math.sin(b) * .145, .18, Math.cos(b) * .145], .009, 'planks', c, { seg: 3 }); } } };
const grime = c => (x, y, z) => mul(mul(c, [1, .97, .9]), .74 + .26 * smooth(.02, .5, y) + fbm(x * 5, y * 3, z * 5, 3, 2) * .12);
MAKE.cooker = t => {
  const { w, d } = t, c = t.base([C.enamel, C.cream]), z = d / 2 - .02, g = grime(c), T = .92; t.box(w, .84, d - .04, 0, .06, 0, 'paint', g, { no: 'bt' }); t.flat(w, d - .04, 0, .9, 0, 'paint', C.soot); t.box(w, .5, .05, 0, .9, -d / 2 + .045, 'paint', g, { no: 'bk' }); t.pad(w, .13, .3, 0, 1.29, -d / 2 + .17, 'paint', g, { b: .02 }); if (t.q) return;
  t.box(w - .08, .06, d - .1, 0, 0, 0, 'paint', C.soot, { no: 'bt' }); t.panel(w - .05, .5, 0, .2, z, 'paint', c); t.box(w - .16, .02, .03, 0, .64, z + .03, 'paint', C.chrome, { no: '' }); t.quad(w - .1, .02, 0, .165, z + .002, 'paint', C.dark); t.box(w - .06, .1, .26, 0, 1.2, -d / 2 + .2, 'paint', C.dark, { no: 'b' });
  for (const [i, x, y] of [[0, -.13, .1], [1, .13, .1], [2, -.13, -.13], [3, .13, -.13]]) { t.turn([[.088, 0], [.072, .017], [0, .008]], 6, x, .901, y, 'iron', C.black); if (i === 0) t.turn([[.05, .004], [.064, .024]], 7, x, .905, y, 'paint', [.12, .42, 1.6], { glow: .9 }); }      // (one ring still burns)
  for (let i = 0; i < 5; i++) t.box(.036, .036, .026, -w / 2 + .07 + i * .105, .785, z + .013, 'paint', i === 2 ? C.oxblood : C.soot, { no: 'k', rot: [0, 0, 0] }); pan(t, .13, .916, -.1, .085, .1, -.5);
};
function pan(t, x, y, z, r, h, yaw, c = C.steel) { t.can(r, h, 9, x, y, z, 'paint', c, { open: 1 }); t.add(put(plate(ring(r, 9)), { rot: [-PI / 2, 0, 0] }), 'paint', C.bake, { at: [x, y + h * .7, z] }); t.rod([x + Math.cos(yaw) * r, y + h * .85, z - Math.sin(yaw) * r], [x + Math.cos(yaw) * (r + .17), y + h * .95, z - Math.sin(yaw) * (r + .17)], .01, 'paint', C.soot, { seg: 3 }); return t; }
MAKE.kettle = t => { const c = t.base([C.chrome, C.enamel, [.3, .42, .36]]); t.turn([[.1, 0], [.105, .03], [.09, .11], [.045, .145], [.015, .15], [.018, .17], [0, .175]], t.q ? 5 : 9, 0, 0, 0, 'paint', (x, y) => mul(c, .55 + .45 * smooth(0, .06, y))); if (t.q) return; t.pipe([[.08, .06, 0, .02], [.125, .1, 0, .013], [.145, .135, 0, .01]], .01, 'paint', c); t.pipe([[-.075, .12, 0], [-.05, .2, 0], [.03, .215, 0], [.07, .13, 0]], .008, 'paint', C.soot); };
function teapot(t, x, y, z, c = [.2, .1, .055]) { t.add(loft([[0, .04, .04], [.04, .068, .068], [.09, .06, .06], [.13, .02, .02]], 7, { cap: true }), 'paint', c, { at: [x, y, z] }); t.pipe([[x + .06, y + .045, z, .015], [x + .115, y + .11, z, .008]], .01, 'paint', c, 3); t.pipe([[x - .055, y + .095, z], [x - .1, y + .08, z], [x - .062, y + .035, z]], .008, 'paint', c, 3); return t; }
MAKE.teapot = t => teapot(t, 0, 0, 0, t.base([[.2, .1, .055], C.china, [.1, .2, .22]]));
MAKE.cups = t => { cup(t, -.1, .008, .04); cup(t, .11, 0, -.05); if (!t.q) { dish(t, -.1, 0, .04); t.box(.1, .004, .014, -.02, .008, .11, 'paint', C.chrome, { rot: [0, .5, 0] }); } };
MAKE.plates = t => { for (let i = 0; i < 3; i++) t.turn([[.07, 0], [.13, .02], [.07, .012]], t.q ? 5 : 8, (t.r() - .5) * .03, i * .016, (t.r() - .5) * .03, 'paint', C.china); plateful(t, .01, .045, 0, false); };
MAKE.pans = t => { pan(t, -.12, 0, 0, .1, .12, 2.6); pan(t, .13, 0, .03, .08, .08, .3, [.5, .17, .06]); if (!t.q) t.turn([[.1, 0], [.02, .025], [.014, .045], [0, .045]], 8, -.12, .121, .01, 'paint', C.steel, { rot: [.08, 0, 0] }); };
MAKE.sink = t => {
  const { w, d } = t, c = t.base([C.cream, C.green, C.blue], () => 'unit'), z = d / 2 - .03, H = .86, X = -w / 2 + .32; t.box(w, H - .08, d - .06, 0, .08, 0, 'paint', grime(c), { no: 'bt' }); t.box(w - .06, .08, d - .14, 0, 0, 0, 'paint', C.soot, { no: 'bt' });
  // A deep white sink and its wooden drainer, crocks piled on it.
  const tub = (x0, x1, z0, z1, y, deep) => { const m = none(), i = .035, o = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], n = [[x0 + i, z1 - i], [x1 - i, z1 - i], [x1 - i, z0 + i], [x0 + i, z0 + i]]; for (let k = 0; k < 4; k++) { const a = o[k], b = o[(k + 1) % 4], e = n[k], f = n[(k + 1) % 4]; face(m, [[a[0], y - .22, a[1]], [b[0], y - .22, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]]); face(m, [[a[0], y, a[1]], [b[0], y, b[1]], [f[0], y, f[1]], [e[0], y, e[1]]]); face(m, [[e[0], y, e[1]], [f[0], y, f[1]], [f[0], y - deep, f[1]], [e[0], y - deep, e[1]]]); } face(m, n.map(([a, b]) => [a, y - deep, b])); return m; };
  t.add(tub(-w / 2, -w / 2 + .62, -d / 2 + .02, d / 2, .92, .16), 'paint', (x, y, z) => mul(C.enamel, .8 + .2 * smooth(.74, .92, y))); t.box(w - .62, .03, d - .02, .31, .875, 0, 'planks', C.pine); if (t.q) return;
  for (let i = 0; i < 5; i++) t.flat(.014, d - .1, i * .11 + .06, .907, 0, 'planks', mul(C.pine, .45)); for (const e of [-1, 1]) { t.pipe([[X + e * .1, 1.06, -d / 2, .015], [X + e * .09, 1.075, -d / 2 + .12, .014], [X + e * .08, 1, -d / 2 + .16, .012]], .013, 'paint', C.brass, 3); t.box(.05, .014, .014, X + e * .1, 1.105, -d / 2 + .05, 'paint', C.brass); }
  t.flat(.53, d - .1, X - .01, .82, 0, 'glass', [.9, .85, .7]); dish(t, X + .05, .84, .02, [.4, .5, .1]);      // grey water, plates under it
  for (let i = 0; i < 2; i++) { const x = i ? .3 : -.28; t.panel(.52, .62, x, .14, z, 'paint', mul(c, 1.12)); t.knob(x + (i ? -.2 : .2), .5, z + .012); } dish(t, .3, .915, .04); t.turn([[.03, 0], [.038, .07]], 5, .47, .91, -.1, 'paint', C.china); t.add(cloth((u, v) => [.02 + u * .3, .62 + v * .32, z + .035 + Math.sin(u * 7) * .008], 3, 1), 'cloth', C.dirty);
};
function cupboards(t, H, y0, c, top) {
  const { w, d } = t, z = d / 2 - (top ? .03 : 0), n = Math.max(1, Math.round(w / .5)), k = w / n, open = n > 1 ? t.n % n : -1; t.box(w, H - y0, d - (top ? .06 : 0), 0, y0, 0, 'paint', grime(c), { no: top ? 'bt' : '' }); if (t.q) return;
  for (let i = 0; i < n; i++) { const x = -w / 2 + (i + .5) * k; if (i === open) { t.quad(k - .05, H - y0 - .08, x, y0 + .04, z + .002, 'paint', C.dark); t.leaf(k - .03, H - y0 - .05, x - k / 2 + .015, y0 + .025, z + .012, .5 + t.r() * .9, 'paint', mul(c, 1.1)); if (!top) for (let j = 0; j < 3; j++) t.can(.035, .1 + t.r() * .06, 6, x - k * .25 + j * .11, y0 + .06, z - .02, 'paint', t.r.pick([[.4, .09, .05], [.12, .24, .2], C.cream])); continue; } t.panel(k - .03, H - y0 - .05, x, y0 + .025, z, 'paint', mul(c, 1.1)); t.knob(x + (i % 2 ? -1 : 1) * (k / 2 - .06), top ? H - .14 : y0 + .1, z + .012, .013, C.chrome); }
}
MAKE.unit = t => { const { w, d, h } = t, c = t.base([C.cream, C.green, C.blue], () => 'unit'); cupboards(t, h - .035, .08, c, true); t.box(w - .02, .08, d - .14, 0, 0, 0, 'paint', C.soot, { no: 'bt' }); t.pad(w, .035, d, 0, h - .035, 0, 'paint', t.r.pick(TOPS), { b: .008 }); };
MAKE.cupboard_wall = t => cupboards(t, t.h, 0, t.base([C.cream, C.green, C.blue], () => 'unit'), false);
MAKE.larder = t => {                                         // a kitchenette: cupboards, a flap let down in the middle, two doors above
  const { w, d, h } = t, c = t.base([C.cream, C.green, C.blue], () => 'unit'), z = d / 2, a = mul(c, 1.12), b = t.r.pick([C.green, C.cream, C.oxblood]); t.shell(w, h - .06, d, 0, .06, 0, 'paint', grime(c), mul(C.cream, .3)); t.box(w - .06, .06, d - .06, 0, 0, 0, 'paint', C.soot, { no: 'bt' }); if (t.q) { t.box(w - .04, .74, .02, 0, .08, z - .02, 'paint', a, { no: 'bk' }); return; }
  t.box(w - .05, .02, d - .03, 0, .8, 0, 'paint', a, { no: 'bk' }); t.box(w - .05, .02, d - .03, 0, 1.22, 0, 'paint', a, { no: 'k' }); for (const e of [-1, 1]) { t.panel(w / 2 - .03, .7, e * w / 4, .09, z - .01, 'paint', a, .02); t.knob(e * .05, .5, z + .012, .013, C.chrome); } t.box(w - .06, .018, .34, 0, .802, z + .16, 'paint', C.cream, { no: '' });       // the flap, bread and its knife on it
  t.pad(.2, .1, .11, -.12, .82, z + .13, 'paint', [.42, .23, .09], { b: .04, rot: [0, .3, 0] }); t.box(.02, .006, .2, .07, .82, z + .15, 'paint', C.chrome, { rot: [0, .4, 0] }); t.panel(w / 2 - .03, .48, -w / 4, 1.25, z - .01, 'paint', b, .02); t.leaf(-(w / 2 - .03), .48, w / 2 - .015, 1.25, z + .01, 1.2, 'paint', b); t.knob(-.05, 1.4, z + .012, .013, C.chrome);
  for (let i = 0; i < 4; i++) { t.can(.04, .1 + t.r() * .08, 6, .04 + i * .095, 1.245, .05 - (i % 2) * .08, 'paint', t.r.pick([[.4, .09, .05], [.12, .24, .2], C.cream, C.brass])); if (i % 2) t.can(.045, .13, 6, -.28 + i * .14, .825, -.05, 'paint', mul(C.cream, .9)); }
};
MAKE.fridge = t => { const { w, d, h } = t, c = t.base([C.enamel, C.cream]), z = d / 2; t.pad(w, h, d - .06, 0, 0, -.03, 'paint', grime(c), { b: .06, puff: .01 }); t.pad(w - .01, h - .2, .06, 0, .14, z - .035, 'paint', c, { b: .012 }); if (t.q) return; t.quad(w - .02, .008, 0, .125, z - .055, 'paint', C.dark); t.pad(.03, .2, .04, -w / 2 + .06, .72, z + .01, 'paint', C.chrome, { b: .012 }); t.box(.16, .03, .006, .1, 1.02, z - .004, 'paint', C.chrome, { no: 'bk' }); };
MAKE.fridge_open = t => {
  const { w, d, h } = t, c = t.base([C.enamel, C.cream]), z = d / 2 - .06; t.shell(w, h, d - .06, 0, 0, -.03, 'paint', grime(c), (x, y) => mul([.62, .82, .86], .35 + .75 * smooth(.2, 1.1, y)), .045, { glow: (x, y) => .12 + .32 * smooth(.3, 1.15, y) }); t.leaf(w, h - .02, -w / 2, .01, z + .03, 1.75, 'paint', c, .06); if (t.q) return;
  for (const y of [.4, .62, .84]) t.box(w - .1, .012, d - .14, 0, y, -.03, 'paint', C.chrome, { no: 'kb', glow: .1 }); bottle(t, -.15, .855, .05, .8, [.78, .8, .76], 6, 'paint'); t.pad(.17, .09, .13, .1, .632, .02, 'paint', [.62, .55, .42], { b: .03, puff: .01 }); t.pad(.3, .15, .2, .02, .412, 0, 'paper', [.55, .5, .42], { b: .06, puff: .02 }); t.can(.05, .07, 7, .12, .852, .02, 'paint', C.oxblood);       // (something wrapped in paper)
};
MAKE.mangle = t => {
  const { w, d, h } = t, c = t.base([[.6, 1, .8], [.75, .85, 1.1], [1.3, .6, .5]]), L = w - .2, x0 = -.06; for (const e of [-1, 1]) { const x = x0 + e * L / 2; for (const b of [-1, 1]) t.rod([x, .74, b * .08], [x, 0, b * d / 2 * .92], .024, 'iron', c); t.box(.045, .46, .17, x, .72, 0, 'iron', c); t.rod([x, .2, .19], [x, .2, -.19], .014, 'iron', c, { seg: 3 }); }
  for (const [y, k] of [[.84, C.pine], [1.005, C.dirty]]) t.add(put(tube([[-L / 2 + .02, y, 0, .078], [L / 2 - .02, y, 0, .078]], t.q ? 5 : 9, { cap: false }), { at: [x0, 0, 0] }), y > 1 ? 'cloth' : 'planks', k); t.box(L, .05, .09, x0, h - .07, 0, 'iron', c); if (t.q) return;
  t.box(L - .02, .02, .3, x0, .68, .1, 'planks', C.pine, { rot: [.14, 0, 0] }); const hx = w / 2 - .06; t.add(hoop(.2, .014, 14, 3), 'iron', c, { at: [hx, .92, 0], rot: [0, 0, PI / 2] }); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + .3; t.rod([hx, .92, 0], [hx, .92 + Math.cos(a) * .2, Math.sin(a) * .2], .009, 'iron', c, { seg: 3 }); } t.rod([hx, 1.06, .13], [hx + .1, 1.06, .13], .014, 'planks', C.pine); t.rod([x0 + L / 2, .92, 0], [hx, .92, 0], .015, 'iron', c); t.can(.035, .06, 5, x0, h - .02, 0, 'iron', c);
  t.add(cloth((u, v) => [x0 + (u - .5) * L * .72 + Math.sin(v * 5) * .012, .3 + v * .62 - (u - .4) ** 2 * .3, .17 - Math.sin(v * 1.5) * .12 + Math.sin(u * 11) * .012], 5, 3, { both: true }), 'cloth', (x, y) => mul(C.linen, .65 + .5 * smooth(.3, .8, y)));      // a sheet, half through
};
MAKE.ironing_board = t => {
  const { w, h } = t, H = h, c = t.r.pick(COATS); t.add(put(extrude([[-w / 2, -.16], [w / 2 - .3, -.16], [w / 2 - .06, -.09], [w / 2, 0], [w / 2 - .06, .09], [w / 2 - .3, .16], [-w / 2, .16]], .035), { rot: [-PI / 2, 0, 0], at: [0, H - .02, 0] }), 'cloth', C.dirty); for (const e of [-1, 1]) for (const b of [-1, 1]) t.rod([-.04 + e * .06, H - .04, b * .1], [-.04 + e * .36, 0, b * .15], .014, 'planks', C.pine); if (t.q) return;
  t.add(cloth((u, v) => { const x = -.52 + u * .5, a = (v - .5) * 1.9, y = H + .006 - Math.max(0, Math.abs(a) * .3 - .155) * (1 + .3 * Math.sin(u * 6)); return [x, y, -clamp(a * .3, -.18 - .02 * Math.sin(u * 9), .18 + .02 * Math.sin(u * 7))]; }, 4, 6), 'cloth', (x, y, z) => mul([1.2, 1.25, 1.4], Math.hypot((x + .2) * 1.2, z) < .07 ? .16 : 1));       // a shirt, and what an iron left on too long does to one
  t.pad(.1, .055, .2, .2, H, .02, 'paint', C.chrome, { b: .02, rot: [-1.35, PI / 2, 0] }); t.pipe([[.24, H + .05, .02], [.29, H + .09, .02], [.29, H + .16, .02], [.23, H + .19, .02]], .011, 'paint', C.soot); t.pipe([[.23, H + .16, .02], [.36, H + .1, .1], [.42, H - .1, .2], [.4, .02, .22]], .005, 'cloth', C.dark, 3);
};
MAKE.sewing_machine = t => {
  const { w, d, h } = t, iron = [.5, .5, .52], y = h; t.box(w, .035, d, 0, h - .035, 0, 'planks', C.oak); for (const e of [-1, 1]) { const x = e * (w / 2 - .1); for (const b of [-1, 1]) t.rod([x, h - .03, b * .1], [x, 0, b * .19], .016, 'iron', iron); if (!t.q) for (let i = 1; i < 4; i++) t.rod([x, i * .17, .09 + .09 * (1 - i * .23)], [x, i * .17, -.09 - .09 * (1 - i * .23)], .008, 'iron', iron, { seg: 3 }); } t.box(w - .22, .03, .24, 0, .09, .02, 'iron', iron, { rot: [.15, 0, 0] });
  t.pad(.36, .03, .17, .03, y, 0, 'paint', C.soot, { b: .01 }); t.pad(.08, .24, .1, .16, y + .02, 0, 'paint', C.soot, { b: .025 }); t.pad(.32, .075, .08, .02, y + .2, 0, 'paint', C.soot, { b: .025 }); t.pad(.075, .16, .085, -.12, y + .115, 0, 'paint', C.soot, { b: .02 }); if (t.q) return;
  t.add(hoop(.06, .012, 9, 3), 'paint', C.chrome, { at: [.225, y + .2, 0], rot: [0, 0, PI / 2] }); t.rod([-.12, y + .12, 0], [-.12, y + .035, 0], .005, 'paint', C.chrome, { seg: 3 }); t.box(.14, .006, .012, .02, y + .24, .041, 'paint', C.brass, { no: 'k' }); t.rod([.12, y + .275, 0], [.12, y + .32, 0], .012, 'cloth', [.5, .1, .08]);
  const c = t.r.pick(STUFFS); t.add(cloth((u, v) => { const s = (1 - v) * .75, over = Math.max(0, s - .33); return [-.3 + u * .34 + Math.sin(v * 6) * .015, y + .036 - over, -.1 + Math.min(s, .34) + (over ? .012 * Math.sin(u * 9 + v * 3) + .012 : 0)]; }, 5, 5), 'carpet', c);
};
MAKE.clothes_horse = t => {
  const { w, d, h } = t; for (const e of [-1, 1]) for (const b of [-1, 1]) t.rod([e * w / 2, h, b * .03], [e * w / 2, 0, b * d / 2], .012, 'planks', C.pine); const at = (i, b) => [h - .02 - i * .3, b * (.035 + (d / 2 - .035) * i * .3 / h)];
  for (const b of [-1, 1]) for (let i = 0; i < 3; i++) { const [y, z] = at(i, b); if (!t.q) t.rod([-w / 2, y, z], [w / 2, y, z], .01, 'planks', C.pine, { seg: 3 }); }
  [[-.22, .3, .52, 0, C.linen], [.14, .34, .7, 0, [.5, .62, .8]], [-.12, .4, .4, 1, C.dirty], [.25, .22, .34, 1, [1.1, .5, .42]]].forEach(([x, a, l, i, c]) => { const [y, z] = at(i, 1); t.add(cloth((u, v) => [x + (u - .5) * a, y + .014 - (1 - v) * l, z + .02 + (1 - v) * l * .19 + Math.sin(u * 8 + v) * .012], t.q ? 1 : 4, t.q ? 1 : 2, { both: true }), 'cloth', (X, Y) => mul(c, .8 + .3 * smooth(y - l, y, Y))); });
};

/* ---------------------------------------------------------------- bathroom, bedroom */
const oval = (y, a, b, z = 0) => [y, a, b, 0, z];
function tub(t, full) {
  const { w, d, h } = t, a = w / 2, b = d / 2, s = t.q ? 8 : 14, c = C.enamel; t.add(loft([oval(.1, a * .55, b * .74), oval(.2, a * .76, b * .84), oval(h - .06, a * .92, b * .95), oval(h - .03, a, b), oval(h, a * .97, b * .985), oval(h - .02, a * .87, b * .93)], s), 'paint', (x, y, z) => mul(c, .72 + .28 * smooth(.1, .5, y)));
  t.add(loft([oval(h - .02, a * .87, b * .93), oval(.34, a * .76, b * .85), oval(.16, a * .45, b * .66)].reverse(), s, { back: true }), 'paint', (x, y, z) => mul([.6, .57, .47], .45 + .55 * smooth(.16, h, y))); const lid = put(plate(ring(1, s)), { rot: [-PI / 2, 0, 0] });
  if (full) t.add(lid, 'glass', [.55, .62, .55], { at: [0, .44, 0], scale: [a * .81, 1, b * .89] }); else t.add(lid, 'paint', mul([.6, .52, .4], .4), { at: [0, .162, 0], scale: [a * .46, 1, b * .67] }); if (t.q) return;
  for (const e of [-1, 1]) for (const f of [-1, 1]) t.rod([e * a * .6, .17, f * b * .62], [e * a * .78, 0, f * b * .68], .032, 'iron', C.iron, { r1: .02 }); for (const e of [-1, 1]) { t.pipe([[e * .09, h - .02, -b + .04, .013], [e * .09, h + .09, -b + .05, .015], [e * .09, h + .1, -b + .12, .013], [e * .09, h + .05, -b + .15, .011]], .013, 'paint', C.chrome); t.box(.06, .014, .014, e * .09, h + .12, -b + .06, 'paint', C.chrome); }
  if (full) { for (const [x, z, k] of [[-.09, -.12, .075], [.1, -.08, .07]]) t.add(loft([[.43, k, k * 1.1], [.47, k * .8, k * .85], [.5, k * .35, k * .4]], 7, { cap: true }), 'paint', mul(C.skin, .5), { at: [x, 0, z] }); }          // (two knees)
  t.add(cloth((u, v) => { const q = (v - .5) * .9, over = Math.max(0, Math.abs(q) - .05); return [a * .92 + Math.sign(.5 - v) * (.03 + Math.min(.02, over)) + Math.sin(u * 9) * .006, h + .012 - over, .22 - (u - .5) * .34]; }, 4, 5), 'cloth', [1.15, .75, .62]);
}
MAKE.bath = t => tub(t, false); MAKE.bath_full = t => tub(t, true);
MAKE.basin = t => {
  const { w, d, h } = t, s = t.q ? 7 : 12, c = C.enamel, z = .03; t.add(loft([[0, .11, .1], [.05, .085, .08], [h - .28, .07, .07], [h - .2, .1, .1]], t.q ? 5 : 8), 'paint', grime(c), { at: [0, 0, -.06] }); t.add(loft([oval(h - .22, .1, .09), oval(h - .12, w * .4, d * .38, z), oval(h - .02, w / 2, d * .46, z), oval(h, w * .49, d * .45, z), oval(h, w * .4, d * .34, z + .03)], s), 'paint', c);
  t.add(loft([oval(h - .1, w * .2, d * .16, z + .03), oval(h, w * .4, d * .34, z + .03)], s, { back: true }), 'paint', mul(c, .6)); t.flat(w * .4, d * .32, 0, h - .1, z + .03, 'glass', C.white); t.box(w, .1, .06, 0, h - .06, -d / 2 + .035, 'paint', c, { no: 'k' }); if (t.q) return;
  for (const e of [-1, 1]) { t.pipe([[e * .14, h, -d / 2 + .07, .013], [e * .14, h + .06, -d / 2 + .075, .014], [e * .13, h + .055, -d / 2 + .14, .011]], .013, 'paint', C.chrome); t.box(.045, .012, .012, e * .14, h + .075, -d / 2 + .075, 'paint', C.chrome); } t.can(.03, .09, 6, .0, h + .04, -d / 2 + .05, 'paint', [.3, .42, .4]); t.rod([.0, h + .1, -d / 2 + .05], [.03, h + .19, -d / 2 + .05], .004, 'paint', C.oxblood, { seg: 3 });
};
MAKE.toilet = t => {
  const { d } = t, s = t.q ? 7 : 11, c = C.enamel, z = .12; t.add(loft([[0, .12, .17, 0, -.02], [.05, .1, .14, 0, -.02], [.24, .12, .17, 0, .04], [.38, .18, .22, 0, z], [.4, .18, .22, 0, z]], s), 'paint', grime(c)); t.add(loft([[.18, .07, .08, 0, z], [.4, .13, .17, 0, z]], s, { back: true }), 'paint', mul([.6, .52, .38], .5)); t.flat(.13, .15, 0, .19, z, 'glass', C.white);
  t.add(loft([[.4, .185, .225, 0, z], [.425, .18, .22, 0, z], [.425, .12, .155, 0, z], [.4, .12, .155, 0, z]], s), 'paint', C.soot); t.pad(.4, .34, .17, 0, .43, -d / 2 + .09, 'paint', c, { b: .02 }); t.box(.2, .3, .1, 0, .15, -d / 2 + .08, 'paint', c, { no: 'kbt' }); if (t.q) return;
  t.add(put(crate(.35, .4, .02, ''), { at: [0, .43, -d / 2 + .215], rot: [-.09, 0, 0] }), 'paint', C.soot); t.box(.07, .015, .02, -.13, .7, -d / 2 + .185, 'paint', C.chrome); t.flat(.2, .28, .28, .006, .1, 'paper', C.paper, .4);
};
// Beds. The head at -z. lie: 0 made, 1 thrown back, 2 somebody under it, 3 a bare mattress on springs.
function person(x, z, s) {                                   // how high a sleeper lies above the mattress: on the side, knees drawn up; the face covered too
  const b = (cx, cz, rx, rz, h) => { const k = 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2; return k > 0 ? h * Math.sqrt(k) : 0; }, m = Math.max(b(.02 * s, -.68, .15, .17, .22), b(0, -.3, .26, .34, .27), b(.03 * s, .05, .24, .3, .24), b(.17 * s, .3, .2, .34, .17), b(.05 * s, .62, .16, .34, .12), b(.1 * s, .86, .12, .12, .14)); return m;
}
function bed(t, lie, hospital = false) {
  const { w, d } = t, r = t.r, wood = t.base(WOODS, () => 'bed'), H = hospital ? .6 : .42, W = w - .06, z0 = -d / 2 + .06, L = d - .12, blanket = hospital ? [.34, .4, .4] : mul(t.r.pick([[.4, .12, .09], [.2, .28, .22], [.42, .33, .18], [.22, .25, .34]]), .95), s = t.n % 2 ? 1 : -1, sheet1 = mul(C.linen, hospital ? 1.1 : .95);
  if (hospital || lie === 3) {                               // an iron bedstead: posts, rails, and bars upright only
    const c = hospital ? C.white : C.dark, up = hospital ? .98 : .95; for (const [z, k] of [[-d / 2 + .02, up], [d / 2 - .02, up - .16]]) { t.pipe([[-W / 2, 0, z], [-W / 2, k - .06, z], [-W / 2 + .06, k, z], [W / 2 - .06, k, z], [W / 2, k - .06, z], [W / 2, 0, z]], .016, 'paint', c); if (!t.q) { const n = hospital ? 5 : 7; for (let i = 1; i <= n; i++) t.rod([-W / 2 + W * i / (n + 1), H - .12, z], [-W / 2 + W * i / (n + 1), k, z], .007, 'paint', c, { seg: 3 }); } }
    t.box(W, .04, L, 0, H - .16, 0, 'paint', c, { no: '' });
  } else {
    t.pad(w, .92, .05, 0, 0, -d / 2 + .03, 'paint', wood, { b: .02 }); t.pad(w, .56, .045, 0, 0, d / 2 - .025, 'paint', wood, { b: .02 }); if (!t.q) { t.panel(w - .24, .3, 0, .52, -d / 2 + .055, 'paint', mul(wood, 1.4)); } for (const e of [-1, 1]) t.box(.03, .16, L, e * (W / 2 - .01), .2, 0, 'paint', wood, { no: 'kf' });
  }
  const ticking = (x, y, z) => mul([1.15, 1.05, .85], lie === 3 && Math.hypot(x - .08, (z - .1) * .8) < .26 ? .42 : .9 + .12 * fbm(x * 6, 0, z * 6, 4, 2));
  if (lie === 3) { t.add(cloth((u, v) => [(u - .5) * (W - .06), H + .02 + .02 * fbm(u * 5, v * 7, 1, t.n % 50, 2) - (v < .05 ? .0 : 0), d / 2 - .1 - v * (L - .1)], t.q ? 1 : 6, t.q ? 1 : 8, {}), 'cloth', ticking); t.box(W - .06, .15, L - .1, 0, H - .13, -.0, 'cloth', mul([1.15, 1.05, .85], .7), { no: 'bt' }); return; }
  t.box(W - .02, .18, L, 0, H - .16, 0, 'cloth', mul(sheet1, .8), { no: 'b' }); const two = w > 1.15, px = two ? [-W / 4, W / 4] : [0];
  if (lie !== 2) px.forEach((x, i) => t.pad(two ? W / 2 - .05 : W - .18, .12, .36, x, H + .01, z0 + .22, 'cloth', (X, y, Z) => mul(sheet1, lie === 1 && i === 0 ? 1 - .45 * Math.exp(-(((X - x) / .13) ** 2 + ((Z - z0 - .22) / .1) ** 2)) : 1), { b: .05, puff: lie === 1 && i === 0 ? -.06 : .02, foot: .03, rot: [0, lie ? (r() - .5) * .3 : 0, 0] }));
  const y0 = H + .03, nu = t.q ? 4 : lie === 2 ? 12 : lie === 1 ? 9 : 6, nv = t.q ? 4 : lie === 2 ? 14 : lie === 1 ? 7 : 5, top = lie === 2 ? z0 + .03 : z0 + .44, cx = two ? -W / 4 * s : 0;
  // The blanket: over the mattress and down its sides (drop), its upper end toward the pillows.
  const drop = hospital ? .16 : .24, half = W / 2 + .015, over = (u, n) => { const i = Math.round(u * n); return i === 0 ? [-half - .02, drop] : i === n ? [half + .02, drop] : [lerp(-half, half, (i - 1) / (n - 2)), 0]; };
  // (thrown back: from the line turned(x) it lies folded over on itself, its white lining up)
  const turned = x => top + (t.q ? 0 : .36 + .34 * x * s / half + .05 * Math.sin(x * 9)), crease = (x, z) => .012 + .05 * Math.max(0, fbm(x * 4 + z * 2, z * 3, 3, t.n % 40, 3)) + .02 * Math.abs(Math.sin(x * 5 + z * 9));
  if (lie === 1 && !t.q) t.add(cloth((u, v) => { const [x, down] = over(u, nu), k = 1 - v, z = turned(x) + k * (.42 + .1 * Math.sin(x * 7)); return [x * (down ? 1.03 : 1), y0 - down * .8 + (down ? .015 : crease(x, z) + .008 + .035 * Math.sin(PI * v * .92) + .006 * Math.sin(x * 13 + v * 4)), z]; }, nu, 4), 'cloth', mul(sheet1, .9));
  t.add(cloth((u, v) => {
    let [x, down] = over(u, nu), z = d / 2 - .06 - v * (d / 2 - .06 - top), y = y0 - down;
    if (lie === 2) { const k = person(x - cx, z, s); y += down ? 0 : k + (k > .02 ? .012 * Math.sin(x * 26 + z * 17) : 0); if (!down) y += .014 * fbm(x * 7, z * 7, 2, 8, 2); else x += .02 * Math.sin(z * 13); }
    else if (lie === 1) { z = d / 2 - .06 - v * (d / 2 - .06 - turned(x)); y += down ? .03 * Math.sin(z * 11) : crease(x, z) * smooth(0, .25, v); if (down) x += Math.sign(x) * .025 * Math.sin(z * 9); }
    else { y += down ? 0 : .02 * (1 - (x / half) ** 2) + .008 * fbm(x * 5, z * 4, 1, 6, 2); if (down) x += .012 * Math.sin(z * 12); }
    return [x, Math.max(.05, y), z];
  }, nu, nv, { width: w, height: d }), hospital && lie === 2 ? 'cloth' : 'carpet', (x, y, z) => { const c = hospital && lie === 2 ? sheet1 : blanket; return mul(c, (y < y0 - .03 ? .72 : 1) * (.9 + .2 * fbm(x * 3, y * 3, z * 3, 9, 2))); });
  if (t.q || lie === 2) return; if (lie === 0) t.add(cloth((u, v) => { const [x, down] = over(u, 6); return [x * 1.004, y0 + .026 - down * .8 + (down ? 0 : .02 * (1 - (x / half) ** 2)), top + .17 - v * .19]; }, 6, 1), 'cloth', sheet1);       // the sheet turned down over it
}
MAKE.bed = t => bed(t, 0); MAKE.bed_unmade = t => bed(t, 1); MAKE.bed_shape = t => bed(t, 2); MAKE.bed_bare = t => bed(t, 3); MAKE.bed_hospital = t => bed(t, 0, true); MAKE.bed_hospital_shape = t => bed(t, 2, true);
MAKE.wardrobe = t => {
  const { w, d, h } = t, c = t.base(WOODS, () => 'bed'), z = d / 2, W = w / 2 - .02; t.shell(w, h - .1, d - .02, 0, .08, -.01, 'paint', c, C.dark); t.box(w + .04, .05, d + .02, 0, h - .04, 0, 'paint', mul(c, 1.1), { no: '' }); t.box(w - .04, .09, d - .06, 0, 0, 0, 'paint', mul(c, .7), { no: 'bt' }); t.box(W, h - .16, .022, W / 2 + .003, .11, z, 'paint', mul(c, 1.15), { no: 'k' });
  const a = .5 + (t.n % 5) * .09; t.leaf(W, h - .16, -w / 2 + .015, .11, z, a, 'paint', mul(c, 1.15)); if (t.q) return; t.panel(W - .14, h - .5, W / 2, .3, z + .011, 'paint', mul(c, 1.5)); t.knob(.06, .95, z + .012); t.rod([-w / 2 + .03, h - .2, 0], [w / 2 - .03, h - .2, 0], .012, 'paint', C.brass, { seg: 3 }); coat(t, -w * .22, .42, .02, .98, COATS[t.n % 4], 0);
  // Its door is ajar, and held so from inside: four fingers.
  if (t.n % 3 === 0) { const ex = -w / 2 + .015 + Math.cos(a) * W, ez = z + Math.sin(a) * W; for (let i = 0; i < 4; i++) t.pad(.03, .018, .075, ex - Math.sin(a) * -.002 + .004, 1 + i * .021, ez + .005, 'paint', mul(C.skin, .8), { b: .006, rot: [0, -a + .3 + i * .05, 0] }); }
  t.pad(.62, .18, .4, .1, h + .01, 0, 'paint', C.brown, { b: .02, rot: [0, .06, 0] });
};
MAKE.drawers = t => {
  const { w, h } = t, d = t.d - .02, c = t.base(WOODS, () => 'bed'), z = d / 2 - .01, n = 4, k = (h - .14) / n; t.box(w, h - .12, d - .02, 0, .09, 0, 'paint', c, { no: 'bt' }); t.pad(w + .03, .03, d + .02, 0, h - .03, 0, 'paint', mul(c, 1.25), { b: .01 }); t.box(w - .06, .09, d - .08, 0, 0, 0, 'paint', mul(c, .6), { no: 'bt' }); if (t.q) return;
  for (let i = 0; i < n; i++) { const o = i === 2 ? .17 : i === 0 ? .02 : 0, y = .1 + i * k; if (o > .1) { t.box(w - .05, k - .03, o, 0, y, z + o / 2, 'paint', mul(c, 1.3), { no: 'bkt' }); t.flat(w - .07, o, 0, y + k - .05, z + o / 2, 'cloth', C.dirty); t.add(cloth((u, v) => [.02 + u * .2, y + k - .04 - (1 - v) * .16, z + o + .012 + Math.sin(u * 8) * .008], 3, 1), 'cloth', [1.1, .9, .85]); } else t.panel(w - .05, k - .025, 0, y, z, 'paint', mul(c, 1.3), .014 + o); for (const e of [-1, 1]) t.knob(e * w * .28, y + k * .45, z + .014 + o, .015); }
  portrait(t, -.2, h, -.05, .16, .21, { rot: [-.13, .2, 0], stand: true }); t.turn([[.035, 0], [.045, .05], [.02, .1], [.03, .13]], 7, .22, h, 0, 'paint', [.2, .28, .34]); t.box(.13, .1, .09, .06, h, .06, 'paint', C.oxblood, { rot: [0, .3, 0] });
};
MAKE.dressing_table = t => {
  const { w, d, h } = t, c = t.base(WOODS, () => 'bed'), z = d / 2 - .01, k = -d / 2 + .05; for (const e of [-1, 1]) { t.box(.32, h - .1, d - .02, e * (w / 2 - .17), .07, 0, 'paint', c, { no: 'bt' }); t.legs(.24, d - .1, .08, .018, 'paint', c); if (!t.q) for (let i = 0; i < 3; i++) { t.panel(.28, .19, e * (w / 2 - .17), .09 + i * .21, z, 'paint', mul(c, 1.35)); t.knob(e * (w / 2 - .17), .19 + i * .21, z + .012); } } t.pad(w, .03, d, 0, h - .03, 0, 'paint', mul(c, 1.25), { b: .01 });
  for (const [x, W, H, yaw, dz] of [[0, .46, .66, 0, 0], [-.35, .24, .52, .5, .055], [.35, .24, .52, -.5, .055]]) { if (t.q && x) continue; t.box(W, H, .02, x, h, k + dz, 'paint', c, { rot: [-.05, yaw, 0] }); t.quad(W - .05, H - .05, x + Math.sin(yaw) * .013, h + .025, k + dz + .013, 'glass', [1.3, 1.45, 1.5], { rot: [-.05, yaw, 0] }); } if (t.q) return;
  bottle(t, .1, h, .04, .4, GLASS[1]); bottle(t, .17, h, .08, .3, GLASS[0]); t.pad(.05, .025, .2, -.1, h, .08, 'paint', C.cream, { b: .008, rot: [0, .6, 0] }); t.can(.05, .04, 7, -.24, h, .05, 'paint', [.55, .25, .28]);
};
MAKE.bedside = t => { const { w, d, h } = t, c = t.base(WOODS, () => 'bed'); t.box(w, h - .12, d, 0, .12, 0, 'paint', c, { no: '' }); t.legs(w - .06, d - .06, .12, .014, 'paint', c); if (t.q) return; t.panel(w - .05, .14, 0, h - .17, d / 2, 'paint', mul(c, 1.35)); t.knob(0, h - .1, d / 2 + .012); t.panel(w - .05, .28, 0, .14, d / 2, 'paint', mul(c, 1.35)); t.can(.05, .035, 9, -.09, h + .05, .03, 'paint', C.green, { rot: [PI / 2, 0, 0] }); dial(t.s, -.09, h + .05, .068, .042); t.can(.032, .1, 7, .1, h, .02, 'glass', [1.2, 1.3, 1.3], { top: .036 }); };
MAKE.cot = t => {
  const { w, d, h } = t, c = t.base([C.cream, C.blue, C.pine]), L = 'paint', n = 8; for (const e of [-1, 1]) { t.box(w, h - .06, .025, 0, .06, e * (d / 2 - .02), L, c, { no: '' }); for (const b of [-1, 1]) t.rod([e * (w / 2 - .02), h, b * (d / 2 - .02)], [e * (w / 2 - .02), 0, b * (d / 2 - .02)], .02, L, c); const drop = e > 0 ? .24 : 0; for (const y of [.36 - drop * .3, h - .06 - drop]) t.box(.025, .035, d - .06, e * (w / 2 - .02), y, 0, L, c, { no: 'kf' }); if (!t.q) for (let i = 1; i < n; i++) t.rod([e * (w / 2 - .02), .36 - drop * .3, -d / 2 + i * d / n], [e * (w / 2 - .02), h - .05 - drop, -d / 2 + i * d / n], .009, L, c, { seg: 3 }); }
  t.box(w - .08, .1, d - .08, 0, .36, 0, 'cloth', C.dirty, { no: 'b' }); if (t.q) return; t.add(cloth((u, v) => { const x = (u - .5) * (w - .1), z = d / 2 - .06 - v * (d * .62), k = Math.max(0, 1 - (x / .15) ** 2 - ((z - .12) / .34) ** 2); return [x, .475 + .13 * Math.sqrt(k) + .01 * Math.sin(x * 20 + z * 13), z]; }, 6, 7), 'carpet', [.5, .42, .28]); t.pad(.3, .07, .2, 0, .46, -d / 2 + .16, 'cloth', C.linen, { b: .03 });
};
MAKE.rocking_horse = t => {
  const { d } = t, c = (x, y, z) => mix([.62, .6, .54], [.16, .15, .14], smooth(.12, .4, fbm(x * 9, y * 9, z * 9, 5, 2) + .1)), red = C.oxblood, y = .5; for (const e of [-1, 1]) { t.pipe(Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - .5) * 1.25; return [e * .13, .02 + .8 * (1 - Math.cos(a)) * .55, Math.sin(a) * .8 * d / .95]; }), .02, 'planks', C.oak); for (const f of [-1, 1]) t.pipe([[e * .06, y - .03, f * .17, .042], [e * .1, .3, f * .26, .026], [e * .125, .1, f * .33, .02]], .03, 'paint', c, 5); }
  t.pipe([[0, y - .02, -.27, .05], [0, y, -.2, .1], [0, y - .02, 0, .1], [0, y + .01, .18, .1], [0, y + .1, .27, .075], [0, y + .22, .33, .058], [0, y + .27, .36, .055], [0, y + .22, .44, .04], [0, y + .18, .48, .03]], .1, 'paint', c, 7); if (t.q) return;
  for (const e of [-1, 1]) { t.rod([e * .03, y + .3, .34], [e * .04, y + .37, .33], .016, 'paint', c, { r1: .003 }); t.add(plate(ring(.016, 6)), 'paint', C.soot, { at: [e * .05, y + .265, .385], rot: [0, e * 1.25, 0] }); }      // (its eyes are two holes)
  t.add(cloth((u, v) => [Math.sin(v * 9) * .02, y + .1 + v * .24 - Math.abs(u - .5) * .02, .2 + v * .12 - u * .06], 1, 3, { both: true }), 'carpet', [.2, .16, .12]); t.pad(.16, .05, .17, 0, y + .06, -.02, 'paint', red, { b: .03 }); t.box(.22, .2, .1, 0, y - .1, -.02, 'paint', mul(red, .8), { no: 'bt' }); t.pipe([[0, y, -.3, .02], [0, y - .06, -.4, .03], [0, y - .2, -.42, .008]], .02, 'carpet', [.2, .16, .12]); t.pipe([[-.05, y + .2, .46], [-.07, y + .16, .2], [0, y + .2, .1]], .006, 'paint', red, 3);
};

/* ---------------------------------------------------------------- shops, cafes, pubs */
MAKE.counter = t => {
  const { w, d, h } = t, c = t.base([C.walnut, C.green, C.oxblood, C.cream], () => 'shop'), z = d / 2 - .03, n = Math.max(1, Math.round(w / .8)); t.box(w - .03, h - .04, d - .06, 0, 0, 0, 'paint', grime(c), { no: 'bt' }); t.pad(w, .04, d, 0, h - .04, 0, 'planks', C.oak, { b: .012 }); if (t.q) return;
  t.box(w - .02, .1, .02, 0, 0, z + .01, 'paint', C.dark, { no: 'bk' }); for (let i = 0; i < n; i++) t.panel(w / n - .1, h - .3, -w / 2 + (i + .5) * w / n, .16, z, 'paint', mul(c, 1.25)); for (const e of [-1, 1]) t.quad(d - .16, h - .3, e * (w / 2 - .013), .16, 0, 'paint', mul(c, 1.25), { rot: [0, e * PI / 2, 0] });
  t.quad(w - .1, h - .12, 0, .06, -z - .002, 'paint', C.dark, { rot: [0, PI, 0] }); t.box(w - .08, .02, .02, 0, .5, -z - .01, 'planks', C.oak, { no: 'bf' }); t.flat(.26, .2, -w * .2, h + .003, .05, 'paper', C.paper, .4);
};
MAKE.counter_glass = t => {                                 // a glazed case on a tiled foot; what is left in its trays
  const { w, d, h } = t, c = t.base([C.white, C.cream, [.4, .52, .48]], () => 'shop'), H = .62, z = d / 2, n = Math.max(1, Math.round(w / .9)); t.box(w, H, d, 0, 0, 0, 'lino', c, { no: 'bt' }); t.flat(w, d, 0, H, 0, 'paint', C.white); t.box(w, .03, d * .62, 0, h - .03, -d * .19, 'paint', C.chrome, { no: '' }); for (let i = 0; i <= n; i++) { const x = -w / 2 + .012 + i * (w - .024) / n; t.rod([x, H, z - .02], [x, h - .02, z - d * .4], .012, 'paint', C.chrome); if (i === 0 || i === n) t.rod([x, H, -z + .02], [x, h, -z + .02], .012, 'paint', C.chrome); } if (t.q) return;
  t.box(w - .03, .012, d * .5, 0, .86, -.05, 'paint', C.chrome, { no: 'k' }); for (let i = 0; i < n * 2; i++) { const x = -w / 2 + (i + .5) * w / n / 2, k = t.r(), y = i % 2 ? .872 : H; if (k < .3) continue; t.box(w / n / 2 - .06, .02, .26, x, y, 0, 'paint', C.steel); if (k < .5) continue; for (let j = 0; j < 4; j++) t.pad(.09, .045, .075, x - .08 + (j % 2) * .13, y + .02, -.06 + (j >> 1) * .11, 'paint', k < .75 ? [.36, .2, .08] : [.42, .17, .12], { b: .018, puff: .008, rot: [0, t.r(), 0] }); }
};
// Goods on a shelf from x0 to x1: tins stand in ranks (a scalloped front, some with a taller one on top), packets are boxes.
function ranks(t, x0, x1, y, z, deep, tins = .5) {
  const r = t.r, LABELS = [[.38, .07, .045], [.44, .31, .1], [.11, .19, .23], [.12, .2, .11], [.5, .46, .36], [.21, .09, .1], [.3, .22, .14]]; let x = x0;
  while (x < x1 - .1) {
    const c = mul(r.pick(LABELS), .55 + r() * .5); if (r() < .3) { x += .08 + r() * .3; continue; }
    if (r() < tins) { const n = Math.min(2 + (r() * 4 | 0), Math.floor((x1 - x) / .08)), R = .037, H = .1 + r() * .04, up = r() < .4 ? 2 : 1; if (n < 1) break;
      for (let k = 0; k < up; k++) { const m = none(), a = x + k * R, c2 = n - k, yy = y + k * H; for (let i = 0; i < c2; i++) for (let j = 0; j < 2; j++) { const X = q => a + R + i * R * 2 - Math.cos(q / 2 * PI) * R, Z = q => z + Math.sin(q / 2 * PI) * R * .8; face(m, [[X(j), yy, Z(j)], [X(j + 1), yy, Z(j + 1)], [X(j + 1), yy + H - .004, Z(j + 1)], [X(j), yy + H - .004, Z(j)]]); } if (c2 < 1) break; t.add(m, 'paint', (px, py, pz) => mul(c, pz > z + .02 ? 1.15 : .7)); t.flat(c2 * R * 2, deep * .7, a + c2 * R, yy + H - .006, z - deep * .35 + R * .6, 'paint', C.steel); }
      x += n * R * 2 + .02; continue; }
    const pw = .09 + r() * .09, ph = .15 + r() * .12, n = 1 + (r() * 3 | 0); for (let i = 0; i < n && x + pw < x1; i++) { t.box(pw - .006, ph, deep * .7, x + pw / 2, y, z - deep * .35 + .03, 'paper', mul(c, 1.1), { no: 'bk', rot: [0, (r() - .5) * .16, 0] }); x += pw; } x += .02;
  }
}
function jar(t, x, y, z, k, c) { t.turn([[.055 * k, 0], [.06 * k, .13 * k], [.045 * k, .18 * k]], 5, x, y, z, 'paint', (px, py) => mul(c, py > y + .16 * k ? .35 : py < y + .01 ? .55 : 1), { hard: 60 }); return t.can(.05 * k, .03 * k, 5, x, y + .18 * k, z, 'paint', t.lid); }
function shelves(t, what) {
  const { w, d, h } = t, c = t.base([C.oak, C.pine, C.mahogany], () => 'shop'), n = 5, up = Math.max(1, Math.round(w / 1.3)); t.lid = t.r.pick([C.soot, C.brass, C.oxblood]);
  t.quad(w, h, 0, 0, -d / 2 + .012, 'planks', mul(c, .5)); for (let i = 0; i <= up; i++) t.box(.03, h, d, -w / 2 + .015 + i * (w - .03) / up, 0, 0, 'planks', c, { no: 'bk' }); t.box(w + .04, .06, d + .02, 0, h, 0, 'planks', c, { no: 'k' });
  for (let i = 0; i < n; i++) {
    const y = .1 + i * (h - .16) / n * 1.02, fall = what === 'bare' && i === 3; t.box(w - .03, .022, d - .02, 0, y - (fall ? .05 : 0), 0, 'planks', c, { no: 'kb', rot: [0, 0, fall ? .06 : 0] }); if (t.q) { if (what !== 'bare') t.box(w * .72, .17, d * .5, (i % 2 - .5) * w * .16, y + .02, 0, 'paint', { tins: [.2, .13, .08], jars: [.28, .2, .1], files: [.3, .26, .17] }[what], { no: 'kb' }); continue; }
    for (let k = 0; k < up; k++) {
      const a = -w / 2 + .04 + k * (w - .03) / up, b = a + (w - .03) / up - .05, z = d / 2 - .1; if (what === 'tins') ranks(t, a, b, y + .022, z - .02, d - .1, i > 1 && i < 4 ? .75 : .15); else if (what === 'files') row(t, a, b, y + .022, 0, { h: .3, d: .24, thick: .1, gaps: .14, vary: .1, layer: 'paper', colors: [[.5, .42, .25], [.4, .36, .26], [.24, .28, .26], [.56, .52, .4]] });
      else if (what === 'jars' && i % 4) for (let x = a + .07; x < b - .03; x += .17 + t.r() * .09) { if (t.r() < .3) continue; const q = .8 + t.r() * .45; jar(t, x, y + .022, z - t.r() * .08, q, t.r.pick([[.5, .22, .06], [.42, .06, .06], [.5, .45, .16], [.2, .26, .12], [.5, .4, .34]])); } else if (t.r() < .35) t.r() < .5 ? jar(t, lerp(a, b, t.r()), y + .022 - (fall ? .05 : 0), 0, .9, C.dark) : t.box(.2, .13, .15, lerp(a + .1, b - .1, t.r()), y + .022 - (fall ? .05 : 0), 0, 'cloth', [.7, .55, .35], { rot: [0, t.r(), 0] });
    }
  }
}
MAKE.shelves_tins = t => shelves(t, 'tins'); MAKE.shelves_jars = t => shelves(t, 'jars'); MAKE.shelves_bare = t => shelves(t, 'bare'); MAKE.shelves_files = t => shelves(t, 'files');
MAKE.cabinet_glass = t => {
  const { w, d, h } = t, c = t.base([C.white, C.cream, C.grey], () => 'clinic'), z = d / 2; t.legs(w - .06, d - .06, .16, .016, 'paint', c, { r1: .014 }); t.shell(w, h - .16, d, 0, .16, 0, 'paint', grime(c), mul(c, .45)); t.box(w - .03, .5, .02, 0, .18, z, 'paint', c, { no: 'k' }); if (t.q) return; t.lid = C.soot;
  for (let i = 0; i < 4; i++) { const y = .7 + i * .29; t.box(w - .05, .012, d - .05, 0, y, 0, 'glass', [2, 2, 2], { no: 'kb' }); for (let x = -w / 2 + .09; x < w / 2 - .06; x += .15 + t.r() * .12) { const k = t.r(); if (k < .25) continue; if (k < .6) bottle(t, x, y + .012, .02 - t.r() * .1, .75, t.r.pick(GLASS), 5); else if (k < .85) jar(t, x, y + .012, .02, .7, [.42, .42, .36]); else t.box(.1, .06, .09, x, y + .012, .04, 'paper', C.paper); } }
  t.box(.035, h - .7, .02, 0, .68, z, 'paint', c, { no: 'bk' }); t.leaf(-.03, h - .72, w / 2 - .01, .69, z + .01, .7, 'paint', c); t.knob(-.03, 1.2, z + .012, .012, C.chrome); t.box(w, .06, .02, 0, h - .06, z, 'paint', c, { no: 'k' });
};
MAKE.butcher_block = t => {
  const { w, d, h } = t, T = .24; t.legs(w - .16, d - .16, h - T, .055, 'planks', C.oak, { r1: .045 }); t.box(w, T, d, 0, h - T, 0, 'planks', mul(C.pine, .85), { no: 't' });
  t.add(cloth((u, v) => { const x = (u - .5) * w, z = (.5 - v) * d; return [x, h - .035 * Math.exp(-((x / .24) ** 2 + ((z - .05) / .17) ** 2)), z]; }, t.q ? 2 : 6, t.q ? 2 : 5), 'planks', (x, y, z) => mix(C.pine, [.62, .17, .11], .75 * smooth(.34, .1, Math.hypot(x * .8 + .05, z - .04)))); if (t.q) return;
  t.box(.19, .11, .006, .2, h + .0, -.08, 'paint', C.chrome, { no: '', rot: [0, .5, .35] }); t.rod([.28, h + .11, -.13], [.39, h + .17, -.19], .014, 'planks', C.oak); t.rod([-.36, h + .012, .12], [-.12, h + .012, .2], .009, 'paint', C.chrome, { r1: .004 }); t.box(w - .1, .03, .012, 0, h - .16, d / 2 + .02, 'iron', C.iron); for (let i = 0; i < 3; i++) t.box(.035, .2, .008, -.2 + i * .16, h - .36, d / 2 + .02, 'paint', C.chrome, { no: 'k' });
};
MAKE.hooks_rail = t => {                                    // y 0 is 1.05 over the floor, the rail at 2.2, its stays go up to the ceiling
  const { w, h } = t, H = 1.2, n = Math.round(w / .36); t.pipe([[-w / 2, H, 0], [w / 2, H, 0]], .018, 'iron', C.iron, 5); for (const e of [-1, 1]) t.rod([e * (w / 2 - .12), H, 0], [e * (w / 2 - .12), 1.55, 0], .012, 'iron', C.iron);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + .5) * w / n, meat = (i * 7 + t.n) % 5 < 3; if (!t.q) t.pipe([[x - .02, H + .02, .012], [x, H + .035, 0], [x + .012, H - .03, 0], [x, H - .12, 0], [x - .03, H - .14, 0], [x - .035, H - .1, 0]], .006, 'paint', C.chrome, 3); if (!meat) continue;
    const l = .72 + t.r() * .24, k = .8 + t.r() * .3, a = t.r() * 3; t.add(loft([[H - .1 - l, .03, .02, .02, 0], [H - .1 - l * .9, .1 * k, .06 * k, .01], [H - .1 - l * .62, .145 * k, .09 * k], [H - .1 - l * .3, .1 * k, .075 * k], [H - .1 - l * .08, .035, .03], [H - .1, .018, .018]], t.q ? 5 : 8), 'cloth', (X, y, Z) => mix([1.15, 1.02, .85], [.62, .16, .1], smooth(.1, .5, fbm(x * 3 + X * 6, y * 3.4, Z * 6, 11, 2) + .25 * smooth(H - .5, H - 1, y))), { at: [x, 0, 0], rot: [0, a, 0] });
  }
};
MAKE.barber_chair = t => {
  const { w } = t, red = t.base([C.oxblood, [.06, .12, .1], C.brown]); t.turn([[.28, 0], [.28, .03], [.1, .07], [.055, .1], [.055, .36]], 8, 0, 0, -.06, 'paint', C.chrome); t.box(.46, .06, .46, 0, .36, -.06, 'paint', C.enamel); t.pad(.5, .13, .5, 0, .42, -.05, 'paint', red, { b: .04, puff: .015 }); t.pad(.48, .5, .11, 0, .56, -.3, 'paint', red, { b: .04, rot: [-.16, 0, 0] });
  for (const e of [-1, 1]) { t.pad(.08, .05, .42, e * .29, .72, -.05, 'paint', red, { b: .018 }); t.box(.03, .34, .2, e * .28, .4, -.06, 'paint', C.enamel); } t.box(.34, .03, .2, 0, .16, .4, 'paint', C.chrome, { rot: [-.5, 0, 0], no: '' }); if (t.q) return; for (const e of [-1, 1]) t.rod([e * .13, .4, .16], [e * .13, .18, .4], .014, 'paint', C.chrome); t.pad(.24, .13, .08, 0, 1.06, -.38, 'paint', red, { b: .03 }); t.rod([0, .95, -.36], [0, 1.1, -.38], .014, 'paint', C.chrome); t.rod([w / 2 - .02, .3, -.1], [w / 2, .5, -.02], .01, 'paint', C.chrome);
  t.add(cloth((u, v) => { const a = (u - .5) * 2, q = v * 1.1, up = Math.max(0, q - .72); return [a * (.36 - up * .3) , (v < .25 ? .3 + v * 1.1 : .575 + Math.max(0, .06 - Math.abs(a) * .05)) + up * 1.05 - (Math.abs(a) > .75 ? .1 * (1 - up) : 0) + Math.sin(u * 13) * .008, .26 - Math.max(0, v - .25) * .72]; }, 6, 6), 'cloth', mul(C.linen, .85));
};
MAKE.cafe_table = t => { const { h } = t, c = t.base([[.5, .1, .06], [.62, .56, .4], [.2, .36, .34]], () => 'cafe'); t.can(.33, .03, t.q ? 7 : 14, 0, h - .03, 0, 'paint', c); t.turn([[.2, 0], [.19, .02], [.03, .05], [.028, h - .03]], 7, 0, 0, 0, 'paint', C.chrome); if (t.q) return; cup(t, .12, h, .06); plateful(t, -.1, h, .06, t.n % 3 === 0); t.can(.025, .1, 6, .02, h, -.16, 'paint', C.oxblood); t.can(.022, .07, 6, .08, h, -.17, 'paint', C.china); };
MAKE.washers = t => {
  const { w, d, h } = t, n = Math.round(w / .68), z = d / 2 - .03, g = grime(C.enamel); t.box(w, .08, d - .1, 0, 0, 0, 'paint', C.soot, { no: 'bt' }); t.box(w, .95, d - .06, 0, .06, 0, 'paint', g, { no: 'bt' }); t.box(w, .13, d - .16, 0, 1.01, -.05, 'paint', C.cream); t.box(w, .02, .12, 0, .99, z - .06, 'paint', C.chrome, { no: 'k' });
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + .5) * .68, open = (i + t.n) % 4 === 1, R = .19; if (i) t.box(.012, .95, .01, x - .34, .06, z, 'paint', C.dark, { no: 'bk' }); t.add(put(plate(ring(R, t.q ? 6 : 12)), {}), 'glass', open ? [.2, .2, .2] : [1, 1.1, 1.1], { at: [x, .56, z + .006] }); if (t.q) continue;
    t.add(lathe([[R + .035, 0], [R + .035, .025], [R, .035], [R - .015, .008]], 12), 'paint', C.chrome, { at: [x, .56, z], rot: [PI / 2, 0, 0] }); if (open) { const m = new Shape(); m.add(lathe([[R + .02, 0], [R + .02, .03], [R - .03, .045], [0, .07]], 10), 'glass', { rot: [PI / 2, 0, 0], tint: [1.3, 1.4, 1.4], at: [R + .03, 0, 0] }); m.add(plate(ring(R + .02, 10)), 'paint', { rot: [0, PI, 0], tint: C.chrome, at: [R + .03, 0, 0] }); t.s.join(m, { at: [x - R - .03, .56, z + .03], rot: [0, -1.9, 0] }); t.add(cloth((u, v) => [x - .1 + u * .17, .3 + v * .24, z + .05 - v * .04 + Math.sin(u * 7) * .012], 3, 1), 'cloth', [.5, .55, .7]); }
    t.box(.2, .07, .012, x - .08, 1.04, d / 2 - .125, 'paint', C.blue, { no: 'bk' }); t.can(.028, .02, 7, x + .13, 1.075, d / 2 - .13, 'paint', C.soot, { rot: [PI / 2, 0, 0] }); t.quad(.012, .05, x + .23, 1.05, d / 2 - .128, 'paint', C.soot);
  }
  if (!t.q) { t.add(cloth((u, v) => [w * .22 + (u - .5) * .4 + Math.sin(v * 5) * .03, 1.145 + .06 * Math.sin(u * 3.1) * Math.sin(v * 3.1), .1 - v * .32], 4, 3), 'cloth', C.dirty); t.box(.15, .2, .06, -w * .3, 1.14, -.1, 'paper', [.7, .32, .14], { rot: [0, .3, 0] }); }
};
function pint(t, x, y, z, full) { t.can(.033, .13, 6, x, y, z, 'paint', (a, b) => full ? (b > y + .11 ? [.6, .54, .4] : [.24, .1, .02]) : [.24, .26, .25], { top: .042 }); return t; }
MAKE.bar = t => {
  const { w, d, h } = t, c = t.base([C.walnut, C.rosy], () => 'bar'), z = d / 2 - .08, n = Math.max(2, Math.round(w / .62)), W = w - .06; t.box(W, h - .05, d - .16, 0, 0, 0, 'paint', grime(c), { no: 'bt' }); t.pad(w, .05, d, 0, h - .05, 0, 'paint', mul(c, 1.4), { b: .016 }); t.box(W + .02, .16, .04, 0, 0, z + .015, 'paint', mul(c, .6), { no: 'bk' }); if (t.q) return;
  for (let i = 0; i < n; i++) t.panel(W / n - .09, .66, -W / 2 + (i + .5) * W / n, .24, z, 'paint', mul(c, 1.4)); t.pipe([[-W / 2, .2, z + .13], [W / 2, .2, z + .13]], .02, 'paint', C.brass, 5); for (let i = 0; i <= n; i += 2) t.rod([-W / 2 + i * W / n, .2, z], [-W / 2 + i * W / n, .2, z + .13], .012, 'paint', C.brass, { seg: 3 });
  const pumps = Math.max(3, Math.min(6, Math.round(w * .9))); t.box(pumps * .13 + .06, .14, .13, 0, h, -.03, 'paint', C.rosy); for (let i = 0; i < pumps; i++) { const x = (i - (pumps - 1) / 2) * .13, back = i === 1 ? .5 : 0; t.turn([[.012, 0], [.014, .06], [.024, .15], [.016, .24], [.02, .29], [0, .31]], 6, x, h + .14, -.03, 'paint', i % 2 ? C.oxblood : [.66, .6, .44], { rot: [back, 0, 0], hard: 60 }); t.pipe([[x, h + .1, .035], [x, h + .11, .1], [x, h + .05, .11]], .008, 'paint', C.chrome, 3); }
  for (const [u, k] of [[-.4, 1], [-.31, 0], [.27, 1], [.41, 0]]) pint(t, w * u, h, .1 + t.r() * .1, k); t.can(.06, .03, 7, w * .34, h, .16, 'paint', C.oxblood); t.flat(Math.min(.55, w * .2), .2, -w * .2, h + .004, .14, 'carpet', [.42, .13, .09]);
};
MAKE.bar_back = t => {
  const { w, d, h } = t, c = t.base([C.walnut, C.rosy], () => 'bar'), n = Math.max(1, Math.round(w / 1.2)); t.box(w, .9, d, 0, 0, 0, 'paint', c, { no: 'bt' }); t.pad(w + .02, .03, d + .02, 0, .9, 0, 'paint', mul(c, 1.4), { b: .01 }); t.box(w, h - 2.02, d - .1, 0, 2.02, -.05, 'paint', c, { no: 'k' }); t.quad(w, 1.1, 0, .92, -d / 2 + .02, 'glass', [1.2, 1.3, 1.35]);
  for (let i = 0; i <= n; i++) t.box(.05, 1.12, d - .12, -w / 2 + .025 + i * (w - .05) / n, .92, -.06, 'paint', c, { no: 'btk' }); for (const y of [1.3, 1.65]) t.box(w - .06, .02, .18, 0, y, -d / 2 + .11, 'paint', mul(c, 1.4), { no: 'k' }); if (t.q) { for (const y of [.94, 1.32, 1.67]) t.box(w * .8, .2, .06, 0, y, -d / 2 + .1, 'glass', [.7, .7, .4], { no: 'bk' }); return; }
  for (let i = 0; i < n * 2; i++) { t.panel(w / n / 2 - .05, .72, -w / 2 + (i + .5) * w / n / 2, .1, d / 2, 'paint', mul(c, 1.35)); t.knob(-w / 2 + (i + (i % 2 ? .15 : .85)) * w / n / 2, .5, d / 2 + .012); }
  for (const y of [.93, 1.32, 1.67]) for (let x = -w / 2 + .12; x < w / 2 - .08; x += .14 + t.r() * .13) { if (t.r() < .3 || Math.abs((x + w / 2) % (w / n)) < .05) continue; y < 1 && t.r() < .4 ? pint(t, x, y, .02, false) : bottle(t, x, y, -d / 2 + .1, .82 + t.r() * .22, t.r.pick(GLASS), 5); }
};
MAKE.dartboard = t => {
  const { h, d } = t, y = h / 2, k = -d / 2, N = 20, r = [.225, .212, .14, .127, .02], cols = [[C.soot, [.55, .48, .32]], [[.4, .05, .035], [.05, .2, .09]]]; t.box(.56, h - .1, .03, 0, .05, k + .015, 'paint', C.dark, { no: 'k' }); for (const e of [-1, 1]) t.leaf(e * .3, h - .1, -e * .28, .05, k + .03, 2.5, 'paint', C.walnut); t.can(.25, .035, t.q ? 8 : 20, 0, y, k + .03, 'paint', C.soot, { rot: [PI / 2, 0, 0] }); if (t.q) return;
  const wedge = (a, b, i) => { const q = j => (j - .5) / N * PI * 2, P1 = (R, j) => [Math.sin(q(j)) * R, Math.cos(q(j)) * R]; return plate([P1(a, i + 1), P1(a, i), P1(b, i), P1(b, i + 1)].reverse()); }; for (let s = 0; s < 4; s++) for (let i = 0; i < N; i++) t.add(wedge(r[s], r[s + 1], i), 'paint', cols[s % 2 ? 0 : 1][i % 2], { at: [0, y, k + .068] }); t.add(plate(ring(.02, 6)), 'paint', C.oxblood, { at: [0, y, k + .069] });
  for (const [x, v] of [[.03, .09], [.05, .12], [-.12, -.03]]) { t.rod([x, y + v, k + .068], [x + .01, y + v + .02, k + .19], .006, 'paint', C.brass, { seg: 3 }); t.quad(.035, .03, x + .01, y + v + .006, k + .18, 'paint', C.oxblood, { rot: [0, 1.2, .3] }); }
};
MAKE.billiard = t => {
  const { w, d, h } = t, c = t.base([C.rosy, C.walnut], () => 'bar'), green = [.05, .26, .11], x = w / 2, z = d / 2, e = .13, y = h - .05; for (const a of [-1, 1]) for (const b of [-1, 1]) t.turn([[.055, 0], [.075, .06], [.05, .13], [.09, .36], [.065, .46], [.1, .6]], 6, a * (x - .16), 0, b * (z - .2), 'paint', c);
  t.box(w - .06, .22, d - .06, 0, h - .28, 0, 'paint', c, { no: 't' }); t.flat(w - e * 2 + .04, d - e * 2 + .04, 0, y, 0, 'carpet', (X, Y, Z) => mul(green, 1 - .2 * smooth(.3, 1.2, Math.abs(Z)))); for (const s of [-1, 1]) { t.pad(e, .07, d, s * (x - e / 2), h - .07, 0, 'paint', mul(c, 1.3), { b: .02 }); t.pad(w - e * 2, .07, e, 0, h - .07, s * (z - e / 2), 'paint', mul(c, 1.3), { b: .02 }); if (!t.q) { t.box(.045, .035, d - e * 2 - .14, s * (x - e - .02), y, 0, 'carpet', mul(green, .8), { no: 'b' }); t.box(w - e * 2 - .14, .035, .045, 0, y, s * (z - e - .02), 'carpet', mul(green, .8), { no: 'b' }); } } if (t.q) return;
  for (const a of [-1, 1]) for (const b of [-1, 0, 1]) t.add(put(plate(ring(.062, 8)), { rot: [-PI / 2, 0, 0] }), 'paint', C.soot, { at: [a * (x - e + .005 - (b ? .02 : -.01)), h + .003, b * (z - e - .015)] }); const B = [[.1, .7, [.7, .66, .52]], [.18, -.5, [.45, .04, .03]], [-.3, -.72, [.45, .04, .03]], [-.12, -.35, C.soot], [.33, .1, [.6, .4, .05]], [-.38, .3, [.45, .04, .03]]]; for (const [X, Z, q] of B) t.add(loft([[.003, .017, .017], [.022, .027, .027], [.045, .014, .014]], 6, { cap: true, hard: 120 }), 'paint', q, { at: [X, y, Z] });
  t.rod([-.05, y + .03, 1], [.62, h + .03, 1.38], .008, 'planks', C.pine, { r1: .014 });
};

/* ---------------------------------------------------------------- school, clinic, office, cinema, works */
MAKE.desk_school = t => {                                   // desk and seat in one: whoever sits in it looks to +z
  const { w, d, h } = t, c = t.base([C.oak, C.honey.map(v => v * 4)], () => 'school'), iron = [.55, .56, .6]; t.box(w, .13, .4, 0, h - .17, d / 2 - .22, 'planks', c, { no: 't' }); t.add(put(crate(w, .02, .34, ''), { at: [0, h - .035, d / 2 - .25], rot: [-.13, 0, 0] }), 'planks', mul(c, 1.15)); t.box(w, .025, .09, 0, h - .03, d / 2 - .045, 'planks', c); t.box(w - .04, .03, .26, 0, .42, -d / 2 + .15, 'planks', c, { no: '' }); t.box(w - .04, .12, .022, 0, .68, -d / 2 + .03, 'planks', c, { no: '' });
  for (const e of [-1, 1]) { const x = e * (w / 2 - .06); t.pipe([[x, h - .16, d / 2 - .2], [x, .3, d / 2 - .26], [x, .02, d / 2 - .06]], .017, 'iron', iron); t.pipe([[x, .7, -d / 2 + .03], [x, .42, -d / 2 + .06], [x, .02, -d / 2 + .02]], .017, 'iron', iron); t.rod([x, .025, -d / 2 + .02], [x, .025, d / 2 - .06], .016, 'iron', iron); } if (t.q) return;
  t.can(.022, .012, 7, w * .36, h - .004, d / 2 - .045, 'paint', C.soot); t.quad(.24, .17, -.06, 0, 0, 'paper', C.paper, { rot: [-PI / 2, 0, 0] }); const g = t.s.groups.get('paper'), k = g.p.length - 12; for (let i = 0; i < 4; i++) { const X = g.p[k + i * 3], Z = g.p[k + i * 3 + 2] + d / 2 - .19; g.p[k + i * 3] = X; g.p[k + i * 3 + 1] = h - .016 + (Z - (d / 2 - .25)) * .13 + .012; g.p[k + i * 3 + 2] = Z; }
  for (let i = 0; i < 6; i++) t.box(.004, .003, .05, -.18 + i * .022, h - .008, d / 2 - .33 + (i % 2) * .01, 'paint', C.dark, { no: 'bk', rot: [-.13, (t.r() - .5) * .3, 0] });
};
function type(t, x, y, z, yaw) { const m = new Shape(), c = [C.soot, C.green, C.grey][t.n % 3]; m.add(pillow(.33, .09, .3, .03), 'paint', { tint: c }); m.add(crate(.38, .045, .05, ''), 'paint', { at: [0, .1, -.08], tint: C.soot }); if (!t.q) { m.add(plate([[-.11, 0], [.11, 0], [.11, .16], [-.11, .16]]), 'paper', { at: [0, .13, -.075], rot: [-.2, 0, 0], tint: C.white }); for (let j = 0; j < 3; j++) m.add(put(plate([[-.12, -.01], [.12, -.01], [.12, .01], [-.12, .01]]), { rot: [-1.2, 0, 0] }), 'paint', { at: [j * .006, .097 - j * .006, .045 + j * .034], tint: C.cream }); } t.s.join(m, { at: [x, y, z], rot: [0, yaw, 0] }); return t; }
function lampArm(t, x, y, z, yaw, c = C.bottle) { const m = new Shape(); m.add(lathe([[.075, 0], [.07, .02], [.012, .03]], t.q ? 5 : 8), 'paint', { tint: c }); m.add(tube([[0, .02, 0, .008], [0, .2, -.08, .008], [0, .4, .02, .008]], 3, { cap: false }), 'paint', { tint: C.brass }); if (!t.q) m.add(double(lathe([[.075, 0], [.03, .1]], 8)), 'paint', { at: [0, .33, .06], rot: [.35, 0, 0], tint: c }); t.s.join(m, { at: [x, y, z], rot: [0, yaw, 0] }); return t; }
MAKE.desk_office = t => {                                   // one sits at its front (+z)
  const { w, d, h } = t, c = t.base([C.walnut, C.honey, C.green], () => 'office'), z = d / 2 - .02; for (const e of [-1, 1]) { t.box(.4, h - .1, d - .08, e * (w / 2 - .23), .07, 0, 'paint', grime(c), { no: 'bt' }); t.box(.34, .07, d - .16, e * (w / 2 - .23), 0, 0, 'paint', C.dark, { no: 'bt' }); if (!t.q) for (let i = 0; i < 3; i++) { const o = e > 0 && i === 2 ? .15 : .014; t.panel(.35, .19, e * (w / 2 - .23), .09 + i * .205, z - .02, 'paint', mul(c, 1.35), o); t.grip(e * (w / 2 - .23), .2 + i * .205, z - .02 + o, .09, C.chrome); } } t.pad(w, .035, d, 0, h - .035, 0, 'paint', mul(c, 1.2), { b: .01 }); t.quad(w - .8, .45, 0, h - .5, -d / 2 + .08, 'paint', c, { rot: [0, PI, 0] }); t.quad(w - .8, .45, 0, h - .5, -d / 2 + .085, 'paint', mul(c, .7)); if (t.q) return;
  type(t, -.08, h, .0, .1); lampArm(t, -w / 2 + .17, h, -.17, .7); for (let i = 0; i < 4; i++) t.flat(.21, .29, .4 + (t.r() - .5) * .14, h + .004 + i * .004, .05 + (t.r() - .5) * .16, 'paper', mul(C.paper, .8 + t.r() * .4), t.r() * 1.2 - .6); cup(t, .24, h, .22); phone(t, .55, h, -.2, true);
};
MAKE.chair_office = t => { const c = t.base([C.oxblood, C.bottle, C.brown], () => 'office'); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; t.rod([0, .13, 0], [Math.sin(a) * .25, .05, Math.cos(a) * .25], .018, 'planks', C.oak); if (!t.q) t.can(.022, .04, 5, Math.sin(a) * .24, 0, Math.cos(a) * .24, 'paint', C.soot); } t.can(.025, .32, 5, 0, .11, 0, 'paint', C.steel); t.pad(.45, .08, .44, 0, .41, 0, 'paint', c, { b: .03, puff: .012 }); t.pad(.4, .3, .06, 0, .6, -.21, 'paint', c, { b: .024, rot: [-.12, 0, 0] }); t.box(.05, .26, .015, 0, .42, -.23, 'paint', C.steel, { rot: [-.1, 0, 0] }); };
MAKE.blackboard = t => {
  const { w, h } = t, H = h - .1; t.box(w, H, .03, 0, .1, -.03, 'planks', C.oak, { no: 'k' }); t.quad(w - .1, H - .1, 0, .15, -.013, 'paint', (x, y) => [.022, .035, .03]); t.box(w, .025, .09, 0, .07, 0, 'planks', C.oak, { no: 'k' }); if (t.q) return; const n = Math.max(3, Math.round(w * 2.2));
  t.add(cloth((u, v) => [(u - .5) * (w - .2) , .25 + v * (H - .35), -.0115], 7, 4), 'paint', (x, y) => { const k = Math.max(0, fbm(x * 1.7, y * 2.6, 3, t.n % 60, 3)); return [.022 + k * .1, .035 + k * .1, .03 + k * .1]; });       // chalk wiped, not washed
  // Somebody has counted days, row under row, and stopped in the middle of one.
  for (let j = 0; j < 4; j++) for (let i = 0; i < n * (j === 3 ? .55 : 2); i++) { if (i % 6 === 5) continue; const x = -w / 2 + .18 + i * (w - .36) / (n * 2), y = h - .33 - j * .19; if (y < .2) continue; const a = (t.r() - .5) * .02; t.add(plate([[x, y], [x + .009, y], [x + .009 + a, y + .11], [x + a, y + .1]]), 'paint', mul([.62, .62, .58], .5 + t.r() * .6), { at: [0, 0, -.0095] }); }
  t.box(.12, .04, .05, w * .28, .095, .005, 'cloth', C.dirty, { rot: [0, .2, 0] }); t.box(.07, .012, .012, -w * .1, .095, .01, 'paint', C.white, { rot: [0, .3, 0] });
};
MAKE.table_long = t => { const { w, d, h } = t, c = t.base([[.5, .47, .38], C.honey, [.36, .42, .4]], () => 'hall'); t.pad(w, .03, d, 0, h - .03, 0, 'paint', c, { b: .008 }); for (const e of [-1, 1]) { const x = e * (w / 2 - .2); t.rod([x, h - .03, d / 2 - .1], [x, 0, d / 2 - .06], .015, 'paint', C.steel); t.rod([x, h - .03, -d / 2 + .1], [x, 0, -d / 2 + .06], .015, 'paint', C.steel); t.rod([x, .14, d / 2 - .07], [x, .14, -d / 2 + .07], .012, 'paint', C.steel, { seg: 3 }); } if (t.q) return; const n = Math.round(w / .6); for (let i = 0; i < n; i++) if (t.r() < .7) { const x = -w / 2 + (i + .5) * w / n; t.r() < .5 ? plateful(t, x, h, (t.r() - .5) * .2, t.r() < .3) : cup(t, x, h, (t.r() - .5) * .4); } };
MAKE.screen = t => {
  const { w, h } = t, n = 3, W = w / n / Math.cos(.35) - .02, c = t.base([[1.15, 1.2, 1.1], [.62, .85, .75], [1.05, .95, .8]], () => 'clinic'); let x = -w / 2, z = -.12; for (let i = 0; i < n; i++) {
    const a = (i % 2 ? 1 : -1) * .35, X = x + Math.cos(a) * W, Z = z - Math.sin(a) * W, on = (u, y) => [lerp(x, X, u), y, lerp(z, Z, u)]; for (const u of i ? [1] : [0, 1]) t.rod(on(u, h), on(u, .06), .013, 'paint', C.white); for (const y of [.24, h - .02]) t.rod(on(0, y), on(1, y), .011, 'paint', C.white, { seg: 3 });
    t.add(cloth((u, v) => { const p = on(.03 + u * .94, .26 + v * (h - .3)); p[2] += Math.sin(u * 19) * .012; return p; }, t.q ? 1 : 7, 1, { both: true }), 'cloth', (X2, y) => mul(c, .75 + .3 * smooth(.2, 1.2, y))); if (!t.q) for (const u of i ? [1] : [0, 1]) { const p = on(u, 0); t.can(.03, .05, 6, p[0], 0, p[2], 'paint', C.soot); } x = X; z = Z; }
};
MAKE.trolley = t => {
  const { w, d, h } = t, c = t.base([C.white, C.steel], () => 'clinic'); t.legs(w - .04, d - .04, h - .06, .012, 'paint', C.chrome, { r1: .012, y: .06 }); for (const y of [.26, h - .1]) { t.box(w, .02, d, 0, y, 0, 'paint', c, { no: '' }); if (!t.q) for (const e of [-1, 1]) { t.box(w, .035, .012, 0, y + .02, e * (d / 2 - .006), 'paint', c, { no: 'b' }); t.box(.012, .035, d - .02, e * (w / 2 - .006), y + .02, 0, 'paint', c, { no: 'b' }); } } if (t.q) return; for (const e of [-1, 1]) for (const b of [-1, 1]) t.can(.032, .055, 6, e * (w / 2 - .02), .0, b * (d / 2 - .02), 'paint', C.soot);
  const y = h - .08; t.add(loft([[0, .11, .06], [.045, .13, .075], [.045, .12, .065], [.01, .1, .05]], 8, { cap: true }), 'paint', C.steel, { at: [-.2, y, .04] }); t.flat(.3, .22, .16, y + .004, .06, 'cloth', C.linen); for (let i = 0; i < 5; i++) t.box(.012, .006, .15, .06 + i * .045, y + .005, .06, 'paint', C.chrome, { no: 'b', rot: [0, (t.r() - .5) * .3, 0] }); for (let i = 0; i < 3; i++) bottle(t, -.05 + i * .11, y, -.13, .6, GLASS[i], 5); t.pad(.32, .1, .26, .1, .28, 0, 'cloth', C.linen, { b: .03 });
};
MAKE.wheelchair = t => {
  const { w } = t, c = C.steel, seat = t.base([C.bottle, C.soot, C.oxblood], () => 'clinic'), x = w / 2 - .05; for (const e of [-1, 1]) {
    t.add(hoop(.29, .016, t.q ? 9 : 14, 3), 'paint', C.soot, { at: [e * x, .305, -.12], rot: [0, 0, PI / 2] }); if (!t.q) { for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; t.rod([e * x, .305, -.12], [e * x, .305 + Math.cos(a) * .28, -.12 + Math.sin(a) * .28], .004, 'paint', C.chrome, { seg: 3 }); } }
    const X = e * (x - .06); t.pipe([[X, .92, -.42], [X, .88, -.34], [X, .48, -.26], [X, .48, .2], [X, .16, .32], [X, .1, .42]], .012, 'paint', c); t.pipe([[X, .7, -.3], [X, .7, .08], [X, .48, .12]], .011, 'paint', c); t.pad(.05, .03, .26, X, .7, -.1, 'paint', seat, { b: .01 }); t.can(.05, .03, 7, X, .06, .22, 'paint', C.soot, { rot: [0, 0, PI / 2] }); t.box(.15, .012, .13, e * .09, .1, .42, 'paint', C.steel, { no: '', rot: [-.3, 0, 0] }); if (!t.q) t.rod([X, .92, -.42], [X, .915, -.48], .018, 'paint', C.soot);
  }
  t.pad(.42, .05, .42, 0, .46, -.03, 'paint', seat, { b: .015, puff: -.02 }); t.pad(.42, .4, .03, 0, .5, -.28, 'paint', seat, { b: .01, rot: [-.18, 0, 0] }); if (!t.q) t.add(cloth((u, v) => [(u - .5) * .36 + v * .04, .53 - (1 - v) * .3 + .01 * Math.sin(u * 9), .2 - v * .3 + (1 - v) * .02], 4, 3), 'carpet', [.32, .24, .16]);
};
MAKE.filing = t => {
  const { w, d, h } = t, c = t.base([C.green, C.grey, [.3, .27, .2]], () => 'office'), n = Math.round(w / .48), z = d / 2 - .02; t.box(w, h, d - .04, 0, 0, -.0, 'paint', grime(c)); if (t.q) return; for (let k = 0; k < n; k++) for (let i = 0; i < 4; i++) {
    const x = -w / 2 + (k + .5) * .48, H = (h - .06) / 4, y = .04 + i * H, o = (k * 4 + i + t.n) % 7 === 2 ? .34 : .012; t.box(.44, H - .02, o, x, y, z + o / 2, 'paint', mul(c, 1.2), { no: o > .1 ? 'bkt' : 'bk' }); t.grip(x, y + H * .62, z + o, .12, C.chrome); t.quad(.09, .04, x, y + H * .72, z + o + .002, 'paper', C.paper); if (o > .1) { t.flat(.42, o - .02, x, y + H * .5, z + o / 2, 'paint', C.dark); for (let j = 0; j < 5; j++) t.quad(.38, H * .5 + t.r() * .04, x + (t.r() - .5) * .02, y + H * .42, z + .05 + j * .055, 'paper', mul(C.paper, .7 + t.r() * .5), { rot: [-.1 - t.r() * .2, 0, 0] }); } }
};
MAKE.safe = t => { const { w, d, h } = t, c = t.base([C.bottle, C.dark, C.grey]), z = d / 2 - .05; t.shell(w, h - .05, d - .1, 0, .05, -.05, 'paint', grime(c), C.dark, .07); t.box(w - .1, .05, d - .18, 0, 0, -.05, 'paint', C.soot, { no: 'bt' }); const m = new Shape(); m.add(put(crate(w - .02, h - .08, .1, ''), { at: [(w - .02) / 2, .02, 0] }), 'paint', { tint: mul(c, 1.2) }); if (!t.q) { const X = w * .62; m.add(hoop(.075, .01, 10, 3), 'paint', { at: [X, h * .5, .09], rot: [PI / 2, 0, 0], tint: C.brass }); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 + .4; m.add(tube([[X, h * .5, .06, .008], [X + Math.cos(a) * .075, h * .5 + Math.sin(a) * .075, .09, .008]], 3, { cap: false }), 'paint', { tint: C.brass }); } m.add(put(crate(.05, .08, .012, 'k'), { at: [X, h * .68, .056] }), 'paint', { tint: C.brass }); } t.s.join(m, { at: [-w / 2 + .01, .06, z + .05], rot: [0, -.62, 0] }); if (!t.q) { t.box(w - .16, .014, d - .24, 0, .45, -.06, 'paint', C.steel, { no: 'k' }); t.box(.2, .06, .14, .06, .13, -.04, 'paper', C.paper, { rot: [0, .3, 0] }); } };
MAKE.bench = t => { const { w, d, h } = t, c = t.base([C.oak, C.pine, C.teak], () => 'bench'); for (const e of [-1, 1]) t.box(w, .035, d / 2 - .012, 0, h - .035, e * d / 4, 'planks', mul(c, e > 0 ? 1 : .88), { no: '' }); for (const e of [-1, 1]) t.box(.045, h - .035, d - .08, e * (w / 2 - .16), 0, 0, 'planks', mul(c, .8), { no: 'bt' }); if (!t.q) t.box(w - .34, .08, .03, 0, .2, 0, 'planks', mul(c, .8), { no: '' }); };
MAKE.bench_back = t => {
  const { w, d, h } = t, c = t.base([C.green.map(v => v * 1.4), C.oak, C.oxblood.map(v => v * 1.5)], () => 'bench'), L = c === C.oak ? 'planks' : 'paint'; for (let i = 0; i < 3; i++) t.box(w, .028, .11, 0, .41 - i * .012, d / 2 - .09 - i * .13, L, mul(c, 1 - i * .08), { no: '' }); for (let i = 0; i < 2; i++) t.box(w, .115, .026, 0, .53 + i * .16, -d / 2 + .11 - i * .045, L, mul(c, 1 - i * .1), { no: '', rot: [-.26, 0, 0] });
  const n = w > 2 ? 3 : 2; for (let i = 0; i < n; i++) { const x = -w / 2 + .12 + i * (w - .24) / (n - 1); t.pipe([[x, 0, d / 2 - .06], [x, .3, d / 2 - .1], [x, .395, d / 2 - .05], [x, .37, -d / 2 + .16], [x, .84, -d / 2 + .02]], .02, 'iron', C.iron); t.rod([x, .37, -d / 2 + .16], [x, 0, -d / 2 + .02], .022, 'iron', C.iron); if (!t.q && i % 2 === 0) t.pipe([[x, .4, d / 2 - .06], [x, .62, d / 2 - .07], [x, .64, -d / 2 + .12]], .017, 'iron', C.iron); }
};
MAKE.seats = t => {
  const { w } = t, n = Math.round(w / .55), c = t.base([C.oxblood.map(v => v * 1.7), [.1, .14, .3], [.1, .24, .16]], () => 'seats'), one = t.n % n; for (let i = 0; i <= n; i++) { const x = -w / 2 + i * .55; t.box(.05, .56, .1, x, 0, -.12, 'iron', C.iron, { no: 'bt' }); t.pad(.06, .05, .34, x, .56, -.02, 'paint', C.walnut, { b: .015 }); }
  for (let i = 0; i < n; i++) { const x = -w / 2 + (i + .5) * .55; t.pad(.48, .5, .1, x, .38, -.2, 'carpet', (X, y) => mul(c, .7 + .4 * smooth(.4, .85, y)), { b: .045, puff: .015, rot: [-.18, 0, 0] }); i === one ? t.pad(.46, .1, .42, x, .36, .06, 'carpet', mul(c, 1.1), { b: .035, puff: -.02 }) : t.pad(.46, .1, .42, x, .4, -.02, 'carpet', mul(c, .85), { b: .035, rot: [-1.2, 0, 0] }); if (!t.q) t.quad(.46, .46, x, .4, -.262, 'paint', C.brown, { rot: [.18, PI, 0] }); }
};
MAKE.lockers = t => {
  const { w, d, h } = t, n = Math.round(w / .4), c = t.base([C.green, C.grey, C.blue], () => 'lockers'), z = d / 2 - .015; t.box(w, h - .1, d - .03, 0, .1, 0, 'paint', grime(c)); t.box(w - .02, .1, d - .1, 0, 0, 0, 'paint', C.soot, { no: 'bt' });
  for (let i = 0; i < n; i++) { const x = -w / 2 + (i + .5) * .4, open = (i + t.n) % 5 === 1; if (t.q) { t.quad(.012, h - .16, x - .19, .13, z + .004, 'paint', C.dark); continue; } if (open) { t.quad(.36, h - .16, x, .13, z + .003, 'paint', C.soot); t.leaf(.37, h - .16, x - .185, .13, z + .012, 1.1 + t.r() * .8, 'paint', mul(c, 1.15)); t.pad(.2, .5, .06, x + .03, 1.0, z - .02, 'carpet', t.r.pick(COATS), { b: .02 }); continue; } t.panel(.37, h - .16, x, .13, z, 'paint', mul(c, 1.05 + t.r() * .2)); for (let j = 0; j < 3; j++) t.quad(.18, .014, x, h - .24 - j * .045, z + .016, 'paint', C.soot); t.box(.022, .09, .02, x + .14, .95, z + .02, 'paint', C.chrome, { no: 'k' }); }
};
function vice(t, x, y, z) { t.box(.1, .09, .16, x, y, z - .06, 'iron', C.iron); t.box(.13, .1, .04, x, y + .01, z + .05, 'iron', C.iron, { no: '' }); t.box(.13, .1, .04, x, y + .01, z + .12, 'iron', C.iron, { no: '' }); t.rod([x, y + .03, z + .14], [x, y + .03, z + .22], .012, 'iron', C.iron); return t.rod([x - .08, y - .0, z + .21], [x + .07, y + .07, z + .21], .007, 'iron', C.iron, { seg: 3 }); }
function toolset(t, x, y, z, k = 1) {                       // hammer, spanner, screwdriver, saw, laid down
  t.rod([x - .22 * k, y + .015, z + .08], [x + .02 * k, y + .015, z + .12], .013, 'planks', C.pine); t.box(.035, .03, .12, x + .03 * k, y, z + .122, 'iron', C.iron, { rot: [0, .17, 0] }); t.box(.18, .012, .022, x + .14 * k, y, z - .02, 'paint', C.steel, { rot: [0, .5, 0] }); t.box(.045, .014, .05, x + .215 * k, y, z - .062, 'paint', C.steel, { rot: [0, .5, 0] }); t.rod([x - .16 * k, y + .012, z - .02], [x - .07 * k, y + .012, z - .05], .014, 'paint', [.5, .13, .04]); t.rod([x - .07 * k, y + .012, z - .05], [x + .03 * k, y + .008, z - .083], .004, 'paint', C.chrome, { seg: 3 });
  t.add(put(plate([[0, 0], [.34, .03], [.34, .08], [0, .13]]), { rot: [-PI / 2, 0, 0] }), 'paint', C.steel, { at: [x - .1 * k, y + .006, z - .1], rot: [0, .12, 0] }); return t.pad(.12, .03, .11, x - .16 * k, y, z - .15, 'planks', C.oak, { b: .01, rot: [0, .12, 0] });
}
MAKE.workbench = t => {
  const { w, d, h } = t, c = t.base([C.oak, C.pine], () => 'bench'), n = 4; for (let i = 0; i < n; i++) t.box(w - (i % 2) * .03, .055, d / n - .008, (i % 2) * .01, h - .055, -d / 2 + (i + .5) * d / n, 'planks', mul(c, .8 + ((i * 37) % 10) * .04), { no: 'k' }); for (const e of [-1, 1]) for (const b of [-1, 1]) t.box(.09, h - .05, .09, e * (w / 2 - .1), 0, b * (d / 2 - .08), 'planks', mul(c, .75), { no: 'bt' }); t.box(w - .2, .12, .03, 0, h - .18, d / 2 - .06, 'planks', mul(c, .8), { no: 't' }); t.box(w - .16, .03, d - .16, 0, .2, 0, 'planks', mul(c, .7), { no: '' }); if (t.q) return;
  vice(t, w / 2 - .32, h, d / 2 - .14); toolset(t, -.25, h, .05); t.can(.07, .13, 8, -w / 2 + .16, h, -.18, 'paint', [.3, .1, .06]); t.can(.055, .1, 8, -w / 2 + .32, h, -.2, 'paint', C.green); t.box(.42, .2, .24, -w * .2, .23, .02, 'planks', C.oak); t.can(.11, .26, 8, w * .16, .23, 0, 'iron', C.rust); t.box(.3, .13, .22, w * .33, .23, .04, 'paint', C.blue);
};
function cask(t, k = 1) { const m = new Shape(), s = t.q ? 6 : 11, c = t.base([C.oak, C.pine, [.9, .72, .55]], () => 'cask'); m.add(loft([[0, .235, .235], [.15, .285, .285], [.44, .31, .31], [.73, .285, .285], [.88, .235, .235], [.88, .205, .205], [.85, .205, .205]], s, { cap: true, hard: 45 }), 'planks', { tint: (x, y) => mul(c, .72 + .28 * smooth(0, .3, y)) }); for (const [y, r] of [[.09, .274], [.26, .303], [.575, .306], [.745, .285]]) if (!t.q && (k || r > .3)) m.add(lathe([[r, 0], [r + .004, .045]], s), 'iron', { at: [0, y, 0], tint: C.iron }); return m; }
MAKE.barrel = t => t.s.join(cask(t), {});
MAKE.barrels = t => {
  const { w, d } = t, n = Math.max(1, Math.floor((w - .02) / .62)), c = C.oak, m = cask(t, 0); for (const b of [-1, 1]) { t.box(w, .1, .09, 0, .26, b * .24, 'planks', c, { no: '' }); for (const e of [-1, 1]) t.box(.09, .26, .09, e * (w / 2 - .1), 0, b * .24, 'planks', mul(c, .8), { no: 'bt' }); } for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .62; t.s.join(m, { at: [x, .65, -.44], rot: [PI / 2, 0, 0] }); if (t.q) continue; t.can(.028, .06, 6, x, .5, .4, 'planks', C.pine, { rot: [PI / 2, 0, 0] }); t.rod([x, .5, .47], [x, .45, .48], .012, 'paint', C.brass); t.box(.09, .05, .1, x + .24, .36, b0(i) * .24, 'planks', c); }
  if (!t.q) t.can(.11, .16, 8, -(n - 1) / 2 * .62, 0, .46, 'paint', C.steel, { top: .13, open: 1 }); void d;
};
const b0 = i => i % 2 ? 1 : -1;
function box1(t, x, y, z, w, h, d, yaw, c, lidless = false) {  // a slatted crate, its boards all lying one way
  const m = new Shape(), n = 3; if (t.q) { t.box(w, h, d, x, y, z, 'planks', c, { rot: [0, yaw, 0], no: '' }); return; } m.add(crate(w - .03, h - .02, d - .03, lidless ? 'bt' : 'b'), 'planks', { tint: mul(c, .22) }); for (let i = 0; i < n; i++) for (const [a, l, q] of [[0, w, d / 2], [PI, w, d / 2], [PI / 2, d, w / 2], [-PI / 2, d, w / 2]]) m.add(put(crate(l, h / n - .018, .012, 'klrb', [1, 0, .01]), { at: [0, i * h / n + .005, q - .006] }), 'planks', { rot: [0, a, 0], tint: mul(c, .8 + t.r() * .35) });
  if (!lidless) for (let i = 0; i < 4; i++) if (t.r() < .85) m.add(put(crate(w, .012, d / 4 - .016, 'blr', [1, 0, .01]), { at: [0, h - .012, -d / 2 + (i + .5) * d / 4] }), 'planks', { tint: mul(c, .85 + t.r() * .35) }); if (lidless) m.add(put(plate([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]), { rot: [-PI / 2, 0, 0] }), 'planks', { at: [0, h * .4, 0], tint: mul(c, .12) }); t.s.join(m, { at: [x, y, z], rot: [0, yaw, 0] });
}
MAKE.crate = t => { const c = t.base([C.pine, C.oak], () => 'crate'); box1(t, 0, 0, 0, t.w, t.h, t.d, 0, c, t.n % 2 > 0); };
MAKE.crates = t => { const c = t.base([C.pine, C.oak], () => 'crate'); box1(t, -.31, 0, 0, .6, .42, .48, .04, c); box1(t, .33, 0, .04, .58, .42, .46, -.12, mul(c, .8)); box1(t, -.18, .42, -.02, .6, .42, .46, .14, mul(c, .9)); box1(t, -.24, .84, 0, .56, .4, .44, -.2, c, true); };
MAKE.sacks = t => { const c = t.base([[1.05, .85, .55], [.9, .82, .68]], () => 'sack'), one = (x, y, z, w, h, d, yaw) => t.pad(w, h, d, x, y, z, 'cloth', (a, b, e) => mul(c, .8 + .3 * fbm(a * 4, b * 5, e * 4, t.n % 30, 2)), { b: Math.min(h, d) * .4, puff: .02, foot: .05, rot: [0, yaw, 0] }); one(-.22, 0, .02, .56, .24, .6, .1); one(.24, 0, -.02, .5, .23, .58, -.12); one(.0, .22, 0, .58, .23, .54, .3); if (!t.q) t.pipe([[.27, .2, .2, .03], [.3, .27, .24, .05]], .03, 'cloth', c, 6); };

/* ---------------------------------------------------------------- small things */
MAKE.bottles = t => { const milk = t.n % 3 === 0, r = t.r; for (let i = 0; i < (t.q ? 2 : 4); i++) milk ? t.turn([[.038, 0], [.04, .12], [.022, .17], [.024, .2], [0, .2]], 6, -.12 + i * .08, 0, (i % 2) * .08 - .04, 'paint', (x, y) => y > .15 ? C.steel : C.white, { hard: 60 }) : bottle(t, -.13 + i * .085, 0, (i % 2) * .09 - .05, .8 + r() * .3, r.pick(GLASS), 6); if (!milk && !t.q) bottle(t, .1, .034, .1, .85, GLASS[1], 6, 'paint', [PI / 2, .7, 0]); };
MAKE.newspapers = t => { for (let i = 0; i < 3; i++) t.box(.38, .02, .29, (t.r() - .5) * .03, i * .02, (t.r() - .5) * .03, 'paper', mul(C.paper, .7 + t.r() * .4), { rot: [0, (t.r() - .5) * .3, 0] }); if (t.q) return; for (let i = 0; i < 4; i++) t.flat(.075, .2, -.13 + i * .085, .0625, .02, 'paint', [.22, .2, .17], .02); t.flat(.33, .035, 0, .063, -.11, 'paint', C.soot, .02); t.add(cloth((u, v) => [.03 + u * .3, .004 + .05 * Math.sin(u * 3), .28 - v * .2], 3, 1), 'paper', C.paper); };
MAKE.books = t => { let y = 0; for (let i = 0; i < 3; i++) { const h = .03 + t.r() * .025, c = t.r.pick([[.2, .07, .05], [.09, .13, .1], [.12, .1, .16], [.34, .27, .16]]), yaw = (t.r() - .5) * .7; t.box(.23 - i * .02, h, .16, 0, y, 0, 'paint', c, { rot: [0, yaw, 0] }); if (!t.q) t.box(.215 - i * .02, h * .7, .155, .005, y + h * .15, .006, 'paper', C.paper, { no: 'btkl', rot: [0, yaw, 0] }); y += h; } };
MAKE.radio = t => { const c = t.base([C.walnut, C.cream, C.oxblood]); t.pad(.4, .24, .14, 0, .015, 0, 'paint', c, { b: .03 }); if (t.q) return; t.quad(.2, .15, -.07, .05, .072, 'carpet', [.4, .32, .2]); for (let i = 0; i < 5; i++) t.box(.2, .006, .006, -.07, .065 + i * .028, .074, 'paint', C.brass, { no: 'bk' }); t.quad(.12, .05, .115, .14, .072, 'paint', [1.1, .62, .2], { glow: .22 }); t.quad(.004, .05, .1, .14, .074, 'paint', C.oxblood); for (const e of [-1, 1]) t.can(.018, .02, 7, .115 + e * .035, .085, .07, 'paint', C.brass, { rot: [PI / 2, 0, 0] }); };
MAKE.clock = t => clock(t, 0, 0, 0); MAKE.frames = t => { portrait(t, -.17, 0, 0, .16, .22, { rot: [-.13, .3, 0], stand: true }); portrait(t, .02, 0, -.03, .2, .17, { rot: [-.13, 0, 0], stand: true, people: 2 }); portrait(t, .2, 0, .01, .12, .16, { rot: [-.13, -.35, 0], stand: true, frame: C.brass }); };
MAKE.till = t => {
  const c = t.base([C.rosy, C.steel, C.brass], () => 'till'); t.box(.4, .12, .42, 0, 0, 0, 'paint', mul(c, .8)); t.add(extrude([[.2, 0], [.2, .04], [.02, .17], [-.02, .3], [-.18, .3], [-.18, 0]], .36), 'paint', c, { at: [0, .12, 0], rot: [0, -PI / 2, 0] }); if (t.q) return; t.box(.34, .09, .16, 0, .015, .28, 'paint', mul(c, 1.3), { no: 't' }); t.flat(.32, .15, 0, .06, .28, 'paint', C.dark);        // its drawer is out, and empty
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) t.box(.03, .022, .02, -.12 + i * .06, .185 + j * .029, .155 - j * .04, 'paint', i === 4 ? C.oxblood : C.cream, { no: 'bk' }); t.box(.3, .1, .06, 0, .42, -.1, 'paint', mul(c, 1.2)); t.quad(.24, .06, 0, .44, -.068, 'paint', C.dark); for (let i = 0; i < 3; i++) t.quad(.03, .045, -.05 + i * .05, .447, -.066, 'paper', C.white);
};
MAKE.scales = t => { const c = t.base([C.cream, C.green, C.oxblood]); t.pad(.28, .12, .24, 0, 0, 0, 'paint', c, { b: .03 }); t.pad(.24, .22, .09, 0, .12, -.05, 'paint', c, { b: .04 }); t.turn([[.03, 0], [.03, .04], [.17, .06], [.18, .08]], 9, 0, .34, -.02, 'paint', C.brass); if (!t.q) { t.add(plate(ring(.085, 10)), 'paint', C.white, { at: [0, .23, -.003] }); t.add(plate([[-.004, 0], [.004, 0], [.03, .07]]), 'paint', C.oxblood, { at: [0, .23, .0] }); } };
MAKE.typewriter = t => type(t, 0, 0, 0, 0); MAKE.desk_lamp = t => lampArm(t, 0, 0, -.05, 0);
MAKE.tools = t => { toolset(t, 0, 0, 0, 1); };
MAKE.box = t => { const { w, h, d } = t, c = [.95, .72, .45]; t.shell(w, d, h, 0, h / 2, d / 2, 'cloth', c, mul(c, .3), .008, { rot: [-PI / 2, 0, 0] }); if (t.q) return; for (const [a, l, q, k] of [[0, w, d / 2, .7], [PI, w, d / 2, 1.9], [PI / 2, d, w / 2, 1.1], [-PI / 2, d, w / 2, 2.3]]) t.add(cloth((u, v) => [(u - .5) * l, h + v * Math.sin(k) * .14 - .003, q + v * Math.cos(k) * .14], 1, 1, { both: true }), 'cloth', mul(c, 1.1), { rot: [0, a, 0] }); t.pad(w * .7, .1, d * .6, 0, h - .12, 0, 'carpet', t.r.pick(STUFFS), { b: .03, puff: .02 }); };
MAKE.boxes = t => { const c = [.95, .72, .45], b = (w, h, d, x, y, z, yaw, k) => { t.box(w, h, d, x, y, z, 'cloth', mul(c, k), { rot: [0, yaw, 0] }); if (!t.q) t.flat(w * .16, d + .002, x, y + h + .002, z, 'paint', [.42, .3, .15], yaw); }; b(.46, .36, .4, -.2, 0, 0, .05, 1); b(.4, .32, .36, .22, 0, .05, -.2, .85); b(.42, .3, .34, -.1, .36, .0, .25, .92); if (!t.q) { b(.3, .12, .24, .24, .32, .05, .4, 1.05); t.pad(.3, .12, .26, -.1, .66, 0, 'carpet', t.r.pick(STUFFS), { b: .05, puff: .02, rot: [0, .5, 0] }); } };
MAKE.suitcase = t => { const { w, h, d } = t, c = t.base([C.brown, [.3, .17, .07], [.12, .16, .14]]); t.pad(w, h - .05, d, 0, 0, 0, 'paint', c, { b: .035 }); if (t.q) return; t.pipe([[-.07, h - .055, 0], [-.06, h - .01, 0], [.06, h - .01, 0], [.07, h - .055, 0]], .012, 'paint', C.soot); for (const e of [-1, 1]) { t.box(.035, h - .06, d + .01, e * w * .3, .005, 0, 'paint', mul(c, .55), { no: 'bt' }); t.box(.05, .035, .012, e * w * .16, h - .13, d / 2 + .002, 'paint', C.brass, { no: 'k' }); } t.box(.1, .07, .004, .02, .12, d / 2 + .003, 'paper', C.paper, { no: 'bk', rot: [0, 0, .2] }); t.add(cloth((u, v) => [-.2 + u * .12, h - .19 + v * .09, d / 2 + .012 + (1 - v) * .012], 2, 1), 'cloth', C.linen); };
MAKE.bucket = t => { const c = t.base([C.steel, C.enamel, C.blue]); t.add(double(lathe([[.1, 0], [.145, .27]], t.q ? 6 : 11)), 'paint', c); t.add(put(plate(ring(.128, t.q ? 6 : 11)), { rot: [-PI / 2, 0, 0] }), 'glass', [.8, .8, .75], { at: [0, .17, 0] }); if (!t.q) t.pipe([[-.147, .26, 0], [-.12, .2, .13], [0, .17, .19], [.12, .2, .13], [.147, .26, 0]], .005, 'paint', C.steel, 3); };
MAKE.doll = t => {                                           // it sits; somebody rubbed its face smooth
  const dress = t.base([[.4, .16, .14], [.2, .28, .34], [.45, .4, .28]]), s = [.6, .5, .4]; t.add(loft([[0, .085, .085], [.05, .08, .075], [.15, .04, .035], [.17, .02, .02]], 8), 'cloth', mul(dress, 2)); t.add(loft([[.16, .02, .02], [.19, .045, .045], [.24, .055, .055], [.29, .045, .05], [.315, .012, .012]], 8, { cap: true }), 'paint', s, { rot: [0, 0, .12] }); if (t.q) return;
  t.add(loft([[.2, .054, .04, 0, -.02], [.26, .064, .058, 0, -.012], [.315, .045, .045], [.33, .01, .01]], 8), 'carpet', [.3, .17, .08], { rot: [0, 0, .12] }); for (const e of [-1, 1]) { t.rod([e * .035, .02, .06], [e * .055, .015, .17], .018, 'paint', s); t.rod([e * .04, .145, 0], [e * .09, .06, .03], .014, 'paint', s); }
};
MAKE.mattress = t => { const { w, d } = t, spot = t.rand(-.2, .2), c = (x, y, z) => mul([1.15, 1.02, .8], (Math.hypot(x - spot, (z - .1) * .8) < .3 ? .45 : .92) + .12 * fbm(x * 6, y * 3, z * 6, 4, 2)); t.add(cloth((u, v) => [(u - .5) * w, .17 + .03 * fbm(u * 5, v * 6, 1, t.n % 40, 2) - (Math.abs(u - .5) > .49 || Math.abs(v - .5) > .49 ? .02 : 0), (.5 - v) * d], t.q ? 2 : 6, t.q ? 2 : 7), 'cloth', c); t.box(w, .16, d, 0, 0, 0, 'cloth', [.8, .7, .55], { no: 'bt' }); };
MAKE.tyre = t => { t.add(lathe([[.18, .03], [.24, 0], [.3, .03], [.31, .13], [.24, .18], [.18, .15], [.21, .09], [.18, .03]], t.q ? 7 : 12, { hard: 50 }), 'paint', (x, y, z) => mul(C.soot, 1.6 + fbm(x * 5, y * 5, z * 5, 3, 2))); };

/* ---------------------------------------------------------------- one thing, a room, its lamps */
const missing = Object.keys(P.STUFF).filter(k => !MAKE[k]); if (missing.length) throw new Error('No shape yet for ' + missing.join(', '));
const TELL = new Set();
// Far off a thing is the box that holds it, in the colour of what there is most of; what is small or lies flat is nothing.
function far(s, e) {
  let layer = null, best = 0, tint = [0, 0, 0]; for (const [l, g] of s.groups) { let area = 0; const c = [0, 0, 0]; for (let k = 0; k < g.i.length; k += 3) { const [a, b, d] = [g.i[k] * 3, g.i[k + 1] * 3, g.i[k + 2] * 3], u = [0, 1, 2].map(j => g.p[b + j] - g.p[a + j]), v = [0, 1, 2].map(j => g.p[d + j] - g.p[a + j]), w = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); area += w; for (let j = 0; j < 3; j++) c[j] += g.c[g.i[k] * 4 + j] * w; } if (area > best) { best = area; layer = l; tint = c.map(v => v / area * .8); } }
  const b = s.bounds, o = new Shape(); if (!layer) return o; const w = Math.min(b.size[0], e.hx * 2), d = Math.min(b.size[2], e.hz * 2); o.add(crate(w, Math.min(b.max[1], e.h) * .97, d), layer, { tint });
  // (what glows in it goes on glowing: a blue screen is seen from the end of the street)
  for (const [l, g] of s.groups) for (let k = 0; k < g.i.length; k += 3) { const v = [0, 1, 2].map(j => g.i[k + j]); if (v.some(a => g.c[a * 4 + 3] < .1)) continue; const m = none(); m.i.push(0, 1, 2); m.c = []; for (const a of v) { m.p.push(g.p[a * 3], g.p[a * 3 + 1], d / 2 + .012); m.n.push(0, 0, 1); m.uv.push(0, 0); m.c.push(...g.c.slice(a * 4, a * 4 + 4)); } o.add(m, l); }
  return o;
}
export function place(s, e, q = 0, { own = 0, tints = {}, floor = 0, always = false } = {}) {     // always: small and flat things too, however far
  const make = MAKE[e.stuff]; if (!make) throw new Error('No furniture named ' + e.stuff); const r = P.STUFF[e.stuff], tint = e.tint || tints[e.stuff] || null;
  if (always) ; else if (q === 2 && (e.soft || e.h < .7 || e.hx * e.hz < .06)) return e; else if (q === 1 && r.small && e.hx * e.hz * e.h < .004) return e;
  const t = new Bench(tint === e.tint ? e : { ...e, tint }, Math.min(q, 1), own); make(t); s.join(q === 2 ? far(t.s, e) : t.s, { at: [e.x, (e.y ?? 0) + floor, e.z], rot: [0, e.yaw || 0, 0] }); return e;
}
export const F = Object.freeze(Object.fromEntries(Object.keys(MAKE).map(name => [name, (s, { x = 0, z = 0, yaw = 0, q = 0, ...o } = {}) => place(s, P.stuff(name, x, z, yaw, o), q)])));
// A shade on its flex under the ceiling, its bulb where the plan's lamp is.
function pendant(s, l, top, q, own, burning) {
  if (l.bare || q === 2) return; const y = (l.y ?? 2.1) - .07, t = new Bench({ x: l.x, z: l.z, hx: .2, hz: .2, h: 1 }, burning ? 0 : q, own), c = [[.62, .4, .24], [.6, .54, .4], [.42, .5, .4]][own % 3], tin = l.kind === 'tin';
  if (tin) shade(t, 0, y, 0, .05, .2, .13, [.1, .17, .13], burning, 'paint'); else shade(t, 0, y - .03, 0, .1, .19, .19, c, burning); if (!burning) { t.rod([0, y + .1, 0], [0, top, 0], .006, 'paint', C.dark, { seg: 3 }); if (!q) { t.can(.045, .03, 7, 0, top - .03, 0, 'paint', C.cream); t.turn([[0, 0], [.03, .02], [.03, .05], [0, .09]], 5, 0, y + .02, 0, 'paint', [.7, .68, .6]); } } s.join(t.s, { at: [l.x, 0, l.z] });
}
const nameOf = plan => { let n = 7; for (const c of String(plan.id || '')) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n % 9973; };
export function furnish(s, plan, q = 0, variant = 'a', { tints = {}, lights = true, seed = 0 } = {}) {
  const list = (plan.insides || {})[variant]; if (!list) throw new Error(`${plan.id || 'This house'} has no insides '${variant}'`); const own = nameOf(plan) + seed * 13 + variant.charCodeAt(0) * 5, floor = plan.floor === false ? 0 : .03;
  if (q === 0 && !TELL.has(plan.id)) { TELL.add(plan.id); for (const line of P.cramped(plan)) console.warn(`${plan.id}  ${line}`); }
  for (const e of list) if (e.stuff) place(s, e, q, { own, tints, floor }); if (lights) for (const l of plan.lamps || []) pendant(s, l, plan.h ?? 2.6, q, own, false); return s;
}
export function glowShades(s, plan, { seed = 0, variant = 'a' } = {}) { const own = nameOf(plan) + seed * 13 + variant.charCodeAt(0) * 5; for (const l of plan.lamps || []) pendant(s, l, plan.h ?? 2.6, 0, own, true); return s; }
