// The Folded Town: the market square, as numbers: what stands on it and how much of it is solid. Shapes:
// scripts/town/build/market.mjs. Where it all stands: places-market.js.
//
// The walls of the small houses here are lists as in a house's plan (plans.js, `out`): the rules make them solid and the
// workshop draws the same boxes, so what one sees is what stops one. P.MARKET keeps every number both of them need.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, Q = PI / 2, WARM = [1, .66, .3], solidOf = (walls, top) => walls.flatMap(w => P.wallSolids(w, top)), flat = { keep: 0, shadow: false };

  /* ---------------------------------------------------------------- the mast */
  // Three legs, r metres from the middle at height y; between the southern two one walks in to the switch panel, which stands
  // on its axis. Lamps: [height, on every leg (1) or on the axis (0)].
  const MAST = Object.freeze({ top: 48, r: y => .42 + 2.95 * Math.pow(1 - Math.min(48, y) / 48, 1.35), legs: [[0, -1], [.866, .5], [-.866, .5]], lamps: [[52.1, 0], [40.4, 1], [27, 1], [14.6, 1]] });
  P.part('mark_mast', { size: [6.6, 52.4, 6.2], far: 2600, macro: true, keep: 4, solid: MAST.legs.map(([x, z]) => ({ x: x * 3.37, z: z * 3.37, r: .42, h: 1.2 })) });
  P.part('mark_mast_glow', { size: [6.6, 52.4, 6.2], far: 4200, macro: true, keep: 0, shadow: false });
  // Its foot: a slab, the panel, the cabin its cables come from, a motor that charges it.
  const CABIN = { x: -7.4, z: -3.2, w: 4.4, d: 3.4, h: 2.55, walls: [['x', 1.61, -2.2, 2.2, .18, [[1.1, 1, 0, 2.1, 'arch'], [-.75, 1.3, 1.05, 1.95, 'open']]], ['x', -1.61, -2.2, 2.2, .18, []], ['z', -2.11, -1.52, 1.52, .18, []], ['z', 2.11, -1.52, 1.52, .18, [[-.3, .7, 1.2, 1.9, 'open']]]] };
  const inCabin = [{ x: -1.72, z: -.5, hx: .3, hz: .95, h: 1.9 }, { x: .5, z: -1.26, hx: 1.1, hz: .24, h: 1.9 }, { x: -.8, z: 1.24, hx: .62, hz: .26, h: .8 }], shift = (l, o) => l.map(s => ({ ...s, x: (s.x || 0) + o.x, z: (s.z || 0) + o.z }));
  const MOTOR = { x: 6.7, z: -3.5 };
  P.part('mark_base', { size: [19.2, 3.6, 11.4], far: 300, keep: 6, solid: [{ hx: .78, hz: .26, h: 1.95 }, ...shift([...solidOf(CABIN.walls, CABIN.h), ...inCabin], CABIN), { x: MOTOR.x, z: MOTOR.z, hx: 1.25, hz: .62, h: 1.5 }], roof: { x: CABIN.x, z: CABIN.z, hx: 2.15, hz: 1.65, h: CABIN.h } });
  P.part('mark_base_glow', { size: [19.2, 3.6, 11.4], ...flat, far: 220 });

  /* ---------------------------------------------------------------- the landing, the ground's own things */
  const PAD = Object.freeze({ r: 4.2, flares: [[-5.6, -5.9], [7.9, -1.5], [-.9, 7.9]] });     // where the flares go, from its middle
  P.part('mark_pad', { size: [16, .04, 16], far: 230, ...flat });
  // The dry fountain: a stone rim in eight pieces, two of them gone: a ring to stand in with a way in from either end.
  const RIM = 4.1, rim = [0, 1, 2, 4, 5, 6].map(i => { const a = (i + .5) / 8 * PI * 2; return { x: Math.sin(a) * RIM * .924, z: Math.cos(a) * RIM * .924, yaw: a, hx: RIM * .383, hz: .24, h: .78 }; });
  P.part('mark_fountain', { size: [9.6, 3.5, 9.6], far: 260, keep: 5, solid: [...rim, { r: .62, h: 1.5 }] });
  P.part('mark_plinth', { size: [5.2, 2.7, 5.2], far: 240, keep: 2, solid: { hx: .98, hz: .98, h: 2.2 } });

  /* ---------------------------------------------------------------- the market */
  P.part('mark_stall', { size: [2.8, 1.7, 1.7], far: 200, solid: { hx: 1.3, hz: .68, h: 1.45 } });          // its goods lashed down under a wet tarpaulin
  P.part('mark_stall_b', { size: [3, 2.75, 2.3], far: 220, solid: { z: .15, hx: 1.3, hz: .5, h: .92 } });   // a stand of coats nobody struck: from afar, people
  P.part('mark_barrow', { size: [2.9, 1.3, 1.25], far: 170, solid: { x: .1, hx: 1, hz: .5, h: 1.1 } });     // a barrow, its load covered
  P.part('mark_pole', { size: [.7, 7, .7], far: 240, solid: { r: .3, h: .5 } });                         // what the strings of bulbs hang from
  P.part('mark_string', { size: [24, 1.9, .2], far: 240, hangs: true, ...flat });                         // 24 m of them from pole to pole
  P.part('mark_string_glow', { size: [24, 1.9, .2], far: 320, hangs: true, ...flat });
  // The market hall: six bays of six metres open to the square between iron columns, a brick wall behind with its shops
  // shut, a glass roof that has gone black. x along it, its open side to +z.
  const HALL6 = { w: 36, d: 12, eaves: 4.5, ridge: 7.3, cols: [5.55, .1], bays: 6, slabs: [[-13.6, -2.2], [-7.4, -2.2], [-1.4, -2.2], [10.6, -2.2], [-10.5, 2.9], [4.6, 2.9]] };
  const colAt = i => -18 + .35 + i * (36 - .7) / 6;
  P.part('mark_arcade', { size: [37, 8.7, 12.8], far: 380, keep: 6, solid: [{ z: -5.8, hx: 18, hz: .2, h: 4.4 }, ...[-1, 1].flatMap(s => [{ x: s * 17.85, z: -4.1, hx: .17, hz: 1.7, h: 4.4 }, { x: s * 17.85, z: 4.7, hx: .17, hz: 1.1, h: 4.4 }]), ...[1, 2, 3, 4, 5].flatMap(i => HALL6.cols.map(z => ({ x: colAt(i), z, r: .2, h: 4.4 }))), ...HALL6.slabs.map(([x, z]) => ({ x, z, hx: 1.35, hz: .55, h: .95 }))], roof: { hx: 17.9, hz: 5.9, h: 4.3 } });
  P.part('mark_arcade_glow', { size: [36, 8, 12], ...flat, far: 300 });
  // The weighing house: a clerk's window on three sides, the plate for the carts before it.
  const WEIGH = { w: 4.4, d: 4.4, h: 2.7, walls: [['x', 2.08, -2.2, 2.2, .24, [[-.35, 2.2, .95, 2.15, 'open']]], ['x', -2.08, -2.2, 2.2, .24, [[.2, 1.5, .95, 2.15, 'open']]], ['z', -2.08, -1.96, 1.96, .24, [[0, 1.6, .95, 2.15, 'open']]], ['z', 2.08, -1.96, 1.96, .24, [[-.7, 1.05, 0, 2.15, 'arch']]]] };
  P.part('mark_weigh', { size: [5.6, 5.4, 9.6], far: 300, keep: 3, solid: [...solidOf(WEIGH.walls, WEIGH.h), { x: -.5, z: 1.55, hx: 1.1, hz: .3, h: .95 }, { x: -1.55, z: -1.5, hx: .38, hz: .4, h: 1.2 }], roof: { hx: 2.1, hz: 2.1, h: WEIGH.h } });
  P.part('mark_weigh_glow', { size: [5.6, 5.4, 9.6], ...flat, far: 300 });

  /* ---------------------------------------------------------------- the town hall */
  // Its front looks to +z: the clock tower's foot at the west end, five bays and a portico in the middle, a pavilion at the
  // east end. Inside: a hall of tiles, behind it the council chamber with every seat turned to one lit table, the stair of the
  // clock, the papers of the town, the rates office, a cloak room with the way out at the back.
  const S = P.stuff, back = P.backto, X = 14.8, Z = 8.8, IN = 9.3, F = Z - .2, W = X - .2, rows = [-2.7, -1.6, -.5, .6];
  const inside = [
    // the chamber
    // (what stands round the lamp is solid to one's shins only: light.js would let anything higher throw its shadow up on the
    // ceiling and the wall behind, a black hole over the great chair)
    ...rows.flatMap((z, i) => [-4.45, 4.45].map((x, j) => ({ pew: i * 2 + j, x, z, yaw: PI, hx: 3.05, hz: .32, h: .39 }))),
    S('table_long', -2, -6.05, 0, { w: 4 }), S('table_long', 2, -6.05, 0, { w: 4 }), ...[-3.2, -1.7, 1.6, 3.1].map((x, i) => S('chair', x, -6.95, i === 2 ? .5 : 0, { soft: true })), S('armchair', 0, -7, 0, { tint: [.22, .04, .03], soft: true }), ...[[-3.2, .2], [-1.7, .2], [0, .4], [1.6, .2], [3.1, .2]].map(([x, r]) => ({ x, z: -6.98, hx: r, hz: r, h: .39 })),
    S('desk_lamp', -1.1, -6.1, .4, { y: .74 }), S('newspapers', 2.7, -6, .2, { y: .74 }), S('typewriter', 3.4, -6.05, 0, { y: .74 }),
    // the hall
    back('bench_back', 'x', 3.9, -4.5, 1, { w: 2.8 }), back('bench_back', 'x', 3.9, 4.5, 1, { w: 2.8 }), S('umbrella_stand', -8.8, 8.1), S('telephone_table', 8.7, 4.5, -Q), S('counter', 5.4, 7.2, PI, { w: 2.4 }), S('telephone', 5, 7.2, PI, { y: .96 }), S('chair_down', 2.9, 4.9, 1),
    // the stair to the clock
    S('stairs', -14.05, 5.0, 0, { side: 1 }), S('tools', -11.2, 8.1, .3), S('barrel', -10, 8.1),
    // the papers
    S('shelves_files', -12.75, -2, PI, { w: 2.4 }), S('shelves_bare', -12.75, .7, PI, { w: 2.4 }), back('filing', 'x', -F, -12.4, 1, { w: 1.92 }), S('safe', -9.95, 2.8, PI), S('newspapers', -10.6, -.4, 1), S('box', -10.2, .9, .4),
    // the rates office
    S('counter', 11.4, 6.3, -Q, { w: 2.2 }), S('till', 11.4, 5.7, -Q, { y: .96 }), ...P.with('desk_office', 12.7, 1.9, PI, ['typewriter', .2, 0], ['desk_lamp', -.5, -.1], ['telephone', .55, .1, 1]), S('chair_office', 12.7, 1.05, .3), back('filing', 'z', W, 4.2, -1, { w: 1.44 }), back('shelves_files', 'z', IN + .1, 1.6, 1, { w: 1.8 }), back('blackboard', 'z', IN + .1, -1.2, 1, { w: 1.2, y: 1.1 }),
    // the cloaks
    back('coat_hooks', 'z', W, -5.6, -1), back('sink', 'x', -2.7, 11, -1), S('bucket', 9.8, -3.3), S('bench', 14.2, -7.6, -Q, { w: 1 })
  ];
  const tall = (x, kind = 'pane') => [x, 1.25, 1.05, 3.55, kind], ups = (wall, xs, w = 1.2) => xs.flatMap(x => [[wall, x, w, 6.35, 8.85], [wall, x, w, 10, 11.6]]);
  const COLUMNS = [-5.3, -1.95, 1.95, 5.3].map(x => [x, 11.35]);
  P.house('mark_hall', {
    w: 30, d: 18, h: 5.2, storeys: 3, cell: 3, eaves: 12.8, tall: 12.8, size: [31, 18.2, 24], far: 420, farIn: 76, lits: ['a'],
    out: [
      ['x', Z, -15, 15, .4, [[-12.15, 1.1, 1.3, 3.4, 'pane'], tall(-7.7, 'open'), tall(-3.65), [0, 2.44, 0, 2.36, 'door'], tall(3.65), tall(7.7, 'open'), [12.15, 1.9, 1.05, 3.55, 'open']]],
      ['x', -Z, -15, 15, .4, [[-12.2, 1.1, 1.5, 3.2, 'boards'], [-5.6, 1.4, 1.8, 4.5, 'pane'], [-1.9, 1.4, 1.8, 4.5, 'pane'], [1.9, 1.4, 1.8, 4.5, 'pane'], [5.6, 1.4, 1.8, 4.5, 'pane'], [12.1, 1, 0, 2.15, 'door']]],
      ['z', -X, -F, F, .4, [[-5, 1.05, 0, 2.15, 'door'], [6.1, 1.1, 1.3, 3.4, 'pane']]],
      ['z', X, -F, F, .4, [[-5.6, 1.1, 1.5, 3.2, 'boards'], [1.8, 1.25, 1.05, 3.55, 'pane'], [6.2, 1.25, 1.05, 3.55, 'pane']]]
    ],
    in: [
      ['x', 3.8, -IN, IN, .2, [[-7.7, 1.3, 0, 2.3, 'arch'], [0, 2.3, 0, 2.9, 'arch'], [7.7, 1.3, 0, 2.3, 'arch']]],
      ['z', -IN, -F, F, .2, [[-5, 1.1, 0, 2.2, 'arch'], [6.2, 1.1, 0, 2.2, 'arch']]],
      ['z', IN, -F, F, .2, [[-6.9, 1.1, 0, 2.2, 'arch'], [6.3, 1.1, 0, 2.2, 'arch']]],
      ['x', 3.4, -W, -IN, .2, []],
      ['x', -2.6, IN, W, .2, [[13.5, 1, 0, 2.15, 'arch']]]
    ],
    up: [...ups(0, [-7.7, -3.65, 0, 3.65, 7.7]), ...ups(0, [-12.15], 1.1), ...ups(0, [12.15], 1.9), ...ups(1, [-6, 6], 1.2), ...ups(2, [-4.4, 6.1], 1.1), ...ups(3, [-3, 5], 1.25)],
    zones: [['stair', -15, 3.4, -IN, 9], ['papers', -15, -9, -IN, 3.4], ['hall', -IN, 3.8, IN, 9], ['chamber', -IN, -9, IN, 3.8], ['office', IN, -2.6, 15, 9], ['cloaks', IN, -9, 15, -2.6]],
    extra: [...COLUMNS.map(([x, z]) => ({ x, z, r: .42, h: 5 })), ...[-7.1, -2.5, 2.5, 7.1].map(x => ({ x, z: 1.85, r: .1, h: 2.9 }))],
    doors: [{ x: 12.58, z: -9.02, yaw: PI, leaf: 'leaf_plank', open: 2.4 }, { x: -15.02, z: -5.5, yaw: -Q, leaf: 'leaf_plank', open: 2.4 }],
    lamps: [{ x: 0, y: 3, z: -6.05, color: WARM, reach: 16, power: 4, size: .7, bare: true }, { x: 0, y: 3.9, z: 6.3, color: WARM, reach: 13, power: 1.15, size: .6, bare: true }, { x: 12.5, y: 2.6, z: 3.2, color: WARM, reach: 11, power: 1, size: .5 }, { x: 3.6, y: 4.1, z: 10.3, color: WARM, reach: 12, power: .75, size: .6, bare: true },
      // the papers, the stair of the clock, the cloaks: somebody has gone through the whole house and lit it
      { x: -11.4, y: 2.9, z: -3.4, color: WARM, reach: 11, power: .85, size: .4 }, { x: -11.6, y: 2.9, z: 5.6, color: WARM, reach: 9, power: .6, size: .4, live: .5 }, { x: 12.2, y: 2.9, z: -5.8, color: [.86, .92, .7], reach: 10, power: .75, size: .4 }],
    rooms: [{ id: 'chamber', x: 0, z: -4.4, hx: 8, hz: .7 }, { id: 'hall', x: 0, z: 6, hx: 8, hz: 1.6 }, { id: 'office', x: 12.9, z: 4, hx: 1, hz: 1 }],
    roof: [{ hx: 14.94, hz: 8.94, h: 12.3 }, { z: 10.5, hx: 6.4, hz: 1.7, h: 5.1 }], insides: { a: inside }, finds: [[0, -5.2], [12.7, 3.4], [-10.4, -3.4]]
  });
  // The clock tower, from the eaves up, by itself so that all the town can see it; its faces; its hands. The hands stand at ten
  // past two. mark_clock_hands is both of them so; mark_clock_hour and mark_clock_min are one each, pointing straight up, for
  // whoever wants them to go: turn them about their own z (tilt z, minus is clockwise). Their pivot is (0, 0), the face at z = 0.
  const TOWER = Object.freeze({ x: -12.15, z: 6.15, y: 12.4, face: 12.4, out: 2.92, r: 1.62 });
  P.part('mark_tower', { size: [6.9, 22.4, 6.9], far: 2600, macro: true, keep: 0 });
  P.part('mark_clock_glow', { size: [6.9, 22.4, 6.9], far: 4200, macro: true, ...flat });
  for (const n of ['mark_clock_hands', 'mark_clock_hour', 'mark_clock_min']) P.part(n, { size: [3, 3, .1], far: 340, ...flat });

  P.MARKET = Object.freeze({ MAST, CABIN, inCabin, MOTOR, PAD, RIM, HALL6, colAt, WEIGH, COLUMNS, TOWER });
  return P;
});
