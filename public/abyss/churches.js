// The Hollow: the Swallowed Churches. For a thousand years churches sank through the earth and came to rest here at all
// angles, one on another: naves one walks down between pews that face the wrong way, steeples sunk to their bells, a church
// on its side with its door in the air, portals that open on nothing. Here are its parts (the shapes: scripts/abyss/build/
// churches.mjs) and the land, which takes one composition a block, never the one its neighbours took, turned and mirrored.
// Contract, look and budgets: docs/ABYSS.md. Pure rules: it runs in node and in the game.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, ease, PARTS } = P, SIDE = P.BLOCK, HALF = SIDE / 2, PI = Math.PI, TAU = PI * 2;

  /* ---------------------------------------------------------------- parts */
  const post = (x, z, r, h) => ({ x, z, r, h }), box = (hx, hz, h, o) => ({ hx, hz, h, ...o });
  P.part('pew', { size: [2.4, 1, .7], solid: box(1.17, .3, .95), far: 90 });
  P.part('column_fallen', { size: [6, 1.15, 1.25], solid: box(2.9, .46, .95), far: 150 });
  P.part('column_stump', { size: [1.2, 2, 1.2], solid: { r: .5, h: 1.8 }, far: 150 });
  P.part('church_rubble', { size: [4, 1.45, 3.6], solid: { r: 1.35, h: 1 }, far: 150, keep: 1.8 });
  P.part('window_lit', { size: [2.4, 5, .5], solid: box(1.14, .24, 4.6), far: 240 });
  P.part('statue_hood_a', { size: [1, 2.6, 1], solid: { r: .47, h: 2.4 }, far: 170 });      // its hands joined
  P.part('statue_hood_b', { size: [1, 2.6, 1.05], solid: { r: .47, h: 2.4 }, far: 170 });   // it carries its own face
  P.part('bell_fallen', { size: [2.4, 2.05, 2.4], solid: box(.98, 1.05, 1.9), far: 150 });
  // A bay of a nave, six metres along x: the pier at -3, the arch to the next pier at +3. b is the last of a row: half an arch.
  P.part('nave_bay_a', { size: [7.4, 12.2, 1.9], solid: [post(-3, 0, .78, 4.7), box(3.36, .43, 11, { x: -.36, y0: 8.2 })], far: 260 });
  P.part('nave_bay_b', { size: [6, 10.1, 1.9], solid: [post(-3, 0, .78, 4.7), box(1.7, .43, 9.4, { x: -2, y0: 7.6 })], far: 260 });
  P.part('nave_rib', { size: [9.8, 14.2, 2.2], solid: [-1, 1].flatMap(e => [post(e * 4.42, 0, .4, 8.6), { r: .5, x: e * 4.1, y0: 8.6, h: 11 }]), far: 260 });   // (sunk to its capitals it still stands in the way)
  P.part('pier_broken', { size: [2, 5.8, 1.8], solid: { r: .8, h: 5 }, far: 200 });
  P.part('wall_lancet_a', { size: [5.4, 7.8, 1.1], solid: box(2.7, .46, 7.2), far: 240 });
  P.part('wall_lancet_b', { size: [5.2, 6.8, 1.1], solid: [box(2.6, .46, 1.6), box(.6, .43, 6.4, { x: -2 }), box(.55, .43, 3.2, { x: 2 })], far: 220 });
  P.part('rose_flat', { size: [9.3, .45, 9.3], far: 180, keep: 5, shadow: false });         // one walks over it
  P.part('steeple_sunk', { size: [6, 19.9, 6], solid: [box(2.75, 2.75, 6), { r: 2.2, h: 9.5, y0: 6 }, { r: 1.5, h: 14, y0: 9.5 }], far: 300 });
  P.part('spire_lean', { size: [5.7, 15, 4.9], solid: [{ r: 2.3, x: -1.05, h: 4 }, { r: 1.2, x: .6, h: 11, y0: 4 }], far: 280 });
  P.part('portal_saints', { size: [8.2, 9.5, 2.3], solid: [...[-1, 1].flatMap(e => [box(1.12, 1.05, 8, { x: e * 2.98 }), box(.22, .35, 5.4, { x: e * 1.64, z: -.55 })]), box(3.6, .95, 7.8, { y0: 5.7 })], far: 260 });
  P.part('buttress_fly', { size: [8.9, 11.4, 1.6], solid: box(1.25, .72, 9, { x: -3.3 }), far: 260, keep: 3.2 });
  P.part('pulpit', { size: [2.4, 5.05, 2], solid: { r: .95, h: 3.1 }, far: 150 });
  P.part('font', { size: [1.55, 1.55, 1.5], solid: { r: .68, h: 1.2 }, far: 120 });
  P.part('organ_loft', { size: [6.4, 7.5, 2.3], solid: [post(-2.5, .55, .42, 3), post(2.5, .55, .42, 3), box(3.1, 1.05, 6.8, { y0: 3 })], roof: { hx: 3.1, hz: 1.05, h: 3 }, far: 200 });
  P.part('cloister_bay', { size: [4.4, 4.7, 1.15], solid: [box(2.08, .34, .95), post(-2, 0, .28, 3.4), post(0, 0, .28, 3.4), box(2.08, .26, 4.5, { y0: 3.4 })], far: 180 });
  P.part('well_dry', { size: [2.7, 3.6, 2.6], solid: { r: 1.12, h: 1.05 }, far: 130 });
  P.part('church_shards', { size: [2.6, .3, 2.4], far: 70, keep: 1, shadow: false });           // underfoot: slates, paving, glass that still shines a little
  // The church that lies on its side: its west front (one goes in through the rose, toward -z), and six metres of its nave.
  P.part('tipped_front', { size: [14.4, 8.5, 3.7], solid: [box(2.4, .75, 7.8, { x: -4.7 }), box(2.1, .75, 6, { x: 4.4 }), box(5.6, .75, 7.8, { x: -1, y0: 5.8 })], far: 260 });
  P.part('tipped_bay', { size: [13, 8.7, 6.6], solid: [box(.88, 3, 8, { x: -5.62 }), box(.62, 3, 6.6, { x: 5.78 }), box(6.2, 3, 8.4, { y0: 7 })], roof: { hx: 6, hz: 3, h: 7 }, far: 260 });

  /* ---------------------------------------------------------------- the block at work */
  // A metre a cell: KEPT is spoken for (a way, a thing's room), SOLID stops a body.
  const cells = new Uint8Array(SIDE * SIDE), KEPT = 1, SOLID = 2, MOST = 300, KINDS = 24;
  const spread = (b, v) => (b.rnd() + b.rnd() - 1) * v;                                     // -v..v, mostly near nothing

  class Yard {
    constructor(b) { cells.fill(0); this.b = b; this.count = 0; this.lamps = 0; this.kinds = new Set([PARTS.get('church_shards')]); this.dead = []; this.prize = b.chance(.2); this.flat = new Frame(this, HALF, HALF); }
    // Is a disc free of what was put before (mask: of what kind)?
    open(x, z, r, mask = 3) {
      const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(SIDE - 1, Math.floor(x + r)), j0 = Math.max(0, Math.floor(z - r)), j1 = Math.min(SIDE - 1, Math.floor(z + r)), rr = (r + .2) ** 2;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (!(cells[j * SIDE + i] & mask)) continue; const dx = i + .5 - x, dz = j + .5 - z; if (dx * dx + dz * dz <= rr) return false; }
      return true;
    }
    disc(x, z, r, v) { const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(SIDE - 1, Math.floor(x + r)), j0 = Math.max(0, Math.floor(z - r)), j1 = Math.min(SIDE - 1, Math.floor(z + r)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if ((i + .5 - x) ** 2 + (j + .5 - z) ** 2 <= r * r) cells[j * SIDE + i] |= v; }
    rect(x, z, hx, hz, yaw, v) {
      const c = Math.cos(yaw), n = Math.sin(yaw), ex = Math.abs(hx * c) + Math.abs(hz * n), ez = Math.abs(hx * n) + Math.abs(hz * c), i0 = Math.max(0, Math.floor(x - ex)), i1 = Math.min(SIDE - 1, Math.floor(x + ex)), j0 = Math.max(0, Math.floor(z - ez)), j1 = Math.min(SIDE - 1, Math.floor(z + ez));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + .5 - x, dz = j + .5 - z; if (Math.abs(dx * c - dz * n) <= hx && Math.abs(dx * n + dz * c) <= hz) cells[j * SIDE + i] |= v; }
    }
    place(p, x, z, yaw, s, y, tx, tz) {
      if (this.count >= MOST || this.kinds.size >= KINDS && !this.kinds.has(p)) return false; this.kinds.add(p); this.b.add(p.name, x, z, yaw, s, y, tx, tz); this.count++;
      if (!p.solids.length) this.disc(x, z, Math.max(.6, p.keep * s), KEPT);
      for (const q of p.solids) { if (q.y0 * s + y > 1.7) continue; const c = Math.cos(yaw), n = Math.sin(yaw), cx = x + (q.x * c + q.z * n) * s, cz = z + (q.z * c - q.x * n) * s; if (q.r) this.disc(cx, cz, q.r * s + .55, KEPT | SOLID); else this.rect(cx, cz, q.hx * s + .5, q.hz * s + .5, yaw + q.yaw, KEPT | SOLID); }
      return true;
    }
    // Last of all: which of the graves offered are open ground, and enough of them.
    finish(least = 8, most = 16) {
      const b = this.b, out = [], good = (x, z) => x > 1.5 && z > 1.5 && x < SIDE - 1.5 && z < SIDE - 1.5 && this.open(x, z, 1.75, SOLID) && b.free(x, z, .4, .4) && !out.some(g => (g[0] - x) ** 2 + (g[1] - z) ** 2 < 12);
      for (const [x, z] of this.dead) if (out.length < most && good(x, z)) out.push([x, z]);
      for (let i = 0; i < 80 && out.length < least; i++) { const x = b.rand(3, SIDE - 3), z = b.rand(3, SIDE - 3); if (good(x, z)) out.push([x, z]); }
      for (const g of out) b.grave(g[0], g[1]);
    }
  }

  // A place in the block with its own directions: u to the right, v toward the front; turned by a, mirrored when m is -1.
  class Frame {
    constructor(yard, x, z, a = 0, m = 1) { this.y = yard; this.b = yard.b; this.x = x; this.z = z; this.a = a; this.c = Math.cos(a); this.n = Math.sin(a); this.m = m; }
    X(u, v) { return this.x + u * this.m * this.c + v * this.n; }
    Z(u, v) { return this.z + v * this.c - u * this.m * this.n; }
    at(u, v, a = 0) { return new Frame(this.y, this.X(u, v), this.Z(u, v), this.a + a * this.m, this.m); }
    // The yaw at which a thing's own right-hand side points along (du, dv): for shapes that reach to one side.
    along(du, dv) { const x = du * this.m * this.c + dv * this.n, z = dv * this.c - du * this.m * this.n; return this.m * (Math.atan2(-z, x) - this.a); }
    inside(x, z, r) { return x >= r && z >= r && x <= SIDE - r && z <= SIDE - r; }
    room(u, v, r) { const x = this.X(u, v), z = this.Z(u, v); return this.inside(x, z, Math.min(r, 3)) && this.y.open(x, z, r) && this.b.free(x, z, r); }
    // put: where there is room for it. set: looking only at the spot itself, for rows. add: whatever stands there (never on a road).
    put(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) { const p = PARTS.get(part), x = this.X(u, v), z = this.Z(u, v), r = p.keep * s; return this.inside(x, z, r) && this.y.open(x, z, r) && this.b.free(x, z, r) && this.y.place(p, x, z, this.a + yaw * this.m, s, y, tx, tz * this.m); }
    set(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0, r = .4) { const p = PARTS.get(part), x = this.X(u, v), z = this.Z(u, v); return this.inside(x, z, .3) && this.y.open(x, z, r) && this.b.free(x, z, Math.max(r, p.reach * s * .8), .8) && this.y.place(p, x, z, this.a + yaw * this.m, s, y, tx, tz * this.m); }
    add(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) { const p = PARTS.get(part), x = this.X(u, v), z = this.Z(u, v); return this.inside(x, z, .2) && this.b.free(x, z, Math.max(.3, p.reach * s * .8), .6) && this.y.place(p, x, z, this.a + yaw * this.m, s, y, tx, tz * this.m); }
    keep(u, v, r) { this.y.disc(this.X(u, v), this.Z(u, v), r, KEPT); }
    // A way through that nothing is put on.
    lane(u0, v0, u1, v1, half = 2.6) { const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 2); for (let k = 0; k <= n; k++) this.keep(u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n, half); }
    paint(ch, u, v, r, value = 1, soft = .5) { this.b.paint(ch, this.X(u, v), this.Z(u, v), r, value, soft); }
    strip(ch, u0, v0, u1, v1, half, value = 1, soft = .5) { this.b.strip(ch, this.X(u0, v0), this.Z(u0, v0), this.X(u1, v1), this.Z(u1, v1), half, value, soft); }
    dead(u, v) { this.y.dead.push([this.X(u, v), this.Z(u, v)]); }
    lamp(u, y, v, reach = 8, power = 1, color = 0) { const x = this.X(u, v), z = this.Z(u, v); if (this.y.lamps < 10 && this.inside(x, z, 0) && this.b.free(x, z, .2, -1)) { this.y.lamps++; this.b.lamp(x, y, z, color, 1, { reach, power }); } }
    // What the composition leads the eye to, now and then.
    prize(u, v) { const x = this.X(u, v), z = this.Z(u, v); if (!this.y.prize || !this.inside(x, z, 1.5) || !this.y.open(x, z, .7, SOLID) || !this.b.free(x, z, .5, .3)) return; this.y.prize = false; const k = this.b.rnd(); this.b.loot(k < .52 ? 'ammo' : k < .84 ? 'med' : 'cells', x, z); }
    // Things that give light, with their light (share: how much of it, where several stand close together).
    candles(part, u, v, yaw = 0, s = 1, y = 0, share = 1) { if (!(y ? this.add(part, u, v, yaw, s, y) : this.set(part, u, v, yaw, s, 0, 0, 0, .3))) return false; const [w, h, k] = CANDLES[part]; if (share) this.lamp(u, y + h * s, v, w, k * share); this.b.paint('wax', this.X(u, v), this.Z(u, v), PARTS.get(part).size[0] * .8 * s, .8, .7); return true; }
    window(u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0, share = 1) { if (!this.set('window_lit', u, v, yaw, s, y, tx, tz)) return false; this.lamp(u, 1.8 * s + y, v, 11, 1.1 * share); return true; }
    lit(u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) { if (!this.set('wall_lancet_a', u, v, yaw, s, y, tx, tz)) return false; this.lamp(u, 3 * s + y, v, 13, 1.3); return true; }
  }
  // (metres the light reaches, how high it burns, how strongly)
  const CANDLES = { candles_few: [6, .45, .7], candles_many: [8, .6, 1], candle_bank: [10, 1.1, 1.2], candle_drift: [10, .5, 1.2], candle_tall: [8, 1.9, .9], font: [8, 1.7, 1], pulpit: [9, 3.4, 1], niche_shrine: [9, 1.3, 1] };

  /* ---------------------------------------------------------------- pieces of churches */
  const sink = (b, v) => -b.rnd() * v;
  // An arcade: n bays along the frame's v from v0, `side` the way it looks. ruin 0..1: how much of it fell.
  function arcade(f, u, v0, n, ruin = .3, y = 0, tilt = 0) {
    const b = f.b, yaw = f.along(0, 1); let stood = false;
    for (let k = 0; k < n; k++) {
      const v = v0 + 3 + k * 6, last = k === n - 1 || b.rnd() < ruin; if (!last) { stood = f.set('nave_bay_a', u, v, yaw, 1, y, tilt, 0, 0) || stood; continue; }
      const c = b.rnd(); if (stood || c < .55) f.set('nave_bay_b', u, v, yaw, 1, y, tilt, 0, 0); else if (c < .8) f.set('pier_broken', u, v - 3, b.rnd() * TAU, b.rand(.8, 1.05), sink(b, 1), spread(b, .1), spread(b, .1), 0); stood = false;
    }
  }
  function pews(f, u, v, rows, gap = 1.7, yaw = 0, lost = .15) { const b = f.b; for (let k = 0; k < rows; k++) for (const e of [-1, 1]) { if (b.rnd() < lost) continue; const bad = b.rnd() < .16; f.set('pew', u + e * 2.35 + spread(b, .06), v + k * gap + spread(b, .12), yaw + spread(b, bad ? .9 : .08), 1, bad ? -.08 : 0, bad ? spread(b, .25) : 0, spread(b, .04)); } }
  const SMALL = ['church_rubble', 'column_stump', 'column_fallen', 'bones_loose', 'bones_loose'];
  function rubble(f, u, v, n, far) { const b = f.b; for (let k = 0; k < n; k++) { const a = b.rnd() * TAU, r = Math.sqrt(b.rnd()) * far; f.put(b.pick(['church_rubble', 'column_fallen', 'church_rubble', 'column_stump']), u + Math.sin(a) * r, v + Math.cos(a) * r, b.rnd() * TAU, b.rand(.6, 1.1), sink(b, .25), spread(b, .12), spread(b, .12)); } }
  function steeple(f, u, v, deep, lean, s = 1) { const b = f.b, a = b.rnd() * TAU; if (!f.put('steeple_sunk', u, v, spread(b, .8), s, -deep, Math.cos(a) * lean, Math.sin(a) * lean)) return false; f.paint('silt', u, v, 6 * s, 1, .6); if (deep < 2) f.lamp(u, 2.6 * s - deep, v, 12, 1.1); return true; }
  // What is left above ground of something that went down. Each kind stands for a whole church below.
  const SUNK = [
    // a vault's ribs, one behind another, their capitals at the ground: one walks over a nave
    (f, b) => { const n = 4 + Math.floor(b.rnd() * 3), y = b.rand(-9.6, -8.3); let any = false; for (let k = 0; k < n; k++) any = f.set('nave_rib', spread(b, .4), (k - n / 2) * 5.4, spread(b, .1), 1, y - k * .35, spread(b, .16), spread(b, .08), 0, 1) || any; if (any) { f.lane(0, -n * 2.7 - 3, 0, n * 2.7 + 3, 2.4); f.strip('silt', 0, -n * 2.7, 0, n * 2.7, 5, 1, .6); f.candles('candles_many', 2.9, -1.5, .5); rubble(f, 0, 0, 3, 11); } },
    // the head of a lit window, looking out of the clay
    (f, b) => { const y = b.rand(-2.9, -1.9), t = b.pick([-1, 1]) * b.rand(.1, .24); if (!f.set('window_lit', 0, 0, spread(b, .4), 1.35, y, spread(b, .1), t, .5)) return; f.lamp(0, 1.1, 0, 10, 1); f.paint('silt', 0, 0, 5, 1, .6); f.candles('candles_few', -1.7, 1.3, 1, 1, 0, 0); f.candles('candles_few', 1.5, 1.7, 2, 1, 0, 0); saint(f, 3.2, 3, PI - .7); },
    // the plan of a church: stumps in two rows, floor between them
    (f, b) => { const n = 4; f.strip('flags', 0, -11, 0, 11, 4.6, .95, .5); for (let k = 0; k < n; k++) for (const e of [-1, 1]) { const c = b.rnd(); if (c < .15) f.set('column_fallen', e * 4.6, (k - 1.5) * 6, b.rnd() * TAU, 1, -.1); else f.set(c < .5 ? 'pier_broken' : 'column_stump', e * 4, (k - 1.5) * 6, b.rnd() * TAU, c < .5 ? b.rand(.75, 1) : 1.2, sink(b, c < .5 ? 2.4 : .4), spread(b, .1), spread(b, .1)); } f.candles('font', 0, -8, 0); },
    // a portal up to its shoulders in the earth
    (f, b) => { if (f.set('portal_saints', 0, 0, spread(b, .2), 1, -3.5, spread(b, .14), spread(b, .2), 1)) { f.paint('silt', 0, 0, 7, 1, .6); f.candles('candles_many', 3.2, 2.6, .4); rubble(f, 0, 0, 3, 8); } },
    (f, b) => { if (steeple(f, 0, 0, b.rand(3, 11), b.rand(.05, .25), b.rand(.75, 1.05))) rubble(f, 0, 0, 2, 8); },
    // a buttress and what it once held up
    (f, b) => { f.put('buttress_fly', 0, 0, 0, 1, sink(b, 2), 0, spread(b, .14)); f.put(b.pick(['wall_lancet_b', 'pier_broken']), 7.5, spread(b, 1), PI / 2, 1, sink(b, 2), spread(b, .1), spread(b, .1)); rubble(f, 3, 0, 3, 8); },
    // a bell, and pews drawn up to it
    (f, b) => { if (!f.put('bell_fallen', 0, 0, spread(b, .3), b.rand(1.1, 1.5), sink(b, .4))) return; f.candles('candles_many', 2.1, 1.2); for (let k = 0; k < 3; k++) f.set('pew', spread(b, .5), 3.8 + k * 1.7, PI + spread(b, .1), 1); }
  ];
  const statues = ['statue_hood_a', 'statue_hood_b'];
  function saint(f, u, v, yaw, s = 1) { const b = f.b; return f.set(b.pick(statues), u, v, yaw + spread(b, .12), s * b.rand(.94, 1.12), sink(b, .3), spread(b, .09), spread(b, .09), .5); }

  /* ---------------------------------------------------------------- compositions */
  // The nave: one walks down it between the pews, and all of them face the way one came from. At its end a light.
  function nave(f, b) {
    const n = 5, v0 = -16; f.strip('flags', 0, v0 - 4, 0, 19, 5.4, 1, .35);
    arcade(f, -5, v0, n, .16); arcade(f, 5, v0, n, .3);
    for (let k = 0; k <= n; k++) if (b.rnd() > .22) f.set('nave_rib', 0, v0 + k * 6, spread(b, .02), 1, sink(b, .2), spread(b, .05), 0, 0);
    pews(f, 0, v0 + 7.5, 10);                                                                // (the altar is at -v: they look to +v)
    f.lit(0, v0 - 6.4, 0, 1.12); for (const e of [-1, 1]) { if (b.chance(.6)) f.window(e * 4.3, v0 - 4.2, -e * .85, 1.2, 0, 0, 0, .5); else f.set('wall_lancet_b', e * 4.9, v0 - 3.9, -e * .95, 1, -.4); } f.candles('candle_bank', 0, v0 - 4.9, 0, 1, 0, .7); f.candles('candles_many', -2.4, v0 - 3.9, .4, 1, 0, 0); f.candles('candle_tall', 1.9, v0 - 4.3, 0, 1, 0, 0);
    if (f.set('pulpit', 3.1, v0 + 3.2, -.7)) f.lamp(3.1, 3.4, v0 + 3.2, 9, 1);
    for (const [u, k, y] of [[-10.6, 0, PI / 2], [-10.6, 2, PI / 2], [10.6, 1, -PI / 2], [10.6, 3, -PI / 2]]) { const v = v0 + 3 + k * 7 + spread(b, 1); if (b.rnd() < .45) f.lit(u, v, y, 1, sink(b, .6), 0, spread(b, .05)); else f.set('wall_lancet_b', u, v, y + (b.chance(.5) ? PI : 0), 1, sink(b, .8), 0, spread(b, .08)); }
    f.candles('font', -2.7, 17.2); saint(f, -3.4, 20, 0); saint(f, 3.4, 20, 0); f.lane(0, v0 + 1, 0, 26, 1.4); f.prize(-3.6, v0 + 1); for (let k = 0; k < 6; k++) f.dead(b.pick([-8, 0, 8]), v0 + k * 6);
  }
  // The steeple field: a town that went down whole, and only its steeples still stand out of the clay.
  function steeples(f, b) {
    steeple(f, 0, -4, .3, .05, 1.1); f.candles('candle_bank', 0, 1.2, 0, 1, 0, .8); f.candles('candles_many', 2.6, 1, .4, 1, 0, 0);
    const n = 6 + Math.floor(b.rnd() * 3); for (let k = 0, a = b.rnd() * TAU; k < n; k++) { a += TAU / n + spread(b, .3); const r = b.rand(20, 52), u = Math.sin(a) * r, v = Math.cos(a) * r; if (k % 3 === 1) { if (f.put('spire_lean', u, v, b.rnd() * TAU, b.rand(.75, 1.1), sink(b, 1))) { f.add('candles_many', u, v, 0, 1); f.lamp(u, .8, v, 9, 1); } } else steeple(f, u, v, b.rand(0, k % 3 ? 9 : 5), b.rand(.04, .25), b.rand(.7, 1.05)); }
    for (let k = 0; k < 3; k++) f.put('bell_fallen', b.rand(-26, 26), b.rand(-26, 26), b.rnd() * TAU, b.rand(.8, 1.2), sink(b, .3)); f.prize(3, 4);
  }
  // The church on its side: in through its rose window, along the wall it lies on, out where it broke off.
  function tipped(f, b) {
    const g = new Frame(f.y, f.x, f.z, f.a, 1), v0 = 14, n = 3; if (!g.set('tipped_front', 0, v0, 0, 1, 0, 0, 0, 0)) return nave(f, b);
    for (let k = 0; k < n; k++) g.add('tipped_bay', 0, v0 - 3.7 - k * 6, 0); g.lane(0, v0 + 10, 0, v0 - 30, 2.6); g.strip('silt', 0, v0 + 4, 0, v0 - 24, 7, 1, .4);
    g.candles('candle_drift', 3.1, v0 - 5, .3); g.candles('candles_many', -3.6, v0 - 11, 1.2); g.candles('candle_bank', 3.8, v0 - 16, -PI / 2);
    for (const [u, v, y] of [[3.6, 1.2, .2], [-3.4, -14.5, 2.8], [3.5, -11, -1.9]]) saint(g, u, v0 + v, y);
    g.candles('candles_few', -3.1, v0 + 2.4); rubble(g, 0, v0 - 27, 7, 10); steeple(g, -17, v0 - 16, 3, .2, 1); g.put('nave_bay_b', 14, v0 - 20, 1.1, 1, sink(b, 1), .1, .1); g.put('buttress_fly', 15, v0 - 4, PI, 1, -.5, 0, .08); g.prize(-3.4, v0 - 8);
    for (let k = 0; k < 6; k++) g.dead(b.rand(-3, 3), v0 - 2 - k * 4);
  }
  // The cloister: a court walled by arches, in its middle a dry well, and round it those who will not look at it.
  function cloister(f, b) {
    const n = 4, h = n * 2.05, w = h + .6; f.paint('flags', 0, 0, h * 1.5, .95, .35);
    for (const [k, a] of [[0, 0], [1, PI / 2], [2, PI], [3, -PI / 2]]) { const g = f.at(Math.sin(a) * w, Math.cos(a) * w, a); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 4.1; if (!(k & 1) && (i === 1 || i === 2) || b.rnd() < .1) continue; g.set('cloister_bay', u, 0, PI, 1, sink(b, .12), spread(b, .03), 0, 0); } if (!(k & 1)) for (const e of [-1, 1]) g.set('column_stump', e * 3.4, .2, b.rnd() * 6, .9); }
    f.set('well_dry', 0, 0, spread(b, .5)); for (const e of [-1, 1]) f.lane(0, e * 2.4, 0, e * (w + 6), 1.8); f.lamp(0, 1.4, 0, 8, .55, [.35, .95, .85]);
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + .45; saint(f, Math.sin(a) * 4.7, Math.cos(a) * 4.7, a); }
    for (const [u, v] of [[-w + .1, 2], [w - .1, -4.1], [w - .1, 4.2]]) f.candles('candles_few', u, v, 0, 1, .97); f.candles('candles_many', -6.5, -6.4, .7); f.candles('candle_bank', 6.2, 6.6, PI + .7);
    f.lit(-13.5, -13, .8, 1, -.4); steeple(f, 17, -16, 2.5, .14, 1); f.set('organ_loft', 0, -20, 0, 1, sink(b, .4)); f.prize(-6, 6);
  }
  // The row of portals: one behind another, each open on the next, the last on nothing.
  function portals(f, b) {
    const n = 5, step = 13; f.strip('flags', 0, -34, 0, 34, 3, .95, .5);
    for (let k = 0; k < n; k++) { const v = 26 - k * step; f.set('portal_saints', spread(b, .5), v, spread(b, .07), 1, sink(b, .35), spread(b, .08), spread(b, .07), 0); if (k < n - 1 && (!k || b.chance(.6))) f.candles(b.pick(['candles_many', 'candle_tall']), b.pick([-1, 1]) * 2.1, v + (k ? -2.4 : 2.2), b.rnd() * 6); if (b.chance(.55)) saint(f, (k & 1 ? -1 : 1) * 4.6, v + 5, k & 1 ? PI / 2 : -PI / 2); }
    f.candles('candle_drift', 0, -34, 0, 1); f.set('rose_flat', 0, -42, b.rnd() * 6, .8, 0); f.lamp(0, .5, -42, 10, 1);
    for (const e of [-1, 1]) { f.put('buttress_fly', e * 13, b.rand(-20, 20), e > 0 ? PI : 0, 1, -.3, 0, spread(b, .1)); f.put('nave_bay_b', e * 18, b.rand(-26, 26), b.rnd() * TAU, 1, sink(b, 2), spread(b, .15), spread(b, .15)); } f.lane(0, -46, 0, 46, 1.4); f.prize(2, -37);
  }
  // A lit window alone in the dark, candles below it, and a few of wax who came to look and stayed.
  function lone(f, b) {
    f.paint('silt', 0, 0, 24, 1, .6); f.window(0, 0, 0, 1.3, 0, -.04, .05); f.candles('candle_drift', 0, 3.4, 0); f.candles('candle_bank', -2.9, 1.2, .3, 1, 0, .5); f.candles('candles_many', 2.7, 1.4, -.4, 1, 0, 0);
    for (const [u, v, y] of [[-1.6, 7.2, PI], [1.9, 8, PI - .3], [.3, 10.6, PI + .1]]) f.set(b.pick(['wax_figure_a', 'wax_figure_b', 'wax_figure_c']), u, v, y, 1); pews(f, 0, 13, 3, 1.9, PI, .3); f.put('column_fallen', -9, 5, .8, 1, -.1); f.put('bell_fallen', 9.5, 2, -.8, 1, -.2); f.prize(-3, 8.6); f.keep(0, 4, 16);
    f.put('pier_broken', -21, -14, 0, 1.1, -.5, .1, .08); f.put('wall_lancet_b', 22, -17, -.5, 1, -1, 0, .1);
  }
  // Those who turned their backs: a rose window lies burning in the ground, and round it, ring behind ring, they look away.
  function turned(f, b) {
    f.set('rose_flat', 0, 0, b.rnd() * 6, 1.1); f.lamp(0, .5, 0, 15, 1.7); f.lamp(1.8, .5, 1.4, 7, .7); f.paint('silt', 0, 0, 18, 1, .6);
    for (const [r, n] of [[7.4, 9], [11.2, 13], [15.4, 14]]) for (let k = 0; k < n; k++) { const a = (k + (n & 1) * .5) / n * TAU + spread(b, .05); if (Math.abs(Math.sin(a)) * r < 2 || b.rnd() < .1) continue; saint(f, Math.sin(a) * r, Math.cos(a) * r, a); }
    for (const e of [-1, 1]) f.put('spire_lean', e * 27, b.rand(-14, 14), e > 0 ? PI : 0, 1, -.4); f.candles('candles_few', 6.1, 1.3); f.candles('candles_few', -5.9, -1.6); f.put('organ_loft', 0, -24, 0, 1, -.3); f.prize(0, 6.4);
  }
  // One on another: where many came down in one place.
  function heap(f, b) {
    f.paint('silt', 0, 0, 20, 1, .5); arcade(f, -6, -9, 3, .1, -.4, .06); f.set('steeple_sunk', 2.5, -5, .4, 1.05, 1.6, .1, -.22); for (const [u, v, s] of [[2, -8.4, 1.5], [5.6, -4, 1.6], [-.8, -4, 1.4], [2.8, -1.2, 1.7]]) f.add('church_rubble', u, v, b.rnd() * 6, s, -.1); f.lamp(2.5, 4.4, -5, 13, 1.2);
    f.set('buttress_fly', 11, 3, PI + .3, 1, -.8, .05, .16, 0); f.lit(-1, 7.5, .35, 1, -.9, 0, -.2); f.set('portal_saints', 13.5, -12, -.5, 1, -.9, .06, .17, 0); f.set('nave_rib', -13, 4, 1.2, 1, -2.4, 0, .16, 0); f.set('wall_lancet_b', -13, -12, .9, 1, -1, 0, .18); f.put('bell_fallen', 6, 12.5, .7, 1.2, -.2); f.candles('candle_bank', -1.4, 9.4, .35, 1, 0, .7); f.candles('candles_many', 2.6, 9.6, 0, 1, 0, 0); f.candles('candles_few', 7.6, 1); f.candles('font', -7, 13, 0, 1); rubble(f, 0, 0, 9, 26); f.prize(1, 11);
  }

  /* ---------------------------------------------------------------- the land */
  const PLANS = [['nave', nave], ['steeples', steeples], ['tipped', tipped], ['cloister', cloister], ['portals', portals], ['lone', lone], ['turned', turned], ['heap', heap]];
  // Which one a block has: dealt in four turns, like the squares of a board, each turn leaving out what its neighbours took.
  function deal(bx, bz, seed) {
    const turn = (bx & 1) + 2 * (bz & 1); let taken = 0, beside = 0;
    if (turn) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((bx + i & 1) + 2 * (bz + j & 1) < turn) { const d = 1 << deal(bx + i, bz + j, seed); taken |= d; if (!i || !j) beside |= d; }
    if (taken === (1 << PLANS.length) - 1) taken = beside;                                  // (all of them round one: then only not the one next door)
    const free = PLANS.map((_, i) => i).filter(i => !(taken >> i & 1)); return free[Math.floor(hash(bx, bz, 7301, seed) * free.length)];
  }
  // An arcade that belonged to something far greater, and runs through the country without minding blocks.
  function great(y) {
    const b = y.b, s = b.seed; for (let k = Math.floor((b.x0 - 40) / 210); k * 210 < b.x0 + SIDE + 40; k++) {
      const at = k * 210 + hash(k, 3, 7311, s) * 120, c = z => at + (noise(z / 170, k * 3.1, 7313, s) - .5) * 60 - b.x0;
      for (let i = Math.ceil(b.z0 / 6); i * 6 < b.z0 + SIDE; i++) { const z = i * 6 + 3, x = c(z), h = noise(i / 5, k * 7.7, 7317, s); if (h < .5 || x < 4 || x > SIDE - 4) continue; const whole = noise((i + 1) / 5, k * 7.7, 7317, s) >= .5, g = (c(z + 1) - c(z - 1)) / 2; y.flat.set(whole ? 'nave_bay_a' : 'nave_bay_b', x - HALF, z - b.z0 - HALF, -Math.atan2(1, g), 1, -.3 - 1.6 * noise(i / 9, k, 7319, s), 0, 0, 3); }
    }
  }
  P.land('churches', {
    name: 'The Swallowed Churches', ground: { silt: .55, flags: .1, wet: .12 }, which: (bx, bz, seed) => PLANS[deal(bx, bz, seed)][0], plans: PLANS.map(p => p[0]),
    make(b) {
      const y = new Yard(b); let best = -1e9, u = 0, v = 0;
      for (let i = 0; i < 9; i++) { const p = b.rand(-20, 20), q = b.rand(-20, 20), k = Math.min(30, b.roadGap(HALF + p, HALF + q)) - Math.hypot(p, q) * .15; if (k > best) { best = k; u = p; v = q; } }
      const f = new Frame(y, HALF + u, HALF + v, Math.floor(b.rnd() * 4) * PI / 2 + spread(b, .5), b.chance(.5) ? -1 : 1);
      PLANS[deal(b.bx, b.bz, b.seed)][1](f, b); great(y);
      // round it what is left of others, far enough apart that each has its own ground
      const g = y.flat; let last = -1; for (let k = 0, n = 0; k < 40 && n < 10; k++) { const p = b.rand(-54, 54), q = b.rand(-54, 54); if (!g.room(p, q, 8)) continue; let i = Math.floor(b.rnd() * SUNK.length); if (i === last) i = (i + 1) % SUNK.length; last = i; SUNK[i](g.at(p, q, b.rnd() * TAU), b); g.keep(p, q, 7); n++; }
      for (let k = 0; k < 11; k++) { const p = b.rand(-58, 58), q = b.rand(-58, 58); if (b.chance(.4)) g.paint('flags', p, q, b.rand(3, 8), b.rand(.5, .9), .7); for (let i = 0; i < 4; i++) g.put(b.pick(SMALL), p + spread(b, 5), q + spread(b, 5), b.rnd() * TAU, b.rand(.55, 1.05), sink(b, .25), spread(b, .1), spread(b, .1)); }
      // crumbs of it all underfoot, in drifts, on the ways too
      for (let k = 0; k < 14; k++) { const p = b.rand(-56, 56), q = b.rand(-56, 56), n = 1 + Math.floor(b.rnd() * 4); for (let i = 0; i < n; i++) { const u = p + spread(b, 5), v = q + spread(b, 5), x = HALF + u, z = HALF + v; if (g.inside(x, z, 1.5) && y.open(x, z, 1.1, SOLID) && b.free(x, z, 1.2, .3)) y.place(PARTS.get('church_shards'), x, z, b.rnd() * TAU, b.rand(.7, 1.15), 0, 0, 0); } }
      y.finish();
    }
  });
  return P;
});
