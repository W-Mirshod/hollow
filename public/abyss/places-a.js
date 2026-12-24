// The Hollow: eight places of the country of The Hollow Heart that exist only once, known by their outline from a kilometre
// off: what one steers by (the other eight: places-b.js). Contract: docs/ABYSS.md; the shapes: scripts/abyss/build/places-a.mjs.
//
//   P.EYE    { x, y, z, r, yaw, reach }   the great eye's ball: its middle, its radius, where it looks and how far to either
//            side its lids let it turn. The ball that always stands there is a little small (scale .985): one drawn over it at
//            scale 1 (stream.js, move()) hides it and may turn.
//   P.LUNG   [{ part, x, z, yaw, s }]     the two lobes; drawn again at s 1 .. 1.05 they cover those that stand, and breathe
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, atan2, sqrt, abs, max } = Math, TAU = PI * 2, lerp = P.lerp, COLD = [.35, .95, .85];
  // The way something must be turned to look from one point to another.
  const look = (x, z, tx = 0, tz = 0) => atan2(tx - x, tz - z);

  // What build(b) works with: the block's tools, turned with the place (its front is +z), and a few of its own. put() keeps
  // clear of roads and of what stands already; add() places anywhere.
  function site(b, turn) {
    const C = cos(turn), N = sin(turn), at = (x, z) => [x * C + z * N, z * C - x * N], taken = [];
    const free = (x, z, r, verge = 1) => { const [u, v] = at(x, z); if (P.roadAt(b.x0 + u, b.z0 + v).d < r + verge) return false; for (const t of taken) if (hypot(t[0] - x, t[1] - z) < t[2] + r) return false; return true; };
    const keep = (x, z, r) => { taken.push([x, z, r]); };
    const lane = (x0, z0, x1, z1, r) => { const n = Math.ceil(hypot(x1 - x0, z1 - z0) / r) || 1; for (let i = 0; i <= n; i++) keep(lerp(x0, x1, i / n), lerp(z0, z1, i / n), r); };
    const reach = name => { const p = P.PARTS.get(name); return p ? p.keep : 1; };
    const add = (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => { b.add(name, ...at(x, z), yaw + turn, s, y, tx, tz); if (y < 1.5 && reach(name) * s < 6) keep(x, z, reach(name) * s); };
    const put = (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => { const r = max(.4, reach(name) * s); if (!free(x, z, r)) return false; b.add(name, ...at(x, z), yaw + turn, s, y, tx, tz); keep(x, z, r); return true; };
    // n things thrown between two rings round (x, z), from one bearing to another (0: the front)
    const strew = (names, n, r0, r1, { s = [.85, 1.15], turned = null, tilt = .06, sink = .05, from = 0, to = TAU, x: cx = 0, z: cz = 0 } = {}) => {
      for (let i = 0, done = 0; i < n * 4 && done < n; i++) { const a = b.rand(from, to), q = sqrt(b.rand(r0 * r0, r1 * r1)), x = cx + sin(a) * q, z = cz + cos(a) * q; if (put(typeof names === 'string' ? names : b.pick(names), x, z, turned === null ? b.rand(0, TAU) : turned === 'in' ? look(x, z, cx, cz) + b.rand(-.25, .25) : turned + b.rand(-.15, .15), b.rand(...s), -b.rand(0, sink), b.rand(-tilt, tilt), b.rand(-tilt, tilt))) done++; }
    };
    const lamp = (x, y, z, color = 0, size = 1, more) => b.lamp(at(x, z)[0], y, at(x, z)[1], color, size, more);
    // candles with their light: a few, many, a bank, one on a tall stand
    const HIGH = { candle: .4, candles_few: .45, candles_many: .65, candle_bank: 1.1, candle_drift: .6, candle_tall: 1.9, bone_lamp: 2.3, lantern: .4, brazier: 1.4 }, WIDE = { candle: 4, candles_few: 5, candles_many: 7, candle_bank: 9, candle_drift: 10, candle_tall: 8, bone_lamp: 9, lantern: 8, brazier: 16 };
    const burn = (name, x, z, yaw = 0, s = 1, y = 0, more) => { add(name, x, z, yaw, s, y); lamp(x, y + HIGH[name] * s + .25, z, 0, 1, { reach: WIDE[name] * sqrt(s), power: .8, ...more }); };
    const grave = (x, z) => { if (!free(x, z, 1.1, .5)) return false; b.grave(...at(x, z)); keep(x, z, .9); return true; };
    const graves = (n, r0, r1, { from = 0, to = TAU, x = 0, z = 0 } = {}) => { for (let i = 0, done = 0; i < n * 5 && done < n; i++) { const a = b.rand(from, to), q = sqrt(b.rand(r0 * r0, r1 * r1)); if (grave(x + sin(a) * q, z + cos(a) * q)) done++; } };
    return { ...b, at, free, keep, lane, add, put, strew, lamp, burn, grave, graves, loot: (kind, x, z) => b.loot(kind, ...at(x, z)), roof: (x, z, hx, hz, yaw = 0, top) => b.roof(...at(x, z), hx, hz, yaw + turn, top), paint: (ch, x, z, ...o) => b.paint(ch, ...at(x, z), ...o), strip: (ch, x0, z0, x1, z1, ...o) => b.strip(ch, ...at(x0, z0), ...at(x1, z1), ...o) };
  }
  // Declares a place; turn: which way its front looks.
  const place = ({ turn = 0, build, ...def }) => P.landmark({ ...def, build: b => build(site(b, turn)) });
  const FAR = 2400;

  /* ================================================================ the Seated Giant */
  // He looks toward the road and the Heart. In his open hand a fire burns; whoever climbed to it to ask for something is
  // still there, run over with wax, and behind them the others stand in line.
  P.part('giant_king', { size: [23.2, 38.3, 31.6], macro: true, far: FAR, solid: [{ x: 0, z: 5.6, hx: 8.6, hz: 9.4, h: 13 }, { x: -7.7, z: 20.8, r: 3.4, h: 3 }, { x: -8.2, z: 16, hx: 1.6, hz: 2.6, h: 5 }] });
  P.part('giant_throne', { size: [53, 43, 23], macro: true, far: FAR, solid: [{ x: 0, z: 1.4, hx: 13, hz: 9.8, h: 1.7 }, { x: 0, z: -4, hx: 12.6, hz: 4, h: 12 }, { x: 0, z: -8, hx: 13, hz: 1.8, h: 9 }] });
  P.part('giant_stair', { size: [4, 3.4, 5.8], far: 200, solid: { hx: 1.95, hz: 2.8, h: 2.4 } });
  place({
    id: 'giant', name: 'The Seated Giant', x: 180, z: 2300, r: 54, turn: -2.36,
    build(b) {
      b.paint('bone', 0, 2, 26, .8, .6); b.paint('wax', 1, 14, 9, .9, .7); b.paint('wax', -7.7, 24, 8, .8, .7); b.strip('flags', -7.7, 30, -4, 54, 3, 1, .5); b.paint('wet', 9, 24, 5, .6, .7);
      b.add('giant_throne', 0, 0); b.add('giant_king', 0, 0); b.add('giant_stair', -7.7, 29.4);
      b.lane(-7.7, 33, -4, 54, 2.2); b.keep(0, 0, 20);
      // the hand
      b.add('wax_figure_a', -7.5, 21, PI, 1.05, 2.75); b.add('candles_many', -6.5, 21.8, .4, 1, 2.8); b.add('candles_many', -8.8, 20.9, 2, 1.1, 2.75); b.add('candles_few', -7.6, 22.6, 1, 1, 2.9); b.add('candle_bank', -7.8, 19.6, 0, .8, 2.7);
      b.lamp(-7.7, 4.4, 21.6, 0, 2, { reach: 22, power: 2.6 });
      // the line of those who wait: thick with wax near the stair, hardly touched by it at the end
      [[-7.2, 34.4, 'a', 1.06], [-7.9, 36.6, 'b', 1.04], [-6.9, 38.7, 'c', 1], [-7.2, 41, 'a', .98], [-6, 43, 'b', 1], [-6.3, 45.4, 'c', .96], [-4.9, 47.6, 'b', .98]].forEach(([x, z, k, s], i, all) => { const [u, v] = i ? all[i - 1] : [-7.7, 30]; b.add('wax_figure_' + k, x, z, look(x, z, u, v) + b.rand(-.15, .15), s); if (i % 2 === 0) b.burn('candles_few', x + 1.3, z + .2, i); });
      b.add('lantern', -4, 50.4, .3); b.lamp(-4, .6, 50.4, 0, 1, { reach: 8 }); b.loot('ammo', -3.4, 51.4);       // (the last of them has gone and left a lantern)
      for (const [x, z] of [[-12.4, 33.5], [-3, 34.4], [-12, 43], [-1.2, 44]]) b.burn('bone_lamp', x, z, b.rand(0, 6), 1.1);
      // at his feet, and round the plinth
      b.burn('candle_drift', 5.5, 21.4, .3, 1.2, 0, { reach: 12, power: 1 }); b.burn('candle_bank', 11.4, 14.2, .5, 1); b.add('wax_mound_a', 1.6, 19.4, .2, .8);
      for (const [x, z, a] of [[14.6, 6.8, 1.5], [15.4, -.4, 1.7], [-15, 1.6, -1.5]]) b.put('skull_heap', x, z, a, 1.2);
      b.put('niche_shrine', 15.6, 3.2, PI / 2); b.lamp(16.8, 1.5, 3.2, 0, 1, { reach: 8 });
      b.strew(['rib_small', 'bone_heap', 'vertebra'], 9, 25, 46, { from: .5, to: 5.4 }); b.strew(['bones_loose', 'skull_heap'], 14, 20, 50); b.strew('stalagmite_a', 7, 30, 52, { from: .7, to: 5.6, s: [.7, 1.4] });
      // behind the throne it is cold; somebody has laid down there, with everything they owned
      b.lamp(-4, 3, -16, COLD, 1, { reach: 20, power: .8 }); b.add('body_wrapped', 3.2, -12.2, 1.4); b.burn('candle', 4.6, -12.4, 0, 1); b.loot('cells', 1.6, -12.6);
      b.graves(12, 24, 50);
    }
  });

  /* ================================================================ the Great Bell */
  // One walks in under the lip: it hums still, a ring of candles burns, and in the middle kneels the one who rang it. Round it
  // stand those who came to listen.
  const under = []; for (let d = 122; d <= 238; d += 11.6) { const a = d * PI / 180; under.push({ x: 12 * sin(a), z: -9.8 + 12 * (1 + cos(a)) * .913, yaw: a, hx: 1.35, hz: .9, h: 9 }); }
  P.part('great_bell', { size: [24.2, 26, 32], macro: true, far: FAR, solid: [{ x: 5.4, z: 14, r: 1.7, h: 6 }, ...under], roof: { x: 0, z: -1, hx: 8, hz: 8, h: 12 } });
  P.part('bell_shard', { size: [8.5, 5.2, 8], far: 260, solid: { hx: 3.4, hz: 3, h: 2.6 } });
  place({
    id: 'bell', name: 'The Great Bell', x: 2500, z: 300, r: 46, turn: -PI / 2,
    build(b) {
      b.paint('wax', 0, -1, 11, .95, .5); b.paint('ash', 2, 2, 20, .5, .8); b.strip('flags', 0, 8, -3, 46, 3, .9, .5); b.paint('wet', -13, 6, 5, .7, .6);
      b.add('great_bell', 0, 0); b.keep(0, 0, 13); b.lane(0, 12, -3, 46, 2.6);
      for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * TAU, x = sin(a) * 6.2, z = cos(a) * 6.2 - 1.8; if (i === 0 || i === 8) continue; b.add(i % 2 ? 'candle_bank' : 'candles_many', x, z, a + PI, i % 2 ? .8 : 1.2); b.lamp(x * .92, 1.2, z * .92, 0, 1, { reach: 13, power: .75, group: 'bell' }); }
      b.add('wax_figure_b', .3, -2.2, .2, 1); b.add('candle_drift', .4, -3.2, .4, .5); b.add('chain_long', 0, -9, 0, 1, 36);
      // the shard, and what the fall broke
      b.add('bell_shard', 17.5, 9.5, 1, 1, 0); b.burn('candles_many', 14.6, 12.6, 1); b.strew(['church_rubble', 'column_stump', 'bone_heap'], 7, 15, 30, { from: .6, to: 5.7 }); b.add('column_fallen', -14, -3, .5); b.strew('stalagmite_a', 6, 20, 42, { from: .6, to: 5.7 });
      // the listeners, their hoods toward it
      for (let i = 0; i < 9; i++) { const a = -1.25 + i * .33 + (i > 3 ? .5 : 0), q = 21 + (i % 3) * 2.6, x = sin(a) * q, z = cos(a) * q; if (b.put(i % 2 ? 'statue_hood_a' : 'statue_hood_b', x, z, look(x, z) + b.rand(-.1, .1), b.rand(.86, 1.05), -b.rand(0, .15), b.rand(0, .06), b.rand(-.05, .05)) && i % 2) b.burn('candles_few', x * .93, z * .93, i); }
      b.burn('bone_lamp', -5.6, 27, 1); b.burn('bone_lamp', 1.4, 34, 2); b.burn('bone_lamp', -7, 40, 3); b.add('wax_mound_a', -15, 14, .5); b.burn('candle_drift', -14.4, 18.6, .6);
      b.lamp(2, 3, -17, COLD, 1, { reach: 20, power: .8 }); b.loot('med', 3.2, -4.6); b.loot('ammo', 20.4, 6.4);
      b.strew(['bones_loose', 'skull_heap', 'wax_figure_c'], 14, 18, 44); b.graves(12, 18, 42);
    }
  });

  /* ================================================================ the Eye */
  // It watches the way from the Heart. Those who came to be seen by it left something, and most of them left themselves.
  P.part('eye_socket', { size: [54, 23.3, 40.6], macro: true, far: FAR, solid: [{ x: 0, z: -3, hx: 14, hz: 8.4, h: 13 }, { x: 0, z: 5, hx: 10, hz: 4.8, h: 6 }, { x: -13.6, z: 2, r: 2.6, h: 3 }, { x: 14, z: 1, r: 2.4, h: 3 }, { x: 1.4, z: -16, r: 2, h: 5 }, { x: 4.6, z: -21.6, r: 1.7, h: 2.4 }] });
  P.part('eye_ball', { size: [14, 14, 14], macro: true, far: FAR });
  const EYE = P.EYE = Object.freeze({ x: -1250, y: 6.3, z: 900, r: 7, yaw: atan2(1250, -900), reach: .5, part: 'eye_ball' });
  place({
    id: 'eye', name: 'The Eye', x: EYE.x, z: EYE.z, r: 54, turn: EYE.yaw,
    build(b) {
      b.paint('skin', 0, 0, 34, .5, .6); b.paint('wet', 0, 17, 9, 1, .5); b.paint('wet', -7, 13, 5, 1, .5); b.strip('flags', 0, 24, 0, 54, 3.4, 1, .5); b.paint('wax', 0, 12.5, 5, .7, .6);
      b.add('eye_socket', 0, 0, 0, 1, -.35); b.add('eye_ball', 0, 0, 0, .985, EYE.y - EYE.r * .985);
      b.keep(0, 0, 17); b.keep(0, 17, 4.4); b.lane(0, 22, 0, 54, 2.6);
      // offerings at the edge of its tears: banks of candles, the wrapped dead laid side by side, their skulls in heaps
      for (const [n, x, z, yaw, s] of [['candle_bank', -6.6, 14.6, -.4, 1], ['candle_bank', 7, 14.2, .5, 1.1], ['candle_drift', 10.8, 18, .8, 1], ['candle_drift', -11.4, 18.2, -.7, 1], ['candles_many', -4.6, 21.6, 1, 1], ['candles_many', 5, 21.4, 2, 1.1]]) b.burn(n, x, z, yaw, s, 0, { reach: 12, power: 1 });
      b.lamp(0, 2.4, 12.6, 0, 1, { reach: 22, power: 1.15 });
      for (let i = 0; i < 7; i++) b.add('body_wrapped', 8.4 + i * .82, 22.6 - i * .5, .5 + b.rand(-.08, .08), b.rand(.95, 1.05)); for (const [x, z] of [[-8.6, 23], [-10.4, 22], [-9.3, 24.6]]) b.add('skull_heap', x, z, b.rand(0, 6), .9);
      // the pilgrims, in two arcs, a way left open between them
      for (const [q, n] of [[24, 9], [29, 11]]) for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * 1.9, x = sin(a) * q, z = cos(a) * q * .95 + 3; if (abs(x) < 3.4 || b.chance(.14)) continue; b.put(b.pick(['ferry_soul_a', 'ferry_soul_a', 'ferry_soul_c', 'wax_figure_c', 'ferry_soul_b']), x, z, look(x, z) + b.rand(-.12, .12), b.rand(.96, 1.12), -.3); if (b.chance(.3)) b.burn('candle', x * .95, z * .95 + .4, 0, 1.2); }
      for (const f of [-1, 1]) { b.burn('bone_lamp', f * 4.8, 31, f, 1.1); b.burn('bone_lamp', f * 4.8, 42, f + 2, 1); }
      // round the hill: stone teeth, feelers in the wet, roots
      b.strew(['stalagmite_a', 'stalagmite_a', 'stalagmite_b'], 11, 24, 50, { from: 1.2, to: 5.1, s: [.7, 1.3] }); b.strew('cilia', 16, 19, 34, { from: .9, to: 5.4 }); b.strew(['root_knee', 'bone_heap', 'rib_small'], 8, 24, 48, { from: 1, to: 5.3 }); b.strew(['bones_loose', 'skull_heap'], 10, 20, 50);
      b.lamp(3, 3, -18, COLD, 1, { reach: 21, power: .9 });
      // one alone sits behind it, where it cannot see
      b.add('ferry_soul_b', -8, -21, PI + .3, 1.05); b.burn('lantern', -7, -21.8, 1); b.loot('cells', -9.2, -21.6); b.loot('med', 11.6, 24.4); b.graves(12, 22, 50);
    }
  });

  /* ================================================================ the Throat */
  // The walkway goes round its near lip; at the rail lie those whose turn it is. The wind that comes out of it is warm.
  P.part('throat_maw', { size: [57.2, 30.6, 57.3], macro: true, far: FAR, solid: [{ x: 0, z: -3.6, r: 25, h: 1.6 }, { x: 0, z: -12, hx: 20, hz: 14, h: 12 }] });
  P.THROAT = Object.freeze({ x: 1300, y: 10, z: 620, r: 21, yaw: -2.6, pitch: PI / 2 - .5 });      // its mouth: the middle, and which way it breathes
  place({
    id: 'throat', name: 'The Throat', x: 1300, z: 620, r: 58, turn: P.THROAT.yaw,
    build(b) {
      b.paint('skin', 0, -2, 40, .5, .4); b.paint('bone', 0, 26, 16, .8, .6); b.strip('flags', 0, 32, 0, 58, 3.2, 1, .5); b.paint('wet', -15, 23, 6, .9, .6); b.paint('wet', 22, 16, 5, .8, .6);
      b.add('throat_maw', 0, 0); b.keep(0, -3, 26.5); b.lane(0, 28, 0, 58, 2.6);
      // the walkway along the lip and its rail, broken in two places
      for (let i = -9; i <= 9; i++) { const a = i * .142, x = sin(a) * 31, z = cos(a) * 27.4 - 3.4, yaw = atan2(cos(a) * 31, -sin(a) * 27.4); b.add('bone_walk', x, z, yaw, 1, b.rand(-.03, .02), 0, b.rand(-.03, .03)); if (i !== -5 && i !== 2 && i !== 3) b.add('iron_rail', sin(a) * 29.7, cos(a) * 26.2 - 3.4, yaw - PI / 2 + b.rand(-.04, .04), 1.25, 0, b.rand(-.08, .16)); if (i % 3 === 0) b.burn(i % 2 ? 'candle_tall' : 'candles_many', sin(a) * 32.8, cos(a) * 29.2 - 3.4, i, 1, 0, { reach: 13, power: 1 }); }
      // the way in between two pillars, the ones who wait wrapped by the rail, a cage let down over the middle on a chain
      for (const f of [-1, 1]) { b.add('skull_pillar', f * 5.4, 34.6, f); b.add('candles_many', f * 5.4, 34.6, f, .9, 3.4); b.lamp(f * 5.4, 3.2, 35.6, 0, 1, { reach: 14, power: 1.1 }); b.burn('candle_bank', f * 7.4, 35.6, PI - f * .3, .9); b.burn('bone_lamp', f * 4.6, 46, f); }
      for (let i = 0; i < 4; i++) b.add('body_wrapped', 7.8 + i * .85, 23.2 - i * .28, .25 + b.rand(-.1, .1), 1, .34); b.add('ferry_soul_c', 12.2, 27.6, look(12.2, 27.6, 2, 0), 1);
      b.add('chain_long', 0, -3, 0, 1, 20); b.add('cage_hung', 0, -3, .5, 1.3, 20.4);
      b.strew(['skull_heap', 'bone_heap', 'femur_stack'], 14, 33, 56); b.strew(['rib_small', 'rib_great', 'fang_a'], 9, 38, 56, { from: .7, to: 5.6, s: [.5, .8] }); b.strew(['bones_loose', 'tooth_small'], 16, 30, 56); b.strew('molar_a', 3, 36, 52, { from: 1.2, to: 5 });
      b.lamp(-10, 4, -33, COLD, 1, { reach: 22, power: .9 }); b.lamp(20, 3, -28, COLD, 1, { reach: 18, power: .7 });
      b.loot('ammo', 14.4, 26.4); b.loot('med', -7.6, 37.4); b.graves(14, 34, 56);
    }
  });

  /* ================================================================ the Ferry */
  // Aground in a sea of bones that dried up under it. The lanterns burn, the ferryman leans on his pole, the passengers keep
  // their seats; on the shore sit those who came too late.
  const HEEL = .23, aboard = (x, y, z) => [x, y * cos(HEEL) - z * sin(HEEL) + .45, y * sin(HEEL) + z * cos(HEEL)];   // (as ferryLies in places-a.mjs)
  P.part('ferry_hull', { size: [54.3, 34.3, 13.2], macro: true, far: FAR, solid: [{ x: 0, z: .8, hx: 13.5, hz: 4.8, h: 5 }, { x: -16.6, z: 1, hx: 4, hz: 3, h: 7 }, { x: 16.6, z: 1, hx: 4, hz: 3, h: 7 }, { x: -19.2, z: 6.6, r: .3, h: 9 }] });
  for (const k of ['a', 'b', 'c']) P.part('ferry_soul_' + k, { size: [.9, 1.55, .96], far: 130, solid: { x: 0, z: .1, r: .42, h: 1.4 } });
  place({
    id: 'ferry', name: 'The Ferry', x: 900, z: 3100, r: 54, turn: -2.3,
    build(b) {
      b.paint('bone', 0, 0, 54, 1, .35); b.paint('silt', -30, 0, 12, .8, .6); b.strip('silt', -28, 1, -54, 4, 5, .9, .6); b.paint('wet', 4, 9, 5, .8, .5); b.strip('bone', 0, 0, 0, 1, 20, 1, .4);
      b.add('ferry_hull', 0, 0); b.lane(-22, 0, 22, 0, 6.5); b.lane(-3, 9, -9, 54, 2.6);
      [-.56, -.38, -.2, -.02, .16, .34, .52].forEach((t, i) => { const w = 4.4 * (1 - abs(t) ** 2.5) ** .72; [-.72, -.24, .26, .74].forEach((f, j) => { if ((i * 4 + j) % 7 === 3 || b.chance(.1)) return; const [x, y, z] = aboard(t * 23 - .25, 2.95, f * w); b.add('ferry_soul_' + 'abc'[(i + j * 2) % 3], x, z, PI / 2 + b.rand(-.16, .16), b.rand(.98, 1.12), y, 0, HEEL); }); });
      // under the lanterns
      b.lamp(20.4, 5, 5.6, 0, 1, { reach: 22, power: 2 }); for (const x of [11.6, 3.4, -4.8, -12.4]) b.lamp(x, 4.6, 6.4, 0, 1, { reach: 15, power: 1.1 }); b.lamp(-3, 3, -7, 0, 1, { reach: 12, power: .5 });
      // the sea: swells of bones that run past the hull and break at the bow, a rib here and there like the fin of something
      for (const [z, s] of [[13, 1], [21, 1.25], [31, 1.4], [42, 1.2], [-11, 1.1], [-20, 1.3], [-31, 1.4]]) for (let x = -46; x < 48; x += 3.4 * s) { const y = z + 2.6 * sin(x * .16 + z) + b.rand(-.5, .5); if (hypot(x, y) > 52 || b.chance(.34)) continue; b.put(b.chance(.75) ? 'bone_heap' : 'skull_heap', x + b.rand(-.6, .6), y, PI / 2 * 0 + b.rand(-.3, .3), s * b.rand(.9, 1.3), -b.rand(.05, .25)); }
      for (const [x, z, a, s] of [[31, 7, 2.6, 1], [34, -6, 3.4, .8], [-34, 14, .5, 1.1], [26, 34, 2, .9]]) b.put('rib_small', x, z, a, s, -.4, .15); b.put('rib_great', 38, 20, 2.4, .7, -1); b.put('rib_great', -30, -28, .6, .8, -1);
      // the landing: a plank or two, posts with lanterns, and the late ones, their fare in front of them
      for (let i = 0; i < 4; i++) b.add('bone_walk', -4 - i * .5, 12 + i * 3.9, -.13, 1, .02, 0, b.rand(-.03, .03)); for (const [x, z] of [[-1.6, 12.6], [-7.8, 20.4], [-3.4, 27.6]]) b.burn('bone_lamp', x, z, x, 1.05, 0, { reach: 12, power: 1 });
      for (const [k, x, z, u] of [['a', -.6, 18.2, 0], ['c', .9, 20.6, 0], ['a', 1.2, 23.4, 1], ['b', -10.6, 26, 2]]) { b.add('ferry_soul_' + k, x, z, look(x, z, -2, 2), 1.04, -.28); b.burn('candle', x - .7, z - .9, u, 1.1); }
      b.lamp(-6, 3, -16, COLD, 1, { reach: 20, power: .8 }); b.loot('ammo', -11.6, 25); b.loot('cells', 6, -9); b.loot('med', 27, 5); b.graves(14, 16, 50);
    }
  });

  /* ================================================================ the Loom */
  // The dead of every village are woven here, rank by rank. A fire behind the sheet shows them; the weaver has stopped.
  P.part('loom_frame', { size: [39.3, 38, 12.4], macro: true, far: FAR, solid: [-1, 1].flatMap(f => [{ x: f * 18.2, z: 5.6, r: 1.1, h: 12 }, { x: f * 18.8, z: -4.8, r: 1, h: 12 }, { x: f * 13.9, z: .4, r: 1, h: 26 }]) });
  P.part('loom_shuttle', { size: [6.1, .95, 1.2], far: 140, solid: { hx: 2.7, hz: .4, h: .9 } }); P.part('loom_ball', { size: [3.1, 2.7, 3], far: 170, solid: { r: 1.4, h: 2.3 } });
  place({
    id: 'loom', name: 'The Loom', x: 1768, z: 1700, r: 46, turn: -PI / 2 - .12,
    build(b) {
      b.paint('silt', 0, 0, 40, .75, .5); b.paint('wax', 0, -5, 8, .8, .6); b.strip('flags', 0, 14, 0, 46, 3, .7, .5); b.paint('wet', 12, -14, 6, .7, .6);
      b.add('loom_frame', 0, 0); for (const f of [-1, 1]) b.keep(f * 17.4, 0, 5); b.lane(0, 5, 0, 46, 2.6); b.lane(-9, 1, 9, 1, 2.4); b.lane(0, -6, 0, -30, 2.6);
      // the fire behind the sheet
      for (const [n, x, z, s] of [['candle_bank', -7, -6.4, 1.2], ['candle_bank', 6.4, -6.8, 1.3], ['candle_drift', -3.4, -8.6, 1], ['candle_drift', 9.6, -8.4, 1], ['candles_many', -10.6, -6, 1.2]]) b.add(n, x, z, b.rand(-.2, .2), s); b.lamp(-7, 2, -6, 0, 1, { reach: 22, power: 1.8 }); b.lamp(6.4, 2, -6.4, 0, 1, { reach: 22, power: 1.8 });
      // thread and shuttles; the weaver on a vertebra before the middle, looking up at the last thing done
      b.add('loom_ball', -7.4, 9.4, .4, 1.15); b.add('loom_ball', -10.6, 11.6, 2, .8); b.add('loom_ball', 21, 9, 1, 1); b.add('loom_shuttle', -4.6, 12.6, .5); b.add('loom_shuttle', 9.4, 11, -.7, 1.1); b.add('loom_shuttle', 10.4, 12.8, .3, .9); b.add('loom_shuttle', 15.6, 6.6, .2, 1.2, .4, 0, 1.1); b.add('loom_shuttle', 12, -13, 1.6, 1.2); b.add('silk_floor', -7, 7.6, .4, 1.2); b.add('silk_floor', 6.6, 6.4, 2, 1.1);
      b.add('vertebra', 4.4, 12.4, PI, .62); b.add('ferry_soul_b', 4.4, 12.5, PI + .1, 1.3, .98); b.burn('candle_tall', 6.4, 12.8, 0, 1.1); b.burn('candles_few', 2.9, 11.5, 1);
      // those who are to be woven next, stood in rows, wound already
      for (let i = 0; i < 13; i++) { const f = i % 2 ? 1 : -1, x = f * (22 + (i % 3) * 1.6 + b.rand(-.4, .4)), z = 13 - Math.floor(i / 2) * 2.7; b.put('cocoon_stood', x, z, look(x, z, 0, 14) + b.rand(-.2, .2), b.rand(.94, 1.1), -b.rand(0, .1), b.rand(-.06, .06), b.rand(-.06, .06)); }
      b.burn('candle_drift', -16.4, 13.4, .5, .9); b.burn('candle_bank', 17.6, 14.6, -.4, 1); b.burn('bone_lamp', -4.6, 24, 1); b.burn('bone_lamp', 4.8, 33, 2);
      for (const [x, z, a] of [[-24, -9, .7], [25, -11, -.5], [-14, -21, .2], [15, -24, -.3]]) b.put('silk_sheet', x, z, a, b.rand(.9, 1.3)); b.strew(['cocoon_stood', 'stalagmite_a', 'rib_small'], 11, 24, 44, { from: .5, to: 5.8 }); b.strew(['silk_floor', 'bones_loose', 'bone_heap'], 14, 16, 44);
      b.lamp(-20, 3, -20, COLD, 1, { reach: 20, power: .8 }); b.loot('med', 3.4, 13.6); b.loot('cells', -8.8, -11); b.graves(12, 18, 43);
    }
  });

  /* ================================================================ the Fallen Chandelier */
  // It has broken the canyon's outer wall and lies in the breach, seen from all the country west of it. Where it came down there
  // was a floor, and on the floor they danced. They have not stopped; they have only turned to stone.
  const crushed = [-.67, -.22, .22, .67].map(a => ({ x: sin(a) * 12.2, z: cos(a) * 10.6 + .8, r: .6, h: 4 }));
  P.part('chandelier', { size: [27.4, 17, 22.8], macro: true, far: FAR, solid: [{ x: 0, z: .6, r: 2.4, h: 5 }, { x: 0, z: 3.4, hx: 4.4, hz: 1.6, h: 1.4 }, ...crushed] });
  place({
    id: 'chandelier', name: 'The Fallen Chandelier', x: -1556, z: -134, r: 48, turn: -1.4,
    build(b) {
      b.paint('flags', 0, 24, 15, 1, .3); b.paint('ash', 0, 3, 17, .8, .6); b.paint('wax', 0, 8, 9, .9, .6); b.paint('wax', -11, -2, 6, .8, .7); b.paint('wax', 12, -3, 6, .8, .7); b.strip('flags', 0, 36, 3, 48, 3, .9, .5);
      b.add('chandelier', 0, 0); b.keep(0, 0, 13.4); b.lane(0, 14, 0, 48, 1.6);
      // the light of the candles that still burn, falling on the ground under them
      for (const [x, z, y] of [[-12, .5, 5], [12, .5, 5], [-9.6, -8, 7], [9.6, -8, 7], [0, -9, 7]]) b.lamp(x, y * .7, z, 0, 1, { reach: 17, power: 1.4 }); b.lamp(0, 3, 9, 0, 1, { reach: 22, power: 1.7 });
      b.add('wax_mound_a', -12.4, -1, .4, .55); b.add('wax_mound_a', 12.6, .4, 2, .6); b.add('candle_drift', -5.4, 8.6, .4, 1.1); b.add('candle_drift', 5.8, 9.2, 2.6, 1); b.add('candles_many', 1.6, 8, 0, 1.2); b.burn('candle_bank', -13.6, 11, -.7, 1); b.burn('candle_bank', 14.4, 10, .8, 1);
      // the dancers, in pairs, turning round one pair in the middle
      const pair = (x, z, a, s = 1) => { for (const f of [-1, 1]) { const px = x + sin(a) * .62 * f, pz = z + cos(a) * .62 * f; b.add(f > 0 ? 'statue_hood_a' : 'statue_hood_b', px, pz, look(px, pz, x, z) + f * .12, s * .74, 0, .04, f * .05); } };
      pair(3.2, 24.4, .6, 1.08); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .45; if (i === 6) continue; pair(3 + sin(a) * 8.4, 24.6 + cos(a) * 7.6, a * 1.7 + 1); } b.burn('candles_few', 1.4, 23.4, 1, 1);
      for (const [x, z, a] of [[-13.6, 21, PI / 2], [-13.4, 27, PI / 2 + .2], [16.6, 24, -PI / 2]]) b.add('pew', x, z, a); b.add('ferry_soul_a', -13.5, 26.4, PI / 2, 1); for (const [x, z] of [[-11.6, 33], [14.8, 33.4], [-6, 38], [7.6, 39.6]]) b.burn('candle_tall', x, z, x, 1.25);
      b.strew(['church_rubble', 'column_stump', 'bell_fallen'], 6, 17, 30, { from: 2, to: 4.6, s: [.8, 1.1] }); b.add('column_fallen', -19, 14, .4, 1.1); b.add('column_fallen', 20, 15.6, 2.2, 1.1); b.strew(['pipe_fallen', 'pipes_a'], 5, 26, 44, { from: 1.8, to: 4.6, s: [.7, 1] }); b.strew(['bones_loose', 'skull_heap', 'candle'], 16, 15, 46); b.add('chain_long', -1, -16, 0, 1, 26);
      b.lamp(-3, 3, -22, COLD, 1, { reach: 20, power: .8 }); b.loot('ammo', -12.6, 28.4); b.loot('med', 5.4, 11.6); b.loot('cells', -3, -14); b.graves(12, 17, 46);
    }
  });

  /* ================================================================ the Lung */
  // It still draws breath. One walks through under the fork of the windpipe, between two walls that rise and fall.
  P.part('lung_lobe_a', { size: [14.3, 24.8, 19], macro: true, far: FAR, solid: [{ x: -.6, z: -2.6, r: 7.2, h: 21 }, { x: -1.6, z: 4, r: 6, h: 15 }] });
  P.part('lung_lobe_b', { size: [14.3, 25.4, 19.1], macro: true, far: FAR, solid: [{ x: -.6, z: -2.4, r: 7.3, h: 21 }, { x: -.6, z: 3, r: 7, h: 17 }] });
  P.part('lung_windpipe', { size: [17.4, 31.6, 6.4], macro: true, far: FAR });
  const LUNG = { x: -2400, z: 1500, turn: 2.13, off: 13.4 };
  P.LUNG = Object.freeze([['lung_lobe_a', -LUNG.off, 0], ['lung_lobe_b', LUNG.off, PI]].map(([part, x, yaw]) => Object.freeze({ part, x: LUNG.x + x * cos(LUNG.turn), z: LUNG.z - x * sin(LUNG.turn), yaw: yaw + LUNG.turn, s: 1 })));
  place({
    id: 'lung', name: 'The Lung', x: LUNG.x, z: LUNG.z, r: 48, turn: LUNG.turn,
    build(b) {
      b.paint('skin', 0, 0, 36, .5, .5); b.paint('wet', -8, 12, 6, .9, .6); b.paint('wet', 9, -12, 7, .9, .6); b.strip('flags', 0, 14, 2, 48, 3, .8, .5); b.strip('bone', 0, 12, 0, -14, 2.4, .7, .6);
      b.add('lung_lobe_a', -LUNG.off, 0); b.add('lung_lobe_b', LUNG.off, 0, PI); b.add('lung_windpipe', 0, 0); for (const f of [-1, 1]) b.keep(f * LUNG.off, 0, 10.4); b.lane(0, -46, 2, 48, 2.6);
      b.lamp(0, 5, 1, COLD, 1, { reach: 17, power: 1.5 }); b.lamp(-1, 3, -15, COLD, 1, { reach: 18, power: .9 });
      // candles before each lobe; one leans there and listens
      for (const f of [-1, 1]) { b.burn('candle_bank', f * 11.4, 11.8, -f * .15, 1.1, 0, { reach: 16, power: 1.5 }); b.burn('candle_drift', f * 15.6, 12.6, f * .3, .9); b.burn('candles_many', f * 8, 12.6, f, 1); b.burn('bone_lamp', f * 4.6, 19, f, 1.05); b.burn('bone_lamp', f * 4.8 + 1, 32, f, 1); }
      b.add('statue_hood_a', -6.1, 9.4, look(-6.1, 9.4, -13, 2), .8, 0, .14); b.burn('candle', -5.2, 10.2); b.loot('med', -4.8, 8.8);
      for (const [n, x, z, a, s] of [['egg_cluster', 5.4, -11.4, 1, 1], ['egg_cluster', -5.8, -13.6, 2, .9], ['cord', -9, 17, .5, 1.2], ['cord', 12.4, 18.6, 2.7, 1.3], ['cord', 5, -20, 1.3, 1.2], ['cord', -23, 9, 1.8, 1.4], ['cord', 24, -8, 1.2, 1.3]]) b.add(n, x, z, a, s);
      b.strew(['egg', 'egg', 'egg_cluster'], 12, 20, 42, { from: 1.2, to: 5.4 }); b.strew(['root_knee', 'stalagmite_a', 'rib_small'], 13, 24, 46, { from: .6, to: 5.7 }); b.strew('cilia', 14, 17, 34, { from: .7, to: 5.6 }); b.strew(['bones_loose', 'skull_heap', 'clot'], 14, 16, 46); b.put('rib_great', -31, -14, .8, .9, -1); b.put('rib_great', 32, -10, 2.6, .85, -1);
      for (const [x, z] of [[4, 22], [-4.4, 25.4]]) b.put('ferry_soul_a', x, z, look(x, z), 1.05, -.28);
      b.loot('ammo', 6.6, -13); b.loot('cells', -22, 12); b.graves(12, 17, 45);
    }
  });

  return P;
});
