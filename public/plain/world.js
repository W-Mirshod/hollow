// The Hollow: the plain of The Eclipse. Ten kilometres of flat burial country, made block by block from numbers alone:
// the same seed gives every survivor the same stones, and nothing is stored. Pure rules, no three.js: it runs in node
// (tests/plain.test.js) and in the game. Design and contracts: docs/ECLIPSE_PLAIN.md.
//
//   HollowPlain.world(seed) -> { seed, block(bx, bz), at(x, z), resolve(p, r), blocks(x, y, z), grave(x, z, ...), ... }
//   HollowPlain.part(name, def)      a thing that can stand on the plain (parts.js)
//   HollowPlain.land(name, def)      a kind of country: its ground, and make(b) which furnishes one block (lands-*.js)
//   HollowPlain.landmark(def)        a unique place (landmarks.js)
//   HollowPlain.fixed(fn)            things that belong to no block: the Crown, the pylon line (crown.js, lands-*.js)
//
// Coordinates: metres, x east, z south, the altar at (0, 0), so the places a run always visits lie near the origin,
// where a GPU's 32-bit floats are finest. North is -z.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowPlain = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BLOCK = 128, SPAN = 80;                      // metres a block, blocks a side
  const SIZE = BLOCK * SPAN;                         // 10,240 m
  const MIN = Object.freeze({ x: -SIZE / 2, z: -2048 }), MAX = Object.freeze({ x: SIZE / 2, z: SIZE - 2048 });
  const BX0 = MIN.x / BLOCK, BZ0 = MIN.z / BLOCK;    // the first block's index each way (blocks are floor(x / BLOCK))
  const CENTRE = Object.freeze({ x: 0, z: 0 });      // the altar
  const START = Object.freeze({ x: 0, z: 128, yaw: 0 });
  // The Crown's inner foot is a rounded square round this middle; the gate stands in its north side, on the avenue.
  const CROWN = Object.freeze({ x: 0, z: 3072, half: 5040, corner: 1500 });
  const GATE = Object.freeze({ x: 0, z: CROWN.z - CROWN.half });
  const WALL = 2;                                    // metres short of the Crown's foot where a survivor is stopped

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
  const lerp = (a, b, k) => a + (b - a) * k;

  // The game's hash (eclipse.js): 0..1 from two integers, a salt and a seed.
  function hash(a, b, salt, seed) {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(salt | 0, 1274126177) ^ Math.imul(seed | 0, 1103515245);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // A stream of numbers 0..1 (mulberry32).
  function stream(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // Smooth value noise, 0..1; fbm adds two finer layers.
  function noise(x, z, salt, seed = 7) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz, salt, seed), b = hash(ix + 1, iz, salt, seed), c = hash(ix, iz + 1, salt, seed), d = hash(ix + 1, iz + 1, salt, seed);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  }
  const fbm = (x, z, salt, seed) => noise(x, z, salt, seed) * .55 + noise(x * 2.1, z * 2.1, salt + 1, seed) * .3 + noise(x * 4.3, z * 4.3, salt + 2, seed) * .15;

  /* ---------------------------------------------------------------- the edge of the world */
  // Metres inside the Crown's foot (negative beyond it).
  function crownDepth(x, z) {
    const c = CROWN.corner, qx = Math.abs(x - CROWN.x) - CROWN.half + c, qz = Math.abs(z - CROWN.z) - CROWN.half + c;
    return -(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - c);
  }
  // Which way is in, at the Crown (unit vector).
  function crownNormal(x, z) {
    const e = .5, gx = crownDepth(x + e, z) - crownDepth(x - e, z), gz = crownDepth(x, z + e) - crownDepth(x, z - e), l = Math.hypot(gx, gz) || 1;
    return { x: gx / l, z: gz / l };
  }
  // The Crown's foot walked from the gate, eastward: metres along -> { x, z, inX, inZ (the way in) }.
  const CROWN_SIDE = 2 * (CROWN.half - CROWN.corner), CROWN_ARC = Math.PI / 2 * CROWN.corner;
  const CROWN_LENGTH = 4 * (CROWN_SIDE + CROWN_ARC);
  function crownAt(s) {
    s = ((s % CROWN_LENGTH) + CROWN_LENGTH) % CROWN_LENGTH;
    const h = CROWN.half, c = CROWN.corner, half = CROWN_SIDE / 2;
    // Local walk: along the north side eastward from its middle, round the corner, and so on, four times over.
    let side = Math.floor((s + half) / (CROWN_SIDE + CROWN_ARC)), t = (s + half) - side * (CROWN_SIDE + CROWN_ARC); side &= 3;
    let x, z, nx, nz;
    if (t < CROWN_SIDE) { x = -half + t; z = -h; nx = 0; nz = 1; }
    else { const a = (t - CROWN_SIDE) / c; x = half + Math.sin(a) * c; z = -h + c - Math.cos(a) * c; nx = -Math.sin(a); nz = Math.cos(a); }
    for (let i = 0; i < side; i++) { [x, z] = [-z, x]; [nx, nz] = [-nz, nx]; }
    return { x: x + CROWN.x, z: z + CROWN.z, inX: nx, inZ: nz };
  }

  /* ---------------------------------------------------------------- roads */
  // The avenue runs the length of the world from the gate, straight by the altar and swinging gently elsewhere. Country
  // tracks cross it every kilometre or so. Each is a curve c(t): x at z for the ones that run north-south, z at x for the others.
  const ROADS = [];
  function road(id, axis, at, half, kind, sway, from, to) {
    const p1 = hash(at | 0, axis === 'z' ? 1 : 2, 901, 5) * 6.28, p2 = hash(at | 0, axis === 'z' ? 1 : 2, 902, 5) * 6.28;
    const raw = t => at + sway * (Math.sin(t / 310 + p1) * .64 + Math.sin(t / 139 + p2) * .36);
    // (the avenue is straight through the camp and past the altar, and again before the gate)
    const c = id === 'avenue' ? t => raw(t) * ease((Math.abs(t - 40) - 190) / 260) * ease((t - GATE.z - 40) / 220) : raw;
    ROADS.push(Object.freeze({ id, axis, at, half, kind, from, to, c }));
  }
  road('avenue', 'z', 0, 6, 'asphalt', 62, GATE.z - 40, MAX.z);
  for (const x of [-4100, -3050, -2050, -1000, 1050, 2100, 3000, 4080]) road('ns' + x, 'z', x, 3.2, 'track', 58, MIN.z, MAX.z);
  for (const z of [-1420, -660, 620, 1560, 2600, 3600, 4580, 5620, 6640, 7560]) road('ew' + z, 'x', z, z === 620 || z === 3600 ? 4.4 : 3.2, z === 620 || z === 3600 ? 'asphalt' : 'track', 52, MIN.x, MAX.x);
  Object.freeze(ROADS);
  // Metres from (x, z) to a road's edge (negative on it).
  function toRoad(r, x, z) {
    const t = r.axis === 'z' ? z : x, u = r.axis === 'z' ? x : z;
    if (t < r.from || t > r.to) return 1e9;
    const c = r.c(t), k = (r.c(t + 2) - r.c(t - 2)) / 4;
    return Math.abs(u - c) / Math.sqrt(1 + k * k) - r.half;
  }
  // The nearest road: { d: metres to its edge, road }.
  function roadAt(x, z, list = ROADS) {
    let d = 1e9, best = null;
    for (const r of list) {
      if (Math.abs((r.axis === 'z' ? x : z) - r.at) > 700) continue;
      const v = toRoad(r, x, z); if (v < d) { d = v; best = r; }
    }
    return { d, road: best };
  }

  /* ---------------------------------------------------------------- registries */
  const PARTS = new Map(), LANDS = new Map(), LANDMARKS = [], FIXED = [];
  // A thing that can stand on the plain. def:
  //   size [w, h, d]   metres, for its stand-in and its silhouette
  //   far              metres at which it has gone into the fog (high quality)
  //   solid            nothing | { r, h } | { hx, hz, h } | a list of those with x, z, yaw and y0 (the underside) of their own
  //   shadow           casts one near the survivor (default: yes when taller than .5 m)
  //   macro            seen from afar through thinner fog, belongs to no block's range (towers, the Crown)
  //   keep             metres kept clear round it when placed with put() (default from solid)
  function part(name, def) {
    const list = !def.solid ? [] : Array.isArray(def.solid) ? def.solid : [def.solid];
    const solids = list.map(s => Object.freeze({ x: 0, z: 0, yaw: 0, y0: 0, ...s }));
    let reach = 0;
    for (const s of solids) reach = Math.max(reach, Math.hypot(s.x, s.z) + (s.r || Math.hypot(s.hx, s.hz)));
    const p = Object.freeze({ shadow: def.size[1] > .5, ...def, name, id: PARTS.size, solids: Object.freeze(solids), reach, keep: def.keep ?? Math.max(reach, .3) });
    PARTS.set(name, p);
    return p;
  }
  // A kind of country. def: { name (shown on entering), ground: { dry, wet, grass, tall, soil, burnt } each 0..1, make(b) }.
  function land(id, def) { LANDS.set(id, Object.freeze({ id, ...def, ground: Object.freeze({ dry: .5, wet: .1, grass: .9, tall: .3, soil: 0, burnt: 0, ...def.ground }) })); }
  // A unique place. def: { id, name, x, z, r (metres it keeps for itself), clear (metres swept of grass and scatter,
  // default r), build(b) }: build gets the same tools as a block's make(), with (0, 0) at the landmark's middle.
  function landmark(def) { LANDMARKS.push(Object.freeze({ clear: def.r, ...def })); }
  // Things fixed to the world rather than to a block: fn({ add(part, x, z, yaw, scale, y, tiltX, tiltZ), seed, api }), world coordinates.
  function fixed(fn) { FIXED.push(fn); }

  /* ---------------------------------------------------------------- the country: which land lies where */
  // Middles of the lands, by hand, so the road north and every landmark have their setting; the borders wander.
  // [x, z, land, reach]: a larger reach pushes the border further out.
  const REGIONS = [
    [0, 0, 'necropolis', 420], [0, -560, 'orchard', 150], [30, -900, 'village', 170], [-20, -1260, 'deadwood', 230], [0, -1720, 'warfield', 330],
    [-900, -300, 'necropolis', 300], [950, -250, 'deadwood', 320], [-1000, -1400, 'ash', 380], [1100, -1450, 'stones', 380],
    [0, 760, 'wheat', 380], [-1050, 780, 'mire', 420], [1050, 820, 'pits', 300], [100, 1750, 'deadwood', 420], [-700, 2300, 'village', 260],
    [-2300, -1200, 'stones', 480], [-2200, 200, 'deadwood', 520], [-2300, 1500, 'wheat', 520], [2300, -1200, 'ash', 480], [2200, 150, 'mire', 460], [2400, 1500, 'bonefield', 480],
    [-3700, -800, 'mire', 520], [-3800, 900, 'necropolis', 480], [-3700, 2400, 'ash', 520], [3700, -700, 'necropolis', 480], [3900, 900, 'wheat', 520], [3700, 2400, 'deadwood', 500],
    [1000, 2700, 'warfield', 420], [-250, 3300, 'mire', 420], [-1800, 3200, 'bonefield', 460], [2200, 3400, 'orchard', 380], [-3100, 3900, 'deadwood', 520], [3700, 4000, 'stones', 480],
    [600, 4400, 'wheat', 460], [-900, 4500, 'necropolis', 440], [2300, 4900, 'village', 340], [-2200, 5200, 'pits', 400], [-4000, 5400, 'wheat', 480], [4000, 5500, 'mire', 480],
    [100, 5700, 'ash', 480], [1300, 6300, 'necropolis', 420], [-1200, 6400, 'deadwood', 460], [2900, 6700, 'warfield', 460], [-2900, 6900, 'stones', 480], [300, 7400, 'bonefield', 460],
    [-1300, 7700, 'orchard', 340], [1700, 7700, 'mire', 400]
  ];
  // The lands round a point, their borders bent by slow noise. Returns the nearest, and with `mix` every land's share.
  function landAt(x, z, mix) {
    const wx = x + (noise(x / 210, z / 210, 501) - .5) * 260 + (noise(x / 67, z / 67, 503) - .5) * 60;
    const wz = z + (noise(x / 210, z / 210, 505) - .5) * 260 + (noise(x / 67, z / 67, 507) - .5) * 60;
    let best = 1e9, id = 'necropolis';
    for (const r of REGIONS) {
      const dx = wx - r[0], dz = wz - r[1]; if (dx > best + 900 || dz > best + 900 || dx < -best - 900 || dz < -best - 900) continue;
      const d = Math.hypot(dx, dz) - r[3]; if (d < best) { best = d; id = r[2]; }
    }
    if (mix) {
      for (const k in mix) mix[k] = 0;
      let sum = 0;
      for (const r of REGIONS) {
        const d = Math.hypot(wx - r[0], wz - r[1]) - r[3] - best; if (d > 48) continue;
        const w = (1 - d / 48) ** 2; mix[r[2]] = (mix[r[2]] || 0) + w; sum += w;
      }
      for (const k in mix) mix[k] /= sum;
    }
    return id;
  }

  /* ---------------------------------------------------------------- one world */
  const M = BLOCK;                                  // mask texels a side (one a metre)
  const PAD = 16, CELL = 8, BINS = (BLOCK + PAD * 2) / CELL;
  const CHANNELS = Object.freeze({ soil: 0, burnt: 1, asphalt: 2, track: 3, dry: 4, wet: 5, grass: 6, tall: 7 });

  function world(worldSeed) {
    const seed = worldSeed | 0 || 1;
    const cache = new Map(), KEEP = 420;
    const key = (bx, bz) => (bx + 512) * 1024 + (bz + 512);

    // The fixed things (landmarks, the Crown, pylons), worked out once and dealt to the blocks they stand in or touch.
    let fixedItems = null, fixedBy = null, fixedPaint = null, fixedSpots = null;
    function settle() {
      if (fixedItems) return;
      fixedItems = []; fixedBy = new Map(); fixedPaint = new Map(); fixedSpots = new Map();
      const near = (map, x, z, r, v) => {
        for (let bx = Math.floor((x - r) / BLOCK); bx <= Math.floor((x + r) / BLOCK); bx++) for (let bz = Math.floor((z - r) / BLOCK); bz <= Math.floor((z + r) / BLOCK); bz++) {
          const k = key(bx, bz); let l = map.get(k); if (!l) map.set(k, l = []); l.push(v);
        }
      };
      const add = (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => {
        const p = PARTS.get(name); if (!p) throw new Error('The plain has no part named ' + name);
        const it = { part: p, x, z, yaw, s, y, tx, tz, seed: hash(Math.round(x * 10), Math.round(z * 10), 41, 3) };
        fixedItems.push(it); near(fixedBy, x, z, p.reach * s + PAD, it);
      };
      for (const fn of FIXED) fn({ add, seed, api });
      for (const L of LANDMARKS) {
        const rnd = stream(Math.imul(hash(L.x | 0, L.z | 0, 77, 9) * 4294967296 | 0, 1) ^ seed);
        const spot = v => { const k = key(Math.floor(v.x / BLOCK), Math.floor(v.z / BLOCK)); let l = fixedSpots.get(k); if (!l) fixedSpots.set(k, l = []); l.push(v); };
        const paint = (r, op) => near(fixedPaint, L.x, L.z, r, op);
        L.build(Object.freeze({
          rnd, seed, landmark: L, x0: L.x, z0: L.z, api,
          rand: (a, b) => a + rnd() * (b - a), pick: list => list[Math.floor(rnd() * list.length)], chance: p => rnd() < p,
          add: (name, x, z, yaw, s, y, tx, tz) => add(name, L.x + x, L.z + z, yaw, s, y, tx, tz),
          paint: (ch, x, z, r, v = 1, soft = .5) => paint(Math.hypot(x, z) + r, { t: 0, ch: CHANNELS[ch], x: L.x + x, z: L.z + z, r, v, soft }),
          strip: (ch, x0, z0, x1, z1, half, v = 1, soft = .5) => paint(Math.max(Math.hypot(x0, z0), Math.hypot(x1, z1)) + half, { t: 1, ch: CHANNELS[ch], x: L.x + x0, z: L.z + z0, x1: L.x + x1, z1: L.z + z1, r: half, v, soft }),
          grave: (x, z) => spot({ t: 'grave', x: L.x + x, z: L.z + z }), pyre: (x, z) => spot({ t: 'pyre', x: L.x + x, z: L.z + z }),
          lamp: (x, y, z, color = 0, size = 1) => spot({ t: 'lamp', x: L.x + x, y, z: L.z + z, color, size }),
          loot: (kind, x, z) => spot({ t: 'loot', kind, x: L.x + x, z: L.z + z })
        }));
      }
    }

    const nearMarks = (x, z, margin) => LANDMARKS.filter(l => Math.hypot(l.x - x, l.z - z) < l.r + margin);

    // One block: everything that stands on it. Made in a fraction of a millisecond; its ground is painted on demand (masks).
    function build(bx, bz) {
      settle();
      const x0 = bx * BLOCK, z0 = bz * BLOCK, mx = x0 + BLOCK / 2, mz = z0 + BLOCK / 2;
      const inside = bx >= BX0 && bx < BX0 + SPAN && bz >= BZ0 && bz < BZ0 + SPAN;
      const id = landAt(mx, mz), items = new Map(), bins = new Array(BINS * BINS), paints = [], graves = [], pyres = [], lamps = [], loot = [];
      const roads = ROADS.filter(r => Math.abs(r.c((r.axis === 'z' ? mz : mx)) - (r.axis === 'z' ? mx : mz)) < BLOCK + 60);
      const marks = nearMarks(mx, mz, BLOCK * .75), crown = crownDepth(mx, mz) < BLOCK + 40;
      const rnd = stream((hash(bx, bz, 1, seed) * 4294967296) >>> 0);
      const taken = [];                             // discs spoken for: [x, z, r]

      const solid = (p, x, z, yaw, s, y) => {
        for (const q of p.solids) {
          const c = Math.cos(yaw), n = Math.sin(yaw), cx = x + (q.x * c + q.z * n) * s, cz = z + (q.z * c - q.x * n) * s;
          const o = q.r ? { x: cx, z: cz, r: q.r * s, y0: q.y0 * s + y, y1: q.h * s + y }
            : { x: cx, z: cz, r: 0, hx: q.hx * s, hz: q.hz * s, c: Math.cos(yaw + q.yaw), n: Math.sin(yaw + q.yaw), y0: q.y0 * s + y, y1: q.h * s + y };
          const e = (o.r || Math.hypot(o.hx, o.hz)) + 1.6;
          const i0 = Math.max(0, Math.floor((cx - e + PAD) / CELL)), i1 = Math.min(BINS - 1, Math.floor((cx + e + PAD) / CELL));
          const j0 = Math.max(0, Math.floor((cz - e + PAD) / CELL)), j1 = Math.min(BINS - 1, Math.floor((cz + e + PAD) / CELL));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (bins[j * BINS + i] || (bins[j * BINS + i] = [])).push(o);
        }
      };
      let count = 0;
      const add = (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => {
        const p = PARTS.get(name); if (!p) throw new Error('The plain has no part named ' + name);
        let l = items.get(p); if (!l) items.set(p, l = []);
        l.push(x, y, z, s, yaw, tx, tz, hash(Math.round((x0 + x) * 10), Math.round((z0 + z) * 10), 41, 3)); count++;
        if (p.solids.length) solid(p, x, z, yaw, s, y);
      };
      const roadGap = (x, z) => { let d = 1e9; for (const r of roads) d = Math.min(d, toRoad(r, x0 + x, z0 + z)); return d; };
      // Is a disc free: off the roads (by `verge` metres), the landmarks, the Crown and whatever was put before?
      const free = (x, z, r, verge = 1.2) => {
        if (roadGap(x, z) < r + verge) return false;
        for (const m of marks) if (Math.hypot(m.x - x0 - x, m.z - z0 - z) < m.r + r) return false;
        if (crown && crownDepth(x0 + x, z0 + z) < r + 14) return false;
        for (let i = taken.length - 1; i >= 0; i--) { const t = taken[i]; if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + r) ** 2) return false; }
        return true;
      };
      const tools = Object.freeze({
        rnd, seed, bx, bz, x0, z0, id, api, BLOCK, roads,
        rand: (a, b) => a + rnd() * (b - a), pick: list => list[Math.floor(rnd() * list.length)], chance: p => rnd() < p,
        // add: places it whatever is there. put: only where it is free (then keeps the ground for it); returns whether it did.
        add, free, roadGap,
        put: (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => {
          const p = PARTS.get(name); if (!p) throw new Error('The plain has no part named ' + name);
          const r = p.keep * s; if (!free(x, z, r)) return false;
          taken.push([x, z, r]); add(name, x, z, yaw, s, y, tx, tz); return true;
        },
        reserve: (x, z, r) => { taken.push([x, z, r]); },
        paint: (ch, x, z, r, v = 1, soft = .5) => { paints.push({ t: 0, ch: CHANNELS[ch], x: x0 + x, z: z0 + z, r, v, soft }); },
        strip: (ch, xa, za, xb, zb, half, v = 1, soft = .5) => { paints.push({ t: 1, ch: CHANNELS[ch], x: x0 + xa, z: z0 + za, x1: x0 + xb, z1: z0 + zb, r: half, v, soft }); },
        grave: (x, z) => { graves.push(x0 + x, z0 + z); }, pyre: (x, z) => { pyres.push(x0 + x, z0 + z); },
        lamp: (x, y, z, color = 0, size = 1) => { lamps.push({ x: x0 + x, y, z: z0 + z, color, size }); },
        loot: (kind, x, z) => { loot.push({ kind, x: x0 + x, z: z0 + z }); }
      });
      const L = LANDS.get(id);
      // (a block wholly inside a landmark's own ground is left to it)
      if (inside && L && crownDepth(mx, mz) > -40 && !marks.some(m => Math.hypot(m.x - mx, m.z - mz) + BLOCK * .72 < m.r)) L.make(tools);
      const k = key(bx, bz);
      for (const it of fixedBy.get(k) || []) {
        const lx = it.x - x0, lz = it.z - z0;
        if (it.part.solids.length) solid(it.part, lx, lz, it.yaw, it.s, it.y);
        if (it.part.macro || lx < 0 || lx >= BLOCK || lz < 0 || lz >= BLOCK) continue;   // drawn by the block it stands in
        let l = items.get(it.part); if (!l) items.set(it.part, l = []);
        l.push(lx, it.y, lz, it.s, it.yaw, it.tx, it.tz, it.seed); count++;
      }
      for (const v of fixedSpots.get(k) || []) { if (v.t === 'grave') graves.push(v.x, v.z); else if (v.t === 'pyre') pyres.push(v.x, v.z); else if (v.t === 'lamp') lamps.push(v); else loot.push({ kind: v.kind, x: v.x, z: v.z, landmark: true }); }
      const packed = []; for (const [p, l] of items) packed.push({ part: p, n: l.length / 8, data: Float32Array.from(l) });
      return { bx, bz, x0, z0, id, inside, count, items: packed, bins, graves, pyres, lamps, loot, roads, marks, paints, masks: null };
    }

    function block(bx, bz) {
      const k = key(bx, bz); let b = cache.get(k);
      if (b) { if (b.touched !== cache.size) { cache.delete(k); cache.set(k, b); } return b; }
      b = build(bx, bz); cache.set(k, b);
      if (cache.size > KEEP) cache.delete(cache.keys().next().value);
      return b;
    }

    // The block's ground, one texel a metre: a { soil, burnt, asphalt, track }, b { dry, wet, grass, tall }, 0..255.
    const mix = {}, GN = 9, grid = new Float32Array(GN * GN * 6);
    function masks(b) {
      if (b.masks) return b.masks;
      settle();
      const A = new Uint8Array(M * M * 4), B = new Uint8Array(M * M * 4), F = new Float32Array(M * 6);
      // The land's own ground, blended with its neighbours' across the borders: worked out every 16 m, spread between.
      for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
        const x = b.x0 + i * 16, z = b.z0 + j * 16, o = (j * GN + i) * 6;
        landAt(x, z, mix);
        let dry = 0, wet = 0, grass = 0, tall = 0, soil = 0, burnt = 0;
        for (const id in mix) { const w = mix[id]; if (!w) continue; const g = (LANDS.get(id) || { ground: DEFAULT }).ground; dry += g.dry * w; wet += g.wet * w; grass += g.grass * w; tall += g.tall * w; soil += g.soil * w; burnt += g.burnt * w; }
        const n1 = fbm(x / 70, z / 70, 71) - .5, n2 = fbm(x / 26, z / 26, 73) - .5;
        grid[o] = clamp01(dry + n1 * .9); grid[o + 1] = clamp01(wet + n2 * (.35 + wet)); grid[o + 2] = grass; grid[o + 3] = clamp01(tall + n1 * .25); grid[o + 4] = clamp01(soil + n2 * soil); grid[o + 5] = clamp01(burnt + n1 * burnt);
      }
      for (let j = 0; j < M; j++) {
        const gz = (j + .5) / 16, jz = Math.floor(gz), fz = gz - jz;
        for (let i = 0; i < M; i++) {
          const gx = (i + .5) / 16, ix = Math.floor(gx), fx = gx - ix, p = (jz * GN + ix) * 6, o = (j * M + i) * 4;
          const w0 = (1 - fx) * (1 - fz), w1 = fx * (1 - fz), w2 = (1 - fx) * fz, w3 = fx * fz, q = p + GN * 6;
          const v = c => (grid[p + c] * w0 + grid[p + 6 + c] * w1 + grid[q + c] * w2 + grid[q + 6 + c] * w3) * 255 | 0;
          B[o] = v(0); B[o + 1] = v(1); B[o + 2] = v(2); B[o + 3] = v(3); A[o] = v(4); A[o + 1] = v(5);
        }
      }
      // Roads: the surface, its broken verges, and no grass on it.
      for (const r of b.roads) {
        const ch = r.kind === 'asphalt' ? 2 : 3, alongZ = r.axis === 'z';
        for (let t = 0; t < M; t++) {
          const w = (alongZ ? b.z0 : b.x0) + t + .5; if (w < r.from || w > r.to) continue;
          const c = r.c(w), k = (r.c(w + 2) - r.c(w - 2)) / 4, sq = 1 / Math.sqrt(1 + k * k), base = alongZ ? b.x0 : b.z0;
          const i0 = Math.max(0, Math.floor(c - base - r.half * 1.3 - 5)), i1 = Math.min(M - 1, Math.ceil(c - base + r.half * 1.3 + 5));
          for (let i = i0; i <= i1; i++) {
            const e = Math.abs(base + i + .5 - c) * sq - r.half, o = (alongZ ? t * M + i : i * M + t) * 4;
            const on = clamp01(.5 - e * .55), verge = clamp01(1 - Math.abs(e - .8) / 2.4);
            A[o + ch] = Math.max(A[o + ch], on * 255); A[o] = Math.max(A[o], verge * 170);
            B[o + 2] = B[o + 2] * (r.kind === 'asphalt' ? 1 - clamp01(1 - (e - .2) / 1.6) : 1 - .9 * clamp01(1 - (e + .6) / 1.4));
            // the strip of weeds between a track's ruts
            if (ch === 3) B[o + 2] = Math.max(B[o + 2], clamp01(1 - Math.abs(e + r.half) / .8) * 120);
          }
        }
      }
      for (const op of b.paints) stamp(A, B, b, op);
      for (const m of b.marks) if (m.clear > 0) stamp(A, B, b, { t: 0, ch: 6, x: m.x, z: m.z, r: m.clear, v: m.grass ?? .12, soft: .25, set: true });
      for (const op of fixedPaint.get(key(b.bx, b.bz)) || []) stamp(A, B, b, op);
      return b.masks = { a: A, b: B };
    }
    // A soft disc (t 0) or a strip (t 1). soil, burnt, asphalt, track and wet rise to v; dry, grass and tall go to v.
    function stamp(A, B, b, op) {
      const D = op.ch < 4 ? A : B, c = op.ch & 3, set = op.set || op.ch === 4 || op.ch === 6 || op.ch === 7, x1 = op.t ? op.x1 : op.x, z1 = op.t ? op.z1 : op.z;
      const i0 = Math.max(0, Math.floor(Math.min(op.x, x1) - op.r - b.x0)), i1 = Math.min(M - 1, Math.ceil(Math.max(op.x, x1) + op.r - b.x0));
      const j0 = Math.max(0, Math.floor(Math.min(op.z, z1) - op.r - b.z0)), j1 = Math.min(M - 1, Math.ceil(Math.max(op.z, z1) + op.r - b.z0));
      const vx = x1 - op.x, vz = z1 - op.z, vv = vx * vx + vz * vz || 1, edge = Math.max(.05, op.soft), V = op.v * 255;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = b.x0 + i + .5 - op.x, pz = b.z0 + j + .5 - op.z, t = op.t ? clamp01((px * vx + pz * vz) / vv) : 0;
        const k = clamp01((1 - Math.hypot(px - vx * t, pz - vz * t) / op.r) / edge); if (k <= 0) continue;
        const o = (j * M + i) * 4 + c;
        if (set) D[o] = D[o] + (V - D[o]) * k; else if (V * k > D[o]) D[o] = V * k;
      }
    }
    const DEFAULT = { dry: .5, wet: .1, grass: .9, tall: .3, soil: 0, burnt: 0 };

    /* ---------- solid ground ---------- */
    // Every block whose reach (its own square and PAD metres round it) takes in the point.
    function around(x, z, fn) {
      const bx0 = Math.floor((x - PAD) / BLOCK), bx1 = Math.floor((x + PAD) / BLOCK), bz0 = Math.floor((z - PAD) / BLOCK), bz1 = Math.floor((z + PAD) / BLOCK);
      for (let bx = bx0; bx <= bx1; bx++) for (let bz = bz0; bz <= bz1; bz++) {
        const b = block(bx, bz), i = Math.floor((x - b.x0 + PAD) / CELL), j = Math.floor((z - b.z0 + PAD) / CELL);
        if (i < 0 || j < 0 || i >= BINS || j >= BINS) continue;
        const l = b.bins[j * BINS + i]; if (l && fn(l, x - b.x0, z - b.z0, b)) return true;
      }
      return false;
    }
    // Pushes a circle of radius r out of whatever it overlaps, and back inside the Crown. Returns p.
    const _q = { x: 0, z: 0, r: 0 };
    function pushOut(l, lx, lz) {
      let x = lx, z = lz; const r = _q.r;
      for (const o of l) {
        if (o.y0 > 1.7) continue;
        const dx = x - o.x, dz = z - o.z;
        if (o.r) { const d = Math.hypot(dx, dz), m = o.r + r; if (d < m) { if (d > 1e-6) { x = o.x + dx / d * m; z = o.z + dz / d * m; } else x += m; } continue; }
        const u = dx * o.c - dz * o.n, v = dx * o.n + dz * o.c, cu = clamp(u, -o.hx, o.hx), cv = clamp(v, -o.hz, o.hz);
        let nu = u, nv = v; const eu = u - cu, ev = v - cv, d = Math.hypot(eu, ev);
        if (d >= r) continue;
        if (d > 1e-6) { nu = cu + eu / d * r; nv = cv + ev / d * r; }
        else if (o.hx - Math.abs(u) < o.hz - Math.abs(v)) nu = (u < 0 ? -1 : 1) * (o.hx + r); else nv = (v < 0 ? -1 : 1) * (o.hz + r);
        x = o.x + nu * o.c + nv * o.n; z = o.z - nu * o.n + nv * o.c;
      }
      _q.x += x - lx; _q.z += z - lz; return false;
    }
    function resolve(p, r) {
      _q.r = r;
      for (let pass = 0; pass < 2; pass++) {
        const x = _q.x = p.x, z = _q.z = p.z;
        around(x, z, pushOut);
        p.x = _q.x; p.z = _q.z;
        if (p.x === x && p.z === z) break;
      }
      const d = crownDepth(p.x, p.z) - WALL - r;
      if (d < 0) {
        // Through the open gate a survivor may step past the line (eclipse.js opens it); elsewhere the stones hold.
        if (!(self.gateOpen && Math.abs(p.x - GATE.x) < 3.4 - r && p.z > GATE.z - 14)) { const n = crownNormal(p.x, p.z); p.x -= n.x * d; p.z -= n.z * d; }
      }
      return p;
    }
    // Does a bullet, a glance or a helicopter stop at this point?
    let _y = 0;
    function holds(l, x, z) {
      for (const o of l) {
        if (_y >= o.y1 || _y < o.y0) continue;
        const dx = x - o.x, dz = z - o.z;
        if (o.r) { if (dx * dx + dz * dz < o.r * o.r * .8) return true; continue; }
        if (Math.abs(dx * o.c - dz * o.n) < o.hx && Math.abs(dx * o.n + dz * o.c) < o.hz) return true;
      }
      return false;
    }
    function blocks(x, y, z) {
      if (y < 0) return true;
      if (crownDepth(x, z) < 0 && !(self.gateOpen && Math.abs(x - GATE.x) < 3.4 && y < 7)) return true;
      _y = y;
      return y < 60 && around(x, z, holds);
    }

    /* ---------- places ---------- */
    // The grave nearest to (x, z) within `range` metres where one of the dead can climb out: [x, z] or null.
    function grave(x, z, range = 9) {
      let best = range * range, found = null;
      for (let bx = Math.floor((x - range) / BLOCK); bx <= Math.floor((x + range) / BLOCK); bx++) for (let bz = Math.floor((z - range) / BLOCK); bz <= Math.floor((z + range) / BLOCK); bz++) {
        const g = block(bx, bz).graves;
        for (let i = 0; i < g.length; i += 2) { const d = (g[i] - x) ** 2 + (g[i + 1] - z) ** 2; if (d < best) { best = d; found = [g[i], g[i + 1]]; } }
      }
      return found;
    }
    // Every spot of a kind ('pyres' as x, z pairs; 'lamps', 'loot' as objects) in the blocks within `range` of a point.
    function spots(kind, x, z, range, out = []) {
      for (let bx = Math.floor((x - range) / BLOCK); bx <= Math.floor((x + range) / BLOCK); bx++) for (let bz = Math.floor((z - range) / BLOCK); bz <= Math.floor((z + range) / BLOCK); bz++) {
        const l = block(bx, bz)[kind]; for (let i = 0; i < l.length; i++) out.push(l[i]);
      }
      return out;
    }

    const self = {
      seed, block, masks, resolve, blocks, grave, spots, gateOpen: false,
      at: (x, z) => block(Math.floor(x / BLOCK), Math.floor(z / BLOCK)),
      // Is there room for a circle here (nothing pushes it)?
      clear: (x, z, r) => { const p = { x, z }; resolve(p, r); return Math.abs(p.x - x) + Math.abs(p.z - z) < 1e-6; },
      // Everything that belongs to no block, for the far view: [{ part, x, z, y, yaw, s, tx, tz, seed }].
      get fixed() { settle(); return fixedItems; },
      get cached() { return cache.size; }
    };
    return self;
  }

  const api = {
    BLOCK, SPAN, SIZE, MIN, MAX, CENTRE, START, GATE, CROWN, CROWN_LENGTH, WALL, ROADS, REGIONS, CHANNELS, PARTS, LANDS, LANDMARKS,
    hash, stream, noise, fbm, clamp, clamp01, ease, lerp, crownDepth, crownNormal, crownAt, toRoad, roadAt, landAt, part, land, landmark, fixed, world
  };
  return api;
});
