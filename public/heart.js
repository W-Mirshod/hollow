// The Hollow: The Hollow Heart, the last level. Under everything the run has crossed lies the thing that made it: a
// cathedral dug out of the rock around a heart the size of a house, still beating. Its four arteries run up into four
// bell towers. Ring the four bells (each tower guards its bell its own way: fire, chains, flood and a whispered
// order), and the arteries die one by one. Then kindle the four altars round the heart at once (partners can hold an
// altar alight by standing on it; alone, each fire burns a while after you leave it) and the heart bursts. What lived
// in it comes out, and the cathedral comes down: up the crumbling stair north before the collapse catches you.
// The top half is pure rules (map, collision, the towers, the ritual, the collapse) and runs in node for
// tests/heart.test.js; create() builds the world, the creatures and the sound on the game's own scene.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowHeart = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================ rules */
  const N = 35, CELL = 3, H = 12;
  const at = c => c * CELL + CELL / 2;
  const cellOf = v => Math.floor(v / CELL);

  // The great rotunda round the heart: a round hall of radius R (metres) about CENTRE, with four doors.
  const CENTRE = Object.freeze({ x: at(17), z: at(17) });
  const R = 22.4;                      // the rotunda's wall
  const DOOR = 4.6;                    // half the width of each of its four doorways (each 9 m corridor fits inside)
  const HEART_R = 4.7;                 // the heart's dais (solid)

  // Named places, [x0, z0, x1, z1] in cells, for the map, the HUD and the tests.
  const AREAS = Object.freeze({
    narthex: Object.freeze([13, 28, 21, 31]),
    processional: Object.freeze([16, 25, 18, 27]),
    westCloister: Object.freeze([4, 9, 6, 25]),
    eastCloister: Object.freeze([28, 9, 30, 25]),
    ash: Object.freeze([1, 1, 8, 7]),          // NW: the Belfry of Ash (fire)
    chains: Object.freeze([26, 1, 33, 7]),     // NE: the Belfry of Chains
    whispers: Object.freeze([1, 27, 8, 33]),   // SW: the Belfry of Whispers
    drowned: Object.freeze([26, 27, 33, 33])   // SE: the Drowned Belfry
  });

  // The stair north, out: the order of its cells from the rotunda's north door to the way up. Everything else in that
  // part of the map is the drop.
  const STAIR = Object.freeze((() => {
    const out = [];
    const run = (x0, z0, x1, z1) => {
      const dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0); let x = x0, z = z0;
      for (;;) { out.push(Object.freeze([x, z])); if (x === x1 && z === z1) break; x += dx; z += dz; }
    };
    run(17, 8, 17, 7); run(16, 7, 11, 7); run(11, 6, 11, 5); run(12, 5, 23, 5); run(23, 4, 23, 3); run(22, 3, 17, 3); run(17, 2, 17, 1);
    return out;
  })());
  const GATE_CELLS = Object.freeze([[16, 9], [17, 9], [18, 9]].map(Object.freeze));
  const BACK_CELLS = Object.freeze([[17, 32], [17, 33]].map(Object.freeze));
  // The cathedral door between the narthex and the processional: shut until the conductor's key turns in it.
  const DOOR_CELLS = Object.freeze([[16, 27], [17, 27], [18, 27]].map(Object.freeze));

  function buildMap() {
    const g = Array.from({ length: N }, () => new Array(N).fill(1));
    const carve = (x0, z0, x1, z1, v = 0) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) g[z][x] = v; };
    const area = (k, v = 0) => { const a = AREAS[k]; carve(a[0], a[1], a[2], a[3], v); };
    // The rotunda: every cell whose centre is inside the wall (the wall itself is round: see solidAt).
    for (let z = 9; z <= 25; z++) for (let x = 9; x <= 25; x++) if (Math.hypot(at(x) - CENTRE.x, at(z) - CENTRE.z) < R + .6) g[z][x] = 0;
    area('narthex'); area('processional');
    for (const [x, z] of BACK_CELLS) g[z][x] = 0;             // the stair back up
    area('westCloister'); area('eastCloister');
    carve(7, 16, 9, 18); carve(25, 16, 27, 18);              // the side doors of the rotunda
    // Side chapels off the cloisters.
    carve(1, 11, 3, 13); carve(1, 21, 3, 23); carve(31, 11, 33, 13); carve(31, 21, 33, 23);
    // The four towers, each behind one narrow door.
    area('ash'); area('chains'); area('whispers'); area('drowned');
    carve(5, 8, 5, 8); carve(29, 8, 29, 8); carve(5, 26, 5, 26); carve(29, 26, 29, 26);
    // Pillars of the towers.
    for (const [x, z] of [[1, 1], [8, 1], [26, 1], [33, 1], [1, 33], [8, 33], [26, 33], [33, 33]]) g[z][x] = 1;
    // The north door (sealed until the heart is dead) and the stair over the drop.
    for (const [x, z] of GATE_CELLS) g[z][x] = 1;
    for (const [x, z] of DOOR_CELLS) g[z][x] = 1;
    for (const [x, z] of STAIR) g[z][x] = 0;
    return g;
  }
  const MAP = buildMap();
  const grid = () => MAP.map(row => row.slice());
  const inArea = (k, x, z, m = 0) => { const a = AREAS[k]; return x >= a[0] * CELL - m && x < (a[2] + 1) * CELL + m && z >= a[1] * CELL - m && z < (a[3] + 1) * CELL + m; };
  const areaOf = (x, z) => {
    for (const k of Object.keys(AREAS)) if (inArea(k, x, z)) return k;
    if (Math.hypot(x - CENTRE.x, z - CENTRE.z) < R + 1) return 'rotunda';
    if (z < 9 * CELL && x > 9 * CELL && x < 25 * CELL) return 'stair';
    if (x < 4 * CELL) return 'westCloister';
    if (x > 30 * CELL) return 'eastCloister';
    return 'rotunda';
  };

  // Places. START: at the foot of the stair down from the level before. EXIT: the top of the stair north.
  const START = Object.freeze({ x: at(17), z: at(30) + .4, yaw: 0 });
  const BACK_ENTRY = START;
  const EXIT = Object.freeze({ x: at(17), z: at(1) });
  // Where the key is turned (the narthex side of the door), and where the conductor fell with his key.
  const CATHEDRAL_DOOR = Object.freeze({ x: at(17), z: 28 * CELL + .3 });
  const KEY_SPOT = Object.freeze({ x: at(20) + .4, z: at(31) - .2 });
  // The altars round the heart, on its diagonals (the doors are on its axes).
  const ALTARS = Object.freeze([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz], i) => Object.freeze({ id: i, x: CENTRE.x + sx * 9.8, z: CENTRE.z + sz * 9.8 })));
  const ALTAR_REACH = 1.9;
  // Eight columns round the hall.
  const PILLARS = Object.freeze(Array.from({ length: 8 }, (_, i) => {
    const a = (i + .5) / 8 * Math.PI * 2;
    return Object.freeze({ x: CENTRE.x + Math.sin(a) * 17.2, z: CENTRE.z + Math.cos(a) * 17.2, r: 1.05 });
  }));

  // The towers. Each one's bell, and what stands between a survivor and ringing it.
  const TOWERS = Object.freeze([
    Object.freeze({ id: 0, key: 'ash', name: 'THE BELFRY OF ASH', kicker: 'Cross the vents between bursts',
      bell: Object.freeze({ x: at(4) + 1.5, z: at(2) - .2 }), door: Object.freeze([5, 8]) }),
    Object.freeze({ id: 1, key: 'chains', name: 'THE BELFRY OF CHAINS', kicker: 'Wind the three chains to lower the bell',
      bell: Object.freeze({ x: at(29) + 1.5, z: at(4) }), door: Object.freeze([29, 8]) }),
    Object.freeze({ id: 2, key: 'drowned', name: 'THE DROWNED BELFRY', kicker: 'Open the sluice, then ring the bell under the water',
      bell: Object.freeze({ x: at(30), z: at(31) }), door: Object.freeze([29, 26]) }),
    Object.freeze({ id: 3, key: 'whispers', name: 'THE BELFRY OF WHISPERS', kicker: 'Ring the four small bells in the order on the wall',
      bell: Object.freeze({ x: at(4) + 1.5, z: at(30) }), door: Object.freeze([5, 26]) })
  ]);

  // The Belfry of Ash: vents across its floor (rows 3 to 6), bursting in a wave that sweeps across them.
  const VENTS = Object.freeze((() => { const out = []; for (let z = 3; z <= 6; z++) for (let x = 1; x <= 8; x++) out.push(Object.freeze({ cx: x, cz: z, x: at(x), z: at(z) })); return out; })());
  const VENT = Object.freeze({ period: 4.2, warn: .9, burst: 1.25, damage: 30 });
  // 0: quiet, 1: glowing (about to burst), 2: bursting. Each vent's own moment in the cycle: a wave from the far
  // corner, two rows at a time, so there is always a way through for whoever waits for it.
  function ventPhase(v, clock) {
    const off = ((v.cx * .23 + (6 - v.cz) * .61) % 1) * VENT.period;
    const t = ((clock + off) % VENT.period + VENT.period) % VENT.period;
    if (t < VENT.burst) return 2;
    if (t > VENT.period - VENT.warn) return 1;
    return 0;
  }
  const ventAt = (x, z) => { const cx = cellOf(x), cz = cellOf(z); return VENTS.find(v => v.cx === cx && v.cz === cz) || null; };

  // The Belfry of Chains: three winches; each must be wound for WIND seconds by someone standing at it.
  const WINCHES = Object.freeze([[27, 2], [32, 2], [32, 6]].map(([cx, cz], i) => Object.freeze({ id: i, x: at(cx) + (cx > 30 ? 1.1 : -1.1), z: at(cz) })));
  const WIND = 6;
  // The Drowned Belfry: the sluice by its door drains the water in DRAIN seconds.
  const SLUICE = Object.freeze({ x: at(27) - 1, z: at(28) });
  const DRAIN = 16;
  const WATER = Object.freeze([26, 27, 33, 33]);
  // The Belfry of Whispers: four small bells, each with its sign; the wall shows the order.
  const CHIMES = Object.freeze([[2, 28], [7, 28], [7, 32], [2, 32]].map(([cx, cz], i) => Object.freeze({ id: i, x: at(cx), z: at(cz) })));
  const SIGNS = Object.freeze(['moon', 'eye', 'hand', 'crown']);
  function chimeOrder(seed) {
    let s = (seed | 0) ^ 0x5bd1e995; const rnd = () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39); return ((s ^ s >>> 15) >>> 0) / 4294967296; };
    const out = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }

  // The ritual and the end. KINDLE: seconds on an altar to light it. BURN: how long it burns once left (alone, every
  // altar must be lit within it; partners can hold one by standing on it). ESCAPE: seconds from the burst to the end.
  // The collapse eats the stair from the rotunda's door, FRONT cells a second, FRONT_DELAY seconds after the burst.
  const RITUAL = Object.freeze({ kindle: 3, burnSolo: 34, burnCoop: 24 });
  const ESCAPE = Object.freeze({ time: 80, frontDelay: 26, front: .82, rupture: 5 });
  const STAGES = Object.freeze(['towers', 'ritual', 'rupture', 'escape']);
  const burnFor = players => players > 1 ? RITUAL.burnCoop : RITUAL.burnSolo;
  // How far the collapse has eaten along STAIR (cells, may be fractional) this many seconds after the burst.
  const frontAt = since => Math.max(0, (since - ESCAPE.frontDelay) * ESCAPE.front);

  // The things that live here. Speeds in m/s.
  const KINDS = Object.freeze({
    // model: the creature it is drawn as (creatures.js); size: metres tall.
    ringer: Object.freeze({ name: 'Bellringer', model: 'ringer', kind: 'stalker', hp: 6.5, walk: 1.3, chase: 4.15, reach: 1.7, damage: 26, cooldown: 1.5, radius: .45, height: 2.25, head: 1.95, size: 2.25, vision: 17, hearing: 1 }),
    drowned: Object.freeze({ name: 'The Drowned', model: 'drowned', kind: 'crawler', hp: 3.6, walk: 1.6, chase: 5.3, reach: 2.1, damage: 16, cooldown: 1.15, radius: .5, height: 1.15, head: .75, size: 1.15, vision: 11, hearing: 1.2 }),
    ashen: Object.freeze({ name: 'The Ashen', model: 'ashen', kind: 'shrieker', hp: 4.6, walk: 2, chase: 5.9, reach: 1.5, damage: 20, cooldown: 1.25, radius: .42, height: 1.85, head: 1.62, size: 1.85, vision: 15, hearing: 1 }),
    mother: Object.freeze({ name: 'The Hollow Mother', model: 'mother', kind: 'warden', hp: 170, walk: 2.2, chase: 4.7, reach: 3.2, damage: 58, cooldown: 2.1, radius: 1.15, height: 5.6, head: 4.85, size: 5.6, vision: 60, hearing: 3, boss: true, down: 11, blows: Object.freeze([.7, 1.7]) })
  });
  // A blow's timing, seconds from its start: when the arm lands, and last when it is over (a kind's own `blows` instead).
  const BLOWS = Object.freeze([.3, .9]);
  const STATES = Object.freeze(['rise', 'roam', 'hunt', 'attack', 'down', 'dead']);
  const NOISE = Object.freeze({ shot: 40, run: 12, walk: 5, crouch: 1.4, water: 2, bell: 90, chime: 26, wrong: 70, winch: 30, laser: 30 });

  // Solid at a point: rock, the round wall of the rotunda (outside its four doors), the heart's dais, a column.
  function solidCell(g, cx, cz) { return cx < 0 || cz < 0 || cx >= N || cz >= N || g[cz][cx] === 1; }
  function inShell(x, z) {
    const dx = x - CENTRE.x, dz = z - CENTRE.z, d = Math.hypot(dx, dz);
    if (d <= R || d > R + 4.5) return false;
    return !(Math.abs(dx) < DOOR || Math.abs(dz) < DOOR);
  }
  function solidAt(g, x, z) {
    if (solidCell(g, cellOf(x), cellOf(z))) return true;
    if (inShell(x, z)) return true;
    if (Math.hypot(x - CENTRE.x, z - CENTRE.z) < HEART_R) return true;
    return false;
  }
  const COLUMNS = PILLARS.map(p => ({ x: p.x, z: p.z, r: p.r, h: H }));
  // A circle pushed out of the walls, the round wall, the dais, the columns and any other circles (in place).
  function resolve(g, p, r, circles) {
    for (let it = 0; it < 3; it++) {
      for (const list of [COLUMNS, circles || []]) for (const o of list) {
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), lim = o.r + r;
        if (d < lim && d > 1e-6) { p.x = o.x + dx / d * lim; p.z = o.z + dz / d * lim; }
      }
      // The dais.
      { const dx = p.x - CENTRE.x, dz = p.z - CENTRE.z, d = Math.hypot(dx, dz), lim = HEART_R + r;
        if (d < lim) { const k = d > 1e-6 ? lim / d : 0; p.x = CENTRE.x + (k ? dx * k : lim); p.z = CENTRE.z + (k ? dz * k : 0); } }
      // The round wall: inside the hall's square, away from the doors, no further out than the wall.
      { const dx = p.x - CENTRE.x, dz = p.z - CENTRE.z, d = Math.hypot(dx, dz);
        if (d > R - r && d < R + 4.5 && !(Math.abs(dx) < DOOR || Math.abs(dz) < DOOR)) {
          const k = (R - r) / d; p.x = CENTRE.x + dx * k; p.z = CENTRE.z + dz * k;
        } }
      const gx = cellOf(p.x), gz = cellOf(p.z);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const cx = gx + dx, cz = gz + dz; if (!solidCell(g, cx, cz)) continue;
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL;
        const nx = Math.max(x0, Math.min(x1, p.x)), nz = Math.max(z0, Math.min(z1, p.z)), ex = p.x - nx, ez = p.z - nz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d > 1e-6) { p.x = nx + ex / d * r; p.z = nz + ez / d * r; continue; }
        const out = [[p.x - x0, -1, 0], [x1 - p.x, 1, 0], [p.z - z0, 0, -1], [z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        p.x += out[1] * (out[0] + r); p.z += out[2] * (out[0] + r);
      }
    }
    p.x = Math.max(CELL, Math.min((N - 1) * CELL, p.x)); p.z = Math.max(CELL * .5, Math.min((N - .5) * CELL, p.z));
    return p;
  }
  function blocks(g, x, y, z, circles) {
    if (y < 0 || y > H || solidAt(g, x, z)) return true;
    for (const o of COLUMNS) if (Math.hypot(x - o.x, z - o.z) < o.r) return true;
    if (circles) for (const o of circles) if (y < (o.h || 2) && Math.hypot(x - o.x, z - o.z) < o.r) return true;
    return false;
  }
  // Nothing solid between a and b (bodies do not count), sampled every 0.3 m.
  function clear(g, ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(d / .3));
    for (let i = 1; i < steps; i++) {
      const k = i / steps, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
      if (solidAt(g, x, z)) return false;
      for (const o of COLUMNS) if (Math.hypot(x - o.x, z - o.z) < o.r * .8) return false;
    }
    return true;
  }
  // Steps from cell (cx, cz) to every cell through open cells (4-way); -1 where it cannot go.
  const _BFS_Q = new Int16Array(N * N * 2), _DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], _HEART_R2 = (HEART_R + .4) * (HEART_R + .4);
  function field(g, cx, cz) {
    const out = new Int16Array(N * N).fill(-1);
    if (solidCell(g, cx, cz)) return out;
    let head = 0, tail = 0;
    out[cz * N + cx] = 0; _BFS_Q[tail++] = cx; _BFS_Q[tail++] = cz;
    while (head < tail) {
      const x = _BFS_Q[head++], z = _BFS_Q[head++], d = out[z * N + x];
      for (let k = 0; k < 4; k++) {
        const nx = x + _DIRS4[k][0], nz = z + _DIRS4[k][1];
        if (solidCell(g, nx, nz) || out[nz * N + nx] >= 0) continue;
        const dx = at(nx) - CENTRE.x, dz = at(nz) - CENTRE.z;
        if (dx * dx + dz * dz < _HEART_R2) continue;
        out[nz * N + nx] = d + 1; _BFS_Q[tail++] = nx; _BFS_Q[tail++] = nz;
      }
    }
    return out;
  }
  // The next point to walk to downhill on field f from (x, z).
  function downhill(g, f, x, z, goal) {
    if (goal && Math.hypot(goal.x - x, goal.z - z) < CELL * 2.4 && clear(g, x, z, goal.x, goal.z)) return goal;
    const cx = cellOf(x), cz = cellOf(z), here = f[cz * N + cx];
    let best = null, bv = here < 0 ? 1e9 : here;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx, nz = cz + dz; if (solidCell(g, nx, nz)) continue;
      if (dx && dz && (solidCell(g, cx + dx, cz) || solidCell(g, cx, cz + dz))) continue;
      const v = f[nz * N + nx]; if (v >= 0 && v + (dx && dz ? .4 : 0) < bv) { bv = v + (dx && dz ? .4 : 0); best = { x: at(nx), z: at(nz) }; }
    }
    return best || goal || { x: at(cx), z: at(cz) };
  }

  // Interactions: what a survivor at p could use now, by its id ('bell:0', 'winch:1', 'sluice', 'chime:2'), given the
  // level's state s (see create: towers, winches, water, chimes). slack: how much further a partner may seem.
  const USE_REACH = 2.2;
  function usable(s, p, slack = 0) {
    const near = (o, r = USE_REACH) => Math.hypot(p.x - o.x, p.z - o.z) < r + slack;
    if (s.stage !== 'towers') return null;
    if (!s.door) {
      if (!s.key && near(KEY_SPOT, 1.8)) return 'key';
      if (near(CATHEDRAL_DOOR, 2.8)) return 'door';
      return null;
    }
    for (const t of TOWERS) {
      if (s.towers[t.id] || !near(t.bell, 2.6)) continue;
      if (t.key === 'ash') return 'bell:0';
      if (t.key === 'chains' && s.winches.every(w => w >= 1) && s.lowered >= 1) return 'bell:1';
      if (t.key === 'drowned' && s.water <= 0) return 'bell:2';
    }
    if (!s.towers[1]) for (const w of WINCHES) if (s.winches[w.id] < 1 && near(w)) return 'winch:' + w.id;
    if (!s.towers[2] && s.drain === 0 && near(SLUICE)) return 'sluice';
    if (!s.towers[3]) for (const c of CHIMES) if (near(c, 1.9)) return 'chime:' + c.id;
    return null;
  }
  // Why a bell is out of reach now (for the prompt), or ''.
  function locked(s, p) {
    if (s.stage !== 'towers') return '';
    const near = o => Math.hypot(p.x - o.x, p.z - o.z) < 2.6;
    if (!s.towers[1] && near(TOWERS[1].bell)) return 'chains';
    if (!s.towers[2] && near(TOWERS[2].bell) && s.water > 0) return 'water';
    return '';
  }
  // Where the level is left: 'back' up the south stair (until the heart bursts), 'forward' at the top of the stair
  // north (once it is open), or null.
  function leaving(p, stage) {
    if (stage !== 'escape' && stage !== 'rupture' && p.z > 99.2 && Math.abs(p.x - at(17)) < 1.6) return 'back';
    if (stage === 'escape' && p.z < 4.4 && Math.abs(p.x - at(17)) < 1.7) return 'forward';
    return null;
  }
  // The index along STAIR of the cell a point is on, or -1.
  const stairIndex = (x, z) => { const cx = cellOf(x), cz = cellOf(z); return STAIR.findIndex(([a, b]) => a === cx && b === cz); };
  // The altar a point stands on, or -1.
  const altarAt = (p, slack = 0) => { for (const a of ALTARS) if (Math.hypot(p.x - a.x, p.z - a.z) < ALTAR_REACH + slack) return a.id; return -1; };
  const inWater = (x, z, level) => level > .05 && cellOf(x) >= WATER[0] && cellOf(x) <= WATER[2] && cellOf(z) >= WATER[1] && cellOf(z) <= WATER[3];
  function noiseOf(t, water) {
    if (!t || t.hidden || !t.moving) return 0;
    const base = t.crouching ? NOISE.crouch : t.running ? NOISE.run : NOISE.walk;
    return base * (inWater(t.x, t.z, water) ? NOISE.water : 1);
  }

  // One step of the level's own rules (no bodies, no world): towers, winches, the flood, the ritual and the collapse.
  // st: the state object (see initialState); ctx: {targets: [{x, z, id}], players, dt}. Returns a list of events.
  function initialState(seed) {
    return { stage: 'towers', clock: 0, seed: seed | 0, towers: [false, false, false, false], winches: [0, 0, 0], winding: [null, null, null], lowered: 0,
      water: 1, drain: 0, chimes: [], order: chimeOrder(seed), altars: [0, 0, 0, 0], kindle: [0, 0, 0, 0], since: 0, escapeLeft: ESCAPE.time, front: 0, key: false, door: false };
  }
  function step(st, ctx) {
    const dt = ctx.dt, out = [], players = Math.max(1, ctx.players || 1), list = ctx.targets || [];
    st.clock += dt;
    if (st.stage === 'towers') {
      // Winding: whoever stands at a started winch keeps it turning; it stops (but keeps its turns) when left.
      for (const w of WINCHES) if (st.winding[w.id] !== null && st.winches[w.id] < 1) {
        const manned = list.some(t => Math.hypot(t.x - w.x, t.z - w.z) < USE_REACH + .6);
        if (manned) { const was = st.winches[w.id]; st.winches[w.id] = Math.min(1, was + dt / WIND); if (Math.floor(was * WIND) !== Math.floor(st.winches[w.id] * WIND)) out.push({ type: 'winchTick', id: w.id }); if (st.winches[w.id] >= 1) out.push({ type: 'winchDone', id: w.id }); }
      }
      if (st.winches.every(v => v >= 1) && st.lowered < 1) { st.lowered = Math.min(1, st.lowered + dt / 3.5); if (st.lowered >= 1) out.push({ type: 'lowered' }); }
      if (st.drain > 0 && st.water > 0) { st.water = Math.max(0, st.water - dt / DRAIN); if (st.water <= 0) out.push({ type: 'drained' }); }
      if (st.towers.every(Boolean)) { st.stage = 'ritual'; out.push({ type: 'ritual' }); }
    } else if (st.stage === 'ritual') {
      const burn = burnFor(players);
      for (const a of ALTARS) {
        const on = list.some(t => Math.hypot(t.x - a.x, t.z - a.z) < ALTAR_REACH);
        if (st.altars[a.id] > 0) {
          if (on) st.altars[a.id] = burn;
          else { st.altars[a.id] = Math.max(0, st.altars[a.id] - dt); if (st.altars[a.id] <= 0) out.push({ type: 'gutter', id: a.id }); }
        } else if (on) {
          st.kindle[a.id] += dt;
          if (st.kindle[a.id] >= RITUAL.kindle) { st.kindle[a.id] = 0; st.altars[a.id] = burn; out.push({ type: 'kindle', id: a.id }); }
        } else st.kindle[a.id] = Math.max(0, st.kindle[a.id] - dt * 2);
      }
      if (st.altars.every(v => v > 0)) { st.stage = 'rupture'; st.since = 0; out.push({ type: 'rupture' }); }
    } else if (st.stage === 'rupture') {
      st.since += dt;
      if (st.since >= ESCAPE.rupture) { st.stage = 'escape'; st.since = 0; out.push({ type: 'escape' }); }
    } else if (st.stage === 'escape') {
      st.since += dt; st.escapeLeft = Math.max(0, ESCAPE.time - st.since);
      const was = Math.floor(st.front); st.front = frontAt(st.since);
      for (let i = was; i < Math.floor(st.front) && i < STAIR.length; i++) out.push({ type: 'fall', index: i });
      if (st.escapeLeft <= 0 && !st.ended) { st.ended = true; out.push({ type: 'buried' }); }
    }
    return out;
  }
  // A use by a survivor (already checked with usable()): changes st and returns events.
  function use(st, id) {
    const out = [];
    if (st.stage !== 'towers' || typeof id !== 'string') return out;
    const [what, n] = id.split(':'), i = n === undefined ? -1 : n | 0;
    if (what === 'key' && !st.key) { st.key = true; out.push({ type: 'key' }); }
    else if (what === 'door' && !st.door) { if (st.key) { st.door = true; out.push({ type: 'door' }); } else out.push({ type: 'locked' }); }
    else if (what === 'bell' && i >= 0 && i < 4 && !st.towers[i]) { st.towers[i] = true; out.push({ type: 'bell', id: i }); }
    else if (what === 'winch' && i >= 0 && i < 3 && st.winches[i] < 1 && st.winding[i] === null) { st.winding[i] = st.clock; out.push({ type: 'winch', id: i }); }
    else if (what === 'sluice' && st.drain === 0) { st.drain = st.clock || .001; out.push({ type: 'sluice' }); }
    else if (what === 'chime' && i >= 0 && i < 4 && !st.towers[3]) {
      const want = st.order[st.chimes.length];
      if (i === want) {
        st.chimes.push(i); out.push({ type: 'chime', id: i, n: st.chimes.length });
        if (st.chimes.length === 4) { st.towers[3] = true; out.push({ type: 'bell', id: 3 }); }
      } else { st.chimes = []; out.push({ type: 'wrong', id: i }); }
    }
    return out;
  }

  /* ================================================================ the world */
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;

  function create(env) {
    const THREE = env.THREE, scene = env.scene;
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    const ease = v => { const k = clamp01(v); return k * k * (3 - 2 * k); };
    const angle = (a, b, k) => { const tau = Math.PI * 2, d = ((b - a + Math.PI) % tau + tau) % tau - Math.PI; return a + d * k; };
    const makeCanvas = env.canvas || ((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
    const quality = () => (env.quality ? env.quality() : 'high');
    const light = (l, v) => { if (env.setLight) env.setLight(l, v); else l.intensity = v; };

    const group = new THREE.Group(); group.name = 'heart';
    let g = grid(), shown = false, authoritative = true, players = 1, guestBuild = false;
    let st = initialState(1), frameN = 0, nextId = 1, entered = 'start';
    const bodies = [], dealt = new Map(), applied = new Map(), shotSeen = new Map();
    let baseline = false;   // host by handoff: a partner's first hit report sets their totals (adopt)
    let mother = null, noiseT = 0, spawnT = 0, lastTargets = [], beatPhase = 0, beatRate = 52 / 60;
    let debris = [], debrisT = 4, debrisId = 1, fallen = 0, buriedShown = false;
    // The creepier creatures (creature-ai.js): stop-motion, stillness under a torch, eyes in the beam, the Bellringer
    // standing behind you.
    const CAI = typeof self !== 'undefined' && self.HollowCreatureAI && self.HollowCreatureAI.createDread ? self.HollowCreatureAI : null;
    const dread = CAI ? CAI.createDread(THREE) : null;
    const creepy = () => !env.creepy || !!env.creepy();
    const sees = (ax, az, bx, bz) => clear(g, ax, az, bx, bz);
    const EYES = Object.freeze({
      ringer: Object.freeze({ at: [.06, 0, .08], size: .06, color: 0xe6eed8 }),
      drowned: Object.freeze({ at: [.05, 0, .12], size: .05, color: 0xc4f0dc }),
      ashen: Object.freeze({ at: [.05, 0, .08], size: .06, color: 0xff8a3a }),
      mother: Object.freeze({ at: [.15, 0, .2], size: .16, color: 0xfff0c4 })
    });
    let behindT = 45, behindN = 0;
    const lookedAt = (e, list, torchOnly) => list.some(t => !t.hidden && (!torchOnly || t.torch) && CAI.looking(t.x, t.z, t.yaw || 0, !!t.torch, e.pos.x, e.pos.z) && clear(g, t.x, t.z, e.pos.x, e.pos.z));

    /* ---------- textures: drawn once on canvases ---------- */
    function tex(c, repeat, srgb) {
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (repeat) t.repeat.set(repeat[0], repeat[1]);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    }
    function normalFrom(hc, strength) {
      const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
      const c = makeCanvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
      const hgt = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const sx = (hgt(x + 1, y - 1) + 2 * hgt(x + 1, y) + hgt(x + 1, y + 1)) - (hgt(x - 1, y - 1) + 2 * hgt(x - 1, y) + hgt(x - 1, y + 1));
        const sy = (hgt(x - 1, y + 1) + 2 * hgt(x, y + 1) + hgt(x + 1, y + 1)) - (hgt(x - 1, y - 1) + 2 * hgt(x, y - 1) + hgt(x + 1, y - 1));
        let nx = -sx * strength, ny = -sy * strength, nz = 1; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const i = (y * w + x) * 4; d[i] = (nx * .5 + .5) * 255; d[i + 1] = (ny * .5 + .5) * 255; d[i + 2] = (nz * .5 + .5) * 255; d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }
    const pair = size => { const a = makeCanvas(size, size), b = makeCanvas(size, size); return [a, a.getContext('2d'), b, b.getContext('2d')]; };
    const grime = (ctx, S, n, color, alpha) => { for (let i = 0; i < n; i++) { ctx.globalAlpha = alpha * Math.random(); ctx.fillStyle = color; ctx.fillRect(Math.random() * S, Math.random() * S, rand(1, 3), rand(1, 3)); } ctx.globalAlpha = 1; };
    // Cut stone in courses: warm grey ashlar, every block its own shade, dark joints, soot down from the top and a
    // rust-red tide mark low down. The colour map, then a height map for the normals.
    function ashlar(tone) {
      const S = 512, [c, ctx, hc, hx] = pair(S), [r0, g0, b0] = tone;
      ctx.fillStyle = '#1b1714'; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#222'; hx.fillRect(0, 0, S, S);
      const rows = 8, rh = S / rows;
      for (let r = 0; r < rows; r++) {
        let x = r % 2 ? -rand(30, 70) : 0;
        while (x < S) {
          const w = rand(80, 150), k = rand(.72, 1.12), y = r * rh;
          const col = `rgb(${r0 * k | 0},${g0 * k | 0},${b0 * k | 0})`;
          ctx.fillStyle = col; ctx.fillRect(x + 3, y + 3, w - 6, rh - 6);
          // a softer face: lighter middle, darker arrises
          const gr = ctx.createLinearGradient(x, y, x, y + rh); gr.addColorStop(0, 'rgba(255,240,220,.05)'); gr.addColorStop(1, 'rgba(0,0,0,.22)');
          ctx.fillStyle = gr; ctx.fillRect(x + 3, y + 3, w - 6, rh - 6);
          hx.fillStyle = `rgb(${190 + rand(-30, 30) | 0},0,0)`; hx.fillRect(x + 4, y + 4, w - 8, rh - 8);
          hx.fillStyle = 'rgba(255,255,255,.12)'; hx.fillRect(x + 10, y + 9, w - 20, rh - 18);
          // chips and cracks
          for (let i = 0; i < 3; i++) { ctx.strokeStyle = 'rgba(10,8,6,.55)'; ctx.lineWidth = rand(.6, 1.4); ctx.beginPath(); let px = x + rand(8, w - 8), py = y + rand(6, rh - 6); ctx.moveTo(px, py); for (let s = 0; s < 4; s++) { px += rand(-12, 12); py += rand(-7, 7); ctx.lineTo(px, py); } ctx.stroke(); }
          x += w;
        }
      }
      grime(ctx, S, 9000, '#000', .35); grime(hx, S, 6000, '#000', .5);
      for (let i = 0; i < 26; i++) { const x = rand(0, S), w = rand(4, 22), gr = ctx.createLinearGradient(0, 0, 0, rand(120, 420)); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(x, 0, w, S); }
      const tide = ctx.createLinearGradient(0, S * .8, 0, S); tide.addColorStop(0, 'rgba(70,14,8,0)'); tide.addColorStop(1, 'rgba(70,14,8,.45)'); ctx.fillStyle = tide; ctx.fillRect(0, S * .8, S, S * .2);
      return { map: tex(c, null, true), normal: tex(normalFrom(hc, 2.4)) };
    }
    // Flagstones, worn smooth in the middle and black in the joints.
    function flags() {
      const S = 512, [c, ctx, hc, hx] = pair(S);
      ctx.fillStyle = '#100d0b'; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#111'; hx.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 128) for (let x = 0; x < S; x += 128) {
        const parts = Math.random() < .3 ? [[x, y, 128, 64], [x, y + 64, 128, 64]] : [[x, y, 128, 128]];
        for (const [px, py, w, h] of parts) {
          const k = rand(.65, 1.05); ctx.fillStyle = `rgb(${92 * k | 0},${84 * k | 0},${76 * k | 0})`; ctx.fillRect(px + 3, py + 3, w - 6, h - 6);
          hx.fillStyle = `rgb(${180 + rand(-25, 25) | 0},0,0)`; hx.fillRect(px + 4, py + 4, w - 8, h - 8);
          if (Math.random() < .45) { ctx.strokeStyle = 'rgba(8,6,5,.8)'; hx.strokeStyle = '#000'; ctx.lineWidth = hx.lineWidth = rand(1, 2.2); ctx.beginPath(); hx.beginPath(); let qx = px + rand(10, w - 10), qy = py + 4; ctx.moveTo(qx, qy); hx.moveTo(qx, qy); while (qy < py + h - 6) { qx += rand(-14, 14); qy += rand(8, 20); ctx.lineTo(qx, qy); hx.lineTo(qx, qy); } ctx.stroke(); hx.stroke(); }
        }
      }
      grime(ctx, S, 12000, '#000', .3); grime(ctx, S, 3000, '#6b5a48', .25);
      return { map: tex(c, null, true), normal: tex(normalFrom(hc, 2)) };
    }
    // Living tissue: dark red meat, veins that glow (the emissive map), a wet sheen.
    function flesh() {
      const S = 512, [c, ctx, ec, ex] = pair(S);
      ctx.fillStyle = '#3a0907'; ctx.fillRect(0, 0, S, S); ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
      for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(${90 + rand(0, 60) | 0},${rand(5, 25) | 0},${rand(8, 30) | 0},${rand(.1, .4)})`; ctx.beginPath(); ctx.arc(rand(0, S), rand(0, S), rand(3, 22), 0, 7); ctx.fill(); }
      for (let i = 0; i < 70; i++) {
        let x = rand(0, S), y = rand(0, S), a = rand(0, 6.3), w = rand(1.5, 5);
        for (let s = 0; s < 40 && w > .3; s++) {
          const nx = x + Math.cos(a) * 8, ny = y + Math.sin(a) * 8;
          for (const [cx, col, wide] of [[ctx, `rgba(120,10,30,.9)`, w + 2], [ctx, `rgba(255,70,40,.55)`, w * .5], [ex, `rgba(255,${80 + rand(0, 60) | 0},40,1)`, w * .6]]) { cx.strokeStyle = col; cx.lineWidth = wide; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(nx, ny); cx.stroke(); }
          x = (nx + S) % S; y = (ny + S) % S; a += rand(-.5, .5); w *= .96;
        }
      }
      return { map: tex(c, null, true), emissive: tex(ec, null, true) };
    }
    // Rough rock for the cavern over the drop.
    function rock() {
      const S = 256, [c, ctx, hc, hx] = pair(S);
      ctx.fillStyle = '#231e1a'; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#777'; hx.fillRect(0, 0, S, S);
      for (let i = 0; i < 500; i++) { const x = rand(0, S), y = rand(0, S), r = rand(4, 26), k = rand(.6, 1.3); ctx.fillStyle = `rgba(${48 * k | 0},${40 * k | 0},${34 * k | 0},.5)`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); hx.fillStyle = `rgba(${rand(0, 255) | 0},0,0,.3)`; hx.beginPath(); hx.arc(x, y, r, 0, 7); hx.fill(); }
      grime(ctx, S, 4000, '#000', .4);
      return { map: tex(c, null, true), normal: tex(normalFrom(hc, 3)) };
    }
    // A sign on a small bell, and the order they are rung in, painted on the wall of the Belfry of Whispers.
    function sign(ctx, kind, x, y, s, color) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath();
      if (kind === 'moon') { ctx.arc(0, 0, 34, .5, 5.8); ctx.arc(14, 0, 26, 5.2, 1.1, true); ctx.closePath(); ctx.fill(); }
      else if (kind === 'eye') { ctx.moveTo(-40, 0); ctx.quadraticCurveTo(0, -36, 40, 0); ctx.quadraticCurveTo(0, 36, -40, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill(); }
      else if (kind === 'hand') { ctx.moveTo(-18, 36); ctx.lineTo(-18, -4); for (const fx of [-18, -6, 6, 18]) { ctx.moveTo(fx, 0); ctx.lineTo(fx, fx === -18 ? -20 : -36 + Math.abs(fx) * .4); } ctx.moveTo(18, 36); ctx.lineTo(18, -4); ctx.moveTo(-18, 36); ctx.lineTo(18, 36); ctx.moveTo(18, 12); ctx.lineTo(34, -6); ctx.stroke(); }
      else { ctx.moveTo(-34, 24); ctx.lineTo(-34, -14); ctx.lineTo(-17, 6); ctx.lineTo(0, -28); ctx.lineTo(17, 6); ctx.lineTo(34, -14); ctx.lineTo(34, 24); ctx.closePath(); ctx.stroke(); }
      ctx.restore();
    }
    function plaqueTexture(order) {
      const c = makeCanvas(512, 256), ctx = c.getContext('2d');
      ctx.fillStyle = '#1a1310'; ctx.fillRect(0, 0, 512, 256); grime(ctx, 512, 6000, '#3a2a20', .4);
      ctx.strokeStyle = '#6a3a22'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, 492, 236);
      order.forEach((k, i) => {
        const x = 70 + i * 124, y = 112;
        ctx.fillStyle = '#c9a36a'; ctx.font = 'bold 34px serif'; ctx.textAlign = 'center'; ctx.fillText(['I', 'II', 'III', 'IV'][i], x, 214);
        sign(ctx, SIGNS[k], x, y, 1, '#e4c58a');
      });
      ctx.globalAlpha = .5; ctx.fillStyle = '#5a0b08'; for (let i = 0; i < 7; i++) { const x = rand(20, 492); ctx.fillRect(x, rand(10, 60), rand(2, 5), rand(60, 200)); } ctx.globalAlpha = 1;
      return tex(c, null, true);
    }
    function signTexture(kind) {
      const c = makeCanvas(128, 128), ctx = c.getContext('2d');
      ctx.fillStyle = '#20160f'; ctx.fillRect(0, 0, 128, 128); sign(ctx, kind, 64, 64, 1.1, '#e4c58a');
      return tex(c, null, true);
    }
    // The station's enamel sign, the conductor's notice on the door.
    function boardTexture(lines, bg, fg, w = 512, h = 128) {
      const c = makeCanvas(w, h), ctx = c.getContext('2d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); grime(ctx, w, 1800, '#000000', .25);
      ctx.strokeStyle = fg; ctx.lineWidth = 5; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      lines.forEach((t, i) => { ctx.font = (i ? '' : 'bold ') + Math.round(h * (i ? .16 : .34)) + 'px serif'; ctx.fillText(t, w / 2, h * (lines.length === 1 ? .52 : i ? .76 : .4)); });
      return tex(c, null, true);
    }
    // Soft round glow for sprites (flames, embers, beacons).
    function glowTexture() {
      const c = makeCanvas(64, 64), ctx = c.getContext('2d'), gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,220,170,.8)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }

    let mats = null;
    function materials() {
      if (mats) return mats;
      const wall = ashlar([118, 104, 92]), tower = ashlar([96, 86, 80]), fl = flags(), meat = flesh(), rk = rock();
      const std = o => new THREE.MeshStandardMaterial(o);
      const glow = glowTexture();
      mats = {
        wall: std({ map: wall.map, normalMap: wall.normal, roughness: .86, metalness: 0 }),
        tower: std({ map: tower.map, normalMap: tower.normal, roughness: .88, metalness: 0, color: 0xcfc4bc }),
        floor: std({ map: fl.map, normalMap: fl.normal, roughness: .8, metalness: 0 }),
        vault: std({ map: wall.map, normalMap: wall.normal, roughness: .95, metalness: 0, color: 0x8a7e74 }),
        rock: std({ map: rk.map, normalMap: rk.normal, roughness: .95, metalness: 0, color: 0xb8aaa0 }),
        trim: std({ color: 0x8f8072, roughness: .7, metalness: 0, vertexColors: true }),
        flesh: std({ map: meat.map, emissiveMap: meat.emissive, emissive: 0xff2a12, emissiveIntensity: 1.4, roughness: .32, metalness: 0 }),
        artery: std({ map: meat.map, emissiveMap: meat.emissive, emissive: 0xff2a12, emissiveIntensity: 1.2, roughness: .35, metalness: 0 }),
        dead: std({ color: 0x2a2420, roughness: .9, metalness: 0 }),
        bronze: std({ color: 0x7a5530, roughness: .38, metalness: .85, emissive: 0x120804 }),
        iron: std({ color: 0x2b2724, roughness: .62, metalness: .7 }),
        wood: std({ color: 0x3a2a1c, roughness: .9, metalness: 0 }),
        wax: std({ color: 0xe0d6bc, roughness: .5, metalness: 0, emissive: 0x2a1606, vertexColors: true }),
        cloth: std({ color: 0x3b3530, roughness: 1, metalness: 0, side: THREE.DoubleSide }),
        water: std({ color: 0x0a0f10, roughness: .05, metalness: .2, transparent: true, opacity: .88 }),
        grate: std({ color: 0x1b1715, roughness: .6, metalness: .6, emissive: 0xff4a10, emissiveIntensity: 0 }),
        abyss: new THREE.MeshBasicMaterial({ color: 0x2a0602, fog: false }),
        flame: new THREE.MeshBasicMaterial({ color: 0xffa04a, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }),
        beacon: new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
        window: new THREE.MeshBasicMaterial({ color: 0x3a0804, side: THREE.DoubleSide }),
        rune: new THREE.MeshBasicMaterial({ color: 0xff5a22, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false }),
        ring: new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
        sprite: new THREE.SpriteMaterial({ map: glow, color: 0xffa860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
        glow
      };
      // The same names for the parts the rebuilt halls use, then the kit's real surfaces over all of them.
      Object.assign(mats, { wallUV: mats.wall, web: mats.vault, rockUV: mats.rock, timber: mats.wood, slab: mats.rock });
      const k = kitLooks();
      if (k) Object.assign(mats, k, { vault: k.web, slab: k.wall });
      return mats;
    }

    /* ---------- geometry helpers ---------- */
    function merge(parts) {
      let count = 0; const flat = parts.map(p => { const geo = p.geo.index ? p.geo.toNonIndexed() : p.geo; count += geo.attributes.position.count; return { ...p, geo }; });
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3);
      const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0;
      for (const p of flat) {
        const P = p.geo.attributes.position, Nn = p.geo.attributes.normal, U = p.geo.attributes.uv; nm.getNormalMatrix(p.m);
        for (let i = 0; i < P.count; i++, o++) {
          v.set(P.getX(i), P.getY(i), P.getZ(i));
          const c = typeof p.c === 'function' ? p.c(v) : p.c || [1, 1, 1];
          v.applyMatrix4(p.m); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
          if (Nn) { n.set(Nn.getX(i), Nn.getY(i), Nn.getZ(i)).applyMatrix3(nm).normalize(); nor[o * 3] = n.x; nor[o * 3 + 1] = n.y; nor[o * 3 + 2] = n.z; }
          if (U) { uv[o * 2] = U.getX(i) * (p.uv || 1); uv[o * 2 + 1] = U.getY(i) * (p.uv || 1); }
          col[o * 3] = c[0]; col[o * 3 + 1] = c[1]; col[o * 3 + 2] = c[2];
        }
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    }
    const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    function quad(list, a, b, c, d, u0, u1, v0, v1) { list.push([a, b, c, d, u0, u1, v0, v1]); }
    function quads(list) {
      const pos = [], uv = [], idx = [];
      for (const [a, b, c, d, u0, u1, v0, v1] of list) {
        const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals(); return geo;
    }
    // A bell's outline, turned: shoulder, waist, the flared lip.
    function bellGeometry(size) {
      const pts = [[0, 1.0], [.22, .99], [.34, .93], [.38, .8], [.4, .55], [.46, .3], [.58, .1], [.66, 0], [.6, -.02], [.48, .04]].map(([x, y]) => new THREE.Vector2(x * size, y * size * 1.15));
      return new THREE.LatheGeometry(pts, 28);
    }
    // A shape of rough rock: a squashed, jittered ball.
    function boulder(r, seed) {
      const geo = new THREE.IcosahedronGeometry(r, 1), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = .78 + .35 * Math.abs(Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453 % 1); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .8, p.getZ(i) * k); }
      geo.computeVertexNormals(); return geo;
    }
    const uvScale = (geo, sx, sy = sx) => { const u = geo.attributes.uv; if (u) { for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * sx, u.getY(i) * sy); u.needsUpdate = true; } return geo; };
    const noise3 = (x, y, z) => Math.sin(x * 1.7 + y * .3) * Math.cos(z * 1.3 - x * .4) * .5 + Math.sin(x * .37 + z * .53 + y * .9) * .5;
    // A plane of rock, roughened along its normal.
    function rockPlane(w, h, sw, sh, amp) {
      const geo = new THREE.PlaneGeometry(w, h, sw, sh), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, noise3(x * .35, y * .35, x * .2 - y * .1) * amp + noise3(x * 1.3, y * 1.1, 2) * amp * .25); }
      geo.computeVertexNormals(); return uvScale(geo, w / 6, h / 6);
    }

    /* ---------- the look: real surfaces, light baked into the stone, flames drawn by a shader ---------- */
    // Surfaces come from the landscape kit (photo-scanned cathedral stone, cave rock, flagstones, rusted iron, old timber);
    // without it the level keeps the canvas textures above. The light of every torch, candle and brazier is baked once
    // into a map over the floor plan (three heights, stopped by the walls) that the stone shows as emissive: pools of
    // firelight round each flame and deep dark between. The heart's pulse adds its red to the rotunda in the same pass.
    const TX = typeof self !== 'undefined' && self.TSL ? self.TSL : null;
    const KIT = TX && typeof self !== 'undefined' && self.HollowLandscape && self.HollowLandscape.kit ? self.HollowLandscape.kit : null;
    const rich = () => quality() !== 'low';
    const BAKE = { x0: -6, z0: -12, w: 118, h: 146, scale: 6, layers: [.4, 2.8, 7], gain: 2.8 };
    const bakeLights = [];               // {x, y, z, i, r, cold}: what the light map is baked from
    let bakeTex = null, bakeNode = null, heartU = null;
    const glowAt = (x, y, z, i, r = 9, cold = false) => bakeLights.push({ x, y, z, i, r, cold });
    function bakeNodeFor() {
      if (bakeNode || !TX) return bakeNode;
      const T = TX, p = T.positionWorld, res = rich() ? .5 : .75, W = Math.ceil(BAKE.w / res), H = Math.ceil(BAKE.h / res);
      bakeTex = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      bakeTex.magFilter = bakeTex.minFilter = THREE.LinearFilter; bakeTex.generateMipmaps = false; bakeTex.needsUpdate = true;
      heartU = T.uniform(0);
      const s = T.texture(bakeTex, p.xz.sub(T.vec2(BAKE.x0, BAKE.z0)).div(T.vec2(BAKE.w, BAKE.h)));
      const [l0, l1, l2] = BAKE.layers;
      const a = s.r.mul(s.r), b = s.g.mul(s.g), c = s.b.mul(s.b);
      const low = T.mix(a, b, T.clamp(p.y.sub(l0).div(l1 - l0), 0, 1)), high = T.mix(b, c, T.clamp(p.y.sub(l1).div(l2 - l1), 0, 1));
      let warm = T.select(p.y.lessThan(l1), low, high).mul(T.clamp(T.float(1.7).sub(p.y.div(10)), 0, 1)).mul(BAKE.scale * BAKE.gain);
      warm = warm.div(warm.mul(.4).add(1));   // a soft knee: pools stay bright, the stone right by a flame does not burn white
      if (rich()) warm = warm.mul(T.mx_noise_float(T.vec3(p.x.mul(.35), p.z.mul(.35), T.time.mul(1.6))).mul(.16).add(1));
      const cold = s.a.mul(s.a).mul(BAKE.scale);
      const dc = T.length(p.xz.sub(T.vec2(CENTRE.x, CENTRE.z))), dh = T.length(p.sub(T.vec3(CENTRE.x, 5.4, CENTRE.z)));
      const heart = heartU.mul(T.smoothstep(R + 2.5, R - .5, dc)).div(dh.div(5.5).pow(2).add(1));
      // the red of the drop under the stair, climbing the cavern walls from far below
      const abyss = T.smoothstep(14, -30, p.y).mul(T.smoothstep(27.4, 28.6, p.x)).mul(T.smoothstep(77.6, 76.4, p.x)).mul(T.smoothstep(27.2, 25.8, p.z)).mul(1.4);
      bakeNode = T.vec3(1, .5, .22).mul(warm).add(T.vec3(.32, .48, .8).mul(cold)).add(T.vec3(.85, .07, .035).mul(heart)).add(T.vec3(1, .16, .06).mul(abyss));
      return bakeNode;
    }
    const lit = mat => { const b = bakeNodeFor(); if (b && mat.isNodeMaterial) mat.emissiveNode = TX.diffuseColor.rgb.mul(b); return mat; };
    // The bake: every texel of the plan gathers the flames it can see (walls of solid cells stop light; the cavern and the
    // station beyond the grid are open), at three heights, packed as sqrt for precision in the dark.
    function bake() {
      if (!bakeTex) return;
      const W = bakeTex.image.width, H = bakeTex.image.height, sx = BAKE.w / W, sz = BAKE.h / H;
      const acc = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)];
      const solid = (x, z) => { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
        if (cz < 0 || cx >= 9 && cx <= 25 && cz <= 8) return false;            // the cavern is open air
        if (cz >= N) return Math.abs(x - at(17)) > 2.2 && (z < 106 || x < 45);  // the stair down to the platform
        if (cx < 0 || cx >= N) return true;
        return MAP[cz][cx] === 1 && !GATE_CELLS.some(([a, b]) => a === cx && b === cz) && !DOOR_CELLS.some(([a, b]) => a === cx && b === cz); };
      for (const e of bakeLights) {
        const i0 = Math.max(0, Math.floor((e.x - e.r - BAKE.x0) / sx)), i1 = Math.min(W - 1, Math.ceil((e.x + e.r - BAKE.x0) / sx));
        const j0 = Math.max(0, Math.floor((e.z - e.r - BAKE.z0) / sz)), j1 = Math.min(H - 1, Math.ceil((e.z + e.r - BAKE.z0) / sz));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = BAKE.x0 + (i + .5) * sx, z = BAKE.z0 + (j + .5) * sz, dx = x - e.x, dz = z - e.z, d2 = dx * dx + dz * dz;
          if (d2 > e.r * e.r) continue;
          const d = Math.sqrt(d2), steps = Math.floor(d / .45);
          let seen = true;
          for (let k = 1; k < steps; k++) { const t = k * .45; if (t < .5 || d - t < .75) continue; if (solid(e.x + dx * t / d, e.z + dz * t / d)) { seen = false; break; } }
          if (!seen) continue;
          const win = (1 - d2 / (e.r * e.r)) ** 2, o = j * W + i;
          if (e.cold) { acc[3][o] += e.i * win / (1 + d2 / 9); continue; }
          BAKE.layers.forEach((ly, L) => { const dy = e.y - ly; acc[L][o] += e.i * win / (1 + (d2 + dy * dy) / 2.6); });
        }
      }
      const data = bakeTex.image.data;
      for (let o = 0; o < W * H; o++) for (let c = 0; c < 4; c++) data[o * 4 + c] = Math.round(255 * Math.sqrt(Math.min(1, acc[c][o] / BAKE.scale)));
      bakeTex.needsUpdate = true;
    }
    // Light carried by real point lights near the viewer, and by the bake everywhere: a torch on a wall, a candle, ...
    const fire = (x, y, z, i = 1, r = 9) => glowAt(x, y, z, i, r);

    // The kit's surfaces, wet where water runs down the rock and pools on the flags.
    let looks = null;
    function kitLooks() {
      if (looks || !KIT) return looks;
      const T = TX, p = T.positionWorld, wetting = rich();
      const wetOf = kind => {
        if (!wetting) return null;
        if (kind === 'floor') return T.smoothstep(.12, .5, T.mx_noise_float(T.vec3(p.x.mul(.16), 1.7, p.z.mul(.16))).add(T.mx_noise_float(T.vec3(p.x.mul(.6), 4.1, p.z.mul(.6))).mul(.3)));
        return T.smoothstep(0, .45, T.mx_noise_float(T.vec3(p.x.add(p.z).mul(.8), p.y.mul(.09), p.z.sub(p.x).mul(.25)))).mul(T.clamp(T.float(1.3).sub(p.y.div(14)), .25, 1));
      };
      const surf = (set, o, wetKind, wet = 1) => {
        const w = wetKind ? wetOf(wetKind) : null;
        const mat = KIT.surface(set, Object.assign({}, o, w ? { color: c => c.mul(T.float(1).sub(w.mul(.45 * wet))), roughness: r => T.mix(r, T.float(.1), w.mul(.85 * wet)) } : {}));
        mat.vertexColors = true;
        return lit(mat);
      };
      const node = (o, colorNode) => { const mat = new THREE.MeshStandardNodeMaterial(o); if (colorNode) mat.colorNode = colorNode; mat.vertexColors = !!o.vertexColors; return lit(mat); };
      const verd = T.smoothstep(.1, .6, T.mx_noise_float(p.mul(2.3)).add(T.normalWorld.y.mul(.35)));
      looks = {
        wall: surf('cathedral_stone', { scale: 2.6, tint: 0xb09c8c, rough: [.5, .95] }, 'wall', .6),
        wallUV: surf('cathedral_stone', { mapping: 'uv', tint: 0xb09c8c, rough: [.5, .95] }, 'wall', .6),
        tower: surf('cathedral_stone', { scale: 3, tint: 0x8c7e74, rough: [.55, 1] }, 'wall', .9),
        trim: surf('smooth_stone', { scale: 1.6, tint: 0xc4b2a0, rough: [.4, .9] }, 'wall', .4),
        web: surf('smooth_stone', { mapping: 'uv', tint: 0x9a887a, rough: [.6, 1] }, null),
        floor: surf('pavers', { mapping: 'top', scale: 2.6, tint: 0xd8c8b8, bright: 1.5, rough: [.3, .85] }, 'floor', .7),
        rock: surf('cave_rock', { scale: 5, tint: 0xd0b2a0, bright: 2.6, rough: [.22, .8] }, 'wall', 1),
        rockUV: surf('cave_rock', { mapping: 'uv', tint: 0xd0b2a0, bright: 2.6, rough: [.22, .8] }, 'wall', 1),
        iron: surf('rusty_iron', { scale: 1.2, metal: .5, tint: 0x9a887a, rough: [.4, .85] }, null),
        timber: surf('old_timber', { mapping: 'uv', tint: 0x9a7a60, rough: [.55, .95] }, null),
        bronze: node({ metalness: .85, roughness: .36 }, T.mix(T.vec3(.32, .2, .09), T.vec3(.16, .3, .24), verd)),
        wax: node({ color: 0xd8ccb0, roughness: .5, metalness: 0, vertexColors: true }),
        cloth: node({ color: 0x5a1c16, roughness: 1, metalness: 0, side: THREE.DoubleSide })
      };
      return looks;
    }

    /* ---------- the batch: static parts gathered per region and material, merged at the end ---------- */
    // Regions far from the viewer (past the fog's reach) are hidden as a whole.
    const REGIONS = { rot: [28, 28, 77, 77], nar: [38, 72, 67, 106], sta: [44, 98, 72, 130], wcl: [0, 24, 31, 81], ecl: [74, 24, 105, 81],
      ash: [0, 0, 28, 28], chn: [77, 0, 105, 28], wsp: [0, 77, 28, 105], drw: [77, 77, 105, 105], cav: [26, -12, 79, 31] };
    const CAST = new Set();             // the merged halls cast no shadows (props, doors and bells do)
    const batches = new Map();
    const IDENT = new THREE.Matrix4();
    // The long cloisters are cut in three (north, middle, south): from the rotunda only their middle shows through its door.
    const SPLIT = { wcl: 1, ecl: 1 }, partAt = (region, z) => SPLIT[region] ? (z < 36 ? 'n' : z > 69 ? 's' : 'm') : '';
    const _bc = new THREE.Vector3();
    const put = (region, mat, geo, m = IDENT, c = null) => {
      let part = '';
      if (SPLIT[region]) { if (m !== IDENT) part = partAt(region, m.elements[14]); else { geo.computeBoundingBox(); part = partAt(region, geo.boundingBox.getCenter(_bc).z); } }
      const key = region + '|' + mat + '|' + part; let b = batches.get(key); if (!b) batches.set(key, b = []); b.push({ geo, m, c }); };
    function flush(m) {
      for (const [key, parts] of batches) {
        const [region, k, part] = key.split('|'), mat = k.replace('!', '');   // 'trim!': the same surface, casting shadows
        const mesh = new THREE.Mesh(merge(parts), m[mat] || m.wall); mesh.receiveShadow = true; mesh.castShadow = CAST.has(mat) || k.endsWith('!'); mesh.name = 'heart:' + region + '|' + k + (part ? ':' + part : '');
        mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.userData.region = region; mesh.userData.part = part; arch.add(mesh);
      }
      batches.clear();
    }
    // What can be seen from where: the halls open into each other only through a few doors (the cathedral door shuts
    // the narthex off until it opens). Everything regional lives in one group per region; the ones that cannot be
    // seen from the viewer's region, or are past the fog, are hidden as a whole. The heart's light is dimmed where its
    // hall cannot be seen.
    const SEES = { rot: 'rot nar wcl ecl cav', nar: 'nar sta rot', wcl: 'wcl rot ash wsp', ecl: 'ecl rot chn drw', ash: 'ash wcl', chn: 'chn ecl', drw: 'drw ecl', wsp: 'wsp wcl', cav: 'cav rot', sta: 'sta nar' };
    const zones = {};
    const regionAt = (x, z) => z > 103 ? 'sta' : z < 0 ? 'cav' : Math.hypot(x - CENTRE.x, z - CENTRE.z) < R + 1.5 ? 'rot' : regionOf(Math.max(0, Math.min(N - 1, cellOf(x))), Math.max(0, Math.min(N - 1, cellOf(z))));
    // After the build: every regional child of the architecture into its region's group.
    const zoneParts = {};                // region -> { n, m, s } groups inside its zone (the split cloisters)
    const zoneOf = (region, part) => part && zoneParts[region] ? zoneParts[region][part] : zones[region] || arch;
    function zoneAll() {
      for (const r of Object.keys(REGIONS)) { zones[r] = new THREE.Group(); zones[r].name = 'heart-zone:' + r;
        if (SPLIT[r]) { zoneParts[r] = {}; for (const k of ['n', 'm', 's']) { const g2 = new THREE.Group(); g2.name = 'heart-zone:' + r + ':' + k; zones[r].add(g2); zoneParts[r][k] = g2; } } }
      const c = new THREE.Vector3();
      for (const o of arch.children.slice()) {
        if (o === flameSprite) continue;
        let r = o.userData.region, part = o.userData.part;
        if (!r || part === undefined) { if (o.isMesh && !o.isInstancedMesh && o.position.lengthSq() < 1e-6 && o.geometry) { o.geometry.computeBoundingBox(); o.geometry.boundingBox.getCenter(c); } else c.copy(o.position); r = r || regionAt(c.x, c.z); part = partAt(r, c.z); }
        arch.remove(o); zoneOf(r, part).add(o);
      }
      for (const r of Object.keys(zones)) arch.add(zones[r]);
    }
    let cullT = 0, heartSeen = 1, camRef = null, camFor = null;
    const seenNow = new Set(), _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
    // The openings one region is seen through from another: a box round each doorway, deep enough to hold anyone
    // standing in it. A region beyond a doorway is drawn only while that doorway is in view (checked every frame, so
    // turning never shows a hall arriving).
    const PORTALS = (() => {
      const B = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
      const d0 = Math.sqrt(R * R - (DOOR + .05) ** 2), lo = d0 - .3, hi = d0 + 2.4, w = DOOR + .2, top = 10.8, C = CENTRE;
      return { 'rot wcl': B(C.x - hi, 0, C.z - w, C.x - lo, top, C.z + w), 'ecl rot': B(C.x + lo, 0, C.z - w, C.x + hi, top, C.z + w),
        'nar rot': B(C.x - w, 0, C.z + lo, C.x + w, top, C.z + hi), 'cav rot': B(at(16) - 1.7, 0, 9 * CELL - .6, at(18) + 1.7, 13, 9 * CELL + .6),
        'nar sta': B(at(17) - 2.6, -4, 103 - .4, at(17) + 2.6, 5, N * CELL + .4),
        'ash wcl': B(at(5) - 1.7, 0, 9 * CELL - .6, at(5) + 1.7, 4.5, 9 * CELL + .6), 'wcl wsp': B(at(5) - 1.7, 0, 26 * CELL - .6, at(5) + 1.7, 4.5, 26 * CELL + .6),
        'chn ecl': B(at(29) - 1.7, 0, 9 * CELL - .6, at(29) + 1.7, 4.5, 9 * CELL + .6), 'drw ecl': B(at(29) - 1.7, 0, 26 * CELL - .6, at(29) + 1.7, 4.5, 26 * CELL + .6) };
    })();
    // A doorway is in view when the eye stands in it, or when what is left of either face of its box, cut by the six
    // planes of the view, is not empty (exact, where a box-against-planes test lets doorways behind the eye through).
    const _faces = new Map(), _eye = new THREE.Box3();
    const facesOf = b => { let f = _faces.get(b); if (f) return f;
      const ax = b.max.x - b.min.x < b.max.z - b.min.z ? 'x' : 'z', V = (x, y, z) => new THREE.Vector3(x, y, z);
      f = [b.min[ax], b.max[ax]].map(k => ax === 'x' ? [V(k, b.min.y, b.min.z), V(k, b.min.y, b.max.z), V(k, b.max.y, b.max.z), V(k, b.max.y, b.min.z)]
        : [V(b.min.x, b.min.y, k), V(b.max.x, b.min.y, k), V(b.max.x, b.max.y, k), V(b.min.x, b.max.y, k)]);
      _faces.set(b, f); return f; };
    function clipped(poly, planes) {
      for (const pl of planes) { const out = [];
        for (let i = 0; i < poly.length; i++) { const a = poly[i], b2 = poly[(i + 1) % poly.length], da = pl.distanceToPoint(a), db = pl.distanceToPoint(b2);
          if (da >= 0) out.push(a); if ((da >= 0) !== (db >= 0)) out.push(a.clone().lerp(b2, da / (da - db))); }
        if (!out.length) return false; poly = out; }
      return true;
    }
    const portalSeen = (b, eye) => _eye.copy(b).expandByScalar(.25).containsPoint(eye) || facesOf(b).some(f => clipped(f, _fr.planes));
    const portalOf = (a, b) => PORTALS[a < b ? a + ' ' + b : b + ' ' + a];
    let cullHere = 'nar';
    function cull(v, dt) {
      if (!v || !zones.rot) return;
      cullT -= dt;
      if (cullT <= 0) {
        cullT = .2;
        const here = cullHere = regionAt(v.x, v.z); seenNow.clear(); for (const r of SEES[here].split(' ')) seenNow.add(r);
        if (here === 'nar' && v.z > 28 * CELL - .2 && doorOpen <= 0) seenNow.delete('rot');
        if (here === 'nar' && st.stage === 'escape') seenNow.add('cav');
        heartSeen = seenNow.has('rot') ? (here === 'wcl' || here === 'ecl' ? .55 : 1) : .08;
        const far = quality() === 'low' ? 60 : 78;
        for (const r of Object.keys(zones)) { const [x0, z0, x1, z1] = REGIONS[r], dx = Math.max(x0 - v.x, 0, v.x - x1), dz = Math.max(z0 - v.z, 0, v.z - z1);
          if (dx * dx + dz * dz > far * far) seenNow.delete(r); }
      }
      // the doorways in view this frame
      if (camFor !== v) { camFor = v; camRef = env.scene && env.scene.children.find(o => o.isCamera && o.position === v) || null; }
      const cam = camRef;
      if (cam) { cam.updateMatrixWorld(); _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); }
      for (const [r, g2] of Object.entries(zones)) {
        let on = seenNow.has(r);
        if (on && cam && r !== cullHere) { const p = portalOf(cullHere, r); if (p) on = portalSeen(p, cam.position); }
        g2.visible = on;
        // a split cloister seen from the rotunda: only its middle, through the door
        if (zoneParts[r]) { const all = cullHere !== 'rot'; zoneParts[r].n.visible = zoneParts[r].s.visible = all; }
      }
    }

    /* ---------- flames: every one in the level in a single draw ---------- */
    // Camera-facing quads; the shader draws a licking tongue of fire with a white core and a warm halo, each flame on
    // its own clock. Per flame: centre, size (w, h; 0 puts it out) and a seed. sconces[] keep their old meaning.
    const flameList = [];                // {x, y, z, w, h, seed, sconce}
    let flameSprite = null, flamePos = null, flameSize = null;
    // (x, y, z) is the wick: the quad is centred above it so the tongue (h tall, w wide) stands on it.
    const flame = (x, y, z, h = .3, w = h * .45, sconce = null) => { flameList.push({ x, y: y + h * .484, z, sw: w * 2.5, sh: h * 1.61, seed: Math.random(), sconce }); return flameList.length - 1; };
    function makeFlames() {
      const n = Math.max(1, flameList.length);
      flamePos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); flameSize = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
      const seeds = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
      flameList.forEach((f, i) => { flamePos.setXYZ(i, f.x, f.y, f.z); flameSize.setXY(i, f.sw, f.sh); seeds.setX(i, f.seed); });
      if (!TX) {   // no node materials: the old cones
        const geo = new THREE.ConeGeometry(.11, .42, 6, 1, true).translate(0, .21, 0);
        flameSprite = new THREE.InstancedMesh(geo, materials().flame, n);
        flameList.forEach((f, i) => flameSprite.setMatrixAt(i, M(f.x, f.y - f.sh * .3, f.z, 0, 0, 0, f.sw / .55, f.sh / .65, f.sw / .55)));
        arch.add(flameSprite); return;
      }
      const T = TX, seed = T.instancedBufferAttribute(seeds), u = T.uv();
      const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      mat.positionNode = T.instancedBufferAttribute(flamePos); mat.scaleNode = T.instancedBufferAttribute(flameSize);
      const t = T.time.add(seed.mul(31));
      // q: the flame's own frame, base at the origin, tip at y = 1.
      const qy = u.y.sub(.2).div(.62), sway = T.sin(t.mul(7.3)).mul(.07).add(T.sin(t.mul(12.9).add(qy.mul(5))).mul(.05)).mul(qy.max(0).pow(1.6));
      const qx = u.x.sub(.5).div(.2).sub(sway.mul(5));
      const width = T.select(qy.lessThan(.22), T.sqrt(T.float(1).sub(qy.sub(.22).div(.42).pow(2)).max(0)), T.float(1).sub(qy.sub(.22).div(.8)).max(0).pow(1.3));
      const d = T.abs(qx).div(width.max(.001)), lick = T.float(1).add(T.sin(t.mul(17).add(qy.mul(9))).mul(.06));
      const body = T.smoothstep(1, .25, d).mul(T.smoothstep(-.25, .05, qy)).mul(T.smoothstep(1.02, .7, qy.div(lick)));
      const core = T.smoothstep(.6, 0, d).mul(T.smoothstep(.75, .1, qy)).mul(T.smoothstep(-.2, .1, qy));
      const halo = T.exp(T.length(u.sub(T.vec2(.5, .36)).mul(T.vec2(1.25, 1))).mul(-7)).mul(.55);
      const flick = T.sin(t.mul(23)).mul(.06).add(T.sin(t.mul(9.7)).mul(.08)).add(1);
      const col = T.mix(T.vec3(1, .3, .06), T.vec3(1, .78, .42), core).mul(body.mul(2.4)).add(T.vec3(1, .9, .7).mul(core.mul(1.6))).add(T.vec3(1, .42, .12).mul(halo));
      mat.colorNode = T.vec4(col.mul(flick), 1);
      flameSprite = new THREE.Sprite(mat); flameSprite.count = n; flameSprite.frustumCulled = false; flameSprite.name = 'heart:flames';
      arch.add(flameSprite);
    }
    // Flames on falling stone go out; a sconce's flame follows its slab down.
    function flicker(dt) {
      for (const s of sconces) s.flicker = (s.flicker || 0) + dt * rand(12, 22);
      if (!flamePos) return;
      let moved = false;
      flameList.forEach((f, i) => {
        const s = f.sconce; if (!s) return;
        const sl = s.slab !== undefined ? slabs[s.slab] : null, y = sl ? sl.mesh.position.y : 0;
        const out = s.out && (!sl || sl.mesh.position.y < -3);
        if (out !== !!f.out || y !== (f.dy || 0)) { f.out = out; f.dy = y; moved = true;
          if (flameSprite.isSprite) { flamePos.setY(i, f.y + y); flameSize.setXY(i, out ? 0 : f.sw, out ? 0 : f.sh); }
          else flameSprite.setMatrixAt(i, M(f.x, f.y + y - f.sh * .3, f.z, 0, 0, 0, out ? 0 : f.sw / .55, out ? 0 : f.sh / .65, out ? 0 : f.sw / .55)); }
      });
      if (moved) { flamePos.needsUpdate = flameSize.needsUpdate = true; if (flameSprite.isInstancedMesh) flameSprite.instanceMatrix.needsUpdate = true; }
    }

    /* ---------- props: real models, instanced, arriving when they load ---------- */
    const propList = new Map();          // name -> [{m, region}]
    const prop = (name, region, x, y, z, ry = 0, s = 1, rx = 0, rz = 0, sy = s, sz = s) => {
      let l = propList.get(name); if (!l) propList.set(name, l = []);
      l.push({ m: M(x, y, z, rx, ry, rz, s, sy, sz), region });
    };
    let propsLoading = null;
    function loadProps() {
      if (propsLoading || typeof window === 'undefined' || !propList.size) return propsLoading;
      propsLoading = (async () => {
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        let decoder = null; try { decoder = (await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder; } catch (e) { decoder = null; }
        const loader = new GLTFLoader(); if (decoder) loader.setMeshoptDecoder(decoder);
        const base = new URL('models/heart/', SCRIPT || location.href), m = materials();
        const mm = new THREE.Matrix4();
        await Promise.all([...propList].map(async ([name, list]) => {
          try {
            const gltf = await loader.loadAsync(stamped(new URL(name + '.glb', base).href));
            gltf.scene.updateMatrixWorld(true);
            const meshes = []; gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
            const groups = new Map(); for (const it of list) { const key = it.region + '|' + partAt(it.region, it.m.elements[14]); let g2 = groups.get(key); if (!g2) groups.set(key, g2 = []); g2.push(it); }
            for (const o of meshes) {
              const mat = name === 'bell' ? m.bronze : name === 'chains' ? m.iron : propMaterial(o.material, name);
              for (const [key, items] of groups) {
                const [region, part] = key.split('|');
                const im = new THREE.InstancedMesh(o.geometry, mat, items.length);
                items.forEach((it, i) => im.setMatrixAt(i, mm.multiplyMatrices(it.m, o.matrixWorld)));
                im.castShadow = CASTS.has(name) && region !== 'cav'; im.receiveShadow = true;
                im.computeBoundingSphere(); im.matrixAutoUpdate = false; im.name = 'heart:' + name;
                zoneOf(region, part).add(im);
              }
            }
            for (const fn of propWait.get(name) || []) fn(meshes);
          } catch (error) { console.warn('[The Hollow] heart: prop skipped:', name, error); }
        }));
      })().catch(error => { console.warn('[The Hollow] heart: props unavailable:', error); });
      return propsLoading;
    }
    const CASTS = new Set(['statue', 'sarcophagus', 'brazier', 'pillar']);   // the props that throw the torch's shadow
    const propWait = new Map();          // name -> callbacks given the model's meshes (the bells hung in their frames)
    const whenProp = (name, fn) => { let l = propWait.get(name); if (!l) propWait.set(name, l = []); l.push(fn); if (!propList.has(name)) propList.set(name, []); };
    function propMaterial(src, name) {
      if (!TX || !src || src.isNodeMaterial) return src;
      const out = new THREE.MeshStandardNodeMaterial();
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'roughness', 'metalness', 'transparent', 'alphaTest', 'side', 'normalScale']) if (src[k] !== undefined && src[k] !== null) out[k] = src[k];
      out.color.copy(src.color);
      if (name === 'candles' || name === 'candle') out.color.multiply(new THREE.Color(0xb8a888));
      if (name === 'skulls') out.color.multiply(new THREE.Color(0x8a8278));
      if (name === 'statue' || name === 'pillar' || name === 'sarcophagus') out.color.multiplyScalar(.8);
      return lit(out);
    }

    /* ---------- geometry ---------- */
    // A pointed (gothic) arch of span w and rise r: its height at u along the span; two arcs that meet at the apex.
    const pointed = (u, w, r) => { const rho = (r * r + w * w / 4) / w, k = Math.min(u, w - u); return Math.sqrt(Math.max(0, rho * rho - (k - rho) * (k - rho))); };
    // Points of a pointed arch from (ax, az) to (bx, bz) in plan, springing at y0.
    const archPts = (ax, az, bx, bz, y0, rise, n = 14) => { const w = Math.hypot(bx - ax, bz - az), out = [];
      for (let i = 0; i <= n; i++) { const t = i / n; out.push(new THREE.Vector3(ax + (bx - ax) * t, y0 + pointed(t * w, w, rise), az + (bz - az) * t)); } return out; };
    // A moulding swept along points: a tube, its radius r (a number or r(t)), with uvs in metres for the 'uv' surfaces.
    function sweep(pts, r, radial = 6, segs = 0, closed = false) {
      const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), n = segs || Math.max(4, Math.ceil(curve.getLength() / (rich() ? .65 : 1)));
      const frames = curve.computeFrenetFrames(n, closed), pos = [], uv = [], idx = [], len = curve.getLength(), P = new THREE.Vector3();
      for (let i = 0; i <= n; i++) {
        const t = i / n; curve.getPointAt(t, P); const rr = typeof r === 'function' ? r(t) : r, N0 = frames.normals[i], B0 = frames.binormals[i];
        for (let j = 0; j <= radial; j++) { const a = j / radial * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
          pos.push(P.x + rr * (c * N0.x + s * B0.x), P.y + rr * (c * N0.y + s * B0.y), P.z + rr * (c * N0.z + s * B0.z)); uv.push(j / radial * rr * 6.3 / 1.6, t * len / 1.6); }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals(); return geo;
    }
    // A beam of timber along x, its grain along its length (uvs in metres: v runs along the beam).
    function beam(len, w, h) {
      const geo = new THREE.BoxGeometry(len, h, w), p = geo.attributes.position, u = geo.attributes.uv, n = geo.attributes.normal;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), across = Math.abs(n.getY(i)) > .5 ? z : Math.abs(n.getZ(i)) > .5 ? y : z;
        u.setXY(i, across / 1.4 + .37 * Math.abs(n.getX(i)), x / 1.4); }
      return geo;
    }
    // A groin vault over a bay: four webs, each the barrel that springs from one edge, meeting along the diagonals; its
    // height at (x, z) is the higher of the two pointed barrels. uvs in metres. Ribs (diagonals, transverse and wall
    // arches) go to the trim.
    function vault(region, x0, z0, x1, z1, y0, rise, ribs = 'xz', n = rich() ? 10 : 6) {
      const wx = x1 - x0, wz = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const hAt = (x, z) => y0 + Math.max(pointed(Math.min(wx, Math.max(0, x - x0)), wx, rise), pointed(Math.min(wz, Math.max(0, z - z0)), wz, rise));
      const pos = [], uv = [], idx = [];
      const edges = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]];
      for (const [ax, az, bx, bz] of edges) {
        const o = pos.length / 3, el = Math.hypot(bx - ax, bz - az);
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
          const a = i / n, s = j / n, ex = ax + (bx - ax) * a, ez = az + (bz - az) * a, x = ex + (cx - ex) * s, z = ez + (cz - ez) * s;
          pos.push(x, hAt(x, z), z); uv.push(a * el / 3.2, s * Math.hypot(cx - ex, cz - ez) * 1.3 / 3.2);
        }
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = o + i * (n + 1) + j, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      if (geo.attributes.normal.getY(Math.floor(n / 2) * (n + 1) + 1) > 0) { const ix = geo.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } geo.computeVertexNormals(); }
      put(region, 'web', geo);
      const rr = rich() ? 5 : 4, rib = pts => put(region, 'trim', sweep(pts, .17, rr), IDENT, [.92, .86, .8]);
      const line = (ax, az, bx, bz, k = 16) => { const out = []; for (let i = 0; i <= k; i++) { const t = i / k, x = ax + (bx - ax) * t, z = az + (bz - az) * t; out.push(new THREE.Vector3(x, hAt(x, z) - .1, z)); } return out; };
      rib(line(x0, z0, x1, z1)); rib(line(x1, z0, x0, z1));                       // diagonals
      if (ribs.includes('x')) { rib(line(x0 + .05, z0 + .2, x1 - .05, z0 + .2)); rib(line(x0 + .05, z1 - .2, x1 - .05, z1 - .2)); }   // transverse arches
      if (ribs.includes('z')) { rib(line(x0 + .2, z0 + .05, x0 + .2, z1 - .05)); rib(line(x1 - .2, z0 + .05, x1 - .2, z1 - .05)); }   // wall arches
      // a boss where the ribs cross
      put(region, 'trim', new THREE.SphereGeometry(.42, 8, 6), M(cx, y0 + rise - .2, cz, 0, 0, 0, 1, .6, 1), [.85, .78, .7]);
      return hAt;
    }
    // A pointed barrel vault along a corridor (axis 'x' or 'z'), with a transverse rib every `every` metres.
    function barrel(region, x0, z0, x1, z1, y0, rise, axis, every = 3, n = rich() ? 14 : 8) {
      const along = axis === 'x' ? x1 - x0 : z1 - z0, span = axis === 'x' ? z1 - z0 : x1 - x0, pos = [], uv = [], idx = [], m = Math.max(1, Math.ceil(along / 3));
      for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
        const a = i / m * along, u = j / n * span, y = y0 + pointed(u, span, rise);
        if (axis === 'x') pos.push(x0 + a, y, z0 + u); else pos.push(x0 + u, y, z0 + a);
        uv.push(a / 3.2, j / n * span * 1.5 / 3.2);
      }
      for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      if (geo.attributes.normal.getY(Math.floor(n / 2)) > 0) { const ix = geo.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } geo.computeVertexNormals(); }
      put(region, 'web', geo);
      for (let a = every / 2; a < along; a += every) {
        const pts = axis === 'x' ? archPts(x0 + a, z0 + .15, x0 + a, z1 - .15, y0 - .05, rise - .12) : archPts(x0 + .15, z0 + a, x1 - .15, z0 + a, y0 - .05, rise - .12);
        put(region, 'trim', sweep(pts, .2, rich() ? 5 : 4), IDENT, [.9, .84, .78]);
      }
    }
    // An engaged shaft against a wall, with base and capital: where the ribs come down.
    function shaft(region, x, z, h, r = .22) {
      put(region, 'trim', new THREE.CylinderGeometry(r, r, h, rich() ? 8 : 6, 1, true), M(x, h / 2, z), [.86, .8, .74]);
      put(region, 'trim', new THREE.CylinderGeometry(r * 1.9, r * 1.1, .45, 8), M(x, h + .1, z), [.9, .84, .78]);
      put(region, 'trim', new THREE.CylinderGeometry(r * 1.6, r * 1.8, .4, 8), M(x, .2, z), [.75, .7, .65]);
    }

    /* ---------- the cathedral, built once ---------- */
    const arch = new THREE.Group(); arch.name = 'heart-architecture'; group.add(arch);
    const live = new THREE.Group(); live.name = 'heart-live'; group.add(live);
    const emitters = [];                 // light sources the few real lights are handed to: {x, y, z, color, level()}
    let heartMesh = null, heartInner = null, dais = null, plaque = null, gateMesh = null, waterMesh = null, sluiceWheel = null, flames = null;
    const arteries = [], windows = [], altarFx = [], ventFx = [], winchFx = [], chimeFx = [], bells = [], beacons = [], slabs = [], sconces = [];
    let chainBell = null, chainLinks = [], veinMat = null;
    let doorLeaves = [], doorOpen = 0, doorTarget = 0, keyMesh = null, lockGlow = null;
    const ROTUNDA_TOP = 14, DOME = 15;
    const isRotunda = (cx, cz) => cx >= 9 && cx <= 25 && cz >= 9 && cz <= 25 && Math.hypot(at(cx) - CENTRE.x, at(cz) - CENTRE.z) < R + .6 && !(cz === 9);
    const inStairZone = (cx, cz) => cx >= 9 && cx <= 25 && cz <= 8;
    const isCell = (list, cx, cz) => list.some(([a, b]) => a === cx && b === cz);
    const regionOf = (cx, cz) => inStairZone(cx, cz) ? 'cav' : cz >= 32 && cx >= 13 && cx <= 21 ? 'nar' : isRotunda(cx, cz) || cz === 9 && cx >= 16 && cx <= 18 ? 'rot'
      : cz >= 25 && cx >= 13 && cx <= 21 ? 'nar' : cz <= 8 ? (cx <= 12 ? 'ash' : 'chn') : cz >= 26 ? (cx <= 12 ? 'wsp' : 'drw') : cx <= 12 ? 'wcl' : cx >= 22 ? 'ecl' : 'rot';
    // A torch in an iron bracket on the wall, its flame at y, facing (nx, nz) (into the room).
    function torch(region, x, y, z, nx, nz, extra = {}) {
      const a = Math.atan2(nx, nz), iron = [.75, .66, .6];
      put(region, 'iron', new THREE.BoxGeometry(.2, .46, .05), M(x - nx * .22, y - .62, z - nz * .22, 0, a, 0), iron);
      put(region, 'iron', new THREE.CylinderGeometry(.022, .022, .38, 5), M(x - nx * .11, y - .46, z - nz * .11, .62, a, 0), iron);
      put(region, 'iron', new THREE.CylinderGeometry(.085, .045, .16, 7, 1, true), M(x, y - .25, z), iron);
      put(region, 'timber', new THREE.CylinderGeometry(.04, .03, .46, 5), M(x, y - .28, z), [.32, .25, .2]);
      const s = Object.assign({ x, y, z }, extra); sconces.push(s);
      flame(x, y - .1, z, .46, .2, s);
      if (s.slab === undefined) fire(x, y, z, 1.05, 9.5);
      return s;
    }
    const wallLight = (cx, cz, dx, dz, y = 3) => { if (solidCell(MAP, cx + dx, cz + dz)) torch(regionOf(cx, cz), at(cx) + dx * (CELL / 2 - .3), y, at(cz) + dz * (CELL / 2 - .3), -dx, -dz); };
    // Candles: a cluster of three (model), lit; flames on its wicks. A single melted stub.
    const WICKS = [[-.003, .42, -.02], [-.073, .218, .022], [.069, .282, .028]];
    function candles(region, x, y, z, ry = rand(0, 6.3), s = rand(.8, 1.15), light = .5) {
      prop('candles', region, x, y, z, ry, s);
      const c = Math.cos(ry), sn = Math.sin(ry);
      for (const [wx, wy, wz] of WICKS) flame(x + (wx * c + wz * sn) * s, y + wy * s, z + (-wx * sn + wz * c) * s, .075 * s, .03 * s);
      if (light) fire(x, y + .4, z, light, 6);
    }
    function candle(region, x, y, z, light = .22) {
      prop('candle', region, x, y, z, rand(0, 6.3), rand(.8, 1.2));
      flame(x - .01, y + .115, z - .02, .07, .028);
      if (light) fire(x, y + .2, z, light, 4.5);
    }

    function heightOf(cx, cz) {
      const x = at(cx), z = at(cz);
      if (inStairZone(cx, cz)) return 0;
      if (isRotunda(cx, cz)) return -1;
      for (const k of ['ash', 'chains', 'whispers', 'drowned']) if (inArea(k, x, z)) return 22;
      if (inArea('narthex', x, z)) return 16;
      if (isCell(BACK_CELLS, cx, cz)) return 6;
      if (TOWERS.some(t => t.door[0] === cx && t.door[1] === cz)) return 7;
      if ((cx <= 3 || cx >= 31) && cz >= 10 && cz <= 24) return 9.5;    // the side chapels
      if (inArea('processional', x, z) || isCell(DOOR_CELLS, cx, cz)) return 13;
      return 11;                                                        // cloisters, the side doors, the gate's passage
    }
    // Walls, floors and (towers, the stair back) flat ceilings of every open cell; the rest is vaulted.
    function cells() {
      const open = (cx, cz) => !solidCell(MAP, cx, cz) || isCell(GATE_CELLS, cx, cz) || isCell(DOOR_CELLS, cx, cz);
      const lists = new Map(), L = k => { let l = lists.get(k); if (!l) lists.set(k, l = []); return l; };
      const T = 4, plinth = rich();
      for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) {
        if (!open(cx, cz) || inStairZone(cx, cz) && !isCell(GATE_CELLS, cx, cz)) continue;
        const h = isCell(GATE_CELLS, cx, cz) ? 11 : heightOf(cx, cz), reg = regionOf(cx, cz), tower = h > 15 && h < 23 && !inArea('narthex', at(cx), at(cz));
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL;
        const inside = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].every(([x, z]) => Math.hypot(x - CENTRE.x, z - CENTRE.z) < R);
        if (!inside && !inWater(at(cx), at(cz), 1)) quad(L(reg + '|floor'), [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], x0 / T, x1 / T, z1 / T, z0 / T);
        if (h < 0) continue;
        if (tower || h === 6) quad(L(reg + (tower ? '|rock' : '|wall')), [x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], x0 / T, x1 / T, z0 / T, z1 / T);
        const list = L(reg + (tower ? '|tower' : '|wall'));
        const face = (nx, nz, a, b, u0, u1, ix, iz) => {
          let lo = 0;
          if (cx === 17 && cz === 33 && nz === 34) return;              // the stair back up runs on into the dark
          if (open(nx, nz)) {
            if (inStairZone(nx, nz)) return;                            // the cavern has no walls of cells
            const h2 = isCell(GATE_CELLS, nx, nz) ? 11 : heightOf(nx, nz);
            if (h2 < 0 || h2 >= h) return;
            lo = h2;
          }
          // the jagged cell edges behind the round wall are never seen
          const mx = (a[0] + b[0]) / 2 - CENTRE.x, mz = (a[2] + b[2]) / 2 - CENTRE.z, md = Math.hypot(mx, mz);
          if (md > R - .6 && md < R + 4.6 && !(Math.abs(mx) < DOOR + .1 || Math.abs(mz) < DOOR + .1)) return;
          quad(list, [b[0], lo, b[2]], [a[0], lo, a[2]], [a[0], h, a[2]], [b[0], h, b[2]], u1, u0, lo / T, h / T);   // facing into the cell
          // a chamfered plinth along the foot of the wall
          if (plinth && lo === 0 && !inWater(at(cx), at(cz), 1)) put(reg, 'trim', new THREE.BoxGeometry(CELL, .42, .16), M((a[0] + b[0]) / 2 + ix * .06, .21, (a[2] + b[2]) / 2 + iz * .06, 0, ix ? Math.PI / 2 : 0, 0), [.62, .57, .52]);
        };
        face(cx, cz - 1, [x1, 0, z0], [x0, 0, z0], x1 / T, x0 / T, 0, 1);
        face(cx, cz + 1, [x0, 0, z1], [x1, 0, z1], x0 / T, x1 / T, 0, -1);
        face(cx - 1, cz, [x0, 0, z0], [x0, 0, z1], z0 / T, z1 / T, 1, 0);
        face(cx + 1, cz, [x1, 0, z1], [x1, 0, z0], z1 / T, z0 / T, -1, 0);
      }
      const tint = { ash: [.5, .46, .44], drw: [.78, .84, .8], cav: [.8, .76, .72] };
      for (const [key, l] of lists) { const [reg] = key.split('|'); put(reg, key.split('|')[1], quads(l), IDENT, tint[reg] || [1, 1, 1]); }
    }

    // The round hall: flagstones round the dais, the wall with its blind arcade, lancets and string courses, eight
    // clustered piers carrying pointed arches and the ribs of a dome hewn from raw rock, the red eye at its crown.
    function rotunda() {
      const C = CENTRE, segs = rich() ? 96 : 56, gap = Math.asin((DOOR + .05) / R), at2 = (a, r, y) => new THREE.Vector3(C.x + Math.sin(a) * r, y, C.z + Math.cos(a) * r);
      const floor = new THREE.CircleGeometry(R + .4, segs); floor.rotateX(-Math.PI / 2);
      put('rot', 'floor', floor, M(C.x, .012, C.z));
      // inlaid bands of darker stone, the old rune circle between them
      for (const [r0, r1, c] of [[6.0, 6.5, .45], [12.3, 12.8, .5], [R - 1.6, R - 1.0, .42]]) put('rot', 'trim', new THREE.RingGeometry(r0, r1, segs).rotateX(-Math.PI / 2), M(C.x, .02, C.z), [c, c * .9, c * .85]);
      const rune = new THREE.Mesh(new THREE.RingGeometry(R - 2.25, R - 2.05, segs).rotateX(-Math.PI / 2), materials().rune); rune.position.set(C.x, .03, C.z); arch.add(rune);
      // The wall, in four arcs between the doors: stone with uvs in metres (seen from within).
      const wall = (r, y0, y1, a0, a1) => {
        const n = Math.max(4, Math.ceil((a1 - a0) * r / 1.2)), pos = [], uv = [], idx = [];
        for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (const y of [y0, y1]) { const p = at2(a, r, y); pos.push(p.x, p.y, p.z); uv.push(a * r / 2.6, y / 2.6); } }
        for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
        if (geo.attributes.normal.getX(0) * Math.sin(a0) + geo.attributes.normal.getZ(0) * Math.cos(a0) > 0) { const ix = geo.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } geo.computeVertexNormals(); }
        return geo;
      };
      const windowsAt = TOWERS.map(t => Math.atan2(t.bell.x - C.x, t.bell.z - C.z));
      const near = (a, list, d) => list.some(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < d);
      const rr = rich() ? 5 : 4;
      for (let k = 0; k < 4; k++) {
        const a0 = k * Math.PI / 2 + gap, a1 = (k + 1) * Math.PI / 2 - gap;
        put('rot', 'wallUV', wall(R, 0, ROTUNDA_TOP + .3, a0, a1));
        // plinth, string course and cornice
        const ring = (r, y, t, c) => { const pts = []; for (let i = 0; i <= 24; i++) pts.push(at2(a0 + (a1 - a0) * i / 24, r, y)); put('rot', 'trim', sweep(pts, t, rr), IDENT, c); };
        ring(R - .05, .3, .34, [.6, .55, .5]); ring(R - .08, 7.1, .2, [.85, .79, .72]); ring(R - .15, ROTUNDA_TOP - .15, .42, [.8, .74, .66]);
        // the blind arcade: engaged shafts every 3.6 m with pointed arches between; lancets above
        const n = Math.max(2, Math.round((a1 - a0) * R / 3.6)), step = (a1 - a0) / n;
        for (let i = 0; i <= n; i++) {
          const a = a0 + i * step, p = at2(a, R - .18, 0);
          shaft('rot', p.x, p.z, 4.3, .17);
          if (i < n) { const b = at2(a + step, R - .18, 0); put('rot', 'trim', sweep(archPts(p.x, p.z, b.x, b.z, 4.55, 2.3, 12), .13, rr), IDENT, [.86, .8, .74]); }
          // upper zone: a window toward a tower where there is one, else a blind lancet every other bay
          if (i < n && i % 2 === 1 && rich()) {
            const am = a + step / 2;
            if (near(am, windowsAt, step * .9)) continue;
            const l = at2(am - .045, R - .14, 0), r2 = at2(am + .045, R - .14, 0);
            for (const q of [l, r2]) put('rot', 'trim', new THREE.CylinderGeometry(.09, .09, 3.6, 6), M(q.x, 9.4, q.z), [.84, .78, .72]);
            put('rot', 'trim', sweep(archPts(l.x, l.z, r2.x, r2.z, 11.2, 1.7, 10), .1, 5), IDENT, [.84, .78, .72]);
          }
        }
      }
      // Each doorway: a wall panel round a pointed arch, three orders of moulding, shafts in the jambs, a torch each side.
      const W = DOOR + 1.3, span = DOOR * 2, spring = 4.3, rise = 6.1, d0 = Math.sqrt(R * R - (DOOR + .05) ** 2) - .05;
      const shape = new THREE.Shape(); shape.moveTo(-W, 0); shape.lineTo(-DOOR, 0); shape.lineTo(-DOOR, spring);
      for (let i = 1; i <= 16; i++) { const u = i / 16 * span; shape.lineTo(-DOOR + u, spring + pointed(u, span, rise)); }
      shape.lineTo(DOOR, 0); shape.lineTo(W, 0); shape.lineTo(W, ROTUNDA_TOP + .3); shape.lineTo(-W, ROTUNDA_TOP + .3); shape.closePath();
      const panel = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false, curveSegments: 4 });
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2, sx = Math.sin(a), sz = Math.cos(a), px = (u, dd = 0) => [C.x + sx * (d0 + dd) + sz * u, C.z + sz * (d0 + dd) - sx * u];
        const [x0, z0] = px(0); put('rot', 'wall', panel, M(x0, 0, z0, 0, a, 0));
        for (let o = 0; o < (rich() ? 3 : 2); o++) {
          const w2 = DOOR + .2 + o * .32, [ax, az] = px(-w2, -.1 - o * .06), [bx, bz] = px(w2, -.1 - o * .06);
          put('rot', 'trim', sweep(archPts(ax, az, bx, bz, spring, rise + o * .32, 18), .16, rr), IDENT, [.9 - o * .05, .84 - o * .05, .76 - o * .05]);
          for (const s of [-1, 1]) { const [qx, qz] = px(s * w2, -.1 - o * .06); shaft('rot', qx, qz, spring, .15); }
        }
        for (const s of [-1, 1]) { const [qx, qz] = px(s * (DOOR + 1.15), -.3); torch('rot', qx, 3.2, qz, -sx, -sz); }
      }
      // The piers: a drum ringed with eight shafts, a moulded base, a capital; pointed arches from pier to pier and out
      // to the wall, and a rib up the dome to the eye.
      const crown = ROTUNDA_TOP + DOME, cap = 12.2, domeY = r => ROTUNDA_TOP + DOME * Math.sqrt(Math.max(0, 1 - (r / R) ** 2));
      PILLARS.forEach((p, i) => {
        const pierH = cap - .5;
        put('rot', 'trim!', new THREE.CylinderGeometry(.74, .74, pierH, rich() ? 16 : 10), M(p.x, pierH / 2, p.z), [.82, .76, .7]);
        for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 + Math.PI / 8; put('rot', 'trim!', new THREE.CylinderGeometry(.19, .19, pierH, 6), M(p.x + Math.sin(a) * .78, pierH / 2, p.z + Math.cos(a) * .78), [.88, .82, .76]); }
        put('rot', 'trim', new THREE.CylinderGeometry(1.12, 1.22, .55, 8), M(p.x, .275, p.z, 0, Math.PI / 8, 0), [.6, .55, .5]);
        put('rot', 'trim', new THREE.CylinderGeometry(1.0, 1.1, .3, 16), M(p.x, .7, p.z), [.7, .64, .58]);
        put('rot', 'trim', new THREE.CylinderGeometry(1.25, .95, .75, 16), M(p.x, cap - .3, p.z), [.86, .8, .72]);
        put('rot', 'trim', new THREE.BoxGeometry(2.3, .28, 2.3), M(p.x, cap + .1, p.z, 0, Math.atan2(p.x - C.x, p.z - C.z), 0), [.8, .74, .66]);
        const a = Math.atan2(p.x - C.x, p.z - C.z), q = PILLARS[(i + 1) % 8];
        // to the next pier
        put('rot', 'trim', sweep(archPts(p.x, p.z, q.x, q.z, cap + .2, 6.9, 20), .34, rr), IDENT, [.86, .8, .72]);
        // out to the wall, onto a corbel
        const w = at2(a, R - .35, 0);
        put('rot', 'trim', sweep(archPts(p.x, p.z, w.x, w.z, cap + .2, 3, 12), .28, rr), IDENT, [.84, .78, .7]);
        put('rot', 'trim', new THREE.BoxGeometry(.9, .6, .6), M(w.x, cap, w.z, 0, a, 0), [.8, .74, .66]);
        // up the dome
        const pts = []; for (let s = 0; s <= 14; s++) { const t = s / 14, r = 17.2 * (1 - t) + 3.6 * t; pts.push(at2(a, r, Math.max(cap + .4, domeY(r) - .45))); }
        pts[0].y = cap + .3; put('rot', 'trim', sweep(pts, .36, rr), IDENT, [.8, .74, .66]);
        // a torch on the pier's face toward the heart
        const f = Math.atan2(C.x - p.x, C.z - p.z); torch('rot', p.x + Math.sin(f) * 1.05, 3.4, p.z + Math.cos(f) * 1.05, Math.sin(f), Math.cos(f));
      });
      // The dome: raw rock, wet, a ring of masonry round the eye.
      const hole = Math.asin(3.3 / R), dome = new THREE.SphereGeometry(R + .2, rich() ? 72 : 40, rich() ? 22 : 12, 0, Math.PI * 2, hole, Math.PI / 2 - hole);
      { const p = dome.attributes.position, u = dome.attributes.uv, v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); const up = v.y / R, n = v.clone().normalize();
          const k = 1 + (noise3(n.x * 6, n.y * 6, n.z * 6) * .035 + noise3(n.x * 17, n.y * 15, n.z * 16) * .012) * Math.min(1, up * 4) * Math.min(1, (1 - up) * 6);
          p.setXYZ(i, v.x * k, v.y * k * DOME / R, v.z * k); u.setXY(i, u.getX(i) * Math.PI * 2 * R / 5, u.getY(i) * R * 1.6 / 5); }
        const ix = dome.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } dome.computeVertexNormals(); }
      put('rot', 'rockUV', dome, M(C.x, ROTUNDA_TOP, C.z));
      { const pts = []; for (let i = 0; i <= 32; i++) pts.push(at2(i / 32 * Math.PI * 2, 3.35, crown - .5)); put('rot', 'trim', sweep(pts, .5, rr, 32, true), IDENT, [.7, .64, .58]); }
      // The oculus: a red eye of light at the top of the dome, and in it the black moon with its burning ring.
      const eye = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32).rotateX(Math.PI / 2), materials().window); eye.position.set(C.x, crown + .3, C.z); arch.add(eye); windows.push({ mesh: eye, tower: -1 });
      const moon = new THREE.Mesh(new THREE.CircleGeometry(2.35, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x040102, fog: false }));
      moon.position.set(C.x + .25, crown + .2, C.z - .15); arch.add(moon);
      const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: materials().glow, color: 0xff2a10, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      corona.scale.setScalar(9); corona.position.set(C.x, crown + .4, C.z); arch.add(corona);
      // Four tall lancets, one toward each tower, dark blood until its bell rings: two lights under a pointed head, a
      // mullion and Y tracery.
      for (const t of TOWERS) {
        const a = Math.atan2(t.bell.x - C.x, t.bell.z - C.z), s = new THREE.Shape();
        s.moveTo(-1.05, 0); s.lineTo(1.05, 0); s.lineTo(1.05, 4.2); for (let i = 1; i <= 12; i++) { const u = i / 12 * 2.1; s.lineTo(1.05 - u, 4.2 + pointed(u, 2.1, 1.9)); } s.closePath();
        const mat = materials().window.clone(); mat.color.setHex(0x30090a);
        const w = new THREE.Mesh(new THREE.ShapeGeometry(s, 8), mat), p = at2(a, R - .1, 7.6); w.position.copy(p); w.rotation.y = a + Math.PI; arch.add(w);
        windows.push({ mesh: w, tower: t.id });
        const l = at2(a + .052, R - .2, 0), r2 = at2(a - .052, R - .2, 0), m2 = at2(a, R - .2, 0);
        put('rot', 'trim', sweep([new THREE.Vector3(l.x, 7.6, l.z), new THREE.Vector3(l.x, 11.8, l.z), ...archPts(l.x, l.z, r2.x, r2.z, 11.8, 1.9, 12).slice(1, -1), new THREE.Vector3(r2.x, 11.8, r2.z), new THREE.Vector3(r2.x, 7.6, r2.z)], .16, 5), IDENT, [.86, .8, .74]);
        put('rot', 'trim', new THREE.CylinderGeometry(.07, .07, 5, 5), M(m2.x, 10.1, m2.z), [.8, .74, .68]);
        put('rot', 'trim', sweep(archPts(at2(a + .05, R - .2, 0).x, at2(a + .05, R - .2, 0).z, m2.x, m2.z, 11.1, 1.1, 8), .06, 4), IDENT, [.8, .74, .68]);
        put('rot', 'trim', sweep(archPts(m2.x, m2.z, at2(a - .05, R - .2, 0).x, at2(a - .05, R - .2, 0).z, 11.1, 1.1, 8), .06, 4), IDENT, [.8, .74, .68]);
        put('rot', 'trim', new THREE.BoxGeometry(2.6, .25, .5), M(p.x - Math.sin(a) * .1, 7.45, p.z - Math.cos(a) * .1, 0, a, 0), [.78, .72, .66]);
      }
      // Chandeliers on chains over the altars.
      ALTARS.forEach(al => chandelier('rot', al.x + (C.x - al.x) * .12, 9.6, al.z + (C.z - al.z) * .12, crown - 1));
    }
    // A chandelier hung at y on a chain from ytop: model, candle flames on its two rings, its light baked and real.
    function chandelier(region, x, y, z, ytop) {
      prop('chandelier', region, x, y, z, rand(0, 6.3), 1);
      const chain = ytop - y; if (chain > .2) put(region, 'iron', new THREE.CylinderGeometry(.035, .035, chain, 4), M(x, y + chain / 2, z), [.5, .45, .42]);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; flame(x + Math.sin(a) * .97, y - 1.74, z + Math.cos(a) * .97, .09, .035); }
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; flame(x + Math.sin(a) * .55, y - 1.38, z + Math.cos(a) * .55, .085, .033); }
      fire(x, y - 1.6, z, 1.6, 11);
      emitters.push({ x, y: y - 1.6, z, color: 0xffa860, level: () => .9 });
    }

    // The heart on its dais, wet and veined, the four arteries that climb from it into the dome toward the towers, and
    // the veins it has sent out across the floor and up the piers.
    function fleshLook(o = {}) {
      if (!TX) return null;
      const T = TX, p = T.positionLocal.mul(o.scale || 1.1), full = rich();
      // meat: dark and wet, marbled with fat; vessels: the thin winding zero lines of a warped noise (a main tree) and of
      // a finer one (branches), dark and proud of the surface, the blood in them showing red as the heart beats
      const n = T.mx_fractal_noise_float(p.mul(.8), full ? 3 : 2, 2, .5), m01 = n.mul(.5).add(.5);
      const q = p.mul(.72), warp = T.mx_noise_float(q.mul(1.9).add(3.3)).mul(.45), a1 = T.abs(T.mx_noise_float(q.add(warp)));
      const v1 = T.smoothstep(.026, .006, a1), crease = T.smoothstep(.16, .02, a1);
      const v2 = full ? T.smoothstep(.02, .004, T.abs(T.mx_noise_float(p.mul(2.5).add(warp.mul(2)).add(4.1)))).mul(.85) : T.float(0);
      const fat = T.smoothstep(.45, .8, T.mx_noise_float(p.mul(.42).add(7.3)));
      const bruise = T.smoothstep(.1, .6, T.mx_noise_float(p.mul(.3).add(1.7)));
      const meat = T.mix(T.mix(T.vec3(.045, .011, .011), T.vec3(.17, .038, .032), m01.pow(1.3)), T.vec3(.055, .016, .03), bruise.mul(.6)).mul(T.float(1).sub(crease.mul(.45)));
      const col = T.mix(T.mix(meat, T.vec3(.34, .25, .15), fat.mul(.4)), T.vec3(.04, .012, .035), T.max(v1, v2));
      const Mat = full && o.wet ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial;
      const mat = new Mat({ emissive: o.emissive ?? 0xff2a12, emissiveIntensity: o.intensity ?? 1.4, roughness: .3, metalness: 0, side: o.side || THREE.FrontSide });
      if (mat.isMeshPhysicalMaterial) { mat.clearcoat = .3; mat.clearcoatRoughness = .28; }
      mat.colorNode = T.materialColor.rgb.mul(col);
      mat.roughnessNode = T.float(.24).add(m01.mul(.26)).add(fat.mul(.25));
      mat.emissiveNode = T.materialEmissive.mul(v1.mul(.26).add(v2.mul(.07)).add(crease.mul(.045)).add(.004));
      const h = v1.mul(.8).add(v2.mul(.4)).sub(crease.mul(.25)).add(n.mul(.3)), dpx = T.positionView.dFdx(), dpy = T.positionView.dFdy(), nv = T.normalView;
      const r1 = dpy.cross(nv), r2 = nv.cross(dpx), det = dpx.dot(r1), k = o.bump ?? .05;
      const grad = r1.mul(h.dFdx().mul(k)).add(r2.mul(h.dFdy().mul(k))).mul(T.sign(det));
      mat.normalNode = T.normalize(T.abs(det).mul(nv).sub(grad));
      return mat;
    }
    // A vessel: a tube along points whose radius runs from r0 to r1.
    const vessel = (pts, r0, r1, radial = 7) => sweep(pts, t => r0 + (r1 - r0) * Math.pow(t, .8), radial);
    function heart() {
      const m = materials(), C = CENTRE;
      const steps = [];
      for (let i = 0; i < 3; i++) steps.push({ geo: new THREE.CylinderGeometry(HEART_R - i * .7, HEART_R - i * .7 + .12, .45, 48), m: M(C.x, .225 + i * .45, C.z), c: [.6 - i * .04, .55 - i * .04, .5 - i * .04] });
      for (const s of steps) put('rot', 'trim', s.geo, s.m, s.c);
      dais = { position: new THREE.Vector3(C.x, 0, C.z) };
      // Candles and skulls heaped on the steps.
      const ring = (r, y, n, fn) => { for (let i = 0; i < n; i++) { const a = (i + rand(-.3, .3)) / n * Math.PI * 2; fn(C.x + Math.sin(a) * r, y, C.z + Math.cos(a) * r, a); } };
      const full = rich();
      ring(HEART_R - .3, .45, full ? 16 : 8, (x, y, z) => candles('rot', x, y, z, undefined, undefined, 0));
      ring(HEART_R - 1.0, .9, full ? 10 : 5, (x, y, z) => candles('rot', x, y, z, undefined, rand(1, 1.3), 0));
      ring(HEART_R - .55, .45, 9, (x, y, z, a) => prop('skulls', 'rot', x, y - .02, z, a + Math.PI / 2, rand(.55, .8)));
      for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * Math.PI * 2; fire(C.x + Math.sin(a) * 4, .8, C.z + Math.cos(a) * 4, 1.2, 8); emitters.push({ x: C.x + Math.sin(a) * 4, y: 1.2, z: C.z + Math.cos(a) * 4, color: 0xffa050, level: () => .6 }); }
      // The heart itself: a lopsided mass, two lobes and a blunt apex, a groove between them.
      const geo = new THREE.SphereGeometry(3.3, rich() ? 80 : 48, rich() ? 52 : 32), p = geo.attributes.position, v = new THREE.Vector3(), groove = new THREE.Vector3(.8, .1, .55).normalize();
      const shapeK = n => { let k = 1 + .12 * noise3(n.x * 3, n.y * 3, n.z * 3) + .045 * noise3(n.x * 9, n.y * 7, n.z * 8);
        k *= 1 + .26 * Math.pow(Math.max(0, -n.y), 2) - .1 * Math.max(0, n.y) + .12 * Math.max(0, n.x * .7 + n.z * .3);
        k -= .07 * Math.exp(-Math.pow(n.dot(groove), 2) * 40) * (1 - Math.max(0, n.y)); return k; };
      for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); const n = v.clone().normalize(), k = shapeK(n); v.multiplyScalar(k); v.y *= 1.18; p.setXYZ(i, v.x, v.y, v.z); }
      geo.computeVertexNormals();
      const flesh = fleshLook({ wet: true }) || m.flesh;
      heartMesh = new THREE.Group(); heartMesh.position.set(C.x, 5.4, C.z); arch.add(heartMesh);
      heartInner = new THREE.Mesh(geo, flesh); heartInner.rotation.z = .25; heartInner.rotation.x = -.12; heartInner.castShadow = true; heartMesh.add(heartInner);
      // vessels over its surface, and the great vessels on top that turn up into the arteries
      const surf = (n, lift) => { const d = n.clone().normalize(); const k = shapeK(d) * 3.3 + lift; return new THREE.Vector3(d.x * k, d.y * k * 1.18, d.z * k); };
      const coats = [];
      for (let i = 0; i < (rich() ? 11 : 6); i++) {
        let d = new THREE.Vector3(rand(-1, 1), rand(.4, 1), rand(-1, 1)).normalize(); const pts = [], drift = new THREE.Vector3(rand(-.3, .3), -1, rand(-.3, .3));
        for (let s = 0; s < 9; s++) { pts.push(surf(d, .05)); d.add(drift.clone().multiplyScalar(.18)).add(new THREE.Vector3(rand(-.12, .12), 0, rand(-.12, .12))).normalize(); }
        coats.push({ geo: vessel(pts, .16, .04, 6), m: IDENT });
      }
      for (let i = 0; i < 3; i++) coats.push({ geo: vessel([new THREE.Vector3(-1 + i, 3.0, i - 1), new THREE.Vector3(-1.1 + i * 1.05, 3.9, i - 1.2), new THREE.Vector3(-1.3 + i * 1.2, 4.6, i - 1.5)], .75 - i * .1, .55 - i * .08, 12), m: IDENT });
      heartInner.add(new THREE.Mesh(merge(coats), flesh));
      // The arteries: from the heart's crown up the dome toward each tower's window, then into the wall.
      for (const t of TOWERS) {
        const dx = t.bell.x - C.x, dz = t.bell.z - C.z, a = Math.atan2(dx, dz), sx = Math.sin(a), sz = Math.cos(a);
        const pts = [new THREE.Vector3(C.x + sx * .8, 8.6, C.z + sz * .8), new THREE.Vector3(C.x + sx * 4, 13.5, C.z + sz * 4),
          new THREE.Vector3(C.x + sx * 10, ROTUNDA_TOP + DOME * .82, C.z + sz * 10), new THREE.Vector3(C.x + sx * 17, ROTUNDA_TOP + DOME * .5, C.z + sz * 17),
          new THREE.Vector3(C.x + sx * (R - .3), 13.2, C.z + sz * (R - .3))];
        const mat = (fleshLook({ intensity: 1.2 }) || m.artery.clone());
        const mesh = new THREE.Mesh(sweep(pts, t => .7 - .25 * t + .06 * Math.sin(t * 40), 10, 60), mat); arch.add(mesh);
        // smaller vessels branching off it, hanging from the dome
        const sub = [], curve = new THREE.CatmullRomCurve3(pts);
        for (let i = 0; i < 5; i++) { const k = .25 + i * .15, c = curve.getPoint(k), off = new THREE.Vector3(rand(-3, 3), rand(-3.5, -1.5), rand(-3, 3));
          sub.push({ geo: vessel([c, c.clone().add(off.clone().multiplyScalar(.5)).add(new THREE.Vector3(0, 1, 0)), c.clone().add(off)], .2, .05, 6), m: IDENT }); }
        const twigs = new THREE.Mesh(merge(sub), mat); arch.add(twigs);
        arteries.push({ mesh, twigs, mat, tower: t.id, dead: 0 });
      }
      // Veins over the floor from the dais, a few climbing the piers.
      veinMat = fleshLook({ intensity: .9, bump: .03 }) || m.artery;
      const veins = [], count = rich() ? 18 : 10, P = (a, r, y) => new THREE.Vector3(C.x + Math.sin(a) * r, y, C.z + Math.cos(a) * r);
      for (let i = 0; i < count; i++) {
        const a0 = i / count * Math.PI * 2 + rand(-.1, .1), pier = i % 3 === 0 ? PILLARS.reduce((b, q) => Math.abs(Math.atan2(q.x - C.x, q.z - C.z) - a0) < Math.abs(Math.atan2(b.x - C.x, b.z - C.z) - a0) ? q : b) : null;
        // out from under the heart and down the three steps, hugging each tread and riser, then over the flags
        const pts = [[2.1, 1.45], [3.2, 1.41], [3.38, .96], [3.9, .96], [4.08, .51], [4.6, .51], [4.78, .09]].map(([r, y], k) => P(a0 + k * rand(-.012, .012), r, y));
        let a = a0, r = 5.6;
        const end = pier ? Math.hypot(pier.x - C.x, pier.z - C.z) - 1.1 : rand(9, 19);
        while (r < end) { a += rand(-.05, .05); pts.push(P(a, r, .07)); r += 1.0; }
        if (pier) { const f = Math.atan2(pier.x - C.x, pier.z - C.z); for (let h = .3; h < rand(3, 6); h += .8) pts.push(new THREE.Vector3(pier.x - Math.sin(f) * 1.02 + rand(-.1, .1), h, pier.z - Math.cos(f) * 1.02 + rand(-.1, .1))); }
        if (pts.length > 2) veins.push({ geo: vessel(pts, .15, .04, 6), m: IDENT });
        // a branch forking off over the floor
        if (rich() && pts.length > 10) { const k = 8 + Math.floor(rand(0, pts.length - 10)), o = pts[k], side = rand(0, 1) < .5 ? -1 : 1, br = [o.clone()];
          let ba = Math.atan2(o.x - C.x, o.z - C.z), rr = Math.hypot(o.x - C.x, o.z - C.z);
          for (let j = 0; j < 4; j++) { ba += side * rand(.03, .07); rr += rand(.7, 1.1); br.push(P(ba, rr, .05)); }
          veins.push({ geo: vessel(br, .06, .02, 5), m: IDENT }); }
      }
      const vm = new THREE.Mesh(merge(veins), veinMat); vm.receiveShadow = true; arch.add(vm);
    }
    // The four altars on the diagonals: a moulded stone table, a brazier that lights as it kindles, a ring that fills
    // and a rune circle on the floor.
    function altars() {
      const m = materials();
      for (const a of ALTARS) {
        const ry = Math.atan2(CENTRE.x - a.x, CENTRE.z - a.z), c = Math.cos(ry), s = Math.sin(ry), P = (lx, y, lz) => M(a.x + lx * c + lz * s, y, a.z - lx * s + lz * c, 0, ry, 0);
        put('rot', 'trim', new THREE.BoxGeometry(1.9, .22, 1.5), P(0, .11, 0), [.55, .5, .46]);
        put('rot', 'trim', new THREE.BoxGeometry(1.6, .72, 1.2), P(0, .58, 0), [.72, .66, .6]);
        for (const sx of [-1, 1]) put('rot', 'trim', new THREE.CylinderGeometry(.09, .09, .72, 6), P(sx * .78, .58, .58), [.86, .8, .72]);
        put('rot', 'trim', new THREE.BoxGeometry(1.84, .16, 1.42), P(0, 1.02, 0), [.8, .74, .66]);
        prop('brazier', 'rot', a.x, 1.08, a.z, ry, .5);
        for (const sx of rich() ? [-1, 1] : [1]) candles('rot', a.x + (sx * .7) * c + (-.45) * s, 1.1, a.z - (sx * .7) * s + (-.45) * c, rand(0, 6), .9, .25);
        const gr = new THREE.Group(); gr.position.set(a.x, 0, a.z); gr.rotation.y = ry; arch.add(gr);
        const fire2 = altarFire(); fire2.position.y = 1.36; fire2.visible = false; gr.add(fire2);
        const glow = new THREE.Sprite(m.sprite.clone()); glow.scale.setScalar(3); glow.position.y = 1.8; glow.visible = false; gr.add(glow);
        const runeMat = m.rune.clone();
        const circle = new THREE.Mesh(new THREE.RingGeometry(ALTAR_REACH - .25, ALTAR_REACH, 48).rotateX(-Math.PI / 2), runeMat); circle.position.set(a.x, .04, a.z); arch.add(circle);
        const ringMat = m.ring.clone();
        const progress = new THREE.Mesh(new THREE.RingGeometry(ALTAR_REACH + .05, ALTAR_REACH + .32, 48, 1, 0, Math.PI * 2).rotateX(-Math.PI / 2), ringMat); progress.position.set(a.x, .05, a.z); progress.visible = false; arch.add(progress);
        const fx = { fire: fire2, glow, circle, runeMat, progress, ringMat, lit: 0, kindle: 0 };
        altarFx.push(fx);
        emitters.push({ x: a.x, y: 2, z: a.z, color: 0xffa050, level: () => fx.lit > 0 ? 1.4 : 0 });
      }
    }
    // A brazier's fire: three crossed planes of the flame shader (the old cone without node materials).
    function altarFire(gain = 2.6) {
      const m = materials();
      if (!TX) return new THREE.Mesh(new THREE.ConeGeometry(.36, 1.1, 8, 1, true).translate(0, .55, 0), m.flame.clone());
      const T = TX, u = T.uv(), t = T.time.mul(1.3);
      const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const qy = u.y, n = T.mx_noise_float(T.vec3(u.x.mul(4), qy.mul(3).sub(t.mul(2.2)), t.mul(.7))), qx = T.abs(u.x.sub(.5).mul(2)).add(n.mul(.25).mul(qy));
      const shape = T.smoothstep(1, .3, qx.div(T.float(1).sub(qy).max(.02).pow(.8))).mul(T.smoothstep(0, .12, qy)).mul(T.smoothstep(1, .55, qy.add(n.mul(.25))));
      const core = shape.mul(T.smoothstep(.55, 0, qy));
      mat.colorNode = T.vec4(T.mix(T.vec3(1, .26, .05), T.vec3(1, .74, .4), core).mul(shape.mul(gain)), 1);
      const planes = []; for (let i = 0; i < 3; i++) planes.push({ geo: new THREE.PlaneGeometry(.9, 1.3).translate(0, .65, 0), m: M(0, 0, 0, 0, i * Math.PI / 3, 0) });
      return new THREE.Mesh(merge(planes), mat);
    }
    // Cloisters: bays of quadripartite rib vaults on wall shafts, ossuary shelves of skulls between them, chandeliers in
    // the square bays before the chapels and the side doors; the chapels vaulted too, each with its tomb.
    const BAYS = [[9, 11], [11, 14], [14, 16], [16, 19], [19, 21], [21, 24], [24, 26]];   // cloister bays: cell rows [from, to)
    function cloisters() {
      const full = rich();
      for (const [reg, cx0] of [['wcl', 4], ['ecl', 28]]) {
        const x0 = cx0 * CELL, x1 = x0 + 3 * CELL, out = cx0 === 4 ? x0 : x1, inn = cx0 === 4 ? x1 : x0, sOut = cx0 === 4 ? 1 : -1;
        for (const [a, b] of BAYS) {
          const z0 = a * CELL, z1 = b * CELL, deep = b - a === 3;
          vault(reg, x0, z0, x1, z1, 5.2, 5.4, 'xz');
          for (const x of [x0 + .24, x1 - .24]) for (const z of [z0 + .24, z1 - .24]) shaft(reg, x, z, 5.1, .2);
          // ossuary shelves on solid walls of the narrow bays
          if (!deep) for (const [wx, s] of [[out, sOut], [inn, -sOut]]) {
            if (!solidCell(MAP, Math.floor((wx - s * 1.5) / CELL), a)) continue;
            const rows = full ? [.5, 1.32] : [.5];
            for (const y of rows) {
              put(reg, 'trim', new THREE.BoxGeometry(.5, .12, z1 - z0 - 1.1), M(wx + s * .25, y - .06, (z0 + z1) / 2), [.62, .57, .52]);
              for (let z = z0 + 1.25; z < z1 - .9; z += 1.4) prop('skulls', reg, wx + s * .24, y, z, s > 0 ? Math.PI / 2 : -Math.PI / 2, 1.45, 0, 0, rand(1.2, 1.45), .52);
            }
            put(reg, 'trim', sweep(archPts(wx + s * .12, z0 + .55, wx + s * .12, z1 - .55, 2.3, 2.75, 12), .12, 5), IDENT, [.8, .74, .68]);
            for (let i = 0; i < 2; i++) candle(reg, wx + s * .45, 0, z0 + 1.2 + i * (z1 - z0 - 2.4), i ? .22 : 0);
          }
          if (deep) chandelier(reg, (x0 + x1) / 2, 7.2, (z0 + z1) / 2, 10.4);
        }
        // chapels: one bay each, its tomb by the outer wall, candles about it, a skull heap in a corner
        for (const cz of [11, 21]) {
          const cxa = cx0 === 4 ? 1 : 31, X0 = cxa * CELL, X1 = X0 + 3 * CELL, Z0 = cz * CELL, Z1 = Z0 + 3 * CELL;
          vault(reg, X0, Z0, X1, Z1, 4.2, 4.8, 'xz');
          for (const x of [X0 + .24, X1 - .24]) for (const z of [Z0 + .24, Z1 - .24]) shaft(reg, x, z, 4.1, .2);
          const tx = cx0 === 4 ? X0 + 1.5 : X1 - 1.5, tz = (Z0 + Z1) / 2;
          prop('sarcophagus', reg, tx, 0, tz, 0, 1);
          for (const dz of [-1.6, 1.6]) candles(reg, tx + (cx0 === 4 ? .9 : -.9), 0, tz + dz, undefined, rand(1, 1.3), .4);
          prop('skulls', reg, cx0 === 4 ? X0 + .8 : X1 - .8, 0, Z0 + .8, rand(0, 6), .8);
          prop('skulls', reg, cx0 === 4 ? X0 + .9 : X1 - .9, 0, Z1 - .9, rand(0, 6), .7);
          if (full) prop('statue', reg, cx0 === 4 ? X0 + .55 : X1 - .55, 0, Z0 + 1.6, cx0 === 4 ? Math.PI / 2 : -Math.PI / 2, .9);
        }
        // the side door to the rotunda: a pointed barrel across it
        const dx0 = cx0 === 4 ? 7 * CELL : 25 * CELL; barrel(reg, dx0, 16 * CELL, dx0 + 3 * CELL, 19 * CELL, 5, 5.5, 'x', 3);
        // the doors into the towers at each end
        for (const cz of [8, 26]) { const tx = (cx0 + 1) * CELL; barrel(cz === 8 ? (cx0 === 4 ? 'ash' : 'chn') : (cx0 === 4 ? 'wsp' : 'drw'), tx, cz * CELL, tx + CELL, cz * CELL + CELL, 3.6, 2.2, 'z', 1.5); }
      }
      // Wall torches along the cloisters and the narthex; the chapels.
      for (let cz = 10; cz <= 24; cz += 3) { wallLight(4, cz, -1, 0); wallLight(6, cz + 1, 1, 0); wallLight(28, cz + 1, -1, 0); wallLight(30, cz, 1, 0); }
      for (const cx of [14, 20]) wallLight(cx, 28, 0, -1, 3.2);
      for (const cz of [12, 22]) { wallLight(1, cz, -1, 0, 2.8); wallLight(33, cz, 1, 0, 2.8); }
    }
    // The narthex, the processional and the gate's passage: tall rib vaults, a portal of four orders round the cathedral
    // door with a tympanum over it, saints either side, braziers, chandeliers, banners.
    function narthex() {
      const X0 = 13 * CELL, X1 = 22 * CELL, Z0 = 28 * CELL, Z1 = 32 * CELL;
      for (let i = 0; i < 3; i++) {
        const x0 = X0 + i * 9, x1 = x0 + 9;
        vault('nar', x0, Z0, x1, Z1, 7.6, 7.4, 'xz');
        for (const x of [x0 + .26, x1 - .26]) for (const z of [Z0 + .26, Z1 - .26]) if (!(Math.abs(z - Z0) < 1 && x > 47 && x < 58)) shaft('nar', x, z, 7.5, .24);
        chandelier('nar', x0 + 4.5, 10.2, (Z0 + Z1) / 2, 15);
      }
      // the processional: a pointed barrel springing above the door's height, ribs on shafts
      barrel('nar', 16 * CELL, 25 * CELL, 19 * CELL, 28 * CELL - .3, 8.5, 4.8, 'z', 3);
      for (let z = 25 * CELL + 1.5; z < 28 * CELL; z += 3) for (const x of [16 * CELL + .2, 19 * CELL - .2]) shaft('nar', x, z, 8.4, .18);
      barrel('rot', 16 * CELL, 9 * CELL, 19 * CELL, 10 * CELL, 5, 5.5, 'z', 1.5);
      // The portal on the narthex side: four orders of moulding on shafts, a tympanum in the arch over the leaves.
      const dz = Z0 + .02, spring = 8.5, rise = 4.8;
      for (let o = 0; o < 4; o++) {
        const w = 4.5 + .15 + o * .34, z = dz + .14 + o * .03;
        put('nar', 'trim', sweep(archPts(at(17) - w, z, at(17) + w, z, spring, rise + o * .34, 20), .17, rich() ? 6 : 4), IDENT, [.9 - o * .04, .84 - o * .04, .76 - o * .04]);
        for (const s of [-1, 1]) shaft('nar', at(17) + s * w, z, spring - .1, .16);
      }
      const ty = new THREE.Shape(); ty.moveTo(-4.5, 8.45); for (let i = 0; i <= 16; i++) { const u = i / 16 * 9; ty.lineTo(-4.5 + u, spring + pointed(u, 9, rise)); } ty.lineTo(4.5, 8.45); ty.closePath();
      put('nar', 'wall', new THREE.ExtrudeGeometry(ty, { depth: .6, bevelEnabled: false }), M(at(17), 0, dz - .62));
      put('nar', 'trim', new THREE.BoxGeometry(9.4, .36, .7), M(at(17), 8.55, dz - .2), [.82, .76, .7]);                        // lintel
      put('nar', 'trim', sweep(Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2; return new THREE.Vector3(at(17) + Math.sin(a) * 1.25, 10.9 + Math.cos(a) * 1.25, dz + .02); }), .12, 5, 24, true), IDENT, [.86, .8, .72]);
      put('nar', 'trim', new THREE.SphereGeometry(.42, 10, 8), M(at(17), 10.9, dz - .1), [.9, .84, .76]);
      // saints on their pedestals either side, braziers burning before them
      for (const s of [-1, 1]) {
        prop('statue', 'nar', at(17) + s * 7.4, 0, Z0 + .55, 0, 1.05);
        const bx = at(17) + s * 7.4, bz = Z0 + 2.6;
        prop('brazier', 'nar', bx, 0, bz, rand(0, 6), .95);
        flame(bx, .82, bz, .7, .55); flame(bx + .15, .8, bz - .1, .5, .3);
        fire(bx, 1.4, bz, 2.2, 13); emitters.push({ x: bx, y: 1.6, z: bz, color: 0xff9040, level: () => 1.1 });
        candles('nar', at(17) + s * 7.4 + .55, 0, Z0 + .7, undefined, 1.2, .3);
      }
      // banners hung on the end walls
      const cloth = [];
      for (const [i, x, z, a] of [[0, X0 + .12, 90, Math.PI / 2], [1, X1 - .12, 90, -Math.PI / 2], [2, 44, Z1 - .12, Math.PI], [3, 61, Z1 - .12, Math.PI]]) { const w = new THREE.PlaneGeometry(1.7, 5.4, 2, 8), p = w.attributes.position;
        for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, Math.sin(y * 1.3 + i) * .1); if (y < -1.8 && Math.abs(p.getX(k)) > .3) p.setY(k, y + rand(0, .9)); }
        w.computeVertexNormals(); cloth.push({ geo: w, m: M(x, 8.4, z, 0, a, 0) }); }
      const banners = new THREE.Mesh(merge(cloth), materials().cloth); arch.add(banners);
      for (const [x, z] of [[X0 + .8, Z1 - .8], [X1 - .8, Z1 - .8]]) prop('skulls', 'nar', x, 0, z, rand(0, 6), .8);
    }
    // The cathedral door: two iron-bound leaves of old planks across the processional, a lock that wants the conductor's
    // key, and the conductor himself, fallen against the narthex wall with his lamp still burning.
    function cathedralDoor() {
      const m = materials(), z = 28 * CELL - .2, h = 8.4, w = 4.5;
      doorLeaves = [];
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group(); pivot.position.set(side < 0 ? 16 * CELL : 19 * CELL, 0, z); arch.add(pivot);
        const planks = [], straps = [];
        for (let i = 0; i < 6; i++) { const x = -side * (w / 12 + i * w / 6); planks.push({ geo: beam(h, .27, w / 6 - .02), m: M(x, h / 2, 0, 0, 0, Math.PI / 2), c: [.7 + rand(-.08, .08), .62, .55] }); }
        for (const y of [1.0, 3.2, 5.4, 7.6]) { straps.push({ geo: new THREE.BoxGeometry(w - .2, .2, .06), m: M(-side * w / 2, y, .17) }, { geo: new THREE.BoxGeometry(w - .2, .2, .06), m: M(-side * w / 2, y, -.17) });
          for (let i = 0; i < 7; i++) straps.push({ geo: new THREE.SphereGeometry(.05, 5, 4), m: M(-side * (.3 + i * (w - .6) / 6), y, .21) }); }
        straps.push({ geo: new THREE.CylinderGeometry(.09, .09, h, 6), m: M(-side * .05, h / 2, 0) });                       // the hinge post
        if (side > 0) straps.push({ geo: new THREE.TorusGeometry(.22, .04, 5, 12), m: M(-.5, 4.2, .26) }, { geo: new THREE.BoxGeometry(.32, .5, .08), m: M(-.35, 1.4, .2) });
        const wood = new THREE.Mesh(merge(planks), m.timber || m.wood), iron = new THREE.Mesh(merge(straps), m.iron);
        wood.castShadow = iron.castShadow = true; wood.receiveShadow = true; pivot.add(wood, iron);
        doorLeaves.push({ pivot, side });
      }
      // The lock, glowing once someone holds its key.
      lockGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: m.glow, color: 0xffc860, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      lockGlow.scale.setScalar(.9); lockGlow.position.set(at(17), 1.4, z + .25); arch.add(lockGlow);
      // A notice nailed to the right-hand leaf, so it swings away with it.
      const note = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .8), new THREE.MeshBasicMaterial({ map: boardTexture(['LOCKED', 'by order of the line'], '#d8cbb0', '#2a1a10', 256, 128), color: 0x8a8070 }));
      const right = doorLeaves[1].pivot; note.position.set(at(17) + 1.1 - right.position.x, 2.6, .22); right.add(note);
      // The conductor: coat, cap, lamp; his key on the flags beside his hand.
      const k = KEY_SPOT, body = [];
      body.push({ geo: new THREE.CapsuleGeometry(.24, 1.2, 4, 8), m: M(k.x + .55, .55, k.z + .5, 0, 0, Math.PI / 2 - .5), c: [.1, .13, .2] });
      body.push({ geo: new THREE.SphereGeometry(.17, 10, 8), m: M(k.x + 1.25, 1.05, k.z + .55), c: [.7, .6, .55] });
      body.push({ geo: new THREE.CylinderGeometry(.2, .2, .14, 10), m: M(k.x + 1.32, 1.2, k.z + .55, 0, 0, -.4), c: [.08, .1, .16] });
      body.push({ geo: new THREE.CapsuleGeometry(.12, .8, 3, 6), m: M(k.x - .1, .15, k.z + .4, Math.PI / 2, 0, .3), c: [.1, .13, .2] });
      body.push({ geo: new THREE.CylinderGeometry(.12, .16, .36, 8), m: M(k.x + .1, .18, k.z + 1.1), c: [.3, .26, .2] });
      for (const b of body) put('nar', 'wax', b.geo, b.m, b.c);
      const s = { x: k.x + .1, y: .34, z: k.z + 1.1 }; sconces.push(s); flame(s.x, s.y, s.z, .16, .07, s);
      fire(k.x + .1, .6, k.z + 1.1, .8, 6);
      keyMesh = new THREE.Group(); keyMesh.position.set(k.x, .06, k.z);
      keyMesh.add(new THREE.Mesh(new THREE.TorusGeometry(.09, .025, 5, 12).rotateX(Math.PI / 2), m.bronze));
      const shaft2 = new THREE.Mesh(new THREE.BoxGeometry(.05, .03, .3), m.bronze); shaft2.position.z = .2; keyMesh.add(shaft2);
      const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: m.glow, color: 0xffd070, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }));
      glint.scale.setScalar(.6); glint.position.y = .12; keyMesh.add(glint); arch.add(keyMesh);
      emitters.push({ x: k.x + .1, y: 1, z: k.z + 1.1, color: 0xffb060, level: () => .8 });
    }
    // Fallen masonry against the walls: a broken shaft lying in a heap of stones.
    function rubble(reg, x, z, a = rand(0, 6.3), big = 1) {
      prop('pillar', reg, x, .35 * big, z, a, .8 * big, Math.PI / 2 - .25, 0);
      for (let i = 0; i < 9; i++) put(reg, 'trim', boulder(rand(.12, .38) * big, i + x), M(x + rand(-1.3, 1.3) * big, .05, z + rand(-1.3, 1.3) * big, 0, rand(0, 6), 0), [.62, .58, .54]);
    }
    // Bones carried down from the ossuary, heaped in the narthex corners and at the cloisters' ends.
    function bones() {
      const spots = [[at(13) + .6, at(29), 'nar'], [at(21) - .6, at(29), 'nar'], [at(4) + .8, at(9) + .6, 'wcl'], [at(30) - .8, at(9) + .6, 'ecl'], [at(4) + .8, at(25), 'wcl'], [at(30) - .8, at(25), 'ecl']];
      for (const [x, z, reg] of spots) {
        prop('skulls', reg, x, 0, z, rand(0, 6), rand(.8, 1));
        for (let i = 0; i < 10; i++) put(reg, 'wax', new THREE.CylinderGeometry(.035, .045, rand(.3, .55), 5), M(x + rand(-.7, .7), .04, z + rand(-.7, .7), Math.PI / 2, rand(0, 6), 0), [.62, .56, .46]);
      }
      // where the vaults have shed their stones
      for (const a of [.4, 3.6, 5.2]) rubble('rot', CENTRE.x + Math.sin(a) * (R - 1.6), CENTRE.z + Math.cos(a) * (R - 1.6), a + 1.4);
      rubble('wcl', 13.6, 46, 1.2, .8); rubble('ecl', 91.4, 60.5, 2.2, .8); rubble('nar', 41, 94.6, .3, .9); rubble('ash', 22.6, 4.8, 2, 1); rubble('chn', 82.4, 4.8, .8, 1);
    }
    // A big bell in a frame of old timber, hung at height y over (x, z), with a rope down to whoever rings it. The bell
    // itself (the model, in bronze gone green) arrives when it loads; until then a turned stand-in hangs there.
    function bigBell(region, x, z, y, size, rope, frameW) {
      const m = materials(), gr = new THREE.Group(); gr.position.set(x, y, z); arch.add(gr);
      const swing = new THREE.Group(); gr.add(swing);
      const bellMesh = new THREE.Group(); swing.add(bellMesh);
      const stand = new THREE.Mesh(bellGeometry(size), m.bronze); stand.position.y = -size * 1.15; stand.castShadow = true; bellMesh.add(stand);
      whenProp('bell', meshes => { bellMesh.remove(stand); for (const o of meshes) { const b = new THREE.Mesh(o.geometry, m.bronze); b.applyMatrix4(o.matrixWorld); b.scale.multiplyScalar(size * 1.7); b.position.multiplyScalar(size * 1.7); b.position.y += size * .25; b.castShadow = true; bellMesh.add(b); } });
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(size * .12, 10, 8), m.iron); clapper.position.y = -size * 1.05; swing.add(clapper);
      if (frameW) {
        const beams = [{ geo: beam(frameW + .6, .42, .42), m: M(0, .25, 0) }];
        for (const s of [-1, 1]) beams.push({ geo: beam(y + .5, .4, .4), m: M(s * frameW / 2, -y / 2 + .25, 0, 0, 0, Math.PI / 2) },
          { geo: beam(3.2, .3, .3), m: M(s * (frameW / 2 - 1.1), -1, 0, 0, 0, s * .78) }, { geo: beam(2.4, .3, .3), m: M(s * frameW / 2, -y + .2, 0, 0, Math.PI / 2, 0) });
        const fm = new THREE.Mesh(merge(beams), m.timber || m.wood); fm.castShadow = true; fm.receiveShadow = true; gr.add(fm);
        const straps = []; for (const s of [-1, 1]) straps.push({ geo: new THREE.BoxGeometry(.5, .5, .5), m: M(s * frameW / 2, .25, 0, 0, 0, 0, 1.05, 1.05, 1.05) });
        gr.add(new THREE.Mesh(merge(straps), m.iron));
      }
      let ropeMesh = null;
      if (rope) { ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, y - size * 1.2, 5).translate(0, -(y - size * 1.2) / 2 - size * 1.2, 0), m.timber || m.wood); swing.add(ropeMesh); }
      const b = { gr, swing, bell: bellMesh, rope: ropeMesh, ring: 0, y };
      bells.push(b); return b;
    }
    // A column of gold light that stands in a tower once its bell has rung.
    function beacon(x, z, h, id) {
      const mat = materials().beacon.clone(), mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, h, 20, 1, true).translate(0, h / 2, 0), mat);
      mesh.position.set(x, 0, z); arch.add(mesh);
      const b = { mesh, mat, k: 0, id, x, z };
      beacons.push(b);
      emitters.push({ x, y: 3, z, color: 0xffd08a, level: () => b.k * 1.6 });
      return b;
    }
    // Every tower: beams of old timber across it high in the dark, a gallery of corbels, chains hanging from the walls.
    function towerFrame(reg, x0, z0, x1, z1) {
      for (let x = x0 + 4; x < x1 - 2; x += 5) put(reg, 'timber', beam(z1 - z0 - .2, .5, .6), M(x, 15.5, (z0 + z1) / 2, 0, Math.PI / 2, 0), [.8, .7, .62]);
      put(reg, 'timber', beam(x1 - x0 - .2, .5, .6), M((x0 + x1) / 2, 15.9, (z0 + z1) / 2), [.8, .7, .62]);
      for (const z of [z0 + .3, z1 - .3]) for (let x = x0 + 4; x < x1 - 2; x += 5) put(reg, 'trim', new THREE.BoxGeometry(.7, .6, .6), M(x, 15, z), [.7, .64, .58]);
      for (const [x, z, a] of [[x0 + .25, (z0 + z1) / 2 - 4, Math.PI / 2], [x1 - .25, (z0 + z1) / 2 + 3, -Math.PI / 2]]) prop('chains', reg, x, 7.5, z, a, 1.2);
      put(reg, 'trim', new THREE.BoxGeometry(x1 - x0, .5, .4), M((x0 + x1) / 2, 6.2, z0 + .2), [.66, .6, .55]);
      put(reg, 'trim', new THREE.BoxGeometry(x1 - x0, .5, .4), M((x0 + x1) / 2, 6.2, z1 - .2), [.66, .6, .55]);
    }
    // The Belfry of Ash: soot-black walls, a floor of iron vents that breathe fire in a sweeping wave.
    function ash() {
      const m = materials(), under = [];
      for (const v of VENTS) {
        put('ash', 'iron', new THREE.BoxGeometry(2.5, .07, .14), M(v.x, .035, v.z - .92), [.6, .52, .48]); put('ash', 'iron', new THREE.BoxGeometry(2.5, .07, .14), M(v.x, .035, v.z + .92), [.6, .52, .48]);
        for (let i = -2; i <= 2; i++) put('ash', 'iron', new THREE.BoxGeometry(.1, .08, 1.9), M(v.x + i * .5, .04, v.z), [.55, .48, .44]);
        under.push({ geo: new THREE.PlaneGeometry(2.5, 2.0).rotateX(-Math.PI / 2), m: M(v.x, .02, v.z) });
      }
      const pit = new THREE.Mesh(merge(under), m.grate); arch.add(pit);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
      const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 1.9).rotateX(-Math.PI / 2), glowMat, VENTS.length);
      const sheet = altarFire(1.15), fireGeo = sheet.geometry.clone().scale(1.5, 3.1, 1.5);
      const fire2 = new THREE.InstancedMesh(fireGeo, sheet.material, VENTS.length);
      glow.frustumCulled = fire2.frustumCulled = false; arch.add(glow); arch.add(fire2);
      ventFx.push({ glow, fire: fire2 });
      // Charred bones and ash about the floor.
      for (let i = 0; i < 26; i++) put('ash', 'wax', new THREE.CylinderGeometry(.04, .05, rand(.25, .5), 5), M(rand(4, 26), .05, rand(3.5, 8.6), Math.PI / 2, rand(0, 6), 0), [.16, .14, .12]);
      prop('skulls', 'ash', 4.5, 0, 4.5, 1, .9); prop('skulls', 'ash', 25.2, 0, 22.2, 2, .8);
      towerFrame('ash', 3, 3, 27, 24);
      const t = TOWERS[0];
      bigBell('ash', t.bell.x, t.bell.z - .4, 9.5, 1.55, true, 6);
      beacon(t.bell.x, t.bell.z - .4, 22, 0);
      wallLight(3, 7, 0, 1); wallLight(7, 7, 0, 1); wallLight(1, 2, -1, 0, 3.4); wallLight(8, 2, 1, 0, 3.4);
    }
    // The Belfry of Chains: the bell hangs high on three chains; a winch at the foot of each lowers it.
    function chains() {
      const m = materials(), t = TOWERS[1];
      for (const w of WINCHES) {
        const face = w.x > at(30) ? -1 : 1;
        for (const s of [-1, 1]) put('chn', 'timber', beam(1.5, .3, 1.3), M(w.x + s * face * .6, .65, w.z, 0, Math.PI / 2, 0), [.85, .75, .65]);
        put('chn', 'iron', new THREE.CylinderGeometry(.06, .06, 20, 5), M(w.x, 11.2, w.z), [.6, .55, .5]);
        put('chn', 'iron', new THREE.TorusGeometry(.55, .12, 6, 14), M(w.x, 21.2, w.z, 0, Math.PI / 2, 0), [.7, .62, .56]);
        const drum = new THREE.Group(); drum.position.set(w.x, 1.05, w.z); arch.add(drum);
        const spin = new THREE.Group(); drum.add(spin);
        spin.add(new THREE.Mesh(merge([{ geo: new THREE.CylinderGeometry(.42, .42, 1.0, 14).rotateZ(Math.PI / 2), m: M() }, { geo: new THREE.TorusGeometry(.48, .07, 5, 14), m: M(.5, 0, 0, 0, Math.PI / 2, 0) }, { geo: new THREE.TorusGeometry(.48, .07, 5, 14), m: M(-.5, 0, 0, 0, Math.PI / 2, 0) }]), m.iron));
        for (let i = 0; i < 4; i++) { const spoke = new THREE.Mesh(beam(1.6, .08, .08), m.timber || m.wood); spoke.rotation.z = Math.PI / 2; spoke.position.x = face * .75; const sp = new THREE.Group(); sp.rotation.x = i * Math.PI / 4; sp.add(spoke); spin.add(sp); }
        const lampMat = new THREE.MeshBasicMaterial({ color: 0x5a0a06 });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), lampMat); lamp.position.set(w.x - face * .6, 1.45, w.z); arch.add(lamp);
        winchFx.push({ spin, lampMat, turn: 0 });
      }
      chainBell = bigBell('chn', t.bell.x, t.bell.z, 17.5, 1.75, false, 0);
      // the three chains from the bell's crown to the pulleys (re-aimed every frame as it comes down)
      chainLinks = WINCHES.map(() => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 1, 5).translate(0, .5, 0), m.iron); c.userData.region = 'chn'; arch.add(c); return c; });
      // broken links and a fallen bell-wheel on the floor
      for (let i = 0; i < 14; i++) put('chn', 'iron', new THREE.TorusGeometry(.12, .035, 4, 8), M(rand(80, 100), .04, rand(4, 22), Math.PI / 2, 0, rand(0, 3)), [.6, .54, .5]);
      put('chn', 'iron', new THREE.TorusGeometry(1.4, .12, 6, 20), M(84, .5, 18, 1.2, .4, 0), [.6, .54, .5]);
      for (const [x, z] of [[80, 22.4], [98.2, 3.9]]) candles('chn', x, 0, z, undefined, 1.2, .4);
      brazier('chn', 79.4, 13.5); brazier('chn', 100.6, 13.5);
      towerFrame('chn', 78, 3, 102, 24);
      beacon(t.bell.x, t.bell.z, 22, 1);
      wallLight(27, 7, 0, 1); wallLight(31, 7, 0, 1); wallLight(33, 4, 1, 0); wallLight(26, 4, -1, 0);
    }
    // A standing iron brazier, burning: the light of a tower floor.
    function brazier(region, x, z, s = .9) {
      prop('brazier', region, x, 0, z, rand(0, 6), s);
      flame(x, .86 * s, z, .66 * s, .5 * s); flame(x + .14 * s, .84 * s, z - .1 * s, .46 * s, .28 * s);
      fire(x, 1.4, z, 2, 12); emitters.push({ x, y: 1.5, z, color: 0xff9040, level: () => 1 });
    }
    // The Drowned Belfry: black water to the waist over a sunken floor, the bell lying under it; a sluice by the door.
    function drowned() {
      const m = materials(), x0 = WATER[0] * CELL, x1 = (WATER[2] + 1) * CELL, z0 = WATER[1] * CELL, z1 = (WATER[3] + 1) * CELL;
      put('drw', 'floor', new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), M((x0 + x1) / 2, -.02, (z0 + z1) / 2), [.55, .6, .55]);
      for (let i = 0; i < 40; i++) put('drw', 'rock', boulder(rand(.15, .5), i), M(rand(x0 + 1, x1 - 1), 0, rand(z0 + 1, z1 - 1)), [.5, .55, .48]);
      waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1).rotateX(-Math.PI / 2), waterLook() || m.water);
      waterMesh.position.set((x0 + x1) / 2, 1.2, (z0 + z1) / 2); waterMesh.renderOrder = 2; arch.add(waterMesh);
      // The bell lies on its side in the deepest corner, green with age.
      const t = TOWERS[2], sunk = new THREE.Group(); sunk.position.set(t.bell.x + .6, 1.1, t.bell.z + .3); sunk.rotation.set(0, .6, 1.25); arch.add(sunk);
      const stand = new THREE.Mesh(bellGeometry(1.4), m.bronze); stand.position.y = -1.6; sunk.add(stand);
      whenProp('bell', meshes => { sunk.remove(stand); for (const o of meshes) { const b = new THREE.Mesh(o.geometry, m.bronze); b.applyMatrix4(o.matrixWorld); b.scale.multiplyScalar(2.4); b.position.multiplyScalar(2.4); b.position.y += .35; sunk.add(b); } });
      bells.push({ gr: sunk, swing: sunk, bell: sunk, ring: 0, y: 0, lying: true });
      // The sluice: an iron gate in the wall and its wheel.
      const s = SLUICE;
      put('drw', 'iron', new THREE.BoxGeometry(.3, 3.4, 3.2), M(78.2, 1.7, s.z), [.7, .62, .56]); put('drw', 'iron', new THREE.BoxGeometry(.5, .4, 3.6), M(78.3, 3.4, s.z), [.7, .62, .56]);
      for (let i = -3; i <= 3; i++) put('drw', 'iron', new THREE.BoxGeometry(.12, 3.3, .1), M(78.42, 1.7, s.z + i * .42), [.6, .54, .5]);
      sluiceWheel = new THREE.Group(); sluiceWheel.position.set(s.x - .7, 1.5, s.z - 1.9); arch.add(sluiceWheel);
      const wheel = [{ geo: new THREE.TorusGeometry(.6, .06, 6, 20), m: M() }];
      for (let i = 0; i < 3; i++) wheel.push({ geo: new THREE.BoxGeometry(1.2, .06, .06), m: M(0, 0, 0, 0, 0, i * Math.PI / 3) });
      sluiceWheel.add(new THREE.Mesh(merge(wheel), m.iron));
      put('drw', 'iron', new THREE.BoxGeometry(.2, 1.5, .2), M(s.x - .7, .75, s.z - 1.9), [.7, .62, .56]);
      towerFrame('drw', 78, 81, 102, 102);
      chandelier('drw', 85.5, 7.5, 88.5, 15.5);
      beacon(t.bell.x, t.bell.z, 22, 2);
      wallLight(27, 27, 0, -1, 3.2); wallLight(32, 27, 0, -1, 3.2); wallLight(33, 31, 1, 0, 3.2); wallLight(26, 31, -1, 0, 3.2);
    }
    // Black water: a dark mirror stirred by slow ripples.
    function waterLook() {
      if (!TX) return null;
      const T = TX, p = T.positionWorld, t = T.time.mul(.35);
      const mat = new THREE.MeshStandardNodeMaterial({ color: 0x060a0a, roughness: .04, metalness: .6, transparent: true, opacity: .9 });
      const h = T.mx_noise_float(T.vec3(p.x.mul(.9), p.z.mul(.9), t)).add(T.mx_noise_float(T.vec3(p.x.mul(2.7).add(t), p.z.mul(2.3), t.mul(1.7))).mul(.4));
      const dpx = T.positionView.dFdx(), dpy = T.positionView.dFdy(), nv = T.normalView, r1 = dpy.cross(nv), r2 = nv.cross(dpx), det = dpx.dot(r1);
      mat.normalNode = T.normalize(T.abs(det).mul(nv).sub(r1.mul(h.dFdx().mul(.08)).add(r2.mul(h.dFdy().mul(.08))).mul(T.sign(det))));
      return lit(mat);
    }
    // The Belfry of Whispers: four small bells on stands, each with a sign; the order is painted on the far wall.
    function whispers() {
      const m = materials(), t = TOWERS[3];
      CHIMES.forEach((c, i) => {
        put('wsp', 'trim', new THREE.CylinderGeometry(.35, .45, 1.0, 10), M(c.x, .5, c.z), [.6, .55, .5]);
        for (const s of [-1, 1]) put('wsp', 'timber', beam(1.3, .08, .08), M(c.x + s * .4, 1.6, c.z, 0, 0, Math.PI / 2), [.5, .42, .36]);
        put('wsp', 'timber', beam(.9, .08, .08), M(c.x, 2.25, c.z), [.5, .42, .36]);
        const gr = new THREE.Group(); gr.position.set(c.x, 2.2, c.z); arch.add(gr);
        const small = new THREE.Group(); gr.add(small);
        const stand = new THREE.Mesh(bellGeometry(.36), m.bronze); stand.position.y = -.42; small.add(stand);
        whenProp('bell', meshes => { small.remove(stand); for (const o of meshes) { const b = new THREE.Mesh(o.geometry, m.bronze); b.applyMatrix4(o.matrixWorld); b.scale.multiplyScalar(.62); b.position.multiplyScalar(.62); b.position.y += .05; small.add(b); } });
        const plateMat = new THREE.MeshBasicMaterial({ map: signTexture(SIGNS[i]) });
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(.6, .6), plateMat); plate.position.set(c.x, .62, c.z); arch.add(plate);
        plate.rotation.y = Math.atan2(at(4) + 1.5 - c.x, at(30) - c.z); plate.position.x += Math.sin(plate.rotation.y) * .46; plate.position.z += Math.cos(plate.rotation.y) * .46;
        chimeFx.push({ gr, glow: 0, plateMat });
        candle('wsp', c.x + .5, 1.0, c.z + .2, .3);
      });
      plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshBasicMaterial({ map: plaqueTexture([0, 1, 2, 3].map(i => i)) }));
      plaque.position.set(at(4) + 1.5, 2.6, 34 * CELL - .08); plaque.rotation.y = Math.PI; arch.add(plaque);
      put('wsp', 'trim', new THREE.BoxGeometry(4.9, 2.7, .12), M(at(4) + 1.5, 2.6, 34 * CELL - .03), [.4, .36, .33]);
      for (const s of [-1, 1]) candles('wsp', at(4) + 1.5 + s * 2.6, 0, 34 * CELL - .5, undefined, 1.3, .5);
      brazier('wsp', 4.7, 91.5); brazier('wsp', 25.3, 91.5);
      // Shrouded bodies of old bell-ringers hanging high up in the dark.
      const hung = [];
      for (let i = 0; i < 5; i++) { const x = rand(6, 24), z = rand(84, 100), y = rand(9, 14);
        hung.push({ geo: new THREE.CylinderGeometry(.02, .02, 22 - y, 4), m: M(x, y + (22 - y) / 2, z) }, { geo: new THREE.CapsuleGeometry(.22, 1.2, 4, 8), m: M(x, y - .75, z, .05, 0, .05, 1, 1, .8) }); }
      const hm = new THREE.Mesh(merge(hung), m.cloth); arch.add(hm);
      towerFrame('wsp', 3, 81, 27, 102);
      bigBell('wsp', t.bell.x, t.bell.z, 8, 1.5, false, 6);
      beacon(t.bell.x, t.bell.z, 22, 3);
      wallLight(1, 30, -1, 0); wallLight(8, 30, 1, 0); wallLight(3, 33, 0, 1); wallLight(6, 33, 0, 1);
    }
    // The way out: slabs of a stair over the drop, cut into the rock of a great cavern, glowing red far below.
    const STAIR_SET = new Set(STAIR.map(([x, z]) => x + ',' + z));
    function stair() {
      const m = materials(), X0 = 9 * CELL, X1 = 26 * CELL, Z0 = 0, Z1 = 9 * CELL, TOP = 26, DEEP = -46, full = rich();
      const face = (w, h, sw, sh, amp, x, y, z, ry) => put('cav', 'rockUV', rockPlane(w, h, full ? sw : Math.ceil(sw / 2), full ? sh : Math.ceil(sh / 2), amp), M(x, y, z, 0, ry, 0), [.85, .8, .76]);
      face(Z1 - Z0, TOP - DEEP, 14, 30, 1.6, X0 + .7, (TOP + DEEP) / 2, (Z0 + Z1) / 2, Math.PI / 2);
      face(Z1 - Z0, TOP - DEEP, 14, 30, 1.6, X1 - .7, (TOP + DEEP) / 2, (Z0 + Z1) / 2, -Math.PI / 2);
      face(X1 - X0, TOP - DEEP, 30, 30, 1.6, (X0 + X1) / 2, (TOP + DEEP) / 2, Z0 + .7, 0);
      // the south face, round the gate's passage
      const gx0 = 16 * CELL, gx1 = 19 * CELL;
      face(gx0 - X0, TOP - DEEP, 12, 30, 1.3, (X0 + gx0) / 2, (TOP + DEEP) / 2, Z1 - .5, Math.PI);
      face(X1 - gx1, TOP - DEEP, 12, 30, 1.3, (gx1 + X1) / 2, (TOP + DEEP) / 2, Z1 - .5, Math.PI);
      face(gx1 - gx0, TOP - 11, 5, 7, .6, (gx0 + gx1) / 2, (TOP + 11) / 2, Z1 - .5, Math.PI);
      face(gx1 - gx0, -1 - DEEP, 5, 12, .8, (gx0 + gx1) / 2, (DEEP - 1) / 2, Z1 - .5, Math.PI);
      { const roof = rockPlane(X1 - X0, Z1 - Z0, full ? 24 : 12, full ? 12 : 6, 2.5); put('cav', 'rockUV', roof, M((X0 + X1) / 2, TOP, (Z0 + Z1) / 2, Math.PI / 2, 0, 0), [.8, .75, .7]); }
      const abyss = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(-Math.PI / 2), m.abyss); abyss.position.set((X0 + X1) / 2, DEEP + 2, (Z0 + Z1) / 2); arch.add(abyss);
      // stalactites, wet and dripping; boulders lodged in the drop; ruined masonry
      for (let i = 0; i < (full ? 46 : 24); i++) { const h = rand(3, 10), cone = new THREE.ConeGeometry(rand(.4, 1.4), h, 7, 3); const p = cone.attributes.position;
        for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setX(k, p.getX(k) * (1 + noise3(k, y, i) * .25)); p.setZ(k, p.getZ(k) * (1 + noise3(y, k, i) * .25)); } cone.computeVertexNormals();
        put('cav', 'rock', cone, M(rand(X0 + 2, X1 - 2), TOP - h / 2 + 1, rand(Z0 + 2, Z1 - 2), Math.PI), [.75, .7, .66]); }
      for (let i = 0; i < 18; i++) put('cav', 'rock', boulder(rand(1, 3), i + 7), M(rand(X0 + 3, X1 - 3), rand(-30, -10), rand(Z0 + 3, Z1 - 3)), [.55, .5, .46]);
      for (let i = 0; i < (full ? 6 : 3); i++) prop('pillar', 'cav', rand(X0 + 3, X1 - 3), rand(-26, -8), rand(Z0 + 3, Z1 - 3), rand(0, 6), rand(1.4, 2.4), rand(-.4, .4), rand(-.4, .4));
      // the red of the drop, baked into the rock low down; the cold of the way out
      for (const [x, z] of [[36, 10], [52, 6], [68, 12], [44, 20], [62, 22]]) glowAt(x, -16, z, 2.2, 24);
      glowAt(at(17), 4, 1.5, 1.6, 14, true); glowAt(at(17), 4, -3, 1.2, 9, true);
      // The slabs, one to a cell, each on its own so it can fall: a block of worked stone, its edge stones, a pier
      // under some, a torch on others.
      const ss = (x, z) => STAIR_SET.has(x + ',' + z) || isCell(GATE_CELLS, x, z), slabMat = m.slab || m.rock;
      STAIR.forEach(([cx, cz], i) => {
        const parts = [{ geo: new THREE.BoxGeometry(3.02, 1.1, 3.02), m: M(0, -.55, 0), c: [.82, .78, .72] }];
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (ss(cx + dx, cz + dz) || cz + dz < 1) continue;
          for (const [a, b] of [[-1.5, -.45], [.15, 1.5]]) {
            if (Math.random() < .25) continue;
            const len = b - a, mid = (a + b) / 2, h = rand(.35, .6);
            parts.push(dx ? { geo: new THREE.BoxGeometry(.28, h, len), m: M(dx * 1.36, h / 2, mid, 0, 0, rand(-.06, .06)), c: [.72, .68, .62] } : { geo: new THREE.BoxGeometry(len, h, .28), m: M(mid, h / 2, dz * 1.36, rand(-.06, .06), 0, 0), c: [.72, .68, .62] });
          }
        }
        if (i % 3 === 1) parts.push({ geo: new THREE.CylinderGeometry(.9, 1.6, 40, 8), m: M(0, -21, 0), c: [.6, .55, .5] });
        if (i % 4 === 2) { parts.push({ geo: new THREE.CylinderGeometry(.05, .07, .9, 5), m: M(1.15, .45, 1.15), c: [.2, .18, .16] }, { geo: new THREE.CylinderGeometry(.22, .1, .2, 8), m: M(1.15, .95, 1.15), c: [.2, .18, .16] }); }
        const mesh = new THREE.Mesh(merge(parts), slabMat); mesh.receiveShadow = true; mesh.castShadow = true;
        mesh.position.set(at(cx), 0, at(cz)); arch.add(mesh);
        slabs.push({ mesh, i, fall: 0, vy: 0, spin: new THREE.Vector3(rand(-1, 1), rand(-.4, .4), rand(-1, 1)), gone: false });
        if (i % 4 === 2) { const s = { x: at(cx) + 1.15, y: 1.05, z: at(cz) + 1.15, slab: i }; sconces.push(s); flame(s.x, s.y, s.z, .42, .2, s); fire(s.x, s.y + .2, s.z, .9, 8); }
      });
      // The gate: a wall of grown flesh across the north door, until the heart is dead.
      const g0 = new THREE.PlaneGeometry(9.2, 10.6, 20, 22), p = g0.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), edge = Math.min(4.6 - Math.abs(x), 5.3 - Math.abs(y)) / 4.6; p.setZ(i, edge * (1.1 + noise3(x * .7, y * .7, 1) * .5)); }
      g0.translate(0, .7, 0); g0.computeVertexNormals();
      const gm = fleshLook({ side: THREE.DoubleSide, scale: .9, intensity: 1.2 }) || (() => { const c = m.flesh.clone(); c.side = THREE.DoubleSide; return c; })();
      gateMesh = new THREE.Mesh(g0, gm); gateMesh.position.set(at(17), 4.6, 9 * CELL + 1.6); arch.add(gateMesh);
      // The flight up out of it, north, to the cold air.
      for (let i = 0; i < 12; i++) put('cav', 'trim', new THREE.BoxGeometry(3, .3, .6), M(at(17), .15 + i * .3, 3 - i * .55), [.7, .68, .64]);
      for (const s of [-1, 1]) put('cav', 'rock', new THREE.BoxGeometry(.6, 9, 8), M(at(17) + s * 1.8, 4, -1), [.6, .56, .52]);
      put('cav', 'rock', new THREE.BoxGeometry(4.2, .6, 8), M(at(17), 7, -1.5), [.6, .56, .52]);
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(3, 6), new THREE.MeshBasicMaterial({ color: 0x9ab4d0, fog: false })); sky.position.set(at(17), 5, -4.6); arch.add(sky);
      emitters.push({ x: at(17), y: 4, z: 1, color: 0xa8c4ff, level: () => 1.2 });
    }
    // The stair back up to the level before: steps into the dark.
    function backStair() {
      for (let i = 0; i < 14; i++) put('nar', 'trim', new THREE.BoxGeometry(3, .25, .55), M(at(17), .12 + i * .25, 100.6 + i * .5), [.7, .66, .6]);
      for (const s of [-1, 1]) put('nar', 'wall', new THREE.BoxGeometry(.5, 8, 8), M(at(17) + s * 1.75, 4, 104));
      put('nar', 'wall', new THREE.BoxGeometry(4, .5, 8), M(at(17), 6.2, 104));
    }

    // The last stop: the platform at the top of the south stair, where the train stands with its doors open.
    function station() {
      const x = at(17), y = 3.6;
      put('sta', 'floor', new THREE.BoxGeometry(6, .6, 20), M(x - .6, y - .3, 117));                                   // the platform
      put('sta', 'trim', new THREE.BoxGeometry(.35, .12, 20), M(x + 2.25, y + .02, 117), [1.2, 1.05, .35]);              // its yellow edge
      put('sta', 'rock', new THREE.BoxGeometry(.5, 10, 22), M(x - 3.9, 5, 117));                                          // back wall
      put('sta', 'rock', new THREE.BoxGeometry(14, .5, 22), M(x + 2, 10, 117));                                           // roof
      put('sta', 'rock', new THREE.BoxGeometry(14, 10, .5), M(x + 2, 5, 128));                                            // the far end
      for (const z of [110, 116, 122]) put('sta', 'iron', new THREE.BoxGeometry(.4, 6.4, .4), M(x - 1.8, y + 3.2, z), [.6, .55, .5]);
      // The rails, and the carriage on them: long, dark, every window lit.
      for (const o of [3.4, 5.0]) put('sta', 'iron', new THREE.BoxGeometry(.12, .16, 22), M(x + o, .9, 117));
      for (let z = 107; z < 128; z += 1.2) put('sta', 'timber', beam(2.6, .3, .14), M(x + 4.2, .78, z), [.6, .5, .45]);
      put('sta', 'iron', new THREE.BoxGeometry(3.1, 3.4, 15), M(x + 4.2, 3.2, 117.5), [.3, .42, .38]);
      put('sta', 'iron', new THREE.CylinderGeometry(1.7, 1.7, 15, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), M(x + 4.2, 4.9, 117.5), [.26, .34, .32]);
      for (const z of [111.5, 123.5]) put('sta', 'iron', new THREE.CylinderGeometry(.5, .5, .4, 10).rotateZ(Math.PI / 2), M(x + 2.75, 1.2, z), [.3, .3, .3]);
      const lit2 = new THREE.MeshBasicMaterial({ color: 0xffd890, fog: false }), glass = [];
      for (let i = 0; i < 6; i++) glass.push({ geo: new THREE.PlaneGeometry(1.4, 1.1), m: M(x + 2.63, 3.9, 111.5 + i * 2.3, 0, -Math.PI / 2, 0) });
      glass.push({ geo: new THREE.PlaneGeometry(1.2, 2.4), m: M(x + 2.63, 3.2, 118.3 + .6, 0, -Math.PI / 2, 0) });         // the open door
      const win = new THREE.Mesh(merge(glass), lit2); arch.add(win);
      // The sign: the name of the stop nobody gets off at.
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: boardTexture(['HOLLOW HEART', 'LAST STOP · ALL CHANGE'], '#14261e', '#e8dcb8'), fog: false }));
      sign.position.set(x - 3.6, 7.2, 113); sign.rotation.y = Math.PI / 2; arch.add(sign);
      glowAt(x + 1, 6, 112, 1.6, 12); glowAt(x + 2.6, 4, 117, 1.2, 9);
      emitters.push({ x: x + 1, y: 7, z: 112, color: 0xffd890, level: () => .9 });
    }

    function architecture() {
      const m = materials();
      cells(); rotunda(); heart(); altars(); cloisters(); narthex();
      ash(); chains(); drowned(); whispers();
      stair(); backStair(); station(); cathedralDoor(); bones();
      flush(m);
      makeFlames(); flames = flameSprite;
      sconces.forEach((s, i) => { s.index = i; s.flicker = rand(0, 9); emitters.push({ x: s.x, y: s.y + .3, z: s.z, color: 0xff9a48, sconce: s, level: () => s.out ? 0 : .8 }); });
      bake();
      zoneAll();
      loadProps();
    }

    /* ---------- light: a handful of real lights handed to the nearest flames, and the heart's own ---------- */
    const lights = [];
    let heartLight = null, embers = null, emberData = null;
    const pointLight = (color, range) => {
      const l = new THREE.PointLight(color, 0, range, 1);
      if (env.physical) env.physical(l, 6, 1); else l.userData.scale = 6;
      return l;
    };
    function makeLights() {
      if (heartLight) return;
      heartLight = pointLight(0xff2a14, 60); heartLight.position.set(CENTRE.x, 6.5, CENTRE.z); group.add(heartLight);
      const count = quality() === 'low' ? 3 : 6;
      for (let i = 0; i < count; i++) { const l = pointLight(0xff9a48, 15); group.add(l); lights.push(l); }
      // Embers: rising off the heart and out of the drop under the stair.
      const n = quality() === 'low' ? 110 : 260, pos = new Float32Array(n * 3);
      emberData = Array.from({ length: n }, (_, i) => { const d = { i, vy: rand(.3, 1.1), x: 0, y: 0, z: 0 }; seedEmber(d, true); return d; });
      for (const d of emberData) { pos[d.i * 3] = d.x; pos[d.i * 3 + 1] = d.y; pos[d.i * 3 + 2] = d.z; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      embers = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff7a30, size: .14, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, map: materials().glow }));
      embers.frustumCulled = false; group.add(embers);
    }
    function seedEmber(d, anywhere) {
      if (d.i % 3 === 0) { d.x = rand(30, 75); d.z = rand(2, 26); d.y = anywhere ? rand(-40, 20) : -40; }
      else { const a = rand(0, 6.3), r = rand(1, 16); d.x = CENTRE.x + Math.sin(a) * r; d.z = CENTRE.z + Math.cos(a) * r; d.y = anywhere ? rand(0, 22) : rand(0, 2); }
    }

    /* ---------- the creatures ---------- */
    const KIND_IDS = Object.keys(KINDS);
    const HC = typeof self !== 'undefined' && self.HollowCreatures, CR = HC ? HC.create(THREE) : null;
    const rigs = new Map(); let loading = null;
    // How each is dressed under the lamps and the heart's glow: a tint over its own painted skin.
    const LOOK = { ringer: { tint: [.78, .76, .73], rough: .7 }, drowned: { tint: [.76, .8, .8], rough: .45 },
      ashen: { tint: [.64, .6, .56], rough: .9 }, mother: { tint: [.64, .63, .66], rough: .5 } };
    function load() {
      if (loading) return loading;
      if (typeof window === 'undefined' || !CR) { loading = Promise.resolve(); return loading; }
      loading = (async () => {
        const q = quality() === 'low' ? 'low' : 'high';
        await Promise.all([...new Set(KIND_IDS.map(k => KINDS[k].model))].map(async name => {
          try { rigs.set(name, await CR.load(name, q)); } catch (error) { console.warn('[The Hollow] heart: creature skipped, using a stand-in:', name, error); }
        }));
        for (const e of bodies) dress(e);
      })().catch(error => { console.warn('[The Hollow] heart: creatures unavailable:', error); });
      return loading;
    }
    // A figure of capsules for when the model has not come (or never will): hunched, long-armed.
    function standIn(type) {
      const K = KINDS[type], m = materials(), parts = [], s = K.size / 2.2, low = type === 'drowned';
      const col = type === 'ashen' ? [.3, .22, .18] : type === 'drowned' ? [.5, .58, .52] : type === 'mother' ? [.45, .14, .12] : [.62, .58, .54];
      if (low) {
        parts.push({ geo: new THREE.CapsuleGeometry(.28, .9, 4, 10), m: M(0, .45, 0, Math.PI / 2), c: col }, { geo: new THREE.SphereGeometry(.22, 10, 8), m: M(0, .5, .75), c: col });
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geo: new THREE.CapsuleGeometry(.06, .7, 4, 6), m: M(sx * .35, .3, sz * .35, sz * .6, 0, sx * .9), c: col });
      } else {
        parts.push({ geo: new THREE.CapsuleGeometry(.24 * s, .95 * s, 4, 10), m: M(0, 1.45 * s, .1 * s, .35), c: col }, { geo: new THREE.SphereGeometry(.18 * s, 12, 10), m: M(0, 2.05 * s, .38 * s, 0, 0, 0, 1, 1.2, 1.05), c: col });
        for (const sx of [-1, 1]) { parts.push({ geo: new THREE.CapsuleGeometry(.06 * s, 1.3 * s, 4, 8), m: M(sx * .32 * s, 1.25 * s, .3 * s, .5, 0, sx * .15), c: col });
          parts.push({ geo: new THREE.CapsuleGeometry(.08 * s, .95 * s, 4, 8), m: M(sx * .14 * s, .55 * s, 0, 0, 0, sx * .05), c: col }); }
      }
      const mesh = new THREE.Mesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: 0, emissive: type === 'ashen' ? 0x401004 : 0 }));
      return mesh;
    }
    function dress(e) {
      const K = KINDS[e.type], rig = rigs.get(K.model), head = e.g.userData.head;
      e.inner.clear(); e.mixer = null; e.actions = {}; e.headBone = null; e.current = null; e.cr = null; e.rig = null;
      if (head && head.parent !== e.g) { e.g.add(head); head.position.set(0, K.head, .15 * K.size / 2); head.quaternion.identity(); head.scale.setScalar(1); }
      if (rig && CR) {
        const b = CR.body(rig);
        CR.paint(b, LOOK[e.type], 'heart:' + e.type);
        e.inner.add(b.model); e.inner.scale.setScalar(K.size / rig.src);
        Object.assign(e, { cr: b, rig, mixer: b.mixer, actions: b.actions, headBone: b.headBone });
        // The head marker rides on the head bone, its eyeshine in the eyes (none for the eyeless Drowned).
        CR.anchor(b, e.g, head, EYES[e.type].at);
        if (b.info.eyes === null) { if (e.glint) e.glint.grp.removeFromParent(); e.glint = null; }
        e.mixer.update(rand(0, 2));
      } else { e.inner.scale.setScalar(1); e.inner.add(standIn(e.type)); }
    }
    function play(e, name, once) {
      const a = e.actions[name]; if (!a || e.current === name) return;
      const prev = e.current && e.actions[e.current];
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play();
      if (prev) a.crossFadeFrom(prev, .25, false);
      e.current = name;
    }
    function spawn(type, x, z, id, state = 'rise') {
      const K = KINDS[type], gr = new THREE.Group(), inner = new THREE.Group(); gr.add(inner); live.add(gr);
      const head = new THREE.Object3D(); head.position.set(0, K.head, .15 * K.size / 2); gr.add(head); gr.userData.head = head; gr.userData.headHeight = K.head;
      const e = { id: id || nextId++, kind: K.kind, voiceKind: K.kind, type, heart: true, boss: !!K.boss, g: gr, inner,
        stats: { name: K.name, damage: K.damage, head: K.head, radius: K.radius, height: K.height },
        pos: new THREE.Vector3(x, 0, z), yaw: rand(0, 6.3), hp: K.hp, max: K.hp, state, t: 0, goal: null, wander: null, wanderT: 0, lost: 99,
        attackN: 0, seenAttack: 0, struck: 0, cool: 1, voiceT: rand(2, 6), tx: x, tz: z, tyaw: 0, hitAt: -9, dead: false, deadT: 0, mixer: null, actions: {}, current: null, stuck: 0 };
      dress(e); bodies.push(e);
      if (state === 'rise' && env.voice) env.voice(K.kind, 'wake', x, K.head, z, type === 'mother' ? 1 : .7);
      return e;
    }
    const alive = () => bodies.filter(e => e.state !== 'dead');
    const cap = () => (quality() === 'low' ? 6 : 8) + Math.min(2, players - 1);
    function spawnIf(type, x, z) { if (alive().length >= cap()) return null; return spawn(type, x, z); }
    const queue = [];                   // spawns waiting their moment: {t, type, x, z}
    // The open cells creatures wander between.
    const OPEN = (() => { const out = []; for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (!solidCell(MAP, x, z) && !STAIR_SET.has(x + ',' + z) && Math.hypot(at(x) - CENTRE.x, at(z) - CENTRE.z) > HEART_R + 1) out.push([x, z]); return out; })();
    const fields = new Map();
    function fieldTo(x, z) {
      const cx = cellOf(x), cz = cellOf(z), key = cx + cz * N; let f = fields.get(key);
      if (!f) { if (fields.size > 48) fields.clear(); f = field(g, cx, cz); fields.set(key, f); }
      return f;
    }
    const heard = [];
    function noise(x, z, r) { heard.push({ x, z, r }); }
    function think(e, dt, targets) {
      const K = KINDS[e.type]; e.t += dt; e.cool -= dt; e.voiceT -= dt;
      if (e.state === 'dead') { e.deadT += dt; return; }
      if (e.state === 'down') { if (e.t > K.down) { e.state = 'rise'; e.t = 0; e.hp = Math.round(K.hp * .45); e.dead = false; if (env.voice) env.voice(K.kind, 'wake', e.pos.x, K.head, e.pos.z, 1); if (env.banner) env.banner('SHE RISES AGAIN', { tone: 'danger', kicker: 'Keep running', duration: 2.2 }); } return; }
      if (e.state === 'rise') { if (e.t > (e.type === 'mother' ? 2.6 : 1.5)) { e.state = 'roam'; e.t = 0; } return; }
      e.still = false;
      if (CAI && e.lurkT > 0) {
        // Put behind someone: it stands quite still, face to them. Seen for a breath, or come too close to, it screams and comes.
        let near = null, nd = Infinity;
        for (const t of targets) { if (t.hidden) continue; const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z); if (d < nd) { nd = d; near = t; } }
        e.lurkT -= dt;
        if (near) e.yaw = angle(e.yaw, Math.atan2(near.x - e.pos.x, near.z - e.pos.z), Math.min(1, dt * 4));
        e.lurkSeen = near && lookedAt(e, targets, false) ? (e.lurkSeen || 0) + dt : 0;
        if (!near || nd < 3 || e.hitAt > vis - 1 || e.lurkT <= 0 || e.lurkSeen > .5) {
          e.lurkT = 0; e.lurkSeen = 0; e.state = 'hunt'; e.lost = 0; if (near) e.goal = { x: near.x, z: near.z };
          if (env.voice) env.voice(K.kind, 'spot', e.pos.x, K.head, e.pos.z, 1);
          if (near && near.local && env.glitch) env.glitch();
        } else { e.still = true; return; }
      }
      // Who it can see (the Hollow Mother always knows where the nearest survivor is).
      let best = null, bd = Infinity;
      for (const t of targets) {
        if (t.hidden && e.type !== 'mother') continue;
        const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z);
        if (d < bd && (e.type === 'mother' || d < K.vision && (d < 2.5 || clear(g, e.pos.x, e.pos.z, t.x, t.z)))) { bd = d; best = t; }
      }
      if (best) { e.goal = { x: best.x, z: best.z }; e.lost = 0; if (e.state === 'roam') { e.state = 'hunt'; if (env.voice) env.voice(K.kind, 'spot', e.pos.x, K.head, e.pos.z, .9); } }
      else {
        e.lost += dt;
        for (const n of heard) if (Math.hypot(n.x - e.pos.x, n.z - e.pos.z) < n.r * K.hearing) { e.goal = { x: n.x, z: n.z }; e.state = 'hunt'; e.lost = Math.min(e.lost, 2); }
        if (e.state === 'hunt' && (e.lost > 8 || e.goal && Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z) < 1.2 && e.lost > 1)) { e.state = 'roam'; e.goal = null; }
      }
      if (e.state === 'attack') {
        const blows = K.blows || BLOWS;
        if (e.struck < blows.length - 1 && e.t >= blows[e.struck]) { e.struck++; e.attackN++; }
        if (e.t > blows[blows.length - 1]) { e.state = best ? 'hunt' : 'roam'; e.t = 0; }
      }
      if (best && bd < K.reach) {
        e.yaw = angle(e.yaw, Math.atan2(best.x - e.pos.x, best.z - e.pos.z), Math.min(1, dt * 10));
        if (e.cool <= 0) { e.cool = K.cooldown; e.struck = 0; e.state = 'attack'; e.t = 0; if (env.voice) env.voice(K.kind, 'attack', e.pos.x, K.head, e.pos.z, .9); }
        return;
      }
      if (e.state === 'attack') return;
      // Caught in a torch across the nave: it stands stock still and stares back, then comes on in a lurch.
      if (CAI && e.state === 'hunt' && e.type !== 'drowned' && best) {
        const far = bd > (e.type === 'mother' ? 14 : 6);
        e.caught = CAI.caughtStep(e.caught, far && lookedAt(e, targets, true), dt, e.type === 'mother' ? 1.2 : CAI.CAUGHT.budget);
        if (e.caught.still) { e.still = true; e.yaw = angle(e.yaw, Math.atan2(best.x - e.pos.x, best.z - e.pos.z), Math.min(1, dt * 8)); return; }
      }
      if (e.voiceT <= 0) { e.voiceT = rand(4, 9); if (env.voice) env.voice(K.kind, e.state === 'hunt' ? 'chase' : 'idle', e.pos.x, K.head, e.pos.z, .6); }
      // Where to: the survivor or the noise; otherwise somewhere near.
      let goal = e.state === 'hunt' ? e.goal : null;
      if (!goal) {
        e.wanderT -= dt;
        if (!e.wander || e.wanderT <= 0 || Math.hypot(e.wander.x - e.pos.x, e.wander.z - e.pos.z) < 1.4) {
          const near = OPEN.filter(([x, z]) => Math.abs(at(x) - e.pos.x) < 18 && Math.abs(at(z) - e.pos.z) < 18 && !g[z][x]);
          const pick = near[Math.random() * near.length | 0] || [cellOf(e.pos.x), cellOf(e.pos.z)];
          e.wander = { x: at(pick[0]) + rand(-.8, .8), z: at(pick[1]) + rand(-.8, .8) }; e.wanderT = rand(6, 12);
        }
        goal = e.wander;
      }
      const f = fieldTo(goal.x, goal.z), step = downhill(g, f, e.pos.x, e.pos.z, goal);
      const dx = step.x - e.pos.x, dz = step.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < .05) return;
      const speed = (e.state === 'hunt' ? K.chase : K.walk) * (inWater(e.pos.x, e.pos.z, st.water) && e.type !== 'drowned' ? .7 : 1) * (st.stage === 'escape' && e.type !== 'mother' ? 1.08 : 1)
        * (e.caught && e.caught.lurch > 0 ? CAI.CAUGHT.speed : 1) * rush;
      const k = Math.min(d, speed * dt), ox = e.pos.x, oz = e.pos.z;
      e.pos.x += dx / d * k; e.pos.z += dz / d * k;
      for (const o of bodies) if (o !== e && o.state !== 'dead') {
        const ex = e.pos.x - o.pos.x, ez = e.pos.z - o.pos.z, dd = Math.hypot(ex, ez), min = (KINDS[o.type].radius + K.radius) * .9;
        if (dd < min && dd > 1e-4) { e.pos.x += ex / dd * (min - dd) * .5; e.pos.z += ez / dd * (min - dd) * .5; }
      }
      resolve(g, e.pos, K.radius);
      const moved = Math.hypot(e.pos.x - ox, e.pos.z - oz);
      e.stuck = moved < k * .2 ? e.stuck + dt : 0; if (e.stuck > 2) { e.wander = null; e.stuck = 0; }
      e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
    }

    // Behind you: a Bellringer from far off is simply standing a few metres behind a survivor's back. It waits, stock
    // still; seen for a breath (or come too close to), it screams and comes, and the torch dies for a heartbeat.
    function behindYou(dt, targets, force) {
      if (!CAI) return false;
      if (!force) {
        behindT -= dt;
        if (behindT > 0 || st.stage === 'escape' || st.stage === 'rupture' || (env.scareAuto && !env.scareAuto())) return false;
      }
      const live = targets.filter(t => !t.hidden), t = live[Math.random() * live.length | 0];
      if (!t || (!force && bodies.some(e => e.state !== 'dead' && e.state !== 'down' && e.type !== 'mother' && Math.hypot(e.pos.x - t.x, e.pos.z - t.z) < 9))) { behindT = 8; return false; }
      for (const [x, z] of CAI.behindSpots(t.x, t.z, t.yaw || 0, frameN + behindN)) {
        const p = resolve(g, { x, z }, KINDS.ringer.radius);
        if (solidAt(g, p.x, p.z) || Math.hypot(p.x - t.x, p.z - t.z) < 4.5 || !CAI.inPlainSight(sees, t.x, t.z, p.x, p.z, .9)) continue;
        if (live.some(o => !CAI.outOfView(o.x, o.z, o.yaw || 0, p.x, p.z) && clear(g, o.x, o.z, p.x, p.z))) continue;
        let e = bodies.find(o => o.type === 'ringer' && o.state === 'roam' && live.every(v => Math.hypot(v.x - o.pos.x, v.z - o.pos.z) > 16 && !lookedAt(o, live, false)));
        if (!e) { e = spawnIf('ringer', p.x, p.z); if (!e) { behindT = 8; return false; } e.state = 'roam'; e.t = 0; }
        e.pos.x = e.tx = p.x; e.pos.z = e.tz = p.z; e.yaw = e.tyaw = Math.atan2(t.x - p.x, t.z - p.z);
        e.lurkT = rand(7, 10); e.lurkSeen = 0; e.goal = null; e.wander = null; behindN++; behindT = rand(70, 110);
        if (t.local) {
          const [v, pan] = place(p.x, p.z, 12); chainSound(p.x, p.z, .5); tone('sine', 62, 48, 1.1, .05 * Math.max(.4, v), 0, pan);
          if (env.caption) env.caption('[A bell rope creaks, close behind you.]');
        }
        return true;
      }
      behindT = 6; return false;
    }

    /* ---------- the level's own state and its moments ---------- */
    let quiet = false;
    const announce = (title, kicker, tone = 'warn', duration = 3) => { if (!quiet && env.banner) env.banner(title, { tone, kicker, duration }); };
    const say = text => { if (!quiet && env.msg) env.msg(text); };
    const BELL_NAMES = ['THE BELL OF ASH', 'THE BELL OF CHAINS', 'THE DROWNED BELL', 'THE BELL OF WHISPERS'];
    let winchSpawned = false, wrongSpawned = 0, waveT = 14, escapeSpawnT = 10, gridDirty = false, rupturedT = -1;
    // The moment of each event, for everyone (the host from its rules, a guest from the host's frames).
    function present(ev, host) {
      const t = ev.type;
      if (t === 'bell') {
        const n = st.towers.filter(Boolean).length, tower = TOWERS[ev.id], b = ev.id === 1 ? chainBell : bells.find(x => x === bellOf(ev.id));
        if (b) b.ring = 1;
        bigBellSound(tower.bell.x, tower.bell.z);
        announce(BELL_NAMES[ev.id] + ' RINGS', n < 4 ? `${n} of 4 · an artery of the heart withers` : 'The last artery dies. The heart lies open', n < 4 ? 'warn' : 'danger', 3.4);
        if (env.shake) env.shake(.35);
        if (host) {
          noise(tower.bell.x, tower.bell.z, NOISE.bell);
          if (ev.id === 0) { queue.push({ t: .8, type: 'ashen', x: at(3), z: at(5) }, { t: 2.2, type: 'ashen', x: at(7), z: at(4) }); }
          if (ev.id === 2) queue.push({ t: 1.5, type: 'ringer', x: at(29), z: at(24) });
          if (ev.id === 3) queue.push({ t: 1.2, type: 'ashen', x: at(5), z: at(24) });
        }
      } else if (t === 'winch') {
        chainSound(WINCHES[ev.id].x, WINCHES[ev.id].z);
        say(st.winches.some(w => w > 0) ? 'The chain grinds. Stay at the winch to wind it.' : 'The chain grinds. Stay at the winch to wind it. Something heard that.');
        if (host) { noise(WINCHES[ev.id].x, WINCHES[ev.id].z, NOISE.winch); if (!winchSpawned) { winchSpawned = true; queue.push({ t: 2, type: 'ringer', x: at(29), z: at(13) }, { t: 4.5, type: 'ringer', x: at(29), z: at(21) }); } }
      } else if (t === 'winchTick') { chainSound(WINCHES[ev.id].x, WINCHES[ev.id].z, .5); if (host) noise(WINCHES[ev.id].x, WINCHES[ev.id].z, NOISE.winch * .6); }
      else if (t === 'winchDone') { const n = st.winches.filter(w => w >= 1).length; say(n < 3 ? `Chain ${n} of 3 wound tight.` : 'All three chains wound. The bell is coming down.'); clank(WINCHES[ev.id].x, WINCHES[ev.id].z); }
      else if (t === 'lowered') { say('The bell is down. Strike it.'); clank(TOWERS[1].bell.x, TOWERS[1].bell.z, 1.4); }
      else if (t === 'sluice') {
        announce('THE SLUICE OPENS', 'The water is going down. Something in it is waking', 'warn', 3);
        waterSound();
        if (host) for (let i = 0; i < 3; i++) queue.push({ t: 2 + i * 3, type: 'drowned', x: rand(82, 99), z: rand(88, 100) });
      } else if (t === 'drained') say('The bell lies dry. Ring it.');
      else if (t === 'chime') { const c = CHIMES[ev.id]; chimeSound(c.x, c.z, ev.id); say(`${ev.n} of 4`); if (chimeFx[ev.id]) chimeFx[ev.id].glow = 1; if (host) noise(c.x, c.z, NOISE.chime); }
      else if (t === 'wrong') {
        const c = CHIMES[ev.id]; wrongSound(c.x, c.z); say('Wrong. The chimes fall silent, and something heard. Read the wall again.');
        if (host) { noise(c.x, c.z, NOISE.wrong); if (wrongSpawned < 2) { wrongSpawned++; queue.push({ t: 1.5, type: 'ringer', x: at(5), z: at(25) }); } }
      } else if (t === 'ritual') {
        announce('THE HEART LIES OPEN', players > 1 ? 'Light all four altars and keep them burning: stand in their circles' : 'Light all four altars before the first one burns out', 'danger', 4.2);
        if (host) waveT = 8;
      } else if (t === 'kindle') { const n = st.altars.filter(v => v > 0).length; fireSound(ALTARS[ev.id].x, ALTARS[ev.id].z); say(n < 4 ? `Altar ${n} of 4 alight.` : 'All four altars burn.'); }
      else if (t === 'gutter') say('An altar has gone out. Light it again.');
      else if (t === 'rupture') {
        announce('THE HEART BURSTS', 'Something is coming out of it', 'danger', 3.2); rupturedT = 0;
        if (env.shake) env.shake(.6); burstSound();
      } else if (t === 'key') {
        if (keyMesh) keyMesh.visible = false;
        say('The conductor\'s key. It fits the cathedral door.');
      } else if (t === 'locked') { say('Locked. The conductor fell with the key somewhere in here.'); clank(CATHEDRAL_DOOR.x, CATHEDRAL_DOOR.z, .6); }
      else if (t === 'door') {
        if (keyMesh) keyMesh.visible = false;
        doorTarget = 1; for (const [x, z] of DOOR_CELLS) g[z][x] = 0;
        fields.clear(); if (env.gridChanged) env.gridChanged();
        announce('THE DOOR OPENS', 'Ring the four tower bells to wither the heart', 'warn', 3.4);
        clank(CATHEDRAL_DOOR.x, CATHEDRAL_DOOR.z, 1.6); if (env.shake) env.shake(.2);
        if (host) noise(CATHEDRAL_DOOR.x, CATHEDRAL_DOOR.z - 3, NOISE.winch);
      } else if (t === 'escape') {
        announce('RUN', 'The north door is open. Up the stair before it falls', 'danger', 3.4);
        if (env.shake) env.shake(1);
        for (const [x, z] of GATE_CELLS) g[z][x] = 0;
        fields.clear(); if (env.gridChanged) env.gridChanged();
        tear(); spill();
        if (host) { const m = spawn('mother', CENTRE.x, CENTRE.z + HEART_R + 1.6); mother = m; m.yaw = 0; for (const s of [-1, 1]) queue.push({ t: 4 + s, type: 'ashen', x: CENTRE.x + s * 6, z: CENTRE.z - 8 }); }
      } else if (t === 'fall') {
        const sl = slabs[ev.index]; if (sl && !sl.gone) { sl.fall = .001; crumbleSound(sl.mesh.position.x, sl.mesh.position.z); }
        const c = STAIR[ev.index]; if (c) { g[c[1]][c[0]] = 1; gridDirty = true; }
        for (const s of sconces) if (s.slab === ev.index) s.out = true;
      }
    }
    const bellOf = id => id === 0 ? bells[0] : id === 2 ? bells.find(b => b.lying) : id === 3 ? bells[bells.length - 1] : chainBell;

    /* ---------- local dangers: fire, falling stone, the collapse ---------- */
    let ventHurtT = 0, rockHurtT = 0, fellDone = false;
    const rocks = [];
    function harm(damage, cause, x, z) {
      if (env.harm) env.harm(damage, cause, x, z);
      else if (env.hurt) env.hurt({ pos: { x, z }, g: group, kind: 'warden', stats: { name: cause, damage, head: 1, radius: .5, height: 1 }, heart: true, cause }, damage);
    }
    function dangers(dt, me) {
      if (!me) return;
      ventHurtT -= dt; rockHurtT -= dt;
      // The vents.
      if (inArea('ash', me.x, me.z)) { const v = ventAt(me.x, me.z); if (v && ventPhase(v, st.clock) === 2 && ventHurtT <= 0) { ventHurtT = .85; harm(VENT.damage, 'fire', v.x, v.z); } }
      // The collapse: where the stair has gone there is nothing to stand on.
      if (st.stage === 'escape') {
        const i = stairIndex(me.x, me.z);
        if (i >= 0 && i < Math.floor(st.front) && !fellDone) { fellDone = true; harm(999, 'fall', me.x, me.z); }
        if (st.escapeLeft <= 0 && !fellDone) { fellDone = true; harm(999, 'buried', me.x, me.z); }
        // Stone from the roof, near whoever is still under it.
        debrisT -= dt;
        if (debrisT <= 0) {
          debrisT = rand(1.1, 2.4) * (quality() === 'low' ? 1.4 : 1);
          const a = rand(0, 6.3), r = rand(1.5, 7), x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r;
          if (!solidAt(g, x, z) || stairIndex(x, z) >= 0) dropRock(x, z);
        }
      }
      for (const k of rocks) {
        if (!k.on) continue;
        k.t += dt;
        if (k.t < 1.1) { k.mark.material.opacity = .35 + .35 * Math.sin(k.t * 20); k.mesh.position.y = 18; continue; }
        k.mesh.position.y = Math.max(.5, 18 - (k.t - 1.1) * (k.t - 1.1) * 60); k.mesh.rotation.x += dt * 4;
        if (k.mesh.position.y <= .5 && !k.landed) {
          k.landed = true; k.mark.visible = false;
          if (env.debris) env.debris(k.x, .5, k.z); crumbleSound(k.x, k.z, .7);
          const d = Math.hypot(me.x - k.x, me.z - k.z); if (env.shake) env.shake(Math.max(0, .5 - d * .05));
          if (d < 2.2 && rockHurtT <= 0) { rockHurtT = 1; harm(34, 'rock', k.x, k.z); }
        }
        if (k.t > 4) { k.on = false; k.mesh.visible = false; }
      }
    }
    function dropRock(x, z) {
      let k = rocks.find(r => !r.on);
      if (!k) {
        if (rocks.length >= 6) return;
        const m = materials(), mesh = new THREE.Mesh(boulder(rand(.6, 1.1), rocks.length), m.rock), mark = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.9, 24).rotateX(-Math.PI / 2), m.rune.clone());
        live.add(mesh); live.add(mark); k = { mesh, mark }; rocks.push(k);
      }
      k.on = true; k.t = 0; k.landed = false; k.x = x; k.z = z;
      k.mesh.visible = true; k.mesh.position.set(x, 18, z); k.mark.visible = true; k.mark.position.set(x, .06, z); k.mark.material.color.setHex(0xff3018);
      whoosh(900, 1, .02, 0, 3, 300);
    }

    /* ---------- the gate tears, the heart bursts ---------- */
    let tearT = -1, burstShown = false;
    function tear() { tearT = 0; whoosh(300, 1.6, .12, 0, 1.5, 80); tone('sawtooth', 70, 30, 1.4, .06); for (let i = 0; i < 6; i++) if (env.blood) env.blood(at(17) + rand(-3, 3), rand(1, 7), 9 * CELL + 1.6, null, 2); }
    function spill() {
      burstShown = true; if (heartMesh) heartMesh.visible = false;
      for (let i = 0; i < 14; i++) { const a = rand(0, 6.3); if (env.blood) env.blood(CENTRE.x + Math.sin(a) * 3, rand(2, 8), CENTRE.z + Math.cos(a) * 3, null, 3); if (i % 3 === 0 && env.debris) env.debris(CENTRE.x + Math.sin(a) * 4, 3, CENTRE.z + Math.cos(a) * 4); }
      for (const a of arteries) a.dead = 1;
    }

    /* ---------- sound ---------- */
    const audio = () => env.audio && env.audio();
    function tone(type, f0, f1, dur, peak, delay = 0, pan = 0) {
      const a = audio(); if (!a || peak < .0005) return;
      const n = a.ac.currentTime + delay, o = a.ac.createOscillator(), gn = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      o.type = type; o.frequency.setValueAtTime(f0, n); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + dur);
      gn.gain.setValueAtTime(.0001, n); gn.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), n + Math.min(.04, dur / 4)); gn.gain.exponentialRampToValueAtTime(.0001, n + dur);
      o.connect(gn); if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(a.out); } else gn.connect(a.out);
      o.start(n); o.stop(n + dur + .05);
    }
    function whoosh(freq, dur, peak, delay = 0, q = 1, to = freq, pan = 0) {
      const a = audio(); if (!a || !a.noise || peak < .0005) return;
      const n = a.ac.currentTime + delay, s = a.ac.createBufferSource(), f = a.ac.createBiquadFilter(), gn = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      s.buffer = a.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, n); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), n + dur);
      gn.gain.setValueAtTime(.0001, n); gn.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), n + dur * .15); gn.gain.exponentialRampToValueAtTime(.0001, n + dur);
      s.connect(f); f.connect(gn); if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(a.out); } else gn.connect(a.out);
      s.start(n); s.stop(n + dur + .05);
    }
    function place(x, z, range) {
      const me = env.local && env.local(); if (!me) return [0, 0];
      const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), yaw = me.yaw || 0;
      const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      return [clamp01(1 - d / range) * (clear(g, me.x, me.z, x, z) ? 1 : .5), d > .1 ? right / d : 0];
    }
    // A great bell: heard everywhere, loudest close by.
    function bigBellSound(x, z) {
      const [v, pan] = place(x, z, 140), k = .35 + .65 * v;
      for (const [f, a] of [[73.4, 1], [146.8, .55], [174.6, .35], [220.2, .3], [293.6, .18], [392, .1]]) tone('sine', f, f * .996, 7, .1 * k * a, 0, pan * .6);
      whoosh(2400, .25, .05 * k, 0, 1, 900, pan);
    }
    function chimeSound(x, z, i) { const [v, pan] = place(x, z, 40); const f = [523.3, 659.3, 784, 987.8][i] || 600; for (const [m, a] of [[1, 1], [2.76, .4], [5.4, .2]]) tone('sine', f * m, f * m, 2.4, .06 * (.3 + v) * a, 0, pan); }
    function wrongSound(x, z) { const [v, pan] = place(x, z, 60); for (const f of [233, 247, 311, 330]) tone('triangle', f, f * .97, 2.2, .05 * (.3 + v), 0, pan); whoosh(700, 2.5, .05, .3, 5, 300, -pan); }
    function chainSound(x, z, k = 1) { const [v, pan] = place(x, z, 45); for (let i = 0; i < 4; i++) { whoosh(rand(1800, 3200), .09, .05 * v * k, i * .11, 6, rand(900, 1400), pan); tone('square', rand(140, 190), 90, .07, .015 * v * k, i * .11, pan); } }
    function clank(x, z, k = 1) { const [v, pan] = place(x, z, 60); tone('square', 110, 60, .4, .05 * v * k, 0, pan); whoosh(1400, .4, .07 * v * k, 0, 2, 500, pan); }
    function waterSound() { const [v, pan] = place(SLUICE.x, SLUICE.z, 60); whoosh(300, DRAIN, .06 * (.2 + v), 0, .6, 120, pan); tone('sine', 60, 40, 3, .05 * v, 0, pan); }
    function fireSound(x, z) { const [v, pan] = place(x, z, 40); whoosh(400, 1.4, .09 * (.3 + v), 0, .8, 180, pan); }
    function burstSound() { tone('sine', 50, 22, 4, .25); tone('sawtooth', 90, 30, 2.5, .05); whoosh(160, 4, .2, 0, .5, 50); whoosh(1200, 2, .08, .2, 1, 200); }
    function crumbleSound(x, z, k = 1) { const [v, pan] = place(x, z, 70); whoosh(220, 1.6, .14 * (.25 + v) * k, 0, .7, 60, pan); tone('sine', 45, 28, 1.2, .1 * v * k, 0, pan); }
    function ventSound(x, z) { const [v, pan] = place(x, z, 18); if (v > .05) whoosh(260, VENT.burst, .07 * v, 0, .7, 140, pan); }
    let drone = null, beatAt = 0, rumbleT = 2, ambientT = 3;
    function startDrone() {
      const a = audio(); if (!a || drone) return;
      const gn = a.ac.createGain(), f = a.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; gn.gain.value = .0001;
      gn.gain.linearRampToValueAtTime(.05, a.ac.currentTime + 6); f.connect(gn); gn.connect(a.out);
      const voices = [36.7, 55, 73.4, 77.8].map((hz, i) => { const o = a.ac.createOscillator(), l = a.ac.createOscillator(), d = a.ac.createGain(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = hz; l.frequency.value = .04 + i * .025; d.gain.value = hz * .012; l.connect(d); d.connect(o.frequency); o.connect(f); o.start(); l.start(); return [o, l]; });
      drone = { g: gn, voices, ac: a.ac };
    }
    function stopSound() {
      if (!drone) return;
      const n = drone.ac.currentTime; drone.g.gain.cancelScheduledValues(n); drone.g.gain.setValueAtTime(drone.g.gain.value, n); drone.g.gain.linearRampToValueAtTime(0, n + .4);
      for (const nodes of drone.voices) for (const node of nodes) try { node.stop(n + .5); } catch (e) { /* stopped */ }
      drone = null;
    }
    const bpm = () => st.stage === 'towers' ? 44 + st.towers.filter(Boolean).length * 7 : st.stage === 'ritual' ? 78 + st.altars.filter(v => v > 0).length * 6 : st.stage === 'rupture' ? 150 : 0;
    function heartbeat(dt) {
      const rate = bpm(); if (!rate) return;
      beatPhase += dt * rate / 60;
      if (beatPhase >= 1) {
        beatPhase -= 1;
        const me = env.local && env.local(), d = me ? Math.hypot(me.x - CENTRE.x, me.z - CENTRE.z) : 30, k = .25 + .75 * clamp01(1 - d / 70);
        tone('sine', 58, 36, .22, .2 * k); tone('sine', 50, 32, .18, .14 * k, .24);
        if (d < 30 && env.shake && st.stage !== 'towers') env.shake(.05);
      }
    }
    function ambience(dt) {
      ambientT -= dt; if (ambientT > 0) return;
      ambientT = rand(3, 8);
      const pick = Math.random(), pan = rand(-1, 1);
      if (pick < .35) { const f = rand(900, 1800); tone('sine', f, f * .7, .35, .015, 0, pan); }
      else if (pick < .6) whoosh(rand(500, 1100), rand(1.6, 3), .016, 0, 6, rand(300, 800), pan);
      else if (pick < .75) { const f = rand(70, 90); tone('sine', f, f * .99, 5, .02, 0, pan); }       // a far bell's hum
      else if (pick < .85 && env.voice) { const me = env.local && env.local(); if (me) env.voice('shrieker', 'whisper', me.x + rand(-7, 7), 2, me.z + rand(-7, 7), .45); }
    }
    function rumble(dt) {
      if (st.stage !== 'escape') return;
      rumbleT -= dt; if (rumbleT > 0) return;
      rumbleT = rand(1.2, 2.6);
      whoosh(rand(90, 160), rand(1.8, 3), .09, 0, .6, 40, rand(-.5, .5)); tone('sine', 38, 26, 2, .08);
      if (env.shake) env.shake(.12);
    }

    /* ---------- every frame ---------- */
    let vis = 0, wrongN = 0, solidCache = null, lightT = 0;
    const ventWas = new Uint8Array(VENTS.length);
    function lead(age) { return age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25)); }
    function reckonFrame(e, x, z, ts) {
      if (!Number.isFinite(ts)) { e.vx = e.vz = 0; e.age = 0; return; }
      if (Number.isFinite(e.hostTs) && ts > e.hostTs) {
        const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && Math.hypot(vx, vz) < 12;
        e.vx = ok ? vx : 0; e.vz = ok ? vz : 0;
      } else if (!Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
      e.hostTs = ts; e.age = 0;
    }
    // Survivors' places, away from which new ones come out of the dark.
    function farPoint(targets, near) {
      const pool = OPEN.filter(([x, z]) => !g[z][x] && (!near || Math.hypot(at(x) - near.x, at(z) - near.z) < 40));
      for (let i = 0; i < 12; i++) {
        const [x, z] = pool[Math.random() * pool.length | 0] || [];
        if (x === undefined) break;
        const px = at(x), pz = at(z);
        if (targets.every(t => Math.hypot(t.x - px, t.z - pz) > 14 && !clear(g, t.x, t.z, px, pz))) return { x: px, z: pz };
      }
      return null;
    }
    let rush = 1; // creature pace from the game (a Blood Moon speeds them up)
    function update(dt, ctx = {}) {
      if (!shown) return;
      dt = Math.min(dt, .1); frameN++; vis += dt; solidCache = null;
      const targets = ctx.targets || [];
      lastTargets = targets; authoritative = ctx.authoritative !== false; players = Math.max(1, ctx.players || 1);
      rush = Number.isFinite(ctx.pace) && ctx.pace > 0 ? ctx.pace : 1; // a Blood Moon's pace (game.js)
      startDrone(); makeLights();
      const me = ctx.local || (env.local && env.local());
      // The cathedral door swings back slowly on its hinges; the lock glows while someone holds its key.
      if (doorOpen < doorTarget) { doorOpen = Math.min(doorTarget, doorOpen + dt * .45); const k = 1 - Math.pow(1 - doorOpen, 3); for (const d of doorLeaves) d.pivot.rotation.y = d.side * -1.45 * k; }
      if (lockGlow) lockGlow.material.opacity = st.key && !st.door ? .55 + Math.sin(vis * 4) * .25 : 0;
      if (keyMesh && keyMesh.visible) keyMesh.rotation.y = Math.sin(vis * .7) * .2;
      if (authoritative) {
        noiseT -= dt;
        for (const t of targets) {
          const key = t.id || (t.local ? 'me' : 'x'), shots = t.shots || 0, was = shotSeen.has(key) ? shotSeen.get(key) : shots;
          if (shots > was) noise(t.x, t.z, NOISE.shot);
          shotSeen.set(key, shots);
          if (noiseT <= 0) { const r = noiseOf(t, st.water); if (r > 0) noise(t.x, t.z, r); }
        }
        if (noiseT <= 0) noiseT = .25;
        for (const ev of step(st, { dt, targets, players })) present(ev, true);
        for (let i = queue.length - 1; i >= 0; i--) { const q = queue[i]; q.t -= dt; if (q.t <= 0) { queue.splice(i, 1); const p = resolve(g, { x: q.x, z: q.z }, KINDS[q.type].radius); spawnIf(q.type, p.x, p.z); } }
        // The ritual draws them in, wave on wave; the escape sends the burnt ones after you.
        if (st.stage === 'ritual') {
          waveT -= dt;
          if (waveT <= 0) { waveT = rand(14, 19) - (players - 1) * 2; for (let i = 0; i < 1 + (players > 1 ? 1 : 0) + (Math.random() < .5 ? 1 : 0); i++) { const p = farPoint(targets, CENTRE); if (p) spawnIf(Math.random() < .55 ? 'ringer' : 'ashen', p.x, p.z); } }
        } else if (st.stage === 'escape') {
          escapeSpawnT -= dt;
          if (escapeSpawnT <= 0) { escapeSpawnT = rand(9, 14); const p = resolve(g, { x: CENTRE.x + rand(-6, 6), z: CENTRE.z - 12 }, .5); spawnIf('ashen', p.x, p.z); }
        }
        for (const e of bodies) think(e, dt, targets);
        behindYou(dt, targets, false);
        heard.length = 0;
        for (let i = bodies.length - 1; i >= 0; i--) if (bodies[i].state === 'dead' && bodies[i].deadT > 7) { live.remove(bodies[i].g); bodies.splice(i, 1); }
        if (gridDirty) { gridDirty = false; fields.clear(); if (env.gridChanged) env.gridChanged(); }
      } else {
        st.clock += dt;
        if (st.stage === 'escape') { st.since += dt; st.escapeLeft = Math.max(0, ESCAPE.time - st.since); }
        for (const e of bodies) {
          e.t += dt;
          if (e.state === 'dead') { e.deadT += dt; continue; }
          const k = Math.min(1, dt * 10), ahead = e.state === 'down' ? 0 : lead(e.age = (e.age || 0) + dt);
          e.pos.x += (e.tx + (e.vx || 0) * ahead - e.pos.x) * k; e.pos.z += (e.tz + (e.vz || 0) * ahead - e.pos.z) * k; e.yaw = angle(e.yaw, e.tyaw, k);
        }
        if (gridDirty) { gridDirty = false; fields.clear(); if (env.gridChanged) env.gridChanged(); }
      }
      // Blows land on whoever is in reach when they fall, judged on each survivor's own screen.
      for (const e of bodies) if (e.attackN !== e.seenAttack) {
        e.seenAttack = e.attackN;
        const K = KINDS[e.type];
        if (me && e.state !== 'dead' && e.state !== 'down' && Math.hypot(me.x - e.pos.x, me.z - e.pos.z) < K.reach + .55) { if (env.hurt) env.hurt(e, K.damage); tone('square', 90, 50, .25, .05); }
        whoosh(e.boss ? 300 : 700, .35, .05, 0, 2, 150);
      }
      dangers(dt, me);
      show(dt, ctx, me);
    }

    /* ---------- what everyone sees and hears ---------- */
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _nearLights = [];
    const GOLD = new THREE.Color(0xffc860), BLOOD = new THREE.Color(0x30090a), ASH = new THREE.Color(0x3a3430);
    function show(dt, ctx, me) {
      ambience(dt); heartbeat(dt); rumble(dt);
      const beat = Math.pow(Math.max(0, Math.sin(beatPhase * Math.PI * 2)), 6), stageI = STAGES.indexOf(st.stage);
      // The heart: beats faster as the arteries die; in the last seconds it swells and shudders.
      if (heartMesh && heartMesh.visible) {
        const swell = st.stage === 'rupture' ? 1 + st.since * .06 + Math.sin(vis * 30) * .02 : 1;
        heartMesh.scale.setScalar((1 + beat * .07) * swell); heartInner.rotation.y += dt * .05;
        const fm = heartInner.material; if (fm.emissiveIntensity !== undefined) fm.emissiveIntensity = .8 + beat * 1.8 + (st.stage === 'rupture' ? 1.5 : 0);
      }
      if (heartLight) light(heartLight, (burstShown ? 1.2 + Math.sin(vis * 3) * .3 : (2 + beat * 5) * (st.stage === 'rupture' ? 1.6 : 1)) * heartSeen);
      // ...and its glow on the stone of the rotunda (the bake's red term), the veins on the floor pulsing with it.
      if (heartU) heartU.value = heartMesh && heartMesh.visible ? (.35 + beat * 1.1) * (st.stage === 'rupture' ? 1.8 : 1) : burstShown ? .12 : 0;
      if (veinMat && veinMat.emissiveIntensity !== undefined) veinMat.emissiveIntensity = burstShown ? .1 : .45 + beat * 1.3;
      cull(ctx.viewer || me, dt);
      // The arteries wither as their bells ring; the tower windows turn from blood to gold.
      for (const a of arteries) {
        const want = st.towers[a.tower] || burstShown ? 1 : 0; a.dead += (want - a.dead) * Math.min(1, dt * 1.5);
        a.mat.emissiveIntensity = (1 - a.dead) * (.6 + beat * 1.6); a.mat.color.copy(_c.setHex(0xffffff).lerp(ASH, a.dead));
        a.mesh.scale.setScalar(1 - a.dead * .25); if (a.twigs) a.twigs.visible = a.dead < .9;
      }
      for (const w of windows) {
        if (w.tower < 0) { w.mesh.material.color.setRGB(.2 + beat * .5 + (burstShown ? .2 : 0), .03, .02); continue; }
        w.mesh.material.color.copy(st.towers[w.tower] ? GOLD : _c.copy(BLOOD).multiplyScalar(1 + beat * 1.5));
      }
      for (const b of beacons) { b.k += ((st.towers[b.id] && st.stage !== 'escape' ? 1 : 0) - b.k) * Math.min(1, dt * 1.2); b.mat.opacity = b.k * (.22 + .06 * Math.sin(vis * 2 + b.id)); b.mesh.visible = b.k > .01; }
      // Bells swing when they ring.
      for (const b of bells) { if (b.lying) continue; b.ring = Math.max(0, b.ring - dt * .18); b.swing.rotation.x = Math.sin(vis * 3.6) * .45 * b.ring; }
      // The Belfry of Chains: drums turn while wound; the bell comes down its chains.
      winchFx.forEach((w, i) => {
        const turning = st.winding[i] !== null && st.winches[i] < 1 && lastTargets.some(t => Math.hypot(t.x - WINCHES[i].x, t.z - WINCHES[i].z) < USE_REACH + .6);
        if (turning || !authoritative && st.winding[i] !== null && st.winches[i] < 1 && (w.last === undefined || st.winches[i] !== w.last)) w.spin.rotation.x += dt * 3;
        w.last = st.winches[i];
        w.lampMat.color.setHex(st.winches[i] >= 1 ? 0xffc860 : st.winding[i] !== null ? 0xff6a20 : 0x5a0a06);
      });
      if (chainBell) {
        const y = 17.5 - ease(st.lowered) * 13.4; chainBell.gr.position.y = y;
        chainLinks.forEach((c, i) => {
          const w = WINCHES[i], top = _v.set(chainBell.gr.position.x + (w.x - chainBell.gr.position.x) * .1, y + .2, chainBell.gr.position.z + (w.z - chainBell.gr.position.z) * .1);
          const to = _s.set(w.x + (w.x > chainBell.gr.position.x ? .2 : -.2), 21.2, w.z);
          c.position.copy(top); const d = to.clone().sub(top), len = d.length(); c.scale.set(1, len, 1);
          c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        });
      }
      // The Drowned Belfry: the water goes down; the wheel turns while it drains.
      if (waterMesh) { waterMesh.position.y = .05 + 1.15 * st.water; waterMesh.visible = st.water > .01; if (waterMesh.material.normalMap) waterMesh.material.normalMap.offset.set(Math.sin(vis * .05) * .2, vis * .02); }
      if (sluiceWheel && st.drain > 0 && st.water > 0) sluiceWheel.rotation.z += dt * 2;
      // The Belfry of Whispers: a rung chime glows a moment; the plaque shows this night's order.
      chimeFx.forEach((c, i) => { c.glow = Math.max(st.chimes.includes(i) ? .45 : 0, c.glow - dt); c.gr.rotation.x = Math.sin(vis * 9) * .25 * c.glow; c.plateMat.color.setRGB(1 + c.glow * 2, 1 + c.glow * 1.4, 1 + c.glow * .6); });
      // The vents: a dull glow while quiet, a pulse before, fire while bursting.
      const vf = ventFx[0];
      if (vf) {
        const near = me && inArea('ash', me.x, me.z, 12);
        VENTS.forEach((v, i) => {
          const ph = ventPhase(v, st.clock), k = ph === 2 ? 1 : ph === 1 ? .45 + .35 * Math.sin(vis * 22) : .08;
          _m.compose(_v.set(v.x, .06, v.z), _q.identity(), _s.set(1, 1, 1)); vf.glow.setMatrixAt(i, _m);
          vf.glow.setColorAt && vf.glow.setColorAt(i, _c.setRGB(k, k, k));
          const h = ph === 2 ? .7 + .3 * Math.sin(vis * 30 + i) : .001;
          _m.compose(_v.set(v.x, 0, v.z), _q.identity(), _s.set(1, h, 1)); vf.fire.setMatrixAt(i, _m);
          if (near && ph === 2 && (ventWas[i] || 0) !== 2 && i % 4 === 0) ventSound(v.x, v.z);
          ventWas[i] = ph;
        });
        vf.glow.instanceMatrix.needsUpdate = vf.fire.instanceMatrix.needsUpdate = true; if (vf.glow.instanceColor) vf.glow.instanceColor.needsUpdate = true;
        vf.fire.visible = !!near; m_grate(near);
      }
      // The altars.
      const burn = burnFor(players);
      altarFx.forEach((fx, i) => {
        const on = st.stage === 'ritual' || st.stage === 'rupture', lit = st.altars[i] > 0 || st.stage === 'rupture' || st.stage === 'escape' && !burstShown;
        fx.lit = lit ? 1 : 0;
        fx.fire.visible = fx.glow.visible = lit;
        if (lit) { const f = 1 + Math.sin(vis * 13 + i) * .12; fx.fire.scale.set(1, f * (st.stage === 'ritual' ? .6 + .4 * st.altars[i] / burn : 1), 1); fx.glow.scale.setScalar(2.6 + Math.sin(vis * 9 + i) * .3); }
        fx.runeMat.opacity = on ? .3 + .2 * Math.sin(vis * 2 + i) + (lit ? .3 : 0) : .08;
        const kind = st.stage === 'ritual' ? (st.altars[i] > 0 ? st.altars[i] / burn : st.kindle[i] / RITUAL.kindle) : 0;
        fx.progress.visible = kind > .01; fx.progress.scale.set(kind, 1, kind);
        fx.ringMat.color.setHex(st.altars[i] > 0 ? (st.altars[i] / burn < .3 ? (Math.sin(vis * 14) > 0 ? 0xff2010 : 0x601008) : 0xffb050) : 0xff6a30);
      });
      // The gate tears open; the slabs of the stair fall into the dark.
      if (gateMesh) {
        if (tearT >= 0) { tearT += dt; const k = ease(tearT / 1.6); gateMesh.scale.set(1 - k * .85, 1 - k * .9, 1); gateMesh.position.y = 4.6 + k * 3.5; gateMesh.visible = k < .99; }
        else { gateMesh.visible = st.stage !== 'escape'; gateMesh.scale.set(1 + beat * .02, 1 + beat * .02, 1 + beat * .3); }
      }
      for (const s of slabs) {
        if (s.gone || !s.fall) continue;
        s.fall += dt; s.vy -= dt * (s.fall < .5 ? 3 : 14); s.mesh.position.y += s.vy * dt;
        if (s.fall < .5) s.mesh.position.x += Math.sin(vis * 60) * .02;
        else { s.mesh.rotation.x += s.spin.x * dt; s.mesh.rotation.z += s.spin.z * dt; }
        if (s.mesh.position.y < -60) { s.gone = true; s.mesh.visible = false; }
      }
      // Torch flames flicker (in their shader); those on fallen stone go out.
      flicker(dt);
      // Embers drift up out of the drop and off the heart.
      if (embers) {
        const p = embers.geometry.attributes.position, wind = st.stage === 'escape' ? 2.2 : 1;
        for (const d of emberData) { d.y += d.vy * dt * wind; d.x += Math.sin(vis * .7 + d.i) * dt * .2; if (d.y > (d.i % 3 === 0 ? 24 : 20)) seedEmber(d, false); p.setXYZ(d.i, d.x, d.y, d.z); }
        p.needsUpdate = true;
      }
      // The few real lights go to the brightest flames nearest the viewer.
      lightT -= dt;
      if (lightT <= 0 && lights.length) {
        lightT = .2;
        const v = ctx.viewer || me, vx = v ? v.x : CENTRE.x, vz = v ? v.z : CENTRE.z;
        _nearLights.length = 0;
        for (let i = 0; i < emitters.length; i++) {
          const e = emitters[i]; if (e.level() <= 0) continue;
          const dx = e.x - vx, dz = e.z - vz, d2 = dx * dx + dz * dz;
          if (d2 < 1600) { e._d2 = d2; _nearLights.push(e); }
        }
        _nearLights.sort((a, b) => a._d2 - b._d2);
        for (let i = 0; i < lights.length; i++) {
          const l = lights[i], p = _nearLights[i]; l.userData.e = p || null;
          if (p) { l.position.set(p.x, p.y, p.z); l.color.setHex(p.color, THREE.LinearSRGBColorSpace); }
        }
      }
      for (const l of lights) {
        const e = l.userData.e; if (!e) { light(l, 0); continue; }
        const f = e.sconce ? .82 + .18 * Math.sin((e.sconce.flicker || 0) * 1.3) : 1, sl = e.sconce && e.sconce.slab !== undefined ? slabs[e.sconce.slab] : null;
        if (sl) l.position.y = e.y + sl.mesh.position.y;
        light(l, e.level() * f);
      }
      // Bodies: their place, their pose.
      const eye = me ? { x: me.x, z: me.z, yaw: me.yaw, torch: me.torch && !(env.torchOut && env.torchOut()) } : null;
      for (const e of bodies) {
        const K = KINDS[e.type], f = e.g;
        f.position.set(e.pos.x, 0, e.pos.z); f.rotation.y = e.yaw;
        const s = e.state;
        // Stop-motion at a distance (for her, further off); eyes that hold the torch.
        const far = !eye || Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z) > (e.type === 'mother' ? 9 : 5);
        const mdt = dread ? dread.hold(e, f, dt, creepy() && far && (s === 'hunt' || s === 'roam' && e.type !== 'drowned')) : dt;
        if (dread && (!e.rig || e.rig.info.eyes)) dread.shine(e, eye, EYES[e.type], s === 'hunt' || s === 'attack' || e.lurkT > 0 ? 1 : s === 'roam' ? .6 : 0, sees);
        // How fast it really goes (a guest's bodies move by the host's word).
        const moved = e.px === undefined ? 0 : Math.hypot(e.pos.x - e.px, e.pos.z - e.pz) / Math.max(dt, 1e-3);
        e.px = e.pos.x; e.pz = e.pos.z; e.spd = (e.spd || 0) + (Math.min(moved, 12) - (e.spd || 0)) * (1 - Math.exp(-dt * 6));
        if (e.mixer) {
          const has = n => !!e.actions[n];
          // Walk, run or sprint by its speed, feet in step (creatures.js); it rises from the floor with its own
          // getting-up, and strikes with either of its blows.
          const step = (s === 'roam' || s === 'hunt') && HC ? HC.gait(e.rig, K.size, Math.max(e.spd, s === 'hunt' ? 1 : .3), e.id % 2 ? 'walk2' : 'walk', e.current, e.type === 'mother' ? .25 : .3) : null;
          // Standing (between blows, listening) it breathes and twitches rather than treading on the spot.
          const idle = e.id % 2 && has('idle2') ? 'idle2' : 'idle', stands = step && has(idle) && e.spd < (e.current === idle ? .3 : .12);
          if (s === 'dead' || s === 'down') play(e, has('death') ? 'death' : 'walk', has('death'));
          else if (s === 'attack') play(e, has('attack') ? (e.id % 2 && has('attack2') ? 'attack2' : 'attack') : 'walk', has('attack'));
          else if (s === 'rise') play(e, has('rise') ? 'rise' : has('scream') ? 'scream' : has('idle') ? 'idle' : 'walk', has('rise'));
          else play(e, stands ? idle : step ? step.clip : 'walk');
          const now = e.actions[e.current];
          if (now) now.timeScale = e.still ? 0 : stands ? 1 : step ? step.rate : s === 'rise' && e.current === 'rise' ? now.getClip().duration / (e.type === 'mother' ? 2.6 : 1.5) : 1;
          e.mixer.update(mdt * (s === 'dead' && !has('death') ? 0 : 1));
          if (e.cr) CR.setFar(e.cr, !eye || Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z) > HC.farAt(quality()));
        } else {
          e.inner.position.y = s === 'attack' ? .15 : Math.abs(Math.sin(vis * 6 + e.id)) * (s === 'hunt' ? .08 : .03);
          e.inner.rotation.x = s === 'attack' ? .5 : 0;
        }
        // Those without a death of their own sink and fall over; the newly risen climb out of the floor.
        const lay = (s === 'dead' || s === 'down') && !(e.actions && e.actions.death) ? Math.min(1, e.t * 2 + (e.deadT || 0)) : 0;
        e.inner.rotation.z = lay * 1.45; e.inner.position.x = lay * K.size * .25;
        // (one with a getting-up of its own lies on the floor and gets up instead)
        const sink = s === 'dead' ? Math.max(0, (e.deadT - 4) * .4) : s === 'rise' && !(e.actions && e.actions.rise) ? Math.max(0, 1 - e.t / 1.2) * K.size : 0;
        f.position.y = -sink;
        // (one whose rise begins lying down, like the Mother's, comes up out of the floor the first time; brought down, it gets up from where it lies)
        if (s === 'down') e.fell = true;
        if (s === 'rise' && !e.fell && e.cr && e.actions.rise && !e.cr.info.deep) f.position.y = -Math.max(0, 1 - e.t / (e.type === 'mother' ? 2.4 : 1.2)) * K.size * .54;
        f.visible = !(s === 'dead' && e.deadT > 6.5);
        if (e.hitAt > vis - .12 && e.inner.children[0]) e.inner.position.x += Math.sin(vis * 80) * .03;
      }
      // Stone falling from the roof (the telegraph ring pulses where it will land).
      if (rupturedT >= 0) rupturedT += dt;
    }
    // The pits under the vents glow with the wave.
    function m_grate(near) { const m = materials(); m.grate.emissiveIntensity = near ? .5 + .3 * Math.sin(vis * 2) : .4; }

    /* ---------- survivors' guns ---------- */
    function trace(o, d, max) {
      let best = null;
      for (const e of bodies) {
        if (e.state === 'dead' || e.state === 'down' || e.state === 'rise' && e.t < .4) continue;
        // (one on all fours is hit in the face where its face is)
        if (e.type === 'drowned' && CR) { const t = CR.headAt(e.cr, e.rig, o, d, best ? best.distance : max); if (t >= 0) { best = { e, distance: t, y: o.y + d.y * t, head: true }; continue; } }
        const K = KINDS[e.type], ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = d.x * d.x + d.z * d.z; if (a < 1e-5) continue;
        const r = K.radius, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * c; if (disc < 0) continue;
        let t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a);
        if (t < 0 || t >= max || best && t >= best.distance) continue;
        const y = o.y + d.y * t; if (y < 0 || y > K.height) continue;
        best = { e, distance: t, y, head: y > K.height * .82 };
      }
      return best;
    }
    function hit(e, damage, dir) {
      if (!e || !e.heart || e.state === 'dead' || e.state === 'down') return false;
      e.hitAt = vis;
      if (env.blood) env.blood(e.pos.x, KINDS[e.type].height * .6, e.pos.z, dir, Math.min(2, damage * .5));
      if (!authoritative) { dealt.set(e.id, (dealt.get(e.id) || 0) + damage); return false; }
      return wound(e, damage);
    }
    function wound(e, damage) {
      const K = KINDS[e.type];
      e.hp -= damage;
      const near = lastTargets.slice().sort((a, b) => Math.hypot(a.x - e.pos.x, a.z - e.pos.z) - Math.hypot(b.x - e.pos.x, b.z - e.pos.z))[0];
      if (near && e.state !== 'attack' && e.state !== 'rise') { e.goal = { x: near.x, z: near.z }; e.state = 'hunt'; e.lost = 0; }
      if (e.hp > 0) return false;
      e.hp = 0; e.t = 0; e.dead = true;
      if (K.boss) { e.state = 'down'; if (env.voice) env.voice(K.kind, 'death', e.pos.x, K.head, e.pos.z, 1); if (env.banner) env.banner('SHE FALLS', { tone: 'objective', kicker: 'Not for long. Run', duration: 2.4 }); }
      else { e.state = 'dead'; e.deadT = 0; if (env.voice) env.voice(K.kind, 'death', e.pos.x, K.head, e.pos.z, .9); }
      return true;
    }
    function laser(x, z, range) {
      const out = [];
      for (const e of bodies) if (e.state !== 'dead' && e.state !== 'down' && Math.hypot(e.pos.x - x, e.pos.z - z) < range && clear(g, x, z, e.pos.x, e.pos.z) && wound(e, e.boss ? 14 : 99)) out.push(e);
      noise(x, z, NOISE.laser);
      return out;
    }
    function bodyBlocks(from, to, r) {
      for (const e of bodies) {
        if (e.state === 'dead' || e.state === 'down') continue;
        const p = e.pos, min = r + KINDS[e.type].radius * .8, now = Math.hypot(to.x - p.x, to.z - p.z);
        if (now < min && now < Math.hypot(from.x - p.x, from.z - p.z)) return true;
      }
      return false;
    }
    function frameHead(e) {
      if (!e || !e.heart || !e.headBone) return;
      const head = e.g.userData.head; if (head.parent !== e.g) return; // it rides on the head bone already
      e.g.updateMatrixWorld(true);
      e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------- co-op ---------- */
    // Host to guests, ten times a second: [stage, clock*10, towers bits, winches*100 x3, winding bits, lowered*100,
    //   water*100, drain, chimes, order, altars*10 x4, kindle*10 x4, since*10, front*100, wrongs,
    //   bodies [[id, kind, x*10, z*10, yaw*100, state, attacks, hp*10]]]
    function frame() {
      return [STAGES.indexOf(st.stage), Math.round(st.clock * 10), st.towers.reduce((b, v, i) => b | (v ? 1 << i : 0), 0) | (st.key ? 16 : 0) | (st.door ? 32 : 0), st.winches.map(v => Math.round(v * 100)),
        st.winding.reduce((b, v, i) => b | (v !== null ? 1 << i : 0), 0), Math.round(st.lowered * 100), Math.round(st.water * 100), st.drain > 0 ? 1 : 0,
        st.chimes.slice(), st.order.slice(), st.altars.map(v => Math.round(v * 10)), st.kindle.map(v => Math.round(v * 10)), Math.round(st.since * 10), Math.round(st.front * 100), wrongN,
        bodies.filter(e => !(e.state === 'dead' && e.deadT > 5)).slice(0, 14).map(e => [e.id, KIND_IDS.indexOf(e.type), Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), Math.round(e.yaw * 100), STATES.indexOf(e.state), e.attackN, Math.round(e.hp * 10)])];
    }
    const nums = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    function apply(data, ts) {
      if (!Array.isArray(data) || data.length < 16 || !Array.isArray(data[15])) return;
      const num = v => Number.isFinite(v) ? v : 0;
      if (!nums(data[3], 3) || !nums(data[10], 4) || !nums(data[11], 4) || !Array.isArray(data[8]) || !nums(data[9], 4)) return;
      const was = { stage: st.stage, key: st.key, door: st.door, towers: st.towers.slice(), winches: st.winches.slice(), winding: st.winding.slice(), lowered: st.lowered, water: st.water, drain: st.drain, chimes: st.chimes.slice(), altars: st.altars.slice(), front: st.front };
      st.stage = STAGES[num(data[0])] || st.stage; st.clock = Math.max(st.clock - .5, num(data[1]) / 10);
      const bits = num(data[2]); st.towers = [0, 1, 2, 3].map(i => !!(bits & 1 << i)); st.key = !!(bits & 16); st.door = !!(bits & 32);
      st.winches = data[3].map(v => Math.max(0, Math.min(1, v / 100)));
      const wb = num(data[4]); st.winding = [0, 1, 2].map(i => wb & 1 << i ? (st.winding[i] !== null ? st.winding[i] : st.clock) : null);
      st.lowered = num(data[5]) / 100; st.water = num(data[6]) / 100; st.drain = data[7] ? (st.drain || st.clock || .001) : 0;
      st.chimes = data[8].filter(v => Number.isInteger(v) && v >= 0 && v < 4).slice(0, 4);
      const order = data[9].map(v => v | 0); if (order.slice().sort().join() === '0,1,2,3' && order.join() !== st.order.join()) { st.order = order; if (plaque) plaque.material.map = plaqueTexture(order); }
      st.altars = data[10].map(v => v / 10); st.kindle = data[11].map(v => v / 10); st.since = num(data[12]) / 10; st.front = num(data[13]) / 100;
      if (st.stage === 'escape') st.escapeLeft = Math.max(0, ESCAPE.time - st.since);
      // What changed is shown as it would have been on the host.
      const ev = [];
      if (st.key && !was.key && !st.door) ev.push({ type: 'key' });
      if (st.door && !was.door) ev.push({ type: 'door' });
      if (was.stage !== st.stage) for (let i = STAGES.indexOf(was.stage) + 1; i <= STAGES.indexOf(st.stage); i++) if (i > 0) ev.push({ type: STAGES[i] });
      for (let i = 0; i < 3; i++) { if (st.winding[i] !== null && was.winding[i] === null) ev.push({ type: 'winch', id: i }); if (st.winches[i] >= 1 && was.winches[i] < 1) ev.push({ type: 'winchDone', id: i }); else if (Math.floor(st.winches[i] * WIND) > Math.floor(was.winches[i] * WIND)) ev.push({ type: 'winchTick', id: i }); }
      if (st.lowered >= 1 && was.lowered < 1) ev.push({ type: 'lowered' });
      if (st.drain && !was.drain) ev.push({ type: 'sluice' });
      if (st.water <= 0 && was.water > 0) ev.push({ type: 'drained' });
      if (st.chimes.length > was.chimes.length) for (let n = was.chimes.length; n < st.chimes.length; n++) ev.push({ type: 'chime', id: st.chimes[n], n: n + 1 });
      const wrongs = num(data[14]); if (wrongs > wrongN) { ev.push({ type: 'wrong', id: was.chimes.length ? was.chimes[was.chimes.length - 1] : 0 }); wrongN = wrongs; }
      for (let i = 0; i < 4; i++) if (st.towers[i] && !was.towers[i]) ev.push({ type: 'bell', id: i });
      for (let i = 0; i < 4; i++) { if (st.altars[i] > 0 && !(was.altars[i] > 0)) ev.push({ type: 'kindle', id: i }); else if (!(st.altars[i] > 0) && was.altars[i] > 0 && st.stage === 'ritual') ev.push({ type: 'gutter', id: i }); }
      for (let i = Math.floor(was.front); i < Math.floor(st.front) && i < STAIR.length; i++) ev.push({ type: 'fall', index: i });
      // Order: the bells before the ritual they open.
      ev.sort((a, b) => (a.type === 'ritual' || a.type === 'rupture' || a.type === 'escape' ? 1 : 0) - (b.type === 'ritual' || b.type === 'rupture' || b.type === 'escape' ? 1 : 0));
      // A guest who joins late catches up without a flood of messages.
      quiet = ev.length > 5; for (const e of ev) present(e, false); quiet = false;
      // Bodies.
      const seen = new Set();
      for (const v of data[15].slice(0, 14)) {
        if (!Array.isArray(v) || v.length < 8 || !v.every(Number.isFinite)) continue;
        const type = KIND_IDS[v[1]]; if (!type) continue;
        seen.add(v[0]);
        let e = bodies.find(o => o.id === v[0]);
        if (!e) { e = spawn(type, v[2] / 10, v[3] / 10, v[0], STATES[v[5]] || 'roam'); e.seenAttack = v[6]; if (type === 'mother') mother = e; }
        reckonFrame(e, v[2] / 10, v[3] / 10, ts); e.tx = v[2] / 10; e.tz = v[3] / 10; e.tyaw = v[4] / 100;
        const s = STATES[v[5]] || 'roam';
        if (s !== e.state) {
          if ((s === 'dead' || s === 'down') && vis - e.hitAt < 1.6 && env.onKill) env.onKill(e, false);
          e.state = s; e.t = 0; e.dead = s === 'dead' || s === 'down'; if (s === 'dead') e.deadT = 0;
        }
        e.attackN = v[6]; e.hp = v[7] / 10;
      }
      for (let i = bodies.length - 1; i >= 0; i--) if (!seen.has(bodies[i].id)) { if (bodies[i] === mother) mother = null; live.remove(bodies[i].g); bodies.splice(i, 1); }
    }
    function report() {
      if (!dealt.size) return null;
      return [...dealt].slice(-8).map(([id, total]) => [id, Math.round(total * 10)]);
    }
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      // The first report from each partner after taking the level over (adopt) only sets where their totals stand:
      // the host before already counted those hits.
      let done = applied.get(peer), first = false; if (!done) { applied.set(peer, done = new Map()); first = baseline; }
      for (const v of list.slice(0, 8)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue;
        const total = v[1] / 10;
        if (first) { done.set(v[0], total); continue; }
        const extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue;
        done.set(v[0], total);
        const e = bodies.find(o => o.id === v[0]); if (e && e.state !== 'dead' && e.state !== 'down') wound(e, extra);
      }
    }
    // A use, on the host (by anyone) and on its own (solo). Returns whether anything happened.
    function useNow(id) {
      if (!authoritative) return false;
      const ev = use(st, id);
      for (const e of ev) { if (e.type === 'wrong') wrongN++; present(e, true); }
      return ev.length > 0;
    }

    // This machine takes the level over from a host who left (co-op): new creatures get ids past the ones it mirrors,
    // and each partner's running hit totals are taken as already counted.
    function adopt() {
      let top = 0; for (const e of bodies) top = Math.max(top, e.id | 0);
      nextId = Math.max(nextId, top + 1); dealt.clear(); applied.clear(); baseline = true; authoritative = true; guestBuild = false;
    }

    /* ---------- on and off ---------- */
    function clearEnemies() { for (const e of bodies) live.remove(e.g); bodies.length = 0; mother = null; queue.length = 0; }
    // from: 'start' (down the stair from the level before) or 'back' (should anyone come down again: as fresh).
    function build(worldSeed, from = 'start') {
      clearEnemies(); stopSound();
      entered = from; g = grid(); st = initialState(worldSeed | 0 || 1); nextId = 1; vis = 0; wrongN = 0; behindT = rand(40, 70); behindN = 0;
      dealt.clear(); applied.clear(); shotSeen.clear(); heard.length = 0; fields.clear(); baseline = false;
      winchSpawned = false; wrongSpawned = 0; waveT = 14; escapeSpawnT = 10; gridDirty = false; rupturedT = -1; tearT = -1; burstShown = false; fellDone = false; ventHurtT = 0; rockHurtT = 0; debrisT = 4;
      if (!arch.children.length) architecture();
      if (plaque) plaque.material.map = plaqueTexture(st.order);
      if (heartMesh) { heartMesh.visible = true; heartMesh.scale.setScalar(1); }
      if (gateMesh) { gateMesh.visible = true; gateMesh.scale.set(1, 1, 1); gateMesh.position.y = 4.6; }
      for (const s of slabs) { s.fall = 0; s.vy = 0; s.gone = false; s.mesh.visible = true; s.mesh.position.y = 0; s.mesh.rotation.set(0, 0, 0); }
      for (const s of sconces) s.out = false;
      for (const a of arteries) a.dead = 0;
      for (const b of beacons) b.k = 0;
      for (const b of bells) b.ring = 0;
      for (const k of rocks) { k.on = false; k.mesh.visible = false; k.mark.visible = false; }
      if (chainBell) chainBell.gr.position.y = 17.5;
      doorOpen = doorTarget = 0; for (const d of doorLeaves) d.pivot.rotation.y = 0; if (keyMesh) keyMesh.visible = true;
      // Three Bellringers keep the cloisters; a burnt one walks the narthex.
      if (!guestBuild) {
        spawn('ringer', at(5), at(16), 0, 'roam'); spawn('ringer', at(29), at(18), 0, 'roam'); spawn('ashen', at(17) + 2, at(23), 0, 'roam');
        if (players > 1) spawn('ringer', at(5), at(22), 0, 'roam');
      }
      load();
      return g;
    }
    function setShown(on) {
      if (on === shown) return;
      shown = on;
      if (on) scene.add(group); else { scene.remove(group); stopSound(); }
    }
    // Warm-up: reveal all culled zones, hidden effects, and one body per loaded creature kind so shader pipelines
    // compile during warmLevel() instead of stalling on first room entry or boss spawn.
    function prewarm() {
      const saved = [];
      const reveal = o => { if (!o) return; saved.push([o, o.visible]); o.visible = true; };
      for (const r of Object.keys(zones)) {
        reveal(zones[r]);
        if (zoneParts[r]) { reveal(zoneParts[r].n); reveal(zoneParts[r].m); reveal(zoneParts[r].s); }
      }
      for (const b of beacons) reveal(b.mesh);
      for (const fx of altarFx) { reveal(fx.fire); reveal(fx.glow); reveal(fx.progress); }
      if (rocks[0]) { reveal(rocks[0].mesh); reveal(rocks[0].mark); }
      reveal(waterMesh); reveal(gateMesh);
      if (ventFx[0]) reveal(ventFx[0].fire);
      const staged = [];
      if (CR && rigs.size) {
        for (const type of KIND_IDS) {
          const K = KINDS[type], rig = K && K.model ? rigs.get(K.model) : null;
          if (!rig) continue;
          const b = CR.body(rig); CR.paint(b, LOOK[type], 'heart:' + type);
          for (const m of [...b.near, ...b.far]) { m.visible = true; m.frustumCulled = false; }
          const gr = new THREE.Group(); gr.position.set(CENTRE.x, -10, CENTRE.z); gr.scale.setScalar(K.size / rig.src); gr.add(b.model);
          live.add(gr); staged.push(gr);
        }
      }
      return () => {
        for (let i = saved.length - 1; i >= 0; i--) saved[i][0].visible = saved[i][1];
        for (const gr of staged) live.remove(gr);
      };
    }
    const status = () => ({ stage: st.stage, towers: st.towers.filter(Boolean).length, rung: st.towers.slice(), winches: st.winches.slice(), lowered: st.lowered, water: st.water,
      chimes: st.chimes.length, order: st.order.slice(), altars: st.altars.filter(v => v > 0).length, burning: st.altars.slice(), kindle: st.kindle.slice(), since: st.since,
      escapeLeft: Math.ceil(st.escapeLeft), front: st.front, key: st.key, door: st.door, mother: mother ? mother.state : 'none', motherHp: mother ? mother.hp / mother.max : 0, enemies: alive().length, entered });

    return {
      load, build, update, trace, hit, laser, bodyBlocks, frameHead, frame, apply, report, applyHits, adopt, clearEnemies, stopSound, prewarm,
      show: () => setShown(true), hide: () => setShown(false),
      guest(on) { guestBuild = !!on; },
      // QA and screenshots: stand a Bellringer behind the survivors now (host or solo).
      creep: () => authoritative ? behindYou(0, lastTargets, true) : false,
      // QA and screenshots: one of them, here (host or solo).
      qaSpawn: (type, x, z, state = 'roam') => authoritative && KINDS[type] ? spawn(type, x, z, 0, state) : null,
      grid: () => g,
      resolve: (p, r) => resolve(g, p, r),
      blocks: (x, y, z) => blocks(g, x, y, z),
      wade: p => inWater(p.x, p.z, st.water) ? .72 : 1,
      noise,
      // What a survivor at p could use now ('bell:0', 'winch:1', 'sluice', 'chime:2'), or null.
      usable: (p, slack = 0) => usable(st, p, slack),
      use: id => useNow(id),
      locked: p => locked(st, p),
      altarAt: (p, slack = 0) => st.stage === 'ritual' ? altarAt(p, slack) : -1,
      leaving: p => leaving(p, st.stage),
      enemies: () => bodies.filter(e => e.state !== 'dead' && e.state !== 'down'),
      status,
      // For tests and the QA hooks: jump the night forward.
      cheat(what) {
        if (!authoritative) return;
        if (!st.door) { st.key = true; st.door = true; present({ type: 'door' }, true); }
        if (what === 'door') return;
        if (what === 'towers') { for (let i = 0; i < 4; i++) if (!st.towers[i]) { st.towers[i] = true; present({ type: 'bell', id: i }, true); } st.winches = [1, 1, 1]; st.lowered = 1; st.water = 0; }
        else if (what === 'ritual') { this.cheat('towers'); for (const ev of step(st, { dt: .01, targets: [], players })) present(ev, true); }
        else if (what === 'escape') { this.cheat('ritual'); st.altars = [9, 9, 9, 9]; for (let i = 0; i < 3; i++) for (const ev of step(st, { dt: i === 2 ? ESCAPE.rupture + .1 : .01, targets: [], players })) present(ev, true); }
      },
      get mother() { return mother && mother.state !== 'dead' ? mother : null; },
      get torch() { return 1; },
      get loaded() { return !loading || rigs.size > 0; },
      get shown() { return shown; }
    };
  }

  return Object.freeze({
    N, CELL, H, MAP, CENTRE, R, DOOR, HEART_R, AREAS, STAIR, GATE_CELLS, BACK_CELLS, DOOR_CELLS, CATHEDRAL_DOOR, KEY_SPOT, START, BACK_ENTRY, EXIT, ALTARS, ALTAR_REACH, PILLARS, TOWERS,
    VENTS, VENT, WINCHES, WIND, SLUICE, DRAIN, WATER, CHIMES, SIGNS, RITUAL, ESCAPE, STAGES, KINDS, STATES, NOISE, USE_REACH,
    grid, at, cellOf, inArea, areaOf, ventPhase, ventAt, chimeOrder, burnFor, frontAt, solidCell, solidAt, inShell, resolve, blocks, clear, field,
    downhill, usable, locked, leaving, stairIndex, altarAt, inWater, noiseOf, initialState, step, use, create: typeof create === 'function' ? create : null
  });
});
