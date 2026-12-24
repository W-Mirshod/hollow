// The Hollow: Helion's great works: the aqueducts, the city wall, the Arena. The shapes: scripts/helion/build/works.mjs;
// where they stand: aqueducts.js. Fields: see part() in public/plain/world.js.
//
// How they join
//   aqueduct_*   bays 12 m apart along x, arches open along z; +z the lee side, where the salt lies deeper. Lay a line with
//                every bay turned the same way. A run ends in an aqueduct_broken (its whole pier at -x: turn it by PI for a
//                run that begins); a pier alone stands where two bays would meet, aqueduct_fallen in the middle of one.
//   city_wall    12 m along x, +z outward. Ends are open: a wall_end or a wall_tower stands with its middle on them.
//   arena_*      a ring, origin 47.5 m from its middle, +z outward: 28 bays of 11 degrees, 4 gates of 13 (aqueducts.js).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const box = (hx, hz, h, more) => ({ hx, hz, h, ...more }), round = (r, h, more) => ({ r, h, ...more });

  /* ---------- the aqueducts: seen across the salt from more than a kilometre ---------- */
  // Two half piers, what lies over the arch. (Above 6.7 m nothing stops a survivor, only bullets.)
  const pier = f => box(.92, 1.8, 12, { x: f * 5.1 }), over = (hx, h = 17) => box(hx, 1.2, h, { y0: 11 });
  const AQ = (name, size, solid, more) => P.part(name, { size, solid, far: 1200, macro: true, keep: 3, ...more });
  AQ('aqueduct_bay', [12.6, 17, 6], [pier(-1), pier(1), over(6)]);                    // 8.4 m clear between the piers
  AQ('aqueduct_leak', [13.4, 17.1, 7.4], [pier(-1), pier(1), over(6), round(1.7, 12, { x: -4.7, z: 1.8 })]);   // a frozen fall over its pier at -x; one passes at +x
  AQ('aqueduct_road', [24.6, 17, 6.2], [box(1.32, 1.8, 12, { x: -10.8 }), box(1.32, 1.8, 12, { x: 10.8 }), over(12)]);   // two bays long: 19 m clear, 10.8 m high
  AQ('aqueduct_broken', [11.8, 17, 7], [pier(-1), box(2.1, 1.2, 17, { x: -3.9, y0: 11 }), round(1.5, 1.8, { x: 1.9, z: -.4 }), round(.8, 1.1, { x: 3.7, z: 1.3 })]);
  AQ('aqueduct_pier', [7.4, 12.7, 5.6], [box(1.8, 1.8, 12)]);
  AQ('aqueduct_fallen', [12.4, 4.4, 6.4], [round(1.9, 2.4, { x: -2.3, z: .1 }), round(1.9, 2, { x: .8, z: .5 }), round(1.6, 1.8, { x: 3.4, z: -.4 })]);

  /* ---------- the city wall ---------- */
  P.part('city_wall', { size: [12.6, 9.05, 5.6], solid: box(6, 1.62, 8.2), far: 620, macro: true, keep: 5 });
  P.part('wall_breach', { size: [12.6, 8.6, 8.6], far: 560, macro: true, keep: 5, solid: [                 // 6 m clear in the middle
    box(1.4, 1.6, 6, { x: -4.55 }), box(1.4, 1.6, 6, { x: 4.55 }), round(1.35, 1.7, { x: 4.8, z: 2.9 }), round(1.35, 1.7, { x: -4.8, z: -2.9 })] });
  P.part('wall_tower', { size: [11, 13.9, 10.4], solid: round(4.3, 13), far: 900, macro: true, keep: 5 });     // a fire on its roof burns at (0, 13.7, 0)
  P.part('wall_end', { size: [4.6, 9.8, 6.6], solid: box(1.4, 2.2, 9), far: 620, macro: true, keep: 2.6 });

  /* ---------- the Arena ---------- */
  // z in a bay's own space: metres from the ring's middle less 47.5. The stands are three boxes, each as wide as the
  // wedge is at its inner side, so that none reaches into a gate beside it.
  const z = r => r - 47.5, half = r => Math.sin(5.5 * Math.PI / 180) * r;
  const stand = (a, b, h) => box(half(a) + .12, (b - a) / 2, h, { z: z((a + b) / 2) }), STANDS = [stand(39.3, 42.8, 3.4), stand(42.8, 46.4, 5), stand(46.4, 50, 6.4)];
  // the outer wall's piers stand at the joints and between the two arches: 3.2 m clear
  const outer = (t, h) => ({ hx: .98, hz: .82, h, x: Math.sin(t * Math.PI / 180) * 54.2, z: Math.cos(t * Math.PI / 180) * 54.2 - 47.5, yaw: t * Math.PI / 180 });
  const WALK = { hx: 5.15, hz: 1.75, h: 5.2, z: z(51.75) }, arcade = h => [outer(-5.5, h), outer(0, h), box(5.2, 2.4, 6.5, { y0: 4.6, z: z(52.6) })];
  const AR = (name, size, solid, more) => P.part(name, { size, solid, far: 1100, macro: true, keep: 7, ...more });
  AR('arena_bay', [11.2, 14, 17.8], [...STANDS, ...arcade(12)], { roof: WALK });
  AR('arena_bay_broken', [11.2, 14, 17.8], [...STANDS, ...arcade(9)], { roof: WALK });     // whole at -x, its upper storey fallen toward +x
  AR('arena_bay_broken_b', [11.2, 14, 17.8], [...STANDS, ...arcade(9)], { roof: WALK });   // whole at +x
  AR('arena_bay_ruin', [11.1, 5.3, 20], [STANDS[0], box(4.4, 5.6, 3, { z: z(48.4) }), box(4.6, 1.4, 1.6, { z: z(55) })]);
  // 8 m clear and open to the sky, then a vault 9 m high; doors 2.7 m wide on both hands into the passage under the seats
  const both = q => [q(-1), q(1)];
  AR('arena_gate', [13.6, 18.2, 19], [...both(f => box(.5, .6, 3.3, { x: f * 4.5, z: z(39.2) })), ...both(f => box(.42, 5.35, 6, { x: f * 4.43, z: z(45) })), ...both(f => box(1.1, .55, 14, { x: f * 5.11, z: z(49.85) })),
    ...both(f => box(1.1, 1.6, 14, { x: f * 5.11, z: z(54.7) })), ...both(f => box(1.1, 1.4, 14, { x: f * 5.11, z: z(51.75), y0: 3.7 })), box(4, 3.5, 15, { z: z(52.8), y0: 9.2 })], { roof: { hx: 6.2, hz: 3.5, h: 9, z: z(52.8) } });
  // Five of the dead side by side, 3.5 m, the feet at the origin's height, the seat .45 over it behind them (-z); they look
  // toward +z.
  for (const n of ['a', 'b', 'c']) P.part('arena_spectator_' + n, { size: [3.5, 1.45, 1], far: 300, keep: 1.8 });
  // the awning's masts, their foot at the origin: they stand on the ledge under the crest, 12.75 m up, 55.5 m from the middle
  P.part('arena_mast', { size: [.6, 9.7, .6], far: 1100, macro: true }); P.part('arena_mast_rag', { size: [.6, 9.4, 4.9], far: 1100, macro: true });   // the rag streams toward +z
  P.part('arena_sun', { size: [18.8, .25, 19], far: 260, keep: 10, shadow: false });                          // the bronze sun in the sand: one walks and drives over it
  P.part('arena_bowl', { size: [1.6, 1.75, 1.6], solid: round(.5, 1.7), far: 260, keep: .7 });             // a bronze bowl on a white foot; its fire at (0, 1.75, 0)
  P.part('arena_salt', { size: [9, 2.6, 6], solid: round(1.9, 2.2), far: 420, keep: 3.5 });                // a drift; its steep side toward -z
  return P;
});
