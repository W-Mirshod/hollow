// The Hollow: the Streets of Skulls, and every bone of The Hollow Heart. A dead city laid out by hands that never stopped:
// streets, courts and arcades of long bones and skulls, laid as the quarrymen of Paris and the woodcarver of Sedlec did.
// Built by scripts/abyss/build/skulls.mjs. Design: docs/ABYSS.md.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';

  /* ---------------------------------------------------------------- the parts */
  // What the whole country uses.
  P.part('skull', { size: [.17, .2, .22], far: 60 });
  P.part('skull_heap', { size: [1.6, .8, 1.5], solid: { r: .62, h: .7 }, far: 130 });
  P.part('skull_wall', { size: [4, 2.6, 1], solid: { hx: 2, hz: .35, h: 2.6 }, far: 220 });
  P.part('skull_wall_low', { size: [4, 1.2, 1], solid: { hx: 2, hz: .35, h: 1.2 }, far: 160 });
  P.part('skull_pillar', { size: [1.1, 3.4, 1.1], solid: { r: .46, h: 3.4 }, far: 200 });
  P.part('skull_arch', { size: [6.4, 6, 1.6], solid: [{ x: -2.6, hx: .56, hz: .54, h: 5 }, { x: 2.6, hx: .56, hz: .54, h: 5 }, { hx: 2.1, hz: .5, y0: 4.7, h: 5.8 }], far: 260 });
  P.part('femur_stack', { size: [3, 1.6, 1.15], solid: { hx: 1.3, hz: .38, h: 1.45 }, far: 140 });
  P.part('bone_heap', { size: [2.4, .8, 2.2], solid: { r: .85, h: .6 }, far: 130 });
  P.part('bones_loose', { size: [1.6, .24, 1.4], far: 60, keep: .5 });
  P.part('rib_small', { size: [2.6, 4.4, 1.25], solid: { r: .32, h: 4 }, far: 200 });
  P.part('rib_great', { size: [12, 22, 5.4], solid: { x: -.2, hx: .8, hz: 1.2, h: 9 }, far: 420 });
  P.part('vertebra', { size: [2.8, 2.4, 2.9], solid: { hx: .95, hz: 1.15, h: 2 }, far: 180 });
  P.part('niche_shrine', { size: [1.6, 2.6, .9], solid: { hx: .78, hz: .38, h: 2.4 }, far: 200 });
  P.part('bone_lamp', { size: [.5, 2.4, .5], solid: { r: .16, h: 2.3 }, far: 150 });

  // The city itself.
  P.part('bone_house', { size: [7.6, 7.2, 5.8], solid: { hx: 3.75, hz: 2.65, h: 6.2 }, far: 270 });                 // somebody still has a light on
  P.part('bone_tower', { size: [5.4, 15.5, 5.4], solid: { r: 2.5, h: 15 }, far: 430 });                              // a fire in its lantern
  P.part('bone_tomb', { size: [4.8, 5, 2.4], solid: { hx: 2.3, hz: .95, h: 4.6 }, far: 250 });
  P.part('skull_arcade', { size: [8, 4.8, 1.1], solid: [-3.55, 0, 3.55].map(x => ({ x, hx: .4, hz: .42, h: 4.4 })), far: 230 });
  P.part('femur_stair', { size: [3, 4, 5.9], solid: [{ z: 2.1, hx: 1.42, hz: .7, h: .9 }, { z: .7, hx: 1.42, hz: .7, h: 1.8 }, { z: -.7, hx: 1.42, hz: .7, h: 2.7 }, { z: -1.95, hx: 1.42, hz: .6, h: 3.6 }], far: 220 });
  P.part('skull_chandelier', { size: [2.8, 4.1, 2.8], far: 220, hangs: true, keep: 0 });                               // its origin is its hook
  P.part('skull_pyramid', { size: [4.5, 5.1, 4.6], solid: { hx: 2.1, hz: 2.1, h: 4 }, far: 280 });
  P.part('corner_shrine', { size: [1.5, 4.4, 1.5], solid: { hx: .6, hz: .6, h: 4 }, far: 230 });                      // a light to either side: +z and +x
  P.part('bone_wall_high', { size: [8, 5.3, 1.3], solid: { hx: 4, hz: .5, h: 5 }, far: 240 });
  P.part('bone_wall_lit', { size: [8, 5.3, 1.6], solid: { hx: 4, hz: .5, h: 5 }, far: 240 });

  /* ---------------------------------------------------------------- laying a block */
  const PI = Math.PI, HALF = PI / 2, { sin, cos, abs, min, max, floor, ceil } = Math;
  // A block's tools in the composition's own frame: u, v from -64 to 64 round the block's middle, turned by quarter turns and
  // mirrored, so that no two streets are laid alike. Whatever is long is tried along its whole length, not as one great disc:
  // walls stand shoulder to shoulder and still nothing stands on a road, an artery or a neighbour.
  function frame(b, turn, flip, lamps, fronts) {
    const c = [1, 0, -1, 0][turn], n = [0, 1, 0, -1][turn], m = flip ? -1 : 1;
    const X = (u, v) => 64 + u * m * c + v * n, Z = (u, v) => 64 - u * m * n + v * c, Y = a => a * m + turn * HALF, R = a => (flip ? PI - a : a) + turn * HALF;
    const fits = (name, x, z, yaw, s) => { const [w, , d] = P.PARTS.get(name).size, hw = w / 2 * s, r = min(hw, max(.55, d / 2 * s)), k = max(1, ceil(hw / r - .02)), step = k > 1 ? (hw - r) * 2 / (k - 1) : 0, l = []; for (let i = 0; i < k; i++) { const o = k > 1 ? -hw + r + step * i : 0; l.push([x + cos(yaw) * o, z - sin(yaw) * o, r]); } return l; };
    const lay = (name, x, z, yaw, s, y, tx, tz) => {
      if (x < 0 || z < 0 || x >= 128 || z >= 128) return false; const l = fits(name, x, z, yaw, s);
      for (const [a, e, r] of l) if (!b.free(a, e, r * .88, .5)) return false; for (const [a, e, r] of l) b.reserve(a, e, r * .95); b.add(name, x, z, yaw, s, y, tx, tz); const [w, , d] = P.PARTS.get(name).size; if (w > 1.4) fronts.push([x, z, yaw, w / 2 * s, d / 2 * s]); return true;
    };
    return {
      X, Z,
      set: (name, u, v, a = 0, s = 1, y = 0, tx = 0, tz = 0) => lay(name, X(u, v), Z(u, v), Y(a), s, y, tx, tz),
      put: (name, u, v, a = 0, s = 1, y = 0, tx = 0, tz = 0) => b.put(name, X(u, v), Z(u, v), Y(a), s, y, tx, tz),
      add: (name, u, v, a = 0, s = 1, y = 0, tx = 0, tz = 0) => b.add(name, X(u, v), Z(u, v), Y(a), s, y, tx, tz),
      // (a rib comes over toward its own +x, whichever way the block is turned)
      rib: (name, u, v, a = 0, s = 1) => b.put(name, X(u, v), Z(u, v), R(a), s),
      free: (u, v, r) => b.free(X(u, v), Z(u, v), r), lamp: (u, y, v, reach = 12, power = 1) => { lamps.push([X(u, v), y, Z(u, v), reach, power]); }, dim: n => lamps.length >= n,
      grave: (u, v) => b.grave(X(u, v), Z(u, v)), loot: (k, u, v) => b.loot(k, X(u, v), Z(u, v)),
      paint: (ch, u, v, r, k, soft) => b.paint(ch, X(u, v), Z(u, v), r, k, soft), strip: (ch, u, v, u1, v1, h, k, soft) => b.strip(ch, X(u, v), Z(u, v), X(u1, v1), Z(u1, v1), h, k, soft)
    };
  }

  // The block's real lights, at most n of them: while there are too many, the weaker of the two that stand closest together goes.
  function burn(b, lamps, n) {
    while (lamps.length > n) {
      let best = 1e9, out = 0;
      for (let i = 0; i < lamps.length; i++) for (let j = 0; j < i; j++) { const p = lamps[i], q = lamps[j], d = (p[0] - q[0]) ** 2 + (p[2] - q[2]) ** 2; if (d < best) { best = d; out = p[3] * p[4] < q[3] * q[4] ? i : j; } }
      lamps.splice(out, 1);
    }
    for (const [x, y, z, reach, power] of lamps) b.lamp(x, y, z, 0, 1, { reach, power });
  }

  // What has fallen gathers where nobody walks: small bones and a few candles at the feet of the fronts, the middle left bare.
  const FALLEN = ['bones_loose', 'bones_loose', 'skull', 'skull', 'skull', 'skull_heap', 'candles_few', 'candles_few'];
  function drift(b, fronts, n) {
    for (let k = 0; k < n * 2 && n > 0 && fronts.length; k++) {
      const [x, z, yaw, hw, hd] = b.pick(fronts), o = b.rand(-hw, hw), d = hd + b.rand(.35, 1.5), px = x + sin(yaw) * d + cos(yaw) * o, pz = z + cos(yaw) * d - sin(yaw) * o;
      if (px > 1 && pz > 1 && px < 127 && pz < 127 && b.put(b.pick(FALLEN), px, pz, b.rnd() * 6, b.rand(.75, 1.15))) { n--; b.paint('bone', px, pz, 1.5, .7, .8); }
    }
  }

  // A side of a street from v0 to v1 at u, its fronts looking `a`: a wish list of what it is made of, gone through piece by piece.
  const LONG = { house: 7.9, high: 8, lit: 8, wall: 4, low: 4, arcade: 8.1, tomb: 5, arch: 6.5, gap: 6, way: 6.4, stack: 3.4, heap: 3 }, GROW = { house: .32, high: .2, lit: .15, tomb: .3, arch: 0, wall: .1 };
  function side(b, f, u, v0, v1, a, list) {
    const back = a > 0 ? -1 : 1; let v = v0, k = floor(b.rnd() * list.length), tries = 0;          // (back: away from the street)
    while (v < v1 - 2 && tries++ < 60) {
      const what = list[k++ % list.length], s = what === 'arch' ? 1.32 : 1 + b.rnd() * (GROW[what] || 0), l = LONG[what] * s, m = v + l / 2, y = (b.rnd() - .5) * .05; if (v + l > v1 + 1.5) { if (tries % list.length === 0) v += 2; continue; }
      if (what === 'house') { const away = b.chance(.3); if (f.set('bone_house', u + back * 2.5 * s, m, a + y + PI * away, s)) { if (!away && !f.dim(9)) f.lamp(u - back * 1.2, 2, m - sin(a) * 1.5, 9, .9); if (b.chance(.4)) f.set('niche_shrine', u - back * .9, m + l / 2, a); } }
      else if (what === 'high' || what === 'lit') { if (f.set(what === 'lit' ? 'bone_wall_lit' : 'bone_wall_high', u + back * b.rnd() * .8, m, a + (what === 'high' && b.chance(.5) ? PI : 0), s) && what === 'lit' && !f.dim(11)) f.lamp(u - back * 1.5, 2.6, m, 11, 1); }
      else if (what === 'wall' || what === 'low') f.set(what === 'wall' ? 'skull_wall' : 'skull_wall_low', u, m, a + (b.chance(.5) ? PI : 0) + y, s);
      else if (what === 'arcade') f.set('skull_arcade', u, m, a);
      else if (what === 'tomb') f.set('bone_tomb', u + back * .8, m, a, s);
      else if (what === 'arch') { f.set('skull_arch', u, m, a, s); f.strip('bone', u - back * 4, m, u + back * 16, m, 2.6, .85, .7); f.grave(u + back * 5, m); }
      else if (what === 'stack') f.set('femur_stack', u + back * .3, m, a + y * 4);
      else if (what === 'heap') f.put(b.chance(.5) ? 'skull_heap' : 'bone_heap', u + back, m, b.rnd() * 6, .9 + b.rnd() * .7);
      else { f.put('bones_loose', u + b.rand(-1, 1), m, b.rnd() * 6); f.grave(u + back * 2, m); }
      v += l;
    }
  }
  // Candles at the foot of something: a bank, a carpet of small ones, a few. Light where most of them stand.
  function lights(b, f, u, v, a, n = 1, lamp = 0) {
    const w = b.rnd(); if (n > 1 && w < .6) f.set('candle_bank', u, v, a); else if (w < .75) f.put('candles_many', u, v, b.rnd() * 6); else f.put('candles_few', u, v, b.rnd() * 6);
    for (let k = 0; k < n; k++) f.put(b.pick(['candles_few', 'candles_many', 'candle_tall', 'candles_few']), u + b.rand(-2, 2), v + b.rand(-2, 2), b.rnd() * 6, b.rand(.85, 1.15));
    f.paint('wax', u, v, 1.6 + n * .5, .85, .7); if (lamp) f.lamp(u + sin(a) * .8, 1, v + cos(a) * .8, lamp, 1.1);
  }
  const strew = (b, f, n, lo = -60, hi = 60) => { for (let k = 0; k < n; k++) { const u = b.rand(lo, hi), v = b.rand(-60, 60), w = b.rnd(); f.put(w < .62 ? 'bones_loose' : w < .8 ? 'skull' : w < .92 ? 'skull_heap' : 'bone_heap', u, v, b.rnd() * 6, w < .62 ? b.rand(.8, 1.3) : w < .8 ? 1.1 : b.rand(.7, 1.15)); f.paint('bone', u, v, 2.4, .8, .8); } };
  const corner = (b, f, u, v, a) => { if (f.set('corner_shrine', u, v, a)) f.lamp(u + sin(a) * 1.4 + cos(a) * 1.4, 1.7, v + cos(a) * 1.4 - sin(a) * 1.4, 13, 1.1); };
  const shrine = (b, f, u, v, a, reach = 12) => { if (!f.set('niche_shrine', u, v, a)) return false; f.lamp(u + sin(a) * .9, 1.3, v + cos(a) * .9, reach, 1.1); f.put('candles_few', u + cos(a) * 1.3 + sin(a) * .5, v - sin(a) * 1.3 + cos(a) * .5, b.rnd() * 6); return true; };
  // A light hanging from the vault, `y` metres up: chain and all.
  const hang = (b, f, u, v, y = 6.2) => { f.add('skull_chandelier', u, v, b.rnd() * 6, 1.25, y); f.add('chain_long', u, v, b.rnd() * 6, 1, y - .1); f.lamp(u, max(1, y - 3), v, 17, 1.2); };

  /* ---------------------------------------------------------------- what a block can be */
  // One street runs north and south through the middle of every block, for kilometres, and here and there another crosses it.
  // What a block is, is what the street meets half way.
  const RICH = [['house', 'high', 'arch', 'house', 'tomb'], ['high', 'house', 'lit', 'arcade', 'house'], ['house', 'house', 'arch', 'wall', 'high'], ['arcade', 'high', 'tomb', 'house', 'way'], ['lit', 'house', 'way', 'high', 'house']], POOR = [['wall', 'house', 'gap', 'low', 'heap'], ['high', 'gap', 'stack', 'wall', 'arch'], ['low', 'tomb', 'way', 'wall', 'heap'], ['house', 'gap', 'wall', 'way', 'high']];
  function street(b, f, spans, rich = .7, at = 7.2) {
    for (const [v0, v1] of spans) for (const e of [-1, 1]) side(b, f, e * at, v0, v1, -e * HALF, b.pick(b.chance(rich) ? RICH : POOR));
    for (const [v0, v1] of spans) { f.strip('bone', 0, v0, 0, v1, at - 1.4, .8, .7); for (let v = v0 + b.rand(4, 12); v < v1 - 3; v += b.rand(15, 26)) { const e = b.chance(.5) ? 1 : -1; if (b.chance(.55)) shrine(b, f, e * (at - 1.9), v, -e * HALF); else lights(b, f, e * (at - 2.2), v, -e * HALF, 1, 9); f.grave(-e * 2.4, v + 3); } }
  }
  const ends = [[-63, -30], [30, 63]];
  const PLACES = [
    // Two streets cross under a chandelier; a shrine on each corner looks both ways.
    function crossroads(b, f, g) {
      for (const [u, v, a] of [[-8, -8, 0], [8, -8, -HALF], [8, 8, PI], [-8, 8, HALF]]) if (b.chance(.9)) corner(b, f, u, v, a);
      hang(b, f, 0, 0, 7.4); f.paint('flags', 0, 0, 10, .85, .4); street(b, f, [[-63, -10.6], [10.6, 63]], .85); for (const e of [-1, 1]) side(b, g, e * 7.2, e * (b.chance(.5) ? 1 : -1) > 0 ? 10.6 : -44, e * 1 > 0 ? 44 : -10.6, -e * HALF, b.pick(RICH)); side(b, g, 7.2, -40, -10.6, -HALF, b.pick(POOR)); side(b, g, -7.2, 10.6, 40, HALF, b.pick(POOR)); g.strip('bone', 0, -60, 0, 60, 5, .75, .7);
      const [u, v] = b.pick([[32, 32], [-32, 32], [-32, -32], [32, -32]]); if (b.chance(.6)) { f.set('bone_tower', u, v, u > 0 ? -HALF : HALF, 1.2); f.lamp(u, 7.8, v, 24, 1.5); } else { f.set('skull_pyramid', u, v, u > 0 ? -HALF : HALF, 1.7); f.lamp(u - Math.sign(u) * 6, 1.8, v, 14); } f.rib('rib_great', -u, v, u > 0 ? 0 : PI, b.rand(.8, 1.05)); f.rib('rib_great', -u * 1.05, v + 12, (u > 0 ? 0 : PI) + .2, b.rand(.7, .95));
      f.grave(3, 3); f.grave(-18, 2); f.grave(20, -2); f.grave(u, -v); strew(b, f, 14); f.loot(b.pick(['ammo', 'med']), 5.4, 4.6);
    },
    // An ossuary square: bells of skulls in an empty court, arcades round it, a tower with a fire in its head at one corner.
    function square(b, f, g) {
      const R = 25, big = b.chance(.55); f.paint('flags', 0, 0, 25, .85, .25); f.paint('bone', 0, 0, 38, .6, .8); street(b, f, [[-63, -R - 6], [R + 6, 63]]);
      for (const [q, m] of [[f, 0], [g, 1]]) for (const e of [-1, 1]) for (const [v0, v1] of [[-R, -5.5], [5.5, R]]) side(b, q, e * R, v0, v1, -e * HALF, m ? b.pick([['high', 'arcade'], ['arcade', 'tomb']]) : e > 0 ? ['arcade'] : b.pick([['house', 'high', 'wall'], ['lit', 'house', 'arch']]));
      f.set('bone_tower', R + 4, -R - 4, -HALF, 1.35); f.lamp(R + 4, 8, -R - 4, 24, 1.7); if (big) { f.set('skull_pyramid', 0, 0, 0, 2.1); f.lamp(0, 2.2, 6.6, 17, 1.3); lights(b, f, 3, 7, 0, 3); lights(b, f, -3.4, 6.8, 0, 3); }
      for (const [u, v] of [[-13, -12], [13, -12], [13, 13], [-13, 13]]) if (b.chance(.85)) { const a = u < 0 ? HALF : -HALF; if (f.set('skull_pyramid', u * (big ? 1.12 : 1), v * (big ? 1.12 : 1), a, big ? 1 : b.rand(1.15, 1.45))) f.lamp(u + (u < 0 ? 4.4 : -4.4), 1.5, v, 11, 1); }
      if (!big) { hang(b, f, 0, 0, 8); f.set('wax_mound_a', 0, 0, b.rnd() * 6, .8); } for (let k = 0; k < 6; k++) f.put('bone_lamp', b.rand(-20, 20), b.rand(-20, 20), b.rnd() * 6);
      for (const [u, v] of [[0, -19], [18, 2], [-18, 4], [4, 19], [-6, -6], [46, 10], [-46, -12], [2, 46]]) f.grave(u, v); strew(b, f, 14); f.loot(b.pick(['ammo', 'cells']), 0, -21);
    },
    // A street that came down: what is left of its fronts stands over hills of what they were made of. One shrine still burns.
    function collapsed(b, f) {
      f.strip('bone', 0, -64, 0, 64, 15, .95, .6); f.strip('ash', 8, -40, 13, 30, 5, .4); street(b, f, [[-63, -44], [44, 63]], .5);
      for (const e of [-1, 1]) for (let v = -42; v < 42; v += 7.4) { const w = b.rnd(), u = e * (9 + b.rand(-1.5, 2)), a = -e * HALF; if (w < .32) f.set(b.pick(['bone_wall_high', 'bone_wall_lit', 'bone_wall_high']), u + e * 1.5, v + 3.7, a + b.rand(-.2, .2), 1.1, -b.rand(0, 1.3), b.rand(-.14, .14), b.rand(-.13, .13)); else if (w < .55) f.set('bone_house', u + e * 4, v + 3.7, a + b.rand(-.35, .35), 1.15, -b.rand(.6, 3), b.rand(-.16, .16), b.rand(-.18, .18)); else if (w < .68) f.set('skull_arcade', u + e, v + 4, a + b.rand(-.2, .2), 1, -b.rand(.2, 1.6), b.rand(-.2, .2), b.rand(-.05, .05)); for (let k = w < .68 ? 1 : 4; k > 0; k--) f.put(b.pick(['bone_heap', 'skull_heap', 'bone_heap', 'bone_heap']), u + b.rand(-3.6, 6) * e, v + b.rand(0, 7), b.rnd() * 6, b.rand(1.2, 2.9), -.06); }
      for (let k = 0; k < 6; k++) { const u = b.rand(-9, 9), v = b.rand(-40, 40); if (k < 2 ? f.set('column_fallen', u, v, b.rnd() * 6) : f.put('skull_pillar', u, v, b.rnd() * 6, 1.4, -b.rand(.8, 2.6), b.rand(-.16, .16), b.rand(-.16, .16))) f.grave(u + 2.6, v); }
      const v = b.rand(-20, 20), e = b.chance(.5) ? 1 : -1; if (shrine(b, f, e * 5.6, v, -e * HALF, 15)) { lights(b, f, e * 4.4, v + 3, -e * HALF, 3); lights(b, f, e * 4.6, v - 3, -e * HALF, 2); f.put('wax_figure_a', e * 3.4, v + .4, e * HALF); }
      for (const [q, r] of [[-1, .9], [1, 1.05]]) for (let k = 0; k < 3; k++) f.rib('rib_great', q * (22 + k * 3), -28 + k * 15 + b.rand(-3, 3), (q > 0 ? PI : 0) + b.rand(-.3, .3), r - k * .16); f.set('bone_tomb', -34, -v, HALF, 1.4); f.lamp(-30.6, 1.5, -v, 12);
      for (const [q, w] of [[0, -30], [2, 12], [-3, 34], [24, 0], [-22, 18], [40, -40], [-44, 40]]) f.grave(q, w); strew(b, f, 24, -34, 34); f.loot('med', -30, -v + 2);
    },
    // One long wall, nothing before it, and in it one lit window. Whoever goes to look finds a row of the dead who did the same.
    function longWall(b, f) {
      const at = b.pick([-28, -12, 12, 28]), s = 1.3, l = 8 * s; f.paint('silt', -20, 0, 44, .85, .9); f.strip('bone', 1, -64, 1, 64, 4, .85, .7);
      for (let v = -62; v < 58; v += l) { const m = v + l / 2, here = abs(m - at) < l / 2; if (!here && b.chance(.12)) { f.set('skull_arch', 9.5, m, -HALF, 1.5); f.grave(14, m); continue; } f.set(here ? 'bone_wall_lit' : 'bone_wall_high', 9.5, m, -HALF, s); if (here) { f.lamp(6.4, 3.2, m, 20, 1.5); f.paint('wax', 6.6, m, 4, .85, .6); lights(b, f, 6.4, m - 2.4, -HALF, 2); lights(b, f, 6.6, m + 3, -HALF, 2); for (let k = 0; k < 6; k++) f.put('wax_figure_' + b.pick(['a', 'b', 'c']), 2.6 + b.rand(-1, 1), m - 5 + k * 2 + b.rand(-.4, .4), HALF + b.rand(-.25, .25)); } }
      for (let v = -58; v < 62; v += 9.5) if (b.chance(.88)) f.put('skull_pillar', -13, v, b.rnd() * 6, b.rand(1.1, 1.5), 0, b.rand(-.03, .03), b.rand(-.03, .03)); shrine(b, f, -11, -at, HALF);
      for (let k = 0; k < 3; k++) f.rib('rib_great', -40 - k * 4, -34 + k * 26 + b.rand(-6, 6), b.rand(-.3, .3), b.rand(.8, 1.15)); f.put('vertebra', -30, b.rand(-30, 30), b.rnd() * 6, 1.3); f.put('vertebra', -36, b.rand(-30, 30), b.rnd() * 6, 1.1);
      side(b, f, 28, -50, 50, -HALF, b.pick(POOR)); f.lamp(24, 2, b.rand(-20, 20), 11); for (const [u, v] of [[0, -40], [-2, 6], [0, 40], [-20, -20], [-22, 24], [-46, 0], [18, -20], [20, 26]]) f.grave(u, v); strew(b, f, 16, -40, 6); f.loot('cells', 7, at + 9);
    },
    // Off the street a walk of pillars under great ribs, up to a tomb whose steps are all candles.
    function avenue(b, f) {
      street(b, f, [[-63, -13], [13, 63]]); side(b, f, 7.2, -13, 13, -HALF, ['house', 'arch', 'high']); f.strip('flags', -5, 0, -50, 0, 6, .9, .5); corner(b, f, -7.6, -10.4, 0); corner(b, f, -7.6, 10.4, HALF);
      for (let k = 0; k < 5; k++) for (const e of [-1, 1]) { f.put('skull_pillar', -14 - k * 7, e * 6.6, b.rnd() * 6, 1.45); if (k < 4 && b.chance(.6)) lights(b, f, -17.5 - k * 7, e * 5.6, 0, 1, k % 2 ? 0 : 10); }
      for (let k = 0; k < 3; k++) for (const e of [-1, 1]) f.rib('rib_great', -17.5 - k * 13, e * 13.5, e > 0 ? HALF : -HALF, b.rand(.88, 1.02)); if (f.set('bone_tomb', -56, 0, HALF, 2.1)) { f.lamp(-50.4, 2.6, 0, 22, 1.6); for (const [u, v] of [[-51, 4], [-51.2, -4.2], [-48, 3], [-48.4, -3.2]]) lights(b, f, u, v, HALF, 2); f.set('wax_mound_a', -54, 10, .3); f.put('statue_hood_a', -51, -8, HALF); f.put('statue_hood_b', -51, 7, HALF); }
      f.set('skull_pyramid', 36, b.rand(-20, 20), HALF, 1.5); f.lamp(42, 1.6, 0, 11); for (const [u, v] of [[0, -30], [-22, 0], [0, 40], [-38, 2], [18, -8], [40, 24], [-42, -30], [-40, 36]]) f.grave(u, v); strew(b, f, 16); f.loot('ammo', -47.5, .6);
    },
    // Stairs round a tower, some facing one another, that lead up to nothing; somebody carried a candle to the top of each.
    function stairs(b, f) {
      const U = -27; street(b, f, ends); side(b, f, 7.2, -30, 30, -HALF, b.pick(RICH)); f.paint('flags', U, 0, 22, .8, .5); f.set('bone_tower', U, 0, HALF, 1.5); f.lamp(U, 8, 0, 24, 1.7); f.lamp(U + 5.4, 1.6, 0, 13); lights(b, f, U + 5, 4, HALF, 3); lights(b, f, U + 5.4, -4, HALF, 2);
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28 + .5, r = 13.5 + (k % 2) * 6, s = b.rand(1, 1.8), u = U + sin(a) * r, v = cos(a) * r; if (f.set('femur_stair', u, v, a + b.rand(-.25, .25) + (b.chance(.6) ? PI : 0), s)) { if (k % 2) f.lamp(u, 1.6, v, 10); f.put('candles_many', u + cos(a) * 2.6 * s, v - sin(a) * 2.6 * s, 0); } }
      f.rib('rib_great', 34, b.rand(-24, 24), b.rand(-.5, .5), 1.05); for (const e of [-1, 1]) if (b.chance(.8)) side(b, f, 28, e > 0 ? 8 : -46, e > 0 ? 46 : -8, HALF, b.pick(POOR));
      for (const [u, v] of [[0, 8], [-14, 9], [-16, -8], [30, 0], [-40, 14], [0, 34], [0, -34]]) f.grave(u, v); strew(b, f, 20); f.loot(b.pick(['ammo', 'med', 'cells']), U + 4, 5.6);
    },
    // The ribs of something larger than the streets, and the street led through them: a nave a hundred metres long.
    function ribs(b, f) {
      f.strip('bone', 0, -64, 0, 64, 8, .95, .6); for (let v = -57; v <= 58; v += 12.6) for (const e of [-1, 1]) if (b.chance(.9)) f.rib('rib_great', e * 14, v + b.rand(-.8, .8), (e > 0 ? PI : 0) + b.rand(-.08, .08), b.rand(.95, 1.16) - abs(v) * .003);
      for (let v = -58; v < 60; v += 5) if (b.chance(.6)) f.put('vertebra', 8.8 + b.rand(-.5, .5), v, b.rand(-.2, .2), b.rand(.8, 1.15), -.15, b.rand(-.1, .1), b.rand(-.3, .3));
      for (const v of [-40, -10, 18, 46]) { if (shrine(b, f, -9.4, v + 3, HALF, 13)) lights(b, f, -7.6, v - 1.5, HALF, 2); } hang(b, f, 0, b.rand(-6, 6), 9);
      for (const e of [-1, 1]) side(b, f, e * 22, -58, 58, e * (b.chance(.5) ? 1 : -1) * HALF, b.pick([['high', 'gap', 'gap', 'heap', 'house'], ['way', 'house', 'gap', 'gap', 'stack', 'wall']])); f.set('skull_pyramid', 44, 6, -HALF, 1.6); f.lamp(38, 1.8, 6, 14, 1.1);
      for (const [u, v] of [[0, -40], [2, -14], [0, 24], [-2, 48], [30, 4], [-30, -10], [42, 32], [-44, 30]]) f.grave(u, v); strew(b, f, 20, -34, 34); f.loot('med', -8, -30);
    },
    // Houses, back to back, with lanes between them and a light in every other window. It is the emptiest place of all.
    function quarter(b, f) {
      f.paint('bone', 0, 0, 50, .7, .9); f.strip('bone', 0, -64, 0, 64, 5, .85, .7); let n = 0;
      for (const u of [-37, -11.5, 11.5, 37]) for (let j = 0; j < 11; j++) { const v = -58 + j * 11.2 + (u > 0 ? 4 : 0) + b.rand(-1, 1), a = (u < 0) === (abs(u) < 20) ? HALF : -HALF, w = b.rnd(); if (abs(u) > 20 && (abs(v) > 38 || b.chance(.25))) continue;
        if (w < .62) { const back = b.chance(.25); if (f.set('bone_house', u, v, a + b.rand(-.08, .08) + (back ? PI : 0), b.rand(1, 1.34)) && !back && n++ < 6) f.lamp(u + sin(a) * 4.4, 2, v, 10); } else if (w < .74) f.set('bone_tomb', u, v, a, 1.3); else if (w < .84) f.set('bone_tower', u, v, a, .9); else { f.set('bone_wall_high', u, v, a, 1.15); f.put(b.pick(['bone_heap', 'femur_stack']), u - sin(a) * 4, v, b.rnd() * 6, 1.4); }
        if (b.chance(.35)) f.put(b.pick(['bone_lamp', 'niche_shrine', 'candle_tall', 'statue_hood_b']), u + sin(a) * 5.6, v + 5.6, a); }
      f.put('well_dry', -25, 2, .4); lights(b, f, -23, 4, .6, 3, 13); f.put('wax_figure_c', -23, .4, -1.4); hang(b, f, 0, -3, 8); for (const [u, v] of [[2, -36], [-1, 14], [1, 44], [-24, -14], [25, 10], [24, -24], [-52, 8], [54, -4]]) f.grave(u, v); strew(b, f, 20); f.loot('cells', -26, 5.4);
    }
  ];

  // The Processional before the door: laid by hand, both sides of it, from the Narthex (z 326) to the Heart's own ground
  // (z 128). [what, z], in metres of the world; the ribs stand in pairs so that the street is a nave whose end is the Heart.
  const FRONTS = [
    // west
    [['high', 307], ['house', 298.4], ['arch', 289.4], ['arcade', 280.8], ['tomb', 273.8], ['lit', 267.2], ['house', 258.9], ['arch', 249.6], ['high', 241.2], ['high', 233.3], ['tomb', 226.2], ['wall', 221.5], ['wall', 217.4], ['house', 199.6], ['lit', 191.4], ['arcade', 183.2], ['arch', 174.6], ['tomb', 167.6], ['wall', 162.8], ['wall', 158.7], ['high', 152.4], ['house', 143.6], ['low', 136.5], ['heap', 132.5]],
    // east
    [['high', 307], ['house', 284.4], ['arch', 275.8], ['lit', 267.3], ['tomb', 260.4], ['high', 253.6], ['arcade', 243.2], ['arcade', 235], ['house', 223.8], ['arch', 214.6], ['high', 206], ['wall', 199.8], ['wall', 195.7], ['tomb', 190.9], ['house', 183.4], ['arcade', 163.6], ['lit', 155.3], ['low', 148.6], ['low', 144.4], ['heap', 140.4], ['wall', 135.8], ['heap', 131]]
  ];
  const SHRINES = [[302.8, 285, 270.4, 254, 237.2, 223.2, 204.6, 187.4, 170.6, 156, 147.8], [303, 288.8, 271.4, 257.4, 248, 239, 219, 210.2, 187.8, 178.4, 168.6, 151, 142.4]];
  const PAIRS = [[306, 17.6], [268, 17.6], [230.6, 19], [192, 20.4], [153.4, 22]], EMPTY = [[[215, 205]], [[302.4, 289.6], [178, 168.4]]];     // (the ribs: z, metres from the middle; open ground)
  function processional(b) {
    const e = b.bx < 0 ? -1 : 1, i = e < 0 ? 0 : 1, lamps = [], f = frame(b, 0, false, lamps, []), U = d => e * (d - 64), V = z => z - b.z0 - 64, here = z => z >= b.z0 && z < b.z0 + 128, a = -e * HALF, inside = z => !EMPTY[i].some(([hi, lo]) => z < hi && z > lo);
    for (const [z, d] of PAIRS) if (here(z)) f.rib('rib_great', U(d), V(z), e > 0 ? PI : 0, 1.02 - (d - 17.6) * .01);
    for (const [what, z] of FRONTS[i]) if (here(z)) {
      const v = V(z), D = 12.6 + (b.rnd() - .5) * .5;
      if (what === 'arch') { f.set('skull_arch', U(D + .4), v, a, 1.3); f.strip('bone', U(9), v, U(30), v, 2.6, .9); f.grave(U(17), v); }
      else if (what === 'heap') f.put('bone_heap', U(D - .5), v, b.rnd() * 6, 1.3); else if (what === 'house') f.set('bone_house', U(D + 2.8), v, a, 1.03); else if (what === 'tomb') f.set('bone_tomb', U(D + 1), v, a, 1.06);
      else f.set({ high: 'bone_wall_high', lit: 'bone_wall_lit', wall: 'skull_wall', low: 'skull_wall_low', arcade: 'skull_arcade' }[what], U(D), v, a);
    }
    for (const z of SHRINES[i]) if (here(z)) { f.set('niche_shrine', U(10.3), V(z), a); }
    // the candles: banks and carpets at the foot of the fronts, never on the way itself, and thin where a side street comes in
    f.strip('wax', U(8.4), -64, U(8.4), b.bz === 1 ? 64 : 4, 2, .75, .8);
    for (let z = b.z0 + 1.6, k = 0; z < min(b.z0 + 128, 318); z += 3.15, k++) {
      const v = V(z), side = FRONTS[i].some(([w, q]) => w === 'arch' && abs(q - z) < 3.4), w = b.rnd(), d = 7.5 + b.rand(-.3, .5), open = !inside(z);
      if (side || open && w > .3) { if (w < .5) f.put('candles_few', U(d + .6), v, b.rnd() * 6); continue; }
      if (w < .5) f.set('candle_bank', U(d + .3), v, a + b.rand(-.06, .06), b.rand(.9, 1.08)); else if (w < .78) f.set('candle_drift', U(d + .7), v, a + PI * b.chance(.5), .78); else if (w < .9) f.put('candles_many', U(d), v, b.rnd() * 6, b.rand(1, 1.25)); else f.put('candle_tall', U(d), v, b.rnd() * 6, b.rand(1, 1.3));
      for (let n = 0; n < 2; n++) if (b.chance(.6)) f.put(b.pick(['candle_tall', 'candles_many', 'candles_few', 'candles_few', 'candles_many', 'bone_lamp']), U(b.rand(6.2, 11.4)), v + 1.6 * n, b.rnd() * 6);
      if (k % 4 === (i ? 1 : 3)) f.lamp(U(d - .4), 1.15, v, 13.5, 1.35);
    }
    for (const [z, d, n, q] of i ? [[303.4, 9.2, 'wax_figure_a', .3], [250, 6.7, 'wax_figure_b', 1.3], [172, 6.6, 'wax_figure_c', 1.5]] : [[262.4, 6.6, 'wax_figure_c', 1.4], [213, 6.8, 'wax_figure_a', 1.5], [208.4, 7, 'wax_figure_b', 1.6]]) if (here(z)) f.put(n, U(d), V(z), PI + e * .2 * q);
    // behind the fronts: courts, a lane, a second row that looks over the first, and past it the city falling to pieces
    const court = (z, d, name, s = 1) => here(z) && f.set(name, U(d), V(z), a, s) && f.lamp(U(d - 3.6 * s), 1.4, V(z), 13, 1.1);
    if (i) { for (const [z, k] of [[300, 0], [291.8, 1]]) if (here(z)) f.set('skull_arcade', U(27 + k * .2), V(z), a); court(296, 38, 'skull_pyramid', 1.3); court(239, 24, 'skull_pyramid', 1.05); court(173.4, 30, 'bone_tower', 1.1); }
    else { court(281, 24, 'skull_pyramid', 1.05); court(210, 25, 'bone_tower', 1.15); court(183, 25, 'skull_pyramid', .95); }
    const tower = i ? 173.4 : 210; if (here(tower)) f.lamp(U(i ? 30 : 25), 7.6, V(tower), 24, 1.6);
    side(b, f, U(34), -62, b.bz === 1 ? 62 : 58, a, i ? ['house', 'gap', 'wall', 'high', 'gap', 'tomb'] : ['wall', 'house', 'gap', 'arcade', 'gap', 'heap']); side(b, f, U(58), -58, 60, a, ['gap', 'high', 'gap', 'gap', 'house', 'heap', 'gap']);
    for (let k = 0; k < 5; k++) { const d = b.rand(68, 118), v = b.rand(-50, 50); if (k < 2) { if (f.set('bone_house', U(d), v, a + b.rand(-.4, .4), 1, -b.rand(0, 1), 0, b.rand(-.05, .05))) f.lamp(U(d - 3.7), 1.8, v, 10); } else if (k < 4) f.rib('rib_great', U(d), v, b.rnd() * 6, b.rand(.6, .9)); else f.set('femur_stair', U(d), v, b.rnd() * 6, 1.3); }
    for (const [d, z] of [[24, -50], [27, -20], [23, 8], [26, 34], [46, -36], [44, 14], [70, -10], [92, 30], [100, -40]]) f.grave(U(d), z);
    for (let k = 0; k < 22; k++) { const d = b.chance(.45) ? b.rand(6, 11) : b.rand(18, 100), v = b.rand(-62, 62); f.put(b.pick(['bones_loose', 'bones_loose', 'skull', 'skull_heap']), U(d), v, b.rnd() * 6, b.rand(.8, 1.15)); f.paint('bone', U(d), v, 2.2, .8, .8); }
    f.loot(b.bz === 1 ? 'ammo' : 'med', U(16), V(b.bz === 1 ? (i ? 173 : 209) : (i ? 291 : 282)));
    burn(b, lamps, 14);
  }

  P.land('skulls', {
    name: 'The Streets of Skulls', ground: { silt: .3, bone: .45, wet: .12 },
    make(b) {
      if ((b.bx === -1 || b.bx === 0) && (b.bz === 1 || b.bz === 2)) return processional(b);
      const turn = b.chance(.5) ? 2 : 0, flip = b.chance(.5), k = (((b.bx + b.bz * 3 + floor(b.api.noise(b.bx / 7, b.bz / 7, 877, b.seed) * 8)) % PLACES.length) + PLACES.length) % PLACES.length;
      const lamps = [], fronts = []; PLACES[k](b, frame(b, turn, flip, lamps, fronts), frame(b, (turn + 1) % 4, flip, lamps, fronts)); burn(b, lamps, 10); drift(b, fronts, 26);
    }
  });
  P.STREETS = PLACES.map(f => f.name);

  return P;
});
