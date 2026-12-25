// The Hollow, "Who is alive?": the Folded Town. A whole town at night after rain, ten kilometres across, that has been
// folded shut: at its edge the streets stand up and curl over, houses, lamps, parked cars and all, and the far side of the
// town hangs overhead where the sky should be. Design, places and contracts: docs/TOWN.md. Engine: docs/REALMS.md.
//
// This file: the realm, which streets there are, and where the story's places stand. Pure numbers, no three.js: it runs in
// node, in the game and in the worker that makes blocks.
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('../plain/world.js') : root.HollowPlain);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.HollowTown = api;
})(typeof self !== 'undefined' ? self : this, function (Plain) {
  'use strict';
  const { BLOCK, hash } = Plain;

  /* ---------------------------------------------------------------- the ground plan */
  // The Fold's foot is a square with round corners, on a street line. Under the town lie its tunnels: the world is flat, so
  // they are made as a country of their own, beyond the Fold, exactly UNDER metres south of the place above them.
  const FOLD = Object.freeze({ x: 0, z: 0, half: 39 * BLOCK, corner: 5 * BLOCK }), RING = Plain.ring(FOLD);
  const UNDER = 45 * BLOCK, DEEP = Object.freeze({ x: 512, z: 240 });
  const underDepth = (x, z) => Math.min(DEEP.x - Math.abs(x), DEEP.z - Math.abs(z - UNDER));
  const isUnder = z => z > UNDER - DEEP.z - 80;
  const depth = (x, z) => Math.max(RING.depth(x, z), underDepth(x, z));

  // The lands' middles, by hand: [x, z, land, reach]. The story's quarter is round the market (0, 0).
  const LANDS = [
    [0, 0, 'high', 150], [0, 230, 'high', 60], [0, -200, 'high', 40], [-210, 60, 'terrace', 110], [230, 110, 'terrace', 110], [-190, -190, 'terrace', 70], [250, -120, 'works', 60],
    [-420, 250, 'court', 130], [360, 330, 'closes', 150], [0, 520, 'terrace', 150], [-360, -420, 'works', 120], [380, -400, 'works', 150], [0, -470, 'court', 110], [-560, -90, 'park', 130],
    [640, 40, 'flood', 200], [-420, 720, 'estate', 220], [450, 800, 'allot', 190], [0, 1000, 'closes', 220], [-900, 300, 'closes', 260], [-820, -520, 'estate', 220], [0, -880, 'terrace', 220], [820, -560, 'court', 200], [1040, 420, 'terrace', 220],
    [-1400, -100, 'terrace', 340], [-1380, 900, 'allot', 320], [-1300, -1050, 'closes', 340], [-300, -1500, 'park', 260], [520, -1450, 'high', 200], [1300, -1150, 'estate', 320], [1500, -200, 'closes', 340], [1550, 900, 'works', 340], [600, 1500, 'court', 260], [-500, 1550, 'terrace', 320],
    [-2500, -700, 'closes', 460], [-2550, 500, 'works', 420], [-2300, 1700, 'terrace', 460], [-2200, -1900, 'estate', 420], [-1000, -2300, 'terrace', 440], [300, -2500, 'flood', 420], [1500, -2300, 'closes', 440], [2500, -1500, 'terrace', 440], [2600, -300, 'high', 260], [2700, 700, 'park', 360], [2500, 1800, 'estate', 440], [1400, 2100, 'terrace', 420], [200, 2500, 'closes', 440], [-1100, 2700, 'high', 280],
    [-3700, -1700, 'terrace', 520], [-3900, -300, 'allot', 440], [-3700, 900, 'terrace', 500], [-3800, 2300, 'closes', 520], [-2700, 3000, 'flood', 440], [-3300, -3000, 'closes', 520], [-2000, -3400, 'works', 480], [-600, -3700, 'closes', 520], [900, -3700, 'estate', 480], [2300, -3000, 'court', 420], [3600, -2700, 'terrace', 520], [3900, -1200, 'closes', 480], [3800, 200, 'estate', 480], [3900, 1500, 'terrace', 480], [3700, 2900, 'allot', 460], [2500, 3200, 'terrace', 480], [1200, 3700, 'works', 460], [-200, 3900, 'terrace', 500], [-1500, 4100, 'closes', 460],
    [-3900, 4000, 'estate', 480], [-4300, -4200, 'terrace', 440], [-3000, -4400, 'allot', 440], [-1500, -4600, 'terrace', 440], [300, -4700, 'court', 380], [1700, -4600, 'terrace', 440], [3000, -4300, 'works', 440], [4300, -4100, 'closes', 440], [4500, -2000, 'court', 360], [4600, 800, 'closes', 440], [4500, 2400, 'terrace', 440], [4200, 4100, 'closes', 440], [3000, 4500, 'terrace', 440], [1700, 4700, 'allot', 440], [300, 4700, 'closes', 440], [-2600, 4600, 'terrace', 440], [-4600, 2900, 'terrace', 440], [-4600, 900, 'estate', 420], [-4600, -1300, 'terrace', 440], [-4600, -2700, 'park', 400],
    [-300, UNDER, 'under', 340], [300, UNDER, 'under', 340]
  ];
  // (which land a point is in, its borders straight: near enough to choose the kinds of streets by; blocks ask P.landAt)
  function landNear(x, z) { let best = 1e9, id = null; for (const [lx, lz, l, r] of LANDS) { const d = Math.hypot(x - lx, z - lz) - r; if (d < best) { best = d; id = l; } } return id; }

  /* ---------------------------------------------------------------- streets */
  // A street line lies on every block border: line k of axis 'z' runs north-south at x = 128 k, of axis 'x' east-west at
  // z = 128 k, each in a slow wave of its own. Between two crossings (its stretch m) it is one of these, or nothing at all.
  //   half: half the carriageway; pave: the pavement on either side; mask: what it is laid with
  const STREETS = Object.freeze({
    main: { half: 5.2, pave: 3.4, mask: 'asphalt' },          // the High Street, Market Street, a main road every kilometre
    street: { half: 3.5, pave: 2.1, mask: 'asphalt' },        // where people live
    lane: { half: 2.3, pave: 1.1, mask: 'cobble' },           // setts, a narrow kerb
    works: { half: 4.4, pave: 1.6, mask: 'asphalt' },         // between factories: patched, wide enough for lorries
    motorway: { half: 11.5, pave: 0, mask: 'asphalt' },       // two carriageways that run straight up into the Fold
    rail: { half: 4.6, pave: 0, mask: 'gravel' }              // two tracks on ballast
  });
  const RAIL = -2, MOTORWAY = Object.freeze({ z: -16, x: 14 }), LINES = FOLD.half / BLOCK, SWAY = 8;
  function kindOf(axis, k, m) {
    if (Math.abs(k) >= LINES || m < -LINES || m >= LINES) return null;
    if (axis === 'x' && k === RAIL) return 'rail';
    if (k === MOTORWAY[axis]) return 'motorway';
    if (k % 8 === 0) return 'main';
    const t = m * BLOCK + 64, at = k * BLOCK, a = axis === 'z' ? landNear(at - 50, t) : landNear(t, at - 50), b = axis === 'z' ? landNear(at + 50, t) : landNear(t, at + 50), r = hash(k, m, axis === 'z' ? 811 : 812, 5), is = l => a === l || b === l, both = l => a === l && b === l;
    if (is('high')) return r < .22 ? 'lane' : 'street';
    if (both('park') || both('allot')) return r < .7 ? null : 'lane';
    if (is('works')) return r < .12 ? null : 'works';
    if (is('court')) return r < .1 ? null : r < .75 ? 'lane' : 'street';
    if (is('estate')) return r < .14 ? null : 'street';
    if (is('closes')) return r < .2 ? null : 'street';
    return r < .05 ? null : r < .28 ? 'lane' : 'street';
  }
  // Where a line lies: x at z for axis 'z', z at x for the other (world.js road(), to the last bit).
  function curve(axis, k) {
    const at = k * BLOCK, a = axis === 'z' ? 1 : 2, p1 = hash(at, a, 901, 5) * 6.28, p2 = hash(at, a, 902, 5) * 6.28, straight = k === 0 || k === RAIL && axis === 'x' || k === MOTORWAY[axis];
    return straight ? () => at : t => at + SWAY * (Math.sin(t / 310 + p1) * .64 + Math.sin(t / 139 + p2) * .36);
  }
  const CURVES = { x: new Map(), z: new Map() };
  function line(axis, k) { let c = CURVES[axis].get(k); if (!c) CURVES[axis].set(k, c = curve(axis, k)); return c; }
  const kinds = new Map();
  // The stretch m of line k: { kind, half, pave, mask } or null where no street runs.
  function street(axis, k, m) {
    const key = (axis === 'z' ? 65536 : 0) + (k + 128) * 256 + m + 128; let s = kinds.get(key);
    if (s === undefined) { const kind = kindOf(axis, k, m); kinds.set(key, s = kind ? Object.freeze({ kind, ...STREETS[kind] }) : null); }
    return s;
  }
  const SETTS = 42;
  function roads(road) {
    for (const axis of ['x', 'z']) for (let k = 1 - LINES; k < LINES; k++) {
      const straight = k === 0 || k === RAIL && axis === 'x' || k === MOTORWAY[axis]; let from = null;
      for (let m = -LINES; m <= LINES; m++) {
        const s = m < LINES ? street(axis, k, m) : null;
        if (from && (!s || s.kind !== from.kind)) {
          const S = STREETS[from.kind], t0 = from.m * BLOCK - 4, t1 = m * BLOCK + 4, lay = (id, mask, a, b) => road(`${axis}${k}:${id}`, axis, k * BLOCK, S.half, mask, straight ? 0 : SWAY, a, b);
          // (across the market square the two main streets are setts like the rest of it)
          if (k === 0 && t0 < -SETTS && t1 > SETTS) { lay(from.m, S.mask, t0, -SETTS); lay('setts', 'cobble', -SETTS, SETTS); lay(from.m + '+', S.mask, SETTS, t1); } else lay(from.m, S.mask, t0, t1); from = null;
        }
        if (s && !from) from = { kind: s.kind, m };
      }
    }
  }

  const P = Plain.realm({
    id: 'town', min: { x: -40 * BLOCK, z: -40 * BLOCK }, max: { x: 40 * BLOCK, z: 48 * BLOCK },
    edge: { depth, wall: 1.2, clear: 6 }, regions: LANDS, warp: .3, roads,
    channels: ['asphalt', 'cobble', 'pave', 'gravel', 'wet', 'grass', 'mud', 'yard'], sets: ['grass'], ground: { grass: .7, wet: .3, mud: .1 }, ceiling: 130,
    tiers: { high: { lean: true, ones: 1600, view: 380, speck: 3.2, aniso: 3, lod: Object.freeze([7, 17]) }, medium: { lean: true, ones: 1600, view: 300, speck: 5, aniso: 2, lod: Object.freeze([5.5, 13]) }, low: { lean: true, bare: true, flashes: 1, ones: 800, view: 190, range: .45, speck: 12, lod: Object.freeze([0, 7]), aniso: 1 } }
  });

  // Each kind of thing in view is a draw of its own, and each that throws a shadow a second one; in a town there are many
  // kinds and few of each. So two rules hold for every part, whatever its row says. A shadow is thrown by houses, cars, trees,
  // fences and tall lamps, not by what is lower than a man's hip or slimmer than a door. And nobody sees from farther than
  // 70 m what stands in a room behind its window (a hall can be looked into from farther).
  const part = P.part;
  P.part = (name, def) => {
    const [w, h, d] = def.size, wide = Math.max(w, d), room = Math.max(70, wide * 3.5), far = /_in(_[a-z])?$/.test(name) ? Math.min(def.far || room, room) : def.far;
    return part(name, { ...def, far, shadow: (def.shadow ?? true) && (h > 1.25 && wide > 1.4 || h > 2.6 && wide > 1.1) });
  };

  /* ---------------------------------------------------------------- the story's places */
  // All within ten minutes' walk of the market. yaw: the way its front looks (0 south, pi north, -pi/2 west, pi/2 east).
  // hatch: where its cellar's stairs or its manhole lead down (the same place under(x, z) has the way up).
  const PLACES = {
    start: { x: 0, z: 190, name: 'The bus' },
    market: { x: 0, z: 0, name: 'Market square' },
    mast: { x: -24, z: -22, name: 'The mast' },
    pad: { x: 16, z: 12, name: 'The landing' },
    hall: { x: 30, z: -58, yaw: 0, name: 'The town hall' },
    cinema: { x: 128 + 64, z: -34, yaw: 0, name: 'The cinema' },
    clinic: { x: -192, z: 36, yaw: Math.PI, name: 'The clinic' },
    school: { x: -192, z: -170, yaw: 0, name: 'The school' },
    station: { x: 64, z: -232, yaw: 0, name: 'The station' },
    water: { x: 330, z: -64, yaw: -Math.PI / 2, name: 'The waterworks' },
    baths: { x: -192, z: 170, yaw: Math.PI, name: 'The baths' },
    arcade: { x: 100, z: 88, yaw: Math.PI, name: 'The arcade' },
    flats: { x: 320, z: 192, yaw: -Math.PI / 2, name: 'The flats' },
    firstFold: { x: 0, z: -440, name: 'Where it folded first' }
  };

  // What the story may use, named by whoever builds the place it is in: spot('fuse', { x, z, y, yaw, place, ... }), in the
  // world's own metres. city.js chooses among them by the run's seed. Kinds: docs/TOWN.md, "What the story needs".
  const MARKED = {}; function spot(kind, o) { (MARKED[kind] || (MARKED[kind] = [])).push(Object.freeze({ y: 0, yaw: 0, ...o })); return o; }

  Object.assign(P, {
    spot, MARKED, scenery: ['sky', 'ground', 'fold', 'life'],
    FOLD, FOLD_LENGTH: RING.length, foldDepth: RING.depth, foldNormal: RING.normal, foldAt: RING.at,
    UNDER, DEEP, underDepth, isUnder, under: z => z + UNDER, over: z => z - UNDER,
    STREETS, RAIL, MOTORWAY, line, street, landNear,
    START: Object.freeze({ x: 0, z: 178, yaw: 0 }), SPOTS: PLACES,
    PLACES: Object.freeze(Object.values(PLACES).filter(p => p.name))
  });
  return P;
});
