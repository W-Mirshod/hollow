// The Hollow: remains and small things of Helion, by name: rubble, bones, what pilgrims carried, what the sea left, what the
// last living put up, small horrors. Size, what is solid, how far it is seen. Shapes: scripts/helion/build/remains.mjs.
//
// They are made to lie about in hundreds, turned any way and scaled .8 to 1.25, on every ground: most bring a low skirt of
// salt of their own, so put them on the ground (y 0) and not into it. What needs a wall or has a front says so in its row;
// the wall is then on its -z side, and its row gives the z of the wall's face, from the part's own middle.
// What is under knee height is not solid: one walks through it. Do not set such a thing where a road is narrowest.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const box = (hx, hz, h, more) => ({ hx, hz, h, ...more }), post = (r, h, x = 0, z = 0) => ({ r, h, x, z });
  // Small flames, cut from the candles as the market's lamps are: `x` is dead, `x_lit` its fire alone, at the same place:
  //   b.add('votives_a', x, z, yaw, s, y); b.lamp(x + fx, y + fy, z + fz, AMBER, .12, { reach, power, id }); b.whileLit(id, 'votives_a_lit', x, z, yaw, s, y);
  // (turn fx and fz with the yaw; AMBER is [1, .55, .2])
  const lamp = (name, def, lit) => { P.part(name, def); P.part(name + '_lit', { size: lit, far: def.far * 1.25, keep: .1, shadow: false }); };

  /* ---------- rubble ---------- */
  P.part('rubble_s', { size: [1.15, .44, 1.02], solid: post(.3, .35), far: 100, shadow: false });
  P.part('rubble_m', { size: [2.02, .79, 1.73], solid: post(.58, .6, .05, -.05), far: 160, shadow: false });
  P.part('rubble_l', { size: [3.47, 1.3, 3.38], solid: [post(1.1, 1, -.05, .2), box(.5, .4, .5, { x: -1.25, z: .1 }), box(.35, .5, .6, { x: 1.2 })], far: 240 });
  P.part('rubble_corner', { size: [2.1, 1.54, 2.2], solid: [box(.42, .62, 1.2, { x: -.58, z: -.4 }), box(.4, .42, .6, { x: .22, z: -.35 }), box(.32, .26, .6, { x: -.6, z: .45 })], far: 200 });   // fills the angle of two walls, one on its -x side, one on its -z side; the corner is at (-1.1, -1.1)
  P.part('marble_scatter', { size: [3.44, .32, 3.22], shadow: false, far: 140 });                                    // flat: under walls that lost their slabs, on squares
  P.part('tile_shards', { size: [1.24, .18, 1.38], far: 90, shadow: false });                         // under the eaves
  P.part('stair_broken', { size: [1.86, .84, 1.6], solid: [box(.4, .36, .75, { x: -.32, z: -.35 }), box(.5, .3, .4, { x: -.4, z: .35 }), box(.32, .5, .42, { x: .6, z: -.1 })], far: 170 });   // its steps climb toward -z and end in the air
  P.part('lintel_fallen', { size: [2.7, .59, 1.17], solid: box(1.25, .27, .5, { yaw: -.2 }), far: 180 });   // along x, broken in the middle, a word of the city's signs on it; before a door that lost it
  P.part('wall_stump', { size: [2.46, 1.45, 1.31], solid: [box(.55, .32, 1.3, { x: -.55, z: -.05 }), box(.5, .32, .8, { x: .55, z: -.05 })], far: 210 });    // along x, .5 m thick, higher at -x: two or three in one line, 2.4 m apart, are a house that was
  P.part('blocks_loose', { size: [2.24, .8, 1.97], solid: [box(.42, .38, .75, { x: -.5 }), box(.42, .38, .48, { x: .45, z: -.35 }), box(.4, .36, .55, { x: .6, z: .45 }), box(.28, .32, .35, { x: -.4, z: .62 })], far: 170 });

  /* ---------- bones ---------- */
  P.part('skull', { size: [.27, .24, .28], far: 60, shadow: false });                                 // looks +z; may stand on steps and ledges
  P.part('skulls_three', { size: [.69, .24, .52], far: 80, shadow: false });
  P.part('skeleton_lying', { size: [1.05, .27, 2.11], far: 130 });                                    // on its back in the salt, its head at -z, a hand on its eyes
  P.part('skeleton_sitting', { size: [.83, .88, 1.15], solid: post(.3, .8, 0, -.2), far: 130, shadow: false });      // its back to a wall: the wall's face at z -.42. A small gold sun lies in its lap
  P.part('bone_heap', { size: [1.97, .53, 1.79], shadow: false, solid: box(.5, .36, .4, { z: -.05 }), far: 160 });
  P.part('bone_drift', { size: [4.3, .74, 1.59], solid: box(1.95, .28, .55, { z: -.32 }), far: 220 }); // blown along the foot of a wall: the wall's face at z -.55. One every 3.8 m makes a long one
  P.part('ox_skull', { size: [1.01, .53, .76], far: 120, shadow: true });                             // looks +z
  P.part('ribcage', { size: [.94, .8, 1.89], solid: box(.36, .75, .6), far: 150 });                   // of a beast, half in the ground, along z

  /* ---------- what pilgrims carried ---------- */
  P.part('sandals', { size: [.4, .07, .46], far: 50, shadow: false });                                // a pair, their heels at -z: before doors, beside water, at the edge of things
  P.part('sandal_pile', { size: [2.54, .74, 2.16], shadow: false, solid: post(.72, .5), far: 190 });                 // at the gates and temple doors, where all took them off
  P.part('staffs', { size: [1.07, 1.92, .75], shadow: false, solid: box(.45, .14, 1.6, { z: -.16 }), far: 150 });    // lean on a wall: its face at z -.26
  P.part('satchel', { size: [.58, .21, .46], far: 70, shadow: false });
  P.part('begging_bowls', { size: [.61, .22, .63], far: 70, shadow: false });
  P.part('sun_string', { size: [1.16, .04, .44], far: 70, shadow: false });                           // small discs on a cord, dropped; also on steps
  P.part('litter', { size: [1.02, .24, 2.4], far: 140 });                                             // a stretcher, along z
  P.part('lyre_broken', { size: [.47, .2, .76], far: 70, shadow: false });
  P.part('water_skins', { size: [.76, .49, .7], far: 90 });
  P.part('altar_folding', { size: [.78, .63, .56], solid: box(.34, .18, .55, { z: -.05 }), far: 110 }); // three leaves with a gilt sun, front +z; votives_b fits before it at z .45
  lamp('votives_a', { size: [.54, .22, .54], far: 90, keep: .2, shadow: false }, [.36, .2, .35]);     // nine candles in a round. flame .03, .255, -.11; size .12, reach 4.5, power .55
  lamp('votives_b', { size: [1.18, .26, .47], far: 100, keep: .2, shadow: false }, [1.15, .25, .28]); // thirteen in a row along x, front +z. flame 0, .295, 0; size .14, reach 5.5, power .7
  P.part('salt_fruit', { size: [.52, .2, .49], far: 70, shadow: false });                             // a dish of figs and pomegranates that are salt; also on tables (y of the table's top)
  lamp('clay_lamps', { size: [.45, .06, .46], far: 60, keep: .2, shadow: false }, [.38, .05, .35]);   // five oil lamps no longer than a hand, for floors, steps and sills. flame .02, .09, .075; size .08, reach 3.5, power .45
  P.part('mask_gold', { size: [.31, .11, .43], far: 80, shadow: false });                             // of gold leaf, face up, its chin at +z
  P.part('shears', { size: [.23, .03, .33], far: 45, shadow: false });
  P.part('hair_braids', { size: [1.06, .21, .91], far: 90, shadow: false });                          // cut off and thrown together; the shears lie well beside it

  /* ---------- what the sea left ---------- */
  P.part('driftwood', { size: [2.49, .59, .87], shadow: false, solid: box(.95, .17, .38), far: 170 });               // along x
  P.part('wrack_planks', { size: [2.52, .39, 1.61], shadow: false, far: 150 });                                      // of a boat's side, along x
  P.part('nets_dried', { size: [2.09, .47, 1.89], solid: box(.5, .38, .35, { x: -.15, z: -.1 }), far: 150 });
  P.part('rope_coil', { size: [.93, .21, 1.2], far: 90, shadow: false });
  P.part('fish_bones', { size: [1.04, .09, .61], far: 90, shadow: false });                           // its head at +x
  P.part('fish_shoal', { size: [1.45, .12, 1.16], far: 90, shadow: false });                          // all face +x: keep the yaw of neighbours near one another
  P.part('fish_mummy', { size: [1.31, .76, 3.3], solid: [box(.24, .95, .65, { x: .06, z: .35 }), box(.12, .5, .5, { x: -.08, z: -1 })], far: 210 });   // three metres of something, its open mouth at +z
  P.part('kelp_dried', { size: [2.51, .11, 1.28], far: 110, shadow: false });                         // combed along x by the last wave: one yaw for a whole beach
  P.part('glass_floats', { size: [.66, .31, .63], far: 80, shadow: false });
  P.part('sea_bottles', { size: [.79, .31, .48], far: 70, shadow: false });
  P.part('iron_drum', { size: [1.07, .91, .95], solid: post(.31, .88), far: 160 });
  P.part('iron_drum_lying', { size: [1.38, .66, .99], solid: box(.44, .28, .55), far: 150 });         // along x, its open mouth at +x
  P.part('sea_crate', { size: [1.65, .94, 1.49], solid: box(.63, .45, .86), far: 180 });              // its burst side is +z
  P.part('life_ring', { size: [.88, .23, .87], far: 110, shadow: true });
  P.part('posts_blank', { size: [4.27, 1.39, .6], solid: [1.28, 1.1, 1.34, .55, 1.2].map((h, k) => post(.08, h, -1.9 + k * .95)), far: 190 });   // five in a line along x, their empty plates toward +z; set the next five 4.75 m on
  P.part('cable_drum', { size: [1.53, 1.53, 1.62], solid: box(.56, .6, 1.4), far: 220 });             // it rolls along z
  P.part('pipe_length', { size: [4.24, .76, 1.26], solid: box(2.08, .28, .6), far: 220 });            // along x; two in one line, 4.1 m apart, are a pipeline
  P.part('car_sunk', { size: [3.14, 1.55, 5.7], solid: [box(.86, .5, .72, { z: -1.6 }), box(.84, .95, 1.22, { x: .04, z: -.2 }), box(.78, .72, .5, { z: 1.4 })], far: 280 });   // its nose, +z, is under the salt; 1.2 m stand out of it
  P.part('car_turned', { size: [2.75, 1.36, 5.7], solid: box(.88, 2.15, 1.15), far: 280 });           // on its roof, front +z

  /* ---------- by the hands of whoever was left ---------- */
  P.part('robe_warning', { size: [.78, 2.3, .8], solid: post(.24, 1.9, .06), far: 240 });             // nobody is in it. Faces +z, leans to +x; sways a little
  P.part('salt_cairns', { size: [1.6, 1.01, 1.31], solid: [post(.3, .95, -.27), post(.18, .5, .42, .22), post(.18, .55, .32, -.36)], far: 160 });
  P.part('sun_warning', { size: [1.47, 1.39, 1.12], solid: box(.54, .26, 1.3, { z: -.27 }), far: 220 });   // a sun in red on a slab, front +z: turn it toward whoever comes
  P.part('barricade_doors', { size: [4.34, 1.89, 1.82], solid: [box(2.05, .24, 1.5), box(1.85, .2, .5, { z: -.35 }), box(.8, .2, .65, { x: -.4, z: .5 })], far: 280 });   // 4 m across a lane, whole: nobody gets through. Front (the side of the dead) +z
  P.part('barricade_sacks', { size: [3.6, .74, 1.69], solid: [box(1.4, .33, .6, { x: .1, z: .08 }), box(.3, .22, .4, { x: 1.4, z: -.35 })], far: 220 });   // waist high to one who kneels; front +z
  P.part('survivor_camp', { size: [2.1, .47, 2.2], solid: box(.3, .2, .42, { x: .72, z: -.65 }), far: 150 });   // bedroll, dead fire, pack. A cache: b.loot at (.1, .1) from its middle, between bed and fire
  P.part('city_chest', { size: [1.28, .64, 1.04], solid: box(.5, .29, .6), far: 150 });               // front +z
  P.part('city_chest_open', { size: [1.28, .8, 1.14], solid: box(.5, .29, .43), far: 150, shadow: false });          // the same chest at the same place, open, lined with red: loot stands at its middle, .25 m up, or before it at z .75

  /* ---------- small horrors: one to a place, never on a road ---------- */
  P.part('teeth_ledge', { size: [1, .3, .49], solid: box(.48, .12, .28), far: 80 });                  // real ones, set in plaster; front +z, its back (z -.13) to a wall, or on a step
  P.part('bell_heap', { size: [.95, .35, .89], far: 100, shadow: false });                             // hand bells without clappers
  P.part('eye_pebbles', { size: [.74, .09, .74], far: 60, shadow: false });                           // painted; all look up
  P.part('wrapped_long', { size: [1.11, .41, 3.85], far: 170, shadow: true });                        // tied like the dead, too long, bent where nobody bends; along z, its head at -z
  return P;
});
