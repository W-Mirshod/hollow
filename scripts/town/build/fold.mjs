// The Folded Town: the shapes of the Fold, the wall the town is folded into all round it, and of the quarter that folded
// first. Where they stand: public/town/fold.js. Tools: scripts/plain/kit.mjs.
//
// How a folded street is made to be believed (what is known of the street that folds up in a famous dream film: its makers
// thought of Chicago's drawbridges, where kerbs, lamp posts and road paint go up with the road as if on one great hinge):
// nothing is broken where it bends, kerbs and lane marks run through; everything that stood upright stays upright to its own
// ground; and cars, lamps and people give the scale. So every piece is modelled here as an ordinary flat town seen from the
// air, on a sheet of paper: x across, y up, z = -u where u is how many metres one has gone from the foot. Its own shade
// and the light of its lamps are baked there, where they are simple. Only then is the paper bent, along a profile (bend()).
//
//   node scripts/town/build/fold.mjs [name ...]
import { Shape, box, put, face, tube, extrude, rng, noise, fbm, clamp, lerp, smooth, build } from '../../plain/kit.mjs';
import { THREE, BVH } from '../../plain/tools.mjs';
import { createRequire } from 'node:module';
const P = createRequire(import.meta.url)('../../../public/town/parts-fold.js'), { PROFILE, FIRST } = P.FOLDING;

const TAU = Math.PI * 2, blank = () => ({ p: [], n: [], uv: [], i: [] }), grey = v => [v, v, v];
const mul = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]], mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/* ---------------------------------------------------------------- light and colour */
const SODIUM = [1, .5, .12], WARM = [1, .56, .2], COLD = [.62, .9, 1], GREEN = [.5, 1, .62];
const DAY = .3;                 // about how much light the night's own sky and moon give a surface: what lamps are painted on top of
// The upper half goes into cloud: every surface there turns to the colour of the air (sky.js's fog, linear), a little alight,
// whatever it is made of: MEAN is how bright each surface's picture is on the whole. (A little only: the kit keeps a tint in 21
// steps to 1, and cold grey made of much glow and next to no tint came out violet here and green there. See snap().)
const AIR = [.0245, .0365, .0425], ALIGHT = .12, MEAN = { stone: [.33, .31, .26], brick: [.16, .14, .1], slate: [.0635, .067, .0665], planks: [.17, .16, .14], bark: [.11, .1, .08], iron: [.16, .11, .08], cloth: [.34, .31, .23], earth: [.1, .086, .061], render: [.37, .37, .33], concrete: [.26, .26, .23], paint: [.43, .43, .42], paper: [.41, .39, .32], lino: [.44, .41, .34], glass: [.012, .014, .014], hedge: [.041, .066, .018], carpet: [.35, .33, .27] };
const mistOf = layer => AIR.map((v, k) => Math.min(2, v / (MEAN[layer] || MEAN.stone)[k] / (5.8 * ALIGHT + DAY)));
const C = {
  tar: [.07, .074, .084], setts: [.17, .175, .185], pave: [.34, .34, .33], kerb: [.6, .58, .55], yard: [.125, .122, .114], grass: [.225, .255, .16], mud: [.34, .28, .22], ballast: [.4, .37, .34],
  brick: [[.82, .6, .52], [.7, .5, .44], [.62, .5, .46], [.88, .66, .5], [.55, .42, .38]], render: [[.62, .6, .54], [.55, .56, .52], [.66, .58, .46], [.5, .54, .54]],
  slate: [[.62, .64, .68], [.52, .55, .6], [.7, .66, .64], [.58, .5, .48]], tile: [[.62, .36, .28], [.5, .32, .27]], trim: [.7, .68, .6], glass: [.8, .9, 1], iron: [.4, .43, .42],
  doors: [[.3, .1, .08], [.1, .2, .16], [.12, .16, .28], [.42, .36, .24], [.2, .2, .2]], cars: [[.5, .13, .1], [.16, .24, .34], [.55, .53, .47], [.2, .28, .2], [.5, .38, .16], [.3, .3, .32], [.62, .6, .58]]
};

/* ---------------------------------------------------------------- a sheet of town */
class Sheet {
  // q: the level of detail, 0 to 2. top: how far up it goes. near: below this everything is made finely.
  constructor(q, seed, { top = PROFILE.top, near = 64, coarse = 1 } = {}) { this.q = q; this.r = rng(seed); this.s = new Shape(); this.lights = []; this.bulbs = []; this.top = top; this.near = near; this.coarse = coarse; this.lit = .34; this.ends = null; }
  add(m, layer, o) { this.s.add(m, layer, o); return this; }
  // A flat piece from its corners [x, y, z] (anticlockwise seen from its front), cut into nu x nv.
  quad(c, layer, tint, glow = 0, nu = 1, nv = 1) {
    if (nu === 1 && nv === 1) return this.add(face(blank(), c), layer, { tint, glow });
    const m = face(blank(), c), at = [0, 1, 2, 3].map(k => [m.p.slice(k * 3, k * 3 + 3), m.uv.slice(k * 2, k * 2 + 2)]), n = m.n.slice(0, 3), o = blank(), L = (i, j, w) => at[0][w].map((v, k) => lerp(lerp(v, at[1][w][k], i / nu), lerp(at[3][w][k], at[2][w][k], i / nu), j / nv));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { o.p.push(...L(i, j, 0)); o.n.push(...n); o.uv.push(...L(i, j, 1)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1; o.i.push(a, b, d + 1, a, d + 1, d); }
    return this.add(o, layer, { tint, glow });
  }
  // The ground from x0 to x1 (numbers, or functions of u), at height y (a number or a function of x and u); rows: us.
  ground(x0, x1, y, layer, tint, us = this.rows(), n = 1, wide = 1) {
    const f = v => typeof v === 'function' ? v : () => v, A = f(x0), B = f(x1), Y = typeof y === 'function' ? y : () => y, o = blank();
    us.forEach(v => { for (let i = 0; i <= n; i++) { const x = lerp(A(v), B(v), i / n), u = this.ends ? Math.min(v, this.ends(x)) : v; o.p.push(x, Y(x, u), -u); o.n.push(0, 1, 0); o.uv.push(x * wide, u * wide); } });
    for (let j = 0; j + 1 < us.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, d = a + n + 1; o.i.push(a, b, d + 1, a, d + 1, d); }
    return this.add(o, layer, { tint });
  }
  // Rows up the sheet: close where it bends and near the eye, wider above. k: coarser.
  rows(k = 1, from = 0, to = this.top) { const step = [3, 7, 18][this.q] * k * this.coarse, l = [from]; for (let u = from; ;) { u += step * (u < 66 ? 1 : 1.5); if (u > to - step * .5) break; l.push(u); } l.push(to); return l; }
  light(x, y, u, color, power, reach) { this.lights.push({ x, y, z: -u, color, power, reach }); }
}
// A frame on the sheet: local x to its right, z out of its front, y up -> the sheet's own [x, y, z].
const frame = (a, u, yaw = 0, y0 = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (x, y, z) => [a + x * c + z * s, y0 + y, -u + z * c - x * s]; };
const four = (F, l) => l.map(p => F(...p));
// The four walls of a box w x d at (0, 0) of a frame as [left foot, right foot] seen from outside: front, right, back, left.
const SIDES = (w, d) => [[[-w / 2, d / 2], [w / 2, d / 2]], [[w / 2, d / 2], [w / 2, -d / 2]], [[w / 2, -d / 2], [-w / 2, -d / 2]], [[-w / 2, -d / 2], [-w / 2, d / 2]]];
// A piece on wall k: along it u0..u1 (metres from its middle), y0..y1, `off` metres before it.
function onSide(F, w, d, k, u0, u1, y0, y1, off) {
  const [[ax, az], [bx, bz]] = SIDES(w, d)[k], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, nx = -tz, nz = tx, mx = (ax + bx) / 2, mz = (az + bz) / 2, at = (u, y) => F(mx + tx * u + nx * off, y, mz + tz * u + nz * off);
  return [at(u0, y0), at(u1, y0), at(u1, y1), at(u0, y1)];
}
// A box without its underside.
function block(T, F, w, h, d, y0, layer, tint, { x = 0, z = 0, glow = 0, sides = [0, 1, 2, 3], lid = true } = {}) {
  const G = (px, py, pz) => F(px + x, py, pz + z);
  for (const k of sides) T.quad(onSide(G, w, d, k, -(k & 1 ? d : w) / 2, (k & 1 ? d : w) / 2, y0, y0 + h, 0), layer, tint, glow);
  if (lid) T.quad(four(G, [[-w / 2, y0 + h, d / 2], [w / 2, y0 + h, d / 2], [w / 2, y0 + h, -d / 2], [-w / 2, y0 + h, -d / 2]]), layer, tint, glow);
}
// Who stands behind a window: head and shoulders, upright to his own floor.
const BODY = [[-.21, 0], [.21, 0], [.24, .52], [.12, .64], [.1, .7], [.12, .84], [.06, .95], [-.06, .95], [-.12, .84], [-.1, .7], [-.12, .64], [-.24, .52]];

/* ---------------------------------------------------------------- what stands on it */
// A window on wall k of a w x d box: dark, or alight. fine: with frame, bar and sill.
function windowOn(T, F, w, d, k, u, y, ww, hh, { fine = false, lit = false, color = WARM, stands = false, sash = true, spill = false } = {}) {
  const r = T.r, S = (u0, u1, y0, y1, off) => onSide(F, w, d, k, u + u0, u + u1, y + y0, y + y1, off);
  if (T.q === 2) { if (lit) T.quad(S(-ww * .6, ww * .6, 0, hh, .12), 'paint', mul(color, 1.15), .42); return; }
  if (T.q === 1 && !lit) return;
  if (T.q === 0) T.quad(S(-ww / 2 - .09, ww / 2 + .09, -.1, hh + .09, .035), 'paint', C.trim);
  const o = .06;
  if (lit) {
    const c = mul(color, .7 + r() * .7), down = r() < .35 && fine ? hh * (.25 + r() * .3) : 0;   // (a blind half way: under it one sees into the room)
    T.quad(S(-ww / 2, ww / 2, down, hh, o), 'paint', c, .42); if (down) T.quad(S(-ww / 2, ww / 2, 0, down, o), 'paint', mul(c, .5), .36);
    if (stands && T.q === 0) { const a = S(-1, 1, 0, 1, o + .03), p = (x, h) => a[0].map((v, i) => v + (a[1][i] - v) * (x + 1) / 2 + (a[3][i] - v) * h), m = blank(); face(m, BODY.map(([x, h]) => p(x * 1.05 + stands * .1, h * Math.min(1.28, hh - .1)))); T.add(m, 'glass', { tint: grey(.12) }); }
    if (spill) { const q = S(0, 0, hh / 2, hh / 2, 1.1)[0]; T.light(q[0], q[1], -q[2], color, .5, 8); }
  } else T.quad(S(-ww / 2, ww / 2, 0, hh, o), 'glass', C.glass);
  if (fine) { if (sash) T.quad(S(-ww / 2, ww / 2, hh * .5 - .03, hh * .5 + .03, o + .03), 'paint', mul(C.trim, .9)); T.quad(S(-ww / 2 - .14, ww / 2 + .14, -.18, -.08, .16), 'stone', C.kerb); T.quad([...S(-ww / 2 - .14, ww / 2 + .14, -.08, -.08, .16).slice(0, 2), ...S(-ww / 2 - .14, ww / 2 + .14, -.08, -.08, .03).slice(0, 2).reverse()], 'stone', C.kerb); }
}
// A house, or a piece of a row. o: { a, u, yaw, w (its front), d, e (eaves), rise (ridge over them), roof: 'gable' (ridge
// along the front) | 'front' | 'hip' | 'flat', storeys, wall, wallLayer, tiles, tileLayer, ends (which of its two side walls show), lit, cols, shop, chimney, back }
function house(T, o) {
  const { a, u, yaw = 0, w = 5, d = 8, e = 5.3, rise = 2.7, roof = 'gable', storeys = 2, wall, wallLayer = 'brick', tiles, tileLayer = 'slate', ends = [true, true], lit = T.lit, cols = w > 6.4 ? 3 : 2, shop = false, chimney = 1, back = true, y0 = 0, door = null, stands = .06 } = o;
  const r = T.r, F = frame(a, u, yaw, y0), q = T.q, fine = q === 0 && u < T.near, W = wall || r.pick(C.brick), R = tiles || r.pick(C.slate), own = .82 + r() * .3, Wt = mul(W, own), over = roof === 'flat' ? 0 : .28, top = e + (roof === 'flat' ? .5 : 0), storey = e / storeys;
  const wallAt = (k, h) => { const L = k & 1 ? d : w; T.quad(onSide(F, w, d, k, -L / 2, L / 2, -.4, h, 0), wallLayer, k ? mul(Wt, .9) : Wt, 0, 1, fine ? 2 : 1); };
  wallAt(0, top); wallAt(2, top); if (ends[0]) wallAt(3, top); if (ends[1]) wallAt(1, top);
  const slope = (c, k = 1) => T.quad(four(F, c), tileLayer, mul(R, own * k));
  if (roof === 'flat') T.quad(four(F, [[-w / 2, e, d / 2], [w / 2, e, d / 2], [w / 2, e, -d / 2], [-w / 2, e, -d / 2]]), 'concrete', grey(.4 * own));
  else if (roof === 'gable') {
    const b = d / 2 + over, l = e - over * rise / (d / 2);
    slope([[-w / 2, l, b], [w / 2, l, b], [w / 2, e + rise, 0], [-w / 2, e + rise, 0]]); slope([[w / 2, l, -b], [-w / 2, l, -b], [-w / 2, e + rise, 0], [w / 2, e + rise, 0]], .94);
    for (const s of [0, 1]) if (ends[s]) { const x = s ? w / 2 : -w / 2; T.quad(four(F, s ? [[x, e, d / 2], [x, e, -d / 2], [x, e + rise, 0]] : [[x, e, -d / 2], [x, e, d / 2], [x, e + rise, 0]]).concat([]), wallLayer, mul(Wt, .9)); }
    if (fine) { T.quad(four(F, [[-w / 2, l - .12, b], [w / 2, l - .12, b], [w / 2, l + .02, b + .02], [-w / 2, l + .02, b + .02]]), 'iron', C.iron); T.quad(four(F, [[w / 2, l - .02, b], [-w / 2, l - .02, b], [-w / 2, e, d / 2], [w / 2, e, d / 2]]), 'paint', mul(C.trim, .45)); }
  } else if (roof === 'front') {
    const b = w / 2 + over, l = e - over * rise / (w / 2), z = d / 2 + .1;
    slope([[b, l, z], [b, l, -z], [0, e + rise, -z], [0, e + rise, z]]); slope([[-b, l, -z], [-b, l, z], [0, e + rise, z], [0, e + rise, -z]], .94);
    T.quad(four(F, [[-w / 2, e, d / 2], [w / 2, e, d / 2], [0, e + rise, d / 2]]), wallLayer, Wt); T.quad(four(F, [[w / 2, e, -d / 2], [-w / 2, e, -d / 2], [0, e + rise, -d / 2]]), wallLayer, mul(Wt, .9));
  } else {
    const b = d / 2 + over, x = w / 2 + over, l = e - .2, m = Math.max(.3, w / 2 - d / 2);
    slope([[-x, l, b], [x, l, b], [m, e + rise, 0], [-m, e + rise, 0]]); slope([[x, l, -b], [-x, l, -b], [-m, e + rise, 0], [m, e + rise, 0]], .94); slope([[x, l, b], [x, l, -b], [m, e + rise, 0]], .97); slope([[-x, l, -b], [-x, l, b], [-m, e + rise, 0]], .9);
  }
  if (fine) for (const k of [1, 3]) if (ends[k === 1 ? 1 : 0] && u < 40) {
    if (r() < .55) { for (let i = 0; i < storeys; i++) if (r() < .75) windowOn(T, F, w, d, k, (r() < .5 ? -.22 : .2) * d, i * storey + .95, .95, Math.min(1.3, storey - 1.2), { fine: true, lit: r() < lit * 1.3, stands: r() < .1 && 1 }); }
    else { const g = r.pick([[.5, .44, .34], [.34, .42, .42], [.52, .38, .34]]); T.quad(onSide(F, w, d, k, -d * .5, d * .06, 0, e * .5, .03), 'render', mul(g, .8)); T.quad(onSide(F, w, d, k, -d * .5, d * .06, e * .53, e * .96, .03), 'paper', g); block(T, F, .3, e + rise * .4, 1, 0, 'brick', mul(W, .7), { x: (k === 1 ? 1 : -1) * w / 2, z: (k === 1 ? 1 : -1) * d * .2 }); }
  }
  if (q === 2) { if (r() < lit * 2.4) windowOn(T, F, w, d, 0, 0, storey * .4, Math.min(3, w * .5), 1.3, { lit: true }); return F; }
  const color = () => { const v = r(); return v < .82 ? WARM : v < .92 ? mul(WARM, [1, .9, .7]) : COLD; };
  // Its front: a door and a window below (or a shop), windows above; plain windows behind.
  const cw = w / cols, col = i => (i - (cols - 1) / 2) * cw, dc = door ?? (r() < .5 ? 0 : cols - 1);
  for (let s = 0; s < storeys; s++) for (let i = 0; i < cols; i++) {
    const y = s * storey + (s ? .85 : .8), hh = Math.min(1.45, storey - 1.05), ww = Math.min(1.35, cw * .52), on = r() < lit;
    if (s === 0 && shop) continue;
    if (s === 0 && i === dc) { if (q === 0) { T.quad(onSide(F, w, d, 0, col(i) - .5, col(i) + .5, 0, 2.1, .04), 'paint', r.pick(C.doors)); if (fine) { if (r() < .5) T.quad(onSide(F, w, d, 0, col(i) - .4, col(i) + .4, 2.14, 2.42, .05), on ? 'paint' : 'glass', on ? WARM : C.glass, on ? .4 : 0); T.quad(four(F, [[col(i) - .6, .16, d / 2 + .45], [col(i) + .6, .16, d / 2 + .45], [col(i) + .6, .16, d / 2], [col(i) - .6, .16, d / 2]]), 'stone', C.kerb); T.quad(four(F, [[col(i) - .6, 0, d / 2 + .45], [col(i) + .6, 0, d / 2 + .45], [col(i) + .6, .16, d / 2 + .45], [col(i) - .6, .16, d / 2 + .45]]), 'stone', mul(C.kerb, .8)); } } continue; }
    windowOn(T, F, w, d, 0, col(i), y, ww, hh, { fine, lit: on, color: color(), stands: on && fine && r() < stands * (u < 48 ? 3 : 1) && (r() < .5 ? -1 : 1), spill: s === 0 });
  }
  if (shop) {
    const on = shop === 'lit' || r() < .22, c = r() < .5 ? COLD : WARM; T.quad(onSide(F, w, d, 0, -w / 2 + .3, w / 2 - .3, 2.75, 3.35, .08), 'paint', r.pick(C.doors), 0);
    if (on) T.quad(onSide(F, w, d, 0, -w / 2 + .5, w / 2 - 1.5, .6, 2.6, .05), 'paint', mul(c, .6), .4); else if (q === 0) T.quad(onSide(F, w, d, 0, -w / 2 + .5, w / 2 - 1.5, .6, 2.6, .05), r() < .4 ? 'planks' : 'glass', r() < .4 ? [.5, .43, .35] : C.glass);
    if (q === 0) T.quad(onSide(F, w, d, 0, w / 2 - 1.3, w / 2 - .4, 0, 2.3, .05), 'paint', [.15, .15, .15]); if (on) { const p = F(0, 1.8, d / 2 + 1.2); T.light(p[0], p[1], -p[2], c, .9, 10); }
    if (fine && r() < .6) { const z = d / 2, c2 = r.pick([[.5, .14, .1], [.16, .3, .22], [.5, .46, .36]]); T.quad(four(F, [[-w / 2 + .3, 2.55, z + 1.5], [w / 2 - .3, 2.55, z + 1.5], [w / 2 - .3, 2.9, z + .05], [-w / 2 + .3, 2.9, z + .05]]), 'cloth', c2); }
  }
  if (back) for (let s = 0; s < storeys; s++) for (let i = 0; i < Math.min(2, cols); i++) { const on = r() < lit * .7; if (!on && (q === 1 || !fine && r() < .4)) continue; windowOn(T, F, w, d, 2, (i - .5) * w * .5, s * storey + .95, Math.min(1.1, cw * .45), Math.min(1.2, storey - 1.2), { fine: false, lit: on, color: color() }); }
  // Chimneys stand on the wall between two houses, right over the ridge.
  if (chimney && roof !== 'flat' && !(q === 1 && r() < .35)) {
    const x = roof === 'gable' ? w / 2 * (r() < .5 ? -.96 : .96) : w * .2, z = roof === 'gable' ? (r() - .5) * .6 : -d * .2, h = 1.2 + r() * .5, cy = e + rise * .62; block(T, F, roof === 'gable' ? .6 : 1.2, rise * .38 + h, roof === 'gable' ? 1.4 : .6, cy, 'brick', mul(W, .62), { x, z });
    if (fine) for (const p of [-.35, .35]) block(T, F, .2, .42, .2, cy + rise * .38 + h, 'brick', [.75, .42, .3], { x, z: z + p });
  }
  return F;
}
// Behind a house: a lean-to, yard walls, a shed or a privy at the end of it. depth: metres of yard.
function yard(T, F, w, d, depth, { ext = true, wall = 'brick', tint = C.brick[1], x = 0 } = {}) {
  const r = T.r, z0 = -d / 2; if (T.q === 2) return;
  if (ext) { const ew = w * .5, ed = Math.min(3.4, depth * .5), ex = x + (r() < .5 ? -1 : 1) * w * .22, G = (px, py, pz) => F(px + ex, py, pz + z0 - ed / 2); for (const k of [1, 2, 3]) T.quad(onSide(G, ew, ed, k, -(k & 1 ? ed : ew) / 2, (k & 1 ? ed : ew) / 2, 0, 2.3, 0), wall, mul(tint, .85)); T.quad(four(G, [[ew / 2, 2.25, -ed / 2 - .15], [-ew / 2, 2.25, -ed / 2 - .15], [-ew / 2, 3.4, ed / 2], [ew / 2, 3.4, ed / 2]]), 'slate', C.slate[1]); if (T.q === 0) for (const s of [-1, 1]) T.quad(four(G, s > 0 ? [[ew / 2, 2.2, ed / 2], [ew / 2, 2.2, -ed / 2], [ew / 2, 3.4, ed / 2]] : [[-ew / 2, 2.2, -ed / 2], [-ew / 2, 2.2, ed / 2], [-ew / 2, 3.4, ed / 2]]), wall, mul(tint, .85)); }
  if (T.q === 1) return;
  const h = 1.75, lay = (p, s) => T.quad(four(F, p), wall, mul(tint, s)); lay([[w / 2 - .1, 0, z0], [w / 2 - .1, 0, z0 - depth], [w / 2 - .1, h, z0 - depth], [w / 2 - .1, h, z0]].reverse(), .8); lay([[w / 2 + .1, 0, z0], [w / 2 + .1, 0, z0 - depth], [w / 2 + .1, h, z0 - depth], [w / 2 + .1, h, z0]], .8); lay([[w / 2 - .1, h, z0], [w / 2 + .1, h, z0], [w / 2 + .1, h, z0 - depth], [w / 2 - .1, h, z0 - depth]], 1);
  if (r() < .55) block(T, F, 1.6, 2, 1.5, 0, r() < .5 ? 'planks' : 'brick', r() < .5 ? [.42, .36, .3] : mul(tint, .7), { x: x + (r() - .5) * (w - 2), z: z0 - depth + 1 });
}
// A street lamp at (a, u) on a kerb, its arm reaching `dir` (+1: toward +x). dead: it does not burn.
function lamp(T, a, u, dir, { h = 6.4, arm = 1.7, color = SODIUM, power = 6.2, reach = 13.5, dead = false } = {}) {
  const F = frame(a, u), q = T.q, x = dir * arm, on = !dead;
  if (q === 0) { T.add(tube([[a, 0, -u, .1], [a, 1.1, -u, .1], [a, 1.2, -u, .06], [a, h - .5, -u, .05], [a + x * .3, h - .06, -u, .045], [a + x * .85, h + .06, -u, .04]], 5, { cap: false }), 'iron', { tint: C.iron }); block(T, F, .75, .1, .3, h + .02, 'iron', C.iron, { x }); }
  else if (q === 1) { T.quad(four(F, [[-.09, 0, 0], [.09, 0, 0], [.07, h, 0], [-.07, h, 0]]), 'iron', C.iron); T.quad(four(F, [[0, 0, .09], [0, 0, -.09], [0, h, -.07], [0, h, .07]]), 'iron', C.iron); T.quad(four(F, dir > 0 ? [[0, h - .1, .05], [x, h, .05], [x, h + .1, .05], [0, h, .05]] : [[x, h, .05], [0, h - .1, .05], [0, h, .05], [x, h + .1, .05]]), 'iron', C.iron); }
  if (!on) return;
  // Its bowl: bigger from afar, or it would drop between two pixels.
  const b = [.3, .42, .85][q], y = h - .05; const top = [0, y + b * .4, 0], low = [0, y - b * .7, 0], ring = [[-b * 1.2, y, 0], [0, y, b], [b * 1.2, y, 0], [0, y, -b]], m = blank(), at = p => F(p[0] + x, p[1], p[2]);
  for (let i = 0; i < 4; i++) { face(m, [at(ring[i]), at(ring[(i + 1) % 4]), at(top)]); if (q < 2) face(m, [at(ring[(i + 1) % 4]), at(ring[i]), at(low)]); }
  T.add(m, 'paint', { tint: mul(color, 1.9), glow: .8 }); const p = F(x, h - .3, 0); T.light(p[0], p[1], u, color, power, reach); T.bulbs.push([p[0], p[1], u, color, h]);
}
// A parked car (or van), its nose along yaw. From a side view pushed across; four dark wheels.
const CAR = [[-2.1, .3], [2.1, .3], [2.15, .72], [1.95, .86], [.98, .95], [.42, 1.42], [-1.1, 1.42], [-1.62, .95], [-2.08, .9]], VAN = [[-2.35, .3], [2.35, .3], [2.4, .95], [1.95, 1.15], [1.5, 2], [1.3, 2.1], [-2.3, 2.12], [-2.4, 1.9]];
function car(T, a, u, yaw, { van = false, lit = false, tint = null } = {}) {
  const q = T.q, F = frame(a, u, yaw), side = van ? VAN : CAR, w = van ? .96 : .86, c = mul(tint || T.r.pick(C.cars), .7 + T.r() * .4), m = blank(), g = blank(), P3 = (s, z, y) => F(s, y, z), n = side.length;
  if (q === 2) return; if (q === 1) { block(T, F, w * 2, .62, 4.2, .3, 'paint', c); block(T, F, w * 1.7, van ? 1.1 : .52, van ? 3.6 : 2.2, .92, van ? 'paint' : 'glass', van ? c : C.glass, { z: -.35 }); return; }
  const inset = y => y > .96 && !van ? w - .16 : y > 1.2 ? w - .08 : w;
  for (let i = 0; i < n; i++) { const [z0, y0] = side[i], [z1, y1] = side[(i + 1) % n], a0 = inset(y0), a1 = inset(y1), pane = van ? i === 3 : i === 4 || i === 6; face(pane ? g : m, [P3(-a0, z0, y0), P3(a0, z0, y0), P3(a1, z1, y1), P3(-a1, z1, y1)].reverse()); }
  for (const s of [-1, 1]) { const low = van ? side : side.filter((_, i) => i < 5 || i > 6), l = low.map(([z, y]) => P3(s * inset(y), z, y)); face(m, s > 0 ? l.slice().reverse() : l); if (!van) { const t = [[.98, .95], [.42, 1.42], [-1.1, 1.42], [-1.62, .95]].map(([z, y]) => P3(s * (inset(y) + (y > .96 ? 0 : 0)), z, y)); face(g, s > 0 ? t.slice().reverse() : t); } }
  T.add(m, 'paint', { tint: c }); T.add(g, 'glass', { tint: C.glass }); const wheels = blank();
  for (const z of [-1.3, 1.35]) for (const s of [-1, 1]) { const l = []; for (let i = 0; i < 6; i++) { const t = i / 6 * TAU; l.push(P3(s * (w + .02), z + Math.cos(t) * .33, .33 + Math.sin(t) * .33)); } face(wheels, s > 0 ? l.reverse() : l); } T.add(wheels, 'iron', { tint: grey(.12) });
  if (lit) for (const s of [-1, 1]) { T.quad([P3(s * .6 - .18, 2.17, .6), P3(s * .6 + .18, 2.17, .6), P3(s * .6 + .18, 2.12, .8), P3(s * .6 - .18, 2.12, .8)].reverse(), 'paint', [1.5, 1.3, .9], 1); }
}
// Leaves in lumps on a trunk.
function lump(r, R, sq = .85, more = 0) { const g = new THREE.IcosahedronGeometry(1, more), p = g.attributes.position, m = blank(), pts = new Map(), at = i => { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(); let v = pts.get(k); if (!v) { const s = R * (.75 + r() * .5); pts.set(k, v = [p.getX(i) * s, p.getY(i) * s * sq, p.getZ(i) * s]); } return v; }; for (let i = 0; i < p.count; i += 3) face(m, [at(i), at(i + 1), at(i + 2)]); return m; }
function tree(T, a, u, h = 9, { bare = false } = {}) {
  const r = T.r, q = T.q, y = -u, R = h * .27, tint = mix([.34, .38, .24], [.44, .36, .2], r()); if (q === 2) { if (r() < .5) T.add(put(lump(r, R * 1.3), { at: [a, h * .62, y] }), 'hedge', { tint }); return; }
  T.add(tube([[a, -.2, y, h * .03], [a + r() - .5, h * .45, y + r() - .5, h * .02]], q ? 3 : 5, { cap: false }), 'bark', { tint: [.6, .55, .5] });
  if (bare) { for (let i = 0; i < (q ? 4 : 9); i++) { const t = r() * TAU, l = h * (.25 + r() * .25), y0 = h * (.32 + r() * .2), e = [a + Math.cos(t) * l * .8, y0 + l, y + Math.sin(t) * l * .8]; T.add(tube([[a, y0, y, h * .014], [lerp(a, e[0], .5) + r() - .5, y0 + l * .6, lerp(y, e[2], .5), h * .009], [...e, .015]], 3, { cap: false }), 'bark', { tint: [.5, .46, .42] }); } return; }
  // (near the eye a crown is eight or nine ragged bunches with sky between them, higher up two or four do)
  const by = q === 0 && u < Math.min(46, T.near), n = by ? 9 : q ? 2 : 4; for (let i = 0; i < n; i++) { const t = i * 2.4 + r(), o = by ? R * (.35 + .75 * r()) : R * .75, up = by ? .42 + .5 * (i + r()) / n : .55 + r() * .25; T.add(put(lump(r, R * (by ? .42 + r() * .3 : .8 + r() * .4), .8, by ? 1 : 0), { at: [a + Math.cos(t) * o, h * up, y + Math.sin(t) * o] }), 'hedge', { tint: (x, yy) => mul(tint, .5 + .7 * clamp((yy / h - .3) * 1.6)) }); }
  if (by) for (let i = 0; i < 4; i++) { const t = i * 1.9 + r(), y0 = h * (.34 + r() * .15); T.add(tube([[a, y0, y, h * .014], [a + Math.cos(t) * R * .9, h * (.6 + r() * .2), y + Math.sin(t) * R * .9, .02]], 3, { cap: false }), 'bark', { tint: [.5, .46, .42] }); }
}
// A wall, fence or hedge between two points of the sheet.
function fence(T, x0, u0, x1, u1, { h = 1.8, t = .22, layer = 'brick', tint = C.brick[1], cut = 9, y0 = -.4 } = {}) {
  const l = Math.hypot(x1 - x0, u1 - u0), n = Math.max(1, Math.round(l / (cut * [1, 2, 4][T.q]))), yaw = Math.atan2(u1 - u0, x1 - x0);
  for (let i = 0; i < n; i++) { const k = (i + .5) / n, F = frame(lerp(x0, x1, k), lerp(u0, u1, k), yaw); T.quad(onSide(F, l / n, t, 0, -l / n / 2, l / n / 2, y0, h, 0), layer, mul(tint, .85)); T.quad(onSide(F, l / n, t, 2, -l / n / 2, l / n / 2, y0, h, 0), layer, mul(tint, .85)); if (T.q < 2) T.quad(four(F, [[-l / n / 2, h, t / 2], [l / n / 2, h, t / 2], [l / n / 2, h, -t / 2], [-l / n / 2, h, -t / 2]]), layer, tint); }
}
function booth(T, a, u, yaw) { const F = frame(a, u, yaw); if (T.q === 2) return; block(T, F, .92, 2.4, .92, 0, 'paint', [.5, .08, .06]); if (T.q) return; for (const k of [0, 1, 2, 3]) T.quad(onSide(F, .92, .92, k, -.33, .33, .45, 1.95, .02), 'paint', [.75, .62, .34], .65); const p = F(0, 1.4, 1); T.light(p[0], p[1], -p[2], WARM, .5, 6); }

/* ---------------------------------------------------------------- streets */
// A street up the middle of the sheet: carriageway, its paint, kerbs, pavements. edge: how far the made ground goes on
// either side of it. mouth: metres its kerbs swing out at the foot (where the street of the plain town meets it aslant).
function street(T, { half, pave, laid = 'tar', line = false, x = 0, mouth = 0, to = T.top }) {
  const q = T.q, r = T.r, us = T.rows(1, 0, to), setts = laid === 'setts', open = u => mouth * clamp(1 - u / 13) ** 2, H = u => half + open(u), n = q === 0 ? 4 : 2;
  const wet = (px, y, z) => { const k = .82 + fbm(px * .35, z * .06, 3, 11, 3) * .5 + .1 * Math.cos((px - x) / half * 6.5), t = setts ? C.setts : C.tar; return mul(t, k); };
  if (q === 2) { T.ground(x - half - pave, x + half + pave, .02, 'concrete', wet, us, 2, .37); return half + pave; }
  T.ground(u => x - H(u), u => x + H(u), .02, setts ? 'stone' : 'concrete', wet, us, n, setts ? 1 : .37);
  for (const s of [-1, 1]) {
    const k0 = u => x + s * H(u), k1 = u => x + s * (H(u) + .16), e = u => x + s * (half + pave + open(u) * .8), pick = (f, g) => s > 0 ? [f, g] : [g, f];
    if (q === 0) { const f = blank(); us.forEach((u, i) => { f.p.push(k0(u), 0, -u, k0(u), .13, -u); f.n.push(-s, 0, 0, -s, 0, 0); f.uv.push(u, 0, u, .13); if (i) { const o = i * 2 - 2; s > 0 ? f.i.push(o, o + 3, o + 2, o, o + 1, o + 3) : f.i.push(o, o + 2, o + 3, o, o + 3, o + 1); } }); T.add(f, 'stone', { tint: mul(C.kerb, .8) }); T.ground(...pick(k0, k1), .13, 'stone', C.kerb, us); T.ground(...pick(k1, e), .125, 'concrete', (px, y, z) => mul(C.pave, .85 + fbm(px * .6, z * .5, 1, 5, 2) * .5), us); }
    else T.ground(...pick(k0, e), .1, 'concrete', C.pave, us);
  }
  if (line && q < 2) for (let u = 1.5; u < to - 3; u += q ? 9 : 6) T.quad([[x - .08, .045, -u], [x + .08, .045, -u], [x + .08, .045, -u - 2.6], [x - .08, .045, -u - 2.6]], 'paint', grey(.62));
  if (q === 0) for (const s of [-1, 1]) for (let u = 6; u < Math.min(to, 90); u += 14 + r() * 9) T.quad([[x + s * (half - .3) - .25, .035, -u], [x + s * (half - .3) + .25, .035, -u], [x + s * (half - .3) + .25, .035, -u - .45], [x + s * (half - .3) - .25, .035, -u - .45]], 'iron', grey(.2));
  return half + pave;
}
// Where the plain ground ends and the paper begins: a ragged black crack, the width of a hand here and of a step there.
function crease(T, x0, x1, seed) {
  if (T.q) return; const m = blank(), n = Math.round((x1 - x0) / 1.6), R = rng(seed), a = [], b = []; for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = noise(x * .5, seed, 0, 5) * .5 + (R() - .5) * .3, w = .05 + R() * .16; a.push([x, .05, z + w]); b.push([x, .05, z - w]); }
  for (let i = 0; i < n; i++) face(m, [a[i], a[i + 1], b[i + 1], b[i]]); T.add(m, 'earth', { tint: grey(.1) });
}

/* ---------------------------------------------------------------- shade, lamplight, mist: baked while it is flat */
function bake(T, { mist = null, reach = 3.2, dark = .3 } = {}) {
  const { s, lights, q } = T, g = new THREE.BufferGeometry(), p = [], idx = []; for (const [layer, o] of s.groups) { const b = p.length / 3; for (const v of o.p) p.push(v); for (const v of o.i) idx.push(v + b); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); const bvh = new BVH.MeshBVH(g), ray = new THREE.Ray(), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(1, 0, 0), dirs = [], rays = [26, 12, 0][q];
  for (let k = 0; k < rays; k++) { const u = (k + .5) / rays, f = k * 2.399963; dirs.push([Math.sqrt(u) * Math.cos(f), Math.sqrt(u) * Math.sin(f), Math.sqrt(1 - u)]); }
  const cells = new Map(), key = (x, z) => Math.floor(x / 24) * 4096 + Math.floor(z / 24); for (const l of lights) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(l.x + i * 24, l.z + j * 24); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(l); }
  for (const [layer, o] of s.groups) for (let v = 0, air = mistOf(layer), mean = MEAN[layer] || MEAN.stone; v < o.p.length / 3; v++) {
    const x = o.p[v * 3], y = o.p[v * 3 + 1], z = o.p[v * 3 + 2], c = v * 4; n.set(o.n[v * 3], o.n[v * 3 + 1], o.n[v * 3 + 2]);
    if (o.c[c + 3] < .3) {
      let k = q === 2 ? n.y > .9 ? .6 : .85 : 1;
      if (rays) { t.copy(Math.abs(n.y) < .9 ? up : side).cross(n).normalize(); b.copy(n).cross(t); let open = 0; for (const d of dirs) { ray.origin.set(x, y, z).addScaledVector(n, .05); ray.direction.set(0, 0, 0).addScaledVector(t, d[0]).addScaledVector(b, d[1]).addScaledVector(n, d[2]).normalize(); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, reach); open += h ? (h.distance / reach) ** 2 * .7 : 1; } k = dark + (1 - dark) * open / rays; }
      let R = 0, G = 0, B = 0;
      for (const l of cells.get(key(x, z)) || []) {
        const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > l.reach || d < .01) continue; const f = (dx * n.x + dy * n.y + dz * n.z) / d; if (f < -.1) continue;
        if (q < 2 && d > .8) { ray.origin.set(x, y, z).addScaledVector(n, .06); ray.direction.set(dx, dy, dz).multiplyScalar(1 / d); if (bvh.raycastFirst(ray, THREE.DoubleSide, .05, d - .7)) continue; }
        const w = 1 - (d / l.reach) ** 2, I = l.power * w * w * (f * .85 + .15) * 40 / (d * d + (l.reach > 12 ? 8 : 34)); R += l.color[0] * I; G += l.color[1] * I; B += l.color[2] * I;
      }
      // (what a surface gives back is its colour times all the light on it: some comes from the sky and is the engine's, the
      // lamps' part goes into the glow, and the tint turns by just as much as makes the sum right)
      // (and all of it is wet: a little of every lamp comes back whatever the thing is made of)
      const full = Math.max(R, G, B, 1e-6), most = 4.4 * (1 - Math.exp(-full / 4.4)), E = [R, G, B].map(v => v * most / full), w = n.y > .8 ? .032 : .007; for (let j = 0; j < 3; j++) o.c[c + j] = (o.c[c + j] * (DAY * k + E[j]) + w * E[j] / mean[j]) / (DAY + most); o.c[c + 3] = Math.max(o.c[c + 3], most / 5.8);
    }
    if (mist) { const m = mist(x, y, -z); if (m > 0) { const own = [o.c[c], o.c[c + 1], o.c[c + 2]], a = o.c[c + 3]; o.c[c + 3] = lerp(a, ALIGHT, m); for (let j = 0; j < 3; j++) o.c[c + j] = (own[j] * (5.8 * a + DAY) * (1 - m) + air[j] * (5.8 * ALIGHT + DAY) * m) / (5.8 * o.c[c + 3] + DAY); } }
  }
}

/* ---------------------------------------------------------------- the bending */
// profile: P.FOLDING's: at(u) -> { y, z, turn }, the way the paper goes: up from the foot, over the head at its end. lift: metres
// the whole piece lies over its neighbours. round: the foot's radius when it stands in a corner (its paper is then a piece of a cone).
function bend(s, profile, { lift = () => 0, round = 0 } = {}) {
  for (const [layer, g] of s.groups) for (let k = 0; k < g.p.length; k += 3) {
    const u = -g.p[k + 2], q = profile.at(u), h = g.p[k + 1] + lift(u), c = Math.cos(q.turn), n = Math.sin(q.turn), x = g.p[k], ny = g.n[k + 1], nz = g.n[k + 2];
    // (flat ground has the whole moon on it and is dark for that; what has turned away from it gets back in colour what it lost in light)
    if (g.c) { const i = k / 3 * 4, a = 5.8 * g.c[i + 3], up = smooth(.12, 1.1, q.turn), f = ny > .8 && (layer === 'earth' || layer === 'concrete' || layer === 'stone') ? lerp(layer === 'earth' ? .3 : .42, 2.7, up) : lerp(1, 2.3, up), m = (a + DAY * f) / (a + DAY); for (let j = 0; j < 3; j++) g.c[i + j] *= m; }
    let X = x, Y = q.y + h * c, Z = q.z + h * n, nX = g.n[k], nY = ny * c - nz * n, nZ = ny * n + nz * c;
    // (the moon stands behind the wall, and wet ground that still lies flat would throw it in one's eyes: it looks a little aside)
    if (ny > .8 && (layer === 'concrete' || layer === 'stone' || layer === 'earth')) { const a = .75 * (1 - smooth(.2, 1.1, q.turn)), l = Math.hypot(nX, nY, nZ + a); nX /= l; nY /= l; nZ = (nZ + a) / l; }
    if (round) { const f = x / round, r = round - Z, cf = Math.cos(f), sf = Math.sin(f); X = r * sf; Z = round - r * cf; const a = nX; nX = a * cf - nZ * sf; nZ = a * sf + nZ * cf; }
    g.p[k] = X; g.p[k + 1] = Y; g.p[k + 2] = Z; g.n[k] = nX; g.n[k + 1] = nY; g.n[k + 2] = nZ;
  }
  return s;
}

/* ---------------------------------------------------------------- the pieces of the Fold */
// Where a row of houses along the street begins and ends: `make(u, i)` gives each house's particulars. s: the side (-1, 1).
function terrace(T, s, front, u0, u1, make, { d = 8, gap = .1, hole = 3.4, yards = 8 } = {}) {
  const r = T.r; let u = u0, open = true; const step = [1, 1, 5.4][T.q];
  for (let i = 0; u < u1 - 3; i++) {
    const o = { w: 4.7 + r() * .9, d, ...make(u, i) }, w = o.w * step; if (u + w > u1) break; const next = r() < gap || u + w + 5 > u1, ends = s > 0 ? [next, open] : [open, next];
    const F = house(T, { ...o, w, a: s * (front + (o.set || 0) + o.d / 2), u: u + w / 2, yaw: -s * Math.PI / 2, ends: T.q === 2 ? [open, next] : ends });
    if (yards && T.q < 2) yard(T, F, o.w, o.d, yards - (o.set || 0), { tint: o.yardTint });
    u += w + (next ? hole * (.7 + r() * .6) : 0); open = next;
  }
}
// Lamps on one kerb after the other, up the street.
function lamps(T, half, { every = 16, first = 12, h = 6.4, arm = 1.7, dead = .1, ...o } = {}) { let s = 1; for (let u = first, i = 0; u < T.top - 6; u += every, i++, s = -s) lamp(T, s * (half + .45), u, -s, { h, arm, dead: i > 1 && T.r() < dead, ...o }); }
function parked(T, half, n, { from = 9, to = T.top - 14, vans = .15 } = {}) { const r = T.r, taken = []; for (let i = 0; i < n; i++) { const s = r() < .5 ? -1 : 1, u = lerp(from, to, (i + r() * .7) / n); if (taken.some(t => t[0] === s && Math.abs(t[1] - u) < 6)) continue; taken.push([s, u]); car(T, s * (half - 1.05), u, (r() < .5 ? 0 : Math.PI) + (r() - .5) * .08, { van: r() < vans }); } }
// Ground beside a street: strips [[from, to, layer, tint, cells], ...], the same on both sides, metres from the middle.
function strips(T, list, sides = [-1, 1]) {
  const paint = c => (x, y, z) => mul(c, .75 + fbm(x * .22, z * .22, 7, 21, 3) * .7);
  for (const s of sides) if (T.q === 2) { const a = list[0][0], b = list[list.length - 1][1], [, , layer, tint] = list[list.length >> 1]; T.ground(...(s > 0 ? [a, b] : [-b, -a]), 0, layer, paint(tint), T.rows(1.4)); } else for (const [a, b, layer, tint, n = 1] of list) T.ground(...(s > 0 ? [a, b] : [-b, -a]), 0, layer, paint(tint), T.rows(1.25), T.q ? 1 : n, layer === 'concrete' ? .6 : 1);
}
// A brick wall down both edges hides where one piece lies over the next.
const edges = (T, x, o = {}) => { for (const s of [-1, 1]) fence(T, s * x, 7, s * x, T.top, { h: 1.9, y0: -.9, cut: 5, ...o }); };
const back = T => ({ yardTint: T.r.pick(C.brick) });

const PIECES = {
  // The High Street and the other main roads: parades of shops, three storeys, no two alike.
  main(T) {
    const r = T.r, e = street(T, { half: 5.2, pave: 3.4, line: true, mouth: T.mouth }); strips(T, [[e, 20, 'concrete', C.yard, 2], [20, 32, 'concrete', C.yard, 1]]); lamps(T, 5.2, { every: 17, h: 7.6, arm: 2.2, power: 11.5, reach: 14.8 });
    for (const s of [-1, 1]) terrace(T, s, e, 9 + r() * 2, T.top - 3, (u, i) => ({ w: 6.4 + r() * 3.4, d: 10.5, e: 7.8 + (r() < .5 ? 0 : 1.6) - (r() < .25 ? 2.4 : 0), rise: 3, storeys: 3, roof: i ? ['gable', 'gable', 'flat', 'front'][Math.floor(r() * 4)] : 'gable', cols: 2 + Math.floor(r() * 2), shop: r() < .3 ? 'lit' : true, lit: .3, wallLayer: r() < .3 ? 'render' : 'brick', wall: r() < .3 ? r.pick(C.render) : r.pick(C.brick), ...back(T) }), { gap: .12, yards: 7 });
    for (const s of [-1, 1]) for (let u = 14; u < T.top - 10; u += 13 + r() * 9) { const w = 6 + r() * 4, d = 5 + r() * 2; house(T, { a: s * (28.2 - w * .1), u, yaw: r() < .5 ? 0 : Math.PI / 2, w, d, e: 3 + r() * 1.5, rise: 1.4, roof: r() < .5 ? 'flat' : 'gable', storeys: 1, lit: .15, cols: 2, chimney: 0, back: false }); }
    parked(T, 5.2, 11, { vans: .3 }); booth(T, e - 1.1, 27, -Math.PI / 2); edges(T, 31.8);
  },
  // A terrace street as there are hundreds.
  street(T) {
    const r = T.r, e = street(T, { half: 3.5, pave: 2.1, mouth: T.mouth }); strips(T, [[e, 7, 'concrete', C.yard], [7, 22.4, 'concrete', C.yard, 2], [22.4, 25.4, 'stone', C.setts], [25.4, 32, 'earth', C.mud]]); lamps(T, 3.5, { every: 15 });
    const kin = [r.pick(C.brick), r.pick(C.brick)], roofs = [r.pick(C.slate), r.pick(C.slate)];
    for (const s of [-1, 1]) { const k = s < 0 ? 0 : 1; terrace(T, s, e + .9, 8.5, T.top - 2, () => ({ wall: r() < .14 ? r.pick(C.render) : kin[k], wallLayer: 'brick', tiles: r() < .1 ? r.pick(C.tile) : roofs[k], yardTint: kin[k], stands: .1 }), { gap: .09, yards: 8 }); if (T.q === 0) fence(T, s * (e + .45), 9, s * (e + .45), T.top - 6, { h: .8, cut: 5.2, tint: kin[k] }); }
    for (const s of [-1, 1]) for (let u = 12 + r() * 6; u < T.top - 8; u += 9 + r() * 12) { if (r() < .3) { tree(T, s * 28.6, u, 6 + r() * 3, { bare: r() < .5 }); continue; } block(T, frame(s * 28.6, u), 5, 2.3, 2.8 + r() * 5, 0, r() < .5 ? 'brick' : 'iron', r() < .5 ? r.pick(C.brick) : [.5, .4, .34]); }
    parked(T, 3.5, 12); booth(T, -e + .4, 41, Math.PI / 2); edges(T, 31.8);
  },
  // Semis behind hedges, a garage beside each.
  closes(T) {
    const r = T.r, e = street(T, { half: 3.5, pave: 2.1, mouth: T.mouth }); strips(T, [[e, 11, 'earth', C.grass, 1], [11, 20, 'concrete', C.yard, 1], [20, 32, 'earth', C.grass, 2]]); lamps(T, 3.5, { every: 19 });
    for (const s of [-1, 1]) for (let u = 14 + r() * 3 + (s > 0 ? 5 : 0); u < T.top - 6; u += 14.4 + r() * 1.5) {
      const hip = r() < .6, w = 10.4, F = house(T, { a: s * (e + 5 + 3.8), u, yaw: -s * Math.PI / 2, w, d: 7.6, e: 5.2, rise: 2.6, roof: hip ? 'hip' : 'gable', cols: 4, door: 1, wall: r.pick(C.render), wallLayer: 'render', tiles: r.pick(C.tile), tileLayer: 'slate', lit: .3, chimney: r() < .7 ? 1 : 0, stands: .12 });
      if (T.q < 2) { block(T, F, 2.7, 2.4, 5, 0, 'render', r.pick(C.render), { x: 6.7, z: -.6 }); if (T.q === 0) T.quad(onSide((x, y, z) => F(x + 6.7, y, z - .6), 2.7, 5, 0, -1.1, 1.1, 0, 2, .04), 'paint', r.pick(C.doors)); if (r() < .4) car(T, s * (e + 2.6), u - s * 6.7 * -1, -s * Math.PI / 2, {}); }
      fence(T, s * (e + .4), u - 5, s * (e + .4), u + 3.4, { h: 1.25, t: .6, layer: 'hedge', tint: [.4, .5, .28], cut: 3 }); if (T.q < 2) fence(T, s * (e + 4.6), u + 7.3, s * 31, u + 7.3, { h: 1.7, t: .1, layer: 'planks', tint: [.5, .42, .34], cut: 12 }); if (r() < .6) tree(T, s * (26 + r() * 3), u + r() * 6 - 3, 6 + r() * 5, { bare: r() < .3 }); if (r() < .3) tree(T, s * (e + 2.4), u + 5, 5, {});
    }
    parked(T, 3.5, 6); edges(T, 31.8, { layer: 'hedge', t: 1, tint: [.36, .45, .25], h: 1.9 });
  },
  // A lane of the old town: setts, cottages shoulder to shoulder, no two of a height.
  lane(T) {
    const r = T.r, e = street(T, { half: 2.3, pave: 1.1, laid: 'setts', mouth: T.mouth }); strips(T, [[e, 12, 'stone', C.setts, 1], [12, 22, 'stone', C.setts, 1], [22, 32, 'earth', C.mud, 1]]); lamps(T, 2.3, { every: 15, h: 4.6, arm: 1, power: 5, reach: 11.5 });
    for (const s of [-1, 1]) terrace(T, s, e, 8, T.top - 2, () => ({ w: 3.9 + r() * 3, d: 6.4, e: 4.1 + r() * 1.7, rise: 2.2 + r() * 1.2, set: r() < .3 ? .7 : 0, roof: r() < .22 ? 'front' : 'gable', wall: r() < .4 ? r.pick(C.render) : r.pick(C.brick), wallLayer: r() < .4 ? 'render' : 'brick', tiles: r() < .3 ? r.pick(C.tile) : r.pick(C.slate), lit: .4, ...back(T) }), { gap: .2, hole: 2.6, yards: 5 });
    for (const s of [-1, 1]) for (let u = 14; u < T.top - 8; u += 12 + r() * 8) house(T, { a: s * (22.5 + r() * 3), u, yaw: r() < .5 ? 0 : s * Math.PI / 2, w: 7 + r() * 3, d: 5.4, e: 3.6 + r() * 1.6, rise: 2.4, lit: .22, wall: r.pick(C.brick) });
    edges(T, 31.8); if (T.q < 2) for (const u of [33, 76]) car(T, 13.5, u, .4 + r());
  },
  // Between factories: saw-tooth roofs, a yard, and a chimney that points at one's head.
  works(T) {
    const r = T.r, e = street(T, { half: 4.4, pave: 1.6, mouth: T.mouth }); strips(T, [[e, 32, 'concrete', C.yard, 3]]); lamps(T, 4.4, { every: 21, h: 8, arm: 2.2, power: 12, reach: 15.5 });
    const shed = (s, u0, u1, d, h, tint) => { const a = s * (e + 1.5 + d / 2), n = Math.max(1, Math.round((u1 - u0) / 7.5)), l = (u1 - u0) / n; for (let i = 0; i < n; i++) { const F = frame(a, u0 + (i + .5) * l, -s * Math.PI / 2); block(T, F, l, h, d, 0, 'brick', tint, { lid: false }); const L = l / 2, D = d / 2; T.quad(four(F, [[-L, h, D], [L, h + 3, D], [L, h + 3, -D], [-L, h, -D]]), 'iron', [.5, .5, .5], 0, 1, 3); for (const z of [D, -D]) T.quad(four(F, z > 0 ? [[-L, h, z], [L, h, z], [L, h + 3, z]] : [[L, h, z], [-L, h, z], [L, h + 3, z]]), 'brick', tint); const on = r() < .3; T.quad(four(F, [[L + .02, h, D], [L + .02, h, -D], [L + .02, h + 3, -D], [L + .02, h + 3, D]]), 'brick', mul(tint, .8)); T.quad(four(F, [[L + .06, h + .6, D - .6], [L + .06, h + .6, -D + .6], [L + .06, h + 2.6, -D + .6], [L + .06, h + 2.6, D - .6]]), on ? 'paint' : 'glass', on ? mul(COLD, .35) : C.glass, on ? .5 : 0); if (T.q < 2) for (let j = 0; j < 2; j++) windowOn(T, F, l, d, 0, (j - .5) * l * .5, 1.8, 2.2, 2.4, { lit: r() < .22, color: COLD, fine: false, spill: true }); } };
    shed(-1, 12, 57, 21, 5.4, C.brick[1]); shed(-1, 70, 116, 17, 6.2, C.brick[4]); shed(1, 34, 64, 18, 5, C.brick[2]); shed(1, 106, 158, 21, 5.6, C.brick[0]);
    const stack = (a, u, h, R) => { const n = [12, 7, 5][T.q], ring = [[R * 1.25, 0], [R * 1.2, 2.4], [R, 2.6], [R * .74, h - 2], [R * .92, h - 1.6], [R * .9, h - .2], [R * .8, h], [R * .55, h]].filter((_, i) => T.q < 2 || i === 0 || i === 3 || i === 7), pts = ring.map(([q, y]) => [a, y, -u, q]); T.add(tube(pts, n, { cap: false, tile: 1 }), 'brick', { tint: (x, y) => mul([.8, .56, .46], 1.05 - .65 * smooth(h * .6, h, y)) }); };
    stack(23, 82, 31, 1.75); stack(-26.5, 63, 19, 1.1); house(T, { a: 15, u: 21, yaw: -Math.PI / 2, w: 13, d: 9, e: 7, rise: 2.6, storeys: 2, cols: 4, wall: C.brick[3], lit: .5, roof: 'hip', chimney: 0 });
    for (const [a, u, R, h] of [[19, 97, 3.4, 9], [27, 100, 3.2, 8]]) { T.add(tube([[a, 0, -u, R], [a, h, -u, R], [a, h + .8, -u, R * .4]], [12, 8, 5][T.q], { tile: 1 }), 'iron', { tint: [.55, .5, .46] }); }
    if (T.q < 2) { car(T, 15, 72, .2, { van: true }); car(T, 21, 70, -.1, { van: true }); car(T, -3.2, 46, 0, { van: true }); for (let i = 0; i < 9; i++) block(T, frame(-10 - r() * 18, 62 + r() * 5, r()), 1.6 + r() * 2, 1 + r() * 1.4, 1.4, 0, r() < .5 ? 'planks' : 'iron', [.5, .42, .36]); } parked(T, 4.4, 5, { vans: .6 }); edges(T, 31.8);
  },
  // No street here: a park, its trees leaning into the air like the hair on an arm, a pond that does not run out.
  park(T) {
    const r = T.r; T.ground(-32, 32, 0, 'earth', (x, y, z) => mul(C.grass, .7 + fbm(x * .1, z * .1, 2, 4, 3) * .8), T.rows(1.2), T.q ? 2 : 7);
    const path = u => 9 * Math.sin(u / 21) + 5 * Math.sin(u / 47 + 1); if (T.q < 2) T.ground(u => path(u) - 1.5, u => path(u) + 1.5, .04, 'concrete', C.pave, T.rows(1)); for (let u = 12, i = 0; u < T.top - 8; u += 23, i++) lamp(T, path(u) + (i & 1 ? 2 : -2), u, i & 1 ? -1 : 1, { h: 4.4, arm: .6, power: 4.8, reach: 12.5 });
    const pond = blank(), n = [18, 9, 6][T.q], ring = []; for (let i = 0; i < n; i++) { const t = i / n * TAU, k = 1 + .22 * Math.sin(t * 3 + 1); ring.push([-14 + Math.cos(t) * 11 * k, .06, -(64 + Math.sin(t) * 15 * k)]); } face(pond, ring.reverse()); T.add(pond, 'glass', { tint: [1.5, 1.8, 2.1] });
    for (let i = 0; i < 46; i++) { const u = 10 + r() * (T.top - 14), x = (r() - .5) * 60; if (Math.abs(x - path(u)) < 3.4 || Math.hypot((x + 14) / 14, (u - 64) / 19) < 1) continue; tree(T, x, u, 7 + r() * 8, { bare: r() < .35 }); }
    if (T.q < 2) { for (const [x, u] of [[4, 30], [-3, 92]]) { const F = frame(path(u) + 2.6, u, -Math.PI / 2); block(T, F, 1.8, .06, .5, .42, 'planks', [.5, .42, .32]); block(T, F, 1.8, .45, .07, .5, 'planks', [.5, .42, .32], { z: -.25 }); for (const e of [-.7, .7]) block(T, F, .08, .42, .45, 0, 'iron', C.iron, { x: e }); } }
    // The bandstand: a lamp still burns in it, for nobody.
    const F = frame(16, 47), roof = blank(); if (T.q < 2) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU, p = (t, R, y) => F(Math.sin(t) * R, y, Math.cos(t) * R); face(roof, [p(a, 4.2, 3.5), p(b, 4.2, 3.5), p(0, 0, 5.6)]); face(roof, [p(b, 4.2, 3.5), p(a, 4.2, 3.5), p(0, 0, 3.6)]); T.quad([p(a, 3.6, 0), p(b, 3.6, 0), p(b, 3.6, .7), p(a, 3.6, .7)], 'stone', C.pave); if (T.q === 0) { T.add(tube([[...F(Math.sin(a) * 3.6, 0, Math.cos(a) * 3.6), .07], [...F(Math.sin(a) * 3.6, 3.6, Math.cos(a) * 3.6), .07]], 4, { cap: false }), 'iron', { tint: C.iron }); } } T.add(roof, 'iron', { tint: [.36, .48, .42] }); T.light(16, 2.7, 47, WARM, 1.1, 12);
    edges(T, 31.8, { layer: 'iron', t: .08, h: 1.6, tint: [.25, .27, .26] });
  },
  // The railway goes on up as if there were a sky to go to; a carriage has got as far as it could.
  rail(T) {
    const r = T.r, q = T.q; T.ground(-4.8, 4.8, u => .02, 'stone', (x, y, z) => mul(C.ballast, .8 + fbm(x, z, 1, 3, 2) * .6), T.rows(1), 3 - q); strips(T, [[4.8, 9, 'earth', C.grass, 1], [9, 20, 'concrete', C.yard, 1], [20, 32, 'earth', C.mud, 1]]);
    for (const x of [-2.2, 2.2]) { for (const e of [-.72, .72]) { const n = T.rows(1); for (let i = 0; i + 1 < n.length; i++) block(T, frame(x + e, (n[i] + n[i + 1]) / 2), q ? .16 : .08, .17, n[i + 1] - n[i], .14, 'iron', [.85, .82, .8], { sides: q ? [] : [1, 3] }); } if (q === 0) for (let u = .5; u < 92; u += 1.3) block(T, frame(x, u, (r() - .5) * .03), 2.5, .12, .24, .03, 'planks', [.4, .34, .29], { sides: [0] }); }
    // the carriage: lit, and quite level by its own lights
    { const F = frame(-2.2, 46), L = 19, W = 2.7, body = [.3, .1, .09]; for (const [z, l] of [[-6.2, 3], [6.2, 3]]) block(T, F, 2, .7, l, .35, 'iron', grey(.25), { z }); block(T, F, W, 1.1, L, 1.05, 'paint', body); block(T, F, W, 1, L, 2.15, 'paint', [.55, .5, .38]); T.quad(four(F, [[-W / 2, 3.15, L / 2], [0, 3.75, L / 2], [0, 3.75, -L / 2], [-W / 2, 3.15, -L / 2]]), 'iron', [.42, .42, .42]); T.quad(four(F, [[0, 3.75, L / 2], [W / 2, 3.15, L / 2], [W / 2, 3.15, -L / 2], [0, 3.75, -L / 2]]), 'iron', [.42, .42, .42]); T.quad(four(F, [[-W / 2, 3.15, L / 2], [W / 2, 3.15, L / 2], [0, 3.75, L / 2]]), 'paint', body); for (const k of [1, 3]) for (let i = 0; i < 9; i++) { const u = (i - 4) * 2; if (i === 2 || i === 7) { T.quad(onSide(F, W, L, k, u - .4, u + .4, 1.15, 3, .03), 'paint', mul(body, .7)); continue; } windowOn(T, F, W, L, k, u, 2.2, 1.35, .8, { lit: i !== 5, fine: false, stands: i === 3 ? 1 : i === 6 && k === 1 ? -1 : false, color: WARM }); } for (const u of [36, 41, 46, 51, 56]) for (const s of [-1, 1]) T.light(-2.2 + s * 2.6, 2.4, u, WARM, .45, 7); }
    for (const [u, s] of [[26, 1], [104, -1]]) { const x = s * 5.6; T.add(tube([[x, 0, -u, .09], [x, 6.6, -u, .07]], q ? 3 : 6, { cap: false }), 'iron', { tint: [.6, .6, .58] }); block(T, frame(x, u), .5, 1.1, .3, 5.6, 'iron', grey(.12), { x: -s * .3 }); const c = s > 0 ? [1.6, .1, .05] : [.15, 1.4, .5]; T.quad(onSide(frame(x - s * .3, u, 0), .5, .3, 0, -.13, .13, 6.2, 6.5, .03), 'paint', c, 1); T.light(x - s * .3, 6, u - 1, c, .5, 10); }
    for (const s of [-1, 1]) terrace(T, s, 13, 10, T.top - 2, () => ({ d: 7.6, lit: .32, ...back(T) }), { gap: .14, yards: 0 }); for (const s of [-1, 1]) { fence(T, s * 8.6, 8, s * 8.6, T.top, { h: 1.7, t: .1, layer: 'planks', tint: [.42, .36, .3], cut: 6 }); for (let u = 20; u < T.top; u += 17 + r() * 14) if (r() < .7) tree(T, s * (26 + r() * 3), u, 6 + r() * 4, { bare: true }); }
    for (let u = 16, i = 0; u < T.top; u += 34, i++) lamp(T, i & 1 ? 6.6 : -6.6, u, i & 1 ? -1 : 1, { h: 7, arm: 1.6, power: 9, reach: 15 }); edges(T, 31.8);
  },
  // Two carriageways straight up into the cloud, tall lamps between them; what was driving there has stopped.
  motorway(T) {
    const r = T.r, q = T.q; for (const s of [-1, 1]) T.ground(...(s > 0 ? [.7, 11.5] : [-11.5, -.7]), .02, 'concrete', (x, y, z) => mul(C.tar, .82 + fbm(x * .3, z * .05, 3, 8, 3) * .6), T.rows(1), q ? 2 : 4, .37); T.ground(-.7, .7, .1, 'concrete', C.pave, T.rows(1.3)); strips(T, [[11.5, 14.5, 'stone', C.ballast, 1], [14.5, 23, 'earth', C.grass, 2], [23, 32, 'earth', C.grass, 1]]);
    if (q < 2) for (const s of [-1, 1]) { for (const x of [1.25, 10.6]) { const n = T.rows(1.4); for (let i = 0; i + 1 < n.length; i++) T.quad([[s * x - .09, .045, -n[i]], [s * x + .09, .045, -n[i]], [s * x + .09, .045, -n[i + 1]], [s * x - .09, .045, -n[i + 1]]], 'paint', x > 9 ? [.7, .55, .2] : grey(.7)); } for (const x of [4.3, 7.4]) for (let u = 2; u < T.top - 4; u += q ? 12 : 9) T.quad([[s * x - .08, .045, -u], [s * x + .08, .045, -u], [s * x + .08, .045, -u - 3], [s * x - .08, .045, -u - 3]], 'paint', grey(.7)); fence(T, s * .35, 8, s * .35, T.top, { h: .85, t: .06, layer: 'iron', tint: [.8, .8, .78], cut: 7, y0: .4 }); fence(T, s * 22.8, 8, s * 22.8, T.top, { h: 3.2, t: .16, layer: 'planks', tint: [.45, .4, .34], cut: 9 }); }
    for (let u = 13, i = 0; u < T.top - 6; u += 21, i++) lamp(T, 0, u, i & 1 ? -1 : 1, { h: 11, arm: 3.6, power: 26, reach: 22, dead: i === 4 });
    { const F = frame(0, 78), n = q === 2 ? 1 : 2; for (const x of [-13, 13]) block(T, F, .5, 7.4, .5, 0, 'iron', [.6, .6, .58], { x }); block(T, F, 26.4, .7, .6, 7, 'iron', [.6, .6, .58]); for (const [x, w] of [[-6.4, 7], [6, 6]]) for (let k = 0; k < n; k++) T.quad(four(F, k ? [[x + w / 2, 5.9, -.45], [x - w / 2, 5.9, -.45], [x - w / 2, 9, -.45], [x + w / 2, 9, -.45]] : [[x - w / 2, 5.9, .45], [x + w / 2, 5.9, .45], [x + w / 2, 9, .45], [x - w / 2, 9, .45]]), 'paint', [.03, .085, .15]); }
    for (let i = 0; i < 17; i++) { const s = r() < .5 ? -1 : 1, x = s * [2.8, 5.9, 9][Math.floor(r() * 3)], u = 12 + i * (T.top - 26) / 17 + r() * 4; car(T, x, u, (s > 0 ? Math.PI : 0) + (r() - .5) * (r() < .3 ? 1.2 : .1), { van: r() < .3, lit: r() < .3 }); }
    for (const s of [-1, 1]) for (let u = 12; u < T.top - 6; u += 9 + r() * 10) tree(T, s * (26 + r() * 4), u, 8 + r() * 5, { bare: r() < .4 }); edges(T, 31.8, { layer: 'planks', t: .1, tint: [.4, .35, .3] });
  }
};
// What lies between the streets. It is 80 m wide, but 8 to 16 m of it on either hand may lie under the piece beside it: what
// stands up keeps within 24 m of its middle.
const FILLS = {
  // Two slabs of flats and a low one stick out over the town like drawers.
  flats(T) {
    const r = T.r, q = T.q; T.ground(-40, 40, 0, 'earth', (x, y, z) => mul(C.grass, .7 + fbm(x * .1, z * .1, 5, 4, 3) * .7), T.rows(1.3), q ? 2 : 6); if (q < 2) for (const [x0, x1, u0, u1] of [[-24, 24, 38, 46], [-24, 24, 104, 112]]) T.ground(x0, x1, .03, 'concrete', C.tar, T.rows(1, u0, u1), 6);
    const slab = (a, u, w, d, floors, wall, yaw = 0) => {
      const F = frame(a, u, yaw), h = floors * 2.7, core = blank(); for (const k of [0, 1, 2, 3]) T.quad(onSide(F, w, d, k, -(k & 1 ? d : w) / 2, (k & 1 ? d : w) / 2, -.4, h + .8, 0), k & 1 ? 'concrete' : 'render', k & 1 ? mul(wall, .8) : wall, 0, 1, q ? 2 : 5);
      T.quad(four(F, [[-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]]), 'concrete', grey(.34)); block(T, F, 5, 2.6, 3.4, h, 'concrete', grey(.42), { x: w * .2 }); if (q < 2) block(T, F, 2, 1.6, 2, h, 'iron', grey(.4), { x: -w * .3 });
      const n = Math.round(w / 3.6); for (let f = 0; f < floors; f++) { const y = f * 2.7; for (const k of [0, 2]) { if (q < 2) T.quad(onSide(F, w, d, k, -w / 2, w / 2, y + 2.5, y + 2.72, k ? .06 : .9), 'concrete', grey(.55)); if (q === 0 && !k) { T.quad(onSide(F, w, d, 0, -w / 2, w / 2, y + 2.72, y + 3.6, .9), 'concrete', mul([.5, .52, .5], f % 2 ? 1 : .85)); T.quad(four(F, [[w / 2, y + 2.5, d / 2 + .9], [-w / 2, y + 2.5, d / 2 + .9], [-w / 2, y + 2.5, d / 2], [w / 2, y + 2.5, d / 2]]), 'concrete', grey(.4)); }
        for (let i = 0; i < n; i++) { const on = r() < .36, x = (i + .5) * w / n - w / 2; if (q === 2) { if (r() < .16) windowOn(T, F, w, d, k, x, y + .9, 2.4, 1.5, { lit: true }); continue; } if (on || q === 0 && r() < .7) windowOn(T, F, w, d, k, x, y + .95, 1.9, 1.25, { lit: on, fine: false, color: r() < .75 ? WARM : r() < .5 ? COLD : mul(WARM, [1, .8, .5]), stands: on && u < 60 && r() < .06 && 1 }); } } }
      return F;
    };
    slab(-6, 24, 34, 9, 6, [.6, .58, .52]); slab(7, 68, 30, 10, 10, [.55, .57, .55]); slab(-9, 124, 26, 11, 9, [.6, .55, .48]);
    for (let u = 40, i = 0; i < 6; i++, u += 22) lamp(T, i & 1 ? 21 : -21, u, i & 1 ? -1 : 1, { h: 7.4, arm: 1.8, power: 10, reach: 16 }); if (q < 2) for (let i = 0; i < 9; i++) car(T, -21 + i * 5 + r(), i & 1 ? 44 : 107, Math.PI / 2 * 0 + (r() - .5) * .1, {}); for (let i = 0; i < 16; i++) tree(T, (r() - .5) * 46, [51, 88, 97, 146, 158][i % 5] + r() * 6, 7 + r() * 4, { bare: r() < .5 }); if (q === 0) { lamp(T, 0, 12, 1, {}); block(T, frame(12, 13), 5, 2.4, 9, 0, 'brick', C.brick[4]); }
    // washing green, paths worn by feet, a low block of old people's flats, garages in a row high up
    if (q < 2) { const way = (f, w = 1.2) => T.ground(u => f(u) - w, u => f(u) + w, .035, 'concrete', C.pave, T.rows(1, 14, T.top - 6)); way(u => 17 + 3.5 * Math.sin(u / 13)); way(u => -23 + 2 * Math.sin(u / 19 + 1), .9); for (let i = 0; i < 9; i++) block(T, frame(-22 + i * 3.1, 94, 0), 2.9, 2.3, 5, 0, 'concrete', grey(.45)); for (const u of [54, 140]) { const F = frame(-15, u, .2); for (const x of [-4, 0, 4]) block(T, F, .1, 2.1, .1, 0, 'iron', C.iron, { x }); for (let i = 0; i < 6; i++) T.quad(four(F, [[-3.8 + i * 1.3, .9 - r() * .3, 0], [-2.8 + i * 1.3, .9 - r() * .3, 0], [-2.8 + i * 1.3, 2, 0], [-3.8 + i * 1.3, 2, 0]]), 'cloth', r.pick([[.7, .7, .66], [.5, .3, .28], [.4, .48, .56]])); } }
    house(T, { a: 13, u: 146, yaw: 0, w: 22, d: 7, e: 5.2, rise: 2, cols: 7, wall: C.brick[3], lit: .5, chimney: 0 }); house(T, { a: 14, u: 101, yaw: 0, w: 15, d: 7, e: 3, storeys: 1, rise: 2, cols: 5, wall: C.brick[1], lit: .5, chimney: 0 });
    for (let i = 0; q < 2 && i < 5; i++) block(T, frame(-20 + i * 3.1, 11.5), 2.9, 2.3, 5, 0, 'concrete', grey(.45));
  },
  // Rows laid the other way, so that one looks along their roofs; washing yards between.
  rows(T) {
    const r = T.r, q = T.q; T.ground(-40, 40, 0, 'concrete', (x, y, z) => mul(C.yard, .75 + fbm(x * .15, z * .15, 5, 4, 3) * .6), T.rows(1.1), q ? 2 : 9);
    // (each street of this quarter keeps to one hand and stops: nothing here may lie across anything)
    let u = 13, n = 0; while (u < T.top - 12) { const w = 5 + r() * .5, wall = r.pick(C.brick), tiles = r.pick(C.slate), face2 = n % 2 ? Math.PI : 0, m = q === 2 ? 3 : 1, from = -23 + r() * 4, count = Math.floor((22.5 - from) / (w * m)); for (let i = 0; i < count; i++) { if (r() < .05 && i && q < 2) continue; const a = from + (i + .5) * w * m, F = house(T, { a, u, yaw: face2, w: w * m, d: 8, wall: r() < .1 ? r.pick(C.render) : wall, tiles, ends: [i === (face2 ? count - 1 : 0) || q === 2, i === (face2 ? 0 : count - 1) || q === 2], stands: .1 }); if (r() < .9) yard(T, F, w, 8, 5, { tint: wall }); }
      const lane = u + (n % 2 ? 9.5 : -9.5); if (n % 2 === 0 && u > 20) { if (q < 2) T.ground(-24, 24, .03, 'concrete', C.tar, T.rows(1, u - 9.6, u - 4.6), 8); for (let i = 0; i < 2; i++) lamp(T, -13 + i * 25 + r() * 3, u - 9.8, i ? -1 : 1, {}); if (q < 2) for (let i = 0; i < 4; i++) car(T, -20 + i * 11 + r() * 3, u - 8.4, Math.PI / 2, {}); } u += n % 2 ? 23.5 : 22; n++; }
    for (const x of [-36, 36]) for (let k = 14; k < T.top - 8; k += 12 + r() * 14) if (r() < .5) tree(T, x + r() * 2, k, 5 + r() * 2, { bare: true }); if (q < 2) for (const x of [-32, 32]) fence(T, x, 9, x, T.top - 4, { h: 1.5, cut: 8 });
  },
  // Allotments, greenhouses that caught some light, a few trees, a path.
  green(T) {
    const r = T.r, q = T.q; T.ground(-40, 40, 0, 'earth', (x, y, z) => mul(mix(C.grass, C.mud, clamp(fbm(x * .07, z * .07, 3, 9, 2) * 1.4 + .4)), .75 + fbm(x * .2, z * .2, 5, 4, 3) * .7), T.rows(1.2), q ? 2 : 8);
    for (let u = 12; u < T.top - 8; u += 13) for (const x of [-17.5, -6, 5.5, 17]) {
      const a = x + r(), v = r(); if (q === 2 && v > .4) continue;
      if (v < .2) { const F = frame(a, u + 4, r() < .5 ? 0 : Math.PI / 2), on = r() < .5, t = on ? mul(GREEN, .22) : [1.3, 1.5, 1.6], g = on ? .5 : 0, l = on ? 'paint' : 'glass'; block(T, F, 6.4, 1.6, 3.2, 0, l, t, { lid: false, glow: g }); T.quad(four(F, [[-3.2, 1.6, 1.6], [3.2, 1.6, 1.6], [3.2, 2.7, 0], [-3.2, 2.7, 0]]), l, t, g); T.quad(four(F, [[3.2, 1.6, -1.6], [-3.2, 1.6, -1.6], [-3.2, 2.7, 0], [3.2, 2.7, 0]]), l, t, g); if (on) T.light(a, 2.4, u + 6.5, GREEN, .5, 10); if (q === 0) for (let i = -2; i <= 2; i++) T.quad(four(F, [[i * 1.5 - .04, 1.63, 1.63], [i * 1.5 + .04, 1.63, 1.63], [i * 1.5 + .04, 2.74, .03], [i * 1.5 - .04, 2.74, .03]]), 'paint', C.trim); }
      else if (v < .5) house(T, { a, u: u + 5, yaw: r() * 6.3, w: 2.6 + r(), d: 2.2 + r() * .6, e: 2, rise: .7, storeys: 1, cols: 1, door: 0, wallLayer: 'planks', wall: [.45, .38, .3], tileLayer: 'iron', tiles: [.5, .45, .4], chimney: 0, back: false, lit: 0 });
      else if (v < .8) tree(T, a, u + 3, 5 + r() * 5, { bare: r() < .5 });
      if (q === 0) for (let i = 0; i < 4; i++) block(T, frame(a - 3 + i * 1.9, u + 8.6), 1, .22 + r() * .3, 3.4, 0, r() < .5 ? 'earth' : 'hedge', r() < .5 ? C.mud : [.34, .42, .22], { sides: [0, 1, 3] });
      if (q < 2 && x > -17) fence(T, a - 5.8, u, a - 5.8, u + 11, { h: 1.1, t: .08, layer: 'planks', tint: [.45, .4, .34], cut: 12 });
    }
    for (let u = 20, i = 0; u < T.top - 8; u += 33, i++) lamp(T, i & 1 ? 12 : -12, u, i & 1 ? 1 : -1, { h: 5, arm: .8, power: 2.6, reach: 21 });
  },
  // Backs of works: a gasholder's frame, coal, sidings of sheds.
  yards(T) {
    const r = T.r, q = T.q; T.ground(-40, 40, 0, 'concrete', (x, y, z) => mul(C.yard, .7 + fbm(x * .12, z * .12, 5, 4, 3) * .7), T.rows(1.2), q ? 2 : 7);
    const G = (a, u, R, h) => { const n = [16, 10, 6][q]; T.add(tube([[a, 0, -u, R], [a, h, -u, R], [a, h + 1.3, -u, R * .55]], n, { tile: 1 }), 'iron', { tint: [.42, .47, .45] }); if (q === 2) return; for (let i = 0; i < n; i++) { const t = i / n * TAU, e = (i + 1) / n * TAU, x = a + Math.cos(t) * (R + .9), z = -u + Math.sin(t) * (R + .9); T.add(tube([[x, 0, z, .22], [x, h * 1.7, z, .18]], q ? 3 : 4, { cap: false }), 'iron', { tint: C.iron }); for (const y of [h * 1.7]) T.add(tube([[x, y, z, .16], [a + Math.cos(e) * (R + .9), y, -u + Math.sin(e) * (R + .9), .16]], 3, { cap: false }), 'iron', { tint: C.iron }); } };
    G(-8, 62, 12.5, 11); G(11, 128, 10, 8); for (const [a, u, w, d, h] of [[-13, 20, 18, 11, 5], [12, 22, 15, 14, 6.4], [12, 92, 18, 10, 5], [-14, 100, 14, 18, 6], [-12, 150, 20, 12, 5.4]]) house(T, { a, u, w, d, e: h, rise: 2.4, roof: r() < .5 ? 'gable' : 'front', storeys: 1, cols: 3, wall: r.pick(C.brick), tileLayer: 'iron', tiles: [.52, .46, .42], lit: .25, chimney: 0 });
    for (let i = 0; i < 6; i++) { const m = blank(), a = 14 + r() * 8 - (i & 1 ? 0 : 1), u = 44 + i * 5, R = 2 + r() * 1.6, n = q ? 4 : 7, o = []; for (let k = 0; k < n; k++) { const t = k / n * TAU; o.push([a + Math.cos(t) * R, 0, -u + Math.sin(t) * R]); } for (let k = 0; k < n; k++) face(m, [o[(k + 1) % n], o[k], [a, R * .75, -u]]); T.add(m, 'earth', { tint: grey(.22) }); }
    for (let u = 14, i = 0; u < T.top - 8; u += 27, i++) lamp(T, i & 1 ? 21 : -22, u, i & 1 ? -1 : 1, { h: 8, arm: 2.2, power: 4.6, reach: 28, color: i === 2 ? COLD : SODIUM }); if (q < 2) for (let i = 0; i < 6; i++) car(T, -18 + i * 7, 38 + r() * 5, r() * 6, { van: r() < .7 }); if (q < 2) for (const x of [-33, 33]) fence(T, x, 9, x, T.top - 4, { h: 2.1, cut: 8, tint: C.brick[4] });
  },
  // 32 m of garages and yards where the corner leaves no more.
  // A garden square with tall houses down both its sides, a school with its evening class still in, a crescent.
  square(T) {
    const r = T.r, q = T.q, brick = r.pick(C.brick), ivory = [.6, .57, .48]; T.ground(-40, 40, 0, 'concrete', (x, y, z) => mul(C.yard, .75 + fbm(x * .15, z * .15, 5, 4, 3) * .6), T.rows(1.2), q ? 2 : 8);
    if (q < 2) { for (const s of [-1, 1]) T.ground(...(s < 0 ? [-14.4, -9.4] : [9.4, 14.4]), .03, 'concrete', C.tar, T.rows(1, 14, 72), 2, .4); T.ground(-9, 9, .1, 'earth', (x, y, z) => mul(C.grass, .8 + fbm(x * .3, z * .3, 5, 4, 2) * .6), T.rows(1, 18, 68), 3); T.ground(u => 4 * Math.sin(u / 9) - 1, u => 4 * Math.sin(u / 9) + 1, .13, 'concrete', C.pave, T.rows(1, 18, 68)); for (const s of [-1, 1]) fence(T, s * 9.1, 18, s * 9.1, 68, { h: 1.2, t: .06, layer: 'iron', tint: [.2, .22, .21], cut: 7 }); }
    const kin = o => ({ d: 9, e: 9, rise: 2.4, storeys: 3, cols: 2, wall: ivory, wallLayer: 'render', lit: .34, stands: .1, ...o }); for (const s of [-1, 1]) for (let u = 15, m = q === 2 ? 3 : 1; u < 68; u += 6.1 * m) if (r() > .04) { const F = house(T, kin({ a: s * 19.4, u: u + 3 * m, w: 6.1 * m, yaw: -s * Math.PI / 2, wall: r() < .2 ? brick : ivory, ends: [s > 0 ? u > 60 : u < 16, s > 0 ? u < 16 : u > 60].map(v => v || q === 2) })); if (q < 2) yard(T, F, 6.1, 9, 6, { tint: brick }); }
    for (let i = 0; i < 5; i++) { tree(T, (r() - .5) * 12, 22 + i * 10 + r() * 3, 9 + r() * 4, { bare: r() < .3 }); lamp(T, i & 1 ? 9.4 : -9.4, 20 + i * 11, i & 1 ? 1 : -1, { h: 4.8, arm: .7, power: 5.4, reach: 12 }); if (q < 2) car(T, (i & 1 ? -1 : 1) * 13.2, 21 + i * 10 + r() * 3, r() < .5 ? 0 : Math.PI, {}); }
    // the school: long, high windows, all of one floor alight
    { const F = house(T, { a: -4, u: 86, w: 34, d: 10, e: 8.4, rise: 4, storeys: 2, cols: 1, wall: brick, lit: 0, chimney: 0, back: false, door: 0 }); if (q < 2) for (let i = 0; i < 9; i++) for (const k of [0, 1]) windowOn(T, F, 34, 10, 0, -14.8 + i * 3.7, 1 + k * 4, 2.3, 2.7, { lit: k === 1 && i !== 6, color: i < 5 ? COLD : WARM, spill: true, stands: i === 2 && k ? 1 : false }); block(T, F, 3, 5, 3, 8, 'brick', mul(brick, .9), { x: 9 }); block(T, F, 3.4, 1.4, 3.4, 13, 'iron', [.4, .48, .42], { x: 9 }); if (q < 2) { T.ground(-22, 16, .03, 'concrete', mul(C.tar, 1.2), T.rows(1, 94, 104), 4, .4); fence(T, -22, 105, 16, 105, { h: 2.2 }); } lamp(T, 14, 97, -1, {}); lamp(T, -20, 97, 1, {}); }
    // the crescent
    { const R = 20.5, uc = 131, n = q === 2 ? 5 : 13; for (let i = 0; i < n; i++) { const t = lerp(-1.75, 1.75, (i + .5) / n); if (i !== 9) house(T, { a: R * Math.sin(t), u: uc + R * Math.cos(t), yaw: -t, w: q === 2 ? 11 : 5.1, d: 8, e: 6, wall: i % 5 === 3 ? ivory : brick, wallLayer: i % 5 === 3 ? 'render' : 'brick', lit: .4, tiles: C.slate[0] }); } for (let i = 0; i < 3; i++) { const t = -1.3 + i * 1.3; lamp(T, 11.5 * Math.sin(t), uc + 11.5 * Math.cos(t), t > .1 ? -1 : 1, {}); } tree(T, 0, uc, 11); if (q < 2) for (const t of [-1.4, -.5, .7, 1.5]) car(T, 13.4 * Math.sin(t), uc + 13.4 * Math.cos(t), Math.PI / 2 - t, {}); }
    for (const x of [-36, 36]) for (let k = 14; k < T.top - 8; k += 14 + r() * 14) tree(T, x + r() * 2, k, 5 + r() * 3, { bare: r() < .6 });
  },
  slim(T) {
    const r = T.r; T.ground(-16, 16, 0, 'concrete', (x, y, z) => mul(C.yard, .75 + fbm(x * .15, z * .15, 5, 4, 3) * .6), T.rows(1.2), T.q ? 1 : 4);
    for (let u = 12, i = 0; u < T.top - 6; i++) { const w = 9 + r() * 5; house(T, { a: i & 1 ? 6 : -6, u: u + w / 2, yaw: i & 1 ? -Math.PI / 2 : Math.PI / 2, w, d: 8 + r() * 2, e: 5 + r() * 2, rise: 2.6, cols: 3, wall: r.pick(C.brick), lit: .3 }); u += w * .55 + 2.5; } for (let u = 18, i = 0; u < T.top - 8; u += 30, i++) lamp(T, i & 1 ? -12 : 12, u, i & 1 ? 1 : -1, {}); edges(T, 15.8);
  }
};

const cloud = T => (x, y, u) => .94 * smooth(92, 168, u + noise(x * .07, u * .05, 1, 5) * 16), over = u => .03 + .34 * smooth(0, 16, u);
// One piece in its three levels. round: bent to the corner; mouth: how far its street opens at the foot.
function piece(name, make, seed, { half = 32, lift = over, round = 0, mouth = 0 } = {}) {
  return [0, 1, 2].map(q => { const T = new Sheet(q, seed); T.mouth = mouth; T.ends = x => T.top - 1 - 9 * Math.abs(noise(x / 11, seed, 4, 91)) - 3 * Math.abs(noise(x / 3, seed, 4, 92)); make(T); crease(T, -half, half, seed); bake(T, { mist: cloud(T) }); if (!q) remember(name, T, PROFILE, { lift, round }); return bend(T.s, PROFILE, { lift, round }); });
}
const parts = {}, low = { half: 40, lift: u => .015 }, ROUND = 640;
Object.keys(PIECES).forEach((n, i) => { parts['fold_' + n] = () => piece('fold_' + n, PIECES[n], 11 + i * 7); });
Object.keys(FILLS).forEach((n, i) => { if (n !== 'slim') parts['fold_in_' + n] = () => piece('fold_in_' + n, FILLS[n], 91 + i * 7, low); });
for (const [n, seed] of [['street', 207], ['closes', 214], ['park', 221]]) parts['fold_bent_' + n] = () => piece('fold_bent_' + n, PIECES[n], seed, { round: ROUND, mouth: 5 });
for (const [n, seed] of [['flats', 228], ['rows', 235]]) parts['fold_bent_in_' + n] = () => piece('fold_bent_in_' + n, FILLS[n], seed, { ...low, round: ROUND });
parts.fold_bent_slim = () => piece('fold_bent_slim', FILLS.slim, 242, { half: 16, round: ROUND });

/* ================================================================ where it folded first */
// The High Street and one quarter of the town, 180 m across and 127 high, turned up like a page, alone. Its paper: x -90..90,
// u 0..146. The High Street in the middle, a terrace street to the west of it, a winding lane to the east; none of them
// crosses another. Where it was torn out one sees what a town stands on: tar, clay, drains, cellars, roots.
const RAG = (v, seed) => noise(v / 13, seed, 0, 31) * 4.2 + noise(v / 4.1, seed, 3, 32) * 2.1 + noise(v / 1.7, seed, 7, 33) * .8;
const WEST = u => -(88 - 9 * smooth(40, 146, u) - 13 * smooth(118, 146, u)) + RAG(u, 1) * smooth(4, 26, u), EAST = u => 87 - 12 * smooth(30, 120, u) - 9 * smooth(100, 134, u) + RAG(u, 2) * smooth(4, 26, u);
const TOP = x => { const a = Math.abs(x); return Math.min(145.6, (x < 0 ? 139 - 13 * smooth(24, 60, a) + 6 * smooth(56, 70, a) - 24 * smooth(68, 92, a) : 137 - 7 * smooth(14, 34, a) - 26 * smooth(44, 90, a)) + (a < 7 ? 6.5 : 0) + RAG(x, 5) * (a < 7 ? .4 : 1)); };
const inside = (x, u, r) => x - r > WEST(u) && x + r < EAST(u) && u + r < TOP(x);
const LANE = u => 50 + 9 * Math.sin(u / 27 + .6), SLOPE = u => 9 / 27 * Math.cos(u / 27 + .6);
// How thick the torn ground is under a point.
const THICK = (x, u) => (4.2 + 3.4 * (1 - smooth(0, 70, u)) + noise(x / 9, u / 9, 0, 41) * 1.6 + noise(x / 3.4, u / 3.4, 0, 42) * .6) * (.5 + .5 * smooth(0, 9, Math.min(x - WEST(u), EAST(u) - x, TOP(x) - u)));
// Houses on both sides of a line that winds. path(u) -> x, slope: its derivative.
function winding(T, path, slope, s, front, u0, u1, make, { yards = 5, d = 6.6, gap = .15 } = {}) {
  const r = T.r; let u = u0; for (let i = 0; u < u1 - 3; i++) { const o = { w: 4 + r() * 2.4, d, ...make(u, i) }, m = u + o.w / 2, tilt = Math.atan(slope(m)), a = path(m) + s * (front + o.d / 2) * Math.cos(tilt); if (!inside(a, m, o.d / 2 + 1.2)) { u += 3; continue; } const F = house(T, { ...o, a, u: m, yaw: -s * Math.PI / 2 - tilt, ends: [true, true] }); if (yards) yard(T, F, o.w, o.d, yards, { tint: o.wall && o.wallLayer !== 'render' ? o.wall : C.brick[1] }); u += o.w * (1 + Math.abs(slope(m)) * .12) + (r() < gap ? 2.5 + r() * 3 : .02); }
}
// A house the tear went through: one looks into its rooms. Its open side is its left one; the lamps are still on.
function halved(T, a, u, yaw, { w = 5, d = 8, e = 5.3, wall = C.brick[0], papers = [[.62, .5, .3], [.4, .5, .42], [.6, .36, .3]] } = {}) {
  const F = frame(a, u, yaw), r = T.r, q = T.q, W = mul(wall, .9), x0 = -w / 2 - .1, deep = w * .55, inX = x0 + deep, P4 = (l, layer, tint, glow = 0, nu = 1, nv = 1) => T.quad(four(F, l), layer, tint, glow, nu, nv), h = e / 2;
  for (const k of [0, 1, 2]) T.quad(onSide(F, w, d, k, -(k & 1 ? d : w) / 2, (k & 1 ? d : w) / 2, -.4, e, 0), 'brick', W); for (const k of [0, 2]) for (const [x, y] of [[w * .12, .9], [w * .12, 3.5]]) windowOn(T, F, w, d, k, k ? -x : x, y, 1.2, 1.3, { fine: false, lit: y < 2 && r() < .6 });
  P4([[-w / 2, e - .2, d / 2 + .3], [w / 2, e - .2, d / 2 + .3], [w / 2, e + 2.7, 0], [-w / 2, e + 2.7, 0]], 'slate', C.slate[1]); P4([[w / 2, e - .2, -d / 2 - .3], [-w / 2, e - .2, -d / 2 - .3], [-w / 2, e + 2.7, 0], [w / 2, e + 2.7, 0]], 'slate', C.slate[1]); P4([[w / 2, e, d / 2], [w / 2, e, -d / 2], [w / 2, e + 2.7, 0]], 'brick', W);
  block(T, F, .7, 1.6, 1.5, e + 1.9, 'brick', mul(W, .6), { x: w / 2 - .2 });
  for (const s of [0, 1]) { const y = s * h, c = papers[(s + Math.floor(r() * 3)) % 3], z = d / 2 - .12, lit = s === 0 || r() < .5;
    P4([[inX, y, -z], [inX, y, z], [inX, y + h - .15, z], [inX, y + h - .15, -z]], 'paper', c, 0, 3, 2); P4([[inX, y, z], [x0, y, z], [x0, y + h - .15, z], [inX, y + h - .15, z]].reverse().map(p => p), 'paper', mul(c, .9), 0, 2, 2); P4([[x0, y, -z], [inX, y, -z], [inX, y + h - .15, -z], [x0, y + h - .15, -z]], 'paper', mul(c, .9), 0, 2, 2);
    P4([[x0, y + .04, z], [inX, y + .04, z], [inX, y + .04, -z], [x0, y + .04, -z]], 'planks', [.55, .44, .32], 0, 2, 3); P4([[x0, y + h - .16, -z], [inX, y + h - .16, -z], [inX, y + h - .16, z], [x0, y + h - .16, z]], 'render', [.5, .47, .42]); P4([[x0, y + h - .16, -d / 2], [x0, y + h - .16, d / 2], [x0, y + h + .06, d / 2], [x0, y + h + .06, -d / 2]], 'planks', [.4, .32, .25]);
    if (q === 0) { block(T, F, .5, 1.1, 1.5, y, 'stone', C.kerb, { x: inX - .25, z: .4 }); if (s) { block(T, F, 1.4, .5, 1.9, y, 'carpet', r.pick([[.5, .3, .28], [.34, .4, .5], [.6, .56, .44]]), { x: inX - 1.2, z: -d / 2 + 1.4 }); block(T, F, 1.4, .9, .08, y, 'planks', [.4, .3, .22], { x: inX - 1.2, z: -d / 2 + .45 }); } else { block(T, F, .9, .75, 1.4, y, 'planks', [.45, .34, .25], { x: inX - 1.5, z: -.8 }); block(T, F, .5, .95, .5, y, 'carpet', [.3, .36, .3], { x: inX - 1.4, z: 1.6 }); } }
    if (lit) { const p = F(x0 + deep * .45, y + h - .7, 0); T.light(p[0], p[1], -p[2], WARM, 1.3, 9); if (q < 2) block(T, F, .22, .2, .22, y + h - .75, 'paint', [2, 1.4, .7], { x: x0 + deep * .45, glow: .7 }); } }
}
// The street side of the page, cut into three so that no piece is too heavy. Which: 'mid' | 'west' | 'east'.
const PAGE = {
  mid(T) {
    const r = T.r, e = street(T, { half: 5.2, pave: 3.4, line: true, to: 146 }); strips(T, [[e, 20, 'concrete', C.yard, 2], [20, 27, 'concrete', C.yard, 1]]); lamps(T, 5.2, { every: 14.5, first: 9, h: 7.6, arm: 2.2, power: 12, reach: 14.5, dead: .06 });
    for (const s of [-1, 1]) terrace(T, s, e, 15 + r() * 2, s < 0 ? 130 : 126, (u, i) => ({ w: 6.4 + r() * 3, d: 10.5, e: 7.4 + (r() < .5 ? 0 : 1.7) - (r() < .25 ? 2.2 : 0), rise: 3, storeys: 3, roof: ['gable', 'gable', 'front', 'gable', 'flat'][Math.floor(r() * 5)], cols: 2 + Math.floor(r() * 2), shop: r() < .5 ? 'lit' : true, lit: .42, wallLayer: r() < .3 ? 'render' : 'brick', wall: r() < .3 ? r.pick(C.render) : r.pick(C.brick), stands: .14, ...back(T) }), { gap: .08, yards: 6 });
    parked(T, 5.2, 9, { from: 16, to: 134, vans: .2 }); booth(T, e - 1.1, 44, -Math.PI / 2); booth(T, 1.1 - e, 86, Math.PI / 2);
    // a bus that was on its way up when the road went from under it
    { const F = frame(-2.7, 63, .03), B = [.46, .1, .07]; block(T, F, 2.4, 4, 9, .35, 'paint', B); T.quad(onSide(F, 2.4, 9, 0, -1.1, 1.1, 1.35, 2.25, .03), 'glass', C.glass); T.quad(onSide(F, 2.4, 9, 0, -1.1, 1.1, 2.95, 3.75, .03), 'glass', C.glass); for (const k of [1, 3]) for (const y of [1.45, 3]) T.quad(onSide(F, 2.4, 9, k, -4.1, 4, y, y + .8, .03), 'paint', mul(WARM, y > 2 ? .5 : 1), .3); T.light(0, 2, 63, WARM, .8, 9); T.light(-5.4, 2, 63, WARM, .8, 9); }
  },
  west(T) {
    const r = T.r, x = -51, half = 3.5, us = T.rows(1), lie = (a, b, layer, c, n = 1) => T.ground(a, b, 0, layer, (px, y, z) => mul(c, .75 + fbm(px * .22, z * .22, 7, 21, 3) * .7), us, T.q === 2 ? 1 : n); street(T, { half, pave: 2.1, x, to: 146 });
    lie(-37, -26.9, 'concrete', C.yard, 2); lie(-45.4, -37, 'concrete', C.yard, 1); lie(-65, -56.6, 'concrete', C.yard, 1); lie(WEST, -65, 'earth', C.grass, 5);
    const kin = r.pick(C.brick); for (const s of [-1, 1]) { const T2 = T; let u = 14 + r() * 3; const at = x + s * (5.6 + .9 + 4); while (u < 140) { const w = 4.9 + r() * .7; if (!inside(at, u + w / 2, 4.6)) { u += 2; continue; } const F = house(T2, { a: at, u: u + w / 2, w, d: 8, yaw: -s * Math.PI / 2, wall: r() < .16 ? r.pick(C.render) : kin, lit: .36, stands: .1, ends: T.q === 2 ? [true, true] : [r() < .12, true] }); if (s > 0 || u < 100) yard(T2, F, w, 8, s > 0 ? 7 : 5.6, { tint: kin }); u += w + (r() < .07 ? 3.4 : 0); } }
    let s = 1; for (let u = 11; u < 134; u += 14, s = -s) if (inside(x + s * 4, u, 1)) lamp(T, x + s * (half + .45), u, -s, { dead: u > 20 && r() < .12, power: 6.6 }); for (let i = 0; i < 8; i++) { const u = 15 + i * 14.5 + r() * 4; if (inside(x, u, 6)) car(T, x + (r() < .5 ? -1 : 1) * (half - 1.05), u, r() < .5 ? 0 : Math.PI, { van: r() < .15 }); }
    // allotments and trees toward the torn edge; three houses it went through
    for (const [u, w] of [[37, 5.4], [70, 5], [101, 5.2]]) halved(T, WEST(u) + 4 + w / 2 - 2.4, u, 0, { w, wall: r.pick(C.brick) }); if (T.q < 2) for (let u = 22; u < 124; u += 7.4) { const x0 = WEST(u) + 2, x1 = -68.5; if (x1 - x0 > 4 && ![37, 70, 101].some(v => Math.abs(v - u - 3) < 7)) { fence(T, x0, u, x1, u, { h: 1, t: .1, layer: 'planks', tint: [.5, .42, .34], cut: 7 }); T.ground(x0 + .8, x1 - .8, .05, 'earth', mul(C.mud, .7 + r() * .5), [u + 1.4, u + 5.8], 2); if (r() < .45) block(T, frame(lerp(x0, x1, r() * .6 + .2), u + 3.4), 2.1, 2, 1.6, 0, 'planks', [.5, .42, .34]); else if (r() < .3) block(T, frame(lerp(x0, x1, .5), u + 3.4), 5, 1.7, 2.4, 0, 'glass', [1.2, 1.3, 1.3]); } }
    for (let i = 0; i < 13; i++) { const u = 14 + i * 9.4 + r() * 5, a = -68 - r() * 9; if (inside(a, u, 3) && ![37, 70, 101].some(v => Math.abs(v - u) < 7)) tree(T, a, u, 6 + r() * 5, { bare: r() < .4 }); }
  },
  east(T) {
    const r = T.r, half = 2.6, us = T.rows(1), lie = (a, b, layer, c, n = 1) => T.ground(a, b, 0, layer, (px, y, z) => mul(c, .75 + fbm(px * .22, z * .22, 7, 21, 3) * .7), us, T.q === 2 ? 1 : n), e = half + 1.2, wet = (px, y, z) => mul(C.setts, .8 + fbm(px * .35, z * .09, 3, 11, 3) * .6);
    lie(26.9, u => LANE(u) - e, 'concrete', C.yard, 2); T.ground(u => LANE(u) - e, u => LANE(u) - half, .12, 'concrete', C.pave, us); T.ground(u => LANE(u) - half, u => LANE(u) + half, .02, 'stone', wet, us, T.q === 2 ? 1 : 3); T.ground(u => LANE(u) + half, u => LANE(u) + e, .12, 'concrete', C.pave, us); lie(u => LANE(u) + e, u => Math.max(LANE(u) + e + .5, EAST(u)), 'earth', C.grass, 5);
    for (const s of [-1, 1]) winding(T, LANE, SLOPE, s, e, 14 + r() * 2, 126, () => ({ e: 4.2 + r() * 1.7, rise: 2.4 + r(), roof: r() < .22 ? 'front' : 'gable', wall: r() < .35 ? r.pick(C.render) : r.pick(C.brick), wallLayer: r() < .35 ? 'render' : 'brick', tiles: r() < .3 ? r.pick(C.tile) : r.pick(C.slate), lit: .42, stands: .1 }), { yards: s < 0 ? 4 : 3.5 });
    let s = 1; for (let u = 12; u < 128; u += 13, s = -s) if (inside(LANE(u) + s * 3, u, 1)) lamp(T, LANE(u) + s * (half + .4), u, -s, { h: 4.8, arm: 1, power: 5.4, reach: 11.8, dead: u > 20 && r() < .1 });
    // a works beside it, whose chimney now points at whoever comes up the High Street
    { const u = 37, a = 77, F = frame(a, u, -Math.PI / 2); block(T, F, 17, 5.4, 9, 0, 'brick', C.brick[1], { lid: false }); for (let i = 0; i < 3; i++) { const x0 = -8.5 + i * 17 / 3, x1 = x0 + 17 / 3; T.quad(four(F, [[x0, 5.4, 4.5], [x1, 8, 4.5], [x1, 8, -4.5], [x0, 5.4, -4.5]]), 'iron', grey(.5)); T.quad(four(F, [[x1, 5.4, 4.5], [x1, 5.4, -4.5], [x1, 8, -4.5], [x1, 8, 4.5]]), i === 1 ? 'paint' : 'glass', i === 1 ? mul(COLD, .5) : C.glass, i === 1 ? .35 : 0); T.quad(four(F, [[x0, 5.4, 4.5], [x1, 5.4, 4.5], [x1, 8, 4.5]]), 'brick', C.brick[1]); T.quad(four(F, [[x1, 5.4, -4.5], [x0, 5.4, -4.5], [x1, 8, -4.5]]), 'brick', C.brick[1]); }
      for (let i = 0; i < 4; i++) { windowOn(T, F, 17, 9, 0, -6.2 + i * 4.1, 1.7, 2.4, 2.4, { lit: i !== 1, color: i === 2 ? COLD : WARM, spill: true }); windowOn(T, F, 17, 9, 2, -6.2 + i * 4.1, 2.2, 2.6, 1.8, { lit: i === 0 || i === 2, color: COLD, spill: true }); if (T.q === 0) block(T, F, .5, 5.7, .3, 0, 'brick', C.brick[4], { x: -8.2 + i * 5.5, z: -4.6 }); } const n = [14, 9, 6][T.q]; T.add(tube([[72, 0, -55, 2.1], [72, 2.4, -55, 2], [72, 2.6, -55, 1.7], [72, 27, -55, 1.25], [72, 27.4, -55, 1.6], [72, 28.6, -55, 1.55], [72, 29, -55, 1.3], [72, 28.4, -55, .9]], n, { cap: false }), 'brick', { tint: (x, y) => mul([.8, .56, .46], 1.05 - .6 * smooth(17, 28, y)) }); }
    for (const [u, w] of [[82, 5.2], [108, 5]]) if (inside(EAST(u) - 6, u, 4)) halved(T, EAST(u) - 4 - w / 2 + 2.4, u, Math.PI, { w, wall: r.pick(C.brick) }); if (T.q < 2) for (let u = 58; u < 126; u += 8.5) { const x0 = LANE(u) + 13.5, x1 = EAST(u) - 1.5; if (x1 - x0 > 4) { fence(T, x0, u, x1, u, { h: 1.3, t: .7, layer: 'hedge', tint: [.5, .56, .34], cut: 6 }); if (r() < .7) T.ground(x0 + .8, x1 - .8, .05, 'earth', mul(C.mud, .9), [u + 1.6, u + 6.4], 2); if (r() < .5) block(T, frame(lerp(x0, x1, r() * .6 + .2), u + 4), 2.2, 2, 1.7, 0, 'planks', [.5, .42, .34]); } }
    for (let i = 0; i < 9; i++) { const u = 66 + r() * 60, a = EAST(u) - 3 - r() * 4; if (inside(a, u, 2) && Math.abs(a - LANE(u)) > 14) tree(T, a, u, 5 + r() * 5, { bare: r() < .5 }); }
  }
};
// What the page is torn from: its broken edge, and its underside, the town's own cellarage: brick cellars in rows under every
// row of houses, some with their floors gone and a light on, the drains under the streets with a branch to each house, footings,
// pipes, stones, roots. (Branches leave the drains aslant and by turns, as drains do: nothing lies across anything.)
const SOIL = (x, h, u) => { const d = -h + noise(x / 7, u / 7, 1, 51) * 1.1, n = .55 + fbm(x * .4, h * .4, u * .4, 52, 3) * 1.1, c = noise(x / 16, u / 12, 2, 53); return mul(d < .28 ? [.13, .13, .14] : d < .75 ? [.72, .56, .42] : mix(mix([.62, .4, .24], [.34, .33, .34], smooth(.05, .5, c)), [.78, .62, .42], smooth(.2, .6, -c)), n); };
function torn(q) {
  const T = new Sheet(q, 77, { top: 146 }), r = T.r, step = [2.2, 5, 11][q], pick = l => l[Math.floor(r() * l.length)], under = (x, u) => -THICK(x, u) * (u < 12 ? u / 12 : 1);
  // the edge, all round: up the west side, along the top, down the east side
  const line = []; for (let u = 1; u < TOP(WEST(120)) - 2; u += step) line.push([WEST(u), u]); for (let x = WEST(124); x < EAST(116); x += step) line.push([x, TOP(x)]); for (let u = TOP(EAST(112)) - 2; u > 1; u -= step) line.push([EAST(u), u]);
  const cut = q === 2 ? [[0, 0], [1.1, .3], [0, 1]] : [[0, 0], [.35, .06], [.1, .1], [1.5, .3], [.7, .52], [1.7, .72], [-.6, 1.02]], m = blank(), n = cut.length;
  line.forEach(([x, u], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ox = -(b[1] - a[1]) / l, ou = (b[0] - a[0]) / l, t = THICK(x - ox * 3, u - ou * 3) * (u < 12 ? u / 12 : 1); cut.forEach(([o, h], j) => { const k = o + (j && j < n - 1 ? (r() - .4) * 1.1 : 0); m.p.push(x + ox * k, -t * h, -(u + ou * k)); m.n.push(ox, 0, -ou); m.uv.push(i * step, h * t); }); });
  for (let i = 0; i + 1 < line.length; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, b = a + n; m.i.push(a, b, b + 1, a, b + 1, a + 1); }
  T.add(q ? faced(m) : facets(m, .55), 'earth', { tint: (x, y, z) => mul(SOIL(x, y, -z), 1.15) });
  // the underside: clods, not a sheet. Under the rows of houses it is a trench (IN: up to PIT), and in that hang the cellars.
  const PIT = 1.05, IN = 1, col = (at, pit = 0) => ({ at: typeof at === 'function' ? at : () => at, pit }), rows3 = m => [col(u => m(u) - 4.3), col(u => m(u) - 3.7, IN), col(m, IN), col(u => m(u) + 3.7, IN), col(u => m(u) + 4.3)];
  const cols = q === 2 ? [0, 1, 2, 3, 4, 5, 6, 7].map(i => col(u => lerp(WEST(u) + .5, EAST(u) - .5, i / 7))) : [col(u => WEST(u) + .5), col(u => lerp(WEST(u), -65.7, .33)), col(u => lerp(WEST(u), -65.7, .67)), ...rows3(() => -61.4), col(-53.5), col(-49), ...rows3(() => -40.6), ...(q ? [-28] : [-32, -28, -23.6]).map(x => col(x)), ...[-1, 1].flatMap(e => { const l = [col(e * 19.8), col(e * 19.1, IN), col(e * 14.2, IN), col(e * 9.3, IN), col(e * 8.6), ...(q ? [] : [col(e * 4.2)])]; return e < 0 ? l : [col(0), ...l.reverse()]; }), ...(q ? [30] : [25, 29.5, 34]).map(x => col(x)), ...rows3(u => LANE(u) - 7.6), ...rows3(u => LANE(u) + 7.6), col(u => lerp(LANE(u) + 12, EAST(u), .35)), col(u => lerp(LANE(u) + 12, EAST(u), .7)), col(u => EAST(u) - .5)];
  const U = blank(), nx = cols.length - 1, nu = [33, 14, 6][q]; for (let j = 0; j <= nu; j++) for (let i = 0; i <= nx; i++) { const on = i && i < nx && j && j < nu && q < 2, C2 = cols[i], u0 = lerp(8, 145, (j + (on ? (r() - .5) * .6 : 0)) / nu), x = clamp(C2.at(u0) + (on && !C2.pit ? (r() - .5) * .5 : 0), WEST(u0) + .5 + i * .01, EAST(u0) - .5 - (nx - i) * .01), u = Math.min(u0, TOP(x) - .4); U.p.push(x, C2.pit && u > 18 ? -PIT : under(x, u) - (on ? r() * r() * 1.7 - .3 : 0), -u); U.n.push(0, -1, 0); U.uv.push(x, u); }
  for (let j = 0; j < nu; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1; (i + j) & 1 ? U.i.push(a, c + 1, b, a, c, c + 1) : U.i.push(a, c, b, b, c, c + 1); } T.add(q ? faced(U) : facets(U, .7), 'earth', { tint: (x, y, z) => mul(SOIL(x, y, -z), .85) });
  const pipe = (pts, layer, tint, seg = 8) => T.add(tube(pts, [seg, Math.max(4, seg >> 1), 3][q], { cap: false }), layer, { tint });
  // A drain that lies half out of the clay all the way up, and at the top sticks out into the air, open like a cut throat.
  const drain = (at, R, from, to, out, tint) => {
    const us = [], n2 = [Math.round(6 + R * 4), 7, 4][q]; for (let u = from; u < to; u += q ? 19 : 8) us.push(u); us.push(to, to + out); const pts = us.map((u, i) => { const x = at(u); return [x, i > us.length - 3 ? under(at(to - 4), to - 4) + .1 : under(x, u) - .15 + noise(u / 6, R, 0, 62) * .5, -u, R]; });
    pipe(pts, 'brick', (x, y, z) => mul(tint, .7 + fbm(x, y, z * .3, 63, 2) * .7), n2); if (q === 2) return; const e = pts[pts.length - 1], k0 = pts.length - 2; T.add(tube([pts[k0], e].reverse().map(p => [p[0], p[1], p[2], R * .8]), n2, { cap: false }), 'brick', { tint: [.2, .16, .15] });
    const g = blank(), ring = (R2, k) => { const t = k / n2 * TAU; return [e[0] + Math.cos(t) * R2, e[1] + Math.sin(t) * R2, e[2]]; }; for (let k = 0; k < n2; k++) face(g, [ring(R, k + 1), ring(R, k), ring(R * .8, k), ring(R * .8, k + 1)]); T.add(g, 'brick', { tint: [.95, .7, .56] });
  };
  const main = u => -.8 + Math.sin(u / 17) * .9, west = u => -51 + Math.sin(u / 11) * .5, branch = (at, x1, u, R) => { if (q === 2) return; const x0 = at(u), l = Math.abs(x1 - x0), u1 = Math.max(8, u - l * .7), d = Math.sign(x1 - x0); pipe([[x0, under(x0, u) - .1, -u, R], [lerp(x0, x1, .5), under(lerp(x0, x1, .5), lerp(u, u1, .5)) - .2, -lerp(u, u1, .5), R], [x1, under(x1, u1) + .1, -u1, R], [x1 + d * .6, under(x1, u1) + 2, -u1 + .4, R]], r() < .5 ? 'brick' : 'iron', [.7, .5, .4], 6); };
  drain(main, 1.55, 14, 139, 6.5, [.78, .54, .44]); drain(west, .8, 14, 131, 3, [.7, .5, .42]); drain(LANE, .7, 14, 118, 3.5, [.72, .52, .42]);
  for (let u = 24, s = 1; u < 134; u += 5.6, s = -s) branch(main, s * 9.4, u, .26); for (let u = 22, s = 1; u < 128; u += 4.4, s = -s) branch(west, -51 + s * 6.6, u, .17); for (let u = 24, s = 1; u < 112; u += 6.2, s = -s) branch(LANE, LANE(u) + s * 4.6, u, .17);
  for (const [x, dy, R, from, to, layer, tint] of [[4.6, .1, .3, 22, 147, 'iron', [.5, .3, .2]], [-7, .2, .2, 30, 145, 'iron', [.2, .24, .22]], [-46.6, .1, .22, 26, 137, 'iron', [.42, .28, .2]], [26.5, -.1, .42, 18, 133, 'brick', [.42, .3, .24]], [-30, .2, .28, 52, 139, 'iron', [.3, .2, .14]], [68, .1, .2, 34, 108, 'iron', [.7, .52, .4]]]) { const l = []; for (let u = from; u < to - 6; u += q ? 21 : 10) { const X = x + noise(u / 9, x, 0, 61) * .9; l.push([X, under(X, u) - dy, -u, R]); } const e = l[l.length - 1]; l.push([e[0] + (r() - .5) * 1.4, e[1] + (r() - .7) * 1.8, -to, R]); if (q < 2 || R > .3) pipe(l, layer, tint, 6); }
  for (const [x, u, d, R] of [[WEST(48), 48, -1, .3], [WEST(86), 86, -1, .22], [WEST(61), 61, -1, .55], [EAST(44), 44, 1, .3], [EAST(93), 93, 1, .5], [EAST(70), 70, 1, .2]]) pipe([[x - d * 5, -1.8, -u, R], [x + d * .8, -1.7, -u, R], [x + d * (2.4 + r()), -1.9 - r() * .8, -u - r() * 1.4, R]], R > .45 ? 'brick' : 'iron', [.75, .55, .42], 8);
  // A cellar w across the street's way and l along it, hanging h under the clay's face. Its floor: there, or gone; then one
  // looks up into the room, and in some of them a light still burns.
  const cellar = (x, u, w, l, h, lit) => {
    const y = under(x, u) - h, top = q === 2 ? under(x, u) + 1 : -PIT + .2, high = Math.min(top - .25, y + 3), F = frame(x, u), t = mul(pick(C.brick), .62 + r() * .3), hole = lit || r() < .55, b = [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]], gone = r() < .3 ? Math.floor(r() * 4) : -1;
    for (const k of [0, 1, 2, 3]) { const L = (k & 1 ? l : w) / 2; T.quad(onSide(F, w, l, k, -L, k === gone ? L * (r() - .5) : L, y + (k === gone ? h * .4 : 0), top, 0), 'brick', t); } if (!hole || q === 2) { T.quad(b.map(p => F(p[0], y, p[1])), 'concrete', lit ? mul(WARM, .5) : grey(.3), lit ? .25 : 0); return; }
    const a = .3, c = [w - a * 2, l - a * 2], paper = pick([[.5, .5, .42], [.5, .38, .26], [.34, .42, .4], [.55, .5, .36]]); for (const k of [0, 1, 2, 3]) { const L = (k & 1 ? c[1] : c[0]) / 2, i = onSide(F, c[0], c[1], k, -L, L, y, high, 0), o = onSide(F, w, l, k, -(k & 1 ? l : w) / 2, (k & 1 ? l : w) / 2, y, y, 0); if (k !== gone) T.quad([i[1], i[0], i[3], i[2]], 'render', mul(paper, .9), 0, q ? 1 : 2, 1); T.quad([i[0], i[1], o[1], o[0]], 'brick', mul(t, 1.25)); }
    T.quad([[-c[0] / 2, -c[1] / 2], [c[0] / 2, -c[1] / 2], [c[0] / 2, c[1] / 2], [-c[0] / 2, c[1] / 2]]  .map(p => F(p[0], high - .02, p[1])), 'planks', [.4, .32, .25], 0, q ? 1 : 2, q ? 1 : 2);
    if (r() < .5) T.quad([[-c[0] / 2, c[1] * .1], [c[0] / 2, c[1] * .2], [c[0] / 2, c[1] / 2], [-c[0] / 2, c[1] / 2]].map(p => F(p[0], y + .12, p[1])), 'concrete', grey(.34));   // what is left of its floor
    if (lit) { const p = F(w * .15 * (r() - .5), high - .75, -l * .12); T.light(p[0], p[1], -p[2], r() < .86 ? WARM : COLD, 8, 11); if (q < 2) { const G = frame(p[0], -p[2]); block(T, G, .26, .24, .26, p[1], 'paint', [2, 1.3, .55], { glow: .85 }); T.quad([[-.13, .13], [-.13, -.13], [.13, -.13], [.13, .13]].map(([X, z]) => G(X, p[1], z)).reverse(), 'paint', [2, 1.3, .55], .85); } if (q === 0) for (let i = 0; i < 6; i++) block(T, F, 1, .06, .3, y + .3 + i * .42, 'planks', [.5, .4, .3], { x: w * .28, z: -l * .3 + i * .34 }); }
  };
  { let k = 0; for (const s of [-1, 1]) for (let u = 21; u < 131; u += 7.7) if (r() < .88) cellar(s * 14.2, u, 9.6, 7.3, .1 + r() * 1.3, k++ % 5 < 2); for (const x of [-61.4, -40.6]) for (let u = 20; u < 122; u += 5.3) if (inside(x, u, 4.4) && r() < .78) cellar(x, u, 7.3, 4.9, .1 + r() * 1.1, k++ % 3 === 1); for (const s of [-1, 1]) for (let u = 22; u < 110; u += 7.4) if (inside(LANE(u) + s * 8, u, 4) && r() < .7) cellar(LANE(u) + s * 7.6, u, 7.2, 5.4, .1 + r() * 1.2, k++ % 3 === 2); }
  // Footings where there is no cellar: the walls go on down into the clay. Stones.
  if (q < 2) for (const x of [-9.1, 9.1, -19.6, 19.6, -57.1, -65.4, -36.4, -45]) for (let u = 17; u < 128; u += 9) if (inside(x, u + 4, 2) && r() < .8) { const F = frame(x, u + 4), y = under(x, u + 4); block(T, F, .55, 2.4, 6 + r() * 3, y - .5 - r() * .5, 'brick', mul(pick(C.brick), .55)); T.quad(four(F, [[-.27, y - .55, -3.4], [.27, y - .55, -3.4], [.27, y - .55, 3.4], [-.27, y - .55, 3.4]]), 'brick', mul(C.brick[1], .5)); }
  if (q < 2) for (let i = 0; i < (q ? 30 : 90); i++) { const u = 14 + r() * 122, x = lerp(WEST(u) + 2, EAST(u) - 2, r()); if (u > TOP(x) - 2) continue; T.add(put(lump(r, .4 + r() * r() * 1.7, .8), { at: [x, under(x, u) - .2, -u] }), 'stone', { tint: mul([.24, .21, .18], .4 + r() * .8) }); }
  bake(T, { dark: .3, reach: 4 }); return bend(T.s, FIRST);
}
// Normals of a mesh that was only given corners: made from its faces.
function faced(m) { const n = new Float64Array(m.p.length); for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => m.i[t + k] * 3), e = [0, 1, 2].map(k => m.p[b + k] - m.p[a + k]), f = [0, 1, 2].map(k => m.p[c + k] - m.p[a + k]), x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) n[v + k] += x[k]; } for (let v = 0; v < n.length; v += 3) { const l = Math.hypot(n[v], n[v + 1], n[v + 2]) || 1; for (let k = 0; k < 3; k++) m.n[v + k] = n[v + k] / l; } return m; }
// The same as separate flat pieces: `hard` of each one's own slant, the rest of its neighbours'.
function facets(m, hard) {
  faced(m); const o = blank(); for (let t = 0; t < m.i.length; t += 3) { const v = [m.i[t], m.i[t + 1], m.i[t + 2]], P = v.map(i => m.p.slice(i * 3, i * 3 + 3)), e = [0, 1, 2].map(k => P[1][k] - P[0][k]), f = [0, 1, 2].map(k => P[2][k] - P[0][k]), c = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...c) || 1, b = o.p.length / 3; v.forEach((i, k) => { const n = [0, 1, 2].map(a => m.n[i * 3 + a] * (1 - hard) + c[a] / l * hard), L = Math.hypot(...n) || 1; o.p.push(...P[k]); o.n.push(...n.map(a => a / L)); o.uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); o.i.push(b + k); }); }
  return o;
}
// What hangs from it and lies under it, in the world's own up and down (the origin as the page's: z = FIRST.from is where it begins).
function ruin(q) {
  const s = new Shape(), r = rng(99), at = (x, h, u) => { const o = FIRST.at(u), c = Math.cos(o.turn), n = Math.sin(o.turn); return [x, o.y + h * c, o.z + h * n]; };
  const hang = (p, l, R, layer, tint, seg = 3) => { const pts = [], n = q ? 2 : 4, sx = (r() - .5) * 1.6, sz = (r() - .5) * 1.4; for (let i = 0; i <= n; i++) { const k = i / n; pts.push([p[0] + sx * k * k + (i && i < n ? (r() - .5) * .3 : 0), p[1] - l * k, p[2] + sz * k * k, R * (1 - .6 * k)]); } s.add(tube(pts, q ? 3 : seg, { cap: false }), layer, { tint }); return pts[n]; };
  // roots and cables from the torn edge and the underside
  for (let i = 0; i < [110, 36, 0][q]; i++) { const u = 34 + r() * 100, x = lerp(WEST(u) + 2, EAST(u) - 2, r()); if (u < TOP(x) - 1) hang(at(x, -THICK(x, u) + .3, u), 1.5 + r() * 7, .06 + r() * .12, 'bark', [.42, .35, .28]); }
  for (let i = 0; i < [16, 7, 0][q]; i++) { const x = lerp(WEST(120) + 6, EAST(110) - 6, r()); hang(at(x, -.7 - r(), TOP(x) + .4), 4 + r() * 11, .06, 'iron', grey(.1)); }
  // The earth thrown up where it was torn out: a bank along its whole back and round both ends, falling away north.
  const nx = [58, 24, 12][q], nz = [15, 8, 4][q], m = blank(), H = (x, z) => { const a = Math.abs(x) / 99, end = 1 - smooth(.86, 1, a), back = z < 0 ? smooth(-32, -3, z) : 1 - smooth(9 - 2 * a, 21, z) * .55; const e = Math.max(0, end * back); return e * (8.6 + 2.6 * noise(x / 15, z / 11, 0, 71)) * (z > 6 && a < .86 ? .5 : 1) + e * (noise(x / 4, z / 4, 0, 72) * 1.3 + noise(x / 1.6, z / 1.6, 0, 73) * .4) - .25; };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = lerp(-101, 101, i / nx), z = lerp(-34, 12, j / nz), k = q === 0 ? 2.6 : 0; m.p.push(x + (r() - .5) * k, H(x, z) + (q ? 0 : (r() - .5) * .7 * clamp(H(x, z) / 3)), z + (r() - .5) * k); m.n.push(0, 1, 0); m.uv.push(x, z); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1; m.i.push(a, c, c + 1, a, c + 1, b); }
  s.add(q ? faced(m) : facets(m, .75), 'earth', { tint: (x, y, z) => mul(mix([.42, .3, .2], [.25, .24, .23], clamp(noise(x / 6, z / 6, 0, 74) + .4)), .5 + .5 * clamp(y / 8) + .5 * noise(x / 2.3, z / 2.3, 1, 75)) });
  // Slabs of road and lumps of wall on it, and along the crease in front where the page is not a street.
  const lump2 = (x, y, z, w, h, d, layer, tint) => s.add(put(box(w, h, d), { at: [x, y, z], rot: [(r() - .5) * 1.1, r() * 6.3, (r() - .5) * 1.1] }), layer, { tint: mul(tint, .7 + r() * .6) });
  for (let i = 0; i < [90, 34, 0][q]; i++) { const x = (r() - .5) * 190, z = -27 + r() * 26, y = H(x, z) - .1, k = r(); if (k < .4) lump2(x, y, z, 1.2 + r() * 2.6, .28, 1 + r() * 2, 'concrete', [.16, .165, .18]); else if (k < .85) lump2(x, y, z, .6 + r() * 1.6, .5 + r() * .5, .5 + r(), 'brick', r.pick(C.brick)); else lump2(x, y, z, .16, .12, 2.4 + r() * 3, 'planks', [.5, .42, .34]); }
  for (const [x, z, w, d, a] of [[-31, -13, 8, 6, .5], [22, -17, 9.6, 5, -.4], [58, -11, 7, 5.6, .7], [-68, -19, 8, 5, .3], [4, -24, 6, 7, -.3]]) { const y = H(x, z); s.add(put(box(w, .35, d, q ? 0 : .05), { at: [x, y + .5, z], rot: [a, x, .3 - a * .5] }), 'concrete', { tint: [.11, .115, .125] }); s.add(put(box(w * .98, .5, d * .97), { at: [x, y + .1, z], rot: [a, x, .3 - a * .5] }), 'earth', { tint: [.5, .4, .3] }); }
  for (let i = 0; i < [70, 26, 0][q]; i++) { const e = r() < .5 ? -1 : 1, k = r(), x = e * (k < .7 ? 86 + r() * 8 : 14 + r() * 70), z = k < .7 ? 8 + r() * 22 : 35.6 + r() * 1.6, big = k < .7 ? 1 : .55; lump2(x, k < .7 ? .1 + r() * (30 - z) * .05 : 0, z, (.5 + r() * 1.6) * big, (.3 + r() * .5) * big, (.5 + r() * 1.2) * big, r() < .5 ? 'brick' : 'concrete', r() < .5 ? r.pick(C.brick) : [.2, .2, .21]); }
  return q === 2 ? s : s.shade({ rays: q ? 12 : 26, reach: 4, dark: .4, ground: false });
}
const page = make => [[0, 60, 1], [0, 0, 1.7], [1, 0, 1]].map(([q, near, coarse]) => { const T = new Sheet(q, 77, { top: 146, near, coarse }); T.ends = TOP; make(T); bake(T, {}); T.level = q; return T; });
for (const n of Object.keys(PAGE)) parts['fold_first_' + n] = () => page(PAGE[n]).map((T, i) => (i || remember('fold_first_' + n, T, FIRST), bend(T.s, FIRST)));
parts.fold_first_under = () => [0, 1, 2].map(q => torn(q).join(ruin(q)));

/* ---------------------------------------------------------------- at its foot, and somebody on it */
// A man with an umbrella up. fold.js stands him on the wall, by its own up and down, under a lamp: he looks at whoever comes.
parts.fold_watcher = () => [0, 1, 2].map(q => {
  const s = new Shape(), n = [9, 6, 4][q], coat = [.16, .15, .17], T = (pts, layer, tint, k = n) => s.add(tube(pts, k, {}), layer, { tint });
  if (q < 2) for (const e of [-1, 1]) { T([[e * .1, 0, .02, .07], [e * .11, .5, 0, .075], [e * .1, .8, 0, .09]], 'cloth', [.12, .12, .13], q ? 4 : 6); s.add(put(box(.1, .09, .27), { at: [e * .11, 0, .06] }), 'iron', { tint: grey(.08) }); }
  T([[0, q < 2 ? .42 : 0, .01, .25], [0, .7, 0, .22], [0, 1, 0, .19], [0, 1.3, 0, .23], [0, 1.46, 0, .16], [0, 1.53, .01, .07]], 'cloth', coat); T([[0, 1.5, .015, .055], [0, 1.58, .03, .09], [0, 1.68, .035, .105], [0, 1.77, .03, .085], [0, 1.82, .03, .03]], 'paper', [.5, .38, .32]);
  if (q < 2) { T([[0, 1.73, .03, .19], [0, 1.745, .03, .19], [0, 1.75, .03, .115], [0, 1.86, .03, .105], [0, 1.9, .03, .05]], 'cloth', grey(.09)); T([[-.24, 1.4, 0, .07], [-.29, 1.12, .04, .06], [-.27, .84, .1, .045]], 'cloth', coat, 5); T([[.23, 1.4, 0, .07], [.34, 1.16, .12, .06], [.27, 1.36, .27, .045]], 'cloth', coat, 5); T([[.27, 1.2, .27, .012], [.25, 2.36, .2, .01]], 'iron', grey(.1), 3); }
  const g = blank(), k = q === 2 ? 5 : 8, c = [.25, 2.32, .2], R = (i, r2, y) => { const t = i / k * TAU + .2; return [c[0] + Math.cos(t) * r2, y, c[2] + Math.sin(t) * r2]; };
  for (let i = 0; i < k; i++) { const m0 = R(i, .34, 2.23), m1 = R(i + 1, .34, 2.23), e0 = R(i, .62, 2), e1 = R(i + 1, .62, 2); face(g, [m1, m0, c]); face(g, [e1, e0, m0, m1]); face(g, [m0, m1, [c[0], 2.26, c[2]]]); face(g, [m1, m0, e0, e1].map(p => [p[0], p[1] - .015, p[2]]).reverse()); } s.add(g, 'cloth', { tint: [.11, .11, .13] });
  return s;
});
// Sheets knotted into a rope, thirty metres of them, that somebody let down from a lamp up there. The origin is its lower end.
parts.fold_rope = () => [0, 1, 2].map(q => {
  const s = new Shape(), r = rng(31), L = 31, n = [34, 12, 3][q], pts = [], sag = y => [.5 * Math.sin(y / 7) * Math.min(1, y / 8) * (1 - y / L), .3 * Math.sin(y / 5 + 1) * (1 - y / L)]; for (let i = 0; i <= n; i++) { const y = i / n * L, [x, z] = sag(y); pts.push([x, y, z, q ? .09 : i % 3 === 0 ? .13 : .055 + r() * .05]); }
  s.add(tube(pts, [5, 3, 3][q], {}), 'cloth', { tint: (x, y) => mul([[.62, .6, .54], [.52, .42, .4], [.4, .46, .54], [.6, .54, .42]][Math.floor(y / 2.74) & 3], .75) }); if (q === 0) for (let i = 3; i < n; i += 3) { const p = pts[i]; for (const e of [0, 2.4]) s.add(put(box(.05, .26, .14), { at: [p[0] + Math.cos(i + e) * .13, p[1] - .16, p[2] + Math.sin(i + e) * .13], rot: [.5 * Math.sin(i + e), i, -.5 * Math.cos(i + e)] }), 'cloth', { tint: [.5, .48, .42] }); } return s;
});
// Three ladders lashed end to end and laid against the first of the curve: fifteen metres, and then nothing to hold on to.
parts.fold_ladders = () => [0, 1, 2].map(q => {
  const s = new Shape(); for (let k = 0; k < 3; k++) { const y0 = k * 4.9, y1 = y0 + 5.6, w = .25 - k * .025, z = -k * .07, wood = [[.62, .5, .36], [.5, .42, .34], [.6, .58, .54]][k]; for (const e of [-1, 1]) s.add(put(box(.05, y1 - y0, .08), { at: [e * w, y0, z] }), 'planks', { tint: wood }); if (q < 2) for (let y = y0 + .3; y < y1; y += q ? .62 : .31) s.add(put(box(w * 2, .035, .035), { at: [0, y, z] }), 'planks', { tint: wood }); if (k && q === 0) for (const e of [-1, 1]) for (const y of [y0 + .12, y0 + .5]) s.add(put(box(.1, .07, .17), { at: [e * w, y, z + .03] }), 'cloth', { tint: [.7, .62, .44] }); } return s;
});

/* ---------------------------------------------------------------- where its lamps are */
// The soft light round each lamp is drawn by fold.js from a list in public/town/parts-fold.js, which is written here:
// '<part>': [x, y, z (decimetres), colour (0 sodium, 1 cold, 2 warm), how big, ...]. Only parts built in this run are written anew.
var LAMPS;
function remember(name, T, profile, { lift = () => 0, round = 0 } = {}) {
  const s = new Shape(); s.groups.set('x', { p: T.bulbs.flatMap(b => [b[0], b[1], -b[2]]), n: T.bulbs.flatMap(() => [0, 1, 0]) }); bend(s, profile, { lift, round }); const p = s.groups.get('x').p;
  (LAMPS ||= {})[name] = T.bulbs.flatMap((b, i) => [...p.slice(i * 3, i * 3 + 3).map(v => Math.round(v * 10)), b[3] === SODIUM ? 0 : b[3] === COLD ? 1 : 2, Math.round(b[4])]);
}
// The kit keeps tints as whole numbers, 21 to 1, glow 42 to 1 (pack.mjs GRAIN): a dark tint rounded channel by channel changes its
// hue. So the numbers are chosen here: of those near by, the ones that together give back the light wanted in the hue wanted;
// what glows may glow a little more or less for it.
function snap(s) {
  const near = v => { const k = Math.floor(v * 21); return [k, k + 1]; }, log = (n, t) => Math.log((n + .12) / (t + .12));
  for (const g of s.groups.values()) for (let c = 0; c < g.c.length; c += 4) {
    const t = [g.c[c], g.c[c + 1], g.c[c + 2]], a = g.c[c + 3]; if (Math.min(...t) > .7 || a > .3) continue;
    const k0 = Math.round(a * 42), room = k0 > 2 ? Math.ceil(k0 * .25) : 0; let best = 1e9, pick = null;
    for (let k = k0 - room; k <= k0 + room; k++) {
      const f = (5.8 * a + DAY) / (5.8 * k / 42 + DAY), w = t.map(v => v * f), [A, B, C2] = w.map(near);
      for (const r of A) for (const n of B) for (const b of C2) { const e = [log(r, w[0] * 21), log(n, w[1] * 21), log(b, w[2] * 21)], m = (e[0] + e[1] + e[2]) / 3, bad = m * m + 3 * e.reduce((q, v) => q + (v - m) ** 2, 0) + (room ? .02 * ((k - k0) / room) ** 2 : 0); if (bad < best) { best = bad; pick = [r / 21, n / 21, b / 21, k / 42]; } }
    }
    for (let j = 0; j < 4; j++) g.c[c + j] = pick[j];
  }
  return s;
}
for (const n of Object.keys(parts)) { const make = parts[n]; parts[n] = () => make().map(snap); }
await build(parts);
if (LAMPS) {
  const fs = await import('node:fs'), file = new URL('../../../public/town/parts-fold.js', import.meta.url), text = fs.readFileSync(file, 'utf8'), old = JSON.parse(/const LAMPS = (\{.*\});/.exec(text)[1]);
  fs.writeFileSync(file, text.replace(/const LAMPS = \{.*\};/, 'const LAMPS = ' + JSON.stringify({ ...old, ...LAMPS }) + ';'));
}
