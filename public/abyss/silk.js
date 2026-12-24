// The Hollow: the Cocoon Rows of The Hollow Heart. Something hung its dead in silk here, row upon row, and went on until it
// had wrapped the lanterns, the shrines and the pews as well. Its parts (scripts/abyss/build/silk.mjs) and its land.
//
// The rows are laid like an orchard: a rack is a bare frame, and the land hangs three to five of the dead on its hooks, so
// no two racks are alike and each body has its own detail near and far. Each block holds one composition of eight, set in
// a frame of its own (turned, mirrored); the four blocks round the Belfry of Whispers are one great ring of rows about it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, TAU = PI * 2, mod = (a, n) => ((a % n) + n) % n;

  /* ---------------------------------------------------------------- parts */
  // (what hangs has its origin at its top)
  const hung = { r: .3, y0: -3.35, h: -1.2 };
  P.part('cocoon_hung', { size: [.8, 3.4, .8], hangs: true, solid: hung, far: 170 });
  P.part('cocoon_hung_b', { size: [.8, 3.4, .8], hangs: true, solid: hung, far: 170 });
  P.part('cocoon_down', { size: [.8, 3.4, .8], hangs: true, solid: hung, far: 170 });       // head down
  P.part('cocoon_alive', { size: [.8, 3.4, .8], hangs: true, solid: hung, far: 170 });      // it still moves, a hand against the silk
  P.part('cocoon_burst', { size: [.8, 3.4, .8], hangs: true, solid: hung, far: 170 });
  P.part('cocoon_stood', { size: [.8, 2, .7], solid: { r: .34, h: 1.9 }, far: 140 });
  P.part('cocoon_stood_b', { size: [.8, 2, .7], solid: { r: .34, h: 1.9 }, far: 140 });
  P.part('cocoon_sat', { size: [.7, 1.45, .8], solid: { r: .34, h: 1.35 }, far: 120 });     // sits .46 m high, looks to +z
  P.part('cocoon_fallen', { size: [1.1, .4, 3.2], solid: { hx: .32, hz: .95, h: .36 }, far: 90 });
  P.part('cocoon_husk', { size: [.9, .45, 2.3], far: 80, shadow: false });
  P.part('cocoon_rack', { size: [8, 4.7, 2.3], solid: [-1, 1].map(q => ({ x: q * 3.2, hx: .5, hz: .72, h: 4.4 })), far: 210 });
  P.part('cocoon_rack_rib', { size: [7, 5.5, .6], solid: [-1, 1].map(q => ({ x: q * 3.2, r: .28, h: 3.4 })), far: 210 });
  P.part('cocoon_cluster', { size: [1.7, 5.4, 1.7], hangs: true, solid: { r: .85, y0: -5.2, h: -1 }, far: 220 });
  P.part('cocoon_great', { size: [8, 8, 4.5], solid: { hx: 3.1, hz: 1.15, h: 3 }, far: 260, keep: 5 });
  P.part('silk_column', { size: [4.8, 18, 4.6], solid: { r: 1.45, h: 16 }, far: 260, keep: 2.4 });
  P.part('silk_arch', { size: [9, 6.6, 2.4], solid: [-1, 1].map(q => ({ x: q * 3.85, hx: .7, hz: .85, h: 4 })), far: 230 });
  P.part('silk_tunnel', { size: [9.3, 4.4, 9.1], solid: [-1, 1].map(q => ({ x: q * 2.95, hx: .22, hz: 4.3, h: 3 })), far: 210 });
  P.part('silk_span', { size: [14, 5.1, .4], hangs: true, far: 210 });
  P.part('silk_rope', { size: [.25, 30, .25], far: 190, shadow: false });
  P.part('silk_harp', { size: [5.4, 19, 1], far: 230, shadow: false });
  P.part('silk_sheet', { size: [5, 6, .4], far: 190 });
  P.part('silk_floor', { size: [4, .1, 4], far: 80 });
  P.part('silk_tatters', { size: [3, 1.9, .3], hangs: true, far: 100 });
  P.part('silk_lantern', { size: [1.7, 2.5, .6], hangs: true, far: 190, shadow: false });
  P.part('silk_shrine', { size: [3.2, 3.6, 2.9], solid: { hx: 1.3, hz: 1.05, h: 3.3 }, far: 200 });
  P.part('silk_pews', { size: [3.7, .9, 3.8], solid: [-1.05, .65].map(z => ({ z, hx: 1.48, hz: .3, h: 1 })), far: 130 });
  P.part('silk_niches', { size: [5.5, 4.1, 1.6], solid: { hx: 2.75, hz: .56, h: 3.7 }, far: 230 });
  P.part('husk_heap', { size: [8.8, 4.4, 7.1], solid: [{ z: -1, hx: 3.9, hz: 1.2, h: 2.2 }, { z: .9, hx: 3.6, hz: .9, h: 1 }], far: 230, keep: 4.2 });
  P.part('silk_mound', { size: [3.4, 1.15, 2.9], solid: { hx: 1, hz: .6, h: .8 }, far: 130 });

  // Where a rack takes its dead: metres along it, and how high it is there. The same for a span, and a pair of pews' seats.
  const RACKS = {
    cocoon_rack: { hooks: [-2.3, -1.15, 0, 1.15, 2.3], top: x => 4.3 - .2 * (1 - (x / 3) ** 2) },
    cocoon_rack_rib: { hooks: [-1.35, 0, 1.35], top: x => 4.16 - .34 * (1 - (x / 2.1) ** 2) }
  }, spanAt = x => -1.7 * (1 - (x / 7) ** 2), PEWS = [-.95, .75];
  const COLD = [.35, .95, .85];

  /* ---------------------------------------------------------------- working in a block */
  // A block's own frame: (u, v) metres from the middle of the composition, turned by quarter turns and perhaps mirrored.
  function frame(b, turn = Math.floor(b.rnd() * 4) * PI / 2, flip = b.chance(.5) ? -1 : 1, mx = 64, mz = 64) {
    const c = Math.cos(turn), n = Math.sin(turn), X = (u, v) => mx + u * flip * c + v * n, Z = (u, v) => mz + v * c - u * flip * n, A = a => turn + a * flip;
    const inside = (x, z, m = 1) => x > m && z > m && x < b.BLOCK - m && z < b.BLOCK - m;
    const f = {
      b, X, Z, A,
      free: (u, v, r) => { const x = X(u, v), z = Z(u, v); return inside(x, z, r) && b.free(x, z, r); },
      hold: (u, v, r) => b.reserve(X(u, v), Z(u, v), r),
      add: (name, u, v, a = 0, s = 1, y = 0, tx = 0, tz = 0) => b.add(name, X(u, v), Z(u, v), A(a), s, y, tx, tz),
      put: (name, u, v, a = 0, s = 1, y = 0, tx = 0, tz = 0) => { const x = X(u, v), z = Z(u, v); return inside(x, z) && b.put(name, x, z, A(a), s, y, tx, tz); },
      lamp: (u, v, y, reach = 7, power = 1, colour = 0) => b.lamp(X(u, v), y, Z(u, v), colour, 1, { reach, power }),
      paint: (ch, u, v, r, k, soft) => b.paint(ch, X(u, v), Z(u, v), r, k, soft),
      strip: (ch, u0, v0, u1, v1, half, k, soft) => b.strip(ch, X(u0, v0), Z(u0, v0), X(u1, v1), Z(u1, v1), half, k, soft),
      grave: (u, v) => { const x = X(u, v), z = Z(u, v); if (inside(x, z) && b.free(x, z, .8, 0)) b.grave(x, z); },
      // a place `along` metres sideways and `out` metres to the front of something at (u, v) that looks to a
      at: (u, v, a, side, out = 0) => [u + side * Math.cos(a) + out * Math.sin(a), v - side * Math.sin(a) + out * Math.cos(a)]
    };
    return f;
  }
  // One of the dead, by lot: most hang as they were hung, some head down, some have burst, a few still move.
  const DEAD = [['cocoon_hung', .37], ['cocoon_hung_b', .64], ['cocoon_down', .8], ['cocoon_burst', .93], ['cocoon_alive', 1]];
  const oneOf = (b, burst = 0) => { if (burst && b.chance(burst)) return 'cocoon_burst'; const r = b.rnd(); return DEAD.find(d => r < d[1])[0]; };
  // A rack with its dead. full: how many of its hooks are taken. Two of three look into the lane on their own side.
  function rack(f, u, v, a, { kind = 'cocoon_rack', s = 1, full = .84, burst = 0, side = 0, harp = .45 } = {}) {
    const { b } = f, R = RACKS[kind]; if (!f.put(kind, u, v, a, s, 0, b.rand(-.02, .02), b.rand(-.02, .02))) return false;
    if (b.chance(harp)) f.add('silk_harp', u, v, a + (b.chance(.5) ? PI : 0), s * b.rand(.85, 1.1), (kind === 'cocoon_rack' ? 4.2 : 5) * s);
    for (const h of R.hooks) {
      // an empty hook: sometimes the silk is still on it, torn, and the husk lies below
      if (!b.chance(full)) { if (b.chance(.3) && full < .85) { const [x, z] = f.at(u, v, a, h * s); f.add('cocoon_husk', x, z, a + b.rand(-1, 1), b.rand(.9, 1)); f.add('silk_tatters', x, z, a + (b.chance(.5) ? PI : 0), .5 * s, R.top(h) * s); } continue; }
      const x = h + b.rand(-.16, .16), [p, q] = f.at(u, v, a, x * s, b.rand(-.05, .05)), look = (side ? side > 0 : b.chance(.5)) ? 0 : PI;
      f.add(oneOf(b, burst), p, q, a + look + b.rand(-.7, .7), b.rand(.92, 1.06) * s, R.top(x) * s);
    }
    return true;
  }
  // One alone on a rope out of the dark; its feet `foot` metres off the ground.
  function lone(f, u, v, { name = oneOf(f.b), foot = f.b.rand(.4, 2.2), s = f.b.rand(.95, 1.12), a = f.b.rand(0, TAU), r = .7 } = {}) {
    if (!f.free(u, v, r)) return false; f.hold(u, v, r);
    f.add(name, u, v, a, s, foot + 3.4 * s); f.add('silk_rope', u, v, a, 1, foot + 3.4 * s - .05); return true;
  }
  // A lantern caught in web, on a rope or under something: y is where it hangs from.
  function lantern(f, u, v, y, a = f.b.rand(0, TAU), { rope = true, reach = 8, power = 1 } = {}) {
    f.add('silk_lantern', u, v, a, 1, y); if (rope) f.add('silk_rope', u, v, a, 1, y - .05); f.lamp(u, v, y - 1.6, reach, power);
  }
  const candles = (f, u, v, name = 'candles_many', a = 0, reach = 7, power = 1, s = 1) => { if (!f.put(name, u, v, a, s)) return false; f.lamp(u, v, .75, reach, power); f.paint('wax', u, v, 1.6 * s, .8, .7); return true; };
  // What lies about: web on the floor, mounds, fallen ones, bones. n tries, anywhere but where keepOff(u, v) says.
  function litter(f, n, keepOff = () => false, few = false) {
    const { b } = f; for (let k = 0; k < n; k++) {
      const u = b.rand(-61, 61), v = b.rand(-61, 61); if (keepOff(u, v)) continue; const r = few ? b.rnd() * .56 : b.rnd(), a = b.rand(0, TAU);
      if (r < .34) f.add('silk_floor', u, v, a, b.rand(.7, 1.3), k % 7 * .004); else if (r < .56) f.put('silk_mound', u, v, a, b.rand(.7, 1.25)); else if (r < .72) f.put('cocoon_fallen', u, v, a, b.rand(.92, 1.05)); else if (r < .86) f.put('cocoon_husk', u, v, a, b.rand(.9, 1.05)); else f.put('bones_loose', u, v, a, b.rand(.8, 1.2));
    }
  }
  function graves(f, n, near = 60) { for (let k = 0, got = 0; k < n * 4 && got < n; k++) { const { b } = f, u = b.rand(-near, near), v = b.rand(-near, near); if (f.free(u, v, 1.6)) { f.grave(u, v); got++; } } }

  /* ---------------------------------------------------------------- the eight compositions */
  const LAYS = {
    // Lanes between the rows, as in an orchard at night; one lane is lit, and leads to a shrine.
    rows(b) {
      const f = frame(b), step = 9.2, bent = v => 3.2 * Math.sin(v / 31 + b.bx), lit = b.pick([-1, 0, 1]), half = (lit + .5) * step;
      f.put('silk_shrine', half + bent(-46), -46, 0, 1.1); f.lamp(half + bent(-46), -44, 1.7, 12, 1.2); f.strip('silt', half, -40, half, 58, 5, .9, 1);
      candles(f, half + bent(-42) - 1.7, -42, 'candles_many', .4, 6, .8); candles(f, half + bent(-41) + 1.9, -41.4, 'candles_few', 0, 5, .7);
      for (let i = -3; i <= 3; i++) for (let j = 0; j < 9; j++) {
        const v = -50 + j * 11.4 + (i & 1) * 4.6, u = i * step + bent(v), near = Math.abs(u - half) < step; if (Math.abs(i) === 3 && b.chance(.6) || b.chance(near ? .1 : .3) || v < -38 && near) continue;
        // one rack is down, and what hung on it has got out
        rack(f, u, v, PI / 2 + Math.cos(v / 31 + b.bx) * .1 + b.rand(-.07, .07), { kind: (i + j) % 3 ? 'cocoon_rack' : 'cocoon_rack_rib', s: b.rand(.94, 1.06), full: near ? .86 : .66, side: near ? half - u : 0, burst: Math.abs(j - 5) < 2 && i === lit ? .5 : 0 });
      }
      for (const v of [-24, 2, 30]) lantern(f, half + bent(v) + b.rand(-.6, .6), v, b.rand(4.6, 5.4));
      litter(f, 34, (u, v) => Math.abs(u - half - bent(v)) < 2.6);
    },
    // A hall of thread columns, cables from one to the next and the dead on the cables; at its end a cluster over candles.
    hall(b) {
      const f = frame(b), V = [-42, -21, 0, 21, 42], w = 7.2;
      for (const q of [-1, 1]) for (const [k, v] of V.entries()) { f.put('silk_column', q * (w + b.rand(0, .8)), v + b.rand(-.8, .8), b.rand(0, TAU), b.rand(.92, 1.12)); if (b.chance(.75)) f.put('silk_column', q * (w + 15 + b.rand(-1, 2)), v + b.rand(-3, 3) + 6, b.rand(0, TAU), b.rand(.7, .95)); if (k === 4) continue;
        const y = b.rand(7.6, 8.6), m = v + 10.5; f.add('silk_span', q * (w + .4), m, PI / 2, 1.38, y);
        for (const x of [-4.6, -1.6, 1.4, 4.7]) if (b.chance(.8)) { const s = b.rand(.95, 1.1); f.add(oneOf(b), q * (w + .4), m + x * 1.38, q * -PI / 2 + b.rand(-.7, .7), s, y + spanAt(x) * 1.38); } }
      for (const v of [-31.5, 10.5]) { const y = 9.4; f.add('silk_span', 0, v, 0, 1, y); const x = b.rand(-3, 3); f.add('cocoon_alive', x, v, b.rand(-.5, .5), 1.05, y + spanAt(x)); }
      f.strip('flags', 0, -50, 0, 55, 3.4, .7, .5); f.strip('silt', 0, -58, 0, 60, 14, .85, 1);
      f.add('cocoon_cluster', 0, -52, .4, 1.25, 8.2); f.add('silk_rope', 0, -52, 0, 1.4, 8.1); f.hold(0, -52, 2);
      for (let k = 0; k < 5; k++) { const a = -1.3 + k * .65; f.put(k % 2 ? 'candles_many' : 'candle_bank', Math.sin(a) * 4, -52 + Math.cos(a) * 3.8, a, 1); } f.lamp(0, -48.6, 1.3, 14, 1.4); f.paint('wax', 0, -49.5, 4.5, .85, .6);
      lantern(f, -2.2, 24, 5.6); lantern(f, 2.4, -14, 5.2); lantern(f, 20, 34, 4.4);
      litter(f, 32, u => Math.abs(u) < 3); for (let k = 0; k < 9; k++) lone(f, b.pick([-1, 1]) * b.rand(28, 56), b.rand(-56, 56));
    },
    // A way through silk: five lengths of tunnel, one after another round a bend, lit from within; sheets stand round it.
    tunnel(b) {
      const f = frame(b), way = t => { const a = (t - .5) * 1.25; return [Math.sin(a) * 42, Math.cos(a) * 42 - 36, a]; };
      for (let k = 0; k < 6; k++) { const [u, v, a] = way((k + .5) / 6); if (!f.free(u, v, 3)) continue; f.add('silk_tunnel', u, v, a + PI / 2, b.rand(.98, 1.05), 0); if (k % 2) lantern(f, u, v, 4.1, a, { rope: false, reach: 8, power: .9 }); else if (b.chance(.8)) { const [p, q] = f.at(u, v, a + PI / 2, b.pick([-1.9, 1.9]), b.rand(-2, 2)); f.add(b.pick(['cocoon_stood', 'cocoon_stood_b']), p, q, a + b.rand(-.8, .8) + (p * u + q * v > 0 ? PI : 0), 1); } f.paint('silt', u, v, 8, .95, 1); if (b.chance(.7)) f.add('silk_harp', u, v, a + b.rand(-.2, .2), 1, 3.9); }
      for (let k = 0; k < 12; k++) { const [u, v] = way((k + .5) / 12); f.hold(u, v, 4.4); }
      for (const t of [-.09, 1.09]) { const [u, v, a] = way(t); f.put('silk_arch', u, v, a + PI / 2, 1.05); candles(f, ...f.at(u, v, a + PI / 2, 3, 2.4), 'candles_many', a, 7, 1); f.hold(u, v, 3); }
      // inside the bend: a column, sheets hung round it
      f.put('silk_column', 0, -22, 0, 1.15); for (let k = 0; k < 7; k++) { const a = -1.9 + k * .62, r = b.rand(10, 13); f.put('silk_sheet', Math.sin(a) * r, -22 + Math.cos(a) * r, a + b.rand(-.3, .3), b.rand(.85, 1.15)); }
      lantern(f, 3.4, -18, 4.3); f.put('cocoon_sat', 2.6, -19, 2.6); f.put('cocoon_sat', 4.9, -18.4, -1.9);
      for (let k = 0; k < 16; k++) { const a = b.rand(0, TAU), r = b.rand(24, 60); const u = Math.sin(a) * r, v = Math.cos(a) * r; if (k % 3) lone(f, u, v); else rack(f, u, v, b.rand(0, PI)); }
      for (let k = 0; k < 5; k++) f.put('silk_column', b.rand(-56, 56), b.rand(-58, -30), b.rand(0, TAU), b.rand(.75, 1.1));
      litter(f, 34);
    },
    // A clearing, and in it the great one, candles before it; those who came to see it sit round it still.
    clearing(b) {
      const f = frame(b), low = b.rand(-.12, .12); f.put('cocoon_great', 0, -6, low, 1.12); for (const q of [-1, 1]) f.add('silk_rope', q * 4.3, -6, 0, 1.6, 7.6);
      f.paint('silt', 0, 0, 27, .95, .3); f.paint('wax', 0, -1, 6, .9, .5);
      for (let k = 0; k < 20; k++) { const row = [1, 0, 2, 1, 2][k % 5], a = (k / 19 - .5) * 2.9, r = 4.3 + row * 1.15 + b.rand(-.2, .2), name = ['candle_bank', 'candles_many', 'candles_few'][row]; if (Math.abs(a) < .24) continue; f.add(name, Math.sin(a) * r * 1.35, -6 + Math.cos(a) * r, a + b.rand(-.3, .3), b.rand(.85, 1.25)); } f.add('candle_drift', -2.4, -2.6, .3, .9); f.add('candle_drift', 2.7, -2.4, -.4, .8);
      f.lamp(-3.4, -1.2, 1.2, 14, 1); f.lamp(3.6, -1.3, 1.2, 13, .9);
      for (let r = 0; r < 4; r++) { const n = 7 + r * 3, R = 10.5 + r * 3.1; for (let k = 0; k < n; k++) { const a = (k + .5) / n * 2.7 - 1.35 + b.rand(-.03, .03); if (Math.abs(a) < .17 || b.chance(.2)) continue; f.put(b.chance(.86) ? 'cocoon_sat' : 'cocoon_stood', Math.sin(a) * R, -6 + Math.cos(a) * R, a + PI + b.rand(-.2, .2), b.rand(.94, 1.06)); } }
      f.hold(0, 0, 25);
      for (let k = 0; k < 19; k++) { const a = k / 19 * TAU + b.rand(-.08, .08), r = b.rand(29, 36); if (Math.abs(Math.sin(a * 2)) < .22) continue; lone(f, Math.sin(a) * r, Math.cos(a) * r, { a: a + PI + b.rand(-.4, .4), foot: b.rand(1, 3.6) }); }
      for (const [u, v] of [[-42, -42], [42, -42], [-42, 42], [42, 42]]) { f.put('silk_column', u + b.rand(-4, 4), v + b.rand(-4, 4), b.rand(0, TAU), b.rand(.9, 1.2)); if (b.chance(.6)) lantern(f, u * .86, v * .9, 4.8); }
      for (let k = 0; k < 11; k++) { const a = b.rand(0, TAU), r = b.rand(44, 60); rack(f, Math.sin(a) * r, Math.cos(a) * r, a + b.rand(-.2, .2)); }
      litter(f, 30, (u, v) => Math.hypot(u, v) < 26);
    },
    // Where they burst: banks of husks, one behind another, torn ones above them; one lantern, and a colder light.
    slope(b) {
      const f = frame(b);
      // three tiers of one bank in a half ring, two gaps in it to walk out by
      for (let r = 0; r < 3; r++) { const R = 21 + r * 6.2, n = 6, big = [1, 1.28, 1.62][r]; for (let k = 0; k < n; k++) { const a = ((k + .5) / n - .5) * 2.5; if (R * Math.sin(Math.abs(Math.abs(a) - .62)) < 5 + big * 2) continue; const u = Math.sin(a) * R, v = 14 - Math.cos(a) * R; if (f.free(u, v, 3)) f.add('husk_heap', u, v, -a + b.rand(-.08, .08), big * b.rand(.96, 1.06), -.05); } }
      for (let k = 0; k < 40; k++) { const a = (k / 39 - .5) * 2.9, r = Math.min(6, Math.abs(Math.abs(a) - .62) * 27 - 4); if (r > 0) f.hold(Math.sin(a) * 27, 14 - Math.cos(a) * 27, r); }
      for (let k = 0; k < 24; k++) { const a = b.rand(-1.3, 1.3), R = b.rand(11, 48), s = b.rand(.95, 1.15), y = b.rand(1.4, 3.4) + (R > 17 && R < 35 ? 4.4 : 0) + 3.4 * s, u = Math.sin(a) * R, v = 14 - Math.cos(a) * R; f.add(b.chance(.75) ? 'cocoon_burst' : oneOf(b), u, v, b.rand(0, TAU), s, y); f.add('silk_rope', u, v, 0, 1, y - .05); }
      f.lamp(0, -2, 5, 16, .35, COLD); for (const q of [-1, 1]) { const u = q * 7.4, v = -5; f.add('candles_many', u, v, q, 1.1); f.add('candles_few', u + q, v + 1.4, q, 1); f.lamp(u, v + .5, .9, 9, 1); } f.paint('wet', 0, -8, 12, .55, .8); f.paint('bone', 0, -4, 17, .6, .7);
      f.hold(0, 12, 7); lantern(f, -3, 15, 4.2); f.put('cocoon_sat', -4.6, 14, 2.4); candles(f, -2.2, 13, 'candles_few', 0, 6, .9);
      for (let k = 0; k < 9; k++) f.put('cocoon_husk', b.rand(-15, 15), b.rand(-6, 24), b.rand(0, TAU), b.rand(.9, 1.1));
      for (const q of [-1, 1]) for (let k = 0; k < 4; k++) rack(f, q * (30 + k % 2 * 9), 22 + k * 11, b.rand(-.3, .3) + q * .4, { full: .6, burst: .5 }); f.put('silk_column', 36, -30, 0, 1.2); f.put('silk_column', -40, -22, 0, 1);
      lantern(f, 33, 27, 4.8); litter(f, 26, (u, v) => Math.hypot(u, v - 12) < 8);
    },
    // A street between two walls of skulls, in every niche one of them, candles at their feet; an arch of web at either end.
    gallery(b) {
      const f = frame(b), w = 5.6, n = 9;
      f.strip('flags', 0, -54, 0, 54, 4.6, .9, .4); for (const v of [-53, 53]) f.put('silk_arch', 0, v, 0, 1.1);
      for (const q of [-1, 1]) for (let k = 0; k < n; k++) {
        const v = (k - (n - 1) / 2) * 5.75, a = -q * PI / 2; if (k === 2 + (q > 0 ? 3 : 0) || k === 6 && q < 0) { if (b.chance(.7)) f.put('silk_sheet', q * (w + .4), v, a, 1); continue; }
        if (!f.free(q * w, v, 1.5)) continue; f.add('silk_niches', q * (w + b.rand(0, .3)), v, a + b.rand(-.03, .03), 1); f.hold(q * w, v - 1.4, 1.4); f.hold(q * w, v + 1.4, 1.4);
        for (const x of [-1.72, 0, 1.72]) { const [p, r] = f.at(q * w, v, a, x, .2), z = b.rnd(); if (z < .44) f.add('cocoon_stood', p, r, a + b.rand(-.25, .25), b.rand(.96, 1.04)); else if (z < .8) f.add('cocoon_stood_b', p, r, a + b.rand(-.25, .25), b.rand(.96, 1.04)); else if (z < .9) { const [g, h] = f.at(q * w, v, a, x, .1); f.add('skull_heap', g, h, a, .7); } }
        if ((k + (q > 0)) % 3 === 1) { const [p, r] = f.at(q * w, v, a, b.pick([-.86, .86]), 1.15); f.add(b.pick(['candles_many', 'candles_few']), p, r, a, 1); f.lamp(p, r, .7, 7.5, 1); f.paint('wax', p, r, 1.5, .8, .6); }
      }
      f.hold(0, 0, 3); for (const v of [-18, 20]) { f.add('cocoon_alive', b.rand(-1, 1), v, b.rand(0, TAU), 1.1, 7.6); f.add('silk_rope', 0, v, 0, 1, 7.5); }
      for (let v = -44; v < 50; v += 22) { f.add('silk_span', 0, v, b.rand(-.1, .1), .86, 5.6); }
      f.put('silk_shrine', 0, -60, 0, 1); f.lamp(0, -57.8, 1.6, 9, 1);
      for (const q of [-1, 1]) for (let k = 0; k < 9; k++) { const u = q * (20 + k % 3 * 10), v = -46 + k * 12; if (b.chance(.85)) rack(f, u, v, PI / 2 + b.rand(-.2, .2), { full: .7 }); } f.put('silk_column', 44, 10, 0, 1); f.put('silk_column', -46, -30, 0, 1.15); lantern(f, -25, 8, 5); lantern(f, 25, -20, 5);
      litter(f, 24, u => Math.abs(u) < 9);
    },
    // A church without walls: benches under web, the wrapped at their prayers, a cluster for a chandelier.
    chapel(b) {
      const f = frame(b);
      f.strip('flags', 0, -34, 0, 34, 9, .8, .5); f.put('silk_shrine', 0, -34, 0, 1.45); f.lamp(0, -31.4, 2, 14, 1.4); f.paint('wax', 0, -31, 5, .85, .6);
      for (const [u, v, name] of [[-3.4, -31, 'candle_bank'], [3.5, -31, 'candle_bank'], [-5.8, -32.6, 'candle_tall'], [5.8, -32.4, 'candle_tall'], [-1.8, -29.4, 'candles_many'], [2, -29.6, 'candles_few']]) f.put(name, u, v, 0, 1); f.lamp(-4, -30.6, 1.4, 8, .8); f.lamp(4, -30.6, 1.4, 8, .8);
      for (const q of [-1, 1]) for (let k = 0; k < 7; k++) {
        const u = q * 4.9 + b.rand(-.2, .2), v = -21 + k * 6.6, a = PI + b.rand(-.05, .05); if (b.chance(.12) || !f.put('silk_pews', u, v, a, 1)) continue;
        for (const z of PEWS) for (const x of [-.95, -.05, .9]) if (b.chance(.68)) { const [p, r] = f.at(u, v, a, x, z + .05); f.add('cocoon_sat', p, r, a + b.rand(-.18, .18), b.rand(.97, 1.1), -.02); }
      }
      for (const v of [-24, 0, 24]) for (const q of [-1, 1]) { f.put('silk_column', q * 13, v, b.rand(0, TAU), 1); if (v < 20) { const y = 8; f.add('silk_span', q * 13, v + 12, PI / 2, 1.5, y + .5); for (const x of [-3.4, 0, 3.2]) if (b.chance(.8)) f.add(oneOf(b), q * 13, v + 12 + x * 1.5, -q * PI / 2 + b.rand(-.4, .4), 1.05, y + .5 + spanAt(x) * 1.5); } }
      f.add('cocoon_cluster', 0, 2, 0, 1.1, 9.6); f.add('silk_rope', 0, 2, 0, 1.4, 9.5); for (const [u, v] of [[-1.5, 2.6], [1.4, 1]]) lantern(f, u, v, 6.4, 0, { reach: 10 });
      f.hold(0, 0, 3); f.put('silk_arch', 0, 40, 0, 1.15); candles(f, -6.4, 42, 'candles_many', 0, 6, .8);
      for (let k = 0; k < 20; k++) { const q = b.pick([-1, 1]); k % 2 ? lone(f, q * b.rand(24, 58), b.rand(-58, 58)) : rack(f, q * b.rand(26, 56), b.rand(-56, 56), PI / 2 + b.rand(-.3, .3)); } for (let k = 0; k < 6; k++) f.put('silk_sheet', b.pick([-1, 1]) * b.rand(18, 21), -24 + k * 10, PI / 2 + b.rand(-.2, .2), b.rand(.9, 1.2));
      litter(f, 26, u => Math.abs(u) < 11);
    },
    // An avenue of web arches, two of the dead at each like porters; it ends under a cluster as heavy as a bell.
    avenue(b) {
      const f = frame(b), way = v => 7 * Math.sin(v / 24 + b.bz);
      for (let k = 0; k < 7; k++) { const v = 46 - k * 14, u = way(v), a = Math.cos(v / 24 + b.bz) * .28; if (!f.put('silk_arch', u, v, a, b.rand(1, 1.12))) continue; for (const q of [-1, 1]) { const [p, r] = f.at(u, v, a, q * 3.1, 1.5); f.add(b.pick(['cocoon_stood', 'cocoon_stood_b']), p, r, a - q * .7 + b.rand(-.2, .2), b.rand(.97, 1.06)); } if (k % 2 === 0) lantern(f, u, v, 6.3, a, { rope: false, reach: 9 }); f.hold(u, v, 2.6); }
      for (let v = 50; v > -50; v -= 5) f.hold(way(v), v, 3.4);
      for (let v = -44; v < 56; v += 10) f.strip('silt', way(v), v, way(v + 10), v + 10, 6.5, .95, 1);
      const e = way(-52); f.hold(e, -54, 2.4); f.add('cocoon_cluster', e, -54, 0, 1.5, 9.4); f.add('silk_rope', e, -54, 0, 1.5, 9.3); for (let k = 0; k < 6; k++) { const a = k * 1.05; f.add(k % 2 ? 'candles_many' : 'candles_few', e + Math.sin(a) * 2.6, -54 + Math.cos(a) * 2.4, a, 1.1); } f.lamp(e, -51.6, 1.1, 12, 1.3); f.paint('wax', e, -54, 4, .85, .5);
      for (const q of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 8; j++) { const v = -52 + j * 14 + i * 5, u = way(v) + q * (14 + i * 12); if (b.chance(.42)) continue; if (b.chance(.5)) rack(f, u, v, PI / 2 + b.rand(-.25, .25), { kind: b.chance(.5) ? 'cocoon_rack_rib' : 'cocoon_rack', full: .7 }); else lone(f, u, v); }
      f.put('silk_column', 40, -14, 0, 1.1); f.put('silk_column', -44, 26, 0, 1.2); f.put('husk_heap', -34, -40, .5, .9);
      litter(f, 30, (u, v) => Math.abs(u - way(v)) < 5);
    }
  };
  const ORDER = ['rows', 'clearing', 'hall', 'slope', 'avenue', 'chapel', 'tunnel', 'gallery'];

  // The rows round the Belfry of Whispers: rings of racks about the tower, open to the four winds, a lantern at each gate.
  // They lie in four blocks; each sets what stands in it.
  const TOWER = P.BELFRIES.find(t => t.id === 'whispers');
  function anteroom(b) {
    const f = frame(b, 0, 1, TOWER.x - b.x0, TOWER.z - b.z0), gate = a => Math.abs(((a / (PI / 2) + .5) % 1 + 1) % 1 - .5) * PI / 2;   // radians to the nearest of the four ways
    // three quarters have something of their own, and light by it; the rings leave it room. The artery runs through the fourth.
    const q = (b.x0 + 64 > TOWER.x ? 1 : 0) + (b.z0 + 64 > TOWER.z ? 2 : 0), c = Math.atan2(q & 1 ? 1 : -1, q & 2 ? 1 : -1), [s, t] = [Math.sin(c) * 80, Math.cos(c) * 80], by = (side, out) => f.at(s, t, c + PI, side, out);
    if (q === 0) { f.put('silk_shrine', s, t, c + PI, 1.15); f.lamp(...by(0, 2), 1.7, 12, 1.2); candles(f, ...by(1.9, 2.4), 'candles_many', c, 6, .8); }
    else if (q === 2) { f.add('cocoon_cluster', s, t, 0, 1.2, 8); f.add('silk_rope', s, t, 0, 1.4, 7.9); candles(f, ...by(-1.2, 2.2), 'candle_bank', c + PI, 9, 1.1); }
    else if (q === 3) { f.put('silk_pews', s, t, c + PI); lantern(f, ...by(1.6, 2.6), 4.6); for (const [x, z] of [[-.95, 0], [.9, 0], [-.05, 1]]) f.add('cocoon_sat', ...by(x, PEWS[z]), c + PI, 1.04, -.02); }
    if (q !== 1) f.hold(s, t, 6);
    for (const [i, R] of [35, 46, 58, 71, 85, 100].entries()) {
      const n = Math.floor(TAU * R / (i % 2 ? 10.8 : 12.2));
      for (let k = 0; k < n; k++) { const a = (k + (i % 2) * .5) / n * TAU, u = Math.sin(a) * R, v = Math.cos(a) * R, out = R * Math.sin(Math.min(gate(a), 1)); if (out < 7.4 || !f.free(u, v, 3.3) || b.chance(i < 3 ? .28 : .6)) continue; if (i % 3 === 2 && k % 3 === 0) lone(f, u, v, { a: a + PI }); else rack(f, u, v, a, { kind: k % 4 === 1 ? 'cocoon_rack_rib' : 'cocoon_rack', full: .85, side: -1, s: b.rand(.95, 1.06) }); }
    }
    for (let w = 0; w < 4; w++) {
      const a = w * PI / 2, at = (r, side) => [Math.sin(a) * r + Math.cos(a) * side, Math.cos(a) * r - Math.sin(a) * side];
      for (const r of [40, 64, 92]) { const [u, v] = at(r, 0); if (f.free(u, v, 2)) { if (r === 64) { f.put('silk_arch', u, v, a, 1.12); } lantern(f, u, v, r === 64 ? 6.6 : 5.2, a, { rope: r !== 64, reach: 9 }); } }
      for (const r of [30, 52, 78]) for (const q of [-1, 1]) f.put('silk_column', ...at(r, q * 6.4), b.rand(0, TAU), b.rand(.85, 1.1));
      const [u, v] = at(36, 4.4); candles(f, u, v, 'candles_many', a, 7, 1);
      f.strip('flags', ...at(26, 0), ...at(96, 0), 2.6, .7, .5);
    }
    f.paint('silt', 0, 0, 60, .9, .4);
    // beyond the last ring they hang as they come
    for (let k = 0; k < 20; k++) { const x = b.rand(3, 125) + b.x0 - TOWER.x, z = b.rand(3, 125) + b.z0 - TOWER.z; if (Math.hypot(x, z) < 108) continue; if (k % 5 === 0) f.put('silk_column', x, z, b.rand(0, TAU), b.rand(.8, 1.15)); else k % 2 ? lone(f, x, z) : rack(f, x, z, Math.atan2(x, z) + b.rand(-.3, .3)); }
    litter(frame(b, 0, 1), 30, (x, z) => Math.hypot(x + b.x0 + 64 - TOWER.x, z + b.z0 + 64 - TOWER.z) < 28, true);
  }

  P.land('silk', {
    name: 'The Cocoon Rows', ground: { silt: .5, bone: .14, wet: .2, loam: .12 },
    make(b) {
      const near = Math.abs(b.x0 + 64 - TOWER.x) < 128 && Math.abs(b.z0 + 64 - TOWER.z) < 128, f = frame(b, 0, 1);
      if (near) anteroom(b); else LAYS[ORDER[mod(b.bx + 3 * b.bz, 8)]](b);
      graves(f, 9);
    }
  });
  return P;
});
