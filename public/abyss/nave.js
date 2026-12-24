// The Hollow: the Rib Cathedral, the four altars, and the forecourt round them (the land `nave`).
//
// The Heart hangs in a cage of ribs as in a church and as in a fist. Everything here looks to it: the stalls between the
// ribs, the kneeling dead, the low walls that lie round it in rings a quarter of a kilometre out. So whoever stands
// anywhere in this country knows which way it is, and sees it. Contract: docs/ABYSS.md. Shapes: scripts/abyss/build/nave.mjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { clamp, lerp, ease, hash, HEART, ALTARS, ARTERIES, BELFRIES } = P, TAU = Math.PI * 2, DEG = Math.PI / 180, RING = HEART.ring;

  /* ---------------------------------------------------------------- the cage: one set of numbers for its shape and its place */
  // Feet on the ring, in degrees from north, clockwise. They leave the four ways on the axes open and the arteries on the
  // diagonals. `at`: where along the spine (metres south) the rib is hung; none: broken off, only its stump stands.
  const RIBS = Object.freeze([
    [15.2, -28], [33, -21], [50.2, -14.5], [67.6, -8.2], [105, 8.2], [123.4, 14.5], [140.4, 20.5], [152.8], [165, 28.5],
    [195, 28], [214.8, 20], [233.2, 12], [254.5, 4], [285], [298, -9], [316, -16], [330.5, -22], [345, -29]
  ].map(([deg, at], i) => Object.freeze({ i, deg, a: deg * DEG, at, whole: at !== undefined })));
  // The spine passes overhead beside the column of the Heart's own vessels, bowed round it to the west.
  const spine = z => ({ x: -10.5 * Math.cos(clamp(z / 40, -1, 1) * Math.PI / 2), y: 80.5 - 10 * (z / 31) ** 2, z });
  // A rib's middle line: k 0 its foot, 1 its head on the spine. It swells out over the ring, rises past the spine and
  // comes down to it: a barrel, a pointed arch, a finger.
  function rib(r, k) {
    const fx = Math.sin(r.a), fz = -Math.cos(r.a), z = r.whole ? r.at : Math.sign(fz) * 14, s = spine(z), side = fx > 0 ? 1 : -1, hx = s.x + side * 1.9, hy = s.y - .3, n = 1 - k;
    const b0 = n * n * n, b1 = 3 * n * n * k, b2 = 3 * n * k * k, b3 = k * k * k, out = 48.5 + Math.sin(r.i * 2.4) * 1.6, far = 31 + Math.sin(r.i * 1.7) * 2;
    const px = lerp(fx * far, hx + side * 15, .5), pz = lerp(fz * far, z, .5);
    return { x: fx * RING * b0 + fx * out * b1 + px * b2 + hx * b3, y: 33 * b1 + (hy + 8 + Math.sin(r.i * 3.1)) * b2 + hy * b3, z: fz * RING * b0 + fz * out * b1 + pz * b2 + z * b3 };
  }
  P.CAGE = Object.freeze({ RIBS, rib, spine });
  P.ALTAR_BOWL = Object.freeze({ y: 1.8 });                                  // where the flame's foot stands over an altar's middle

  /* ---------------------------------------------------------------- parts */
  // The cage in four quarters and the spine (macro: seen from the whole core country), each round its own middle.
  const posts = (sx, sz, x, z) => RIBS.filter(r => r.whole && Math.sign(Math.sin(r.a)) === sx && Math.sign(-Math.cos(r.a)) === sz).map(r => { const p = rib(r, .018); return { x: p.x - x, z: p.z - z, r: 1.85, h: 9 }; });
  const CAGE = [['cage_ne', 14.26, -23.24, [45.5, 83.5, 34.5]], ['cage_se', 14.83, 22.1, [46.5, 83.5, 36]], ['cage_sw', -22.57, 21.2, [33.5, 83.5, 37.6]], ['cage_nw', -21.69, -23.66, [33, 83.5, 32.2]], ['cage_spine', -6.46, -2.07, [17, 91.5, 83.2]]];
  for (const [name, x, z, size] of CAGE) P.part(name, { size, solid: name === 'cage_spine' ? null : posts(Math.sign(x), Math.sign(z), x, z), far: 2600, macro: true });
  P.part('rib_root_a', { size: [6, 3.15, 5.6], solid: [{ z: -.35, r: 1.95, h: 1.7 }], far: 200 });
  P.part('rib_root_b', { size: [6, 2.9, 5.5], solid: [{ z: -.35, r: 1.95, h: 1.7 }], far: 200 });
  P.part('rib_stump_a', { size: [4.4, 11.4, 5.4], solid: [{ z: -.3, r: 1.95, h: 10 }], far: 300 });
  P.part('rib_stump_b', { size: [4.3, 6.5, 4.8], solid: [{ z: -.3, r: 1.95, h: 5 }], far: 260 });
  P.part('rib_fallen_a', { size: [12.9, 2.3, 5.9], solid: [{ x: -3.7, z: .1, yaw: .2, hx: 2.3, hz: 1.75, h: 2 }, { x: 0, z: .55, hx: 2, hz: 1.95, h: 2.1 }, { x: 3.7, z: .1, yaw: -.2, hx: 2.3, hz: 1.7, h: 2.1 }], far: 260 });
  P.part('rib_fallen_b', { size: [8.1, 2.45, 5.4], solid: [{ x: -1.7, z: -.1, hx: 1.9, hz: 1.9, h: 1.9 }, { x: 1.7, z: -.1, hx: 1.9, hz: 1.75, h: 2.3 }], far: 240 });
  P.part('vertebra_vast_a', { size: [5.5, 7, 5.2], solid: [{ z: .5, r: 1.8, h: 3.4 }, { z: -1.1, r: .9, h: 4.6 }], far: 280 });
  P.part('vertebra_vast_b', { size: [6.8, 6.2, 3.7], solid: [{ x: 1.4, r: 1.75, h: 3.1 }, { x: -1, r: 1.3, h: 3.4 }], far: 260 });
  P.part('kneeler_a', { size: [.85, 1.32, 1.4], solid: { r: .42, h: 1.15 }, far: 150 });
  P.part('kneeler_b', { size: [1.05, 1.68, 1.2], solid: { r: .42, h: 1.2 }, far: 160 });
  P.part('kneeler_c', { size: [.86, .66, 2], solid: [{ z: -.3, r: .42, h: .6 }, { z: .45, r: .3, h: .45 }], far: 110 });
  P.part('kneeler_d', { size: [.85, 1.14, 1.56], solid: { r: .44, h: 1 }, far: 140 });
  P.part('kneelers', { size: [4.55, 1.6, 1.65], solid: [{ x: -1.75, z: .1, r: .42, h: 1.15 }, { x: -.55, z: -.12, r: .44, h: 1 }, { x: .62, z: .06, r: .42, h: 1.1 }, { x: 1.8, z: -.05, r: .42, h: 1.2 }], far: 170 });
  P.part('choir_stall_a', { size: [3.65, 3.3, 1.3], solid: { z: -.05, hx: 1.76, hz: .52, h: 2.6 }, far: 170 });
  P.part('choir_stall_b', { size: [3.7, 3.3, 1.55], solid: { z: -.05, hx: 1.76, hz: .52, h: 1.3 }, far: 160 });
  P.part('bone_chandelier', { size: [5, 5.3, 4.8], far: 230, hangs: true });
  P.part('skin_curtain', { size: [9.1, 14.5, 1.2], far: 260, hangs: true });
  const ALTAR = [['altar_ash', [5.2, 2.2, 4.55]], ['altar_chains', [4.6, 1.9, 3.6]], ['altar_drowned', [4.6, 1.95, 3.6]], ['altar_whispers', [4.6, 3.95, 3.6]]];
  for (const [name, size] of ALTAR) P.part(name, { size, solid: { hx: name === 'altar_chains' ? 1.66 : 1.55, hz: 1.05, h: 1.45 }, far: 200 });
  P.part('altar_flame', { size: [.65, 1.62, .7], far: 240, shadow: false });
  P.part('nave_rose', { size: [15.8, .17, 15.8], far: 150, shadow: false });
  P.part('nave_drain', { size: [1, .1, 5], far: 70, shadow: false });
  P.part('nave_wall_a', { size: [4.2, 1.02, .73], solid: { hx: 2.1, hz: .33, h: 1 }, far: 190 });
  P.part('nave_wall_b', { size: [4.2, 1.14, 1.9], solid: [{ x: -1.1, hx: 1, hz: .33, h: .95 }, { x: 1, hx: 1.1, hz: .33, h: .55 }], far: 170 });
  P.part('stone_hand', { size: [1.3, 2.85, 1.6], solid: { z: -.15, r: .5, h: 1.9 }, far: 190 });

  /* ---------------------------------------------------------------- the Rib Cathedral */
  const at = (deg, r) => [Math.sin(deg * DEG) * r, -Math.cos(deg * DEG) * r], toward = (x, z) => Math.atan2(-x, -z);      // a thing's front to the Heart
  P.landmark({
    id: 'heart', name: 'The Rib Cathedral', x: 0, z: 0, r: 46,
    build(b) {
      const held = [], room = (x, z, r) => held.every(h => (h[0] - x) ** 2 + (h[1] - z) ** 2 > (h[2] + r) ** 2), hold = (x, z, r) => held.push([x, z, r]);
      const put = (name, x, z, yaw, s, r, y = 0) => { if (!room(x, z, r)) return false; hold(x, z, r); b.add(name, x, z, yaw, s, y); return true; };
      const ring = (ch, r, half, v, soft, set) => { const n = Math.ceil(r * TAU / 4); for (let k = 0; k < n; k++) { const [x0, z0] = at(k * 360 / n, r), [x1, z1] = at((k + 1) * 360 / n, r); b.strip(ch, x0, z0, x1, z1, half, v, soft, set); } };
      // the floor: flags, two rings and the rays of the ribs laid in bone, black gutters to the eye in the middle
      b.paint('flags', 0, 0, 54, 1, .2);
      for (const [r, half] of [[21.6, 1.5], [31, 2]]) { ring('flags', r, half, 0, .7, true); ring('bone', r, half + .3, 1, .8); }
      for (const r of RIBS) { const [x0, z0] = at(r.deg, 22.6), [x1, z1] = at(r.deg, 45), [x2, z2] = at(r.deg, 33); b.strip('flags', x0, z0, x1, z1, 1, 0, .7, true); b.strip('bone', x0, z0, x1, z1, 1.2, .95, .8); b.paint('flags', x2, z2, 4.6, .1, .5, true); b.paint('wax', x2, z2, 4.4, .85, .5); }
      for (const A of ARTERIES) for (let s = 23; s < 48; s += 4) { const q = A.at(s); b.paint('flags', q.x, q.z, 4.6, 0, .5, true); b.paint('skin', q.x, q.z, 5.2, 1, .5); }
      b.paint('wet', 0, 0, 9.5, .72, .4);
      for (let k = 0; k < 8; k++) { const deg = 22.5 + k * 45, [x0, z0] = at(deg, 7), [x1, z1] = at(deg, 28); b.strip('wet', x0, z0, x1, z1, 1.5, .62, .8); for (let j = 0; j < 4; j++) { const [x, z] = at(deg, 10.5 + j * 5); b.add('nave_drain', x, z, Math.atan2(x, z) + (j & 1 ? Math.PI : 0)); } }
      b.add('nave_rose', 0, 0);

      for (const [name, x, z] of CAGE) b.add(name, x, z);
      hold(0, 0, 8.4); for (const A of ARTERIES) for (let s = 22; s < 47; s += 3) { const q = A.at(s); hold(q.x, q.z, 3.6); }
      for (let r = 9; r < 47; r += 3) for (const [x, z] of [[0, r], [0, -r], [r, 0], [-r, 0]]) hold(x, z, 5);              // the four ways
      for (const [i, A] of ALTARS.entries()) {
        b.add(ALTAR[i][0], A.x, A.z, Math.atan2(A.x, A.z)); hold(A.x, A.z, 5.3);
        b.lamp(A.x, P.ALTAR_BOWL.y + .9, A.z, 0, 1.4, { id: 'altar' + i, reach: 14, power: 1.4 });
      }

      // the ribs' feet, candles banked against them; two are stumps, their shafts lie where they fell
      for (const r of RIBS) {
        const [x, z] = at(r.deg, RING), yaw = toward(x, z); b.add(r.i % 2 ? 'rib_root_b' : 'rib_root_a', x, z, yaw); hold(x, z, 2.7);
        if (!r.whole) b.add(r.i === 7 ? 'rib_stump_a' : 'rib_stump_b', x, z, yaw);
      }
      put('rib_fallen_a', 10.2, 21.6, .36, 1, 4.6); put('rib_fallen_b', -21.2, -8, 1.02, 1, 3.4); put('rib_fallen_b', 17.4, 40.6, -.5, 1.05, 3.6);
      put('vertebra_vast_b', -40.6, -13.6, 2.2, .82, 2.8); put('vertebra_vast_a', 28, 36, 2.6, .75, 2.4);
      for (const [x, z, y] of [[7.3, 22.5, 1.95], [12.6, 21.2, 2], [-21.7, -7.2, 1.8]]) b.add('candles_many', x, z, x, .9, y);

      // the stalls between the feet, and old skin hung behind them
      for (const [deg, two] of [[24.2, 1], [41.6, 0], [114, 1], [146.6, 0], [205, 1], [243.8, 1], [323.2, 1], [337.8, 0]]) for (const q of two ? [-3.75, 3.75] : [0]) { const [x, z] = at(deg + q, 29.6); put((deg + q | 0) % 3 === 0 ? 'choir_stall_b' : 'choir_stall_a', x, z, toward(x, z) + b.rand(-.05, .05), 1, 1.75); }
      const high = (r, y) => { let k = .1; while (rib(r, k).y < y) k += .01; return rib(r, k); };
      for (const [i, y] of [[1, 24], [4, 21], [9, 25.5], [11, 23], [15, 24.5]]) { const p = high(RIBS[i], y), q = high(RIBS[i + 1], y), x = (p.x + q.x) / 2, z = (p.z + q.z) / 2; b.add('skin_curtain', x, z, Math.atan2(p.z - q.z, q.x - p.x), Math.hypot(p.x - q.x, p.z - q.z) / 8.8, y); }
      // chandeliers, each on its chain from the rib it hangs under
      for (const [i, r, y] of [[1, 25, 18.5], [3, 26, 14.5], [4, 25, 19.5], [6, 25.5, 15.5], [10, 25, 14.5], [12, 25.5, 19], [16, 24.5, 15]]) {
        let k = .5; while (k < .98 && Math.hypot(rib(RIBS[i], k).x, rib(RIBS[i], k).z) > r) k += .005; const p = rib(RIBS[i], k), l = p.y - .8 - y;
        b.add('bone_chandelier', p.x, p.z, i, 1.05, y); b.add('chain_long', p.x, p.z, 0, l / 40, y - .1); b.lamp(p.x, 5.4, p.z, 0, 1.6, { reach: 16, power: 2 });
      }

      // two lamps of bone at every way in
      for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (const q of [-1, 1]) { const X = x * 30.4 + z * q * 6.6, Z = z * 30.4 + x * q * 6.6; if (room(X, Z, .6)) { b.add('bone_lamp', X, Z, toward(X, Z)); hold(X, Z, .8); } }
      // candles: on the ribs' own feet, in banks beside them, in drifts that spill inward and out, a few by the altars
      for (const r of RIBS) {
        const [x, z] = at(r.deg, RING - 3.4), side = r.i % 2 ? 1 : -1;
        for (const q of [-1, 1]) { const [u, v] = at(r.deg + q * 3.1, RING - (q === side ? 3 : 2.3)); b.add('candles_many', u, v, r.i + q, b.rand(.9, 1.2)); }
        b.add('candles_few', x, z, r.i, 1.3); if (r.i % 3 !== 2) b.lamp(x, 1.3, z, 0, 1, { reach: 10, power: 1.1 });
        for (const q of [side, -side]) { const [u, v] = at(r.deg + q * 6.1, 32.4); if (put('candle_bank', u, v, toward(u, v) + q * .35, 1, 1.15)) break; }
        for (const [q, d, big] of [[side * 2.6, 28.4, 1], [-side * 3.6, 30, 0], [side * 4, 38.6, 1], [-side * 2, 41.5, 0]]) { const [u, v] = at(r.deg + q, d); if (room(u, v, big ? 1.5 : .5) && b.chance(.8)) { b.add(big ? 'candle_drift' : 'candles_many', u, v, b.rand(0, TAU), big ? b.rand(.75, 1) : b.rand(.9, 1.3)); hold(u, v, big ? 1.1 : .6); } }
      }
      for (const A of ALTARS) for (let k = 0; k < 6; k++) { const a = A.id + k * 1.05 + b.rand(-.2, .2), d = b.rand(2.5, 3), x = A.x + Math.sin(a) * d, z = A.z + Math.cos(a) * d; if (Math.hypot(x, z) > 9.6) b.add('candles_few', x, z, a, b.rand(.9, 1.4)); }     // (small ones: one walks round an altar)

      // those who came to kneel: two broken circles within the ring, one without
      const POSE = ['kneeler_a', 'kneeler_d', 'kneeler_a', 'kneeler_b', 'kneeler_c', 'kneeler_d'];
      for (const [r, step, keep] of [[19.6, 6.2, .7], [25.6, 4.6, .62], [40.5, 3.4, .5], [43.4, 3.2, .42]]) for (let deg = b.rand(0, step); deg < 360; deg += step * b.rand(.85, 1.2)) {
        const [x, z] = at(deg, r + b.rand(-.7, .7)); if (!b.chance(keep)) continue; put(b.pick(POSE), x, z, toward(x, z) + b.rand(-.22, .22), b.rand(.94, 1.08), .95);
      }
      for (let k = 0; k < 14; k++) { const [x, z] = at(b.rand(0, 360), b.rand(37, 45)); put(k % 3 === 0 ? 'skull_heap' : k % 3 === 1 ? 'bone_heap' : 'bones_loose', x, z, b.rand(0, TAU), b.rand(.8, 1.1), 1.3); }
      // whoever stands here is not safe from below: they come up round the ring and in the ways
      for (let k = 0; k < 40; k++) { const [x, z] = at(k * 9 + b.rand(-3, 3), k % 4 === 0 ? b.rand(23, 24.6) : b.rand(36.6, 45)); if (held.every(h => h[2] > 4.9 || (h[0] - x) ** 2 + (h[1] - z) ** 2 > (h[2] + .5) ** 2)) b.grave(x, z); }
    }
  });

  /* ---------------------------------------------------------------- the forecourt */
  // A paved plain that looks to the Heart from every side. Low walls lie round it in rings, the kneeling dead in ranks
  // between them, candles thicken inward: all of it placed by the angle and the distance from the Heart, so that every ring
  // runs on from block to block. Each of the six blocks has its own scene; the four round the ring foretell the belfry
  // that lies beyond them. Nothing stands over five metres but at the rim: this is a stage.
  const RINGS = [57, 75, 95, 118, 144, 172, 203, 236, 270], BLOCK = P.BLOCK;
  // Metres to the nearest artery's line, a way toward its belfry that stays open on both sides.
  const VEINS = ARTERIES.map(A => Array.from({ length: 300 }, (_, r) => A.at(clamp(r, A.from, A.to)))), vein = (x, z, r) => { let d = 1e9; for (const V of VEINS) { const q = V[Math.round(r)], e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < d) d = e; } return Math.sqrt(d); };
  function court(b) {
    const X = b.x0, Z = b.z0, inside = (x, z, m = 0) => x >= X + m && x < X + BLOCK - m && z >= Z + m && z < Z + BLOCK - m, look = (x, z) => Math.atan2(-x, -z);
    // world coordinates in, and only what stands on this block
    const put = (name, x, z, yaw, s = 1, y = 0) => inside(x, z) && b.put(name, x - X, z - Z, yaw, s, y), add = (name, x, z, yaw, s = 1, y = 0) => { if (inside(x, z)) b.add(name, x - X, z - Z, yaw, s, y); };
    const lamp = (x, y, z, reach, power) => { if (inside(x, z)) b.lamp(x - X, y, z - Z, 0, 1, { reach, power }); }, paint = (ch, x, z, r, v, soft, set) => { if (inside(x, z, -r)) b.paint(ch, x - X, z - Z, r, v, soft, set); };
    // every place on a circle round the Heart that lies on this block, `step` metres apart
    const mid = Math.atan2(X + BLOCK / 2, -Z - BLOCK / 2), round = (r, step, fn) => { const n = Math.round(TAU * r / step), half = Math.ceil(n / 7); for (let j = Math.round(mid / TAU * n) - half, e = j + half * 2; j <= e; j++) { const k = (j + n) % n, a = k / n * TAU, x = Math.sin(a) * r, z = -Math.cos(a) * r; if (inside(x, z)) fn(x, z, k, a); } };
    // ground a scene keeps for itself: no wall and no rank of the rings runs through it
    const own = [], keep = (x, z, r) => { own.push(x, z, r); }, free = (x, z) => { for (let k = 0; k < own.length; k += 3) if ((own[k] - x) ** 2 + (own[k + 1] - z) ** 2 < own[k + 2] ** 2) return false; return true; };
    return { b, X, Z, inside, look, put, add, lamp, paint, round, keep, free };
  }
  const POSES = ['kneeler_a', 'kneeler_d', 'kneeler_a', 'kneeler_b', 'kneeler_c'];
  // The rings of wall: four lengths and a gap one drives through, here and there broken down; open at the road and the arteries.
  function walls({ b, look, round, add, free, X, Z }, keep = .8, from = 0, to = 300) {
    RINGS.forEach((r, i) => { if (r < from || r > to) return; round(r, 4.28, (x, z, k) => {
      const run = Math.floor((k + i * 3) / 6), j = (k + i * 3) % 6; if (j > 3 || hash(run, i, 611, 5) > keep || Math.abs(x) < 10 || !free(x, z) || vein(x, z, r) < 9 || !b.free(x - X, z - Z, 1.9)) return;
      const h = hash(k, i, 613, 5); add(h < .2 ? 'nave_wall_b' : h < .3 ? 'skull_wall_low' : 'nave_wall_a', x, z, look(x, z) + (h > .6 ? Math.PI : 0) + (h - .5) * .03); b.reserve(x - X, z - Z, 1.3);
      if (j === (run & 3) && h > .35) add('candles_few', x + (h - .5), z, h * 6, 1, 1);
    }); });
  }
  // Ranks of the kneeling between the rings, `keep(x, z, r)` the share of places taken.
  function ranks({ b, look, round, put, free }, keep, list = RINGS) {
    list.forEach((r, i) => { for (const d of [6.5, 11.5]) round(r + d, 6.4, (x, z) => { const k = keep(x, z, r + d); if (k > 0 && b.chance(k) && free(x, z) && vein(x, z, r) > 7) b.chance(.62) ? put('kneelers', x, z, look(x, z) + b.rand(-.06, .06), b.rand(.95, 1.05)) : put(b.pick(POSES), x + b.rand(-1, 1), z + b.rand(-1, 1), look(x, z) + b.rand(-.25, .25), b.rand(.92, 1.1)); }); });
  }
  // Candle drifts, thicker toward the Heart. The nearest to it burn brightest.
  function drifts({ b, X, Z, put, lamp, paint, look }, n, lamps) {
    for (let k = 0, lit = 0; k < n; k++) {
      const x = X + b.rand(4, 124), z = Z + b.rand(4, 124), r = Math.hypot(x, z); if (!b.chance(Math.exp(-(r - 46) / 85))) continue;
      const big = b.chance(.55); if (!put(big ? 'candle_drift' : 'candle_bank', x, z, big ? b.rand(0, TAU) : look(x, z), b.rand(.85, 1.1))) continue;
      paint('wax', x, z, big ? 4.4 : 2.6, .8, .6); for (let j = 0; j < 3; j++) put('candles_many', x + b.rand(-4.5, 4.5), z + b.rand(-4.5, 4.5), j, b.rand(.8, 1.2)); if (lit++ < lamps) lamp(x, 1.2, z, big ? 9 : 8, 1);
    }
  }
  function graves({ b, X, Z }, n) { for (let k = 0; k < n; k++) { const x = b.rand(6, 122), z = b.rand(6, 122); if (Math.hypot(x + X, z + Z) > 47 && b.roadGap(x, z) > 1) b.grave(x, z); } }
  // The pavement gives way in places: trodden bone, bare rock, and near the Heart living skin that has grown over it.
  function worn({ b, X, Z }) { for (let k = 0; k < 11; k++) { const x = b.rand(0, 128), z = b.rand(0, 128), r = b.rand(5, 13), near = Math.hypot(x + X, z + Z) < 84; b.paint('flags', x, z, r, near ? .1 : b.rand(0, .35), .9, true); if (near || k % 3) b.paint(near ? 'skin' : 'bone', x, z, r * .9, .85, .9); } }
  const crumbs = ({ b, X, Z, put }, n) => { for (let k = 0; k < n; k++) put(b.pick(['bones_loose', 'bones_loose', 'bone_heap', 'skull_heap']), X + b.rand(3, 125), Z + b.rand(3, 125), b.rand(0, TAU), b.rand(.8, 1.2)); };
  // A hand of stone out of the floor, open to the Heart, candles in its palm.
  const hand = (c, x, z, s, turn = 0) => { const yaw = c.look(x, z) + turn; if (!c.put('stone_hand', x, z, yaw, s)) return false; c.add('candles_few', x + Math.sin(yaw) * .2 * s, z + Math.cos(yaw) * .2 * s, s, .95 * s, 1.8 * s); return true; };

  const SCENES = {
    // Toward the Belfry of Ash: a court of cinders, six braziers round the one who tends them, the pavement black.
    ash(c) {
      const { b, put, add, lamp, paint, look } = c, x = -58, z = -98;
      c.keep(x, z, 16.5); paint('ash', x, z, 19, 1, .5); paint('flags', x, z, 15, 0, .6, true); paint('ash', -104, -92, 24, .9, .7); paint('ash', -98, -34, 15, .8, .7);
      put('statue_hood_a', x, z, look(x, z), 1.25); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + .3, u = x + Math.sin(a) * 9, v = z + Math.cos(a) * 9; put('brazier', u, v, a, 1.35); if (k % 2 === 0) lamp(u, 1.9, v, 13, 1.3); for (let j = -1; j < 2; j += 2) put(b.pick(POSES), x + Math.sin(a + j * .3) * 12.5, z + Math.cos(a + j * .3) * 12.5, Math.atan2(-Math.sin(a + j * .3), -Math.cos(a + j * .3)), 1); }
      put('vertebra_vast_b', -106, -46, .7, 1.05); put('brazier', -101.5, -42, 0, 1.2); lamp(-101.5, 1.8, -42, 12, 1.2); hand(c, -27, -66, 1.15);
      for (const [u, v] of [[-121, -118], [-116, -108], [-123, -72]]) put('stalagmite_a', u, v, u, 1.2); add('wax_figure_a', -88.4, -112, 2.4);
      walls(c, .72); ranks(c, (u, v, r) => .5 * Math.exp(-(r - 50) / 60)); drifts(c, 40, 5); worn(c); crumbs(c, 12); graves(c, 12);
    },
    // Toward the Belfry of Chains: ranks behind rails, cages come down among them, a gibbet and a chain at the rim.
    chains(c) {
      const { b, put, add, lamp, paint, look, round } = c;
      paint('ash', 84, -84, 18, .45, .8);
      for (const r of [84, 108]) round(r, 3.3, (x, z, k, a) => { if (a > .42 && a < 1.42 && k % 7 < 5) put('iron_rail', x, z, look(x, z)); });
      ranks(c, (x, z, r) => { const a = Math.atan2(x, -z); return a > .42 && a < 1.42 ? .8 : .25; }, [80, 104]);
      put('cage_fallen', 60, -76, .8, 1.15); put('cage_fallen', 96, -30, 2.3, 1); put('gibbet', 112, -112, -2.4, 1); put('gibbet', 121, -58, -1.9, 1.1); put('gibbet', 62, -121, 2.9, 1);
      add('chain_long', 104, -98, 0, 1, 1.2); add('chain_long', 117, -84, 1, 1, .3); add('chain_long', 77, -114, 2, 1, 2.2);
      if (hand(c, 78, -78, 1.9)) { lamp(78, 3.9, -78, 13, 1.5); put('candle_drift', 78 + 2.4, -78 + 3, 1, .9); put('candle_bank', 74.4, -76.4, look(74, -76), 1); }
      hand(c, 24, -62, 1.05, .3); put('candle_tall', 58, -73, 0, 1.1); walls(c, .5, 60); drifts(c, 34, 5); worn(c); crumbs(c, 10); graves(c, 12);
    },
    // Toward the Drowned Belfry: standing blood, stone hands come up through it with lights in them, a causeway of ribs.
    blood(c) {
      const { b, put, add, lamp, paint, look } = c;
      for (const [x, z, r] of [[34, 88, 17], [52, 98, 13], [24, 104, 11], [98, 28, 14], [112, 38, 10]]) { paint('flags', x, z, r + 3, 0, .5, true); paint('wet', x, z, r + 2, 1, .45); c.keep(x, z, r * .8); }
      [[30, 84, 1.5, -.2], [40, 92, 1.05, .5], [25, 95, .8, .2], [47, 101, 1.25, -.5], [35, 103, .9, .9], [55, 92, .75, 0], [96, 24, 1.3, .3], [105, 33, .85, -.4], [92, 34, .7, .6]].forEach(([x, z, s, t], k) => { if (hand(c, x, z, s, t) && k % 3 === 0) lamp(x, 1.8 * s + .8, z, 11, 1.2); });
      for (let k = 0; k < 6; k++) add('bone_walk', 62 - k * 3.6, 84 + k * 3.1, .86, 1, .02); for (const [x, z] of [[20, 80], [58, 107], [84, 22], [110, 22]]) put('clot', x, z, x, b.rand(.8, 1.2));
      for (const [x, z] of [[45, 83], [18, 98], [88, 41]]) if (put('candle_bank', x, z, look(x, z), 1)) lamp(x, 1.2, z, 8, 1);
      put('body_wrapped', 43, 84.6, 1); put('vertebra_vast_a', 104, 92, 2.4, .95); put('candle_bank', 101, 88, look(101, 88), 1); lamp(101, 1.4, 88, 9, 1.1);
      walls(c, .72); ranks(c, (x, z, r) => .42 * Math.exp(-(r - 50) / 70)); drifts(c, 36, 4); worn(c); crumbs(c, 10); graves(c, 12);
    },
    // Toward the Belfry of Whispers: a choir in the open, its singers wrapped where they stand, web over the pavement.
    choir(c) {
      const { b, put, add, lamp, paint, look } = c, x = -78, z = 30;
      c.keep(x, z, 15); paint('flags', x, z, 12, .2, .6, true); paint('bone', x, z, 13, .8, .6); paint('wax', x + 4, z - 1, 7, .8, .7);
      for (let k = -3; k <= 3; k++) { const a = Math.atan2(x, z) + k * .33, u = x + Math.sin(a) * 9.6, v = z + Math.cos(a) * 9.6, yaw = Math.atan2(-Math.sin(a), -Math.cos(a)); put(k === 2 ? 'choir_stall_b' : 'choir_stall_a', u, v, yaw, 1.05); if (k % 2) put('candle_tall', x + Math.sin(a) * 7.2, z + Math.cos(a) * 7.2, a, 1); }
      put('candle_drift', x + 1.5, z - .6, .6, 1); lamp(x + 1, 1.7, z, 14, 1.7);
      for (let k = 0; k < 15; k++) { const u = x + b.rand(-24, 22), v = z + b.rand(-16, 32); if (Math.hypot(u - x, v - z) > 12) put('cocoon_stood', u, v, b.rand(0, TAU), b.rand(.9, 1.15)); }
      for (const [u, v] of [[-92, 44], [-66, 48], [-102, 22], [-84, 60], [-112, 52]]) if (b.free(u - c.X, v - c.Z, 1)) add('silk_floor', u, v, u, 1.3); for (const [u, v, t] of [[-108, 38, 1.1], [-119, 60, .7], [-98, 68, 2.4]]) put('silk_sheet', u, v, t, .9);
      hand(c, -28, 66, 1.2, -.3); put('vertebra_vast_a', -30, 104, .5, .85); put('candle_bank', -27, 100, look(-27, 100), 1); lamp(-27, 1.3, 100, 9, 1);
      walls(c, .7); ranks(c, (u, v, r) => .42 * Math.exp(-(r - 50) / 70)); drifts(c, 34, 4); worn(c); crumbs(c, 10); graves(c, 12);
    },
    // The north, west of the road: a length of the beast's own spine lies where it fell, candles in its joints.
    spine(c) {
      const { b, put, add, lamp, paint, look } = c;
      for (let k = 0; k < 9; k++) {
        const u = k / 8, x = lerp(-112, -30, u) + Math.sin(u * 3) * 6, z = lerp(-238, -152, u) - Math.sin(u * Math.PI) * 17, yaw = Math.atan2(82 + Math.cos(u * 3) * 18, 86 - Math.cos(u * Math.PI) * 53), down = hash(k, 3, 617, 5) < .42; paint('bone', x, z, 8, .8, .7);
        put(down ? 'vertebra_vast_b' : 'vertebra_vast_a', x, z, yaw + (hash(k, 5, 617, 5) - .5) * .7, .82 + .34 * Math.sin(u * Math.PI)); const X = x + Math.cos(yaw) * 4, V = z - Math.sin(yaw) * 4; if (k % 2 === 0 && put('candle_bank', X, V, look(X, V), 1)) lamp(X, 1.4, V, 10, 1.2); else put('candles_many', X, V, k, 1.2);
      }
      put('rib_great', -119, -188, .4, .8); put('rib_great', -108, -247, 1.2, .7); put('statue_hood_b', -22, -196, look(-22, -196), 1.3); put('candle_bank', -22, -193.4, look(-22, -193), 1); lamp(-22, 1.3, -192.6, 9, 1.1); hand(c, -64, -142, 1.6, .2);
      put('kneeler_a', -17, -223, Math.PI + look(-17, -223), 1);              // (one of them looks the other way)
      walls(c, .6); ranks(c, (x, z, r) => { const d = Math.abs((x + 112) * .72 - (z + 238) * .69); return d < 13 ? 0 : x > -60 ? .34 : .16; }); drifts(c, 46, 4); worn(c); crumbs(c, 14); graves(c, 14);
    },
    // The north, east of the road: the great congregation, rank behind rank with an aisle through it, and the one who led it.
    host(c) {
      const { b, put, lamp, paint, look } = c, mid = .4, aisle = r => [Math.sin(mid) * r, -Math.cos(mid) * r];
      for (let r = 146; r < 232; r += 5.4) { const n = Math.round(TAU * r / 5.6); for (let k = 0; k < n; k++) { const a = (k + (r % 2) * .5) / n * TAU, off = (a - mid) * r; if (Math.abs(off) < 4.2 || Math.abs(off) > 37 - (r - 146) * .1 || b.rnd() > .86 - (r - 146) * .0036) continue; put('kneelers', Math.sin(a) * r, -Math.cos(a) * r, look(Math.sin(a) * r, -Math.cos(a) * r), b.rand(.96, 1.06)); } }
      const [x, z] = aisle(139); c.keep(x, z, 13); paint('wax', x, z, 9, .9, .6); put('statue_hood_a', x, z, look(x, z), 1.7); for (const q of [-1, 1]) { const u = x + Math.cos(mid) * q * 5, v = z + Math.sin(mid) * q * 5; put('brazier', u, v, 0, 1.4); lamp(u, 2, v, 15, 1.4); put('candle_drift', x + Math.cos(mid) * q * 9.5, z + Math.sin(mid) * q * 9.5, q, 1); }
      for (let r = 152; r < 230; r += 13) for (const q of [-1, 1]) { const [u, v] = aisle(r), X = u + Math.cos(mid) * q * 3.1, V = v + Math.sin(mid) * q * 3.1; put('candle_tall', X, V, 0, 1.1); if (q > 0 && (r - 152) % 26 === 0) lamp(X, 2, V, 9, 1); }
      const [s, t] = aisle(224); b.strip('bone', s - c.X, t - c.Z, x - c.X, z - c.Z, 2.6, .9, .6); put('kneeler_b', s, t, look(s, t), 1); hand(c, 110, -146, 1.7, -.2); lamp(110, 3.6, -146, 11, 1.2); hand(c, 18, -148, 1.1, .2);
      put('rib_great', 118, -236, 3.4, .8); put('column_stump', 120, -168, 1, 1.2); put('column_stump', 114, -204, 2, 1); walls(c, .42, 230); walls(c, .5, 0, 140); drifts(c, 40, 3); worn(c); crumbs(c, 8); graves(c, 16);
    }
  };
  const PLAN = { '-1,-1': 'ash', '0,-1': 'chains', '0,0': 'blood', '-1,0': 'choir', '-1,-2': 'spine', '0,-2': 'host' };
  P.land('nave', {
    name: 'The Forecourt', ground: { flags: .68, bone: .25, silt: .25, wet: .12, wax: .06 },
    make(b) { SCENES[PLAN[b.bx + ',' + b.bz] || 'spine'](court(b)); }
  });
  return P;
});
