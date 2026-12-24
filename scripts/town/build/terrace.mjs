// The Folded Town's terraces: the houses. Plans: public/town/parts-terrace.js. Tools: ../house.mjs. What stands behind,
// before and between them: terrace-yards.mjs.
//   PLAIN_REALM=town node scripts/town/build/terrace.mjs [terr_a 'terr_x*' ...]
import { Shape, box, put, face, extrude, tube, cylinder, lathe, normals, split, build, rng, fbm, smooth, lerp, clamp } from '../../plain/kit.mjs';
import { Town, shell, rooms, lit, done, skin, reveal, onWall, weathered, aged, slat, pane, turned, rail, chimney, downpipe, aerial, band, bay, bayInside, doorstep, hoodOver, leafShape, plank } from '../house.mjs';
import * as St from '../stuff.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), P = Town(); require('../../../public/town/parts-terrace.js');
const H = id => P.HOUSES.get(id), times = (a, k) => a.map(v => v * k), blank = () => ({ p: [], n: [], uv: [], i: [] }), PI = Math.PI;

/* ---------------------------------------------------------------- colours */
const BRICK = { red: [.86, .58, .48], plum: [.62, .44, .42], stock: [1.0, .9, .58], black: [.5, .45, .42], cream: [1.12, 1.06, .86], ash: [.72, .7, .64] };
const wallOf = (t, layer = 'brick') => ({ layer, tint: t }), stone = t => ({ layer: 'stone', tint: t }), gloss = t => ({ layer: 'paint', tint: t });
const PAINT = { green: [.10, .17, .12], oxblood: [.27, .06, .05], blue: [.09, .14, .22], cream: [.62, .56, .42], black: [.055, .055, .06], white: [.72, .7, .62], brown: [.2, .12, .08] };
// Rooms: what the paper was when it was hung.
const PAPER = { mustard: [.80, .62, .32], sage: [.50, .58, .44], rose: [.74, .46, .40], blue: [.42, .52, .60], tan: [.62, .47, .34], cream: [.82, .74, .58], green: [.34, .46, .36], plum: [.46, .32, .36] };
const paper = (t, seed = 1, damp = .5) => ({ layer: 'paper', tint: PAPER[t], seed, damp }), wash = (t, damp = .7) => ({ layer: 'paint', tint: t, damp });
const front = (t, seed, floor = [.5, .37, .26]) => ({ lining: paper(t, seed), floor: { layer: 'planks', tint: floor } });
const hall = (t, low, seed) => ({ lining: paper(t, seed, .7), dado: { h: 1.02, layer: 'paint', tint: low }, floor: { layer: 'lino', tint: [.42, .30, .22] } });
const kitchen = (t, low, floor) => ({ lining: wash(t), dado: { h: 1.22, layer: 'paint', tint: low }, floor: { layer: 'lino', tint: floor } });
const wear = (l, a, b) => Object.fromEntries([...Object.entries(a), ...Object.entries(b).map(([k, v]) => [k + '2', v])]);
const HOMES = {
  one: { hall: hall('tan', [.22, .15, .10], 3), front: front('mustard', 5), kitchen: kitchen([.62, .64, .50], [.30, .40, .30], [.50, .46, .36]) },
  two: { hall: hall('cream', [.16, .24, .18], 9), front: front('rose', 11, [.42, .32, .25]), kitchen: kitchen([.70, .62, .42], [.52, .40, .22], [.40, .28, .22]) },
  three: { hall: hall('sage', [.20, .13, .12], 15), front: front('blue', 19), kitchen: kitchen([.58, .62, .64], [.28, .34, .42], [.46, .48, .46]) },
  four: { hall: hall('mustard', [.12, .16, .22], 23), front: front('green', 27, [.38, .30, .24]), kitchen: kitchen([.72, .68, .56], [.42, .16, .12], [.34, .30, .27]) },
  five: { hall: hall('plum', [.20, .20, .18], 31), front: front('tan', 35), kitchen: kitchen([.50, .56, .46], [.22, .30, .24], [.44, .30, .24]) }
};

/* ---------------------------------------------------------------- what every house of a row has */
const SASH = { sash: true, sill: stone([.60, .57, .52]), trim: gloss([.60, .57, .50]), core: [.17, .14, .11] };
const stackAt = (x, o = {}) => ({ x, z: 0, w: .62, d: 1.5, h: 1.25, pots: 4, sunk: 0, ...o });
// Pipes at the party lines, steps, numbers, a boot scraper; pipe: where along the front.
function trimmings(list, plan, o = {}) {
  list.forEach((s, q) => {
    const top = (plan.storeys || 2) * 2.6, z = 4.4;
    for (const x of o.pipes || []) { downpipe(s, { x, z, y1: top - .3, eave: .33, tint: o.pipe || [.30, .32, .31] }, q); }
    for (const x of o.backpipes || []) { downpipe(s, { x, z: -z, nz: -1, y1: top - .3, eave: .33, tint: [.36, .36, .34] }, q); if (!q) s.add(tube([[x, 3.3, -z - .06, .03], [x + .62, 3.42, -z - .06, .03], [x + .62, 3.42, -z + .1, .03]], 5), 'iron', { tint: [.36, .36, .34] }); }
    for (const x of o.steps || []) doorstep(s, { x, z: z + .16, tint: o.step || [.70, .66, .56] }, q);
    for (const [x, c] of o.vents || []) if (!q) for (let i = 0; i < 3; i++) s.add(slat(.22, .035, .015), 'brick', { at: [x, c + i * .05, z + .006], tint: [.2, .16, .14] });
    for (const a of o.aerials || []) aerial(s, a, q);
    for (const b of o.bands || []) band(s, plan, 0, b, q);
    for (const h of o.hoods || []) hoodOver(s, { z, ...h }, q);
    if (o.more) o.more(s, q);
  });
  return list;
}
// Ivy, tufts in the gutter and slipped slates: the small ruin of a roof nobody climbs any more.
function slipped(s, q, seed, { w = 13, n = 9, top = 5.2, pitch = .75 } = {}) {
  if (q) return; const r = rng(seed), P0 = Math.atan(pitch);
  for (let i = 0; i < n; i++) { const x = (r() - .5) * (w - 1), k = .15 + r() * .7, g = r() < .6 ? 1 : -1, z = g * 4.4 * (1 - k), y = top + 4.4 * k * pitch; s.add(slat(.34, .5, .012), 'slate', { at: [x, y - .16, z + g * .11], rot: [-g * (PI / 2 - P0) + .05, 0, (r() - .5) * .5], tint: r() < .5 ? [.2, .2, .21] : [.75, .76, .8] }); }
}

/* ---------------------------------------------------------------- A: the flat-fronted pair */
const A = {
  terr_a: { wall: wallOf(BRICK.red), lintel: { layer: 'brick', tint: [.92, .56, .42], kind: 'bricks' }, seed: 1 },
  terr_a2: { wall: wallOf(BRICK.stock), lintel: { layer: 'brick', tint: [.74, .42, .34], kind: 'bricks' }, trim: gloss([.34, .30, .24]), seed: 7 },
  terr_a3: { wall: wallOf([.80, .76, .62], 'render'), lintel: null, trim: gloss([.18, .24, .20]), sill: gloss([.14, .18, .15]), foot: { layer: 'paint', tint: [.10, .12, .11], h: .62 }, seed: 12 }
};
function shellA(id) {
  const plan = H(id), look = { ...SASH, ...A[id], door: gloss(PAINT.brown), roof: { gable: 0, sag: .07, coping: [-6.38], tint: id === 'terr_a2' ? [.56, .54, .56] : [.60, .63, .70] }, chimneys: [stackAt(-6.16, { w: .56, pots: 3 }), stackAt(6.16, { w: .56, pots: 3, h: 1.05 })] };
  const l = trimmings(shell(plan, look), plan, {
    pipes: [0.02], backpipes: [-2.7, 2.7], steps: [-1.5, 1.5], vents: [[-3.2, .5], [3.25, .5]], aerials: id === 'terr_a' ? [{ x: 6.1, y: 9.5, z: .5, yaw: 2.4 }] : id === 'terr_a2' ? [{ x: -6.1, y: 9.7, z: -.4, yaw: .7, h: 2.1 }] : [],
    bands: id === 'terr_a' ? [{ y: 2.78, h: .15, out: .035, layer: 'brick', tint: [.90, .52, .40], stand: true }] : id === 'terr_a2' ? [{ y: 2.8, h: .07, out: .03, layer: 'brick', tint: [.6, .36, .3] }, { y: 4.93, h: .16, out: .06, layer: 'brick', tint: [.6, .36, .3], stand: true }] : [{ y: 2.76, h: .1, out: .04, layer: 'paint', tint: [.14, .18, .15] }],
    more: (s, q) => { slipped(s, q, look.seed * 5); if (id === 'terr_a3') patches(s, plan, q); }
  });
  return done(l);
}
// Render that has come away from the brick under it.
function patches(s, plan, q) {
  if (q === 2) return; const r = rng(77); for (const [u, y, w, h] of [[-3.05, .75, .5, .7], [3.0, 2.75, .8, .42], [-5.9, 4.3, .5, .75], [5.75, .7, .4, .55], [0.35, 4.55, .55, .5]]) { const n = 9, pts = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, k = .72 + r() * .4; pts.push([u + Math.cos(a) * w * .5 * k, y + Math.sin(a) * h * .5 * k, 4.406 + q * .012]); } s.add(face(blank(), pts), 'brick', { tint: [.62, .42, .36] }); }
}

/* ---------------------------------------------------------------- B: the pair with bays */
const Bs = {
  terr_b: { wall: wallOf(BRICK.plum), lintel: { ...stone([.66, .62, .54]), kind: 'wedge' }, seed: 3 },
  terr_b2: { wall: wallOf([.66, .62, .52], 'render'), lintel: null, trim: gloss([.50, .47, .38]), seed: 8 },
  terr_b3: { wall: wallOf(BRICK.red), lintel: { ...stone([.72, .70, .62]), kind: 'stone', h: .24 }, trim: gloss([.70, .68, .60]), seed: 14 }
};
function shellB(id) {
  const plan = H(id), look = { ...SASH, ...Bs[id], door: gloss(PAINT.brown), roof: { gable: 0, sag: .06, coping: [-6.38], tint: [.58, .60, .66] }, chimneys: [stackAt(-6.16, { w: .56, pots: 4 }), stackAt(6.16, { w: .56, pots: 4 })] };
  const bare = { ...plan, out: plan.out.map((w, i) => i ? w : [...w.slice(0, 5), w[5].map(o => o[4] === 'open' ? [...o, { bare: true }] : o)]) };
  const l = trimmings(shell(bare, look), plan, { pipes: [0.02], backpipes: [-2.7, 2.7], steps: [-1.5, 1.5], aerials: id === 'terr_b2' ? [{ x: 6.1, y: 9.7, z: .4, yaw: 3.5 }] : [], hoods: [-1.5, 1.5].map(x => ({ x, y: 2.52, w: 1.36, out: .5, tint: look.lintel ? look.lintel.tint : [.5, .48, .4], pitched: id === 'terr_b3' })), bands: id === 'terr_b2' ? [] : [{ y: 4.9, h: .18, out: .06, layer: 'brick', tint: times(look.wall.tint, .8), stand: true }], more: (s, q) => slipped(s, q, look.seed * 7) });
  l.forEach((s, q) => { for (const b of plan.bays) bay(s, plan, 0, look, b, q); });
  return done(l);
}

/* ---------------------------------------------------------------- C: three storeys, and what looks up through the gratings */
const Cs = { terr_c: { wall: wallOf(BRICK.black), lintel: { ...stone([.60, .56, .50]), kind: 'wedge', h: .24 }, seed: 5 }, terr_c2: { wall: wallOf(BRICK.stock), lintel: { ...stone([.70, .66, .56]), kind: 'stone', h: .22 }, trim: gloss([.66, .64, .56]), seed: 21 } };
function shellC(id) {
  const plan = H(id), look = { ...SASH, ...Cs[id], door: gloss(PAINT.black), roof: { gable: 0, sag: .05, pitch: .62, coping: [-6.38], tint: [.5, .52, .58] }, chimneys: [stackAt(-6.16, { w: .56, pots: 5, d: 1.9, h: 1.4 }), stackAt(6.16, { w: .56, pots: 5, d: 1.9, h: 1.4 })] }, S = look.lintel.tint;
  const l = trimmings(shell(plan, look), plan, {
    pipes: [0.02], backpipes: [-2.7, 2.7], steps: [-1.5, 1.5], pipe: [.22, .23, .23], aerials: [{ x: -6.1, y: 12, z: -.5, yaw: 1.1, h: 1.9 }], hoods: [-1.5, 1.5].map(x => ({ x, y: 2.56, w: 1.62, out: .62, tint: S })),
    bands: [{ y: 2.72, h: .2, out: .07, tint: S }, { y: 5.4, h: .14, out: .05, tint: S }, { y: 7.24, h: .12, out: .06, tint: S }, { y: 7.46, h: .14, out: .15, tint: times(S, .9) }],
    more: (s, q) => {
      slipped(s, q, look.seed * 3, { top: 7.8, pitch: .62 });
      if (!q) for (let i = 0; i < 17; i++) s.add(slat(.2, .12, .1), 'stone', { at: [-6.2 + i * .775, 7.36, 4.46], tint: times(S, .8) });
      for (const x of [-4.55, 4.55]) {
        if (q === 2) continue; const D = [.05, .05, .055];
        s.add(pane(1.15, .36), 'glass', { at: [x, .07, 4.425], tint: [.5, .55, .6] }); s.add(slat(1.4, .1, .07), 'stone', { at: [x, .43, 4.42], tint: S });
        // the light well: a stone lip in the pavement, dark under the bars
        s.add(put(pane(1.34, .56), { rot: [-PI / 2, 0, 0] }), 'paint', { at: [x, .035, 5.0], tint: D }); for (const [w, d, dx, dz] of [[1.56, .1, 0, .3], [.1, .5, -.73, 0], [.1, .5, .73, 0]]) s.add(q ? slat(w, .07, d) : box(w, .07, d, .012), 'stone', { at: [x + dx, 0, 4.72 + dz], tint: times(S, .8) });
        if (!q) for (let i = 0; i < 9; i++) s.add(slat(.025, .02, .5), 'iron', { at: [x - .6 + i * .15, .045, 4.72], tint: [.34, .33, .32] });
      }
      for (const x of [-1.5, 1.5]) for (const e of [-1, 1]) { if (q === 2) continue; s.add(q ? slat(.2, 2.52, .12) : box(.2, 2.52, .14, .012), 'stone', { at: [x + e * .66, 0, 4.45], tint: S }); if (!q) { s.add(slat(.27, .1, .2), 'stone', { at: [x + e * .66, 2.42, 4.46], tint: S }); s.add(slat(.27, .16, .2), 'stone', { at: [x + e * .66, 0, 4.46], tint: times(S, .85) }); } }
    }
  });
  return done(l);
}

/* ---------------------------------------------------------------- E: the end of a row, and what is painted on it */
// Eighty years of rain over sign-painter's lead paint: it holds in patches, and in streaks. (Shapes only. No word can be read.)
const holds = (seed, brick) => (c, keep = .6) => (x, y, z) => { const n = fbm(z * .9, y * .7, 3, seed, 3), st = fbm(z * 3.2, y * .22, 7, seed + 5, 2), k = clamp(keep + n * .55 + st * .3 - .25 * smooth(4.6, 7, y) + .12 * smooth(1.6, 3, y), .04, .92); return [lerp(brick[0] * .8, c[0], k), lerp(brick[1] * .8, c[1], k), lerp(brick[2] * .8, c[2], k)]; };
function advert(s, q, side, brick, kind) {
  const X = side * (3.25 + .014 + q * .012), on = holds(kind === 'eye' ? 5 : 17, brick), cut = q ? 9 : .8;
  // a shape drawn as one sees it from the street, z to the left or the right as the wall has it
  const add = (pts, c, keep, lift = 0) => { let l = pts.map(([u, y]) => [X + side * lift, y, -side * u]); const m = blank(); face(m, l); if (m.n[0] * side < 0) { m.p.length = m.n.length = m.uv.length = m.i.length = 0; face(m, l.slice().reverse()); } s.add(split(m, cut), 'brick', { tint: q === 2 ? times(on(c, keep)(X, 4, 0), 1) : on(c, keep) }); };
  const quad = (u0, y0, u1, y1, c, keep, lift) => add([[u0, y0], [u1, y0], [u1, y1], [u0, y1]], c, keep, lift), round = (u, y, a, b, n, c, keep, lift, from = 0) => add(Array.from({ length: n }, (_, i) => { const t = i / n * PI * 2 + from; return [u + Math.cos(t) * a, y + Math.sin(t) * b]; }), c, keep, lift);
  const cream = [1.25, 1.12, .82], blue = [.16, .26, .42], red = [.62, .13, .09], ochre = [.95, .62, .20], dark = [.12, .12, .13];
  if (kind === 'eye') {                                          // an optician's: it has looked down this lane since 1910
    quad(-3.0, 2.15, 3.0, 5.75, blue, .66); for (const [a, b, c, d] of [[-3.0, 2.15, 3.0, 2.3], [-3.0, 5.6, 3.0, 5.75], [-3.0, 2.3, -2.85, 5.6], [2.85, 2.3, 3.0, 5.6]]) quad(a, b, c, d, cream, .7, .004);
    const lid = (k, h, n = 14) => { const p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([(-1 + 2 * t) * 2.35 * k, 4.1 + Math.sin(PI * t) ** .8 * h]); } return p; };
    const lens = (k, up, down) => [...lid(k, up).reverse(), ...lid(k, -down).slice(1, -1)]; const fan = lens(1, 1.05, .92); add(fan, cream, .82, .004); round(0, 4.12, .92, .92, q ? 10 : 18, [.38, .52, .46], .8, .008); round(0, 4.12, .46, .46, q ? 8 : 14, dark, .95, .012); round(-.26, 4.42, .15, .15, 6, cream, .9, .016);
    if (q < 2) for (let i = 0; i < 9; i++) { const t = .1 + i * .1, u = (-1 + 2 * t) * 2.35, y = 4.1 + Math.sin(PI * t) ** .8 * 1.05, w = .05; add([[u - w, y + .05], [u + w, y + .05], [u + (u * .16) + w * .3, y + .42], [u + (u * .16) - w * .3, y + .42]], dark, .75, .006); }
    if (q < 2) for (let i = 0; i < 9; i++) { const w = [.34, .5, .22, .42, .3, .5, .26, .4, .34][i], u = -2.45 + i * .56; quad(u, 2.5, u + w * .8, 2.86, cream, .42, .004); }
  } else {                                                       // some tonic: a bottle in front of a rising sun
    quad(-2.8, 1.75, 2.8, 5.95, cream, .7); quad(-2.8, 1.75, 2.8, 2.55, red, .74, .004); quad(-2.65, 5.68, 2.65, 5.82, red, .6, .004);
    round(-.75, 3.5, 1.62, 1.62, q ? 12 : 22, ochre, .68, .004); if (q < 2) for (let i = 0; i < 8; i++) { const a = .15 + i * .41, w = .075, c = Math.cos, n = Math.sin; add([[-.75 + c(a - w) * 1.72, 3.5 + n(a - w) * 1.72], [-.75 + c(a + w) * 1.72, 3.5 + n(a + w) * 1.72], [-.75 + c(a) * 2.2, 3.5 + n(a) * 2.2]], ochre, .5, .004); }
    add([[-1.25, 2.6], [-.25, 2.6], [-.25, 4.1], [-.5, 4.55], [-.5, 5.2], [-1.0, 5.2], [-1.0, 4.55], [-1.25, 4.1]], [.10, .22, .15], .82, .008); quad(-1.18, 3.0, -.32, 3.75, cream, .8, .012); quad(-1.06, 5.2, -.44, 5.4, red, .7, .008);
    if (q < 2) { for (let j = 0; j < 3; j++) for (let i = 0, u = .75; i < 4; i++) { const w = [[.5, .3, .42, .3], [.3, .52, .24, .4], [.44, .36, .5, 0]][j][i]; if (w) quad(u, 4.75 - j * .72, u + w, 5.2 - j * .72, blue, .5, .004); u += w + .1; } for (let i = 0, u = -2.4; i < 9; i++) { const w = [.42, .3, .5, .28, .44, .5, .3, .4, .36][i]; quad(u, 1.95, u + w, 2.36, cream, .5, .008); u += w + .14; } }
  }
}
const Es = { terr_e: { wall: wallOf(BRICK.red), lintel: { layer: 'brick', tint: [.9, .54, .42], kind: 'bricks' }, seed: 31 }, terr_e2: { wall: wallOf(BRICK.stock), lintel: { layer: 'brick', tint: [.72, .42, .34], kind: 'bricks' }, trim: gloss([.36, .33, .27]), seed: 37 }, terr_e3: { wall: wallOf(BRICK.plum), lintel: { ...stone([.6, .57, .5]), kind: 'stone' }, seed: 44 } };
function shellE(id) {
  const plan = H(id), look = { ...SASH, ...Es[id], door: gloss(PAINT.brown), roof: { gable: .02, sag: .03, coping: [-3.14, 3.14], tint: [.58, .60, .66] }, chimneys: [stackAt(2.92, { w: .56, pots: 3 })] };
  const l = trimmings(shell(plan, look), plan, { pipes: [-.62], backpipes: [-.4], steps: [1.5 - 3.25], vents: [[0, .5]], more: (s, q) => { slipped(s, q, look.seed, { w: 6.5, n: 5 }); if (id === 'terr_e3') return; advert(s, q, 1, look.wall.tint, id === 'terr_e' ? 'eye' : 'tonic'); advert(s, q, -1, look.wall.tint, id === 'terr_e' ? 'tonic' : 'eye'); } });
  return done(l);
}

/* ---------------------------------------------------------------- the corner shop */
const CUT = 2.9, DIAG = 1.9 * Math.SQRT2, onCut = { at: [3.744, 0, 3.744], rot: [0, PI / 4, 0] };       // the wall across the corner, from its own middle
const Ss = { terr_shop: { wall: wallOf(BRICK.red), front: PAINT.green, seed: 41 }, terr_shop2: { wall: wallOf([.70, .67, .56], 'render'), front: PAINT.oxblood, seed: 47 } };
function shellShop(id) {
  const shut = id === 'terr_shop2', base = H('terr_shop'), wide = o => o[1] > 2 ? [o[0], o[1], o[2], o[3], shut ? 'boards' : 'open', { bars: 3, sash: false }] : o, plan = { ...base, out: base.out.map(w => [...w.slice(0, 5), w[5].map(wide)]) };
  const L = Ss[id], look = { ...SASH, ...L, lintel: null, door: gloss(L.front), trim: gloss([.58, .55, .48]), roof: { kind: 'hip', pitch: .62, over: .28, tint: [.56, .58, .64] }, chimneys: [{ x: -4.3, z: -1, w: .6, d: 1.4, h: .2, pots: 3 }, { x: 1, z: -4.3, w: 1.4, d: .6, h: .2, pots: 3 }] };
  const list = shell(plan, look);
  list.forEach((s, q) => {
    const W = look.wall, paint = q === 2 ? times(W.tint, .82) : weathered(W.tint, { h: 5.2, seed: look.seed + 3 }), F = look.front, y0 = 2.62, cell = q ? 9 : 1.1;
    for (const ax of ['x', 'z']) s.add(skin(ax, 4.65, CUT, 4.8, y0, 5.2, 1, .15, [], cell), W.layer, { tint: paint });
    const tri = blank(); face(tri, [[CUT, y0, 4.8], [4.8, y0, CUT], [4.8, y0, 4.8]]); if (tri.n[1] > 0) { const m = blank(); face(m, [[4.8, y0, 4.8], [4.8, y0, CUT], [CUT, y0, 4.8]]); s.add(m, 'paint', { tint: times(F, 1.4) }); } else s.add(tri, 'paint', { tint: times(F, 1.4) });
    const D = new Shape(), door = [0, 1.06, 0, 2.2, 'door'];
    D.add(skin('x', 0, -DIAG / 2, DIAG / 2, 0, y0, 1, .15, [door], cell), 'paint', { tint: q ? F : aged(F, 9, 3, .1) }); if (q < 2) { D.add(skin('x', 0, -DIAG / 2, DIAG / 2, 0, y0, -1, 0, [door], 99), 'render', { tint: look.core }); D.add(reveal('x', 0, door, -.15, .15), 'paint', { tint: times(F, .8) }); } else D.add(pane(1.1, 2.2), 'paint', { at: [0, 0, .1], tint: [.03, .03, .03] });
    if (!q) { for (const e of [-1, 1]) { D.add(box(.16, 2.3, .1, .012), 'paint', { at: [e * .66, 0, .19], tint: times(F, 1.25) }); D.add(slat(.24, .1, .16), 'paint', { at: [e * .66, 2.3, .2], tint: times(F, 1.3) }); } D.add(slat(.9, .2, .02), 'glass', { at: [0, 2.26, .155], tint: [.8, .9, 1] }); }
    s.join(D, onCut);
    // the iron column that carries the upstairs corner; the step of small tiles under it
    if (q < 2) { s.add(lathe([[.13, 0], [.13, .16], [.09, .22], [.075, .5], [.065, 2.2], [.09, 2.28], [.075, 2.34], [.13, 2.5], [.15, 2.62]], q ? 5 : 10), 'iron', { at: [4.6, 0, 4.6], tint: [.24, .27, .26] }); const st = blank(); face(st, [[CUT + .1, .05, 4.82], [4.82, .05, 4.82], [4.82, .05, CUT + .1]]); s.add(st, 'lino', { tint: [.5, .46, .40] }); }
    // shopfronts: stall riser, pilasters, the long blank board over them where a name was painted out
    for (const [axis, i, mid, w] of [['x', 0, .55, 3.3], ['z', 1, .95, 2.5]]) {
      const on = (u, y, o) => onWall(axis, 4.65, u, y, 1, .15 + o), a = mid - w / 2 - .22, b = CUT - .02, L2 = b - a, c = (a + b) / 2; if (q === 2) { s.add(slat(L2, .5, .1), 'paint', { ...on(c, 2.36, .02), tint: times(F, .9) }); continue; }
      s.add(slat(L2, .44, .09), 'paint', { ...on(c, 2.36, .04), tint: F }); s.add(slat(L2 + .1, .07, .2), 'paint', { ...on(c, 2.8, .09), tint: times(F, 1.3) }); s.add(slat(L2, .5, .05), 'paint', { ...on(c, .08, .025), tint: times(F, .85) }); s.add(slat(w + .1, .05, .13), 'paint', { ...on(mid, .59, .06), tint: times(F, 1.3) });
      for (const u of [a + .07, mid + w / 2 + .1]) { s.add(slat(.15, 2.3, .1), 'paint', { ...on(u, .06, .05), tint: times(F, 1.15) }); if (!q) s.add(extrude([[0, 0], [.16, .08], [.18, .34], [0, .34]], .15), 'paint', { at: on(u, 2.36, .09).at, rot: [0, on(u, 0, 0).rot[1] - PI / 2, 0], tint: times(F, 1.4) }); }
      if (!q) { let u = a + .4; const r = rng(i * 7 + look.seed); while (u < b - .5) { const l = .12 + r() * .26; s.add(pane(l, .22 + r() * .04), 'paint', { ...on(u + l / 2, 2.46, .089), tint: times([.62, .5, .28], .22 + r() * .4) }); u += l + .07 + (r() < .2 ? .2 : 0); } for (let k = 0; k < 7; k++) s.add(slat(.2, .3, .012), 'paint', { ...on(mid - w / 2 + .3 + k * (w - .6) / 6, .15, .054), tint: times(F, .7) }); }
      // the blind over the window, half torn off its rail
      if (!shut) { const long = w + .1, m = blank(), n = q ? 3 : 12, out = .95, tear = u => axis === 'z' && u > .62 ? .45 + .3 * Math.sin(u * 40) : 0; for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, p = (t, v) => { const o = v * out * (1 - tear(t) * v), sag = .05 * Math.sin(t * PI * 3); return [(t - .5) * long, 2.86 - v * .62 - sag * v - tear(t) * v * .5, .06 + o]; }, f = [p(t0, 1), p(t1, 1), p(t1, 0), p(t0, 0)]; face(m, f, [0, 1, 0]); face(m, f.slice().reverse(), [0, 1, 0]); const d = t => { const g = p(t, 1); return [g[0], g[1] - .16 + .05 * Math.sin(t * 60), g[2]]; }, h = [d(t0), d(t1), p(t1, 1), p(t0, 1)]; face(m, h); face(m, h.slice().reverse()); } const stripe = [[.60, .54, .42], [.34, .13, .10]]; s.add(m, 'cloth', { ...on(mid, 0, 0), tint: (x, y, z) => stripe[Math.floor(((axis === 'x' ? x : z) + 9) * 2.6) & 1], sway: (x, y) => .12 * smooth(2.8, 2.1, y) }); if (!q) for (const e of [-1, 1]) { const g = on(mid + e * long / 2, 2.3, .06), k = on(mid + e * long / 2, 2.24, .98); s.add(tube([[...g.at, .012], [...k.at, .01]], 4), 'iron', { tint: [.4, .4, .4] }); } }
    }
    downpipe(s, { x: -4.72, z: 4.8, y1: 5.1, tint: [.3, .32, .3] }, q); downpipe(s, { x: 4.8, z: -4.7, nx: 1, nz: 0, y1: 5.1, tint: [.3, .32, .3] }, q); band(s, plan, 0, { y: 5.0, h: .16, out: .05, layer: 'brick', tint: times(W.tint, .7), to: 4.84 }, q); band(s, plan, 1, { y: 5.0, h: .16, out: .05, layer: 'brick', tint: times(W.tint, .7), to: 4.84 }, q);
    if (!q) { doorstep(s, { x: 4.96, z: -3, yaw: PI / 2 }, q); band(s, plan, 0, { y: 2.86, h: .05, out: .03, layer: 'stone', tint: [.5, .48, .42], from: -4.8, to: -1.4 }, q); }
  });
  return done(list);
}
function insideShop(v) {
  const plan = H('terr_shop'), open = v === 'a', look = { ...SASH, papers: { shop: { lining: wash(open ? [.62, .64, .52] : [.42, .44, .38]), dado: { h: 1.1, layer: 'planks', tint: [.34, .28, .20] }, floor: { layer: 'lino', tint: [.46, .42, .34] } }, store: { lining: wash([.52, .5, .42], 1), floor: { layer: 'planks', tint: [.4, .32, .24] } }, kitchen: kitchen([.68, .60, .42], [.30, .38, .30], [.40, .30, .24]), hall: hall('tan', [.20, .13, .10], 51) } };
  const l = rooms(plan, look, (s, p, q) => furnish(s, p, q, v));
  l.forEach((s, q) => { const D = new Shape(), door = [0, 1.06, 0, 2.2, 'door']; D.add(skin('x', 0, -DIAG / 2 - .05, DIAG / 2 + .05, 0, 2.6, -1, .15, [door], q ? 9 : .9), 'render', { tint: q === 2 ? [.45, .47, .38] : aged([.62, .64, .52], 2.6, 4) }); D.add(slat(1.4, .1, .03), 'paint', { at: [0, 2.2, -.165], rot: [0, PI, 0], tint: [.3, .28, .22] }); s.join(D, onCut); });
  return done(l, { reach: 1, dark: .45 });
}

/* ---------------------------------------------------------------- the gap tooth */
// Two party walls with the house that hung between them drawn on their skins: a floor's joists, two papers one over the other,
// fireplaces with nothing under them, the zigzag where the stairs went up.
function gap(burnt) {
  const X = 3.01, D = 4.4, r = rng(burnt ? 9 : 4), rooms2 = burnt ? [['mustard', 'plum'], ['blue', 'sage']] : [['rose', 'green'], ['cream', 'blue']];
  return done([0, 1, 2].map(q => {
    const s = new Shape(), cell = q === 0 ? .85 : 9, char = (x, y, z) => burnt ? smooth(-.5, .5, fbm(z * .5, y * .4, x, 11, 3) + (y - 2.4) * .12) : 0;
    const sooty = (c, seed) => (x, y, z) => { const a = aged(c, 5.4, seed, .9)(x, y, z), k = 1 - .82 * char(x, y, z); return [a[0] * k, a[1] * k, a[2] * k]; };
    for (const e of [-1, 1]) {
      const wall = (z0, z1, y0, y1, layer, c, lift = 0, cl = cell) => s.add(skin('z', e * X, z0, z1, y0, y1, -e, lift, [], cl), layer, { tint: q === 2 ? times(c, burnt ? .4 : .75) : sooty(c, 3 + (e > 0 ? 7 : 0)) });
      // bare brick where the roof was, plaster and paper below it, room by room
      wall(-D, D, 0, 5.2, 'brick', [.66, .46, .40]); const t = blank(); face(t, e > 0 ? [[X, 5.2, -D], [X, 5.2, D], [X, 8.5, 0]] : [[-X, 5.2, D], [-X, 5.2, -D], [-X, 8.5, 0]]); s.add(q ? t : split(t, 1.6), 'brick', { tint: q === 2 ? times([.66, .46, .40], burnt ? .35 : .7) : sooty([.60, .42, .37], 5) });
      const pp = rooms2[e > 0 ? 0 : 1], L = .012 + q * .01;
      wall(.42, 4.02, .1, 2.48, 'paper', PAPER[pp[0]], L); wall(-4.02, .18, .1, 2.48, 'render', burnt ? [.5, .5, .42] : [.62, .64, .5], L); wall(.42, 4.02, 2.86, 5.05, 'paper', PAPER[pp[1]], L); wall(-4.02, .18, 2.86, 5.05, 'paper', PAPER[e > 0 ? 'cream' : 'rose'], L);
      if (q < 2) {
        // where a picture hung, where a wardrobe stood: the paper as it was bought; and strips of it hanging
        for (const [z, y, w, h] of [[2.9, 3.6, .5, .62], [1.2, 1.3, .9, .5], [-2.6, 3.3, 1.0, 1.7], [-1, 4, .35, .45]]) if (!burnt || y > 1 && z > 0) s.add(skin('z', e * X, z - w / 2, z + w / 2, y, y + h, -e, L + .008), 'paper', { tint: times(PAPER[y > 2.6 ? z > 0 ? pp[1] : 'cream' : pp[0]], burnt ? .8 : 1.35) });
        if (!q) for (let i = 0; i < 9; i++) { const z = -3.8 + r() * 7.6, y1 = (r() < .5 ? 2.4 : 4.95) - r() * .5, l = .4 + r() * .8, w = .12 + r() * .2, m = blank(); for (let k = 0; k < 3; k++) { const p = v => [-e * (.02 + .22 * v * v), -v * l], a = p(k / 3), b = p((k + 1) / 3), f = [[a[0], a[1], -w], [a[0], a[1], w], [b[0], b[1], w * .8], [b[0], b[1], -w * .8]]; face(m, f); face(m, f.slice().reverse()); } s.add(m, 'paper', { at: [e * (X - .02), y1, z], tint: times(PAPER[pp[i % 2]], burnt ? .35 : .8), sway: (x, y) => .3 * smooth(y1, y1 - l, y) }); }
        // joists: a row of sockets, and the ends that burnt or broke off in them
        for (let i = 0; i < 15; i++) { const z = -4 + i * .57, l = r() < .25 ? 0 : .12 + r() * (burnt ? .35 : .7) + (r() < .12 ? .9 : 0); s.add(slat(.1, .2, .02), 'paint', { at: [e * X - e * .016, 2.58, z], rot: [0, -e * PI / 2, 0], tint: [.02, .02, .02] }); if (l && q === 0) s.add(box(l, .19, .08, 0), 'planks', { at: [e * (X - l / 2), 2.58, z], rot: [0, 0, e * (r() - .7) * .12], tint: burnt ? [.10, .09, .085] : [.42, .32, .24] }); }
        // the chimney breast, a fireplace on each floor (the upper one with its hearth still on it)
        for (const [y0, y1, z] of [[0, 2.55, 2.3], [2.75, 5.2, 2.3]]) { const w = 1.36, m = y0 ? [.62, .60, .54] : [.34, .22, .18]; if (e < 0 && y0 === 0) continue; s.add(box(.3, y1 - y0, w), 'paper', { at: [e * (X - .15), y0, z], tint: sooty(PAPER[y0 ? pp[1] : pp[0]], 8) }); const f = e * (X - .31); s.add(slat(.98, 1.0, .06), 'paint', { at: [f, y0 + .02, z], rot: [0, -e * PI / 2, 0], tint: times(m, burnt ? .4 : 1) }); s.add(slat(1.2, .06, .2), 'paint', { at: [f - e * .05, y0 + 1.02, z], rot: [0, -e * PI / 2, 0], tint: times(m, burnt ? .5 : 1.1) }); s.add(pane(.5, .62), 'paint', { at: [f - e * .036, y0 + .06, z], rot: [0, -e * PI / 2, 0], tint: [.015, .015, .015] }); if (y0 && !q) { s.add(box(.42, .1, 1.1), 'stone', { at: [f - e * .2, y0 - .06, z], tint: [.45, .42, .38] }); s.add(slat(.12, .22, .08), 'paint', { at: [f - e * .06, y0 + 1.08, z - .35], rot: [0, -e * PI / 2, 0], tint: [.5, .42, .3] }); s.add(slat(.46, .58, .03), 'glass', { at: [f + e * .03, y0 + 1.3, z], rot: [0, -e * PI / 2, .16], tint: [1.8, 1.9, 2] }); } }
        // the stairs that were: their zigzag in the plaster
        if (e < 0) for (let i = 0; i < 11; i++) s.add(slat(.26, .2, .02), 'render', { at: [-X + .03, .18 + i * .22, 3.3 - i * .25], rot: [0, PI / 2, 0], tint: burnt ? [.16, .13, .11] : [.5, .4, .3] });
      }
      // the raw ends of the walls that joined it: front and back, torn
      for (const g of [-1, 1]) { let y = 0; const n = q === 0 ? 12 : 3; for (let i = 0; i < n; i++) { const h = 5.2 / n, l = .1 + r() * .34 * (g > 0 ? 1 : .7); if (q < 2) s.add(slat(l, h, .3, true), 'brick', { at: [e * (X - l / 2 + .02), y, g * 4.25], tint: times([.7, .48, .40], burnt ? .35 + r() * .2 : .7 + r() * .3) }); y += h; } }
    }
    // what is left of the front: a doorway to nowhere and a ragged parapet; of the back: the foot of its wall
    const ragged = (x0, x1, z, h0, h1, sd) => { const rr = rng(sd), n = q ? 3 : Math.max(3, Math.round((x1 - x0) / .24)), top = []; for (let i = 0; i <= n; i++) top.push([lerp(x0, x1, i / n), Math.max(.15, lerp(h0, h1, i / n) + (rr() - .5) * .3)]); const o = [[x0, 0], [x1, 0]]; for (let i = n; i >= 0; i--) { o.push([top[i][0], top[i][1]]); if (i && !q) o.push([top[i][0] - .02, top[i - 1][1]]); } s.add(split(extrude(o, .3), q ? 9 : 1.2), 'brick', { at: [0, 0, z], tint: burnt ? (x, y) => times([.7, .48, .42], .55 - .3 * smooth(.4, 1.6, y)) : weathered([.72, .5, .43], { h: 9, seed: sd }) }); };
    if (burnt) { ragged(-3.0, -1.6, 4.25, 2.3, 1.4, 3); ragged(.85, 3.0, 4.25, 1.0, 2.4, 5); ragged(1.3, 3.0, -4.25, 1.2, 1.9, 6); } else { ragged(-3.0, -2.3, 4.25, 2.6, 1.8, 7); ragged(2.4, 3.0, 4.25, .5, 1.1, 8); }
    if (burnt && q < 2) { // a doorway still standing, its door in it, charred
      for (const e of [-1, 1]) s.add(slat(.09, 2.1, .14, true), 'planks', { at: [-1.05 + e * .5, 0, 4.25], tint: [.08, .075, .07] }); s.add(slat(1.1, .1, .14, true), 'planks', { at: [-1.05, 2.1, 4.25], tint: [.08, .075, .07] }); for (let i = 0; i < 5; i++) { const x = -2.2 + i * 1.1, h = 1.6 + r() * 1.6; s.add(tube([[x, .1, -2.6 + r() * 2, .07], [x + (r() - .5) * 1.4, h, -1 + r() * 1.4, .05]], 4), 'planks', { tint: [.07, .065, .06] }); } }
    return s;
  }), { reach: 1.2, dark: .4 });
}
const heap = (s, q, x, z, R, h, seed, { layer = 'brick', tint = [.62, .44, .38], n = 26, planks = 5, dark = 1 } = {}) => {
  const r = rng(seed), a = q ? 7 : 13, b = q ? 2 : 5, m = blank(), at = (i, j) => { const t = i / a * PI * 2, k = 1 - j / b, l = R * k * (1 + .2 * fbm(Math.cos(t) * 1.4, seed, Math.sin(t) * 1.4, seed, 2)); return [x + Math.cos(t) * l, Math.max(0, h * (1 - k * k) * (1 + .3 * fbm(Math.cos(t) * k * 2, 3, Math.sin(t) * k * 2, seed + 3, 2))) + .01, z + Math.sin(t) * l]; };
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const p = [at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1)]; if (j === b - 1) p.pop(); face(m, p, [0, 0, 1]); } s.add(normals(m, 50), 'earth', { tint: times([.62, .54, .48], dark) });
  if (q === 2) return; const top = (u, v) => h * Math.max(0, 1 - (u * u + v * v));
  for (let i = 0; i < (q ? 7 : n); i++) { const t = r() * 7, k = Math.sqrt(r()) * .98, u = Math.cos(t) * k, v = Math.sin(t) * k, big = r() < .15; s.add(box(big ? .5 : .23, big ? .22 : .075, big ? .24 : .11), layer, { at: [x + u * R, top(u, v) - .02, z + v * R], rot: [(r() - .5) * 1.2, r() * 6, (r() - .5) * 1.2], tint: times(tint, dark * (.7 + r() * .5)) }); }
  for (let i = 0; i < (q ? 2 : planks); i++) { const t = r() * 7, l = 1 + r() * 1.2, y = .1 + r() * h * .7; s.add(box(.11, .035, l), 'planks', { at: [x + Math.cos(t) * R * .4, y, z + Math.sin(t) * R * .4], rot: [(r() - .5) * .9, t, (r() - .5) * .5], tint: times([.46, .37, .28], dark * (.6 + r() * .5)) }); }
};
function gapInside(burnt) {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), r = rng(5), f = blank(); face(f, [[-2.98, .025, 4.1], [2.98, .025, 4.1], [2.98, .025, -4.1], [-2.98, .025, -4.1]]); s.add(q ? f : split(f, 1), burnt ? 'planks' : 'lino', { tint: burnt ? (x, y, z) => times([.2, .17, .15], 1 + fbm(x, 1, z, 4, 2) * .5) : (x, y, z) => times([.42, .36, .30], 1 + fbm(x, 1, z, 4, 2) * .4) });
    if (burnt) {
      heap(s, q, 1.75, 1.9, 1.05, .8, 3, { dark: .4 }); heap(s, q, -1.9, -1.6, 1.1, .9, 8, { dark: .38, planks: 8 });
      if (q < 2) { // the springs of a bed that came down through the floor; a range; a pram's worth of nothing
        const g = blank(); for (let i = 0; i < 9; i++) s.add(slat(.012, .02, 1.7, true), 'iron', { at: [.35 + i * .13, .42 + Math.sin(i * 1.3) * .05, -2.5], rot: [.12, .3, .1], tint: [.5, .34, .26] }); for (const e of [-1, 1]) s.add(tube([[.8 + e * .62, .05, -2.5 + e * .3, .02], [.8 + e * .62, .95, -2.4 + e * .3, .02]], 5), 'iron', { tint: [.42, .3, .24] }); }
    } else {
      heap(s, q, -1.5, 1.9, 1.35, .9, 21, { n: 34 }); heap(s, q, 1.9, -.6, 1.2, 1, 27, { n: 30 });
      if (q < 2 && St.place) { St.place(s, { ...P.stuff('bath', 2.0, -.7, 1.2, { y: .62 }) }, q); St.place(s, P.stuff('chair', -.1, -2.9, .3), q); St.place(s, P.stuff('mattress', .7, 2.6, .5, { y: .05 }), q); }
    }
    return s;
  }), { reach: 1, dark: .45 });
}
// While its lamp burns: embers in the heaps; or, in the other, the bulb of a bedroom that is not there any more.
function gapLit(burnt) {
  const s = new Shape(), r = rng(6);
  if (burnt) { for (let i = 0; i < 46; i++) { const h = i < 26, cx = h ? 1.75 : -1.9, cz = h ? 1.9 : -1.6, t = r() * 7, k = r() * .85, y = (h ? .8 : .9) * (1 - k * k) + .015; s.add(box(.07 + r() * .12, .03, .05 + r() * .08), 'paper', { at: [cx + Math.cos(t) * k, y, cz + Math.sin(t) * k], rot: [r(), r() * 6, r()], tint: [1.2, .26 + r() * .2, .04], glow: .5 + r() * .5 }); } for (let i = 0; i < 5; i++) s.add(box(.03, .3 + r() * .4, .02), 'paper', { at: [-2.99, 2.9 + r(), -3 + r() * 4], rot: [0, 0, r() - .5], tint: [1.2, .25, .04], glow: .6 }); return [s, s, s]; }
  s.add(tube([[-3.0, 5.0, -1.8, .012], [-2.2, 4.98, -1.8, .012], [-1.4, 4.92, -1.8, .012], [-1.4, 4.66, -1.8, .008]], 4), 'paint', { tint: [.08, .07, .06] }); s.add(lathe([[.17, 4.6], [.03, 4.74], [.03, 4.76]], 8), 'paint', { at: [-1.4, 0, -1.8], tint: [.5, .42, .28] }); s.add(put(lathe([[.17, 4.6], [.03, 4.74]], 8), {}), 'paint', { at: [-1.4, 0, -1.8], tint: [1, .7, .36], glow: .5 }); s.add(lathe([[0, 4.5], [.035, 4.53], [.04, 4.57], [.015, 4.63]], 8), 'paint', { at: [-1.4, 0, -1.8], tint: [2, 1.4, .7], glow: 1 });
  return [s, s, s];
}

/* ---------------------------------------------------------------- the sealed house */
const Xs = { terr_x: { wall: wallOf(BRICK.black), seed: 61, trim: gloss([.40, .38, .33]) }, terr_x2: { wall: wallOf([.46, .45, .40], 'render'), seed: 66, trim: gloss([.30, .24, .20]) } };
function shellX(id) {
  const plan = H(id), look = { ...SASH, ...Xs[id], lintel: { ...stone([.42, .40, .37]), kind: 'wedge', h: .24 }, sill: stone([.44, .42, .38]), door: gloss([.1, .1, .1]), boards: { layer: 'planks', tint: [.50, .43, .35] }, roof: { gable: .03, sag: .16, coping: [-4.36, 4.36], tint: [.42, .44, .48] }, chimneys: [{ x: 4.1, z: 0, w: .56, d: 1.5, h: 1, pots: 2 }, { x: -4.1, z: 0, w: .56, d: 1.2, h: .55, pots: 1 }] };
  return done(trimmings(shell(plan, look), { ...plan }, { bands: [{ y: 2.8, h: .14, out: .05, tint: [.42, .4, .37] }], more: (s, q) => {
    downpipe(s, { x: 4.2, z: 4.6, y1: 5.18, tint: [.26, .24, .22] }, q); doorstep(s, { x: -3.2, z: 4.78, w: 1.4 }, q); if (q === 2) return;
    for (const e of [-1, 1]) s.add(slat(.17, 2.5, .1), 'stone', { at: [-3.2 + e * .66, 0, 4.64], tint: [.42, .40, .37] }); hoodOver(s, { x: -3.2, z: 4.6, y: 2.52, w: 1.7, out: .5, tint: [.42, .40, .37] }, q);
    if (q) return; // soot over the boards, a notice nobody can read any more, ivy's dead stems, slates gone from the roof
    s.add(slat(.42, .56, .012), 'paint', { at: [.05, 1.25, 4.61], rot: [0, 0, .05], tint: [.55, .5, .38] }); for (let i = 0; i < 6; i++) s.add(pane(.1 + (i * 37 % 20) / 100, .025), 'paint', { at: [.05 + (i % 2) * .02, 1.36 + i * .06, 4.619], rot: [0, 0, .05], tint: [.12, .1, .09] });
    const r = rng(4); for (let i = 0; i < 9; i++) { let x = 3.0 + r() * 1.1, y = 0; const p = [[x, 0, 4.62, .022]]; for (let k = 0; k < 9; k++) { x += (r() - .5) * .5; y += .4 + r() * .25; p.push([Math.min(4.4, x), Math.min(5, y), 4.615, .02 - k * .0018]); } s.add(tube(p, 3, { cap: false }), 'bark', { tint: [.5, .44, .38] }); }
    slipped(s, 0, 8, { w: 9, n: 22 });
  } }));
}
const HOUSEX = { hall: { lining: paper('plum', 71, 1), dado: { h: 1.05, layer: 'paint', tint: [.15, .10, .08] }, floor: { layer: 'planks', tint: [.36, .28, .21] } }, front: { lining: paper('green', 73, 1), floor: { layer: 'planks', tint: [.34, .27, .21] } }, back: { lining: paper('tan', 77, 1), floor: { layer: 'planks', tint: [.36, .28, .22] } }, closet: { lining: wash([.44, .42, .35], 1), floor: { layer: 'concrete', tint: [.4, .38, .34] } } };
function insideX(v) {
  const plan = H('terr_x'), look = { ...SASH, trim: gloss([.34, .28, .22]), papers: HOUSEX, ceiling: { layer: 'render', tint: [.42, .39, .32] }, boards: { layer: 'planks', tint: [.62, .5, .38] } };
  return done(rooms(plan, look, (s, p, q) => {
    furnish(s, p, q, v); const F = P.SEALED.fuse;
    // the fuse box: grey iron on a board, its lid hanging open, the mains going up the wall
    s.add(q ? slat(.62, .82, .05) : box(.62, .82, .05, .008), 'planks', { at: [F.x - .04, F.y - .42, F.z], rot: [0, PI / 2, 0], tint: [.3, .22, .15] }); if (q === 2) return;
    s.add(slat(.42, .56, .14), 'iron', { at: [F.x + .05, F.y - .28, F.z], rot: [0, PI / 2, 0], tint: [.62, .66, .64] }); s.add(pane(.36, .5), 'paint', { at: [F.x + .122, F.y - .25, F.z], rot: [0, PI / 2, 0], tint: [.04, .04, .045] }); if (!q) { s.add(slat(.42, .56, .02, true), 'iron', { at: [F.x + .3, F.y - .28, F.z + .24], rot: [0, .25, 0], tint: [.6, .64, .62] }); for (let i = 0; i < 4; i++) s.add(slat(.06, .13, .05), 'lino', { at: [F.x + .13, F.y - .13 + (i > 1 ? .2 : 0), F.z + (i % 2 ? .08 : -.08)], rot: [0, PI / 2, 0], tint: i === 2 ? [.05, .05, .05] : [1.1, 1.06, .95] }); for (const e of [-1, 1]) s.add(tube([[F.x - .02, F.y + .28, F.z + e * .1, .018], [F.x - .02, 2.58, F.z + e * .1, .018]], 5), 'iron', { tint: [.4, .4, .4] }); s.add(tube([[F.x - .02, F.y - .28, F.z, .018], [F.x - .02, .05, F.z + .04, .018]], 5), 'iron', { tint: [.4, .4, .4] }); }
    // one bare bulb on its flex before it (lands-terrace.js hangs the light there: sealed<i>:fuse)
    if (!q) { s.add(tube([[-3.3, 2.58, -3.02, .006], [-3.3, 1.8, -3, .006]], 4), 'paint', { tint: [.05, .045, .04] }); s.add(put(cylinder(.045, .025, 7), { at: [-3.3, 2.56, -3.02] }), 'paint', { tint: [.4, .36, .28] }); s.add(put(cylinder(.02, .05, 6), { at: [-3.3, 1.755, -3] }), 'paint', { tint: [.08, .06, .05] }); s.add(lathe([[0, 0], [.024, .012], [.031, .036], [.018, .07], [.012, .085]], 8), 'paint', { at: [-3.3, 1.672, -3], tint: [1, .6, .26], glow: .5 }); }
    // tally strokes, day after day, all along the passage and round the closet (upright strokes only)
    if (!q) { const r = rng(12); for (let j = 0; j < 4; j++) for (let i = 0; i < 34; i++) { if (r() < .06) continue; s.add(pane(.012, .1 + r() * .05), 'paint', { at: [-1.965, 1.18 + j * .2 + r() * .03, 1.35 + i * .062], rot: [0, -PI / 2, (r() - .5) * .2], tint: [.75, .7, .6] }); } for (let i = 0; i < 26; i++) s.add(pane(.014, .12 + r() * .06), 'paint', { at: [-3.95 + i * .09 + r() * .02, 1.5 + r() * .04, -4.294], tint: [.7, .66, .56] }); }
  }), { reach: 1, dark: .4 });
}
// The planks across its door. They are the door: they swing away with it when the story has them broken.
function nailed() {
  return [0, 1, 2].map(q => {
    const s = q ? new Shape() : leafShape({ w: .96, h: 2.04, tint: [.13, .06, .05], panels: 2, letterbox: true }), r = rng(3); if (q) s.add(box(.94, 2.04, .05), 'paint', { at: [.48, 0, 0], tint: [.11, .05, .045] });
    for (let i = 0; i < (q === 2 ? 3 : 6); i++) { const y = .22 + i * (q === 2 ? .7 : .33) + r() * .06, w = 1.34 + r() * .3, t = times([.52, .44, .35], .7 + r() * .5), rot = [0, 0, (r() - .5) * .13]; s.add(plank(q ? slat(w, .19, .03) : box(w, .15 + r() * .06, .034, .004), w * 3), 'planks', { at: [.48 + (r() - .5) * .1, y, .185 + (i % 2) * .03], rot, tint: t }); if (!q) for (const e of [-1, 1]) for (const d of [.03, .1]) s.add(cylinder(.011, .012, 5), 'iron', { at: [.48 + e * (w / 2 - .08), y + d, .206 + (i % 2) * .03], rot: [PI / 2, 0, 0], tint: [.5, .36, .28] }); }
    return s;
  });
}
// Light behind the boards: it shows in every gap between them, upstairs too, where nobody can have lit it.
function litX() {
  const plan = H('terr_x'), near = new Shape(), far = new Shape(), r = rng(8);
  plan.out.forEach((w, i) => { const [axis, at, , , t] = w, side = Math.sign(at); for (const o of [...(w[5] || []), ...plan.up.filter(u => u[0] === i).map(u => u.slice(1))]) { if (o[4] !== 'boards' || i === 1 && o[2] > 3) continue; const on = (u, y, d) => onWall(axis, at, o[0] + u, y, side, t / 2 + d), H2 = o[3] - o[2], c = [1, .5, .17]; near.add(pane(o[1] - .04, H2 - .03), 'paint', { ...on(0, o[2] + .015, -.03), tint: c, glow: (x, y) => .5 + .5 * smooth(o[3], o[2], y) }); for (let k = 0; k < 3; k++) far.add(pane(o[1] * (.6 + r() * .3), .035), 'paint', { ...on(0, o[2] + H2 * (.2 + k * .3), .07), tint: c, glow: .9 }); } });
  burning(near, plan); return [near, near, far];
}
// The shades under their lamps, a hair larger than those of the rooms that do not burn.
function burning(s, plan) { for (const L of plan.lamps || []) { const G = new Shape(), k = 1.03, y = (L.y ?? 2.1) - .1; St.glowShades(G, { ...plan, lamps: [L] }); s.join(G, { at: [L.x * (1 - k), y * (1 - k), L.z * (1 - k)], scale: k }); } }

/* ---------------------------------------------------------------- rooms, lights and doors of the ordinary ones */
function furnish(s, plan, q, v, o) { St.furnish(s, plan, q, v, o); }
// The kitchen door, left standing open against the wall: hinge at x, which side its house is.
const backdoor = (s, q, x, m, tint) => { if (q === 2) return; const d = q ? new Shape().add(slat(.9, 2.02, .04, true), 'paint', { at: [.45, 0, 0], tint }) : leafShape({ tint, panels: 2, glass: 1, w: .9, h: 2.02 }); s.join(d, { at: [x, .02, -4.06], rot: [0, m > 0 ? -1.68 : -1.45, 0] }); };
function inside(id, v, right, left, o = {}) {
  const plan = H(id), two = left !== undefined, look = { ...SASH, trim: gloss(o.trim || [.50, .46, .37]), papers: two ? wear(0, HOMES[right], HOMES[left]) : HOMES[right], seed: v.charCodeAt(0) };
  // (every room gets its shade: which of them burn is the skin's business)
  const all = { ...plan, lamps: two ? [1, -1].flatMap(m => [{ x: m * 4.3, y: 2.1, z: 2.2 }, { x: m * 3.4, y: 2.1, z: -1.9 }]) : plan.lamps };
  const l = rooms(plan, look, (s, p, q) => { furnish(s, all, q, v); if (two) { backdoor(s, q, 1.145, 1, HOMES[right].kitchen.dado.tint); backdoor(s, q, -2.05, 1, HOMES[left].kitchen.dado.tint); } else backdoor(s, q, 1.145 - 3.25, 1, HOMES[right].kitchen.dado.tint); if (o.more) o.more(s, q); });
  return done(l, { reach: 1, dark: .45 });
}
const bays = id => (s, q) => { for (const b of H(id).bays) bayInside(s, H(id), 0, { ...SASH, floor: { layer: 'planks', tint: [.5, .37, .26] } }, b, q); };
// Which windows glow: those of the houses that are at home (x of the lamps), and rarely one next door where nobody should be.
function lights(id, seed, o = {}) {
  const plan = H(id), sides = new Set(plan.lamps.map(l => Math.sign(l.x))), odd = rng(seed * 13), all = plan.w < 9 || o.all;
  const l = lit(plan, SASH, { seed, stands: .16, which: (k, h, up) => (all || sides.has(Math.sign(h[0]))) && (!up || h[3] - h[2] < .5 || odd() < .55), ...o }); burning(l[0], plan); return l;
}
const leaves = { green: { tint: PAINT.green, panels: 3, letterbox: true, number: 2 }, oxblood: { tint: PAINT.oxblood, panels: 2, glass: 1, letterbox: true, kick: true }, blue: { tint: PAINT.blue, panels: 4, letterbox: true, number: 1 }, cream: { tint: PAINT.cream, panels: 2, glass: 1, letterbox: true, number: 2 }, black: { tint: PAINT.black, panels: 3, letterbox: true, number: 2, kick: true } };
const leaf = o => [leafShape(o), new Shape().add(box(.88, 2.05, .05), 'paint', { at: [.45, 0, 0], tint: times(o.tint, .9) }), new Shape().add(box(.88, 2.05, .05), 'paint', { at: [.45, 0, 0], tint: times(o.tint, .9) })];

const parts = {};
for (const id of Object.keys(A)) { parts[id] = () => shellA(id); for (const v of 'ab') parts[`${id}_lit_${v}`] = () => lights(id, A[id].seed + v.charCodeAt(0)); }
for (const id of Object.keys(Bs)) { parts[id] = () => shellB(id); for (const v of 'ab') parts[`${id}_lit_${v}`] = () => lights(id, Bs[id].seed + v.charCodeAt(0)); }
for (const id of Object.keys(Cs)) { parts[id] = () => shellC(id); for (const v of 'ab') parts[`${id}_lit_${v}`] = () => { const l = lights(id, Cs[id].seed + v.charCodeAt(0)); for (const s of [l[0], l[2]]) for (const x of [-4.55, 4.55]) if (v === 'a' || x < 0) s.add(pane(1.1, .32), 'paint', { at: [x, .09, 4.432], tint: [1, .3, .1], glow: (a, y) => .2 + .5 * smooth(.42, .08, y) }); return l; }; }
for (const id of Object.keys(Es)) { parts[id] = () => shellE(id); for (const v of 'ab') parts[`${id}_lit_${v}`] = () => lights(id, Es[id].seed + v.charCodeAt(0)); }
Object.assign(parts, {
  terr_a_in_a: () => inside('terr_a', 'a', 'one', 'two'), terr_a_in_b: () => inside('terr_a', 'b', 'three', 'four'), terr_a_in_c: () => inside('terr_a', 'c', 'five', 'one'),
  terr_b_in_a: () => inside('terr_b', 'a', 'four', 'three', { more: bays('terr_b') }), terr_b_in_b: () => inside('terr_b', 'b', 'two', 'five', { more: bays('terr_b') }),
  terr_c_in_a: () => inside('terr_c', 'a', 'two', 'one', { trim: [.24, .19, .14] }), terr_c_in_b: () => inside('terr_c', 'b', 'five', 'four', { trim: [.24, .19, .14] }),
  terr_e_in_a: () => inside('terr_e', 'a', 'three'), terr_e_in_b: () => inside('terr_e', 'b', 'four'),
  terr_shop: () => shellShop('terr_shop'), terr_shop2: () => shellShop('terr_shop2'), terr_shop_in_a: () => insideShop('a'), terr_shop_in_b: () => insideShop('b'),
  terr_shop_lit_a: () => lights('terr_shop', 3, { all: true }), terr_shop_lit_b: () => lights('terr_shop', 8, { all: true, stands: .4 }), terr_shop2_lit_a: () => lights('terr_shop2', 5, { all: true, stands: .5, which: (k, h, up) => up && k === 4 }),
  terr_gap: () => gap(true), terr_gap2: () => gap(false), terr_gap_in_a: () => gapInside(true), terr_gap2_in_a: () => gapInside(false), terr_gap_lit_a: () => gapLit(true), terr_gap2_lit_a: () => gapLit(false),
  terr_x: () => shellX('terr_x'), terr_x2: () => shellX('terr_x2'), terr_x_in_a: () => insideX('a'), terr_x_in_b: () => insideX('b'), terr_x_lit_a: litX, terr_x2_lit_a: litX, terr_nailed: nailed
});
for (const [n, o] of Object.entries(leaves)) parts['terr_leaf_' + n] = () => leaf(o);
await build(parts);
