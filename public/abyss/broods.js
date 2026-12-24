// The Hollow: the Broods, the womb of the great body, where the Hollow Mother's creatures grow. Leathery sacs in clutches,
// skins stretched on ribs, combs of cells, cords along the ground; warm, wet, quiet, waiting. Shapes: scripts/abyss/build/broods.mjs.
//
// What grows in the sacs is full-grown and folded: a long limb, a hand too large, a row of teeth. Never anything small, never
// anything of a child. A few sacs hold a rotten amber light, and what lies in them stands before it as a shadow.
//
//   PLANS      nine compositions, one a block; choose() deals them so that no two neighbours are alike
//   place()    a frame of its own in a block: (u, v) metres round its middle, turned and mirrored
//   cords()    ropes of flesh that run on through the whole country, from block to block
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, BLOCK } = P, PI = Math.PI, HALF = PI / 2, TAU = PI * 2;
  const mod = (a, n) => ((a % n) + n) % n, facing = (dx, dz) => Math.atan2(dx, dz);
  const ROT = [.95, .68, .2];                        // the light in the sacs: rotten amber, weak

  /* ---------------------------------------------------------------- parts */
  P.part('egg', { size: [.9, 1.3, .9], solid: { r: .4, h: 1.2 }, far: 90 });
  P.part('egg_lit', { size: [.9, 1.42, .9], solid: { r: .42, h: 1.3 }, far: 130 });
  P.part('egg_great', { size: [1.85, 2.88, 1.85], solid: { r: .84, h: 2.8 }, far: 200 });
  P.part('egg_tall', { size: [1.7, 3.3, 1.7], solid: { r: .74, h: 3.1 }, far: 200 });
  P.part('egg_open', { size: [1.75, 1.28, 1.72], solid: { r: .46, h: .8 }, far: 90 });
  P.part('egg_cluster', { size: [3, 1.7, 2.6], solid: { hx: 1.15, hz: .9, h: 1.4 }, far: 160 });
  P.part('egg_shells', { size: [1.55, .45, 1.45], far: 60, shadow: false });
  P.part('cord', { size: [6, .5, 1], far: 80, shadow: false });
  P.part('cord_knot', { size: [2.8, 1.3, 2.4], solid: { r: 1.02, h: 1 }, far: 120 });
  P.part('flesh_bank', { size: [5, 1.3, 3.3], solid: { hx: 2.05, hz: 1.2, h: 1.1 }, far: 150 });
  P.part('flesh_pillar', { size: [4.4, 11, 4.4], solid: { r: 1.1, h: 10 }, far: 260, keep: 1.8 });
  P.part('sac_rib', { size: [2.7, 4.7, 1.25], solid: [{ x: -1.12, r: .24, h: 3 }, { x: .42, z: .1, r: .55, y0: 2, h: 4 }], far: 190, keep: 1.6 });
  P.part('egg_crook', { size: [2.9, 5, 1], solid: [{ x: -.9, r: .34, h: 4.4 }, { x: 1.05, r: .42, y0: 2.7, h: 4.2 }], far: 190, keep: 1.4 });
  P.part('egg_stalk', { size: [1.3, 40, 1.1], solid: { r: .5, h: 4.6 }, far: 230, keep: .9 });                 // hangs out of the dark; its origin on the ground below
  P.part('brood_tent', { size: [7.8, 5.8, 7], solid: [-1, 1].map(s => ({ x: s * 3.35, hx: .32, hz: 3.2, h: 3.4 })), roof: { hx: 3, hz: 3.1, h: 4.3 }, far: 230 });
  P.part('membrane_wall', { size: [5.7, 5.8, .8], solid: [{ hx: 2.3, hz: .2, h: 3.7 }, { x: -2.35, r: .26, h: 5 }, { x: 2.35, r: .26, h: 5 }], far: 190 });
  P.part('membrane_shadow', { size: [5.7, 5.8, .8], solid: [{ hx: 2.3, hz: .2, h: 3.7 }, { x: -2.35, r: .26, h: 5 }, { x: 2.35, r: .26, h: 5 }], far: 230 });
  P.part('membrane_great', { size: [17, 17.3, 2.4], solid: [{ x: -6.6, r: .75, h: 12 }, { x: 6.9, r: .75, h: 12 }], far: 320, keep: 7.4 });
  P.part('nest_wall', { size: [7.2, 5.6, 2], solid: { hx: 3.1, hz: .8, h: 4.2 }, far: 220 });
  P.part('nest_low', { size: [6.2, 3, 1.8], solid: { hx: 2.7, hz: .7, h: 1.8 }, far: 160 });
  P.part('nest_tower', { size: [3.8, 11.2, 3.5], solid: { r: 1.45, h: 9 }, far: 260, keep: 2.2 });
  P.part('birth_pool', { size: [5.4, 1.55, 5.5], solid: Array.from({ length: 10 }, (_, k) => { const a = .92 + k * .494; return { x: Math.sin(a) * 2.2, z: Math.cos(a) * 2.1, r: .52, h: .75 }; }), far: 130, keep: 3 });
  P.part('moult', { size: [2.2, 3.2, 1.6], solid: { r: .5, h: 2.9 }, far: 140, keep: .9 });
  P.part('moult_up', { size: [2.4, 4.35, 1.6], solid: { r: .5, h: 2.9 }, far: 150, keep: .9 });
  P.part('moult_fallen', { size: [3.1, .45, 2.6], far: 80, keep: 1.4 });

  // The parts that hold light: how far along their x, how high, its reach in metres, its power.
  const GLOWS = { egg_lit: [0, 1.1, 4.5, .6], egg_great: [0, 1.7, 7, .8], egg_cluster: [.3, 1, 4.5, .5], sac_rib: [.42, 2.2, 8, .8], egg_crook: [1.05, 2.9, 8, .8], egg_stalk: [0, .5, 7, .7], membrane_shadow: [0, 2.2, 8, .8] };

  /* ---------------------------------------------------------------- the tools of a composition */
  // A place in a block: (u, v) metres round (cx, cz), turned by `turn` and mirrored when `flip`. +v is its front.
  function place(c, cx, cz, turn, flip) {
    const { b } = c, C = Math.cos(turn), N = Math.sin(turn), f = flip ? -1 : 1, X = (u, v) => cx + f * u * C + v * N, Z = (u, v) => cz - f * u * N + v * C, Y = yaw => f * yaw + turn;
    const F = {
      b, c, X, Z, Y,
      room: (u, v, r) => { const x = X(u, v), z = Z(u, v); return x > 0 && z > 0 && x < BLOCK && z < BLOCK && b.free(x, z, r); },
      add: (name, u, v, yaw = 0, s = 1, y = 0, tx, tz) => {
        c.n++; b.add(name, X(u, v), Z(u, v), Y(yaw), s, y, tx, tz);
        // (what holds light sheds a little, as long as the block may have lamps)
        const l = GLOWS[name]; if (l && c.lamps < 6 && l[1] * s + y < 4.4) { const a = Y(yaw), x = X(u, v), z = Z(u, v); c.lamps++; b.lamp(x + Math.cos(a) * l[0] * s, l[1] * s + y, z - Math.sin(a) * l[0] * s, ROT, 1, { reach: l[2] * Math.sqrt(s), power: l[3] }); }
      },
      // r: the ground it keeps when that is not the part's own reach
      put: (name, u, v, yaw = 0, s = 1, y, tx, tz, r = P.PARTS.get(name).keep * s) => { if (!F.room(u, v, r)) return false; b.reserve(X(u, v), Z(u, v), r); F.add(name, u, v, yaw, s, y, tx, tz); return true; },
      // something long (w metres along its own x): it keeps a strip, so that others may stand close behind it
      wall: (name, u, v, yaw, w, s = 1, r = 1, tx = 0, tz = 0) => { const du = Math.cos(yaw) * w / 3, dv = -Math.sin(yaw) * w / 3, at = [-1, 0, 1].map(k => [u + du * k, v + dv * k]); if (!at.every(p => F.room(p[0], p[1], r))) return false; for (const p of at) b.reserve(X(...p), Z(...p), r); F.add(name, u, v, yaw, s, 0, tx, tz); return true; },
      reserve: (u, v, r) => b.reserve(X(u, v), Z(u, v), r),
      empty: (u, v, r) => c.empty.push(X(u, v), Z(u, v), r),
      paint: (ch, u, v, r, k, soft, set) => b.paint(ch, X(u, v), Z(u, v), r, k, soft, set),
      strip: (ch, u0, v0, u1, v1, half, k, soft, set) => b.strip(ch, X(u0, v0), Z(u0, v0), X(u1, v1), Z(u1, v1), half, k, soft, set),
      lamp: (u, v, y, color, more) => { c.lamps++; b.lamp(X(u, v), y, Z(u, v), color, 1, more); },
      grave: (u, v) => c.graves.push(X(u, v), Z(u, v)),
      loot: (kind, u, v) => b.loot(kind, X(u, v), Z(u, v))
    };
    return F;
  }
  // A sac, and the ground about it: wet at its foot, and a place beside it where what was in it may come up.
  function egg(F, u, v, { name, s = 1, yaw } = {}) {
    const { b } = F; name = name || (b.chance(.14) ? 'egg_lit' : 'egg'); const big = name === 'egg_great' || name === 'egg_tall';
    if (!F.put(name, u, v, yaw ?? b.rnd() * TAU, s, -.03, b.rand(-.07, .07), b.rand(-.07, .07), big ? 1.2 * s : .52 * s)) return false;
    if (big) F.paint('wet', u, v, 2.6 * s, .62, .7);
    const a = b.rnd() * TAU, d = big ? 2.3 : 1.6; F.grave(u + Math.sin(a) * d, v + Math.cos(a) * d); return true;
  }
  // A clutch: the grown-together ones in the middle, single ones about them.
  function clutch(F, u, v, n = 5, spread = 3.4) {
    const { b } = F, ok = F.put('egg_cluster', u, v, b.rnd() * TAU, b.rand(.85, 1.2), -.04, 0, 0, 1.5); if (ok) F.paint('wet', u, v, 3.2, .55, .8);
    for (let i = 0; i < n; i++) { const a = (i + b.rnd() * .7) / n * TAU, d = b.rand(1.9, spread); egg(F, u + Math.sin(a) * d, v + Math.cos(a) * d, { s: b.rand(.62, 1.15) }); }
    return ok;
  }
  // Water that finds its way: puddles along a line that wanders, wider and narrower.
  function trickle(F, u0, v0, u1, v1, wide = 1.6, deep = .7) {
    const { b } = F, l = Math.hypot(u1 - u0, v1 - v0), n = Math.max(2, Math.round(l / (wide * 1.1))), p = b.rnd() * 9;
    for (let k = 0; k <= n; k++) { const t = k / n, o = Math.sin(t * l / 7 + p) * wide * .8 + Math.sin(t * l / 2.9 + p * 2) * wide * .4; F.paint('wet', u0 + (u1 - u0) * t - (v1 - v0) / l * o, v0 + (v1 - v0) * t + (u1 - u0) / l * o, wide * b.rand(.7, 1.6), deep * b.rand(.75, 1.15), .7); }
  }
  // One that has hatched: open, its shells beside it, a wet track leading away.
  function hatched(F, u, v, away = F.b.rnd() * TAU) {
    const { b } = F; if (!F.put('egg_open', u, v, b.rnd() * TAU, b.rand(.9, 1.15), -.02)) return;
    const du = Math.sin(away), dv = Math.cos(away); trickle(F, u, v, u + du * 7, v + dv * 7, .9, .8); F.add('egg_shells', u + du * 1.7, v + dv * 1.7, b.rnd() * TAU); F.grave(u + du * 3.4, v + dv * 3.4);
  }
  // Cords along a line of points, laid end to end with a little slack.
  function cord(F, pts) {
    const { b } = F;
    for (let k = 1; k < pts.length; k++) { const [u0, v0] = pts[k - 1], [u1, v1] = pts[k], l = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(l / 5.7)); for (let i = 0; i < n; i++) { const t = (i + .5) / n, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t; if (b.roadGap(F.X(u, v), F.Z(u, v)) > 1.5) F.add('cord', u, v, Math.atan2(-(v1 - v0), u1 - u0) + (b.chance(.5) ? PI : 0) + b.rand(-.06, .06), l / n / 5.8, b.rand(-.05, .02)); } }
  }
  // Candles somebody set down: the one warm place in a block of its own.
  function offering(F, u, v, { many = 'candles_many', reach = 8, figure = true } = {}) {
    const { b } = F; if (!F.put(many, u, v, b.rnd() * TAU, 1, 0, 0, 0, .8)) return false; F.paint('wax', u, v, 1.6, .8, .8);
    for (let i = 0; i < 3; i++) { const a = b.rnd() * TAU; F.add('candles_few', u + Math.sin(a) * 1.2, v + Math.cos(a) * 1.2, a); }
    F.lamp(u, v, .75, 0, { reach, power: 1 });
    if (figure) { const a = b.rnd() * TAU; F.put(b.pick(['wax_figure_a', 'wax_figure_b', 'wax_figure_c']), u + Math.sin(a) * 2.2, v + Math.cos(a) * 2.2, facing(-Math.sin(a), -Math.cos(a))); }
    return true;
  }

  /* ---------------------------------------------------------------- the nine compositions */
  const PLANS = {
    // The great one in a wet hollow, its clutches round it in two broken rings, cords from it to each.
    rings(F) {
      const { b } = F; egg(F, 0, 0, { name: 'egg_great', s: 1.25, yaw: b.rand(-.4, .4) }); F.paint('wet', 0, 0, 7.5, .72, .6); F.empty(0, 0, 8);
      const gap = b.rnd() * TAU, open = a => Math.abs(mod(a - gap + PI, TAU) - PI) > .42 && Math.abs(mod(a - gap - 2.4 + PI, TAU) - PI) > .3;
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + b.rand(-.1, .1); if (!open(a)) continue; const u = Math.sin(a) * 12, v = Math.cos(a) * 12; clutch(F, u, v, 3, 2.9); cord(F, [[Math.sin(a) * 1.6, Math.cos(a) * 1.6], [Math.sin(a + .06) * 10, Math.cos(a + .06) * 10]]); }
      for (let k = 0; k < 14; k++) { const a = k / 14 * TAU + b.rand(-.08, .08); if (!open(a)) continue; const d = 23 + b.rand(-1.5, 1.5), u = Math.sin(a) * d, v = Math.cos(a) * d; if (k % 5 === 2) F.put('flesh_bank', u, v, a + b.rand(-.3, .3), b.rand(.8, 1.1)); else if (k % 5 === 4) clutch(F, u, v, 3); else for (let i = 0; i < 2; i++) egg(F, u + b.rand(-1.6, 1.6), v + b.rand(-1.6, 1.6), { s: b.rand(.8, 1.3) }); }
      for (const s of [-1, 1]) F.put('egg_crook', Math.sin(gap + s * .3) * 21, Math.cos(gap + s * .3) * 21, gap + (s > 0 ? PI : 0) + HALF - HALF, b.rand(.95, 1.1));
      F.put('membrane_great', Math.sin(gap + 3.5) * 34, Math.cos(gap + 3.5) * 34, gap + 3.5 + PI, b.rand(.85, 1.05), -.1); hatched(F, Math.sin(gap + 2.4) * 17, Math.cos(gap + 2.4) * 17, gap + 2.4); offering(F, Math.sin(gap) * 4.4, Math.cos(gap) * 4.4, { reach: 9 });
    },
    // Tents end to end, a gallery one walks through; at its end a lit skin, and somebody behind it.
    gallery(F) {
      const { b } = F, bend = b.rand(-.09, .09), pts = []; let u = b.rand(-6, 6), v = 40, g = PI + b.rand(-.12, .12) - bend * 3;
      for (let k = 0; k < 6; k++) { pts.push([u, v, g]); const d = k === 2 ? 13 : 7.6; g += bend; u += Math.sin(g) * d; v += Math.cos(g) * d; }
      trickle(F, pts[0][0], pts[0][1], pts[5][0], pts[5][1], 1.5, .66); F.strip('skin', pts[0][0], pts[0][1], pts[5][0], pts[5][1], 6, 1, .4);
      pts.forEach(([x, z, a], k) => {
        const du = Math.cos(a), dv = -Math.sin(a); if (![-1, 0, 1].every(q => F.room(x + du * 3.3 * q, z + dv * 3.3 * q, .8))) return;
        F.add('brood_tent', x, z, a + (k % 2 ? PI : 0), 1, b.rand(-.12, 0), 0, b.rand(-.02, .02)); for (const q of [-1, 0, 1]) for (const e of [-2, 2]) F.reserve(x + du * 3.4 * q + Math.sin(a) * e, z + dv * 3.4 * q + Math.cos(a) * e, 1.5);
        for (const s of [-1, 1]) if (b.chance(.8)) { const o = 6.2 + b.rnd() * 2; if (b.chance(.35)) F.wall('membrane_wall', x + du * o * s, z + dv * o * s, a + HALF + b.rand(-.5, .5), 5.6); else clutch(F, x + du * (o + 1) * s, z + dv * (o + 1) * s, 3); }
      });
      const [eu, ev, ea] = pts[5], fu = eu + Math.sin(ea) * 9.5, fv = ev + Math.cos(ea) * 9.5; F.wall('membrane_shadow', fu, fv, ea + PI, 5.6, 1.12); F.paint('wet', fu, fv, 5, .7, .7); F.empty(fu, fv, 7);
      const [mu, mv, ma] = pts[2]; F.lamp(mu + Math.sin(ma) * 6.4, mv + Math.cos(ma) * 6.4, 2.6, 0, { reach: 9, power: .9 }); F.add('candle_tall', mu + Math.sin(ma) * 6.4 + Math.cos(ma) * 2.4, mv + Math.cos(ma) * 6.4 - Math.sin(ma) * 2.4, 0); F.add('candles_few', mu + Math.sin(ma) * 6.4 - Math.cos(ma) * 2.2, mv + Math.cos(ma) * 6.4 + Math.sin(ma) * 2.2, 0);
      F.put('egg_stalk', eu + 12, ev + 5, 0, 1, 1.2); F.put('egg_stalk', eu - 11, ev + 9, 2, 1.1, 2.4); offering(F, pts[0][0] + 5.4, pts[0][1] + 5, { reach: 8 });
    },
    // Two ranks of combs that face one another across a hall, a tower at its head.
    hall(F) {
      const { b } = F, W = 8.4, L = 4; trickle(F, 0, -28, 0, 32, 2.2, .7); F.empty(0, 4, 7);
      for (const s of [-1, 1]) for (let k = -L; k <= L; k++) { const v = k * 6.7 + b.rand(-.3, .3), h = b.rnd(); if (h < .14 && k > -L) continue; F.wall(h < .36 || k === L ? 'nest_low' : 'nest_wall', s * (W + b.rand(-.5, .5) + (k === -L ? -1.6 : 0)), v, -s * HALF + b.rand(-.09, .09), 6, b.rand(.94, 1.1), 1, 0, b.rand(-.03, .03)); }
      F.put('nest_tower', 0, -36, b.rnd() * TAU, 1.2); offering(F, 1.6, -32, { many: 'candle_bank', reach: 11, figure: true });
      for (const [u, v, y] of [[-3.4, -14, .5], [3, 0, 1.6], [-2.6, 17, 3]]) F.put('egg_stalk', u, v, b.rnd() * TAU, b.rand(.9, 1.15), y);
      for (const s of [-1, 1]) { F.put('egg_crook', s * 4.4, 33, s > 0 ? PI : 0, 1.05); F.put('nest_tower', s * 24, b.rand(-20, 20), b.rnd() * TAU, b.rand(.7, .95)); }
      F.put('moult', b.rand(-3, 3), 9, PI + b.rand(-.3, .3)); hatched(F, -3.6, 5, HALF); cord(F, [[-6.4, 28], [-5.9, 12], [-6.2, -8], [-2.4, -31]]);
    },
    // Single tall ones, far apart in the mist, and almost none of them lit.
    field(F) {
      const { b } = F, lit = Math.floor(b.rnd() * 3) + 3; let k = 0; F.empty(0, 0, 9);
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const u = i * 17 + (j % 2 ? 8 : 0) + b.rand(-5, 5), v = j * 15.5 + b.rand(-4.5, 4.5); if (b.chance(.2) || Math.hypot(u, v) < 8) continue; k++;
        const on = k % 7 === lit; if (!egg(F, u, v, { name: on ? 'egg_great' : b.chance(.14) ? 'moult' : 'egg_tall', s: on ? b.rand(1, 1.5) : b.rand(.8, 1.15) * (b.chance(.25) ? 1.6 : 1) })) continue;
        if (b.chance(.3)) egg(F, u + b.rand(-2.6, 2.6), v + b.rand(2, 3), { s: b.rand(.6, .9), name: 'egg' }); if (b.chance(.12)) F.add('egg_shells', u + 1.6, v + 1.2, b.rnd() * 6);
      }
      for (let i = 0; i < 4; i++) F.put('egg_stalk', b.rand(-50, 50), b.rand(-50, 50), b.rnd() * TAU, b.rand(.9, 1.3), b.rand(2, 8));
      offering(F, b.rand(-6, 6), b.rand(-6, 6), { reach: 8 }); if (b.chance(.5)) F.put('membrane_great', b.rand(-10, 10), -44, 0, 1.1, -.1); F.put('flesh_pillar', 40, -34, b.rnd() * TAU, 1.5);
    },
    // Where they leave their skins: a crowd of them, still standing, all turned to one that came out of the largest sac.
    moults(F) {
      const { b } = F; F.paint('silt', 0, 0, 27, .7, .8); F.paint('bone', 0, 0, 20, .35, .9); F.empty(0, 0, 6);
      F.put('egg_open', 0, 0, 0, 2.3, -.05, 0, 0, 1.6); F.paint('wet', 0, 0, 4.5, .85, .6); F.put('moult_up', 1.6, 3.2, .3, 1.4, 0, 0, 0, 1);
      for (let r = 0; r < 4; r++) for (let k = -4; k <= 4; k++) { const a = k * .3 + (r % 2 ? .15 : 0) + b.rand(-.06, .06), d = 11 + r * 5.2 + b.rand(-1.2, 1.2), u = Math.sin(a) * d, v = Math.cos(a) * d + 1; if (b.chance(.22 + r * .06) || Math.abs(k * .3 + (r % 2 ? .15 : 0)) < .1) continue; if (b.chance(.16)) F.put('moult_fallen', u, v, b.rnd() * TAU); else F.put(b.chance(.24) ? 'moult_up' : 'moult', u, v, facing(-u, -v) + b.rand(-.35, .35), b.rand(.82, 1.16), -.03, b.rand(-.06, .06), b.rand(-.07, .07)); }
      for (const s of [-1, 1]) { F.wall('membrane_wall', s * 9, -9, s * .7, 5.6, 1.05); clutch(F, s * 17, -6, 4); F.put('sac_rib', s * 5.2, -7.6, s > 0 ? PI : 0, 1.1); }
      F.put('flesh_pillar', -15, -20, 1, 1.05); F.put('flesh_pillar', 13, -22, 2.4, .95); offering(F, 0, 8.4, { many: 'candle_drift', reach: 10, figure: false }); hatched(F, -24, 14); hatched(F, 27, 20);
    },
    // Where worshippers came: a way of flags and lamps of bone, benches, and a slope of candles before a sac they took for holy.
    shrine(F) {
      const { b } = F; F.strip('flags', 0, 2, 0, 46, 2.2, .8, .4); for (let v = 4; v < 46; v += 5) F.empty(0, v, 2.4); F.strip('wax', -4, -2, 4, -2, 3.4, .85, .7); F.empty(0, 14, 5);
      egg(F, 0, -4.6, { name: 'egg_great', s: 1.45, yaw: -.1 }); for (const s of [-1, 1]) { egg(F, s * 3.6, -5.4, { name: 'egg_tall', s: .86 }); F.put('sac_rib', s * 6.8, -3.4, s > 0 ? PI : 0, 1.12); clutch(F, s * 11, -8, 4); }
      F.wall('nest_wall', 0, -10.5, 0, 6, 1.15); for (const s of [-1, 1]) F.wall('nest_low', s * 6.6, -10, s * -.2, 6, 1);
      for (const [name, u, v, a] of [['candle_bank', 0, -1.6, 0], ['candle_bank', -3, -1.9, .35], ['candle_bank', 3, -1.9, -.35], ['candle_drift', -1.4, .9, .2], ['candles_many', 2.6, .8, 1]]) F.put(name, u, v, a, 1, 0, 0, 0, .7);
      F.lamp(-2, -.6, 1.5, 0, { reach: 13, power: 1.1 }); F.lamp(2.4, .2, 1.4, 0, { reach: 12, power: 1 });
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) if (b.chance(.8)) F.put('pew', s * 3.9, 7 + k * 2.6, PI + b.rand(-.12, .12), 1, 0, 0, b.chance(.2) ? .2 : 0, 1.05);
      F.put('wax_figure_a', -1.5, 4, PI); F.put('wax_figure_b', 1.8, 5, PI - .2); F.put('wax_figure_c', -3.6, 3, PI + .6);
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const v = 20 + k * 7.4; if (F.put('bone_lamp', s * 3.2, v, 0) && (k + (s > 0 ? 1 : 0)) % 2) F.lamp(s * 3.2, v, 2.5, 0, { reach: 8, power: .9 }); }
      hatched(F, 9, 12, -HALF); F.loot('med', -6.4, 4);
    },
    // Birth pools one below another; ribs hold their lamps over them, and a hand holds on to a rim.
    pools(F) {
      const { b } = F, list = [[0, 0, .2, 1.35], [-11, 10, 2.3, .95], [10, 12.5, -1.2, 1.05], [-7, -13.5, 3.6, 1], [13.5, -9.5, 4.8, .85]];
      list.forEach(([u, v, a, s], k) => { if (!F.put('birth_pool', u, v, a, s, -.04)) return; F.paint('wet', u, v, 2.6 * s, 1, .25); F.paint('wet', u, v, 5 * s, .6, .8); if (k) trickle(F, 0, 0, u, v, 1, .82); F.grave(u + Math.sin(a) * 4.4 * s, v + Math.cos(a) * 4.4 * s); });
      F.put('sac_rib', -4.8, -3.2, .3, 1.25); F.put('sac_rib', 5.4, 15, 2.6, 1.05); F.put('sac_rib', -15.5, 7.5, 1.2, 1);
      for (const [u, v] of [[-19, -3], [19, 2], [2, 23], [0, -23], [-20, 20], [22, 20]]) F.put('flesh_bank', u + b.rand(-1, 1), v + b.rand(-1, 1), b.rnd() * TAU, b.rand(.8, 1.2));
      F.put('cord_knot', 4.6, -5.6, 1); cord(F, [[5, -7], [12, -18], [24, -26]]); cord(F, [[-1, 5], [-3, 18], [-14, 30]]); clutch(F, 22, -14, 5); clutch(F, -24, 8, 5); offering(F, 4.8, 4.8, { reach: 9 });
    },
    // A grove of wrung pillars, skins hung from one to the next, bunches hanging between.
    grove(F) {
      const { b } = F, at = []; F.empty(0, 0, 6); F.paint('wet', 0, 0, 6, .7, .7);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + b.rand(-.12, .12), d = 14 + b.rand(-1.5, 1.5); at.push([Math.sin(a) * d, Math.cos(a) * d]); F.put('flesh_pillar', ...at[k], b.rnd() * TAU, b.rand(.85, 1.2), -.1, 0, 0, 1.9); }
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + .4, d = b.rand(27, 38); F.put('flesh_pillar', Math.sin(a) * d, Math.cos(a) * d, b.rnd() * TAU, b.rand(.8, 1.45), -.1); }
      for (const k of [0, 2, 3, 5]) { const [u0, v0] = at[k], [u1, v1] = at[(k + 1) % 6], y = Math.atan2(-(v1 - v0), u1 - u0); if (k === 3) F.wall('membrane_shadow', (u0 + u1) / 2, (v0 + v1) / 2, y + PI, 5.6, 1.15); else F.wall('membrane_wall', (u0 + u1) / 2, (v0 + v1) / 2, y, 5.6, b.rand(1, 1.2)); }
      F.put('cord_knot', 0, -1, 0, 1.4); for (const [u, v] of at) cord(F, [[u * .12, v * .12], [u * .86, v * .86]]);
      for (let k = 0; k < 6; k++) { const a = b.rnd() * TAU, d = b.rand(7, 24); F.put('egg_stalk', Math.sin(a) * d, Math.cos(a) * d, a, b.rand(.8, 1.2), b.rand(.6, 5)); }
      offering(F, 3.4, 3.2, { reach: 9 }); clutch(F, -20, -14, 5); clutch(F, 21, 12, 5);
    },
    // A lane between ribs that hold sacs out over it like lamps in a street.
    lane(F) {
      const { b } = F, bow = b.rand(-9, 9), at = v => bow * (1 - (v / 46) ** 2); trickle(F, at(-40), -40, at(0), 0, 1.5, .7); trickle(F, at(0), 0, at(40), 40, 1.5, .7);
      for (let k = -5; k <= 5; k++) for (const s of [-1, 1]) {
        const v = k * 8 + s * 1.6, u = at(v) + s * 4.6, lit = mod(k * 2 + (s > 0 ? 1 : 0), 3) === 0;
        if (lit) F.put('sac_rib', u, v, s > 0 ? PI : 0, b.rand(1, 1.2), 0, 0, 0, 1.3);
        else if (b.chance(.8)) F.put('rib_small', u + s * .9, v, s > 0 ? PI : 0, b.rand(.9, 1.2), -.1, 0, b.rand(-.06, .06), .8);
        if (b.chance(.55)) clutch(F, u + s * 4.6, v + b.rand(-1, 1), 3); else if (b.chance(.4)) F.put('flesh_bank', u + s * 5.6, v, HALF + b.rand(-.2, .2), b.rand(.8, 1.1)); else hatched(F, u + s * 3.4, v, s * -HALF);
      }
      F.put('membrane_great', at(-50), -50, 0, 1.05, -.1); egg(F, at(-46) - 3, -43.5, { name: 'egg_great', s: 1.3 }); offering(F, at(-42) + 1.6, -42.4, { reach: 10 }); F.put('nest_tower', at(-30) + 17, -30, 0, 1.1); F.put('flesh_pillar', at(20) - 19, 20, 0, 1.2);
    }
  };
  const NAMES = Object.keys(PLANS);

  // Which composition a block gets. Blocks are dealt in nine turns, like the colours of a map, each leaving out what the
  // blocks round it already have.
  const dealt = new Map(); let dealtFor = null;
  function choose(bx, bz, seed) {
    if (dealtFor !== seed) { dealt.clear(); dealtFor = seed; }
    const key = (bx + 512) * 1024 + bz + 512; let k = dealt.get(key); if (k !== undefined) return k;
    const turn = mod(bx, 3) + 3 * mod(bz, 3), seen = new Set();
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (mod(bx + dx, 3) + 3 * mod(bz + dz, 3) < turn) seen.add(choose(bx + dx, bz + dz, seed));
    const left = NAMES.map((_, i) => i).filter(i => !seen.has(i)); k = left[Math.floor(hash(bx, bz, 711, seed) * left.length)]; dealt.set(key, k); return k;
  }

  // Free ground, and not in a clearing a composition wants empty.
  const roomy = (c, x, z, r) => { for (let i = 0; i < c.empty.length; i += 3) if ((c.empty[i] - x) ** 2 + (c.empty[i + 1] - z) ** 2 < (c.empty[i + 2] + r) ** 2) return false; return c.b.free(x, z, r); };
  // Ropes of flesh across the whole country: curves in world metres, so the next block carries them on.
  function cords(c) {
    const { b } = c;
    for (const axis of ['z', 'x']) {
      const every = axis === 'z' ? 97 : 143, u0 = axis === 'z' ? b.x0 : b.z0, t0 = axis === 'z' ? b.z0 : b.x0;
      for (let k = Math.floor((u0 - 20) / every); k <= Math.floor((u0 + BLOCK + 20) / every); k++) {
        const line = t => (k + .5) * every + (noise(t / 47, k * 3.1, axis === 'z' ? 721 : 722, b.seed) - .5) * 44, step = 5.6;
        for (let i = Math.ceil(t0 / step - .5); (i + .5) * step < t0 + BLOCK; i++) {
          const t = (i + .5) * step, u = line(t) - u0; if (u < 0 || u >= BLOCK || noise(t / 31, k, 723, b.seed) < .36) continue; const slope = (line(t + 2.8) - line(t - 2.8)) / 5.6, x = axis === 'z' ? u : t - t0, z = axis === 'z' ? t - t0 : u;
          if (roomy(c, x, z, .4)) { c.n++; b.add('cord', x, z, axis === 'z' ? Math.atan2(-1, slope) : Math.atan2(-slope, 1), Math.hypot(1, slope) * .98, -.03); }
        }
      }
    }
  }

  P.land('broods', {
    name: 'The Broods',
    ground: { skin: .8, wet: .18 },
    make(b) {
      const c = { b, n: 0, lamps: 0, empty: [], graves: [] }, turn = Math.floor(b.rnd() * 4) * HALF + b.rand(-.25, .25), F = place(c, 64 + b.rand(-7, 7), 64 + b.rand(-7, 7), turn, b.chance(.5));
      PLANS[NAMES[choose(b.bx, b.bz, b.seed)]](F); cords(c);
      const free = (x, z, r) => roomy(c, x, z, r), G = place(c, 0, 0, 0, false);
      // the rest of the block: clutches where the ground is richest, one or two tall shapes against the far glow, small things
      for (let i = 0; i < 26; i++) { const x = b.rand(5, 123), z = b.rand(5, 123), h = noise((b.x0 + x) / 34, (b.z0 + z) / 34, 731, b.seed); if (h < .43 || !free(x, z, 3)) continue; const k = b.rnd(); if (k < .4) clutch(G, x, z, 3); else if (k < .58) G.put('flesh_bank', x, z, b.rnd() * TAU, b.rand(.7, 1.25)); else if (k < .72) G.put('cord_knot', x, z, b.rnd() * TAU, b.rand(.8, 1.1)); else if (k < .86) hatched(G, x, z); else egg(G, x, z, { name: 'egg_tall', s: b.rand(.7, 1) }); }
      for (let i = 0; i < 8; i++) { const x = b.rand(8, 120), z = b.rand(8, 120); if (free(x, z, 4) && Math.hypot(x - 64, z - 64) > 32) { const k = b.rnd(); G.put(k < .55 ? 'flesh_pillar' : k < .8 ? 'nest_tower' : 'egg_stalk', x, z, b.rnd() * TAU, k < .55 ? b.rand(.9, 1.7) : b.rand(.8, 1.3), k < .8 ? -.1 : b.rand(.8, 5)); } }
      for (let i = 0; i < 32; i++) { const x = b.rand(2, 126), z = b.rand(2, 126), k = b.rnd(); if (!free(x, z, .9)) continue; if (k < .6) egg(G, x, z, { s: b.rand(.55, 1.05), name: 'egg' }); else G.put(k < .8 ? 'egg_shells' : 'bones_loose', x, z, b.rnd() * TAU, b.rand(.8, 1.2), 0, 0, 0, .8); }
      for (let i = 0; i < 7; i++) b.paint('wet', b.rand(0, 128), b.rand(0, 128), b.rand(3, 9), b.rand(.4, .8), .8);
      let n = 0; for (let i = 0; i < c.graves.length && n < 22; i += 2) { const x = c.graves[i], z = c.graves[i + 1]; if (x > 1 && z > 1 && x < 127 && z < 127 && b.roadGap(x, z) > 1) { b.grave(x, z); n++; } }
      for (let i = 0; i < 40 && n < 8; i++) { const x = b.rand(5, 123), z = b.rand(5, 123); if (b.free(x, z, 1)) { b.grave(x, z); n++; } }
      if (b.chance(.2)) { const x = b.rand(30, 98), z = b.rand(30, 98); if (b.free(x, z, .8)) b.loot(b.pick(['ammo', 'ammo', 'med', 'cells']), x, z); }
    }
  });
  return P;
});
