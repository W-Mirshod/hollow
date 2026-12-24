// The Hollow: the shapes of Helion's wonders far out (scripts/helion/build/wonders.mjs makes them, landmarks-wonders.js
// puts them down). Feet at y = 0, fronts toward +z. `macro` ones are seen from kilometres.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, tan, PI } = Math, round = (r, h, x = 0, z = 0, more) => ({ r, h, x, z, ...more }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more }), sides = [-1, 1];
  // A round wall of n boxes, `r` metres to its middle line, open toward +z by `door` radians on either hand.
  const wall = (r, thick, h, n, door) => Array.from({ length: n }, (_, i) => { const w = (PI - door) / n, a = door + w + i * 2 * w; return box(r * tan(w) + .05, thick, h, { x: sin(a) * r, z: cos(a) * r, yaw: a }); });

  P.part('wonder_block', { size: [1.7, .85, 1.1], solid: box(.78, .5, .82), far: 200 });             // a cut stone fallen out of something great
  P.part('wonder_bowl', { size: [.9, .97, .9], solid: round(.3, .95), far: 190 });                    // a bronze bowl of embers; lamp at [0, 1.02, 0]

  /* ---------- 1. the Pharos ---------- */
  // The crack is a door 1.9 m wide in the south (+z), 1.6 m in the north; the shaft inside is 8.6 m across, open to the ember.
  P.part('pharos_tower', { size: [21.6, 46.4, 21], far: 2400, macro: true, roof: box(4.4, 4.4, 16), solid: [
    ...sides.flatMap(f => [box(1.6, 7.3, 19.6, { x: f * 5.9 }), box(3.15, 1.55, 19.6, { x: f * 4.15, z: 5.85 }), box(3.2, 1.55, 19.6, { x: f * 4.05, z: -5.85 }), ...sides.map(q => box(1.1, .7, 19.6, { x: f * 3.8, z: q * 3.8, yaw: f * q * PI / 4 }))]),
    { r: 4.9, h: 33.6, y0: 19.6 }, { r: 3, h: 40, y0: 33.6 }] });
  P.part('pharos_ember', { size: [2.2, 3.4, 2.2], far: 2400, macro: true, shadow: false });           // its origin is the ember's middle; lamp there

  /* ---------- 2. the Tomb of the First King ---------- */
  // Slot and corridor from the south (z 37 to 9, 2.3 m wide), the room 12.8 x 18 m round the origin, the shaft of the ray north of
  // it. Hall and mountain stand in the same place; the throne at (0, 2), turned north (yaw PI). See landmarks-wonders.js.
  const tier = k => [5.4, 10.4, 15, 19.4, 23.5, 27.3, 30.7, 34][k];
  P.part('firstking_mountain', { size: [94, 35, 90], far: 2600, macro: true, roof: [box(1.2, 14.2, 4.3, { z: 23 }), box(6.4, 9.1, 10)], solid: [
    ...sides.flatMap(f => [box(19.9, 13.5, 5.4, { x: f * 21.1, z: 22.5 }), box(17.3, 9.1, 5.4, { x: f * 23.7 }), box(2.25, 6.2, 19.4, { x: f * 3.42, z: 31.2 })]), box(41, 13.4, 5.4, { z: -22.6 }), box(1.3, 3, 19.4, { z: 34, y0: 13.2 }),
    ...[1, 2, 3, 4, 5, 6, 7].map(k => box(40.7 - k * 4.45, 35.7 - k * 3.8, tier(k), { y0: tier(k - 1) })), round(6.5, 2.6, -37, -33)] });
  P.part('firstking_hall', { size: [12.8, 15.2, 65.4], far: 170 });                                   // corridor, room and shaft: only seen from inside and through the slot
  P.part('firstking_throne', { size: [3.4, 7, 3.7], solid: [box(1.62, 1.75, 1.5, { z: .1 }), box(1.25, .4, 6.6, { z: -1.1 })], far: 170 });

  /* ---------- 3. the Temple of the Wheel ---------- */
  // Wheel and temple stand in the same place (the temple's middle). The wheel's foot is 22 m south of it; one walks in between.
  const colH = [3.1, 11.5, 11.5, 11.5, 11.5, 11.5, 11.5, 11.5, 11.5, 11.5, 11.5, 6.4, 11.5, 1.6], drums = [[-9.6, 9.2, .5], [-7.4, 12.3, 1.3], [5.8, 11, 2.4], [8.4, 9.6, .2], [-13.4, 3.4, 1.9], [11.9, 6.4, 1.2], [-4.6, 19.8, 2.2]];
  P.part('wheeltemple_ring', { size: [37.2, 14.4, 39.4], far: 2000, macro: true, solid: [
    ...colH.map((h, i) => { const a = (i + .5) / 14 * PI * 2; return round(.98, h, sin(a) * 15, cos(a) * 15); }), ...drums.map(([x, z, a]) => box(.76, .7, 1.5, { x, z, yaw: a })), round(2.15, 12.5), box(1.5, .72, 1.3, { z: 4.6 }), { r: 1.3, h: 11, y0: 8.4, z: 3.2 },
    ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => { const a = (i + .5) / 14 * PI * 2; return box(3.5, 1.2, 13.6, { x: sin(a) * 15, z: cos(a) * 15, yaw: a, y0: 11.1 }); })] });
  P.part('wheeltemple_wheel', { size: [30, 26.6, 20.4], far: 2400, macro: true, solid: [box(8.2, 1.1, 3.2, { z: 22.2 }), box(13.4, 1.3, 9, { z: 20.2, y0: 3.2 }), box(15, 1.7, 17, { z: 16.6, y0: 9 }), box(11.5, 2, 26, { z: 12.4, y0: 17 })] });

  /* ---------- 4. the Orrery ---------- */
  P.part('orrery_sun', { size: [16.4, 20.6, 15.6], far: 2200, macro: true, solid: [round(5.9, .6), round(4.6, 7), round(1.8, 10.4), { r: 5.2, h: 20.4, y0: 10.2 }] });
  // Arms: the origin is the sun's stem, the foot runs on a rail `reach` metres out along +z, the pin that holds a world is at that z.
  for (const [k, reach, pin] of [['a', 15, 4.4], ['b', 25, 5.6], ['c', 36, 6.6]]) P.part('orrery_arm_' + k, { size: [3.7, pin + 2, reach + 2.5], far: 1500, macro: true, solid: [round(.62, pin, 0, reach), box(.35, reach / 2, pin + 2, { z: reach / 2, y0: 3.4 })] });
  P.part('orrery_arm_fallen', { size: [9.6, 3.8, 39], far: 1500, macro: true, solid: [box(.5, 5, .9, { x: -4, z: 31, yaw: .1 }), box(.5, 6, 1, { x: -7.2, z: 13, yaw: 0 }), box(.5, 6, 1, { x: -6, z: 23, yaw: .16 }), round(1.8, 1.9, -7.4, 1), box(2.6, .4, .9, { x: -3.4, z: 36 })] });   // the longest of them on its side, collar at z = 0
  // Worlds one metre in radius, foot at y = 0 (scale 1 to 3 where they are put, on a pin or on the ground).
  for (const k of ['a', 'b', 'c']) P.part('orrery_world_' + k, { size: [k === 'c' ? 4.1 : 2, 2, k === 'c' ? 3.9 : 2], solid: round(.96, 2), far: 1500, macro: true });
  P.part('orrery_world_open', { size: [11.8, 8, 14.6], solid: [...wall(3.55, .22, 7.2, 10, .5), round(1.2, .6, 3.6, 6.6)], roof: box(2.5, 2.5, 5), far: 1500, macro: true });   // hollow, its door toward +z, stars punched in it; lamp at [0, 2.2, -.6]
  P.part('orrery_rail', { size: [30.6, .2, 5.1], far: 420, keep: .1, shadow: false });                 // a sixth of a ring 30 m in radius round the origin

  /* ---------- 5. the Choir of Buoys ---------- */
  P.part('choir_bell', { size: [2.8, 6.2, 2.7], solid: [round(1.2, 1.8), { r: .55, h: 6, y0: 1.8 }], far: 1100, macro: true });                // lamp at [0, 5.76, 0]
  P.part('choir_can', { size: [2.6, 4.9, 2.5], solid: round(1.15, 3.2), far: 1100, macro: true });                                          // lamp at [0, 4.45, 0]
  P.part('choir_spar', { size: [2.4, 7.5, 2.4], solid: [round(1.12, 2.2), { r: .4, h: 7, y0: 2.2 }], far: 1100, macro: true });                // lamp at [0, 7.05, 0]
  P.part('choir_mother', { size: [10.5, 14.2, 13.2], solid: [...wall(3.3, .2, 3.9, 10, .33), { r: 2, h: 14, y0: 4 }], roof: box(2.6, 2.6, 3.6), far: 1800, macro: true });   // hollow, cut open toward +z; lamps at [0, 13.2, 0] and inside [0, 2.2, -1.6]
  P.part('choir_chain', { size: [.8, .24, 9.1], far: 170, keep: .2, shadow: false });

  /* ---------- 6. the Stair to Nothing ---------- */
  // Its foot at z = +33, its end 42 m up at z = -31. A chamber goes through the foot from side to side at z 21.8 to 24.6.
  P.part('stair_nothing', { size: [12.2, 42.1, 64], far: 2600, macro: true, roof: box(3, 1.4, 2.6, { z: 23.2 }), solid: [box(3.25, 1.6, 1.4, { z: 31 }), box(3.2, 2.4, 4.2, { z: 27 }), box(3.05, 1.8, 9, { z: 20 }), box(3.1, 1.5, 7, { z: 23.2, y0: 2.6 }),
    ...[[13, 6, 15.5], [3, 13, 22.5], [-7, 20.5, 29], [-17, 28, 35.5], [-26.5, 35, 41.5]].map(([z, y0, h]) => box(2.5, 5, h, { z, y0 }))] });

  /* ---------- 7. the Thousand Suns ---------- */
  for (const [n, d] of [['sun_flame', .22], ['sun_spear', .39], ['sun_plain', .33]]) P.part(n, { size: [2, 2, d], far: 420, keep: .7 });     // 2 m across, upright on its lower edge; stepped over or walked round, never a wall
  P.part('suns_heap', { size: [44.8, 21.5, 44.8], far: 2400, macro: true, roof: box(1.9, 5, 4, { z: 14.4 }), solid: [round(13, 9, 0, -4.5), ...sides.flatMap(f => [round(7.2, 6, f * 9.6, 6.5), round(4.4, 3, f * 7, 12.6), box(.5, 5.4, 5, { x: f * 2.05, z: 14.5 })]), round(7, 18, 0, 0)] });

  /* ---------- 8. the Brine Mirror ---------- */
  P.part('brine_table', { size: [2, 1.4, 10.9], solid: box(.9, 5.45, .8), far: 700, macro: true });     // along z; candles at [0, 1.36, -2.6] and [0, 1.36, 2.2]
  P.part('brine_chair', { size: [.9, 5.3, .92], solid: [box(.31, .3, .5), box(.3, .08, 5, { z: -.34 })], far: 1300, macro: true });
  for (const k of ['a', 'b', 'c']) P.part('brine_guest_' + k, { size: [.76, 1.5, .9], solid: round(.3, 1.4, 0, .08), far: 420 });   // sits on a brine_chair put at the same place and turn
  P.part('brine_crust', { size: [13.6, 2.2, 6.2], solid: [box(3, .9, .7, { x: -3 }), box(3, .9, .7, { x: 3 })], far: 420 });        // a 24th of the shore, on a ring of 46 m: its +z looks outward

  /* ---------- 9. the Flagship ---------- */
  // Bow +z. The hole goes through her from side to side at z -4.2 to 2.4; the hold inside is z -11 to 9, 8.4 m wide, 4.8 m high.
  P.part('flagship_hull', { size: [17.6, 22, 70.1], far: 2400, macro: true, roof: box(4.6, 10, 4.9, { z: -1 }), solid: [
    box(4.7, 3, 5, { z: 12 }), box(3.8, 3.6, 5, { z: 18.5 }), box(1.9, 4, 5, { z: 26 }), box(4.4, 3, 5, { z: -14 }), box(2.8, 3, 5, { z: -20 }), box(1, 3, 5, { z: -26 }), box(7, 11, 5, { z: 15, y0: 2.5 }), box(6, 7, 5, { z: -17, y0: 2.5 }), box(7.3, 25.5, 12, { y0: 4.8 }), box(6.4, 6, 18, { z: -22, y0: 11 }),
    ...sides.flatMap(f => [box(.45, 3.4, 5, { x: f * 4.75, z: -7.6 }), box(.45, 3.3, 5, { x: f * 4.85, z: 5.7 })])] });
  P.part('flagship_rig', { size: [20, 38.7, 40], far: 2400, macro: true, solid: [box(.9, 2.6, 2, { x: -12.6, z: -8.2 }), round(.25, 6.5, -13.4, -13), round(.25, 6.5, -11.7, -14.6), round(.25, 12, -13.4, -21.6), round(.25, 12, -13.4, -22.9)] });   // masts, slack stays, the stair on her side at x -12.6: only to be seen
  P.part('flagship_shore', { size: [1.2, 8.7, 5], solid: round(.24, 2.2, 0, -.35), far: 700, macro: true });   // foot at the origin, head 8.5 m up and 4 m in toward -z

  /* ---------- 10. the Unfinished Idol ---------- */
  // Head and cliff stand in the same place. Trenches 2.6 m wide on either side of the head (x 9.6 to 12.2), a gallery under the
  // chin between them: x -11 to 11, z -3.4 to -.9, 2.6 m high.
  P.part('wonder_idol_face', { size: [24.9, 38.4, 20.4], far: 2600, macro: true, roof: box(9.4, 1.25, 2.6, { z: -2.15 }), solid: [box(9.5, 3.2, 4.8, { z: 2.3 }), box(9.5, 2.3, 4.8, { z: -5.7 }), box(9.5, 1.3, 4.8, { z: -2.1, y0: 2.6 }), box(9, 7.6, 36, { y0: 4.8 })] });
  P.part('wonder_idol_cliff', { size: [91.6, 42, 53], far: 2600, macro: true, solid: [...sides.map(f => box(16.8, 17.2, 34, { x: f * 29, z: -8.4 })), box(12.4, 9, 36, { z: -17 }), ...sides.map(f => box(9, 2.6, 2, { x: f * 27.5, z: 11.2 }))] });
  return P;
});
