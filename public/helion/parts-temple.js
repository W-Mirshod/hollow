// The Hollow: the temple architecture of Helion, by name: columns, walls, steps, the pavilion, the arch, the Wheel.
// The shapes are made by scripts/helion/build/temple.mjs. Fields: see part() in public/plain/world.js.
//
// How they go together. Fronts look to +z. Columns are alike from all sides: turn every one, no two then look the same.
//   A row          column_a every 5 m, temple_architrave half way between two of them at y = 9 (it is 5 m long)
//   A temple wall  temple_wall every 6 m, alike front and back; temple_corner where two of them meet at their ends, or to
//                  close one; temple_wall_broken carries on from a whole wall at its x = -3 end and is gone at x = +3
//   The Wheel      HollowHelion.WHEEL.parts says where every piece stands, WHEEL.gates where the eight slabs go (below)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const round = (r, h, more) => ({ r, h, ...more }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more });
  const T = (list, make) => { for (const [name, ...rest] of list) P.part(name, make(...rest)); };

  /* ---------- columns: the first order 9 m tall, the second 13 ---------- */
  T([
    ['column_a', [2.6, 9, 2.6], round(.82, 9), 460], ['column_b', [4.4, 13, 4.4], round(1.3, 13), 640],
    ['column_a_broken', [2.8, 5.9, 2.8], round(.82, 5), 340], ['column_a_stump', [2.8, 2.3, 2.8], round(.82, 1.9), 240]
  ], (size, solid, far) => ({ size, solid, far }));
  // Lies along x, its foot at -x, the capital at +x. Between the third drum and the fourth (x = .2) one steps through.
  P.part('column_fallen', { size: [11, 2.5, 2.7], far: 280, solid: [
    round(.85, .55, { x: -4.35 }), box(.5, .64, 1.3, { x: -3.02, yaw: .12 }), box(.68, .64, 1.5, { x: -1.98 }), box(.53, .64, 1.3, { x: -.86, yaw: .1 }),
    box(.52, .64, 1.3, { x: 1.3, z: -.12, yaw: .24 }), box(.72, .64, 1.6, { x: 2.42, z: .1 }), box(.95, 1, 2, { x: 4.25, z: .1 })] });
  // Two of a row 5 m apart (x = -2.5 and 2.5): the left one leans on the right one. One walks through under it.
  P.part('column_leaning', { size: [7.6, 9.1, 2.7], far: 460, solid: [
    round(.85, .55, { x: -2.5 }), box(.9, .66, 2.9, { x: -2.05 }), box(.95, .66, 4.85, { x: -1.25, y0: 2.4 }), box(.95, .66, 6.8, { x: -.44, y0: 4.3 }), box(1.1, 1, 9, { x: .45, y0: 6.3 }), round(.82, 9, { x: 2.5 })] });
  P.part('column_drum', { size: [1.7, 1.37, 1.2], solid: box(.62, .5, 1.3), far: 170 });                  // on its side, a joint face to +z
  P.part('column_capital', { size: [2.6, 2.5, 2.6], solid: round(1, 1.9), far: 200 });
  P.part('temple_architrave', { size: [5, 1.2, 1.3], solid: box(2.49, .56, 1.2), far: 460 });             // laid on two columns 5 m apart at y = 9; or on the ground
  P.part('colonnade_run', { size: [17.1, 16.1, 4.9], far: 900, macro: true, solid: [                      // three of the second order along x, 6.4 m apart; the cornice breaks off toward +x
    ...[-6.4, 0, 6.4].map(x => round(1.3, 13, { x })), box(7, .8, 16, { y0: 13 }), box(1, .7, .75, { x: 3.3, z: 1.7, yaw: .5 })] });

  /* ---------- walls ---------- */
  P.part('temple_wall', { size: [6, 6, 1.9], solid: box(3, .55, 6), far: 420 });
  P.part('temple_wall_broken', { size: [6.6, 6.1, 3.8], far: 400, solid: [
    box(.875, .55, 6, { x: -2.125 }), box(.675, .5, 4, { x: -.575 }), box(.75, .5, 2.4, { x: .85 }), box(.75, .6, 1.2, { x: 2.35 }), box(.72, .45, .85, { x: 1.9, z: 1.25, yaw: .5 }), box(.55, .4, .75, { x: .9, z: -1.2, yaw: -.4 })] });
  P.part('temple_corner', { size: [2.6, 7.3, 2.7], solid: box(.88, .88, 6.3), far: 440 });
  P.part('temple_wall_door', { size: [6, 6, 1.7], solid: [box(.75, .55, 6, { x: -2.25 }), box(.75, .55, 6, { x: 2.25 }), box(1.5, .5, 6, { y0: 4.1 })], far: 420 });   // 3 m clear, 4.1 m high
  P.part('temple_balustrade', { size: [4, 1.05, 1.1], solid: box(2, .26, 1.04), far: 190 });
  P.part('temple_steps', { size: [6, .45, 2.3], far: 240, shadow: false });                              // three steps up toward -z, 45 cm in all: one walks over them
  P.part('temple_stair', { size: [5.5, 2.5, 5.3], far: 300, solid: [                                     // nine steps up toward -z
    box(2.2, .6, .7, { z: 1.3 }), box(2.2, .6, 1.4, { z: .1 }), box(2.2, .95, 1.8, { z: -1.4 }), ...[-2.48, 2.48].flatMap(x => [box(.28, 1.1, 1.4, { x, z: 1.5 }), box(.28, 1.4, 2.5, { x, z: -.95 })])] });

  /* ---------- places ---------- */
  // Round, 9 m across, eight columns; the dome and the column at +x (a little to the back) have fallen. One walks in anywhere else.
  P.part('temple_rotunda', { size: [9.4, 9.5, 8.9], far: 640, macro: true, roof: { hx: 3.1, hz: 3.1, h: 5.7 }, solid: [
    ...Array.from({ length: 8 }, (_, k) => { const a = (k + .5) / 8 * Math.PI * 2; return round(.34, k === 2 ? 1.5 : 4.5, { x: Math.sin(a) * 3.55, z: Math.cos(a) * 3.55 }); }),
    round(4.2, 9, { y0: 4.5 }), round(.6, .5, { x: 2.2, z: 1.7 }), round(.55, .45, { x: 3.5, z: .4 }), round(.45, .4, { x: 4.3, z: 1.5 }), round(.5, .4, { x: 3.1, z: 2.9 })] });
  // Over the avenue: 14 m wide, 12 m high and a sun on top; 7 m clear, 8.8 m high at its crown. The shoulder at +x is gone.
  P.part('temple_arch', { size: [15, 15.9, 8.5], far: 900, macro: true, solid: [
    box(1.75, 2.62, 9, { x: -5.26 }), box(1.75, 2.62, 9, { x: 5.26 }), box(6.8, 2.2, 12, { y0: 8.8 }), box(.6, 2, 9, { x: -3, y0: 7.2 }), box(.6, 2, 9, { x: 3, y0: 7.2 }),
    box(.9, .6, .85, { x: 6.4, z: 3.4, yaw: .5 }), box(.6, .45, .65, { x: 7.4, z: 2.2, yaw: -.3 }), box(.75, .55, .75, { x: 6.6, z: -3.3, yaw: .9 })] });
  // The empty throne, its front to +z. A lamp does well at (0, .9, 1.6), low before it.
  P.part('temple_niche', { size: [5.4, 6.65, 4], far: 420, solid: [
    box(.42, 1.55, 6.6, { x: -1.96, z: .05 }), box(.42, 1.55, 6.6, { x: 1.96, z: .05 }), box(1.6, .25, 6.6, { z: -1.3 }), box(.6, .45, 2.9, { z: -.3 }), box(2.4, 1.3, 6.6, { y0: 4.9, z: -.2 })] });
  P.part('temple_burner', { size: [1.6, 2.97, 1.6], solid: round(.62, 2.9), far: 240 });                 // the fire: a lamp at (0, 1.95, 0); smoke comes out all round under the lid, y = 2.1
  P.part('temple_basin', { size: [5.5, 1.73, 5.3], solid: [round(2.6, .86), round(.55, 1.7)], far: 280, shadow: false });

  /* ---------- the Wheel ---------- */
  // Outer face +z (it looks away from the altar): buttress and signs; inner face: two niches with votive suns.
  P.part('wheel_wall', { size: [10.5, 8.8, 3.8], solid: [box(5.2, 1.15, 8.8), box(.95, .55, 5.5, { z: 1.4 })], far: 620 });
  P.part('wheel_wall_fallen', { size: [10.5, 9, 6.8], far: 620, solid: [                                 // the same piece with its crown down in the middle: still 4.4 m high
    box(5.2, 1.15, 4.4), box(1.4, 1.1, 8.6, { x: -3.8 }), box(1.3, 1.1, 8.6, { x: 3.85 }), box(.85, .55, .95, { x: -1.2, z: 2.4, yaw: .3 }), box(.65, .5, .8, { x: .8, z: 2.1, yaw: -.5 }), box(.55, .45, .7, { x: 2.4, z: 2.7, yaw: 1.2 }), box(.45, .4, .6, { x: -2.6, z: 2.2, yaw: .7 }), box(.6, .45, .7, { x: .4, z: -1.9, yaw: .4 })] });
  // One of the two towers of a gateway: 3.4 m wide, its side to the gateway is -x. The other one is the same, turned about.
  P.part('wheel_pier', { size: [4.2, 12.3, 5.2], solid: box(1.86, 2.2, 10.2, { x: .16 }), far: 700 });
  // The stones that rise and sink (world doors): alike on both faces, foot at y = 0, the lower metre rough and wet. Sunk: y = -8.96,
  // so that the top edge lies in its slot like a paving stone. a: the sun swallowed; b: the wave; c: the eye.
  T([['wheel_slab_a'], ['wheel_slab_b'], ['wheel_slab_c']], () => ({ size: [8, 9, 1.1], solid: box(4, .55, 9), far: 620 }));
  P.part('wheel_slot', { size: [8.5, .06, 1.7], far: 200, shadow: false });                              // the bronze frame in the paving; for the lanes scale it .75 or .5
  P.part('glyph_wall_6', { size: [6, 5, 1.08], solid: box(3, .42, 5), far: 320 }); P.part('glyph_wall_4', { size: [4, 5, 1.08], solid: box(2, .42, 5), far: 320 });   // their plain sisters for the lanes. Sunk: y = -4.96

  // Where all of it stands. A gateway every 45 degrees (yaw = k * 45 degrees looks outward; k = 0 is the south, 4 the north), 8 m
  // clear; its piers 5.7 m on either side of its axis. The wall begins inside a pier, 5 m from the axis, and what is left of the
  // 45 degrees is six pieces of 6.4615 degrees (10.375 m along the ring). A piece at angle a: x = 92 sin a, z = 92 cos a, yaw a.
  //   for (const q of P.WHEEL.parts) add(q.part, q.x, q.z, q.yaw);      WHEEL.gates[k]: { x, z, yaw, slab }
  const R = 92, from = Math.asin(5 / R), piece = (Math.PI / 4 - 2 * from) / 6, FALLEN = new Set([3, 10, 16, 27, 31, 38, 45]), parts = [], gates = [];
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, s = Math.sin(a), c = Math.cos(a), x = R * s, z = R * c;
    gates.push(Object.freeze({ x, z, yaw: a, slab: 'wheel_slab_' + 'abcabcab'[k] }));
    parts.push({ part: 'wheel_slot', x, z, yaw: a }, { part: 'wheel_pier', x: x + c * 5.7, z: z - s * 5.7, yaw: a }, { part: 'wheel_pier', x: x - c * 5.7, z: z + s * 5.7, yaw: a + Math.PI });
    for (let i = 0; i < 6; i++) { const b = a + from + (i + .5) * piece; parts.push({ part: FALLEN.has(k * 6 + i) ? 'wheel_wall_fallen' : 'wheel_wall', x: R * Math.sin(b), z: R * Math.cos(b), yaw: b }); }
  }
  P.WHEEL = Object.freeze({ radius: R, piece, from, sunk: -8.96, parts: Object.freeze(parts.map(Object.freeze)), gates: Object.freeze(gates) });
  return P;
});
