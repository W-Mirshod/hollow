// The Hollow: the three mirrors of Helion, and the Hall of Hours. Each has room to fight (some 12 m clear round the crank),
// several ways in, and one thing by which it is known from afar: the bell under its web of lanterns; the white fig that
// burst a round chapel; a split dome before a half ring of columns; a stair into the air. The tools: core.js.
//   P.BELL   { x, y, z }   where the great bell hangs
//
// The towers stand where streets cross: a car goes round them. Metres from each place's middle; z grows to the south.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, atan2, abs } = Math, TAU = PI * 2, RAD = PI / 180, { place, heliostat, KNEEL } = P.CORE, EMBER = [1, .45, .14];
  // An angle round a place's middle, 0 the south, PI / 2 the east; and the yaw with which something there looks inward.
  const polar = (a, r) => [sin(a) * r, cos(a) * r], inward = (x, z, cx = 0, cz = 0) => atan2(cx - x, cz - z);

  /* ================================================================ Bell Square */
  // Whoever came to the market met here. White houses on four sides, the tower in the crossing like a maypole, strings of
  // lanterns from it to every front, and beside the way in from the south, dark against the red water, the great bell.
  //   the houses: part, x, z, yaw, how many windows are lit
  const S = 0, N = PI, E = PI / 2, W = -PI / 2;       // the way a front looks
  const BLOCKS = [
    ['house_g', -13, -25, S, 2], ['house_f', 11, -27, S, 2], ['house_a', 25, -25, W, 1],
    ['house_j', 25, -17, W, 1], ['house_open_a', 25, -9, W, 1], ['house_h', 25, 9, W, 0], ['house_c', 27, 21, W, 1],
    ['house_e', 11, 27, N, 3], ['house_open_c', -9, 25, N, 1], ['house_a', -17, 25, N, 1],
    ['house_ruin', -25, -21, E, 0], ['house_b', -25, -9, E, 3], ['house_d', -27, 9, E, 1], ['house_j', -25, 17, E, 1]
  ];
  P.BELL = Object.freeze({ x: P.PLACES.bell.x - 12.2, y: 5.2, z: P.PLACES.bell.z + 8.4 });
  place({
    id: 'bell', name: 'Bell Square', x: P.PLACES.bell.x, z: P.PLACES.bell.z, r: 43,
    build(s) {
      const q = heliostat(s, 0); s.paint('salt', 0, 0, 30, 0, .3, true); s.paint('paved', 0, 0, 27, .95, .25); s.lane([[-44, 0], [44, 0]], 4.6); s.lane([[0, -44], [0, 44]], 4.6); s.keep(19, -25, 2.2); s.keep(-25, -15, 2.2); s.keep(25, 15, 2.2);
      for (const [part, x, z, yaw, lit] of BLOCKS) { s.set(part, x, z, yaw); if (lit) P.lightHouse(s, s.pick(['lamps-2', 'lamps-3']), part, x, z, yaw, lit, yaw); }
      P.hangDoor(s, 'bell-house', 'house_open_a', 25, -9, W);
      // the bell, and what was laid down before it
      const bx = P.BELL.x - s.x0, bz = P.BELL.z - s.z0; s.set('bell_frame', bx, bz); s.keep(bx, bz, 4.6); s.door('bell', 'bell_great', bx, bz, 0, 1, P.BELL.y);
      s.set('bell_heap', bx + 4.6, bz + 1.8, 1); for (const [x, z, k] of [[-3.9, 1.6, 0], [3.2, 3.1, 2.2], [-2.6, 3.4, 4]]) { s.lantern('votives_a', bx + x, bz + z, k, 0, { group: 'lamps-3' }); s.keep(bx + x, bz + z, .5); }
      for (const [x, z] of [[-1.7, 4.4], [.6, 5.3], [3, 4.7], [-3.9, 5.2]]) { s.add(s.pick(KNEEL), bx + x, bz + z, PI + s.rand(-.2, .2), 1); s.keep(bx + x, bz + z, .6); }
      s.set('robe_warning', bx + 6.2, bz - 2.2, .5);
      // eight strings of lanterns from the tower to the fronts: half of them wait for the mirror
      for (let k = 0; k < 8; k++) { const a = (k >> 1) * PI / 2 + (k & 1 ? 1 : -1) * 31 * RAD; for (const [r, y] of [[2.4 + 5.45, 9.6], [2.4 + 16.4, 9.1]]) s.lantern('lantern_string_9', sin(a) * r, cos(a) * r, a - PI / 2, y, { s: 1.2, group: k & 1 ? 'street-0' : 'lamps-3', reach: 1.25, power: 1.25 }); }
      // the four mouths of the square: an arch in the north, torn cloth over the others
      s.add('arch_lane', 0, -23, 0, 1.55); s.lantern('lantern_b', 0, -22.6, .3, 5.9, {}); s.add('awning_9', 0, 26, 0, 1.12, 7.4); s.add('awning_9', -26.5, 0, E, 1.12, 7); s.add('rag_rope_6', 27, 0, E, 1.66, 8.2);
      // the stalls stand along the other sides; behind them one is out of the way
      for (const [part, x, z] of [['stall_jars', -17, -8.2], ['stall_cloth', -14.6, -14], ['stall_bones', -8.4, -17], ['stall_spice', 8, 16.8], ['stall_crushed', 16.6, 14.6]]) s.set(part, x, z, inward(x, z) + s.rand(-.12, .12));
      s.lantern('stall_lanterns', 12.7, 15.4, inward(12.7, 15.4), 0, { group: 'lamps-2' }); s.keep(12.7, 15.4, 1.8);
      s.set('city_fountain', 17.6, -17.4, -PI / 4); s.set('market_cart', -17.6, 17.6, .8); s.set('changer_table', 16.8, 7.6, W); s.lantern('oil_lamps', 16.4, -7.2, W, 0, { group: 'lamps-2' });
      s.add('sign_sun', 21.1, 5.9, 0, 1, 3.4); s.add('sign_sun', -5.2, 21, PI / 2, 1, 3.4); s.add('box_window', 6.8, 20.95, N, 1, 4.6); s.add('banner_wall', -16.4, -20.9, S, 1, .9);
      s.strew(['bales', 'crates', 'amphora_rack', 'baskets', 'rugs', 'jars_spilled', 'canopy_fallen'], 9, s.ring(15, 21.5, -1.3, 1.3)); s.strew(['amphora', 'amphora_broken', 'birdcage', 'scales', 'skull', 'sandals'], 9, s.ring(12, 20.6), { r: .5, sink: 0, tilt: 0 });
      s.strew(['rubble_m', 'crates', 'amphora_rack', 'rubble_s', 'bone_heap'], 9, s.ring(31, 41)); s.graves(12, s.ring(12, 40));
      s.loot('ammo', 24.4, -9.4); s.loot('med', -9.6, 25.6); void q;
    }
  });

  /* ================================================================ the Ash Chapel */
  // Twenty-four walls in a ring without a roof, and ash to the ankles. The fig was a seedling in a pot on the altar; it has
  // broken out through the south-east. From the avenue one comes in under the arch.
  const ROUND = 23, FIG = [12.6, 12.2], GONE = new Set([23, 0, 5, 6, 11, 12, 17, 18, 2, 3]), TORN = { 1: 1, 4: -1, 14: -1, 20: 1 };   // (1: broken off toward its +x)
  place({
    id: 'chapel', name: 'The Ash Chapel', x: P.PLACES.chapel.x, z: P.PLACES.chapel.z, r: 33,
    build(s) {
      heliostat(s, 1); s.lane([[-34, 0], [34, 0]], 4.2); s.lane([[0, -34], [0, 34]], 4.2);
      s.paint('salt', 0, 0, 34, 0, .3, true); s.paint('ash', 0, 0, 31, .95, .45); s.strip('ash', -34, 0, 34, 0, 3.6, .12, .4, true); s.strip('ash', 0, -34, 0, 34, 3.6, .12, .4, true); s.paint('paved', 0, 0, 13, .9, .4); s.paint('ash', 0, 0, 8, .1, .6, true);
      for (let k = 0; k < 24; k++) { if (GONE.has(k)) continue; const a = (k + .5) * 15 * RAD, [x, z] = polar(a, ROUND), torn = TORN[k]; s.set(torn ? 'temple_wall_broken' : k === 9 || k === 15 ? 'temple_wall_door' : 'temple_wall', x, z, torn === -1 ? a + PI : a); s.keep(x, z, 2.6); }
      // its posts at the ways in; the arch over the one from the avenue
      for (const d of [-15, 15, 75, 105, 165, 195]) { const [x, z] = polar(d * RAD, ROUND); s.set('temple_corner', x, z, d * RAD); } s.set('temple_arch', -ROUND - .4, 0, W); s.keep(-ROUND, 6, 3); s.keep(-ROUND, -6, 3);
      // what still stands of the upper wall, and of the ring of columns before it: five metres from one to the next
      for (const [k, part, flip] of [[7, 'temple_wall_broken', 0], [8, 'temple_wall', 0], [9, 'temple_wall', 0], [10, 'temple_wall_broken', 1], [13, 'temple_wall_broken', 0], [21, 'temple_wall_broken', 1]]) { const a = (k + .5) * 15 * RAD, [x, z] = polar(a, ROUND + .1); s.add(part, x, z, a + (flip ? PI : 0), 1, 5.95); }
      const INNER = 2.5 / sin(7.5 * RAD), ring = [[105, 'column_a', 1], [120, 'column_a', 1], [135, 'column_a', 0], [165, 'column_a', 0], [285, 'column_a_broken', 0], [300, 'column_a', 1], [315, 'column_a', 1], [330, 'column_a', 0], [345, 'column_a_stump', 0]];
      for (const [d, part, beam] of ring) { const [x, z] = polar(d * RAD, INNER); s.set(part, x, z, s.rand(0, TAU)); if (beam) { const m = (d + 7.5) * RAD, [bx, bz] = polar(m, INNER * cos(7.5 * RAD)); s.add('temple_architrave', bx, bz, m, 1, 9); } }
      // the fig, what hangs in it, who kneels to it
      const turn = .5, c = cos(turn), n = sin(turn), hook = ([x, y, z]) => [FIG[0] + x * c + z * n, y, FIG[1] + z * c - x * n], tree = P.PARTS.get('fig_giant'); s.add('fig_giant', ...FIG, turn); for (const q of tree.solids) { const [x, , z] = hook([q.x, 0, q.z]); s.keep(x, z, q.r + .9); } s.keep(...FIG, 3.4);
      tree.hooks.forEach((h, i) => { const [x, y, z] = hook(h); if (i % 3 === 1) s.lantern('lantern_b', x, z, s.rand(0, TAU), y - .05, { group: i % 2 ? 'lamps-3' : 'street-1' }); else s.add(i % 3 ? 'hang_bells' : 'hang_shroud', x, z, s.rand(0, TAU), 1, y); });
      for (let i = 0; i < 9; i++) { const a = PI + turn + (i - 4) * .3, x = FIG[0] + sin(a - .3) * (4.7 + (i & 1) * 1.7), z = FIG[1] + cos(a - .3) * (4.7 + (i & 1) * 1.7); if (!s.free(x, z, .5)) continue; s.add(s.pick(KNEEL), x, z, inward(x, z, ...FIG) + s.rand(-.15, .15), 1, -.05); s.keep(x, z, .5); }
      for (const [x, z] of [[-2.9, -2.6], [-3.6, -.6], [1.2, -4]]) { s.lantern('salt_candles', FIG[0] + x, FIG[1] + z, s.rand(0, TAU), 0, { group: 'lamps-3' }); s.keep(FIG[0] + x, FIG[1] + z, .7); }
      // the empty throne in the north-east, and something that still smoulders
      const t = 150 * RAD, [tx, tz] = polar(t, 20.2); s.set('temple_niche', tx, tz, inward(tx, tz)); s.keep(tx, tz, 3); s.lantern('votives_b', tx * .86, tz * .86, inward(tx, tz), 0, { group: 'lamps-3' });
      s.set('olive_charred', -15.6, 6.6, 1.2); s.lamp(-15.6 + sin(1.2) * .95, .55, 6.6 + cos(1.2) * .95, 1, 1, { reach: 9, power: 1.2, group: 'chapel-ember', live: .8 });
      s.set('column_fallen', -16.2, 11.6, .8); s.set('temple_basin', 13.6, -8.8, 0, .9);
      s.strew('ash_heap', 9, s.ring(10, 30), { s: [.7, 1.3], sink: .05 }); s.strew(['rubble_m', 'rubble_l', 'blocks_loose'], 8, s.ring(19, 31)); s.strew(['olive_stump', 'thorn_bush', 'olive_young'], 7, s.ring(25.5, 32)); s.strew(['ox_skull', 'skeleton_lying', 'bone_heap'], 4, s.ring(12, 30)); s.graves(12, s.ring(10, 32));
      s.loot('ammo', tx * .8 + 1.4, tz * .8); s.loot('med', -17, -14.6);
    }
  });

  /* ================================================================ the Observatory */
  // Here they reckoned how the sun might be made to stand. A half ring of the great columns opens to the south, the dome has
  // burst like an egg in its west, and round the tower stand the instruments, each still pointing at that one place in the sky.
  const HALF = 27;                                   // metres to the half ring; its three pieces are 17 m long
  place({
    id: 'observatory', name: 'The Observatory', x: P.PLACES.observatory.x, z: P.PLACES.observatory.z, r: 43,
    build(s) {
      heliostat(s, 2); s.lane([[-44, 0], [44, 0]], 4.4); s.lane([[0, 0], [0, 44]], 4.4);
      const c = P.MIRRORS[2].crank, cx = c.x - P.PLACES.observatory.x, cz = c.z - P.PLACES.observatory.z;
      s.paint('salt', 0, 0, 33, 0, .3, true); s.paint('paved', 0, 0, 30, .95, .3); s.add('obs_platform', cx, cz, c.yaw);
      for (const d of [119.5, 156.5, 193.5]) { const a = d * RAD, [x, z] = polar(a, HALF * cos(18.4 * RAD)); s.add('colonnade_run', x, z, a + PI); for (const q of [-6.4, 0, 6.4]) s.keep(x + cos(a) * q, z - sin(a) * q, 2); }
      for (const [d, part] of [[254, 'column_a_broken'], [102, 'column_a_stump'], [266, 'column_a_stump'], [38, 'column_a'], [322, 'column_a_broken'], [70, 'column_a'], [290, 'column_a']]) { const [x, z] = polar(d * RAD, 25.4); if (s.free(x, z, .9)) s.set(part, x, z, s.rand(0, TAU)); }
      const D = [-20.4, -17]; s.set('obs_dome', ...D, .72, 1.3); s.lamp(D[0] - 1.6, .6, D[1] - 1.8, P.AMBER, 1, { reach: 12, power: 1.6, group: 'lamps-3', live: .5 }); s.lantern('salt_candles', D[0] - 1.6, D[1] - 1.8, 0, 0, { group: 'lamps-3' }); s.add('city_chest_open', D[0] - 3, D[1] - 2.6, .72); s.loot('cells', D[0] - 2.5, D[1] - 2);
      // the instruments
      const [ax, az] = [15.5, -13.5]; s.set('obs_platform', ax, az, .3); s.add('dial_armillary', ax, az, 0, 2.6); s.keep(ax, az, 5); s.lamp(ax, 2.2 * 2.6, az, P.AMBER, 1.6, { reach: 13, power: 1.6, group: 'street-2', live: .3 });
      s.set('dial_quadrant', -13.6, 15.4, 0, 1.7); s.set('dial_astrolabe', -18.8, 7.8, 1.15, 1.35); s.set('dial_pointer', -7.8, 18.6, 0, 1.2); s.set('dial_orrery', 20, 15.6, inward(20, 15.6), 1.6); s.set('dial_gear', 10.8, 20.6, 2.4, 1.3); s.set('dial_gear', -11.6, -14.2, .6); s.set('dial_scaphe', 21.4, 8.2, 0, 1.15); s.set('dial_equatorial', -1.8, -16.6, 0, 1.2);
      // a low rail in the south, open where the ways come in
      for (const d of [24, 34, 44, 54, 306, 316, 326, 336]) { const [x, z] = polar(d * RAD, 25.4); if (s.free(x, z, 1.2)) s.set('temple_balustrade', x, z, d * RAD, 1.06); }
      for (const d of [17, 62, 298, 343]) { const [x, z] = polar(d * RAD, 25.2); s.lantern('brazier', x, z, 0, 0, { group: d === 17 || d === 298 ? 'street-2' : 'lamps-2' }); s.keep(x, z, .9); }
      s.set('dead_seated', cx + 13.4, cz - 6.4, W); s.set('dead_sentry', -6.4, 24.6, .1); s.strew(['skeleton_lying', 'satchel', 'mask_gold', 'skulls_three', 'sun_string'], 7, s.ring(12, 27), { r: .5, sink: 0, tilt: 0 });
      s.strew(['marble_scatter', 'rubble_m', 'column_drum', 'column_capital'], 9, s.ring(18, 38, 1.5, 4.8)); s.strew(['hour_stone', 'rubble_s', 'dial_pedestal'], 8, s.ring(27, 41, -1.4, 1.4), { yaw: 0 }); s.graves(12, s.ring(13, 41)); s.loot('ammo', 20.8, -9.6);
    }
  });

  /* ================================================================ the Hall of Hours */
  // The dial the priests stopped: a stair of 46 m that ends in the air, two wings of marble, a court that is itself a dial of
  // twenty-four hours. Its shadow lies along the noon line and has not moved since. The street goes through under the stair.
  const DOORS = new Set([0, 6, 18]), LOST = new Set([3, 11, 12, 15]), CUT = new Set([2, 5, 8, 10, 14, 17, 20, 23]);
  place({
    id: 'hours', name: 'The Hall of Hours', x: P.PLACES.hours.x, z: P.PLACES.hours.z, r: 64,
    build(s) {
      s.paint('salt', 0, 0, 57, .12, .15, true); s.paint('paved', 0, 0, 50, .95, .2); s.lane([[-64, 0], [64, 0]], 4.6); s.lane([[0, 26], [0, 64]], 4.6);
      s.set('hours_gnomon', 0, -6); s.set('hours_quadrant', 10.6, -12.9); s.set('hours_quadrant_b', -10.6, -12.9); s.keep(0, -6, 26);
      for (let k = 0; k < 24; k++) { const t = k * PI / 12, [x, z] = polar(t, 60); if (!LOST.has(k)) s.set(DOORS.has(k) ? 'hours_door' : CUT.has(k) ? 'hours_wall_broken' : 'hours_wall', x, z, t + PI); const [hx, hz] = polar(t, 51); if (!DOORS.has(k)) s.set('hour_stone', hx, hz, t + PI, 1.7); }
      for (let z = 24; z < 56; z += 4) s.add('dial_line', 0, z, 0);
      s.lamp(0, 24, -26.9, P.AMBER, 2.4, { reach: 16, power: 2, id: 'hours', live: .4 }); s.lamp(0, 5, 0, P.AMBER, 1.2, { reach: 14, power: 1.8, id: 'hours', live: .5 }); s.add('lantern_b', 0, 0, .4, 1.2, 5.6); s.whileLit('hours', 'lantern_b_lit', 0, 0, .4, 1.2, 5.6);
      for (const [x, z] of [[-7, 20], [7, 20], [-46, 8], [46, 8], [-46, -8], [46, -8], [-7, 48], [7, 48]]) { s.lantern('brazier', x, z, 0, 0, { group: abs(x) > 40 ? 'lamps-2' : 'lamps-3' }); s.keep(x, z, 1); }
      s.set('dial_disc', -34, 25, 0, 1.1); s.set('dial_armillary', 33, 27, 0, 1.6); s.set('dial_obelisk', 36, -27, 0, 1); s.set('dial_wall_broken', -37, -26, 0); s.set('dial_bowl', 22, 41, 0);
      // the cache lies under the whole wing; one who sat down where the shadow ends
      s.set('city_chest_open', 7.2, -29.6, 0); s.loot('cells', 7.4, -28.7); s.loot('med', 5.9, -29); s.lantern('clay_lamps', 8.6, -29.2, .5, 0, { group: 'lamps-3' });
      s.set('dead_seated', 2.6, 45.4, PI); s.set('dead_sentry', -52, 7.4, W); s.set('dead_sentry', 52.4, -7.2, E); s.crowd(-26, 26, 30, 44, { full: (x) => abs(x) < 8 ? 0 : .16 });
      s.strew(['rubble_m', 'marble_scatter', 'blocks_loose', 'rubble_s'], 16, s.ring(28, 56)); s.strew(['salt_mushroom', 'skeleton_lying', 'bone_heap', 'sandals'], 7, s.ring(24, 55)); s.graves(16, s.ring(27, 56));
    }
  });
  return P;
});
