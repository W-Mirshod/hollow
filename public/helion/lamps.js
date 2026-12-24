// The Hollow: which lamps of Helion burn, and when they go out. A lamp is a dead part and its light (parts-market.js); the
// one call here puts both down with the light they throw, and gives them the group by which the story puts them out.
//
//   P.lantern(b, 'lantern_a', x, z, yaw, y, { s, id, group, dead, power, reach, live })
//       in a land's make(b) or a landmark's build(b), in their own coordinates. y: the hook's height for what hangs. dead: it
//       never burns. group: P.lampGroup's when left out. Returns the lamp's place { x, y, z }, or null when it is dead.
//   P.lampGroup(x, z)      (the world's metres) the group of a lamp standing there:
//       'street-0' .. 'street-2'   along the way from a mirror (P.MIRRORS) to the altar: dark until that mirror is turned, and
//                                  from then on nothing puts them out: a road of light home
//       'street-3'                 from the altar to the Sun Gate: dark until dawn
//       'lamps-1', 'lamps-2', 'lamps-3'   all others, in districts of a few hundred metres: they burn from the start and go
//                                  out when the eclipse is deep, when it turns, and at totality
//   P.LAMPS                each lamp's flame, by the name of its part: { at: [x, y, z], size, reach, power, color }
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const AMBER = Object.freeze([1, .55, .2]), EMBER = Object.freeze([1, .45, .14]);
  const flame = (x, y, z, size, reach, power, color = AMBER) => Object.freeze({ at: Object.freeze([x, y, z]), size, reach, power, color });
  P.fixed(() => {});   // (nothing of its own: so that the worker, which loads what puts things down, knows this file too)
  P.AMBER = AMBER;
  P.LAMPS = Object.freeze({
    lantern_a: flame(0, -.28, 0, .5, 8, 1), lantern_b: flame(0, -.51, 0, 1, 11, 1.5), lantern_post: flame(0, 2.87, 0, 1, 13, 1.6), lantern_wall: flame(0, -.35, .51, .5, 8, 1),
    lantern_string_6: flame(-.09, -.81, 0, .2, 9, 1.2), lantern_string_9: flame(2.6, -1, 0, .2, 9, 1.6), brazier: flame(0, 1.2, 0, 2, 11, 1.6, EMBER), stall_lanterns: flame(-.36, 1.82, .7, .5, 12, 2),
    oil_lamps: flame(-.19, .28, .06, .2, 5, .6), salt_candles: flame(.03, .57, -.01, .25, 7, .9), votives_a: flame(.03, .255, -.11, .12, 4.5, .55), votives_b: flame(0, .295, 0, .14, 5.5, .7),
    clay_lamps: flame(.02, .09, .075, .08, 3.5, .45), lantern_ship: flame(.42, 2.62, 0, 1.2, 9, 1.2)
  });

  /* ---------- the groups ---------- */
  const near = ([ax, az], [bx, bz], x, z) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
  const { bell, chapel, observatory, gate } = P.PLACES;
  // Each way as the corners it turns at.
  P.STREETS = Object.freeze([[[bell.x, bell.z], [0, bell.z], [0, 0]], [[chapel.x, chapel.z], [0, chapel.z]], [[observatory.x, observatory.z], [0, observatory.z], [0, 0]], [[gate.x, gate.z], [0, observatory.z]]].map(Object.freeze));
  P.lampGroup = (x, z) => {
    if (Math.abs(x) < 280 && Math.abs(z) < 480) for (let i = 0; i < P.STREETS.length; i++) { const s = P.STREETS[i]; for (let k = 1; k < s.length; k++) if (near(s[k - 1], s[k], x, z) < 13) return 'street-' + i; }
    const v = P.noise(x / 230, z / 230, 631) * .7 + P.noise(x / 90, z / 90, 632) * .3; return v < .42 ? 'lamps-1' : v < .56 ? 'lamps-2' : 'lamps-3';
  };

  P.lantern = (b, part, x, z, yaw = 0, y = 0, { s = 1, id, group, dead = false, power = 1, reach = 1, live = .6 } = {}) => {
    const l = P.LAMPS[part]; if (!l) throw new Error('Helion has no lamp named ' + part);
    b.add(part, x, z, yaw, s, y); if (dead) return null;
    const c = Math.cos(yaw), n = Math.sin(yaw), [lx, ly, lz] = l.at, at = { x: x + (lx * c + lz * n) * s, y: y + ly * s, z: z + (lz * c - lx * n) * s };
    group = group || P.lampGroup(b.x0 + x, b.z0 + z);
    b.lamp(at.x, at.y, at.z, l.color, l.size * s, { reach: l.reach * reach, power: l.power * power, id, group, live }); b.whileLit(id || group, part + '_lit', x, z, yaw, s, y);
    return at;
  };
  return P;
});
