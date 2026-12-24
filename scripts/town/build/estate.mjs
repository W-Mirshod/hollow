// The Folded Town's estate: slabs made of bays, a tower, patio houses, the community room. Plans and sizes:
// public/town/parts-estate.js. Tools: ../house.mjs (what is walked through is cut from the plan by it), ../../plain/kit.mjs.
//   PLAIN_REALM=town node scripts/town/build/estate.mjs [esta_a 'esta_tower*' ...]
// How such a block is built (cross-wall construction, 1960 to 1975): concrete walls every few metres, floors between them, and
// everything else a light panel hung in the frame. So upstairs are only planes: a coloured panel, a band of windows, a slab's
// edge, repeated; the depth of the decks and balconies, not detail, makes the picture.
import { Shape, box, put, face, extrude, tube, cylinder, lathe, normals, split, build, rng, fbm, smooth, lerp, clamp } from '../../plain/kit.mjs';
import { Town, shell, rooms, lit, done, skin, reveal, onWall, weathered, aged, slat, pane, framed, turned, leafShape, downpipe } from '../house.mjs';
import { furnish, glowShades } from '../stuff.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), P = Town(); require('../../../public/town/parts-estate.js');
const H = id => P.HOUSES.get(id), PI = Math.PI, times = (a, k) => a.map(v => v * k), blank = () => ({ p: [], n: [], uv: [], i: [] }), gloss = t => ({ layer: 'paint', tint: t }), pick = (r, l) => l[Math.floor(r() * l.length)];
const UP = 2.75, TOP = 11;                                     // from floor to floor; the roof's edge

/* ---------------------------------------------------------------- colours */
const CONC = [.66, .66, .61], DARKC = [.42, .43, .41], BITUMEN = [.10, .105, .11], DOORS = [[.09, .19, .27], [.40, .22, .05], [.27, .055, .04], [.10, .17, .11], [.52, .47, .34], [.16, .13, .11]];
const SKIN = {
  1: { wall: { layer: 'render', tint: [.72, .68, .57] }, deck: { layer: 'render', tint: [.80, .77, .66] }, front: { layer: 'render', tint: [.54, .53, .48] }, panel: [.13, .25, .32], panel2: [.44, .47, .44], trim: [.60, .60, .54], seed: 3 },
  2: { wall: { layer: 'brick', tint: [.56, .42, .36] }, deck: { layer: 'render', tint: [.66, .60, .46] }, front: { layer: 'paint', tint: [.46, .31, .11] }, panel: [.33, .10, .055], panel2: [.50, .42, .27], trim: [.50, .47, .38], seed: 11 }
};
const GLASS = [.8, .9, 1], stain = (t, seed = 1, h = 12) => weathered(t, { h, seed, foot: .3, soot: .25 });
// Rain over a panel: dark at its foot and in runs from its upper edge. y0, h: where it hangs.
const washed = (t, y0, h, seed = 1) => (x, y, z) => { const v = clamp((y - y0) / h), n = fbm((x + z) * 2.4, y * .3, seed, seed, 2), k = .82 + .2 * n - .3 * smooth(.5, 1, v) * smooth(-.1, .5, n) - .16 * (1 - smooth(0, .25, v)); return times(t, k); };

/* ---------------------------------------------------------------- a bay of a slab */
const wx = (z, side) => (u, y, o = 0) => onWall('x', z, u, y, side, o);      // places on a wall along x whose face is at z
// The front of a frame and nothing of its depth: for windows nobody comes near.
const rim = (w, h, f) => { const m = framed(w, h, f, .02), o = blank(), keep = m.i.filter((v, k) => { const t = k - k % 3; return m.n[m.i[t] * 3 + 2] > .9; }), map = new Map(); for (const v of keep) { if (!map.has(v)) { map.set(v, o.p.length / 3); for (let j = 0; j < 3; j++) { o.p.push(m.p[v * 3 + j]); o.n.push(m.n[v * 3 + j]); } o.uv.push(m.uv[v * 2], m.uv[v * 2 + 1]); } o.i.push(map.get(v)); } return o; };
// A window hung on a face: frame, bars (upright only), glass. From afar the light frame round dark glass.
function win(s, q, on, u, y, w, h, T, bars = 1) {
  if (q === 2) { s.add(pane(w, h), 'glass', { ...on(u, y, .02), tint: GLASS }); return; }
  if (q) { s.add(pane(w, h), 'paint', { ...on(u, y, .008), tint: times(T, .85) }); const n = bars + 1, g = (w - .06 * (n + 1)) / n; for (let i = 0; i < n; i++) s.add(pane(g, h - .12), 'glass', { ...on(u - w / 2 + .06 + g / 2 + i * (g + .06), y + .06, .016), tint: GLASS }); return; }
  s.add(framed(w, h, .06, .06), 'paint', { ...on(u, y, .03), tint: T }); for (let i = 1; i <= bars; i++) s.add(slat(.05, h - .12, .05), 'paint', { ...on(u - w / 2 + w * i / (bars + 1), y + .06, .028), tint: T });
  s.add(pane(w - .06, h - .06), 'glass', { ...on(u, y + .03, .014), tint: GLASS });
}
// A door on a deck: frame, flush leaf, a pane over the lock, a letter flap.
function flatDoor(s, q, on, u, y, tint, glazed) {
  if (q === 2) { s.add(pane(.95, 2.05), 'paint', { ...on(u, y, .02), tint: times(tint, .8) }); return; }
  if (q) { s.add(pane(1.06, 2.12), 'paint', { ...on(u, y, .008), tint: [.5, .49, .43] }); s.add(pane(.88, 2.02), 'paint', { ...on(u, y, .016), tint }); return; }
  s.add(framed(1.06, 2.14, .08, .07), 'paint', { ...on(u, y - .02, .035), tint: [.52, .51, .45] }); s.add(split(pane(.9, 2.02), 1.1), 'paint', { ...on(u, y, .02), tint: (px, py) => times(tint, .7 + .35 * smooth(0, .7, py - y)) });
  if (glazed) { s.add(framed(.5, .62, .04, .03), 'paint', { ...on(u, y + 1.25, .03), tint: times(tint, 1.3) }); s.add(pane(.44, .56), 'glass', { ...on(u, y + 1.28, .028), tint: GLASS }); } else for (let i = 0; i < 3; i++) s.add(pane(.52, .13), 'glass', { ...on(u, y + 1.15 + i * .26, .026), tint: GLASS });
  s.add(slat(.26, .06, .02), 'iron', { ...on(u, y + .92, .03), tint: [1.2, 1.05, .7] });
}
const DECKS = [{ d: [-3.35, 3.35], w: [[-1.45, 1.7, 1.02, 2.15], [1.45, 1.7, 1.02, 2.15]] }], FACE = 4.1, EDGE = 5.5, BACK = -3.99;
const ribbon = k => [-1, 1].flatMap(e => [0, 1, 2].map(i => [e * 2.25 + (i - 1) * 1.42, 1.32, k * UP + .95, k * UP + 2.28, e, i]));      // the back's windows: two homes a deck, three lights each

function upstairs(s, q, id) {
  const two = id.endsWith('2'), K = SKIN[two ? 2 : 1], b = id.startsWith('esta_b'), r = rng(K.seed * 7 + (b ? 5 : 0)), F = wx(FACE, 1), W = K.deck.tint;
  const quad = (x0, x1, y, z0, z1, up, layer, tint, n = 1) => { for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i / n), c = lerp(x0, x1, (i + 1) / n), m = blank(), f = [[a, y, z1], [c, y, z1], [c, y, z0], [a, y, z0]]; face(m, up ? f : f.reverse(), [0, 0, 1]); s.add(m, layer, { tint }); } };
  /* the front: three decks */
  if (q === 2) s.add(skin('x', 0, -4.5, 4.5, UP, TOP, 1, FACE, [], 99), K.deck.layer, { tint: times(W, .6) });
  for (let k = 1; k <= 3; k++) {
    const y = k * UP, soot = (x, yy) => times(W, (.74 + .24 * smooth(2.4, 1, yy - y)) * (1 + .14 * fbm(x * .9, yy, k, K.seed + k, 2)));
    if (q < 2) s.add(skin('x', 0, -4.5, 4.5, y, y + 2.55, 1, FACE, [], q ? 99 : 1.5), K.deck.layer, { tint: q ? times(W, .82) : soot });
    for (const u of DECKS[0].d) flatDoor(s, q, F, u, y, pick(r, DOORS), r() < .5); for (const [u, w, lo, hi] of DECKS[0].w) win(s, q, F, u, y + lo, w, hi - lo, K.trim, 1);
    if (q < 2) quad(-4.5, 4.5, y, FACE, EDGE - .05, true, 'concrete', [.36, .37, .36], q ? 1 : 3); quad(-4.5, 4.5, y - .22, FACE, EDGE, false, 'render', q === 2 ? [.25, .25, .23] : (x, yy, z) => times([.62, .62, .56], .7 + .4 * smooth(-.3, .5, fbm(x * .8, k, z, 9, 2))), q ? 1 : 3);
    // the edge of the slab, and the parapet: panels with a gap between, one of them put right with boards
    const E = wx(EDGE - .1, 1); s.add(q === 2 ? pane(9, .3) : slat(9, .3, .2), 'concrete', { ...E(0, y - .24, q === 2 ? .1 : 0), tint: washed(CONC, y - .24, .3, k) });
    if (q === 2) s.add(pane(9, 1.02), K.front.layer, { ...E(0, y + .06, .1), tint: K.front.tint }); else if (q) s.add(slat(9, 1, .08, true), K.front.layer, { ...E(0, y + .06, .04), tint: times(K.front.tint, .95) });
    else for (let i = 0, bad = Math.floor(r() * 14); i < 6; i++) { const u = -3.75 + i * 1.5; if (i === bad) { for (let j = 0; j < 4; j++) s.add(slat(1.6, .19, .03, true), 'planks', { ...E(u, y + .08 + j * .235, .04), tint: times([.62, .52, .40], .8 + r() * .4) }); continue; } s.add(slat(1.45, .98, .08, true), K.front.layer, { ...E(u, y + .06, .04), tint: washed(times(K.front.tint, .9 + r() * .2), y, 1.05, i + k * 7) }); }
    if (q < 2) s.add(slat(9, .07, .18, true), 'concrete', { ...E(0, y + 1.05, .03), tint: times(CONC, .95) });
    if (!q) {
      for (const u of [-.18]) s.add(lathe([[.115, 0], [.09, .06], [0, .085]], 7), 'paint', { at: [u + .18, y + 2.2, FACE], rot: [PI / 2, 0, 0], tint: [.5, .48, .4] });
      // what people keep on a deck; a rug over the parapet, never taken in
      const v = r(); if (v < .45) { const u = -3 + r() * 6, w = .8 + r() * .5, h = .55 + r() * .4, c = pick(r, [[.36, .13, .09], [.18, .25, .22], [.44, .35, .18], [.36, .34, .32]]), m = blank(); for (const [z, d] of [[.125, 1], [-.01, -1]]) { const f = [[-w / 2, -h, z], [w / 2, -h - .05, z], [w / 2, 0, z], [-w / 2, 0, z]]; face(m, d > 0 ? f : f.reverse()); } s.add(m, 'carpet', { ...E(u, y + 1.13, .0), tint: c }); s.add(slat(w, .02, .2), 'carpet', { ...E(u, y + 1.12, .05), tint: c }); }
      if (v > .3) { const u = pick(r, [-2.55, 2.55]); s.add(cylinder(.13, .24, 6, { top: .16 }), 'brick', { at: [u, y, 4.35], tint: [.8, .45, .32] }); for (let i = 0; i < 4; i++) s.add(tube([[0, 0, 0, .012], [(r() - .5) * .3, .3 + r() * .3, (r() - .5) * .25, .004]], 3, { cap: false }), 'bark', { at: [u, y + .2, 4.35], tint: [.4, .36, .3] }); }
    }
  }
  s.add(q === 2 ? pane(.24, TOP) : slat(.24, TOP + .02, .3, true), 'concrete', { at: [-4.5, 0, 5.62 + (q === 2 ? .15 : 0)], tint: q === 2 ? times(CONC, .85) : stain(CONC, 5) });      // the frame's column; the last one stands with the end wall
  if (q < 2) for (let k = 1; k <= 3; k++) s.add(slat(.22, .28, 1.4, true), 'concrete', { at: [-4.5, k * UP - .5, 4.8], tint: times(CONC, .7) });
  /* the back: panels and windows between the cross walls */
  const B = wx(BACK, -1), side = b ? -1 : 1;
  if (q === 2) s.add(skin('x', 0, -4.5, 4.5, UP, TOP, -1, -BACK, [], 99), 'paint', { tint: times(K.panel, .9) });
  for (const x of [-4.5, 0]) s.add(q === 2 ? put(pane(.3, TOP - UP), { rot: [0, PI, 0] }) : slat(x ? .3 : .2, TOP - UP, .34), 'concrete', { at: [x, UP, q === 2 ? -4.34 : -4.17], rot: q === 2 ? [0, 0, 0] : [0, PI, 0], tint: q === 2 ? times(CONC, .85) : stain(CONC, 8) });
  for (let k = 0; k <= 3; k++) {
    const y = k * UP; s.add(q === 2 ? pane(9, .42) : slat(9, .42, .26), 'concrete', { ...B(0, y + 2.33, q === 2 ? .3 : .13), tint: q === 2 ? times(CONC, .85) : washed(CONC, y + 2.33, .42, k + 3) }); if (!k) continue;
    if (q === 2) { s.add(pane(8.9, 1.38), 'glass', { ...B(0, y + .93, .03), tint: GLASS }); continue; }
    for (const e of [-1, 1]) {
      const cx = e * 2.25, own = r() < .22 ? K.panel2 : K.panel, loggia = e === side;
      if (q) s.add(pane(4.3, .93), 'paint', { ...B(cx, y, 0), tint: own }); else for (let i = 0; i < 3; i++) if (!(loggia && i === 1)) s.add(split(pane(1.4, .93), 1), 'paint', { ...B(cx + (i - 1) * 1.42, y, 0), tint: washed(times(own, .85 + r() * .3), y, .95, i + k * 5) });
      s.add(pane(4.3, 1.4), 'paint', { ...B(cx, y + .93, .002), tint: times(K.trim, .7) });
      for (let i = 0; i < 3; i++) {
        const u = cx + (i - 1) * 1.42;
        if (loggia && i === 1) { if (!q) s.add(framed(.95, 2.2, .07, .07), 'paint', { ...B(u, y + .02, .035), tint: K.trim }); s.add(pane(q ? .95 : .85, 2.08), 'glass', { ...B(u, y + .1, .014), tint: GLASS }); continue; }
        if (q) s.add(pane(1.28, 1.26), 'glass', { ...B(u, y + 1, .01), tint: GLASS }); else { s.add(k > 1 ? rim(1.42, 1.4, .06) : framed(1.42, 1.4, .06, .07), 'paint', { ...B(u, y + .93, k > 1 ? .05 : .035), tint: K.trim }); s.add(pane(1.32, 1.3), 'glass', { ...B(u, y + .98, .012), tint: GLASS }); if ((i + k) % 3 === 0) s.add(slat(.05, 1.28, .05), 'paint', { ...B(u + .3, y + .99, .03), tint: K.trim }); }
      }
      if (loggia) balcony(s, q, B, cx, y, K, b, r, k);
    }
  }
  /* the roof: a deep edge over the top deck, felt, a vent or two */
  const RY = TOP - .12; s.add(q === 2 ? pane(9, .62) : slat(9, .62, .18), 'concrete', { at: [0, RY, q === 2 ? 5.76 : 5.67], tint: washed(CONC, RY, .62, 21) }); s.add(q === 2 ? pane(9, .55) : slat(9, .55, .16), 'concrete', { at: [0, RY + .07, q === 2 ? -4.42 : -4.34], rot: [0, PI, 0], tint: washed(CONC, RY, .6, 23) });
  if (q < 2) quad(-4.5, 4.5, RY, FACE, 5.6, false, 'render', [.42, .42, .38], q ? 1 : 3); quad(-4.5, 4.5, TOP + .3, -4.3, 5.6, true, 'earth', BITUMEN.map(v => v * 1.6), q ? 1 : 3);
  if (!q) { for (const [x, z, h] of [[-2.6, 1, .7], [2.2, -1.4, .5]]) s.add(cylinder(.09, h, 6), 'iron', { at: [x, TOP + .3, z], tint: [.4, .4, .4] }); s.add(slat(1.3, .5, .9, true), 'concrete', { at: [.8, TOP + .3, 2], tint: DARKC }); }
  downpipe(s, { x: -.02, z: -4.34, nz: -1, y1: TOP - .1, eave: .1, tint: [.32, .33, .32] }, q);
  // (nobody lives upstairs: one floor for the moon's shadow to fall on, or it shines through the ceiling below)
  const U = blank(); face(U, [[-4.45, 3.15, -3.95], [4.45, 3.15, -3.95], [4.45, 3.15, 4.05], [-4.45, 3.15, 4.05]]); s.add(U, 'render', { tint: [.1, .1, .1] });
  for (const e of [-1, 1]) { const m = blank(), x = e * 4.36, f = [[x, 0, 4], [x, 0, -4], [x, 2.6, -4], [x, 2.6, 4]]; face(m, e > 0 ? f.reverse() : f); s.add(m, 'render', { tint: [.16, .15, .13] }); }
}
function balcony(s, q, B, cx, y, K, open, r, k) {
  const w = 3.1, d = 1.12, on = (u, yy, o) => B(cx + u, yy, o + .12); s.add(slat(w, .17, d, true), 'concrete', { ...on(0, y - .13, d / 2), tint: times(CONC, .9) }); if (!q) { const m = blank(); face(m, [[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 0, d], [-w / 2, 0, d]]); s.add(m, 'render', { ...on(0, y - .13, 0), tint: [.4, .4, .37] }); }
  if (!open || q) { s.add(slat(w, .95, .06, true), q && open ? 'paint' : K.front.layer, { ...on(0, y + .08, d - .03), tint: open ? times(K.panel2, .8) : washed(times(K.front.tint, 1.05), y, 1, k) }); for (const e of [-1, 1]) s.add(slat(.06, .95, d - .06, true), K.front.layer, { ...on(e * (w / 2 - .03), y + .08, d / 2), tint: times(K.front.tint, .9) }); }
  else { for (let i = 0; i < 5; i++) s.add(tube([[-w / 2, 0, d - .04, .016], [w / 2, 0, d - .04, .016]], 4, { cap: false }), 'iron', { ...on(0, y + .24 + i * .2, 0), tint: [.55, .56, .54] }); for (const e of [-1, 1]) s.add(slat(.05, 1.05, d - .02, true), 'paint', { ...on(e * (w / 2), y + .02, d / 2), tint: times(K.panel2, .8) }); }
  if (q || k === 2 && !open) return;
  // washing: it was hung out one evening
  let u = -w / 2 + .2; const line = y + (open ? 2.08 : 1.75); s.add(tube([[-w / 2, 0, 0, .006], [w / 2, 0, 0, .006]], 3, { cap: false }), 'iron', { ...on(0, line, d - .22), tint: [.6, .6, .6] });
  while (u < w / 2 - .5) { const cw = .35 + r() * .55, h = .5 + r() * (open ? .75 : .45), c = pick(r, [[1.25, 1.2, 1.05], [1.05, .95, .75], [.55, .24, .18], [.36, .46, .52], [.95, .8, .5]]); if (r() < .8) { const m = blank(), n = 3; for (let i = 0; i < n; i++) { const a = i / n - .5, e = (i + 1) / n - .5, za = .05 * Math.sin(i * 2.1), zb = .05 * Math.sin((i + 1) * 2.1), f = [[a * cw, -h, za], [e * cw, -h, zb], [e * cw, 0, 0], [a * cw, 0, 0]]; face(m, f); face(m, f.slice().reverse()); } s.add(m, 'cloth', { ...on(u + cw / 2, line, d - .22), tint: c, sway: (x, yy) => .3 * smooth(line, line - h, yy) }); } u += cw + .08; }
}
const lookOf = K => ({ wall: K.wall, foot: { layer: 'concrete', tint: DARKC, h: .28 }, trim: gloss(K.trim), frame: gloss(K.trim), sill: { layer: 'concrete', tint: times(CONC, .9) }, door: gloss([.2, .18, .15]), roof: { kind: 'none' }, core: [.17, .15, .12], seed: K.seed });
function bay(id) {
  const plan = H(id), K = SKIN[id.endsWith('2') ? 2 : 1], list = shell({ ...plan, storeys: 1, eaves: 2.6, out: plan.out.slice(0, 2) }, lookOf(K));
  list.forEach((s, q) => { upstairs(s, q, id); if (!q) { for (const d of plan.doors.slice(0, 1)) s.add(slat(1.2, .1, .5), 'concrete', { at: [d.x + .475, 0, 4.32], tint: DARKC }); s.add(slat(.55, .07, .4), 'carpet', { at: [plan.doors[0].x + .5, .1, 4.36], tint: [.3, .2, .12] }); } });
  return done(list, { reach: 2.2, dark: .3 });
}
// Which homes are up: by deck and side, so that a home alight shows it at its front and at its back.
function bayLit(id, seed) {
  const plan = H(id), look = lookOf(SKIN[1]), r = rng(seed * 101 + (id.startsWith('esta_b') ? 7 : 0)), how = Array.from({ length: 6 }, () => r() < .42 ? pick(r, ['curtains', 'blind', 'net', 'curtains', 'tv', 'bare']) : null); if (!how.some(Boolean)) how[2] = 'curtains';
  const up = [], home = []; for (let k = 1; k <= 3; k++) { for (const [u, w, lo, hi] of DECKS[0].w) { up.push([0, u, w - .1, k * UP + lo + .05, k * UP + hi - .05]); home.push([k, Math.sign(u)]); } for (const [u, w, lo, hi, e, i] of ribbon(k)) { if (i === 1 && e === (id.startsWith('esta_b') ? -1 : 1)) continue; up.push([1, u, w, lo, hi]); home.push([k, e]); } }
  const upper = lit({ ...plan, out: [['x', FACE + .022, -4.5, 4.5, .17, []], ['x', BACK - .02, -4.5, 4.5, .17, []]], up }, look, { seed, stands: .14, tint: [.92, .50, .18], which: k => how[(home[k][0] - 1) * 2 + (home[k][1] > 0 ? 1 : 0)] }), lower = lit({ ...plan, out: plan.out.slice(0, 2) }, look, { seed: seed + 5, stands: .1, tint: [1, .64, .3] });
  upper[0].join(lower[0]); upper[2].join(lower[2]); glowShades(upper[0], plan); return [upper[0], upper[2], upper[2]];
}
function decks() {
  return [0, 1, 2].map(q => { const s = new Shape(); for (let k = 0; k <= 3; k++) { const y = k * UP + (k ? 2.24 : 2.2); if (q === 2) s.add(pane(.34, .34), 'paint', { at: [0, y - .17, FACE + .13], tint: [1, .48, .15], glow: .28 }); else s.add(lathe([[.14, 0], [.13, .07], [.09, .12], [0, .14]], q ? 5 : 8), 'paint', { at: [0, y - (k ? .04 : 0), FACE + .02], rot: [PI / 2, 0, 0], tint: [1, .5, .16], glow: .3 }); } return s; });
}

/* ---------------------------------------------------------------- the flats inside */
// Rooms are drawn to 60 m and their third level would begin at a hundred: a floor to stand for it.
const near = (l, w, d) => { const m = blank(), t = new Shape(); face(m, [[-w / 2, .03, d / 2], [w / 2, .03, d / 2], [w / 2, .03, -d / 2], [-w / 2, .03, -d / 2]]); t.add(m, 'render', { tint: [.2, .18, .15] }); return done([l[0], l[1], t], { reach: 1, dark: .45, rays: 24 }); };
const PAPER = { orange: [.86, .50, .24], olive: [.52, .52, .32], brown: [.56, .40, .28], teal: [.36, .50, .48], cream: [.80, .72, .56], rose: [.70, .46, .40] };
const paper = (t, seed, damp = .5) => ({ layer: 'paper', tint: PAPER[t], seed, damp }), wash = (t, damp = .6) => ({ layer: 'paint', tint: t, damp }), lino = t => ({ layer: 'lino', tint: t }), pile = t => ({ layer: 'carpet', tint: t });
const HOMES = {
  esta_a_a: { hall: { lining: paper('brown', 3), floor: lino([.36, .28, .2]) }, living: { lining: paper('orange', 5), floor: pile([.30, .20, .10]), skirting: gloss([.5, .46, .38]) }, kitchen: { lining: wash([.66, .66, .48]), dado: { h: 1.2, layer: 'lino', tint: [.56, .60, .46] }, floor: lino([.52, .44, .32]) }, bath: { lining: { layer: 'lino', tint: [.50, .66, .62], damp: .9 }, floor: lino([.36, .40, .38]) }, bed: { lining: paper('rose', 9), floor: pile([.28, .22, .24]) } },
  esta_a_b: { hall: { lining: paper('olive', 13, .9), floor: lino([.30, .26, .22]) }, living: { lining: paper('teal', 15, .9), floor: pile([.22, .24, .22]), skirting: gloss([.42, .40, .34]) }, kitchen: { lining: wash([.62, .52, .34]), dado: { h: 1.2, layer: 'lino', tint: [.62, .40, .22] }, floor: lino([.36, .30, .26]) }, bath: { lining: { layer: 'lino', tint: [.62, .58, .48], damp: .9 }, floor: lino([.34, .30, .28]) }, bed: { lining: paper('cream', 19, 1), floor: { layer: 'planks', tint: [.42, .34, .26] } } },
  esta_b_a: { hall: { lining: paper('cream', 23), floor: lino([.42, .30, .20]) }, living: { lining: paper('olive', 25), floor: pile([.36, .22, .08]), skirting: gloss([.52, .48, .40]) }, kitchen: { lining: wash([.70, .62, .44]), dado: { h: 1.2, layer: 'lino', tint: [.68, .52, .24] }, floor: lino([.44, .42, .36]) }, bath: { lining: { layer: 'lino', tint: [.62, .46, .44], damp: .9 }, floor: lino([.38, .34, .32]) }, bed: { lining: paper('teal', 29), floor: pile([.24, .28, .30]) } },
  esta_b_b: { hall: { lining: paper('rose', 33, .9), floor: lino([.32, .26, .22]) }, living: { lining: paper('brown', 35, 1), floor: { layer: 'planks', tint: [.40, .32, .25] }, skirting: gloss([.40, .36, .30]) }, kitchen: { lining: wash([.54, .60, .58]), dado: { h: 1.2, layer: 'lino', tint: [.36, .48, .52] }, floor: lino([.40, .38, .34]) }, bath: { lining: { layer: 'lino', tint: [.52, .60, .46], damp: .9 }, floor: lino([.30, .32, .30]) }, bed: { lining: paper('orange', 39, .9), floor: pile([.30, .20, .16]) } },
  esta_patio_a: { living: { lining: paper('teal', 43), floor: pile([.34, .20, .10]), skirting: gloss([.5, .46, .38]) }, kitchen: { lining: wash([.68, .66, .52]), dado: { h: 1.2, layer: 'lino', tint: [.70, .46, .20] }, floor: lino([.46, .40, .32]) }, bath: { lining: { layer: 'lino', tint: [.40, .52, .56], damp: .9 }, floor: lino([.36, .36, .34]) }, bed: { lining: paper('cream', 47, .8), floor: pile([.26, .24, .20]) } }
};
function inside(id, v, tints) { const plan = H(id), look = { trim: gloss([.52, .49, .41]), skirting: null, papers: HOMES[`${id}_${v}`], seed: v.charCodeAt(0), ceiling: { layer: 'cloth', scale: .75, tint: [.92, .88, .78] } }; return near(rooms(plan, look, (s, p, q) => { if (q < 2) furnish(s, q ? { ...p, insides: { [v]: p.insides[v].filter(e => !/toilet|cups|suitcase|bucket|rug/.test(e.stuff)) } } : p, q, v, { tints }); }), plan.w - .4, id === 'esta_patio' ? 1 : plan.d - .4); }

/* ---------------------------------------------------------------- the stair tower */
const STRIP = { w: 1.6, y0: 2.95, y1: 12.9 }, TUBE = [.62, 1, .56];
// A stair window alight: tubes on every landing, the flights drawn dark behind the glass, and on one of them somebody.
function stairGlow(s, q, { z, w, y0, y1, step, who = -1, tint = TUBE }) {
  const n = Math.round((y1 - y0) / step), a = w / 2; s.add(split(pane(w, y1 - y0), q === 0 ? Math.max(step / 2, w / 2) : 99), 'paint', { at: [0, y0, z], tint, glow: q ? .2 : (x, y) => { const v = ((y - y0) / step) % 1; return .10 + .26 * smooth(.35, .95, v) + .05 * fbm(x * 2, y, 3, 5, 2); } }); if (q === 2) return;
  const dark = tint.map(v => v * .16);
  for (let k = 0; k < n; k++) { const y = y0 + k * step, d = k % 2 ? 1 : -1, m = blank(), f = [[-a, y + (d < 0 ? .46 : .02) * step, z + .005], [a, y + (d < 0 ? .02 : .46) * step, z + .005], [a, y + (d < 0 ? .13 : .57) * step, z + .005], [-a, y + (d < 0 ? .57 : .13) * step, z + .005]]; face(m, f); s.add(m, 'paint', { tint: dark, glow: .12 }); s.add(pane(w, step * .09), 'paint', { at: [0, y + step * .955, z + .005], tint: dark, glow: .1 }); if (!q) s.add(pane(w * .5, .07), 'paint', { at: [d * .12, y + step * .84, z + .007], tint: [.9, 1, .8], glow: .7 }); }
  if (who >= 0 && !q) { const B = [[-.21, 0], [.21, 0], [.24, .72], [.12, .84], [.1, .9], [.12, 1.05], [.06, 1.16], [-.06, 1.16], [-.12, 1.05], [-.1, .9], [-.12, .84], [-.24, .72]], m = blank(); face(m, B.map(([x, y]) => [x + .22, y0 + who * step + .6 + y, z + .009])); s.add(m, 'paint', { tint: [.02, .02, .02] }); }
}
function stair() {
  const plan = H('esta_stair'), look = { ...lookOf(SKIN[1]), wall: { layer: 'concrete', tint: [.60, .60, .55] }, trim: gloss([.30, .33, .32]), core: [.13, .15, .13], roof: { kind: 'flat', parapet: .35, tint: BITUMEN, layer: 'earth' } };
  const list = shell({ ...plan, eaves: 13.6, up: [[0, 0, STRIP.w, STRIP.y0, STRIP.y1, 'pane', { bars: -10 }], [1, -1, .7, 3.6, 4.5, 'pane'], [1, -1, .7, 6.4, 7.3, 'pane'], [1, -1, .7, 9.2, 10.1, 'pane']] }, look);
  list.forEach((s, q) => {
    // shuttering: the marks of the boards it was cast in, a joint at every lift
    if (q < 2) for (let k = 1; k <= 4; k++) for (const e of [-1, 1]) s.add(slat(1.44, .05, .03), 'concrete', { at: [e * 1.56, k * UP - .14, 5], tint: DARKC });
    // a canopy, a lamp under it; what the entrance is called stood here, in letters somebody took
    s.add(q === 2 ? slat(3.4, .24, 1.3) : box(3.4, .24, 1.35, q ? 0 : .02), 'concrete', { at: [0, 2.42, 5.6], tint: times(CONC, .9) }); if (q < 2) { for (const e of [-1, 1]) s.add(slat(.14, 2.42, .14, true), 'concrete', { at: [e * 1.5, 0, 6.12], tint: stain(CONC, 3) }); s.add(slat(.8, .07, .3, true), 'paint', { at: [0, 2.35, 5.5], tint: [.7, .7, .6] }); }
    if (!q) { const r = rng(4); let u = -1.35; while (u < 1.2) { const w = .1 + r() * .16; if (r() < .75) s.add(slat(w, .15, .02), 'iron', { at: [u + w / 2, 2.47, 6.285], tint: [.5, .5, .45] }); u += w + .06; } }
    // where the decks end: a wired-glass door on each
    for (const e of [-1, 1]) for (let k = 1; k <= 3; k++) { const at = [e * 2.31, k * UP, 3.9], rot = [0, e * PI / 2, 0]; if (q < 2) s.add(pane(1.0, 2.1), 'paint', { at, rot, tint: [.12, .16, .15] }); s.add(pane(.8, 1.1), 'glass', { at: [e * 2.32, k * UP + .8, 3.9], rot, tint: GLASS }); }
    // the tank room over it all, a mast with aerials that reach one way
    s.add(box(3.2, 1.7, 3.4), 'concrete', { at: [0, 13.7, -2.4], tint: q === 2 ? times(CONC, .8) : stain(times(CONC, .9), 9, 15) }); if (q < 2) { s.add(slat(3.4, .14, 3.6, true), 'concrete', { at: [0, 15.4, -2.4], tint: DARKC }); s.add(pane(.8, 1.4), 'iron', { at: [.6, 13.75, -.69], tint: [.5, .34, .26] }); mast(s, 1.7, 13.9, 1.4, 2.2, q); }
    downpipe(s, { x: 1.9, z: -5, nz: -1, y1: 13.4, eave: .1, tint: [.3, .31, .3] }, q);
  });
  return done(list, { reach: 2, dark: .32 });
}
// A mast with a dozen homes' aerials on it, all pointing at the same hill, elements standing up from their arms.
function mast(s, x, y, z, h, q = 0) {
  const T = { tint: [.6, .62, .63] }; s.add(tube([[x, y, z, .03], [x + .03, y + h, z, .024]], q ? 3 : 5, { cap: false }), 'iron', T); if (q) return;
  for (let i = 0; i < 3; i++) { const yy = y + h - .1 - i * .62, l = 1 - i * .16, c = Math.cos(.35 + i * .12), n = Math.sin(.35 + i * .12); s.add(tube([[x, yy, z, .013], [x + c * l, yy, z + n * l, .01]], 3, { cap: false }), 'iron', T); for (let j = 0; j < 6; j++) { const d = .16 + j * l * .14, g = .32 - j * .025; s.add(tube([[x + c * d, yy, z + n * d, .007], [x + c * d, yy + g, z + n * d, .005]], 3, { cap: false }), 'iron', T); } }
}
// Letter boxes on a wall: nx by ny little doors, some open, all of them full.
function letterBoxes(s, q, on, nx, ny, seed) {
  const w = .3, h = .26, r = rng(seed); s.add(slat(nx * w + .1, ny * h + .1, .16), 'paint', { ...on(0, .85, .08), tint: [.20, .24, .22] }); if (q === 2) return;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = (i - (nx - 1) / 2) * w, y = .91 + j * h, v = r(); if (q && v < .7) continue; s.add(pane(w - .03, h - .03), 'paint', { ...on(u, y, .164), tint: v < .16 ? [.02, .02, .02] : times([.52, .50, .40], .7 + r() * .5) }); if (!q && v > .16) s.add(pane(.16, .025), 'paint', { ...on(u, y + .16, .168), tint: [.03, .03, .03] }); if (!q && v > .16 && v < .34) s.add(slat(.18, .02, .16), 'cloth', { ...on(u, y + .165, .22), tint: [1.1, 1.0, .8] }); }
}
// A lift that has stood between two floors since that night: its leaves a hand's breadth apart, black behind.
function deadLift(s, q, on) {
  s.add(pane(1.16, 2.2), 'iron', { ...on(0, 0, .008), tint: [.55, .57, .56] }); s.add(pane(1, 2.04), 'paint', { ...on(0, .02, .012), tint: [.008, .008, .01] }); if (q === 2) return;
  for (const [u, w] of [[-.3, .4], [.29, .42]]) s.add(slat(w, 2.02, .03), 'paint', { ...on(u, .02, .03), tint: (x, y) => times([.30, .36, .34], .75 + .3 * smooth(0, 1.4, y)) }); if (q) return;
  s.add(slat(.6, .16, .04), 'paint', { ...on(0, 2.28, .02), tint: [.08, .08, .08] }); for (let i = 0; i < 4; i++) s.add(pane(.08, .08), 'paint', { ...on(-.21 + i * .14, 2.32, .042), tint: [.34, .30, .22] }); s.add(slat(.12, .22, .03), 'iron', { ...on(.76, 1.05, .015), tint: [.8, .8, .75] }); s.add(put(pane(.3, .22), { rot: [0, 0, .06] }), 'cloth', { ...on(-.28, 1.35, .048), tint: [1.1, 1.02, .8] });
}
function stairIn() {
  const plan = H('esta_stair'), wall = { layer: 'render', tint: [.62, .64, .52], damp: .9 }, look = { trim: gloss([.20, .25, .23]), skirting: null, papers: { lobby: { lining: wall, dado: { h: 1.35, layer: 'paint', tint: [.13, .21, .19] }, floor: { layer: 'concrete', tint: [.42, .41, .37] }, ceiling: { layer: 'render', tint: [.58, .58, .5] } } }, seed: 8 };
  return done(rooms(plan, look, (s, p, q) => {
    furnish(s, p, q, 'a', { lights: false, tints: { stairs: [.42, .42, .40] } }); letterBoxes(s, q, (u, y, o) => onWall('z', 2.1, 3.1 + u, y, -1, o), 7, 3, 5); deadLift(s, q, (u, y, o) => onWall('x', 1.35, -1.33 + u, y, 1, o));
    s.add(slat(1.2, .07, .12, true), 'paint', { at: [.1, 2.5, 3], tint: [.7, .7, .62] });
    if (q === 2) return; s.add(slat(.55, .5, .3), 'iron', { ...onWall('z', -2.1, -2.7, .8, 1, .15), tint: [.42, .40, .36] }); if (q) return; s.add(slat(.45, .06, .34), 'iron', { ...onWall('z', -2.1, -2.7, 1.3, 1, .17), tint: [.6, .56, .5] });     // the hopper of the rubbish chute
    // a tide of old rain on the wall, and paint tried out by somebody with a spray: loops, no word
    for (const [z, c] of [[-2.9, [.42, .10, .07]], [-.4, [.10, .10, .12]]]) { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([2.088, 1.35 + .22 * Math.sin(t * 13), z + (t - .5) * 1.2 + .1 * Math.cos(t * 13), .014]); } if (z < -1.9) s.add(tube(pts, 3, { cap: false }), 'paint', { tint: c }); }
  }), { reach: 1, dark: .42, rays: 24 });
}
function stairLit() { return [0, 1, 2].map(q => { const s = new Shape(); stairGlow(s, q, { z: 4.894, w: STRIP.w - .1, y0: STRIP.y0 + .05, y1: STRIP.y1 - .05, step: UP * .9, who: 2 }); s.add(slat(.78, .05, .28, true), 'paint', { at: [0, 2.33, 5.5], tint: TUBE, glow: 1 }); s.add(slat(1.1, .05, .09, true), 'paint', { at: [.1, 2.46, 3], tint: [.9, 1, .8], glow: 1 }); return s; }); }

/* ---------------------------------------------------------------- end walls and what was painted on them */
const holds = (seed, under) => (c, keep = .62) => (x, y, z) => { const n = fbm(z * .8, y * .6, 3, seed, 3), st = fbm(z * 3, y * .2, 7, seed + 5, 2), k = clamp(keep + n * .5 + st * .3 - .3 * smooth(8, 11, y) - .25 * smooth(1.2, 0, y), .03, .92); return [0, 1, 2].map(i => lerp(under[i] * .85, c[i], k)); };
function end(kind) {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), under = kind ? [.50, .38, .33] : [.66, .66, .61], layer = kind ? 'brick' : 'concrete', X = .14, on = holds(kind ? 9 : 4, under), cut = q ? 99 : 2;
    s.add(q ? slat(9.96, 11.45, .28, true) : split(slat(9.96, 11.45, .28, true), 2.2), layer, { rot: [0, PI / 2, 0], tint: q === 2 ? times(under, .8) : stain(under, 13 + (kind ? 4 : 0)) }); if (q < 2) s.add(slat(10.1, .16, .44, true), 'concrete', { at: [0, 11.4, 0], rot: [0, PI / 2, 0], tint: times(CONC, .9) });
    if (!kind && q < 2) for (let k = 1; k <= 3; k++) s.add(slat(9.96, .06, .03), 'concrete', { at: [X, k * UP - .2, 0], rot: [0, PI / 2, 0], tint: DARKC });
    if (q < 2) downpipe(s, { x: X, z: -4.5, nx: 1, nz: 0, y1: 11.2, eave: .1, tint: [.3, .31, .3] }, q);
    let lift = 0; const add = (pts, c, keep) => { lift += .003; const m = blank(); face(m, pts.map(([u, y]) => [X + .012 + lift, y, -u])); if (m.n[0] < 0) { m.p.length = m.n.length = m.uv.length = m.i.length = 0; face(m, pts.map(([u, y]) => [X + .012 + lift, y, -u]).reverse()); } s.add(split(m, cut), layer, { tint: q === 2 ? on(c, keep)(X, 5, pts[0][0]) : on(c, keep) }); };
    if (!kind) {                                               // a sun coming up behind hills, bands of it across the whole wall
      const arc = (R, r0, c, keep, n = q ? 7 : 12) => { for (let i = 0; i < n; i++) { const a = i / n * PI, b = (i + 1) / n * PI, p = (t, R1) => [-1 + Math.cos(t) * R1, 3.1 + Math.sin(t) * R1]; add([p(a, r0), p(a, R), p(b, R), p(b, r0)].map(([u, y]) => [clamp(u, -4.7, 4.7), Math.min(y, 10.9)]), c, keep); lift -= .003; } lift += .003; };
      const C = [[.95, .60, .16], [.80, .30, .10], [.44, .14, .09], [.95, .84, .56]]; arc(1.7, 0, C[3], .72); for (let i = 0; i < 4; i++) arc(2.9 + i * 1.25, 1.75 + i * 1.25, C[i % 3], .66 - i * .05);
      add([[-4.7, .5], [4.7, .5], [4.7, 2.7], [2.6, 3.5], [.6, 2.9], [-1.4, 3.7], [-3.2, 3.0], [-4.7, 3.5]], [.12, .30, .22], .7); add([[-4.7, .5], [4.7, .5], [4.7, 1.7], [1.8, 2.3], [-1.6, 1.6], [-4.7, 2.3]], [.08, .20, .28], .7);
    } else {                                                   // birds going up, the last of them without a head; nobody has asked who scraped it off
      const wing = (u, y, k, c, keep, f = 1) => { const p = (a, b) => [u + a * k * f, y + b * k]; add([p(-1.1, 1.15), p(-.35, .1), p(0, -.12), p(.32, .0), p(-.05, .55)], c, keep); add([p(.95, 1.5), p(.02, .5), p(-.1, .05), p(.3, .0)], c, keep); add([p(-.35, .06), p(-.7, -.35), p(-.05, -.14)], c, keep); if (f > 0) add([p(.28, .04), p(.3, -.12), p(.72, .02), p(.5, .16)], c, keep); };
      add([[-4.7, .4], [4.7, .4], [4.7, 10.6], [-4.7, 10.6]], [.32, .44, .46], .5); add([[-4.7, .4], [4.7, .4], [4.7, 2.2], [-4.7, 3.4]], [.62, .52, .30], .5); for (const [u, y, k] of [[-2.8, 2.9, 1.3], [-.7, 4.6, 1.15], [1.5, 5.9, 1.0], [3.1, 7.6, .85]]) wing(u, y, k, [1.1, 1.02, .82], .74); wing(1.2, 9, .75, [.10, .10, .11], .8, -1);
    }
    s.add(q === 2 ? pane(.24, TOP) : slat(.24, TOP + .02, .3, true), 'concrete', { at: [-.02, 0, 4.92 + (q === 2 ? .15 : 0)], tint: times(CONC, .9) }); return s;
  }), { reach: 1.4, dark: .5 });
}

/* ---------------------------------------------------------------- the tower */
const T = { X: 9, Z: 7.2, H: 2.7, G: 3, N: 10 };
// Its windows: [face, u, floor, width, sill, head, balcony door]. face 0 front (+z), 1 right, 2 back, 3 left.
const holes = (() => { const l = []; for (let k = 0; k < T.N; k++) { for (const u of [-3.4, 3.4]) l.push([0, u, k, 1.5]); for (const u of [-6.9, 6.9]) l.push([0, u, k, 2.6, true]); for (const f of [1, 3]) for (const u of [-4.9, -1.7, 1.7, 4.9]) l.push([f, u, k, u * (f === 1 ? 1 : -1) > 4 ? 1 : 1.8]); for (const u of [-7.1, -4.4, -1.6, 1.6, 4.4, 7.1]) l.push([2, u, k, Math.abs(u) > 3 && Math.abs(u) < 5 ? 1 : 1.9]); } return l; })();
const onFace = (f, u, y, o) => f === 0 ? onWall('x', 0, u, y, 1, T.Z + o) : f === 2 ? onWall('x', 0, u, y, -1, T.Z + o) : onWall('z', 0, u, y, f === 1 ? 1 : -1, T.X + o);
const LIT = (() => { const r = rng(91), l = new Map(), tv = new Set(); for (let k = 0; k < T.N; k++) { const mine = holes.map((h, i) => [h, i]).filter(([h]) => h[2] === k && h[3] > 1.4), at = [0, 1, 0, 3, 2, 0, 1, 3, 0, 2][k], c = mine.filter(([h]) => h[0] === at); tv.add(c[Math.floor(r() * c.length)][1]); } holes.forEach((h, i) => { if (!tv.has(i) && r() < .2) l.set(i, { c: pick(r, [[1, .62, .26], [1, .72, .38], [1, .5, .22], [1, .62, .26], [.92, .95, .6]]), g: .5 + r() * .45, split: r() }); }); return { l, tv }; })();
const deep = c => [c[0], c[1] * .84, c[2] * .62];                  // (a small bright thing far off loses its colour)
function tower() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), top = T.G + T.N * T.H, W = [.63, .62, .56], far = q === 2, r = rng(17);
    // walls: big panels of exposed stone, each cast on another day; at the ground a lobby's glass front
    const gap = [0, 2, 0, 2.55], back = [0, 1.8, 0, 2.3];
    for (const f of [0, 1, 2, 3]) {
      const half = f % 2 ? T.Z : T.X, ax = f % 2 ? 'z' : 'x', side = f === 0 || f === 1 ? 1 : -1, o = f % 2 ? T.X : T.Z;
      s.add(skin(ax, 0, -half, half, 0, T.G, side, o, f === 0 ? [gap] : f === 2 ? [back] : [], q ? 99 : 2), 'brick', { tint: far ? [.34, .27, .24] : stain([.46, .35, .31], 3 + f) });
      s.add(skin(ax, 0, -half, half, T.G, top + .9, side, o, [], q === 0 ? 2.7 : 99), 'render', { tint: far ? times(W, .84) : (x, y, z) => times(W, (.92 + .16 * fbm(x * .35 + f, y * .37, z * .35, 6, 2) - .2 * smooth(top - 6, top, y) * (.5 + .5 * fbm((x + z) * 1.4, y * .06, 2, 9, 2))) * (f === 0 ? 1 : f === 2 ? .82 : .9)) });
      if (f === 0 && !far) s.add(reveal('x', T.Z - .15, gap, -.15, .15), 'concrete', { tint: CONC }); if (f === 2 && !far) s.add(reveal('x', -T.Z + .15, back, -.15, .15), 'concrete', { tint: CONC });
    }
    // the floors' edges, and upright ribs that run the whole height
    for (let k = 0; k <= T.N; k++) for (const f of [0, 1, 2, 3]) { const half = f % 2 ? T.Z : T.X; if (far) { if (k % 2 === 0) s.add(pane(half * 2, .3), 'concrete', { ...onFace(f, 0, T.G + k * T.H - .3, .05), tint: times(CONC, .7) }); continue; } s.add(q ? pane(half * 2 + .16, .28) : slat(half * 2 + .16, .28, .1), 'concrete', { ...onFace(f, 0, T.G + k * T.H - .28, q ? .09 : .04), tint: times(CONC, k ? .82 : .7) }); }
    for (const [f, us] of [[0, [-8.92, -5.1, -1.6, 1.6, 5.1, 8.92]], [1, [-7.1, -3.3, 0, 3.3, 7.1]], [2, [-8.92, -5.7, -3, 0, 3, 5.7, 8.92]], [3, [-7.1, -3.3, 0, 3.3, 7.1]]]) for (const u of us) { if (far && Math.abs(u) < 7) continue; s.add(far ? pane(.3, top) : slat(.26, top - T.G + .9, .2), 'concrete', { ...onFace(f, u, far ? T.G : T.G, far ? .1 : .1), tint: far ? times(CONC, .8) : stain(CONC, 5, 32) }); }
    // windows
    holes.forEach(([f, u, k, w, loggia], i) => {
      const y = T.G + k * T.H + .85, h = 1.4, L = LIT.l.get(i), on = o => onFace(f, u, y, o);
      if (far) { s.add(pane(w, h), L ? 'paint' : 'glass', { ...on(.03), tint: L ? deep(L.c) : GLASS, glow: L ? L.g * .4 : 0 }); return; }
      if (q) s.add(pane(w + .14, h + .14), 'paint', { ...onFace(f, u, y - .07, .012), tint: [.46, .46, .42] }); else { s.add(k < 1 ? framed(w + .12, h + .12, .07, .07) : k < 5 ? rim(w + .12, h + .12, .07) : pane(w + .1, h + .1), 'paint', { ...onFace(f, u, y - (k < 5 ? .06 : .05), k < 1 ? .035 : k < 5 ? .06 : .004), tint: [.55, .55, .5] }); if (w > 1.4) s.add(k < 2 ? slat(.06, h, .05) : pane(.06, h), 'paint', { ...onFace(f, u + w * .16, y, k < 2 ? .03 : .055), tint: [.55, .55, .5] }); }
      if (!L) s.add(pane(w, h), 'glass', { ...on(.022), tint: GLASS }); else if (q || L.split < .3) s.add(pane(w, h), 'paint', { ...on(.022), tint: q ? deep(L.c) : L.c, glow: L.g * (q ? .45 : .7) }); else { const c = w * (L.split < .65 ? .28 : .5), d = times(L.c, .8).map((v, j) => v * [1, .72, .6][j]); for (const e of [-1, 1]) s.add(pane(c - .02, h), 'carpet', { ...onFace(f, u + e * (w - c) / 2, y, .023), tint: d, glow: L.g * .55 }); if (w - 2 * c > .05) s.add(pane(w - 2 * c, h), 'paint', { ...on(.022), tint: L.c, glow: L.g * .7 }); }
      s.add(pane(w + .12, .72), 'paint', { ...onFace(f, u, y - .8, .014), tint: times([.14, .25, .30], .75 + r() * .5) });
      if (loggia) { const z = T.Z, x = u + Math.sign(u) * .35; for (const [bw, bh, bd, bx, by, bz] of q ? [[3.1, 1.16, 1.15, 0, -.98, .57]] : [[3.1, .16, 1.15, 0, -.98, .57], [3.1, 1, .07, 0, -.82, 1.1]]) s.add(slat(bw, bh, bd, true), by < -.9 ? 'concrete' : 'render', { at: [x + bx, y + by, z + bz], tint: by < -.9 ? times(CONC, .85) : [.46, .46, .42] }); if (!q) { for (const e of [-1, 1]) s.add(slat(.07, 1, 1.05, true), 'render', { at: [x + e * 1.51, y - .82, z + .55], tint: [.4, .4, .37] }); const m = blank(); face(m, [[-1.55, 0, 1.15], [-1.55, 0, 0], [1.55, 0, 0], [1.55, 0, 1.15]]); s.add(m, 'render', { at: [x, y - .985, z], tint: [.3, .3, .28] }); if (r() < .3) { const c = pick(r, [[1.1, 1.05, .9], [.5, .22, .16], [.4, .5, .55]]), g = blank(), e = .5 + r() * .5; face(g, [[-e, -.7, 0], [e, -.7, 0], [e, 0, 0], [-e, 0, 0]]); face(g, [[e, -.7, 0], [-e, -.7, 0], [-e, 0, 0], [e, 0, 0]]); s.add(g, 'cloth', { at: [x, y + .95, z + 1], tint: c, sway: (a, b2) => .3 * smooth(y + .95, y + .3, b2) }); } } }
    });
    // the stair's glass from the lobby to the roof (dark; esta_tower_stair is the same alight)
    s.add(pane(2.3, top - T.G - .5), 'glass', { at: [0, T.G + .2, T.Z + .03], tint: GLASS }); if (!far) for (let k = 0; k < (q ? 10 : 20); k++) s.add(slat(2.3, .07, .08), 'paint', { at: [0, T.G + .2 + k * (q ? 2.65 : 1.325), T.Z + .12], tint: [.42, .43, .4] });
    // the roof: parapet, lift motors, tank, masts
    const R = blank(); face(R, [[-T.X, top + .5, T.Z], [T.X, top + .5, T.Z], [T.X, top + .5, -T.Z], [-T.X, top + .5, -T.Z]]); s.add(R, 'earth', { tint: [.2, .2, .21] }); s.add(box(7, 2.7, 5.4), 'brick', { at: [0, top + .5, -.4], tint: far ? [.34, .27, .24] : stain([.46, .35, .31], 8, 36) });
    if (!far) { s.add(slat(7.3, .2, 5.7, true), 'concrete', { at: [0, top + 3.2, -.4], tint: DARKC }); for (const [x, z, h] of [[2.9, 1.9, 2], [-2.4, -2.2, 1.6]]) mast(s, x, top + 3.3, z, h, q); s.add(cylinder(1.1, 1.5, q ? 6 : 10), 'concrete', { at: [-5.6, top + .5, 1], tint: times(CONC, .8) }); }
    // over the way in
    s.add(slat(5, .26, 2.1, true), 'concrete', { at: [0, 2.62, T.Z + 1], tint: times(CONC, .85) }); if (!far) { const m = blank(); face(m, [[-2.5, 2.62, T.Z], [2.5, 2.62, T.Z], [2.5, 2.62, T.Z + 2.05], [-2.5, 2.62, T.Z + 2.05]]); s.add(m, 'render', { tint: [.4, .4, .36] }); for (const e of [-1, 1]) s.add(slat(.2, 2.62, .2, true), 'concrete', { at: [e * 2.3, 0, T.Z + 1.85], tint: CONC }); s.add(slat(1.2, .07, .25, true), 'paint', { at: [0, 2.55, T.Z + 1], tint: [.9, 1, .8], glow: .8 }); }
    return s;
  }), { reach: 1.6, dark: .4, rays: 20 });
}
const towerTv = () => [0, 1, 2].map(q => { const s = new Shape(), r = rng(5); for (const i of LIT.tv) { const [f, u, k, w] = holes[i], y = T.G + k * T.H + .85, b = [.26, .50, .86].map(v => v * (.85 + r() * .3)); s.add(q ? pane(w, 1.4) : split(pane(w, 1.4), .8), 'paint', { ...onFace(f, u, y, .034), tint: b, glow: q ? .32 : (x, yy) => .7 - .4 * smooth(0, 1.3, yy - y) }); if (!q) for (const e of [-1, 1]) s.add(pane(w * .2, 1.4), 'carpet', { ...onFace(f, u + e * w * .4, y, .037), tint: times(b, .4), glow: .3 }); } return s; });
const towerStair = () => [0, 1, 2].map(q => { const s = new Shape(); stairGlow(s, q, { z: 0, w: 2.2, y0: 0, y1: T.N * T.H - .5, step: T.H * .981, who: 6, tint: [.66, 1, .58] }); return s; });
function towerIn() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), c = q ? 99 : 1.4, wall = q === 2 ? [.45, .46, .38] : aged([.66, .66, .54], 2.7, 4, .8), low = q === 2 ? [.12, .16, .15] : aged([.15, .23, .22], 9, 5, .2);
    const both = (ax, at, a, b, side, h = []) => { s.add(skin(ax, at, a, b, 1.3, 2.7, side, 0, h, c), 'render', { tint: wall }); s.add(skin(ax, at, a, b, 0, 1.3, side, 0, h, c), 'lino', { tint: low }); };
    both('z', -3, -1, 6.9, 1); both('z', 3, -1, 6.9, -1); both('x', 6.9, -3, 3, -1, [[0, 2, 0, 2.55]]); both('x', -1, -3, 3, 1, [[0, 1.8, 0, 2.3]]); both('z', -.9, -7.05, -1, 1); both('z', .9, -7.05, -1, -1);
    const flat = (x0, z0, x1, z1, y, up, L, t) => { const nx = q ? 1 : 3, nz = q ? 1 : 4; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = lerp(x0, x1, i / nx), b = lerp(x0, x1, (i + 1) / nx), e = lerp(z0, z1, j / nz), g = lerp(z0, z1, (j + 1) / nz), f = [[a, y, g], [b, y, g], [b, y, e], [a, y, e]], m = blank(); face(m, up ? f : f.reverse()); s.add(m, L, { tint: t }); } };
    flat(-3, -1, 3, 7.2, .03, true, 'lino', [.40, .38, .33]); flat(-.9, -7.2, .9, -1, .03, true, 'lino', [.38, .36, .32]); flat(-3, -1, 3, 7.2, 2.7, false, 'render', [.52, .52, .45]); flat(-.9, -7.2, .9, -1, 2.3, false, 'render', [.42, .42, .37]);
    for (const z of [.5, 2.3]) deadLift(s, q, (u, y, o) => onWall('z', 3, z + u, y, -1, o)); letterBoxes(s, q, (u, y, o) => onWall('z', -3, 3.4 + u, y, 1, o), 10, 4, 12);
    s.add(box(.6, .45, 1.8, q ? 0 : .02), 'concrete', { at: [-2.6, 0, 3.4], tint: [.5, .5, .46] }); if (q < 2) for (const z of [1.4, 4.6]) s.add(slat(1.3, .07, .14, true), 'paint', { at: [0, 2.6, z], tint: [.95, 1, .85], glow: z > 3 ? 1 : 0 });
    if (!q) for (let i = 0; i < 5; i++) s.add(slat(.34, .012, .24), 'cloth', { at: [-1.6 + i * .7, .035, 2 + (i * 7 % 5) * .8], rot: [0, i, 0], tint: [.95, .9, .74] }); return s;
  }), { reach: 1, dark: .45, rays: 24 });
}

/* ---------------------------------------------------------------- patio houses */
const LOW = { wall: { layer: 'brick', tint: [.60, .46, .39] }, board: [.12, .17, .15], seed: 21 };
function patio() {
  const plan = H('esta_patio'), K = LOW, list = shell(plan, { ...lookOf(SKIN[1]), wall: K.wall, core: null, seed: K.seed, trim: gloss([.56, .55, .48]) });
  list.forEach((s, q) => {
    // (behind an open door from afar: dark; and the floor and ceiling of its two parts)
    const C = [.16, .15, .12], m = blank(); for (const [x0, z0, x1, z1] of [[-4.1, .1, 4.1, 5.4], [-4.1, -5.4, -.5, .1]]) { face(m, [[x0, .015, z1], [x1, .015, z1], [x1, .015, z0], [x0, .015, z0]]); face(m, [[x0, 2.52, z0], [x1, 2.52, z0], [x1, 2.52, z1], [x0, 2.52, z1]]); } s.add(m, 'render', { tint: C }); if (q < 2) for (const w of plan.out) { const side = w[6]?.side ?? (Math.sign(w[1]) || 1); s.add(skin(w[0], w[1], w[2], w[3], 0, 2.5, -side, 0, w[5].filter(o => o[4] !== 'pane'), 99), 'render', { tint: C }); }
    // two flat roofs with deep boarded edges, one a little over the other
    for (const [x0, z0, x1, z1, y, o] of [[-4.2, 0, 4.2, 5.5, 2.78, .3], [-4.2, -5.5, -.4, 0, 2.6, .16]]) { const w = x1 - x0 + .04, d = z1 - z0 + o * 2; s.add(q === 2 ? slat(w, .34, d, true) : box(w, .34, d, 0), 'planks', { at: [(x0 + x1) / 2, y, (z0 + z1) / 2], tint: q === 2 ? times(K.board, 1.6) : washed(times(K.board, 2), y, .34, 3) }); const t = blank(); face(t, [[x0, y + .345, z1 + o], [x1, y + .345, z1 + o], [x1, y + .345, z0 - o], [x0, y + .345, z0 - o]]); s.add(t, 'earth', { tint: [.2, .2, .21] }); }
    if (q < 2) { s.add(box(.7, .9, .7), 'brick', { at: [-3.6, 3.1, 2.7], tint: [.5, .4, .35] }); s.add(slat(1.9, .5, .06), 'planks', { at: [-2.5, .72, 5.52], tint: times(K.board, 1.8) }); }
    // the court's wall, its gate standing open, a bush that has the place to itself, slabs
    const Y = 2.05, W = (w, d, x, z) => { s.add(q === 2 ? slat(w, Y, d, true) : split(slat(w, Y, d, true), q ? 99 : 2), K.wall.layer, { at: [x, 0, z], tint: q === 2 ? times(K.wall.tint, .8) : weathered(K.wall.tint, { h: 2.4, seed: 6 }) }); s.add(slat(w + .06, .07, d + .08), 'concrete', { at: [x, Y, z], tint: DARKC }); };
    W(.2, 5.5, 4.1, -2.7); W(2.8, .2, 1, -5.4); W(.8, .2, 3.8, -5.4);
    if (q === 2) return; const g = q ? new Shape().add(slat(.9, 1.8, .04, true), 'planks', { at: [.45, 0, 0], tint: times(K.board, 2) }) : new Shape(); if (!q) for (let i = 0; i < 6; i++) g.add(slat(.13, 1.75 + (i % 2) * .05, .03, true), 'planks', { at: [.08 + i * .15, .08, 0], tint: times(K.board, 1.7 + (i % 3) * .25) }); s.join(g, { at: [2.42, 0, -5.4], rot: [0, 1.35, 0] });
    const f = blank(); face(f, [[-.35, .02, 0], [4, .02, 0], [4, .02, -5.3], [-.35, .02, -5.3]]); s.add(f, 'concrete', { tint: [.42, .42, .39] }); if (q) return;
    for (const [x, z, h] of [[3.4, -1.2, .7], [3.5, -4.6, 1.0]]) { s.add(box(.8, .4, .8, .02), 'concrete', { at: [x, 0, z], tint: DARKC }); s.add(put(lathe([[.1, 0], [.42, h * .35], [.36, h * .75], [0, h]], 7), {}), 'hedge', { at: [x, .36, z], tint: [.5, .56, .42] }); }
    s.add(tube([[-.35, 2.0, -4.5, .006], [2, 1.86, -4.4, .006], [4.0, 2.0, -4.3, .006]], 3, { cap: false }), 'iron', { tint: [.6, .6, .6] }); for (const [x, w, h, c] of [[1, .8, 1.1, [1.2, 1.15, 1]], [2, .5, .7, [.5, .2, .15]], [2.8, .7, 1, [1.1, 1, .8]]]) { const c1 = blank(), p = [[x - w / 2, 1.9 - h, -4.36], [x + w / 2, 1.9 - h, -4.42], [x + w / 2, 1.9, -4.4], [x - w / 2, 1.9, -4.4]]; face(c1, p); face(c1, p.slice().reverse()); s.add(c1, 'cloth', { tint: c, sway: (a, y) => .3 * smooth(1.9, .9, y) }); }
  });
  return done(list, { reach: 1.8, dark: .32 });
}
function patioLit() { const plan = H('esta_patio'), l = lit(plan, lookOf(SKIN[1]), { seed: LOW.seed, stands: .3, which: () => true }); glowShades(l[0], plan); return [l[0], l[2], l[2]]; }

/* ---------------------------------------------------------------- the community room */
function hut() {
  const plan = H('esta_hut'), list = shell(plan, { ...lookOf(SKIN[1]), wall: { layer: 'planks', tint: [.40, .44, .38] }, foot: { layer: 'brick', tint: [.5, .4, .36], h: .55 }, trim: gloss([.60, .58, .48]), bars: 2, core: [.14, .14, .12], seed: 31, roof: { kind: 'gable', pitch: .17, over: .5, gable: .35, layer: 'earth', tint: [.24, .25, .27] } });
  list.forEach((s, q) => {
    if (q === 2) return; for (const e of [-1, 1]) s.add(slat(12.1, .2, .05, true), 'paint', { at: [0, 2.68, e * 4.2], rot: [0, e > 0 ? 0 : PI, 0], tint: [.5, .47, .36] }); s.add(slat(2.4, .12, 1.3), 'concrete', { at: [1.3, 0, 4.3], tint: DARKC });
    // a porch, a board for notices with nothing but the pins and one sheet, a lamp in a cage
    s.add(slat(2.3, .1, 1.2, true), 'planks', { at: [1.3, 2.42, 4.25], tint: [.42, .40, .32] }); for (const e of [-1, 1]) s.add(slat(.09, 2.42, .09, true), 'planks', { at: [1.3 + e * 1.05, 0, 4.75], tint: [.42, .40, .32] }); if (q) return;
    s.add(slat(1, .8, .06), 'planks', { at: [2.75, 1.15, 3.73], tint: [.5, .42, .3] }); for (const [x, y, w, h] of [[2.55, 1.5, .24, .32], [2.98, 1.3, .2, .28]]) s.add(pane(w, h), 'cloth', { at: [x, y, 3.765], tint: [1.05, 1, .8] }); s.add(cylinder(.1, .9, 7), 'iron', { at: [-4.6, 3.5, -1.6], tint: [.3, .3, .3] });
  });
  return done(list, { reach: 1.8, dark: .32 });
}
const SCREEN = { x: -5.4, y: 1.0, z: 0, w: 1.9, h: 1.5 };
function hutIn() {
  const plan = H('esta_hut'), g = { lining: wash([.62, .62, .48], .8), dado: { h: 1.15, layer: 'planks', tint: [.40, .32, .22] }, floor: { layer: 'planks', tint: [.50, .38, .26] } }, look = { trim: gloss([.50, .48, .38]), skirting: null, seed: 5, papers: { hall: g, kitchen: { lining: wash([.60, .64, .56]), floor: lino([.44, .42, .36]) }, store: { lining: wash([.48, .46, .38], 1), floor: { layer: 'planks', tint: [.36, .30, .23] } } } };
  return near(rooms(plan, look, (s, p, q) => {
    if (q === 2) return; furnish(s, p, q, 'a', { tints: { chair: [.36, .17, .07] } });
    // the screen on its stand, the projector on the trolley, chairs stacked eight high
    s.add(slat(SCREEN.w + .1, SCREEN.h + .1, .03, true), 'paint', { at: [SCREEN.x - .02, SCREEN.y - .05, 0], rot: [0, PI / 2, 0], tint: [.1, .1, .1] }); s.add(pane(SCREEN.w, SCREEN.h), 'cloth', { at: [SCREEN.x, SCREEN.y, 0], rot: [0, PI / 2, 0], tint: [1, .98, .9] });
    if (q < 2) { for (const e of [-1, 1]) s.add(slat(.03, 1, .03, true), 'iron', { at: [SCREEN.x - .02, 0, e * .7], tint: [.5, .5, .5] }); s.add(box(.34, .2, .26, .02), 'paint', { at: [1.33, .87, -.1], tint: [.22, .24, .24] }); s.add(put(cylinder(.045, .16, 7), { rot: [0, 0, PI / 2] }), 'iron', { at: [1.16, .97, -.1], tint: [.6, .6, .6] }); s.add(cylinder(.15, .06, 9), 'paint', { at: [1.36, 1.07, -.1], tint: [.12, .12, .12] }); }
    for (const [x, n] of [[-4.9, 8], [-4.2, 6]]) { const c = [.40, .18, .07]; if (q === 2) { s.add(slat(.45, n * .19 + .3, .45), 'planks', { at: [x, 0, -3.1], tint: c }); continue; } for (let i = 0; i < n; i++) { const y = i * .185, j = (i * 37 % 7 - 3) * .012; s.add(slat(.42, .04, .42, true), 'planks', { at: [x + j, y + .42, -3.1], tint: times(c, .8 + (i % 3) * .2) }); if (!q) { s.add(slat(.42, .2, .025, true), 'planks', { at: [x + j, y + .66, -3.3], tint: times(c, .9 + (i % 2) * .3) }); for (const e of i && i < n - 1 ? [] : [-1, 1]) s.add(tube([[x + j + e * .2, i ? y + .24 : 0, -2.9, .011], [x + j + e * .2, y + .43, -2.92, .011]], 3, { cap: false }), 'iron', { tint: [.5, .5, .5] }); } } }
  }), 11, 7);
}
function hutLit() {
  const plan = H('esta_hut'), l = lit(plan, lookOf(SKIN[1]), { seed: 7, tint: [.40, .44, .44], which: (k, h) => h[4] === 'open' ? true : 'net' }), C = [.92, .97, 1];
  for (const s of [l[0], l[2]]) { s.add(pane(SCREEN.w - .24, SCREEN.h - .2), 'paint', { at: [SCREEN.x + .012, SCREEN.y + .1, 0], rot: [0, PI / 2, 0], tint: C, glow: 1 }); s.add(put(lathe([[.045, 0], [0, .02]], 6), { rot: [0, 0, PI / 2] }), 'paint', { at: [1.07, .97, -.1], tint: C, glow: 1 }); } glowShades(l[0], plan); return [l[0], l[2], l[2]];
}

/* ---------------------------------------------------------------- lock-ups */
const GW = P.ESTATE.GARAGE, LEAFS = [[.13, .25, .31], [.42, .28, .08], [.28, .08, .05], [.16, .22, .16], [.50, .48, .40]];
function upOver(s, q, x, z, how, tint) {
  // (an up-and-over door: ribs upright, one handle; how: 0 shut, 1 open under the roof, 2 stuck half way, 3 stove in)
  const D = new Shape(), w = GW - .2, h = 2.08; D.add(q ? slat(w, h, .05, true) : split(slat(w, h, .04, true), 1.1), 'paint', { tint: (a, y) => times(tint, (.75 + .3 * smooth(0, .8, y)) * (1 + .2 * fbm(a * 3, y * 2, x, 3, 2))) }); if (!q) for (let i = 0; i < 5; i++) D.add(slat(.07, h - .1, .03), 'paint', { at: [-w / 2 + .2 + i * (w - .4) / 4, .05, .03], tint: times(tint, 1.15) });
  if (!q) D.add(slat(.18, .05, .06), 'iron', { at: [0, .95, .04], tint: [.9, .9, .85] }); s.join(D, how === 1 ? { at: [x, 2.12, z - .2], rot: [-PI / 2 + .05, 0, 0] } : how === 2 ? { at: [x, .95, z + .62], rot: [-.72, 0, 0] } : how === 3 ? { at: [x + .03, .02, z], rot: [.05, .02, .035] } : { at: [x, .02, z], rot: [0, 0, 0] });
}
function garages(shut) {
  const W = GW * 5, D = 5.6, h = 2.35, how = shut ? [0, 3, 0, 0, 0] : [0, 1, 0, 2, 0];
  return done([0, 1, 2].map(q => {
    const s = new Shape(), c = q === 0 ? 1.8 : 99, B = [.60, .45, .38], paint = q === 2 ? times(B, .8) : weathered(B, { h: 2.6, seed: shut ? 5 : 2, soot: .15 }), r = rng(shut ? 8 : 3);
    s.add(skin('x', 0, -W / 2, W / 2, 0, h, -1, D / 2, [], c), 'brick', { tint: paint }); for (const e of [-1, 1]) s.add(skin('z', 0, -D / 2, D / 2, 0, h, e, W / 2, [], c), 'brick', { tint: paint });
    for (let i = 0; i <= 5; i++) s.add(slat(.2, h, .24, true), 'concrete', { at: [clamp(-W / 2 + i * GW, -W / 2 + .1, W / 2 - .1), 0, D / 2 - .12], tint: times(CONC, .85) });
    if (q < 2) for (let i = 0; i < 5; i++) { if (!how[i]) continue; const x0 = -W / 2 + i * GW + .07, x1 = x0 + GW - .14, dark = q ? [.10, .095, .085] : (x, y, z) => times([.26, .24, .21], .3 + .7 * smooth(-D / 2, D / 2, z)); s.add(skin('z', x0, -D / 2 + .1, D / 2 - .2, 0, h, 1, 0, [], c), 'brick', { tint: dark }); s.add(skin('z', x1, -D / 2 + .1, D / 2 - .2, 0, h, -1, 0, [], c), 'brick', { tint: dark }); s.add(skin('x', -D / 2 + .1, x0, x1, 0, h, 1, 0, [], c), 'brick', { tint: q ? times([.26, .24, .21], .3) : dark }); }
    if (q < 2) { const m = blank(), y = h - .01; face(m, [[-W / 2, y, -D / 2 - .13], [W / 2, y, -D / 2 - .13], [W / 2, y, D / 2 + .17], [-W / 2, y, D / 2 + .17]]); s.add(m, 'render', { tint: [.3, .3, .28] }); } s.add(slat(W, .5, .1, true), 'concrete', { at: [0, 2.13, D / 2 - .16], tint: times(CONC, .6) });
    // corrugated sheet laid front to back, its edge a board
    const n = q === 0 ? 40 : 1, up = x => q === 0 ? .035 * Math.sin(x * 9) : 0, m = blank(); for (let i = 0; i < n; i++) { const a = lerp(-W / 2 - .1, W / 2 + .1, i / n), b = lerp(-W / 2 - .1, W / 2 + .1, (i + 1) / n), y1 = h + .3, y0 = h + .06; face(m, [[a, y1 + up(i), D / 2 + .22], [b, y1 + up(i + 1), D / 2 + .22], [b, y0 + up(i + 1), -D / 2 - .15], [a, y0 + up(i), -D / 2 - .15]], [0, 0, 1]); } s.add(q ? m : normals(m, 50), 'render', { tint: q === 2 ? [.44, .45, .42] : (x, y, z) => times([.56, .57, .52], .8 + .3 * fbm(x * .7, 0, z * .5, 4, 3)) });
    s.add(slat(W + .1, .3, .05, true), 'planks', { at: [0, h - .04, D / 2 + .16], tint: [.38, .36, .30] }); for (let i = 0; i < 5; i++) { const x = (i - 2) * GW, t = pick(r, LEAFS); if (q === 2) { if (how[i] !== 1) s.add(pane(GW - .2, 2.1), 'paint', { at: [x, 0, D / 2 + .01], tint: t }); else s.add(pane(GW - .2, 2.2), 'paint', { at: [x, 0, D / 2 - .1], tint: [.02, .02, .02] }); } else upOver(s, q, x, D / 2 - .05, how[i], t); }
    if (!q) { for (const [x, c1] of [[-.9, [.44, .12, .08]], [1.9, [.60, .58, .50]]]) { const pts = []; for (let i = 0; i <= 13; i++) { const t = i / 13; pts.push([x + t * 1.7 + .13 * Math.cos(t * 19), 1.25 + .28 * Math.sin(t * 19), -D / 2 - .012, .02]); } s.add(tube(pts, 3, { cap: false }), 'paint', { tint: c1 }); } }
    return s;
  }), { reach: 1.6, dark: .3 });
}
// The open one: somebody was mending a wireless, or taking something else apart. The lamp is a hand lamp on a nail.
function bench() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), w = P.stuff('workbench', 0, -1.2, 0, { w: 2.2 }), l = [w, P.onto(w, 'tools', -.5, .05), P.onto(w, 'radio', .3, 0), P.stuff('stool', .25, -.55, .4), P.stuff('tyre', .95, .5, 0), P.stuff('tyre', .98, .52, 1, { y: .18 }), P.stuff('bucket', .95, -.35, 0)];
    furnish(s, { id: 'esta_bench', h: 2.3, floor: false, out: [], insides: { a: l }, lamps: [] }, q, 'a', { lights: false }); if (q === 2) return s;
    s.add(slat(2.1, .9, .03), 'planks', { at: [0, 1.15, -1.55], tint: [.40, .34, .26] }); if (!q) for (let i = 0; i < 9; i++) { const h = .16 + (i * 7 % 5) * .05; s.add(slat(.05 + (i % 3) * .02, h, .02), 'iron', { at: [-.9 + i * .22, 1.85 - h, -1.525], tint: [.6, .58, .55] }); }      // a tool on every nail, and one nail without
    s.add(lathe([[.03, .16], [.11, 0]], q ? 5 : 9), 'paint', { at: [.75, 1.86, -1.2], tint: [.15, .22, .17] }); s.add(lathe([[0, 0], [.05, .03], [.05, .08], [0, .12]], 6), 'paint', { at: [.75, 1.8, -1.2], tint: [1, .72, .36], glow: 1 }); return s;
  }), { reach: 1, dark: .4 });
}
// And this one has been bolted from outside. Under the sheet something crouches; its chain goes to four rings in the wall.
function chained() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), nu = q === 0 ? 18 : q === 1 ? 9 : 6, nv = q === 0 ? 10 : 4, m = blank(), hump = (x, z) => { const g = (cx, cz, rx, rz, h) => h * Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2) ** .5; return Math.max(g(0, -.6, .82, 1.02, 1.12), g(.12, .12, .42, .5, 1.36), g(-.5, .1, .3, .5, .72), g(.6, .28, .26, .5, .6)); };
    const at = (i, j) => { const a = i / nu * PI * 2, k = j / nv, R = 1.32 * k, x = Math.sin(a) * R * .84, z = Math.cos(a) * R - .4, y = Math.max(.015, hump(x, z)) + (k < .98 ? .035 * Math.sin(a * 9 + k * 5) * k : .01); return [x + .1, y, z]; };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const f = j ? [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)] : [at(0, 0), at(i, 1), at(i + 1, 1)]; if (f.length < 4) face(m, f, [0, 0, 1]); else { face(m, [f[0], f[1], f[2]], [0, 0, 1]); face(m, [f[0], f[2], f[3]], [0, 0, 1]); } }
    s.add(normals(m, 60), 'cloth', { tint: (x, y, z) => { const n = fbm(x * 2, y * 2, z * 2, 6, 3), wet = smooth(.35, .0, y) * .5; return times([.42, .44, .34], (1 + n * .5) * (1 - wet)); } }); if (q === 2) return s;
    // links, seen as short bars that lie flat and stand by turns
    const chain = (a, b, sag, over) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = q ? 3 : Math.round(L / .17); for (let i = 0; i < n; i++) { const p = t => { const v = a.map((q0, k) => lerp(q0, b[k], t)); v[1] -= sag * Math.sin(PI * t); if (over) v[1] = Math.max(v[1], hump(v[0] - .1, v[2]) + .06); return v; }, A = p(i / n), B = p((i + 1) / n), w = q ? .018 : .032; s.add(tube([[...A, q ? w : .012], [...A.map((v, k) => lerp(v, B[k], .5)), w], [...B, q ? w : .012]], 3, { cap: false }), 'iron', { tint: i % 2 ? [.72, .58, .48] : [.44, .36, .32] }); } };
    chain([-1.2, .9, -1.45], [1.25, .85, .9], 0, true); chain([1.2, .95, -1.45], [-1.15, .75, 1], 0, true); chain([-1.2, .3, -.2], [1.25, .3, -.3], 0, true); for (const [x, y, z] of [[-1.2, .9, -1.45], [1.2, .95, -1.45], [1.25, .85, .9], [-1.15, .75, 1]]) s.add(slat(.12, .12, .05, true), 'iron', { at: [x, y - .06, z], rot: [0, PI / 2, 0], tint: [.5, .4, .34] });
    if (!q) { const r = rng(6); for (let i = 0; i < 7; i++) s.add(tube([[-1.27, .5 + r() * .5, .6 + i * .07, .008], [-1.27, 1.1 + r() * .4, .66 + i * .075, .005]], 3, { cap: false }), 'paint', { tint: [.75, .7, .62] }); const d = blank(); face(d, Array.from({ length: 9 }, (_, i) => [.3 + Math.sin(i / 9 * 6.283) * (.5 + (i % 3) * .08), .012, 1.0 + Math.cos(i / 9 * 6.283) * .32])); s.add(d, 'glass', { tint: [.9, .6, .5] }); }      // scratches in the brick; something that ran out toward the door
    return s;
  }), { reach: 1, dark: .4 });
}

/* ---------------------------------------------------------------- pram store, bin store */
function store() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), B = [.58, .44, .38], paint = (sd) => q === 2 ? times(B, .8) : weathered(B, { h: 2.7, seed: sd }), c = q ? 99 : 1.3, D = [.15, .14, .12], door = [.72, 1.35, 0, 2.15];
    for (const [ax, a, b, side, o, h] of [['x', -3.05, 3.05, 1, 1.8, [door]], ['x', -3.05, 3.05, -1, 1.8, []], ['z', -1.8, 1.8, 1, 3.05, []], ['z', -1.8, 1.8, -1, 3.05, []]]) { s.add(skin(ax, 0, a, b, 0, 2.5, side, o, h, c), 'brick', { tint: paint(3 + o) }); if (q < 2) s.add(skin(ax, 0, a, b, 0, 2.5, -side, -o + .2, h, 99), 'brick', { tint: D }); } if (q < 2) s.add(reveal('x', 1.7, door, -.1, .1), 'concrete', { tint: times(CONC, .8) }); else s.add(pane(1.35, 2.15), 'paint', { at: [.72, 0, 1.81], tint: [.03, .03, .03] });
    s.add(slat(6.5, .22, 4, true), 'concrete', { at: [0, 2.5, 0], tint: times(CONC, .85) }); if (q === 2) return s; const f = blank(); face(f, [[-3, .02, 1.75], [3, .02, 1.75], [3, .02, -1.75], [-3, .02, -1.75]]); face(f, [[-3, 2.49, -1.75], [3, 2.49, -1.75], [3, 2.49, 1.75], [-3, 2.49, 1.75]]); s.add(f, 'concrete', { tint: [.34, .33, .3] });
    // blocks with holes in them, high in the wall: rows of slots, all level
    for (let i = 0; i < (q ? 1 : 5); i++) s.add(q ? pane(2.2, .5) : pane(2.2, .05), 'paint', { at: [-1.6, 1.75 + i * .1, 1.806], tint: [.02, .02, .02] });
    // prams, one behind the other, hoods up, and a tangle of cycles
    for (let i = 0; i < 3; i++) { const x = -2.5 + i * .72, y0 = .0, c1 = [[.09, .12, .2], [.24, .06, .06], [.10, .15, .11]][i], hood = q ? 5 : 7, h = put(lathe([[.24, 0], [.24, .34], [.2, .5], [0, .58]], hood, { from: PI / 2, sweep: PI }), { rot: [PI / 2 - .25, 0, 0] }); s.add(box(.44, .34, .86, q ? 0 : .06), 'paint', { at: [x, y0 + .45, -.98], tint: c1 }); s.add(put(lathe([[.25, -.22], [.25, .22]], hood, { from: -PI / 2, sweep: PI }), { rot: [0, 0, PI / 2] }), 'carpet', { at: [x, .8, -1.22], tint: times(c1, 1.4) }); if (!q) for (const e of [-1, 1]) for (const z of [-.68, -1.28]) s.add(put(lathe([[.17, -.012], [.19, 0], [.17, .012]], 8), { rot: [0, 0, PI / 2] }), 'iron', { at: [x + e * .22, .2, z], tint: [.6, .6, .6] }); if (!q) s.add(tube([[x - .2, .8, -.55, .012], [x - .2, 1.02, -.3, .012], [x + .2, 1.02, -.3, .012], [x + .2, .8, -.55, .012]], 4), 'iron', { tint: [.7, .7, .7] }); }
    if (!q) for (const [x, z, a] of [[1.6, -1.35, .2], [2.0, -1.1, .3]]) { for (const u of [-.48, .48]) s.add(put(lathe([[.29, -.015], [.325, 0], [.29, .015]], 10), { rot: [PI / 2, 0, 0] }), 'paint', { at: [x + u, .33, z], rot: [-a, 0, 0], tint: [.12, .12, .12] }); s.add(tube([[x - .48, .33, z, .016], [x - .2, .78, z - .1, .016], [x + .36, .82, z - .1, .016], [x + .48, .33, z, .016]], 4), 'iron', { tint: [.5, .2, .14] }); s.add(tube([[x - .2, .78, z - .1, .014], [x + .02, .3, z, .014], [x + .36, .82, z - .1, .014]], 4), 'iron', { tint: [.5, .2, .14] }); }
    return s;
  }), { reach: 1.4, dark: .3 });
}
function bins() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), C = times(CONC, .85), W = (w, d, x, z) => s.add(q ? slat(w, 1.9, d, true) : split(slat(w, 1.9, d, true), 1.4), 'concrete', { at: [x, 0, z], tint: q === 2 ? times(C, .8) : weathered(C, { h: 2.2, seed: 5 }) }); W(.2, 3.2, -2.7, 0); W(.2, 3.2, 2.7, 0); W(1.6, .2, -1.9, 1.6);
    s.add(slat(5.6, .16, 1.6, true), 'concrete', { at: [0, 1.95, -.8], tint: C }); for (const x of [-1.2, 1.2]) s.add(box(.5, .4, 2.3, 0), 'iron', { at: [x, 2.1, -2.05], rot: [.07, 0, 0], tint: [.40, .38, .34] });      // the chutes, out of the slab's back wall (3.1 m off) and in under the roof
    // paladins: round steel bins as high as a chest; the third has overflowed, the fourth lies on its side
    const P1 = (x, z, rot, k) => { const m = lathe(q ? [[.42, 0], [.46, 1.2], [0, 1.32]] : [[.40, 0], [.44, .1], [.46, .62], [.485, .65], [.46, .69], [.47, 1.2], [.5, 1.24], [.3, 1.36], [0, 1.4]], q === 0 ? 8 : q === 1 ? 7 : 5); s.add(m, 'iron', { at: [x, rot ? .47 : .02, z], rot: rot ? [PI / 2, .5, 0] : [0, 0, 0], tint: (a, y) => times([.62, .64, .62], k * (.8 + .25 * fbm(a * 4, y * 3, z, 5, 2))) }); };
    P1(-1.95, -.7, 0, 1); P1(-.85, -.75, 0, .85); P1(.3, -.7, 0, .95); if (q < 2) P1(1.5, -.45, 1, .9); if (q) return s; const r = rng(3); for (let i = 0; i < 9; i++) { const g = .16 + r() * .16; s.add(put(lathe([[0, 0], [g, .04], [g * 1.1, g], [g * .5, g * 1.6], [.03, g * 1.9]], 6), {}), i % 3 ? 'paint' : 'cloth', { at: i < 4 ? [.3 + (r() - .5) * .5, 1.3 + r() * .12, -.7 + (r() - .5) * .4] : [.4 + r() * 2, .02, .1 + r() * 1.1], rot: [r() - .5, r() * 6, r() - .5], tint: i % 3 ? [.05, .055, .06] : [.8, .7, .5] }); }
    return s;
  }), { reach: 1.4, dark: .3 });
}

/* ---------------------------------------------------------------- the playground, the underpass */
function play() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), n = q === 0 ? 8 : q === 1 ? 6 : 4, seg = q === 2 ? 2 : q ? 3 : 4, bar = (pts, r, t) => s.add(tube(pts.map(p => [...p, r]), seg, { cap: false }), 'paint', { tint: t }), O = [.52, .20, .06], G = [.13, .24, .26], Y = [.55, .40, .10];
    // the climbing arch: hoops one behind the other, held at their feet; nothing goes across them
    for (let i = 0; i < n; i++) { const z = -2.6 + i * 2.6 / (n - 1), pts = [], k = q === 0 ? 11 : q === 1 ? 6 : 5; for (let j = 0; j <= k; j++) { const a = PI * j / k; pts.push([-3 + Math.cos(a) * 1.45, Math.sin(a) * 2.35, z]); } bar(pts, q === 2 ? .04 : .026, i % 3 === 1 ? Y : O); }
    // the slide: steps up one side, a tin chute worn bright
    const X = 3.1, top = 2.05, m = blank(), prof = [[-1.95, top], [-1.4, top], [.9, .55], [1.7, .34], [2.1, .34]], hw = .27; for (let i = 0; i + 1 < prof.length; i++) { const [z0, y0] = prof[i], [z1, y1] = prof[i + 1]; face(m, [[X - hw, y1, z1], [X + hw, y1, z1], [X + hw, y0, z0], [X - hw, y0, z0]], [0, 0, 1]); for (const e of [-1, 1]) { const f = [[X + e * hw, y0, z0], [X + e * hw, y1, z1], [X + e * hw, y1 + .2, z1], [X + e * hw, y0 + .2, z0]]; face(m, f); face(m, f.slice().reverse()); } if (q < 2) face(m, [[X - hw, y0 - .03, z0], [X + hw, y0 - .03, z0], [X + hw, y1 - .03, z1], [X - hw, y1 - .03, z1]], [0, 0, 1]); } s.add(m, 'iron', { tint: [1.0, 1.02, 1.0] });
    for (const e of [-1, 1]) { bar([[X + e * .3, 0, -2.85], [X + e * .3, top, -1.95], [X + e * .3, top + .75, -1.75], [X + e * .3, top + .72, -1.35], [X + e * .28, top + .2, -1.25]], .026, G); if (q < 2) bar([[X + e * .34, 0, -1.3], [X + e * .3, top - .05, -1.4]], .026, G); } if (q < 2) for (let i = 1; i < 8; i++) { const t = i / 8; s.add(slat(.6, .035, .12, true), 'planks', { at: [X, top * t, -2.85 + .9 * t], tint: [.6, .5, .38] }); }
    // three concrete pipes to creep through, two and one; a bench of slabs; a ring of old tarmac round it all
    const pipe = (x, y, z) => { const a = lathe([[.66, -1.2], [.66, 1.2]], q === 2 ? 5 : q ? 8 : 14), b = lathe([[.54, 1.2], [.54, -1.2]], q === 2 ? 5 : q ? 8 : 14), R = [lathe([[.66, 1.2], [.54, 1.2]], q === 2 ? 5 : q ? 8 : 14), lathe([[.54, -1.2], [.66, -1.2]], q === 2 ? 5 : q ? 8 : 14)]; for (const [k, l] of [[a, 1], [b, .55], ...R.map(v => [v, 1])]) s.add(k, 'concrete', { at: [x, y, z], rot: [0, 0, PI / 2], tint: (px, py) => times([.62, .62, .57], l * (.7 + .3 * smooth(0, 1, py))) }); }; pipe(4.4, .66, 2.3); pipe(4.4, .66, 3.66); if (q < 2) pipe(4.5, 1.8, 2.98);
    s.add(box(1.8, .1, .48, q ? 0 : .015), 'concrete', { at: [-3.4, .36, 3.4], tint: times(CONC, .9) }); if (q < 2) for (const e of [-1, 1]) s.add(slat(.16, .36, .4, true), 'concrete', { at: [-3.4 + e * .66, 0, 3.4], tint: DARKC }); return s;
  }), { reach: 1, dark: .4 });
}
function roundabout() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), n = q === 0 ? 16 : 8; s.add(lathe([[1.24, .14], [1.3, .16], [1.3, .24], [1.24, .27], [0, .27]], n), 'planks', { tint: (x, y, z) => times([.52, .42, .32], .8 + .3 * fbm(x * 4, 0, z * 4, 3, 2)) }); s.add(lathe([[.5, 0], [.3, .14]], 8), 'iron', { tint: [.3, .3, .3] }); s.add(lathe([[1.31, .13], [1.33, .2], [1.31, .26]], n), 'paint', { tint: [.42, .10, .06] });
    // a drum in the middle, and bars bent from it to the rim, each leaning the way it is pushed
    s.add(lathe([[.2, .27], [.17, .8], [0, .86]], q ? 6 : 10), 'paint', { tint: [.42, .10, .06] }); if (q < 2) for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2, c = Math.cos, z = Math.sin; s.add(tube([[c(a) * .18, .76, z(a) * .18, .022], [c(a + .18) * .7, .98, z(a + .18) * .7, .022], [c(a + .32) * 1.14, .9, z(a + .32) * 1.14, .022], [c(a + .36) * 1.2, .27, z(a + .36) * 1.2, .022]], q ? 3 : 5, { cap: false }), 'paint', { tint: [.55, .40, .10] }); } return s;
  }), { reach: .8, dark: .45 });
}
function subway() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), L = 6.9, h = 2.4, w = 1.55, c = q === 0 ? 1.15 : 99, T0 = [.60, .62, .52], nz = q === 0 ? 12 : 6;
    // the bank it goes under: grass gone to earth, worn where children slid down it
    const Y = (x, z) => { const a = Math.abs(x), k = 1 - smooth(5.3, 8, a); return (3.15 + .25 * fbm(x * .4, 0, z * .4, 5, 2) * k) * (1 - smooth(3.2, 6.9, Math.abs(z)) * (a < 5.4 ? 0 : 1)); }, m = blank(), xs = q ? [-8, -5.45, -5.3, 0, 5.3, 5.45, 8] : [-8, -6.7, -5.45, -5.3, -3.5, -1.7, 0, 1.7, 3.5, 5.3, 5.45, 6.7, 8], nx = xs.length - 1, zs = Array.from({ length: nz + 1 }, (_, j) => -L + 2 * L * j / nz);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const p = (a, b) => { const x = xs[a], z = zs[b]; return [x, Math.max(Math.abs(x) < 2.4 ? 3.12 : 0, Y(x, z)), z]; }, f = [p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)]; if (f.every(v => v[1] < .01)) continue; face(m, [f[0], f[1], f[2]], [0, 0, 1]); face(m, [f[0], f[2], f[3]], [0, 0, 1]); } s.add(normals(m, 70), 'earth', { tint: (x, y, z) => { const n = fbm(x * .9, 0, z * .9, 7, 3), k = smooth(-.1, .25, n); return [lerp(.62, .30, k), lerp(.56, .40, k), lerp(.44, .20, k)]; } });
    if (q === 0) { const r = rng(8); for (let i = 0; i < 30; i++) { const x = (r() - .5) * 13, z = (r() - .5) * 12.6, y = Y(x, z); if (Math.abs(x) < 1.7 || y < .15) continue; const t = blank(), g = .16 + r() * .2, a = r() * 6; for (let k = 0; k < 3; k++) { const b = a + k * 1.05, d = [Math.cos(b) * .09, Math.sin(b) * .09]; face(t, [[-d[0], 0, -d[1]], [d[0], 0, d[1]], [(r() - .5) * .16, g, (r() - .5) * .16]]); face(t, [[d[0], 0, d[1]], [-d[0], 0, -d[1]], [(r() - .5) * .16, g, (r() - .5) * .16]]); } s.add(t, 'hedge', { at: [x, y, z], tint: [.62, .66, .40], sway: (a1, y1) => .2 * smooth(y, y + g, y1) }); } }
    // portals of concrete with their wing walls
    for (const e of [-1, 1]) { const rot = [0, e > 0 ? 0 : PI, 0], C1 = q === 2 ? times(CONC, .8) : stain(CONC, 6 + e, 4); s.add(skin('x', 0, -5.3, 5.3, 0, 3.15, e, L, [[0, w * 2, 0, h]], q ? 99 : 1.5), 'concrete', { tint: C1 }); s.add(slat(10.9, .16, .4, true), 'concrete', { at: [0, 3.15, e * (L - .1)], rot, tint: times(CONC, .95) }); if (q < 2) { s.add(slat(3.5, .3, .1), 'concrete', { at: [0, h + .02, e * (L + .04)], rot, tint: times(CONC, .7) }); for (const g of [-1, 1]) s.add(slat(.05, 3.15, .7, true), 'concrete', { at: [g * 5.3, 0, e * (L - .35)], tint: times(CONC, .7) }); } if (!q) s.add(tube([[-5.2, 4.05, e * (L - .1), .03], [5.2, 4.05, e * (L - .1), .03]], 4), 'iron', { tint: [.5, .5, .48] }); if (!q) for (let i = 0; i < 6; i++) s.add(slat(.05, .75, .05, true), 'iron', { at: [-5.1 + i * 2.04, 3.3, e * (L - .1)], tint: [.45, .45, .43] }); }
    // tiles inside, a band of colour that was meant to be cheerful, a gutter, tubes in wire
    for (const e of [-1, 1]) { const col = (y0, y1, t, k) => s.add(skin('z', e * w, -L, L, y0, y1, -e, 0, [], k), 'lino', { tint: q === 2 ? times(t, .6) : aged(t, 9, 5 + e, .8) }); col(0, 1, T0, c); col(1, 1.45, [.60, .30, .08], c); col(1.45, h, T0, c); if (q === 0) for (let i = 0; i < 7; i++) { const z = -5.6 + i * 1.8 + (e > 0 ? .5 : 0), b = blank(), R = .2 + (i % 3) * .06, f = Array.from({ length: 16 }, (_, j) => [e * (w - .006), 1.8 + Math.sin(j / 16 * 6.283) * R, z + Math.cos(j / 16 * 6.283) * R]); face(b, e > 0 ? f.reverse() : f); if (b.n[0] * e > 0) { b.p.length = b.n.length = b.uv.length = b.i.length = 0; face(b, f.reverse()); } s.add(b, 'lino', { tint: [[.20, .36, .42], [.62, .48, .18], [.44, .14, .10]][i % 3] }); } }
    const F = (y, up, L1, t) => { const k = q === 0 ? 8 : 1; for (let i = 0; i < k; i++) { const a = lerp(-L, L, i / k), b = lerp(-L, L, (i + 1) / k), f = [[-w - .06, y, b], [w + .06, y, b], [w + .06, y, a], [-w - .06, y, a]], g = blank(); face(g, up ? f : f.reverse()); s.add(g, L1, { tint: t }); } }; F(.02, true, 'concrete', [.32, .32, .30]); F(h, false, 'concrete', [.40, .40, .36]);
    if (q < 2) for (const z of [-4, 0, 4]) { s.add(slat(1.2, .08, .16, true), 'paint', { at: [0, h - .1, z], rot: [0, PI / 2, 0], tint: [.6, .62, .55] }); } return s;
  }), { reach: 2, dark: .3 });
}
// The bank to either side of it: one end stands against the underpass, the other runs out. A thorn or two on its back.
function bank() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), m = blank(), nx = q === 0 ? 14 : q === 1 ? 8 : 5, nz = q === 0 ? 10 : 6, Y = (x, z) => (3.15 + .3 * fbm(x * .3, 1, z * .3, 9, 2) * smooth(-11, -8, x)) * (1 - smooth(3.2, 6.9, Math.abs(z) + .5 * fbm(x * .4, 0, z * .3, 4, 2) * smooth(-11, -8, x))) * (1 - smooth(3, 10.6, x + .12 * Math.abs(z)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const p = (a, b) => { const x = -11 + 22 * a / nx, z = -7 + 14 * b / nz; return [x, Math.max(0, Y(x, z)), z]; }, f = [p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)]; face(m, [f[0], f[1], f[2]], [0, 0, 1]); face(m, [f[0], f[2], f[3]], [0, 0, 1]); }
    s.add(normals(m, 70), 'earth', { tint: (x, y, z) => { const n = fbm(x * .9, 0, z * .9, 11, 3), k = smooth(-.12, .22, n); return [lerp(.62, .30, k), lerp(.56, .40, k), lerp(.44, .20, k)]; } }); if (q === 2) return s;
    const r = rng(14); for (let i = 0; i < (q ? 6 : 36); i++) { const x = -10.5 + r() * 19, z = (r() - .5) * 11, y = Y(x, z), big = i < 6, g = big ? 1 + r() * .7 : .16 + r() * .22, t = blank(), a = r() * 6; if (y < .2) continue; for (let k = 0; k < (big ? 7 : 3); k++) { const b = a + k * 1.05, w = big ? .07 : .09, d = [Math.cos(b) * w, Math.sin(b) * w], o = [(r() - .5) * g * 1.3, g * (.5 + r() * .5), (r() - .5) * g * 1.3]; for (const f of [1, -1]) face(t, [[-d[0] * f, 0, -d[1] * f], [d[0] * f, 0, d[1] * f], o]); } s.add(t, big ? 'bark' : 'hedge', { at: [x, y - .03, z], tint: big ? [.45, .40, .32] : [.62, .66, .40], sway: (a1, y1) => .2 * smooth(y, y + g, y1) }); }
    return s;
  }), { reach: 2, dark: .4 });
}
const subwayGlow = () => [0, 1, 2].map(q => { const s = new Shape(); for (const z of [-4, 4]) s.add(slat(1.1, .05, .1, true), 'paint', { at: [0, 2.26, z], rot: [0, PI / 2, 0], tint: [.86, 1, .74], glow: z > 0 ? 1 : .5 }); void q; return s; });

/* ---------------------------------------------------------------- a tree in its cage, knee rails, bays for cars */
function tree() {
  return [0, 1, 2].map(q => {
    const s = new Shape(), r = rng(12), b = [.36, .33, .28], seg = q === 0 ? 4 : 3; const grow = (p, d, l, R, n) => { const e = p.map((v, i) => v + d[i] * l), mid = p.map((v, i) => lerp(v, e[i], .5) + (r() - .5) * l * .1); s.add(tube([[...p, R], [...mid, R * .8], [...e, R * .5]], seg, { cap: false }), 'bark', { tint: b, sway: (x, y) => .12 * smooth(2, 5, y) }); if (!n) return; const k = n > 1 ? 3 : 2; for (let i = 0; i < k; i++) { const a = r() * 6.28, t = .5 + r() * .5, v = [d[0] * .7 + Math.cos(a) * .55, d[1] * .8 + .25, d[2] * .7 + Math.sin(a) * .55], L = Math.hypot(...v); grow(p.map((c, j) => lerp(c, e[j], t)), v.map(c => c / L), l * (.5 + r() * .15), R * .5, n - 1); } };
    grow([0, 0, 0], [.03, 1, .02], 3, .055, q === 0 ? 3 : q === 1 ? 2 : 1); s.add(tube([[.28, 0, .1, .03], [.26, 1.9, .1, .03]], 4, { cap: false }), 'planks', { tint: [.5, .42, .32] });      // (its stake)
    const R = .36, n = q === 0 ? 12 : 6; if (q < 2) { for (let i = 0; i < n; i++) { const a = i / n * PI * 2; s.add(slat(.022, 1.5, .02, true), 'iron', { at: [Math.cos(a) * R, .06, Math.sin(a) * R], rot: [0, -a + PI / 2, 0], tint: [.24, .30, .27] }); } for (const y of [.1, 1.5]) { const m = lathe([[R + .012, 0], [R + .012, .04]], n); s.add(m, 'iron', { at: [0, y, 0], tint: [.26, .32, .29] }); } } else s.add(lathe([[R, 0], [R, 1.5]], 5), 'iron', { tint: [.10, .12, .11] });
    const g = blank(); face(g, [[-.6, .015, .6], [.6, .015, .6], [.6, .015, -.6], [-.6, .015, -.6]]); s.add(g, 'earth', { tint: [.5, .44, .36] }); return s;
  });
}
const kneeRail = () => [0, 1, 2].map(q => { const s = new Shape(), t = [.36, .40, .38]; s.add(q === 2 ? slat(4.8, .06, .05, true) : tube([[-2.4, .42, 0, .032], [2.4, .42, 0, .032]], q ? 3 : 5, { cap: false }), 'iron', { at: q === 2 ? [0, .4, 0] : [0, 0, 0], tint: t }); for (const x of q === 2 ? [0] : [-2.1, 0, 2.1]) s.add(q ? slat(.05, .4, .05, true) : cylinder(.028, .4, 5, { caps: false }), 'iron', { at: [x, 0, 0], tint: times(t, .85) }); return s; });
const lines = () => [0, 1, 2].map(q => { const s = new Shape(), r = rng(2); for (let i = 0; i <= 5; i++) for (let k = 0; k < (q ? 1 : 5); k++) { if (!q && r() < .16) continue; const l = q ? 4.4 : .8, m = blank(), z = q ? 0 : -1.8 + k * .9, x = -6 + i * 2.4; face(m, [[x - .05, .02, z + l / 2], [x + .05, .02, z + l / 2], [x + .05, .02, z - l / 2], [x - .05, .02, z - l / 2]]); s.add(m, 'paint', { tint: times([.62, .60, .50], .7 + r() * .4) }); } return s; });
const leaf = o => [leafShape(o), ...[0, 1].map(() => new Shape().add(slat(.93, 2.05, .05, true), 'paint', { at: [.475, 0, 0], tint: times(o.tint, .9) }))];

const parts = {
  esta_end: () => end(0), esta_end_b: () => end(1), esta_decks: decks, esta_stair: stair, esta_stair_in_a: stairIn, esta_stair_lit_a: stairLit,
  esta_tower: tower, esta_tower_in: towerIn, esta_tower_tv: towerTv, esta_tower_stair: towerStair,
  esta_hut: hut, esta_hut_in_a: hutIn, esta_hut_lit_a: hutLit, esta_garages: () => garages(false), esta_garages_b: () => garages(true), esta_bench: bench, esta_chained: chained, esta_store: store, esta_bins: bins,
  esta_play: play, esta_roundabout: roundabout, esta_subway: subway, esta_subway_glow: subwayGlow, esta_bank: bank, esta_tree: tree, esta_rail: kneeRail, esta_lines: lines,
  esta_leaf_a: () => leaf({ w: .95, tint: [.09, .19, .27], panels: 3, glass: 1, letterbox: true, number: 2 }), esta_leaf_b: () => leaf({ w: .95, tint: [.40, .22, .05], panels: 2, glass: 1, letterbox: true, number: 2, kick: true })
};
for (const id of ['esta_a', 'esta_a2', 'esta_b']) { parts[id] = () => bay(id); for (const v of id === 'esta_a2' ? 'a' : 'ab') parts[`${id}_lit_${v}`] = () => bayLit(id, SKIN[id.endsWith('2') ? 2 : 1].seed + v.charCodeAt(0)); }
for (const id of ['esta_a', 'esta_b']) for (const v of 'ab') parts[`${id}_in_${v}`] = () => inside(id, v);
Object.assign(parts, { esta_patio: patio, esta_patio_in_a: () => inside('esta_patio', 'a'), esta_patio_lit_a: patioLit });
await build(parts);
