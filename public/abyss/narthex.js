// The Hollow: the Narthex, where The Hollow Heart begins: the porch of a church the hill swallowed, shut by fallen rock on
// one side and by a bronze door on the other. A survivor comes to at (0, 352) and looks north, at the door. One lantern
// burns, beside a dead conductor who holds out the key; the rest is cold light through a hole in the vault, and silence.
// Contract: docs/ABYSS.md; the shapes: scripts/abyss/build/narthex.mjs.
//
//   P.CONDUCTOR { x, z, yaw }    where he sits         P.KEY { x, y, z }    the key in his hand
//   P.SHAFT { x, z, r, top }     where the light falls in, for what drifts in the air
//   doors: 'narthexL', 'narthexR'   the leaves, hinged at their outer edges; they open outward, onto the Street:
//                                   world.door('narthexL', { yaw: P.LEAVES * t, solid: false }), the right one by -P.LEAVES * t
//          'narthexKey'             the key: world.door('narthexKey', { gone: true }) once it is taken
//   lamps: 'narthex' (all of them, a group), 'narthexLantern', 'narthexLock' (the glint in the lock)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI } = Math, COLD = [.4, .92, .95];
  // The room, from its middle at (0, 344), as in narthex.mjs: three bays of 9.4 m from the door's wall to the stair's, the
  // nave 10.8 m wide between the piers, 16 m from wall to wall.
  const X = 0, Z = 344, BAY = 9.4, NAVE = 5.4, WALL = 8, SPRING = 5.4, NORTH = -16.6, SOUTH = NORTH + BAY * 3, DOOR = P.DOOR.z - Z;

  /* ---------------------------------------------------------------- the shell */
  const rock = (x0, x1, z0, z1, h = 14) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, h });
  // (The lamps' light is baked flat, as seen from above: whatever stands low in the room and stops it would leave a black patch
  // on the vault. What is lower than .4 m stops no light, and still nobody walks through it.)
  const LOW = .39;
  // (behind each wall the solid runs on into the hill, so that nothing pushed about can come to rest in a hollow of the rock)
  for (const v of ['a', 'b']) P.part('narthex_bay_' + v, { size: [10.2, 10.6, 3.45], solid: [rock(-4.7, 4.7, -13, .02), { x: 0, z: .22, hx: 3.95, hz: .24, h: .46 }], far: 90 });
  P.part('narthex_pier', { size: [1.75, 9.6, 3.2], solid: [rock(-.78, .78, -2.6, .02, 11), { x: 0, z: .06, r: .42, h: 5.4 }], far: 90 });
  P.part('narthex_arch', { size: [11.2, 5.5, .9], far: 90 });
  P.part('narthex_vault', { size: [11.1, 5.65, 9.7], far: 90 });
  P.part('narthex_vault_broken', { size: [11.1, 8.45, 9.7], far: 90 });
  P.part('narthex_north', { size: [11.8, 11.05, 1.55], solid: [rock(-20, -2.6, -1.45, .02), rock(2.6, 20, -1.45, .02)], far: 90 });
  P.part('narthex_sleeper', { size: [6.2, 3, .75], far: 140 });
  P.part('narthex_south', { size: [11.8, 10.6, 4.15], solid: [rock(-20, -1.75, -16, .02), rock(1.75, 20, -16, .02), rock(-1.8, 1.8, -16, -1.1)], far: 90 });
  P.part('narthex_fall', { size: [3.8, 4.75, 4.1], solid: { x: 0, z: .7, hx: 1.75, hz: 1.05, h: LOW }, far: 60 });
  P.part('narthex_floor_a', { size: [15.9, .16, 9.5], shadow: false, far: 70 });
  P.part('narthex_floor_b', { size: [15.9, .16, 9.5], shadow: false, far: 70 });

  /* ---------------------------------------------------------------- from outside */
  const FRONT = DOOR - 2.4;                          // the plane of the church's front
  P.part('narthex_portal', { size: [10.4, 12.3, 2.5], solid: [-1, 1].flatMap(e => [[2.6, -2.4], [3.15, -1.85], [3.7, -1.2]].map(([x, z], k) => ({ x: e * (x + 4), z: (z - 2.4) / 2 - .05 + [.27, .32, .32][k], hx: 4, hz: (z + 2.4) / 2 + .3, h: 12 }))), far: 260 });
  P.part('narthex_front', { size: [19.8, 19.4, 1.3], solid: [-1, 1].map(e => ({ x: e * 12.2, z: -1.1, hx: 7.95, hz: 1.36, h: 12 })), far: 320 });
  for (const [v, w, h, d] of [['a', 18.6, 19.3, 16.7], ['b', 17.5, 13.8, 17.4], ['c', 18.1, 18.8, 15.3]]) P.part('narthex_cliff_' + v, { size: [w, h, d], solid: rock(-8.2, 8.2, -6.6, .7, h - 2), far: 320 });
  P.part('narthex_crest', { size: [18.6, 10.4, 16.7], far: 320 });

  /* ---------------------------------------------------------------- the door */
  // Each leaf stands on its hinge; both sides of a landmark's door are solid until the story says otherwise.
  P.part('narthex_leaf_l', { size: [2.6, 7, .7], solid: { x: 1.3, hx: 1.3, hz: .2, h: 7 }, far: 150 });
  P.part('narthex_leaf_r', { size: [2.6, 7, .7], solid: { x: -1.3, hx: 1.3, hz: .2, h: 7 }, far: 150 });
  P.part('door_key', { size: [.3, .03, .11], far: 30 });

  /* ---------------------------------------------------------------- who is there, and what */
  P.part('conductor', { size: [.72, 1, 1.2], solid: { z: .45, hx: .4, hz: .5, h: LOW }, far: 60 });
  P.part('narthex_pew', { size: [2.32, 1.02, .66], solid: { hx: 1.18, hz: .3, h: -.2 }, far: 60 });          // (some stand on others, .5 m up)
  P.part('narthex_dead_l', { size: [4, 3.3, 3.2], solid: [{ x: -.75, z: .65, hx: 1.35, hz: .7, h: LOW }, { x: .4, z: .85, r: .5, h: LOW }, { x: -1.35, z: 1.6, r: .55, h: LOW }, { x: -.7, z: 1.3, r: .35, h: LOW }], far: 90 });
  P.part('narthex_dead_r', { size: [3.9, 3.2, 3.1], solid: [{ x: .75, z: .65, hx: 1.3, hz: .7, h: LOW }, { x: -.4, z: .9, r: .5, h: LOW }, { x: 1.3, z: 1.6, r: .55, h: LOW }, { x: .62, z: 1.3, r: .35, h: LOW }], far: 90 });
  P.part('narthex_dead_crawl', { size: [1.2, .65, 2.3], solid: { z: -.1, hx: .35, hz: .85, h: LOW }, far: 60 });
  P.part('narthex_dead_sit', { size: [.8, .97, .96], solid: { z: .1, r: .4, h: LOW }, far: 60 });
  for (const v of ['bound', 'hollow', 'covered']) P.part('saint_' + v, { size: [.66, 2.15, .6], solid: { r: .3, h: 2.1 }, far: 90 });
  P.part('bone_drawers', { size: [6.6, 3.8, .85], solid: { hx: 3.3, hz: .3, h: 3.7 }, far: 60 });
  P.part('font_waxed', { size: [1.54, 1.52, 1.5], solid: { r: .68, h: LOW }, far: 60 });
  P.part('narthex_roots', { size: [3.55, 10.7, 4.15], hangs: true, shadow: false, far: 60 });
  P.part('narthex_rubble', { size: [3, .8, 2.4], solid: { hx: 1.1, hz: .8, h: LOW }, far: 60 });

  // Where he sits, and the key in his open hand (as conductor() in narthex.mjs leaves it: before him, a little to his right).
  const SEAT = { x: -4.98, z: 2.35, yaw: 1.12 }, spot = (dx, dz) => ({ x: SEAT.x + dx * cos(SEAT.yaw) + dz * sin(SEAT.yaw), z: SEAT.z - dx * sin(SEAT.yaw) + dz * cos(SEAT.yaw) }), PALM = spot(-.335, .6);

  P.landmark({
    id: 'narthex', name: 'The Narthex', x: X, z: Z, r: 30,
    build(b) {
      const lamp = (x, y, z, color, more) => b.lamp(x, y, z, color, 1, { group: 'narthex', ...more });
      // the shell
      for (let k = 0; k < 3; k++) {
        const z = NORTH + BAY * (k + .5); b.add(k % 2 ? 'narthex_floor_b' : 'narthex_floor_a', 0, z, k === 2 ? PI : 0);
        b.add(k === 1 ? 'narthex_vault_broken' : 'narthex_vault', 0, z, 0, 1, SPRING);
        for (const e of [-1, 1]) b.add((k + (e > 0)) % 2 ? 'narthex_bay_b' : 'narthex_bay_a', e * WALL, z, -e * PI / 2);
      }
      for (let k = 0; k < 4; k++) { const z = NORTH + BAY * k; for (const e of [-1, 1]) b.add('narthex_pier', e * NAVE, z, -e * PI / 2); b.add('narthex_arch', 0, z, k % 2 ? PI : 0, 1, SPRING); }
      b.add('narthex_north', 0, NORTH, 0); b.add('narthex_sleeper', 0, NORTH + .02, 0, 1, 7.55);
      b.add('narthex_south', 0, SOUTH, PI); b.add('narthex_fall', 0, SOUTH + 1.15, PI);
      b.roof(0, (DOOR + SOUTH + 4) / 2, WALL + .3, (SOUTH + 4 - DOOR) / 2, 0, 15);

      b.door('narthexL', 'narthex_leaf_l', -2.6, DOOR); b.door('narthexR', 'narthex_leaf_r', 2.6, DOOR);
      b.add('narthex_dead_l', -2.95, NORTH - .25, .06, 1.04); b.add('narthex_dead_r', 2.95, NORTH - .25, -.08, 1.02);
      b.add('narthex_dead_crawl', -1.35, NORTH + 6.4, PI + .3); b.add('narthex_dead_crawl', 2.6, NORTH + 10.3, PI - .5, .96); b.add('narthex_dead_sit', 6.6, NORTH + 6.8, -1.9);

      // The church's front in the rock, and the hill all round: no way behind it.
      b.add('narthex_portal', 0, FRONT, PI); b.add('narthex_front', 0, FRONT, PI); b.add('narthex_sleeper', 0, DOOR - .12, PI, 1, 7.45);
      for (const [name, e, k] of [['saint_hollow', -1, 0], ['saint_bound', 1, 0], ['saint_covered', -1, 1], ['saint_hollow', 1, 1]]) b.add(name, e * (3.42 + k * .55), FRONT + .95 - k * .62, PI - e * .35, 1.12, .72);
      b.add('lantern', -6.75, FRONT + .12, .4, 1.15, 1.18); lamp(-6.75, 1.75, FRONT - .3, 0, { reach: 10, power: 1.5, group: 'street' });
      const cliff = (v, x, z, yaw, s = 1) => b.add('narthex_cliff_' + v, x, z, yaw, s);
      cliff('a', 15.6, FRONT - .9, PI + .06, .96); cliff('c', -15.9, FRONT - .8, PI - .05, .92); b.add('narthex_crest', -.6, FRONT + 2.2, PI, 1.05, 10.8);
      cliff('b', 23.2, FRONT + 5, PI * .72, 1.05); cliff('b', -23.4, FRONT + 5.2, -PI * .72, 1.1);
      for (const e of [-1, 1]) { cliff(e > 0 ? 'c' : 'a', e * 25, -4.5, e * PI / 2, .9); cliff(e > 0 ? 'a' : 'c', e * 25, 11, e * PI / 2, .94); cliff('b', e * 22.4, 23.6, e * PI * .24, 1.08); }
      cliff('a', 8, 27.4, .05); cliff('c', -8.2, 27.2, -.05, .93);

      // Saints in the niches, the drawers of bones over the bench across from him.
      const niche = (name, side, bay, s = 1) => b.add(name, side * (WALL + .22), NORTH + BAY * (bay + .5), -side * PI / 2, s, .98);
      niche('saint_covered', -1, 1); niche('saint_hollow', -1, 2); niche('saint_bound', 1, 0); niche('saint_bound', -1, 0, .97); niche('saint_hollow', 1, 1);
      b.add('bone_drawers', WALL - .3, NORTH + BAY * 2.5, -PI / 2, 1, .44);
      for (let k = 0; k < 13; k++) b.add('skull', WALL - .42 + b.rand(-.1, .1), NORTH + BAY * 2.5 - 2.8 + k * .46 + b.rand(-.12, .12), -PI / 2 + b.rand(-.5, .5), b.rand(.95, 1.1), 4.2);

      // Under the hole: what fell, what hangs, the font in the light.
      b.add('narthex_roots', .9, -3, 0, 1, 11); b.add('font_waxed', 1.55, -3.9, .4); b.add('narthex_rubble', 3.35, -1.3, .5);

      // The conductor in the one warm corner.
      b.add('conductor', SEAT.x, SEAT.z, SEAT.yaw); b.door('narthexKey', 'door_key', PALM.x, PALM.z, SEAT.yaw + 1.9, 1, .405);
      b.add('lantern', -4.75, 3.5, .5); lamp(-3.75, 1.5, 3.9, 0, { reach: 9, power: .62, id: 'narthexLantern' });

      // Pews, thrown about by those who built a wall of them and by those who tore it down.
      const pew = (...at) => b.add('narthex_pew', ...at);
      pew(-3.6, 7.9, 1.25); pew(3.3, 6.4, -1.9); pew(4.3, 4.35, .35, 1, 0, 0, .06); pew(-6.6, 6.7, .1, 1, .47); pew(-3.9, -1.4, .7); pew(-4.6, -3.6, 1.9, 1, .52, 1.35); pew(5.1, -8.9, -.5, 1, .05, .16); pew(6.2, .3, PI / 2 + .2, 1, .46, 0, .1);

      // The cold that falls in, and few flames: one on the font (it lights nothing), some among the dead.
      lamp(.9, 2.9, -3, COLD, { reach: 9, power: 1 }); lamp(.9, 5.5, -3, COLD, { reach: 19, power: 1.9 }); lamp(1.8, 6, 6.4, COLD, { reach: 13, power: .75 });
      b.add('candles_few', -1.95, NORTH - .75, .4); lamp(-1.9, .55, NORTH - .45, 0, { reach: 7, power: .45 }); b.add('candles_few', 2.1, NORTH - .7, 2.1, .9);
      b.add('candles_few', 2.05, NORTH + 2.5, 1, 1.05); b.add('candle', 1.75, NORTH + 2.1, 0, 1.1); lamp(1.95, .5, NORTH + 2.5, 0, { reach: 7, power: .45 });
      lamp(.3, 1.3, DOOR + .5, 0, { reach: 1.6, power: .25, id: 'narthexLock' });
    }
  });
  const world = (o, y) => Object.freeze({ x: X + o.x, z: Z + o.z, ...y });
  return Object.assign(P, { CONDUCTOR: world(SEAT, { yaw: SEAT.yaw }), KEY: world(PALM, { y: .42 }), LEAVES: 1.5, SHAFT: Object.freeze({ x: X + .9, z: Z - 3, r: 1.4, top: 10.6 }) });
});
