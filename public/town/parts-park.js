// The Folded Town: what stands in the park and on the allotments. Shapes: scripts/town/build/park.mjs. Fronts look to +z.
//   park_swing_seat   hangs from its pivot: (0, 0, 0) is where its chains meet the beam, so put it at y = P.SWING.y and tilt it
//                     about its own x to swing it. P.SWING.x: where along park_swings its four seats hang
//   *_glow, *_lit     what burns while the lamp of the thing does: at the same place, b.whileLit(id, ...)
//   park_palmhouse    a shell of ribs, its palms (_in) and its whitewashed panes that glow (_lit): lands-park.js, palmhouse()
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, flat = { keep: 0, shadow: false }, glow = { keep: 0, shadow: false, hangs: true };
  /* ---------------------------------------------------------------- the park: its edge */
  P.part('park_rail', { size: [8.1, 1.55, .3], far: 170, solid: { hx: 4, hz: .08, h: 1.36 } });                 // eight metres
  P.part('park_rail_gap', { size: [8.1, 1.55, .5], far: 170, solid: [{ x: -1.4, hx: 2.6, hz: .08, h: 1.36 }, { x: 3.4, hx: .6, hz: .08, h: 1.36 }] });  // bars pulled out at x = 2: 1.6 m to slip through
  P.part('park_gate', { size: [6.5, 4.4, 2.7], far: 300, keep: 0, solid: [{ x: -2.8, hx: .34, hz: .34, h: 2.9 }, { x: 2.8, hx: .34, hz: .34, h: 2.9 }, { x: -2.34, z: -1.1, hx: .06, hz: .95, h: 1.9 }, { x: 2.2, z: -1.05, yaw: .22, hx: .06, hz: .95, h: 1.7 }] });
  P.part('park_gate_glow', { size: [.5, .7, .5], far: 340, ...glow });
  /* ---------------------------------------------------------------- things to walk up to */
  const RING = Array.from({ length: 8 }, (_, k) => { const a = (k + .5) / 8 * PI * 2; return { x: Math.sin(a) * 4, z: Math.cos(a) * 4, r: .1, h: 3.3 }; });
  const SIDE = [1, 2, 3, 5, 6, 7].map(k => { const a = k / 8 * PI * 2, d = 4 * Math.cos(PI / 8); return { x: Math.sin(a) * d, z: Math.cos(a) * d, yaw: a, hx: 1.42, hz: .04, h: .95 }; });
  P.part('park_bandstand', { size: [8.8, 7.4, 8.8], far: 380, solid: [...RING, ...SIDE], roof: { hx: 3.7, hz: 3.7, h: 3.4 } });       // open in front and behind
  P.part('park_bandstand_glow', { size: [8.6, .5, 8.6], far: 400, ...glow });
  P.part('park_band', { size: [5.1, 1.35, 2.7], far: 80, keep: 0, shadow: false });       // the band's chairs and stands: they left their music
  P.part('park_chair', { size: [.5, .86, .55], far: 70, solid: { hx: .22, hz: .24, h: .8 } });
  P.part('park_chairs', { size: [2.4, .88, .7], far: 100, solid: { hx: 1.15, hz: .25, h: .8 } });
  P.part('park_chair_down', { size: [.6, .5, .9], far: 60 });
  P.part('park_plinth', { size: [2.6, 2.75, 2.6], far: 280, solid: [{ hx: 1.3, hz: 1.3, h: .3 }, { hx: .75, hz: .75, h: 2.9 }] });
  P.part('park_prints', { size: [.7, .02, 6], far: 45, ...flat });                          // wet feet, going away toward +z
  P.part('park_clock', { size: [5, 1.7, 4.8], far: 220, solid: { r: 2.5, h: .5 } });
  P.part('park_fountain', { size: [1, 1.7, 1], far: 140, solid: { r: .42, h: 1.4 } });
  P.part('park_notice', { size: [1.7, 2.3, .3], far: 140, solid: { hx: .8, hz: .08, h: 2.1 } });
  P.part('park_shelter', { size: [5.2, 3.75, 3.4], far: 280, solid: [{ hx: 2.2, hz: .06, h: 2.2 }, { z: .3, hx: 2, hz: .22, h: .5 }, { z: -.3, hx: 2, hz: .22, h: .5 }, ...[[-2.2, -1.3], [2.2, -1.3], [-2.2, 1.3], [2.2, 1.3]].map(([x, z]) => ({ x, z, r: .08, h: 2.3 }))], roof: { hx: 2.4, hz: 1.5, h: 2.4 } });
  P.part('park_aviary', { size: [4.4, 4.65, 4.8], far: 260, solid: Array.from({ length: 11 }, (_, k) => { const a = (k + 1) / 12 * PI * 2; return { x: Math.sin(a) * 2.06, z: Math.cos(a) * 2.06, yaw: a, hx: .55, hz: .05, h: 2.4 }; }) });     // a cage for birds, its door open in front
  P.part('park_bed', { size: [4.4, .8, 1.9], far: 90, solid: { hx: 1.7, hz: .45, h: .3 } });
  P.part('park_hoops', { size: [3.2, .34, .1], far: 60, ...flat });                       // knee-high iron hoops along a path
  /* ---------------------------------------------------------------- water */
  P.part('park_rim', { size: [2.45, .2, .5], far: 130, ...flat });
  P.part('park_stage', { size: [2.75, .9, 6.9], far: 160, keep: 0 });
  P.part('park_swan', { size: [1.5, 2, 2.7], far: 220, solid: { hx: .62, hz: 1.05, h: 1 } });
  P.part('park_swan_down', { size: [2, 1.5, 2.7], far: 220, solid: { hx: .8, hz: 1.05, h: .9 } });
  P.part('park_pool', { size: [13, 1.5, 13], far: 200, solid: { r: .45, h: 1.3 } });
  /* ---------------------------------------------------------------- the playground */
  P.SWING = Object.freeze({ y: 2.42, x: Object.freeze([-1.75, -.75, .75, 1.75]), long: 1.95 });
  P.part('park_swings', { size: [5.1, 2.55, 1.65], far: 220, solid: [[-2.5, -.75], [-2.5, .75], [2.5, -.75], [2.5, .75]].map(([x, z]) => ({ x, z, r: .07, h: 2.2 })) });
  P.part('park_swing_seat', { size: [.52, 1.97, .22], far: 110, keep: 0, hangs: true });
  P.part('park_swing_loose', { size: [.5, 2.4, .3], far: 110, keep: 0, hangs: true });     // one chain gave way
  P.part('park_slide', { size: [.9, 3.35, 5.4], far: 220, solid: [{ z: -1.9, hx: .35, hz: .6, h: 2.4 }, { z: .6, hx: .3, hz: 1.9, h: 1 }] });
  P.part('park_roundabout', { size: [2.8, .95, 2.8], far: 160, solid: { r: 1.35, h: .85 } });
  P.part('park_rocket', { size: [1.9, 5.4, 1.9], far: 280, solid: { r: 1.05, h: 4.4 } });
  P.part('park_seesaw', { size: [.55, 1.2, 3.8], far: 130, solid: { hx: .2, hz: 1.8, h: .6 } });

  /* ---------------------------------------------------------------- houses of the park */
  P.house('park_wc', {
    w: 9.2, d: 5.4, h: 2.7, storeys: 1, size: [9.9, 4.9, 6.2], far: 340,
    out: [['x', 2.58, -4.6, 4.6, .24, [[-3.3, 1, 0, 2.05, 'door'], [-1.3, .9, 1.75, 2.25, 'pane'], [1.3, .9, 1.75, 2.25, 'pane'], [3.3, 1, 0, 2.05, 'door']]], ['x', -2.58, -4.6, 4.6, .24, [[-3.2, .8, 1.75, 2.25, 'open'], [-1.6, .8, 1.75, 2.25, 'pane'], [1.6, .8, 1.75, 2.25, 'pane'], [3.2, .8, 1.75, 2.25, 'pane']]], ['z', -4.48, -2.46, 2.46, .24, []], ['z', 4.48, -2.46, 2.46, .24, []]],
    in: [['z', 0, -2.46, 2.46, .16, []]], doors: [{ x: -3.75, z: 2.62, leaf: 'leaf_plank' }, { x: 2.85, z: 2.62, leaf: 'leaf_plank' }],
    lamps: [{ x: -2.2, y: 2.4, z: .6, color: [.72, 1, .82], reach: 9, power: .9, bare: true }, { x: 2.2, y: 2.4, z: .6, color: [.72, 1, .82], reach: 9, power: .8, bare: true }],
    rooms: [{ id: 'wash', x: -2.2, z: .8, hx: 1.9, hz: 1.4 }, { id: 'wash', x: 2.2, z: .8, hx: 1.9, hz: 1.4 }], finds: [[-1.1, 1.9], [1.1, 1.9]], lits: ['a'],
    insides: Object.fromEntries(['a', 'b'].map((v, i) => [v, [...[-3.3, -2.2, -1.1, 1.1, 2.2, 3.3].map(x => ({ stall: true, x, z: -1.72, hx: .025, hz: .72, h: 2 })), ...(i ? [{ stall: 'door', x: 1.65, z: -.99, hx: .46, hz: .025, h: 1.85 }] : []), ...[-3.88, -2.75, -1.65, -.6, .6, 1.65, 2.75, 3.88].map(x => P.backto('toilet', 'x', -2.46, x, 1)), P.backto('basin', 'z', -.08, .1, -1), P.backto('basin', 'z', -.08, .85, -1), P.backto('basin', 'z', .08, .1, 1), P.backto('basin', 'z', .08, .85, 1), P.backto('mirror', 'z', -.08, .5, -1), P.stuff('bucket', i ? 3.9 : -3.9, .4), ...(i ? [P.stuff('shoes', 1.65, -1.45, PI, {}), P.stuff('newspapers', -1.6, .3, .4)] : [P.stuff('chair_down', 1.6, .9, 1)])]])),
    roof: { hx: 4.4, hz: 2.5, h: 2.7 }
  });
  // The bowls club: a room with lockers and tea things, and a veranda under the same roof. Its front wall stands back.
  const POSTS = [-4.4, -1.6, 1.6, 4.4];
  P.house('park_pavilion', {
    w: 9.4, d: 6.8, h: 2.6, storeys: 1, size: [10, 5.4, 7.6], far: 360, posts: POSTS,
    out: [['x', 1.5, -4.7, 4.7, .14, [[-2.75, 1.7, .8, 2.05, 'open'], [0, .98, 0, 2.05, 'door'], [2.75, 1.7, .8, 2.05, 'open']]], ['x', -3.32, -4.7, 4.7, .14, [[-2.4, 1.2, .95, 1.95, 'pane'], [1.2, .98, 0, 2.05, 'door'], [3.2, 1.1, .95, 1.95, 'pane']]], ['z', -4.63, -3.25, 1.43, .14, [[-.9, 1.1, .9, 1.95, 'pane']]], ['z', 4.63, -3.25, 1.43, .14, []]],
    doors: [{ x: -.45, z: 1.55, leaf: 'leaf_glazed' }, { x: 1.65, z: -3.36, yaw: PI, leaf: 'leaf_plank' }], extra: POSTS.map(x => ({ x, z: 3.2, r: .08, h: 2.5 })),
    lamps: [{ x: 0, y: 2.1, z: -.9, reach: 12, power: .9 }], rooms: [{ id: 'club', x: 0, z: -.9, hx: 4.2, hz: 2 }], finds: [[-2.3, -1], [3, -.6]],
    insides: { a: [P.backto('lockers', 'z', 4.56, -1, -1, { w: 2.4 }), P.backto('bench', 'z', -4.56, -1.9, 1, { w: 1.8 }), ...P.with('table_long', -2.3, -.9, 0, ['cups', .3, .1], ['teapot', -.2, 0], ['newspapers', -.6, .1]), P.stuff('chair', -2.7, -1.65, 0), P.stuff('chair', -1.9, -.15, PI - .2), P.stuff('chair_down', -.6, -1.5, 1), P.backto('china_cabinet', 'x', -3.25, -.6, 1), P.backto('clock_wall', 'x', -3.25, .3, 1)],
      b: [P.backto('lockers', 'z', 4.56, -.6, -1, { w: 2.8 }), P.backto('unit', 'z', -4.56, -2.2, 1, { w: 1.6 }), P.stuff('table', -2.6, -.4, .3), P.stuff('chair_down', -1.5, -1.2, 2), P.stuff('mattress', 2.5, -.7, .5), P.stuff('suitcase', 1.9, .5, .8), P.stuff('bottles', -2.6, -.4, 0, { y: .76 })] }
  });
  P.house('park_kiosk', {
    w: 3.8, d: 3.2, h: 2.5, storeys: 1, size: [4.8, 4.1, 4.9], far: 300,
    out: [['x', 1.54, -1.9, 1.9, .12, [[0, 2.6, 1, 2.1, 'open']]], ['x', -1.54, -1.9, 1.9, .12, [[-.9, .95, 0, 2.05, 'door']]], ['z', -1.84, -1.48, 1.48, .12, [[.2, .8, 1.2, 2, 'pane']]], ['z', 1.84, -1.48, 1.48, .12, []]],
    doors: [{ x: -.45, z: -1.6, yaw: PI, leaf: 'leaf_plank' }], lamps: [{ x: 0, y: 2.2, z: .2, color: [1, .82, .5], reach: 10, power: 1 }], rooms: [{ id: 'kiosk', x: 0, z: 0, hx: 1.5, hz: 1 }], finds: [[1.2, .6]], lits: ['a'],
    insides: { a: [P.backto('counter', 'x', 1.48, 0, -1, { w: 2.6 }), P.backto('shelves_jars', 'z', 1.78, -.5, -1, { w: 1.4 })], b: [P.backto('counter', 'x', 1.48, 0, -1, { w: 2.6 }), P.backto('fridge_open', 'x', -1.48, 1.3, 1), P.stuff('stool', .3, -.2, 0)] }
  });
  /* ---------------------------------------------------------------- the glasshouse */
  const PALMS = P.PALMS = Object.freeze({ w: 9.6, d: 15.6, lamps: Object.freeze([[-.1, -3.2], [.1, 3.4]]), beds: Object.freeze([[0, -3.5, 1.15, 2.2], [0, 3.5, 1.15, 2.2]]) });
  P.part('park_palmhouse', { size: [9.8, 7.4, 15.9], far: 420, solid: [{ x: -4.7, hx: .16, hz: 7.8, h: .8 }, { x: 4.7, hx: .16, hz: 7.8, h: .8 }, ...[-7.7, 7.7].flatMap(z => [{ x: -2.75, z, hx: 1.85, hz: .16, h: .8 }, { x: 2.75, z, hx: 1.85, hz: .16, h: .8 }])], roof: { hx: 4.7, hz: 7.7, h: 5 } });
  P.part('park_palmhouse_in', { size: [9.2, 5.8, 15], far: 170, keep: 0, solid: [...PALMS.beds.map(([x, z, hx, hz]) => ({ x, z, hx, hz, h: .5 })), { x: -4.05, z: -3.4, hx: .45, hz: 3.2, h: .85 }, { x: 4.05, z: 3, hx: .45, hz: 3.6, h: .85 }] });
  P.part('park_palmhouse_lit', { size: [9.9, 6.6, 16], far: 460, keep: 0, shadow: false, hangs: true });

  /* ================================================================ the allotments */
  // Sheds: one room, a bench, a hurricane lamp. The door in the gable, a window to one side.
  const shed = (id, w, d, h, door, insides, more = {}) => P.house(id, {
    w, d, h, storeys: 1, size: [w + .5, h + 1.1, d + .6], far: 260, farIn: 45,
    out: [['x', d / 2 - .04, -w / 2, w / 2, .08, [[door, .95, 0, 2.05, 'door']]], ['x', -d / 2 + .04, -w / 2, w / 2, .08, []], ['z', -w / 2 + .04, -d / 2 + .08, d / 2 - .08, .08, []], ['z', w / 2 - .04, -d / 2 + .08, d / 2 - .08, .08, [[-.2, .95, 1, 1.72, 'open']]]],
    doors: [{ x: door - .46, z: d / 2, leaf: 'leaf_plank', open: 2.3 }], lamps: [{ x: w / 2 - .5, y: 1.42, z: -d / 2 + .75, color: [1, .5, .16], reach: 7.5, power: .75, size: .3, bare: true }], rooms: [{ id: 'shed', x: -.3, z: -.2, hx: .6, hz: 1 }], finds: [[-.4, -.7]], lits: ['a'], insides, ...more
  });
  const W = 2.8, in_ = W / 2 - .08;
  shed('park_shed_a', W, 3.6, 2.2, -.65, { a: [P.backto('workbench', 'z', in_, -.45, -1, { w: 2.1, d: .6 }), P.stuff('stool', .2, -.9), P.stuff('sacks', -.78, -1.2, .1), P.stuff('bucket', -1.05, -.5)], b: [P.backto('workbench', 'z', in_, -.45, -1, { w: 2.1, d: .6 }), P.stuff('chair', -.4, -1.3, .3), P.stuff('box', -1.05, -.3, .2)] });
  shed('park_shed_b', 3.1, 3, 2.15, .6, { a: [P.backto('shelves_bare', 'x', -1.42, -.7, 1, { w: 1.4 }), P.backto('workbench', 'z', 1.47, -.75, -1, { w: 1.2, d: .56 }), P.stuff('tyre', -1.1, .9)], b: [P.stuff('armchair', -.8, -.85, .5), P.backto('workbench', 'z', 1.47, -.75, -1, { w: 1.2, d: .56 }), P.stuff('bottles', -1.2, .1)] });
  P.part('park_glass', { size: [2.6, 2.5, 3.8], far: 200, solid: [{ x: -1.22, hx: .05, hz: 1.85, h: .6 }, { x: 1.22, hx: .05, hz: 1.85, h: .6 }, { z: -1.85, hx: 1.2, hz: .05, h: .6 }, { x: -.85, z: 1.85, hx: .38, hz: .05, h: 1.9 }, { x: .85, z: 1.85, hx: .38, hz: .05, h: 1.9 }, { x: .85, z: -.3, hx: .3, hz: 1.4, h: .7 }] });
  P.part('park_beans', { size: [4.4, 2.1, 1.15], far: 120, solid: { hx: 2.1, hz: .3, h: 1.7 } });
  P.part('park_beans_down', { size: [4.7, 2.1, 1.3], far: 120, solid: { hx: 1.2, hz: .3, h: 1 } });
  P.part('park_cabbages', { size: [4.4, .45, .75], far: 70, keep: 0, shadow: false });
  P.part('park_sprouts', { size: [4.4, .95, .6], far: 100, keep: 0 });
  P.part('park_dug', { size: [4.5, .3, 1.6], far: 80, ...flat });
  P.part('park_butt', { size: [.75, 1.25, .8], far: 90, solid: { r: .34, h: 1.2 } });
  P.part('park_tank', { size: [1.3, .88, .84], far: 90, solid: { hx: .62, hz: .38, h: .75 } });
  P.part('park_compost', { size: [2.7, 1.05, 1.4], far: 110, solid: { hx: 1.35, hz: .7, h: 1 } });
  P.part('park_frame', { size: [1.85, .9, 1.15], far: 80, solid: { hx: .9, hz: .55, h: .4 } });
  P.part('park_hens', { size: [4.4, 1.9, 1.9], far: 140, solid: [{ x: -1.45, hx: .7, hz: .6, h: 1.6 }, { x: .75, z: .84, hx: 1.4, hz: .05, h: 1.1 }, { x: .75, z: -.84, hx: 1.4, hz: .05, h: 1.1 }] });
  P.part('park_barrow', { size: [.62, .7, 1.7], far: 80, solid: { hx: .3, hz: .6, h: .6 } });
  P.part('park_spade', { size: [1.1, 1.1, .1], far: 60, shadow: false });
  P.part('park_pots', { size: [1.7, .65, 1.2], far: 70, solid: { r: .45, h: .5 } });
  P.part('park_guy', { size: [.95, 1.45, 1.25], far: 110, solid: { r: .45, h: 1.2 } });    // stuffed with straw, sat down to watch the fire
  P.part('park_bonfire', { size: [3.6, 1.7, 3.4], far: 160, solid: { r: 1.1, h: 1 } });
  P.part('park_bonfire_glow', { size: [1.7, .5, 1.8], far: 200, ...glow });
  P.part('park_fence', { size: [2.5, 1.6, .16], far: 150, solid: { hx: 1.2, hz: .08, h: 1.45 } });     // old doors, a bed's head, tin: whatever there was
  P.part('park_fence_long', { size: [7.3, 1.6, .2], far: 160, solid: { hx: 3.62, hz: .08, h: 1.4 } });
  P.part('park_lantern', { size: [.17, .45, .17], far: 50, keep: 0 });                    // a hurricane lamp by itself, and its flame
  P.part('park_lantern_glow', { size: [.12, .3, .12], far: 200, ...glow });
  P.part('park_woods', { size: [2.9, .14, 6.2], far: 60, ...flat });                      // bowls, where the match stopped
  P.part('park_hive', { size: [.64, 1.4, .72], far: 90, solid: { hx: .3, hz: .3, h: 1.2 } });
  P.part('park_fence_b', { size: [2.5, 1.45, .16], far: 150, solid: { hx: 1.2, hz: .08, h: 1.3 } });
  return P;
});
