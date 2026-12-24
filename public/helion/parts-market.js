// The Hollow: the Shadow Market of Helion, by name: stalls, awnings, goods, the great bell, and every lantern and lamp of
// the city. Size, what is solid, how far it is seen. Shapes: scripts/helion/build/market.mjs.
//
// A lamp is two parts. `x` is the dead lamp, dark glass and bronze; `x_lit` is its light alone, at the same origin:
//   b.add('lantern_a', x, z, yaw, 1, y); b.lamp(x, y - .28, z, AMBER, .5, { reach: 8, power: 1, id });
//   b.whileLit(id, 'lantern_a_lit', x, z, yaw, 1, y);      the same x, z, yaw, scale, y and tilt, or the two part in the wind
// AMBER is [1, .55, .2]. `flame` in a row's comment: x, y, z of the lamp from the part's own origin (turn x and z with the
// yaw), its size, reach and power. Keep to them: the world draws a true flame at that point (21 cm times the root of the
// size, its foot 5.5 cm under the point), and a few centimetres off it burns in the empty air beside the glass.
//
// What hangs (hangs: true) has its origin where it is tied: y is the height of the hook, or of the ropes' ends on the walls.
// What goes on a wall has the wall's face at its z = 0 and stands out toward +z. Everything else: foot at y = 0, front +z.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const box = (hx, hz, h, more) => ({ hx, hz, h, ...more }), post = (r, h, x = 0, z = 0) => ({ r, h, x, z });
  // The dead lamp and its light, which casts no shadow, is not solid and is seen a little farther.
  const lamp = (name, def, lit) => { P.part(name, def); P.part(name + '_lit', { size: lit, far: def.far * 1.25, hangs: def.hangs, keep: .1, shadow: false }); };
  const four = (x, z, r, h) => [post(r, h, -x, z), post(r, h, x, z), post(r, h, -x, -z), post(r, h, x, -z)];

  /* ---------- lanterns and lamps ---------- */
  lamp('lantern_a', { size: [.32, .46, .32], far: 150, hangs: true, keep: .2, shadow: false }, [.24, .42, .24]);        // flame 0, -.28, 0; size .5, reach 8, power 1
  lamp('lantern_b', { size: [.5, .82, .5], far: 210, shadow: false, hangs: true, keep: .3 }, [.46, .67, .46]);                         // flame 0, -.51, 0; size 1, reach 11, power 1.5
  lamp('lantern_post', { size: [.96, 3.44, .94], solid: [box(.31, .31, .5), post(.17, 3.3)], far: 260, keep: .5 }, [.48, 3.2, .48]);   // flame 0, 2.87, 0; size 1, reach 13, power 1.6
  lamp('lantern_wall', { size: [.4, .5, .68], far: 150, hangs: true, keep: .2, shadow: false }, [.22, .46, .3]);         // its hook's height is y: hang it at 2.6 to 3. flame 0, -.35, .51; size .5, reach 8, power 1
  lamp('lantern_string_6', { size: [6.1, 1.12, .3], far: 190, hangs: true, keep: .3, shadow: false }, [5, 1.06, .3]);    // from wall to wall along x, 6 m; five small ones. flame -.09, -.81, 0 (in the middle one); size .2, reach 9, power 1.2
  lamp('lantern_string_9', { size: [9.1, 1.4, .3], far: 210, hangs: true, keep: .3, shadow: false }, [8, 1.34, .3]);     // 9 m; seven small ones. two flames, -2.48, -.82, 0 and 2.6, -1, 0; size .2, reach 9, power 1.1
  lamp('brazier', { size: [1.04, 1.22, 1.04], solid: post(.46, 1.15), far: 200, keep: .7 }, [.84, 1.42, .84]);           // embers and a low fire. flame 0, 1.2, 0; size 2, reach 11, power 1.6, colour [1, .45, .14]
  lamp('oil_lamps', { size: [1.3, .24, .7], far: 90, keep: .5, shadow: false }, [.55, .32, .2]);                        // clay lamps on a step of their own, or put on a wall's step. flame -.19, .28, .06; size .2, reach 5, power .6
  lamp('salt_candles', { size: [1.06, .52, .92], far: 110, keep: .6, shadow: false }, [.64, .58, .44]);                 // flame .03, .57, -.01; size .25, reach 7, power .9
  lamp('stall_lanterns', { size: [3.64, 2.72, 2.24], solid: [box(1.42, .33, .82, { z: .3 }), ...four(1.42, .88, .06, 2.5)], far: 260 }, [2.6, 2.4, 1.3]);   // the lantern seller, hung full. flame -.36, 1.82, .7; size .5, reach 12, power 2

  /* ---------- stalls: 3 x 2 m, front +z; set them 4 m apart along a lane and one walks between ---------- */
  P.part('stall_jars', { size: [3.8, 2.64, 2.36], solid: [box(1.46, .34, .95, { z: .56 }), box(.32, .5, 1.1, { x: -1.14, z: -.38 }), box(.98, .2, 1, { x: .46, z: -.8 }), ...four(1.43, .93, .06, 2.3)], far: 260 });   // a cookshop: a counter with four jars sunk in it; one may stand behind it
  P.part('stall_cloth', { size: [3.6, 2.5, 2.8], solid: [box(1.47, .92, .5), box(1.35, .1, 2.4, { z: -.37, y0: .5 })], far: 260 });                      // a stage of boards and a ridge hung with cloth
  P.part('stall_bones', { size: [3.3, 2.8, 2.4], solid: [box(1.34, .38, .88, { z: .47 }), box(1, .2, 1.3, { x: -.15, z: -.66 }), ...four(1.38, .86, .09, 2.2)], far: 260 });   // under four ribs
  P.part('stall_spice', { size: [3.8, 2.32, 2.34], solid: [box(1.42, .46, .7, { z: .4 }), box(1.42, .25, 1.15, { z: -.3 }), ...four(1.4, .93, .06, 2)], far: 260 });          // three steps of trays, every cone gone to salt
  P.part('stall_crushed', { size: [3.8, 2.4, 2.6], solid: [box(1.2, .5, .75, { x: -.1, z: .05 }), post(.07, 2.2, -1.36, -.84), post(.07, .9, 1.2, -.72)], far: 240 });

  /* ---------- over the lanes ---------- */
  P.part('awning_6', { size: [6.14, 1.64, 4.7], far: 280, hangs: true, keep: .3, shadow: true });     // from wall to wall along x (6 m), 4.6 m of the lane; its belly hangs 1.6 m down: tie it at 4.4 and more
  P.part('awning_9', { size: [9.14, 3.96, 7.2], far: 320, hangs: true, keep: .3, shadow: true });     // 9 m; the corner at +x +z has torn off and hangs 3.9 m down: tie it at 5.4 and more
  P.part('rag_rope_6', { size: [6.12, 1.16, 1.04], far: 170, hangs: true, keep: .3, shadow: false });  // two ropes with rags and tin suns, 6 m
  P.part('reed_roof', { size: [4.3, 2.9, 6.16], solid: [...four(1.84, 2.8, .07, 2.7), post(.07, 2.7, -1.84), post(.07, 2.7, 1.84)], far: 260, keep: 2 });   // reed mats on six poles over a lane that runs along z; 2.5 m clear under it; joins the next one end to end every 6 m

  /* ---------- goods ---------- */
  P.part('amphora', { size: [.62, 1.05, .6], solid: post(.2, .95), far: 130 });
  P.part('amphora_broken', { size: [1.2, .42, .8], far: 100, keep: .5 });
  P.part('amphora_rack', { size: [2.44, 1.05, .8], solid: box(1.06, .28, 1), far: 170 });
  P.part('bales', { size: [2.4, 1.1, 1.3], solid: [box(.98, .36, .58), box(.44, .3, 1.04, { x: -.12, yaw: .38 })], far: 180, shadow: false });
  P.part('baskets', { size: [2, .66, 1.6], shadow: false, solid: box(.62, .34, .4, { x: -.1, z: -.08 }), far: 110 });
  P.part('birdcage', { size: [.5, .65, .46], solid: post(.21, .6), far: 90, shadow: false });
  P.part('cage_man', { size: [1.1, 2.95, 1.1], solid: { r: .4, y0: -2.55, h: -.4 }, far: 220, hangs: true, keep: .7, shadow: true });   // empty, as tall as a man: hang it at 5 m over a lane, or at 3 to look into it
  P.part('rugs', { size: [2.36, .64, 1.5], shadow: false, solid: box(.95, .5, .5), far: 150 });
  P.part('scales', { size: [.8, .66, .4], far: 80, keep: .4, shadow: false });
  P.part('crates', { size: [2.1, 1.04, 1.2], solid: [box(.84, .34, .54), box(.32, .26, 1, { x: -.36, yaw: .42 })], far: 170 });
  P.part('market_cart', { size: [2, 1.34, 3.18], solid: [box(.72, .95, 1.25, { z: -.42 }), box(.45, .62, .5, { z: 1.05 })], far: 220 });     // two wheels, its shafts on the ground toward +z
  P.part('handcart_over', { size: [2.1, 1.32, 2.2], solid: box(.45, .62, 1, { x: -.1, z: -.3, yaw: .5 }), far: 170 });

  /* ---------- on the floor of the market, and on its walls ---------- */
  P.part('canopy_fallen', { size: [4.56, 1.08, 3.48], solid: box(.5, .45, .8, { x: -.72, z: -.25 }), far: 200, keep: 1.8 });
  P.part('jars_spilled', { size: [2.1, .7, 2.1], shadow: false, solid: box(.62, .3, .5, { z: -.2 }), far: 120 });
  P.part('changer_table', { size: [1.9, 1.2, 1.66], solid: box(.68, .32, .66), far: 130, shadow: false });
  P.part('sign_sun', { size: [.16, .98, .93], far: 150, hangs: true, keep: .2, shadow: false });       // on a wall, at 3 m and more: a sun that looks both ways along the lane

  /* ---------- Bell Square ---------- */
  // The bell hangs in its frame at (0, 5.2, 0) and is a part of its own so that it can swing: about its origin, toward +z and -z.
  P.part('bell_frame', { size: [6.6, 7.02, 3.96], solid: [...[-1, 1].flatMap(f => [-1, 1].map(e => box(.5, .4, 2.3, { x: 2.2 * f, z: 1.16 * e }))), ...[-1, 1].map(f => box(.52, 1.1, 5, { x: 2.2 * f, y0: 2.3 })), box(3.1, .5, 5.7, { y0: 5.05 })], far: 520 });   // one walks under the bell along z, and through either trestle along x
  P.part('bell_great', { size: [2.62, 3.3, 2.62], solid: { r: 1.15, y0: -3, h: -.3 }, far: 520, hangs: true, keep: 1.3, shadow: true });   // its lip 2.1 m over the ground, cracked toward +z +x
  return P;
});
