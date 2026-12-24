// The Folded Town's old courts: plans of its houses, two centuries older than the terraces: walls .4 m thick, ceilings a man
// touches, a hearth one can sit in, and a second way out of every one of them. Shapes: scripts/town/build/court.mjs.
// How they are set out: lands-court.js.
//
//   cour_a a2 a3     cottage of a storey and a half: whitewashed, tarred, brick (the almshouse, with a hood over its door)
//   cour_b b2        tall and narrow, its gable to the lane, its upper floors standing out over it (rendered, slate-hung)
//   cour_g           the house with the archway: a covered passage leads through it (x -5.8 to -3.1, 2.4 m high), its room beside it
//   cour_w           weavers' row: windows right across its upper floor; outside stairs that end at a walled-up door
//   cour_s s2        workshop with a wide window: printer (a), cobbler (b)
//   cour_f f2        smithy (a, its forge alight) or cooper (b): wide door in halves, a hoist over it
//   cour_m           merchant's house, three storeys, five windows wide
//   cour_n           the inn; along its back an open gallery one cannot get up to
// The same house in another colour is `like` the first. fore, aft: metres its stairs or gallery stand out before or behind it.
// In courts and alleys: walls (6 m a piece; cour_gate: 4 m with a doorway in it; cour_stub: a stump that hides what comes), cour_vault (a house over an alley, its low vault
// 2.1 m clear), cour_wash (its foot at y 1.95: the line hangs at 3.4), and what is found in the middle of a court: cour_well with cour_well_rope (life
// may move it: its foot stands at y .32, its top at the roller), cour_clocks, cour_masks, cour_table (cour_table_lit: its candles), cour_booth, cour_ladder, cour_cart.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, H = PI / 2, { stuff: S, backto: B, onto } = P, T = .4;
  // (What one can kick aside stops nobody.)
  const LIGHT = /^(chair|chair_down|stool|bedside|crate|box|suitcase|umbrella_stand)$/, light = l => l.map(e => LIGHT.test(e.stuff) ? { ...e, soft: true } : e);
  // Four walls of a house w x d with their holes; what the workshop alone knows how to draw: own(name, ...), solid like the rest.
  const walls = (w, d, front, back, left = [], right = []) => { const X = w / 2 - T / 2, Z = d / 2 - T / 2; return [['x', Z, -w / 2, w / 2, T, front], ['x', -Z, -w / 2, w / 2, T, back], ['z', -X, T - d / 2, d / 2 - T, T, left], ['z', X, T - d / 2, d / 2 - T, T, right]]; };
  const own = (name, x, z, yaw, hx, hz, h, o = {}) => ({ own: name, x, z, yaw, hx, hz, h, ...o });
  // A hearth with its back to a gable (side -1: the left one, at the inner face x), as deep as a cupboard, its fire on the floor.
  const hearth = (x, z, side, wide = 2.1, o = {}) => own('hearth', x - side * .36, z, -side * H, wide / 2, .36, 2.3, { wide, ...o });
  const door = (mid, way = 'door', w = .95, head = 2.05) => [mid, w, 0, head, way], win = (mid, w = 1, kind = 'open', sill = .8, head = 1.85, o) => o ? [mid, w, sill, head, kind, o] : [mid, w, sill, head, kind];
  const leaf = (mid, z, o = {}) => ({ x: mid - .455, z, yaw: 0, leaf: 'cour_leaf', open: -1.8, ...o });
  const butt = (x, z) => own('butt', x, z, 0, .33, .33, .88);
  // A table of boards, older than anybody's memory (what stands on it: onto(S('table', ...)) at the same place).
  const board = (x, z, yaw, w = 1.25, d = .72) => own('board', x, z, yaw, w / 2, d / 2, .76);
  const EMBER = [1, .5, .17], FIRE = { color: EMBER, bare: true, live: .35, reach: 10, power: 1.05, size: .03 };
  function house(id, plan, ...skins) { P.house(id, { h: 2.3, cell: -2.6, lits: ['a'], far: 380, farIn: 62, ...plan, insides: Object.fromEntries(Object.entries(plan.insides).map(([v, l]) => [v, light(l)])) }); for (const [s, more] of skins) P.house(s, { h: 2.3, cell: -2.6, lits: ['a'], far: 380, farIn: 62, ...plan, ...more, insides: P.HOUSES.get(id).insides, like: id }); }

  P.part('cour_leaf', { size: [1.8, 2.05, .14], far: 100, keep: 0, shadow: false, solid: { x: .45, hx: .45, hz: .05, h: 2.05 } });
  P.part('cour_halves', { size: [2.1, 2.1, 1.1], far: 100, keep: 0, shadow: false, solid: { x: .5, hx: .5, hz: .05, h: 2.1 } });        // a stable door: its upper half stands open

  /* ---------------------------------------------------------------- A: the cottage */
  // The house-place with its hearth, and one more room behind a wall of boards; the back door is in that one.
  house('cour_a', {
    w: 10.4, d: 6.4, storeys: 1, tall: 3.1, eaves: 3.05, size: [10.6, 7.2, 7.1], up: [],
    out: walls(10.4, 6.4, [win(-3.1), door(-.7), win(2.6)], [win(-2.6, .75, 'pane', 1, 1.8), door(1.45, 'arch'), win(3.8, .7, 'pane', 1, 1.8)]),
    in: [['z', .5, -2.8, 2.8, .14, [door(-1.2, 'arch')]]], zones: [['house', -5.2, -3.2, .5, 3.2], ['back', .5, -3.2, 5.2, 3.2]],
    doors: [leaf(-.7, 3)], lamps: [{ ...FIRE, x: -3.75, y: 1.0, z: .1 }], rooms: [{ id: 'house', x: -1.6, z: 0, hx: 1.6, hz: 2.2 }, { id: 'back', x: 2.8, z: .4, hx: 1.6, hz: 1.4 }], finds: [[-2.2, -2.1], [3.9, 1.6]],
    insides: {
      // somebody has just got up from the settle
      a: [hearth(-4.8, .1, -1), own('settle', -2.75, .55, -H, .75, .27, 1.3), board(-2.35, -2.42, 0), onto(B('table', 'x', -2.8, -2.35, 1), 'teapot', .1, 0), S('chair', -1.35, -2.3, -H + .2), B('shelves_bare', 'x', 2.8, -3.1, -1), S('rug', -3.1, -.6, .1, { w: 1.3 }), B('clock_wall', 'z', .43, 1.2, -1),
        B('bed_shape', 'z', 4.8, 1.55, -1, { w: 1.1 }), S('bedside', 4.55, .7, -H), onto(S('bedside', 4.55, .7, -H), 'desk_lamp', 0, 0), B('wardrobe', 'z', 4.8, -1.6, -1), S('chair', 3.1, .5, 2.4)],
      // laid for four, washed, swept; the beds are stripped
      b: [hearth(-4.8, .1, -1), S('table_laid', -2.35, .2, H + .06), S('chair', -3.05, .1, H), S('stool', -1.6, .35, -H), S('chair_down', -2.2, 1.45, .4), S('sacks', -4.2, 2.3, H), S('bucket', -1.2, -2.45, 0), B('bed_bare', 'z', 4.8, 1.5, -1, { w: 1.2 }), S('cot', 1.15, 1.9, 0), S('suitcase', 3.0, 1.2, .4), S('chair', 4.4, -1.4, -H)]
    }
  }, ['cour_a2'], ['cour_a3', { size: [10.6, 8.7, 7.1] }]);

  /* ---------------------------------------------------------------- B: gable to the lane */
  house('cour_b', {
    w: 6.4, d: 8.4, storeys: 3, tall: 6.4, size: [6.7, 11.6, 9.2], up: [], jetty: { y: 2.42, h: 4.05, out: .45 }, roof: { hx: 3.14, hz: 4.3, h: 4 },
    out: walls(6.4, 8.4, [door(-1.75), win(1.0, 1.7, 'open', .75, 1.95)], [win(-1.1, .9, 'pane', .95, 1.85), door(1.7, 'arch')]),
    in: [['x', -.2, -2.8, 2.8, .14, [door(.75, 'arch')]]], zones: [['front', -3.2, -.2, 3.2, 4.2], ['back', -3.2, -4.2, 3.2, -.2]],
    doors: [leaf(-1.75, 4)], lamps: [{ ...FIRE, x: 1.75, y: 1.1, z: 1.9 }], rooms: [{ id: 'front', x: 0, z: 1.8, hx: 1.2, hz: 1.5 }, { id: 'back', x: 0, z: -2.1, hx: 2, hz: 1.2 }], finds: [[-1.9, -2.9]],
    insides: {
      // one who mended clocks
      a: [hearth(2.8, 2.1, 1, 1.8), S('stairs', -2.36, 1.3, 0, { side: 1 }), S('workbench', 1.2, 3.35, PI, { w: 1.5, d: .5 }), own('clockwall', -1.1, -.125, 0, .9, .05, 1.2, { y: .85, soft: true }), S('stool', .9, 2.65, 0), S('armchair', -.45, 1.25, H + .3), B('sink', 'x', -3.8, -1.6, 1, { w: 1 }), board(-.6, -2, .1), S('chair', -.6, -2.7, 0), B('shelves_bare', 'z', 2.8, -1.6, -1), S('sacks', -2.15, -1.2, .4)],
      // a candle, a bed brought down, and every chair turned to it
      b: [hearth(2.8, 2.1, 1, 1.8, { cold: true }), S('stairs', -2.36, 1.3, 0, { side: 1 }), S('chair', 1.4, 3.4, PI + .2), B('mirror', 'x', -.13, -1.3, 1), S('chair', .2, 1.7, -.2), B('bed_shape', 'z', -2.8, -2.9, 1, { w: 1 }), S('chair', -.35, -3.2, -H), S('chair', -.3, -2.6, -H - .1), S('chair', -.4, -1.7, -H - .5), S('chair', -1.6, -1.0, PI), B('drawers', 'z', 2.8, -1.7, -1), onto(B('drawers', 'z', 2.8, -1.7, -1), 'clock', 0, 0)]
    }
  }, ['cour_b2']);

  /* ---------------------------------------------------------------- G: the archway */
  const KEYS = { x: 1.55, y: 1.42, z: -2.74 };                 // the board of keys in the porter's room: its middle, in the house's own metres
  house('cour_g', {
    w: 12.4, d: 6.4, h: 2.45, storeys: 2, tall: 5, eaves: 4.95, size: [12.6, 8.6, 7.1],
    out: walls(12.4, 6.4, [[-4.45, 2.7, 0, 2.4, 'arch'], win(-1.1, 1.1), door(1.5), win(3.9, 1.1)], [[-4.45, 2.7, 0, 2.4, 'arch'], win(.1, 1, 'pane', .95, 1.85), win(3.6, 1, 'pane', .95, 1.85)]),
    up: [[0, -4.45, 1.15, 3.2, 4.35], [0, -1.1, 1, 3.2, 4.35], [0, 1.5, 1, 3.2, 4.35], [0, 3.9, 1, 3.2, 4.35], [1, -4.45, .8, 3.3, 4.25], [1, 1.2, .8, 3.3, 4.25]],
    in: [['z', -3, -2.8, 2.8, .2, [door(-.9, 'arch')]]], zones: [['way', -6.2, -3.2, -3, 3.2], ['room', -3, -3.2, 6.2, 3.2]],
    doors: [leaf(1.5, 3)], lamps: [{ ...FIRE, x: 4.6, y: 1.05, z: 0 }, { x: KEYS.x - .1, y: 1.95, z: KEYS.z + 1.15, power: .85, reach: 8, kind: 'tin' }], rooms: [{ id: 'room', x: 1.2, z: 0, hx: 3, hz: 1.8 }], finds: [[-1.9, 2.1], [3.4, -2.1]],
    insides: {
      // the porter's room: he had the keys of all the courts
      a: [hearth(5.8, 0, 1), own('keys', KEYS.x, KEYS.z, 0, .55, .05, .7, { y: 1.05, soft: true }), S('desk_office', -1.25, 2.3, PI), onto(S('desk_office', -1.25, 2.3, PI), 'desk_lamp', .45, 0), S('chair_office', -1.25, 1.55, 0), S('armchair', 3.7, 1.0, 2.0), board(2.2, -2.38, 0, .9, .6), B('bed_unmade', 'x', -2.8, -.3, 1, { w: .95 }), S('rug', 3.6, -.2, H, { w: 1.6 }), S('bench', 5.1, 2.2, -H, { w: 1 }), butt(4.7, -2.35), butt(5.4, -2.3), S('sacks', 3.7, -2.4, .2)]
    }
  });
  P.COURT_KEYS = Object.freeze(KEYS);

  /* ---------------------------------------------------------------- W: the weavers' row */
  house('cour_w', {
    w: 14, d: 6.6, storeys: 2, tall: 5.1, eaves: 5.05, size: [14.2, 8.8, 8.2], fore: 1.05,
    out: walls(14, 6.6, [win(-4.4, 1.5), door(-1.3), win(1.7, 1.5)], [win(-4.2, 1, 'pane', .95, 1.85), door(3.1, 'arch'), win(5.4, .9, 'pane', .95, 1.85)]),
    up: [[0, -3.75, 5.4, 3.0, 4.3, 'pane', { bars: 0 }], [0, 2.15, 4.5, 3.0, 4.3, 'pane', { bars: 0 }], [1, -4, 1, 3.2, 4.2], [1, 3, 1, 3.2, 4.2]],
    extra: [{ x: 6.35, z: 3.8, hx: .65, hz: .5, h: 2.4 }, { x: 5.15, z: 3.8, hx: .55, hz: .5, h: 1.75 }, { x: 4.05, z: 3.8, hx: .55, hz: .5, h: .85 }],
    in: [['z', .15, -2.9, 2.9, .14, [door(-1.7, 'arch')]]], zones: [['house', -7, -3.3, .15, 3.3], ['shop', .15, -3.3, 7, 3.3]],
    doors: [leaf(-1.3, 3.1)], lamps: [{ ...FIRE, x: -5.5, y: 1.05, z: 0 }, { x: 3.3, y: 1.95, z: 1.1, power: 1, reach: 10, kind: 'tin' }], rooms: [{ id: 'house', x: -2.8, z: 0, hx: 2.2, hz: 2 }, { id: 'shop', x: 3.4, z: 1, hx: 2.6, hz: 1.4 }], finds: [[-2.6, -2.1], [5.6, 2]],
    insides: { a: [hearth(-6.6, 0, -1, 2.2), board(-3.2, .3, .12), onto(S('table', -3.2, .3, .12), 'cups', .2, 0), S('chair', -3.3, 1.05, PI), S('chair', -3.0, -.5, 0), S('chair_down', -1.7, 1.0, .5), B('sink', 'x', -2.9, -4.2, 1, { w: 1 }), B('shelves_bare', 'x', -2.9, -2.2, 1, { w: 1.2 }), own('loom', 4.9, .75, 0, 1, .95, 1.9), B('sacks', 'z', 6.6, -1.4, -1), B('shelves_bare', 'x', -2.9, 1.35, 1, { w: 1.4 }), S('boxes', 1.0, 2.35, .3), S('stool', 4.9, -.75, 0)] }
  });

  /* ---------------------------------------------------------------- S: workshops */
  house('cour_s', {
    w: 9, d: 6.8, h: 2.4, storeys: 2, tall: 5, size: [9.3, 9.2, 7.9], up: [], jetty: { y: 2.52, h: 2.5, out: .35 },
    out: walls(9, 6.8, [win(1.55, 3.1, 'open', .72, 2.05, { bars: 5 }), door(-2.4, 'door', 1.05, 2.1)], [door(-2.6, 'arch'), win(1.4, 1.1, 'pane', 1, 1.9)]),
    in: [], zones: [['shop', -4.5, -3.4, 4.5, 3.4]],
    doors: [leaf(-2.4, 3.2, { leaf: 'cour_halves', x: -2.9 })], lamps: [{ x: 1.3, y: 1.95, z: .5, power: .9, reach: 11, kind: 'tin' }], rooms: [{ id: 'shop', x: -1, z: 0, hx: 2, hz: 2 }], finds: [[1.4, 2.2], [-3.6, -.4]],
    insides: {
      // the printer's: a press, cases of type, and sheet after sheet hung up to dry, all of them blank
      a: [own('press', 2.9, -1.3, -.35, .62, .85, 1.95), own('sheets', .3, .2, 0, 3.4, 1.6, .5, { y: 1.72, soft: true }), own('cases', 1.6, 2.35, PI, 1.35, .32, 1.15), S('stool', 1.3, 1.6, 0), board(-3.72, .2, H, 1.9), onto(S('table', -3.72, .2, H), 'newspapers', -.35, 0), onto(S('table', -3.72, .2, H), 'newspapers', .4, .1), B('shelves_bare', 'x', -3, -.6, 1, { w: 1.8 }), S('boxes', .9, -.5, .3), S('bucket', 1.75, -2.6, 0)],
      // the cobbler's: boots nobody came back for
      b: [own('lasts', -.64, -2.88, 0, 1.34, .12, 1.2, { y: .8, soft: true }), S('workbench', 1.5, 2.45, PI, { w: 2 }), onto(S('workbench', 1.5, 2.45, PI, { w: 2 }), 'tools', .3, 0), S('stool', 1.5, 1.75, 0), own('boots', -3.95, .3, H, 1.3, .16, 1.75), S('counter', -.9, .6, -H, { w: 1.7 }), S('armchair', 3.3, -.3, -H + .3), S('boxes', 3.5, -2.4, .2), S('sacks', 1.4, -2.5, .1), S('chair', -3.5, 2.3, 2.4)]
    }
  }, ['cour_s2']);

  /* ---------------------------------------------------------------- F: smithy, cooperage */
  house('cour_f', {
    w: 9.6, d: 6.6, h: 2.5, storeys: 1, tall: 3.4, eaves: 3.35, size: [9.8, 7.2, 7.4], up: [],
    out: walls(9.6, 6.6, [[1.7, 2.7, 0, 2.35, 'arch'], door(-3.1, 'door', 1.05, 2.1)], [door(-2.7, 'arch'), win(2.4, .8, 'pane', 1.1, 1.8)]),
    in: [], zones: [['shop', -4.8, -3.3, 4.8, 3.3]],
    doors: [leaf(-3.1, 3.1, { leaf: 'cour_halves', x: -3.6 })], lamps: [{ x: 2.9, y: 1.35, z: -1.0, color: [1, .4, .1], bare: true, live: .5, reach: 13, power: 1.6, size: .03 }], rooms: [{ id: 'shop', x: 0, z: .6, hx: 2.6, hz: 1.4 }], finds: [[-3.6, .2]],
    insides: {
      a: [own('forge', 3.55, -2.05, 0, .82, .82, 2.5), own('anvil', 1.75, -.75, .4, .36, .3, .82), butt(3.95, .3), B('workbench', 'z', -4.4, .1, 1, { w: 2 }), onto(B('workbench', 'z', -4.4, .1, 1, { w: 2 }), 'tools', -.3, 0), own('irons', -.4, -2.85, 0, 1.3, .1, 1.5, { y: .7, soft: true }), S('bucket', 1.1, -2.4, 0), S('sacks', 3.8, 2.3, H)],
      b: [own('cask', .9, -.7, 0, .5, .5, 1.05), butt(2.3, -2.45), butt(3.05, -2.4), butt(3.9, -2.3), butt(3.95, -1.5), butt(3.9, .4), butt(3.75, 1.3), own('hoops', -4.36, 0, H, 1.2, .06, 1.6, { y: .5, soft: true }), S('stool', .1, .1, 0), butt(-.5, -2.3), S('tools', .3, -1.2, .6, { y: .03 }), own('staves', -1.35, -2.55, 0, .45, .3, 1.3)]
    }
  }, ['cour_f2', { lamps: [{ x: -.3, y: 2, z: .3, power: .9, reach: 11, kind: 'tin' }] }]);

  /* ---------------------------------------------------------------- M: the merchant's */
  {
    const five = [-4, -2.05, 0, 2.05, 4], up = (y0, y1) => five.flatMap(x => [[0, x, .95, y0, y1], ...(Math.abs(x) > 3 || !x ? [[1, x, .9, y0 + .1, y1]] : [])]);
    house('cour_m', {
      w: 10.8, d: 8.8, h: 2.7, storeys: 3, tall: 8, eaves: 8, size: [11.4, 12.6, 9.8], roof: { hx: 5.3, hz: 4.3, h: 5 },
      out: walls(10.8, 8.8, [win(-4, 1, 'open', .8, 2.25), win(-2.05, 1, 'open', .8, 2.25), door(0), win(2.05, 1, 'open', .8, 2.25), win(4, 1, 'open', .8, 2.25)], [win(-3.2, 1, 'pane', .9, 2.15), door(.35, 'arch'), win(3.2, 1, 'pane', .9, 2.15)]),
      up: [...up(3.55, 5.0), ...up(6.0, 7.2)],
      in: [['z', -1.15, -4, 4, .14, [door(1.9, 'arch')]], ['z', 1.15, -4, 4, .14, [door(1.9, 'arch')]]], zones: [['best', -5.4, -4.4, -1.15, 4.4], ['hall', -1.15, -4.4, 1.15, 4.4], ['dine', 1.15, -4.4, 5.4, 4.4]],
      doors: [leaf(0, 4.2, { leaf: 'terr_leaf_black' })], lamps: [{ x: 3.1, y: 2.05, z: -.4, power: .9, reach: 11, live: .2 }, { x: -3.1, y: 2.05, z: 1.4, power: .7, reach: 10 }], rooms: [{ id: 'dine', x: 3, z: 2.4, hx: 1.6, hz: 1 }, { id: 'best', x: -3, z: 0, hx: 1.5, hz: 3 }], finds: [[-3.9, -3.2], [4.4, 3.3]],
      insides: { a: [S('stairs', -.65, -1.35, PI, { side: -1 }), 
        // dinner for six, long ago
        S('table_long', 3.1, -.6, H, { w: 2.6 }), onto(S('table_long', 3.1, -.6, H, { w: 2.6 }), 'plates', -.2, 0), ...[-1.3, .1].flatMap(z => [S('chair', 2.4, z, H), S('chair', 3.8, z, -H)]), S('chair_down', 3.2, 1.35, .3), B('fireplace_cold', 'z', 5, -.6, -1), B('shelves_bare', 'x', 4, 3.0, -1, { w: 1.4 }), B('mirror', 'z', 4.64, -.6, -1),
        // and the room where nobody sat
        hearth(-5, -.4, -1, 1.9, { cold: true, fine: true }), B('piano', 'x', -4, -2.0, 1), S('sofa', -3.1, -.6, -H), B('shelves_bare', 'x', 4, -3.05, -1, { w: 1.2 }), S('armchair', -4.2, 1.4, 2.5), S('rug', -3.4, -.4, H, { w: 2.4 }), B('clock_wall', 'z', -1.22, -1.4, -1)] }
    });
  }

  /* ---------------------------------------------------------------- N: the inn */
  house('cour_n', {
    w: 15, d: 7, h: 2.5, storeys: 2, tall: 5.2, eaves: 5.15, size: [15.6, 9.6, 9.2], aft: 1.7,
    out: walls(15, 7, [win(-5, 2, 'open', .75, 2.0, { bars: 3 }), door(-1.6), win(1.2, 2, 'open', .75, 2.0, { bars: 3 }), win(5.2, 1.4, 'open', .75, 2.0)], [win(-4.6, 1, 'pane', .95, 1.9), door(.9, 'arch'), win(4.6, 1, 'pane', .95, 1.9)]),
    up: [[0, -5, 1.1, 3.3, 4.5], [0, -1.6, 1.1, 3.3, 4.5], [0, 1.2, 1.1, 3.3, 4.5], [0, 5.2, 1.1, 3.3, 4.5], [1, -5.4, .9, 2.75, 4.5, 'pane', { bars: 0 }], [1, -2, .8, 3.3, 4.3], [1, 1.2, .9, 2.75, 4.5, 'pane', { bars: 0 }], [1, 4.4, .8, 3.3, 4.3]],
    extra: [...[-7.2, -3.6, 0, 3.6].map(x => ({ x, z: -4.95, r: .11, h: 4.8 })), { x: 6.6, z: -4.35, hx: .7, hz: .75, h: 2.3 }, { x: 5.2, z: -4.35, hx: .7, hz: .75, h: 1.5 }, { x: 4.1, z: -4.35, hx: .4, hz: .75, h: .6 }],
    in: [['z', 3.3, -3.1, 3.1, .14, [door(-.6, 'arch')]]], zones: [['tap', -7.5, -3.5, 3.3, 3.5], ['snug', 3.3, -3.5, 7.5, 3.5]],
    doors: [leaf(-1.6, 3.3)], lamps: [{ ...FIRE, x: -5.9, y: 1.05, z: .3 }, { x: -.2, y: 2, z: .2, power: .8, reach: 11 }], rooms: [{ id: 'tap', x: -2, z: .4, hx: 2.6, hz: 1.4 }, { id: 'snug', x: 5.4, z: 0, hx: 1.4, hz: 2 }], finds: [[-3.8, 1.5], [5.6, -2.2]],
    insides: { a: [hearth(-7.1, .3, -1, 2.3), S('bar', -2.9, -1.75, 0, { w: 4 }), B('shelves_bare', 'x', -3.1, -2.4, 1, { w: 1.8 }), butt(-4.4, -2.7), butt(-5.1, -2.65), butt(-5.8, -2.6), own('settle', -5.3, 2.35, -H - .6, .75, .27, 1.3), board(-3.9, 1.6, .1), onto(S('table', -3.9, 1.6, .1), 'cups', -.2, .1), S('stool', -3.6, .9, 0), S('chair_down', -2.8, 2.2, .7), board(1.7, 1.9, H), S('bench', 2.7, 1.9, -H, { w: 1.5 }), S('stool', .9, 2.1, 0), board(5.7, 1.4, .05), onto(S('table', 5.7, 1.4, .05), 'cups', .1, 0), S('stool', 5.5, 2.0, PI), S('chair', 5.8, .7, 0), B('fireplace_cold', 'z', 7.1, .2, -1), own('settle', 5.6, -2.75, 0, .75, .27, 1.3)] }
  });

  // Which rooms go with which shell (what glows in its windows is made for them): so a block needs no more kinds of parts than houses.
  P.COURT_ROOMS = Object.freeze({ cour_a: 'a', cour_a2: 'b', cour_a3: 'a', cour_b: 'a', cour_b2: 'b', cour_g: 'a', cour_w: 'a', cour_s: 'a', cour_s2: 'b', cour_f: 'a', cour_f2: 'b', cour_m: 'a', cour_n: 'a' });

  /* ---------------------------------------------------------------- walls, vaults */
  const run = (id, w, solid) => P.part(id, { size: [w, 2.95, .75], far: 260, keep: 0, solid });
  run('cour_wall', 6.05, { hx: 3, hz: .16, h: 2.5 }); run('cour_wall_b', 6.05, { hx: 3, hz: .16, h: 2.4 });                             // whitewashed with a tarred foot; brick, bellied out
  run('cour_gate', 4.05, [{ x: -1.35, hx: .65, hz: .17, h: 2.7 }, { x: 1.35, hx: .65, hz: .17, h: 2.7 }, { hx: .7, hz: .17, y0: 2.15, h: 2.7 }]);
  // A short wall out into an alley, from its foot at x 0 along +x (1.5 m, or 2.4 m where the house stands back): one cannot see past it.
  for (const [id, l] of [['cour_stub', 1.5], ['cour_stub_l', 2.4]]) P.part(id, { size: [l + .25, 2.75, .6], far: 160, keep: 0, solid: { x: l / 2 - .02, hx: l / 2 + .03, hz: .19, h: 2.2 } });
  P.part('cour_vault', { size: [3.5, 6.4, 5], far: 320, keep: 0, solid: [{ x: -1.35, hx: .32, hz: 2.3, h: 4.8 }, { x: 1.35, hx: .32, hz: 2.3, h: 4.8 }, { hx: 1.05, hz: 2.3, y0: 2.3, h: 4.8 }], roof: { hx: 1.6, hz: 2.3, h: 2.6 } });
  P.part('cour_wash', { size: [3.4, 1.5, .5], far: 110, keep: 0, hangs: true });
  P.part('cour_privy', { size: [2.7, 2.5, 2.1], far: 160, solid: { hx: 1.25, hz: .75, h: 2.1 } });                             // two of them under one roof, and a heap of coal in the third

  /* ---------------------------------------------------------------- what one finds */
  P.part('cour_well', { size: [2.6, 3.15, 2.2], far: 200, solid: [{ r: .82, h: .85 }, { x: -1.02, r: .1, h: 2.4 }, { x: 1.02, r: .1, h: 2.4 }] });
  P.part('cour_well_rope', { size: [.3, 1.6, .3], far: 90, keep: 0, hangs: true, shadow: false });
  P.part('cour_clocks', { size: [4.4, 2.35, .7], far: 160, keep: 0, solid: { z: -.03, hx: 2.05, hz: .27, h: 2 } });                    // seven that stood in halls, side by side, all at five past four
  P.part('cour_clocks_b', { size: [2.0, 1.15, 1.2], far: 120, solid: { hx: 1, hz: .48, h: .85 } });                              // and a barrow full of the ones that hung
  P.part('cour_masks', { size: [4.6, 2.05, .6], far: 150, keep: 0, solid: [{ x: -2.2, r: .07, h: 2 }, { x: 2.2, r: .07, h: 2 }, { hx: 2.1, hz: .05, y0: 1, h: 1.9 }] });
  P.part('cour_table', { size: [6.6, 1.25, 2.1], far: 150, keep: 0, solid: [{ hx: 3.15, hz: .42, h: .76 }, { z: .8, hx: 2.7, hz: .14, h: .44 }, { z: -.8, hx: 2.7, hz: .14, h: .44 }] });
  P.part('cour_table_lit', { size: [6.6, 1.25, 2.1], far: 170, keep: 0, hangs: true, shadow: false });
  P.part('cour_booth', { size: [2.6, 3.0, 4.8], far: 200, keep: 0, solid: { z: -1.75, hx: .72, hz: .55, h: 2.6 } });                      // front +z; three rows of little stools before it
  P.part('cour_ladder', { size: [.7, 3.7, 1.35], far: 130, keep: 0, solid: { z: .5, hx: .24, hz: .3, h: 1.6 } });                         // leans toward -z: a lamp or a wall at z = -.55
  P.part('cour_cart', { size: [1.4, 1.35, 3.1], far: 140, solid: [{ z: .3, hx: .62, hz: .95, h: .85 }] });
  return P;
});
