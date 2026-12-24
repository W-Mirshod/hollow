// The Hollow: the Blood Marsh, where the Drowned Belfry stands: standing blood to the ankle, black and smooth as glass, as far
// as the light of the last lantern. What makes it is what is left out of it: long flat mirrors with one light a long way off.
// First the rows of parts, then the land: its shores and walks belong to the world and run on from block to block; in each
// block lies one composition of eleven (PLANS), dealt so that no neighbours are alike, turned and mirrored.
// Contract, look and budgets: docs/ABYSS.md. Shapes: scripts/abyss/build/marsh.mjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, fbm, BLOCK } = P, clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v, PI = Math.PI, HALF = PI / 2, TAU = PI * 2, { sin, cos, abs, floor, hypot, min, atan2 } = Math;

  /* ---------------------------------------------------------------- parts: everybody's */
  P.part('cilia', { size: [1.2, 1.6, 1.2], far: 95, shadow: false, keep: .4 });
  P.part('clot', { size: [2, .5, 1.8], far: 110, shadow: false, keep: .9 });
  P.part('bone_walk', { size: [1.8, .35, 4], far: 170, shadow: false, keep: 1.2 });            // runs along z; its ribs lie .16 m up
  P.part('body_wrapped', { size: [.5, .35, 1.9], far: 110, shadow: false, keep: .55 });
  /* ---------------------------------------------------------------- parts: the marsh's own */
  P.part('cilia_bed', { size: [4, 1.7, 3.4], far: 150, shadow: false, keep: 1.4 });
  P.part('clot_isle', { size: [9, .75, 7.5], far: 200, shadow: false, keep: 3.8 });            // .1 m high inside, a rim round it
  P.part('hummock', { size: [2.6, 1, 2.4], solid: { r: .85, h: .7 }, far: 150, shadow: false, keep: 1.2 });
  P.part('body_float', { size: [1.7, .26, 2.4], far: 110, shadow: false, keep: 1 });
  // a valve of a great vein, its leaves half open (1.3 m between them: a way through) or shut
  P.part('valve_ajar', { size: [4, 3.95, 2.1], solid: [{ x: -1.22, hx: .54, hz: .5, h: 3.4 }, { x: 1.22, hx: .54, hz: .5, h: 3.4 }], far: 240 });
  P.part('valve_shut', { size: [4, 3.95, 2.1], solid: { hx: 1.72, hz: .5, h: 3.4 }, far: 240 });
  P.part('vein_mangrove', { size: [7, 8.6, 6.6], far: 260, keep: 2.6,
    solid: [{ r: 1.2, h: 5 }, { x: -2.2, z: .7, r: .42, h: 1.4 }, { x: 1.4, z: -1.1, r: .25, h: 1.4 }, { x: -.6, z: -1.9, r: .28, h: 1.4 }, { x: -.8, z: 2.4, r: .25, h: 1.4 }, { x: -1.7, z: -1.3, r: .28, h: 1.4 }, { x: .65, z: 2.65, r: .25, h: 1.4 }] });
  P.part('vessel_column', { size: [6, 8.95, 2.45], solid: { r: .85, h: 5.6 }, far: 260, keep: 1.3 });                     // its foot at the origin; an arm leans out over +x, 8 m up
  P.part('ferry_post', { size: [1.9, 4.35, 1], solid: { x: -.72, r: .25, h: 3.8 }, far: 190 });
  P.part('bone_boat', { size: [1.55, 1.15, 4.75], solid: { hx: .62, hz: 1.95, h: .8 }, far: 170 });
  P.part('foam_rim', { size: [3.2, .08, 1.2], far: 65, shadow: false, keep: .5 });
  P.part('drowned_wall', { size: [9, 7.5, 2.2], solid: [{ x: -3.2, hx: 1.3, hz: .55, h: 7 }, { x: .5, hx: 2.4, hz: .5, h: 1.3 }, { x: 2.6, hx: 1.6, hz: .5, h: 4.4 }], far: 260 });
  P.part('lantern_rib', { size: [1.1, 2.65, .5], solid: { x: -.36, r: .14, h: 2.2 }, far: 160 });       // a lantern hangs at (.42, 1.52, 0)

  /* ---------------------------------------------------------------- the land at large, in world metres */
  // A lantern on its rib, lit: what one walks toward.
  function light(b, x, z, yaw, s = 1, more) { if (!b.put('lantern_rib', x, z, yaw, s, 0, 0, 0)) return false; const lx = x + cos(yaw) * .42 * s, lz = z - sin(yaw) * .42 * s; b.add('lantern', lx, lz, yaw + 1, s * .95, 1.52 * s); b.lamp(lx, 1.76 * s, lz, 0, 1, { reach: 11, power: 1, ...more }); return true; }
  const inside = (x, z) => x >= 0 && z >= 0 && x < BLOCK && z < BLOCK;

  // Shores: where slow noise rises the ground comes up out of the blood, pale cracked clay with a rim of dark skin.
  function shores(b) {
    const S = 12, i0 = floor(b.x0 / S), j0 = floor(b.z0 / S), out = [];
    for (let i = i0; i * S < b.x0 + BLOCK; i++) for (let j = j0; j * S < b.z0 + BLOCK; j++) {
      const h = hash(i, j, 3101, b.seed), x = (i + .5 + (h - .5) * .7) * S, z = (j + .5 + (h * 13 % 1 - .5) * .7) * S, n = fbm(x / 88, z / 88, 3103, b.seed); if (n < .55 || !inside(x - b.x0, z - b.z0)) continue;
      out.push([x - b.x0, z - b.z0, 5 + min(1, (n - .55) * 7) * 6 + h * 3, h]);
    }
    for (const [x, z, r] of out) { b.paint('skin', x, z, r * 1.35, .75, .5); b.paint('wet', x, z, r * 1.15, .5, .55, true); }
    for (const [x, z, r, h] of out) if (h < .84) { b.paint('skin', x, z, r, .12, .4, true); b.paint('silt', x, z, r * .95, .6 + h * .4, .5); b.paint('wet', x, z, r * .8, .2 + h * .25, .6, true); }
    return out;
  }
  // The walks: laid from post to post some 28 m apart, one line at every second border between blocks, so
  // that a block's middle stays free. At the turns stands a rib, and where somebody still comes, a lantern hangs on it.
  const RUN = 28, node = (axis, k, i, seed) => (k * 2 + .1 + (hash(k, axis, 3111, seed) - .5) * .12) * BLOCK + (hash(i, k * 2 + axis, 3113, seed) - .5) * 17;
  function walks(b, lit) {
    let lights = 0;
    for (const axis of [0, 1]) {
      const t0 = axis ? b.x0 : b.z0, u0 = axis ? b.z0 : b.x0;
      for (let k = floor(u0 / BLOCK / 2) - 1; k <= floor(u0 / BLOCK / 2) + 1; k++) {
        if (hash(k, axis, 3115, b.seed) < .22 || abs((k * 2 + .1) * BLOCK - u0 - BLOCK / 2) > BLOCK) continue;
        for (let i = floor(t0 / RUN) - 1; i * RUN < t0 + BLOCK; i++) {
          const a = node(axis, k, i, b.seed), e = node(axis, k, i + 1, b.seed), len = hypot(e - a, RUN), n = Math.ceil(len / 3.95), way = fbm(i * RUN / 90, k * 7 + axis, 3117, b.seed);
          for (let q = 0; q < n; q++) {
            const f = (q + .5) / n, t = (i + f) * RUN - t0, u = a + (e - a) * f - u0, x = axis ? t : u, z = axis ? u : t, h = hash(i * 16 + q, k * 2 + axis, 3119, b.seed); if (!inside(x, z) || way < .3 || h > .7 + way * .5) continue;
            const yaw = (axis ? atan2(RUN, e - a) : atan2(e - a, RUN)) + (h < .35 ? PI : 0), bad = h < .1 || way < .37; if (!b.free(x, z, 1, .6)) continue;
            b.add('bone_walk', x, z, yaw, 1, bad ? -.1 : h * .03 - .02, bad ? (h - .05) * .9 : 0, bad ? .14 : (h * 7 % 1 - .5) * .04); b.reserve(x, z, 1.35);
          }
          const x = axis ? i * RUN - t0 : a - u0, z = axis ? a - u0 : i * RUN - t0, h = hash(i, k * 2 + axis, 3121, b.seed); if (way < .3 || !inside(x, z)) continue;
          const off = (h * 9 % 1 < .5 ? -1 : 1) * 1.7, px = x + (axis ? 0 : off), pz = z + (axis ? off : 0), yaw = atan2(-(z - pz), x - px);
          if (lit && h < .52 && inside(px, pz) && lights < 3) { if (light(b, px, pz, yaw)) lights++; } else if (h < .9 && inside(px, pz)) b.put('lantern_rib', px, pz, yaw, .8 + h * .3, -.1, 0, (h - .5) * .3);
        }
      }
    }
  }

  /* ---------------------------------------------------------------- a place of its own in the block */
  // u to the side, v to the front, metres round (ox, oz), turned and mirrored.
  function frame(b, ox, oz, turn, flip) {
    const C = cos(turn), N = sin(turn), m = flip ? -1 : 1, X = (u, v) => ox + u * m * C + v * N, Z = (u, v) => oz - u * m * N + v * C, Y = a => turn + m * (a || 0);
    const via = f => (name, u, v, yaw, s = 1, y = 0, tx = 0, tz = 0) => { const x = X(u, v), z = Z(u, v); return inside(x, z) && f(name, x, z, Y(yaw), s, y, tx, tz * m) !== false; }, put = via(b.put), add = via(b.add);
    const F = {
      b, m, X, Z, Y, put, add,
      free: (u, v, r) => inside(X(u, v), Z(u, v)) && b.free(X(u, v), Z(u, v), r),
      keep: (u, v, r) => b.reserve(X(u, v), Z(u, v), r),
      paint: (ch, u, v, r, a, s, set) => b.paint(ch, X(u, v), Z(u, v), r, a, s, set),
      // open blood: nothing but the mirror
      water: (u, v, r) => { F.paint('wet', u, v, r, 1, .25); F.paint('silt', u, v, r, 0, .3); },
      shore: (u, v, r, silt = .7) => { F.paint('skin', u, v, r * 1.3, .8, .5); F.paint('wet', u, v, r * 1.05, .3, .5, true); if (silt) { F.paint('skin', u, v, r, .12, .4, true); F.paint('silt', u, v, r * .95, silt, .5); } },
      lamp: (u, y, v, o, c = 0) => { const x = X(u, v), z = Z(u, v); if (inside(x, z)) b.lamp(x, y, z, c, 1, o); },
      light: (u, v, yaw = 0, s = 1, o) => inside(X(u, v), Z(u, v)) && light(b, X(u, v), Z(u, v), Y(yaw), s, o),
      grave: (u, v) => { const x = X(u, v), z = Z(u, v); if (x > 2 && z > 2 && x < 126 && z < 126) b.grave(x, z); },
      // a walk from post to post, [u, v] each; its pieces are kept clear of
      walk(P) { for (let i = 1; i < P.length; i++) { const [a, c] = P[i - 1], [d, e] = P[i], l = hypot(d - a, e - c), n = Math.ceil(l / 3.95), yaw = atan2(d - a, e - c); for (let q = 0; q < n; q++) { const f = (q + .5) / n, u = a + (d - a) * f, v = c + (e - c) * f, h = b.rnd(); if (F.free(u, v, .7)) F.add('bone_walk', u, v, yaw + (h < .5 ? PI : 0), 1, h * .03 - .02, 0, (h * 7 % 1 - .5) * .04); } } for (let i = 1; i < P.length; i++) { const [a, c] = P[i - 1], [d, e] = P[i], n = Math.ceil(hypot(d - a, e - c) / 3.95); for (let q = 0; q < n; q++) { const f = (q + .5) / n; F.keep(a + (d - a) * f, c + (e - c) * f, 1.3); } } }
    };
    return F;
  }
  // A bed of villi: thick in the middle, single stems at its edge.
  function bed(F, u, v, r, n, lean = 0) { const { b } = F, a0 = b.rnd() * TAU; for (let i = 0; i < n; i++) { const q = i * 2.39996 + a0, d = r * Math.sqrt((i + .3) / n); F.put(d > r * .72 ? 'cilia' : 'cilia_bed', u + sin(q) * d, v + cos(q) * d, lean + b.rand(-.5, .5), b.rand(.8, 1.25) * (1.15 - .3 * d / r), -.04); } }
  // An island of clot with candles on it: 0 dark, 1 a few, 2 a shrine.
  function isle(F, u, v, s = 1, lit = 1, yaw = 0) {
    const { b } = F; if (!F.free(u, v, 3 * s)) return false; F.add('clot_isle', u, v, yaw, s, -.02); F.keep(u, v, 4.3 * s); F.shore(u, v, 5 * s, 0);
    if (lit) { for (let k = 0; k < lit * 3; k++) { const a = k * 2.4 + yaw, r = (k ? 1.1 + k * .32 : 0) * s; F.add(k % 3 ? 'candles_few' : 'candles_many', u + sin(a) * r, v + cos(a) * r, a, b.rand(.85, 1.15), .07); } F.lamp(u, .8, v, { reach: 7 + lit * 2, power: .9 }); }
    return true;
  }
  const froth = (F, u, v, r, n) => { const { b } = F; for (let i = 0; i < n; i++) { const a = b.rnd() * TAU; F.put('foam_rim', u + sin(a) * r, v + cos(a) * r, a, b.rand(.7, 1.3)); } };
  const drifting = (F, n, r0, r1) => { const { b } = F; for (let i = 0; i < n; i++) { const a = b.rnd() * TAU, r = b.rand(r0, r1); F.put(b.chance(.75) ? 'body_float' : 'body_wrapped', sin(a) * r, cos(a) * r, b.rnd() * TAU, 1, b.chance(.5) ? 0 : -.04); } };

  /* ---------------------------------------------------------------- the compositions */
  const PLANS = {
    // A walk out over open blood, a lantern at every turn, each with its double under it, and at the end the ferryman's post.
    crossing(F) {
      const { b } = F, P = [[b.rand(-6, 6), 46], [-5, 28], [4, 8], [-3, -12], [1, -27]]; F.water(0, 0, 50); F.walk(P);
      for (let i = 1; i < 4; i++) F.light(P[i][0] + (i % 2 ? -1.7 : 1.7), P[i][1], i % 2 ? 0 : PI, 1.05); F.put('ferry_post', 3, -28.5, -.3, 1.05); F.light(-1.2, -29.5, .4, 1.1, { reach: 14 });
      if (F.put('bone_boat', 4.8, -31.5, 1.25, 1, -.12, 0, .05)) F.add('body_wrapped', 4.8, -31.5, 1.25, .95, .02); F.keep(0, 0, 24); F.keep(0, -14, 18); drifting(F, 3, 26, 40); froth(F, 2, -29, 5, 3);
      return { fill: .35 };
    },
    // The island of candles: a hill of light on black glass, robed dead kneeling round it in their wax, bodies drifting to it.
    candles(F) {
      const { b } = F; F.water(0, 0, 46); F.add('clot_isle', 0, 0, .3, 1.25, -.03); F.add('clot_isle', 6.6, 4.4, 2, .9, -.05); F.add('clot_isle', -6.8, -3.2, 4, .8, -.05); F.shore(0, 0, 8, 0); F.paint('wax', 0, 0, 6.5, .7, .5);
      F.add('wax_mound_a', 0, -.4, .4, 1, .02); F.add('wax_pillar', -.6, -1.2, 1, .8, 1.1); for (let k = 0; k < 16; k++) { const a = k * 2.4, r = 2.9 + (k % 5) * .85; F.add(['candles_many', 'candle_tall', 'candles_few', 'candle_bank'][k % 7 === 3 ? 3 : k % 3], sin(a) * r, cos(a) * r, a + (k % 7 === 3 ? 0 : k), b.rand(.85, 1.2), .06); }
      for (let k = 0; k < 4; k++) F.add('candle_drift', sin(k * 1.57 + .6) * 4.4, cos(k * 1.57 + .6) * 3.8, k * 1.57 + .6, .9, .05); F.keep(0, 0, 11);
      ['a', 'b', 'c', 'a', 'b'].forEach((n, k) => { const a = .5 + k * 1.2; F.put('wax_figure_' + n, sin(a) * 12.2, cos(a) * 12.2, a + PI + b.rand(-.3, .3), b.rand(.95, 1.1), -.12); });
      for (let k = 0; k < 7; k++) { const a = k * .9 + .2, r = b.rand(16, 25); F.put('body_float', sin(a) * r, cos(a) * r, a + b.rand(-.3, .3)); }
      F.lamp(0, 3.1, 0, { reach: 20, power: 1.5 }); F.lamp(5.6, 1, 4.2, { reach: 9, power: .9 }); F.lamp(-5.8, 1, -3, { reach: 9, power: .9 }); isle(F, 21, -14, .55, 1, 1); isle(F, -24, 9, .5, 1, 2); froth(F, 0, 0, 13.5, 9);
      return { fill: .45 };
    },
    // Villi as high as a man, leaning all one way, and a channel through them where those who fell in have come to rest.
    reeds(F) {
      const { b } = F, path = u => sin(u / 11) * 9 + 2; F.keep(0, path(0), 6.5);
      for (let i = -8; i <= 8; i++) for (let j = -7; j <= 7; j++) { const u = i * 5.4 + (j & 1) * 2.7 + b.rand(-1.1, 1.1), v = j * 4.7 + b.rand(-.9, .9), d = abs(v - path(u)); if (d < 4.4 || hypot(u, v * 1.15) > 40 + b.rand(-7, 5) || b.chance(.1 + d * .016)) continue; F.put(d < 5.6 || b.chance(.12) ? 'cilia' : 'cilia_bed', u, v, 1.2 + sin(u / 15) * .5 + b.rand(-.3, .3), b.rand(1.2, 1.7) - (d < 5.6 ? .2 : 0), -.05); }
      for (const u of [-37, -26, -17, -9, 11, 19, 30, 39]) F.put(b.chance(.6) ? 'body_float' : 'body_wrapped', u, path(u) + b.rand(-1.6, 1.6), b.rand(-.5, .5) + HALF, 1, -.03);
      F.add('bone_boat', 1.2, path(0) - 1, 1.1, 1, -.14, 0, .12); F.light(-2.2, path(0) + 1.4, 0, 1, { reach: 13, power: 1.2 }); F.add('skull', 1.5, path(0) - .4, 2, 1, .36); F.light(34, path(34) + 2.4, 2); F.light(-34, path(-34) - 2.4, 1); froth(F, 0, path(0), 6, 3);
      return { fill: .2 };
    },
    // Valves in a row, as tall as gates: most are shut, two stand ajar, and the walk goes through the one with light behind it.
    valves(F) {
      const { b } = F; F.water(0, 14, 34); F.shore(0, -8, 11, .85); F.shore(17, -5, 8, .7); F.shore(-17, -5, 8, .7);
      F.walk([[3, 45], [-2, 26], [0, 5]]); F.walk([[0, -5], [1, -13]]); F.light(-3.8, 26, 0, 1.05); F.light(1.8, 9, PI, 1);
      for (let k = -4; k <= 4; k++) { if (k === 3) continue; const s = [1.42, .98, 1.12, .9, 1.02][abs(k)] * b.rand(.95, 1.05), u = k * 5.2 + Math.sign(k) * .9, v = -.5 * abs(k) ** 1.6; F.add(k === 0 || k === -3 ? 'valve_ajar' : 'valve_shut', u, v, b.rand(-.1, .1) - k * .07 + (abs(k) === 2 ? PI : 0), s, -.06, 0, b.rand(-.05, .05)); F.keep(u, v, 2.3 * s); }
      F.put('niche_shrine', 1, -16.5, 0, 1.15); F.put('brazier', -2.4, -12.5, 0); F.put('brazier', 4.6, -12.8, 0); F.lamp(-2.4, 1.4, -12.5, { reach: 16, power: 1.3 }); F.lamp(4.6, 1.4, -12.8, { reach: 16, power: 1.2 }); F.lamp(1, 1.5, -15.4, { reach: 8, power: .8 });
      F.put('vein_mangrove', -14, -16, 1, .8, -.1); F.put('vein_mangrove', 15, -19, 3, .95, -.1); F.put('skull_heap', -5.4, -15.5, 1); F.put('body_wrapped', 2.2, 7, .2); bed(F, -27, -13, 6, 8); drifting(F, 3, 20, 34); F.grave(8, -10); F.grave(-9, -9);
      return { fill: .4 };
    },
    // A field of hummocks, an arm's length of blood between them and the next; on one in ten somebody set a light.
    hummocks(F) {
      const { b } = F, n = 8; let lit = 0; F.keep(0, 0, 4.4);
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
        const u = i * 5.6 + (j & 1) * 2.8 + b.rand(-1.5, 1.5), v = j * 5 + b.rand(-1.4, 1.4), h = b.rnd(); if (hypot(u, v) > 45 || abs(u - sin(v / 9) * 5 - 9) < 3.6 || h > .62 - hypot(u, v) * .003) continue; const s = .6 + h * 1.15; if (!F.put('hummock', u, v, h * 99, s, -.06, 0, (h * 7 % 1 - .5) * .2)) continue;
        if (h * 31 % 1 < .13 && lit < 6) { lit++; F.add('candles_few', u, v, h * 9, .9, .58 * s); F.lamp(u, .95 * s + .2, v, { reach: 7, power: .8 }); } else if (h * 53 % 1 < .06) F.add('skull', u, v, h * 9, 1, .57 * s);
      }
      F.add('clot_isle', 0, 0, 0, .8, -.03); F.shore(0, 0, 5, 0); F.add('wax_figure_b', 0, -.4, .3, 1.15, .02); F.add('candles_many', .9, .5, 1, 1, .06); F.add('candles_many', -1, .6, 3, .9, .06); F.lamp(0, 1.1, .7, { reach: 12, power: 1.2 }); F.put('ferry_post', 9.5, 14, .8, .9); drifting(F, 3, 12, 34);
      return { fill: .15 };
    },
    // The chapel went down with its lights on: one window still burns, and burns again in the floor.
    chapel(F) {
      const { b } = F; F.water(0, 8, 30); F.add('drowned_wall', .62 * F.m, -13, 0, 1.12, -.15, .02); F.add('window_lit', 0, -13.3, 0, 1.04, 1.32); F.keep(0, -13, 5.4); F.lamp(0, 3.4, -11.6, { reach: 19, power: 1.5 }); F.lamp(0, 3.4, -14.8, { reach: 11, power: .8 });
      for (const s of [-1, 1]) [[-6.5, -1.5], [3.2, -2.7], [13, -3.8]].forEach(([v, y], k) => { if (s > 0 && k === 1) return; F.add('drowned_wall', s * 7.6, v, -s * HALF, 1, y, 0, s * .03 * k); F.keep(s * 7.6, v, 2.6); F.keep(s * 7.6, v - 3, 1.6); F.keep(s * 7.6, v + 3, 1.6); });
      F.put('candle_bank', 0, -10.4, 0, 1); F.put('candles_many', -2.9, -10.2, 1); F.put('candles_few', 2.7, -10, 1); F.lamp(0, 1.2, -9.6, { reach: 10, power: 1 });
      for (let j = 0; j < 4; j++) for (const s of [-1, 1]) if (!b.chance(.25)) F.put('pew', s * 3.4, -4.5 + j * 3, PI + b.rand(-.25, .25), 1, -.35 - b.rnd() * .2, b.rand(-.12, .12), b.rand(-.12, .12));
      F.put('bell_fallen', 5, 17, 2, 1, -.5, .2, .3); F.put('column_stump', -5.2, 20, 0, 1, -.4); F.put('column_stump', 5.6, 23.5, 1, 1.1, -.9); F.put('church_rubble', 9, 6, 1, 1, -.3); drifting(F, 5, 3, 20); F.keep(0, 12, 6); F.light(-3, 27, 0, 1); F.grave(0, 3); F.grave(0, 9); F.grave(1, -7);
      return { fill: .45 };
    },
    // A colonnade that walks into the marsh and goes under, pair by pair; at its far end, small, a fire.
    colonnade(F) {
      const { b } = F; F.water(0, 0, 40);
      for (let k = 0; k < 9; k++) for (const s of [-1, 1]) { const v = 42 - k * 9.6, gone = b.rnd(); if (gone < .1 && k > 1) continue; const y = -.15 - k * .42 - b.rnd() * .5, x = s * (5.4 + b.rand(-.25, .25)); if (F.free(x, v, 1)) { F.add('vessel_column', x, v, (s > 0 ? PI : 0) + b.rand(-.16, .16), b.rand(.96, 1.1), y, b.rand(-.05, .05), b.rand(-.05, .05) + (gone > .9 ? s * .22 : 0)); F.keep(x, v, 1.5); } }
      F.put('brazier', 0, -42, 0, 1.25); F.lamp(0, 1.8, -42, { reach: 20, power: 1.6 }); F.put('wax_figure_a', -1.6, -40.5, .5, 1.05); F.put('wax_figure_c', 1.7, -40.8, -.5, 1); F.light(-3.4, 32.4, 0, 1); F.light(3.4, 3.6, PI, 1); F.light(-3.4, -15.6, 0, 1); F.keep(0, 20, 3.6); F.keep(0, 0, 3.6); F.keep(0, -20, 3.6);
      F.add('body_float', .6, 15, .2); F.add('body_float', -.9, -9, 2.9); drifting(F, 4, 12, 36); for (const s of [-1, 1]) bed(F, s * 17, b.rand(-14, 14), 6, 9, s); F.grave(0, 24); F.grave(0, -26);
      return { fill: .5 };
    },
    // A grove of veins on stilts round a black pool, and a shrine among the roots of the greatest.
    grove(F) {
      const { b } = F; F.water(0, 6, 17); F.put('vein_mangrove', 0, -9, .4, 1.5, -.15); F.keep(0, -9, 4.6); F.shore(0, -10, 9, .5); F.add('niche_shrine', .2, -4, 0, 1); F.add('candles_many', -1.6, -3.4, 0); F.add('candles_few', 1.6, -3.4, 0); F.add('candles_few', .9, -2.7, 2); F.keep(.2, -3.6, 1.6); F.lamp(.1, 1.3, -2.8, { reach: 14, power: 1.3 });
      for (let k = 0; k < 11; k++) { const a = PI + (k + 1) / 12 * TAU, r = b.rand(16, 23) + (k % 3) * 5; F.put('vein_mangrove', sin(a) * r, cos(a) * r - 2, b.rnd() * TAU, b.rand(.55, 1.15), -.15, 0, b.rand(-.06, .06)); } for (let k = 0; k < 9; k++) { const a = b.rnd() * TAU, r = b.rand(12, 42); F.put('vein_mangrove', sin(a) * r, cos(a) * r, b.rnd() * TAU, b.rand(.28, .45), -.1); }
      F.put('skull_heap', 4.4, -5.4, 1, .9); F.put('body_wrapped', -3.2, -2.8, .3); F.put('body_wrapped', -3.9, -2.4, .4); F.light(8.5, 12, 2.2); F.light(-13, 7, .2); drifting(F, 3, 4, 14); froth(F, 0, 5, 9, 5); isle(F, 15, 27, .5, 1, 1);
      return { fill: .55 };
    },
    // Nothing: a black mirror, and in the middle of it a boat with a light and nobody.
    mirror(F) {
      const { b } = F; for (const [u, v, r] of [[0, 0, 44], [26, 12, 30], [-26, -10, 30]]) F.water(u, v, r); F.put('bone_boat', 0, 0, .7, 1.05, -.13, 0, .06); F.add('lantern', .66, .78, 0, 1.3, .32); F.lamp(.66, 1.1, .78, { reach: 15, power: 1.3 }); F.add('body_wrapped', -.35, -.45, .7, .9, .02); F.keep(0, 0, 34); F.keep(24, 10, 18); F.keep(-24, -8, 18);
      F.add('body_float', 9, -7, 1.1); if (b.chance(.5)) F.add('valve_shut', -23, -19, .6, 1.05, -.5, .1, .16); else F.add('vessel_column', 25, 17, 1, 1, -2.4, .1, .24); return { fill: .3 };
    },
    // Where they were laid out before the crossing: rows of the wrapped on a floor of ribs, a light at every other head.
    quay(F) {
      const { b } = F; F.water(0, 6, 34); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) F.add('bone_walk', -2.85 + i * 1.9, -6 + j * 4, b.chance(.5) ? PI : 0, 1, b.rand(-.02, .02)); for (const v of [-6, -2, 2, 6]) for (const u of [-2, 2]) F.keep(u, v, 2.6);
      for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const u = -3.3 + i * 1.02 + (i > 2 ? 1.45 : 0), v = -6.3 + j * 3, h = b.rnd(); if (h < .17) continue; F.add('body_wrapped', u, v, b.rand(-.07, .07), .97, .19); if ((i + j) % 2 && h > .4) F.add('candle', u + .1, v - 1.2, 0, 1, .17); }
      F.walk([[0, 8.5], [2, 25], [-4, 44]]); F.light(3.8, 25, PI); F.put('ferry_post', 5.6, -8.4, .3, 1.1); F.light(-5, -8.2, .2, 1.1, { reach: 13 }); F.light(4.9, 6.6, 2.6, 1); F.lamp(-2.5, .8, 0, { reach: 9, power: .8 }); F.lamp(2.8, .8, -3, { reach: 9, power: .8 });
      if (F.put('bone_boat', 7.2, -2.5, .06, 1.05, -.12, 0, -.04)) F.add('body_wrapped', 7.2, -2.7, .06, .95, .03); F.put('bone_boat', -7.3, 3, -.1, 1, -.13, 0, .06); F.put('bone_boat', 14, -22, 1.1, .95, -.3, 0, .5); [['a', -5.6, -4.4, 1.2], ['c', -5.9, -1.6, 1.7], ['b', .1, -10, 0]].forEach(([n, u, v, y]) => F.put('wax_figure_' + n, u, v, y, 1)); drifting(F, 5, 14, 34); froth(F, 0, 0, 10.5, 6);
      return { fill: .4 };
    },
    // Some great thing waded in to drink and stayed: its ribs stand out of the blood, and villi have grown in its shade.
    drinker(F) {
      const { b } = F, S = .52; F.water(0, 0, 28); for (let k = 0; k < 7; k++) for (const s of [-1, 1]) { const v = -21 + k * 6.4, q = 1 - abs(k - 3) * .07, lost = b.chance(.14); if (lost || !F.free(s * 7 * q, v, .8)) continue; F.add('rib_great', s * 7 * q, v, s > 0 ? PI : 0, S * q * b.rand(.95, 1.05), -.6 - b.rnd() * .8, b.rand(-.06, .06), b.rand(-.05, .05)); F.keep(s * 7 * q, v, 1); }
      for (let k = 0; k < 6; k++) F.add('vertebra', b.rand(-.5, .5), -26 - k * 2.7, b.rand(-.3, .3), .95 - k * .08, -.5 - k * .12, .1, b.rand(-.3, .3)); F.keep(0, -30, 3); F.keep(0, -36, 3); isle(F, 0, -8, .75, 2, 1); F.add('wax_figure_c', 0, -10.4, 0, 1.05, 0); F.keep(0, 2, 4); F.keep(0, 12, 4); F.light(-3, 18, 0, 1.05); bed(F, -12, -8, 7, 10, 1); bed(F, 13, 6, 6, 8, 2); drifting(F, 4, 4, 26); F.grave(0, 6);
      return { fill: .4 };
    }
  };
  // Dealt on a slanted lattice of thirteen, so that the blocks round a block all hold something else; the empty one comes three
  // times. The blocks the story goes through have theirs by hand: the belfry's lake is block (1, 1).
  const DEAL = ['crossing', 'mirror', 'hummocks', 'chapel', 'colonnade', 'candles', 'grove', 'mirror', 'valves', 'quay', 'drinker', 'reeds', 'mirror'];
  const STORY = { '1,0': ['reeds', 40, 86, 0], '2,0': ['grove'], '1,1': ['mirror', 34, 104, 1], '2,1': ['colonnade', 62, 62, 1], '3,1': ['candles'], '1,2': ['valves', 70, 66, 0], '2,2': ['chapel', 60, 60, 3], '3,2': ['crossing'], '4,2': ['hummocks'], '1,3': ['quay'], '2,3': ['drinker'], '1,4': ['candles'] };
  const mod = (a, n) => ((a % n) + n) % n;

  P.land('marsh', {
    name: 'The Blood Marsh', ground: { wet: .92, skin: .2 },
    make(b) {
      const { bx, bz, seed } = b, h = k => hash(bx, bz, 3130 + k, seed), told = STORY[bx + ',' + bz], name = told ? told[0] : DEAL[mod(bx * 2 + bz * 5 + floor(hash(floor(bx / 13), floor(bz / 13), 3129, seed) * 13), 13)];
      const banks = shores(b); walks(b, name !== 'mirror');
      const turn = told && told[3] !== undefined ? told[3] * HALF : floor(h(0) * 4) * HALF + (h(1) - .5) * .4, F = frame(b, told && told[1] || 64 + (h(2) - .5) * 14, told && told[2] || 64 + (h(3) - .5) * 14, turn, h(4) < .5), { fill } = PLANS[name](F);
      // what grows by itself: villi and clots along the shores, a hump here and there, froth, a few who float
      for (const [x, z, r, q] of banks) { if (q * 7 % 1 > fill * 1.6) continue; const a = q * 40, n = q * 31 % 1; b.put(n < .55 ? 'cilia_bed' : n < .75 ? 'hummock' : 'clot', x + sin(a) * r, z + cos(a) * r, a, .8 + n * .4, -.05); b.put('cilia', x + sin(a + .5) * (r + 1.4), z + cos(a + .5) * (r + 1.4), a, .7 + n * .5, -.05); if (n > .5) b.put('foam_rim', x + sin(a + 2) * r * 1.1, z + cos(a + 2) * r * 1.1, a + 2); }
      for (let i = 0; i < 46 * fill; i++) { const x = b.rand(3, 125), z = b.rand(3, 125), q = b.rnd(); if (P.noise((b.x0 + x) / 23, (b.z0 + z) / 23, 3141, seed) < .52) continue; b.put(q < .34 ? 'cilia_bed' : q < .58 ? 'cilia' : q < .74 ? 'hummock' : q < .86 ? 'clot' : q < .94 ? 'foam_rim' : 'body_float', x, z, q * 90, .7 + (q * 13 % 1) * .6, -.05); }
      // on every horizon something that stands: a vein or two on stilts, far to one side
      if (h(9) < .75) { const a = h(10) * TAU, u = 64 + sin(a) * 56, v = 64 + cos(a) * 56; for (let k = 0; k < 1 + h(11) * 3; k++) b.put('vein_mangrove', clamp(u + (h(12 + k) - .5) * 22, 4, 124), clamp(v + (h(16 + k) - .5) * 22, 4, 124), h(20 + k) * TAU, .5 + h(24 + k) * .75, -.12, 0, (h(28 + k) - .5) * .12); }
      // along the bone trails: ribs that mark the ford, a light at every third
      for (const r of b.roads) { const zz = r.axis === 'z', t0 = zz ? b.z0 : b.x0; for (let k = Math.ceil(t0 / 17); k * 17 < t0 + BLOCK; k++) { const s = k & 1 ? 1 : -1, w = r.c(k * 17) + s * (r.half + 1.6), x = zz ? w - b.x0 : k * 17 - b.x0, z = zz ? k * 17 - b.z0 : w - b.z0, yaw = zz ? (s > 0 ? PI : 0) : s > 0 ? HALF : -HALF; if (!inside(x, z)) continue; if (mod(k, 4) === 0) light(b, x, z, yaw, 1.05); else b.put('lantern_rib', x, z, yaw, .85 + hash(k, s, 3143, seed) * .3, -.1, 0, (hash(k, s, 3145, seed) - .5) * .3); } }
      let n = 0; for (let i = 0; i < 60 && n < 9; i++) { const x = b.rand(5, 123), z = b.rand(5, 123); if (b.free(x, z, 1.5)) { b.grave(x, z); b.reserve(x, z, 1.4); n++; } }
      if (h(6) < .2) { const [u, v] = [[2, 2], [-3, 3], [3, -4]][floor(h(7) * 3)]; b.loot(['ammo', 'med', 'cells'][floor(h(8) * 3)], F.X(u, v), F.Z(u, v)); }
    }
  });

  return P;
});
