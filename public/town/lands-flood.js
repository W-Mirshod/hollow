// The Folded Town: the drowned streets, and the waterworks that should have kept them dry. Shapes: parts-flood.js.
//
// The world is flat, so the water is not a surface laid over it: the ground itself is (mask wet 1: still, black, a mirror of
// the town that hangs above and of every lamp). What stands in it has been let down, knee deep: houses, cars, walls, lamps.
//
//   P.waterAt(x, z) -> metres of water over the ground there: 0 nearly everywhere, DEEP (.42) in the drowned streets, less
//                      over the last 20 m before dry land; 0 on what floats and is walked on (a pontoon, a ring of sandbags).
//                      The same in every run. Feet, eyes and bodies belong that much lower; who wades is slow.
//   P.WATERWORKS       { hall, board, lever, engines, speed, pose(phase, out) }: the breaker and the engine that still turns, in
//                      the world's metres. Whoever moves things (life.js) gets its wheel, beam and rods as P.spot 'turns',
//                      'rocks' and 'bobs', each with a `move` of its own ({ axis, angle(t), lift(t) }), so that all four keep
//                      the one time the wheel has.
//
// A drowned block: rows of the terraces' houses along its streets, and between them one of eight things (COMPOSE), the same
// in every run, because the water's depth depends on it. Doors, lamps, boats, what floats: from the run's seed.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-flood.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, { BLOCK, hash, ease } = P, DEEP = .42, SHORE = 20, SODIUM = [1, .52, .14], WARM = [1, .64, .28], HALF = BLOCK / 2, lerp = (a, b, t) => a + (b - a) * t;
  const lives = s => !!s.kind && s.kind !== 'rail' && s.kind !== 'motorway';

  /* ---------------------------------------------------------------- how deep it is */
  // Which sides of a block are dry land: no flood beyond them, or a railway or motorway between. null: no drowned block at all.
  // Bits: 1 north, 2 east, 4 south, 8 west, and 16 32 64 128 for the corners north-east, south-east, south-west, north-west.
  const shores = new Map(), drowned = (bx, bz) => P.landAt((bx + .5) * BLOCK, (bz + .5) * BLOCK) === 'flood' && P.foldDepth((bx + .5) * BLOCK, (bz + .5) * BLOCK) > 0;
  function shore(bx, bz) {
    const key = (bx + 512) * 1024 + bz + 512; let v = shores.get(key); if (v !== undefined) return v; if (!drowned(bx, bz)) { shores.set(key, null); return null; }
    const high = (axis, k, m) => { const s = P.street(axis, k, m); return !!s && !lives(s); }, dry = (i, j) => !drowned(bx + i, bz + j); v = 0;
    if (dry(0, -1) || high('x', bz, bx)) v |= 1; if (dry(1, 0) || high('z', bx + 1, bz)) v |= 2; if (dry(0, 1) || high('x', bz + 1, bx)) v |= 4; if (dry(-1, 0) || high('z', bx, bz)) v |= 8;
    if (dry(1, -1)) v |= 16; if (dry(1, 1)) v |= 32; if (dry(-1, 1)) v |= 64; if (dry(-1, -1)) v |= 128; shores.set(key, v); return v;
  }
  function toShore(v, x, z) {                        // metres from the nearest dry side, x and z inside the block
    let d = 99; if (v & 1) d = Math.min(d, z); if (v & 2) d = Math.min(d, BLOCK - x); if (v & 4) d = Math.min(d, BLOCK - z); if (v & 8) d = Math.min(d, x);
    if (v & 16) d = Math.min(d, Math.hypot(BLOCK - x, z)); if (v & 32) d = Math.min(d, Math.hypot(BLOCK - x, BLOCK - z)); if (v & 64) d = Math.min(d, Math.hypot(x, BLOCK - z)); if (v & 128) d = Math.min(d, Math.hypot(x, z)); return d;
  }
  // What a block's middle holds, and which way it lies; where one walks there without getting wet.
  const NAMES = ['square', 'boats', 'phone', 'pumps', 'weir', 'gardens', 'jam', 'sheets'], RAFT = 20.6, RING = 4.7;
  const nameAt = (bx, bz) => NAMES[Math.floor(hash(bx, bz, 831, 5) * NAMES.length)], turned = (bx, bz) => hash(bx, bz, 832, 5) < .5;
  function waterAt(x, z) {
    const bx = Math.floor(x / BLOCK), bz = Math.floor(z / BLOCK), v = shore(bx, bz); if (v === null) return 0;
    const u = x - bx * BLOCK, w = z - bz * BLOCK, d = v ? toShore(v, u, w) : 99; if (d <= 0) return 0; let deep = d < SHORE ? DEEP * ease(d / SHORE) : DEEP; const a = Math.abs(u - HALF), b = Math.abs(w - HALF); if (a > 24 || b > 24) return deep;
    const name = nameAt(bx, bz); if (name === 'square') { const [l, c] = turned(bx, bz) ? [b, a] : [a, b]; if (c < 1.3) deep *= P.clamp01((l - RAFT) / 1.1); } else if (name === 'pumps') deep *= P.clamp01((Math.hypot(a, b) - RING) / 1);
    return deep;
  }
  P.waterAt = waterAt;

  /* ---------------------------------------------------------------- a house in the water */
  const TIDE = { terr_a: 'a', terr_a2: 'a', terr_a3: 'a', terr_b: 'b', terr_b2: 'b', terr_b3: 'b', terr_c: 'a', terr_c2: 'a', terr_e: 'e', terr_e2: 'e', terr_e3: 'e', terr_shop: 'shop', terr_shop2: 'shop', high_pub: 'pub' };
  // Where the sheets of still water lie in a house (6.4 by 8.6 m each): two side by side, or so that a corner door stays clear.
  const SHEETS = { terr_shop: [[-1.5, 0], [-.1, 0]], terr_shop2: [[-1.5, 0], [-.1, 0]], high_pub: [[-3.1, -1.4], [-3.1, 1.4], [3.1, -1.4], [2.2, .8]] }, PAIRS = [[-3.2, 0], [3.2, 0]], ONE = [[0, 0]];
  // P.put() sets a house on the ground; this one lets it down to its sills. Its rooms are flooded, its doors stand open.
  function sink(b, id, x, z, yaw, { lit = .35, v = null, shut = .2 } = {}) {
    const H = P.HOUSES.get(id), c = Math.cos(yaw), n = Math.sin(yaw), at = (px, pz) => [x + px * c + pz * n, z + pz * c - px * n];
    for (const [px, pz] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const q = at(px * (H.w / 2 - .4), pz * (H.d / 2 - .4)); if (!b.free(q[0], q[1], .2, .2)) return null; }
    const N = H.w > 9 ? 2 : 1, r = H.d / 2; for (let i = 0; i < N; i++) { const q = at((i - (N - 1) / 2) * 5, 0); b.reserve(q[0], q[1], r); }
    const down = waterAt(b.x0 + x, b.z0 + z), key = `h${b.bx}:${b.bz}:${Math.round(x * 2)}:${Math.round(z * 2)}`, burns = b.rnd() < lit; b.add(id, x, z, yaw, 1, -down); b.add(`${H.like || id}_in_${H.variants.includes(v) ? v : b.pick(H.variants)}`, x, z, yaw, 1, -down);
    if (down > .1) { b.add('floo_tide_' + TIDE[id], x, z, yaw, 1, -down); for (const [u, w] of SHEETS[id] || (H.w > 9 ? PAIRS : ONE)) { const q = at(u, w); b.add('floo_sheet', q[0], q[1], yaw, 1, .012); } }
    H.doors.forEach((d, i) => { const q = at(d.x, d.z), leaf = d.leaf || 'leaf_house'; if (b.rnd() > shut) b.add(leaf, q[0], q[1], yaw + (d.yaw || 0) - (d.open ?? 1.9) * b.rand(.4, 1), 1, -down); else b.door(`${key}/${i}`, leaf, q[0], q[1], yaw + (d.yaw || 0), 1, -down); });
    if (burns) {
      H.lamps.forEach((l, i) => { const q = at(l.x, l.z); b.lamp(q[0], (l.y ?? 2.1) - down, q[1], l.color || [1, .66, .3], l.size ?? .5, { id: key, group: 'house', reach: l.reach ?? 11, power: l.power ?? .8, live: l.live || 0, ...(i ? {} : { house: [b.x0 + x, b.z0 + z, yaw, H.w / 2, H.d / 2] }) }); });
      b.whileLit(key, `${id}_lit_${b.pick(H.lits)}`, x, z, yaw, 1, -down);
    }
    return { key, id, H, x, z, yaw, lit: burns, at, down };
  }
  // A boat with its nose at (x, z)'s side, lying along yaw; solid. o.lamp: an id, then a lantern stands in its stern.
  function boat(b, x, z, yaw, o = {}) {
    if (!b.free(x, z, 1.3, -3)) return false; b.add('boat_row', x, z, yaw, 1, -.13, o.tx || 0, o.tz ?? b.rand(-.05, .05)); b.reserve(x, z, 1.5); if (!o.lamp) return true;
    const p = [x - Math.sin(yaw) * 1.35, z - Math.cos(yaw) * 1.35]; b.add('floo_lantern', p[0], p[1], yaw, 1, .08); b.lamp(p[0], 1.32, p[1], WARM, .5, { id: o.lamp, group: 'street', reach: 13, power: 1.1, live: .5 }); b.whileLit(o.lamp, 'floo_lantern_glow', p[0], p[1], yaw, 1, .08); return true;
  }
  // A door, floating on its face. (Tied to a light nobody puts out, for what is tied is drawn and never solid: a leaf laid down
  // with add() would still stop everybody like one that stands.)
  const flat = (b, name, x, z, yaw, y = -.02) => b.whileLit('afloat', name, x, z, yaw, 1, y, PI / 2 + b.rand(-.05, .05), 0);

  /* ---------------------------------------------------------------- a row */
  const KINDS = { flat: { ids: ['terr_a', 'terr_a3', 'terr_a2'], back: 0 }, bays: { ids: ['terr_b', 'terr_b2', 'terr_b3'], back: 0 }, tall: { ids: ['terr_c', 'terr_c2'], back: 0 } };
  const PAIR = 13, ROW = 8.8, YARD = 7.2;
  // Pairs along s from t0 to t1, one way through (or two) between them. -> { houses, mouths: [t] }
  function row(b, s, t0, t1, k, { lit, ways = 1, set = 0, front = true }) {
    const K = KINDS[k.kind], n = Math.floor((t1 - t0 - ways * 3.4) / PAIR), made = { houses: [], mouths: [] }; if (n < 1) return made; const gap = (t1 - t0 - n * PAIR) / ways, cut = ways > 1 ? [Math.round(n / 3), Math.round(2 * n / 3)] : [Math.max(1, Math.min(n - 1, Math.floor(n * b.rand(.35, .7))))]; let t = t0; const was = ['', ''];      // (never three alike side by side)
    for (let i = 0; i < n; i++) {
      if (cut.includes(i)) { made.mouths.push(t + gap / 2); t += gap; } const p = s.at(t + PAIR / 2, s.edge + set + ROW / 2), like = b.rnd() < .62 ? K.ids[k.main] : K.ids[k.other], id = like === was[0] && like === was[1] ? K.ids[(K.ids.indexOf(like) + 1) % K.ids.length] : like, h = sink(b, id, p.x, p.z, p.yaw, { lit: k.lamps() ? lit : 0, v: b.pick(['a', 'b']) }); t += PAIR; was.unshift(id); if (!h) continue; h.t = t - PAIR / 2; h.lane = s.half < 3; h.shy = h.lane && !P.ours(b, s, h.t, 4); made.houses.push(h);
      if (front) before(b, h, k); if (b.rnd() < .5 && !k.full()) { const q = h.at(b.pick([-1, 1]) * b.rand(2.6, 3.6), -2); b.add(b.pick(['floo_drift_a', 'floo_drift_b']), q[0], q[1], h.yaw + b.pick([0, PI]), .8, 0); }
    }
    return made;
  }
  // The house at the corner of side i that its slanted door looks across: a shop, or the pub. -> metres it takes from the row
  const FIRST = [true, true, false, false];              // on which end of a side that corner is: from, or to
  function corner(b, s, i, k, id) {
    const H = P.HOUSES.get(id), p = s.at(FIRST[i] ? s.from + H.w / 2 : s.to - H.w / 2, s.edge + H.d / 2), pub = id === 'high_pub', h = sink(b, id, p.x, p.z, p.yaw, { lit: k.lamps() ? (pub ? .85 : .55) : 0, v: 'a', shut: pub ? 0 : .3 }); if (!h) return 0;
    k.homes.push(h); if (pub && h.down > .2) { const q = h.at(-3.4, H.d / 2 + 1.4), a = h.at(3.2, H.d / 2 + 2.3); flat(b, 'leaf_shop', q[0], q[1], h.yaw + .5); if (s.half > 3) b.add('drum', a[0], a[1], 1, 1, -.32, 1.5, .2); } return H.w + .15;
  }
  // What lies before a pair's front: a boat tied to a door, a gangway under the windows, sandbags that did not help.
  function before(b, h, k) {
    if (h.down < .25) return; const out = ROW / 2, r = k.full() ? 1 : h.shy ? b.rand(.3, 1) : b.rnd(), e = b.pick([-1, 1]), door = e * 1.5, near = h.lane ? .62 : 0;      // (in a lane the boats lie right against the walls, and on one side only: h.shy is the other)
    if (r < .3) { const q = h.at(e * 3.9, out + 1.75 - near), a = h.at(e * 2.0, out + .75 - near / 2); if (boat(b, q[0], q[1], h.yaw - e * (PI / 2 - .12))) b.add('floo_rope', a[0], a[1], h.yaw + e * .9); }
    else if (r < .62) for (const u of [-4.3, 4.3]) { const q = h.at(u, out + .42); b.add('floo_plank', q[0], q[1], h.yaw, 1, b.rand(-.03, .02), 0, b.rand(-.02, .02)); }
    else if (r < .8) { const q = h.at(e * 4.4, out + .5); b.add('sandbags', q[0], q[1], h.yaw, 1, -.18); flat(b, 'terr_leaf_' + b.pick(k.leaves), ...h.at(door, out + 1.8), h.yaw + b.rand(-.8, .8)); }
  }
  // A side of the block from end to end: its street's lamps, its cars where the water left them.
  function along(b, s, dry) {
    // (a drain's grating would lie on the water: none where it is deep)
    P.pave({ ...b, add(name, x, z, ...more) { if (name !== 'drain' || waterAt(b.x0 + x, b.z0 + z) < .04) b.add(name, x, z, ...more); } }, s, { kerbs: dry, dead: .2, live: .16 }); if (s.half < 3 || !lives(s)) return; const n = b.pick([0, 1, 1, 2]);
    for (let i = 0; i < n; i++) { const t = b.rand(s.from + 14, s.to - 14), p = s.at(t, s.half - 1.1), x = p.x, z = p.z, yaw = p.yaw; if (!b.free(x, z, 2.1, -4) || !P.ours(b, s, t, 2.8)) continue; const deep = waterAt(b.x0 + x, b.z0 + z); P.car(b, b.pick(['car_saloon_a', 'car_small_b']), x, z, yaw + PI / 2 + b.rand(-.12, .12), { y: -deep * b.rand(.85, 1.05), tx: b.rand(-.05, .03) }); b.reserve(x, z, 2.3); }
  }

  /* ---------------------------------------------------------------- what the middle holds */
  // scene({ b, at(u, v) -> [x, z] from the block's middle, u along its long way; turn: what a thing's yaw needs; x0 z0 x1 z1: open water })
  const glow = (b, id, x, y, z, more) => b.lamp(x, y, z, SODIUM, 1, { id, group: 'street', reach: 15, power: 1.3, ...more });
  const reeds = (b, x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) { const e = b.rnd(), t = b.rnd(), m = b.rand(0, 3.4), [x, z] = e < .25 ? [x0 + m, lerp(z0, z1, t)] : e < .5 ? [x1 - m, lerp(z0, z1, t)] : e < .75 ? [lerp(x0, x1, t), z0 + m] : [lerp(x0, x1, t), z1 - m]; if (b.free(x, z, .9)) { b.add('reeds', x, z, b.rand(0, 6), b.rand(.8, 1.25), -.25); b.reserve(x, z, .7); } } };
  const adrift = (b, at, list) => { for (const [n, u, v, yaw, y, tx, tz] of list) { const q = at(u, v); if (b.free(q[0], q[1], .5, -3)) b.add(n, q[0], q[1], yaw, 1, y, tx || 0, tz || 0); } };
  // Between the scene and the backs of the houses: a car to its windows, a pole that leans, boats keel up, one with a lantern on it.
  function stray(b, key, { x0, z0, x1, z1 }) {
    let lamp = 0; const spot = (r, fn) => { for (let i = 0; i < 6; i++) { const x = b.rand(x0 + 2, x1 - 2), z = b.rand(z0 + 2, z1 - 2); if (Math.hypot(x - HALF, z - HALF) > 9 && b.free(x, z, r)) { b.reserve(x, z, r); fn(x, z, b.rnd() * 6.3); return; } } };
    spot(2.6, (x, z, yaw) => P.car(b, b.pick(['car_saloon_a', 'car_small_b']), x, z, yaw, { y: -.72, tx: b.rand(-.16, .1) }));
    for (let i = 0; i < 3; i++) spot(1.7, (x, z, yaw) => { b.add('boat_row', x, z, yaw, 1, .42, b.rand(-.06, .06), PI + b.rand(-.12, .12)); if (lamp++ > 1) return; const id = `${key}:k${lamp}`; b.add('floo_lantern', x, z, yaw, 1, .36, .06, .08); b.lamp(x, 1.5, z, WARM, .5, { id, group: 'street', reach: 13, power: 1.1, live: lamp === 1 ? .6 : 0 }); b.whileLit(id, 'floo_lantern_glow', x, z, yaw, 1, .36, .06, .08); });
    // (what stood here before: trees that go on standing, the tops of garden walls)
    for (let i = 0; i < 4; i++) spot(1.8, (x, z, yaw) => b.add(i ? 'tree_bare_a' : 'tree_willow', x, z, yaw, b.rand(.85, 1.15), -.4)); for (let i = 0; i < 4; i++) spot(3.6, (x, z) => b.add('terr_wall', x, z, b.pick([0, PI / 2]) + b.rand(-.03, .03), 1, -b.rand(.95, 1.5), b.rand(-.04, .04), b.rand(-.03, .03)));
    for (let i = 0; i < 2; i++) spot(.8, (x, z, yaw) => b.add('pole_wire', x, z, yaw, 1, -b.rand(.5, 1.4), b.rand(-.16, .16), b.rand(-.12, .12))); for (let i = 0; i < 4; i++) spot(1.6, (x, z, yaw) => b.add(b.pick(['floo_drift_a', 'floo_drift_b', 'log']), x, z, yaw, 1, 0));
  }
  const COMPOSE = {
    // A square that lies lower than its streets: of its lamps only the heads are left, and they burn. Of the bus, the upper deck.
    square({ b, at, turn, key }) {
      const R = 20; for (const e of [-1, 1]) for (const u of [-16, -8, 0, 8, 16]) { const q = at(u, e * R); b.add('floo_rail', q[0], q[1], turn + (e > 0 ? PI : 0)); b.reserve(q[0], q[1], 2.6); if (u) { const w = at(e * R, u * .9 + Math.sign(u) * 1.75 + (Math.abs(u) > 9 ? Math.sign(u) * .85 : 0)); b.add('floo_rail', w[0], w[1], turn + e * PI / 2, .9); } }
      for (let i = 0; i < 7; i++) { const q = at((i - 3) * 5.98, 0); b.add('floo_raft', q[0], q[1], turn, 1, 0, 0, 0); b.reserve(q[0], q[1], 2.9); } let n = 0;
      for (const [u, v] of [[-12, -7.5], [0, -7.5], [12, -7.5], [-12, 7.5], [12, 7.5]]) { const q = at(u, v), id = `${key}:l${n++}`, y = -2.42 + b.rand(-.25, .2), tx = b.rand(-.05, .05); b.add('lamp_old', q[0], q[1], turn, 1, y, tx, b.rand(-.06, .06)); if (b.rnd() < .14) continue; b.lamp(q[0], 3.6 + y, q[1], SODIUM, .9, { id, group: 'street', reach: 14, power: 1.5, live: b.rnd() < .2 ? 1 : 0 }); b.whileLit(id, 'lamp_old_glow', q[0], q[1], turn, 1, y, tx, 0); }
      const q = at(1.5, 9.5), y = turn + PI / 2 + .22; b.add('bus', q[0], q[1], y, 1, -2.35, .07, .09); b.lamp(q[0], 1.2, q[1], WARM, 0, { id: key + ':bus', group: 'street', reach: 9, power: .8, live: .6 }); b.whileLit(key + ':bus', 'bus_lights', q[0], q[1], y, 1, -2.35, .07, .09);
      { const p = at(-7.6, 3.6); b.add('stuff_piano', p[0], p[1], turn + 2.5, 1, -.46, -.42, .1); const c = at(-5.9, 4.6); b.add('stuff_chair', c[0], c[1], turn + .8, 1, -.3, .3, .5); }      // the piano, that floats, and its chair
      b.loot(b.pick(['ammo', 'cells']), ...at(0, .1)); for (const [u, v] of [[-23, 6], [23, -7], [-23, -9], [23, 8]]) b.grave(...at(u, v)); boat(b, ...at(24.5, 4.5), turn + .3);
    },
    // A street that has become a harbour: two rows, face to face over nine metres of water, and every household has its boat.
    boats({ b, k, at, turn, key, long }) {
      const L = long - 2, n = Math.max(1, Math.floor((2 * L - 5) / (PAIR + .1))), all = []; for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (PAIR + .1) + (i >= n / 2 ? 2.2 : -2.2), q = at(u, e * 10.4), h = sink(b, KINDS[k.kind].ids[i % 3 === 2 ? k.other : k.main], q[0], q[1], turn + (e > 0 ? PI : 0), { lit: k.lamps() ? .45 : 0, v: b.pick(['a', 'b']) }); if (h) { all.push(h); const m = b.pick([-1, 1]), p = h.at(m * 3.7, ROW / 2 + 1.5), a = h.at(m * 1.95, ROW / 2 + .7); if (b.rnd() < .7 && boat(b, p[0], p[1], h.yaw - m * (PI / 2 - .15))) b.add('floo_rope', a[0], a[1], h.yaw + m * .9); } }
      boat(b, ...at(b.rand(-6, 6), b.rand(-.8, .8)), turn + PI / 2 + b.rand(-.4, .4), { lamp: key + ':boat' });      // and one with nobody in it, in the middle, its lamp lit
      let i = 0; for (const u of [-L + 6, L - 6]) { const q = at(u, 0), id = `${key}:p${i++}`, yaw = turn + (u > 0 ? -PI / 2 : PI / 2); b.add('lamp_old', q[0], q[1], yaw, 1, -.3); b.reserve(q[0], q[1], .4); b.lamp(q[0], 3.3, q[1], SODIUM, .85, { id, group: 'street', reach: 15, power: 1.4 }); b.whileLit(id, 'lamp_old_glow', q[0], q[1], yaw, 1, -.3); }
      for (const [u, v] of [[-10, 2], [12, -2], [-24, 0], [25, 1]]) b.grave(...at(u, v)); if (b.chance(.5)) b.loot('med', ...at(2.6, 2.6));
    },
    // Open water, not a lamp over it. Far out a telephone box, lit.
    phone({ b, at, key, x0, z0, x1, z1 }) {
      const q = at(0, 0), yaw = b.rand(0, 6); b.add('phone_box', q[0], q[1], yaw, 1, -DEEP, .03, .05); b.reserve(q[0], q[1], 1.6); b.lamp(q[0], 1.75, q[1], [1, .82, .5], .55, { id: key + ':phone', group: 'house', reach: 15, power: .7, live: .25 }); b.whileLit(key + ':phone', 'phone_box_glow', q[0], q[1], yaw, 1, -DEEP, .03, .05);
      adrift(b, at, [['stuff_chair', 2.1, 1.2, 2.2, -.2, 0, .1], ['stuff_suitcase', -1.9, 1.7, .6, -.24, .2, 1.3], ['pole_wire', -16, -9, .4, -.6, .05, -.12], ['pole_wire', 17, 10, .4, -.9, -.03, .16], ['stuff_wardrobe', 9, -8, 1.1, -.2, -1.45, .1], ['fence_panel', -9, 14, .2, -1.1, .05, 0], ['fence_panel', -6.6, 14.4, .15, -1.2, -.05, 0], ['fence_panel', -4.2, 14.8, .15, -1, .1, .04]]);
      reeds(b, x0, z0, x1, z1, 13); for (const [u, v] of [[-13, 5], [12, 9], [4, -16], [-9, -14], [18, -3]]) b.grave(...at(u, v)); b.loot(b.pick(['med', 'cells']), ...at(1.3, .6));
    },
    // The last dry place: a ring of sandbags, a pump that still beats, a chair, a lamp on a pole. Somebody stayed to the end.
    pumps({ b, at, turn, key, x0, z0, x1, z1 }) {
      const c = at(0, 0); b.paint('wet', c[0], c[1], 6, 0, .22, true); b.paint('mud', c[0], c[1], 5.4, 1, .3); b.paint('pave', c[0], c[1], 3.4, .8, .5); b.reserve(c[0], c[1], 5.6);
      for (let i = 0; i < 12; i++) { if (i === 3 || i === 4) continue; const a = (i + .5) / 12 * PI * 2, q = at(Math.cos(a) * 4.95, Math.sin(a) * 4.95), yaw = turn + PI / 2 - a; b.add('sandbags', q[0], q[1], yaw, 1.02, -.04); if (i % 2) b.add('sandbags', q[0], q[1], yaw + .06, .8, .6); }
      const p = at(-1.6, -1.5); b.add('floo_pump', p[0], p[1], turn + .4); const w = at(1.9, -2.3); b.add('lamp_old', w[0], w[1], turn); b.lamp(w[0], 3.6, w[1], SODIUM, .9, { id: key + ':ring', group: 'street', reach: 17, power: 2 }); b.whileLit(key + ':ring', 'lamp_old_glow', w[0], w[1], turn);
      for (const [n, u, v, y] of [['stuff_chair', 1.7, .2, -1.9], ['stuff_crate', 2.4, .9, .3], ['stuff_newspapers', 1.1, 1.5, .4], ['drum', -3.3, .6, 0]]) { const q = at(u, v); b.add(n, q[0], q[1], turn + y); } b.loot('ammo', ...at(.5, 1.8)); if (b.chance(.5)) b.loot('med', ...at(-1, 1.6));
      boat(b, ...at(1.2, 7.3), turn + PI / 2 + .2); adrift(b, at, [['drum', 9, 5, 1, -.35, 1.5, .3], ['drum_b', -10, 7, 2, -.3, 1.4, 1], ['pallet', 7, -8, .4, .0], ['stuff_crates', -9, -8, .6, -.8, .1, .08]]); reeds(b, x0, z0, x1, z1, 8); for (const [u, v] of [[-14, 3], [13, 9], [3, -15], [-9, 14], [17, -6]]) b.grave(...at(u, v));
    },
    // Where the river was let into the town: the sill still holds some of it back. Willows, reeds, and the sound of it.
    weir({ b, at, turn, key, x0, z0, x1, z1 }) {
      const q = at(0, -6); b.add('floo_weir', q[0], q[1], turn); for (const u of [-3.6, 3.6]) { const p = at(u, -6.5); b.reserve(p[0], p[1], 4.4); } const l = at(8.6, -3); b.add('lamp_steel', l[0], l[1], turn - PI / 2, 1, -.4); b.reserve(l[0], l[1], .5); b.lamp(...(p => [p[0], 5.55, p[1]])(at(7.36, -3)), SODIUM, 1.2, { id: key + ':weir', group: 'street', reach: 22, power: 3.4 }); b.whileLit(key + ':weir', 'lamp_steel_glow', l[0], l[1], turn - PI / 2, 1, -.4);
      for (const [u, v, s] of [[-13, -8, 1], [13, 6, .85], [-16, 11, .75]]) { const p = at(u, v); b.put('tree_willow', p[0], p[1], b.rand(0, 6), s, -.4); } for (let i = 0; i < 9; i++) { const p = at(b.pick([-1, 1]) * b.rand(8.3, 12), b.rand(-11, 3)); if (b.free(p[0], p[1], .8)) b.add('reeds', p[0], p[1], b.rand(0, 6), b.rand(.8, 1.3), -.2); }
      reeds(b, x0, z0, x1, z1, 9); boat(b, ...at(-3.4, 1.2), turn + 1.1); adrift(b, at, [['floo_drift_b', 1.4, .8, turn, 0], ['log', 4, 1.6, turn + .3, -.25]]); for (const [u, v] of [[-3, 9], [6, 12], [15, -9], [-9, 14], [0, 17]]) b.grave(...at(u, v)); if (b.chance(.5)) b.loot(b.pick(['ammo', 'med']), ...at(5.2, 3.4));
    },
    // Gardens: the tops of hedges, bean canes, sheds to the knee, and a table laid for four that nobody has moved.
    gardens({ b, k, at, turn, key, x0, z0, x1, z1, long, wide }) {
      for (const u of [-13, 0, 13]) for (let v = -wide + 5; v < wide - 4; v += 2.42) { if (Math.abs(v) < 2.6 || b.rnd() < (k.full() ? .4 : .14)) continue; const q = at(u, v); if (b.free(q[0], q[1], .3)) b.add(u ? 'hedge' : 'hedge_low', q[0], q[1], turn + PI / 2, 1, u ? -.55 : -.2); }
      for (const [u, v] of [[-7, -9], [7, 10], [19, -8], [-19, 9]]) { const q = at(u, v); if (b.put(b.pick(['terr_beans', 'terr_shed', 'terr_beans']), q[0], q[1], turn + b.pick([0, PI]), 1, -DEEP)) continue; }
      const p = at(-6.5, 5); b.add('stuff_table', p[0], p[1], turn, 1, -DEEP); for (const [u, v, y] of [[-6.5, 6.2, PI], [-6.4, 3.8, 0], [-7.9, 5, PI / 2], [-5.1, 5.1, -PI / 2]]) { const q = at(u, v); b.add('stuff_chair', q[0], q[1], turn + y, 1, -DEEP); } b.reserve(p[0], p[1], 1.8); const id = key + ':tab'; b.add('floo_lantern', p[0] + .2, p[1], 0, 1, -.62); b.lamp(p[0] + .2, .6, p[1], WARM, .4, { id, group: 'street', reach: 11, power: .9, live: .4 }); b.whileLit(id, 'floo_lantern_glow', p[0] + .2, p[1], 0, 1, -.62);
      const s = at(8, -8); b.put('terr_swing', s[0], s[1], turn, 1, -DEEP); const t = at(20, 9); b.put('tree_willow', t[0], t[1], 2, .9, -.4); boat(b, ...at(6.5, 2), turn + 2); reeds(b, x0, z0, x1, z1, 9); for (const [u, v] of [[-19, -6], [6, -3], [18, 1], [-6, -14], [5, 15]]) b.grave(...at(u, v)); if (b.chance(.5)) b.loot('med', ...at(-6.5, 2.7));
    },
    // Everything that floats has come together in one corner, as if to talk it over. A set is still on, on top.
    jam({ b, at, turn, key, x0, z0, x1, z1 }) {
      const r = (a, c) => b.rand(a, c); for (const [n, u, v, y, tx] of [['stuff_wardrobe', 0, 0, -.25, -1.4], ['stuff_piano', 1.9, .4, -.5, -.3], ['stuff_wardrobe', -1.6, 1.2, -.15, -1.1], ['stuff_sofa', -2.6, -.6, -.3, -.4], ['stuff_bed_bare', 2.4, -1.4, -.15, .6], ['stuff_table', .4, 1.9, .75, PI], ['stuff_wardrobe', 3.6, 1.2, -.7, -.35], ['stuff_fridge', -3.7, .9, -.2, -1.2], ['stuff_mattress', -.4, .6, .5, .35], ['stuff_chair_down', 1.0, -.6, .55, .4], ['stuff_chair', -1.2, -.2, .5, -.5], ['terr_shed', -3.4, 2.2, -.5, .42], ['stuff_wardrobe', -.2, 1.3, .35, -.5], ['stuff_sofa', 1.6, 1.6, .55, .7], ['stuff_table', -2.2, .9, 1.35, 2.6], ['stuff_mattress', 2.2, -.2, .75, -.9], ['stuff_bed_bare', -.6, -1.6, .1, -.9], ['stuff_chair', .9, 1.2, 1.5, 2.4], ['stuff_wardrobe', 1.0, 2.6, -.35, -.8]]) { const q = at(u, v); b.add(n, q[0], q[1], turn + r(-.7, .7), 1, y, tx, r(-.2, .2)); }
      { const q = at(4.4, -.7); P.car(b, 'car_small_b', q[0], q[1], turn + 2.1, { y: .35, tx: -.62, tz: .1 }); } const c = at(.3, .3); b.reserve(c[0], c[1], 4.6); const t = at(-.2, .6), id = key + ':tv'; b.add('stuff_tv_on', t[0], t[1], turn + PI + .3, 1, 1.18, .1, .12); b.lamp(...(p => [p[0], 1.8, p[1]])(at(-.4, -.4)), [.42, .62, .85], .1, { id, group: 'house', reach: 10, power: 1.3, live: 1 });
      adrift(b, at, [['floo_drift_a', -4.6, -3, r(0, 6), 0], ['floo_drift_b', 4.8, -2.6, r(0, 6), 0], ['floo_drift_b', -5.6, 3.6, r(0, 6), 0], ['floo_drift_a', 6, 3, r(0, 6), 0], ['pram', 7.4, -5.5, 1, -.32, .2, .1]]); for (let i = 0; i < 4; i++) flat(b, 'terr_leaf_' + b.pick(['green', 'oxblood']), ...at(r(-9, 9), r(-9, -4)), r(0, 6));
      reeds(b, x0, z0, x1, z1, 8); const l = at(-9, -11), p = `${key}:far`; b.add('lamp_old', l[0], l[1], turn, 1, -.3); b.reserve(l[0], l[1], .4); glow(b, p, l[0], 3.3, l[1]); b.whileLit(p, 'lamp_old_glow', l[0], l[1], turn, 1, -.3); for (const [u, v] of [[-12, 8], [12, 6], [2, -13], [-10, -4], [16, -8]]) b.grave(...at(u, v)); b.loot(b.pick(['cells', 'med']), ...at(-.4, -2.6));
    },
    // Washing hung out over the water, and the washing hung out in it, upside down.
    sheets({ b, at, turn, key, x0, z0, x1, z1 }) {
      for (const v of [-9, -3, 3, 9]) for (const u of [-13, -7.8, -2.6, 2.6, 7.8, 13]) { if (b.rnd() < .25) continue; const q = at(u, v + (u > 0 ? 1.4 : 0)); b.add(b.pick(['terr_wash_a', 'terr_wash_b']), q[0], q[1], turn, 1.05, 2.05); if (Math.abs(u) < 9) for (const e of [-1, 1]) { const p = at(u + e * 2.6, v + (u > 0 ? 1.4 : 0)); if (e < 0 || b.rnd() < .4) b.add('terr_post', p[0], p[1], turn, 1, -.25); } }
      const q = at(.3, .2), id = key + ':dry'; b.add('lamp_old', q[0], q[1], turn, 1, -.3); b.reserve(q[0], q[1], .5); b.lamp(q[0], 3.3, q[1], SODIUM, .9, { id, group: 'street', reach: 19, power: 2.2 }); b.whileLit(id, 'lamp_old_glow', q[0], q[1], turn, 1, -.3); boat(b, ...at(-5.4, 5.8), turn + PI / 2 + .1); adrift(b, at, [['stuff_bucket', 1.4, 1.2, 0, -.12, .3, .2], ['floo_drift_a', 5, -6, 1, 0], ['stuff_chair', -1.4, 1.3, .5, -.4]]);
      reeds(b, x0, z0, x1, z1, 9); for (const [u, v] of [[-10, 0], [9, 0], [0, 6], [4, -6], [-16, 6]]) b.grave(...at(u, v)); if (b.chance(.4)) b.loot('ammo', ...at(1.6, 1.8));
    }
  };

  /* ---------------------------------------------------------------- one block */
  function make(b) {
    const sides = P.sides(b), live = sides.map(lives), v = shore(b.bx, b.bz) || 0, name = nameAt(b.bx, b.bz), x = !turned(b.bx, b.bz), key = `fl${b.bx}:${b.bz}`;      // x: its long way runs west to east
    // The water, in broad strokes, back from a dry side so that the shore is a line nobody drew.
    const w = v & 8 ? 13 : -8, e = v & 2 ? BLOCK - 13 : BLOCK + 8; for (let i = 0; i < 8; i++) { if (v & 1 && !i || v & 4 && i === 7) continue; const z = 8 + i * 16; b.strip('wet', w, z, e, z, 12.5, 1, .34); }
    b.paint('mud', HALF, HALF, 60, .8, .3);
    let lamps = 0, things = 0; const tools = { ...b, lamp(...a) { lamps++; b.lamp(...a); }, add(...a) { things++; b.add(...a); } }, main = b.pick([0, 0, 1]), kind = b.pick(name === 'boats' ? ['flat'] : ['flat', 'flat', 'bays', 'tall']), k = { kind, main, other: kind === 'tall' ? 1 - main : main ? 0 : 2, leaves: ['green', 'oxblood'], homes: [], full: () => things > 322, lamps: () => lamps < (name === 'boats' ? 34 : 38) };
    const B = Object.freeze(tools), lit = b.pick([0, .3, .4, .55]); sides.forEach((s, i) => { if (s.kind === 'rail') P.rail(B, s); else if (s.kind === 'motorway') P.motorway(B, s); else if (s.kind) along(B, s, !!(v & 1 << i)); });
    // Long rows on two sides, short ones between them, a way in through every one.
    const [A0, A1, B0, B1] = x ? [0, 2, 3, 1] : [3, 1, 0, 2], deep = i => live[i] ? sides[i].edge + ROW + 3 : 6, houses = []; for (const i of [A0, A1]) if (live[i]) { const s = sides[i], end = live[(i + 3) % 4], id = i === A0 && b.rnd() < .55 ? 'high_pub' : b.rnd() < .7 ? b.pick(['terr_shop', 'terr_shop2']) : null, w = id && end ? corner(B, s, i, k, id) : 0, m = row(B, s, s.from + (FIRST[i] ? w : 0), s.to - (FIRST[i] ? 0 : w), k, { lit, ways: name === 'square' ? 1 : 2 }); houses.push(...m.houses); for (const t of m.mouths) { const p = sides[i].at(t, sides[i].edge + 7); b.grave(p.x, p.z); } }
    const cut = (s, i, d) => { const t = i === A0 ? 0 : BLOCK, p = sides[i].at(s.id === 'w' || s.id === 'n' ? 2 : BLOCK - 2, d); return s.along === 'z' ? p.z : p.x; };
    for (const i of [B0, B1]) if (live[i] && (name !== 'phone' || i === B0)) { const m = row(B, sides[i], cut(sides[i], A0, deep(A0)), cut(sides[i], A1, deep(A1)), k, { lit, ways: 1 }); houses.push(...m.houses); for (const t of m.mouths) { const p = sides[i].at(t, sides[i].edge + 7); b.grave(p.x, p.z); } }
    // Their back yards, walls and privies, as far as the corners leave room. (Not where a second pair of rows stands behind.)
    const yards = name === 'boats' ? 0 : YARD; if (yards) for (const h of houses) { if (b.rnd() < .22 || [-6, -2, 2, 6].some(u => [1.6, 6.6].some(w => { const q = h.at(u, -ROW / 2 - w); return !b.free(q[0], q[1], .5); }))) continue; const q = h.at(0, -(ROW + YARD) / 2); b.add(b.pick(['terr_yard_a', 'terr_yard_c']), q[0], q[1], h.yaw, 1, -h.down); for (const u of [-3.2, 3.2]) { const c = h.at(u, -(ROW + YARD) / 2); b.reserve(c[0], c[1], 3.7); } h.yard = true; }
    const edge = i => { const p = sides[i].at(HALF, live[i] ? sides[i].edge + ROW + 1.5 + yards : 7); return i % 2 ? p.x : p.z; }, box = { x0: edge(3), x1: edge(1), z0: edge(0), z1: edge(2) }, at = (p, q) => x ? [HALF + p, HALF + q] : [HALF + q, HALF - p];
    COMPOSE[name]({ b: B, k, at, turn: x ? 0 : PI / 2, key, ...box, long: (x ? box.x1 - box.x0 : box.z1 - box.z0) / 2, wide: (x ? box.z1 - box.z0 : box.x1 - box.x0) / 2 }); if (name !== 'boats') stray(B, key, box);
    // Behind the houses, against their back walls: what the current left there.
    for (const h of houses) { const r = b.rnd(); if (r < .3 && !h.yard) { const q = h.at(b.rand(-4, 4), -ROW / 2 - b.rand(1.5, 2.6)); if (b.free(q[0], q[1], .9)) { b.add(b.pick(['floo_drift_a', 'floo_drift_b', 'reeds']), q[0], q[1], b.rand(0, 6), 1, 0); b.reserve(q[0], q[1], 1); } } if (h.lit && r > .93) b.loot(b.pick(['ammo', 'med', 'cells']), ...h.at(3.2, .9)); }
  }
  P.land('flood', { name: 'The Drowned Streets', ground: { grass: .15, mud: .6, wet: .95, yard: 0 }, make });
  P.FLOOD = Object.freeze({ DEEP, NAMES, nameAt });

  /* ================================================================ the waterworks */
  // From the west gate one walks fifty metres straight on: between the lamps, through the doors, past both engines, to the
  // switchboard on the last wall. The other way out is the valve room in the flank, behind the board's back, and from there
  // between the filter beds to Market Street. Here (0, 0) is the middle of the grounds, P.SPOTS.water; the hall lies in it
  // turned a quarter, its front to the west: hall(x, z) takes a place of its plan (parts-flood.js) to the grounds.
  const W = P.SPOTS.water, { HALL: HOUSE, PIVOT, SHAFT, ARM, CRANK } = P.WAT, MID = { x: 6, z: -14, yaw: -PI / 2 }, Q = MID.yaw, hall = (x, z) => [MID.x - z, MID.z + x], out = (x, z) => { const q = hall(x, z); return { x: W.x + q[0], z: W.z + q[1] }; };
  // How the engine stands when its wheel has turned by a (0: the crank straight up): the beam's tilt, how far the rods have
  // risen at its crank end and sunk at its cylinder, and how the crank's rod leans.
  function pose(a, o = {}) { const rise = CRANK * Math.cos(a); o.wheel = a; o.beam = Math.asin(rise / ARM); o.lift = rise; o.lean = -Math.asin(CRANK * Math.sin(a) / (PIVOT - SHAFT)); return o; }
  const SPEED = .55, still = HOUSE.engines[1], runs = HOUSE.engines[0], now = pose(0), TAU = PI * 2;
  P.spot('turns', { ...out(runs.x, runs.z - ARM), y: SHAFT, yaw: Q, part: 'wat_flywheel', axis: 'x', steady: true, speed: SPEED, far: 70, move: { axis: 'x', angle: t => { pose(t * SPEED % TAU, now); return now.wheel; } } });
  P.spot('rocks', { ...out(runs.x, runs.z), y: PIVOT, yaw: Q, part: 'wat_beam', speed: SPEED, amp: Math.asin(CRANK / ARM), far: 74, move: { axis: 'x', angle: () => now.beam } });
  P.spot('bobs', { ...out(runs.x, runs.z - ARM), y: PIVOT, yaw: Q, part: 'wat_rod', speed: SPEED, amp: CRANK, far: 78, move: { axis: 'x', angle: () => now.lean, lift: () => now.lift } });
  P.spot('bobs', { ...out(runs.x, runs.z + ARM), y: PIVOT, yaw: Q, part: 'wat_rod', speed: SPEED, amp: -CRANK, far: 78, move: { axis: 'x', angle: () => 0, lift: () => -now.lift } });
  P.spot('steam', { ...out(runs.x, runs.z + ARM), y: 3.3, size: .34 }); for (const [x, z, y, every] of [[4.1, -8.2, 8, 2.6], [11.4, -13.3, 3.4, 1.7], [-4.4, 11.6, 8, 4.1]]) P.spot('drip', { ...out(x, z), y, every });
  P.spot('mist', { x: W.x - 21, z: W.z + 26, r: 28 });
  P.spot('breaker', { ...out(HOUSE.lever.x, HOUSE.lever.z), y: HOUSE.lever.y, yaw: Q, place: 'the waterworks', part: 'wat_lever' });
  P.WATERWORKS = Object.freeze({ hall: { ...out(0, 0), yaw: Q }, board: { ...out(0, HOUSE.board.z), yaw: Q }, lever: { ...out(HOUSE.lever.x, HOUSE.lever.z), y: HOUSE.lever.y, yaw: Q }, engines: HOUSE.engines.map(e => ({ ...out(e.x, e.z), yaw: Q })), speed: SPEED, pose });
  const BEDS = [[-42, 16], [-21, 16], [0, 16], [-42, 35.5], [-21, 35.5], [0, 35.5]], TOWER = [9, -35], OFFICE = { x: -50, z: -4.2, yaw: PI };
  // The block's own streets: its railings follow their bends. In the west and the south they stand in for the brick wall of
  // the works, so that Market Street looks in; the other two sides keep that wall and its gates. (A circle for every stretch:
  // that is how the works know where not to build.)
  const BX = Math.floor(W.x / BLOCK), BZ = Math.floor(W.z / BLOCK), SIDES = P.sides({ bx: BX, bz: BZ, x0: BX * BLOCK, z0: BZ * BLOCK }), rim = (s, t, d = .35) => { const p = s.at(t, s.edge + d); return [p.x + BX * BLOCK - W.x, p.z + BZ * BLOCK - W.z]; };
  { let n = 0; const keep = (x, z, r) => P.landmark({ id: 'water_' + n++, x: W.x + x, z: W.z + z, r, clear: r, build() {} }); for (const i of [2, 3]) for (let t = 14; t < 122; t += 19) { const q = rim(SIDES[i], t, 12); keep(q[0], q[1], i === 2 && t > 100 ? 13 : 14); } keep(45, 55, 2.6); keep(-24, -34, 18); keep(20, -34, 16); keep(32, 20, 17); }
  P.landmark({ id: 'water', name: 'The waterworks', x: W.x, z: W.z, r: 46, clear: 46, grass: .4, build(b) {
    const put = (part, x, z, yaw = 0, y = 0, s = 1, tx = 0, tz = 0) => { const q = hall(x, z); b.add(part, q[0], q[1], Q + yaw, s, y, tx, tz); }, burn = (id, part, x, z, yaw = 0, y = 0, s = 1) => { const q = hall(x, z); b.whileLit(id, part, q[0], q[1], Q + yaw, s, y); }, light = (id, x, y, z, color, power, reach, more) => { const q = hall(x, z); b.lamp(q[0], y, q[1], color, .4, { id, power, reach, ...more }); };
    // the ground: cinders and flags where people walked, rank grass where they did not
    const way = (x0, z0, x1, z1, half) => { b.strip('pave', x0, z0, x1, z1, half, 1, .3); b.strip('grass', x0, z0, x1, z1, half + .4, 0, .5, true); b.strip('mud', x0, z0, x1, z1, half, 0, .5, true); b.strip('wet', x0, z0, x1, z1, half + 2, .3, .8, true); }, gateW = rim(SIDES[3], -14 + W.z - BZ * BLOCK), gateS = rim(SIDES[2], 24 + W.x - BX * BLOCK);
    b.paint('gravel', -4, 2, 50, .5, .5); b.strip('yard', -40, 26, 30, 26, 30, .15, .5, true); b.strip('yard', -52, -36, -10, -40, 18, .15, .5, true); b.strip('grass', -56, 26, 10, 26, 28, .75, .5); b.strip('grass', -54, -38, -4, -40, 17, .8, .5);
    way(gateW[0] - 1, -14, -12, -14, 2.5); way(-58, 4.6, 14, 4.6, 1.6); way(20.4, 4, 24, gateS[1] + 1, 1.9); way(-13.6, -21, -13.6, -7, 2.6); way(-54, 25.8, 21, 25.8, 1.3); for (const [x0, z0, x1, z1, r] of [[-3, -14, 15.5, -14, 7.6], [15, -5, 20, -5, 5]]) { b.strip('grass', x0, z0, x1, z1, r + .5, 0, .6, true); b.strip('gravel', x0, z0, x1, z1, r + .8, 0, .4, true); b.strip('yard', x0, z0, x1, z1, r, 1, .4); }
    for (const [x, z] of [[-18, -11], [-40, -15.4], [19.6, 2.6], [23.4, 26], [-30, 4.8], [2, 5]]) b.paint('wet', x, z, b.rand(1.2, 2.1), .92, 1.1);
    // six filter beds, brim-full: the same black mirror as the drowned streets
    for (const [x, z] of BEDS) { b.add('wat_bed', x, z, 0); for (const d of [-4, 0, 4]) { for (const ch of ['grass', 'gravel', 'mud', 'yard']) b.strip(ch, x - 5.6, z + d, x + 5.6, z + d, 2.4, 0, .2, true); b.strip('wet', x - 5.6, z + d, x + 5.6, z + d, 2.4, 1, .12); } }
    for (const [x, z, s] of [[-48.2, 20.4, 1], [-46.8, 20.9, .8], [-6.4, 11.6, 1.05], [5.8, 40, .9], [-27, 40.2, 1], [-15.2, 12, .8]]) b.add('reeds', x, z, b.rand(0, 6), s); b.add('floo_drift_a', -22.6, 15, 1.2); b.add('floo_drift_b', 1.4, 34.7, 2.6); b.add('floo_lantern', -17.6, 22.2, .4, 1, .43); b.lamp(-17.6, 1.55, 22.2, WARM, .1, { id: 'wat:walk', group: 'wat', reach: 9, power: .7, live: .4 }); b.whileLit('wat:walk', 'floo_lantern_glow', -17.6, 22.2, .4, 1, .43);
    // its railings along the two streets, stretched to fit from corner to gate
    const fence = (s, from, to) => { const n = Math.max(1, Math.round((to - from) / 8)); for (let i = 0; i < n; i++) { const p = rim(s, lerp(from, to, i / n)), q = rim(s, lerp(from, to, (i + 1) / n)); b.add('wat_fence', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.atan2(p[1] - q[1], q[0] - p[0]), Math.hypot(q[0] - p[0], q[1] - p[1]) / 8); } }, [N, , S, E] = SIDES, gz = -14 + W.z - BZ * BLOCK, gx = 24 + W.x - BX * BLOCK;
    fence(N, N.from + .2, 30.6); fence(E, E.from + .2, gz - 2.85); fence(E, gz + 2.85, E.to - .2); fence(S, S.from + .2, gx - 2.85); fence(S, gx + 2.85, S.to - .2); b.add('wat_gate', gateW[0], gateW[1], -PI / 2); b.add('wat_gate', gateS[0], gateS[1], 0);
    // the hall: shell, rooms, two engines (what moves of the first is drawn by life.js), its doors
    put('wat_hall', 0, 0); put('wat_hall_in', 0, 0); for (const e of HOUSE.engines) put('wat_engine', e.x, e.z); { const h = pose(2.1); put('wat_flywheel', still.x, still.z - ARM, 0, SHAFT, 1, h.wheel); put('wat_beam', still.x, still.z, 0, PIVOT, 1, h.beam); put('wat_rod', still.x, still.z - ARM, 0, PIVOT + h.lift, 1, h.lean); put('wat_rod', still.x, still.z + ARM, 0, PIVOT - h.lift); }
    put('leaf_double', -1.2, 16.8, -1.95); { const q = hall(1.2, 16.8), d = hall(14.35, -9.77); b.door('wat:front', 'leaf_double', q[0], q[1], Q + PI); b.add('leaf_steel', d[0], d[1], Q - PI / 2 - 2.0); }
    // light: five green pendants (each a lamp of its own: they come on one by one) and one over the board, dead until the breaker; till then a pilot lamp on the board, and a lantern
    for (const [i, z] of HOUSE.posts.entries()) { const x = i % 2 ? -3.4 : 3.6; put('wat_lamp', x, z, 0, 4.75); burn('wat:hall' + i, 'wat_lamp_glow', x, z, 0, 4.75); light('wat:hall' + i, x, 4.6, z, WARM, 2.6, 17, { group: 'mains', live: i === 2 ? .3 : 0 }); } put('wat_lamp', 0, -14.2, 0, 4.4); burn('wat:hall', 'wat_lamp_glow', 0, -14.2, 0, 4.4); light('wat:hall', 0, 4.2, -14, [1, .78, .48], 2.4, 12, { group: 'mains' }); burn('wat:hall', 'wat_hall_lit', 0, 0);
    light('wat:pilot', 1.68, 3.12, -15.6, [1, .30, .08], .8, 8.5, { group: 'wat', live: .35 }); burn('wat:pilot', 'wat_lamp_glow', 1.68, -15.6, 0, 3.12, .32); { const q = [6.7, 5.9]; put('floo_lantern', q[0], q[1], .5, .5); light('wat:lantern', q[0] - .3, 1.7, q[1], WARM, .55, 9, { group: 'wat', live: .5 }); burn('wat:lantern', 'floo_lantern_glow', q[0], q[1], .5, .5); }
    put('wat_lamp', 11, -11.4, 0, 2.8, .42); burn('wat:valves', 'wat_lamp_glow', 11, -11.4, 0, 2.8, .42); light('wat:valves', 11, 2.7, -11.4, [.78, .92, .74], 1.8, 10, { group: 'mains' });
    for (const [part, x, z, yaw, y, s] of [['stuff_chair', -5.6, 9.2, 1.9], ['stuff_chair_down', 4.6, -12.6, .8], ['litter', 3.6, 12, .4], ['litter_b', 3.2, -2, 2.2], ['drum', -6.3, -11.6, .2], ['stuff_crates', -5.7, -14.6, 1.6], ['litter', 8.6, -9.4, 1.4]]) put(part, x, z, yaw, y || 0, s || 1);
    // the tower: its lamp is seen from the whole quarter, whatever else goes out below
    b.add('wat_tower', ...TOWER, 0); b.lamp(TOWER[0], 24.4, TOWER[1], [1, .60, .22], 5, { id: 'wat:tower', group: 'street', reach: 40, power: 9 }); b.whileLit('wat:tower', 'wat_lamp_glow', TOWER[0], TOWER[1], 0, 2.2, 24);
    // the superintendent's office by the gate: a desk, a safe, a lamp that he meant to put out
    { const { x, z, yaw } = OFFICE, H = P.HOUSES.get('wat_office'), at = (u, v) => [x - u, z - v], l = H.lamps[0], q = at(l.x, l.z), d = H.doors[0]; b.add('wat_office', x, z, yaw); b.add('wat_office_in_a', x, z, yaw); b.whileLit('wat:office', 'wat_office_lit_a', x, z, yaw); b.lamp(q[0], l.y, q[1], [1, .66, .3], .5, { id: 'wat:office', group: 'house', reach: l.reach, power: l.power, house: [W.x + x, W.z + z, yaw, H.w / 2, H.d / 2] }); b.door('wat:office/0', d.leaf, ...at(d.x, d.z), yaw); b.strip('grass', x - 1.6, z, x + 1.6, z, 4.2, 0, .4, true); way(x + 2.35, z - 3, x + 2.35, -12, .8); b.loot('med', ...at(.4, 1.3)); }
    // lamps along the ways, every one of them the town's
    for (const [i, x, z, live] of [[0, -61.6, -18.4, 0], [1, -40, -17.8, .6], [2, -15.4, -18.6, 0], [3, -31.5, 7.4, 0], [4, 17.4, 9.4, .8], [5, 20.2, 50.6, 0], [6, -10.5, 27.6, 0]]) { const id = 'wat:lamp' + i; b.add('lamp_old', x, z, 0); b.lamp(x, 3.6, z, SODIUM, 1, { id, group: 'street', reach: 19, power: 2.4, live }); b.whileLit(id, 'lamp_old_glow', x, z, 0); }
    { const q = hall(14.55, -10.9), id = 'wat:side'; b.add('lamp_wall', q[0], q[1], Q + PI / 2, 1, 2.2); b.lamp(q[0], 2.55, q[1] + .5, SODIUM, .7, { id, group: 'street', reach: 11, power: .9, live: .8 }); b.whileLit(id, 'lamp_wall_glow', q[0], q[1], Q + PI / 2, 1, 2.2); }
    // what they left: spare mains in the grass, a pump that came too late, trees that nobody planted
    b.add('wat_pipes', -9, -30, .12); b.add('wat_pipes', -8.4, -36.4, -.2); b.add('stuff_crates', 25.6, -1.6, .2); b.add('pallet', 26.4, 1.2, 1.1); b.add('drum', 27.6, -4.4, 0); b.add('drum', 28.3, -5, 1); b.add('floo_pump', 28.4, 9, 1.9);
    for (const [x, z, s] of [[-57, 46, 1.1], [38, 45, 1], [-52, -42, .95]]) b.add('tree_willow', x, z, b.rand(0, 6), s); for (const [x, z] of [[-59, -30], [-58.4, 14], [14.4, 47.4], [-36, 48], [30.6, -24], [-16, -52], [36, 24]]) b.add('tree_poplar', x, z, b.rand(0, 6), b.rand(.85, 1.1));
    for (let i = 0; i < 30; i++) { const w = i % 2, s = w ? E : S, t = b.rand(12, 118), q = rim(s, t, 1.5), z = q[1], x = q[0]; if (w ? Math.abs(z + 14) < 5 : Math.abs(x - 24) < 5) continue; b.add(b.pick(['weeds', 'weeds', 'bush_a', 'hedge_wild']), x, z, w ? PI / 2 : 0, b.rand(.8, 1.15)); }
    for (let i = 0; i < 22; i++) { const x = b.rand(-56, -14), z = b.rand(-56, -20); if (Math.hypot(x + 30, z + 36) > 4) b.add('weeds', x, z, b.rand(0, 6), b.rand(.8, 1.3)); }
    for (const [x, z] of [[-46, -28], [-20, -24], [-18, -42], [22, -26], [32, -10], [31, 24], [-31.5, 45], [-56, 24], [-10.5, 25.8], [16, 34], [36, 4]]) b.grave(x, z); for (const q of [hall(4.2, 6), hall(-4.4, -8), hall(11, -10)]) b.grave(q[0], q[1]);
    b.loot('ammo', ...hall(8.4, -7.9)); b.loot(b.pick(['cells', 'med']), ...hall(-5.4, -12.6)); b.loot('cells', 30, -2); b.loot('ammo', -30.8, 25.8);
  } });
  return P;
});
