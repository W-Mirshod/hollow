// The Hollow: the rows of the Dead Reef and of everything salt grew into (scripts/helion/build/reef.mjs makes the shapes).
// Fields: see part() in public/plain/world.js. A part's front is +z. North, where the wind and the sea came from, is -z.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const round = (r, h, more) => ({ r, h, ...more }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more });

  /* ---------- the Dead Reef ---------- */
  P.part('coral_head', { size: [2.4, 2.1, 2.4], solid: round(1.08, 2), far: 260 });
  P.part('coral_head_face', { size: [2.6, 2.2, 2.6], solid: round(1.12, 2.05), far: 260 });            // looks toward +z. Once or twice in the world, not more
  P.part('coral_knob', { size: [1.3, .85, 1.2], solid: round(.5, .7), far: 130 });
  P.part('coral_head_big', { size: [5, 3.8, 4.9], solid: [round(1.45, 3.6, { z: -.8 }), box(2.1, 1.9, 3.5, { y0: 2 })], far: 360, keep: 2.5 });   // hollow under its rim toward +z: one stands there, 2 m clear
  P.part('coral_table', { size: [4.2, 3.2, 4.2], solid: [round(.42, 2.2), box(1.55, 1.55, 2.6, { y0: 2.05 })], far: 280, keep: 2 });              // one walks under it
  P.part('coral_stag', { size: [2.6, 2, 2.6], solid: round(.95, 1.6), far: 220 });
  P.part('coral_sprig', { size: [.95, .75, .95], far: 90, keep: .3 });
  P.part('coral_fan', { size: [3.6, 3, .9], solid: box(1.35, .16, 2.8, { y0: .4 }), far: 230, keep: .6 });              // stands across the wind: its flat sides look to +z and -z
  P.part('coral_tubes', { size: [2.6, 3.5, 2.4], solid: round(.95, 2.6), far: 280 });
  P.part('sponge_barrels', { size: [2.7, 1.6, 2.6], solid: [round(.62, 1.5, { x: -.4, z: -.15 }), round(.46, 1, { x: .8, z: .28 }), round(.32, .55, { x: .05, z: .85 })], far: 200 });
  P.part('sponge_mouth', { size: [2.2, 1.6, 1.9], solid: box(.95, .75, 1.4), far: 200 });              // looks toward +z. Seldom
  P.part('clam', { size: [1.9, 1.2, 1.7], solid: box(.8, .6, 1), far: 180 });                           // both open along x: lips toward +z and -z, dark between them
  P.part('clam_shut', { size: [1.9, 1.2, 1.3], solid: box(.8, .42, 1.05), far: 180 });
  // The reef's own wall runs along x and joins its own kind end to end, 8 m apart, turned about or not. A doorway at x -1.35,
  // 1.35 m wide and 2.2 high; a window at the height of the eyes at x 1.75.
  P.part('reef_wall', { size: [8, 4.6, 2.8], far: 340, keep: 1.4, solid: [box(1.0, .95, 3.7, { x: -3 }), box(.7, .75, 3.6, { x: -1.35, y0: 2.3 }), box(1.0, 1, 3.9, { x: .35 }), box(.48, .95, 1.12, { x: 1.8 }), box(.48, .8, 3.8, { x: 1.8, y0: 1.95 }), box(.88, .95, 3.7, { x: 3.12 })] });
  P.part('reef_wall_end', { size: [7.8, 3.8, 2.2], far: 320, keep: 1.4, solid: [box(1.6, .85, 3, { x: -2.4 }), box(1.1, .8, 1.4, { x: .3 }), round(.6, 1.4, { x: 2.8 })] });              // joins at x -4, runs out toward +x
  P.part('reef_arch', { size: [7.4, 5.3, 2.6], far: 380, keep: 3.4, solid: [box(.7, .95, 3.4, { x: -2.95 }), box(.7, .95, 3.2, { x: 2.95 }), box(3, .7, 5, { y0: 3.3 })] });       // 4.2 m clear, 3 m high: a pickup drives through along z
  P.part('reef_rubble', { size: [2.3, .7, 2], far: 110, keep: .5 });
  P.part('shells', { size: [1.8, .4, 1.5], far: 60, keep: .4, shadow: false });
  P.part('starfish', { size: [1.6, .15, 1.1], far: 60, keep: .4, shadow: false });
  P.part('urchins', { size: [2.4, .65, 2.1], far: 80, keep: .5, shadow: false });
  P.part('sea_lily', { size: [1.75, 3, 1.4], solid: round(.3, 2), far: 170 });
  P.part('whale_rib', { size: [3.6, 5.2, 1.5], solid: round(.3, 3.6, { x: -1.1 }), far: 340, keep: .7 });      // stands at x -.95 and bows out toward +x, over a man's head
  P.part('whale_hand', { size: [4.3, 4.6, 3.4], solid: [round(.27, 2.8, { x: -1.45, z: -.5 }), round(.28, 3.6, { x: -.5, z: -.95 }), round(.28, 4, { x: .45, z: -.98 }), round(.27, 3.2, { x: 1.42, z: -.62 }), round(.22, 1.9, { x: 2.0, z: .75 })], far: 340, keep: 1.8 });   // it closes toward +z. Seldom
  P.part('whale_spine', { size: [9.6, 1.6, 2.3], solid: [box(2.2, .42, .8, { x: 2.2, z: .2, yaw: .12 }), box(2.2, .36, .6, { x: -2.2, z: -.05, yaw: -.12 })], far: 220, keep: 1.6 });    // lies along x, the tail toward -x
  P.part('whale_skull', { size: [3.6, 1.9, 5.1], solid: [box(1.05, .95, 1.75, { z: -1.5 }), box(.4, 1.3, 1.3, { z: .8 }), box(.25, 1.9, .5, { x: -1.75, z: .4 }), box(.25, 1.9, .5, { x: 1.75, z: .4 })], far: 300, keep: 2.2 });   // its beak toward +z

  /* ---------- salt ---------- */
  P.part('salt_cone', { size: [2.5, 1.3, 2.5], solid: round(.85, .9), far: 230 });
  P.part('salt_cone_row', { size: [10.8, 1.4, 2.7], solid: [round(.82, .9, { x: -4.1, z: .1 }), round(.88, .95, { x: -1.4, z: -.1 }), round(.55, .6, { x: 1.35, z: .1 }), round(.84, .9, { x: 4.05 })], far: 260, keep: 2.4 });   // along x, 2.7 m apart
  P.part('salt_polygons_a', { size: [5.8, .16, 6.5], far: 110, keep: .6, shadow: false });              // seams in the crust; pieces may lie across one another
  P.part('salt_polygons_b', { size: [5.7, .16, 6.6], far: 110, keep: .6, shadow: false });
  P.part('brine_rim', { size: [5, .26, 5], far: 170, keep: 2.6, shadow: false });                       // paint the ground's water into it, r 1.9; highest toward +z
  P.part('salt_bank', { size: [7.6, 1.25, 2.1], solid: box(2.6, .4, .9, { z: -.75 }), far: 230, keep: .8 });   // lies along x, its upright back at z -1.15 against a wall, sloping to +z
  P.part('salt_drift_small', { size: [2.6, .55, 1.2], shadow: false, far: 110, keep: .4 });                            // the same, small: its back at z -.55
  P.part('salt_mushroom', { size: [1.55, 1.6, 1.45], solid: [round(.34, 1.1), round(.66, 1.55, { y0: .95 })], far: 190 });
  P.part('salt_boulder', { size: [1.8, 1.05, 1.5], solid: round(.68, .85), far: 170 });
  P.part('salt_pillar_a', { size: [2.8, 4.8, 2.6], solid: round(.85, 4.4), far: 340 });                 // looks toward +z
  P.part('salt_pillar_b', { size: [4, 6.9, 3.2], solid: [round(1.0, 6.5, { x: .3 }), round(.7, 4, { x: -.8, z: .25 })], far: 380 });
  P.part('salt_thorns_low', { size: [1.6, 1, 1.9], far: 130, keep: .7 });                               // blown toward +z: yaw 0, or a little either way
  P.part('salt_thorns', { size: [2.9, 2, 3.5], solid: box(.85, .9, .9, { z: -.3 }), far: 230, keep: 1.4 });
  P.part('salt_tree', { size: [1.7, 1.6, 1.7], solid: round(.2, 1), far: 160, keep: .7 });
  P.part('salt_curtain', { size: [2.5, 2.3, .4], far: 190, keep: .3, hangs: true });                    // its origin is the edge it hangs from, along x

  /* ---------- the salt workers' things ---------- */
  P.part('pan_edge', { size: [8, .45, 1], far: 170, keep: .5, shadow: false });                         // one side of a pan, along x, joins end to end; driven and stepped over
  P.part('salt_sluice', { size: [3.6, 1.9, 1.3], solid: box(.9, .15, 1.6), far: 190 });               // the gate between two pans, set in a line of pan_edge (it takes 3.2 m of it)
  P.part('windpump', { size: [4.6, 9, 4.8], far: 420, keep: 1.9, solid: [...[-1, 1].flatMap(i => [-1, 1].map(j => round(.24, 6.5, { x: i * 1.2, z: j * 1.2 }))), round(.28, 1, {}), box(.7, .7, 7.2, { y0: 6 })] });   // sails toward +z; one walks between its legs
  P.part('salt_tools', { size: [2, 1.75, 1.7], solid: round(.4, .5), far: 120, keep: .8 });
  P.part('salt_blocks', { size: [2.1, 1, 1.5], solid: box(.68, .7, .85, { x: -.1 }), far: 150 });
  P.part('salt_walk', { size: [1.6, .38, 4], far: 130, keep: .1 });                                    // along z, joins end to end; only there to see, the ground is flat
  return P;
});
