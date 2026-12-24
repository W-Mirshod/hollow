// The Hollow: the three giants of Helion as parts: Fallen Helios, the Whale and Leviathan, and what lies about them. The
// shapes: scripts/helion/build/giants.mjs. Where they lie: landmarks-giants.js. A giant is several parts, each round its own
// middle; the solids leave open what looks open: the mouth of Helios and the breach behind it, the vault of his breast, the
// whale's ribs, the way between Leviathan's jaws.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const box = (hx, hz, h, more) => ({ hx, hz, h, ...more }), post = (r, h, x = 0, z = 0) => ({ r, h, x, z });
  // Walls of `half` metres' half thickness from point to point [x, z], h high (from y0).
  const walls = (half, h, pts, y0 = 0) => pts.slice(1).map((b, i) => { const a = pts[i], dx = b[0] - a[0], dz = b[1] - a[1]; return box(Math.hypot(dx, dz) / 2, half, h, { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(-dz, dx), y0 }); });
  const round = (deg, r) => [Math.sin(deg * Math.PI / 180) * r, Math.cos(deg * Math.PI / 180) * r];
  const both = list => list.flatMap(s => [s, { ...s, x: -s.x, yaw: -(s.yaw || 0) }]);

  /* ---------- Fallen Helios ---------- */
  // The head stands on its neck and looks to +z and up. In through the mouth (+z, 2.6 m wide, 2.4 m high), out through the
  // breach behind (-z). helios_skull is the iron and stone inside it: put both at the same place. Light: (0, 2.4, -.6).
  P.part('helios_head', { size: [11.8, 10.8, 12], far: 1500, macro: true, keep: 5.4, roof: { hx: 2, hz: 2.4, h: 7.4 }, solid: [
    ...walls(.42, 7, [[26, 2.75], [45, 2.45], [70, 2.4], [90, 2.4], [112, 2.5], [135, 2.85], [152, 3.2]].map(p => round(...p))),
    ...walls(.6, 7, [[200, 4.6], [214, 4.3], [232, 3.95], [255, 3.35], [275, 3.05], [300, 3.0], [318, 2.75], [328, 2.95]].map(p => round(...p))), post(.8, 3, -1.15, -5),
    box(2.6, 2.9, 7.6, { z: -.6, y0: 5.4 }) ] });
  P.part('helios_skull', { size: [5.6, 6.6, 7], far: 150, shadow: false, solid: [box(.66, .62, 2.4, { x: -1.32, z: -1.02, yaw: .25 })] });
  // The right hand, up out of the salt from the wrist, its palm to +z.
  P.part('helios_hand', { size: [7.8, 9, 4.4], far: 1500, macro: true, keep: 3, solid: [box(1.8, 1.15, 5), box(.8, .8, 5, { x: 2, z: .5, y0: 1.2 }), box(2.2, .8, 9, { y0: 4 })] });
  // The front of his trunk, a vault 15 m long and 5 high: open at both ends (the neck at -z, the loins at +z) and at the arms.
  P.part('helios_chest', { size: [16.3, 5.5, 15.1], far: 1100, macro: true, keep: 8, roof: { hx: 5.4, hz: 6.4, h: 4.6 }, solid: [
    ...both([box(1.75, 1.0, 3.2, { x: 5.7, z: -6.35, yaw: -.12 })]), ...both(walls(.5, 3.4, [[6.1, -5.2], [6.15, -2], [5.75, .4], [5.0, 3.4], [4.7, 7]])), box(5, 7, 5.4, { y0: 3 }) ] });
  // His plinth, 2.9 m high, the left foot still on it (toes to +z); iron stands where the right one was.
  P.part('helios_foot', { size: [16.2, 9.8, 17], far: 1500, macro: true, keep: 8.4, solid: [box(6.4, 6.6, 2.9), box(1.7, 4.6, 7.6, { x: -2.3, z: .4, y0: 2.9 })] });
  // A shin on its side, along x, the knee at -x, open at both ends (too low to enter).
  P.part('helios_shin', { size: [17.2, 3.1, 6.4], far: 700, macro: true, keep: 7, solid: [box(6.7, 1.65, 2.9)] });
  P.part('helios_ray', { size: [2.2, 4.2, 1.1], far: 380, keep: 1, solid: post(.42, 4, -.85, -.2) });          // a ray of his crown, stuck in the ground by its point
  P.part('helios_plates', { size: [4.6, .9, 2.8], far: 170, keep: 1.8, solid: post(.6, .8) });                   // three plates of his skin

  /* ---------- the Whale ---------- */
  // Modelled as one body, the head to +z, the open side to +x; put them on the body's axis at these places: ribs z 1.4,
  // skin z 1.9, head z 11.6, tail x -1.6 z -10.2, shrine z -3.
  P.part('whale_ribs', { size: [7.6, 6.4, 13.1], far: 900, macro: true, keep: 6.5, solid: [[1.85, -6], [2.35, -4.5], [2.62, -3.5], [2.92, .8], [2.83, 4.55], [2.65, 5.12]].map(p => post(.22, 4.4, ...p)) });   // the six ribs that still stand on the open side; the way in is between them
  P.part('whale_skin', { size: [5.9, 5.6, 13.9], far: 900, macro: true, keep: 6.5, roof: { hx: 2.4, hz: 5.6, h: 4.8, x: -1 }, solid: [...walls(.3, 4.4, [[-1.85, -7], [-2.45, -4], [-2.85, -1], [-2.95, 1.6], [-2.75, 4], [-2.3, 6.2]]), box(2.6, 5.6, 5.6, { x: -.4, y0: 4 })] });
  P.part('whale_head', { size: [7, 5.1, 8.3], far: 900, macro: true, keep: 4.4, solid: [...walls(.32, 1.6, [[-2.6, -1.7], [-2.75, .2], [-2.3, 2.1], [-1.4, 3.9]]), ...walls(.32, 1.4, [[2.95, -1.8], [3.5, 0], [3.4, 2], [2.7, 3.9]]), box(1.8, 1, 5, { z: -2.7, y0: 2.6 }), box(1.2, 2.6, 4.6, { z: .4, y0: 3 })] });
  P.part('whale_tail', { size: [8.9, 4.3, 14.8], far: 900, macro: true, keep: 5.5, solid: [box(1.75, 1, 4, { x: 1.55, z: 4.9 }), box(1.25, 1.5, 3, { x: 1.45, z: 2.5 }), box(.75, 2.3, 1.7, { x: 1, z: -1 }), box(.85, 1, .9, { x: .3, z: -4 })] });
  // An altar of its own bones with a gilded sun and some forty candles. The front to +z. Lamps at (0, 1.5, 0), (-1.1, .7, .4), (1.1, .7, .4).
  P.part('whale_shrine', { size: [3.3, 2.7, 2.7], far: 170, keep: 1.8, solid: [post(.8, 2.2, 0, -.35), post(.5, .6, -1.12, .12), post(.54, .6, 1.1, .18)] });
  P.part('giants_candles', { size: [.8, .5, .7], far: 90, keep: .4, shadow: false });                             // a handful of candles in their own wax; the flame at (0, .32, 0)
  // The corner of a house it fell on: a wall along x (one window) and one along z at +x; and a low heap of the same.
  P.part('whale_wall', { size: [5.9, 4.9, 5], far: 420, keep: 3, solid: [box(2.6, .26, 3.4), box(.28, 2, 3, { x: 2.4, z: -2 }), post(.9, .8, -.2, -1.1)] });
  P.part('whale_rubble', { size: [4.8, 1.3, 3.5], far: 240, keep: 1.9, solid: box(1.35, .9, 1) });

  /* ---------- Leviathan ---------- */
  // Modelled as one body, the land toward +z; put on its axis at these places: neck z -8.5, head z 32, jaw z 30, the near arm
  // (leviathan_arm) x -18.5 z -9, the far-reaching one (leviathan_reach) x 18.5 z -.5. It stands half as large again as it
  // was modelled (scale 1.5), its own z = 0 four metres behind the sea's foot: neck and shoulders then go 60 m back into the
  // hollow of the wave, and nothing of it is solid beyond the foot.
  const HUGE = { far: 2600, macro: true };
  // A hand: its heel, five fingers and the web between them. As in the builder: where it stands, which way, how far spread.
  const hand = (x, z, yaw, spread, size) => [post(3.1, 5, x, z), post(3.6, 2, x + Math.sin(yaw) * 3, z + Math.cos(yaw) * 3), ...[-1, -.52, -.05, .42, .95].flatMap((q, i) => { const L = [6.3, 8.2, 8.8, 8, 5.6][i] * size, a = yaw + q * spread, at = t => [x + Math.sin(a + q * .12 * t) * (1.4 + L * t), z + Math.cos(a + q * .12 * t) * (1.4 + L * t)]; return walls(.72, 2.4, [at(.2), at(1.02)]); })];
  P.part('leviathan_neck', { size: [23, 40, 60], ...HUGE, keep: 1, solid: [box(6.4, 3.2, 36, { z: 15.15, y0: 21 }), box(6, 6, 33, { z: 23.95, y0: 18.5 })] });
  P.part('leviathan_head', { size: [18.6, 22.3, 28.9], ...HUGE, keep: 1, solid: [box(6.6, 5, 28, { z: -7, y0: 16.5 }), box(5.8, 5, 23, { z: 2.5, y0: 14 }), box(4.4, 3.6, 18, { z: 10, y0: 11 })] });    // the palate hangs 10 to 17 m up, teeth to 7.5
  P.part('leviathan_jaw', { size: [20.6, 20.6, 27.1], ...HUGE, keep: 10, solid: both([box(1.5, 5.2, 4, { x: 6.2, z: 8.6, yaw: -.12 }), box(1.8, 3, 9, { x: 7.4, z: 1.5, y0: 3 }), box(1.9, 4, 18, { x: 7.9, z: -5, y0: 6.5 })]) });   // two pillars; between them a way 9 m wide
  P.part('leviathan_arm', { size: [17.5, 34.2, 58.5], ...HUGE, keep: 8, solid: [...hand(-.2, 16.8, .14, .78, 1.12), box(3, 2.8, 24, { x: -.6, z: 14.8, y0: 4 }), box(4, 2.7, 33, { x: .6, z: 14.5, y0: 23 })] });
  P.part('leviathan_reach', { size: [17.3, 34.5, 75.6], ...HUGE, keep: 8, solid: [...hand(.1, 25.7, -.3, .82, 1.2), box(2.6, 3, 9, { x: .8, z: 22.4, y0: 4 }), box(3, 3.4, 18, { x: 1.9, z: 17.8, y0: 8 }), box(3.4, 3.4, 26, { x: 2.7, z: 12.4, y0: 16 }), box(4, 4.4, 33, { x: 1.2, z: 8.05, y0: 24 })] });
  P.part('leviathan_crown', { size: [37.2, 35, 9], far: 2600, macro: true, keep: 1, shadow: false });       // the water it broke through, torn and frozen, round a neck 20 m thick: its middle is its origin, its ends reach to +z
  P.part('leviathan_spray', { size: [5.4, 4.7, 4.8], far: 620, macro: true, keep: 2.4, solid: post(1.6, 3) });    // spray frozen as it struck, leaning to +z
  return P;
});
