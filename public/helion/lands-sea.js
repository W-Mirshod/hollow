// The Hollow: what the sea left bare. Three lands of Helion, half of all its ground:
//
//   salt      The Salt Pans     white to the horizon, brine that mirrors the sun, one strong thing a block and the rest space
//   reef      The Dead Reef     ridges of coral with lanes of sand between them, all running to the sun, as real reefs do
//   harbour   The Dry Harbour   quays, piers and ships seen from the floor of the sea
//
// Each block gets one plan. Plans are dealt so that no neighbour has the same (dealer), and stand on what belongs to no
// block: brine lakes, the reef's lanes and ridges, the long quays are functions of the world's metres and run on from block
// to block. Contracts: docs/ECLIPSE_PLAIN.md, docs/HELION.md, public/plain/world.js; the shapes: parts-reef.js,
// parts-harbour.js, parts-remains.js.
//
// The ways: a car (r 1.4 m) crosses salt anywhere, follows the lanes of the reef (6 m and wider, open on all four sides of
// every block), and finds a breach in every quay at least each 48 m. Whatever is put down keeps half a metre round what is
// solid of it, so between any two things a survivor passes and there are no pockets.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, fbm, ease, clamp01, BLOCK, LANDMARKS, PARTS } = P;
  const { PI, sin, cos, abs, min, max, floor, ceil, hypot, sqrt, atan2, round } = Math, HALF = PI / 2, TAU = PI * 2;
  const NORTH = PI;                                  // the yaw of whoever faces the sun
  const mod = (a, n) => ((a % n) + n) % n;
  // The yaw that lays a thing's width (x: a wall's run, a ship's length) along (dx, dz); and the one that turns its front there.
  const along = (dx, dz) => atan2(-dz, dx), facing = (dx, dz) => atan2(dx, dz);
  const SEA_LANDS = ['salt', 'reef', 'harbour'];

  /* ================================================================ what a block gets */
  const landCache = new Map();
  const landOf = (bx, bz) => { const k = (bx + 512) * 1024 + bz + 512; let l = landCache.get(k); if (l === undefined) landCache.set(k, l = P.landAt((bx + .5) * BLOCK, (bz + .5) * BLOCK)); return l; };
  // Blocks are dealt in nine turns, like the colours of a map: whoever comes later leaves out what those round it have.
  // weigh(bx, bz, seed) -> { plan: how much it is wanted }. often: a plan that may stand beside its like (still: how much it is wanted beside each).
  function dealer(salt, weigh, often, still = .8) {
    let made = new Map(), of = null;
    return function plan(bx, bz, seed) {
      if (of !== seed) { made = new Map(); of = seed; }
      const key = (bx + 512) * 1024 + bz + 512; let p = made.get(key); if (p !== undefined) return p;
      const turn = mod(bx, 3) + 3 * mod(bz, 3), w = weigh(bx, bz, seed); let sum = 0;
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (mod(bx + dx, 3) + 3 * mod(bz + dz, 3) < turn) { const n = plan(bx + dx, bz + dz, seed); if (w[n]) w[n] *= n === often ? still : max(abs(dx), abs(dz)) > 1 ? .5 : 1e-5; }
      for (const k in w) sum += w[k];
      let r = hash(bx, bz, salt, seed) * sum; for (const k in w) { r -= w[k]; p = k; if (r <= 0) break; }
      made.set(key, p); return p;
    };
  }
  // What a plan is chosen by: the roads that run through the block, and how near a landmark is.
  function lie(bx, bz) {
    const mx = (bx + .5) * BLOCK, mz = (bz + .5) * BLOCK; let roads = 0;
    for (const r of P.ROADS) if (abs(r.at - (r.axis === 'z' ? mx : mz)) < 200) { const t = r.axis === 'z' ? mz : mx; if (t > r.from - 64 && t < r.to + 64 && abs(r.c(t) - (r.axis === 'z' ? mx : mz)) < 62) roads++; }
    let mark = 1e9; for (const l of LANDMARKS) if (l.r > 20) mark = min(mark, hypot(l.x - mx, l.z - mz) - l.r);
    return { roads, mark };
  }

  /* ================================================================ working in a block */
  // The ground a part keeps when it is put down: discs over all that is solid of it at the height of a body. Half a metre more
  // is kept round each (ROOM), so that long thin things may stand close and still nobody is ever shut in between two of them.
  const ROOM = .5;
  const feet = new Map();
  function foot(name) {
    let f = feet.get(name); if (f) return f;
    const p = PARTS.get(name); f = [];
    for (const s of p.solids) {
      if (s.y0 > 1.7) continue;
      if (s.r) { f.push([s.x, s.z, s.r]); continue; }
      const long = s.hx > s.hz, a = long ? s.hx : s.hz, r = min(s.hx, s.hz), n = a - r < .02 ? 1 : ceil(2 * (a - r) / (r + ROOM)) + 1, C = cos(s.yaw), N = sin(s.yaw);
      for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1) * 2 - 1) * (a - r) : 0, u = long ? t : 0, v = long ? 0 : t; f.push([s.x + u * C + v * N, s.z + v * C - u * N, r]); }
    }
    if (!f.length) f.push([0, 0, max(0, min(p.keep, 1.6) - ROOM)]);
    feet.set(name, f); return f;
  }
  // A ship is kept whole: nothing is strewn into her hold.
  const hulls = new Map();
  function hull(name) {
    let f = hulls.get(name); if (f) return f;
    const [w, , d] = PARTS.get(name).size, x = w > d, a = max(w, d) / 2, r = min(w, d) / 2 + .5, n = max(1, ceil((a - r) / r) * 2 + 1); f = [];
    for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1) * 2 - 1) * max(0, a - r + 1) : 0; f.push([x ? t : 0, x ? 0 : t, r]); }
    hulls.set(name, f); return f;
  }

  // The block's tools and what these lands add to them. put stands a thing where it is free and keeps its ground; fill does so
  // too, but stays out of the clearings (rooms) that a plan wants empty.
  function open(b, land) {
    const crowded = LANDMARKS.some(l => l.r > 20 && hypot(l.x - b.x0 - 64, l.z - b.z0 - 64) < l.r + 90), most = crowded ? 17 : 24;
    const kinds = new Set(), rooms = [], lanes = land === 'reef' ? grooves(b) : null, taken = Array.from({ length: 256 }, () => []);
    // (its own ledger of taken ground, by squares of 8 m: a reef asks thousands of times)
    const sq = v => v < 0 ? 0 : v > 127 ? 15 : v >> 3, over = (x, z, r, each) => { for (let j = sq(z - r); j <= sq(z + r); j++) for (let i = sq(x - r); i <= sq(x + r); i++) if (each(taken[j * 16 + i])) return true; return false; };
    const empty = (x, z, r) => !over(x, z, r, l => { for (let i = 0; i < l.length; i += 3) if ((l[i] - x) ** 2 + (l[i + 1] - z) ** 2 < (l[i + 2] + r) ** 2) return true; return false; });
    const reserve = (x, z, r) => { over(x, z, r, l => { l.push(x, z, r); return false; }); };
    const spread = (discs, x, z, yaw, s, each) => { const C = cos(yaw), N = sin(yaw); for (const [u, v, r] of discs) if (each(x + (u * C + v * N) * s, z + (v * C - u * N) * s, r * s + ROOM) === false) return false; return true; };
    const c = {
      b, land, kinds, rooms, lanes, empty, reserve, seed: b.seed, looted: 0,
      h: k => hash(b.bx, b.bz, 1300 + k, b.seed), X: b.x0, Z: b.z0,
      lane: (x, z) => lanes ? laneGap(lanes, x, z) : 1e9,
      free: (x, z, r, edge = .3) => x - r > edge && z - r > edge && x + r < BLOCK - edge && z + r < BLOCK - edge && (!lanes || laneGap(lanes, x, z) > r + .3) && empty(x, z, r) && b.free(x, z, r, .6),
      clear: (x, z, r) => { for (const m of rooms) if ((m[0] - x) ** 2 + (m[1] - z) ** 2 < (m[2] + r) ** 2) return false; return c.free(x, z, r); },
      room: (x, z, r) => { rooms.push([x, z, r]); },
      add: (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => { if (y < 1 && !b.free(x, z, .2, .2)) return false; if (!kinds.has(name)) { if (kinds.size >= most) return false; kinds.add(name); } b.add(name, x, z, yaw, s, y, tx, tz); return true; },
      put: (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0, discs = foot(name)) => spread(discs, x, z, yaw, s, (u, v, r) => c.free(u, v, r)) && c.add(name, x, z, yaw, s, y, tx, tz) && spread(discs, x, z, yaw, s, reserve),
      fill: (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => spread(foot(name), x, z, yaw, s, (u, v, r) => c.clear(u, v, r)) && c.put(name, x, z, yaw, s, y, tx, tz),
      ship: (name, x, z, yaw, s = 1, y = 0, tx = 0, tz = 0) => c.put(name, x, z, yaw, s, y, tx, tz, hull(name)),
      keep: (discs, x, z, yaw, s = 1) => spread(discs, x, z, yaw, s, reserve),
      fits: (discs, x, z, yaw, s = 1) => spread(discs, x, z, yaw, s, (u, v, r) => c.clear(u, v, r)),
      // A place with r metres of free ground, as near the middle of the block as there is one: [x, z] or null.
      spot: (r, reach = 34) => { for (let i = 0; i < 40; i++) { const a = b.rnd() * TAU, q = reach * sqrt((i + b.rnd()) / 40) * 1.25, x = 64 + sin(a) * q, z = 64 + cos(a) * q; if (c.free(x, z, r)) return [x, z]; } return null; },
      lantern: (part, x, z, yaw = 0, y = 0, more) => { if (kinds.size > most - 2 || y < 1.7 && !b.free(x, z, .5, .8)) return false; kinds.add(part); kinds.add(part + '_lit'); if (y < 1.7) reserve(x, z, .8); P.lantern(b, part, x, z, yaw, y, more); return true; },
      // About one block in five hides something, always beside what the plan is about.
      loot: (x, z, odds = .24) => {
        if (c.looted++ || c.h(9) > odds) return; const h = c.h(10);
        for (let i = 0; i < 24; i++) { const u = x + sin(i * 2.4) * .3 * sqrt(i) * 1.6, v = z + cos(i * 2.4) * .3 * sqrt(i) * 1.6; if (u < 3 || v < 3 || u > 125 || v > 125 || !empty(u, v, -.05) || !b.free(u, v, .4, .3)) continue; b.loot(h < .5 ? 'ammo' : h < .82 ? 'med' : 'cells', u, v); reserve(u, v, .4); return; }
      },
      graves: n => { for (let k = 0, i = 0; k < n && i < n * 40; i++) { const x = b.rand(4, 124), z = b.rand(4, 124); if (!c.free(x, z, 1.1)) continue; b.grave(x, z); c.reserve(x, z, .6); b.paint('mud', x, z, 1.9, .55, .8); k++; } }
    };
    return c;
  }
  // A place of its own in the block: (u, v) metres round (x, z), turned, or seen in a mirror.
  function frame(c, x, z, turn = 0, flip = false) {
    const C = cos(turn), N = sin(turn), m = flip ? -1 : 1, X = (u, v) => x + u * m * C + v * N, Z = (u, v) => z - u * m * N + v * C, Y = a => turn + m * a;
    const via = f => (name, u, v, yaw = 0, s, y, tx, tz = 0) => f(name, X(u, v), Z(u, v), Y(yaw), s, y, tx, tz * m);
    return {
      c, X, Z, Y, turn, put: via(c.put), add: via(c.add), fill: via(c.fill), ship: via(c.ship), free: (u, v, r) => c.free(X(u, v), Z(u, v), r), room: (u, v, r) => c.room(X(u, v), Z(u, v), r), loot: (u, v, odds) => c.loot(X(u, v), Z(u, v), odds),
      paint: (ch, u, v, ...more) => c.b.paint(ch, X(u, v), Z(u, v), ...more), pool: (u, v, r) => pool(c, X(u, v), Z(u, v), r), strip: (ch, u, v, u1, v1, ...more) => c.b.strip(ch, X(u, v), Z(u, v), X(u1, v1), Z(u1, v1), ...more),
      lantern: (part, u, v, yaw = 0, y, more) => c.lantern(part, X(u, v), Z(u, v), Y(yaw), y, more), grave: (u, v) => c.b.grave(X(u, v), Z(u, v))
    };
  }
  // Water with a shore of its own rather than a round one: a middle, drawn out one way, and unequal lobes about it.
  function pool(c, x, z, r, v = 1) {
    const { b } = c, at = k => hash(round(c.X + x), round(c.Z + z), 1291 + k, c.seed), way = at(0) * PI, n = 4 + floor(at(1) * 3); b.paint('wet', x, z, r * .62, v, .5);
    for (let i = 0; i < n; i++) {
      const a = (i + at(2 + i) * .9) / n * TAU, q = r * (.24 + .36 * at(12 + i)), d = (r * .92 - q) * (.72 + .28 * abs(cos(a - way))); b.paint('wet', x + sin(a) * d, z + cos(a) * d, q, v, .5);
    }
  }
  // The crust is the uppermost ground and would lie over the roads: it is worn away where they run (and brine stands back
  // from them: a road through a lake is a causeway).
  function bareRoads(c, channels) {
    const { b } = c;
    for (const r of b.roads) {
      const z = r.axis === 'z', t0 = z ? b.z0 : b.x0, u0 = z ? b.x0 : b.z0;
      for (let t = 0; t < BLOCK; t += 16) {
        if (t0 + t + 16 < r.from || t0 + t > r.to) continue; const p = r.c(t0 + t) - u0, q = r.c(t0 + t + 16) - u0; if (min(p, q) > BLOCK + 9 || max(p, q) < -9) continue;
        for (const ch of channels) b.strip(ch, ...(z ? [p, t, q, t + 16] : [t, p, t + 16, q]), r.half + (ch === 'wet' ? 2.4 : 1.4), .04, .42, true);
      }
    }
  }
  // Where another land begins, something of it has strayed over the border.
  const STRAYS = { reef: ['coral_knob', 'reef_rubble'], harbour: ['driftwood', 'wrack_planks'], salt: ['salt_boulder', 'salt_thorns_low'], kneeling: ['kneel_a', 'kneel_f'], orchard: ['driftwood', 'driftwood'], market: ['amphora', 'amphora'] };
  function fringe(c) {
    const { b } = c;
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const n = landOf(b.bx + dx, b.bz + dz); if (n === c.land) continue; const list = STRAYS[n] || ['rubble_m', 'rubble_s'];
      for (let i = 0; i < 7; i++) { const t = b.rand(3, 125), q = 26 * b.rnd() ** 1.6 + 2, x = dx ? (dx > 0 ? 128 - q : q) : t, z = dz ? (dz > 0 ? 128 - q : q) : t; if (noise((c.X + x) / 19, (c.Z + z) / 19, 871, c.seed) > .42) c.fill(list[i & 1], x, z, n === 'kneeling' ? NORTH + b.rand(-.2, .2) : b.rand(0, TAU), b.rand(.75, 1.2), -.04); }
    }
  }

  /* ================================================================ the Salt Pans */
  // Where the brine stands: lakes a hundred metres and more across, with islands of crust, the same for every block they touch.
  const brine = (x, z, seed) => clamp01((fbm(x / 300, z / 300, 811, seed) - .59) / .08) * (noise(x / 47, z / 47, 815, seed) < .3 ? .2 : 1);
  // Where the salt was worked, and where it never was.
  const worked = (x, z, seed) => ease((noise(x / 520, z / 520, 821, seed) - .36) / .28);
  function lakes(c) {
    const { b } = c, S = 16;
    for (let i = ceil(c.X / S - .5); (i + .5) * S < c.X + BLOCK; i++) for (let j = ceil(c.Z / S - .5); (j + .5) * S < c.Z + BLOCK; j++) {
      const x = (i + .5 + (hash(i, j, 813, c.seed) - .5) * .4) * S, z = (j + .5 + (hash(i, j, 814, c.seed) - .5) * .4) * S, v = brine(x, z, c.seed);
      if (v > 0) b.paint('wet', x - c.X, z - c.Z, 24, .5 + .5 * v, .46);
    }
  }
  // Old wheel tracks: somebody crossed all this before. They run for kilometres and lead nowhere in particular.
  function ruts(c) {
    const { b } = c;
    for (const z of [true, false]) {
      const S = z ? 410 : 530, u0 = z ? c.X : c.Z, t0 = z ? c.Z : c.X;
      for (let k = floor((u0 - 80) / S); k <= floor((u0 + BLOCK + 80) / S); k++) {
        const at = t => (k + .5) * S + (noise(t / 240, k * 5.1, z ? 831 : 832, c.seed) - .5) * 260 - u0;
        for (let t = 0; t < BLOCK; t += 16) { const p = at(t0 + t), q = at(t0 + t + 16); if (max(p, q) < 0 || min(p, q) > BLOCK) continue; const s = z ? [p, t, q, t + 16] : [t, p, t + 16, q]; b.strip('salt', ...s, 1.9, .42, .7, true); b.strip('track', ...s, 1.9, .8, .7); }
      }
    }
  }
  const crust = (c, x, z, n, wide) => { const { b } = c; for (let i = 0; i < n; i++) { const a = i * 2.4 + c.h(3) * 6, q = wide * sqrt((i + .4) / n), u = x + sin(a) * q, v = z + cos(a) * q; if (u > 3 && v > 3 && u < 125 && v < 125 && b.roadGap(u, v) > 3.4) c.add(i & 1 ? 'salt_polygons_b' : 'salt_polygons_a', u, v, a * 3, b.rand(.85, 1.3), .005 * (i % 4)); } };
  const trail = (c, pts, half = .9, v = .3) => { for (let i = 1; i < pts.length; i++) { c.b.strip('salt', ...pts[i - 1], ...pts[i], half, v, .8, true); c.b.strip('mud', ...pts[i - 1], ...pts[i], half, .6, .8); } };

  // Small things that lie alone in the white: each is a sentence, not a heap.
  const ALONE = {
    crawler(c, x, z) { if (!c.put('dead_crawl', x, z, c.b.rand(-.3, .3))) return; trail(c, [[x, z - 1], [x + 1.2, z - 8], [x - .6, z - 16], [x + .4, z - 27]], .8, .25); c.reserve(x, z - 8, 3); },
    shoes(c, x, z) { const { b } = c; for (let i = 0; i < 9; i++) c.add('sandals', x + (i % 3 - 1) * 1.7 + b.rand(-.2, .2), z + floor(i / 3) * 1.9 + b.rand(-.2, .2), b.rand(-.1, .1), 1.1); c.reserve(x, z + 2, 3.2); c.put('sandal_pile', x + 4.5, z + 4, 1); },
    robe(c, x, z) { c.put('robe_warning', x, z, c.b.rand(-.5, .5)); c.put('salt_cairns', x + 2.2, z - 1.4, 2); },
    hand(c, x, z) { c.put('hand_reaching', x, z, c.b.rand(0, TAU), c.b.rand(1, 1.5), -.1, .1); c.b.paint('mud', x, z, 3, .6, .7); },
    head(c, x, z) { c.put('fallen_head', x, z, c.b.rand(-.7, .7), c.b.rand(1, 1.25), -.25, .06); c.put('salt_boulder', x + 4.4, z + 1, 1); },
    bell(c, x, z) { c.put('buoy_bell', x, z, c.b.rand(0, TAU), 1.15); c.add('rope_coil', x + 2.4, z + .8, 1); },
    boat(c, x, z) { c.put(c.b.pick(['boat_row', 'boat_upturned', 'boat_broken']), x, z, c.b.rand(0, TAU)); c.put('salt_cairns', x + 4.5, z + 2, 0); },
    fish(c, x, z) { c.put('fish_mummy', x, z, c.b.rand(0, TAU), 1.3); c.add('fish_bones', x + 2.6, z - 1.7, 1); },
    old(c, x, z) { c.put('dead_seated', x, z, NORTH + c.b.rand(-.2, .2)); c.add('begging_bowls', x + .9, z - 1, 1); c.add('satchel', x - .9, z + .5, 2); },
    drums(c, x, z) { c.put('iron_drum', x, z, 0); c.put('iron_drum_lying', x + 2.1, z + 1.3, .6); c.b.paint('ash', x + 1, z + .8, 3.4, .8, .7); c.b.paint('salt', x + 1, z + .8, 3, .2, .7, true); },
    awake(c, x, z) { c.put('one_awake', x, z, NORTH); },
    stele(c, x, z) { c.put('stele_sun', x, z, c.b.rand(-.3, .3), 1.1, -.2, .09, .12); c.put('rubble_m', x + 2.8, z + .7, 1); },
    sleeper(c, x, z) { c.add('skeleton_lying', x, z, NORTH); c.add('mask_gold', x + 1.1, z - .6, .4); c.reserve(x, z, 1.8); },
    bearers(c, x, z) { c.put('dead_litter', x, z, NORTH + c.b.rand(-.3, .3)); trail(c, [[x, z + 2], [x + 1, z + 12], [x - 1, z + 26]], .9, .4); },
    trees(c, x, z) { for (const [u, v, s] of [[0, 0, 1.5], [2.6, 1.4, 1.1], [-1.6, 2.8, .8]]) c.put('salt_tree', x + u, z + v, u, s); },
    stones(c, x, z) { for (const [u, v, s] of [[0, 0, 1.6], [3.1, 1, 1], [-1.4, 3.1, .7]]) c.put('salt_boulder', x + u, z + v, u * 2, s, -.1 * s); }
  };
  const dune = (c, x, z, yaw, s = 1) => { const C = cos(yaw), N = sin(yaw), d = 1.1 * s; if (!c.put('salt_bank', x + N * d, z + C * d, yaw, s)) return false; return c.add('salt_bank', x - N * d, z - C * d, yaw + PI, s); };
  // Something the sea carried far out and set down.
  function stranded(c, x, z) {
    const { b } = c, h = c.h(5), wreck = shipOf(b.bx, b.bz, c.seed)[0];
    if (wreck) { const long = wreck === 'wreck_ribs' ? b.rand(-.5, .5) : wreck === 'wreck_bow' ? b.rand(-.8, .8) : wreck === 'wreck_stern' ? b.rand(-.6, .6) : b.rand(-.5, .5) + (b.chance(.5) ? PI : 0); if (c.ship(wreck, x, z, long, 1, 0)) { b.paint('sand', x, z + 3, 15, .7, .8); b.paint('salt', x, z + 3, 13, .35, .7, true); c.put('anchor', x + 13, z + 9, h * 6); c.put('driftwood', x - 12, z + 8, .4); c.add('wrack_planks', x + 6, z + 12, 1.2); c.loot(x + 2, z + 9.5, .5); return; } }
    if (c.put(h < .5 ? 'car_sunk' : 'car_turned', x, z, h * 9, 1)) {
      const a = h * 9, dx = -sin(a), dz = -cos(a), pts = [[x, z]]; for (let i = 1; i < 7; i++) pts.push([x + dx * i * 11 + sin(i * .9) * 3 * i, z + dz * i * 11 + cos(i * .7) * 2 * i]); trail(c, pts, 1.6, .35);
      c.put('survivor_camp', x + 5 * cos(a), z - 5 * sin(a), h * 3); c.loot(x + 5 * cos(a) + .1, z - 5 * sin(a) + .1, .6);
    }
  }

  const SALT = {
    // nothing, and one thing in it
    white(c) {
      const { b } = c, p = c.spot(6, 38); if (!p) return; const names = Object.keys(ALONE), i = floor(noise(b.bx * .73, b.bz * .91, 841, c.seed) * 97 + c.h(1) * names.length) % names.length;
      ALONE[names[i]](c, ...p); c.loot(p[0] + 1.6, p[1] + 1.6, .16); crust(c, p[0] + b.rand(-20, 20), p[1] + b.rand(4, 24), 9, 15);
    },
    // salt raked into cones to dry, in rows that run to the sun, brine shining between them
    cones(c) {
      const { b } = c, turn = b.chance(.75) ? 0 : HALF, F = frame(c, 64, 64, turn), U = b.rand(24, 50), V = b.rand(34, 56), A = 7.6, S = 4.7, w = c.h(2) * 40;
      for (let i = ceil(-U / A); i * A <= U; i++) {
        const u = i * A; if (mod(i, 2) === 0) for (let v = -V, on = true; v < V - 2; v += 3.4) { if (b.chance(.13)) on = !on; if (on) F.paint('wet', u + A / 2 + b.rand(-.4, .4), v, b.rand(2.4, 3.9), 1, .5); }
        for (let k = ceil(-V / S); k * S <= V; k++) { const v = k * S; if (noise(u / 17 + w, v / 17, 851, c.seed) < .27) continue; F.put('salt_cone', u + b.rand(-.25, .25), v + b.rand(-.3, .3), b.rand(0, TAU), b.rand(.86, 1.14) * (abs(v) > V - 6 ? .8 : 1)); }
      }
      const n = b.pick([-1, 1]), u = n * (U + 3), v = b.rand(-10, 16); F.put('salt_tools', u, v, 1); F.put(b.pick(['dead_seated', 'dead_sentry', 'kneel_h']), u + n * 1.4, v - 2.6, -n * HALF); F.put('salt_blocks', u + n * 2.4, v + 3, .3); F.loot(u + n * 1.8, v + 1, .3);
      if (c.h(4) < .3) F.lantern('lantern_post', u, v - 6);
    },
    // evaporating pans in a grid: each at its own stage, from a mirror to white crust
    pans(c) {
      const { b } = c, W = 32, D = 24, X = i => i * W, Z = j => 4 + j * D, cells = [], on = (i, j) => cells[(i + 1) * 9 + j + 1] === true;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
        const x = X(i) + W / 2, z = Z(j) + D / 2, far = hypot((x - 64) / 64, (z - 64) / 64); if (c.h(20 + i * 5 + j) < far * .62 - .12 || b.roadGap(x, z) < 15 || !c.free(x, z, 13, -20)) continue;
        cells[(i + 1) * 9 + j + 1] = true; const h = c.h(50 + i * 5 + j), v = h < .24 ? .06 : h < .42 ? .5 : 1, bed = h > .24 && h < .5 ? .25 : 1;
        for (const o of [-7.6, 0, 7.6]) { b.strip('wet', x - 11.6, z + o, x + 11.6, z + o, 4.3, v, .16, true); if (bed < 1) { b.strip('salt', x - 11.6, z + o, x + 11.6, z + o, 4.2, bed, .2, true); b.strip('mud', x - 11.6, z + o, x + 11.6, z + o, 4.2, .85, .2); } }
        if (h < .24) for (let p = 0; p < 4; p++) for (let q = 0; q < 3; q++) c.put('salt_cone', x - 10 + p * 6.6 + b.rand(-.3, .3), z - 6.4 + q * 6.4 + b.rand(-.3, .3), p + q, b.rand(.75, 1.05));
      }
      const edge = (x, z, yaw) => { if (b.roadGap(x, z) > 4.4 && b.free(x, z, .4, 3.4) && c.empty(x, z, .4)) c.add('pan_edge', x, z, yaw + (b.chance(.5) ? PI : 0), 1, b.rand(-.06, 0)); };
      for (let j = 0; j <= 5; j++) for (let i = 0; i < 4; i++) if (on(i, j) || on(i, j - 1)) for (let k = 0; k < 4; k++) edge(X(i) + 4 + k * 8, Z(j), 0);
      for (let i = 0; i <= 4; i++) for (let j = 0; j < 5; j++) if (on(i, j) || on(i - 1, j)) { for (let k = 0; k < 3; k++) if (i > 0 || k) edge(max(.6, min(127.4, X(i))), Z(j) + 4 + k * 8, HALF); if (on(i, j) && on(i - 1, j) && c.h(80 + i * 6 + j) < .55) c.put('salt_sluice', X(i), Z(j) + 12, HALF); }
      // the boards the rakers walked, along one of the dams, and who is still there
      const w = 1 + floor(c.h(6) * 3), x = X(w) + 1.5; for (let j = 0; j < 5; j++) if (on(w, j) || on(w - 1, j)) for (let k = 0; k < 6; k++) if (b.roadGap(x, Z(j) + 2 + k * 4) > 3.5 && b.chance(.9)) c.add('salt_walk', x + b.rand(-.08, .08), Z(j) + 2 + k * 4, b.chance(.5) ? PI : 0);
      const j = 1 + floor(c.h(7) * 3), z = Z(j) + 6.5; c.put('dead_sentry', x + 2, z, HALF); c.put('salt_tools', x + 2.4, z + 3.4, 2); c.loot(x + 1.4, z + 2, .3);
      if (c.h(8) < .4) c.put('windpump', X(w === 3 ? 2 : 3) + 4.4, Z(j) + 4.6, c.h(11) * .8 - .4); if (c.h(12) < .35) c.lantern('lantern_post', x - 3, z + 9.5, 0);
    },
    // eyes of brine that welled up through the crust and dried round their rims
    springs(c) {
      const { b } = c, [x, z] = c.spot(9) || [64, 64];
      for (let i = 0; i < 17; i++) { const a = i * 2.4 + c.h(1) * 6, q = i ? 6 + 38 * sqrt(i / 17) * b.rand(.85, 1.1) : 0, s = i ? b.rand(.45, 1.5) : 2.5, u = x + sin(a) * q, v = z + cos(a) * q; if (!c.free(u, v, 2.5 * s)) continue; b.paint('wet', u, v, 5 * s, .52, .9); b.paint('wet', u, v, 2.15 * s, 1, .12); c.add('brine_rim', u, v, b.rand(0, TAU), s); c.reserve(u, v, 2.5 * s); }
      for (let i = 0; i < 14; i++) { const a = b.rand(0, TAU), q = b.rand(8, 46); c.put(i % 3 ? 'salt_mushroom' : 'salt_thorns_low', x + sin(a) * q, z + cos(a) * q, i % 3 ? a : b.rand(-.2, .2), b.rand(.6, 1.5), -.03); }
      c.loot(x + 6.4, z + 2, .2);
    },
    // one of the pillars that are nearly people, alone in the middle of a mirror
    pillar(c) {
      const { b } = c, p = c.spot(5, 26); if (!p) return; const [x, z] = p, big = c.h(1) < .6, s = big ? b.rand(1.1, 1.75) : b.rand(1.2, 1.7);
      if (c.h(2) < .7) { pool(c, x, z, 30); pool(c, x + b.rand(-26, 26), z - 14, 22); pool(c, x + b.rand(-26, 26), z + 12, 18); }
      else crust(c, x, z, 12, 20);
      c.put(big ? 'salt_pillar_b' : 'salt_pillar_a', x, z, NORTH + b.rand(-.5, .5), s); if (c.h(3) < .4) c.put('salt_pillar_a', x + 4.8, z + 3, NORTH - .3, .55); trail(c, [[x, z + 2], [x + 1.6, z + 14], [x - 1, z + 28], [x + 2, z + 44]], .8, .5); c.loot(x + 1.9, z + 2.2, .25);
    },
    // they went to the sun one behind the other
    procession(c) {
      const { b } = c, x = b.rand(36, 92), sway = b.rand(-14, 14), w = b.rand(0, 6), at = z => x + sin(z / 40 + w) * sway, n = 9;
      for (let i = 0; i < n; i++) { const z = 118 - i * 13.4, s = .75 + .95 * i / n; c.put(i === n - 1 ? 'salt_pillar_b' : i % 4 === 2 ? 'salt_mushroom' : 'salt_pillar_a', at(z), z, NORTH + b.rand(-.25, .25), i % 4 === 2 && i < n - 1 ? 1.3 : i === n - 1 ? 1.35 : s, -.04); }
      const pts = []; for (let z = 126; z >= 0; z -= 14) pts.push([at(z), z]); trail(c, pts, 1.1, .35); for (let z = 16; z < 118; z += 23) pool(c, at(z) + 19 + sin(z) * 4, z, 14); c.loot(at(118) + 2, 116, .25);
    },
    // where blocks were cut: steps into the crust, stacks waiting for beasts
    cutters(c) {
      const { b } = c, F = frame(c, 64, 64, b.pick([0, HALF, PI, -HALF]) + b.rand(-.12, .12), b.chance(.5));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { if (c.h(20 + i * 3 + j) < .22) continue; const u = -30 + i * 13.5, v = -20 + j * 11 + (i & 1) * 3, wet = c.h(40 + i * 3 + j); for (const o of [-2.2, 2.2]) { F.strip('salt', u - 3, v + o, u + 3, v + o, 2.9, .05, .12, true); F.strip('mud', u - 3, v + o, u + 3, v + o, 2.9, .9, .12); if (wet < .45) F.strip('wet', u - 2.4, v + o, u + 2.4, v + o, 2.6, .95, .2); } }
      for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) if (b.chance(.8)) { const u = -26 + i * 6.8 + b.rand(-.3, .3), v = 21 + j * 6.3, s = b.rand(.95, 1.15); if (F.put('salt_blocks', u, v, b.rand(-.12, .12), s) && b.chance(.45)) F.add('salt_blocks', u + b.rand(-.1, .1), v, b.rand(-.2, .2), s * .86, .86 * s); }
      F.put('market_cart', 27, 24, 2.6); F.put('ribcage', 27.6, 18.6, .3); F.add('ox_skull', 27.2, 16.6, NORTH); F.put('salt_tools', -8, -8, 1); F.put('dead_seated', 20, -13, -HALF); F.put('dead_sentry', -36, 14, HALF); F.loot(25, 20.4, .4);
    },
    // the caravan that carried it, still in line
    caravan(c) {
      const { b } = c, a = b.rand(-.9, .9) + (b.chance(.5) ? PI : 0), dx = sin(a), dz = cos(a), n = 11, w = b.rand(0, 6);
      for (let i = 0; i < n; i++) {
        const t = (i - n / 2 + .5) * 9.4, o = sin(t / 21 + w) * 5, x = 64 + dx * t + dz * o, z = 64 + dz * t - dx * o; if (x < 4 || z < 4 || x > 124 || z > 124) continue;
        if (i === n - 1) { c.put('robe_warning', x, z, a); continue; } if (!c.put('ribcage', x, z, a + b.rand(-.12, .12), b.rand(1.25, 1.5))) continue;
        c.add('ox_skull', x + dx * 2.1 + b.rand(-.3, .3), z + dz * 2.1, a + b.rand(-.7, .7), 1.2); if (i % 2) c.put('salt_blocks', x + dz * 2.1, z - dx * 2.1, a, .8); else if (i % 4 === 0) c.put('bales', x - dz * 2, z + dx * 2, a + .3); if (i === 3) c.loot(x + dz * 3.4, z - dx * 3.4, .35);
      }
      const pts = []; for (let t = -60; t <= 44; t += 9) { const o = sin(t / 21 + w) * 5; pts.push([64 + dx * t + dz * o, 64 + dz * t - dx * o]); } trail(c, pts, 1.8, .5);
    },
    // waves of salt that stayed where the wind stopped
    drifts(c) {
      const { b } = c; for (let j = 0; j < 9; j++) { const z = 10 + j * 13.4, w = b.rand(0, 128); for (let i = 0; i < 2; i++) { const x0 = mod(w + i * 58, 128), n = 1 + floor(b.rnd() * 3.4); for (let k = 0; k < n; k++) dune(c, x0 + k * 6.1, z + sin((x0 + k * 6) / 19) * 3.4, b.rand(-.16, .16), b.rand(.9, 1.35) * (k === 0 || k === n - 1 ? .72 : 1)); } }
      for (let j = 0; j < 7; j++) pool(c, b.rand(8, 120), 17 + j * 13.4, b.rand(5, 12)); const p = c.spot(3); if (p) { ALONE[b.pick(['awake', 'sleeper', 'hand', 'trees'])](c, ...p); c.loot(p[0] + 1.7, p[1] + 1.2, .25); }
    },
    // spray frozen in flight, all of it blown south
    thorns(c) {
      const { b } = c, [x, z] = c.spot(8, 22) || [64, 64], w = c.h(2) * 30;
      for (let i = 0; i < 46; i++) { const a = i * 2.4, q = 41 * sqrt((i + .5) / 46), u = x + sin(a) * q * 1.15, v = z + cos(a) * q; if (noise(u / 13 + w, v / 13, 861, c.seed) < .38) continue; const k = 1 - q / 60; c.put(i % 5 === 4 ? 'salt_thorns_low' : 'salt_thorns', u, v, b.rand(-.3, .3), (i % 5 === 4 ? 1.5 : 1.15) * k * b.rand(.8, 1.4), -.05); }
      for (let i = 0; i < 6; i++) c.put('salt_tree', x + b.rand(-30, 30), z + b.rand(-30, 30), b.rand(0, TAU), b.rand(1, 2)); c.put('kneel_g', x + 3, z + 4, NORTH); pool(c, x + 20, z - 18, 18); c.loot(x + 1, z + 5, .25);
    },
    wreck(c) { const p = c.spot(13, 20) || c.spot(5, 40); if (p) stranded(c, ...p); if (p) crust(c, p[0], p[1] + 20, 7, 13); },
    // posts that go out into the water, one shorter than the other, and stop
    posts(c) {
      const { b } = c, a = b.rand(-.35, .35) + (b.chance(.5) ? HALF : 0), F = frame(c, 64, 64, a); for (let i = 0; i < 8; i++) F.paint('wet', 0 + b.rand(-9, 9), -44 + i * 9, b.rand(16, 25), 1, .45);
      for (let i = 0; i < 20; i++) if (i !== 11) F.put('posts_blank', 0, 50 - i * 4.75, HALF, 1, -.035 * i, 0, 0); F.put('robe_warning', .2, -49, 0, 1, -.1); F.put('boat_row', 5, 14, 1.4); F.add('oars', 9, 26, 1.2); F.loot(5.2, 17, .3);
    },
    // a windpump that lifts nothing
    windpump(c) {
      const { b } = c, p = c.spot(9, 22); if (!p) return; const F = frame(c, ...p, b.rand(-.5, .5), b.chance(.5)); F.put('windpump', 0, 0, b.rand(-.3, .3), 1.12); F.paint('wet', 0, 0, 3.4, 1, .3);
      for (let v = 3; v < 34; v += 8) F.strip('wet', 0, v, b.rand(-1, 1), v + 8, 1.7, 1, .5); for (let i = 0; i < 9; i++) F.paint('wet', sin(i) * 11, 42 + cos(i * 1.7) * 9, b.rand(8, 13), 1, .4);
      F.put('salt_sluice', 0, 18, 0); F.put('salt_sluice', .4, 29, 0); for (let i = 0; i < 6; i++) F.put('salt_blocks', 7 + (i % 2) * 3.2, -4 + (i >> 1) * 4.6, b.rand(-.2, .2)); F.put('salt_tools', -5, 4, 1); F.put('dead_seated', -5.6, -1.6, HALF);
      if (c.h(3) < .45) F.lantern('lantern_post', 4.4, 5.4, 0); F.loot(-4, 1.6, .4);
    },
    // the ones who came this far out to be nearer
    kneelers(c) {
      const { b } = c, [x, z] = c.spot(9, 24) || [64, 64], all = ['kneel_a', 'kneel_b', 'kneel_c', 'kneel_d', 'kneel_g', 'kneel_h'];
      for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) if (b.chance(.72)) c.put(j === 3 && i === 5 ? 'one_awake' : b.pick(all), x + (i - 3) * 2.5 + b.rand(-.3, .3), z + (j - 2) * 3.3 + b.rand(-.3, .3), NORTH + b.rand(-.12, .12), b.rand(.94, 1.06));
      pool(c, x - 9, z - 24, 19); pool(c, x + 12, z - 27, 15); c.put('kneel_a', x + b.rand(-3, 3), z - 20, NORTH); c.loot(x + 9.6, z + 4, .3);
    },
    // a sun as wide as a square, drawn in ash for somebody high above
    sign(c) {
      const { b } = c, [x, z] = c.spot(10, 14) || [64, 64], n = b.pick([11, 13]), a0 = b.rand(0, 1);
      const dark = (ch, ...at) => { b.strip('salt', ...at, ch, .02, .3, true); b.strip('ash', ...at, ch, .95, .3); };
      for (let i = 0; i < 14; i++) { const p = i / 14 * TAU, q = p + TAU / 14; dark(1.1, x + sin(p) * 8, z + cos(p) * 8, x + sin(q) * 8, z + cos(q) * 8); }
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, C = cos(a), S = sin(a), r = i % 2 ? 26 : 34; dark(1.3, x + S * 11.5, z + C * 11.5, x + S * r, z + C * r); if (b.roadGap(x + S * (r + 3), z + C * (r + 3)) > 2) c.put('salt_cairns', x + S * (r + 3), z + C * (r + 3), a, 1.2); }
      c.put('stele_sun', x, z, 0, 1.35); if (c.h(4) < .6) c.lantern('brazier', x, z + 3.2, 0, 0); c.loot(x + 1.6, z + 1, .6);
    },
    // a chain that something in the sky holds tight
    chain(c) {
      const { b } = c, p = c.spot(9, 20); if (!p) return; const [x, z] = p, a = b.rand(-.5, .5); c.put('chain_up', x, z, a, 1.15); c.add('chain_up', x, z, a + HALF, 1.15, 13.8); b.paint('mud', x, z, 5, .9, .6); b.paint('salt', x, z, 5, .1, .6, true);
      c.put('chain_heap', x + 4, z + 3.4, 1); for (let i = 0; i < 3; i++) c.put('chain_run', x + 11 + i * 8 * cos(.3), z + 6 + i * 8 * sin(.3), -.3); c.put('kneel_c', x - 3.4, z + 4.6, facing(3.4, -4.6)); c.put('kneel_a', x - 5.4, z + 2.4, facing(5.4, -2.4)); c.loot(x + 3, z - 2.4, .4);
    }
  };
  const saltPlan = dealer(901, (bx, bz, seed) => {
    const { roads, mark } = lie(bx, bz), k = worked((bx + .5) * BLOCK, (bz + .5) * BLOCK, seed), n = 1 - k * .75, big = roads ? .5 : 1, at = (u, v) => brine((bx + u) * BLOCK, (bz + v) * BLOCK, seed), sea = (at(.5, .5) + at(.25, .3) + at(.75, .3) + at(.25, .7) + at(.75, .7)) / 5, dry = 1 - .94 * sea;   // (nobody cuts salt or rakes it where the brine stands)
    const seldom = (i, p) => hash(bx, bz, 906 + i, seed) < p ? 3 : 0;      // (what is only good because one meets it seldom)
    return { white: 3.4, cones: 2.8 * k * dry, pans: 2.8 * k * big * dry, springs: .9 * n * dry, pillar: 1.2 * n + sea, cutters: k * big * dry, caravan: .5, drifts: n * dry, thorns: .7 * n * dry, wreck: mark < 90 ? 0 : .8, posts: (.5 + sea) * big, windpump: (.9 * k + .1) * dry, procession: seldom(0, .06) * big, kneelers: seldom(1, .06), sign: roads ? 0 : seldom(2, .05), chain: seldom(3, .035) };
  }, 'white');
  P.land('salt', {
    name: 'The Salt Pans', ground: { salt: .96, wet: .16, sand: .3 },
    make(b) { const c = open(b, 'salt'); lakes(c); ruts(c); SALT[saltPlan(b.bx, b.bz, b.seed)](c); fringe(c); c.graves(5); bareRoads(c, ['salt', 'wet']); }
  });

  /* ================================================================ the Dead Reef */
  // Spurs and grooves: ridges of coral at right angles to the sea that built them, with floors of sand between. The lanes run
  // to the sun every 42 m, cut across every 60; whatever is put down stays off them.
  const LANE = { z: { every: 42, sway: 15, half: 3.5 }, x: { every: 61, sway: 17, half: 3.1 } };
  const laneC = (axis, k, t, seed) => { const L = LANE[axis], n = axis === 'z' ? 1 : 2; return (k + .5 + (hash(k, n, 881, seed) - .5) * .24) * L.every + (noise(t / 47, k * 3.7 + n, 882, seed) - .5) * L.sway; };
  function grooves(b) {
    const list = [];
    for (const axis of ['z', 'x']) {
      const L = LANE[axis], u0 = axis === 'z' ? b.x0 : b.z0, t0 = axis === 'z' ? b.z0 : b.x0;
      for (let k = floor((u0 - 30) / L.every) - 1; k <= ceil((u0 + BLOCK + 30) / L.every); k++) {
        const at = new Float32Array(83); let near = false; for (let i = 0; i < 83; i++) { at[i] = laneC(axis, k, t0 - 16 + i * 2, b.seed) - u0; if (at[i] > -14 && at[i] < BLOCK + 14) near = true; }
        if (near) list.push({ z: axis === 'z', k, half: L.half, at });
      }
    }
    return list;
  }
  // Metres from a place in the block to the edge of the nearest lane, negative on it.
  function laneGap(lanes, x, z) {
    let d = 1e9;
    for (const l of lanes) { const t = ((l.z ? z : x) + 16) / 2, i = t < 0 ? 0 : t > 81 ? 81 : t | 0, a = l.at[i], s = (l.at[i + 1] - a) / 2, v = abs((l.z ? x : z) - a - s * (t - i) * 2) / sqrt(1 + s * s) - l.half; if (v < d) d = v; }
    return d;
  }
  // The middle of the ridge between lanes k and k + 1.
  const ridge = (k, z, seed) => (laneC('z', k, z, seed) + laneC('z', k + 1, z, seed)) / 2 + (noise(z / 31, k * 2.3, 883, seed) - .5) * 9;
  // The reef's own walls, in runs of 8 m pieces, the same for both blocks they touch: some on the ridges, most of them close
  // along the lanes that run north, now on one side, now on both. Their doors lead from one lane to the next.
  // each(x, z, yaw, run, i): in the block's metres, also for the pieces of the neighbours' that come next.
  function reefWalls(c, each) {
    const { seed } = c, S = 8, k0 = floor((c.X - 40) / LANE.z.every) - 1, k1 = ceil((c.X + BLOCK + 40) / LANE.z.every);
    for (let k = k0; k <= k1; k++) for (const e of [0, -1, 1]) {
      const run = k * 3 + e, bar = e ? .5 : .63, at = e ? t => laneC('z', k, t, seed) + e * (LANE.z.half + 1.95) : t => ridge(k, t, seed);
      for (let i = floor(c.Z / S) - 1; i <= ceil((c.Z + BLOCK) / S); i++) {
        if (noise(i * S / 46, run * 5.3, 884, seed) <= bar || hash(run, i, 885, seed) < .03) continue;
        const t = (i + .5) * S, p = at(t - S / 2), q = at(t + S / 2), x = (p + q) / 2 - c.X, z = t - c.Z; if (x > -9 && z > -9 && x < BLOCK + 9 && z < BLOCK + 9) each(x, z, along(q - p, S), run, i);
      }
    }
  }
  const LOW = .9;                                    // a table smaller than this would have its top in the way of a head
  const WALLFOOT = [[-3.3, 0, 1.1], [-1.65, 0, 1.1], [0, 0, 1.1], [1.65, 0, 1.1], [3.3, 0, 1.1]];
  function walls(c) {
    const { b, seed } = c, list = [], stands = new Set(), key = (run, i) => run * 4096 + i;
    reefWalls(c, (x, z, yaw, run, i) => {
      const C = cos(yaw), N = sin(yaw), here = x >= 0 && z >= 0 && x < BLOCK && z < BLOCK, other = (d, e) => landOf(b.bx + d, b.bz + e) !== 'reef';
      // (the houses of another land stand up to its edge)
      let ok = !(x < 5 && other(-1, 0) || x > 123 && other(1, 0) || z < 7 && other(0, -1) || z > 121 && other(0, 1));
      for (const [u] of WALLFOOT) { const p = x + u * C, q = z - u * N; if (laneGap(c.lanes, p, q) < 1.5 || b.roadGap(p, q) < 2.4 || !c.empty(p, q, 1.5) || !b.free(p, q, .9)) ok = false; for (const m of c.rooms) if (hypot(m[0] - p, m[1] - q) < m[2] + 1.2) ok = false; }
      if (ok) stands.add(key(run, i)); if (ok || !here) list.push([x, z, yaw, run, i, ok && here]);
    });
    for (const [x, z, yaw, run, i, own] of list) {
      // Whatever has no neighbour on one side runs out there; what has none at all is left away.
      const before = stands.has(key(run, i - 1)), after = stands.has(key(run, i + 1)); if (own && !before && !after) continue; c.keep(WALLFOOT, x, z, yaw); if (!own) continue;
      if (!before || !after) { c.add('reef_wall_end', x, z, after ? yaw + PI : yaw, 1, -.05); continue; }
      c.add('reef_wall', x, z, yaw + (hash(run, i, 886, seed) < .5 ? PI : 0), 1, -.05);
      // heads have grown into its foot, beside its door
      const h = hash(run, i, 896, seed), e = h < .5 ? 1 : -1; for (const [u, v, s] of [[3, 1.7 * e, .85 + h * .5], [.4, -1.8 * e, .8 + (h * 7 % 1) * .4]]) { const p = x + u * cos(yaw) + v * sin(yaw), q = z - u * sin(yaw) + v * cos(yaw); if (p < 3 || q < 3 || p > 125 || q > 125 || laneGap(c.lanes, p, q) < 1.9 || (h * 13 + u) % 1 < (u > 1 ? .4 : .75)) continue; c.add('coral_head', p, q, h * 30, s, -.1); c.reserve(p, q, 1.08 * s + .5); }
    }
  }
  // Coral does not stand about singly: it grows into and over itself. Heaps of five or six that hold together, each a place in
  // its own right; [part, x, z, yaw, scale, y].
  const HEAPS = [
    [['coral_head_big', 0, 0, 0, 1.2], ['coral_head', 2.7, .7, 1, 1.05], ['coral_head', -2.5, .9, 2, .85], ['coral_tubes', -1.5, -2.6, .4, 1.15], ['coral_stag', 2.6, -3, 1, 1], ['coral_sprig', .4, -.9, 0, 1.7, 4.2]],
    [['coral_head', 0, 0, 0, 1.55], ['coral_tubes', -.5, -2, 0, 1.5], ['coral_tubes', 2, -1.1, 2, 1.1], ['coral_head', -2.2, .5, 1, 1], ['coral_knob', 1.3, 2, 0, 1.4], ['coral_fan', -3.3, .9, .1, 1.2]],
    [['coral_table', 0, 0, 0, 1.4], ['coral_head', -1.4, .5, 1, .9], ['sponge_barrels', 1.7, .7, 0, 1.15], ['coral_table', 3.3, -2.5, 1, .98], ['coral_stag', -1.5, -2.8, 0, 1.15]],
    [['coral_head', 0, .3, 0, 1.25], ['coral_fan', -2, -.3, .1, 1.55], ['coral_fan', 1.8, -.9, -.15, 1.75], ['coral_fan', .1, -2.1, .05, 1.35], ['coral_stag', 2.6, 3.1, 0, 1]],
    [['coral_head_big', -1.6, 0, .5, 1.1], ['coral_head_big', 1.6, -.7, -.4, 1.35], ['coral_tubes', -.6, -2.9, 0, 1.3], ['coral_sprig', 2, -1.3, 1, 2, 4.7], ['coral_knob', 4.3, 1.4, 0, 1.3], ['coral_fan', -4.2, -1.2, .2, 1.1]],
    [['coral_stag', 0, 0, 0, 1.7], ['coral_stag', 2.2, 1, 2, 1.2], ['coral_stag', -2.1, .6, 4, 1.3], ['coral_table', .5, -2.6, 0, 1.15], ['coral_knob', -1, 2.1, 0, 1.2]]
  ];
  const heapFoot = HEAPS.map(h => h.flatMap(([n, u, v, a, s, y]) => y ? [] : foot(n).map(([p, q, r]) => [u + (p * cos(a) + q * sin(a)) * s, v + (q * cos(a) - p * sin(a)) * s, r * s])));
  function heap(c, k, x, z, yaw, s) {
    if (!c.fits(heapFoot[k], x, z, yaw, s)) return false; const C = cos(yaw), N = sin(yaw); c.keep(heapFoot[k], x, z, yaw, s);
    for (const [n, u, v, a, q, y] of HEAPS[k]) c.add(n, x + (u * C + v * N) * s, z + (v * C - u * N) * s, yaw + a, q * s, y ? y * s : -.07); return true;
  }
  // What grows where: whole thickets of one kind, tall on the ridge and low toward the lanes.
  // How thick it grows, 0..1: whole stretches of a ridge are bare, others closed.
  const thick = (x, z, seed) => ease((noise(x / 41, z / 41, 889, seed) * .7 + noise(x / 15, z / 15, 897, seed) * .3 - .3) / .32);
  // What stands along the lanes, close to them: it makes them the corridors they are. Whole stretches of one kind, then a gap.
  const HEDGE = [['coral_fan', 1.7, 1.25, 1.85], ['coral_tubes', 1.2, 1.15, 1.6], ['coral_head', 1.2, 1.1, 1.8], ['coral_table', 1.3, .95, 1.4], ['coral_head_big', 2.2, .85, 1.1], ['coral_stag', 1.2, 1.2, 1.8]];
  function hedge(c, tall, dense) {
    const { b, seed } = c;
    for (const l of c.lanes) for (const e of [-1, 1]) for (let t = b.rand(0, 4); t < BLOCK; t += b.rand(4.3, 7.2)) {
      const w = (l.z ? c.Z : c.X) + t, k = l.k * 5.3 + (l.z ? 0 : 91) + e * 1.7; if (noise(w / 23, k, 880, seed) < .64 - .3 * dense) continue;
      const f = noise(w / 34, k + 40, 881, seed), g = b.rnd(), [name, r, s0, s1] = tall && g < .7 ? HEDGE.find(q => q[0] === tall) : HEDGE[floor(clamp01((f - .25) / .5 + (g - .5) * .5) * 5.99)], s = s0 + (s1 - s0) * b.rnd();
      const u = l.at[(t + 16) / 2 | 0] + e * (l.half + (l.z || name !== 'coral_fan' ? r : .3) * s + .75 + g * .9), x = l.z ? u : t, z = l.z ? t : u; if (x < 2 || z < 2 || x > 126 || z > 126) continue;
      c.fill(name, x, z, name === 'coral_fan' ? b.rand(-.3, .3) : name === 'coral_head_big' ? (l.z ? -e * HALF : e > 0 ? PI : 0) + b.rand(-.5, .5) : g * TAU, s, -.06, b.rand(-.05, .05), b.rand(-.05, .05));
    }
  }
  function grow(c, { dense = 1, tall = null } = {}) {
    const { b, seed } = c, small = c.h(12) < .5 ? 'urchins' : 'starfish', shut = c.h(13) < .4 ? 'clam_shut' : 'clam'; walls(c); hedge(c, tall, dense);
    // the heaps, in the middle of the ridges
    for (let S = 8.6, i = floor(c.X / S); i * S < c.X + BLOCK; i++) for (let j = floor(c.Z / S); j * S < c.Z + BLOCK; j++) {
      const h = hash(i, j, 898, seed), g = hash(i, j, 899, seed), x = (i + .5 + (h - .5) * .9) * S - c.X, z = (j + .5 + (g - .5) * .9) * S - c.Z; if (x < 4 || z < 4 || x > 124 || z > 124 || c.lane(x, z) < 3.4 || h * 17 % 1 > thick(c.X + x, c.Z + z, seed) * dense * .38) continue;
      const f = noise((c.X + x) / 44, (c.Z + z) / 44, 890, seed), k = floor(clamp01((f - .22) / .56 + (g - .5) * .5) * 5.99); heap(c, k, x, z, (h * 5 % 1 < .5 ? 0 : PI) + (g - .5) * 1.6, .96 + (h * 29 % 1) * .3);
    }
    for (let S = 4.7, i = floor(c.X / S); i * S < c.X + BLOCK; i++) for (let j = floor(c.Z / S); j * S < c.Z + BLOCK; j++) {
      const h = hash(i, j, 887, seed), g = hash(i, j, 888, seed), x = (i + .5 + (h - .5) * .8) * S - c.X, z = (j + .5 + (g - .5) * .8) * S - c.Z; if (x < 1 || z < 1 || x > 127 || z > 127) continue; const d = c.lane(x, z); if (d < .7) continue;
      const wx = c.X + x, wz = c.Z + z, q = h * 7.31 % 1; if (q > (.05 + .24 * thick(wx, wz, seed)) * dense) continue;
      const f = noise(wx / 21, wz / 21, 890, seed), yaw = g * TAU, s = .8 + (h * 13.7 % 1) * .55; let name;
      if (d > 3.4) name = tall && g < .7 ? tall : f > .64 ? 'coral_table' : f > .54 ? (g < .55 ? 'coral_tubes' : 'coral_head') : f > .47 ? 'coral_head' : f > .38 ? (g < .6 ? 'coral_tubes' : 'coral_fan') : f > .28 ? (g < .6 ? 'coral_fan' : 'coral_stag') : g < .7 ? 'coral_stag' : 'sponge_barrels';
      else name = f > .6 ? (g < .5 ? 'coral_head' : 'coral_stag') : f > .45 ? (g < .55 ? 'coral_fan' : 'sponge_barrels') : f > .33 ? (g < .4 ? shut : 'coral_knob') : g < .6 ? 'coral_stag' : 'coral_knob';
      const lean = name === 'coral_table' ? .1 : name === 'coral_tubes' ? .12 : .05; c.fill(name, x, z, name === 'coral_fan' ? (g - .5) * .7 : name === shut ? round(g * 2) * PI + (h - .5) * .9 : yaw, name === 'coral_fan' ? s * 1.15 : name === 'coral_table' ? max(s, LOW) : s, -.06, (h - .5) * 2 * lean, (g - .5) * 2 * lean);
    }
    // the foot of the ridges: what lies along a lane
    for (const l of c.lanes) for (let t = b.rand(0, 3); t < BLOCK; t += b.rand(2, 4.6)) for (const e of [-1, 1]) {
      if (b.chance(.45)) continue; const i = (t + 16) / 2 | 0, u = l.at[i] + e * (l.half + b.rand(.8, 2)), x = l.z ? u : t, z = l.z ? t : u, r = b.rnd(); if (x < 1 || z < 1 || x > 127 || z > 127) continue;
      c.fill(r < .42 ? 'coral_sprig' : r < .6 ? small : r < .74 ? 'shells' : r < .9 ? 'reef_rubble' : 'coral_knob', x, z, b.rand(0, TAU), b.rand(.8, 1.7), -.03);
    }
  }
  function reefFloor(c) {
    const { b, seed } = c;
    for (let k = floor((c.X - 40) / LANE.z.every) - 1; k <= ceil((c.X + BLOCK + 40) / LANE.z.every); k++) for (let t = 0; t < BLOCK; t += 16) { const p = ridge(k, c.Z + t, seed) - c.X, q = ridge(k, c.Z + t + 16, seed) - c.X; if (max(p, q) < -13 || min(p, q) > BLOCK + 13) continue; b.strip('coral', p, t, q, t + 16, 15, 1, .55); }
    // what water is left stands in the lanes
    for (const l of c.lanes) for (let i = 8; i < 74; i += 6) { const h = hash(l.k * 2 + (l.z ? 1 : 0), i + (l.z ? b.bz : b.bx) * 100, 891, seed); if (h > .3) continue; const t = i * 2 - 16, u = l.at[i] + (h - .15) * 12; if (c.lanes.some(o => o.z !== l.z && abs((l.z ? t : u) - o.at[max(0, min(82, ((l.z ? u : t) + 16) / 2 | 0))]) < 17)) continue; pool(c, l.z ? u : t, l.z ? t : u, 4 + h * 15); }
  }
  // An arch over a lane, square to it.
  function arch(c, l, t, s = 1) { const i = (t + 16) / 2 | 0, u = l.at[i], a = (l.at[i + 1] - l.at[i - 1]) / 4, x = l.z ? u : t, z = l.z ? t : u; if (x < 5 || z < 5 || x > 123 || z > 123 || c.b.roadGap(x, z) < 6 || !c.empty(x, z, 1) || !c.b.free(x, z, 1)) return null; const yaw = l.z ? atan2(a, 1) : atan2(1, a), C = cos(yaw), N = sin(yaw); if (!c.add('reef_arch', x, z, yaw, s)) return null; for (const f of [-1, 1]) c.reserve(x + f * 2.95 * s * C, z - f * 2.95 * s * N, 1.6 * s); return { x, z, yaw }; }
  const lanesOf = (c, z) => c.lanes.filter(l => l.z === z && l.at[40] > 14 && l.at[40] < 114);
  // The middle of a ridge between two cuts, for a room of radius r: [x, z] in the block, or null. It opens on its lanes.
  function cell(c, r) { for (let i = 0; i < 30; i++) { const x = c.b.rand(r + 3, 125 - r), z = c.b.rand(r + 3, 125 - r), d = c.lane(x, z); if (d > min(r * .55, 9) && d < r + 3 && c.empty(x, z, r * .8) && c.b.free(x, z, r * .8)) return [x, z]; } return null; }
  const sandy = (c, x, z, r) => { c.room(x, z, r); c.b.paint('coral', x, z, r + 1.5, .05, .4, true); };

  const REEF = {
    maze(c) { for (let i = 0; i < 3; i++) { const p = cell(c, 7); if (!p) break; sandy(c, ...p, 6.5); const h = c.h(30 + i); if (h < .3) { c.put('clam', ...p, h * 9, 1.6); c.loot(p[0] + 2, p[1] + 1, .3); } else if (h < .5) { c.add('skeleton_lying', ...p, NORTH); c.reserve(...p, 1.6); } else if (h < .75) c.put('sea_lily', ...p, h * 9, 1.4); else c.put('coral_head', ...p, h * 9, 1.7); } grow(c); },
    // a nave: arch behind arch over the sand, the sun at its end
    nave(c) {
      const { b } = c, l = b.pick(lanesOf(c, true)); if (!l) return REEF.maze(c); let n = 0;
      for (let t = 12 + b.rand(0, 5); t < 120; t += b.rand(13, 16.5)) { const a = arch(c, l, t, b.rand(1, 1.22)); if (a && n++ % 2 === 0) for (const f of [-1, 1]) c.put('coral_fan', a.x + f * 5.6, a.z + 6.5, b.rand(-.2, .2), b.rand(1.2, 1.6)); }
      c.loot(l.at[40], 64.5, .3); grow(c);
    },
    // a whale came down here before there was a city: one walks up the inside of it
    whale(c) {
      const { b } = c; let F = null, best = -1;
      // (it lies along a ridge, where the most of it has room: a lane may pass through it, but not through its head)
      for (let i = 0; i < 26; i++) { const G = frame(c, b.rand(20, 108), b.rand(32, 96), b.rand(-.4, .4) + (i & 1 ? PI : 0), b.chance(.5)); let n = G.free(0, 22.4, 2) && G.free(0, 25.6, 2) ? 9 : 0; for (let v = -15; v < 15; v += 5) n += G.free(-3.6, v, .9) + G.free(3.6, v, .9); if (n > best) { best = n; F = G; } } for (let v = -24; v <= 24; v += 8) sandy(c, F.X(0, v), F.Z(0, v), 8.5);
      for (let i = 0; i < 7; i++) { const v = -15 + i * 4.7, s = [1.02, 1.2, 1.32, 1.36, 1.28, 1.12, .92][i]; for (const f of [-1, 1]) if (hash(i, f, 3, b.bx) > .12) F.put('whale_rib', f * 3.5 * s, v, f > 0 ? PI : 0, s * b.rand(.95, 1.05), -.1, 0, b.rand(-.06, .06)); }
      F.put('whale_skull', 0, 24.5, 0, 1.35); for (const [v, s] of [[-22, .9], [-13.6, 1.05]]) F.put('whale_spine', .1, v, HALF, s, -.04); F.add('bone_heap', 2.2, 18, 1); F.loot(0, 17.6, .55); if (c.h(4) < .4) { F.add('salt_candles', -1.6, 20, 0, 1.1); } grow(c);
    },
    // one tree of stone beside the other, each as wide as a roof
    tables(c) { const { b } = c; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { const h = hash(b.bx * 20 + i, b.bz * 20 + j, 892, c.seed), x = 5 + i * 7.7 + (h - .5) * 3.4 + (j & 1) * 3.8, z = 5 + j * 7.7 + (h * 7 % 1 - .5) * 3.4; if (noise((c.X + x) / 38, (c.Z + z) / 38, 893, c.seed) < .46) continue; c.put('coral_table', x, z, h * 60, LOW + .05 + (h * 11 % 1) * .8, -.08, (h * 17 % 1 - .5) * .14, (h * 23 % 1 - .5) * .14); } const p = cell(c, 6); if (p) { sandy(c, ...p, 5); c.put('dead_embrace', ...p, NORTH); c.loot(p[0] + 1.6, p[1] + 1, .35); } grow(c, { dense: .6, tall: 'coral_table' }); },
    // the oldest head of them all, and what grew up looking at it
    elder(c) {
      const { b } = c, p = cell(c, 14) || c.spot(9, 40); if (!p) return REEF.maze(c); const [x, z] = p; sandy(c, x, z, 14); c.put('coral_head_big', x, z, b.rand(-.6, .6), 2.15, -.3); c.add('coral_tubes', x + .6, z - 2.4, 1, 1.1, 7.2); c.add('coral_stag', x - 2.2, z - 1.2, 2, 1.3, 6.9);
      for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + .2; c.put(i % 3 === 1 ? 'coral_tubes' : 'coral_fan', x + sin(a) * 12.2, z + cos(a) * 12.2, i % 3 === 1 ? a : a, b.rand(1, 1.4)); } c.loot(x + .4, z + 3.4, .5); grow(c);
    },
    // rows of pipes round a floor, as if somebody were to play
    organ(c) {
      const { b } = c, p = cell(c, 13) || c.spot(8, 40); if (!p) return REEF.maze(c); const F = frame(c, ...p, b.rand(-.6, .6)); sandy(c, ...p, 13); for (const [q, n, s] of [[8.6, 8, 1.05], [12, 11, 1.45]]) for (let i = 0; i < n; i++) { const a = PI + ((i + .5) / n - .5) * 3.9; if (abs(a - PI) > .24) F.put('coral_tubes', sin(a) * q, cos(a) * q, a + PI, s * b.rand(.85, 1.15), -.1, .06); }
      F.put('sea_lily', 0, -1, 0, 1.5); for (let i = 0; i < 5; i++) F.put('kneel_' + 'abdgh'[i], (i - 2) * 2.1, 4.4 + (i & 1), NORTH); F.pool(0, -2, 6); F.loot(1.8, -1.8, .5); grow(c, { tall: 'coral_tubes' });
    },
    // a garden: clams in beds round a pool, lilies over them
    garden(c) {
      const { b } = c, p = cell(c, 14) || c.spot(9, 40); if (!p) return REEF.maze(c); const F = frame(c, ...p, b.rand(0, TAU)); sandy(c, ...p, 14); F.pool(0, 0, 7.6);
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; if (i !== 4) F.put(i % 3 === 2 ? 'clam_shut' : 'clam', sin(a) * 8.2, cos(a) * 8.2, a, b.rand(1.1, 1.6)); if (i % 2 === 0) F.put('sea_lily', sin(a + .3) * 11.6, cos(a + .3) * 11.6, a, b.rand(1, 1.5)); if (i % 3 === 0) F.add('starfish', sin(a + .2) * 5.4, cos(a + .2) * 5.4, a * 3, 1.3); } F.put('sponge_barrels', 1.4, -11, 1, 1.4); F.loot(0, 6.4, .45); grow(c);
    },
    // a ship the reef has taken
    wreck(c) {
      const { b } = c, ship = shipOf(b.bx, b.bz, c.seed)[0]; let F = null; for (let i = 0; ship && i < 40 && !F; i++) { const G = frame(c, b.rand(18, 110), b.rand(18, 110), b.rand(-.4, .4)); if (G.ship(ship, 0, 0, LONG[ship] ? HALF : 0)) F = G; }
      if (!F) return REEF.maze(c); for (const v of [-9, 0, 9]) sandy(c, F.X(0, v), F.Z(0, v), 9);
      for (let i = 0; i < 12; i++) { const a = b.rand(0, TAU), q = b.rand(6, 13); F.put(b.pick(['coral_stag', 'coral_fan', 'coral_head', 'coral_knob']), sin(a) * q, cos(a) * q, b.rand(-.4, .4), b.rand(.7, 1.3)); } F.put('anchor', 7.5, 6, 1); F.add('wrack_planks', -7, 7, .4); F.loot(5.4, 3.4, .5); grow(c);
    },
    // white antlers to the chest, and people standing in them
    thicket(c) { const { b } = c; for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const h = hash(b.bx * 24 + i, b.bz * 24 + j, 894, c.seed), x = 4 + i * 5.2 + (h - .5) * 2, z = 4 + j * 5.2 + (h * 7 % 1 - .5) * 2; if (h * 31 % 1 > .54 || noise((c.X + x) / 34, (c.Z + z) / 34, 895, c.seed) < .4) continue; c.put('coral_stag', x, z, h * 60, .8 + (h * 11 % 1) * 1.15, -.06); } for (let i = 0; i < 3; i++) { const p = c.spot(1.2, 44); if (p) c.put(i ? 'dead_sentry' : 'robe_warning', ...p, b.rand(-.6, .6)); } const p = c.spot(1.4, 40); if (p) c.loot(...p, .3); grow(c, { dense: .55, tall: 'coral_stag' }); },
    // veils across the wind, one behind the other
    fans(c) { const { b } = c; for (const l of lanesOf(c, true)) for (let t = 5 + b.rand(0, 4); t < 124; t += b.rand(5.5, 8)) for (const e of [-1, 1]) { if (b.chance(.12)) continue; const u = l.at[(t + 16) / 2 | 0] + e * (l.half + 2.7); c.put('coral_fan', u, t + e * 1.4, b.rand(-.16, .16), b.rand(1.05, 1.75), -.05); if (b.chance(.5)) c.put('coral_fan', u + e * 4.4, t + b.rand(-1, 1), b.rand(-.2, .2), b.rand(1.2, 1.9), -.05); } grow(c, { dense: .8, tall: 'coral_fan' }); },
    // walls also across the ridges: the deep of it
    deep(c) {
      const { b } = c; for (let i = 0; i < 12; i++) { const p = [b.rand(11, 117), b.rand(9, 119)], yaw = b.rand(-.3, .3), C = cos(yaw), N = sin(yaw), ok = [-7, -5, -3, -1, 1, 3, 5, 7].every(u => c.free(p[0] + u * C, p[1] - u * N, 1.5)); if (ok) for (const e of [-1, 1]) { const x = p[0] + e * 3.96 * C, z = p[1] - e * 3.96 * N; c.add('reef_wall_end', x, z, e > 0 ? yaw : yaw + PI, 1, -.05); c.keep(WALLFOOT, x, z, yaw); } }
      for (const z of [true, false]) for (const l of lanesOf(c, z)) if (b.chance(.7)) arch(c, l, b.rand(20, 108), b.rand(1, 1.15)); const p = cell(c, 7); if (p) { sandy(c, ...p, 6); c.put('dead_crawl', ...p, 0); c.loot(p[0], p[1] + 2.6, .4); } grow(c, { dense: 1.15 });
    }
  };
  // What one hopes to have imagined: each once in some twenty blocks, set where a lane passes and looking into it.
  const HORROR = ['coral_head_face', 'sponge_mouth', 'whale_hand'];
  const horror = dealer(903, () => ({ none: .82, coral_head_face: .06, sponge_mouth: .06, whale_hand: .06 }), 'none', 1);
  function dread(c) {
    const name = horror(c.b.bx, c.b.bz, c.seed); if (!HORROR.includes(name)) return;
    for (let i = 0; i < 30; i++) { const l = c.lanes[floor(c.b.rnd() * c.lanes.length)], t = c.b.rand(10, 118), e = c.b.pick([-1, 1]), u = l.at[(t + 16) / 2 | 0] + e * (l.half + (name === 'whale_hand' ? 3.6 : 2.6)), x = l.z ? u : t, z = l.z ? t : u; if (c.put(name, x, z, l.z ? -e * HALF : e > 0 ? PI : 0, name === 'whale_hand' ? 1.25 : 1.1, -.08)) return; }
  }
  const reefPlan = dealer(904, (bx, bz, seed) => { const { roads, mark } = lie(bx, bz), big = roads || mark < 70 ? .5 : 1; return { maze: 1.6, nave: 1.2, whale: .8 * big, tables: 1, elder: 1 * big, organ: .7 * big, garden: .9 * big, wreck: .7 * big, thicket: 1, fans: 1, deep: 1.2 }; });
  P.land('reef', {
    name: 'The Dead Reef', ground: { sand: 1, coral: .2, salt: .12, wet: .14 },
    make(b) { const c = open(b, 'reef'); reefFloor(c); dread(c); REEF[reefPlan(b.bx, b.bz, b.seed)](c); if (c.h(15) < .22) reefLamp(c); c.graves(7); bareRoads(c, ['coral', 'salt', 'wet']); }
  });
  function reefLamp(c) { const p = c.spot(1, 46); if (p) c.lantern('lantern_ship', p[0], p[1], c.b.rand(0, TAU)); }

  /* ================================================================ the Dry Harbour */
  // The big ships: which of them a block may show. None shows twice in a block and the eight round it.
  const SHIPS = ['wreck_cog', 'wreck_barge', 'wreck_ribs', 'wreck_bow', 'wreck_stern'];
  const wants = (bx, bz, seed) => { const l = landOf(bx, bz); if (l === 'harbour') return { graveyard: 2, basin: 1, broken: 2, yard: 1, piers: 1 }[harbourPlan(bx, bz, seed)] || 0; return l === 'reef' && reefPlan(bx, bz, seed) === 'wreck' || l === 'salt' && saltPlan(bx, bz, seed) === 'wreck' && hash(bx, bz, 910, seed) < .6 ? 1 : 0; };
  let fleet = new Map(), fleetOf = null;
  function shipOf(bx, bz, seed) {
    if (fleetOf !== seed) { fleet = new Map(); fleetOf = seed; }
    const key = (bx + 512) * 1024 + bz + 512; let l = fleet.get(key); if (l) return l; l = [];
    // (who wants most is served first, then by turns, as the plans are dealt)
    const n = wants(bx, bz, seed), turn = (x, z, m) => (3 - m) * 9 + mod(x, 3) + 3 * mod(z, 3); if (n) {
      const gone = new Set(); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (turn(bx + dx, bz + dz, wants(bx + dx, bz + dz, seed)) < turn(bx, bz, n)) for (const s of shipOf(bx + dx, bz + dz, seed)) gone.add(s);
      const left = SHIPS.filter(s => !gone.has(s)); for (let i = 0; i < n && left.length; i++) l.push(left.splice(floor(hash(bx, bz, 911 + i, seed) * left.length), 1)[0]);
    }
    fleet.set(key, l); return l;
  }
  // The two steamers came from far away: one of them in each harbour, no more.
  let steam = null, steamOf = null;
  function steamer(bx, bz, seed) {
    if (steamOf !== seed) {
      steam = new Map(); steamOf = seed;
      P.REGIONS.forEach(([x, z, land, reach], i) => {
        if (land !== 'harbour') return; let best = 2, at = null, R = ceil(reach / BLOCK), mx = floor(x / BLOCK), mz = floor(z / BLOCK);
        for (let u = mx - R; u <= mx + R; u++) for (let v = mz - R; v <= mz + R; v++) { const h = hash(u, v, 921 + i, seed); if (h >= best || landOf(u, v) !== 'harbour') continue; const l = lie(u, v); if (l.roads || l.mark < 70 || P.edgeDepth((u + .5) * BLOCK, (v + .5) * BLOCK) < 130 || P.aqueductAt && P.aqueductAt((u + .5) * BLOCK, (v + .5) * BLOCK) < 60) continue; best = h; at = [u, v]; }
        if (at) steam.set(at[0] * 4096 + at[1], (i + (seed & 1)) % 2 ? 'steamer_a' : 'steamer_b');
      });
    }
    return steam.get(bx * 4096 + bz);
  }

  /* ---------- quays ---------- */
  // [part, how far its middle lies before the wall's face, its yaw to the wall]
  const MOORED = [['boat_row', 2, 0], ['boat_upturned', 2, 0], ['boat_broken', 2, 0], ['boat_stack', 2.2, 0], ['anchor', 1.8, .4], ['chain_heap', 1.8, 0], ['chain_run', 1.6, 0], ['net_poles', 1.6, 0], ['pier_fallen', 4.6, -HALF], ['harbour_crane', 5, 0]];
  const PIECE = 8, TOP = 3.4, QUAYFOOT = [[-3.2, 0, 1.2], [-1.1, 0, 1.1], [1.1, 0, 1.1], [3.2, 0, 1.2]], STAIRFOOT = [...QUAYFOOT, [-2.7, 1.8, .9], [0, 1.8, .9]];
  // A run of n pieces from (x, z) toward yaw's own +x. what(i) -> 'wall' (default), 'stair', 'back' (a stair on the far side), or
  // null: a breach. What meets no other wall falls apart, or ends in a bastion. top(x, z, yaw, i): what stands on it.
  function quay(c, x, z, yaw, n, { what = () => 'wall', top, ends = 'fall', own = true } = {}) {
    const C = cos(yaw), N = sin(yaw), at = i => [x + (i + .5) * PIECE * C, z - (i + .5) * PIECE * N], inside = (p, q) => p >= 0 && q >= 0 && p < BLOCK && q < BLOCK, kind = [];
    for (let i = 0; i < n; i++) { const [p, q] = at(i); kind[i] = what(i) || null; if (kind[i] && own && !QUAYFOOT.every(([u, , r]) => c.free(p + u * C, q - u * N, r + 2.4, .2))) kind[i] = null; }
    for (let i = 0; i < n; i++) if (kind[i] && !kind[i - 1] && !kind[i + 1]) kind[i] = null;
    for (let i = 0; i < n; i++) {
      if (!kind[i]) continue; const [p, q] = at(i), first = !kind[i - 1], last = !kind[i + 1], turned = kind[i] === 'back', here = inside(p, q);
      const round = ends === 'round' || ends === 'mixed' && hash(i, floor(x + z), 931, c.seed) < .5;
      let part = kind[i] === 'wall' ? 'quay_wall' : 'quay_stair', a = turned ? yaw + PI : yaw;
      if ((first || last) && !round) { part = 'quay_end'; a = last ? yaw : yaw + PI; }
      if (here) { c.add(part, p, q, a, 1, 0); if (part !== 'quay_end' && top) top(p, q, yaw, i); }
      c.keep(part === 'quay_stair' ? STAIRFOOT : QUAYFOOT, p, q, a);
      if ((first || last) && round) for (const f of [first && -1, last && 1]) if (f) { const u = p + f * 4 * C, v = q - f * 4 * N; if (inside(u, v)) c.add('quay_corner', u, v, yaw, 1); c.reserve(u, v, 2.7); if (inside(u, v) && c.h(16) < .3 && f > 0) c.lantern('lantern_ship', u, v, yaw, TOP); }
      if (here) c.b.strip('salt', p - 4 * C, q + 4 * N, p + 4 * C, q - 4 * N, 4.6, .9, .7);
    }
    // what was moored to it lies at its foot, where the tide let go of it (never before a breach)
    for (let i = 1; i < n - 1; i++) if (kind[i] === 'wall' && kind[i - 1] && kind[i + 1]) {
      const [p, q] = at(i), h = hash(round(p + c.X), round(q + c.Z), 932, c.seed), e = h * 17 % 1 < .5 ? 1 : -1, w = MOORED[floor(h * 53 % 1 * MOORED.length)]; if (h > .46 || !inside(p, q)) continue;
      const v = (w[1] + 1.7) * e; c.put(w[0], p + v * N, q + v * C, yaw + w[2] + (h - .23) * .9 + (e > 0 ? 0 : PI), .95 + h * .4);
    }
    return kind;
  }
  // The long quays of the whole harbour: walls on every second side of the blocks or so, each way, with a breach at least every
  // 48 m, and nothing where a road, a landmark or another land is.
  const MOLE = 256;
  const wild = (x, z, r) => { if (P.roadAt(x, z).d < r + 1.5 || P.edgeDepth(x, z) < r + 18) return false; for (const l of LANDMARKS) if (hypot(l.x - x, l.z - z) < l.r + r) return false; return landOf(floor(x / BLOCK), floor(z / BLOCK)) === 'harbour'; };
  function longQuays(c, top) {
    const { b, seed } = c;
    for (const axis of ['x', 'z']) {
      const n = axis === 'x' ? 1 : 2, u0 = axis === 'x' ? c.Z : c.X, t0 = axis === 'x' ? c.X : c.Z;
      for (let k = floor((u0 - 40) / MOLE); k <= floor((u0 + BLOCK + 40) / MOLE); k++) {
        const u = (k + (axis === 'x' ? .5 : 0)) * MOLE + (hash(k, n, 941, seed) - .5) * 70, m = u - u0; if (m < -8 || m > BLOCK + 8) continue;
        const i0 = floor(t0 / PIECE) - 2, count = BLOCK / PIECE + 4;
        const there = i => {
          const t = (i + .5) * PIECE, x = axis === 'x' ? t : u, z = axis === 'x' ? u : t; if (noise(t / 90, k * 7.7 + n, 942, seed) < .4) return null;
          const g = mod(i, 6), gap = floor(hash(floor(i / 6), k * 2 + n, 943, seed) * 6); if (g === gap || g === (gap + 1) % 6 && hash(floor(i / 6), k, 944, seed) < .6) return null;
          // (no wall runs through another)
          const o = axis === 'x' ? 0 : .5, S = MOLE, q = round(t / S - o); for (let e = q - 1; e <= q + 1; e++) if (abs((e + o) * S + (hash(e, 3 - n, 941, seed) - .5) * 70 - t) < 11) return null;
          if (!wild(x, z, 5)) return null; const h = hash(i, k * 2 + n, 945, seed); return h < .12 ? 'stair' : h < .2 ? 'back' : 'wall';
        };
        const x = axis === 'x' ? i0 * PIECE - c.X : m, z = axis === 'x' ? m : i0 * PIECE - c.Z;
        quay(c, x, z, axis === 'x' ? 0 : -HALF, count, { what: i => there(i0 + i), own: false, ends: 'fall', top });
      }
    }
  }
  // What stands up there. The people are the ones who waited for the sea to come back.
  function quayTop(c, crowd) {
    const { b } = c, wait = crowd || c.h(17) < .3;
    return (x, z, yaw, i) => {
      const C = cos(yaw), N = sin(yaw), at = (u, v) => [x + u * C + v * N, z - u * N + v * C], h = hash(i, round(x + z), 951, c.seed); c.add('bollard', ...at(-2.6, h < .5 ? .5 : -.5), h * 6, 1, TOP);
      if (wait) for (let k = 0; k < 3; k++) { const q = h * (k + 3) * 7 % 1; if (q < .62) c.add(q < .12 ? 'dead_sentry' : q < .3 ? 'kneel_a' : q < .46 ? 'kneel_c' : 'kneel_h', ...at(-.8 + k * 1.5, (q - .3) * .8), NORTH + (q - .3) * .5, 1, TOP); }
      else if (h < .22) c.add('barrels_tarred', ...at(1.2, 0), h * 20, .85, TOP); else if (h < .4) c.add('net_heap', ...at(1.4, 0), h * 20, .75, TOP); else if (h < .5) c.lantern('lantern_ship', ...at(2.8, .3), yaw, TOP);
    };
  }
  /* ---------- timber ---------- */
  // A pier of n pieces from (u, v) of a frame along its own u; it comes down at the end.
  function pier(F, u, v, n, yaw = 0, fall = true) {
    const C = cos(yaw), N = sin(yaw); let i = 0;
    for (; i < n; i++) if (!F.put('pier', u + (i * 8 + 4) * C, v - (i * 8 + 4) * N, yaw, 1, 0)) break; if (fall && i) F.put('pier_fallen', u + (i * 8 + 4) * C, v - (i * 8 + 4) * N, yaw); return i;
  }
  const BOATS = ['boat_row', 'boat_upturned', 'boat_broken'];
  // The last wave combed the whole beach one way.
  const comb = (c, x, z) => (noise((c.X + x) / 260, (c.Z + z) / 260, 961, c.seed) - .5) * 2.4;
  function beach(c, n = 1) {
    const { b } = c, loose = [['driftwood', 'fish_shoal', 'boat_row'], ['wrack_planks', 'rope_coil', 'boat_upturned'], ['driftwood', 'fish_bones', 'boat_broken'], ['wrack_planks', 'glass_floats', 'lobster_pots']][floor(c.h(18) * 4)], w = c.h(19) * 50;
    for (let j = 0; j < 3; j++) { const z0 = b.rand(10, 118), y = comb(c, 64, z0); for (let i = 0; i < 9; i++) { const t = (i - 4) * b.rand(8, 13), x = 64 + cos(y) * t, z = z0 - sin(y) * t + sin(t / 17 + w) * 4; if (x > 2 && z > 2 && x < 126 && z < 126 && c.free(x, z, 1.2)) c.add('kelp_dried', x, z, y + b.rand(-.12, .12), b.rand(.9, 1.4)); } }
    for (let i = 0; i < 26 * n; i++) { const x = b.rand(3, 125), z = b.rand(3, 125); if (noise((c.X + x) / 21, (c.Z + z) / 21, 962, c.seed) < .46) continue; const h = b.rnd(); c.fill(loose[h < .5 ? 0 : h < .82 ? 1 : 2], x, z, comb(c, x, z) + b.rand(-.5, .5), b.rand(.85, 1.2)); }
  }
  // A big ship, with the furrow she cut and the sand that came to lie against her. Long ones lie along x, the others along z.
  const LONG = { wreck_cog: 1, wreck_barge: 1, steamer_a: 1, steamer_b: 1 };
  function beached(c, name, x, z, yaw) {
    const { b } = c, a = LONG[name] ? yaw : yaw - HALF, dx = cos(a), dz = -sin(a), big = PARTS.get(name).size[LONG[name] ? 0 : 2] / 2; if (!c.ship(name, x, z, yaw)) return false;
    for (let i = 0; i < 3; i++) b.strip('mud', x - dx * (big + i * 9), z - dz * (big + i * 9), x - dx * (big + 9 + i * 9), z - dz * (big + 9 + i * 9), 4.2 - i, .95 - i * .2, .7); b.paint('sand', x, z + 5, big + 3, .9, .7); b.paint('salt', x, z, big + 2, .2, .7, true); pool(c, x + dx * (big + 2), z + dz * (big + 2) + 2, 8); return true;
  }

  const HARBOUR = {
    // ships as the sea left them: all came down the same way, none lies like another
    graveyard(c) {
      const { b } = c, [first, second] = shipOf(b.bx, b.bz, c.seed), y = comb(c, 64, 64) + (b.chance(.5) ? PI : 0); let one = null;
      for (const [name, r] of [[first, 13], [second, 9]]) { if (!name) continue; for (let i = 0; i < 24; i++) { const p = one ? [b.rand(16, 112), b.rand(16, 112)] : c.spot(r - 2, 34); if (p && (!one || hypot(p[0] - one[0], p[1] - one[1]) > 30) && beached(c, name, ...p, y + b.rand(-.7, .7) + (LONG[name] ? 0 : HALF))) { one = p; break; } } }
      if (one) { c.put('anchor', one[0] + 15, one[1] + 12, b.rand(0, TAU)); for (let i = 0; i < 3; i++) c.put('chain_run', one[0] + 22 + i * 8 * cos(.5), one[1] + 14 + i * 8 * sin(.5), -.5); c.loot(one[0] + 2, one[1] + 11, .4); }
      for (let i = 0; i < 9; i++) { const p = c.spot(3, 56); if (p) c.put(i === 4 ? 'boat_stack' : i === 7 ? 'anchor' : b.pick(BOATS), ...p, y + b.rand(-.8, .8), b.rand(.95, 1.25)); } if (c.h(21) < .5) { const p = c.spot(1, 46); if (p) c.lantern('lantern_ship', ...p, y); } beach(c);
    },
    // a basin of three walls, open to the land, and the ship that was moored in it
    basin(c) {
      const { b } = c, turn = b.pick([0, PI, HALF, -HALF]), F = frame(c, 64, 64, turn), W = 6, D = 5, top = quayTop(c); F.c = c;
      const lay = (u, v, yaw, n, what) => quay(c, F.X(u, v), F.Z(u, v), F.Y(yaw), n, { what, ends: 'mixed', top });
      const g = floor(c.h(22) * 2) + 2; lay(-24, -26, 0, W, i => i === g ? null : i === 1 ? 'back' : i === 4 ? 'stair' : 'wall'); lay(-31, -20, -HALF, D, i => i === 3 && c.h(23) < .6 ? null : i === 1 ? 'stair' : 'wall'); lay(31, -20, -HALF, D, i => i === 2 && c.h(24) < .6 ? null : i === 3 ? 'back' : 'wall');
      F.pool(3, 3, 19); F.pool(-13, 12, 11); const s = shipOf(b.bx, b.bz, c.seed)[0]; if (s) beached(c, s, F.X(1, 2), F.Z(1, 2), F.Y(LONG[s] ? b.rand(-.4, .4) : HALF + b.rand(-.4, .4)));
      F.put('harbour_crane', -23, -17.6, .5); pier(F, 24, 31, 3, -HALF - .06, true); F.put('capstan', 20, -18, 1); F.put('chain_heap', 22, 14, 2); F.put('mooring_post', -24, 24, .4); F.put('mooring_post', -8, 27, 2); F.loot(-19, -13, .4); if (c.h(25) < .5) F.lantern('brazier', 16, -20, 0, 0); beach(c);
    },
    // piers one walks under, out from a quay into nothing
    piers(c) {
      const { b } = c, turn = b.pick([0, PI, HALF, -HALF]), F = frame(c, 64, 64, turn), top = quayTop(c), g = 1 + floor(c.h(22) * 5);
      quay(c, F.X(-40, -40), F.Z(-40, -40), F.Y(0), 10, { what: i => i === g || i === g + 3 ? null : i === 8 ? 'stair' : 'wall', ends: 'mixed', top });
      for (const [k, u] of [-30, -3, 25].entries()) { const n = pier(F, u, -37, 3 + floor(c.h(26 + k) * 5), -HALF); for (let i = 0; i < 4; i++) { const v = -30 + i * 13 + b.rand(-3, 3), s = b.pick([-1, 1]); F.put(i === 2 ? 'boat_stack' : b.pick(BOATS), u + s * b.rand(5, 7), v, HALF + b.rand(-.5, .5)); } F.put('mooring_post', u + 4.5, -34 + n * 8 + 9, k, b.rand(.9, 1.2)); if (n && c.h(30 + k) < .4) F.lantern('lantern_ship', u - 1.2, -37 + (n - .5) * 8, 0, TOP + .15); }
      const s = shipOf(b.bx, b.bz, c.seed)[0]; if (s) { const p = c.spot(9, 50); if (p) beached(c, s, ...p, F.Y(b.rand(-.8, .8))); } F.put('lobster_pots', 6, -31, 1); F.loot(-3, -18, .35); beach(c, .7);
    },
    // where ships were made; one was never launched
    yard(c) {
      const { b } = c, turn = b.pick([0, PI, HALF, -HALF]) + b.rand(-.1, .1), F = frame(c, 64, 64, turn, b.chance(.5)); for (const [i, u] of [-26, -8, 12].entries()) { F.put('slipway', u, -4 + i * 3, b.rand(-.05, .05), 1.15); F.strip('mud', u, 4, u + 1, 30, 3, .7, .7); }
      const s = shipOf(b.bx, b.bz, c.seed)[0]; if (s) { const p = [F.X(6, 34), F.Z(6, 34)]; beached(c, s, ...p, F.Y(LONG[s] ? .2 : HALF + .2)) || (beached(c, s, F.X(-20, 36), F.Z(-20, 36), F.Y(.3))); }
      F.put('harbour_crane', 27, -8, -HALF + .3); F.put('harbour_crane', -40, -10, HALF - .4, .9); for (let i = 0; i < 4; i++) { F.put('capstan', -34 + i * 19, -21, i, 1.1); F.put('wrack_planks', -30 + i * 17, 14 + (i & 1) * 5, .3 * i); } F.put('barrels_tarred', 20, -20, 1); F.put('barrels_tarred', -17, -19, 2); F.put('dead_seated', 2, -17, NORTH); F.put('dead_sentry', -15, 8, 1);
      quay(c, F.X(-36, -34), F.Z(-36, -34), F.Y(0), 9, { what: i => i === 4 ? null : i === 6 ? 'stair' : 'wall', ends: 'mixed', top: quayTop(c) }); F.loot(21.6, -17.6, .4); if (c.h(25) < .6) F.lantern('brazier', 1.6, -14.4, 0, 0); beach(c, .6);
    },
    // chains from all sides to one place, and from there straight up
    chains(c) {
      const { b } = c, [x, z] = c.spot(7, 22) || [64, 64], n = 5, a0 = b.rand(0, TAU); c.put('chain_up', x, z, a0, 1.2); c.add('chain_up', x, z, a0 + HALF, 1.2, 14.4); b.paint('mud', x, z, 7, .95, .6); pool(c, x + 1, z + 1, 6);
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + b.rand(-.25, .25), dx = cos(a), dz = -sin(a), m = 2 + floor(b.rnd() * 4), k0 = b.rand(8, 11); for (let k = 0; k < m; k++) if (k !== 2 || i & 1) c.put('chain_run', x + dx * (k0 + k * 8.1), z + dz * (k0 + k * 8.1), a); const q = k0 + m * 8.1 + .5; if (i < 3) c.put(i ? 'anchor' : 'chain_heap', x + dx * q, z + dz * q, a + PI, i ? 1.5 : 1.1); }
      for (let i = 0; i < 4; i++) { const a = a0 + .6 + i * .5; c.put('kneel_' + 'aceh'[i], x + sin(a) * 4.6, z + cos(a) * 4.6, a + PI); } c.loot(x + 2.4, z + 2.4, .45); beach(c, .6);
    },
    // the buoys lie where their chains let them down
    buoys(c) {
      const { b } = c, y = comb(c, 64, 64); for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const h = hash(b.bx * 9 + i, b.bz * 7 + j, 971, c.seed), x = 10 + i * 13.5 + (h - .5) * 9, z = 10 + j * 18 + (h * 7 % 1 - .5) * 11; if (noise((c.X + x) / 44, (c.Z + z) / 44, 972, c.seed) < .42) continue; if (c.put('buoy_bell', x, z, y + (h - .5) * 1.2, 1 + (h * 13 % 1) * .8)) b.strip('mud', x, z, x - cos(y) * 7, z + sin(y) * 7, 1.1, .8, .8); }
      const p = c.spot(5, 34); if (p) for (let i = 0; i < 3; i++) c.put('net_poles', p[0] + i * 7.4 * cos(.2), p[1] + i * 7.4 * sin(.2), -.2); const q = c.spot(2, 40); if (q) { c.put('lobster_pots', ...q, 1, 1.2); c.put('dead_seated', q[0] + 2.6, q[1] + 1, NORTH); c.loot(q[0], q[1] + 2, .35); } beach(c);
    },
    // sailors have no stones: seven oars for a crew, and a figurehead to look after them
    sailors(c) {
      const { b } = c, [x, z] = c.spot(12, 16) || c.spot(6, 40) || [64, 64], F = frame(c, x, z, b.rand(-.2, .2)); for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) if (b.chance(.8)) { const u = (i - 2.5) * 6 + (j & 1), v = (j - 2.4) * 5.6; F.put('oars', u, v, b.rand(-.06, .06), b.rand(.9, 1.12), -.05, b.rand(-.05, .05), b.rand(-.04, .04)); if (b.chance(.4)) F.grave(u, v + 2.6); }
      F.put('figurehead', 0, -21, PI / 2 - .4, 1.5); F.put('boat_upturned', -8, -21.5, .3); F.put('boat_upturned', 8.4, -21.5, -.4); F.lantern('lantern_ship', 3.4, -18.6, 0, 0); F.loot(1, -18.2, .5); beach(c, .8);
    },
    // nets hung up to dry in the year of the eclipse
    nets(c) {
      const { b } = c, F = frame(c, 64, 64, comb(c, 64, 64) + (b.chance(.5) ? HALF : 0)); for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) if (hash(b.bx + i * 3, b.bz + j * 5, 973, c.seed) > .24) F.put('net_poles', (i - 4) * 9.4 + (j & 1) * 3, (j - 2.5) * 12.5 + sin(i * .8) * 1.6, b.rand(-.08, .08) + (b.chance(.5) ? PI : 0), b.rand(.95, 1.2));
      for (let i = 0; i < 9; i++) { const u = b.rand(-36, 36), v = (floor(b.rnd() * 5) - 2) * 12.5 + 6; F.put(b.pick(['net_heap', 'lobster_pots', 'boat_row', 'barrels_tarred']), u, v, b.rand(0, TAU)); } F.put('dead_sentry', 3, 6, NORTH); F.put('fish_mummy', -12, 6.4, 1, 1.2); F.loot(-9, 6, .35); beach(c, .7);
    },
    // one ship, broken over a hundred metres: her head here, her stern there, all she carried between
    broken(c) {
      const { b } = c, own = shipOf(b.bx, b.bz, c.seed), a = comb(c, 64, 64), F = frame(c, 64, 64, a + (b.chance(.5) ? PI : 0)); for (let i = 0; i < 6; i++) F.strip('mud', -46 + i * 15, sin(i) * 4, -31 + i * 15, sin(i + 1) * 4, 5, .85, .7);
      const at = [[-34, 0], [32, 3]]; own.forEach((s, i) => { const [u, v] = at[i]; for (const o of [0, 9, -9, 18]) if (beached(c, s, F.X(u, v + o), F.Z(u, v + o), F.Y(LONG[s] ? b.rand(-.4, .4) : (i ? HALF : -HALF) + b.rand(-.4, .4)))) break; });
      const cargo = c.h(27) < .5 ? ['amphora', 'amphora_broken', 'crates'] : ['barrels_tarred', 'sea_crate', 'wrack_planks']; for (let i = 0; i < 34; i++) { const u = b.rand(-24, 24), v = b.rand(-1, 1) * b.rand(2, 13); F.put(cargo[i % 3], u, v, b.rand(0, TAU), b.rand(.9, 1.2), 0, 0, 0); }
      F.put('anchor', 0, -9, 1, 1.4); F.put('figurehead', 6, 8, 2); F.put('city_chest_open', -4, 6, .4); F.loot(-4, 7.4, .6); beach(c, .6);
    },
    // sand, kelp, three boats
    sands(c) {
      const { b } = c, y = comb(c, 64, 64); for (let i = 0; i < 14; i++) c.put('mooring_post', 64 + (i - 7) * 7.6 * cos(y + 1.2), 64 - (i - 7) * 7.6 * sin(y + 1.2), i, .75 + .045 * i, -.1 * (i % 3)); for (let i = 0; i < 6; i++) { const p = c.spot(2, 50); if (p) c.put(BOATS[i % 3], ...p, y + b.rand(-.6, .6)); }
      const p = c.spot(2, 30); if (p) { c.put(b.pick(['dead_crawl', 'dead_embrace', 'fish_mummy']), ...p, b.rand(-.3, .3)); c.loot(p[0] + 1.8, p[1] + 1.8, .3); } for (let i = 0; i < 6; i++) pool(c, b.rand(12, 116), b.rand(12, 116), b.rand(6, 15)); beach(c, 1.7);
    },
    steamer(c) {
      const { b } = c, name = steamer(b.bx, b.bz, c.seed), y = b.rand(-.35, .35) + (b.chance(.5) ? PI : 0); for (let i = 0; i < 12; i++) if (beached(c, name, 64 + b.rand(-8, 8), 58 + b.rand(-8, 12), y)) break;
      for (const [u, v, n, yaw] of [[-30, 26, 'chain_heap', 1], [26, 24, 'anchor', 2], [34, -20, 'cable_drum', .4], [38, -14, 'iron_drum', 0], [40, -16, 'iron_drum_lying', 1], [-26, 32, 'sea_crate', 0], [10, 30, 'survivor_camp', 0], [-40, -24, 'car_sunk', 2]]) c.put(n, 64 + u, 58 + v, yaw); for (let i = 0; i < 4; i++) c.put('pipe_length', 30 + i * 4.1, 22, 0); for (let i = 0; i < 6; i++) c.put('posts_blank', 18 + i * 4.75, 104, 0); c.loot(74.1, 88.1, 1); c.lantern('lantern_ship', 71, 86, 0, 0); beach(c, .8);
    }
  };
  const harbourPlan = dealer(905, (bx, bz, seed) => {
    if (steamer(bx, bz, seed)) return { steamer: 1 }; const { roads, mark } = lie(bx, bz), big = roads ? .45 : 1, near = mark < 80 ? .3 : 1;
    return { graveyard: 2.4 * near, basin: 1.3 * big * near, piers: 1.4 * big * near, yard: 1 * big * near, chains: .8 * near, buoys: 1, sailors: .7, nets: .9, broken: 1.2 * big * near, sands: 1.2 };
  });
  // Round the Pharos: the island it stood on had a quay of eight sides. The doors of the tower look out north and south, and
  // there the ring is open; so it is in the east and in the west, where the sea broke in.
  function pharos(c) {
    const L = LANDMARKS.find(l => l.id === 'pharos'); if (!L || hypot(L.x - c.X - 64, L.z - c.Z - 64) > 140) return; const R = 37, top = (x, z, yaw, i) => { c.add('bollard', x, z, 0, 1, TOP); if (i % 2) c.add(i % 4 === 1 ? 'kneel_a' : 'dead_sentry', x + 2 * cos(yaw), z - 2 * sin(yaw), NORTH, 1, TOP); };
    for (let k = 0; k < 8; k++) { const a = k * PI / 4; if (k % 4 === 0) continue; const dx = sin(a), dz = cos(a), n = 3, yaw = a; for (let i = 0; i < n; i++) if (k % 2 || i !== 1) {
      const t = (i - (n - 1) / 2) * 8, x = L.x + dx * R + cos(yaw) * t - c.X, z = L.z + dz * R - sin(yaw) * t - c.Z; c.keep(QUAYFOOT, x, z, yaw); if (x < 0 || z < 0 || x >= BLOCK || z >= BLOCK || c.b.roadGap(x, z) < 5) continue;
      const edge = k % 2 ? 0 : i === 0 ? 1 : 0, end = !(k % 2); c.b.add(end ? 'quay_end' : i === 1 ? 'quay_stair' : 'quay_wall', x, z, end ? (edge ? yaw + PI : yaw) + PI : yaw, 1); if (!end) top(x, z, yaw, i + k); } }
  }
  P.land('harbour', {
    name: 'The Dry Harbour', ground: { sand: 1, mud: .5, salt: .3, wet: .2 },
    make(b) { const c = open(b, 'harbour'); pharos(c); longQuays(c, quayTop(c)); HARBOUR[harbourPlan(b.bx, b.bz, b.seed)](c); fringe(c); c.graves(7); bareRoads(c, ['salt', 'mud', 'wet']); }
  });
  // Which plan a block of these lands got (for the workshop: to go and look at it).
  P.seaPlan = (bx, bz, seed) => ({ salt: saltPlan, reef: reefPlan, harbour: harbourPlan })[landOf(bx, bz)]?.(bx, bz, seed);
  return P;
});
