// The Folded Town's terraces: plans of the houses that share their walls, and what stands behind and before them. Shapes:
// scripts/town/build/terrace.mjs. A row is made of units 6.5 m wide: a pair (two houses, mirrored) is two of them.
//
//   terr_a a2 a3    flat-fronted pair, straight onto the pavement (brick, sooty yellow, painted cream)
//   terr_b b2 b3    pair with bay windows; stands 2.1 m back behind terr_front_a | b (low walls, gates, privet)
//   terr_c c2       pair of three storeys with cellar gratings
//   terr_e e2 e3    one house whose gables carry a painted advertisement (e3: bare ones): the end of a row, beside a lane's mouth
//   terr_shop shop2 the corner house, 9.6 m square, its door cut across the corner (+x, +z); the second is shut up for good
//   terr_gap gap2   the gap tooth: one house gutted by fire, one opened by a bomb; its lamp is embers, or a bulb upstairs
//   terr_x x2       the sealed house (story): boarded up, one way in; the fuse box is at the far end of it
//   terr_yard_a b c, terr_yard_s      the yards behind a pair, and behind one house: 7.2 m deep, their front to the house's back
// The same house in another colour is `like` the first: it has its rooms, and shell, doors and lit windows of its own.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, U = 6.5, { stuff: S, backto: B, with: W, onto, mirrored, dining } = P;

  // (What one can kick aside stops nobody: a chair that does is a trap when one is chased through a kitchen, and a third of the solids of a block.)
  const LIGHT = /^(chair|chair_down|stool|umbrella_stand|bedside|crate|box|suitcase)$/, light = list => list.map(e => LIGHT.test(e.stuff) ? { ...e, soft: true } : e);
  const house = (id, plan) => P.house(id, plan.insides ? { ...plan, insides: Object.fromEntries(Object.entries(plan.insides).map(([v, l]) => [v, light(l)])) } : plan);

  /* ---------------------------------------------------------------- doors of their own */
  const leaf = (name, w = .9, h = 2.05) => P.part(name, { size: [w * 2, h, .12], far: 120, keep: 0, shadow: false, solid: { x: w / 2, hx: w / 2, hz: .05, h } });
  for (const c of ['green', 'oxblood', 'blue', 'cream', 'black']) leaf('terr_leaf_' + c);
  P.part('terr_nailed', { size: [2.3, 2.15, .3], far: 160, keep: 0, solid: { x: .47, hx: .5, hz: .07, h: 2.1 } });      // the sealed houses' door, planks and all

  /* ---------------------------------------------------------------- one house of a pair, its party wall at x = 0, its own to the right */
  // Hall with the stairs along the party wall, front room, and the kitchen right across the back.
  const HALL = 2.35, MID = .3;
  const half = (s, d, win, way = 'open') => ({
    front: [[s * 4.55, win, .72, 2.18, way], [s * 1.5, .95, 0, 2.05, 'door']],
    back: [[s * 4.5, 1.1, .95, 2.08, 'pane'], [s * 1.6, .95, 0, 2.05, 'door']],
    in: [['z', s * HALL, MID, d / 2 - .3, .12, [[1.2, .9, 0, 2.05, 'arch']]], ['x', MID, Math.min(s * .1, s * 6.4), Math.max(s * .1, s * 6.4), .12, [[s * 1.45, .9, 0, 2.05, 'arch'], [s * 4.9, .9, 0, 2.05, 'arch']]]],
    zones: [['hall' + (s > 0 ? '' : '2'), 0, MID, s * HALL, d / 2], ['front' + (s > 0 ? '' : '2'), s * HALL, MID, s * U, d / 2], ['kitchen' + (s > 0 ? '' : '2'), 0, -d / 2, s * U, MID]].map(([n, a, b, c, e]) => [n, Math.min(a, c), b, Math.max(a, c), e]),
    doors: [s > 0 ? { x: 1.045, z: d / 2 - .15, yaw: 0, open: -2.2 } : { x: -1.955, z: d / 2 - .15, yaw: 0, open: -1.75 }],
    rooms: [{ id: 'front', x: s * 4.3, z: 2.2, hx: 1.8, hz: 1.7 }, { id: 'hall', x: s * 1.6, z: 2.3, hx: .5, hz: 1.6 }, { id: 'kitchen', x: s * 3.2, z: -1.9, hx: 2.8, hz: 1.9 }],
    lamps: [{ x: s * 4.3, y: 2.1, z: 2.2 }, { x: s * 3.4, y: 2.1, z: -1.9, power: .7 }]
  });
  // (one lamp for a whole house: what falls through the doorway is all its kitchen gets. A block may have sixty)
  const bright = l => ({ ...l, power: 1, reach: 13 });
  // Furniture, for the right-hand house (mirrored for its twin). Depth 8.8: the front wall's inside at z = 4.1, the back one's at -4.1.
  const wall = 6.26;
  const hall = (o = {}) => [S('stairs', .54, 1.74, 0, { side: 1 }), B('coat_hooks', 'z', 2.29, 2.75, -1, o), ...(o.bare ? [] : [S('shoes', 2.06, 2.2, PI / 2), S('umbrella_stand', 2.1, 3.55, 0)])];
  const PARLOUR = {
    // a sofa, a set, the gas fire still burning
    set: () => [B('fireplace', 'z', wall, 2.3, -1), B('mirror', 'z', wall - .36, 2.3, -1), B('sofa', 'x', 4.1, 4.3, -1), S('tv', 2.88, 3.62, 2.2), S('armchair', 5.72, 3.55, -2.3), B('sideboard', 'z', 2.41, 2.35, 1, { w: 1.1 }), S('rug', 4.35, 2.2, PI / 2), S('coffee_table', 4.4, 2.45, .08), B('clock_wall', 'x', MID + .06, 3.6, 1)],
    // the best room, for visitors and the dead: a piano, and all its chairs to the wall
    best: () => [B('fireplace_cold', 'z', wall, 2.3, -1), ...((p) => [p, onto(p, 'frames', -.3, 0), onto(p, 'clock', .35, .02)])(B('piano', 'z', 2.41, 2.65, 1)), S('chair', 3.5, 2.7, -PI / 2 + .2), S('rug', 4.6, 2.3, 0), S('armchair', 5.6, 3.5, -2.5), B('china_cabinet', 'x', 4.1, 3.05, -1), S('table_small', 4.6, 3.3, 0), onto(S('table_small', 4.6, 3.3, 0), 'doll', 0, 0, .3), B('pictures', 'x', MID + .06, 3.6, 1), S('chair', 5.85, .85, -PI / 2)],
    // somebody was nursed down here to the end
    sick: () => [B('fireplace_cold', 'z', wall, 2.3, -1), S('bed_shape', 3.15, 3.05, 0, { w: 1 }), S('bedside', 3.98, 2.32, 0), onto(S('bedside', 3.98, 2.32, 0), 'bottles', 0, 0), S('chair', 4.5, 3.1, -PI / 2 - .2), S('chair', 5.1, 3.55, -PI / 2 - .6), S('bucket', 3.95, 3.3, 0), B('wardrobe', 'x', MID + .06, 3.82, 1), S('rug', 4.9, 2.2, PI / 2)],
    // half packed: they thought there would be time
    packed: () => [B('fireplace_cold', 'z', wall, 2.3, -1), S('boxes', 3, 3.5, .1), S('boxes', 3.05, 2.45, 1.7), S('suitcase', 4.2, 3.2, .4), S('suitcase', 4.6, 2.7, 1.3), S('mattress', 5.15, 2.6, .12), B('sideboard', 'x', 4.1, 4.9, -1), S('chair_down', 3.9, 1.6, .7), S('box', 5.85, .8, .3), S('newspapers', 4.1, 2.35, .8, { y: .03 })],
    // the set still on, and one chair before it
    watch: () => [B('fireplace_cold', 'z', wall, 2.3, -1), S('tv_on', 3.0, 3.5, 2.36), S('armchair', 4.75, 2.35, -.96), S('table_small', 5.72, 3.3, 0), onto(S('table_small', 5.72, 3.3, 0), 'plates', 0, .05), S('rug', 4.3, 2.4, .2), B('bookcase', 'x', MID + .06, 3.4, 1, { w: 1.1 }), B('pictures', 'z', 2.41, 2.55, 1), S('lamp_standard', 5.8, .9, 0)]
  };
  const KITCHEN = {
    laid: () => [B('sink', 'x', -4.1, 4.5, 1), B('cooker', 'z', wall, -2.1, -1), onto(B('cooker', 'z', wall, -2.1, -1), 'kettle', 0, .05), B('unit', 'x', -4.1, 3.2, 1, { w: 1.1 }), B('larder', 'z', .1, -2.5, 1), B('cupboard_wall', 'x', -4.1, 3.2, 1, { w: 1 }), ...dining(3.35, -1.95, PI / 2 + .05), B('clock_wall', 'x', MID - .06, 3.2, -1), B('unit', 'z', wall, -3.15, -1, { w: .9 })],
    wash: () => [B('sink', 'x', -4.1, 4.5, 1), B('cooker', 'z', wall, -1.5, -1), B('mangle', 'x', -4.1, 3.1, 1), S('clothes_horse', 4.9, -2.1, .5), B('fridge', 'z', .1, -2.1, 1), B('unit', 'z', wall, -2.6, -1, { w: 1.2 }), onto(B('unit', 'z', wall, -2.6, -1, { w: 1.2 }), 'pans', .1, 0), S('table', 2.6, -1.95, .08), onto(S('table', 2.6, -1.95, .08), 'teapot', .1, .05), onto(S('table', 2.6, -1.95, .08), 'cups', -.25, 0), S('chair', 2.55, -1.3, PI + .1), S('chair', 2.7, -2.6, -.12), S('ironing_board', 3.1, -.35, 0)],
    left: () => [B('sink', 'x', -4.1, 4.5, 1), B('fridge_open', 'z', wall, -3.1, -1), B('cooker', 'z', wall, -1.7, -1), B('larder', 'z', .1, -2.3, 1), S('table_small', 3.4, -1.7, .3), onto(S('table_small', 3.4, -1.7, .3), 'plates', 0, 0), S('chair_down', 3.0, -2.75, 1.1), S('chair', 4.25, -1.6, -PI / 2 + .3), S('bucket', 2.7, -3.7, 0), S('newspapers', 4.4, -2.9, .4, { y: .03 }), B('unit', 'x', -4.1, 3.05, 1, { w: 1 }), B('cupboard_wall', 'z', wall, -1.7, -1)],
    bath: () => [B('sink', 'x', -4.1, 4.5, 1), B('fireplace', 'z', wall, -2, -1), S('bath_full', 4.75, -2.05, PI / 2), S('stool', 4.6, -1.2, 0), S('bucket', 3.5, -1.5, 0), S('shoes', 5.1, -2.85, .2), B('unit', 'x', -4.1, 3.05, 1, { w: 1 }), B('cooker', 'z', .1, -2.6, 1), S('table', 2.7, -2.3, PI / 2), onto(S('table', 2.7, -2.3, PI / 2), 'newspapers', .1, .1), S('chair', 2.05, -1.75, PI / 2 + .3)]
  };
  const home = (front, kitchen, o) => [...hall(o), ...PARLOUR[front](), ...KITCHEN[kitchen]()], pair = (r, l) => [...r, ...mirrored(l)];
  const both = (d, win, ways = ['open', 'pane']) => { const R = half(1, d, win, ways[0]), L = half(-1, d, win, ways[1]); return { R, L, join: k => [...L[k], ...R[k]] }; };
  const doorsOf = (H, r, l) => [{ ...H.R.doors[0], leaf: 'terr_leaf_' + r }, { ...H.L.doors[0], leaf: 'terr_leaf_' + l }];

  /* ---------------------------------------------------------------- A: the flat-fronted pair */
  {
    const H = both(8.8, 1.25), up = [[0, -4.55, 1.15, 3.35, 4.75], [0, -1.5, .85, 3.35, 4.75], [0, 1.5, .85, 3.35, 4.75], [0, 4.55, 1.15, 3.35, 4.75], [1, -4.5, 1, 3.5, 4.7], [1, 4.5, 1, 3.5, 4.7], [1, -1.6, .7, 3.5, 4.4], [1, 1.6, .7, 3.5, 4.4], [0, -1.5, .84, 2.14, 2.42], [0, 1.5, .84, 2.14, 2.42]];
    const A = {
      w: 13, d: 8.8, h: 2.6, storeys: 2, size: [13.1, 9.9, 9.5], up,
      out: [['x', 4.25, -6.5, 6.5, .3, H.join('front')], ['x', -4.25, -6.5, 6.5, .3, H.join('back')], ['z', -6.38, -4.1, 4.1, .24, []], ['z', 6.38, -4.1, 4.1, .24, []]],
      in: [['z', 0, -4.1, 4.1, .2, []], ...H.join('in')], zones: H.join('zones'), rooms: H.join('rooms'), finds: [[5.9, 3.3], [-2.4, -3.2], [3.4, -1.9]],
      insides: { a: pair(home('set', 'laid'), home('best', 'left')), b: pair(home('watch', 'wash'), home('packed', 'bath')), c: pair(home('sick', 'left'), home('set', 'wash')) }
    };
    house('terr_a', { ...A, doors: doorsOf(H, 'oxblood', 'green'), lamps: [H.R.lamps[0], H.L.lamps[0], H.R.lamps[1]] });
    house('terr_a2', { ...A, like: 'terr_a', doors: doorsOf(H, 'blue', 'cream'), lamps: [bright(H.R.lamps[0])] });              // (only the right-hand house is at home)
    house('terr_a3', { ...A, like: 'terr_a', doors: doorsOf(H, 'black', 'oxblood'), lamps: [bright(H.L.lamps[0])] });
  }

  /* ---------------------------------------------------------------- B: the pair with bays */
  const BAY = s => ({ mid: s * 4.45, w: 2.5, out: .82, cant: .55, sill: .62, head: 2.16, roof: .52 });
  {
    const H = both(8.8, 2.2, ['open', 'open']); for (const s of [H.R, H.L]) { s.front[0][0] = Math.sign(s.front[0][0]) * 4.45; s.front[0][2] = .62; s.front[0][3] = 2.16; }
    const up = [[0, -4.45, 1.5, 3.4, 4.75], [0, -1.5, .8, 3.4, 4.75], [0, 1.5, .8, 3.4, 4.75], [0, 4.45, 1.5, 3.4, 4.75], [1, -4.5, 1, 3.5, 4.7], [1, 4.5, 1, 3.5, 4.7], [0, -1.5, .84, 2.14, 2.42], [0, 1.5, .84, 2.14, 2.42]];
    const Q = {
      w: 13, d: 8.8, h: 2.6, storeys: 2, size: [13.1, 9.9, 11], up, bays: [BAY(-1), BAY(1)], extra: [-1, 1].flatMap(s => [{ x: s * 4.45, z: 4.75, hx: .95, hz: .42, h: .6 }]),
      out: [['x', 4.25, -6.5, 6.5, .3, H.join('front')], ['x', -4.25, -6.5, 6.5, .3, H.join('back')], ['z', -6.38, -4.1, 4.1, .24, []], ['z', 6.38, -4.1, 4.1, .24, []]],
      in: [['z', 0, -4.1, 4.1, .2, []], ...H.join('in')], zones: H.join('zones'), rooms: H.join('rooms'), finds: [[5.9, 3.3], [-5.9, 3.3], [-3.4, -1.9]],
      insides: { a: pair(home('best', 'wash'), home('watch', 'laid')), b: pair(home('packed', 'laid'), home('sick', 'bath')) }
    };
    house('terr_b', { ...Q, doors: doorsOf(H, 'green', 'blue'), lamps: [H.R.lamps[0], H.L.lamps[0], H.R.lamps[1]] });
    house('terr_b2', { ...Q, like: 'terr_b', doors: doorsOf(H, 'oxblood', 'black'), lamps: [bright(H.L.lamps[0])] });
    house('terr_b3', { ...Q, like: 'terr_b', doors: doorsOf(H, 'cream', 'green'), lamps: [bright(H.R.lamps[0])] });
  }

  /* ---------------------------------------------------------------- C: three storeys */
  {
    const H = both(8.8, 1.2, ['pane', 'open']), row = (y0, y1) => [-4.55, -1.5, 1.5, 4.55].map(x => [0, x, Math.abs(x) > 3 ? 1.1 : .85, y0, y1]);
    const C = {
      w: 13, d: 8.8, h: 2.6, storeys: 3, size: [13.1, 12, 9.7], up: [...row(3.2, 4.8), ...row(5.95, 7.1), [1, -4.5, 1, 3.5, 4.7], [1, 4.5, 1, 3.5, 4.7], [1, -4.5, 1, 6, 7], [1, 4.5, 1, 6, 7], [0, -1.5, .84, 2.14, 2.46], [0, 1.5, .84, 2.14, 2.46]],
      out: [['x', 4.25, -6.5, 6.5, .3, H.join('front')], ['x', -4.25, -6.5, 6.5, .3, H.join('back')], ['z', -6.38, -4.1, 4.1, .24, []], ['z', 6.38, -4.1, 4.1, .24, []]],
      in: [['z', 0, -4.1, 4.1, .2, []], ...H.join('in')], zones: H.join('zones'), rooms: H.join('rooms'), finds: [[5.9, 3.3], [-3.4, -1.9]],
      insides: { a: pair(home('best', 'bath'), home('set', 'laid')), b: pair(home('sick', 'wash'), home('packed', 'left')) }
    };
    house('terr_c', { ...C, doors: doorsOf(H, 'black', 'oxblood'), lamps: [H.L.lamps[0], H.R.lamps[0]] });
    house('terr_c2', { ...C, like: 'terr_c', doors: doorsOf(H, 'green', 'cream'), lamps: [bright(H.L.lamps[0])] });
  }

  /* ---------------------------------------------------------------- E: one house at a row's end */
  // The right-hand house of a pair by itself, moved to the middle of its own 6.5 m.
  {
    const c = U / 2, H = half(1, 8.8, 1.25), hole = l => l.map(([u, ...r]) => [u - c, ...r]), at = l => l.map(e => ({ ...e, x: e.x - c })), own = l => P.moved(l, -c, 0);
    const E = {
      w: U, d: 8.8, h: 2.6, storeys: 2, size: [U + .1, 9.9, 9.5], up: [[0, 1.3, 1.15, 3.35, 4.75], [0, 1.5 - c, .85, 3.35, 4.75], [1, 1.25, 1, 3.5, 4.7], [0, 1.5 - c, .84, 2.14, 2.42]],
      out: [['x', 4.25, -c, c, .3, hole(H.front)], ['x', -4.25, -c, c, .3, hole(H.back)], ['z', .12 - c, -4.1, 4.1, .24, []], ['z', c - .12, -4.1, 4.1, .24, []]],
      in: H.in.map(([ax, v, a, b, t, holes]) => ax === 'z' ? [ax, v - c, a, b, t, holes] : [ax, v, a - c, b - c, t, hole(holes)]), zones: H.zones.map(([n, a, b, e, f]) => [n, a - c, b, e - c, f]),
      rooms: at(H.rooms), lamps: at(H.lamps), finds: [[2.6, 3.3], [.2, -1.9]], insides: { a: own(home('watch', 'left').map(slim)), b: own(home('best', 'laid').map(slim)) }
    };
    house('terr_e', { ...E, doors: at([{ ...H.doors[0], leaf: 'terr_leaf_blue' }]) });
    house('terr_e2', { ...E, like: 'terr_e', doors: at([{ ...H.doors[0], leaf: 'terr_leaf_green' }]) });
    house('terr_e3', { ...E, like: 'terr_e', doors: at([{ ...H.doors[0], leaf: 'terr_leaf_black' }]) });                     // (no advertisement: plain walls)
  }
  // (its side wall is .14 m nearer than a pair's party wall: what stands against that one is moved along)
  function slim(e) { return e.stuff === 'stairs' ? { ...e, x: e.x + .1, hx: .375 } : e.x - e.hx < .5 && e.x < 1.2 ? { ...e, x: e.x + .14 } : e; }

  /* ---------------------------------------------------------------- the corner shop */
  // 9.6 m square; its streets are +z and +x. Downstairs the corner between them is cut off, 1.9 m each way, and the door stands
  // there; upstairs the house is square again, on an iron column. A side door for the people who live behind it.
  {
    const f = 4.65, cut = 2.9, corner = (u, hx, more) => ({ x: 3.75 + u * Math.SQRT1_2, z: 3.75 - u * Math.SQRT1_2, hx, hz: .1, yaw: PI / 4, h: 2.6, ...more });
    const G = {
      w: 9.6, d: 9.6, h: 2.6, storeys: 2, size: [9.9, 10, 9.9], extra: [corner(-.98, .43), corner(.98, .43), { x: 4.6, z: 4.6, r: .09, h: 2.6 }],
      out: [['x', f, -4.8, cut, .3, [[.55, 3.3, .62, 2.3, 'open'], [-3.4, .95, .8, 2.1, 'pane']]], ['z', f, -4.8, cut, .3, [[.95, 2.5, .62, 2.3, 'open'], [-3, .95, 0, 2.05, 'door']]], ['x', -f, -4.8, 4.8, .3, []], ['z', -f, -4.8, 4.8, .3, []]],
      up: [[0, -3.4, 1, 3.35, 4.75], [0, -.7, 1, 3.35, 4.75], [0, 1.8, 1, 3.35, 4.75], [1, -3.4, 1, 3.35, 4.75], [1, -.7, 1, 3.35, 4.75], [1, 1.8, 1, 3.35, 4.75]],
      // the shop in front, L-shaped round the parlour's corner; behind it a kitchen, and a passage from the side door
      in: [['x', -1.15, -4.5, 4.5, .12, [[-3.7, .9, 0, 2.05, 'arch'], [2.4, .9, 0, 2.05, 'arch']]], ['z', 1.3, -4.5, -1.15, .12, [[-2.2, .9, 0, 2.05, 'arch']]], ['z', -2.1, -1.15, 4.5, .12, [[-.2, .9, 0, 2.05, 'arch']]]],
      zones: [['shop', -2.1, -1.15, 4.8, 4.8], ['store', -4.8, -1.15, -2.1, 4.8], ['kitchen', -4.8, -4.8, 1.3, -1.15], ['hall', 1.3, -4.8, 4.8, -1.15]],
      doors: [{ x: 3.4, z: 4.1, yaw: PI / 4, leaf: 'leaf_shop', open: -2.3 }, { x: f, z: -2.545, yaw: PI / 2, leaf: 'terr_leaf_green', open: -1.7 }],
      lamps: [{ x: .15, y: 2.25, z: 1.5, reach: 12, power: 1 }, { x: -1.6, y: 2.1, z: -3 }], rooms: [{ id: 'shop', x: .6, z: 1.6, hx: 2.2, hz: 2.4 }, { id: 'kitchen', x: -1.6, z: -2.9, hx: 2.4, hz: 1.3 }], finds: [[-1.2, 2.2], [-1.7, -2.9]],
      insides: { a: shop(true), b: shop(false) }
    };
    house('terr_shop', G); house('terr_shop2', { ...G, like: 'terr_shop', doors: [{ ...G.doors[0], leaf: 'leaf_shop' }, { ...G.doors[1], leaf: 'terr_leaf_black' }], lits: ['a'] });
  }
  function shop(open) {
    const counter = S('counter', .15, 1.5, PI / 2, { w: 3.4 }), glass = S('counter_glass', 1.75, -.2, 0, { w: 1.5 });
    return [counter, onto(counter, 'till', -.9, 0), onto(counter, 'scales', .2, .05), ...(open ? [onto(counter, 'newspapers', 1.1, .05), onto(counter, 'bottles', -.35, 0)] : [onto(counter, 'box', .8, 0)]),
      B(open ? 'shelves_jars' : 'shelves_bare', 'z', -2.04, 1.9, 1, { w: 2.2 }), B(open ? 'shelves_tins' : 'shelves_bare', 'x', 4.5, -1.35, -1, { w: 1.2 }), B('shelves_tins', 'x', -1.09, .45, 1, { w: 2.2 }), ...(open ? [S('crate', 1.4, 4.1, .1), S('sacks', 2.35, 4.05, .2), S('crate', 4.0, .2, .3)] : [S('chair_down', 2.4, 1.5, .6), S('crates', 3.9, .6, PI / 2), S('box', 2.6, 3.0, .7)]),
      // the store behind the counter
      B('shelves_tins', 'z', -4.5, 2.2, 1, { w: 3 }), S('crates', -3.2, 4.0, 0), S('sacks', -2.6, 2.6, PI / 2),
      // where they lived
      B('sink', 'z', -4.5, -2.6, 1), B('cooker', 'x', -4.5, -3.5, 1), B('unit', 'x', -4.5, -2.3, 1, { w: 1.3 }), S('table', -1.35, -2.75, .06), onto(S('table', -1.35, -2.75, .06), open ? 'cups' : 'radio', .1, 0), S('chair', -1.3, -3.5, 0), S('chair', -2.3, -2.7, PI / 2), B('sideboard', 'x', -4.5, .1, 1),
      S('stairs', 2.76, -4.07, PI / 2, { side: -1, w: .78 })].filter(e => e !== glass);
  }

  /* ---------------------------------------------------------------- the gap tooth */
  // Between two houses that still stand: their party walls, with the wallpaper of the third. No roof, no floor upstairs.
  {
    const side = 3.13, wallz = s => ['z', s * side, -4.3, 4.3, .24, []], G = { w: U, d: 8.8, h: 2.6, storeys: 2, size: [U, 8.4, 9.4], roof: [], up: [], in: [], floor: false, zones: null, doors: [], lits: ['a'], far: 300, farIn: 90 };
    house('terr_gap', { ...G, out: [wallz(-1), wallz(1)], extra: [{ x: -2.35, z: 4.25, hx: .75, hz: .15, h: 1.5 }, { x: 1.95, z: 4.25, hx: 1.1, hz: .15, h: 1.1 }, { x: 2.2, z: -4.25, hx: .9, hz: .15, h: 1.6 }], insides: { a: [{ x: 1.75, z: 1.9, r: .75, h: .8 }, { x: -1.9, z: -1.6, r: .8, h: .9 }] },
      lamps: [{ x: .4, y: .7, z: .6, color: [1, .3, .07], reach: 8, power: .9, live: 1, bare: true, size: .3 }], rooms: [{ id: 'ruin', x: 0, z: 0, hx: 1, hz: 3 }], finds: [[2.4, -2.6]] });
    house('terr_gap2', { ...G, out: [wallz(-1), wallz(1)], extra: [{ x: -2.7, z: 4.25, hx: .4, hz: .15, h: 2.2 }, { x: 2.75, z: 4.25, hx: .35, hz: .15, h: .7 }], insides: { a: [{ x: -1.5, z: 1.9, r: 1, h: .9 }, { x: 1.9, z: -.6, r: .9, h: 1 }] },
      lamps: [{ x: -1.4, y: 4.6, z: -1.8, color: [1, .66, .3], reach: 11, power: 1.5, bare: true, size: .4 }], rooms: [{ id: 'ruin', x: 0, z: 0, hx: 1, hz: 3 }], finds: [[-2.4, -2.9]] });
  }

  /* ---------------------------------------------------------------- the sealed house */
  // 9 m wide, nobody has been in for years, one light burns. In through the hall, through two rooms one does not want to be
  // in, and back along the wall to a closet at the far end: the fuse box (P.SEALED.fuse) hangs there.
  {
    const X = {
      w: 9, d: 9.2, h: 2.6, storeys: 2, size: [9.1, 10.2, 9.9], far: 420, roof: { hx: 4.56, hz: 4.54, h: 4.7 },
      out: [['x', 4.45, -4.5, 4.5, .3, [[-3.2, 1, 0, 2.05, 'door'], [1.6, 1.5, .72, 2.18, 'boards']]], ['x', -4.45, -4.5, 4.5, .3, [[2, 1.1, .95, 2.08, 'boards']]], ['z', -4.38, -4.3, 4.3, .24, []], ['z', 4.38, -4.3, 4.3, .24, []]],
      up: [[0, -3.2, .85, 3.35, 4.75, 'boards'], [0, 1.6, 1.3, 3.35, 4.75, 'boards'], [1, -2.6, 1, 3.5, 4.7, 'boards'], [1, 2.2, 1, 3.5, 4.7, 'boards'], [0, -3.2, .86, 2.14, 2.42, 'boards']],
      in: [['z', -1.9, -.4, 4.3, .12, [[.5, .95, 0, 2.05, 'arch']]], ['x', -.4, -4.3, 4.3, .12, [[3.4, .95, 0, 2.05, 'arch']]], ['z', -1.3, -4.3, -.4, .12, [[-3.4, .95, 0, 2.05, 'arch']]]],
      zones: [['hall', -4.5, -.4, -1.9, 4.6], ['front', -1.9, -.4, 4.5, 4.6], ['closet', -4.5, -4.6, -1.3, -.4], ['back', -1.3, -4.6, 4.5, -.4]],
      doors: [{ x: -3.68, z: 4.45, yaw: 0, leaf: 'terr_nailed' }], lits: ['a'],
      lamps: [{ x: 1.3, y: 2.05, z: 1.9, color: [1, .5, .18], reach: 9, power: .6, live: .6 }, { x: 1.7, y: 2.05, z: -2.5, color: [1, .5, .18], reach: 8, power: .5, live: 1 }],
      rooms: [{ id: 'front', x: 1.4, z: 2, hx: 2.2, hz: 1.9 }, { id: 'back', x: 1.4, z: -2.4, hx: 2.2, hz: 1.5 }], finds: [[3.2, 3.4]],
      insides: {
        // every chair of the street, turned to the wall; and one that is not
        a: [S('stairs', -3.82, 1.2, 0, { side: 1 }), B('coat_hooks', 'z', -1.96, 2.6, -1), ...[[-.9, 3.65], [-.25, 3.8], [.5, 3.6], [1.15, 3.82], [2.95, 3.75], [3.75, 3.6]].map(([x, z], i) => S('chair', x, z, (i % 3 - 1) * .12)), S('chair', 2.05, 3.62, PI + .04), S('chair', 3.95, 2.7, PI / 2 + .1), S('chair', 3.98, 2.05, PI / 2 - .1), S('tv_on', .1, .25, .3), S('doll', 2.05, 3.62, PI, { y: .47 }), S('rug', 1.6, 2, .1), B('fireplace_cold', 'z', 4.26, 1.05, -1),
          S('table_laid', 1.75, -2.75, 0), S('chair', 1.7, -3.42, 0), S('chair', 1.8, -2.1, PI), S('chair', .8, -2.75, PI / 2), S('chair_down', 2.95, -2.4, .4), S('bed_shape', .25, -1.52, 0, { w: 1 }), B('wardrobe', 'x', -4.3, 3.45, 1), S('shoes', .6, -4.05, .1), S('bucket', -3.95, -1.0, 0), S('boxes', -2.1, -1.05, .1), S('boxes', -3.0, -.95, 1.6)],
        // the beds brought down, side by side, and somebody in each
        b: [S('stairs', -3.82, 1.2, 0, { side: 1 }), S('suitcase', -2.35, 3.6, 1.5), S('suitcase', -2.4, 3.05, 1.6), B('coat_hooks', 'z', -1.96, 2, -1), ...[-.95, .45, 1.85, 3.25].map((x, i) => S(i === 2 ? 'bed_unmade' : 'bed_shape', x + .1, 3.2, PI, { w: .95 })), S('chair', 1.95, 1.55, 0), S('bedside', 3.9, 1.2, 0), onto(S('bedside', 3.9, 1.2, 0), 'desk_lamp', 0, 0),
          S('screen', 1.9, -2.2, .5), S('wheelchair', .3, -2.7, 2.2), S('bath_full', 3.75, -3.3, 0), S('table', 1.5, -3.85, 0), onto(S('table', 1.5, -3.85, 0), 'bottles', .1, 0), onto(S('table', 1.5, -3.85, 0), 'tools', -.25, .05), S('stool', 2.75, -3.1, 0), S('bucket', 3.1, -3.85, 0), B('shelves_files', 'x', -.46, 1.1, -1, { w: 2 }), B('shelves_files', 'x', -.46, -2.9, -1, { w: 1.6 })]
      }
    };
    house('terr_x', X); house('terr_x2', { ...X, like: 'terr_x' });
    P.SEALED = Object.freeze({ fuse: Object.freeze({ x: -4.2, y: 1.45, z: -3.2, yaw: PI / 2 }), door: Object.freeze({ x: -3.68, z: 4.45 }) });       // in the house's own metres
  }

  /* ---------------------------------------------------------------- yards, front gardens, back lanes */
  // A yard stands with its front (+z) against the back of its house: walls 2.1 m high round it, a gateway in the back wall for
  // each house, a privy and a coal shed; b has a lean-to scullery one walks through. Middles: 3.6 m behind the house's back wall.
  const D = 7.2, half2 = D / 2, w1 = (x, z, hx, hz, h = 2.05) => ({ x, z, hx, hz, h });
  const back = (gates, w = U) => { const out = []; let u = -w; for (const g of gates) { out.push(w1((u + g - .5) / 2, -half2 + .12, (g - .5 - u) / 2, .12)); u = g + .5; } out.push(w1((u + w) / 2, -half2 + .12, (w - u) / 2, .12)); return out; };
  const ring = gates => [w1(-U + .06, 0, .06, half2), w1(U - .06, 0, .06, half2), w1(0, -.3, .11, half2 - .3), ...back(gates)];
  const privy = (x, z) => ({ x, z, hx: .62, hz: .7, h: 2.2 });
  P.part('terr_yard_a', { size: [13, 2.7, D], far: 230, keep: 0, solid: [...ring([-2.6, 2.6]), privy(.78, -2.7), privy(-.78, -2.7), w1(5.55, -2.75, .85, .65, 1.4), w1(-5.55, -2.75, .85, .65, 1.4)] });
  P.part('terr_yard_b', { size: [13, 3.4, D], far: 230, keep: 0, solid: [...ring([-4.6, 4.6]), ...[-1, 1].flatMap(s => [w1(s * 2.86, 2.2, .08, 1.4, 2.5), w1(s * .3, .85, .3, .08, 2.5), w1(s * 2.32, .85, .5, .08, 2.5), privy(s * .78, -2.7), w1(s * 5.9, -2.6, .5, .8, 1.4)])], roof: [-1, 1].map(s => ({ x: s * 1.5, z: 2.2, hx: 1.4, hz: 1.4, h: 2.4 })) });
  P.part('terr_yard_c', { size: [13, 2.8, D], far: 230, keep: 0, solid: [w1(-U + .06, 0, .06, half2), w1(U - .06, 0, .06, half2), w1(0, 1.9, .11, 1.7), ...back([-3, 3]), privy(-.78, -2.7), privy(5.72, -2.7), { x: -5.2, z: -2.2, hx: 1.1, hz: .8, h: 2.3 }, { x: 1.4, z: -1.9, r: .8, h: .6 }] });
  P.part('terr_yard_s', { size: [U, 2.5, D], far: 230, keep: 0, solid: [w1(-U / 2 + .06, 0, .06, half2), w1(U / 2 - .06, 0, .06, half2), ...back([-.4], U / 2), { x: 2.45, z: -2.75, hx: .7, hz: .7, h: 2.2 }] });
  // Before a pair with bays: from the house's front (its -z) 2.1 m to the pavement. Gateways at x = ±1.5.
  const garden = [w1(-4.27, .93, 2.22, .11, .8), w1(0, .93, .98, .11, .8), w1(4.27, .93, 2.22, .11, .8), w1(-6.4, 0, .1, .9, .8), w1(6.4, 0, .1, .9, .8)];
  P.part('terr_front_a', { size: [13, 1.5, 2.1], far: 170, keep: 0, solid: garden }); P.part('terr_front_b', { size: [13, 1.5, 2.1], far: 170, keep: 0, solid: garden });
  P.part('terr_wall', { size: [9.6, 2.2, .34], far: 260, keep: 0, solid: { hx: 4.8, hz: .13, h: 2.1 } });                    // a long yard wall, plastered bills and all
  P.part('terr_wall_gate', { size: [3.6, 3.1, .5], far: 200, keep: 0, solid: [{ x: -1.65, hx: .16, hz: .2, h: 2.8 }, { x: 1.65, hx: .16, hz: .2, h: 2.8 }] });   // the arch over a lane's mouth
  P.part('terr_wash_a', { size: [4.8, 1.7, .7], far: 110, keep: 0, hangs: true }); P.part('terr_wash_b', { size: [4.8, 1.7, .7], far: 110, keep: 0, hangs: true });      // washing across a lane, hung at y 2.35
  P.part('terr_post', { size: [.2, 2.5, .2], far: 90, keep: .2, solid: { r: .07, h: 2.4 } });                                  // what a line is tied to where there is no wall
  P.part('terr_shed', { size: [2.4, 2.3, 1.9], far: 170, solid: [{ x: -1.1, hx: .06, hz: .9, h: 2 }, { x: 1.1, hx: .06, hz: .9, h: 2 }, { z: -.88, hx: 1.1, hz: .06, h: 2 }, { x: -.72, z: .88, hx: .4, hz: .05, h: 2 }, { x: .78, z: .88, hx: .34, hz: .05, h: 2 }], roof: { hx: 1.1, hz: .9, h: 2 } });
  for (const id of ['terr_plot_a', 'terr_plot_b']) P.part(id, { size: [6.6, 2.1, 9.8], far: 130, keep: 3.2, solid: id === 'terr_plot_a' ? { x: -.5, hx: 1.7, hz: .3, h: 1.8 } : [{ x: 1.2, z: .3, hx: 1.05, hz: .6, h: .5 }, { x: -1.5, z: .45, hx: 1.05, hz: .6, h: .5 }] });      // a whole strip of garden
  P.part('terr_stubs', { size: [13, 3.7, 9.6], far: 260, keep: 5.2, solid: [{ x: 6.38, z: 2.2, hx: .12, hz: 2.2, h: 1.8 }, { x: 0, z: -.9, hx: .12, hz: 1.3, h: 3.3 }, { x: .31, z: -1.1, hx: .21, hz: .68, h: 3.5 }, { x: 5.1, z: 4.3, hx: 1.2, hz: .12, h: 1 }, { x: -5.6, z: 4.3, hx: .8, hz: .12, h: .8 }] });      // the plan of a pair of houses that is no more
  P.part('terr_shoes', { size: [3.6, .3, .5], far: 60, keep: 0 });                                                 // a pair before each of a pair's two doors, 3 m apart
  P.part('terr_beds', { size: [5.6, 1, 3.8], far: 90, keep: 2 }); P.part('terr_beans', { size: [3.6, 2.1, .9], far: 120, keep: 1.6, solid: { hx: 1.7, hz: .3, h: 1.8 } });     // rows of cabbages; canes with dead beans
  P.part('terr_frame', { size: [2.2, .55, 1.3], far: 80, solid: { hx: 1.1, hz: .62, h: .4 } }); P.part('terr_butt', { size: [.72, 1.1, .72], far: 80, solid: { r: .34, h: 1 } });   // cold frame, water butt
  P.part('terr_pump', { size: [.7, 1.75, .95], far: 130, solid: { r: .3, h: 1.6 } });
  P.part('terr_party', { size: [5.2, 1.3, 2.7], far: 130, keep: 0, solid: { hx: 2.6, hz: .42, h: .76 } });                     // five metres of a street party's table, laid, its chairs as they were left
  P.part('terr_bunting', { size: [9.6, 1.4, .3], far: 160, keep: 0, hangs: true, shadow: false });                              // across a street, hung at y 4.4
  P.part('terr_chair', { size: [.5, .95, .5], far: 90, solid: { r: .24, h: .5 } });
  P.part('terr_removal', { size: [4.4, 1.95, 2.4], far: 140, solid: [{ x: -1.2, z: -.4, hx: .95, hz: .45, h: .85 }, { x: 1.35, z: -.5, hx: .55, hz: .35, h: 1.8 }, { x: .5, z: .6, hx: .5, hz: .4, h: .75 }] });     // a household on the pavement
  P.part('terr_swing', { size: [3.6, 2.5, 1.9], far: 170, solid: [{ x: -1.6, r: .1, h: 2.3 }, { x: 1.6, r: .1, h: 2.3 }] }); P.part('terr_slide', { size: [.9, 2.6, 4], far: 160, solid: { hx: .4, hz: 1.7, h: 1.3 } });
  P.part('terr_crater', { size: [7, .7, 6.4], far: 150, keep: 3 }); P.part('terr_bonfire', { size: [4.2, 2.9, 4.2], far: 200, solid: { r: 1.6, h: 2 } });
  P.part('terr_pillar', { size: [1.1, .16, .9], far: 60, keep: 0, shadow: false });                                              // the coal hole's iron plate and a worn slab
  P.TERRACE = Object.freeze({ UNIT: U, YARD: D, CORNER: 9.6, BAY });
  return P;
});
