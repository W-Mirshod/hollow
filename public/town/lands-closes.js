// The Folded Town's closes: how the suburb is set out. A block has houses behind front gardens along two streets, fewer along the
// other two, back gardens with fences behind them, and in the middle either a close of its own (a lane, a turning circle, five
// houses round it) or a green between the garden fences. One of nine compositions (COMPOSE below) says which, and what one
// walks up to there. Everything is low and far apart: over a suburb one sees the sky. Plans and gardens: parts-closes.js.
//
// A house stands in a cell: the house (w), and on its right a gap for the drive. In a cell x runs to the right as seen from the
// street, z = 0 is the house's middle and +z the street. The same cell() serves the streets and the close: both hand it a place.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-closes.js'), require('./street.js'), require('./clutter.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, HALF = PI / 2, { BLOCK } = P, { FRONT } = P.CLOSES, YARD = 9.1, ROW = FRONT + 8.4 + YARD, LANE = 2.7, EDGE = 5.4, RING = 7.5, SODIUM = [1, .52, .14], WARM = [1, .64, .3], CYAN = [.42, .72, 1], MOST = 392, ROOM = 262;
  const lives = s => !!s.kind && s.kind !== 'rail' && s.kind !== 'motorway';
  const KINDS = {
    semi: { ids: ['clos_semi', 'clos_semi_b', 'clos_semi_c'], w: 13.2, W: 18.2, d: 8.4, gates: [-5.05, 5.05], fronts: ['clos_front_b', 'clos_front_a'], two: true },
    pair: { ids: ['clos_pair', 'clos_pair_b'], w: 13.2, W: 18.2, d: 8.4, gates: [-5.05, 5.05], fronts: ['clos_front_a', 'clos_front_b'], two: true },
    bung: { ids: ['clos_bung', 'clos_bung_b', 'clos_bung_c'], w: 10.4, W: 14.7, d: 8.6, gates: [0], fronts: ['clos_front_c'], rear: 'park_fence_long' },
    link: { ids: ['clos_link', 'clos_link_b'], w: 10, W: 10.2, d: 8.4, gates: [1.6], fronts: ['clos_front_d'], off: -1.5, port: true },
    villa: { ids: ['clos_villa', 'clos_villa_b'], w: 11.2, W: 18.2, d: 9.6, gates: [.3], fronts: null }
  };
  const PLOTS = ['clos_plot_a', 'clos_plot_b', 'clos_plot_a', 'clos_plot_c'], SMALL = ['car_small_a', 'car_small_c', 'car_saloon_b', 'car_estate_a', 'car_saloon_c'], SHOPS = [['high_small', 'high_chip', 'high_smoke'], ['high_small_b', 'high_par', 'high_smoke'], ['high_chip', 'high_small', 'high_par_b']];

  // The block's tools, counting: what must be there (houses, lanes, the scene) comes first, gardens and litter get what is left.
  const spent = { things: 0, lamps: 0, scene: 0, glow: 0 };                    // (scene, glow: things and lamps a composition still wants to lay out)
  function counting(t) { spent.things = spent.lamps = 0; return Object.freeze({ ...t, add(...a) { spent.things++; t.add(...a); }, put(...a) { const done = t.put(...a); if (done) spent.things++; return done; }, lamp(...a) { spent.lamps++; t.lamp(...a); } }); }

  /* ---------------------------------------------------------------- lamps */
  // A cast-iron lamp in the close, or a dead one.
  function lamp(b, x, z, yaw, id, burns, power = 1) {
    if (!b.free(x, z, .15, .1)) return; const L = P.LAMPS.lamp_old; b.add('lamp_old', x, z, yaw); b.reserve(x, z, .3); if (!burns) return;
    b.lamp(x, L.y, z, SODIUM, L.size, { id, group: 'street', reach: L.reach, power: L.power * power, live: b.rnd() < .15 ? 1 : 0 }); b.whileLit(id, 'lamp_old_glow', x, z, yaw);
  }
  // Lights a house that stands there dark: with its own windows, or another glow (the drawn curtains); only: how many of its lamps.
  function light(b, h, { glow = `${h.id}_lit_a`, power = 1, only = 3, live = 0, color = WARM } = {}) {
    if (h.lit) return; h.lit = true; const H = P.HOUSES.get(h.id);
    H.lamps.slice(0, only).forEach((l, i) => { const q = h.at(l.x, l.z); b.lamp(q[0], l.y ?? 2.1, q[1], color, .5, { id: h.key, group: 'house', reach: l.reach ?? 11, power: (l.power ?? .8) * power, live, ...(i ? {} : { house: [b.x0 + h.x, b.z0 + h.z, h.yaw, H.w / 2, H.d / 2] }) }); }); b.whileLit(h.key, glow, h.x, h.z, h.yaw);
  }

  /* ---------------------------------------------------------------- one house with its ground */
  // Does the line d run through the line e, away from the ends of both? ([x, z, x1, z1], 9 m long)
  let fences = [];
  const through = (d, e) => { const ax = d[2] - d[0], az = d[3] - d[1], bx = e[2] - e[0], bz = e[3] - e[1], k = ax * bz - az * bx; if (Math.abs(k) < 8) return false; const x = e[0] - d[0], z = e[1] - d[1], t = (x * bz - z * bx) / k, u = (x * az - z * ax) / k; return t > .07 && t < .93 && u > .07 && u < .93; };
  // At the cell's middle (x, z), looking along yaw. o: { id, lit, shut, front: false for none, plots: names for behind it, last (a
  // fence on its right as well), wide (the cell's width), quiet (no car, no garage), rear: false (nothing behind it) }
  function cell(b, kind, x, z, yaw, o = {}) {
    const K = KINDS[kind], W = o.wide || K.W, c = Math.cos(yaw), n = Math.sin(yaw), at = (u, v) => [x + u * c + v * n, z + v * c - u * n], hx = -W / 2 + K.w / 2 + .1, Z = K.d / 2, gap = W - K.w - .2, dx = K.port ? hx + 3.5 : W / 2 - gap / 2;
    for (const [u, v] of [[-W / 2 + 2, Z + 3.6], [W / 2 - 2, Z + 3.6], [hx, Z + 3.6]]) { const q = at(u, v); if (!b.free(q[0], q[1], .5, .1)) return null; }
    const p = at(hx + (K.off || 0), 0), h = P.put(b, o.id || b.pick(K.ids), p[0], p[1], yaw, { lit: spent.lamps > 28 - spent.glow ? 0 : o.lit ?? .4, shut: o.shut ?? .35 }); if (!h) return null;
    const lay = (ch, u0, v0, u1, v1, half, v, soft = .4) => { const a = at(u0, v0), e = at(u1, v1); b.strip(ch, a[0], a[1], e[0], e[1], half, v, soft); }, free = (u, v, r) => { const q = at(u, v); return b.free(q[0], q[1], r, .1); }, add = (name, u, v, turn = 0) => { const q = at(u, v); b.add(name, q[0], q[1], yaw + turn); }, keep = (u, v, r) => { const q = at(u, v); b.reserve(q[0], q[1], r); }, put = (name, u, v, turn = 0, s = 1) => { const q = at(u, v); return b.put(name, q[0], q[1], yaw + turn, s); };
    Object.assign(h, { kind, cell: at, hx, Z, gates: K.gates.map(g => hx + (K.off || 0) + g), turn: yaw });
    // no grass in the parlour; lawns before and behind; the drive and the paths are bare
    lay('grass', hx - K.w / 2 + Z, 0, hx + K.w / 2 - Z, 0, Z + .2, 0, .5); lay('mud', hx - 3, -Z - 4.5, hx + 3, -Z - 4.5, 4, .45, 1); for (const g of h.gates) lay('grass', g, Z, g, Z + FRONT + .6, .62, 0, .25);
    // the front garden: one rich part; the villa's is a hedge taller than a man, two yews and gravel
    if (o.front !== false) {
      if (K.fronts) { add(o.front || K.fronts[b.rnd() < .7 ? 0 : K.fronts.length - 1], hx + (K.off || 0), Z + FRONT / 2); keep(hx, Z + 3, 2.4); }
      else { lay('gravel', .3 + hx, Z, .3 + hx, Z + FRONT + .4, 1, 1, .3); for (let i = 0; i < 7; i++) { const u = -W / 2 + 1.3 + i * 2.55; if (Math.abs(u - hx - .3) > 1.7) add('hedge', u, Z + FRONT - .5); } for (const u of [hx - 4.4, hx + 5.4]) put('tree_yew', u, Z + 2.9, u, .8); put('bush_a', hx + 2.6, Z + 2.2, 1, .8); }
    }
    // the drive: a garage with its door stuck, or a car nobody has unpacked
    if (gap > 3.2 || K.port) {
      lay('yard', dx, K.port ? -1.5 : -.5, dx, Z + FRONT + .5, 1.25, 1, .35); lay('grass', dx, -2.4, dx, Z + FRONT + .5, 1.2, 0, .35); const r = b.rnd(); h.drive = dx;
      if (!o.quiet && !K.port && r < .62 && free(dx, -2.6, 1.2)) { add('clos_garage', dx, -2.7); keep(dx, -2.7, 2.2); if (r < .1 && spent.lamps < 44) { const q = at(dx, -3.2), id = h.key + '/g'; b.lamp(q[0], 1.95, q[1], WARM, .3, { id, group: 'house', reach: 9, power: .7, live: .4 }); b.whileLit(id, 'clos_garage_glow', ...at(dx, -2.7), yaw); if (b.rnd() < .5) b.loot(b.pick(['ammo', 'cells']), ...at(dx, -2.2)); } }
      if (!o.quiet && b.rnd() < .36) { const v = K.port ? .9 : 3.6, name = b.pick(SMALL); if (free(dx, v, .9)) { const q = at(dx, v); P.car(b, name, q[0], q[1], yaw + (b.rnd() < .5 ? 0 : PI) + b.rand(-.05, .05), {}); keep(dx, v, 1.7); if (/small_c|saloon_b/.test(name)) put('stuff_suitcase', dx + 1.25, v - 1.6, 1.1); } }
    }
    if (o.rear === false) return h;
    // behind it: fences, lawns, somebody's shed (fewer when the block is full: nobody sees into those from the street)
    if (spent.things > ROOM - 70 - spent.scene && b.rnd() < .55) o = { ...o, bare: true };
    const back = -Z - YARD, plot = u => { const name = Array.isArray(o.plots) ? b.pick(o.plots) : o.plots || b.pick(PLOTS); if (free(u, -Z - 4.6, 2)) { add(name, u, -Z - 4.5); keep(u, -Z - 4.5, 2.4); } };
    const rear = K.W > 11 ? W / 4 : W / 2 - 4.55;      // (a narrow cell has one length of fence, and it ends at the corner, not in the next garden or on the railway)
    // (two rows' gardens meet at the corners of a block: a fence that would run through one that stands there already is left out)
    const fence = (name, u, v, turn) => { const q = at(u, v), c = Math.cos(yaw + turn) * 4.5, n = -Math.sin(yaw + turn) * 4.5, e = [q[0] - c, q[1] - n, q[0] + c, q[1] + n]; if (fences.some(d => through(d, e))) return; fences.push(e); add(name, u, v, turn); };
    if (free(rear, back, .2)) fence(K.rear || 'clos_fence', rear, back, 0); if (K.W > 11 && free(-W / 4, back, .2)) fence(K.rear || 'clos_fence', -W / 4, back, PI); if (free(-W / 2, back + 4.5, .1)) fence('clos_fence', -W / 2, back + YARD / 2, HALF); if (o.last && free(W / 2, back + 4.5, .1)) fence('clos_fence', W / 2, back + YARD / 2, HALF);
    if (K.two && !o.bare && b.rnd() < .75) add('clos_fence', hx, back + YARD / 2, -HALF);
    if (!o.bare) { if (K.two) { plot(hx - 3.9); if (b.rnd() < .7) plot(hx + 4.0); } else if (b.rnd() < .8) plot(hx); }
    const r = b.rnd(); if (gap > 3.2 && !o.bare) { if (r < .3) put('terr_shed', dx, back + 1.6, b.rand(-.06, .06)); else if (r < .42) put('park_glass', dx, back + 2.4); else if (r < .6) put(b.pick(['tree_bare_a', 'tree_bare_b']), dx, back + 2.6, r * 50, .8); else if (r < .7) put('park_compost', dx, back + 1.2); }
    return h;
  }

  /* ---------------------------------------------------------------- a street's side */
  // Where the cells of a side stand: from..to without the holes [{ t, w }], as many as fit, each a little wider than it must be.
  function cells(kind, from, to, holes = []) {
    const K = KINDS[kind], out = [], parts = []; let a = from; for (const q of holes.slice().sort((m, n) => m.t - n.t)) { parts.push([a, q.t - q.w / 2]); a = q.t + q.w / 2; } parts.push([a, to]);
    for (const [s, e] of parts) { const m = Math.floor((e - s) / K.W); if (m < 1) continue; const wide = Math.min(K.W * 1.06, (e - s) / m), t0 = (s + e) / 2 - wide * m / 2; for (let i = 0; i < m; i++) out.push({ t: t0 + (i + .5) * wide, wide, first: i === 0, last: i === m - 1 }); } return out;
  }
  // Houses along a side, from its cells. o: as cell(), and skins: which of the kind's stand here, skip: the chance of an empty plot
  function row(b, s, kind, list, o) {
    const K = KINDS[kind], out = [], same = ['', '']; for (const q of list) {
      if (spent.things > ROOM - spent.scene) break; const p = s.at(q.t, s.edge + FRONT + K.d / 2), x = p.x, z = p.z, yaw = p.yaw; if (o.skip && b.rnd() < o.skip) { b.put(b.pick(['tree_plane_a', 'tree_bare_b', 'tree_willow']), x, z, b.rand(0, 6), .9); b.grave(x + 2, z + 2); continue; }
      // (which end of the row is the cell's right depends on the side: x runs against t on two of them)
      let id = o.skins ? b.pick(o.skins) : undefined; if (id && id === same[0] && id === same[1]) id = K.ids[(K.ids.indexOf(id) + 1) % K.ids.length]; same.unshift(id);      // (never three alike side by side)
      const h = cell(b, kind, x, z, yaw, { ...o, id, wide: q.wide, last: (s.id === 'n' || s.id === 'e' ? q.first : q.last) }); if (h) { h.side = s; h.t = q.t; out.push(h); }
    } return out;
  }

  /* ---------------------------------------------------------------- the block's middle */
  // A frame along the lane that leaves side s at t: at(u, v): u to the right of who looks out to the street, v metres into the block.
  function frame(s, t) { const p = s.at(t, 0), x = p.x, z = p.z, yaw = p.yaw, c = Math.cos(yaw), n = Math.sin(yaw); return { x, z, yaw, at: (u, v) => [x + u * c - v * n, z - u * n - v * c], along: s.along === 'x' ? c : -n }; }
  const stripe = (b, L, ch, u0, v0, u1, v1, half, v, soft = .4, set) => { const a = L.at(u0, v0), e = L.at(u1, v1); b.strip(ch, a[0], a[1], e[0], e[1], half, v, soft, set); };
  // A footpath: gravel trodden into the clay, the grass closing in on it.
  const path = (b, L, u0, v0, u1, v1, half = .8) => { stripe(b, L, 'grass', u0, v0, u1, v1, half * .7, .12, .8); stripe(b, L, 'mud', u0, v0, u1, v1, half * .8, .8, .7); stripe(b, L, 'gravel', u0, v0, u1, v1, half * .6, .62, .9); };
  // The lane, its verges and pavements, the turning circle and the houses round it. -> { L, inside: houses, end: the one at its head, C: v of the circle }
  function close(b, S, m, far, C) {
    const L = frame(S, m), v0 = S.edge + ROW + .7, V = v0 + 30.4, yaw = L.yaw, id = `c${b.bx}:${b.bz}`, inside = [], O = { quiet: C.quiet, shut: C.shut };
    stripe(b, L, 'pave', 0, S.half + .3, 0, S.edge + .8, LANE + .2, 0, .2, true); for (const e of [-1, 1]) { stripe(b, L, 'pave', e * 4.6, S.edge, e * 4.6, V - 8, .85, 1, .3); stripe(b, L, 'grass', e * 4.6, S.edge, e * 4.6, V - 8, .8, 0, .3); }
    const q = L.at(0, V); b.paint('pave', q[0], q[1], 9.6, 1, .5); b.paint('grass', q[0], q[1], 9.6, 0, .4); b.paint('pave', q[0], q[1], RING + .4, 0, .1, true); b.paint('asphalt', q[0], q[1], RING + .5, 1, .1);      /* (sharp: flags showed on the wrong side of the kerb) */ stripe(b, L, 'asphalt', 0, S.half - 1.5, 0, V, LANE + .1, 1, .3); stripe(b, L, 'grass', 0, S.half, 0, V, LANE + .1, 0, .2); b.paint('wet', q[0], q[1], 5.5, .9, 1.4); stripe(b, L, 'wet', 1.6, S.edge + 5, 1.9, V - 12, .9, .8, 1);
    // (its kerbs end where a place of the story has been built over it, like the flats)
    if (b.free(q[0], q[1], 7, -99)) b.add('clos_ring', q[0], q[1], yaw); for (const e of [-1, 1]) for (let v = S.edge + .3; v < V - 9; v += 16) { const a = L.at(e * (LANE + .1), Math.min(v + 8, V - 7.1 - 8)); if (b.free(a[0], a[1], 4, -99)) b.add('kerb_long', a[0], a[1], yaw - e * HALF); }
    // Two to a side, one at its head. Those by the circle stand further back.
    const K = KINDS[C.kind], twice = K.W > 12, sides = [[v0 + K.W / 2, 0], [V + .4 + (twice ? 0 : 4), 4.1]]; if (!twice) sides.splice(1, 0, [v0 + K.W * 1.5 + .2, 0]);
    const one = (kind, u, v, turn, o) => { const p = L.at(u, v), h = cell(b, kind, p[0], p[1], yaw + turn, { lit: C.inner, last: true, ...O, ...o }); if (h) inside.push(h); return h; };
    const end = far - V > 26 ? one(C.end || 'villa', C.end && C.end !== 'villa' ? 0 : 1.5, V + 9.9 + FRONT + 4.6, 0, { front: C.garden, lit: C.head ?? .7, id: C.endId }) : null;
    for (const e of [1, -1]) for (const [v, back] of sides) one(C.kind, e * (EDGE + back + FRONT + K.d / 2), v, -e * HALF, { id: C.skins && b.pick(C.skins), rear: back ? undefined : undefined });
    // lamps along it; the last one stands by the circle
    [[1, S.edge + 9], [-1, v0 + 12], [1, V - 10.5]].forEach(([e, v], i) => { const a = L.at(e * 3.4, v); lamp(b, a[0], a[1], yaw - e * HALF, id + i, b.rnd() < C.lamps); });
    return { L, V, inside, end, v0 };
  }
  // A green between the fences, x0..x1 by z0..z1: rough grass, a path across it, trees at its edges.
  function green(b, k) {
    const { x0, x1, z0, z1, L, m, S } = k, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; for (const c of ['pave', 'yard']) b.paint(c, cx, cz, 30, 0, .3, true); b.paint('grass', cx, cz, Math.min(x1 - x0, z1 - z0) / 2, .95, .3); if (L) { path(b, L, 0, S.edge, 0, k.far, .9); lamp(b, ...L.at(1.6, S.edge + ROW + 3), L.yaw - HALF, `g${b.bx}:${b.bz}`, b.rnd() < .7); lamp(b, ...L.at(-1.6, k.far - 6), L.yaw + HALF, `h${b.bx}:${b.bz}`, b.rnd() < .5); }
    for (let i = 0; i < 12; i++) { const e = i % 4, t = b.rand(.08, .92), d = b.rand(2.4, 6), x = e === 0 ? x0 + d : e === 1 ? x1 - d : x0 + (x1 - x0) * t, z = e === 2 ? z0 + d : e === 3 ? z1 - d : z0 + (z1 - z0) * t; b.put(i < 4 ? b.pick(['tree_plane_a', 'tree_bare_b', 'tree_willow', 'tree_poplar']) : b.pick(['bush_a', 'bush_b', 'hedge_wild', 'weeds']), x, z, b.rand(0, 6), b.rand(.85, 1.15)); } return { cx, cz };
  }

  /* ---------------------------------------------------------------- compositions */
  // Each: { weight, green (no close, open ground), kind and end: which houses stand round the circle, lamps: how many of its street
  // lamps burn, lit: how many houses in the rows, inner: round the circle, scene(k) }. k: b, L (the close's frame), V (where along
  // it the circle's middle is), inside, end, rows, houses (all of them), cx, cz of a green.
  const COMPOSE = {
    // Lamps burn behind every curtain of the close, and every curtain is drawn. But one.
    curtains: { weight: 1.2, glow: 5, kind: 'bung', end: 'bung', quiet: true, lamps: .5, lit: .3, inner: 0, head: 0, shut: 1, scene({ b, inside, end, L, V }) {
      const open = end || inside[inside.length - 1]; for (const h of inside) if (h === open) light(b, h, { glow: 'clos_bung_lit_a', power: 1.5, only: 1 }); else light(b, h, { glow: 'clos_bung_drawn', power: .3, only: 1, color: [1, .5, .2] }); if (!open) return;
      const q = open.at(-1.6, open.Z + 8.6); b.grave(q[0], q[1]); if (b.chance(.5)) b.loot('med', ...open.at(-4.2, .4)); const c = L.at(0, V); b.add('clos_island', c[0], c[1], L.yaw); b.reserve(c[0], c[1], 2.7);
    } },
    // All front doors stand open. From each a line of shoes goes to the turning circle, and there they stop.
    shoes: { weight: 1.2, cost: 40, kind: 'pair', quiet: true, lamps: .7, lit: .3, inner: .35, shut: 0, scene({ b, inside, L, V }) {
      const c = L.at(0, V); b.paint('mud', c[0], c[1], 1.7, .8, .5); b.add('clos_pit', c[0], c[1], L.yaw + .1); b.reserve(c[0], c[1], 1.6);
      for (const h of inside) h.gates.forEach((g, i) => { if (h.kind === 'pair' && i && h !== inside[1] && b.rnd() < .35) return; const a = h.cell(g, h.Z + .9), m = h.cell(g, h.Z + FRONT + 1.6), to = [c[0] + (m[0] - c[0]) * .16, c[1] + (m[1] - c[1]) * .16]; b.add('clos_shoes', (a[0] + m[0]) / 2, (a[1] + m[1]) / 2, Math.atan2(m[0] - a[0], m[1] - a[1])); const l = Math.hypot(to[0] - m[0], to[1] - m[1]), n = Math.min(4, Math.round(l / 4.9)); for (let j = 0; j < n; j++) { const t = (j + .5) / n; b.add('clos_shoes', m[0] + (to[0] - m[0]) * t, m[1] + (to[1] - m[1]) * t, Math.atan2(to[0] - m[0], to[1] - m[1]) + b.rand(-.05, .05)); } });
      lamp(b, ...L.at(-3.2, V + 3.4), L.yaw, `pit${b.bx}:${b.bz}`, true, 1.3); b.grave(...L.at(3, V - 3)); if (b.chance(.5)) b.loot('ammo', ...L.at(-1.6, V + 1.2));
    } },
    // A dark close, and at its head the big house with a light in every window. The table is laid for eight.
    laid: { weight: 1.3, cost: 6, kind: 'semi', end: 'villa', endId: 'clos_villa', lamps: 0, lit: .25, inner: 0, head: 0, shut: .15, scene({ b, end, L, V }) {
      if (!end) return; light(b, end, { power: 1.35 }); const d = end.at(.3, end.Z + 1.9); b.lamp(d[0], 2.2, d[1], WARM, .4, { id: end.key, group: 'house', reach: 12, power: .9 }); const q = L.at(0, V - 1); P.car(b, 'car_saloon_a', q[0], q[1], L.yaw + 2.2, {}); b.reserve(q[0], q[1], 2.2);
      b.grave(...end.at(2.2, end.Z + 4)); b.grave(...L.at(-4, V + 3)); if (b.chance(.6)) b.loot(b.pick(['ammo', 'med']), ...end.at(1.75, .3));
    } },
    // The van came, and three men, and by noon half of it was in.
    van: { weight: 1, cost: 14, kind: 'semi', end: 'pair', lamps: .7, lit: .4, inner: .35, head: 0, shut: .1, scene({ b, end, L, V }) {
      const c = L.at(1.2, V + .4), id = `van${b.bx}:${b.bz}`, yaw = L.yaw + .12, at = (u, v) => [c[0] + u * Math.cos(yaw) + v * Math.sin(yaw), c[1] + v * Math.cos(yaw) - u * Math.sin(yaw)]; b.add('clos_van', c[0], c[1], yaw); for (const v of [-2.4, 0, 2.4]) b.reserve(...at(0, v), 1.3); b.lamp(...[at(0, -1.2)[0], 2.6, at(0, -1.2)[1]], WARM, .35, { id, group: 'house', reach: 12, power: 1.1, live: .3 }); b.whileLit(id, 'clos_van_glow', c[0], c[1], yaw);
      const r = L.at(-3.6, V + 5.4); b.add('terr_removal', r[0], r[1], L.yaw + .3); b.reserve(r[0], r[1], 2.2); for (const [n, u, v, t] of [['stuff_piano', 4.2, 6.4, .5], ['stuff_mattress', 3.6, 3.4, 1.2], ['stuff_suitcase', -1.2, 7.4, .3], ['terr_chair', .9, 8.1, 2.8]]) { const q = L.at(u, V + v); b.put(n, q[0], q[1], L.yaw + t); }
      if (end) { light(b, end, { power: 1.2 }); b.grave(...end.at(-1, end.Z + 7.4)); } b.grave(...L.at(-5, V - 2)); if (b.chance(.6)) b.loot(b.pick(['cells', 'ammo']), ...at(.4, -1.8));
    } },
    // They carried every set in the close out on this lawn. Some are still on. One armchair.
    tellies: { weight: 1.2, cost: 26, glow: 6, kind: 'semi', end: 'bung', garden: false, lamps: .25, lit: .3, inner: .12, head: 0, shut: .5, scene({ b, end, L, V }) {
      const o = end ? end.at(-1.4, end.Z + 3.4) : L.at(0, V + 12), yaw = L.yaw, at = (u, v) => [o[0] + u * Math.cos(yaw) + v * Math.sin(yaw), o[1] + v * Math.cos(yaw) - u * Math.sin(yaw)], seat = at(0, 2.6); let on = 0; b.paint('grass', o[0], o[1], 6, .5, .5); b.paint('wet', o[0], o[1], 4.5, .6, 1);
      // three rows of them on an arc, all looking at the chair
      [[2.6, 5, .50], [3.9, 7, .38], [5.2, 7, .33]].forEach(([r, n, da], j) => { for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * da + b.rand(-.05, .05), R = r + b.rand(-.2, .2), p = at(Math.sin(a) * R, 2.6 - Math.cos(a) * R * .92); if (!b.free(p[0], p[1], .2, .1)) continue; const lit = b.rnd() < .6 && on < 11; b.add(lit ? 'stuff_tv_on' : 'stuff_tv', p[0], p[1], Math.atan2(seat[0] - p[0], seat[1] - p[1]) + b.rand(-.12, .12)); b.reserve(p[0], p[1], .4); if (lit && on++ % 2 === 0) { const f = .5 / R, x = p[0] + (seat[0] - p[0]) * f, z = p[1] + (seat[1] - p[1]) * f; b.lamp(x, .85, z, CYAN, .55, { id: `tv${b.bx}:${b.bz}:${on}`, group: 'house', reach: 10, power: 1.5, live: 1 }); } } });
      b.add('stuff_armchair', seat[0], seat[1], yaw + PI); b.reserve(seat[0], seat[1], .8); b.grave(...at(2.4, 4.6)); b.grave(...at(-3.4, 4)); if (b.chance(.6)) b.loot('cells', ...at(1.1, 3));
    } },
    // At every gate a chair, and every chair looks at the street. The seats are dry.
    chairs: { weight: 1.2, cost: 40, kind: 'semi', end: 'pair', quiet: true, lamps: .5, lit: .14, inner: 0, head: 0, shut: .3, scene({ b, houses, inside, L, V }) {
      for (const h of houses) for (const g of h.gates) { if (spent.things > ROOM + 34) return; const q = h.cell(g + (g > 0 ? -1.05 : 1.05), h.Z + FRONT + .55); if (!b.free(q[0], q[1], .1, -9)) continue; b.add('terr_chair', q[0], q[1], h.yaw + b.rand(-.06, .06)); }
      // (and one in the middle of the circle, that looks back at them)
      const c = L.at(0, V); b.add('terr_chair', c[0], c[1], L.yaw + PI); b.reserve(c[0], c[1], .8); lamp(b, ...L.at(2.4, V + 2.2), L.yaw, `sit${b.bx}:${b.bz}`, true, 1.2); b.grave(...L.at(-3, V - 1)); b.grave(...L.at(2, V + 5)); if (b.chance(.4)) b.loot('med', ...inside[0] ? inside[0].at(1, 1) : c);
    } },
    // A garden party on the green behind the fences: tables, bunting, a trifle. It has rained on it since.
    party: { weight: 1.2, green: true, lamps: .5, lit: .45, scene({ b, cx, cz, turn }) {
      const c = Math.cos(turn), s = Math.sin(turn), at = (u, v) => [cx + u * c + v * s, cz + v * c - u * s]; b.paint('grass', cx, cz, 9, .35, .5); b.paint('mud', cx, cz, 8, .6, .6);
      for (const [u, v, t] of [[-3.1, -1.9, .03], [2.6, -2.1, -.04], [-2.9, 3.1, PI], [2.9, 3.0, PI + .05]]) { const q = at(u, v); b.add('terr_party', q[0], q[1], turn + t); b.reserve(q[0], q[1], 2.2); }
      for (const [u, v] of [[-4.7, -5], [4.7, -5], [-4.7, 6], [4.7, 6]]) { const q = at(u, v); b.add('pole_wire', q[0], q[1], turn, .5); b.reserve(q[0], q[1], .2); } for (const v of [-5, 6]) { const q = at(0, v); b.add('terr_bunting', q[0], q[1], turn, 1, 3.5); } for (const u of [-4.7, 4.7]) { const q = at(u, .5); b.add('terr_bunting', q[0], q[1], turn + HALF, 1, 3.5); }
      const l = at(0, .5); b.lamp(l[0], 2.9, l[1], WARM, .5, { id: `party${b.bx}:${b.bz}`, group: 'house', reach: 14, power: 1.1, live: .4 }); for (const [n, u, v, t] of [['stuff_piano', -7.4, 0, HALF], ['stuff_table', 7.2, 1, HALF], ['stuff_chair_down', 5.8, -5.6, 1], ['terr_chair', .2, 8.4, PI], ['park_swings', 13, -9, .4], ['park_glass', -15, 12, .2]]) { const q = at(u, v); b.put(n, q[0], q[1], turn + t); }
      b.grave(...at(0, .4)); b.grave(...at(-7, 6)); b.grave(...at(7, -6)); if (b.chance(.5)) b.loot('med', ...at(0, 5.4));
    } },
    // A heap of household things as high as a man, lit this evening. Whoever lit it lives in the caravan, and has a light on.
    heap: { weight: 1, green: true, lamps: .4, lit: .3, scene({ b, cx, cz, turn, side }) {
      const c = Math.cos(turn), s = Math.sin(turn), at = (u, v) => [cx + u * c + v * s, cz + v * c - u * s], id = `heap${b.bx}:${b.bz}`; b.paint('grass', cx, cz, 5, .1, .5); b.paint('mud', cx, cz, 5.5, .95, .5); b.add('park_bonfire', cx, cz, turn); b.reserve(cx, cz, 2.2); b.whileLit(id, 'park_bonfire_glow', cx, cz, turn); b.lamp(cx, .9, cz, [1, .42, .12], .7, { id, group: 'house', reach: 15, power: 1.5, live: 1 });
      for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + .3, q = at(Math.sin(a) * 4.3, Math.cos(a) * 4.3); b.add(i === 4 ? 'stuff_chair_down' : 'terr_chair', q[0], q[1], turn + a + PI + b.rand(-.1, .1)); b.reserve(q[0], q[1], .3); }
      const v = at(10.5 * side, -4), k = `van${b.bx}:${b.bz}`; if (b.free(v[0], v[1], 1.5)) { b.add('caravan', v[0], v[1], turn + 1.9 * side); b.reserve(v[0], v[1], 2.4); b.lamp(v[0], 1.7, v[1], WARM, .35, { id: k, group: 'house', reach: 9, power: .8, live: .2 }); } for (const [n, u, w, t] of [['stuff_wardrobe', -5.6, -3.2, .8], ['stuff_sofa', -6.4, 2.6, HALF], ['stuff_crates', 8.4, -7, .3], ['park_guy', 5.6, 4.6, -2.2], ['stuff_bath', 9, 2, 1]]) { const q = at(u, w); b.put(n, q[0], q[1], turn + t); }
      b.grave(...at(3, 6.5)); b.grave(...at(-8, -5)); b.grave(...at(7.2 * side, -1)); if (b.chance(.6)) b.loot(b.pick(['ammo', 'med']), ...at(8 * side, -2.2));
    } },
    // Every lawn behind these houses has been cut open, two metres by one, and on the green they had begun to do it in rows. A lantern stands by the ninth.
    lawns: { weight: 1, green: true, plots: 'clos_plot_c', lamps: .4, lit: .35, scene({ b, cx, cz, turn }) {
      const c = Math.cos(turn), s = Math.sin(turn), at = (u, v) => [cx + u * c + v * s, cz + v * c - u * s]; for (let i = 0; i < 9; i++) { const q = at((i % 3 - 1) * 7 + b.rand(-.2, .2), (Math.floor(i / 3) - 1) * 7.6); if (!b.free(q[0], q[1], 1)) continue; b.add('clos_plot_c', q[0], q[1], turn); b.reserve(q[0], q[1], 2.4); b.grave(q[0] + 2, q[1] - 2.6); }
      const q = at(7.5, 7.7), id = `dig${b.bx}:${b.bz}`; b.add('park_spade', q[0] + .4, q[1], turn); b.add('park_lantern', q[0] - .5, q[1] + .3, 0); b.lamp(q[0] - .5, .5, q[1] + .3, WARM, .5, { id, group: 'house', reach: 15, power: 2.2, live: .5 }); b.whileLit(id, 'park_lantern_glow', q[0] - .5, q[1] + .3, 0); b.paint('grass', q[0], q[1], 1.3, .2, .3); if (b.chance(.5)) b.loot('cells', q[0], q[1] + 1.4);
    } }
  };
  const NAMES = Object.keys(COMPOSE), TOTAL = NAMES.reduce((n, k) => n + COMPOSE[k].weight, 0);

  /* ---------------------------------------------------------------- one block */
  function make(tools) {
    fences = []; const b = counting(tools), sides = P.sides(b), live = sides.map(lives), open = live.filter(Boolean).length; let r = b.rnd() * TOTAL, name = NAMES[0]; for (const k of NAMES) { r -= COMPOSE[k].weight; if (r <= 0) { name = k; break; } }
    const wanted = P.CLOSES_SHOW; if (wanted) name = typeof wanted === 'string' ? wanted : wanted[`${b.bx},${b.bz}`] || name; if (!open && !COMPOSE[name].green) name = b.pick(['party', 'heap', 'lawns']); const C = COMPOSE[name]; spent.scene = C.cost || 0; spent.glow = C.glow || 0;
    // The side the lane leaves by (a quiet one if there is one), the one across from it, and the two between.
    const quiet = [0, 1, 2, 3].filter(i => live[i] && sides[i].kind !== 'main'), si = quiet.length ? b.pick(quiet) : live.indexOf(true), i0 = si < 0 ? 0 : si, S = sides[i0], F = sides[(i0 + 2) % 4], A = sides[(i0 + 1) % 4], B = sides[(i0 + 3) % 4], onS = lives(S), onF = lives(F);
    const loose = !lives(A) ? A : !lives(B) ? B : b.rnd() < .6 ? b.rnd() < .5 ? A : B : null, m = 64 + (loose ? b.rand(4, 8) * ((loose === A) === (i0 < 2) ? 1 : -1) : b.rand(-.6, .6)), L = onS ? frame(S, m) : null, kind = b.pick(['semi', 'semi', 'pair', 'bung']), other = !C.green && C.kind !== kind ? C.kind : b.pick(kind === 'bung' ? ['semi', 'link', 'pair'] : ['bung', 'bung', 'link']), skins = k => { const l = KINDS[k].ids, i = Math.floor(b.rnd() * l.length); return [l[i], l[i], l[(i + 1) % l.length]]; }, sk = skins(kind), so = skins(other), lit = C.lit * b.pick([.5, 1, 1.1, 1.3]);
    // How far a frame along S reaches to the back fences of the row across from it.
    const deep = s => lives(s) ? s.edge + ROW + .6 : 3, line = s => { const p = s.at(64, deep(s)); return s.along === 'x' ? p.z : p.x; }, far = Math.abs(line(F) - line(S)) + deep(S);
    // the rows: S with the lane's mouth in it, F with the footpath's; a parade of shops takes a corner of F now and then
    const walk = C.green ? 0 : -11.4, tF = L ? m + walk * L.along : 64, plan = [], shops = onF && (F.kind === 'main' || b.rnd() < .16) ? parade(b, F) : null, o = { lit, shut: C.shut, plots: C.plots, quiet: C.quiet && name === 'chairs' };
    if (onS) plan.push([S, kind, cells(kind, S.from + 1.4, S.to - 1.4, [{ t: m, w: C.green ? 4 : 2 * EDGE + 1 }]), sk]); if (onF) plan.push([F, kind, cells(kind, F.from + (shops && !shops.end ? shops.w + 2 : 1.4), F.to - (shops && shops.end ? shops.w + 2 : 1.4), L ? [{ t: tF, w: 3.4 }] : []), sk]);
    // The other two: one has houses between the ends of those rows, the other often only grass, trees and the substation.
    for (const s of [A, B]) if (lives(s) && s !== loose) plan.push([s, other, cells(other, Math.max(Math.min(line(S), line(F)) + .6, s.from), Math.min(Math.max(line(S), line(F)) - .6, s.to)), so]);
    // The middle first: what stands there is what one came for.
    const k = { b, S, L, m, far, rows: [], houses: [], inside: [], end: null, side: 1, turn: L ? L.yaw : 0 };
    if (C.green) { const lx = s => line(s), xs = [S, F, A, B].filter(s => s.along === 'z').map(lx), zs = [S, F, A, B].filter(s => s.along === 'x').map(lx); Object.assign(k, { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }); Object.assign(k, green(b, k)); const c = middle(b, k); k.cx = c[0]; k.cz = c[1]; } else Object.assign(k, close(b, S, m, far, { ...C, skins: C.kind === kind ? sk : undefined }));
    if (C.green) C.scene(k);
    for (const [s, kd, list, ids] of plan) { const hs = row(b, s, kd, list, { ...o, skins: ids, skip: s === S && C.green ? .12 : 0 }); k.rows.push([s, hs, list]); k.houses.push(...hs); } k.houses.push(...k.inside); if (!C.green) C.scene(k);
    if (!C.green && onF && L) { path(b, L, walk, k.V + 8, walk, far + ROW - 1); const g = L.at(walk - .62, far + ROW - 1.4); b.add('clos_gate', g[0], g[1], L.yaw - 1.9); for (const u of [-2.1, 2.1]) b.put('hedge', ...L.at(walk + u, far + ROW - 1.4), L.yaw); for (const v of [k.V + 16, far - 4]) b.grave(...L.at(walk, v)); }
    // pavements, with a dropped kerb before every drive and two before the lane
    for (const s of sides) { if (s.kind === 'rail') { P.rail(b, s); continue; } if (s.kind === 'motorway') { P.motorway(b, s); continue; } if (!s.kind) { border(b, s); continue; } const rw = k.rows.find(q => q[0] === s), court = !rw && b.rnd() < .6 ? b.rand(46, 82) : null, drops = rw ? rw[1].filter(h => h.drive !== undefined).map(h => { const q = h.cell(h.drive, 0); return tOf(s, q); }) : []; if (s === S) { const free = drops.filter(t => Math.abs(t - m) > 5.6); drops.length = 0; drops.push(...free); if (!C.green) drops.push(m - 1.81, m + 1.81); } P.pave(b, s, { drops: court !== null ? [court] : drops.length ? drops : null, ...(C.lamps ? {} : { dead: .4 }) }); if (!rw) verge(b, s, court); }
    // graves on lawns and paths, a find in the odd front garden, and what the street has lying about
    for (const h of k.houses) { if (b.rnd() < .5) b.grave(...h.cell(h.hx + b.rand(-2, 2), h.Z + FRONT + 1)); if (b.rnd() < .35) b.grave(...h.cell(h.hx, -h.Z - YARD + 1.2)); if (h.lit && b.rnd() < .05) b.loot(b.pick(['ammo', 'med', 'cells']), ...h.at(1.6, .8)); }
    for (const [s, hs] of k.rows) { const room = MOST + 8 - spent.things; if (room > 24) P.clutter(b, s, { doors: hs, many: Math.min(.6, room / 60) }); if (room > 40 && spent.lamps < 44) P.parked(b, s, { chance: .22 }); }
    // and what grew where the council never built (not on the footpath)
    const foot = L && C.green ? 0 : L && onF ? walk : null, p0 = L && L.at(0, 0), p1 = L && L.at(1, 0); if (spent.things < MOST - 30) P.copse(b, { most: Math.min(9, Math.floor((MOST - spent.things) / 7)), off: (x, z) => foot !== null && Math.abs((x - p0[0]) * (p1[0] - p0[0]) + (z - p0[1]) * (p1[1] - p0[1]) - foot) < 5 });
  }
  // Where along a side a point lies.
  const tOf = (s, q) => s.along === 'x' ? q[0] : q[1];
  // The middle of a green, moved off whatever stands there already.
  function middle(b, k) {
    // (beside the path, on its wider side)
    if (k.L) { const w = [1, -1].map(e => { const q = k.L.at(e * 9, 60); return Math.min(q[0] - k.x0, k.x1 - q[0], q[1] - k.z0, k.z1 - q[1]); }), q = k.L.at((k.side = w[0] > w[1] ? 1 : -1) * 12, k.far / 2 + 5); k.cx = q[0]; k.cz = q[1]; }
    for (const [u, v] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8], [12, 12], [-12, -12], [12, -12], [-12, 12]]) if (b.free(k.cx + u, k.cz + v, 6.5, .2)) return [k.cx + u, k.cz + v]; return [k.cx, k.cz];
  }
  // Three shops at the end of a side, flush with the pavement: { w, end }.
  function parade(b, s) {
    const ids = b.pick(SHOPS), end = b.rnd() < .5, w = ids.reduce((n, id) => n + P.HOUSES.get(id).w, 0), lit = Math.floor(b.rnd() * 3); let t = end ? s.to - w - .6 : s.from + .6, n = 0; ids.forEach((id, i) => { const H = P.HOUSES.get(id), p = s.at(t + H.w / 2, s.edge + H.d / 2 + .1); if (P.put(b, id, p.x, p.z, p.yaw, { lit: i === lit ? .8 : .1, shut: .5 })) n++; t += H.w; }); return n ? { w: w + 1, end } : null;
  }
  // A side without houses: a wide verge, plane trees, a rail of hedge before the back gardens, the substation behind its gate.
  function verge(b, s, court) {
    if (spent.things > MOST - 12) return; const lo = Math.max(s.from, 34), hi = Math.min(s.to, 94); let p;
    // (a court of garages the council built for people without a drive, numbered once; one stands open and lit)
    if (court !== null && spent.things < MOST - 40) { const n = 5, lit = Math.floor(b.rnd() * 9), a = s.at(court - 8, s.edge + 8.5), x = a.x, z = a.z, e = s.at(court + 8, s.edge + 8.5); b.strip('yard', x, z, e.x, e.z, 3.2, 1, .4); b.strip('grass', x, z, e.x, e.z, 3, .1, .5); b.strip('wet', x, z, e.x, e.z, 1.4, .8, 1); p = s.at(court, s.edge - .5); const x1 = p.x, z1 = p.z; p = s.at(court, s.edge + 8); b.strip('yard', x1, z1, p.x, p.z, 1.9, 1, .3); b.strip('grass', x1, z1, p.x, p.z, 1.8, 0, .3);
      for (let i = 0; i < n; i++) { p = s.at(court + (i - 2) * 3.3, s.edge + 14.6); const gx = p.x, gz = p.z, yaw = p.yaw; if (!b.free(gx, gz, 1.7, .1)) continue; b.add('clos_garage', gx, gz, yaw); if (i === lit) { const id = `gc${b.bx}:${b.bz}`; b.lamp(gx, 1.95, gz, WARM, .3, { id, group: 'house', reach: 9, power: .8, live: .5 }); b.whileLit(id, 'clos_garage_glow', gx, gz, yaw); b.loot(b.pick(['ammo', 'cells']), gx - Math.sin(yaw) * .8, gz - Math.cos(yaw) * .8); } } for (const u of [-5, 0, 5]) { p = s.at(court + u, s.edge + 14.6); b.reserve(p.x, p.z, 2.8); } p = s.at(court + 3, s.edge + 9); b.grave(p.x, p.z); }
    p = s.at(court === null ? b.rand(lo + 4, hi - 4) : court + (court > 64 ? -17 : 17), s.edge + 4.2); if (b.free(p.x, p.z, 2.6)) { b.add('clos_sub', p.x, p.z, p.yaw); b.reserve(p.x, p.z, 3.2); b.paint('gravel', p.x, p.z, 4, .8, .5); }
    for (let t = s.from + 8; t < s.to - 6; t += b.rand(11, 17)) { p = s.at(t, s.edge + b.rand(2.4, 3.4)); b.put(b.pick(['tree_plane_a', 'tree_plane_b', 'tree_bare_b', 'bush_a', 'leaves']), p.x, p.z, t, b.rand(.85, 1.1)); }
    for (let i = 0; i < 3; i++) { p = s.at(b.rand(lo, hi), s.edge + b.rand(6, 11)); b.grave(p.x, p.z); } p = s.at(b.rand(lo, hi), s.edge + 1); b.put('bench', p.x, p.z, p.yaw);
  }
  // A border without a street: the neighbours' fence, a board or two out of it.
  function border(b, s) { if (s.id === 's' || s.id === 'e') return; for (let t = Math.max(4.55, s.from + 5); t < s.to - 4.6; t += 9.1) { if (b.rnd() < .2) continue; const p = s.at(t, .2);      /* (from the pavement of the street it comes to, not over it) */ if (b.free(p.x, p.z, .8, -9)) b.add('clos_fence', p.x, p.z, p.yaw); } }

  P.land('closes', { name: 'The Closes', ground: { grass: .8, mud: .22, wet: .3, yard: 0, gravel: 0 }, make });
  P.CLOSE_NAMES = Object.freeze(NAMES);
  return P;
});
