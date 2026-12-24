// The Hollow: the Root Forest of The Hollow Heart, and the realm's cave rock. A forest upside down: the trees stand on the
// hill, two hundred metres overhead, and what stands here are their roots. They broke through the vault feeling for
// something to drink, thick as houses up there, slim where they touch the ground, and they brought down with them whatever
// lay in the soil: coffins, headstones, a car. Shapes: scripts/abyss/build/roots.mjs. Design: docs/ABYSS.md.
//
//   Whoever sets a root_great elsewhere: root_rise at the same place, scale and y = 48 x scale carries it on up to the vault.
//   root_curtain, stalactite, coffin_hung and glow_veil hang: their origin is their top. root_cage: the bones have no skull;
//   a `skull` belongs at (0, 1.8, .2). root_lantern: its hook is at (.62, 2.42, 0).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, fbm, ease } = P, PI = Math.PI, TAU = PI * 2, HALF = PI / 2, { sin, cos, abs, hypot } = Math;
  const post = (r, h, x = 0, z = 0, y0 = 0) => ({ r, h, x, z, y0 }), legs = (h, list) => list.map(([x, z, r]) => post(r, h, x, z));

  /* ================================================================ the parts */
  // The roots that reach the ground: one passes between their legs. (Their heads are in the dark, or go on as root_rise.)
  P.part('root_great', { size: [9, 60, 8], solid: [...legs(6, [[.28, -2.26, .55], [-1.56, -1.77, .5], [1.59, -1.48, .5], [-2.04, 1.13, .52], [1.63, 1.57, .5]]), post(1.5, 50, 0, 0, 6)], far: 310, keep: 4.4 });
  P.part('root_spear', { size: [6, 58, 6], solid: post(1, 40), far: 310, keep: 2.2 });
  P.part('root_twine', { size: [9.6, 60, 7.8], solid: [post(.8, 9, 2.3, -.95), post(.75, 9, -2.35, 1), post(1.6, 50, 0, 0, 9)], far: 310, keep: 4.6 });
  P.part('root_hollow', { size: [11.4, 60, 10], solid: [post(1.6, 50, 0, -1.2), post(.75, 4, 1.75, .9), post(.75, 4, -1.7, .9), post(.5, 3, 1.75, 2.2), post(.5, 3, -1.6, 2.2), post(1.7, 50, 0, 0, 5)], far: 310, keep: 5 });
  P.part('root_rise', { size: [24.6, 172, 25.8], far: 310, shadow: false });                      // what a trunk goes on as, from its head to the vault
  P.part('root_rise_b', { size: [16, 172, 15.4], far: 310, shadow: false });                    // the same for a root_spear
  P.part('root_pillar', { size: [66, 206, 56], solid: legs(26, [[5.4, -9.6, 2.2], [-4.9, -9.5, 1.5], [-11.2, -.6, 2.2], [9.8, .3, 2.2], [-4.4, 9.6, 2], [4.4, 9.8, 2], [-7.2, -6.8, .9]]), far: 1500, macro: true, shadow: false });
  P.part('root_swag', { size: [29.4, 47, 7.4], far: 310, keep: 1 });                            // a slack loop out of the dark: 13.4 m up where it hangs lowest, at x 2.2
  P.part('root_curtain', { size: [6, 14, 2], far: 170, hangs: true, airy: true, keep: .6 });
  P.part('root_arch', { size: [9, 6, 3], solid: [post(.7, 4.6, -3.72, -.05), post(.7, 4.6, 3.6, .05)], far: 230 });
  P.part('root_door', { size: [5.9, 5.9, 2.4], solid: [{ x: -1.9, hx: .58, hz: .4, h: 4 }, { x: 1.95, hx: .62, hz: .4, h: 4 }], far: 210 });
  P.part('root_knee', { size: [4, 2.2, 2], solid: { hx: 1.7, hz: .45, h: 2 }, far: 130 });
  P.part('root_runner', { size: [8.5, .5, 2.3], far: 90, shadow: false, keep: 1 });
  P.part('root_mat', { size: [4.1, .3, 3.5], far: 80, shadow: false, keep: 1.4 });
  // What they hold.
  P.part('root_cage', { size: [2.9, 3.9, 2.7], solid: post(1.1, 3), far: 150 });
  P.part('root_coffin', { size: [2.9, 3.2, 3.4], solid: [post(.72, 2.9), post(.3, .8, -.85, .15), post(.3, .8, .85, -.05), post(.35, 1, .1, -1.1)], far: 160, keep: 1.3 });
  P.part('root_lantern', { size: [1.6, 3.3, 1.4], solid: post(.32, 2.8, -.3), far: 130, keep: .6 });
  P.part('root_car', { size: [6, 4.9, 4.3], solid: [{ x: .35, hx: 1.9, hz: .95, h: 3, yaw: .35 }, post(.5, 3.5, -2.1, -.7), post(.35, 2, -.5, 1.35), post(.4, 2, 2, 1)], far: 230, keep: 3 });
  P.part('root_grave_a', { size: [2.2, 1.25, 1.75], solid: { hx: .5, hz: .3, h: 1.1 }, far: 100, keep: .8 });
  P.part('root_grave_b', { size: [2.2, 1, 1.6], solid: { hx: .5, hz: .3, h: .9 }, far: 100, keep: .8 });
  P.part('coffin_lost', { size: [2.4, .75, 2.7], solid: { hx: .42, hz: .9, h: .6 }, far: 90, keep: 1 });
  P.part('coffin_hung', { size: [1.45, 9, 2.25], far: 160, hangs: true, keep: 1.2 });
  P.part('fungi_pale', { size: [.85, .65, .8], far: 70, shadow: false, keep: .4 });
  P.part('glow_veil', { size: [5.4, 24, 5.2], far: 240, hangs: true, shadow: false, keep: 2 });  // glow-worms' threads, as thick as a shaft of light
  // Cave rock.
  P.part('stalagmite_a', { size: [1.6, 4, 1.6], solid: post(.55, 3.4), far: 170 });
  P.part('stalagmite_b', { size: [3, 9, 3], solid: post(1.2, 7), far: 260 });
  P.part('stalactite', { size: [3, 12, 3], far: 260, hangs: true, keep: 1.4 });
  P.part('cave_rock_a', { size: [1.85, 1.2, 1.5], solid: post(.7, 1), far: 90 });
  P.part('cave_rock_b', { size: [3.3, 2.1, 2.8], solid: post(1.35, 1.9), far: 160 });
  P.part('cave_rock_c', { size: [6.2, 3.9, 4.3], solid: { hx: 2.6, hz: 1.8, h: 3.6 }, far: 260 });
  P.part('cave_column', { size: [5.9, 13.6, 5.7], solid: post(1.75, 12), far: 300 });
  P.part('flow_curtain', { size: [7.8, 5.2, 3.3], solid: { hx: 2.9, hz: 1.15, h: 4.8 }, far: 240 });

  /* ================================================================ the tools of the land */
  const COLD = [.35, .95, .85], SALT = 1800;
  // A place of its own in the block: (u, v) metres round (x, z), +v the way it faces; flip: its mirror image. sure: its ground
  // was found free as a whole, so what is put there by hand stands there, however near its neighbour.
  function Frame(b, x, z, turn, flip = 1, sure = false) {
    // (a part itself is never mirrored: `half`, half a turn more in a mirrored frame, keeps what reaches out along +u there)
    const c = cos(turn), s = sin(turn), X = (u, v) => x + c * u * flip + s * v, Z = (u, v) => z - s * u * flip + c * v, Y = a => turn + a * flip, half = flip < 0 ? PI : 0;
    const F = {
      b, X, Z, Y, flip,
      add: (n, u, v, a = 0, k = 1, y = 0, tx = 0, tz = 0) => b.add(n, X(u, v), Z(u, v), Y(a), k, y, tx, tz * flip),
      put: (n, u, v, a = 0, k = 1, y = 0, tx = 0, tz = 0) => { if (!sure) return b.put(n, X(u, v), Z(u, v), Y(a), k, y, tx, tz * flip); F.add(n, u, v, a, k, y, tx, tz); F.hold(u, v, P.PARTS.get(n).keep * k); return true; },
      // (the black soil gives way to whatever is laid on it)
      paint: (ch, u, v, r, k, soft) => { if (ch === 'silt' || ch === 'wax') b.paint('loam', X(u, v), Z(u, v), r * 1.15, .6 * (1 - k), .9); b.paint(ch, X(u, v), Z(u, v), r, k, soft); },
      strip: (ch, u, v, p, q, half, k, soft) => { b.strip('loam', X(u, v), Z(u, v), X(p, q), Z(p, q), half * 1.5, .6 * (1 - k), .9); b.strip(ch, X(u, v), Z(u, v), X(p, q), Z(p, q), half, k, soft); },
      lamp: (u, y, v, reach, power = 1, colour = 0) => b.lamp(X(u, v), y, Z(u, v), colour, reach / 9, { reach, power }),
      grave: (u, v) => b.grave(X(u, v), Z(u, v)), hold: (u, v, r) => b.reserve(X(u, v), Z(u, v), r),
      // a trunk with all that goes on above it
      trunk: (n, u, v, a, k) => { if (!F.put(n, u, v, a, k, -.09 * k)) return false; F.add(n === 'root_spear' ? 'root_rise_b' : 'root_rise', u, v, a + 1, k, 48 * k); return true; },
      // a crook with its lantern lit
      crook: (u, v, a = 0, k = 1) => { if (!F.put('root_lantern', u, v, a + half, k)) return false; const p = u + .62 * k * cos(a), q = v - .62 * k * sin(a); F.add('lantern', p, q, a, 1, 1.95 * k); F.lamp(p, 2.1 * k, q, 9); return true; },
      // the bones in a cage, with the skull they lack (now and then it has rolled off)
      cage: (u, v, a = 0, k = 1) => { if (!F.put('root_cage', u, v, a, k)) return false; if (b.chance(.8)) F.add('skull', u + sin(a) * .2 * k, v + cos(a) * .2 * k, a + b.rand(-.5, .5), 1.08 * k, 1.74 * k, b.rand(-.1, .35)); else F.add('skull', u + sin(a) * .7 * k, v + cos(a) * .7 * k, b.rnd() * TAU, 1.08, .02); return true; },
      // a loop out of the dark (its two ends go on up as trunks do) and what hangs from it: `n` curtains (0 to 2) side by side
      swag: (u, v, a, n, k = 1) => { F.add('root_swag', u, v, a + half, k); for (const [o, w] of [[-12.5, -.2], [12.6, .5]]) F.add('root_rise_b', u + (o * cos(a) + w * sin(a)) * k, v + (w * cos(a) - o * sin(a)) * k, a + o, k, 41 * k); for (let i = 0; i < n; i++) { const o = (n === 1 ? 2.3 : i ? 5 : -.6) * k, y = (n === 1 ? 13.1 : i ? 13.7 : 13.4) * k; F.add('root_curtain', u + o * cos(a), v - o * sin(a), a + (b.chance(.5) ? PI : 0), y / 13.7, y); } }
    };
    return F;
  }

  // Ways through the forest, from block to block: each side of a block has one gap that its neighbour knows too, and from
  // every gap a path of pale clay runs to the middle. c: that middle; the paths end `r` metres short of it.
  const gapX = (bx, bz, seed) => 64 + 70 * (hash(bx, bz, SALT + 1, seed) - .5), gapZ = (bx, bz, seed) => 64 + 70 * (hash(bx, bz, SALT + 2, seed) - .5);
  function paths(b, c, r) {
    const s = b.seed, ends = [[gapX(b.bx, b.bz, s), 0, 0, 1], [128, gapZ(b.bx + 1, b.bz, s), -1, 0], [gapX(b.bx, b.bz + 1, s), 128, 0, -1], [0, gapZ(b.bx, b.bz, s), 1, 0]], arms = [];
    for (const [x, z, ix, iz] of ends) {
      const d = hypot(c.x - x, c.z - z) || 1, ex = c.x - (c.x - x) / d * r, ez = c.z - (c.z - z) / d * r, qx = x + ix * d * .5, qz = z + iz * d * .5, arm = [];
      for (let k = 0; k <= 5; k++) { const t = k / 5, u = 1 - t; arm.push([u * u * x + 2 * u * t * qx + t * t * ex, u * u * z + 2 * u * t * qz + t * t * ez]); }
      arms.push(arm);
    }
    return arms;
  }
  const toLine = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const way = (arms, x, z) => { let d = 1e9; for (const a of arms) for (let k = 0; k < 5; k++) d = Math.min(d, toLine(x, z, a[k], a[k + 1])); return d; };

  /* ================================================================ nine places in the forest */
  // Each: R, the metres it needs clear, and make(F, b). +v faces the widest path; the forest closes in behind it.
  const PLACES = [
    // A room in a root, its floor all wax, and those who came to it and did not get up again.
    { id: 'shrine', R: 21, make(F, b) {
      F.trunk('root_hollow', 0, -7, 0, 1.15); F.hold(0, -4, 2.4);
      F.add('candle_bank', 0, -5.75, 0, .66); for (const s of [-1, 1]) { F.add('candles_many', s * .62, -4.75, s, .72); F.add('candles_few', s * .95, -4.1, s * 2, 1); } F.add('candles_few', .1, -4.3, 1, 1.1); F.lamp(0, 1.5, -5.2, 14, 1.25);
      F.paint('wax', 0, -4.6, 3.2, .95, .5); F.strip('wax', 0, -3, 0, 12, 1.2, .55, .8);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) if (b.chance(.74)) F.put(i % 3 === 1 ? 'candle_tall' : 'candles_few', s * (2.5 + i * .12), -1.6 + i * 2.8, i * 2 + s, 1); F.lamp(-2.5, .9, 4, 7.5, .8); F.lamp(2.6, .9, 9.6, 7.5, .8);
      for (const [n, u, v, a] of [['wax_figure_a', -1.25, .2, .2], ['wax_figure_b', 1.5, 1.5, -.3], ['wax_figure_c', -1.6, 5.2, .1], ['wax_figure_a', 5.4, 3.2, -.9]]) F.put(n, u, v, PI + a, b.rand(.94, 1.06));
      F.put('skull_heap', 5, -5.6, 1, 1.1); F.put('skull_heap', -5.6, -4.4, 3, .9); F.put('root_knee', -8.4, 1.5, 1.2, 1.1); F.put('root_knee', 8.8, -1.4, -1, 1); F.swag(2, -16, .1, 2);
      F.put('coffin_lost', 7.6, 7.4, .7); F.crook(-6.4, 11, .4, 1.05); F.trunk('root_spear', -13, -13, 1, 1.1); F.trunk('root_spear', 14, -12, 2, .95); for (const [u, v] of [[0, 14], [-8, 7], [9, 11], [5, 0], [-11, -5]]) F.grave(u, v);
    } },
    // A churchyard that came through the vault in one piece, more or less in its rows.
    { id: 'yard', R: 23, make(F, b) {
      const middle = 2; for (let i = -3; i <= 3; i++) for (let j = 0; j < 5; j++) {
        if (i === 0 && j !== middle || i === 0 && j === middle) continue; const h = b.rnd(), u = i * 4.3 + b.rand(-.6, .6), v = -11 + j * 5.4 + b.rand(-.7, .7), a = b.rand(-.25, .25); if (h < .12) { F.grave(u, v); continue; }
        F.put(h < .34 ? 'root_coffin' : h < .56 ? 'root_grave_a' : h < .78 ? 'root_grave_b' : 'coffin_lost', u, v, a, b.rand(.92, 1.12)); if (h > .3 && h < .42) F.add('candles_few', u + .5, v + 1.2, h * 40, 1);
      }
      F.put('root_coffin', 0, -12, 0, 1.3); for (const s of [-1, 1]) { F.add('candles_many', s * 1.5, -10.6, s); F.add('candles_few', s * .7, -9.9, s); } F.lamp(0, 1, -10, 11, 1.1); F.put('skull_heap', 2.6, -12, 1); F.crook(2.3, 3.6, 0); F.crook(-2.6, 13, PI);
      F.strip('silt', 0, -9, 0, 20, 1.4, .8, .5); for (const [u, v] of [[-6, -6], [7, 2], [-9, 8]]) F.paint('silt', u, v, 3, .5, .8);
      F.swag(-1, -17, 0, 0); F.add('coffin_hung', 1.2, -16.9, .3, 1, 13); F.add('coffin_hung', -5, -17.2, 1.7, .9, 14.3); F.trunk('root_great', -13, -19, 1, 1.05); F.trunk('root_spear', 11, -18, 0, 1.1); for (const [u, v] of [[0, 0], [2.4, -4], [-2.4, 7], [0, 10]]) F.grave(u, v);
    } },
    // Veils one behind the other, and behind the last of them something burns.
    { id: 'veils', R: 22, make(F, b) {
      F.swag(-2, 11, b.rand(-.12, .12), 2); F.swag(-1.6, 1.5, PI + b.rand(-.12, .12), 2); F.swag(-3, -7.5, b.rand(-.12, .12), 2);
      F.put('statue_hood_a', 0, -15, 0, 1.25); F.put('candle_bank', 0, -13.1, 0, 1.15); for (const s of [-1, 1]) { F.put('candle_tall', s * 2.6, -13.2, s); F.put('candles_many', s * 3.7, -12.2, s, 1.1); } F.add('candle_drift', 0, -10.6, PI, .8); F.lamp(0, 1.5, -11.8, 18, 1.35);
      F.lamp(4.9, 1, -2.6, 8, .8); F.put('candles_many', 5.1, -3, 0, 1); F.lamp(-4.6, 1, 6.2, 8, .8); F.put('candles_many', -4.8, 6.1, 1, 1);
      F.paint('wax', 0, -11.6, 4, .85, .5); F.strip('silt', .3, 18, .3, -9, 1.5, .75, .5); F.put('coffin_lost', -6.2, -3, 1.2); F.put('root_knee', 8.8, 6, 1.3, 1.1); F.cage(-7.6, 13, .5, 1);
      F.trunk('root_spear', -12, -2, 0, 1.15); F.trunk('root_great', 13.5, -9, 2, 1); F.trunk('root_spear', 12.5, 13, 1, .95); for (const [u, v] of [[1, 6.4], [0, -3], [-9, -11], [8, 0], [0, 15.6]]) F.grave(u, v);
    } },
    // Where the glow-worms let down so many threads that they stand like a shaft of light. Somebody was set under it.
    { id: 'shaft', R: 23, make(F, b) {
      F.swag(-4, 0, .5, 0, 2); F.add('glow_veil', 0, -1.6, b.rnd() * 6, 1, 27.5); F.lamp(0, 7, -1.4, 21, 1.15, COLD);
      F.cage(0, -1.6, 0, 1.15); F.paint('silt', 0, -1.6, 9, .95, .55); F.paint('wet', 3, 2, 3.5, .7, .7);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + b.rand(-.3, .3), r = b.rand(3.4, 6.8); F.put('fungi_pale', sin(a) * r, -1.6 + cos(a) * r, a * 3, b.rand(.8, 1.7)); }
      for (let i = 0; i < 6; i++) { const a = .55 + i * 1.03, r = b.rand(9.5, 12); if (i !== 5) F.put(i % 2 ? 'root_knee' : 'stalagmite_a', sin(a) * r, -1.6 + cos(a) * r, a + HALF, b.rand(.9, 1.25)); }
      F.add('candles_few', .9, .3, 0, 1); F.add('candles_few', -.8, .2, 2, .9); F.lamp(0, .7, .5, 5.5, .8); F.crook(5.2, 12.5, PI, 1.1); F.put('candles_many', 6.6, 11.6, 0, 1); F.put('coffin_lost', 8.4, 8.4, -.6);
      F.trunk('root_great', -15.5, -9, 0, 1.1); F.trunk('root_twine', 12, -15, .8, 1); for (const [u, v] of [[-5, 6], [7, -4], [-8, -8], [1, 14], [0, 8]]) F.grave(u, v);
    } },
    // It left a road up there one night. It has been here longer than whoever lights the candles.
    { id: 'car', R: 19, make(F, b) {
      F.put('root_car', 0, -3.6, -1.15 * F.flip, 1.15); F.lamp(1.9, 1.5, .9, 13, 1.15); F.put('candle_drift', 1.4, 2, .2, .8); F.put('candles_many', -2.4, .2, 1, 1.1); F.put('candles_few', 3.8, -1.6, 1); F.lamp(-2.5, 1, .9, 9, .9); F.paint('wax', 1.2, 1.6, 2.6, .7, .7); F.strip('silt', 0, 17, 0, 1, 1.4, .8, .6);
      F.paint('silt', 0, -2, 9, .75, .7); for (const [n, u, v, a, k] of [['cave_rock_b', -6.4, -7, 1, 1], ['cave_rock_a', -4.6, -8.6, 3, 1.1], ['cave_rock_b', 5.8, -7.8, 2, .9], ['cave_rock_a', 7.6, -5.8, 0, .9], ['root_grave_b', 6.4, 3.2, -.5, 1.1], ['root_grave_a', -6.6, 2.8, .5, 1], ['coffin_lost', -4.8, 7, 1.1, 1], ['skull_heap', 3.8, 4.6, 0, .8], ['church_rubble', -9, -2.6, .7, .9]]) F.put(n, u, v, a, k, n.startsWith('cave') ? -.15 : 0);
      F.trunk('root_great', -4.2, -14.5, 1, 1.15); F.trunk('root_spear', 11.5, -11, 1, 1.1); F.add('coffin_hung', 8, -12, .6, 1, 15); F.swag(5.5, -12.2, .1, 0, 1.12); F.crook(6.6, 9.4, PI, 1); for (const [u, v] of [[-1, 6], [8, 0], [-8, 9], [2, 11], [-10, 2]]) F.grave(u, v); if (b.chance(.5)) b.loot('ammo', F.X(-2.6, -.8), F.Z(-2.6, -.8));
    } },
    // Two that wound together, and between their feet a door as high as a house. One goes in by three smaller ones.
    { id: 'gate', R: 22, make(F, b) {
      F.trunk('root_twine', 0, -4, .38, 1.2); F.add('root_curtain', -.1, -4, .02, .72, 10); for (const s of [-1, 1]) { F.put('statue_hood_' + (s < 0 ? 'a' : 'b'), s * 6.4, -1.4, 0, 1.3); F.put('candles_many', s * 5.1, -.2, s, 1); F.lamp(s * 5.1, .9, .3, 9.5, 1); }
      F.put('root_door', 0, 4.4, .06, 1.02); F.put('root_door', .3, 10.4, PI - .08, .95); F.put('root_door', -.2, 16.4, .1, 1.05); F.crook(3.9, 7.6, PI, 1); F.crook(-3.9, 13.6, 0, 1); F.strip('silt', 0, 21, 0, -9, 1.5, .85, .5); F.strip('bone', 0, 16, 0, 0, 1, .6, .7);
      F.put('brazier', 0, -11.2, 0, 1.2); F.lamp(0, 1.5, -11.2, 14, 1.1); F.put('skull_heap', -2.2, -12, 0); F.put('skull_heap', 2.4, -11.6, 2, .8); F.cage(-6.8, 8.4, 1.2); F.put('coffin_lost', 6.6, 11.6, .4); F.put('root_knee', -8.2, -9, .8, 1.1);
      F.trunk('root_spear', -13, -10, 0, 1); F.trunk('root_spear', 12.4, -12.5, 0, 1.15); for (const [u, v] of [[0, 1.6], [6.5, 6], [-7.5, 3.5], [5, -9], [0, 19]]) F.grave(u, v);
    } },
    // A street of cages. Nobody was put into them: they stood still too long.
    { id: 'cages', R: 21, make(F, b) {
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const v = 14 - i * 5.4, h = b.rnd(); if (h < .12) { F.put('root_knee', s * 5.4, v, HALF, .9); continue; } F.cage(s * (4.5 + b.rand(0, .6)), v + b.rand(-.5, .5), -s * HALF + b.rand(-.25, .25), b.rand(.94, 1.14)); if (i % 2 === (s > 0 ? 1 : 0)) { F.add('candles_few', s * 3, v + .3, h * 9, 1.1); if (i % 3 !== 2) F.lamp(s * 2.9, .7, v + .3, 7, .85); } }
      F.put('root_coffin', 0, -16.4, 0, 1.25); F.add('candle_drift', 0, -14, 0, .7); F.put('candles_many', -2.4, -15.2, 0); F.lamp(0, 1.1, -14, 12, 1.15); F.strip('bone', 0, 18, 0, -12, 1.5, .85, .6); F.strip('silt', 0, 19, 0, -14, 2.6, .55, .7); F.swag(-2, -19, 0, 1);
      F.trunk('root_spear', -12, 2, 0, 1.1); F.trunk('root_great', 13.6, -8, 1, 1); F.trunk('root_spear', -11.4, -14, 2, 1.2); for (const [u, v] of [[0, 12], [0, 3], [.6, -6], [8.4, 5], [-8.6, -6]]) F.grave(u, v);
    } },
    // A cave that was here before the roots, and the water they came for.
    { id: 'pool', R: 23, make(F, b) {
      F.paint('wet', 0, 0, 7.6, 1, .35); F.paint('silt', 0, 0, 13, .8, .5); F.trunk('root_spear', -2, -1.6, 0, 1.2); F.trunk('root_spear', 2.6, 1.2, 2, .9);
      F.put('cave_column', -9.6, -9, .4, 1.1); F.put('flow_curtain', 2.6, -12, .08, 1.25); F.put('cave_column', 12.4, -7.6, 2, .85); F.put('cave_rock_c', 14, 3.6, 1.3, .8, -.3);
      for (const [n, u, v, k] of [['stalagmite_b', -5, -12, .95], ['stalagmite_a', -6.4, -6.6, .9], ['stalagmite_a', 8.2, -9.6, 1.2], ['stalagmite_b', 9.6, -13, .8], ['stalagmite_a', -11.6, 2, 1.1], ['stalagmite_a', -12.8, 4.4, .7], ['stalagmite_b', -14, -2.6, .7], ['stalagmite_a', 9.4, 8.6, .8], ['cave_rock_a', 7.9, 7.4, 1], ['cave_rock_b', -9, 9.6, .9]]) F.put(n, u, v, b.rnd() * 6, k * b.rand(.92, 1.08), -.05);
      F.put('candle_bank', 2.2, -8.8, 0, 1); F.put('candles_many', 4.8, -8.4, 0, 1.1); F.put('candles_many', -.6, -8.7, 1); F.lamp(2, 1.3, -8, 14, 1.2); F.put('candles_many', -6.6, 6, 0, 1); F.put('candles_few', -7.4, 5, 0, 1.1); F.lamp(-6.8, .9, 5.8, 8, .9); F.paint('wax', 2, -8.6, 2.6, .8, .6); F.put('wax_figure_b', 4.6, -6.6, .4); F.lamp(-9, 3, -4.6, 13, .7, COLD);
      for (let i = 0; i < 6; i++) { const a = 1.9 + i * .3; F.put('fungi_pale', sin(a) * 8.6, cos(a) * 8.6, a, b.rand(.8, 1.4)); } for (const [u, v] of [[0, 10], [7.6, 4], [-10, -4.6], [4, 13], [-4, 12]]) F.grave(u, v); F.put('bones_loose', 3, 9, 1);
    } },
    // The oldest of them stands over a coffin like a hand over a flame. Something is still alight in there.
    { id: 'lamp', R: 21, make(F, b) {
      F.trunk('root_great', 0, -3, -1.56 * F.flip, 1.75); F.add('root_coffin', 0, -3, .1, 1.15); F.lamp(0, 1.4, -1.6, 19, 1.4); F.add('candle_drift', .2, -1.2, 0, .62); F.add('candles_many', -1.6, -2.4, 0); F.add('candles_many', 1.7, -2.9, 2); F.paint('wax', 0, -2, 3.2, .9, .5);
      for (let i = 0; i < 9; i++) { const a = .5 + i * .66, r = b.rand(9.4, 11); if (i === 8) continue; F.put(['wax_figure_a', 'wax_figure_b', 'wax_figure_c'][i % 3], sin(a) * r, -3 + cos(a) * r, a + PI + b.rand(-.1, .1), b.rand(.95, 1.1)); }
      F.paint('silt', 0, -3, 12, .4, .7); F.put('skull_heap', 6.2, 3.2, 0); F.put('root_knee', -7.6, 4.8, .8, 1.15); F.add('coffin_hung', 6.4, -10, .5, 1, 17); F.swag(3.4, -10.4, .2, 0, 1.25); F.crook(4.6, 13.4, PI, 1.05);
      F.trunk('root_spear', -14.6, -12, 0, 1.2); F.trunk('root_spear', 15, -8, 0, 1); for (const [u, v] of [[0, 9], [7, -1], [-9, -4], [3, 15], [-5, 11]]) F.grave(u, v);
    } }
  ];

  // Small things to come upon, away from the great ones.
  const FINDS = [
    F => { F.put('coffin_lost', 0, 0, .3); F.add('candles_few', 1.3, .8, 0, 1); F.lamp(1.2, .6, .9, 6.5, .85); F.put('skull', -1.7, 1.2, 1); },
    F => { F.put('root_knee', 0, 0, 0, 1); F.add('candles_few', .05, .05, 0, .8, 1.78); F.put('candles_few', .2, 1.2, 0); F.lamp(0, 1.5, .9, 7, .8); F.put('skull', -.7, 1, .4); },
    F => { F.put('root_grave_a', 0, 0, 0); F.put('root_grave_a', 2, .7, -.5, .86); F.put('candles_few', .4, 1.3, 0); F.lamp(.5, .6, 1.4, 6, .8); },
    F => { F.cage(0, 0, 0, 1); F.put('candles_few', .5, 1.7, 0, 1.1); F.lamp(.5, .6, 1.8, 6.5, .85); },
    F => { for (let i = 0; i < 6; i++) F.put('fungi_pale', sin(i * 1.1) * (.8 + i * .2), cos(i * 1.1) * (.8 + i * .2), i, 1 + (i % 3) * .4); F.lamp(0, .6, 0, 6, .5, COLD); F.put('bones_loose', 1.8, .4, 1); },
    F => { F.put('skull_heap', 0, 0, 0, .9); F.add('candles_few', 0, .1, 0, .8, .56); F.put('candles_few', 1.1, .7, 0); F.lamp(.4, 1, .8, 7, .85); }
  ];

  /* ================================================================ the forest */
  const CELL = 21;
  function forest(b, c, R, arms) {
    const s = b.seed, rare = hash(b.bx, b.bz, SALT + 6, s) < .5 ? 'root_twine' : 'root_hollow', i0 = Math.floor(b.x0 / CELL), j0 = Math.floor(b.z0 / CELL), n = Math.ceil(b.BLOCK / CELL) + 1, F = Frame(b, 0, 0, 0); let loops = 0;
    for (let i = i0; i <= i0 + n; i++) for (let j = j0; j <= j0 + n; j++) {
      const h = hash(i, j, SALT + 5, s), q = h * 97 % 1, x = (i + .5 + (h * 13 % 1 - .5) * .7) * CELL - b.x0, z = (j + .5 + (h * 29 % 1 - .5) * .7) * CELL - b.z0; if (x < 0 || z < 0 || x >= 128 || z >= 128) continue;
      const near = hypot(x - c.x, z - c.z), thick = ease((fbm((b.x0 + x) / 150, (b.z0 + z) / 150, SALT + 7, s) - .3) / .3); if (near < R + 3 || h > .34 + .46 * thick) continue;
      const w = way(arms, x, z), k = .85 + (h * 41 % 1) ** 2 * .5, yaw = h * 300;
      if (q > .86 && loops < 3) { if (!b.free(x, z, 2)) continue; loops++; F.swag(x, z, yaw, q > .95 ? 0 : 1 + (q > .9), 1); if (q > .92) F.add('coffin_hung', x - 4 * cos(yaw), z + 4 * sin(yaw), yaw + 1, 1, 15.2); continue; }
      const name = q < .46 ? 'root_spear' : q < .76 ? 'root_great' : rare, wide = name === 'root_spear' ? 2.4 : 4.4; if (w < 2.6 + wide * k) continue;
      if (!F.trunk(name, x, z, yaw, k)) continue;
      // roots that creep out from its foot, and now and then a knee
      for (let m = 0; m < 3; m++) { const a = yaw + m * 2.1 + q, r = wide * k + 3.4; if ((h * (53 + m * 7)) % 1 < .55) b.add('root_runner', x + sin(a) * r, z + cos(a) * r, a - HALF, .8 + (h * 71 % 1) * .4); }
      if (q < .3) { const a = yaw + .9, r = wide * k + 2.6; if (way(arms, x + sin(a) * r, z + cos(a) * r) > 3.4) b.put('root_knee', x + sin(a) * r, z + cos(a) * r, a + q * 3, .8 + q); }
      if (name === 'root_hollow' && b.chance(.8)) { const u = sin(yaw), v = cos(yaw); b.add('candles_few', x + u * 1.6 * k, z + v * 1.6 * k, q * 9, 1.1); b.add('skull', x + (u * 1.7 + v * .5) * k, z + (v * 1.7 - u * .5) * k, yaw + .2, 1); b.lamp(x + u * 2 * k, .8, z + v * 2 * k, 0, 1, { reach: 8, power: .9 }); }
    }
  }

  P.land('roots', {
    name: 'The Root Forest', ground: { loam: .36, silt: .48, wet: .13 },
    make(b) {
      const s = b.seed;
      // Which place this block holds: neighbours, corners too, never have the same; the order is the world's own.
      const turn = Math.floor(hash(1, 2, SALT + 11, s) * 9), k = ((b.bx * 2 + b.bz * 5 + turn + (hash(Math.floor(b.bx / 9), Math.floor(b.bz / 9), SALT + 12, s) * 9 | 0)) % 9 + 9) % 9, plan = PLACES[k];
      // Where it has room: near the middle, else wherever the roads and the landmarks leave it some.
      let c = null, R = plan.R; for (let i = 0; i < 26 && !c; i++) { const x = 64 + b.rand(-1, 1) * (8 + i * 1.6), z = 64 + b.rand(-1, 1) * (8 + i * 1.6); if (b.free(x, z, R)) c = { x, z }; }
      const whole = !!c; if (!c) { c = { x: b.rand(40, 88), z: b.rand(40, 88) }; R = 8; }
      const arms = paths(b, c, whole ? R * .72 : 0), main = Math.floor(hash(b.bx, b.bz, SALT + 13, s) * 4), from = arms[main][4], face = Math.atan2(from[0] - c.x, from[1] - c.z);
      for (const a of arms) for (let i = 0; i < 5; i++) b.strip('loam', a[i][0], a[i][1], a[i + 1][0], a[i + 1][1], 2.6, .25, 1);
      for (const a of arms) for (let i = 0; i < 5; i++) { b.strip('silt', a[i][0], a[i][1], a[i + 1][0], a[i + 1][1], b.rand(.9, 1.6), b.rand(.5, .7), 1); if (b.chance(.6)) b.paint('silt', a[i][0] + b.rand(-2, 2), a[i][1] + b.rand(-2, 2), b.rand(1.6, 3), .5, 1); }
      if (whole) plan.make(Frame(b, c.x, c.z, face, b.chance(.5) ? 1 : -1, true), b);
      forest(b, c, R, arms);

      // Along the paths: a gate of roots over one or two of them, a veil in it, a lantern some way on.
      arms.forEach((a, i) => {
        const [x, z] = a[2], [x1, z1] = a[3], yaw = Math.atan2(x1 - x, z1 - z), F = Frame(b, x, z, yaw); if (i === main || b.chance(.35)) { if (b.free(x, z, 3.4, 3)) { F.put('root_arch', 0, 0, 0, b.rand(.95, 1.12)); if (b.chance(.6)) F.add('root_curtain', b.pick([-1.5, 1.4]), 0, 0, .37, 4.95); F.crook(4.9, 2.6, PI, 1); F.hold(0, 5, 2); F.hold(0, -5, 2); } }
        else if (b.chance(.55)) { const p = a[1], q = a[2], t = Math.atan2(q[0] - p[0], q[1] - p[1]); Frame(b, p[0], p[1], t).crook(3.1, 0, PI, b.rand(.95, 1.1)); }
      });
      // Over a road that crosses the block, one gate, wide enough for it.
      for (const r of b.roads) if (b.chance(.5)) { const t = b.rand(30, 98), v = (r.axis === 'z' ? b.z0 : b.x0) + t, e = r.c(v) - (r.axis === 'z' ? b.x0 : b.z0), g = r.half > 4 ? 1.75 : 1.15; if (e < 8 || e > 120 || v < r.from || v > r.to) continue; const x = r.axis === 'z' ? e : t, z = r.axis === 'z' ? t : e; if (P.LANDMARKS.some(m => hypot(m.x - b.x0 - x, m.z - b.z0 - z) < m.r + 9)) continue; b.add('root_arch', x, z, r.axis === 'z' ? 0 : HALF, g); b.reserve(x, z, 4.6 * g); }

      // Two small things to come upon, and the litter of what fell: rubble in heaps, stones, bones, soil bound by rootlets.
      for (let i = 0, n = 0; i < 22 && n < 2; i++) { const x = b.rand(8, 120), z = b.rand(8, 120), w = way(arms, x, z); if (w < 4 || w > 15 || hypot(x - c.x, z - c.z) < R + 5 || !b.free(x, z, 2.4)) continue; let d = [0, 1]; for (const a of arms) for (const p of a) if (hypot(p[0] - x, p[1] - z) < w + 9) d = [p[0] - x, p[1] - z]; FINDS[(k + n * 2 + (b.rnd() * 2 | 0)) % 6](Frame(b, x, z, Math.atan2(d[0], d[1]), 1, true)); n++; }
      for (let i = b.chance(.6) ? 3 : 0; i--;) { const x = b.rand(8, 120), z = b.rand(8, 120); if (way(arms, x, z) < 7 || !b.free(x, z, 3)) continue; b.put('cave_rock_b', x, z, b.rnd() * 6, b.rand(.8, 1.3), -.25, b.rand(-.1, .1)); for (let m = 0; m < 4; m++) { const a = m * 1.7 + x, r = b.rand(2.2, 4); b.put('cave_rock_a', x + sin(a) * r, z + cos(a) * r, a * 3, b.rand(.6, 1.1), -.12); } b.paint('silt', x, z, 5, .5, .9); }
      for (let i = 0; i < 9; i++) { const x = b.rand(4, 124), z = b.rand(4, 124), w = way(arms, x, z); if (w > 2.6) b.put('root_mat', x, z, b.rnd() * 6, b.rand(.8, 1.35), -.03); }
      for (let i = 0; i < 5; i++) { const x = b.rand(4, 124), z = b.rand(4, 124); if (way(arms, x, z) > 2 && noise((b.x0 + x) / 40, (b.z0 + z) / 40, SALT + 9, s) > .45) for (let m = 0; m < 2; m++) b.put('fungi_pale', x + b.rand(-1.4, 1.4), z + b.rand(-1.4, 1.4), m * 3, b.rand(.7, 1.5)); }
      for (let i = 0; i < 4; i++) b.put('bones_loose', b.rand(4, 124), b.rand(4, 124), b.rnd() * 6, b.rand(.8, 1.2));
      for (let i = 0; i < 9; i++) { const x = b.rand(6, 122), z = b.rand(6, 122); if (b.free(x, z, 1.5)) b.grave(x, z); }
      if (b.chance(.16)) { const p = arms[(main + 2) % 4][3]; b.loot(b.pick(['ammo', 'med', 'cells']), p[0], p[1]); }
    }
  });

  /* ================================================================ the ones that go all the way */
  // In every root forest a few roots stand that one steers by: from the vault to the ground in one piece, two hundred
  // metres. What people left between their feet differs.
  const BENEATH = [
    f => { f.add('wax_mound_a', 0, 0, 1, 1.1); f.add('candle_bank', .4, 3.1, 0, 1.2); f.add('candle_drift', -4.4, 1.6, .5, 1); f.add('candle_drift', 4.6, 1, 2, 1); for (let i = 0; i < 7; i++) { const a = i * .9 + .4; f.add('wax_figure_' + 'abc'[i % 3], sin(a) * 6.3, cos(a) * 6.3, a + PI, 1.05); } f.lamp(0, 2.6, 2.6, 0, 2, { reach: 22, power: 1.4 }); f.paint('wax', 0, 0, 8, .9, .5); f.paint('silt', 0, 0, 15, .5, .6); },
    f => { f.add('root_cage', 0, 0, .3, 1.25); f.add('skull', .08, .24, .3, 1.3, 2.2); f.add('glow_veil', 0, 0, 0, 1.15, 29); f.lamp(0, 6, 0, [.35, .95, .85], 2, { reach: 22, power: 1.2 }); for (let i = 0; i < 8; i++) { const a = i * .8, r = 3 + (i * 7 % 5) * .8; f.add('fungi_pale', sin(a) * r, cos(a) * r, i, 1 + (i % 4) * .25); } f.add('candles_many', 1.4, 2.2, 0, 1); f.lamp(1.4, .9, 2.5, 0, 1, { reach: 8, power: .9 }); f.paint('silt', 0, 0, 9, .9, .5); f.paint('wet', -2, 2, 5, .7, .8); },
    f => { f.add('root_car', 0, 0, .8, 1.1); f.add('candle_drift', 3.2, 3, .6, .9); f.add('candles_many', -1.4, 3.4, 0, 1.1); f.add('cave_rock_b', -4.6, -4, 1, 1, -.2); f.add('cave_rock_a', -6, -1.6, 2, 1, -.1); f.lamp(1.8, 1.4, 3.2, 0, 2, { reach: 16, power: 1.2 }); f.paint('silt', 0, 0, 10, .6, .6); f.paint('wax', 2.4, 3, 2.6, .8, .5); }
  ];
  P.REGIONS.forEach((g, i) => {
    if (g[2] !== 'roots') return; let made = 0;
    for (let k = 0; k < 14 && made < 3; k++) {
      const a = hash(i, k, SALT + 21, 3) * TAU, r = 60 + 330 * hash(i, k, SALT + 22, 3), x = Math.round(g[0] + sin(a) * r), z = Math.round(g[1] + cos(a) * r);
      if (P.landAt(x, z) !== 'roots' || P.edge(x, z) < 130 || hypot(x, z) < 380 || P.ROADS.some(q => P.toRoad(q, x, z) < 24) || P.LANDMARKS.some(m => hypot(m.x - x, m.z - z) < m.r + (m.id.startsWith('taproot') ? 190 : 30))) continue;
      const kind = (i + made++) % 3, yaw = a * 3;
      P.landmark({ id: 'taproot:' + i + ':' + k, quiet: true, x, z, r: 16, build(f) { f.add('root_pillar', 0, 0, yaw, 1, -.3); f.paint('loam', 0, 0, 30, .22, .7); BENEATH[kind](f); for (let m = 0; m < 5; m++) f.grave(sin(m * 1.3 + 1) * 13.5, cos(m * 1.3 + 1) * 13.5); } });
    }
  });
  return P;
});
