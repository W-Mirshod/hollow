// The Hollow: the wonders of Helion, kilometres out: ten places that exist once, each one idea, each seen from far off on the
// salt, each with one place to stand in the middle of it and something left there. The shapes: scripts/helion/build/wonders.mjs;
// their rows and solids: parts-wonders.js. Contract: docs/ECLIPSE_PLAIN.md, docs/HELION.md, P.landmark in public/plain/world.js.
//
//   P.BEACONS [{ x, y, z, id }]   where a light may be seen to turn (the ember of the Pharos)
//
// The sun stands due north, 21 degrees up, and never moves. The crack of the Pharos, the shaft of the Tomb, the leaning wheel
// and the Stair are set to that; the Idol alone faces it, blind.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-wonders.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, atan2, sqrt, abs, max } = Math, TAU = PI * 2;
  const BEACONS = P.BEACONS = P.BEACONS || [], EMBER = [1, .36, .1], CANDLE = 0;
  const look = (x, z, tx = 0, tz = 0) => atan2(tx - x, tz - z);
  // The block's tools, and a few more: things strewn only where the ground is free, ways that stay open.
  function site(b) {
    const taken = [], keep = (x, z, r) => { taken.push([x, z, r]); }, gap = (x, z) => P.roadAt(b.x0 + x, b.z0 + z).d;
    const free = (x, z, r) => gap(x, z) > r + 1 && !taken.some(t => hypot(t[0] - x, t[1] - z) < t[2] + r);
    const lane = (pts, r) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, c] = [pts[i], pts[i + 1]], n = Math.ceil(hypot(c[0] - a[0], c[1] - a[1]) / r); for (let k = 0; k <= n; k++) keep(a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n, r); } };
    // A way from the road: two ruts in the salt (or paving), kept open for a car.
    const way = (pts, { half = 2.2, ch = 'track', v = .85 } = {}) => { for (let i = 0; i + 1 < pts.length; i++) b.strip(ch, ...pts[i], ...pts[i + 1], half, v, .6); lane(pts, half + 1); };
    const bowl = (x, z, s = 1, size = 1) => { b.add('wonder_bowl', x, z, b.rand(0, TAU), s); b.lamp(x, 1.02 * s, z, EMBER, size, { live: true }); keep(x, z, .8); };
    const strew = (names, n, r0, r1, { s = [.8, 1.25], x: cx = 0, z: cz = 0, from = 0, to = TAU, sink = .15, tilt = .16, r = .9 } = {}) => { let done = 0; for (let i = 0; i < n * 5 && done < n; i++) { const a = b.rand(from, to), q = sqrt(b.rand(r0 * r0, r1 * r1)), x = cx + sin(a) * q, z = cz + cos(a) * q, k = b.rand(...s); if (!free(x, z, r * k)) continue; b.add(typeof names === 'string' ? names : b.pick(names), x, z, b.rand(0, TAU), k, -b.rand(0, sink) * k, b.rand(-tilt, tilt), b.rand(-tilt, tilt)); keep(x, z, r * k); done++; } };
    // where the dead may climb out
    const graves = (n, r0, r1) => { let done = 0; for (let i = 0; i < n * 6 && done < n; i++) { const a = b.rand(0, TAU), q = sqrt(b.rand(r0 * r0, r1 * r1)), x = sin(a) * q, z = cos(a) * q; if (!free(x, z, 1.1)) continue; b.grave(x, z); keep(x, z, .9); done++; } };
    return { ...b, keep, free, gap, lane, way, bowl, strew, graves };
  }
  const wonder = ({ build, ...def }) => P.landmark({ ...def, build: b => build(site(b)) });

  /* ================================================================ 1. the Pharos */
  // The harbour's quays are laid round it by others: here only the tower, what fell out of it, and the way from the road.
  BEACONS.push(Object.freeze({ x: 1650.7, y: 42.4, z: 960, id: 'pharos' }));
  wonder({
    id: 'pharos', name: 'The Pharos', x: 1650, z: 960, r: 40,
    build(b) {
      b.paint('paved', 0, 0, 17, .9, .25); b.paint('salt', 0, 14, 15, .7, .6); b.keep(0, 0, 11.5); b.lane([[0, -16], [0, 20]], 1.6);
      b.way([[3, -122], [1, -40], [0, -13]]); b.strip('paved', 0, -38, 0, -9, 3, .8, .4); b.strip('salt', 0, 8, 0, 34, 3.4, .8, .6);
      b.add('pharos_tower', 0, 0); b.add('pharos_ember', .65, 0, 1.1, 1, 42.4);
      // the ember lights only the shaft under it, faintly; from the salt it is the one red point that does not go out
      b.lamp(.65, 42.4, 0, EMBER, 3.2, { reach: 22, power: 1.4, id: 'pharos', live: true }); b.lamp(0, 7, 0, EMBER, 1.6, { reach: 9, power: .6, group: 'pharos_shaft', live: true });
      b.bowl(-2.7, -1.6, .9, .9); b.loot('cells', 2.5, -1.2); b.loot('med', -2.2, 2.2);
      // the stones of the crack lie before both its doors, not in them
      for (const [x, z, s, a, y, tx] of [[3.6, 11.4, 1.3, .4, 0, .1], [5.2, 13.6, 1.1, 1.9, 0, 0], [4.4, 12.4, .9, 2.8, .85, .22], [-3.3, 10.8, 1.2, 2.2, 0, .05], [-5.4, 15.6, 1.35, .9, -.2, .3], [2.4, 18.6, 1, 1.2, -.25, .2], [-2.6, -10.6, 1.2, 1.1, 0, 0], [3.1, -11.6, 1, 2.5, -.1, .15], [-4.2, -14.4, 1.2, .2, -.2, .25], [6.8, -13.8, .8, 1.5, 0, 0]]) { b.add('wonder_block', x, z, a, s, y, tx); b.keep(x, z, s); }
      b.strew('wonder_block', 13, 13, 30, { s: [.6, 1.3] }); b.graves(6, 14, 36);
    }
  });

  /* ================================================================ 2. the Tomb of the First King */
  // The paved road runs past its northern foot, where the shaft comes out; the door is on the far side. The mountain stands 13 m
  // south of the place's middle, to leave the road free.
  wonder({
    id: 'firstking', name: 'The Tomb of the First King', x: -2400, z: 900, r: 66,
    build(b) {
      const Z = 13; b.paint('sand', 0, Z, 64, .6, .4); b.paint('salt', 0, 58, 26, .8, .6); b.strip('paved', 0, 62, 0, Z - 9, 2, 1, .2);
      b.way([[70, -26], [62, 30], [40, 64], [0, 70]]); b.strip('paved', 0, 78, 0, 50, 4, .9, .3); b.lane([[0, 78], [0, 50]], 4);
      for (const n of ['firstking_mountain', 'firstking_hall']) b.add(n, 0, Z); b.keep(0, Z, 44); b.add('firstking_throne', 0, Z + 2, PI);
      b.lamp(-1, 1.75, Z + 27, CANDLE, .8, { reach: 6, group: 'firstking' }); b.lamp(1, 1.75, Z + 16, CANDLE, .8, { reach: 6, group: 'firstking' });
      // where the sun's ray ends: on the seat, and a paler stain of it on the floor behind
      b.lamp(0, 2.6, Z + .2, [1, .62, .42], 1.6, { reach: 8, power: .9, id: 'firstking_ray' });
      for (const f of [-1, 1]) { b.bowl(f * 4.6, Z + 40.4, 1.25, 1.3); b.bowl(f * 5.4, 72, 1.1, 1); }
      b.loot('cells', -3.4, Z - 4.6); b.loot('ammo', 3.6, Z - 5.2); b.loot('med', 1.4, Z + 6.4);
      b.strew('wonder_block', 12, 20, 42, { x: -10, z: 24, from: -1.2, to: 1.4, s: [.8, 1.7] }); for (const [x, z] of [[-52, -8], [-47, -16], [-56, 2]]) b.add('wonder_block', x, z, x, 1.5, -.2, .2, .1);
      b.graves(8, 50, 64);
    }
  });

  /* ================================================================ 3. the Temple of the Wheel */
  wonder({
    id: 'wheeltemple', name: 'The Temple of the Wheel', x: 420, z: 2600, r: 60,
    build(b) {
      const Z = -6; b.paint('paved', 0, Z, 24, 1, .15); b.paint('salt', 0, 22, 24, .7, .6);
      // the wheel's own furrow, where it came down and dug itself in
      b.strip('mud', -1, 13, 1, 24, 5, .7, .5); b.way([[8, 330], [-16, 64], [-14, 26], [-11.2, 6]]); b.lane([[-11.2, 6], [0, 2], [11, 6]], 1.4);
      b.add('wheeltemple_ring', 0, Z); b.add('wheeltemple_wheel', 0, Z); b.keep(0, Z, 18.4); b.keep(0, 16, 9);
      b.bowl(-2.4, Z + 5, .9, 1); b.bowl(2.4, Z + 5, .9, 1); b.add('wonder_bowl', 0, Z + 4.6, 0, .7, 1.26); b.lamp(0, 1.98, Z + 4.6, EMBER, .9, { reach: 9, live: true });
      b.loot('ammo', 0, Z + 6.6); b.loot('med', -3.4, Z - 2.6);
      // two stones of the rim, thrown wide
      for (const [x, z, s, a] of [[-17, 23, 2.2, .4], [-22, 18, 1.8, 1.7], [19, 21, 1.5, 2.6]]) { b.add('wonder_block', x, z, a, s, -.2, .12, .1); b.keep(x, z, s); }
      b.strew('wonder_block', 14, 20, 46, { s: [.5, 1.2] }); b.graves(10, 26, 56);
    }
  });

  /* ================================================================ 4. the Orrery */
  wonder({
    id: 'orrery', name: 'The Orrery', x: 1900, z: 4300, r: 55,
    build(b) {
      b.paint('paved', 0, 0, 51, .75, .1); b.paint('salt', 0, 0, 12, .5, .5); b.way([[288, 6], [70, 4], [44, 3]]); b.lane([[56, 4], [9, 1]], 2.4);
      for (const [R, n0, n1] of [[15, 0, 6], [25, 0, 6], [36, 0, 6], [47.5, 1, 5]]) { for (let i = n0; i < n1; i++) b.add('orrery_rail', 0, 0, i * PI / 3 + R, R / 30); for (let a = 0; a < 40; a++) b.paint('mud', sin(a / 40 * TAU) * R, cos(a / 40 * TAU) * R, 3.4, .38, .8); }
      b.add('orrery_sun', 0, 0); b.keep(0, 0, 8); b.lamp(0, 9.6, 0, 1, 1.6, { reach: 13, power: .5, live: true, id: 'orrery' });
      // [arm, yaw, world, its size]: the world sits on the pin, sunk a hand deep in its cradle
      const REACH = { a: 15, b: 25, c: 36 }, PIN = { a: 4.4, b: 5.6, c: 6.6 };
      for (const [k, yaw, w, s] of [['a', 2.7, 'b', 1], ['a', 5.5, 'a', 1.45], ['b', .95, 'c', 2.25], ['b', 4.1, 'a', 2], ['c', 2.15, 'b', 3.1], ['c', 5.02, 'c', 2.7]]) { b.add('orrery_arm_' + k, 0, 0, yaw); const x = sin(yaw) * REACH[k], z = cos(yaw) * REACH[k]; b.add('orrery_world_' + w, x, z, yaw * 3, s, PIN[k] - .16 * s, .1, .22); b.keep(x, z, 1.4); }
      // the longest arm has come down in the south, and what it carried rolled on a little and lies open
      b.add('orrery_arm_fallen', 1.5, 6, .12); b.lane([[-6, 8], [-2, 42]], 3.4); b.add('orrery_world_open', 9.5, 42, -.35); b.keep(9.5, 42, 5); b.add('wonder_bowl', 8.2, 41.4, 0, .85, .06); b.lamp(8.2, .95, 41.4, EMBER, 1.2, { reach: 9, id: 'orrery_world', live: true });
      b.loot('cells', 9.9, 40); b.loot('ammo', 11.2, 42.8); b.loot('med', -7.6, 3.4); b.bowl(16.6, 47, 1, .9);
      b.strew('wonder_block', 7, 12, 50, { s: [.4, .9] }); b.graves(10, 17, 52);
    }
  });

  /* ================================================================ 5. the Choir of Buoys */
  // The road passes in the west, and the aisle between them opens there.
  wonder({
    id: 'buoys', name: 'The Choir of Buoys', x: -2100, z: 5200, r: 60,
    build(b) {
      b.paint('salt', 0, 0, 46, .75, .35); b.paint('sand', 0, 0, 58, .5, .5); b.way([[-90, 3], [-44, 1], [-8, 0]]); b.paint('wet', 0, 0, 9, .35, .7);
      b.add('choir_mother', 0, 0, -PI / 2, 1.12); b.keep(0, 0, 4.6); b.keep(-7, 3, 2.4); b.lamp(0, 14.8, 0, CANDLE, 3, { reach: 24, power: 1.2, group: 'buoys', live: true }); b.add('wonder_bowl', 2.2, 1.1, 0, .85); b.lamp(2.2, .9, 1.1, EMBER, 1.2, { reach: 9, group: 'buoys' });
      const KIND = { choir_bell: 5.76, choir_can: 4.45, choir_spar: 7.05 }, names = Object.keys(KIND); let n = 0;
      for (const [q, count, gap, s0] of [[14.5, 8, .42, 1], [24, 13, .26, 1.18], [34, 19, .18, 1.4]]) for (let i = 0; i < count; i++) {
        const a = -PI / 2 + gap + (i + .5) / count * (TAU - 2 * gap) + b.rand(-.03, .03), r = q + b.rand(-.7, .7), x = sin(a) * r, z = cos(a) * r, k = names[(n * 2 + (n >> 2)) % 3], s = s0 * b.rand(.9, 1.14), bow = b.rand(.09, .24), yaw = look(x, z) + b.rand(-.08, .08);
        b.add(k, x, z, yaw, s, -.12 * s, bow, b.rand(-.05, .05)); b.keep(x, z, 1.5 * s); n++;
        // (two in three still burn; the light hangs in over the ring as the buoy bows)
        const h = KIND[k] * s; if (n % 3) b.lamp(x + sin(yaw) * sin(bow) * h, cos(bow) * h, z + cos(yaw) * sin(bow) * h, CANDLE, .9, { reach: 9, power: .8, group: 'buoys', live: n % 2 === 0 });
        if (q < 15) b.add('choir_chain', x * .63, z * .63, a, 1.03, 0);
      }
      b.loot('cells', 1.9, -1.3); b.loot('ammo', -4.6, 19); b.graves(10, 17, 44);
    }
  });

  /* ================================================================ 6. the Stair to Nothing */
  // Stand some forty metres south of its foot, on the axis: the black sun sits exactly on its last step.
  wonder({
    id: 'stairnothing', name: 'The Stair to Nothing', x: 120, z: 6600, r: 40,
    build(b) {
      b.paint('salt', 0, 0, 74, 1, .3); b.paint('wet', 13, -6, 26, .8, .5); b.paint('wet', -15, -16, 22, .75, .5); b.paint('wet', 2, -34, 20, .8, .5); b.strip('salt', 0, 74, 0, 30, 4, 1, .5);
      b.way([[-130, 62], [-30, 70], [0, 56], [0, 37]]); b.lane([[-14, 23], [14, 23]], 1.6); b.add('stair_nothing', 0, 0); b.keep(0, 26, 7); b.keep(0, 14, 5);
      b.bowl(-5, 35.5, 1.1, 1.1); b.bowl(5, 35.5, 1.1, 1.1); b.add('wonder_bowl', 1.9, 22.5, 0, .8); b.lamp(1.9, .85, 22.5, EMBER, 1, { reach: 7, live: true });
      // where one stands: a ring trodden into the salt
      b.paint('mud', 0, 73, 2.6, .5, .5); b.loot('cells', -1.6, 23.3); b.loot('med', .3, 23.9);
      // what broke off its end lies where it fell
      for (const [x, z, s, a, y] of [[-3.2, -31, 1.3, .3, -.3], [-1.4, -33.4, 1, 1.6, -.2], [-4.6, -28.5, .8, 2.2, -.1], [1.2, -30, .6, .8, 0], [-2.4, -31.8, .8, 2, .75]]) b.add('wonder_block', x, z, a, s, y, .16, .1);
      b.graves(6, 14, 38);
    }
  });

  /* ================================================================ 7. the Thousand Suns */
  wonder({
    id: 'suns', name: 'The Thousand Suns', x: -900, z: 7900, r: 60,
    build(b) {
      const Z = -8; b.paint('sand', 0, 0, 58, .6, .4); b.paint('mud', 0, Z, 30, .55, .5);
      b.way([[-190, 26], [-60, 40], [-14, 40], [0, 30]]); b.lane([[0, 34], [0, 6]], 1.8); b.add('suns_heap', 0, Z); b.keep(0, Z, 19);
      b.lamp(0, 1.7, Z + 11.6, CANDLE, 1.5, { reach: 10, id: 'suns' }); b.add('wonder_bowl', .9, Z + 10.6, 0, .85); for (const [x, z] of [[-6.4, 19.5], [7.2, 20.5]]) { b.add('wonder_bowl', x, z, x, 1.2); b.lamp(x, 1.24, z, EMBER, 1.8, { reach: 17, power: 1.7, group: 'suns', live: true }); b.keep(x, z, 1); }
      b.loot('ammo', -.7, Z + 10.8); b.loot('cells', -.6, Z + 13.4);
      // thrown wide: the great ones few, the small ones many, thinner toward the edge; lying, leaning, sunk to their brows
      const NAMES = ['sun_flame', 'sun_spear', 'sun_plain'];
      for (let i = 0; i < 520 && b.free; i++) {
        const big = i < 9, mid = i < 46, a = b.rand(0, TAU), q = 20 + 39 * Math.pow(b.rnd(), big ? .8 : 1.5), x = sin(a) * q, z = Z + cos(a) * q, s = big ? b.rand(2.1, 3) : mid ? b.rand(.95, 1.8) : b.rand(.25, .8); if (hypot(x, z) > 58 || !b.free(x, z, s * .9)) continue;
        const yaw = b.rand(0, TAU), up = b.chance(big ? .55 : .3), t = up ? -b.rand(.25, 1.05) : -PI / 2 + b.rand(-.02, .3), n = b.pick(NAMES);
        if (up) b.add(n, x, z, yaw, s, -s * b.rand(.25, .8), t, b.rand(-1, 1) * .5); else b.add(n, x + sin(yaw) * s, z + cos(yaw) * s, yaw, s, .06 * s - (t + PI / 2) * .2 * s, t, 0);
        b.keep(x, z, s * (up ? .55 : .95)); if (i > 240 && b.chance(.4)) i++;
      }
      b.graves(8, 24, 56);
    }
  });

  /* ================================================================ 8. the Brine Mirror */
  // Nine sit at the table. The tenth chair, in the south, is drawn back, and its plate is clean.
  wonder({
    id: 'brine', name: 'The Brine Mirror', x: -700, z: 2900, r: 70,
    build(b) {
      const R = 46; b.paint('salt', 0, 0, 68, 1, .25); b.paint('wet', 0, 0, R - 1, 1, .05); b.keep(0, 0, 9);
      b.way([[2, 94], [0, 66], [0, 52]]); b.lane([[0, 66], [0, 40]], 3);
      for (let i = 0; i < 24; i++) { if (i === 0 || i === 7 || i === 13 || i === 18) continue; const a = i / 24 * TAU; b.add('brine_crust', sin(a) * R, cos(a) * R, a, b.rand(.96, 1.04), -b.rand(0, .1)); }
      const Y = -.2, seat = (x, z, yaw, who) => { b.add('brine_chair', x, z, yaw, 1, Y); if (who) b.add('brine_guest_' + who, x, z, yaw, 1, Y); };
      b.add('brine_table', 0, 0, 0, 1, Y); const west = ['a', 'c', 'a', 'b'], east = ['a', 'a', 'c', 'a'];
      for (let i = 0; i < 4; i++) { const z = -3.75 + i * 2.5; seat(-1.3, z + b.rand(-.08, .08), PI / 2 + b.rand(-.06, .06), west[i]); seat(1.3, z + b.rand(-.08, .08), -PI / 2 + b.rand(-.06, .06), east[i]); }
      seat(0, -5.86, 0, 'b'); seat(.75, 6.9, PI + .5, null);
      b.lamp(0, 1.17, -2.6, CANDLE, 1, { reach: 7, group: 'brine', live: true }); b.lamp(0, 1.17, 2.2, CANDLE, 1, { reach: 7, group: 'brine', live: true });
      b.bowl(-3.6, 50, 1.1, 1); b.bowl(3.6, 50, 1.1, 1); b.loot('med', -.7, 6.6); b.loot('cells', 1.7, -6.8); b.graves(8, 52, 66);
    }
  });

  /* ================================================================ 9. the Flagship */
  // Her side to the sun, so that whoever comes up from the south sees her whole, black on red.
  wonder({
    id: 'flagship', name: 'The Flagship', x: 3400, z: 1200, r: 50,
    build(b) {
      const Y = 1.27, C = cos(Y), S = sin(Y), at = (x, z) => [x * C + z * S, z * C - x * S], add = (n, x, z, yaw = 0, ...o) => { const p = at(x, z); b.add(n, ...p, yaw + Y, ...o); };
      b.paint('salt', 0, 0, 46, .8, .4); b.strip('mud', ...at(0, -30), ...at(0, 32), 8, .7, .6); b.way([[-264, 60], [-80, 34], at(-24, -1)]); b.way([at(-24, -1), at(26, -1)], { half: 2, v: .5 });
      add('flagship_hull', 0, 0); add('flagship_rig', 0, 0); for (let z = -24; z <= 26; z += 4) b.keep(...at(0, z), 6.5);
      // the forest of shores: long ones to the belt under her guns, short ones between them, none before the hole
      const half = [[-27, 4.5], [-22.9, 6], [-18.7, 6.9], [18.5, 6.3], [22.7, 5.3], [26.8, 3.2]], wide = z => { if (z > -18.7 && z < 18.5) return 6.9; for (let i = 0; i + 1 < half.length; i++) if (z <= half[i + 1][0]) { const [a, c] = [half[i], half[i + 1]]; return a[1] + (c[1] - a[1]) * (z - a[0]) / (c[0] - a[0]); } return 3; };
      for (const f of [-1, 1]) for (let i = 0; i < 33; i++) {
        const z = -23.4 + i * 1.5 + b.rand(-.25, .25); if (z > -5.6 && z < 3.8) continue; const long = i % 2 === 0, s = long ? b.rand(.97, 1.05) : b.rand(.55, .63), x = wide(z) + (long ? 3.7 : z > 17 || z < -18 ? 2.6 : 3) * s + (long ? 0 : .55);
        add('flagship_shore', f * x, z, f * PI / 2 + b.rand(-.09, .09), s, 0, b.rand(-.03, .03), b.rand(-.03, .03)); b.keep(...at(f * x, z), .6);
      }
      // the wood they had left over
      for (const [x, z, a, s] of [[17, 12, .3, 1], [17.8, 12.6, .36, .9], [17.3, 13.6, .22, 1.05], [-19, 9, 2.8, 1], [-19.6, 10.2, 2.9, .95]]) add('flagship_shore', x, z, a, s, .2, -1.12, 0);
      const lamp = (x, y, z, ...o) => { const p = at(x, z); b.lamp(p[0], y, p[1], ...o); }; lamp(.95, .95, 7.6, EMBER, 1.2, { reach: 10, group: 'flagship', live: true }); lamp(.85, .9, -7.4, EMBER, 1.1, { reach: 9, group: 'flagship' }); lamp(0, 19.8, -29.2, CANDLE, 2.4, { reach: 18, group: 'flagship', live: true });
      b.add('wonder_bowl', ...at(.95, 7.6), 0, .85); b.add('wonder_bowl', ...at(.85, -7.4), 1, .8); b.loot('ammo', ...at(-1, 6.8)); b.loot('ammo', ...at(1, -9.4)); b.loot('med', ...at(-1.1, -8.4)); b.graves(10, 16, 46);
    }
  });

  /* ================================================================ 10. the Unfinished Idol */
  // It faces north, to the sun and to the road; what light there is falls on it.
  wonder({
    id: 'idol', name: 'The Unfinished Idol', x: 2700, z: 2300, r: 60,
    build(b) {
      b.paint('sand', 0, -14, 48, .7, .5); b.paint('salt', 0, -24, 24, .7, .6); b.paint('mud', 0, -8, 16, .4, .6); b.way([[-6, -412], [2, -70], [0, -32]]); b.lane([[0, -34], [-10.9, -14], [-10.9, 8]], 1.3); b.lane([[0, -34], [10.9, -14], [10.9, 8]], 1.3);
      for (const n of ['wonder_idol_cliff', 'wonder_idol_face']) b.add(n, 0, 0, PI); for (const x of [-29, 29]) for (const z of [0, 12]) b.keep(x, z, 17); b.keep(0, 12, 14); b.keep(0, 0, 10);
      b.bowl(-7.6, -8.6, 1.3, 1.5); b.bowl(7.6, -8.6, 1.3, 1.5); b.lamp(0, 2.2, 2.1, CANDLE, 1.2, { reach: 9, id: 'idol' }); b.add('wonder_bowl', 1, 2.7, 0, .8);
      b.loot('cells', -1.4, 2.4); b.loot('ammo', -2.6, 1.9); b.loot('med', 10.9, 6.4);
      b.strew('wonder_block', 22, 16, 46, { from: PI * .6, to: PI * 1.4, s: [.7, 1.9], r: 1 }); b.graves(10, 18, 52);
    }
  });
  return P;
});
