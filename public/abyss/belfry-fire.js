// The Hollow: the Belfry of Ash with its hall of vents and the Belfry of Chains with its three winches: two of the four
// towers at the ends of the Heart's arteries. Only the places are here; the rules of the story are heart.js's.
// Shapes: scripts/abyss/build/belfry-fire.mjs. Contract: docs/ABYSS.md.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, atan2, hypot, PI } = Math, TAU = PI * 2;
  const box = (hx, hz, h, o) => ({ hx, hz, h, ...o }), round = (r, h, x = 0, z = 0, o) => ({ r, h, x, z, ...o }), sides = [-1, 1];
  const [ASH, CHAINS] = P.BELFRIES, RED = [1, .05, .03], EMBER = [1, .56, .2];
  const T = (list, make) => list.forEach(([name, ...a]) => P.part(name, make(...a)));

  /* ---------------------------------------------------------------- the bells */
  // `bell_great` hangs: its origin is the top of its loops, its lip P.BELL.h lower. P.BELLS[k]: where that point is before the
  // story begins (y with it). Each is a door, 'bell0' and 'bell1', so that the story can swing it (tx, tz) and lower it (y).
  const BELL = P.BELL = Object.freeze({ h: 2.6, r: 1.3 }), LIP = 2.35, BELLS = P.BELLS || (P.BELLS = []);
  P.part('bell_great', { size: [2.7, 2.75, 2.7], hangs: true, solid: round(1.2, -.5, 0, 0, { y0: -2.6 }), far: 420 });
  P.part('belfry_fire', { size: [10.6, 3.6, 10.8], far: 700, macro: true, shadow: false });

  /* ---------------------------------------------------------------- the keep of Ash */
  // Eight walls round a room 11 m wide; the way in is toward +z, 3.9 m wide.
  const keepWalls = [1, 2, 3, 4, 5, 6, 7].map(k => { const a = k * PI / 4, odd = k % 2, d = odd ? 7.6 : 6.9; return box(odd ? 2.4 : 4.6, odd ? 1.35 : 1.25, 44, { x: sin(a) * d, z: cos(a) * d, yaw: a }); });
  P.part('ash_keep', { size: [17.2, 58.6, 17], far: 2600, macro: true, roof: { hx: 5.4, hz: 5.4, h: 15 }, solid: [...keepWalls, ...sides.map(f => box(1.3, 1.35, 44, { x: f * 3.25, z: 7.1 })), box(2, 1.3, 44, { z: 7, y0: 5 }), round(2.4, 26, -6.5, -6.5)] });
  P.part('ash_vein', { size: [16, 54, 16], far: 2600, macro: true, live: true, shadow: false, solid: [round(2.2, 3.6, 7.9, 6.2), round(1.1, 2.4, 4.5, 3.5)] });

  /* ---------------------------------------------------------------- its hall */
  const bay = (low, ...rest) => [box(3, .5, low), ...rest];
  T([
    ['ash_wall_a', [6.1, 10, 1.2], bay(2.6, box(.92, .5, 9, { x: -2.08 }), box(.92, .5, 9, { x: 2.08 }))], ['ash_wall_b', [6.1, 9.4, 1.2], bay(2.6, box(.92, .5, 4, { x: -2.08 }), box(.92, .5, 8, { x: 2.08 }))],
    ['ash_wall_c', [6.1, 9.4, 1.2], bay(4, box(1, .5, 9, { x: -2 }))], ['ash_wall_low', [6.1, 3.2, 1.2], bay(1.7)],
    ['ash_portal', [16.1, 15.5, 2.1], [...sides.map(f => box(2.75, .8, 8.6, { x: f * 5.25 })), box(5, .75, 13, { x: -1, y0: 8.6 })]],
    ['ash_arch', [14.3, 15.6, 5.9], sides.map(f => box(.75, .8, 9, { x: f * 6.4 }))], ['ash_arch_broken', [14.3, 15.6, 1.8], [box(.75, .8, 9, { x: -6.4 }), box(.75, .8, 3.4, { x: 6.4 })]]
  ], (size, solid) => ({ size, solid, far: size[1] > 9.6 ? 420 : 320 }));
  T([
    ['vent_grate', [3.8, .27, 3.8], undefined, 150], ['burnt_pew', [2.6, 1.4, 1.1], box(1.26, .5, 1.1), 130], ['burnt_pew_b', [2.6, 1.4, 1.1], box(1.26, .5, 1.1), 130],
    ['burnt_kneel', [.7, 1.15, .7], round(.34, 1), 120], ['burnt_crawl', [.75, .62, 2.4], undefined, 110],
    ['ash_dune', [7, 1.4, 4.7], box(2.7, 1.2, .9, { z: .1 }), 200], ['ash_drift', [5.8, 1.9, 2.5], undefined, 190], ['charred_beam', [7, .55, 1.4], box(3.3, .28, .5), 170], ['ember_heap', [3.7, 1.2, 3.2], round(1.35, 1), 200]
  ], (size, solid, far) => ({ size, solid, far }));

  // The grates in the hall's floor, in five rows across it, every 11.5 m. r: how far a burst reaches; phase: when in its cycle
  // (0..1) each bursts, spread so that in a row there is always one that sleeps; row: 0 is the one before the tower's door.
  // Between the rows it is safe; round the outside, through the two breaches in the west wall, three of them can be passed.
  const ROWS = [[15, 3], [26.5, 2], [38, 3], [49.5, 2], [61, 2]];
  P.VENTS = Object.freeze(ROWS.flatMap(([z, n], row) => Array.from({ length: n }, (_, i) => Object.freeze({
    x: ASH.x + (n === 3 ? (i - 1) * 4.2 : (i ? 3.6 : -3.6)), z: ASH.z + z, r: n === 3 ? 2.1 : 2.3, row, phase: (row * .19 + i / n) % 1 }))));

  BELLS[0] = P.BELL_ASH = Object.freeze({ x: ASH.x, y: LIP + BELL.h, z: ASH.z });

  P.landmark({
    id: 'ash', name: ASH.name, x: ASH.x, z: ASH.z, r: 36,
    build(b) {
      const face = (x, z, X = 0, Z = 0) => atan2(X - x, Z - z);                       // (a thing's +z toward a point)
      b.add('ash_keep', 0, 0); b.add('ash_vein', 0, 0);
      b.lamp(1.4, 48, .6, RED, 10, { reach: 4, group: 'artery0', live: true });
      b.lamp(1.4, 48, .6, 0, 11, { reach: 4, id: 'bell0' }); b.door('gold0', 'belfry_fire', 1.42, .52, 0, 1, 45.55); b.door('bell0', 'bell_great', 0, 0, .3, 1, BELLS[0].y);
      b.paint('ash', 0, 0, 22, .95, .5); b.strip('ash', 0, 8, 0, 70, 12, 1, .8); for (let i = 0; i < 26; i++) b.paint('ash', b.rand(-32, 15), b.rand(-14, 72), b.rand(6, 12), b.rand(.6, .95), .9); for (let z = 9; z < 78; z += 5) b.paint('flags', b.rand(-1.5, 1.5), z, b.rand(4.4, 7.4), b.rand(.45, .8), .7); b.paint('flags', 0, 0, 7, .7, .4);

      // the walls, bay by bay from the tower to the gable; two bays on the west side are gone
      const W = [['c', 0], ['a', 0], null, ['b', 1], ['a', 1], ['low', 0], ['c', 1], ['a', 0], null, ['b', 0]], E = [['low', 1], ['b', 0], ['a', 0], ['a', 1], ['c', 0], ['b', 1], ['a', 0], ['low', 0], ['c', 1], ['a', 1]];
      [W, E].forEach((list, k) => list.forEach((q, i) => { if (q) b.add('ash_wall_' + q[0], k ? 6.9 : -6.9, 9 + i * 6, PI / 2 + (q[1] ? PI : 0) + b.rand(-.012, .012)); }));
      b.add('ash_portal', 0, 66.6);
      b.add('ash_arch', 0, 18.3, PI); b.add('ash_arch_broken', 0, 32.4); b.add('ash_arch', 0, 44); b.add('ash_arch_broken', 0, 54, PI);
      for (const v of P.VENTS) { const x = v.x - ASH.x, z = v.z - ASH.z; b.add('vent_grate', x, z, b.rand(0, TAU), v.r / 2.05); b.paint('ash', x, z, v.r + 2.2, 1, .6); b.lamp(x, .5, z, EMBER, .5, { reach: 5, power: .42 }); }
      // between two vents the middle is stopped: whoever sat there still does
      for (const [z, n] of ROWS) if (n === 2) { b.add('burnt_pew', 0, z - .7, PI + b.rand(-.06, .06)); b.add('burnt_pew_b', .05, z + .8, PI + b.rand(-.06, .06)); }
      for (const [x, z, k] of [[-4.4, 23.2, 0], [4.7, 20.2, 1], [4.6, 22.6, 0], [-4.7, 31.2, 1], [4.6, 32, 0], [-4.6, 34, 0], [4.7, 42.4, 1], [-4.7, 43.6, 0], [4.6, 45.2, 0], [4.7, 54.6, 1], [4.6, 57, 0]]) b.add(k ? 'burnt_pew_b' : 'burnt_pew', x, z, PI + b.rand(-.12, .12));
      for (const [x, z, a, s] of [[-5.9, 28.8, PI / 2, .8], [5.9, 35, -PI / 2, .9], [-5.9, 46.6, PI / 2, .9], [5.9, 50.4, -PI / 2, .7], [5.6, 11.2, -PI / 2, .7], [-9, 33, -PI / 2, 1.2], [-9, 47, -PI / 2, 1.1], [9, 24, PI / 2, 1.2], [9.2, 42, PI / 2, 1.3], [9, 60, PI / 2, 1.1]]) b.add('ash_drift', x, z, a, s);
      b.add('ember_heap', -6.9, 25, .4, .9); b.add('ember_heap', -7, 53.7, 2, .9); b.add('ember_heap', 5.6, 65, 1, .7); b.add('charred_beam', -8.8, 14.6, 1.45); b.add('charred_beam', 4.7, 47.8, 1.75, .8); b.add('charred_beam', -14.4, 61.4, .3);
      for (const [x, z] of [[-6.9, 25], [-7, 53.7]]) b.lamp(x, 1, z, EMBER, .7, { reach: 9, power: .7 });

      // the threshold
      for (const f of sides) { b.add('brazier', f * 3.7, 69.4, 0, 1.15); b.lamp(f * 3.7, 1.6, 69.4, 0, 1.6, { reach: 14, power: 1 }); }
      b.add('burnt_crawl', 1.5, 65.2, PI + .2); b.add('burnt_crawl', -1.1, 11.4, PI - .3); b.add('burnt_kneel', 2.6, 10.9, PI + .2);

      // the yard one goes round by: dunes, and those who prayed to the tower while it burned
      for (const [x, z, a, s] of [[-14.5, 24, .5, 1.1], [-20, 33, -.4, 1.25], [-13, 39.5, .2, 1], [-21.5, 46, .5, 1.3], [-27, 25, 1.3, 1.2], [-14, 50, -.3, .95], [-28, 39, 1.7, 1.3], [-19, 60, .1, 1.2], [15, 31, .3, 1.2], [14, 52, -.5, 1.3], [-17, 6, 1.2, 1.2], [-13, -13, .8, 1.2], [6, -17, 0, 1.2], [18, -8, 1.4, 1.1]]) b.add('ash_dune', x, z, a, s);
      for (let i = 0; i < 9; i++) { const x = -12.2 - i % 3 * 2.6 - b.rand(0, .8), z = 28 + (i / 3 | 0) * 2.1 + i % 3 * .8 + b.rand(0, .5); b.add(i === 4 ? 'burnt_crawl' : 'burnt_kneel', x, z, face(x, z) + b.rand(-.2, .2), b.rand(.95, 1.08)); }
      b.add('candles_many', -11.6, 26.8); b.add('candles_few', -12.6, 27.2); b.lamp(-11.8, .8, 26.8, 0, 1, { reach: 9 });
      for (const [x, z, s] of [[-24, 54, 1], [-10.6, 43.4, .8], [12, 18, 1], [-15, -4, 1.1], [10, -11.6, 1]]) b.add('ember_heap', x, z, b.rand(0, TAU), s);

      // under the bell
      for (let i = 0; i < 7; i++) { const a = 1.1 + i * .74, x = sin(a) * 4.3, z = cos(a) * 4.3; if (i % 2) b.add('candles_many', x, z, a); else b.add('burnt_kneel', x * .92, z * .92, a + PI); }
      b.lamp(-3.6, 1, -2.2, 0, 1.2, { reach: 10, power: .8 }); b.lamp(2.4, 1, -3.6, 0, 1.2, { reach: 10, power: .7 }); b.lamp(0, 9, 0, EMBER, 1.2, { reach: 13, power: .9 });

      for (const [x, z] of [[-17, 19], [-23, 30], [-16.6, 44], [-25, 50], [-12, 61], [11.6, 36], [12, 47], [15, 60], [-2, 33], [2, 44.2], [-19, -2], [-8, -16], [14, -15], [22, -2]]) b.grave(x, z);
      b.loot('ammo', -17.6, 36.6); b.loot('med', 3.4, 2.6);
    }
  });
  P.landmark({ id: 'ash:hall', quiet: true, x: ASH.x - 7, z: ASH.z + 54, r: 25, build() { } });

  /* ---------------------------------------------------------------- the tower of Chains */
  const A0 = -1.0175, polar = (a, r) => [sin(a) * r, cos(a) * r];                   // its first leg, where the artery comes in
  P.part('chains_tower', { size: [18.7, 61, 18.7], far: 2600, macro: true, solid: [0, 1, 2, 3].map(j => { const [x, z] = polar(A0 + j * PI / 2, 8.3); return round(1.5, 11, x, z); }) });
  P.part('chains_vein', { size: [18.4, 58.6, 15.8], far: 2600, macro: true, live: true, shadow: false, solid: [round(2.5, 6, -7.4, 4.6), round(1.9, 2.6, -10, 6.6)] });
  T([
    ['bell_chain', [.95, 8.6, .95], undefined, 460], ['great_links', [7.4, 1.1, 2], box(3.4, .7, .7), 170], ['guide_chain', [.35, 21, 43.4], undefined, 380], ['bell_bed', [6.4, .3, 6.4], undefined, 150],
    ['winch', [2, 1.9, 2.3], box(.95, 1.1, 1.8, { z: -.2 }), 190], ['winch_wheel', [2.1, 2.1, .4], undefined, 160], ['winch_mast', [4.8, 10.1, 2.5], sides.map(f => round(.42, 6, f * 1.75, 0)), 420],
    ['gibbet_hill', [24.3, 3.5, 15.2], [-1.42, -.95, -.48, 0, .48, .95, 1.42].map(a => { const [x, z] = polar(a, 9.1 - a * a * .5); return round(2.5, 2.4, x, z); }), 420],
    ['chain_pit', [6.2, 1.95, 6.2], round(3.05, 1), 240], ['cage_gantry', [18.1, 11.7, 5.5], [-8, 0, 8].flatMap(x => sides.map(f => round(.4, 9, x + (x ? Math.sign(x) * .5 : .2 * f), f * 2.1))), 420]
  ], (size, solid, far) => ({ size, solid, far, shadow: size[1] > .5 && size[2] < 40 }));

  // How high the bell's lip hangs over the ground: at first, and when one, two and three winches are wound. (x, z: where.)
  P.BELL_DROP = Object.freeze(Object.assign([30, 20, 10, 1.6], { x: CHAINS.x, z: CHAINS.z }));
  BELLS[1] = Object.freeze({ x: CHAINS.x, y: P.BELL_DROP[0] + BELL.h, z: CHAINS.z });
  // Its chain comes off a wheel in five pieces of eight metres, each a door. Those not yet wound off wait inside a sixth that
  // never moves. P.hang(lip) says where all of it is with the lip so high: for (const [id, how] of P.hang(lip)) world.door(id, how)
  const PIECE = 8, HOLD = BELLS[1].y + PIECE, links = [0, 1, 2, 3, 4];
  P.hang = lip => { const y = lip + BELL.h, d = y - BELLS[1].y; return [['bell1', { y: d }], ...links.map(k => ['chain1_' + k, k ? { y: Math.min(0, d + PIECE * (k - 1)), gone: d + PIECE * (k - 1) >= 0 } : { y: d }])]; };

  // The winches: fifty metres from the bell, three ways. One turns a winch looking at the tower (its +z is where one stands); its
  // wheel is a door, 'winch0' .. 'winch2', that turns round its own axis: world.door('winch0', { tz: angle }).
  const FAR = 50.05, HUB = [1.32, .62], ways = [PI + .42, PI / 2 + .28, .42];
  P.WINCHES = Object.freeze(ways.map(a => { const [x, z] = polar(a, FAR); return Object.freeze({ x: CHAINS.x + x, z: CHAINS.z + z, yaw: a }); }));

  P.landmark({
    id: 'chains', name: CHAINS.name, x: CHAINS.x, z: CHAINS.z, r: 26,
    build(b) {
      b.add('chains_tower', 0, 0); b.add('chains_vein', 0, 0); b.add('bell_chain', 0, 0, 0, 1, HOLD);
      b.lamp(0, 53.4, 0, RED, 11, { reach: 4, group: 'artery1', live: true }); b.lamp(0, 53.4, 0, 0, 12, { reach: 4, id: 'bell1' }); b.door('gold1', 'belfry_fire', 0, 0, 0, 1, 50.95);
      b.door('bell1', 'bell_great', 0, 0, .6, 1, BELLS[1].y); for (const k of links) b.door('chain1_' + k, 'bell_chain', 0, 0, 0, 1, k ? HOLD : BELLS[1].y);
      for (const a of ways) b.add('guide_chain', ...polar(a, 26.6), a, 1, 8.1);
      b.paint('bone', 0, 0, 13, .75, .7); b.paint('flags', 0, 0, 8.4, .8, .5); b.paint('silt', 0, 0, 24, .5, .9); for (let i = 0; i < 9; i++) b.paint(b.pick(['bone', 'wet', 'ash']), b.rand(-20, 20), b.rand(-20, 20), b.rand(3, 7), b.rand(.4, .8), .9);
      // where it will come down
      b.add('bell_bed', 0, 0, .2);
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2; b.add(i % 3 ? 'candles_few' : 'candles_many', ...polar(a, 3.7 + i % 2 * .4), a); } for (const a of [.4, 2.5, 4.6]) { const [x, z] = polar(a, 3.8); b.lamp(x, .7, z, 0, 1.2, { reach: 11, power: .9 }); }
      // chain that broke before: links on the ground, and lengths of it from the hoops with what they held
      b.add('great_links', 5.4, 10.6, .5); b.add('great_links', -11.4, -7.2, 2.2, .9); b.add('link_heap', 12.2, -8.4, .8);
      for (const [a, y, s] of [[.55, 20.6, .9], [2.72, 30.3, .9], [3.75, 20.6, 1], [5.6, 41, .9]]) b.add('cage_hung', ...polar(a, y > 40 ? 5.4 : y > 30 ? 5 : 5.9), a, s, y);
      for (const [x, z, a] of [[14.5, 5, 1.2], [15.4, 9.2, 1.4], [-3, -15.4, .1], [1.6, -16, -.1], [-14.2, -13.4, .8]]) b.add('iron_rail', x, z, a);
      b.add('anchor_great', 15.6, -1.4, -.6); b.add('skull_heap', -5.8, -11.2, .3); b.add('bone_heap', 9.6, 14.2, 1.1); b.add('bone_heap', -3.4, 14.8, 2, .9); b.add('candles_many', 14.6, -2.6); b.lamp(14.6, .7, -2.6, 0, 1, { reach: 9, power: .8 });
      for (const [x, z] of [[6, -13], [-9, -12], [17, 13], [4, 17.6], [18, -12], [-16, -4], [-8, 18], [12, 3]]) b.grave(x, z); b.loot('ammo', 11.4, 11.4);
    }
  });

  // Three yards, one round each winch; the winch stands in the middle, the tower lies toward -z of its own directions.
  const yard = (i, name, more) => P.landmark({
    id: 'winch' + i, name, x: P.WINCHES[i].x, z: P.WINCHES[i].z, r: 15,
    build(b) {
      const a = P.WINCHES[i].yaw, at = (u, v) => [u * cos(a) + v * sin(a), v * cos(a) - u * sin(a)], add = (n, u, v, yaw = 0, ...o) => b.add(n, ...at(u, v), a + yaw, ...o), lamp = (u, y, v, ...o) => { const [x, z] = at(u, v); b.lamp(x, y, z, ...o); };
      add('winch', 0, 0); b.door('winch' + i, 'winch_wheel', ...at(0, HUB[1]), a, 1, HUB[0]); add('winch_mast', 0, -1.85);
      b.paint('bone', 0, 0, 5.5, .8, .7); b.paint('flags', ...at(0, .6), 3.2, .75, .5); add('lantern', .84, .72, .4, 1, .24); lamp(1.2, 1, 1, 0, 1.2, { reach: 12, power: 1.1 });
      more({ ...b, at, add, lamp, paint: (ch, u, v, ...o) => b.paint(ch, ...at(u, v), ...o), grave: (u, v) => b.grave(...at(u, v)), loot: (kind, u, v) => b.loot(kind, ...at(u, v)) });
    }
  });
  // A hill of those who were hanged, and on its crest the trees that bore them.
  yard(0, 'The Gibbet Hill', b => {
    b.paint('loam', 0, 7, 12, .7, .7); b.add('gibbet_hill', 0, 0);
    for (const [a, r, y, s] of [[-1.05, 8.5, 2.3, 1.05], [-.3, 9.2, 2.7, 1.25], [.42, 9, 2.6, 1.1], [1.12, 8.4, 2.2, .95]]) b.add('gibbet', ...polar(a, r), a + PI + .2, s, y);
    b.add('candle_bank', 3.2, 4.3, PI + .5); b.lamp(3, 1.1, 4, 0, 1.5, { reach: 13, power: 1.1 }); b.add('skull_heap', -3.8, 4.6, 2.6); b.add('bone_heap', -5.4, 1.4, .8); b.add('body_wrapped', 4.9, 1.9, .4); b.add('body_wrapped', 5.7, 1.6, .5);
    b.add('great_links', -7.4, -5.6, 1.1, .8); b.loot('med', -2.6, 5); for (const [u, v] of [[-6, -9], [6.4, -4.4], [8, -9], [-10.4, -2.4], [2.6, -10]]) b.grave(u, v);
  });
  // Pits full to the brim with chain and with those who wore it; a cold light comes up out of them.
  yard(1, 'The Pit Yard', b => {
    b.paint('wet', 0, 8, 9, .6, .8); b.paint('silt', 0, 3, 14, .8, .7);
    for (const [u, v, a, s] of [[-7.6, 3.4, .3, 1], [6.8, 5.2, 2, 1.12], [-2.2, 11, 4, .94], [8.4, -5.6, 1, .8]]) { b.add('chain_pit', u, v, a, s); b.lamp(u, 1.2, v, [.35, .95, .85], 1, { reach: 8, power: .75 }); }
    b.add('hoist_bones', -11.6, 7.4, 2.4, .9); b.add('iron_rail', -3.6, 6.6, .5); b.add('iron_rail', 2.8, 7.4, -.4); b.add('iron_rail', 11, .6, 1.4); b.add('cage_fallen', -8, -4.2, .7); b.add('cage_fallen', 3.2, 12.6, 2.2);
    b.add('candles_many', -1.7, 2, 0); b.add('candles_few', -2.4, 1.6, 0); b.lamp(-1.8, .7, 2, 0, 1.1, { reach: 9 }); b.add('link_heap', -11, -2.4, 1.2, .9); b.loot('cells', 1.8, 9.6); for (const [u, v] of [[-4, -8], [3.4, -9.4], [12.4, 9], [2.8, 4.6], [-12, 12], [-5.4, 7.6]]) b.grave(u, v);
  });
  // Cages in rows overhead, their doors open or not.
  yard(2, 'The Hanging Row', b => {
    b.paint('ash', 0, 6, 11, .6, .8); b.paint('bone', 2, 5, 9, .6, .7);
    for (const [u, v, a, s, hooks] of [[4, 2.9, 0, 1, [-5.4, -2.7, 2.7, 5.4]], [-3.4, 10.6, .06, 1.04, [-5.4, 2.7, 5.4]]]) { b.add('cage_gantry', u, v, a, s); hooks.forEach((h, i) => b.add('cage_hung', u + h * s * cos(a), v - h * s * sin(a), b.rand(0, TAU), b.rand(.94, 1), 11 * s - (i % 3) * .1)); }
    b.add('cage_fallen', 9.6, -3.4, 2, 1.05); b.add('cage_fallen', -8.4, 4.4, .5); b.add('bone_heap', 6.8, 6.8, .3, .9); b.add('candles_many', 2.6, 1.4, 0); b.add('candle_bank', -6.2, 7.2, 2.4); b.lamp(-6, 1.1, 6.9, 0, 1.4, { reach: 12, power: 1 }); b.lamp(7, 1, 8.4, [.35, .95, .85], .8, { reach: 9, power: .6 });
    b.add('hook_rack', 11.6, 6.4, -1.4); b.loot('ammo', 8, 5.2); for (const [u, v] of [[-7, -7], [5.6, -8.4], [-11, 2], [1.4, 8], [10.6, 12]]) b.grave(u, v);
  });
  return P;
});
