// The Hollow: Helion's tombs and its quarry, by name: how big, what of it is solid, how far it is drawn. The shapes come from
// scripts/helion/build/tombs.mjs. Fields: see part() in public/plain/world.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const round = (r, h, more) => ({ r, h, ...more }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more });
  P.part('cliff_step', { size: [12, 6, 5], solid: box(6, 1.9, 6), far: 420 });
  P.part('cliff_corner', { size: [4.8, 6, 4.8], solid: box(1.9, 1.9, 6), far: 420 });
  P.part('cliff_big', { size: [24, 15, 9], solid: box(12, 3.7, 15), far: 900, macro: true });
  P.part('cliff_end', { size: [11, 6, 6.2], solid: box(4, 1.8, 6, { x: -1 }), far: 420 });
  P.part('block_cut', { size: [2, 1.25, 1.6], solid: box(1, .68, 1.25), far: 200 });
  P.part('block_stack', { size: [4.7, 2.35, 3], solid: [box(1.65, .7, 2.1, { x: -.1 }), box(.8, .7, 1, { x: 1.3, z: -.1 }), box(.75, .5, .95, { x: 1.75, z: 1.05, yaw: .5 })], far: 260 });
  P.part('tomb_door', { size: [1.6, 2.5, .3], solid: box(.8, .14, 2.5), far: 200 });
  P.part('stepped_tomb_a', { size: [10.6, 7.3, 10.8], solid: [box(4.5, 4.5, 3.4, { z: -.35 }), box(2.5, 2.5, 6.4, { z: -.35, y0: 3.4 }), box(1.55, .4, 3.6, { z: 4.5 })], far: 520 });
  P.part('stepped_tomb_b', { size: [7.6, 12, 10], solid: [box(3.3, 3.3, 12, { z: -1.25 }), box(2, 1.3, 4.2, { z: 3.3 })], far: 640 });
  P.part('sarcophagus_sun', { size: [2.3, 1.28, 3.4], solid: box(.78, 1.45, 1.1), far: 170 });
  // One walks in by its door (+z, 1.5 m clear, 2.45 high) and round the coffin. A lamp belongs on the coffin's rim: [.6, 1, -.6]. tomb_door fits: b.door at z = 3.05 of it.
  P.part('tomb_house', { size: [6, 4.9, 7.6], far: 380, keep: 4.6, roof: box(2.6, 3.3, 2.75), solid: [box(.25, 3.3, 4.2, { x: -2.35 }), box(.25, 3.3, 4.2, { x: 2.35 }), box(2.6, .25, 4.6, { z: -3.05 }), box(.92, .3, 4.6, { x: -1.68, z: 3.08 }), box(.92, .3, 4.6, { x: 1.68, z: 3.08 }), box(.8, .3, 4.6, { z: 3.08, y0: 2.45 }), box(2.6, 3.3, 4.6, { y0: 3 }), box(.72, 1.35, 1.1, { x: 0, z: -1.05 })] });
  P.part('obelisk_sun', { size: [4.1, 11, 3.9], solid: [box(1.45, 1.45, .4), box(.95, .95, 1.6), box(.68, .68, 11)], far: 520 });
  P.part('obelisk_fallen', { size: [12.4, 3.1, 4], solid: [box(1.45, 1.45, .4, { x: -4.4, yaw: .12 }), box(.95, .95, 3, { x: -4.4, yaw: .12 }), box(1.45, .62, 1.25, { x: -.75, z: .12, yaw: .16 }), box(2.4, .55, 1.1, { x: 3.6, z: -.45, yaw: .14 })], far: 340 });
  // the lying kings: heads toward -z, feet toward +z; they lie well in pairs along an avenue, feet to the road
  P.part('king_lying', { size: [2.3, 1.5, 4.1], solid: box(.78, 1.76, 1.25), far: 240 });
  P.part('king_lying_broken', { size: [2.8, 1.65, 4.2], solid: [box(.78, 1, 1.25, { z: -.72 }), box(.78, .75, 1, { x: .22, z: 1.22, yaw: .13 })], far: 240 });
  P.part('king_seated', { size: [3.5, 5.6, 4], solid: [box(1.35, 1.65, 2, { z: .08 }), box(1, .9, 5, { z: -.6 })], far: 380 });
  P.part('king_headless', { size: [3.6, 3.9, 4.1], solid: [box(1.35, 1.65, 2, { z: .08 }), box(1, .9, 3.8, { z: -.6 }), { r: .5, h: .9, x: 1.75, z: 1.25 }], far: 340 });
  P.part('tomb_wall', { size: [6, 3.1, 2.7], solid: box(3, .46, 3), far: 280 });                       // joins its kind end to end every 6 m; its three niches look to +z
  P.part('tomb_gate', { size: [8.6, 6.8, 3], solid: [box(.98, .92, 5.2, { x: -2.98 }), box(.98, .92, 5.2, { x: 2.98 }), box(3.75, 1, 6.7, { y0: 5.2 })], far: 480 });   // 4 m clear, a car goes through
  P.part('offering_table', { size: [1.7, 1.2, 1.2], solid: box(.78, .46, .95), far: 130 });
  P.part('canopic_jars', { size: [2.5, .95, 1.05], solid: box(1.02, .26, .75), far: 110 });
  P.part('skull_niche_wall', { size: [4.2, 2.75, 1.5], solid: box(2.08, .4, 2.7), far: 220 });            // the skulls look to +z
  P.part('stele_row', { size: [5.6, 2.25, 1.4], solid: box(2.45, .16, 1.7), far: 200 });
  P.part('burial_shaft', { size: [4, .9, 4], solid: box(1.55, 1.55, .6), far: 170, keep: 2.2 });
  P.part('tomb_front', { size: [14, 16, 5.2], solid: [box(7, .95, 16, { z: -1.05 }), box(5.7, .7, 7.4, { z: .6 }), box(.7, 1.9, 15, { x: -6.35 }), box(.7, 1.9, 15, { x: 6.35 })], far: 900, macro: true });   // its back is flat and meant for a cliff (cliff_big, y 0)
  P.part('idol_half', { size: [10.8, 12.2, 7.6], solid: [box(5.2, 3.1, 3.1, { z: -.3 }), box(4.7, .8, 8, { z: -2.6, y0: 3 }), box(3.2, 1.6, 12, { z: -.2, y0: 3 })], far: 800, macro: true });
  P.part('idol_face', { size: [8.4, 3.2, 9.4], solid: [box(3.5, 4, 1.25), box(1.6, 2.6, 3, { y0: 1 })], far: 340 });
  P.part('idol_standing', { size: [4.4, 8, 5.2], solid: [box(1.35, 1.15, .9), box(1.25, .8, 7.9)], far: 520 });
  P.part('quarry_sledge', { size: [1.9, 1.6, 6.3], solid: box(.72, 1.95, 1.55, { z: -.9 }), far: 240 });        // it goes toward +z; the hauling ropes lie before it
  P.part('quarry_rollers', { size: [4, .5, 2.65], solid: box(1.5, 1.15, .28), far: 150 });
  P.part('quarry_crane', { size: [6.8, 9.1, 8.2], solid: [round(.42, 3, { x: -2.2, z: .15 }), round(.42, 3, { x: 2.2, z: .15 }), box(1.95, .2, 1.4, { z: .32, y0: .9 }), box(.75, .7, 1.3, { z: 2.4, yaw: .35 })], far: 620 });
  P.part('quarry_ramp', { size: [7, 3.1, 11], solid: [box(2.6, 2.6, 2.6, { z: -2.6 }), box(2.5, 1.5, 1.1, { z: 1.5 }), box(2.4, 1.2, .45, { z: 4 })], far: 380 });       // rises toward -z: its high end belongs at a cliff_step's foot
  P.part('quarry_scaffold', { size: [5.5, 6.1, 2.5], solid: [-2.6, -.85, .9, 2.6].map(x => round(.12, 2.4, { x, z: .65 })), far: 340 });                    // leans on a face .9 m behind its middle
  P.part('quarry_tools', { size: [1.8, .55, 1.4], solid: box(.65, .4, .32), far: 90, shadow: false });
  P.part('wedge_row', { size: [3.3, .65, 1.8], solid: box(1.4, .5, .45), far: 120 });
  P.part('chip_baskets', { size: [1.5, .8, 1.5], shadow: false, solid: round(.45, .4, { x: -.15 }), far: 110 });
  P.part('chip_heap', { size: [3.2, .95, 2.7], solid: round(.95, .55), far: 190 });
  P.part('quarry_leanto', { size: [4.9, 2.9, 4], far: 280, keep: 2.6, roof: box(2.3, 1.6, 2), solid: [[-2.1, 1.25], [0, 1.25], [2.1, 1.25], [-2.1, -1.35], [2.1, -1.35]].map(([x, z]) => round(.1, 2, { x, z })).concat([box(.85, .23, .42, { x: -.7, z: -.75 })]) });   // open in front (+z); lamp at [.9, 1.85, 1.3]
  return P;
});
