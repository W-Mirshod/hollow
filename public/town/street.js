// The Folded Town: what every block has whatever land it is in: four sides that front on a street, pavements, kerbs and
// lamps along them, and a way to set houses in a row. The lands (lands-*.js) are written with it. Contracts: docs/TOWN.md.
//
//   P.sides(b) -> [north, east, south, west]: { id: 'n' | 'e' | 's' | 'w', kind (null: no street there), half, pave, from, to,
//                  edge (metres from the street's middle to the back of its pavement), at(t, d) -> { x, z, yaw } }
//                  at: t metres along the side (0..128, west to east or north to south), d metres from the street's middle
//                  into this block; yaw: the way a house standing there looks at the street. from, to: between the corners.
//                  The object at() returns is used again: read it before the next call.
//   P.pave(b, side, opts)       its pavement, kerb, gutter, drains and lamps: opts { lamp, every, dead, live, bins, ... }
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
  const SODIUM = [1, .52, .14];
  function pave(b, s, { lamp = 'lamp_post', every = 32, dead = .12, live = .1, power = 1.25, reach = 19, color = SODIUM, first = null, kerbs = true } = {}) {
    if (!s.kind || !s.pave) return;
    const step = 8, mid = s.half + s.pave / 2;
    let p = s.at(s.from, mid), x = p.x, z = p.z;
    for (let t = s.from; t < s.to; t += 16) { const e = Math.min(s.to, t + 16); p = s.at(e, mid); b.strip('pave', x, z, p.x, p.z, s.pave / 2 + .6, 1, .7); x = p.x; z = p.z; }
    if (kerbs) for (let t = s.from; t < s.to - .5; t += step) { const l = Math.min(step, s.to - t); p = s.at(t + l / 2, s.half + .1); b.add('kerb', p.x, p.z, p.yaw, l / step); }
    // The gutter keeps the rain: longer and shorter pools of it.
    for (let t = s.from + b.rand(0, 12); t < s.to;) { const l = b.rand(4, 18); p = s.at(t, s.half - .5); x = p.x; z = p.z; p = s.at(Math.min(s.to, t + l), s.half - .5); b.strip('wet', x, z, p.x, p.z, b.rand(.8, 1.7), b.rand(.6, 1), .8); t += l + b.rand(4, 22); }
    if (!lamp) return;
    // Lamps stand on one side after the other: this side's are half a step off those across the street.
    const off = first ?? (s.id === 'n' || s.id === 'w' ? every * .25 : every * .75);
    for (let t = off, i = 0; t < BLOCK; t += every, i++) {
      if (t < s.from + .5 || t > s.to - .5) continue;
      p = s.at(t, s.half + .45); x = p.x; z = p.z; const yaw = p.yaw, a = lean(b, x, z) * .22, [tx, tz] = a ? tilt(b, x, z, yaw, a) : [0, 0], r = b.rnd();
      b.add(lamp, x, z, yaw, 1, 0, tx, tz); if (r < dead) continue;
      p = s.at(t, s.half - .75); const id = `s${b.bx}:${b.bz}${s.id}${i}`;
      b.lamp(p.x, 6, p.z, color, 1.2, { id, group: 'street', reach, power, live: r > 1 - live ? 1 : 0 });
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
    b.add(id, x, z, yaw, 1, 0, tx, tz); b.add(`${id}_in_${v || b.pick(H.variants)}`, x, z, yaw);
    H.doors.forEach((d, i) => {
      const q = at(d.x, d.z), open = d.open ?? 1.9, stands = b.rnd();
      // (a door nobody shut stands open from the start: its leaf turned, and no door of the rules)
      if (stands > shut) b.add(d.leaf || 'leaf_house', q[0], q[1], yaw + (d.yaw || 0) - open * b.rand(.55, 1)); else b.door(`${key}/${i}`, d.leaf || 'leaf_house', q[0], q[1], yaw + (d.yaw || 0));
    });
    if (burns) {
      H.lamps.forEach((l, i) => { const q = at(l.x, l.z); b.lamp(q[0], l.y ?? 2.1, q[1], l.color || [1, .66, .3], l.size ?? .5, { id: key, group: 'house', reach: l.reach ?? 11, power: l.power ?? .8, ...(i ? {} : { house: [b.x0 + x, b.z0 + z, yaw, H.w / 2, H.d / 2] }) }); });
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
  return Object.assign(P, { sides, pave, row, put, lean, toFold, tilt });
});
