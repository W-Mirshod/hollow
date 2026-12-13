// The Hollow: level 3, L3 · Blood Eclipse. Down the pilgrims' stair beyond The Eclipse lies the hill-sanctum of Saint
// Helion, built to worship the sun, and over it a second eclipse that is still going on: a black sun in a red sky, the
// moon sliding over it a little more every second. Three sun mirrors (heliostats) once threw its light onto the lens
// above the Sun Altar. Turn all three, then burn the moon off the sun at the altar before totality, and the Sun Gate
// north opens. As the eclipse deepens the sanctum changes: carved walls rise and sink and the ways through rearrange,
// the lanterns die, the shadows stand up, the mourning statues on the avenue walk whenever no one is looking, and near
// totality time and gravity hiccup. At totality the Eclipsed itself comes down to hunt.
//
// Zones: the Pilgrims' Stair (south, arrival), the Shadow Market and its Bell Square (west, mirror I), the Ash Orchard
// with its blood pool and chapel (east, mirror II), the Weeping Avenue of statues (centre), the Observatory ruin
// (north-west, mirror III), the Hall of Hours (north-east) and the Sun Altar plaza with the Sun Gate (north).
//
// The top half is pure rules (map, the shifting walls, collision, sight, the eclipse clock) and runs in node for
// tests/bloodeclipse.test.js; create() builds the world, the creatures and the sound on the game's own scene. The game
// plays it in the level-3 slot through the same hooks The Ossuary used (game.js: ossuaryLevel and friends).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowBloodEclipse = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================ rules */
  const N = 35, CELL = 3, SKY = 40;
  const at = c => c * CELL + CELL / 2;
  const cellOf = v => Math.floor(v / CELL);

  // Co-op guests: dead reckoning between the host's frames (as in ossuary.js).
  function lead(age) { return age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25)); }
  function reckonFrame(e, x, z, ts) {
    if (!Number.isFinite(ts)) { e.vx = e.vz = 0; e.age = 0; return; }
    if (Number.isFinite(e.hostTs) && ts > e.hostTs) {
      const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && Math.hypot(vx, vz) < 12;
      e.vx = ok ? vx : 0; e.vz = ok ? vz : 0;
    } else if (!Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
    e.hostTs = ts; e.age = 0;
  }

  // The stages of the eclipse. The walls marked with a letter in SHIFTS are solid in the stages listed for it.
  // 0 partial, 1 deep (the shadows lengthen), 2 near totality (the world turns), 3 totality, 4 dawn (the sun broke free:
  // every carved wall is down).
  const STAGES = Object.freeze(['partial', 'deep', 'turning', 'totality', 'dawn']);
  const STAGE_AT = Object.freeze([.34, .67, 1]);
  const SHIFT_STAGES = Object.freeze({
    A: Object.freeze([0]),            // the fallen colonnade across the avenue: down once the shadows lengthen
    B: Object.freeze([1]),            // the orchard's north arch: shut while the shadows lengthen
    C: Object.freeze([2, 3]),         // the avenue's north end: closes as the world turns
    E: Object.freeze([1, 2, 3])       // the market's north lane to the observatory: shut from the deep eclipse on
  });

  // The sanctum, cell by cell. '#': rock, wall or ruin; '.': open; 'g': the Sun Gate (opens at dawn); a letter in
  // SHIFT_STAGES: a carved wall that rises and sinks with the eclipse. Rows run north (z 0) to south. Columns 0 and 34
  // stay solid, so the game's lobby door and east exit (which live on those edges) never touch this floor.
  const PLAN = Object.freeze([
    '###################################', // 0
    '#################.#################', // 1  the way out, north
    '##........#######g######.........##', // 2  the Sun Gate
    '##..#...#..##.........##..#..#..###', // 3
    '##.........#...........#.........##', // 4
    '##.........#...........#.........##', // 5
    '###..............#...........#...##', // 6  the altar (17, 6) and the doors west and east into the plaza
    '##.........#...........#.........##', // 7
    '##.........#...........#.........##', // 8
    '##..#...#..#...........#..#..#..###', // 9
    '##.........###.......###.........##', // 10
    '######E########CCCCC########B######', // 11  the market lane north / the avenue's north end / the orchard arch
    '#.................................#', // 12
    '#........##...#.....#..........##.#', // 13
    '#.......................##........#', // 14
    '#.............#.....#.............#', // 15
    '#...........#.#.....#.............#', // 16
    '#.............#.....#........####.#', // 17
    '#.##.##.##....#AAAAA#.......#.....#', // 18  the fallen colonnade
    '#.............#.....#.............#', // 19
    '#.##.##.##..................#.....#', // 20
    '#.............#.....#........#.##.#', // 21
    '#.##.##.##..#.#.....#.............#', // 22
    '#.............#.....#.............#', // 23
    '#.##.##.##....#.....#..#..........#', // 24
    '#..........#..#.....#............##', // 25
    '#.##.##.##....#.....#.............#', // 26
    '#.........................#.......#', // 27
    '#######.....................#######', // 28
    '#############.........#############', // 29
    '#############.........#############', // 30
    '#############.........#############', // 31
    '#################.#################', // 32  the stair back up to The Eclipse
    '#################.#################', // 33
    '###################################' // 34
  ]);

  // The stage-0 grid (1 solid, 0 open) and the carved walls: {cx, cz, mark}.
  const SHIFTS = Object.freeze((() => {
    const out = [];
    PLAN.forEach((row, cz) => { for (let cx = 0; cx < N; cx++) if (SHIFT_STAGES[row[cx]]) out.push(Object.freeze({ cx, cz, mark: row[cx] })); });
    return out;
  })());
  const GATE = Object.freeze({ cx: 17, cz: 2, x: at(17), z: at(2) });
  const ALTAR = Object.freeze({ cx: 17, cz: 6, x: at(17), z: at(6), r: 6.6 });
  function shiftSolid(mark, stage) { const s = SHIFT_STAGES[mark]; return !!s && stage < 4 && s.includes(stage); }
  // The grid for a stage, the gate shut or open.
  function gridFor(stage = 0, gateOpen = false) {
    return PLAN.map((row, cz) => Array.from(row, (ch, cx) => {
      if (ch === '.') return 0;
      if (ch === 'g') return gateOpen ? 0 : 1;
      if (SHIFT_STAGES[ch]) return shiftSolid(ch, stage) ? 1 : 0;
      return 1;
    }));
  }
  const MAP = gridFor(0);
  const grid = () => gridFor(0);
  // The stage at eclipse fraction k (0 bright, 1 totality). dawn: the sun was freed.
  function stageOf(k, dawn) {
    if (dawn) return 4;
    if (!(k >= STAGE_AT[0])) return 0;
    if (k < STAGE_AT[1]) return 1;
    if (k < STAGE_AT[2]) return 2;
    return 3;
  }

  const START = Object.freeze({ x: at(17), z: 91, yaw: 0 });                // down the pilgrims' stair from The Eclipse
  const BACK_ENTRY = Object.freeze({ x: at(17), z: 10.4, yaw: Math.PI });   // back down from the level after: inside the gate
  // The blood pool in the orchard: wading is slow and loud.
  const WATER = Object.freeze({ x0: 24, z0: 21, x1: 28, z1: 25 });
  const MIRRORS = Object.freeze([
    Object.freeze({ id: 0, name: 'the Bell Square mirror', where: 'SHADOW MARKET · BELL SQUARE', x: at(5), z: at(15) }),
    Object.freeze({ id: 1, name: 'the chapel mirror', where: 'ASH ORCHARD · CHAPEL', x: at(30), z: at(19) }),
    Object.freeze({ id: 2, name: 'the observatory mirror', where: 'THE OBSERVATORY', x: at(6), z: at(4) + .4 })
  ]);
  const TURN = 9;          // seconds to turn a mirror with one survivor beside it (two: TURN / 1.7)
  const TURN_REACH = 6;    // how near a survivor must stay for it to keep turning
  const BURN = 50;         // seconds of focused sunlight it takes to burn the moon off the sun
  const RELEASE = BURN;
  // The eclipse clock: seconds from first contact to totality, each turned mirror holds the moon back a little, and
  // while the lens burns it barely moves.
  const ECLIPSE = Object.freeze({ time: 540, mirror: .22, burning: .35, dawn: 1 / 6 });
  const NOISE = Object.freeze({ shot: 40, run: 12, walk: 5, crouch: 1.4, water: 2, mirror: 34, gate: 200, laser: 30 });
  const SIGHT = Object.freeze({ cone: .95, torch: 22, lantern: 18, dark: 6, touch: 2.2, lanternReach: 5, beam: 6 });
  const MOURNER = Object.freeze({ name: 'The Mourner', speed: 3.9, fast: 5.2, reach: 1.3, damage: 34, cooldown: 1.4, radius: .4, height: 2.2, head: 1.95, reform: 24, skip: 2.6 });
  const SHADE = Object.freeze({ name: 'A Shade', hp: 4.5, walk: 1.5, hunt: 5.1, reach: 1.45, damage: 22, cooldown: 1.25, radius: .4, height: 2.3, head: 2.05, vision: 20, hearing: 6, burn: 2.5 });
  const ECLIPSED = Object.freeze({ name: 'The Eclipsed', hp: 70, speed: 3.3, rage: 4.4, reach: 2.3, damage: 52, cooldown: 1.8, radius: .75, height: 3.4, head: 2.95, down: 22, laser: 25 });

  // Where the decorative statues stand on the avenue, facing it; the Mourners hide among them.
  const STATUES = Object.freeze((() => {
    const out = [];
    for (const cz of [13, 15, 17, 20, 22, 24, 26]) for (const side of [-1, 1]) {
      if (cz === 17 && side === 1) continue;
      out.push(Object.freeze({ x: at(17) + side * 6.6, z: at(cz), yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2 }));
    }
    return out;
  })());
  // Where Mourners may step out from (out of the way of the stair).
  const PLINTHS = Object.freeze([[15, 13], [19, 15], [15, 22], [19, 24], [15, 26], [3, 21], [9, 25], [27, 14], [32, 26], [24, 17],
    [3, 7], [9, 4], [25, 4], [32, 8], [13, 8], [21, 8], [12, 27], [1, 12], [33, 12], [29, 24]].map(([x, z]) => Object.freeze({ x: at(x), z: at(z) })));
  // Where Shades stand up out of the shadows.
  const WELLS = Object.freeze([[1, 14], [11, 21], [3, 27], [11, 13], [33, 20], [23, 26], [25, 12], [31, 27], [3, 9], [9, 2], [24, 2], [32, 10],
    [16, 19], [18, 25], [13, 12], [12, 4], [22, 4]].map(([x, z]) => Object.freeze({ x: at(x), z: at(z) })));
  // Lanterns on iron posts (x, z, out: the stage they gutter out at). The light Shades will not stand in and Mourners
  // cannot hide from, until it dies.
  const LANTERNS = Object.freeze([
    [17, 30, 3], [14, 28, 3], [20, 28, 2], [9, 27, 2], [25, 27, 1], [17, 27, 3], [4, 17, 2], [7, 13, 1], [11, 19, 3], [1, 23, 2],
    [23, 16, 3], [29, 13, 2], [33, 22, 1], [28, 27, 3], [15, 21, 2], [19, 16, 1], [4, 5, 3], [9, 9, 2], [25, 9, 2], [31, 3, 3],
    [14, 4, 9], [20, 4, 9], [14, 8, 9], [20, 8, 9]
  ].map(([cx, cz, out]) => Object.freeze({ x: at(cx) + (cx % 2 ? .9 : -.9), z: at(cz) + (cz % 2 ? .8 : -.8), out })));
  // Dead trees in the orchard: trunks to walk round.
  const TREES = Object.freeze([[23, 13], [26, 13], [30, 14], [23, 18], [27, 17], [32, 16], [23, 22], [31, 23], [24, 27], [29, 26], [33, 19], [26, 19]]
    .map(([cx, cz], i) => Object.freeze({ x: at(cx) + (i % 3 - 1) * .6, z: at(cz) + (i % 2 ? .5 : -.4), r: .45 })));
  const AREAS = Object.freeze([
    [16, 0, 18, 2, 'THE SUN GATE'], [12, 3, 22, 10, 'THE SUN ALTAR'], [2, 2, 11, 10, 'THE OBSERVATORY'], [23, 2, 32, 10, 'THE HALL OF HOURS'],
    [1, 12, 8, 17, 'BELL SQUARE'], [28, 17, 33, 21, 'THE ASH CHAPEL'], [24, 21, 28, 25, 'THE BLOOD POOL'], [15, 11, 19, 27, 'THE WEEPING AVENUE'],
    [1, 11, 14, 27, 'THE SHADOW MARKET'], [20, 11, 33, 27, 'THE ASH ORCHARD'], [7, 28, 27, 34, 'THE PILGRIMS’ STAIR']
  ].map(a => Object.freeze(a)));
  function areaAt(x, z) {
    const cx = cellOf(x), cz = cellOf(z);
    const a = AREAS.find(([x0, z0, x1, z1]) => cx >= x0 && cx <= x1 && cz >= z0 && cz <= z1);
    return a ? a[4] : 'BLOOD ECLIPSE';
  }

  // How tall each solid cell stands (m): the sanctum's outer rampart, the market's low stalls, the carved walls, the
  // rest between. Bullets and sight pass over a wall's top.
  const hash = (x, z) => { let h = (x * 374761393 + z * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function heightAt(cx, cz) {
    if (cx <= 0 || cz <= 0 || cx >= N - 1 || cz >= N - 1) return 9;
    const ch = PLAN[cz][cx];
    if (ch === 'g') return 7;
    if (SHIFT_STAGES[ch]) return 4.4;
    if (cx === ALTAR.cx && cz === ALTAR.cz) return 1.25;
    // the bell tower over Bell Square
    if (cz === 13 && (cx === 9 || cx === 10)) return 12;
    // the edge of the sanctum on every side: high
    const edge = cx <= 1 || cx >= N - 2 || cz <= 1 || cz >= N - 2 || cz === 11 || (cz >= 28 && (cx < 12 || cx > 21));
    if (edge) return 6.5 + hash(cx, cz) * 2.5;
    // market stalls: low
    if (cx >= 1 && cx <= 10 && cz >= 18 && cz <= 26) return 2.5;
    return 3.4 + hash(cx, cz) * 2.2;
  }
  const solid = (g, cx, cz) => cx < 0 || cz < 0 || cx >= N || cz >= N || g[cz][cx] === 1;
  const inWater = (x, z) => { const cx = cellOf(x), cz = cellOf(z); return cx >= WATER.x0 && cx <= WATER.x1 && cz >= WATER.z0 && cz <= WATER.z1; };

  // A circle pushed out of the walls and any solid circles (in place).
  function resolve(g, p, r, circles) {
    for (let it = 0; it < 3; it++) {
      if (circles) for (const o of circles) {
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), lim = o.r + r;
        if (d < lim && d > 1e-6) { p.x = o.x + dx / d * lim; p.z = o.z + dz / d * lim; }
      }
      const gx = cellOf(p.x), gz = cellOf(p.z);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const cx = gx + dx, cz = gz + dz; if (!solid(g, cx, cz)) continue;
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL;
        const nx = Math.max(x0, Math.min(x1, p.x)), nz = Math.max(z0, Math.min(z1, p.z)), ex = p.x - nx, ez = p.z - nz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d > 1e-6) { p.x = nx + ex / d * r; p.z = nz + ez / d * r; continue; }
        // Inside the block (a wall rose under it): out by the shortest side into open ground.
        const opts = [[p.x - x0, -1, 0], [x1 - p.x, 1, 0], [p.z - z0, 0, -1], [z1 - p.z, 0, 1]]
          .filter(o => !solid(g, cx + o[1], cz + o[2])).sort((a, b) => a[0] - b[0]);
        const out = opts[0] || [p.x - x0, -1, 0];
        p.x += out[1] * (out[0] + r); p.z += out[2] * (out[0] + r);
      }
    }
    p.x = Math.max(CELL, Math.min((N - 1) * CELL, p.x)); p.z = Math.max(CELL, Math.min((N - 1) * CELL, p.z));
    return p;
  }
  function blocks(g, x, y, z, circles) {
    if (y < 0 || y > SKY) return true;
    const cx = cellOf(x), cz = cellOf(z);
    if (solid(g, cx, cz) && y < heightAt(cx, cz)) return true;
    if (circles) for (const o of circles) if (y < (o.h || 2) && Math.hypot(x - o.x, z - o.z) < o.r) return true;
    return false;
  }
  // Nothing solid between a and b at head height (bodies do not count), sampled every 0.25 m.
  function clear(g, ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(d / .25));
    for (let i = 1; i < steps; i++) {
      const k = i / steps, cx = cellOf(ax + (bx - ax) * k), cz = cellOf(az + (bz - az) * k);
      if (solid(g, cx, cz) && heightAt(cx, cz) > 1.7) return false;
    }
    return true;
  }
  // Steps from cell (cx, cz) to every cell through open cells (4-way); -1 where it cannot go.
  function field(g, cx, cz) {
    const out = new Int16Array(N * N).fill(-1);
    if (solid(g, cx, cz)) return out;
    const q = new Int16Array(N * N * 2); let head = 0, tail = 0;
    out[cz * N + cx] = 0; q[tail++] = cx; q[tail++] = cz;
    while (head < tail) {
      const x = q[head++], z = q[head++], d = out[z * N + x];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (solid(g, nx, nz) || out[nz * N + nx] >= 0) continue;
        out[nz * N + nx] = d + 1; q[tail++] = nx; q[tail++] = nz;
      }
    }
    return out;
  }
  const pathMetres = (f, x, z) => { const v = f[cellOf(z) * N + cellOf(x)]; return v < 0 ? Infinity : v * CELL; };
  function downhill(g, f, x, z, goal) {
    if (goal && clear(g, x, z, goal.x, goal.z) && Math.hypot(goal.x - x, goal.z - z) < CELL * 2.2) return goal;
    const cx = cellOf(x), cz = cellOf(z), here = f[cz * N + cx];
    let best = null, bv = here < 0 ? 1e9 : here;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, nz = cz + dz; if (solid(g, nx, nz)) continue;
      const v = f[nz * N + nx]; if (v >= 0 && v < bv) { bv = v; best = { x: at(nx), z: at(nz) }; }
    }
    return best || goal || { x: at(cx), z: at(cz) };
  }

  function noiseOf(t) {
    if (!t || t.hidden || !t.moving) return 0;
    const base = t.crouching ? NOISE.crouch : t.running ? NOISE.run : NOISE.walk;
    return base * (inWater(t.x, t.z) ? NOISE.water : 1);
  }
  // Is point p seen by any survivor? viewer: {x, z, yaw, torch, hidden}; lit(x, z): a lantern or a beam lights it;
  // dark: totality, when only a torch shows anything.
  function observed(g, p, viewers, lit, dark) {
    for (const v of viewers) {
      if (!v || v.hidden) continue;
      const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz);
      if (d < SIGHT.touch) return true;
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
      if ((fx * dx + fz * dz) / Math.max(d, 1e-6) < Math.cos(SIGHT.cone)) continue;
      const range = Math.max(v.torch ? SIGHT.torch * (dark ? .7 : 1) : 0, lit && lit(p.x, p.z) ? SIGHT.lantern : 0, dark ? SIGHT.dark * .6 : SIGHT.dark);
      if (d < range && clear(g, v.x, v.z, p.x, p.z)) return true;
    }
    return false;
  }
  function leaving(p, gateOpen) {
    if (p.z > 96.6 && Math.abs(p.x - at(17)) < 1.6) return 'back';
    if (gateOpen && p.z < 4.6 && Math.abs(p.x - at(17)) < 1.6) return 'forward';
    return null;
  }
  const canTake = (mirror, p, slack = 0) => !!mirror && Math.hypot(p.x - mirror.x, p.z - mirror.z) < 2.5 + slack;
  // At the altar, where the burn is started (the game's gate prompt).
  const atGate = (p, slack = 0) => Math.hypot(p.x - ALTAR.x, p.z - ALTAR.z) < 3.9 + slack;
  // On the altar's dais, where survivors keep the lens burning.
  const onDais = p => !!p && Math.hypot(p.x - ALTAR.x, p.z - ALTAR.z) < ALTAR.r;
  // How fast the moon moves (fraction of the eclipse a second): slower for each turned mirror, all but held while the
  // lens burns, and back off the sun fast at dawn (negative).
  function eclipseRate(turned, burning, dawn) {
    if (dawn) return -ECLIPSE.dawn;
    const m = Math.max(0, Math.min(3, turned | 0));
    return (1 / ECLIPSE.time) * (1 - m * ECLIPSE.mirror) * (burning ? ECLIPSE.burning : 1);
  }
  // How fast the lens burns (fraction a second) with `on` survivors on the dais; slower at totality.
  function burnRate(on, totality) {
    if (!(on > 0)) return 0;
    return (on >= 2 ? 1.6 : 1) / BURN * (totality ? .7 : 1);
  }
  // How fast a mirror turns (fraction a second) with `near` survivors beside it.
  const turnRate = near => near > 0 ? (near >= 2 ? 1.7 : 1) / TURN : 0;

  /* ================================================================ the world */
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const SHADE_STATES = Object.freeze(['rise', 'roam', 'hunt', 'search', 'attack', 'burn', 'down']);
  const ECLIPSED_STATES = Object.freeze(['descend', 'hunt', 'attack', 'down', 'rise', 'gone']);
  const POSES = 4;

  function create(env) {
    const THREE = env.THREE, scene = env.scene, TSL = env.TSL || null;
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    const angle = (a, b, k) => { const tau = Math.PI * 2, d = ((b - a + Math.PI) % tau + tau) % tau - Math.PI; return a + d * k; };
    const makeCanvas = env.canvas || ((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
    const low = () => !!(env.quality && env.quality() === 'low');
    const light = (l, v) => { if (env.setLight) env.setLight(l, v); else l.intensity = v; };
    const colour = hex => env.untone ? env.untone(hex) : new THREE.Color(hex);

    const group = new THREE.Group(); group.name = 'bloodeclipse';
    let g = grid(), shown = false, authoritative = true, players = 1, entered = 'start';
    // k: how far the moon covers the sun (0 to 1, totality). gate: 0 the lens is dark, 1 it burns, 2 the sun is free (dawn).
    let k = .08, stage = 0, gate = 0, burn = 0, clock = 0, dawnK = 0;
    let turned = [false, false, false], turning = [0, 0, 0], engaged = [false, false, false];
    let hiccupT = 24, hiccupN = 0, shownHiccup = 0, hiccupK = 0, nextId = 1, frameN = 0, spawnT = 10, ambientT = 4, scrapeT = 0, beatT = 1, grindT = 0;
    const mourners = [], shades = [], dealt = new Map(), applied = new Map(), shotSeen = new Map(), heard = [];
    let eclipsed = null, eclipsedComing = false, noiseT = 0, lastTargets = [], solidCache = null, guestBuild = false, torchK = 1;
    // The creepier creatures (creature-ai.js): stop-motion, stillness under a torch, eyes in the beam, the Mourner behind you.
    const CAI = typeof self !== 'undefined' && self.HollowCreatureAI && self.HollowCreatureAI.createDread ? self.HollowCreatureAI : null;
    const dread = CAI ? CAI.createDread(THREE) : null;
    const creepy = () => !env.creepy || !!env.creepy();
    const sees = (ax, az, bx, bz) => clear(g, ax, az, bx, bz);
    const MOURNER_EYES = Object.freeze({ at: [.05, .01, .1], size: .07, color: 0xff3a26 });
    const SHADE_EYES = Object.freeze({ at: [.07, .02, .06], size: .07, color: 0xff7a34 });
    let eyeGeo = null;
    let creepT = 50, behindN = 0;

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
    const blob = (ctx, x, y, r, inner, outer) => {
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, inner); gr.addColorStop(1, outer);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    function speckle(ctx, S, amt) {
      const img = ctx.getImageData(0, 0, S, S), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
      ctx.putImageData(img, 0, 0);
    }
    // Basalt ashlar: dark dressed blocks, the mortar stained the colour of old blood, rust weeping down the courses.
    function basalt() {
      const S = 512, [c, ctx, hc, hx] = pair(S);
      ctx.fillStyle = '#2a0c08'; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#000'; hx.fillRect(0, 0, S, S);
      for (let y = 0, row = 0; y < S; y += 64, row++) {
        let x = -(row % 2) * 70 - rand(0, 30);
        while (x < S) {
          const w = rand(90, 170), v = 38 + Math.random() * 26, r = v * rand(1.05, 1.25);
          ctx.fillStyle = `rgb(${r | 0},${v * .9 | 0},${v * .86 | 0})`; ctx.fillRect(x + 3, y + 3, w - 6, 58);
          hx.fillStyle = `rgb(${190 + Math.random() * 50 | 0},0,0)`; hx.fillRect(x + 3, y + 3, w - 6, 58);
          for (let i = 0; i < 6; i++) blob(ctx, x + rand(0, w), y + rand(0, 64), rand(6, 22), 'rgba(10,6,6,.35)', 'rgba(10,6,6,0)');
          if (Math.random() < .3) { ctx.strokeStyle = 'rgba(8,4,4,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); let px = x + rand(10, w - 10), py = y + 4; ctx.moveTo(px, py);
            for (let s = 0; s < 6; s++) { px += rand(-8, 8); py += rand(6, 11); ctx.lineTo(px, py); } ctx.stroke(); }
          x += w;
        }
      }
      for (let i = 0; i < 30; i++) { const x = rand(0, S), w = rand(3, 14), gr = ctx.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(70,6,3,.5)'); gr.addColorStop(rand(.2, .8), 'rgba(70,6,3,0)'); ctx.fillStyle = gr; ctx.fillRect(x, rand(0, S * .5), w, S); }
      speckle(ctx, S, 18);
      return { map: tex(c, null, true), normal: tex(normalFrom(hc, 2.4)) };
    }
    // Flagstones: big worn slabs, the joints full of red dust.
    function flags() {
      const S = 512, [c, ctx, hc, hx] = pair(S);
      ctx.fillStyle = '#3a110b'; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#000'; hx.fillRect(0, 0, S, S);
      for (let y = 0, row = 0; y < S; y += 128, row++) for (let x = -(row % 2) * 64; x < S; x += 128) {
        const v = 34 + Math.random() * 22;
        ctx.fillStyle = `rgb(${v * 1.12 | 0},${v | 0},${v * .95 | 0})`; ctx.fillRect(x + 4, y + 4, 120, 120);
        hx.fillStyle = '#c8c8c8'; hx.fillRect(x + 4, y + 4, 120, 120);
        for (let i = 0; i < 9; i++) blob(ctx, x + rand(4, 124), y + rand(4, 124), rand(8, 30), 'rgba(12,8,8,.3)', 'rgba(12,8,8,0)');
        for (let i = 0; i < 3; i++) blob(ctx, x + rand(4, 124), y + rand(4, 124), rand(6, 18), 'rgba(90,20,10,.22)', 'rgba(90,20,10,0)');
      }
      speckle(ctx, S, 20);
      return { map: tex(c, [N * CELL / 6, N * CELL / 6], true), normal: tex(normalFrom(hc, 1.6), [N * CELL / 6, N * CELL / 6]) };
    }
    // The carved walls: black glass cut with sun-glyphs that burn red when the wall moves.
    function runes() {
      const S = 256, c = makeCanvas(S, S), ctx = c.getContext('2d'), e = makeCanvas(S, S), ex = e.getContext('2d');
      ctx.fillStyle = '#151214'; ctx.fillRect(0, 0, S, S); ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
      for (let i = 0; i < 40; i++) blob(ctx, rand(0, S), rand(0, S), rand(10, 40), 'rgba(60,50,55,.25)', 'rgba(60,50,55,0)');
      ex.strokeStyle = '#ff3010'; ex.lineWidth = 3; ctx.strokeStyle = '#2a0805'; ctx.lineWidth = 4;
      for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
        const cx = gx * 64 + 32, cy = gy * 64 + 32;
        for (const x of [ctx, ex]) {
          x.beginPath(); x.arc(cx, cy, 11, 0, Math.PI * 2); x.stroke();
          const rays = 3 + (gx * 3 + gy) % 6;
          for (let r = 0; r < rays; r++) { const a = r / rays * Math.PI * 2 + gy; x.moveTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15); x.lineTo(cx + Math.cos(a) * 25, cy + Math.sin(a) * 25); }
          x.stroke();
        }
      }
      speckle(ctx, S, 10);
      return { map: tex(c, null, true), glow: tex(e, null, true) };
    }
    function cloth() {
      const S = 256, c = makeCanvas(S, S), ctx = c.getContext('2d');
      ctx.fillStyle = '#4a1410'; ctx.fillRect(0, 0, S, S);
      for (let x = 0; x < S; x += rand(3, 8)) { ctx.fillStyle = `rgba(${Math.random() < .5 ? '10,4,4' : '120,60,40'},${rand(.05, .18)})`; ctx.fillRect(x, 0, rand(1, 3), S); }
      for (let i = 0; i < 12; i++) blob(ctx, rand(0, S), rand(0, S), rand(10, 40), 'rgba(15,5,5,.5)', 'rgba(15,5,5,0)');
      speckle(ctx, S, 14);
      return tex(c, null, true);
    }
    // The sundial on the floor of the Hall of Hours: twelve hours cut in a bronze ring, the shadow of its column across them.
    function dialTex() {
      const S = 512, c = makeCanvas(S, S), ctx = c.getContext('2d'), m = S / 2;
      ctx.fillStyle = '#2b1d14'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#a77a3c'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(m, m, m - 12, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(m, m, m - 60, 0, Math.PI * 2); ctx.stroke();
      for (let h = 0; h < 12; h++) {
        const a = h / 12 * Math.PI * 2; ctx.lineWidth = h % 3 ? 4 : 8;
        ctx.beginPath(); ctx.moveTo(m + Math.cos(a) * 70, m + Math.sin(a) * 70); ctx.lineTo(m + Math.cos(a) * (m - 20), m + Math.sin(a) * (m - 20)); ctx.stroke();
        for (let i = 0; i <= h % 4; i++) { const b = a + (i - h % 4 / 2) * .05; ctx.fillStyle = '#c99a52'; ctx.fillRect(m + Math.cos(b) * (m - 40) - 3, m + Math.sin(b) * (m - 40) - 9, 6, 18); }
      }
      speckle(ctx, S, 16);
      return tex(c, null, true);
    }
    function ripples() {
      const S = 256, hc = makeCanvas(S, S), hx = hc.getContext('2d');
      hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
      for (let i = 0; i < 90; i++) { const x = rand(0, S), y = rand(0, S), r = rand(4, 26); hx.strokeStyle = `rgba(${Math.random() < .5 ? 255 : 0},${Math.random() < .5 ? 255 : 0},${Math.random() < .5 ? 255 : 0},.12)`; hx.lineWidth = rand(1, 3); hx.beginPath(); hx.arc(x, y, r, 0, Math.PI * 2); hx.stroke(); }
      return tex(normalFrom(hc, 1.2), [5, 5]);
    }

    let mats = null;
    function materials() {
      if (mats) return mats;
      const wall = basalt(), floor = flags(), rune = runes();
      const std = o => new THREE.MeshStandardMaterial(o), add = o => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o });
      mats = {
        wall: std({ map: wall.map, normalMap: wall.normal, roughness: .86, metalness: 0, color: 0xc9b4ac }),
        cap: std({ map: wall.map, roughness: .8, metalness: 0, color: 0x8f7c76 }),
        floor: std({ map: floor.map, normalMap: floor.normal, roughness: .9, metalness: 0 }),
        shift: std({ map: rune.map, emissiveMap: rune.glow, emissive: 0xff2a0a, emissiveIntensity: .15, roughness: .3, metalness: .25, color: 0x5a5054 }),
        cloth: std({ map: cloth(), roughness: .95, metalness: 0, side: THREE.DoubleSide }),
        iron: std({ color: 0x241e1b, roughness: .6, metalness: .7 }),
        bronze: std({ color: 0xb88a4a, roughness: .3, metalness: 1, emissive: 0x1a0a02 }),
        mirror: std({ color: 0xf6dcae, roughness: .05, metalness: 1, emissive: 0x000000 }),
        stone: std({ color: 0xa69a92, roughness: .86, metalness: 0, vertexColors: true }),
        bark: std({ color: 0x2b211b, roughness: 1, metalness: 0, vertexColors: true }),
        blood: std({ color: 0x3a0405, roughness: .05, metalness: .25, normalMap: ripples(), transparent: true, opacity: .95 }),
        dial: std({ map: dialTex(), roughness: .7, metalness: .2 }),
        flame: add({ color: 0xff7a34, opacity: .95 }),
        beam: add({ color: 0xffc98a, opacity: .22, side: THREE.DoubleSide, fog: false }),
        shaft: add({ color: 0xff8a50, opacity: .05, side: THREE.DoubleSide, fog: false }),
        lens: new THREE.MeshBasicMaterial({ color: 0x5a2a10, fog: false }),
        shade: std({ color: 0x060405, roughness: .22, metalness: .15, emissive: 0x000000 }),
        eye: new THREE.MeshBasicMaterial({ color: 0xff2a10, fog: false }),
        halo: add({ color: 0xff3a14, opacity: .7, side: THREE.DoubleSide, fog: false }),
        dark: std({ color: 0x050304, roughness: .4, metalness: 0, emissive: 0x200202 })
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
          if (U) { uv[o * 2] = U.getX(i); uv[o * 2 + 1] = U.getY(i); }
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
    function quads(list) {
      const pos = [], uv = [], idx = [];
      for (const [a, b, c, d, u0, u1, v0, v1] of list) {
        const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals(); return geo;
    }
    // A shrouded mourning figure in stone (the stand-in when the angel model is not there): pose k leans and bows it.
    function figureGeo() {
      const prof = [[.42, 0], [.44, .08], [.36, .5], [.3, .95], [.27, 1.25], [.2, 1.45], [.1, 1.58], [.02, 1.62]].map(([r, y]) => new THREE.Vector2(r, y));
      const parts = [{ geo: new THREE.LatheGeometry(prof, 18), m: M(), c: [1, .97, .94] },
        { geo: new THREE.SphereGeometry(.17, 12, 10), m: M(0, 1.68, .04, 0, 0, 0, 1, 1.1, 1), c: [.95, .92, .9] }];
      for (const s of [-1, 1]) {
        parts.push({ geo: new THREE.CapsuleGeometry(.06, .55, 4, 8), m: M(s * .14, 1.38, .2, -2.3, 0, s * .2), c: [.92, .9, .86] });
        // folded wings
        parts.push({ geo: new THREE.BoxGeometry(.06, 1.3, .55), m: M(s * .28, 1.2, -.22, -.15, s * .25, s * .12), c: [.86, .83, .8] });
      }
      return merge(parts);
    }
    let figGeo = null;
    const POSE = [[0, 0], [.18, .1], [-.08, -.15], [.3, 0]];   // [lean forward, turn of the head]

    /* ---------- the sanctum ---------- */
    const arch = new THREE.Group(); group.add(arch);
    // A low red fill from behind the survivors (the sun is ahead, north): the faces they walk toward are not pure silhouette.
    const fill = new THREE.DirectionalLight(0xff5236, 0); fill.position.set(N * CELL / 2 + 20, 30, N * CELL + 60); fill.target.position.set(N * CELL / 2, 0, N * CELL / 2); group.add(fill); group.add(fill.target);
    const lights = [], shiftRigs = {}, mirrorRigs = [], statueFigs = [], beams = [], floaters = [];
    let gateDoors = [], lens = null, lensBeam = null, skyBeam = null, flames = null, lanternList = [], waterMesh = null, bellRig = null, armillary = null, floatMesh = null;
    const SUN = new THREE.Vector3(0, .42, -1).normalize(), LENS = new THREE.Vector3(ALTAR.x, 10.5, ALTAR.z - .2);
    const wallCell = (cx, cz) => cx >= 0 && cz >= 0 && cx < N && cz < N && PLAN[cz][cx] === '#' && !(cx === ALTAR.cx && cz === ALTAR.cz) && !(cx === GATE.cx && cz === 0);
    function face(list, cx, cz, dxn, dzn, y0, y1, T) {
      const mx = at(cx) + dxn * CELL / 2, mz = at(cz) + dzn * CELL / 2, dx = dzn, dz = -dxn;
      const ax = mx - dx * CELL / 2, az = mz - dz * CELL / 2, bx = mx + dx * CELL / 2, bz = mz + dz * CELL / 2;
      const u0 = (ax * dx + az * dz) / T, u1 = u0 + CELL / T;
      list.push([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], u0, u1, y0 / T, y1 / T]);
    }
    function architecture() {
      const m = materials(), T = 3, sides = [], tops = [], L = N * CELL;
      const add = (geo, mat, cast) => { const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.castShadow = !!cast; arch.add(mesh); return mesh; };
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(L, L), m.floor); floor.rotation.x = -Math.PI / 2; floor.position.set(L / 2, 0, L / 2); floor.receiveShadow = true; arch.add(floor);
      const caps = [], merlons = [], rubble = [];
      for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) {
        if (!wallCell(cx, cz)) continue;
        const h = heightAt(cx, cz); let edge = false;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
          const nh = wallCell(nx, nz) ? heightAt(nx, nz) : 0;
          if (nh < h) { face(sides, cx, cz, dx, dz, nh, h, T); if (!nh) edge = true; }
        }
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL;
        tops.push([[x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], x0 / T, x1 / T, z1 / T, z0 / T]);
        if (edge) {
          caps.push({ geo: new THREE.BoxGeometry(CELL + .3, .32, CELL + .3), m: M(at(cx), h + .1, at(cz)), c: [1, 1, 1] });
          if (h > 6.4 && (cx + cz) % 2 === 0) merlons.push({ geo: new THREE.BoxGeometry(1.1, 1, 1.1), m: M(at(cx), h + .75, at(cz), 0, rand(-.1, .1)), c: [.9, .88, .86] });
          if (h < 3) continue;
          for (let i = 0; i < 2; i++) rubble.push({ geo: new THREE.DodecahedronGeometry(rand(.12, .32), 0), m: M(at(cx) + rand(-1.9, 1.9), .08, at(cz) + rand(-1.9, 1.9), rand(0, 3), rand(0, 3), 0, 1, rand(.5, .9), 1), c: [.8, .76, .74] });
        }
      }
      add(quads(sides), m.wall, true); add(quads(tops), m.cap); add(merge(caps), m.cap, true);
      if (merlons.length) add(merge(merlons), m.cap, true);
      // rubble that lands inside a wall is hidden by it; what lies in the open stays on the flags
      add(merge(rubble), m.stone);
      // The carved walls, one rig per letter, each rising and sinking as a piece.
      for (const mark of Object.keys(SHIFT_STAGES)) {
        const parts = SHIFTS.filter(s => s.mark === mark).map(s => ({ geo: new THREE.BoxGeometry(CELL - .04, 4.4, CELL - .04), m: M(at(s.cx), 2.2, at(s.cz)), c: [1, 1, 1] }));
        if (!parts.length) continue;
        const mesh = add(merge(parts), m.shift.clone(), true);
        shiftRigs[mark] = { mesh, y: 0, want: 0, glow: 0 };
      }
      // Stairs up: south to The Eclipse, north beyond the Sun Gate.
      const steps = [];
      for (let i = 0; i < 7; i++) {
        steps.push({ geo: new THREE.BoxGeometry(2.8, .2 + i * .24, .45), m: M(at(17), (.2 + i * .24) / 2, 97.2 + i * .45), c: [.6, .55, .52] });
        steps.push({ geo: new THREE.BoxGeometry(2.8, .2 + i * .24, .45), m: M(at(17), (.2 + i * .24) / 2, 4.3 - i * .45), c: [.6, .55, .52] });
      }
      add(merge(steps), m.stone, true);
      // The Sun Gate: two bronze leaves with a sun across them, under a lintel and a black disc.
      gateDoors = [-1, 1].map(s => {
        const leaf = new THREE.Group(), slab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.6, .3), m.bronze); slab.position.set(s * .75, 3.3, 0); slab.castShadow = true; leaf.add(slab);
        const sun = new THREE.Mesh(new THREE.TorusGeometry(.9, .09, 6, 24, Math.PI), m.bronze); sun.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; sun.position.set(0, 4.4, .18); leaf.add(sun);
        leaf.position.set(GATE.x, 0, (GATE.cz + 1) * CELL - .3); arch.add(leaf); leaf.userData.side = s; return leaf;
      });
      const lintel = [{ geo: new THREE.BoxGeometry(5, .8, 1.2), m: M(GATE.x, 7.4, (GATE.cz + 1) * CELL - .3), c: [.7, .64, .6] },
        { geo: new THREE.CylinderGeometry(1.3, 1.3, .3, 32), m: M(GATE.x, 9, (GATE.cz + 1) * CELL - .1, Math.PI / 2), c: [.12, .08, .08] }];
      add(merge(lintel), m.stone, true);
      // The Sun Altar: a bronze-inlaid dais, the altar stone, and the lens high on its iron column.
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(ALTAR.r, ALTAR.r + .25, .1, 64), m.cap); dais.position.set(ALTAR.x, .03, ALTAR.z); dais.receiveShadow = true; arch.add(dais);
      const inlay = [{ geo: new THREE.TorusGeometry(ALTAR.r - .35, .06, 4, 64), m: M(ALTAR.x, .09, ALTAR.z, Math.PI / 2), c: [1, 1, 1] }];
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; inlay.push({ geo: new THREE.BoxGeometry(.08, .03, ALTAR.r - 2.4), m: M(ALTAR.x + Math.sin(a) * (ALTAR.r / 2 + .7), .09, ALTAR.z + Math.cos(a) * (ALTAR.r / 2 + .7), 0, a), c: [1, 1, 1] }); }
      add(merge(inlay), m.bronze);
      add(merge([{ geo: new THREE.BoxGeometry(2.6, 1.25, 2.6), m: M(ALTAR.x, .62, ALTAR.z), c: [.75, .7, .68] },
        { geo: new THREE.CylinderGeometry(.28, .4, 10, 8), m: M(ALTAR.x, 5, ALTAR.z - 1.05), c: [.6, .56, .54] }]), m.stone, true);
      lens = new THREE.Group(); lens.position.copy(LENS); arch.add(lens);
      const glass = new THREE.Mesh(new THREE.SphereGeometry(.7, 24, 16), m.lens); lens.add(glass); lens.userData.glass = glass;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, .09, 8, 32), m.bronze); lens.add(ring); lens.userData.ring = ring;
      const lensLight = new THREE.PointLight(0xffb070, 0, 26, 1.4); lens.add(lensLight); lens.userData.light = lensLight;
      // Beams: from each mirror to the lens, a faint shaft from the sky to each mirror, and the lens's own two.
      const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); beamGeo.translate(0, .5, 0);
      const beamOf = (mat, r) => { const b = new THREE.Mesh(beamGeo, mat); b.visible = false; b.frustumCulled = false; b.userData.r = r; arch.add(b); return b; };
      MIRRORS.forEach(() => beams.push({ to: beamOf(m.beam, .07), sky: beamOf(m.shaft, .16) }));
      lensBeam = beamOf(m.beam, .2); skyBeam = beamOf(m.beam, .35);
      // The three mirrors: a disc of polished bronze in a yoke on a stone drum, lying face down until turned.
      mirrorRigs.length = 0;
      for (const r of MIRRORS) {
        const rig = new THREE.Group(); rig.position.set(r.x, 0, r.z); arch.add(rig);
        const base = new THREE.Mesh(merge([{ geo: new THREE.CylinderGeometry(.6, .75, 1.5, 12), m: M(0, .75, 0), c: [.8, .76, .72] },
          { geo: new THREE.BoxGeometry(.12, 1.6, .2), m: M(-1.25, 2.3, 0), c: [.3, .28, .26] }, { geo: new THREE.BoxGeometry(.12, 1.6, .2), m: M(1.25, 2.3, 0), c: [.3, .28, .26] },
          { geo: new THREE.BoxGeometry(2.62, .14, .2), m: M(0, 1.55, 0), c: [.3, .28, .26] }]), m.stone); base.castShadow = true; rig.add(base);
        const pivot = new THREE.Group(); pivot.position.y = 2.6; rig.add(pivot);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), m.mirror.clone()); disc.position.z = .04; pivot.add(disc);
        const back = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, .08, 32), m.iron); back.rotation.x = Math.PI / 2; pivot.add(back);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.12, .07, 6, 32), m.bronze); pivot.add(rim);
        // where it rests and where it aims: the disc's normal halfway between the sun and the lens
        const from = new THREE.Vector3(r.x, 2.6, r.z), toLens = LENS.clone().sub(from).normalize(), aim = toLens.clone().add(SUN).normalize();
        const rest = new THREE.Object3D(); rest.position.copy(from); rest.lookAt(from.clone().add(new THREE.Vector3(Math.sin(r.id * 2.1) * .5, -1, Math.cos(r.id * 2.1) * .5)));
        const aimed = new THREE.Object3D(); aimed.position.copy(from); aimed.lookAt(from.clone().add(aim));
        const glow = new THREE.PointLight(0xffc080, 0, 8, 1.6); glow.position.y = 2.6; rig.add(glow);
        mirrorRigs.push({ rig, pivot, disc, glow, rest: rest.quaternion.clone(), aimed: aimed.quaternion.clone(), from, p: 0 });
        pivot.quaternion.copy(rest.quaternion);
      }
      // Lanterns on iron posts, flames on top (one instanced mesh), a few real lights shared out to the nearest.
      const posts = [], flameAt = [];
      lanternList = LANTERNS.map((l, i) => {
        posts.push({ geo: new THREE.CylinderGeometry(.05, .07, 2.4, 6), m: M(l.x, 1.2, l.z), c: [1, 1, 1] }, { geo: new THREE.BoxGeometry(.34, .42, .34), m: M(l.x, 2.55, l.z), c: [.7, .6, .5] },
          { geo: new THREE.ConeGeometry(.28, .22, 4), m: M(l.x, 2.87, l.z, 0, Math.PI / 4), c: [1, 1, 1] });
        flameAt.push([l.x, 2.5, l.z]);
        return { ...l, i, on: true, lit: 1, flicker: rand(0, 10) };
      });
      add(merge(posts), m.iron, true);
      flames = new THREE.InstancedMesh(new THREE.ConeGeometry(.11, .38, 6), m.flame, flameAt.length);
      flameAt.forEach((f, i) => flames.setMatrixAt(i, M(f[0], f[1], f[2])));
      flames.instanceMatrix.needsUpdate = true; flames.frustumCulled = false; arch.add(flames);
      for (let i = 0; i < (low() ? 3 : 6); i++) { const l = new THREE.PointLight(0xff6a2a, 0, 15, 1.3); arch.add(l); lights.push(l); }
      // The statues of the Weeping Avenue on their plinths, turned to the avenue.
      for (const s of STATUES) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(.95, .4, .95), m.cap); plinth.position.set(s.x, .2, s.z); plinth.castShadow = true; arch.add(plinth);
        const fig = new THREE.Group(); fig.position.set(s.x, .4, s.z); fig.rotation.y = s.yaw; fig.userData.look = s.yaw; arch.add(fig); statueFigs.push(fig);
        dressStatue(fig, (statueFigs.length * 7) % POSES);
      }
      // The Ash Orchard: dead trees, black and bare.
      for (const t of TREES) { const tree = new THREE.Group(); tree.position.set(t.x, 0, t.z); tree.rotation.y = rand(0, 6.3); tree.scale.setScalar(rand(.85, 1.2)); arch.add(tree); dressTree(tree); }
      // The Shadow Market: torn tarps on poles over the stalls.
      const poles = [], tarps = [];
      for (const z of [18, 20, 22, 24, 26]) for (const x of [2.5, 5.5, 8.5]) {
        const cx = x * CELL + CELL / 2 - CELL / 2, cz = at(z);
        for (const [ox, oz] of [[-2.9, -1.6], [2.9, -1.6], [-2.9, 1.6], [2.9, 1.6]]) poles.push({ geo: new THREE.CylinderGeometry(.04, .05, 3.2, 5), m: M(cx + ox, 1.6, cz + oz), c: [1, 1, 1] });
        tarps.push({ geo: new THREE.PlaneGeometry(6, 3.6, 4, 2), m: M(cx, 3.1, cz, -Math.PI / 2 + rand(-.12, .12), 0, rand(-.08, .08)), c: [1, 1, 1] });
      }
      add(merge(poles), m.iron); add(merge(tarps), m.cloth);
      // The bell tower over Bell Square: a cupola on the tall block, its bell tolling with each change of the eclipse.
      const tx = (at(9) + at(10)) / 2, tz = at(13), th = heightAt(9, 13);
      const cup = [];
      for (const [ox, oz] of [[-2.6, -1.1], [2.6, -1.1], [-2.6, 1.1], [2.6, 1.1]]) cup.push({ geo: new THREE.BoxGeometry(.35, 2.6, .35), m: M(tx + ox, th + 1.3, tz + oz), c: [1, 1, 1] });
      cup.push({ geo: new THREE.ConeGeometry(3.6, 2.2, 4), m: M(tx, th + 3.7, tz, 0, Math.PI / 4, 0, 1, 1, .55), c: [.55, .5, .5] });
      add(merge(cup), m.cap, true);
      bellRig = new THREE.Group(); bellRig.position.set(tx, th + 2.4, tz); arch.add(bellRig);
      const bellProf = [[0, 0], [.75, -.05], [.7, -.25], [.5, -.5], [.45, -1.1], [.3, -1.35], [0, -1.4]].map(([r, y]) => new THREE.Vector2(r, y));
      const bell = new THREE.Mesh(new THREE.LatheGeometry(bellProf.reverse(), 20), m.bronze); bell.position.y = .1; bellRig.add(bell); bellRig.userData.swing = 0;
      // The Hall of Hours: the sundial round its central column.
      const dial = new THREE.Mesh(new THREE.CircleGeometry(7.2, 48), m.dial); dial.rotation.x = -Math.PI / 2; dial.position.set(at(29), .015, at(6)); dial.receiveShadow = true; arch.add(dial);
      // The Observatory: a great armillary sphere, its rings still turning.
      armillary = new THREE.Group(); armillary.position.set(at(6), 2.1, at(7) + .6); arch.add(armillary);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(.3, .5, 2.1, 8), m.cap); stand.position.y = -1.05; armillary.add(stand);
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.25 - i * .22, .05, 6, 40), m.bronze); r.rotation.set(i * .9, i * .6, 0); armillary.add(r); }
      // The blood pool.
      const W0 = WATER.x0 * CELL, W1 = (WATER.x1 + 1) * CELL, Z0 = WATER.z0 * CELL, Z1 = (WATER.z1 + 1) * CELL;
      waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(W1 - W0, Z1 - Z0), m.blood); waterMesh.rotation.x = -Math.PI / 2; waterMesh.position.set((W0 + W1) / 2, .03, (Z0 + Z1) / 2); arch.add(waterMesh);
      // Stones that lift when the world turns.
      const n = low() ? 24 : 48;
      floatMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.18, 0), m.cap, n); floatMesh.frustumCulled = false; arch.add(floatMesh);
      for (let i = 0; i < n; i++) {
        let cx, cz; do { cx = 1 + (Math.random() * (N - 2) | 0); cz = 12 + (Math.random() * 16 | 0); } while (solid(MAP, cx, cz));
        floaters.push({ x: at(cx) + rand(-1.2, 1.2), z: at(cz) + rand(-1.2, 1.2), s: rand(.6, 1.6), lift: rand(1.2, 3.2), spin: rand(.5, 2), ph: rand(0, 6) });
      }
      station();
    }

    // Past the Sun Gate: an arch in the north rampart over Eclipse Siding, the old rail platform where the last train
    // stops. The train's lights crawl along the ridge to the north all through the eclipse; at dawn it pulls in.
    const train = { near: null, far: null, k: 0, lamp: null };
    function signTex(text) {
      const c = makeCanvas(512, 96), ctx = c.getContext('2d');
      ctx.fillStyle = '#1d2a24'; ctx.fillRect(0, 0, 512, 96); ctx.strokeStyle = '#c9b98e'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 496, 80);
      ctx.fillStyle = '#e8dcb8'; ctx.font = 'bold 46px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 256, 50);
      return tex(c, null, true);
    }
    function carriage(len, loco) {
      const m = materials(), gr = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(len, 2.7, 2.8), new THREE.MeshStandardMaterial({ color: loco ? 0x14110f : 0x1d2b25, roughness: .55, metalness: .4 }));
      body.position.y = 2.15; body.castShadow = true; gr.add(body);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, len, 12, 1, false, 0, Math.PI), m.iron); roof.rotation.set(0, 0, Math.PI / 2); roof.rotation.order = 'ZYX'; roof.position.y = 3.45; roof.scale.set(1, 1, .35); gr.add(roof);
      const glow = new THREE.MeshBasicMaterial({ color: 0xffc777, fog: false });
      if (!loco) for (let i = 0; i < Math.floor(len / 2.2); i++) for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .8), glow); w.position.set(-len / 2 + 1.4 + i * 2.2, 2.55, s * 1.41); w.rotation.y = s > 0 ? 0 : Math.PI; gr.add(w);
      }
      for (const x of [-len / 2 + 1.2, len / 2 - 1.2]) for (const s of [-1, 1]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .2, 14), m.iron); wh.rotation.x = Math.PI / 2; wh.position.set(x, .5, s * 1.25); gr.add(wh);
      }
      if (loco) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(.3, .4, 1.4, 10), m.iron); stack.position.set(len / 2 - 1.4, 4, 0); gr.add(stack);
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(.32, 16), new THREE.MeshBasicMaterial({ color: 0xfff2c8, fog: false })); lamp.position.set(len / 2 + .01, 2.4, 0); lamp.rotation.y = Math.PI / 2; gr.add(lamp);
        const cab = new THREE.Mesh(new THREE.PlaneGeometry(1, .8), glow); cab.position.set(-len / 2 - .01, 2.7, 0); cab.rotation.y = -Math.PI / 2; gr.add(cab);
      }
      return gr;
    }
    function station() {
      const m = materials(), x0 = at(17);
      // Everything at the halt sits on the top of the north stair (Y0), a little north of it: an open arch in the
      // rampart, a landing closed by a low railing, a few steps down to the platform, the line just past its edge.
      const st = new THREE.Group(); st.position.set(0, 1.64, -1.4); arch.add(st);
      const put = (geo, mat, cast) => { const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.castShadow = !!cast; st.add(mesh); return mesh; };
      put(merge([{ geo: new THREE.BoxGeometry(.8, 9.5, 3), m: M(x0 - 1.9, 3.1, 1.5), c: [.9, .86, .84] }, { geo: new THREE.BoxGeometry(.8, 9.5, 3), m: M(x0 + 1.9, 3.1, 1.5), c: [.9, .86, .84] },
        { geo: new THREE.BoxGeometry(4.6, 1.6, 3.2), m: M(x0, 6.4, 1.5), c: [.8, .76, .74] }, { geo: new THREE.BoxGeometry(3, .3, 3), m: M(x0, -.15, 1.5), c: [.62, .58, .55] }]), m.stone, true);
      const rail = [{ geo: new THREE.BoxGeometry(3.2, .08, .08), m: M(x0, 1.1, 2.75), c: [1, 1, 1] }, { geo: new THREE.BoxGeometry(3.2, .08, .08), m: M(x0, .2, 2.75), c: [1, 1, 1] }];
      for (let i = 0; i < 9; i++) rail.push({ geo: new THREE.BoxGeometry(.05, 1.15, .05), m: M(x0 - 1.5 + i * .375, .6, 2.75), c: [1, 1, 1] });
      put(merge(rail), m.iron, true);
      const PZ = -3.5, TZ = PZ - 9.8;
      put(merge([{ geo: new THREE.BoxGeometry(3, .2, .7), m: M(x0, -.1, -.35), c: [.6, .56, .52] }, { geo: new THREE.BoxGeometry(3, .2, .7), m: M(x0, -.25, -1.05), c: [.6, .56, .52] },
        { geo: new THREE.BoxGeometry(60, 1.2, 9), m: M(x0, -1, PZ - 4), c: [.55, .5, .48] }, { geo: new THREE.BoxGeometry(60, .05, .5), m: M(x0, -.38, PZ - 8.3), c: [.9, .82, .5] },
        { geo: new THREE.BoxGeometry(900, 1.2, 7), m: M(x0, -2.3, TZ), c: [.25, .22, .21] }]), m.stone, true);
      const rails = [];
      for (const s of [-.72, .72]) rails.push({ geo: new THREE.BoxGeometry(900, .14, .1), m: M(x0, -1.6, TZ + s), c: [1, 1, 1] });
      for (let i = 0; i < 120; i++) rails.push({ geo: new THREE.BoxGeometry(.25, .12, 2.2), m: M(x0 - 90 + i * 1.5, -1.7, TZ), c: [.5, .45, .4] });
      put(merge(rails), m.iron);
      // The station sign, a lamp that still burns, a bench.
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, .82), new THREE.MeshStandardMaterial({ map: signTex('ECLIPSE SIDING'), roughness: .8, emissive: 0x3a2c1a }));
      sign.position.set(x0 - 7, 1.9, PZ - 6.5); st.add(sign);
      put(merge([{ geo: new THREE.BoxGeometry(.1, 2.2, .1), m: M(x0 - 9, .7, PZ - 6.5), c: [1, 1, 1] }, { geo: new THREE.BoxGeometry(.1, 2.2, .1), m: M(x0 - 5, .7, PZ - 6.5), c: [1, 1, 1] },
        { geo: new THREE.CylinderGeometry(.06, .08, 3.6, 6), m: M(x0 + 6, 1.4, PZ - 6), c: [1, 1, 1] }, { geo: new THREE.BoxGeometry(.4, .5, .4), m: M(x0 + 6, 3.4, PZ - 6), c: [1, 1, 1] },
        { geo: new THREE.BoxGeometry(2.2, .1, .6), m: M(x0 + 3, .05, PZ - 3), c: [1, 1, 1] }, { geo: new THREE.BoxGeometry(2.2, .6, .08), m: M(x0 + 3, .4, PZ - 2.75), c: [1, 1, 1] }]), m.iron, true);
      const lampLight = new THREE.PointLight(0xffd08a, 0, 16, 1.3); lampLight.position.set(x0 + 6, 3.3, PZ - 6); st.add(lampLight); train.lamp = lampLight;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0 })); bulb.position.copy(lampLight.position); st.add(bulb);
      // The last train itself, waiting out of sight down the line until the sun is free.
      const near = new THREE.Group();
      [carriage(9, true), carriage(12), carriage(12)].forEach((c, i) => { c.position.x = -i * 12.6; near.add(c); });
      const head = new THREE.SpotLight(0xfff0c8, 0, 90, .35, .5, 1.2); head.position.set(4.6, 2.4, 0); head.target.position.set(40, 0, 0); near.add(head); near.add(head.target); near.userData.head = head;
      near.position.set(x0 + 260, -1.55, TZ); st.add(near); train.near = near;
      // Far off to the north, mountains, and along their crest the last train's lit windows and lamp, crawling:
      // seen over the rampart from the south half of the sanctum.
      const hill = new THREE.MeshBasicMaterial({ color: 0x070102, fog: false }), hills = [];
      for (let i = 0; i < 11; i++) { const h = 110 + hash(i, 3) * 50, r = 110 + hash(i, 9) * 60; hills.push({ geo: new THREE.ConeGeometry(r, h, 7), m: M(x0 - 500 + i * 100, h / 2 - 10, -430 - hash(i, 5) * 30, 0, hash(i, 7) * 3), c: [1, 1, 1] }); }
      hills.push({ geo: new THREE.BoxGeometry(900, 100, 40), m: M(x0, 36, -345), c: [1, 1, 1] });
      const range = new THREE.Mesh(merge(hills), hill); range.frustumCulled = false; arch.add(range);
      const far = new THREE.Group(), dot = new THREE.MeshBasicMaterial({ color: 0xffc070, fog: false });
      for (let i = 0; i < 14; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(3, 1.8, .3), dot); w.position.x = -i * 4.2 - (i > 2 ? 2.4 : 0); far.add(w); }
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false })); lamp.position.x = 3; far.add(lamp);
      far.position.set(x0, 88.4, -326); far.scale.setScalar(2.6); arch.add(far); train.far = far;
    }
    function trainStep(dt) {
      if (!train.near) return;
      // Far: back and forth along the ridge, slowly, until dawn; then gone (it is coming in).
      train.far.visible = gate !== 2;
      if (train.far.visible && Number.isFinite(train.farX)) train.far.position.x = at(17) + train.farX;
      else if (train.far.visible) { const p = (clock / 140) % 2, s = p < 1 ? p : 2 - p; train.far.position.x = at(17) - 260 + s * 520; train.far.scale.x = p < 1 ? 2.6 : -2.6; }
      // Near: at dawn it pulls in from the east and stands at the platform, lamp lit, doors waiting.
      train.k = gate === 2 ? Math.min(1, train.k + dt / 14) : 0;
      const e = 1 - Math.pow(1 - train.k, 3);
      train.near.position.x = at(17) + 260 - e * (260 - 12);
      light(train.near.userData.head, gate === 2 ? 30 : 0); light(train.lamp, gate === 2 ? 2.5 : 1.2 + .3 * Math.sin(clock * 9) * Math.sin(clock * 3.1));
      if (gate === 2 && train.k < 1 && frameN % 30 === 0) { const me = env.local && env.local(), v = me ? clamp01(1 - Math.hypot(train.near.position.x - me.x, train.near.position.z - me.z) / 120) : 0; if (v > .02) whoosh(160, .9, .05 * v, 0, 2, 90, 0); }
      if (train.k >= 1 && !train.whistled) { train.whistled = true; tone('sawtooth', 523, 523, 1.6, .03); tone('sawtooth', 659, 659, 1.6, .025); if (env.msg) env.msg('The last train is waiting at the platform'); }
    }

    /* ---------- models (optional: every one has a stand-in) ---------- */
    // The Shades and the Eclipsed are creatures of the shared bestiary (creatures.js): a Grinner gone black as a hole in
    // the light, and a Pale grown tall and dark that came down out of the sun.
    const HC = typeof self !== 'undefined' && self.HollowCreatures, CR = HC ? HC.create(THREE) : null;
    const LOOK = { shade: { tint: [.15, .12, .12], rough: .22 }, eclipsed: { tint: [.3, .22, .22], rough: .45, ember: 0x2a0303 } };
    let rigs = {}, loading = null;
    function load() {
      if (loading) return loading;
      if (typeof window === 'undefined') { loading = Promise.resolve(); return loading; }
      loading = (async () => {
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        let decoder = null; try { decoder = (await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder; } catch (e) { decoder = null; }
        const loader = new GLTFLoader(); if (decoder) loader.setMeshoptDecoder(decoder);
        const get = name => loader.loadAsync(stamped(new URL(`models/eclipse/${name}.glb`, SCRIPT || location.href).href)).catch(error => { console.warn(`[The Hollow] blood eclipse: ${name} model unavailable, using a stand-in:`, error); return null; });
        const q = low() ? 'low' : 'high';
        const creature = name => CR ? CR.load(name, q).catch(error => { console.warn(`[The Hollow] blood eclipse: ${name} unavailable, using a stand-in:`, error); return null; }) : null;
        const [angel, tree, shade, dark] = await Promise.all([get('angel'), get('tree2'), creature('grinner'), creature('pale')]);
        const fit = (scene, height) => { scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(scene), h = Math.max(.01, box.max.y - box.min.y); return { s: height / h, y: -box.min.y }; };
        if (shade) rigs.shade = shade;
        if (dark) rigs.eclipsed = dark;
        // Stone: one material for every statue, keeping each model's own normal map if it has one.
        const stoneOf = scene => scene.traverse(o => { if (o.isMesh) { o.castShadow = true; const src = o.material; o.material = new THREE.MeshStandardMaterial({ map: src.map || null, normalMap: src.normalMap || null, color: 0xb0a49a, roughness: .88, metalness: 0 }); } });
        if (angel) { stoneOf(angel.scene); rigs.angel = { scene: angel.scene, fit: fit(angel.scene, 2.15) }; }
        if (tree) { tree.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material = new THREE.MeshStandardMaterial({ map: o.material.map || null, color: 0x2a201b, roughness: 1, metalness: 0 }); } }); rigs.tree = { scene: tree.scene, fit: fit(tree.scene, 6.5) }; }
        for (const f of statueFigs) dressStatue(f, f.userData.pose || 0);
        for (const s of mourners) dressStatue(s.g, s.pose, true);
        for (const e of shades) dressShade(e);
        if (eclipsed) dressEclipsed(eclipsed);
        arch.traverse(o => { if (o.userData.tree) dressTree(o); });
      })().catch(error => { console.warn('[The Hollow] blood eclipse: models unavailable, using stand-ins:', error); });
      return loading;
    }
    function dressStatue(fig, pose, weeping) {
      const inner = fig.userData.inner || new THREE.Group(); if (!fig.userData.inner) { fig.add(inner); fig.userData.inner = inner; }
      inner.clear(); fig.userData.pose = pose;
      if (rigs.angel) { const s = rigs.angel.scene.clone(true); s.scale.setScalar(rigs.angel.fit.s); s.position.y = rigs.angel.fit.y * rigs.angel.fit.s; inner.add(s); }
      else { const mesh = new THREE.Mesh(figGeo || (figGeo = figureGeo()), materials().stone); mesh.castShadow = true; inner.add(mesh); }
      if (weeping) {
        // tears of red light down the face: how to tell a Mourner from the statues it stands among, if you look
        for (const s of [-1, 1]) { const tear = new THREE.Mesh(new THREE.BoxGeometry(.02, .32, .02), materials().eye); tear.position.set(s * .06, 1.72, .16); inner.add(tear); }
      }
      const [lean, turn] = POSE[pose % POSE.length]; inner.rotation.set(lean, turn, 0);
    }
    function dressTree(tree) {
      tree.userData.tree = true; tree.clear();
      if (rigs.tree) { const s = rigs.tree.scene.clone(true); s.scale.setScalar(rigs.tree.fit.s); s.position.y = rigs.tree.fit.y * rigs.tree.fit.s; tree.add(s); return; }
      const parts = [{ geo: new THREE.CylinderGeometry(.18, .38, 4.6, 7), m: M(0, 2.3, 0, .05), c: [1, 1, 1] }];
      for (let i = 0; i < 5; i++) { const a = i * 1.3, y = 2.4 + i * .5; parts.push({ geo: new THREE.CylinderGeometry(.04, .1, 2.4 - i * .25, 5), m: M(Math.cos(a) * .7, y + .5, Math.sin(a) * .7, Math.sin(a) * .9, 0, -Math.cos(a) * .9), c: [.9, .85, .82] }); }
      const mesh = new THREE.Mesh(merge(parts), materials().bark); mesh.castShadow = true; tree.add(mesh);
    }

    /* ---------- the sky, the sun and the light ---------- */
    let skyMat = null; const U = TSL && TSL.uniform ? { k: TSL.uniform(0), moon: TSL.uniform(new THREE.Vector2(-1.9, .35)), glow: TSL.uniform(0), dawn: TSL.uniform(0) } : null;
    function makeSky() {
      if (skyMat || !U || !THREE.MeshBasicNodeMaterial) return skyMat;
      const { positionLocal, vec2, vec3, float, mix, smoothstep, time, mx_noise_float, dot, normalize, cross, length, atan, sin, cos, exp, pow, abs } = TSL;
      const C = hex => { const c = colour(hex); return vec3(c.r, c.g, c.b); };
      const fall = (lo, hi, x) => float(1).sub(smoothstep(lo, hi, x));
      const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
      const d = positionLocal.normalize(), h = d.y.max(0), sun = vec3(SUN.x, SUN.y, SUN.z);
      const side = normalize(cross(vec3(0, 1, 0), sun)), up = normalize(cross(sun, side));
      const px = dot(d, side), py = dot(d, up), front = smoothstep(-.2, .5, dot(d, sun));
      const rad = length(vec2(px, py)), ang = atan(py, px);
      // Blood at the horizon, black overhead; torn cloud streaming toward the sun.
      const cloud = mx_noise_float(d.mul(vec3(2.6, 9, 2.6)).add(vec3(time.mul(.01), 0, time.mul(.006)))).add(mx_noise_float(d.mul(vec3(7, 22, 7))).mul(.45));
      let red = mix(C(0x9a1808), C(0x1c0204), pow(h, .5));
      red = mix(red, C(0x050000), smoothstep(-.1, .6, cloud).mul(.7));
      red = red.add(C(0x7a1006).mul(exp(rad.mul(-2.2))).mul(front).mul(.6));
      const night = mix(red, red.mul(.28), U.k);
      const day = mix(C(0xf2a65a), C(0x3e6aa0), pow(h, .45)), dayCloud = mix(day, C(0xffe2c0), smoothstep(.25, .8, cloud).mul(smoothstep(.02, .3, h)).mul(.55));
      const base = mix(night, dayCloud, U.dawn);
      const R = .11, disc = fall(R * .97, R * 1.03, rad).mul(front);
      const moon = fall(R * .98, R * 1.05, length(vec2(px, py).sub(U.moon.mul(R)))).mul(front).mul(float(1).sub(U.dawn));
      const sunLight = C(0xffe9c2).mul(disc.mul(2.4).add(exp(rad.sub(R).max(0).mul(-22)).mul(.5))).mul(float(1).sub(U.k.mul(.9)).max(U.dawn));
      const rays = mx_noise_float(vec3(sin(ang).mul(6), cos(ang).mul(6), time.mul(.25))).mul(.5).add(.5);
      const out = rad.sub(R).max(0);
      const ring = exp(out.mul(-60)).mul(1.8).add(exp(out.mul(-11)).mul(rays.mul(rays)).mul(1.4)).mul(smoothstep(R * .98, R * 1.01, rad));
      const drip = mx_noise_float(vec3(px.mul(80), py.mul(5).add(time.mul(.3)), 7)).sub(.2).max(0).mul(fall(-R * 2.6, -R * .6, py).mul(smoothstep(-R * 5.5, -R * 1.6, py))).mul(fall(R * .5, R * 1.5, abs(px))).mul(2.4);
      const corona = mix(C(0xff1e08), C(0xffd8b0), exp(out.mul(-90))).mul(ring.add(drip)).mul(front).mul(U.glow);
      let color = base.add(sunLight.mul(float(1).sub(moon))).add(corona.mul(float(1).sub(moon.mul(fall(R * .95, R, rad)))));
      color = mix(color, vec3(0, 0, 0), moon.mul(smoothstep(.05, .6, U.k)));
      mat.colorNode = color;
      return skyMat = mat;
    }
    function keepSky() { if (!shown) return; const s = makeSky(); if (s && env.sky) env.sky.material = s; if (env.lights && env.lights.sun) env.lights.sun.visible = true; }
    const C0 = { fogRed: colour(0x2a0503), fogBlack: colour(0x070101), fogDawn: colour(0x8a5a3c), hemiRed: colour(0xb0503a), hemiDawn: colour(0xd8b498), gndRed: colour(0x2e0d07),
      sunRed: colour(0xff4a1e), sunDawn: colour(0xffd6a0) };
    const tmpC = new THREE.Color(), sunDir = new THREE.Vector3();
    function sky(dt) {
      dawnK += ((gate === 2 ? 1 : 0) - dawnK) * Math.min(1, dt * .5);
      if (U) {
        U.k.value = k; U.dawn.value = dawnK;
        U.glow.value = .25 + 1.2 * clamp01((k - .25) / .75) + hiccupK * .8;
        const slide = 1 - k; U.moon.value.set(-1.95 * slide, .35 * slide);
      }
      const L = env.lights || {}, dark = 1 - k * .82;
      // The shadows lengthen: the light drops toward the horizon as the moon covers the sun.
      const el = .5 - .32 * k + .15 * dawnK; sunDir.set(0, el, -1).normalize();
      if (L.sun) {
        L.sun.visible = true; L.sun.position.copy(sunDir).multiplyScalar(60);
        L.sun.color.copy(tmpC.copy(C0.sunRed).lerp(C0.sunDawn, dawnK)); light(L.sun, (1.9 * dark + 1.6 * dawnK) * (1 - hiccupK * .7));
      }
      light(fill, (.55 * dark + .2 * dawnK) * (1 - hiccupK * .6));
      if (L.hemi) { L.hemi.color.copy(tmpC.copy(C0.hemiRed).lerp(C0.hemiDawn, dawnK)); L.hemi.groundColor.copy(C0.gndRed); light(L.hemi, (.6 * dark + .85 * dawnK) * (1 - hiccupK * .5)); }
      if (scene.fog) {
        scene.fog.color.copy(tmpC.copy(C0.fogRed).lerp(C0.fogBlack, k).lerp(C0.fogDawn, dawnK));
        if ('density' in scene.fog) scene.fog.density = (.016 + .02 * k) * (1 - dawnK * .5);
      }
    }

    /* ---------- the creatures ---------- */
    function viewersOf(targets) { return targets.filter(t => !t.hidden).map(t => ({ x: t.x, z: t.z, yaw: t.yaw, torch: t.torch, hidden: t.hidden })); }
    function noise(x, z, r) { heard.push({ x, z, r }); }
    // Where light falls: the lanterns still burning, the foot of a turned mirror, and everywhere at dawn.
    function lit(x, z) {
      if (gate === 2) return true;
      for (const l of lanternList) if (l.on && Math.hypot(l.x - x, l.z - z) < SIGHT.lanternReach) return true;
      for (const r of MIRRORS) if (turned[r.id] && Math.hypot(r.x - x, r.z - z) < SIGHT.beam / 2) return true;
      return false;
    }
    const nearestTarget = (p, targets) => { let best = null, bd = Infinity; for (const t of targets) { if (t.hidden) continue; const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = t; } } return [best, bd]; };
    function stepToward(e, goal, speed, dt, radius, fields) {
      const key = cellOf(goal.x) + cellOf(goal.z) * N; let f = fields && fields.get(key); if (!f) { f = field(g, cellOf(goal.x), cellOf(goal.z)); if (fields) fields.set(key, f); }
      const step = downhill(g, f, e.pos.x, e.pos.z, goal), dx = step.x - e.pos.x, dz = step.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < .01) return 0;
      const s = Math.min(d, speed * dt), was = { x: e.pos.x, z: e.pos.z };
      e.pos.x += dx / d * s; e.pos.z += dz / d * s; resolve(g, e.pos, radius, treeCircles);
      e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 5));
      return Math.hypot(e.pos.x - was.x, e.pos.z - was.z);
    }
    const treeCircles = TREES.map(t => ({ x: t.x, z: t.z, r: t.r }));
    const staticCircles = [...treeCircles, ...STATUES.map(s => ({ x: s.x, z: s.z, r: .45 })), ...MIRRORS.map(r => ({ x: r.x, z: r.z, r: .8 })),
      ...LANTERNS.map(l => ({ x: l.x, z: l.z, r: .12 })), { x: at(6), z: at(7) + .6, r: .6 }];

    // The Mourners: stone that weeps and moves only when no one is looking.
    function spawnMourner(p, id) {
      const fig = new THREE.Group(); group.add(fig);
      const head = new THREE.Object3D(); head.position.set(0, MOURNER.head, .12); fig.add(head); fig.userData.head = head; fig.userData.headHeight = MOURNER.head;
      const s = { id: id || nextId++, kind: 'shrieker', voiceKind: 'shrieker', type: 'mourner', eclipse: true, ossuary: true, g: fig,
        stats: { name: MOURNER.name, damage: MOURNER.damage, head: MOURNER.head, radius: MOURNER.radius, height: MOURNER.height },
        deathLine: 'The Mourner wept over you until your light went out.',
        pos: new THREE.Vector3(p.x, 0, p.z), yaw: rand(0, 6.3), pose: Math.random() * POSES | 0, crumbled: 0, attackN: 0, seenAttack: 0, cool: 0,
        seen: true, wasSeen: true, moved: 0, tx: p.x, tz: p.z, tyaw: 0, dead: false };
      dressStatue(fig, s.pose, true); mourners.push(s); return s;
    }
    function addMourner(viewers) {
      const free = PLINTHS.filter(p => !observed(g, p, viewers, lit, stage === 3) && viewers.every(v => Math.hypot(v.x - p.x, v.z - p.z) > 14) && !solid(g, cellOf(p.x), cellOf(p.z)));
      if (!free.length) return null;
      const p = free[Math.random() * free.length | 0];
      return spawnMourner({ x: p.x + rand(-.5, .5), z: p.z + rand(-.5, .5) });
    }
    function updateMourners(dt, targets, skip) {
      const viewers = viewersOf(targets), dark = stage === 3, fields = new Map(), speed = (stage >= 2 ? MOURNER.fast : MOURNER.speed) * rush;
      for (const s of mourners) {
        s.cool = Math.max(0, s.cool - dt);
        if (s.crumbled > 0) { if (gate !== 2) s.crumbled = Math.max(0, s.crumbled - dt); continue; }
        const seen = observed(g, s.pos, viewers, lit, dark); s.seen = seen;
        if (seen) { s.wasSeen = true; continue; }
        // Put behind someone: it stands there a few breaths first, so they can hear it and turn.
        if (s.lurkT > 0) { s.lurkT -= dt; continue; }
        const [best, bd] = nearestTarget(s.pos, targets); if (!best) continue;
        if (s.wasSeen) { s.wasSeen = false; s.pose = (s.pose + 1 + (Math.random() * (POSES - 1) | 0)) % POSES; }
        if (bd < MOURNER.reach) { if (s.cool <= 0) { s.cool = MOURNER.cooldown; s.attackN++; s.yaw = Math.atan2(best.x - s.pos.x, best.z - s.pos.z); } continue; }
        const moved = stepToward(s, best, skip ? skip / Math.max(dt, 1e-3) : speed, dt, MOURNER.radius, fields);
        for (const o of mourners) if (o !== s && Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z) < .7) resolve(g, s.pos, MOURNER.radius, [{ x: o.pos.x, z: o.pos.z, r: .3 }]);
        s.yaw = Math.atan2(best.x - s.pos.x, best.z - s.pos.z); s.moved += moved;
      }
    }

    // A Mourner behind you: now and then one of the far statues is simply there, a few metres behind a survivor's back,
    // face turned to them. Stone grinds close behind. It waits a few breaths, then does what Mourners do when unwatched.
    function behindYou(dt, targets, force) {
      if (!CAI) return false;
      if (!force) {
        creepT -= dt;
        if (creepT > 0 || gate === 2 || stage < 1 || (env.scareAuto && !env.scareAuto())) return false;
      }
      const live = targets.filter(t => !t.hidden), viewers = viewersOf(targets), t = live[Math.random() * live.length | 0];
      if (!t || (!force && mourners.some(s => s.crumbled <= 0 && Math.hypot(s.pos.x - t.x, s.pos.z - t.z) < 10))) { creepT = 8; return false; }
      const pick = mourners.filter(s => s.crumbled <= 0 && !s.seen && Math.hypot(s.pos.x - t.x, s.pos.z - t.z) > 12);
      const s = pick[Math.random() * pick.length | 0] || (force ? addMourner(viewers) : null);
      if (!s) { creepT = 8; return false; }
      for (const [x, z] of CAI.behindSpots(t.x, t.z, t.yaw || 0, frameN + behindN)) {
        const p = { x, z }; resolve(g, p, MOURNER.radius, staticCircles);
        if (solid(g, cellOf(p.x), cellOf(p.z)) || Math.hypot(p.x - t.x, p.z - t.z) < 4.5 || !CAI.inPlainSight(sees, t.x, t.z, p.x, p.z, .7)) continue;
        if (observed(g, p, viewers, lit, stage === 3) || viewers.some(v => !CAI.outOfView(v.x, v.z, v.yaw, p.x, p.z))) continue;
        s.pos.x = s.tx = p.x; s.pos.z = s.tz = p.z; s.yaw = s.tyaw = Math.atan2(t.x - p.x, t.z - p.z);
        s.wasSeen = true; s.lurkT = rand(3.5, 5); s.moved = 0; behindN++;
        creepT = rand(70, 120);
        if (t.local) { scrape(s); if (env.caption) env.caption('[Stone grinding, close behind you.]'); }
        return true;
      }
      creepT = 6; return false;
    }

    // The Shades: shadows that stand up where the light has gone. They see, they hear, and light burns them.
    function standInShade() {
      const parts = [{ geo: new THREE.CapsuleGeometry(.22, 1.2, 4, 10), m: M(0, 1.3, 0, .2), c: [1, 1, 1] }, { geo: new THREE.SphereGeometry(.17, 12, 10), m: M(0, 2.05, .2, 0, 0, 0, 1, 1.2, 1.1), c: [1, 1, 1] }];
      for (const s of [-1, 1]) { parts.push({ geo: new THREE.CapsuleGeometry(.05, 1.3, 4, 8), m: M(s * .3, 1.35, .2, .35, 0, s * .1), c: [1, 1, 1] }, { geo: new THREE.CapsuleGeometry(.07, .9, 4, 8), m: M(s * .13, .5, 0), c: [1, 1, 1] }); }
      const gr = new THREE.Group(), mesh = new THREE.Mesh(merge(parts), materials().shade); mesh.castShadow = true; gr.add(mesh); return gr;
    }
    function dressShade(e) {
      e.inner.clear(); e.eyes.clear(); e.mixer = null; e.actions = {}; e.headBone = null; e.current = null; e.cr = null; e.rig = null;
      // (dressed again: the head marker and the eyes come back to the body first)
      const head = e.g.userData.head;
      if (head.parent !== e.g) { e.g.add(head); head.position.set(0, SHADE.head, .15); head.quaternion.identity(); head.scale.setScalar(1); }
      if (e.eyes.parent !== e.g) e.g.add(e.eyes);
      e.eyes.position.set(0, 0, 0);
      // two coals for eyes, in front of whatever face it has
      const coal = () => new THREE.Mesh(eyeGeo || (eyeGeo = new THREE.SphereGeometry(.035, 6, 5)), materials().eye);
      const R = rigs.shade;
      if (R && CR) {
        const b = CR.body(R);
        CR.paint(b, LOOK.shade, 'blood:shade');
        e.inner.add(b.model); e.inner.scale.setScalar(SHADE.height / R.src);
        Object.assign(e, { cr: b, rig: R, mixer: b.mixer, actions: b.actions, headBone: b.headBone });
        // The head marker rides on its head bone (its eyeshine and the death camera find the face); the coals sit in
        // the Grinner's eye pits and move with it.
        const half = CR.anchor(b, e.g, head, SHADE_EYES.at);
        if (half > 0) { head.add(e.eyes); for (const s of [-1, 1]) { const c = coal(); c.position.set(s * half, SHADE_EYES.at[1], SHADE_EYES.at[2]); c.scale.setScalar(.7); e.eyes.add(c); } }
        play(e, e.state === 'down' ? 'death' : 'idle', e.state === 'down');
        if (e.state !== 'down') e.mixer.update(rand(0, 2));
      } else { e.inner.scale.setScalar(1); e.inner.add(standInShade()); }
      if (!e.eyes.children.length) for (const s of [-1, 1]) { const c = coal(); c.position.set(s * .07, SHADE.head + .02, .2); e.eyes.add(c); }
    }
    function play(e, name, once) {
      const a = e.actions[name]; if (!a || e.current === name) return;
      const prev = e.current && e.actions[e.current];
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play();
      if (prev) a.crossFadeFrom(prev, .25, false);
      e.current = name;
    }
    function spawnShade(x, z, id) {
      const gr = new THREE.Group(), inner = new THREE.Group(), eyes = new THREE.Group(); gr.add(inner); gr.add(eyes); group.add(gr);
      const head = new THREE.Object3D(); head.position.set(0, SHADE.head, .15); gr.add(head); gr.userData.head = head; gr.userData.headHeight = SHADE.head;
      const e = { id: id || nextId++, kind: 'warden', voiceKind: 'warden', type: 'shade', eclipse: true, ossuary: true, g: gr, inner, eyes,
        stats: { name: SHADE.name, damage: SHADE.damage, head: SHADE.head, radius: SHADE.radius, height: SHADE.height },
        deathLine: 'A Shade pulled you down into the long shadows.',
        pos: new THREE.Vector3(x, 0, z), yaw: rand(0, 6.3), hp: SHADE.hp, state: 'rise', t: 0, goal: null, seenAt: null, attackN: 0, seenAttack: 0, cool: 0,
        voiceT: rand(2, 6), tx: x, tz: z, tyaw: 0, hitAt: -9, burnT: 0, dead: false, mixer: null, actions: {}, current: null };
      dressShade(e); shades.push(e); return e;
    }
    function addShade(viewers, near) {
      const free = WELLS.filter(w => !solid(g, cellOf(w.x), cellOf(w.z)) && !lit(w.x, w.z) && !observed(g, w, viewers, lit, stage === 3) && viewers.every(v => Math.hypot(v.x - w.x, v.z - w.z) > 14));
      if (!free.length) return null;
      // most of them near the survivors (or the place given), some anywhere
      const ref = near || viewers[Math.random() * viewers.length | 0];
      const pool = ref && Math.random() < .7 ? free.slice().sort((a, b) => Math.hypot(a.x - ref.x, a.z - ref.z) - Math.hypot(b.x - ref.x, b.z - ref.z)).slice(0, 4) : free;
      const w = pool[Math.random() * pool.length | 0];
      return spawnShade(w.x + rand(-.6, .6), w.z + rand(-.6, .6));
    }
    function shadeSees(e, t) {
      const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z);
      return !t.hidden && d < (t.torch ? SHADE.vision : SHADE.vision * .55) && clear(g, e.pos.x, e.pos.z, t.x, t.z);
    }
    function updateShade(e, dt, targets, fields) {
      e.t += dt; e.cool = Math.max(0, e.cool - dt); e.voiceT -= dt; e.burnT = Math.max(0, e.burnT - dt);
      if (e.state === 'down') return;
      if (e.state === 'rise') { if (e.t > 1.8) { e.state = 'roam'; e.t = 0; } return; }
      // Light burns them: they take it and back out of it.
      if (lit(e.pos.x, e.pos.z)) {
        e.hp -= SHADE.burn * (gate === 2 ? 4 : 1) * dt; e.burnT = .5;
        if (e.hp <= 0) { kill(e); return; }
        let best = null, bd = Infinity;
        for (const l of lanternList) if (l.on) { const d = Math.hypot(l.x - e.pos.x, l.z - e.pos.z); if (d < bd) { bd = d; best = l; } }
        if (best && gate !== 2) { const dx = e.pos.x - best.x, dz = e.pos.z - best.z, d = Math.max(.01, Math.hypot(dx, dz)); e.pos.x += dx / d * SHADE.hunt * dt; e.pos.z += dz / d * SHADE.hunt * dt; resolve(g, e.pos, SHADE.radius, treeCircles); }
        if (e.state !== 'burn') { e.state = 'burn'; e.t = 0; if (env.voice) env.voice('warden', 'scream', e.pos.x, 2, e.pos.z, .7); }
        return;
      }
      if (e.state === 'burn') { e.state = 'search'; e.t = 0; }
      // Sight first, then sound.
      let seen = null, sd = Infinity;
      for (const t of targets) if (shadeSees(e, t)) { const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z); if (d < sd) { sd = d; seen = t; } }
      if (seen) { if (e.state !== 'hunt' && e.state !== 'attack') { e.state = 'hunt'; e.t = 0; if (env.voice) env.voice('warden', 'scream', e.pos.x, 2.2, e.pos.z, .9); } e.seenAt = { x: seen.x, z: seen.z }; }
      else if (heard.length && e.state !== 'attack') {
        const f = field(g, cellOf(e.pos.x), cellOf(e.pos.z)); let best = null;
        for (const n of heard) { const d = pathMetres(f, n.x, n.z); if (d <= n.r * (SHADE.hearing / 6) && (!best || d < best.d)) best = { n, d }; }
        if (best) { e.seenAt = { x: best.n.x, z: best.n.z }; if (e.state === 'roam') { e.state = 'search'; e.t = 0; } }
      }
      if (seen && sd < SHADE.reach && e.cool <= 0 && e.state !== 'attack') { e.state = 'attack'; e.t = 0; e.struck = false; e.yaw = Math.atan2(seen.x - e.pos.x, seen.z - e.pos.z); if (env.voice) env.voice('warden', 'attack', e.pos.x, 2.2, e.pos.z, 1); }
      if (e.state === 'attack') {
        if (!e.struck && e.t > .5) { e.struck = true; e.attackN++; }
        if (e.t > 1.1) { e.state = seen ? 'hunt' : 'search'; e.t = 0; e.cool = SHADE.cooldown; }
        return;
      }
      // Caught in a torch: a hunting Shade stands stock still, face to the light, then comes on in a lurch.
      if (CAI) {
        const looked = e.state === 'hunt' && seen && sd > 6 && targets.some(t => !t.hidden && t.torch && CAI.looking(t.x, t.z, t.yaw || 0, true, e.pos.x, e.pos.z) && clear(g, t.x, t.z, e.pos.x, e.pos.z));
        e.caught = CAI.caughtStep(e.caught, looked, dt);
        e.still = e.caught.still;
        if (e.still) { e.yaw = angle(e.yaw, Math.atan2(seen.x - e.pos.x, seen.z - e.pos.z), Math.min(1, dt * 8)); return; }
      }
      let goal = null, speed = SHADE.walk * rush;
      if ((e.state === 'hunt' || e.state === 'search') && e.seenAt) {
        goal = e.seenAt; speed = (e.state === 'hunt' ? SHADE.hunt * (stage === 3 ? 1.12 : 1) : SHADE.hunt * .7) * rush;
        if (!seen && Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z) < 1) { e.state = 'roam'; e.t = 0; e.seenAt = null; e.goal = null; return; }
        if (!seen && e.state === 'hunt') e.state = 'search';
      } else {
        if (!e.goal || Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z) < 1) {
          // Roam toward the survivors more often than not, through the dark.
          const [t] = nearestTarget(e.pos, targets);
          let cx, cz, tries = 0;
          do { const base = t && Math.random() < .6 ? t : null; cx = base ? cellOf(base.x) + (Math.random() * 13 | 0) - 6 : 1 + (Math.random() * (N - 2) | 0); cz = base ? cellOf(base.z) + (Math.random() * 13 | 0) - 6 : 1 + (Math.random() * (N - 2) | 0); tries++; }
          while ((solid(g, cx, cz) || lit(at(cx), at(cz))) && tries < 30);
          if (solid(g, cx, cz)) return;
          e.goal = { x: at(cx), z: at(cz) };
        }
        goal = e.goal;
      }
      // They will not step into the light: they wait at its edge.
      const was = { x: e.pos.x, z: e.pos.z };
      if (e.caught && e.caught.lurch > 0) speed *= CAI.CAUGHT.speed;
      stepToward(e, goal, speed, dt, SHADE.radius, fields);
      if (lit(e.pos.x, e.pos.z)) { e.pos.x = was.x; e.pos.z = was.z; if (e.state === 'roam') e.goal = null; }
      for (const o of shades) if (o !== e && o.state !== 'down' && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < .75) resolve(g, e.pos, SHADE.radius, [{ x: o.pos.x, z: o.pos.z, r: .35 }]);
      if (e.voiceT <= 0 && env.voice) { e.voiceT = rand(5, 10); env.voice('warden', e.state === 'roam' ? 'moan' : 'growl', e.pos.x, 2.1, e.pos.z, .6); }
    }
    function kill(e) {
      e.state = 'down'; e.t = 0; e.hp = 0; e.dead = true;
      if (env.voice) env.voice('warden', 'death', e.pos.x, 2, e.pos.z, .9);
      return true;
    }

    // The Eclipsed: what came down out of the black sun. It floats, it does not stop, and it only falls for a while.
    function standInEclipsed() {
      const prof = [[.9, 0], [.8, .4], [.55, 1.6], [.45, 2.4], [.3, 2.8], [.05, 3.1]].map(([r, y]) => new THREE.Vector2(r, y));
      const parts = [{ geo: new THREE.LatheGeometry(prof, 20), m: M(), c: [1, 1, 1] }, { geo: new THREE.SphereGeometry(.26, 12, 10), m: M(0, 2.95, .12, 0, 0, 0, 1, 1.15, 1), c: [1, 1, 1] }];
      for (const s of [-1, 1]) parts.push({ geo: new THREE.CapsuleGeometry(.08, 1.6, 4, 8), m: M(s * .55, 2, .35, -.7, 0, s * .4), c: [1, 1, 1] });
      const gr = new THREE.Group(), mesh = new THREE.Mesh(merge(parts), materials().dark); mesh.castShadow = true; gr.add(mesh); return gr;
    }
    function dressEclipsed(e) {
      e.body.clear(); e.mixer = null; e.actions = {}; e.headBone = null; e.current = null; e.cr = null; e.rig = null;
      const R = rigs.eclipsed;
      let headY = ECLIPSED.head;
      if (R && CR) {
        // A Pale, grown to three and a half metres and gone dark, the embers of the sun still in its skin.
        const b = CR.body(R);
        CR.paint(b, LOOK.eclipsed, 'blood:eclipsed');
        b.model.scale.setScalar(ECLIPSED.height / R.src); e.body.add(b.model);
        Object.assign(e, { cr: b, rig: R, mixer: b.mixer, actions: b.actions, headBone: b.headBone });
        if (b.headBone) { b.model.updateMatrixWorld(true); headY = b.model.worldToLocal(b.headBone.getWorldPosition(new THREE.Vector3())).y * b.model.scale.y + .12; }
        play(e, e.state === 'down' ? 'death' : 'idle2', e.state === 'down');
      } else e.body.add(standInEclipsed());
      // its halo and glow sit behind whichever head it has
      e.halo.position.y = e.disc.position.y = headY + .1; e.glow.position.y = headY;
    }
    function spawnEclipsed(x, z, id) {
      const gr = new THREE.Group(), inner = new THREE.Group(), body = new THREE.Group(); gr.add(inner); inner.add(body); group.add(gr);
      // its halo: a black sun with a burning rim behind its head
      const halo = new THREE.Mesh(new THREE.RingGeometry(.75, 1.05, 40), materials().halo); halo.position.set(0, ECLIPSED.head + .1, -.45); inner.add(halo);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(.76, 40), new THREE.MeshBasicMaterial({ color: 0x000000 })); disc.position.set(0, ECLIPSED.head + .1, -.46); inner.add(disc);
      const glow = new THREE.PointLight(0xff2a10, 0, 9, 1.6); glow.position.set(0, ECLIPSED.head, -.6); inner.add(glow);
      const head = new THREE.Object3D(); head.position.set(0, ECLIPSED.head, .2); gr.add(head); gr.userData.head = head; gr.userData.headHeight = ECLIPSED.head;
      const e = { id: id || nextId++, kind: 'warden', voiceKind: 'warden', type: 'eclipsed', eclipse: true, ossuary: true, g: gr, inner, body, halo, disc, glow,
        stats: { name: ECLIPSED.name, damage: ECLIPSED.damage, head: ECLIPSED.head, radius: ECLIPSED.radius, height: ECLIPSED.height },
        deathLine: 'The Eclipsed put out your light.',
        pos: new THREE.Vector3(x, 0, z), yaw: Math.PI, hp: ECLIPSED.hp, state: 'descend', t: 0, attackN: 0, seenAttack: 0, cool: 2, voiceT: 3,
        tx: x, tz: z, tyaw: 0, hitAt: -9, dead: false };
      dressEclipsed(e); eclipsed = e; return e;
    }
    function updateEclipsed(dt, targets, fields) {
      const e = eclipsed; if (!e) return;
      e.t += dt; e.cool = Math.max(0, e.cool - dt); e.voiceT -= dt;
      if (gate === 2 && e.state !== 'gone') { e.state = 'gone'; e.t = 0; e.dead = true; if (env.voice) env.voice('warden', 'death', e.pos.x, 3, e.pos.z, 1); return; }
      if (e.state === 'gone') return;
      if (e.state === 'descend') { if (e.t > 5) { e.state = 'hunt'; e.t = 0; } return; }
      if (e.state === 'down') { if (e.t > ECLIPSED.down) { e.state = 'rise'; e.t = 0; e.hp = ECLIPSED.hp; e.dead = false; if (env.voice) env.voice('warden', 'wake', e.pos.x, 3, e.pos.z, 1); } return; }
      if (e.state === 'rise') { if (e.t > 2.5) { e.state = 'hunt'; e.t = 0; } return; }
      const [best, bd] = nearestTarget(e.pos, targets); if (!best) return;
      if (e.state === 'attack') {
        if (!e.struck && e.t > .7) { e.struck = true; e.attackN++; }
        if (e.t > 1.6) { e.state = 'hunt'; e.t = 0; e.cool = ECLIPSED.cooldown; }
        return;
      }
      if (bd < ECLIPSED.reach && e.cool <= 0) { e.state = 'attack'; e.t = 0; e.struck = false; e.yaw = Math.atan2(best.x - e.pos.x, best.z - e.pos.z); if (env.voice) env.voice('warden', 'attack', e.pos.x, 3, e.pos.z, 1); return; }
      stepToward(e, best, e.hp < ECLIPSED.hp / 2 ? ECLIPSED.rage : ECLIPSED.speed, dt, ECLIPSED.radius, fields);
      e.yaw = angle(e.yaw, Math.atan2(best.x - e.pos.x, best.z - e.pos.z), Math.min(1, dt * 4));
      if (e.voiceT <= 0 && env.voice) { e.voiceT = rand(4, 8); env.voice('warden', Math.random() < .5 ? 'howl' : 'growl', e.pos.x, 3, e.pos.z, 1); }
    }

    /* ---------- sound ---------- */
    const audio = () => env.audio && env.audio();
    function tone(type, f0, f1, dur, peak, delay = 0, pan = 0) {
      const a = audio(); if (!a) return;
      const n = a.ac.currentTime + delay, o = a.ac.createOscillator(), gn = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      o.type = type; o.frequency.setValueAtTime(f0, n); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + dur);
      gn.gain.setValueAtTime(.0001, n); gn.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), n + Math.min(.06, dur / 4)); gn.gain.exponentialRampToValueAtTime(.0001, n + dur);
      o.connect(gn); if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(a.out); } else gn.connect(a.out);
      o.start(n); o.stop(n + dur + .05);
    }
    function whoosh(freq, dur, peak, delay = 0, q = 1, to = freq, pan = 0) {
      const a = audio(); if (!a || !a.noise) return;
      const n = a.ac.currentTime + delay, s = a.ac.createBufferSource(), f = a.ac.createBiquadFilter(), gn = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      s.buffer = a.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, n); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), n + dur);
      gn.gain.setValueAtTime(.0001, n); gn.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), n + dur * .15); gn.gain.exponentialRampToValueAtTime(.0001, n + dur);
      s.connect(f); f.connect(gn); if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(a.out); } else gn.connect(a.out);
      s.start(n); s.stop(n + dur + .05);
    }
    const bell = (delay, v) => { for (const [f, kk] of [[73.4, 1], [146.5, .5], [196, .3], [293, .16]]) tone('sine', f, f * .993, 6, v * kk, delay); };
    function place(x, z, range) {
      const me = env.local && env.local(); if (!me) return [0, 0];
      const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), yaw = me.yaw || 0;
      return [clamp01(1 - d / range) * (clear(g, me.x, me.z, x, z) ? 1 : .45), d > .1 ? (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d : 0];
    }
    let drone = null;
    function startDrone() {
      const a = audio(); if (!a || drone) return;
      const gn = a.ac.createGain(), f = a.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320; gn.gain.value = .0001;
      gn.gain.linearRampToValueAtTime(.04, a.ac.currentTime + 6); f.connect(gn); gn.connect(a.out);
      const voices = [36.7, 55, 73.4, 77.8].map((hz, i) => { const o = a.ac.createOscillator(), l = a.ac.createOscillator(), d = a.ac.createGain(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = hz; l.frequency.value = .04 + i * .025; d.gain.value = hz * .012; l.connect(d); d.connect(o.frequency); o.connect(f); o.start(); l.start(); return [o, l]; });
      drone = { g: gn, f, voices, ac: a.ac };
    }
    function stopSound() {
      if (!drone) return;
      const n = drone.ac.currentTime; drone.g.gain.cancelScheduledValues(n); drone.g.gain.setValueAtTime(drone.g.gain.value, n); drone.g.gain.linearRampToValueAtTime(0, n + .4);
      for (const nodes of drone.voices) for (const node of nodes) try { node.stop(n + .5); } catch (e) { /* stopped */ }
      drone = null;
    }
    function soundscape(dt) {
      if (drone) { drone.f.frequency.value = 320 - 200 * k + 900 * dawnK; drone.g.gain.value = Math.max(.0001, .04 * (1 - dawnK * .8)); }
      // A heartbeat under everything, quicker as the moon closes.
      beatT -= dt;
      if (beatT <= 0 && gate !== 2) { beatT = 1.5 - .8 * k; const v = .012 + .05 * clamp01((k - .3) / .7); tone('sine', 52, 38, .22, v); tone('sine', 48, 34, .2, v * .7, .26); }
      ambientT -= dt; if (ambientT > 0) return;
      ambientT = rand(3, 8);
      const me = env.local && env.local(); if (!me) return;
      const pick = Math.random(), pan = rand(-1, 1);
      if (pick < .35) whoosh(rand(300, 700), rand(2, 4), .02, 0, 1.4, rand(120, 300), pan);         // wind through the ruins
      else if (pick < .55) tone('triangle', rand(600, 900), rand(400, 600), 1.6, .008, 0, pan);       // a far choir note
      else if (pick < .7) whoosh(120, 1.2, .02, 0, 2, 60, pan);                                     // stone settling
      else if (pick < .8 && env.voice) env.voice('shrieker', 'whisper', me.x + rand(-7, 7), 1.6, me.z + rand(-7, 7), .5);
    }
    function scrape(s) {
      const [v, pan] = place(s.pos.x, s.pos.z, 22); if (v < .04) return;
      whoosh(rand(240, 400), rand(.25, .5), .09 * v, 0, 4, rand(140, 220), pan);
    }

    /* ---------- the eclipse and the objectives ---------- */
    // Apply a stage: the carved walls for it and the gate, in the grid every system reads.
    function setStage(s, quiet) {
      const was = stage; stage = s;
      for (const c of SHIFTS) g[c.cz][c.cx] = shiftSolid(c.mark, s) ? 1 : 0;
      g[GATE.cz][GATE.cx] = gate === 2 ? 0 : 1;
      for (const l of lanternList) l.on = lanternOn(l);
      if (env.gridChanged) env.gridChanged();
      if (quiet || s === was) return;
      announceStage(s);
    }
    const lanternOn = l => gate === 2 || (stage < l.out && !(l.out === 9 && gate === 1) && !(stage === 3 && l.out !== 9));
    function announceStage(s) {
      if (s === 4) return;
      const lines = [null, ['THE SHADOWS LENGTHEN', 'The lanterns are failing. Shades walk where the light dies.'],
        ['THE WORLD TURNS', 'The carved walls are moving. Time is slipping.'],
        ['TOTALITY', gate === 1 ? 'Hold the altar. The Eclipsed is coming down.' : 'The Eclipsed is coming down. Burn the moon off the sun.']];
      const l = lines[s]; if (!l) return;
      if (env.banner) env.banner(l[0], { tone: 'danger', kicker: l[1], duration: 3.8 });
      bell(0, .14); bell(2.2, .1); if (env.shake) env.shake(.45);
      tone('sawtooth', 46, 34, 3, .04); whoosh(140, 3, .05, 0, .7, 50);
    }
    function turnMirror(i) {
      if (turned[i] || !MIRRORS[i]) return false;
      if (!engaged[i]) { engaged[i] = true; noise(MIRRORS[i].x, MIRRORS[i].z, NOISE.mirror); if (env.msg) env.msg(`Turning ${MIRRORS[i].name}: stay with it`); }
      return true;
    }
    function announceMirror(i) {
      const n = turned.filter(Boolean).length, r = MIRRORS[i];
      bell(0, .1); tone('sine', 392, 392, 2.4, .03); tone('sine', 587, 587, 2.4, .02, .15); if (env.shake) env.shake(.25);
      if (env.banner) env.banner(n === 3 ? 'ALL THREE SUN MIRRORS' : `SUN MIRROR ${n} OF 3`, { tone: 'objective', kicker: n === 3 ? 'Light the lens at the Sun Altar, north' : `${r.name[0].toUpperCase()}${r.name.slice(1)} throws its light. The moon slows.`, duration: 3.4 });
      if (env.voice) env.voice('warden', 'howl', r.x, 2, r.z + 18, 1);
    }
    function startBurn() {
      if (gate !== 0 || turned.some(t => !t)) return false;
      gate = 1; burn = 0;
      for (const l of lanternList) l.on = lanternOn(l);
      noise(ALTAR.x, ALTAR.z, NOISE.gate);
      announceBurn();
      return true;
    }
    function announceBurn() {
      if (env.banner) env.banner('THE LENS IS BURNING', { tone: 'danger', kicker: `Stay on the altar · together it burns faster`, duration: 3.8 });
      tone('sawtooth', 65, 98, 3, .04); whoosh(300, 3, .06, 0, .7, 1200); if (env.shake) env.shake(.4); if (env.flash) env.flash();
    }
    function freeSun() {
      gate = 2; burn = 1; turned = [true, true, true]; turning = [1, 1, 1];
      setStage(4, true);
      for (const e of shades) if (e.state !== 'down') { e.state = 'burn'; e.t = 0; }
      for (const s of mourners) s.crumbled = 1;
      if (env.debris) for (const s of mourners) env.debris(s.pos.x, 1, s.pos.z);
      announceDawn();
    }
    function announceDawn() {
      if (env.banner) env.banner('THE SUN IS FREE', { tone: 'objective', kicker: 'The Sun Gate is open · north', duration: 4 });
      if (env.flash) env.flash(); if (env.shake) env.shake(.6);
      for (const [f, d] of [[261.6, 0], [329.6, .1], [392, .2], [523.3, .35]]) tone('sine', f, f, 5, .035, d);
      bell(0, .16);
    }

    /* ---------- every frame ---------- */
    let rush = 1; // creature pace from the game (a Blood Moon speeds them up)
    function update(dt, ctx) {
      if (!shown) return;
      clock += dt; frameN++; solidCache = null;
      const targets = ctx.targets || [];
      lastTargets = targets; authoritative = ctx.authoritative !== false; players = ctx.players || 1;
      rush = Number.isFinite(ctx.pace) && ctx.pace > 0 ? ctx.pace : 1; // a Blood Moon's pace (game.js)
      startDrone();
      if (authoritative) {
        noiseT -= dt;
        for (const t of targets) {
          const key = t.id || (t.local ? 'me' : 'x'), shots = t.shots || 0, was = shotSeen.has(key) ? shotSeen.get(key) : shots;
          if (shots > was) noise(t.x, t.z, NOISE.shot);
          shotSeen.set(key, shots);
          if (noiseT <= 0) { const r = noiseOf(t); if (r > 0) noise(t.x, t.z, r); }
        }
        if (noiseT <= 0) noiseT = .25;
        const live = targets.filter(t => !t.hidden);
        // The moon moves on.
        const turnedN = turned.filter(Boolean).length;
        k = clamp01(k + eclipseRate(turnedN, gate === 1, gate === 2) * dt);
        // The mirrors turn while someone stays with them.
        for (let i = 0; i < 3; i++) if (engaged[i] && !turned[i]) {
          const r = MIRRORS[i], near = live.filter(t => Math.hypot(t.x - r.x, t.z - r.z) < TURN_REACH).length;
          turning[i] = Math.min(1, turning[i] + turnRate(near) * dt);
          if (near && Math.floor(turning[i] * 6) !== Math.floor((turning[i] - turnRate(near) * dt) * 6)) noise(r.x, r.z, NOISE.mirror);
          if (turning[i] >= 1) { turned[i] = true; engaged[i] = false; for (const l of lanternList) l.on = lanternOn(l); announceMirror(i); const vs = viewersOf(targets); addMourner(vs); addShade(vs, r); }
        }
        // The lens burns while survivors hold the altar.
        if (gate === 1) {
          const on = live.filter(onDais).length;
          burn = Math.min(1, burn + burnRate(on, stage === 3) * dt);
          if (Math.floor(burn * 10) !== Math.floor((burn - burnRate(on, stage === 3) * dt) * 10)) noise(ALTAR.x, ALTAR.z, 60);
          if (burn >= 1) freeSun();
        }
        const s = stageOf(k, gate === 2); if (s !== stage) setStage(s);
        // Near totality the world hiccups: time skips, the moon jumps, and the Mourners are suddenly closer.
        let skip = 0;
        if ((stage === 2 || stage === 3) && gate !== 2) {
          hiccupT -= dt;
          if (hiccupT <= 0) { hiccupT = rand(18, 30); hiccupN++; k = clamp01(k + .012); skip = MOURNER.skip; }
        }
        // The Eclipsed comes down at totality, or when the lens is half burnt, whichever is first.
        if (!eclipsed && gate !== 2 && (stage === 3 || (gate === 1 && burn >= .5))) {
          const [t] = nearestTarget({ x: ALTAR.x, z: ALTAR.z }, live), p = t ? { x: t.x + rand(-6, 6), z: t.z - 8 } : { x: ALTAR.x, z: ALTAR.z + 8 };
          resolve(g, p, ECLIPSED.radius); spawnEclipsed(p.x, p.z);
          if (env.banner) env.banner('THE ECLIPSED', { tone: 'danger', kicker: 'It came down out of the black sun', duration: 3 });
        }
        const fields = new Map();
        for (const e of shades) updateShade(e, dt, targets, fields);
        updateEclipsed(dt, targets, fields);
        heard.length = 0;
        updateMourners(dt, targets, 0);
        if (skip) updateMourners(1, targets, skip);
        behindYou(dt, targets, false);
        // The fallen go; more stand up out of the dark as the eclipse deepens and while the lens burns.
        for (let i = shades.length - 1; i >= 0; i--) if (shades[i].state === 'down' && shades[i].t > 4) { group.remove(shades[i].g); shades.splice(i, 1); }
        if (gate !== 2) {
          const cap = Math.min(14, [2, 4, 6, 9][Math.min(3, stage)] + (gate === 1 ? 4 : 0) + (players - 1));
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = gate === 1 ? 4 : stage === 0 ? 14 : 8;
            if (shades.filter(e => e.state !== 'down').length < cap) addShade(viewersOf(targets), gate === 1 ? { x: ALTAR.x, z: ALTAR.z } : null);
            if (mourners.length < Math.min(12, 3 + stage * 2 + (players - 1))) addMourner(viewersOf(targets));
          }
        }
      } else {
        // A guest: bodies glide to the host's places, except a Mourner the guest is looking at right now.
        const me = ctx.local, mine = me ? [{ x: me.x, z: me.z, yaw: me.yaw, torch: me.torch }] : [];
        for (const s of mourners) {
          const watched = s.crumbled <= 0 && observed(g, s.pos, mine, lit, stage === 3);
          if (!watched) { const d = Math.hypot(s.tx - s.pos.x, s.tz - s.pos.z); s.moved += d; s.pos.x = s.tx; s.pos.z = s.tz; s.yaw = s.tyaw; }
        }
        for (const e of [...shades, ...(eclipsed ? [eclipsed] : [])]) {
          const kk = Math.min(1, dt * 10), ahead = e.dead ? 0 : lead(e.age = (e.age || 0) + dt);
          e.t = (e.t || 0) + dt;
          e.pos.x += (e.tx + (e.vx || 0) * ahead - e.pos.x) * kk; e.pos.z += (e.tz + (e.vz || 0) * ahead - e.pos.z) * kk; e.yaw = angle(e.yaw, e.tyaw, kk);
        }
      }
      // Blows land on whoever is in reach when they fall, judged on each survivor's own screen.
      const me = ctx.local;
      const strike = (e, reach, damage) => {
        if (e.attackN === e.seenAttack) return;
        e.seenAttack = e.attackN;
        if (me && Math.hypot(me.x - e.pos.x, me.z - e.pos.z) < reach + .55) { if (env.hurt) env.hurt(e, damage); tone('square', 90, 50, .25, .05); }
        whoosh(700, .3, .05, 0, 2, 200);
      };
      for (const s of mourners) strike(s, MOURNER.reach, MOURNER.damage);
      for (const e of shades) strike(e, SHADE.reach, SHADE.damage);
      if (eclipsed) strike(eclipsed, ECLIPSED.reach, ECLIPSED.damage);
      show(dt, ctx);
    }
    const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), mx = new THREE.Matrix4();
    function aimBeam(b, from, to, r) {
      tmpV.copy(to).sub(from); const len = tmpV.length(); if (len < .01) { b.visible = false; return; }
      tmpQ.setFromUnitVectors(up, tmpV.divideScalar(len)); b.position.copy(from); b.quaternion.copy(tmpQ); b.scale.set(r, len, r); b.visible = true;
    }
    function show(dt, ctx) {
      sky(dt); soundscape(dt);
      // The world's hiccups, on every screen: a flash, a lurch, the loose stones hang in the air.
      if (hiccupN !== shownHiccup) {
        shownHiccup = hiccupN; hiccupK = 1;
        if (env.flash) env.flash(); if (env.shake) env.shake(.5);
        whoosh(80, 1.4, .07, 0, .8, 1800); tone('sine', 220, 55, 1.2, .04);
        if (env.msg && hiccupN === 1) env.msg('Time slipped');
      }
      hiccupK = Math.max(0, hiccupK - dt / 3.2);
      // Mourners: pose and place, a grind of stone when one moved unseen nearby.
      scrapeT -= dt;
      const eye = ctx.local ? { x: ctx.local.x, z: ctx.local.z, yaw: ctx.local.yaw, torch: ctx.local.torch && !(env.torchOut && env.torchOut()) } : null;
      for (const s of mourners) {
        const f = s.g; f.visible = s.crumbled <= 0;
        f.position.set(s.pos.x, 0, s.pos.z); f.rotation.y = s.yaw;
        if (f.userData.pose !== s.pose) { dressStatue(f, s.pose, true); }
        if (s.moved > .4 && scrapeT <= 0) { scrape(s); scrapeT = rand(.35, .7); s.moved = 0; }
        // Their stone eyes hold a red point of the torch, as if wet.
        if (dread) dread.shine(s, eye, MOURNER_EYES, s.crumbled > 0 ? 0 : 1, sees);
      }
      // Shades: their walk, their rising out of the ground, their burning.
      for (const e of shades) {
        e.g.position.set(e.pos.x, 0, e.pos.z); e.g.rotation.y = e.yaw;
        const st = e.state, rise = st === 'rise' ? clamp01(e.t / 1.8) : 1;
        // Stop-motion at a distance: it holds, then is suddenly further on, limbs and all.
        const far = !eye || Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z) > 5;
        const mdt = dread ? dread.hold(e, e.g, dt, creepy() && far && (st === 'roam' || st === 'search' || st === 'hunt')) : dt;
        if (dread) dread.shine(e, eye, SHADE_EYES, st === 'down' || st === 'rise' ? 0 : st === 'hunt' ? 1 : .6, sees);
        e.inner.position.y = -SHADE.height * (1 - rise) - (st === 'down' ? Math.min(2.4, Math.max(0, e.t - (e.mixer ? 1.8 : 1)) * .9) : 0);
        if (e.eyes.parent === e.g) e.eyes.position.y = e.inner.position.y;
        e.eyes.visible = st !== 'down';
        // How fast it really goes (a guest's Shades move by the host's word).
        const moved = e.px === undefined ? 0 : Math.hypot(e.pos.x - e.px, e.pos.z - e.pz) / Math.max(dt, 1e-3);
        e.px = e.pos.x; e.pz = e.pos.z; e.spd = (e.spd || 0) + (Math.min(moved, 12) - (e.spd || 0)) * (1 - Math.exp(-dt * 6));
        if (e.mixer) {
          // Walk or run by its speed, feet in step (creatures.js); either of its blows; it writhes in the light.
          const step = (st === 'roam' || st === 'search' || st === 'hunt') && HC ? HC.gait(e.rig, SHADE.height, Math.max(e.spd, st === 'hunt' ? 1.5 : .4), 'walk', e.current) : null;
          play(e, st === 'down' ? 'death' : st === 'attack' ? (e.id % 2 && e.actions.attack2 ? 'attack2' : 'attack') : st === 'burn' ? 'hit' : st === 'rise' ? 'idle' : step ? step.clip : 'walk', st === 'down' || st === 'attack');
          const now = e.actions[e.current]; if (now) now.timeScale = e.still ? 0 : step ? step.rate : 1;
          e.mixer.update(mdt);
          if (e.cr) CR.setFar(e.cr, !eye || Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z) > HC.farAt(env.quality ? env.quality() : 'high'));
        } else e.inner.rotation.x = st === 'down' ? -1.3 : 0;
        if (e.burnT > 0 && Math.random() < dt * 12 && env.debris) env.debris(e.pos.x + rand(-.3, .3), rand(.6, 2), e.pos.z + rand(-.3, .3));
      }
      // The Eclipsed: coming down from the sky, floating, falling, burning away at dawn.
      const E = eclipsed;
      if (E) {
        E.g.position.set(E.pos.x, 0, E.pos.z); E.g.rotation.y = E.yaw;
        const st = E.state;
        // (a body of its own falls with its own death and gets up again; the stand-in sinks and tips)
        const own = !!E.mixer;
        E.inner.position.y = st === 'descend' ? 30 * (1 - clamp01(E.t / 5)) ** 2 + .4 : st === 'down' ? (own ? 0 : -.9) : st === 'rise' && own ? .45 * clamp01((E.t - 1.6) / .9) : st === 'gone' ? -E.t * 1.2 : .45 + Math.sin(clock * 1.7) * .18;
        E.inner.rotation.x = st === 'down' ? (own ? 0 : -.5) : st === 'attack' ? Math.sin(clamp01(E.t / .7) * Math.PI) * (own ? .15 : .35) : 0;
        if (own) {
          // Arms wide as it floats; its blows; down and up again; writhing as the dawn takes it.
          if (st === 'attack' && E.current !== 'attack' && E.current !== 'attack2') E.blow = (E.blow || 0) + 1;
          play(E, st === 'down' ? 'death' : st === 'attack' ? (E.blow % 2 === 0 && E.actions.attack2 ? 'attack2' : 'attack') : st === 'rise' ? 'rise' : st === 'gone' ? 'hit' : 'idle2', st === 'down' || st === 'attack' || st === 'rise');
          const now = E.actions[E.current]; if (now) now.timeScale = st === 'rise' ? now.getClip().duration / 2.5 : st === 'attack' ? now.getClip().duration / 1.6 : 1;
          E.mixer.update(dt);
          CR.setFar(E.cr, !eye || Math.hypot(eye.x - E.pos.x, eye.z - E.pos.z) > HC.farAt(env.quality ? env.quality() : 'high'));
        }
        E.halo.rotation.z += dt * .4; E.g.visible = !(st === 'gone' && E.t > 2.5);
        light(E.glow, st === 'down' || st === 'gone' ? 0 : 2.2 + Math.sin(clock * 6) * .4);
      }
      // The carved walls: rise and sink with the stage, the runes burning while they move.
      for (const [mark, rig] of Object.entries(shiftRigs)) {
        const up = shiftSolid(mark, stage); rig.want = up ? 0 : -4.6;
        const moving = Math.abs(rig.want - rig.y) > .02;
        rig.y += Math.sign(rig.want - rig.y) * Math.min(Math.abs(rig.want - rig.y), dt * 2.4);
        rig.mesh.position.y = rig.y + (moving ? Math.sin(clock * 50) * .015 : 0);
        rig.glow += ((moving ? 3 : up ? .35 + .25 * Math.sin(clock * 2 + mark.charCodeAt(0)) : 0) - rig.glow) * Math.min(1, dt * 4);
        rig.mesh.material.emissiveIntensity = rig.glow; rig.mesh.visible = rig.y > -4.5;
        if (moving && frameN % 20 === 0) { const s = SHIFTS.find(c => c.mark === mark), [v, pan] = place(at(s.cx), at(s.cz), 40); if (v > .03) whoosh(90, .5, .06 * v, 0, 1.5, 60, pan); }
      }
      // The gate.
      const open = gate === 2 ? 1 : 0;
      for (const d of gateDoors) { const want = GATE.x + d.userData.side * 1.5 * open; d.position.x += (want - d.position.x) * Math.min(1, dt * .8); }
      // Mirrors: turning, glowing, their beams.
      mirrorRigs.forEach((m, i) => {
        m.p += (turning[i] - m.p) * Math.min(1, dt * 3);
        m.pivot.quaternion.slerpQuaternions(m.rest, m.aimed, m.p);
        const shine = turned[i] ? 1 : engaged[i] ? .3 + .2 * Math.sin(clock * 6) : 0;
        m.disc.material.emissive.setRGB(shine * .5, shine * .32, shine * .12);
        light(m.glow, turned[i] ? 2.4 : engaged[i] ? 1 : 0);
        const b = beams[i];
        if (turned[i] && gate !== 2) {
          const flick = 1 + Math.sin(clock * 9 + i) * .08 + hiccupK * Math.sin(clock * 60);
          aimBeam(b.to, m.from, LENS, b.to.userData.r * flick);
          aimBeam(b.sky, m.from, tmpV.copy(SUN).multiplyScalar(90).add(m.from).clone(), b.sky.userData.r);
        } else { b.to.visible = false; b.sky.visible = false; }
      });
      // The lens: brighter for each mirror, white while it burns, its beams down to the altar and up to the sun.
      const turnedN = turned.filter(Boolean).length, lk = gate === 2 ? .3 : gate === 1 ? 1 + burn : turnedN / 3;
      if (lens) {
        lens.userData.glass.material.color.setRGB(.35 + .65 * Math.min(1, lk), .15 + .6 * Math.min(1, lk), .06 + .4 * Math.min(1, lk * .8));
        lens.userData.ring.rotation.z += dt * (.2 + lk);
        light(lens.userData.light, lk * 6);
        if (gate === 1) { aimBeam(lensBeam, LENS, tmpV.set(ALTAR.x, 1.25, ALTAR.z), .15 + burn * .3); aimBeam(skyBeam, LENS, SUN.clone().multiplyScalar(220).add(LENS), .25 + burn * .6); }
        else { lensBeam.visible = false; skyBeam.visible = false; }
      }
      // Lanterns: flicker, gutter out as their stage comes, the few real lights to the nearest that still burn.
      const v = ctx.viewer || (env.local && env.local()), vx = v ? v.x : 0, vz = v ? v.z : 0;
      let flameDirty = false;
      for (const l of lanternList) {
        l.flicker += dt * rand(6, 11);
        const want = l.on ? 1 : 0, was = l.lit; l.lit += (want - l.lit) * Math.min(1, dt * (l.on ? 2 : .9));
        if (Math.abs(was - l.lit) > .002 || hiccupK > 0) {
          flameDirty = true; const s = Math.max(.001, l.lit * (1 + hiccupK * .6));
          flames.setMatrixAt(l.i, M(l.x, 2.5 + hiccupK * .4, l.z, 0, 0, 0, s));
        }
      }
      if (flameDirty) flames.instanceMatrix.needsUpdate = true;
      const near = lanternList.filter(l => l.lit > .05).map(l => [l, Math.hypot(l.x - vx, l.z - vz)]).sort((a, b) => a[1] - b[1]);
      lights.forEach((l, i) => {
        const pick = near[i]; if (!pick) { light(l, 0); return; }
        const c = pick[0]; l.position.set(c.x, 2.6, c.z);
        light(l, 5.5 * (.78 + .22 * Math.sin(c.flicker) * Math.sin(c.flicker * 2.3)) * c.lit);
      });
      // The torch stutters when the world turns.
      torchK += ((hiccupK > .5 ? .2 + .8 * Math.abs(Math.sin(clock * 37)) : 1) - torchK) * Math.min(1, dt * 10);
      // Statues of the avenue turn their heads after whoever is not looking.
      if (v && frameN % 3 === 0) {
        const me = env.local && env.local(), viewer = me ? [{ x: me.x, z: me.z, yaw: me.yaw || 0, torch: true }] : [];
        for (const f of statueFigs) {
          if (observed(g, f.position, viewer, lit, stage === 3)) continue;
          const d = Math.hypot(vx - f.position.x, vz - f.position.z);
          f.rotation.y = angle(f.rotation.y, d < 16 && stage >= 1 ? Math.atan2(vx - f.position.x, vz - f.position.z) : f.userData.look, .4);
        }
      }
      // Loose stones lifting when time slips, and the rest of the scenery.
      if (floatMesh) {
        for (let i = 0; i < floaters.length; i++) {
          const f = floaters[i], h = hiccupK * f.lift + (stage >= 2 && gate !== 2 ? .05 + .05 * Math.sin(clock + f.ph) : 0);
          floatMesh.setMatrixAt(i, M(f.x, .1 + h, f.z, clock * f.spin * hiccupK, f.ph, 0, f.s));
        }
        floatMesh.instanceMatrix.needsUpdate = true;
      }
      if (bellRig) { bellRig.userData.swing *= Math.exp(-dt * .5); bellRig.rotation.z = Math.sin(clock * 2.2) * bellRig.userData.swing; if (stage !== bellRig.userData.stage) { bellRig.userData.stage = stage; bellRig.userData.swing = .4; } }
      if (armillary) { armillary.children.forEach((r, i) => { if (i) r.rotation.y += dt * (.1 + i * .07) * (1 + hiccupK * 8); }); }
      trainStep(dt);
      if (waterMesh && waterMesh.material.normalMap) waterMesh.material.normalMap.offset.set(Math.sin(clock * .05) * .2, clock * .01);
    }

    /* ---------- survivors' guns ---------- */
    // Bullets find the Shades and the Eclipsed; the Mourners and the statues are stone (blocks() stops the shot).
    function trace(o, d, max) {
      let best = null;
      const test = (e, r, height) => {
        const ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = d.x * d.x + d.z * d.z; if (a < 1e-5) return;
        const b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * c; if (disc < 0) return;
        let t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a);
        if (t < 0 || t >= max || (best && t >= best.distance)) return;
        const base = e.type === 'eclipsed' ? .4 : 0, y = o.y + d.y * t; if (y < base || y > base + height) return;
        best = { e, distance: t, y, head: y > base + height * .82 };
      };
      for (const e of shades) if (e.state !== 'down' && e.state !== 'rise') test(e, SHADE.radius, SHADE.height);
      if (eclipsed && ['hunt', 'attack'].includes(eclipsed.state)) test(eclipsed, ECLIPSED.radius, ECLIPSED.height);
      return best;
    }
    function hit(e, damage, dir) {
      if (!e || (e.type !== 'shade' && e.type !== 'eclipsed') || e.state === 'down' || e.state === 'gone') return false;
      e.hitAt = clock;
      if (env.blood) env.blood(e.pos.x, e.stats.height * .6, e.pos.z, dir, Math.min(2, damage * .5));
      if (!authoritative) { dealt.set(e.id, (dealt.get(e.id) || 0) + damage); return false; }
      return wound(e, damage);
    }
    function wound(e, damage) {
      e.hp -= damage;
      if (e.type === 'shade') {
        const [t] = nearestTarget(e.pos, lastTargets); if (t && e.state !== 'attack') { e.seenAt = { x: t.x, z: t.z }; e.state = 'hunt'; }
        if (e.hp > 0) return false;
        return kill(e);
      }
      if (e.hp > 0) return false;
      e.state = 'down'; e.t = 0; e.hp = 0; e.dead = true;
      if (env.voice) env.voice('warden', 'death', e.pos.x, 3, e.pos.z, 1);
      if (env.banner) env.banner('THE ECLIPSED FALLS', { tone: 'objective', kicker: `It will rise again in ${ECLIPSED.down} seconds`, duration: 2.6 });
      return true;
    }
    // The laser burst: Mourners crumble for a while, Shades burn away, the Eclipsed is cut.
    function laser(x, z, range) {
      const out = [];
      for (const s of mourners) if (s.crumbled <= 0 && Math.hypot(s.pos.x - x, s.pos.z - z) < range && clear(g, x, z, s.pos.x, s.pos.z)) {
        s.crumbled = MOURNER.reform; if (env.debris) env.debris(s.pos.x, 1, s.pos.z);
      }
      if (authoritative) {
        for (const e of shades) if (e.state !== 'down' && Math.hypot(e.pos.x - x, e.pos.z - z) < range && clear(g, x, z, e.pos.x, e.pos.z) && kill(e)) out.push(e);
        const E = eclipsed;
        if (E && ['hunt', 'attack', 'rise'].includes(E.state) && Math.hypot(E.pos.x - x, E.pos.z - z) < range && clear(g, x, z, E.pos.x, E.pos.z) && wound(E, ECLIPSED.laser)) out.push(E);
      }
      noise(x, z, NOISE.laser);
      return out;
    }
    function bodyBlocks(from, to, r) {
      const bodies = mourners.filter(s => s.crumbled <= 0).map(s => [s.pos, MOURNER.radius]);
      for (const e of shades) if (e.state !== 'down' && e.state !== 'rise') bodies.push([e.pos, SHADE.radius]);
      if (eclipsed && ['hunt', 'attack'].includes(eclipsed.state)) bodies.push([eclipsed.pos, ECLIPSED.radius]);
      for (const [p, rr] of bodies) { const min = r + rr * .8, now = Math.hypot(to.x - p.x, to.z - p.z); if (now < min && now < Math.hypot(from.x - p.x, from.z - p.z)) return true; }
      return false;
    }
    let solidCache2 = null;
    const solids = () => {
      if (solidCache && solidCache2) return solidCache2;
      const out = [...STATUES.map(s => ({ x: s.x, z: s.z, r: .4, h: 2.5 })), ...TREES.map(t => ({ x: t.x, z: t.z, r: t.r * .8, h: 6 })), ...MIRRORS.map(r => ({ x: r.x, z: r.z, r: .7, h: 1.5 }))];
      for (const s of mourners) if (s.crumbled <= 0) out.push({ x: s.pos.x, z: s.pos.z, r: MOURNER.radius, h: MOURNER.height });
      solidCache = true; return solidCache2 = out;
    };
    function frameHead(e) {
      if (!e || (e.type !== 'shade' && e.type !== 'eclipsed') || !e.headBone) return;
      const head = e.g.userData.head; if (head.parent !== e.g) return; // it rides on the head bone already
      e.g.updateMatrixWorld(true);
      e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------- co-op ---------- */
    // Host to guests, ten times a second: [k*1000, turned bits, [turning*100 x3], gate, burn*1000, clock*10, engaged bits, hiccups,
    //   eclipsed [id, x*10, z*10, yaw*100, state, attacks, hp*10] or 0, mourners [[id, x*10, z*10, yaw*100, pose, crumbled, attacks]],
    //   shades [[id, x*10, z*10, yaw*100, state, attacks, hp*10]]]
    const bits = list => list.reduce((b, on, i) => b | (on ? 1 << i : 0), 0);
    function frame() {
      const E = eclipsed;
      return [Math.round(k * 1000), bits(turned), turning.map(v => Math.round(v * 100)), gate, Math.round(burn * 1000), Math.round(clock * 10), bits(engaged), hiccupN,
        E ? [E.id, Math.round(E.pos.x * 10), Math.round(E.pos.z * 10), Math.round(E.yaw * 100), ECLIPSED_STATES.indexOf(E.state), E.attackN, Math.round(E.hp * 10)] : 0,
        mourners.slice(0, 16).map(s => [s.id, Math.round(s.pos.x * 10), Math.round(s.pos.z * 10), Math.round(s.yaw * 100), s.pose, s.crumbled > 0 ? 1 : 0, s.attackN]),
        shades.slice(0, 16).map(e => [e.id, Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), Math.round(e.yaw * 100), SHADE_STATES.indexOf(e.state), e.attackN, Math.round(e.hp * 10)])];
    }
    function apply(data, ts) {
      if (!Array.isArray(data) || data.length < 11 || !Array.isArray(data[2]) || !Array.isArray(data[9]) || !Array.isArray(data[10])) return;
      const num = v => Number.isFinite(v) ? v : 0;
      k = clamp01(num(data[0]) / 1000);
      const tb = num(data[1]), eb = num(data[6]);
      for (let i = 0; i < 3; i++) {
        const on = !!(tb & (1 << i)); turning[i] = clamp01(num(data[2][i]) / 100); engaged[i] = !!(eb & (1 << i));
        if (on && !turned[i]) { turned[i] = true; announceMirror(i); }
      }
      const was = gate; gate = Math.max(0, Math.min(2, num(data[3]) | 0)); burn = clamp01(num(data[4]) / 1000);
      if (gate >= 1 && was === 0) announceBurn();
      if (gate === 2 && was !== 2) { turned = [true, true, true]; announceDawn(); }
      clock = Math.max(clock, num(data[5]) / 10 - 1);
      hiccupN = Math.max(hiccupN, num(data[7]) | 0);
      const s = stageOf(k, gate === 2); if (s !== stage || was !== gate) setStage(s, s === stage);
      const E = data[8];
      if (Array.isArray(E) && E.length >= 7 && E.every(Number.isFinite)) {
        if (!eclipsed) spawnEclipsed(E[1] / 10, E[2] / 10, E[0]);
        const e = eclipsed; reckonFrame(e, E[1] / 10, E[2] / 10, ts); e.tx = E[1] / 10; e.tz = E[2] / 10; e.tyaw = E[3] / 100;
        const st = ECLIPSED_STATES[E[4]] || 'hunt';
        if (st !== e.state) { e.state = st; e.t = 0; e.dead = st === 'down' || st === 'gone'; if (st === 'down' && clock - e.hitAt < 1.6 && env.onKill) env.onKill(e, false); }
        e.attackN = E[5]; e.hp = E[6] / 10;
      } else if (eclipsed) { group.remove(eclipsed.g); eclipsed = null; }
      const seen = new Set();
      for (const v of data[9].slice(0, 16)) {
        if (!Array.isArray(v) || v.length < 7 || !v.every(Number.isFinite)) continue;
        seen.add(v[0]);
        let m = mourners.find(o => o.id === v[0]);
        if (!m) { m = spawnMourner({ x: v[1] / 10, z: v[2] / 10 }, v[0]); m.seenAttack = v[6]; }
        m.tx = v[1] / 10; m.tz = v[2] / 10; m.tyaw = v[3] / 100; m.pose = Math.max(0, Math.min(POSES - 1, v[4] | 0)); m.crumbled = v[5] ? 1 : 0; m.attackN = v[6];
      }
      for (let i = mourners.length - 1; i >= 0; i--) if (!seen.has(mourners[i].id)) { group.remove(mourners[i].g); mourners.splice(i, 1); }
      seen.clear();
      for (const v of data[10].slice(0, 16)) {
        if (!Array.isArray(v) || v.length < 7 || !v.every(Number.isFinite)) continue;
        seen.add(v[0]);
        let e = shades.find(o => o.id === v[0]);
        if (!e) { e = spawnShade(v[1] / 10, v[2] / 10, v[0]); e.seenAttack = v[5]; }
        reckonFrame(e, v[1] / 10, v[2] / 10, ts); e.tx = v[1] / 10; e.tz = v[2] / 10; e.tyaw = v[3] / 100;
        const st = SHADE_STATES[v[4]] || 'roam';
        if (st !== e.state) { e.state = st; e.t = 0; e.dead = st === 'down'; if (st === 'down' && clock - e.hitAt < 1.6 && env.onKill) env.onKill(e, false); }
        e.burnT = st === 'burn' ? .5 : 0; e.attackN = v[5]; e.hp = v[6] / 10;
      }
      for (let i = shades.length - 1; i >= 0; i--) if (!seen.has(shades[i].id)) { group.remove(shades[i].g); shades.splice(i, 1); }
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
        const e = shades.find(o => o.id === v[0]) || (eclipsed && eclipsed.id === v[0] ? eclipsed : null);
        if (e && e.state !== 'down' && e.state !== 'gone') wound(e, extra);
      }
    }

    /* ---------- on and off ---------- */
    function clearEnemies() {
      for (const s of mourners) group.remove(s.g); mourners.length = 0;
      for (const e of shades) group.remove(e.g); shades.length = 0;
      if (eclipsed) { group.remove(eclipsed.g); eclipsed = null; }
      solidCache = null;
    }
    // from: 'start' (down the pilgrims' stair from The Eclipse) or 'back' (down again from the level after: the sun is
    // free, the gate stands open, the mirrors are turned).
    function build(worldSeed, from = 'start') {
      clearEnemies(); stopSound();
      entered = from;
      g = grid(); k = .08; stage = 0; gate = 0; burn = 0; clock = 0; dawnK = 0; turned = [false, false, false]; turning = [0, 0, 0]; engaged = [false, false, false];
      hiccupT = 24; hiccupN = 0; shownHiccup = 0; hiccupK = 0; nextId = 1; spawnT = 12; creepT = rand(40, 70); behindN = 0;
      dealt.clear(); applied.clear(); shotSeen.clear(); heard.length = 0;
      if (!arch.children.length) architecture();
      train.k = 0; train.whistled = false;
      if (from === 'back') { turned = [true, true, true]; turning = [1, 1, 1]; gate = 2; burn = 1; k = 0; dawnK = 1; train.k = 1; train.whistled = true; }
      setStage(stageOf(k, gate === 2), true);
      for (const [mark, rig] of Object.entries(shiftRigs)) { rig.y = shiftSolid(mark, stage) ? 0 : -4.6; rig.mesh.position.y = rig.y; }
      for (const d of gateDoors) d.position.x = GATE.x + d.userData.side * 1.5 * (gate === 2 ? 1 : 0);
      for (const l of lanternList) { l.lit = l.on ? 1 : 0; flames.setMatrixAt(l.i, M(l.x, 2.5, l.z, 0, 0, 0, Math.max(.001, l.lit))); }
      if (flames) flames.instanceMatrix.needsUpdate = true;
      mirrorRigs.forEach((m, i) => { m.p = turning[i]; m.pivot.quaternion.slerpQuaternions(m.rest, m.aimed, m.p); });
      // Three Mourners wait among the statues of the avenue; one Shade already walks the market.
      if (!guestBuild) {
        if (from === 'back') for (const i of [6, 8, 11]) spawnMourner(PLINTHS[i]);
        else { for (const i of [0, 1, 3]) spawnMourner(PLINTHS[i]); spawnShade(WELLS[1].x, WELLS[1].z).state = 'roam'; }
      }
      load();
      return g;
    }
    function setShown(on) {
      if (on === shown) return;
      shown = on;
      if (on) { scene.add(group); keepSky(); } else { scene.remove(group); stopSound(); }
    }
    const status = () => ({ relics: turned.filter(Boolean).length, mirrors: turned.slice(), turning: turning.slice(), engaged: engaged.slice(), gate, burn,
      release: burn * BURN, left: Math.max(0, Math.ceil((1 - burn) * BURN)), eclipse: Math.round(k * 100), k, stage, stageName: STAGES[stage], hiccups: hiccupN,
      eclipsed: eclipsed ? eclipsed.state : 'none', shades: shades.filter(e => e.state !== 'down').length, mourners: mourners.length, entered });

    return {
      load, build, update, trace, hit, laser, bodyBlocks, frameHead, frame, apply, report, applyHits, clearEnemies, stopSound, keepSky,
      show: () => setShown(true), hide: () => setShown(false),
      guest(on) { guestBuild = !!on; },
      // QA and screenshots: put a Mourner behind the survivors now (host or solo).
      creep: () => authoritative ? behindYou(0, lastTargets, true) : false,
      // QA and screenshots: a Shade, or the Eclipsed, here (host or solo).
      qaSpawn: (type, x, z) => !authoritative ? null : type === 'eclipsed' ? eclipsed || spawnEclipsed(x, z) : type === 'shade' ? spawnShade(x, z) : null,
      // QA and screenshots only: jump the eclipse to a moment ({k, mirrors: [bool x3], gate, burn}).
      qa(o = {}) {
        if (Number.isFinite(o.k)) k = clamp01(o.k);
        if (Array.isArray(o.mirrors)) o.mirrors.forEach((on, i) => { if (i < 3) { turned[i] = !!on; turning[i] = on ? 1 : 0; engaged[i] = false; } });
        if (o.gate === 1 && gate === 0 && turned.every(Boolean)) startBurn(); else if (o.gate === 2) freeSun();
        if (Number.isFinite(o.burn) && gate === 1) burn = clamp01(o.burn);
        if (Number.isFinite(o.train)) train.k = clamp01(o.train);
        if (Number.isFinite(o.farX)) train.farX = o.farX;
        setStage(stageOf(k, gate === 2), true);
        return status();
      },
      grid: () => g,
      resolve: (p, r) => resolve(g, p, r, staticCircles),
      blocks: (x, y, z) => blocks(g, x, y, z, solids()),
      // Wading the blood pool: slower, and loud.
      wade: p => inWater(p.x, p.z) ? .72 : 1,
      noise, areaAt,
      // Which mirror (index) a survivor at p could turn now, or -1. slack: how much further a partner may seem.
      relicAt(p, slack = 0) { for (const r of MIRRORS) if (!turned[r.id] && canTake(r, p, slack)) return r.id; return -1; },
      take(i) { return authoritative ? turnMirror(i) : false; },
      canStart: (p, slack = 0) => gate === 0 && turned.every(Boolean) && atGate(p, slack),
      atGate: (p, slack = 0) => atGate(p, slack),
      start: () => authoritative ? startBurn() : false,
      leaving: p => leaving(p, gate === 2),
      enemies: () => [...shades.filter(e => e.state !== 'down'), ...mourners.filter(s => s.crumbled <= 0), ...(eclipsed && !eclipsed.dead && eclipsed.state !== 'descend' ? [eclipsed] : [])],
      lit: (x, z) => lit(x, z),
      status,
      get torch() { return torchK; },
      get gateOpen() { return gate === 2; },
      get loaded() { return !loading || !!(rigs.shade || rigs.angel); },
      get relics() { return turned.slice(); },
      get train() { return train.k; },
      get shown() { return shown; }
    };
  }

  return Object.freeze({
    N, CELL, SKY, PLAN, MAP, SHIFTS, SHIFT_STAGES, STAGES, STAGE_AT, GATE, ALTAR, START, BACK_ENTRY, WATER, MIRRORS, RELICS: MIRRORS,
    TURN, TURN_REACH, BURN, RELEASE, ECLIPSE, NOISE, SIGHT, MOURNER, SHADE, ECLIPSED, STATUES, PLINTHS, WELLS, LANTERNS, TREES, AREAS,
    SHADE_STATES, ECLIPSED_STATES,
    grid, gridFor, stageOf, shiftSolid, heightAt, areaAt, cellOf, solid, inWater, resolve, blocks, clear, field, pathMetres, downhill,
    noiseOf, observed, leaving, canTake, atGate, onDais, eclipseRate, burnRate, turnRate, create
  });
});
