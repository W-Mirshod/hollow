// The Hollow: the two city lands of Helion: 'tenement' (The Pilgrims' Quarter) and 'market' (The Shadow Market).
// Contract: docs/ECLIPSE_PLAIN.md (furnishing the land), docs/HELION.md, P.land in public/plain/world.js.
//
// A block is a piece of a town plan. How it is made, in this order:
//   1. The frame. Two lanes cross each side of a block, about 13 m from its corners: where exactly goes by the side itself
//      (crossing(), the same for both blocks that share it), so any two blocks join whatever plan they have. A road of the
//      realm that crosses the side takes the place of the lane beside it. Along the sides stand rows of houses with their
//      backs on the border, so two blocks close up back to back.
//   2. The heart, what lies between those four lanes, is laid out by one of the plans: turned, mirrored, to any size.
//   3. Houses stand in rows, wall to wall. Whatever would stand on a road or on a landmark's ground is left out, and the hole
//      closed by a broken wall and rubble, open to the way.
//   4. Everything else asks the walls that stand: what hangs over a lane is tied to the two walls it finds there, a lamp hangs
//      on the wall that is behind it, and nothing is put down where less than a way of 2.5 m would be left.
// No ground is ever shut in: courts and yards are open to a lane, and between houses there is no gap or one that lets through.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'), require('./parts-city.js'), require('./lamps.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { PI, sin, cos, abs, min, max, hypot, floor, ceil, round, sqrt, atan2 } = Math;
  const SOUTH = 0, EAST = PI / 2, NORTH = PI, WEST = -PI / 2, B = P.BLOCK;
  // A direction as one of the four.
  const facing = yaw => { const k = (round(yaw / EAST) % 4 + 4) % 4; return k === 3 ? WEST : k * EAST; };
  const MOST = 24;                                   // kinds of part in a block

  /* ================================================================ the tools of a town */
  // Lists of what stands in each square of 8 m, so that a question about a place asks only what is near it.
  const CELL = 8, EDGE = 3, SIDE = B / CELL + EDGE * 2, cellOf = v => max(0, min(SIDE - 1, floor(v / CELL) + EDGE));
  // (three of them, used again for every block)
  const STORES = [0, 1, 2].map(() => {
    const cells = Array.from({ length: SIDE * SIDE }, () => []), all = [];
    all.cells = cells; all.clear = () => { all.length = 0; for (const c of cells) c.length = 0; return all; }; all.put = (v, x0, z0, x1, z1) => { all.push(v); for (let j = cellOf(z0); j <= cellOf(z1); j++) for (let i = cellOf(x0); i <= cellOf(x1); i++) cells[j * SIDE + i].push(v); };
    return all;
  });
  // One of these a block: it puts things down through `b` and remembers what stands where.
  function town(b) {
    const [walls, things, openings] = STORES.map(q => q.clear()), houses = [], marks = [], lit = [], holes = [], courts = [], passes = [], rooms = [], yards = [], lanes = [], kinds = new Set();
    const T = { b, walls, things, houses, rooms, yards, lanes, kinds, openings, lit, holes, courts, passes, ruin: 0 };
    const may = (...names) => { let n = kinds.size; for (const k of names) if (!kinds.has(k)) n++; return n <= MOST; };
    // Everything solid is kept as a box or a post: [x, z, r, hx, hz, cos, sin, underside, top, house].
    const keep = (to, name, x, z, yaw, s, y, house) => {
      const c = cos(yaw), n = sin(yaw);
      for (const q of P.PARTS.get(name).solids) { const mx = x + (q.x * c + q.z * n) * s, mz = z + (q.z * c - q.x * n) * s, e = (q.r || hypot(q.hx, q.hz)) * s; to.put([mx, mz, (q.r || 0) * s, (q.hx || 0) * s, (q.hz || 0) * s, cos(yaw + q.yaw), sin(yaw + q.yaw), q.y0 * s + y, q.h * s + y, house], mx - e, mz - e, mx + e, mz + e); }
    };
    function add(name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) { kinds.add(name); b.add(name, x, z, yaw, s, y, tx, tz); keep(things, name, x, z, yaw, s, y, null); }

    // Is a box of ground free of roads (by `verge` metres) and of the landmarks' own ground?
    function fits(x, z, hx, hz, yaw = 0, verge = 1) {
      const c = cos(yaw), n = sin(yaw), far = hypot(hx, hz); if (b.roadGap(x, z) > far + verge && b.free(x, z, far + .4, -1e6) && !SQUARES.some(q => hypot(b.x0 + x - q.x, b.z0 + z - q.z) < q.r + far + 7.5)) return true;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        if (abs(i) < 2 && abs(j) < 2 && (i || j)) continue; const u = i / 2 * hx, v = j / 2 * hz, px = x + u * c + v * n, pz = z + v * c - u * n;
        if (b.roadGap(px, pz) < verge || !b.free(px, pz, .2, -1e6)) return false;
        for (const q of SQUARES) if (hypot(b.x0 + px - q.x, b.z0 + pz - q.z) < q.r + (T.ring && q === P.PLACES.bell ? 7.5 : .4)) return false;
      }
      return true;
    }
    function house(name, x, z, yaw, s = 1, y = 0) {
      kinds.add(name); b.add(name, x, z, yaw, s, y); const h = { name, x, z, yaw, s, c: cos(yaw), n: sin(yaw) }; keep(walls, name, x, z, yaw, s, y, h); houses.push(h);
      const H = P.HOUSES[name]; if (H) for (const [list, door] of [[H.windows, false], [H.doors, true]]) for (const [ox, oy, oz] of list) { const px = x + (ox * h.c + oz * h.n) * s, pz = z + (oz * h.c - ox * h.n) * s; openings.put([px, oy * s, pz, door], px, pz, px, pz); }
      if (/^house_open/.test(name)) rooms.push(h);
      return h;
    }
    // A house of the next block that is known to stand there: only its walls count.
    const ghost = (name, x, z, yaw, s) => keep(walls, name, x, z, yaw, s, 0, null);
    // A point in a house's (or anything's) own metres, in the block.
    const at = (h, x, z) => [h.x + (x * h.c + z * h.n) * h.s, h.z + (z * h.c - x * h.n) * h.s];

    // The first solid of a list from (x, z) along (dx, dz) at height y: { d, x, z, yaw (the way its face looks), house, top }, or null.
    function ray(list, x, z, dx, dz, y, far) {
      let best = far, hit = null, hx = 0, hz = 0; const i0 = cellOf(min(x, x + dx * far)), i1 = cellOf(max(x, x + dx * far)), j0 = cellOf(min(z, z + dz * far)), j1 = cellOf(max(z, z + dz * far));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const q of list.cells[j * SIDE + i]) {
        if (y < q[7] || y >= q[8]) continue; const ox = x - q[0], oz = z - q[1], reach = q[2] || q[3] + q[4]; if (abs(ox) > reach + best || abs(oz) > reach + best) continue;
        if (q[2] > 0) { const t = -(ox * dx + oz * dz), e = q[2] * q[2] - (ox * ox + oz * oz - t * t); if (e <= 0) continue; const d = t - sqrt(e); if (d < 0 || d >= best) continue; best = d; hit = q; hx = ox + dx * d; hz = oz + dz * d; continue; }
        const u = ox * q[5] - oz * q[6], v = ox * q[6] + oz * q[5], p = dx * q[5] - dz * q[6], w = dx * q[6] + dz * q[5]; let a0 = -1e9, a1 = 1e9, deep = false;
        if (abs(p) > 1e-6) { const e = (-q[3] - u) / p, g = (q[3] - u) / p; a0 = min(e, g); a1 = max(e, g); } else if (abs(u) > q[3]) continue;
        if (abs(w) > 1e-6) { const e = (-q[4] - v) / w, g = (q[4] - v) / w, m = min(e, g); if (m > a0) { a0 = m; deep = true; } a1 = min(a1, max(e, g)); } else if (abs(v) > q[4]) continue;
        if (a1 <= a0 || a1 < 0 || a0 >= best) continue; if (a0 < 0) return null;       // (one stands inside it)
        best = a0; hit = q; if (deep) { const k = w > 0 ? -1 : 1; hx = k * q[6]; hz = k * q[5]; } else { const k = p > 0 ? -1 : 1; hx = k * q[5]; hz = -k * q[6]; }
      }
      return hit && { d: best, x: x + dx * best, z: z + dz * best, yaw: atan2(hx, hz), house: hit[9], top: hit[8] };
    }
    const wall = (x, z, dx, dz, y, far = 13) => ray(walls, x, z, dx, dz, y, far);
    // Metres of free way from a point: to the next wall or thing, at the height of a knee.
    const way = (x, z, dx, dz, far = 9) => { const a = ray(walls, x, z, dx, dz, .5, far), c = ray(things, x, z, dx, dz, .42, a ? a.d : far); return c ? c.d : a ? a.d : far; };
    // Nothing solid within r of a point, at knee height and above.
    function clear(x, z, r) {
      const i0 = cellOf(x - r), i1 = cellOf(x + r), j0 = cellOf(z - r), j1 = cellOf(z + r);
      for (const list of [walls, things]) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const q of list.cells[j * SIDE + i]) {
        if (q[7] > 1.7 || q[8] < .3) continue; const ox = x - q[0], oz = z - q[1];
        if (q[2] > 0) { if (ox * ox + oz * oz < (q[2] + r) ** 2) return false; continue; }
        const u = max(0, abs(ox * q[5] - oz * q[6]) - q[3]), v = max(0, abs(ox * q[6] + oz * q[5]) - q[4]); if (u * u + v * v < r * r) return false;
      }
      return true;
    }
    // Is a point of a wall free of windows and doors, `r` metres about?
    const near = (x, z, r, test) => { for (let j = cellOf(z - r); j <= cellOf(z + r); j++) for (let i = cellOf(x - r); i <= cellOf(x + r); i++) for (const o of openings.cells[j * SIDE + i]) if (test(o)) return true; return false; };
    const blank = (x, y, z, r) => !near(x, z, r, o => abs(o[0] - x) < r && abs(o[2] - z) < r && (o[3] ? y - o[1] < 2.9 && y > o[1] : abs(o[1] + .5 - y) < r));

    // Is there a door in a wall within r of this point?
    const door = (x, z, r) => near(x, z, r, o => o[3] && o[1] < 1 && abs(o[0] - x) < r && abs(o[2] - z) < r);
    // Puts a thing down where nothing stands within `r` metres (its own keep, when left out) and it is no road.
    const put = (name, x, z, yaw = 0, s = 1, r = P.PARTS.get(name).keep * s) => { if (!may(name) || x < 0 || z < 0 || x > B || z > B || b.roadGap(x, z) < r + .6 || !b.free(x, z, r, -1e6) || !clear(x, z, r)) return false; for (const m of marks) if (hypot(m[0] - x, m[1] - z) < m[2] + r) return false; marks.push([x, z, r]); add(name, x, z, yaw, s); return true; };
    // A lamp (lamps.js). Every third is dead; more are where the city is.
    const lamp = (name, x, z, yaw, y = 0, o = {}) => { if (!may(name)) return null; kinds.add(name); keep(things, name, x, z, yaw, o.s || 1, y, null); const at = P.lantern(b, name, x, z, yaw, y, { dead: b.chance(.27 + T.ruin * .4), ...o }); if (at) T.lit.push([x, z]); return at; };

    // A bare light, without a lamp of its own.
    const lampAt = (x, y, z, power = 1) => { const at = P.LAMPS.lantern_a; b.lamp(x, y, z, at.color, .3, { reach: 7, power, group: P.lampGroup(b.x0 + x, b.z0 + z), live: .6 }); T.lit.push([x, z]); };

    return Object.assign(T, { may, lampAt, ghost, add, fits, house, at, wall, way, clear, blank, door, put, lamp, marks });
  }
  // The story's places whose ground no house may take, whoever builds them (core.js).
  const SQUARES = Object.values(P.PLACES).filter(q => q.r > 20);

  /* ================================================================ rows of houses */
  // What a row is made of: [part, quarter turns, metres to its left and right (seen from the lane), depth, weight, weight in ruins].
  const TILES = [
    ['house_a', 0, 4, 4, 8, .4, .4], ['house_b', 0, 4, 4, 8, .5, .4], ['house_j', 0, 4, 3.35, 8, .5, .5], ['house_h', 0, 4, 4.25, 8, .35, 1], ['house_g', 0, 8, 8, 8, 3.4, 2],
    ['house_c', -1, 6, 6, 8, 3, 1.8], ['house_d', -1, 6, 6, 8, 3, 1.8], ['house_open_a', 0, 4, 4, 8, .8, .6], ['house_open_c', 0, 4, 4, 8, .6, .4], ['house_ruin', 0, 4, 4, 8, .25, 2.2], ['house_rubble', 0, 4, 4, 8, .12, 1.8],
    ['house_c', 0, 4, 4, 12, .6, .5], ['house_c', 2, 4, 4, 12, .2, .2], ['house_d', 0, 4, 4, 12, .6, .5], ['house_i', 0, 4, 4, 12, .35, 1.2], ['house_open_b', 0, 4, 4, 12, .8, .6], ['house_e', 0, 6, 6, 12, 4, 2.2], ['house_e', 1, 6, 6, 12, 1, .5], ['house_f', 0, 6, 6, 12, 4, 2.2], ['house_f', -1, 6, 6, 12, 1, .5]
  ].map(([part, turn, l, r, d, sound, ruined]) => ({ part, turn: turn * PI / 2, l, r, w: l + r, d, sound, ruined, open: /open/.test(part), low: /ruin|rubble/.test(part) }));
  // Which houses a district has beside those every one has: neighbours of four blocks share theirs, which saves shapes in one picture.
  const STOCK = [['house_a', 'house_c', 'house_f', 'house_b'], ['house_d', 'house_e', 'house_j', 'house_a'], ['house_b', 'house_d', 'house_f', 'house_j'], ['house_c', 'house_e', 'house_b', 'house_d']];

  // Chooses the houses of a row `len` metres long and `depth` deep: [{ tile, s }], which fill it to the ends.
  function choose(T, len, depth, o) {
    const { b } = T, list = T.tiles.filter(t => t.d <= depth + .8 && !(o.whole && t.low) && !(t.open && (o.sealed || T.rooms.length > 4)) && !(o.ways === false && t.open) && !(o.shut && (t.low || t.open || t.part === 'house_i' || t.d < depth - .8)));
    let best = null, score = 1e9;
    for (let go = 0; go < 14 && score > .02; go++) {
      const out = []; let sum = 0;
      while (sum < len * 1.0 - 4) {
        const last = out[out.length - 1], fit = list.filter(t => t !== last && !(last && t.part === last.part) && sum + t.w < len * 1.06 + 1.4 && !(t.open && out.some(q => q.open && len < 60)) && !(t.low && last && last.low && T.ruin < .5)); if (!fit.length) break;
        let all = 0; const g = fit.map(t => all += (t.d < depth - 3 ? o.fore ?? .15 : 1) * (t.sound + (t.ruined - t.sound) * T.ruin) * (t.open && T.rooms.length < 2 ? 2.4 : 1)); const k = b.rnd() * all; out.push(fit[g.findIndex(v => v >= k)]); sum += out[out.length - 1].w;
      }
      if (!out.length) return null;
      const s = (len + .2 * (out.length - 1)) / sum, e = s > 1.06 ? (s - 1.06) * 8 : s < .95 ? .95 - s : 0; if (e < score) { score = e; best = out; }
    }
    return best;
  }
  // A row: (x, z) the middle of its front line, yaw the way it looks, len along it, depth behind it. Its back is flush, so what is
  // less deep leaves a small forecourt. o: whole (no ruins), fore (how likely forecourts are), ways: false (no walk-in houses), jag;
  // shut: its front is closed off by somebody else's houses, so it has no hollow of any kind there.
  function row(T, x, z, len, yaw, depth, o = {}) {
    if (len < 6.5) return; const { b } = T, f = { x, z, c: cos(yaw), n: sin(yaw), s: 1 }, list = choose(T, len, depth, o); if (!list) return;
    const sum = list.reduce((a, t) => a + t.w, 0), n = list.length, s = max(.95, min(1.07, (len + .2 * (n - 1)) / sum)), lap = n > 1 ? (sum * s - len) / (n - 1) : 0; let u = -len / 2 + (n === 1 ? (len - sum * s) / 2 : 0), was = 9;
    for (const t of list) {
      let push = t.low || t.open ? 0 : b.rand(-.22, .3) * (o.jag ?? 1); if (abs(push - was) < .09) push += push < was ? -.12 : .12; was = push;
      const v = -depth + t.d * s / 2 + max(push, 0) + min(0, push) * .6, [hx, hz] = T.at(f, u + t.l * s, v), turn = yaw + t.turn + (t.open ? 0 : b.rand(-.012, .012));
      if (T.fits(...T.at(f, u + t.w * s / 2, v), t.w * s / 2, t.d * s / 2, yaw)) {
        const h = T.house(t.part, hx, hz, turn, t.part === 'house_rubble' ? s * .9 : s); h.front = yaw; h.w = t.w * s; h.d = t.d * s; h.row = o;
        if (depth - t.d * s > 2.4) T.yards.push({ x: f.x, z: f.z, c: f.c, n: f.n, s: 1, yaw, u: u + t.w * s / 2, v: -(depth - t.d * s) / 2, w: t.w * s - .6, d: depth - t.d * s, kind: 'fore', house: h });
      } else T.holes.push({ f, yaw, u: u + t.w * s / 2, w: t.w * s, depth });
      u += t.w * s - lap;
    }
  }
  // The same from a box of ground: face the side that is its front.
  function rowIn(T, x0, z0, x1, z1, face, o) {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, wide = face === SOUTH || face === NORTH;
    if (wide) row(T, mx, face === SOUTH ? z1 : z0, x1 - x0, face, z1 - z0, o); else row(T, face === EAST ? x1 : x0, mz, z1 - z0, face, x1 - x0, o);
  }
  // An island of houses between lanes: one row, or two back to back along its longer side. o.rot turns it a little about its middle.
  function island(T, x0, z0, x1, z1, o = {}) {
    const { b } = T, w = x1 - x0, d = z1 - z0; if (w < 6.5 || d < 6.5) return;
    const along = o.along ? o.along === 'x' : w >= d, len = along ? w : d, deep = along ? d : w, turn = (along ? 0 : EAST) + (o.rot || 0), f = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, c: cos(turn), n: sin(turn), s: 1 };
    if (deep < 14.4) { const face = o.face === undefined ? b.chance(.5) : (along ? o.face === SOUTH : o.face === EAST), k = face ? 1 : -1; row(T, ...T.at(f, 0, deep / 2 * k), len, turn + (face ? 0 : PI), deep, { ...o, lane2: true }); return; }
    let a = deep > 19.7 ? 12 : deep > 15.7 ? b.pick([8, 12]) : 8, c = deep > 19.7 ? 12 : deep > 15.7 ? 20 - a : 8; const sealed = a + c > deep + .5, slack = max(0, deep - a - c) / 2; a += slack; c += slack;   // (their backs always touch)
    // (o.blind: the side that lies on the border, a yaw: the neighbour's houses may stand there)
    const blind = way => o.blind !== undefined && cos(turn + way - o.blind) > .5;
    row(T, ...T.at(f, 0, deep / 2), len, turn, min(a, deep), { ...o, sealed, shut: blind(0) }); row(T, ...T.at(f, 0, -deep / 2), len, turn + PI, min(c, deep), { ...o, sealed, shut: blind(PI) });
  }

  /* ================================================================ the frame of a block */
  const CITY = new Set(['tenement', 'market']);
  const FRONT = 1.5;                                 // metres from a road's edge to the houses along it
  // Where the lanes cross a side of a block: two spans [from, to] in metres along it. axis 'z': the side runs along x at the
  // height of world z = line; 'x' the other way. Both blocks of a side ask with the same words and get the same answer.
  function crossing(b, axis, bx, bz) {
    const h = k => P.hash(bx, bz, (axis === 'z' ? 7100 : 7200) + k, b.seed), base = (axis === 'z' ? bx : bz) * B, line = (axis === 'z' ? bz : bx) * B, c = [h(1) < .5 ? 11 : 15, h(2) < .5 ? 113 : 117], out = c.map(m => [m - 3, m + 3]);
    for (const r of P.ROADS) {
      if (r.axis !== axis || line < r.from || line > r.to || abs(r.at - base - B / 2) > 160) continue;
      const m = r.c(line) - base; if (m > -r.half - 3 && m < 34) out[0] = [m - r.half - FRONT, m + r.half + FRONT]; else if (m > 94 && m < B + r.half + 3) out[1] = [m - r.half - FRONT, m + r.half + FRONT];
    }
    return out;
  }
  // The road that runs straight through a block between its lanes and its heart (the market street, 40 m from the north side).
  const through = (b, axis) => { const base = axis === 'z' ? b.x0 : b.z0, from = axis === 'z' ? b.z0 : b.x0; for (const r of b.roads) if (r.axis === axis && from >= r.from - 50 && from + B <= r.to + 50) { const m = r.c(from + 64) - base; if (m >= 34 && m <= 94 && abs(r.c(from) - r.c(from + B)) < 2) return [m - r.half - FRONT, m + r.half + FRONT]; } return null; };

  function frame(T) {
    const { b } = T, near = (x, z) => CITY.has(P.landAt(b.x0 + 64 + x * B, b.z0 + 64 + z * B));
    const n = crossing(b, 'z', b.bx, b.bz), s = crossing(b, 'z', b.bx, b.bz + 1), w = crossing(b, 'x', b.bx, b.bz), e = crossing(b, 'x', b.bx + 1, b.bz), mx = round(b.rand(46, 80)), mz = round(b.rand(46, 80));
    const F = { n, s, w, e, mx, mz, city: { n: near(0, -1), s: near(0, 1), w: near(-1, 0), e: near(1, 0) }, street: through(b, 'x') };
    // How far in the lanes along the sides lie, by where along the side one asks.
    F.west = z => z < mz ? n[0] : s[0]; F.east = z => z < mz ? n[1] : s[1]; F.north = x => x < mx ? w[0] : e[0]; F.south = x => x < mx ? w[1] : e[1];
    return T.F = F;
  }
  // The rows along the four sides, their backs on the border, and the corners. spare: how likely a stretch stays open.
  function sides(T, spare) {
    const { b, F } = T, { mx, mz } = F, out = (side, face) => !F.city[side] && b.chance(.6) ? facing(face + PI) : face;
    const strip = (side, a0, a1, depth, face, box) => {
      if (depth < 6.5 || a1 - a0 < 6.5) return; const o = { face, fore: .13 };
      if (a1 - a0 > 30 && b.chance(F.city[side] ? spare : spare * 1.6)) {     // a stretch left out: a court between two blocks
        const w = min(a1 - a0 - 18, b.rand(13, 23)), c = b.rand(a0 + 9, a1 - 9 - w), [x0, z0, x1, z1] = box(c, c + w); fill(box(a0, c), side, face, depth, o); fill(box(c + w, a1), side, face, depth, o);
        T.yards.push({ ...yardIn(x0, z0, x1, z1, face), kind: 'back' }); T.lanes.push({ pts: face === SOUTH || face === NORTH ? [[(x0 + x1) / 2, z0], [(x0 + x1) / 2, z1]] : [[x0, (z0 + z1) / 2], [x1, (z0 + z1) / 2]], w, side: true });
      } else fill(box(a0, a1), side, face, depth, o);
    };
    const fill = ([x0, z0, x1, z1], side, face, depth, o) => { if (depth > 14.4) island(T, x0, z0, x1, z1, { ...o, along: face === SOUTH || face === NORTH ? 'x' : 'z', blind: F.city[side] ? facing(face + PI) : undefined }); else rowIn(T, x0, z0, x1, z1, depth > 11 && depth < 13 ? out(side, face) : face, o); };
    // the corners first: one house, or a short row
    for (const [x0, x1, cx] of [[0, F.n[0][0], 0], [F.n[1][1], B, 1], [0, F.s[0][0], 2], [F.s[1][1], B, 3]]) {
      const top = cx < 2, left = cx % 2 === 0, d = top ? (left ? F.w : F.e)[0][0] : B - (left ? F.w : F.e)[1][1]; if (d < 6.5 || x1 - x0 < 6.5) continue;
      rowIn(T, x0, top ? 0 : B - d, x1, top ? d : B, top ? SOUTH : NORTH, { fore: .1, ways: false });
    }
    for (const [z0, z1] of [[F.w[0][1], mz], [mz, F.w[1][0]]]) strip('w', z0, z1, F.west(z0 + 1)[0], EAST, (a, c) => [0, a, F.west(z0 + 1)[0], c]);
    for (const [z0, z1] of [[F.e[0][1], mz], [mz, F.e[1][0]]]) strip('e', z0, z1, B - F.east(z0 + 1)[1], WEST, (a, c) => [F.east(z0 + 1)[1], a, B, c]);
    for (const [x0, x1] of [[F.n[0][1], mx], [mx, F.n[1][0]]]) strip('n', x0, x1, F.north(x0 + 1)[0], SOUTH, (a, c) => [a, 0, c, F.north(x0 + 1)[0]]);
    for (const [x0, x1] of [[F.s[0][1], mx], [mx, F.s[1][0]]]) strip('s', x0, x1, B - F.south(x0 + 1)[1], NORTH, (a, c) => [a, F.south(x0 + 1)[1], c, B]);
    const mid = q => (q[0] + q[1]) / 2, line = (...pts) => T.lanes.push({ pts, w: 6, rim: true });
    line([mid(F.n[0]), 0], [mid(F.n[0]), mz], [mid(F.s[0]), mz], [mid(F.s[0]), B]); line([mid(F.n[1]), 0], [mid(F.n[1]), mz], [mid(F.s[1]), mz], [mid(F.s[1]), B]);
    line([0, mid(F.w[0])], [mx, mid(F.w[0])], [mx, mid(F.e[0])], [B, mid(F.e[0])]); line([0, mid(F.w[1])], [mx, mid(F.w[1])], [mx, mid(F.e[1])], [B, mid(F.e[1])]);
  }
  const yardIn = (x0, z0, x1, z1, yaw) => { const wide = yaw === SOUTH || yaw === NORTH, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, d = wide ? z1 - z0 : x1 - x0; return { x: mx + sin(yaw) * d / 2, z: mz + cos(yaw) * d / 2, c: cos(yaw), n: sin(yaw), s: 1, yaw, u: 0, v: -d / 2, w: wide ? x1 - x0 : z1 - z0, d }; };

  /* ================================================================ the heart: a plan's own metres */
  // (u, v) from one corner of the heart, U by V metres, turned and mirrored into the block. What touches the heart's edge is
  // drawn in or out until the lane along the side has its width.
  function heart(T) {
    const { b, F } = T, x0 = min(F.n[0][1], F.s[0][1]), x1 = max(F.n[1][0], F.s[1][0]), z1 = max(F.w[1][0], F.e[1][0]); let z0 = min(F.w[0][1], F.e[0][1]);
    if (F.street) {                                    // a street between the northern lane and the heart: a row of islands on its far side
      const [a, c] = F.street, k = b.rand(.4, .6), xm = x0 + (x1 - x0) * k; for (const [p, q] of [[x0, xm - 3], [xm + 3, x1]]) { const zt = max(F.north(p + 1)[1], F.north(q - 1)[1]); island(T, max(p, p === x0 ? F.west(zt + 5)[1] : 0), zt, min(q, q === x1 ? F.east(zt + 5)[0] : 999), a, { along: 'x' }); }
      T.lanes.push({ pts: [[xm, z0], [xm, a]], w: 6 }); z0 = c;
    }
    const X = x1 - x0, Z = z1 - z0, swap = b.chance(.38), U = swap ? Z : X, V = swap ? X : Z, fu = b.chance(.5), fv = b.chance(.5);
    const map = (u, v) => { if (fu) u = U - u; if (fv) v = V - v; return swap ? [x0 + v, z0 + u] : [x0 + u, z0 + v]; };
    const box = (u0, v0, u1, v1) => { const [a, c] = map(u0, v0), [d, e] = map(u1, v1), r = [min(a, d), min(c, e), max(a, d), max(c, e)];
      if (r[0] < x0 + .1) r[0] = max(F.west(r[1] + 1)[1], F.west(r[3] - 1)[1]); if (r[2] > x1 - .1) r[2] = min(F.east(r[1] + 1)[0], F.east(r[3] - 1)[0]);
      if (r[1] < z0 + .1 && !F.street) r[1] = max(F.north(r[0] + 1)[1], F.north(r[2] - 1)[1]); if (r[3] > z1 - .1) r[3] = min(F.south(r[0] + 1)[0], F.south(r[2] - 1)[0]); return r; };
    const face = f => { let [dx, dz] = [sin(f), cos(f)]; if (fu) dx = -dx; if (fv) dz = -dz; if (swap) [dx, dz] = [dz, dx]; return facing(atan2(dx, dz)); };
    const H = {
      U, V, T, map, box, face, swap,
      // an island from corner to corner; tilt: it stands a little askew (nothing at the heart's edge does more than a metre)
      isle(u0, v0, u1, v1, o = {}) { const r = box(u0, v0, u1, v1), len = max(r[2] - r[0], r[3] - r[1]), rot = (o.tilt ?? b.rand(-1, 1)) * min(.05, 1.5 / len); island(T, ...r, { ...o, rot, face: o.face === undefined ? undefined : face(o.face), along: o.along && (swap ? (o.along === 'x' ? 'z' : 'x') : o.along) }); return r; },
      lane(w, ...pts) { T.lanes.push({ pts: pts.map(p => map(...p)), w }); },
      court(u0, v0, u1, v1, o = {}) {
        const [a, c] = map(u0, v0), [d, e] = map(u1, v1), q = { x0: min(a, d), z0: min(c, e), x1: max(a, d), z1: max(c, e), ...o }, w = q.x1 - q.x0, h = q.z1 - q.z0; if (max(w, h) < 32 || !o.other) { T.courts.push(q); return; }
        // (a long one holds two things, one at each end)
        const m = w > h ? q.x0 + w / 2 : q.z0 + h / 2; T.courts.push(w > h ? { ...q, x1: m } : { ...q, z1: m }, { ...q, ...(w > h ? { x0: m } : { z0: m }), focus: o.other });
      },
      // four rows round a court, with ways in: doors [side ('n', 's', 'w', 'e' of the plan), how far along it 0..1]
      ring(u0, v0, u1, v1, doors, o = {}) {
        const D = 12, side = (k, a, c) => k === 'n' ? [a, v0, c, v0 + D] : k === 's' ? [a, v1 - D, c, v1] : k === 'w' ? [u0, a, u0 + D, c] : [u1 - D, a, u1, c], out = { n: NORTH, s: SOUTH, w: WEST, e: EAST };
        for (const k of 'nswe') {
          const wide = k === 'n' || k === 's', lo = wide ? u0 : v0 + D, hi = wide ? u1 : v1 - D, d = doors.find(q => q[0] === k), put = (a, c) => { if (c - a > 6.5) rowIn(T, ...box(...side(k, a, c)), face(b.chance(.35) ? out[k] + PI : out[k]), { ...o, fore: .14 }); };
          if (!d) { put(lo, hi); continue; }
          let m = lo + (hi - lo) * d[1]; m = min(hi - 11, max(lo + 11, m)); if (hi - lo < 23) m = d[1] < .5 ? lo + 3 : hi - 3; put(lo, m - 3); put(m + 3, hi);
          const p = side(k, m, m), q = wide ? [m, k === 'n' ? v0 - 1 : v1 + 1, m, k === 'n' ? v0 + D + 1 : v1 - D - 1] : [k === 'w' ? u0 - 1 : u1 + 1, m, k === 'w' ? u0 + D + 1 : u1 - D - 1, m]; T.passes.push({ at: map((p[0] + p[2]) / 2, (p[1] + p[3]) / 2), yaw: wide !== swap ? 0 : EAST }); H.lane(6, [q[0], q[1]], [q[2], q[3]]);
        }
        H.court(u0 + D, v0 + D, u1 - D, v1 - D, o.court);
      }
    };
    return H;
  }
  // Widths that fill `total`: numbers are islands and give or take, negative ones are lanes and stay. -> [[from, to] ...] of the islands
  function split(total, list) { let lanes = 0, sum = 0; for (const v of list) if (v < 0) lanes -= v; else sum += v; const k = (total - lanes) / sum, out = []; let at = 0; for (const v of list) { const w = v < 0 ? -v : v * k; if (v > 0) out.push([at, at + w]); at += w; } return out; }

  // Hollows between the backs of houses that nobody can walk to are filled, so that nothing ever falls into one: a survivor
  // (a circle of .6 m, so that no slit counts as a way) is poured in at the lanes, half metre by half metre, and what stays dry gets a house in it.
  const G = 256, _cell = new Uint8Array(G * G), _run = new Uint16Array(G * G), _rows = new Float32Array(60000);
  const HOLLOW = /open|ruin|rubble/;                 // (rooms are no hollows)
  function seal(T) {
    const { F } = T; _cell.fill(0);
    // (3: too narrow for a way, within .58 m of a wall; 1: no room at all, within .38 m)
    let m = 0; const put = (mark, j, lo, hi) => { const a = max(0, ceil(lo * 2 - .5)), c = min(G, floor(hi * 2 - .5) + 1); if (c > a) _cell.fill(mark, j * G + a, j * G + c); };
    for (const q of T.walls) {
      if (q[7] > 1.7) continue; const e = (q[2] || hypot(q[3], q[4])) + .58, j0 = max(0, ceil((q[1] - e) * 2 - .5)), j1 = min(G - 1, floor((q[1] + e) * 2 - .5));
      for (let j = j0; j <= j1; j++) {                 // one row of cells: from where to where it is taken
        const dz = j / 2 + .25 - q[1]; let lo = -1e9, hi = 1e9;
        if (q[2] > 0) { const t = e * e - dz * dz; if (t < 0) continue; hi = sqrt(t); lo = -hi; }
        else for (let k = 0; k < 2; k++) { const n = k ? q[6] : q[5], u = k ? dz * q[5] : -dz * q[6], h = q[3 + k] + .58; if (abs(n) < 1e-6) { if (abs(u) > h) hi = -1e9; continue; } const p = (-h - u) / n, r = (h - u) / n; lo = max(lo, min(p, r)); hi = min(hi, max(p, r)); }
        if (hi <= lo) continue; put(3, j, q[0] + lo, q[0] + hi); if (hi - lo > .4 && abs(dz) < e - .2) { if (m + 3 > _rows.length) continue; _rows[m++] = j; _rows[m++] = q[0] + lo + .2; _rows[m++] = q[0] + hi - .2; }
      }
    }
    for (let k = 0; k < m; k += 3) put(1, _rows[k], _rows[k + 1], _rows[k + 2]);
    const pour = (k0, also) => { let a = 0, e = 0; const take = k => { if (_cell[k] === 0 || _cell[k] === also) { _cell[k] = 2; _run[e++] = k; } }; take(k0); while (a < e) { const k = _run[a++], i = k % G, j = k >> 8; if (i) take(k - 1); if (i < G - 1) take(k + 1); if (j) take(k - G); if (j < G - 1) take(k + G); } return e; };
    const from = (x, z) => { const k = min(G - 1, max(0, floor(z * 2))) * G + min(G - 1, max(0, floor(x * 2))); if (!_cell[k]) pour(k); };
    for (const [a, c] of F.n) from((a + c) / 2, 0); for (const [a, c] of F.s) from((a + c) / 2, B); for (const [a, c] of F.w) from(0, (a + c) / 2); for (const [a, c] of F.e) from(B, (a + c) / 2);
    // (towards open country a block's edge is no wall)
    for (let k = 0; k < G; k++) { if (!F.city.n) from(k / 2, 0); if (!F.city.s) from(k / 2, B); if (!F.city.w) from(0, k / 2); if (!F.city.e) from(B, k / 2); }
    // (a cell beside the way that is only too near a wall is no slit)
    for (let k = 0; k < G * G; k++) if (_cell[k] === 3 && (k % G && _cell[k - 1] === 2 || k % G < G - 1 && _cell[k + 1] === 2 || k >= G && _cell[k - G] === 2 || k < G * (G - 1) && _cell[k + G] === 2)) _cell[k] = 4;
    for (let k = 0; k < G * G; k++) {
      if (_cell[k] !== 0 && _cell[k] !== 3) continue; const n = pour(k, 3), k0 = _run[n >> 1], kx = k0 % G / 2 + .25, kz = (k0 >> 8) / 2 + .25; if (n < 2 || T.houses.some(h => { if (!HOLLOW.test(h.name)) return false; const u = kx - h.x, v = kz - h.z; return abs(u * h.c - v * h.n) < 4 * h.s && abs(u * h.n + v * h.c) < (h.name === 'house_open_b' ? 6 : 4) * h.s; })) continue; let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; for (let a = 0; a < n; a++) { const i = _run[a] % G / 2, j = (_run[a] >> 8) / 2; x0 = min(x0, i); x1 = max(x1, i + .5); z0 = min(z0, j); z1 = max(z1, j + .5); }
      const w = x1 - x0 + 1.2, d = z1 - z0 + 1.2, s = min(1, max(min(w, d) / 8, min(.5, max(w, d) / 8))), many = ceil(max(w, d) / (8 * s) - .15), step = (max(w, d) - 8 * s) / max(1, many - 1);
      for (let a = 0; a < many; a++) { const t = many === 1 ? 0 : a * step - (many - 1) * step / 2; T.house(T.fill, (x0 + x1) / 2 + (w >= d ? t : 0), (z0 + z1) / 2 + (w >= d ? 0 : t), 0, s); }
    }
  }

  /* ================================================================ the plans of the quarter */
  const PLANS = {
    // Four long islands turning about a court with a well: nowhere does one see through.
    pinwheel(H, b) {
      const { U, V } = H, a = min(24, U * .27), c = min(24, V * .27), i = .6 + b.rand(0, .05), w = 7;
      H.isle(0, 0, U * i, c); H.isle(U - a, 0, U, V * i); H.isle(U * (1 - i), V - c, U, V); H.isle(0, V * (1 - i), a, V);
      const u0 = a + w, u1 = U - a - w, v0 = c + w, v1 = V - c - w, m = u0 + max(15.5, (u1 - u0) * .6); H.isle(u0, v0, m, v1, { along: 'z' }); H.court(m, v0 - 4, u1 + 3, v1 + 4, { focus: 'well', other: b.pick(['cloister', 'steps', 'tree']) });
      H.lane(w, [U * i + 3.5, 0], [U * i + 3.5, c + w / 2], [0, c + w / 2]); H.lane(w, [U, V * i + 3.5], [U - a - w / 2, V * i + 3.5], [U - a - w / 2, c]);
      H.lane(w, [U * (1 - i) - 3.5, V], [U * (1 - i) - 3.5, V - c - w / 2], [U - a, V - c - w / 2]); H.lane(w, [0, V * (1 - i) - 3.5], [a + w / 2, V * (1 - i) - 3.5], [a + w / 2, V - c]);
    },
    // Long lanes toward the sun, their cross alleys never opposite one another; a hidden court on one side.
    ladder(H, b) {
      const { U, V } = H, wide = U > 84, [A, C, D] = wide ? split(U, [20, -6, 24, -6, 36]) : split(U, [20, -6, 16, -6, 20]), k = b.rand(.36, .48);
      H.isle(A[0], 0, A[1], V * k - 3); H.isle(A[0], V * k + 3, A[1], V); H.lane(6, [A[1] + 3, 0], [A[1] + 3, V]); H.lane(6, [0, V * k], [A[1], V * k]); H.lane(6, [C[1] + 3, 0], [C[1] + 3, V]);
      const q = V * b.rand(.22, .28), h = 15; H.isle(C[0], 0, C[1], q); H.isle(C[0], q + h, C[1], V); H.court(C[0], q, C[1], q + h, { focus: 'fountain' }); H.lane(8, [C[0] - 3, q + h / 2], [C[1] + 3, q + h / 2]);
      if (wide) {
        const r = V * .44; H.ring(D[0], 0, D[1], r, [['s', .2], ['n', .8]], { court: { focus: 'hidden' } }); H.lane(6, [D[0], r + 3], [U, r + 3]);
        const g = D[1] - 11; H.isle(D[0], r + 6, g - 5.5, V); H.isle(g, r + 6, D[1], V, { face: WEST }); H.lane(5.5, [g - 2.7, r + 3], [g - 2.7, V]);
      } else { const r = V * b.rand(.55, .66); H.isle(D[0], 0, D[1], r - 3); H.isle(D[0], r + 3, D[1], V); H.lane(6, [D[0], r], [U, r]); }
    },
    // One street climbs through it in steps, a bend at every row; the rows stand askew, so the cross lanes open and close.
    stair(H, b) {
      const { U, V } = H, n = V > 80 ? 4 : 3, rows = split(V, n === 4 ? [18, -6, 18, -6, 18, -6, 18] : [18, -6, 18, -6, 18]), d = b.chance(.5) ? 1 : -1; let was = null;
      rows.forEach(([v0, v1], i) => {
        const m = U * (d > 0 ? .24 + i * .5 / (n - 1) : .76 - i * .5 / (n - 1)) + b.rand(-3, 3), w = i === 1 ? 13 : 6.5, t = i % 2 ? 1 : -1; H.isle(0, v0, m - w / 2, v1, { tilt: t * b.rand(.5, 1), along: 'x' }); H.isle(m + w / 2, v0, U, v1, { tilt: -t * b.rand(.4, 1), along: 'x' });
        if (i === 1) H.court(m - w / 2, v0, m + w / 2, v1, { focus: 'steps' });
        H.lane(w, [m, v0 - (i ? 3 : 0)], [m, v1 + (i < n - 1 ? 3 : 0)]); if (was !== null) H.lane(6, [was, v0 - 3], [m, v0 - 3]); if (i) H.lane(6, [0, v0 - 3], [U, v0 - 3]); was = m;
      });
    },
    // Houses stood here round a square. What is left of the middle ones lies where it fell, about the one thing that did not.
    fallen(H, b) {
      const { U, V } = H, a = min(20, U * .23), m = U * b.rand(.42, .55), k = V * b.rand(.4, .58), e = min(22, V * .25);
      H.isle(0, 0, m - 3.5, e); H.isle(m + 3.5, 0, U, 16); H.isle(0, e + 6, a, V); H.isle(U - a, 22, U, k); H.isle(U - a, k + 7, U, V); H.isle(a + 7, V - 17, m + 6, V); H.isle(m + 12.5, V - 13, U - a - 6, V);
      H.lane(7, [m, 0], [m, e + 3]); H.lane(6, [0, e + 3], [m, e + 3]); H.lane(7, [U - a - 10, k + 3.5], [U, k + 3.5]); H.lane(6.5, [m + 9.2, V], [m + 9.2, V - 20]); H.lane(6, [a + 3.5, V], [a + 3.5, V - 17]);
      const x0 = a + 6, x1 = U - a - 6, z0 = e + 6, z1 = V - 22; H.court(x0, z0, x1, z1, { focus: 'fallen' });
      for (const [p, q] of [[.14, .18], [.86, .82], [.82, .16], [.16, .84], [.5, .9], [.1, .52], [.9, .48]]) if (b.chance(.72)) { const u = x0 + (x1 - x0) * p, v = z0 + (z1 - z0) * q, r = H.box(u - 4, v - 4, u + 4, v + 4); if (T_fits(H.T, r)) H.T.house(b.pick(['house_ruin', 'house_rubble']), (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, H.face(q < .5 ? SOUTH : NORTH) + b.rand(-.2, .2), 1); }
    },
    // A house of many families: four wings about a wide court, a way in on two sides.
    cloister(H, b) {
      const { U, V } = H, w = U > 84 ? U - 38 : U - 22, v = max(46, V * .66); H.ring(0, 0, w, v, [['s', b.rand(.25, .75)], [b.pick(['n', 'e']), b.rand(.3, .7)]], { court: { focus: 'cloister' } });
      const m = U * b.rand(.38, .6); if (V - v - 6 > 8) { H.isle(0, v + 6, m - 3, V); H.isle(m + 3, v + 6, U, V); H.lane(6, [m, v + 3], [m, V]); } H.lane(6, [0, v + 3], [U, v + 3]);
      if (U > 84) { const k = v * b.rand(.3, .6); H.isle(w + 6, 0, w + 22, k); H.isle(w + 6, k + 9, w + 22, v, {}); H.court(w + 6, k, w + 22, k + 9, { focus: 'small' }); H.isle(U - 10, 0, U, v, { face: WEST }); H.lane(6, [w + 3, 0], [w + 3, v]); H.lane(6, [w + 25, 0], [w + 25, v]); H.lane(9, [w, k + 4.5], [w + 25, k + 4.5]); }
      else { H.isle(w + 6, 0, U, v); H.lane(6, [w + 3, 0], [w + 3, v]); }
    },
    // A street across, and alleys to both sides of it that end in small courts or go on through a house.
    comb(H, b) {
      const { U, V } = H, m = V * b.rand(.44, .54), up = split(U, U > 84 ? [16, -6, 16, -11, 18, -6, 20] : [16, -6, 20, -8, 18]), dn = split(U, U > 84 ? [22, -11, 16, -6, 24, -6, 12] : [20, -8, 16, -6, 18]);
      H.lane(8, [0, m], [U, m]);
      for (const [cols, v0, v1, tip] of [[up, 0, m - 4, 0], [dn, m + 4, V, 1]]) cols.forEach(([a, c], i) => {
        H.isle(a, v0, c, v1, { along: 'z', tilt: b.rand(-.7, .7), face: i % 2 ? EAST : WEST }); if (i === cols.length - 1) return; const e = cols[i + 1][0], w = e - c, u = (c + e) / 2; H.lane(w, [u, v0], [u, v1]); if (w > 7.5) H.court(c, tip ? v1 - 17 : v0 + 3, e, tip ? v1 - 3 : v0 + 17, { focus: tip ? 'well' : 'small' });
      });
    },
    // Out where nobody mended anything: yards, stumps of rows, the sea floor between them.
    scattered(H, b) {
      const { U, V } = H, cols = split(U, U > 80 ? [24, -8, 28, -8, 24] : [26, -9, 26]); cols.forEach(([a, c], i) => {
        let v = 0; if (i) H.lane(8, [a - 4, 0], [a - 4, V]);
        while (v < V - 15) { const d = min(V - v, b.rand(16, 30)), what = b.rnd(); if (what < .62) H.isle(a, v, c - (what < .3 ? b.rand(0, 8) : 0), v + d); else H.court(a, v, c, v + d, { focus: b.pick(['yard', 'yard', 'well']) }); v += d + b.rand(6, 9); if (v < V) H.lane(6, [a - 3, v - 3.5], [c + 3, v - 3.5]); }
      });
    }
  };
  const T_fits = (T, r) => T.fits((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2, (r[3] - r[1]) / 2);

  /* ================================================================ what hangs over the lanes */
  // Steps along a lane: fn(x, z, dx, dz (the way it runs), s (metres from its start), length).
  function along(lane, from, step, fn) {
    let s = 0, next = from; const len = lane.pts.slice(1).reduce((a, p, i) => a + hypot(p[0] - lane.pts[i][0], p[1] - lane.pts[i][1]), 0);
    for (let i = 1; i < lane.pts.length; i++) { const [x0, z0] = lane.pts[i - 1], [x1, z1] = lane.pts[i], l = hypot(x1 - x0, z1 - z0); if (l < .01) continue; const dx = (x1 - x0) / l, dz = (z1 - z0) / l; while (next <= s + l) { const t = next - s, r = fn(x0 + dx * t, z0 + dz * t, dx, dz, next, len); next += r > 0 ? r : step; } s += l; }
  }
  // The two walls a thing can be tied to across the lane at (x, z), at height y, over `half` metres of the lane to both sides:
  // { x, z (the middle between them), yaw (its x axis from wall to wall), w (how far apart), l, r }, or null.
  function across(T, x, z, dx, dz, y, half = 0, slack = .5) {
    const nx = -dz, nz = dx, l = T.wall(x, z, nx, nz, y), r = T.wall(x, z, -nx, -nz, y); if (!l || !r) return null; let w = l.d + r.d;
    if (half) for (const o of [-half, half]) { const a = T.wall(x + dx * o, z + dz * o, nx, nz, y), c = T.wall(x + dx * o, z + dz * o, -nx, -nz, y); if (!a || !c || abs(a.d - l.d) > slack || abs(c.d - r.d) > slack) return null; }
    const k = (l.d - r.d) / 2; return { x: x + nx * k, z: z + nz * k, w, yaw: atan2(-nz, nx), l, r };
  }
  const HANG = {
    // [metres of lane it takes to both sides, widths it fits, its own width, height of its hooks, how]
    arch_lane: { half: .8, w: [4.4, 7.6], own: 6, y: 5, put(T, a) { const s = (a.w + .5) / 6.6; T.add('arch_lane', a.x, a.z, a.yaw, s, max(0, 4.1 - 4.1 * s)); } },
    line_shrouds_6: { half: .3, w: [4.8, 8.8], own: 6, y: 5.4, high: 6.6, put(T, a) { T.add('line_shrouds_6', a.x, a.z, a.yaw, a.w / 6, (a.w > 7.2 ? 6.5 : 5.35) - 4.25 * a.w / 6); } },   // (a wide one hangs higher)
    rag_rope_6: { half: .5, w: [4.6, 9.6], own: 6.1, y: 4.1, high: 5.4, put(T, a) { T.add('rag_rope_6', a.x, a.z, a.yaw, a.w / 6, a.w > 7.4 ? 5.2 : T.b.rand(3.9, 4.15)); } },
    awning_6: { half: 2, w: [4.6, 8], own: 6.1, y: 5, slack: .8, put(T, a) { T.add('awning_6', a.x, a.z, a.yaw + (T.b.chance(.5) ? PI : 0), a.w / 6.05, T.b.rand(4.6, 5)); } },
    awning_9: { half: 2.8, w: [7.4, 11.6], own: 9.1, y: 6, slack: .9, put(T, a) { T.add('awning_9', a.x, a.z, a.yaw + (T.b.chance(.5) ? PI : 0), a.w / 9.05, T.b.rand(5.7, 6.1) + max(0, a.w - 9.5) * .3); } },
    lantern_string_6: { half: .2, w: [4.8, 7.4], own: 6, y: 4.4, put(T, a) { T.lamp('lantern_string_6', a.x, a.z, a.yaw, 4.35, { s: a.w / 6 }); } },
    lantern_string_9: { half: .2, w: [7.4, 12.4], own: 9, y: 5, put(T, a) { T.lamp('lantern_string_9', a.x, a.z, a.yaw, 4.9, { s: a.w / 9 }); } }
  };
  function hang(T, name, x, z, dx, dz) {
    const h = HANG[name]; if (!T.may(name)) return false; const a = across(T, x, z, dx, dz, h.y, h.half, h.slack); if (!a || a.w < h.w[0] || a.w > h.w[1] || h.high && a.w > 7.3 && !across(T, x, z, dx, dz, h.high)) return false;
    for (const o of T.over) if (hypot(o[0] - a.x, o[1] - a.z) < o[2] + h.half + .6) return false; T.over.push([a.x, a.z, h.half]); h.put(T, a); return true;
  }
  // A room over the lane: it must close to the houses along all of its eight metres.
  function passage(T, x, z, dx, dz) {
    if (!T.may('lane_passage')) return false; let w0 = 1e9, w1 = 0, mid = null; const nx = -dz, nz = dx;
    for (const y of [1, 4]) for (const o of [0, -4, 4, -2, 2]) { const a = across(T, x + dx * o, z + dz * o, dx, dz, y); if (!a) return false; w0 = min(w0, a.w); w1 = max(w1, a.w); if (!o && y === 1) mid = a; if (abs(o) === 4 && y === 1) { const k = (a.x - mid.x) * nx + (a.z - mid.z) * nz; if (abs(k) > .5) return false; } }
    if (w1 > 7.6 || w0 < 4.8) return false; const s = max(.94, (w1 + .3) / 6.6); for (const o of T.over) if (hypot(o[0] - mid.x, o[1] - mid.z) < o[2] + 5) return false;
    // (its sides must not shut the door of a room)
    for (const h of T.rooms) if (hypot(h.x - mid.x, h.z - mid.z) < 16) for (const d of P.HOUSES[h.name].doors) { const p = T.at(h, d[0], d[2]), u = p[0] - mid.x, v = p[1] - mid.z; if (d[1] < .5 && abs(u * dx + v * dz) < 5.2 && abs(u * nx + v * nz) < 4.6) return false; }
    const yaw = atan2(dx, dz); T.over.push([mid.x, mid.z, 4.5]); T.add('lane_passage', mid.x, mid.z, yaw, s); T.lamp('lantern_b', mid.x, mid.z, yaw, 3.55 * s, { dead: T.b.chance(.2 + T.ruin * .3) }); T.dark.push([mid.x, mid.z]); return true;
  }
  const b_rooms = b => b.chance(.6) ? 3 : 2;
  function overhead(T, list, every, most = b_rooms(T.b)) {
    const { b } = T; for (const p of T.passes) passage(T, p.at[0], p.at[1], sin(p.yaw), cos(p.yaw));
    // two or three rooms over the lanes of a block, where the houses are high enough on both sides
    let rooms = most; for (let k = 0; k < 40 && rooms > 0; k++) { const lane = b.pick(T.lanes); if (lane.side) continue; const at = b.rnd(); let done = false; along(lane, 1e9, 1, () => 0); const len = length(lane); along(lane, len * (.15 + at * .7), 1e9, (x, z, dx, dz) => { if (!done) done = passage(T, x, z, dx, dz); return 1e9; }); if (done) rooms--; }
    const names = Object.keys(list); for (const lane of T.lanes) { if (lane.side) continue; let last = -99; along(lane, b.rand(2, 6), 1.5, (x, z, dx, dz, s) => { const road = b.roadGap(x, z) < 1; if (road && !(T.goods && b.free(x, z, 2, -1e6)) || s - last < every[0]) return 0;
      if (road) { if (hang(T, 'lantern_string_9', x, z, dx, dz)) { last = s; return b.rand(9, 14); } return 0; }                        // (over a street of the market only lanterns)
      if (b.chance(.3)) return b.rand(2, 5); const first = weigh(b, list); if (hang(T, first, x, z, dx, dz) || names.some(n => n !== first && hang(T, n, x, z, dx, dz))) { last = s; return b.rand(...every); } return 0; }); }
  }
  const length = lane => lane.pts.slice(1).reduce((a, p, i) => a + hypot(p[0] - lane.pts[i][0], p[1] - lane.pts[i][1]), 0);
  const weigh = (b, list) => { let sum = 0; for (const k in list) sum += list[k]; let v = b.rnd() * sum; for (const k in list) if ((v -= list[k]) < 0) return k; return Object.keys(list)[0]; };

  /* ================================================================ light, and what lies at the foot of the walls */
  // Lamps along the lanes, on either hand in turn, one every `every` metres; now and then a window behind it is lit too.
  function lamps(T, every, windows) {
    const { b } = T; let hand = 1;
    for (const lane of T.lanes) along(lane, b.rand(3, every * .7), 1.5, (x, z, dx, dz) => {
      if (b.roadGap(x, z) < 4) return 0; for (const l of T.spots) if (hypot(l[0] - x, l[1] - z) < every * .8) return 0;
      for (const k of [hand, -hand]) for (const y of [2.9, 2.6]) {
        const w = T.wall(x, z, -dz * k, dx * k, y); if (!w || w.d > 7 || w.top < y + .2 || !T.blank(w.x, y - .3, w.z, .85)) continue; const n = [sin(w.yaw), cos(w.yaw)];
        const at = T.lamp('lantern_wall', w.x, w.z, w.yaw, y); T.spots.push([x, z]); hand = -k; if (at && w.house && b.chance(windows)) lightHouse(T, w.house, w.yaw, b.pick([1, 1, 2, 3])); void n; return every * .8;
      }
      return 0;
    });
  }
  function lightHouse(T, h, facing, n, id) { const { b } = T; if (!P.HOUSES[h.name]) return; P.lightHouse(b, id || P.lampGroup(b.x0 + h.x, b.z0 + h.z), h.name, h.x, h.z, h.yaw, n, facing, h.s); }
  // Puts a thing at the foot of a wall: (x, z) on the way, `hand` 1 or -1 the side. o: back (metres from its middle to the
  // wall), deep (from its middle to where it ends), half (along the wall), doors: true when it may stand before one.
  function foot(T, name, x, z, dx, dz, hand, o) {
    if (!T.may(name)) return null; const w = T.wall(x, z, -dz * hand, dx * hand, 1); if (!w || w.d > 9) return null; const nx = sin(w.yaw), nz = cos(w.yaw), s = o.s || 1, h = (o.half || .5) * s, cx = w.x + nx * o.back * s, cz = w.z + nz * o.back * s;
    if (cx < .5 || cz < .5 || cx > B - .5 || cz > B - .5 || T.b.roadGap(cx, cz) < o.deep * s + .4 || !o.doors && T.door(w.x, w.z, h + .75)) return null;
    if (o.tall && (T.lit.some(l => hypot(l[0] - w.x, l[1] - w.z) < h + .8) || !T.blank(w.x, 1.6, w.z, h + .5) || !T.blank(w.x, 3.2, w.z, h + .4))) return null;
    for (const k of [-h, h]) { const a = T.wall(w.x + nx * 1.2 + nz * k, w.z + nz * 1.2 - nx * k, -nx, -nz, 1, 3); if (!a || abs(a.d - 1.2) > .3) return null; }
    for (const m of T.marks) if (hypot(m[0] - cx, m[1] - cz) < m[2] + h) return null;
    for (const k of [-h * .8, 0, h * .8]) if (T.way(cx + nz * k + nx * (o.deep * s + .02), cz - nx * k + nz * (o.deep * s + .02), nx, nz) < (o.leave ?? 2.5)) return null;
    T.marks.push([cx, cz, h]); T.add(name, cx, cz, w.yaw + (o.turn || 0) + (o.askew ? T.b.rand(-o.askew, o.askew) : 0), s); return { x: cx, z: cz, nx, nz, yaw: w.yaw, wall: w };
  }
  const FOOT = {
    salt_bank: { back: 1.13, deep: .95, half: 3.6 }, salt_drift_small: { back: .53, deep: .6, half: 1.2, doors: true, s: 1.1 }, lane_stair: { back: .65, deep: .68, half: 2.75, tall: true }, lane_buttress: { back: .6, deep: .7, half: .8, tall: true },
    skeleton_sitting: { back: .42, deep: .6, half: .5 }, staffs: { back: .26, deep: .3, half: .5 }, amphora_rack: { back: .42, deep: .4, half: 1.2 }, bales: { back: .7, deep: .6, half: 1.1, askew: .15 }, crates: { back: .65, deep: .6, half: 1, askew: .2 }, baskets: { back: .8, deep: .7, half: .9, askew: .4 }, amphora: { back: .36, deep: .3, half: .35, askew: 3 },
    bone_drift: { back: .55, deep: .5, half: 2.1 }, bedding_rolls: { back: .62, deep: .6, half: 1.05, turn: EAST }, dead_seated: { back: .6, deep: .5, half: .5, askew: .3 }, rubble_m: { back: .85, deep: .7, half: .9, askew: 3, doors: true }, rubble_s: { back: .5, deep: .4, half: .5, askew: 3, doors: true }, dead_heap: { back: .92, deep: .92, half: 1.2, doors: true },
    stall_jars: { back: 1.3, deep: 1.3, half: 1.7 }, stall_cloth: { back: 1.2, deep: 1.4, half: 1.6 }, stall_bones: { back: 1.25, deep: 1.3, half: 1.6 }, stall_spice: { back: 1.2, deep: 1.2, half: 1.7 }, stall_crushed: { back: 1.3, deep: 1.2, half: 1.7 }, stall_lanterns: { back: 1.15, deep: 1.2, half: 1.7 },
    rugs: { back: .8, deep: .7, half: 1.1 }, market_cart: { back: 1.1, deep: 1, half: 1.6, turn: EAST }, idol_small: { back: .3, deep: .2, half: .2, doors: true }, sandals: { back: .5, deep: .3, half: .2, doors: true, turn: PI }, votives_b: { back: .3, deep: .25, half: .6 }, sandal_pile: { back: 1.1, deep: 1.1, half: 1.2, doors: true }, satchel: { back: .4, deep: .3, half: .3, askew: 2 }, cloth_bundles: { back: .7, deep: .7, half: .8, askew: .3 }
  };
  // Salt lies deepest where the wind from the north drops it: on the south side of things, and in the corners.
  function drifts(T, much) {
    const { b } = T; for (const lane of T.lanes) along(lane, b.rand(4, 12), 3, (x, z, dx, dz) => { for (const hand of b.chance(.5) ? [1, -1] : [-1, 1]) { const w = T.wall(x, z, -dz * hand, dx * hand, 1); if (!w) continue; const lee = cos(w.yaw); if (b.chance((lee > .5 ? .85 : lee > -.5 ? .4 : .08) * much) && foot(T, 'salt_bank', x, z, dx, dz, hand, { ...FOOT.salt_bank, s: b.rand(.8, 1.12) })) return b.rand(8, 22); } return 0; });
  }
  // Small things of a list { part: weight } at the walls of all lanes.
  function litter(T, list, every) {
    const { b } = T; for (const lane of T.lanes) along(lane, b.rand(1, every[1]), 1.5, (x, z, dx, dz) => { const name = weigh(b, list), o = FOOT[name]; if (foot(T, name, x, z, dx, dz, b.chance(.5) ? 1 : -1, { ...o, s: (o.s || 1) * b.rand(.92, 1.08) })) return b.rand(...every); return 0; });
  }
  // What closes the hole where a house could not stand: a stump of wall, and what fell.
  function mend(T) {
    const { b } = T; for (const h of T.holes) { const at = (u, v) => T.at(h.f, u, v); for (const [u, v] of [[h.u - h.w * .25, -.4], [h.u + h.w * .25, -.4], [h.u, -h.depth * .5], [h.u + b.rand(-2, 2), -h.depth * .8]]) { const [x, z] = at(u, v), n = b.pick(T.goods || ['rubble_l', 'rubble_m', 'lane_wall']); if (b.chance(T.goods ? .35 : .6)) T.put(n, x, z, h.yaw + (n === 'lane_wall' ? 0 : b.rand(-3, 3)), 1, n === 'lane_wall' ? 1.2 : 1.2); } }
  }
  // Where the dead climb out: open ground in lanes and courts.
  function graves(T, n) {
    const { b } = T; let left = n; for (const c of T.courts) for (let k = 0; k < 6 && left > n * .4; k++) { const x = b.rand(c.x0 + 2, c.x1 - 2), z = b.rand(c.z0 + 2, c.z1 - 2); if (T.clear(x, z, 1.6)) { b.grave(x, z); left--; } }
    for (let k = 0; k < 90 && left > 0; k++) { const l = b.pick(T.lanes), i = 1 + floor(b.rnd() * (l.pts.length - 1)), t = b.rnd(), x = l.pts[i - 1][0] + (l.pts[i][0] - l.pts[i - 1][0]) * t, z = l.pts[i - 1][1] + (l.pts[i][1] - l.pts[i - 1][1]) * t; if (x > 1 && z > 1 && x < B - 1 && z < B - 1 && b.roadGap(x, z) > 1 && T.clear(x, z, 1.7)) { b.grave(x, z); left--; } }
  }
  // The ground: flags along the lanes, worn through where nobody mended them, courts laid whole, salt at the feet of walls.
  function pave(T, whole) {
    const { b } = T;
    for (const l of T.lanes) for (let i = 1; i < l.pts.length; i++) { const [x0, z0] = l.pts[i - 1], [x1, z1] = l.pts[i], len = hypot(x1 - x0, z1 - z0), n = max(1, round(len / 14)); for (let k = 0; k < n; k++) if (b.chance(whole)) b.strip('paved', x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n, x0 + (x1 - x0) * (k + 1) / n, z0 + (z1 - z0) * (k + 1) / n, l.w * .56, b.rand(.72, 1), .45); else b.strip('track', x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n, x0 + (x1 - x0) * (k + 1) / n, z0 + (z1 - z0) * (k + 1) / n, l.w * .4, .7, .7); }
    for (const c of T.courts) { const mx = (c.x0 + c.x1) / 2, mz = (c.z0 + c.z1) / 2, r = min(c.x1 - c.x0, c.z1 - c.z0) / 2; if (b.chance(whole)) b.paint('paved', mx, mz, r * 1.25, .95, .3); else { b.paint('mud', mx, mz, r, .6, .7); b.paint('sand', mx + 3, mz - 2, r * .7, .8, .6); } }
    for (const w of T.houses) if (b.chance(.34)) { const [x, z] = [w.x + sin(w.yaw) * 5, w.z + cos(w.yaw) * 5]; b.paint('salt', x, z, b.rand(2.5, 5), b.rand(.5, .95), .8); }
  }

  /* ================================================================ courts: each has one thing to walk up to */
  const KNEEL = ['kneel_a', 'kneel_c', 'kneel_d', 'kneel_e', 'kneel_f', 'kneel_g'];
  const toward = (x, z, tx, tz) => atan2(tx - x, tz - z);          // the yaw of a thing at (x, z) that looks at (tx, tz)
  // n of a thing in a ring round a point, looking at it (or not).
  function round_(T, name, x, z, n, r0, r1, o = {}) { const { b } = T, a0 = b.rand(0, 6.28); for (let k = 0; k < n; k++) { const a = a0 + (k + b.rand(-.25, .25)) * 6.283 / n * (o.arc ?? 1), r = b.rand(r0, r1), px = x + sin(a) * r, pz = z + cos(a) * r; T.put(typeof name === 'string' ? name : b.pick(name), px, pz, (o.yaw === 'out' ? toward(x, z, px, pz) : o.yaw ?? toward(px, pz, x, z)) + b.rand(-.3, .3), b.rand(.94, 1.06), o.keep); } }
  // They stood in line for the well, and put down what they carried to keep their place. The line is still there.
  function queue(T, c, x, z) {
    const { b } = T; if (!T.dress) return; const ways = [[c.x0 - x, 0], [c.x1 - x, 0], [0, c.z0 - z], [0, c.z1 - z]].sort((p, q) => abs(q[0] + q[1]) - abs(p[0] + p[1])), [px, pz] = ways[0], len = abs(px + pz), dx = px / len, dz = pz / len, bend = b.rand(-.02, .02);
    for (let s = 2.4; s < len - 1.5; s += b.rand(.95, 1.35)) { const side = bend * s * s + b.rand(-.12, .12), qx = x + dx * s - dz * side, qz = z + dz * s + dx * side; if (b.chance(.12)) continue; T.put(b.chance(.24) ? T.dress[0] : T.dress[1], qx, qz, atan2(-dx, -dz) + b.rand(-.4, .4), 1, .42); }
  }
  // One of two who kneel: a block has no more kinds of them than that.
  const kneeler = (T, i) => i % 2 && T.may(T.kneel[1]) ? T.kneel[1] : T.kneel[0];
  // What a court cannot be without. It is held back before the rest of the block takes the room.
  function hold(T) {
    const { b } = T, k = floor(b.rnd() * 6); T.kneel = [KNEEL[k], KNEEL[(k + 1 + floor(b.rnd() * 5)) % 6]]; const kneel = T.kneel[0];
    for (const c of T.courts) {
      c.how = b.rnd(); const need = { well: ['city_well'], fountain: ['city_fountain', kneel], steps: ['stele_sun', kneel], hidden: [c.how < .5 ? 'olive_young' : 'olive_charred', kneel], tree: ['olive_young', kneel], cloister: c.how < .55 ? ['prayer_mat', 'stele_sun', kneel] : ['tent_pilgrim', 'city_fountain'],
        fallen: c.how < .6 ? ['priest_giant', kneel] : c.how < .85 ? ['fallen_head', 'hand_reaching'] : ['olive_charred', kneel] }[c.focus]; if (need && T.may(...need)) for (const n of need) T.kinds.add(n);
    }
  }
  // In a wide court two lamps on posts stand in the open too.
  function posts(T, c) { const { b } = T, w = c.x1 - c.x0, d = c.z1 - c.z0; if (w * d < 600 || !T.may('lantern_post')) return; for (const [p, q] of b.chance(.5) ? [[-.2, -.2], [.2, .2]] : [[.2, -.2], [-.2, .2]]) for (let go = 0; go < 6; go++) { const x = c.x + w * p + b.rand(-2, 2), z = c.z + d * q + b.rand(-2, 2); if (T.clear(x, z, .7) && T.fits(x, z, .4, .4) && !T.marks.some(m => hypot(m[0] - x, m[1] - z) < m[2] + .5)) { T.lamp('lantern_post', x, z, b.rand(0, 6), 0, { dead: false }); T.marks.push([x, z, .6]); break; } } }
  // Whoever found no room in the houses sat down in the court, by twos and threes, their things about them.
  function camps(T, c) {
    const { b } = T; if (!T.dress) return; const w = c.x1 - c.x0, d = c.z1 - c.z0; let n = min(11, round(w * d / 70));
    for (let go = 0; go < 24 && n > 0; go++) {
      const x = b.rand(c.x0 + 2, c.x1 - 2), z = b.rand(c.z0 + 2, c.z1 - 2), a = b.rand(0, 6.28), at = (u, v) => [x + u * cos(a) + v * sin(a), z + v * cos(a) - u * sin(a)]; if (!T.clear(x, z, 2) || T.marks.some(m => hypot(m[0] - x, m[1] - z) < m[2] + 1.8)) continue; n--;
      const k = b.rnd(); if (k < .3 && T.may('lane_wall')) { T.add('lane_wall', ...at(0, -.75), a, 1); T.marks.push([...at(0, -.7), 1.7]); }       // (a stump of wall to lean on)
      else if (k < .55) { T.put(kneeler(T, 0), x, z, PI + b.rand(-.2, .2), 1, .5); continue; }
      T.put(T.dress[0], ...at(-.5, .2), a + b.rand(-.3, .3), 1, .4); T.put(T.dress[1], ...at(.75, .1), a + b.rand(-.6, .6), 1, .45); if (b.chance(.5)) T.put(T.dress[1], ...at(1.7, .7), a + 2, 1, .45); if (b.chance(.35)) T.put(T.dress[0], ...at(-1.5, .5), a + .5, 1, .4);
    }
  }
  const FOCUS = {
    // Whoever still lived came for water, and there was none.
    well(T, c) {
      const { b } = T, { x, z } = c; if (!T.put('city_well', x, z, b.pick([0, EAST]) + b.rand(-.2, .2), 1, 1.8)) return; b.paint('wet', x, z, 3, .4, .8);
      if (b.chance(.6)) { const a = b.rand(0, 6.28); T.put('dead_crawl', x + sin(a) * 3, z + cos(a) * 3, a + PI, 1); } round_(T, T.dress ? T.dress[1] : 'amphora', x, z, b.pick([2, 3, 4]), 1.9, 2.8, { keep: .35 }); queue(T, c, x, z); corner(T, c); corner(T, c, 2);
    },
    fountain(T, c) {
      const { b } = T, { x } = c, z = c.z - (c.z1 - c.z0) * .16; if (!T.put('city_fountain', x, z, 0, 1, 2)) return; b.paint('wet', x, z + 1.5, 3.4, .5, .7);
      if (b.chance(.7)) T.put('dead_seated', x - 2.6, z + 1.2, .5, 1); for (const [u, v] of [[-1.3, 3.4], [0, 3.9], [1.4, 3.3], [-.6, 5.6], [2.4, 5.2]]) if (b.chance(.8)) T.put(kneeler(T, v > 5 ? 1 : 0), x + u, z + v, PI + b.rand(-.25, .25), b.rand(.95, 1.05), .6); round_(T, T.dress ? T.dress[1] : 'amphora', x, z, 3, 2.7, 3.8, { keep: .5 }); corner(T, c);
    },
    // A stone with the sun on it, and those who wait before it.
    steps(T, c) {
      const { b } = T, { x } = c, z = c.z0 + 3.2; if (!T.put('stele_sun', x, z, 0, 1.1, 1.2)) return; if (T.may('clay_lamps')) { const k = b.chance(.7); T.lamp('clay_lamps', x + .3, z + 1.1, 0, 0, { dead: !k }); T.lamp('clay_lamps', x - .5, z + 1.4, 2, 0, { dead: true }); }
      for (let k = 0; k < 7; k++) T.put(kneeler(T, k), x + b.rand(-3, 3), z + 2.8 + floor(k / 2) * 2, PI + b.rand(-.2, .2), 1, .6); corner(T, c);
    },
    // Behind a gate, seen by no one who does not look for it.
    hidden(T, c) {
      const { b } = T, { x, z } = c, tree = c.how < .5 ? 'olive_young' : 'olive_charred'; T.put(tree, x, z - 1, b.rand(0, 6), 1.05, 1.1); if (tree === 'olive_charred') b.lamp(x, .55, z - .1, 1, .8, { reach: 7, power: 1, group: P.lampGroup(b.x0 + x, b.z0 + z), live: .7 });
      round_(T, kneeler(T, 0), x, z - 1, b.pick([1, 3, 5]), 2.3, 3.4); if (b.chance(.6)) b.loot(b.pick(['ammo', 'med', 'cells']), x + 1.6, z + 1.8); corner(T, c);
    },
    // The pilgrims slept here in tents; or they knelt in rows toward the sun, one beside the other over the whole court,
    // and most of them are still at prayer. One is no salt.
    cloister(T, c) {
      const { b } = T, w = c.x1 - c.x0, d = c.z1 - c.z0;
      if (c.how < .55) {
        const nx = min(13, floor((w - 7) / 2)), nz = min(9, floor((d - 9) / 2.9)), aisle = floor(nx / 2), one = b.pick([1, 2]) * nx + b.pick([0, 1, 2]);
        T.put('stele_sun', c.x, c.z0 + 2.6, 0, 1.2, 1.1);
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          if (nx > 6 && i === aisle) continue; const x = c.x + (i - (nx - 1) / 2) * 2, z = c.z + (j - (nz - 1) / 2) * 2.9 + 1.5; if (j * nx + i === one) { T.put('one_awake', x, z, PI, 1, .6); continue; }
          // (more of them stayed than left)
          const mx = x + b.rand(-.06, .06), turn = b.rand(-.06, .06); if (b.chance(.94) && T.clear(mx, z, .5)) { if (b.chance(.62)) T.add(kneeler(T, floor(b.rnd() * 2)), mx, z + .1, PI + turn, b.rand(.94, 1.05)); else if (b.chance(.5)) T.put('sandals', x, z + 1.2, turn, 1, .2); T.add('prayer_mat', mx, z, turn, 1, .035); }
        }
        // (lamps on posts down both sides of them)
        for (const k of [-1, 1]) for (let i = 0, m = max(2, round(nz * .42)); i < m; i++) { const x = c.x + k * (nx + 1.2), z = c.z + (i - (m - 1) / 2) / m * nz * 2.9 + 1.5; if (T.clear(x, z, .7) && T.fits(x, z, .4, .4)) { T.lamp('lantern_post', x, z, k * .4); T.marks.push([x, z, .6]); } }
      } else {
        T.put('city_fountain', c.x, c.z, 0, 1, 2.2); const nx = max(2, round(w / 9.5)), nz = max(2, round(d / 9.5));
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          const x = c.x0 + w * (i + .5) / nx + b.rand(-.8, .8), z = c.z0 + d * (j + .5) / nz + b.rand(-.8, .8), yaw = toward(x, z, c.x, c.z) + b.rand(-.5, .5); if (b.chance(.16) || !T.put('tent_pilgrim', x, z, yaw, 1, 2.7)) continue;
          if (b.chance(.35)) T.lampAt(x + .4, 1.7, z, .6); if (b.chance(.8)) T.put(T.dress ? T.dress[1] : 'amphora', x + sin(yaw + .5) * 3.3, z + cos(yaw + .5) * 3.3, yaw + 1, 1, .6); if (b.chance(.3)) T.put(T.dress ? T.dress[0] : 'dead_seated', x + sin(yaw - .6) * 3.2, z + cos(yaw - .6) * 3.2, yaw + b.rand(-.4, .4), 1, .5);
        }
      }
      corner(T, c); corner(T, c, 2); posts(T, c);
    },
    // The middle of the quarter fell in. One of the sun's servants is still on his feet.
    fallen(T, c) {
      const { b } = T, k = c.how; b.paint('sand', c.x, c.z, 17, .9, .7); b.paint('mud', c.x + 5, c.z + 4, 9, .6, .8);
      if (k < .6) { T.put('priest_giant', c.x, c.z - 3, b.rand(-.12, .12), 1, 2.6); for (let i = 0; i < 13; i++) { const a = b.rand(-1.15, 1.15), r = b.rand(4.5, 12); T.put(kneeler(T, i), c.x + sin(a) * r, c.z - 3 + cos(a) * r, a + PI + b.rand(-.2, .2), b.rand(.95, 1.05), .7); } }
      else if (k < .85) { T.put('fallen_head', c.x + 2, c.z, b.rand(-.7, .7), 1, 2.4); T.put('hand_reaching', c.x - 7, c.z + 4, b.rand(-1, 1), 1.1, 1.2); }
      else { T.put('olive_charred', c.x, c.z, 1, 1.2, 1.3); b.lamp(c.x + .3, .6, c.z + .9, 1, .9, { reach: 10, power: 1.4, group: P.lampGroup(b.x0 + c.x, b.z0 + c.z), live: .7 }); round_(T, kneeler(T, 0), c.x, c.z, 7, 3, 5); }
      // (what is left of the walls, square to each other: one still sees where the rooms were)
      for (let i = 0; i < 7; i++) { const x = b.rand(c.x0 + 3, c.x1 - 3), z = b.rand(c.z0 + 3, c.z1 - 3), t = b.pick([0, 1, 2, 3]) * EAST; if (T.put('lane_wall', x, z, t, 1, 2)) T.put('rubble_m', x + cos(t) * 2.4, z - sin(t) * 2.4, b.rand(0, 6), 1, .8); }
      for (let i = 0; i < 10; i++) T.put(i % 3 || !T.may('rubble_l') ? 'rubble_m' : 'rubble_l', b.rand(c.x0 + 2, c.x1 - 2), b.rand(c.z0 + 2, c.z1 - 2), b.rand(0, 6), b.rand(.85, 1.2)); if (b.chance(.5)) b.loot(b.pick(['ammo', 'cells']), c.x + 1.8, c.z + 2.4); corner(T, c); corner(T, c, 2); posts(T, c);
    },
    // An olive tree, the last green thing for miles; they sat down round it.
    tree(T, c) {
      const { b } = T, { x, z } = c; if (!T.put('olive_young', x, z, b.rand(0, 6), 1.35, 1.1)) return; b.paint('mud', x, z, 4, .8, .5); round_(T, T.dress ? T.dress[0] : 'dead_seated', x, z, b.pick([4, 5, 6]), 1.7, 2.1, { yaw: 'out', keep: .4 });
      for (let k = 0; k < 9; k++) { const a = b.rand(0, 6.28), r = b.rand(3.8, 7.5), px = x + sin(a) * r, pz = z + cos(a) * r; T.put(kneeler(T, k), px, pz, toward(px, pz, x, z) + b.rand(-.2, .2), b.rand(.95, 1.05), .7); } corner(T, c); corner(T, c, 2);
    },
    small(T, c) { const { b } = T; if (b.chance(.5)) { T.put('dead_embrace', c.x, c.z, b.rand(0, 6), 1, 1); } else T.put('sandal_pile', c.x, c.z, b.rand(0, 6), 1, 1.2); corner(T, c); },
    yard(T, c) {
      const { b } = T, k = b.rnd(); b.paint('sand', c.x, c.z, 10, .9, .6); if (k < .3) T.put('car_sunk', c.x, c.z, b.rand(0, 6), 1, 2.4); else if (k < .6) { if (T.put('survivor_camp', c.x, c.z, b.rand(0, 6), 1, 1.2) && b.chance(.6)) b.loot(b.pick(['ammo', 'med', 'cells']), c.x, c.z); } else T.put('olive_young', c.x, c.z, b.rand(0, 6), 1.1, 1);
      for (let i = 0; i < 6; i++) T.put(b.pick(['rubble_m', 'rubble_l', 'lane_wall']), b.rand(c.x0 + 1, c.x1 - 1), b.rand(c.z0 + 1, c.z1 - 1), b.pick([0, EAST]) + b.rand(-.2, .2), b.rand(.85, 1.1));
    }
  };
  // A post with a lantern in a corner of a court, where it lights two walls.
  function corner(T, c, from = 0) { const { b } = T, k = floor(b.rnd() * 4) + from; for (let i = 0; i < 4; i++) { const q = (k + i) % 4, x = q % 2 ? c.x1 - 1.6 : c.x0 + 1.6, z = q < 2 ? c.z0 + 1.6 : c.z1 - 1.6; if (T.may('lantern_post') && T.clear(x, z, .7) && T.fits(x, z, .4, .4) && x > 0 && z > 0 && x < B && z < B && !T.lit.some(l => hypot(l[0] - x, l[1] - z) < 7)) { T.lamp('lantern_post', x, z, b.rand(0, 6)); T.marks.push([x, z, .6]); return; } } }

  /* ================================================================ what happened behind the doors */
  // Each in the house's own metres (parts-city.js says where its door, bench and stair are).
  // What they tell: { kinds (two at most, beside the district's own dressing), put(T, h, put) -> [the lamp's x, y, z, supplies' x, z] }.
  const ROOMS = {
    house_open_a: [
      // The table is laid for four. Three came.
      { kinds: ['offering_table', 'dead_seated'], set(T, put) { put('offering_table', .1, -.5, .1); put('salt_fruit', -.2, -.5, 1, .95); put('begging_bowls', .45, -.45, 2, .95); put('dead_seated', -1.5, -.5, EAST); put('dead_seated', .3, .95, PI + .2); put('dead_seated', .15, -1.75, 0); return [.1, .95, -.62, -2.7, 1.7]; } },
      { kinds: ['idol_shelf', 'kneel_a'], set(T, put) { put('idol_shelf', -1.2, -3.33, 0, 1.25); put('kneel_a', -1.2, -1.7, PI); put('kneel_a', -2.5, -.9, PI + .3); put('kneel_a', .1, -.8, PI - .2); return [-1.2, .46, -3.2, 1.4, -1.9]; } },
      // They lay down side by side to wait for the morning.
      { kinds: ['bedding_rolls', 'skeleton_lying'], set(T, put) { for (const x of [-2.8, -1.4, 0]) { put('bedding_rolls', x, -1.7, T.b.rand(-.08, .08)); if (T.b.chance(.75)) put('skeleton_lying', x, -1.6, T.b.rand(-.05, .05), .12); } return [1.5, 0, -2.5, 1.5, -1.2]; } },
      // Somebody counted the days, one skull a day, till they came to his own.
      { kinds: ['skulls_three', 'skeleton_sitting'], set(T, put) { for (let k = 0; k < 6; k++) put('skulls_three', -3 + k * .7, -3.2, T.b.rand(-.3, .3), .46); for (let k = 0; k < 3; k++) put('skulls_three', -3.1, -2.2 + k * .75, 1.5); put('skeleton_sitting', -3.05, .6, EAST); return [.95, .46, -3.2, 0, -1.6]; } }
    ],
    house_open_b: [
      { kinds: ['wrapped_long'], set(T, put) { put('wrapped_long', 1.9, -3.6, .1); put('wrapped_long', .6, -3.7, -.06); put('wrapped_long', -1.9, 3.2, 1.5); return [-1.6, 0, -2.2, 2.6, -1.4]; } },
      { kinds: ['survivor_camp'], set(T, put) { put('survivor_camp', 1.5, -3.2, .3); return [-2.6, 0, 3.4, 1.6, -3.1]; } }
    ],
    house_open_c: [
      { kinds: ['dead_seated', 'amphora'], set(T, put) { put('dead_seated', -2.95, -2.75, .25); for (const [x, z] of [[2.8, -2.7], [2.1, -3.1], [1.4, -3.2], [2.9, -1.9]]) put('amphora', x, z, x * 3); return [-2.4, 1.05, -1.2, 1.8, -1.4]; } },
      // The sun weighs all. He had put his own hair on the scales.
      { kinds: ['scales', 'skeleton_sitting'], set(T, put) { put('scales', -.8, -1.2, 0, 1.06); put('skeleton_sitting', 2.9, -.9, WEST); return [-2.3, 1.05, -1.2, 1.4, -2.4]; } }
    ]
  };
  // The third room of a block and those after it: whoever lived there left, or sat down.
  const LEFT = {
    house_open_a: { set(T, put) { put(T.dress[0], -1.9, -2.5, .2); put(T.dress[1], -3, -.4, 1); return [.6, .46, -3.2, 1.4, -1.6]; } },
    house_open_b: { set(T, put) { put(T.dress[0], .4, -4.7, 0); put(T.dress[1], 1.8, -4.6, .6); return [-1.7, 0, -2.4, 2.6, -2.6]; } },
    house_open_c: { set(T, put) { put(T.dress[0], 2.7, -1.2, WEST); put(T.dress[1], 1.6, -3, 1); return [-1.2, 1.05, -1.2, 1.2, -1.6]; } }
  };
  // Free places along the walls of each, for what the district leaves lying about.
  const NOOKS = { house_open_a: [[-3, 1.9], [2.9, -2.9], [.4, 2.9]], house_open_b: [[-2.9, 4.8], [-2.8, .9], [2.9, -.9], [2.9, -4.8]], house_open_c: [[-2.9, 2.8], [2.8, 3.1]] };
  // Does this door of a house let out? (one on the ground, in an outer wall, with no neighbour's wall in it or before it)
  function opens(T, h, d) { if (d[1] > .5 || abs(d[0]) < 3 && abs(d[2]) < 3) return false; const k = h.yaw + d[3], [x, z] = T.at(h, d[0], d[2]); return T.clear(x, z, .3) && T.clear(x + sin(k) * .75, z + cos(k) * .75, .46) && T.way(x + sin(k) * .75, z + cos(k) * .75, sin(k), cos(k)) > .9; }
  // The door was barred from within, and they heaped up against it. Where the back door leads anywhere it was open all the
  // time; where it does not, one looks in at the window: he sits in there, and his lamp still burns.
  function barred(T, h) {
    const { b } = T, inside = (x, z) => min(x, z) > 2 && max(x, z) < B - 2, [ox, oz] = T.at(h, -1.2, -7.2), [fx, fz] = T.at(h, 1.3, 7.6), nx = sin(h.yaw), nz = cos(h.yaw);
    if (!T.may('barricade_sacks', 'dead_heap') || !inside(fx, fz) || !T.clear(fx, fz, 1.1) || T.way(fx, fz, nx, nz) < 2.2) return false; const back = inside(ox, oz) && T.clear(ox, oz, .7) && T.way(ox, oz, -nx, -nz) > 1.2 && P.HOUSES[h.name].doors.some(d => d[2] < 0 && opens(T, h, d)); if (!back && b.chance(.4)) return false;
    T.add('barricade_sacks', ...T.at(h, 1.25, 4.45), h.yaw, h.s); T.add('dead_heap', ...T.at(h, 1.3, 6.95), h.yaw + b.rand(-.06, .06), h.s); T.marks.push([...T.at(h, 1.3, 7), 1.6]);
    T.add(T.dress[0], ...T.at(h, -2.3, .75), h.yaw, h.s); T.lamp('clay_lamps', ...T.at(h, -1.2, 1.1), h.yaw, 0, { dead: false, power: 1.4, reach: 1.3 }); if (back) { b.loot('ammo', ...T.at(h, 1.8, -3.4)); T.found++; } h.done = true; return true;
  }
  function rooms(T, most) {
    const { b } = T; T.found = 0; let bars = 1, told = 0;
    for (const h of T.rooms) {
      // (a room whose doors a neighbour stands before is left empty: nothing lies where nobody can go)
      if (!P.HOUSES[h.name].doors.some(d => opens(T, h, d))) continue;
      if (h.name === 'house_open_b' && bars && barred(T, h)) { bars--; continue; }
      const put = (name, x, z, turn = 0, y = 0, s = 1) => { if (T.may(name)) T.add(name, ...T.at(h, x, z), h.yaw + turn, s * h.s, y * h.s); }, [lx, ly, lz, gx, gz] = (told++ < 2 ? T.scene : LEFT[h.name]).set(T, put);
      T.lamp('clay_lamps', ...T.at(h, lx, lz), h.yaw, ly * h.s, { dead: false, power: 1.6, reach: 1.4 });
      if (T.dress) for (const [x, z] of NOOKS[h.name]) if (b.chance(.6) && hypot(x - gx, z - gz) > 1.1) put(b.chance(.75) ? T.dress[1] : T.dress[0], x, z, T.dress[1] === 'bedding_rolls' ? 0 : atan2(-x, -z) + b.rand(-.3, .3));
      if (T.found < most && b.chance(.62)) { b.loot(b.pick(['ammo', 'ammo', 'med', 'cells']), ...T.at(h, gx, gz)); T.found++; }
    }
  }
  // At the doors that never opened: a heap of the dead, or their sandals, set down two by two as if they would be back.
  function doors(T, n) {
    const { b } = T; let left = n; for (let go = 0; go < 40 && left > 0; go++) {
      const h = b.pick(T.houses), H = P.HOUSES[h.name]; if (!H || h.s < .9 || /open|ruin|rubble/.test(h.name)) continue; const d = b.pick(H.doors); if (d[1] > .5) continue;
      const [x, z] = T.at(h, d[0], d[2]), yaw = h.yaw + d[3], nx = sin(yaw), nz = cos(yaw); if (x < 3 || z < 3 || x > B - 3 || z > B - 3 || !T.clear(x + nx * 1.55, z + nz * 1.55, 1.35) || T.way(x + nx * 1.9, z + nz * 1.9, nx, nz) < 2.4 || T.marks.some(m => hypot(m[0] - x, m[1] - z) < m[2] + 1.6)) continue;
      if ((left % 2 || !T.may('sandals')) && T.may('dead_heap')) { T.add('dead_heap', x + nx * .95, z + nz * .95, yaw + b.rand(-.08, .08)); if (b.chance(.6)) lightHouse(T, h, yaw, 1); }
      else if (T.may('sandals')) { const m = b.pick([5, 7, 9]); for (let k = 0; k < m; k++) { const u = (k % 5 - 2) * .42 + b.rand(-.04, .04), v = .55 + floor(k / 5) * .55; T.add('sandals', x + nx * v + nz * u, z + nz * v - nx * u, yaw + PI + b.rand(-.12, .12)); } lightHouse(T, h, yaw, b.pick([1, 2])); }
      T.marks.push([x + nx, z + nz, 1.5]); left--;
    }
  }
  // The forecourts: an outside stair, jars, somebody's bed.
  function forecourts(T) {
    const { b } = T; for (const y of T.yards) {
      const at = (u, v) => T.at({ x: y.x, z: y.z, c: y.c, n: y.n, s: 1 }, y.u + u, y.v + v), hw = y.w / 2, hd = y.d / 2, put = (name, u, v, turn, s = 1, r) => T.put(name, ...at(u, v), y.yaw + turn, s, r);
      if (y.kind === 'back') { put(b.pick(['rubble_l', 'olive_young', 'city_well']), 0, -hd * .3, b.rand(0, 6), 1, 1.4); put('rubble_m', hw * .5, hd * .2, 1); put('lane_wall', -hw * .4, hd * .6, 0, 1, 1); continue; }
      const k = b.rnd(); if (/open|ruin|rubble/.test(y.house.name)) continue; if (k < .4 && T.may('lane_stair') && y.w > 6.2) T.add('lane_stair', ...at(0, -hd + .72), y.yaw, 1); else if (k < .7) { put(b.pick(['amphora_rack', 'bedding_rolls']), -hw * .4, -hd + .8, 0, 1, .4); put('dead_seated', hw * .45, -hd + .9, b.rand(-.3, .3), 1, .5); } else put('salt_bank', 0, -hd + 1.15, 0, .8, .4);
    }
  }

  // How ruined it is at a place: the core still stands; the villages far out are mostly gone, some more than others.
  const decay = (b) => { const x = b.x0 + 64, z = b.z0 + 64, d = hypot(x, z - 120); return P.clamp(.1 + P.ease((d - 330) / 500) * .4 + (P.noise(x / 260, z / 260, 7301, b.seed) - .4) * .5, .04, .85); };

  // What lies and stands along the walls: one who sat down, what they carried, what holds the houses up. A district's own, like
  // its houses.
  const DRESS = [['dead_seated', 'amphora', 'lane_stair'], ['skeleton_sitting', 'bedding_rolls', 'lane_buttress'], ['dead_seated', 'cloth_bundles', 'lane_buttress'], ['skeleton_sitting', 'baskets', 'lane_stair']];

  function quarter(b) {
    const T = town(b); T.ruin = decay(b);
    const stock = STOCK[floor(P.hash(b.bx >> 1, b.bz >> 1, 7310, b.seed) * STOCK.length)].slice(0, T.ruin > .3 ? 3 : 4), open = ['house_open_a', 'house_open_b', 'house_open_c'][(b.bx + b.bz * 2 + 90) % 3], dress = DRESS[floor(P.hash(b.bx >> 1, b.bz >> 1, 7313, b.seed) * DRESS.length)];
    T.dress = dress; T.tiles = TILES.filter(t => stock.includes(t.part) || open === t.part || t.part === 'house_ruin' || t.part === 'house_g' || T.ruin > .3 && (t.part === 'house_rubble' || t.part === 'house_i'));
    T.scene = b.pick(ROOMS[open]);
    for (const k of ['lantern_wall', 'salt_bank', 'arch_lane', 'lane_passage', 'lantern_b', 'clay_lamps', 'lantern_post', ...dress, ...T.scene.kinds]) T.kinds.add(k);
    frame(T); sides(T, .9);
    const names = T.ruin > .55 ? ['scattered', 'fallen', 'scattered', 'pinwheel', 'stair'] : ['pinwheel', 'ladder', 'stair', 'fallen', 'cloister', 'comb'], at = (floor(P.hash(b.bx >> 3, b.bz >> 3, 7311, b.seed) * names.length) + (b.bx & 7) * 2 + (b.bz & 7) * 3 + (P.hash(b.bx, b.bz, 7312, b.seed) < .3 ? 1 : 0)) % names.length;   // (no two neighbours alike, or hardly ever)
    T.plan = names[at]; PLANS[T.plan](heart(T), b); T.fill = ['house_a', 'house_b', 'house_j'].find(n => T.kinds.has(n)) || 'house_a'; seal(T); hold(T); for (const k of open === 'house_open_b' ? ['dead_heap', 'barricade_sacks'] : [b.pick(['dead_heap', 'sandals'])]) if (T.may(k)) T.kinds.add(k);
    T.over = []; T.dark = []; T.spots = [];
    overhead(T, b.chance(.6) ? { arch_lane: 2.4, line_shrouds_6: 1.6 } : { arch_lane: 2, rag_rope_6: 1 }, [6, 15]);
    for (const c of T.courts) { c.x = (c.x0 + c.x1) / 2; c.z = (c.z0 + c.z1) / 2; FOCUS[c.focus](T, c); if (/well|tree|steps|fallen/.test(c.focus)) camps(T, c); }
    rooms(T, 2); doors(T, b.pick([1, 2, 3])); forecourts(T); mend(T);
    lamps(T, 15, .55);
    drifts(T, .9);
    litter(T, { [dress[0]]: .3, [dress[1]]: .8, [dress[2]]: 1.3, rubble_m: .5 + T.ruin * 2 }, [4, 11]);
    graves(T, 11); pave(T, 1 - T.ruin * .7);
    return T;
  }

  /* ================================================================ the Shadow Market */
  // The houses round Bell Square stand in a ring, their fronts to the bell: the same ring for the four blocks it lies in, each
  // of which puts down those whose middle is its own. Streets and four alleys go through it. -> [{ part, x, z, yaw, s }], in the world's metres
  const BELL = P.PLACES.bell, RIM = 47.6; let _rim = null;
  function rim(seed) {
    if (_rim && _rim.seed === seed) return _rim.list; const rnd = P.stream((P.hash(3, 5, 7400, seed) * 4294967296) >>> 0), list = [], kinds = [['house_f', 6, 12], ['house_g', 8, 8], ['house_e', 6, 12], ['house_a', 4, 8], ['house_b', 4, 8]];
    // (angles: 0 looks south; the four streets take a door of 13 m, the alleys between them one of 6)
    const gaps = [0, .5, 1, 1.5].map(k => [k * PI, 7.6]).concat([.27, .71, 1.24, 1.77].map(k => [(k + (rnd() - .5) * .06) * PI, 3.1])).sort((p, q) => p[0] - q[0]);
    gaps.forEach(([a0, h0], i) => {
      const [a1, h1] = i + 1 < gaps.length ? gaps[i + 1] : [gaps[0][0] + 2 * PI, gaps[0][1]]; let a = a0 + h0 / RIM; const end = a1 - h1 / RIM; let was = '';
      while ((end - a) * RIM > 5) {
        const left = (end - a) * RIM, fit = kinds.filter(k => k[0] !== was && (left - k[1] * 2 > 7.2 || abs(left - k[1] * 2) < 1.4)), [part, hw, d] = fit.length ? fit[floor(rnd() * fit.length)] : kinds[left > 10 ? 0 : 3], s = min(1.08, max(.93, left - hw * 2 < 2 ? left / hw / 2 : 1 + rnd() * .06)), half = hw * s / RIM * .985, m = a + half, r = RIM + d * s / 2 + rnd() * .5;
        list.push({ part, x: BELL.x + sin(m) * r, z: BELL.z + cos(m) * r, yaw: m + PI, s, w: hw * 2 * s, d: d * s }); a += half * 2; was = part;
      }
    });
    // (where a lane goes from block to block through the ring, no house stands in it)
    const own = { seed }, a = crossing(own, 'z', -3, 1)[1], c = crossing(own, 'x', -2, 0)[1], ways = [[-3 * B + a[0], B - 15, -3 * B + a[1], B + 15], [-2 * B - 15, c[0], -2 * B + 15, c[1]]];
    const stands = h => { for (const [x0, z0, x1, z1] of ways) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const u = i / 3 * h.w / 2, v = j / 3 * h.d / 2, x = h.x + u * cos(h.yaw) + v * sin(h.yaw), z = h.z + v * cos(h.yaw) - u * sin(h.yaw); if (x > x0 && x < x1 && z > z0 && z < z1) return false; } return true; };
    _rim = { seed, list: list.filter(stands) }; return _rim.list;
  }

  const SOUK = {
    // One wide street under cloth from end to end, lanes to both sides of it, a square where it is crossed.
    bazaar(H, b) {
      const { U, V } = H, m = V * b.rand(.44, .54), W = 9, u0 = U * b.rand(.3, .4), w = 26, up = m - W / 2, dn = m + W / 2, h = 17;
      H.lane(W, [0, m], [U, m]); H.lane(6.5, [u0 - 3.2, 0], [u0 - 3.2, up]); H.lane(6.5, [u0 + w + 3.2, dn], [u0 + w + 3.2, V]);
      H.isle(0, up - 16, u0 - 6.4, up, { tilt: 0 }); H.isle(0, 0, u0 - 6.4, up - 22, {}); H.lane(6, [0, up - 19], [u0 - 3, up - 19]);
      H.isle(u0, 0, u0 + w, up - h - 1, {}); H.court(u0, up - h, u0 + w, up, { focus: 'stalls' }); H.isle(u0 + w, up - 20, U, up, { tilt: 0 }); H.isle(u0 + w, 0, U, up - 26); H.lane(6, [u0 + w, up - 23], [U, up - 23]);
      H.isle(0, dn, u0 - 2, dn + 16, { tilt: 0 }); H.isle(u0 + 4.5, dn, u0 + w, dn + 20, { tilt: 0 }); H.lane(6.5, [u0 + 1.2, dn], [u0 + 1.2, V]); H.isle(0, dn + 22, u0 - 2, V); H.lane(6, [0, dn + 19], [u0, dn + 19]); H.isle(u0 + 4.5, dn + 26, u0 + w, V); H.lane(6, [u0 + 1, dn + 23], [u0 + w, dn + 23]);
      H.isle(u0 + w + 6.4, dn, U, dn + 16, { tilt: 0 }); H.isle(u0 + w + 6.4, dn + 22, U, V); H.lane(6, [u0 + w + 3, dn + 19], [U, dn + 19]);
    },
    // A square of stalls, row behind row, and houses on all its sides.
    square(H, b) {
      const { U, V } = H, a = min(22, U * .25), e = min(21, V * .25), x0 = a, x1 = U - a, z0 = e, z1 = V - e, m = U * b.rand(.38, .62), k = V * b.rand(.36, .64);
      H.isle(0, 0, m - 3.5, z0); H.isle(m + 3.5, 0, U, z0); H.isle(m * .7 + 3, z1, U, V); H.isle(0, z1, m * .7 - 3, V); H.lane(7, [m, 0], [m, z0]); H.lane(6, [m * .7, z1], [m * .7, V]);
      H.isle(0, z0 + 6, a, k - 3.5); H.isle(0, k + 3.5, a, z1 - 6); H.lane(7, [0, k], [a, k]); H.isle(x1, z0 + 6, U, V - k - 3.5); H.isle(x1, V - k + 3.5, U, z1 - 6); H.lane(7, [x1, V - k], [U, V - k]);
      H.lane(6, [0, z0 + 3], [a, z0 + 3]); H.lane(6, [x1, z0 + 3], [U, z0 + 3]); H.lane(6, [0, z1 - 3], [a, z1 - 3]); H.lane(6, [x1, z1 - 3], [U, z1 - 3]); H.court(x0, z0, x1, z1, { focus: 'fair' });
    },
    // Long lanes side by side, cloth over all of them, joined by alleys and by one small court of cages.
    lanes(H, b) {
      const { U, V } = H, n = U > 84 ? 4 : 3, cols = split(U, Array.from({ length: n * 2 - 1 }, (_, i) => i % 2 ? -7 : 16)), t = b.chance(.5);
      cols.forEach(([a, c], i) => { const k = V * ((i % 2 === +t) ? b.rand(.28, .36) : b.rand(.6, .7)), g = i === 1 ? 14 : 6; H.isle(a, 0, c, k - g / 2, { along: 'z', tilt: b.rand(-.5, .5) }); H.isle(a, k + g / 2, c, V, { along: 'z', tilt: b.rand(-.5, .5) }); if (g > 6) H.court(a, k - 7, c, k + 7, { focus: 'cages' }); H.lane(g > 6 ? 8 : 6, [a - (i ? 3 : 0), k], [c + (i < n - 1 ? 3 : 0), k]); if (i < n - 1) H.lane(7, [c + 3.5, 0], [c + 3.5, V]); });
    },
    // A crooked way from corner to corner, wide enough for stalls at every bend.
    crooked(H, b) {
      const { U, V } = H, rows = split(V, V > 80 ? [16, -7, 18, -7, 18, -7, 16] : [18, -7, 16, -7, 18]), d = b.chance(.5); 
      rows.forEach(([v0, v1], i) => { const t = rows.length > 3 ? [.2, .62, .3, .75][i] : [.25, .7, .35][i], m = U * (d ? t : 1 - t), w = i % 2 ? 15 : 7; H.isle(0, v0, m - w / 2, v1, { along: 'x', tilt: b.rand(-.6, .6) }); H.isle(m + w / 2, v0, U, v1, { along: 'x', tilt: b.rand(-.6, .6) }); H.lane(w > 7 ? 9 : 7, [m, v0 - (i ? 3.5 : 0)], [m, v1 + 3]); if (w > 7) H.court(m - w / 2, v0, m + w / 2, v1, { focus: b.pick(['cages', 'stalls']) }); if (i) { H.lane(7, [0, v0 - 3.5], [U, v0 - 3.5]); } });
      }
  };
  const STALLS = ['stall_jars', 'stall_cloth', 'stall_bones', 'stall_spice'], GOODS = ['amphora_rack', 'bales', 'baskets', 'crates', 'rugs'];
  // A row of stalls from (x, z) along (dx, dz), their fronts to `yaw`, n of them 4.1 m apart; now and then one is empty, or trodden down.
  function stalls(T, x, z, yaw, n) {
    const { b } = T, c = cos(yaw), k = -sin(yaw); let put = 0;
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 4.1, px = x + c * u, pz = z + k * u, v = b.rnd(); if (v < .1) { if (T.put(b.pick(T.goods), px, pz, yaw + b.rand(-.5, .5), 1, 1.2)) put++; continue; } if (T.put(v < .2 ? 'canopy_fallen' : b.pick(T.stalls), px, pz, yaw + b.rand(-.07, .07), b.rand(.95, 1.04), 1.75)) { put++; if (b.chance(.35)) T.put('dead_seated', px + c * 2.05, pz + k * 2.05, yaw + b.rand(-.3, .3), 1, .45); } }
    return put;
  }
  Object.assign(FOCUS, {
    stalls(T, c) { const { b } = T, w = c.x1 - c.x0, d = c.z1 - c.z0, x = w > d; for (const k of [-1, 1]) stalls(T, c.x + (x ? 0 : k * w * .3), c.z + (x ? k * d * .3 : 0), x ? (k > 0 ? PI : 0) : k > 0 ? WEST : EAST, floor((max(w, d) - 3) / 4.1)); T.put('lantern_post', c.x, c.z, b.rand(0, 6), 1, .5) && T.lampAt(c.x, 2.87, c.z, 1.4); },
    // Row behind row; between them one walks under lanterns.
    fair(T, c) {
      const { b } = T, w = c.x1 - c.x0, d = c.z1 - c.z0, x = w > d, long = max(w, d), wide = min(w, d), n = floor((long - 9) / 4.1), rows = max(2, floor((wide - 8) / 8.5));
      for (let j = 0; j < rows; j++) for (const k of [-1, 1]) { const v = (j - (rows - 1) / 2) * 9.2 + k * 1.35; stalls(T, c.x + (x ? 0 : v), c.z + (x ? v : 0), x ? (k > 0 ? 0 : PI) : k > 0 ? EAST : WEST, n); }
      for (let j = 0; j <= rows; j++) for (let i = 0; i < 3; i++) { const v = (j - rows / 2) * 9.2, u = (i - 1) * long * .3, px = c.x + (x ? u : v), pz = c.z + (x ? v : u); if (T.clear(px, pz, .6) && T.lamp('lantern_post', px, pz, b.rand(0, 6))) T.marks.push([px, pz, .6]); }
      b.paint('salt', c.x + 6, c.z - 5, 8, .7, .8);
    },
    // Cages, each as tall as a man, hung low enough to look into. All of them are open.
    cages(T, c) { const { b } = T; for (let i = 0; i < 5; i++) { const x = b.rand(c.x0 + 2, c.x1 - 2), z = b.rand(c.z0 + 2, c.z1 - 2); if (T.clear(x, z, 1.1) && T.may('cage_man')) { T.add('cage_man', x, z, b.rand(0, 6), 1, 2.95); T.marks.push([x, z, .9]); } } T.put('changer_table', c.x, c.z, b.rand(0, 6), 1, 1.1); T.put('birdcage', c.x + 1.9, c.z + .7, 0, 1.2, .4); corner(T, c); corner(T, c, 2); }
  });

  const MARKET_ROOM = [
    // He sat down behind his own counter.
    { kinds: [], set(T, put) { put('dead_seated', -2.95, -2.75, .25); for (const [x, z] of [[2.7, -2.7], [1.5, -3]]) put(T.goods[1], x, z, x * 3); return [-2.4, 1.05, -1.2, 1.8, -1.2]; } },
    { kinds: ['scales'], set(T, put) { put('scales', -.8, -1.2, 0, 1.06); put('dead_seated', 2.8, -.9, WEST); return [-2.3, 1.05, -1.2, 1.4, -2.4]; } }
  ];
  function market(b) {
    const T = town(b); T.ruin = P.clamp(.12 + (P.noise(b.x0 / 100, b.z0 / 100, 7302, b.seed) - .5) * .2, .04, .3); T.goods = [...GOODS].sort((p, q) => P.hash(p.length, p.charCodeAt(1), 7403, b.seed) - P.hash(q.length, q.charCodeAt(1), 7403, b.seed)).slice(0, 2); T.stalls = STALLS.filter((_, i) => i !== floor(P.hash(1, 1, 7404, b.seed) * 4));
    for (const k of ['lantern_wall', 'lane_passage', 'lantern_b', 'awning_6', 'awning_9', 'lantern_string_6', 'lantern_string_9', 'dead_seated', 'lantern_post', 'clay_lamps', ...T.stalls, ...T.goods]) T.kinds.add(k);
    T.dress = ['dead_seated', T.goods[0]]; T.scene = b.chance(.5) ? MARKET_ROOM[0] : MARKET_ROOM[1];
    const own = ['house_a', 'house_f', 'house_g', 'house_b', 'house_open_c', 'house_e'];   // (none with a low terrace in front: cloth is tied to them)
    T.tiles = TILES.filter(t => own.includes(t.part)); T.fill = 'house_a';
    // the ring round the bell first: the rows keep off it
    T.rim = rim(b.seed).map(h => ({ ...h, x: h.x - b.x0, z: h.z - b.z0 })); for (const h of T.rim) if (h.x >= 0 && h.z >= 0 && h.x < B && h.z < B && T.fits(h.x, h.z, h.w / 2 - .4, h.d / 2 - .4, h.yaw)) { const q = T.house(h.part, h.x, h.z, h.yaw, h.s); q.front = h.yaw; } else if (hypot(max(0, -h.x, h.x - B), max(0, -h.z, h.z - B)) < 9) T.ghost(h.part, h.x, h.z, h.yaw, h.s);
    T.ring = true; T.kneel = ['dead_seated', 'dead_seated']; frame(T); sides(T, .85);
    const names = Object.keys(SOUK); T.plan = names[(floor(P.hash(0, 0, 7311, b.seed) * 4) + (b.bx & 1) + (b.bz & 1) * 2) % names.length];   // (no two of the four alike)
    SOUK[T.plan](heart(T), b); seal(T); T.over = []; T.dark = []; T.spots = [];
    for (const c of T.courts) { c.x = (c.x0 + c.x1) / 2; c.z = (c.z0 + c.z1) / 2; FOCUS[c.focus](T, c); if (c.focus !== 'cages') camps(T, c); }
    overhead(T, { awning_6: 3, awning_9: 3, lantern_string_6: 1.6, lantern_string_9: 1.6 }, [4.6, 7], 1);
    rooms(T, 3);
    // stalls along the walls of every lane that has the width, then what they sold
    for (const lane of T.lanes) { if (lane.side) continue; let hand = b.chance(.5) ? 1 : -1; along(lane, b.rand(2, 6), 1.4, (x, z, dx, dz) => { if (b.chance(.06)) { hand = -hand; return 5; } const name = b.pick(T.stalls); if (b.chance(.7) && foot(T, name, x, z, dx, dz, hand, { ...FOOT[name], leave: 2.6 })) return 4.1; return 0; }); }
    mend(T); lamps(T, 11, .6);
    litter(T, Object.fromEntries([...T.goods.map(g => [g, 1]), ['dead_seated', .5], ['salt_drift_small', .5]]), [3, 8]);
    graves(T, 10); pave(T, 1);
    return T;
  }

  P.land('tenement', { name: "The Pilgrims' Quarter", ground: { salt: .3, sand: .4, mud: .12, ash: .04 }, make(b) { quarter(b); } });
  P.land('market', { name: 'The Shadow Market', ground: { salt: .22, sand: .3, paved: .25, mud: .1 }, make(b) { market(b); } });

  return P;
});
