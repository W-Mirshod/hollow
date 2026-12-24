// The Hollow: the Candle Hills, and every candle, lantern and brazier of the country of The Hollow Heart. A thousand years of
// pilgrims set their lights down here, each on the stump of the last, until the wax ran into hills. Rows of parts first, then
// the land. Contract, look and budgets: docs/ABYSS.md. Shapes: scripts/abyss/build/wax.mjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';

  /* ---------------------------------------------------------------- candles: everybody's */
  P.part('candle', { size: [.12, .35, .12], far: 60, shadow: false });
  P.part('candles_few', { size: [.5, .4, .5], far: 110, shadow: false, keep: .3 });
  P.part('candles_many', { size: [1.3, .6, 1.2], solid: { r: .46, h: .4 }, far: 180, shadow: false, keep: .65 });
  P.part('candle_bank', { size: [3, 1.1, 1.4], solid: { hx: 1.4, hz: .6, h: .9 }, far: 190 });
  P.part('candle_drift', { size: [5, .5, 4], far: 190, shadow: false, keep: 2 });
  P.part('candle_tall', { size: [.5, 1.9, .5], solid: { r: .2, h: 1.7 }, far: 130 });
  P.part('lantern', { size: [.3, .5, .3], far: 90, shadow: false });
  P.part('brazier', { size: [.9, 1.1, .9], solid: { r: .42, h: 1 }, far: 170 });

  /* ---------------------------------------------------------------- wax run together */
  P.part('wax_mound_a', { size: [6, 2.4, 5], solid: [{ x: -1, z: .3, r: 1.1, h: 1.2 }, { x: .4, z: 0, r: 1.1, h: 1.6 }], far: 230, keep: 2.1 });
  P.part('wax_mound_b', { size: [10, 4.6, 9], solid: [{ x: 0, z: -.9, r: 2.1, h: 2.9 }, { x: 1.6, z: 1.2, r: 1.4, h: 1.3 }, { x: -1.8, z: -.9, r: 1.3, h: 2.2 }, { x: -.6, z: 1.1, r: 1, h: 2 }], far: 300, keep: 3.3 });
  P.part('wax_pillar', { size: [1.6, 5, 1.6], solid: { r: .74, h: 4.4 }, far: 260 });
  P.part('wax_hill', { size: [24, 11, 22], solid: [{ x: 0, z: -.1, r: 6.4, h: 9 }, { x: 7.1, z: 1, r: 3.3, h: 1.5 }, { x: -3.3, z: -3.9, r: 3.9, h: 3.2 }, { x: -4.4, z: 1.5, r: 3.9, h: 3.9 }, { x: 2.2, z: -6.1, r: 2.9, h: 2.5 }, { x: 4.4, z: 5.9, r: 2.1, h: 2.6 }], far: 320, keep: 10.5 });
  for (const n of ['a', 'b', 'c']) P.part('wax_figure_' + n, { size: [1, 1.9, 1], solid: { r: .36, h: 1.8 }, far: 170, keep: .6 });

  /* ---------------------------------------------------------------- the land's own */
  P.part('wax_cinder', { size: [6.4, 2.3, 5.4], solid: [{ x: .5, z: 0, r: 1.1, h: 1.7 }, { x: -1.1, z: -.2, r: 1, h: 1.3 }], far: 220, keep: 2.6 });    // a mound the fire went through
  P.part('candle_giant', { size: [1.6, 4.4, 1.6], solid: { r: .6, h: 3.4 }, far: 300 });                       // as thick as a trunk, still burning
  P.part('candle_stump', { size: [1.7, 1.8, 1.7], solid: { r: .68, h: 1.6 }, far: 170 });                        // its like, burnt out: a hollow stump
  P.part('wax_fall', { size: [7.8, 5.4, 3.3], solid: { hx: 3.7, hz: 1.4, h: 4.2 }, far: 280, keep: 3.3 });                 // a wall it broke over
  P.part('wax_arch', { size: [8.2, 6.2, 2.5], solid: [{ x: 3.1, r: .95, h: 5 }, { x: -3.1, r: .95, h: 5 }], far: 280 });
  P.part('wax_altar', { size: [3.4, 2.8, 1.9], solid: { hx: 1.5, hz: .75, h: 1.4 }, far: 200 });
  P.part('wax_pew', { size: [2.6, 1.3, 1.5], solid: { z: -.12, hx: 1.2, hz: .42, h: .9 }, far: 150, keep: 1.1 });
  P.part('candle_wheel', { size: [3.4, 3.9, 3.4], far: 260, hangs: true, keep: 0 });                            // a wheel of lights; its origin is its hook

  /* ================================================================ the land */
  const { hash, noise } = P, SIDE = P.BLOCK, HALF = SIDE / 2, PI = Math.PI, TAU = PI * 2, hyp = (x, z) => Math.sqrt(x * x + z * z), ASH = P.BELFRIES.find(q => q.id === 'ash');
  const LANE = 2.7, MOST = 215, KINDS = 24;           // half a lane; things in a block, kinds of them (each kind is a draw)
  // How burnt the country is at a point: all of it at the Belfry of Ash, nothing 210 m from it.
  const burnt = (x, z) => Math.max(0, Math.min(1, (210 - hyp(x - ASH.x, z - ASH.z)) / 90));

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, CELLS = SIDE / 4, DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
  const cost = new Float32Array(CELLS * CELLS), far = new Float32Array(CELLS * CELLS), from = new Uint16Array(CELLS * CELLS), wait = new Uint8Array(CELLS * CELLS), queue = new Uint16Array(4096);
  // Metres from (x, z) to the line between two points.
  const off = (x, z, xa, za, xb, zb) => { const dx = xb - xa, dz = zb - za, k = clamp(((x - xa) * dx + (z - za) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = x - xa - dx * k, pz = z - za - dz * k; return Math.sqrt(px * px + pz * pz); };

  // One block at work: a frame (u, v) about its middle, turned and mirrored; lanes nobody builds on; what it has cost.
  class Yard {
    constructor(b) {
      this.b = b; this.turn = Math.floor(b.rnd() * 4) * PI / 2 + (b.rnd() - .5) * .5; this.flip = b.chance(.5) ? -1 : 1; this.c = Math.cos(this.turn); this.s = Math.sin(this.turn);
      this.lanes = []; this.great = []; this.kinds = new Set(); this.count = 0; this.lamps = 0;
    }
    x(u, v) { return HALF + u * this.flip * this.c + v * this.s; }
    z(u, v) { return HALF + v * this.c - u * this.flip * this.s; }
    inLane(x, z, r) { for (const l of this.lanes) if (off(x, z, l[0], l[1], l[2], l[3]) < r + LANE) return true; return false; }
    room(name) { return this.count < MOST && (this.kinds.has(name) || this.kinds.size < KINDS); }
    did(name) { this.kinds.add(name); this.count++; return true; }
    // Stands a thing at (u, v) if there is room, off the lanes; yaw in the frame: 0 looks along +v.
    put(name, u, v, yaw = 0, s = 1, y = 0) {
      const x = this.x(u, v), z = this.z(u, v), p = P.PARTS.get(name);
      if (x < 1 || z < 1 || x > SIDE - 1 || z > SIDE - 1 || !this.room(name) || this.inLane(x, z, p.keep * s) || !this.b.put(name, x, z, this.turn + yaw * this.flip, s, y)) return false;
      return this.did(name);
    }
    // The same for what a composition is about: placed before the lanes are laid, which then go round it.
    big(name, u, v, yaw = 0, s = 1) { const did = this.put(name, u, v, yaw, s); if (did) this.great.push([this.x(u, v), this.z(u, v), P.PARTS.get(name).keep * s]); return did; }
    // On, in or over something else.
    add(name, u, v, yaw = 0, s = 1, y = 0) { if (!this.room(name)) return false; this.b.add(name, this.x(u, v), this.z(u, v), this.turn + yaw * this.flip, s, y); return this.did(name); }
    lamp(u, v, y, size = 1, reach = 8, power = 1, id) { if (this.lamps++ < 10) this.b.lamp(this.x(u, v), y, this.z(u, v), 0, size, { reach, power, ...(id && { id }) }); }
    paint(ch, u, v, r, value, soft) { this.b.paint(ch, this.x(u, v), this.z(u, v), r, value, soft); }
    // A range: hills shoulder to shoulder along a line of points, great and small, their feet run into one another.
    range(points, s = 1) {
      const { b } = this; let left = 0;
      for (let i = 0; i < points.length - 1; i++) {
        const [ua, va] = points[i], [ub, vb] = points[i + 1], l = hyp(ub - ua, vb - va); let d = left;
        for (; d < l; ) { const low = b.chance(.3), q = s * (low ? b.rand(1, 1.5) : b.rand(.85, 1.25) + .8 * b.rnd() ** 3); this.big(low ? 'wax_mound_a' : 'wax_mound_b', ua + (ub - ua) * d / l + b.rand(-1.4, 1.4), va + (vb - va) * d / l + b.rand(-1.4, 1.4), b.rnd() * TAU, q); d += low ? 5 * q : 7.4 * q; }
        left = d - l;
      }
    }
    // What gathers at the foot of a hill at (u, v): lights, and now and then somebody who came with one.
    skirt(u, v, r, n) {
      const { b } = this; let a = b.rnd() * TAU;
      for (let i = 0; i < n; i++) { a += b.rand(.35, 1.1); const q = r + b.rand(0, 2.4), x = u + Math.sin(a) * q, y = v + Math.cos(a) * q; if (b.chance(.13)) this.put(b.pick(FIGURES), x, y, a + PI + b.rand(-.4, .4), b.rand(.92, 1.12)); else this.put(b.pick(['candles_few', 'candles_many', 'candles_few', 'candle', 'candles_many']), x, y, b.rnd() * TAU, b.rand(.85, 1.35)); }
    }
    // Ways through: from the middle of things to a gap in each side, the same gap the next block uses; round what is great.
    // The block in squares of 4 m, each told how far the middle is by a way that keeps off the hills; then every gap follows
    // the numbers down, and what of its steps is needed to see the next one is the lane.
    ways(u, v) {
      const { b, great } = this, hx = clamp(this.x(u, v), 8, SIDE - 8), hz = clamp(this.z(u, v), 8, SIDE - 8), gap = (x, z, k) => 30 + 68 * hash(x, z, 811 + k, 5);
      for (let j = 0, i = 0; j < CELLS; j++) for (let k = 0; k < CELLS; k++, i++) {
        const x = k * 4 + 2, z = j * 4 + 2; let c = 1 + .8 * noise((b.x0 + x) / 17, (b.z0 + z) / 17, 827);
        for (const [gx, gz, r] of great) { const d = Math.sqrt((gx - x) * (gx - x) + (gz - z) * (gz - z)) - r - LANE; if (d < .5) c += 40; else if (d < 4) c += 1; }
        cost[i] = c; far[i] = 1e9;
      }
      const cell = (x, z) => clamp(z >> 2, 0, CELLS - 1) * CELLS + clamp(x >> 2, 0, CELLS - 1), middle = cell(hx, hz); let head = 0, tail = 1; far[middle] = 0; queue[0] = middle; wait.fill(0);
      while (head !== tail) {
        const i = queue[head]; head = head + 1 & 4095; wait[i] = 0; const x = i % CELLS, z = (i - x) / CELLS;
        for (let k = 0; k < 8; k++) { const nx = x + DX[k], nz = z + DZ[k]; if (nx < 0 || nz < 0 || nx >= CELLS || nz >= CELLS) continue; const n = nz * CELLS + nx, d = far[i] + cost[n] * (k < 4 ? 1 : 1.414); if (d < far[n] - 1e-3) { far[n] = d; from[n] = i; if (!wait[n]) { wait[n] = 1; queue[tail] = n; tail = tail + 1 & 4095; } } }
      }
      const open = (xa, za, xb, zb) => great.every(([gx, gz, r]) => off(gx, gz, xa, za, xb, zb) > r + LANE - .2);
      for (const [x, z] of [[gap(b.bx, b.bz, 0), 0], [gap(b.bx, b.bz + 1, 0), SIDE], [0, gap(b.bx, b.bz, 1)], [SIDE, gap(b.bx + 1, b.bz, 1)]]) {
        const steps = [[x, z]]; for (let i = cell(x, z), n = 0; i !== middle && n++ < 200; i = from[i]) steps.push([(i % CELLS) * 4 + 2, Math.floor(i / CELLS) * 4 + 2]); steps.push([hx, hz]);
        for (let i = 0; i < steps.length - 1;) { let j = Math.min(steps.length - 1, i + 14); while (j > i + 1 && !open(...steps[i], ...steps[j])) j--; this.lanes.push([...steps[i], ...steps[j]]); i = j; }
      }
      for (const [xa, za, xb, zb] of this.lanes) { b.strip('wax', xa, za, xb, zb, 3.4, .22, .6); b.strip('silt', xa, za, xb, zb, 2.8, .6, .7); }
    }
  }
  const FIGURES = ['wax_figure_a', 'wax_figure_b', 'wax_figure_c'], to = (u, v, a, b) => Math.atan2(a - u, b - v);

  /* ---------------------------------------------------------------- compositions: big (what it is about), hub, rest */
  const PLANS = {
    // One hill, its lesser ones behind it, its pilgrims about its foot.
    hill: {
      hub: [13, 27],
      big(t) { t.big('wax_hill', -9, -6, t.b.rand(-.5, .5), t.b.rand(1.12, 1.4)); t.range([[-44, 8], [-40, -24], [-22, -40], [14, -38], [34, -26]], t.b.rand(.95, 1.15)); t.range([[40, 14], [46, 34]], 1); },
      rest(t) {
        const { b } = t;
        for (let i = 0; i < 11; i++) { const a = -.62 + i * .24 + b.rand(-.05, .05), r = 17 + b.rand(0, 2.6), u = -9 + Math.sin(a) * r, v = -6 + Math.cos(a) * r; t.put(b.pick(FIGURES), u, v, to(u, v, -9, -6) + b.rand(-.2, .2), b.rand(.95, 1.12)); }
        for (const [u, v] of [[-22.5, 7], [6.5, 8], [-26, -10], [5, -20], [-9, 10.5]]) if (t.put(b.chance(.5) ? 'candles_many' : 'candle_drift', u, v, b.rnd() * TAU, b.rand(.9, 1.2))) t.lamp(u, v, .9, 1, 9);
        t.lamp(-9, -6, 12, 2.6, 28, .9); t.lamp(2.6, 4, 4, 1.6, 15); t.lamp(-19, 2, 3.8, 1.6, 15); t.lamp(-28, -36, 4.8, 1.6, 15);
        t.put('candle_giant', -29, 17, 1, b.rand(1, 1.3)); t.put('wax_pillar', 14, -22, 0, 1.2); t.put('candle_bank', 9, 13, to(9, 13, 20, 34)); t.skirt(-9, -6, 18.5, 14); t.skirt(-34, -30, 9, 7); t.skirt(40, 24, 8, 6);
        t.paint('wax', -9, -6, 30, 1, .5);
      }
    },
    // A valley between terraces, a fall at its head and an arch at its mouth.
    valley: {
      hub: [0, 6],
      big(t) {
        const { b } = t; t.big('wax_fall', b.rand(-3, 3), -45, 0, b.rand(1.1, 1.3));
        for (const s of [-1, 1]) { t.range([[s * 13, -45], [s * 16, -30], [s * 14, -8], [s * 18, 12], [s * 14, 32]], b.rand(1.05, 1.3)); t.range([[s * 30, -34], [s * 28, 0], [s * 32, 30]], b.rand(1.3, 1.6)); }
        t.put('wax_arch', 0, 38, b.rand(-.2, .2), b.rand(1.05, 1.2));
      },
      rest(t) {
        const { b } = t;
        if (t.put('candle_drift', 0, -36.5, 0, 1)) t.lamp(0, -37, 1, 1.4, 13); t.lamp(0, -44, 6.4, 1.8, 18); t.lamp(-19, -10, 5, 1.6, 16); t.lamp(20, 12, 5, 1.6, 16);
        for (const [u, v, s] of [[-9.5, -21, 1], [9.5, 3, -1], [-9, 27, 1], [9, -24, -1]]) { if (t.put('candle_bank', u, v, s * PI / 2 + b.rand(-.2, .2))) t.lamp(u + s, v, 1.3, 1, 9); else if (t.put('candles_many', u, v, b.rnd() * TAU, 1.2)) t.lamp(u, v, .9, .8, 8); }
        for (let i = 0; i < 34; i++) { const s = i % 2 ? 1 : -1, v = -34 + i * 2 + b.rand(-1, 1), u = s * b.rand(6, 9.6); if (i % 6 === 1) t.put(b.pick(FIGURES), u, v, -s * PI / 2 + b.rand(-.4, .4), b.rand(.95, 1.15)); else t.put(b.pick(['candles_few', 'candles_many', 'candles_few', 'candle']), u, v, b.rnd() * TAU, b.rand(.9, 1.35)); }
        t.lamp(3.4, 38, 1, .8, 8); t.put('candles_many', 5.8, 37, 0, 1.1); t.put('candles_few', -5.6, 39.5); t.put('wax_pillar', 7, -36, 1, 1.1);
        t.b.strip('wax', t.x(0, -44), t.z(0, -44), t.x(0, 34), t.z(0, 34), 13, .85, .6);
      }
    },
    // A church somebody forgot under it: pews to the wax, a sunk altar, two wheels of lights still hanging, hills for walls.
    nave: {
      hub: [0, 43],
      big(t) {
        const { b } = t; t.big('wax_fall', 0, -38, 0, 1.4); t.big('wax_altar', 0, -29, 0, 1.3); t.put('wax_arch', 0, 34, 0, 1.2);
        for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) if (b.chance(.88)) t.big(b.chance(.84) ? 'wax_pillar' : 'column_stump', s * 12, -25 + i * 10.4, b.rnd() * TAU, b.rand(1.15, 1.6)); t.range([[s * 10, -46], [s * 24, -32], [s * 22, -6], [s * 25, 20]], b.rand(1, 1.2)); }
        t.great.push([t.x(0, -8), t.z(0, -8), 13]);
      },
      rest(t) {
        const { b } = t;
        for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const v = -19.5 + i * 4.3 + b.rand(-.4, .4); if (b.chance(.86)) t.put('wax_pew', s * (4.9 + b.rand(-.3, .3)), v, PI + b.rand(-.14, .14), b.rand(1.15, 1.3)); else t.put(b.pick(FIGURES), s * 4.4, v, PI + b.rand(-.3, .3)); }
        for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, v = -24 + i * 3.4; t.put(b.pick(['candles_few', 'candles_many', 'candle_tall', 'candles_few']), s * b.rand(8.6, 10), v, b.rnd() * TAU, b.rand(.95, 1.25)); }
        for (const u of [-3.6, 3.6]) if (t.put('candle_tall', u, -26)) t.lamp(u, -25.6, 1.9, .8, 9);
        t.lamp(0, -27.6, 3, 1.8, 15); t.lamp(0, -36.5, 6.8, 1.8, 18); t.put('wax_figure_a', .8, -23.4, PI, 1.08); t.put('candle_drift', 8.4, -30.6, 0, .8); t.put('candle_drift', -8.6, -30, 2, .8);
        for (const v of [-14, 12]) { const y = b.rand(9.5, 12); t.add('candle_wheel', b.rand(-.6, .6), v, b.rnd() * TAU, 1.5, y); t.add('chain_long', 0, v, 0, 1, y); t.lamp(0, v, y - 4.6, 1.8, 19, 1); }
        t.b.strip('flags', t.x(0, -30), t.z(0, -30), t.x(0, 36), t.z(0, 36), 9, .8, .3); t.b.strip('wax', t.x(-6, -34), t.z(-6, -34), t.x(5, 8), t.z(5, 8), 7, .8, .8);
      }
    },
    // They were on their way somewhere, one behind the other, when it set.
    procession: {
      hub: [-6, 28],
      big(t) { const { b } = t; t.big('wax_altar', 27.5, -23.5, to(27.5, -23.5, 10, -8), 1.3); t.big('candle_giant', 22, -31, 0, 1.25); t.big('candle_giant', 35, -20, 2, 1); t.range([[10, -46], [30, -38], [43, -24], [46, 0]], 1.35); t.range([[-46, -4], [-34, -24], [-18, -38]], b.rand(.9, 1.1)); t.range([[24, 32], [42, 26]], .9); },
      rest(t) {
        const { b } = t, n = 21, at = k => [-54 + 76 * k + Math.sin(k * 5.2) * 5, 22 - 40 * k + Math.sin(k * 4 + .6) * 12];
        for (let i = 0; i < n; i++) { const k = i / n + b.rand(-.006, .006), [u, v] = at(k), [p, q] = at(k + .02), side = b.rand(-.5, .5); if (b.chance(.95)) t.put(b.pick(FIGURES), u + side, v + side, to(u, v, p, q) + b.rand(-.25, .25), b.rand(.92, 1.16)); if (i % 5 === 1) t.lamp(u, v, 1.4, .6, 8, .9); }
        for (let i = 0; i < 26; i++) { const [u, v] = at(b.rnd()), s = b.chance(.5) ? 1 : -1, o = b.rand(1.8, 3.6); t.put(b.pick(['candles_few', 'candle', 'candles_few', 'candles_many']), u + s * o * .6, v + s * o * .8, b.rnd() * TAU, b.rand(.9, 1.3)); }
        t.lamp(26.6, -22.4, 2.9, 1.8, 16); t.lamp(22, -31, 5, 2.8, 20); t.lamp(35, -20, 4, 2.2, 14); if (t.put('candle_drift', 18, -17.5, .8)) t.lamp(18, -17, .9, 1, 9);
        t.put('wax_pillar', -20, -20, 0, 1.2); t.put('candle_stump', 34, 14, 0, 1.3); t.skirt(30, -36, 11, 8); t.skirt(-34, -22, 9, 8);
        t.b.strip('wax', t.x(...at(0)), t.z(...at(0)), t.x(...at(.5)), t.z(...at(.5)), 6, .8, .8); t.b.strip('wax', t.x(...at(.5)), t.z(...at(.5)), t.x(26, -24), t.z(26, -24), 9, 1, .7);
      }
    },
    // Lights for the great, in a ring as wide as a threshing floor. Most are done.
    ring: {
      hub: [0, 27],
      big(t) {
        const { b } = t, R = 17, n = 12; t.burn = [];
        for (let i = 0; i < n; i++) { const a = i / n * TAU + .27, u = Math.sin(a) * R, v = Math.cos(a) * R; if (i === 0) continue; const lit = b.chance(.45); if (t.big(lit ? 'candle_giant' : 'candle_stump', u, v, b.rnd() * TAU, b.rand(1.05, lit ? 1.75 : 1.8)) && lit) t.burn.push([u, v]); }
        t.big('wax_mound_a', 0, -1, b.rnd() * TAU, 1.05); t.range([[-42, 24], [-40, -16], [-22, -40]], 1.1); t.range([[14, -42], [38, -28], [42, 6]], b.rand(1, 1.3)); t.range([[-30, 44], [-14, 48]], .8);
      },
      rest(t) {
        const { b } = t;
        for (const [u, v] of t.burn) t.lamp(u, v, 5.6, 2.8, 18); t.lamp(0, 0, 2.7, 1.4, 13);
        for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .8, u = Math.sin(a) * 7.8, v = Math.cos(a) * 7.8; t.put(i % 2 ? 'wax_figure_c' : 'wax_figure_a', u, v, to(u, v, 0, -1), b.rand(1, 1.15)); }
        for (let i = 0; i < 26; i++) { const a = b.rnd() * TAU, r = b.chance(.4) ? b.rand(11, 15) : b.rand(19, 25); t.put(b.pick(['candles_many', 'candles_few', 'candles_few', 'candle']), Math.sin(a) * r, Math.cos(a) * r, b.rnd() * TAU, b.rand(.9, 1.35)); }
        t.skirt(-38, -18, 9, 7); t.skirt(36, -24, 10, 7);
        t.paint('wax', 0, 0, 24, 1, .35); t.paint('flags', 0, 0, 13, .6, .3);
      }
    },
    // Where it came over the walls: falls behind falls, a pool of it below, those it caught.
    falls: {
      hub: [2, 19],
      big(t) {
        const { b } = t;
        // (a cliff of them, each at an angle to the last, with one gap to go up through)
        let u = -44, v = -4; for (let i = 0; u < 42; i++) { const s = b.rand(1.05, 1.75), a = -u * .013 + b.rand(-.2, .2), w = 3.45 * s; u += w * Math.cos(a); t.big('wax_fall', u, v - 21 * Math.cos(u / 34) + b.rand(-1, 1), a, s); u += w * Math.cos(a) + (i === 2 ? 6.5 : 0); }
        t.range([[-42, -24], [-24, -38], [2, -42], [26, -38], [44, -22]], 1.45); t.range([[-46, 30], [-32, 42]], 1); t.range([[38, 26], [46, 42]], .9);
      },
      rest(t) {
        const { b } = t;
        for (const [u, v] of [[-23, -18], [-3, -23.5], [18, -20]]) t.lamp(u, v, 6.8, 2, 19); t.lamp(-4, -14, 1, 1.2, 12);
        t.put('candle_drift', -5, -14.5, .1, 1.15); t.put('candle_drift', 12, -11, .6, 1); if (t.put('candle_drift', -19, -8, 2.8, 1)) t.lamp(-19, -8, .9, 1, 9);
        for (let i = 0; i < 12; i++) { const u = b.rand(-30, 28), v = b.rand(-12, 0) + Math.abs(u) * .2; t.put(i % 3 ? 'wax_figure_c' : 'wax_figure_b', u, v, b.rand(-.7, .7), b.rand(.92, 1.15)); }
        for (let i = 0; i < 28; i++) { const u = b.rand(-38, 36), v = b.rand(-15, -4) + Math.abs(u) * .28; t.put(b.pick(['candles_few', 'candles_many', 'candles_few', 'candle']), u, v, b.rnd() * TAU, b.rand(.9, 1.4)); }
        t.put('statue_hood_a', 6, -9, -.3); if (t.put('candle_bank', 27, 2, -.6)) t.lamp(27, 2.6, 1.3, 1, 9); t.put('wax_pillar', -31, 10, 0, 1.3);
        t.b.strip('wax', t.x(-30, -6), t.z(-30, -6), t.x(30, -4), t.z(30, -4), 14, 1, .5);
      }
    },
    // Hundreds upon hundreds of small ones in wide curves over bare ground, and in the middle of them one man with open arms.
    carpet: {
      hub: [0, 11],
      big(t) { t.great.push([t.x(0, -6), t.z(0, -6), 2]); t.range([[-46, -20], [-30, -44], [0, -48]], t.b.rand(1.05, 1.3)); t.range([[46, 20], [38, 44]], 1.1); },
      rest(t) {
        const { b } = t; t.put('wax_figure_b', 0, -6, 0, 1.25); t.lamp(0, -5, 2, 1, 12);
        [[10, 7, .5, 2.4], [17, 13, 1.4, 4.4], [24.5, 17, 2.6, 4.2], [33, 16, .4, 3.2]].forEach(([r, n, from, sweep], k) => { for (let i = 0; i < n; i++) { const a = from + i / n * sweep * 1.25, q = r + Math.sin(i * .9) * 1.2, u = Math.sin(a) * q, v = -6 + Math.cos(a) * q; if (t.put('candle_drift', u, v, a + b.rand(-.2, .2), b.rand(1, 1.35))) { if ((i + k) % 6 === 0) t.lamp(u, v, .9, 1, 11); } else t.put('candles_few', u, v, a, 1.2); } });
        for (let i = 0; i < 26; i++) { const a = b.rnd() * TAU, r = b.rand(14, 48); t.put(b.pick(['candle', 'candles_few', 'candle', 'candles_many']), Math.sin(a) * r, Math.cos(a) * r, a, b.rand(1, 1.4)); }
        t.put('candle_tall', 3, -4); t.put('candle_tall', -3.2, -8); t.put('wax_pillar', -24, 30, 0, 1.4);
      }
    },
    // The hill that burnt. One candle is left, and somebody watches it.
    dark: {
      hub: [2, 24], burnt: true,
      big(t) { const { b } = t; for (const [u, v, s] of [[-14, -13, 2.7], [8, -25, 3.3], [27, -13, 2.5], [-34, 5, 2], [-30, -33, 3], [32, -40, 2.6], [34, 26, 1.7], [-34, 34, 1.8]]) t.big('wax_cinder', u, v, b.rnd() * TAU, s * b.rand(.9, 1.1)); t.great.push([t.x(1, 2), t.z(1, 2), 2]); },
      rest(t) {
        const { b } = t;
        t.put('candle_tall', 1, 2, 0, 1.05); t.lamp(1, 2, 1.9, 1.2, 17, 1.3); t.put('wax_figure_c', -.8, 3.4, to(-.8, 3.4, 1, 2), 1.05); t.put('candles_few', 2.1, 1.1);
        for (let i = 0; i < 22; i++) { const a = b.rnd() * TAU, r = b.rand(10, 48); t.put('candle_stump', Math.sin(a) * r, Math.cos(a) * r, b.rnd() * TAU, b.rand(.6, 1.7)); }
        for (const [u, v] of [[10, -8], [-20, 20], [22, 8]]) if (t.put('wax_figure_a', u, v, b.rnd() * TAU, 1)) t.lamp(u, v, 1.3, .5, 6, .8);
        t.paint('ash', 0, -4, 54, .74, .7); t.paint('wax', 0, -4, 48, .16, .7);
      }
    },
    // Round the Belfry of Ash: stumps, cinder, a few fires that keep the way.
    ash: {
      hub: [6, 8], burnt: true,
      big(t) { const { b } = t; for (let i = 0; i < 13; i++) { const a = i * 2.4 + b.rand(-.3, .3), r = 14 + i * 3.5; t.big('wax_cinder', Math.sin(a) * r, Math.cos(a) * r, b.rnd() * TAU, b.rand(1, 2.9)); } },
      rest(t) {
        const { b } = t;
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + b.rand(-.3, .3), r = b.rand(9, 42), u = Math.sin(a) * r, v = Math.cos(a) * r; if (t.put('brazier', u, v, 0, b.rand(1, 1.25))) t.lamp(u, v, 1.4, 1.5, 16); }
        for (let i = 0; i < 26; i++) { const a = b.rnd() * TAU, r = b.rand(8, 60); t.put('candle_stump', Math.sin(a) * r, Math.cos(a) * r, b.rnd() * TAU, b.rand(.5, 1.8)); }
        for (let i = 0; i < 7; i++) { const u = b.rand(-44, 44), v = b.rand(-44, 44); t.put(b.pick(FIGURES), u, v, b.rnd() * TAU, b.rand(.95, 1.1)); }
      }
    }
  };
  const ORDER = ['hill', 'procession', 'nave', 'carpet', 'valley', 'dark', 'falls', 'ring'];

  P.land('wax', {
    name: 'The Candle Hills', ground: { wax: .46, silt: .32, wet: .18 },
    make(b) {
      const mx = b.x0 + HALF, mz = b.z0 + HALF, heat = burnt(mx, mz), t = new Yard(b);
      // (a step of three and one of five through the eight: no block is like any of its neighbours)
      const plan = PLANS[heat > .5 ? 'ash' : ORDER[(((b.bx * 3 + b.bz * 5 + Math.floor(hash(b.bx >> 2, b.bz >> 2, 821, b.seed) * 2) * 2) % 8) + 8) % 8]];
      plan.big(t); t.ways(...plan.hub); plan.rest(t);
      // Lights along the ways, now on this side, now on that; long stretches have none.
      for (const [xa, za, xb, zb] of t.lanes) {
        const l = hyp(xb - xa, zb - za), nx = (zb - za) / l, nz = (xa - xb) / l;
        for (let d = b.rand(4, 12); d < l - 3; d += b.rand(3.4, 9)) {
          const s = b.chance(.5) ? 1 : -1, o = s * b.rand(3.6, 5), x = xa + (xb - xa) * d / l + nx * o, z = za + (zb - za) * d / l + nz * o, hot = burnt(b.x0 + x, b.z0 + z), dead = plan.burnt || hot > .3;
          if (noise((b.x0 + x) / 40, (b.z0 + z) / 40, 823) < .38) continue;
          const name = dead ? b.pick(['candle_stump', 'candle', 'candles_few']) : b.pick(['candles_few', 'candles_few', 'candles_many', 'candle', 'lantern', 'candle_tall']), keep = P.PARTS.get(name).keep;
          if (t.room(name) && !t.inLane(x, z, keep) && b.put(name, x, z, b.rnd() * TAU, b.rand(.9, 1.3))) { t.did(name); if (name !== 'candle_stump' && name !== 'candle' && t.lamps < 10) { t.lamps++; b.lamp(x, name === 'candle_tall' ? 1.9 : .5, z, 0, .7, { reach: 7, power: .9 }); } }
        }
      }
      // What the wax did not quite cover, and the swells between: more where the country swells, none in the empty places.
      for (let i = 0; i < 56; i++) {
        const x = b.rand(3, SIDE - 3), z = b.rand(3, SIDE - 3), wx = b.x0 + x, wz = b.z0 + z, full = noise(wx / 34, wz / 34, 825), hot = plan.burnt || burnt(wx, wz) > .3; if (full < .5) continue;
        const name = hot ? b.pick(['wax_cinder', 'candle_stump', 'bones_loose', 'skull_heap']) : b.pick(['wax_mound_a', 'candles_many', 'candles_few', 'candles_few', 'candle', 'candle', 'bones_loose', 'skull_heap']), s = b.rand(.7, 1.15), p = P.PARTS.get(name);
        if (p && t.room(name) && !t.inLane(x, z, p.keep * s) && b.put(name, x, z, b.rnd() * TAU, s)) t.did(name);
      }
      for (let k = 0; k < 9; k++) { const x = (k % 3 + .5) * SIDE / 3, z = (Math.floor(k / 3) + .5) * SIDE / 3, h = burnt(b.x0 + x, b.z0 + z); if (h > 0) { b.paint('ash', x, z, 34, h * .8, .7); b.paint('wax', x, z, 34, .4 * (1 - h) + .04, .7); } }
      for (let i = 0, n = 0; i < 40 && n < 9; i++) { const x = b.rand(5, SIDE - 5), z = b.rand(5, SIDE - 5); if (b.free(x, z, 1.7)) { b.grave(x, z); b.reserve(x, z, 1); n++; } }
    }
  });

  return P;
});
