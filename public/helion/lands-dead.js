// The Hollow: the three lands of Helion's dead. The Ash Orchard: olives that died standing, every row planted toward the sun.
// The Tombs of the Sun Kings: streets of the dead on axes that run north, to the sun they stopped. The Idol Quarry: pits and
// canyons cut into white stone, with the gods still in it.
//
// What crosses a border between blocks is worked out in the world's metres and is the same from both sides: the orchard's rows
// and field walls, the avenues of the tombs, the cliffs between two pits and the one way through them. What stands about in
// it is the block's own plan, never the one a neighbour has. The core's blocks have plans chosen by hand (`hand`).
// Contract, look and budgets: docs/ECLIPSE_PLAIN.md, docs/HELION.md. Pure rules: it runs in node and in the game.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, ease, PARTS } = P, SIDE = P.BLOCK, HALF = SIDE / 2, PI = Math.PI, TAU = PI * 2, EMBER = Object.freeze([1, .45, .14]);

  /* ================================================================ tools of the trade */
  // The block being furnished, a metre a cell: KEPT is spoken for, SOLID stops a body.
  const cells = new Uint8Array(SIDE * SIDE), KEPT = 1, SOLID = 2, MOST = 430, KINDS = 24;

  class Yard {
    constructor(b) {
      cells.fill(0); this.b = b; this.limit = Math.abs(b.bx) < 6 && b.bz < 5 ? KINDS - 2 : KINDS;   // (the core's streets bring lamps of their own)
      this.count = 0; this.kinds = new Set(); this.dead = []; this.lamps = 0;
      this.flat = new Frame(this, 0, 0); this.prized = false;
    }
    open(x, z, r, mask = 3) {
      const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(SIDE - 1, Math.floor(x + r)), j0 = Math.max(0, Math.floor(z - r)), j1 = Math.min(SIDE - 1, Math.floor(z + r)), rr = (r + .2) ** 2;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!(cells[j * SIDE + i] & mask)) continue;
        const dx = i + .5 - x, dz = j + .5 - z; if (dx * dx + dz * dz <= rr || dx * dx < .3 && dz * dz < .3) return false;
      }
      return true;
    }
    disc(x, z, r, v = KEPT) {
      const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(SIDE - 1, Math.floor(x + r)), j0 = Math.max(0, Math.floor(z - r)), j1 = Math.min(SIDE - 1, Math.floor(z + r)), rr = r * r;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + .5 - x, dz = j + .5 - z; if (dx * dx + dz * dz <= rr) cells[j * SIDE + i] |= v; }
    }
    rect(x, z, hx, hz, yaw, v = KEPT) {
      const c = Math.cos(yaw), n = Math.sin(yaw), ex = Math.abs(hx * c) + Math.abs(hz * n), ez = Math.abs(hx * n) + Math.abs(hz * c);
      const i0 = Math.max(0, Math.floor(x - ex)), i1 = Math.min(SIDE - 1, Math.floor(x + ex)), j0 = Math.max(0, Math.floor(z - ez)), j1 = Math.min(SIDE - 1, Math.floor(z + ez));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + .5 - x, dz = j + .5 - z; if (Math.abs(dx * c - dz * n) <= hx && Math.abs(dx * n + dz * c) <= hz) cells[j * SIDE + i] |= v; }
    }
    // Is there room for a disc: in the block, off the roads, the landmarks and the sea, clear of what stands?
    room(x, z, r, verge = .8, mask = 3) { return x >= 0 && z >= 0 && x < SIDE && z < SIDE && this.open(x, z, r, mask) && this.b.free(x, z, r, verge); }
    // Stands a thing there and speaks for its ground. A block holds so many things and so many kinds (each kind is a draw):
    // whatever comes last goes without, so what matters is put down first.
    place(name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) {
      const p = PARTS.get(name); if (!p) throw new Error('no part named ' + name);
      if (this.count >= MOST || this.kinds.size >= this.limit && !this.kinds.has(name)) return false;
      this.kinds.add(name); this.count++; this.b.add(name, x, z, yaw, s, y, tx, tz);
      if (!p.hangs && !p.solids.length) this.disc(x, z, Math.max(.5, Math.min(p.keep, 1.2) * s));
      for (const q of p.solids) {
        if (q.y0 * s + y > 1.7) continue;
        const c = Math.cos(yaw), n = Math.sin(yaw), cx = x + (q.x * c + q.z * n) * s, cz = z + (q.z * c - q.x * n) * s;
        if (q.r) this.disc(cx, cz, q.r * s + .45, KEPT | SOLID); else this.rect(cx, cz, q.hx * s + .45, q.hz * s + .45, yaw + q.yaw, KEPT | SOLID);
      }
      return true;
    }
    // A lamp that burns (its light is a kind of its own); more: P.lantern's. (null: there is no room for its kinds.)
    lamp(name, x, z, yaw = 0, y = 0, more) {
      if (this.kinds.size >= this.limit - 1 && !this.kinds.has(name)) return null;
      this.kinds.add(name); this.kinds.add(name + '_lit'); this.count += 2; this.lamps++; return P.lantern(this.b, name, x, z, yaw, y, more);
    }
    // What the composition leads the eye to: supplies, now and then (one block in four or so; `sure`: where a story calls for them).
    prize(x, z, chance = .27) {
      if (this.prized || this.b.rnd() >= chance || x < 1 || z < 1 || x > SIDE - 1 || z > SIDE - 1 || !this.b.free(x, z, .4, .3)) return; this.prized = true;
      const k = this.b.rnd(); this.b.loot(k < .5 ? 'ammo' : k < .82 ? 'med' : 'cells', x, z);
    }
    // Last of all: where the dead may climb out, first the places offered, then wherever the ground is open.
    finish(least, most) {
      const b = this.b, out = [], good = (x, z) => x > 2 && z > 2 && x < SIDE - 2 && z < SIDE - 2 && this.open(x, z, 1.6, SOLID) && b.free(x, z, .5, .5) && !out.some(g => (g[0] - x) ** 2 + (g[1] - z) ** 2 < 12);
      for (let i = 0; i < this.dead.length && out.length < most; i += 2) if (good(this.dead[i], this.dead[i + 1])) out.push([this.dead[i], this.dead[i + 1]]);
      for (let i = 0; i < 80 && out.length < least; i++) { const x = b.rand(3, SIDE - 3), z = b.rand(3, SIDE - 3); if (good(x, z)) out.push([x, z]); }
      for (const g of out) b.grave(g[0], g[1]);
    }
  }

  // A place in the block with directions of its own: u to the right, v toward the front. A composition is written once,
  // straight, and stands anywhere, turned (a) and mirrored (m -1; the parts themselves are never mirrored).
  class Frame {
    constructor(yard, x, z, a = 0, m = 1) { this.y = yard; this.b = yard.b; this.x = x; this.z = z; this.a = a; this.c = Math.cos(a); this.n = Math.sin(a); this.m = m; }
    X(u, v) { return this.x + u * this.m * this.c + v * this.n; }
    Z(u, v) { return this.z + v * this.c - u * this.m * this.n; }
    at(u, v, a = 0, m = 1) { return new Frame(this.y, this.X(u, v), this.Z(u, v), this.a + a * this.m, this.m * m); }
    room(u, v, r, verge, mask) { return this.y.room(this.X(u, v), this.Z(u, v), r, verge, mask); }
    // put: stands a thing where there is room for it (r: how much; its own keep when left out). add: whatever is there, for
    // things that lean on others or lie inside something; still never out of the block or on a road.
    // set: like put, but into ground the plan kept for itself: only what is solid is in its way.
    put(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0, r, mask) {
      const p = PARTS.get(part); if (!this.room(u, v, r ?? p.keep * s, .5, mask)) return false;
      return this.y.place(part, this.X(u, v), this.Z(u, v), this.a + yaw * this.m, s, y, tx, tz * this.m);
    }
    set(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) { return this.put(part, u, v, yaw, s, y, tx, tz, Math.max(.4, PARTS.get(part).reach * s), SOLID); }
    // lean: for a thing whose back is in a wall: only the ground before it (r wide, `out` before its middle) has to be free.
    lean(part, u, v, yaw = 0, s = 1, y = 0, r = 2, out = 3) { return this.room(u, v + out, r, .5, SOLID) && this.add(part, u, v, yaw, s, y); }
    add(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) {
      const x = this.X(u, v), z = this.Z(u, v); if (x < 0 || z < 0 || x >= SIDE || z >= SIDE || !this.b.free(x, z, Math.min(PARTS.get(part).reach * s, 1.4), .3)) return false;
      // (what is wider than a road is asked about along its whole width)
      const W = PARTS.get(part).size[0] * s / 2, t = this.a + yaw * this.m; if (W > 5) for (const q of [-.92, -.46, .46, .92]) if (!this.b.free(x + q * W * Math.cos(t), z - q * W * Math.sin(t), 3, .5)) return false;
      return this.y.place(part, x, z, t, s, y, tx, tz * this.m);
    }
    lamp(part, u, v, yaw = 0, y = 0, more) { const x = this.X(u, v), z = this.Z(u, v); return x < 0 || z < 0 || x >= SIDE || z >= SIDE || !this.b.free(x, z, .3, .2) ? null : this.y.lamp(part, x, z, this.a + yaw * this.m, y, more); }
    keep(u, v, r) { this.y.disc(this.X(u, v), this.Z(u, v), r); }
    lane(u0, v0, u1, v1, half) { const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 2); for (let k = 0; k <= n; k++) this.keep(u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n, half); }
    paint(ch, u, v, r, value = 1, soft = .5) { this.b.paint(ch, this.X(u, v), this.Z(u, v), r, value, soft); }
    strip(ch, u0, v0, u1, v1, half, value = 1, soft = .5) { this.b.strip(ch, this.X(u0, v0), this.Z(u0, v0), this.X(u1, v1), this.Z(u1, v1), half, value, soft); }
    dead(u, v) { this.y.dead.push(this.X(u, v), this.Z(u, v)); }
    prize(u, v, chance) { this.y.prize(this.X(u, v), this.Z(u, v), chance); }
    // A handful of small things about a place, where there is room.
    strew(kinds, n, u, v, reach, lo = .8, hi = 1.2) { const b = this.b; for (let i = 0; i < n; i++) { const a = b.rnd() * TAU, r = Math.sqrt(b.rnd()) * reach; this.put(b.pick(kinds), u + Math.sin(a) * r, v + Math.cos(a) * r, b.rnd() * TAU, b.rand(lo, hi)); } }
  }
  const spread = (b, v) => (b.rnd() + b.rnd() - 1) * v;                         // -v..v, mostly near nothing
  // The yaw at which a thing at (u, v) looks at (0, 0).
  const facing = (u, v) => Math.atan2(-u, -v);
  const KNEEL = ['kneel_a', 'kneel_b', 'kneel_c', 'kneel_e'];

  // A land: its plans by name, each block's own (`which`), never the one a neighbour took. Blocks are dealt in four turns, like
  // the squares of a board, and each turn looks at the turns before it. hand: { 'bx,bz': a plan's name, or one made for that block alone }, the core's.
  function country(id, salt, { name, ground, plans, hand = {}, graves, before, after }) {
    const ids = Object.keys(plans);
    const deal = (bx, bz, seed) => {
      const fixed = hand[bx + ',' + bz]; if (fixed) return typeof fixed === 'string' ? ids.indexOf(fixed) : 30;
      const turn = (bx & 1) + 2 * (bz & 1); let all = 0, beside = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && ((bx + i & 1) + 2 * (bz + j & 1) < turn || hand[(bx + i) + ',' + (bz + j)])) { const d = 1 << deal(bx + i, bz + j, seed); all |= d; if (!i || !j) beside |= d; }
      let free = ids.map((_, k) => k).filter(k => !(all >> k & 1)); if (!free.length) free = ids.map((_, k) => k).filter(k => !(beside >> k & 1));   // (at least not one that lies side by side with its like)
      return free[Math.floor(hash(bx, bz, salt, seed) * free.length)];
    };
    P.land(id, {
      name, ground, plans: ids, which: (bx, bz, seed) => ids[deal(bx, bz, seed)] || 'its own',
      make(b) { const y = new Yard(b); y.hand = hand[b.bx + ',' + b.bz]; if (before) before(y, b); (typeof y.hand === 'function' ? y.hand : plans[ids[deal(b.bx, b.bz, b.seed)]])(y, b); if (after) after(y, b); y.finish(...graves); }
    });
  }

  /* ================================================================ the Ash Orchard */
  // Rows of olives 13 m apart run north, to the sun: whoever looks up an aisle has it at the end, among the branches. The rows
  // sway together over some hundred metres (not in the core, where the streets are straight, and the east street is an aisle).
  // Field walls run along with them and across, and part them into fields of some 70 m, each with a fate of its own.
  const ROW = 13, TREE = 12, PIECE = 6;
  const calm = (x, z) => ease((Math.hypot(x, z - 100) - 620) / 300);
  const Orchard = {
    // where row i is at z (i + .5: the middle of the aisle after it); where the wall across number m is at x
    row(i, x, z, s) { return 12.5 + i * ROW + calm(x, z) * ((noise(z / 270, 3.3, 701, s) - .5) * 64 + (noise(z / 95, 5.1, 702, s) - .5) * 14); },
    across(m, x, z, s) { return m * 74 + 34 + (hash(m, 1, 703, s) - .5) * 18 + calm(x, z) * ((noise(x / 210, m * 3.7, 704, s) - .5) * 30); },
    aisle(k, s) { return k * 6 + Math.floor(hash(k, 2, 705, s) * 3); },            // the aisle that wall k runs in
    field(i, x, z, s) { let k = Math.floor(i / 6); while (this.aisle(k, s) >= i) k--; while (this.aisle(k + 1, s) < i) k++; let m = Math.floor((z - 34) / 74); while (this.across(m, x, z, s) > z) m--; while (this.across(m + 1, x, z, s) <= z) m++; return [k, m]; }
  };
  // What became of a field: which trees it has, how many of them still stand, what hangs in them, what lies under them.
  const FATES = {
    old:   { trees: ['olive_a', 'olive_e', 'olive_b', 'olive_a'], full: .95, hung: .2, ash: .55 },
    wind:  { trees: ['olive_c', 'olive_c', 'olive_c', 'olive_a'], full: .92, hung: .12, ash: .4 },
    burnt: { trees: ['olive_d', 'olive_f', 'olive_stump', 'olive_d', 'olive_f'], full: .82, hung: .04, ash: 1 },
    hung:  { trees: ['olive_a', 'olive_e', 'olive_c'], full: .97, hung: .85, ash: .5 },
    felled: { trees: ['olive_fallen', 'olive_stump', 'olive_stump', 'olive_a'], full: .8, hung: .1, ash: .5 },
    young: { trees: ['olive_young'], full: .85, hung: 0, ash: .3, close: true },
    wood:  { trees: ['olive_b', 'olive_e', 'olive_c', 'olive_e', 'olive_b'], full: 1, hung: .46, ash: .7 }          // the core's: fewer shapes and fewer small things than elsewhere, for the chapel, the houses and the market are in the same picture
  };
  const DEAL = ['old', 'old', 'wind', 'hung', 'old', 'burnt', 'wind', 'felled', 'young', 'old'];

  // Hangs something from a tree's hook.
  function hang(y, part, tree, k, x, z, yaw, s) {
    const h = PARTS.get(tree).hooks[k], c = Math.cos(yaw), n = Math.sin(yaw), hx = x + (h[0] * c + h[2] * n) * s, hz = z + (h[2] * c - h[0] * n) * s;
    if (hx < 0 || hz < 0 || hx >= SIDE || hz >= SIDE) return;
    if (part === 'lantern_a') { y.lamp(part, hx, hz, yaw, h[1] * s - .02); return; }
    y.place(part, hx, hz, y.b.rnd() * TAU, y.b.rand(.9, 1.12), h[1] * s - .02);
  }
  // (olive_b's first bough ends in one twig upright and one across: with a thin string under them, that is a cross. A shroud there.)
  function tree(y, part, x, z, yaw, s, hung) {
    const b = y.b, p = PARTS.get(part); if (!y.room(x, z, p.reach * s + .3, .5)) return false;
    if (!y.place(part, x, z, yaw, s, -.13 * s)) return false;
    if (p.hooks) for (let k = 0; k < p.hooks.length; k++) if (b.rnd() < hung) { const high = p.hooks[k][1] * s > 3, tip = part === 'olive_b' && !k; hang(y, tip || high && b.rnd() < .42 ? 'hang_shroud' : b.rnd() < .16 && !y.wood ? 'hang_hand' : 'hang_bells', part, k, x, z, yaw, s); }
    return true;
  }
  // A run of field wall. at(t): where the wall is, t metres along the world's axis; keep(i): is piece i standing. Ends that stand
  // free are closed with a tall stone.
  function fieldWall(y, alongX, first, last, at, stands) {
    const b = y.b, base = alongX ? b.x0 : b.z0, other = alongX ? b.z0 : b.x0;
    const spot = (t, d = 0) => { const q = at(t) - other + d; return alongX ? [t - base, q] : [q, t - base]; };
    const open = i => { if (!stands(i)) return true; for (const f of [.1, .5, .9]) { const [x, z] = spot((i + f) * PIECE); if (!b.free(x, z, .9, .7) || x >= 0 && z >= 0 && x < SIDE && z < SIDE && !y.open(x, z, .4)) return true; } return false; };
    for (let i = first; i <= last; i++) {
      const t0 = i * PIECE, t1 = t0 + PIECE, [x, z] = spot(t0 + PIECE / 2); if (x < 0 || z < 0 || x >= SIDE || z >= SIDE || open(i)) continue;
      const p = spot(t0), q = spot(t1), yaw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]), roll = b.rnd();
      run.push([roll < .09 && !y.wood ? 'orchard_wall_gap' : 'orchard_wall', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, yaw + (b.rnd() < .5 ? PI : 0), 1, -b.rnd() * .1]);
      // the ditch on its lee side, and what the wind left in it
      const lx = Math.sin(yaw), lz = Math.cos(yaw), side = alongX ? 1 : i & 8 ? 1 : -1; b.strip('ash', p[0] + lx * 1.5 * side, p[1] + lz * 1.5 * side, q[0] + lx * 1.5 * side, q[1] + lz * 1.5 * side, 1.5, .95, .6);
      if (b.rnd() < .3) ditch.push([x + lx * 1.35 * side, z + lz * 1.35 * side, yaw]);
      for (const [f, e] of [[1, q], [-1, p]]) if (open(i + f)) run.push(['orchard_wall_end', e[0] + Math.cos(yaw) * f * .95, e[1] - Math.sin(yaw) * f * .95, f > 0 ? yaw : yaw + PI, 1, 0]);
    }
    for (const w of run) y.place(...w); run.length = 0;
  }
  const run = [], ditch = [];

  function orchardWalls(y, b) {
    const s = b.seed, cx = b.x0 + HALF, cz = b.z0 + HALF, i0 = Math.floor((b.x0 - 12.5 - 45) / ROW), i1 = Math.ceil((b.x0 + SIDE - 12.5 + 45) / ROW); ditch.length = 0;
    // one way through every wall at least each 72 m, wide enough for a car; and whole stretches that were never built
    const gate = (k, i, salt) => { const u = Math.floor(i / 12), o = i - u * 12, g = 2 + Math.floor(hash(k, u, salt, s) * 8); return o === g || o === g + 1; };
    // the streets' own walls first, on either hand of whatever road runs across the rows
    for (const r of b.roads) if (r.axis === 'x') for (const side of [-1, 1]) {
      const id = r.at * 3 + side; if (Math.abs(r.at - cz) > SIDE) continue;
      const nave = r.id === 'market' ? i => i === 28 || i === 29 || i === 25 || i === 26 && side > 0 || i === 54 || i === 55 : () => false;     // (what the core has to show opens on the street)
      fieldWall(y, true, Math.floor(b.x0 / PIECE), Math.ceil((b.x0 + SIDE) / PIECE), t => r.c(t) + side * (r.half + 2.1), i => !gate(id, i, 712) && !nave(i) && hash(id, Math.floor(i / 7), 713, s) < .85);
    }
    for (let k = Math.floor(i0 / 6) - 1; k * 6 <= i1; k++) {
      const a = Orchard.aisle(k, s) + .5, x = Orchard.row(a, cx, cz, s); if (x < b.x0 - 40 || x > b.x0 + SIDE + 40) continue;
      fieldWall(y, false, Math.floor(b.z0 / PIECE), Math.ceil((b.z0 + SIDE) / PIECE), t => Orchard.row(a, cx, t, s), i => !gate(k, i, 706) && hash(k, Math.floor(i / 6), 707, s) < (y.wood ? .5 : .66));
    }
    for (let m = Math.floor((b.z0 - 60) / 74) - 1; m * 74 < b.z0 + SIDE + 60; m++)
      fieldWall(y, true, Math.floor(b.x0 / PIECE), Math.ceil((b.x0 + SIDE) / PIECE), t => Orchard.across(m, t, cz, s), i => !gate(m, i, 708) && hash(m, Math.floor(i / 5), 709, s) < (y.wood ? .36 : .5));
  }
  function orchardTrees(y, b) {
    const s = b.seed, cx = b.x0 + HALF, cz = b.z0 + HALF, i0 = Math.floor((b.x0 - 12.5 - 45) / ROW), i1 = Math.ceil((b.x0 + SIDE - 12.5 + 45) / ROW);
    // a tree of size at each row's end, on either hand of a street that runs across: their boughs reach over the walls
    for (const r of b.roads) if (r.axis === 'x' && Math.abs(r.at - cz) < SIDE) for (let i = i0; i <= i1; i++) for (const side of [-1, 1]) {
      const wx = Orchard.row(i, cx, r.at, s), z = r.c(wx) + side * (r.half + 6.6) - b.z0, x = wx - b.x0, q = n => hash(i, side, n, r.at + s); if (x < 0 || z < 0 || x >= SIDE || z >= SIDE || q(730) > .93) continue;
      tree(y, q(731) < .55 ? 'olive_e' : y.wood ? 'olive_b' : 'olive_a', x, z, q(731) < .55 || !y.wood ? q(732) * TAU : (q(732) - .5) * .8, 1.3 + q(733) * .3, .6);
    }
    for (let i = i0; i <= i1; i++) {
      // ash has drifted along the foot of each row; the aisle between is pale and trodden
      for (let t = 0; t < SIDE; t += 16) {
        const x0 = Orchard.row(i, cx, b.z0 + t, s) - b.x0, x1 = Orchard.row(i, cx, b.z0 + t + 16, s) - b.x0; if (x0 < -4 || x0 > SIDE + 4) continue;
        const [k, m] = Orchard.field(i, b.x0 + x0, b.z0 + t + 8, s), f = FATES[fate(y, k, m, s)]; b.strip('ash', x0, t, x1, t + 16, 2.7 + hash(i, t, 716, s) * 1.6, f.ash * (.6 + .4 * hash(i, b.bz * 8 + t / 16, 717, s)), .85);
        const a0 = Orchard.row(i + .5, cx, b.z0 + t, s) - b.x0, a1 = Orchard.row(i + .5, cx, b.z0 + t + 16, s) - b.x0; b.strip('salt', a0, t, a1, t + 16, 3.2, .62, .9);
      }
      for (let j = Math.floor(b.z0 / TREE) - 1; j * TREE < b.z0 + SIDE + 4; j++) for (let half = 0; half < 2; half++) {
        const r = n => hash(i * 2 + half, j, n, s), wz = (j + half * .5 + (i & 1) * .25) * TREE + (r(720) - .5) * 2.4, z = wz - b.z0; if (z < 0 || z >= SIDE) continue;
        const x = Orchard.row(i, cx, wz, s) + (r(721) - .5) * 1.5 - b.x0; if (x < 0 || x >= SIDE) continue;
        const [k, m] = Orchard.field(i, b.x0 + x, wz, s), name = fate(y, k, m, s), f = FATES[name]; if (half && !f.close || r(722) > f.full) continue;
        // (every field has a taste of its own: two or three shapes, not all)
        let part = f.trees[Math.floor((r(723) * .62 + hash(k, m, 724, s) * .38) * f.trees.length) % f.trees.length];
        const lee = hash(k, m, 725, s) < .5 ? 0 : PI, south = r(726) - .5;
        const yaw = part === 'olive_c' ? lee + south * .5 : part === 'olive_fallen' ? -PI / 2 + south * .7 : part === 'olive_d' || part === 'olive_f' ? south * 1.1 : part === 'olive_b' ? south * .35 + (r(727) < .5 ? PI : 0) : r(727) * TAU;
        const size = part === 'olive_young' ? .85 + r(728) * .3 : (y.wood ? 1.18 : 1) + r(728) * .36;
        if (!tree(y, part, x, z, yaw, size, f.hung) && part !== 'olive_a' && part !== 'olive_young') tree(y, y.wood ? 'olive_e' : 'olive_a', x, z, r(727) * TAU, size * .94, f.hung);
      }
    }
  }
  const fate = (y, k, m, s) => y.wood ? 'wood' : DEAL[Math.floor(hash(k, m, 710, s) * DEAL.length)];
  // What lies in the ditches and under the trees.
  function orchardFloor(y, b) {
    const f = y.flat;
    for (const [x, z, yaw] of ditch) { const r = b.rnd(); if (r < .5 || y.wood) f.put('ash_heap', x, z, yaw + spread(b, .5), b.rand(.8, 1.35), -.06, 0, 0, .5); else f.put(r < .8 ? 'thorn_bush' : 'dead_reeds', x, z, b.rnd() * TAU, b.rand(.8, 1.3), 0, 0, 0, .4); }
    for (let i = 0; i < 26; i++) f.put(b.pick(['olive_roots', 'ash_heap', 'olive_roots', y.wood ? 'ash_heap' : 'thorn_bush']), b.rand(2, 126), b.rand(2, 126), b.rnd() * TAU, b.rand(.75, 1.3), -.05);
  }
  // The middle of a plan: in an aisle, near the block's own middle and away from roads.
  function clearing(y, r, far = 26) {
    const b = y.b, s = b.seed; let best = -1e9, x = HALF, z = HALF;
    if (y.spot) [x, z] = y.spot; else for (let i = 0; i < 8; i++) {
      const pz = HALF + b.rand(-far, far), i0 = Math.round((b.x0 + HALF + b.rand(-far, far) - 12.5) / ROW), px = Orchard.row(i0 + .5, b.x0 + HALF, b.z0 + pz, s) - b.x0; if (px < r || px > SIDE - r) continue;
      const g = Math.min(30, b.roadGap(px, pz)) + (b.free(px, pz, r, 0) ? 40 : 0) - Math.hypot(px - HALF, pz - HALF) * .1; if (g > best) { best = g; x = px; z = pz; }
    }
    const f = new Frame(y, x, z, spread(b, .22), b.chance(.5) ? 1 : -1); return f;
  }
  const kneelers = (f, list) => { let awake = f.b.chance(.5); for (const [u, v, to] of list) { const yaw = (to ?? facing(u, v)) + spread(f.b, .3); f.set(awake && v > 0 ? (awake = false, 'one_awake') : f.b.pick(f.y.wood ? KNEEL.slice(0, 3) : KNEEL), u, v, yaw, f.b.rand(.94, 1.06)); } };

  const orchardPlans = {
    // An oil press in its yard, the keeper's hut behind it, a lamp still burning on the stone seat inside.
    press(y, b) {
      const f = clearing(y, 14); f.keep(0, 3, 9); f.paint('mud', 0, 2, 11, .7, .6); f.paint('ash', 3, 3, 4, .6, .6);
      f.add('orchard_shed', -5, -5, .5); f.lamp('clay_lamps', -5 + Math.cos(.5) * -.95 + Math.sin(.5) * -.8, -5 + Math.cos(.5) * -.8 + Math.sin(.5) * .95, 0, .7, { power: 1.5, reach: 1.5 }); f.prize(-4.7, -4.6, .75);
      f.add('olive_press', 3.4, 1.6, -.4, 1.1); f.add('olive_baskets', 6, 3.6, 1.2); f.add('olive_baskets', .6, 4.6, 3.6, .95); f.add('amphora_rack', -1, -6.6, .1); if (!y.wood) { f.add('amphora', .9, -6.2); f.add('amphora_broken', 5.4, -1.6, 1); f.add('orchard_ladder', 9.2, -4.9, 0); }
      f.add('dead_seated', 6.4, .4, -1.2); f.add('market_cart', -8.6, 5.4, .8); tree(y, 'olive_e', f.X(9.5, -7), f.Z(9.5, -7), .6, 1.2, .8); f.dead(-3, 7); f.dead(5, 8);
    },
    // Clay hives in two rows with their doors to the sun, and the keeper, who still listens at one.
    bees(y, b) {
      const f = clearing(y, 12); f.keep(0, 0, 9); f.paint('mud', 0, 0, 10, .5, .7);
      for (let i = 0; i < 4; i++) { f.add('beehives_clay', -5.4 + i * 3.6, -4.6 + spread(b, .2), PI + spread(b, .06)); if (i !== 1) f.add('beehives_clay', -5.4 + i * 3.6, 1.2 + spread(b, .2), PI + spread(b, .06)); }
      f.add('dead_seated', -1.8, -2.4, .1); f.add('bedding_rolls', 7.4, 5, .5); f.put('thorn_bush', -8, 4, 1); f.prize(-1.8, 1.3, .6); f.add('salt_cairns', 7.6, -2, .4); f.dead(2, 6); f.dead(-6, 7);
    },
    // The great fig, hung with the clothes of everybody who came to it.
    fig(y, b) {
      const f = clearing(y, 15), s = y.hand ? 1.12 : 1; f.a = 0; f.c = 1; f.n = 0; f.m = 1; f.paint('ash', 0, 0, 13, .75, .7); f.paint('salt', 0, 9, 7, .8, .7);
      const yaw = y.hand ? .4 : b.rnd() * TAU; if (!f.add('fig_giant', 0, 0, yaw, s, -.05)) return orchardPlans.quiet(y, b);
      f.keep(0, 0, 10); f.keep(0, 11, 7); f.keep(0, 21, 6); const n = PARTS.get('fig_giant').hooks.length;
      for (let k = 0; k < n; k++) hang(y, k % 3 === 2 ? 'hang_bells' : 'hang_shroud', 'fig_giant', k, f.x, f.z, yaw, s);
      f.lamp('votives_b', .3, 3.1, 0, 0, { power: 1.4, reach: 1.5 }); f.lamp('votives_b', -2.7, 2.2, .6); f.lamp('salt_candles', 2.5, 2.4, .4, 0, { power: 1.2, reach: 1.3 }); f.prize(1.2, 3.6, .8);
      kneelers(f, [[-1.6, 9.6], [.6, 9.2], [2.8, 9.8], [-3.8, 10.2], [-.4, 11.8], [2, 12], [5.2, 10.6]]); f.add('sandal_pile', 7.6, 9.4, 1); f.dead(-9, 9); f.dead(10, 6); f.dead(0, -11);
    },
    // One tree that never went out. They came for the last warm thing in the world, and knelt with their backs to the sun.
    ember(y, b) {
      const f = clearing(y, 13); f.m = 1; f.paint('ash', 0, 0, 12, 1, .75); f.keep(0, 0, 9); const s = 1.45;
      f.add('olive_charred', 0, 0, .1, s, -.05); f.y.lamps++; b.lamp(f.X(.3, 1.4), .8, f.Z(.3, 1.4), EMBER, 1.6, { reach: 14, power: 2, id: 'ember' + b.bx + '_' + b.bz, live: true }); b.lamp(f.X(0, .5), 3.2, f.Z(0, .5), EMBER, .6, { reach: 9, power: .8, id: 'ember' + b.bx + '_' + b.bz, live: true });
      const ring = []; for (let i = 0; i < 11; i++) { const a = -1.5 + i * .3 + spread(b, .07), r = 5.6 + (i % 3) * 1.5 + spread(b, .4); ring.push([Math.sin(a) * r, Math.cos(a) * r]); } kneelers(f, ring);
      for (let i = 0; i < 6; i++) f.put('ash_heap', spread(b, 9), -3 - b.rnd() * 6, b.rnd() * TAU, b.rand(.8, 1.4), -.05); f.put('skeleton_lying', 3.4, 3.2, 2.2); f.prize(-2.6, 2, .7); f.dead(-9, 4); f.dead(8, -5); f.dead(1, -9);
    },
    // Pilgrims who went no farther.
    camp(y, b) {
      const f = clearing(y, 13); f.keep(0, 0, 9); f.paint('mud', 0, 0, 8, .6, .7); f.paint('ash', 0, 0, 2, 1, .6);
      f.add('tent_pilgrim', -6, -4, .9); f.add('tent_pilgrim', 5.6, -5, -.7, .96); f.add(b.chance(.5) ? 'tent_collapsed' : 'canopy_poles', 6.6, 4.6, -1.9); f.add('bedding_rolls', -5.4, 3.6, 1.8); f.add('survivor_camp', 0, .6, .3); f.prize(.1, .7, .7);
      f.lamp('lantern_a', -5.6, -3.9, 0, 1.95, { power: 1.2, reach: 1.2 }); f.add('dead_embrace', -2, 3.8, 2.6); f.add('banner_pole', 1.4, -8.6, .3); f.add('cloth_bundles', 3, 2.2); f.dead(0, 9); f.dead(-9, 2); f.dead(9, 0);
    },
    // Trees that make gates, one behind the other down an aisle: a nave with the sun over its altar.
    nave(y, b) {
      const s = b.seed, cx = b.x0 + HALF, aisle = y.hand ? 12.5 : Math.round((b.x0 + HALF + b.rand(-14, 14) - 12.5) / ROW) + .5, X = t => Orchard.row(aisle, cx, b.z0 + t, s) - b.x0; let first = true;
      for (let t = 5, i = 0; t < SIDE - 2; t += 11, i++) {
        const x = X(t), f = new Frame(y, x, t); b.strip('salt', x, t - 6, X(t + 6), t + 6, 3, .9, .5);
        if (tree(y, 'olive_b', x, t, (i & 1) * PI, 1.24 + spread(b, .05), .9)) { if (first && t > 10 || i === 6) { first = false; f.lamp('votives_a', 2.6, 1.4, 0, 0, { power: 1.3 }); } }
        f.keep(0, 0, 3.4); f.keep(0, 5.5, 2.4); if (i % 3 === 1) f.add('prayer_mat', 0, 5.4, spread(b, .1)); if (i === 5) f.prize(-2.4, 5, .7);
      }
      y.dead.push(X(40) + 6.5, 45, X(84) - 6.5, 90);
    },
    // Where the wave came over the walls: everything lies the way the water went.
    felled(y, b) {
      const f = clearing(y, 16, 20); f.paint('salt', 0, 0, 20, .7, .7);
      for (let i = 0; i < 9; i++) { const u = (i % 3 - 1) * 12 + spread(b, 3), v = (Math.floor(i / 3) - 1) * 12 + spread(b, 3); const x = f.X(u, v), z = f.Z(u, v); if (!tree(y, i % 4 === 1 ? 'olive_stump' : 'olive_fallen', x, z, i % 4 === 1 ? b.rnd() * TAU : -PI / 2 + spread(b, .4), b.rand(1, 1.3), 0)) continue; f.keep(u, v, 5); }
      f.put('ribcage', 5, 5.6, 1); f.put('fish_mummy', -5.6, 6, .3); f.put('skeleton_lying', 1, 2, 2); f.prize(-6, 3.4, .5); f.dead(0, 6); f.dead(6, -6);
    },
    // A pergola up an aisle, and at the end of it a small shrine nobody has shut.
    pergola(y, b) {
      const f = clearing(y, 10, 18); f.a = 0; f.c = 1; f.n = 0; f.lane(0, -20, 0, 20, 3.2); f.strip('salt', 0, -20, 0, 20, 2, .9, .5); f.strip('mud', 0, -19, 0, 19, 3.4, .5, .5);
      for (let i = 0; i < 12; i++) if (i !== 7) f.add('vine_trellis', spread(b, .12), -16 + i * 3.1, (i & 1) * PI + spread(b, .05), b.rand(.97, 1.05));
      f.add('altar_folding', 0, -19.4, 0, 1.3); f.lamp('votives_b', 0, -18.7, 0, 0, { power: 1.4, reach: 1.4 }); f.add('stele_sun', 0, -21.4, 0); f.prize(.9, -18.4, .7); f.add('prayer_mat', 0, -15); kneelers(f, [[-.9, -13.4, PI], [.8, -10.2, PI]]); f.dead(6.5, 0); f.dead(-6.5, 8);
    },
    // Nothing but the rows, and one who sat down against a wall.
    quiet(y, b) { const f = clearing(y, 5); f.put('skeleton_lying', 0, 0, b.rnd() * TAU); f.put('satchel', 1.4, .6); f.put('sun_string', -1, 1.2); f.prize(1.2, -1, .35); f.dead(0, 5); }
  };
  country('orchard', 740, {
    name: 'The Ash Orchard', ground: { mud: .32, ash: .3, salt: .3, sand: .3 }, graves: [8, 15],
    hand: { '1,0': 'nave', '1,1': 'press', '2,0': 'fig', '2,1': 'ember' }, plans: orchardPlans,
    before(y, b) {
      y.wood = !!y.hand; if (y.hand) y.spot = { '1,1': [155 - 128, 214 - 128], '2,0': [305 - 256, 62], '2,1': [331 - 256, 143 - 128] }[b.bx + ',' + b.bz];
      if (b.bx === 1 && b.bz === 1) orchardNave(y, b);
    },
    after(y, b) { orchardWalls(y, b); orchardTrees(y, b); orchardFloor(y, b); }
  });
  // The core's nave comes out on the market street, west of the chapel.
  function orchardNave(y, b) {
    for (let t = 4; t < 30; t += 11) { const x = 175 - b.x0; tree(y, 'olive_b', x, t, t > 10 ? PI : 0, 1.26, .9); y.disc(x, t, 3.4); y.disc(x, t + 5.5, 2.6); }
    b.strip('salt', 175 - b.x0, 0, 175 - b.x0, 36, 3, .9, .5);
  }

  /* ================================================================ the Tombs of the Sun Kings */
  // Every column of blocks has its avenue, 10 m wide, straight to the north and the sun; every row a lane across. Between them
  // four quarters: ranks of stepped tombs, streets of houses for the dead, courts, shafts. Their fronts look south, to whoever comes.
  const Tombs = {
    avenue: (bx, s) => Math.abs(bx) < 4 ? HALF : HALF + (hash(bx, 3, 801, s) - .5) * 24, lane: (bz, s) => bz < -1 ? HALF : HALF + (hash(bz, 5, 802, s) - .5) * 24, HALF: 5
  };
  const quarters = {
    // Meroe: steep tombs shoulder to shoulder, some of them to the waist in what the sea left.
    ranks(f, hu, hv, { tall = .6, full = .9, great = .8, at } = {}) {
      const b = f.b; let row = 0; f.strip('sand', -hu, 0, hu, 0, hv, .8, .3);
      // the greatest of them first: the others were built as near to him as they could be
      if (b.rnd() < great) { const [gu, gv] = at || [b.rand(-hu + 11, hu - 11), b.rand(-hv + 12, hv * .2)], s = b.rand(1.7, 2.05); if (f.put('stepped_tomb_b', gu, gv, spread(b, .03), s, -.2, 0, 0, 5.2 * s)) { f.paint('salt', gu, gv + 6 * s, 9, .9, .7); f.set('offering_table', gu, gv + 7 * s, 0, 1.2); if (f.y.lamps < 3) f.lamp('votives_b', gu - 2.2, gv + 6.7 * s, .3, 0, { power: 1.5, reach: 1.6 }); for (const q of [-1, 1]) f.set('obelisk_sun', gu + q * 5.4, gv + 7.4 * s, 0, .8); f.dead(gu + 3, gv + 9 * s); f.prize(gu + 1.6, gv + 6.6 * s, .35); } }
      for (let v = -hv + 7; v < hv - 4; v += 14.6, row++) for (let u = -hu + 5.4 + (row & 1) * 6.4; u < hu - 4; u += 12.9) {
        if (b.rnd() > full) { if (b.chance(.6)) { f.put('burial_shaft', u, v + 1, spread(b, .1)); f.dead(u + 3.4, v + 2); } continue; }
        const high = b.rnd() < tall, s = high ? b.rand(.82, 1.32) : b.rand(.86, 1.12), sunk = b.rnd() < .28 ? b.rand(.8, 3.4) : b.rnd() * .25, x = u + spread(b, 1.1), z = v + spread(b, 1.3);
        if (!f.put(high ? 'stepped_tomb_b' : 'stepped_tomb_a', x, z, spread(b, .05), s, -sunk, spread(b, .012), spread(b, .02), high ? 5.1 * s : 5.6 * s)) continue;
        f.dead(x + 2, z + 7.4 * s); f.paint('salt', x, z + 6 * s, 4, .75, .8);
        if (sunk > .8) f.put('arena_salt', x + (b.chance(.5) ? -1 : 1) * 4.6 * s, z + 4.5, spread(b, .5), b.rand(.6, .85), -.15, 0, 0, 1.5);
        else if (b.rnd() < .22) f.put('offering_table', x, z + 6.9 * s, 0);
      }
    },
    // Streets of houses that face each other. Some are open: one walks in and round the coffin.
    houses(f, hu, hv) {
      const b = f.b, two = hv > 25, lanes = two ? [-hv / 2 - .4, hv / 2 + .4] : [0];
      for (const l of lanes) {
        f.strip('paved', -hu, l, hu, l, 3.4, .75, .4); f.strip('mud', -hu, l, hu, l, 5, .5, .6);
        for (const side of [-1, 1]) for (let u = -hu + 4 + b.rnd() * 2; u < hu - 3; u += b.rand(7.4, 9)) {
          const g = f.at(u, l + side * 7.1, side > 0 ? PI : 0), s = b.rand(.96, 1.06); if (b.rnd() < .1 || !g.put('tomb_house', 0, 0, spread(b, .03), s, 0, 0, 0, 4.3)) { if (b.chance(.5)) g.put('sarcophagus_sun', 0, 1, spread(b, .2)); continue; }
          g.keep(0, 5, 1.9); g.keep(0, .6, 2.6); const shut = (b.rnd() < .5 || f.y.lamps > 5) && g.add('tomb_door', 0, 3.05 * s, 0, 1); if (!shut) {                        // open: a lamp burns, and what was left with them is still there
            g.lamp('clay_lamps', .62, -.6, .3, 1.06, { power: 1.7, reach: 1.6 }); g.prize(-1.5, 1.2, .5); if (b.chance(.4)) g.add('canopic_jars', -1.55, -1.2, PI / 2, .8); g.dead(0, 5.2);
          } else { const k = b.rnd(); if (k < .14) g.add('dead_heap', .1, 4.4, 0); else if (k < .3) g.add('offering_table', 0, 4.6, 0); else if (k < .5) g.add('canopic_jars', 1.9, 4, .1); }
          if (b.chance(.25)) g.set(b.pick(['dead_seated', 'dead_sentry']), b.chance(.5) ? 2.3 : -2.3, 4.5, spread(b, .3));
        }
      }
    },
    // Where the poor went: open mouths in a paved court, a wall of skulls to the north of them.
    shafts(f, hu, hv) {
      const b = f.b; f.strip('paved', -hu + 5, 0, hu - 5, 0, hv * .85, .6, .25);
      for (let u = -hu + 4; u < hu - 2; u += 4.3) if (b.rnd() < .84) f.put('skull_niche_wall', u, -hv + 2, spread(b, .02), 1, 0, 0, 0, 1.4);
      for (let v = -hv + 9, r = 0; v < hv - 3; v += 9.4, r++) for (let u = -hu + 5 + (r & 1) * 4; u < hu - 3; u += 8.6) {
        const k = b.rnd(), x = u + spread(b, .8), z = v + spread(b, .8); if (k < .62) { f.put('burial_shaft', x, z, b.pick([0, PI / 2, PI, -PI / 2]) + spread(b, .08), b.rand(.9, 1.1)); f.dead(x + 3.1, z + 1); f.dead(x - 3, z - 1.6); if (b.rnd() < .16) f.set('dead_crawl', x + spread(b, .5), z + 3, spread(b, .5)); } else if (k < .8) f.put('stele_row', x, z, spread(b, .1), 1, 0, 0, 0, 2.2);
      }
      f.prize(-hu + 9, -hv + 5, .5);
    },
    // Lids in ranks, heads to the sun, and one king who was left sitting over them.
    lids(f, hu, hv) {
      const b = f.b, ok = b.chance(.45); f.strip('salt', -hu + 6, 0, hu - 6, 0, hv * .8, .8, .4);
      f.put(ok ? 'king_seated' : 'king_headless', 0, -hv + 4.4, 0, 1.35, -.05); if (f.y.lamps < 5) f.lamp('votives_a', 0, -hv + 8, 0, 0, { power: 1.4, reach: 1.4 }); f.put('offering_table', 0, -hv + 9, 0); f.prize(1.8, -hv + 8.2, .5);
      for (let v = -hv + 14; v < hv - 3; v += 6.6) for (let u = -hu + 3.5; u < hu - 2; u += 5.2) {
        if (Math.abs(u) < 3 || b.rnd() < .12) continue; const x = u + spread(b, .35), z = v + spread(b, .4);
        f.put('sarcophagus_sun', x, z, spread(b, .07), b.rand(.95, 1.1), -b.rnd() * .2, 0, spread(b, .05), 2); if (b.rnd() < .3) f.dead(x, z + 3.1);
      }
    },
    // A court walled with niches, a gate in the south, a king at its end.
    court(f, hu, hv) {
      const b = f.b, n = hu > 23 && hv > 23 ? 6 : 5, h = n * 3; if (!f.room(0, 0, h - 4)) return quarters.lids(f, hu, hv); f.paint('paved', 0, 0, h * 1.1, .85, .2);
      const hole = 1 + Math.floor(b.rnd() * (n - 2)), side = b.pick([0, 1, 2]);
      for (let k = 0; k < n; k++) { const u = (k + .5) * 6 - h; if (side !== 0 || k !== hole) f.add('tomb_wall', u, -h, 0); if (side !== 1 || k !== hole) f.add('tomb_wall', -h, u, PI / 2); if (side !== 2 || k !== hole) f.add('tomb_wall', h, u, -PI / 2); }
      f.add('tomb_gate', 0, h, 0); for (const q of [-1, 1]) for (let u = 7.2; u < h + 1; u += 6) f.add('tomb_wall', q * Math.min(u, h - 3), h, PI);
      f.set('king_seated', 0, -h + 4, 0, 1.25); f.set('offering_table', 0, -h + 8.4, 0); f.lamp('votives_b', 0, -h + 7.3, 0, 0, { power: 1.6, reach: 1.7 }); f.prize(1.6, -h + 7.6, .7);
      for (const q of [-1, 1]) for (let v = -h + 7; v < h - 5; v += 5.4) { f.set('king_lying', q * (h - 5.4), v, -q * PI / 2 + spread(b, .04)); if (b.rnd() < .4) f.dead(q * (h - 9), v + 2); }
      for (const [u, v] of [[-1.7, -h + 11.4], [.4, -h + 12], [2.2, -h + 11.6]]) if (b.chance(.8)) f.set(b.pick(KNEEL), u, v, PI + spread(b, .3));
    },
    // Two temples nobody built: they were cut out of the rock, back to back, one for whoever comes and one for the sun.
    // `side`: where the avenue is; the rock begins `gap` metres from it.
    rock(f, hu, hv, { side = -1 } = {}) {
      const b = f.b, u0 = side * hu, at = d => u0 - side * d, y0 = -b.rnd() * .5;
      f.strip('paved', at(4), 6, at(34), 6, 7, .7, .3); f.strip('salt', at(2), 0, at(40), 0, 7, .9, .6);
      const p = [['tomb_front', at(7), 1.95, 0], ['cliff_big', at(26), 3.65, 0], ['cliff_big', at(12), -3.65, PI], ['tomb_front', at(31), -1.95, PI]].filter(q => f.add(q[0], q[1], q[2], q[3], 1, y0 - b.rnd() * .4));
      if (!p.length) return quarters.lids(f, hu, hv);
      f.add('cliff_end', at(43.4), 2, side < 0 ? 0 : PI, 1, -.1); f.add('cliff_step', at(39.6), 0, side < 0 ? PI / 2 : -PI / 2);
      for (const q of [-1, 1]) f.set('king_seated', at(7 + q * 5), 8.4, 0, 1.15); f.set('offering_table', at(7), 6.8, 0); f.lamp('votives_b', at(7), 5.4, 0, 0, { power: 1.7, reach: 1.8 }); f.prize(at(9), 6.2, .7);
      for (let i = 0; i < 9; i++) f.set(b.pick(KNEEL), at(3.4 + (i % 5) * 1.8 + spread(b, .4)), 12 + Math.floor(i / 5) * 2.4 + spread(b, .4), PI + spread(b, .25));
      for (let d = 18; d < 38; d += 6.2) f.set('sarcophagus_sun', at(d), 11, spread(b, .06)); f.dead(at(22), 15); f.dead(at(30), 14); f.dead(at(14), -10); f.dead(at(26), -9);
    },
    // Almost nothing: the sea laid it flat and went.
    bare(f, hu, hv) {
      const b = f.b; f.strip('sand', -hu, 0, hu, 0, hv, .9, .4); f.put(b.chance(.55) ? 'obelisk_fallen' : 'king_headless', spread(b, hu * .5), spread(b, hv * .5), b.rnd() * TAU, b.rand(1, 1.3), -.2);
      f.put('stepped_tomb_a', spread(b, hu * .8), -hv * .4, spread(b, .1), 1.1, -b.rand(2.4, 4), .03, .05); for (let i = 0; i < 4; i++) f.put('arena_salt', b.rand(-hu, hu), b.rand(-hv, hv), spread(b, .6), b.rand(.6, 1.1), -.1); f.dead(0, 0); f.dead(6, 8); f.dead(-8, 3);
    }
  };
  // What lines an avenue. fn gets a frame that looks at the road from its verge, and the number of the place (the same count
  // goes on through every block of the column).
  function lineAvenue(y, ax, cz, pitch, off, fn) {
    const b = y.b; for (let i = Math.floor(b.z0 / pitch); (i + .5) * pitch < b.z0 + SIDE; i++) { const t = (i + .5) * pitch - b.z0; if (t < 1.4 || t > SIDE - 1.4 || Math.abs(t - cz) < 7.4) continue; for (const side of [-1, 1]) fn(new Frame(y, ax + side * off, t, -side * PI / 2), i, side, t); }
  }
  const avenues = {
    kings(y, ax, cz) {
      const b = y.b; let lamps = 0; lineAvenue(y, ax, cz, 5.4, 7.7, (f, i, side) => {
        const k = b.rnd(); if (k < .07) return; if (i % 6 === 0) { f.set('obelisk_sun', 0, .4, 0, 1.08); return; }
        f.set(k < .2 ? 'king_lying_broken' : 'king_lying', 0, 0, spread(b, .05), 1.06, -b.rnd() * .12, 0, spread(b, .03)); if (k > .93 && lamps++ < 2) f.lamp(b.chance(.5) ? 'votives_a' : 'votives_b', 0, 2.75, 0, 0, { power: 1.4, reach: 1.4 }); else if (k > .86) f.add('salt_fruit', .2, 2.7, b.rnd() * 6);
      });
    },
    obelisks(y, ax, cz) { const b = y.b; lineAvenue(y, ax, cz, 15.4, 7.4, (f, i) => { f.set(b.rnd() < .1 ? 'obelisk_fallen' : 'obelisk_sun', 0, 0, 0, 1.28, -b.rnd() * .1, spread(b, .015), spread(b, .015)); f.set('sarcophagus_sun', 5.1, 0, 0); if (b.chance(.7)) f.set('sarcophagus_sun', -5.1, 0, 0); }); },
    niches(y, ax, cz) {
      const b = y.b; let lamps = 0; lineAvenue(y, ax, cz, 6, 4.75, (f, i, side, t) => {
        if (hash(i, side, 811, b.seed) < .17) { f.set('dead_sentry', 1.6, -1, spread(b, .5)); return; } f.add('tomb_wall', 0, 0, 0, 1, -b.rnd() * .08); if (b.rnd() < .12 && lamps++ < 3) f.lamp('votives_a', 0, 1.3, 0, 0, { power: 1.3, reach: 1.3 }); else if (b.rnd() < .12) f.set(b.pick(['dead_seated', 'offering_table']), spread(b, 1.5), 1.2, spread(b, .3));
      });
      for (const v of [cz - 8.4, cz + 8.4]) y.flat.add('tomb_gate', ax, v, 0);
    },
    colossi(y, ax, cz) { const f = new Frame(y, ax, cz - 15); for (const q of [-1, 1]) { f.set('king_seated', q * 11, 0, q * -.05, 2.35, -.2); f.paint('salt', q * 11, 3, 9, .9, .7); f.set('offering_table', q * 11, 6.6, 0); } f.lamp('votives_b', -11, 5.4, 0, 0, { power: 1.6, reach: 1.7 }); f.prize(-9.2, 5.8, .7); f.dead(4, 9); f.dead(-5, 12); },
    pass(y, ax, cz) { const f = new Frame(y, ax, cz); for (const q of [-1, 1]) { for (const v of [13, 32, 51]) f.set('obelisk_sun', q * 9.4, v, 0, 1.12); for (let v = 18.4; v < 48; v += 4.6) if (Math.abs(v - 32) > 3 && f.b.rnd() < .8) f.set('king_lying', q * 9.6, v, -q * PI / 2, 1, -.05); } }
  };
  // quads: what stands in the four quarters, from the north-west clockwise (turned by chance, unless they are `set`).
  const tombPlan = (avenue, quads, set = avenue === 'pass') => (y, b) => {
    const s = b.seed, ax = Tombs.avenue(b.bx, s), cz = Tombs.lane(b.bz, s), f = y.flat, h = Tombs.HALF; y.lamps = 0;
    // the ways are kept open first: they go on into the next block
    f.strip('paved', ax, 0, ax, SIDE, h + .6, .95, .22); f.strip('mud', ax, 0, ax, SIDE, h + 3.5, .55, .5); f.strip('paved', 0, cz, SIDE, cz, 3.6, .8, .3); f.lane(ax, 0, ax, SIDE, avenue === 'niches' ? 3.6 : h); f.lane(0, cz, SIDE, cz, 4.2);
    if (avenue !== 'colossi' && avenue !== 'niches' && avenue !== 'pass') for (const [q, w] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.set('obelisk_sun', ax + q * 8.6, cz + w * 8.6, 0, 1.3, 0, 0, 0);
    avenues[avenue](y, ax, cz);
    const verge = avenue === 'kings' ? 11.6 : avenue === 'colossi' ? 7 : avenue === 'pass' ? 6.4 : 9.6, turn = Math.floor(b.rnd() * 4);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([q, w], i) => {                 // (north-west, north-east, south-east, south-west)
      const name = set ? quads[i] : quads[(i + turn) % 4], inner = verge + (avenue === 'pass' && w > 0 ? 6 : 0), x0 = q < 0 ? 2.4 : ax + inner, x1 = q < 0 ? ax - inner : SIDE - 2.4, z0 = w < 0 ? 2.4 : cz + 5.2, z1 = w < 0 ? cz - 5.2 : SIDE - 2.4;
      const cv = name === 'rock' ? z0 + (z1 - z0) * .42 : (z0 + z1) / 2; quarters[name](new Frame(y, (x0 + x1) / 2, cv), (x1 - x0) / 2, (z1 - z0) / 2, name === 'rock' ? { side: -q } : undefined);
    });
    f.strew(['canopic_jars', 'rubble_m', 'skeleton_lying', 'rubble_s'], 9, HALF, HALF, 60); f.prize(ax + 6, cz + 12, .15);
  };
  country('tombs', 840, {
    name: 'The Tombs of the Sun Kings', ground: { mud: .2, salt: .36, sand: .6, paved: .1 }, graves: [16, 26],
    // the core: whoever goes up to the gate has the steep tombs on either hand
    hand: { '1,-3': tombPlan('kings', ['ranks', 'court', 'lids', 'ranks'], true), '2,-3': 'pass', '3,-3': 'obelisks', '-2,-3': tombPlan('niches', ['houses', 'ranks', 'ranks', 'lids'], true), '-3,-3': 'kings', '-4,-3': 'pass' },
    plans: {
      kings: tombPlan('kings', ['ranks', 'ranks', 'lids', 'court']), meroe: tombPlan('obelisks', ['ranks', 'ranks', 'ranks', 'bare']), niches: tombPlan('niches', ['court', 'houses', 'ranks', 'lids']),
      pass: tombPlan('pass', ['rock', 'rock', 'shafts', 'lids']), houses: tombPlan('kings', ['houses', 'houses', 'shafts', 'ranks']), colossi: tombPlan('colossi', ['bare', 'bare', 'ranks', 'shafts']), obelisks: tombPlan('obelisks', ['houses', 'court', 'ranks', 'shafts'])
    }
  });

  /* ================================================================ the Idol Quarry */
  // A pit to a block, and between two pits the rock that was left: cliffs of 16 m, back to back, with a bench at their foot and
  // here and there another on top (22 m), or a low ledge, or nothing. Spurs run out from the cliffs and part a pit into bays. Each
  // border knows by itself (cut) what it is and where the one way through it is, so both sides build the same mass. The pieces
  // stand on a net that divides a block evenly (five cliffs or ten ledges to a side), and close without a slit.
  const NET = SIDE / 120, BIG = 24 * NET, LEDGE = 12 * NET, DEEP = 3.7 * NET, SILL = 1.9 * NET, FACE = DEEP * 2, RIM = 5, SINK = 2.4;   // FACE: how thick one cliff is. RIM: metres left free along other people's land. SINK: how unequal the cliffs' heights are
  const here = (bx, bz) => P.landAt(bx * SIDE + HALF, bz * SIDE + HALF) === 'quarry';
  function cut(bx, bz, across, s) {                  // the border north (across) or west of block bx, bz
    const r = hash(bx * 2 + (across ? 1 : 0), bz, 901, s), whole = here(bx, bz) && (across ? here(bx, bz - 1) : here(bx - 1, bz));
    return { id: hash(bx * 2 + (across ? 1 : 0), bz, 903, s) * 1e6 | 0, kind: r < (whole ? .7 : .42) ? 'high' : r < .9 ? 'low' : 'open', way: 1 + Math.floor(hash(bx * 2 + (across ? 1 : 0), bz, 902, s) * 3), whole };
  }
  // A piece of rock: whole, or not at all where a road or a landmark is in its way.
  function rock(f, part, u, v, yaw = 0, s = NET, sink = .5, y = 0) {
    const p = PARTS.get(part), half = part === 'cliff_big' ? 12 * s : part === 'cliff_step' ? 6 * s : 3 * s, c = Math.cos(yaw), n = Math.sin(yaw);
    for (const q of [-.92, -.46, 0, .46, .92]) if (!f.b.free(f.X(u + q * half * c, v - q * half * n), f.Z(u + q * half * c, v - q * half * n), part === 'cliff_big' ? 4.4 : 2.6, 1)) return false;
    const x = f.X(u, v), z = f.Z(u, v); return x >= 0 && z >= 0 && x < SIDE && z < SIDE && f.y.place(p.name, x, z, f.a + yaw * f.m, s, y - f.b.rnd() * sink);
  }
  // The block's four sides, each as a frame along it (u from corner to corner, v into the pit).
  function sides(y) {
    const b = y.b, s = b.seed;
    const all = [
      { f: new Frame(y, 0, 0, 0), q: cut(b.bx, b.bz, true, s), flip: false }, { f: new Frame(y, SIDE, SIDE, PI), q: cut(b.bx, b.bz + 1, true, s), flip: true },
      { f: new Frame(y, 0, SIDE, PI / 2), q: cut(b.bx, b.bz, false, s), flip: true }, { f: new Frame(y, SIDE, 0, -PI / 2), q: cut(b.bx + 1, b.bz, false, s), flip: false }
    ];
    // (ends: how far a side is drawn in at its two corners, where the side round the corner stands in from the border)
    const rim = k => all[k].q.whole ? 0 : RIM, by = [[rim(2), rim(3)], [rim(3), rim(2)], [rim(1), rim(0)], [rim(0), rim(1)]];
    return all.map((w, k) => ({ ...w, ends: by[k], way: w.flip ? 4 - w.q.way : w.q.way }));
  }
  function pit(y, spurs) {
    const b = y.b, walls = y.walls = sides(y); y.faces = []; y.gates = [];
    for (const w of walls) { const { f, q, way, ends, flip } = w;
      const mid = (way + .5) * BIG, back = q.whole ? 0 : FACE + RIM, face = q.kind === 'open' ? 0 : back + (q.kind === 'high' ? FACE : SILL * 2);   // where nobody quarries on the far side, its half stands here too, and a rim of ground before it
      f.lane(mid, 0, mid, 20, 4.4); f.strip('track', mid, 0, mid, 24, 3.4, .8, .6); y.gates.push([f.X(mid, 16), f.Z(mid, 16)]); if (q.kind === 'open') continue;
      for (let i = 0; i < 5; i++) {
        if (i === way) continue; const tuck = i === 0 ? ends[0] : i === 4 ? -ends[1] : 0, u = (i + .5) * BIG + tuck, w = back + (tuck ? .35 : 0);
        if (q.kind === 'high') {
          const put = rock(f, 'cliff_big', u, w + DEEP, 0, NET, SINK); if (!q.whole) rock(f, 'cliff_big', u, w - DEEP, PI, NET, SINK);
          // the bench on top: both sides know of it
          for (const d of [-.5, .5]) if (put && hash(q.id, flip ? 9 - (i * 2 + (d > 0)) : i * 2 + (d > 0), 904, b.seed) < .46) { crest(f, u + d * LEDGE, w + SILL, 0); if (!q.whole) crest(f, u + d * LEDGE, w - SILL, PI); }
          if (put) { f.strip('salt', u - 11, face + 2, u + 11, face + 2, 4.4, .95, .6); if (i > 0 && i < 4) y.faces.push({ f, u, v: face, wall: walls.indexOf(w) }); } }
        else for (const d of [-.5, .5]) { rock(f, 'cliff_step', u + d * LEDGE, w + SILL); if (!q.whole) rock(f, 'cliff_step', u + d * LEDGE, w - SILL, PI); }
      }
      // what fell into the way when it was broken through
      rock(f, 'cliff_end', way * BIG + 4.6 * NET, back + 2, 0, NET, .2); if (!q.whole) rock(f, 'cliff_end', (way + 1) * BIG - 4.6 * NET, back - 2, PI, NET, .2);
      // a spur into the pit, never beside the way
      if (q.kind === 'high' && q.whole && way !== 2 && b.rnd() < spurs) mass(f.at((way === 1 ? 3 : 2) * BIG, face + BIG / 2 - 1, PI / 2), 1, 0);
    }
  }
  const crest = (f, u, v, yaw) => rock(f, 'cliff_step', u, v, yaw, NET, .5, 16 * NET - SINK - .9);
  // A mass left standing: n cliffs long, back to back, its middle here, lying along u; ledges at its foot (most of them).
  function mass(f, n, foot = .8) {
    const b = f.b, L = n * BIG / 2; let all = true;
    for (let i = 0; i < n; i++) for (const q of [0, 1]) all = rock(f, 'cliff_big', (i + .5) * BIG - L, q ? -DEEP : DEEP, q ? PI : 0, NET, SINK) && all;
    if (!all) return false;
    for (let i = 0; i < n * 2; i++) if (b.rnd() < .5) for (const q of [-1, 1]) crest(f, (i + .5) * LEDGE - L, q * SILL, q < 0 ? PI : 0);
    for (let i = 0; i < n * 2; i++) for (const q of [-1, 1]) if (b.rnd() < foot) rock(f, 'cliff_step', (i + .5) * LEDGE - L, q * (FACE + SILL), q < 0 ? PI : 0);
    for (const q of [-1, 1]) for (const d of foot ? [-.5, .5] : [0]) rock(f, 'cliff_step', q * (L + SILL), d * LEDGE, q * PI / 2);
    return true;
  }
  // An idol half born of the rock, with all that is about it: v is where the face of the rock is.
  function idol(f, u, v, met = true) {
    const b = f.b, y = f.y, s = b.rand(1.08, 1.22); if (!f.room(u - 3.4, v + 6, 2.4, .5, SOLID) || !f.lean('idol_half', u, v + 2.6, 0, s, -.1, 2.6, 5)) return false;
    f.lean('quarry_scaffold', u + 8.6, v + 1, 0, 1.1, 0, 1.2, 1.6); f.lean('chip_heap', u - 8, v + 1.6, b.rnd() * 6, 2.2, -.3, 1.4, 2.4); if (met) f.set('block_cut', u + 5, v + 8, .3, 1.1);
    if (y.lamps < 3) f.lamp('votives_b', u - .6, v + 7.2, 0, 0, { power: 1.6, reach: 1.7 }); f.prize(u + 1.8, v + 7.6, .6);
    for (const [d, e] of [[-1.6, 10], [1.2, 10.6], [-.3, 12.4]]) if (met && b.rnd() < .8) f.set(b.pick(KNEEL), u + d, v + e, PI + spread(b, .25)); f.dead(u + 3.4, v + 11); return true;
  }
  // Idols, ledges, ramps and scaffolds along the high faces of a pit. The idols stand side by side in one wall, by choice in
  // the one that has the sun before it.
  function carve(y, idols) {
    const b = y.b, luck = [0, 1, 2, 3].map(k => b.rnd() + (k === 1 ? -1 : k === 0 ? 1 : 0)); y.faces.sort((p, q) => luck[p.wall] - luck[q.wall]);
    for (const { f, u, v } of y.faces) {
      const k = b.rnd(); if (idols > 0 && idol(f, u, v)) { idols--; continue; }
      // a bench along the foot, as long as the cliff or half of it, with a ramp up to it; or a scaffold against the bare face
      const front = v + (k < .74 ? SILL * 2 : 0);
      if (k < .74) { for (const d of [-.5, .5]) if (d < 0 ? k < .5 || f.room(u + 2, v + 2, 1.5, .5, SOLID) : k < .5) rock(f, 'cliff_step', u + d * LEDGE, v + SILL); if (k < .2) f.lean('quarry_ramp', u - 5, front + 5, spread(b, .04), 1, 0, 3, 3); else if (k < .42) f.lean('quarry_scaffold', u - 5, front + 1, 0, 1, 0, 1.2, 1.6); }
      else f.lean('quarry_scaffold', u + spread(b, 5), front + 1, 0, 1.05, 0, 1.2, 1.6);
      // the waste they tipped over the edge, in slopes at the foot
      if (b.rnd() < .6) f.lean('chip_heap', u + b.rand(4, 9), v + (k < .5 && k > 0 ? SILL * 2 : 0) + 1.2, b.rnd() * TAU, b.rand(2.2, 3.4), -.4, 1.4, 3);
    }
  }
  // Blocks cut to one measure and set out in rows, for a ship that did not come.
  function stock(f, cols, rows) {
    const b = f.b; if (!f.room(0, 0, 6, .5, SOLID)) return;
    for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) { const u = (i - (cols - 1) / 2) * 3.9, v = (k - (rows - 1) / 2) * 3.5, q = b.rand(1.05, 1.25); if (b.rnd() < .84 && f.put('block_cut', u, v, spread(b, .06), q, 0, 0, 0, 1.9) && b.rnd() < .3) f.y.place('block_cut', f.X(u, v), f.Z(u, v), f.a + spread(b, .2), q * .94, 1.23 * q); }
  }
  // A sledge on its way, and those who drew it, where they fell into the ropes.
  function haul(f, load = true) {
    const b = f.b; f.strip('track', 0, -14, 0, 16, 2.2, .9, .5); if (!f.set('quarry_sledge', 0, 0, 0, 1.1)) return; if (b.chance(.6)) f.set('quarry_rollers', 0, -5.6, 0);
    for (let i = 0; i < 8; i++) if (b.rnd() < .86) f.set(b.pick(['kneel_b', 'dead_crawl', 'kneel_d', 'kneel_b']), (i & 1 ? 1 : -1) * b.rand(.8, 1.2), 5 + (i >> 1) * 2.1 + spread(b, .3), spread(b, .3)); f.dead(4.5, 6); f.dead(-4.4, 2);
  }
  function yardwork(y, n) {
    const f = y.flat, b = y.b; for (let i = 0; i < 2; i++) if (!y.tight) stock(new Frame(y, b.rand(28, 100), b.rand(28, 100), spread(b, .2)), 3 + (b.rnd() * 3 | 0), 2 + (b.rnd() * 2 | 0));
    for (let i = 0; i < n; i++) f.put(b.pick(['chip_heap', 'block_cut', 'chip_heap', 'block_stack', 'block_cut', 'wedge_row']), b.rand(8, 120), b.rand(8, 120), b.rnd() * TAU, b.rand(.9, 1.6), -.05);
    for (let i = 0; i < n * .5; i++) f.put(b.pick(['quarry_tools', 'chip_baskets', 'rubble_m', 'kneel_d']), b.rand(8, 120), b.rand(8, 120), b.rnd() * TAU, b.rand(.9, 1.1));
  }
  const quarryPlan = (make, spurs = .62) => (y, b) => { pit(y, spurs); f0(y); make(y, b, new Frame(y, HALF + spread(b, 5), HALF + spread(b, 5), Math.floor(b.rnd() * 4) * PI / 2, b.chance(.5) ? 1 : -1)); yardwork(y, 22); };
  const f0 = y => { const b = y.b; for (let i = 0; i < 5; i++) b.paint('salt', b.rand(10, 118), b.rand(10, 118), b.rand(8, 18), .8, .8); };
  const shelter = (f, u, v, yaw) => { if (!f.put('quarry_leanto', u, v, yaw)) return; const g = f.at(u, v, yaw); g.lamp('clay_lamps', -.7, -.75, 0, .44, { power: 1.8, reach: 1.8 }); g.prize(.8, -.2, .75); g.add('dead_seated', 1.4, -.6, -.4); };
  country('quarry', 940, {
    name: 'The Idol Quarry', ground: { mud: .14, salt: .62, sand: .4, track: .12 }, graves: [6, 12],
    plans: {
      // Two or three of them, side by side in the wall, waiting for their knees.
      idols: quarryPlan((y, b, f) => { carve(y, 3); f.put('quarry_crane', 0, 0, spread(b, .5), 1.15); haul(f.at(13, 4, spread(b, .4))); f.put('block_stack', -8, 5, .4, 1.2); shelter(f, -15, -10, .6); }),
      // A hill they cut round until it stood alone.
      island: quarryPlan((y, b, f) => { const g = new Frame(y, f.x, f.z, (b.chance(.5) ? PI / 2 : 0) + spread(b, .7)); if (!mass(g, 2, .75)) return; carve(y, 1); for (const q of [-1, 1]) g.put('chip_heap', q * 33, spread(b, 9), 1, 1.8); shelter(new Frame(y, HALF, HALF), 24, 34, PI); }, 0),
      // Canyons that run to the sun.
      canyons: quarryPlan((y, b) => { y.tight = true; const wide = y.walls.every(w => w.q.whole); for (const u of [-28, 0, 28]) { const n = u === 0 && wide ? 3 : 2, g = new Frame(y, HALF + u + spread(b, 1.5), HALF + (u === 0 ? 0 : spread(b, 6)), PI / 2); if (mass(g, n, 0) && u) idol(g.at(0, 0, u < 0 ? 0 : PI), spread(b, 6), FACE, false); } carve(y, 0); haul(new Frame(y, HALF + 14, HALF + 6, PI)); }, 0),
      // Ledges, cranes, stacks: the place as it was on any other day.
      works: quarryPlan((y, b, f) => {
        for (const [u, v, n] of [[-20, -16, 3], [14, 2, 4], [-12, 22, 2]]) { for (let i = 0; i < n; i++) for (const q of [0, 1]) rock(f, 'cliff_step', u + (i - (n - 1) / 2) * LEDGE, v + (q ? -SILL : SILL), q ? PI : 0); rock(f, 'cliff_end', u + n / 2 * LEDGE + 4.6 * NET, v + 2, 0); }
        f.put('quarry_crane', -14, 3, .3, 1.15); f.put('quarry_ramp', 14, 12.4, 0, 1, 0, 0, 0, 4.4); haul(f.at(-30, 6, .2)); for (const [u, v] of [[-3, -8], [1, -26], [26, 16]]) f.put('block_stack', u, v, b.rnd() * 6, 1.25); shelter(f, 0, 33, PI); carve(y, 1);
      }, 0),
      // One was to lie on his back, eyes open to the sun. They had freed the face when it stopped.
      face: quarryPlan((y, b, f) => {
        f.m = 1; const g = f.at(0, 0, spread(b, .4)); g.keep(0, 0, 11); g.paint('salt', 0, 0, 15, 1, .5); g.set('idol_face', 0, 0, 0, 1.85, -.25);
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + spread(b, .1), r = 11.4; g.set(i % 3 === 0 ? 'wedge_row' : 'block_cut', Math.sin(a) * r, Math.cos(a) * r, a + PI / 2 * (i % 2), 1.15); }
        for (let i = 0; i < 6; i++) { const a = b.rnd() * TAU, u = Math.sin(a) * 9.4, v = Math.cos(a) * 9.4; g.set(b.pick(['kneel_b', 'kneel_e', 'dead_crawl', 'kneel_d']), u, v, facing(u, v) + spread(b, .5)); } g.lamp('salt_candles', 9.4, 1.6, 0, 0, { power: 1.4, reach: 1.5 }); g.prize(9.8, -1.6, .7);
        g.set('quarry_crane', -17, -4, .9, 1.2); shelter(g, 18, 8, -PI / 2); haul(g.at(4, 27, .3)); carve(y, 0); g.dead(-12, 12); g.dead(14, -12);
      }),
      // Finished, and never fetched.
      standing: quarryPlan((y, b, f) => {
        const g = new Frame(y, f.x, f.z); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) { const u = q * 8.5, v = -21 + i * 13; if (b.rnd() < .12) { g.put('obelisk_fallen', u, v, .4 * q, 1.1); continue; } g.put('idol_standing', u, v, spread(b, .1), b.rand(1, 1.3), 0, spread(b, .03), spread(b, .04)); if (i === 3) g.dead(u, v + 5); }
        g.lamp('votives_a', -8.5, 23, 0, 0, { power: 1.6, reach: 1.6 }); g.prize(-6.6, 22.6, .6); haul(g.at(0, 8)); shelter(g, 25, 2, -PI / 2); carve(y, 1); g.put('quarry_crane', -24, -8, .6, 1.1);
      })
    }
  });
  return P;
});
