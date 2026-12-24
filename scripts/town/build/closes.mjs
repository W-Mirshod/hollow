// The Folded Town's closes: the suburb's houses, their garages and what stands in their gardens. Plans: public/town/parts-closes.js.
// Tools: ../house.mjs (walls, windows, roofs), ../stuff.mjs (furniture). The gardens' shapes: closes-gardens.mjs.
//   PLAIN_REALM=town node scripts/town/build/closes.mjs [clos_semi 'clos_bung*' ...]
import { Shape, box, put, face, extrude, tube, cylinder, lathe, normals, split, build, rng, fbm, smooth, lerp } from '../../plain/kit.mjs';
import { Town, shell, rooms, lit, done, skin, onWall, weathered, slat, pane, turned, plank, rail, downpipe, aerial, band, bay, bayInside, doorstep, hoodOver, leafShape } from '../house.mjs';
import * as St from '../stuff.mjs';
import { createRequire } from 'node:module';
import { gardens, slim } from './closes-gardens.mjs';
const require = createRequire(import.meta.url), P = Town(); require('../../../public/town/parts-closes.js');
const H = id => P.HOUSES.get(id), times = (a, k) => a.map(v => v * k), blank = () => ({ p: [], n: [], uv: [], i: [] }), PI = Math.PI;

/* ---------------------------------------------------------------- colours */
const wallOf = (t, layer = 'brick') => ({ layer, tint: t }), gloss = t => ({ layer: 'paint', tint: t }), stone = t => ({ layer: 'stone', tint: t });
const RED = [.84, .52, .42], BROWN = [.62, .45, .38], SAND = [1.02, .86, .62], BLACK = [.46, .39, .37], CREAM = [.86, .79, .60], WHITE = [.82, .82, .76], TILE = [.74, .41, .31], OLD = [.56, .36, .30], TIMBER = [.13, .105, .09];
const PAPER = { mustard: [.80, .62, .32], sage: [.50, .58, .44], rose: [.74, .46, .40], blue: [.42, .52, .60], tan: [.62, .47, .34], cream: [.82, .74, .58], orange: [.86, .48, .24], green: [.34, .46, .36], plum: [.46, .32, .36] };
const paper = (t, seed = 1, damp = .4) => ({ layer: 'paper', tint: PAPER[t], seed, damp }), wash = (t, damp = .6) => ({ layer: 'paint', tint: t, damp });
const front = (t, seed, floor) => ({ lining: paper(t, seed), floor: { layer: 'carpet', tint: floor || [.34, .24, .18] } });
const hall = (t, seed, floor = [.40, .22, .17]) => ({ lining: paper(t, seed, .5), floor: { layer: 'carpet', tint: floor } });
const kitchen = (t, low, floor) => ({ lining: wash(t), dado: { h: 1.22, layer: 'lino', tint: low }, floor: { layer: 'lino', tint: floor } });
const two = (a, b) => ({ ...a, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k + '2', v])) });
const HOMES = {
  one: { hall: hall('cream', 3), front: front('mustard', 5, [.30, .34, .22]), kitchen: kitchen([.70, .68, .52], [.62, .70, .56], [.50, .46, .36]) },
  two: { hall: hall('sage', 9, [.24, .26, .20]), front: front('rose', 11, [.36, .20, .17]), kitchen: kitchen([.72, .62, .42], [.74, .58, .34], [.42, .30, .24]) },
  three: { hall: hall('tan', 15), kitchen: kitchen([.60, .66, .68], [.56, .66, .76], [.46, .48, .46]) },
  four: { hall: hall('orange', 23, [.32, .22, .15]), front: front('green', 27, [.42, .28, .18]), kitchen: kitchen([.74, .70, .56], [.78, .50, .28], [.36, .30, .26]) }
};

/* ---------------------------------------------------------------- what a suburb's house has beside its walls */
// Hung tiles, boards or render over the upper storey of the plan's walls (which: their numbers): a second skin, a hand proud.
function clad(s, plan, q, { which = [0, 1, 2, 3], y0 = 2.72, y1 = 5.2, layer = 'slate', tint = TILE, lip = true, cross = false }) {
  for (const i of which) {
    const [axis, at, a, b, t] = plan.out[i], side = Math.sign(at), off = t / 2 + (q === 2 ? -.12 : .025), e = q === 2 ? 0 : .18, holes = q === 2 ? [] : (plan.up || []).filter(u => u[0] === i).map(u => [u[1], u[2], u[3], u[4]]);
    let m = skin(axis, at, a - (axis === 'z' ? e : 0), b + (axis === 'z' ? e : 0), y0, y1 - .05, side, off, holes, q ? 9 : 1.5); if (cross) m = turned(m);
    s.add(m, layer, { tint: q === 2 ? times(tint, .85) : weathered(tint, { h: y1, seed: 7 + i, foot: 0, soot: .25 }) });
    if (lip && q < 2) s.add(slat(b - a + (axis === 'z' ? e * 2 : 0), .05, .07), layer === 'slate' ? 'slate' : 'paint', { ...onWall(axis, at, (a + b) / 2, y0 - .05, side, t / 2 + .02), tint: times(tint, .6) });
  }
}
// A small gable over a bay: its face at z, its ridge running back into the roof behind. boards: dark uprights on it.
function gablet(s, q, { x, z, w, y, rise, back, foot, tile = TILE, wall = wallOf(CREAM, 'render'), boards = TIMBER, trim = [.62, .59, .50], over = .22 }) {
  const a = w / 2, k = rise / a, e = over, F = z + e, top = y + rise, R = [];
  for (const g of [-1, 1]) { const m = blank(), c = [[x + g * (a + e), y - e * k, F], [x, top, F], [x, top, back], [x + g * (a + e), y - e * k, foot]]; face(m, g > 0 ? c : c.slice().reverse(), [0, 1, 0]); if (m.n[1] < 0) { const n = blank(); face(n, g > 0 ? c.slice().reverse() : c, [0, 1, 0]); R.push(n); } else R.push(m); }
  for (const m of R) s.add(q ? m : split(m, 2.2), 'slate', { tint: q === 2 ? tile : weathered(tile, { h: 9, seed: 5, foot: 0, soot: .15 }) });
  const t = blank(); face(t, [[x - a, y, z], [x + a, y, z], [x, top, z]]); s.add(t, wall.layer, { tint: times(wall.tint, .92) }); if (q === 2) return;
  for (const g of [-1, 1]) { const l = Math.hypot(a + e, (a + e) * k), n = Math.atan(k); s.add(slat(l, .2, .05, true), 'paint', { at: [x + g * (a + e) / 2 + Math.sin(n) * g * -.08, y - e * k + (a + e) * k / 2 - .14, F - .02], rot: [0, 0, -g * n], tint: trim }); }
  const u = blank(); for (const g of [-1, 1]) { const c = [[x + g * (a + e), y - e * k - .02, F], [x, top - .02, F], [x, top - .02, z], [x + g * (a + e), y - e * k - .02, z]]; const m = blank(); face(m, c); if (m.n[1] > 0) face(u, c.slice().reverse()); else face(u, c); } s.add(u, 'paint', { tint: times(trim, .55) });
  if (boards && !q) { for (let i = -3; i <= 3; i++) { const X = i * w / 7.4, h = rise * (1 - Math.abs(X) / a) - .1; if (h > .12) s.add(slat(.11, h, .03), 'planks', { at: [x + X, y + .02, z + .014], tint: boards }); } s.add(slat(w, .14, .05), 'planks', { at: [x, y - .06, z + .02], tint: boards }); }
}
// From afar: the same walls a hand further in and without a hole, windows and doors laid on them as panes (the lit ones of `lit` lie before those).
function distant(plan, look, more) {
  const flat = { ...plan, up: [], out: plan.out.map(w => [w[0], w[1], w[2], w[3], w[4] - .28, []]) }, s = shell(flat, { ...look, core: look.core || [.17, .14, .11], lintel: null })[2];
  plan.out.forEach((w, i) => { const [axis, at, , , t, holes = []] = w, side = Math.sign(at); for (const [mid, ow, sill, head, kind] of [...holes, ...(plan.up || []).filter(u => u[0] === i).map(u => u.slice(1))]) { const d = kind === 'door'; if (d && i === 1) continue; s.add(pane(ow + .1, head - sill + .08), d ? 'paint' : 'glass', { ...onWall(axis, at, mid, sill - .04, side, t / 2 - .12), tint: d ? [.10, .09, .08] : [.8, .9, 1] }); } });
  if (more) more(s, 2); return s;
}
// All three levels of a shell: near and middle out of the plan, far as above; more(shape, level) adds what makes it itself.
function whole(plan, look, more) {
  const l = shell(plan, look).slice(0, 2), room = { ...look, floor: { layer: 'carpet', tint: [.3, .22, .17] } }; l.forEach((s, q) => { more(s, q); for (const b of plan.bays || []) if (!b.y0) bayInside(s, plan, 0, room, b, q); });
  l.push(distant(plan, look, more)); slim(l[0], .024, .07); slim(l[1], .075, .1); return done(l);
}
// Bays by their plan's numbers; from afar a dark box with a band of its wall round it.
function bays(s, plan, q, look, list, apron) {
  for (const b of list) {
    if (q < 2) {
      // (its bars are ours: upright ones only; a rail between the corner posts would draw what no window here may show)
      bay(s, plan, 0, b.y0 && apron ? { ...look, wall: apron } : look, b, 1); if (q) continue; const a = b.w / 2, c = b.cant, Z = plan.d / 2, T = { tint: look.trim.tint };
      for (const [p, e, n] of [[[-a, 0], [-a + c, b.out], 0], [[-a + c, b.out], [a - c, b.out], 2], [[a - c, b.out], [a, 0], 0]]) { const l = Math.hypot(e[0] - p[0], e[1] - p[1]), yaw = -Math.atan2(e[1] - p[1], e[0] - p[0]), on = (u, y, d) => ({ at: [b.mid + (p[0] + e[0]) / 2 + u * Math.cos(yaw) + d * Math.sin(yaw), y, Z + (p[1] + e[1]) / 2 - u * Math.sin(yaw) + d * Math.cos(yaw)], rot: [0, yaw, 0] }); s.add(slat(l - .12, .05, .05, true), 'paint', { ...on(0, b.sill + .06, -.04), ...T }); s.add(slat(l + .2, .06, .2, true), 'paint', { ...on(0, b.head + .22, .03), ...T }); for (let i = 0; i < n; i++) s.add(slat(.05, b.head - b.sill, .05, true), 'paint', { ...on((i - (n - 1) / 2) * l / (n + 1), b.sill, -.04), ...T }); } continue;
    }
    const y0 = b.y0 || 0, z = plan.d / 2, W = b.w - b.cant * 1.1, w = b.y0 && apron ? apron : look.wall, on = (h, y, m, t, d) => s.add(m, t, { at: [b.mid, y, z + b.out / 2], ...d });
    on(0, y0, slat(W, b.sill - y0, b.out), w.layer, { tint: times(w.tint, .8) }); on(0, b.sill, slat(W, b.head - b.sill, b.out), 'glass', { tint: [.8, .9, 1] }); on(0, b.head, slat(W, .28, b.out), 'paint', { tint: times(look.trim.tint, .9) });
  }
}
const stack = (x, z, o) => ({ x, z, w: .62, d: 1.0, h: .9, pots: 2, ...o });
const LEAD = [.38, .39, .40], FRAME = { sill: stone([.58, .55, .50]), trim: gloss([.66, .64, .57]), core: [.17, .14, .11], bars: 2, foot: { layer: 'brick', tint: [.52, .36, .31], h: .45 } };

/* ---------------------------------------------------------------- the semis and the pairs */
const SEMI = {
  clos_semi: { wall: wallOf(CREAM, 'render'), seed: 2, tile: TILE, apron: null, face: wallOf([.92, .87, .72], 'render') },
  clos_semi_b: { wall: wallOf(RED), seed: 9, tile: OLD, trim: gloss([.22, .30, .24]), apron: wallOf(TILE, 'slate'), face: wallOf(TILE, 'slate'), upper: { layer: 'render', tint: [.80, .74, .58] }, boards: null },
  clos_semi_c: { wall: wallOf(BROWN), seed: 14, tile: [.60, .58, .60], apron: wallOf([.70, .69, .62], 'render'), face: wallOf([.72, .70, .62], 'render'), boards: [.10, .16, .12], trim: gloss([.70, .69, .62]) }
};
function semi(id) {
  const base = H(id), L = SEMI[id], look = { ...FRAME, ...L, door: gloss([.2, .12, .08]), roof: { kind: 'hip', pitch: .9, over: .36, tint: L.tile }, chimneys: [stack(0, .2, { w: 1.7, d: .62, h: .75, pots: 6, tint: [.62, .42, .36] })] };
  const plan = { ...base, out: base.out.map((w, i) => i ? w : [...w.slice(0, 5), w[5].map(o => o[4] === 'open' ? [...o, { bare: true }] : o)]) }, z = base.d / 2;
  return whole(plan, look, (s, q) => {
    if (L.upper) clad(s, base, q, L.upper); bays(s, base, q, look, [...base.bays, ...base.over], L.apron);
    for (const e of [-1, 1]) {
      gablet(s, q, { x: e * 2.15, z: z + .92, w: 3.1, y: 5.02, rise: 1.75, back: z - 1.62, foot: z + .1, tile: L.tile, wall: L.face, boards: L.boards === undefined ? TIMBER : L.boards });
      hoodOver(s, { x: e * 5.05, z, y: 2.32, w: 1.6, out: .72, tint: look.trim.tint, pitched: true }, q); doorstep(s, { x: e * 5.05, z: z + .2, w: 1.5, d: .5, tint: [.55, .30, .24] }, q);
      downpipe(s, { x: e * 3.95, z, y1: 5.0, eave: .3, tint: times(look.trim.tint, .8) }, q); downpipe(s, { x: e * 3.6, z: -z, nz: -1, y1: 5.0, eave: .3 }, Math.max(q, 1));
      // a small round-headed light beside the door, its pane green and red
      if (!q) { s.add(slat(.3, .5, .03), 'glass', { at: [e * 5.85, 1.35, z + .005], tint: [1.5, 1.2, .8] }); s.add(slat(.4, .06, .08), 'stone', { at: [e * 5.85, 1.29, z + .02], tint: [.5, .47, .42] }); }
    }
    if (id !== 'clos_semi_c') aerial(s, { x: .7, y: 9.6, z: .2, yaw: id === 'clos_semi' ? .8 : 2.4, h: 1.5 }, q); downpipe(s, { x: .02, z, y1: 5.0, eave: .3, tint: times(look.trim.tint, .8) }, q);
  });
}
const PAIR = {
  clos_pair: { wall: wallOf(SAND), seed: 21, tile: OLD, upper: { layer: 'slate', tint: [.70, .42, .33] } },
  clos_pair_b: { wall: wallOf([.60, .63, .54], 'render'), seed: 27, tile: [.50, .46, .46], trim: gloss([.70, .69, .62]), upper: null }
};
function pair(id) {
  const plan = H(id), L = PAIR[id], look = { ...FRAME, ...L, bars: 3, lintel: L.upper ? null : { layer: 'concrete', tint: [.6, .58, .54], doors: false }, door: gloss([.2, .12, .08]), roof: { kind: 'gable', gable: .12, pitch: .66, over: .34, tint: L.tile }, chimneys: [stack(-2.9, -.6, { w: .9, d: .62, h: .3, sunk: 1.6 }), stack(2.9, -.6, { w: .9, d: .62, h: .3, sunk: 1.6 })] }, z = plan.d / 2;
  return whole(plan, look, (s, q) => {
    if (L.upper) clad(s, plan, q, { ...L.upper, which: [0] }); else band(s, plan, 0, { y: 2.74, h: .1, out: .04, layer: 'concrete', tint: [.5, .49, .45] }, q);
    for (const e of [-1, 1]) {
      if (q < 2) { const C = { tint: [.52, .51, .47] }; s.add(q ? slat(2.3, .13, 1.1, true) : box(2.3, .13, 1.1, .015), 'concrete', { at: [e * 5.35, 2.28, z + .5], ...C }); s.add(tube([[e * 6.2, 0, z + .92, .028], [e * 6.2, 2.28, z + .92, .028]], q ? 3 : 6, { cap: false }), 'iron', { tint: [.5, .5, .48] }); s.add(slat(.12, 2.28, 1.0, true), 'brick', { at: [e * 4.28, 0, z + .48], tint: times(BROWN, .9) }); }
      doorstep(s, { x: e * 5.05, z: z + .25, w: 1.6, d: .6, tint: [.5, .49, .46] }, q); downpipe(s, { x: e * 6.3, z, y1: 5.0, eave: .3, tint: LEAD }, q); downpipe(s, { x: e * 3.4, z: -z, nz: -1, y1: 5.0, eave: .3 }, Math.max(q, 1));
      if (!q) s.add(slat(.36, .95, .03), 'glass', { at: [e * 5.84, 1.1, z + .005], tint: [1.3, 1.4, 1.5] });
    }
    if (id === 'clos_pair') aerial(s, { x: -2.9, y: 8.0, z: -.6, yaw: 2, h: 1.9 }, q);
  });
}

/* ---------------------------------------------------------------- the bungalow */
const BUNG = {
  clos_bung: { wall: wallOf(CREAM, 'render'), tile: TILE, seed: 31, face: wallOf([.90, .84, .68], 'render') },
  clos_bung_b: { wall: wallOf(RED), tile: [.52, .37, .32], seed: 36, trim: gloss([.70, .69, .62]), face: wallOf(TILE, 'slate'), boards: null },
  clos_bung_c: { wall: wallOf([.58, .66, .60], 'render'), tile: [.55, .56, .60], seed: 42, face: wallOf([.72, .74, .66], 'render'), boards: [.12, .20, .17] }
};
const BBAY = { mid: -3, w: 2.8, out: .72, cant: .5, sill: .62, head: 2.15, roof: .02 };
function bungalow(id) {
  const base = H(id), L = BUNG[id], look = { ...FRAME, ...L, door: gloss([.2, .12, .08]), roof: { kind: 'hip', pitch: .72, over: .42, tint: L.tile }, chimneys: [stack(-4.2, .8, { h: .15, sunk: .2, tint: [.62, .42, .36] })] }, plan = { ...base, bays: [BBAY], out: base.out.map((w, i) => i ? w : [...w.slice(0, 5), w[5].map((o, k) => k ? o : [...o, { bare: true }])]) }, z = base.d / 2;
  return whole(plan, look, (s, q) => {
    bays(s, base, q, look, [BBAY], null); gablet(s, q, { x: -3, z: z + .86, w: 3.3, y: 2.44, rise: 1.45, back: z - 1.75, foot: z + .32, tile: L.tile, wall: L.face, boards: L.boards === undefined ? TIMBER : L.boards });
    // a porch let into the roof: two posts, a step, a lamp that has not burnt for years
    if (q < 2) for (const e of [-1, 1]) s.add(slat(.12, 2.3, .12, true), 'paint', { at: [e * .78, 0, z + .36], tint: look.trim.tint }); doorstep(s, { x: 0, z: z + .28, w: 1.9, d: .7, h: .1, tint: [.52, .28, .23] }, q);
    downpipe(s, { x: 4.9, z, y1: 2.5, eave: .36, tint: times(look.trim.tint, .8) }, q); downpipe(s, { x: 1.5, z: -z, nz: -1, y1: 2.5, eave: .36 }, Math.max(q, 1)); if (id === 'clos_bung') aerial(s, { x: -4.2, y: 4.6, z: .8, yaw: 1, h: 2 }, q);
    if (!q) for (let i = 0; i < 3; i++) s.add(slat(.07, .1, .01), 'iron', { at: [.66 + i * .1, 1.6, z + .006], tint: [1.3, 1.1, .6] });
  });
}

/* ---------------------------------------------------------------- the villa: one house of black brick, one like a ship */
function villa(id) {
  const plan = H(id), white = id === 'clos_villa_b', z = plan.d / 2;
  const look = white ? { ...FRAME, wall: wallOf(WHITE, 'render'), foot: { layer: 'render', tint: [.30, .31, .30], h: .3 }, trim: gloss([.16, .24, .24]), bars: -3, seed: 57, door: gloss([.1, .15, .2]), roof: { kind: 'flat', parapet: .75, layer: 'concrete', tint: [.4, .4, .4] }, chimneys: [] }
    : { ...FRAME, wall: wallOf(BLACK), trim: gloss([.20, .20, .17]), bars: 3, seed: 51, lintel: { ...stone([.44, .41, .37]), h: .2 }, door: gloss(TIMBER), roof: { kind: 'gable', gable: .3, pitch: 1.02, over: .4, tint: [.42, .34, .33] }, chimneys: [stack(-5.0, .6, { w: .9, d: 1.3, h: 1.1, pots: 4, tint: [.42, .33, .31] }), stack(5.0, -1.4, { w: .8, d: 1.0, h: .9, pots: 3, tint: [.42, .33, .31] })] };
  return whole(plan, look, (s, q) => {
    doorstep(s, { x: .3, z: z + .3, w: 2.1, d: .8, h: .16, tint: white ? [.62, .62, .58] : [.42, .39, .35] }, q); downpipe(s, { x: -5.3, z, y1: 5.0, eave: white ? .1 : .34, tint: LEAD }, q); downpipe(s, { x: 1.2, z: -z, nz: -1, y1: 5.0, eave: white ? .1 : .34, tint: LEAD }, Math.max(q, 1));
    if (white) {
      // slabs that run round it like decks, a drum of a staircase window, a rail on its roof
      const C = { tint: times(WHITE, .92) }; if (q < 2) { s.add(slat(9.6, .14, .95, true), 'render', { at: [.3, 2.36, z + .46], ...C }); s.add(tube([[-4.2, 0, z + .8, .045], [-4.2, 2.38, z + .8, .045]], q ? 4 : 8, { cap: false }), 'iron', { tint: [.5, .52, .5] }); band(s, plan, 0, { y: 3.18, h: .07, out: .03, layer: 'paint', tint: [.16, .24, .24] }, q); band(s, plan, 0, { y: 4.92, h: .07, out: .03, layer: 'paint', tint: [.16, .24, .24] }, q); }
      if (!q) for (const y of [6.15, 6.4]) s.add(tube([[-5.4, y, z - .1, .02], [5.4, y, z - .1, .02], [5.4, y, -1, .02]], 4, { cap: false }), 'iron', { tint: [.6, .62, .6] }); return;
    }
    gablet(s, q, { x: 3.4, z: z + .06, w: 4.3, y: 4.96, rise: 2.95, back: z - 3.05, foot: z - .1, tile: [.42, .34, .33], wall: wallOf([.50, .46, .37], 'render'), boards: [.09, .075, .07], trim: [.18, .17, .15], over: .34 });
    clad(s, plan, q, { which: [2, 3], y0: 2.7, y1: 5.2, layer: 'slate', tint: [.42, .31, .29] });
    // the porch, as deep as a cupboard
    gablet(s, q, { x: .3, z: z + 1.5, w: 2.1, y: 2.35, rise: 1.25, back: z - .02, foot: z - .02, tile: [.42, .34, .33], wall: wallOf([.36, .33, .27], 'render'), boards: null, trim: [.18, .17, .15], over: .2 }); if (q < 2) { for (const e of [-1, 1]) { s.add(slat(.18, 2.35, .18, true), 'planks', { at: [.3 + e * .92, 0, z + 1.36], tint: TIMBER }); s.add(slat(.1, 1.0, 1.3, true), 'brick', { at: [.3 + e * .98, 0, z + .68], tint: times(BLACK, .9) }); } }
  });
}

/* ---------------------------------------------------------------- the link house */
const LINK = {
  clos_link: { wall: wallOf([.92, .72, .52]), seed: 61, upper: { layer: 'planks', tint: [.30, .20, .13], cross: true }, tile: [.42, .38, .38], trim: gloss([.70, .69, .63]) },
  clos_link_b: { wall: wallOf([.58, .44, .39]), seed: 67, upper: { layer: 'planks', tint: [.72, .71, .64], cross: true }, tile: [.50, .33, .28], trim: gloss([.30, .19, .12]) }
};
function link(id) {
  const plan = H(id), L = LINK[id], look = { ...FRAME, ...L, bars: 2, foot: null, door: gloss([.25, .15, .1]), roof: { kind: 'gable', gable: .16, pitch: .44, over: .4, tint: L.tile }, chimneys: [stack(-2.4, -.4, { w: .55, d: .55, h: .6, pots: 1, tint: times(L.wall.tint, .8) })] }, z = plan.d / 2;
  return whole(plan, look, (s, q) => {
    clad(s, plan, q, { ...L.upper, which: [0, 1], y0: 2.62 }); doorstep(s, { x: 1.6, z: z + .3, w: 1.4, d: .7, h: .1, tint: [.5, .49, .46] }, q); downpipe(s, { x: 3.3, z, y1: 5.0, eave: .34, tint: [.3, .3, .3] }, q); aerial(s, { x: -2.4, y: 7.4, z: -.4, yaw: id === 'clos_link' ? .4 : 2.8, h: 1.2 }, q);
    // the porch's slab runs on over the car port to the neighbour's wall
    const F = look.trim.tint; if (q === 2) { s.add(slat(5.4, .3, 7), 'paint', { at: [3.8, 2.36, .75], tint: times(F, .8) }); return; }
    s.add(slat(3.15, .1, 7.0, true), 'planks', { at: [5.0, 2.36, .75], tint: [.40, .34, .28] }); s.add(slat(3.15, .28, .06, true), 'paint', { at: [5.0, 2.32, 4.27], tint: F }); s.add(slat(2.9, .1, 1.05, true), 'planks', { at: [2.05, 2.36, z + .5], tint: [.40, .34, .28] }); s.add(slat(2.95, .28, .06, true), 'paint', { at: [2.05, 2.32, z + 1.02], tint: F });
    s.add(slat(.1, 2.36, .1, true), 'paint', { at: [6.35, 0, 3.9], tint: F }); s.add(slat(.1, 2.36, .1, true), 'paint', { at: [.75, 0, z + .95], tint: F });
    // at its back a boarded store, half a bicycle's worth of junk before it, an oil stain where the car stood
    s.add(turned(slat(2.95, 2.3, .06, true)), 'planks', { at: [5.0, .02, -2.6], tint: [.44, .36, .28] }); if (!q) { s.add(slat(.8, 1.95, .03), 'paint', { at: [4.5, .04, -2.555], tint: times(F, .6) }); s.add(cylinder(.3, .9, 8), 'iron', { at: [6.0, 0, -2.1], tint: [.42, .44, .42] }); s.add(box(.5, .4, .4, .01), 'planks', { at: [5.4, 0, -2.2], rot: [0, .2, 0], tint: [.5, .42, .32] }); const o = blank(); face(o, Array.from({ length: 9 }, (_, i) => { const a = i / 9 * PI * 2; return [5.05 + Math.sin(a) * .7 * (1 + .2 * Math.sin(i * 5)), .02, 1.2 + Math.cos(a) * .9]; }).reverse()); if (o.n[1] < 0) { o.i.reverse(); o.n = o.n.map(v => -v); } s.add(o, 'paint', { tint: [.02, .02, .022] }); }
  });
}

/* ---------------------------------------------------------------- rooms, and what glows in the windows */
// (what stands on legs an inch thick is thinned with more care than a sofa: else its legs go first)
const THIN = /^(chair|chair_down|stool|table|table_small|table_laid|clothes_horse|coat_hooks|lamp_standard|cot|doll|teapot|plates|pans|frames|bucket)$/;
function inside(id, v, a, b) {
  const plan = H(id), look = { ...FRAME, bars: 2, trim: gloss([.60, .56, .46]), papers: b ? two(HOMES[a], HOMES[b]) : a, seed: v.charCodeAt(0) };
  const l = rooms(plan, look, (s, p, q) => { const pl = b ? { ...p, lamps: [1, -1].flatMap(m => [{ x: m * 2.2, y: 2.1, z: 2.1 }, { x: m * 3.4, y: 2.1, z: -1.8 }]) } : p;
    slim(s, [.013, .09, .2][q], .05); for (const thin of [true, false]) { const f = new Shape(); St.furnish(f, { ...pl, insides: { [v]: pl.insides[v].filter(e => THIN.test(e.stuff) === thin) } }, q, v, { lights: thin }); s.join(slim(f, thin ? [.011, .05, .3][q] : [.038, .12, .3][q])); } }); return done(l, { reach: 1, dark: .45, rays: 24 });
}
const bed = t => ({ lining: paper(t, 47, .5), floor: { layer: 'carpet', tint: [.36, .26, .26] } }), bath = t => ({ lining: wash([.70, .72, .64], .8), dado: { h: 1.3, layer: 'lino', tint: t }, floor: { layer: 'lino', tint: [.30, .33, .32] } });
const BUNGS = { a: { ...HOMES.three, front: front('sage', 41, [.38, .24, .18]), bed: bed('rose'), bath: bath([.80, .56, .52]) }, b: { ...HOMES.two, front: front('cream', 44, [.24, .28, .22]), bed: bed('blue'), bath: bath([.52, .68, .60]) } };
const VILLA = { hall: hall('green', 52, [.30, .13, .11]), dining: front('plum', 54, [.28, .12, .10]), front: front('tan', 58, [.20, .22, .16]), kitchen: HOMES.one.kitchen, bath: bath([.36, .46, .44]) };
// o.sides: which halves of a pair are at home; o.over: the bay upstairs glows as well.
function lights(id, seed, o = {}) {
  const plan = o.plan || H(id), sides = new Set(plan.lamps.map(l => Math.sign(l.x))), odd = rng(seed * 13), all = o.all || plan.w < 13, l = lit(plan, FRAME, { seed, stands: .14, tv: .1, which: (k, h, up) => (all || sides.has(Math.sign(h[0]))) && (!up || o.full || odd() < .5), ...o }), near = l[0], far = l[2];
  for (const b of plan.over || []) if (sides.has(Math.sign(b.mid)) && o.over !== false) {
    const a = b.w / 2, c = b.cant, Z = plan.d / 2, r = [[[-a, 0], [-a + c, b.out]], [[-a + c, b.out], [a - c, b.out]], [[a - c, b.out], [a, 0]]], T = [1, .58, .30];
    for (const [p, e] of r) { const len = Math.hypot(e[0] - p[0], e[1] - p[1]), yaw = -Math.atan2(e[1] - p[1], e[0] - p[0]), at = [b.mid + (p[0] + e[0]) / 2 - Math.sin(-yaw) * 0, b.sill + .04, Z + (p[1] + e[1]) / 2 - .035], n = Math.max(2, Math.round(len / .14)), m = blank(); for (let i = 0; i < n; i++) { const u0 = -len / 2 + len * i / n, u1 = u0 + len / n, h = b.head - b.sill - .06; face(m, [[u0, 0, 0], [u1, 0, 0], [u1, h, 0], [u0, h, 0]]); } const w = put(m, { at, rot: [0, yaw, 0] }); near.add(w, 'carpet', { tint: T, glow: (x, y) => .42 * (.75 + .25 * Math.sin(x * 38)) * (.6 + .4 * smooth(b.sill, b.head, y)) }); }
    far.add(pane(b.w - c * 1.3, b.head - b.sill), 'paint', { at: [b.mid, b.sill, Z + b.out + .03], tint: T, glow: .34 });
  }
  St.glowShades(near, { ...plan, lamps: plan.lamps.filter(q => !q.bare) }); const mid = new Shape().join(near); slim(near, .012, .2); return [near, slim(mid, .06, .16), far];
}
// Every curtain of the house drawn, and somebody's lamp behind them: for the close where all of them are.
// (cloth right across: in a plan whose windows are not `open`, which would leave the middle of each to look in at)
const drawn = id => { const p = H(id); return lights(id, 5, { plan: { ...p, out: p.out.map(w => [...w.slice(0, 5), w[5].map(o => o[4] === 'open' ? [...o.slice(0, 4), 'pane'] : o)]) }, all: true, full: true, stands: 0, tint: [.74, .40, .17], which: () => 'curtains' }); };

const parts = {
  ...Object.fromEntries(Object.keys(SEMI).map(id => [id, () => semi(id)])), ...Object.fromEntries(Object.keys(PAIR).map(id => [id, () => pair(id)])), ...Object.fromEntries(Object.keys(BUNG).map(id => [id, () => bungalow(id)])), clos_villa: () => villa('clos_villa'), clos_villa_b: () => villa('clos_villa_b'), clos_link: () => link('clos_link'), clos_link_b: () => link('clos_link_b'),
  clos_semi_in_a: () => inside('clos_semi', 'a', 'one', 'two'), clos_bung_in_a: () => inside('clos_bung', 'a', BUNGS.a), clos_bung_in_b: () => inside('clos_bung', 'b', BUNGS.b), clos_villa_in_a: () => inside('clos_villa', 'a', VILLA), clos_link_in_a: () => inside('clos_link', 'a', HOMES.four),
  clos_semi_lit_a: () => lights('clos_semi', 3), clos_semi_b_lit_a: () => lights('clos_semi_b', 12), clos_semi_c_lit_a: () => lights('clos_semi_c', 17), clos_pair_lit_a: () => lights('clos_pair', 4), clos_pair_b_lit_a: () => lights('clos_pair_b', 6),
  clos_bung_lit_a: () => lights('clos_bung', 21), clos_bung_b_lit_a: () => lights('clos_bung_b', 26), clos_bung_c_lit_a: () => lights('clos_bung_c', 23, { which: (k, h) => h[0] > 2 && k < 3 }), clos_villa_lit_a: () => lights('clos_villa', 31, { full: true, stands: 0, which: () => 'net' }), clos_villa_b_lit_a: () => lights('clos_villa_b', 35, { full: true }), clos_link_lit_a: () => lights('clos_link', 41), clos_link_b_lit_a: () => lights('clos_link_b', 46),
  clos_bung_drawn: () => drawn('clos_bung'), ...gardens
};
await build(parts);
