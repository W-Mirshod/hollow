// The Hollow: the country of The Hollow Heart, a realm of its own on the engine of the plain (public/plain/world.js).
// Every coordinate of the level is decided here and nowhere else: where the lands lie, the roads, the Climb's line, the
// Heart, its arteries, the belfries, the way out. Pure numbers, no three.js. Design: docs/ABYSS.md.
//
// Metres, x east, z south (north is -z), the Heart at (0, 0). window.HollowAbyss is this realm: P.part, P.land,
// P.landmark, P.fixed, P.world(seed) as on the plain, and the names at the bottom of this file.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../plain/world.js'));
  else root.HollowAbyss = factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  const MIN = { x: -5120, z: -1024 }, MAX = { x: 5120, z: 9216 };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };

  /* ---------------------------------------------------------------- the story's places */
  const HEART = Object.freeze({ x: 0, z: 0, ring: 34, y: 30 });            // the ribs stand on the ring; y: the Heart's middle
  const START = Object.freeze({ x: 0, z: 352, yaw: 0 });
  const DOOR = Object.freeze({ x: 0, z: 326, half: 2.6 });                 // the Narthex's bronze door, facing north
  const STAIR = Object.freeze({ x: 0, z: -700, half: 4 });                 // the foot of the last stair, in the cleft of the Climb
  const BELFRIES = Object.freeze([
    { id: 'ash', name: 'Belfry of Ash', x: -232, z: -176, r: 26 },
    { id: 'chains', name: 'Belfry of Chains', x: 244, z: -150, r: 24 },
    { id: 'drowned', name: 'Drowned Belfry', x: 218, z: 196, r: 34 },
    { id: 'whispers', name: 'Belfry of Whispers', x: -206, z: 214, r: 26 }
  ].map(Object.freeze));
  // The altars stand between the Heart and each belfry, 15 m out, in the belfries' order.
  const ALTARS = Object.freeze([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => Object.freeze({ id: i, x: a * 10.6, z: b * 10.6 })));

  // The arteries, Heart to belfry: at(s) for s metres along gives { x, y, z, r }: the middle of the vessel and its radius. It
  // lies half sunk in the ground and rises in arches one walks and drives under (9 m wide, over 5 m high) at `arches`.
  const ARTERIES = Object.freeze(BELFRIES.map((B, k) => {
    const far = Math.hypot(B.x, B.z), ux = B.x / far, uz = B.z / far, from = 24, to = far - 7, side = k % 2 ? 1 : -1, arches = Object.freeze([46, 92, 140, 190, 238].map((a, i) => a + ((k * 7 + i * 5) % 9) - 4).filter(a => a < to - 20));
    const at = s => {
      const t = (s - from) / (to - from), sway = side * Math.sin(ease(t) * Math.PI * 2.2) * 13 * Math.sin(Math.PI * clamp(t, 0, 1)); let up = 0;
      for (const a of arches) { const d = Math.abs(s - a) / 14; if (d < 1) up = Math.max(up, Math.cos(d * Math.PI / 2) ** 2); }
      return { x: ux * s - uz * sway, z: uz * s + ux * sway, y: .7 + up * 9.4, r: 2.5 - .7 * clamp(t, 0, 1) - up * .25 };
    };
    return Object.freeze({ id: B.id, index: k, from, to, arches, at });
  }));

  /* ---------------------------------------------------------------- the Climb: where the country ends */
  // A square with great round corners, its line swinging in and out by some tens of metres; straight before the Stair.
  const MIDDLE = 4096, HX = 5010, HZ = MIDDLE - STAIR.z, ROUND = 2300;
  const swing = a => Math.sin(a * 13 + 1.3) * 24 + Math.sin(a * 29 + .4) * 15 + Math.sin(a * 61 + 2) * 7;
  // Metres from (x, z) to the foot of the Climb: positive inside, negative in the rock.
  function edge(x, z) {
    const dx = Math.abs(x) - HX + ROUND, dz = Math.abs(z - MIDDLE) - HZ + ROUND, d = -(Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - ROUND);
    if (d > 260) return d - 46;
    const calm = z < 0 ? ease((Math.abs(x) - 60) / 240) : 1;
    return d - (46 + swing(Math.atan2(x, MIDDLE - z))) * calm;
  }

  /* ---------------------------------------------------------------- the lands */
  // The story's ten, by hand: every belfry in its own country, the run north through canyon and teeth.
  const NEAR = [
    [0, -10, 'nave', 78], [-24, 225, 'skulls', 92], [0, 430, 'skulls', 40],
    [-285, -215, 'wax', 86], [285, -180, 'chains', 122], [262, 222, 'marsh', 146], [-275, 270, 'silk', 88],
    [-12, -350, 'organ', 104], [0, -590, 'teeth', 96], [-330, -560, 'silk', 60], [350, -540, 'roots', 60],
    [560, 40, 'roots', 70], [-560, 20, 'churches', 80], [20, 700, 'broods', 90], [-420, 640, 'wax', 60], [470, 660, 'churches', 70]
  ];
  // The rest of the hundred square kilometres: one land about every 1.1 km, no two alike side by side.
  const LETTERS = { S: 'skulls', W: 'wax', M: 'marsh', R: 'roots', C: 'churches', O: 'organ', T: 'teeth', K: 'silk', H: 'chains', B: 'broods' };
  const ROWS = [
    // x: -4400 -3300 -2200 -1100   0   1100 2200 3300 4400        z
    /* */ 'R', 'T', 'S', 'O', '', 'B', 'W', 'K', 'H',            // -150
    /* */ 'O', 'C', 'B', 'M', '', 'S', 'T', 'R', 'M',            //  950
    /* */ 'W', 'K', 'R', 'T', 'S', 'K', 'C', 'O', 'B',           // 2050
    /* */ 'S', 'H', 'M', 'C', 'W', 'O', 'M', 'H', 'S',           // 3150
    /* */ 'T', 'B', 'O', 'K', 'R', 'H', 'B', 'W', 'C',           // 4250
    /* */ 'R', 'W', 'S', 'H', 'T', 'C', 'S', 'K', 'R',           // 5350
    /* */ 'M', 'C', 'T', 'B', 'M', 'W', 'O', 'T', 'H',           // 6450
    /* */ 'K', 'O', 'H', 'R', 'S', 'K', 'R', 'B', 'W',           // 7550
    /* */ 'S', 'B', 'W', 'C', 'O', 'T', 'H', 'M', 'C'            // 8650
  ];
  const REGIONS = NEAR.slice();
  ROWS.forEach((l, i) => {
    if (!l) return; const c = i % 9, r = Math.floor(i / 9), n = Math.sin(i * 127.1) * 43758.5453, m = Math.sin(i * 311.7) * 24634.6345;
    REGIONS.push([Math.round(-4400 + c * 1100 + (n - Math.floor(n) - .5) * 420), Math.round(-150 + r * 1100 + (m - Math.floor(m) - .5) * 420), LETTERS[l], 40]);
  });

  /* ---------------------------------------------------------------- the realm */
  const P = E.realm({
    id: 'abyss', min: MIN, max: MAX, regions: REGIONS, warp: .6, ceiling: 70,
    edge: { depth: edge, wall: 2 }, gates: [{ id: 'stair', x: STAIR.x, z: STAIR.z, half: STAIR.half, inX: 0, inZ: 1, deep: 46, tall: 34 }],
    // The fog of the hall lets 5 % through at 300 metres, so nothing is drawn as far or as fine as on the open plain.
    tiers: {
      high: { range: .85, lod: [7, 19], view: 350, slip: 2, most: 3.6e5, speck: 3 },
      medium: { range: .72, lod: [5.5, 15], view: 320, slip: 3, most: 2.6e5, speck: 3.5 },
      low: { range: .56, lod: [0, 9], view: 270, slip: 5, most: 1e5, speck: 5 }
    },
    // (silt, wax and loam go to the value painted, the others only ever rise to it)
    channels: ['flags', 'ash', 'bone', 'skin', 'silt', 'wet', 'wax', 'loam'], sets: ['silt', 'wax', 'loam'],
    roads(road) {
      // The Processional: from the Stair past the Heart to the Narthex dead straight, then wandering on south.
      road('processional', 'z', 0, 5, 'flags', 85, -716, 8790, t => ease((t - 470) / 260));
      // Trails of trodden bone. (None crosses the story's country: its paths are the arteries.)
      [[-3850, 2.4], [-2750, 2], [-1650, 2.6], [1650, 2.4], [2750, 2], [3850, 2.6]].forEach(([x, h], i) => road('trail_n' + i, 'z', x, h, 'bone', 70, 60, 8200));
      [[1020, 2.6], [2160, 2.2], [3260, 2.6], [4380, 2], [5480, 2.6], [6600, 2.2], [7700, 2.6]].forEach(([z, h], i) => road('trail_e' + i, 'x', z, h, 'bone', 70, -4800, 4800));
    }
  });
  // Pads: where the pickups that fell in through the hill stand, nose along the way: two by the story, the rest far out.
  const road = P.ROADS.find(r => r.id === 'processional');
  const PADS = Object.freeze([{ x: 14, z: 296, yaw: 0 }, { x: -14, z: -84, yaw: 0 }, ...[760, 1960, 3320, 4700, 6100, 7600].map((z, i) => ({ x: Math.round(road.c(z)) + (i % 2 ? -10 : 10), z, yaw: i % 2 ? Math.PI : 0 }))].map(Object.freeze));

  // Ground nobody may build on: the arteries' beds (their arches are ways through) and the pads. (`quiet`: no name is shown there.)
  for (const a of ARTERIES) for (let s = a.from + 4; s < a.to; s += 6.5) { const q = a.at(s); P.landmark({ id: a.id + ':' + Math.round(s), quiet: true, artery: a.index, x: q.x, z: q.z, r: 4.4, build() { } }); }
  PADS.forEach((p, i) => P.landmark({ id: 'pad:' + i, quiet: true, x: p.x, z: p.z, r: 4.2, build() { } }));

  /* ---------------------------------------------------------------- the trails stay open */
  // A car needs 1.25 m to either side of a trail's middle: whatever would stand in it is left out, in every land alike.
  const HALF_CAR = 1.25;
  function inTheWay(b, name, x, z, yaw = 0, s = 1, y = 0) {
    const part = P.PARTS.get(name); if (!part || !part.solids.length || !b.roads.length || b.roadGap(x, z) > part.reach * s) return false;
    const c = Math.cos(yaw), n = Math.sin(yaw), X = b.x0 + x, Z = b.z0 + z, far = part.reach * s + HALF_CAR;
    for (const r of b.roads) {
      const along = r.axis === 'z' ? Z : X;
      for (let t = Math.max(r.from, along - far); t <= Math.min(r.to, along + far); t += .5) {
        const u = r.c(t), dx = (r.axis === 'z' ? u : t) - X, dz = (r.axis === 'z' ? t : u) - Z, px = (dx * c - dz * n) / s, pz = (dx * n + dz * c) / s;      // (the trail, as the thing sees it)
        for (const q of part.solids) {
          if (q.y0 * s + y > 2.2) continue; const ex = px - q.x, ez = pz - q.z, C = Math.cos(q.yaw), S = Math.sin(q.yaw);
          const gap = q.r ? Math.hypot(ex, ez) - q.r : Math.hypot(Math.max(0, Math.abs(ex * C - ez * S) - q.hx), Math.max(0, Math.abs(ex * S + ez * C) - q.hz)); if (gap * s < HALF_CAR) return true;
        }
      }
    }
    return false;
  }
  const land = P.land;
  P.land = (id, def) => land(id, { ...def, make: b => def.make(Object.freeze({ ...b, add: (...at) => { if (!inTheWay(b, ...at)) b.add(...at); }, put: (...at) => !inTheWay(b, ...at) && b.put(...at) })) });

  return Object.assign(P, { PADS, HEART, START, DOOR, STAIR, BELFRIES, ALTARS, ARTERIES, VAULT: 200, edge });
});
