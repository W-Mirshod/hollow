// The Hollow: eight of the far landmarks of The Hollow Heart, each known by its outline from a kilometre off, each a warm
// light one walks toward through the cold. Contract: docs/ABYSS.md; the shapes: scripts/abyss/build/places-b.mjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, atan2 } = Math, TAU = PI * 2;
  const FAR = 2400;                                  // metres at which a tower of ours has gone into the fog

  P.part('upside_church', { size: [25.1, 56.6, 56.2], far: FAR, macro: true, shadow: true });
  P.part('upside_vault', { size: [82.9, 82.5, 77.7], solid: [[-26, -27], [27, -25], [-27, 27], [25, 28]].map(([x, z]) => ({ x, z, r: 4.6, h: 59 })), far: FAR, macro: true });

  P.part('adorer_a', { size: [.8, 1.2, 1.1], solid: { r: .4, h: 1.2 }, far: 130 }); P.part('adorer_b', { size: [.8, .6, 1.8], solid: { r: .45, h: .6 }, far: 110 }); P.part('adorer_c', { size: [.9, 1.6, 1], solid: { r: .4, h: 1.5 }, far: 130 });
  P.part('upside_spire', { size: [5.1, 12.6, 5], solid: { r: 1.5, h: 12 }, far: 260 });

  P.part('wax_hand', { size: [26.5, 32.9, 26.5], solid: { r: 3.4, h: 26 }, far: FAR, macro: true });
  for (const k of ['a', 'b', 'c']) P.part('wax_reach_' + k, { size: [.9, 1.8, .9], solid: { r: .3, h: 1.4 }, far: 130 });

  for (const k of ['a', 'b', 'c', 'd']) P.part('sitter_' + k, { size: [.65, 1.25, 1.05], far: 170 });
  for (const k of ['a', 'c']) P.part('watcher_' + k, { size: [4.7, 9.2, 7.8], far: FAR, macro: true });
  // (its tiers are solid in short straight pieces, lower in front; the open side is +z)
  const TIERS = [[14.6, .5], [16.8, 1.4], [19.2, 2.4], [21.8, 3.7], [25, 5.4], [29, 7.8], [34, 11.4]], OPEN = 70 * PI / 180, STEPS = [];
  for (let i = 0; i < 18; i++) { const a = OPEN + .05 + (i + .5) / 18 * (TAU - 2 * OPEN - .1); for (const [r0, r1, h] of [[14.7, 21.8, 2], [21.8, 42, 9]]) STEPS.push({ x: sin(a) * (r0 + r1) / 2, z: cos(a) * (r0 + r1) / 2, yaw: a, hx: r1 * .115, hz: (r1 - r0) / 2, h }); }
  P.part('audience_steps', { size: [85.5, 14.5, 58.4], solid: [...STEPS, { r: .7, h: 4 }], far: FAR, macro: true, keep: 1 });

  P.part('skull_giant', { size: [9.2, 14.3, 11.2], far: FAR, macro: true });
  P.part('hourglass_frame', { size: [24.3, 32.6, 26.2], solid: [{ r: 8.4, z: -.6, h: 31 }, { hx: 5.5, hz: 3, z: 8.4, h: 2 }, ...[.5, 1.5, 2.5, 3.5, 4.5].map(k => ({ x: sin(k / 5 * TAU) * 9.6, z: cos(k / 5 * TAU) * 9.6, r: 2.7, h: 31 }))], far: FAR, macro: true });

  // (the jaw's line, as the builder draws it: 0 at the chin, 1 at the joint; its front is sunk, only the teeth stop one there)
  const jawAt = t => [29 * Math.sqrt(t) * (1 - .07 * t), 31 - 59 * t], JAWS = [];
  for (const f of [-1, 1]) { for (const [t, r, h] of [[.034, 1.8, 9], [.098, 1.8, 8], [.17, 1.9, 11], [.21, 2.4, 3], [.247, 2.4, 9], [.29, 2.6, 5], [.33, 2.7, 10], [.38, 2.9, 6], [.43, 3.2, 12], [.48, 3.2, 7], [.53, 3.3, 13], [.58, 3.3, 8], [.63, 3.3, 12], [.69, 3.4, 16], [.75, 3.4, 32], [.81, 3.4, 26], [.87, 3.4, 22], [.93, 3.4, 28], [.985, 3.4, 31]]) { const [x, z] = jawAt(t); JAWS.push({ x: f * x, z, r, h }); } }
  P.part('mouth_jaw', { size: [61.9, 34.4, 62.6], solid: JAWS, far: FAR, macro: true, keep: 1 });
  P.part('mouth_tongue', { size: [54, 22, 59.1], solid: [...[-1, 1].flatMap(f => [{ x: f * 7.4, z: 4, hx: 3.7, hz: 9, h: 1.7 }, { x: f * 8.2, z: -10, hx: 4.6, hz: 8, h: 3.2 }, { x: f * 8.4, z: -26, hx: 4.6, hz: 10.5, h: 12 }, { x: f * 18.5, z: -30, hx: 7, hz: 4, h: 5 }]), { z: -38.6, hx: 9, hz: 2.2, h: 14 }], roof: { z: -31, hx: 5, hz: 5.6, h: 9.6 }, far: FAR, macro: true, keep: 1 });

  P.part('spine_a', { size: [14.8, 13.5, 10.1], solid: { hx: 3, hz: 3, h: 12 }, far: FAR, macro: true, keep: 1 }); P.part('spine_b', { size: [22.8, 24.5, 10], solid: { hx: 3, hz: 3, h: 12 }, far: FAR, macro: true, keep: 1 });
  P.part('spine_lantern', { size: [1.5, 10.1, 1.5], hangs: true, far: FAR, macro: true });
  P.part('tree_hands', { size: [31.8, 31.5, 31.8], solid: [{ r: 3.4, h: 9 }], far: FAR, macro: true });
  P.part('tram_fallen', { size: [4.6, 14.4, 6.8], solid: { z: .9, hx: 1.5, hz: 1.8, h: 13 }, far: FAR, macro: true }); P.part('tram_stone', { size: [10.3, 20.3, 10.4], solid: { r: 4.2, h: 14 }, far: FAR, macro: true });
  P.part('luggage_a', { size: [1.8, 1.4, 1.5], solid: { r: .8, h: 1 }, far: 110 }); P.part('luggage_b', { size: [2, .7, 2], solid: { r: .5, h: .5 }, far: 100 });

  // What the building of a place needs beside the block's tools.
  const look = (x, z, tx = 0, tz = 0) => atan2(tx - x, tz - z);          // the way to be turned to look from there to there
  function site(b) {
    const taken = [], keep = (x, z, r) => { taken.push([x, z, r]); };
    const free = (x, z, r) => P.roadAt(b.x0 + x, b.z0 + z).d > r + 1 && taken.every(t => hypot(t[0] - x, t[1] - z) > t[2] + r);
    const put = (name, x, z, yaw = b.rand(0, TAU), s = 1, y = 0, tx = 0, tz = 0) => { const r = P.PARTS.get(name) ? P.PARTS.get(name).keep * s : 1; if (!free(x, z, r)) return false; b.add(name, x, z, yaw, s, y, tx, tz); keep(x, z, r); return true; };
    // n things thrown between two rings round (x, z); turn: 'in' to look at the middle
    const strew = (names, n, r0, r1, { x: cx = 0, z: cz = 0, from = 0, to = TAU, s = [.85, 1.2], turn, sink = .06, tilt = .05 } = {}) => {
      for (let i = 0, done = 0; i < n * 4 && done < n; i++) { const a = b.rand(from, to), q = Math.sqrt(b.rand(r0 * r0, r1 * r1)), x = cx + sin(a) * q, z = cz + cos(a) * q; if (put(b.pick([].concat(names)), x, z, turn === 'in' ? look(x, z, cx, cz) + b.rand(-.2, .2) : b.rand(0, TAU), b.rand(...s), -b.rand(0, sink), b.rand(-tilt, tilt), b.rand(-tilt, tilt))) done++; }
    };
    const graves = (n, r0, r1, { x = 0, z = 0 } = {}) => { for (let i = 0, done = 0; i < n * 5 && done < n; i++) { const a = b.rand(0, TAU), q = Math.sqrt(b.rand(r0 * r0, r1 * r1)), gx = x + sin(a) * q, gz = z + cos(a) * q; if (free(gx, gz, 1.2)) { b.grave(gx, gz); keep(gx, gz, 1); done++; } } };
    // A thing that burns, and its light.
    const burn = (name, x, z, reach = 7, { s = 1, y = 0, up = .7, power = 1, yaw = b.rand(0, TAU) } = {}) => { b.add(name, x, z, yaw, s, y); b.lamp(x, y + up * s, z, 0, 1, { reach, power }); keep(x, z, .8 * s); };
    return { ...b, taken, keep, free, put, strew, graves, burn };
  }
  const place = def => P.landmark({ ...def, build: b => def.build(site(b)) });

  /* ================================================================ the Upside-down Cathedral */
  // They built on the ground of another place, and here it hangs. Its spire points at the only spot worth kneeling at.
  place({
    id: 'upside_church', name: 'The Upside-down Cathedral', x: -3390, z: 3130, r: 62,
    build(b) {
      b.paint('flags', 0, 0, 24, .8, .5); b.paint('silt', 0, 0, 60, .5, .5); b.strip('flags', 0, 16, 4, 60, 3.4, .8, .5); b.paint('wax', 0, 0, 7.5, .9, .5);
      b.add('upside_vault', 0, 0, 0, 1.3); b.add('upside_church', 0, 0, 0, 1.3); for (const [x, z] of [[-26, -27], [27, -25], [-27, 27], [25, 28]]) b.keep(x * 1.3, z * 1.3, 8);
      b.lamp(0, 4.6, 0, 0, 2, { reach: 22, power: 1.5 });
      b.add('candle_drift', .4, -.3, .7); b.add('candle_drift', -1.4, 1.5, 2.6, .9); b.add('candle_bank', 1.6, 2, 2.4); b.lamp(0, .8, .5, 0, 1, { reach: 12, power: 1 });
      // the ring: bowed, prostrate, or with arms thrown up; a gap to walk in by, and one who has turned away
      const n = 14; for (let i = 0; i < n; i++) { const a = i / n * TAU + .22, q = 9 + b.rand(-.5, .6), x = sin(a) * q, z = cos(a) * q; if (i === n - 1) continue; const away = i === 5; b.put(away ? 'adorer_a' : ['adorer_a', 'adorer_b', 'adorer_c', 'adorer_a', 'adorer_b'][i * 3 % 5], x, z, look(x, z) + (away ? PI : b.rand(-.1, .1)), b.rand(1.35, 1.65), -.05, 0, b.rand(-.03, .03)); if (i % 2) b.burn('candles_few', x * .8 + .3, z * .8, 5, { power: .7, up: .4 }); }
      for (let i = 0; i < 17; i++) { const a = i / 17 * TAU + .1, q = 15.5 + b.rand(-1, 1.4), x = sin(a) * q, z = cos(a) * q; if (cos(a) < .93) b.put(b.pick(['adorer_a', 'adorer_a', 'adorer_b', 'wax_figure_a', 'wax_figure_b']), x, z, look(x, z) + b.rand(-.2, .2), b.rand(1, 1.25)); }
      // the fallen spire, what came down with it, and a light somebody keeps at its foot
      b.add('upside_spire', 25, 6, 1, 1.15, 0, .1, .16); b.keep(25, 6, 4); b.add('church_rubble', 29.5, 8.5, 1.1, 1.1); b.add('column_fallen', 22, 12.5, .5); b.add('bell_fallen', -24, 5, .8, 1.2, -.3, .2); b.keep(-24, 5, 2.4);
      b.burn('candles_many', 22.4, 5, 9, { up: .5 }); b.burn('candles_few', -21.6, 6.6, 6, { up: .4 });
      for (const [x, z] of [[-3.6, 24], [5.4, 27], [-1.4, 40], [7.4, 44], [-2.5, 56]]) b.burn('bone_lamp', x, z, 11, { up: 2.2 });
      for (const [x, z, a] of [[-29, -24, 2.4], [26, -27, -2.4], [-27, 28, .8]]) { b.add('candle_bank', x, z, a + PI, 1.2); b.lamp(x + sin(a + PI) * 1.4, 1.5, z + cos(a + PI) * 1.4, 0, 1, { reach: 12, power: 1 }); }
      b.strew(['pew', 'pew', 'church_rubble', 'column_stump'], 14, 20, 46, { tilt: .12 }); b.strew(['bones_loose', 'skull_heap'], 8, 18, 50); b.graves(14, 18, 56);
    }
  });

  /* ================================================================ the Hand of Wax */
  // Whoever it was went under with all his fathoms, and burns to be seen. The lake has taken others since, of our size.
  place({
    id: 'wax_hand', name: 'The Hand of Wax', x: -2090, z: 5640, r: 50,
    build(b) {
      b.paint('silt', 0, 0, 50, .35, .5); b.paint('wax', 0, 0, 34, 1, .3); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + b.rand(-.2, .2), q = b.rand(27, 36); b.paint('wax', sin(a) * q, cos(a) * q, b.rand(7, 12), .95, .4); }
      b.add('wax_hand', 0, 0, .25); b.keep(0, 0, 12.5);
      b.lamp(0, 14, 5, 0, 3, { reach: 22, power: .8 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .5; b.lamp(sin(a) * 11, 6, cos(a) * 11, 0, 1, { reach: 17, power: .42 }); }
      // the others: thick near the great one, thinning out, all leaning toward it; two of them close together at the edge
      for (let i = 0; i < 44; i++) { const a = i * 2.39996 + .3, q = 14 + Math.sqrt(i / 44) * 19 + b.rand(-1, 1), x = sin(a) * q, z = cos(a) * q; if (Math.abs(x + z * .18) < 3 && z > 0) continue; const s = b.rand(.7, 1.15) * (b.chance(.16) ? 2 : 1), yaw = look(x, z) + b.rand(-.7, .7), n = 'wax_reach_' + b.pick(['a', 'a', 'b', 'c']); if (b.put(n, x, z, yaw, s, -.04, b.rand(.02, .16), b.rand(-.08, .08)) && i % 4 === 0) b.lamp(x, 1.6 * s, z, 0, 1, { reach: 6 * Math.min(1.5, s), power: .8 }); }
      b.add('wax_reach_c', 24.6, 21.4, 2.2, .95, 0, .1); b.add('wax_reach_c', 25.4, 20.8, -.95, .9, 0, .12); b.burn('candles_few', 24.2, 20.2, 5, { up: .4 }); b.keep(25, 21, 1.6);
      for (const [x, z, s] of [[-30, 8, 1], [27, -17, 1.15], [-14, -31, .9], [10, 33, .7]]) { b.put('wax_mound_b', x, z, b.rand(0, TAU), s); b.lamp(x, 5.2 * s, z, 0, 1, { reach: 14, power: 1 }); }
      b.strew(['wax_mound_a', 'wax_pillar', 'wax_pillar'], 7, 24, 42); b.strew(['wax_figure_a', 'wax_figure_b', 'wax_figure_c'], 9, 15, 38, { turn: 'in' }); b.strew(['candle_drift', 'candles_many', 'candle_bank'], 14, 15, 44, { tilt: 0 });
      b.strew('bones_loose', 5, 36, 49); b.graves(12, 16, 48);
    }
  });

  /* ================================================================ the Audience */
  // They took their seats long before anybody can remember. One candle burns on the stage; nobody has come out yet.
  place({
    id: 'audience', name: 'The Audience', x: 240, z: 5185, r: 46,
    build(b) {
      const T = -PI / 2 + .12, at = (a, q) => [sin(a + T) * q, cos(a + T) * q], span = TAU - 2 * OPEN;      // open to the Processional in the west
      b.paint('silt', 0, 0, 46, .6, .3); b.paint('flags', 0, 0, 14.4, .95, .15); b.strip('flags', ...at(0, 10), ...at(0, 46), 5, .8, .5); b.paint('bone', 0, 0, 44, .3, .3);
      b.add('audience_steps', 0, 0, T); b.keep(0, 0, 9);
      b.lamp(0, 5, 0, 0, 2, { reach: 22, power: 1.5 }); for (let i = 0; i < 6; i++) { const [x, z] = at(OPEN + (i + .5) / 6 * span, 12); b.lamp(x, 6, z, 0, 1, { reach: 20, power: .32 }); }
      // Row by row, larger and larger. Some have gone; one seat in the front row was never taken, and is kept for somebody.
      const own = 11, size = [1.15, 1.18, 1.3, 1.6, 2.1, 2.9];
      size.forEach((s, i) => { const q = TIERS[i][0] + .62 * s + .15, n = Math.floor(span * q / (s * .98)); for (let k = 0; k < n; k++) { const a = OPEN + (k + .5) / n * span, end = Math.min(a - OPEN, OPEN + span - a), wedge = ((a - OPEN) / span * 5) % 1; if (end < .1 + i * .03 || (wedge < .5 / (n / 5) || wedge > 1 - .5 / (n / 5)) || b.chance(i ? .17 : .1)) continue; const [x, z] = at(a, q); if (i === 0 && k === own) { b.add('lantern', x, z, 0, 1, TIERS[0][1]); b.lamp(x, 1, z, 0, 1, { reach: 5, power: .8 }); continue; } b.add('sitter_' + b.pick(['a', 'a', 'b', 'c', 'c', 'd']), x, z, look(x, z) + b.rand(-.14, .14), s * b.rand(.92, 1.08), TIERS[i][1] - .03, b.rand(-.03, .06), b.rand(-.05, .05)); } });
      const n = 11; for (let k = 0; k < n; k++) { const a = OPEN + .2 + (k + .5) / n * (span - .4), [x, z] = at(a, 38 + b.rand(-.4, .4)); if (k === 8) continue; b.add('watcher_' + (k * 5 % 3 ? 'a' : 'c'), x, z, look(x, z) + b.rand(-.12, .12), b.rand(.95, 1.2), 11.2, b.rand(0, .1), b.rand(-.05, .05)); }
      // the ninth of the giants fell: his head and one arm lie on the ground behind the wall
      const [fx, fz] = at(OPEN + .2 + 8.5 / n * (span - .4), 50); b.add('watcher_a', fx, fz, look(0, 0, fx, fz) + .4, 1.05, -.8, 1.35, .3);
      // the way in: lamps, those who came too late
      for (const [a, q] of [[-.34, 24], [.3, 30], [-.24, 38], [.22, 45]]) b.burn('bone_lamp', ...at(a, q), 11, { up: 2.2 });
      for (const [a, q, n2] of [[.36, 20, 'statue_hood_a'], [-.42, 32, 'wax_figure_b'], [.12, 36, 'wax_figure_a']]) { const [x, z] = at(a, q); b.put(n2, x, z, look(x, z), 1.05); }
      b.strew(['bones_loose', 'column_stump', 'church_rubble'], 9, 26, 44, { from: T - .95, to: T + .95, tilt: .1 }); b.graves(7, 10, 13.6); b.graves(8, 16, 44, {});
    }
  });

  /* ================================================================ the Hourglass */
  // One head pours what it knew into the other. The lower one has been full for a long time: it runs out at the eyes.
  place({
    id: 'hourglass', name: 'The Hourglass', x: 2300, z: 5000, r: 46,
    build(b) {
      const T = -PI / 2 - .2, at = (a, q) => [sin(a + T) * q, cos(a + T) * q];
      b.paint('silt', 0, 0, 46, .55, .5); b.paint('bone', 0, 0, 30, 1, .7); b.strip('bone', ...at(0, 10), ...at(.08, 46), 4, .9, .6);
      b.add('hourglass_frame', 0, 0, T); b.add('skull_giant', 0, 0, T, 1, 16.3); b.add('skull_giant', 0, 0, T, 1, 15, 0, PI); b.keep(0, 0, 13.4);
      for (const [a, q, y, p] of [[0, 9.6, 9, .8], [.5, 12, 3, .5], [-.5, 12, 3, .5]]) { const [x, z] = at(a, q); b.lamp(x, y, z, 0, 2, { reach: 22, power: p }); }
      // candles at the feet of the bones, and those who wait below for their share, with cupped hands
      for (let k = 0; k < 5; k++) { const [x, z] = at((k + .5) / 5 * TAU, 13.8); b.add(k % 2 ? 'candle_bank' : 'candles_many', x, z, look(x, z) + PI, 1.15); b.lamp(x, 1.4, z, 0, 1, { reach: 10, power: .9 }); b.keep(x, z, 1.8); }
      for (const [a, q, n] of [[-.62, 13.2, 'adorer_a'], [-.3, 14.6, 'adorer_c'], [.27, 14.2, 'adorer_a'], [.56, 15.6, 'adorer_b'], [-.1, 17.8, 'adorer_a'], [-.75, 17, 'adorer_c'], [.8, 18.4, 'adorer_a']]) { const [x, z] = at(a, q); b.put(n, x, z, look(x, z, ...at(0, 8)) + b.rand(-.15, .15), b.rand(1.05, 1.3)); }
      // the hours: twelve posts of bone round the place, a lamp on every third, one of them down
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU + .26, [x, z] = at(a, 30); if (k === 7) { b.add('skull_pillar', x, z, a, 1.1, .5, 1.45); b.keep(x, z, 2.6); continue; } if (b.put('skull_pillar', x, z, a + T + PI, b.rand(1.05, 1.25), -b.rand(0, .2), b.rand(-.05, .05), b.rand(-.05, .05)) && k % 3 === 0) { const [u, v] = at(a, 28.4); b.burn('candles_many', u, v, 9, { up: .5 }); } }
      for (const [a, q] of [[-.16, 22], [.2, 33], [-.06, 43]]) b.burn('bone_lamp', ...at(a, q), 11, { up: 2.2 });
      b.strew(['bone_heap', 'skull_heap', 'femur_stack', 'bones_loose'], 20, 18, 45); b.strew('rib_small', 5, 32, 45); b.graves(14, 17, 44);
    }
  });

  /* ================================================================ the Mouth */
  // It stopped open. Whoever went in between the teeth to ask it something left a light, and nobody has put one out.
  place({
    id: 'mouth', name: 'The Mouth', x: -800, z: 3600, r: 48,
    build(b) {
      const T = 2.55, at = (x, z) => [x * cos(T) + z * sin(T), z * cos(T) - x * sin(T)], add = (n, x, z, yaw = 0, ...o) => { const [u, v] = at(x, z); b.add(n, u, v, yaw + T, ...o); }, lamp = (x, y, z, ...o) => { const [u, v] = at(x, z); b.lamp(u, y, v, ...o); };
      b.paint('silt', 0, 0, 46, .3, .4); b.paint('bone', 0, 0, 44, .45, .5); b.strip('wet', ...at(0, 26), ...at(0, -22), 3.6, .72, .6); b.strip('bone', ...at(0, 24), ...at(0, 47), 4, .85, .5); b.strip('wax', ...at(0, -24), ...at(0, -36), 4, .8, .6);
      b.add('mouth_jaw', 0, 0, T); b.add('mouth_tongue', 0, 0, T);
      for (const [t] of [[.1], [.2], [.3], [.4], [.5], [.6], [.7], [.8], [.9], [1]]) for (const f of [-1, 1]) { const [x, z] = jawAt(t); b.keep(...at(f * x, z), 4.6); } for (let z = 40; z > -40; z -= 6) b.keep(...at(0, z), z < 12 ? 11 : 4);
      // the gullet: its shrine, and the light one saw from outside
      lamp(0, 5, -32, 0, 2, { reach: 20, power: 1.6 }); lamp(0, 4, -24, 0, 2, { reach: 22, power: 1.1 }); add('niche_shrine', 0, -35.2, 0, 1.25); add('candle_bank', -2.4, -34.4, .35); add('candle_bank', 2.5, -34.2, -.3); add('candle_drift', 0, -31.6, .1, .8); add('adorer_a', -1.3, -29.6, PI + .2, 1.1); add('wax_figure_b', 2.9, -30.6, -2, 1);
      // along the way in: lights set down in the wet, on both halves of the tongue, and at the feet of the front teeth
      for (const [x, z, n] of [[-3.1, 13, 'candles_few'], [3.2, 7, 'candles_many'], [-3.3, -1, 'candles_many'], [3.4, -8, 'candles_few'], [-3.5, -16, 'candles_many']]) { add(n, x, z, b.rand(0, TAU)); lamp(x * .9, .7, z, 0, 1, { reach: 8, power: .9 }); }
      for (const f of [-1, 1]) { add('candle_bank', f * 5.2, 34.2, f * -.2, 1.1); lamp(f * 5, 1.6, 35.6, 0, 1, { reach: 14, power: 1.1 }); add('bone_lamp', f * 4.6, 44, f); lamp(f * 4.6, 2.2, 44, 0, 1, { reach: 11, power: 1 }); }
      for (const [t, f] of [[.247, 1], [.33, -1], [.425, 1], [.53, -1], [.53, 1], [.622, -1]]) { const [x, z] = jawAt(t); lamp(f * (x - 3.4), 8, z, 0, 1, { reach: 14, power: .6 }); }
      // a tooth that came out: it lies beside the chin, hollowed, somebody's chapel for one
      const [tx, tz] = at(24, 33); b.add('molar_a', tx, tz, T + 2, 1.35, -.3, 1.25, .2); b.keep(tx, tz, 4); { const [u, v] = at(20.6, 31.6); b.burn('candles_few', u, v, 7, { up: .4 }); b.add('body_wrapped', ...at(20.2, 33.4), T + .4); }
      for (const [x, z, n, s] of [[-17, 4, 'tooth_small', 2.2], [16.5, 14, 'tooth_small', 1.8], [-20, -14, 'bone_heap', 1.2], [19, -12, 'skull_heap', 1.1], [-13, 21, 'bones_loose', 1.3]]) b.put(n, ...at(x, z), b.rand(0, TAU), s);
      b.strew(['tooth_small', 'bones_loose', 'bone_heap', 'stalagmite_a', 'cilia'], 16, 36, 47); b.graves(6, 14, 27); b.graves(8, 38, 47);
    }
  });

  /* ================================================================ the Spine */
  // The back of the great body, or of another: it comes out of the ground, goes over one's head and in again. Its tail is east.
  place({
    id: 'spine', name: 'The Spine', x: 3300, z: 2600, r: 86,
    build(b) {
      const T = .3, c = cos(T), n = sin(T), at = t => { const x = (t - .5) * 158, z = 11 * sin(t * TAU + .4); return [x * c + z * n, -4.5 + 44 * Math.pow(sin(PI * Math.min(1, Math.max(0, t))), .82), z * c - x * n]; };
      const size = t => (.82 + .42 * sin(PI * t) ** .7) * (t > .62 ? 1 - (t - .62) * 1.15 : 1);
      b.paint('silt', 0, 0, 84, .4, .4); b.paint('bone', 0, 0, 40, .6, .8);
      let k = 0; for (let t = .012; t < .99; k++) {
        const s = size(t), e = .004, [x, y, z] = at(t), p = at(t + e), q = at(t - e), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], flat = hypot(dx, dz), yaw = atan2(dx, dz), up = -atan2(dy, flat), step = 6.55 * s * 2 * e / hypot(flat, dy);
        // (a bone turns about its body's middle, 3.1 m over its foot)
        const h = 3.1 * s, X = x - sin(up) * sin(yaw) * h, Y = y - cos(up) * h, Z = z - sin(up) * cos(yaw) * h, gone = k === 18;
        if (!gone) { b.add(t > .2 && t < .66 && k % 3 !== 1 ? 'spine_b' : 'spine_a', X, Z, yaw + b.rand(-.04, .04), s * b.rand(.97, 1.03), Y, up + b.rand(-.03, .03), b.rand(-.07, .07)); if (Y < 4) b.keep(X, Z, 5 * s); }
        // between one bone and the next hangs a lantern
        const m = at(t + step / 2); if (m[1] > 13 && (k % 2 || gone)) { const l = b.rand(.8, 1.35) * (m[1] > 26 ? 1.25 : .85), hy = m[1] - 2.8 * s; b.add('spine_lantern', m[0], m[2], b.rand(0, TAU), l, hy); const ly = hy - 9.6 * l; if (ly < 15) b.lamp(m[0], Math.max(2, ly), m[2], 0, 2, { reach: 22, power: 1.2 }); }
        t += step;
      }
      // the bone that fell out of it: somebody's roof, with a light in its hollow
      const [fx, , fz] = at(.74); b.add('spine_a', fx + 4, fz + 9, 1.9, 1, -.6, .12, 1.25); b.keep(fx + 4, fz + 9, 5.5); b.burn('candles_many', fx - .5, fz + 14.4, 10, { up: .5 }); b.add('body_wrapped', fx + 1.6, fz + 15, 1.9); b.put('bone_lamp', fx - 3, fz + 13, 0);
      // where it breaks the ground
      for (const t of [.03, .97]) { const [x, , z] = at(t); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, q = b.rand(6, 11); b.put(b.pick(['bone_heap', 'stalagmite_a', 'bones_loose', 'skull_heap']), x + sin(a) * q, z + cos(a) * q); } }
      // the way under it, north to south, and those who were on it
      b.strip('bone', -3, -60, 4, 60, 4, .95, .5); for (let i = -4; i <= 4; i++) { const z = i * 13, x = z * .058 + (i % 2 ? 5 : -5); b.burn('bone_lamp', x, z, 12, { up: 2.2, power: 1.1 }); }
      for (let z = -56; z < 56; z += 5) b.keep(z * .058, z, 3); for (let i = 0; i < 9; i++) { const z = 34 - i * 3.1, x = z * .058 + (i % 2 ? 2.7 : -2.6) + b.rand(-.3, .3); b.add(b.pick(['wax_figure_a', 'wax_figure_b', 'wax_figure_c']), x, z, PI + b.rand(-.15, .15), b.rand(.98, 1.1)); }
      b.burn('candle_bank', 8.6, 2, 13, { up: 1.2, yaw: -PI / 2, s: 1.2 }); b.burn('candle_bank', -8.2, -4, 13, { up: 1.2, yaw: PI / 2, s: 1.2 }); b.put('niche_shrine', 11.5, 1.4, -PI / 2, 1.3); b.put('niche_shrine', -11, -4.4, PI / 2, 1.3);
      b.strew(['vertebra', 'rib_small', 'bone_heap', 'bones_loose', 'skull_heap', 'rib_small'], 34, 16, 80); b.strew(['candle_drift', 'candles_many'], 7, 12, 40, { tilt: 0 }); b.graves(20, 10, 78);
    }
  });

  /* ================================================================ the Tree of Hands */
  // One gives it a candle and it holds it up. It has never been known to give one back.
  place({
    id: 'tree_hands', name: 'The Tree of Hands', x: -900, z: 7300, r: 44,
    build(b) {
      b.paint('loam', 0, 0, 44, .9, .5); b.paint('wax', 0, 0, 8.5, .75, .6); b.strip('bone', 0, 8, 6, 44, 2.6, .7, .5);
      b.add('tree_hands', 0, 0, .4); b.keep(0, 0, 6.4);
      b.lamp(0, 13, 4, 0, 3, { reach: 22, power: .7 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .7; b.lamp(sin(a) * 9, 9, cos(a) * 9, 0, 1, { reach: 18, power: .3 }); }
      // the candles brought and not yet taken, round its foot; hands that came up on their own from its roots
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2, q = b.rand(7.6, 9.4), x = sin(a) * q, z = cos(a) * q; b.add(['candles_many', 'candle_drift', 'candles_few', 'candles_many'][i % 4], x, z, b.rand(0, TAU)); if (i % 2) b.lamp(x, .7, z, 0, 1, { reach: 8, power: .9 }); b.keep(x, z, 1); }
      for (let i = 0; i < 15; i++) { const a = i * 2.39996, q = 12 + i * 1.5, x = sin(a) * q, z = cos(a) * q; if (b.put('wax_reach_' + b.pick(['a', 'b', 'b', 'c']), x, z, look(x, z) + b.rand(-.4, .4), b.rand(.8, 1.3), -.1, b.rand(-.1, .15), b.rand(-.1, .1)) && i % 3 === 0) b.lamp(x, 1.7, z, 0, 1, { reach: 7, power: .8 }); }
      for (const [x, z, n, s] of [[2.6, 12.4, 'adorer_c', 1.15], [-3.2, 13.6, 'adorer_a', 1.1], [-9.6, 9.4, 'adorer_a', 1.2], [11, 8.2, 'adorer_b', 1.15], [5.4, 19, 'wax_figure_a', 1.05], [3, 24, 'wax_figure_c', 1.05]]) b.put(n, x, z, look(x, z) + b.rand(-.15, .15), s);
      for (const [x, z] of [[-.6, 20], [6.6, 27], [2.4, 36]]) b.burn('bone_lamp', x, z, 11, { up: 2.2 });
      b.strew('root_knee', 9, 9, 30, { s: [.7, 1.3] }); b.strew(['root_knee', 'root_arch'], 5, 30, 43, { s: [.6, 1] }); b.strew(['skull_heap', 'bones_loose', 'candles_few'], 12, 10, 42); b.graves(13, 11, 43);
    }
  });

  /* ================================================================ the Tram */
  // The last one of the evening went through the street, the hill and the roof of this place, and its lights are still on.
  // Those who would ride back stand in a line with their cases.
  place({
    id: 'tram', name: 'The Tram', x: 2985, z: 6600, r: 40,
    build(b) {
      const T = PI / 2 - .35, at = (x, z) => [x * cos(T) + z * sin(T), z * cos(T) - x * sin(T)], put = (n, x, z, yaw = b.rand(0, TAU), ...o) => { const [u, v] = at(x, z); return b.put(n, u, v, yaw + T, ...o); };
      b.paint('silt', 0, 0, 40, .5, .5); b.paint('ash', ...at(0, 1), 9, .8, .6); b.strip('flags', ...at(5, 0), ...at(24, 3), 3.6, .7, .5);
      b.add('tram_fallen', 0, 0, T, 1.25); b.add('tram_stone', ...at(-.3, -5.7), T + .5, 1.22); b.keep(...at(0, 1), 3.2); b.keep(...at(-.3, -5.7), 6);
      for (const [x, y, z, p] of [[4.5, 5, 0, 1.2], [-4.5, 5, 0, 1], [3.4, 11, -1, 1], [0, 1, 4.6, .8]]) { const [u, v] = at(x, z); b.lamp(u, y, v, 0, 2, { reach: y > 3 ? 21 : 12, power: p }); }
      // the line, from the open door outward, and what they carry
      for (let i = 0; i < 8; i++) { const x = 6.4 + i * 1.9, z = 1.2 + sin(i * .6) * 1.1; put(['wax_figure_a', 'wax_figure_c', 'wax_figure_b'][i % 3], x, z, -PI / 2 + b.rand(-.2, .2), b.rand(.98, 1.08)); if (i % 3 !== 1) put(i % 2 ? 'luggage_a' : 'luggage_b', x + .3, z + 1.7, b.rand(0, TAU), .85); }
      { const [u, v] = at(23.4, 2); b.burn('bone_lamp', u, v, 11, { up: 2.2 }); } put('pew', 14, -2.6, 0, 1); { const [u, v] = at(15.6, -2.4); b.burn('lantern', u, v, 7, { up: .4 }); }
      // what was thrown out of it
      const [cx, cz] = at(0, 3); b.strew(['luggage_a', 'luggage_b', 'luggage_b'], 13, 4.5, 17, { x: cx, z: cz, tilt: .16 }); b.strew(['church_rubble', 'column_stump'], 5, 7, 20, { tilt: .14 });
      const [ex, ez] = at(-17, 13); b.put('luggage_a', ex, ez, 1, 1); b.burn('candles_few', ex + 1.4, ez + .3, 6, { up: .4 }); b.add('body_wrapped', ex - .4, ez + 1.7, 1.4);
      b.strew(['stalagmite_a', 'stalagmite_b', 'stalagmite_a'], 11, 17, 39, { s: [.6, 1.2] }); b.strew(['candles_many', 'candles_few'], 5, 8, 26, { tilt: 0 }); b.strew(['bones_loose', 'skull_heap'], 6, 14, 38); b.graves(12, 8, 39);
    }
  });

  return P;
});
