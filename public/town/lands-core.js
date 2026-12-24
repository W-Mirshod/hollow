// The Folded Town's lands (a first, plain version: each is written anew in its own file).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  for (const [id, name] of [['high', 'The High Street'], ['terrace', 'The Terraces'], ['court', 'The Old Courts'], ['closes', 'The Closes'], ['estate', 'The Estate'], ['works', 'The Works'], ['park', 'The Park'], ['allot', 'The Allotments'], ['flood', 'The Drowned Streets']]) P.land(id, {
    name, ground: { grass: id === 'park' || id === 'allot' ? .9 : .5, mud: .15, wet: .3, yard: id === 'works' || id === 'high' ? .8 : 0 },
    make(b) { for (const s of P.sides(b)) { P.pave(b, s); P.clutter(b, s); if (s.kind === 'rail') P.rail(b, s); if (s.kind === 'motorway') P.motorway(b, s); if (id !== 'park' && id !== 'allot' && s.kind && s.kind !== 'rail' && s.kind !== 'motorway') P.row(b, s, { pick: () => 'terr_a', setback: 1.5 }); } }
  });
  P.land('under', { name: 'Under the town', ground: { yard: 1, grass: 0, wet: .4 }, make() {} });
  /* ---------------------------------------------------------------- the bus */
  // The end of its journey and the beginning of the run. It stands askew over the High Street, its left front wheel in a
  // hole, its nose to the market, and is still lit. Its lower deck can be walked through: in by the driver's door, which
  // looks to where the survivors stand, out at the platform. West of it a car has 3.6 m to pass. Shapes: build/bus.mjs.
  const BUS = { x: 1.3, z: 190.4, yaw: Math.PI - .4 }, c = Math.cos(BUS.yaw), n = Math.sin(BUS.yaw), bus = (u, v) => [BUS.x + u * c + v * n, BUS.z + v * c - u * n];
  { const [x, z] = bus(-.42, 2.68); P.spot('map', { x, z, y: .97, yaw: BUS.yaw, place: 'bus' }); }       // on the ledge behind the driver
  P.landmark({ id: 'bus', name: 'The bus', x: 0, z: 190, r: 7.6, build(b) {
    const at = (u, v) => { const p = bus(u, v); p[0] -= b.x0; p[1] -= b.z0; return p; }, add = (part, u, v, turn = 0, s = 1, y = 0) => { const p = at(u, v); b.add(part, p[0], p[1], BUS.yaw + turn, s, y); }, lamp = (u, y, v, color, size, more) => { const p = at(u, v); b.lamp(p[0], y, p[1], color, size, { id: 'bus', ...more }); };
    add('bus', 0, 0); add('bus_in', 0, 0); add('bus_lights', 0, 0); add('bus_hole', 1.08, 3.5, .3);
    const WARM = [1, .64, .3], HEAD = [1, .82, .54];
    for (const v of [1.3, -1.6]) lamp(0, 1.95, v, WARM, 0, { reach: 9, power: .62 }); lamp(.5, 1.95, -3.8, WARM, 0, { reach: 7, power: .4 });
    // Its head lamps: a glow each, and one light for both that reaches far up the wet street and throws everybody's shadow ahead.
    for (const u of [.62, -.62]) lamp(u, .72, 4.66, HEAD, 1.3, { reach: 3, power: .2 }); lamp(0, 1.05, 5.4, HEAD, 0, { reach: 46, power: 6.5 });
    // What people let fall when they ran.
    add('glass_spill', 2.1, -1.2, .1); add('glass_spill', -2.2, .1, 1.8); add('glass_spill', 1.9, .7, 2.6, .8);
    add('luggage_open', 2.7, 1.5, -.5); add('luggage_a', 1.75, -2.55, .15); add('cap_dropped', 2.05, 3.0, 2.1); add('umbrella', 3.5, -.6, .8); add('luggage_a', -1.7, -5.6, 1.1);
    let p = at(1.08, 3.5); b.paint('wet', p[0], p[1], 1.9, 1, .8); p = at(.2, 7); b.paint('wet', p[0], p[1], 2.6, .85, 1.6); p = at(-3, -2); b.paint('wet', p[0], p[1], 2.2, .8, 1.5);
  } });
  return P;
});
