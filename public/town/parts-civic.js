// The Folded Town: cinema, arcade and baths, as numbers. Three buildings one remembers, each read three times like a house
// (plans.js): by the workshop, which cuts its walls from these lists (scripts/town/build/civic.mjs), by the rules, which make
// them solid (here), and by places-civic.js, which sets them down with their lamps, seats and secrets.
//
//   P.CIVIC.cinema | arcade | baths = { w, d, out, in, rooms, extra, insides, ... }     metres, (0, 0) its middle, front to +z
// A wall is one of plans.js ([axis, at, from, to, thick, holes]) with a seventh entry: { h: how high it is solid, p: [look, h],
// m: [look, h] }: what its face toward larger (p) and smaller (m) x or z is made of, and how high that is drawn. The looks
// are the workshop's. `out` walls are drawn from afar, `in` only while one is near.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, S = P.stuff, T = .3;
  const wall = (axis, at, a, b, h, p, m, holes = [], t = T) => [axis, at, a, b, t, holes, { h, p, m }];
  const arch = (u, w = 1.2, head = 2.25) => [u, w, 0, head, 'arch'], open = (u, w, sill = .62, head = 2.45) => [u, w, sill, head, 'open'], pane = (u, w, sill, head) => [u, w, sill, head, 'pane'];
  const box = (x0, z0, x1, z1, h, more) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, h, ...more });
  // The pieces of a round corner, as boxes.
  const bend = (cx, cz, r, a0, a1, n, h, t = .15) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * (i + .5) / n; return { x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r, hx: r * Math.sin(Math.abs(a1 - a0) / n / 2) + .04, hz: t, h, yaw: a }; });

  /* ================================================================ the cinema */
  // Foyer behind the street, the hall behind that, and behind the screen a dark place with ropes and a way out to the yard.
  const FACE = ['faience', 8.8], BRICK = ['stock', 11.2], FLY = ['stock', 13], FOYER = ['foyer', 4.2], HALL = ['hall', 9], BACK = ['back', 7];
  const cinema = {
    w: 26, d: 46, foyer: 4.2, hall: 9, back: 7,
    out: [
      wall('x', 22.85, -12.85, 10.2, 8.8, FACE, FOYER, [arch(-3.4, 2.1, 2.4), arch(0, 2.1, 2.4), arch(3.4, 2.1, 2.4)]),
      wall('z', -12.85, 12, 22.85, 8.8, FOYER, ['side', 8.8]), wall('z', 12.85, 12, 20.2, 8.8, ['side', 8.8], FOYER),
      wall('x', 12, -12.85, -11.1, 8.8, FOYER, ['stock', 8.8]), wall('x', 12, 11.1, 12.85, 8.8, FOYER, ['stock', 8.8]),
      wall('z', -11, -17, 12, 11.2, HALL, BRICK, [arch(-13.6, 1.3)]), wall('z', 11, -17, 12, 11.2, BRICK, HALL, [arch(-13.6, 1.3)]),
      wall('z', -11, -22.85, -17, 13, BACK, FLY), wall('z', 11, -22.85, -17, 13, FLY, BACK),
      wall('x', -22.85, -11, 11, 13, BACK, FLY, [arch(-6.4, 1.3)])
    ],
    in: [
      wall('x', 12, -11.1, 11.1, 9, FOYER, HALL, [arch(-9.3, 1.5, 2.4), arch(9.3, 1.5, 2.4)]),
      wall('x', -17, -11, 11, 9, HALL, BACK, [arch(-9.4, 1.2), arch(9.4, 1.2)])
    ],
    bend: [10.2, 20.2, 2.65, 0, PI / 2],
    tower: { x: -9.9, w: 5.2, z: 23.72, y: 20 },
    paybox: { x: 0, z: 19, r: 1.05 }, stairs: { x: 0, w: 5.2, z0: 12.15, z1: 14.9 },
    // Seats: [x of a block's middle, z of a row], ten rows of twelve on either side of the aisle, all looking at the screen.
    rows: Array.from({ length: 10 }, (_, i) => 8.4 - i * 1.3), blocks: [-4.66, 4.66], seat: .56, seats: 12,
    screen: { w: 11.4, y0: 1.25, y1: 7.7, z: -16.7 },
    fuse: { x: 2.6, z: -22.68, y: 1.42 },
    insides: { a: [
      P.backto('counter_glass', 'z', -11.75, 17.4, 1, { w: 3.4 }), P.backto('shelves_jars', 'z', -12.7, 17.4, 1, { w: 1.9 }), P.stuff('till', -11.45, 18.6, PI / 2, { y: 1.16 }),
      P.backto('bench_back', 'z', 12.7, 16.4, -1, { w: 2.4 }), P.backto('telephone_table', 'x', 12.15, 6.6, 1),
      S('chair_down', 3.4, 16.7, .7), S('bucket', 4.6, 16.2, 0),
      // behind the screen: what a stage leaves when nobody comes any more
      P.backto('crates', 'z', 10.85, -20.6, -1), P.backto('lockers', 'x', -22.7, 7.6, 1, { w: 2 }), S('wardrobe', -9.9, -19.6, PI / 2), S('chair', -.6, -20.9, 2.7), S('boxes', -2.6, -22.2, .2), S('piano', -4.4, -17.55, 0), S('stool', -4.3, -18.5, 0)
    ] }
  };
  cinema.extra = [...bend(...cinema.bend, 4, 8.8), box(-12.55, 22.7, -7.25, 23.8, 20), ...[-1, 1].flatMap(e => [0, 1, 2, 3, 5].map(i => 9.4 - i * 4.7).filter(z => Math.abs(z + 13.6) > 1.2).map(z => box(e * 11.42 - .31, z - .25, e * 11.42 + .31, z + .25, 9.6))), ...[-10.85, -3.3, 3.3, 10.85].map(x => box(x - .31, -23.32, x + .31, -22.9, 11.6))];
  cinema.things = [{ x: 0, z: 19, r: 1.1, h: 2.6 }, box(-2.7, 12.1, 2.7, 14.95, 1.6), box(-6.6, -17, 6.6, -16.5, 9)];

  /* ================================================================ the arcade */
  // A street of glass and iron between two brick backs: shops on either side, a round place under a dome where the laughing
  // man sits in his case, then the hall of mirrors, and out into the yard.
  const AB = ['backs', 5.4], SHOP = h => ['shop', h], FRONT = ['front', 5.4], W0 = .25, cross = (z, a, b, p, m, holes) => wall('x', z, a, b, 5.4, p, m, holes, .2);
  const arcade = {
    w: 14.4, d: 46, shop: 3, spring: 5.4, half: 2.4,
    out: [
      wall('x', 22.875, -7.2, 7.2, 8.4, ['terra', 0], ['front', 0], [arch(0, 4.2, 3.4), pane(-4.85, 2.5, .8, 2.7), pane(4.85, 2.5, .8, 2.7)], W0),
      ...[[22.8, 12.5, 'dolls'], [12.5, 8, 'wigs'], [8, -1, 'stamps'], [-1, -8, 'dome'], [-8, -22.8, 'mirrors']].map(([a, b, l]) => wall('z', -7.075, b, a, 5.4, [l, l === 'mirrors' ? 3.4 : 3], AB, [], W0)),
      ...[[22.8, 13.5, 'jokes'], [13.5, -1, 'fair'], [-1, -8, 'dome'], [-8, -22.8, 'mirrors']].map(([a, b, l]) => wall('z', 7.075, b, a, 5.4, AB, [l, l === 'mirrors' ? 3.4 : 3], [], W0)),
      wall('x', -22.875, -7.2, 7.2, 5.4, ['mirrors', 3.4], AB, [arch(3.6, 1.5, 2.35)], W0)
    ],
    in: [
      wall('z', -2.4, -1, 22.75, 5.4, FRONT, ['dolls', 3], [open(20, 3.4), arch(17, 1.1), open(14.5, 2.6), open(10.25, 3.2), open(6, 2.8), arch(3.5, 1.1), open(1, 2.6)], .2),
      wall('z', 2.4, -1, 22.75, 5.4, ['fair', 3], FRONT, [open(20.4, 3), arch(17.7, 1.1), open(15.3, 2.2), arch(10.9, 3, 2.75), arch(6.4, 3, 2.75), arch(1.9, 3, 2.75)], .2),
      cross(12.5, -7, -2.4, ['dolls', 3], ['wigs', 3]), cross(8, -7, -2.4, ['wigs', 3], ['stamps', 3]), cross(13.5, 2.4, 7, ['jokes', 3], ['fair', 3]),
      cross(-1, -7, -2.4, ['stamps', 3], FRONT), cross(-1, 2.4, 7, ['fair', 3], FRONT), wall('z', -5.3, -8, -1, 5.4, FRONT, null, [], .2), wall('z', 5.3, -8, -1, 5.4, null, FRONT, [], .2),
      cross(-8, -7, 7, FRONT, ['mirrors', 3.4], [arch(0, 2.2, 2.6)]), wall('x', 9.05, -7, -2.5, 3, ['wigs', 3], null, [], .1)
    ],
    // (an entry of `insides` that is `rough` is drawn with its plain shape: seen from afar, or in the dark)
    // The mirrors: [x, z, yaw, width], and whether something stands in one that stands nowhere else.
    mirrors: [
      ...[-6.2, -1.9, -.35, 1.2, 2.75, 6.4].map(x => [x, -10.9, 0, 1.5]), ...[-3.9, -2.35, -.8, 4, 5.55].map(x => [x, -13.7, 0, 1.5]), ...[-6.3, -4.75, -.4, 1.15, 2.7, 4.25].map(x => [x, -16.5, 0, 1.5]),
      ...[-3.6, -2.05, -.5, 1.05, 4.75, 6.3].map(x => [x, -19.3, 0, 1.5]),
      [-6.35, -12.4, .9, 1.4], [6.3, -12.6, -.8, 1.4], [6.4, -18, -.9, 1.3], [-6.4, -21.2, .8, 1.4], [.4, -21.6, .35, 1.4]
    ],
    ghosts: [1, 7, 13, 19, 25],
    case: { x: 0, z: -4.5, hx: .62, hz: .52, y: .86, h: 2.5 },
    insides: { a: [
      // the doll hospital: a counter, shelves of patients, a table where one lies open
      S('counter', -5.1, 18.2, PI / 2, { w: 3 }), P.backto('shelves_bare', 'z', -6.95, 18, 1, { w: 4.6 }), S('table_small', -5.6, 14, .1), S('stool', -4.7, 13.7, 0), P.backto('cabinet_glass', 'x', 12.6, -3.6, 1, { rough: true }), S('desk_lamp', -5.4, 14.05, .4, { y: .75 }),
      // stamps and coins
      S('counter_glass', -5.1, 4.4, PI / 2, { w: 3.2 }), P.backto('shelves_files', 'z', -6.95, 5.4, 1, { w: 3 }), P.backto('bookcase', 'z', -6.95, 2.2, 1, { w: 2.2, rough: true }), S('chair_office', -6.1, 4, PI / 2), S('scales', -5.1, 5.3, PI / 2, { y: 1.16 }), S('desk_lamp', -5.15, 3.4, 1.2, { y: 1.16 }), P.backto('safe', 'x', -.9, -6.4, 1),
      // the joke shop
      S('counter', 5.1, 18.4, -PI / 2, { w: 3 }), P.backto('shelves_jars', 'z', 6.95, 19.6, -1, { w: 2.1 }), P.backto('cabinet_glass', 'x', 13.6, 4.4, 1, { rough: true }), S('till', 5.1, 19.3, -PI / 2, { y: .96 }), S('chair_down', 4, 15.2, .6),
      // the round place
      P.backto('bench', 'z', -5.2, -4.5, 1, { w: 2.6 }), P.backto('bench', 'z', 5.2, -4.5, -1, { w: 2.6 })
    ] }
  };
  arcade.things = [box(-.66, -5.06, .66, -3.94, 2.5), ...arcade.mirrors.map(([x, z, yaw, w]) => ({ x, z, yaw, hx: w / 2, hz: .06, h: 2.5 }))];

  /* ================================================================ the baths */
  // The street block with the ticket window between two doors (once one for each class), slipper baths to one side, the wash
  // house to the other; behind it the pool in its hall, and behind that the boilers.
  const RED = ['red', 7.4], HB = ['redback', 5.8], REAR = ['redback', 5.2], POOL = ['pool', 5.6], ENTRY = ['entry', 3.8], WC = ['slip', 3.4], WASH = ['wash', 3.4], BOIL = ['boil', 4.6];
  const baths = {
    w: 28, d: 46, entry: 3.8, side: 3.4, eaves: 5.8, ridge: 10.6, boil: 4.6,
    out: [
      wall('x', 22.85, -13.85, -5, 7.4, RED, WC, [pane(-12, 1.1, 1.7, 3), pane(-9.4, 1.1, 1.7, 3), pane(-6.8, 1.1, 1.7, 3)]), wall('x', 22.85, -5, 5, 7.4, RED, ENTRY, [arch(0, 2.4, 2.6)]), wall('x', 22.85, 5, 13.85, 7.4, RED, WASH, [pane(12, 1.1, 1.7, 3), pane(9.4, 1.1, 1.7, 3), pane(6.8, 1.1, 1.7, 3)]),
      wall('z', -13.85, 14.5, 22.85, 7.4, WC, ['redback', 7.4]), wall('z', 13.85, 14.5, 22.85, 7.4, ['redback', 7.4], WASH),
      wall('x', 14.5, -13.85, -11.5, 7.4, WC, ['redback', 7.4]), wall('x', 14.5, 11.5, 13.85, 7.4, WASH, ['redback', 7.4]),
      wall('z', -11.5, -13.5, 14.5, 5.8, POOL, HB, [arch(-12, 1.2)]), wall('z', 11.5, -13.5, 14.5, 5.8, HB, POOL),
      wall('z', -11.5, -22.85, -13.5, 5.2, BOIL, REAR), wall('z', 11.5, -22.85, -13.5, 5.2, REAR, BOIL), wall('x', -22.85, -11.5, 11.5, 5.2, BOIL, REAR, [arch(-7, 1.4, 2.3), pane(-3.6, 1.6, 1.5, 3), pane(2.8, 1.6, 2.2, 3.4)])
    ],
    in: [
      wall('x', 14.5, -11.5, -5, 5.8, WC, POOL), wall('x', 14.5, 5, 11.5, 5.8, WASH, POOL), wall('x', 14.5, -5, 5, 5.8, ENTRY, POOL, [arch(-3.4, 1.3, 2.3), arch(3.4, 1.3, 2.3)]),
      wall('z', -5, 14.5, 22.85, 3.8, ENTRY, WC, [arch(16.4, 1.1)], .2), wall('z', 5, 14.5, 22.85, 3.8, WASH, ENTRY, [arch(16.4, 1.1)], .2),
      wall('x', -13.5, -11.5, 11.5, 5.8, POOL, BOIL, [arch(8.4, 1.3)]), wall('z', -2, -22.85, -13.5, 4.6, BOIL, BOIL, [arch(-18, 1.4, 2.3)], .2)
    ],
    basin: { x: 5.5, z0: -10.4, z1: 9.4 },
    // Cubicles stand in runs of five against both long walls; slipper baths behind partitions, a door's width open.
    runs: [-5.3, .7, 6.7], run: 5.9, deep: 1.3,
    slips: Array.from({ length: 5 }, (_, i) => -13.7 + 1.7 * i),
    booth: { x: 1.75, z: 16.7 }, balcony: { y: 3.15, z: 12.1, x: 9.6 }, stage: { x: 1.7, z: -11.3 },
    boilers: [5.1, 8.5], stack: { x: 9.6, z: -20.6, y: 21 }, fuse: { x: 1.1, z: -22.68, y: 1.42 },
    insides: { a: [
      P.backto('bench', 'x', 14.65, -9.2, 1, { w: 3 }), S('boxes', -12.9, 15.3, .1), ...[-13.24, -11.54, -9.84, -8.14, -6.44].map((x, i) => S(i === 2 ? 'bath_full' : 'bath', x, 21.75, PI, { seed: i, rough: i === 1 || i === 4 })),
      P.backto('washers', 'x', 22.7, 9.4, -1, { w: 2.04 }), P.backto('shelves_bare', 'z', 13.7, 18, -1, { w: 3 }), S('mangle', 8, 17.6, .5), S('clothes_horse', 11, 16.2, 1.4), S('bucket', 9.3, 18.9, 0), P.backto('sink', 'z', 5.1, 20.6, 1),
      P.backto('workbench', 'z', -1.9, -21, 1, { w: 2 }), S('barrel', 11, -14.2, 0), S('chair', 2.9, -17, .5), S('sacks', -10.6, -15, 1.4), S('barrels', -10.6, -19.6, PI / 2, { rough: true }), S('mattress', -4.2, -15.2, .2), P.backto('lockers', 'x', -13.65, -6.6, -1, { w: 2 }),
      P.backto('bench', 'x', -13.35, -4.6, 1, { w: 2.4 }), P.backto('clock_wall', 'x', -13.35, 0, 1, { y: 4.1 })
    ] }
  };
  baths.extra = [...[-1, 1].flatMap(e => [0, 1, 2, 3, 4].map(i => box(e * 11.8 - .18, 11.75 - i * 4.6, e * 11.8 + .18, 12.25 - i * 4.6, 5))), ...[-11.3, -9.2, 0, 5.4, 11.3].map(x => box(x - .25, -23.3, x + .25, -22.9, 4.8))];      // (the piers outside)
  baths.things = [
    box(-1.75, 14.5, 1.75, 16.7, 2.9), box(-1.7, -13.4, 1.7, -11.3, 1.2), ...[-2.35, 2.35].map(x => box(x - .32, 17.5, x + .32, 18.1, 1.05)),
    ...baths.slips.flatMap((x, i) => [box(x + 1.62, 19.2, x + 1.7, 22.7, 2.1), box(x, 19.16, x + .86, 19.24, 2.1)]),
    ...baths.boilers.map(x => box(x - 1.2, -22.6, x + 1.2, -17.3, 2.7)),
    ...[-9.5, 9.5].map(x => ({ x, z: 12.2, r: .12, h: 3 })), ...[[-5.5, 9.4], [5.5, 9.4], [-5.5, -10.4], [5.5, -10.4]].flatMap(([x, z]) => [{ x: x + Math.sign(x) * .35, z, r: .06, h: .95 }])
  ];

  const CIVIC = Object.freeze({ cinema, arcade, baths });

  /* ================================================================ the parts */
  const solids = list => list.flatMap(w => P.wallSolids(w, w[6].h)), hard = list => list.filter(e => !e.soft).map(e => e.h < 1.5 && e.h > .39 ? { ...e, h: .39 } : e);      // (what is lower than a shoulder throws no lamp shadow: plans.js, along())
  const landmark = (id, tall, far, room) => {
    const p = CIVIC[id]; p.id = 'civ_' + id;
    P.part(p.id, { size: [p.w, tall, p.d], far, keep: 0, solid: [...solids(p.out), ...(p.extra || [])], roof: p.roof });
    P.part(p.id + '_in', { size: [p.w - .4, room, p.d - .4], far: 78, shadow: false, keep: 0, solid: [...solids(p.in), ...p.things, ...hard(p.insides.a)] });
  };
  cinema.roof = [{ x: 0, z: 17.4, hx: 12.8, hz: 5.4, h: 8 }, { x: 0, z: -2.5, hx: 10.95, hz: 14.6, h: 10.5 }, { x: 0, z: -20, hx: 10.95, hz: 2.95, h: 12 }];
  arcade.roof = { hx: 7.1, hz: 22.8, h: 8 }; baths.roof = [{ x: 0, z: 18.7, hx: 13.8, hz: 4.3, h: 7 }, { x: 0, z: .5, hx: 11.4, hz: 14, h: 11 }, { x: 0, z: -18.2, hx: 11.4, hz: 4.7, h: 5 }];
  landmark('cinema', 23.4, 900, 9); landmark('arcade', 11.4, 420, 8.9); landmark('baths', 22.6, 900, 10.5);
  // What burns: drawn while the lamp of its name does. (Set down at the middle of its building, as far out as it lies: a part's size
  // counts from there, and by it one knows whether it is in sight.)
  const glow = (name, size, more) => P.part(name, { size, shadow: false, keep: 0, far: 420, ...more });
  glow('civ_sign_glow', [21, 22, 51], { far: 900, live: true }); glow('civ_mains_glow', [27, 23, 52], { far: 900 }); glow('civ_screen_glow', [11.4, 6.5, .1], { live: true, far: 90 }); glow('civ_foyer_glow', [22, 4.2, 41], { far: 90 });
  glow('civ_case_glow', [1.5, 2.4, 10.4], { far: 90 }); glow('civ_machines_glow', [4.1, 1.9, .8], { far: 60, live: true }); glow('civ_arcade_glow', [12, 6, 47], { far: 160 });
  glow('civ_baths_glow', [5, 3.2, 48], { far: 420 }); glow('civ_boiler_glow', [18, 1.6, 35], { far: 70, live: true });
  // What stands in rows.
  const row = cinema.seat * cinema.seats;
  P.part('civ_row', { size: [row + .1, .92, .62], far: 46, keep: 0, shadow: false, solid: { hx: row / 2 + .03, z: -.06, hz: .2, h: .39 } });
  for (const n of ['civ_sitter', 'civ_sitter_b']) P.part(n, { size: [.72, 1.34, .68], far: 46, keep: 0, shadow: false });
  P.part('civ_leaf', { size: [2, 2.35, .18], far: 60, keep: 0, shadow: false, solid: { x: .5, hx: .5, hz: .05, h: 2.35 } });
  P.part('civ_machines', { size: [4.1, 1.95, .95], far: 60, keep: 0, solid: { hx: 2.02, hz: .42, h: 1.5 } });
  P.part('civ_automaton', { size: [.86, 1.12, .7], far: 60, keep: 0, shadow: false });                 // (its foot is where it bends: life.js rocks it)
  P.part('civ_cubicles', { size: [baths.run, 2.05, 2.3], far: 60, keep: 0, shadow: false, solid: [box(-2.95, -.65, 2.95, -.6, 2.05), ...[-2.93, -1.77, -.59, .59, 1.77, 2.93].map(x => box(x - .025, -.62, x + .025, .62, 2.05)), ...[-2.36, 0, 2.36].map(x => box(x - .56, -.6, x + .56, .64, 2.05))] });
  return Object.assign(P, { CIVIC });
});
