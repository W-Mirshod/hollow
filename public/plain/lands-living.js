// The Hollow: the living half of the plain, or what used to live: orchard, village, deadwood, wheat and mire. Each land is
// a handful of compositions (a cider press, a burnt end, a ring of trees round something ...), one a block, picked by the
// block's own numbers so that no two neighbours are the same, turned to its road, mirrored, and thinned or crowded by slow
// noise. What crosses borders (tree rows, walls, lanes, piers) is worked out in world metres, so the next block carries it on.
//
//   frame(c, x, z, turn, flip)   a place of its own inside the block: (u, v) metres round its middle, +v to its front
//   run(b, axis, curve, step, each)   a line that goes on from block to block
//   choose(...)                  which composition a block gets
// Contracts, budgets and the block's tools: docs/ECLIPSE_PLAIN.md, world.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, fbm, clamp01, ease, toRoad, ROADS, REGIONS, BLOCK } = P;
  const PI = Math.PI, HALF = PI / 2, TAU = PI * 2;
  const KINDS = 24;                                  // kinds of part in one block, at most
  const keepOf = name => P.PARTS.get(name).keep;
  // Yaw that turns a thing's front (its z: a coffin's length, a log's) toward (dx, dz); and yaw that lays its width (x: a wall's run) that way.
  const facing = (dx, dz) => Math.atan2(dx, dz), along = (dx, dz) => Math.atan2(-dz, dx);
  const mod = (a, n) => ((a % n) + n) % n;

  /* ---------------------------------------------------------------- the land at large */
  // How crowded the country is here, 0..1: dense and empty stretches trade places over some 300 to 600 m.
  const crowd = (x, z, salt, seed) => ease((fbm(x / 430, z / 430, salt, seed) - .33) / .32);
  const regionCache = new Map();
  // Which of a land's own regions a place belongs to (each has its own lie of rows and lanes).
  function region(id, x, z) {
    let list = regionCache.get(id); if (!list) regionCache.set(id, list = REGIONS.map((r, i) => [...r, i]).filter(r => r[2] === id));
    let best = 1e9, found = list[0];
    for (const r of list) { const d = Math.hypot(x - r[0], z - r[1]) - r[3]; if (d < best) { best = d; found = r; } }
    return found;
  }

  // Lanes of a land's own, beside the plain's roads: curves in world metres like world.js ROADS, one every `every` metres.
  function laneMaker(salt, { every, half, sway, bend, near = 70, wander = .3 }) {
    const made = new Map(); let madeFor = null;
    const lane = (axis, k, seed) => {
      if (madeFor !== seed) { made.clear(); madeFor = seed; }
      const key = axis + k; let l = made.get(key); if (l !== undefined) return l;
      const n = axis === 'z' ? 1 : 2, S = every[n - 1], at = (k + .5 + (hash(k, n, salt, seed) - .5) * wander) * S, p1 = hash(k, n, salt + 1, seed) * TAU, p2 = hash(k, n, salt + 2, seed) * TAU;
      l = ROADS.some(r => r.axis === axis && Math.abs(r.at - at) < near) ? null
        : { axis, at, half, kind: 'lane', id: salt + key, from: -1e9, to: 1e9, k, n, c: t => at + sway * (Math.sin(t / bend + p1) * .62 + Math.sin(t / bend * 2.3 + p2) * .38) };
      made.set(key, l); return l;
    };
    // the lanes that touch a block
    return (bx, bz, seed) => {
      const list = [];
      for (const axis of ['z', 'x']) {
        const S = every[axis === 'z' ? 0 : 1], u0 = (axis === 'z' ? bx : bz) * BLOCK, mid = ((axis === 'z' ? bz : bx) + .5) * BLOCK, pad = sway + half + 4;
        for (let k = Math.floor((u0 - pad) / S) - 1; k <= Math.floor((u0 + BLOCK + pad) / S) + 1; k++) { const l = lane(axis, k, seed); if (l && l.c(mid) > u0 - pad && l.c(mid) < u0 + BLOCK + pad) list.push(l); }
      }
      return list;
    };
  }
  const noLanes = () => [];

  /* ---------------------------------------------------------------- what a block gets */
  // Blocks are dealt in nine turns, like the colours of a map: each turn leaves out what the blocks round it already have,
  // two deep, so a composition is not met again soon. Now and then (one in thirty or so) a block holds something else entirely.
  const dealt = new Map(); let dealtFor = null;
  function choose(id, bx, bz, seed) {
    if (dealtFor !== seed) { dealt.clear(); dealtFor = seed; }
    const L = LANDS[id], key = L.salt * 2097152 + (bx + 512) * 1024 + (bz + 512); let c = dealt.get(key); if (c) return c;
    const fixed = L.sure && L.sure(bx, bz, seed);
    if (fixed) c = L.plans[fixed];
    else if (rare(L, bx, bz, seed)) c = L.plans[oddity(L, bx, bz, seed)];
    else {
      const turn = mod(bx, 3) + 3 * mod(bz, 3), w = L.weights(situation(L, bx, bz, seed)), seen = {}; let sum = 0;
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if ((dx || dz) && mod(bx + dx, 3) + 3 * mod(bz + dz, 3) < turn) { const k = choose(id, bx + dx, bz + dz, seed).id; seen[k] = Math.min(seen[k] || 1, Math.max(Math.abs(dx), Math.abs(dz)) > 1 ? .05 : 1e-6); }
      for (const k in w) { if (seen[k]) w[k] *= seen[k]; sum += w[k]; }
      let r = hash(bx, bz, L.salt + 3, seed) * sum; for (const k in w) { r -= w[k]; if (r <= 0) { c = L.plans[k]; break; } }
    }
    dealt.set(key, c); return c;
  }
  const rarity = (L, bx, bz, seed) => { const h = hash(bx, bz, L.salt + 4, seed); return h < L.odds ? h : 1; };
  function rare(L, bx, bz, seed) {
    const h = rarity(L, bx, bz, seed); if (h === 1) return false;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if ((dx || dz) && rarity(L, bx + dx, bz + dz, seed) < h) return false;
    return true;
  }
  // Which rare thing: not one that stands within five blocks already.
  function oddity(L, bx, bz, seed) {
    const h = rarity(L, bx, bz, seed), out = [], from = typeof L.rare === 'function' ? L.rare(bx, bz, seed) : L.rare;
    for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) if ((dx || dz) && rarity(L, bx + dx, bz + dz, seed) < h && rare(L, bx + dx, bz + dz, seed)) out.push(oddity(L, bx + dx, bz + dz, seed));
    const left = from.filter(k => !out.includes(k)), l = left.length ? left : from;
    return l[Math.floor(hash(bx, bz, L.salt + 5, seed) * l.length)];
  }
  // What the choice may know of a block: how many roads and lanes run through it, and how crowded the country is there.
  function situation(L, bx, bz, seed) {
    const mx = (bx + .5) * BLOCK, mz = (bz + .5) * BLOCK; let roads = 0, ns = 0, ew = 0;
    const hit = r => { const v = Math.abs(r.c(r.axis === 'z' ? mz : mx) - (r.axis === 'z' ? mx : mz)) < BLOCK / 2 + 14; if (v) r.axis === 'z' ? ns++ : ew++; return v; };
    for (const r of ROADS) if (Math.abs(r.at - (r.axis === 'z' ? mx : mz)) < 200 && hit(r)) roads++;
    let lanes = 0; for (const l of L.lanes(bx, bz, seed)) if (hit(l)) lanes++;
    return { roads, lanes, ways: roads + lanes, cross: ns > 0 && ew > 0, bx, bz, seed, D: crowd(mx, mz, L.salt, seed) };
  }

  /* ---------------------------------------------------------------- working in a block */
  // c: the block's tools, and what this file adds to them. room: is a disc free of roads, lanes and things? free: and of
  // the clearings a composition wants empty? put and stand place where it is free, wall sets one piece of a run.
  function open(b, L) {
    const lanes = L.lanes(b.bx, b.bz, b.seed), empty = [], kinds = new Set(), hard = [], wishes = [];
    // (beside a landmark some of them are the landmark's)
    const most = P.LANDMARKS.some(l => Math.hypot(l.x - b.x0 - 64, l.z - b.z0 - 64) < l.r + 100) ? KINDS - 6 : KINDS;
    const c = {
      b, L, lanes, empty, kinds, hard, wishes, n: 0, D: crowd(b.x0 + 64, b.z0 + 64, L.salt, b.seed), lamps: 0,
      h: k => hash(b.bx, b.bz, L.salt + 20 + k, b.seed),
      lane: (x, z) => { let d = 1e9; for (const l of lanes) d = Math.min(d, toRoad(l, b.x0 + x, b.z0 + z)); return d; },
      way: (x, z) => Math.min(b.roadGap(x, z), c.lane(x, z)),
      room: (x, z, r, verge = .9) => x >= 0 && z >= 0 && x < BLOCK && z < BLOCK && (!lanes.length || c.lane(x, z) >= r + verge) && b.free(x, z, r, verge),
      free: (x, z, r, verge) => { for (const e of empty) if ((e[0] - x) ** 2 + (e[1] - z) ** 2 < (e[2] + r) ** 2) return false; return c.room(x, z, r, verge); },
      // (a block may hold so many kinds of thing and no more: each is a draw call. Whoever comes last goes without)
      add: (name, x, z, yaw, s = 1, y, tx, tz) => { if (!kinds.has(name)) { if (kinds.size >= most) return false; kinds.add(name); } b.add(name, x, z, yaw, s, y, tx, tz); const r = P.PARTS.get(name).reach; if (r) hard.push(x, z, r * s); c.n++; return true; },
      // r: how much ground it keeps (default: what the part asks for)
      put: (name, x, z, yaw, s = 1, y, tx, tz, r = keepOf(name) * s, verge) => { if (!c.room(x, z, r, verge)) return false; b.reserve(x, z, r); return c.add(name, x, z, yaw, s, y, tx, tz); },
      // the same, but it also keeps out of the clearings: for what fills the rest of the block
      fill: (name, x, z, yaw, s = 1, y, tx, tz, r = keepOf(name) * s, verge) => c.free(x, z, r, verge) && (b.reserve(x, z, r), c.add(name, x, z, yaw, s, y, tx, tz)),
      clear: (x, z, r) => { empty.push([x, z, r]); },
      wall: (name, x, z, yaw, s = 1, y = 0, tx = 0, tz = 0, force) => {
        const w = P.PARTS.get(name).size[0] / 2 * s, cx = Math.cos(yaw) * w, cz = -Math.sin(yaw) * w;
        if (!(force ? c.room : c.free)(x, z, .3, .3) || c.way(x + cx, z + cz) < .9 || c.way(x - cx, z - cz) < .9) return false;
        b.reserve(x, z, w * .82); return c.add(name, x, z, yaw, s, y, tx, tz);
      },
      lamp: (x, y, z, color, size) => { if (c.lamps++ < 8) b.lamp(x, y, z, color, size); },
      floor: (x, z, r, soil = .55, grass = .12) => { b.paint('soil', x, z, r, soil, .6); b.paint('grass', x, z, r, grass, .6); b.paint('tall', x, z, r * 1.15, .05, .5); }
    };
    return c;
  }
  // A place of its own in the block: u to the side, v to the front, metres from (ox, oz), turned by `turn`, mirrored by flip.
  function frame(c, ox, oz, turn = 0, flip = false) {
    const C = Math.cos(turn), N = Math.sin(turn), m = flip ? -1 : 1, b = c.b;
    const X = (u, v) => ox + u * m * C + v * N, Z = (u, v) => oz - u * m * N + v * C, Y = a => turn + m * (a || 0);
    const via = f => (name, u, v, yaw, s = 1, y = 0, tx = 0, tz = 0, ...more) => f(name, X(u, v), Z(u, v), Y(yaw), s, y, tx, tz * m, ...more);
    return {
      c, b, X, Z, Y, turn, flip, U: 40, V: 40, put: via(c.put), add: via(c.add), fill: via(c.fill), wall: via(c.wall),
      // the frame of a thing standing in this one
      sub: (u, v, yaw = 0, f = false) => frame(c, X(u, v), Z(u, v), Y(yaw), f !== flip),
      room: (u, v, r) => c.room(X(u, v), Z(u, v), r), free: (u, v, r) => c.free(X(u, v), Z(u, v), r), way: (u, v) => c.way(X(u, v), Z(u, v)),
      reserve: (u, v, r) => b.reserve(X(u, v), Z(u, v), r), clear: (u, v, r) => c.clear(X(u, v), Z(u, v), r), floor: (u, v, r, s, g) => c.floor(X(u, v), Z(u, v), r, s, g),
      paint: (ch, u, v, r, a, s) => b.paint(ch, X(u, v), Z(u, v), r, a, s),
      strip: (ch, u, v, u1, v1, w, a, s) => b.strip(ch, X(u, v), Z(u, v), X(u1, v1), Z(u1, v1), w, a, s),
      grave: (u, v) => { const x = X(u, v), z = Z(u, v); if (x > 0 && z > 0 && x < BLOCK && z < BLOCK) c.wishes.push(x, z); }, pyre: (u, v) => b.pyre(X(u, v), Z(u, v)),
      lamp: (u, y, v, color, size) => c.lamp(X(u, v), y, Z(u, v), color, size), loot: (kind, u, v) => b.loot(kind, X(u, v), Z(u, v))
    };
  }
  // Where in the block a composition stands: the largest ground beside its roads and lanes, its front toward the nearest,
  // else somewhere about the middle, turned as chance has it. No b.rnd here: P.fixed asks the same question without a block.
  function seat(L, bx, bz, seed) {
    const x0 = bx * BLOCK, z0 = bz * BLOCK, h = k => hash(bx, bz, L.salt + 40 + k, seed), box = [5, BLOCK - 5, 5, BLOCK - 5]; let front = -1, best = 1e9;
    for (const r of [...ROADS, ...L.lanes(bx, bz, seed)]) {
      const z = r.axis === 'z', t0 = z ? z0 : x0, u0 = z ? x0 : z0; if (Math.abs(r.at - u0 - 64) > 260) continue;
      let lo = 1e9, hi = -1e9; for (let i = 0; i <= 8; i++) { const v = r.c(t0 + i * 16) - u0; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      lo -= r.half + 2.5; hi += r.half + 2.5; if (hi < -30 || lo > BLOCK + 30) continue;
      const a = z ? 0 : 2, left = lo - box[a], right = box[a + 1] - hi, side = left > right;
      if (hi > box[a] && lo < box[a + 1]) { if (side) box[a + 1] = lo; else box[a] = hi; }
      const d = Math.max(0, side ? box[a + 1] - lo : hi - box[a]); if (d < best - 4 || r.kind !== 'lane' && best > -1) { best = r.kind === 'lane' ? d : -1; front = z ? (side ? HALF : -HALF) : (side ? 0 : PI); }
    }
    const [xa, xb, za, zb] = box, rx = (xb - xa) / 2, rz = (zb - za) / 2, turned = front === -1 ? Math.floor(h(0) * 4) * HALF + (h(1) - .5) * .5 : front + (h(1) - .5) * .16;
    const slack = v => Math.max(0, v - 34) * .7, x = (xa + xb) / 2 + (h(2) - .5) * 2 * slack(rx), z = (za + zb) / 2 + (h(3) - .5) * 2 * slack(rz), wide = Math.abs(Math.sin(turned)) > .7;
    const ux = Math.min(x - xa, xb - x), uz = Math.min(z - za, zb - z);
    return { x, z, turn: turned, flip: h(4) < .5, U: wide ? uz : ux, V: wide ? ux : uz, front: front !== -1 };
  }
  const place = (c, s) => Object.assign(frame(c, s.x, s.z, s.turn, s.flip), { U: s.U, V: s.V, R: Math.min(s.U, s.V), front: s.front });

  // A patch with a shore of its own rather than a disc: a middle and lobes round it, painted into a mask.
  function blot(F, ch, u, v, r, value = 1, soft = .3, lobes = 6) {
    const h = F.c.h(60) * 40; F.paint(ch, u, v, r * .74, value, soft);
    for (let i = 0; i < lobes; i++) { const a = (i + (h * (i + 3) % 1) * .7) / lobes * TAU, q = r * (.36 + (h * (i + 7) % 1) * .2); F.paint(ch, u + Math.sin(a) * r * .62, v + Math.cos(a) * r * .62, q, value, soft); }
  }
  // Black water with an uneven shore, bare under it.
  function lake(F, u, v, r) { blot(F, 'wet', u, v, r, 1, .3, 7); blot(F, 'grass', u, v, r * .92, .06, .35, 7); }

  // Reeds grow in beds, close together, thinning out to the edge.
  // (loose: keeps out of the clearings, for beds that nobody composed)
  function bed(F, u, v, n, wide = 3, s = 1, loose = false) {
    const { b } = F, plant = loose ? F.fill : F.put, a0 = b.rnd() * TAU, long = b.rand(1, 1.9);
    for (let i = 0; i < n; i++) { const a = i * 2.4 + a0, r = wide * Math.sqrt((i + .4) / n), x = Math.sin(a) * r * long, y = Math.cos(a) * r / long; plant('reeds', u + x * Math.cos(a0) + y * Math.sin(a0), v - x * Math.sin(a0) + y * Math.cos(a0), a * 3, s * (1.3 - .45 * r / wide) * b.rand(.9, 1.1), -.1, 0, 0, .4); }
  }

  // A line that runs on from block to block: pieces `step` long laid along u(t), a curve in world metres, so that the next
  // block carries it on. each(x, z, yaw, i, t): a piece's middle in this block, its length (x) along the line.
  function run(b, axis, u, step, each) {
    const z = axis === 'z', t0 = z ? b.z0 : b.x0, u0 = z ? b.x0 : b.z0;
    for (let i = Math.ceil(t0 / step - .5); (i + .5) * step < t0 + BLOCK; i++) {
      const t = (i + .5) * step, a = u(t - step / 2), e = u(t + step / 2), m = (a + e) / 2 - u0; if (m < 0 || m >= BLOCK) continue;
      if (z) each(m, t - t0, along(e - a, step), i, t); else each(t - t0, m, along(step, e - a), i, t);
    }
  }
  // Old boundaries: a wall (or a fence) on every `every` metres of the world each way, wavering, fallen in places, with a
  // way through at least every 48 m and posts beside it.
  function bounds(c, { salt, every, wander = 14, whole = 'field_wall', broken = 'field_wall_broken', post = 'iron_post', step = 4, ruin = .5, trees, often = .1, only }) {
    const { b } = c, seed = b.seed, per = Math.round(48 / step), wide = Math.ceil(7 / step);
    for (const axis of ['z', 'x']) {
      if (only && only !== axis) continue;
      const n = axis === 'z' ? 1 : 2, u0 = axis === 'z' ? b.x0 : b.z0;
      for (let k = Math.floor((u0 - 40) / every) - 1; k <= Math.floor((u0 + BLOCK + 40) / every); k++) {
        const at = (k + .5 + (hash(k, n, salt, seed) - .5) * .4) * every, u = t => at + (noise(t / 83, k + n * 9, salt + 1, seed) - .5) * wander * 2;
        run(b, axis, u, step, (x, z, yaw, i) => {
          const g = mod(i, per), gate = 1 + Math.floor(hash(Math.floor(i / per), k * 2 + n, salt + 2, seed) * (per - wide - 1));
          const dx = Math.cos(yaw) * step / 2, dz = -Math.sin(yaw) * step / 2;
          if (g >= gate && g < gate + wide) { if (post) { if (g === gate) c.fill(post, x - dx * .7, z - dz * .7, yaw, .8 + hash(i, k, salt, 1) * .3, -.1, 0, (hash(i, k, salt, 2) - .5) * .3); if (g === gate + wide - 1) c.fill(post, x + dx * .7, z + dz * .7, yaw, .8 + hash(i, k, salt, 3) * .3, -.1, 0, (hash(i, k, salt, 4) - .5) * .3); } return; }
          // trees left to grow beside it: what one sees of a boundary from far
          const q = hash(i, k * 2 + n, salt + 6, seed); if (trees && q < often) { const f = q * 50 % 1 < .5 ? 2.7 : -2.7; c.fill(trees[Math.floor(q * 997 % 1 * trees.length)], x + Math.sin(yaw) * f, z + Math.cos(yaw) * f, q * 700, .85 + (q * 313 % 1) * .5, -.06, 0, 0, .7); }
          const r = noise(i * step / 29, k * 3.7 + n, salt + 3, seed) * .7 + noise(i * step / 7, k * 1.7, salt + 4, seed) * .3;
          if (r > ruin + .22) return;
          const h = hash(i, k, salt + 5, seed); c.wall(r > ruin ? broken : whole, x, z, yaw + (h < .5 ? PI : 0) + (h - .5) * .05, 1, r > ruin ? -h * .15 : -h * .06, (h * 7 % 1 - .5) * .07, 0);
        });
      }
    }
  }
  // Something beside every road (and lane): each(x, z, yaw toward the road, side, k, h, road), every `step` metres, `off` metres
  // from its edge, on both sides; numbers in world metres, so its rhythm runs on.
  function verge(c, step, off, each, { lanes = true, roads = true } = {}) {
    const { b } = c;
    for (const r of [...(roads ? b.roads : []), ...(lanes ? c.lanes : [])]) {
      const z = r.axis === 'z', t0 = z ? b.z0 : b.x0, salt = Math.round(r.at);
      for (let k = Math.ceil(t0 / step - .5); (k + .5) * step < t0 + BLOCK; k++) for (const side of [-1, 1]) {
        const h = hash(k, salt + side, 777, b.seed), t = (k + .5) * step, u = r.c(t), s = (r.c(t + 2) - r.c(t - 2)) / 4, l = Math.hypot(1, s), nx = side / l, nt = -side * s / l, e = r.half + off;
        const x = (z ? u + nx * e : t + nt * e) - b.x0, y = (z ? t + nt * e : u + nx * e) - b.z0; if (x < 0 || y < 0 || x >= BLOCK || y >= BLOCK) continue;
        each(x, y, z ? facing(-nx, -nt) : facing(-nt, -nx), side, k, h, r);
      }
    }
  }
  // Spots where the dead may climb out: any the composition gave, then open ground until there are enough.
  function graves(c, n) {
    const { b, hard, wishes } = c; let k = 0;
    const open = (x, z) => { if (b.roadGap(x, z) < 1) return false; for (let i = 0; i < hard.length; i += 3) if ((hard[i] - x) ** 2 + (hard[i + 1] - z) ** 2 < (hard[i + 2] + 1.5) ** 2) return false; return true; };
    for (let i = 0; i < wishes.length; i += 2) if (open(wishes[i], wishes[i + 1])) { b.grave(wishes[i], wishes[i + 1]); k++; }
    for (let tries = 0; k < n && tries < 70; tries++) { const x = b.rand(5, BLOCK - 5), z = b.rand(5, BLOCK - 5); if (c.room(x, z, .6, .8) && open(x, z)) { b.grave(x, z); b.reserve(x, z, 1.2); k++; } }
  }
  // Loose growth and stones: n tries, kept where noise lets them gather.
  function scatter(c, n, list, { gather = 24, least = .45, scale = [.75, 1.3], sink = .06 } = {}) {
    const { b } = c;
    for (let i = 0; i < n; i++) {
      const x = b.rand(1, 127), z = b.rand(1, 127), h = b.rnd(), name = list[Math.floor(h * list.length)];
      if (noise((b.x0 + x) / gather, (b.z0 + z) / gather, 611, b.seed) < least) continue;
      c.fill(name, x, z, h * 99, b.rand(...scale), -sink * h);
    }
  }

  /* ---------------------------------------------------------------- small things that turn up in several lands */
  // One buried: a mound with its stone at the head. yaw: the way its feet point.
  function tomb(F, u, v, yaw, { stone, candle = .15, open: dug = 0, s = 1 } = {}) {
    const { b } = F; if (!F.room(u, v, 1.1)) return false;
    F.reserve(u, v, 1.35); const du = Math.sin(yaw), dv = Math.cos(yaw);
    if (b.rnd() < dug) { F.add('pit', u, v, yaw, s); F.paint('soil', u, v, 2.4, .9); F.paint('grass', u, v, 1.7, 0); } else F.add('mound', u, v, yaw + b.rand(-.08, .08), s * b.rand(.85, 1.15), b.rand(-.12, 0));
    F.paint('soil', u, v, 1.9, .55); F.paint('tall', u, v, 3, 0, .4); F.paint('grass', u, v, 2.2, .45, .5);
    if (stone) F.add(stone, u - du * 1.45 * s, v - dv * 1.45 * s, yaw + b.rand(-.12, .12), s * b.rand(.85, 1.15), -b.rnd() * .16, b.rand(-.13, .13), b.rand(-.12, .12));
    if (b.rnd() < candle) F.add('candles', u + du * 1.1, v + dv * 1.1 + .2, b.rnd() * 6);
    F.grave(u + du * 2, v + dv * 2);
    return true;
  }
  // Logs laid in a stack: rows of 4, 3, 2 ... along yaw.
  function stack(F, u, v, yaw, wide = 4, high = 3) {
    if (!F.room(u, v, 2.2)) return false; F.reserve(u, v, 2.7);
    const { b } = F, cu = Math.cos(yaw), cv = -Math.sin(yaw);
    for (let r = 0; r < high; r++) for (let i = 0; i < wide - r; i++) { const o = (i - (wide - r - 1) / 2) * .58, j = b.rand(-.25, .25); F.add('log', u + cu * o + Math.sin(yaw) * j, v + cv * o + Math.cos(yaw) * j, yaw + (b.rnd() < .5 ? PI : 0) + b.rand(-.03, .03), 1, r * .48); }
    return true;
  }
  // Barrels: stood in rows, some on their sides.
  function casks(F, u, v, yaw, n, rows = 2) {
    const { b } = F;
    for (let i = 0; i < n; i++) { const p = (i % Math.ceil(n / rows)) * .74, q = Math.floor(i / Math.ceil(n / rows)) * .74; F.put('barrel', u + Math.cos(yaw) * p + Math.sin(yaw) * q, v - Math.sin(yaw) * p + Math.cos(yaw) * q, b.rnd() * 6, b.rand(.94, 1.06), 0, 0, 0, .3); }
    if (b.rnd() < .8) F.put('barrel', u + Math.cos(yaw) * -1.6, v - Math.sin(yaw) * -1.6 + .8, yaw + b.rand(-.6, .6), 1, .31, HALF);
  }
  // A cart, laden with coffins, and what fell off it behind.
  function hearse(F, u, v, yaw, load = 2, spilled = 1) {
    const { b } = F; if (!F.put('cart', u, v, yaw)) return false;
    for (let i = 0; i < load; i++) F.add('coffin', u + Math.cos(yaw) * (i % 2 ? .42 : -.42) * (load > 1 ? 1 : 0), v - Math.sin(yaw) * (i % 2 ? .42 : -.42) * (load > 1 ? 1 : 0), yaw + b.rand(-.05, .05), 1, .78 + (i > 1 ? .5 : 0));
    for (let i = 0; i < spilled; i++) { const d = -3.4 - i * 2.6, s = b.rand(-.9, .9); F.put(i ? 'coffin' : 'coffin_open', u + Math.sin(yaw) * d + Math.cos(yaw) * s, v + Math.cos(yaw) * d - Math.sin(yaw) * s, yaw + b.rand(-.9, .9), 1, 0, 0, 0, 1); }
    return true;
  }
  // Where the trees have a branch a rope could be tied to, with nothing under it: [x, y, z] in the tree's own space
  // (measured from the shapes, scripts/plain/build; lowest first).
  const LIMBS = {
    orchard_a: [[.3, 2.6, -1.4], [2, 3, .8], [-.8, 3.1, 1.9], [-1.7, 3.2, -.4], [.2, 3.7, 1.1]],
    orchard_b: [[2.4, 2.6, -.2], [.7, 2.6, .9], [-1.9, 3, .9], [-1.1, 3, 1.3], [.1, 3.4, -1.6], [-.7, 3.6, -1.1]],
    tree_a: [[-4.5, 3.4, 1.3], [-3.5, 3.5, 1], [3, 3.5, .3], [1.9, 3.6, 0], [3.8, 3.9, .4], [4.8, 4, .6], [3.1, 4.3, -.4], [0, 5, 2.7], [.8, 5.1, -3.4], [1.9, 5.5, -.9], [5.7, 5.5, .2], [-3.7, 5.5, 2.4], [4.9, 5.5, 1.4], [-1.9, 7.5, 1.1]],
    tree_b: [[4.3, 3.5, 1.5], [3.7, 3.9, 1.1], [3.8, 4.2, 2.1], [6, 4.2, 1.4], [4.4, 4.5, -2.2], [4.5, 4.6, 2.2], [4.2, 4.6, -1.5], [5.9, 4.8, -2.3], [3.6, 6, 0], [5, 6.1, -.7], [6.4, 6.8, -.9], [2.2, 6.9, .8], [6.3, 7.4, .7], [2.3, 7.4, -.9]],
    tree_c: [[1, 4.1, .8], [-1.6, 4.6, -.8], [1.2, 5.9, -.4], [-1.5, 6.7, .7], [4.8, 6.9, 1.5], [1.9, 7.3, .5], [-4.9, 7.6, 1.8]]
  };
  // A tree with n hanging from it, the lowest branches first. Returns whether the tree found room.
  function gibbet(F, name, u, v, yaw, s, n, from = 0) { if (!F.put(name, u, v, yaw, s, -.05)) return false; dangle(F, name, u, v, yaw, s, n, from); return true; }
  function dangle(F, name, u, v, yaw, s, n, from = 0) {
    const x = F.X(u, v), z = F.Z(u, v), a = F.Y(yaw), C = Math.cos(a), N = Math.sin(a), l = LIMBS[name];
    for (let i = 0; i < n; i++) { const p = l[(i + from) % l.length]; F.c.add('shroud_hung', x + (p[0] * C + p[2] * N) * s, z + (p[2] * C - p[0] * N) * s, i * 2.3 + yaw, Math.min(1.12, (p[1] * s - .2) / 2.2) * (.9 + (i * 7 % 5) * .025), p[1] * s - .05); }
  }
  // A lamp post; its lantern hangs out over its own right hand, and that is where the light sits.
  function lamppost(F, u, v, yaw, { lit = true, s = 1, y = -.05, lean = 0, color = 0, size = 2.5 } = {}) {
    if (!F.put('lamp_post', u, v, yaw, s, y, 0, lean, .5, .2)) return false;
    if (lit) { const a = F.Y(yaw), l = F.flip ? -lean : lean, d = (.56 * Math.cos(l) - 4 * Math.sin(l)) * s; F.c.lamp(F.X(u, v) + Math.cos(a) * d, y + (4 * Math.cos(l) + .56 * Math.sin(l)) * s, F.Z(u, v) - Math.sin(a) * d, color, size); }
    return true;
  }
  // A house and what goes with it. Its frame has +v out of the door; keeps its own ground.
  const HOUSE = { house_a: [8, 6.4, 6], house_b: [6.4, 8.6, 6.4], house_c: [9, 7, 6.4], barn: [10, 15, 9.4] };
  function house(F, name, u, v, yaw, { lit = false, coffin = 0, goods = true, s = 1 } = {}) {
    const [w, d, r] = HOUSE[name].map(k => k * s), { b } = F; if (!F.put(name, u, v, yaw, s, 0, 0, 0, r)) return null;
    const H = F.sub(u, v, yaw, b.rnd() < .5); F.floor(u, v, r + .6, .6, .04);
    H.strip('grass', 0, d / 2, 0, d / 2 + 5, 1.2, .1); H.strip('soil', 0, d / 2, 0, d / 2 + 5, 1.1, .7); H.strip('tall', 0, d / 2, 0, d / 2 + 5, 1.5, 0);
    if (goods && name !== 'house_c') { H.add('bench', -w / 2 + 1.4, -d / 2 + .9, 0); if (b.rnd() < .5) H.add('crate', w / 2 - .9, -d / 2 + 1, b.rand(-.3, .3)); }
    if (lit) { H.add('candles', -w / 2 + 1.4, -d / 2 + .9, 0, 1, .47); H.lamp(-w / 2 + 1.6, 1.3, -d / 2 + 1.6, 0, 1.5); }
    if (coffin) {                                    // set out before the door, a little to one side
      const open = b.rnd() < .3; H.add(open ? 'coffin_open' : 'coffin', w * .5 - .9, d / 2 + 1.5, HALF + b.rand(-.14, .14));
      if (coffin > 1) H.add('coffin', w * .5 - 1.1, d / 2 + 2.5, HALF + b.rand(-.3, .3), .74);
      H.add('candles', w * .5 - 2.4, d / 2 + 1.3, b.rnd() * 6);
    }
    return H;
  }

  const LANDS = {};
  // Lays out a land: its compositions by name, how often each is wanted (weights), and the odds of something rare.
  function country(id, def) { for (const k in def.plans) def.plans[k] = Object.freeze({ id: k, make: def.plans[k] }); LANDS[id] = def; }

  /* ================================================================ the orchard */
  // Apple rows gone wild. They run on through the whole orchard at one lie; what is missing from a row has a stump, a bush
  // or a grave in its place.
  const ROW = 9.4, STEP = 7.9;                       // metres between rows, between the trees of one
  const lie = (r, seed) => (hash(r[4], 1, 101, seed) - .5) * .5 + (hash(r[4], 2, 101, seed) < .7 ? 0 : HALF);
  // Every place of the lattice in this block: each(x, z, i, j, h, yaw of the row).
  function lattice(c, each) {
    const { b } = c, r = region('orchard', b.x0 + 64, b.z0 + 64), a = lie(r, b.seed), C = Math.cos(a), N = Math.sin(a), dx = b.x0 - r[0], dz = b.z0 - r[1];
    let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
    for (const [x, z] of [[0, 0], [BLOCK, 0], [0, BLOCK], [BLOCK, BLOCK]]) { const s = (dx + x) * C - (dz + z) * N, t = (dx + x) * N + (dz + z) * C; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const bend = s => (noise(s / 74, r[4], 103, b.seed) - .5) * 11;
    for (let i = Math.floor(s0 / STEP); i <= Math.ceil(s1 / STEP); i++) {
      const w = bend(i * STEP);
      for (let j = Math.floor((t0 - 6) / ROW); j <= Math.ceil((t1 + 6) / ROW); j++) {
        const h = hash(i, j, 105 + r[4], b.seed), s = i * STEP + (h - .5) * 1.1, t = j * ROW + w + (h * 13 % 1 - .5) * .9, x = r[0] + s * C + t * N - b.x0, z = r[1] - s * N + t * C - b.z0;
        if (x >= 0 && z >= 0 && x < BLOCK && z < BLOCK) each(x, z, i, j, h, a);
      }
    }
  }
  // The rows of one block. o.alive: how many trees stand (else it follows the land's own crowding); o.stumps, o.graves: what
  // is in the gaps; o.each(x, z, i, j, h, yaw): a chance to do something at a tree first (true: nothing more there).
  function rows(c, o = {}) {
    const { b } = c;
    lattice(c, (x, z, i, j, h, yaw) => {
      if (o.each && o.each(x, z, i, j, h, yaw)) return;
      const D = crowd(b.x0 + x, b.z0 + z, c.L.salt, b.seed), alive = (o.alive ?? .2 + D * .4) * .61, k = h * 101 % 1, s = .84 + (h * 37 % 1) * .42;
      // (gaps come in runs, not one by one)
      const gone = noise(i * .36, j * .4, 107, b.seed) * .66 + k * .34;
      if (gone < alive) {
        const dead = h * 53 % 1, name = dead < .035 ? 'snag' : dead < .52 ? 'orchard_a' : 'orchard_b';
        c.fill(name, x, z, h * 77, s * (name === 'snag' ? .8 : 1), -.05, (h * 19 % 1 - .5) * .24, (h * 23 % 1 - .5) * .24);
      } else if (gone < alive + (o.stumps ?? .05)) c.fill('stump', x, z, h * 9, .55 + s * .2, -.12);
      else if (gone < alive + (o.stumps ?? .05) + (o.graves ?? .05)) { if (c.free(x, z, 1.6)) tomb(Whole(c), x, z, yaw + (h < .5 ? 0 : PI) + HALF, { stone: k < .55 ? 'war_stone' : k < .8 ? 'head_a' : null, candle: .1 }); }
      else if (gone < alive + .15) c.fill('bush', x, z, h * 9, .7 + k * .6, -.08);
    });
  }
  // The block's own square as a frame, for the small things that ask for one.
  const Whole = c => c.whole || (c.whole = frame(c, 0, 0));
  // A picker's ladder: a length of old fence stood on end against a tree at (u, v), on the side `a`.
  const ladder = (F, u, v, a, far = 1.15) => F.add('rail_fence_broken', u + Math.sin(a) * far + Math.cos(a) * .5, v + Math.cos(a) * far - Math.sin(a) * .5, a, 1.05, 1.45, -.27, HALF);
  // Fruit nobody came back for: boxes and barrels under the trees.
  function windfall(F, u, v, n) { const { b } = F; for (let i = 0; i < n; i++) F.put(b.rnd() < .6 ? 'crate' : 'barrel', u + b.rand(-2.4, 2.4), v + b.rand(-2.4, 2.4), b.rnd() * 6, b.rand(.8, 1), -.04, 0, 0, .55); }

  country('orchard', {
    salt: 1100, odds: .075, lanes: noLanes, rare: ['feast', 'crowntree', 'bearers'],
    weights: s => ({ rows: 1.1, press: 1, wrongway: .9, hungrow: 1.1, walled: 1, felled: .8, cottage: 1, coffins: 1, paddock: .6 + (1 - s.D) * .7 }),
    fences(c) { bounds(c, { salt: 121, every: 232, ruin: .5, trees: ['tree_a', 'tree_b', 'snag', 'tree_a'], often: .13 }); },
    after(c) { scatter(c, 16, ['bush', 'bush', 'branches', 'rock_b'], { least: .5 }); },
    verge(c) {
      // the first trees lean over the road, and between them a stone, a crate, a heap of earth
      verge(c, 14, 3.4, (x, z, yaw, side, k, h) => {
        if (h < .34) c.fill('orchard_' + (h < .17 ? 'a' : 'b'), x, z, h * 50, .95 + h, -.05, 0, .1);
        else if (h < .5) tomb(Whole(c), x, z, yaw, { stone: h < .42 ? 'head_a' : 'war_stone', candle: .3 });
        else if (h < .56) c.fill('crate', x, z, h * 60, 1);
      });
    },
    plans: {
      // Nothing but the rows. Down one alley the graves lie two by two, and at one tree the picking stopped halfway.
      rows(F, c, o) {
        const { b } = c, side = b.rand(-6, 6); let n = 0;
        const pick = Math.floor(c.h(1) * 5);
        lattice(c, (x, z, i, j, h, yaw) => { if (mod(j, 5) !== pick || n > 16 || h < .3) return; const ax = x + Math.sin(yaw) * ROW / 2, az = z + Math.cos(yaw) * ROW / 2; for (const d of [-1.1, 1.1]) if (tomb(Whole(c), ax + Math.cos(yaw) * d, az - Math.sin(yaw) * d, yaw, { stone: h < .8 ? 'war_stone' : 'head_a', candle: .12 })) n++; });
        if (F.put('orchard_a', side, 2, 1, 1.25)) { ladder(F, side, 2, .3); windfall(F, side + 2, 5, 4); F.put('shroud', side - 2.6, 4.2, .8); F.lamp(side + .4, 1.9, 3, 0, .8); F.add('lantern', side + 1.5, 4, 0); if (c.h(2) < .3) F.loot('med', side + 3.2, 6.5); }
        o.alive = .5 + c.D * .16; o.shut = true;
      },
      // The cider press: a barn, a vat between two posts under its beam, casks in ranks, a cart that was being loaded.
      press(F, c, o) {
        const { b } = c, d = Math.min(12, F.V - 14); F.clear(0, 0, 19);
        house(F, 'barn', -7, -d, .06, { goods: false });
        F.floor(3, 4, 15, .5, .25); F.strip('track', 2, 6, 6, F.V + 14, 2.4, .8);
        const u = 7.5, v = -4;                         // the press
        if (F.put('barrel', u, v, 0, 2.5, -.1)) { for (const s of [-1, 1]) F.put('mooring_post', u + s * 1.5, v, 0, 2.05, -.2, 0, 0, .3); F.add('log', u, v, HALF, .8, 3.05); F.add('log', u, v + .55, HALF, .8, 2.98); F.paint('soil', u, v + 1, 4, 1); F.paint('wet', u + 1, v + 2.4, 2.4, .7); }
        casks(F, 11, 4, HALF * .1, 8); casks(F, -14, 6, HALF + .1, 6); F.put('barrel', 9.5, 9, .6, 1, .31, HALF); F.put('barrel', 1.8, 11.6, 2, 1, .31, HALF);
        if (F.put('cart', 0, 8.5, .5)) for (const [x, z] of [[-.4, .5], [.4, .45], [0, -.35]]) F.add('barrel', x + .2, 8.5 + z, 0, .95, .78);
        for (let i = 0; i < 4; i++) F.put('crate', 3 + i * 1.02, -9 + b.rand(-.2, .2), b.rand(-.1, .1), 1, 0, 0, 0, .5); F.add('crate', 3.5, -9, .1, 1, .8); F.add('crate', 5.5, -8.95, -.1, 1, .8);
        F.put('well', 13, -10, .3); F.put('bench', 3.6, -6, 0); F.put('hay_bale', -15, -1, 1); F.put('hay_bale', -14.4, -2.8, .3);
        F.lamp(-7, 2.4, -d + 3, 0, 2.2); F.lamp(u, 2.2, v + .8, 1, .9); F.add('candles', 3.6, -6, 0, 1, .47);
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) F.wall(i === 2 ? 'field_wall_broken' : 'field_wall', s * 19.4, -14 + i * 4, HALF + b.rand(-.03, .03));
        for (const p of [[0, 3], [6, 12], [-9, 11], [12, 0], [-3, 14]]) F.grave(...p); if (c.h(3) < .22) F.loot('ammo', -7, -d - 3);
        o.alive = .55 + c.D * .2;
      },
      // Four scarecrows look out over the trees as they should. The fifth has turned round.
      wrongway(F, c, o) {
        const { b } = c, R = Math.min(17, F.R); F.clear(0, 0, R); F.paint('grass', 0, 0, R, .7);
        for (let i = 0; i < 5; i++) { const u = (i - 2) * 5.4 - 1, v = -Math.abs(i - 2) * .9 + 5; F.put('scarecrow', u, v, i === 3 ? PI + b.rand(-.08, .08) : b.rand(-.1, .1), i === 3 ? 1.62 : b.rand(1.25, 1.4), 0, b.rand(-.05, .05), b.rand(-.09, .09)); }
        // what it looks at: graves in a fan, their stones to it
        for (let r = 0; r < 3; r++) for (let i = 0; i < 4 + r; i++) { const a = (i - (3 + r) / 2) * .34, q = 7.5 + r * 3.6; if (b.rnd() < .86) tomb(F, 4.4 - Math.sin(a) * q, 5 - Math.cos(a) * q, a, { stone: r ? 'war_stone' : 'head_a', candle: .16 }); }
        F.add('candles', 4.4, 4.2, 0); F.lamp(4.4, .5, 3.9, 0, 1); if (c.h(3) < .14) F.loot('cells', 4.4, 6.6);
        o.alive = .5 + c.D * .2;
      },
      // One row bears. Every tree of it, and only of it, has its dead; candles below, in a line that runs out of sight.
      hungrow(F, c, o) {
        const { b } = c; let best = 1e9, row = 0; lattice(c, (x, z, i, j) => { const d = Math.hypot(x - F.X(0, 0), z - F.Z(0, 0)); if (d < best) { best = d; row = j; } });
        o.alive = .42 + c.D * .2; let n = 0; const W = Whole(c);
        o.each = (x, z, i, j, h, yaw) => {
          if (j === row) {
            if (!gibbet(W, h < .5 ? 'orchard_a' : 'orchard_b', x, z, h * 44, 1.16 + h * .2, 2 + (h * 29 % 1 < .4 ? 1 : 0), Math.floor(h * 60))) return true;
            c.add('candles', x + Math.sin(yaw) * 1.6, z + Math.cos(yaw) * 1.6, h * 9); if (n++ % 2 === 0) c.lamp(x + Math.sin(yaw) * 1.6, .4, z + Math.cos(yaw) * 1.6, 0, .9);
            b.paint('soil', x, z, 2.6, .8); b.paint('grass', x, z, 2.4, .1); return true;
         
      }
          // (the alleys on both sides of it are kept open: it is seen from far)
          return Math.abs(j - row) === 1 && h < .55;
        };
      },
      // A walled garden with four alleys, its trees still in order; a stone bed in the middle.
      walled(F, c, o) {
        const { b } = c, R = Math.floor(Math.min(23, F.R - 1.5) / 4) * 4 - .5; F.clear(0, 0, R * 1.32);
        for (let k = 0; k < 4; k++) { const S = F.sub(0, 0, k * HALF); for (let i = 0; i < R / 2; i++) { const u = -R + 2 + i * 4; if (Math.abs(u) < (k === 0 ? 4.4 : 3.4)) continue; S.wall(b.rnd() < (k === 2 ? .4 : .16) ? 'field_wall_broken' : 'field_wall', u, R, b.rand(-.02, .02) + (b.rnd() < .5 ? PI : 0), 1, -b.rnd() * .06, 0, 0, true); }
          for (const s of [-1, 1]) S.put('iron_post', s * (k === 0 ? 3.4 : 2.9), R, 0, .95, -.06, 0, b.rand(-.08, .08)); S.strip('track', 0, 3, 0, R + 3, 1.6, .55);
      }
        F.put('sarcophagus', 0, 0, 0, 1.2); F.put('mourner', 0, -3.1, 0, 1.05); F.add('candles', 1.2, 1.6, 0); F.add('candles', -1.1, 1.8, 2); F.lamp(0, 1.3, 1.2, 0, 1.6);
        const n = R > 18 ? 3 : 2; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const [p, q] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) if (b.rnd() < .88) F.put(b.rnd() < .5 ? 'orchard_a' : 'orchard_b', p * (5 + i * 5.6), q * (5 + j * 5.6), b.rnd() * 6, b.rand(.86, 1.05), 0, 0, b.rand(-.05, .05));
        F.put('bench', 3.4, 1, -HALF); F.put('bench', -3.4, 1, HALF); if (c.h(3) < .17) F.loot('med', 0, -5);
        for (const p of [[0, 5], [3, -8], [-8, 0], [8, -2], [0, R - 3]]) F.grave(...p); o.alive = .3 + c.D * .2; o.stumps = .16;
      },
      // Cut down, all of it, as far as one sees; the logs stacked, one tree spared.
      felled(F, c, o) {
        const { b } = c; o.alive = 0; o.stumps = .42; o.graves = .04; F.clear(0, 0, 7);
        gibbet(F, b.rnd() < .5 ? 'orchard_a' : 'orchard_b', 0, 0, 1, 1.45, 1, Math.floor(b.rnd() * 6)); F.put('bench', -1.8, 2.4, .2); F.add('coffin_open', 2.6, 1.6, .5); F.add('candles', .8, 2.6, 0); F.lamp(.8, .4, 2.6, 0, 1);
        for (let i = 0; i < 4; i++) { const a = .7 + i * 1.62 + b.rand(-.3, .3), r = b.rand(14, Math.min(30, F.R)); stack(F, Math.sin(a) * r, Math.cos(a) * r, a + b.rand(-.4, .4), 5, 3 + (i & 1)); }
        if (F.put('cart', 9, 6, 2.2)) for (let i = 0; i < 2; i++) F.add('log', 9 + (i - .5) * .5, 6 + (i - .5) * .4, 2.2, .72, .82);
        for (let i = 0; i < 9; i++) c.fill('branches', b.rand(4, 124), b.rand(4, 124), b.rnd() * 6, b.rand(.9, 1.4)); if (c.h(3) < .17) F.loot('ammo', 10.5, 9);
      },
      // Somebody's cottage with the trees grown up to its walls, the family beside it in order of size.
      cottage(F, c, o) {
        const { b } = c, back = -Math.min(7, F.V - 12); F.clear(0, 0, 15);
        house(F, b.rnd() < .75 ? 'house_a' : 'house_c', 0, back, b.rand(-.08, .08), { lit: true, coffin: 1 }); F.floor(0, back + 9, 7, .4, .4); F.strip('track', 0, back + 5, b.rand(-3, 3), F.V + 12, 1.7, .7);
        for (let i = 0; i < 5; i++) { const s = 1.12 - i * .15; tomb(F, 9.5 + i * 2.2, back + 1 + i * .2, 0, { stone: i < 2 ? 'head_a' : 'war_stone', s, candle: .5, open: i === 4 ? 1 : 0 }); }
        F.put('well', -9.5, back + 7, 0); casks(F, 7, back - .6, HALF, 4, 1); F.put('bench', -6.4, back + 4.8, .1); F.put('crate', -6.6, back - 1.6, .3);
        for (const [u, v] of [[-7, back - 8], [6.5, back - 8.5], [-13, back - 3], [13.5, back + 9], [-12.5, back + 13]]) F.put(b.rnd() < .5 ? 'orchard_a' : 'orchard_b', u + b.rand(-1, 1), v, b.rnd() * 6, b.rand(1.1, 1.35), -.05, 0, b.rand(-.1, .1));
        for (let i = 0; i < 3; i++) for (const s of [-1, 1]) F.wall(b.rnd() < .3 ? 'field_wall_broken' : 'field_wall', s * (5.2 + i * 4), back + 15.5 + b.rand(-.2, .2), b.rand(-.05, .05));
        ladder(F, -7, back - 8, 0); if (c.h(3) < .22) F.loot(b.pick(['med', 'ammo']), 0, back - .5); o.alive = .55 + c.D * .15;
        for (const p of [[3, back + 9], [-4, back + 11], [-13, back + 6]]) F.grave(...p);
      },
      // Boxes set out for the picking: a coffin under every tree of three rows, and the cart that fetches them.
      coffins(F, c, o) {
        const { b } = c; let best = 1e9, row = 0; lattice(c, (x, z, i, j) => { const d = Math.hypot(x - F.X(0, 0), z - F.Z(0, 0)); if (d < best) { best = d; row = j; } });
        let n = 0; const W = Whole(c); F.clear(0, F.R * .2, 4.5); hearse(F, 0, F.R * .2, .4, 4, 1); F.put('coffin_stack', 3.4, F.R * .2 + 2.6, .7);
        o.alive = .44 + c.D * .2;
        o.each = (x, z, i, j, h, yaw) => {
          if (Math.abs(j - row) > 1 || h > .93) return false; if (!c.fill(h < .47 ? 'orchard_a' : 'orchard_b', x, z, h * 60, .95 + h * .25)) return true;
          if (n < 34 && c.room(x + Math.sin(yaw) * 1.9, z + Math.cos(yaw) * 1.9, .9)) { const k = h * 31 % 1; W.put(k < .36 ? 'coffin_open' : 'coffin', x + Math.sin(yaw) * 1.9, z + Math.cos(yaw) * 1.9, yaw + HALF + (k - .5) * .3, 1, 0, 0, 0, .9); n++; if (k > .82) { ladder(W, x, z, yaw + PI); } if (k < .1) W.add('shroud', x + Math.sin(yaw) * 3.1, z + Math.cos(yaw) * 3.1, k * 60); }
          return true;
        };
        if (c.h(3) < .17) F.loot('cells', -2.6, F.R * .2 + 1);
      },
      // Grass between fences, bales going black, one tree in the middle of nothing.
      paddock(F, c, o) {
        const { b } = c, U = Math.floor(Math.min(34, F.U) / 3) * 3 - 1.5, V = Math.floor(Math.min(28, F.V) / 3) * 3 - 1.5; F.clear(0, 0, Math.max(U, V) + 3); F.paint('grass', 0, 0, U, .8); F.paint('tall', 0, 0, U, .1);
        for (const [n, w, d] of [[0, U, V], [1, V, U], [2, U, V], [3, V, U]]) { const S = F.sub(0, 0, n * HALF), gap = b.rand(-w * .6, w * .6); for (let u = -w + 1.5; u < w; u += 3) { if (Math.abs(u - gap) < 4 || b.rnd() < .12) continue; S.wall(b.rnd() < .2 ? 'rail_fence_broken' : 'rail_fence', u, d, b.rand(-.03, .03), 1, -b.rnd() * .1, b.rand(-.08, .08), 0, true); } }
        gibbet(F, 'tree_b', -U * .3, -V * .2, 0, 1.05, 1); F.put('bench', -U * .3 + 1.6, -V * .2 + 1, .8);
        for (let i = 0; i < 7; i++) F.put('hay_bale', b.rand(-U + 4, U - 4), b.rand(-V + 4, V - 4), b.rnd() * 6, b.rand(.9, 1.1), -.08); F.put('scarecrow', U * .4, V * .3, 0, 1.1, 0, 0, .1);
        for (let i = 0; i < 3; i++) tomb(F, U * .45 + i * 2.3, -V * .5, .2, { stone: 'war_stone' }); if (c.h(3) < .14) F.loot('ammo', -U * .3 - 2, -V * .2);
        o.alive = .3 + c.D * .25;
      },

      /* ---------- once in a long while ---------- */
      // A long table is laid between the rows, for as many as will come.
      feast(F, c, o) {
        const { b } = c, L = Math.floor(Math.min(22, F.U - 2) / 2.2); F.clear(0, 0, 10); for (const s of [-.6, .6]) F.clear(L * 2 * s, 0, 9); F.floor(0, 0, 8, .3, .5);
        for (let i = -L >> 1; i <= L >> 1; i++) { const u = i * 2.15; if (!F.put('coffin', u, 0, HALF + b.rand(-.02, .02), 1.05, .3, 0, 0, .9)) continue; F.add('crate', u - .55, 0, 0, .5, -.05); F.add('crate', u + .55, 0, 0, .5, -.05); if (mod(i, 2) === 0) F.add('candles', u, 0, i, .9, .82); if (mod(i, 3) === 0) F.lamp(u, 1.2, 0, 0, 1.2);
          for (const s of [-1, 1]) if (b.rnd() < .85) F.add('bench', u, s * 1.35, (s > 0 ? PI : 0) + b.rand(-.06, .06) * (b.rnd() < .2 ? 6 : 1));
      }
        const e = (L >> 1) * 2.15 + 2.4; F.put('scarecrow', -e, 0, HALF, 1.25); F.put('scarecrow', e, 0, -HALF, 1.25);
        for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const u = (i - 2) * 7.2; gibbet(F, i & 1 ? 'orchard_a' : 'orchard_b', u, s * 7.4, i, 1.25, 1, i); }
        F.loot('med', e - 1, 2.6); for (const p of [[0, 4], [-8, 4], [8, -4], [12, 4], [-12, -4]]) F.grave(...p); o.alive = .6;
      },
      // The mother of the orchard: one huge tree with a ring of them hanging from it, all turned to the trunk.
      crowntree(F, c, o) {
        const { b } = c, R = Math.min(24, F.R); F.clear(0, 0, R); F.paint('grass', 0, 0, R * .9, .25); F.paint('soil', 0, 0, R * .5, .7); F.paint('tall', 0, 0, R, .05);
        gibbet(F, 'tree_a', 0, 0, 0, 1.5, 14);
        for (let i = 0; i < 18; i++) { const a = (i + .5) / 18 * TAU; if (Math.abs(i - 9) < 1) continue; tomb(F, Math.sin(a) * 11.5, Math.cos(a) * 11.5, a + PI, { stone: null, candle: 1 }); if (i % 5 === 0) F.lamp(Math.sin(a) * 11, .5, Math.cos(a) * 11, 0, 1.1); }
        F.put('kneeler', 0, 4.4, PI, 1); F.loot('ammo', 2.2, 4.8); o.alive = .55;
      },
      // A funeral on its way between the trees: coffins on the shoulders of scarecrows, four to each.
      bearers(F, c, o) {
        const { b } = c, n = 4; for (let i = 0; i < n; i++) F.clear(0, (i - 1.5) * 8, 6.5); F.strip('track', 0, -26, 0, 26, 2.6, .7); F.strip('grass', 0, -26, 0, 26, 3, .3);
        for (let i = 0; i < n; i++) { const v = (i - 1.5) * 7.6; F.add('coffin', 0, v, 0, 1.15, 1.52); for (const [x, z] of [[-.62, .8], [.62, .8], [-.62, -.8], [.62, -.8]]) F.put('scarecrow', x, v + z, b.rand(-.06, .06), .92, 0, b.rand(-.03, .06), 0, .2); if (i !== 1) F.lamp(0, 2.4, v, 0, 1); F.add('candles', 0, v, 0, .8, 2.08); }
        F.put('scarecrow', 0, 1.5 * 7.6 + 5, 0, 1.35, 0, .12); F.put('lantern', .9, 1.5 * 7.6 + 6.4, 0, 1.4); for (let i = 0; i < 6; i++) F.put('mourner', (i & 1 ? 1 : -1) * 4.6, (i - 2.5) * 5, i & 1 ? -HALF : HALF, .95);
        tomb(F, 0, 1.5 * 7.6 + 10, 0, { open: 1 }); F.loot('cells', 3, 1.5 * 7.6 + 9); o.alive = .62;
      }
    },
    fill: rows
  });

  /* ================================================================ the village */
  // Lanes with houses facing them, laid out in lots along each road and lane in world metres, so a street goes on through
  // the next block; behind them yards, gardens, paddocks. Before every door stands a coffin.
  const villageLanes = laneMaker(1310, { every: [384, 448], half: 3.1, sway: 15, bend: 68, near: 170 });
  const LOT = 16.4;
  // o: what the street is like here. o.home: share of lots with a house, o.kinds: which, o.both: both sides, o.lamps,
  // o.coffins, o.burnt; o.lot(H, h, k, side): takes a lot for something else (true: done).
  function street(c, o) {
    const { b } = c; let lamps = 0;
    for (const w of [...b.roads, ...c.lanes]) {
      const z = w.axis === 'z', t0 = z ? b.z0 : b.x0, id = Math.round(w.at);
      if (w.kind === 'lane') paveLane(c, w);
      for (let k = Math.ceil(t0 / LOT - .5) - 1; (k + .5) * LOT < t0 + BLOCK + LOT; k++) for (const side of [-1, 1]) {
        const h = hash(k, id + side, 1331, b.seed), h2 = h * 29 % 1, h3 = h * 113 % 1, t = (k + .5) * LOT + (h2 - .5) * 2, u = w.c(t), sl = (w.c(t + 2) - w.c(t - 2)) / 4, l = Math.hypot(1, sl), nu = side / l, nt = -side * sl / l;
        const at = e => { const d = w.half + e; return z ? [u + nu * d - b.x0, t + nt * d - b.z0] : [t + nt * d - b.x0, u + nu * d - b.z0]; }, mine = p => p[0] >= 0 && p[1] >= 0 && p[0] < BLOCK && p[1] < BLOCK;
        const yaw = z ? facing(-nu, -nt) : facing(-nt, -nu), D = crowd(b.x0 + 64, b.z0 + 64, c.L.salt, b.seed);
        // the street's edge: a lamp post every third lot, on alternate sides
        const lp = at(1.5); if (o.lamps !== 0 && mod(k + (side > 0 ? 2 : 0), 4) === 0 && mine(lp) && lamps < 6) {
          const dead = h3 < (o.lamps === 2 ? .15 : .5), off = frame(c, lp[0], lp[1], yaw).sub(LOT * .46, 0);
          if (lamppost(off, 0, 0, b.rand(-.2, .2) - HALF, { lit: !dead, s: b.rand(.94, 1.04), lean: dead ? b.rand(-.16, .16) : b.rand(-.03, .03), color: h2 < .8 ? 0 : 2 })) lamps++;
       
      }
        const back = h3 * 2.2, p = at(1.1 + 6.4 + back); if (!mine(p)) continue;
        const H = frame(c, p[0], p[1], yaw, h2 < .5), home = Math.min(.9, (o.home ?? .38 + D * .5) + (w.kind === 'lane' || o.home === 0 ? 0 : .2));
        if (o.lot && o.lot(H, h, k, side, D, w)) continue;
        if (o.crofts !== 0 && !o.burnt) croft(c, H, k, h2, h3);
        if (h < home) {
          const list = o.kinds || ['house_a', 'house_a', 'house_b', 'house_c'], name = list[Math.floor(h2 * list.length)];
          if (!c.free(p[0], p[1], HOUSE[name][2] - .4)) continue;
          const gable = h3 * 7 % 1 < .26, Q = house(H, name, 0, 0, (h3 - .5) * .16 + (gable ? HALF * (h2 < .5 ? 1 : -1) : 0), { s: .92 + (h * 41 % 1) * .17, lit: h3 < (o.lit ?? .22), coffin: o.coffins === 0 ? 0 : h2 < .16 ? 2 : 1 }); if (!Q) continue;
          yard(c, Q, name, h, h3, o);
        } else if (h < home + .14) garden(c, H, h2, h3);
        else if (h < home + .22 && c.free(p[0], p[1], 3)) { H.put('chimney', 0, -1, h3 * .3); H.put('rubble', 2.6, .6, h * 9); H.put('rubble', -2.2, -2.6, h2 * 9, .9); H.floor(0, -.5, 5, .7, .2); if (o.coffins !== 0) H.put('coffin', 1.6, 4.8, HALF); H.put('snag', -4, -4, 0, .8); }
        else { for (let i = -1; i <= 1; i++) H.wall(h3 * 10 % 1 < .4 ? 'field_wall_broken' : 'field_wall', i * 4 + .5, 3.6, 0, 1, -h2 * .1); H.fill(h2 < .4 ? 'orchard_b' : h2 < .75 ? 'tree_b' : 'snag', h3 * 6 - 3, -1.5, h * 9, .9 + h3 * .35); }
      }
    }
  }
  // The strip of land that went with the house: old rails running back from the street, a few trees, something left out there.
  function croft(c, H, k, h2, h3) {
    const { b } = c, n = 4 + Math.floor(h3 * 6);
    if (mod(k, 2) === 0) for (let i = 0; i < n; i++) if (b.rnd() < .84) H.wall(b.rnd() < .3 ? 'rail_fence_broken' : 'rail_fence', LOT / 2, -10 - i * 3 - i * i * .02, HALF + b.rand(-.05, .05), 1, -b.rnd() * .1, b.rand(-.08, .08));
    const t = Math.floor(h2 * 3.4); for (let i = 0; i < t; i++) H.fill(b.rnd() < .5 ? 'orchard_a' : 'orchard_b', b.rand(-5.4, 5.4), -14 - i * 6.6 - b.rnd() * 2.4, b.rnd() * 6, b.rand(.8, 1.1), -.05, 0, b.rand(-.08, .08));
    const v = -14 - t * 6.6 - 4, q = h3 * 11 % 1; if (q < .16) H.put('scarecrow', 0, v, 0, 1.15, 0, 0, .06); else if (q < .3) H.put('hay_bale', 1, v, q * 40, 1); else if (q < .4) H.put('well', -2, v, 0); else if (q < .56) tomb(H, 1, v, .1, { stone: 'war_stone', candle: .3 });
  }
  // The lane under one's feet: ruts, mud at their edge, no grass.
  function paveLane(c, w) {
    const { b } = c, z = w.axis === 'z', t0 = z ? b.z0 : b.x0, u0 = z ? b.x0 : b.z0;
    for (let t = 0; t < BLOCK; t += 16) {
      const a = w.c(t0 + t) - u0, e = w.c(t0 + t + 16) - u0, s = (ch, o, half, v, soft) => z ? b.strip(ch, a + o, t, e + o, t + 16, half, v, soft) : b.strip(ch, t, a + o, t + 16, e + o, half, v, soft);
      if (Math.max(a, e) < -8 || Math.min(a, e) > BLOCK + 8) continue;
      s('grass', 0, w.half + .6, .1, .4); s('tall', 0, w.half + 1.6, 0, .4); s('soil', 0, w.half + 1.4, .5, .6); s('track', -1.1, .8, .9, .5); s('track', 1.1, .8, .9, .5);
    }
  }
  // What lies about a house: a wall to the street with the way to the door left open, and a piece of ground behind.
  function yard(c, Q, name, h, h3, o) {
    const { b } = c, [w, d] = HOUSE[name], e = w / 2, k = h * 71 % 1;
    if (k < .62) { Q.wall(k < .2 ? 'field_wall_broken' : 'field_wall', -e - 2, d / 2 + 1.4, 0, 1, -.08); if (k < .34) Q.wall('field_wall_broken', e + 2.2, d / 2 + 1.5, .05, 1, -.1); }
    if (o.burnt) { Q.paint('burnt', 0, 0, 8.5, .95, .5); Q.lamp(1.2, .7, -1, 1, 2); Q.put('rubble', e + 2.2, -1, h * 9, .9); return; }
    const kind = Math.floor(h3 * 7), v = -d / 2;
    if (kind === 0) { casks(Q, e + .9, 1, HALF, 4, 1); Q.put('crate', e + 1.2, -2.2, .4); }
    else if (kind === 1) { for (let i = 0; i < 4; i++) tomb(Q, -4 + i * 2.5, v - 5, 0, { stone: i % 2 ? 'war_stone' : 'head_a', s: 1.05 - i * .13, candle: .3 }); }
    else if (kind === 2) { Q.put('well', e + 3, v - 3, 0); Q.put('bench', -e - .8, 0, -HALF); }
    else if (kind === 3) { Q.put('orchard_a', 2, v - 5.5, h * 9, 1.1); Q.put('orchard_b', -5, v - 7, h * 5, 1); }
    else if (kind === 4) { hearse(Q, e + 2.6, 1.6, PI + .1, 1, 0); }
    else if (kind === 5) { stack(Q, e + 2.4, -1.4, 0, 3, 2); Q.put('stump', e + 2.6, 2.6, 0, .7); }
    else { Q.put('hay_bale', -3, v - 3.4, h); Q.put('hay_bale', -1.2, v - 3.8, k); }
    if (b.chance(.5)) for (let i = 0; i < 4; i++) Q.wall(b.rnd() < .3 ? 'rail_fence_broken' : 'rail_fence', e + 3.8, v - 1.5 - i * 3, HALF, 1, -.05, b.rand(-.06, .06));
  }
  // A lot without a house: beds in rows. Some were dug for cabbages.
  function garden(c, H, h2, h3) {
    const { b } = c; if (!H.free(0, 0, 4)) return; H.floor(0, 0, 6, .75, .1);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (h2 < .6) tomb(H, (i - 1) * 2.6, 1.6 - j * 3.8, 0, { stone: j ? 'war_stone' : null, open: .12, candle: .1 }); else H.put('bush', (i - 1) * 2.4, 1.6 - j * 2.4, i, .7, -.1);
    if (h2 > .6) H.put('scarecrow', 0, .5, h3 * 6, 1);
    for (const s of [-1, 1]) H.wall('rail_fence', s * 2.6, 4.2, 0, 1, 0, .05);
  }
  // Ground behind the houses: fence lines, a few fruit trees, bales, stones.
  function outskirts(c, o) {
    const { b } = c;
    bounds(c, { salt: 1351, every: 150, whole: 'rail_fence', broken: 'rail_fence_broken', post: null, step: 3, ruin: .54, wander: 9, trees: ['tree_b', 'snag', 'tree_a', 'orchard_a', 'tree_b'], often: o.burnt ? 0 : .085 });
    const n = o.trees ?? 8; for (let i = 0; i < n; i++) { const x = b.rand(3, 125), z = b.rand(3, 125); if (c.way(x, z) > 7) c.fill(b.pick(['orchard_a', 'orchard_b', 'orchard_a', 'tree_b']), x, z, b.rnd() * 6, b.rand(.85, 1.2), -.05, 0, b.rand(-.08, .08), 1.8); }
    scatter(c, o.loose ?? 22, ['bush', 'bush', 'branches', 'rock_b'], { least: .42 });
  }
  // A paddock's or a yard's enclosure: rails (or walls) round a rectangle, with ways in.
  function pen(F, u, v, U, V, { whole: a = 'rail_fence', broken: z = 'rail_fence_broken', step = 3, gap = 4.2, gaps = [0, 2], ruin = .16 } = {}) {
    const { b } = F; U = Math.max(2, Math.round(U * 2 / step)) * step / 2; V = Math.max(2, Math.round(V * 2 / step)) * step / 2;
    for (let n = 0; n < 4; n++) {
      const S = F.sub(u, v, n * HALF), w = n & 1 ? V : U, d = n & 1 ? U : V, hole = gaps.includes(n) ? b.rand(-w * .5, w * .5) : 1e9;
      for (let i = -w + step / 2; i < w; i += step) if (Math.abs(i - hole) >= gap && b.rnd() > .06) S.wall(b.rnd() < ruin ? z : a, i, d, b.rand(-.03, .03) + (b.rnd() < .5 ? PI : 0), 1, -b.rnd() * .1, b.rand(-.06, .06), 0, true);
    }
  }

  country('village', {
    salt: 1300, odds: .075, lanes: villageLanes, rare: ['wake', 'outside', 'hangtree'],
    weights: s => s.ways ? { street: 1.5, burnt: .9, square: s.cross ? 5 : .7, closed: .7, procession: .8, oneside: 1, pond: .35, kirkyard: .5, smith: .8 }
      : { gardens: 1.1, paddocks: 1, kirkyard: 1, farm: 1.1, pond: .9, foundations: 1, burnt: .3 },
    // (the street comes before the fences behind it: it is what a block may not go without)
    fences(c, o) { street(c, o); }, verge() {},
    fill(c, o) { outskirts(c, o); }, after() {},
    plans: {
      street(F, c, o) { o.lamps = 2; o.home = .56 + c.D * .36; o.shut = true; },
      // One side of houses; over the way only a wall, and fruit trees leaning over it.
      oneside(F, c, o) {
        const s = c.h(1) < .5 ? -1 : 1, pick = 2 + Math.floor(c.h(2) * 3); o.home = .5 + c.D * .4; o.shut = true;
        o.lot = (H, h, k, side) => { if (side !== s) return false; for (let i = -1.5; i < 2; i++) H.wall(noise(k * 1.3 + i * .3, 5, 1361, c.b.seed) > .62 ? 'field_wall_broken' : 'field_wall', i * 4.1, 4.4, 0, 1, -.06, 0, 0); if (mod(k, pick) && H.free(0, 0, 1.5)) H.put(h * 7 % 1 < .5 ? 'orchard_a' : 'orchard_b', (h - .5) * 5, .6, h * 9, 1.2, -.05, .06); else if (h * 3 % 1 < .5) H.put('bench', 0, 6, 0); return true; };
      },
      // The end of the street that burned.
      burnt(F, c, o) {
        const { b } = c; o.burnt = true; o.home = .5; o.kinds = ['house_b', 'house_b', 'house_c']; o.lamps = 1; o.trees = 0; o.loose = 8; o.lit = 0;
        blot(F, 'burnt', 0, 0, 46, .85, .7); blot(F, 'grass', 0, 0, 40, .25, .6);
        for (let i = 0; i < 3; i++) { const u = b.rand(-F.U * .7, F.U * .7), v = b.rand(-F.V * .7, F.V * .7); if (F.free(u, v, 4)) { F.put('chimney', u, v, b.rand(-.2, .2), b.rand(.9, 1.1), 0, b.rand(-.05, .05), b.rand(-.05, .05)); F.put('rubble', u + 2.4, v + .8, b.rnd() * 6); F.put('rubble', u - 1.8, v + 2.2, b.rnd() * 6, .8); F.lamp(u + 1, .5, v + .6, 1, 1.4); } }
        for (let i = 0; i < 11; i++) c.fill(b.rnd() < .5 ? 'charred_a' : 'charred_b', b.rand(4, 124), b.rand(4, 124), b.rnd() * 6, b.rand(.8, 1.15), -.1, b.rand(-.1, .1), b.rand(-.1, .1), 1.6);
        F.put('shroud_pile', 3, F.V - 8, 1); if (F.put('car', -4, F.V - 6, 1.2)) F.paint('burnt', -4, F.V - 6, 5, 1); F.put('coffin_stack', 7, F.V - 9, .4);
        b.pyre(F.X(0, F.V - 13), F.Z(0, F.V - 13)); b.reserve(F.X(0, F.V - 13), F.Z(0, F.V - 13), 2.6); if (c.h(3) < .17) F.loot('ammo', 4.5, F.V - 5);
      },
      // Where the ways meet: the well, benches round it, the board with nothing on it, lamps still lit.
      square(F, c, o) {
        const { b } = c, v = F.front ? Math.max(4, F.V - 17) : 0; F.clear(0, v, 14); F.floor(0, v, 14, .6, .1); o.lamps = 2; o.home = .55 + c.D * .4;
        F.put('well', 0, v, .4, 1.15); for (let i = 0; i < 4; i++) { const a = i * HALF + .78; if (i !== 2 || b.rnd() < .5) F.put('bench', Math.sin(a) * 4.6, v + Math.cos(a) * 4.6, a + PI + b.rand(-.1, .1)); }
        for (let i = 0; i < 4; i++) { const a = i * HALF; lamppost(F, Math.sin(a) * 9.5, v + Math.cos(a) * 9.5, a + HALF, { lit: i !== 1, lean: b.rand(-.05, .05), size: 2.6 }); }
        F.put('sign_post', 5.5, v + 10.5, .3); hearse(F, -7.5, v + 6, 1.9, 3, 1); F.put('coffin_stack', 7.2, v - 5.4, .5); for (let i = 0; i < 5; i++) F.put('coffin', 4 + i * 1.3, v + 5.8 + i * .16, .06, 1, 0, 0, 0, .55);
        gibbet(F, 'tree_b', -9, v - 8, 0, 1.15, 1, 1); F.add('candles', 0, v + 1.7, 0); if (c.h(3) < .19) F.loot('med', 1.8, v - 2);
        for (const p of [[0, 7], [-4, -3], [10, 1], [3, -9]]) F.grave(p[0], v + p[1]);
      },
      // They tried to shut the street: carts, a car, whatever was in the houses. A gap is left on one side.
      closed(F, c, o) {
        const { b } = c, r = [...b.roads, ...c.lanes][0]; o.home = .58 + c.D * .34; o.lamps = 1; o.shut = true; if (!r) return;
        const z = r.axis === 'z', t = (z ? b.z0 : b.x0) + 64 + b.rand(-16, 16), u = r.c(t), x = (z ? u : t) - b.x0, y = (z ? t : u) - b.z0; if (x < 6 || y < 6 || x > 122 || y > 122 || r.kind === 'lane' && b.roadGap(x, y) < 9) return;
        const S = frame(c, x, y, z ? 0 : HALF, b.rnd() < .5), road = r.kind !== 'lane', open = r.half > 5 ? 5 : r.half > 4 ? 3.3 : 2.3, e = road ? open + 6.1 : r.half + 1.2; S.clear(0, 0, 9);
        const bar = (n, p, q, a, s = 1, yy = 0, tx = 0, tz = 0) => { S.add(n, p, q, a, s, yy, tx, tz); b.reserve(S.X(p, q), S.Z(p, q), 1); };
        // (over a lane from the left verge to a little past the middle, and one drives round its end; a road keeps its middle)
        bar('car', -e + 1.4, 0, HALF * .9); bar('cart', -e + 4.6, .6, HALF * 1.1, 1, 0, 0, .5); for (let i = 0; i < 4; i++) bar('crate', -e - 1 + i * .95, 1.9 + b.rand(-.2, .2), b.rand(-.3, .3)); bar('crate', -e - .4, 1.9, .3, 1, .8); bar('barrel', -e + 3, 2.4, 0); bar('barrel', -e + 3.7, 2.7, 1);
        for (let i = 0; i < 3; i++) bar('skull_pole', -e - .6 + i * 2.6, -1.6, b.rand(-.3, .3), 1.05, 0, b.rand(-.1, .1), b.rand(-.1, .1)); bar('bench', -e + 2, 1.6, 2.8, 1, .3, 1.1); bar('coffin', -e - 1.4, -.6, .3); bar('rubble', -e - 3, .5, 1); if (road) { bar('coffin_stack', open + 1.5, .5, .2); bar('barrel', open + .6, 1.8, 0); bar('skull_pole', open + .5, -1.4, .2, 1.05, 0, 0, .1); }
        S.lamp(-e + 2, 1.5, 1.8, 0, 1.6); S.add('lantern', -e + .6, 1.9, 0, 1.2, .8); if (c.h(3) < .30) S.loot('ammo', -e + 2.2, 4.4);
      },
      // A burial that never arrived: carts one behind the other along the street, those who walked beside them lying where they fell.
      procession(F, c, o) {
        const { b } = c; o.home = .52 + c.D * .36; o.lamps = 2; o.shut = true; const r = c.lanes[0] || b.roads[0]; if (!r) return; const z = r.axis === 'z', t0 = z ? b.z0 : b.x0;
        for (let i = 0; i < 5; i++) {
          const t = t0 + 26 + i * 15, u = r.c(t), s = (r.c(t + 2) - r.c(t - 2)) / 4, e = r.half > 4 ? r.half + 1.7 : r.half - .1, x = (z ? u - e : t) - b.x0, y = (z ? t : u - e) - b.z0; if (x < 2 || y < 2 || x > 126 || y > 126) continue;
          const S = frame(c, x, y, z ? facing(s, 1) : facing(1, s)); if (r.half > 4 && !S.room(0, 0, 1.4) || r.kind === 'lane' && b.roadGap(x, y) < 5) continue;   // (never on a road that crosses)
          S.add('cart', 0, 0, b.rand(-.07, .07)); b.reserve(x, y, 2); for (const q of [-.42, .42]) if (b.rnd() < .8) S.add('coffin', q, 0, 0, 1, .78); S.add('shroud', -1.9, 2, b.rand(-.5, .5)); if (b.rnd() < .7) S.add('shroud', -2.1, -1.2, b.rand(-.5, .5)); if (i === 2) { S.add('coffin_open', -.4, -4, .5); S.add('candles', .8, -3.4, 0); }
          S.lamp(.9, 1.5, 1.9, 0, 1.1); S.add('lantern', .8, 1.6, 0, 1, .9); S.grave(-3.4, 0);
       
      }
      },
      // The coffin maker had the last good year of anybody.
      smith(F, c, o) {
        const { b } = c, d = Math.min(9, Math.max(2, F.V - 16)); F.clear(0, 3 - d, 18); F.floor(0, 4 - d, 15, .6, .2); o.home = .4 + c.D * .4;
        house(F, 'barn', 0, -d - 4, 0, { goods: false }); for (let i = 0; i < 6; i++) F.put('coffin', -11 - (i % 2) * .1, -d + 7 - i * 1.25, HALF + b.rand(-.04, .04), 1, 0, 0, 0, .58); for (let i = 0; i < 4; i++) F.add('coffin', -11, -d + 6.4 - i * 1.25, HALF + b.rand(-.1, .1), 1, .5);
        F.put('coffin_stack', 9.5, -d + 5, .1); F.put('coffin_stack', 12.6, -d + 4.7, -.1); F.put('coffin_stack', 9.8, -d + 1.6, .2); F.put('coffin_open', 4.6, -d + 8.6, .9);
        for (const s of [-1, 1]) F.put('crate', -3.4 + s * .8, -d + 8.2, 0, 1, 0, 0, 0, .5); F.add('log', -3.4, -d + 8.2, HALF, .6, .8); stack(F, 12, -d - 4, 0, 4, 3); F.put('lantern', -4.6, -d + 9.4, 0, 1.2); F.lamp(-3.4, 1.4, -d + 8.6, 0, 1.4); F.lamp(0, 2.4, -d - 4, 0, 2.2);
        for (let i = 0; i < 5; i++) F.put('stump', 13 + b.rand(-3, 3), -d + 10 + i * 2.2, i, b.rand(.5, .8)); if (c.h(3) < .22) F.loot('cells', 0, -d - 8); for (const p of [[0, 7], [-6, 4], [6, 10], [2, 3]]) F.grave(p[0], p[1] - d);
      },

      /* ---------- away from the ways ---------- */
      // Kitchen gardens, a patchwork of beds behind low walls; in some the people have been bedded instead.
      gardens(F, c, o) {
        const { b } = c; o.home = 0; o.trees = 5;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          const u = i * 21, v = j * 21; if (Math.abs(u) + 8 > F.U + 6 || Math.abs(v) + 8 > F.V + 6 || !F.free(u, v, 7) || b.rnd() < .15) continue; F.clear(u, v, 9.5); const k = b.rnd();
          pen(F, u, v, 8, 8, { whole: 'field_wall', broken: 'field_wall_broken', step: 4, gaps: [i < 0 ? 1 : i > 0 ? 3 : 0, j < 0 ? 0 : 2], ruin: .3, gap: 2.5 }); F.floor(u, v, 8, .7, .15);
          if (k < .36) for (let q = 0; q < 6; q++) tomb(F, u - 4.4 + (q % 3) * 4.4, v + (q < 3 ? 3.2 : -2.6), 0, { stone: q % 2 ? 'war_stone' : 'head_a', candle: .14, open: .08 });
          else if (k < .56) for (let q = 0; q < 4; q++) F.put(q & 1 ? 'orchard_a' : 'orchard_b', u + (q % 2 ? 3.6 : -3.6), v + (q < 2 ? 3.4 : -3.4), q, .95);
          else if (k < .7) { F.put('scarecrow', u, v, b.rnd() * 6, 1.1); for (let q = 0; q < 6; q++) F.put('bush', u - 4 + (q % 3) * 4, v + (q < 3 ? 3 : -3), q, .7, -.1); }
          else if (k < .84) { F.put('well', u, v, 0); F.put('bench', u + 2.6, v + 1, -HALF); F.add('candles', u + 1.2, v - 1, 0); F.lamp(u + 1.2, .4, v - 1, 0, 1); }
          else { F.put('coffin_stack', u + 3, v, .2); F.put('cart', u - 2, v - 1.6, 1.4); }
       
      }
        if (c.h(3) < .14) F.loot('med', 1.5, 1.5);
      },
      // Grazing, long since eaten bare: pens one against the other, a trough, bales, something that lay down by the gate.
      paddocks(F, c, o) {
        const { b } = c; o.home = 0; o.trees = 3; const U = Math.min(44, F.U), V = Math.min(40, F.V); F.clear(0, 0, 12); F.paint('grass', 0, 0, 40, .6, .5); F.paint('tall', 0, 0, 44, .05, .4);
        pen(F, -U / 2 - .5, -3, U / 2 - 1, V * .55, { gaps: [0, 1] }); pen(F, U / 2 + .5, 4, U / 2 - 2, V * .45, { gaps: [0, 3] });
        F.put('tree_b', U * .4, 2, 0, 1.2); F.put('bench', U * .4 - 1.8, 3.2, -.6); for (let i = 0; i < 5; i++) F.put('hay_bale', -U * .6 + i * 2.4, -V * .3 + (i % 2) * 1.7, b.rnd() * 6); F.put('hay_bale', -U * .6 + 1.2, -V * .3 + .8, 0, 1, 1.2);
        F.put('coffin_open', -U * .3, 4, .7, 1.35, -.12); for (let i = 0; i < 4; i++) F.put('shroud', -U * .15 + i * 1.3, 7 + (i % 2) * .4, b.rand(-.2, .2)); F.put('barrel', U * .2, 8, 0); F.put('barrel', U * .2 + .8, 8.3, 0); if (c.h(3) < .14) F.loot('ammo', -U * .6 + 3, -V * .3 + 4);
      },
      // The village's own dead, before all the others came: railings, a small gate, one stone figure.
      kirkyard(F, c, o) {
        const { b } = c, U = Math.min(19, F.R - 2), V = Math.min(17, F.R - 2); F.clear(0, 0, Math.max(U, V) + 3); o.home = o.home ?? .3 + c.D * .3; o.trees = 4;
        for (let n = 0; n < 4; n++) { const S = F.sub(0, 0, n * HALF), w = n & 1 ? V : U, d = n & 1 ? U : V; for (let u = -w + 1.45; u < w; u += 2.9) { if (n === 0 && Math.abs(u) < 3.6 || n === 2 && Math.abs(u - 4) < 3.4 || b.rnd() < .08) continue; S.wall(b.rnd() < .2 ? 'iron_fence_broken' : 'iron_fence', u, d, 0, 1, -b.rnd() * .1, b.rand(-.08, .08), 0, true); } for (const s of [-1, 1]) S.put('iron_post', s * w, d, 0, 1, 0, 0, 0, .15); }
        F.put('gate_arch', 0, V, 0, 1, 0, 0, 0, 1); F.strip('track', 0, V + 8, 0, 1, 1.5, .7); F.put('crypt', 0, -V + 5, 0); F.put('mourner', 3.6, -V + 8, .2, 1.1); F.lamp(0, 1.6, -V + 7.8, 2, 1.8);
        for (let j = 0; j < 4; j++) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) if (b.rnd() < .8) tomb(F, s * (4 + i * 3.6), V - 5 - j * 5.6, PI * 0, { stone: b.pick(['head_a', 'war_stone', 'slab_a']), candle: .12, open: .07 });
        gibbet(F, 'tree_a', -U + 3.4, -V + 4, 0, 1.1, 1, 3); if (c.h(3) < .19) F.loot('med', 0, -V + 9.5);
      },
      // A farm at the back of the village: barn, house, the midden, the cart with its shafts up.
      farm(F, c, o) {
        const { b } = c; o.home = 0; o.trees = 6; F.clear(0, 0, 22); F.floor(0, 1, 16, .6, .2);
        house(F, 'barn', -11, -8, .35, { goods: false }); house(F, 'house_a', 12, -9, -.5, { lit: true, coffin: 1 }); F.put('hay_bale', -19.4, .8, 0); F.put('hay_bale', -17.5, 2.4, 1); F.put('hay_bale', -18.4, 1.7, 2, 1, 1.25); F.put('well', 2, 1.4, 0); hearse(F, 5, 8, 2, 2, 1);
        casks(F, 14, 1, .2, 5); F.put('crate', -6.6, 5, .3); F.put('crate', -5.4, 5.2, .1); pen(F, -8, 17, 9, 5.5, { gaps: [1] }); F.lamp(-11, 2.4, -6, 0, 2); F.strip('track', 0, 4, 0, 40, 2, .6); F.put('scarecrow', -8, 17, .3, 1.1); if (c.h(3) < .22) F.loot(b.pick(['ammo', 'cells']), -12, -12);
        for (const p of [[0, 8], [8, 3], [-4, 12], [6, 14]]) F.grave(...p);
      },
      // The pond. Nobody drew water from it at the end.
      pond(F, c, o) {
        const { b } = c, R = Math.min(17, F.R - 6), v = Math.min(0, F.V - R - 7) * .5; o.trees = 4; F.clear(0, v, R + 5); lake(F, 0, v, R + 2); F.paint('tall', 0, v, R + 5, .5, .4);
        for (let i = 0; i < 4; i++) { const a = i * 1.7 + b.rnd() * 1.2 + 1.2, r = R + b.rand(-1, 1.4); bed(F, Math.sin(a) * r, v + Math.cos(a) * r, 8, 2.4); }
        F.put('boat', 2, v - 1, .8, 1, -.16, 0, .12); F.add('candles', 2, v - .4, 0, 1, .2); F.lamp(2, .9, v - .6, 3, 2); for (let i = 0; i < 4; i++) F.add('boardwalk', -R + 1.6 + i * 3.8, v + 2, HALF, 1, .02);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) F.put('mooring_post', -R + 1 + i * 5.2, v + 2 + s * 1.05, 0, .8, -.2, 0, b.rand(-.1, .1), .3);
        gibbet(F, 'tree_a', -R * .6, v - R - 3, -.9, 1.2, 2, 4); for (const s of [-1, 1]) F.put('bench', s * 5, v + R + 3.2, PI); for (let i = 0; i < 4; i++) F.put('shroud', -3 + i * 1.5, v + R * .62, b.rand(-.7, .7), 1, -.12);
        if (c.h(3) < .17) F.loot('cells', -R + 13.4, v + 2);
      },
      // Older houses: only their floors are left, and the hearths, standing in a row like stones for them.
      foundations(F, c, o) {
        const { b } = c; o.home = 0; o.trees = 9; const n = Math.max(2, Math.floor(F.U / 11));
        for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 17, v = -4 + (i % 2) * 5; if (!F.free(u, v, 6)) continue; F.clear(u, v, 6.4); F.put('chimney', u, v - 3.4, b.rand(-.06, .06), b.rand(.85, 1.05), 0, b.rand(-.03, .06), 0); if (i !== 1) F.put('rubble', u + 3, v - 1, b.rnd() * 6); F.floor(u, v, 5, .6, .3);
          for (const s of [-1, 1]) for (let q = 0; q < 2; q++) F.wall('field_wall_broken', u + s * 4.2, v - 2 + q * 4, HALF, 1, -.2, 0, 0, true); if (i % 2) F.put('snag', u - 1.4, v + 1.6, 1, .9); else { F.put('bench', u, v + .4, PI); F.add('candles', u, v - 2.4, 0); F.lamp(u, .6, v - 2.2, 1, 1.3); }
      }
        for (let i = 0; i < 6; i++) tomb(F, -8 + i * 2.8, Math.min(18, F.V - 6) + (i % 2) * .5, 0, { stone: i % 3 ? 'war_stone' : 'head_a', candle: .15 }); if (c.h(3) < .14) F.loot('med', -17 * (n - 1) / 2 + 1.2, -3);
      },

      /* ---------- once in a long while ---------- */
      // The wake: the whole street at one table, down its middle, and every place taken.
      wake(F, c, o) {
        const { b } = c; o.home = .8; o.lamps = 2; o.lit = .7; o.shut = true; const r = c.lanes[0] || b.roads[0], z = r && r.axis === 'z', t0 = r ? (z ? b.z0 : b.x0) : 0, S0 = r ? null : F;
        for (let i = 0; i < 12; i++) {
          let S; if (r) { const t = t0 + 36 + i * 2.2, s = (r.c(t + 2) - r.c(t - 2)) / 4, u = r.c(t) - (r.kind !== 'lane' ? r.half + 3 : 1.7), x = (z ? u : t) - b.x0, y = (z ? t : u) - b.z0; if (x < 2 || y < 2 || x > 126 || y > 126 || r.kind === 'lane' && b.roadGap(x, y) < 4) continue; S = frame(c, x, y, z ? facing(s, 1) : facing(1, s)); } else S = S0.sub((i - 5.5) * 2.2, 0, HALF);
          S.add('coffin', 0, 0, 0, 1.05, .3); b.reserve(S.X(0, 0), S.Z(0, 0), 1.2); S.add('crate', 0, 0, 0, .5, -.06); for (const s of [-1, 1]) S.add('bench', s * 1.3, 0, -s * HALF + b.rand(-.05, .05)); if (i % 2) S.add('candles', 0, .3, 0, .9, .82); if (i % 3 === 1) S.lamp(0, 1.2, 0, 0, 1.4);
          if (i % 4 !== 2) S.add('shroud', 1.35, 0, b.rand(-.05, .05), .8, .44);
          if (i === 0 || i === 11) S.put('scarecrow', 0, i ? 2.2 : -2.2, i ? PI : 0, 1.2); if (i % 4 === 0) S.grave(3.4, 0);
       
      }
      },
      // Everything they owned, carried out and piled up before the houses. It was never lit; or it was, and would not burn.
      outside(F, c, o) {
        const { b } = c, v = Math.max(2, F.V - 16); o.home = .7; F.clear(0, v, 13); F.floor(0, v, 11, .7, .1);
        for (let i = 0; i < 46; i++) { const a = i * 2.4, q = i / 46, r = Math.sqrt(1 - q) * 4.6, y = q * 2.9, n = b.pick(['bench', 'crate', 'barrel', 'crate', 'bench', 'coffin']); F.add(n, Math.sin(a) * r, v + Math.cos(a) * r, b.rnd() * 6, 1, y, i > 14 ? b.rand(-.9, .9) : b.rand(-.2, .2), i > 14 ? b.rand(-.9, .9) : 0); }
        F.reserve(0, v, 5.6); F.add('scarecrow', 0, v, 0, 1.3, 2.9); F.lamp(0, 5.6, v, 0, 1.6); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2; F.put('mourner', Math.sin(a) * 9, v + Math.cos(a) * 9, a + PI, .92); } F.loot('ammo', 7, v + 2);
      },
      // An oak older than the village, and all of the village in it.
      hangtree(F, c, o) {
        const { b } = c, v = F.front ? Math.max(0, F.V - 20) : 0; F.clear(0, v, 16); F.floor(0, v, 12, .7, .15); o.home = .5 + c.D * .3; gibbet(F, 'tree_a', 0, v, 0, 1.4, 14);
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; F.put('bench', Math.sin(a) * 9.5, v + Math.cos(a) * 9.5, a + PI); if (i % 2) { F.add('candles', Math.sin(a) * 8.2, v + Math.cos(a) * 8.2, 0); F.lamp(Math.sin(a) * 8.2, .4, v + Math.cos(a) * 8.2, 0, 1); } }
        F.put('coffin_stack', 5.4, v + 2, .4); F.put('coffin_stack', 5.9, v - 1.2, .1); F.loot('med', -2.6, v + 1.8);
      }
    }
  });

  /* ================================================================ the deadwood */
  // A dead forest: stands of pine and broad trees by slow noise, trunks close together along the ways, clearings between.
  // Trees stand at least three and a half metres apart, so the pickup gets through anywhere and fast along the lanes.
  const woodLanes = laneMaker(1510, { every: [150, 168], half: 2.7, sway: 19, bend: 31, near: 60 });
  const PINES = ['pine_dead_a', 'pine_dead_b', 'pine_dead_c'], BROAD = ['tree_a', 'tree_b', 'tree_c'];
  const CELL = 5.4;
  // o.dense: more or fewer trees; o.kinds: which; o.each(x, z, h, way): a chance to do something else with a trunk's place;
  // o.lean: how far they lean; o.gate(x, z): 0..1, how likely a trunk is there at all.
  function trees(c, o = {}) {
    const { b } = c, seed = b.seed, n = Math.ceil(BLOCK / CELL) + 1, i0 = Math.floor(b.x0 / CELL), j0 = Math.floor(b.z0 / CELL), dense = o.dense ?? 1;
    for (let i = i0; i <= i0 + n; i++) for (let j = j0; j <= j0 + n; j++) {
      const h = hash(i, j, 1521, seed), wx = (i + .5 + (h - .5) * .62) * CELL, wz = (j + .5 + (h * 17 % 1 - .5) * .62) * CELL, x = wx - b.x0, z = wz - b.z0; if (x < 0 || z < 0 || x >= BLOCK || z >= BLOCK) continue;
      const way = c.way(x, z), mass = fbm(wx / 74, wz / 74, 1523, seed), D = c.D;
      // thick where the noise says so, and always thicker along the ways: a wall on both sides that opens now and then
      let p = ease((mass - .36 + D * .12) / .3) * (.27 + D * .2); if (way < 8.5) p = p * .8 + .5 * (noise(wx / 23, wz / 23, 1525, seed) > .36 ? 1 : .1);
      p += .34 * (1 - ease((Math.hypot(x - o.x, z - o.z) - 24) / 22));   // (a clearing has its own wall of them)
      p *= dense * .85; if (o.gate) p *= o.gate(x, z); const k = h * 101 % 1; if (k > p) continue;
      const g = h * 53 % 1; if (o.each && o.each(x, z, g, way)) continue;
      const stand = noise(wx / 58, wz / 58, 1527, seed), list = o.kinds || (stand > .43 ? PINES : BROAD), r = h * 7 % 1; let name = list[Math.floor(g * list.length)], s = .78 + r * .42;
      if (!o.kinds) { if (r < .1) name = 'snag'; else if (r > .955) name = 'stump'; }
      if (name === 'snag') s = .9 + g * .5;
      const lean = (o.lean ?? .05) * (h * 31 % 1 < .06 ? 4 : 1);
      c.fill(name, x, z, h * 99, s, -.12, (h * 13 % 1 - .5) * 2 * lean, (h * 19 % 1 - .5) * 2 * lean, 1.72, .9);
    }
  }
  // A tree lying where the wind put it: roots in the air at (u, v), its top toward yaw. The thick end stops a car, the rest does not.
  function fallen(F, u, v, yaw, name = 'pine_dead_b', s = 1, rooted = true) {
    const { b } = F; if (!F.room(u, v, 1.6)) return false; F.reserve(u, v, 1.7); const du = Math.sin(yaw), dv = Math.cos(yaw);
    if (rooted) { F.add('roots', u - du * .5, v - dv * .5, yaw + b.rand(-.3, .3), b.rand(.8, 1.1), -.1, -.9); F.paint('soil', u - du * 1.6, v - dv * 1.6, 2.6, 1); }
    F.add(name, u, v, yaw, s, .42, 1.5 + b.rand(-.03, .04)); F.add('log', u + du * 3, v + dv * 3, yaw, 1, .06); F.reserve(u + du * 3, v + dv * 3, 1.6); return true;
  }
  // Ruts of the lanes, faint under the needles.
  const paveWood = c => { for (const w of c.lanes) paveLane(c, w); };

  country('deadwood', {
    salt: 1500, odds: .075, lanes: woodLanes, rare: ['ark', 'watchers', 'elder', 'lastcar'],
    weights: s => ({ thick: 1.3, camp: 1, ring: 1, windthrow: 1.1, burnt: .8, doors: s.ways ? 1.2 : .1, lodge: .9, glade: 1, stones: .9, hanging: s.ways ? 1 : .5 }),
    fences(c) { paveWood(c); }, verge() {},
    after(c, o) {
      if (o.bare) return; const { b } = c;
      // undergrowth, thickest where the trunks are: thorn, dead wood, torn-up roots
      for (let i = 0; i < 44; i++) { const x = b.rand(2, 126), z = b.rand(2, 126), h = b.rnd(); if (fbm((b.x0 + x) / 74, (b.z0 + z) / 74, 1523, b.seed) < .44 + h * .12) continue; const n = h < .42 ? 'bush' : h < .72 ? 'branches' : h < .84 ? 'stump' : h < .92 ? 'roots' : 'rock_b'; if (n === 'roots' && c.way(x, z) < 3) continue; c.fill(n, x, z, h * 90, n === 'bush' ? 1 + h : .8 + h * .5, -.1); }
      for (let i = 0; i < 5; i++) { const x = c.b.rand(4, 124), z = c.b.rand(4, 124); if (c.way(x, z) > 4) c.fill('log', x, z, c.b.rnd() * PI, c.b.rand(.8, 1.15), -.08, 0, 0, 1.9); }
    },
    fill: trees,
    plans: {
      // Thick wood. Somewhere in the thick of it one grave has a light.
      thick(F, c, o) {
        const { b } = c; o.dense = 1.45; o.shut = true; F.clear(0, 0, 2.6); tomb(F, 0, 0, 0, { stone: 'head_a', candle: 1 }); F.add('lantern', .9, 1.2, 0, 1.2); F.lamp(.9, .5, 1.2, 0, 1.5); if (c.h(2) < .3) F.loot('med', -1.6, .6);
        for (let i = 0; i < 3; i++) fallen(F, b.rand(-F.U, F.U), b.rand(-F.V, F.V), b.rnd() * TAU, b.pick(PINES), .9, b.rnd() < .5);
      },
      // Where they cut coffins as long as there was wood: stumps, stacks, the finished ones in a row, the fire still laid.
      camp(F, c, o) {
        const { b } = c, R = Math.min(20, F.R + 3); F.clear(0, 0, R); F.floor(0, 0, R * .8, .6, .2);
        for (let i = 0; i < 15; i++) { const a = b.rnd() * TAU, r = R * b.rand(.55, 1.02); F.put('stump', Math.sin(a) * r, Math.cos(a) * r, a, b.rand(.6, 1.05), -.1); }
        stack(F, -10, -5, .3, 5, 4); stack(F, -9.4, 2.4, .24, 4, 3); for (let i = 0; i < 6; i++) F.put('coffin', 4.4 + i * 1.25, -6 + i * .1, b.rand(-.05, .05), 1, 0, 0, 0, .56); for (let i = 0; i < 3; i++) F.add('coffin', 5 + i * 1.25, -5.9 + i * .1, b.rand(-.08, .08), 1, .5);
        F.put('coffin_stack', 11.6, .4, .5); if (F.put('coffin_open', 2.4, 1.6, 1.2, 1, .8)) { for (const s of [-.7, .7]) F.add('crate', 2.4 + s * Math.sin(1.2), 1.6 + s * Math.cos(1.2), 1.2); }
        b.pyre(F.X(-2.4, 4.6), F.Z(-2.4, 4.6)); F.reserve(-2.4, 4.6, 1.8); for (let i = 0; i < 3; i++) { const a = i * 1.9 + .4; F.put('log', -2.4 + Math.sin(a) * 3.6, 4.6 + Math.cos(a) * 3.6, a + HALF, .5); }
        hearse(F, 7.4, 6.4, 1, 2, 1); F.put('barrel', -5.4, -1, 0); F.put('crate', -4.4, -2.2, .4); F.lamp(2.6, 1.5, 2, 0, 1.3); if (c.h(3) < .25) F.loot('ammo', -4.4, .4); for (const p of [[0, -4], [3, 9], [-6, 8], [10, -8], [0, 12]]) F.grave(...p);
      },
      // A ring of trees, too regular to have grown so, round something that was there first.
      ring(F, c, o) {
        const { b } = c, R = Math.min(13.5, F.R - 4), n = Math.round(R * 1.18), what = Math.floor(c.h(5) * 5), name = b.pick(['tree_a', 'pine_dead_b', 'tree_b', 'pine_dead_c']); F.clear(0, 0, R + 7); F.paint('grass', 0, 0, R, .2, .4); F.paint('soil', 0, 0, R, .5, .4);
        for (let i = 0; i < n; i++) { const a = (i + .5) / n * TAU; if (i === n - 1 || i === 0) continue; F.put(name, Math.sin(a) * R, Math.cos(a) * R, a, b.rand(.94, 1.06), -.05, .09, 0, 1.3); }
        if (what === 0) { F.put('menhir_c', 0, 0, .2, 1); F.lamp(0, 1.4, 1.3, 2, 2.4); for (let i = 0; i < 6; i++) F.put('candles', Math.sin(i) * 2.2, Math.cos(i) * 2.2, i); }
        else if (what === 1) { F.put('well', 0, 0, 0, 1.2); F.lamp(0, 1.1, 0, 3, 3); for (let i = 0; i < 5; i++) F.put('shroud', Math.sin(i * 1.25 + .5) * 3.2, Math.cos(i * 1.25 + .5) * 3.2, i * 1.25 + .5); }
        else if (what === 2) { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; F.put('mourner', Math.sin(a) * 4.6, Math.cos(a) * 4.6, a + PI, .98); } F.put('coffin_open', 0, 0, 0, 1.3); F.lamp(0, .8, 0, 2, 2.2); }
        else if (what === 3) { F.put('sarcophagus', 0, 0, 0, 1.3); F.add('shroud', 0, 0, 0, 1.1, 1.05); for (const s of [-1, 1]) { F.put('candles', s * 1.4, 1.3, s); F.put('candles', s * 1.4, -1.3, s * 2); } F.lamp(0, 1.5, 0, 0, 2); }
        else { F.put('boulder_c', 0, 0, 1, 1.1, -.2); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; F.put('coffin', Math.sin(a) * 4.4, Math.cos(a) * 4.4, a, 1, 0, 0, 0, .9); } F.lamp(0, 2.6, 2, 1, 1.4); }
        if (c.h(3) < .22) F.loot(b.pick(['med', 'cells']), 1.7, 1.9); for (let i = 0; i < 5; i++) F.grave(Math.sin(i * 1.3) * (R - 3.6), Math.cos(i * 1.3) * (R - 3.6)); o.dense = 1.15;
      },
      // A storm went through here in one line. Everything in its way lies with its head to the same side.
      windthrow(F, c, o) {
        const { b } = c, dir = (noise(b.bx / 5, b.bz / 5, 1541, b.seed) * 2 + .3) * PI, W = Whole(c), dx = Math.sin(dir), dz = Math.cos(dir), cx = F.X(0, 0), cz = F.Z(0, 0), half = 19; let n = 0;
        for (let i = 0; i < 40 && n < 15; i++) { const s = b.rand(-62, 62), t = b.rand(-half, half), x = cx + s * dx + t * dz, z = cz + s * dz - t * dx; if (x > 4 && z > 4 && x < 124 && z < 124 && c.way(x, z) > 2.4 && c.way(x + dx * 9, z + dz * 9) > 1.5 && c.way(x + dx * 5, z + dz * 5) > 1.5 && fallen(W, x, z, dir + b.rand(-.16, .16), b.pick(PINES), b.rand(.85, 1.1), b.rnd() < .8)) { W.clear(x + dx * 6, z + dz * 6, 3.4); n++; } }
        for (let i = 0; i < 12; i++) { const s = b.rand(-62, 62), t = b.rand(-half, half), x = cx + s * dx + t * dz, z = cz + s * dz - t * dx; if (b.rnd() < .5) c.put('snag', x, z, b.rnd() * 6, b.rand(.6, 1), -.1, dx * .1, dz * .1, 1.7); else c.put('stump', x, z, 0, b.rand(.6, 1), -.1); }
        o.gate = (x, z) => Math.abs((x - cx) * dz - (z - cz) * dx) < half ? 0 : 1; o.dense = 1.25; o.lean = .07; if (c.h(3) < .11) F.loot('ammo', 0, 0);
        // one thing the storm uncovered: what had been lying under the roots
        F.put('coffin_open', 2, 2, dir, 1, 0, .2); F.put('shroud', 3.6, 3, dir + .4); F.lamp(2, .6, 2, 2, 1);
      },
      // Burnt over. Black poles, and here and there one that has not finished.
      burnt(F, c, o) {
        const { b } = c; o.kinds = ['charred_a', 'charred_b', 'charred_a']; o.dense = 1.2; o.lean = .09; o.bare = true; for (const [u, v, r] of [[0, 0, 52], [-30, 20, 34], [28, -24, 34]]) { F.paint('burnt', u, v, r, .9, .5); F.paint('grass', u, v, r, .1, .5); }
        F.clear(0, 0, 9); for (let i = 0; i < 6; i++) { const a = b.rnd() * TAU, r = b.rand(8, 40), u = Math.sin(a) * r, v = Math.cos(a) * r; if (F.put('charred_b', u, v, a, 1.2, 0, 0, 0, 1.7)) F.lamp(u + .3, b.rand(.6, 2.4), v + .3, 1, 1.5); }
        F.put('chimney', -1, -3, .2); F.put('rubble', 2.4, -2, 1); F.put('rubble', -3.6, -.4, 2, .8); for (const [u, v, a] of [[2, 2.4, 1.3], [2.2, 3.8, 1.5], [1.6, 5, 1.2]]) F.put('coffin', u, v, a, 1, 0, 0, 0, .56); F.lamp(1.6, .5, -2, 1, 2); if (c.h(3) < .17) F.loot('cells', -1, .8);
        for (let i = 0; i < 9; i++) c.fill('log', b.rand(3, 125), b.rand(3, 125), b.rnd() * PI, b.rand(.6, 1), -.06, 0, 0, 1.8); for (let i = 0; i < 12; i++) c.fill('scree', b.rand(3, 125), b.rand(3, 125), b.rnd() * 6, b.rand(.6, 1), -.08);
        for (const p of [[4, 0], [-6, 3], [0, 6]]) F.grave(...p);
      },
      // Coffins stood on end against the trunks along the lane, one tree after the other, like doors in a corridor.
      doors(F, c, o) {
        const { b } = c, W = Whole(c); let n = 0; o.dense = 1.25;
        const r = c.lanes[0] || b.roads[0]; o.shut = true;
        verge(c, 6.2, 2.7, (x, z, yaw, side, k, h, w) => {
          if (w !== r || n > 40 || h < .1) return; const dx = Math.sin(yaw), dz = Math.cos(yaw); if (!c.put(h < .5 ? 'pine_dead_b' : 'pine_dead_a', x, z, h * 60, .9 + h * .2, -.1, 0, 0, 1.7, .4)) return;
          // (its foot half a metre out from the trunk, leaning back on it; one in six is open, and empty)
          const open = h * 37 % 1 < .17; c.add(open ? 'coffin_open' : 'coffin', x + dx * .62, z + dz * .62, yaw + (h - .5) * .3, 1.02, .96, -HALF + .16, 0); n++; if (h * 11 % 1 < .22) { c.add('candles', x + dx * 1.5, z + dz * 1.5, h * 9); c.lamp(x + dx * 1.5, .4, z + dz * 1.5, 0, 1); }
        });
        if (c.h(3) < .17) F.loot('ammo', 0, F.V - 3);
      },
      // The forester's house. He kept what he caught on poles.
      lodge(F, c, o) {
        const { b } = c, d = Math.min(6, F.V - 12); F.clear(0, 0, 15); const H = house(F, c.h(4) < .7 ? 'house_a' : 'house_c', 0, -d, b.rand(-.2, .2), { lit: true, coffin: 1 }); F.floor(0, 3, 9, .5, .2);
        for (let i = 0; i < 9; i++) { const a = -1.5 + i * .375; F.put('skull_pole', Math.sin(a) * 11.5, -d + 1 + Math.cos(a) * 12.5, a, b.rand(.95, 1.2), 0, b.rand(-.09, .09), b.rand(-.09, .09)); }
        for (const u of [-9, -3.6]) F.put('mooring_post', u, 3.4, 0, 1.75, -.1, 0, 0, .4); F.add('log', -6.3, 3.4, HALF, 1.12, 2.72); for (let i = 0; i < 4; i++) F.add('shroud_hung', -8.2 + i * 1.25, 3.4, HALF, .95, 2.72);
        stack(F, 6.4, -d - 1, 0, 4, 3); F.put('stump', 4.6, 2.6, 0, .8); F.put('barrel', -5.7, -d + 3.9, 0); F.put('well', 9.5, 4, 0); tomb(F, 7, 9, 0, { stone: 'war_stone', candle: 1 }); if (c.h(3) < .28) F.loot(b.pick(['ammo', 'med']), 0, -d - .4);
        for (const p of [[0, 5], [4, 9], [-6, 8]]) F.grave(...p); o.dense = 1.2;
      },
      // Open ground, and in it, facing one another, two rows that have never seen the sun. One of stone keeps the count.
      glade(F, c, o) {
        const { b } = c, R = Math.min(27, F.R); F.clear(0, 0, R); F.paint('grass', 0, 0, R, .95, .5); F.paint('tall', 0, 0, R, .16, .5); F.paint('wet', R * .3, -R * .3, R * .4, .8, .5);
        F.put('angel', 0, -R * .4, 0, 1.75); F.lamp(0, 1, -R * .4 + 1.8, 2, 2.6); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) if (b.rnd() < .86) tomb(F, s * (3.8 + (i % 2) * .3), -R * .24 + i * 3.1, s * -HALF, { s: 1.2, stone: i % 3 ? 'slab_a' : 'head_a', candle: .22, open: .06 });
        for (const s of [-1, 1]) for (let i = 0; i < 5; i++) F.wall(b.rnd() < .5 ? 'iron_fence_broken' : 'iron_fence', s * 9.4, -R * .34 + i * 3.6, HALF + b.rand(-.05, .05), 1, -.1, b.rand(-.14, .14), 0, true);
        F.put('stump', R * .5, R * .5, 0, 1); F.put('snag', -R * .55, R * .2, 0, 1.2); if (c.h(3) < .17) F.loot('med', 1.8, -R * .32); o.dense = 1.3; for (let i = 0; i < 4; i++) F.grave(b.rand(-1.4, 1.4), -R * .25 + i * 4.6);
      },
      // Rocks the wood grew round. Something was laid on the largest, and people came to it for a while.
      stones(F, c, o) {
        const { b } = c; F.clear(0, 0, 10); F.put('boulder_c', 0, 0, .4, 1.45, -.5, .06); F.put('boulder_a', -4.8, 1.8, 2, 1.15, -.3); F.put('boulder_b', 3.9, 3, 1, 1.1, -.2); F.put('boulder_a', 5.2, -2.6, 4, .9, -.3); F.put('boulder_b', -3.4, -4.4, 3, 1.2, -.3);
        F.add('shroud', .1, .3, .7, 1.1, 3.62); F.lamp(.2, 4.3, .3, 0, 1.6); F.add('candles', .9, .9, 0, 1, 3.4); for (let i = 0; i < 5; i++) { const a = -.8 + i * .4; F.put('candles', Math.sin(a) * 6.8, Math.cos(a) * 6.8, i); } F.lamp(0, .5, 6.6, 0, 1.2);
        for (const s of [-1, 1]) F.put('cairn', s * 3, 8.4, s, 1); for (let i = 0; i < 16; i++) c.fill(b.pick(['boulder_a', 'boulder_b', 'rock_a', 'rock_a', 'boulder_b']), b.rand(4, 124), b.rand(4, 124), b.rnd() * 6, b.rand(.6, 1.15), -.25, b.rand(-.1, .1), 0);
        for (let i = 0; i < 3; i++) c.fill('roots', b.rand(6, 122), b.rand(6, 122), b.rnd() * 6, 1, -.1);
        if (c.h(3) < .19) F.loot('cells', 0, 7.6); o.kinds = null; o.dense = 1.1; for (const p of [[0, 11], [-7, 7], [8, 4]]) F.grave(...p);
      },
      // Along the lane something hangs in every other tree, at the height of a man on a cart.
      hanging(F, c, o) {
        const { b } = c, W = Whole(c); let n = 0; o.dense = 1.1; o.shut = true; o.each = (x, z, g, way) => { if (way > 8.5 || g < .2 || n > 30) return false; const s = 1 + g * .25; if (!c.fill(g < .67 ? 'tree_a' : 'tree_b', x, z, g * 99, s, -.05, 0, 0, 1.72, .6)) return true;
          dangle(W, g < .67 ? 'tree_a' : 'tree_b', x, z, g * 99, s, 1 + (g > .7 ? 1 : 0), Math.floor(g * 40) % 6); if (n++ % 3 === 0) { c.add('candles', x + 1, z + .8, g); c.lamp(x + 1, .5, z + .8, 0, 1.3); } return true; };
        hearse(F, 0, F.V - 5, .8, 1, 1); if (c.h(3) < .14) F.loot('med', 2.4, F.V - 6);
      },

      /* ---------- once in a long while ---------- */
      // A boat, up in the fork of an oak, days from any water. A rope hangs down from it.
      ark(F, c, o) {
        const { b } = c, R = Math.min(17, F.R); F.clear(0, 0, R); F.paint('grass', 0, 0, R, .6, .4); F.put('tree_c', 0, 0, 0, 1.25); F.put('tree_a', 3.4, 2.6, 2, 1.2, 0, 0, .1, 1); F.add('boat', 1.5, .8, .9, 1.55, 6.1, .1, .16); F.lamp(1.5, 7.6, .8, 3, 3);
        for (let i = 0; i < 4; i++) F.add('shroud_hung', 1.5 + (i - 1.5) * 1.2, .8 + (i - 1.5) * .9, i, 1.1, 6.2 + (i % 2) * .2); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; F.put('mooring_post', Math.sin(a) * 8, Math.cos(a) * 8, 0, .9, -.1, b.rand(-.1, .1), b.rand(-.1, .1)); }
        F.add('boardwalk_broken', 5.4, 3.4, 1, 1, .02); F.loot('cells', -2, 3); o.dense = 1.2;
      },
      // Among the trunks, farther back each time one looks, they stand and face the lane.
      watchers(F, c, o) {
        const { b } = c, list = [...b.roads, ...c.lanes]; let n = 0; o.dense = .95;
        for (let i = 0; i < 130 && n < 34; i++) { const x = b.rand(3, 125), z = b.rand(3, 125), w = c.way(x, z); if (w < 4 || w > 40 && list.length || !c.room(x, z, .6)) continue; let gx = 0, gz = 0; if (list.length) { gx = c.way(x - 1, z) - c.way(x + 1, z); gz = c.way(x, z - 1) - c.way(x, z + 1); } else { gx = 64 - x; gz = 64 - z; } c.put('scarecrow', x, z, facing(gx, gz) + b.rand(-.05, .05), b.rand(.95, 1.25), 0, 0, b.rand(-.05, .05), .7); n++; }
        F.loot('ammo', 0, 0); F.lamp(0, .6, 0, 0, 1);
      },
      // The oldest one. Nothing grows near it, and all that stands farther out leans away.
      elder(F, c, o) {
        const { b } = c, R = Math.min(29, F.R + 2); F.clear(0, 0, R); F.paint('grass', 0, 0, R, .06, .3); F.paint('soil', 0, 0, R, .8, .3); F.paint('burnt', 0, 0, R * .5, .5, .8); F.put('tree_c', 0, 0, 0, 1.95, -.2);
        for (let i = 0; i < 6; i++) { const a = i * 1.05 + .2; F.put('roots', Math.sin(a) * 2.6, Math.cos(a) * 2.6, a, 1.15, -.35, 0, 0, .8); }
        for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; if (i === 0) continue; F.put('skull_pole', Math.sin(a) * 13, Math.cos(a) * 13, a + PI, 1.1, 0, .1); if (i % 4 === 2) { F.add('candles', Math.sin(a) * 12, Math.cos(a) * 12, i); F.lamp(Math.sin(a) * 12, .4, Math.cos(a) * 12, 0, 1.1); } }
        F.put('kneeler', 0, 6.4, PI); F.lamp(0, 3.4, 1.6, 1, 3);
        const cx = F.X(0, 0), cz = F.Z(0, 0), n = 20; for (let i = 0; i < n; i++) { const a = i / n * TAU + b.rand(-.1, .1), r = R + b.rand(1, 5), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; c.put(b.pick(PINES), x, z, a, b.rand(.8, 1.05), -.1, b.rand(.2, .34), 0, 1.7); } F.loot('med', 1.4, 5); o.dense = 1.1;
      },
      // A car that left the road in the dark, all its lights on ever since. The passengers got out; not far.
      lastcar(F, c, o) {
        const { b } = c; F.clear(0, 0, 6); F.clear(0, 8, 5); F.strip('soil', 0, 2, 2, F.V, 1.6, 1); F.strip('grass', 0, 2, 2, F.V, 1.8, 0); gibbet(F, 'tree_a', 0, -2.9, 0, 1.3, 6); F.put('car', 0, 0, PI, 1, -.04, -.05, .04, 1.4); for (const s of [-.65, .65]) F.lamp(s, .8, -2.2, 0, 1.7); F.lamp(0, 1, 2, 1, .9);
        for (let i = 0; i < 4; i++) F.put('shroud', (i % 2 ? 1 : -1) * (1.6 + i * .5), 3.4 + i * 2.1, (i - 1.5) * .5); F.loot('ammo', 1.7, 1.4); o.dense = 1.35;
      }
    }
  });

  /* ================================================================ the wheat */
  // Fields as wide as one can see. The crop is the ground's own (tall and dry): what is drawn here are the marks in it, the
  // walls between fields, and the few things that stand up out of it. Four blocks together are one field: standing wheat, stubble with
  // bales, or ploughed earth.
  const FIELD = 2;
  function field(bx, bz, seed) {
    const fx = Math.floor((bx + 1) / FIELD), fz = Math.floor(bz / FIELD), h = hash(fx, fz, 1701, seed);
    return { h, kind: h < .6 ? 'crop' : h < .84 ? 'stubble' : 'plough', axis: hash(fx, fz, 1703, seed) < .5 ? 'z' : 'x', west: mod(bx + 1, FIELD) === 0, north: mod(bz, FIELD) === 0 };
  }
  // Windpumps and silos are seen from three fields off, so they belong to the world and not to a block (P.fixed below):
  // one of each in every four by four blocks, where that is wheat.
  function towers(bx, bz, seed) {
    const gx = Math.floor(bx / 4), gz = Math.floor(bz / 4), h = hash(gx, gz, 1711, seed), px = Math.floor(h * 4), pz = Math.floor(h * 97 % 1 * 4), x = mod(bx, 4), z = mod(bz, 4);
    return x === px && z === pz ? 'pump' : x === (px + 2) % 4 && z === (pz + 1 + (h * 31 % 1 < .5 ? 1 : 0)) % 4 ? 'farm' : null;
  }
  const TOWER = { pump: ['windpump', 0, 0, 5], farm: ['silo', -11, -9, 8] };
  // Where a tower stands, in world metres, or null (a road, a landmark or the Crown is in its way).
  function towerAt(kind, bx, bz, seed) {
    const s = seat(LANDS.wheat, bx, bz, seed), [name, u, v, r] = TOWER[kind], C = Math.cos(s.turn), N = Math.sin(s.turn), m = s.flip ? -1 : 1, x = bx * BLOCK + s.x + u * m * C + v * N, z = bz * BLOCK + s.z - u * m * N + v * C;
    if (P.roadAt(x, z).d < r + 1 || P.crownDepth(x, z) < 40 || P.LANDMARKS.some(l => Math.hypot(l.x - x, l.z - z) < l.r + r + 3)) return null;
    return { name, x, z, yaw: s.turn + hash(bx, bz, 1713, seed) * 1.2 };
  }
  P.fixed(f => {
    const seen = new Set();
    for (const r of REGIONS) if (r[2] === 'wheat') { const q = r[3] + 1000; for (let gx = Math.floor((r[0] - q) / 512); gx <= Math.floor((r[0] + q) / 512); gx++) for (let gz = Math.floor((r[1] - q) / 512); gz <= Math.floor((r[1] + q) / 512); gz++) seen.add(gx * 1000 + gz); }
    for (const k of seen) {
      const gx = Math.round(k / 1000), gz = k - gx * 1000;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const bx = gx * 4 + i, bz = gz * 4 + j, kind = towers(bx, bz, f.seed); if (!kind || P.landAt((bx + .5) * BLOCK, (bz + .5) * BLOCK) !== 'wheat') continue; const t = towerAt(kind, bx, bz, f.seed); if (t) f.add(t.name, t.x, t.z, t.yaw, 1, 0, 0, (hash(bx, bz, 1715, f.seed) - .5) * .05); }
    }
  });

  // The field's own ground: tractor lines through standing wheat, stubble, furrows.
  function crop(c, o) {
    const { b } = c, f = c.field, z = f.axis === 'z', every = 21, u0 = z ? b.x0 : b.z0, t0 = z ? b.z0 : b.x0;
    const long = (ch, u, half, v, soft) => { const d = noise((u0 + u) / 9, t0 / BLOCK, 1721, b.seed) * 3, e = noise((u0 + u) / 9, t0 / BLOCK + 1, 1721, b.seed) * 3; z ? b.strip(ch, u + d, 0, u + e, BLOCK, half, v, soft) : b.strip(ch, 0, u + d, BLOCK, u + e, half, v, soft); };
    if (f.kind === 'crop') { for (let k = Math.ceil(u0 / every); k * every < u0 + BLOCK; k++) for (const s of [-1.5, 1.5]) { const u = k * every - u0 + s; if (u > 0 && u < BLOCK) { long('tall', u, 1.05, .04, .7); long('soil', u, .8, .4, .8); } } return; }
    // (laid in strips that just meet, so that nothing spills into the next field)
    const n = 8, w = BLOCK / n; for (let i = 0; i < n; i++) { const u = (i + .5) * w, s = (ch, v) => z ? b.strip(ch, u, w * .5, u, BLOCK - w * .5, w * .62, v, .14) : b.strip(ch, w * .5, u, BLOCK - w * .5, u, w * .62, v, .14); s('tall', f.kind === 'stubble' ? .16 : 0); if (f.kind === 'plough') { s('grass', .1); s('soil', .7); } }
    for (const e of [2.6, BLOCK - 2.6]) for (const s of [(ch, v) => b.strip(ch, 2.6, e, BLOCK - 2.6, e, 3.1, v, .2), (ch, v) => b.strip(ch, e, 2.6, e, BLOCK - 2.6, 3.1, v, .2)]) { s('tall', f.kind === 'stubble' ? .16 : 0); if (f.kind === 'plough') s('soil', .7); }
    if (f.kind === 'plough') for (let k = Math.ceil(u0 / 8); k * 8 < u0 + BLOCK; k++) { const u = k * 8 - u0; if (u > 1 && u < BLOCK - 1) long('grass', u, 1.1, .7, .8); }
    if (f.kind === 'stubble') bales(c, o);
  }
  // Bales in the lines the machine left them, some rolled away, some pulled apart.
  function bales(c, o) {
    const { b } = c, z = c.field.axis === 'z';
    for (let i = Math.ceil((z ? b.x0 : b.z0) / 17); i * 17 < (z ? b.x0 : b.z0) + BLOCK; i++) for (let j = Math.ceil((z ? b.z0 : b.x0) / 13); j * 13 < (z ? b.z0 : b.x0) + BLOCK; j++) {
      const h = hash(i, j, 1731, b.seed); if (h > .6) continue; const u = i * 17 - (z ? b.x0 : b.z0) + (h - .3) * 5, t = j * 13 - (z ? b.z0 : b.x0) + (h * 13 % 1 - .5) * 6; c.fill('hay_bale', z ? u : t, z ? t : u, (z ? 0 : HALF) + (h - .3) * 1.2, .95 + h * .35, -.06);
    }
  }
  // Pressed down: the crop flat in a disc or along a way.
  const flat = (F, u, v, r, soil = .25) => { F.paint('tall', u, v, r, .02, .12); if (soil) F.paint('soil', u, v, r, soil, .3); };
  const path = (F, u, v, u1, v1, half = 1.5, soil = .4) => { F.strip('tall', u, v, u1, v1, half + .5, .02, .4); F.strip('soil', u, v, u1, v1, half, soil, .5); };
  // A ring pressed into the crop.
  function hoop(F, u, v, r, half = 1.2, soil = .3) { const n = Math.max(8, Math.round(r * 1.1)); for (let i = 0; i < n; i++) { const a = i / n * TAU, e = (i + 1) / n * TAU; path(F, u + Math.sin(a) * r, v + Math.cos(a) * r, u + Math.sin(e) * r, v + Math.cos(e) * r, half, soil); } }

  country('wheat', {
    salt: 1700, odds: .075, lanes: noLanes, rare: (bx, bz, seed) => field(bx, bz, seed).kind === 'crop' ? ['host', 'spiral', 'door'] : ['host', 'door'], sure: towers,
    // (what is pressed into the crop needs a crop to be pressed into)
    weights: s => field(s.bx, s.bz, s.seed).kind === 'crop' ? { standing: 1, line: 1.2, circle: 1.4, oak: 1.1, corner: .7, dragged: 1.4, sunken: 1.2, wreck: .8, harvest: .5, dyke: .8, posts: .9 }
      : { line: 1.2, oak: 1.1, corner: 1.2, sunken: .7, wreck: 1, harvest: 1.6, dyke: 1, stooks: 1.4, ploughman: 1.2, posts: 1 },
    fences(c, o) {
      const { b } = c, f = c.field, seed = b.seed, sway = (t, k) => (noise(t / 67, k, 1741, seed) - .5) * 5;
      // the walls between fields, along every second block's border
      const wall = (axis, u) => run(b, axis, u, 4, (x, z, yaw, i, t) => {
        const g = mod(i, 13), at = 2 + Math.floor(hash(Math.floor(i / 13), axis === 'z' ? 1 : 2, 1743, seed) * 8); if (g === at || g === at + 1) { if (g === at) c.fill('mooring_post', x, z, 0, 1, -.2, 0, .1); return; }
        const r = noise(t / 33, 3.3, 1745, seed); if (r > .68) return; const h = hash(i, 7, 1747, seed); c.wall(r > .52 ? 'field_wall_broken' : 'field_wall', x, z, yaw + (h < .5 ? PI : 0), 1, -h * .1, (h - .5) * .08); if (h < .1) c.fill('bush', x + 1.4, z + 1.2, h * 90, 1.2, -.1);
      });
      if (f.west) wall('z', t => b.x0 + 3.5 + sway(t, 1.5)); if (f.north) wall('x', t => b.z0 + 3.5 + sway(t, 7.5));
      crop(c, o);
    },
    fill() {},
    verge(c) {
      // a fence of leaning posts and rails that comes and goes, and every so often a guard with his back to the crop
      verge(c, 3, 2.1, (x, z, yaw, side, k, h, r) => { const n = noise(k / 7, side + r.at, 1751, c.b.seed); if (n < .3) return; c.wall(n > .74 || h < .2 ? 'rail_fence_broken' : 'rail_fence', x, z, yaw, 1, -h * .12, (h * 9 % 1 - .5) * .24); });
      verge(c, 64, 4.4, (x, z, yaw, side, k, h) => { if (h < .55) c.fill('scarecrow', x, z, yaw + (h - .3) * .3, 1.05 + h * .3, 0, .06, (h * 7 % 1 - .5) * .2); else if (h < .75) c.fill('hay_bale', x, z, h * 9, 1); });
    },
    after(c) {
      const { b } = c, seed = b.seed;
      // far apart, all over the wheat, single figures: guards, dead trees, a post with nothing on it. The horizon is made of them.
      for (let i = Math.floor(b.x0 / 43); i <= Math.floor((b.x0 + BLOCK) / 43); i++) for (let j = Math.floor(b.z0 / 43); j <= Math.floor((b.z0 + BLOCK) / 43); j++) {
        const h = hash(i, j, 1771, seed); if (h > .46) continue; const x = (i + .2 + (h * 13 % 1) * .6) * 43 - b.x0, z = (j + .2 + (h * 29 % 1) * .6) * 43 - b.z0, k = h * 7 % 1; if (x < 2 || z < 2 || x > 126 || z > 126) continue;
        if (h < .2) c.fill('scarecrow', x, z, k * TAU, 1.1 + k * .35, 0, .05, (k - .5) * .24); else if (h < .27) c.fill('tree_b', x, z, k * TAU, .8 + k * .4, -.05); else if (h < .34) { c.fill('mooring_post', x, z, k * 6, 1.5, -.2, .08); c.fill('rock_a', x + 1.6, z + .6, k * 9, 1); } else c.fill('hay_bale', x, z, k * 6, 1.05, -.05);
      }
      // stones ploughed up and thrown to the edges
      scatter(c, 58, ['rock_b', 'rock_a', 'bush', 'rock_b', 'branches'], { least: .42 });
    },
    plans: {
      // Nothing. Wheat to the horizon, and in the middle of it one man on a pole.
      standing(F, c, o) {
        F.put('scarecrow', 0, 0, 0, 2.5, -.2, 0, .06); path(F, 0, 0, F.U * .3, 40, .7, .2); for (const s of [-1, 1]) F.put('scarecrow', s * 5, 3.4, 0, 1.1, 0, 0, s * .06); for (let i = 0; i < 5; i++) tomb(F, -6 + i * 3, -7, 0, { stone: 'war_stone', candle: .2 }); flat(F, 0, -6.4, 7.5);
        F.grave(0, 4); if (c.h(3) < .08) F.loot('med', 1.4, .8);
      },
      // They stand in a line, eleven paces apart, across the whole field, and the line goes on over the wall.
      line(F, c, o) {
        const { b } = c, k = (noise(b.bx / 7, b.bz / 7, 1761, b.seed) - .5) * .8, W = Whole(c), at = (b.bz + .5) * BLOCK; // (one line for a whole row of blocks)
        run(b, 'x', t => at + Math.sin(t / 211) * 26, 9, (x, z, yaw, i) => { const h = hash(i, b.bz, 1763, b.seed); if (h < .93 && c.put('scarecrow', x, z, k + (h - .5) * .12, 1.08 + h * .22, 0, (h * 11 % 1 - .5) * .1, (h * 5 % 1 - .5) * .22)) { flat(W, x, z, 1.7, .2); if (h * 17 % 1 < .22) { c.put('shroud', x + 1.2, z + 1.4, h * 40); } if (h * 23 % 1 < .16) { c.add('candles', x + .4, z + .7, h); c.lamp(x + .4, .4, z + .7, 0, 1); } } });
        run(b, 'x', t => at + Math.sin(t / 211) * 26 + 3, 9, (x, z) => { b.strip('tall', x - 5, z, x + 5, z, 1.3, .03, .5); }); if (c.h(3) < .11) F.loot('ammo', 0, 6);
      },
      // Pressed flat in one night: a wheel, its small wheels, and the stake it was drawn from.
      circle(F, c, o) {
        const { b } = c, R = Math.min(27, F.R - 4), n = 5 + Math.floor(c.h(2) * 4); flat(F, 0, 0, 5.6); hoop(F, 0, 0, R * .42, 1.6); hoop(F, 0, 0, R * .8, 2.2);
        for (let i = 0; i < n; i++) { const a = i / n * TAU + .3; path(F, Math.sin(a) * 5, Math.cos(a) * 5, Math.sin(a) * R * .8, Math.cos(a) * R * .8, 1); flat(F, Math.sin(a) * R, Math.cos(a) * R, 3.1); if (i % 2) F.put(i % 4 === 1 ? 'coffin' : 'coffin_open', Math.sin(a) * R, Math.cos(a) * R, a); else { F.put('skull_pole', Math.sin(a) * R, Math.cos(a) * R, a + PI, 1.1); } F.grave(Math.sin(a) * R * .6, Math.cos(a) * R * .6); }
        if (c.h(4) < .5) { F.put('menhir_c', 0, 0, .3, .95); } else { F.put('mooring_post', 0, 0, 0, 3.7, -.1, .03, .04); F.add('shroud_hung', 0, .34, 0, 1.3, 5.6); } F.paint('burnt', 0, 0, 3.6, .9); F.lamp(0, 1.2, .8, c.h(4) < .5 ? 2 : 1, 2.4); if (c.h(3) < .17) F.loot('cells', 1.7, 1.8);
      },
      // One oak, and the bench under it, and the only shade for an hour's walk.
      oak(F, c, o) {
        const { b } = c; flat(F, 0, 0, 9.5, .3); F.paint('grass', 0, 0, 10, .8); path(F, 0, 6, 4, F.V + 20, 1.2, .5); gibbet(F, c.h(2) < .4 ? 'tree_c' : 'tree_a', 0, 0, c.h(4) * 6, 1.45, c.h(5) < .6 ? 1 : 0, 2); F.put('bench', 1, 3.6, 0); tomb(F, -4, 1.4, .3, { stone: 'head_a', candle: 1 });
        tomb(F, -6.2, 1.8, .4, { stone: 'war_stone', candle: .5 }); F.lamp(-3.6, .5, 2.8, 0, 1.2);
        F.put('coffin', 4.2, -.6, 1.1); for (let i = 0; i < 6; i++) { const a = i * 1.05; F.put(i % 2 ? 'rock_a' : 'bush', Math.sin(a) * 7.4, Math.cos(a) * 7.4 - 1, i, 1, -.1); } if (c.h(3) < .22) F.loot('med', 2.6, 3.4); F.grave(2, 7); F.grave(-7, 5);
      },
      // Four fields meet: a gate off its posts, a cart that never left, a heap of field stones.
      corner(F, c, o) {
        const { b } = c, L = Math.min(30, F.R + 4);
        for (let k = 0; k < 4; k++) { const S = F.sub(0, 0, k * HALF + b.rand(-.06, .06)); for (let i = 0; i < L / 4 - 1; i++) S.wall(b.rnd() < .28 ? 'field_wall_broken' : 'field_wall', 0, 7 + i * 4, HALF + b.rand(-.03, .03), 1, -b.rnd() * .12, 0, 0, true); S.put('iron_post', 0, 4.6, 0, 1, 0, 0, b.rand(-.1, .1)); }
        flat(F, 0, 0, 8, .5); path(F, -34, -34, 34, 34, 1.4); hearse(F, 5.2, 5, 2.1, 2, 1); F.put('cairn', -3.6, -3.4, 0, 1.15); F.put('sign_post', -2.4, 3.6, .8); F.put('barrel', 3, -4, 0); F.put('crate', 3.9, -4.4, 1); F.lamp(-3.4, 1.9, -3.2, 0, 1); if (c.h(3) < .17) F.loot('ammo', 3, 5.4);
        F.grave(0, 7); F.grave(-7, 1); F.put('tree_b', -5.6, 6, 1, 1.05);
      },
      // Something wide was dragged through the crop, in curves, as if it did not want to come. At the end of it they lie.
      dragged(F, c, o) {
        const { b } = c; let u = F.U * .9, v = F.V + 16, a = PI + .5;
        for (let i = 0; i < 9; i++) { const u1 = u + Math.sin(a) * 9, v1 = v + Math.cos(a) * 9; path(F, u, v, u1, v1, 2.4, .8); F.strip('grass', u, v, u1, v1, 1.8, .1); if (i > 0 && i % 2 === 0) F.put(i % 4 ? 'shroud' : 'coffin_open', u + b.rand(-1, 1), v, a + b.rand(-.6, .6)); u = u1; v = v1; const to = facing(-u, -v); a += clampTurn(to - a, .75) + (i % 2 ? .35 : -.35) * (i < 7 ? 1 : 0); }
        flat(F, 0, 0, 8.5, .9); F.paint('grass', 0, 0, 7, .05); F.put('shroud_pile', 0, 0, 0, 1.25, 0, 0, 0, 1.4); F.put('shroud_pile', 2.6, .9, 2, .9); F.put('hoist', 0, -4.8, 0, 1.15, 0, 0, 0, 1.6); F.put('cart', -6.4, -3.8, .7, 1, -.1, 0, .22);
        for (let i = 0; i < 8; i++) { const q = i / 8 * TAU; F.put('shroud', Math.sin(q) * 4.6, Math.cos(q) * 4.6, q + b.rand(-.3, .3)); } F.add('shroud_hung', 0, -4.8, 0, 1.1, 5.3); for (const s of [-1, 1]) F.put('skull_pole', s * 4.4, -1.4, 0, 1.4); F.lamp(0, 1.2, .6, 1, 2.2);
        if (c.h(3) < .17) F.loot('ammo', 2.4, 3); F.grave(0, 3.2); F.grave(-3.4, 2); F.grave(4, -3);
      },
      // The crop was sown over them. In one square it would not grow.
      sunken(F, c, o) {
        const { b } = c, m = F.R > 24 ? 5 : 4, n = F.U > 26 ? 7 : 5; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) flat(F, i * n * .95, j * m * 1.2, Math.min(n, m) * 1.45, .45);
        for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (b.rnd() < .9 && i !== n >> 1) tomb(F, (i - (n - 1) / 2) * 2.9, (j - (m - 1) / 2) * 4.4, 0, { stone: b.rnd() < .85 ? 'war_stone' : null, candle: .1, open: .05 }); path(F, 0, m * 2, 0, F.V + 24, 1.3);
        F.put('obelisk', 0, -m * 2.2 - 1.6, 0, 1.3); F.lamp(0, .7, -m * 2.2 - .6, 0, 1.4); for (const s of [-1, 1]) F.put('scarecrow', s * (n * 1.45 + 2.6), 0, -s * HALF, 1.5); if (c.h(3) < .17) F.loot('med', 1.2, -m * 2.2 + .6);
      },
      // It came down flat, or it drove until it stopped: the car, its track behind it, the doors of everything open.
      wreck(F, c, o) {
        const { b } = c; path(F, -2, 0, -8, F.V + 22, 1.7, .6); flat(F, 0, -1, 6.2, .5); F.paint('burnt', 0, -1.4, 5, .9); F.put('car', 0, -1.6, .25); F.put('car', 5.6, 3.4, 1.4, 1, .1, 0, 1.2, 1.5); for (let i = 0; i < 5; i++) F.put('crate', -3.4 + i * .9, 3.4 + (i % 2) * 1.1, i, .9);
        F.put('barrel', 3, -4.6, 0); F.put('barrel', 3.7, -4.2, 0, 1, .31, HALF); F.lamp(0, 1, -2.6, 1, 2.2);
        for (let i = 0; i < 6; i++) tomb(F, -9 + (i % 3) * 2.6, -9 + Math.floor(i / 3) * 4.2, .2, { stone: null, candle: .4 }); flat(F, -6.4, -7, 7, .4); F.put('scarecrow', 9, -7, -.8, 1.2); if (c.h(3) < .30) F.loot(b.pick(['ammo', 'cells']), -2.2, 1.6); F.grave(0, 5);
      },
      // The last cart of the harvest, and the stacks round it, higher than need be.
      harvest(F, c, o) {
        const { b } = c; flat(F, 0, 0, 15, .35); F.clear(0, 0, 13);
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + .5, u = Math.sin(a) * 8, v = Math.cos(a) * 8; for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) for (let q = 0; q < 2; q++) F.add('hay_bale', u + (i - (3 - r) / 2) * 1.42 * Math.cos(a) + q * 1.25 * Math.sin(a), v - (i - (3 - r) / 2) * 1.42 * Math.sin(a) + q * 1.25 * Math.cos(a), a + b.rand(-.06, .06), 1, r * 1.22); F.reserve(u, v, 3.2); }
        F.put('cart', 0, 0, .5); for (let i = 0; i < 2; i++) F.add('hay_bale', .3 * i, -.5 + i * 1.1, .5, .8, .78); F.put('coffin', 2.6, -2.4, .3, 1, 0, 0, 0, .58); F.put('coffin', 3.8, -2.2, .24, 1, 0, 0, 0, .58); F.put('scarecrow', -2.6, 1, 2.2, 1.1); F.put('shroud', 1.8, 3, 1);
        path(F, 0, 8, 2, F.V + 24, 1.6); F.lamp(-1.6, .5, -1.4, 0, 1.1); F.add('lantern', -1.6, -1.4, 0, 1.2); if (c.h(3) < .22) F.loot('med', -1, 2.6); F.grave(4, 4); F.grave(-5, -3); F.grave(0, 12);
      },
      // A ditch along the field, with willows, and planks over it. It has filled.
      dyke(F, c, o) {
        const { b } = c, L = Math.min(56, F.U + 18); for (let i = -4; i < 4; i++) { const u = i / 4 * L, u1 = (i + 1) / 4 * L, w = Math.sin(i * 1.7) * 2.2, w1 = Math.sin((i + 1) * 1.7) * 2.2; F.strip('wet', u, w, u1, w1, 3.6, 1, .5); F.strip('tall', u, w, u1, w1, 4.6, .35, .4); F.strip('grass', u, w, u1, w1, 2, 0, .4); }
        for (let i = 0; i < 9; i++) { const u = -L + 6 + i * L * .23, w = Math.sin(u / L * 4 * 1.7) * 2.2; if (i % 4 !== 2) gibbet(F, i % 2 ? 'tree_a' : 'tree_b', u + b.rand(-2, 2), w + (i % 2 ? 4.6 : -4.4), i, b.rand(.8, 1), i === 3 ? 1 : 0); }
        for (let i = 0; i < 22; i++) { const u = b.rand(-L, L), w = Math.sin(u / L * 4 * 1.7) * 2.2; F.put('reeds', u, w + b.pick([-1, 1]) * b.rand(1.6, 3.2), i, b.rand(.7, 1.1), -.1); } for (const s of [0, 1]) F.add('boardwalk', 6, -1.6 + s * 3.8, 0, 1, .05); for (const s of [-1, 1]) F.put('mooring_post', 6 + s * 1.1, 4, 0, .8, -.2);
        F.put('coffin', -8, .6, 1.4, 1, -.18, 0, .1); F.put('coffin', -11, -.2, 1.8, 1, -.22, .08); F.put('coffin_open', -14.5, .4, 1.3, 1, -.2); F.lamp(-9, .7, .4, 3, 2); if (c.h(3) < .17) F.loot('cells', 7.6, 4.6); path(F, 6, 4, 9, F.V + 20, 1); for (const p of [[6, 8], [-4, 7], [-12, -7]]) F.grave(...p);
      },
      // Posts for a great hall that was begun in the middle of the field and never got its roof. One row has found a use.
      posts(F, c, o) {
        const { b } = c, U = Math.min(31, F.U - 2), V = Math.min(27, F.V - 2), n = Math.floor(U / 6.2), m = Math.floor(V / 6.8), row = Math.floor(c.h(2) * 3) - 1; let k = 0;
        for (let i = -n; i <= n; i++) { F.strip('tall', i * 6.2, -V, i * 6.2, V, 1.7, .1, .5); F.strip('soil', i * 6.2, -V, i * 6.2, V, 1, .6, .5);
          for (let j = -m; j <= m; j++) { const h = b.rnd(); if (h < .1) continue; const s = 2 + h * .45, u = i * 6.2 + (h - .5) * .5, v = j * 6.8; if (!F.put('mooring_post', u, v, h * 9, s, -.3, (h * 7 % 1 - .5) * .1, (h * 11 % 1 - .5) * (h > .92 ? .7 : .1), .35)) continue;
            if (i === row && h < .9) { F.add('shroud_hung', u, v + .42, h * 5, 1, 1.69 * s - .7); if (k++ % 3 === 0) { F.add('candles', u + .7, v + 1, h); F.lamp(u + .7, .4, v + 1, 0, 1); } } else if (h > .8) F.put('bush', u + 1.3, v + .5, h * 80, .8 + h * .3, -.1, 0, 0, .5); } }
        F.put('bench', row * 6.2 + 3, 1, 0); if (F.put('cart', row * 6.2 + 3, V * .5 + 2, .2)) F.add('shroud', row * 6.2 + 3, V * .5 + 2, .2, 1, .78); flat(F, row * 6.2 + 3, 0, 4, .4); path(F, row * 6.2 + 3, -V, row * 6.2 + 3, F.V + 24, 1.6); if (c.h(3) < .2) F.loot('cells', row * 6.2 + 3, -2);
        F.grave(row * 6.2 + 3, 5); F.grave(row * 6.2 + 3, -7);
      },
      // Sheaves stood together to dry, in rows, by people who meant to come back for them on Monday.
      stooks(F, c, o) {
        const { b } = c, z = c.field.axis === 'z';
        for (let i = 0; i < 11; i++) for (let j = 0; j < 9; j++) { const h = b.rnd(); if (h < .2 || Math.abs(i - 5) < 1.5 && Math.abs(j - 4) < 1.5) continue; const x = 6 + i * 11.4 + (h - .5) * 2, y = 8 + j * 13.6 + (h * 7 % 1 - .5) * 2; c.fill(h < .24 ? 'scarecrow' : 'hay_bale', z ? x : y, z ? y : x, h * 80, h < .24 ? 1.3 : .95 + h * .25, h < .24 ? 0 : .12, h < .24 ? 0 : HALF * .96); }
        F.put('tree_b', -4.4, -3, .4, 1.15); F.put('scarecrow', 2.4, -1.6, .2, 1.6, 0, .05); F.put('bench', 0, 0, 0); F.put('bench', 0, 2.6, PI); F.add('crate', 0, 1.3, 0, .9); F.add('candles', 0, 1.3, 0, 1, .66); F.lamp(0, 1, 1.3, 0, 1.4);
        for (let i = 0; i < 3; i++) F.put('shroud', 2.6 + i * 1.1, .8, b.rand(-.15, .15)); if (c.h(3) < .22) F.loot('med', -2.2, 1.4);
      },
      // The plough stopped in the middle of the field, before something in the furrow.
      ploughman(F, c, o) {
        const { b } = c; flat(F, 0, 0, 6, .9); F.put('cart', -2.4, 2, HALF * .9, 1, 0, 0, 0, 1.5); F.put('scarecrow', 1.4, 2.4, HALF, 1.15, 0, .1);
        for (let i = 0; i < 5; i++) F.add('coffin', 5 + i * 1.5, 2 + b.rand(-.5, .5), HALF * (.2 + b.rnd() * .9), 1, -.3 + i * .04, b.rand(-.2, .2), b.rand(-.3, .3)); F.reserve(8, 2, 4.4); F.strip('soil', -30, 2, 12, 2, 1.4, 1, .4); F.strip('grass', -30, 2, 12, 2, 1.4, 0, .4);
        for (let i = 0; i < 3; i++) F.put('bone_pile', 5.4 + i * 2.8, 7.6 + (i % 2), i, .7, -.1, 0, 0, 1); F.put('skull_pole', 13.2, .4, -HALF, 1.4); F.lamp(5.4, .7, 2.4, 2, 1.8); if (c.h(3) < .19) F.loot('ammo', -4.6, 1.4); F.grave(3, -3); F.grave(12, 5); F.put('tree_b', -9, -6, .6, 1);
      },
      // (its tower comes from P.fixed) The pump still turns. What it brings up nobody drinks.
      pump(F, c, o) {
        const { b } = c; flat(F, 0, 0, 10.5, .5); F.reserve(0, 0, 2.6); F.paint('wet', 3.4, 2.6, 5, 1, .5); F.paint('grass', 2, 1, 6, .3); path(F, 0, 6, -3, F.V + 20, 1.4); for (let i = 0; i < 3; i++) F.put('sarcophagus', 4 + i * .1, -1.4 + i * 2.4, .04, 1, -.12, 0, 0, 1.15);
        F.put('barrel', -2.8, 1.8, 0); F.put('barrel', -3.5, 1.5, 1); F.put('barrel', -3, 3, 1, 1, .31, HALF); F.put('crate', -2.6, -2.6, .5); for (let i = 0; i < 7; i++) F.put('reeds', 3.4 + Math.sin(i) * 4.4, 2.8 + Math.cos(i) * 4.2, i, .8, -.1);
        pen(F, 0, 0, 13.5, 12, { gaps: [0, 1, 3], gap: 4.5 }); F.put('hay_bale', -7, -5, 0); F.put('hay_bale', -8.4, -4.4, .4); F.lamp(1.2, 1, 1.4, 3, 1.4); tomb(F, -8, 6, .4, { stone: 'war_stone', candle: 1 }); if (c.h(3) < .25) F.loot('ammo', -1.8, 2.9);
        for (const p of [[0, 8], [-6, 1], [7, -7]]) F.grave(...p);
      },
      // (and so does its silo) The last farm. The barn door stands open, there is a light in the house, and someone in the yard.
      farm(F, c, o) {
        const { b } = c; for (const [u, v, r] of [[0, 0, 17], [-10, -6, 14], [11, -4, 14]]) { flat(F, u, v, r, .5); F.paint('grass', u, v, r * .9, .25, .5); } F.reserve(-11, -9, 3.4); F.clear(0, 0, 20); house(F, 'barn', 2.6, -12.4, 0, { goods: false });
        house(F, 'house_a', 13.5, 0, -HALF + .2, { lit: true, coffin: 1 }); F.put('hay_bale', -5.4, -1.2, .3); F.put('hay_bale', -7.3, -1, .1); F.add('hay_bale', -6.3, -1.1, .2, 1, 1.24);
        F.put('well', -6, 4, 0); hearse(F, 3, 7, 1.2, 1, 1); casks(F, -13, -3.4, 0, 5, 1); for (let i = 0; i < 3; i++) F.put('crate', 12.6 + i * 1.1, -9, b.rand(-.2, .2)); pen(F, -11, 11, 9, 6, { gaps: [1] }); F.put('scarecrow', -11, 11, .4, 1.15); path(F, 0, 10, 3, F.V + 22, 2);
        F.lamp(2.6, 2.6, -11, 0, 2.4); if (c.h(3) < .33) F.loot(b.pick(['ammo', 'med']), 2.6, -15); F.put('tree_b', 10, 11, 0, 1.2); for (const p of [[0, 2], [6, 5], [-3, 8], [8, 9]]) F.grave(...p); b.chance(.5) && b.pyre(F.X(-3, 9.6), F.Z(-3, 9.6));
      },

      /* ---------- once in a long while ---------- */
      // All the scarecrows of the plain have come to one place. They stand in rings, looking in.
      host(F, c, o) {
        const { b } = c, R = Math.min(20, F.R - 2); flat(F, 0, 0, R + 1, .5); F.paint('grass', 0, 0, R, .3);
        for (let r = 0; r < 3; r++) { const q = R * (.46 + r * .25), n = Math.round(q * 1.5); for (let i = 0; i < n; i++) { const a = (i + r * .5) / n * TAU; if (Math.abs(Math.sin(a) * q) < 2.6 && Math.cos(a) > 0) continue; if (b.rnd() < .92) F.put('scarecrow', Math.sin(a) * q, Math.cos(a) * q, a + PI + b.rand(-.07, .07), b.rand(.95, 1.25), 0, b.rand(0, .1), b.rand(-.08, .08)); } }
        F.put('sarcophagus', 0, 0, 0, 1.3); F.add('scarecrow', 0, 0, 0, 1.5, 1.05); F.lamp(0, 2.6, .5, 1, 3); for (let i = 0; i < 6; i++) F.put('candles', Math.sin(i * 1.05) * 2.6, Math.cos(i * 1.05) * 2.6, i); F.loot('ammo', 0, 2.8); path(F, 0, R, 0, F.V + 20, 1.6); F.grave(0, 5); F.grave(2, -4);
      },
      // A way in, that goes round and round, to a box with its lid off, of one's own size.
      spiral(F, c, o) {
        const { b } = c, R = Math.min(27, F.R - 3), turns = 3, n = 54; let p = null; flat(F, 0, 0, 3.4, .5);
        for (let i = 0; i <= n; i++) { const q = i / n, a = q * turns * TAU, r = 3 + q * (R - 3), u = Math.sin(a) * r, v = Math.cos(a) * r; if (p) { F.strip('tall', p[0], p[1], u, v, 1.7, .02, .4); if (i % 2) F.strip('soil', p[0], p[1], u, v, 1.3, .5, .5); } if (i % 9 === 4) { F.put('candles', u, v, i); F.lamp(u, .4, v, 0, 1.1); } if (i % 7 === 3) F.put('war_stone', u * (1 + 2.3 / r), v * (1 + 2.3 / r), a + PI); p = [u, v]; }
        path(F, 0, R, 0, F.V + 20, 1.4); F.put('coffin_open', 0, 0, 0, 1.15); F.put('mourner', 0, -2.4, 0, 1.15); F.loot('cells', 1.2, .8);
      },
      // A gate, and no wall to either side of it.
      door(F, c, o) {
        const { b } = c; F.put('gate_arch', 0, 0, 0, 1.15); path(F, 0, -30, 0, F.V + 24, 1.8, .7); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) F.put(i % 2 ? 'iron_post' : 'candles', s * 2.8, 5 + i * 3.2, 0, 1);
        for (let i = 0; i < 4; i++) for (const s of [-1, 1]) if (i % 2) F.lamp(s * 2.8, .5, 5 + i * 6.4 - 3.2, 0, 1.1); for (const s of [-1, 1]) F.put('mourning_angel', s * 5, -3.6, s * -.5, 1.1); F.lamp(0, 2, -1, 2, 4); F.loot('med', 0, -4); F.grave(0, -8); F.grave(0, 12);
        flat(F, 0, -2, 6, .5);
      }
    }
  });
  const clampTurn = (a, m) => { a = mod(a + PI, TAU) - PI; return a < -m ? -m : a > m ? m : a; };

  /* ================================================================ the mire */
  // Black water to the ankle, as far as the reeds let one see; piers that somebody kept mending, wading posts of a road
  // that is no longer there, and wherever the ground comes up, a grave on it. Water is painted (wet): what is left out is an island.
  const PIER = 118;                                  // metres between piers, both ways, before chance moves them
  const pierAt = (axis, k, seed) => { const n = axis === 'z' ? 1 : 2; if (hash(k, n, 1901, seed) < .4) return null; const at = (k + .5 + (hash(k, n, 1903, seed) - .5) * .5) * PIER * (n === 2 ? 1.7 : 1); return t => { const q = t / 21, i = Math.floor(q), a = hash(i, k, 1905 + n, seed), e = hash(i + 1, k, 1905 + n, seed); return at + (noise(t / 160, k, 1907 + n, seed) - .5) * 60 + (a + (e - a) * (q - i) - .5) * 9; }; };
  function piers(c, o) {
    const { b } = c, seed = b.seed, W = Whole(c);
    for (const axis of ['z', 'x']) {
      const n = axis === 'z' ? 1 : 2, every = PIER * (n === 2 ? 1.7 : 1), u0 = axis === 'z' ? b.x0 : b.z0;
      for (let k = Math.floor((u0 - 50) / every) - 1; k <= Math.floor((u0 + BLOCK + 50) / every) + 1; k++) {
        const u = pierAt(axis, k, seed); if (!u) continue;
        run(b, axis, u, 3.7, (x, z, yaw, i, t) => {
          const h = hash(i, k * 2 + n, 1911, seed), gone = noise(t / 41, k + n * 5, 1913, seed); if (gone > .7 || !c.free(x, z, .2, .5)) return; const worn = gone > .54 || h < .1;
          c.add(worn ? 'boardwalk_broken' : 'boardwalk', x, z, yaw + HALF, 1, .06 + (worn ? -.06 : h * .05), (h - .5) * .05, (h * 7 % 1 - .5) * (worn ? .16 : .05)); b.reserve(x, z, 1.3);
          const nx = Math.sin(yaw), nz = Math.cos(yaw);
          if (mod(i, 3) === 0) for (const s of [-1, 1]) if (hash(i, s, 1915 + k, seed) < .8) { const p = hash(i, s, 1917 + k, seed); c.put('mooring_post', x + nx * s * 1.06, z + nz * s * 1.06, p * 6, .75 + p * .5, -.15, (p - .5) * .3, (p * 7 % 1 - .5) * .3, .06); if (p > .9) { c.lamp(x + nx * s * 1.06, 1.5 + p * .3, z + nz * s * 1.06, 3, 1.5); W.add('lantern', x + nx * s * 1.06, z + nz * s * 1.06, 0, .9, 1.7 * (.75 + p * .5) - .2); } }
          if (h > .955) c.put('boat', x + nx * 2.4, z + nz * 2.4, yaw + HALF + (h - .97) * 3, 1, -.12, 0, .08); else if (h > .93) c.add('coffin', x, z, yaw + HALF + .2, 1, .3);
        });
      }
    }
  }
  // Pools: wide black water where slow noise dips, joined across borders by being the world's and not the block's.
  function pools(c, o) {
    const { b } = c, seed = b.seed, S = 21;
    for (let i = Math.floor(b.x0 / S); i <= Math.floor((b.x0 + BLOCK - 1) / S); i++) for (let j = Math.floor(b.z0 / S); j <= Math.floor((b.z0 + BLOCK - 1) / S); j++) {
      const h = hash(i, j, 1921, seed), x = (i + .5 + (h - .5) * .7) * S, z = (j + .5 + (h * 13 % 1 - .5) * .7) * S; if (x < b.x0 || z < b.z0 || x >= b.x0 + BLOCK || z >= b.z0 + BLOCK) continue;
      const n = fbm(x / 95, z / 95, 1923, seed); if (n < (o.dryness ?? .46) - c.D * .1) continue; const lx = x - b.x0, lz = z - b.z0;
      const r = 10 + (n - .4) * 26 + h * 4; b.paint('wet', lx, lz, r, 1, .35); b.paint('grass', lx, lz, r * .8, .05, .4);
      // reeds round it, thick on one side
      if (h * 97 % 1 < .5) bed(Whole(c), lx + Math.sin(h * 40) * r * .9, lz + Math.cos(h * 40) * r * .9, 5 + Math.floor(h * 31 % 1 * 6), 2 + h, 1, true);
    }
  }
  // Ground that stands out of the water, and who has it to himself.
  function island(F, u, v, r, { stone = 'head_a', lit = true, tree = null } = {}) {
    const { b } = F; if (!F.free(u, v, 2.4)) return false; F.clear(u, v, r); F.paint('grass', u, v, r, .9, .4); F.paint('tall', u, v, r, .6, .4); F.paint('soil', u, v, r * .6, .5); const a = b.rand(-.5, .5); tomb(F, u, v, a, { stone, candle: 0 });
    if (lit) { F.add('lantern', u + .9, v + .9, 0, 1.2); F.lamp(u + .9, .55, v + .9, b.rnd() < .5 ? 3 : 0, 1.6); }
    if (tree) F.put(tree, u - Math.min(2.6, r * .5), v - 1.8, b.rnd() * 6, b.rand(.8, 1.05), -.1, b.rand(-.12, .12), b.rand(-.14, .14)); { const q = b.rnd() * TAU; bed(F, u + Math.sin(q) * (r + 2), v + Math.cos(q) * (r + 2), 5, 1.6); } return true;
  }
  // The drowned road: two lines of posts, one for each side, that go on across the mire from the world's west to its east.
  function drownedRoad(c) {
    const { b } = c, seed = b.seed; for (let k = Math.floor((b.z0 - 60) / 640) - 1; k <= Math.floor((b.z0 + 190) / 640); k++) { const at = (k + .5 + (hash(k, 3, 1931, seed) - .5) * .5) * 640, u = t => at + Math.sin(t / 190 + k) * 34 + Math.sin(t / 61) * 7;
      run(b, 'x', u, 6.4, (x, z, yaw, i, t) => { for (const s of [-1, 1]) { const h = hash(i, s + k * 3, 1933, seed), px = x + Math.sin(yaw) * s * 3.5, pz = z + Math.cos(yaw) * s * 3.5; if (h > .8 || !c.free(px, pz, .3)) continue; c.put(h < .5 ? 'mooring_post' : 'iron_post', px, pz, h * 9, .9 + h * .5, -.3, (h - .4) * .36, (h * 7 % 1 - .5) * .4, .3); if (h * 31 % 1 < .06) c.lamp(px, 2, pz, 3, 1.6); }
        const h = hash(i, k, 1935, seed); if (h < .05) c.put('car', x, z, yaw + HALF + (h - .02) * 12, 1, -.5, .06, .16); else if (h < .09) c.put('cart', x, z, yaw + HALF + .3, 1, -.35, 0, .2); }); }
  }

  country('mire', {
    salt: 1900, odds: .075, lanes: noLanes, rare: ['fleet', 'choir', 'belfry'],
    weights: s => ({ open: .7 + (1 - s.D) * .8, islands: 1.1, drownedwood: 1.2, village: .9, graveyard: 1.1, weir: .9, landing: 1, ferry: .8, sunkroad: .8, reedbed: .8 }),
    fences(c, o) { piers(c, o); drownedRoad(c); pools(c, o); },
    fill(c, o) {
      const { b } = c, n = o.snags ?? Math.round(4 + c.D * 9);
      for (let i = 0; i < n; i++) { const x = b.rand(2, 126), z = b.rand(2, 126); if (noise((b.x0 + x) / 41, (b.z0 + z) / 41, 1941, b.seed) < .42) continue; c.fill(b.pick(['snag', 'snag', 'tree_a', 'pine_dead_c', 'stump']), x, z, b.rnd() * 6, b.rand(.7, 1.05), -.25, b.rand(-.16, .16), b.rand(-.16, .16), 1.8); }
    },
    verge(c) {
      // wading posts along the roads, and the reeds pressing in between
      verge(c, 5, 1.5, (x, z, yaw, side, k, h, r) => { if (mod(k, 2) === 0 && h < .8) { c.put('mooring_post', x, z, h * 9, .8 + h * .4, -.2, (h - .4) * .3, (h * 9 % 1 - .5) * .3, .25, .2); if (h < .06) c.lamp(x, 1.6, z, 3, 1.6); } else if (h * 5 % 1 < .7) c.fill('reeds', x + Math.sin(yaw) * -1.6, z + Math.cos(yaw) * -1.6, h * 80, .9 + h * .4, -.1); });
    },
    after(c) { scatter(c, 9, ['bush', 'rock_b'], { least: .5 }); },
    plans: {
      // Water, and a boat on it with a light, and nobody.
      open(F, c, o) {
        const { b } = c, R = Math.min(34, F.R + 4); for (const [u, v, r] of [[0, 0, R], [R * .6, R * .3, R * .6], [-R * .6, -R * .25, R * .62]]) { F.paint('wet', u, v, r, 1, .2); F.paint('grass', u, v, r * .9, 0, .25); F.clear(u, v, r * .8); } F.put('boat', 0, 0, .7, 1.05, -.14, 0, .1);
        F.add('lantern', .3, .5, 0, 1.2, .3); F.lamp(.3, 1, .5, 3, 2.6); F.put('mooring_post', 1.6, 2.6, 0, 1.2, -.2, .1, .1); for (let i = 0; i < 4; i++) { const a = b.rnd() * TAU, q = R * b.rand(.84, 1); bed(F, Math.sin(a) * q, Math.cos(a) * q, 9, 2.8, 1.05); }
        F.put('shroud', 6, -3, 1.2, 1, -.18); F.put('shroud', -5, 5, .3, 1, -.2); if (c.h(3) < .14) F.loot('med', 1.9, .6); o.snags = 3;
      },
      // Small islands, a stone's throw from one another; each belongs to somebody.
      islands(F, c, o) {
        const { b } = c; let n = 0; lake(F, 0, 0, 46);
        for (let i = 0; i < 22 && n < 8; i++) { const a = i * 2.4, r = 5.4 * Math.sqrt(i) * 1.7; if (island(F, Math.sin(a) * r, Math.cos(a) * r * .9, b.rand(3.6, 5.4), { stone: b.pick(['head_a', 'war_stone', 'slab_a']), lit: n % 3 === 0, tree: n % 2 ? b.pick(['snag', 'tree_b']) : null })) n++; i += 1; }
        for (let i = 0; i < 4; i++) F.put('boat', b.rand(-26, 26), b.rand(-24, 24), b.rnd() * 6, 1, -.2, 0, b.rand(-.2, .2)); if (c.h(3) < .17) F.loot('cells', 1.7, .8);
      },
      // A wood that went on standing after the water came.
      drownedwood(F, c, o) {
        const { b } = c; lake(F, 0, 0, 52); const k = 7.4;
        for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) { const h = b.rnd(), u = i * k + (h - .5) * 4.4, v = j * k + (h * 17 % 1 - .5) * 4.4; if (h * 101 % 1 > .5 || Math.abs(v - Math.sin(u / 14) * 6) < 4) continue; const p = h * 53 % 1; F.fill(p < .3 ? 'snag' : p < .55 ? 'tree_a' : p < .75 ? 'pine_dead_c' : p < .9 ? 'tree_b' : 'stump', u, v, h * 90, .75 + p * .4, -.3, (h * 7 % 1 - .5) * .26, (h * 11 % 1 - .5) * .26, 1.8); }
        F.put('boat', 0, .5, HALF + .3, 1, -.14, 0, .08); F.add('coffin', 0, .5, HALF + .3, .9, .18); F.lamp(0, 1.1, .8, 3, 2); for (let i = 0; i < 4; i++) F.lamp(b.rand(-30, 30), b.rand(.5, 1.6), b.rand(-26, 26), 3, b.rand(.9, 1.6));
        for (let i = 0; i < 5; i++) F.put('shroud', b.rand(-20, 20), b.rand(-18, 18), b.rnd() * 6, 1, -.16); if (c.h(3) < .17) F.loot('ammo', 1.6, 2); o.snags = 0;
      },
      // Houses to their sills in it. Up in the last chimney there is still something warm.
      village(F, c, o) {
        const { b } = c; lake(F, 0, 0, 44); F.clear(0, 0, 8); const list = ['house_c', 'house_b', 'house_a'];
        for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 17, v = i % 2 ? -7 : 6, n = list[i % 3]; if (Math.abs(u) > F.U || !F.room(u, v, 6)) continue; F.put(n, u, v, i % 2 ? 0 : PI + b.rand(-.2, .2), 1, -.35 - b.rnd() * .2, b.rand(-.03, .03), b.rand(-.05, .05), HOUSE[n][2]); F.put('barrel', u + 5, v + (i % 2 ? 5 : -5), 0, 1, -.3, .5); }
        F.put('chimney', 3, -16, .2, 1, -.4, 0, .09); F.put('chimney', -11, 15, 1, .95, -.6, .1); F.lamp(3, 5.6, -16, 1, 2);
        for (let i = 0; i < 5; i++) { const u = -26 + i * 13; lamppost(F, u, i % 2 ? .6 : -1, i * 2, { lit: i % 2 > 0, y: -.6, lean: b.rand(-.2, .2), color: 3, size: 2.4 }); } F.put('boat', -4, 2, 1.3, 1, -.15); F.put('coffin', 2.6, -3.4, .7, 1, -.16, 0, .1);
        F.put('coffin', 4.4, -6, 2, 1, -.2, .1); F.put('crate', 0, 5, .4, 1, -.3, .2, .2); if (c.h(3) < .25) F.loot(b.pick(['med', 'ammo']), -2, 3.6); for (const p of [[0, 0], [12, 3], [-12, -2]]) F.grave(...p); o.snags = 5;
      },
      // The churchyard the water found first. The angel is in it to the knees, and looks at that.
      graveyard(F, c, o) {
        const { b } = c, U = 15, V = 13; F.clear(0, 0, 20); lake(F, 0, 0, 30); F.put('mourning_angel', 0, -5, 0, 1.7, -.8, .05); F.lamp(0, 1.1, -3, 3, 3); F.put('gate_arch', 0, V + .3, 0, 1.1, -.5, .03, .05, 1); for (const s of [-1, 1]) F.put('snag', s * 8, -V - 3, s, 1.4, -.2, 0, s * .1);
        for (let j = 0; j < 4; j++) for (let i = -2; i <= 2; i++) { if (!i || b.rnd() < .14) continue; const u = i * 4 + b.rand(-.4, .4), v = -9 + j * 5.4 + b.rand(-.5, .5); F.put(b.pick(['head_a', 'slab_a', 'war_stone', 'tomb_b']), u, v, b.rand(-.2, .2), b.rand(.95, 1.25), -.24, b.rand(-.28, .28), b.rand(-.26, .26)); if (b.rnd() < .13) F.put('coffin', u + .3, v + 2, b.rand(-.6, .6), 1, -.2, 0, b.rand(-.14, .14)); F.grave(u, v + 2); }
        for (let n = 0; n < 4; n++) { const S = F.sub(0, 0, n * HALF), w = n & 1 ? V : U, d = n & 1 ? U : V; for (let u = -w + 1.45; u < w; u += 2.9) if (b.rnd() < .56 && Math.abs(u) > 3.2) S.wall(b.rnd() < .5 ? 'iron_fence_broken' : 'iron_fence', u, d, 0, 1, -.35, b.rand(-.2, .2), 0, true); }
        gibbet(F, 'tree_a', U + 3.6, -V - 1, 0, 1.3, 3); if (c.h(3) < .17) F.loot('cells', 1.8, -4); o.snags = 4;
      },
      // Hurdles of posts, two long arms closing to a gap, as one sets them for eels. This one was set for something else.
      weir(F, c, o) {
        const { b } = c; lake(F, 0, 0, 44); F.clear(0, -6, 9); for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const u = s * (2.9 + i * 1.75), v = -6 + i * 1.95; F.put('mooring_post', u, v, i, 1.75 - i * .05 + b.rand(-.15, .15), -.2, b.rand(-.1, .1), b.rand(-.1, .1), .3); if (i % 5 === 4 && i < 14) F.put('skull_pole', u + s * 1.2, v, 0, 1.5, -.2); } for (let i = 0; i < 9; i++) { const a = -1.9 + i * .475 + PI; F.put('mooring_post', Math.sin(a) * 6, -12 + Math.cos(a) * 6, i, 2, -.2, 0, 0, .3); } for (const s of [-1, 1]) if (F.put('hoist', s * 9, -12, s < 0 ? 0 : PI, 1, -.15, 0, 0, 1.4)) F.add('shroud_hung', s * 9, -12, 0, 1.05, 4.75);
        for (let i = 0; i < 5; i++) F.put('shroud', b.rand(-3.4, 3.4), -12 + b.rand(-3.4, 3), b.rnd() * 6, 1, -.12); F.lamp(0, 1, -12, 3, 3.4); F.put('boat', 4, 8, .4, 1, -.14); F.add('lantern', 4, 8, 0, 1, .34); F.lamp(4, .9, 8, 0, 1); if (c.h(3) < .19) F.loot('ammo', 0, -9);
        for (const p of [[0, 0], [0, 6], [4, 14], [-5, 12]]) F.grave(...p); o.snags = 5;
      },
      // A landing stage: planks on posts in a square, barrels, coffins waiting to be taken over.
      landing(F, c, o) {
        const { b } = c; lake(F, 0, 0, 34); F.clear(0, 0, 13); for (let i = -2; i <= 2; i++) for (let j = 0; j < 2; j++) F.add(b.rnd() < .14 ? 'boardwalk_broken' : 'boardwalk', i * 1.85, -2 + j * 3.95, 0, 1, .12); for (let i = 0; i < 6; i++) F.add('boardwalk', 0, 5.8 + i * 3.9, b.rand(-.03, .03), 1, .08); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) F.put('mooring_post', s * 4.9, -4 + i * 2.6, 0, 1.3, -.2, 0, b.rand(-.06, .06), .3); for (let i = 1; i < 6; i += 2) for (const s of [-1, 1]) F.put('mooring_post', s * 1.15, 5.8 + i * 3.9, 0, 1, -.2, 0, 0, .3);
        for (let i = 0; i < 4; i++) F.put('coffin', -3.2 + i * 1.2, -2.2, b.rand(-.05, .05), 1, .42, 0, 0, .56); F.add('coffin', -2.6, -2.2, .04, 1, .92); F.put('coffin_stack', 3.2, -2, .1, 1, .4); casks(F, 2.4, .7, 0, 3, 1); F.put('boat', -7.4, -1, .1, 1.05, -.14);
        F.add('coffin', -7.4, -1, .1, .85, .2); F.put('boat', 7.6, 1.6, -.14, 1, -.2, 0, .2); F.put('sign_post', -4.4, 3.4, .2, 1, 0); if (F.put('iron_post', 4.3, 2.3, 0, 1.2, 0, 0, 0, .25)) F.add('lantern', 4.3, 2.3, 0, 1.3, 2.8); F.lamp(4.3, 3.2, 2.3, 3, 3); F.lamp(-3.6, 1.2, -.6, 0, 1);
        if (c.h(3) < .28) F.loot(b.pick(['ammo', 'cells']), 0, .6); for (const p of [[0, -8], [-6, 6], [7, 8], [10, -6]]) F.grave(...p); o.snags = 5;
      },
      // They came over the water with the last of them, and the last boat is still loading.
      ferry(F, c, o) {
        const { b } = c; lake(F, 0, 0, 40); F.clear(0, 0, 9); const n = 6;
        for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 7.4, v = Math.sin(i * .8) * 3.4; if (F.put('boat', u, v, HALF + Math.cos(i * .8) * .4, 1.02, -.14, 0, b.rand(-.05, .05))) { if (i < n - 1) F.add(i % 2 ? 'coffin' : 'shroud', u, v, HALF + Math.cos(i * .8) * .4, .85, .24); if (i % 2 === 0) { F.add('lantern', u + 1.6, v + .2, 0, 1, .6); F.lamp(u + 1.6, 1.1, v + .2, i ? 3 : 0, 1.6); } } }
        F.put('mourner', n * 3.7 + 1.6, 1.4, -HALF, 1.05, -.2); for (let i = 0; i < 4; i++) F.put('mooring_post', -n * 3.7 - 2 - i * 3, 1.2 * (i % 2), 0, 1.2, -.2, .1, .1); if (c.h(3) < .17) F.loot('med', n * 3.7 + 3, 0); for (const p of [[0, 7], [-9, -7], [10, 7], [4, -8]]) F.grave(...p);
        o.snags = 4;
      },
      // Where the road went under with everything on it.
      sunkroad(F, c, o) {
        const { b } = c; lake(F, 0, 0, 44); const L = F.V + 10; for (let v = -L; v < L; v += 6) for (const s of [-1, 1]) if (b.rnd() < .85) F.put('iron_post', s * 3.6, v, 0, b.rand(.95, 1.25), -.4, b.rand(-.16, .16), b.rand(-.2, .2), .3);
        for (let i = 0; i < 6; i++) F.put(i % 3 === 1 ? 'cart' : 'car', (i % 2 ? 1 : -1) * 1.3 + b.rand(-.3, .3), -L * .8 + i * L * .3, b.rand(-.35, .35) + (i === 4 ? 1.1 : 0), 1, -.35 - i * .06, b.rand(-.1, .1), b.rand(-.14, .14), 1.6);
        for (const s of [-1, 1]) F.lamp(s * .6, .7, -L * .8 + 2.2, 0, 1.3); for (let i = 0; i < 4; i++) F.put('coffin', b.rand(-9, 9), b.rand(-20, 20), b.rnd() * 6, 1, -.18, .1); F.put('sign_post', 5.6, L * .5, .4, 1.1, -.3, 0, .2); if (c.h(3) < .22) F.loot('ammo', 3, 0); o.snags = 8;
      },
      // Reeds higher than a head, with one way through them, cut lately.
      reedbed(F, c, o) {
        const { b } = c; F.paint('wet', 0, 0, 40, .8, .4); F.paint('tall', 0, 0, 42, 1, .3); F.paint('grass', 0, 0, 42, 1, .3); F.paint('dry', 0, 0, 42, .85, .3); o.dryness = 2; const way = v => Math.sin(v / 9) * 5;
        for (let v = -32; v <= 32; v += 8) for (const s of [-1, 1]) if (Math.abs(v + s * 2) > 3) bed(F, way(v) + s * (5.6 + b.rnd() * 1.6), v + s * 2, 6, 2.7, 1.3); for (let v = -24; v <= 24; v += 12) for (const s of [-1, 1]) bed(F, way(v) + s * (11 + b.rnd() * 3), v, 7, 3.6, 1.2); for (let v = -36; v < 36; v += 6) F.strip('tall', Math.sin(v / 9) * 5, v, Math.sin((v + 6) / 9) * 5, v + 6, 2.6, 0, .4);
        F.floor(0, 0, 5, .8, .05); F.put('kneeler', 0, -1, 0); F.add('candles', 0, .8, 0); F.lamp(0, .5, .8, 0, 1.4); F.put('shroud', 1.7, .4, .3); if (c.h(3) < .22) F.loot('med', -1.5, .4); o.snags = 4; F.grave(0, 5); F.grave(1, -6);
      },

      /* ---------- once in a long while ---------- */
      // Nine boats in a ring, prows together, and between them the water is lit from below.
      fleet(F, c, o) {
        const { b } = c, R = Math.min(30, F.R + 4); lake(F, 0, 0, R); F.clear(0, 0, R * .8);
        for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; if (!F.put('boat', Math.sin(a) * 8.4, Math.cos(a) * 8.4, a + PI, 1.1, -.12)) continue; F.add('shroud', Math.sin(a) * 8.6, Math.cos(a) * 8.6, a, .95, .26); if (i % 3 === 0) F.lamp(Math.sin(a) * 10.4, 1, Math.cos(a) * 10.4, 0, 1.1); F.add('candles', Math.sin(a) * 10.2, Math.cos(a) * 10.2, i, .9, .34); }
        F.lamp(0, .3, 0, 3, 9); F.lamp(1.4, .5, -1, 3, 4); F.loot('cells', 0, 2.4); for (let i = 0; i < 5; i++) F.grave(Math.sin(i * 1.3) * 3.6, Math.cos(i * 1.3) * 3.6); o.snags = 0;
      },
      // They stand in the water to their knees in rows, all of stone, all facing the one who has turned her back.
      choir(F, c, o) {
        const { b } = c; lake(F, 0, 0, 34); F.clear(0, 0, 19); F.put('angel', 0, -11, PI, 1.15, -.6); F.lamp(0, 1, -12.6, 2, 3);
        for (let r = 0; r < 5; r++) for (let i = 0; i < 6 + r; i++) { const a = (i - (5 + r) / 2) * (.26 - r * .012), q = 8 + r * 4.1; if (Math.abs(a) < .1 && r) continue; if (b.rnd() < .9) F.put('mourner', Math.sin(a) * q, -11 + Math.cos(a) * q, a + PI, b.rand(.94, 1.08), -.4, b.rand(-.05, .05), b.rand(-.07, .07)); }
        F.loot('med', 1.6, -9); F.grave(0, -4); F.grave(0, 4); o.snags = 0;
      },
      // Of the church only this is above the water: the top of an arch, with those who climbed onto it.
      belfry(F, c, o) {
        const { b } = c; lake(F, 0, 0, 34); F.clear(0, 0, 15); F.put('gate_arch', 0, 0, .2, 1.5, -3.2, .05, .08, 4); F.lamp(0, 5.4, 0, 3, 4); for (const s of [-1, 1]) { F.put('menhir_b', s * 8, -3 + s, s, .9, -1.4, 0, s * .2); F.put('rubble', s * 5.6, 2, s, 1.1, -.2); }
        F.put('house_c', -1, -13, 0, 1, -.9, 0, .04, 6.4); for (let i = 0; i < 4; i++) F.add('shroud_hung', -1.8 + i * 1.2, 0, 0, 1, 4 - (i % 2) * .3); for (let i = 0; i < 4; i++) F.put('boat', Math.sin(i * 1.5 + .4) * 11, Math.cos(i * 1.5 + .4) * 11, i, 1, -.15); F.loot('ammo', 0, 3);
        F.grave(0, 6); F.grave(-5, 6); F.grave(6, 7); o.snags = 3;
      }
    }
  });

  /* ================================================================ the blocks */
  // One block of any of these lands: its composition first, so that it gets the ground it wants, then what runs on from the
  // neighbours, then what fills the rest, the verges, loose things, and room for the dead to climb out.
  function furnish(id, b) {
    const L = LANDS[id], c = open(b, L), plan = choose(id, b.bx, b.bz, b.seed), F = place(c, seat(L, b.bx, b.bz, b.seed)), o = { x: F.X(0, 0), z: F.Z(0, 0) };
    if (id === 'wheat') c.field = field(b.bx, b.bz, b.seed);
    plan.make(F, c, o);
    // an opening to its front, so that it is seen from the road or from across the block, and one can drive in
    if (!o.shut) for (let v = 4; v < F.V + 26; v += 6) F.clear(0, v, 4.4);
    L.fences(c, o); L.verge(c, o); L.fill(c, o); L.after(c, o); graves(c, 7);
  }
  const GROUND = {
    orchard: ['The Orchard', { dry: .5, wet: .1, grass: .95, tall: .3, soil: .1 }], village: ['The Village', { dry: .5, wet: .16, grass: .75, tall: .26, soil: .22 }],
    deadwood: ['The Deadwood', { dry: .34, wet: .2, grass: .55, tall: .22, soil: .34 }], wheat: ['The Wheat', { dry: .95, wet: .03, grass: 1, tall: .95, soil: .06 }], mire: ['The Mire', { dry: .3, wet: .54, grass: .75, tall: .5, soil: .35 }]
  };
  for (const id in GROUND) P.land(id, { name: GROUND[id][0], ground: GROUND[id][1], make: b => furnish(id, b) });
  // (for tools: which composition a block has)
  P.living = Object.freeze({ name: (id, bx, bz, seed) => LANDS[id] ? choose(id, bx, bz, seed).id : null, seat: (id, bx, bz, seed) => seat(LANDS[id], bx, bz, seed), lanes: (id, bx, bz, seed) => LANDS[id].lanes(bx, bz, seed), plans: id => Object.keys(LANDS[id].plans) });
  return P;
});
