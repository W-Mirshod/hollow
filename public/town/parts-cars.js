// The Folded Town: cars, vans and what else was left standing in its streets. Shapes: scripts/town/build/cars.mjs (how a car
// is made: scripts/town/car.mjs), the bus and what fell out of it: build/bus.mjs. Front toward +z, its left side +x; the driver sat on the right (-x).
//
//   '<car>_lights'                 its lamps, glowing, for one whose lights nobody turned off: the same place, yaw and scale
//   P.car(b, name, x, z, yaw, o)   a car on its spot. o { lights: true and an id: its lamps burn, light the road before it
//                                  and go out with that id (three lamps of the block's sixty); scale, y, tx, tz }. It asks nobody whether the place is free.
//   P.CARS                         names to pick from: parked (whole, both sides of any street), broken, big
// State, by name: saloon_b flat tyre, boot ajar · saloon_c the driver's door open (it wants .9 m more on its right) ·
// estate_a luggage on the roof · estate_b flat tyre · small_b flat tyre · small_c boot open · van_b flat tyre.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  // hull: [half width, half length, height], cabin: [z, half width, half length, height]: a shot passes over the bonnet.
  const car = (name, size, far, hull, cabin, lamps, more = []) => {
    P.part(name, { size, far, solid: [{ hx: hull[0], hz: hull[1], h: hull[2] }, ...(cabin ? [{ z: cabin[0], hx: cabin[1], hz: cabin[2], h: cabin[3] }] : []), ...more] });
    if (lamps) { P.part(name + '_lights', { size: [size[0], hull[2], size[2]], far: far + 40, keep: 0, shadow: false }); LAMPS.set(name, lamps); }
  };
  const LAMPS = new Map();                          // where a car's head lamps are: [x, y, z]
  const saloon = [[.83, 2.1, .88], [-.22, .68, 1.05, 1.34], [.575, .65, 2.12]], estate = [[.83, 2.18, .9], [-.75, .7, 1.45, 1.38], [.5, .67, 2.16]], small = [[.75, 1.6, .84], [-.3, .62, .92, 1.3], [.455, .585, 1.58]], van = [[.93, 2.36, 1.1], [-.5, .86, 1.85, 2.05], [.6, .735, 2.3]];
  for (const v of ['a', 'b', 'c']) car('car_saloon_' + v, v === 'c' ? [2.5, 1.4, 4.35] : [1.7, 1.4, 4.35], 240, ...saloon, v === 'c' ? [{ x: -1.24, z: .56, hx: .48, hz: .05, h: 1.25, yaw: -.52 }] : []);
  for (const v of ['a', 'b']) car('car_estate_' + v, v === 'a' ? [1.7, 1.81, 4.5] : [1.7, 1.41, 4.5], 240, ...estate);
  for (const v of ['a', 'b', 'c']) car('car_small_' + v, [1.56, 1.36, 3.35], 240, ...small);
  for (const v of ['a', 'b']) car('van_' + v, [1.98, 2.12, 4.84], 280, ...van);
  car('lorry', [2.6, 3.2, 8.5], 340, [1.22, 4.14, 1.5], [0, 1.18, 4.1, 3.1], [.86, .86, 4.14]);
  car('milk_float', [1.63, 2.05, 3.97], 240, [.8, 1.95, 1], [-.2, .78, 1.75, 1.95], [.56, .62, 1.95]);
  car('car_burnt', [1.7, 1.64, 4.36], 240, [.83, 2.1, .8], [-.22, .68, 1.05, 1.2]);
  car('car_crushed', [1.9, .92, 4.4], 240, [.86, 2.1, .78]);
  P.part('caravan', { size: [2.44, 2.45, 4.76], far: 260, solid: [{ z: -.46, hx: 1, hz: 1.9, h: 2.4 }, { z: 1.95, hx: .3, hz: .45, h: .7 }] });
  P.part('boat_row', { size: [1.33, .65, 3.67], far: 160, solid: { hx: .6, hz: 1.7, h: .55 } });

  /* the bus: its lower deck can be walked through, from the door by the driver to the platform at its back left */
  // Solid: the flanks up to their windows and over them, the driver's end, the tail, the stair, a block of seats either side.
  P.part('bus', { size: [2.7, 4.4, 9.3], far: 380, keep: 4.7, roof: { hx: 1.15, hz: 4.5, h: 2.15 }, solid: [
    { x: -1.18, z: -.8, hx: .06, hz: 3.7, h: 1.22 }, { x: 1.18, z: -.74, hx: .06, hz: 2.46, h: 1.22 }, { x: 1.18, z: -4.46, hx: .06, hz: .12, h: 2.12 }, { z: 3.72, hx: 1.2, hz: .86, h: 2.12 }, { z: -4.56, hx: 1.2, hz: .06, h: 2.12 },
    { hx: 1.2, hz: 4.55, y0: 2.12, h: 4.2 }, { x: -.8, z: -3.92, hx: .38, hz: .52, h: 2.1 }
  ] });
  P.part('bus_in', { size: [2.3, 2.15, 7.4], far: 45, keep: 0, shadow: false, solid: [{ x: -.74, z: .53, hx: .42, hz: 1.55, h: .92 }, { x: .92, z: .1, hx: .22, hz: 1.12, h: .92 }, { x: -.82, z: -2.32, hx: .34, hz: .71, h: 1.05 }, { x: .82, z: -2.32, hx: .34, hz: .71, h: 1.05 }, { x: -.56, z: 2.72, hx: .52, hz: .14, h: .95 }] });
  P.part('bus_lights', { size: [2.7, 3.7, 9.3], far: 420, keep: 0, shadow: false });
  P.part('bus_hole', { size: [3.2, .2, 2.6], far: 90, keep: 0, shadow: false });
  P.part('glass_spill', { size: [3.4, .06, 2.2], far: 40, keep: 0, shadow: false });
  P.part('luggage_a', { size: [1.2, .5, .7], far: 60, solid: { hx: .5, hz: .16, h: .42 } });
  P.part('luggage_open', { size: [1.6, .5, 1.5], far: 60 });
  P.part('cap_dropped', { size: [.26, .1, .3], far: 25, keep: 0, shadow: false });
  P.part('umbrella', { size: [.8, .85, 1], far: 60 });

  const WHITE = [1, .8, .5];
  P.CARS = Object.freeze({ parked: ['car_saloon_a', 'car_small_a', 'car_estate_b', 'car_small_b', 'van_a', 'car_saloon_b', 'car_small_c', 'car_estate_a', 'van_b'], broken: ['car_burnt', 'car_crushed'], big: ['lorry', 'milk_float', 'caravan'] });
  P.car = (b, name, x, z, yaw, { lights = false, id = null, scale = 1, y = 0, tx = 0, tz = 0 } = {}) => {
    b.add(name, x, z, yaw, scale, y, tx, tz); const l = LAMPS.get(name); if (!lights || !l) return;
    const key = id || `car${b.bx}:${b.bz}:${Math.round(x * 2)}:${Math.round(z * 2)}`, c = Math.cos(yaw), n = Math.sin(yaw), at = (u, v) => [x + (u * c + v * n) * scale, z + (v * c - u * n) * scale];
    // (one glow a lamp, and the pool of light they throw between them, some metres ahead: that one has no glow of its own)
    for (const e of [1, -1]) { const q = at(e * l[0], l[2] + .05); b.lamp(q[0], l[1], q[1], WHITE, .42, { id: key, group: 'car', reach: 3, power: .25 }); }
    const q = at(0, l[2] + 3.4); b.lamp(q[0], 1.2, q[1], WHITE, 0, { id: key, group: 'car', reach: 16, power: 1 });
    if (b.whileLit) b.whileLit(key, name + '_lights', x, z, yaw, scale, y, tx, tz); else b.add(name + '_lights', x, z, yaw, scale, y, tx, tz);
  };
  return P;
});
