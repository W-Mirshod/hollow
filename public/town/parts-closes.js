// The Folded Town's closes: plans of the suburb's houses, 1930 to 1975, and what stands in their gardens. Shapes:
// scripts/town/build/closes.mjs. How they are set out: lands-closes.js.
//
//   clos_semi _b _c     a pair under a hipped roof, bays two storeys high with a gable over each (cream render, brick, hung tiles)
//   clos_pair _b        the pair of the fifties: a plain gable roof, wide windows, a slab over the doors. It has the semis' rooms
//   clos_bung _b _c     bungalow: hall in the middle, a front room and a bedroom, kitchen and bathroom behind (cream, brick, pebbledash)
//   clos_villa _b       the detached house in its own dark garden: black brick and steep gables; _b: white, flat-roofed, moderne.
//                       Its table is laid for eight, and has been for years
//   clos_link _b        1972: boards and a wide window, its car port reaching to the next one's wall. The house is 7 m, the port 3
// Everything before and behind a house is in few, rich parts: clos_front_* (garden wall to house wall), clos_plot_* (what lies
// behind it), clos_fence. Their front (+z) is the street's side, like a house's.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js'), require('./parts-terrace.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, U = 6.6, D = 8.4, { stuff: S, backto: B, onto, mirrored, dining, moved } = P;
  // (what one can kick aside stops nobody: see parts-terrace.js)
  const LIGHT = /^(chair|chair_down|stool|umbrella_stand|bedside|crate|box|suitcase|pouffe)$/, light = list => list.map(e => LIGHT.test(e.stuff) ? { ...e, soft: true } : e);
  const house = (id, plan) => P.house(id, plan.insides ? { ...plan, insides: Object.fromEntries(Object.entries(plan.insides).map(([v, l]) => [v, light(l)])) } : plan);
  const door = (x, c, o) => ({ x, z: D / 2 - .15, yaw: 0, leaf: 'terr_leaf_' + c, ...o });

  /* ---------------------------------------------------------------- one half of a pair */
  // Its party wall at x = 0, its flank at x = 6.6 (s = -1: the other way round). Front door and stairs by the flank, the front
  // room by the party wall, a kitchen right across the back.
  const half = s => ({
    front: [[s * 2.15, 2.4, .62, 2.2, 'open'], [s * 5.05, .95, 0, 2.05, 'door']], back: [[s * 2.1, 1.5, .95, 2.1, 'pane'], [s * 5.2, .95, 0, 2.05, 'door']],
    in: [['z', s * 4.3, .3, 3.9, .12, [[1.15, .9, 0, 2.05, 'arch']]], ['x', .3, Math.min(s * .1, s * 6.36), Math.max(s * .1, s * 6.36), .12, [[s * 4.9, .9, 0, 2.05, 'arch'], [s * 1.45, .9, 0, 2.05, 'arch']]]],
    zones: [['front', 0, .3, 4.3, D / 2], ['hall', 4.3, .3, U, D / 2], ['kitchen', 0, -D / 2, U, .3]].map(([n, a, b, c, e]) => [n + (s > 0 ? '' : '2'), Math.min(s * a, s * c), b, Math.max(s * a, s * c), e]),
    rooms: [{ id: 'front', x: s * 2.2, z: 2.2, hx: 1.8, hz: 1.6 }, { id: 'hall', x: s * 4.9, z: 2.2, hx: .4, hz: 1.6 }, { id: 'kitchen', x: s * 3.2, z: -1.8, hx: 2.8, hz: 1.8 }],
    lamps: [{ x: s * 2.2, y: 2.1, z: 2.1, reach: 12, power: .95 }, { x: s * 3.4, y: 2.1, z: -1.8, reach: 10, power: .7 }]
  });
  const HALL = coats => [S('stairs', 5.9, 1.72, 0, { side: -1 }), ...(coats ? [B('coat_hooks', 'z', 4.36, 2.6, 1)] : [])];
  const wall = 6.36, FRONT = {
    // the set is still on
    telly: () => [B('fireplace', 'z', .1, 2.3, 1), B('mirror', 'z', .44, 2.3, 1), S('tv_on', .62, 3.45, 2.2), B('sofa', 'z', 4.24, 2.72, -1), S('rug', 2.3, 2.3, 0), S('coffee_table', 2.45, 2.35, PI / 2 + .06), S('armchair', 2.35, 3.42, PI + .25), B('pictures', 'x', .36, 2.75, 1)],
    // five chairs in a ring, and what they sat round
    ring: () => [B('fireplace_cold', 'z', .1, 2.3, 1), S('rug', 2.35, 2.25, .1), S('lamp_standard', 2.35, 2.25, 0), ...[0, 1, 2, 3, 4].map(i => { const a = .5 + i * PI * .4; return S('chair', 2.35 + Math.sin(a) * 1.12, 2.25 + Math.cos(a) * 1.05, a + PI); }), S('doll', 2.35 + Math.sin(.5) * 1.12, 2.25 + Math.cos(.5) * 1.05, .5 + PI, { y: .47 })]
  };
  const KITCHEN = {
    laid: () => [B('sink', 'x', -3.9, 2.1, 1), B('cooker', 'x', -3.9, 3.4, 1), B('unit', 'x', -3.9, .82, 1, { w: 1.3 }), B('fridge', 'z', wall, -1.9, -1), ...dining(2.7, -1.75, .04), B('clock_wall', 'x', .24, 3.2, -1)],
    left: () => [B('sink', 'x', -3.9, 2.1, 1), B('cooker', 'z', .1, -2.2, 1), B('fridge_open', 'z', wall, -1.8, -1), B('unit', 'x', -3.9, 3.5, 1, { w: 1.4 }), S('table_small', 3.0, -1.7, .2), onto(S('table_small', 3.0, -1.7, .2), 'plates', 0, 0), S('chair', 2.25, -1.75, PI / 2), S('chair_down', 3.9, -2.1, 1.1), S('newspapers', 4.4, -1.4, .4, { y: .03 })],
    wash: () => [B('sink', 'x', -3.9, 2.1, 1), B('cooker', 'x', -3.9, 3.4, 1), B('unit', 'z', wall, -1.9, -1), S('table', 2.1, -1.75, .06), onto(S('table', 2.1, -1.75, .06), 'teapot', .1, .05), S('chair', 2.05, -2.42, 0), S('chair', 2.2, -1.1, PI)]
  };
  const home = (f, k) => [...HALL(f === 'telly'), ...FRONT[f](), ...KITCHEN[k]()];

  /* ---------------------------------------------------------------- the pairs */
  // The bays: one downstairs one looks in at, one over it. `solid`: what one runs into outside.
  const BAY = s => ({ mid: s * 2.15, w: 2.9, out: .78, cant: .55, sill: .62, head: 2.2, roof: .02 }), BAY2 = s => ({ ...BAY(s), y0: 2.5, sill: 3.45, head: 4.72, roof: .02, glass: true });
  {
    const R = half(1), L = half(-1), join = k => [...L[k], ...R[k]], doors = (a, b) => [door(4.595, a, { open: -1.75 }), door(-5.505, b, { open: -1.65 })], z = D / 2 - .15;
    const Q = {
      w: U * 2, d: D, h: 2.6, storeys: 2, out: [['x', z, -U, U, .3, join('front')], ['x', -z, -U, U, .3, join('back')], ['z', -6.48, -3.9, 3.9, .24, []], ['z', 6.48, -3.9, 3.9, .24, []]],
      in: [['z', 0, -3.9, 3.9, .2, []], ...join('in')], zones: join('zones'), rooms: join('rooms'), finds: [[.8, 1.1], [-3.0, -1.7], [2.7, -1.7]],
      insides: { a: [...home('telly', 'laid'), ...mirrored(home('ring', 'wash'))] }
    };
    const up = [[0, -5.05, .8, 3.4, 4.6], [0, 5.05, .8, 3.4, 4.6], [1, -2.1, 1.3, 3.5, 4.65], [1, 2.1, 1.3, 3.5, 4.65], [1, -5.2, .7, 3.5, 4.4], [1, 5.2, .7, 3.5, 4.4], [2, .2, .7, 3.7, 4.5], [3, .2, .7, 3.7, 4.5]];
    const A = { ...Q, up, size: [13.9, 11.1, 10.1], bays: [BAY(-1), BAY(1)], over: [BAY2(-1), BAY2(1)], extra: [-1, 1].map(s => ({ x: s * 2.15, z: 4.55, hx: 1.15, hz: .4, h: .6 })) };
    house('clos_semi', { ...A, doors: doors('oxblood', 'green'), lamps: [R.lamps[0], L.lamps[0], R.lamps[1]], lits: ['a'] });
    house('clos_semi_b', { ...A, like: 'clos_semi', doors: doors('cream', 'blue'), lamps: [{ ...L.lamps[0], reach: 13 }], lits: ['a'] });               // (only the left one is at home)
    house('clos_semi_c', { ...A, like: 'clos_semi', doors: doors('green', 'black'), lamps: [{ ...R.lamps[0], reach: 13 }], lits: ['a'] });
    const wide = [[0, -2.15, 2.4, 3.35, 4.65], [0, 2.15, 2.4, 3.35, 4.65], [0, -5.05, 1, 3.6, 4.65], [0, 5.05, 1, 3.6, 4.65], ...up.slice(2, 6)], G = { ...Q, up: wide, size: [13.5, 10.2, 9.8] };
    house('clos_pair', { ...G, like: 'clos_semi', doors: doors('blue', 'oxblood'), lamps: [R.lamps[0], L.lamps[0]], lits: ['a'] });
    house('clos_pair_b', { ...G, like: 'clos_semi', doors: doors('green', 'cream'), lamps: [{ ...R.lamps[0], reach: 13 }], lits: ['a'] });
  }

  /* ---------------------------------------------------------------- the bungalow */
  {
    const F = 4.15, X = 5.08, K = {
      w: 10.4, d: 8.6, h: 2.6, storeys: 1, tall: 2.6, size: [11.4, 6.8, 10.1], far: 380,
      out: [['x', F, -5.2, 5.2, .3, [[-3, 2.3, .62, 2.15, 'open'], [0, .95, 0, 2.05, 'door'], [3, 1.7, .82, 2.15, 'open']]], ['x', -F, -5.2, 5.2, .3, [[-3.3, 1.5, .95, 2.1, 'pane'], [-.4, .95, 0, 2.05, 'door'], [3.2, .7, 1.3, 2.05, 'pane']]], ['z', -X, -4, 4, .24, []], ['z', X, -4, 4, .24, []]],
      in: [['z', -.95, -.9, 4, .12, [[1.5, .9, 0, 2.05, 'arch']]], ['z', .95, -.9, 4, .12, [[1.5, .9, 0, 2.05, 'arch']]], ['x', -.9, -4.96, 4.96, .12, [[0, .9, 0, 2.05, 'arch'], [-3.9, .9, 0, 2.05, 'arch']]], ['z', 1.3, -4, -.9, .12, [[-2.0, .9, 0, 2.05, 'arch']]]],
      zones: [['front', -5.2, -.9, -.95, 4.3], ['hall', -.95, -.9, .95, 4.3], ['bed', .95, -.9, 5.2, 4.3], ['kitchen', -5.2, -4.3, 1.3, -.9], ['bath', 1.3, -4.3, 5.2, -.9]], up: [],
      doors: [door(-.455, 'green', { z: F, open: -1.75 })], lamps: [{ x: -2.9, y: 2.1, z: 1.7, reach: 12, power: .95 }, { x: 3, y: 2.1, z: 1.8, reach: 9, power: .55 }],
      rooms: [{ id: 'front', x: -2.9, z: 1.7, hx: 1.7, hz: 2.1 }, { id: 'hall', x: 0, z: 1.6, hx: .6, hz: 2 }, { id: 'bed', x: 3, z: 1.6, hx: 1.6, hz: 2 }, { id: 'kitchen', x: -2, z: -2.4, hx: 2.6, hz: 1.2 }, { id: 'bath', x: 3.2, z: -2.5, hx: 1.4, hz: 1.1 }], finds: [[-1.5, 3.4], [4.5, 3.4], [-2.3, -2.4]]
    };
    const hall = [B('coat_hooks', 'z', .89, 3.1, -1)], sink = B('sink', 'x', -4, -3.3, 1);
    const homes = {
      // an old couple's: two armchairs before the set, two beds side by side, a bath run
      a: [...hall, S('tv_on', -3.0, 3.5, PI), S('armchair', -3.6, 1.55, .12), S('armchair', -2.35, 1.6, -.1), B('fireplace', 'z', -4.96, 1.3, 1), B('pictures', 'z', -4.62, 1.3, 1), S('rug', -3, 2.4, 0),
        S('bed_shape', 2.45, 3.0, PI, { w: .95 }), S('bed', 3.75, 3.0, PI, { w: .95 }), S('bedside', 3.1, 3.75, PI), B('wardrobe', 'x', -.84, 3.6, 1),
        sink, B('cooker', 'x', -4, -1.95, 1), B('unit', 'z', -4.96, -2.3, 1, { w: 1 }), S('table_small', -2.55, -2.3, .1), onto(S('table_small', -2.55, -2.3, .1), 'teapot', 0, 0), S('chair', -3.2, -2.25, PI / 2), S('chair', -1.9, -2.35, -PI / 2), B('fridge', 'z', 1.24, -3.4, -1),
        S('bath_full', 4.55, -3.1, 0), S('toilet', 1.85, -3.6, 0), S('basin', 3.05, -3.75, 0)],
      // a nursery nobody needed; everything in the front room stands with its face to the wall
      b: [...hall, B('fireplace_cold', 'z', -4.96, 1.3, 1), S('armchair', -4.4, 3.4, -.75), S('sofa', -2.9, 3.52, 0), S('chair', -1.35, 3.5, .6), S('rug', -3, 1.7, .3), S('rocking_horse', -3, 1.75, .6), S('lamp_standard', -1.4, .4, 0),
        S('cot', 3, 2.0, .1), S('chair', 2.05, 2.2, PI / 2), S('doll', 4.0, 3.3, -2.6, { y: .03 }), S('rug', 3, 1.9, 0), B('wardrobe', 'x', -.84, 3.6, 1),
        sink, B('cooker', 'x', -4, -1.95, 1), B('unit', 'z', -4.96, -2.4, 1, { w: 1 }), S('table', -2.6, -2.3, PI / 2), S('chair_down', -1.75, -2.5, .5), S('bucket', .75, -3.3, 0),
        S('bath', 4.55, -3.1, 0), S('toilet', 1.85, -3.6, 0), S('basin', 3.05, -3.75, 0)]
    };
    house('clos_bung', { ...K, insides: homes, lits: ['a'] });
    house('clos_bung_b', { ...K, like: 'clos_bung', insides: homes, doors: [door(-.455, 'oxblood', { z: F, open: -1.75 })], lits: ['a'] });
    house('clos_bung_c', { ...K, like: 'clos_bung', insides: homes, doors: [door(-.455, 'blue', { z: F, open: -1.75 })], lamps: [{ ...K.lamps[1], reach: 12, power: .9 }], lits: ['a'] });          // (a light in the bedroom only)
  }

  // Every curtain of a bungalow drawn, with a lamp behind them: over any of the three skins, instead of its _lit_a.
  P.part('clos_bung_drawn', { size: [10.6, 2.3, 9.2], far: 420, keep: 0, shadow: false });

  /* ---------------------------------------------------------------- the villa */
  {
    const F = 4.65, X = 5.48, K = {
      w: 11.2, d: 9.6, h: 2.6, storeys: 2, size: [12.2, 10.4, 11.4],
      out: [['x', F, -5.6, 5.6, .3, [[-3.4, 1.9, .7, 2.2, 'open'], [.3, 1.05, 0, 2.05, 'door'], [3.4, 2.6, .5, 2.25, 'open']]], ['x', -F, -5.6, 5.6, .3, [[-3.4, 1.5, .95, 2.1, 'pane'], [.4, .95, 0, 2.05, 'door'], [3.6, .7, 1.3, 2.05, 'pane']]], ['z', -X, -4.5, 4.5, .24, [[1.6, 1.4, .9, 2.15, 'pane']]], ['z', X, -4.5, 4.5, .24, []]],
      in: [['z', -1.35, -.6, 4.5, .12, [[3.95, .9, 0, 2.05, 'arch']]], ['z', 1.2, -.6, 4.5, .12, [[1.4, .95, 0, 2.05, 'arch']]], ['x', -.6, -5.36, 5.36, .12, [[.4, .9, 0, 2.05, 'arch'], [-4.0, .9, 0, 2.05, 'arch']]], ['z', 1.6, -4.5, -.6, .12, [[-1.7, .9, 0, 2.05, 'arch']]]],
      zones: [['front', -5.6, -.6, -1.35, 4.8], ['hall', -1.35, -.6, 1.2, 4.8], ['dining', 1.2, -.6, 5.6, 4.8], ['kitchen', -5.6, -4.8, 1.6, -.6], ['bath', 1.6, -4.8, 5.6, -.6]],
      up: [[0, -3.4, 1.5, 3.4, 4.7], [0, .3, .7, 3.4, 4.7], [0, 3.4, 2.0, 3.4, 4.7], [1, -3.4, 1.3, 3.5, 4.65], [1, 3.6, 1.1, 3.5, 4.65], [2, 1.6, 1.2, 3.5, 4.65], [3, -1, 1.2, 3.5, 4.65]],
      doors: [door(-.205, 'black', { z: F, open: -1.75 })], lamps: [{ x: 3.35, y: 2.0, z: 2.0, reach: 13, power: 1.1 }, { x: -3.3, y: 2.1, z: 2.0, reach: 10, power: .7 }],
      rooms: [{ id: 'dining', x: 3.35, z: 2, hx: 1.9, hz: 2.3 }, { id: 'hall', x: .4, z: 1.8, hx: .7, hz: 2.2 }, { id: 'front', x: -3.4, z: 2, hx: 1.8, hz: 2.2 }, { id: 'kitchen', x: -2, z: -2.5, hx: 3, hz: 1.7 }, { id: 'bath', x: 3.5, z: -2.5, hx: 1.5, hz: 1.6 }], finds: [[-2.0, .2], [4.9, 4.1], [-2.6, -2.5]]
    };
    const T = 2.25, laid = [S('table_laid', 3.35, T - .6, PI / 2), S('table_laid', 3.35, T + .6, PI / 2), ...[-.95, -.32, .32, .95].flatMap(u => [S('chair', 3.35 - .68, T + u, PI / 2), S('chair', 3.35 + .68, T + u, -PI / 2)]), S('chair', 3.35, T + 1.55, PI)];
    house('clos_villa', { ...K, insides: { a: [
      ...laid, B('sideboard', 'x', -.54, 3.4, 1), B('pictures', 'z', 5.36, 2.3, -1), S('rug', 3.35, T, PI / 2, { w: 3 }),
      S('stairs', -.86, 1.95, 0, { side: 1 }), B('clock_wall', 'z', 1.14, 2.9, -1),
      B('fireplace', 'z', -5.36, 3.2, 1), B('mirror', 'z', -5.02, 3.2, 1), S('sofa', -3.3, 1.5, 0), S('rug', -3.6, 2.9, 0),
      B('sink', 'x', -4.5, -3.4, 1), B('cooker', 'x', -4.5, -2.05, 1), B('unit', 'z', -5.36, -2.8, 1, { w: 1.6 }), S('table', -2.6, -2.5, .05), S('chair', -2.5, -3.15, 0),
      S('bath_full', 4.95, -3.6, 0), S('toilet', 2.2, -4.05, 0), S('basin', 3.5, -4.25, 0)
    ] }, lits: ['a'] });
    house('clos_villa_b', { ...K, like: 'clos_villa', size: [12.2, 7.4, 11.4], doors: [door(-.205, 'blue', { z: F, open: -1.75 })], lits: ['a'] });
  }

  /* ---------------------------------------------------------------- the link house */
  // The right-hand half of a pair by itself, moved to its own 7 m; beyond its right flank the car port, 3 m, up to the next house.
  {
    const c = 3.45, H = half(1), hole = l => l.map(([u, ...r]) => [u - c, ...r]), at = l => l.map(e => ({ ...e, x: e.x - c })), own = l => moved(l, -c, 0).map(e => e.x - e.hx < -3.3 && e.x < -2 ? { ...e, x: e.x + .06 } : e), z = D / 2 - .15;
    const K = {
      w: 7, d: D, h: 2.6, storeys: 2, size: [10.2, 7.6, 9.4], out: [['x', z, -3.5, 3.5, .3, [[-1.25, 3.1, .34, 2.25, 'open'], [1.6, .95, 0, 2.05, 'door']]], ['x', -z, -3.5, 3.5, .3, hole(H.back)], ['z', -3.38, -3.9, 3.9, .24, []], ['z', 3.38, -3.9, 3.9, .24, []]],
      in: H.in.map(([ax, v, a, b, t, holes]) => ax === 'z' ? [ax, v - c, a, b, t, holes] : [ax, v, -3.26, 3.26, t, hole(holes)]), zones: H.zones.map(([n, a, b, e, f]) => [n, a - c - .1, b, e - c + .4, f]), rooms: at(H.rooms), lamps: at(H.lamps).slice(0, 1), finds: [[-2.6, 1.1], [-.8, -1.7]],
      up: [[0, -1.5, 2.2, 3.4, 4.65], [0, 1.9, 1.3, 3.75, 4.65], [1, -1.4, 1.3, 3.5, 4.65], [1, 1.7, .7, 3.7, 4.5]], doors: [door(1.145, 'blue', { open: -1.75 })],
      extra: [{ x: 6.35, z: 3.9, r: .08, h: 2.3 }, { x: 5, z: -2.6, hx: 1.4, hz: .06, h: 2.2 }], roof: [{ hx: 3.44, hz: D / 2 - .06, h: 4.7 }, { x: 5, z: .7, hx: 1.5, hz: 3.4, h: 2.4 }]
    };
    house('clos_link', { ...K, insides: { a: own(home('telly', 'left')) }, lits: ['a'] });
    house('clos_link_b', { ...K, like: 'clos_link', doors: [door(1.145, 'oxblood', { open: -1.75 })], lits: ['a'] });
  }

  /* ---------------------------------------------------------------- gardens */
  const w1 = (x, z, hx, hz, h = .8) => ({ x, z, hx, hz, h }), FRONT_DEEP = 5.4, g = FRONT_DEEP / 2 - .16;
  // Before a pair: 13.2 m wide, 5.4 deep, gateways at x = +-5.05. Before a bungalow: 10.4 m, its gateway in the middle.
  const pairWall = [w1(0, g, 4.5, .12), w1(-6.1, g, .5, .12), w1(6.1, g, .5, .12)], oneWall = [w1(-2.95, g, 2.35, .12), w1(2.95, g, 2.35, .12)];
  P.part('clos_front_a', { size: [13.3, 1.5, FRONT_DEEP], far: 190, keep: 0, solid: [...pairWall, w1(0, -.2, .2, 2.3, 1.1)] });                  // brick wall, crazy paving, roses, gnomes that watch the front door
  P.part('clos_front_b', { size: [13.3, 1.9, FRONT_DEEP], far: 190, keep: 0, solid: [w1(0, g, 4.45, .3, 1.1), w1(-6.1, g, .5, .3, 1.1), w1(6.1, g, .5, .3, 1.1), w1(-2.2, .2, .3, .3, .9), w1(2.6, -.2, .4, .4, 1.6)] });      // clipped privet, a bird bath, a tree cut like a bird
  P.part('clos_front_c', { size: [10.5, 1.3, FRONT_DEEP], far: 190, keep: 0, solid: [...oneWall, w1(3.1, 0, .4, .4, .8)] });                  // the bungalow's: a wishing well, a whole parish of gnomes
  P.part('clos_front_d', { size: [7, 3.3, FRONT_DEEP], far: 230, keep: 0, solid: [{ x: -2.6, z: .8, r: .45, h: 2.6 }, { x: -1.2, z: g, hx: 1.7, hz: .06, h: .6 }] });       // the link house's: open lawn, a cypress, a knee-high rail
  // Behind: 8 m wide, 8.6 deep, one garden each. Shed and glasshouse come from terr_shed and park_glass.
  P.part('clos_plot_a', { size: [7.6, 2.1, 8.2], far: 130, keep: 3.4, solid: [{ x: -1.9, z: 2.1, r: .07, h: 2 }, { x: 2.7, z: -2.4, r: .07, h: 2 }] });           // washing on its line, stepping stones, a rockery
  P.part('clos_plot_b', { size: [7.6, 1.9, 8.2], far: 130, keep: 3.4, solid: [{ x: 1.9, z: -1.6, hx: 1.15, hz: .5, h: 1.7 }] });                       // a pond, a swing on its frame, a ball
  P.part('clos_plot_c', { size: [7.6, 1.3, 8.2], far: 130, keep: 3.4, solid: [{ x: 1.9, z: .1, hx: .7, hz: 1.2, h: .5 }] });                        // the lawn cut open, two metres long, and a spade
  P.part('clos_fence', { size: [9.1, 1.85, .2], far: 220, keep: 0, solid: { hx: 4.5, hz: .05, h: 1.7 } });                         // nine metres, boards of three decades
  P.part('clos_garage', { size: [3.1, 2.75, 5.5], far: 260, solid: [w1(-1.42, 0, .07, 2.6, 2.4), w1(1.42, 0, .07, 2.6, 2.4), w1(0, -2.55, 1.4, .07, 2.4), { x: 0, z: 2.5, hx: 1.35, hz: .2, y0: 1.4, h: 2.4 }, w1(0, -2.1, 1.2, .35, .9)], roof: { hx: 1.45, hz: 2.6, h: 2.35 } });       // its door stuck half open: one has to stoop
  P.part('clos_garage_glow', { size: [3, 2.6, 5.4], far: 220, keep: 0, shadow: false });
  P.part('clos_ring', { size: [15.9, .13, 15.9], far: 110, keep: 0, shadow: false });                   // the kerb round a turning circle of 7.5 m, open toward +z
  P.part('clos_island', { size: [5.4, 1.1, 5.4], far: 170, solid: { r: 2.5, h: .3 } });                       // what grows in the middle of one
  P.part('clos_sub', { size: [5.2, 2.5, 5.2], far: 240, solid: [w1(-2.5, 0, .06, 2, 2.1), w1(2.5, 0, .06, 2, 2.1), w1(0, -2, 2.5, .06, 2.1), w1(-1.55, 2, .95, .06, 2.1), w1(1.55, 2, .95, .06, 2.1), w1(-.9, -.4, .75, .6, 1.9), w1(1.3, -.5, .5, .4, 1.5)] });            // the substation: it hums. Its gate is not shut
  P.part('clos_van', { size: [2.4, 3.2, 7.4], far: 320, solid: [{ x: -1.08, z: -.65, hx: .08, hz: 2.35, y0: 0, h: 3 }, { x: 1.08, z: -.65, hx: .08, hz: 2.35, h: 3 }, { x: 0, z: 1.75, hx: 1.1, hz: .1, h: 3 }, { x: 0, z: 2.6, hx: 1.05, hz: .95, h: 2.1 }, { x: 0, z: -.4, hx: 1.05, hz: 2.1, h: .8 }], roof: { z: -.65, hx: 1.1, hz: 2.4, h: 2.9 } });      // removals: its back stands open toward -z, a board down to the road
  P.part('clos_van_glow', { size: [2.3, 3, 4.8], far: 340, keep: 0, shadow: false });
  P.part('clos_shoes', { size: [1.1, .16, 4.8], far: 60, keep: 0, shadow: false });                      // one shoe after another, 4.8 m of them, all pointing to +z
  P.part('clos_pit', { size: [3.6, .2, 3.6], far: 90, keep: 1, shadow: false });                       // a hole in the road, its edge still in
  P.part('clos_gate', { size: [1, 1, .1], far: 90 });                                       // a sunburst gate, its hinge at x = -.5
  P.CLOSES = Object.freeze({ UNIT: U, DEEP: D, FRONT: FRONT_DEEP });
  return P;
});
