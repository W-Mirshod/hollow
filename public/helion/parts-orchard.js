// The Hollow: the Ash Orchard of Helion, and everything in the city that is cloth, by name: its size, what of it is solid,
// how far off it is drawn. The shapes: scripts/helion/build/orchard.mjs. Fields: part() in public/plain/world.js; and here
//   hooks   [[x, y, z] ...] where something can hang in a tree, in the part's own space (turn and scale it with the tree)
//   lamp    [x, y, z] where a light belongs
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const round = (r, h, x = 0, z = 0) => ({ r, h, x, z }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more });
  // What stands in a ring round (0, 0), r to its middle and t thick, open for `gap` radians on either side of +z: n boxes.
  const ring = (r, t, h, gap, n) => Array.from({ length: n }, (_, k) => { const w = (Math.PI * 2 - 2 * gap) / n, a = gap + (k + .5) * w; return box(Math.tan(w / 2) * r, t / 2, h, { x: Math.sin(a) * r, z: Math.cos(a) * r, yaw: a }); });

  /* ---------- the olives ---------- */
  // The foot of the trunk is the origin. Those that burnt (d, f) burnt on +z: with yaw near 0 that is the south, the side one
  // comes from. Rows want 11 to 14 m from trunk to trunk; olive_young may stand at 6.
  const tree = (name, size, solid, hooks, more) => P.part(name, { size, solid, hooks, far: 330, keep: 1.6, ...more });
  tree('olive_a', [8, 7.4, 4.9], round(.74, 1.9, .06, .04), [[3.6, 3.72, 1.21], [2.89, 3.39, .6], [2.02, 2.97, .03]]);                 // the dancer: one arm up, one out to +x
  tree('olive_b', [10.1, 7.5, 5.4], [box(.42, .85, 2.7, { x: -.99 }), box(.42, .85, 2.7, { x: .99 })], [[-3.87, 4.74, .37], [3.05, 3.55, .42], [-2.14, 3.61, .34]]);   // the gate: one walks through it, along z (1.1 m clear)
  tree('olive_c', [8.3, 6.1, 4.4], round(.72, 1.9, .3, .03), [[5.13, 2.59, .36], [4.22, 2.5, .53], [2.63, 1.96, 1.56]]);              // all its boughs stream to +x: turn every one in a field alike
  tree('olive_d', [5.2, 8.9, 5.2], ring(.93, .5, 2.6, .62, 6), [[-2.77, 5.16, -.56]]);                                                 // the chimney: hollow, open to the sky, its split toward +z; a man fits in
  tree('olive_e', [7.1, 7.3, 6], round(.98, 1.7), [[2.05, 2.8, .16], [-2.2, 2.65, .5]]);                                             // the hand: five bent fingers
  tree('olive_f', [8.9, 6.4, 4.5], [round(.82, 1.9, .34, .02), box(.42, .3, 2, { x: -1.95, z: .28, y0: 1.05 }), box(.72, .27, .95, { x: -3.2, z: .1 }), round(.24, 2, -3.95, 0)], [[2.47, 2.93, .98], [1.52, 2.36, .68]]);   // the kneeler: its elbow is on the ground at x -3.2
  tree('olive_young', [2.7, 3.7, 3.3], round(.24, 1.4), undefined, { far: 260, keep: .8 });
  tree('olive_fallen', [7.4, 3.3, 5.4], [round(1.05, 1.9, -1.9, .1), box(1.45, .5, 1.35, { x: -.1 }), box(.95, .3, .85, { x: 2.1, z: .55, yaw: -.25 })], undefined, { keep: 2.6 });   // its roots at -x, its crown at +x
  tree('olive_stump', [4.6, 1.7, 3.4], round(1.02, 1), undefined, { far: 200, keep: 1.3 });
  tree('olive_charred', [3.6, 5.2, 4.6], round(.76, 2.6, .1, .04), undefined, { lamp: [.1, .55, .95] });                             // still burning inside: an ember lamp (colour 1) at its mouth, toward +z
  // Four metres of fig between the pillars: one walks through them as through a hall. [x, z, radius], the same numbers as in the builder.
  const PILLARS = [[3.4, 2.6, .3], [4.9, -1.2, .34], [2.6, -4.4, .28], [-2.9, -3.9, .33], [-5.2, -.7, .3], [-3.6, 3.7, .36], [.4, 5.6, .28], [6.9, 2.9, .24], [7.3, -3.4, .22], [-7.4, 2.8, .24], [-6.6, -4.6, .22], [-.4, -7.2, .25]];
  P.part('fig_giant', { size: [23.4, 14.9, 21.3], solid: [round(2.15, 5, .1, .05), ...PILLARS.map(([x, z, r]) => round(r * .9 + .06, 5.5, x, z))], far: 560, keep: 9,
    hooks: [[-8.57, 6.79, 3.82], [7.9, 6.22, -3.5], [-7.28, 6.65, -.23], [3.09, 6.62, -6.38], [6.5, 6.21, 2.77], [6.28, 6.04, -2.3], [.8, 6.11, 6.48], [-4.31, 6.36, -4.4], [-4.4, 5.87, 3.48], [4.61, 5.66, 2.5], [-4.71, 5.68, -.74], [.36, 5.84, 4.66]] });

  /* ---------- the keepers' things ---------- */
  // Field walls run along x and join end to end every 6 m; the end piece joins at its -x and closes with a tall stone at +x.
  P.part('orchard_wall', { size: [6.06, 1.14, 1.2], solid: box(3.02, .37, 1.04), far: 230, keep: 3 });
  P.part('orchard_wall_end', { size: [2.36, 1.5, 1.4], solid: [box(.92, .37, 1, { x: -.1 }), box(.28, .34, 1.4, { x: .98 })], far: 230, keep: 1.2 });
  P.part('orchard_wall_gap', { size: [6.06, 1.14, 2.6], solid: [box(.78, .37, .95, { x: -2.24 }), box(.88, .37, .95, { x: 2.14 })], far: 230, keep: 3 });    // 2.7 m clear, fallen stones a hand high in it
  P.part('olive_press', { size: [3, 1.8, 2.6], solid: [round(1.05, .76, -.35, 0), round(.5, 1.7, -.32, .62), round(.42, 1.05, 1.18, -.42), box(.28, .24, .34, { x: .98, z: .5 })], far: 200, keep: 1.6 });
  P.part('olive_baskets', { size: [1.55, 1.1, 1.8], solid: [round(.36, 1.05, -.33, .05), round(.37, .4, .42, -.24)], far: 120, keep: .7 });
  P.part('orchard_ladder', { size: [1, 3.45, 1.25], far: 150, keep: .5 });                                                          // leans toward -z: its top at (0, 3.4, -.58)
  P.part('orchard_shed', { size: [6.1, 4.3, 5.5], solid: [...ring(2, 1.14, 3.4, .5, 8), box(.25, .6, 2.12, { x: -.82, z: 1.98 }), box(.25, .6, 2.12, { x: .82, z: 1.98 }), box(1.1, .6, 3.3, { z: 1.9, y0: 2.1 })],
    roof: [{ hx: 1.3, hz: 1.3, h: 2.6 }, { hx: .55, hz: .6, h: 2.1, z: 1.95 }], far: 380, keep: 3.4, lamp: [-.95, .7, -.8] });         // a hut of dry stone; its door toward +z, 1.1 m wide; the lamp's place is a stone seat inside
  P.part('beehives_clay', { size: [3.1, 1.08, 1.45], solid: box(1.46, .5, 1.05), far: 170, keep: 1.6 });                            // the bees' doors toward +z
  P.part('ash_heap', { size: [2.6, .65, 2.1], far: 130, keep: .9, shadow: false });
  P.part('olive_roots', { size: [3.4, .36, 3.1], far: 100, keep: .5, shadow: false });
  P.part('thorn_bush', { size: [1.45, 1.25, 1.45], far: 130, keep: .6 });
  P.part('dead_reeds', { size: [1.3, 1.75, 1.1], far: 110, keep: .3, shadow: false });
  P.part('vine_trellis', { size: [3.8, 2.4, .95], solid: [round(.09, 1.95, -1.55, .02), round(.09, 1.95, 1.55, .02), round(.13, 1.9, -1, .14), round(.12, 1.9, 1.06, -.1)], far: 200, keep: 1.9 });   // along x; one walks under it

  /* ---------- cloth ---------- */
  // What hangs has its origin where it is tied (all of it lies below y = 0).
  P.part('hang_shroud', { size: [.5, 2.62, .42], far: 200, keep: .3, hangs: true });
  P.part('hang_bells', { size: [.3, 1.76, .3], far: 120, keep: .3, hangs: true, shadow: false });
  P.part('hang_hand', { size: [.18, 1.04, .18], far: 110, keep: .2, hangs: true, shadow: false });
  P.part('veil_gate', { size: [3.8, 9.3, .6], far: 340, keep: .3, hangs: true });                                                   // 3.7 m wide, two halves that part at the foot: one walks through. Hang it with its origin 9 m up or more
  // Along x, tied at (-3, 4.25) and (3, 4.25): the houses stand at x = +-3. Hems at 1.4 to 2.2 m.
  P.part('line_shrouds_6', { size: [6.1, 4.3, .65], far: 230, keep: 0 });
  // Their wall is the plane z = 0; they hang in front of it (+z).
  P.part('sheet_wall', { size: [2.05, 4.03, 1], far: 220, keep: .2 });
  P.part('banner_wall', { size: [1.62, 5.35, .32], far: 260, keep: .2 });
  P.part('banner_pole', { size: [1.65, 6.15, .8], solid: round(.16, 5.4, -.6, 0), far: 280, keep: .6 });                            // the pole at x -.6, the cloth flies to +x
  P.part('tent_pilgrim', { size: [5.3, 2.9, 4.8], solid: [...ring(2.02, .2, 1.3, .36, 8), round(.07, 2.7, .03, -.01)], roof: { hx: 1.45, hz: 1.45, h: 1.7 }, far: 260, keep: 2.5, lamp: [.45, 1.7, .1] });   // its door toward +z, 1.4 m wide
  P.part('tent_collapsed', { size: [4, 1.75, 3.8], solid: [round(.5, 1.2, -.58, .1), round(.4, .5, .75, -.35)], far: 220, keep: 1.8 });
  P.part('bedding_rolls', { size: [1.2, .62, 2.1], solid: box(.5, .36, .58, { z: -.06 }), far: 120, shadow: false, keep: .8 });
  P.part('canopy_poles', { size: [4.2, 3.3, 3.4], solid: [round(.08, 2.9, -1.93, -1.54), round(.08, 2.6, 1.91, -1.5), round(.08, 2.8, 1.87, 1.55), round(.08, 2.7, -1.93, 1.52)], roof: { hx: 1.7, hz: 1.3, h: 2.2 }, far: 240, keep: 2.2, lamp: [0, 2, 0] });
  P.part('cloth_bundles', { size: [1.65, .6, 1.4], shadow: false, solid: [round(.37, .5, -.42, .02), round(.3, .42, .18, .36)], far: 120, keep: .7 });
  P.part('prayer_mat', { size: [.85, .07, 1.65], far: 80, keep: .5, shadow: false });                                               // its half sun toward -z, where the sun is
});
