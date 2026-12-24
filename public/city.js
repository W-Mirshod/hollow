// The Hollow: "Who is alive?", the co-op town. A dead little town at night: every house can be walked into, and
// hatches in the cellars and manholes in the streets drop into the tunnels under it. Find the four fuses (two in the
// houses, two underground), power the radio mast in the square, hold out while it calls, and get on the helicopter.
// While you search, a siren asks WHO IS ALIVE? and whoever is not standing in a lit house when it stops is given away
// to everything that hunts here; the Lurker breaks the lamps one house at a time; and the Mimic walks the streets in a
// partner's body, with a partner's name over its head, until you come close.
// Built for frame rate first: the town is a fine grid (0.75 m cells) that is the collision, the line of sight and the
// creatures' paths at once; its walls, floors and roofs are a handful of merged meshes; windows, doors, lamps and
// glows are instanced; and only a few real lights move between the nearest lamps.
// The top half is pure rules (layout, collision, paths, the night's state) and runs in node for tests/city.test.js;
// create() builds the town, the creatures and the sound on the game's own scene.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowCity = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================ rules */
  const CELL = 0.75;                 // metres per grid cell
  const W = 152;                     // town width and depth in cells (114 m)
  const UZ = 168;                    // first row of the tunnels (they lie south of the town, out of sight)
  const UH = 64;                     // tunnel rows
  const D = UZ + UH;                 // grid depth in cells
  const WALL_H = 3.2, FENCE_H = 1.05, DOOR_H = 2.25, TUNNEL_H = 3;
  const ROADS = Object.freeze([[2, 11], [48, 57], [94, 103], [140, 149]]);
  const BLOCKS = Object.freeze([[12, 47], [58, 93], [104, 139]]);
  // Cell kinds.
  const OPEN = 0, WALL = 1, FENCE = 2, PROP = 3, DOOR = 4, ROCK = 9;
  const at = c => (c + .5) * CELL;
  const cellOf = v => Math.floor(v / CELL);
  const idx = (cx, cz) => cz * W + cx;
  const underground = z => z > (UZ - 4) * CELL;

  function stream(seed) {
    let a = seed | 0 || 1;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // The night's rules.
  const FUSES = 4;                                   // fuses the mast needs
  const HOLD = Object.freeze({ solo: 60, coop: 80 }); // seconds the mast must call before the helicopter comes
  const EVAC = 100;                                  // seconds the helicopter waits (it lands once the flares burn)
  const FLARES = 3;                                  // flares round the pad that bring it down
  const LAND = 5;                                    // seconds from the last flare to the skids on the pad
  const PAD_R = 4.2;                                 // reach of the landing pad
  const ROLL = Object.freeze({ first: 70, every: 115, window: 32, marked: 24 });
  const LURK = Object.freeze({ first: 45, every: [38, 60] }); // the Lurker breaking a lamp
  const MIMIC = Object.freeze({ after: 35, reveal: 3.2, stare: 1.1, look: 10 });
  const USE_REACH = 1.9;
  const STAGES = Object.freeze(['search', 'call', 'evac', 'gone']);
  const NOISE = Object.freeze({ shot: 36, run: 11, walk: 4.5, crouch: 1.2, door: 9, bash: 22, siren: 0, mast: 60, laser: 30, fuse: 8 });
  const KINDS = Object.freeze({
    // model: the creature it is drawn as (creatures.js); size: metres tall.
    lurker: Object.freeze({ name: 'The Lurker', model: 'lurker', kind: 'stalker', hp: 6.5, walk: 1.35, chase: 4.25, reach: 1.6, damage: 24, cooldown: 1.4, radius: .36, height: 2.2, head: 1.92, size: 2.2, vision: 19, hearing: 1, death: 'The Lurker took you in a house with no light left in it.' }),
    grinner: Object.freeze({ name: 'The Grinner', model: 'grin', kind: 'shrieker', hp: 4.6, walk: 1.8, chase: 5.2, reach: 1.45, damage: 19, cooldown: 1.2, radius: .34, height: 1.85, head: 1.6, size: 1.85, vision: 16, hearing: 1.1, death: 'The Grinner caught you out in the street, grinning all the way.' }),
    hound: Object.freeze({ name: 'The Sewer Hound', model: 'sewer', kind: 'crawler', hp: 3.4, walk: 1.7, chase: 5.6, reach: 2.4, damage: 15, cooldown: 1, radius: .38, height: 1.4, head: 1.15, size: 1.4, vision: 12, hearing: 1.3, death: 'Something ran you down in the tunnels under the town.' }),
    brute: Object.freeze({ name: 'The Butcher', model: 'butcher', kind: 'warden', hp: 60, walk: 1.6, chase: 3.7, reach: 2.2, damage: 42, cooldown: 1.9, radius: .62, height: 2.9, head: 2.5, size: 2.9, vision: 26, hearing: 2, boss: true, down: 9, blows: Object.freeze([.45, 1.1, 1.6]), death: 'The Butcher came for the radio, and you were standing by it.' }),
    // In a survivor's body (the game's own partner rigs); found out, it sheds the body for a Lurker's.
    mimic: Object.freeze({ name: 'The Mimic', model: null, kind: 'stalker', hp: 5, walk: 1.3, chase: 1.3, reach: 1.2, damage: 0, cooldown: 2, radius: .32, height: 1.8, head: 1.62, size: 1.8, vision: 14, hearing: 0, death: '' })
  });
  const KIND_IDS = Object.keys(KINDS);
  // A blow's timing, seconds from its start: when the arm lands, and last when it is over (a kind's own `blows` instead).
  const BLOWS = Object.freeze([.3, .9]);
  const STATES = Object.freeze(['rise', 'roam', 'hunt', 'attack', 'bash', 'down', 'dead']);

  /* ---------- the town ---------- */
  // Everything about the town that the seed decides: the grid, the houses and their rooms, doors, lamps and windows,
  // the hatches and manholes and where they come out underground, where the fuses may lie, the props.
  function layout(seed) {
    const r = stream(seed * 7919 + 17);
    const rnd = (a, b) => a + r() * (b - a), irnd = (a, b) => Math.floor(rnd(a, b + 1)), pick = list => list[Math.floor(r() * list.length)];
    const g = new Uint8Array(W * D);
    const zone = new Int16Array(W * D).fill(-1);    // -1 street, -2 square, -3 tunnel, -4 yard, >=0 the house
    const doorOf = new Int16Array(W * D).fill(-1);
    const height = new Float32Array(W * D);          // how tall a prop cell stands
    const set = (x0, z0, x1, z1, v, h = 0) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = idx(x, z); g[i] = v; if (h) height[i] = h; } };
    const setZone = (x0, z0, x1, z1, v) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) zone[idx(x, z)] = v; };
    const houses = [], doors = [], windows = [], lamps = [], hatches = [], spots = [], props = [], fences = [], walls = [], floors = [];
    // The border: rows of dead buildings all round (drawn as a skyline), and solid rock round the tunnels.
    set(0, 0, W - 1, 1, ROCK); set(0, W - 2, W - 1, W - 1, ROCK); set(0, 0, 1, W - 1, ROCK); set(W - 2, 0, W - 1, W - 1, ROCK);
    set(0, W, W - 1, D - 1, ROCK);
    // Walls as runs (x0, z0)-(x1, z1) inclusive, so they draw as long boxes, split round their doors.
    const wall = (x0, z0, x1, z1, house, kind = 'wall') => { if (x1 < x0 || z1 < z0) return; set(x0, z0, x1, z1, WALL); walls.push({ x0, z0, x1, z1, house, kind }); };
    const PALETTE = [[.55, .63, .6], [.72, .58, .4], [.62, .36, .3], [.78, .74, .64], [.46, .52, .6], [.58, .62, .45], [.7, .66, .58], [.5, .42, .4]];
    const ROOFS = [[.42, .2, .16], [.24, .26, .3], [.3, .22, .2], [.2, .3, .3]];
    // Furniture: [w, d, h, colour] in cells.
    const FURN = { bed: [3, 4, .55, [.5, .48, .52]], table: [2, 2, .78, [.4, .28, .2]], shelf: [1, 3, 2, [.35, .25, .18]], sofa: [1, 3, .85, [.38, .3, .36]],
      cabinet: [1, 2, 1.1, [.45, .4, .34]], stove: [1, 1, .95, [.7, .7, .68]], crate: [1, 1, .8, [.48, .36, .22]], fridge: [1, 1, 1.9, [.82, .82, .8]] };
    let houseN = 0;
    // A house on the lot (lx0, lz0)-(lx1, lz1), its road sides (roadW/E/N/S).
    function house(lx0, lz0, lx1, lz1, sides) {
      const id = houseN++, inset = s => s ? 4 : 1;
      const ax0 = lx0 + inset(sides.w), ax1 = lx1 - inset(sides.e), az0 = lz0 + inset(sides.n), az1 = lz1 - inset(sides.s);
      const w = Math.min(ax1 - ax0 + 1, irnd(11, 14)), d = Math.min(az1 - az0 + 1, irnd(11, 14));
      // Pushed up to its road corner.
      const x0 = sides.w ? ax0 : ax1 - w + 1, z0 = sides.n ? az0 : az1 - d + 1, x1 = x0 + w - 1, z1 = z0 + d - 1;
      const storeys = r() < .35 ? 2 : 1, color = pick(PALETTE), roof = pick(ROOFS);
      const h = { id, x0, z0, x1, z1, storeys, color, roof, lit: r() < .62, rooms: [], door: -1, back: -1, hatch: -1, spot: null, lamp: null };
      houses.push(h);
      setZone(x0 + 1, z0 + 1, x1 - 1, z1 - 1, id);
      floors.push({ x0: x0 + 1, z0: z0 + 1, x1: x1 - 1, z1: z1 - 1, house: id });
      // The front door: on the side facing a road (a north or south road first), two cells wide.
      const front = sides.n ? 'n' : sides.s ? 's' : sides.w ? 'w' : 'e';
      const backSide = { n: 's', s: 'n', w: 'e', e: 'w' }[front];
      const gap = { n: null, s: null, w: null, e: null };
      const along = (s) => s === 'n' || s === 's' ? [x0 + 2, x1 - 3] : [z0 + 2, z1 - 3];
      const [fa, fb] = along(front); gap[front] = irnd(fa, fb);
      if (r() < .55) { const [ba, bb] = along(backSide); gap[backSide] = irnd(ba, bb); }
      // The four walls, each split round its door.
      const side = (s) => {
        const horiz = s === 'n' || s === 's', fixed = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1;
        const a = horiz ? x0 : z0 + 1, b = horiz ? x1 : z1 - 1, k = gap[s];
        const run = (p, q) => horiz ? wall(p, fixed, q, fixed, id) : wall(fixed, p, fixed, q, id);
        if (k === null) run(a, b);
        else {
          run(a, k - 1); run(k + 2, b);
          const cells = horiz ? [[k, fixed], [k + 1, fixed]] : [[fixed, k], [fixed, k + 1]];
          const dIdx = doors.length, out = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[s];
          for (const [cx, cz] of cells) { g[idx(cx, cz)] = DOOR; doorOf[idx(cx, cz)] = dIdx; zone[idx(cx, cz)] = id; }
          doors.push({ id: dIdx, house: id, cells, horiz, x: (cells[0][0] + cells[1][0] + 1) / 2 * CELL, z: (cells[0][1] + cells[1][1] + 1) / 2 * CELL, out, front: s === front });
          if (s === front) h.door = dIdx; else h.back = dIdx;
        }
      };
      for (const s of ['n', 's', 'w', 'e']) side(s);
      // Windows along the outside, away from corners and doors: [x, z, nx, nz] on the wall face.
      const winAlong = (s) => {
        const horiz = s === 'n' || s === 's', fixed = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1;
        const a = (horiz ? x0 : z0) + 2, b = (horiz ? x1 : z1) - 2, n = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[s];
        for (let k = a + 1; k <= b - 1; k += 4) {
          if (gap[s] !== null && k >= gap[s] - 1 && k <= gap[s] + 2) continue;
          const cx = horiz ? k : fixed, cz = horiz ? fixed : k;
          const px = horiz ? (k + 1) * CELL : at(fixed) + n[0] * CELL / 2, pz = horiz ? at(fixed) + n[1] * CELL / 2 : (k + 1) * CELL;
          for (let st = 0; st < storeys; st++) windows.push({ house: id, x: px + n[0] * .02, z: pz + n[1] * .02, nx: n[0], nz: n[1], y: 1.55 + st * WALL_H, upper: st > 0 });
          // and the same window seen from inside (ground floor only)
          windows.push({ house: id, x: px - n[0] * (CELL + .02), z: pz - n[1] * (CELL + .02), nx: -n[0], nz: -n[1], y: 1.55, inner: true });
          void cx; void cz;
        }
      };
      for (const s of ['n', 's', 'w', 'e']) winAlong(s);
      // Rooms: split on the long axis with a doorway; sometimes split one half again.
      const rooms = [];
      const splitX = w >= d;
      if (splitX && w >= 11) {
        // never onto a door in the north or south wall
        const hit = v => ['n', 's'].some(k => gap[k] !== null && v >= gap[k] - 1 && v <= gap[k] + 2);
        const want = x0 + Math.floor(w / 2) + irnd(-1, 1); let sx = -1; for (let k = 0; k < w && sx < 0; k++) for (const v of [want - k, want + k]) if (sx < 0 && v >= x0 + 3 && v <= x1 - 3 && !hit(v)) sx = v;
        const gz = irnd(z0 + 2, z1 - 3);
        if (sx < 0) rooms.push([x0 + 1, z0 + 1, x1 - 1, z1 - 1]); else {
        wall(sx, z0 + 1, sx, gz - 1, id, 'inner'); wall(sx, gz + 2, sx, z1 - 1, id, 'inner');
        rooms.push([x0 + 1, z0 + 1, sx - 1, z1 - 1], [sx + 1, z0 + 1, x1 - 1, z1 - 1]); }
      } else if (d >= 11) {
        const hit = v => ['w', 'e'].some(k => gap[k] !== null && v >= gap[k] - 1 && v <= gap[k] + 2);
        const want = z0 + Math.floor(d / 2) + irnd(-1, 1); let sz = -1; for (let k = 0; k < d && sz < 0; k++) for (const v of [want - k, want + k]) if (sz < 0 && v >= z0 + 3 && v <= z1 - 3 && !hit(v)) sz = v;
        const gx = irnd(x0 + 2, x1 - 3);
        if (sz < 0) rooms.push([x0 + 1, z0 + 1, x1 - 1, z1 - 1]); else {
        wall(x0 + 1, sz, gx - 1, sz, id, 'inner'); wall(gx + 2, sz, x1 - 1, sz, id, 'inner');
        rooms.push([x0 + 1, z0 + 1, x1 - 1, sz - 1], [x0 + 1, sz + 1, x1 - 1, z1 - 1]); }
      } else rooms.push([x0 + 1, z0 + 1, x1 - 1, z1 - 1]);
      h.rooms = rooms;
      // Lamp in the middle of the biggest room.
      const big = rooms.slice().sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0];
      h.lamp = { x: (big[0] + big[2] + 1) / 2 * CELL, z: (big[1] + big[3] + 1) / 2 * CELL, y: WALL_H - .45 };
      lamps.push({ house: id, x: h.lamp.x, z: h.lamp.z, y: h.lamp.y });
      // Furniture against the walls, never blocking a doorway, never cutting the house in two.
      const nearOpening = (cx, cz) => { for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const v = g[idx(cx + dx, cz + dz)]; if (v === DOOR) return true; } return false; };
      const reach = () => {
        const seen = new Set(), q = [];
        // the first open cell inside either door cell
        const o = doors[h.door].out, inner = doors[h.door].cells.map(c => [c[0] - o[0], c[1] - o[1]]).find(c => g[idx(c[0], c[1])] === OPEN);
        if (!inner) return 0; const [sx, sz] = inner;
        q.push([sx, sz]); seen.add(idx(sx, sz));
        while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (nx <= x0 || nx >= x1 || nz <= z0 || nz >= z1) continue; const i = idx(nx, nz); if (seen.has(i) || g[i] !== OPEN) continue; seen.add(i); q.push([nx, nz]); } }
        return seen.size;
      };
      let open = reach();
      for (const rm of rooms) {
        const [rx0, rz0, rx1, rz1] = rm, n = irnd(2, 4);
        for (let k = 0; k < n; k++) {
          const kind = pick(Object.keys(FURN)), [fw0, fd0, fh, fc] = FURN[kind], turn = r() < .5;
          const fw = turn ? fd0 : fw0, fd = turn ? fw0 : fd0;
          // against one of the four walls
          const s = irnd(0, 3);
          const fx = s === 0 ? rx0 : s === 1 ? rx1 - fw + 1 : irnd(rx0, rx1 - fw + 1), fz = s === 2 ? rz0 : s === 3 ? rz1 - fd + 1 : irnd(rz0, rz1 - fd + 1);
          if (fx < rx0 || fz < rz0 || fx + fw - 1 > rx1 || fz + fd - 1 > rz1) continue;
          let ok = true;
          for (let z = fz; z < fz + fd && ok; z++) for (let x = fx; x < fx + fw; x++) if (g[idx(x, z)] !== OPEN || nearOpening(x, z)) { ok = false; break; }
          if (!ok) continue;
          set(fx, fz, fx + fw - 1, fz + fd - 1, PROP, fh);
          const now = reach();
          if (now < open - fw * fd) { set(fx, fz, fx + fw - 1, fz + fd - 1, OPEN); for (let z = fz; z < fz + fd; z++) for (let x = fx; x < fx + fw; x++) height[idx(x, z)] = 0; continue; }
          open = now;
          props.push({ kind, x0: fx, z0: fz, x1: fx + fw - 1, z1: fz + fd - 1, h: fh, color: fc, house: id });
        }
      }
      // A free cell in a room, against a wall, away from the doors: for the fuse and the hatch.
      const free = (avoid) => {
        for (let tries = 0; tries < 60; tries++) {
          const rm = pick(rooms), cx = irnd(rm[0], rm[2]), cz = irnd(rm[1], rm[3]);
          if (g[idx(cx, cz)] !== OPEN || nearOpening(cx, cz) || avoid && Math.abs(avoid[0] - cx) + Math.abs(avoid[1] - cz) < 4) continue;
          let byWall = false; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g[idx(cx + dx, cz + dz)] !== OPEN) byWall = true;
          if (byWall) return [cx, cz];
        }
        return null;
      };
      const s = free(null); if (s) { h.spot = s; spots.push({ x: at(s[0]), z: at(s[1]), house: id, under: false }); }
      h.free = free;
      return h;
    }
    // The blocks: the square in the middle, four lots round every other block.
    for (let bj = 0; bj < 3; bj++) for (let bi = 0; bi < 3; bi++) {
      const [bx0, bx1] = BLOCKS[bi], [bz0, bz1] = BLOCKS[bj];
      if (bi === 1 && bj === 1) { setZone(bx0, bz0, bx1, bz1, -2); continue; }
      setZone(bx0, bz0, bx1, bz1, -4);
      for (let lz = 0; lz < 2; lz++) for (let lx = 0; lx < 2; lx++) {
        const x0 = bx0 + lx * 18, z0 = bz0 + lz * 18, x1 = x0 + 17, z1 = z0 + 17;
        const h = house(x0, z0, x1, z1, { w: lx === 0, e: lx === 1, n: lz === 0, s: lz === 1 });
        // A low fence along the road sides of some lots, with a gate in front of the door.
        if (r() < .55) {
          const d = doors[h.door];
          const fenceRun = (ax, az, bx, bz) => {
            for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) {
              if (g[idx(x, z)] !== OPEN) continue;
              const near = Math.abs(x - d.cells[0][0]) <= 2 && (d.horiz || true) && Math.abs(z - d.cells[0][1]) <= 2 || Math.abs(x - d.cells[1][0]) <= 2 && Math.abs(z - d.cells[1][1]) <= 2;
              if (d.horiz ? Math.abs(x - d.cells[0][0]) <= 2 || Math.abs(x - d.cells[1][0]) <= 2 : Math.abs(z - d.cells[0][1]) <= 2 || Math.abs(z - d.cells[1][1]) <= 2) continue;
              void near;
              g[idx(x, z)] = FENCE; fences.push([x, z]);
            }
          };
          if (lz === 0) fenceRun(x0 + (lx === 0 ? 2 : 0), z0 + 2, x1 - (lx === 1 ? 2 : 0), z0 + 2);
          if (lz === 1) fenceRun(x0 + (lx === 0 ? 2 : 0), z1 - 2, x1 - (lx === 1 ? 2 : 0), z1 - 2);
          if (lx === 0) fenceRun(x0 + 2, z0 + (lz === 0 ? 3 : 0), x0 + 2, z1 - (lz === 1 ? 3 : 0));
          if (lx === 1) fenceRun(x1 - 2, z0 + (lz === 0 ? 3 : 0), x1 - 2, z1 - (lz === 1 ? 3 : 0));
        }
        // A tree in some yards.
        if (r() < .6) {
          const tx = lx === 0 ? x1 - 2 : x0 + 2, tz = lz === 0 ? z1 - 2 : z0 + 2;
          if (g[idx(tx, tz)] === OPEN && zone[idx(tx, tz)] === -4) { set(tx, tz, tx, tz, PROP, 6); props.push({ kind: 'tree', x0: tx, z0: tz, x1: tx, z1: tz, h: 6, color: [.2, .26, .2] }); }
        }
      }
    }
    // The square: the radio mast on its plinth, the landing pad north of it, benches and a dry fountain.
    const [px0, px1] = BLOCKS[1], cx = Math.floor((px0 + px1) / 2), cz = cx;
    set(cx - 2, cz - 2, cx + 1, cz + 1, PROP, 1.1); props.push({ kind: 'mast', x0: cx - 2, z0: cz - 2, x1: cx + 1, z1: cz + 1, h: 1.1, color: [.4, .42, .44] });
    const MAST = { x: cx * CELL, z: cz * CELL, use: { x: cx * CELL, z: (cz + 2.6) * CELL } };
    const PAD = { x: cx * CELL, z: (px0 + 7) * CELL };
    for (const [bx, bz] of [[px0 + 4, cz + 8], [px1 - 6, cz + 8], [px0 + 4, cz - 10], [px1 - 6, cz - 10]]) { set(bx, bz, bx + 2, bz, PROP, .5); props.push({ kind: 'bench', x0: bx, z0: bz, x1: bx + 2, z1: bz, h: .5, color: [.36, .28, .2] }); }
    // Streetlamps down the pavements; cars left in the roads; manholes.
    const streetlamps = [];
    for (const [a, b] of ROADS) for (let k = 8; k < W - 8; k += 15) {
      for (const [lx, lz, nx, nz] of [[k, a - 1, 0, 1], [a - 1, k, 1, 0]]) {
        if (lx < 2 || lz < 2 || lx >= W - 2 || lz >= W - 2) continue;
        if (g[idx(lx, lz)] !== OPEN) continue;
        if (ROADS.some(([p, q]) => lx >= p && lx <= q) && ROADS.some(([p, q]) => lz >= p && lz <= q)) continue;
        set(lx, lz, lx, lz, PROP, 5); streetlamps.push({ x: at(lx), z: at(lz), nx, nz, dead: r() < .22, flicker: r() < .25 });
      }
    }
    const cars = [];
    for (let i = 0; i < 12; i++) {
      const road = pick(ROADS), along = irnd(14, W - 20), horiz = r() < .5, lane = road[0] + (r() < .5 ? 2 : 6);
      const x0 = horiz ? along : lane, z0 = horiz ? lane : along, x1 = x0 + (horiz ? 5 : 2), z1 = z0 + (horiz ? 2 : 5);
      let ok = true; for (let z = z0 - 1; z <= z1 + 1 && ok; z++) for (let x = x0 - 1; x <= x1 + 1; x++) if (g[idx(x, z)] !== OPEN || zone[idx(x, z)] !== -1 || Math.abs(x - 75) < 5 && Math.abs(z - (ROADS[3][0] + 3)) < 5) { ok = false; break; }
      // never across a crossing
      if (!ok || ROADS.some(([p, q]) => (horiz ? z0 : x0) >= p && (horiz ? z0 : x0) <= q && ROADS.some(([s, t]) => (horiz ? x0 : z0) <= t + 2 && (horiz ? x1 : z1) >= s - 2))) continue;
      set(x0, z0, x1, z1, PROP, 1.45); cars.push({ x0, z0, x1, z1, horiz, color: pick([[.5, .12, .1], [.2, .3, .4], [.6, .6, .58], [.25, .3, .2], [.12, .12, .14]]), yaw: rnd(-.12, .12) });
    }
    // Hatches in about a third of the houses (at least six), and two manholes.
    const order = houses.slice().sort(() => r() - .5);
    for (const h of order) {
      if (hatches.length >= Math.max(6, Math.round(houses.length / 3))) break;
      const c = h.free(h.spot); if (!c) continue;
      h.hatch = hatches.length; hatches.push({ id: hatches.length, cx: c[0], cz: c[1], x: at(c[0]), z: at(c[1]), house: h.id, manhole: false });
    }
    for (const [mx, mz] of [[ROADS[1][0] + 4, BLOCKS[0][0] + 9], [ROADS[2][0] + 4, BLOCKS[2][1] - 9]]) {
      if (g[idx(mx, mz)] !== OPEN) continue;
      hatches.push({ id: hatches.length, cx: mx, cz: mz, x: at(mx), z: at(mz), house: -1, manhole: true });
    }
    // The tunnels: two long galleries joined at both ends and in the middle, a ladder room under every hatch, and
    // chambers off the galleries.
    const tunnel = (x0, z0, x1, z1) => { set(x0, z0, x1, z1, OPEN); setZone(x0, z0, x1, z1, -3); };
    const GN = UZ + 12, GS = UZ + 46;
    tunnel(6, GN, W - 7, GN + 4); tunnel(6, GS, W - 7, GS + 4);
    tunnel(6, GN, 10, GS + 4); tunnel(W - 11, GN, W - 7, GS + 4); tunnel(73, GN, 77, GS + 4);
    for (const hz of hatches) {
      const lx = Math.max(9, Math.min(W - 13, hz.cx - 2)), north = hz.cz < W / 2, rz = north ? GN - 6 : GS + 5;
      tunnel(lx, rz, lx + 4, rz + 5);
      hz.under = { x: at(lx + 2), z: at(north ? rz + 1 : rz + 4), cx: lx + 2, cz: north ? rz + 1 : rz + 4 };
    }
    const chambers = [];
    for (const [x0, z0, w, d, kind] of [[22, GN + 9, 14, 10, 'boiler'], [44, GS - 14, 12, 10, 'pump'], [96, GN + 9, 14, 10, 'store'], [118, GS - 14, 14, 10, 'nest']]) {
      tunnel(x0, z0, x0 + w - 1, z0 + d - 1);
      // a passage to the nearest gallery
      const mid = x0 + Math.floor(w / 2);
      if (z0 > GN + 4 && z0 < (GN + GS) / 2) tunnel(mid - 1, GN + 5, mid + 1, z0); else tunnel(mid - 1, z0 + d - 1, mid + 1, GS);
      chambers.push({ kind, x0, z0, x1: x0 + w - 1, z1: z0 + d - 1 });
      // crates and pipes
      for (let k = 0; k < 3; k++) { const fx = x0 + 1 + Math.floor(r() * (w - 3)), fz = r() < .5 ? z0 : z0 + d - 2; if (Math.abs(fx - mid) < 3) continue; set(fx, fz, fx + 1, fz + 1, PROP, .9); props.push({ kind: 'crate', x0: fx, z0: fz, x1: fx + 1, z1: fz + 1, h: .9, color: [.42, .32, .2], under: true }); }
      spots.push({ x: at(x0 + Math.floor(w / 2) + (r() < .5 ? -3 : 3)), z: at(z0 + Math.floor(d / 2)), house: -1, under: true, chamber: kind });
    }
    // The bus the survivors came in on, crashed at the south end of the main street.
    const START = { x: at(75), z: at(ROADS[3][0] + 3), yaw: 0 };
    return { seed, g, zone, doorOf, height, houses, doors, windows, lamps, hatches, spots, props, fences, walls, floors, streetlamps, cars, chambers, MAST, PAD, START, GN, GS };
  }

  // Which fuses this night: two in houses far apart, two underground.
  function fuseSpots(L, seed) {
    const r = stream(seed * 31 + 5), up = L.spots.filter(s => !s.under), down = L.spots.filter(s => s.under);
    const a = up[Math.floor(r() * up.length)];
    const b = up.filter(s => s !== a).sort((p, q) => Math.hypot(q.x - a.x, q.z - a.z) - Math.hypot(p.x - a.x, p.z - a.z))[Math.floor(r() * 3)];
    const sh = down.slice().sort(() => r() - .5);
    return [a, b, sh[0], sh[1]].filter(Boolean).map((s, i) => Object.freeze({ id: i, x: s.x, z: s.z, under: s.under, house: s.house }));
  }

  // The night's errands, by the seed: the map in the crashed bus; the house of the first fuse boarded shut, its key
  // left in another house far off; the tunnels' breaker in a chamber the fuses are not in (the tunnel fuses sit in
  // sealed cabinets until it is thrown); three flares round the landing pad.
  function quest(L, seed) {
    const r = stream(seed * 97 + 11), fs = fuseSpots(L, seed), house = fs[0] ? fs[0].house : -1;
    const hx = fs[0] ? fs[0].x : L.START.x, hz = fs[0] ? fs[0].z : L.START.z;
    const far = L.spots.filter(sp => !sp.under && sp.house !== house && !fs.some(f => f.house === sp.house))
      .sort((a, b) => Math.hypot(b.x - hx, b.z - hz) - Math.hypot(a.x - hx, a.z - hz));
    const k = far[Math.floor(r() * Math.min(5, far.length))] || L.START;
    const b = L.spots.find(sp => sp.under && !fs.some(f => f.x === sp.x && f.z === sp.z)) || (L.hatches[0] ? L.hatches[0].under : L.START);
    const flares = [];
    for (let i = 0; i < FLARES; i++) { const a = i / FLARES * Math.PI * 2 + .5; flares.push(Object.freeze({ id: i, x: L.PAD.x + Math.sin(a) * (PAD_R + 1.3), z: L.PAD.z + Math.cos(a) * (PAD_R + 1.3) })); }
    return Object.freeze({ house, map: Object.freeze({ x: L.START.x + 1.2, z: L.START.z - 2.4 }), key: Object.freeze({ x: k.x, z: k.z }),
      breaker: Object.freeze({ x: b.x, z: b.z }), flares: Object.freeze(flares) });
  }
  const questOf = (L, seed) => L.quests && L.quests.seed === seed ? L.quests.q : (L.quests = { seed, q: quest(L, seed) }).q;
  // A door kept shut by the lock: the boarded house's, until someone carries the key to it (or something breaks it in).
  const lockedDoor = (L, st, i) => { const d = L.doors[i]; return !!d && !st.key && st.doors[i] !== 2 && d.house === questOf(L, st.seed).house; };
  // The next thing to do (the HUD's line and the map's marker): n of every step, its words, where it is.
  function objective(L, st) {
    const q = questOf(L, st.seed), fs = fuseSpots(L, st.seed), lit = st.flares.filter(Boolean).length;
    const steps = [
      [!!st.map, 'Take the town map from the bus', q.map],
      [!!st.key || !!st.fuses[0], 'Find the key to the boarded house', q.key],
      [!!st.fuses[0], 'Take the fuse in the boarded house', fs[0]],
      [!!st.fuses[1], 'Take the fuse in the other house', fs[1]],
      [!!st.breaker, 'Throw the breaker in the tunnels', Object.assign({ under: true }, q.breaker)],
      [!!st.fuses[2] && !!st.fuses[3], `Take the fuses in the tunnels (${(st.fuses[2] ? 1 : 0) + (st.fuses[3] ? 1 : 0)}/2)`, fs[st.fuses[2] ? 3 : 2]],
      [st.stage !== 'search', 'Power the radio mast in the square', L.MAST],
      [st.stage !== 'search' && st.stage !== 'call', 'Hold out until the helicopter finds you', L.MAST],
      [lit >= FLARES || st.stage === 'gone', `Light the flares round the pad (${lit}/${FLARES})`, q.flares.find(f => !st.flares[f.id]) || L.PAD],
      [st.stage === 'gone', 'Get on the helicopter', L.PAD]
    ];
    const i = steps.findIndex(x => !x[0]), at = i < 0 ? steps.length - 1 : i, t = steps[at][2];
    return { n: Math.min(steps.length, at + 1), of: steps.length, done: steps.filter(x => x[0]).length, text: steps[at][1],
      target: t ? { x: t.x, z: t.z, under: underground(t.z) } : null };
  }

  /* ---------- solids ---------- */
  // Whether a cell stops a body now (doors by their state: 0 shut, 1 open, 2 broken in).
  function solidCell(L, doorsState, cx, cz) {
    if (cx < 0 || cz < 0 || cx >= W || cz >= D) return true;
    const v = L.g[idx(cx, cz)];
    if (v === OPEN) return false;
    if (v === DOOR) return !doorsState[L.doorOf[idx(cx, cz)]];
    return true;
  }
  function resolve(L, ds, p, r) {
    for (let it = 0; it < 3; it++) {
      const gx = cellOf(p.x), gz = cellOf(p.z);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const cx = gx + dx, cz = gz + dz; if (!solidCell(L, ds, cx, cz)) continue;
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL;
        const nx = Math.max(x0, Math.min(x1, p.x)), nz = Math.max(z0, Math.min(z1, p.z)), ex = p.x - nx, ez = p.z - nz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d > 1e-6) { p.x = nx + ex / d * r; p.z = nz + ez / d * r; continue; }
        const out = [[p.x - x0, -1, 0], [x1 - p.x, 1, 0], [p.z - z0, 0, -1], [z1 - p.z, 0, 1]].map(o => [o[0] + (solidCell(L, ds, cx + o[1], cz + o[2]) ? CELL : 0), o[1], o[2]]).sort((a, b) => a[0] - b[0])[0];
        p.x += out[1] * ((out[0] % CELL) + r); p.z += out[2] * ((out[0] % CELL) + r);
      }
    }
    p.x = Math.max(CELL * 2.5, Math.min((W - 2.5) * CELL, p.x)); p.z = Math.max(CELL * 2.5, Math.min((D - 1) * CELL, p.z));
    return p;
  }
  // A point is solid to a bullet or a glance: walls and rock all the way up (and the sky over the town counts as open
  // above the roofs), fences and furniture to their height, a shut door to its lintel.
  function blocks(L, ds, x, y, z) {
    if (y < 0) return true;
    const cx = cellOf(x), cz = cellOf(z);
    if (cx < 0 || cz < 0 || cx >= W || cz >= D) return true;
    const i = idx(cx, cz), v = L.g[i];
    if (underground(z) && y > TUNNEL_H) return true;
    if (L.zone[i] >= 0 && y > WALL_H - .05 && y < WALL_H + .3) return true; // ceilings
    if (v === OPEN) return false;
    if (v === WALL) return y < WALL_H * (L.houses[L.zone[i]] ? L.houses[L.zone[i]].storeys : 1) + 2.2;
    if (v === ROCK) return true;
    if (v === FENCE) return y < FENCE_H;
    if (v === PROP) return y < (L.height[i] || 1);
    if (v === DOOR) return !ds[L.doorOf[i]] && y < DOOR_H;
    return false;
  }
  function clear(L, ds, ax, az, bx, bz, y = 1.3) {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(d / .35));
    for (let i = 1; i < steps; i++) { const k = i / steps; if (blocks(L, ds, ax + (bx - ax) * k, y, az + (bz - az) * k)) return false; }
    return true;
  }
  // Steps from cell (cx, cz) to every cell (4-way). Doors count as open (a creature breaks them), and every hatch is
  // joined to its ladder room below: a creature that wants you underground climbs down after you.
  const _bfsQ = new Int32Array(W * D);
  function field(L, cx, cz) {
    const total = W * D, out = new Int32Array(total);
    out.fill(-1);
    const g = L.g, start = cz * W + cx;
    if (cx < 0 || cz < 0 || cx >= W || cz >= D) return out;
    const sv = g[start]; if (sv !== OPEN && sv !== DOOR) return out;
    let linkArr = L.linkArr;
    if (!linkArr) {
      linkArr = new Int32Array(total); linkArr.fill(-1);
      const m = L.links || (L.links = new Map());
      for (let hi = 0; hi < L.hatches.length; hi++) {
        const h = L.hatches[hi], a = h.cz * W + h.cx, b = h.under.cz * W + h.under.cx;
        linkArr[a] = b; linkArr[b] = a; m.set(a, b); m.set(b, a);
      }
      L.linkArr = linkArr;
    }
    const q = _bfsQ, wm1 = W - 1, dm1 = D - 1;
    let head = 0, tail = 0;
    out[start] = 0; q[tail++] = start;
    while (head < tail) {
      const i = q[head++], d = out[i] + 1, z = (i / W) | 0, x = i - z * W;
      let j;
      if (x > 0) { j = i - 1; if (out[j] < 0) { const v = g[j]; if (v === OPEN || v === DOOR) { out[j] = d; q[tail++] = j; } } }
      if (x < wm1) { j = i + 1; if (out[j] < 0) { const v = g[j]; if (v === OPEN || v === DOOR) { out[j] = d; q[tail++] = j; } } }
      if (z > 0) { j = i - W; if (out[j] < 0) { const v = g[j]; if (v === OPEN || v === DOOR) { out[j] = d; q[tail++] = j; } } }
      if (z < dm1) { j = i + W; if (out[j] < 0) { const v = g[j]; if (v === OPEN || v === DOOR) { out[j] = d; q[tail++] = j; } } }
      j = linkArr[i];
      if (j >= 0 && out[j] < 0) { out[j] = d + 6; q[tail++] = j; }
    }
    return out;
  }
  // The next point to walk to downhill on field f from (x, z); jump: the step is a climb through a hatch.
  function downhill(L, ds, f, x, z, goal) {
    if (goal && Math.hypot(goal.x - x, goal.z - z) < 2.2 && clear(L, ds, x, z, goal.x, goal.z, .8)) return goal;
    const cx = cellOf(x), cz = cellOf(z), here = f[idx(cx, cz)];
    let best = null, bv = here < 0 ? 1e9 : here;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
      const v = f[idx(nx, nz)]; if (v < 0) continue;
      if (dx && dz && (f[idx(cx + dx, cz)] < 0 || f[idx(cx, cz + dz)] < 0)) continue;
      const c = v + (dx && dz ? .4 : 0); if (c < bv) { bv = c; best = { x: at(nx), z: at(nz) }; }
    }
    // A hatch here leads lower on the field: climb.
    const link = L.links && L.links.get(idx(cx, cz));
    if (link !== undefined && f[link] >= 0 && f[link] < bv) return { x: at(link % W), z: at((link / W) | 0), jump: true };
    return best || goal || { x: at(cx), z: at(cz) };
  }

  /* ---------- the night ---------- */
  function initialState(L, seed, players = 1) {
    const ds = new Uint8Array(L.doors.length);
    // Back doors stand open; front doors shut, a few left ajar.
    const r = stream(seed * 13 + 3);
    L.doors.forEach((d, i) => { ds[i] = d.front ? (r() < .3 ? 1 : 0) : 1; });
    const q = questOf(L, seed); L.doors.forEach((d, i) => { if (d.house === q.house) ds[i] = 0; });
    return { map: 0, key: 0, breaker: 0, flares: q.flares.map(() => 0), landT: 0, stage: 'search', clock: 0, seed: seed | 0, players, doors: ds, lamps: L.houses.map(h => h.lit ? 1 : 0), fuses: fuseSpots(L, seed).map(() => 0),
      powered: false, hold: 0, evacLeft: EVAC, roll: { next: ROLL.first, open: 0, n: 0 }, lurk: LURK.first, marked: [], mimic: MIMIC.after };
  }
  const fusesTaken = st => st.fuses.filter(Boolean).length;
  // Whether someone at p answers the roll call: inside a house with its lamp alight.
  function inLight(L, st, p) {
    const cx = cellOf(p.x), cz = cellOf(p.z); if (cx < 0 || cz < 0 || cx >= W || cz >= D) return false;
    const h = L.zone[idx(cx, cz)]; return h >= 0 && !!st.lamps[h];
  }
  const houseAt = (L, p) => { const cx = cellOf(p.x), cz = cellOf(p.z); if (cx < 0 || cz < 0 || cx >= W || cz >= D) return -1; const v = L.zone[idx(cx, cz)]; return v >= 0 ? v : -1; };
  const areaOf = (L, p) => underground(p.z) ? 'tunnels' : (() => { const v = L.zone[idx(Math.max(0, Math.min(W - 1, cellOf(p.x))), Math.max(0, Math.min(D - 1, cellOf(p.z))))]; return v >= 0 ? 'house' : v === -2 ? 'square' : v === -4 ? 'yard' : 'street'; })();
  // One step of the night on the host (or solo): the stage clock, the roll call, the Lurker's lamps. Targets: the
  // survivors [{id, x, z}]. Returns what happened, for present() to show.
  function step(L, st, ctx) {
    const dt = ctx.dt, ev = [], targets = ctx.targets || [];
    st.clock += dt;
    if (st.stage === 'call') {
      st.hold += dt;
      if (st.hold >= (st.players > 1 ? HOLD.coop : HOLD.solo)) { st.stage = 'evac'; st.evacLeft = EVAC; ev.push({ type: 'evac' }); }
    } else if (st.stage === 'evac') {
      st.evacLeft -= dt; if (st.evacLeft <= 0) { st.stage = 'gone'; ev.push({ type: 'gone' }); }
      else if (st.flares.every(Boolean) && st.landT < LAND) { st.landT = Math.min(LAND, st.landT + dt); if (st.landT >= LAND) ev.push({ type: 'landed' }); }
    }
    // The roll call: the siren, a window to reach the light, then whoever is out in the dark is given away.
    if (st.stage === 'search' || st.stage === 'call') {
      const rc = st.roll;
      if (rc.open > 0) {
        rc.open -= dt;
        if (rc.open <= 0) {
          rc.open = 0; rc.next = ROLL.every; rc.n++;
          const out = targets.filter(t => !t.hidden && !inLight(L, st, t)).map(t => t.id);
          st.marked = out.map(id => ({ id, t: ROLL.marked }));
          ev.push({ type: 'rollEnd', out, all: targets.map(t => t.id) });
        }
      } else {
        rc.next -= dt;
        if (rc.next <= 0) { rc.open = ROLL.window; ev.push({ type: 'roll', n: rc.n + 1 }); }
      }
    }
    for (const m of st.marked) m.t -= dt;
    st.marked = st.marked.filter(m => m.t > 0);
    // The Lurker breaks a lamp in a lit house nobody is in.
    st.lurk -= dt;
    if (st.lurk <= 0) {
      const r = stream((st.seed + Math.floor(st.clock * 10)) | 0);
      st.lurk = LURK.every[0] + r() * (LURK.every[1] - LURK.every[0]);
      const busy = new Set(targets.map(t => houseAt(L, t)));
      const lit = st.lamps.map((v, i) => v && !busy.has(i) ? i : -1).filter(i => i >= 0);
      // keep at least three lit houses in the town, or the roll call cannot be answered
      if (lit.length > 3) { const i = lit[Math.floor(r() * lit.length)]; st.lamps[i] = 0; ev.push({ type: 'lamp', house: i }); }
    }
    st.mimic -= dt;
    return ev;
  }
  // What a survivor at p could use now: 'fuse:i', 'mast', 'down:i', 'up:i', 'door:i'; or null.
  function usable(L, st, p, slack = 0) {
    const reach = USE_REACH + slack, near = (x, z, k = 1) => Math.hypot(p.x - x, p.z - z) < reach * k;
    const fs = fuseSpots(L, st.seed), q = questOf(L, st.seed);
    if (!st.map && near(q.map.x, q.map.z)) return 'map';
    if (!st.key && near(q.key.x, q.key.z)) return 'key';
    if (!st.breaker && near(q.breaker.x, q.breaker.z)) return 'breaker';
    for (const f of fs) if (!st.fuses[f.id] && near(f.x, f.z)) return (f.under && !st.breaker ? 'sealed:' : 'fuse:') + f.id;
    if (st.stage === 'evac') for (const f of q.flares) if (!st.flares[f.id] && near(f.x, f.z)) return 'flare:' + f.id;
    if (st.stage === 'search' && fusesTaken(st) >= FUSES && near(L.MAST.use.x, L.MAST.use.z, 1.4)) return 'mast';
    for (const h of L.hatches) { if (near(h.x, h.z, .8)) return 'down:' + h.id; if (near(h.under.x, h.under.z, .9)) return 'up:' + h.id; }
    let best = null, bd = reach;
    for (const d of L.doors) { const dd = Math.hypot(p.x - d.x, p.z - d.z); if (dd < bd && st.doors[d.id] !== 2) { bd = dd; best = 'door:' + d.id; } }
    return best;
  }
  // A use by anyone, on the host (or solo). Returns the events.
  function use(L, st, id) {
    const ev = [], [kind, n] = String(id).split(':'), i = n === undefined ? -1 : n | 0;
    const fs = fuseSpots(L, st.seed);
    if (kind === 'map' && !st.map) { st.map = 1; ev.push({ type: 'map' }); }
    else if (kind === 'key' && !st.key) { st.key = 1; ev.push({ type: 'key' }); }
    else if (kind === 'breaker' && !st.breaker) { st.breaker = 1; ev.push({ type: 'breaker' }); }
    else if (kind === 'flare' && st.stage === 'evac' && i >= 0 && i < st.flares.length && !st.flares[i]) { st.flares[i] = 1; ev.push({ type: 'flare', id: i, n: st.flares.filter(Boolean).length }); }
    else if (kind === 'sealed') ev.push({ type: 'sealed', id: i });
    else if (kind === 'fuse' && i >= 0 && i < st.fuses.length && !st.fuses[i] && !(fs[i] && fs[i].under && !st.breaker)) { st.fuses[i] = 1; ev.push({ type: 'fuse', id: i, n: fusesTaken(st) }); }
    else if (kind === 'mast' && st.stage === 'search' && fusesTaken(st) >= FUSES) { st.stage = 'call'; st.powered = true; st.hold = 0; ev.push({ type: 'call' }); }
    else if (kind === 'door' && i >= 0 && i < st.doors.length && lockedDoor(L, st, i)) ev.push({ type: 'locked', id: i });
    else if (kind === 'door' && i >= 0 && i < st.doors.length && st.doors[i] !== 2) { st.doors[i] = st.doors[i] ? 0 : 1; ev.push({ type: st.doors[i] ? 'open' : 'shut', id: i }); }
    return ev;
  }
  // The local survivor at p is leaving: aboard the helicopter.
  function leaving(L, st, p) { return st.stage === 'evac' && st.landT >= LAND && Math.hypot(p.x - L.PAD.x, p.z - L.PAD.z) < PAD_R ? 'forward' : null; }

  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  void SCRIPT;

  /* ================================================================ world */
  function create(env) {
    const THREE = env.THREE, scene = env.scene;
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    const angle = (a, b, k) => { const tau = Math.PI * 2, d = ((b - a + Math.PI) % tau + tau) % tau - Math.PI; return a + d * k; };
    const quality = () => (env.quality ? env.quality() : 'high');
    const light = (l, v) => { if (env.setLight) env.setLight(l, v); else l.intensity = v; };
    const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

    const group = new THREE.Group(); group.name = 'city';
    const town = new THREE.Group(); town.name = 'city-town'; group.add(town);
    const below = new THREE.Group(); below.name = 'city-tunnels'; group.add(below);
    const live = new THREE.Group(); live.name = 'city-live'; group.add(live);
    let L = null, st = null, shown = false, authoritative = true, players = 1, guestBuild = false, builtSeed = null;
    let vis = 0, frameN = 0, nextId = 1, lastTargets = [], quiet = false;
    const bodies = [], dealt = new Map(), applied = new Map(), shotSeen = new Map(), heard = [], fields = new Map();
    let baseline = false;   // host by handoff: a partner's first hit report sets their totals (adopt)
    let quests = null, questFx = null, fuses = [], fuseFx = [], doorMesh = null, winMesh = null, lampFx = [], glowMesh = null, poolMesh = null, mastLamp = null, padRing = null, heli = null;
    let spawnT = 30, waveT = 12, rollShown = false, mimicSpawned = false, butcher = false;

    /* ---------- textures: drawn once, small ---------- */
    function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
    const noise = (ctx, S, n, color, a) => { for (let i = 0; i < n; i++) { ctx.globalAlpha = a * Math.random(); ctx.fillStyle = color; ctx.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 2, 1 + Math.random() * 2); } ctx.globalAlpha = 1; };
    function paint(kind) {
      const S = 256, c = makeCanvas(S, S), x = c.getContext('2d');
      if (kind === 'plaster') {
        x.fillStyle = '#d8d4cc'; x.fillRect(0, 0, S, S); noise(x, S, 5000, '#8a8070', .25); noise(x, S, 2500, '#ffffff', .2);
        for (let i = 0; i < 10; i++) { const gx = Math.random() * S, gr = x.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(40,30,20,.18)'); gr.addColorStop(1, 'rgba(40,30,20,0)'); x.fillStyle = gr; x.fillRect(gx, 0, 3 + Math.random() * 12, S); }
        x.strokeStyle = 'rgba(60,50,40,.35)'; x.lineWidth = 1; for (let i = 0; i < 6; i++) { x.beginPath(); let px = Math.random() * S, py = Math.random() * S; x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += rand(-14, 14); py += rand(4, 16); x.lineTo(px, py); } x.stroke(); }
      } else if (kind === 'brick') {
        x.fillStyle = '#6a6058'; x.fillRect(0, 0, S, S);
        for (let row = 0; row < 16; row++) for (let col = -1; col < 8; col++) { const k = rand(.8, 1.08); x.fillStyle = `rgb(${200 * k | 0},${196 * k | 0},${188 * k | 0})`; x.fillRect(col * 32 + (row % 2) * 16 + 1, row * 16 + 1, 30, 14); }
        noise(x, S, 4000, '#000', .2);
      } else if (kind === 'asphalt') {
        x.fillStyle = '#4a4a4c'; x.fillRect(0, 0, S, S); noise(x, S, 14000, '#000', .35); noise(x, S, 5000, '#9a9a9a', .25);
        x.strokeStyle = 'rgba(10,10,10,.6)'; for (let i = 0; i < 4; i++) { x.lineWidth = rand(.8, 2); x.beginPath(); let px = Math.random() * S, py = Math.random() * S; x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += rand(-20, 20); py += rand(-20, 20); x.lineTo(px, py); } x.stroke(); }
      } else if (kind === 'pavement') {
        x.fillStyle = '#8c8a86'; x.fillRect(0, 0, S, S);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const k = rand(.88, 1.06); x.fillStyle = `rgb(${150 * k | 0},${148 * k | 0},${142 * k | 0})`; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); }
        noise(x, S, 6000, '#000', .25);
      } else if (kind === 'grass') {
        x.fillStyle = '#3e4a30'; x.fillRect(0, 0, S, S);
        for (let i = 0; i < 2600; i++) { x.strokeStyle = `rgba(${rand(40, 110) | 0},${rand(70, 120) | 0},${rand(30, 60) | 0},.7)`; x.lineWidth = 1; const px = Math.random() * S, py = Math.random() * S; x.beginPath(); x.moveTo(px, py); x.lineTo(px + rand(-2, 2), py - rand(3, 7)); x.stroke(); }
        noise(x, S, 3000, '#2a2016', .35);
      } else if (kind === 'wood') {
        x.fillStyle = '#5a3e28'; x.fillRect(0, 0, S, S);
        for (let i = 0; i < 8; i++) { const k = rand(.75, 1.1); x.fillStyle = `rgb(${120 * k | 0},${86 * k | 0},${58 * k | 0})`; x.fillRect(0, i * 32 + 1, S, 30); for (let j = 0; j < 30; j++) { x.strokeStyle = 'rgba(30,18,10,.25)'; x.beginPath(); const yy = i * 32 + rand(2, 30); x.moveTo(0, yy); x.bezierCurveTo(S * .3, yy + rand(-2, 2), S * .6, yy + rand(-2, 2), S, yy); x.stroke(); } x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(rand(0, S), i * 32, 2, 32); }
        noise(x, S, 2000, '#000', .2);
      } else if (kind === 'tile') {
        x.fillStyle = '#7a7470'; x.fillRect(0, 0, S, S);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const k = rand(.9, 1.05); x.fillStyle = (i + j) % 2 ? `rgb(${190 * k | 0},${184 * k | 0},${170 * k | 0})` : `rgb(${120 * k | 0},${110 * k | 0},${100 * k | 0})`; x.fillRect(i * 32 + 1, j * 32 + 1, 30, 30); }
        noise(x, S, 5000, '#000', .25);
      } else if (kind === 'roof') {
        x.fillStyle = '#5a5050'; x.fillRect(0, 0, S, S);
        for (let row = 0; row < 12; row++) for (let col = -1; col < 10; col++) { const k = rand(.78, 1.08); x.fillStyle = `rgb(${200 * k | 0},${200 * k | 0},${200 * k | 0})`; x.beginPath(); x.ellipse(col * 28 + (row % 2) * 14 + 14, row * 22 + 18, 13, 12, 0, 0, Math.PI); x.fill(); }
        noise(x, S, 4000, '#000', .3);
      } else if (kind === 'concrete') {
        x.fillStyle = '#6e6c66'; x.fillRect(0, 0, S, S); noise(x, S, 6000, '#000', .14); noise(x, S, 2000, '#aaa', .1);
        x.fillStyle = 'rgba(20,30,20,.35)'; for (let i = 0; i < 9; i++) x.fillRect(rand(0, S), 0, rand(2, 7), rand(60, S));
        x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 2; x.strokeRect(0, 0, S, S); x.beginPath(); x.moveTo(0, S / 2); x.lineTo(S, S / 2); x.stroke();
      }
      return tex(c);
    }
    // A window: frame and cross bars, a curtain half drawn, dirt in the corners. Tinted per instance (lit or dark).
    function windowTexture() {
      const c = makeCanvas(128, 128), x = c.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#d8d0c0'); gr.addColorStop(1, '#a89880'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      x.fillStyle = 'rgba(120,40,30,.55)'; x.fillRect(10, 10, 34, 108); x.fillRect(96, 10, 22, 108);
      for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(60,20,15,.25)'; x.fillRect(12 + i * 4, 10, 1.5, 108); }
      const v = x.createRadialGradient(64, 64, 20, 64, 64, 90); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = v; x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#1c1612'; x.fillRect(0, 0, 128, 10); x.fillRect(0, 118, 128, 10); x.fillRect(0, 0, 10, 128); x.fillRect(118, 0, 10, 128); x.fillRect(60, 0, 8, 128); x.fillRect(0, 58, 128, 7);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,220,170,.6)') {
      const c = makeCanvas(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, inner); gr.addColorStop(.25, mid); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    let mats = null;
    function materials() {
      if (mats) return mats;
      const std = o => new THREE.MeshStandardMaterial({ roughness: .88, metalness: 0, ...o });
      const glow = glowTexture();
      mats = {
        plaster: std({ map: paint('plaster'), vertexColors: true, color: 0x9a9690 }),
        brick: std({ map: paint('brick'), vertexColors: true, color: 0x9a9690 }),
        asphalt: std({ map: paint('asphalt'), roughness: .6, color: 0x707074, metalness: .1 }),
        pavement: std({ map: paint('pavement'), color: 0x8a8884 }),
        grass: std({ map: paint('grass'), roughness: 1, color: 0x9a9a9a }),
        wood: std({ map: paint('wood'), roughness: .7 }),
        tile: std({ map: paint('tile'), roughness: .55 }),
        roof: std({ map: paint('roof'), vertexColors: true, color: 0xa0a0a0 }),
        concrete: std({ map: paint('concrete'), vertexColors: true, color: 0x6a6c66 }),
        wet: std({ map: paint('concrete'), color: 0x4a4c48, roughness: .28, metalness: .15 }),
        solid: std({ vertexColors: true, roughness: .7, color: 0x8a8a8a }),
        metal: std({ vertexColors: true, roughness: .4, metalness: .6 }),
        paint: new THREE.MeshBasicMaterial({ color: 0xc8b060, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        blood: new THREE.MeshBasicMaterial({ color: 0x3a0606, transparent: true, opacity: .75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
        door: std({ color: 0x4a3426, roughness: .65 }),
        window: new THREE.MeshBasicMaterial({ color: 0xffffff, map: windowTexture() }),
        bulb: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
        glow: new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: 0xffb060 }),
        pool: new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0x9a5a20, polygonOffset: true, polygonOffsetFactor: -4 }),
        fuse: new THREE.MeshStandardMaterial({ color: 0xffd040, emissive: 0xffa010, emissiveIntensity: 1.6, roughness: .3, metalness: .4 }),
        sky: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
        moon: new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(200,220,255,.5)'), transparent: true, depthWrite: false, fog: false, color: 0xdde8ff }),
        skyline: new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }),
        beacon: new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: 0xff2a1a })
      };
      return mats;
    }

    /* ---------- geometry: boxes and quads straight into merged buffers ---------- */
    // One batch per material: positions, normals, uvs (world-mapped, metres / uvScale) and colours, drawn in one call.
    function batch() { return { p: [], n: [], u: [], c: [] }; }
    function quad(b, a, bb, c, d, nrm, col, uv) {
      // a, bb, c, d: corners (counter-clockwise seen from the normal side); uv: [[u,v] x4]
      const verts = [a, bb, c, a, c, d], uvs = [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]];
      for (let k = 0; k < 6; k++) {
        const v = verts[k]; b.p.push(v[0], v[1], v[2]); b.n.push(nrm[0], nrm[1], nrm[2]); b.u.push(uvs[k][0], uvs[k][1]);
        const shade = Array.isArray(col[0]) ? col[k === 0 || k === 3 ? 0 : k === 1 ? 1 : k === 2 || k === 4 ? 2 : 3] : col; b.c.push(shade[0], shade[1], shade[2]);
      }
    }
    // A box from (x0, y0, z0) to (x1, y1, z1); colour, uv scale (metres per repeat); ao: darken toward the floor.
    function box(b, x0, y0, z0, x1, y1, z1, col, us = 2, ao = true, faces = 'all') {
      const dark = (y) => { const k = ao ? .55 + .45 * clamp01(y / 1.6) : 1; return [col[0] * k, col[1] * k, col[2] * k]; };
      const lo = dark(y0), hi = dark(y1);
      const U = v => v / us;
      // +x, -x, +z, -z sides: corners bottom-left, bottom-right, top-right, top-left; colours lo, lo, hi, hi
      const sides = [
        [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [U(z1), U(z0)]],
        [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [U(z0), U(z1)]],
        [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [U(x0), U(x1)]],
        [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [U(x1), U(x0)]]
      ];
      for (const [a, bb, c, d, n, [u0, u1]] of sides) quad(b, a, bb, c, d, n, [lo, lo, hi, hi], [[u0, U(y0)], [u1, U(y0)], [u1, U(y1)], [u0, U(y1)]]);
      if (faces !== 'sides') quad(b, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], hi, [[U(x0), U(z1)], [U(x1), U(z1)], [U(x1), U(z0)], [U(x0), U(z0)]]);
    }
    function flat(b, x0, z0, x1, z1, y, us = 2, col = [1, 1, 1], down = false) {
      const U = v => v / us;
      if (down) quad(b, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], col, [[U(x0), U(z0)], [U(x1), U(z0)], [U(x1), U(z1)], [U(x0), U(z1)]]);
      else quad(b, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], col, [[U(x0), U(z1)], [U(x1), U(z1)], [U(x1), U(z0)], [U(x0), U(z0)]]);
    }
    function mesh(b, mat, parent) {
      if (!b.p.length) return null;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.updateMatrix(); parent.add(m); return m;
    }
    const C = v => v * CELL;

    /* ---------- the town, built from the layout ---------- */
    function buildTown() {
      const M = materials();
      town.clear(); below.clear();
      const B = { plaster: batch(), brick: batch(), asphalt: batch(), pavement: batch(), grass: batch(), wood: batch(), tile: batch(), roof: batch(), concrete: batch(), wet: batch(), solid: batch(), metal: batch(), paint: batch(), blood: batch(), skyline: batch() };
      // Ground: roads, pavements, yards, the square.
      const T = W * CELL;
      for (const [a, b] of ROADS) { flat(B.asphalt, C(a), C(2), C(b + 1), T - C(2), 0, 4); flat(B.asphalt, C(2), C(a), T - C(2), C(b + 1), .002, 4); }
      for (let bj = 0; bj < 3; bj++) for (let bi = 0; bi < 3; bi++) {
        const [x0, x1] = BLOCKS[bi], [z0, z1] = BLOCKS[bj];
        if (bi === 1 && bj === 1) { flat(B.pavement, C(x0), C(z0), C(x1 + 1), C(z1 + 1), .02, 3); continue; }
        // pavement ring (2 cells) and grass inside
        flat(B.pavement, C(x0), C(z0), C(x1 + 1), C(z0 + 2), .03, 3); flat(B.pavement, C(x0), C(z1 - 1), C(x1 + 1), C(z1 + 1), .03, 3);
        flat(B.pavement, C(x0), C(z0 + 2), C(x0 + 2), C(z1 - 1), .03, 3); flat(B.pavement, C(x1 - 1), C(z0 + 2), C(x1 + 1), C(z1 - 1), .03, 3);
        flat(B.grass, C(x0 + 2), C(z0 + 2), C(x1 - 1), C(z1 - 1), .01, 5);
        // kerbs
        for (const [ax, az, bx, bz] of [[x0, z0, x1 + 1, z0], [x0, z1 + 1, x1 + 1, z1 + 1], [x0, z0, x0, z1 + 1], [x1 + 1, z0, x1 + 1, z1 + 1]]) box(B.solid, C(ax) - .06, 0, C(az) - .06, C(bx) + .06, .12, C(bz) + .06, [.22, .22, .21], 2, false);
      }
      // Lane lines.
      for (const [a, b] of ROADS) { const mid = C((a + b + 1) / 2); for (let s = 6; s < T - 6; s += 4) { flat(B.paint, mid - .07, s, mid + .07, s + 2, .015, 2); flat(B.paint, s, mid - .07, s + 2, mid + .07, .016, 2); } }
      // House floors (wood or tile), walls, ceilings, roofs.
      for (const f of L.floors) { const h = L.houses[f.house]; flat(h.id % 3 === 0 ? B.tile : B.wood, C(f.x0), C(f.z0), C(f.x1 + 1), C(f.z1 + 1), .02, h.id % 3 === 0 ? 1.6 : 2.4); }
      for (const w of L.walls) {
        const h = L.houses[w.house], tall = w.kind === 'inner' ? WALL_H : WALL_H * h.storeys, b = w.kind === 'inner' ? B.plaster : (h.id % 2 ? B.brick : B.plaster);
        const col = w.kind === 'inner' ? [.86, .84, .78] : h.color;
        box(b, C(w.x0), 0, C(w.z0), C(w.x1 + 1), tall, C(w.z1 + 1), col, 2.5);
        // the lintel over the door in this wall's line comes from the door cells below
      }
      for (const d of L.doors) {
        const h = L.houses[d.house], tall = WALL_H * h.storeys;
        const [a, b] = d.cells, x0 = C(Math.min(a[0], b[0])), x1 = C(Math.max(a[0], b[0]) + 1), z0 = C(Math.min(a[1], b[1])), z1 = C(Math.max(a[1], b[1]) + 1);
        box(h.id % 2 ? B.brick : B.plaster, x0, DOOR_H, z0, x1, tall, z1, h.color, 2.5);
        // the frame
        box(B.solid, x0 - (d.horiz ? .06 : 0), 0, z0 - (d.horiz ? 0 : .06), x0 + (d.horiz ? .06 : CELL), DOOR_H, z0 + (d.horiz ? CELL : .06), [.25, .2, .16], 2, false);
      }
      // Inside, every room is papered: inward faces along its walls (not across its doorways), one tint per house,
      // a darker dado below and a skirting board.
      const TINTS = [[.62, .56, .46], [.46, .54, .52], [.58, .5, .5], [.52, .52, .58], [.6, .58, .5], [.44, .46, .4]];
      for (const h of L.houses) for (const rm of h.rooms) {
        const tint = TINTS[(h.id * 7 + rm[0]) % TINTS.length], dado = tint.map(v => v * .62), e = .006;
        const solidAt = (x, z) => L.g[idx(x, z)] === WALL;
        const strip = (fixed, a, b, side) => {
          // side: 'n' wall above row rz0, 's' below rz1, 'w' left of rx0, 'e' right of rx1
          let k = a;
          while (k <= b) {
            const out = side === 'n' ? solidAt(k, fixed - 1) : side === 's' ? solidAt(k, fixed + 1) : side === 'w' ? solidAt(fixed - 1, k) : solidAt(fixed + 1, k);
            if (!out) { k++; continue; }
            let m = k; while (m + 1 <= b && (side === 'n' ? solidAt(m + 1, fixed - 1) : side === 's' ? solidAt(m + 1, fixed + 1) : side === 'w' ? solidAt(fixed - 1, m + 1) : solidAt(fixed + 1, m + 1))) m++;
            const p0 = C(k), p1 = C(m + 1);
            for (const [y0, y1, col] of [[0, .12, [.16, .12, .1]], [.12, 1.05, dado], [1.05, WALL_H, tint]]) {
              if (side === 'n') { const z = C(fixed) + e; quad(B.plaster, [p0, y0, z], [p1, y0, z], [p1, y1, z], [p0, y1, z], [0, 0, 1], col, [[p0 / 2.5, y0 / 2.5], [p1 / 2.5, y0 / 2.5], [p1 / 2.5, y1 / 2.5], [p0 / 2.5, y1 / 2.5]]); }
              else if (side === 's') { const z = C(fixed + 1) - e; quad(B.plaster, [p1, y0, z], [p0, y0, z], [p0, y1, z], [p1, y1, z], [0, 0, -1], col, [[p1 / 2.5, y0 / 2.5], [p0 / 2.5, y0 / 2.5], [p0 / 2.5, y1 / 2.5], [p1 / 2.5, y1 / 2.5]]); }
              else if (side === 'w') { const x = C(fixed) + e; quad(B.plaster, [x, y0, p1], [x, y0, p0], [x, y1, p0], [x, y1, p1], [1, 0, 0], col, [[p1 / 2.5, y0 / 2.5], [p0 / 2.5, y0 / 2.5], [p0 / 2.5, y1 / 2.5], [p1 / 2.5, y1 / 2.5]]); }
              else { const x = C(fixed + 1) - e; quad(B.plaster, [x, y0, p0], [x, y0, p1], [x, y1, p1], [x, y1, p0], [-1, 0, 0], col, [[p0 / 2.5, y0 / 2.5], [p1 / 2.5, y0 / 2.5], [p1 / 2.5, y1 / 2.5], [p0 / 2.5, y1 / 2.5]]); }
            }
            k = m + 1;
          }
        };
        strip(rm[1], rm[0], rm[2], 'n'); strip(rm[3], rm[0], rm[2], 's'); strip(rm[0], rm[1], rm[3], 'w'); strip(rm[2], rm[1], rm[3], 'e');
      }
      for (const h of L.houses) {
        const x0 = C(h.x0), z0 = C(h.z0), x1 = C(h.x1 + 1), z1 = C(h.z1 + 1), top = WALL_H * h.storeys;
        flat(B.plaster, x0 + C(1), z0 + C(1), x1 - C(1), z1 - C(1), WALL_H - .01, 3, [.62, .6, .56], true);
        // trim: a dark band under the eaves and a plinth
        box(B.solid, x0 - .05, top - .25, z0 - .05, x1 + .05, top, z1 + .05, h.color.map(v => v * .5), 2, false, 'sides');
        box(B.solid, x0 - .04, 0, z0 - .04, x1 + .04, .35, z1 + .04, [.3, .29, .28], 2, false, 'sides');
        // a gabled roof along the long side
        const along = (x1 - x0) >= (z1 - z0), over = .45, rise = Math.min(x1 - x0, z1 - z0) * .32, col = h.roof;
        if (along) {
          const zm = (z0 + z1) / 2, ya = top, yb = top + rise, xa = x0 - over, xb = x1 + over;
          quad(B.roof, [xa, ya, z1 + over], [xb, ya, z1 + over], [xb, yb, zm], [xa, yb, zm], [0, .7, .7], col, [[xa / 2, 0], [xb / 2, 0], [xb / 2, rise / 1.3], [xa / 2, rise / 1.3]]);
          quad(B.roof, [xb, ya, z0 - over], [xa, ya, z0 - over], [xa, yb, zm], [xb, yb, zm], [0, .7, -.7], col, [[xb / 2, 0], [xa / 2, 0], [xa / 2, rise / 1.3], [xb / 2, rise / 1.3]]);
          for (const [x, n] of [[x0, -1], [x1, 1]]) { const tri = [[x, top, z0], [x, top, z1], [x, yb, zm]]; const c = h.color; for (const v of (n > 0 ? [tri[0], tri[2], tri[1]] : tri)) { B.plaster.p.push(...v); B.plaster.n.push(n, 0, 0); B.plaster.u.push(v[2] / 2.5, v[1] / 2.5); B.plaster.c.push(c[0], c[1], c[2]); } }
        } else {
          const xm = (x0 + x1) / 2, ya = top, yb = top + rise, za = z0 - over, zb = z1 + over;
          quad(B.roof, [x1 + over, ya, za], [x1 + over, ya, zb], [xm, yb, zb], [xm, yb, za], [.7, .7, 0], col, [[za / 2, 0], [zb / 2, 0], [zb / 2, rise / 1.3], [za / 2, rise / 1.3]]);
          quad(B.roof, [x0 - over, ya, zb], [x0 - over, ya, za], [xm, yb, za], [xm, yb, zb], [-.7, .7, 0], col, [[zb / 2, 0], [za / 2, 0], [za / 2, rise / 1.3], [zb / 2, rise / 1.3]]);
          for (const [z, n] of [[z0, -1], [z1, 1]]) { const tri = [[x0, top, z], [x1, top, z], [xm, yb, z]]; const c = h.color; for (const v of (n < 0 ? [tri[0], tri[2], tri[1]] : tri)) { B.plaster.p.push(...v); B.plaster.n.push(0, 0, n); B.plaster.u.push(v[0] / 2.5, v[1] / 2.5); B.plaster.c.push(c[0], c[1], c[2]); } }
        }
        // a chimney on some
        if (h.id % 3 === 1) box(B.brick, x0 + 1, top, z0 + 1, x0 + 1.7, top + rise + 1.2, z0 + 1.7, [.55, .35, .3], 2);
        // a front step under the door
        const d = L.doors[h.door]; box(B.solid, d.x - (d.horiz ? .9 : .45) + d.out[0] * .45, 0, d.z - (d.horiz ? .45 : .9) + d.out[1] * .45, d.x + (d.horiz ? .9 : .45) + d.out[0] * .45, .14, d.z + (d.horiz ? .45 : .9) + d.out[1] * .45, [.26, .25, .24], 2, false);
      }
      // Furniture and street props.
      for (const p of L.props) {
        const x0 = C(p.x0), z0 = C(p.z0), x1 = C(p.x1 + 1), z1 = C(p.z1 + 1), parent = p.under ? 'below' : 'town';
        const b = parent === 'below' ? B.solid : B.solid;
        if (p.kind === 'tree') {
          const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
          box(b, cx - .16, 0, cz - .16, cx + .16, 2.6, cz + .16, [.24, .18, .13], 2, false);
          for (const [s, y] of [[1.6, 2.4], [1.25, 3.6], [.8, 4.6]]) { box(b, cx - s, y, cz - s, cx + s, y + 1.3, cz + s, [.13 + Math.random() * .05, .2 + Math.random() * .06, .14], 2, false); }
        } else if (p.kind === 'mast') {
          box(B.concrete, x0, 0, z0, x1, p.h, z1, [.7, .7, .68], 2);
          // the lattice: four legs, rings and diagonals, tapering to 24 m
          const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = 24;
          for (let i = 0; i < 12; i++) {
            const y = p.h + i * 2, w = 1.1 * (1 - i / 14), w2 = 1.1 * (1 - (i + 1) / 14);
            for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(B.metal, cx + sx * w - .05, y, cz + sz * w - .05, cx + sx * w2 + .05, y + 2, cz + sz * w2 + .05, [.5, .14, .1], 2, false);
            box(B.metal, cx - w2, y + 1.95, cz - w2, cx + w2, y + 2.02, cz - w2 + .05, [.55, .55, .55], 2, false);
            box(B.metal, cx - w2, y + 1.95, cz + w2 - .05, cx + w2, y + 2.02, cz + w2, [.55, .55, .55], 2, false);
          }
          box(B.metal, cx - .05, p.h + H, cz - .05, cx + .05, p.h + H + 3, cz + .05, [.6, .6, .6], 2, false);
          // the fuse box on its south face
          box(B.metal, L.MAST.use.x - .45, .3, z1, L.MAST.use.x + .45, 1.5, z1 + .3, [.3, .34, .3], 2, false);
        } else if (p.kind === 'bench') {
          box(b, x0, .4, z0 + .1, x1, .48, z1 - .1, p.color, 2, false); box(b, x0 + .1, 0, z0 + .2, x0 + .2, .4, z1 - .2, [.15, .15, .15], 2, false); box(b, x1 - .2, 0, z0 + .2, x1 - .1, .4, z1 - .2, [.15, .15, .15], 2, false);
        } else if (p.kind === 'bed') {
          box(b, x0 + .05, 0, z0 + .05, x1 - .05, .35, z1 - .05, [.3, .22, .16], 2); box(b, x0 + .1, .35, z0 + .1, x1 - .1, .55, z1 - .1, [.62, .6, .62], 2, false);
        } else if (p.kind === 'table') {
          box(b, x0 + .1, .72, z0 + .1, x1 - .1, .78, z1 - .1, p.color, 2, false);
          for (const [lx, lz] of [[x0 + .15, z0 + .15], [x1 - .22, z0 + .15], [x0 + .15, z1 - .22], [x1 - .22, z1 - .22]]) box(b, lx, 0, lz, lx + .07, .72, lz + .07, p.color, 2, false);
        } else if (p.kind === 'shelf') {
          box(b, x0 + .05, 0, z0 + .05, x1 - .05, p.h, z1 - .05, p.color, 2, false);
          for (let y = .4; y < p.h; y += .45) box(b, x0 + .02, y, z0 + .02, x1 - .02, y + .04, z1 - .02, [.6, .5, .4], 2, false);
        } else box(p.under ? B.solid : b, x0 + .04, 0, z0 + .04, x1 - .04, p.h, z1 - .04, p.color, 2, !p.under);
        if (p.under) { /* moved into the tunnel batch below */ }
      }
      // Cars: a body, a cabin, wheels; a few blood smears near them.
      for (const c of L.cars) {
        const x0 = C(c.x0) + .1, z0 = C(c.z0) + .1, x1 = C(c.x1 + 1) - .1, z1 = C(c.z1 + 1) - .1, col = c.color;
        box(B.metal, x0, .3, z0, x1, 1, z1, col, 2, false);
        if (c.horiz) box(B.metal, x0 + 1, 1, z0 + .15, x1 - 1.3, 1.45, z1 - .15, col.map(v => v * .4), 2, false);
        else box(B.metal, x0 + .15, 1, z0 + 1, x1 - .15, 1.45, z1 - 1.3, col.map(v => v * .4), 2, false);
        for (const [wx, wz] of c.horiz ? [[x0 + .6, z0 - .02], [x1 - .9, z0 - .02], [x0 + .6, z1 - .2], [x1 - .9, z1 - .2]] : [[x0 - .02, z0 + .6], [x0 - .02, z1 - .9], [x1 - .2, z0 + .6], [x1 - .2, z1 - .9]]) box(B.solid, wx, 0, wz, wx + (c.horiz ? .6 : .22), .6, wz + (c.horiz ? .22 : .6), [.05, .05, .05], 2, false);
        if (Math.random() < .5) flat(B.blood, x1 + rand(-.5, .5), z1 + rand(-.3, .3), x1 + rand(.8, 1.6), z1 + rand(.8, 1.8), .02, 2);
      }
      // Streetlamps: pole, arm, head.
      for (const s of L.streetlamps) {
        box(B.metal, s.x - .07, 0, s.z - .07, s.x + .07, 5, s.z + .07, [.16, .17, .18], 2, false);
        box(B.metal, s.x - .05 + Math.min(0, s.nx * 1.2), 4.9, s.z - .05 + Math.min(0, s.nz * 1.2), s.x + .05 + Math.max(0, s.nx * 1.2), 5, s.z + .05 + Math.max(0, s.nz * 1.2), [.16, .17, .18], 2, false);
      }
      // Blood: drag marks into a few houses, smears on the roads.
      for (let i = 0; i < 26; i++) { const x = rand(8, T - 8), z = rand(8, T - 8); flat(B.blood, x, z, x + rand(.5, 2.2), z + rand(.4, 1.4), .025, 2); }
      for (const h of L.houses) if (h.id % 4 === 0) { const d = L.doors[h.door]; for (let k = 0; k < 5; k++) { const x = d.x + d.out[0] * (k * .8 - 1.5) + rand(-.2, .2), z = d.z + d.out[1] * (k * .8 - 1.5) + rand(-.2, .2); flat(B.blood, x - .25, z - .25, x + .25, z + .25, .03, 2); } }
      // The skyline beyond the border: dead blocks of flats, black against the sky, a few windows lit.
      for (let i = 0; i < 40; i++) {
        const side = i % 4, k = (i >> 2) / 10, w = rand(8, 18), h = rand(12, 34), dpt = rand(8, 14);
        const a = -20 + k * (T + 40), off = rand(6, 22);
        const [x0, z0] = side === 0 ? [a, -off - dpt] : side === 1 ? [a, T + off] : side === 2 ? [-off - dpt, a] : [T + off, a];
        box(B.skyline, x0, 0, z0, x0 + (side < 2 ? w : dpt), h, z0 + (side < 2 ? dpt : w), [.03, .04, .06], 4, false);
      }
      const add = (k, m, p = town) => mesh(B[k], m, p);
      add('asphalt', M.asphalt); add('pavement', M.pavement); add('grass', M.grass); add('wood', M.wood); add('tile', M.tile);
      add('plaster', M.plaster); add('brick', M.brick); add('roof', M.roof); add('solid', M.solid); add('metal', M.metal);
      add('paint', M.paint); add('blood', M.blood); add('skyline', M.skyline);
      buildTunnels();
      buildDynamic();
      buildSky();
    }
    function buildTunnels() {
      const M = materials(), B = { concrete: batch(), wet: batch(), metal: batch(), solid: batch(), blood: batch() };
      // Walls where an open tunnel cell meets rock: run along rows and columns.
      const open = (x, z) => z >= UZ && z < D && x >= 0 && x < W && L.zone[idx(x, z)] === -3 && L.g[idx(x, z)] !== ROCK;
      for (let z = UZ; z < D; z++) for (let x = 0; x < W; x++) {
        if (!open(x, z)) continue;
        flat(B.wet, C(x), C(z), C(x + 1), C(z + 1), 0, 3);
        flat(B.concrete, C(x), C(z), C(x + 1), C(z + 1), TUNNEL_H, 3, [.45, .45, .42], true);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!open(x + dx, z + dz)) {
          const x0 = dx > 0 ? C(x + 1) : dx < 0 ? C(x) - .3 : C(x), x1 = dx > 0 ? C(x + 1) + .3 : dx < 0 ? C(x) : C(x + 1);
          const z0 = dz > 0 ? C(z + 1) : dz < 0 ? C(z) - .3 : C(z), z1 = dz > 0 ? C(z + 1) + .3 : dz < 0 ? C(z) : C(z + 1);
          box(B.concrete, x0, 0, z0, x1, TUNNEL_H, z1, [.66, .68, .62], 3, true, 'sides');
        }
      }
      // Pipes along the galleries, a ladder under every hatch, crates in the chambers.
      for (const gz of [L.GN, L.GS]) for (const y of [2.3, 2.6]) box(B.metal, C(6), y, C(gz) + .05 + (y - 2.3), C(W - 6), y + .16, C(gz) + .21 + (y - 2.3), [.35, .3, .22], 3, false);
      for (const h of L.hatches) { const u = h.under; for (let k = 0; k < 7; k++) box(B.metal, u.x - .3, .3 + k * .4, u.z - .04, u.x + .3, .34 + k * .4, u.z + .04, [.16, .15, .13], 2, false); box(B.metal, u.x - .32, 0, u.z - .05, u.x - .26, TUNNEL_H, u.z + .05, [.16, .15, .13], 2, false); box(B.metal, u.x + .26, 0, u.z - .05, u.x + .32, TUNNEL_H, u.z + .05, [.16, .15, .13], 2, false); }
      for (const p of L.props) if (p.under) box(B.solid, C(p.x0) + .04, 0, C(p.z0) + .04, C(p.x1 + 1) - .04, p.h, C(p.z1 + 1) - .04, p.color, 2, true);
      for (let i = 0; i < 22; i++) { const c = L.chambers[i % L.chambers.length], x = C(rand(c.x0, c.x1)), z = C(rand(c.z0, c.z1)); flat(B.blood, x, z, x + rand(.4, 1.6), z + rand(.4, 1.6), .02, 2); }
      mesh(B.wet, M.wet, below); mesh(B.concrete, M.concrete, below); mesh(B.metal, M.metal, below); mesh(B.solid, M.solid, below); mesh(B.blood, M.blood, below);
    }
    // Instanced things that change: doors, windows, lamp bulbs and their glows and pools, fuses, hatches.
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();
    let emitters = [];
    const _nearEmitters = [];
    function buildDynamic() {
      const M = materials();
      doorMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.door, L.doors.length); doorMesh.frustumCulled = false; town.add(doorMesh);
      L.doors.forEach(d => { d.swing = st.doors[d.id] ? 1 : 0; });
      const winGeo = new THREE.PlaneGeometry(1.05, 1.15);
      winMesh = new THREE.InstancedMesh(winGeo, M.window, L.windows.length); winMesh.frustumCulled = false; town.add(winMesh);
      L.windows.forEach((w, i) => { _q.setFromUnitVectors(_v.set(0, 0, 1), _s.set(w.nx, 0, w.nz)); _m.compose(_v.set(w.x, w.y, w.z), _q, _s.set(1, 1, 1)); winMesh.setMatrixAt(i, _m); });
      // Emitters: street lamps (orange), house lamps (warm), tunnel lamps (sick green), the mast (red).
      emitters = [];
      for (const s of L.streetlamps) emitters.push({ kind: 'street', x: s.x + s.nx * 1.15, y: 4.85, z: s.z + s.nz * 1.15, color: 0xffa24a, on: !s.dead, flicker: s.flicker, power: 1 });
      for (const l of L.lamps) emitters.push({ kind: 'house', house: l.house, x: l.x, y: l.y, z: l.z, color: 0xffd6a0, on: true, power: .9 });
      for (const gz of [L.GN, L.GS]) for (let x = 12; x < W - 10; x += 16) { const on = Math.random() > .25; emitters.push({ kind: 'tunnel', gallery: true, base: on, x: C(x), y: TUNNEL_H - .2, z: C(gz) + .35, color: 0x7aff9a, on, flicker: Math.random() < .4, power: .7 }); }
      for (const c of L.chambers) emitters.push({ kind: 'tunnel', x: C((c.x0 + c.x1 + 1) / 2), y: TUNNEL_H - .2, z: C((c.z0 + c.z1 + 1) / 2), color: c.kind === 'nest' ? 0xff3020 : 0xffc070, on: true, flicker: c.kind === 'nest', power: .8 });
      // The flares round the pad: dark until someone strikes one, then a spitting red light.
      for (const f of quests.flares) emitters.push({ kind: 'flare', flare: f.id, x: f.x, y: .35, z: f.z, color: 0xff2a14, on: false, flicker: false, power: 1 });
      const bulbGeo = new THREE.SphereGeometry(.14, 8, 6);
      const bulbs = new THREE.InstancedMesh(bulbGeo, M.bulb, emitters.length); bulbs.frustumCulled = false; group.add(bulbs);
      const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), M.glow, emitters.length); glow.frustumCulled = false; group.add(glow);
      const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), M.pool, emitters.length); pools.frustumCulled = false; group.add(pools);
      emitters.forEach((e, i) => { e.i = i; e.level = 1; });
      lampFx = { bulbs, glow, pools };
      glowMesh = glow; poolMesh = pools;
      // Fuses: a glowing cartridge on a stand.
      fuseFx.forEach(f => f.removeFromParent()); fuseFx = [];
      for (const f of fuses) { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .34, 10), M.fuse); c.rotation.z = Math.PI / 2; c.position.y = .9; g.add(c); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow.map, color: 0xffc040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(1.1); halo.position.y = .9; g.add(halo); g.position.set(f.x, 0, f.z); group.add(g); fuseFx.push(g); }
      // The errands: the map on the bus step, the key, the breaker box, the flares (each a small thing with a halo).
      if (questFx) for (const g of Object.values(questFx).flat()) g.removeFromParent();
      const halo = (color, size) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow.map, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); h.scale.setScalar(size); return h; };
      const item = (x, z, y, mesh, color, size) => { const g = new THREE.Group(); mesh.position.y = y; g.add(mesh); const h = halo(color, size); h.position.y = y; g.add(h); g.position.set(x, 0, z); group.add(g); return g; };
      const paper = new THREE.Mesh(new THREE.BoxGeometry(.42, .02, .3), new THREE.MeshStandardMaterial({ color: 0xd8cfa8, roughness: .9, emissive: 0x403820, emissiveIntensity: .6 }));
      const keyM = new THREE.Mesh(new THREE.TorusGeometry(.07, .022, 6, 12), M.fuse);
      const boxM = new THREE.Mesh(new THREE.BoxGeometry(.5, .7, .22), materials().metal);
      questFx = { map: item(quests.map.x, quests.map.z, .9, paper, 0xfff0c0, .55), key: item(quests.key.x, quests.key.z, .95, keyM, 0xffd060, .5),
        breaker: item(quests.breaker.x, quests.breaker.z, 1.2, boxM, 0xff3020, .4),
        flares: quests.flares.map(f => item(f.x, f.z, .18, new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .32, 8), new THREE.MeshStandardMaterial({ color: 0xb02010, emissive: 0x501008, roughness: .6 })), 0xff3018, .6)) };
      // Hatches: a square lid in the floor, a ring of light down in the tunnel under it.
      const hb = batch();
      for (const h of L.hatches) { box(hb, h.x - .42, 0, h.z - .42, h.x + .42, .05, h.z + .42, h.manhole ? [.18, .18, .2] : [.3, .2, .12], 2, false); box(hb, h.under.x - .45, TUNNEL_H - .05, h.under.z - .45, h.under.x + .45, TUNNEL_H, h.under.z + .45, [.2, .2, .2], 2, false); }
      mesh(hb, M.metal, group);
      // The landing pad: a ring of red lamps that comes alive when the helicopter is called.
      const ring = new THREE.InstancedMesh(new THREE.PlaneGeometry(.7, .7), M.beacon, 12); ring.frustumCulled = false;
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; _q.setFromEuler(_e.set(-Math.PI / 2, 0, 0)); _m.compose(_v.set(L.PAD.x + Math.sin(a) * PAD_R, .06, L.PAD.z + Math.cos(a) * PAD_R), _q, _s.set(1, 1, 1)); ring.setMatrixAt(i, _m); }
      padRing = ring; group.add(ring);
      const hbox = batch(); flat(hbox, L.PAD.x - PAD_R + .4, L.PAD.z - PAD_R + .4, L.PAD.x + PAD_R - .4, L.PAD.z + PAD_R - .4, .03, 9); mesh(hbox, materials().concrete, town);
      mastLamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow.map, color: 0xff2010, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      mastLamp.scale.setScalar(3); mastLamp.position.set(L.MAST.x, 1.1 + 24 + 3, L.MAST.z); group.add(mastLamp);
      heli = makeHeli(); heli.visible = false; group.add(heli);
    }
    function makeHeli() {
      const g = new THREE.Group(), b = batch();
      box(b, -1.1, 0, -2.6, 1.1, 1.9, 2.4, [.18, .22, .18], 2, false); box(b, -.25, .9, 2.4, .25, 1.4, 7.5, [.18, .22, .18], 2, false); box(b, -.1, 1.2, 7.2, .1, 2.4, 7.6, [.18, .22, .18], 2, false);
      box(b, -1.2, -.4, -2, -1.1, -.3, 2, [.1, .1, .1], 2, false); box(b, 1.1, -.4, -2, 1.2, -.3, 2, [.1, .1, .1], 2, false);
      mesh(b, materials().metal, g);
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(11, .06, .3), new THREE.MeshBasicMaterial({ color: 0x111111 })); rotor.position.y = 2.15; g.add(rotor); g.userData.rotor = rotor;
      const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: materials().glow.map, color: 0xfff4d0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); lamp.scale.setScalar(5); lamp.position.set(0, -.2, -2.6); g.add(lamp);
      return g;
    }
    // A sky dome (night blue to a sodium-stained horizon) and the moon.
    function buildSky() {
      const geo = new THREE.SphereGeometry(400, 24, 12), pos = geo.attributes.position, cols = [];
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 400, k = clamp01(y * 2.2); cols.push(.07 * (1 - k) + .012 * k, .065 * (1 - k) + .02 * k, .085 * (1 - k) + .05 * k); }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const sky = new THREE.Mesh(geo, materials().sky); sky.renderOrder = -10; sky.frustumCulled = false; town.add(sky); town.userData.sky = sky;
      const moon = new THREE.Sprite(materials().moon); moon.scale.setScalar(26); moon.position.set(-170, 150, -300); town.add(moon);
    }

    /* ---------- lights: a few real ones, moved between the nearest lamps ---------- */
    let lights = [], moon = null, lightT = 0;
    function makeLights() {
      if (lights.length) return;
      const n = quality() === 'low' ? 3 : 6;
      for (let i = 0; i < n; i++) { const l = new THREE.PointLight(0xffa050, 0, 14, 1.6); if (env.physical) env.physical(l, 2.4, 1.6); else l.userData.scale = 2.4; group.add(l); lights.push(l); }
      moon = new THREE.DirectionalLight(0x9ab8ff, 0); if (env.physical) env.physical(moon, 1); else moon.userData.scale = 1; moon.position.set(-60, 120, -90); group.add(moon); group.add(moon.target);
    }

    /* ---------- the creatures ---------- */
    const HC = typeof self !== 'undefined' && self.HollowCreatures, CR = HC ? HC.create(THREE) : null;
    const CAI = typeof self !== 'undefined' && self.HollowCreatureAI && self.HollowCreatureAI.createDread ? self.HollowCreatureAI : null;
    const dread = CAI ? CAI.createDread(THREE) : null;
    const creepy = () => !env.creepy || !!env.creepy();
    const EYES = { lurker: { at: [.06, 0, .08], size: .06, color: 0xe6eed8 }, grinner: { at: [.05, 0, .08], size: .06, color: 0xffd080 }, hound: { at: [.05, 0, .12], size: .05, color: 0xc4f0dc }, brute: { at: [.12, 0, .16], size: .1, color: 0xff6040 }, mimic: { at: [.05, 0, .08], size: .04, color: 0xffffff } };
    // The night town's own creatures keep their painted skins, darker under the town's lifted fill.
    const LOOK = { lurker: { tint: [.62, .6, .6], rough: .5 }, grinner: { tint: [.62, .58, .56], rough: .55 }, hound: { tint: [.52, .56, .58], rough: .42 }, brute: { tint: [.54, .55, .58], rough: .65 } };
    const rigs = new Map(); let loading = null;
    function load() {
      if (loading) return loading;
      if (typeof window === 'undefined' || !CR) { loading = Promise.resolve(); return loading; }
      loading = (async () => {
        const q = quality() === 'low' ? 'low' : 'high';
        await Promise.all([...new Set(KIND_IDS.map(k => KINDS[k].model).filter(Boolean))].map(async name => {
          try { rigs.set(name, await CR.load(name, q)); } catch (error) { console.warn('[The Hollow] city: creature skipped, using a stand-in:', name, error); }
        }));
        for (const e of bodies) dress(e);
      })().catch(error => { console.warn('[The Hollow] city: creatures unavailable:', error); });
      return loading;
    }
    // A cold moonlit rim round each creature's outline (view-facing fresnel, shared per material): the flat fill that
    // lifts the town would otherwise press the sculpts flat. Free of extra lights, so no shader count changes.
    const TSL = typeof self !== 'undefined' && self.TSL ? self.TSL : null;
    function rim(model) {
      if (!TSL || !TSL.normalView || !TSL.positionViewDirection) return;
      model.traverse(o => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material)) {
          if (!m || m.userData.rim || !('emissiveNode' in m)) continue;
          const { float, vec3, pow, dot, normalView, positionViewDirection } = TSL;
          const edge = pow(float(1).sub(dot(normalView, positionViewDirection).clamp(0, 1)), float(2.6));
          m.emissiveNode = vec3(.32, .42, .62).mul(edge).mul(.9); m.userData.rim = true; m.needsUpdate = true;
        }
      });
    }
    function standIn(type) {
      const K = KINDS[type], s = K.size / 2.2, g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: type === 'brute' ? 0x5a2a22 : 0x9a948c, roughness: .6 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(.24 * s, .95 * s, 4, 8), mat); body.position.y = 1.4 * s; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.18 * s, 10, 8), mat); head.position.set(0, 2.05 * s, .3 * s); g.add(head);
      for (const sx of [-1, 1]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(.06 * s, 1.2 * s, 4, 6), mat); a.position.set(sx * .32 * s, 1.2 * s, .25 * s); a.rotation.x = .5; g.add(a); const l = new THREE.Mesh(new THREE.CapsuleGeometry(.08 * s, .9 * s, 4, 6), mat); l.position.set(sx * .14 * s, .5 * s, 0); g.add(l); }
      return g;
    }
    function dress(e) {
      const K = KINDS[e.type];
      if (e.type === 'mimic') { if (!e.body && env.mimicBody) { e.body = env.mimicBody(e.name); } return; }
      const rig = rigs.get(K.model), head = e.g.userData.head;
      e.inner.clear(); e.mixer = null; e.actions = {}; e.headBone = null; e.current = null; e.cr = null; e.rig = null;
      if (head && head.parent !== e.g) { e.g.add(head); head.position.set(0, K.head, .15 * K.size / 2); head.quaternion.identity(); head.scale.setScalar(1); }
      if (rig && CR) {
        const b = CR.body(rig); CR.paint(b, LOOK[e.type], 'city:' + e.type);
        rim(b.model);
        e.inner.add(b.model); e.inner.scale.setScalar(K.size / rig.src);
        Object.assign(e, { cr: b, rig, mixer: b.mixer, actions: b.actions, headBone: b.headBone });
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
    function spawn(type, x, z, id, state = 'rise', name = '') {
      const K = KINDS[type], gr = new THREE.Group(), inner = new THREE.Group(); gr.add(inner); live.add(gr);
      const head = new THREE.Object3D(); head.position.set(0, K.head, .15 * K.size / 2); gr.add(head); gr.userData.head = head; gr.userData.headHeight = K.head;
      const e = { id: id || nextId++, kind: K.kind, voiceKind: K.kind, type, city: true, boss: !!K.boss, g: gr, inner, name,
        stats: { name: K.name, damage: K.damage, head: K.head, radius: K.radius, height: K.height }, deathLine: K.death,
        pos: new THREE.Vector3(x, 0, z), yaw: rand(0, 6.3), hp: K.hp, max: K.hp, state, t: 0, goal: null, wander: null, wanderT: 0, lost: 99,
        attackN: 0, seenAttack: 0, struck: 0, cool: 1, voiceT: rand(2, 6), tx: x, tz: z, tyaw: 0, hitAt: -9, dead: false, deadT: 0, mixer: null, actions: {}, current: null, stuck: 0, bashT: 0, stare: 0 };
      dress(e); bodies.push(e);
      if (state === 'rise' && env.voice && type !== 'mimic') env.voice(K.kind, 'wake', x, K.head, z, .7);
      return e;
    }
    const alive = () => bodies.filter(e => e.state !== 'dead');
    const cap = () => (quality() === 'low' ? 7 : 10) + Math.min(3, players - 1);
    function spawnIf(type, x, z) { if (alive().length >= cap()) return null; return spawn(type, x, z); }
    function fieldTo(x, z) {
      const cx = cellOf(x), cz = cellOf(z), key = cx + cz * W; let f = fields.get(key);
      if (f) { fields.delete(key); fields.set(key, f); return f; }
      if (fields.size >= 64) fields.delete(fields.keys().next().value);
      f = field(L, cx, cz); fields.set(key, f);
      return f;
    }
    function hear(x, z, r) { heard.push({ x, z, r }); }
    const markedTargets = targets => targets.filter(t => st.marked.some(m => m.id === t.id));
    const lookedAt = (e, list, dist) => list.some(t => !t.hidden && Math.hypot(t.x - e.pos.x, t.z - e.pos.z) < dist && (CAI ? CAI.looking(t.x, t.z, t.yaw || 0, true, e.pos.x, e.pos.z) : true) && clear(L, st.doors, t.x, t.z, e.pos.x, e.pos.z));
    function doorAhead(e, dx, dz) {
      const px = e.pos.x + dx * .9, pz = e.pos.z + dz * .9, cx = cellOf(px), cz = cellOf(pz);
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) { const i = idx(cx + ox, cz + oz); if (L.g[i] === DOOR && !st.doors[L.doorOf[i]]) return L.doorOf[i]; }
      return -1;
    }
    function think(e, dt, targets) {
      const K = KINDS[e.type]; e.t += dt; e.cool -= dt; e.voiceT -= dt;
      if (e.state === 'dead') { e.deadT += dt; return; }
      if (e.state === 'down') { if (e.t > K.down) { e.state = 'rise'; e.t = 0; e.hp = Math.round(K.hp * .45); e.dead = false; if (env.voice) env.voice(K.kind, 'wake', e.pos.x, K.head, e.pos.z, 1); } return; }
      if (e.state === 'rise') { if (e.t > 1.5) { e.state = 'roam'; e.t = 0; } return; }
      e.still = false;
      if (e.type === 'mimic') return mimicThink(e, dt, targets);
      // Who it can see; the marked (given away by the roll call) it always knows.
      let best = null, bd = Infinity;
      for (const t of targets) {
        if (t.hidden) continue;
        const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z), marked = st.marked.some(m => m.id === t.id);
        if (d < bd && (marked && underground(t.z) === underground(e.pos.z) || d < K.vision && (d < 2.2 || clear(L, st.doors, e.pos.x, e.pos.z, t.x, t.z)))) { bd = d; best = t; }
      }
      if (!best) { const m = markedTargets(targets)[0]; if (m) { best = m; bd = Math.hypot(m.x - e.pos.x, m.z - e.pos.z); } }
      if (best) { e.goal = { x: best.x, z: best.z }; e.lost = 0; if (e.state === 'roam') { e.state = 'hunt'; if (env.voice) env.voice(K.kind, 'spot', e.pos.x, K.head, e.pos.z, .9); } }
      else {
        e.lost += dt;
        for (const n of heard) if (Math.hypot(n.x - e.pos.x, n.z - e.pos.z) < n.r * K.hearing) { e.goal = { x: n.x, z: n.z }; e.state = 'hunt'; e.lost = Math.min(e.lost, 2); }
        if (e.state === 'hunt' && (e.lost > 9 || e.goal && Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z) < 1.2 && e.lost > 1)) { e.state = 'roam'; e.goal = null; }
      }
      if (e.state === 'attack') {
        const blows = K.blows || BLOWS;
        if (e.struck < blows.length - 1 && e.t >= blows[e.struck]) { e.struck++; e.attackN++; }
        if (e.t > blows[blows.length - 1]) { e.state = best ? 'hunt' : 'roam'; e.t = 0; }
      }
      if (best && bd < K.reach && Math.abs(underground(best.z) - underground(e.pos.z)) < 1) {
        e.yaw = angle(e.yaw, Math.atan2(best.x - e.pos.x, best.z - e.pos.z), Math.min(1, dt * 10));
        if (e.cool <= 0) { e.cool = K.cooldown; e.struck = 0; e.state = 'attack'; e.t = 0; if (env.voice) env.voice(K.kind, 'attack', e.pos.x, K.head, e.pos.z, .9); }
        return;
      }
      if (e.state === 'attack') return;
      // Caught in a survivor's eyes across the street: it stops dead and stares, then comes on in a lurch.
      if (CAI && e.state === 'hunt' && e.type !== 'hound' && best) {
        e.caught = CAI.caughtStep(e.caught, bd > 7 && lookedAt(e, targets, 30), dt, e.boss ? 1.2 : CAI.CAUGHT.budget);
        if (e.caught.still) { e.still = true; e.yaw = angle(e.yaw, Math.atan2(best.x - e.pos.x, best.z - e.pos.z), Math.min(1, dt * 8)); return; }
      }
      if (e.voiceT <= 0) { e.voiceT = rand(4, 9); if (env.voice) env.voice(K.kind, e.state === 'hunt' ? 'chase' : 'idle', e.pos.x, K.head, e.pos.z, .6); }
      let goal = e.state === 'hunt' ? e.goal : null;
      if (!goal) {
        e.wanderT -= dt;
        if (!e.wander || e.wanderT <= 0 || Math.hypot(e.wander.x - e.pos.x, e.wander.z - e.pos.z) < 1.4) { e.wander = wanderPoint(e); e.wanderT = rand(7, 14); }
        goal = e.wander;
      }
      // Bashing a shut door: it stands at it and beats on it until it gives.
      if (e.state === 'bash') {
        const d = e.bashDoor; if (d < 0 || st.doors[d]) { e.state = 'hunt'; e.t = 0; return; }
        e.bashT += dt; if (Math.floor(e.bashT / .55) !== Math.floor((e.bashT - dt) / .55)) { e.attackN++; hear(L.doors[d].x, L.doors[d].z, NOISE.bash); }
        if (e.bashT > (e.boss ? .9 : 2.4)) { st.doors[d] = 2; present({ type: 'broken', id: d }, true); e.state = 'hunt'; e.t = 0; }
        return;
      }
      const f = fieldTo(goal.x, goal.z), stp = downhill(L, st.doors, f, e.pos.x, e.pos.z, goal);
      if (stp.jump) { e.pos.x = stp.x; e.pos.z = stp.z; e.climbT = 1; if (env.voice) env.voice(K.kind, 'spot', e.pos.x, K.head, e.pos.z, .8); return; }
      const dx = stp.x - e.pos.x, dz = stp.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < .05) return;
      const speed = (e.state === 'hunt' ? K.chase : K.walk) * (e.caught && e.caught.lurch > 0 ? CAI.CAUGHT.speed : 1) * rush * (st.stage !== 'search' && e.state === 'hunt' ? 1.06 : 1);
      const k = Math.min(d, speed * dt), ox = e.pos.x, oz = e.pos.z;
      e.pos.x += dx / d * k; e.pos.z += dz / d * k;
      for (const o of bodies) if (o !== e && o.state !== 'dead' && o.type !== 'mimic') {
        const ex = e.pos.x - o.pos.x, ez = e.pos.z - o.pos.z, dd = Math.hypot(ex, ez), min = (KINDS[o.type].radius + K.radius) * .9;
        if (dd < min && dd > 1e-4) { e.pos.x += ex / dd * (min - dd) * .5; e.pos.z += ez / dd * (min - dd) * .5; }
      }
      resolve(L, st.doors, e.pos, K.radius);
      const moved = Math.hypot(e.pos.x - ox, e.pos.z - oz);
      e.stuck = moved < k * .25 ? e.stuck + dt : 0;
      if (e.stuck > .35) { const dId = doorAhead(e, dx / d, dz / d); if (dId >= 0) { e.state = 'bash'; e.bashDoor = dId; e.bashT = 0; e.stuck = 0; e.yaw = Math.atan2(L.doors[dId].x - e.pos.x, L.doors[dId].z - e.pos.z); return; } }
      if (e.stuck > 2) { e.wander = null; e.stuck = 0; }
      e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
    }
    function wanderPoint(e) {
      const under = underground(e.pos.z);
      for (let i = 0; i < 20; i++) {
        let x, z;
        if (under) { const c = L.chambers[Math.random() * L.chambers.length | 0]; x = C(rand(c.x0 - 30, c.x1 + 30)); z = C(rand(UZ + 8, D - 8)); }
        else if (e.type === 'lurker' && Math.random() < .6) { const h = L.houses[Math.random() * L.houses.length | 0]; x = h.lamp.x; z = h.lamp.z; }
        else { x = e.pos.x + rand(-24, 24); z = e.pos.z + rand(-24, 24); }
        const cx = cellOf(x), cz = cellOf(z); if (cx < 2 || cz < 2 || cx >= W - 2 || cz >= D - 2) continue;
        if (L.g[idx(cx, cz)] === OPEN) return { x: at(cx), z: at(cz) };
      }
      return { x: e.pos.x, z: e.pos.z };
    }
    // The Mimic: walks like one of you, stops in doorways and looks at you. Come close, or hold your eyes on it too
    // long, and it comes apart.
    function mimicThink(e, dt, targets) {
      const K = KINDS.mimic;
      let near = null, nd = Infinity;
      for (const t of targets) { if (t.hidden) continue; const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z); if (d < nd && underground(t.z) === underground(e.pos.z)) { nd = d; near = t; } }
      const seen = near && nd < MIMIC.look && lookedAt(e, targets, MIMIC.look);
      e.stare = seen ? e.stare + dt : Math.max(0, e.stare - dt * .5);
      if (near && (nd < MIMIC.reveal || e.stare > MIMIC.stare || e.hitAt > vis - 1)) { reveal(e); return; }
      // Keep a distance: drift toward a survivor until about 12 m, then stand and watch.
      let goal = null;
      if (near && nd < 26) {
        e.yaw = angle(e.yaw, Math.atan2(near.x - e.pos.x, near.z - e.pos.z), Math.min(1, dt * 3));
        if (nd > 12) goal = { x: near.x, z: near.z }; else { e.still = true; e.moving = false; return; }
      } else {
        e.wanderT -= dt; if (!e.wander || e.wanderT <= 0 || Math.hypot(e.wander.x - e.pos.x, e.wander.z - e.pos.z) < 1.4) { e.wander = wanderPoint(e); e.wanderT = rand(8, 16); }
        goal = e.wander;
      }
      const f = fieldTo(goal.x, goal.z), stp = downhill(L, st.doors, f, e.pos.x, e.pos.z, goal);
      if (stp.jump) { e.pos.x = stp.x; e.pos.z = stp.z; return; }
      const dx = stp.x - e.pos.x, dz = stp.z - e.pos.z, d = Math.hypot(dx, dz); if (d < .05) return;
      const k = Math.min(d, K.walk * dt); e.pos.x += dx / d * k; e.pos.z += dz / d * k; resolve(L, st.doors, e.pos, K.radius);
      if (!near || nd >= 26) e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6));
      e.moving = true;
    }
    function reveal(e) {
      e.state = 'dead'; e.deadT = 99; e.revealed = true;
      const m = spawn('lurker', e.pos.x, e.pos.z, 0, 'hunt'); m.yaw = e.yaw; m.lost = 0;
      const t = lastTargets.slice().sort((a, b) => Math.hypot(a.x - e.pos.x, a.z - e.pos.z) - Math.hypot(b.x - e.pos.x, b.z - e.pos.z))[0];
      if (t) m.goal = { x: t.x, z: t.z };
      present({ type: 'reveal', x: e.pos.x, z: e.pos.z, name: e.name }, true);
    }
    function farPoint(targets, under) {
      for (let i = 0; i < 30; i++) {
        const x = rand(4, W - 4), z = under ? rand(UZ + 6, D - 6) : rand(4, W - 4), cx = Math.floor(x), cz = Math.floor(z);
        if (L.g[idx(cx, cz)] !== OPEN || L.zone[idx(cx, cz)] >= 0 && !under && Math.random() < .5) continue;
        const px = at(cx), pz = at(cz);
        if (targets.every(t => Math.hypot(t.x - px, t.z - pz) > 22 && !clear(L, st.doors, t.x, t.z, px, pz))) return { x: px, z: pz };
      }
      return null;
    }

    /* ---------- what happens, shown and heard ---------- */
    const say = text => { if (!quiet && env.msg) env.msg(text, 3.2); };
    const announce = (title, kicker, tone, duration = 3) => { if (!quiet && env.banner) env.banner(title, { tone, kicker, duration }); };
    function present(ev, host) {
      const t = ev.type;
      if (t === 'fuse') { const f = fuses[ev.id]; if (fuseFx[ev.id]) fuseFx[ev.id].visible = false; announce(`FUSE ${ev.n} / ${FUSES}`, ev.n < FUSES ? 'Something heard you take it' : 'All four. Get them to the radio mast in the square', ev.n < FUSES ? 'warn' : 'objective', 2.6); clank(f.x, f.z); if (host) hear(f.x, f.z, NOISE.fuse * 3); }
      else if (t === 'map') { announce('THE TOWN MAP', 'The fuses, the boarded house and the tunnel breaker are marked on it', 'objective', 3.4); clank(quests.map.x, quests.map.z); }
      else if (t === 'key') { announce('A HOUSE KEY', 'It opens the boarded house', 'objective', 2.8); clank(quests.key.x, quests.key.z); if (host) hear(quests.key.x, quests.key.z, NOISE.fuse * 2); }
      else if (t === 'locked') { const d = L.doors[ev.id]; say('Locked. The key is somewhere else in town'); if (d) clank(d.x, d.z); }
      else if (t === 'sealed') say('Sealed. No power down here: find the breaker');
      else if (t === 'breaker') { announce('TUNNEL POWER ON', 'The lights are back below, and so is everything that sleeps there', 'danger', 3.4); radio(); if (env.shake) env.shake(.25); if (host) { hear(quests.breaker.x, quests.breaker.z, NOISE.mast); waveT = Math.min(waveT, 4); } }
      else if (t === 'flare') { const f = quests.flares[ev.id]; announce(`FLARE ${ev.n} / ${FLARES}`, ev.n < FLARES ? 'It burns bright. Everything can see it' : 'It sees you. It is coming down', ev.n < FLARES ? 'warn' : 'objective', 2.6); if (f) { clank(f.x, f.z); if (host) hear(f.x, f.z, NOISE.door * 2); } }
      else if (t === 'landed') announce('IT IS ON THE PAD', 'Get aboard. Now', 'objective', 3);
      else if (t === 'call') { announce('THE MAST IS CALLING', `Hold on. The helicopter needs ${players > 1 ? HOLD.coop : HOLD.solo} seconds to find you`, 'danger', 4); radio(); if (host) { hear(L.MAST.x, L.MAST.z, NOISE.mast); waveT = 6; } }
      else if (t === 'evac') { announce('THE HELICOPTER IS HERE', `It cannot see the pad. Light the ${FLARES} flares round it`, 'objective', 4); if (heli) heli.visible = true; }
      else if (t === 'gone') announce('IT LEFT WITHOUT YOU', 'The rotors fade over the roofs', 'danger', 4);
      else if (t === 'roll') { rollShown = true; announce('WHO IS ALIVE?', `Get inside a lit house. ${ROLL.window} seconds`, 'danger', 3.6); siren(); }
      else if (t === 'rollEnd') {
        rollShown = false;
        const me = env.local && env.local(), myId = env.myId ? env.myId() : 'me';
        const out = ev.out.includes(myId);
        if (out) announce('YOU DID NOT ANSWER', 'They know where you are now. Run', 'danger', 3.2); else announce('ANSWERED', ev.out.length ? `${ev.out.length} of you stayed in the dark` : 'Everyone is in the light. For now', 'objective', 2.4);
        void me;
      }
      else if (t === 'lamp') { const e = emitters.find(m => m.kind === 'house' && m.house === ev.house); if (e) { e.pop = 1; popSound(e.x, e.z); } }
      else if (t === 'open' || t === 'shut') { const d = L.doors[ev.id]; creak(d.x, d.z, t === 'shut'); if (host) hear(d.x, d.z, NOISE.door); }
      else if (t === 'broken') { const d = L.doors[ev.id]; crash(d.x, d.z); if (env.shake) { const me = env.local && env.local(); if (me && Math.hypot(me.x - d.x, me.z - d.z) < 8) env.shake(.4); } }
      else if (t === 'reveal') { announce('THAT WAS NOT THEM', `It wore ${ev.name || 'a survivor'}'s face`, 'danger', 3); shriek(ev.x, ev.z); if (env.blood) env.blood(ev.x, 1.4, ev.z, null, 2); if (env.shake) env.shake(.35); }
      else if (t === 'butcher') announce('THE BUTCHER', 'Something big heard the radio', 'danger', 3);
    }

    /* ---------- sound: synthesized, nothing to load ---------- */
    let A = null;
    function audio() { if (!A && env.audio) A = env.audio(); return A; }
    function tone(type, f0, f1, dur, peak, delay = 0, pan = 0) {
      const a = audio(); if (!a) return; const { ac, out } = a, t = ac.currentTime + delay;
      const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + Math.min(.05, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out); o.start(t); o.stop(t + dur + .05);
    }
    function whoosh(freq, dur, peak, delay = 0, q = 1, to = freq, pan = 0) {
      const a = audio(); if (!a || !a.noise) return; const { ac, out, noise: buf } = a, t = ac.currentTime + delay;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + dur * .2); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      s.connect(f); f.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out); s.start(t, Math.random()); s.stop(t + dur + .05);
    }
    function place(x, z, range) { const me = env.local && env.local(); if (!me) return [1, 0]; const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), v = Math.max(0, 1 - d / range); const a = Math.atan2(dx, dz) - me.yaw; return [v * v, Math.max(-1, Math.min(1, -Math.sin(a)))]; }
    function siren() { for (let i = 0; i < 5; i++) { tone('sawtooth', 420, 820, 1.6, .05, i * 3.2); tone('sawtooth', 820, 420, 1.6, .05, i * 3.2 + 1.6); tone('sine', 210, 410, 1.6, .05, i * 3.2); } }
    function radio() { for (let i = 0; i < 6; i++) { whoosh(1800, .4, .05, i * .5, 3); tone('square', 880, 880, .12, .03, i * .5 + .2); } }
    function popSound(x, z) { const [v, pan] = place(x, z, 40); if (v < .01) return; tone('square', 2400, 300, .08, .12 * v, 0, pan); whoosh(4000, .3, .08 * v, 0, 2, 900, pan); }
    function creak(x, z, shut) { const [v, pan] = place(x, z, 25); if (v < .01) return; tone('sawtooth', shut ? 160 : 220, shut ? 90 : 340, .45, .03 * v, 0, pan); if (shut) { tone('square', 90, 50, .18, .08 * v, .4, pan); whoosh(300, .25, .08 * v, .4, 1, 120, pan); } }
    function crash(x, z) { const [v, pan] = place(x, z, 55); tone('square', 120, 40, .5, .14 * (.2 + v), 0, pan); whoosh(900, .8, .16 * (.2 + v), 0, .8, 200, pan); for (let i = 0; i < 5; i++) whoosh(rand(1500, 3000), .08, .06 * v, rand(0, .3), 4, 800, pan); }
    function bang(x, z) { const [v, pan] = place(x, z, 45); if (v < .01) return; tone('square', 100, 55, .25, .12 * v, 0, pan); whoosh(500, .3, .1 * v, 0, 1, 150, pan); }
    function clank(x, z) { const [v, pan] = place(x, z, 30); tone('triangle', 1200, 900, .2, .05 * (.3 + v), 0, pan); }
    function shriek(x, z) { const [v, pan] = place(x, z, 60); for (const f of [900, 1350, 1700]) tone('sawtooth', f, f * .5, 1.1, .05 * (.3 + v), 0, pan); whoosh(2400, 1.2, .1 * (.3 + v), 0, 3, 600, pan); }
    let ambT = 3, rotorT = 0;
    function ambience(dt) {
      ambT -= dt; if (ambT > 0) return; ambT = rand(5, 11);
      const me = env.local && env.local(), under = me && underground(me.z);
      if (under) { whoosh(rand(120, 300), rand(2, 4), .03, 0, .7, 80, rand(-.6, .6)); if (Math.random() < .4) tone('sine', rand(40, 70), 30, 3, .05); }
      else { whoosh(rand(300, 700), rand(3, 6), .025, 0, .5, 200, rand(-1, 1)); if (Math.random() < .3) for (let i = 0; i < 3; i++) tone('triangle', 520, 480, .25, .015, i * .35, rand(-1, 1)); }
    }

    /* ---------- update ---------- */
    function lead(age) { return age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25)); }
    function reckonFrame(e, x, z, ts) {
      if (!Number.isFinite(ts)) { e.vx = e.vz = 0; e.age = 0; return; }
      if (Number.isFinite(e.hostTs) && ts > e.hostTs) { const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && Math.hypot(vx, vz) < 12; e.vx = ok ? vx : 0; e.vz = ok ? vz : 0; }
      else if (!Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
      e.hostTs = ts; e.age = 0;
    }
    let rush = 1;
    function update(dt, ctx = {}) {
      if (!shown || !L) return;
      dt = Math.min(dt, .1); frameN++; vis += dt;
      const targets = ctx.targets || [];
      lastTargets = targets; authoritative = ctx.authoritative !== false; players = Math.max(1, ctx.players || 1); st.players = players;
      rush = Number.isFinite(ctx.pace) && ctx.pace > 0 ? ctx.pace : 1;
      makeLights();
      const me = ctx.local || (env.local && env.local());
      if (authoritative) {
        for (const t of targets) {
          const key = t.id || (t.local ? 'me' : 'x'), shots = t.shots || 0, was = shotSeen.has(key) ? shotSeen.get(key) : shots;
          if (shots > was) hear(t.x, t.z, NOISE.shot);
          shotSeen.set(key, shots);
          if (frameN % 15 === 0) { const r = t.crouching || t.crouch ? NOISE.crouch : t.running || t.run ? NOISE.run : t.moving ? NOISE.walk : 0; if (r) hear(t.x, t.z, r); }
        }
        for (const ev of step(L, st, { dt, targets })) present(ev, true);
        // New ones come out of the dark from time to time; the call brings them in waves.
        spawnT -= dt;
        if (spawnT <= 0) { spawnT = rand(40, 60) - (players - 1) * 5; const under = Math.random() < .35, p = farPoint(targets, under); if (p) spawnIf(under ? 'hound' : Math.random() < .5 ? 'grinner' : 'lurker', p.x, p.z); }
        if (st.stage === 'call' || st.stage === 'evac') {
          waveT -= dt;
          if (waveT <= 0) { waveT = rand(11, 16) - (players - 1) * 1.5; for (let i = 0; i < 1 + (players > 1 ? 1 : 0); i++) { const p = farPoint(targets, false); if (p) { const e = spawnIf(Math.random() < .6 ? 'grinner' : 'lurker', p.x, p.z); if (e) { e.state = 'hunt'; e.goal = { x: L.MAST.x, z: L.MAST.z }; e.lost = 0; } } } }
          if (!butcher && st.stage === 'call' && st.hold > 20) { butcher = true; const p = farPoint(targets, false); if (p) { const e = spawn('brute', p.x, p.z); e.goal = { x: L.MAST.x, z: L.MAST.z }; } present({ type: 'butcher' }, true); }
        }
        if (!mimicSpawned && st.mimic <= 0) {
          mimicSpawned = true;
          const names = env.names ? env.names() : ['Survivor'];
          const p = farPoint(targets, false) || { x: L.START.x, z: L.START.z - 20 };
          spawn('mimic', p.x, p.z, 0, 'roam', names[Math.random() * names.length | 0] || 'Survivor');
        }
        for (const e of bodies) think(e, dt, targets);
        heard.length = 0;
        for (let i = bodies.length - 1; i >= 0; i--) if (bodies[i].state === 'dead' && bodies[i].deadT > 7) { removeBody(bodies[i]); bodies.splice(i, 1); }
      } else {
        st.clock += dt;
        if (st.stage === 'call') st.hold += dt; else if (st.stage === 'evac') st.evacLeft = Math.max(0, st.evacLeft - dt);
        if (st.roll.open > 0) st.roll.open = Math.max(0, st.roll.open - dt); else st.roll.next -= dt;
        for (const e of bodies) {
          e.t += dt;
          if (e.state === 'dead') { e.deadT += dt; continue; }
          const k = Math.min(1, dt * 10), ahead = e.state === 'down' ? 0 : lead(e.age = (e.age || 0) + dt);
          if (Math.hypot(e.tx - e.pos.x, e.tz - e.pos.z) > 8) { e.pos.x = e.tx; e.pos.z = e.tz; }
          e.pos.x += (e.tx + (e.vx || 0) * ahead - e.pos.x) * k; e.pos.z += (e.tz + (e.vz || 0) * ahead - e.pos.z) * k; e.yaw = angle(e.yaw, e.tyaw, k);
          e.moving = e.state === 'roam' || e.state === 'hunt';
        }
      }
      // Blows land on whoever is in reach when they fall, judged on each survivor's own screen; a door being beaten.
      for (const e of bodies) if (e.attackN !== e.seenAttack) {
        e.seenAttack = e.attackN;
        const K = KINDS[e.type];
        if (e.state === 'bash') { bang(e.pos.x, e.pos.z); continue; }
        if (me && e.state !== 'dead' && e.state !== 'down' && underground(me.z) === underground(e.pos.z) && Math.hypot(me.x - e.pos.x, me.z - e.pos.z) < K.reach + .55) { if (env.hurt) env.hurt(e, K.damage / ((K.blows || BLOWS).length - 1)); }   // (two chops share it)
        whoosh(e.boss ? 300 : 700, .35, .05, 0, 2, 150);
      }
      ambience(dt);
      show(dt, ctx, me);
    }
    function removeBody(e) { live.remove(e.g); if (e.body && env.releaseMimic) env.releaseMimic(e.body); e.body = null; }

    function show(dt, ctx, me) {
      const M = materials(), v = ctx.viewer || me, vx = v ? v.x : L.START.x, vz = v ? v.z : L.START.z, under = underground(vz);
      // Only the half you are in is drawn.
      town.visible = !under; below.visible = under;
      // Doors swing to their state (a broken one hangs off its hinges).
      let doorDirty = false;
      for (let i = 0; i < L.doors.length; i++) {
        const d = L.doors[i], want = st.doors[i] ? 1 : 0, broken = st.doors[i] === 2;
        if (Math.abs(want - d.swing) <= 1e-4 && d.wasBroken === broken) continue;
        doorDirty = true;
        d.swing += (want - d.swing) * Math.min(1, dt * 6);
        if (Math.abs(want - d.swing) <= 1e-4) d.swing = want;
        d.wasBroken = broken;
        const hinge = d.cells[0], hx = hinge[0] * CELL + (d.horiz ? 0 : CELL / 2), hz = hinge[1] * CELL + (d.horiz ? CELL / 2 : 0);
        const a = d.swing * (Math.PI / 2) * .92 * (d.out[0] + d.out[1] > 0 ? 1 : -1) + (broken ? .3 : 0), len = CELL * 2;
        const dirx = d.horiz ? Math.cos(a) : Math.sin(a), dirz = d.horiz ? -Math.sin(a) : Math.cos(a);
        _q.setFromEuler(_e.set(broken ? .25 : 0, (d.horiz ? 0 : Math.PI / 2) + (d.horiz ? a : -a) * 1, broken ? .1 : 0));
        _m.compose(_v.set(hx + dirx * len / 2, DOOR_H / 2 - (broken ? .2 : 0), hz + dirz * len / 2), _q, _s.set(len - .05, DOOR_H - .05, .07));
        doorMesh.setMatrixAt(i, _m);
      }
      if (doorDirty) doorMesh.instanceMatrix.needsUpdate = true;
      // Windows: warm where the house is lit, a dying flicker on the one just broken, black glass elsewhere.
      if (frameN % 6 === 0 || frameN < 3) {
        L.windows.forEach((w, i) => {
          const on = st.lamps[w.house], e = emitters[L.streetlamps.length + w.house], pop = e && e.pop > 0;
          if (pop) _c.setRGB(Math.random() < .5 ? 1.4 : .05, Math.random() < .5 ? 1.0 : .03, .4);
          else if (on && !w.upper) _c.setRGB(1.25, .82, .42); else if (on) _c.setRGB(.5, .32, .16); else _c.setRGB(.035, .045, .06);
          winMesh.setColorAt(i, _c);
        });
        if (winMesh.instanceColor) winMesh.instanceColor.needsUpdate = true;
      }
      // Lamps: bulbs, glow cards facing the eye, pools of light on the ground.
      const cam = ctx.camera;
      for (const e of emitters) {
        if (e.kind === 'house') { e.on = !!st.lamps[e.house]; if (e.pop > 0) { e.pop -= dt; } }
        else if (e.gallery) e.on = e.base && !!st.breaker;
        else if (e.kind === 'flare') { e.on = !!st.flares[e.flare]; e.flicker = true; }
        const fl = e.flicker ? (Math.sin(vis * 23 + e.i) > -.2 || Math.random() < .3 ? 1 : .15) : 1;
        e.level = e.on ? fl * (e.pop > 0 ? (Math.random() < .5 ? 1.4 : 0) : 1) : 0;
        const hidden = underground(e.z) !== under;
        _m.compose(_v.set(e.x, e.y, e.z), _q.identity(), _s.setScalar(hidden || e.level <= 0 ? 0 : 1)); lampFx.bulbs.setMatrixAt(e.i, _m);
        _c.setHex(e.color).multiplyScalar(e.level > 0 ? 1.5 : 0); lampFx.bulbs.setColorAt(e.i, _c);
        if (cam) _q.copy(cam.quaternion); else _q.identity();
        const gs = (e.kind === 'street' ? 2.2 : e.kind === 'house' ? 1.4 : e.kind === 'flare' ? 2.4 : 1.2) * (hidden ? 0 : e.level);
        _m.compose(_v.set(e.x, e.y - .1, e.z), _q, _s.set(gs, gs, gs)); lampFx.glow.setMatrixAt(e.i, _m);
        _c.setHex(e.color).multiplyScalar(.35); lampFx.glow.setColorAt(e.i, _c);
        _q.setFromEuler(_e.set(-Math.PI / 2, 0, 0)); const ps = (e.kind === 'street' ? 9 : e.kind === 'house' ? 6 : 5) * (hidden ? 0 : e.level > 0 ? 1 : 0);
        _m.compose(_v.set(e.x, e.kind === 'tunnel' ? .03 : .04, e.z), _q, _s.set(ps, ps, 1)); lampFx.pools.setMatrixAt(e.i, _m);
        _c.setHex(e.color).multiplyScalar(e.kind === 'house' ? .16 : .24); lampFx.pools.setColorAt(e.i, _c);
      }
      for (const k of ['bulbs', 'glow', 'pools']) { lampFx[k].instanceMatrix.needsUpdate = true; if (lampFx[k].instanceColor) lampFx[k].instanceColor.needsUpdate = true; }
      // The real lights go to the nearest lit lamps, every fifth of a second.
      lightT -= dt;
      if (lightT <= 0) {
        lightT = .2;
        _nearEmitters.length = 0;
        for (let i = 0; i < emitters.length; i++) {
          const e = emitters[i]; if (!e.on || underground(e.z) !== under) continue;
          const dx = e.x - vx, dz = e.z - vz, d2 = dx * dx + dz * dz;
          if (d2 < 1156) { e._d2 = d2; _nearEmitters.push(e); }
        }
        _nearEmitters.sort((a, b) => a._d2 - b._d2);
        for (let i = 0; i < lights.length; i++) {
          const l = lights[i], p = _nearEmitters[i]; l.userData.e = p || null;
          if (p) { l.position.set(p.x, p.y - .3, p.z); l.color.setHex(p.color, THREE.LinearSRGBColorSpace); l.distance = p.kind === 'street' ? 16 : 11; }
        }
      }
      for (const l of lights) { const e = l.userData.e; light(l, e ? e.level * (e.kind === 'street' ? 1.1 : e.kind === 'house' ? 1 : .8) : 0); }
      if (moon) light(moon, under ? 0 : .5);
      // Fuses turn; the mast's red lamp blinks, steadier once it calls; the pad lights up.
      if (questFx) {
        const show = (g, on, y0, k) => { g.visible = on && underground(g.position.z) === under; if (g.visible) { g.children[0].rotation.y += dt * 1.5; g.children[1].material.opacity = .55 + .45 * Math.sin(vis * 3 + k); } };
        show(questFx.map, !st.map, .9, 0); show(questFx.key, !st.key, .95, 1); show(questFx.breaker, true, 1.2, 2);
        questFx.breaker.children[0].rotation.y = 0; questFx.breaker.children[1].material.color.setHex(st.breaker ? 0x40ff70 : 0xff3020);
        questFx.flares.forEach((g, i) => { const lit = !!st.flares[i]; g.visible = !under && (st.stage === 'evac' || lit); g.children[1].scale.setScalar(lit ? 1.6 + Math.random() * .5 : .6); g.children[1].material.opacity = lit ? 1 : .5 + .5 * Math.sin(vis * 5 + i); });
      }
      fuseFx.forEach((g, i) => { g.visible = !st.fuses[i] && underground(fuses[i].z) === under; g.children[0].rotation.y += dt * 2; g.children[0].position.y = .9 + Math.sin(vis * 2 + i) * .06; });
      if (mastLamp) { const blink = st.stage === 'search' ? (Math.sin(vis * 2.2) > .6 ? 1 : 0) : .7 + .3 * Math.sin(vis * 8); mastLamp.material.opacity = blink; mastLamp.visible = !under; }
      if (padRing) { padRing.visible = !under && st.stage !== 'search'; padRing.material.opacity = st.stage === 'evac' ? .6 + .4 * Math.sin(vis * 6) : .35; }
      // The helicopter: comes down over the pad, waits, lifts away.
      if (heli) {
        const on = st.stage === 'evac' || st.stage === 'gone'; heli.visible = on && !under;
        if (on) { const left = st.stage === 'gone' ? -1 : st.evacLeft, land = st.stage === 'gone' ? 1 : clamp01(st.landT / LAND), lift = st.stage === 'gone' ? 1 : 0; heli.position.set(L.PAD.x, .5 + (1 - land) * 26 + lift * 40, L.PAD.z); void left; heli.userData.rotor.rotation.y += dt * 30; rotorT -= dt; if (rotorT <= 0) { rotorT = .09; const [vv] = place(heli.position.x, heli.position.z, 90); whoosh(180, .12, .07 * (.2 + vv), 0, 1.4, 120); } }
      }
      // Bodies: place, pose, the Mimic's borrowed body.
      const eye = me ? { x: me.x, z: me.z, yaw: me.yaw, torch: true } : null;
      for (const e of bodies) {
        const K = KINDS[e.type], f = e.g, s = e.state;
        f.position.set(e.pos.x, 0, e.pos.z); f.rotation.y = e.yaw;
        f.visible = underground(e.pos.z) === under && !(s === 'dead' && e.deadT > 6.5);
        const moved = e.px === undefined ? 0 : Math.hypot(e.pos.x - e.px, e.pos.z - e.pz) / Math.max(dt, 1e-3);
        const vxm = e.px === undefined ? 0 : (e.pos.x - e.px) / Math.max(dt, 1e-3), vzm = e.px === undefined ? 0 : (e.pos.z - e.pz) / Math.max(dt, 1e-3);
        e.px = e.pos.x; e.pz = e.pos.z; e.spd = (e.spd || 0) + (Math.min(moved, 12) - (e.spd || 0)) * (1 - Math.exp(-dt * 6));
        if (e.type === 'mimic') {
          if (!e.body && env.mimicBody) e.body = env.mimicBody(e.name);
          if (e.body) e.body.pose({ x: e.pos.x, z: e.pos.z, yaw: e.yaw, vx: Math.abs(vxm) > 8 ? 0 : vxm, vz: Math.abs(vzm) > 8 ? 0 : vzm, visible: f.visible && s !== 'dead', name: e.name }, dt);
          continue;
        }
        const far = !eye || Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z) > 5;
        const mdt = dread ? dread.hold(e, f, dt, creepy() && far && (s === 'hunt' || s === 'roam' && e.type !== 'hound')) : dt;
        if (dread && (!e.rig || e.rig.info.eyes)) dread.shine(e, eye, EYES[e.type], s === 'hunt' || s === 'attack' || s === 'bash' ? 1 : s === 'roam' ? .6 : 0, (ax, az, bx, bz) => clear(L, st.doors, ax, az, bx, bz));
        if (e.mixer) {
          const has = n => !!e.actions[n];
          const stp = (s === 'roam' || s === 'hunt') && HC ? HC.gait(e.rig, K.size, Math.max(e.spd, s === 'hunt' ? 1 : .3), e.id % 2 ? 'walk2' : 'walk', e.current, .3) : null;
          // Standing (between blows, listening) it breathes and twitches rather than treading on the spot.
          const idle = e.id % 2 && has('idle2') ? 'idle2' : 'idle', stands = stp && has(idle) && e.spd < (e.current === idle ? .3 : .12);
          if (s === 'dead' || s === 'down') play(e, has('death') ? (e.id % 2 && has('death2') ? 'death2' : 'death') : 'walk', has('death'));
          else if (s === 'attack' || s === 'bash') play(e, has('attack') ? (e.id % 2 && has('attack2') ? 'attack2' : 'attack') : 'walk', s === 'attack' && has('attack'));
          else if (s === 'rise') play(e, has('rise') ? 'rise' : has('scream') ? 'scream' : has('idle') ? 'idle' : 'walk', has('rise'));
          else play(e, stands ? idle : stp ? stp.clip : 'walk');
          const now = e.actions[e.current];
          if (now) now.timeScale = e.still ? 0 : stands ? 1 : stp ? stp.rate : s === 'rise' && e.current === 'rise' ? now.getClip().duration / 1.5 : 1;
          e.mixer.update(mdt * (s === 'dead' && !has('death') ? 0 : 1));
          if (e.cr) CR.setFar(e.cr, !eye || Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z) > HC.farAt(quality()));
        } else { e.inner.position.y = s === 'attack' || s === 'bash' ? .15 : Math.abs(Math.sin(vis * 6 + e.id)) * (s === 'hunt' ? .08 : .03); e.inner.rotation.x = s === 'attack' || s === 'bash' ? .5 : 0; }
        const lay = (s === 'dead' || s === 'down') && !(e.actions && e.actions.death) ? Math.min(1, e.t * 2 + (e.deadT || 0)) : 0;
        e.inner.rotation.z = lay * 1.45; e.inner.position.x = lay * K.size * .25;
        f.position.y = s === 'dead' ? -Math.max(0, (e.deadT - 4) * .4) : s === 'rise' && !(e.actions && e.actions.rise) ? -Math.max(0, 1 - e.t / 1.2) * K.size : 0;
        // (one whose rise begins lying down comes up out of the ground the first time; brought down, it gets up from where it lies)
        if (s === 'down') e.fell = true;
        if (s === 'rise' && !e.fell && e.cr && e.actions.rise && !e.cr.info.deep) f.position.y = -Math.max(0, 1 - e.t / 1.2) * K.size * .54;
        if (e.climbT > 0) { e.climbT -= dt; f.position.y -= e.climbT * 1.2; }
        if (e.hitAt > vis - .12) e.inner.position.x += Math.sin(vis * 80) * .03;
      }
    }

    /* ---------- survivors' guns ---------- */
    function trace(o, d, max) {
      let best = null;
      for (const e of bodies) {
        if (e.state === 'dead' || e.state === 'down' || e.state === 'rise' && e.t < .4) continue;
        // (one on all fours is hit in the face where its face is)
        if (e.type === 'hound' && CR) { const t = CR.headAt(e.cr, e.rig, o, d, best ? best.distance : max); if (t >= 0) { best = { e, distance: t, y: o.y + d.y * t, head: true }; continue; } }
        const K = KINDS[e.type], ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = d.x * d.x + d.z * d.z; if (a < 1e-5) continue;
        const r = K.radius + .05, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * c; if (disc < 0) continue;
        let t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a);
        if (t < 0 || t >= max || best && t >= best.distance) continue;
        const y = o.y + d.y * t; if (y < 0 || y > K.height) continue;
        best = { e, distance: t, y, head: y > K.height * .82 };
      }
      return best;
    }
    function hit(e, damage, dir) {
      if (!e || !e.city || e.state === 'dead' || e.state === 'down') return false;
      e.hitAt = vis;
      if (env.blood) env.blood(e.pos.x, KINDS[e.type].height * .6, e.pos.z, dir, Math.min(2, damage * .5));
      if (!authoritative) { dealt.set(e.id, (dealt.get(e.id) || 0) + damage); return false; }
      return wound(e, damage);
    }
    function wound(e, damage) {
      const K = KINDS[e.type];
      if (e.type === 'mimic') { reveal(e); return false; }
      e.hp -= damage;
      const near = lastTargets.slice().sort((a, b) => Math.hypot(a.x - e.pos.x, a.z - e.pos.z) - Math.hypot(b.x - e.pos.x, b.z - e.pos.z))[0];
      if (near && e.state !== 'attack' && e.state !== 'rise') { e.goal = { x: near.x, z: near.z }; e.state = 'hunt'; e.lost = 0; }
      if (e.hp > 0) return false;
      e.hp = 0; e.t = 0; e.dead = true;
      if (K.boss) { e.state = 'down'; if (env.voice) env.voice(K.kind, 'death', e.pos.x, K.head, e.pos.z, 1); if (env.banner) env.banner('THE BUTCHER FALLS', { tone: 'objective', kicker: 'Not for long', duration: 2.2 }); }
      else { e.state = 'dead'; e.deadT = 0; if (env.voice) env.voice(K.kind, 'death', e.pos.x, K.head, e.pos.z, .9); }
      return true;
    }
    function laser(x, z, range) {
      const out = [];
      for (const e of bodies) if (e.state !== 'dead' && e.state !== 'down' && e.type !== 'mimic' && Math.hypot(e.pos.x - x, e.pos.z - z) < range && clear(L, st.doors, x, z, e.pos.x, e.pos.z) && wound(e, e.boss ? 14 : 99)) out.push(e);
      hear(x, z, NOISE.laser);
      return out;
    }
    function bodyBlocks(from, to, r) {
      for (const e of bodies) {
        if (e.state === 'dead' || e.state === 'down' || e.type === 'mimic') continue;
        const p = e.pos, min = r + KINDS[e.type].radius * .8, now = Math.hypot(to.x - p.x, to.z - p.z);
        if (now < min && now < Math.hypot(from.x - p.x, from.z - p.z)) return true;
      }
      return false;
    }
    function frameHead(e) {
      if (!e || !e.city || !e.headBone) return;
      const head = e.g.userData.head; if (head.parent !== e.g) return;
      e.g.updateMatrixWorld(true);
      e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------- co-op ---------- */
    // Host to guests, ten times a second: [stage, clock*10, fuse bits, hold*10, evacLeft*10, roll [next*10, open*10, n],
    //   lamps bits (as a string of 0/1), doors (string of 0/1/2), marked ids, bodies [[id, kind, x*10, z*10, yaw*100,
    //   state, attacks, hp*10, name]]]
    function frame() {
      return [STAGES.indexOf(st.stage), Math.round(st.clock * 10), st.fuses.reduce((b, v, i) => b | (v ? 1 << i : 0), 0), Math.round(st.hold * 10), Math.round(st.evacLeft * 10),
        [Math.round(st.roll.next * 10), Math.round(st.roll.open * 10), st.roll.n], st.lamps.join(''), Array.from(st.doors).join(''), st.marked.map(m => String(m.id)).slice(0, 4),
        bodies.filter(e => !(e.state === 'dead' && e.deadT > 5)).slice(0, 16).map(e => [e.id, KIND_IDS.indexOf(e.type), Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), Math.round(e.yaw * 100), STATES.indexOf(e.state), e.attackN, Math.round(e.hp * 10), e.type === 'mimic' ? String(e.name || '').slice(0, 18) : '']),
        // the errands: map | key << 1 | breaker << 2 | flare i << 3 + i; the landing, in tenths
        (st.map ? 1 : 0) | (st.key ? 2 : 0) | (st.breaker ? 4 : 0) | st.flares.reduce((b, v, i) => b | (v ? 8 << i : 0), 0), Math.round(st.landT * 10)];
    }
    function apply(data, ts) {
      if (!Array.isArray(data) || data.length < 10 || !Array.isArray(data[9]) || !Array.isArray(data[5])) return;
      const num = v => Number.isFinite(v) ? v : 0;
      const was = { stage: st.stage, fuses: st.fuses.slice(), roll: st.roll.open, n: st.roll.n, lamps: st.lamps.slice(), doors: Array.from(st.doors), map: st.map, key: st.key, breaker: st.breaker, flares: st.flares.slice(), landed: st.landT >= LAND };
      if (Number.isFinite(data[10])) { const q = data[10]; st.map = q & 1; st.key = q & 2 ? 1 : 0; st.breaker = q & 4 ? 1 : 0; st.flares = st.flares.map((_, i) => q & 8 << i ? 1 : 0); }
      if (Number.isFinite(data[11])) st.landT = data[11] / 10;
      st.stage = STAGES[num(data[0])] || st.stage; st.clock = num(data[1]) / 10;
      const bits = num(data[2]); st.fuses = st.fuses.map((_, i) => bits & 1 << i ? 1 : 0);
      st.hold = num(data[3]) / 10; st.evacLeft = num(data[4]) / 10;
      st.roll.next = num(data[5][0]) / 10; st.roll.open = num(data[5][1]) / 10; st.roll.n = num(data[5][2]);
      if (typeof data[6] === 'string' && data[6].length === st.lamps.length) st.lamps = [...data[6]].map(c => c === '1' ? 1 : 0);
      if (typeof data[7] === 'string' && data[7].length === st.doors.length) for (let i = 0; i < st.doors.length; i++) st.doors[i] = Math.min(2, data[7].charCodeAt(i) - 48) || 0;
      st.marked = Array.isArray(data[8]) ? data[8].filter(v => typeof v === 'string').map(id => ({ id, t: 1 })) : [];
      const ev = [];
      for (let i = 0; i < st.fuses.length; i++) if (st.fuses[i] && !was.fuses[i]) ev.push({ type: 'fuse', id: i, n: st.fuses.filter(Boolean).length });
      if (st.map && !was.map) ev.push({ type: 'map' }); if (st.key && !was.key) ev.push({ type: 'key' }); if (st.breaker && !was.breaker) ev.push({ type: 'breaker' });
      for (let i = 0; i < st.flares.length; i++) if (st.flares[i] && !was.flares[i]) ev.push({ type: 'flare', id: i, n: st.flares.filter(Boolean).length });
      if (st.landT >= LAND && !was.landed) ev.push({ type: 'landed' });
      if (was.stage !== st.stage) for (let i = STAGES.indexOf(was.stage) + 1; i <= STAGES.indexOf(st.stage); i++) ev.push({ type: ['search', 'call', 'evac', 'gone'][i] });
      if (st.roll.open > 0 && !(was.roll > 0)) ev.push({ type: 'roll', n: st.roll.n + 1 });
      if (st.roll.n > was.n) ev.push({ type: 'rollEnd', out: st.marked.map(m => m.id) });
      for (let i = 0; i < st.lamps.length; i++) if (was.lamps[i] && !st.lamps[i]) ev.push({ type: 'lamp', house: i });
      for (let i = 0; i < st.doors.length; i++) if (st.doors[i] !== was.doors[i]) ev.push({ type: st.doors[i] === 2 ? 'broken' : st.doors[i] ? 'open' : 'shut', id: i });
      quiet = ev.length > 6; for (const e of ev) present(e, false); quiet = false;
      const seen = new Set();
      for (const v of data[9].slice(0, 16)) {
        if (!Array.isArray(v) || v.length < 8 || !v.slice(0, 8).every(Number.isFinite)) continue;
        const type = KIND_IDS[v[1]]; if (!type) continue;
        seen.add(v[0]);
        let e = bodies.find(o => o.id === v[0]);
        if (!e) { e = spawn(type, v[2] / 10, v[3] / 10, v[0], STATES[v[5]] || 'roam', typeof v[8] === 'string' ? v[8] : ''); e.seenAttack = v[6]; }
        reckonFrame(e, v[2] / 10, v[3] / 10, ts); e.tx = v[2] / 10; e.tz = v[3] / 10; e.tyaw = v[4] / 100;
        const s = STATES[v[5]] || 'roam';
        if (s !== e.state) { if ((s === 'dead' || s === 'down') && vis - e.hitAt < 1.6 && env.onKill && e.type !== 'mimic') env.onKill(e, false); e.state = s; e.t = 0; e.dead = s === 'dead' || s === 'down'; if (s === 'dead') e.deadT = 0; }
        e.attackN = v[6]; e.hp = v[7] / 10;
      }
      for (let i = bodies.length - 1; i >= 0; i--) if (!seen.has(bodies[i].id)) {
        const e = bodies[i];
        if (e.type === 'mimic' && e.state !== 'dead') present({ type: 'reveal', x: e.pos.x, z: e.pos.z, name: e.name }, false);
        removeBody(e); bodies.splice(i, 1);
      }
    }
    function report() { if (!dealt.size) return null; return [...dealt].slice(-8).map(([id, total]) => [id, Math.round(total * 10)]); }
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      // The first report from each partner after taking the town over (adopt) only sets where their totals stand.
      let done = applied.get(peer), first = false; if (!done) { applied.set(peer, done = new Map()); first = baseline; }
      for (const v of list.slice(0, 8)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue;
        if (first) { done.set(v[0], v[1] / 10); continue; }
        const total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue;
        done.set(v[0], total);
        const e = bodies.find(o => o.id === v[0]); if (e && e.state !== 'dead' && e.state !== 'down') wound(e, extra);
      }
    }
    // This machine takes the town over from a host who left (co-op): new creatures get ids past the ones it mirrors,
    // each partner's running hit totals count as already dealt, and a roll-call mark on this survivor (by peer id on
    // the old host) becomes its own ('me').
    function adopt(myPeer) {
      let top = 0; for (const e of bodies) top = Math.max(top, e.id | 0);
      nextId = Math.max(nextId, top + 1); dealt.clear(); applied.clear(); baseline = true; authoritative = true; guestBuild = false;
      if (st && myPeer) for (const m of st.marked) if (m.id === myPeer) m.id = 'me';
    }
    function useNow(id) {
      if (!authoritative) return false;
      const ev = use(L, st, id); for (const e of ev) present(e, true); return ev.length > 0;
    }

    /* ---------- on and off ---------- */
    function clearEnemies() { for (const e of bodies) removeBody(e); bodies.length = 0; }
    function build(worldSeed) {
      clearEnemies();
      const seed = worldSeed | 0 || 1;
      L = layout(seed); st = initialState(L, seed, players); fuses = fuseSpots(L, seed); quests = questOf(L, seed);
      nextId = 1; vis = 0; baseline = false; dealt.clear(); applied.clear(); shotSeen.clear(); heard.length = 0; fields.clear();
      spawnT = 28; waveT = 10; rollShown = false; mimicSpawned = false; butcher = false; lightT = 0;
      if (builtSeed !== seed) { buildTown(); builtSeed = seed; } else { buildDynamic(); }
      for (const l of lights) l.userData.e = null;
      if (!guestBuild) {
        const pts = [[at(30), at(30)], [at(120), at(36)], [at(28), at(118)], [at(122), at(118)]];
        pts.slice(0, 2 + Math.min(2, players - 1)).forEach(([x, z], i) => { const p = resolve(L, st.doors, { x, z }, .4); spawn(i % 2 ? 'lurker' : 'grinner', p.x, p.z, 0, 'roam'); });
        for (const c of L.chambers.slice(0, 2 + (players > 2 ? 1 : 0))) { const p = resolve(L, st.doors, { x: C((c.x0 + c.x1) / 2), z: C((c.z0 + c.z1) / 2) }, .4); spawn('hound', p.x, p.z, 0, 'roam'); }
      }
      load();
      // The game's own grid (35 x 35 cells of 3 m) for its map and paths: open where the town is mostly open.
      const g = [], S = 3, N = 35;
      for (let z = 0; z < N; z++) { const row = []; for (let x = 0; x < N; x++) { let solid = 0; for (let k = 0; k < 4; k++) { const cx = Math.min(W - 1, Math.floor((x * S + .4 + (k % 2) * 2.2) / CELL)), cz = Math.min(W - 1, Math.floor((z * S + .4 + (k >> 1) * 2.2) / CELL)); if (L.g[idx(cx, cz)] !== OPEN && L.g[idx(cx, cz)] !== DOOR) solid++; } row.push(solid >= 3 ? 1 : 0); } g.push(row); }
      return g;
    }
    function setShown(on) { if (on === shown) return; shown = on; if (on) scene.add(group); else scene.remove(group); }
    // Warm-up: everything visible once (both halves, hidden setpieces, and one body per creature kind with rimmed
    // materials) so every shader pipeline compiles up front instead of stalling on first spawn.
    function prewarm() {
      const was = [town.visible, below.visible, heli ? heli.visible : false, padRing ? padRing.visible : false, mastLamp ? mastLamp.visible : false];
      town.visible = below.visible = true;
      if (heli) heli.visible = true;
      if (padRing) padRing.visible = true;
      if (mastLamp) mastLamp.visible = true;
      const staged = [];
      if (CR && rigs.size) {
        const sx = L ? L.START.x : 0, sz = L ? L.START.z : 0;
        for (const type of KIND_IDS) {
          const K = KINDS[type], rig = K && K.model ? rigs.get(K.model) : null;
          if (!rig) continue;
          const b = CR.body(rig); CR.paint(b, LOOK[type], 'city:' + type); rim(b.model);
          for (const m of [...b.near, ...b.far]) { m.visible = true; m.frustumCulled = false; }
          const g = new THREE.Group(); g.position.set(sx, -8, sz); g.scale.setScalar(K.size / rig.src); g.add(b.model);
          live.add(g); staged.push(g);
        }
      }
      return () => {
        town.visible = was[0]; below.visible = was[1];
        if (heli) heli.visible = was[2];
        if (padRing) padRing.visible = was[3];
        if (mastLamp) mastLamp.visible = was[4];
        for (const g of staged) live.remove(g);
      };
    }
    const status = () => ({ stage: st.stage, fuses: fusesTaken(st), need: FUSES, hold: st.hold, holdFor: players > 1 ? HOLD.coop : HOLD.solo, evacLeft: Math.ceil(st.evacLeft),
      roll: st.roll.open > 0 ? Math.ceil(st.roll.open) : 0, rollIn: Math.max(0, Math.ceil(st.roll.next)), rolls: st.roll.n, marked: st.marked.map(m => m.id), lamps: st.lamps.filter(Boolean).length, houses: L.houses.length,
      map: !!st.map, key: !!st.key, breaker: !!st.breaker, flares: st.flares.filter(Boolean).length, landed: st.landT >= LAND, objective: objective(L, st),
      doors: L.doors.length, broken: Array.from(st.doors).filter(v => v === 2).length, enemies: alive().filter(e => e.type !== 'mimic').length, mimic: bodies.some(e => e.type === 'mimic' && e.state !== 'dead') });

    return {
      load, build, update, trace, hit, laser, bodyBlocks, frameHead, frame, apply, report, applyHits, adopt, clearEnemies, prewarm,
      stopSound() {}, show: () => setShown(true), hide: () => setShown(false),
      guest(on) { guestBuild = !!on; },
      resolve: (p, r) => resolve(L, st.doors, p, r),
      blocks: (x, y, z) => blocks(L, st.doors, x, y, z),
      clear: (ax, az, bx, bz) => clear(L, st.doors, ax, az, bx, bz),
      wade: () => 1,
      noise: hear,
      usable: (p, slack = 0) => usable(L, st, p, slack),
      // A use: doors, fuses and the mast are the host's to decide; a hatch moves only you (returns where to).
      use(id) {
        const [kind, n] = String(id).split(':'), h = L.hatches[n | 0];
        if ((kind === 'down' || kind === 'up') && h) { const to = kind === 'down' ? h.under : h; clank(h.x, h.z); return { x: to.x + (kind === 'down' ? 0 : .9), z: to.z + (kind === 'down' ? .9 : 0) }; }
        return useNow(id);
      },
      label(id) {
        const [k, n] = String(id).split(':'), i = n | 0;
        return k === 'fuse' ? 'TAKE FUSE' : k === 'sealed' ? 'SEALED · NO POWER' : k === 'map' ? 'TAKE THE MAP' : k === 'key' ? 'TAKE THE KEY' : k === 'breaker' ? 'THROW THE BREAKER'
          : k === 'flare' ? 'LIGHT THE FLARE' : k === 'mast' ? 'POWER THE MAST' : k === 'down' ? 'CLIMB DOWN' : k === 'up' ? 'CLIMB UP'
          : k === 'door' ? (lockedDoor(L, st, i) ? 'LOCKED' : st.doors[i] ? 'CLOSE' : 'OPEN') : '';
      },
      objective: () => objective(L, st),
      quest: () => quests,
      leaving: p => leaving(L, st, p),
      inLight: p => inLight(L, st, p),
      area: p => areaOf(L, p),
      enemies: () => bodies.filter(e => e.state !== 'dead' && e.state !== 'down' && e.type !== 'mimic'),
      bodies: () => bodies,
      status,
      layout: () => L,
      fuseList: () => fuses.map(f => ({ ...f, taken: !!st.fuses[f.id] })),
      creep: () => false,
      qaSpawn: (type, x, z, state = 'roam', name = '') => authoritative && KINDS[type] ? spawn(type, x, z, 0, state, name) : null,
      // QA: jump the night forward ('fuses', 'call', 'evac', 'roll'), or freeze its timers.
      cheat(what) {
        if (!authoritative) return;
        if (what === 'quest' || what === 'fuses' || what === 'call' || what === 'evac') { for (const k of ['map', 'key', 'breaker']) if (!st[k]) for (const e of use(L, st, k)) present(e, true); }
        if (what === 'flares') { for (let i = 0; i < st.flares.length; i++) for (const e of use(L, st, 'flare:' + i)) present(e, true); }
        if (what === 'fuses' || what === 'call' || what === 'evac') { for (let i = 0; i < st.fuses.length; i++) if (!st.fuses[i]) { st.fuses[i] = 1; present({ type: 'fuse', id: i, n: fusesTaken(st) }, true); } }
        if (what === 'call' || what === 'evac') { for (const e of use(L, st, 'mast')) present(e, true); }
        if (what === 'evac') { st.hold = 999; for (const e of step(L, st, { dt: .01, targets: lastTargets })) present(e, true); }
        if (what === 'roll') st.roll.next = .01;
        if (what === 'calm') { st.roll.next = 1e6; st.lurk = 1e6; st.mimic = 1e6; spawnT = 1e6; }
      },
      get shown() { return shown; },
      get loaded() { return !loading || rigs.size > 0; }
    };
  }

  return Object.freeze({
    CELL, W, D, UZ, UH, WALL_H, FENCE_H, DOOR_H, TUNNEL_H, ROADS, BLOCKS, OPEN, WALL, FENCE, PROP, DOOR, ROCK, FUSES, HOLD, EVAC, FLARES, LAND, PAD_R, ROLL, LURK, MIMIC,
    quest, objective, lockedDoor,
    USE_REACH, STAGES, NOISE, KINDS, STATES, at, cellOf, idx, underground, stream, layout, fuseSpots, solidCell, resolve, blocks, clear, field, downhill,
    initialState, fusesTaken, inLight, houseAt, areaOf, step, usable, use, leaving, create
  });
});
