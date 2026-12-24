// The Hollow: the burial half of the plain of The Eclipse: the necropolis, the field of war stones, the mass graves, the
// bones of the giants, the burnt country and the standing stones. Each land has a handful of compositions; a block takes
// one by its own numbers, never the one its neighbours took, turned and mirrored, fuller or emptier as the country swells
// and thins. What crosses borders (ranks, avenues, boundary walls, a spine) is worked out in world metres, so it runs on.
// Contract, look and budgets: docs/ECLIPSE_PLAIN.md. Pure rules: it runs in node and in the game.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, ease, PARTS } = P, SIDE = P.BLOCK, HALF = SIDE / 2, PI = Math.PI, TAU = PI * 2;

  /* ---------------------------------------------------------------- tools of the trade */
  // The block being furnished, a metre a cell: KEPT is spoken for (nothing more is put there), SOLID stops a body.
  const cells = new Uint8Array(SIDE * SIDE), KEPT = 1, SOLID = 2;
  const MOST = 366, KINDS = 24;                      // things in a block, kinds of things (each kind is a draw)
  const TREES = /^(tree|pine|orchard|snag|charred|bush)/;

  // One block at work: the ground spoken for, the places the dead may climb out of, how many lamps still burn.
  class Yard {
    constructor(b) {
      cells.fill(0);
      this.b = b; this.dead = []; this.pyres = []; this.trees = []; this.lamps = 0; this.count = 0; this.kinds = new Set();
      this.prize = b.chance(.21);                    // about one block in five hides something worth the walk
      // flat: the block's middle, north up. mid: where the composition stands; ways() moves it to the hub, turned and mirrored.
      this.flat = new Frame(this, HALF, HALF);
      this.mid = new Frame(this, HALF, HALF, Math.floor(b.rnd() * 4) * PI / 2, b.chance(.5) ? -1 : 1);
      this.world = new Frame(this, -b.x0, -b.z0);    // world metres, for what runs on into the next block
    }
    // Is a disc free of everything put before (`mask`: of what kind)?
    open(x, z, r, mask = 3) {
      const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(SIDE - 1, Math.floor(x + r)), j0 = Math.max(0, Math.floor(z - r)), j1 = Math.min(SIDE - 1, Math.floor(z + r)), rr = (r + .2) ** 2;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!(cells[j * SIDE + i] & mask)) continue;
        const dx = i + .5 - x, dz = j + .5 - z; if (dx * dx + dz * dz <= rr || dx * dx < .3 && dz * dz < .3) return false;
      }
      return true;
    }
    disc(x, z, r, v) {
      const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(SIDE - 1, Math.floor(x + r)), j0 = Math.max(0, Math.floor(z - r)), j1 = Math.min(SIDE - 1, Math.floor(z + r)), rr = r * r;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + .5 - x, dz = j + .5 - z; if (dx * dx + dz * dz <= rr) cells[j * SIDE + i] |= v; }
    }
    rect(x, z, hx, hz, yaw, v) {
      const c = Math.cos(yaw), n = Math.sin(yaw), ex = Math.abs(hx * c) + Math.abs(hz * n), ez = Math.abs(hx * n) + Math.abs(hz * c);
      const i0 = Math.max(0, Math.floor(x - ex)), i1 = Math.min(SIDE - 1, Math.floor(x + ex)), j0 = Math.max(0, Math.floor(z - ez)), j1 = Math.min(SIDE - 1, Math.floor(z + ez));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + .5 - x, dz = j + .5 - z; if (Math.abs(dx * c - dz * n) <= hx && Math.abs(dx * n + dz * c) <= hz) cells[j * SIDE + i] |= v; }
    }
    // Stands a thing there and speaks for its ground. (What a block may hold is counted here: whatever comes last goes without.)
    place(p, x, z, yaw, s, y, tx, tz) {
      if (this.count >= MOST || this.kinds.size >= KINDS && !this.kinds.has(p)) return false; this.kinds.add(p);
      this.b.add(p.name, x, z, yaw, s, y, tx, tz); this.count++;
      if (!p.solids.length) this.disc(x, z, Math.max(.6, p.keep * s), KEPT);
      for (const q of p.solids) {
        if (q.y0 * s + y > 1.7) continue;
        const c = Math.cos(yaw), n = Math.sin(yaw), cx = x + (q.x * c + q.z * n) * s, cz = z + (q.z * c - q.x * n) * s;
        if (q.r) this.disc(cx, cz, q.r * s + .55, KEPT | SOLID); else this.rect(cx, cz, q.hx * s + .5, q.hz * s + .5, yaw + q.yaw, KEPT | SOLID);
      }
      if (TREES.test(p.name)) this.trees.push(x, z);
      return true;
    }
    // Last of all: which of the open graves offered are really open, enough of them, and pyres clear of anything that burns.
    finish(least = 14, most = 24) {
      const b = this.b, out = [], far = (x, z) => { for (const g of out) if ((g[0] - x) ** 2 + (g[1] - z) ** 2 < 10) return false; return true; };
      const good = (x, z) => x > 1.5 && z > 1.5 && x < SIDE - 1.5 && z < SIDE - 1.5 && this.open(x, z, 1.75, SOLID) && far(x, z) && b.free(x, z, .4, .4);
      const n = this.dead.length / 2, from = Math.floor(b.rnd() * n), step = n > most * 1.6 ? 7 : 1;
      for (let i = 0; i < n && out.length < most; i++) { const j = (from + i * step) % n * 2; if (good(this.dead[j], this.dead[j + 1])) out.push([this.dead[j], this.dead[j + 1]]); }
      for (let i = 0; i < 90 && out.length < least; i++) { const x = b.rand(3, SIDE - 3), z = b.rand(3, SIDE - 3); if (good(x, z)) out.push([x, z]); }
      for (const g of out) b.grave(g[0], g[1]);
      let lit = 0;
      for (let i = 0; i < this.pyres.length && lit < 2; i += 2) {
        const x = this.pyres[i], z = this.pyres[i + 1]; let clear = this.open(x, z, 1.8, SOLID);
        for (let j = 0; clear && j < this.trees.length; j += 2) if ((this.trees[j] - x) ** 2 + (this.trees[j + 1] - z) ** 2 < 56) clear = false;
        if (clear) { b.pyre(x, z); b.paint('burnt', x, z, 3.6, .9, .7); b.paint('grass', x, z, 3, 0, .6); lit++; }
      }
    }
  }

  // A place in the block with its own directions: u to the right, v toward the front. Everything is placed through one, so a
  // composition can be written once, straight, and stand anywhere, turned (a) and mirrored (m -1).
  class Frame {
    constructor(yard, x, z, a = 0, m = 1) { this.y = yard; this.b = yard.b; this.x = x; this.z = z; this.a = a; this.c = Math.cos(a); this.n = Math.sin(a); this.m = m; }
    X(u, v) { return this.x + u * this.m * this.c + v * this.n; }
    Z(u, v) { return this.z + v * this.c - u * this.m * this.n; }
    at(u, v, a = 0) { return new Frame(this.y, this.X(u, v), this.Z(u, v), this.a + a * this.m, this.m); }
    // The yaw at which a thing's own right-hand side points along (du, dv): for shapes that reach to one side.
    along(du, dv) { const x = du * this.m * this.c + dv * this.n, z = dv * this.c - du * this.m * this.n; return this.m * (Math.atan2(-z, x) - this.a); }
    inside(x, z, r) { return x >= r && z >= r && x <= SIDE - r && z <= SIDE - r; }
    // Is there room for a disc here: in the block, off the roads and landmarks, clear of what stands?
    room(u, v, r) { const x = this.X(u, v), z = this.Z(u, v); return this.inside(x, z, Math.min(r, 3)) && this.y.open(x, z, r) && this.b.free(x, z, r); }
    // put: stands a thing where there is room for it. set: the same, looking only at the spot itself, for rows and runs.
    // add: whatever is there, for things that lean on others (never on a road, never out of the block).
    put(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) {
      const p = PARTS.get(part), x = this.X(u, v), z = this.Z(u, v), r = p.keep * s;
      if (!this.inside(x, z, r) || !this.y.open(x, z, r) || !this.b.free(x, z, r)) return false;
      return this.y.place(p, x, z, this.a + yaw * this.m, s, y, tx, tz * this.m);
    }
    set(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0, r = .4) {
      const p = PARTS.get(part), x = this.X(u, v), z = this.Z(u, v);
      if (!this.inside(x, z, .3) || !this.y.open(x, z, r) || !this.b.free(x, z, Math.max(r, p.reach * s * .8), .8)) return false;
      return this.y.place(p, x, z, this.a + yaw * this.m, s, y, tx, tz * this.m);
    }
    add(part, u, v, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) {
      const p = PARTS.get(part), x = this.X(u, v), z = this.Z(u, v);
      if (!this.inside(x, z, .2) || !this.b.free(x, z, p.reach * s * .8, .6)) return false;
      return this.y.place(p, x, z, this.a + yaw * this.m, s, y, tx, tz * this.m);
    }
    keep(u, v, r) { this.y.disc(this.X(u, v), this.Z(u, v), r, KEPT); }
    paint(ch, u, v, r, value = 1, soft = .5) { this.b.paint(ch, this.X(u, v), this.Z(u, v), r, value, soft); }
    strip(ch, u0, v0, u1, v1, half, value = 1, soft = .5) { this.b.strip(ch, this.X(u0, v0), this.Z(u0, v0), this.X(u1, v1), this.Z(u1, v1), half, value, soft); }
    dead(u, v) { this.y.dead.push(this.X(u, v), this.Z(u, v)); }
    pyre(u, v) { if (this.room(u, v, 2.6)) { this.y.pyres.push(this.X(u, v), this.Z(u, v)); this.keep(u, v, 2.6); } }
    lamp(u, y, v, color = 0, size = 1) { const x = this.X(u, v), z = this.Z(u, v); if (this.y.lamps < 8 && this.inside(x, z, 0)) { this.y.lamps++; this.b.lamp(x, y, z, color, size); } }
    // What the composition leads the eye to, now and then.
    prize(u, v) {
      if (!this.y.prize) return; const x = this.X(u, v), z = this.Z(u, v);
      if (!this.inside(x, z, 1.5) || !this.y.open(x, z, .7, SOLID) || !this.b.free(x, z, .5, .3)) return;
      this.y.prize = false; const k = this.b.rnd(); this.b.loot(k < .52 ? 'ammo' : k < .84 ? 'med' : 'cells', x, z);
    }
  }

  const spread = (b, v) => (b.rnd() + b.rnd() - 1) * v;                         // -v..v, mostly near nothing
  const scatter = (f, n, fn, far = 62) => { const b = f.b; for (let i = 0; i < n; i++) fn(b.rand(-far, far), b.rand(-far, far), i); };
  // How full the country is here, 0..1: it swells and empties again over some four hundred metres.
  const fullness = (x, z, salt, seed) => ease((noise(x / 230, z / 230, salt, seed) - .27) / .46);

  // Ways worn by feet and wheels from one block to the next. Every border has at most one crossing, known to both sides of
  // it, and in each block they meet at its hub: compositions stand about the hub and along the ways, so nothing ends at a
  // border. A way is a soft bend from the hub (s = 0) outward.
  class Way {
    constructor(u0, v0, cu, cv, u1, v1) { this.u0 = u0; this.v0 = v0; this.cu = cu; this.cv = cv; this.u1 = u1; this.v1 = v1; this.len = (Math.hypot(u1 - u0, v1 - v0) + Math.hypot(cu - u0, cv - v0) + Math.hypot(u1 - cu, v1 - cv)) / 2; }
    U(t) { const q = 1 - t; return q * q * this.u0 + 2 * q * t * this.cu + t * t * this.u1; }
    V(t) { const q = 1 - t; return q * q * this.v0 + 2 * q * t * this.cv + t * t * this.v1; }
    // The way's middle s metres out, seen from its verge on one side: v points at the way, so what stands at -v faces it.
    side(f, s, side) {
      const t = Math.min(1, s / this.len), du = (1 - t) * (this.cu - this.u0) + t * (this.u1 - this.cu), dv = (1 - t) * (this.cv - this.v0) + t * (this.v1 - this.cv);
      return f.at(this.U(t), this.V(t), Math.atan2(-dv * side, du * side));
    }
  }
  // The middle of things in this block: somewhere near its centre, away from the made roads.
  function hubOf(y, far) {
    const b = y.b, hub = y.hub = { u: 0, v: 0 }; let best = -1e9;
    for (let i = 0; i < 7; i++) { const u = b.rand(-far, far), v = b.rand(-far, far), k = Math.min(28, b.roadGap(HALF + u, HALF + v)) - Math.hypot(u, v) * .12; if (k > best) { best = k; hub.u = u; hub.v = v; } }
    y.mid = new Frame(y, HALF + hub.u, HALF + hub.v, Math.floor(b.rnd() * 4) * PI / 2 + spread(b, .5), b.chance(.5) ? -1 : 1);
    return hub;
  }
  function ways(y, share, half = 2.8, worn = .75) {
    const b = y.b, f = y.flat, s = b.seed, cross = (bx, bz, axis) => hash(bx * 2 + axis, bz, 1001, s) < share ? (hash(bx * 2 + axis, bz, 1002, s) - .5) * 88 : null, ends = [];
    const n = cross(b.bx, b.bz, 0), o = cross(b.bx, b.bz + 1, 0), w = cross(b.bx, b.bz, 1), e = cross(b.bx + 1, b.bz, 1);
    if (n !== null) ends.push([n, -HALF]); if (o !== null) ends.push([o, HALF]); if (w !== null) ends.push([-HALF, w]); if (e !== null) ends.push([HALF, e]);
    const hub = hubOf(y, 27);
    if (!ends.length) { const a = b.rnd() * TAU; ends.push([hub.u + Math.sin(a) * 34, hub.v + Math.cos(a) * 34]); }
    // (it leaves square to the border, so the two halves meet without a kink)
    y.ways = ends.map(([u, v]) => { const k = b.rand(.4, .72); return Math.abs(v) === HALF ? new Way(hub.u, hub.v, u, v + (hub.v - v) * k, u, v) : new Way(hub.u, hub.v, u + (hub.u - u) * k, v, u, v); });
    // (the longest first: it is the one a composition makes most of)
    y.ways.sort((p, q) => q.len - p.len);
    for (const q of y.ways) {
      for (let i = 0; i < 4; i++) lane(f, q.U(i / 4), q.V(i / 4), q.U((i + 1) / 4), q.V((i + 1) / 4), half, worn);
    }
    const m = y.ways[0]; y.mid = f.at(hub.u, hub.v, Math.atan2(m.cu - hub.u, m.cv - hub.v)); if (b.chance(.5)) y.mid.m = -1;   // v points down the longest way
  }
  // Both sides of the ways, for whatever lines them: a step of `pitch` metres, `off` from the middle, the frame facing the way.
  function wayside(y, off, pitch, fn) {
    y.ways.forEach((w, q) => { for (let side = -1; side <= 1; side += 2) for (let s = 7, i = 0; s < w.len - 1; s += pitch, i++) fn(w.side(y.flat, s, side).at(0, -off), i, q * 2 + (side > 0 ? 1 : 0), s); });
  }
  function lane(f, u0, v0, u1, v1, half = 2.8, worn = .75) {
    const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 2);
    if (worn) { f.strip('track', u0, v0, u1, v1, half * .8, worn, .7); f.strip('grass', u0, v0, u1, v1, half * .72, .2, .6); }
    for (let k = 0; k <= n; k++) f.keep(u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n, half);
  }
  // The country's own cloth between the compositions: patches about `size` metres across, each with a direction and a temper
  // of its own (roll(n)), that know nothing of blocks. fn(frame, patch, i, j) is offered each place of a patch's grid (du by
  // dv metres) further than `rim` from the next patch, at most about `most` of them. seam(frame, patch, next):
  // along the joint between two.
  function patches(y, salt, size, rim, most, alive, fn, seam) {
    const b = y.b, s = b.seed, n = Math.ceil(SIDE / size) + 5, c0 = Math.floor(b.x0 / size) - 2, r0 = Math.floor(b.z0 / size) - 2, list = new Array(n * n), found = [], out = size * .95;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const ci = c0 + i, cj = r0 + j, x = (ci + .5 + (hash(ci, cj, salt, s) - .5) * .8) * size, z = (cj + .5 + (hash(ci, cj, salt + 1, s) - .5) * .8) * size;
      const p = list[j * n + i] = { x: x - b.x0, z: z - b.z0, roll: q => hash(ci, cj, salt + 1 + q, s), full: 0, du: 2.5, dv: 5.4, a: 0, on: false };
      if (p.x > -out && p.z > -out && p.x < SIDE + out && p.z < SIDE + out) { p.full = fullness(x, z, y.salt, s); p.on = alive(p); }
    }
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const at = j * n + i, p = list[at];
      if (p.on) {
        const c = Math.cos(p.a), g = Math.sin(p.a), nu = Math.ceil(size * .8 / p.du), nv = Math.ceil(size * .8 / p.dv), mx = size * size * .8;
        for (let l = -nv; l <= nv; l++) for (let k = -nu; k <= nu; k++) {
          const u = k * p.du, v = l * p.dv, dx = u * c + v * g, dz = v * c - u * g, x = p.x + dx, z = p.z + dz, dd = dx * dx + dz * dz; if (x < 0 || z < 0 || x >= SIDE || z >= SIDE || dd > mx) continue;
          let e = 1e9; for (let r = -n; r <= n; r += n) for (let q = at + r - 1; q <= at + r + 1; q++) { if (q === at) continue; const o = list[q], w = (x - o.x) * (x - o.x) + (z - o.z) * (z - o.z); if (w < e) e = w; }
          if (Math.sqrt(e) - Math.sqrt(dd) > rim * 2) found.push(x, z, k, l, at);
        }
      }
      if (seam) for (const q of [list[at + 1], list[at + n]]) {
        const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2; if (!p.on && !q.on || mx < -14 || mz < -14 || mx > SIDE + 14 || mz > SIDE + 14) continue;
        seam(new Frame(y, mx, mz, Math.atan2(q.x - p.x, q.z - p.z)), p, q);
      }
    }
    // (too many: whole rows stay away, so what is left still reads as rows)
    const share = most / Math.max(most, found.length / 5);
    for (let i = 0; i < found.length; i += 5) { const p = list[found[i + 4]]; if (share === 1 || p.roll(40 + found[i + 3]) < share) fn(new Frame(y, found[i], found[i + 1], p.a), p, found[i + 2], found[i + 3]); }
  }
  // Both sides of every road, a step of `pitch` metres that runs on the same into the next block. fn(frame, i, side, roll):
  // the frame faces the road from `off` metres beyond its edge; roll(n) are numbers belonging to stretch n on this side.
  function verges(y, off, pitch, fn) {
    const b = y.b;
    for (const r of b.roads) {
      const alongZ = r.axis === 'z', base = alongZ ? b.z0 : b.x0, cross = alongZ ? b.x0 : b.z0, d = r.half + off, id = r.at * 7 | 0;
      for (let i = Math.ceil(base / pitch - .5); (i + .5) * pitch < base + SIDE; i++) {
        const t = (i + .5) * pitch, c = r.c(t) - cross; if (c < -d - 1 || c > SIDE + d + 1) continue;
        const k = (r.c(t + 2) - r.c(t - 2)) / 4;
        for (let side = -1; side <= 1; side += 2) {
          const q = c + side * d * Math.sqrt(1 + k * k); if (q < 0 || q >= SIDE) continue;
          const f = alongZ ? new Frame(y, q, t - base, Math.atan2(-side, side * k)) : new Frame(y, t - base, q, Math.atan2(side * k, -side));
          fn(f, i, side, (n, salt) => hash(n, id + side, salt, b.seed));
        }
      }
    }
  }
  // Lines that cross the country and know nothing of blocks: old boundaries, avenues of stones, a giant's spine. One about
  // every `every` metres along an axis, swaying. fn(frame, i, k, t): the frame's u runs along the line.
  function lines(y, axis, salt, every, sway, pitch, fn) {
    const b = y.b, alongZ = axis === 'z', base = alongZ ? b.z0 : b.x0, cross = alongZ ? b.x0 : b.z0, s = b.seed;
    for (let k = Math.floor((cross - sway) / every) - 1; (k - .3) * every < cross + SIDE + sway; k++) {
      const at = (k + .5 + (hash(k, salt, 1, s) - .5) * .5) * every, c = t => at + (noise(t / 150, k * 3.1, salt, s) - .5) * 2 * sway - cross;
      if (at + sway < cross || at - sway > cross + SIDE) continue;
      for (let i = Math.ceil(base / pitch - .5); (i + .5) * pitch < base + SIDE; i++) {
        const t = (i + .5) * pitch, q = c(t); if (q < 0 || q >= SIDE) continue;
        const g = (c(t + 1) - c(t - 1)) / 2;
        fn(alongZ ? new Frame(y, q, t - base, -Math.atan2(1, g)) : new Frame(y, t - base, q, -Math.atan(g)), i, k, t);
      }
    }
  }
  // What lies about anywhere, in a few heaps and never spread evenly, until the block holds `least` things.
  function litter(y, least, kinds, per = 7) {
    const b = y.b, f = y.flat; for (let h = 0; h < 12 && y.count < least; h++) {
      const u = b.rand(-58, 58), v = b.rand(-58, 58), a = b.rnd() * TAU, du = Math.sin(a) * 9, dv = Math.cos(a) * 9;
      for (let i = 0; i < per; i++) { const s = spread(b, 1.5); f.put(b.pick(kinds), u + du * s + spread(b, 4), v + dv * s + spread(b, 4), b.rnd() * TAU, b.rand(.65, 1.25), -.05); }
    }
  }
  // A lantern set down, and its light; a short post with a lantern on it.
  function lantern(f, u, v, color = 0) { if (f.set('lantern', u, v, f.b.rnd() * 6, 1, 0, 0, 0, .3)) { f.lamp(u, .32, v, color, .8); return true; } return false; }
  function candles(f, u, v, y = 0) { if (y ? f.add('candles', u, v, f.b.rnd() * 6, 1, y) : f.set('candles', u, v, f.b.rnd() * 6, 1, 0, 0, 0, .3)) f.lamp(u, y + .28, v, 0, .7); }
  function lightPost(f, u, v, color = 0) { if (!f.set('mooring_post', u, v, 0, 1.05, 0, spread(f.b, .06), spread(f.b, .06))) return; f.add('lantern', u, v, 0, .9, 1.76); f.lamp(u, 2.05, v, color, 1); }
  /* ---------------------------------------------------------------- choosing a composition */
  // Every land lists its compositions as [name, how often in empty country, how often in full country, make, quiet], its rare events
  // as [name, make]. A block never takes one that any of its eight neighbours took: blocks are dealt in four turns, like the
  // squares of a board, and each turn looks at the turns before it.
  const RARE = 15;                                   // one block in so many could be something else; about half of them are
  function dealer(salt, list, rare) {
    const ids = list.map(l => l[0]);
    let empty = 0, full = 0; list.forEach((l, i) => { if (l[4] === 'empty') empty |= 1 << i; else if (l[4] === 'full') full |= 1 << i; });   // open country may lie beside open country, a field without end beside itself
    // (two rare sights within a few blocks of each other would both be common: the rarer number wins)
    const odd = (bx, bz, seed) => {
      const o = hash(bx, bz, salt + 9, seed) * RARE; if (o >= 1) return 1;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if ((i || j) && hash(bx + i, bz + j, salt + 9, seed) * RARE < o) return 1;
      return o;
    };
    function deal(bx, bz, seed) {                    // -> index into list, or -1 - index into rare
      const o = odd(bx, bz, seed); if (o < 1) return -1 - Math.floor(hash(bx, bz, salt + 7, seed) * rare.length);
      const turn = (bx & 1) + 2 * (bz & 1); let taken = 0;
      if (turn) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if ((bx + i & 1) + 2 * (bz + j & 1) >= turn) continue;
        const d = deal(bx + i, bz + j, seed); if (d >= 0) taken |= 1 << d;
      }
      const k = fullness(bx * SIDE + HALF, bz * SIDE + HALF, salt, seed);
      if (k < .4) taken &= ~empty; else if (k > .6) taken &= ~full;
      for (;;) {
        let sum = 0; for (let i = 0; i < list.length; i++) if (!(taken >> i & 1)) sum += list[i][1] + (list[i][2] - list[i][1]) * k;
        if (sum <= .01) { taken = 0; continue; }
        let r = hash(bx, bz, salt + 5, seed) * sum;
        for (let i = 0; i < list.length; i++) if (!(taken >> i & 1) && (r -= list[i][1] + (list[i][2] - list[i][1]) * k) <= 0) return i;
        return list.length - 1;
      }
    }
    const which = (bx, bz, seed) => { const d = deal(bx, bz, seed); return d < 0 ? '*' + rare[-1 - d][0] : ids[d]; };
    return { which, make(y) { const b = y.b, d = deal(b.bx, b.bz, b.seed), k = fullness(b.x0 + HALF, b.z0 + HALF, salt, b.seed); (d < 0 ? rare[-1 - d][1] : list[d][3])(y, k); } };
  }
  // A land: its ground, what lines its roads and crosses its country, its compositions and its rare sights.
  function country(id, salt, def) {
    const d = dealer(salt, def.plans, def.rare);
    P.land(id, {
      name: def.name, ground: def.ground, which: d.which, plans: def.plans.map(p => p[0]).concat(def.rare.map(p => '*' + p[0])),
      make(b) { const y = new Yard(b); y.salt = salt; y.full = fullness(b.x0 + HALF, b.z0 + HALF, salt, b.seed); if (def.before) def.before(y); d.make(y); if (def.after) def.after(y); y.finish(def.graves); }
    });
  }


  /* ---------------------------------------------------------------- the necropolis */
  // Kirkyards that grew until they met: each patch a yard with its own masons and its own idea of east, and between them the
  // plots of families, a street of the rich, a corner of the poor.
  const MASONS = [['tomb_a', 'tomb_b', 'head_a', 'slab_a'], ['tomb_c', 'slab_b', 'head_a', 'tomb_a'], ['slab_a', 'slab_b', 'tomb_b', 'marble'], ['tomb_b', 'tomb_c', 'slab_b', 'head_a']];
  // A headstone as time left it: leaning, sinking, more so where the ground is bad (ruin 0..1); its grave lies before it.
  function stone(f, part, u, v, yaw, ruin, mound = .3) {
    const b = f.b, s = b.rand(.98, 1.38), bad = b.rnd() < ruin * .35 ? 1.9 : 1;
    if (!f.set(part, u, v, yaw + spread(b, .06 + ruin * .4), s, -b.rnd() * (.06 + ruin * .3), spread(b, .06 + ruin * .26) * bad, spread(b, .05 + ruin * .2) * bad)) return false;
    const gu = u + Math.sin(yaw) * 1.75, gv = v + Math.cos(yaw) * 1.75, k = b.rnd();
    if (k < mound) f.set('mound', gu, gv, yaw + spread(b, .12), b.rand(.85, 1.05), -b.rnd() * .14);
    if (k < .6) { f.paint('soil', gu, gv, 1.3, .35 + b.rnd() * .4, .7); f.paint('grass', gu, gv, 1.5, k < mound ? .12 : .4, .6); }
    f.dead(gu, gv); return true;
  }
  // A run of fence from corner to corner, a panel every three metres. gap: [first, last] panels left out; gone, broken: chances.
  function railing(f, u0, v0, u1, v1, { gone = .1, broken = .16, gap = null, posts = true } = {}) {
    const b = f.b, len = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(len / 3)), du = (u1 - u0) / n, dv = (v1 - v0) / n, yaw = Math.atan2(-dv, du);
    for (let i = 0; i < n; i++) {
      if (gap && i >= gap[0] && i <= gap[1]) continue;
      const k = b.rnd(); if (k < gone) continue;
      const u = u0 + du * (i + .5), v = v0 + dv * (i + .5);
      f.set(k < gone + broken ? 'iron_fence_broken' : 'iron_fence', u, v, yaw + spread(b, .03), 1, 0, spread(b, k < gone + broken ? .3 : .07), 0, 1);
    }
    if (posts) f.set('iron_post', u0, v0, yaw, 1, 0, spread(b, .06), spread(b, .06), .3);
    if (gap) for (const i of [gap[0], gap[1] + 1]) if (i > 0 && i < n) f.set('iron_post', u0 + du * i, v0 + dv * i, yaw, 1.08, 0, spread(b, .08), spread(b, .08), .3);
  }
  // A family's ground: fenced on all sides but for an opening one can drive through, somebody important at the back.
  function plot(f, nx, nz, kind, kinds, ruin) {
    const b = f.b, w = nx * 3, d = nz * 3, hw = w / 2, hd = d / 2;
    for (const s of [-.6, 0, .6]) if (!f.room(hw * s, 0, hd + .4)) return false;
    f.strip('grass', -hw + hd * .8, 0, hw - hd * .8, 0, hd * 1.05, .42, .3); f.strip('soil', -hw + hd * .8, 0, hw - hd * .8, 0, hd * .9, .3, .5);
    const g = Math.floor(b.rnd() * Math.max(1, nx - 1)), fence = { gone: .06 + ruin * .2, broken: .1 + ruin * .2 };
    railing(f, -hw, hd, hw, hd, { ...fence, gap: [g, g + 1] }); railing(f, hw, hd, hw, -hd, fence); railing(f, hw, -hd, -hw, -hd, fence); railing(f, -hw, -hd, -hw, hd, fence);
    f.keep(-hw + (g + 1) * 3, hd, 2.6);
    const back = -hd + 1.5;
    if (kind === 0) { f.set('obelisk', 0, back + .3, 0, b.rand(.8, 1), 0, spread(b, .06), spread(b, .06)); for (const s of [-1, 1]) if (hw > 5) stone(f, b.pick(kinds), s * (hw - 1.9), back, 0, ruin); }
    else if (kind === 1) { f.set(b.pick(['angel', 'mourning_angel']), 0, back + .5, spread(b, .2), 1, 0, 0, spread(b, .05)); for (const s of [-1, 1]) f.set('sarcophagus', s * 3, back + 1, 0, 1, -b.rnd() * .2, 0, spread(b, .1)); }
    else if (kind === 2) { const n = nx > 4 ? 3 : 2; for (let i = 0; i < n; i++) f.set('sarcophagus', (i - (n - 1) / 2) * 3.1, back + 1.2, spread(b, .12), 1, -b.rnd() * .25, spread(b, .08), spread(b, .14)); f.set('mourner', hw - 1.4, hd - 1.8, -.7, 1); }
    else if (kind === 3) f.set('crypt', 0, back + 1.6, 0, b.rand(.85, .95), -b.rnd() * .3, 0, spread(b, .05));
    else for (let i = 0, n = nx - 1; i < n; i++) stone(f, b.pick(kinds), (i - (n - 1) / 2) * 2.7, back, 0, ruin);
    // the lesser of the name, in a row before them (short of the sides, so one can walk round it)
    const n = Math.max(1, Math.floor((w - 5.6) / 2.3)); if (nz > 2) for (let i = 0; i < n; i++) if (b.rnd() > .2) stone(f, b.pick(kinds), (i - (n - 1) / 2) * 2.3, back + 4.4 + spread(b, .3), 0, ruin, .5);
    if (b.chance(.3)) candles(f, b.rand(-hw + 2, hw - 2), hd - 2.4);
    f.prize(b.rand(-1, 1), hd - 2.6);
    return true;
  }
  // Somebody who could pay: what stands up out of the rows here and there, so the eye has something to go to.
  function monument(f, u, v, yaw, ruin) {
    const b = f.b, part = f.y.grand[Math.floor(b.rnd() * b.rnd() * 4)];
    if (!f.set(part, u, v, yaw + spread(b, .1), part === 'marble' ? b.rand(1.2, 1.6) : b.rand(1, 1.3), -b.rnd() * ruin * .3, spread(b, .03 + ruin * .14), spread(b, .03 + ruin * .14), .7)) return false;
    f.paint('soil', u + Math.sin(yaw), v + Math.cos(yaw), 2.2, .6, .6); f.dead(u + Math.sin(yaw) * 2.4, v + Math.cos(yaw) * 2.4); return true;
  }
  // (what the rich of a parish were buried under went by fashion)
  const GRAND = [['marble', 'obelisk', 'sarcophagus', 'angel'], ['obelisk', 'mourner', 'marble', 'mourning_angel'], ['marble', 'mourner', 'gargoyle', 'obelisk'], ['sarcophagus', 'marble', 'mourning_angel', 'obelisk']];
  function deadTree(f, u, v, s = 1, kind) { return f.put(kind || f.b.pick(['tree_a', 'tree_b', 'tree_c']), u, v, f.b.rnd() * TAU, s * f.b.rand(.85, 1.12), 0, spread(f.b, .07), spread(f.b, .07)); }
  const brush = (f, heaps, per, kinds = ['bush', 'branches', 'bush', 'rock_b']) => litter(f.y, f.y.count + heaps * per * .8, kinds, per);
  // Houses for the dead along a way, facing each other over it.
  function terrace(y, way, from, to, great, kinds) {
    const b = y.b; let lit = b.chance(.7) ? 1 : 0, n = 0;
    for (const side of [-1, 1]) {
      let s = from + b.rand(0, 5);
      while (s < Math.min(to, way.len - 2)) {
        const roll = b.rnd();
        if (roll < .4 && great > 0) {
          const f = way.side(y.flat, s + 5, side); s += b.rand(12, 15);
          if (f.put('mausoleum', 0, -9.8, spread(b, .05), b.rand(.92, 1.08), -b.rnd() * .5, spread(b, .04), spread(b, .05))) {
            great--; n++; f.paint('soil', 0, -4.6, 3, .8, .6); f.dead(3.2, -3.8); f.dead(-3, -3.8);
            if (lit) { lit--; f.lamp(0, 1.7, -5, 0, 1.6); f.prize(1.6, -3.4); }
            for (const q of [-1, 1]) if (b.chance(.5)) f.set(b.pick(['gargoyle', 'iron_post', 'marble']), q * 4.6, -4.4, 0, 1);
          }
        } else if (roll < .76) {
          const f = way.side(y.flat, s + 2.6, side); s += b.rand(6.6, 11);
          if (f.put('crypt', 0, -b.rand(6.8, 8), spread(b, .14), b.rand(.9, 1.12), -b.rnd() * .7, spread(b, .1), spread(b, .1))) { n++; f.dead(0, -3); f.paint('soil', 0, -4, 2.4, .7, .6); }
        } else if (roll < .88) { const f = way.side(y.flat, s + 1, side); s += b.rand(4.6, 8); f.put(b.chance(.7) ? 'obelisk' : 'angel', 0, -4.8, 0, b.rand(.9, 1.25), 0, spread(b, .07), spread(b, .07)); }
        else { const f = way.side(y.flat, s + 4, side); s += b.rand(9, 13); for (let i = -1; i <= 1; i++) stone(f, b.pick(kinds), i * 2.4, -5.6, 0, .5, .4); }
      }
    }
    return n;
  }

  const NECRO = {
    // Family plots along the ways; something tall stands where the ways meet.
    plots(y, k) {
      const f = y.mid, b = y.b, kinds = y.masons[0];
      f.paint('grass', 0, 0, 9, .3, .5); f.paint('soil', 0, 0, 7, .5, .7); f.keep(0, 0, 7);
      const mid = Math.floor(b.rnd() * 4), g = f.at(0, 0, b.rnd() * TAU);
      if (mid === 0) g.add('angel', 0, 0, 0, 1.5); else if (mid === 1) { g.add('tree_c', 0, 0, 0, 1.5); g.add('bench', 0, 2.2, 0); }
      else if (mid === 2) { g.add('obelisk', 0, 0, 0, 1.7); for (const a of [.8, 2.4, 4, 5.5]) g.add('mourner', Math.sin(a) * 3, Math.cos(a) * 3, a + PI, .95); }
      else { g.add('mourning_angel', 0, 0, 0, 1.5); candles(g, .3, 1.6); }
      f.prize(3, 3);
      let n = 0; const most = 3 + Math.round(k * 4);
      for (const w of y.ways) for (const side of b.chance(.5) ? [1, -1] : [-1, 1]) {
        let s = b.rand(9, 14);
        while (s < w.len - 5 && n < most) {
          const nx = 3 + Math.floor(b.rnd() * 3), nz = b.chance(.35) ? 4 : 3, p = w.side(y.flat, s + nx * 1.5, side);
          if (plot(p.at(0, -(b.rand(3.6, 5.6) + nz * 1.5), spread(b, .12)), nx, nz, Math.floor(b.rnd() * 5), kinds, y.ruin)) n++;
          s += nx * 3 + b.rand(5.4, 10);
        }
      }
      f.pyre(b.pick([-1, 1]) * b.rand(14, 30), b.rand(-26, -12));
    },
    // Rows on rows, exact at one end; toward the other the ground has moved and they stand as they like. A tree has come up
    // through them, and they lean away from it.
    rows(y, k) {
      const f = y.mid.at(b0(y), 8, spread(y.b, .3)), b = y.b, kinds = y.masons[0], across = 7 + Math.round(k * 3), long = 12 + Math.round(k * 4), tu = b.rand(-14, 14), tv = b.rand(-14, 14), tilt = b.rnd() * TAU;
      if (f.put('tree_c', tu, tv, b.rnd() * TAU, 1.35)) { f.paint('grass', tu, tv, 8, .25, .7); f.paint('soil', tu, tv, 6, .5, .7); f.keep(tu, tv, 5); f.add('roots', tu + 2, tv + 1.2, b.rnd() * TAU, .8); }
      const aisle = Math.floor(long * b.rand(.35, .65));
      for (let j = 0; j < across; j++) for (let i = 0; i < long; i++) {
        if (i === aisle) continue;
        const u0 = (i - (long - 1) / 2) * 2.5 + (i > aisle ? 3.2 : 0), v0 = (j - (across - 1) / 2) * 5.6, bad = ease((u0 * Math.cos(tilt) + v0 * Math.sin(tilt)) / 60 + .4);
        if (b.rnd() < .06 + bad * .3) continue;
        const du = u0 - tu, dv = v0 - tv, d = Math.hypot(du, dv) || 1, push = Math.max(0, 1 - d / 15);
        const u = u0 + spread(b, .1 + bad * 1.6) + du / d * push * 4, v = v0 + spread(b, .1 + bad * 2.2) + dv / d * push * 4;
        if (push > .1) { f.set(b.pick(kinds), u, v, spread(b, .3), b.rand(.86, 1.1), -.1, dv / d * push * .5, -du / d * push * .5); f.dead(u, v + 1.7); } else stone(f, b.pick(kinds), u, v, 0, bad * .9, .16 + bad * .2);
      }
      f.prize(tu - 3, tv + 2.5); candles(f, tu - 1.6, tv + 2);
    },
    // The street of the rich: houses for the dead face each other over a sunken way, and at its end an angel looks down it.
    street(y, k) {
      const f = y.mid, b = y.b, kinds = y.masons[0]; let great = 2 + Math.round(k * 2);
      for (const w of y.ways.slice(0, 2)) { for (let i = 0; i < 4; i++) f.y.flat.strip('soil', w.U(i / 4), w.V(i / 4), w.U((i + 1) / 4), w.V((i + 1) / 4), 5, .75, .5); terrace(y, w, 9, 99, great, kinds); great = 1; }
      f.paint('soil', 0, 0, 9, .8, .6); f.paint('grass', 0, 0, 8, .15, .5); f.add('angel', 0, 0, 0, 1.7); for (const q of [-1, 1]) candles(f, q, 1.8); f.keep(0, 0, 6.5); f.prize(-2.4, 2.6);
      for (const w of y.ways.slice(2)) for (let s = 12; s < w.len; s += 11) for (const side of [-1, 1]) w.side(y.flat, s, side).set('pine_dead_b', 0, -5, b.rnd() * TAU, b.rand(.8, 1), 0, spread(b, .06), spread(b, .06), 1);
    },
    // The processional: pairs of obelisks close on a round where mourners stand about a tomb that was opened from inside.
    procession(y, k) {
      const f = y.mid, b = y.b, w = y.ways[0], kinds = y.masons[0];
      f.paint('grass', 0, 0, 17, .3, .3); f.paint('soil', 0, 0, 12, .6, .4);
      f.add('sarcophagus', 0, 0, 0, 1.35); f.set('coffin_open', 3, 1.4, .9); f.prize(2.4, -2.6); candles(f, 0, 2.6); candles(f, -1.6, 1.8);
      for (let i = 0; i < 9; i++) { const a = PI + (i - 4) * .33; f.set(i === 4 ? 'angel' : 'mourner', Math.sin(a) * 11, Math.cos(a) * 11, a + PI + spread(b, .15), i === 4 ? 1.25 : b.rand(1, 1.12), 0, 0, spread(b, .05)); }
      for (let i = 0, s = 15; s < w.len; i++, s += 10) for (const side of [-1, 1]) {
        const p = w.side(y.flat, s, side), gone = b.rnd(); if (gone < .1) { p.set('rubble', 0, -5, b.rnd() * TAU, .7); continue; }
        p.set('obelisk', 0, -4.9, 0, 1.4, gone < .24 ? -.9 : 0, spread(b, gone < .24 ? .5 : .05), spread(b, gone < .24 ? .5 : .05), 1); p.dead(3, -5);
        // behind each a rank of those who walked behind him
        for (let j = 1, n = 2 + Math.round(k * 3); j <= n; j++) if (b.rnd() > .12 * j) stone(p, j === 1 ? 'marble' : b.pick(kinds), spread(b, .3), -5.4 - j * 3.1, 0, .15 + j * .1, .3);
      }
      for (const w2 of y.ways.slice(1)) for (let s = 16; s < w2.len; s += 14) deadTree(w2.side(y.flat, s, b.pick([-1, 1])), 0, -7);
      f.pyre(b.pick([-1, 1]) * 18, 5);
    },
    // The paupers' corner: mounds without a stone, close as loaves; two are open and wait. A railing keeps them from the rest.
    paupers(y, k) {
      const f = y.mid.at(-9, 4), b = y.b, rows = 7 + Math.round(k * 4), kinds = y.masons[0];
      f.strip('grass', -12, -20, -12, 20, 21, .3, .35); f.strip('soil', -12, -22, -12, 22, 19, .5, .4);
      const open = 1 + Math.floor(b.rnd() * (rows - 2));
      for (let j = 0; j < rows; j++) for (let i = 0; i < 8; i++) {
        const u = -30 + i * 3.1 + (i > 3 ? 5.4 : 0) + spread(b, .3), v = (j - (rows - 1) / 2) * 5 + spread(b, .3); if (b.chance(.07)) continue;
        if (j === open && (i === 4 || i === 5)) { f.set('pit', u, v, spread(b, .1), 1); f.paint('soil', u, v, 2.4, .9, .5); if (i === 4) f.set('coffin', u + .2, v + 3, .35, 1); continue; }
        f.set('mound', u, v, spread(b, .16), b.rand(.86, 1.12), -b.rnd() * .16); f.dead(u, v);
        if (b.chance(.08)) f.set('rock_b', u, v - 1.7, b.rnd() * TAU, .55);
      }
      const ov = (open - (rows - 1) / 2) * 5; lightPost(f, -18.4, ov + 2.6); f.prize(-16.6, ov + 2.4);
      f.put('cart', -18, -ov * .7 + 3, b.rnd() * TAU, 1);
      for (const w of y.ways.slice(0, 2)) for (let s = 8; s < w.len - 2; s += 3) if (s % 24 < 16) for (const side of [-1, 1]) if (b.chance(.82)) w.side(y.flat, s, side).set(b.chance(.2) ? 'iron_fence_broken' : 'iron_fence', 0, -3.7, 0, 1, 0, spread(b, .1), 0, 1);
      const g = y.mid; g.put(b.pick(['angel', 'mourning_angel', 'obelisk']), 13, 6, -PI / 2, 1.1); for (let i = 0; i < 8; i++) stone(g, b.pick(kinds), 19 + (i % 2) * 6, -12 + i * 3.6, -PI / 2, .3, .3);
    },
    // Crypts the ground is swallowing: each has gone its own way, the soil about them split and wet.
    sunken(y, k) {
      const f = y.mid, b = y.b, n = 4 + Math.round(k * 3), kinds = y.masons[0]; let a = PI + spread(b, .8), pu = 0, pv = 0;
      f.paint('tall', 0, 0, 60, .55, .4);
      for (let i = 0; i < n; i++) {
        const d = i ? 14 + i * 5.2 : 13, u = Math.sin(a) * d, v = Math.cos(a) * d, deep = i ? b.rand(.4, 2.2) : 1.2, g = f.at(u, v, b.rnd() * TAU); a += b.rand(1.5, 2.6);
        if (!g.put(i ? 'crypt' : 'mausoleum', 0, 0, 0, b.rand(.95, 1.12), -deep, spread(b, .22) + (i ? 0 : .12), spread(b, .24) + (i ? 0 : -.1))) continue;
        g.paint('soil', 0, 0, i ? 6.5 : 9.5, .9, .5); g.paint('grass', 0, 0, i ? 5 : 8, .12, .5); g.paint('wet', b.rand(-3, 3), 4, 4, .9, .6);
        if (i) f.strip('soil', pu, pv, u, v, 1.3, .85, .8); pu = u; pv = v;
        g.set(b.pick(['roots', 'rubble', 'branches']), i ? 4 : 7, b.rand(-2, 3), b.rnd() * TAU, .9); g.dead(-4.5, 3.4); g.dead(1, i ? 5.4 : 8); if (b.chance(.5)) g.dead(4.6, -4.2);
        if (b.chance(.5)) g.set('gargoyle', -3.6, i ? 4.4 : 7, .2, 1, -.2, spread(b, .2), spread(b, .3));
        railing(g, -6, i ? 7.4 : 10.5, 6, i ? 7.4 : 10.5, { gone: .45, broken: .4 });
        if (i === 1) { g.lamp(0, 1.2, 2.9, 2, 2); g.prize(.8, 4.2); }
        for (let q = 0; q < 4; q++) stone(g, b.pick(kinds), 6 + q * 2.2, spread(b, 3), 0, 1, .2);
      }
      for (let i = 0; i < 4; i++) deadTree(f, b.rand(-50, 50), b.rand(-50, 50), 1, b.pick(['tree_b', 'snag', 'tree_a'])); brush(f, 4, 5);
    },
    // A clock of graves: tombs lie like the hours about a round, trees behind them; whoever stood in the middle is gone.
    round(y, k) {
      const b = y.b, g = y.mid.at(0, 0, b.rnd() * TAU), kinds = y.masons[0];
      g.paint('grass', 0, 0, 21, .35, .3); g.paint('soil', 0, 0, 8, .8, .5); g.paint('track', 0, 0, 5, .5, .8);
      g.add('marble', 0, 0, 0, 1.2, -.9, .12, .1); g.set('shroud', 1.5, 1, .8); g.prize(-1.4, 1.2); candles(g, .9, -.8);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.set(i % 3 ? 'sarcophagus' : 'mourner', Math.sin(a) * 13, Math.cos(a) * 13, a + (i % 3 ? 0 : PI), i % 3 ? 1.05 : 1.15, -b.rnd() * .2, spread(b, .08), spread(b, .08), .8); g.dead(Math.sin(a) * 10, Math.cos(a) * 10); }
      for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * TAU; if (b.chance(.18)) continue; stone(g, b.pick(kinds), Math.sin(a) * 20, Math.cos(a) * 20, a + PI, .35, .2); }
      for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * TAU; if (b.chance(.12)) continue; g.set(i % 2 ? 'tree_a' : 'tree_b', Math.sin(a) * 28, Math.cos(a) * 28, b.rnd() * TAU, b.rand(1, 1.25), 0, spread(b, .08), spread(b, .08), 1.4); }
      brush(y.mid, 3, 4);
    },
    // A kirk with its roof gone, and its yard: the oldest stones crowd its walls, a gate that no wall holds any more.
    kirk(y, k) {
      const b = y.b, w = y.ways[0], g = y.mid.at(b.pick([-1, 1]) * 15, -6, spread(b, .35)), kinds = y.masons[0];
      if (!g.put('house_c', 0, 0, 0, 1.5)) g.put('mausoleum', 0, 0, 0, 1);
      g.paint('soil', 0, 0, 10, .6, .5); g.paint('grass', 0, 0, 8, .15, .5); g.set('rubble', 5, 3, 1, 1); g.set('sarcophagus', -1, -1.6, PI / 2, 1.1); candles(g, -1, .1); g.prize(1.4, .6);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.set(b.pick(kinds), s * (8.4 + b.rnd() * .4), -4 + i * 2.2, s * PI / 2 + PI, 1, -.15, -.22 - b.rnd() * .15, spread(b, .15));
      // the yard's wall: broken by the ways, and by time
      const hw = 32, hd = 26, wall = (u, v, a) => { if (b.rnd() > .16) g.set(b.chance(.22) ? 'field_wall_broken' : 'field_wall', u, v, a + spread(b, .05), 1, -b.rnd() * .25, 0, spread(b, .04), 1.2); };
      for (const s of [-1, 1]) { for (let i = 0; i < 15; i++) if (i !== 4 && i !== 5) wall(s * (-hw + 2 + i * 4.05), s * hd, 0); for (let i = 0; i < 12; i++) if (i !== 7 && i !== 8) wall(s * hw, s * (-hd + 2 + i * 4.05), PI / 2); }
      const p = w.side(y.flat, Math.min(w.len - 6, 24), 1); p.add('gate_arch', 0, 0, PI / 2, 1);
      for (let j = 0; j < 6; j++) for (let i = 0; i < 11; i++) { const u = -27 + i * 5.2 + (j % 2) * 1.3, v = -21 + j * 8.2; if (Math.abs(u) < 11 && Math.abs(v) < 9 || b.rnd() > .45 + k * .35) continue; stone(g, b.pick(kinds), u + spread(b, .7), v + spread(b, .8), 0, .6, .22); }
      deadTree(g, b.pick([-1, 1]) * b.rand(14, 24), b.rand(-18, 14), 1.35, 'tree_c'); brush(y.mid, 2, 5);
    },
    // Meadow over the oldest dead: a few stones to their necks in grass, and one grave that somebody still sees to.
    meadow(y, k) {
      const f = y.mid, b = y.b, kinds = y.masons[0], fu = b.pick([-1, 1]) * b.rand(8, 15), fv = b.rand(-16, 8);
      f.paint('tall', 0, 0, 75, .6, .5); f.paint('dry', b.rand(-20, 20), b.rand(-20, 20), 45, .75, .7);
      f.paint('grass', fu, fv, 7, .5, .4); f.paint('tall', fu, fv, 10, 0, .4); f.put(b.pick(['mourning_angel', 'angel', 'obelisk', 'crypt']), fu, fv, spread(b, .8), 1.1, -.1, 0, spread(b, .1)); candles(f, fu + 3.2, fv + 1); candles(f, fu + 2.8, fv + 1.8); f.prize(fu - 3.4, fv + 1.6); f.dead(fu + 4, fv - 3);
      for (let i = 0; i < 5; i++) { const g = f.at(b.rand(-54, 54), b.rand(-54, 54), b.rnd() * TAU); for (let j = 0, n = 3 + Math.floor(b.rnd() * 5); j < n; j++) stone(g, b.pick(kinds), j * 2.6 + spread(b, 1), spread(b, 1.4), 0, 1, .1); }
      const far = b.rnd(); if (far < .4) { f.put('tree_c', -fu * 2 + spread(b, 14), -fv - 14, b.rnd() * TAU, 1.35, 0, 0, spread(b, .1)); f.put('log', -fu * 2 + 6, -fv - 9, b.rnd() * TAU); }
      else if (far < .7) { const g = f.at(-fu * 1.6, -fv - 10, b.rnd() * TAU); for (let i = 0; i < 5; i++) g.put(i & 1 ? 'pine_dead_a' : 'pine_dead_b', (i - 2) * 5, spread(b, 1), i, b.rand(.8, 1.1), 0, spread(b, .07), spread(b, .07)); } else for (let i = 0; i < 3; i++) deadTree(f, -fu * 2 + spread(b, 12), -fv + spread(b, 14), 1.1, 'orchard_a');
      brush(f, 7, 6, ['bush', 'bush', 'branches', 'rock_a', 'bush']); f.pyre(b.rand(-40, 40), b.rand(-40, 40));
    }
  };
  const b0 = y => y.b.rand(-12, 12);
  // Seen once and told of afterwards.
  // Where tree_c's boughs have nothing under them: a rope can be tied there ([x, height, z] in its own metres).
  const BOUGHS = [[1.61, 6.57, -.07], [4.66, 7.21, .67], [-4.88, 7.57, 1.23], [3.45, 7.8, .8], [-4.07, 8.15, .6], [4.21, 8.52, 1.96], [2.1, 8.53, -1.54], [3.57, 8.59, -2.41], [-3.48, 8.72, -2.18], [-2.39, 8.9, -1.55], [3.5, 8.93, -3.58], [2.14, 9.18, -3.61], [-2.74, 9.67, -.1], [-4.04, 10.11, -1.11], [1.29, 10.15, -1.18], [3.61, 10.53, -.59]];
  const NECRO_RARE = {
    // Every statue in the parish has walked here and stands in a ring, heads down, about one small open coffin.
    wake(y) {
      const f = y.mid, b = y.b; f.paint('grass', 0, 0, 40, .5, .5); f.paint('tall', 0, 0, 44, 0, .3); f.paint('soil', 0, 0, 9, .85, .5);
      f.add('coffin_open', 0, 0, .3, .8); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3; candles(f, Math.sin(a) * 1.9, Math.cos(a) * 1.9); } f.prize(1.4, -1.2);
      for (const [r, n, p] of [[7.5, 8, 'mourner'], [12, 13, 'mourner'], [17, 9, 'mourning_angel'], [23, 10, 'angel']]) for (let i = 0; i < n; i++) { const a = (i + r * .37) / n * TAU; if (b.chance(.08)) continue; f.set(p, Math.sin(a) * r, Math.cos(a) * r, a + PI + spread(b, .1), b.rand(.95, 1.1), 0, .05, 0, 1); f.dead(Math.sin(a + .16) * (r + 2.6), Math.cos(a + .16) * (r + 2.6)); }
      f.keep(0, 0, 34);
    },
    // One tree carries all of them.
    hung(y) {
      const b = y.b, m = y.mid; let a = PI; for (const q of [PI, 2.5, -2.5, 1.9, -1.9, 1.3, -1.3]) if (y.open(m.X(Math.sin(q) * 13, Math.cos(q) * 13), m.Z(Math.sin(q) * 13, Math.cos(q) * 13), 3.4)) { a = q; break; }
      // (its own frame, never mirrored: the ropes must be tied where its boughs are)
      const f = new Frame(y, m.X(Math.sin(a) * 13, Math.cos(a) * 13), m.Z(Math.sin(a) * 13, Math.cos(a) * 13), b.rnd() * TAU), big = 1.75;
      f.paint('grass', 0, 0, 20, .2, .5); f.paint('soil', 0, 0, 16, .7, .6); f.paint('tall', 0, 0, 40, .1, .4);
      f.add('tree_c', 0, 0, 0, big); f.add('roots', 1.9, .8, .4, 1.1);
      for (const [u, h, v] of BOUGHS) f.add('shroud_hung', u * big, v * big, b.rnd() * TAU, b.rand(1.2, 1.4), h * big - .1);
      for (let i = 0; i < 6; i++) { const q = i / 6 * TAU; lantern(f, Math.sin(q) * 6.5, Math.cos(q) * 6.5); } f.prize(-3, 2.4);
      for (let i = 0; i < 40; i++) { const q = i * 2.4 + .7, r = 12 + Math.sqrt(i) * 5; f.set('mound', Math.sin(q) * r, Math.cos(q) * r, q, b.rand(.9, 1.1), -b.rnd() * .1); f.dead(Math.sin(q) * r, Math.cos(q) * r); } f.keep(0, 0, 26);
    },
    // An audience: every slab and statue in ranks before a blank stone the height of a house.
    audience(y) {
      const f = y.mid, b = y.b; f.paint('grass', 0, 0, 40, .4, .4); f.paint('tall', 0, 0, 44, 0, .3);
      f.add('menhir_c', 0, -7, 0, 1.35); f.paint('soil', 0, -5, 9, .9, .5); for (const s of [-1, 1]) candles(f, s * 1.2, -4.6); f.prize(0, -3);
      for (let j = 0; j < 7; j++) for (let i = 0; i < 14; i++) { const u = (i - 6.5) * 2.9 + (i > 6 ? 3 : -3), v = 5 + j * 5.6; if (b.chance(.05)) continue; f.set((i * 7 + j * 3) % 5 === 0 ? 'mourner' : 'slab_b', u, v, PI, 1.02); if (i % 3 === 0) f.dead(u + 1.5, v + 2.8); }
      f.keep(0, 10, 30);
    }
  };
  country('necropolis', 1100, {
    name: 'The Necropolis', ground: { dry: .45, wet: .12, grass: .85, tall: .28, soil: .1, burnt: 0 }, graves: 16,
    before(y) {
      const b = y.b; y.ruin = ease(noise((b.x0 + HALF) / 260, (b.z0 + HALF) / 260, 1120, b.seed) * 1.5 - .25);
      // (the masons of a parish: two workshops to a district, so its stones are cousins)
      const shop = Math.floor(noise((b.x0 + HALF) / 420, (b.z0 + HALF) / 420, 1125, b.seed) * 7.99); y.masons = [MASONS[shop & 3], MASONS[(shop + 1 + (shop >> 2)) & 3]]; y.grand = GRAND[Math.floor(b.rnd() * 4)];
      ways(y, .6);
      // Along the roads: railings in runs with wide openings, stones that face the traveller, a line of dead pines, a lamp that still burns.
      verges(y, 2.7, 3, (f, i, side, roll) => {
        const run = Math.floor(i / 12), j = i - run * 12, kind = roll(run, 1121);
        if (kind < .46) {
          if (j < 9) { if (b.rnd() > .1) f.set(b.chance(.14) ? 'iron_fence_broken' : 'iron_fence', 0, 0, 0, 1, 0, spread(b, .08), 0, 1); if (j % 3 === 0) f.add('iron_post', -1.5, 0, 0, 1, 0, 0, spread(b, .05)); }
          else if (j === 9) f.set(kind < .2 ? 'gargoyle' : 'iron_post', -1.2, .1, 0, 1.1); else if (j === 11) f.set(kind < .2 ? 'gargoyle' : 'iron_post', 1.2, .1, 0, 1.1); else if (j === 10) f.keep(0, 0, 4.4);
        } else if (kind < .66) { if (j < 9 && b.rnd() > .16) stone(f, y.masons[run & 1][Math.floor(b.rnd() * 4)], spread(b, .4), -.6 + spread(b, .3), 0, .5, 0); }
        else if (kind < .84) { if (j % 4 === 1) f.set('pine_dead_' + 'abc'[Math.floor(b.rnd() * 3)], 0, -1.4, b.rnd() * TAU, b.rand(.7, .95), 0, spread(b, .07), spread(b, .07), 1); }
        else if (j === 3 && f.set('lamp_post', 0, .6, -PI / 2, 1, 0, spread(b, .06), spread(b, .06))) f.lamp(0, 4.05, 1.1, 0, 1.5);
      });
    },
    after(y) {
      // The ways: those who wanted to be passed by. Stones that face them, a hedge of iron, trees in pairs, or nobody.
      const kinds = y.masons[0], theme = [0, 1, 2, 3, 4, 5, 6, 7].map(() => y.b.rnd() * (1.5 - y.full * .5));
      wayside(y, 4.5, 2.7, (f, i, q) => {
        const b = y.b, t = theme[q], run = i >> 3, j = i & 7;
        if (t < .34) { if (b.rnd() > .2) { if (j === 3 && run & 1) monument(f, 0, 0, 0, y.ruin); else stone(f, b.pick(kinds), spread(b, .3), spread(b, .3), 0, y.ruin * .8, .1); } }
        else if (t < .56) { if (j < 6 && b.rnd() > .14) f.set(b.chance(.2) ? 'iron_fence_broken' : 'iron_fence', 0, .7, spread(b, .04), 1, 0, spread(b, .1), 0, 1); }
        else if (t < .74) { if (i % 4 === 1) deadTree(f, 0, -.8, 1.05, q & 1 ? 'tree_a' : 'tree_b'); }
        else if (t < .92) { if (i % 3 === 1) monument(f, 0, 0, 0, y.ruin); }
      });
      // The old yards. Some are fenced from their neighbour, some have a tree, many are only grass.
      const b = y.b;
      patches(y, 1150, 37, 2.7, Math.max(30, 170 + 110 * y.full - y.count), p => { p.a = Math.floor(p.roll(3) * 4) * PI / 2 + (p.roll(4) - .5) * 1.1; p.kinds = y.masons[p.roll(5) < .7 ? 0 : 1]; p.ruin = p.roll(6); p.du = 2.35 + p.roll(7) * .5; p.dv = 4.8 + p.roll(8) * 1.6; return p.roll(2) < .1 + p.full * .7; },
        (f, p, i, j) => {
          if (i === 0 && j === 0 && p.roll(9) < .4) { deadTree(f, 0, 1.4, 1.25); return; }
          if ((i * 5 + j * 3 + Math.floor(p.roll(10) * 11)) % 17 === 0) { monument(f, 0, 0, 0, p.ruin); return; }
          if (b.rnd() < .08 + p.ruin * .26 || i % 9 === 4) return;
          stone(f, p.kinds[Math.floor(b.rnd() * 4)], spread(b, .1 + p.ruin), spread(b, .1 + p.ruin * 1.2), 0, p.ruin * .9, .22);
        },
        (f, p, q) => {
          if (p.roll(20) > .42) return;
          for (let i = -4; i < 4; i++) { const u = (i + .5) * 3; if (i === 0 || b.chance(.12)) continue; const x = f.X(u, 0), z = f.Z(u, 0); if (Math.abs(Math.hypot(x - p.x, z - p.z) - Math.hypot(x - q.x, z - q.z)) > 1) continue; f.set(b.chance(.2) ? 'iron_fence_broken' : 'iron_fence', u, 0, 0, 1, -.05, spread(b, .12), 0, 1.2); if (i === -4 || i === 1) f.set('iron_post', u - 1.5, 0, 0, 1, 0, 0, spread(b, .1), .2); }
        });
      litter(y, 124, ['bush', 'branches', 'bush', 'rock_b', 'scree']);
    },
    plans: [['plots', .2, 1.6, NECRO.plots], ['rows', .1, 1.3, NECRO.rows], ['street', .1, .9, NECRO.street], ['procession', .3, .9, NECRO.procession], ['paupers', .7, .7, NECRO.paupers],
      ['sunken', .8, .5, NECRO.sunken], ['round', .5, .6, NECRO.round], ['kirk', .7, .8, NECRO.kirk], ['meadow', 3.4, .1, NECRO.meadow, 'empty']],
    rare: [['wake', NECRO_RARE.wake], ['hung', NECRO_RARE.hung], ['audience', NECRO_RARE.audience]]
  });

  /* ---------------------------------------------------------------- the war stones */
  // The dead of one war, in the order they were given: a stone every four metres, a rank every thirteen, facing south, the
  // same grid from one end of the country to the other. What frightens is the number, so nothing leans here unless the
  // ground moved. (RANK is half the way from one rank to the next: where the stones stand close, a rank fills the gap.)
  const FILE = 4, RANK = 6.4, TALL = 1.36;
  // Where order breaks: 0 nearly everywhere, 1 in a few slow patches.
  const unrest = (x, z, seed) => ease((noise(x / 90, z / 90, 1220, seed) - .63) / .16);
  const LAWN = 0, SET = 1, CLOSE = 2, COUNTRY = -1;
  // How the field lies here, by squares of 64 m: 2 every rank, 1 every other, 0 lawn. It fills and empties over some five hundred metres.
  function section(x, z, seed) {
    const i = Math.floor(x / 64), j = Math.floor(z / 64), k = fullness((i + .5) * 64, (j + .5) * 64, 1200, seed) + (hash(i, j, 1210, seed) - .5) * .3;
    return k > .46 ? 2 : k > .2 ? 1 : 0;
  }
  // Lays the ranks through the block: has(u, v) says how (one of the four above; default: as the country lies). They were set
  // out once, for ever: every block agrees with its neighbour to the millimetre. Here and there a file is left out, for a
  // ride that runs to the horizon; every five hundred metres two ranks go through everything. When a block comes to more
  // than `most`, one of its four squares keeps every other rank, then the next.
  function ranks(y, has, most = 330) {
    const b = y.b, f = y.flat, s = b.seed, i0 = Math.ceil(b.x0 / FILE - .5), j0 = Math.ceil(b.z0 / RANK - .5), all = [], n = [0, 0, 0, 0, 0], thin = [0, 0, 0, 0, 0];
    const kind = [0, 1, 2, 3].map(q => section(b.x0 + 32 + (q & 1) * 64, b.z0 + 32 + (q >> 1) * 64, s));
    for (let j = j0; (j + .5) * RANK < b.z0 + SIDE; j++) {
      const lz = (j + .5) * RANK - b.z0, always = (((j % 80) + 80) % 80) >> 1 === 19, odd = j & 1;
      for (let i = i0; (i + .5) * FILE < b.x0 + SIDE; i++) {
        const lx = (i + .5) * FILE - b.x0; let q = 4;
        if (!always) {
          const a = has ? has(lx - HALF, lz - HALF) : COUNTRY; if (a === LAWN || a !== CLOSE && odd) continue;
          if (a === COUNTRY) { q = (lx > 64 ? 1 : 0) + (lz > 64 ? 2 : 0); if (kind[q] === 0 || kind[q] === 1 && j & 2) continue; }
        }
        if (((i % 48) + 48) % 48 === 7 || !y.open(lx, lz, .5)) continue;
        all.push(i, j, q); n[q]++;
      }
    }
    for (let sum = n[0] + n[1] + n[2] + n[3] + n[4]; sum > most;) {
      let q = -1; for (let i = 0; i < 4; i++) if (n[i] > 0 && (q < 0 || n[i] > n[q])) q = i; if (q < 0) break;
      const cut = kind[q] === 2 && !thin[q] ? n[q] / 2 : n[q]; thin[q] = cut < n[q] ? 1 : 2; n[q] -= cut; sum -= cut;
    }
    let row = null, from = 0, to = 0; const done = () => { if (row !== null) bed(f, from, to, row); row = null; };
    for (let k = 0; k < all.length; k += 3) {
      const i = all[k], j = all[k + 1], t0 = thin[all[k + 2]]; if (t0 === 2 || t0 === 1 && j & 2) continue;
      const x = (i + .5) * FILE, z = (j + .5) * RANK, u = x - b.x0 - HALF, v = z - b.z0 - HALF, t = unrest(x, z, s), q = hash(i, j, 1212, s);
      if (t > .02 && q < t * .62) { if (q < t * .36) f.set('war_stone_fallen', u + (q - .1) * 3, v + .8, q * 20, TALL, 0, 0, 0, .3); continue; }
      if (!f.set('war_stone', u, v, t * (q - .5) * 1.2, TALL, -t * q * .3, t * (hash(i, j, 1213, s) - .5) * .8, t * (q - .6) * .7, .35)) continue;
      if (row !== v || u - to > FILE * 1.5) { done(); row = v; from = u; } to = u; if ((i * 7 + j * 5) % 11 === 0) f.dead(u, v + 2.6);
    }
    done();
  }
  // The strip of dug earth each rank stands in.
  function bed(f, u0, u1, v) { f.strip('soil', u0 - 2, v + .3, u1 + 2, v + .3, .95, .75, .5); f.strip('grass', u0 - 2, v + .3, u1 + 2, v + .3, .9, .25, .5); }
  // A shell hole: wet at the bottom, burnt round the lip, what stood there lying about it.
  function crater(f, u, v, r) {
    const b = f.b; if (!f.b.free(f.X(u, v), f.Z(u, v), r, .5)) return;
    f.paint('soil', u, v, r * 1.5, .95, .5); f.paint('grass', u, v, r * 1.35, 0, .4); f.paint('burnt', u, v, r * 1.25, .75, .6); f.paint('wet', u, v, r * .7, 1, .4);
    for (let i = 0, n = Math.round(r * 1.5); i < n; i++) { const a = (i + b.rnd() * .7) / n * TAU; f.set(b.pick(['scree', 'mound', 'rock_b', 'scree']), u + Math.sin(a) * r * 1.02, v + Math.cos(a) * r * 1.02, a + PI / 2, b.rand(.8, 1.4), 0, spread(b, .2), 0, .3); }
    for (let i = 0; i < 3; i++) { const a = b.rnd() * TAU, d = r * b.rand(1.2, 1.8); f.set('war_stone_fallen', u + Math.sin(a) * d, v + Math.cos(a) * d, a, TALL, 0, spread(b, .2), 0, .3); }
    f.keep(u, v, r * .8); f.dead(u + r * .5, v);
  }
  // The line that was dug straight through the ranks, corner after corner, from one end of the country to the other. Both
  // sides kept to it. (Every forty metres it has fallen in, and one can cross.)
  function trench(y) {
    const b = y.b, s = b.seed;
    lines(y, 'x', 1230, 610, 60, 4.05, (f, i, k) => {
      if (hash(i >> 5, k, 1231, s) > .72) return;
      const j = ((i % 10) + 10) % 10, off = [-2.6, -2.6, -2.6, 0, 2.6, 2.6, 2.6, 2.6, 0, -2.6][j], turn = j === 3 ? -.9 : j === 8 ? .9 : 0;
      f.paint('soil', 0, off + 2.6, 4, .95, .5); f.paint('grass', 0, off + 1.6, 4.4, 0, .4); f.paint('burnt', 0, off, 5, .45, .8); f.paint('wet', 0, off + 2.8, 2, .9, .6);
      if (j === 5 || j === 6) { f.keep(0, off, 3); f.dead(0, off + 3); return; }
      f.set(hash(i, k, 1232, s) < .22 ? 'field_wall_broken' : 'field_wall', 0, off, turn, 1, -hash(i, k, 1233, s) * .2, 0, spread(b, .06), 1);
      const q = hash(i, k, 1234, s); if (q < .1) f.set('crate', .6, off + 2.2, q * 60); else if (q < .18) f.set('barrel', -.4, off + 2, 0); else if (q < .27) f.set('shroud', 0, off + 2.6, PI / 2 + q); else if (q < .32) f.set('coffin', 0, off + 3, PI / 2); else if (q < .4) f.set('mooring_post', 0, off - 7, 0, .9, 0, (q - .36) * 9, .3);
      else if (q < .43) f.put('snag', 1, off - 9, q * 90, .9, 0, .2, .12); if (j === 1) f.keep(0, off + 3, 1.6);
    });
  }
  // A breastwork: field walls end to end like sandbags, with a way through every so often.
  function breastwork(f, pts, gone = .14) {
    const b = f.b; for (let q = 1; q < pts.length; q++) {
      const [u0, v0] = pts[q - 1], [u1, v1] = pts[q], len = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.floor(len / 4)), a = Math.atan2(-(v1 - v0), u1 - u0);
      for (let i = 0; i < n; i++) if (b.rnd() > gone) f.set(b.chance(.24) ? 'field_wall_broken' : 'field_wall', u0 + (u1 - u0) * (i + .5) / n, v0 + (v1 - v0) * (i + .5) / n, a + spread(b, .06), 1, -b.rnd() * .15, 0, spread(b, .05), 1);
    }
  }
  // Coffins that came back by cart and were never put down: stacks in a line, a few with the lid off.
  function waiting(f, n, step = 2.6) { const b = f.b; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * step, k = b.rnd(); f.set(k < .62 ? 'coffin_stack' : k < .86 ? 'coffin' : 'coffin_open', u, spread(b, .3), spread(b, .12), 1, 0, 0, 0, .8); } }

  const WAR = {
    // The full field, and in the middle of it one great tree nobody dared cut: the ranks go right up to its trunk and on.
    lonetree(y) {
      const f = y.flat.at(y.hub.u * .6, y.hub.v * .6), b = y.b; f.put('tree_c', 0, 0, b.rnd() * TAU, 1.6); f.paint('soil', 0, 0, 5, .7, .8); f.set('bench', 1.4, 3.4, 0); f.prize(-2, 3); if (b.chance(.5)) candles(f, .8, 1.8);
      const hu = y.hub.u * .6, hv = y.hub.v * .6; ranks(y, (u, v) => { const d = Math.abs(u - hu), e = Math.abs(v - hv); return d < 27 && e < 20 ? d > 2.6 ? CLOSE : LAWN : SET; }, 350);
    },
    // Shelled after they were buried. The ranks go up to the holes and take up again behind them.
    shelled(y, k) {
      const f = y.flat, b = y.b, n = 5 + Math.floor(b.rnd() * 5), cu = y.hub.u, cv = y.hub.v;
      crater(f, cu, cv, 7.5); for (let i = 0; i < n; i++) { const a = b.rnd() * TAU, d = 14 + b.rnd() * 34; crater(f, cu + Math.sin(a) * d, cv + Math.cos(a) * d, b.rand(2.4, 5)); }
      f.put('coffin_open', cu + 5, cv + 7, 1, 1, 0, .1, .1); f.put('coffin', cu - 7, cv + 5, 2.2, 1, 0, .25, 0); f.put('shroud', cu + 2, cv + 9, .6); f.prize(cu + 3.4, cv + 6);
      for (let i = 0; i < 4; i++) f.put('snag', cu + b.rand(-46, 46), cv + b.rand(-46, 46), b.rnd() * TAU, b.rand(.7, 1.1), 0, spread(b, .2), spread(b, .2));
      ranks(y, (u, v) => Math.abs(u - cu) < 44 && Math.abs(v - cv) < 38 ? SET : COUNTRY, 280); f.pyre(cu + b.pick([-1, 1]) * 24, cv + 20);
    },
    // Nothing but the number. Only when one has walked for a while does one see the single thing that is not as it should be.
    ranks(y, k) {
      const f = y.flat, b = y.b, what = Math.floor(b.rnd() * 5), u = (Math.round((b.x0 + HALF + y.hub.u) / FILE) + .5) * FILE - b.x0 - HALF, v = (Math.round((b.z0 + HALF + y.hub.v) / RANK / 2) * 2 + .5) * RANK - b.z0 - HALF;
      if (what === 0) f.set('war_stone', u, v, PI, TALL);                          // one that faces the other way
      else if (what === 1) { f.set('pit', u, v + 1.4, 0, .9); f.paint('soil', u, v + 1.4, 2.6, 1, .5); f.set('war_stone_fallen', u + 1.2, v - 1, .7, TALL, 0, 0, 0, .1); f.dead(u - 1.8, v + 3); }
      else if (what === 2) { f.set('mourner', u, v, 0, 1.1); f.keep(u, v, 1.6); }   // one that has come up in the file as if it had always stood there
      else if (what === 3) { f.set('bench', u + 1.6, v + 3.4, PI - .1); f.set('shroud', u + .2, v + 1.6, .1, 1, 0, 0, 0, .2); candles(f, u + .9, v + .9); }
      else { f.set('war_stone', u, v, 0, TALL); lantern(f, u + .8, v + .8, 1); }    // one lantern, and it burns red
      f.prize(u + 2, v + 2); ranks(y, () => SET, 345);
    },
    // The next field is ready: graves dug in the same exact ranks, coffins stacked beside them, the stones in a heap. They
    // had come this far (some way from one side to the other) when they stopped.
    unburied(y, k) {
      const f = y.flat, b = y.b, hu = y.hub.u, hv = y.hub.v, s = hu > 0 ? -1 : 1, wide = b.rand(15, 25), deep = b.rand(12, 21), a = Math.floor(b.rnd() * 4) * PI / 2, du = Math.sin(a), dv = Math.cos(a), got = b.rand(-.7, .4) * (Math.abs(du) > .5 ? wide : deep);
      f.paint('dry', hu, hv, wide + 14, .8, .5); f.paint('tall', hu, hv, wide + 24, 0, .4);
      for (let j = Math.ceil(b.z0 / RANK - .5); (j + .5) * RANK < b.z0 + SIDE; j++) for (let i = Math.ceil(b.x0 / FILE - .5); (i + .5) * FILE < b.x0 + SIDE; i++) {
        const u = (i + .5) * FILE - b.x0 - HALF, v = (j + .5) * RANK - b.z0 - HALF + 1.6; if (Math.abs(u - hu) > wide || Math.abs(v - hv) > deep) continue;
        const far = (u - hu) * du + (v - hv) * dv + spread(b, 5); if (far < got - 3) { f.set('mound', u, v, 0, 1); f.dead(u, v); } else if (far < got + 14) { f.set('pit', u, v, 0, 1); f.paint('soil', u, v, 2, .9, .5); if (b.chance(.3)) f.dead(u + 2, v + 2.6); }
      }
      for (let q = 0, n = 2 + Math.floor(b.rnd() * 2); q < n; q++) waiting(f.at(hu + s * (wide + 7), hv - 14 + q * 12, PI / 2), 4); f.put('cart', hu + s * (wide + 12), hv + 14, .3) && f.add('coffin_stack', hu + s * (wide + 12), hv + 13.6, .3, .8, 1.05);
      const h = f.at(hu - s * (wide + 6), hv + 6); for (let i = 0; i < 14; i++) h.add('war_stone_fallen', (i % 4) * .7 - 1 + spread(b, .1), (i >> 2) % 2 * 1.25 + spread(b, .1), spread(b, .25), TALL, (i >> 3) * .19); h.keep(0, .5, 2); h.prize(2.6, .5); lightPost(f, hu + s * (wide + 3), hv + 3);
      ranks(y, (u, v) => Math.abs(u - hu) < wide + 4 && Math.abs(v - hv) < deep + 4 ? LAWN : COUNTRY, 262);
    },
    // Where the burial party lived, and left in a hurry: tents along a trodden street, the lorry with its doors open, coffins
    // for a week. The fire is still warm.
    camp(y, k) {
      const f = y.mid, b = y.b; f.strip('track', 0, -22, 0, 34, 5, .7, .6); f.strip('grass', 0, -22, 0, 34, 9, .3, .5); f.paint('soil', 0, 4, 9, .6, .6);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) if (b.rnd() > .16) { const v = -16 + i * 14 + spread(b, 1.5), g = f.at(s * 11.5, v, -s * PI / 2 + spread(b, .14)); if (g.put('army_tent', 0, 0, 0, 1) && b.chance(.5)) { g.lamp(0, 1.6, 0, 0, 1.4); g.set('shroud', b.rand(-1.2, 1.2), -1, 0, 1, 0, 0, 0, .2); } g.set(b.pick(['crate', 'barrel', 'crate']), 4.6, 3, b.rnd(), 1); g.dead(0, 6); }
      f.put('lorry', b.pick([-3.4, 3.4]), 30, PI + spread(b, .3), 1); f.pyre(0, 4); for (const s of [-1, 1]) f.set('bench', s * 4.4, 4, -s * PI / 2, 1); f.prize(-3.6, 7.4);
      waiting(f.at(20, 27, .2), 5); waiting(f.at(20, 32, .1), 4); const h = f.at(-19, 28, .3); for (let i = 0; i < 12; i++) h.add('war_stone_fallen', (i % 4) * .7 - 1, 0, spread(b, .12), TALL, (i >> 2) * .19); h.keep(0, 0, 1.8);
      for (let i = 0; i < 8; i++) f.put(b.pick(['crate', 'barrel', 'coffin', 'crate']), spread(b, 24), b.rand(-24, 36), b.rnd() * TAU, 1); lightPost(f, 5.4, 20); lightPost(f, -5.4, -8);
      f.keep(0, 6, 26); ranks(y, null, 275);
    },
    // Not squares: arcs, rank behind rank, all of them facing one small stage. Whoever stands on it is looked at.
    theatre(y, k) {
      const f = y.mid, b = y.b; f.paint('soil', 0, 0, 7, .8, .5); f.paint('grass', 0, 0, 6, .1, .5); f.paint('track', 0, 0, 4, .6, .7);
      f.add(b.pick(['obelisk', 'sarcophagus', 'mourning_angel']), 0, -3, 0, 1.25); candles(f, 0, -.6); f.prize(1.8, -.4); f.keep(0, 0, 8);
      for (let r = 13, n = 0; r < 42; r += 5.4, n++) { const m = Math.floor(r * 2.5 / 2.75); f.dead(0, r + 3); for (let i = 0; i <= m; i++) { const a = (i / m - .5) * 2.5; if (Math.abs(a) < 3 / r) continue; f.set('war_stone', Math.sin(a) * r, Math.cos(a) * r, a + PI, TALL); if (i % 9 === 4) f.dead(Math.sin(a) * (r - 2.6), Math.cos(a) * (r - 2.6)); } }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) f.put('pine_dead_a', s * (17 + i * 9), -9 - i * 2, b.rnd() * TAU, b.rand(.9, 1.1), 0, spread(b, .05), spread(b, .05));
      ranks(y, (u, v) => Math.hypot(u - y.hub.u, v - y.hub.v) < 46 ? LAWN : COUNTRY, 215);
    },
    // Lawn, mown and measured. A peg for every grave to come, a heap of blank stones; one has been set already.
    pegs(y, k) {
      const f = y.flat, b = y.b, hu = y.hub.u, hv = y.hub.v; f.paint('tall', 0, 0, 80, 0, .3); f.paint('grass', 0, 0, 80, .62, .3);
      for (let j = Math.ceil(b.z0 / RANK - .5); (j + .5) * RANK < b.z0 + SIDE; j++) for (let i = Math.ceil(b.x0 / FILE - .5); (i + .5) * FILE < b.x0 + SIDE; i++) {
        const u = (i + .5) * FILE - b.x0 - HALF, v = (j + .5) * RANK - b.z0 - HALF; if (Math.abs(u - hu) > 22 || Math.abs(v - hv) > 19) continue;
        if (Math.abs(u - hu) <= FILE / 2 && Math.abs(v - hv) <= RANK / 2) { f.set('war_stone', u, v, 0, TALL); candles(f, u + .5, v + .6); f.set('mound', u, v + 1.9, 0, 1); f.paint('soil', u, v + 1.6, 2, .9, .5); f.prize(u + 1.6, v + 1.4); }
        else f.set('mooring_post', u, v, 0, .34, 0, spread(b, .1), spread(b, .1), .3);
        if ((i + j) % 4 === 0) f.dead(u + 1, v + 3);
      }
      for (const [du, dv, q] of [[33, 6, 0], [30, -14, 1]]) { const h = f.at(hu > 0 ? hu - du : hu + du, hv + dv, spread(b, .5)); for (let i = 0; i < 12; i++) h.add('war_stone_fallen', (i % 4) * .7 - 1, 0, spread(b, .12), TALL, (i >> 2) * .19); h.keep(0, 0, 1.8); if (!q) h.put('cart', -3.6, 1.4, .2); }
      ranks(y, (u, v) => Math.abs(u - hu) < 26 && Math.abs(v - hv) < 22 ? LAWN : COUNTRY, 268);
    },
    // Something to stand before: a great blank altar at the end of a mown ride, dark pines, a wall with an opening.
    remembrance(y, k) {
      const f = y.mid, b = y.b; for (let i = 0; i < 3; i++) f.strip('soil', -5 + i * 5, -8, -5 + i * 5, -2, 2.6, .5, .4); f.strip('tall', 0, -8, 0, 62, 13, 0, .3); f.strip('grass', 0, 0, 0, 60, 8, .5, .4);
      f.add('sarcophagus', 0, -8, PI / 2, 2.3); for (const s of [-1, 1]) { f.set('mourner', s * 5.4, -7, -s * .5, 1.35); candles(f, s * 1.2, -5.2); } f.prize(0, -4.4); f.keep(0, -4, 5);
      breastwork(f, [[-19, -14], [-3.4, -14]], .06); breastwork(f, [[3.4, -14], [19, -14]], .06); breastwork(f, [[-19, -13], [-19, 4]], .1); breastwork(f, [[19, -13], [19, 4]], .1);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) f.set(b.pick(['pine_dead_a', 'pine_dead_b']), s * 10.5, 8 + i * 11, b.rnd() * TAU, b.rand(.9, 1.1), 0, spread(b, .05), spread(b, .05), 1);
      ranks(y, (u, v) => { const x = u - y.hub.u, z = v - y.hub.v, q = x * f.n + z * f.c, p = Math.abs(x * f.c - z * f.n); return p < 13 && q > -16 || p < 22 && q > -17 && q < 8 ? LAWN : COUNTRY; }, 290);
    },
    // Nothing but lawn, and what the sections and the long ranks leave: here one hears one's own steps.
    lawn(y, k) {
      const f = y.mid, b = y.b; f.paint('tall', 0, 0, 70, .5, .6); f.paint('dry', b.rand(-20, 20), b.rand(-20, 20), 46, .8, .7);
      const what = Math.floor(b.rnd() * 5); if (what === 0) { f.put('snag', 0, 0, b.rnd() * TAU, 1.3); f.put('bench', 3, 2, 0); f.prize(3, 4); } else if (what === 1) { f.put('car', 0, 0, b.rnd() * TAU, 1); f.put('coffin', 3.4, 1, .3); f.put('coffin_open', 3.2, 4.2, .1); f.prize(-2.4, 2); f.paint('burnt', 0, 0, 5, .6, .7); }
      else if (what === 3) { for (let i = 0; i < 6; i++) f.set('bench', (i % 3 - 1) * 2.6, i > 2 ? 2.4 : 0, PI, 1); f.dead(0, -5); f.prize(0, -3); }   // benches in two rows, before an empty lawn
      else if (what === 4) { for (let i = 0; i < 3; i++) { f.set('pit', (i - 1) * 3.2, 0, 0, 1); f.paint('soil', (i - 1) * 3.2, 0, 2.4, 1, .5); } f.set('mourner', 0, -4.4, 0, 1.15); f.set('coffin_open', 6.4, 1, .3); f.prize(5, 3); }
      else { waiting(f, 5); f.put('lantern', 0, 2.4); f.lamp(0, .32, 2.4, 0, .8); f.prize(2, 3); }
      brush(f, 3, 5, ['bush', 'rock_b', 'branches', 'bush']); ranks(y, (u, v) => Math.hypot(u - y.hub.u, v - y.hub.v) < 20 ? LAWN : COUNTRY, 300);
    }
  };
  const WAR_RARE = {
    // Every grave of the field is open, every stone lies away from it, and all of it in perfect order.
    risen(y) {
      const f = y.flat, b = y.b, hu = y.hub.u * .5, hv = y.hub.v * .5; f.paint('grass', hu, hv, 60, .35, .4); f.paint('soil', hu, hv, 54, .35, .5); let n = 0;
      for (let j = Math.ceil(b.z0 / RANK - .5); (j + .5) * RANK < b.z0 + SIDE; j++) for (let i = Math.ceil(b.x0 / FILE - .5); (i + .5) * FILE < b.x0 + SIDE; i++) {
        const u = (i + .5) * FILE - b.x0 - HALF, v = (j + .5) * RANK - b.z0 - HALF; if (Math.abs(u - hu) > 32 || Math.abs(v - hv) > 26) continue;
        f.set('war_stone_fallen', u, v - 1.1, 0, TALL, 0, 0, 0, .3); if ((i + j) % 2 === 0) { f.set('pit', u, v + 1.4, 0, .84, 0, 0, 0, .3); f.paint('soil', u, v + 1.4, 1.6, 1, .5); } else f.paint('soil', u, v + 1.4, 1.2, .9, .5); if (n++ % 7 === 0) f.dead(u + 1.3, v + 3.4);
      }
      candles(f, hu, hv + 3); f.prize(hu + 1, hv + 3.6); ranks(y, (u, v) => Math.abs(u - hu) < 33 && Math.abs(v - hv) < 29 ? LAWN : SET, 366 - y.count);
    },
    // Halfway down the field the stones stop and people of stone begin, rank for rank, file for file.
    parade(y) {
      const f = y.flat, b = y.b, hu = y.hub.u, k = Math.round(y.hub.u / FILE) * FILE; let n = 0; f.lamp(k, 1.4, 0, 2, 1.4);
      for (let j = Math.ceil(b.z0 / RANK - .5); (j + .5) * RANK < b.z0 + SIDE; j++) for (let i = Math.ceil(b.x0 / FILE - .5); (i + .5) * FILE < b.x0 + SIDE; i++) {
        const u = (i + .5) * FILE - b.x0 - HALF, v = (j + .5) * RANK - b.z0 - HALF; if (Math.abs(v) > 40 || Math.abs(u - hu) > 46 || Math.abs(u - hu) < 3) continue;
        if (u < hu) f.set('war_stone', u, v, 0, TALL); else f.set('mourner', u, v, 0, 1.05, 0, .04, 0, .6); if (n++ % 9 === 0) f.dead(u + 1.2, v + 3);
      }
      f.prize(hu, 3); ranks(y, (u, v) => Math.abs(v) < 41 && Math.abs(u - hu) < 47 ? LAWN : SET, 366 - y.count);
    }
  };
  country('warfield', 1200, {
    name: 'The Field of War Stones', ground: { dry: .3, wet: .08, grass: .95, tall: .05, soil: .04, burnt: 0 }, graves: 16,
    before(y) {
      const b = y.b; hubOf(y, 24); trench(y);
      // Along the roads: the coffins that were never fetched, a low breastwork, kerb stones, all at one distance from the wheel.
      verges(y, 2.6, 4, (f, i, side, roll) => {
        const run = Math.floor(i / 10), j = i - run * 10, kind = roll(run, 1221);
        if (kind < .3) { if (j < 7) { const k = b.rnd(); if (k > .2) f.set(k < .74 ? 'coffin_stack' : k < .9 ? 'coffin' : 'coffin_open', spread(b, .3), 0, PI / 2 + spread(b, .1), 1, 0, 0, 0, .9); } }
        else if (kind < .62) { if (j < 7 && b.rnd() > .1) f.set(b.chance(.2) ? 'field_wall_broken' : 'field_wall', 0, 0, spread(b, .04), 1, -b.rnd() * .1, 0, 0, 1); }
        else if (kind < .9) { f.set('marble', 0, 0, 0, .62, 0, spread(b, .05), spread(b, .05)); }
        else if (j === 4 && f.set('lamp_post', 0, .4, -PI / 2)) f.lamp(0, 4.05, .9, 0, 1.4);
      });
    },
    after(y) { litter(y, 96, ['bush', 'branches', 'rock_b', 'war_stone_fallen'], 6); },
    plans: [['ranks', .1, 3.6, WAR.ranks, 'full'], ['lonetree', .1, 1.2, WAR.lonetree], ['shelled', .6, 1, WAR.shelled], ['unburied', .7, .7, WAR.unburied], ['camp', .7, .7, WAR.camp], ['theatre', .6, .7, WAR.theatre],
      ['pegs', .9, .3, WAR.pegs], ['remembrance', .5, .7, WAR.remembrance], ['lawn', 3.6, .1, WAR.lawn, 'empty']],
    rare: [['risen', WAR_RARE.risen], ['parade', WAR_RARE.parade]]
  });

  /* ---------------------------------------------------------------- the mass graves */
  // White ground: they put lime on everything. Trenches cut by the clock, the dead in rows beside them, clay in heaps, and
  // lanterns nobody has come back to put out.
  // (bare earth painted dry bleaches to lime; what is dug from under it stays dark)
  function lime(f, u, v, r, k = 1) { f.paint('dry', u, v, r * 1.1, k, .4); f.paint('grass', u, v, r * .94, .05, .4); f.paint('soil', u, v, r * .96, .8, .5); f.paint('tall', u, v, r, 0, .4); }
  // A trench fourteen metres long: dug earth down one side, those who go in it next down the other.
  function longPit(f, laid, clay = true) {
    const b = f.b; if (!f.b.free(f.X(0, 0), f.Z(0, 0), 7)) return false;
    f.put('pit_long', 0, 0, spread(b, .03), 1); f.strip('soil', 0, -5.6, 0, 5.6, 2.6, 1, .4); f.strip('grass', 0, -6, 0, 6, 3.4, 0, .4); f.strip('dry', -.7, -5.6, -.7, 5.6, 3.4, .25, .4); f.strip('wet', -.7, -4.4, -.7, 4.4, 2, .5, .6);
    for (let i = 0; i < 5; i++) if (b.rnd() < laid) f.add('shroud', spread(b, .5), -4.8 + i * 2.35, PI / 2 + spread(b, .3), 1, -.08);
    for (let i = 0; i < 7; i++) if (b.rnd() < laid) f.set('shroud', 3.3 + spread(b, .15), -5.4 + i * 1.75, PI / 2 + spread(b, .1), 1, 0, 0, 0, .3);
    if (clay) for (let i = 0; i < 3; i++) f.set('mound', -3.5 + spread(b, .3), -4.4 + i * 4.3, spread(b, .3), b.rand(1.5, 2.1), -.1, 0, 0, .6);
    f.dead(2.2, -7.8); f.dead(5.6, 3); f.dead(-5.4, -3); return true;
  }
  // Rows of the shrouded, heads to the wall that is not there. gap: one place left empty.
  function laidOut(f, across, rows, gap = -1, du = 1.55, dv = 4.6) {
    const b = f.b; for (let j = 0, n = 0; j < rows; j++) for (let i = 0; i < across; i++, n++) {
      const u = (i - (across - 1) / 2) * du, v = (j - (rows - 1) / 2) * dv; if (n === gap) { f.keep(u, v, .6); continue; } if (b.chance(.03)) continue;
      f.set('shroud', u + spread(b, .08), v + spread(b, .12), spread(b, .07), b.rand(.86, 1.06), 0, 0, 0, .2); if (i % 5 === 2) f.dead(u, v + dv / 2);
    }
  }
  // What came out of the ground, in a heap r metres across: many barrowfuls, none of them higher than a man's belt.
  function clayHeap(f, u, v, r) {
    const b = f.b, n = Math.round(r * 2.1), a0 = b.rnd() * TAU; f.paint('soil', u, v, r * 1.7, 1, .5); f.paint('grass', u, v, r * 1.5, 0, .4); f.paint('dry', u, v, r * 1.5, .3, .5); f.paint('wet', u + r, v, r * 1.2, .55, .7);
    for (let i = 0; i < n; i++) { const a = a0 + i * 2.4, d = r * .85 * Math.sqrt(i / n); f.set('mound', u + Math.sin(a) * d, v + Math.cos(a) * d, a + b.rnd(), b.rand(1.5, 2.2) - d * .12, i ? 0 : .12, 0, 0, .02); }
    for (let i = 0; i < 2; i++) { const a = b.rnd() * TAU; f.set('scree', u + Math.sin(a) * r * 1.2, v + Math.cos(a) * r * 1.2, a, 1.2, 0, 0, 0, .1); }
  }

  const PITS = {
    // Trenches side by side, each at another stage: dug, half filled, waiting. Shear-legs stand over the one in work.
    trenches(y, k) {
      const f = y.mid.at(0, -4), b = y.b, n = 2 + Math.round(k * 1.4), work = Math.floor(b.rnd() * n); lime(f, 0, 0, 40);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
        const u = s * (9 + i * 13), far = b.chance(.75);
        longPit(f.at(u, -6 + spread(b, 2), spread(b, .06)), i === work ? .9 : b.rnd() * .7); if (far) longPit(f.at(u + spread(b, 1), 15 + spread(b, 2), spread(b, .06)), b.rnd() * .5);
        if (i === work && s > 0) { f.put('hoist', u, 5, PI / 2, 1.25); lightPost(f, u + 5.2, 2.4); f.prize(u + 4, 5); }
      }
      lightPost(f, -5, -14); lantern(f, 5, 16); f.put('cart', b.pick([-1, 1]) * 6, -17, b.rnd() * TAU); for (let i = 0; i < 4; i++) f.put('barrel', 4.6 + (i % 2) * .8, -17 + (i >> 1) * .8, 0, 1); f.pyre(0, -26); f.pyre(b.pick([-1, 1]) * 44, 30);
    },
    // Everyone who came in on one day, laid out to be counted. One place is empty, and something was dragged from it.
    rows(y, k) {
      const f = y.mid.at(0, -6), b = y.b; lime(f, 0, 0, 34); const rows = 5 + Math.round(k * 2), across = 9, gap = 9 + Math.floor(b.rnd() * across);
      for (const s of [-1, 1]) laidOut(f.at(s * 11, 0), across, rows, s > 0 ? gap : -1);
      const gu = 11 + (gap % across - 4) * 1.55, gv = (1 - (rows - 1) / 2) * 4.6; f.strip('soil', gu, gv, gu + 1, gv - 2.4, .5, 1, .6); f.strip('wet', gu + 1, gv - 2.4, gu + 14, gv - 13, .5, .9, .7); f.prize(gu + 1.2, gv - 2);
      for (const s of [-1, 1]) for (let j = 0; j < rows; j += 2) lantern(f, s * 2.9, (j - (rows - 1) / 2) * 4.6); f.put('lorry', -7, -rows * 2.3 - 9, .2 + PI); f.put('cart', 9, -rows * 2.3 - 8, .5); for (let i = 0; i < 6; i++) f.set('shroud', 5 + i * .7, -rows * 2.3 - 5 + spread(b, 1), spread(b, 1.2), 1, i % 2 * .2, 0, 0, .2);
      longPit(f.at(24, 2), .3); f.pyre(-24, 6);
    },
    // The first pit. They did not lay anyone out then. It is still not covered.
    great(y, k) {
      const f = y.mid.at(0, -10), b = y.b; lime(f, 0, 0, 33); f.paint('soil', 0, 0, 15, 1, .3); f.paint('wet', 0, 0, 12, .9, .4); f.paint('burnt', 0, 0, 13, .5, .5);
      for (let i = 0; i < 16; i++) { const r = i ? 3.1 * Math.sqrt(i) * .82 : 0, a = i * 2.4; f.set('shroud_pile', Math.sin(a) * r, Math.cos(a) * r, a, b.rand(.95, 1.25), -b.rnd() * .2, spread(b, .15), spread(b, .15), .4); }
      for (let i = 0; i < 22; i++) { const a = b.rnd() * TAU, r = b.rand(9, 13); f.set('shroud', Math.sin(a) * r, Math.cos(a) * r, b.rnd() * TAU, 1, 0, spread(b, .15), 0, .3); }
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + .1; if (i % 5 === 4) { f.dead(Math.sin(a) * 17, Math.cos(a) * 17); continue; } f.set('mound', Math.sin(a) * 15.6, Math.cos(a) * 15.6, a + PI / 2, b.rand(1.6, 2.3), -.1, 0, 0, .5); }
      for (const a of [.7, 2.7, 4.9]) { f.put('hoist', Math.sin(a) * 20, Math.cos(a) * 20, a + PI, 1.4); lightPost(f, Math.sin(a + .32) * 19, Math.cos(a + .32) * 19); } f.prize(Math.sin(1.2) * 18, Math.cos(1.2) * 18); f.pyre(26, -14); f.pyre(-25, 12);
      for (let i = 0; i < 5; i++) f.put('barrel', -20 + (i % 3) * .8, -9 + (i > 2 ? .8 : 0), 0, 1);
    },
    // The coffin yard: more were sent than were ever used. Streets of them, stacked higher than one can see over.
    yard(y, k) {
      const f = y.mid.at(0, -4), b = y.b, rows = 4 + Math.round(k); f.paint('grass', 0, 0, 34, .1, .4); f.paint('dry', 0, 0, 36, .9, .5); f.paint('soil', 0, 0, 32, .7, .5);
      for (let j = 0; j < rows; j++) for (let i = 0; i < 17; i++) { const u = (i - 8) * 2.35, v = (j - (rows - 1) / 2) * 9; if (Math.abs(i - 8) < 2 || b.chance(.12 + j * .04)) continue; f.set('coffin_stack', u, v, spread(b, .1), 1, 0, 0, 0, .8); if (b.chance(.42)) f.add('coffin_stack', u + spread(b, .12), v + spread(b, .12), spread(b, .14), 1, 1.52, 0, spread(b, .05)); if (i % 4 === 0) f.dead(u, v + 4.4); }
      const v = -(rows - 1) * 4.5 - 8; f.put('lorry', 0, v + 2, .3); f.put('coffin_open', 3.4, v + 3, .4); for (let i = 0; i < 9; i++) f.set(b.pick(['crate', 'barrel', 'coffin']), -14 + i * 1.7, v - 1, spread(b, .5), 1, 0, 0, 0, .5); lightPost(f, -3, 4.5); lightPost(f, 3, -4.5); f.prize(1.6, 4.5); f.pyre(-24, v - 4); f.pyre(26, 16);
    },
    // Filled, and long ago: barrows in ranks under grass that grows better than it should. A peg at the head of each.
    barrows(y, k) {
      const f = y.mid.at(0, -3), b = y.b; f.paint('dry', 0, 0, 44, .3, .5); f.paint('grass', 0, 0, 42, .9, .5); f.paint('tall', 0, 0, 42, .62, .5);
      for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) { const u = (i - 3.5) * 6.2 + (i > 3 ? 1.4 : -1.4), v = (j - 2) * 11.5; if (b.chance(.1)) continue; for (let q = -1; q <= 1; q++) f.set('mound', u + spread(b, .1), v + q * 2.6, spread(b, .06), b.rand(1.5, 1.75), -.22, 0, 0, .4); f.set('mooring_post', u, v - 5, 0, .6, 0, spread(b, .3), spread(b, .3), .3); if ((i + j) % 2) f.dead(u, v + 4.8); }
      f.set('bench', 0, 6, PI / 2 + .1); candles(f, -.2, 8); f.prize(0, 3.4); deadTree(f, 34, -20, 1.2, 'tree_b');
    },
    // The carts came nose to tail and are standing there yet, each with its load. The first one stopped at the edge.
    column(y, k) {
      const f = y.mid, b = y.b, w = y.ways[0]; lime(f, 0, 0, 22); longPit(f.at(0, -9, PI / 2), .8); f.put('hoist', 6, -9, 0, 1.25); lightPost(f, -4.4, -4); f.prize(3.4, -3.4);
      for (const way of y.ways.slice(0, 2)) for (let s = way === w ? 7 : 20, i = 0; s < way.len - 2; s += 5.7 + b.rnd() * 1.1, i++) {
        const p = way.side(y.flat, s, 1), odd = b.rnd(); if (odd < .07) { p.dead(0, -4); continue; }
        if (odd < .16) { p.set('lorry', 0, -4.6, PI / 2 + spread(b, .1), 1, 0, 0, 0, 1.4); s += 2; continue; }
        const a = PI / 2 + spread(b, .12); if (!p.set('cart', 0, -4.3, a, 1, 0, 0, odd > .93 ? .5 : spread(b, .05), 1.2)) continue;
        const load = b.rnd(); if (load < .4) p.add('coffin', .3, -4.3, a, 1, .92); else if (load < .85) for (let q = 0; q < 3; q++) p.add('shroud', .3 + spread(b, .3), -4.3 + (q - 1) * .5, a + spread(b, .2), 1, .92 + (q === 1 ? .22 : 0));
        if (i % 3 === 1) { p.dead(0, -8); p.set('shroud', 1.6, -6.6, b.rnd() * 3, 1, 0, 0, 0, .3); } if (i % 4 === 2) p.set('lantern', 1.8, -5.8, 0, 1, 0, 0, 0, .3) && p.lamp(1.8, .32, -5.8, 0, .8);
      }
      clayHeap(f, -14, -12, 3); clayHeap(f, 16, -15, 2.6); f.pyre(-20, 12);
    },
    // Clay country: heaps, water standing in the holes between, one lantern a long way off.
    clay(y, k) {
      const f = y.mid, b = y.b; const n = 4 + Math.floor(b.rnd() * 6), what = b.rnd(); f.paint('grass', 0, 0, 70, .22, .5); for (let i = 0; i < n; i++) { const a = i * 2.4 + b.rnd() * 1.4, r = 9 + i * 38 / n; clayHeap(f, Math.sin(a) * r, Math.cos(a) * r, b.rand(2, 3.6)); f.paint('wet', Math.sin(a + .5) * (r + 3), Math.cos(a + .5) * (r + 3), b.rand(3, 6), 1, .4); }
      if (what < .4) { f.put('cart', 6, -5, 2, 1, -.15, .1, .22); f.put('coffin', 9, -3, 1.2, 1, -.1, .1, .1); } else if (what < .7) { f.put('hoist', 5, -4, b.rnd() * TAU, 1.2); f.paint('wet', 5, -4, 4, 1, .4); } else { f.put('army_tent', 6, -6, b.rnd() * TAU); f.lamp(6, 1.6, -6, 0, 1.4); f.put('barrel', 1.4, -5, 0); }
      lightPost(f, -6, -8); f.prize(-7.6, -7); for (let i = 0; i < 3; i++) f.put('snag', b.rand(-50, 50), b.rand(-50, 50), b.rnd() * TAU, b.rand(.6, 1), 0, spread(b, .15), spread(b, .15)); f.dead(-9, -10); f.pyre(-24, 20);
    },
    // Those who did the digging: two tents, a table of lids, the lime in its barrels. There are more shrouds than at noon.
    diggers(y, k) {
      const f = y.mid.at(-4, -4), b = y.b; lime(f, 0, 0, 28, .8); f.put('army_tent', -8, -12, .3); f.put('army_tent', 3, -15, -.1); f.lamp(3, 1.7, -14.6, 0, 1.6); if (b.chance(.5)) f.put('army_tent', 14, -11, -.6);
      f.pyre(2, -3); f.set('bench', -1.6, -3, PI / 2); f.set('bench', 5.4, -2.4, -PI / 2 - .3); f.put('hoist', 12, 6, .4); f.put('lorry', -14, 6, 2.2); longPit(f.at(16, 15, .4), .7); lightPost(f, 8, 9); f.prize(9.6, 8);
      for (let i = 0; i < 10; i++) f.set(i % 3 ? 'barrel' : 'crate', -17 + (i % 5) * .85, -4 + (i > 4 ? .9 : 0), 0, 1, 0, 0, 0, .4); laidOut(f.at(-6, 12), 8, 2); waiting(f.at(-4, 20), 5);
    }
  };
  const PITS_RARE = {
    // They lie in a spiral, heads outward, and the turn closes on a bare white disc with a lantern in it.
    spiral(y) {
      const f = y.mid, b = y.b; lime(f, 0, 0, 40); lantern(f, 0, 0); f.lamp(0, .5, 0, 0, 2); f.prize(1.2, .6); let a = 0, r = 5;
      for (let i = 0; i < 150; i++) { f.set('shroud', Math.sin(a) * r, Math.cos(a) * r, a, 1, 0, 0, 0, .2); if (i % 8 === 0) f.dead(Math.sin(a) * (r + 3.2), Math.cos(a) * (r + 3.2)); a += 1.35 / r; r += 1.35 / r * 6.2 / TAU; }
      f.keep(0, 0, 36);
    },
    // One pit, one hoist, and a bench set where the view is best. There is a coat of white on everything but the seat.
    seat(y) {
      const f = y.mid, b = y.b; lime(f, 0, 0, 52); f.paint('grass', 0, 0, 50, 0, .3); f.paint('soil', 0, 0, 6, 1, .3); f.paint('wet', 0, 0, 4, 1, .4); f.add('hoist', 0, 0, .3, 1.7); f.add('shroud_hung', 0, 0, 0, 1.1, 6.6);
      f.add('bench', 0, 8.6, PI); lantern(f, 1.5, 8.7); f.prize(-1.7, 8.8); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .5; f.dead(Math.sin(a) * 13, Math.cos(a) * 13); } f.keep(0, 0, 44);
      for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; if (i % 10 < 3) continue; f.set('coffin', Math.sin(a) * 40, Math.cos(a) * 40, a, 1, 0, 0, 0, .1); }
    }
  };
  country('pits', 1300, {
    name: 'The Pits', ground: { dry: .95, wet: .08, grass: .36, tall: .03, soil: .36, burnt: 0 }, graves: 16,
    before(y) {
      const b = y.b; ways(y, .62, 2.9, .9);
      // Along the roads: posts with a rope's memory, the dead put down where the cart was full, barrels of lime, heaps.
      verges(y, 2.5, 3.2, (f, i, side, roll) => {
        const run = Math.floor(i / 12), j = i - run * 12, kind = roll(run, 1321);
        if (kind < .3) { if (j < 9) f.set('mooring_post', 0, 0, 0, .8, 0, spread(b, .2), spread(b, .2), .4); }
        else if (kind < .52) { if (j < 8) for (let q = 0; q < 2; q++) if (b.chance(.8)) f.set('shroud', -.7 + q * 1.5, -.2 + spread(b, .2), spread(b, .15), 1, 0, 0, 0, .2); }
        else if (kind < .68) { if (j % 3 < 2 && j < 9) f.set(b.pick(['barrel', 'barrel', 'crate']), spread(b, .4), 0, b.rnd(), 1); }
        else if (kind < .84) { if (j === 2 || j === 7) clayHeap(f, 0, -1.6, b.rand(1.6, 2.4)); if (j === 5) { lightPost(f, 0, 0); } }
        else if (j === 4) waiting(f.at(0, -.4), 4);
      });
    },
    after(y) {
      const b = y.b, theme = [0, 1, 2, 3, 4, 5, 6, 7].map(() => b.rnd() * (1.5 - y.full * .5));
      // The ways: posts for a rope to follow in the dark, those who were put down where the bearers stopped, heaps, boxes.
      wayside(y, 4.3, 1.75, (f, i, q) => {
        const t = theme[q], j = i % 14;
        if (t < .26) { if (i % 3 === 0) f.set('mooring_post', 0, .6, 0, 1.25, 0, spread(b, .16), spread(b, .16), .4); if (i % 12 === 6) { f.set('lantern', .5, .8, 0) && f.lamp(.5, .32, .8, 0, .9); } }
        else if (t < .5) { if (j < 9 && b.rnd() > .1) f.set('shroud', 0, 0, spread(b, .08), b.rand(.9, 1.06), 0, 0, 0, .2); if (j === 11) f.dead(0, 0); }
        else if (t < .68) { if (j === 2) clayHeap(f, 0, -2, b.rand(1.8, 2.8)); else if (j === 8 && b.chance(.6)) f.set('shroud_pile', 0, -1.4, b.rnd() * TAU, 1.15, 0, 0, 0, 1); }
        else if (t < .86) { if (i % 2 === 0 && j < 9) f.set(b.chance(.75) ? 'coffin_stack' : 'coffin', 0, 0, spread(b, .1), 1, 0, 0, 0, .8); }
      });
      patches(y, 1350, 41, 3, Math.max(24, Math.min(90 + 90 * y.full - y.count * .3, 340 - y.count)), p => {
        p.a = Math.floor(p.roll(3) * 4) * PI / 2 + (p.roll(4) - .5) * .8; const q = p.roll(5); p.kind = q < .36 ? 0 : q < .58 ? 1 : q < .78 ? 2 : 3; [p.du, p.dv] = [[3.6, 6.4], [1.6, 4.4], [8, 8.4], [3.6, 5.8]][p.kind];
        if (p.roll(2) > .14 + p.full * .6) return false;
        b.paint('dry', p.x, p.z, 20, .95, .6); b.paint('grass', p.x, p.z, 19, p.kind === 0 ? .5 : .12, .6); b.paint('soil', p.x, p.z, 18, p.kind === 0 ? .45 : .75, .6); return true;
      }, (f, p, i, j) => {
        const q = b.rnd(); if (i % 8 === 5) return;
        if (p.kind === 0) { if (q > .1) f.set('mound', 0, spread(b, .2), spread(b, .07), b.rand(1.5, 1.8), -.2, 0, 0, .4); if (q > .8) f.set('mooring_post', 0, -3, 0, .55, 0, spread(b, .3), spread(b, .3), .3); f.dead(0, 0); }
        else if (p.kind === 1) { if (q > .07) f.set('shroud', 0, spread(b, .1), spread(b, .08), 1, 0, 0, 0, .2); if (i % 5 === 0) f.dead(0, 2.2); }
        else if (p.kind === 2) { if (q < .3) clayHeap(f, spread(b, 2), spread(b, 2), b.rand(1.6, 2.6)); else if (q < .5) { f.put('shroud_pile', 0, 0, q * 40, b.rand(.9, 1.3)); f.put('shroud', 2.4, .6, q * 30); } else if (q < .56) f.put('cart', 0, 0, q * 90); else if (q < .66) f.put('scree', 0, 0, q * 30, 1.3); f.dead(3, 3); }
        else { if (i === 0 && j === 0) { f.put('hoist', 0, 0, 0, 1.2); return; } if (q > .1) f.set('pit', 0, 0, spread(b, .05), 1.05, 0, 0, 0, .5); f.paint('soil', 0, 0, 2.2, 1, .5); if (q > .75) f.set('coffin', 1.7, .2, spread(b, .2), 1, 0, 0, 0, .3); f.dead(1.8, 2.7); }
      });
      litter(y, 92, ['scree', 'rock_b', 'mound', 'branches', 'scree', 'rock_a']);
    },
    plans: [['trenches', .4, 1.4, PITS.trenches], ['rows', .4, 1.1, PITS.rows], ['great', .4, .7, PITS.great], ['yard', .4, .9, PITS.yard], ['barrows', 1, .5, PITS.barrows], ['column', .6, .8, PITS.column], ['clay', 3.4, .2, PITS.clay, 'empty'], ['diggers', .7, .7, PITS.diggers]],
    rare: [['spiral', PITS_RARE.spiral], ['seat', PITS_RARE.seat]]
  });

  /* ---------------------------------------------------------------- the bone field */
  // Something lay down here before there were people. It is so large that one first takes it for trees, then for ruins. Few
  // things and far apart: the scale is the point, so nothing small stands near anything great but a pole or a lamp to measure by.
  // A rib reaches to its own right (+x) as it rises: arch() has it lean toward (du, dv).
  function arch(f, part, u, v, du, dv, s, sink = 0, tilt = 0) { return f.set(part, u, v, f.along(du, dv), s, -sink, tilt, 0, 1); }
  function spill(f, u, v, r, n) { const b = f.b; for (let i = 0; i < n; i++) { const a = b.rnd() * TAU, d = r * Math.sqrt(b.rnd()), k = b.rnd(), t = b.rnd() * TAU; f.set(k < .3 ? 'bone_pile' : k < .5 ? 'long_bone' : k < .78 ? 'scree' : 'rock_b', u + Math.sin(a) * d, v + Math.cos(a) * d, t, k < .3 ? b.rand(.4, .85) : k < .5 ? b.rand(.16, .34) : b.rand(.7, 1.2), 0, 0, 0, .5); } }
  function pole(f, u, v, yaw = 0, s = 1) { const b = f.b; return f.set('skull_pole', u, v, yaw + spread(b, .3), s * b.rand(.92, 1.15), 0, spread(b, .16), spread(b, .16), .4); }
  // The broken ground something big has come up through, or gone down into.
  function heave(f, u, v, r) { const b = f.b; f.paint('soil', u, v, r * 1.25, .95, .5); f.paint('grass', u, v, r * 1.15, 0, .4); for (let i = 0, n = Math.round(r * 1.6); i < n; i++) { const a = (i + b.rnd()) / n * TAU, d = r * b.rand(.85, 1.15); f.set(b.pick(['rock_a', 'rock_b', 'scree', 'mound', 'boulder_b']), u + Math.sin(a) * d, v + Math.cos(a) * d, a + PI / 2, b.rand(.7, 1.3), -.08, 0, 0, .7); } }

  const BONE = {
    // The cage: one drives in between the ribs and up along the spine, and at the end of it lies the head.
    cage(y, k) {
      const f = y.mid.at(0, 6), b = y.b, big = b.rand(1.5, 2.1), n = 7, bend = spread(b, .012); const cu = v => bend * v * v;
      f.strip('grass', 0, -34, 0, 30, 12, .06, .4); f.strip('soil', 0, -34, 0, 30, 9, .6, .6); f.strip('track', 0, -30, 0, 26, 4, .4, .8);
      for (let i = 0; i < n; i++) {
        const v = 26 - i * 8, s = big * (.72 + .34 * Math.sin((i + .8) / n * PI));
        for (const e of [-1, 1]) { const q = b.rnd(); if (q < .08) { f.set('rib_broken', cu(v) + e * (6.4 + s * 1.5), v, f.along(-e, 0), s, -.3, 0, 0, 1); f.set('long_bone', cu(v) + e * (11 + s * 1.5), v + 2, .4, .8, 0, 0, 0, .8); } else if (q > .1) arch(f, 'rib', cu(v) + e * (6.4 + s * 1.5), v, -e, spread(b, .12), s, .2, spread(b, .07)); f.dead(cu(v) + e * 5, v + 4); }
        if (i % 3 !== 2) f.set('vertebra', cu(v - 2), v - 2, spread(b, .15), big * .82, -.7, spread(b, .1), spread(b, .14), 1);
        if (i % 3 !== 1) f.set('vertebra', cu(v + 2), v + 2, spread(b, .15), big * .8, -.8, spread(b, .1), spread(b, .14), 1);
      }
      f.put('giant_skull', cu(-44), -44, PI + bend * 60, big * .82, -.6, .06, spread(b, .14)); heave(f, cu(-44), -44, 9);
      lantern(f, 2.4, -20); f.prize(3.4, -19); for (const e of [-1, 1]) pole(f, e * 4, 34); spill(f, 0, 0, 30, 16);
    },
    // A hand come up out of the ground, open. The other is still on its way.
    hand(y, k) {
      const f = y.mid, b = y.b, s = b.rand(2.7, 3.7); f.add('giant_hand', 0, 0, 0, s, -.5, spread(b, .1), spread(b, .1)); heave(f, 0, 0, 7.5);
      const a = b.rnd() * TAU, d = b.rand(27, 34), u = Math.sin(a) * d, v = Math.cos(a) * d; heave(f, u, v, 5); f.put('giant_hand', u, v, b.rnd() * TAU, s * .8, -s * 1.5, .3, spread(b, .3));
      for (let i = 0; i < 11; i++) { const q = i / 11 * PI * 1.5 - .7; pole(f, Math.sin(q) * 15, Math.cos(q) * 15, q + PI); f.dead(Math.sin(q) * 12, Math.cos(q) * 12); } candles(f, 0, 6.4); candles(f, 1.4, 6); f.prize(-1.8, 6.6); f.pyre(-14, -10); spill(f, 0, 0, 40, 22);
    },
    // Poles with skulls on them, in two lines that wind across the country to a heap where they were all sorted out.
    poles(y, k) {
      const f = y.mid, b = y.b, w = b.rand(.05, .08), p = b.rnd() * 6, c = v => Math.sin(v * w + p) * 9 - Math.sin(p) * 9;
      for (let i = 0; i < 25; i++) { const v = 8 + i * 2.4, g = Math.cos(v * w + p) * 9 * w; for (const s of [-1, 1]) { if (b.chance(.1)) continue; pole(f, c(v) + s * 3.6, v, Math.atan2(-s, s * g)); } if (i % 3 === 0) { f.dead(c(v) + 7, v); f.dead(c(v) - 7, v + 2); } if (i) f.strip('track', c(v - 2.4), v - 2.4, c(v), v, 2.2, .8, .7); f.strip('grass', c(v), v, c(v), v + 1, 3.4, .15, .5); f.keep(c(v), v, 2.6); }
      f.paint('soil', 0, 0, 10, .8, .5); f.paint('grass', 0, 0, 10, 0, .4); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = Math.sqrt(i) * 1.75; f.set('bone_pile', Math.sin(a) * r, Math.cos(a) * r - 4, a, b.rand(1, 1.5), i > 5 ? 0 : .35, spread(b, .2), spread(b, .2), .5); }
      f.put('rib', -6, -9, f.along(1, .2), 1.1, -.2); f.put('rib', 6, -9, f.along(-1, .2), 1.05, -.2); candles(f, 0, 2.6); candles(f, 1.2, 3); f.prize(-1.6, 3); f.pyre(-13, 3); spill(f, 0, -10, 40, 14);
    },
    // Someone has tidied here: long bones stacked like timber, heaps by size, a pole at every corner, room left for more.
    sorted(y, k) {
      const f = y.mid, b = y.b; f.paint('grass', 0, 0, 34, .08, .4); f.paint('dry', 0, 0, 36, 1, .4);
      for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const v = -22 + j * 13, n = 4 - j; if (b.chance(.1)) continue; for (let l = 0; l < 3; l++) for (let i = 0; i < n - l; i++) f.add('long_bone', s * 13 + (i - (n - l - 1) / 2) * .95 * 1, v, spread(b, .08) + (i % 2 ? PI : 0), .66, l * .78, 0, spread(b, .1)); f.dead(s * 7.5, v + 5); f.dead(s * 19, v); }
      for (const s of [-1, 1]) for (let j = 0; j < 4; j++) f.set('bone_pile', s * (24 + (j & 1) * 5), -22 + j * 8, b.rnd() * TAU, 1.5 - j * .24, 0, 0, 0, 1);
      for (let i = 0; i < 7; i++) f.set('vertebra', -18 + i * 6, 20, PI, 1.25 - i * .13, 0, spread(b, .04), 0, 1); for (const [u, v] of [[-31, -30], [31, -30], [-31, 27], [31, 27], [0, -31]]) pole(f, u, v, Math.atan2(-u, -v), 1.3);
      lightPost(f, 5.4, -10); f.prize(4, -9); f.put('cart', -3.6, 11, .4); spill(f, 0, 40, 18, 10); f.pyre(3, 30);
    },
    // Ribs alone, far apart, every one bent the same way, as trees are by the wind.
    wind(y, k) {
      const f = y.flat, b = y.b, w = noise(b.x0 / 900, b.z0 / 900, 1430, b.seed) * TAU, du = Math.cos(w), dv = Math.sin(w), n = 9 + Math.round(k * 4);
      for (let i = 0, t = 0; i < n && t < 60; t++) { const u = b.rand(-58, 58), v = b.rand(-58, 58), s = b.rand(.8, 1.4) + (i < 2 ? .9 : 0); if (!f.room(u, v, 7)) continue; if (arch(f, i % 5 === 4 ? 'rib_broken' : 'rib', u, v, du, dv, s, .3, spread(b, .1))) { i++; heave(f, u, v, 1.4 + s); f.keep(u, v, 8); f.dead(u - du * 5, v - dv * 5); if (i === 1) { f.set('shroud', u + du * 4, v + dv * 4, w); f.prize(u + du * 5.4, v + dv * 5.4); lantern(f, u + du * 3 + 1.2, v + dv * 3); } } }
      f.paint('dry', 0, 0, 80, .95, .5); spill(f, b.rand(-30, 30), b.rand(-30, 30), 24, 14);
    },
    // The whole of it, on its side: head, back, one row of ribs, an arm flung out with the hand open.
    sleeper(y, k) {
      const f = y.mid.at(0, 2), b = y.b, s = 1.35; f.strip('grass', -34, 0, 34, 0, 16, .1, .5); f.strip('soil', -34, 0, 34, 0, 12, .5, .6);
      f.put('giant_skull', -40, -2, -PI / 2 + .5, 1.15, -.8, .1, .5); heave(f, -40, -2, 7);
      for (let i = 0; i < 15; i++) { if (i === 4 || i === 5 || i === 10) continue; const u = -28 + i * 4, v = Math.sin(i * .28) * 4 - 2; f.set('vertebra', u, v, PI / 2 + spread(b, .2) + .2, s * (1.1 - i * .035), -.5, spread(b, .14), spread(b, .2), 1); }
      for (let i = 0; i < 7; i++) { const u = -24 + i * 6.4, v = 5.4 + Math.sin(i * .5) * 2.4; if (b.chance(.1)) continue; arch(f, i === 5 ? 'rib_broken' : 'rib', u, v, spread(b, .14), -1, s * (.8 + Math.sin((i + 1) / 8 * PI) * .3), .3, spread(b, .08)); f.dead(u + 3, v + 5); }
      f.set('long_bone', -20, 16, .9, 1.1, -.1, 0, 0, 1.4); f.set('long_bone', -11, 25, .5, 1, -.1, 0, 0, 1.4); f.put('giant_hand', -7, 36, .4, 1.1, -1.2, -.5, .1); f.set('long_bone', 36, 4, 1.8, 1.2, -.1, 0, 0, 1.4); f.set('long_bone', 44, -4, 1.2, 1.1, -.1, 0, 0, 1.4);
      for (let i = 0; i < 5; i++) pole(f, -46 + i * 3, 12, PI); lantern(f, -33, 5.4); f.prize(-31.6, 6.4); spill(f, 0, -20, 34, 12); f.pyre(14, 30);
    },
    // Cracked ground to the end of sight. One vertebra, a rib a long way off, and the dead who came to look at them.
    flats(y, k) {
      const f = y.mid, b = y.b; f.paint('grass', 0, 0, 80, .16, .5); f.paint('dry', 0, 0, 80, 1, .5); for (let i = 0; i < 5; i++) f.paint('wet', b.rand(-50, 50), b.rand(-50, 50), b.rand(4, 9), .8, .6);
      const what = Math.floor(b.rnd() * 4), w = b.rnd() * TAU; f.set('kneeler', 0, 9, PI, 1);
      if (what === 0) { f.put('vertebra', 0, 0, w, 2.4, -1.3, .2, .3); heave(f, 0, 0, 5); } else if (what === 1) { f.put('giant_skull', 0, -2, spread(b, .5), 1, -2.6, .3, .2); heave(f, 0, -2, 6); }
      else if (what === 2) { f.put('long_bone', 0, 0, w, 2.3, -.8, .16); heave(f, Math.sin(w) * 8, Math.cos(w) * 8, 3); } else { for (const s of [-1, 1]) f.put('rib_broken', s * 5, 0, f.along(-s, 0), 1.6, -.3); f.set('bone_pile', 0, 0, w, 1.4); f.paint('soil', 0, 0, 7, .8, .5); }
      if (b.chance(.5)) for (let i = 1; i < 6; i++) f.set('kneeler', spread(b, 1), 9 + i * 5.4, PI, .8 - i * .06);
      f.set('shroud', 4, 7, .4); f.prize(5.4, 6); const a = b.rnd() * TAU; arch(f, 'rib', Math.sin(a) * 46, Math.cos(a) * 46, Math.cos(a), -Math.sin(a), 1.7, .4, 0);
      for (let i = 0; i < 4; i++) spill(f, b.rand(-50, 50), b.rand(-50, 50), 9, 7); f.put('snag', b.rand(-40, 40), b.rand(-40, 40), 0, .8, 0, .1, .2); f.pyre(b.rand(-30, 30), 24);
    },
    // A skull to its eyes in the earth; people of the plain once made their church of it.
    skull(y, k) {
      const f = y.mid.at(0, -8), b = y.b; f.add('giant_skull', 0, -4, 0, 2.1, -3.4, .05, spread(b, .16)); heave(f, 0, -4, 13); f.paint('soil', 0, 14, 9, .7, .6); f.strip('track', 0, 10, 0, 50, 2.6, .7, .7); f.strip('grass', 0, 10, 0, 50, 4, .2, .5); for (let v = 10; v < 48; v += 3) f.keep(0, v, 3);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { f.set(i % 2 ? 'skull_pole' : 'kneeler', s * 5.4, 17 + i * 7, i % 2 ? 0 : -s * PI / 2, i % 2 ? 1.2 : .9, 0, spread(b, .1), spread(b, .1), .8); f.dead(s * 9, 20 + i * 7); }
      for (let i = 0; i < 5; i++) candles(f, -3 + i * 1.5, 11.4 - Math.abs(i - 2) * .3); f.prize(0, 13); spill(f, 0, -20, 26, 14); f.pyre(18, 6);
    }
  };
  const BONE_RARE = {
    // Two of them, head to head, the ribs of one closed through the ribs of the other. Neither let go.
    duel(y) {
      const f = y.mid, b = y.b; f.paint('grass', 0, 0, 46, .05, .5); f.paint('soil', 0, 0, 40, .5, .5); f.paint('burnt', 0, 0, 20, .4, .7);
      for (const s of [-1, 1]) { const g = f.at(s * 6, 0, s > 0 ? .22 : PI + .22); g.put('giant_skull', 6, 0, -PI / 2, 1.1, -.4, .1, s * .1); for (let i = 0; i < 8; i++) { if (i !== 4) g.set('vertebra', 14 + i * 4.4, Math.sin(i * .4) * 3, PI / 2, 1.35 - i * .06, -.5, 0, spread(b, .2), 1); if (i > 0 && i < 7) for (const e of [-1, 1]) if (b.rnd() > .12) arch(g, 'rib', 14 + i * 4.4, Math.sin(i * .4) * 3 + e * 7.6, 0, -e, 1.05 + Math.sin(i / 7 * PI) * .3, .3, spread(b, .1)); g.dead(12 + i * 4.4, 13); } }
      f.set('giant_hand', 0, 9, PI, 1.2, -.6, -.3, 0, 1); f.set('giant_hand', 0, -9, 0, 1.2, -.6, -.3, 0, 1); candles(f, 0, 3.4); f.prize(1.6, 3.6); f.keep(0, 0, 40);
    },
    // Somebody sits in the palm of it.
    throne(y) {
      const f = y.mid, b = y.b; f.add('giant_hand', 0, 0, 0, 3, -1.8, -.12, 0); heave(f, 0, 0, 9); f.add('mourner', 0, 5.4, 0, 1.3); f.paint('grass', 0, 0, 40, .1, .5); f.paint('soil', 0, 0, 34, .4, .6);
      for (const [r, n] of [[13, 9], [18, 13], [23, 17], [28, 21]]) for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * 2.7; if (b.chance(.06) || Math.abs(a) < 3 / r) continue; f.set('kneeler', Math.sin(a) * r, 4 + Math.cos(a) * r, a + PI, b.rand(.55, .75), 0, 0, 0, .8); if (i % 3 === 0) f.dead(Math.sin(a + .1) * (r + 2.6), 4 + Math.cos(a + .1) * (r + 2.6)); } candles(f, 1, 7); candles(f, -1, 7); f.lamp(0, 2.2, 3.6, 1, 2); f.prize(0, 8.6); f.keep(0, 8, 32);
    }
  };
  country('bonefield', 1400, {
    name: 'The Bone Field', ground: { dry: .85, wet: .06, grass: .42, tall: .1, soil: .34, burnt: 0 }, graves: 15,
    before(y) {
      const b = y.b, s = b.seed; hubOf(y, 20);
      // Along the roads: skulls on poles, one after another, or ribs that close over the traveller's head.
      verges(y, 2.6, 4.5, (f, i, side, roll) => {
        const run = Math.floor(i / 14), j = i - run * 14, over = hash(run, Math.round(f.b.roads[0].at), 1421, s);
        if (over < .2) { if (j < 12 && j % 2 === 0) arch(f, b.chance(.12) ? 'rib_broken' : 'rib', 0, -1.6, 0, 1, 1.05 + Math.sin(j / 12 * PI) * .35, .2, spread(b, .08)); return; }
        const kind = roll(run, 1422); if (kind < .36) { if (j < 11) pole(f, 0, 0, 0, 1.05); } else if (kind < .55) { if (j % 3 === 0) f.set('vertebra', 0, -1.4, spread(b, 1), b.rand(.8, 1.2), -.4, 0, spread(b, .2), 1); } else if (kind < .72) { if (j < 8) f.set(b.pick(['rock_a', 'bone_pile', 'rock_b']), spread(b, 1), -.6, b.rnd() * TAU, b.rand(.6, 1), 0, 0, 0, .6); }
      });
      // A back that is longer than the country: one can drive along it for a kilometre.
      for (const axis of ['x', 'z']) lines(y, axis, axis === 'x' ? 1440 : 1450, 560, 80, 4.2, (f, i, k) => {
        const run = i >> 5; if (hash(run, k, 1441, s) > .62) return; const j = ((i % 10) + 10) % 10, size = 1.35 + noise(i / 9, k, 1442, s) * .5;
        f.strip('soil', -2, 0, 2, 0, 5.4, .6, .6); f.strip('track', -2, 6, 2, 6, 2, .5, .7); f.strip('grass', -2, 0, 2, 0, 5, .08, .5); f.keep(0, 5.6, 2.9);
        if (j < 7) f.set('vertebra', 0, 0, PI / 2 + spread(b, .16), size, -.5 * size, spread(b, .1), spread(b, .16), 1.2); else f.keep(0, 0, 3); if (i % 3 === 0) f.dead(0, 9);
        if (hash(i >> 4, k, 1443, s) < .5 && i % 2 === 0) for (const e of [-1, 1]) if (hash(i, k * 2 + e, 1444, s) > .16) arch(f, 'rib', 0, e > 0 ? 10.6 : -9, 0, -e, size * .92, .3, spread(b, .08));
      });
    },
    after(y) {
      const b = y.b; // small bones, in drifts, as water would have left them
      patches(y, 1460, 44, 2, 46 + 44 * y.full, p => { p.a = p.roll(3) * TAU; p.du = p.dv = 4.4; return p.roll(2) < .2 + p.full * .4; }, (f, p, i, j) => {
        const q = b.rnd(); if (q < .45) return; const u = spread(b, 2), v = spread(b, 2);
        if (q < .6) f.set('scree', u, v, q * 90, b.rand(.8, 1.5)); else if (q < .7) f.set('bone_pile', u, v, q * 90, b.rand(.35, .75), 0, 0, 0, .8); else if (q < .8) f.set('rock_a', u, v, q * 90, b.rand(.6, 1.1), 0, 0, 0, .7); else if (q < .87) f.set('long_bone', u, v, q * 90, b.rand(.18, .36), 0, 0, 0, .8); else if (q < .91) f.set('mound', u, v, p.a, 1.1); else if (q < .95) f.set('rib_broken', u, v, q * 90, b.rand(.3, .5), -.2, .2, 0, .8); else f.set('bush', u, v, 0, .8); f.dead(u + 2.6, v + 1);
      });
      litter(y, 88, ['scree', 'rock_b', 'branches', 'scree', 'rock_a', 'bush']);
    },
    plans: [['cage', .5, 1.4, BONE.cage], ['hand', .8, .9, BONE.hand], ['poles', .5, 1, BONE.poles], ['sorted', .4, .9, BONE.sorted], ['wind', 1.2, .8, BONE.wind], ['sleeper', .5, 1, BONE.sleeper], ['flats', 3.4, .2, BONE.flats, 'empty'], ['skull', .6, .8, BONE.skull]],
    rare: [['duel', BONE_RARE.duel], ['throne', BONE_RARE.throne]]
  });

  /* ---------------------------------------------------------------- the burnt country */
  // Whoever lit it lit all of it in one night. Chimneys stand where houses stood, the woods are poles, ash lies in drifts and
  // here and there something underneath is still red.
  function scorch(f, u, v, r, k = 1) { f.paint('burnt', u, v, r, k, .7); f.paint('grass', u, v, r * .85, .04, .5); f.paint('tall', u, v, r, 0, .4); }
  function ember(f, u, v, size = 1.1) { f.lamp(u, .22, v, 1, size); f.paint('burnt', u, v, 1.8, 1, .6); }
  function trunk(f, u, v, s = 1, lean = .1) { const b = f.b, k = b.rnd(); return f.put(k < .42 ? 'charred_a' : k < .8 ? 'charred_b' : k < .93 ? 'stump' : 'snag', u, v, b.rnd() * TAU, s * b.rand(.9, 1.55), 0, spread(b, lean), spread(b, lean)); }
  // What is left of a house: its hearth, the black shape of its floor, two or three posts, whatever fell.
  function hearth(f, w = 7, d = 6) {
    const b = f.b; if (!f.room(0, 0, 3.4)) return false;
    f.strip('burnt', -w / 2 + d / 2, 0, w / 2 - d / 2, 0, d / 2 + .8, 1, .25); f.strip('grass', -w / 2 + d / 2, 0, w / 2 - d / 2, 0, d / 2 + 1.4, 0, .3); f.strip('soil', -w / 2 + d / 2, 0, w / 2 - d / 2, 0, d / 2, .4, .4);
    const s = b.pick([-1, 1]); f.set('chimney', s * (w / 2 - .8), -d / 2 + 1, b.pick([0, -s * PI / 2]), b.rand(.85, 1.15), 0, spread(b, .05), spread(b, .06), .8);
    f.set('rubble', -s * b.rand(.4, 1.8), b.rand(-1.4, 0), b.rnd() * TAU, b.rand(.7, 1), -.1, 0, 0, .8); if (b.chance(.5)) f.set('rubble', s * 1, d / 2, b.rnd() * TAU, .6, 0, 0, 0, .6);
    for (const [u, v] of [[-w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) if (b.chance(.6)) f.set('charred_b', u, v, b.rnd() * TAU, b.rand(.3, .55), 0, spread(b, .14), spread(b, .14), .4);
    if (b.chance(.42)) { ember(f, s * (w / 2 - 1.4), -d / 2 + 2.4); f.prize(s * (w / 2 - 2.6), -d / 2 + 3); } f.dead(0, d / 2 + 2.6); f.dead(-s * (w / 2 + 2.4), 0); f.keep(0, 0, d / 2);
    return true;
  }

  const ASH = {
    // A village street without a village: hearth after hearth on both sides, a well, one shell of a house that would not fall.
    hearths(y, k) {
      const f = y.mid, b = y.b; let n = 0, shell = b.chance(.75) ? 1 : 0; const most = 6 + Math.round(k * 4);
      f.put('well', -5.4, 1.5, b.rnd() * TAU); f.set('bench', 5, 2, -PI / 2 + .2); scorch(f, 0, 0, 16, .6); f.dead(5, -4);
      for (const w of y.ways) for (const side of [-1, 1]) for (let s = 10 + b.rand(0, 5); s < w.len - 4 && n < most; s += b.rand(12, 17)) {
        const p = w.side(y.flat, s, side); if (shell && s > 14 && p.put('house_b', 0, -9.4, spread(b, .1), 1, -.1)) { shell = 0; n++; s += 4; scorch(p, 0, -9, 9, .9); p.lamp(0, 1.4, -9.6, 1, 2.4); p.dead(6.4, -7); continue; }
        if (hearth(p.at(0, -b.rand(7, 8.5), spread(b, .16)), b.rand(6, 8.4), b.rand(5, 6.4))) n++;
      }
      for (let i = 0; i < 9; i++) trunk(f, b.rand(-50, 50), b.rand(-50, 50)); f.pyre(b.pick([-1, 1]) * 4, -7);
    },
    // The wood as the fire left it: poles, close and black, and a hollow in the middle where the ground is still warm.
    stand(y, k) {
      const f = y.mid.at(0, -6), b = y.b, n = 76 + Math.round(k * 50); scorch(f, 0, 0, 44, .85); f.paint('burnt', 0, 0, 13, 1, .4); f.keep(0, 0, 11);
      for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 12.5 + Math.sqrt(i / n) * 31; trunk(f, Math.sin(a) * r + spread(b, 1.6), Math.cos(a) * r + spread(b, 1.6), 1.1, .12); if (i % 5 === 0) f.dead(Math.sin(a + .1) * (r + 1.8), Math.cos(a + .1) * (r + 1.8)); }
      for (let i = 0; i < 6; i++) f.put('log', b.rand(-36, 36), b.rand(-36, 36), b.rnd() * TAU, 1); for (let i = 0; i < 5; i++) { const a = i * 1.26 + b.rnd(); ember(f, Math.sin(a) * b.rand(2, 7), Math.cos(a) * b.rand(2, 7), b.rand(.8, 1.6)); }
      f.set('shroud_pile', 0, 0, 0, .9); f.prize(2, 1.6); f.pyre(-6, 2);
    },
    // The way to a great house, between trees planted by somebody's grandfather. The trees are poles, the house is a hearth.
    avenue(y, k) {
      const f = y.mid, b = y.b; scorch(f, 0, 0, 20, .8);
      for (const w of y.ways.slice(0, 2)) for (let s = 12; s < w.len; s += 7.4) for (const side of [-1, 1]) { const p = w.side(y.flat, s, side), q = b.rnd(); if (q < .1) { p.set('log', spread(b, 1), -6, b.rand(-.5, .5), 1, 0, 0, 0, 1.4); p.set('stump', 0, -4.8, q * 60, 1, 0, 0, 0, .6); } else if (q < .92) p.set(q < .66 ? 'charred_a' : 'charred_b', 0, -4.8, q * 60, b.rand(1.1, 1.45), 0, spread(b, .1), spread(b, .1), .6); if (b.chance(.4)) p.dead(3.4, -7); }
      const g = f.at(0, -13); if (b.chance(.5) && g.put('house_c', 0, 0, 0, 1.15)) { scorch(g, 0, 0, 10); ember(g, 1, -1, 1.6); } else { hearth(g.at(-6, 0), 9, 7); hearth(g.at(6.4, 1, .1), 8, 7); } for (const s of [-1, 1]) f.set('iron_post', s * 3.6, -4, 0, 1.2, 0, spread(b, .1), spread(b, .1), .4); f.prize(4.4, -5); f.pyre(-15, 2); for (let i = 0; i < 10; i++) trunk(f, b.rand(-56, 56), b.rand(-56, 56));
    },
    // Something fell here, or stood up. Every trunk lies outward from one black disc, and in the disc one still stands.
    fall(y, k) {
      const f = y.mid, b = y.b; scorch(f, 0, 0, 24, 1); f.paint('burnt', 0, 0, 56, .7, .6); f.paint('soil', 0, 0, 7, .9, .5); f.set('charred_a', 0, 0, b.rnd() * TAU, 1.35); f.keep(0, 0, 11); f.prize(1.4, 1); f.dead(-5, 4); f.dead(5, -4);
      for (let i = 0; i < 74; i++) { const a = i * 2.39996, r = 13 + Math.sqrt(i / 74) * 46, u = Math.sin(a) * r, v = Math.cos(a) * r; if (f.set('log', u, v, a + spread(b, .16), b.rand(.8, 1.15), 0, 0, 0, 1.5)) { if (i % 3 === 0) f.set('stump', u - Math.sin(a) * 3.4, v - Math.cos(a) * 3.4, b.rnd() * TAU, .8); } if (i % 6 === 0) f.dead(u + Math.cos(a) * 3, v - Math.sin(a) * 3); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; trunk(f, Math.sin(a) * 60, Math.cos(a) * 60, 1, .3); } ember(f, 1, -.6, 1.6);
    },
    // Those who were carried this far. They lie in heaps with the ash drifted against them, and somebody lit candles since.
    heaped(y, k) {
      const f = y.mid, b = y.b; scorch(f, 0, 0, 30, .8); const n = 9;
      for (let i = 0; i < n; i++) { const a = i / n * TAU + spread(b, .3), r = 7 + (i % 3) * 5; f.set('shroud_pile', Math.sin(a) * r, Math.cos(a) * r, a, b.rand(.85, 1.25), -.1, spread(b, .1), spread(b, .1), .8); f.dead(Math.sin(a) * (r + 3), Math.cos(a) * (r + 3)); if (i % 3 === 0) candles(f, Math.sin(a) * (r - 1.9), Math.cos(a) * (r - 1.9)); }
      for (let i = 0; i < 26; i++) { const a = b.rnd() * TAU, r = b.rand(6, 26); f.set('shroud', Math.sin(a) * r, Math.cos(a) * r, a + spread(b, .6), 1, -.05, 0, 0, .3); } for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; f.set('charred_b', Math.sin(a) * 25, Math.cos(a) * 25, a, b.rand(.7, 1), 0, spread(b, .1), spread(b, .1), .5); }
      f.set('mourner', 0, 0, b.rnd() * TAU, 1.3); f.prize(1.8, 1.4); f.pyre(-15, 0); f.pyre(15, 3); ember(f, 9, -9); for (let i = 0; i < 9; i++) trunk(f, b.rand(-56, 56), b.rand(-56, 56));
    },
    // The road out. They all took it, in everything that had wheels, and the fire was quicker.
    column(y, k) {
      const f = y.mid, b = y.b; scorch(f, 0, 0, 14, .7);
      for (const w of y.ways.slice(0, 2)) for (let s = 8; s < w.len - 2; s += b.rand(5.6, 7.6)) for (const side of b.chance(.3) ? [-1, 1] : [1]) {
        const p = w.side(y.flat, s, side), q = b.rnd(), a = side * PI / 2 + spread(b, .3); if (q < .14) { p.dead(0, -5); continue; }
        p.paint('burnt', 0, -4.6, 3.4, .9, .6);
        if (q < .42) { p.set('car', 0, -4.8, a, 1, -.06, 0, spread(b, .08), 1.2); if (b.chance(.24)) p.lamp(.4, .8, -4.8, 1, 1.4); } else if (q < .72) { p.set('cart', 0, -4.6, a, 1, 0, 0, b.chance(.25) ? .5 : spread(b, .08), 1.2); if (b.chance(.6)) p.add('shroud', 0, -4.6, a, 1, .92); } else if (q < .8) p.set('lorry', 0, -5.2, a, 1, -.08, 0, 0, 1.5); else for (let i = 0; i < 3; i++) p.set(b.pick(['crate', 'shroud', 'barrel', 'coffin']), spread(b, 2), -4.4 - i, b.rnd() * TAU, 1, 0, 0, 0, .4);
        if (b.chance(.5)) p.set('shroud', spread(b, 2), -7.4, b.rnd() * TAU, 1, 0, 0, 0, .3); p.dead(2, -8);
      }
      f.put('sign_post', 4.4, 4.4, b.rnd() * TAU); f.set('shroud', 3.6, 5.8, 1); f.prize(4.8, 6); for (let i = 0; i < 14; i++) trunk(f, b.rand(-56, 56), b.rand(-56, 56)); f.pyre(-16, -10);
    },
    // A farm: the barn's posts, the yard fence, a tree by the door. It burnt from the inside.
    farm(y, k) {
      const t = y.b, f = y.mid.at(t.rand(-10, 10), -13); scorch(f, 0, 0, 24, .8); if (!f.put(t.pick(['house_b', 'house_a']), 0, -4, spread(t, .2), 1)) hearth(f.at(0, -4), 8, 6.4); f.lamp(0, 1.6, -4, 1, 2.6); hearth(f.at(16, 2, -PI / 2 + spread(t, .2)), 10, 6.4);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) f.set('charred_b', -17 + s * 2.6, -8 + i * 4.2, 0, .8, 0, spread(t, .12), spread(t, .12), .5); f.strip('burnt', -17, -9, -17, 6, 4, 1, .3); f.strip('grass', -17, -9, -17, 6, 5, 0, .3); ember(f, -17, -1, 1.8); f.add('log', -17, 2, .6, .9);
      for (let i = 0; i < 14; i++) { const u = -21 + i * 3.05; if (i === 6 || i === 7 || t.chance(.2)) continue; f.set(t.chance(.45) ? 'rail_fence_broken' : 'rail_fence', u, 14, spread(t, .06), 1, 0, spread(t, .1), 0, 1); } for (const s of [-1, 1]) for (let i = 0; i < 7; i++) if (t.rnd() > .3) f.set(t.chance(.5) ? 'rail_fence_broken' : 'rail_fence', s * 23, 12 - i * 3.05, PI / 2 + spread(t, .06), 1, 0, 0, 0, 1);
      f.put('well', 6.4, 7, 0); f.put('cart', -6, 7, t.rnd() * TAU, 1, 0, 0, .3); f.set('charred_a', 8, -9, 0, 1.3); f.prize(3, 5); f.set('shroud', 1.2, 3.4, .2); for (let i = 0; i < 12; i++) trunk(f, t.rand(-50, 50), t.rand(-40, 60)); f.pyre(0, 24);
    },
    // Ash and nothing. A chimney so far from any other that one walks to it.
    ashes(y, k) {
      const f = y.mid, b = y.b; f.paint('burnt', 0, 0, 80, .8, .7); f.paint('dry', b.rand(-20, 20), b.rand(-20, 20), 40, 1, .8); f.paint('grass', 0, 0, 80, .08, .5); f.dead(8, 3); const what = b.rnd();
      if (what < .4) { hearth(f.at(0, -6), 7, 6); ember(f, 1.4, -5.6, 1.4); f.set('bench', -2, -1.6, PI + .3); } else if (what < .6) { f.put('tree_c', 0, 0, b.rnd() * TAU, 1.3); scorch(f, 0, 0, 12); ember(f, 2.6, 1.4, 1.2); }
      else if (what < .8) { f.put('car', 0, 0, b.rnd() * TAU, 1, -.1); scorch(f, 0, 0, 7); for (let i = 0; i < 4; i++) f.set('shroud', 3 + i * 1.1, 2 + spread(b, .6), spread(b, .4)); ember(f, -.6, 1.8, 1); f.prize(-3, 1); } else { f.put('stump', 0, 0, 0, 1.3); f.set('mourner', 3, 1, -PI / 2, 1.1); f.paint('dry', 0, 0, 10, 1, .6); f.prize(-2.4, 1); }
     
      for (let i = 0; i < 9; i++) { const a = b.rnd() * TAU, r = b.rand(18, 58); trunk(f, Math.sin(a) * r, Math.cos(a) * r, 1.1, .3); } for (let i = 0; i < 22; i++) f.put(b.pick(['scree', 'branches', 'rock_b', 'branches', 'mound']), b.rand(-60, 60), b.rand(-60, 60), b.rnd() * TAU, b.rand(.9, 1.6), -.1); if (b.chance(.35)) f.put('car', b.rand(-40, 40), 30, b.rnd() * TAU); f.pyre(b.rand(-30, 30), 40);
    }
  };
  const ASH_RARE = {
    // The house is gone. The fire in its hearth is not, and the benches are drawn up to it.
    lit(y) {
      const f = y.mid.at(0, -8), b = y.b; scorch(f, 0, 0, 34, .9); f.paint('dry', 0, 4, 7, 1, .4); f.put('chimney', 0, -2, 0, 1.25); f.lamp(0, .7, -.9, 0, 3.4); f.lamp(0, .4, -.6, 1, 2.4);
      f.set('bench', -2, 2.4, PI * .8, 1, 0, 0, 0, .3); f.set('bench', 2, 2.4, -PI * .8, 1, 0, 0, 0, .3); f.set('crate', 0, 3.4, .2, .8); f.add('candles', 0, 3.4, 0, 1, .64); f.lamp(0, .95, 3.4, 0, .7); f.set('lantern', 3.4, 4.6, 0); f.prize(-3.4, 4.2); f.keep(0, 0, 26);
      for (let i = 0; i < 5; i++) f.dead(-9 + i * 4.5, 13); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; f.set('charred_a', Math.sin(a) * 28, Math.cos(a) * 28, i, b.rand(.8, 1.2), 0, spread(b, .16), spread(b, .16), .6); }
    },
    // A gate with nothing on either side of it, and lanterns set out along the way to it, as for a guest.
    guest(y) {
      const f = y.mid, b = y.b; scorch(f, 0, 0, 40, .9); f.add('gate_arch', 0, -6, 0, 1.3); f.strip('dry', 0, -6, 0, 26, 3, 1, .6); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const v = 1 + i * 6.4; if (f.set('mooring_post', s * 4, v, 0, .8, 0, 0, 0, .3)) { f.add('lantern', s * 4, v, 0, 1, 1.34); f.lamp(s * 4, 1.64, v, 1, 1.1); } }
      f.set('coffin_open', 0, -13, 0, 1.1); f.prize(2, -12); f.keep(0, 8, 30); for (let i = 0; i < 8; i++) f.dead(b.rand(-20, 20), b.rand(-26, -16));
    }
  };
  country('ash', 1500, {
    name: 'The Burnt Country', ground: { dry: .55, wet: .05, grass: .24, tall: .05, soil: .2, burnt: .58 }, graves: 15,
    before(y) {
      const b = y.b; ways(y, .5, 2.9, .7);
      // Along the roads: a black avenue, or fence posts that burnt down to stakes, or wrecks somebody pushed to the side.
      verges(y, 2.8, 3.05, (f, i, side, roll) => {
        const run = Math.floor(i / 13), j = i - run * 13, kind = roll(run, 1521);
        if (kind < .34) { if (j % 3 === 0 && j < 12) f.set(b.chance(.6) ? 'charred_a' : 'charred_b', 0, -1, b.rnd() * TAU, b.rand(.85, 1.15), 0, spread(b, .12), spread(b, .12), .8); }
        else if (kind < .62) { if (j < 10 && b.rnd() > .15) f.set(b.chance(.5) ? 'rail_fence_broken' : 'mooring_post', 0, 0, spread(b, .1), b.chance(.5) ? 1 : .8, 0, spread(b, .16), spread(b, .16), .5); }
        else if (kind < .78) { if (j === 3 || j === 9) { const q = b.rnd(); f.set(q < .55 ? 'car' : q < .85 ? 'cart' : 'lorry', 0, -1.2, PI / 2 + spread(b, .5), 1, -.08, 0, spread(b, .1), 1.4); f.paint('burnt', 0, -1, 4, 1, .6); } }
        else if (j === 5) hearth(f.at(0, -6), 7, 5.4);
      });
    },
    after(y) {
      const b = y.b, s = b.seed, theme = [0, 1, 2, 3, 4, 5, 6, 7].map(() => b.rnd());
      // The ways: black trees at the spacing somebody chose for green ones, or stakes, or what people let fall.
      wayside(y, 4.6, 3.1, (f, i, q) => {
        const t = theme[q], j = i % 13;
        if (t < .4) { if (i % 3 === 0) f.set(b.chance(.6) ? 'charred_a' : 'charred_b', spread(b, .5), spread(b, .5), b.rnd() * TAU, b.rand(1, 1.5), 0, spread(b, .1), spread(b, .1), .6); }
        else if (t < .66) { if (j < 9 && b.rnd() > .15) f.set(b.chance(.6) ? 'rail_fence_broken' : 'mooring_post', 0, .6, spread(b, .1), 1, 0, spread(b, .14), spread(b, .14), .6); }
        else if (t < .82 && b.chance(.4)) f.set(b.pick(['crate', 'shroud', 'barrel', 'coffin', 'shroud']), spread(b, 1), spread(b, .8), b.rnd() * TAU, 1, 0, 0, 0, .4);
      });
      for (const axis of ['x', 'z']) lines(y, axis, axis === 'x' ? 1530 : 1540, 230, 26, 3.05, (f, i, k) => { const run = i >> 4, j = i & 15; if (hash(run, k, 1531, s) > .5 || j > 11 || j === 5 || j === 6) return; const q = hash(i, k, 1532, s); if (q < .2) return; f.set(q < .5 ? 'rail_fence_broken' : q < .74 ? 'rail_fence' : 'mooring_post', 0, 0, (q - .5) * .2, .95, 0, (q - .5) * .3, (q - .6) * .3, .8); });
      // Plantations: still in rows, black, thinned by the wind; fire went through some and round others.
      patches(y, 1550, 46, 2.5, 34 + 74 * y.full, p => { p.a = p.roll(3) * PI; p.du = 5.2 + p.roll(4) * 1.6; p.dv = 5.6 + p.roll(5) * 2; const on = p.roll(2) < .16 + p.full * .52; if (on) { const u = Math.sin(p.a) * 13, v = Math.cos(p.a) * 13; b.strip('burnt', p.x - u, p.z - v, p.x + u, p.z + v, 14 + p.roll(7) * 9, .9, .95); b.strip('grass', p.x - u, p.z - v, p.x + u, p.z + v, 15, .06, .8); } return on; }, (f, p, i, j) => {
        const q = b.rnd(), w = p.roll(6); if (q < .16 + w * .24) { if (q < .05) f.put('branches', 0, 0, q * 90); return; } const u = spread(b, .5), v = spread(b, .5);
        if (q > .9 && w > .5) f.set('log', u, v, w * 9 + spread(b, .3), b.rand(.8, 1.1), 0, 0, 0, 1.4); else trunk(f, u, v, .95, .1 + w * .14); if (q < .4) f.dead(p.du / 2, p.dv / 2);
      });
      litter(y, 100, ['scree', 'branches', 'rock_b', 'stump', 'charred_b', 'branches', 'scree']);
    },
    plans: [['hearths', .5, 1.4, ASH.hearths], ['stand', .3, 1.3, ASH.stand], ['avenue', .5, 1, ASH.avenue], ['fall', .4, .35, ASH.fall], ['heaped', .6, .7, ASH.heaped], ['column', .7, .9, ASH.column], ['farm', .7, .8, ASH.farm], ['ashes', 3.4, .15, ASH.ashes, 'empty']],
    rare: [['lit', ASH_RARE.lit], ['guest', ASH_RARE.guest]]
  });

  /* ---------------------------------------------------------------- the standing stones */
  // Moor, with nothing on it that was not carried there. Long lines, wide rings, and between them so much sky that a single
  // stone a hundred metres off makes one look twice. Avenues and drystone walls run for kilometres.
  const MENHIR = ['menhir_a', 'menhir_b', 'menhir_a', 'menhir_c'];
  function menhir(f, part, u, v, yaw = 0, s = 1, lean = .1) { const b = f.b; s *= 1.28; if (!f.set(part, u, v, yaw + spread(b, .25), s, -.1 - b.rnd() * .25, spread(b, lean), spread(b, lean), .9)) return false; f.paint('soil', u, v, 1.5 + s * .5, .75, .6); f.paint('grass', u, v, 1.5, .2, .6); return true; }
  function moor(f, u, v, r, n) { const b = f.b; for (let i = 0; i < n; i++) { const a = b.rnd() * TAU, d = r * Math.sqrt(b.rnd()), q = b.rnd(); f.put(q < .1 ? 'boulder_c' : q < .28 ? 'boulder_a' : q < .48 ? 'boulder_b' : q < .66 ? 'rock_a' : q < .84 ? 'bush' : 'rock_b', u + Math.sin(a) * d, v + Math.cos(a) * d, b.rnd() * TAU, b.rand(.65, 1.1), -.15 * b.rnd(), spread(b, .1), spread(b, .1)); } }
  // A drystone wall as the frost leaves it, end to end.
  function dyke(f, u0, v0, u1, v1, gone = .2) { breastwork(f, [[u0, v0], [u1, v1]], gone); }

  const STONES = {
    // The ring. One stone is down, one was never there; the grass inside is worn as if somebody had been walking round.
    ring(y, k) {
      const f = y.mid, b = y.b, n = 11 + Math.floor(b.rnd() * 6), r = b.rand(15, 21), out = Math.floor(b.rnd() * n); f.paint('tall', 0, 0, r + 8, 0, .3); f.paint('grass', 0, 0, r - 1, .45, .3); f.paint('track', 0, 0, r - 3, .35, .3); f.paint('grass', 0, 0, r - 6, .85, .3);
      for (let i = 0; i < n; i++) { const a = i / n * TAU, u = Math.sin(a) * r, v = Math.cos(a) * r; f.dead(Math.sin(a) * (r - 4), Math.cos(a) * (r - 4)); if (i === out) continue; if (i === (out + 3) % n) { f.set('boulder_a', u * 1.05, v * 1.05, a, 1, -.3, .1, 0, 1); continue; } menhir(f, i % 5 === 0 ? 'menhir_a' : 'menhir_b', u, v, a + PI, b.rand(.82, 1.15), .16); }
      const c = Math.floor(b.rnd() * 4); if (c === 0) f.set('sarcophagus', 0, 0, .3, 1.15, -.2); else if (c === 1) f.set('cairn', 0, 0, 0, 1.1); else if (c === 2) f.set('kneeler', 0, 0, b.rnd() * TAU, 1); else menhir(f, 'menhir_c', 0, 0, b.rnd() * 6, .95, .2);
      candles(f, .9, 2); f.prize(-1.8, 1.8); menhir(f, 'menhir_b', Math.sin(out / n * TAU) * (r + 15), Math.cos(out / n * TAU) * (r + 15), 0, 1.2); f.pyre(Math.sin(out / n * TAU) * (r - 7), Math.cos(out / n * TAU) * (r - 7)); moor(f, b.rand(-40, 40), b.pick([-1, 1]) * 48, 14, 9);
    },
    // Rows and rows of them, head-high at one end and knee-high at the other, going nowhere anyone has worked out.
    rows(y, k) {
      const f = y.mid.at(0, 0, spread(y.b, .3)), b = y.b, n = 6 + Math.round(k * 2); f.paint('tall', 0, 0, 58, .1, .5);
      for (let j = 0; j < n; j++) for (let i = 0; i < 15; i++) { const u = (j - (n - 1) / 2) * 6.6 + Math.sin(i * .3) * 1.6, v = -50 + i * 7 + spread(b, .8), h = 1 - i / 15; if (b.chance(.1)) continue; if (h > .55) menhir(f, h > .8 ? 'menhir_a' : 'menhir_b', u + spread(b, .4), v, 0, .42 + h * .6, .14); else f.set(b.pick(['boulder_b', 'rock_a', 'boulder_b', 'rock_a']), u + spread(b, .4), v, b.rnd() * TAU, .5 + h * 1.1, -.1, 0, 0, .8); if ((i + j) % 4 === 0) f.dead(u + 3.3, v + 3); }
      f.put('cairn', 0, -57, 0, 1.3); f.prize(1.4, -54); candles(f, 0, -54.4);
    },
    // Doors, set in a horseshoe, opening on nothing. Through the tallest one sees whatever there is to see.
    doors(y, k) {
      const f = y.mid, b = y.b, n = 5; f.paint('grass', 0, 0, 24, .5, .4); f.paint('tall', 0, 0, 30, .05, .3); f.paint('soil', 0, 0, 6, .7, .6);
      for (let i = 0; i < n; i++) { const a = PI + (i - 2) * .78, r = 17; if (i !== 2 && b.chance(.2)) { menhir(f, 'menhir_a', Math.sin(a) * r - Math.cos(a) * 1.9, Math.cos(a) * r + Math.sin(a) * 1.9, a, .9, .2); f.set('boulder_b', Math.sin(a) * (r - 3), Math.cos(a) * (r - 3), 0, 1); continue; } f.put('trilithon', Math.sin(a) * r, Math.cos(a) * r, a, i === 2 ? 1.6 : 1.25, -.2, spread(b, .05), spread(b, .05)); f.dead(Math.sin(a) * (r - 6), Math.cos(a) * (r - 6)); }
      f.set('sarcophagus', 0, -1, PI / 2, 1.25, -.2); candles(f, .8, 1); f.prize(-1.6, 1.4); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = 28; if (i % 8 === 0 || b.chance(.25)) continue; menhir(f, 'menhir_b', Math.sin(a) * r, Math.cos(a) * r, a, b.rand(.55, .8), .2); } f.pyre(0, 9); moor(f, b.pick([-1, 1]) * 48, b.rand(-30, 30), 13, 8);
    },
    // Where they burnt or bent their dead small enough: cairns, dozens, and one big enough to go into, its roof half off.
    cairns(y, k) {
      const f = y.mid, b = y.b, n = 15 + Math.round(k * 12); f.paint('grass', 0, 0, 11, .3, .5); f.paint('soil', 0, 0, 9, .7, .5);
      for (let i = 0; i < 9; i++) { const a = PI * .16 + i / 8 * (TAU - PI * .32); f.set(i % 3 ? 'boulder_a' : 'boulder_c', Math.sin(a) * 6.4, Math.cos(a) * 6.4, i, b.rand(.8, 1), -.2, 0, 0, 1); } menhir(f, 'menhir_b', -3.4, 7.6, 0, .85); menhir(f, 'menhir_b', 3.4, 7.6, 0, .9); f.set('sarcophagus', 0, -2, 0, 1); f.set('scree', 1.4, 1, 1); candles(f, 0, .4); f.lamp(0, 1.2, -.6, 2, 1.8); f.prize(1.2, 3); f.dead(0, 13);
      for (let i = 0; i < n; i++) { const a = i * 2.39996 + .4, r = 17 + Math.sqrt(i) * 8.4, u = Math.sin(a) * r, v = Math.cos(a) * r; if (f.put('cairn', u, v, b.rnd() * TAU, b.rand(.6, 1.35), -.1, spread(b, .08), spread(b, .08))) { f.paint('soil', u, v, 2.6, .5, .6); f.dead(u + 3, v + 2.6); if (b.chance(.3)) f.put('scree', u + 2, v - 2, i, 1); } } f.pyre(-14, 9);
    },
    // A fold for sheep, or for something: drystone walls bent round, one gap, a slab in the middle with a hollow worn in it.
    fold(y, k) {
      const f = y.mid, b = y.b, n = 18, r = 13.5; for (let i = 0; i < n; i++) { const a = i / n * TAU; if (i < 2 || i === n - 1 || i === 9 || i === 10) continue; f.set(b.chance(.3) ? 'field_wall_broken' : 'field_wall', Math.sin(a) * r, Math.cos(a) * r, a, 1.17, -b.rnd() * .2, 0, spread(b, .06), .9); }
      f.paint('grass', 0, 0, r - 1, .3, .3); f.paint('soil', 0, 0, r - 2, .6, .5); f.paint('wet', 3, -2, 4, .8, .6); f.set('boulder_b', 0, 0, .4, 1, -.5); candles(f, 0, 0, .86); f.set('bench', -5, -4, .9); f.prize(2.4, -4); f.dead(-3, 6); f.dead(5, 4); for (const s of [-1, 1]) menhir(f, 'menhir_b', s * 4.2, r + 1.4, 0, .8);
      for (const s of [-1, 1]) dyke(f, s * 15, -2, s * 60, -16 + spread(b, 12), .24); deadTree(f, -19, -13, 1.2, 'tree_b'); moor(f, 30, 40, 18, 12); f.put('cairn', -30, 34, 0, 1); f.pyre(0, 26);
    },
    // Moor. Nobody ever stood anything here. A pool, or a boulder, or one bent tree, or less; wind.
    moor(y, k) {
      const f = y.mid, b = y.b, what = Math.floor(b.rnd() * 5); f.paint('tall', 0, 0, 80, .57, .6); f.dead(8, 5);
      if (what < 2) { const r = b.rand(4, 9); f.paint('wet', 0, 0, r, 1, .5); f.paint('grass', 0, 0, r * .7, .2, .5); for (let i = 0; i < 11; i++) { const a = i * .57 * (1 + what); f.put('reeds', Math.sin(a) * r * .95, Math.cos(a) * r * .95, i, b.rand(.7, 1.1)); } if (what) f.put('boulder_a', -r - 2, 3, 1, 1.1, -.3); f.prize(-r, r * .6 + 2); }
      else if (what === 2) { deadTree(f, 0, 0, 1.25, 'tree_b'); f.paint('tall', 0, 0, 9, .1, .5); f.set('bench', 1.6, 3, PI * .1); f.prize(-1.6, 2.6); }
      else if (what === 3) { f.put('boulder_c', 0, 0, b.rnd() * TAU, 1.5, -.5); f.paint('grass', 0, 0, 5, .3, .5); f.set('shroud', 3.4, 1.6, .3); f.prize(-3.6, 1.8); }
      else { f.paint('grass', 0, 0, 13, .25, .7); f.paint('dry', 0, 0, 16, 1, .6); f.put('sign_post', 0, 0, b.rnd() * TAU); f.prize(1.4, 1); }   // a bald patch, and a post that points at nothing
      for (let i = 0; i < 34; i++) f.put(b.pick(['bush', 'rock_b', 'bush', 'branches', 'reeds']), b.rand(-61, 61), b.rand(-61, 61), i, b.rand(.6, 1.3));
    },
    // One stone. It is a good deal bigger than it looks from the road.
    alone(y, k) {
      const f = y.mid, b = y.b; f.paint('tall', 0, 0, 80, .56, .6); f.paint('tall', 0, 0, 12, 0, .4); menhir(f, 'menhir_c', 0, 0, 0, 1.7, .14); f.keep(0, 0, 20); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; f.set('rock_a', Math.sin(a) * 3.8, Math.cos(a) * 3.8, i, 1, 0, 0, 0, .1); f.dead(Math.sin(a) * 8, Math.cos(a) * 8); }
      f.set('shroud', 1.4, 3, .5, 1, 0, 0, 0, .1); f.prize(-2, 3.4); moor(f, b.rand(-40, 40), b.pick([-1, 1]) * 46, 16, 10); for (let i = 0; i < 20; i++) f.put(b.pick(['bush', 'rock_b', 'bush']), b.rand(-60, 60), b.rand(-60, 60), i, b.rand(.6, 1.2));
    },
    // Boulders come up out of the moor in shoals. In the lee of the largest somebody has kept a light.
    shoal(y, k) {
      const f = y.mid, b = y.b, a = b.rnd() * TAU, du = Math.sin(a), dv = Math.cos(a); f.put('boulder_c', 0, 0, a, 1.7, -.3); f.put('boulder_a', du * 6, dv * 6, 1, 1.4, -.2); f.set('bench', -dv * 5.4, du * 5.4, 0, 1); lantern(f, -dv * 5 + 1.6, du * 5 + 1); f.prize(-dv * 6.4 - 1, du * 6.4);
      for (const s of [-34, -8, 22, 44]) moor(f, du * s + spread(b, 14), dv * s + spread(b, 14), 13, 13 + Math.round(k * 7)); deadTree(f, -du * 30 + 8, -dv * 30, .9, 'snag'); f.pyre(-dv * 20, du * 20); for (let i = 0; i < 6; i++) f.dead(b.rand(-40, 40), b.rand(-40, 40));
    },
    // Two rings that touch. Those of the one are tall and thin, those of the other are broad and low.
    pair(y, k) {
      const f = y.mid, b = y.b; for (const s of [-1, 1]) { const g = f.at(s * 15.5, 0), n = s > 0 ? 13 : 11, r = 13.4; g.paint('tall', 0, 0, 16, 0, .3); g.paint('grass', 0, 0, 12, .5, .4); for (let i = 0; i < n; i++) { const q = i / n * TAU + (s > 0 ? PI / 2 : -PI / 2) + PI / n; if (i === 3 || b.chance(.08)) continue; if (s > 0) menhir(g, 'menhir_b', Math.sin(q) * r, Math.cos(q) * r, q, b.rand(1, 1.2), .1); else g.set(i % 2 ? 'boulder_a' : 'boulder_c', Math.sin(q) * r, Math.cos(q) * r, q, i % 2 ? .95 : .8, -.2, 0, 0, 1); g.dead(Math.sin(q) * 8, Math.cos(q) * 8); } g.set(s > 0 ? 'cairn' : 'kneeler', 0, 0, -s * PI / 2, 1); }
      candles(f, 0, 1); f.prize(0, -1.6); menhir(f, 'menhir_a', 0, 40, 0, 1.1); menhir(f, 'menhir_a', 0, -40, 0, 1.1); moor(f, 46, -40, 14, 9); moor(f, -46, 38, 14, 9); f.pyre(-15, 6);
    }
  };
  const STONES_RARE = {
    // A crowd of stones, shoulder to shoulder, all leaning the same way: toward one that leans away.
    crowd(y) {
      const f = y.mid, b = y.b; f.paint('grass', 0, 0, 34, .4, .5); f.paint('soil', 0, 0, 7, .8, .5); f.paint('tall', 0, 0, 44, 0, .4); f.add('menhir_a', 0, 0, 0, 1.15, -.3, -.3, 0); candles(f, 0, 2.4); f.prize(1.8, 2.6);
      for (const [r, n] of [[11, 7], [15.5, 11], [20, 14], [25, 18], [30, 21]]) for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * 2.8; if (Math.abs(a) < 3.2 / r || b.chance(.07)) continue; f.set(i % 4 === 1 ? 'kneeler' : 'menhir_b', Math.sin(a) * r, Math.cos(a) * r, a + PI, b.rand(.62, .95), -.2, i % 4 === 1 ? 0 : .17 + b.rnd() * .1, 0, .9); if (i % 3 === 0) f.dead(Math.sin(a) * (r - 2.6), Math.cos(a) * (r - 2.6)); } f.keep(0, 10, 32);
    },
    // Tonight they are at it: shrouded figures of stone between the stones of the ring, and in the middle the fire is laid.
    rite(y) {
      const f = y.mid, b = y.b, r = 17; f.paint('tall', 0, 0, 30, 0, .3); f.paint('grass', 0, 0, 14, .2, .4); f.paint('burnt', 0, 0, 6, .9, .6); f.pyre(0, 0);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; menhir(f, i % 3 ? 'menhir_a' : 'menhir_c', Math.sin(a) * r, Math.cos(a) * r, a, .9, .06); const q = a + TAU / 24; f.set('mourner', Math.sin(q) * (r - 6), Math.cos(q) * (r - 6), q + PI, 1.15, 0, .06, 0, .6); if (i % 2) lantern(f, Math.sin(q) * (r - 7.4), Math.cos(q) * (r - 7.4), 1); f.dead(Math.sin(a) * (r + 5), Math.cos(a) * (r + 5)); } f.set('coffin_open', 0, 4.4, PI / 2); f.prize(2.2, 4.4); f.keep(0, 0, 30);
    }
  };
  country('stones', 1600, {
    name: 'The Standing Stones', ground: { dry: .55, wet: .16, grass: 1, tall: .52, soil: .03, burnt: 0 }, graves: 15,
    before(y) {
      const b = y.b, s = b.seed; hubOf(y, 22);
      // Along the roads: way stones at one measure, a drystone wall that keeps up with one for a while, boulders cleared to the side.
      verges(y, 3, 4.05, (f, i, side, roll) => {
        const run = Math.floor(i / 14), j = i - run * 14, kind = roll(run, 1621);
        if (kind < .34) { if (j < 11 && b.rnd() > .14) f.set(b.chance(.28) ? 'field_wall_broken' : 'field_wall', 0, 0, spread(b, .05), 1, -b.rnd() * .15, 0, spread(b, .05), 1); }
        else if (kind < .62) { if (j % 4 === 1) menhir(f, 'menhir_b', 0, -.6, 0, b.rand(.5, .72), .16); } else if (kind < .76) { if (j < 9) f.put(b.pick(['boulder_b', 'rock_a', 'rock_a', 'rock_b']), spread(b, 1), -1.4, b.rnd() * TAU, b.rand(.6, 1)); }
      });
      // The avenues: two files of stones, eleven metres from one to the next and eleven across, over hill if there were hills.
      for (const axis of ['x', 'z']) lines(y, axis, axis === 'x' ? 1640 : 1650, 470, 42, 11, (f, i, k) => {
        if (hash(i >> 4, k, 1641, s) > .66) return; f.keep(0, 0, 3.4); f.strip('tall', -5.5, 0, 5.5, 0, 6, 0, .4); f.strip('grass', -5.5, 0, 5.5, 0, 2.4, .55, .6);
        for (const e of [-1, 1]) { const q = hash(i * 2 + e, k, 1642, s); if (q < .1) { f.set('boulder_b', 1.4, e * 6.2, q * 60, .9, -.3, 0, 0, 1); continue; } menhir(f, MENHIR[Math.floor(q * 97) & 3], 0, e * 5.4, PI / 2, .72 + q * .35, .14); } if (i % 2) f.dead(5, 0);
      });
      // and the walls of whoever farmed here once
      for (const axis of ['x', 'z']) lines(y, axis, axis === 'x' ? 1660 : 1670, 300, 50, 4.05, (f, i, k) => { const run = Math.floor(i / 16), j = i - run * 16; if (hash(run, k, 1661, s) > .46 || j > 12 || j === 6 || j === 7) return; const q = hash(i, k, 1662, s); if (q > .14) f.set(q < .38 ? 'field_wall_broken' : 'field_wall', 0, 0, (q - .5) * .1, 1, -q * .2, 0, (q - .6) * .16, 1); });
    },
    after(y) {
      const b = y.b;
      patches(y, 1680, 52, 2, 22 + 46 * y.full, p => { p.a = p.roll(3) * TAU; p.du = 5; p.dv = 5; return p.roll(2) < .2 + p.full * .45; }, (f, p, i, j) => {
        const q = b.rnd(); if (q < .42) return; const u = spread(b, 2.4), v = spread(b, 2.4), s = b.rand(.6, 1.1);
        f.put(q < .62 ? 'bush' : q < .74 ? 'rock_b' : q < .84 ? 'rock_a' : q < .93 ? 'boulder_b' : 'boulder_a', u, v, q * 90, s, -.1, 0, 0); if (q > .8) f.dead(u + 3, v + 2);
      });
      litter(y, 90, ['bush', 'rock_b', 'bush', 'reeds', 'rock_a', 'bush'], 8);
    },
    plans: [['ring', .5, 1, STONES.ring], ['rows', .4, 1.1, STONES.rows], ['doors', .4, .7, STONES.doors], ['cairns', .6, .9, STONES.cairns], ['fold', .7, .8, STONES.fold], ['alone', 1, .3, STONES.alone], ['moor', 3.4, .3, STONES.moor, 'empty'], ['shoal', 1, .9, STONES.shoal], ['pair', .3, .7, STONES.pair]],
    rare: [['crowd', STONES_RARE.crowd], ['rite', STONES_RARE.rite]]
  });
  return P;
});
