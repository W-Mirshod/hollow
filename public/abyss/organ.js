// The Hollow: the Organ Canyons. Basalt and organ pipes have grown into one another here, and the wind goes through them.
// Its parts are made by scripts/abyss/build/organ.mjs. Contract, look and budgets: docs/ABYSS.md.
//
// How the canyons hang together: every border between two blocks has one way through it, worked out from the border alone,
// so both sides agree on the place and the width; in each block the ways meet at a square. Walls are then set along both
// sides of every way, round the square, and as a front toward any other land, wherever no way needs the ground. So there is
// always a way on, whatever else stands there.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, clamp, edgeDepth } = P, SIDE = P.BLOCK, PI = Math.PI, TAU = PI * 2;

  /* ---------------------------------------------------------------- parts */
  // Pieces of canyon wall, 14 m long: they join end to end, and are worth looking at from both sides.
  P.part('canyon_a', { size: [14.4, 24.2, 7.2], solid: { hx: 7, hz: 2.8, h: 18 }, far: 260 });
  P.part('canyon_b', { size: [14.4, 24.2, 7.2], solid: [{ x: -5.05, hx: 1.95, hz: 2.8, h: 17 }, { x: 5.2, hx: 1.9, hz: 2.8, h: 15 }, { x: .1, z: -1.15, hx: 3.2, hz: 1.6, h: 17 }, { x: .1, z: 1.6, hx: 3.2, hz: 1.2, y0: 5.4, h: 17 }], far: 260 });
  P.part('canyon_c', { size: [14.4, 23.6, 7.6], solid: [{ x: -4.5, hx: 2.5, hz: 2.8, h: 17 }, { x: .3, hx: 2.4, hz: 2.5, h: 3.4 }, { x: 4.8, hx: 2.2, hz: 2.8, h: 12 }], far: 260 });
  P.part('organ_pier', { size: [5.4, 26, 5.4], solid: { r: 2.4, h: 18 }, far: 260 });
  P.part('pipes_a', { size: [5, 14, 2.4], solid: { hx: 2.45, hz: .85, h: 8 }, far: 200 });
  P.part('pipes_b', { size: [7, 22, 3], solid: { hx: 3.45, hz: 1.15, h: 14 }, far: 240 });
  P.part('pipe_tower', { size: [9.4, 48, 9.2], solid: { r: 3.9, h: 26 }, far: 400 });
  // A pipe one can walk into: the way in is to the front, 3.4 m wide and 3.3 high.
  P.part('pipe_cave', { size: [9.6, 27.8, 9.4], solid: [...Array.from({ length: 8 }, (_, i) => { const a = .52 + (i + .5) * (TAU - 1.04) / 8; return { x: Math.sin(a) * 3.95, z: Math.cos(a) * 3.95, yaw: a, hx: 1.42, hz: .75, h: 20 }; }), { x: -2.7, z: 3.2, r: .5, h: 2 }, { x: 2.75, z: 3.1, r: .5, h: 1.6 }], far: 260, keep: 5 });
  P.part('column_bridge', { size: [24.4, 23.8, 6], solid: [{ x: -9.7, hx: 2.1, hz: 2.5, h: 15 }, { x: 9.7, hx: 2.1, hz: 2.5, h: 15 }, { hx: 7.7, hz: 2.5, y0: 8, h: 14 }], roof: { hx: 7.6, hz: 2.4, h: 8 }, far: 260 });
  P.part('basalt_stumps_a', { size: [5.6, 2.8, 4.6], solid: { r: 2.05, h: 1.7 }, far: 120, keep: 2.6 });
  P.part('basalt_stumps_b', { size: [5.8, 3.7, 5.6], solid: [[-2, -1.7, .56, 3.1], [.4, -2.3, .46, 1.2], [2.3, -1, .6, 2.1], [-2.5, .9, .44, .9], [-.3, .5, .52, 1.7], [1.5, 2.1, .5, 3.5], [-1.2, 2.5, .4, .55]].map(([x, z, r, h]) => ({ x, z, r, h })), far: 140, keep: 3 });
  P.part('basalt_floor', { size: [6.5, .15, 6], far: 70, shadow: false, keep: 2.6 });
  P.part('column_heap', { size: [4.2, 1.7, 3.4], solid: { hx: 1.5, hz: 1.2, h: 1.1 }, far: 120 });
  P.part('pipe_fallen', { size: [.7, .7, 6], solid: { hx: .3, hz: 2.9, h: .55 }, far: 90, keep: 1.6 });
  P.part('pipe_fallen_great', { size: [3.6, 2.4, 13.8], solid: { hx: .95, hz: 6.1, h: 1.9 }, far: 200, keep: 4 });
  // (its back goes against a wall: candles stand in it)
  P.part('pipe_niche', { size: [3.3, 6.8, 2.4], solid: { x: 0, z: -.35, hx: 1.55, hz: .85, h: 4 }, far: 150, keep: 1.7 });
  P.part('pipe_trumpets', { size: [6.6, 2.5, 4.1], far: 140, shadow: true, keep: 0 });
  P.part('organ_console', { size: [3.8, 4.7, 2.2], solid: [{ z: -.1, hx: 1.75, hz: .65, h: 2.2 }, { z: -.55, hx: 1.6, hz: .4, h: 4 }], far: 130, keep: 2 });
  P.part('organist', { size: [.8, 1.2, 1.2], solid: { r: .3, h: 1.1 }, far: 70, keep: .8 });

  /* ---------------------------------------------------------------- the grandest canyon, along the Processional */
  // The last run goes through it. What stands there by name (x, z in the world, yaw, scale) is fixed; the walls between are
  // the land's, STAND metres back from it. The bridge hangs over the road's middle, and two pairs of towers are its gates.
  const STAND = 8.2, GRAND = [
    ['column_bridge', 0, -372, 0, 1.62], ['pipe_tower', -19.5, -270, .5, 1], ['pipe_tower', 19.8, -266, -.6, 1.06], ['pipe_tower', -20, -496, 2.4, 1.04], ['pipe_tower', 19.4, -500, 3.6, .98]
  ];
  P.fixed(f => { for (const [part, x, z, yaw, s] of GRAND) f.add(part, x, z, yaw, s); });

  /* ---------------------------------------------------------------- ways */
  // Where the border west of a block (axis 1) or north of it (axis 0) is crossed: { at: metres along it, half: half the
  // canyon's width }, or null where a road goes through it, or the Climb stands.
  const roadIn = (bx, bz, axis) => P.ROADS.some(r => { if ((r.axis === 'z') !== (axis === 0) || Math.abs(r.at - (axis ? bz : bx) * SIDE) > 400) return false; const v = r.c((axis ? bx : bz) * SIDE) - (axis ? bz : bx) * SIDE; return v >= 0 && v < SIDE; });
  function crossing(bx, bz, axis, seed) {
    if (roadIn(bx, bz, axis)) return null;
    const at = SIDE / 2 + (hash(bx * 2 + axis, bz, 611, seed) - .5) * 50; if (edgeDepth(bx * SIDE + (axis ? 0 : at), bz * SIDE + (axis ? at : 0)) < 40) return null;
    return { at, half: 5.3 + hash(bx * 2 + axis, bz, 612, seed) * 2.3 };
  }
  // A line of points a couple of metres apart, and the half width it keeps free.
  const straight = (x0, z0, x1, z1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2)); return Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]); };
  // (wind: metres it swings to and fro on its way; it leaves the border square to it all the same)
  const bent = (x0, z0, cx, cz, x1, z1, wind = 0) => { const n = Math.max(2, Math.round((Math.hypot(cx - x0, cz - z0) + Math.hypot(x1 - cx, z1 - cz)) / 2)), l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (z1 - z0) / l * wind, nz = (x0 - x1) / l * wind; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, q = 1 - t, w = 16 * t * t * q * q * Math.sin(t * 7.4 - .6); return [q * q * x0 + 2 * q * t * cx + t * t * x1 + nx * w, q * q * z0 + 2 * q * t * cz + t * t * z1 + nz * w]; }); };
  const toSegment = (x, z, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1), 0, 1); return Math.hypot(x - ax - vx * t, z - az - vz * t); };

  const EDGE = 8, CELLS = (SIDE + EDGE * 2) / 2 + 1, FAR = 20, REACH = 11, near = new Float32Array(CELLS * CELLS), core = new Float32Array(CELLS * CELLS);
  // Enters a stretch from (ax, az) to (cx, cz), half as wide as `half`, in the chart.
  function rule(ax, az, cx, cz, half, way) {
    const e = half + REACH, vx = cx - ax, vz = cz - az, l = vx * vx + vz * vz || 1;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, cx) + EDGE - e) / 2)), i1 = Math.min(CELLS - 1, Math.floor((Math.max(ax, cx) + EDGE + e) / 2)), j0 = Math.max(0, Math.ceil((Math.min(az, cz) + EDGE - e) / 2)), j1 = Math.min(CELLS - 1, Math.floor((Math.max(az, cz) + EDGE + e) / 2));
    for (let j = j0; j <= j1; j++) for (let i = i0, z = j * 2 - EDGE - az, o = j * CELLS + i0; i <= i1; i++, o++) {
      const x = i * 2 - EDGE - ax, k = x * vx + z * vz, t = k <= 0 ? 0 : k >= l ? 1 : k / l, dx = x - vx * t, dz = z - vz * t, d = Math.sqrt(dx * dx + dz * dz);
      if (d - half < near[o]) near[o] = d - half; if (way && d < core[o]) core[o] = d;
    }
  }
  // One block at work: its ways, its square, the walls set so far.
  class Yard {
    constructor(b) { this.b = b; this.lanes = []; this.discs = []; this.walls = []; this.kept = []; this.lit = 0; this.last = ''; }
    lane(pts, half, own = {}) { const l = { pts, half, ...own }; this.lanes.push(l); return l; }
    // Works out, on a grid of 2 m, how far every spot is from the ways' sides and from their middles: asked thousands of times.
    chart() {
      near.fill(FAR); core.fill(FAR);
      for (const l of this.lanes) for (let i = 0, p = l.pts, n = p.length - 1; i < n; i += 3) { const q = p[Math.min(n, i + 3)]; rule(p[i][0], p[i][1], q[0], q[1], l.half, true); }
      for (const c of this.discs) rule(c.x, c.z, c.x, c.z, c.r, false);
    }
    read(map, x, z) { const u = (x + EDGE) / 2, v = (z + EDGE) / 2, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= CELLS - 1 || j >= CELLS - 1) return FAR; const f = u - i, g = v - j, o = j * CELLS + i; return (map[o] * (1 - f) + map[o + 1] * f) * (1 - g) + (map[o + CELLS] * (1 - f) + map[o + CELLS + 1] * f) * g; }
    // Metres from a point to the nearest ground that must stay free (negative on it), and to the middle of the nearest way.
    gap(x, z) { return this.read(near, x, z); }
    middle(x, z) { return this.read(core, x, z); }
    // Is there room for a wall from (ax, az) to (cx, cz), `deep` metres to either side?
    room(ax, az, cx, cz, deep) {
      const l = Math.hypot(cx - ax, cz - az), nx = (cz - az) / l * deep, nz = (ax - cx) / l * deep;
      for (let i = 0; i <= 4; i++) { const t = .04 + i * .23, x = ax + (cx - ax) * t, z = az + (cz - az) * t; if (this.gap(x + nx, z + nz) < -.95 || this.gap(x - nx, z - nz) < -.95) return false; }
      const mx = (ax + cx) / 2, mz = (az + cz) / 2; for (const w of this.walls) if (toSegment(mx, mz, w[0], w[1], w[2], w[3]) < w[4] + deep * .55) return false;
      return this.b.free(mx, mz, .4, 1) && this.b.free(ax * .8 + cx * .2, az * .8 + cz * .2, .4, 1) && this.b.free(ax * .2 + cx * .8, az * .2 + cz * .8, .4, 1);
    }
    // A wall of canyon pieces beside a line, `off` metres from it on one side (1 right of the way along, -1 left).
    //   long: how long a piece shall be   big: added to its scale   from, to: metres of the line left out at its ends
    row(lane, side, { long = 13.4, big = 0, off = lane.half + 2.7, out = 0, turn = .3, kinds = null } = {}) {
      const b = this.b, p = lane.pts, line = p.map((q, i) => { const a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [q[0] - (c[1] - a[1]) / l * off * side, q[1] + (c[0] - a[0]) / l * off * side]; }), at = i => line[i];
      const total = (p.length - 1) * Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), pitch = total / Math.max(1, Math.round(total / long));
      let i = 0, e = at(0);
      while (i < p.length - 1) {
        let set = false;
        for (const [need, name] of [[pitch, 'wall'], [6.6, 'pipes_b'], [4.6, 'organ_pier']]) {
          let j = i; while (j < p.length - 1 && Math.hypot(at(j)[0] - e[0], at(j)[1] - e[1]) < need - 1) j++; const q = at(j), l = Math.hypot(q[0] - e[0], q[1] - e[1]); if (l < need * .55) continue;
          const mx = (e[0] + q[0]) / 2, mz = (e[1] + q[1]) / 2; if (mx < 0 || mz < 0 || mx >= SIDE || mz >= SIDE || !this.room(e[0], e[1], q[0], q[1], name === 'wall' ? 2.7 : name === 'pipes_b' ? 1.2 : 1.9)) continue;
          // (the right hand of a piece runs along the line or against it: its front looks at the way, now and then its back)
          const yaw = Math.atan2(-(q[1] - e[1]), q[0] - e[0]) + (side > 0 ? PI : 0), back = b.chance(turn), face = yaw + (back ? PI : 0); let part = name, s = Math.max(l / 6.7, .9);
          if (name === 'wall') { part = kinds ? b.pick(kinds) : b.pick(['canyon_a', 'canyon_b', 'canyon_c', 'canyon_a', 'canyon_b']); if (part === this.last) part = part === 'canyon_a' ? 'canyon_b' : 'canyon_a'; this.last = part; s = clamp(l / 13.3, .8, 1.3) + big * b.rand(.5, 1); } else if (name === 'organ_pier') s = b.rand(.78, 1) + big; else s = Math.min(s, 1.15) + big;
          b.add(part, mx, mz, part === 'organ_pier' ? b.rnd() * TAU : face, s, -b.rnd() * .25);
          const w = [e[0], e[1], q[0], q[1], name === 'wall' ? 2.7 : 1.4]; Object.assign(w, { part, x: mx, z: mz, yaw: yaw + out, face, s, back, lane }); this.walls.push(w); e = q; i = j; set = true; break;
        }
        if (!set) { i++; e = at(i); }
      }
    }
    // Small things on free ground: kept clear of the lanes' middle, of the walls and of one another.
    fits(x, z, r, lane = 2.7) {
      if (x < 1 || z < 1 || x > SIDE - 1 || z > SIDE - 1 || !this.b.free(x, z, r, .8)) return false;
      if (this.middle(x, z) < r + lane) return false;
      for (const w of this.walls) if (toSegment(x, z, w[0], w[1], w[2], w[3]) < r + w[4]) return false;
      for (const k of this.kept) if (Math.hypot(x - k[0], z - k[1]) < r + k[2]) return false;
      return true;
    }
    put(part, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0, lane) { const r = P.PARTS.get(part).keep * s; if (!this.fits(x, z, r, lane)) return false; this.kept.push([x, z, r]); this.b.add(part, x, z, yaw, s, y, tx, tz); return true; }
    keep(x, z, r) { this.kept.push([x, z, r]); }
    lamp(x, y, z, reach = 9, power = 1, more) { if (this.lit++ < 10) this.b.lamp(x, y, z, 0, 1, { reach, power, ...more }); }
    // A place seen from a wall's middle: u along it, v metres before its face (which looks at the way).
    foot(w, u, v) { const d = (w.part === 'pipes_b' ? 1.1 : 2.7 * w.s) + v, c = Math.cos(w.yaw), n = Math.sin(w.yaw); return [w.x + u * c + d * n, w.z - u * n + d * c]; }
  }

  // A shrine at a wall's foot, and its light. Under a hanging cliff the candles stand in the hollow itself.
  function shrine(y, w, u = 0) {
    const b = y.b;
    if (w.part === 'canyon_b' && !w.back) { const [x, z] = y.foot(w, .1 * w.s, -1.15 * w.s); if (!b.free(x, z, .5)) return false; b.add(b.pick(['candle_bank', 'candle_bank', 'candles_many']), x, z, w.yaw + b.rand(-.2, .2), 1); const [q, r] = y.foot(w, -1.7 * w.s, -.9 * w.s); b.add('candles_few', q, r, b.rnd() * 6); const [lx, lz] = y.foot(w, .1, -.1); y.lamp(lx, 1.5, lz, 11, 1.1); return true; }
    const [x, z] = y.foot(w, u, .55); if (!y.fits(x, z, .2, 2.7) && !y.fits(...y.foot(w, u, 1.6), .5)) return false;
    b.add('pipe_niche', x, z, w.yaw, b.rand(.95, 1.12)); y.keep(x, z, 1.8); const [lx, lz] = y.foot(w, u, 1.8); y.lamp(lx, 1.2, lz, 10, 1);
    b.paint('wax', lx, lz, 1.9, .8, .7); if (b.chance(.6)) { const [q, r] = y.foot(w, u + b.pick([-1.6, 1.6]), 1.7); y.put('candles_few', q, r, b.rnd() * 6); }
    return true;
  }
  // Those who came to listen, and what they left: small finds at the foot of the walls. Each: fn(b, y, w, at), where at(u, v)
  // is a place u metres along the wall and v before it. (`room`: how much ground it wants.)
  const FINDS = [
    { room: 1.3, fn(b, y, w, at) { b.add(b.pick(['kneeler_b', 'kneeler_d']), ...at(0, 1.1), w.yaw + PI + b.rand(-.2, .2)); b.add('candles_few', ...at(.9, .8), b.rnd() * 6); return 1; } },
    { room: 1.5, fn(b, y, w, at) { b.add('pew', ...at(0, .8), w.yaw + b.rand(-.12, .12), 1, -.03, 0, b.rand(-.05, .05)); if (b.chance(.6)) b.add('narthex_dead_sit', ...at(b.rand(-.6, .6), .84), w.yaw, 1, .1); b.add('candle', ...at(1.5, .9), 0, 1.3); return .8; } },
    { room: 1.4, fn(b, y, w, at) { b.add('skull_heap', ...at(0, .7), w.yaw + b.rand(-.3, .3), b.rand(.8, 1.1)); b.add('bones_loose', ...at(.8, 1.9), b.rnd() * 6); return 0; } },
    { room: 1.4, fn(b, y, w, at) { for (let i = 0; i < 3; i++) if (i < 2 || b.chance(.6)) b.add('body_wrapped', ...at((i - 1) * .8, 1.1 + b.rand(-.1, .1)), w.yaw + b.rand(-.1, .1)); b.add('candle_tall', ...at(1.5, .5), 0); return 1; } },
    { room: 1.2, fn(b, y, w, at) { b.add('bone_lamp', ...at(0, .7), w.yaw); return 1.2; } },
    { room: 1.5, fn(b, y, w, at) { for (const [u, f] of [[-.7, 'a'], [.6, 'c']]) b.add('wax_figure_' + f, ...at(u, .8 + b.rnd() * .3), w.yaw + PI + b.rand(-.25, .25), b.rand(.95, 1.06)); b.add('candles_few', ...at(0, 1.5), 1); return .9; } }
  ];
  function finds(y, n) {
    const b = y.b, big = y.walls.filter(w => w.part !== 'organ_pier' && w.lane && w.lane.pts), kinds = [b.pick(FINDS), b.pick(FINDS), FINDS[4]];
    for (let i = 0, set = 0; i < n * 5 && set < n && big.length; i++) {
      const w = b.pick(big), f = b.pick(kinds), u0 = b.rand(-4.4, 4.4) * w.s, [x, z] = y.foot(w, u0, 1); if (!y.fits(x, z, .2, 2.5 + f.room) || !b.free(x, z, f.room, .5)) continue;
      const power = f.fn(b, y, w, (u, v) => y.foot(w, u0 + u, v)), [lx, lz] = y.foot(w, u0 + .8, 1.2); if (power) y.lamp(lx, f.room === 1.2 ? 2.4 : 1, lz, 6 + power * 2, power); y.keep(x, z, f.room + .3); set++;
    }
  }
  // What lies at the feet of the walls: broken columns, stumps, a pipe that has come down.
  function rubble(y, n) {
    const b = y.b, big = y.walls.filter(w => w.part !== 'organ_pier' && w.lane); if (!big.length) return;
    for (let i = 0; i < n; i++) {
      const w = b.pick(big), k = b.rnd(), u = b.rand(-5, 5) * w.s; let part = 'column_heap', v = 1, s = b.rand(.6, 1.15), yaw = w.yaw + b.rand(-.4, .4);
      if (k < .3) { part = 'basalt_stumps_a'; v = .7; s = b.rand(.5, .85); } else if (k < .42) { part = 'basalt_stumps_b'; v = 1.5; s = b.rand(.7, .95); } else if (k < .6) { part = 'pipe_fallen'; v = 1; s = b.rand(.8, 1.5); yaw += PI / 2 + b.rand(-.25, .25); } else if (k < .72) { part = 'bones_loose'; v = 1; }
      const [x, z] = y.foot(w, u, v), r = { basalt_stumps_a: 1.7, basalt_stumps_b: 2.6, column_heap: 1.3, pipe_fallen: 1, bones_loose: .3 }[part] * s; if (y.fits(x, z, .1, 2.6 + r)) { b.add(part, x, z, yaw, s, part === 'column_heap' ? -.25 : -.05); y.keep(x, z, r); if (part !== 'bones_loose') b.paint('ash', x, z, 3.4, .5, .9); }
    }
  }
  function floor(y, x, z, n, far) { const b = y.b; for (let i = 0; i < n; i++) { const a = b.rnd() * TAU, d = Math.sqrt(b.rnd()) * far, q = x + Math.sin(a) * d, r = z + Math.cos(a) * d; if (b.free(q, r, 1.5, .5)) b.add('basalt_floor', q, r, b.rnd() * TAU, b.rand(.8, 1.3), -.01); } }

  /* ---------------------------------------------------------------- what stands in the square */
  // Each: { r: the square's radius, before(y, hub) lanes of its own, make(y, hub, a) }: a is the way the composition looks, from the
  // side of the square where no way comes in over its middle (Math.sin(a), Math.cos(a)).
  const PLANS = [
    // The organist plays on to the pews; behind his console stand the greatest pipes there are.
    { id: 'organist', r: 16, make(y, h, a) {
      const b = y.b, X = (u, v) => h.x + Math.sin(a) * v + Math.cos(a) * u, Z = (u, v) => h.z + Math.cos(a) * v - Math.sin(a) * u;
      const v0 = -h.r + 5.4; b.add('organ_console', X(0, v0), Z(0, v0), a, 1.1); b.add('organist', X(0, v0 + 1.2), Z(0, v0 + 1.2), a + PI, 1.08); b.add('skull', X(0, v0 + .82), Z(0, v0 + .82), a + PI, 1.08, 1.21, .5, .08);
      for (const e of [-1, 1]) { b.add('pipes_b', X(e * 4.6, v0 - 1.7), Z(e * 4.6, v0 - 1.7), a - e * .28, 1.12); b.add('candle_bank', X(e * 3.3, v0 + 1.1), Z(e * 3.3, v0 + 1.1), a - e * .5); } b.add('pipe_tower', X(.4, v0 - 5.6), Z(.4, v0 - 5.6), a + .2, .92);
      for (const [u, v, r] of [[0, v0, 3.2], [-4.6, v0 - 1.7, 3.6], [4.6, v0 - 1.7, 3.6], [0, v0 + 2, 2.4]]) y.keep(X(u, v), Z(u, v), r);
      y.lamp(X(0, v0 + 1.6), 2.3, Z(0, v0 + 1.6), 15, 1.25); for (const e of [-1, 1]) y.lamp(X(e * 3.2, v0 + 2), 1.4, Z(e * 3.2, v0 + 2), 9, .9);
      for (let i = 0; i < 3; i++) for (const e of [-1, 1]) if (b.rnd() < .84) { const u = e * (2.9 + b.rand(-.2, .2)), v = v0 + 6 + i * 2.7; if (y.put(b.chance(.8) ? 'pew' : 'wax_pew', X(u, v), Z(u, v), a + PI + b.rand(-.16, .16), 1, -b.rnd() * .1, b.rand(-.06, .06), b.rand(-.05, .05), -9) && b.chance(.3)) b.add('skull', X(u + e * .4, v), Z(u + e * .4, v), a + PI + b.rand(-.5, .5), 1, .5); }
      if (b.chance(.7)) y.put('wax_figure_' + b.pick(['a', 'b', 'c']), X(-1.9, v0 + 4), Z(-1.9, v0 + 4), a + PI, 1, 0, 0, 0, 1);
      floor(y, X(0, v0 + 3), Z(0, v0 + 3), 7, 8); b.paint('wax', X(0, v0 + 1), Z(0, v0 + 1), 5, .7, .8); if (b.chance(.25)) b.loot(b.pick(['ammo', 'med']), X(-3.4, v0 + 3.4), Z(-3.4, v0 + 3.4));
    } },
    // Off the square a cleft, hardly wide enough for two, and at its end a shrine nobody told you of.
    { id: 'cleft', r: 10, before(y, h) {
      const b = y.b; let best = -1e9, a = 0; for (let i = 0; i < 24; i++) { const t = i / 24 * TAU, x = h.x + Math.sin(t) * 38, z = h.z + Math.cos(t) * 38; if (x < 12 || z < 12 || x > SIDE - 12 || z > SIDE - 12) continue; const g = Math.min(12, y.gap(x, z), y.gap(h.x + Math.sin(t) * 24, h.z + Math.cos(t) * 24)) + b.rnd() * 2; if (g > best) { best = g; a = t; } }
      if (best < 6.5) return; const k = b.pick([-1, 1]) * .22, ex = h.x + Math.sin(a) * 37, ez = h.z + Math.cos(a) * 37; y.pocket = { x: ex, z: ez, r: 6.6, a };
      y.lane(bent(h.x + Math.sin(a) * h.r, h.z + Math.cos(a) * h.r, h.x + Math.sin(a + k) * 24, h.z + Math.cos(a + k) * 24, ex, ez), 3.1, { cleft: true }); y.discs.push(y.pocket);
    }, make(y, h, a) {
      const b = y.b, q = y.pocket; floor(y, h.x, h.z, 3, 6); if (!q) { y.put('pipes_a', h.x, h.z, a, 1); return; }
      const X = (u, v) => q.x + Math.sin(q.a) * v + Math.cos(q.a) * u, Z = (u, v) => q.z + Math.cos(q.a) * v - Math.sin(q.a) * u, back = q.a + PI;
      b.add('pipe_niche', X(0, 4.6), Z(0, 4.6), back, 1.25); for (const e of [-1, 1]) b.add('niche_shrine', X(e * 3.6, 3.4), Z(e * 3.6, 3.4), back + e * .75); b.add('candle_drift', X(.2, 1.6), Z(.2, 1.6), back, .9); b.add('candle_bank', X(-4.3, .2), Z(-4.3, .2), back - 1.3);
      b.add('body_wrapped', X(1.5, 2.2), Z(1.5, 2.2), back + 1.2); b.add('skull_heap', X(4.2, -.6), Z(4.2, -.6), 1); y.lamp(X(0, 2.7), 1.6, Z(0, 2.7), 14, 1.3); y.keep(q.x, q.z, 6); b.paint('wax', X(0, 2), Z(0, 2), 4.6, .9, .7); if (b.chance(.6)) b.loot(b.pick(['ammo', 'med', 'cells']), X(-1.6, -.4), Z(-1.6, -.4));
      // a light just inside its mouth, so that one looks in
      const l = y.lanes.find(l => l.cleft), p = l.pts[4]; y.lamp(p[0], 1.1, p[1], 7, .7); const d = l.pts[5], nx = d[1] - p[1], nz = p[0] - d[0], n = Math.hypot(nx, nz) || 1; b.add('candles_many', p[0] + nx / n * 2.2, p[1] + nz / n * 2.2, 0, .8);
    } },
    // The bridge of columns over the longest way; from under it hangs a wheel of lights.
    { id: 'bridge', r: 9.5, make(y, h, a) {
      const b = y.b, w = y.ways[0]; floor(y, h.x, h.z, 4, 7); if (y.put('bone_lamp', h.x + 3, h.z + 1, 0, 1, 0, 0, 0, 1)) y.lamp(h.x + 3, 2.4, h.z + 1, 9, .9); if (!w) return;
      const { x, z, yaw } = y.span; b.add('column_bridge', x, z, yaw, 1.02); b.add('candle_wheel', x, z, yaw + .3, .95, 8.6); y.lamp(x, 5, z, 15, 1.2);
      const X = (u, v) => x + Math.cos(yaw) * u + Math.sin(yaw) * v, Z = (u, v) => z - Math.sin(yaw) * u + Math.cos(yaw) * v; for (const e of [-1, 1]) { const u = e * (Math.min(7.6, w.half + .4) - 1), v = b.rand(-1.5, 1.5); b.add(e > 0 ? 'candle_bank' : 'skull_heap', X(u, v), Z(u, v), yaw - e * PI / 2); } b.paint('wax', x, z, 3, .6, .9);
    }, before(y) {
      const w = y.ways[0]; if (!w) return; const i = Math.round(w.pts.length * .46), p = w.pts[i], q = w.pts[i + 1], yaw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]) + PI / 2; y.span = { x: p[0], z: p[1], yaw };
      for (const e of [-1, 1]) { const c = Math.cos(yaw) * e, n = -Math.sin(yaw) * e; const s = [p[0] + c * 8, p[1] + n * 8, p[0] + c * 12, p[1] + n * 12, 1.6]; y.walls.push(s); }
    } },
    // A field of stumps: here the whole organ was cut down at the knee. One pipe was left, with candles round it.
    { id: 'stumps', r: 25, make(y, h, a) {
      const b = y.b, d = 9, px = h.x - Math.sin(a) * d, pz = h.z - Math.cos(a) * d; if (y.put('pipes_a', px, pz, a, 1.15, 0, 0, 0, 3)) { for (const e of [-1.6, 1.4]) { const x = px + Math.sin(a) * 1.8 + Math.cos(a) * e, z = pz + Math.cos(a) * 1.8 - Math.sin(a) * e; b.add(e < 0 ? 'candles_many' : 'candle_tall', x, z, 1); } y.lamp(px + Math.sin(a) * 2.2, 1.6, pz + Math.cos(a) * 2.2, 13, 1.1); y.keep(px + Math.sin(a) * 2, pz + Math.cos(a) * 2, 2); }
      floor(y, h.x, h.z, 9, 20); let n = 0;
      for (let i = 0; i < 90 && n < 26; i++) { const t = b.rnd() * TAU, q = Math.sqrt(b.rnd()) * (h.r - 2), x = h.x + Math.sin(t) * q, z = h.z + Math.cos(t) * q, k = b.rnd(), part = k < .45 ? 'basalt_stumps_b' : k < .82 ? 'basalt_stumps_a' : k < .9 ? 'column_heap' : 'pipe_fallen'; if (y.put(part, x, z, t * 7, part === 'pipe_fallen' ? b.rand(1, 1.7) : b.rand(.6, 1.1), -b.rnd() * .2)) { n++; const w = y.kept[y.kept.length - 1]; if (part === 'basalt_stumps_b') w[2] += .9; } }
      if (y.put('body_wrapped', h.x + 4, h.z - 3, 2) && b.chance(.25)) b.loot('ammo', h.x + 5, h.z - 3.6);
    } },
    // The pipe one walks into. Those who went before stand at its lip in their wax.
    { id: 'cave', r: 16, make(y, h, a) {
      const b = y.b, v0 = -h.r + 4.6, X = (u, v) => h.x + Math.sin(a) * v + Math.cos(a) * u, Z = (u, v) => h.z + Math.cos(a) * v - Math.sin(a) * u;
      b.add('pipe_cave', X(0, v0), Z(0, v0), a, 1.1); y.keep(X(0, v0), Z(0, v0), 5.2); y.lamp(X(0, v0 - .4), 1.9, Z(0, v0 - .4), 13, 1.35); b.paint('wax', X(0, v0 + 1), Z(0, v0 + 1), 5.5, .8, .6);
      for (const [u, v, f] of [[-2.6, 6.4, 'a'], [2.9, 7.4, 'c'], [-1.7, 9.6, 'b']]) if (b.rnd() < .86) y.put('wax_figure_' + f, X(u, v0 + v), Z(u, v0 + v), a + PI + b.rand(-.3, .3), b.rand(.95, 1.08), 0, 0, 0, 1);
      for (const e of [-1, 1]) if (y.put('candle_tall', X(e * 2.7, v0 + 5.1), Z(e * 2.7, v0 + 5.1), 0, 1, 0, 0, 0, 1)) y.keep(X(e * 2.7, v0 + 5.1), Z(e * 2.7, v0 + 5.1), .5); y.lamp(X(-2.4, v0 + 5.8), 1.9, Z(-2.4, v0 + 5.8), 8, .8);
      floor(y, X(0, v0 + 6), Z(0, v0 + 6), 6, 7); y.put('pipe_fallen_great', X(9, 3), Z(9, 3), a + 1.1, 1, -.2, 0, 0, 2.4); if (b.chance(.35)) b.loot(b.pick(['med', 'cells']), X(1.5, v0 - 1.2), Z(1.5, v0 - 1.2));
    } },
    // Here the great pipes came down, not long ago: they lie across one another, and somebody lies under them.
    { id: 'fall', r: 18, kinds: ['canyon_c', 'canyon_c', 'canyon_b', 'canyon_a'], make(y, h, a) {
      const b = y.b, X = (u, v) => h.x + Math.sin(a) * v + Math.cos(a) * u, Z = (u, v) => h.z + Math.cos(a) * v - Math.sin(a) * u, down = (u, v, t, s, up = -.12, tx = 0) => { const x = X(u, v), z = Z(u, v); b.add('pipe_fallen_great', x, z, a + t, s, up, tx); for (const e of [-3.6, 0, 3.6]) y.keep(x + Math.sin(a + t) * e, z + Math.cos(a + t) * e, 1.7); b.paint('bone', x, z, 6, .5, .9); };
      // (each lies the way that leaves the lanes most room, the second over the first)
      const lie = (u, v, not) => { let best = -1, way = 0; for (let i = 0; i < 9; i++) { const t = .2 + i * PI / 9; if (not !== undefined && Math.abs(Math.sin(t - not)) < .42) continue; let m = 5.4; for (let e = -6; e <= 6; e += 3) m = Math.min(m, y.middle(X(u, v) + Math.sin(a + t) * e, Z(u, v) + Math.cos(a + t) * e)); m += .8 * Math.abs(Math.sin(t)); if (m > best) { best = m; way = t; } } return best > 3.7 ? way : undefined; };
      const one = lie(-1, -11), two = lie(1.2, -9, one); if (one !== undefined) down(-1, -11, one, 1.08); if (two !== undefined) down(1.2, -9, two, .92, .62, -.13); if (b.chance(.8)) y.put('organ_pier', X(-1, -h.r + 1.4), Z(-1, -h.r + 1.4), 0, .9, 0, .05, .04, 2);
      for (let i = 0, n = 0; i < 12 && n < 2; i++) { const t = b.rnd() * TAU, x = h.x + Math.sin(t) * 12, z = h.z + Math.cos(t) * 12; if (y.middle(x, z) > 6.2 && y.fits(x, z, 3.4, 0)) { b.add('pipe_fallen_great', x, z, t + PI / 2 + b.rand(-.3, .3), b.rand(.75, .9), -.15); y.keep(x, z, 4.6); n++; } }
      for (let i = 0; i < 26; i++) { const t = b.rnd() * TAU, d = b.rand(5, h.r - 1); y.put(b.pick(['column_heap', 'pipe_fallen', 'column_heap', 'bones_loose']), h.x + Math.sin(t) * d, h.z + Math.cos(t) * d, t * 5, b.rand(.6, 1.1), -.15); }
      b.add('body_wrapped', X(-1.9, -4.9), Z(-1.9, -4.9), a + 1.4); b.add('candle_bank', X(-3.6, -5.6), Z(-3.6, -5.6), a + .3); b.add('candles_many', X(-.3, -4.3), Z(-.3, -4.3), 1); y.put(b.pick(['kneeler_b', 'kneeler_d']), X(-2, -3.3), Z(-2, -3.3), a + PI, 1, 0, 0, 0, 0); y.lamp(X(-2.4, -4.5), 1.6, Z(-2.4, -4.5), 14, 1.3); b.paint('wax', X(-2.4, -5), Z(-2.4, -5), 3, .8, .7);
      floor(y, h.x, h.z, 6, 12); if (b.chance(.25)) b.loot(b.pick(['ammo', 'cells']), X(-4.4, -3.6), Z(-4.4, -3.6));
    } },
    // Round a tower: the canyon opens on the Great Voice, and trumpets shout at one another over the way to it.
    { id: 'voice', r: 17, make(y, h, a) {
      const b = y.b; b.add('pipe_tower', h.x, h.z, a, 1.08); y.keep(h.x, h.z, 4.8); for (let i = 0; i < 5; i++) { const t = a + (i - 2) * .52, x = h.x + Math.sin(t) * 5.4, z = h.z + Math.cos(t) * 5.4; if (i === 2) { b.add('candle_bank', x, z, t); y.lamp(x + Math.sin(t) * .8, 1.7, z + Math.cos(t) * .8, 13, 1.2); } else b.add(b.pick(['candles_many', 'candles_few', 'wax_mound_a']), x, z, t, b.rand(.6, .9)); }
      b.paint('wax', h.x + Math.sin(a) * 5, h.z + Math.cos(a) * 5, 5, .85, .7); floor(y, h.x, h.z, 5, 13); let n = 0; for (const w of y.walls) { if (n > 6 || w.lane !== y.ways[0] || w.part === 'organ_pier' || b.chance(.25)) continue; const [x, z] = y.foot(w, b.rand(-2, 2), .1); b.add('pipe_trumpets', x, z, w.yaw, b.rand(1, 1.25), b.rand(6.4, 9.5)); n++; }
    } },
    // Nothing at all: three pipes, one pew before them, a candle or two, and somebody who has been listening for a very long time.
    { id: 'silence', r: 21, make(y, h, a) {
      const b = y.b, X = (u, v) => h.x + Math.sin(a) * v + Math.cos(a) * u, Z = (u, v) => h.z + Math.cos(a) * v - Math.sin(a) * u; for (const [u, v, t, k] of [[0, -12.6, 0, 1.3], [-6.2, -11, .5, 1.1], [6.4, -10.6, -.5, 1.16]]) y.put('pipes_a', X(u, v), Z(u, v), a + t, k, 0, 0, 0, 2.6);
      b.add('pew', X(.6, -7.4), Z(.6, -7.4), a + PI, 1); y.keep(X(.6, -7.4), Z(.6, -7.4), 2.2); b.add('narthex_dead_sit', X(.4, -7.35), Z(.4, -7.35), a + PI, 1, .1); b.add('candle', X(1.4, -7.4), Z(1.4, -7.4), 0, 1, .52); b.add('candle_tall', X(-1.2, -8), Z(-1.2, -8), 0); b.add('candles_few', X(2.2, -8.6), Z(2.2, -8.6), 2); y.lamp(X(-.6, -8.6), 1.9, Z(-.6, -8.6), 13, 1.15);
      floor(y, X(0, -7), Z(0, -7), 6, 6);
    } }
  ];
  // No block has its neighbours' plan: one step east is one on, one south three on, in a round of eight.
  const planOf = b => PLANS[((b.bx + 3 * b.bz) % 8 + 8) % 8];

  /* ---------------------------------------------------------------- the land */
  P.land('organ', {
    name: 'The Organ Canyons', ground: { silt: .3, wet: .22, ash: .12, bone: .06 },
    make(b) {
      const y = new Yard(b), s = b.seed, H = SIDE / 2, plan = planOf(b); y.ways = [];
      // the roads come first: each is a canyon of its own
      for (const r of b.roads) {
        const alongZ = r.axis === 'z', pts = []; for (let t = 0; t <= SIDE; t += 2) { const w = (alongZ ? b.z0 : b.x0) + t, c = r.c(w) - (alongZ ? b.x0 : b.z0); pts.push(alongZ ? [c, t] : [t, c]); }
        if (pts.every(p => p[0] < -22 || p[1] < -22 || p[0] > SIDE + 22 || p[1] > SIDE + 22)) continue;
        const grand = r.id === 'processional' && b.z0 < 0; y.lane(pts, r.half + (grand ? STAND : 3.2), { road: r, grand });
      }
      // the square, away from the roads
      const h = { x: H, z: H, r: plan.r }; let best = -1e9; for (let i = 0; i < 9; i++) { const x = H + b.rand(-17, 17), z = H + b.rand(-17, 17), k = Math.min(b.roadGap(x, z) - 3 - plan.r, 9) - Math.hypot(x - H, z - H) * .1; if (k > best) { best = k; h.x = x; h.z = z; } }
      if (best < 3) h.r = Math.max(9, plan.r + Math.min(0, best - 3));
      const ends = [[crossing(b.bx, b.bz, 0, s), 0], [crossing(b.bx, b.bz + 1, 0, s), 1], [crossing(b.bx, b.bz, 1, s), 2], [crossing(b.bx + 1, b.bz, 1, s), 3]];
      for (const [c, k] of ends) {
        if (!c) continue; const x = k === 0 || k === 1 ? c.at : k === 2 ? 0 : SIDE, z = k < 2 ? k * SIDE : c.at, q = b.rand(.4, .62), cx = k < 2 ? c.at : x + (h.x - x) * q, cz = k < 2 ? z + (h.z - z) * q : c.at; y.ways.push(y.lane(bent(x, z, cx, cz, h.x, h.z, b.pick([-1, 1]) * b.rand(3, 7)), c.half));
      }
      // (a road that only passes by is joined to the square)
      for (const l of y.lanes.filter(l => l.road)) { let d = 1e9, p = null; for (const q of l.pts) { const v = Math.hypot(q[0] - h.x, q[1] - h.z); if (v < d) { d = v; p = q; } } if (d < 90 && !y.ways.some(w => Math.hypot(w.pts[0][0] - p[0], w.pts[0][1] - p[1]) < 30)) y.lane(straight(p[0], p[1], h.x, h.z), 5.6); }
      y.ways.sort((p, q) => q.pts.length - p.pts.length); y.discs.push(h);
      if (plan.before) { y.chart(); plan.before(y, h); }
      y.chart();
      for (const [part, x, z, , k] of GRAND) { const q = x - b.x0, r = z - b.z0; if (q < -20 || r < -20 || q > SIDE + 20 || r > SIDE + 20) continue; if (part === 'pipe_tower') y.walls.push([q, r - 1, q, r + 1, 2.6 * k]); else for (const e of [-1, 1]) y.walls.push([q + e * 8 * k, r, q + e * 11.4 * k, r, 2 * k]); }

      // the walls: along the roads, along the ways, round the square, and a front toward the other lands
      const o = { kinds: plan.kinds };
      for (const l of y.lanes.slice()) { const big = l.grand ? .3 : 0; for (const side of [-1, 1]) y.row(l, side, l.grand ? { long: 15.4, big, off: l.half + 3.2, turn: .15 } : l.cleft ? { long: 12.4, big: -.08 } : o); }
      for (const c of y.discs.slice()) { const n = Math.round(c.r * TAU / 2), a0 = b.rnd() * TAU; y.row({ pts: Array.from({ length: n + 1 }, (_, i) => [c.x + Math.sin(a0 + i / n * TAU) * c.r, c.z + Math.cos(a0 + i / n * TAU) * c.r]), half: 0 }, 1, { ...o, off: 2.7 + 20 / c.r }); }
      for (const [dx, dz, p] of [[0, -1, straight(0, 3.6, SIDE, 3.6)], [0, 1, straight(SIDE, SIDE - 3.6, 0, SIDE - 3.6)], [-1, 0, straight(3.6, SIDE, 3.6, 0)], [1, 0, straight(SIDE - 3.6, 0, SIDE - 3.6, SIDE)]]) if (P.landAt(b.x0 + H + dx * SIDE, b.z0 + H + dz * SIDE) !== 'organ') y.row({ pts: p, half: 0 }, 1, { off: 0, turn: .2 });
      // (what a square is about stands where no way comes in, and looks across it)
      let a = 0, most = -1e9; for (let i = 0; i < 32; i++) { const t = i / 32 * TAU, g = y.middle(h.x + Math.sin(t) * h.r * .9, h.z + Math.cos(t) * h.r * .9); if (g > most) { most = g; a = t + PI; } }
      plan.make(y, h, a);

      // the ground: pale clay along the ways, a thread of water that finds the lowest place, trodden bone
      for (const l of y.lanes) { if (l.road) continue; const p = l.pts, wide = l.half; for (let i = 0; i + 4 < p.length; i += 4) { if (Math.min(b.roadGap(...p[i]), b.roadGap(...p[i + 4])) < 1) continue; b.strip('silt', p[i][0], p[i][1], p[i + 4][0], p[i + 4][1], wide * .95, .62, .7); if (hash(i, b.bx * 7 + b.bz, 613, s) < .3) continue; const k = Math.sin(i * .35 + b.bx) * wide * .34, q = Math.sin((i + 4) * .35 + b.bx) * wide * .34; b.strip('wet', p[i][0] + k, p[i][1] + k, p[i + 4][0] + q, p[i + 4][1] + q, 1.1 + hash(i, b.bz * 5 + b.bx, 614, s) * 1.3, .66, .9); } }
      b.paint('silt', h.x, h.z, h.r, .55, .6); for (let i = 0; i < 4; i++) b.paint(b.pick(['bone', 'ash', 'wet']), h.x + b.rand(-9, 9), h.z + b.rand(-9, 9), b.rand(2, 4.5), b.rand(.5, .8), .9);

      // along the Processional: lamps at both edges of the road, in pairs, and trumpets over them that all shout the same way
      if (y.lanes.some(l => l.grand)) {
        for (let z = 13; z < SIDE; z += 25.6) for (const x of [-7, 7]) { const q = x - b.x0; if (q > 0 && q < SIDE && b.z0 + z < -258 && b.free(q, z, .4, .5)) { b.add('bone_lamp', q, z, x > 0 ? -PI / 2 : PI / 2, 1.25); y.keep(q, z, 1); y.lamp(q, 3, z, 11, 1); } }
        for (const w of y.walls) if (w.lane && w.lane.grand && w.part[0] === 'c' && b.chance(.55)) { const [x, z] = y.foot(w, b.rand(-3, 3), .15); b.add('pipe_trumpets', x, z, w.yaw, b.rand(1.35, 1.7), b.rand(8.5, 11)); }
      }

      // lights at the foot of the walls, from one to the next
      const lit = []; for (const w of y.walls) { if (!w.lane || !w.lane.pts || w.part === 'organ_pier' || y.lit >= 9) continue; const road = w.lane.grand; if (lit.some(q => Math.hypot(q.x - w.x, q.z - w.z) < (road ? 23 : 27)) || Math.hypot(w.x - h.x, w.z - h.z) < h.r + 6 && plan.id !== 'silence' || !b.chance(road ? .95 : .75)) continue; if (shrine(y, w, b.rand(-1.5, 1.5) * (road ? 2 : 1))) lit.push(w); }
      finds(y, 4 + Math.floor(b.rnd() * 3)); rubble(y, 24 + Math.floor(b.rnd() * 10));
      for (const l of y.lanes) if (!l.road) for (let i = 4; i < l.pts.length - 2; i += 5) if (b.chance(.62)) { const e = b.pick([-1, 1]) * (l.half - b.rand(1.2, 2.6)), p = l.pts[i], q = l.pts[i + 1], n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = p[0] - (q[1] - p[1]) / n * e, z = p[1] + (q[0] - p[0]) / n * e; if (b.free(x, z, .8, .5)) b.add(b.chance(.72) ? 'basalt_floor' : 'bones_loose', x, z, b.rnd() * TAU, b.rand(.7, 1.15), -.01); }
      // what is seen over the walls: a voice standing by itself in ground nobody can reach
      let towers = 0; for (let i = 0; i < 24 && towers < 2; i++) { const x = b.rand(12, SIDE - 12), z = b.rand(12, SIDE - 12); if (y.gap(x, z) < 10 || y.walls.some(w => toSegment(x, z, w[0], w[1], w[2], w[3]) < 7) || !b.free(x, z, 4)) continue; b.add('pipe_tower', x, z, b.rnd() * TAU, b.rand(.8, 1.1)); y.walls.push([x, z, x + .1, z, 4]); towers++; }

      // where the dead come up: along the ways and round the square, never against a wall
      let dead = 0; for (const l of y.lanes) { const p = l.pts; for (let i = 5; i < p.length - 2; i += 6) { const e = b.rand(-1, 1) * (l.half - 2), q = p[i], r = p[i + 1], n = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, x = q[0] - (r[1] - q[1]) / n * e, z = q[1] + (r[0] - q[0]) / n * e; if (dead < 22 && x > 1 && z > 1 && x < SIDE - 1 && z < SIDE - 1 && b.free(x, z, .5, .5) && !y.kept.some(k => Math.hypot(x - k[0], z - k[1]) < k[2] + .6)) { b.grave(x, z); dead++; } } }
      for (let i = 0; i < 8; i++) { const t = b.rnd() * TAU, d = b.rand(.3, .85) * h.r, x = h.x + Math.sin(t) * d, z = h.z + Math.cos(t) * d; if (b.free(x, z, .5, .5) && !y.kept.some(k => Math.hypot(x - k[0], z - k[1]) < k[2] + .6)) b.grave(x, z); }
    }
  });

  return P;
});
