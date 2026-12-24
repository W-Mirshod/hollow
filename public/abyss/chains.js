// The Hollow: the Chain Yards. The living once tried to hold the great body down: with chains from the vault, with bolts
// through its bones, with machines nobody understands any more. Iron stands black against the cold glow; the ground
// between is nearly bare; a lamp burns at the foot of what is still in use. Shapes: scripts/abyss/build/chains.mjs.
// What hangs is hung from a `chain_long`, whose foot goes where the thing's eye is. Contract: docs/ABYSS.md.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { PARTS } = P, SIDE = P.BLOCK, HALF = SIDE / 2, PI = Math.PI, TAU = PI * 2;

  /* ---------------------------------------------------------------- the parts */
  const both = fn => [fn(-1), fn(1)], bars = [0, 1, 2, 3, 5, 6].map(i => i / 7 * TAU + .22);
  for (const [name, size, solid, far, more] of [
    // chains: a foot at the origin, thinner toward the top. (Lifted clear of the ground they stop nobody.)
    ['chain_long', [.4, 40, .4], { r: .19, h: 40 }, 230, { airy: true }],
    ['chain_great', [1, 60, 1], { r: .42, h: 60 }, 420, { airy: true, macro: true }],
    ['chain_slant', [14.6, 30, 2.4], { x: -.1, hx: 1.05, hz: .85, h: 1.1 }, 260, { airy: true }],               // to its rock at the origin, away to +x
    ['chain_loose', [4.1, .3, 1.5], null, 70],
    ['cage_hung', [1.4, 9, 1.4], { r: .66, y0: -8.7, h: -6 }, 190, { hangs: true }],
    ['cage_fallen', [1.5, 1.4, 3.2], { hx: .62, hz: 1.35, h: 1.2 }, 110],
    ['iron_rail', [3, 1.1, .1], { hx: 1.5, hz: .06, h: 1.1 }, 110],
    ['gibbet', [2.6, 6, .6], [{ x: -.98, r: .28, h: 6 }, { x: 1.06, r: .28, y0: 3.2, h: 5.2 }], 200],
    // what hangs from them, or fell: foot at the origin; the eyes at 4.3, 2.3 and 2.4 m
    ['anchor_great', [2.5, 4.4, 2.5], { r: .6, h: 4.3 }, 190, { keep: 1.3 }],
    ['bell_dumb', [1.8, 2.4, 1.8], { r: .84, h: 2.1 }, 170],
    ['hook_great', [1, 2.5, .5], { r: .36, h: 2.3 }, 150],
    // the bone: it rises toward +x, and one can walk under its knuckle
    ['shackle_bone', [12.2, 6.6, 5.5], [{ x: -3.7, hx: 2.8, hz: .95, h: 2.2 }, { x: -.5, hx: .95, hz: 1.35, y0: .5, h: 4.2 }, { x: 3.4, hx: 2.7, hz: 1.4, y0: 2.4, h: 6.4 }, { x: 1.4, z: 2.2, r: .62, h: 1 }, { x: 1.5, z: -2.2, r: .62, h: 1 }], 260],
    ['link_heap', [4.2, 1.7, 3.6], { r: 1.55, h: 1.3 }, 140],
    // machines
    ['capstan', [5.4, 2.2, 5.2], [{ r: 1.0, h: 2 }, ...bars.map(a => ({ x: Math.sin(a) * 1.75, z: Math.cos(a) * 1.75, hx: .08, hz: .9, yaw: a, y0: 1, h: 1.35 }))], 150],
    ['iron_tower', [5.3, 18, 5.3], [...both(x => both(z => ({ x: x * 2.1, z: z * 2.1, r: .26, h: 7 }))).flat(), { hx: 1.3, hz: 1.3, y0: 7, h: 17.6 }, { z: 2.3, hx: .24, hz: .1, h: 7 }], 420, { macro: true }],
    ['pit_grate', [6.5, .4, 6.6], null, 130, { keep: 3.4 }],                                                       // flat enough to walk and drive over
    ['hook_rack', [4.2, 2.7, 1], { hx: 2.05, hz: .42, h: 2.6 }, 130],
    ['wheel_rust', [5.2, 4.5, 1.2], { hx: 2.35, hz: .32, h: 4.3 }, 190],
    ['hoist_bones', [5.1, 7.4, 1.8], [{ x: -1.55, r: .5, h: 7.3 }, { x: -.65, hx: 1.85, hz: .78, h: .9 }, { x: 2.05, r: .5, y0: 1.5, h: 3.7 }], 200],
    ['engine_bed', [3.3, 3.2, 2.2], [{ hx: 1.4, hz: .56, h: 1.05 }, { x: -.35, hx: .4, hz: 1.02, h: 3.1 }, { x: 1.62, r: .22, h: .45 }], 140],
    ['engine_ring', [3.3, 3.4, 2.3], [{ hx: 1.6, hz: .3, h: 3.35 }, { x: .75, z: .82, r: .2, h: .5 }], 150],
    ['door_alone', [2.8, 4.1, 2.3], [...both(x => ({ x: x * 1.03, hx: .2, hz: .25, h: 3.9 })), { x: -1.09, z: -.95, hx: .8, hz: .08, yaw: 1.92, h: 3.3 }], 160],
    ['pylon_fallen', [18, 4.6, 5], [{ x: -6.2, hx: 2.6, hz: 1.5, h: 3 }, { x: -1.6, z: .2, hx: 2, hz: 1, h: 3 }, { x: 4.4, z: 1, hx: 4.3, hz: .8, yaw: -.147, h: 1.8 }], 240]
  ]) P.part(name, { size, far, ...(solid && { solid }), ...more });

  /* ---------------------------------------------------------------- tools of the trade */
  // A place in the block with its own directions, turned and mirrored: u to the right, v toward its front. A composition is
  // written once, straight, and stands anywhere.
  class Yard {
    constructor(b, x, z, a = 0, m = 1, taken = []) { this.b = b; this.x = x; this.z = z; this.a = a; this.c = Math.cos(a); this.n = Math.sin(a); this.m = m; this.taken = taken; }
    X(u, v) { return this.x + u * this.m * this.c + v * this.n; }
    Z(u, v) { return this.z + v * this.c - u * this.m * this.n; }
    at(u, v, a = 0) { return new Yard(this.b, this.X(u, v), this.Z(u, v), this.a + a * this.m, this.m, this.taken); }
    // Off the roads, the landmarks and the border, inside the block, `r` metres clear of what stands?
    open(u, v, r) { const x = this.X(u, v), z = this.Z(u, v); if (x < 1 || z < 1 || x > SIDE - 1 || z > SIDE - 1 || !this.b.free(x, z, r)) return false; for (const t of this.taken) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + r) ** 2) return false; return true; }
    keep(u, v, r) { this.taken.push([this.X(u, v), this.Z(u, v), r]); }
    // Stands a thing there whatever is there (roads and landmarks apart). put: only where there is room for it and `gap`
    // metres round it. (yaw is the thing's own; a mirrored place turns it the other way.)
    add(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) {
      const x = this.X(u, v), z = this.Z(u, v), r = y > 2 ? .3 : PARTS.get(part) ? Math.min(PARTS.get(part).reach * s * .8, 4) : .6;
      if (x < .5 || z < .5 || x > SIDE - .5 || z > SIDE - .5 || !this.b.free(x, z, r, .5)) return false;
      this.b.add(part, x, z, this.a + yaw * this.m, s, y, tx, tz * this.m); return true;
    }
    put(part, u, v, yaw = 0, s = 1, gap = 1, y = 0, tx = 0, tz = 0) {
      const p = PARTS.get(part), r = (p ? p.keep : 1) * s; if (!this.open(u, v, r + gap)) return false;
      this.keep(u, v, r); this.b.add(part, this.X(u, v), this.Z(u, v), this.a + yaw * this.m, s, y, tx, tz * this.m); return true;
    }
    paint(ch, u, v, r, value = 1, soft = .6) { this.b.paint(ch, this.X(u, v), this.Z(u, v), r, value, soft); }
    strip(ch, u0, v0, u1, v1, half, value = 1, soft = .6) { this.b.strip(ch, this.X(u0, v0), this.Z(u0, v0), this.X(u1, v1), this.Z(u1, v1), half, value, soft); }
    // Ten lamps a block, no more: whoever comes too late stays in the dark (`spare`: is there light left for one more?).
    get spare() { return (this.taken.lamps || 0) < 10; }
    lamp(u, y, v, reach, power = 1, color = 0) { const x = this.X(u, v), z = this.Z(u, v); if (this.spare && x > 0 && z > 0 && x < SIDE && z < SIDE) { this.taken.lamps = (this.taken.lamps || 0) + 1; this.b.lamp(x, y, z, color, 1, { reach, power }); } }
    grave(u, v) { const x = this.X(u, v), z = this.Z(u, v); if (x > 1 && z > 1 && x < SIDE - 1 && z < SIDE - 1 && this.open(u, v, 1.1)) { this.b.grave(x, z); return 1; } return 0; }

    /* warm places */
    brazier(u, v) { if (!this.spare || !this.put('brazier', u, v, this.b.rnd() * 6, 1, .3)) return false; this.lamp(u, 1.35, v, 16, 1.05); this.paint('ash', u, v, 3, .8, .9); return true; }
    candles(u, v, n = 2) { const b = this.b; if (!this.spare || !this.add(n > 2 ? 'candles_many' : 'candles_few', u, v, b.rnd() * 6)) return false; for (let i = 1; i < n; i++) { const a = b.rnd() * TAU; this.add('candles_few', u + Math.sin(a) * .9, v + Math.cos(a) * .9, a, .8 + b.rnd() * .4); } this.paint('wax', u, v, 1.6, .7, .8); this.lamp(u, .6, v, n > 2 ? 9 : 7, .9); return true; }

    /* what hangs: its chain goes on up from its eye */
    chain(u, v, foot, s = 1) { return this.add('chain_long', u, v, this.b.rnd() * 6, s, foot); }
    hang(part, u, v, foot, s = 1) { if (!this.add(part, u, v, this.b.rnd() * 6, s, foot)) return false; this.chain(u, v, foot + EYE[part] * s); return true; }
    // A chain bolted down at a slant. In one stretch of country they all pull the same way: they had something by a limb.
    slant(u, v, s = 1) {
      const x = this.X(u, v), z = this.Z(u, v), pull = P.noise((this.b.x0 + x) / 900, (this.b.z0 + z) / 900, 611) * 9 + (this.b.rnd() - .5) * .3; if (!this.open(u, v, 3.5 * s)) return false;
      this.keep(u, v, 2 * s); this.b.add('chain_slant', x, z, pull, s); return true;
    }
    // Wax ran over those who stayed: a robed one, looking along `yaw`.
    figure(u, v, yaw, s = 1) { return this.add(this.b.pick(FIGURES), u, v, yaw, s * (.95 + this.b.rnd() * .12)); }
    // A cage with its floor `foot` metres up; lit: somebody has set candles in it.
    cage(u, v, foot, lit = false, yaw = this.b.rnd() * 6) {
      if (!this.add('cage_hung', u, v, yaw, 1, foot + 8.68)) return false; this.chain(u, v, foot + 8.6);
      if (lit && this.spare) { this.add('candles_few', u, v, 0, 1, foot + .03); this.lamp(u, foot + .7, v, 10, 1); }
      return true;
    }
    // A railing round part of a circle, from angle a0 to a1; it leaves out what `gaps` says.
    rail(r, a0, a1, gaps = .2) { const n = Math.max(1, Math.round((a1 - a0) * r / 3.05)); for (let i = 0; i < n; i++) if (!this.b.chance(gaps)) { const a = a0 + (i + .5) / n * (a1 - a0); this.add('iron_rail', Math.sin(a) * r, Math.cos(a) * r, a, 1, 0, 0, (this.b.rnd() - .5) * .05); } }
  }
  const FIGURES = ['wax_figure_a', 'wax_figure_b'];
  const EYE = { anchor_great: 4.12, bell_dumb: 2.24, hook_great: 2.36 };

  /* ---------------------------------------------------------------- the compositions */
  // Each is given the middle of its block, turned and mirrored, and furnishes some forty metres round it.
  const SCENES = [
    // A court round a capstan. Its chain runs over the ground to one that comes from the vault.
    function capstan(y, b) {
      y.paint('ash', 0, 0, 22, .9, .5); y.paint('silt', 0, 0, 5.4, .75, .3); y.paint('ash', 0, 0, 2.2, 1, .5);
      y.put('capstan', 0, 0, 0, 1.15); y.keep(0, 0, 4.6); y.add('lantern', 0, 0, 0, 1, 2.5);
      for (const i of [0, 1, 3, 5, 6]) if (b.chance(.62)) { const a = i / 7 * TAU + .22 - .24; y.figure(Math.sin(a) * 2.5, Math.cos(a) * 2.5, a + PI / 2, 1); } y.lamp(0, 2.7, 0, 13, 1);
      for (let i = 0; i < 4; i++) y.add('chain_loose', 4.6 + i * 3.7, -.9 - i * .25, .06, 1);
      y.put('chain_great', 21, -2, 0, 1.6); y.put('link_heap', 23.5, 2.2, .7, 1, 0); y.candles(19.6, .8);
      y.put('iron_tower', -19, -15, .2, 1.05); y.lamp(-19, 15.6, -15, 24, 1.6); y.brazier(-15.2, -11);
      y.put('hook_rack', -13, 9, 1.2); y.put('hoist_bones', 6, 18, 2.7); y.brazier(1, 16.5); y.put('wheel_rust', -7, 21, .5);
      y.at(0, 0).rail(17.5, PI * 1.05, PI * 1.75, .25); y.at(0, 0).rail(17.5, .4, 1.1, .3);
      for (const [u, v, f] of [[-8, -8, 7], [9, -10, 6.2], [12, 9, 8.5]]) y.hang(b.pick(['hook_great', 'bell_dumb', 'hook_great']), u, v, f);
      y.put('gibbet', -26, 6, 1.4); y.put('cage_fallen', 13, -15, 1);
    },
    // An avenue between two rows of cages. Someone has set lights in a few, and at its end a door stands in nothing.
    function avenue(y, b) {
      y.strip('silt', 0, -58, 0, 58, 3.6, .8, .6); y.strip('ash', -9, -58, -9, 58, 7, .6, .9); y.strip('ash', 9, -58, 9, 58, 7, .6, .9); y.keep(0, 0, 3);
      y.put('door_alone', 0, -50, 0, 1.25, 0); y.candles(-2.4, -48.6, 3); y.candles(2.5, -49, 2); y.figure(-3.3, -46.6, PI - .2); y.figure(3.2, -46.2, PI + .3); y.brazier(4.4, 48); y.put('iron_tower', 17, 30, 0); y.lamp(17, 15, 30, 24, 1.6);
      y.put('hook_rack', -17, 14, 1.4); y.put('engine_ring', 19, -18, -1.3); y.brazier(16.2, -15); y.put('wheel_rust', -20, -30, .9); y.put('chain_great', -25, 34, 0, 1.8); y.put('chain_great', 27, -40, 0, 1.1);
      const lit = Math.floor(b.rnd() * 3);
      for (let i = 0; i < 12; i++) for (const f of [-1, 1]) {
        const v = -45 + i * 8.2 + f * 1.1, u = f * (5.5 + b.rnd() * .8), k = i * 2 + (f > 0 ? 1 : 0); if (b.chance(.12)) { if (b.chance(.6)) y.put('cage_fallen', u + f, v, b.rnd() * 3, 1, .2); y.chain(u, v, 7 + b.rnd() * 3); continue; }
        y.cage(u, v, 2.4 + (k * 7 % 5) * .55, k % 5 === lit); if (k % 7 === (lit + 2) % 7) { y.candles(u * 1.1, v + .6, 2); if (b.chance(.6)) y.figure(u * 1.32, v, -f * PI / 2 + (b.rnd() - .5) * .5); }
      }
    },
    // Chains to walk among, some to the ground, with things on them at every height; in the middle one light.
    function forest(y, b) {
      y.paint('wet', 4, 3, 26, .62, .8); y.paint('wet', -16, -14, 13, .85, .7); y.keep(0, 0, 6); y.paint('bone', 0, 0, 6, .7, .8);
      y.add('bell_dumb', .3, 0, .4, 1.25, 0, .5, .12); y.candles(2.1, .7, 3); y.candles(-1.9, 1, 2); y.candles(.5, -2, 2); y.figure(3.4, 2.4, -2.2); y.figure(-1.2, 3.8, 2.8);
      for (let i = 0, n = 0; i < 120 && n < 38; i++) {
        const a = i * 2.39996 + b.rnd() * .5, r = 7 + Math.sqrt(i / 90) * 46, u = Math.sin(a) * r, v = Math.cos(a) * r; if (!y.open(u, v, 2.4)) continue; y.keep(u, v, 1); n++;
        const k = b.rnd(); if (k < .3) y.chain(u, v, b.rnd() * .6 - .2, 1); else if (k < .66) y.chain(u, v, 2.4 + b.rnd() * 4, 1); else if (k < .78) y.hang('hook_great', u, v, 1.9 + b.rnd() * 3); else if (k < .87) y.hang('bell_dumb', u, v, 2.6 + b.rnd() * 5); else if (k < .93) y.hang('anchor_great', u, v, 2.8 + b.rnd() * 5); else y.cage(u, v, 2.6 + b.rnd() * 3, n % 3 === 0);
      }
      for (const [u, v, s] of [[-22, 12, 1.7], [17, -24, 1.2], [28, 22, 1.9]]) y.put('chain_great', u, v, 0, s); y.put('link_heap', -24, 15, 1); y.brazier(-20, 16);
    },
    // Where they were hung up for the others to see: gibbets round a hill of wax, the oldest on its top.
    function gibbets(y, b) {
      y.paint('ash', 0, 0, 30, .55, .8); y.paint('wax', 0, 0, 9, .9, .5); y.put('wax_mound_b', 0, 0, .3, 1.1, 0); y.keep(0, 0, 6); y.add('gibbet', .4, .3, .5, 1.5, 3.2); y.add('chain_great', -1.6, -9.5, 0, 1.4, 4);
      y.lamp(2.6, 3.6, 4.2, 15, 1.2); y.lamp(-4.4, 1.6, 3, 11, 1); y.candles(5.4, 4.6, 3); y.candles(-6.2, 3.2, 2);
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU * 1.35 + .5, r = 13 + i * 2.6; y.put('gibbet', Math.sin(a) * r, Math.cos(a) * r, a + b.rnd() * 1.2 - 1.6, .9 + b.rnd() * .5, 1.6, -.1, (b.rnd() - .5) * .09, (b.rnd() - .5) * .12); if (i % 4 === 1) y.candles(Math.sin(a) * r - .9, Math.cos(a) * r + .8, 2); }
      y.at(0, 0).rail(11, .2, 2.3, .3); y.put('cage_fallen', 9.5, -9, .8); y.put('hook_rack', -21, -17, 2.2); y.put('door_alone', 3, 31, .1, 1); y.brazier(6.4, 30); y.slant(-28, 20, 1); y.put('link_heap', 27, -8, .2);
    },
    // What they held it down by. Three bones of one limb, each in its manacle; the longest chains of all go up from here.
    function bones(y, b) {
      y.paint('skin', 0, 0, 24, .5, .9); y.strip('bone', -34, -4, 30, 4, 7, .8, .8); y.keep(0, 0, 2);
      for (const [u, v, a, s] of [[-17, -3, .1, 1.25], [6, 4, -.2, 1.5], [30, -6, .35, 1.05]]) { y.put('shackle_bone', u, v, a, s, 0); const q = y.at(u, v, a); q.add('chain_great', -.4 * s, .1, .4, s * .95, 4.1 * s); q.candles(1.6 * s, 3.5 * s, 3); q.candles(-1.4 * s, -2.4 * s, 2); q.paint('wet', -4 * s, 0, 5, .7, .8); }
      y.slant(-4, -21, 1.1); y.slant(20, 19, 1.1); y.slant(-27, 16, 1); y.brazier(-2, 14); y.put('capstan', -10, 18, .4); y.put('engine_bed', 13, -17, .5); y.brazier(16.4, -15); y.put('iron_tower', -34, -24, .3); y.lamp(-34, 15, -24, 24, 1.6);
      y.put('rib_great', 40, 14, 1.2, .8); y.put('rib_great', 44, 2, 1.4, .9); y.put('link_heap', 2, -14, 1.2); y.put('wheel_rust', 26, 27, -.5);
    },
    // A tower that something came down upon; its neighbour leans, and still burns.
    function fallen(y, b) {
      y.paint('ash', 0, 0, 26, .8, .7); y.paint('wet', 9, 9, 10, .75, .8);
      const l = y.at(-3, 1, .35); for (const u of [-7, 0, 7]) l.keep(u, u > 0 ? 1.2 : 0, 3); l.add('pylon_fallen', 0, 0, 0, 1.2);
      y.put('iron_tower', 14, -13, .7, 1.1, 0, -.15, .09, -.1); y.lamp(13, 15.6, -12, 24, 1.6); y.brazier(10, -8.4);
      const m = y.at(-20, -19, -1.1); for (const u of [-6, 0, 6]) m.keep(u, 0, 2.6); m.add('pylon_fallen', 0, 0, 0, .9);
      y.put('link_heap', 3, 12, .4, 1.1); y.put('wheel_rust', -15, 15, 1.9); y.put('wheel_rust', 24, 4, .3, .8); y.put('cage_fallen', 6.5, -4.5, 2); y.put('cage_fallen', -9, -8.5, .6); y.put('chain_great', 25, 21, 0, 1.4); y.put('chain_great', -29, 6, 0, 1.1); y.candles(-6.5, 4.6, 3); y.brazier(-19, 25); y.put('hoist_bones', -23, 28, 1);
      y.put('anchor_great', -4, -17, 1, 1.1, .6, -.3, .55, .3); y.put('hook_rack', 27, -20, 1.2); y.at(14, -13).rail(9, 1.6, 4, .35);
    },
    // Pits with lids of bars, a cold light under them, and hands.
    function pits(y, b) {
      y.paint('wet', 0, 0, 24, .6, .8); const list = [[0, 0, 1.25], [-15, 9, 1], [13, 13, 1.05], [16, -10, .95], [-9, -16, 1.1]], skip = b.chance(.4) ? 1 + Math.floor(b.rnd() * 4) : 0;
      list.forEach(([u, v, s], i) => {
        if (i && i === skip) return; if (!y.put('pit_grate', u, v, i * 1.3, s, 0)) return; y.lamp(u, .5, v, 9, .8, COLD); y.paint('wet', u, v, 6 * s, .8, .6);
        const a = Math.atan2(u, v) + PI; if (i) y.at(u, v).rail(4.6 * s, a + .9, a + TAU - .9, .25);
      });
      y.put('hoist_bones', 4.6, -4.4, .8, 1.1, 0); y.brazier(-5.6, 3); y.put('engine_bed', -21, -3, 1.4); y.brazier(-19, -6.6); y.put('capstan', 27, 4, .3); y.put('iron_tower', -27, 24, .1); y.lamp(-27, 15, 24, 24, 1.6); y.brazier(-23, 20.4);
      y.cage(9, 5.6, 3.1, true); y.cage(-8.4, 13, 3.6); y.cage(9.6, -17, 2.9); y.hang('hook_great', -12.5, -9.5, 2.6); y.put('chain_great', 25, -24, 0, 1.8); y.slant(-31, -20, 1);
    },
    // A door, and behind it two rows of things that were done to somebody.
    function ward(y, b) {
      y.strip('flags', 0, -24, 0, 26, 3.4, .8, .5); y.paint('ash', 0, 0, 27, .7, .7); y.paint('wet', 0, -4, 4.6, .9, .6); y.keep(0, 0, 1.6);
      y.put('door_alone', 0, 24, 0, 1.2, 0); y.candles(3, 25, 2); y.candles(-3, 24.6, 3);
      const row = b.chance(.5) ? ['engine_bed', 'engine_ring', 'hook_rack', 'engine_bed'] : ['engine_ring', 'hook_rack', 'engine_bed', 'engine_ring'];
      for (let i = 0; i < 4; i++) for (const f of [-1, 1]) { const v = 16 - i * 9 - (f > 0 ? 2.4 : 0), what = row[f > 0 ? 3 - i : i]; y.put(what, f * 6.6, v, f * (what === 'engine_ring' ? -1.2 : 1.35) + (b.rnd() - .5) * .3, 1, .3); if (i % 2 === (f > 0 ? 1 : 0)) y.brazier(f * 5.4, v - 4.4); }
      for (const [u, v, f, lit] of [[-3.6, 6, 4.4, false], [4, -9, 3.8, true], [-4.4, -20, 5, false]]) y.cage(u, v, f, lit);
      y.figure(-2.4, 9, 1.4); y.figure(2.6, -13, -1.6); y.put('wheel_rust', 0, -31, 0, 1.35); y.put('chain_great', -5, -35, 0, 1.5); y.put('chain_great', 6, -36, 0, 1.2); y.candles(1.6, -28.8, 3); y.candles(-2, -28.6, 2); y.at(0, -12).rail(21, 1.1, 1.9, .3); y.at(0, -12).rail(21, 4.4, 5.2, .3); y.put('gibbet', 23, 20, -.8); y.put('gibbet', -24, 17, 1.9);
    }
  ];
  // Smaller things, in the corners a composition leaves: each is a few steps wide and has its own reason to go there.
  const CORNERS = [
    (y, b) => { y.put('gibbet', 0, 0, b.rnd() * 6, 1.05); y.put('gibbet', 5.2, -3.4, b.rnd() * 6, .9, 1, 0, .06); y.candles(1.4, 1.6, 3); y.figure(2.6, 2.4, 3.9); },
    (y, b) => { y.put('wheel_rust', 0, 0, .3, .9); y.put('link_heap', 5.6, 2.4, 1, .7, .6); y.add('chain_loose', 3, 4.6, .5, 1.3); y.brazier(-1.6, 3.6); },
    (y, b) => { y.put('bell_dumb', 0, 0, .7, 1.1, 1, .1, .62, .2); y.chain(3.4, -1.4, 6.5, 1.1); y.candles(1.6, 1.7, 2); y.add('chain_loose', -3.4, 1.4, 1.2, 1); },
    (y, b) => { y.put('hook_rack', 0, 0, .2); y.put('cage_fallen', 4.4, 2.6, 2.4, 1, .4); y.add('skull', 3.2, 3.9, 1, 1, .02); y.brazier(-1, 3); y.add('bone_heap', -3.4, -1.8, 1); },
    (y, b) => { if (!y.put('pit_grate', 0, 0, b.rnd() * 6, .8, 0)) return; y.lamp(0, .5, 0, 8, .8, COLD); y.rail(3.9, .4, 4.4, .15); y.paint('wet', 0, 0, 6, .8, .7); y.hang('hook_great', .4, .2, 2.7); },
    (y, b) => { y.put('anchor_great', 0, 0, .4, 1.15, 1, -.45, .85, .15); y.chain(-3, -2, 5.4, 1.2); for (let i = 0; i < 3; i++) y.add('chain_loose', 3 + i * 3.6, 3 + i * .7, -.2, 1.05); y.candles(.6, 3, 2); },
    (y, b) => { y.cage(0, 0, 2.5, true); y.cage(3.6, -2.8, 4.3); y.cage(-3, -3.4, 3.4); y.figure(1, 3.2, PI); y.candles(.2, 1.7, 2); },
    (y, b) => { if (!y.slant(0, 0, 1.15)) return; y.candles(2.4, 1.8, 3); y.figure(3.2, .2, -1.2); y.add('lantern', -1.8, 1.8, 0); },
    (y, b) => { for (let i = 0; i < 6; i++) if (i !== 3) y.add('iron_rail', -7.6 + i * 3.02, Math.sin(i * .8) * .3, -.1 + i * .05, 1, 0, 0, (b.rnd() - .5) * .08); y.put('engine_ring', -1, -4.4, .3, .95, .4); y.brazier(2.6, -2.6); }
  ];
  const COLD = [.35, .95, .85], TOWER = P.BELFRIES.find(q => q.id === 'chains');

  // Round the belfry the yards are wide: its winches stand there, and those who come to wind them must see what is coming.
  function belfry(b, y) {
    const tu = TOWER.x - b.x0, tv = TOWER.z - b.z0, off = (x, z) => Math.hypot(x - tu, z - tv), w = new Yard(b, 0, 0, 0, 1, y.taken); let n = 0;
    b.paint('ash', tu, tv, 74, .7, .6); b.paint('silt', tu, tv, 40, .5, .3);
    for (let i = 0; i < 60 && n < 9; i++) { const x = b.rand(6, SIDE - 6), z = b.rand(6, SIDE - 6), d = off(x, z); if (d < 34 || !w.open(x, z, 9)) continue; w.keep(x, z, 2); const k = n++; if (k < 3) w.add('chain_great', x, z, b.rnd() * 6, 1.1 + b.rnd() * .6, d < 60 ? 4 + b.rnd() * 3 : -.3); else if (k < 5) w.cage(x, z, 3 + b.rnd() * 2, k === 3); else if (k < 7) w.hang(b.pick(['bell_dumb', 'hook_great']), x, z, 4 + b.rnd() * 4); else w.chain(x, z, 5 + b.rnd() * 3); }
    // those who came to hear the bell, and never did: lights on the ground, faces to the tower
    n = 0; for (let i = 0; i < 60 && n < 5; i++) { const x = b.rand(5, SIDE - 5), z = b.rand(5, SIDE - 5), d = off(x, z); if (d < 36 || d > 68 || !w.open(x, z, 7)) continue; const a = Math.atan2(tu - x, tv - z); w.keep(x, z, 1.4); w.candles(x, z, 2 + n % 2); if (n++ < 3) w.figure(x - Math.sin(a) * 1.3, z - Math.cos(a) * 1.3, a); }
    // machines keep to the far side of the yards, each with its fire
    const far = b.bx + b.bz & 1 ? ['iron_tower', 'gibbet', 'hoist_bones', 'gibbet'] : ['wheel_rust', 'link_heap', 'gibbet', 'gibbet']; let k = 0, lamps = 0;
    for (let i = 0; i < 80 && k < far.length; i++) { const x = b.rand(9, SIDE - 9), z = b.rand(9, SIDE - 9), d = off(x, z); if (d < 66 || !w.open(x, z, 9.5)) continue; const what = far[k++]; w.put(what, x, z, Math.atan2(tu - x, tv - z), 1, 6); if (what === 'iron_tower') w.lamp(x, 15, z, 24, 1.6); if (lamps < 4) { const a = Math.atan2(tu - x, tv - z); if (w.brazier(x + Math.sin(a) * 4.4, z + Math.cos(a) * 4.4)) lamps++; } }
  }

  // The longest chain of all lies on the ground from one end of the yards to the other, a link as long as a leg: who
  // follows it comes from one work to the next. (Trodden half into the ground, so that one steps over it.)
  function run(b, y) {
    const line = Math.round((b.z0 + HALF) / 384) * 384 + 64, at = x => line + Math.sin(x / 150) * 26 + Math.sin(x / 61 + line) * 9, s = 1.9, step = 3.86 * s;
    if (at(b.x0) < b.z0 - 40 || at(b.x0) > b.z0 + SIDE + 40) return;
    for (let k = Math.ceil(b.x0 / step); k * step < b.x0 + SIDE; k++) { const x = k * step, z = at(x), u = x - b.x0, v = z - b.z0; if (v < 0 || v >= SIDE || !y.open(u, v, .8)) continue; b.add('chain_loose', u, v, -Math.atan((at(x + 2) - at(x - 2)) / 4), s, -.1); b.paint('ash', u, v, 3.4, .75, .9); }
  }

  /* ---------------------------------------------------------------- the land */
  P.land('chains', {
    name: 'The Chain Yards',
    ground: { ash: .42, wet: .16, silt: .1 },
    make(b) {
      const y = new Yard(b, HALF + b.rand(-6, 6), HALF + b.rand(-6, 6), Math.floor(b.rnd() * 4) * PI / 2 + b.rand(-.25, .25), b.chance(.5) ? -1 : 1), flat = new Yard(b, 0, 0, 0, 1, y.taken);
      const near = Math.hypot(TOWER.x - b.x0 - HALF, TOWER.z - b.z0 - HALF) < 118, kind = (((b.bx + b.bz * 3 + (b.seed % 8)) % 8) + 8) % 8;
      if (near) belfry(b, y); else SCENES[kind](y, b);
      if (!near) {
        let first = Math.floor(b.rnd() * CORNERS.length), n = 0;
        for (let i = 0; i < 24 && n < 4; i++) { const x = b.rand(11, SIDE - 11), z = b.rand(11, SIDE - 11); if (!flat.open(x, z, 9)) continue; const c = new Yard(b, x, z, b.rnd() * TAU, b.chance(.5) ? -1 : 1, y.taken); CORNERS[(first + n++ * 4) % CORNERS.length](c, b); c.keep(0, 0, 7); }
        run(b, flat);
      }
      // What there is everywhere: chains lost in the dark overhead, one or two let down at a slant, iron on the ground.
      const wide = near ? 6 : kind === 2 ? 0 : 10; let n = 0;
      for (let i = 0; i < 40 && n < wide; i++) { const x = b.rand(3, SIDE - 3), z = b.rand(3, SIDE - 3); if (!flat.open(x, z, 2.2)) continue; n++; flat.keep(x, z, .8); flat.chain(x, z, b.chance(.2) && !near ? -.2 : 4.6 + b.rnd() * 6, .9 + b.rnd() * .35); }
      n = 0; for (let i = 0; i < 16 && n < (near ? 1 : 2); i++) { const x = b.rand(8, SIDE - 8), z = b.rand(8, SIDE - 8); if (near && Math.hypot(TOWER.x - b.x0 - x, TOWER.z - b.z0 - z) < 64) continue; if (flat.slant(x, z, .9 + b.rnd() * .4)) n++; }
      for (let i = 0; i < 7; i++) { const x = b.rand(4, SIDE - 4), z = b.rand(4, SIDE - 4); if (flat.open(x, z, 2)) flat.add('chain_loose', x, z, b.rnd() * TAU, .8 + b.rnd() * .7); }
      for (let i = 0; i < 6; i++) { const x = b.rand(3, SIDE - 3), z = b.rand(3, SIDE - 3); if (flat.open(x, z, 1.2)) flat.add('bones_loose', x, z, b.rnd() * TAU, .8 + b.rnd() * .5); }
      if (!near && b.chance(.6)) { const x = b.rand(10, SIDE - 10), z = b.rand(10, SIDE - 10); if (flat.put('cage_fallen', x, z, b.rnd() * TAU, 1, 2.5)) flat.add('skull', x + 1.4, z + .8, b.rnd() * 6, 1, 0, .3); }
      for (let i = 0; i < 6; i++) b.paint(b.pick(['ash', 'ash', 'wet', 'silt']), b.rand(0, SIDE), b.rand(0, SIDE), b.rand(5, 13), b.rand(.5, .9), .9);
      let graves = 0; for (let i = 0; i < 60 && graves < 12; i++) graves += flat.grave(b.rand(4, SIDE - 4), b.rand(4, SIDE - 4));
      if (b.chance(.2)) { for (let i = 0; i < 12; i++) { const u = b.rand(-18, 18), v = b.rand(-18, 18); if (y.open(u, v, .8)) { b.loot(b.pick(['ammo', 'ammo', 'med', 'cells']), y.X(u, v), y.Z(u, v)); break; } } }
    }
  });
  return P;
});
