// The Folded Town's estate: slabs with decks along their fronts, a tower, patio houses, lock-ups and what children were
// given to play on. Plans and sizes; shapes: scripts/town/build/estate.mjs. Setting out: lands-estate.js (P.slab puts a slab
// together out of these, P.estate* the rest).
//
//   esta_a a2, esta_b      one bay of a slab, 9 m long and four storeys high: a flat downstairs one can enter (two plans, two
//                          interiors each, the first with its television on), above it three decks with doors. The front (+z)
//                          has the decks (to z 5.5), the back balconies (to z -5.3). a2: brick and mustard, another builder's slabs
//   esta_stair             the stair tower between bays, 4.6 m: lobby with letter boxes and a dead lift, stairs that end at a
//                          wall, a way through to the back. Its middle lies .9 m before the bays' own (P.ESTATE.STAIR.z)
//   esta_end, esta_end_b   a slab's end wall with a faded mural on its +x; its middle .7 m before the bays'
//   esta_decks             the bulkhead lamps along a bay's three decks, burning (whileLit)
//   esta_tower             eleven storeys, 34 m (macro: seen over the roofs); esta_tower_in its lobby, esta_tower_tv the one blue
//                          window on every floor (it flickers), esta_tower_stair its stair window alight from foot to roof
//   esta_patio             a low house round a walled court, 8.4 x 11
//   esta_hut               the community room: stacked chairs, a projector that shows a white square
//   esta_garages, _b       five lock-ups in a row, 13.9 m: a: the second is open (P.ESTATE.OPEN: x of its middle), the fourth ajar
//   esta_bench, esta_chained   what is in an open one: a workbench, something under a sheet with chains round it
//   esta_store, esta_bins, esta_play, esta_roundabout (life.js may turn it), esta_subway + _glow, esta_bank, esta_tree, esta_rail, esta_lines
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-terrace.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, { stuff: S, backto: B, onto } = P, BAY = 9, HIGH = 11, w1 = (x, z, hx, hz, h, y0) => y0 ? { x, z, hx, hz, h, y0 } : { x, z, hx, hz, h };
  const LIGHT = /^(chair|chair_down|stool|bedside|crate|box|suitcase)$/, light = list => list.map(e => LIGHT.test(e.stuff) ? { ...e, soft: true } : e);       // (what one can kick aside stops nobody)
  const leaf = (name, w = .95, h = 2.05) => P.part(name, { size: [w * 2, h, .12], far: 110, keep: 0, shadow: false, solid: { x: w / 2, hx: w / 2, hz: .05, h } });
  leaf('esta_leaf_a'); leaf('esta_leaf_b');

  /* ---------------------------------------------------------------- the two flats */
  // Inside: x -4.3 .. 4.3, z -3.85 (the green) .. 3.85 (under the decks). Every room has two ways out.
  const SIDES = [['z', -4.4, -3.85, 3.85, .2, []], ['z', 4.4, -3.85, 3.85, .2, []]];
  const bay = { w: BAY, d: 8.2, h: 2.6, storeys: 4, tall: HIGH, size: [9.2, 11.8, 11.1], far: 420, farIn: 60, cell: 2.3, up: [], lits: ['a', 'b'],
    extra: [{ x: -4.5, z: 5.62, hx: .12, hz: .16, h: HIGH }], roof: [{ hx: 4.5, hz: 4.05, h: 10.6 }, { z: 4.65, hx: 4.5, hz: .62, h: 10.8 }] };
  // A: hall, bath and kitchen to the front, living room and bedroom to the green.
  const A = {
    ...bay,
    out: [['x', 3.975, -4.5, 4.5, .25, [[-3.3, .95, 0, 2.05, 'door'], [-1.25, .6, 1.5, 2.1, 'pane'], [2.2, 1.9, 1, 2.12, 'open']]], ['x', -3.975, -4.5, 4.5, .25, [[-2.3, 2.6, .75, 2.15, 'open'], [.45, .95, 0, 2.05, 'door'], [2.75, 1.7, .9, 2.12, 'pane']]], ...SIDES],
    in: [['x', .35, -4.3, 4.3, .1, [[-3.3, .9, 0, 2.05, 'arch'], [.6, .9, 0, 2.05, 'arch'], [3.6, .9, 0, 2.05, 'arch']]], ['z', -2.3, .35, 3.85, .1, [[2.6, .85, 0, 2.05, 'arch']]], ['z', -.2, .35, 3.85, .1, []], ['z', 1.2, -3.85, .35, .1, [[-2.7, .9, 0, 2.05, 'arch']]]],
    zones: [['hall', -4.5, .35, -2.3, 4.1], ['bath', -2.3, .35, -.2, 4.1], ['kitchen', -.2, .35, 4.5, 4.1], ['living', -4.5, -4.1, 1.2, .35], ['bed', 1.2, -4.1, 4.5, .35]],
    doors: [{ x: -3.775, z: 3.975, yaw: 0, leaf: 'esta_leaf_a', open: 1.7 }, { x: .925, z: -3.975, yaw: PI, leaf: 'esta_leaf_b', open: 1.9 }],
    lamps: [{ x: -1.7, y: 2.15, z: -1.7, reach: 12, power: .95 }, { x: 2, y: 2.15, z: 2, power: .7, reach: 9, color: [.85, .95, .7] }],
    rooms: [{ id: 'living', x: -1.6, z: -1.7, hx: 2.2, hz: 1.8 }, { id: 'kitchen', x: 2, z: 2, hx: 1.8, hz: 1.3 }], finds: [[-2.3, -1.7], [.4, 2.4]],
    insides: {
      a: light([B('tv_on', 'z', -4.3, -1.7, 1), S('rug', -2.4, -1.7, PI / 2, { w: 2.2 }), S('coffee_table', -2.35, -1.7, PI / 2), S('sofa', -1, -1.7, -PI / 2), S('armchair', -2.5, -3.15, -.5),
        B('sink', 'x', 3.85, 2.2, -1), B('cooker', 'x', 3.85, 3.2, -1), B('fridge', 'z', 4.3, 2, -1), S('table_small', .3, 2.35, 0), S('chair', 1, 2.35, -PI / 2),
        S('bath', -.62, 1.3, 0), B('toilet', 'x', 3.85, -.75, -1),
        B('bed_unmade', 'z', 4.3, -1.95, -1), B('wardrobe', 'x', .3, 2.25, -1)]),
      // the bed stands in the living room, its foot to the window; whoever lies in it wanted to see who comes
      b: light([S('bed_shape', -2.3, -1.75, PI, { w: .95 }), S('wheelchair', -.9, -2.5, 2.4), S('chair', -.7, -1.2, -2),
        B('sink', 'x', 3.85, 2.2, -1), B('fridge_open', 'z', 4.3, 2, -1), B('cooker', 'x', 3.85, 1.1, -1), S('table', 1.75, 2.2, .1), S('chair_down', .5, 2.6, .8), S('chair', 1.7, 1.5, 0),
        S('bath_full', -.62, 1.3, 0), B('toilet', 'x', 3.85, -.75, -1), S('boxes', -3.8, 2, .1),
        S('suitcase', 2.6, -1.9, .7)])
    }
  };
  // B: a hall in the middle, the kitchen left, the bath right of it; behind them the living room and a child's.
  const Bp = {
    ...bay,
    out: [['x', 3.975, -4.5, 4.5, .25, [[-2.7, 1.9, 1, 2.12, 'open'], [0, .95, 0, 2.05, 'door'], [2.7, .7, 1.45, 2.1, 'pane']]], ['x', -3.975, -4.5, 4.5, .25, [[-2.3, 2.6, .75, 2.15, 'open'], [.6, .95, 0, 2.05, 'door'], [3, 1.6, .9, 2.12, 'open']]], ...SIDES],
    in: [['x', .75, -4.3, 4.3, .1, [[-3.4, .9, 0, 2.05, 'arch'], [0, .9, 0, 2.05, 'arch'], [2.2, .9, 0, 2.05, 'arch']]], ['z', -1, .75, 3.85, .1, [[2, .9, 0, 2.05, 'arch']]], ['z', 1, .75, 3.85, .1, [[2, .9, 0, 2.05, 'arch']]], ['z', 1.6, -3.85, .75, .1, [[-1.7, .9, 0, 2.05, 'arch']]]],
    zones: [['kitchen', -4.5, .75, -1, 4.1], ['hall', -1, .75, 1, 4.1], ['bath', 1, .75, 4.5, 4.1], ['living', -4.5, -4.1, 1.6, .75], ['bed', 1.6, -4.1, 4.5, .75]],
    doors: [{ x: -.475, z: 3.975, yaw: 0, leaf: 'esta_leaf_b', open: 1.65 }, { x: 1.075, z: -3.975, yaw: PI, leaf: 'esta_leaf_a', open: 1.9 }],
    lamps: [{ x: -1.8, y: 2.15, z: -1.6, reach: 12, power: .95 }, { x: 3, y: 2.15, z: -1.7, power: .6, reach: 8 }],
    rooms: [{ id: 'living', x: -1.6, z: -1.5, hx: 2.3, hz: 1.9 }, { id: 'kitchen', x: -2.7, z: 2.2, hx: 1.2, hz: 1.2 }], finds: [[-2.2, -2.2], [-3.9, 2.4]],
    insides: {
      a: light([B('tv_on', 'x', .7, -1.75, -1), S('rug', -2.1, -1.5, 0, { w: 2.2 }), B('sofa', 'x', -3.85, -2.2, 1), S('armchair', -3.75, -1.5, 1.1),
        B('sink', 'x', 3.85, -2.7, -1), B('cooker', 'x', 3.85, -3.75, -1), B('table', 'z', -4.3, 2.4, 1), S('chair', -3.35, 2.4, -PI / 2),
        S('bath', 3.88, 1.68, 0), B('toilet', 'x', 3.85, 3.5, -1),
        B('bed_unmade', 'x', -3.85, 3.7, 1, { w: .95 }), S('rocking_horse', 2.7, -2.9, .6), S('doll', 3.7, -2.6, 0, { y: .55 })]),
      // eight places are laid and one has been eaten from; the living room is bare but for a wireless on the floor, talking to a chair
      b: light([S('chair', -2.4, -1.6, .5), S('radio', -1.9, -.9, PI + .5, { y: .03 }), S('boxes', -3.8, -3.3, .1), S('mattress', .1, -2.35, .1), S('newspapers', -1.2, -2.2, .5, { y: .03 }),
        B('sink', 'x', 3.85, -2.7, -1), B('cooker', 'x', 3.85, -3.75, -1), S('table_laid', -2.75, 2.05, 0), S('chair', -2.95, 1.45, 0), S('chair', -1.8, 2.15, -PI / 2),
        S('bath_full', 3.88, 1.68, 0), B('toilet', 'x', 3.85, 3.5, -1), S('bucket', 3, 1.9, 0),
        S('cot', 3.8, -3.1, 0), S('chair', 2.8, -3.2, PI / 2), S('rug', 2.9, -1.8, 0, { w: 1.4 })])
    }
  };
  P.house('esta_a', A); P.house('esta_a2', { ...A, lits: ['a'], like: 'esta_a' }); P.house('esta_b', Bp);

  /* ---------------------------------------------------------------- the stair tower */
  // Its own middle is at z .9 of the slab: front face at 5.9, back at -4.1, like its neighbours'.
  P.house('esta_stair', {
    w: 4.6, d: 10, h: 2.6, storeys: 5, tall: 13.6, size: [4.9, 15.6, 10.4], far: 440, farIn: 60, up: [], lits: ['a'], roof: { hx: 2.25, hz: 4.95, h: 12.9 },
    out: [['x', 4.875, -2.3, 2.3, .25, [[0, 1.6, 0, 2.2, 'arch']]], ['x', -4.875, -2.3, 2.3, .25, [[0, 1.1, 0, 2.1, 'arch']]], ['z', -2.2, -4.75, 4.75, .2, []], ['z', 2.2, -4.75, 4.75, .2, []]],
    in: [['x', 1.3, -2.1, -.55, .1, []], ['z', -.6, -.6, 1.3, .1, []], ['x', -.6, -2.1, -.55, .1, []], ['x', -1.82, .85, 2.1, .1, []]], zones: [['lobby', -2.3, -5, 2.3, 5]], doors: [],
    lamps: [{ x: .1, y: 2.4, z: 3, color: [.78, 1, .72], reach: 12, power: .95, live: .5, bare: true, size: .35 }], rooms: [{ id: 'lobby', x: 0, z: 3, hx: 1.4, hz: 1.3 }], finds: [[-1.6, -2.6]],
    insides: { a: [S('stairs', 1.5, -.4, 0, { side: -1, w: 1.15 }), S('bench', -1.75, 2.9, PI / 2, { w: 1.2 }), S('tyre', -1.6, -4.2, 0), S('bucket', 1.75, -4.3, 0), S('newspapers', .5, 1.9, .4, { y: .035 })] }
  });
  for (const id of ['esta_end', 'esta_end_b']) P.part(id, { size: [.6, 11.8, 10.2], far: 420, keep: 0, solid: { hx: .14, hz: 4.98, h: HIGH } });
  P.part('esta_decks', { size: [9, 11, 2], far: 420, keep: 0, shadow: false, hangs: true });

  /* ---------------------------------------------------------------- the tower */
  // Downstairs a lobby (6 x 6 m, two dead lifts) with a way through to the back; all else is shut.
  const X = 9, Z = 7.2, TALL = 30.6;
  P.part('esta_tower', { size: [18.6, 35, 16.6], far: 1500, macro: true, keep: 12, roof: { hx: X, hz: Z, h: 30 }, solid: [
    w1(-6, 0, 3, Z, TALL), w1(6, 0, 3, Z, TALL), w1(-1.95, -4.1, 1.05, 3.1, TALL), w1(1.95, -4.1, 1.05, 3.1, TALL), w1(-2, 7.05, 1, .15, TALL), w1(2, 7.05, 1, .15, TALL), w1(0, 0, 3, Z, TALL, 2.7)] });
  P.part('esta_tower_in', { size: [6, 2.7, 14.2], far: 70, keep: 0, shadow: false, solid: [w1(-2.6, 3.4, .3, .9, .45)] });
  P.part('esta_tower_tv', { size: [18.6, 30, 15], far: 1500, macro: true, keep: 0, shadow: false, live: true });
  P.part('esta_tower_stair', { size: [2.2, 30.5, .3], far: 1500, macro: true, keep: 0, shadow: false });

  /* ---------------------------------------------------------------- the patio houses */
  // Front block z 0 .. 5.5 across the whole width, a wing down the left, the court at the back right, its gate in the back wall.
  {
    const low = { side: -1, top: 2.9 }, E = {
      w: 8.4, d: 11, h: 2.5, storeys: 1, tall: 2.9, size: [8.6, 4, 11.3], far: 320, farIn: 60, cell: 2.3, up: [], lits: ['a'], roof: [{ z: 2.8, hx: 4.1, hz: 2.62, h: 2.9 }, { x: -2.3, z: -2.75, hx: 1.85, hz: 2.7, h: 2.9 }],
      out: [['x', 5.375, -4.2, 4.2, .25, [[-2.5, 2.2, 1.3, 2.15, 'open'], [.1, .95, 0, 2.05, 'door'], [2.7, 1.5, 1.05, 2.15, 'open']]], ['z', -4.075, -5.25, 5.25, .25, []], ['z', 4.075, .25, 5.25, .25, []],
        ['x', .125, -.4, 4.2, .25, [[.4, .95, 0, 2.05, 'door'], [2.9, .8, 1.35, 2.1, 'pane']], low], ['z', -.525, -5.25, .125, .25, [[-2.6, 1.9, .5, 2.1, 'open']], { side: 1, top: 2.9 }], ['x', -5.375, -4.2, -.4, .25, [[-2.4, 1.2, .9, 2.1, 'pane']], low]],
      in: [['x', .125, -3.95, -.65, .25, [[-1.4, .9, 0, 2.05, 'arch']]], ['z', 1.05, .25, 5.25, .1, [[3.4, .9, 0, 2.05, 'arch']]], ['x', 2.4, 1.05, 3.95, .1, [[2.1, .85, 0, 2.05, 'arch']]]],
      zones: [['living', -4.2, .125, 1.05, 5.5], ['kitchen', 1.05, 2.4, 4.2, 5.5], ['bath', 1.05, .125, 4.2, 2.4], ['bed', -4.2, -5.5, -.4, .125]],
      extra: [w1(4.1, -2.7, .1, 2.8, 2.05), w1(1, -5.4, 1.4, .1, 2.05), w1(3.8, -5.4, .4, .1, 2.05)],
      doors: [{ x: -.375, z: 5.375, yaw: 0, leaf: 'esta_leaf_a', open: 1.7 }, { x: .875, z: .125, yaw: PI, leaf: 'leaf_glazed', open: 1.9 }],
      lamps: [{ x: -1.8, y: 2.05, z: 2.8, reach: 11, power: .95 }, { x: -2.2, y: 2.05, z: -2.6, reach: 9, power: .6 }], rooms: [{ id: 'living', x: -1.7, z: 2.8, hx: 1.9, hz: 1.8 }, { id: 'bed', x: -2.2, z: -2.6, hx: 1.2, hz: 2 }], finds: [[-3.5, 2.7], [1.5, 4.8]],
      insides: {
        a: light([B('fireplace', 'z', -3.95, 2.7, 1), B('sofa', 'x', 5.25, -2.6, -1), S('rug', -2.2, 3, 0), S('armchair', -3.4, 1.2, .5), B('pictures', 'x', .25, -2.9, 1),
          B('sink', 'x', 5.25, 2.7, -1), B('cooker', 'z', 3.95, 4, -1), B('fridge', 'z', 3.95, 3.15, -1), S('bath', 3.56, 1.15, 0), B('toilet', 'x', .25, 2.8, 1), B('bed', 'x', -5.25, -2.9, 1), B('wardrobe', 'z', -3.95, -2.2, 1)])
      }
    };
    P.house('esta_patio', E);
  }

  /* ---------------------------------------------------------------- the community room */
  {
    const chairs = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (!(i === 1 && j === 2)) chairs.push(S('chair', -2.2 + i * .95, -1.5 + j * .95 + (j > 1 ? .5 : 0), -PI / 2 + (i * 7 + j * 5) % 3 * .06 - .06));
    P.house('esta_hut', {
      w: 11.4, d: 7.4, h: 2.8, storeys: 1, tall: 3.3, size: [12, 4.4, 8.4], far: 340, farIn: 70, up: [], lits: ['a'], roof: { hx: 5.6, hz: 3.6, h: 3.2 },
      out: [['x', 3.575, -5.7, 5.7, .25, [[-3.7, 1.9, .95, 2.2, 'open'], [-1.2, 1.9, .95, 2.2, 'open'], [1.3, 1.2, 0, 2.1, 'door'], [4.1, 1.4, 1.1, 2.2, 'open']]], ['x', -3.575, -5.7, 5.7, .25, [[-2.6, 1.9, 1.3, 2.2, 'pane'], [1.2, .95, 0, 2.05, 'door'], [4.1, 1, 1.4, 2.2, 'pane']]], ['z', -5.575, -3.45, 3.45, .25, []], ['z', 5.575, -3.45, 3.45, .25, []]],
      in: [['z', 2.5, -3.45, 3.45, .1, [[.9, .95, 0, 2.05, 'arch'], [-2.2, .95, 0, 2.05, 'arch']]], ['x', -.6, 2.5, 5.45, .1, []]], zones: [['hall', -5.7, -3.7, 2.5, 3.7], ['kitchen', 2.5, -.6, 5.7, 3.7], ['store', 2.5, -3.7, 5.7, -.6]],
      doors: [{ x: .7, z: 3.575, yaw: 0, leaf: 'leaf_double', open: 1.8 }, { x: 1.675, z: -3.575, yaw: PI, leaf: 'esta_leaf_b', open: 1.8 }],
      lamps: [{ x: -3.1, y: 1.5, z: .05, color: [.86, .93, 1], reach: 13, power: 1.25, bare: true, size: .3 }, { x: 4, y: 2.3, z: 1.6, color: [.8, 1, .75], reach: 9, power: .7 }], rooms: [{ id: 'hall', x: -1.4, z: 1.2, hx: 2.4, hz: 1.5 }], finds: [[1.9, -.6], [4.6, -2.9]],
      insides: { a: light([...chairs, S('trolley', 1.35, -.1, -PI / 2), B('table_long', 'x', -3.45, -1.7, 1, { w: 2.6 }), onto(B('table_long', 'x', -3.45, -1.7, 1, { w: 2.6 }), 'cups', .7, 0), w1(-4.9, -3.1, .3, .3, 1.7), w1(-4.2, -3.1, .3, .3, 1.5),
        B('sink', 'x', 3.45, 4.1, -1), B('unit', 'z', 5.45, 1.3, -1, { w: 1.6 }), B('shelves_bare', 'z', 5.45, -2.2, -1, { w: 1.6 }), S('boxes', 3.4, -1.2, .2)]) }
    });
  }

  /* ---------------------------------------------------------------- lock-ups, stores */
  const G = 2.78, D = 5.6, posts = [-2.5, -1.5, -.5, .5, 1.5, 2.5].map(i => w1(i * G, 0, .07, D / 2, 2.35)), door = (i, open) => w1(i * G, D / 2 - .1, G / 2, .06, open ? 2.3 : 2.2, open);
  const row = [w1(0, -D / 2 + .08, 2.5 * G, .08, 2.35), ...posts];
  P.part('esta_garages', { size: [14, 2.7, 6.2], far: 300, keep: 0, solid: [...row, door(-2), door(0), door(1, 1.05), door(2)], roof: { hx: 2.5 * G, hz: D / 2 - .1, h: 2.4 } });
  P.part('esta_garages_b', { size: [14, 2.7, 6.2], far: 300, keep: 0, solid: [...row, ...[-2, -1, 0, 1, 2].map(i => door(i))], roof: { hx: 2.5 * G, hz: D / 2 - .1, h: 2.4 } });
  P.part('esta_bench', { size: [2.5, 2.1, 3.2], far: 60, keep: 0, solid: [w1(0, -1.2, 1.15, .32, .95), w1(-.95, .6, .28, .7, .9)] });
  P.part('esta_chained', { size: [2.5, 1.9, 3], far: 60, keep: 0, solid: w1(.1, -.5, .75, .85, 1.3) });
  P.part('esta_store', { size: [6.4, 2.9, 3.7], far: 260, solid: [w1(0, -1.7, 3, .1, 2.6), w1(-2.95, 0, .1, 1.7, 2.6), w1(2.95, 0, .1, 1.7, 2.6), w1(-1.45, 1.7, 1.5, .1, 2.6), w1(2.2, 1.7, .8, .1, 2.6), w1(-1.7, -.95, .9, .5, .9)], roof: { hx: 2.95, hz: 1.7, h: 2.6 } });
  P.part('esta_bins', { size: [5.6, 2.6, 5], far: 220, solid: [w1(-2.7, 0, .1, 1.6, 1.9), w1(2.7, 0, .1, 1.6, 1.9), w1(-1.9, 1.6, .8, .1, 1.9), w1(0, -.75, 2.4, .55, 1.4)] });

  /* ---------------------------------------------------------------- what children were given; paths, trees */
  P.part('esta_play', { size: [13, 3.1, 9], far: 200, keep: 6.4, solid: [w1(-4.3, -1.3, .12, 1.3, 1), w1(-1.7, -1.3, .12, 1.3, 1), w1(3.1, -2.4, .5, .5, 1.9), w1(3.1, 0, .32, 1.9, .8), { x: 4.4, z: 3, hx: 1.2, hz: .8, h: 1.35 }, w1(-3.4, 3.4, .9, .24, .45)] });
  P.part('esta_roundabout', { size: [2.8, 1.05, 2.8], far: 150, keep: 1.8, solid: { r: 1.3, h: .55 } });
  P.part('esta_subway', { size: [16, 4.4, 14], far: 300, keep: 8, solid: [w1(-3.4, 0, 1.85, 6.9, 3.4), w1(3.4, 0, 1.85, 6.9, 3.4), w1(-6.65, 0, 1.4, 5.2, 1.5), w1(6.65, 0, 1.4, 5.2, 1.5), w1(-6.65, 0, 1.4, 3.6, 3), w1(6.65, 0, 1.4, 3.6, 3), w1(0, 0, 1.6, 6.9, 3.4, 2.4)], roof: { hx: 1.6, hz: 6.9, h: 2.4 } });
  P.part('esta_subway_glow', { size: [3, 2.4, 13], far: 220, keep: 0, shadow: false, hangs: true });
  P.part('esta_bank', { size: [22, 4.8, 14], far: 300, keep: 7, solid: [w1(-4, 0, 7, 3.6, 3), w1(-4, 0, 7, 5.2, 1.5), w1(4.6, 0, 1.6, 3.2, 1.9), w1(6.8, 0, .6, 2.6, .9)] });      // the bank beside it: its -x end goes against the underpass, the other runs out
  P.part('esta_tree', { size: [2.6, 5.4, 2.6], far: 240, solid: { r: .34, h: 1.5 }, keep: .8 });
  P.part('esta_rail', { size: [4.8, .5, .12], far: 90, keep: 0, shadow: false });
  P.part('esta_lines', { size: [12.4, .03, 4.6], far: 80, keep: 0, shadow: false });
  P.ESTATE = Object.freeze({ BAY, HIGH, STAIR: Object.freeze({ w: 4.6, z: .9 }), END: Object.freeze({ w: .28, z: .7 }), GARAGE: G, GARAGES: G * 5, OPEN: -G, PATIO: 8.4, DOORS: Object.freeze({ a: -3.3, b: 0 }), TV: Object.freeze({ a: [-3.2, .8, -1.7], b: [-1.75, .8, -.4] }) });
  return P;
});
