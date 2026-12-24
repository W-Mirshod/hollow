// The Hollow: Helion, the world of level 3 (Blood Eclipse). A white city of the sun on ten kilometres of dry sea floor,
// closed by a wave that never fell. This file is the realm itself: its bounds, its roads, which land lies where, where the
// sea stands and where the story's places are. The engine is public/plain (docs/ECLIPSE_PLAIN.md); the plan docs/HELION.md.
//
//   HollowHelion = HollowPlain.realm({...}): part, land, landmark, fixed, world, stream ... as on the plain, and
//   HollowHelion.PLACES   the places the story uses   HollowHelion.SEA   the Standing Sea's foot   HollowHelion.seaAt(s)
//
// Metres; x east, z south, the Sun Altar at (0, 0). North is -z, and the sun stands in the north and does not move.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../plain/world.js'));
  else root.HollowHelion = factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (HollowPlain) {
  'use strict';
  const { noise } = HollowPlain, clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); };

  /* ---------------------------------------------------------------- the places of the story */
  const UP = 21 * Math.PI / 180;
  const at = (x, z, r, more) => Object.freeze({ x, z, r, ...more });
  const PLACES = {
    altar: at(0, 0, 100, { dais: 7, lens: 22, ring: 7 }),          // dais: its radius; lens: how high it hangs; ring: its radius
    wheel: at(0, 0, 92, { gates: 8, half: 4, h: 9 }),              // the ring wall round the altar; its gateways at the eight winds
    stair: at(0, 436, 40), start: at(0, 418, 6, { yaw: 0 }),
    bell: at(-232, 168, 46), chapel: at(240, 168, 46), observatory: at(-232, -192, 48), hours: at(240, -192, 60),
    gate: at(0, -440, 70, { half: 4.5 })
  };
  // Named here, but the map on the player's wrist walks them as a list.
  Object.freeze(Object.defineProperty(PLACES, Symbol.iterator, { value: () => Object.values(PLACES)[Symbol.iterator]() }));
  // The three mirrors, in the order the game counts them. Where one stands to turn it: the crank at the tower's foot, `hand`
  // metres toward the lens; `dish`: how high the mirror sits.
  const MIRRORS = Object.freeze(['bell', 'chapel', 'observatory'].map((place, id) => {
    const { x, z } = PLACES[place], d = Math.hypot(x, z), out = 9;
    // (crank: the capstan one turns it with, `out` metres from the tower's middle toward the altar; yaw: its front away from the tower)
    return Object.freeze({ id, place, x, z, dish: 24, crank: Object.freeze({ x: x - x / d * out, z: z - z / d * out, yaw: Math.atan2(-x, -z) }) });
  }));
  const SUN = Object.freeze([0, Math.sin(UP), -Math.cos(UP)]);

  /* ---------------------------------------------------------------- the Standing Sea */
  // Its foot is a rounded rectangle with slow bays. sea(x, z): metres inside the foot (negative within the water).
  const SEA = Object.freeze({ x: 0, z: 4280, halfX: 4860, halfZ: 4720, corner: 1600, bay: 50, wall: 2.5 });
  const sx = SEA.halfX - SEA.corner, sz = SEA.halfZ - SEA.corner, ARC = Math.PI / 2 * SEA.corner, LENGTH = 4 * (sx + sz + ARC);
  // How far the water has come in at a point of its foot: nothing for 500 m on either side of the gate.
  const bay = (x, z) => SEA.bay * (noise(x / 900, z / 900, 611) + noise(x / 330, z / 330, 613) * .35 - .3) * ease((Math.hypot(x - PLACES.gate.x, z - PLACES.gate.z) - 500) / 700);
  function square(x, z) {
    const qx = Math.abs(x - SEA.x) - sx, qz = Math.abs(z - SEA.z) - sz;
    return SEA.corner - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);
  }
  function sea(x, z) { const d = square(x, z); return d > 400 ? d - 30 : d - bay(x, z); }
  // The foot walked from the gate eastward: metres along the plain rectangle -> { x, z, inX, inZ (the way in) }, bays included.
  function seaAt(s) {
    s = ((s % LENGTH) + LENGTH) % LENGTH;
    const legs = [[sx, 0], [ARC, 1], [2 * sz, 0], [ARC, 1], [2 * sx, 0], [ARC, 1], [2 * sz, 0], [ARC, 1], [sx, 0]];
    let k = 0; while (k < legs.length - 1 && s > legs[k][0]) s -= legs[k++][0];
    let x, z, ix, iz;
    const c = SEA.corner, a = s / c, X = SEA.halfX, Z = SEA.halfZ;
    if (k === 0) { x = s; z = -Z; ix = 0; iz = 1; } else if (k === 8) { x = -sx + s; z = -Z; ix = 0; iz = 1; }
    else if (k === 2) { x = X; z = -sz + s; ix = -1; iz = 0; } else if (k === 4) { x = sx - s; z = Z; ix = 0; iz = -1; } else if (k === 6) { x = -X; z = sz - s; ix = 1; iz = 0; }
    else {
      const t = (k - 1) / 2 * Math.PI / 2 + a, mx = k === 1 || k === 3 ? sx : -sx, mz = k === 1 || k === 7 ? -sz : sz;
      ix = -Math.sin(t); iz = Math.cos(t); x = mx - ix * c; z = mz - iz * c;
    }
    x += SEA.x; z += SEA.z;
    const b = bay(x, z); return { x: x + ix * b, z: z + iz * b, inX: ix, inZ: iz };
  }

  /* ---------------------------------------------------------------- which land lies where */
  // [x, z, land, reach]. The core is laid out by hand on the middles of its blocks and its borders do not wander (calm).
  const core = [
    [0, 320, 'kneeling', 60], [0, 440, 'kneeling', 60], [0, 170, 'colonnade', 50], [0, -200, 'colonnade', 70], [0, -330, 'kneeling', 60],
    [-190, 190, 'market', 60], [-320, 190, 'market', 60], [-190, 64, 'market', 40], [-330, 60, 'market', 30], [190, 190, 'orchard', 60], [330, 180, 'orchard', 70], [200, 64, 'orchard', 40], [340, 50, 'orchard', 40],
    [-190, 330, 'tenement', 60], [-320, 330, 'tenement', 60], [-200, 460, 'tenement', 60], [190, 330, 'tenement', 60], [320, 340, 'tenement', 60], [200, 460, 'tenement', 60],
    [-190, -64, 'tenement', 40], [-330, -70, 'tenement', 50], [200, -64, 'tenement', 40], [330, -70, 'tenement', 50],
    [-200, -200, 'dials', 40], [-330, -200, 'dials', 50], [200, -200, 'dials', 50], [330, -200, 'dials', 50], [-200, -330, 'tombs', 70], [200, -330, 'tombs', 70]
  ];
  const REGIONS = [
    ...core,
    [-520, 60, 'tenement', 90], [-520, 330, 'tenement', 90], [520, 80, 'tenement', 90], [520, 340, 'tenement', 90], [-460, -260, 'tombs', 90], [470, -260, 'tombs', 90], [0, 620, 'tenement', 60], [-330, 600, 'tenement', 90], [330, 600, 'tenement', 90],
    [-640, 780, 'colonnade', 130], [-900, 260, 'salt', 190], [900, 160, 'reef', 180], [900, 640, 'kneeling', 160], [0, 1000, 'salt', 230], [1000, -200, 'salt', 160], [-1000, -200, 'reef', 190],
    [1650, 960, 'harbour', 300], [1500, 250, 'harbour', 180], [-1250, 1500, 'tenement', 200], [-1750, 500, 'orchard', 260], [-2400, 900, 'tombs', 340], [450, 1700, 'colonnade', 250], [-420, 1750, 'dials', 250], [1250, 1900, 'salt', 320],
    [-700, 2900, 'salt', 380], [420, 2600, 'kneeling', 240], [2700, 2300, 'quarry', 380], [3400, 1200, 'harbour', 330], [2500, 300, 'reef', 320], [3900, 200, 'salt', 420], [-2100, 2300, 'reef', 380], [-3300, 300, 'salt', 420], [-4200, 1300, 'reef', 330], [-4200, 2700, 'harbour', 260],
    [-3300, 2500, 'kneeling', 280], [1500, 3200, 'orchard', 330], [3800, 3300, 'colonnade', 380], [1900, 4300, 'dials', 320], [350, 4000, 'tenement', 340], [-1200, 4200, 'quarry', 330], [-2900, 3900, 'tombs', 360], [-4200, 4400, 'salt', 400], [3300, 4800, 'reef', 400], [4300, 4300, 'salt', 300],
    [-2100, 5200, 'reef', 330], [-600, 5400, 'orchard', 340], [900, 5500, 'harbour', 320], [2300, 5900, 'tenement', 340], [3900, 6200, 'kneeling', 360], [-3500, 6000, 'colonnade', 380], [120, 6600, 'salt', 380], [-1700, 6700, 'kneeling', 340], [1500, 7100, 'tombs', 340],
    [3000, 7400, 'quarry', 360], [-3000, 7500, 'harbour', 340], [-900, 7900, 'dials', 340], [600, 8200, 'reef', 320], [2100, 8300, 'salt', 340], [-2200, 8500, 'salt', 300], [4000, 8000, 'salt', 340], [-4100, 7900, 'reef', 340]
  ];

  const P = HollowPlain.realm({
    id: 'helion', min: { x: -5120, z: -1024 }, max: { x: 5120, z: 9216 },
    regions: REGIONS,
    // Thousands kneel and hundreds of houses stand in one view: shapes give way sooner than on the plain, where there is less to see.
    tiers: {
      high: { range: .92, lod: [7, 18], slip: 2.2, most: 4e5, speck: 3.4 },
      medium: { range: .78, lod: [5.5, 14], slip: 3, most: 3e5, speck: 3.5 },
      low: { range: .56, lod: [0, 9], view: 290, slip: 5, most: 1.1e5, speck: 6.5 }
    },
    // How far the borders between lands wander: not at all in the core, which is laid out by hand.
    warp: (x, z) => ease((Math.hypot(x, z - 100) - 620) / 300),
    channels: ['mud', 'ash', 'paved', 'track', 'salt', 'wet', 'sand', 'coral'], verge: 'mud', sets: [],
    roads(road) {
      road('avenue', 'z', 0, 7, 'paved', 64, PLACES.gate.z - 60, 9100, t => ease((t - 700) / 500));
      road('market', 'x', 168, 4, 'paved', 0, -560, 560); road('north', 'x', -192, 4, 'paved', 0, -430, 430);
      road('west', 'z', -232, 4, 'paved', 0, -192, 560); road('east', 'z', 240, 4, 'paved', 0, -192, 560);
      for (const x of [-4150, -3150, -2150, -1100, 1100, 2150, 3150, 4150]) road('ns' + x, 'z', x, 3.6, 'track', 58, -380, 8900);
      for (const z of [820, 1900, 2950, 3950, 5000, 6050, 7150, 8250]) road('ew' + z, 'x', z, z === 820 || z === 3950 ? 5 : 3.6, z === 820 || z === 3950 ? 'paved' : 'track', 52, -4750, 4750);
    },
    edge: { depth: sea, wall: SEA.wall },
    gates: [{ id: 'sun', x: PLACES.gate.x, z: PLACES.gate.z, half: PLACES.gate.half, inX: 0, inZ: 1, deep: 30, tall: 20 }]
  });
  P.START = Object.freeze({ x: PLACES.start.x, z: PLACES.start.z, yaw: 0 }); P.PLACES = PLACES; P.MIRRORS = MIRRORS; P.SUN = SUN; P.SEA = Object.freeze({ ...SEA, length: LENGTH }); P.sea = sea; P.seaAt = seaAt; P.TIDE = 6.5;
  P.scenery = ['sky', 'ground', 'life', 'sea'];                  // what the viewer and the game start, in this order
  return P;
});
