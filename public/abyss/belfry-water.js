// The Hollow: the Drowned Belfry in its lake of blood, with the dam, the sluice and the sunken nave, and the Belfry of
// Whispers with its four chimes: two of the four towers at the ends of the Heart's arteries. Only the places are here; the
// rules of the story are heart.js's. Shapes: scripts/abyss/build/belfry-water.mjs. Contract: docs/ABYSS.md.
//
// For the story, all in metres of the world (yaw as everywhere: 0 looks along +z):
//   P.BELLS_WATER [2]  where `bell_great` hangs or lies: { x, y (the top of its loops), z, yaw, tilt (about its own x) }
//   P.SLUICE           { x, z, y, yaw } the wheel: the door 'sluice_wheel' (turn its yaw); gate: the door 'sluice', which
//                      rises by `lift`; run: where the lake pours out, from the mouth in the dam to the end of the runnel
//   P.LAKE             { x, z, r, level (how deep it is at first), rim (its edge, [x, z] ...), leaves (the doors that close
//                      its two ways in: they sink by `sink` when it is dry) }. Nothing solid keeps anyone out: the story does.
//   P.CHIMES [4]       { x, z, y (the top it hangs from), yaw, sign }; each is the door 'chime0' .. 'chime3', to be set swinging
//   P.SIGNS            what the signs are called: the plaque of a sign is the part 'sign_' + its name
//   P.ORDER_SLOTS [4]  { x, y (a plaque's foot), z, yaw }: the niches on the tower, the first on top
// The light in a tower: lamps of the group 'artery2' / 'artery3' while the bell is dumb; 'bell2' / 'bell3' and the flames
// 'gold2' / 'gold3' (doors, to be shown) once it has rung.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, atan2, hypot, PI } = Math, TAU = PI * 2, DEG = PI / 180, sides = [-1, 1];
  const box = (hx, hz, h, o) => ({ hx, hz, h, ...o }), round = (r, h, x = 0, z = 0, o) => ({ r, h, x, z, ...o });
  const [, , DROWNED, WHISPERS] = P.BELFRIES, RED = [1, .05, .03], COLD = [.35, .95, .85];
  const T = (list, make) => list.forEach(([name, ...a]) => P.part(name, make(...a)));
  const spot = o => Object.freeze(o);
  // A place's own frame: turned by `yaw` about (X, Z) of the landmark; out(x, z) gives the world's metres.
  function frame(b, yaw, X = 0, Z = 0) {
    const c = cos(yaw), n = sin(yaw), at = (x, z) => [X + x * c + z * n, Z - x * n + z * c];
    return {
      at, yaw, in: (x, z, a = 0) => frame(b, yaw + a, ...at(x, z)),
      add: (name, x, z, a = 0, ...rest) => b.add(name, ...at(x, z), yaw + a, ...rest), door: (id, name, x, z, a = 0, ...rest) => b.door(id, name, ...at(x, z), yaw + a, ...rest),
      lamp: (x, y, z, ...rest) => { const [u, v] = at(x, z); b.lamp(u, y, v, ...rest); }, grave: (x, z) => b.grave(...at(x, z)), loot: (kind, x, z) => b.loot(kind, ...at(x, z)),
      paint: (ch, x, z, ...rest) => b.paint(ch, ...at(x, z), ...rest), strip: (ch, x, z, x1, z1, ...rest) => b.strip(ch, ...at(x, z), ...at(x1, z1), ...rest)
    };
  }
  const world = (B, yaw, x, z) => { const [u, v] = frame(null, yaw).at(x, z); return { x: B.x + u, z: B.z + v }; };

  /* ================================================================ the Drowned Belfry */
  // Its front looks away from the Heart, down its own nave; the artery comes in behind. The lake lies round both, a little
  // off to the front. The dam is on the side one comes from, the west.
  const D = atan2(DROWNED.x, DROWNED.z), LEAN = 9.5 * DEG, TIP = [-.72, .694], POOL = { x: 0, z: 12, r: 30 };
  const tilted = (x, y, z) => { const u = x * TIP[0] + z * TIP[1], k = u * (cos(LEAN) - 1) + y * sin(LEAN); return [x + k * TIP[0], y * cos(LEAN) - u * sin(LEAN), z + k * TIP[1]]; }, lean = y => tilted(0, y, 0);   // where a point of the upright tower came to lie; its middle, y metres up
  const up = (y0, y1, h) => { const [x, , z] = lean((y0 + y1) / 2); return box(h, h, y1, { x, z, y0 }); };
  P.part('belfry_drowned', { size: [17.6, 56, 18.8], far: 2600, macro: true, roof: box(4.4, 4.4, 8.6), solid: [
    ...sides.flatMap(f => [box(.9, 6, 9, { x: f * 5.15 }), box(2, 1.5, 9, { x: f * 4, z: 5.6 }), ...sides.flatMap(e => [box(.8, .8, 9, { x: f * 5.2, z: e * 6.75 }), box(.8, .8, 9, { x: f * 6.75, z: e * 5.2 })])]),
    box(6, .95, 9, { z: -5.2 }), box(2, 1.2, 2.4, { z: -4 }), box(2.9, 1.4, 3.6, { z: -7.3 }), up(9, 22, 5.2), up(22, 34, 4.6)
  ] });
  T([
    ['lake_wall_a', [6.2, 1.7, 2], box(3.1, .56, 1.5), 230], ['lake_wall_b', [6.2, 2, 2.6], box(3.1, .56, 1.5), 230], ['lake_pier', [1.5, 2.45, 1.5], box(.56, .56, 2.3), 200],
    ['lake_leaf', [4.4, 1.55, .35], undefined, 200], ['lake_steps', [4.6, .1, 3.5], undefined, 90],
    ['lake_dam', [27.4, 6, 5], [box(5.4, 1.35, 4.6, { x: 8 }), box(5.4, 1.35, 4.6, { x: -8 }), box(2.7, 1.35, 5.6), ...sides.map(f => box(.95, .7, 5, { x: f * 1.95, z: 1.6 })), ...sides.map(f => box(1, 1.4, 5.6, { x: f * 12.4 }))], 320],
    ['sluice_gate', [2.3, 2.4, .3], undefined, 120], ['sluice_wheel', [1.55, .36, 1.55], undefined, 90], ['sluice_post', [1.1, 1.2, 1.1], round(.5, 1.1), 100], ['sluice_runnel', [3.3, .3, 10], undefined, 130],
    ['dam_bearer_a', [1.9, 3.7, 2.5], [round(.6, 2.6, 0, .5), box(.7, .5, 3.4, { z: -.6 })], 200], ['dam_bearer_b', [1.9, 3.3, 2.5], [round(.6, 2.4, 0, .5), box(.7, .5, 3, { z: -.6 })], 200],
    ['pew_drowned_a', [2.7, 1.35, 1], box(1.3, .42, 1.25), 130], ['pew_drowned_b', [2.7, 1.35, 1], box(1.3, .42, 1.25), 130], ['pew_drowned_c', [2.7, 1.3, 1], box(1.3, .42, 1.1), 130],
    ['drowned_prior', [.9, 2, 1], round(.36, 1.9), 150], ['drowned_pier_a', [2, 5.8, 2.4], round(.8, 5), 240], ['drowned_pier_b', [2.2, 2.7, 2.2], round(.8, 2.3), 200],
    ['drowned_arcade', [8.8, 10.7, 2.4], [...sides.map(f => round(.85, 7, f * 2.8)), box(3.6, .5, 9, { y0: 6 })], 300],
    ['drowned_rose', [12.3, 14.4, 5], [box(6.1, .7, 4.4), box(1.4, .6, 12, { x: -4.6, y0: 4.4 }), box(.9, .6, 9, { x: 4, y0: 4.4 }), ...sides.map(f => box(.7, 1.3, 4.4, { x: f * 5.5 }))], 380],
    ['bell_wreck', [6.2, 2, 5.2], [box(1.3, 1.35, 2.5), box(1.9, .5, 1.2, { x: -.3, z: -1.7 })], 170]
  ], (size, solid, far) => ({ size, solid, far }));

  // The ways in: [degrees round the pool from +z toward +x]; the leaf between its piers closes 5.5 m.
  const WAYS = [-36, 70], DAM = { x: -POOL.r * cos(25.7 * DEG), z: POOL.z, yaw: -PI / 2 }, onRim = (a, r = POOL.r) => [POOL.x + sin(a) * r, POOL.z + cos(a) * r];
  const WHEEL = [3.5, 3.3], inDam = (x, z) => frame(null, DAM.yaw, DAM.x, DAM.z).at(x, z), drowned = (x, z) => world(DROWNED, D, x, z);
  const BELL = { x: -2.2, z: 13.05, turn: PI + .25, y: .4, tilt: 1.87 };
  P.SLUICE = spot({ ...drowned(...inDam(...WHEEL)), y: 1.14, yaw: D + DAM.yaw, wheel: 'sluice_wheel', gate: 'sluice', lift: 2.1, run: [2, 8, 14].map(z => spot(drowned(...inDam(0, z)))) });
  P.LAKE = spot({
    ...drowned(POOL.x, POOL.z), r: POOL.r - .6, level: 1.3, leaves: ['lake_a', 'lake_b'], sink: 1.62,
    rim: Object.freeze([-64.3, -50, -36, -22, -8, 8, 22, 36, 50, 64, 78, 92, 106, 120, 134, 148, 162, 176, 190, 204, 218, 231, 244.3].map(a => { const p = drowned(...onRim(a * DEG, POOL.r - .6)); return Object.freeze([p.x, p.z]); }))
  });

  P.landmark({
    id: 'drowned', name: DROWNED.name, x: DROWNED.x, z: DROWNED.z, r: 44,
    build(b) {
      const F = frame(b, D), burn = (f, name, x, z, y, reach = 9, power = 1, s = 1) => { f.add(name, x, z, b.rand(0, TAU), s, y); f.lamp(x, y + .5 * s + .15, z, 0, 1, { reach, power }); };
      F.add('belfry_drowned', 0, 0);
      const [lx, ly, lz] = lean(28.6), [fx, fy, fz] = lean(24.4);
      F.lamp(lx, ly, lz, RED, 10, { reach: 4, group: 'artery2', live: true }); F.lamp(lx, ly, lz, 0, 11, { reach: 4, id: 'bell2' }); F.door('gold2', 'belfry_fire', fx, fz, 0, .56, fy);
      F.lamp(-3, 7, 12, RED, .01, { reach: 26, power: 3, group: 'artery2', live: true });            // what falls from up there on the lake

      // the ground: the lake's bed of silt and old blood, the nave's paving in it, the marsh beyond the rim
      F.paint('silt', POOL.x, POOL.z, 30, .82, .2); F.paint('wet', POOL.x, POOL.z, 31, .5, .3); F.strip('flags', 0, 8, 0, 38, 7.4, .85, .4); F.paint('skin', 0, -9, 12, .7, .8); F.paint('flags', 0, 0, 7, .8, .4);
      for (let i = 0; i < 16; i++) { const a = b.rand(0, TAU), q = b.rand(4, 26), [x, z] = onRim(a, q); F.paint('wet', x, z, b.rand(1.6, 4.6), b.rand(.8, 1), .7); }
      for (let i = 0; i < 18; i++) { const [x, z] = onRim(i / 18 * TAU, b.rand(33, 36)); if (hypot(x, z) < 43) F.paint('wet', x, z, b.rand(2.5, 5), b.rand(.6, .95), .8); }

      // the rim, wall by wall between the dam, the two ways in and the artery
      const ways = WAYS.map(a => [a - 6, a + 6]);
      for (const [from, to] of [[-64.6, ways[0][0]], [ways[0][1], ways[1][0]], [ways[1][1], 175], [185, 244.6]]) { const n = Math.ceil((to - from) / 11.72 - .12); for (let i = 0; i < n; i++) { const a = (from + (i + .5) * (to - from) / n) * DEG, [x, z] = onRim(a); F.add(b.chance(.4) ? 'lake_wall_b' : 'lake_wall_a', x, z, a + b.rand(-.012, .012), 1, b.rand(-.06, .02)); } }
      WAYS.forEach((deg, k) => {
        const [x, z] = onRim(deg * DEG), W = F.in(x, z, deg * DEG);
        for (const f of sides) { W.add('lake_pier', f * 2.74, 0); burn(W, 'candles_many', f * 2.74, 0, 2.32, 12, 1.6, .72); }
        W.door(k ? 'lake_b' : 'lake_a', 'lake_leaf', 0, 0); W.add('lake_steps', 0, 0); W.strip('flags', 0, -3, 0, 6, 2.6, .9, .4); W.strip('bone', 0, 4, 0, 12, 2.4, .8, .7); W.grave(-1.6, 7.6);
        W.add('candles_many', -3.9, 1.6, 0, 1); W.add('candles_few', 3.8, 1.5, 1); W.add('bone_heap', 5, 1.6, .3, .8);
      });
      for (const f of sides) { F.add('clot', f * 2.8, -18.2, f, 1); F.add('clot', f * 3.4, -17, f * 2, .8, -.1); F.add('bone_heap', f * 4.2, -19.2, f, .8); }

      // the dam: penitents who hold it, a god whose mouth is the sluice, and before it the wheel, the runnel, the causeway
      const M = F.in(DAM.x, DAM.z, DAM.yaw); M.add('lake_dam', 0, 0); M.door('sluice', 'sluice_gate', 0, .2);
      [[-10.7, 'b'], [-7.9, 'a'], [-5.1, 'b'], [5.3, 'a'], [8, 'b'], [10.8, 'a']].forEach(([x, k]) => M.add('dam_bearer_' + k, x, k === 'a' ? 2.12 : 2.16, b.rand(-.05, .05), b.rand(.97, 1.05)));
      M.add('sluice_post', ...WHEEL); M.door('sluice_wheel', 'sluice_wheel', ...WHEEL, 0, 1, P.SLUICE.y); M.add('sluice_runnel', 0, 8.2);
      M.strip('wet', 0, 1.5, 0, 14, 1.7, 1, .5); M.strip('flags', 4.4, 2, 5, 15, 3, .9, .4); M.strip('wet', 0, 13, -4, 17, 3.4, .95, .8); M.paint('wet', -7, 5, 6, .6, .8);
      for (const f of sides) burn(M, 'candles_many', f * 12.4, 0, 5.62, 16, 5, 1.15);
      burn(M, 'candles_many', 4.5, 1.75, 0, 9, 1.1); M.add('candles_few', 2.3, 3.4, 2); M.add('candles_few', 6.4, 3.8, 1); burn(M, 'bone_lamp', 7.7, 7.4, 0, 9, .01); M.lamp(7.7, 2.5, 7.4, 0, 1, { reach: 11, power: 1.3 });
      M.add('bone_lamp', 2.5, 12.6, 1); M.lamp(2.5, 2.5, 12.6, 0, 1, { reach: 11, power: 1.3 }); M.add('candle_bank', -7.9, 4.5, 0, .9); M.lamp(-7.9, 1.4, 5.1, 0, 1, { reach: 10, power: 1 });
      M.add('body_wrapped', -3.2, 6.6, .3); M.add('body_wrapped', -4.1, 7, .2); M.grave(-5.6, 10); M.grave(9.6, 10.4); M.loot('ammo', 6.6, 5.4);

      // the nave: what stands of it, the far wall with its eye
      F.add('drowned_rose', 0, 38.6, 0); for (let i = -2; i <= 2; i++) F.add(i % 2 ? 'candles_many' : 'candles_few', i * 1.6 + b.rand(-.2, .2), 37.8, b.rand(0, TAU), 1, 3.78); for (const f of sides) F.lamp(f * 2, 4.5, 37.2, 0, 1.4, { reach: 15, power: 4 });
      F.add('drowned_arcade', -7.2, 22.4, PI / 2); F.add('drowned_arcade', 7.2, 31.4, -PI / 2, 1, -.1); F.add('drowned_arcade', -14.2, 32, 1.35, .9, -.9, .06, .1);
      for (const [k, x, z, s, y] of [['a', -7.2, 30.6, 1, 0], ['b', -7.1, 15.2, 1, 0], ['a', 7.2, 16.4, .95, 0], ['b', 7.2, 23.8, 1.05, -.1], ['b', 14, 21, 1, 0], ['a', 14.6, 30, .8, 0], ['a', -14, 21.4, 1.1, 0], ['b', -15, 7, .9, -.2]]) F.add('drowned_pier_' + k, x, z, b.rand(0, TAU), s, y, b.rand(-.06, .06), b.rand(-.06, .06));
      // the drowned, in their pews, row behind row, all toward the bell; some places are empty
      const ROWS = [[20.6, 'c', 'a'], [22.6, 'a', 'b'], [24.6, 'b', ''], [28.7, 'a', 'a'], [30.7, 'b', 'c'], [32.7, '', 'b'], [34.7, 'c', 'a']];
      for (const [z, ...row] of ROWS) row.forEach((k, i) => { const x = (i ? 1 : -1) * 3.98 + b.rand(-.06, .06); if (k) F.add('pew_drowned_' + k, x, z, PI + b.rand(-.05, .05)); else { F.add('pew', x, z + .2, PI + b.rand(-.3, .3), 1.05, -.06, .3 * (i ? 1 : -1)); F.grave(x, z + 1.7); } });
      F.add('drowned_prior', .5, 17.9, .05);
      for (const [f, z0, n] of [[-1, 24.6, 6], [1, 9.6, 6], [1, 34, 0]]) for (let i = 0; i < n; i++) if (!b.chance(.12)) F.add('body_wrapped', f * 11 + b.rand(-.12, .12), z0 + i * 1.02, PI / 2 + b.rand(-.09, .09), b.rand(.96, 1.05), .01);
      F.add('bell_wreck', BELL.x + sin(.25) * 1.3, BELL.z + cos(.25) * 1.3, .25); F.add('pew', 3.6, 13.6, 1.1, 1.05, .1, -.5, .3); F.add('pew', -5, 18.4, 2.6, 1.05, -.1, .2, -.5);
      F.lamp(BELL.x + 2.6, 2.4, 16.4, COLD, .4, { reach: 13, power: 1.3 }); F.lamp(0, 2.6, 27, COLD, .4, { reach: 15, power: 1.2 }); F.lamp(12, 2.2, 13, COLD, .3, { reach: 11, power: .8 }); F.lamp(-15, 2.2, 20, COLD, .3, { reach: 11, power: .8 });
      F.add('column_fallen', -11.6, 13, 1.7, 1, -.15); F.add('column_fallen', 11.6, 25.6, .5, 1.1, -.15); F.add('column_fallen', -10.6, 36, 1.2, 1, -.1); F.add('column_fallen', 12.6, 36.4, 2.3, .9, -.1);
      // the tower's room: candles over every tide the lake ever had
      for (const f of sides) { for (const [name, z] of [['candles_many', .4], ['candles_few', 2], ['candles_few', -1.6]]) { const [x, y, w] = tilted(f * 4, 2.49, z); F.add(name, x, w, b.rand(0, TAU), 1, y); } F.lamp(f * 3.2, 3.2, .3, 0, 1, { reach: 9, power: 1.7 }); }

      for (const [x, z] of [[0, 23], [0, 27], [0, 31], [-10, 17], [10, 20], [16, 9], [-18, 14], [-12, -4], [13, -6], [18, 25], [-20, 27], [2, 9.6]]) F.grave(x, z);
      for (const [x, z] of [[-8.6, -24], [10, -24], [35, 2], [31.5, -9], [-29.5, -11]]) if (hypot(x, z) < 43) { F.grave(x, z); F.add('cilia', x + 2, z + 1, b.rand(0, TAU), b.rand(.9, 1.3)); F.add('cilia', x + 2.9, z - .2, b.rand(0, TAU), b.rand(.8, 1.1)); F.add('clot', x - 2, z + 1.6, b.rand(0, TAU), b.rand(.8, 1.2)); }
      F.loot('med', 2.6, -1.6);
    }
  });

  /* ================================================================ the Belfry of Whispers */
  // Its door looks to the Narthex's side, the artery comes in at its left hand (+x), the slab with the niches stands between.
  const W = atan2(-WHISPERS.x, -WHISPERS.z) - PI / 2, octagon = [1, 3, 4, 5, 6, 7].map(k => box(k % 6 === 1 ? 1.8 : 2.1, .5, 9, { x: sin(k * PI / 4) * 4.45, z: cos(k * PI / 4) * 4.45, yaw: k * PI / 4 }));
  P.part('belfry_whispers', { size: [16.2, 60, 15.6], far: 2600, macro: true, roof: box(3.9, 3.9, 9), solid: [
    ...octagon, ...sides.map(f => round(.62, 9, f * 2.16, 5)), box(2.2, 1.9, 9, { x: 6.2, yaw: PI / 2, z: 0 }), round(6.4, 34, 0, 0, { y0: 9.4 }), round(6.6, 37, 0, 0, { y0: 35 })
  ] });
  T([
    ['silk_stay', [7.2, 25.2, 19.2], [round(.6, 1.8, 0, 9.1)], 420], ['order_slab', [2.5, 9.55, 1.3], box(1.2, .55, 9), 260],
    ['chime_eye', [4.1, 7.5, 1.9], box(1.25, .3, 1.2), 220], ['chime_hand', [8.3, 6.2, 6.9], [66, 128, 180, 230, 284].map(a => round(.5, 3, sin(a * DEG) * 3.35, cos(a * DEG) * 3.35)), 240],
    ['chime_well', [5.1, 6, 2.6], [round(1.25, .97), box(.62, .32, 4.6, { x: -2.25 })], 240], ['chime_keyhole', [7, 4.95, 1.7], sides.map(f => box(.8, .75, 4.6, { x: f * 2.35 })), 240]
  ], (size, solid, far) => ({ size, solid, far }));
  P.part('chime', { size: [.7, 1.4, .7], hangs: true, far: 110 });
  P.SIGNS = Object.freeze(['eye', 'hand', 'moon', 'key']);
  for (const sign of P.SIGNS) { P.part('sign_' + sign, { size: [1.1, 1.1, .2], far: 160 }); P.part('chime_stone_' + sign, { size: [2.7, 3.65, 1.1], solid: box(1.2, .42, 3.4), far: 220 }); }

  // Each chime hangs in a place that has the shape of its sign: a lid with the chime for a pupil and a ring of watchers
  // round it; a hand of bones; a crescent over a well; the gap between two who hold it up. All look to the tower.
  // [sign, degrees round the tower in the world (0 south, 90 east), metres off, the part, where its stone stands, which way that looks]
  const HANGS = 3.6, PLACES = [['eye', 100, 34, 'chime_eye', [-3.1, 1.2], .3], ['hand', 8, 33.5, 'chime_hand', [-4.6, 3.9], .5], ['moon', 281, 35, 'chime_well', [3.5, .7], -.35], ['key', 192, 34, 'chime_keyhole', [5, 1.5], -.35]];
  const place = ([, deg, q]) => ({ x: sin(deg * DEG) * q, z: cos(deg * DEG) * q, yaw: deg * DEG + PI });
  P.CHIMES = Object.freeze(PLACES.map(p => { const { x, z, yaw } = place(p); return spot({ x: WHISPERS.x + x, z: WHISPERS.z + z, y: HANGS, yaw, sign: p[0] }); }));
  const SLAB = [sin(PI / 4) * 5.62, cos(PI / 4) * 5.62];
  P.ORDER_SLOTS = Object.freeze([6, 4.66, 3.32, 1.98].map(y => spot({ ...world(WHISPERS, W, ...SLAB), y, yaw: W + PI / 4 })));
  P.BELLS_WATER = Object.freeze([spot({ ...drowned(BELL.x, BELL.z), y: BELL.y, yaw: D + BELL.turn, tilt: BELL.tilt }), spot({ x: WHISPERS.x, y: 8.1, z: WHISPERS.z, yaw: W, tilt: 0 })]);

  P.landmark({
    id: 'whispers', name: WHISPERS.name, x: WHISPERS.x, z: WHISPERS.z, r: 44,
    build(b) {
      const F = frame(b, W), G = frame(b, 0), burn = (f, name, x, z, y = 0, reach = 9, power = 1, s = 1) => { f.add(name, x, z, b.rand(0, TAU), s, y); f.lamp(x, y + .6 * s + .3, z, 0, 1, { reach, power }); };
      F.add('belfry_whispers', 0, 0); F.lamp(0, 41.6, 0, RED, 10, { reach: 4, group: 'artery3', live: true }); F.lamp(0, 41.6, 0, 0, 11, { reach: 4, id: 'bell3' }); F.door('gold3', 'belfry_fire', 0, 0, 0, .36, 38);
      F.lamp(4, 7, 14, RED, .01, { reach: 24, power: 2, group: 'artery3', live: true });
      b.paint('silt', 0, 0, 40, .7, .6); F.paint('flags', 0, 0, 9, .8, .5); F.strip('flags', 0, 4, 0, 13, 3, .8, .5); F.paint('skin', 11, 0, 9, .6, .8); F.strip('bone', 2, 10, 8, 40, 3, .7, .8);

      // the slab with the four niches; under it those who read it by candlelight
      F.add('order_slab', ...SLAB, PI / 4); const S = F.in(...SLAB, PI / 4); burn(S, 'candle_bank', 0, 1.35, 0, 11, 1.5, .72); S.lamp(0, 5, 1.7, 0, .05, { reach: 9, power: 3 }); S.add('candles_few', -1.7, .9, 1); S.add('candles_many', 1.8, .8, 2, .9);
      S.add('body_wrapped', 1.9, 3, 1.9); S.add('skull_heap', -2.5, .5, 1, .8);
      // at the door and under the bell
      for (const f of sides) { F.add('bone_lamp', f * 3.1, 6.6, f); F.lamp(f * 3.1, 2.5, 6.6, 0, 1, { reach: 11, power: 1.4 }); } F.add('silk_floor', 0, 0, .4, 1.2); burn(F, 'candles_many', -2.4, -2, 0, 9, 1); burn(F, 'candles_many', 2.6, -1.6, 0, 9, 1, .9); F.add('candles_few', -3, .6, 1); F.add('cocoon_stood', -1.1, -3.1, .3); F.add('cocoon_stood', .5, -3.2, -.2, .95);

      // the stays, and the catch hung from them: the higher the smaller their number
      [-60, -86, -108, -148, -173, 166, 120].forEach((deg, i) => {
        const a = deg * DEG, s = b.rand(.94, 1.05), Y = F.in(sin(a) * 14 * s, cos(a) * 14 * s, a); Y.add('silk_stay', 0, 0, 0, s); Y.add('silk_floor', b.rand(-.6, .6), 8.4, b.rand(0, TAU), 1, .02);
        for (const t of [.4, .5, .62, .75]) if (b.chance(.85)) Y.add(b.pick(['cocoon_hung', 'cocoon_hung_b', 'cocoon_hung', 'cocoon_down']), b.rand(-.05, .05), (9 - 18 * t) * s, b.rand(0, TAU), b.rand(.95, 1.12), 25 * t ** 1.32 * s);
        if (i % 2) Y.add('cocoon_stood', 1.5, 8, b.rand(0, TAU)); else Y.add('silk_mound', -2.6, 7, b.rand(0, TAU), .8);
      });

      PLACES.forEach((p, i) => {
        const [sign, deg, , part, [sx, sz], look] = p, at = place(p), C = G.in(at.x, at.z, at.yaw), Q = C.in(sx, sz, look);
        C.add(part, 0, 0); C.door('chime' + i, 'chime', 0, 0, b.rand(0, TAU), 1, HANGS); C.paint('silt', 0, 0, 7, .95, .6); C.strip('bone', 0, 2, 0, 24, 1.6, .75, .8);
        Q.add('chime_stone_' + sign, 0, 0); Q.add('candles_many', -.75, .95, 1, .9); Q.add('candles_few', .7, 1, 2); Q.lamp(-.3, 1, 1.5, 0, 1.2, { reach: 10, power: 1.5 });
        if (sign === 'eye') for (let k = 0; k < 11; k++) { const a = (56 + k * 24.8) * DEG, q = 5 + b.rand(-.25, .35); if (k === 3 || k === 8) continue; C.add(b.chance(.5) ? 'cocoon_stood' : 'cocoon_stood_b', sin(a) * q, cos(a) * q, a + PI + b.rand(-.12, .12), b.rand(.95, 1.12)); }
        if (sign === 'hand') { C.add('silk_floor', .3, -.4, 1); C.add('bones_loose', -1.4, -1.6, 2); C.add('candles_few', 1.5, -1.7, 1); C.lamp(1.5, .8, -1.7, 0, .7, { reach: 7, power: .7 }); C.add('bone_heap', 4.6, -2.6, 1, .9); }
        if (sign === 'moon') { C.lamp(0, 1.5, 0, COLD, 1, { reach: 9, power: 1.6 }); C.add('skull_heap', 1.9, -1.2, 1, .8); C.add('candles_few', 1.6, .8, 0); C.add('silk_mound', -4.6, -1.6, .6, .8); }
        if (sign === 'key') { C.add('candles_many', -3.5, 1.7, 1); C.lamp(-3.5, .9, 1.9, 0, 1, { reach: 8, power: .9 }); C.add('wax_figure_a', -1.7, 5, PI - .3); C.add('cocoon_stood', 4.6, -2.8, 2.6); C.add('silk_mound', -4.4, -2.6, 2, .8); }
        C.grave(-3.6, 7.4); C.grave(4.4, 7);
      });

      // cocoons in broken rings between the places, a lane at every place and at the door
      const lanes = [...PLACES.map(p => p[1]), W / DEG, W / DEG + 90], off = (a, c) => Math.abs(((a - c) % 360 + 540) % 360 - 180);
      for (const [q, step] of [[27, 5.2], [41, 3.6]]) for (let deg = 0; deg < 360; deg += step) {
        if (lanes.some(c => off(deg, c) * DEG * q < (q < 30 ? 4.6 : 7.4)) || P.noise(deg / 24 + q, q, 91, b.seed) < .46) continue; const a = deg * DEG, d = q + b.rand(-.5, .5); G.add(b.pick(['cocoon_stood', 'cocoon_stood_b', 'cocoon_stood', 'cocoon_cluster', 'cocoon_husk']), sin(a) * d, cos(a) * d, a + b.rand(-.4, .4) + PI, b.rand(.92, 1.15), 0, b.rand(-.06, .06), b.rand(-.08, .08));
      }
      for (const [deg, q, s] of [[46, 22, 1], [152, 40, 1.05], [238, 33, 1.1], [318, 37, 1], [325, 18, .9]]) { const a = deg * DEG; G.add('silk_sheet', sin(a) * q, cos(a) * q, a + b.rand(-.3, .3), s); G.grave(sin(a) * (q + 3), cos(a) * (q + 3)); }
      for (const [deg, q] of [[60, 14], [35, 27], [262, 22], [350, 21], [172, 23], [125, 31], [215, 20], [300, 28]]) { const a = deg * DEG; G.grave(sin(a) * q, cos(a) * q); }
      for (const [deg, q] of [[66, 30], [345, 24], [212, 36], [300, 21]]) { const a = deg * DEG; burn(G, 'candles_many', sin(a) * q, cos(a) * q, 0, 9, 1); G.add('candle_tall', sin(a) * q + 1.1, cos(a) * q + .5, a); }
      G.loot('cells', sin(5.55) * 36, cos(5.55) * 36); G.loot('ammo', sin(1.15) * 20, cos(1.15) * 20);
    }
  });
  return P;
});
