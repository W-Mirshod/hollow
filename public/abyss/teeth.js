// The Hollow: the Field of Teeth. Where the great body's mouth lay open the ground is pale clay, cracked and flat, and teeth
// stand out of it like menhirs: in rings, in rows that run for hundreds of metres, in jaws half sunk. People came later, used
// them for headstones, carved doors into the molars and hung lanterns from the fangs. It is the emptiest land of all.
// Built by scripts/abyss/build/teeth.mjs. Design: docs/ABYSS.md. Pure rules: it runs in node and in the game.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, PARTS } = P, SIDE = P.BLOCK, HALF = SIDE / 2, PI = Math.PI, TAU = PI * 2;

  /* ---------------------------------------------------------------- the parts */
  // What the whole country uses.
  P.part('tooth_small', { size: [.7, .9, .6], solid: { r: .28, h: .8 }, far: 90 });
  P.part('molar_a', { size: [3.2, 3.6, 3], solid: { hx: 1.4, hz: 1.3, h: 3.4 }, far: 260 });
  P.part('fang_a', { size: [1.6, 6, 1.6], solid: { r: .72, h: 5 }, far: 280 });
  // Single teeth. (molar_b stands on two legs: a survivor slips between them.)
  P.part('molar_b', { size: [3, 4.7, 2.6], solid: [{ x: -.92, r: .5, h: 4.5 }, { x: .92, r: .5, h: 4.5 }, { hx: 1.3, hz: 1.1, y0: 2, h: 4.5 }], far: 270 });
  P.part('premolar', { size: [1.6, 2.9, 1.7], solid: { r: .72, h: 2.7 }, far: 210 });
  P.part('fang_b', { size: [1.5, 7, 3.2], solid: { z: -.7, r: .74, h: 5.5 }, far: 280 });
  P.part('fang_great', { size: [3.4, 12.4, 4], solid: { z: -.35, r: 1.55, h: 11 }, far: 340 });
  P.part('root_claws', { size: [3.2, 3.2, 2.8], solid: { hx: 1.35, hz: 1.15, h: 2.8 }, far: 200 });
  // What people made of them.
  const ring = (n, from, to, rx, rz, hx, hz, h) => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * i / (n - 1); return { x: Math.sin(a) * rx, z: Math.cos(a) * rz, yaw: a, hx, hz, h }; });
  P.part('molar_hut', { size: [5, 5.7, 4.8], solid: [...ring(7, 1.15, TAU - 1.15, 2, 1.92, .8, .34, 5), { x: -1.24, z: 1.9, hx: .52, hz: .36, h: 5 }, { x: 1.24, z: 1.9, hx: .52, hz: .36, h: 5 }, { z: -1.2, hx: 1, hz: .3, h: .55 }], roof: { hx: 1.9, hz: 1.8, h: 3.4 }, far: 300, keep: 2.6 });
  P.part('tooth_tomb', { size: [2.5, 3.9, 2.2], solid: { hx: 1.1, hz: .95, h: 3.7 }, far: 230 });
  P.part('tooth_split', { size: [3.8, 4.6, 5], solid: [{ z: -1.6, hx: 1.6, hz: .75, h: 4.3 }, { x: .4, z: 1.1, hx: 1.35, hz: 1.25, h: 1.1 }], far: 250 });
  P.part('tooth_tablet', { size: [1.7, 2.3, .55], solid: { hx: .84, hz: .24, h: 2.2 }, far: 130 });
  P.part('stone_incisor_a', { size: [1.05, 1.95, .6], solid: { hx: .4, hz: .24, h: 1.8 }, far: 140 });
  P.part('stone_incisor_b', { size: [1, 1.6, .55], solid: { hx: .4, hz: .22, h: 1.3 }, far: 130 });
  // Rows, crowds, jaws.
  P.part('incisors_a', { size: [6.2, 3.5, 1.6], solid: { hx: 3, hz: .5, h: 3 }, far: 240 });
  P.part('incisors_b', { size: [8, 3.6, 1.6], solid: [{ x: -2.75, hx: 1.2, hz: .5, h: 3 }, { x: 2.75, hx: 1.2, hz: .5, h: 3 }], far: 240 });
  P.part('tooth_crowd', { size: [6.7, 4.7, 3.7], solid: [{ x: -1.75, z: -.3, r: 1.45, h: 4 }, { x: .1, z: -.6, r: .85, h: 4 }, { x: 1.5, z: -.2, r: 1.05, h: 3.6 }, { x: -.7, z: 1, hx: .7, hz: .45, h: 2 }, { x: .6, z: 1.1, hx: .55, hz: .4, h: 1.6 }, { x: 2.4, z: .8, r: .6, h: 2.2 }], far: 260 });
  P.part('jaw_side', { size: [12.4, 4.5, 2.8], solid: [{ x: -4.4, z: .35, yaw: .12, hx: 1.9, hz: .62, h: 2.6 }, { x: -.9, z: -.35, yaw: .1, hx: 2, hz: .75, h: 2.9 }, { x: 2.4, z: -.5, hx: 1.9, hz: .85, h: 2.8 }, { x: 5.1, z: -.3, hx: 1.05, hz: .85, h: 4 }], far: 280 });
  // (its chin is broken through at the right, and it is open toward +z: two ways out)
  const bow = [[-1.42, 1.35], [-.98, 1.2], [-.52, 1.3], [-.06, 1.1], [1.02, 1], [1.42, 1.3]].map(([a, hx]) => ({ x: Math.sin(a) * 5.05, z: -Math.cos(a) * 4.75 - .55, yaw: -a, hx, hz: .75, h: 2.5 }));
  P.part('jaw_arc', { size: [13, 4.9, 12.6], solid: [...bow, ...[-1, 1].flatMap(s => [{ x: s * 5.05, z: 1.4, hx: 1, hz: 1.6, h: 2.8 }, { x: s * 5.55, z: 4.5, hx: .62, hz: 1.8, h: 4.2 }])], far: 300 });
  P.part('jaw_gate', { size: [9.8, 8.1, 2], solid: [{ x: -4.15, hx: .62, hz: .6, h: 6 }, { x: 4.15, hx: .62, hz: .6, h: 6 }, { hx: 3.6, hz: .5, y0: 5, h: 7.8 }], far: 300 });
  P.part('gum_ridge', { size: [7.2, 1.55, 2.6], solid: { hx: 3.25, hz: .9, h: .95 }, far: 180 });
  // On the ground.
  P.part('teeth_loose', { size: [1.7, .24, 1.5], far: 60, keep: .5 });
  P.part('clay_plates', { size: [3.3, .24, 3.1], far: 75, keep: 1.3, shadow: false });
  P.part('clay_heave', { size: [4.8, .5, 4.7], far: 120, keep: 2, shadow: false });

  /* ---------------------------------------------------------------- tools of the trade */
  // Where a thing stands on the ground: discs [x, z, r] that cover its solids, for looking whether there is room.
  const FEET = new Map();
  function feet(p) {
    let l = FEET.get(p); if (l) return l; l = [];
    for (const q of p.solids) {
      if (q.y0 > 1.7) continue; if (q.r) { l.push([q.x, q.z, q.r]); continue; }
      const long = Math.max(q.hx, q.hz), r = Math.min(q.hx, q.hz), n = Math.max(1, Math.ceil(long / r / 1.3)), a = q.yaw + (q.hx > q.hz ? 0 : -PI / 2);
      for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1) * 2 - 1) * (long - r) : 0; l.push([q.x + Math.cos(a) * t, q.z - Math.sin(a) * t, r]); }
    }
    if (!l.length) l.push([0, 0, Math.min(p.keep, .8)]);
    FEET.set(p, l); return l;
  }
  // The lamps of the block being made: past `most` a candle burns without lighting the ground.
  let lamps = 0, most = 16;
  function light(b, x, y, z, reach, power) { if (lamps < most) { lamps++; b.lamp(x, y, z, 0, 1, { reach, power }); } }
  // A place in the block with directions of its own: u to the right, v toward the front, turned (a) and mirrored (m -1), so a
  // composition is written once, straight, and can stand anywhere.
  class Frame {
    constructor(b, x, z, a = 0, m = 1) { this.b = b; this.x = x; this.z = z; this.a = a; this.c = Math.cos(a); this.n = Math.sin(a); this.m = m; }
    X(u, v) { return this.x + u * this.m * this.c + v * this.n; }
    Z(u, v) { return this.z + v * this.c - u * this.m * this.n; }
    at(u, v, a = 0) { return new Frame(this.b, this.X(u, v), this.Z(u, v), this.a + a * this.m, this.m); }
    // Stands a thing where every foot of it finds room, `air` metres from the next one, and speaks for that ground.
    set(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0, air = .5) {
      const b = this.b, p = PARTS.get(part), x = this.X(u, v), z = this.Z(u, v), a = this.a + yaw * this.m, c = Math.cos(a), n = Math.sin(a); if (!p) return b.put(part, x, z, a, s, y, tx, tz * this.m);
      if (x < .5 || z < .5 || x > SIDE - .5 || z > SIDE - .5) return false; const l = feet(p);
      for (const f of l) if (!b.free(x + (f[0] * c + f[1] * n) * s, z + (f[1] * c - f[0] * n) * s, f[2] * s + air)) return false;
      for (const f of l) if (p.solids.length || f[2] > 1) b.reserve(x + (f[0] * c + f[1] * n) * s, z + (f[1] * c - f[0] * n) * s, f[2] * s);
      b.add(part, x, z, a, s, y, tx, tz * this.m); return true;
    }
    // The same, asking for one round piece of ground instead of every foot's: cheaper, for things by the hundred.
    round(part, s = 1, y = 0, tx = 0, tz = 0) {
      const b = this.b, p = PARTS.get(part), r = p.reach * s * .8; if (!b.free(this.x, this.z, r, .4)) return false;
      b.reserve(this.x, this.z, r); b.add(part, this.x, this.z, this.a, s, y, tx, tz); return true;
    }
    // The same whatever is there, for things that lean on others or hang from them; never on a road.
    add(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) { const x = this.X(u, v), z = this.Z(u, v); if (x < 0 || z < 0 || x > SIDE || z > SIDE || this.b.roadGap(x, z) < .4) return false; this.b.add(part, x, z, this.a + yaw * this.m, s, y, tx, tz * this.m); return true; }
    keep(u, v, r) { this.b.reserve(this.X(u, v), this.Z(u, v), r); }
    paint(ch, u, v, r, value = 1, soft = .6) { this.b.paint(ch, this.X(u, v), this.Z(u, v), r, value, soft); }
    strip(ch, u0, v0, u1, v1, half, value = 1, soft = .6) { this.b.strip(ch, this.X(u0, v0), this.Z(u0, v0), this.X(u1, v1), this.Z(u1, v1), half, value, soft); }
    grave(u, v) { const x = this.X(u, v), z = this.Z(u, v); if (x > 1.5 && z > 1.5 && x < SIDE - 1.5 && z < SIDE - 1.5) this.b.grave(x, z); }
    lamp(u, y, v, reach = 7, power = 1) { light(this.b, this.X(u, v), y, this.Z(u, v), reach, power); }
  }
  const spread = (b, v) => (b.rnd() + b.rnd() - 1) * v;                         // -v..v, mostly near nothing

  // A tooth as the ground left it: sunk, leaning, the clay thrown up round the large ones.
  const HEIGHT = { molar_a: 3.6, molar_b: 4.7, premolar: 2.9, fang_a: 6, fang_b: 7, tooth_small: .9, root_claws: 3.2, tooth_crowd: 4.7 };
  function tooth(f, part, u, v, yaw = 0, s = 1, { tilt = .1, sink = .16, tx = 0, tz = 0, air = .5, heave = .4 } = {}) {
    const b = f.b, h = HEIGHT[part] || 2; if (!f.set(part, u, v, yaw, s, -h * s * sink * (.3 + b.rnd()), tx + spread(b, tilt), tz + spread(b, tilt), air)) return false;
    if (h * s > 2.4 && part !== 'tooth_crowd' && b.rnd() < heave) f.add('clay_heave', u, v, b.rnd() * TAU, (part[0] === 'f' ? .62 : .98) * (h * s > 5 ? 1.15 : 1) * b.rand(.9, 1.1), -.05);
    return true;
  }
  // Candles set down, and their light.
  function candles(f, u, v, y = 0, part = 'candles_few') { if (!(y ? f.add(part, u, v, f.b.rnd() * TAU, 1, y) : f.set(part, u, v, f.b.rnd() * TAU, 1, 0, 0, 0, .1))) return false; f.lamp(u, y + .7, v, part === 'candles_few' ? 6.5 : 9, 1); return true; }
  // A hooked fang with a lantern on its chain (which hangs a metre before the middle of it).
  function gallows(f, u, v, yaw = 0, s = 1) { if (!f.set('fang_b', u, v, yaw, s, 0, 0, 0, .6)) return false; hang(f, u, v, yaw, s, .07, 2.78, 1.01, 11); return true; }
  // Hangs a lantern from what stands at (u, v): x, y, z in that thing's own space. (A mirrored frame turns things, it does not mirror them.)
  function hang(f, u, v, yaw, s, x, y, z, reach) { const b = f.b, a = f.a + yaw * f.m, c = Math.cos(a), n = Math.sin(a), X = f.X(u, v) + (x * c + z * n) * s, Z = f.Z(u, v) + (z * c - x * n) * s; if (X < 0 || Z < 0 || X > SIDE || Z > SIDE) return; b.add('lantern', X, Z, a, 1.25, y * s); light(b, X, y * s + .2, Z, reach, 1.1); }
  // What lies on the clay: flakes curling as they dried, small teeth, in patches with nothing between them.
  function litter(f, u, v, r, n) { const b = f.b; for (let i = 0; i < n; i++) { const a = b.rnd() * TAU, q = Math.sqrt(b.rnd()) * r, k = b.rnd(); f.set(k < .5 ? 'clay_plates' : k < .86 ? 'teeth_loose' : 'bones_loose', u + Math.sin(a) * q, v + Math.cos(a) * q, b.rnd() * TAU, b.rand(.8, 1.3), k < .5 ? -.03 : 0, 0, 0, .1); } }

  /* ---------------------------------------------------------------- the compositions, each about its own middle */
  // Nine molars in council round one candle; those who came late stand behind.
  function council(f) {
    const b = f.b, R = b.rand(11.5, 13.5), n = 10, gap = 5; f.paint('silt', 0, 0, R + 3, 1); f.paint('wax', 0, 0, 2.6, .9); f.paint('bone', 0, 0, 5, .5);
    f.set('candle_tall', 0, 0, 0, 1.15); f.lamp(0, 2.5, 0, 17, 1.25); for (let i = 0; i < 4; i++) f.set('candles_few', Math.sin(i * 1.7) * 1.3, Math.cos(i * 1.7) * 1.3, i, 1, 0, 0, 0, 0);
    for (let i = 0; i < n; i++) {
      if (i === gap) continue; const a = i / n * TAU + PI + spread(b, .05), r = R + spread(b, .8), g = f.at(Math.sin(a) * r, Math.cos(a) * r, a + PI), k = b.rnd();
      if (i === gap + 3) { g.set('tooth_tomb', 0, 0, 0, 1.1, -.2, .06); candles(g, .1, 1.7); } else tooth(g, k < .5 ? 'molar_a' : k < .85 ? 'molar_b' : 'premolar', 0, 0, spread(b, .35), k > .85 ? 1.6 : b.rand(1.05, 1.4), { tx: .12, sink: .2, heave: .7 });
      if (b.rnd() < .55) tooth(g, b.pick(['premolar', 'tooth_small', 'fang_a']), spread(b, 2), -5 - b.rnd() * 4, spread(b, .4), b.rand(.8, 1.3), { tx: .1 });
    }
    f.set('wax_figure_b', -1.9, 2.3, 2.4); litter(f, 3, 4, 9, 7); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; f.grave(Math.sin(a) * 7.2, Math.cos(a) * 7.2); }
  }
  // Jaws sunk on both sides of a way, and at its end the front of one, with lights along the teeth.
  function avenue(f) {
    const b = f.b; f.strip('bone', 0, -46, 0, 46, 3.4, .6, .9); f.strip('silt', 0, -46, 0, 46, 8, 1);
    f.set('jaw_arc', 0, -40, 0, 1, -.1); f.set('candle_bank', -.4, -43.4, 0); f.lamp(-.4, 1.6, -43, 13, 1.2); f.set('tooth_tablet', 2.4, -40.6, -.5, 1, -.1); candles(f, -3.2, -36.5);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const v = -24.5 + i * 15.6 + s * 1.4, k = b.rnd(); if (i === 3 && s > 0) { f.set('incisors_a', s * 7, v, -s * PI / 2 + .3, 1, -.4, .1); continue; }
      if (k < .14) { tooth(f, 'root_claws', s * 7.2, v, b.rnd() * 6, 1.2); tooth(f, 'molar_a', s * 7.6, v + 4.4, -s * PI / 2, 1, { tx: .12 }); } else f.set('jaw_side', s * b.rand(6.7, 7.3), v, -s * PI / 2 + spread(b, .1), b.rand(.95, 1.1), -.1 - b.rnd() * .5, .05, spread(b, .05));
      if ((i + (s > 0 ? 1 : 0)) % 2 === 0) candles(f, s * 4.6, v + b.rand(-2, 2), 0, 'candles_many'); else f.set('teeth_loose', s * 4, v, b.rnd() * 6);
    }
    for (const s of [-1, 1]) { gallows(f, s * 5.6, 38 + s, -s * 1.9, 1); tooth(f, 'fang_a', s * 9.5, 41, 0, 1.2, { tz: s * .1 }); }
    for (let i = 0; i < 8; i++) f.grave(spread(b, 3), -30 + i * 9); litter(f, -16, 10, 9, 5); litter(f, 17, -14, 9, 5);
  }
  // A palisade of front teeth as far as one sees, and one gap.
  function stockade(f) {
    const b = f.b, w = u => 5 * Math.sin(u / 17 + 1) + 2 * Math.sin(u / 7); f.paint('silt', 0, 0, 26, 1); f.strip('bone', 0, 26, 0, -18, 2.4, .6, .9);
    f.set('incisors_b', 0, w(0), Math.atan2(-(w(3) - w(-3)), 6), 1, -.15);
    for (const s of [-1, 1]) for (let i = 1; i < 8; i++) { const u = s * (1.05 + i * 6.35), e = s * .5, t = Math.atan2(-(w(u + e) - w(u - e)) * s, 1), k = b.rnd(); if (i > 5 && k < .4) { if (k < .2) tooth(f, 'premolar', u, w(u), t, 1); continue; } f.set('incisors_a', u, w(u), t + (b.rnd() < .5 ? PI : 0), b.rand(.96, 1.02), -b.rnd() * .5, spread(b, .1), spread(b, .05), .1); }
    for (const s of [-1, 1]) { f.set('brazier', s * 4.4, w(0) + 2.6); f.lamp(s * 4.4, 1.7, w(0) + 2.6, 14, 1); }
    f.set('tooth_tomb', 0, w(0) - 15, 0, 1.15, -.15); candles(f, -.7, w(0) - 13, 0, 'candles_many'); candles(f, 1, w(0) - 13.3);
    for (let i = 0; i < 12; i++) { const u = (i % 6 - 2.5) * 4.6 + spread(b, .8), v = w(0) - 21 - Math.floor(i / 6) * 6 + spread(b, .8); if (b.rnd() < .8) stone(f, u, v, 0); }
    for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1; tooth(f, 'fang_a', s * b.rand(12, 34), w(0) - b.rand(9, 20), b.rnd() * 6, b.rand(.8, 1.3)); } litter(f, 6, 16, 10, 8);
  }
  // One fang as high as a house, collared, with a light on its chain, and nothing else for forty metres.
  function lone(f) {
    const b = f.b; f.paint('silt', 0, 0, 34, 1); f.set('fang_great', 0, 0, 0, b.rand(.95, 1.12), -.3, -.04, spread(b, .08)); f.add('clay_heave', 0, -.3, 1, 1.05); hang(f, 0, 0, 0, 1, .12, 1.72, 1.91, 15); f.lamp(0, 5, 3.4, 12, .5);
    for (let i = 0; i < 9; i++) { const a = -1.2 + i * .3 + spread(b, .1), r = b.rand(4, 6.4); f.set(i % 3 ? 'tooth_small' : 'stone_incisor_b', Math.sin(a) * r, Math.cos(a) * r, a + PI, b.rand(.8, 1.2), -.08, .12, spread(b, .2)); }
    f.set('candles_many', .4, 3.4, 0); candles(f, -2.4, 2.8); f.set('wax_figure_a', 1.9, 4.4, PI + .3); f.keep(0, 0, 24);
    for (let i = 0; i < 16; i++) { const a = b.rnd() * TAU, r = b.rand(8, 23); f.b.add('clay_plates', f.X(Math.sin(a) * r, Math.cos(a) * r), f.Z(Math.sin(a) * r, Math.cos(a) * r), b.rnd() * 6, b.rand(.8, 1.3), -.03); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .3; f.grave(Math.sin(a) * 14, Math.cos(a) * 14); }
  }
  // A headstone of tooth, leaning, and the grave before it.
  function stone(f, u, v, yaw) { const b = f.b, k = b.rnd(), part = k < .36 ? 'stone_incisor_a' : k < .62 ? 'stone_incisor_b' : 'tooth_small'; if (!f.set(part, u, v, yaw + spread(b, .3), part === 'tooth_small' ? b.rand(1, 1.7) : b.rand(.85, 1.2), -b.rnd() * .25, spread(b, .22), spread(b, .2), .15)) return; if (b.rnd() < .4) { f.paint('loam', u + Math.sin(yaw) * 1.4, v + Math.cos(yaw) * 1.4, 1.5, .34, .9); f.grave(u + Math.sin(yaw) * 2, v + Math.cos(yaw) * 2); } }
  // Small teeth in ranks like a kirkyard, a tomb at the head of them, somebody still there.
  function kirkyard(f) {
    const b = f.b; f.paint('silt', 0, 0, 32, .9); f.strip('bone', 0, -14, 0, 28, 2, .55, .9);
    f.set('tooth_tomb', 0, -20, 0, 1.25, -.15); candles(f, -1, -17.6, 0, 'candles_many'); candles(f, 1.1, -17.8); for (const s of [-1, 1]) { gallows(f, s * 5.4, -20.5, -s * .5, .95); f.set('tooth_tablet', s * 9.4, -20, -s * .25, 1, -.1, -.06); }
    for (let j = 0; j < 9; j++) for (let i = -5; i <= 5; i++) { if (!i || noise((f.x + i * 4) / 11, (f.z + j * 5) / 11, 811, b.seed) < .3) continue; const u = i * 3.9 + (i > 0 ? -.6 : .6) + spread(b, .7), v = -13 + j * 4.7 + spread(b, .7); if (b.rnd() < .06) tooth(f, 'premolar', u, v, spread(b, .4), b.rand(.7, .95)); else stone(f, u, v, 0); }
    for (const [u, v] of [[-7.4, -5.6], [8.8, 3], [-13, 10], [4.6, 15.5]]) candles(f, u + spread(b, 1), v + spread(b, .5)); f.set('wax_figure_c', -5.3, 1.6, PI + .4); f.set('wax_figure_a', 2.6, -12.6, PI); f.set('root_claws', -22, 6, 2, 1.1, -.4); litter(f, 14, 20, 9, 6);
  }
  // Molars hollowed out to live or pray in, their doors toward one fire; one of them has gone dark.
  function village(f) {
    const b = f.b, n = b.chance(.5) ? 5 : 4, dark = 1 + Math.floor(b.rnd() * (n - 1)); f.paint('silt', 0, 0, 24, .7); f.paint('bone', 0, 0, 8, .8); f.paint('wax', 0, 0, 2.4, .6);
    f.set('brazier', 0, 0, 0, 1.2); f.lamp(0, 1.9, 0, 15, 1); f.set('candles_many', 1.6, .9, 1); f.set('pew', -2.8, 1.1, PI / 2 - .2); f.set('pew', 1.2, -3, .2);
    for (let i = 0; i < n; i++) {
      const a = (i + .5) / n * TAU * .86 + .75 + spread(b, .1), r = b.rand(12.5, 15.5), g = f.at(Math.sin(a) * r, Math.cos(a) * r, a + PI + spread(b, .25)); if (!g.set('molar_hut', 0, 0, 0, b.rand(1, 1.12), -.04, 0, spread(b, .035), .8)) continue;
      g.strip('bone', 0, 2.4, 0, r - 4, 1.3, .65, .9); if (i !== dark) { g.lamp(0, 1.5, -.5, 8, 1.1); g.paint('wax', 0, 0, 2, .9); if (b.rnd() < .7) candles(g, -1.9, 3.3); } else g.lamp(0, .8, -.5, 4, .5);
      tooth(g, b.pick(['fang_a', 'premolar', 'root_claws']), b.pick([-1, 1]) * 5, -2.5 - b.rnd() * 3, b.rnd() * 6, b.rand(.8, 1.1)); if (b.rnd() < .7) g.set('tooth_tablet', 2.9, 2.6, -.35, 1, -.1); g.grave(1.5, 6);
    }
    gallows(f, 1, 8.5, .4); for (let i = 0; i < 5; i++) stone(f, -7 + i * 2.7 + spread(b, .5), -22 + spread(b, 1), 0); for (let i = 0; i < 6; i++) f.grave(Math.sin(i * 1.05) * 6, Math.cos(i * 1.05) * 6); litter(f, 0, 20, 8, 5);
  }
  // A jaw set up as a gate, and beyond it the split tooth with candles where its nerve was.
  function gate(f) {
    const b = f.b; f.strip('bone', 0, 30, 0, -16, 2.8, .6, .9); f.paint('silt', 0, 0, 26, .9); f.set('jaw_gate', 0, 8, 0, 1.08, -.2); f.b.add('lantern', f.X(0, 8), f.Z(0, 8), f.a, 1.3, 5.34); f.lamp(0, 5.4, 8, 15, 1);
    f.set('tooth_split', 0, -14, 0, 1.12, -.1); f.lamp(0, 3.2, -14.6, 13, 1.3); for (let i = 0; i < 5; i++) f.set(i % 2 ? 'candles_many' : 'candles_few', Math.sin(i * 1.35 - 2.7) * 4.2, -11.6 + Math.cos(i * 1.35 - 2.7) * 3.4, i, 1, 0, 0, 0, .1); f.lamp(-3, .9, -10, 7, .9);
    for (const s of [-1, 1]) { f.set('gum_ridge', s * 9.4, 6.6, s * .22, 1.1, -.1); f.set('gum_ridge', s * 17.4, 3.4, s * .5, 1.05, -.3, 0, .06); tooth(f, 'root_claws', s * b.rand(8, 10), -4 + spread(b, 2), b.rnd() * 6, b.rand(1, 1.35), { sink: .1 }); tooth(f, 'root_claws', s * b.rand(14, 19), -13 + spread(b, 3), b.rnd() * 6, b.rand(.8, 1.2)); tooth(f, 'fang_a', s * 6.4, 13 + s, s * PI / 2, 1, { tz: -s * .08 }); tooth(f, 'tooth_small', s * 4.2, 14, 0, 1.4); }
    for (let i = 0; i < 9; i++) f.grave(spread(b, 9), -5 + i * 2.4); litter(f, 0, 0, 13, 9);
  }
  // Rows as at Carnac: high as a man and a half at the head, knee-high where they end, and at the head a half ring.
  function ranks(f) {
    const b = f.b; f.paint('silt', 0, 0, 34, 1); f.set('tooth_tablet', 0, -27, 0, 1.35, -.15); f.set('candle_bank', 0, -25.4, 0); f.lamp(0, 1.7, -24.9, 14, 1.25); for (let i = -3; i <= 3; i++) if (i) { const a = i * .42; tooth(f, i % 2 ? 'fang_a' : 'molar_b', Math.sin(a) * 13, -17 - Math.cos(a) * 13, -a, i % 2 ? 1.15 : 1, { tx: .14, tilt: .05 }); }
    for (let i = -2; i <= 2; i++) for (let j = 0; j < 10; j++) {
      const k = 1 - j / 10, u = i * 6.6 * (1 - .1 * k) + spread(b, .7), v = -13 + j * 5 + spread(b, .7), h = (.8 + 3.2 * k * k) * b.rand(.8, 1.25); if (b.rnd() < .1) continue;
      const part = h > 2.6 ? b.pick(['molar_a', 'molar_b', 'premolar']) : h > 1.5 ? 'premolar' : 'tooth_small'; tooth(f, part, u, v, PI + spread(b, .5), h / HEIGHT[part] * 1.12, { sink: .12, heave: .25 }); if (j % 3 === 1) f.grave(u + 3.3, v);
    }
    for (const [u, v] of [[-3.2, 1], [3.5, 14], [-9.6, 22]]) candles(f, u, v); litter(f, 9, 8, 14, 8);
  }

  /* ---------------------------------------------------------------- what runs across the blocks */
  // Rows of teeth that cross the country in long bends and know nothing of blocks, swelling and dying away again.
  function rows(b, busy) {
    const f = new Frame(b, 0, 0), s = b.seed;
    for (const [axis, every, salt] of [['x', 173, 821], ['z', 211, 827]]) {
      const alongX = axis === 'x', base = alongX ? b.x0 : b.z0, cross = alongX ? b.z0 : b.x0;
      for (let k = Math.floor((cross - 40) / every) - 1; k * every < cross + SIDE + 60; k++) for (let i = Math.ceil(base / 6.4); i * 6.4 < base + SIDE; i++) {
        const r0 = hash(i, k, salt + 5, s), t = (i + (r0 - .5) * .7) * 6.4, full = noise(i * 6.4 / 74, k * 5.7, salt, s); if (full < .46 || t < base || t >= base + SIDE) continue;
        const c = q => (k + .5) * every + (noise(q / 130, k * 3.3, salt + 1, s) - .5) * 90 - cross, q = c(t), r = hash(i, k, salt + 2, s), h = (full - .46) / .54 * 1.5 + r * .45;
        if (q < 3 || q > SIDE - 3 || r < .1 || busy(alongX ? t - base : q, alongX ? q : t - base)) continue; const yaw = (alongX ? 0 : PI / 2) + (r - .5) + (r0 < .5 ? PI : 0);
        tooth(f, h > .95 ? (r < .3 ? 'molar_b' : r < .62 ? 'fang_a' : r < .8 ? 'molar_a' : 'tooth_crowd') : h > .45 ? (r < .45 ? 'premolar' : r < .75 ? 'fang_a' : 'molar_a') : 'tooth_small', alongX ? t - base : q, alongX ? q : t - base, yaw, h > .45 ? .55 + h * .35 + r0 * .3 : 1.2 + r, { tilt: .22, air: 1 });
      }
    }
  }
  // The last of the way to the Stair, and wherever the Processional crosses this land: teeth stand on both sides like a crowd
  // at a burial, the small in front, the great behind, all leaning toward the way. What is over the way stays open.
  const CROWD = [
    [3.2, 4.6, .2, [['premolar', .55], ['stone_incisor_a', 1.05], ['fang_a', .36], ['stone_incisor_b', 1.1], ['tooth_small', 1.7]]],
    [7, 5.8, .2, [['premolar', .95], ['fang_a', .62], ['incisors_a', .8], ['molar_b', .55], ['fang_a', .75]]],
    [12.4, 7.2, .2, [['molar_b', .9], ['tooth_crowd', .95], ['fang_a', 1.1], ['tooth_crowd', 1.1], ['fang_a', 1.25]]],
    [19.5, 8.6, .22, [['fang_b', 1.15], ['molar_b', 1.35], ['tooth_crowd', 1.45], ['fang_a', 1.65], ['fang_b', 1.3]]],
    [29, 11.5, .2, [['fang_a', 2.1], ['molar_b', 1.8], ['fang_b', 1.7], ['fang_a', 1.85]]]
  ];
  function crowd(b) {
    let there = false;
    for (const r of b.roads) if (r.id === 'processional') for (const side of [-1, 1]) CROWD.forEach(([off, step, lean, kinds], row) => {
      for (let i = Math.ceil(b.z0 / step); i * step < b.z0 + SIDE; i++) {
        const w = q => hash(i, side * 7 + row, 830 + q, b.seed), t = i * step + (w(0) - .5) * step * .3, d = r.half + off + (w(1) - .5) * 1.6, x = r.c(t) + side * d - b.x0, z = t - b.z0; if (x < 1 || x > SIDE - 1) continue; there = true;
        if (((t % 43) + 43) % 43 < 6.4 && row < 4) continue;                    // (a lane out to the side every forty metres)
        const [part, s] = kinds[Math.floor(w(2) * kinds.length)], f = new Frame(b, x, z, -side * PI / 2 + (w(3) - .5) * .5), size = s * (.85 + w(4) * .3), tx = lean * (.6 + w(5) * .8), back = w(9) < .5 && /^(fang_a|molar|premolar)/.test(part) ? -1 : 1;
        if (back < 0) f.a += PI;                                                // (half of them show their back, or neighbours would look like copies)
        // (what is tilted lifts its heel: it stands as much deeper)
        if (!f.round(part, size, -.1 - (HEIGHT[part] || 1.8) * size * .03 * w(8) - tx * size * (HEIGHT[part] > 3 ? 1.1 : .5), (part === 'fang_b' ? tx * .5 : tx) * back, (w(6) - .5) * .16)) continue;
        if (back < 0) f.a -= PI;
        if (part === 'fang_b' && row < 4 && w(7) < .6) hang(f, 0, 0, 0, size, .07, 2.7, 1.2, 10);
        if (!row && i % 5 === 0) candles(f, 1.4, .4, 0, i % 10 ? 'candles_few' : 'candles_many'); else if (row < 2 && w(7) > .8) f.set('candles_few', .9, .9, i, 1, 0, 0, 0, 0);
        if (row === 1 && w(7) < .4) f.grave(2.8, 1);
      }
    });
    return there;
  }

  /* ---------------------------------------------------------------- the land */
  const PLANS = [council, avenue, lone, village, kirkyard, gate, stockade, ranks], WIDE = [17, 46, 26, 22, 26, 22, 30, 32];
  // Which composition a block has: no two of nine neighbours the same.
  const plan = (bx, bz, seed) => (((bx * 3 + bz * 2 + seed) % 8) + 8) % 8;
  P.land('teeth', {
    name: 'The Field of Teeth', ground: { silt: .82, bone: .06, wet: .05 },
    which: (bx, bz, seed) => PLANS[plan(bx, bz, seed)].name,
    make(b) {
      lamps = 0; most = 8; const k = plan(b.bx, b.bz, b.seed), near = crowd(b), r = WIDE[k]; most = 16;
      // the middle of things: off the roads, landmarks and the border, as near the block's own middle as that allows
      let x = HALF, z = HALF, best = -1e9; for (let i = 0; i < 9; i++) { const u = HALF + spread(b, near ? 44 : 18), v = HALF + spread(b, near ? 34 : 18), q = (b.free(u, v, Math.min(r * .5, 14), 2) ? 20 : 0) + Math.min(r, b.roadGap(u, v)) - Math.hypot(u - HALF, v - HALF) * .3; if (q > best) { best = q; x = u; z = v; } }
      const f = new Frame(b, x, z, Math.floor(b.rnd() * 4) * PI / 2 + spread(b, .3), b.chance(.5) ? -1 : 1);
      if (best > 0) PLANS[k](f);
      rows(b, (u, v) => Math.hypot(u - x, v - z) < r + (k === 2 ? 14 : 5));
      // far things to steer by, alone
      const flat = new Frame(b, 0, 0); for (let i = 0; i < 5; i++) { const u = b.rand(6, SIDE - 6), v = b.rand(6, SIDE - 6); if (Math.hypot(u - x, v - z) > r + 8 && tooth(flat, b.pick(near ? ['fang_a', 'molar_b', 'premolar'] : ['fang_a', 'molar_a', 'molar_b', 'root_claws', 'premolar', 'gum_ridge']), u, v, b.rnd() * TAU, b.rand(.9, 1.4), { tilt: .3, air: 3 })) litter(flat, u, v, 5, 3); }
      for (let i = 0; i < 3; i++) litter(flat, b.rand(10, SIDE - 10), b.rand(10, SIDE - 10), 7, 4);
      for (let i = 0; i < 7; i++) flat.grave(b.rand(6, SIDE - 6), b.rand(6, SIDE - 6));
      if (b.chance(.2)) { const a = b.rnd() * TAU, u = f.X(Math.sin(a) * 4, Math.cos(a) * 4), v = f.Z(Math.sin(a) * 4, Math.cos(a) * 4); if (b.free(u, v, .5)) b.loot(b.pick(['ammo', 'ammo', 'med', 'med', 'cells']), u, v); }
    }
  });

  return P;
});
