// The Hollow: the end of the way in Helion: the Sun Altar in its Wheel, and the Sun Gate in the cleft of the Standing Sea.
// The tools: core.js. Which stone rises when: machines.js (doors 'wheel-0' .. 'wheel-7', 'lens', 'lens-lit', 'gate-w', 'gate-e').
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, atan2, abs, floor, min } = Math, TAU = PI * 2, RAD = PI / 180, { place } = P.CORE, EMBER = [1, .45, .14];
  // An angle round the altar, 0 the south, as a place `r` metres out; and the yaw of what stands there and looks inward.
  const polar = (a, r) => [sin(a) * r, cos(a) * r];

  /* ================================================================ the Sun Altar */
  // The heart of it is empty: forty metres of flags round the dais, for whatever will be fought there. Those who were let in
  // kneel in the eighths between the gateways, their backs to the Wheel; the priests stand in the north and look on.
  place({
    id: 'altar', name: 'The Sun Altar', x: 0, z: 0, r: 100,
    build(s) {
      const { arm, lens, table, flame } = P.MACHINES.altar;
      s.paint('salt', 0, 0, 106, .06, .1, true); s.paint('paved', 0, 0, 108, .98, .12); s.keep(0, 0, 40);
      for (let k = 0; k < 8; k++) for (const d of [13, 24, 33]) { const [x, z] = polar((k * 45 + d) * RAD, 84); s.paint('salt', x, z, 9, .8, .8); }   // what has drifted against the Wheel
      for (let k = 0; k < 8; k++) s.lane([polar(k * PI / 4, 38), polar(k * PI / 4, 104)], 5.4);
      // the dais, the table, the arms of the giant below, and what they hold
      s.add('altar_dais', 0, 0); s.add('altar_table', 0, 0, 0, 1, table);
      s.add('altar_arm', arm, 0, 0); s.add('altar_arm', -arm, 0, PI); s.add('lens_ring', 0, 0, 0, 1, lens); s.door('lens', 'lens_glass', 0, 0, 0, 1, lens); s.door('lens-lit', 'lens_glass_lit', 0, 0, 0, 1, lens);
      for (let k = 0; k < 8; k++) {
        const a = (k + .5) * PI / 4, [x, z] = polar(a, 10.9); s.add('altar_brazier', x, z, a); s.lamp(x, flame, z, EMBER, 1.6, { reach: 14, power: 1.7, id: 'altar', live: .7 }); s.whileLit('altar', 'altar_embers', x, z, a, 1, 1.24);
      }
      // the rays in the paving: sixteen from the dais, and eight long ones out to the gateways
      for (let k = 0; k < 16; k++) { const a = k * PI / 8, [x, z] = polar(a, k & 1 ? 17.2 : 19.5); s.add('altar_ray', x, z, a, k & 1 ? .8 : 1.05); }
      for (let k = 0; k < 16; k++) { const a = (k + .5) * PI / 8, [x, z] = polar(a, 35); s.add('altar_ray', x, z, a, .7); }
      for (let k = 0; k < 8; k++) { const [x, z] = polar(k * PI / 4, 57); s.add('altar_ray', x, z, k * PI / 4 + PI, 1.5); }
      // the Wheel
      for (const q of P.WHEEL.parts) s.add(q.part, q.x, q.z, q.yaw);
      P.WHEEL.gates.forEach((g, k) => s.door('wheel-' + k, g.slab, g.x, g.z, g.yaw));
      // four priests in the north, before those who kneel, and what lies at the southern and the northern gateway
      for (const d of [112.5, 157.5, 202.5, 247.5]) { const a = d * RAD, [x, z] = polar(a, 63); s.set('priest_giant', x, z, a + PI); s.keep(x, z, 3.4); }
      for (const f of [-1, 1]) { s.set('sphinx_veiled', f * 8.6, 101.5, 0, 1.15); s.set('sphinx_veiled', f * 8.6, -101.5, PI, 1.15); }
      for (const [x, z] of [[-7, 76], [7, 60], [-7, 44], [7, -44], [-7, -60], [7, -76]]) { s.lantern('lantern_post', x, z, s.rand(0, TAU)); s.keep(x, z, .8); }
      s.set('fallen_head', ...polar(62 * RAD, 51), 62 * RAD + PI - .5, 1.1); s.set('hand_reaching', ...polar(296 * RAD, 49), 1.2, 1.5); s.set('temple_basin', ...polar(-22.5 * RAD, 52), 0, 1); s.set('temple_basin', ...polar(22.5 * RAD, 52), 1, 1);
      // Who kneels here: in the eighths, thickest at the wall, a few out in front of the others.
      const eighth = (x, z) => { const a = atan2(x, z) / PI * 4; return abs(a - floor(a) - .5) * 90; };   // degrees from an eighth's middle, 0 .. 45
      s.crowd(-86, 86, -86, 86, { full: (x, z) => { const r = hypot(x, z); return r > 86.5 || r < 50 ? 0 : eighth(x, z) > 27 ? 0 : (r - 50) / 36 * .8; } });
      s.strew(['dead_crawl', 'skeleton_lying', 'wrapped_long', 'dead_embrace'], 7, s.ring(44, 70), { yaw: (x, z) => atan2(x, z) + s.rand(-.5, .5) });
      s.strew(['rubble_m', 'rubble_l', 'marble_scatter', 'blocks_loose', 'rubble_s'], 22, s.ring(74, 99)); s.strew(['mask_gold', 'sun_string', 'begging_bowls', 'skulls_three', 'sandals', 'hair_braids'], 14, s.ring(16, 84), { r: .5, sink: 0, tilt: 0 });
      s.loot('cells', ...polar(-22.5 * RAD, 55.6)); s.loot('med', ...polar(158 * RAD, 59)); s.graves(34, s.ring(24, 97));
    }
  });

  /* ================================================================ the Sun Gate */
  place({
    id: 'gate', name: 'The Sun Gate', x: P.PLACES.gate.x, z: P.PLACES.gate.z, r: 66,
    build(s) {
      const { hinge, door, ring, stair } = P.MACHINES.gate;
      s.paint('salt', 0, 14, 40, .46, .7, true); s.paint('paved', 0, 10, 46, .95, .3); s.strip('salt', 0, 26, 0, 66, 8.5, .04, .35, true); s.strip('salt', 0, 0, 0, 26, 7, .26, .5, true);   // (whiter toward the doors: in the last night that is the light one has here) s.lane([[0, 0], [0, 66]], 5.6);
      s.add('gate_portal', 0, 0); s.door('gate-w', 'gate_leaf', -hinge, door, 0); s.door('gate-e', 'gate_leaf', hinge, door, PI); s.add('gate_ring', 0, 0, 0, 1, ring);
      for (let k = 0; k < 6; k++) s.add('gate_stair', 0, stair - 30 * k, 0, 1, 12 * k);
      s.keep(0, 0, 12); for (const f of [-1, 1]) s.keep(f * 12, 5, 5);
      // The last columns: six of the great ones on either hand, and between them the veils of whoever was led through here.
      for (const f of [-1, 1]) for (const z of [21, 45]) {
        s.add('colonnade_run', f * 18.5, z, f * PI / 2); for (const q of [-6.4, 0, 6.4]) s.keep(f * 18.5, z + q, 2);
        for (const q of [-3.2, 3.2]) if ((z + q * f) % 5 > 1) s.add('veil_gate', f * 18.5, z + q, PI / 2, 1.34, 12.95);
      }
      // two fires before the doors, and the lamps of those who did not go in
      for (const f of [-1, 1]) {
        s.set('temple_burner', f * 7.6, 15, 0, 1.25); s.lamp(f * 7.6, 1.95 * 1.25, 15, [1, .45, .14], 1.8, { reach: 15, power: 1.9, id: 'gate', live: .7 });
        s.set('sandal_pile', f * 8.8, 20.6, f, 1.1); s.set('dead_heap', f * 6.2, 6.4, f * .25); s.lantern('votives_b', f * 6.4, 8.8, 0, 0, { id: 'gate' }); s.keep(f * 6.4, 8.8, .8);
        s.set('column_b', f * 11.8, 62, 0);
      }
      s.add('staffs', -5.1, 5.3, 0); s.add('staffs', 5.3, 5.25, 0);
      // the last stand: nobody knelt closer to the sun than these
      s.crowd(-38, 38, 9, 64, { row: 2.2, step: 1.6, full: (x, z) => { const w = abs(x); return w < 5.4 ? 0 : hypot(x, z) > 65 || w > 16 && w < 21.5 ? 0 : (w < 16 ? .82 : .4) * min(1, .45 + (64 - z) / 60); } });
      s.strew(['rubble_m', 'rubble_l', 'column_drum', 'column_capital'], 9, () => [(s.chance(.5) ? 1 : -1) * s.rand(20, 42), s.rand(6, 40)]); s.strew(['salt_thorns', 'salt_boulder', 'salt_thorns_low', 'wrack_planks', 'driftwood'], 12, () => [(s.chance(.5) ? 1 : -1) * s.rand(18, 52), s.rand(7, 16)], { yaw: 0 });
      s.loot('ammo', -13.4, 11.4); s.loot('med', 13.6, 11.8); s.graves(18, s.box(-46, 46, 10, 62));
    }
  });
  return P;
});
