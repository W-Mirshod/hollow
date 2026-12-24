// The Hollow: Helion, the machines of its story (scripts/helion/build/machines.mjs): the heliostats, the lens and the arms
// over the Sun Altar, the Sun Gate, the gate tower of the Pilgrims' Stair. Metres; every front is +z. PIVOTS says where the
// pieces that move are joined; each row's comment says where its origin is.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const round = (r, h, more) => ({ r, h, ...more }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more }), sides = [-1, 1];

  // How the machines are put together, for the lands and the story alike.
  P.MACHINES = Object.freeze({
    // A heliostat at (x, z): helio_tower at y 0; helio_yoke at y 20, turned about y so that its +z looks where the mirror looks;
    // helio_dish at y 24 with the yoke's yaw and, after it, a tip about x (Euler order YXZ): negative looks up, positive down.
    // It is free from -1.5 (almost straight up) to .35 (its lower edge would meet the pinion beyond). The mirror's glass is at z .3.
    heliostat: Object.freeze({ yoke: 20, dish: 24, up: -1.5, down: .35, crank: .8 }),
    // The altar: arms at x 12.5 (yaw 0) and x -12.5 (yaw PI), ring and glass at y 22, the table on the dais at y 1.1.
    altar: Object.freeze({ arm: 12.5, lens: 22, table: 1.1, hollows: Object.freeze([[-1.12, 2.03, .1], [0, 2.03, .1], [1.12, 2.03, .1]].map(Object.freeze)), flame: 1.35 }),
    // The gate at (0, -440), all on its middle: leaves at x -4.5 (yaw 0) and x 4.5 (yaw PI), z 1.4; to open them inward
    // (north) add up to 1.45 to the first yaw and take as much from the second. The ring at y 37.4, the stair at z -19.5.
    gate: Object.freeze({ hinge: 4.5, door: 1.4, open: 1.45, ring: 37.4, stair: -19.5 })
  });

  /* ---------- the heliostats ---------- */
  // The tower: 5 m at its foot, open ribs from 5.3 to 16.2 m with the bronze shaft in them; y 20 is the race the yoke turns on.
  P.part('helio_tower', { size: [5.6, 20, 5.6], solid: round(2.5, 20), far: 1100, macro: true });
  // The fork: origin on its axis, y 0 on the race. Bearings at x -3.82 and 3.82, y 4, horns of flame to 6.2 m.
  P.part('helio_yoke', { size: [8.6, 6.2, 3.8], far: 1100, macro: true });
  // The mirror, 6.5 m across: the origin is its pivot (its middle), it faces +z; behind it a toothed arc, 2.4 m deep.
  P.part('helio_dish', { size: [7.6, 6.6, 2.9], far: 1100, macro: true, hangs: true });
  P.part('helio_dish_dull', { size: [7.6, 7.6, 3], far: 1100, macro: true, hangs: true });          // the same, blind with salt: until it is turned
  // The crank stands on the ground 4 m and more from the tower's middle. Its block: front +z, where one stands; behind it (-z)
  // the shaft goes into the ground, so turn its back to the tower. What stops one includes the wheel.
  P.part('helio_block', { size: [1.6, 1, 2.3], solid: [round(.8, 1.1), box(.2, .4, .3, { z: -.72 })], far: 170 });
  // The wheel, 1.5 m across, its three bars 2.2 m: origin on its axis at the block's top: add it at y .8 and spin it about y.
  P.part('helio_crank', { size: [1.9, .4, 1.9], far: 170 });

  /* ---------- the Sun Altar ---------- */
  P.part('altar_dais', { size: [15.2, 1.18, 15.2], solid: [round(7, .37), round(6.05, .74), round(5.1, 1.1)], far: 420, shadow: true });   // three round steps; nobody climbs it
  // The black block: it stands on the dais (y 1.1), its top tipped toward the south, so front +z. Three hollows .8 m across, their
  // middles at x -1.12, 0, 1.12, y .93, z .1; the slope they lie in is tipped .56 rad about x.
  P.part('altar_table', { size: [4.6, 1.45, 2.6], solid: box(2, .95, 1.3), far: 260 });
  // An arm of the giant below: origin at its foot, it bends toward -x and holds the ring's edge 5.5 m from its foot, at 22 m.
  P.part('altar_arm', { size: [11, 24.9, 8.4], solid: [round(3.1, .6, { x: .35 }), round(2.5, 7, { x: .7 }), round(1.9, 16, { x: 1.1, y0: 7 })], far: 1100, macro: true });
  // The lens ring, level, its origin in its middle; the hands take hold at x -7 and 7. The glass has the same origin.
  P.part('lens_ring', { size: [14, 3.7, 14], far: 1100, macro: true, hangs: true, shadow: true });
  P.part('lens_glass', { size: [11.7, 1.7, 11.7], far: 700, macro: true, hangs: true, shadow: true });
  P.part('lens_glass_lit', { size: [11.7, 1.7, 11.7], far: 1100, macro: true, hangs: true, shadow: false });         // the same, burning
  P.part('altar_brazier', { size: [1.1, 1.36, 1.1], solid: round(.45, 1.35), far: 190 });            // the flame, and a lamp, at y 1.35
  P.part('altar_embers', { size: [.9, .24, .9], far: 150, shadow: false });                          // its coals alight: at the stand's place, y 1.24, while its lamp burns
  P.part('altar_ray', { size: [1.3, .03, 18], far: 320, keep: .1, shadow: false });                  // bronze and gold in the paving: broad root at z -9 (turn it to the altar), tip at z 9

  /* ---------- the Sun Gate ---------- */
  // The way through is 9 m wide and 20 m high, the doors hang 1.4 m before its middle; the giants stand on plinths in front of either wing.
  P.part('gate_portal', { size: [32.5, 40, 15.4], far: 1500, macro: true, solid: [
    ...sides.flatMap(f => [box(5.25, 3.45, 35, { x: f * 9.75, z: -.55 }), box(1.65, 1.3, 25, { x: f * 6.15, z: 3.5 }), box(3.2, 2.9, 2.5, { x: f * 12.1, z: 5 }), box(2.5, 2.2, 24, { x: f * 12.2, z: 5, y0: 2.5 })]), box(4.5, 4.4, 37, { z: .5, y0: 20 })] });
  P.part('gate_leaf', { size: [4.8, 20, 1.6], solid: box(2.25, .25, 20, { x: 2.25 }), far: 1100, macro: true });   // hinge at x 0, z 0; alike on both sides
  P.part('gate_ring', { size: [17, 17, 5], far: 1500, macro: true });                                // origin at its lowest point; it stands in the cradle at y 37.4
  // The stair up through the parted sea, 9 m between its cheeks: first step at z 15, last at z -15, 12 m up. Only the cheeks are
  // solid: whoever may go up is lifted by the story, y = .4 * (15 - z).
  P.part('gate_stair', { size: [11.6, 18.9, 30.2], far: 700, macro: true, solid: sides.flatMap(f => [box(.6, 7.5, 6, { x: f * 5.03, z: 7.5 }), box(.6, 7.5, 12, { x: f * 5.03, z: -7.5 })]) });

  /* ---------- the Pilgrims' Stair ---------- */
  // The gate tower: its front +z is the city's side (so yaw PI at (0, 436)). The arch is 5 m wide, 6.6 m high; one can stand in
  // it as far back as z 1, where the stair begins and the rockfall lies. Behind it the shell of the stair, broken off, to z -17.
  P.part('arrival_tower', { size: [15.5, 19.4, 27], far: 900, macro: true, roof: box(2.5, 3.6, 6.4, { z: 1.2 }), solid: [
    ...sides.map(f => box(2, 5, 12, { x: f * 4.5 })), box(2.5, 5, 11, { y0: 6.6 }), box(2.5, 2.9, 6.6, { z: -2.05 }), box(3.8, 6.1, 11, { z: -11 }), box(6.5, 1, 15, { z: -4.2, y0: 11 }), round(1.2, .9, { x: 7.8, z: 3 })] });
  // Wall that ran off from it, 9 m long along x, 1.3 m thick, alike on both sides: _a stands 7 m high, _b falls toward its +x end.
  P.part('arrival_wall_a', { size: [10.6, 7.8, 3.6], solid: box(4.5, .75, 6.5), far: 420 });
  P.part('arrival_wall_b', { size: [10.8, 6.2, 4.4], solid: [box(1.6, .75, 5.6, { x: -2.9 }), box(1.3, .75, 3.4, { x: 0 }), box(1.6, .75, 1.2, { x: 2.9 })], far: 420 });
  P.part('arrival_bench', { size: [2.6, .56, .86], solid: box(1.3, .36, .5), far: 170, shadow: false });
  P.part('arrival_lamp', { size: [1.5, 2.65, 1.5], solid: box(.56, .44, 2.6), far: 220 });           // a light in a niche, open toward +z: flame and lamp at y 1.42, z .12
});
