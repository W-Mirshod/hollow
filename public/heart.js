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
  // Where the key is turned (the narthex side of the door), and where the conductor fell (with his key, unless a
  // survivor brought it down from the train).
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
    ringer: Object.freeze({ name: 'Bellringer', model: 'ghoul', kind: 'stalker', hp: 6.5, walk: 1.3, chase: 4.15, reach: 1.7, damage: 26, cooldown: 1.5, radius: .45, height: 2.25, head: 1.95, size: 2.25, src: 3.15, vision: 17, hearing: 1 }),
    drowned: Object.freeze({ name: 'The Drowned', model: 'crawler', kind: 'crawler', hp: 3.6, walk: 1.6, chase: 5.3, reach: 1.45, damage: 16, cooldown: 1.15, radius: .5, height: .95, head: .6, size: .95, src: 1.5, vision: 11, hearing: 1.2 }),
    ashen: Object.freeze({ name: 'The Ashen', model: 'burnt', kind: 'shrieker', hp: 4.6, walk: 2, chase: 5.9, reach: 1.5, damage: 20, cooldown: 1.25, radius: .42, height: 1.85, head: 1.62, size: 1.85, src: 2.3, vision: 15, hearing: 1 }),
    mother: Object.freeze({ name: 'The Hollow Mother', model: 'ghoul', kind: 'warden', hp: 170, walk: 2.2, chase: 4.7, reach: 3.2, damage: 58, cooldown: 2.1, radius: 1.15, height: 5.6, head: 4.85, size: 5.6, src: 3.15, vision: 60, hearing: 3, boss: true, down: 11 })
  });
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
  function field(g, cx, cz) {
    const out = new Int16Array(N * N).fill(-1);
    if (solidCell(g, cx, cz)) return out;
    const q = new Int16Array(N * N * 2); let head = 0, tail = 0;
    out[cz * N + cx] = 0; q[tail++] = cx; q[tail++] = cz;
    while (head < tail) {
      const x = q[head++], z = q[head++], d = out[z * N + x];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (solidCell(g, nx, nz) || out[nz * N + nx] >= 0) continue;
        if (Math.hypot(at(nx) - CENTRE.x, at(nz) - CENTRE.z) < HEART_R + .4) continue;
        out[nz * N + nx] = d + 1; q[tail++] = nx; q[tail++] = nz;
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
  const CLIPS = Object.freeze({
    ghoul: { idle: [.7, 4.6], walk: [29.46, 30.24], attack: [9.8, 10.85], hit: [7.0, 7.65], death: [8.85, 9.62] },
    crawler: { walk: [0, 5.1] },
    burnt: { walk: [0, 1] }
  });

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
        wax: std({ color: 0xe0d6bc, roughness: .5, metalness: 0, emissive: 0x2a1606 }),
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

    /* ---------- the cathedral, built once ---------- */
    const arch = new THREE.Group(); arch.name = 'heart-architecture'; group.add(arch);
    const live = new THREE.Group(); live.name = 'heart-live'; group.add(live);
    const emitters = [];                 // light sources the few real lights are handed to: {x, y, z, color, level()}
    let heartMesh = null, heartInner = null, dais = null, plaque = null, gateMesh = null, waterMesh = null, sluiceWheel = null, flames = null;
    const arteries = [], windows = [], altarFx = [], ventFx = [], winchFx = [], chimeFx = [], bells = [], beacons = [], slabs = [], sconces = [];
    let chainBell = null, chainLinks = [];
    let doorLeaves = [], doorOpen = 0, doorTarget = 0, keyMesh = null, lockGlow = null;
    const ROTUNDA_TOP = 14, DOME = 15;
    const isRotunda = (cx, cz) => cx >= 9 && cx <= 25 && cz >= 9 && cz <= 25 && Math.hypot(at(cx) - CENTRE.x, at(cz) - CENTRE.z) < R + .6 && !(cz === 9);
    const inStairZone = (cx, cz) => cx >= 9 && cx <= 25 && cz <= 8;
    const wallLight = (cx, cz, dx, dz, y = 3) => { if (solidCell(MAP, cx + dx, cz + dz)) sconces.push({ x: at(cx) + dx * (CELL / 2 - .25), y, z: at(cz) + dz * (CELL / 2 - .25) }); };
    function heightOf(cx, cz) {
      const x = at(cx), z = at(cz);
      if (inStairZone(cx, cz)) return 0;
      if (isRotunda(cx, cz)) return -1;
      for (const k of ['ash', 'chains', 'whispers', 'drowned']) if (inArea(k, x, z)) return 22;
      if (inArea('narthex', x, z)) return 11;
      if (BACK_CELLS.some(([a, b]) => a === cx && b === cz)) return 6;
      if (TOWERS.some(t => t.door[0] === cx && t.door[1] === cz)) return 6;
      if ((cx <= 3 || cx >= 31) && cz >= 10 && cz <= 24) return 7;      // the side chapels
      return 9;
    }
    function architecture() {
      const m = materials(), T = 4;
      const walls = [], towerWalls = [], floors = [], ceils = [];
      const open = (cx, cz) => !solidCell(MAP, cx, cz) || GATE_CELLS.some(([a, b]) => a === cx && b === cz) || DOOR_CELLS.some(([a, b]) => a === cx && b === cz);
      for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) {
        if (!open(cx, cz) || inStairZone(cx, cz) && !GATE_CELLS.some(([a, b]) => a === cx && b === cz)) continue;
        const h = GATE_CELLS.some(([a, b]) => a === cx && b === cz) ? 9 : heightOf(cx, cz);
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL;
        const inside = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].every(([x, z]) => Math.hypot(x - CENTRE.x, z - CENTRE.z) < R);
        if (!inside && !inWater(at(cx), at(cz), 1)) quad(floors, [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], x0 / T, x1 / T, z1 / T, z0 / T);
        if (h < 0) continue;
        quad(ceils, [x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], x0 / T, x1 / T, z0 / T, z1 / T);
        const list = h > 15 ? towerWalls : walls;
        const face = (nx, nz, a, b, c, d, u0, u1) => {
          let lo = 0;
          if (cx === 17 && cz === 33 && nz === 34) return;              // the stair back up runs on into the dark
          if (open(nx, nz)) {
            if (inStairZone(nx, nz)) return;                            // the cavern has no walls of cells
            const h2 = GATE_CELLS.some(([p, q]) => p === nx && q === nz) ? 9 : heightOf(nx, nz);
            if (h2 < 0 || h2 >= h) return;
            lo = h2;
          }
          // the jagged cell edges behind the round wall are never seen
          const mx = (a[0] + b[0]) / 2 - CENTRE.x, mz = (a[2] + b[2]) / 2 - CENTRE.z, md = Math.hypot(mx, mz);
          if (md > R - .6 && md < R + 4.6 && !(Math.abs(mx) < DOOR + .1 || Math.abs(mz) < DOOR + .1)) return;
          quad(list, [a[0], lo, a[2]], [b[0], lo, b[2]], [b[0], h, b[2]], [a[0], h, a[2]], u0, u1, lo / T, h / T);
        };
        face(cx, cz - 1, [x1, 0, z0], [x0, 0, z0], null, null, x1 / T, x0 / T);
        face(cx, cz + 1, [x0, 0, z1], [x1, 0, z1], null, null, x0 / T, x1 / T);
        face(cx - 1, cz, [x0, 0, z0], [x0, 0, z1], null, null, z0 / T, z1 / T);
        face(cx + 1, cz, [x1, 0, z1], [x1, 0, z0], null, null, z1 / T, z0 / T);
      }
      const add = (geo, mat, parent = arch) => { const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; parent.add(mesh); return mesh; };
      add(quads(walls), m.wall); add(quads(towerWalls), m.tower); add(quads(floors), m.floor); add(quads(ceils), m.vault);
      rotunda(m, add); heart(m, add); altars(m, add); cloisters(m, add);
      ash(m, add); chains(m, add); drowned(m, add); whispers(m, add);
      stair(m, add); backStair(m, add); station(m, add); cathedralDoor(m, add); bones(m, add);
      // Every flame in the level, one merged cloud of sprites... drawn as small additive cones that flicker as one.
      const flameGeo = new THREE.ConeGeometry(.11, .42, 6, 1, true).translate(0, .21, 0);
      flames = new THREE.InstancedMesh(flameGeo, m.flame, Math.max(1, sconces.length));
      const mm = new THREE.Matrix4();
      sconces.forEach((s, i) => { mm.compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)); flames.setMatrixAt(i, mm); });
      flames.count = sconces.length; arch.add(flames);
      for (const s of sconces) if (s.slab === undefined) { const sp = new THREE.Sprite(m.sprite); sp.scale.setScalar(.9); sp.position.set(s.x, s.y + .22, s.z); arch.add(sp); }
      const iron = [];
      for (const s of sconces) if (s.slab === undefined) iron.push({ geo: new THREE.CylinderGeometry(.13, .06, .3, 6), m: M(s.x, s.y - .12, s.z) }, { geo: new THREE.BoxGeometry(.08, .55, .08), m: M(s.x, s.y - .45, s.z) });
      add(merge(iron), m.iron);
      sconces.forEach((s, i) => { s.index = i; s.flicker = rand(0, 9); emitters.push({ x: s.x, y: s.y + .3, z: s.z, color: 0xff9a48, sconce: s, level: () => s.out ? 0 : .8 }); });
    }
    // The round hall: its floor of rings, its wall in four arcs between the doors, the arched doors, the dome and the
    // lancet windows that turn gold as the towers ring.
    function rotunda(m, add) {
      const floor = new THREE.CircleGeometry(R + .4, 72); floor.rotateX(-Math.PI / 2); uvScale(floor, (R + .4) * 2 / 4);
      { const p = floor.attributes.position, u = floor.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 4, p.getZ(i) / 4); }
      const disc = add(floor, m.floor); disc.position.set(CENTRE.x, .012, CENTRE.z);
      // Rings of darker inlay and a great rune circle, glowing faintly.
      for (const [r0, r1] of [[6.2, 6.5], [12.4, 12.7], [R - 1.4, R - 1.1]]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 72).rotateX(-Math.PI / 2), m.rune); ring.position.set(CENTRE.x, .03, CENTRE.z); arch.add(ring);
      }
      const gap = Math.asin((DOOR + .05) / R);
      const wallMat = m.wall.clone(); wallMat.side = THREE.BackSide;
      for (let k = 0; k < 4; k++) {
        const geo = new THREE.CylinderGeometry(R, R, ROTUNDA_TOP, 40, 1, true, k * Math.PI / 2 + gap, Math.PI / 2 - gap * 2);
        uvScale(geo, R * (Math.PI / 2 - gap * 2) / 4, ROTUNDA_TOP / 4);
        add(geo, wallMat).position.set(CENTRE.x, ROTUNDA_TOP / 2, CENTRE.z);    // seen from within
      }
      // Each doorway: a wall panel with a round arch cut in it, and pilasters each side.
      const W = DOOR + .7, archR = DOOR - .05;
      const shape = new THREE.Shape();
      shape.moveTo(-W, 0); shape.lineTo(-archR, 0); shape.lineTo(-archR, 4.2); shape.absarc(0, 4.2, archR, Math.PI, 0, true); shape.lineTo(archR, 0); shape.lineTo(W, 0); shape.lineTo(W, ROTUNDA_TOP); shape.lineTo(-W, ROTUNDA_TOP); shape.closePath();
      const panel = new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false, curveSegments: 18 }); uvScale(panel, 1 / 4);
      const trims = [];
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2, sx = Math.sin(a), sz = Math.cos(a);
        const mesh = add(panel, m.wall); mesh.position.set(CENTRE.x + sx * (R - .02), 0, CENTRE.z + sz * (R - .02)); mesh.rotation.y = a;
        // the arch's moulding
        trims.push({ geo: new THREE.TorusGeometry(archR + .12, .22, 6, 24, Math.PI), m: M(CENTRE.x + sx * (R - .1), 4.2, CENTRE.z + sz * (R - .1), 0, a, 0), c: [.85, .8, .74] });
        for (const s of [-1, 1]) {
          const px = CENTRE.x + sx * (R - .3) + sz * s * (W - .2), pz = CENTRE.z + sz * (R - .3) - sx * s * (W - .2);
          trims.push({ geo: new THREE.BoxGeometry(1.1, ROTUNDA_TOP, 1.1), m: M(px, ROTUNDA_TOP / 2, pz, 0, a, 0), c: [.78, .72, .66] });
          sconces.push({ x: CENTRE.x + sx * (R - .35) + sz * s * (W + .9), y: 3.1, z: CENTRE.z + sz * (R - .35) - sx * s * (W + .9) });
        }
      }
      // A cornice round the top of the wall and a plinth round the foot.
      trims.push({ geo: new THREE.TorusGeometry(R - .25, .45, 5, 96), m: M(CENTRE.x, ROTUNDA_TOP - .2, CENTRE.z, Math.PI / 2), c: [.8, .74, .66] });
      trims.push({ geo: new THREE.TorusGeometry(R - .15, .3, 4, 96), m: M(CENTRE.x, .25, CENTRE.z, Math.PI / 2), c: [.55, .5, .46] });
      // The columns.
      for (const p of PILLARS) {
        const shaft = new THREE.CylinderGeometry(p.r * .82, p.r * .9, ROTUNDA_TOP - 1.6, 14); uvScale(shaft, 2, 3);
        add(shaft, m.wall).position.set(p.x, ROTUNDA_TOP / 2, p.z);
        trims.push({ geo: new THREE.BoxGeometry(p.r * 2.2, .8, p.r * 2.2), m: M(p.x, .4, p.z), c: [.7, .65, .6] });
        trims.push({ geo: new THREE.CylinderGeometry(p.r * 1.25, p.r * .85, 1, 14), m: M(p.x, ROTUNDA_TOP - .5, p.z), c: [.8, .74, .66] });
        const a = Math.atan2(CENTRE.x - p.x, CENTRE.z - p.z);
        sconces.push({ x: p.x + Math.sin(a) * (p.r + .25), y: 3.4, z: p.z + Math.cos(a) * (p.r + .25) });
      }
      // The dome, with ribs from the columns to a ring round the oculus.
      const dome = new THREE.SphereGeometry(R, 48, 18, 0, Math.PI * 2, 0, Math.PI / 2); uvScale(dome, 14, 5);
      const vaultIn = m.vault.clone(); vaultIn.side = THREE.BackSide;
      const dm = add(dome, vaultIn); dm.position.set(CENTRE.x, ROTUNDA_TOP, CENTRE.z); dm.scale.set(1, DOME / R, 1);
      for (let i = 0; i < 8; i++) {
        const a = (i + .5) / 8 * Math.PI * 2, pts = [];
        for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI / 2 * .93, r = (R - .5) * Math.cos(t); pts.push(new THREE.Vector3(CENTRE.x + Math.sin(a) * r, ROTUNDA_TOP + Math.sin(t) * (DOME - .4), CENTRE.z + Math.cos(a) * r)); }
        trims.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, .32, 5), m: new THREE.Matrix4(), c: [.7, .64, .58] });
      }
      trims.push({ geo: new THREE.TorusGeometry(3.4, .4, 6, 32), m: M(CENTRE.x, ROTUNDA_TOP + DOME * .985, CENTRE.z, Math.PI / 2), c: [.7, .64, .58] });
      add(merge(trims), m.trim);
      // The oculus: a red eye of light at the top of the dome.
      const eye = new THREE.Mesh(new THREE.CircleGeometry(3.1, 32).rotateX(Math.PI / 2), m.window); eye.position.set(CENTRE.x, ROTUNDA_TOP + DOME - .25, CENTRE.z); arch.add(eye); windows.push({ mesh: eye, tower: -1 });
      // ...and in it the same eclipse that hung over the town: a black moon with the red ring burning round it.
      const moon = new THREE.Mesh(new THREE.CircleGeometry(2.35, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x040102, fog: false }));
      moon.position.set(CENTRE.x + .25, ROTUNDA_TOP + DOME - .4, CENTRE.z - .15); arch.add(moon);
      const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: m.glow, color: 0xff2a10, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      corona.scale.setScalar(9); corona.position.set(CENTRE.x, ROTUNDA_TOP + DOME - .1, CENTRE.z); arch.add(corona);
      // Four tall lancet windows, one toward each tower, dark red until its bell rings.
      for (const t of TOWERS) {
        const dx = t.bell.x - CENTRE.x, dz = t.bell.z - CENTRE.z, a = Math.atan2(dx, dz);
        const s = new THREE.Shape(); s.moveTo(-.9, 0); s.lineTo(.9, 0); s.lineTo(.9, 3.4); s.quadraticCurveTo(.9, 4.9, 0, 5.8); s.quadraticCurveTo(-.9, 4.9, -.9, 3.4); s.closePath();
        const mat = m.window.clone(); mat.color.setHex(0x30090a);
        const w = new THREE.Mesh(new THREE.ShapeGeometry(s, 8), mat); w.position.set(CENTRE.x + Math.sin(a) * (R - .08), 7.4, CENTRE.z + Math.cos(a) * (R - .08)); w.rotation.y = a + Math.PI; arch.add(w);
        windows.push({ mesh: w, tower: t.id });
        // its tracery: a cross of stone over the glass
        const bar = new THREE.Mesh(merge([{ geo: new THREE.BoxGeometry(.14, 5.8, .14), m: M(0, 2.9, 0) }, { geo: new THREE.BoxGeometry(1.8, .14, .14), m: M(0, 3.4, 0) }]), m.iron);
        bar.position.copy(w.position); bar.rotation.y = w.rotation.y; bar.translateZ(.05); arch.add(bar);
      }
    }
    // The heart on its dais, and the four arteries that climb from it into the dome toward the towers.
    function heart(m, add) {
      const steps = [];
      for (let i = 0; i < 3; i++) steps.push({ geo: new THREE.CylinderGeometry(HEART_R - i * .7, HEART_R - i * .7 + .15, .45, 40), m: M(CENTRE.x, .225 + i * .45, CENTRE.z), c: [.62 - i * .05, .56 - i * .05, .5 - i * .05] });
      dais = add(merge(steps), m.trim);
      // Bones and wax heaped on the steps.
      const heap = [];
      for (let i = 0; i < 46; i++) { const a = rand(0, 6.3), r = rand(HEART_R - 1.6, HEART_R - .2), y = r > HEART_R - .7 ? .45 : r > HEART_R - 1.4 ? .9 : 1.35;
        heap.push(Math.random() < .5 ? { geo: new THREE.CylinderGeometry(.05, .06, rand(.2, .5), 5), m: M(CENTRE.x + Math.sin(a) * r, y + .05, CENTRE.z + Math.cos(a) * r, rand(0, 3), rand(0, 3), Math.PI / 2), c: [.9, .85, .72] }
          : { geo: new THREE.CylinderGeometry(.06, .07, rand(.1, .35), 6), m: M(CENTRE.x + Math.sin(a) * r, y + .1, CENTRE.z + Math.cos(a) * r), c: [.95, .9, .78] }); }
      add(merge(heap), m.trim);
      // The heart itself: a lumpy, lopsided mass, ridged with veins.
      const geo = new THREE.SphereGeometry(3.3, 64, 40), p = geo.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.set(p.getX(i), p.getY(i), p.getZ(i)); const n = v.clone().normalize();
        let k = 1 + .14 * noise3(n.x * 3, n.y * 3, n.z * 3) + .05 * noise3(n.x * 9, n.y * 7, n.z * 8);
        k *= 1 + .18 * Math.max(0, -n.y) - .08 * Math.max(0, n.y) + .12 * Math.max(0, n.x * .7 + n.z * .3);
        v.multiplyScalar(k); v.y *= 1.18; p.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals(); uvScale(geo, 3, 2);
      heartMesh = new THREE.Group(); heartMesh.position.set(CENTRE.x, 5.4, CENTRE.z); arch.add(heartMesh);
      heartInner = new THREE.Mesh(geo, m.flesh); heartInner.rotation.z = .25; heartInner.rotation.x = -.12; heartMesh.add(heartInner);
      // The great vessels on top: stubs that turn up into the arteries.
      const tops = [];
      for (let i = 0; i < 3; i++) tops.push({ geo: new THREE.CylinderGeometry(.55 - i * .08, .7, 2.4, 14), m: M(-1 + i * 1, 3.6, i - 1, rand(-.3, .3), 0, rand(-.3, .3)) });
      heartMesh.add(new THREE.Mesh(merge(tops), m.artery));
      // The arteries: from the heart's crown up the dome toward each tower's window, then into the wall.
      for (const t of TOWERS) {
        const dx = t.bell.x - CENTRE.x, dz = t.bell.z - CENTRE.z, a = Math.atan2(dx, dz), sx = Math.sin(a), sz = Math.cos(a);
        const pts = [new THREE.Vector3(CENTRE.x + sx * .8, 8.6, CENTRE.z + sz * .8), new THREE.Vector3(CENTRE.x + sx * 4, 13.5, CENTRE.z + sz * 4),
          new THREE.Vector3(CENTRE.x + sx * 10, ROTUNDA_TOP + DOME * .82, CENTRE.z + sz * 10), new THREE.Vector3(CENTRE.x + sx * 17, ROTUNDA_TOP + DOME * .5, CENTRE.z + sz * 17),
          new THREE.Vector3(CENTRE.x + sx * (R - .3), 13.2, CENTRE.z + sz * (R - .3))];
        const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .62, 10); uvScale(tube, 6, 1);
        const mat = m.artery.clone();
        const mesh = new THREE.Mesh(tube, mat); arch.add(mesh);
        // smaller vessels branching off it, hanging from the dome
        const sub = [];
        for (let i = 0; i < 4; i++) { const k = .3 + i * .17, c = new THREE.CatmullRomCurve3(pts).getPoint(k), off = new THREE.Vector3(rand(-3, 3), rand(-3.5, -1.5), rand(-3, 3));
          sub.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([c, c.clone().add(off.clone().multiplyScalar(.5)).add(new THREE.Vector3(0, 1, 0)), c.clone().add(off)]), 12, .16, 6), m: new THREE.Matrix4() }); }
        const twigs = new THREE.Mesh(merge(sub), mat); arch.add(twigs);
        arteries.push({ mesh, twigs, mat, tower: t.id, dead: 0 });
      }
    }
    // The four altars on the diagonals, each with a brazier, a ring that fills as it kindles and a rune circle.
    function altars(m, add) {
      for (const a of ALTARS) {
        const parts = [{ geo: new THREE.BoxGeometry(1.5, .9, 1.1), m: M(0, .45, 0), c: [.62, .56, .5] }, { geo: new THREE.BoxGeometry(1.7, .14, 1.3), m: M(0, .97, 0), c: [.72, .66, .6] },
          { geo: new THREE.CylinderGeometry(.45, .25, .32, 14, 1, true), m: M(0, 1.2, 0), c: [.3, .26, .22] }];
        for (const s of [-1, 1]) parts.push({ geo: new THREE.CylinderGeometry(.07, .08, 1.5, 8), m: M(s * .62, 1.7, -.42), c: [.9, .84, .7] });
        const gr = new THREE.Group(); gr.position.set(a.x, 0, a.z); gr.rotation.y = Math.atan2(CENTRE.x - a.x, CENTRE.z - a.z); arch.add(gr);
        gr.add(new THREE.Mesh(merge(parts), m.trim));
        for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .3, 8), m.wax); c.position.set(s * .62, 2.6, -.42); gr.add(c); }
        const fire = new THREE.Mesh(new THREE.ConeGeometry(.36, 1.1, 8, 1, true).translate(0, .55, 0), m.flame.clone()); fire.position.y = 1.25; fire.visible = false; gr.add(fire);
        const glow = new THREE.Sprite(m.sprite.clone()); glow.scale.setScalar(3); glow.position.y = 1.7; glow.visible = false; gr.add(glow);
        const runeMat = m.rune.clone();
        const circle = new THREE.Mesh(new THREE.RingGeometry(ALTAR_REACH - .25, ALTAR_REACH, 48).rotateX(-Math.PI / 2), runeMat); circle.position.set(a.x, .04, a.z); arch.add(circle);
        const ringMat = m.ring.clone();
        const progress = new THREE.Mesh(new THREE.RingGeometry(ALTAR_REACH + .05, ALTAR_REACH + .32, 48, 1, 0, Math.PI * 2).rotateX(-Math.PI / 2), ringMat); progress.position.set(a.x, .05, a.z); progress.visible = false; arch.add(progress);
        const fx = { fire, glow, circle, runeMat, progress, ringMat, lit: 0, kindle: 0 };
        altarFx.push(fx);
        emitters.push({ x: a.x, y: 2, z: a.z, color: 0xffa050, level: () => fx.lit > 0 ? 1.4 : 0 });
      }
    }
    // Cloisters, the narthex and the processional: vault ribs, columns and wall sconces.
    function cloisters(m, add) {
      const ribs = [];
      const rib = (x, z, span, along, h) => { const r = span / 2, spring = h - r; ribs.push({ geo: new THREE.TorusGeometry(r - .1, .16, 5, 18, Math.PI), m: M(x, spring, z, 0, along === 'x' ? 0 : Math.PI / 2, 0), c: [.75, .7, .62] });
        for (const s of [-1, 1]) ribs.push({ geo: new THREE.BoxGeometry(.5, spring, .5), m: along === 'x' ? M(x + s * (r - .25), spring / 2, z) : M(x, spring / 2, z + s * (r - .25)), c: [.7, .65, .58] }); };
      for (let cz = 9; cz <= 25; cz += 2) { rib(at(5), at(cz), 9, 'x', 9); rib(at(29), at(cz), 9, 'x', 9); }
      for (const cx of [13, 15, 19, 21]) rib(at(cx), at(29) + 1.5, 12, 'z', 11);   // none down the middle: the door and the stair up stay clear
      rib(at(17), at(26), 9, 'x', 9);
      for (const cx of [8, 26]) rib(at(cx), at(17), 9, 'z', 9);
      add(merge(ribs), m.trim);
      // Wall sconces along the cloisters and the narthex.
      for (let cz = 10; cz <= 24; cz += 3) { wallLight(4, cz, -1, 0); wallLight(6, cz + 1, 1, 0); wallLight(28, cz + 1, -1, 0); wallLight(30, cz, 1, 0); }
      for (const cx of [14, 20]) wallLight(cx, 28, 0, -1, 3.2);
      for (const cz of [12, 22]) { wallLight(1, cz, -1, 0, 2.8); wallLight(33, cz, 1, 0, 2.8); }
      // Pews in the side chapels, toppled; banners in the narthex.
      const wood = [];
      for (const [x0, z0] of [[1, 11], [1, 21], [31, 11], [31, 21]]) for (let i = 0; i < 3; i++) {
        const x = at(x0 + 1) + rand(-.4, .4), z = at(z0) + i * 2.6 + .3;
        wood.push({ geo: new THREE.BoxGeometry(5.4, .12, .6), m: M(x, .5 + (i === 1 ? -.2 : 0), z, i === 1 ? .9 : 0, rand(-.2, .2), i === 2 ? .2 : 0) }, { geo: new THREE.BoxGeometry(5.4, .7, .08), m: M(x, .85, z + .3, 0, 0, 0) });
      }
      add(merge(wood), m.wood);
      const cloth = [];
      for (const [i, x] of [40.5, 44.5, 60.5, 64.5].entries()) { const w = new THREE.PlaneGeometry(1.6, 5, 2, 8), p = w.attributes.position;
        for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, Math.sin(y * 1.3 + i) * .12); if (y < -1.6 && Math.abs(p.getX(k)) > .3) p.setY(k, y + rand(0, .9)); }
        w.computeVertexNormals(); cloth.push({ geo: w, m: M(x, 7.4, 28 * CELL + .15) }); }
      add(merge(cloth), m.cloth);
    }
    // A big bell in a timber frame, hung at height y over (x, z), with a rope down to whoever rings it.
    function bigBell(m, x, z, y, size, rope, frameW) {
      const gr = new THREE.Group(); gr.position.set(x, y, z); arch.add(gr);
      const swing = new THREE.Group(); gr.add(swing);
      const bellMesh = new THREE.Mesh(bellGeometry(size), m.bronze); bellMesh.position.y = -size * 1.15; bellMesh.castShadow = true; swing.add(bellMesh);
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(size * .12, 10, 8), m.iron); clapper.position.y = -size * 1.05; swing.add(clapper);
      if (frameW) {
        const beams = [{ geo: new THREE.BoxGeometry(frameW, .4, .4), m: M(0, .2, 0) }];
        for (const s of [-1, 1]) beams.push({ geo: new THREE.BoxGeometry(.4, y + .4, .4), m: M(s * frameW / 2, -y / 2 + .2, 0) }, { geo: new THREE.BoxGeometry(.3, 2.4, .3), m: M(s * (frameW / 2 - .9), -.8, 0, 0, 0, s * .7) });
        gr.add(new THREE.Mesh(merge(beams), m.wood));
      }
      let ropeMesh = null;
      if (rope) { ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, y - size * 1.2, 5).translate(0, -(y - size * 1.2) / 2 - size * 1.2, 0), m.wood); swing.add(ropeMesh); }
      const b = { gr, swing, bell: bellMesh, rope: ropeMesh, ring: 0, y };
      bells.push(b); return b;
    }
    // A column of gold light that stands in a tower once its bell has rung.
    function beacon(m, x, z, h, id) {
      const mat = m.beacon.clone(), mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, h, 20, 1, true).translate(0, h / 2, 0), mat);
      mesh.position.set(x, 0, z); arch.add(mesh);
      const b = { mesh, mat, k: 0, id, x, z };
      beacons.push(b);
      emitters.push({ x, y: 3, z, color: 0xffd08a, level: () => b.k * 1.6 });
      return b;
    }
    // The Belfry of Ash: soot-black walls, a floor of iron vents that breathe fire in a sweeping wave.
    function ash(m, add) {
      const grates = [], under = [];
      for (const v of VENTS) {
        grates.push({ geo: new THREE.BoxGeometry(2.5, .06, .12), m: M(v.x, .03, v.z - .9) }, { geo: new THREE.BoxGeometry(2.5, .06, .12), m: M(v.x, .03, v.z + .9) });
        for (let i = -2; i <= 2; i++) grates.push({ geo: new THREE.BoxGeometry(.1, .07, 1.9), m: M(v.x + i * .5, .035, v.z) });
        under.push({ geo: new THREE.PlaneGeometry(2.5, 2.0).rotateX(-Math.PI / 2), m: M(v.x, .02, v.z) });
      }
      add(merge(grates), m.iron);
      const pit = new THREE.Mesh(merge(under), m.grate); arch.add(pit);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
      const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 1.9).rotateX(-Math.PI / 2), glowMat, VENTS.length);
      const fire = new THREE.InstancedMesh(new THREE.ConeGeometry(1.05, 4.2, 9, 3, true).translate(0, 2.1, 0), m.flame, VENTS.length);
      glow.frustumCulled = fire.frustumCulled = false; arch.add(glow); arch.add(fire);
      ventFx.push({ glow, fire });
      // Soot streaks and charred bones about the floor.
      const bones = [];
      for (let i = 0; i < 26; i++) bones.push({ geo: new THREE.CylinderGeometry(.04, .05, rand(.25, .5), 5), m: M(rand(4, 26), .05, rand(3.5, 8.6), Math.PI / 2, rand(0, 6), 0), c: [.2, .18, .15] });
      add(merge(bones), m.trim);
      const t = TOWERS[0];
      bigBell(m, t.bell.x, t.bell.z - .4, 9.5, 1.55, true, 6);
      beacon(m, t.bell.x, t.bell.z - .4, 22, 0);
      wallLight(3, 7, 0, 1); wallLight(7, 7, 0, 1); wallLight(1, 2, -1, 0, 3.4); wallLight(8, 2, 1, 0, 3.4);
    }
    // The Belfry of Chains: the bell hangs high on three chains; a winch at the foot of each lowers it.
    function chains(m, add) {
      const t = TOWERS[1], parts = [];
      for (const w of WINCHES) {
        const face = w.x > at(30) ? -1 : 1;
        parts.push({ geo: new THREE.BoxGeometry(.3, 1.3, 1.5), m: M(w.x - face * .6, .65, w.z) }, { geo: new THREE.BoxGeometry(.3, 1.3, 1.5), m: M(w.x + face * .6, .65, w.z) });
        // the chain from the drum up to its pulley under the roof
        parts.push({ geo: new THREE.CylinderGeometry(.06, .06, 20, 5), m: M(w.x, 11.2, w.z) });
        parts.push({ geo: new THREE.TorusGeometry(.55, .12, 6, 14), m: M(w.x, 21.2, w.z, 0, Math.PI / 2, 0) });
        const drum = new THREE.Group(); drum.position.set(w.x, 1.05, w.z); arch.add(drum);
        const spin = new THREE.Group(); drum.add(spin);
        spin.add(new THREE.Mesh(merge([{ geo: new THREE.CylinderGeometry(.42, .42, 1.0, 14).rotateZ(Math.PI / 2), m: M() }, { geo: new THREE.TorusGeometry(.48, .07, 5, 14), m: M(.5, 0, 0, 0, Math.PI / 2, 0) }, { geo: new THREE.TorusGeometry(.48, .07, 5, 14), m: M(-.5, 0, 0, 0, Math.PI / 2, 0) }]), m.iron));
        for (let i = 0; i < 4; i++) { const spoke = new THREE.Mesh(new THREE.BoxGeometry(.08, 1.6, .08), m.wood); spoke.position.x = face * .75; spoke.rotation.x = i * Math.PI / 4; spin.add(spoke); }
        const lampMat = new THREE.MeshBasicMaterial({ color: 0x5a0a06 });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), lampMat); lamp.position.set(w.x - face * .6, 1.45, w.z); arch.add(lamp);
        winchFx.push({ spin, lampMat, turn: 0 });
      }
      add(merge(parts), m.iron);
      chainBell = bigBell(m, t.bell.x, t.bell.z, 17.5, 1.75, false, 0);
      // the three chains from the bell's crown to the pulleys (re-aimed every frame as it comes down)
      chainLinks = WINCHES.map(() => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 1, 5).translate(0, .5, 0), m.iron); arch.add(c); return c; });
      // broken links and a fallen bell-wheel on the floor
      const junk = [];
      for (let i = 0; i < 14; i++) junk.push({ geo: new THREE.TorusGeometry(.12, .035, 4, 8), m: M(rand(80, 100), .04, rand(4, 22), Math.PI / 2, 0, rand(0, 3)) });
      junk.push({ geo: new THREE.TorusGeometry(1.4, .12, 6, 20), m: M(84, .5, 18, 1.2, .4, 0) });
      add(merge(junk), m.iron);
      beacon(m, t.bell.x, t.bell.z, 22, 1);
      wallLight(27, 7, 0, 1); wallLight(31, 7, 0, 1); wallLight(33, 4, 1, 0); wallLight(26, 4, -1, 0);
    }
    // The Drowned Belfry: black water to the waist over a sunken floor, the bell lying under it; a sluice by the door.
    function drowned(m, add) {
      const x0 = WATER[0] * CELL, x1 = (WATER[2] + 1) * CELL, z0 = WATER[1] * CELL, z1 = (WATER[3] + 1) * CELL;
      const bed = new THREE.Mesh(uvScale(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), (x1 - x0) / 4, (z1 - z0) / 4), m.floor); bed.position.set((x0 + x1) / 2, -.02, (z0 + z1) / 2); arch.add(bed);
      const silt = [];
      for (let i = 0; i < 40; i++) silt.push({ geo: boulder(rand(.15, .5), i), m: M(rand(x0 + 1, x1 - 1), 0, rand(z0 + 1, z1 - 1)), c: [.4, .42, .36] });
      add(merge(silt), m.trim);
      const water = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 24, 20).rotateX(-Math.PI / 2);
      waterMesh = new THREE.Mesh(water, m.water); waterMesh.position.set((x0 + x1) / 2, 1.2, (z0 + z1) / 2); arch.add(waterMesh);
      // The bell lies on its side in the deepest corner, green with age.
      const t = TOWERS[2];
      const bronze = m.bronze.clone(); bronze.color.setHex(0x3f5a44); bronze.roughness = .7; bronze.metalness = .5;
      const sunk = new THREE.Mesh(bellGeometry(1.4), bronze); sunk.position.set(t.bell.x + .6, 1.1, t.bell.z + .3); sunk.rotation.set(0, .6, 1.25); arch.add(sunk);
      bells.push({ gr: sunk, swing: sunk, bell: sunk, ring: 0, y: 0, lying: true });
      // The sluice: an iron gate in the wall and its wheel.
      const s = SLUICE;
      add(merge([{ geo: new THREE.BoxGeometry(.3, 3.4, 3.2), m: M(78.2, 1.7, s.z) }, { geo: new THREE.BoxGeometry(.5, .4, 3.6), m: M(78.3, 3.4, s.z) }]), m.iron);
      sluiceWheel = new THREE.Group(); sluiceWheel.position.set(s.x - .7, 1.5, s.z - 1.9); arch.add(sluiceWheel);
      const wheel = [{ geo: new THREE.TorusGeometry(.6, .06, 6, 20), m: M() }];
      for (let i = 0; i < 3; i++) wheel.push({ geo: new THREE.BoxGeometry(1.2, .06, .06), m: M(0, 0, 0, 0, 0, i * Math.PI / 3) });
      sluiceWheel.add(new THREE.Mesh(merge(wheel), m.iron));
      add(new THREE.BoxGeometry(.2, 1.5, .2), m.iron).position.set(s.x - .7, .75, s.z - 1.9);
      beacon(m, t.bell.x, t.bell.z, 22, 2);
      wallLight(27, 27, 0, -1, 3.2); wallLight(32, 27, 0, -1, 3.2); wallLight(33, 31, 1, 0, 3.2); wallLight(26, 31, -1, 0, 3.2);
    }
    // The Belfry of Whispers: four small bells on stands, each with a sign; the order is painted on the far wall.
    function whispers(m, add) {
      const t = TOWERS[3], stands = [];
      CHIMES.forEach((c, i) => {
        stands.push({ geo: new THREE.CylinderGeometry(.35, .45, 1.0, 10), m: M(c.x, .5, c.z), c: [.6, .55, .5] });
        for (const s of [-1, 1]) stands.push({ geo: new THREE.BoxGeometry(.08, 1.3, .08), m: M(c.x + s * .4, 1.6, c.z), c: [.25, .22, .2] });
        stands.push({ geo: new THREE.BoxGeometry(.9, .08, .08), m: M(c.x, 2.25, c.z), c: [.25, .22, .2] });
        const gr = new THREE.Group(); gr.position.set(c.x, 2.2, c.z); arch.add(gr);
        const small = new THREE.Mesh(bellGeometry(.36), m.bronze); small.position.y = -.42; gr.add(small);
        const plateMat = new THREE.MeshBasicMaterial({ map: signTexture(SIGNS[i]) });
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(.6, .6), plateMat); plate.position.set(c.x, .62, c.z); arch.add(plate);
        plate.rotation.y = Math.atan2(at(4) + 1.5 - c.x, at(30) - c.z); plate.position.x += Math.sin(plate.rotation.y) * .46; plate.position.z += Math.cos(plate.rotation.y) * .46;
        chimeFx.push({ gr, glow: 0, plateMat });
      });
      add(merge(stands), m.trim);
      plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshBasicMaterial({ map: plaqueTexture([0, 1, 2, 3].map(i => i)) }));
      plaque.position.set(at(4) + 1.5, 2.6, 34 * CELL - .08); plaque.rotation.y = Math.PI; arch.add(plaque);
      // Hanging bodies of old bell-ringers, high up in the dark.
      const hung = [];
      for (let i = 0; i < 5; i++) { const x = rand(6, 24), z = rand(84, 100), y = rand(9, 14);
        hung.push({ geo: new THREE.CylinderGeometry(.02, .02, 22 - y, 4), m: M(x, y + (22 - y) / 2, z) }, { geo: new THREE.CapsuleGeometry(.2, 1.1, 4, 8), m: M(x, y - .7, z, .05, 0, .05) }); }
      add(merge(hung), m.cloth);
      bigBell(m, t.bell.x, t.bell.z, 8, 1.5, false, 6);
      beacon(m, t.bell.x, t.bell.z, 22, 3);
      wallLight(1, 30, -1, 0); wallLight(8, 30, 1, 0); wallLight(3, 33, 0, 1); wallLight(6, 33, 0, 1);
    }
    // The way out: slabs of a stair over the drop, cut into the rock of a great cavern, glowing red far below.
    const STAIR_SET = new Set(STAIR.map(([x, z]) => x + ',' + z));
    function stair(m, add) {
      const X0 = 9 * CELL, X1 = 26 * CELL, Z0 = 0, Z1 = 9 * CELL, TOP = 26, DEEP = -46;
      const face = (w, h, sw, sh, amp, pos, rot) => { const mesh = add(rockPlane(w, h, sw, sh, amp), m.rock); mesh.position.copy(pos); mesh.rotation.copy(rot); return mesh; };
      const E = THREE.Euler, V = THREE.Vector3;
      face(Z1 - Z0, TOP - DEEP, 12, 24, 1.4, new V(X0 + .7, (TOP + DEEP) / 2, (Z0 + Z1) / 2), new E(0, Math.PI / 2, 0));
      face(Z1 - Z0, TOP - DEEP, 12, 24, 1.4, new V(X1 - .7, (TOP + DEEP) / 2, (Z0 + Z1) / 2), new E(0, -Math.PI / 2, 0));
      face(X1 - X0, TOP - DEEP, 24, 24, 1.4, new V((X0 + X1) / 2, (TOP + DEEP) / 2, Z0 + .7), new E(0, 0, 0));
      // the south face, round the gate's passage
      const gx0 = 16 * CELL, gx1 = 19 * CELL;
      face(gx0 - X0, TOP - DEEP, 10, 24, 1.2, new V((X0 + gx0) / 2, (TOP + DEEP) / 2, Z1 - .5), new E(0, Math.PI, 0));
      face(X1 - gx1, TOP - DEEP, 10, 24, 1.2, new V((gx1 + X1) / 2, (TOP + DEEP) / 2, Z1 - .5), new E(0, Math.PI, 0));
      face(gx1 - gx0, TOP - 9, 4, 6, .6, new V((gx0 + gx1) / 2, (TOP + 9) / 2, Z1 - .5), new E(0, Math.PI, 0));
      face(gx1 - gx0, -1 - DEEP, 4, 10, .8, new V((gx0 + gx1) / 2, (DEEP - 1) / 2, Z1 - .5), new E(0, Math.PI, 0));
      face(X1 - X0, Z1 - Z0, 20, 10, 2.5, new V((X0 + X1) / 2, TOP, (Z0 + Z1) / 2), new E(Math.PI / 2, 0, 0));
      const abyss = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(-Math.PI / 2), m.abyss); abyss.position.set((X0 + X1) / 2, DEEP + 2, (Z0 + Z1) / 2); arch.add(abyss);
      // stalactites
      const spikes = [];
      for (let i = 0; i < 40; i++) spikes.push({ geo: new THREE.ConeGeometry(rand(.4, 1.3), rand(3, 9), 6), m: M(rand(X0 + 2, X1 - 2), TOP - 2, rand(Z0 + 2, Z1 - 2), Math.PI), c: [.7, .64, .58] });
      for (let i = 0; i < 18; i++) spikes.push({ geo: boulder(rand(1, 3), i + 7), m: M(rand(X0 + 3, X1 - 3), rand(-30, -10), rand(Z0 + 3, Z1 - 3)), c: [.55, .5, .46] });
      add(merge(spikes), m.rock);
      // The slabs, one to a cell, each on its own so it can fall.
      const ss = (x, z) => STAIR_SET.has(x + ',' + z) || GATE_CELLS.some(([a, b]) => a === x && b === z);
      STAIR.forEach(([cx, cz], i) => {
        const parts = [{ geo: new THREE.BoxGeometry(3.02, 1.1, 3.02), m: M(0, -.55, 0), c: [.8, .76, .7] }];
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (ss(cx + dx, cz + dz) || cz + dz < 1) continue;
          for (const [a, b] of [[-1.5, -.45], [.15, 1.5]]) {
            if (Math.random() < .25) continue;
            const len = b - a, mid = (a + b) / 2, h = rand(.35, .6);
            parts.push(dx ? { geo: new THREE.BoxGeometry(.28, h, len), m: M(dx * 1.36, h / 2, mid), c: [.72, .68, .62] } : { geo: new THREE.BoxGeometry(len, h, .28), m: M(mid, h / 2, dz * 1.36), c: [.72, .68, .62] });
          }
        }
        if (i % 3 === 1) parts.push({ geo: new THREE.CylinderGeometry(.9, 1.6, 40, 8), m: M(0, -21, 0), c: [.6, .55, .5] });
        if (i % 4 === 2) { parts.push({ geo: new THREE.CylinderGeometry(.05, .07, .9, 5), m: M(1.15, .45, 1.15), c: [.2, .18, .16] }, { geo: new THREE.CylinderGeometry(.22, .1, .2, 8), m: M(1.15, .95, 1.15), c: [.2, .18, .16] });
          sconces.push({ x: at(cx) + 1.15, y: 1.05, z: at(cz) + 1.15, slab: i }); }
        const mesh = new THREE.Mesh(merge(parts), m.rock); mesh.receiveShadow = true;
        mesh.position.set(at(cx), 0, at(cz)); arch.add(mesh);
        slabs.push({ mesh, i, fall: 0, vy: 0, spin: new THREE.Vector3(rand(-1, 1), rand(-.4, .4), rand(-1, 1)), gone: false });
      });
      // The gate: a wall of grown flesh across the north door, until the heart is dead.
      const g0 = new THREE.PlaneGeometry(9.2, 9.2, 16, 16), p = g0.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), edge = Math.min(4.6 - Math.abs(x), 4.6 - Math.abs(y)) / 4.6; p.setZ(i, edge * (1.1 + noise3(x * .7, y * .7, 1) * .5)); }
      g0.computeVertexNormals(); uvScale(g0, 2, 2);
      const gm = m.flesh.clone(); gm.side = THREE.DoubleSide;
      gateMesh = new THREE.Mesh(g0, gm); gateMesh.position.set(at(17), 4.6, 9 * CELL + 1.6); arch.add(gateMesh);
      // The flight up out of it, north, to the cold air.
      const flight = [];
      for (let i = 0; i < 12; i++) flight.push({ geo: new THREE.BoxGeometry(3, .3, .6), m: M(at(17), .15 + i * .3, 3 - i * .55), c: [.75, .72, .68] });
      flight.push({ geo: new THREE.BoxGeometry(.6, 9, 8), m: M(at(17) - 1.8, 4, -1), c: [.6, .56, .52] }, { geo: new THREE.BoxGeometry(.6, 9, 8), m: M(at(17) + 1.8, 4, -1), c: [.6, .56, .52] }, { geo: new THREE.BoxGeometry(4.2, .6, 8), m: M(at(17), 7, -1.5), c: [.6, .56, .52] });
      add(merge(flight), m.rock);
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(3, 6), new THREE.MeshBasicMaterial({ color: 0x9ab4d0, fog: false })); sky.position.set(at(17), 5, -4.6); arch.add(sky);
      emitters.push({ x: at(17), y: 4, z: 1, color: 0xa8c4ff, level: () => 1.2 });
    }
    // The stair back up to the level before: steps into the dark.
    function backStair(m, add) {
      const steps = [];
      for (let i = 0; i < 14; i++) steps.push({ geo: new THREE.BoxGeometry(3, .25, .55), m: M(at(17), .12 + i * .25, 100.6 + i * .5), c: [.7, .66, .6] });
      steps.push({ geo: new THREE.BoxGeometry(.5, 8, 8), m: M(at(17) - 1.75, 4, 104), c: [.6, .56, .52] }, { geo: new THREE.BoxGeometry(.5, 8, 8), m: M(at(17) + 1.75, 4, 104), c: [.6, .56, .52] }, { geo: new THREE.BoxGeometry(4, .5, 8), m: M(at(17), 6.2, 104), c: [.6, .56, .52] });
      add(merge(steps), m.wall);
    }

    // The last stop: the platform at the top of the south stair, where the train stands with its doors open.
    function station(m, add) {
      const x = at(17), y = 3.6, stone = [], car = [], glass = [];
      stone.push({ geo: new THREE.BoxGeometry(6, .6, 20), m: M(x - .6, y - .3, 117), c: [.62, .6, .58] });                 // the platform
      stone.push({ geo: new THREE.BoxGeometry(.35, .12, 20), m: M(x + 2.25, y + .02, 117), c: [.9, .82, .3] });             // its yellow edge
      stone.push({ geo: new THREE.BoxGeometry(.5, 10, 22), m: M(x - 3.9, 5, 117), c: [.5, .48, .46] });                      // back wall
      stone.push({ geo: new THREE.BoxGeometry(14, .5, 22), m: M(x + 2, 10, 117), c: [.45, .43, .42] });                     // roof
      stone.push({ geo: new THREE.BoxGeometry(14, 10, .5), m: M(x + 2, 5, 128), c: [.45, .43, .42] });                       // the far end
      for (const z of [110, 116, 122]) stone.push({ geo: new THREE.BoxGeometry(.5, 6.4, .5), m: M(x - 1.8, y + 3.2, z), c: [.4, .38, .36] });
      add(merge(stone), m.rock);
      // The rails, and the carriage on them: long, dark, every window lit.
      const rails = [];
      for (const o of [3.4, 5.0]) rails.push({ geo: new THREE.BoxGeometry(.12, .16, 22), m: M(x + o, .9, 117) });
      for (let z = 107; z < 128; z += 1.2) rails.push({ geo: new THREE.BoxGeometry(2.6, .14, .3), m: M(x + 4.2, .78, z) });
      add(merge(rails), m.iron);
      car.push({ geo: new THREE.BoxGeometry(3.1, 3.4, 15), m: M(x + 4.2, 3.2, 117.5), c: [.16, .22, .2] });
      car.push({ geo: new THREE.CylinderGeometry(1.7, 1.7, 15, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), m: M(x + 4.2, 4.9, 117.5), c: [.13, .17, .16] });
      for (const z of [111.5, 123.5]) car.push({ geo: new THREE.CylinderGeometry(.5, .5, .4, 10).rotateZ(Math.PI / 2), m: M(x + 2.75, 1.2, z), c: [.1, .1, .1] });
      add(merge(car), m.trim);
      const lit = new THREE.MeshBasicMaterial({ color: 0xffd890, fog: false });
      for (let i = 0; i < 6; i++) glass.push({ geo: new THREE.PlaneGeometry(1.4, 1.1), m: M(x + 2.63, 3.9, 111.5 + i * 2.3, 0, -Math.PI / 2, 0) });
      glass.push({ geo: new THREE.PlaneGeometry(1.2, 2.4), m: M(x + 2.63, 3.2, 118.3 + .6, 0, -Math.PI / 2, 0) });         // the open door
      const win = new THREE.Mesh(merge(glass), lit); arch.add(win);
      // The sign: the name of the stop nobody gets off at.
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: boardTexture(['HOLLOW HEART', 'LAST STOP · ALL CHANGE'], '#14261e', '#e8dcb8'), fog: false }));
      sign.position.set(x - 3.6, 7.2, 113); sign.rotation.y = Math.PI / 2; arch.add(sign);
      emitters.push({ x: x + 1, y: 7, z: 112, color: 0xffd890, level: () => .9 });
    }
    // The cathedral door: two iron-bound leaves across the processional, a lock that wants the conductor's key, and
    // the conductor himself, fallen against the narthex wall with his lamp still burning.
    function cathedralDoor(m, add) {
      const z = 28 * CELL - .2, h = 8.4, w = 4.5;
      doorLeaves = [];
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group(); pivot.position.set(side < 0 ? 16 * CELL : 19 * CELL, 0, z); arch.add(pivot);
        const parts = [{ geo: new THREE.BoxGeometry(w - .05, h, .28), m: M(-side * w / 2, h / 2, 0), c: [.55, .4, .3] }];
        for (const y of [1.2, 4.2, 7.2]) parts.push({ geo: new THREE.BoxGeometry(w - .1, .22, .36), m: M(-side * w / 2, y, 0), c: [.25, .23, .22] });
        for (let i = 0; i < 6; i++) parts.push({ geo: new THREE.SphereGeometry(.07, 5, 4), m: M(-side * (i % 3 + 1) * w / 4, i < 3 ? 1.2 : 7.2, .2), c: [.3, .28, .26] });
        pivot.add(new THREE.Mesh(merge(parts), m.trim));
        doorLeaves.push({ pivot, side });
      }
      // The lock, glowing once someone holds its key.
      lockGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: m.glow, color: 0xffc860, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      lockGlow.scale.setScalar(.9); lockGlow.position.set(at(17), 1.4, z + .25); arch.add(lockGlow);
      // A notice nailed to the right-hand leaf, so it swings away with it.
      const note = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .8), new THREE.MeshBasicMaterial({ map: boardTexture(['LOCKED', 'by order of the line'], '#d8cbb0', '#2a1a10', 256, 128) }));
      const right = doorLeaves[1].pivot; note.position.set(at(17) + 1.1 - right.position.x, 2.6, .2); right.add(note);
      // The conductor: coat, cap, lamp; his key on the flags beside his hand.
      const k = KEY_SPOT, body = [];
      body.push({ geo: new THREE.CapsuleGeometry(.24, 1.2, 4, 8), m: M(k.x + .55, .55, k.z + .5, 0, 0, Math.PI / 2 - .5), c: [.1, .13, .2] });
      body.push({ geo: new THREE.SphereGeometry(.17, 10, 8), m: M(k.x + 1.25, 1.05, k.z + .55), c: [.7, .6, .55] });
      body.push({ geo: new THREE.CylinderGeometry(.2, .2, .14, 10), m: M(k.x + 1.32, 1.2, k.z + .55, 0, 0, -.4), c: [.08, .1, .16] });
      body.push({ geo: new THREE.CapsuleGeometry(.12, .8, 3, 6), m: M(k.x - .1, .15, k.z + .4, Math.PI / 2, 0, .3), c: [.1, .13, .2] });
      body.push({ geo: new THREE.CylinderGeometry(.12, .16, .36, 8), m: M(k.x + .1, .18, k.z + 1.1), c: [.3, .26, .2] });
      add(merge(body), m.trim);
      sconces.push({ x: k.x + .1, y: .42, z: k.z + 1.1 });
      keyMesh = new THREE.Group(); keyMesh.position.set(k.x, .06, k.z);
      keyMesh.add(new THREE.Mesh(new THREE.TorusGeometry(.09, .025, 5, 12).rotateX(Math.PI / 2), m.bronze));
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(.05, .03, .3), m.bronze); shaft.position.z = .2; keyMesh.add(shaft);
      const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: m.glow, color: 0xffd070, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }));
      glint.scale.setScalar(.6); glint.position.y = .12; keyMesh.add(glint); arch.add(keyMesh);
      emitters.push({ x: k.x + .1, y: 1, z: k.z + 1.1, color: 0xffb060, level: () => .8 });
    }
    // Bones carried down from the ossuary: stacked in the narthex niches and along the cloisters.
    function bones(m, add) {
      const heap = [], spots = [[at(13) + .3, at(29)], [at(13) + .3, at(31) - .5], [at(21) - .3, at(29)], [at(3) + .3, at(9) + .5], [at(31) - .3, at(9) + .5], [at(3) + .3, at(25)], [at(31) - .3, at(25)]];
      for (const [x, z] of spots) {
        for (let i = 0; i < 14; i++) heap.push({ geo: new THREE.CylinderGeometry(.04, .05, rand(.35, .6), 5), m: M(x + rand(-.5, .5), rand(.05, .45), z + rand(-.7, .7), rand(-.3, .3), rand(0, 3), Math.PI / 2), c: [.86, .8, .66] });
        for (let i = 0; i < 6; i++) { const sk = new THREE.SphereGeometry(.13, 8, 6); sk.scale(1, .9, 1.15); heap.push({ geo: sk, m: M(x + rand(-.45, .45), .14 + (i > 3 ? .26 : 0), z + rand(-.6, .6), 0, rand(0, 6), 0), c: [.92, .86, .72] }); }
      }
      add(merge(heap), m.trim);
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
    const rigs = new Map(); let loading = null, cloneSkinned = null;
    const LOOK = { ringer: [0x8a8078, .62, 0], drowned: [0x7d8f86, .22, 0], ashen: [0x6a584c, .8, 0x2a0a02], mother: [0x6a2a24, .32, 0x1c0302] };
    const skins = new Map();
    function skinFor(src, type) {
      const key = src.uuid + type; let mat = skins.get(key); if (mat) return mat;
      const [color, rough, emissive] = LOOK[type];
      mat = new THREE.MeshStandardMaterial({ map: src.map || null, normalMap: src.normalMap || null, color, roughness: rough, metalness: 0, emissive, emissiveMap: emissive ? src.map || null : null, emissiveIntensity: emissive ? 1.4 : 0 });
      skins.set(key, mat); return mat;
    }
    function cut(rig, clip, name, from, to, travel) {
      const tracks = [], up = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3(), base = new THREE.Vector3();
      for (const track of clip.tracks) {
        const size = track.getValueSize(), interpolant = track.createInterpolant();
        const count = Math.max(2, Math.round((to - from) * 30) + 1), times = new Float32Array(count), values = new Float32Array(count * size);
        for (let i = 0; i < count; i++) { times[i] = (to - from) * i / (count - 1); const s = interpolant.evaluate(from + times[i]); for (let k = 0; k < size; k++) values[i * size + k] = s[k]; }
        const parsed = THREE.PropertyBinding.parseTrackName(track.name);
        if (!travel && parsed.propertyName === 'position' && /hips|pelvis|root/i.test(parsed.nodeName)) {
          const node = rig.getObjectByName(parsed.nodeName);
          if (node && node.parent) {
            node.parent.getWorldQuaternion(q); up.set(0, 1, 0).applyQuaternion(q.invert()).normalize(); base.copy(node.position);
            for (let i = 0; i < count; i++) { v.fromArray(values, i * 3).sub(base); const lift = v.dot(up); v.copy(up).multiplyScalar(lift).add(base).toArray(values, i * 3); }
          }
        }
        tracks.push(new track.constructor(track.name, times, values));
      }
      return new THREE.AnimationClip(name, to - from, tracks);
    }
    function load() {
      if (loading) return loading;
      if (typeof window === 'undefined') { loading = Promise.resolve(); return loading; }
      loading = (async () => {
        const [{ GLTFLoader }, skeleton] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
        let decoder = null; try { decoder = (await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder; } catch (e) { decoder = null; }
        cloneSkinned = skeleton.clone;
        const loader = new GLTFLoader(); if (decoder) loader.setMeshoptDecoder(decoder);
        const base = new URL('models/eclipse/', SCRIPT || location.href);
        await Promise.all(Object.keys(CLIPS).map(async name => {
          try {
            const gltf = await loader.loadAsync(stamped(new URL(name + '.glb', base).href));
            gltf.scene.updateMatrixWorld(true);
            const clips = {};
            for (const [clip, [a, b]] of Object.entries(CLIPS[name])) clips[clip] = cut(gltf.scene, gltf.animations[0], clip, a, b, clip === 'death');
            gltf.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
            rigs.set(name, { scene: gltf.scene, clips });
          } catch (error) { console.warn('[The Hollow] heart: model skipped, using a stand-in:', name, error); }
        }));
        for (const e of bodies) dress(e);
      })().catch(error => { console.warn('[The Hollow] heart: models unavailable:', error); });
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
      const K = KINDS[e.type], rig = rigs.get(K.model);
      e.inner.clear(); e.mixer = null; e.actions = {}; e.headBone = null; e.current = null;
      if (rig && cloneSkinned) {
        const model = cloneSkinned(rig.scene); e.inner.add(model); e.inner.scale.setScalar(K.size / K.src);
        model.traverse(o => { if (o.isMesh) o.material = skinFor(o.material, e.type); if (!e.headBone && o.isBone && /head/i.test(o.name)) e.headBone = o; });
        e.mixer = new THREE.AnimationMixer(model);
        for (const [name, clip] of Object.entries(rig.clips)) e.actions[name] = e.mixer.clipAction(clip);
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
        attackN: 0, seenAttack: 0, cool: 1, voiceT: rand(2, 6), tx: x, tz: z, tyaw: 0, hitAt: -9, dead: false, deadT: 0, mixer: null, actions: {}, current: null, stuck: 0 };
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
      if (e.state === 'attack' && e.t > .7) { e.state = best ? 'hunt' : 'roam'; e.t = 0; }
      if (best && bd < K.reach) {
        e.yaw = angle(e.yaw, Math.atan2(best.x - e.pos.x, best.z - e.pos.z), Math.min(1, dt * 10));
        if (e.cool <= 0) { e.cool = K.cooldown; e.attackN++; e.state = 'attack'; e.t = 0; if (env.voice) env.voice(K.kind, 'attack', e.pos.x, K.head, e.pos.z, .9); }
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
        say(ev.carried ? 'You still have the conductor\'s key. It fits the cathedral door.' : 'The conductor\'s key. It fits the cathedral door.');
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
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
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
      if (heartLight) light(heartLight, burstShown ? 1.2 + Math.sin(vis * 3) * .3 : (2 + beat * 5) * (st.stage === 'rupture' ? 1.6 : 1));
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
      // Torch flames flicker; those on fallen stone go out.
      if (flames && frameN % 2 === 0) {
        sconces.forEach((s, i) => {
          if (s.flicker === undefined) s.flicker = rand(0, 10);
          s.flicker += dt * 2 * rand(6, 11);
          const sl = s.slab !== undefined ? slabs[s.slab] : null, y = sl ? sl.mesh.position.y : 0;
          const k = s.out && (!sl || sl.mesh.position.y < -3) ? 0 : .85 + .15 * Math.sin(s.flicker);
          _m.compose(_v.set(s.x, s.y + y, s.z), _q.identity(), _s.set(k, k * (1 + .15 * Math.sin(s.flicker * 1.7)), k)); flames.setMatrixAt(i, _m);
        });
        flames.instanceMatrix.needsUpdate = true;
      }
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
        const pick = emitters.map(e => [e, e.level(), Math.hypot(e.x - vx, e.z - vz)]).filter(e => e[1] > 0 && e[2] < 40).sort((a, b) => a[2] - b[2]);
        lights.forEach((l, i) => { const p = pick[i]; l.userData.e = p ? p[0] : null; if (p) { l.position.set(p[0].x, p[0].y, p[0].z); l.color.setHex(p[0].color, THREE.LinearSRGBColorSpace); } });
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
        if (dread) dread.shine(e, eye, EYES[e.type], s === 'hunt' || s === 'attack' || e.lurkT > 0 ? 1 : s === 'roam' ? .6 : 0, sees);
        if (e.mixer) {
          const has = n => !!e.actions[n];
          if (s === 'dead' || s === 'down') play(e, has('death') ? 'death' : 'walk', has('death'));
          else if (s === 'attack') play(e, has('attack') ? 'attack' : 'walk', has('attack'));
          else if (s === 'rise') play(e, has('idle') ? 'idle' : 'walk');
          else play(e, 'walk');
          const walk = e.actions.walk; if (walk) walk.timeScale = e.still ? 0 : s === 'hunt' ? (e.type === 'mother' ? 1.5 : 1.9) : s === 'attack' && !has('attack') ? 2.4 : s === 'rise' ? .3 : .8;
          e.mixer.update(mdt * (s === 'dead' && !has('death') ? 0 : 1));
        } else {
          e.inner.position.y = s === 'attack' ? .15 : Math.abs(Math.sin(vis * 6 + e.id)) * (s === 'hunt' ? .08 : .03);
          e.inner.rotation.x = s === 'attack' ? .5 : 0;
        }
        // Those without a death of their own sink and fall over; the newly risen climb out of the floor.
        const lay = (s === 'dead' || s === 'down') && !(e.actions && e.actions.death) ? Math.min(1, e.t * 2 + (e.deadT || 0)) : 0;
        e.inner.rotation.z = lay * 1.45; e.inner.position.x = lay * K.size * .25;
        const sink = s === 'dead' ? Math.max(0, (e.deadT - 4) * .4) : s === 'rise' && e.type !== 'mother' ? Math.max(0, 1 - e.t / 1.2) * K.size : 0;
        f.position.y = -sink;
        if (e.type === 'mother' && s === 'rise') f.position.y = -Math.max(0, 1 - e.t / 2.4) * 3;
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
      e.g.updateMatrixWorld(true); const head = e.g.userData.head;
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
      let done = applied.get(peer); if (!done) applied.set(peer, done = new Map());
      for (const v of list.slice(0, 8)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue;
        const total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue;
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

    /* ---------- on and off ---------- */
    function clearEnemies() { for (const e of bodies) live.remove(e.g); bodies.length = 0; mother = null; queue.length = 0; }
    // from: 'start' (down the stair from the level before) or 'back' (should anyone come down again: as fresh).
    function build(worldSeed, from = 'start') {
      clearEnemies(); stopSound();
      entered = from; g = grid(); st = initialState(worldSeed | 0 || 1); nextId = 1; vis = 0; wrongN = 0; behindT = rand(40, 70); behindN = 0;
      dealt.clear(); applied.clear(); shotSeen.clear(); heard.length = 0; fields.clear();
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
    const status = () => ({ stage: st.stage, towers: st.towers.filter(Boolean).length, rung: st.towers.slice(), winches: st.winches.slice(), lowered: st.lowered, water: st.water,
      chimes: st.chimes.length, order: st.order.slice(), altars: st.altars.filter(v => v > 0).length, burning: st.altars.slice(), kindle: st.kindle.slice(), since: st.since,
      escapeLeft: Math.ceil(st.escapeLeft), front: st.front, key: st.key, door: st.door, mother: mother ? mother.state : 'none', motherHp: mother ? mother.hp / mother.max : 0, enemies: alive().length, entered });

    return {
      load, build, update, trace, hit, laser, bodyBlocks, frameHead, frame, apply, report, applyHits, clearEnemies, stopSound,
      show: () => setShown(true), hide: () => setShown(false),
      guest(on) { guestBuild = !!on; },
      // QA and screenshots: stand a Bellringer behind the survivors now (host or solo).
      creep: () => authoritative ? behindYou(0, lastTargets, true) : false,
      grid: () => g,
      resolve: (p, r) => resolve(g, p, r),
      blocks: (x, y, z) => blocks(g, x, y, z),
      wade: p => inWater(p.x, p.z, st.water) ? .72 : 1,
      noise,
      // What a survivor at p could use now ('bell:0', 'winch:1', 'sluice', 'chime:2'), or null.
      usable: (p, slack = 0) => usable(st, p, slack),
      use: id => useNow(id),
      // A survivor came down from the train already holding the conductor's key.
      giveKey() { if (!authoritative || st.key) return false; st.key = true; present({ type: 'key', carried: true }, true); return true; },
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
