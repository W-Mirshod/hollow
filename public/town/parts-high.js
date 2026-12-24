// The Folded Town: the shops of the High Street and its pub, as numbers. Shapes: scripts/town/build/high.mjs.
//
// Furniture is one short list a room, [kind, x, z, yaw, { l: its length, y, ... }], its front toward its own +z: the town's own
// things (parts-stuff.js) and those only shops have, which the workshop here draws ({ high: kind, ... } in `insides`).
// P.HIGH: which houses are what, for whoever sets them in rows (lands-high.js).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const Q = Math.PI / 2, E = -Q, S = Math.PI;       // yaws: Q looks to +x, E to -x, S to the back
  const long = (d, h, l = 1.2) => o => ({ hx: (o.l || l) / 2, hz: d / 2, h }), round = (r, h) => () => ({ r, h });
  // What only these shops have, and how much of it is solid ...
  const SIZES = {
    shelf: long(.36, 2.1, 2), low: long(.7, 1.3, 1.8), ledge: o => ({ hx: (o.l || 2) / 2, hz: (o.d || .5) / 2, h: o.h || .6 }), range: long(.95, 1.35, 3), dryers: long(.7, 1.95, 2.4), drawers: long(.34, 2.15, 2), basin: long(.42, .85, .6),
    sets: long(.6, 2, 4), stand: long(.45, 1, .6), rack: long(.45, 1.5, 1.6), grille: long(.6, 2.05, 4), stool: round(.17, .74), dummy: round(.2, 1.8), scales: round(.28, 1.5), handcart: () => ({ hx: .5, hz: .8, h: .7 }), rubble: round(.55, .35)
    // (what hangs, lies flat or stands on something is not solid: hooks, tube, board, flasks, globe, cues, vault ...)
  };
  // ... and what comes from the town's own furniture (parts-stuff.js), under the short names used here.
  const FILLS = { tins: 'tins', mixed: 'tins', jars: 'jars', bottles: 'jars', few: 'bare', books: 'files', boxes: 'files' };
  const LIB = { counter: 'counter', glass: 'counter_glass', block: 'butcher_block', barberchair: 'barber_chair', washers: 'washers', bar: 'bar', backbar: 'bar_back', billiard: 'billiard', settle: 'bench_back', bench: 'bench', rtable: 'cafe_table', table: 'cafe_table', chair: 'chair', low_stool: 'stool', piano: 'piano', jukebox: 'jukebox', sink: 'sink', stove: 'cooker', desk: 'desk_office', safe: 'safe', barrel: 'barrel', barrels: 'barrels', sack: 'sacks', crates: 'crates', stairs: 'stairs', chest: 'fridge', mattress: 'mattress', horse: 'rocking_horse', dartboard: 'dartboard', meat: 'hooks_rail', workbench: 'workbench', boxes: 'boxes' };
  const TOPS = { till: [['till', .5, 0]], grocer: [['till', .55, -.02], ['scales', -.5, 0]], scale: [['scales', .4, 0], ['newspapers', -.6, .04, .2]], papers: [['typewriter', -.2, .02], ['newspapers', .42, .05, .3]], cafe: [['till', 1.1, 0], ['kettle', -.9, -.05], ['cups', -.45, .05]], parts: [['tools', -.3, .05], ['radio', .4, -.1, .2]], tea: [['kettle', -.2, 0], ['cups', .2, .06]], books: [['books', 0, 0, .2]] };
  // A list of things as the rules and the workshop read it: [kind, x, z, yaw, { l: how long, top: what stands on it, fill, y }].
  function furnished(list) {
    return list.flatMap(([kind, x, z, yaw = 0, o = {}]) => {
      const name = kind === 'shelf' && FILLS[o.fill] ? 'shelves_' + FILLS[o.fill] : LIB[kind];
      if (name) { const { l, top, fill, ...more } = o, e = P.stuff(name, x, z, yaw, { ...(l ? { w: l } : {}), ...(kind === 'stairs' ? { d: 2.1 } : {}), ...more }); return [e, ...(TOPS[top] || []).map(t => P.onto(e, ...t))]; }
      const s = !o.y && SIZES[kind] && SIZES[kind](o); return [{ high: kind, x, z, yaw, o, ...(s || { soft: true }) }];
    });
  }

  // One shop: a wall to the street with `front`'s holes, a shop, a wall `split` metres off the back with a way through at
  // `arch`, a back room, a door to the yard. Fronts are .3 thick, the other walls .24.
  function shop(id, { w, d, floors = 2, h = 3, eaves = h + .3 + 2.8 * (floors - 1), crown = 2.2, split = 3.3, arch = w / 2 - 1.1, back = -arch, front, up = [], inner = [], side = [], extra, lamps, leaf = 'leaf_shop', doors = [], sets, lits = ['a', 'b'], farIn = 135, out = null, ...more }) {
    const X = w / 2, zf = d / 2 - .15, zb = -d / 2 + .12, zs = -d / 2 + split, insides = Object.fromEntries(Object.entries(sets).slice(0, 1).map(([k, l]) => [k, furnished(l)]))   /* (one a shop: nobody sees two grocers in one night, and every room is a download) */, way = front.filter(o => o[4] === 'door');
    return P.house(id, {
      w, d, h, storeys: floors, eaves, tall: Math.min(eaves, 7), size: [w, eaves + crown + 2, d + .9], far: 420, farIn, lits,
      out: out || [['x', zf, -X, X, .3, front], ['x', zb, -X, X, .24, [[back, .98, 0, 2.1, 'door'], [back > 0 ? back - 1.9 : back + 1.9, .9, 1.1, 2, 'pane']]], ['z', -X + .12, zb, zf, .24, []], ['z', X - .12, zb, zf, .24, side]],
      in: split ? [['x', zs, -X + .24, X - .24, .12, [[arch, .95, 0, 2.05, 'arch']]], ...inner] : inner,
      up: [...up.map(u => [0, ...u]), ...[-1, 1].flatMap(s => Array.from({ length: floors - 1 }, (_, i) => [1, s * w * .24, .9, h + .3 + i * 2.8 + .85, h + .3 + i * 2.8 + 2.1]))],
      doors: [...way.map(o => ({ x: o[0] - o[1] / 2 + .02, z: zf + .05, yaw: 0, leaf })), ...doors, { x: back + .47, z: zb - .05, yaw: S, leaf: 'leaf_plank' }].map(d => ({ open: 2.4, ...d })),        // (a door that stands open stands wide open: one gets past it)
      lamps, extra, insides,
      zones: split ? [['shop', -X, zs, X, zf + .2], ['back', -X, -d / 2, X, zs]] : [['shop', -X, -d / 2, X, d / 2]],
      rooms: [{ id: 'shop', x: 0, z: (zf + zs) / 2, hx: X - .4, hz: (zf - zs) / 2 - .3 }, { id: 'back', x: 0, z: (zb + zs) / 2, hx: X - .4, hz: (zs - zb) / 2 - .2 }],
      finds: [[arch, zs - 1], [0, zs + 1.2]], ...more
    });
  }
  // A row of n windows, w wide, `gap` apart from middle to middle, on floor f.
  const row = (n, gap, w, f, { h = 3, sill = .75, tall = 1.55 } = {}) => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * gap, w, h + .3 + (f - 1) * 2.8 + sill, h + .3 + (f - 1) * 2.8 + sill + tall]);
  const WARM = [1, .66, .3], COLD = [.66, .82, 1], TUBE = [.72, 1, .78], PALE = [1, .82, .56];

  /* ---------------------------------------------------------------- the shops */
  const grocer = { w: 7.2, d: 11, floors: 3, front: [[-1.98, 2.44, .6, 2.4, 'open'], [0, 1.04, 0, 2.2, 'door'], [1.98, 2.44, .6, 2.4, 'open']], up: [...row(3, 2.2, 1, 1), ...row(3, 2.2, 1, 2, { sill: .7, tall: 1.4 })], arch: -.2, back: 1.9, sign: [-3.2, 3.55] };
  shop('high_grocer', { ...grocer, lamps: [{ x: 0, y: 2.35, z: 2, color: WARM, reach: 13, power: 1.15 }], sets: {
    a: [['shelf', -3.16, 1.2, Q, { l: 4.4, fill: 'tins' }], ['shelf', 3.16, .6, E, { l: 3, fill: 'mixed' }], ['counter', 1.95, .6, E, { l: 3.4, top: 'grocer' }], ['shelf', -2.05, -1.98, 0, { l: 1.8, fill: 'jars' }], ['ledge', -1.98, 4.75, 0, { l: 2.3, fill: 'pyramid' }], ['ledge', 1.98, 4.75, 0, { l: 2.3, fill: 'boxes' }], ['crates', -1.9, 1.9, Q, { l: .9 }],
      ['stairs', -2.9, -4.05, 0], ['crates', 0, -4.9, 0], ['sack', 2.9, -4.4], ['sack', 3, -3.5, E]],
    b: [['shelf', -3.16, .9, Q, { l: 5.2, fill: 'few' }], ['shelf', 3.16, .6, E, { l: 3.6, fill: 'few' }], ['counter', 1.95, .6, E, { l: 3.4, top: 'till' }], ['low', -1.3, 1.6, Q, { l: 2, fill: 'tins' }], ['ledge', -1.98, 4.75, 0, { l: 2.3, fill: 'few' }], ['ledge', 1.98, 4.75, 0, { l: 2.3, fill: 'pyramid' }], ['chest', -2.4, -1.85, 0],
      ['stairs', -2.9, -4.05, 0], ['sink', 0, -4.95, 0], ['crates', 3, -3.1, E, { n: 2 }]] } });

  const butcher = { w: 6, d: 10.5, front: [[-.85, 3.4, .75, 2.4, 'open'], [1.95, 1.04, 0, 2.2, 'door']], up: row(2, 2.7, 1.5, 1), arch: 1.95, back: 1.6, sign: [2.6, 3.5] };
  shop('high_butcher', { ...butcher, lamps: [{ x: -.8, y: 2.1, z: 1.9, color: PALE, reach: 12, power: 1, bare: true }], swing: { x: -.8, y: 3, z: 1.9 }, sets: {
    a: [['ledge', -.85, 4.5, 0, { l: 3.3, h: .75, fill: 'trays' }], ['hooks', -.85, 4.2, 0, { l: 3.3, y: 2.3 }], ['counter', -1.05, 1.1, 0, { l: 3.2, top: 'scale', tint: [.7, .72, .66] }], ['block', -1.4, -.5], ['hooks', -2.45, -.1, Q, { l: 2.6, y: 2.2 }], ['hooks', -.6, -1.55, 0, { l: 3, y: 2.2 }],
      ['hooks', -.9, -3.4, 0, { l: 3.4, y: 2.25 }], ['barrel', -2.4, -4.5], ['sink', -.6, -4.72, 0], ['crates', -2.4, -2.8, Q]],
    b: [['ledge', -.85, 4.5, 0, { l: 3.3, h: .75, fill: 'trays' }], ['hooks', -.85, 4.2, 0, { l: 3.3, y: 2.3 }], ['counter', -1.05, 1.1, 0, { l: 3.2, top: 'till', tint: [.7, .72, .66] }], ['block', -.5, -.7, .3], ['block', -1.6, -.6], ['hooks', -2.45, -.1, Q, { l: 2.6, y: 2.2 }], ['stairs', -2.3, -3.9, 0], ['hooks', .2, -3.4, 0, { l: 2, y: 2.25 }]] } });

  const barber = { w: 5.6, d: 10, floors: 3, front: [[.75, 2.7, .75, 2.4, 'open'], [-1.75, 1.04, 0, 2.2, 'door']], up: [...row(2, 2.3, 1, 1), ...row(2, 2.3, 1, 2, { sill: .8, tall: 1.2 })], arch: -1.6, back: -1.4, sign: [-2.5, 3.4] };
  shop('high_barber', { ...barber, lamps: [{ x: .3, y: 2.3, z: 1.8, color: PALE, reach: 12, power: .95 }], sets: {
    a: [['basin', 2.38, 2.6, E], ['basin', 2.38, .9, E], ['barberchair', 1.35, 2.6, Q], ['barberchair', 1.35, .9, 1.1], ['bench', -2.3, 1.1, Q, { l: 2.6 }], ['ledge', .75, 4.4, 0, { l: 2.5, fill: 'bottles' }], ['board', -2.52, 1.1, Q, { l: 1.6, y: 1.5, kind: 'mirror' }], ['tube', .6, 1.8, 0, { l: 1.6, y: 3 }], 
      ['stairs', 2.1, -3.6, 0], ['sink', .4, -4.45, 0], ['chair', -.4, -2.6, .6]],
    b: [['basin', 2.38, 2.6, E], ['basin', 2.38, .9, E], ['barberchair', 1.35, 2.6, 2.6], ['rubble', .9, .8], ['shelf', -2.38, 1.2, Q, { l: 2, fill: 'few' }], ['ledge', .75, 4.4, 0, { l: 2.5, fill: 'few' }], ['tube', .6, 1.8, 0, { l: 1.6, y: 3 }], ['stairs', 2.1, -3.6, 0], ['crates', .3, -4.4, 0]] } });

  const cafe = { w: 7, d: 11, front: [[-1.55, 3.3, .7, 2.4, 'pane'], [.85, 1.04, 0, 2.2, 'door'], [2.35, 1.5, .7, 2.4, 'open']], up: row(3, 2.1, 1.05, 1), arch: .2, back: 2, sign: [-3.1, 3.5] };
  shop('high_cafe', { ...cafe, leaf: 'leaf_glazed', lamps: [{ x: -.2, y: 2.3, z: 1.6, color: WARM, reach: 12, power: 1.1 }, { x: -1.5, y: 1.7, z: 6.4, color: WARM, reach: 6, power: .32, size: 0, bare: true }], sets: {
    a: [['glass', 2.3, .3, E, { l: 3.8, top: 'cafe' }], ['stool', 1.55, 1.7], ['stool', 1.55, .8], ['stool', 1.62, -.15], ['stool', 1.5, -1.1], ['table', -2.7, 4.1], ['chair', -2.7, 3.35, 0], ['table', -2.7, 2], ['chair', -2.7, 2.75, S], ['chair', -2.65, 1.25, .3], ['chair', -2.9, -.3, .5], ['table', -.7, 3.2, .1], ['chair', -.7, 3.95, S], ['jukebox', -2.5, -1.75, 0], ['board', -.9, -2.1, 0, { l: 1.4, y: 1.5, kind: 'menu' }],
      ['stove', -1.9, -4.95, 0], ['sink', -.4, -4.95, 0], ['shelf', -3.1, -3.6, Q, { l: 1.6, fill: 'few' }], ['table', 2.8, -3.6]],
    b: [['glass', 2.3, .3, E, { l: 3.8, top: 'cafe' }], ['stool', 1.55, 1.7], ['stool', 1.55, .5], ['chair', -2.9, 4.4, S], ['table', -2.7, 2.6], ['chair', -2.7, 3.35, S], ['chair', -2.65, 1.85, .3], ['rubble', -2.4, -.8], ['board', -.9, -2.1, 0, { l: 1.4, y: 1.5, kind: 'menu' }],
      ['stove', -1.9, -4.95, 0], ['sink', -.4, -4.95, 0], ['stairs', -2.8, -3.9, 0]] } });

  const hard = { w: 8, d: 12, front: [[-2.3, 2.9, .5, 2.4, 'open'], [0, 1.04, 0, 2.2, 'door'], [2.3, 2.9, .5, 2.4, 'open']], up: row(4, 1.85, 1, 1), arch: 3, back: 2.6, sign: [-3.6, 3.5] };
  shop('high_hard', { ...hard, lamps: [{ x: .3, y: 2.35, z: 2.2, color: WARM, reach: 13, power: 1.1 }], keys: [-1.1, 1.45, -2.55], sets: {
    a: [['drawers', -3.56, 1.7, Q, { l: 5.4 }], ['counter', -1.2, -1, 0, { l: 3.6, top: 'grocer' }], ['board', -1.1, -2.6, 0, { l: 2.2, y: 1.1, kind: 'keys' }], ['shelf', 3.56, 2, E, { l: 3.8, fill: 'paint' }], ['low', 1.5, 1.6, Q, { l: 2.2, fill: 'few' }], ['ledge', -2.3, 5.3, 0, { l: 2.7, h: .5, fill: 'tools' }], ['ledge', 2.3, 5.3, 0, { l: 2.7, h: .5, fill: 'buckets' }], ['ladder', 3.2, -1.9, E], ['ropes', -2.6, .9, 0, { y: 3, l: 1.6 }],
      ['stairs', -3.3, -4.6, 0], ['shelf', -.4, -5.55, 0, { l: 2, fill: 'few' }], ['barrel', 1.2, -5.2]],
    b: [['drawers', -3.56, 1.7, Q, { l: 5.4 }], ['counter', -1.2, -1, 0, { l: 3.6, top: 'till' }], ['board', -1.1, -2.6, 0, { l: 2.2, y: 1.1, kind: 'keys' }], ['shelf', 3.56, 1.7, E, { l: 5, fill: 'few' }], ['barrel', 1.6, 2.6], ['handcart', 1.6, .6, .3], ['ledge', -2.3, 5.3, 0, { l: 2.7, h: .5, fill: 'buckets' }], ['ledge', 2.3, 5.3, 0, { l: 2.7, h: .5, fill: 'tools' }],
      ['stairs', -3.3, -4.6, 0], ['crates', -.6, -5.4, 0], ['sack', 1, -5.3]] } });

  const laund = { w: 7.6, d: 11, h: 3.1, eaves: 6.4, crown: .9, front: [[-1.15, 4.7, .3, 2.6, 'open'], [2.55, 1.04, 0, 2.2, 'door']], up: [[-1.9, 3, 4.35, 5.7], [1.9, 3, 4.35, 5.7]], arch: 2.8, back: 2.8, sign: null };
  shop('high_laund', { ...laund, leaf: 'leaf_glazed', lamps: [{ x: -.6, y: 2.75, z: 2.4, color: COLD, reach: 14, power: 1.3, bare: true }], drum: { x: -2.836, y: .59, z: 2.41, yaw: Q }, sets: {
    a: [['washers', -3.17, 2.07, Q, { l: 5.6 }], ['dryers', -1.55, -1.75, 0, { l: 3 }], ['bench', .1, 2.2, Q, { l: 3.2, basket: true }], ['counter', 3.2, .2, E, { l: 2.6, top: 'linen' }], ['tube', -1.4, 2.2, Q, { l: 2.4, y: 3.1 }], ['tube', 1.4, 2.2, Q, { l: 2.4, y: 3.1, dead: true }], ['board', 1.35, -2.08, 0, { l: 1, y: 1.3, kind: 'menu' }],
      ['sink', -.5, -4.95, 0], ['shelf', -3.4, -3.8, Q, { l: 1.8, fill: 'boxes' }], ['stairs', 1, -4, 0]],
    b: [['washers', -3.17, 2.07, Q, { l: 5.6, open: true }], ['dryers', -1.55, -1.75, 0, { l: 3 }], ['bench', .4, 2.5, 1.9, { l: 3 }], ['chair', 2.9, 1.2, E], ['tube', -1.4, 2.2, Q, { l: 2.4, y: 3.1 }], ['tube', 1.4, 2.2, Q, { l: 2.4, y: 3.1, dead: true }], ['sink', -.5, -4.95, 0], ['crates', -3.2, -3.4, Q]] } });

  const chip = { w: 6, d: 10, front: [[-.85, 3.4, .95, 2.4, 'open'], [1.95, 1.04, 0, 2.2, 'door']], up: row(2, 2.6, 1.3, 1), arch: 2, back: 1.7, sign: [-2.7, 3.5] };
  shop('high_chip', { ...chip, leaf: 'leaf_glazed', lamps: [{ x: -.4, y: 2.6, z: 2.6, color: TUBE, reach: 13, power: 1.25, bare: true }], sets: {
    a: [['range', -1, 1, 0, { l: 3.4 }], ['ledge', -.85, 4.35, 0, { l: 3.2, d: .35, h: .92, fill: 'few' }], ['tube', -.6, 2.6, 0, { l: 2.4, y: 3 }], ['board', -1, -1.6, 0, { l: 2.6, y: 1.9, kind: 'menu' }], ['shelf', -2, -1.4, 0, { l: 1.4, fill: 'bottles' }],
      ['barrel', -2.3, -4.3], ['sack', -1.4, -4.4], ['sack', -2.2, -2.9, Q], ['sink', .1, -4.5, 0]],
    b: [['range', -1, 1, 0, { l: 3.4 }], ['bench', 2.45, 1.6, E, { l: 1.6 }], ['tube', -.6, 2.6, 0, { l: 2.4, y: 3 }], ['board', -1, -1.6, 0, { l: 2.6, y: 1.9, kind: 'menu' }], ['stairs', -2.3, -3.5, 0], ['sack', -.6, -4.3], ['sink', .4, -4.5, 0]] } });

  const tv = { w: 7.6, d: 11, floors: 3, front: [[-1.15, 4.7, .45, 2.5, 'open'], [2.55, 1.04, 0, 2.2, 'door']], up: [[-1.9, 2.6, 4.1, 5.5], [2, 1.5, 4.1, 5.5], [-1.9, 2.6, 6.9, 8.2], [2, 1.5, 6.9, 8.2]], arch: 2.6, back: 2.4, crown: 1.7, sign: [-3.5, 3.5] };
  shop('high_tv', { ...tv, lamps: [{ x: -1.1, y: 1.5, z: 5.05, color: [.6, .76, .95], reach: 11, power: .85, size: 0, bare: true }], sets: {
    a: [['sets', -1.15, 4.65, 0, { l: 4.6 }], ['counter', -1.6, -.6, 0, { l: 2.8, top: 'till' }], ['shelf', -3.36, 1.4, Q, { l: 3.4, fill: 'radios' }], ['stand', 1.2, -1.6, .2], ['stand', 3.2, 1.4, E], ['stand', 3.2, .2, E],
      ['desk', -1.4, -4.8, 0, { top: 'parts' }], ['chair', -1.4, -4.1, S], ['shelf', -3.36, -3.7, Q, { l: 1.6, fill: 'radios' }], ['stand', .6, -4.9, .3]],
    b: [['sets', -1.15, 4.65, 0, { l: 4.6 }], ['chair', -1.2, 1.4, S], ['stand', -1.2, -.8, 0], ['stand', -2.1, -.5, .6], ['stand', -.2, -.5, -.6], ['shelf', -3.36, 1.4, Q, { l: 3.4, fill: 'few' }], ['stairs', -2.9, -4, 0], ['desk', -.4, -4.8, 0, { top: 'parts' }]] } });

  // The dress shop has a lobby: its door stands back between its windows.
  const dress = { w: 8.2, d: 11, floors: 3, crown: 2.4, front: [[-2.6, 2.5, .35, 2.5, 'open'], [0, 2, 0, 2.5, 'arch'], [2.6, 2.5, .35, 2.5, 'open']], up: [...row(3, 2.5, 1.5, 1, { tall: 1.7 }), ...row(3, 2.5, 1.2, 2, { sill: .7, tall: 1.4 })], arch: 3, back: 2.6, sign: null,
    inner: [['x', 3.9, -1.04, 1.04, .08, [[0, 1.04, 0, 2.2, 'door']]], ['z', -1.04, 3.86, 5.2, .08, [[4.55, 1, .35, 2.3, 'open']]], ['z', 1.04, 3.86, 5.2, .08, [[4.55, 1, .35, 2.3, 'open']]]], doors: [{ x: -.5, z: 3.95, yaw: 0, leaf: 'leaf_glazed' }] };
  shop('high_dress', { ...dress, finds: [[3, -3.2], [1.2, -1]], lamps: [{ x: 0, y: 2.45, z: 2.4, color: PALE, reach: 14, power: 1.2, bare: true }], sets: {
    a: [['ledge', -2.55, 4.55, 0, { l: 2.7, d: 1.2, h: .35 }], ['ledge', 2.55, 4.55, 0, { l: 2.7, d: 1.2, h: .35 }], ['dummy', -3.3, 4.6, 1.75, { y: .35, pose: 0 }], ['dummy', -2.3, 4.75, 1.7, { y: .35, pose: 1 }], ['dummy', 2.2, 4.7, -1.75, { y: .35, pose: 1 }], ['dummy', 3.3, 4.55, -1.7, { y: .35, pose: 0 }], ['dummy', -1.7, 1.2, .62, { pose: 2 }], ['rack', -3.4, 1.4, Q, { l: 2.6 }], ['rack', 1.6, 1.4, Q, { l: 1.8 }], ['counter', -1, -1, 0, { l: 2.6, top: 'cloth' }], ['board', 3.82, 1, E, { l: 1, y: .3, kind: 'mirror' }], ['globe', 0, 2.4, 0, { y: 3 }], ['curtain', -3, -1.6, 0, { l: 1.4, y: 2.3 }],
      ['desk', -2, -4.8, 0, { top: 'cloth' }], ['chair', -2, -4.1, S], ['dummy', .4, -4.7, .4, { pose: 0 }], ['shelf', -3.66, -3.6, Q, { l: 1.6, fill: 'cloth' }]],
    b: [['ledge', -2.55, 4.55, 0, { l: 2.7, d: 1.2, h: .35 }], ['ledge', 2.55, 4.55, 0, { l: 2.7, d: 1.2, h: .35 }], ['dummy', -2.7, 4.6, 1.72, { y: .35, pose: 1 }], ['dummy', 2.6, 4.6, -1.72, { y: .35, pose: 2 }], ['dummy', -2.4, 1.6, .9, { pose: 0 }], ['dummy', -1.5, .4, .4, { pose: 2 }], ['dummy', .2, -.4, 0, { pose: 1 }], ['dummy', 1.7, .3, -.4, { pose: 0 }], ['dummy', 2.6, 1.5, -.9, { pose: 2 }], ['rack', -3.4, -.6, Q, { l: 1.4 }], ['globe', 0, 2.4, 0, { y: 3 }],
      ['stairs', -3.3, -4, 0], ['crates', -1, -4.9, 0], ['chair', .8, -4.6, .4]] } });

  const bank = { w: 9, d: 12, h: 3.6, eaves: 8.2, crown: 2.6, front: [[-2.75, 1.5, 1.1, 3, 'pane'], [0, 1.24, 0, 2.3, 'door'], [2.75, 1.5, 1.1, 3, 'open']], up: [[-2.75, 1.4, 5, 7], [0, 1.4, 5, 7], [2.75, 1.4, 5, 7]], arch: 3.4, back: 2.4, split: 3.6, sign: null };
  shop('high_bank', { ...bank, leaf: 'leaf_double', lamps: [{ x: 0, y: 2.9, z: 2.2, color: PALE, reach: 14, power: .9, bare: true }], sets: {
    a: [['grille', -.9, -.3, 0, { l: 6.6 }], ['desk', 3.2, 4.2, S, { top: 'papers' }], ['chair', 3.2, 4.9, S], ['bench', -4, 3, Q, { l: 2.4 }], ['stool', -2, -1.3], ['stool', .2, -1.25], ['globe', 0, 2.2, 0, { y: 3.6 }], ['vault', -1.6, -2.32, 0],
      ['safe', -3.6, -4.9, 0], ['safe', -2.4, -5.3, 0], ['drawers', -.6, -5.55, 0, { l: 1.8 }], ['table', 1, -4]],
    b: [['grille', -.9, -.3, 0, { l: 6.6 }], ['rubble', 2.6, 3], ['chair', 3.4, 4.3, 2], ['stool', -2, -1.3], ['globe', 0, 2.2, 0, { y: 3.6 }], ['vault', -1.6, -2.32, 0, { open: true }], ['safe', -3.6, -4.9, 0], ['stairs', -.8, -4.6, 0]] } });

  // The chemist's: no sign of what he is but the great coloured flasks in his window.
  const chem = { w: 6.4, d: 10.5, floors: 3, front: [[-.95, 3.2, .7, 2.4, 'open'], [1.95, 1.04, 0, 2.2, 'door']], up: [...row(3, 1.95, .95, 1, { tall: 1.65 }), ...row(3, 1.95, .95, 2, { sill: .75, tall: 1.2 })], arch: 2.1, back: 1.8, sign: null };
  shop('high_chem', { ...chem, lamps: [{ x: -.5, y: 2.3, z: 2, color: WARM, reach: 12, power: .95, bare: true }], sets: {
    a: [['ledge', -.95, 4.5, 0, { l: 3, h: .7 }], ['flasks', -.95, 4.5, 0, { y: .7, l: 2.4 }], ['drawers', -2.78, 1.4, Q, { l: 3.8, jars: true }], ['counter', -.7, -.3, 0, { l: 3, top: 'scale' }], ['drawers', -1, -1.8, 0, { l: 2.6, jars: true }], ['scales', 2.6, 1.6, E], ['chair', 2.65, .4, E], ['globe', -.5, 2, 0, { y: 3 }],
      ['desk', -1.8, -4.6, 0, { top: 'bottles' }], ['stool', -1.8, -3.9], ['shelf', -2.8, -3.2, Q, { l: 1.6, fill: 'few' }], ['sink', .2, -4.7, 0]],
    b: [['ledge', -.95, 4.5, 0, { l: 3, h: .7 }], ['flasks', -.95, 4.5, 0, { y: .7, l: 2.4 }], ['drawers', -2.78, 1.2, Q, { l: 4.6 }], ['counter', -.7, -.3, 0, { l: 3, top: 'till' }], ['shelf', -1, -1.7, 0, { l: 3.2, fill: 'few' }], ['rubble', .8, 1.6], ['globe', -.5, 2, 0, { y: 3 }], ['stairs', -2.5, -3.8, 0], ['crates', -.2, -4.5, 0]] } });

  /* ---------------------------------------------------------------- the corner house */
  // The pub fills a corner: its front looks along +z, its flank along +x, and its door stands across the corner between them.
  shop('high_pub', { w: 13, d: 11.6, h: 3.2, floors: 3, eaves: 9.1, crown: 4.4, split: 3.2, arch: -4.6, front: [], sign: null, lits: ['a', 'b'],
    out: [['x', 5.65, -6.5, 4.8, .3, [[-4.9, 1.9, .95, 2.6, 'pane'], [-2.35, 1.9, .95, 2.6, 'open'], [2.6, 1.9, .95, 2.6, 'open'], [.1, 1.04, 0, 2.2, 'door']]], ['x', -5.68, -6.5, 6.5, .24, [[-2.6, .98, 0, 2.1, 'door'], [1.8, 1, 1.1, 2, 'pane']]], ['z', -6.38, -5.68, 5.65, .24, []], ['z', 6.35, -5.68, 4.1, .3, [[2, 1.7, .95, 2.6, 'pane'], [-.7, 1.7, .95, 2.6, 'open'], [-3.6, .98, 0, 2.1, 'door']]]],
    up: [[-4.9, 1.1, 4.3, 5.9], [-2.35, 1.1, 4.3, 5.9], [.1, 1.1, 4.3, 5.9], [2.6, 1.1, 4.3, 5.9], [-4.9, 1, 7, 8.3], [-2.35, 1, 7, 8.3], [.1, 1, 7, 8.3], [2.6, 1, 7, 8.3]], flank: [[2, 1.1, 4.3, 5.9], [-.7, 1.1, 4.3, 5.9], [-3.6, 1.1, 4.3, 5.9], [2, 1, 7, 8.3], [-.7, 1, 7, 8.3], [-3.6, 1, 7, 8.3]],
    corner: { x: 5.62, z: 4.92, w: 2.2, door: 1.24 }, back: -2.6,
    extra: [[-1, .23], [1, .23]].map(([s, hx]) => ({ x: 5.62 + s * (.62 + .24) * Math.SQRT1_2, z: 4.92 - s * (.62 + .24) * Math.SQRT1_2, hx, hz: .15, h: 7, yaw: Math.PI / 4 })).concat({ x: 5.62, z: 4.92, hx: .62, hz: .15, h: 7, y0: 2.3, yaw: Math.PI / 4 }),
    doors: [{ x: -.42, z: 5.7, yaw: 0, leaf: 'leaf_shop' }, { x: 6.4, z: -3.13, yaw: Q, leaf: 'leaf_plank' }, { x: 5.62 - .6 * Math.SQRT1_2 + .03, z: 4.92 + .6 * Math.SQRT1_2 + .03, yaw: Math.PI / 4, leaf: 'leaf_double' }],
    lamps: [{ x: -1.8, y: 2.5, z: 2.2, color: WARM, reach: 13, power: 1.05, bare: true }, { x: 3.9, y: 1.95, z: .3, color: [1, .8, .5], reach: 10, power: .9, size: 0, bare: true }, { x: 6.55, y: 3.05, z: 5.85, color: WARM, reach: 11, power: .7, bare: true }],
    sets: {
      a: [['bar', -2.3, -.9, 0, { l: 5.4 }], ['backbar', -1.6, -2.28, 0, { l: 4.4 }], ['billiard', 3.9, .3, .02], ['billlamp', 3.9, .3, 0, { y: 3.2 }], ['cues', 6.18, -1.9, E, { y: 1 }], ['settle', -5, 5.15, S, { l: 2.2 }], ['rtable', -5, 4.25], ['stool', -4.2, 4], ['stool', -5.7, 3.8], ['settle', -2.35, 5.15, S, { l: 1.9 }], ['rtable', -2.35, 4.3], ['stool', -1.6, 3.7], ['piano', -5.85, 1.3, Q], ['stool', -5.1, 1.3], ['stool', -3.6, .15], ['stool', -2.5, .2], ['stool', -1, .15], ['settle', 2.6, 5.15, S, { l: 1.9 }], ['rtable', 2.6, 4.25], ['globe', -3.4, 2.2, 0, { y: 3.2 }], ['globe', -.6, 2.2, 0, { y: 3.2 }], 
        ['barrel', -.9, -5.1], ['barrel', -.15, -5.2], ['barrel', .6, -5.1], ['stairs', 3.6, -4.2, 0], ['sink', -5.6, -4.4, Q]],
      b: [['bar', -2.3, -.9, 0, { l: 5.4 }], ['backbar', -1.6, -2.28, 0, { l: 4.4, fill: 'few' }], ['billiard', 3.7, .5, .3], ['billlamp', 3.9, .3, 0, { y: 3.2 }], ['settle', -5, 5.15, S, { l: 2.2 }], ['rtable', -5, 4.25], ['rtable', -3.4, 2.2], ['stool', -2.7, 2.6], ['stool', -4, 1.6], ['chair', -3.1, 1.5, .2], ['settle', 2.6, 5.15, S, { l: 1.9 }], ['jukebox', -5.85, 1.3, Q], ['globe', -3.4, 2.2, 0, { y: 3.2 }], ['globe', -.6, 2.2, 0, { y: 3.2 }],
        ['barrel', -.9, -5.1], ['crates', 1.2, -5.1, 0, { n: 2 }], ['stairs', 3.6, -4.2, 0]] } });

  /* ---------------------------------------------------------------- plainer houses between them, and in the side streets */
  // A way through to the yards behind, with a cobbler's hole in the wall beside it.
  shop('high_arch', { finds: [[1.5, 1.6], [1.3, -2.6]], w: 5.4, d: 11, floors: 2, h: 3.2, eaves: 6.2, split: 0, lits: ['a'], front: [], arch: 0, sign: [2.4, 3.5], crown: 2.2,
    out: [['x', 5.35, -2.7, 2.7, .3, [[-1.05, 2.5, 0, 2.75, 'arch'], [1.6, 1.3, .8, 2.3, 'open']]], ['x', -5.38, -2.7, 2.7, .24, [[-1.05, 2.5, 0, 2.75, 'arch']]], ['z', -2.58, -5.38, 5.35, .24, []], ['z', 2.58, -5.38, 5.35, .24, []]],
    inner: [['z', .3, -5.26, 5.2, .16, [[2.2, .95, 0, 2.05, 'arch'], [-3.4, .95, 0, 2.05, 'arch']]], ['x', -1.2, .38, 2.46, .12, [[1.1, .9, 0, 2.05, 'arch']]]], up: row(2, 2.5, 1.1, 1), doors: [],
    lamps: [{ x: -1.05, y: 2.6, z: 0, color: WARM, reach: 11, power: .8, bare: true }], sets: {
      a: [['counter', 1.6, 3.6, S, { l: 1.4, top: 'shoes' }], ['shelf', 2.28, 1, E, { l: 2.6, fill: 'shoes' }], ['stool', 1.4, 4.5], ['cage', -1.05, 0, 0, { y: 3.18 }], ['shelf', 2.28, -3.6, E, { l: 1.6, fill: 'boxes' }], ['crates', 1.72, -4.7, 0]] } });
  P.HOUSES.get('high_arch').doors.length = 0;

  const WARE = [[-3.7, 1.5, 1.4, 2.6, 'pane'], [0, 2.4, 0, 2.7, 'arch'], [3.7, 1.5, 1.4, 2.6, 'pane']];
  shop('high_ware', { finds: [[1.4, -4], [-1, 3]], w: 11, d: 12, floors: 3, split: 0, arch: 0, back: 3, lits: ['a'], farIn: 70, front: WARE, sign: null, crown: 2.6, up: [[-3.7, 1.4, 4.2, 5.4], [3.7, 1.4, 4.2, 5.4], [-3.7, 1.4, 7, 8.1], [3.7, 1.4, 7, 8.1]], lamps: [{ x: 0, y: 2.75, z: 1, color: WARM, reach: 13, power: .9, bare: true }], sets: {
    a: [['crates', -4.6, 4.2, 0, { l: 1.4, n: 4 }], ['crates', -4.4, 1.5, Q, { l: 1.6, n: 5 }], ['crates', 4.6, 2.6, E, { l: 1.6, n: 4 }], ['barrel', 4.5, .6], ['barrel', 4.8, -.2], ['sack', -3.2, -1.9], ['sack', -4.4, -1.8, .2], ['sack', -3.7, -2.8, -.2], ['handcart', 2, -2, .4], ['shelf', -5.1, -4, Q, { l: 2.6, fill: 'boxes' }], ['desk', .2, -5.3, 0, { top: 'papers' }], ['cage', 0, 1, 0, { y: 3 }], ['stairs', 4.7, -4, 0]],
    b: [['crates', -4.6, 3.4, 0, { l: 1.4, n: 2 }], ['rubble', 3, 1.6], ['crates', 3.9, -2, .3, { n: 3 }], ['drumstack', -4, -2, 0], ['barrel', -4.7, -4.9], ['cage', 0, 1, 0, { y: 3 }], ['stairs', 4.7, -4, 0]] } });

  const small = { w: 5.6, d: 9, front: [[-.85, 2.8, .75, 2.35, 'open'], [1.75, 1.04, 0, 2.2, 'door']], h: 2.8, eaves: 5.7, split: 3, arch: 1.7, back: 1.5, up: [[-1.3, 1.1, 3.75, 5.1], [1.3, 1.1, 3.75, 5.1]], farIn: 80, sign: [-2.5, 3.25] };
  shop('high_small', { ...small, lamps: [{ x: -.2, y: 2.2, z: 1.4, color: WARM, reach: 11, power: .95 }], sets: {
    a: [['shelf', -2.36, 1.2, Q, { l: 3.6, fill: 'jars' }], ['counter', -1, .2, 0, { l: 2.4, top: 'till' }], ['shelf', -.9, -1.28, 0, { l: 2.6, fill: 'mixed' }], ['ledge', -.85, 3.75, 0, { l: 2.6, fill: 'boxes' }], ['chest', 2.2, .4, E, { l: 1 }], ['stairs', -2.1, -3.2, 0], ['stove', .2, -3.95, 0], ['table', -.4, -2.6]],
    b: [['shelf', -2.36, 1.2, Q, { l: 3.6, fill: 'few' }], ['counter', -1, .2, 0, { l: 2.4, top: 'till' }], ['crates', -.6, 3.6, .1, { n: 2 }], ['stairs', -2.1, -3.2, 0], ['sink', .2, -3.98, 0]] } });

  // The parade: shops of 1964 under one long concrete canopy.
  const par = { w: 7.2, d: 10, h: 3, eaves: 6.2, crown: .8, front: [[-1, 4.3, .4, 2.5, 'open'], [2.35, 1.04, 0, 2.2, 'door']], up: [[-1.8, 2.7, 4.1, 5.4], [1.8, 2.7, 4.1, 5.4]], arch: 2.4, back: 2.2, sign: null };
  shop('high_par', { ...par, leaf: 'leaf_glazed', lamps: [{ x: -.6, y: 2.6, z: 2, color: TUBE, reach: 12, power: 1, bare: true }], sets: {
    a: [['shelf', -3.16, 1.4, Q, { l: 4.4, fill: 'wool' }], ['shelf', -1, -1.48, 0, { l: 2.8, fill: 'wool' }], ['counter', .9, -.2, 0, { l: 2, top: 'till' }], ['ledge', -1, 4.35, 0, { l: 4, h: .4, fill: 'wool' }], ['chair', 2.9, 1.6, E], ['tube', -.6, 2, 0, { l: 2.4, y: 3 }], ['sink', -.4, -4.45, 0], ['stairs', -2.8, -3.5, 0]],
    b: [['shelf', -3.16, 1.4, Q, { l: 4.4, fill: 'few' }], ['rubble', -.6, 1.2], ['crates', .4, 3.7, .2, { n: 2 }], ['tube', -.6, 2, 0, { l: 2.4, y: 3 }], ['sink', -.4, -4.45, 0]] } });

  /* ---------------------------------------------------------------- second skins: the same walls, another trade, another state */
  const shut = (o, kinds) => o.map((h, i) => [h[0], h[1], h[2], h[3], kinds[i] || h[4]]);
  shop('high_shoe', { ...dress, front: shut(dress.front, ['pane', 'arch', 'open']), farIn: 80, lits: ['a'], lamps: [{ x: 0, y: 2.4, z: 2, color: WARM, reach: 13, power: .9 }], sets: { a: [['ledge', -2.55, 4.55, 0, { l: 2.7, d: 1.2, h: .35 }], ['ledge', 2.55, 4.55, 0, { l: 2.7, d: 1.2, h: .35, fill: 'shoes' }], ['shelf', -3.7, .6, Q, { l: 4.6, fill: 'shoes' }], ['shelf', 3.7, .6, E, { l: 3, fill: 'shoes' }], ['bench', 0, 1.2, Q, { l: 2.4 }], ['chair', 1.4, -.2, .4], ['shelf', -1, -5.1, 0, { l: 3, fill: 'boxes' }], ['stairs', -3.4, -4, 0]] } });
  shop('high_book', { ...barber, front: shut(barber.front, ['open']), farIn: 110, lits: ['a'], lamps: [{ x: 0, y: 2.2, z: 1.4, color: WARM, reach: 11, power: .75 }], sets: { a: [['shelf', 2.36, 1.2, E, { l: 5, fill: 'books' }], ['shelf', -2.36, .6, Q, { l: 3.4, fill: 'books' }], ['ledge', .75, 4.4, 0, { l: 2.5, fill: 'books' }], ['low', .4, 1.2, Q, { l: 2.2, fill: 'books' }], ['chair', .4, -.6, .5], ['shelf', .6, -4.6, 0, { l: 2.6, fill: 'books' }], ['crates', 2, -2.6, E]] } });
  shop('high_shut', { ...butcher, front: shut(butcher.front, ['pane']), farIn: 70, lits: ['a'], lamps: [{ x: 0, y: 2.2, z: 1, color: WARM, reach: 9, power: .5 }], sets: { a: [['rubble', -1.4, 1.4], ['ledge', -.85, 4.5, 0, { l: 3.3, h: .75 }], ['shelf', -2.56, -.2, Q, { l: 2.4, fill: 'few' }], ['mattress', -.9, .1, .3], ['stairs', -2.3, -3.8, 0], ['chair', .4, -4, 1]], b: [['crates', -1.6, 2, .2, { n: 4 }], ['counter', -1, -.2, .2, { l: 2.4 }], ['ladder', -2.3, -1, Q], ['sink', -.4, -4.7, 0]] } });
  shop('high_toy', { ...hard, front: shut(hard.front, ['open', 'door', 'pane']), farIn: 110, lits: ['a'], lamps: [{ x: 0, y: 2.3, z: 2.4, color: WARM, reach: 12, power: .8 }], sets: { a: [['horse', -2.2, 4, 1.2], ['ledge', -2.9, 5.35, 0, { l: 1.6, h: .5, fill: 'blocks' }], ['shelf', -3.56, 1, Q, { l: 3.4, fill: 'toys' }], ['shelf', 3.56, 2, E, { l: 3.8, fill: 'toys' }], ['low', 1.4, 1.6, Q, { l: 1.7, fill: 'blocks' }], ['counter', -1.2, -1.2, 0, { l: 3, top: 'till' }], ['horse', 1.4, -4.6, 2.4], ['stairs', -3.3, -4.6, 0], ['shelf', -.6, -5.55, 0, { l: 2, fill: 'few' }]] } });
  shop('high_smoke', { ...chip, front: shut(chip.front, ['open']), farIn: 110, lits: ['a'], leaf: 'leaf_shop', lamps: [{ x: -.4, y: 2.2, z: 2, color: WARM, reach: 11, power: .8 }], sets: { a: [['ledge', -.85, 4.35, 0, { l: 3.2, h: .9, fill: 'jars' }], ['counter', -1, .8, 0, { l: 3, top: 'till' }], ['shelf', -1.1, -1.38, 0, { l: 3.4, fill: 'jars' }], ['shelf', -2.56, -.2, Q, { l: 1.6, fill: 'boxes' }], ['rack', 2.45, 1.8, E, { l: 1.4, paper: true }], ['stairs', -2.3, -3.5, 0], ['desk', .2, -4.4, 0, { top: 'papers' }]] } });
  shop('high_pawn', { ...tv, finds: [[2.4, -3.2], [2.4, .2]], front: shut(tv.front, ['pane']), farIn: 70, lits: ['a'], lamps: [{ x: 0, y: 2.2, z: 2, color: WARM, reach: 11, power: .7 }], sets: { a: [['shelf', -3.36, 1.4, Q, { l: 4, fill: 'radios' }], ['grille', -1, -.9, 0, { l: 4 }], ['stand', -1.6, 3, .2], ['chest', .4, 3.6, .1], ['chair', .6, 1.4, 2], ['dummy', 3, 1.2, -.8, { pose: 0 }], ['stairs', -2.9, -4, 0], ['crates', 0, -4.8, 0, { n: 3 }]] } });
  shop('high_small_b', { ...small, front: shut(small.front, ['pane']), farIn: 70, lits: ['a'], lamps: [{ x: 0, y: 2.1, z: 1, color: WARM, reach: 9, power: .7 }], sets: { a: [['desk', -.6, .6, 0, { top: 'papers' }], ['chair', -.6, -.1, 0], ['shelf', -2.36, 1.2, Q, { l: 3.6, fill: 'boxes' }], ['stairs', -2.1, -3.2, 0], ['stove', .2, -3.95, 0]] } });
  shop('high_par_b', { ...par, front: shut(par.front, ['pane']), farIn: 70, lits: ['a'], lamps: [{ x: -.6, y: 2.4, z: 2, color: COLD, reach: 10, power: .7, bare: true }], sets: { a: [['desk', -1.4, 1.2, .1, { top: 'papers' }], ['chair', -1.4, .4, 0], ['drawers', -3.2, -.2, Q, { l: 1.6 }], ['crates', 1.4, 3.6, .1], ['tube', -.6, 2, 0, { l: 2.4, y: 3 }], ['stairs', -2.8, -3.5, 0]] } });

  /* ---------------------------------------------------------------- loose things */
  const S1 = { far: 150, keep: 0 };
  P.part('high_sign_a', { size: [.12, 1.3, 1.1], ...S1 });      // hanging signs, each on one bracket: origin on the wall, +z out into the street
  P.part('high_sign_b', { size: [.12, 1.4, 1], ...S1 });
  P.part('high_sign_boot', { size: [.2, 1.35, 1], ...S1 });
  P.part('high_sign_pot', { size: [.48, 1.3, 1.1], ...S1 });
  P.part('high_sign_fish', { size: [.2, 1.1, 1.4], ...S1 });
  P.part('high_sign_key', { size: [.12, 1.7, 1], ...S1 });
  P.part('high_sign_pole', { size: [.3, 1.1, .8], ...S1 });     // the barber's
  P.part('high_sign_pub', { size: [.16, 1.9, 1.3], far: 200, keep: 0 });
  P.part('high_clock', { size: [.95, 1.5, 1.4], far: 240, keep: 0 });
  P.part('high_clock_glow', { size: [.95, 1.5, 1.4], far: 280, keep: 0, shadow: false });
  P.part('high_string', { size: [17, 1.4, .2], far: 200, keep: 0, hangs: true, shadow: false });          // bulbs on a wire, from front to front
  P.part('high_string_glow', { size: [17, 1.4, .2], far: 260, keep: 0, hangs: true, shadow: false });
  P.part('high_stall', { size: [2.6, 1.5, 1.2], far: 150, solid: { hx: 1.25, hz: .5, h: 1.3 } });          // a market stall, folded
  P.part('high_stall_up', { size: [2.8, 2.6, 2], far: 200, solid: { z: .1, hx: 1.25, hz: .6, h: .95 } });  // one still standing, its cover torn
  P.part('high_hut', { size: [2.4, 3.35, 3.7], far: 240, solid: [{ x: -.95, hx: .06, hz: 1.6, h: 2.4 }, { z: 1.55, hx: .95, hz: .06, h: 2.4 }, { z: -1.55, hx: .95, hz: .06, h: 2.4 }, { x: .95, z: -1.08, hx: .06, hz: .52, h: 2.4 }, { x: .95, z: 1.08, hx: .06, hz: .52, h: 2.4 }], roof: { hx: .95, hz: 1.6, h: 2.2 } });   // the taxi rank's hut
  P.part('high_hut_glow', { size: [2, 2.7, 3.4], far: 260, keep: 0, shadow: false });
  P.part('high_poster', { size: [5.4, 3.6, .5], far: 300, solid: { hx: 2.6, hz: .14, h: 3.4 } });          // the shut cinema's board
  P.part('high_wall', { size: [16, 2.5, .4], far: 260, keep: 0, solid: { hx: 8, hz: .13, h: 2.2 } });          // sixteen metres of yard wall
  P.part('high_lockups', { size: [9, 2.9, 5.6], far: 280, solid: { hx: 4.4, hz: 2.7, h: 2.6 } });         // three garages in a row, one door half up
  P.part('high_kegs', { size: [2.1, 1.75, 1.5], far: 140, solid: { hx: .8, hz: .45, h: 1.4 } });
  P.part('high_keg', { size: [.62, .92, .62], far: 110, solid: { r: .31, h: .9 } });
  P.part('high_crates', { size: [1.2, .95, .5], far: 120, solid: { hx: .58, hz: .19, h: .85 } });
  P.part('high_buckets', { size: [1.2, 1.3, .7], far: 90, solid: { hx: .5, hz: .3, h: .8 } });
  P.part('high_seats', { size: [1.5, 1.35, 1], far: 100, solid: { hx: .65, hz: .45, h: 1.1 } });           // the café's chairs, stacked outside
  P.part('high_shed', { size: [2.8, 2.5, 3], far: 200, solid: [{ x: -1.2, hx: .08, hz: 1, h: 2.3 }, { x: 1.2, hx: .08, hz: 1, h: 2.3 }, { z: -.95, hx: 1.2, hz: .08, h: 2.3 }, { x: -.85, z: .95, hx: .4, hz: .08, h: 2.3 }, { x: .85, z: .95, hx: .4, hz: .08, h: 2.3 }], roof: { hx: 1.2, hz: 1, h: 2.1 } });
  P.part('high_stack', { size: [4, 11, 4], far: 380, solid: { r: 1.15, h: 10 } });                        // a bakery's chimney in a yard
  // What turns and swings (life.js): their middles are where they hang.
  P.part('high_drum', { size: [.4, .4, .12], far: 40, keep: 0, hangs: true, shadow: false });             // the washing, going round about z
  P.part('high_swing', { size: [.42, 1, .42], far: 80, keep: 0, hangs: true, shadow: false });             // the butcher's lamp, from its hook
  P.part('high_swing_glow', { size: [.42, 1, .42], far: 90, keep: 0, hangs: true, shadow: false });
  P.HIGH = Object.freeze({ furnished, SIZES, main: ['high_grocer', 'high_butcher', 'high_barber', 'high_cafe', 'high_hard', 'high_laund', 'high_chip', 'high_tv', 'high_dress', 'high_bank', 'high_chem', 'high_shoe', 'high_book', 'high_shut', 'high_toy', 'high_smoke', 'high_pawn'], side: ['high_small', 'high_small_b', 'high_ware'], parade: ['high_par', 'high_par_b'] });
  return P;
});
