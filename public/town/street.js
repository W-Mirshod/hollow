// The Folded Town: what every block has whatever land it is in: four sides that front on a street, pavements, kerbs and
// lamps along them, and a way to set houses in a row. The lands (lands-*.js) are written with it. Contracts: docs/TOWN.md.
//
//   P.sides(b) -> [north, east, south, west]: { id: 'n' | 'e' | 's' | 'w', kind (null: no street there), half, pave, from, to,
//                  edge (metres from the street's middle to the back of its pavement), at(t, d) -> { x, z, yaw } }
//                  at: t metres along the side (0..128, west to east or north to south), d metres from the street's middle
//                  into this block; yaw: the way a house standing there looks at the street. from, to: between the corners.
//                  The object at() returns is used again: read it before the next call.
//   P.pave(b, side, opts)       its pavement, kerbs round the corners too, gutter, drains and lamps: opts at its head below
//   P.LAMPS                     each kind of lamp: { y, out: where its light hangs, power, reach, size }
//   P.row(b, side, opts)        a row of houses along it: opts { pick(i) -> house id or null, gap, setback, from, to, lit, each }
//   P.put(b, id, x, z, yaw, o)  one house with rooms, doors, lamps: o { lit: chance, v, tilt } -> what it is (or null)
//   P.lean(b, x, z) -> 0..1     how near the Fold is: 0 from 420 m on, 1 at its foot. Things lean toward it: P.toFold(x, z)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { BLOCK } = P, SIDES = ['n', 'e', 's', 'w'];

  function side(b, k) {
    const id = SIDES[k], along = k % 2 === 0 ? 'x' : 'z', n = along === 'x' ? b.bz + (k === 2) : b.bx + (k === 1), m = along === 'x' ? b.bx : b.bz;
    const s = P.street(along, n, m), c = P.line(along, n), into = k === 0 || k === 3 ? 1 : -1, t0 = along === 'x' ? b.x0 : b.z0, u0 = along === 'x' ? b.z0 : b.x0, o = { x: 0, z: 0, yaw: 0 };
    const half = s ? s.half : 0, pave = s ? s.pave : 0;
    return { id, line: n, along, kind: s && s.kind, half, pave, edge: half + pave, from: 0, to: BLOCK, at(t, d) {
      const v = c(t0 + t) - u0, g = (c(t0 + t + 1) - c(t0 + t - 1)) / 2, l = Math.sqrt(1 + g * g), dt = -g * into * d / l, du = into * d / l, ft = g * into / l, fu = -into / l;
      if (along === 'x') { o.x = t + dt; o.z = v + du; o.yaw = Math.atan2(ft, fu); } else { o.x = v + du; o.z = t + dt; o.yaw = Math.atan2(fu, ft); }
      return o;
    } };
  }
  function sides(b) {
    const s = [0, 1, 2, 3].map(k => side(b, k)), [n, e, so, w] = s;
    // Between the corners: past the pavements of the streets that cross at either end.
    for (const q of [n, so]) { q.from = w.at(q === n ? 0 : BLOCK, w.edge).x; q.to = e.at(q === n ? 0 : BLOCK, e.edge).x; }
    for (const q of [w, e]) { q.from = n.at(q === w ? 0 : BLOCK, n.edge).z; q.to = so.at(q === w ? 0 : BLOCK, so.edge).z; }
    return s;
  }

  /* ---------------------------------------------------------------- the Fold's pull */
  const lean = (b, x, z) => { const d = P.foldDepth(b.x0 + x, b.z0 + z); return d > 420 ? 0 : P.ease(1 - d / 420); };
  const _n = { x: 0, z: 0 };
  function toFold(x, z) { const n = P.foldNormal(x, z); _n.x = -n.x; _n.z = -n.z; return _n; }
  // Tilts (radians, about the thing's own x and z) that make a thing at yaw lean `a` toward the Fold.
  function tilt(b, x, z, yaw, a) { const f = toFold(b.x0 + x, b.z0 + z), c = Math.cos(yaw), s = Math.sin(yaw); return [(f.x * s + f.z * c) * a, -(f.x * c - f.z * s) * a]; }

  /* ---------------------------------------------------------------- pavements and lamps */
  // Each kind of lamp: how high its light hangs, how far out over the street, how strong it is and how far it reaches.
  const SODIUM = [1, .52, .14], LAMPS = Object.freeze({
    lamp_post: { y: 5.95, out: 1.24, power: 2.7, reach: 20, size: 1.2 }, lamp_steel: { y: 5.95, out: 1.24, power: 2.7, reach: 20, size: 1.2 },
    lamp_tall: { y: 9.1, out: 2.34, power: 5.5, reach: 27, size: 1.7 }, lamp_old: { y: 3.6, out: 0, power: 1.4, reach: 15, size: .85 }, lamp_wall: { y: .36, out: .42, power: .7, reach: 12, size: .7 }
  });
  // The lamps a street has when nobody says: tall ones on main roads, cast iron in lanes, else concrete or steel, the whole street alike.
  const lampOf = (b, s) => s.kind === 'main' ? 'lamp_tall' : s.kind === 'lane' ? 'lamp_old' : s.kind === 'works' || P.hash(s.line, s.along === 'x' ? b.bx : b.bz, 821, 5) < .4 ? 'lamp_steel' : 'lamp_post';
  // Kerb stones from t0 to t1 of a side, in as few pieces as will do: the last one reaches back over its neighbour, a hair higher.
  function kerb(b, s, t0, t1) {
    const lay = (name, t, y = 0) => { const p = s.at(t, s.half + .1); b.add(name, p.x, p.z, p.yaw, 1, y); }, whole = t1 - t0;
    while (t1 - t0 >= 16) { lay('kerb_long', t0 + 8); t0 += 16; } const rest = t1 - t0; if (rest < .06) return;
    if (rest > 8 && whole >= 16) lay('kerb_long', t1 - 8, .005); else if (whole >= 8) { lay('kerb', t1 - 4, .005); if (rest > 8) lay('kerb', t0 + 4); } else { while (t1 - t0 >= 2) { lay('kerb_short', t0 + 1); t0 += 2; } if (t1 - t0 > .06) lay('kerb_short', t1 - 1, .005); }
  }
  // The corner of a block between two sides with pavements: a round kerb of radius R, the flags behind it and the road before
  // it. Which corners a side turns: n its west end, e its north, s its east, w its south, so that each is turned once.
  const TURN = [[3, Math.PI], [0, Math.PI / 2], [1, 0], [2, -Math.PI / 2]], _k = { x: 0, z: 0 };
  function corner(b, s, o) {                         // where the kerbs of two sides would meet
    const [h, v] = s.along === 'x' ? [s, o] : [o, s]; let x = v.line > b.bx ? BLOCK : 0, z = h.line > b.bz ? BLOCK : 0;
    for (let i = 0; i < 3; i++) { z = h.at(x, h.half).z; x = v.at(z, v.half).x; } _k.x = x; _k.z = z; return _k;
  }
  const radius = (s, o) => s.kind === 'main' || o.kind === 'main' ? 4 : 2;
  // Its pavement, kerb, gutter, drains and lamps. opts:
  //   lamp (a key of P.LAMPS, null: none; default by the street), every (metres: 32, on main roads 25.6), first (where the first stands), dead (share
  //   that is out), live (share that flickers), power, reach, color, group     kerbs: false for none     drops: [t, ...] middles of gateways
  // A side with a `from` or `to` of its own ({ ...side, from: 40 }) is paved in that stretch, without the corners it leaves out.
  // The quarter round the waterworks hangs on the breaker there: its street lamps are dark until somebody throws it (city.js).
  const eastern = b => b.bx > 0 && b.bx < 6 && b.bz > -4 && b.bz < 3;
  function pave(b, s, { lamp = lampOf(b, s), every = s.kind === 'main' ? 25.6 : 32, dead = s.kind === 'main' ? .07 : .12, live = .1, color = SODIUM, first = null, kerbs = true, drops = null, group = eastern(b) ? 'mains' : 'street', ...more } = {}) {
    if (!s.kind || !s.pave) return;
    const k = SIDES.indexOf(s.id), mid = s.half + s.pave / 2, ends = [s.from, s.to];
    for (const e of [0, 1]) {                        // at a corner the kerb gives way to the round one
      const o = side(b, k % 2 ? e * 2 : e ? 1 : 3), far = k === 1 || k === 2 ? BLOCK : 0, q = o.at(far, o.edge); if (!o.pave || Math.abs((k % 2 ? q.z : q.x) - ends[e]) > .4) continue;
      const R = radius(s, o), c = corner(b, s, o), sx = c.x < 64 ? 1 : -1, sz = c.z < 64 ? 1 : -1, cx = c.x, cz = c.z; ends[e] = (k % 2 ? cz : cx) + (e ? -R : R);
      if (TURN[k][0] !== SIDES.indexOf(o.id)) continue;
      const mask = P.STREETS[R === 4 && o.kind === 'main' ? o.kind : s.kind].mask, w = R * .3;
      b.paint('pave', cx + sx * R, cz + sz * R, R + .35, 1, .3); b.paint(mask, cx, cz, R * .52, 1, .6); b.strip(mask, cx, cz - sz * .5, cx + sx * R * .7, cz - sz * .5, w + .5, 1, .5); b.strip(mask, cx - sx * .5, cz, cx - sx * .5, cz + sz * R * .7, w + .5, 1, .5);
      if (kerbs) b.add(R === 4 ? 'kerb_corner_wide' : 'kerb_corner', cx + sx * R / 2, cz + sz * R / 2, TURN[k][1]);
    }
    const [t0, t1] = ends; if (t1 - t0 < 2) return;
    const a0 = t0 + (t0 > s.from + .1 ? s.pave / 2 : 0), a1 = t1 - (t1 < s.to - .1 ? s.pave / 2 : 0); let p = s.at(a0, mid), x = p.x, z = p.z;
    for (let t = a0; t < a1 - .01; t += 16) { const e = Math.min(a1, t + 16); p = s.at(e, mid); b.strip('pave', x, z, p.x, p.z, s.pave / 2 + .6, 1, .7); x = p.x; z = p.z; }
    if (kerbs) { let t = t0; for (const d of (drops || (b.rnd() < .5 ? [b.rand(t0 + 6, t1 - 6)] : [])).slice().sort((m, n) => m - n)) { if (d - 1.8 < t || d + 1.8 > t1) continue; kerb(b, s, t, d - 1.8); p = s.at(d, s.half + .1); b.add('kerb_drop', p.x, p.z, p.yaw); t = d + 1.8; } kerb(b, s, t, t1); }
    // The gutter keeps the rain: longer and shorter pools of it, and a grate now and then that no longer swallows it.
    for (let t = t0 + b.rand(0, 12); t < t1;) { const l = b.rand(4, 18); p = s.at(t, s.half - .5); x = p.x; z = p.z; p = s.at(Math.min(t1, t + l), s.half - .5); b.strip('wet', x, z, p.x, p.z, b.rand(.8, 1.7), b.rand(.6, 1), .8); t += l + b.rand(4, 22); }
    for (let t = t0 + b.rand(4, 14); t < t1 - 2; t += b.rand(38, 54)) { p = s.at(t, s.half - .16); b.add('drain', p.x, p.z, p.yaw); }
    if (!lamp) return;
    // Lamps stand on one side after the other: this side's are half a step off those across the street.
    const L = LAMPS[lamp] || LAMPS.lamp_post, power = more.power ?? L.power, reach = more.reach ?? L.reach, off = first ?? (s.id === 'n' || s.id === 'w' ? every * .25 : every * .75);
    for (let t = off, i = 0; t < BLOCK; t += every, i++) {
      if (t < s.from + .5 || t > s.to - .5) continue;
      p = s.at(t, s.half + .45); x = p.x; z = p.z; if (P.foldDepth(b.x0 + x, b.z0 + z) < 3) continue;      // (where the paper of the Fold already rises, its own lamps stand)
      const yaw = p.yaw, r = b.rnd(), a = lean(b, x, z) * .22, [tx, tz] = a ? tilt(b, x, z, yaw, a) : r < dead * .12 ? [b.rand(-.1, .06), b.rand(-.1, .1)] : [0, 0];
      if (r < dead) { b.add(r < dead * .5 && P.PARTS.has(lamp + '_dead') ? lamp + '_dead' : lamp, x, z, yaw, 1, 0, tx, tz); continue; }
      b.add(lamp, x, z, yaw, 1, 0, tx, tz); p = s.at(t, s.half + .45 - L.out); const id = `s${b.bx}:${b.bz}${s.id}${i}`;
      b.lamp(p.x, L.y, p.z, color, L.size, { id, group, reach, power, live: r > 1 - live ? 1 : 0 });
      b.whileLit(id, lamp + '_glow', x, z, yaw, 1, 0, tx, tz);
    }
  }

  /* ---------------------------------------------------------------- houses */
  // One house: its shell, the rooms in it, its doors on their hinges and its lamp. Its middle at (x, z), looking along yaw.
  function put(b, id, x, z, yaw, { lit = .4, v = null, shut = .35, force = false, name = null, tiltBy = null } = {}) {
    const H = P.HOUSES.get(id); if (!H) throw new Error('No house named ' + id);
    const c = Math.cos(yaw), n = Math.sin(yaw), at = (px, pz) => [x + px * c + pz * n, z + pz * c - px * n];
    if (!force) for (const [px, pz] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const q = at(px * (H.w / 2 - .4), pz * (H.d / 2 - .4)); if (!b.free(q[0], q[1], .2, .2)) return null; }
    const N = Math.max(1, Math.round(Math.max(H.w, H.d) / Math.min(H.w, H.d))), r = Math.min(H.w, H.d) / 2; for (let i = 0; i < N; i++) { const u = (i - (N - 1) / 2) * 2 * r, q = H.w > H.d ? at(u, 0) : at(0, u); b.reserve(q[0], q[1], r); }
    const key = name || `h${b.bx}:${b.bz}:${Math.round(x * 2)}:${Math.round(z * 2)}`, burns = b.rnd() < lit, a = tiltBy ?? lean(b, x, z) * .07, [tx, tz] = a ? tilt(b, x, z, yaw, a) : [0, 0];
    b.add(id, x, z, yaw, 1, 0, tx, tz); b.add(`${H.like || id}_in_${H.variants.includes(v) ? v : b.pick(H.variants)}`, x, z, yaw);
    H.doors.forEach((d, i) => {
      const q = at(d.x, d.z), open = d.open ?? 1.9, stands = b.rnd();
      // (a door nobody shut stands open from the start: its leaf turned, and no door of the rules)
      if (stands > shut) b.add(d.leaf || 'leaf_house', q[0], q[1], yaw + (d.yaw || 0) - open * b.rand(.55, 1)); else b.door(`${key}/${i}`, d.leaf || 'leaf_house', q[0], q[1], yaw + (d.yaw || 0));
    });
    if (burns) {
      H.lamps.forEach((l, i) => { const q = at(l.x, l.z); b.lamp(q[0], l.y ?? 2.1, q[1], l.color || [1, .66, .3], l.size ?? .5, { id: key, group: 'house', reach: l.reach ?? 11, power: l.power ?? .8, live: l.live || 0, ...(i ? {} : { house: [b.x0 + x, b.z0 + z, yaw, H.w / 2, H.d / 2] }) }); });
      b.whileLit(key, `${id}_lit_${b.pick(H.lits)}`, x, z, yaw, 1, 0, tx, tz);
    }
    return { key, id, x, z, yaw, lit: burns, at };
  }
  // A row of them: pick(i, room) names the next one (null: a gap of `hole` metres), until the side is full.
  function row(b, s, { pick, setback = 0, gap = 0, hole = 6, from = s.from, to = s.to, each = null, ...how }) {
    const out = [];
    for (let t = from, i = 0; t < to - 3 && i < 60; i++) {
      const id = pick(i, to - t, out); if (!id) { t += hole; continue; }
      const H = P.HOUSES.get(id); if (!H) throw new Error('No house named ' + id);
      if (t + H.w > to + .3) break;
      const p = s.at(t + H.w / 2, s.edge + setback + H.d / 2), h = put(b, id, p.x, p.z, p.yaw, how); t += H.w + gap;
      if (h) { out.push(h); if (each) each(h, i); }
    }
    return out;
  }
  return Object.assign(P, { sides, pave, row, put, lean, toFold, tilt, LAMPS });
});
