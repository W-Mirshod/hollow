// The Hollow: Helion's instruments of time, by name: the great sundial of the Hall of Hours, the dials of the Garden of Hours,
// bronze instruments, the Observatory's dome. Size, what is solid, how far it is seen. Shapes: scripts/helion/build/dials.mjs.
//
// THE SUN'S LAW. The sun stands straight north, 21 degrees up, and does not move: every shadow lies to +z, 2.6 m long for
// each metre of height. Every gnomon's edge climbs north (-z) at 27 degrees when its front (+z) looks south. So whatever
// carries a gnomon is put down with yaw 0, ALWAYS: marked `yaw 0` below. What may vary there: the place, the scale (.8 to
// 1.3), a sinking of up to a fifth of the height, a lean of a few degrees (settled ground). `any yaw`: turn it as you like.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const RAD = Math.PI / 180, sides = [-1, 1], round = (r, h, more) => ({ r, h, ...more }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more });
  // A gnomon wall's stone from u0 to u1 (metres along it, north positive: u = -z), `hx` half as thick, from y0 to h.
  const along = (hx, shift = 0) => (u0, u1, h, y0 = 0) => box(hx, (u1 - u0) / 2, h, { z: shift - (u0 + u1) / 2, y0 });
  // Pieces of a ring round (cx, cz): at `deg` from its +z, `wide` degrees, r to its middle, hz half as thick.
  const ring = (cx, cz, r, hz, h, list, more) => list.map(([deg, wide]) => box((r + hz) * Math.tan(wide / 2 * RAD), hz, h, { x: cx + Math.sin(deg * RAD) * r, z: cz + Math.cos(deg * RAD) * r, yaw: deg * RAD, ...more }));

  /* ---------- the Hall of Hours: yaw 0 ---------- */
  // The gnomon: a stair 46 m long between two walls, its foot south, a pavilion on its head. Four arches lead through it from
  // side to side. Their middles (z), clear width and height: 13.5: 2.4 x 3.5; 6: 5.3 x 6.2 (a street or a car goes through);
  // -1.3: 3.5 x 7.3; -18: 3.5 x 8.3. For the street z = -192 to run through the wide one, put the gnomon at (240, -198).
  // Lamps, if wanted: in the pavilion at [0, 24, -20.9]; under the wide arch at [0, 5, 6].
  const g = along(2.2);
  P.part('hours_gnomon', { size: [10, 27.4, 49], far: 1600, macro: true, keep: 24, solid: [
    ...sides.map(f => box(.85, .85, 1.7, { x: f * 1.62, z: 23.1 })), g(-22.7, -18.6, 2.2), g(-18.6, -14.72, 4.4), g(-12.28, -8.67, 7.4), g(-3.33, -.47, 11.8), g(3.07, 16.23, 9.4), g(19.77, 23.1, 22.2),
    g(-14.72, -12.28, 5.5, 3.5), g(-8.67, -3.33, 9.2, 6.2), g(-.47, 3.07, 13, 7.3), g(3.07, 5.1, 14.4, 9.4), g(5.1, 6.9, 15.4, 12.7), g(6.9, 10, 17, 9.4), g(10, 12.2, 18, 15), g(12.2, 15.9, 19.8, 9.4), g(16.23, 19.77, 11, 8.3), g(15.9, 18.5, 21.4, 17), g(18.5, 19.77, 22, 11),
    box(2.6, 2.6, 23, { z: -20.9, y0: 21.4 }), round(2.3, 27, { z: -20.9, y0: 24.6 })] });
  // The quadrants lie on either hand of it: hours_quadrant at the gnomon's (x + 10.6, z - 6.9), hours_quadrant_b at (x - 10.6,
  // z - 6.9), all three with yaw 0 and the same scale. The eastern one is whole, with a small tower at its end; the western
  // one is torn off at two thirds, a piece of its arc before it. One can go through under each end (2.6 m clear, 3.5 m high).
  const Q = 15.21, arc = (f, list) => list.map(([a, b, y0 = 0]) => { const x0 = 2 + Math.sin(a * RAD) * Q, x1 = 2 + Math.sin(b * RAD) * Q, z0 = -4 - Math.cos(a * RAD) * 6.905, z1 = -4 - Math.cos(b * RAD) * 6.905; return box((x1 - x0) / 2, 1.96 + (z1 - z0) / 2, 14.9 - Math.cos((a + b) / 2 * RAD) * 13.55, { x: f * ((x0 + x1) / 2 - 10.6), z: (z0 + z1) / 2 + 6.9, y0 }); });
  P.part('hours_quadrant', { size: [18.9, 19, 14], far: 1500, macro: true, keep: 9, solid: [...arc(1, [[0, 14], [14, 27], [27, 37], [37, 44.8], [44.8, 59.1, 4], [59.1, 67], [67, 76], [76, 90]]), box(1.1, 2, 17.4, { x: 7.65, z: 2.9 })] });
  P.part('hours_quadrant_b', { size: [19.8, 10.8, 15.2], far: 1500, macro: true, keep: 9, solid: [...arc(-1, [[0, 14], [14, 27], [27, 37], [37, 44.8], [44.8, 59.1, 4], [59.1, 68.5]]), box(1.75, 1.2, 1.4, { x: -9.2, z: 4.5 }), round(.65, .8, { x: -8, z: 1.4 }), round(.6, .9, { x: -7, z: 4.4 }), round(.5, .7, { x: -6.3, z: 6 })] });
  // The ring wall of the court is a dial too: 24 pieces of 15 degrees, one for each hour. Piece k of a ring of 60 m round
  // (cx, cz): t = k * PI / 12, at (cx + sin(t) * 60, cz + cos(t) * 60), yaw = t + PI: its front looks to the middle. Doors
  // belong at k = 0 (south), 6 (east), 18 (west); use hours_wall_broken for a third of the rest and leave some out.
  const HOUR = 7.854, hour = u => ({ x: Math.sin(u / 60) * 60, z: 60 - Math.cos(u / 60) * 60, yaw: -u / 60 }), wall = (u0, u1, h) => box((u1 - u0) / 2, .78, h, hour((u0 + u1) / 2));
  P.part('hours_wall', { size: [17, 8.4, 3.6], far: 760, macro: true, keep: 5, solid: [box(.95, 1.15, 6.8, hour(-HOUR)), wall(-HOUR, -3.9, 6), wall(-3.9, 0, 6), wall(0, 3.9, 6), wall(3.9, HOUR, 6)] });
  P.part('hours_wall_broken', { size: [17, 7, 6.5], far: 760, macro: true, keep: 5, solid: [box(.95, 1.15, 6.8, hour(-HOUR)), wall(-HOUR, -4.6, 6), wall(-4.6, -1.5, 3.2), wall(3.1, 5.4, 3.6), wall(5.4, HOUR, 6), round(.6, .5, { x: -1, z: 2.3 })] });   // the gap: 4.5 m, a little rubble in it
  P.part('hours_door', { size: [17.6, 12, 5.7], far: 1000, macro: true, keep: 6, solid: [...sides.flatMap(f => [box(1.1, 1.45, 10.8, { x: f * 4.9 }), box(1.5, 1.85, 9, { x: f * 7.1, z: .4 })]), box(6, 1.45, 11, { y0: 8 })] });   // the street passes: 7.6 m clear, 8 m high; gold rays on both sides

  /* ---------- the Garden of Hours ---------- */
  P.part('dial_pedestal', { size: [1.1, 1.4, 1], solid: round(.42, 1.3), far: 150 });                    // yaw 0. Waist high; what lies on it belongs at y 1.1
  P.part('dial_fallen', { size: [2.5, .73, 1.3], solid: [round(.42, .6, { x: -.62, z: -.1 }), round(.45, .6, { x: .55, z: .2 })], far: 130 });   // any yaw
  P.part('hour_stone', { size: [.7, .82, .6], solid: round(.24, .8), far: 120, shadow: false });                          // any yaw: dots to count: 3 in front (+z), 5 on +x, 8 behind, 1 on -x
  P.part('dial_equatorial', { size: [3.1, 3.1, 3.8], solid: [box(.95, .95, .46), box(.62, .5, 1), box(1.5, .38, 2.4, { z: -.2 }), box(.12, 1.65, 1.6)], far: 280 });   // yaw 0. A bow and its string
  P.part('dial_scaphe', { size: [2.2, 1.7, 2], solid: box(1.04, .88, 1.4), far: 200 });                    // yaw 0. A hollow sky in a block; a cache would lie well in it (y .75)
  P.part('dial_obelisk', { size: [3.2, 6.1, 3], solid: [box(1.2, 1.2, .56), box(.72, .72, 5.8)], far: 360 });   // yaw 0
  P.part('dial_line', { size: [1.4, .07, 4], far: 170, keep: .1 });                                       // yaw 0. The paved noon line, 4 m of it: south of an obelisk at z + 3.25, + 7.25, + 11.25, + 15.25 its shadow lies along them and ends on the fourth; so with any other gnomon
  P.part('dial_disc', { size: [5.1, 3, 5.2], solid: [round(2.4, 1.7), box(1.6, 1, 2.6, { z: -1 })], far: 340 });   // yaw 0. A marble face 5 m across, tilted to who comes from the south
  P.part('dial_bowl', { size: [6.8, 1.2, 6.2], solid: sides.flatMap(f => ring(0, 0, 2.5, .52, 1, [[f * 38, 16], [f * 58, 28], [f * 90, 38], [f * 122, 28], [f * 142, 16]])), far: 280, keep: 3.2 });   // yaw 0. One walks in from the south and out to the north (1.7 m clear); floor of 2 m radius in it
  const w = along(1.28), b = along(1.28, -3.1);
  P.part('dial_wall', { size: [5.8, 14.2, 24.2], far: 760, macro: true, keep: 8, solid: [                 // yaw 0. A stair 12 m high; three arches through it: z 2.6: 1.9 x 3.1; z -2.2: 2.5 x 4.4; z -8: 2.3 x 5.8
    w(-12.1, -7.6, 1.9), w(-7.6, -3.57, 3.9), w(-1.63, .93, 6.4), w(3.47, 6.83, 9), w(9.17, 11.75, 11.6), w(-3.57, -1.63, 5, 3.1), w(.93, 3.47, 7.4, 4.4), w(6.83, 9.17, 7, 5.8), w(6.83, 9.17, 10.8, 9.1), box(1.2, .9, 13.8, { z: -10.8, y0: 11.5 })] });
  P.part('dial_wall_broken', { size: [6, 6.8, 19.8], far: 460, keep: 6, solid: [                           // yaw 0. The same, broken off at half its height; one arch: z -.5: 1.9 x 3.1
    b(-12.1, -7.6, 1.9), b(-7.6, -3.57, 3.9), b(-1.63, 1.7, 5.6), b(1.7, 2.6, 2.4), b(-3.57, -1.63, 5, 3.1), box(.5, 1.3, 1.1, { x: 1.25, z: -7.6, yaw: .5 }), round(.75, .9, { x: -.6, z: -7.7 })] });
  // A sixth of a round building 14 m across (any yaw): six of them round (cx, cz): t = k * PI / 3, at (cx + sin(t) * 4.6,
  // cz + cos(t) * 4.6), yaw t. Leave one or two out. Two arches (1.9 x 3.9) lead in through each, past slabs at the height of
  // the hip. In the middle belongs what throws the shadow: dial_obelisk at scale .8, or nothing.
  P.part('dial_slabs', { size: [8, 5.9, 6], far: 420, keep: 3.4, solid: [...ring(0, -4.6, 6.7, .46, 5.6, [[0, 12.6], [-26.7, 5.8], [26.7, 5.8]]), ...ring(0, -4.6, 6.7, .4, 5.8, [[-15, 17.6], [15, 17.6]], { y0: 3.9 }),
    ...[0, -30].flatMap(d => [[3, .42, 1], [5.1, .66, 1.1]].map(([r, hx, hz]) => box(hx, hz, 1.1, { x: Math.sin(d * RAD) * r, z: Math.cos(d * RAD) * r - 4.6, yaw: d * RAD })))] });

  /* ---------- bronze ---------- */
  T([
    ['dial_armillary', [2.5, 3.7, 2.9], [round(.75, .95), round(1.15, 3.4, { y0: .9 })], 320],             // yaw 0 (its axis is the sky's). A lamp in the golden sun: [0, 2.2, 0]
    ['dial_astrolabe', [4.7, 4.6, 2.8], [box(1.72, .42, 2.5, { z: -.5 }), box(1.8, .34, 4, { x: .1, z: .35 })], 360],   // any yaw. It leans on a wall stump of its own; its face is the front
    ['dial_quadrant', [3.1, 3.2, 1.6], [box(1.45, .58, .68), box(1.25, .14, 3.1, { x: .15 })], 280],         // yaw 0 or PI: it stands east and west; its arm points 21 degrees up, at the sun's height
    ['dial_gear', [2.5, 1.9, 1.7], box(1.05, .32, 1.3, { yaw: .22 }), 180],                                // any yaw
    ['dial_pointer', [2.3, 2.8, 5.4], [box(.65, .55, 1.6, { z: .25 }), box(.5, .55, .75, { z: 2 }), box(.3, .6, 2, { z: -.6, y0: 1.5 })], 280],   // yaw 0. A clock's hand 5 m long, its point to the north
    ['dial_orrery', [2.5, 3.1, 1.4], round(.5, 2.4, { x: -.42 }), 240]                                      // any yaw. A bent arm with a golden world at [1.12, 2.42, .1]; a lamp may hang there
  ], (size, solid, far) => ({ size, solid, far }));

  /* ---------- the Observatory ---------- */
  // A dome 12 m across burst like an egg, any yaw (the split is the front): 2.4 m wide at the ground, and a door in either
  // flank (1.9 m). Indoors but for the split. Lamps: [0, 2.4, -3.5], or low on the floor at [-2, .5, -2]. A cache: [0, 0, -4].
  const half = f => [...[20.3, 37.6, 54.9, 72.2].map(d => [f * d, 17.6]), ...[107.3, 123.7, 140, 156.4, 172.2].map(d => [f * d, 16.6])];
  P.part('obs_dome', { size: [13, 9.6, 15.2], far: 1000, macro: true, keep: 7.4, roof: [0, 60, 120].map(d => ({ hx: 5, hz: 2.9, h: 5.6, yaw: d * RAD })),
    solid: [...sides.flatMap(f => ring(0, 0, 5.68, .42, 3.3, half(f))), round(5.7, 8.6, { y0: 4.4 }), round(.85, .7, { x: 2.5, z: 7 }), round(.7, .55, { x: -2.6, z: -1.5 })] });
  P.part('obs_platform', { size: [9.2, .09, 9.2], far: 320, shadow: false, keep: 4.6 });                   // any yaw. A round floor of cut marble, 6 cm high: walked over; the place for an instrument, or for a mirror's crank

  function T(list, make) { for (const [name, ...rest] of list) P.part(name, make(...rest)); }
  return P;
});
