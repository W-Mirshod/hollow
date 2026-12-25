// The Hollow: the people of Helion. The kneeling multitude turned to salt, the dead who did not kneel, and the statues of the
// cult. Shapes: scripts/helion/build/figures.mjs. Fields: see part() in public/plain/world.js.
//
// Every front is +z. The sun is north (-z), so a kneeler stands with yaw PI (and a little to either side of it): whoever
// comes from the south sees its back, and the salt drifted against that back.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const round = (r, h, more) => ({ r, h, ...more }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more });
  const T = (list, make) => { for (const [name, ...rest] of list) P.part(name, make(...rest)); };

  /* ---------- the kneeling multitude ---------- */
  // Rows: 1.5 to 1.8 m from one to the next, 2.2 to 2.6 m from row to row (a survivor walks between the rows, and squeezes
  // through them); lanes of 5 m for a car. Their third level is 40 triangles: hundreds in one picture are fine.
  T([
    // name, size [w, h, d], solid
    ['kneel_a', [1.02, 1.29, 1.13], round(.4, 1.25)],        // upright, both hands open to the sky
    ['kneel_b', [.98, .5, 1.58], box(.36, .62, .45, { z: -.08 })],   // forehead to the ground, arms stretched before it
    ['kneel_c', [1, 1.2, 1.1], round(.4, 1.15)],             // the hood fallen back, a bare face thrown up at the sun
    ['kneel_d', [1.17, .91, 1.19], round(.44, .85)],         // sagging to its left, on one hand
    ['kneel_e', [1, 1.08, 1.15], round(.42, 1.05)],          // both hands over the face
    ['kneel_f', [.96, 1.07, 1.03], round(.4, 1)],            // its head is gone
    ['kneel_g', [1.06, 1.19, 1.07], round(.42, 1.15)],       // only a shell of salt, open at the back
    ['kneel_h', [1.02, 1.07, 1.13], round(.42, 1)],          // eaten away behind, down to its ribs
    ['one_awake', [1, 1.24, 1.08], round(.4, 1.2)]           // kneels like the rest, but looks back over its shoulder: at most one to a block
  ], (size, solid) => ({ size, solid, far: 260, keep: .55 }));
  // Five grown together, the drift behind them (-z): the last of a row, or a row far off. Joins its like every 3 m along x.
  P.part('kneel_row', { size: [3.32, 1.18, 1.82], solid: box(1.5, .5, 1), far: 240 });

  /* ---------- the dead who did not kneel ---------- */
  P.part('dead_sentry', { size: [.92, 2.7, .92], solid: [round(.36, 1.62), round(.06, 2.4, { x: .05, z: .37 })], far: 220, shadow: false });      // asleep on his spear
  P.part('dead_seated', { size: [.98, 1.24, 1.08], solid: box(.38, .42, 1.15, { z: -.04 }), far: 190 });                           // an old man on a block of salt
  P.part('dead_crawl', { size: [1, .54, 2.32], shadow: false, solid: box(.3, .9, .4, { z: -.05 }), far: 170 });                                   // it crawls toward +z: yaw 0 sends it south, away from the sun
  P.part('dead_embrace', { size: [1.74, 1.2, 1.08], solid: box(.62, .36, 1.1), far: 190, shadow: false });                                        // two on their knees, side on to +z
  P.part('dead_heap', { size: [2.66, 2.02, 1.84], solid: [box(1.2, .55, .95, { z: -.2 }), round(.4, 1.75, { x: -.24, z: -.45 })], far: 200 });   // its flat back (-z) goes against a door
  P.part('dead_litter', { size: [1.04, 1.6, 3.6], shadow: false, solid: [round(.36, 1.5, { z: 1.3 }), box(.3, .95, .85, { z: .1 }), round(.42, .5, { z: -1.2 })], far: 210 });   // two porters and what they carried; it goes toward +z

  /* ---------- statues of the cult ---------- */
  P.part('priest_giant', { size: [3.4, 7.5, 3.8], solid: box(1.4, 1.32, 6), far: 560, keep: 2 });       // a veil, a gold sun for a face, its rays through his hands
  P.part('sphinx_veiled', { size: [2.3, 3.15, 5], solid: [box(.92, 2.4, 1.5), box(.5, .55, 3.05, { z: .95 })], far: 400 });         // lies along z and looks toward +z
  P.part('fallen_head', { size: [3.8, 3, 4], solid: [round(1.25, 2.7, { z: -.2 }), round(1.6, .5)], far: 400 });                   // looks toward +z
  P.part('hand_reaching', { size: [1.3, 2.32, 1.14], solid: round(.42, 2.1), far: 320 });               // the palm toward +z
  P.part('plinth_weep', { size: [1.62, 1.1, 1.62], solid: box(.8, .8, 1.1), far: 260 });                // under the kings of the avenue: they sit at y 1.1
  P.part('stele_sun', { size: [1.34, 2.66, .7], solid: box(.52, .2, 2.6), far: 280 });                  // carved on +z
  P.part('idol_small', { size: [.2, .4, .2], far: 60, keep: .12, shadow: false });
  // Seven little suns less one, on a shelf: its back (-z, at z -.15) to a wall, its foot at about 1 to 1.5 m (b.add with y).
  P.part('idol_shelf', { size: [1.72, .62, .46], far: 110, shadow: false });
});
