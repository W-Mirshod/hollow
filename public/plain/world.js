// The Hollow: worlds of ten kilometres, made block by block from numbers alone: the same seed gives every survivor the same
// stones, and nothing is stored. Pure rules, no three.js: it runs in node (tests/plain.test.js), in the game and in the
// worker that makes blocks. Design and contracts: docs/ECLIPSE_PLAIN.md (the plain) and docs/REALMS.md (the others).
//
//   HollowPlain                      the first of them, the plain of The Eclipse
//   HollowPlain.realm(def) -> P      another one: its size, border, roads and lands (below, "a realm"). Both have:
//   P.world(seed) -> { seed, block(bx, bz), at(x, z), resolve(p, r), blocks(x, y, z), grave(x, z, ...), ... }
//   P.part(name, def)      a thing that can stand there (parts.js)
//   P.land(name, def)      a kind of country: its ground, and make(b) which furnishes one block (lands-*.js)
//   P.landmark(def)        a unique place (landmarks.js)
//   P.fixed(fn)            things that belong to no block: the border, a line of pylons (crown.js, lands-*.js)
//
// Coordinates: metres, x east, z south, the story's middle at (0, 0), so the places a run always visits lie near the
// origin, where a GPU's 32-bit floats are finest. North is -z.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowPlain = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BLOCK = 128;                                 // metres a block, in every world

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

  // A border for a world: a square with round corners. depth: metres inside its foot (negative beyond it); normal: the way
  // in, as a unit vector; at(s): the foot walked clockwise from the middle of its north side -> { x, z, inX, inZ (the way in) }.
  function ring({ x: mx = 0, z: mz = 0, half: h, corner: c }) {
    function depth(x, z) {
      const qx = Math.abs(x - mx) - h + c, qz = Math.abs(z - mz) - h + c;
      return -(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - c);
    }
    const straight = 2 * (h - c), arc = Math.PI / 2 * c, length = 4 * (straight + arc);
    function at(s) {
      s = ((s % length) + length) % length;
      const half = straight / 2;
      // Local walk: along the north side eastward from its middle, round the corner, and so on, four times over.
      let side = Math.floor((s + half) / (straight + arc)), t = (s + half) - side * (straight + arc); side &= 3;
      let x, z, nx, nz;
      if (t < straight) { x = -half + t; z = -h; nx = 0; nz = 1; }
      else { const a = (t - straight) / c; x = half + Math.sin(a) * c; z = -h + c - Math.cos(a) * c; nx = -Math.sin(a); nz = Math.cos(a); }
      for (let i = 0; i < side; i++) { [x, z] = [-z, x]; [nx, nz] = [-nz, nx]; }
      return { x: x + mx, z: z + mz, inX: nx, inZ: nz };
    }
    return Object.freeze({ depth, normal: slope(depth), at, length });
  }
  // The way in, for any border known only by its depth.
  const slope = depth => (x, z) => { const e = .5, gx = depth(x + e, z) - depth(x - e, z), gz = depth(x, z + e) - depth(x, z - e), l = Math.hypot(gx, gz) || 1; return { x: gx / l, z: gz / l }; };

  const M = BLOCK;                                  // mask texels a side (one a metre)
  const PAD = 16, CELL = 8, BINS = (BLOCK + PAD * 2) / CELL;
  const SOLID = 9;                                  // numbers a solid: x, z (from the block's corner), r (0: a box), hx, hz, cos, sin, underside, top
  let _box = new Uint8Array(4096); const _at = new Uint16Array(BINS * BINS + 1);
  // bare(): from now on no block of any world holds a supply cache (the store sells what lay in them, store.js).
  let caches = true; const NO_LOOT = Object.freeze([]);
  const PLAIN_CHANNELS = ['soil', 'burnt', 'asphalt', 'track', 'dry', 'wet', 'grass', 'tall'], PLAIN_GROUND = { dry: .5, wet: .1, grass: .9, tall: .3, soil: 0, burnt: 0 };

  // A mistake in one land must not stop the game, frame after frame: in a page it is said once and the block stays as far as
  // it got. In node (the tests) it is thrown.
  const TESTED = typeof process !== 'undefined' && !!process.versions && !!process.versions.node && typeof document === 'undefined', said = new Set();
  const careful = (what, fn) => { if (TESTED) return fn(); try { fn(); } catch (e) { if (!said.has(what)) { said.add(what); console.error('[The Hollow] the country:', what, e); } } };
  const script = () => { const s = typeof document !== 'undefined' && document.currentScript; return s && s.src || ''; };

  const REALMS = new Map(), TOOLS = [], SHARED = [script()].filter(Boolean);
  // What every world has beside its rules (stream.js draws, light.js bakes the lamps, ...): make(P) -> { name: value, ... },
  // for the worlds there are and those to come. rules: the worker that makes blocks needs it too.
  function tool(make, rules = false) {
    const s = script(); if (rules && s && !SHARED.includes(s)) { SHARED.push(s); for (const P of REALMS.values()) P.FILES.splice(SHARED.length - 1, 0, s); }
    TOOLS.push(make); for (const P of REALMS.values()) Object.assign(P, make(P));
  }
  // A browser may drop everything a page has on the graphics card, and the game then makes another renderer (game.js,
  // restoreGraphics). What is in memory goes over to it by itself. Whoever lets something go once it lies on the card, or
  // changes it there alone, says here how to have it again: anew(fn) -> what takes that back; renew(renderer) resolves when
  // all of them have it.
  const KEEPERS = new Set(), anew = fn => { KEEPERS.add(fn); return () => KEEPERS.delete(fn); };
  TOOLS.push(() => ({ anew }));
  const renew = renderer => Promise.all([...KEEPERS].map(async fn => { try { await fn(renderer); } catch (e) { console.warn('[The Hollow] could not be had again:', e); } }));

  /* ================================================================ a realm: one world and all that is particular to it */
  // def:
  //   id              its name: its shapes are models/<id>/kit.glb, its own surfaces textures/<id>/
  //   min, max        { x, z }: its corners, in whole blocks
  //   edge            { depth(x, z), normal(x, z), wall, clear }: metres inside the border's foot, the way in there (worked out
  //                   from depth when left out), metres short of the foot where a survivor is stopped (2), metres kept clear
  //                   of scatter before it (14). ring() makes one.
  //   gates           [{ x, z, half, inX, inZ, deep, tall }]: ways through the border, shut until world.gateOpen: half its width,
  //                   the way in, metres one may go beyond the foot (14), and how high it is (7)
  //   roads(road)     road(id, axis, at, half, kind, sway, from, to, bend): a curve along z (axis 'z': x at z) or x, `at` metres
  //                   off, `half` its half width, kind: the ground channel it paints, sway: metres it swings (times bend(t))
  //   regions         [x, z, land, reach]: the lands' middles; a larger reach pushes a border out. warp: how far borders wander (1), or a function of the place (x, z)
  //   channels        the names of the ground's eight masks (default: the plain's). verge: the one a road's edge breaks into.
  //                   sets: those that paint sets rather than raises. ground: what a land has of each when it says nothing.
  //   ceiling         metres above which nothing solid stands (60), the border apart
  //   light           whether lamps light the place (light.js); the plain has none of it
  function realm(def) {
    const { id: realmId, light = true, ceiling = 60, warp = 1 } = def;
    if (REALMS.has(realmId)) throw new Error('There is a world named ' + realmId + ' already');
    const MIN = Object.freeze({ x: def.min.x, z: def.min.z }), MAX = Object.freeze({ x: def.max.x, z: def.max.z });
    const BX0 = MIN.x / BLOCK, BZ0 = MIN.z / BLOCK, SPANX = (MAX.x - MIN.x) / BLOCK, SPANZ = (MAX.z - MIN.z) / BLOCK;   // the first block's index each way (blocks are floor(x / BLOCK)), and how many
    if (![BX0, BZ0, SPANX, SPANZ].every(Number.isInteger)) throw new Error(realmId + ': a world is made of whole blocks of ' + BLOCK + ' m');
    const EDGE = def.edge || ring({ x: (MIN.x + MAX.x) / 2, z: (MIN.z + MAX.z) / 2, half: Math.min(MAX.x - MIN.x, MAX.z - MIN.z) / 2 - 80, corner: 600 });
    const edgeDepth = EDGE.depth, edgeNormal = EDGE.normal || slope(edgeDepth), WALL = EDGE.wall ?? 2, CLEAR = EDGE.clear ?? 14;
    const GATES = Object.freeze((def.gates || []).map(g => Object.freeze({ half: 3.4, inX: 0, inZ: 1, deep: 14, tall: 7, ...g })));
    // Where a point stands at a gate: metres in (negative beyond the foot) and metres off its middle line.
    const inGate = (g, x, z) => (x - g.x) * g.inX + (z - g.z) * g.inZ, offGate = (g, x, z) => (x - g.x) * g.inZ - (z - g.z) * g.inX;
    const NAMES = def.channels || PLAIN_CHANNELS, plainGround = !def.channels, CHANNELS = Object.freeze(Object.fromEntries(NAMES.map((n, i) => [n, i])));
    if (NAMES.length !== 8 || new Set(NAMES).size !== 8) throw new Error(realmId + ': the ground has eight masks, each with its own name');
    const channel = name => { const c = CHANNELS[name]; if (c === undefined) throw new Error(realmId + ': the ground has no mask named ' + name); return c; };
    const SETS = new Uint8Array(8); for (const n of def.sets || (plainGround ? ['dry', 'grass', 'tall'] : [])) SETS[channel(n)] = 1;
    const GRASS = CHANNELS.grass ?? -1, VERGE = def.verge ? channel(def.verge) : CHANNELS.soil ?? -1, DEFAULT = Object.freeze({ ...(plainGround ? PLAIN_GROUND : {}), ...def.ground });

    /* ---------------------------------------------------------------- roads */
    // Each is a curve c(t): x at z for the ones that run north-south, z at x for the others.
    const ROADS = [];
    function road(id, axis, at, half, kind, sway = 0, from = axis === 'z' ? MIN.z : MIN.x, to = axis === 'z' ? MAX.z : MAX.x, bend = null) {
      const p1 = hash(at | 0, axis === 'z' ? 1 : 2, 901, 5) * 6.28, p2 = hash(at | 0, axis === 'z' ? 1 : 2, 902, 5) * 6.28;
      const swing = t => sway * (Math.sin(t / 310 + p1) * .64 + Math.sin(t / 139 + p2) * .36);
      ROADS.push(Object.freeze({ id, axis, at, half, kind, from, to, c: bend ? t => at + swing(t) * bend(t) : t => at + swing(t) }));
    }
    if (def.roads) def.roads(road);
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
    // The files that describe the country (this one, parts.js, lands-*.js ...), in the order they ran: a worker that makes
    // blocks beside the game (below, "the maker") loads the same ones. Each names itself by registering something.
    const FILES = SHARED.slice(), here = () => { const s = script(); if (s && !FILES.includes(s)) FILES.push(s); };
    here();
    // A thing that can stand on the plain. def:
    //   size [w, h, d]   metres, for its stand-in and its silhouette
    //   far              metres at which it has gone into the fog (high quality)
    //   solid            nothing | { r, h } | { hx, hz, h } | a list of those with x, z, yaw and y0 (the underside) of their own
    //   shadow           casts one near the survivor (default: yes when taller than .5 m)
    //   roof             nothing | { hx, hz, h } | a list of those with x, z and yaw: it is indoors under it, out of the sky's light
    //   macro            seen from afar through thinner fog, belongs to no block's range (towers, the border)
    //   keep             metres kept clear round it when placed with put() (default from solid)
    function part(name, def) {
      here();
      const list = !def.solid ? [] : Array.isArray(def.solid) ? def.solid : [def.solid];
      const solids = list.map(s => Object.freeze({ x: 0, z: 0, yaw: 0, y0: 0, ...s }));
      let reach = 0;
      for (const s of solids) reach = Math.max(reach, Math.hypot(s.x, s.z) + (s.r || Math.hypot(s.hx, s.hz)));
      const roofs = (!def.roof ? [] : Array.isArray(def.roof) ? def.roof : [def.roof]).map(s => Object.freeze({ x: 0, z: 0, yaw: 0, ...s }));
      if (PARTS.has(name)) throw new Error(realmId + ': two parts named ' + name);
      const p = Object.freeze({ shadow: def.size[1] > .5, ...def, roofs, name, id: PARTS.size, solids: Object.freeze(solids), reach, keep: def.keep ?? Math.max(reach, .3) });
      PARTS.set(name, p);
      return p;
    }
    // A kind of country. def: { name (shown on entering), ground: { mask: 0..1, ... }, make(b) }.
    function land(id, d) { here(); LANDS.set(id, Object.freeze({ id, ...d, ground: Object.freeze({ ...DEFAULT, ...d.ground }) })); }
    // A unique place. def: { id, name, x, z, r (metres it keeps for itself), clear (metres swept of grass and scatter,
    // default r), build(b) }: build gets the same tools as a block's make(), with (0, 0) at the landmark's middle.
    function landmark(def) { here(); LANDMARKS.push(Object.freeze({ clear: def.r, ...def })); }
    // Things fixed to the world rather than to a block: fn({ add(part, x, z, yaw, scale, y, tiltX, tiltZ), seed, api }), world coordinates.
    function fixed(fn) { here(); FIXED.push(fn); }

    /* ---------------------------------------------------------------- the country: which land lies where */
    const REGIONS = def.regions;
    // The lands round a point, their borders bent by slow noise. Returns the nearest, and with `mix` every land's share.
    const KINDS = [...new Set(REGIONS.map(r => r[2]))], RN = REGIONS.length;
    const RX = Float64Array.from(REGIONS, r => r[0]), RZ = Float64Array.from(REGIONS, r => r[1]), RR = Float64Array.from(REGIONS, r => r[3]), RK = Uint8Array.from(REGIONS, r => KINDS.indexOf(r[2]));
    const _near = new Float64Array(RN), _share = new Float64Array(KINDS.length);
    // The nearest region's number; with `shares`, _share holds what part of the ground each kind of land has here.
    function region(x, z, shares) {
      const u = x / 210, v = z / 210, p = x / 67, q = z / 67, bend = typeof warp === 'function' ? warp(x, z) : warp;
      const wx = x + (noise(u, v, 501) - .5) * 260 * bend + (noise(p, q, 503) - .5) * 60 * bend, wz = z + (noise(u, v, 505) - .5) * 260 * bend + (noise(p, q, 507) - .5) * 60 * bend;
      let best = 1e9, at = 0;
      for (let i = 0; i < RN; i++) { const dx = wx - RX[i], dz = wz - RZ[i], d = _near[i] = Math.sqrt(dx * dx + dz * dz) - RR[i]; if (d < best) { best = d; at = i; } }
      if (shares) {
        _share.fill(0); let sum = 0;
        for (let i = 0; i < RN; i++) { const d = _near[i] - best; if (d > 48) continue; const w = (1 - d / 48) * (1 - d / 48); _share[RK[i]] += w; sum += w; }
        for (let i = 0; i < _share.length; i++) _share[i] /= sum;
      }
      return at;
    }
    function landAt(x, z, mix) {
      const at = region(x, z, !!mix);
      if (mix) { for (const k in mix) mix[k] = 0; for (let i = 0; i < _share.length; i++) if (_share[i]) mix[KINDS[i]] = _share[i]; }
      return KINDS[RK[at]];
    }

    /* ---------------------------------------------------------------- one world */
    function world(worldSeed) {
      const seed = worldSeed | 0 || 1;
      // Blocks made are kept: the latest in a window that wraps (found without a search), all of them in a map that drops
      // the longest unused.
      const cache = new Map(), KEEP = 420, NEAR = 32, near = new Array(NEAR * NEAR).fill(null); let clock = 0;
      const key = (bx, bz) => (bx + 512) * 1024 + (bz + 512);

      // The fixed things (landmarks, the border, pylons), worked out once and dealt to the blocks they stand in or touch.
      let fixedItems = null, fixedBy = null, fixedPaint = null, fixedSpots = null;
      // What the story has changed: lamps put out or turned down (by their id or their group), doors opened.
      const lit = new Map(), moved = new Map(), stale = new Set();
      function settle() {
        if (fixedItems) return;
        fixedItems = []; fixedBy = new Map(); fixedPaint = new Map(); fixedSpots = new Map();
        const deal = (map, x, z, r, v) => {
          for (let bx = Math.floor((x - r) / BLOCK); bx <= Math.floor((x + r) / BLOCK); bx++) for (let bz = Math.floor((z - r) / BLOCK); bz <= Math.floor((z + r) / BLOCK); bz++) {
            const k = key(bx, bz); let l = map.get(k); if (!l) map.set(k, l = []); l.push(v);
          }
        };
        const add = (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => {
          const p = PARTS.get(name); if (!p) throw new Error(realmId + ' has no part named ' + name);
          const it = { part: p, x, z, yaw, s, y, tx, tz, seed: hash(Math.round(x * 10), Math.round(z * 10), 41, 3) };
          fixedItems.push(it); deal(fixedBy, x, z, p.reach * s + PAD, it);
        };
        for (const fn of FIXED) careful('what is fixed', () => fn({ add, seed, api }));
        for (const L of LANDMARKS) {
          const rnd = stream(Math.imul(hash(L.x | 0, L.z | 0, 77, 9) * 4294967296 | 0, 1) ^ seed);
          const spot = v => { const k = key(Math.floor(v.x / BLOCK), Math.floor(v.z / BLOCK)); let l = fixedSpots.get(k); if (!l) fixedSpots.set(k, l = []); l.push(v); };
          const paint = (r, op) => deal(fixedPaint, L.x, L.z, r, op);
          const at = (x, z) => ({ x: L.x + x, z: L.z + z }), paintless = (x, z, r, v) => deal(fixedSpots, x, z, r, v);
          careful('the landmark ' + L.id, () => L.build(Object.freeze({
            rnd, seed, landmark: L, x0: L.x, z0: L.z, api,
            rand: (a, b) => a + rnd() * (b - a), pick: list => list[Math.floor(rnd() * list.length)], chance: p => rnd() < p,
            add: (name, x, z, yaw, s, y, tx, tz) => add(name, L.x + x, L.z + z, yaw, s, y, tx, tz),
            paint: (ch, x, z, r, v = 1, soft = .5, set) => paint(Math.hypot(x, z) + r, { t: 0, ch: channel(ch), ...at(x, z), r, v, soft, set }),
            strip: (ch, xa, za, xb, zb, half, v = 1, soft = .5, set) => paint(Math.max(Math.hypot(xa, za), Math.hypot(xb, zb)) + half, { t: 1, ch: channel(ch), ...at(xa, za), x1: L.x + xb, z1: L.z + zb, r: half, v, soft, set }),
            grave: (x, z) => spot({ t: 'grave', x: L.x + x, z: L.z + z }), pyre: (x, z) => spot({ t: 'pyre', x: L.x + x, z: L.z + z }),
            lamp: (x, y, z, color = 0, size = 1, more) => spot({ t: 'lamp', ...at(x, z), y, color, size, ...more }),
            door: (id, part, x, z, yaw = 0, s = 1, y = 0) => spot({ t: 'door', id, part, ...at(x, z), yaw, s, y }),
            whileLit: (id, part, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => spot({ t: 'tied', id, part, ...at(x, z), yaw, s, y, tx, tz }),
            roof: (x, z, hx, hz, yaw = 0, top = 3) => paintless(L.x + x, L.z + z, Math.hypot(hx, hz), { t: 'roof', ...at(x, z), hx, hz, yaw, top }),
            loot: (kind, x, z) => spot({ t: 'loot', kind, x: L.x + x, z: L.z + z })
          })));
        }
      }

      const roadsNear = (x, z) => ROADS.filter(r => Math.abs(r.c(r.axis === 'z' ? z : x) - (r.axis === 'z' ? x : z)) < BLOCK + 60);
      const nearMarks = (x, z, margin) => LANDMARKS.filter(l => Math.hypot(l.x - x, l.z - z) < l.r + margin);

      // One block: everything that stands on it. Made in a fraction of a millisecond; its ground is painted on demand (masks).
      function build(bx, bz) {
        settle();
        const x0 = bx * BLOCK, z0 = bz * BLOCK, mx = x0 + BLOCK / 2, mz = z0 + BLOCK / 2;
        const inside = bx >= BX0 && bx < BX0 + SPANX && bz >= BZ0 && bz < BZ0 + SPANZ;
        const id = landAt(mx, mz), items = new Map(), solids = [], paints = [], graves = [], pyres = [], lamps = [], loot = [], doors = [], tied = [], roofs = [];
        const roads = roadsNear(mx, mz);
        const marks = nearMarks(mx, mz, BLOCK * .75), edge = edgeDepth(mx, mz) < BLOCK + 40;
        const rnd = stream((hash(bx, bz, 1, seed) * 4294967296) >>> 0);
        const taken = [];                             // discs spoken for: [x, z, r]

        const solid = (p, x, z, yaw, s, y) => {
          const c = Math.cos(yaw), n = Math.sin(yaw);
          for (const q of p.solids) solids.push(x + (q.x * c + q.z * n) * s, z + (q.z * c - q.x * n) * s, (q.r || 0) * s, (q.hx || 0) * s, (q.hz || 0) * s, Math.cos(yaw + q.yaw), Math.sin(yaw + q.yaw), q.y0 * s + y, q.h * s + y);
        };
        let count = 0;
        const add = (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => {
          const p = PARTS.get(name); if (!p) throw new Error(realmId + ' has no part named ' + name);
          let l = items.get(p); if (!l) items.set(p, l = []);
          l.push(x, y, z, s, yaw, tx, tz, hash(Math.round((x0 + x) * 10), Math.round((z0 + z) * 10), 41, 3)); count++;
          if (p.solids.length) solid(p, x, z, yaw, s, y);
          if (p.roofs.length) cover(p, x, z, yaw, s, y);
        };
        const cover = (p, x, z, yaw, s, y) => { const c = Math.cos(yaw), n = Math.sin(yaw); for (const q of p.roofs) roof(x + (q.x * c + q.z * n) * s, z + (q.z * c - q.x * n) * s, q.hx * s, q.hz * s, yaw + q.yaw, q.h * s + y); };
        const roof = (x, z, hx, hz, yaw = 0, top = 3) => { roofs.push(x0 + x, z0 + z, hx, hz, Math.cos(yaw), Math.sin(yaw), top); };
        // A door, a shutter, a wall that moves: drawn and solid like anything else until world.door(id, ...) says otherwise.
        const door = (id, name, x, z, yaw = 0, s = 1, y = 0) => {
          const p = PARTS.get(name); if (!p) throw new Error(realmId + ' has no part named ' + name);
          doors.push({ id, part: name, x: x0 + x, z: z0 + z, yaw, s, y, first: solids.length / SOLID, solids: p.solids.length }); solid(p, x, z, yaw, s, y);
        };
        const whileLit = (id, name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => {
          if (!PARTS.has(name)) throw new Error(realmId + ' has no part named ' + name);
          tied.push({ id, part: name, at: [x, y, z, s, yaw, tx, tz, hash(Math.round((x0 + x) * 10), Math.round((z0 + z) * 10), 41, 3)] });
        };
        const roadGap = (x, z) => { let d = 1e9; for (const r of roads) d = Math.min(d, toRoad(r, x0 + x, z0 + z)); return d; };
        // Is a disc free: off the roads (by `verge` metres), the landmarks, the border and whatever was put before?
        const free = (x, z, r, verge = 1.2) => {
          if (roadGap(x, z) < r + verge) return false;
          for (const m of marks) if (Math.hypot(m.x - x0 - x, m.z - z0 - z) < m.r + r) return false;
          if (edge && edgeDepth(x0 + x, z0 + z) < r + CLEAR) return false;
          for (let i = taken.length - 1; i >= 0; i--) { const t = taken[i]; if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + r) ** 2) return false; }
          return true;
        };
        const tools = Object.freeze({
          rnd, seed, bx, bz, x0, z0, id, api, BLOCK, roads,
          rand: (a, b) => a + rnd() * (b - a), pick: list => list[Math.floor(rnd() * list.length)], chance: p => rnd() < p,
          // add: places it whatever is there. put: only where it is free (then keeps the ground for it); returns whether it did.
          add, free, roadGap,
          put: (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => {
            const p = PARTS.get(name); if (!p) throw new Error(realmId + ' has no part named ' + name);
            const r = p.keep * s; if (!free(x, z, r)) return false;
            taken.push([x, z, r]); add(name, x, z, yaw, s, y, tx, tz); return true;
          },
          reserve: (x, z, r) => { taken.push([x, z, r]); },
          // (paint raises a mask toward v, or sets it to v: `set`, or the mask's own way)
          paint: (ch, x, z, r, v = 1, soft = .5, set) => { paints.push({ t: 0, ch: channel(ch), x: x0 + x, z: z0 + z, r, v, soft, set }); },
          strip: (ch, xa, za, xb, zb, half, v = 1, soft = .5, set) => { paints.push({ t: 1, ch: channel(ch), x: x0 + xa, z: z0 + za, x1: x0 + xb, z1: z0 + zb, r: half, v, soft, set }); },
          grave: (x, z) => { graves.push(x0 + x, z0 + z); }, pyre: (x, z) => { pyres.push(x0 + x, z0 + z); },
          // color: 0..3 (candle, blood, moon, rot) or [r, g, b]; more: { reach (metres), power, id, group, live } (light.js)
          lamp: (x, y, z, color = 0, size = 1, more) => { lamps.push({ x: x0 + x, y, z: z0 + z, color, size, ...more }); },
          door, roof,
          // a thing that shows only while a lamp burns (its id or its group): a lit window, a flame
          whileLit,
          loot: (kind, x, z) => { loot.push({ kind, x: x0 + x, z: z0 + z }); }
        });
        const L = LANDS.get(id);
        // (a block wholly inside a landmark's own ground is left to it)
        if (inside && L && edgeDepth(mx, mz) > -40 && !marks.some(m => Math.hypot(m.x - mx, m.z - mz) + BLOCK * .72 < m.r)) careful('the land ' + id, () => L.make(tools));
        const k = key(bx, bz);
        for (const it of fixedBy.get(k) || []) {
          const lx = it.x - x0, lz = it.z - z0;
          if (it.part.solids.length) solid(it.part, lx, lz, it.yaw, it.s, it.y);
          if (it.part.roofs.length) cover(it.part, lx, lz, it.yaw, it.s, it.y);
          if (it.part.macro || lx < 0 || lx >= BLOCK || lz < 0 || lz >= BLOCK) continue;   // drawn by the block it stands in
          let l = items.get(it.part); if (!l) items.set(it.part, l = []);
          l.push(lx, it.y, lz, it.s, it.yaw, it.tx, it.tz, it.seed); count++;
        }
        for (const v of fixedSpots.get(k) || []) { if (v.t === 'grave') graves.push(v.x, v.z); else if (v.t === 'pyre') pyres.push(v.x, v.z); else if (v.t === 'lamp') lamps.push(v); else if (v.t === 'door') door(v.id, v.part, v.x - x0, v.z - z0, v.yaw, v.s, v.y); else if (v.t === 'tied') whileLit(v.id, v.part, v.x - x0, v.z - z0, v.yaw, v.s, v.y, v.tx, v.tz); else if (v.t === 'roof') roof(v.x - x0, v.z - z0, v.hx, v.hz, v.yaw, v.top); else loot.push({ kind: v.kind, x: v.x, z: v.z, landmark: true }); }
        // A heap of burning wood (life.js draws it) is walked round, not through.
        for (let i = 0; i < pyres.length; i += 2) solids.push(pyres[i] - x0, pyres[i + 1] - z0, 1.35, 0, 0, 1, 0, 0, 1.8);
        const open = roomy(graves, solids, x0, z0);
        // What shows while a lamp burns goes out with that lamp's group, too.
        if (tied.length) { const groups = new Map(); for (const l of lamps) if (l.id && l.group) groups.set(l.id, l.group); for (const t of tied) { const g = groups.get(t.id); if (g) t.group = g; } }
        const packed = []; for (const [p, l] of items) packed.push({ part: p, n: l.length / 8, data: Float32Array.from(l) });
        return finish({ bx, bz, x0, z0, id, inside, count, items: packed, solids: Float32Array.from(solids), graves: open, pyres, lamps, loot, doors, tied, roofs: Float32Array.from(roofs), roads, marks, paints, masks: null, glow: null });
      }
      // The graves nothing solid stands on (something may have been put there after the grave was named).
      function roomy(graves, s, x0, z0) {
        const out = [];
        for (let i = 0; i < graves.length; i += 2) {
          const x = graves[i] - x0, z = graves[i + 1] - z0; let free = true;
          for (let o = 0; free && o < s.length; o += SOLID) {
            if (s[o + 7] > 1.7) continue; const dx = x - s[o], dz = z - s[o + 1];
            if (s[o + 2] > 0) free = dx * dx + dz * dz > (s[o + 2] + .7) * (s[o + 2] + .7); else free = Math.abs(dx * s[o + 5] - dz * s[o + 6]) > s[o + 3] + .7 || Math.abs(dx * s[o + 6] + dz * s[o + 5]) > s[o + 4] + .7;
          }
          if (free) out.push(graves[i], graves[i + 1]);
        }
        return out;
      }
      // Which solids each 8 m square of a block (and of PAD metres round it) must be tested against: `bins` holds, for each
      // square, where its list starts in `list`. A solid is in every square a circle of radius 1.6 m could touch it from.
      function finish(b) {
        const s = b.solids, n = s.length / SOLID, first = new Uint16Array(BINS * BINS + 1), box = _box.length < n * 4 ? (_box = new Uint8Array(n * 4 + 256)) : _box;
        for (let k = 0; k < n; k++) {
          const o = k * SOLID, e = (s[o + 2] || Math.sqrt(s[o + 3] * s[o + 3] + s[o + 4] * s[o + 4])) + 1.6;
          const i0 = box[k * 4] = Math.max(0, Math.floor((s[o] - e + PAD) / CELL)), i1 = box[k * 4 + 1] = Math.max(0, Math.min(BINS, Math.floor((s[o] + e + PAD) / CELL) + 1));
          const j0 = box[k * 4 + 2] = Math.max(0, Math.floor((s[o + 1] - e + PAD) / CELL)), j1 = box[k * 4 + 3] = Math.max(0, Math.min(BINS, Math.floor((s[o + 1] + e + PAD) / CELL) + 1));
          for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) first[j * BINS + i + 1]++;
        }
        for (let i = 0; i < BINS * BINS; i++) first[i + 1] += first[i];
        const list = new Uint16Array(first[BINS * BINS]), at = _at; at.set(first);
        for (let k = 0; k < n; k++) for (let j = box[k * 4 + 2]; j < box[k * 4 + 3]; j++) for (let i = box[k * 4]; i < box[k * 4 + 1]; i++) list[at[j * BINS + i]++] = k * SOLID;
        b.bins = first; b.list = list; if (!caches) b.loot = NO_LOOT;
        b.turned = 0; for (const d of b.doors) if (moved.has(d.id)) hinge(b, d);
        return b;
      }
      // Sets a door's solids to how it stands: there, or lifted out of everybody's way.
      function hinge(b, d) {
        const m = moved.get(d.id), shut = !m || m.solid !== false;
        let gave = false; for (let k = d.first; k < d.first + d.solids; k++) { const o = k * SOLID + 7, up = b.solids[o] >= 1e4; if (shut === up) { b.solids[o] += shut ? -1e5 : 1e5; gave = true; } }
        b.turned++; if (gave) self.hinges.push(d);
      }
      // A lamp's strength now, 0..1.
      const strength = l => lit.size ? lit.get(l.id) ?? lit.get(l.group) ?? 1 : 1;
      // The light of the blocks within `r` metres of a point is no longer true (whoever draws them asks for it again).
      function dim(x, z, r) { for (let bx = Math.floor((x - r) / BLOCK); bx <= Math.floor((x + r) / BLOCK); bx++) for (let bz = Math.floor((z - r) / BLOCK); bz <= Math.floor((z + r) / BLOCK); bz++) { stale.add(key(bx, bz)); const b = cache.get(key(bx, bz)); if (b) b.glow = null; } }
      // Puts lamps out and on again, or turns them down: every lamp with this id or in this group. on: true, false or 0..1.
      function setLamp(name, on = true) {
        const v = on === true ? 1 : +on || 0; if ((lit.get(name) ?? 1) === v) return; lit.set(name, v); self.changes++;
        for (const b of cache.values()) { for (const l of b.lamps) if (l.id === name || l.group === name) dim(l.x, l.z, l.reach || 14); if (b.tied.length) b.turned++; }
      }
      // Moves a door: { yaw (added to its own), y (metres up), x, z (metres aside), solid (false: one walks through) }.
      function door(id, how) {
        const was = moved.get(id), now = { ...was, ...how }; moved.set(id, now); self.changes++;
        for (const b of cache.values()) for (const d of b.doors) if (d.id === id) { hinge(b, d); if ((was ? was.solid : undefined) !== now.solid) dim(d.x, d.z, 12); }
      }

      function block(bx, bz) {
        const i = (bz & NEAR - 1) * NEAR + (bx & NEAR - 1); let b = near[i];
        if (b !== null && b.bx === bx && b.bz === bz) { b.used = ++clock; return b; }
        b = cache.get(key(bx, bz)) || keep(build(bx, bz));
        b.used = ++clock; near[i] = b;
        return b;
      }
      function keep(b) {
        cache.set(key(b.bx, b.bz), b);
        if (cache.size > KEEP) {
          let old = null; for (const c of cache.values()) if (c !== b && (old === null || c.used < old.used)) old = c;
          cache.delete(key(old.bx, old.bz)); const i = (old.bz & NEAR - 1) * NEAR + (old.bx & NEAR - 1); if (near[i] === old) near[i] = null;
        }
        return b;
      }

      // The block's ground, one texel a metre: eight masks in two pictures of four (on the plain a { soil, burnt, asphalt,
      // track }, b { dry, wet, grass, tall }), 0..255. The land's own ground, blended with its neighbours' across the borders,
      // is worked out every 16 m and spread between.
      const GN = 9, grid = new Float32Array(GN * GN * 8), row = new Float32Array(GN * 8), own = new Float32Array(8);
      let grounds = null;                             // each kind of land's eight numbers
      // How much a mask wanders inside one land: from nothing where the land has none of it or is full of it, most at half.
      const wander = (v, n) => clamp01(v + n * Math.min(1, 4 * v * (1.15 - v))) * 255;
      function ground(x, z, o) {
        region(x, z, true); own.fill(0);
        for (let k = 0; k < _share.length; k++) { const w = _share[k]; if (w === 0) continue; const g = grounds[k]; for (let c = 0; c < 8; c++) own[c] += g[c] * w; }
        const n1 = fbm(x / 70, z / 70, 71) - .5, n2 = fbm(x / 26, z / 26, 73) - .5;
        if (plainGround) {
          const [soil, burnt, , , dry, wet, grass, tall] = own;
          grid[o] = clamp01(soil + n2 * soil) * 255; grid[o + 1] = clamp01(burnt + n1 * burnt) * 255; grid[o + 2] = grid[o + 3] = 0;
          grid[o + 4] = clamp01(dry + n1 * .9) * 255; grid[o + 5] = clamp01(wet + n2 * (.35 + wet)) * 255; grid[o + 6] = clamp01(grass) * 255; grid[o + 7] = clamp01(tall + n1 * .25) * 255;
          return;
        }
        const n3 = fbm(x / 70 + 31, z / 70 + 17, 75) - .5, n4 = fbm(x / 26 + 31, z / 26 + 17, 77) - .5;
        for (let c = 0; c < 8; c++) grid[o + c] = wander(own[c], c % 4 === 0 ? n1 : c % 4 === 1 ? n2 : c % 4 === 2 ? n3 : n4);
      }
      function masks(b) {
        if (b.masks) return b.masks;
        settle();
        if (!grounds) grounds = KINDS.map(id => { const g = (LANDS.get(id) || { ground: DEFAULT }).ground; return NAMES.map(n => g[n] || 0); });
        const A = new Uint8Array(M * M * 4), B = new Uint8Array(M * M * 4), G = GN * 8;
        for (let j = 0, o = 0; j < GN; j++) for (let i = 0; i < GN; i++, o += 8) ground(b.x0 + i * 16, b.z0 + j * 16, o);
        for (let j = 0, o = 0; j < M; j++) {
          const fz = ((j & 15) + .5) / 16, p = (j >> 4) * G;
          for (let k = 0; k < G; k++) row[k] = grid[p + k] + (grid[p + G + k] - grid[p + k]) * fz;
          for (let c = 0; c < GN - 1; c++) {
            const q = c * 8, s0 = (row[q + 8] - row[q]) / 16, s1 = (row[q + 9] - row[q + 1]) / 16, s2 = (row[q + 10] - row[q + 2]) / 16, s3 = (row[q + 11] - row[q + 3]) / 16, s4 = (row[q + 12] - row[q + 4]) / 16, s5 = (row[q + 13] - row[q + 5]) / 16, s6 = (row[q + 14] - row[q + 6]) / 16, s7 = (row[q + 15] - row[q + 7]) / 16;
            let v0 = row[q] + s0 * .5, v1 = row[q + 1] + s1 * .5, v2 = row[q + 2] + s2 * .5, v3 = row[q + 3] + s3 * .5, v4 = row[q + 4] + s4 * .5, v5 = row[q + 5] + s5 * .5, v6 = row[q + 6] + s6 * .5, v7 = row[q + 7] + s7 * .5;
            for (let i = 0; i < 16; i++, o += 4) {
              A[o] = v0; A[o + 1] = v1; A[o + 2] = v2; A[o + 3] = v3; B[o] = v4; B[o + 1] = v5; B[o + 2] = v6; B[o + 3] = v7;
              v0 += s0; v1 += s1; v2 += s2; v3 += s3; v4 += s4; v5 += s5; v6 += s6; v7 += s7;
            }
          }
        }
        // What was painted: this block's own and whatever its neighbours' reaches over the border, always in the same
        // order (north-west to south-east), so both sides of a border come out alike.
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const n = i || j ? block(b.bx + i, b.bz + j) : b;
          for (const op of n.paints || made(n).paints) if (n === b || over(op, b)) stamp(A, B, b, op);
        }
        if (GRASS >= 0) for (const m of LANDMARKS) if (m.clear > 0 && Math.abs(m.x - b.x0 - M / 2) < m.clear + M / 2 && Math.abs(m.z - b.z0 - M / 2) < m.clear + M / 2) { _clear.x = m.x; _clear.z = m.z; _clear.r = m.clear; _clear.v = m.grass ?? .12; stamp(A, B, b, _clear); }
        const placed = fixedPaint.get(key(b.bx, b.bz)); if (placed) for (const op of placed) stamp(A, B, b, op);
        // Roads last: the surface, its broken verges, and no grass on it whatever was painted there.
        for (const r of b.roads) {
          const ch = channel(r.kind), hard = r.kind !== 'track', alongZ = r.axis === 'z', base = alongZ ? b.x0 : b.z0;
          const D = ch < 4 ? A : B, E = VERGE < 4 ? A : B, F = GRASS < 4 ? A : B;
          for (let t = 0; t < M; t++) {
            const w = (alongZ ? b.z0 : b.x0) + t + .5; if (w < r.from || w > r.to) continue;
            const c = r.c(w), k = (r.c(w + 2) - r.c(w - 2)) / 4, sq = 1 / Math.sqrt(1 + k * k);
            const i0 = Math.max(0, Math.floor(c - base - r.half * 1.3 - 5)), i1 = Math.min(M - 1, Math.ceil(c - base + r.half * 1.3 + 5));
            for (let i = i0; i <= i1; i++) {
              const e = Math.abs(base + i + .5 - c) * sq - r.half, o = (alongZ ? t * M + i : i * M + t) * 4;
              const on = clamp01(.5 - e * .55) * 255; if (on > D[o + (ch & 3)]) D[o + (ch & 3)] = on;
              if (VERGE >= 0) { const verge = clamp01(1 - Math.abs(e - .8) / 2.4) * 170; if (verge > E[o + (VERGE & 3)]) E[o + (VERGE & 3)] = verge; }
              if (GRASS < 0) continue;
              let g = F[o + (GRASS & 3)] * (hard ? 1 - clamp01(1 - (e - .2) / 1.6) : 1 - .9 * clamp01(1 - (e + .6) / 1.4));
              // the strip of weeds between a track's ruts
              if (!hard) g = Math.max(g, clamp01(1 - Math.abs(e + r.half) / .8) * 120);
              F[o + (GRASS & 3)] = g;
            }
          }
        }
        return b.masks = { a: A, b: B };
      }
      const _clear = { t: 0, ch: GRASS, x: 0, z: 0, r: 0, v: 0, soft: .25 };
      // (a block that came from the maker brings no list of paint: it is made again here if this side ever needs one)
      function made(b) { const m = build(b.bx, b.bz); b.paints = m.paints; return b; }
      const over = (op, b) => { const x1 = op.t ? op.x1 : op.x, z1 = op.t ? op.z1 : op.z; return Math.max(op.x, x1) + op.r > b.x0 && Math.min(op.x, x1) - op.r < b.x0 + M && Math.max(op.z, z1) + op.r > b.z0 && Math.min(op.z, z1) - op.r < b.z0 + M; };
      // A soft disc (t 0) or a strip (t 1). A mask rises to v, or goes to v (SETS: on the plain dry, grass and tall).
      function stamp(A, B, b, op) {
        const D = op.ch < 4 ? A : B, set = op.set ?? SETS[op.ch] === 1, x1 = op.t ? op.x1 : op.x, z1 = op.t ? op.z1 : op.z, r = op.r;
        const i0 = Math.max(0, Math.floor(Math.min(op.x, x1) - r - b.x0)), i1 = Math.min(M - 1, Math.ceil(Math.max(op.x, x1) + r - b.x0));
        const j0 = Math.max(0, Math.floor(Math.min(op.z, z1) - r - b.z0)), j1 = Math.min(M - 1, Math.ceil(Math.max(op.z, z1) + r - b.z0));
        const vx = x1 - op.x, vz = z1 - op.z, vv = vx * vx + vz * vz || 1, edge = 1 / Math.max(.05, op.soft), V = clamp01(op.v) * 255, r2 = r * r, strip = op.t === 1;
        for (let j = j0; j <= j1; j++) {
          const pz = b.z0 + j + .5 - op.z; let o = (j * M + i0) * 4 + (op.ch & 3);
          for (let i = i0; i <= i1; i++, o += 4) {
            let dx = b.x0 + i + .5 - op.x, dz = pz;
            if (strip) { let t = (dx * vx + dz * vz) / vv; t = t < 0 ? 0 : t > 1 ? 1 : t; dx -= vx * t; dz -= vz * t; }
            const d2 = dx * dx + dz * dz; if (d2 >= r2) continue;
            let k = (1 - Math.sqrt(d2) / r) * edge; if (k > 1) k = 1;
            if (set) D[o] += (V - D[o]) * k; else if (V * k > D[o]) D[o] = V * k;
          }
        }
      }

      /* ---------- solid ground ---------- */
      // Each block whose reach (its own square and PAD metres round it) takes in the point is asked; the point is given
      // from the block's own corner, where 32-bit numbers are fine to a hundredth of a millimetre.
      // Returns how far it was pushed in all, there and back too.
      const _q = { x: 0, z: 0 };
      function push(x, z, r) {
        let far = 0;
        const bx0 = Math.floor((x - PAD) / BLOCK), bx1 = Math.floor((x + PAD) / BLOCK), bz0 = Math.floor((z - PAD) / BLOCK), bz1 = Math.floor((z + PAD) / BLOCK);
        _q.x = x; _q.z = z;
        for (let bx = bx0; bx <= bx1; bx++) for (let bz = bz0; bz <= bz1; bz++) {
          const b = block(bx, bz), i = Math.floor((x - b.x0 + PAD) / CELL), j = Math.floor((z - b.z0 + PAD) / CELL);
          if (i < 0 || j < 0 || i >= BINS || j >= BINS) continue;
          const s = b.solids, list = b.list, e = b.bins[j * BINS + i + 1];
          for (let k = b.bins[j * BINS + i]; k < e; k++) {
            const o = list[k]; if (s[o + 7] > 1.7) continue;
            const px = _q.x - b.x0, pz = _q.z - b.z0, dx = px - s[o], dz = pz - s[o + 1];
            if (s[o + 2] > 0) {
              const m = s[o + 2] + r, d2 = dx * dx + dz * dz; if (d2 >= m * m) continue;
              const d = Math.sqrt(d2); if (d > 1e-6) { _q.x += dx / d * m - dx; _q.z += dz / d * m - dz; } else _q.x += m;
              far += m - d; continue;
            }
            const c = s[o + 5], n = s[o + 6], hx = s[o + 3], hz = s[o + 4], u = dx * c - dz * n, v = dx * n + dz * c;
            const cu = u < -hx ? -hx : u > hx ? hx : u, cv = v < -hz ? -hz : v > hz ? hz : v, eu = u - cu, ev = v - cv, d2 = eu * eu + ev * ev;
            if (d2 >= r * r) continue;
            let nu = u, nv = v; const d = Math.sqrt(d2);
            if (d > 1e-6) { nu = cu + eu / d * r; nv = cv + ev / d * r; }
            else if (hx - Math.abs(u) < hz - Math.abs(v)) nu = (u < 0 ? -1 : 1) * (hx + r); else nv = (v < 0 ? -1 : 1) * (hz + r);
            _q.x += (nu - u) * c + (nv - v) * n; _q.z += (nv - v) * c - (nu - u) * n; far += Math.abs(nu - u) + Math.abs(nv - v);
          }
        }
        return far;
      }
      // Pushes a circle of radius r (1.6 m at most) out of whatever it overlaps, and back inside the border. Returns p.
      function resolve(p, r) {
        const x0 = p.x, z0 = p.z; let pass = 0, off = 0;
        for (; pass < 8; pass++) { off = push(p.x, p.z, r); p.x = _q.x; p.z = _q.z; if (off < 1e-4) break; }
        // Between two solids that push it to and fro there is no way out by pushing: the nearest place with room, then.
        if (off > .02) search: for (let d = .2; d < 12; d += d < 2 ? .2 : .5) for (let k = 0; k < 16; k++) {
          const x = x0 + Math.cos(k * .3927) * d, z = z0 + Math.sin(k * .3927) * d;
          if (push(x, z, r) < 1e-4) { p.x = x; p.z = z; break search; }
        }
        const d = edgeDepth(p.x, p.z) - WALL - r;
        if (d < 0) {
          // Through an open gate a survivor may step past the line (the story opens it), as far as its outer doors and
          // between its walls; elsewhere the border holds.
          const g = GATES.find(g => open(g) && Math.abs(offGate(g, p.x, p.z)) < g.half + 1 && inGate(g, p.x, p.z) > Math.min(-40, -g.deep - 2));
          if (g) {
            const off = clamp(offGate(g, p.x, p.z), r - g.half, g.half - r), along = Math.max(inGate(g, p.x, p.z), -g.deep);
            p.x = g.x + off * g.inZ + along * g.inX; p.z = g.z - off * g.inX + along * g.inZ;
          } else { const n = edgeNormal(p.x, p.z); p.x -= n.x * d; p.z -= n.z * d; }
        }
        return p;
      }
      const open = g => self.gateOpen === true || self.gateOpen !== false && self.gateOpen === g.id;
      // Does a bullet, a glance or a helicopter stop at this point?
      function blocks(x, y, z) {
        if (y < 0) return true;
        if (edgeDepth(x, z) < 0 && !(self.gateOpen && GATES.some(g => open(g) && Math.abs(offGate(g, x, z)) < g.half && y < g.tall))) return true;
        if (y >= ceiling) return false;
        const bx0 = Math.floor((x - PAD) / BLOCK), bx1 = Math.floor((x + PAD) / BLOCK), bz0 = Math.floor((z - PAD) / BLOCK), bz1 = Math.floor((z + PAD) / BLOCK);
        for (let bx = bx0; bx <= bx1; bx++) for (let bz = bz0; bz <= bz1; bz++) {
          const b = block(bx, bz), i = Math.floor((x - b.x0 + PAD) / CELL), j = Math.floor((z - b.z0 + PAD) / CELL);
          if (i < 0 || j < 0 || i >= BINS || j >= BINS) continue;
          const s = b.solids, list = b.list, e = b.bins[j * BINS + i + 1];
          for (let k = b.bins[j * BINS + i]; k < e; k++) {
            const o = list[k]; if (y >= s[o + 8] || y < s[o + 7]) continue;
            const dx = x - b.x0 - s[o], dz = z - b.z0 - s[o + 1];
            if (s[o + 2] > 0) { if (dx * dx + dz * dz < s[o + 2] * s[o + 2] * .8) return true; continue; }
            if (Math.abs(dx * s[o + 5] - dz * s[o + 6]) < s[o + 3] && Math.abs(dx * s[o + 6] + dz * s[o + 5]) < s[o + 4]) return true;
          }
        }
        return false;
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

      // The height of the roof over (x, z), 0 under the open sky.
      function under(x, z) {
        const r = block(Math.floor(x / BLOCK), Math.floor(z / BLOCK)).roofs; let top = 0;
        for (let i = 0; i < r.length; i += 7) { const dx = x - r[i], dz = z - r[i + 1]; if (Math.abs(dx * r[i + 4] - dz * r[i + 5]) < r[i + 2] && Math.abs(dx * r[i + 5] + dz * r[i + 4]) < r[i + 3] && r[i + 6] > top) top = r[i + 6]; }
        return top;
      }
      // The roofs nearest to (x, z) as boxes that lie along the axes: fills `out` ([{ x0, z0, x1, z1, roof, d }], used again),
      // nearest first, and returns how many there are within `range`. Only of blocks that are made: it costs nothing to ask.
      function roofs(x, z, range, out) {
        let n = 0; const far = range * range;
        for (let bx = Math.floor((x - range) / BLOCK); bx <= Math.floor((x + range) / BLOCK); bx++) for (let bz = Math.floor((z - range) / BLOCK); bz <= Math.floor((z + range) / BLOCK); bz++) {
          const b = cache.get(key(bx, bz)); if (!b) continue; const r = b.roofs;
          for (let i = 0; i < r.length; i += 7) {
            const c = Math.abs(r[i + 4]), s = Math.abs(r[i + 5]), hx = r[i + 2] * c + r[i + 3] * s, hz = r[i + 2] * s + r[i + 3] * c;
            const dx = Math.max(0, Math.abs(x - r[i]) - hx), dz = Math.max(0, Math.abs(z - r[i + 1]) - hz), d = dx * dx + dz * dz;
            if (d > far || n === out.length && d >= out[n - 1].d) continue;
            let k = n < out.length ? n++ : n - 1; const o = out[k]; for (; k > 0 && out[k - 1].d > d; k--) out[k] = out[k - 1];
            out[k] = o; o.x0 = r[i] - hx; o.x1 = r[i] + hx; o.z0 = r[i + 1] - hz; o.z1 = r[i + 1] + hz; o.roof = r[i + 6]; o.d = d;
          }
        }
        return n;
      }

      /* ---------- carried between threads ---------- */
      // A block as plain numbers (typed arrays change hands without being copied), and the same block back from them. What
      // the maker made and what this side would have made are the same to the last bit: tests/plain.test.js holds them to it.
      function pack(bx, bz, fine = 0) {
        const b = block(bx, bz), m = masks(b), kinds = new Uint16Array(b.items.length * 2); let n = 0;
        b.masks = null;
        b.items.forEach((it, i) => { kinds[i * 2] = it.part.id; kinds[i * 2 + 1] = it.n; n += it.data.length; });
        const data = new Float32Array(n); n = 0; for (const it of b.items) { data.set(it.data, n); n += it.data.length; }
        return { seed, bx, bz, id: b.id, inside: b.inside, count: b.count, kinds, data, solids: b.solids.slice(), graves: b.graves, pyres: b.pyres, lamps: b.lamps, loot: b.loot, doors: b.doors, tied: b.tied, roofs: b.roofs.slice(), a: m.a, b: m.b, glow: fine ? glow(b, fine, true) : null };
      }
      // names: the maker's parts in its order. Returns the block, with its masks ready; one already here is kept as it is.
      function adopt(msg, names) {
        const { bx, bz } = msg, k = key(bx, bz); let b = cache.get(k);
        if (!b) {
          const x0 = bx * BLOCK, z0 = bz * BLOCK, items = []; let n = 0;
          for (let i = 0; i < msg.kinds.length; i += 2) { const c = msg.kinds[i + 1]; items.push({ part: PARTS.get(names[msg.kinds[i]]), n: c, data: msg.data.subarray(n, n += c * 8) }); }
          b = keep(finish({ bx, bz, x0, z0, id: msg.id, inside: msg.inside, count: msg.count, items, solids: msg.solids, graves: msg.graves, pyres: msg.pyres, lamps: msg.lamps, loot: msg.loot, doors: msg.doors, tied: msg.tied, roofs: msg.roofs, glow: null, roads: roadsNear(x0 + M / 2, z0 + M / 2), marks: nearMarks(x0 + M / 2, z0 + M / 2, BLOCK * .75), paints: null, masks: null }));
          b.used = ++clock;
        }
        if (msg.a) b.masks = { a: msg.a, b: msg.b };
        if (msg.glow) b.glow = msg.glow;
        return b;
      }
      // The lamps' light on a block, `fine` texels a metre (light.js bakes it): { a, b, fine }. once: not kept.
      function glow(b, fine, once = false) {
        if (b.glow && b.glow.fine === fine) return b.glow; if (!light || !api.bake) return null;
        const g = api.bake(self, b, fine); if (!once) b.glow = g; return g;
      }
      // Everything of a kind in the nine blocks round one, itself first: fn(value, block).
      function round(b, kind, fn) { for (let k = 0; k < 9; k++) { const n = k ? block(b.bx + (k < 5 ? k - 1 : k) % 3 - 1, b.bz + ((k < 5 ? k - 1 : k) / 3 | 0) - 1) : b; for (const v of n[kind]) fn(v, n); } }

      const self = {
        seed, block, masks, glow, resolve, blocks, grave, spots, under, roofs, pack, adopt, round, gateOpen: false, setLamp, door, strength,
        setSolid: (id, solid) => door(id, { solid }),
        // All of that as plain data, to send to a partner who joins, and to be told of it.
        story: () => ({ lamps: [...lit], doors: [...moved] }), tell(s) { for (const [name, on] of s.lamps) setLamp(name, on); for (const [id, how] of s.doors) door(id, how); },
        // What the story changed, for the maker and for whoever draws: how often, the lamps, the doors, and the blocks (as
        // key(bx, bz)) whose light must be baked again.
        changes: 0, lit, moved, stale, key,
        // Every time a door began or ceased to stop one, in order: that door (nav.js draws the ground round it anew, and only there).
        hinges: [],
        // Is this block made already (so that asking for it costs nothing)?
        has: (bx, bz) => cache.has(key(bx, bz)),
        at: (x, z) => block(Math.floor(x / BLOCK), Math.floor(z / BLOCK)),
        // Is there room for a circle here (nothing pushes it)?
        clear: (x, z, r) => { const p = { x, z }; resolve(p, r); return Math.abs(p.x - x) + Math.abs(p.z - z) < 1e-6; },
        // Everything that belongs to no block, for the far view: [{ part, x, z, y, yaw, s, tx, tz, seed }].
        get fixed() { settle(); return fixedItems; },
        get cached() { return cache.size; }
      };
      return self;
    }

    // A realm's own limits of drawing, over the plain's (stream.js TIERS): { high: { view: 360 }, ... }.
    const api = {
      id: realmId, limits: def.tiers || null, BLOCK, MIN, MAX, WALL, EDGE, GATES, ROADS, REGIONS, CHANNELS, PARTS, LANDS, LANDMARKS, FILES, light,
      hash, dice: stream, stream, noise, fbm, clamp, clamp01, ease, lerp, ring, edgeDepth, edgeNormal, toRoad, roadAt, landAt, part, land, landmark, fixed, world
    };
    REALMS.set(realmId, api); for (const make of TOOLS) Object.assign(api, make(api));
    return api;
  }

  /* ================================================================ the plain of The Eclipse */
  // Ten kilometres of flat burial country round the altar at (0, 0).
  // The Crown's inner foot is a rounded square round this middle; the gate stands in its north side, on the avenue.
  const CROWN = Object.freeze({ x: 0, z: 3072, half: 5040, corner: 1500 }), CROWN_RING = ring(CROWN);
  const GATE = Object.freeze({ x: 0, z: CROWN.z - CROWN.half });
  // Middles of the lands, by hand, so the road north and every landmark have their setting; the borders wander.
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
  const plain = realm({
    id: 'plain', min: { x: -5120, z: -2048 }, max: { x: 5120, z: 8192 }, light: false,
    edge: CROWN_RING, gates: [{ ...GATE, half: 3.4 }], regions: REGIONS,
    // The avenue runs the length of the world from the gate, straight through the camp and past the altar, and again before
    // the gate, swinging gently elsewhere. Country tracks cross it every kilometre or so.
    roads(road) {
      road('avenue', 'z', 0, 6, 'asphalt', 62, GATE.z - 40, 8192, t => ease((Math.abs(t - 40) - 190) / 260) * ease((t - GATE.z - 40) / 220));
      for (const x of [-4100, -3050, -2050, -1000, 1050, 2100, 3000, 4080]) road('ns' + x, 'z', x, 3.2, 'track', 58);
      for (const z of [-1420, -660, 620, 1560, 2600, 3600, 4580, 5620, 6640, 7560]) road('ew' + z, 'x', z, z === 620 || z === 3600 ? 4.4 : 3.2, z === 620 || z === 3600 ? 'asphalt' : 'track', 52);
    }
  });
  Object.assign(plain, {
    realm, realms: REALMS, tool, anew, renew, bare() { caches = false; }, SIZE: 10240, CENTRE: Object.freeze({ x: 0, z: 0 }) /* the altar */, START: Object.freeze({ x: 0, z: 128, yaw: 0 }), GATE, CROWN, CROWN_LENGTH: CROWN_RING.length,
    crownDepth: CROWN_RING.depth, crownNormal: CROWN_RING.normal, crownAt: CROWN_RING.at
  });

  /* ---------------------------------------------------------------- the maker */
  // This same file run as a worker (stream.js starts it as 'world.js#maker'): it loads the files that describe the
  // country and makes blocks, their ground and their light beside the game, so that no frame ever waits for one.
  if (typeof importScripts === 'function' && typeof document === 'undefined' && typeof location !== 'undefined' && location.hash === '#maker') {
    let P = null, w = null;
    self.onmessage = ({ data: m }) => {
      if (m.files) { importScripts(...m.files); P = REALMS.get(m.realm || 'plain'); self.postMessage({ names: [...P.PARTS.keys()] }); return; }
      if (m.fresh) { w = null; return; }
      if (!w || w.seed !== m.seed) w = P.world(m.seed);
      if (m.lit) { for (const [name, on] of m.lit) w.setLamp(name, on); for (const [id, how] of m.moved) w.door(id, how); return; }
      const t = performance.now(), b = m.relight ? { seed: m.seed, bx: m.bx, bz: m.bz, relit: true, glow: w.glow(w.block(m.bx, m.bz), m.fine, true) } : w.pack(m.bx, m.bz, m.fine); b.ms = performance.now() - t; b.told = m.told;
      self.postMessage(b, [b.kinds, b.data, b.solids, b.roofs, b.a, b.b, b.glow && b.glow.a, b.glow && b.glow.b].filter(Boolean).map(v => v.buffer));
    };
  }
  return plain;
});
