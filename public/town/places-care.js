// The Folded Town: the clinic and the school. Both are plans like a house's (plans.js), only larger: walls, rooms and what
// stands in them are numbers here, and the workshop (scripts/town/build/care.mjs) cuts the shapes from the same ones.
//
//   P.CARE.clinic, P.CARE.school     { w, d, h, out, in, zones, up, sets, insides, loose, spots }, in the building's own metres:
//       x to the right, z to the street its front looks to. sets: which rooms are drawn by which part, each with its ceiling;
//       insides[set]: what is drawn in them (P.stuff); loose: things that are parts of their own, for they stand there often
//   'care_<building>' its shell with every wall's solids · 'care_<building>_<set>' rooms · 'care_<building>_glow_<..>' what burns
//
// The clinic looks north onto Market Street: porch and globe lamp, waiting room, a corridor of swing doors with the operating
// lamp burning cold at its far end, one ward lit, one dark but for a ring of screens. The school looks south over its yard:
// a hall whose curtain stands open a hand's breadth, four classrooms, one lit with paper lanterns at the end of a corridor.
// Nobody is there. The story may send people here for its second fuse, and to either lit room when the roll is called.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, E = PI / 2, W = -PI / 2, { stuff: S, backto: B, onto } = P, PORCH = [1, .8, .52], COLD = [.62, .86, 1], WARM = [1, .64, .28], SODIUM = [1, .52, .14], EMBER = [1, .3, .07];
  // A thing and what stands on it.
  const laid = (e, ...on) => [e, ...on.map(o => onto(e, ...o))], box = (x, z, hx, hz, h, more) => ({ x, z, hx, hz, h, ...more });

  /* ================================================================ the clinic */
  const clinic = (() => {
    const F = 11.85, SIDE = 16.85, w = 3.6, c = 1, door = (u, width = 1.2, head = 2.1) => [u, width, 0, head, 'arch'], pair = u => [u, 2, 0, 2.28, 'arch'];
    const out = [
      ['x', F, -17, 17, .3, [[-14.7, 2.2, .95, 2.45, 'open'], [-11.5, 2.2, .95, 2.45, 'open'], [-8.3, 2.2, .95, 2.45, 'open'], [-3.6, 2.2, .95, 2.45, 'open'], [0, 2, 0, 2.28, 'door'], [3.4, 1.6, .95, 2.45, 'open'], [7.9, 2.2, .95, 2.45, 'boards']]],
      ['x', -F, -17, 17, .3, [[-7.4, 1.8, 1.5, 2.4, 'pane'], [-3.9, 1.8, 1.5, 2.4, 'pane'], [-.4, 1.8, 1.5, 2.4, 'pane'], [6.3, 1.1, 0, 2.1, 'door'], [13.2, 1.8, 1.5, 2.4, 'pane']]],
      ['z', -SIDE, -12, 12, .3, [[7.8, 2.2, .95, 2.45, 'open'], [.4, 2.6, 1.3, 2.6, 'pane']]],
      ['z', SIDE, -12, 12, .3, [[2.3, 2, 0, 2.28, 'door'], [-1.7, 1.8, .95, 2.45, 'pane']]]
    ];
    const walls = [
      ['x', w, -16.7, 16.7, .16, [door(-7.5, 1.3), pair(1.5), door(9.5, .95), door(13.2, 1.3)]],
      ['x', c, -10, 16.7, .16, [pair(-3.6), door(6.3, 1.3), door(12, .95)]],
      ['z', -10, -11.7, w, .16, [pair(2.3), door(-9, 1.2)]],
      ['x', -3.6, -16.7, -10, .16, [door(-14.8, 1.3)]],
      ['z', -6, w, 11.7, .16, [door(8.4, 1.3)]],
      ['z', 5.2, w, 11.7, .16, [[7.4, 1.7, 1.02, 2.05, 'open']]],
      ['z', 10.6, w, 11.7, .16, []],
      ['x', -6.2, -10, 5.2, .16, [door(-8.6, 1.2)]],
      ['z', 5.2, -11.7, c, .16, [door(-2.7, 1.2), door(-9.1, 1.2)]],
      ['z', 7.4, -11.7, c, .16, [door(-8.4, .95, 2.05)]],
      ['x', -4.4, 7.4, 16.7, .16, []],
      ['z', 8.6, c, w, .12, [pair(2.3)]], ['z', -5.6, c, w, .12, [pair(2.3)]]                         // the corridor's swing doors
    ];
    const zones = [['ward', -17, w, -6, 12], ['wait', -6, w, 5.2, 12], ['disp', 5.2, w, 10.6, 12], ['xray', 10.6, w, 17, 12], ['corr', -10, c, -5.6, w], ['corr2', -5.6, c, 8.6, w], ['corr3', 8.6, c, 17, w], ['theatre', -17, -3.6, -10, w], ['mort', -17, -12, -10, -3.6],
      ['dark', -10, -6.2, 5.2, c], ['laundry', -10, -12, 5.2, -6.2], ['pass', 5.2, -12, 7.4, c], ['plant', 7.4, -12, 17, -4.4], ['desk', 7.4, -4.4, 17, c]];
    const up = [...[-15, -11.9, -8.8, -5.7, 5.7, 8.8, 11.9, 15].map(u => [0, u, 2.2, 3.95, 5.35]), [0, 0, 2.6, 3.5, 5.9, 'pane', { bars: -7 }], ...[-14, -9.6, -5.2, -.8, 3.6, 8, 12.4].map(u => [1, u, 1.8, 3.95, 5.35]), ...[-8, -3, 2, 7].map(u => [2, u, 1.8, 3.95, 5.35]), ...[-8, -3, 2, 7].map(u => [3, u, 1.8, 3.95, 5.35])];
    const desk = S('desk_office', 10.4, -2.1, PI), nurse = S('table_small', -7.1, 10.7, .1), shelf = B('counter', 'z', 5.28, 7.4, 1, { w: 2.6 });
    return {
      id: 'clinic', w: 34, d: 24, h: 3, tall: 6.6, out, in: walls, zones, up,
      sets: { front: { h: 3, zones: ['ward', 'wait', 'disp', 'xray'] }, hall: { h: 3, zones: ['corr', 'corr2', 'corr3', 'theatre', 'mort'] }, back: { h: 3, zones: ['dark', 'laundry', 'pass', 'plant', 'desk'] } },
      insides: {
        front: [...laid(nurse, ['bottles', 0, .05], ['cups', -.05, -.2]), S('chair', -7.7, 10.2, 2.2, { soft: true }), S('wheelchair', -12.1, 4.55, PI + .15), B('basin', 'z', -16.7, 10.4, 1), B('clock_wall', 'x', w + .08, -9.2, 1),
          B('clock_wall', 'z', -5.92, 6.2, 1), ...laid(shelf, ['till', -.9, 0], ['bottles', .9, .06], ['telephone', .35, .1]), B('shelves_jars', 'z', 10.52, 9.2, -1, { w: 2 }), B('cabinet_glass', 'x', w + .08, 6.2, 1), B('cabinet_glass', 'x', w + .08, 7.35, 1), B('shelves_bare', 'x', 11.7, 6.6, -1, { w: 2 }), S('crate', 9.2, 11.1, .2, { soft: true }), S('box', 7.6, 5.4, .5),
          B('filing', 'z', 16.7, 5, -1, { w: 1.44 }), S('screen', 15.4, 8.1, .5)],
        hall: [B('bench', 'x', w - .08, -2.1, -1, { w: 1.8 }), B('bench', 'x', c + .08, 3.2, 1, { w: 1.8 }), B('sink', 'z', -16.7, -2.2, 1), B('cabinet_glass', 'x', w - .08, -16, -1), S('stool', -12.1, 1.2, 0, { soft: true }), S('bucket', -14.7, 1.35, 0), B('clock_wall', 'x', -3.52, -11.7, 1),
          B('sink', 'x', -11.7, -11.4, 1), S('bucket', -13.6, -9.6, 0), B('shoes', 'z', -10.08, -6.2, -1), B('shelves_bare', 'x', -11.7, -14.6, 1, { w: 2.2 })],
        back: [B('mangle', 'x', -11.7, -5.9, 1), B('sink', 'x', -11.7, -2.3, 1), B('table_long', 'x', -11.7, .5, 1, { w: 1.9 }), S('sacks', 3.9, -11.2, .3), S('bucket', -6.7, -11.1, 0), B('bucket', 'z', 7.32, -5.2, -1), B('crate', 'z', 5.28, -5.3, 1, { soft: true }),
          B('workbench', 'x', -4.48, 9.6, -1, { w: 1.8 }), S('barrel', 16, -5.3, 0), ...laid(desk, ['typewriter', -.1, .05], ['telephone', .52, -.1], ['books', -.55, -.05]), S('chair_office', 10.5, -3, .3), B('shelves_files', 'x', -4.32, 14.6, 1, { w: 3.6 }), B('filing', 'z', 16.7, .1, -1, { w: 1.44 }), B('filing', 'x', c - .08, 9.4, -1, { w: 1.92 }), S('chair', 14.2, -1.2, -2.4, { soft: true })]
      },
      loose: [...[-15.7, -13.2, -10.7].map(u => B('bed_hospital', 'x', w + .08, u, 1)), ...[-15.7, -13.2].map(u => B('bed_hospital', 'x', 11.7, u, -1)), B('bed_hospital_shape', 'x', 11.7, -10.6, -1), S('screen', -9.35, 10.5, E + .1),
        ...[-6.1, -3.8, 1.6, 3.9].map(u => B('bed_hospital', 'x', -6.12, u, 1)), ...[-8.9, -6.6, 1.6].map(u => B('bed_hospital', 'x', c - .08, u, -1)), S('bed_hospital', 3.75, -.9, 2.5), S('bed_hospital', -1.25, -2.75, .1), S('trolley', -.2, -2.7, .2),
        S('trolley', -15.2, .1, .1), S('trolley', -11.5, 2.9, 1.7), S('wheelchair', 14.2, 1.75, -1.9)]
    };
  })();

  /* ================================================================ the school */
  const school = (() => {
    const F = 14.8, SIDE = 21.8, a = 7, c = 4.4, door = (u, width = .95, head = 2.1) => [u, width, 0, head, 'arch'], tall = (u, kind = 'open', head = 3.55) => [u, 1.5, 1.15, head, kind];
    const out = [
      ['x', F, -22, 22, .4, [tall(-19.6), tall(-16.5), tall(-13.4), [-8, 1.6, 1.05, 3, 'open'], [-3.3, 1, 1.15, 3, 'pane'], [0, 2.4, 0, 2.4, 'door'], [3.3, 1, 1.15, 3, 'pane'], [8, 1.6, 1.05, 3, 'open'], tall(13.4), tall(16.5), tall(19.6)]],
      ['x', -F, -22, 22, .4, [tall(-19.7, 'broken'), tall(-16.3, 'pane'), [12.2, 1.1, 0, 2.1, 'door'], [18.4, 1.6, 2.3, 3.2, 'pane']]],
      ['z', -SIDE, -15, 15, .4, [tall(11, 'open'), tall(4.6), tall(1.9), tall(-.8), tall(-5.6, 'broken'), tall(-8.8, 'pane'), tall(-12, 'broken')]],
      ['z', SIDE, -15, 15, .4, [tall(11, 'open'), [5.7, 1.2, 0, 2.3, 'door'], tall(1.8, 'pane'), tall(-.9, 'pane')]]
    ];
    const walls = [
      ['x', a, -21.6, 21.6, .2, [door(-18.2), door(-12.5), door(-8), [-1.5, 2.4, 0, 2.4, 'arch'], door(7.4, 1.2), door(13.4)]],
      ['x', c, -14, 21.6, .2, [[-8, 1.8, 0, 2.3, 'arch'], [4.4, 1.8, 0, 2.3, 'arch'], door(16)]],
      ['z', -14, -14.6, a, .2, [[5.7, 1.4, 0, 2.3, 'arch'], door(-6.4)]],
      ['x', -3, -21.6, -14, .2, [door(-18.2)]],
      ['z', -11, a, 14.6, .2, []], ['z', -5, a, 14.6, .2, [door(8.6)]], ['z', 11, a, 14.6, .2, [door(13.2)]],
      // the hall's end: a wall with the stage's opening in it, a wing on either side, and a passage behind the back cloth
      ['x', -11.4, -14, 10, .3, [door(-12), [-2, 9, .95, 4.3, 'open'], door(8)]],
      ['z', -10, -13.4, -11.4, .16, []], ['z', 6, -13.4, -11.4, .16, []], ['x', -13.4, -10.08, 6.08, .12, []],
      ['z', 10, -14.6, c, .2, [[.3, 2.4, 1.02, 2.2, 'open'], door(-13, .95), door(3.1)]],
      ['x', -3, 10, 21.6, .2, [door(12.2)]], ['z', 14.5, -14.6, -3, .2, [door(-9, 1.1, 2.15)]]
    ];
    const zones = [['walls', -22, a, -11, 15], ['head', -11, a, -5, 15], ['coats', -5, a, 11, 15], ['tally', 11, a, 22, 15], ['corr', -14, c, 22, a], ['lantern', -22, -3, -14, a], ['shoes', -22, -15, -14, -3],
      ['hall', -14, -11.4, 10, c], ['wing', -14, -15, -10, -11.4], ['wing2', 6, -15, 10, -11.4], ['behind', -10, -15, 6, -13.4], ['stage', -10, -13.4, 6, -11.4], ['kitchen', 10, -3, 22, c], ['lobby', 10, -15, 14.5, -3], ['boiler', 14.5, -15, 22, -3]];
    const desk = S('desk_office', -8, 11.6, PI), range = B('table_long', 'x', c - .1, 19.4, -1, { w: 2.6 });
    const row = (u, v, yaw) => ({ part: 'care_desks', x: u, z: v, yaw });                              // (four desks side by side)
    return {
      id: 'school', w: 44, d: 30, h: 4, tall: 4.6, out, in: walls, zones, up: [], yard: { x: 21.4, z: 35.2, back: 17.4, hoops: [10.4, 28, .5], shed: [18.6, 21.4, W], privies: [-19.6, 23.6, E], games: [-6, 25] }, curtain: { x: -2, gap: .17, half: 4.5, z: -11.55 },
      sets: { front: { h: 4, zones: ['walls', 'head', 'coats', 'tally'] }, side: { h: 4, zones: ['corr', 'lantern', 'shoes'] }, back: { h: 4, zones: ['kitchen', 'lobby', 'boiler'] }, hall: { h: 5.6, zones: ['hall', 'wing', 'wing2', 'behind', 'stage'] } },
      insides: {
        front: [...laid(desk, ['telephone', .52, -.08], ['desk_lamp', -.5, -.1], ['books', .1, -.16]), S('chair_office', -8, 12.75, PI), B('safe', 'z', -10.9, 13.9, 1), B('bookcase', 'z', -10.9, 10.4, 1, { w: 2.2 }), B('filing', 'z', -5.1, 12.4, -1, { w: 1.44 }), B('clock_wall', 'x', a + .1, -6.6, 1), S('rug', -8, 10.4, 0, { w: 2.4 }),
          S('desk_office', 20.3, 9.4, -E - .3), B('cupboard_wall', 'z', 21.6, 8.2, -1, { w: .9 }), B('bookcase', 'x', 14.6, 8, -1, { w: 2 })],
        side: [B('lockers', 'x', c + .1, 10.6, 1, { w: 3.2 }), B('bench', 'x', c + .1, -1.8, 1, { w: 2 }), B('piano', 'x', -2.9, -15.9, 1), B('bookcase', 'z', -14.1, .6, -1, { w: 1.8 }), B('blackboard', 'x', -14.6, -18, 1, { w: 3.4 }), S('desk_office', -15.4, -13.2, PI + .2)],
        back: [B('cooker', 'z', 21.6, 3.2, -1), B('cooker', 'z', 21.6, .5, -1), B('sink', 'z', 21.6, -2.1, -1), ...laid(range, ['pans', -.8, 0], ['plates', -.2, .05], ['plates', .2, -.08], ['pans', .9, .1]), S('table_long', 16.2, .2, 0, { w: 3 }), B('shelves_tins', 'x', -2.9, 17.4, 1, { w: 2 }), B('larder', 'x', -2.9, 14.6, 1), B('counter', 'z', 10.1, .3, 1, { w: 2.6 }),
          B('lockers', 'z', 10.1, -8.4, 1, { w: 2.4 }), S('bucket', 13.9, -13.9, 0), S('crates', 10.95, -4.5, .06), S('barrel', 15.1, -13.9, 0), B('workbench', 'x', -3.1, 18.4, -1, { w: 2 })],
        hall: [S('piano', -8.7, -10.85, 0), S('stool', -8.6, -9.95, 0, { soft: true }), S('crates', -13.3, -13.9, E), S('suitcase', -10.7, -14.2, .3, { soft: true }), S('wardrobe', 6.75, -12.05, PI), S('boxes', 9.4, -14.1, .2), S('mattress', 7.5, 2.8, .1), S('mattress', 7.55, 2.75, .02, { y: .19 }), B('bench', 'z', 9.9, -5, -1, { w: 2.4 })]
      },
      // children's chairs: three rows before the stage, an aisle down their middle; and nine in a ring, one of them drawn back
      seats: { hall: [0, 1, 2].flatMap(j => [0, 1, 2, 3].flatMap(i => [-1, 1].map(e => [-2 + e * (.95 + i * .62) + (P.hash(i, j, e + 5, 9) - .5) * .1, -8.9 + j * 1.05, PI + (P.hash(i, j, e + 5, 3) - .5) * .3]))).filter((v, i) => i !== 7 && i !== 18), side: Array.from({ length: 9 }, (_, i) => { const a = i / 9 * PI * 2 + .3, r = i === 4 ? 2.15 : 1.55; return [-18.2 + Math.sin(a) * r, 2.2 + Math.cos(a) * r, a + PI + (i === 4 ? .5 : 0)]; }) },
      loose: [], desks: [
        row(-20.95, 9.9, W), row(-18, 13.95, 0), row(-13.6, 13.95, 0), row(-11.75, 11, E), row(-15.4, 7.75, PI),                      // every one of them turned to the wall
        ...[10.3, 11.75, 13.2].flatMap(v => [row(14, v, PI), row(18.2, v, PI)]).filter(r => r.x !== 14 || r.z < 12),
        ...[-11.6, -10.1, -8.6, -5.2].map(v => row(-19.1, v, PI)), row(-15.9, -10.1, PI + .02)
      ]
    };
  })();
  P.CARE = Object.freeze({ clinic, school });
  // Both stand in the middle of a block of terraces: there no street may run through that middle, as in every other one it might.
  // Round the clinic no window is lit and hardly a lamp, so that one sees from far off what does burn; behind the school lie gardens.
  P.TERRACE_SHOW = Object.freeze({ '-2,0': 'dark', '-2,-2': 'plots', ...P.TERRACE_SHOW });

  /* ---------------------------------------------------------------- their parts */
  const solids = list => list.filter(e => !e.soft).map(e => ({ x: e.x, z: e.z, yaw: e.yaw || 0, hx: e.hx, hz: e.hz, h: e.h }));
  const EXTRA = {                                    // what the workshop makes for these rooms alone: its solids, set by set
    clinic: {
      front: [box(3.75, 10.2, .16, .16, 1.2), box(13.7, 8.6, .36, 1, .85), box(11.5, 10.1, .3, .3, 2.1)],
      hall: [box(-13.5, 2.05, 1, .32, .95), box(-16.25, -7.7, .5, 1.42, 2.15), box(-12.9, -7.6, .45, 1.05, .9)],
      back: [box(12.4, -10.9, .5, .4, 1.6)]
    },
    school: { front: [box(8, 14.2, .7, .3, .9)], side: [], back: [], hall: [box(-2, -12.45, 8, .97, .95), box(-4.33, -11.55, 2.2, .1, 4.4, { y0: .95 }), box(.33, -11.55, 2.2, .1, 4.4, { y0: .95 }), box(-10.6, 1.5, .8, .3, 1.15), box(-1.8, 4.14, 2.6, .1, 2.4)] }
  };
  for (const set of ['hall', 'side']) EXTRA.school[set].push(...school.seats[set].map(([x, z]) => box(x, z, .17, .17, .6)));
  // (their curtain is solid but for the hand's breadth between its halves: what burns behind it lays a blade of light down the hall)
  const roofs = { clinic: [{ hx: 16.94, hz: 11.94, h: 4.4 }, { z: 13.4, hx: 2.8, hz: 1.4, h: 2.9 }, { x: 19.8, z: 2.4, hx: 2.8, hz: 4.2, h: 3.2 }], school: [{ x: -2, z: -5.2, hx: 12, hz: 9.7, h: 6.6 }, { hx: 21.94, z: 9.7, hz: 5.24, h: 5 }, { x: -18, z: -5.2, hx: 3.94, hz: 9.74, h: 5 }, { x: 16, z: -5.2, hx: 5.94, hz: 9.74, h: 5 }] };
  const more = { clinic: [box(-9.35, 26.8, 7.65, .13, .95), box(9.35, 26.8, 7.65, .13, .95), box(-2.45, 14.3, .12, .12, 2.8), box(2.45, 14.3, .12, .12, 2.8), box(22.3, -1.5, .12, .12, 3), box(22.3, 6.2, .12, .12, 3)], school: [box(-4.4, 15.2, .35, .3, 4), box(4.4, 15.2, .35, .3, 4)] };
  for (const [id, plan, size] of [['clinic', clinic, [39.6, 9.4, 39]], ['school', school, [45, 16.2, 31.4]]]) {
    P.part('care_' + id, { size, far: 460, keep: 0, solid: [...plan.out.flatMap(q => P.wallSolids(q, plan.tall)), ...plan.in.flatMap(q => P.wallSolids(q, Math.max(...Object.values(plan.sets).map(s => s.h)))), ...more[id]], roof: roofs[id] });
    for (const [set, { h }] of Object.entries(plan.sets)) P.part(`care_${id}_${set}`, { size: [plan.w - .4, h, plan.d - .4], far: 74, shadow: false, keep: 0, solid: [...solids(plan.insides[set]), ...EXTRA[id][set]] });
    for (const k of ['ward', 'cold']) if (id === 'clinic') P.part('care_clinic_glow_' + k, { size: [plan.w, 6, plan.d], far: k === 'ward' ? 120 : 300, shadow: false, keep: 0 });
    if (id === 'school') for (const k of ['room', 'dim']) P.part('care_school_glow_' + k, { size: [plan.w, 5, plan.d], far: 200, shadow: false, keep: 0 });
  }
  P.part('care_globe', { size: [.4, .4, .4], far: 200, shadow: false, keep: 0 });                       // an opal globe that burns
  P.part('care_swing', { size: [2, 2.25, .09], far: 70, shadow: false, keep: 0, solid: { x: .5, hx: .5, hz: .05, h: 2.25 } });          // a ward's door: a round window, a plate worn by trolleys
  P.part('care_chairs', { size: [2.3, .84, 3.3], far: 60, shadow: false, keep: 0, solid: [-1.35, 0, 1.35].map(z => ({ z, hx: 1.12, hz: .25, h: .8 })) });      // three rows of four steel chairs, each row on one bar
  P.part('care_sheets', { size: [5.2, 2.15, .5], far: 50, shadow: false, keep: 0 });                     // two sheets on a line; one hangs over nothing as if over somebody
  P.part('care_desks', { size: [3.9, .78, .95], far: 60, shadow: false, solid: { hx: 1.9, hz: .42, h: .76 } });
  P.part('care_shoes', { size: [3.6, .12, .3], far: 40, shadow: false, keep: 0 });                       // small ones, a pair to a desk
  P.part('care_rack', { size: [3, 1.35, .62], far: 60, shadow: false, solid: { hx: 1.45, hz: .26, h: 1.3 } });
  // The school's yard, all of it one thing: railings on three sides and a gate that stands open, what was painted on the ground
  // to play with (rings, a snake that has swallowed something), hoops to climb through, a shed for bicycles, five privies.
  const rail = (x0, z0, x1, z1) => box((x0 + x1) / 2, (z0 + z1) / 2, Math.max(.14, (x1 - x0) / 2), Math.max(.14, (z1 - z0) / 2), 1.75), Y = P.CARE.school.yard;
  const turnedBox = ([x, z, yaw], u, v, hx, hz, h, turn = 0) => box(x + u * Math.cos(yaw) + v * Math.sin(yaw), z + v * Math.cos(yaw) - u * Math.sin(yaw), hx, hz, h, { yaw: yaw + turn });
  P.part('care_school_yard', { size: [43.4, 3, 22], far: 300, keep: 0, roof: { x: Y.shed[0], z: Y.shed[1], yaw: Y.shed[2], hx: 3.6, hz: 1.1, h: 2.3 }, solid: [
    rail(-Y.x, Y.z, -2.1, Y.z), rail(2.1, Y.z, Y.x, Y.z), rail(-Y.x, Y.back, -Y.x, Y.z), rail(Y.x, Y.back, Y.x, Y.z), box(-1.9, Y.z, .26, .26, 2.6), box(1.9, Y.z, .26, .26, 2.6), box(1.6, Y.z - .95, .06, .85, 1.8),
    ...Array.from({ length: 6 }, (_, i) => [-1, 1].map(s => turnedBox(Y.hoops, s * (.62 + i * .09), -2.9 + i * 1.16, .05, .05, 1.2 + i * .13))).flat(),
    turnedBox(Y.shed, 0, -1.05, 3.6, .08, 2.2), turnedBox(Y.shed, -3.6, 0, .05, 1.05, 2.1), turnedBox(Y.shed, 3.6, 0, .05, 1.05, 2.1), turnedBox(Y.shed, 0, 1, .06, .06, 2.3), turnedBox(Y.privies, 0, -.1, 3.5, .8, 2.4), turnedBox(Y.privies, .78, 1, .05, .32, 1.8, .5)
  ] });

  /* ================================================================ setting them down */
  // Tools of a landmark that speak the building's own metres.
  function frame(b, yaw) {
    const c = Math.cos(yaw), n = Math.sin(yaw), X = (u, v) => u * c + v * n, Z = (u, v) => v * c - u * n;
    return {
      add: (part, u, v, turn = 0, y = 0, s = 1) => b.add(part, X(u, v), Z(u, v), yaw + turn, s, y), lamp: (u, y, v, color, size, more) => b.lamp(X(u, v), y, Z(u, v), color, size, more), glow: (id, part, u = 0, v = 0, turn = 0, y = 0) => b.whileLit(id, part, X(u, v), Z(u, v), yaw + turn, 1, y),
      door: (id, part, u, v, turn) => b.door(id, part, X(u, v), Z(u, v), yaw + turn), grave: (u, v) => b.grave(X(u, v), Z(u, v)), loot: (kind, u, v) => b.loot(kind, X(u, v), Z(u, v)), paint: (ch, u, v, ...r) => b.paint(ch, X(u, v), Z(u, v), ...r), strip: (ch, u0, v0, u1, v1, ...r) => b.strip(ch, X(u0, v0), Z(u0, v0), X(u1, v1), Z(u1, v1), ...r),
      house: (u, v, hx, hz) => [b.x0 + X(u, v), b.z0 + Z(u, v), yaw, hx, hz]
    };
  }
  // Two leaves in a doorway: hinge (u, v) at its one side, the other `wide` metres on, along `turn`; l, r: how far each stands open.
  const leaves = (f, part, u, v, turn, wide, l, r) => { const x = u + Math.cos(turn) * wide, z = v - Math.sin(turn) * wide; if (l !== null) f.add(part, u, v, turn - l); if (r !== null) f.add(part, x, z, turn + PI + r); };
  const lay = (f, plan) => { for (const e of plan.loose) f.add('stuff_' + e.stuff, e.x, e.z, e.yaw, .03); };
  const spotAt = (plan, at, kind, u, v, yaw, o) => { const c = Math.cos(at.yaw), n = Math.sin(at.yaw); P.spot(kind, { x: at.x + u * c + v * n, z: at.z + v * c - u * n, yaw: at.yaw + yaw, ...o }); };
  const keep = (id, x, z, r) => P.landmark({ id, x, z, r, clear: 0, build() {} });                         // ground nobody else builds on: a circle does not cover a yard's corners

  /* ---------------------------------------------------------------- the clinic */
  {
    const at = P.SPOTS.clinic; spotAt(clinic, at, 'fuse', 16.42, -9.6, W, { y: 1.42, place: 'The clinic' }); spotAt(clinic, at, 'stand', -12, 7.7, 0, { place: 'the ward in the clinic', lamp: 'clinic:ward' });
    keep('clinic_drive', at.x - 19, at.z - 14, 11); keep('clinic_lawn', at.x + 12, at.z - 14, 11);
    P.landmark({ id: 'clinic', name: at.name, x: at.x, z: at.z, r: 25, clear: 18, build(b) {
      const f = frame(b, at.yaw), cold = { id: 'clinic:cold', group: 'clinic' };
      f.add('care_clinic', 0, 0); for (const s of ['front', 'hall', 'back']) f.add('care_clinic_' + s, 0, 0); lay(f, clinic);
      // The ground: concrete under it, a path to the porch, the ambulances' drive along its west side, two lawns nobody mows.
      for (const v of [-7, 0, 7]) f.strip('grass', -13, v, 13, v, 6, 0, .4); f.strip('yard', 20, 27.6, 20, -4, 2.7, 1, .5); f.strip('yard', -15, 13.2, 20, 13.2, 1.2, 1, .4); f.strip('pave', 0, 12, 0, 27.6, 1.5, 1, .3); f.strip('grass', -15, 20.4, -3.2, 20.4, 4.4, .8, .6); f.strip('grass', 3.2, 20.4, 14.6, 20.4, 4.2, .8, .6); f.strip('yard', 6.3, -12.4, 6.3, -18, 1.6, 1, .6);
      f.paint('wet', 20.6, 17, 2.4, .95, .9); f.paint('wet', 1, 15.8, 1.8, .85, .8); f.paint('wet', -.6, 24, 1.5, .8, .8); f.paint('mud', -5.2, 17.4, 2, .6, .7);
      f.add('stuff_wheelchair', 2.5, 16.4, .2); f.add('bench', -4.6, 14.9, 0); f.add('tree_bare_a', -11.4, 21, 1.1); f.add('drum', 8.4, -13.3, 0); f.add('bin_open', 4.7, -12.7, .4); f.add('leaves', -6.4, 15.6, .4); f.add('litter', 3.6, 13.6, 1);
      // The van has its lamps on and its nose to the street. It was about to go, or had just come.
      f.add('van_a', 19.95, 3.4, 0); f.lamp(19.95, 1.1, 8.4, [1, .82, .54], 0, { ...cold, reach: 24, power: 2.6 }); f.glow('clinic:cold', 'van_a_lights', 19.95, 3.4);
      // Lamps. Two circuits: the ward's, a house's like any other; and the clinic's own, which nobody has turned off.
      f.lamp(-11.5, 2.45, 7.7, WARM, .3, { id: 'clinic:ward', group: 'house', reach: 13, power: 1.5, house: f.house(-11.5, 7.7, 5.3, 3.9) }); f.glow('clinic:ward', 'care_clinic_glow_ward');
      f.lamp(0, 2.32, 14, PORCH, 1.1, { ...cold, reach: 15, power: 1.5 }); f.add('care_globe', 0, 14, 0, 2.12);
      f.lamp(-.6, 2.5, 8.4, [1, .72, .4], .3, { ...cold, reach: 13, power: 1.05, live: 1 }); f.glow('clinic:cold', 'care_clinic_glow_cold');
      f.lamp(7.8, 2.4, 7.4, [.74, 1, .7], .2, { ...cold, reach: 9, power: .8, live: .3 });                // the dispensary, through its hatch
      f.lamp(-13.5, 1.5, 2.05, COLD, .5, { ...cold, reach: 13, power: 1.15 });                              // the operating lamp: from the far end of the corridor it is the only thing one sees
      for (const [u, live] of [[-1, 0], [13, 1]]) f.lamp(u, 2.5, 2.3, [.9, .84, .58], .26, { ...cold, reach: 13, power: .95, live }); f.lamp(12, 2.4, -1.6, [1, .8, .52], .2, { ...cold, reach: 10, power: .8 });   // (the last one: whoever keeps the books)
      f.lamp(13.4, 1.7, 10.8, [.5, .78, 1], 0, { ...cold, reach: 10, power: .9 }); f.lamp(-1.25, 1.25, -2.9, [.66, .9, .62], 0, { ...cold, reach: 11, power: .95, live: .4 });
      f.lamp(-14.2, 2.4, -7.6, [.5, .74, .86], .2, { ...cold, reach: 9, power: .5, live: 1 }); f.lamp(2.6, 2.3, -9.3, [1, .7, .36], .2, { ...cold, reach: 12, power: .75 }); f.lamp(12.2, .8, -8.7, EMBER, 0, { ...cold, reach: 12, power: 1.3, live: .6 });
      // Doors. The leaf that is shut is the one before the light.
      leaves(f, 'care_swing', -1, 11.9, 0, 2, -1.5, 1.2); leaves(f, 'care_swing', 16.9, 3.3, E, 2, -1.7, -1.35); f.add('leaf_plank', 5.75, -11.85, 1.75);
      leaves(f, 'care_swing', 8.6, 3.3, E, 2, .5, .12); f.door('clinic:swing', 'care_swing', -5.6, 3.3, E); f.add('care_swing', -5.6, 1.3, -E + .75); leaves(f, 'care_swing', -10, 3.3, E, 2, 1.45, -1.5); leaves(f, 'care_swing', .5, 3.6, 0, 2, 1.5, -1.1); leaves(f, 'care_swing', -4.6, 1, 0, 2, 1.4, -.35);
      f.door('clinic:mortuary', 'leaf_steel', -10, -9.55, W); f.add('leaf_steel', 7.4, -7.95, -.15);
      // The waiting room: every chair looks to the hatch.
      for (const v of [5.05, 10.5]) f.add('care_chairs', -3.45, v, E, .03); f.add('care_chairs', 2.5, 6.1, -E, .03);
      // The laundry's sheets, line behind line, and somewhere a way between them; what stands in the plant room.
      for (const [u, v, t] of [[-5.4, -7.75, 0], [.6, -7.6, PI], [-3.6, -9.5, PI], [2.2, -10.35, .02]]) f.add('care_sheets', u, v, t, .03);
      f.add('tun_boiler', 13.9, -8.5, W); f.add('tun_fuse', 16.68, -9.6, W); f.add('tun_gurney', 4, 3, E + .04, .03); f.add('tun_gurney', -7.6, 1.5, E - .05, .03);
      f.loot('med', 8.3, 8.9); f.loot('med', 7.9, 5.6); f.loot('med', -11.8, .2); f.loot('cells', 9.2, -9.6); if (b.chance(.6)) f.loot('ammo', 14.4, -2.4);
      for (const [u, v] of [[-13.5, -5.4], [3.4, -2.8], [-8.6, -3.4], [-4, -8.6], [6.3, -4], [15.6, 7], [16, 2.4], [6.3, -15], [-12, 24]]) f.grave(u, v);
    } });
  }

  /* ---------------------------------------------------------------- the school */
  {
    const at = P.SPOTS.school; spotAt(school, at, 'fuse', 21.38, -11.8, W, { y: 1.42, place: 'The school' }); spotAt(school, at, 'stand', -18, 1.5, 0, { place: 'the lit classroom in the school', lamp: 'school:room' });
    keep('school_yard', at.x - 14, at.z + 25, 13); keep('school_yard2', at.x + 14, at.z + 25, 13); keep('school_back', at.x + 14, at.z - 14, 13);
    P.landmark({ id: 'school', name: at.name, x: at.x, z: at.z, r: 29, clear: 24, build(b) {
      const f = frame(b, at.yaw);
      f.add('care_school', 0, 0); for (const s of ['front', 'side', 'back', 'hall']) f.add('care_school_' + s, 0, 0);
      for (const v of [-10, 0, 10]) f.strip('grass', -17, v, 17, v, 7, 0, .4); f.strip('grass', -18, 25, 18, 25, 11.5, 0, .4); for (const v of [18.5, 25, 32]) f.strip('yard', -18.6, v, 18.6, v, 4, 1, .3); f.strip('pave', 0, 35, 0, 38, 1.5, 1, .3); f.strip('yard', 12.2, -15, 12.2, -21, 1.8, 1, .6); f.strip('yard', 23.4, 5.7, 23.4, 16, 1.6, 1, .5);
      f.paint('wet', 6.5, 20, 3, .95, 1); f.paint('wet', -12, 30, 2.6, .95, .8); f.paint('wet', 14, 31.5, 2.2, .9, .8); f.paint('wet', -3, 17.4, 1.7, .85, .7); f.strip('wet', -20, 35, -4, 35, .8, .8, .7);
      // The yard: railings, a gate that stands open, what was painted on it to play with, and what is left there.
      f.add('care_school_yard', 0, 0); f.add('bicycle', 18.9, 19.6, W + .1); f.add('bicycle', 18.8, 22.9, W - .06); f.add('bench', 6.4, 16, 0); f.add('leaves', 11, 32, 1); f.add('leaves', -9, 16.8, .3); f.add('litter', 3, 30, .5); f.add('bin_down', 14.4, 16.4, .7); f.add('drum', 10.6, -15.7, 0); f.add('tree_bare_b', -15.4, 31.6, .4);
      for (const r of school.desks) f.add(r.part, r.x, r.z, r.yaw, .03); for (const r of school.desks.slice(-5)) f.add('care_shoes', r.x, r.z - .1, r.yaw, .03);
      for (const u of [3.6, 5.6, 9.6]) f.add('care_rack', u, 11.7, E, .03); f.add('care_rack', -3.5, 12.4, E, .03); f.add('tun_boiler', 18.6, -9.2, W); f.add('tun_coal', 16.6, -5, .3); f.add('tun_fuse', 21.58, -11.8, W);
      const dim = { id: 'school:dim', group: 'school' }, room = { id: 'school:room', group: 'house' };
      f.lamp(-18, 2.6, 3.6, [1, .6, .24], 0, { ...room, reach: 12, power: 1.1, house: f.house(-18, 2, 3.8, 4.7) }); f.lamp(-18, 2.6, -.4, [1, .5, .22], 0, { ...room, reach: 9, power: .7 }); f.glow('school:room', 'care_school_glow_room');
      f.glow('school:dim', 'care_school_glow_dim'); f.lamp(-7.5, 1.35, 11.7, [1, .7, .36], 0, { ...dim, reach: 11, power: 1 }); f.lamp(17.4, 2.7, 8.3, [1, .8, .52], .1, { ...dim, reach: 11, power: .95 }); f.lamp(-2, 2.1, -12.5, [1, .6, .24], 0, { ...dim, reach: 24, power: 4.5 });
      f.lamp(16.2, 1, -9.2, EMBER, 0, { ...dim, reach: 12, power: 1.3, live: .6 }); f.lamp(16.6, 2.8, 1, [.75, .9, .6], .2, { ...dim, reach: 11, power: .9, live: 1 }); f.lamp(2.2, 3, 10.8, [1, .7, .38], .2, { ...dim, reach: 13, power: 1.1 }); f.lamp(12.4, 2.6, 5.7, [1, .7, .38], .16, { ...dim, reach: 13, power: .9, live: 1 });
      // One bulb of several in the west of the corridor, in the room of the chairs and over the shoes: without them there was only the black to walk through.
      f.lamp(-9, 2.6, 5.7, [1, .78, .48], .16, { ...dim, reach: 13, power: .9 }); f.lamp(-14, 2.9, 11, [1, .72, .4], .1, { ...dim, reach: 12, power: .95 }); f.lamp(-18, 2.9, -7, [1, .72, .4], .1, { ...dim, reach: 12, power: .9, live: .5 });
      f.lamp(0, 3.25, 15.9, SODIUM, .9, { ...dim, reach: 15, power: 1.5 });
      f.lamp(-2, 5, -2, [.4, .56, .8], 0, { ...dim, reach: 24, power: 5.5 });                                // (the night through the hall's roof lights)
      leaves(f, 'leaf_double', -1.2, 14.85, 0, 2.4, 1.9, -1.3); leaves(f, 'leaf_glazed', -8.9, 4.4, 0, 1.8, -1.6, 1.3); f.door('school:hall', 'leaf_glazed', 3.5, 4.4, 0); f.add('leaf_glazed', 5.3, 4.4, PI - .5);
      f.add('leaf_glazed', -12.97, 7, -1.5); f.add('leaf_glazed', 12.93, 7, -1.7); f.door('school:head', 'leaf_house', -8.47, 7, 0); f.door('school:boiler', 'leaf_steel', 14.5, -8.45, E); f.add('leaf_plank', 11.65, -14.85, 1.9); f.add('leaf_house', 21.8, 6.2, E + 1.7); f.add('leaf_house', -14, -6.87, W - 1.2); f.add('leaf_plank', 7.53, -11.4, -.45);
      f.loot('med', -9.9, 12.3); f.loot('ammo', 8.6, -13.2); f.loot('cells', 15.6, -12.6); if (b.chance(.6)) f.loot('ammo', 18.4, 2.4);
      for (const [u, v] of [[-4, 0], [5, -8], [-2, -14], [-12, -12.6], [15.6, -11], [-16, -4.4], [8.6, 9], [-15.8, 10.6], [19.4, 5.7], [12.2, -18], [10, 19], [-10, 32]]) f.grave(u, v);
    } });
  }
  return P;
});
