// The Folded Town: the works. How halls are put together out of their bays, and how a block of 128 m is laid out: walls with
// their gates along the streets, one of ten compositions (YARDS below) behind them, and then whatever still fits (fill).
// Parts and their sizes: parts-works.js. Contracts: docs/TOWN.md.
//
// Which yard lies where, and which way it looks, is the same in every run (chimneys and gasholders are what one steers by);
// what stands in a hall, which lamps burn and what lies about is the run's own.
//
//   P.workHall(b, { kind: 'shed' | 'mill' | 'ware', x, z, yaw, n (bays, even), doors: [bays with a door in the front], inside:
//              [a length of 16 m each, or null], lit, tower: the bay it stands before, force }) -> { key, lit, at(u, v) } or null
//   P.ventsIn(block, out) -> [{ x, y, z, part, smoke }]   where the parts of a made block let off steam, in the world's metres
//   P.spot('steam', ...)   gratings in the streets of the works near the market
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-works.js'), require('./street.js'), require('./clutter.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { BLOCK, hash, WORKS } = P, { BAY, DEEP } = WORKS, PI = Math.PI, Q = PI / 2, HALF = DEEP / 2, SODIUM = [1, .52, .14], WARM = [1, .64, .28], EMBER = [1, .36, .1];
  const lives = s => !!s.kind && s.kind !== 'rail' && s.kind !== 'motorway';
  let things = 0, lamps = 0;                         // of the block at hand: it may hold 420 and 60

  /* ---------------------------------------------------------------- a hall */
  const LOW = { shed: 2.86, mill: 2.68, ware: 3.74 }, INSIDE = { shed: ['work_looms', 'work_forge', 'work_bottling', 'work_looms'], mill: ['work_looms', 'work_looms', 'work_racks'], ware: ['work_racks', 'work_racks', 'work_bottling'] };
  function hall(b, { kind, x, z, yaw, n = 4, doors = [1], inside = null, lit = false, tower = null, force = false, dead = .2, open = true }) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v) => [x + u * c + v * s, z + v * c - u * s], L = n * BAY / 2, add = (part, u, v, turn = 0, y = 0) => { const p = at(u, v); b.add(part, p[0], p[1], yaw + turn, 1, y); };
    if (!force) for (let u = -L; u <= L; u += BAY) for (const v of [-HALF + .2, 0, HALF - .2]) { const p = at(u, v); if (!b.free(p[0], p[1], .3, .2)) return null; }
    for (let u = -L + 4; u < L; u += BAY) { const p = at(u, 0); b.reserve(p[0], p[1], HALF + .4); } for (const u of [-L + 1.5, L - 1.5]) for (const v of [-HALF + 1.5, HALF - 1.5]) { const p = at(u, v); b.reserve(p[0], p[1], 2); }
    const key = `w${b.bx}:${b.bz}:${Math.round(x)}:${Math.round(z)}`, name = 'work_' + kind; { const p = at(-L, 0), q = at(L, 0); b.strip('grass', p[0], p[1], q[0], q[1], HALF + 1, 0, .4); b.strip('wet', p[0], p[1], q[0], q[1], HALF - .5, 0, .3, true); }
    for (let i = 0; i < n; i++) { const u = -L + 4 + i * BAY, d = doors.includes(i); add(d ? name + '_d' : name, u, 0); if (lit && b.rnd() < (kind === 'mill' ? .42 : .7)) { const p = at(u, 0); b.whileLit(key, name + '_lit', p[0], p[1], yaw); } if (d) { const p = at(u, HALF + 2.2); b.reserve(p[0], p[1], 2); } }
    if (tower !== null) { const u = -L + 4 + tower * BAY; add('work_mill_t', u, HALF + 3.2); const p = at(u, HALF + 3.4); b.reserve(p[0], p[1], 4.4); }
    for (const e of [-1, 1]) { add(name + '_e', e * L, 0, e * Q); const p = at(e * (L + 1.8), 0); b.reserve(p[0], p[1], 1.4); b.grave(p[0], p[1]); }
    const rooms = inside || Array.from({ length: n / 2 }, () => b.pick(INSIDE[kind])); let first = true;
    for (let i = 0; i < n / 2; i++) {
      const u = -L + 8 + i * 16, what = rooms[i % rooms.length]; if (what) add(what, u, 0); { const p = at(u + b.pick([-1, 1]) * 5, 4.7); b.grave(p[0], p[1]); }
      if (what === 'work_forge') { const id = key + 'f' + i, f = WORKS.WHERE.work_forge[0], p = at(u + f.x, f.z), q = at(u, 0); if (b.rnd() < .8) { b.whileLit(id, 'work_forge_lit', q[0], q[1], yaw); b.lamp(p[0], 1.2, p[1], EMBER, 0, { id, group: 'house', reach: 14, power: 3, live: 1 }); lamps++; } }
      if (what === 'work_slaughter') for (const v of [-2.2, 2.2]) for (const e of [-6, -2, 2, 6]) add('work_hooks', u + e, v, 0, 1.83);
      add('work_lamp', u, 0, 0, LOW[kind]); if (!lit || !first && b.rnd() < dead) continue;
      const p = at(u, 0); b.lamp(p[0], LOW[kind] + .06, p[1], WARM, .34, { id: key, group: 'house', reach: 19, power: kind === 'ware' ? 4.2 : 3.4, live: b.rnd() < .22 ? 1 : 0, ...(first ? { house: [b.x0 + x, b.z0 + z, yaw, L, HALF] } : {}) }); b.whileLit(key, 'work_lamp_lit', p[0], p[1], yaw, 1, LOW[kind]); lamps++; first = false;
    }
    if (open) for (const d of doors) { const u = -L + 4 + d * BAY, v = d === tower ? HALF + 6.4 : HALF, w = d === tower ? 2 : kind === 'ware' ? -2.1 : -1.9; bracket(b, ...at(u + w, v + .02), yaw, 3.45, key + 'd' + d, b.rnd() < (lit ? .8 : .3)); }
    return { key, kind, lit, x, z, yaw, L, n, at };
  }
  // A lamp on a wall: x, z on its face, yaw the way out of it.
  function bracket(b, x, z, yaw, y, id, burns) { b.add('lamp_wall', x, z, yaw, 1, y); if (!burns || lamps > 44) return; lamps++; b.lamp(x + Math.sin(yaw) * .42, y + .36, z + Math.cos(yaw) * .42, SODIUM, .7, { id, group: 'street', reach: 13, power: .8, live: b.rnd() < .2 ? 1 : 0 }); b.whileLit(id, 'lamp_wall_glow', x, z, yaw, 1, y); }

  /* ---------------------------------------------------------------- the ground within the walls, turned so that its gate looks to +v */
  function frame(b, sides, front, flip) {
    const inner = i => { const s = sides[i], e = s.kind ? s.edge + (lives(s) ? .9 : 3) : 1.2; let m = null; for (const t of [6, 35, 64, 93, 122]) { const p = s.at(t, e), v = s.along === 'x' ? p.z : p.x; m = m === null ? v : i === 0 || i === 3 ? Math.max(m, v) : Math.min(m, v); } return m; };
    const z0 = inner(0), x1 = inner(1), z1 = inner(2), x0 = inner(3), yaw = [PI, Q, 0, -Q][front], c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = front % 2 ? z1 - z0 : x1 - x0, D = front % 2 ? x1 - x0 : z1 - z0;
    const at = (u, v) => { u *= flip; return [cx + u * c + v * s, cz + v * c - u * s]; }, turned = t => yaw + t * flip, halls = [], full = [], mark = (u, v, turn, hx, hz) => { const c2 = Math.abs(Math.cos(turn)), s2 = Math.abs(Math.sin(turn)); full.push([u - hx * c2 - hz * s2, v - hx * s2 - hz * c2, u + hx * c2 + hz * s2, v + hx * s2 + hz * c2]); };
    const near = P.LANDMARKS.filter(m => Math.abs(m.x - b.x0 - 64) < 72 + m.r && Math.abs(m.z - b.z0 - 64) < 72 + m.r), clear = (x, z, r) => { for (const m of near) if (Math.hypot(m.x - b.x0 - x, m.z - b.z0 - z) < m.r + r) return false; return true; };
    const k = {
      b, W, D, U: W / 2, V: D / 2, front, sides, halls, full, mark, back: (x, z) => { x -= cx; z -= cz; return [(x * c - z * s) * flip, x * s + z * c]; }, near, at, clear, x0, x1, z0, z1,
      hall(kind, u, v, turn, n, o = {}) { const p = at(u, v), d = (o.doors || [1]).map(i => flip > 0 ? i : n - 1 - i), h = hall(b, { kind, x: p[0], z: p[1], yaw: turned(turn), n, ...o, doors: d, ...(o.tower !== undefined ? { tower: flip > 0 ? o.tower : n - 1 - o.tower } : {}) }); if (!h) return null; halls.push(h); const L = n * BAY / 2, cu = Math.cos(turn), su = Math.sin(turn), spot = (a, e, r) => mark(u + a * cu + e * su, v - a * su + e * cu, 0, r, r); mark(u, v, turn, L + .6, HALF + .6); for (const i of o.doors || [1]) spot(-L + 4 + i * BAY, HALF + 3, 2.6); for (const e of [-1, 1]) spot(e * (L + 2.2), 0, 1.6); if (o.tower !== undefined) spot(-L + 4 + o.tower * BAY, HALF + 4, 5); return h; },
      set(part, u, v, turn = 0, s2 = 1, y = 0, tx = 0, tz = 0) { const p = at(u, v), q = P.PARTS.get(part); if (!clear(p[0], p[1], Math.max(.5, q.reach * .7))) return false; b.add(part, p[0], p[1], turned(turn), s2, y, tx, tz); if (y < 1) mark(u, v, turn, q.size[0] / 2 * s2, q.size[2] / 2 * s2); if (part === 'work_boiler') { const C = Math.cos(turned(turn)), S = Math.sin(turned(turn)), f = WORKS.WHERE.work_boiler[0]; b.lamp(p[0] + f.x * C + f.z * S, f.y, p[1] + f.z * C - f.x * S, EMBER, 0, { id: `f${b.bx}:${b.bz}:${Math.round(p[0])}`, group: 'house', reach: 11, power: 2.4, live: 1 }); lamps++; } if (q.reach && y < 1) b.reserve(p[0], p[1], q.reach * s2); return true; },
      put(part, u, v, turn = 0, s2 = 1) { const p = at(u, v); return b.put(part, p[0], p[1], turned(turn), s2); },
      house(id, u, v, turn, how) { const p = at(u, v), z = P.PARTS.get(id).size; mark(u, v, turn, z[0] / 2 + 1.5, z[2] / 2 + 1.8); return P.put(b, id, p[0], p[1], turned(turn), how); },
      paint(ch, u, v, r, a = 1, soft = .5, set) { const p = at(u, v); b.paint(ch, p[0], p[1], r, a, soft, set); }, strip(ch, u0, v0, u1, v1, half, a = 1, soft = .5, set) { const p = at(u0, v0), q = at(u1, v1); b.strip(ch, p[0], p[1], q[0], q[1], half, a, soft, set); },
      grave(u, v) { const p = at(u, v); b.grave(p[0], p[1]); }, loot(u, v, kind = b.pick(['ammo', 'ammo', 'med', 'cells'])) { const p = at(u, v); b.loot(kind, p[0], p[1]); },
      // a lamp on a post: turn: the way its arm reaches
      lamp(u, v, turn = 0, { burns = true, part = 'lamp_steel', live = null, power = 1 } = {}) { const p = at(u, v), y = turned(turn), L = P.LAMPS[part], id = `y${b.bx}:${b.bz}:${Math.round(p[0])}:${Math.round(p[1])}`; if (!clear(p[0], p[1], .5)) return; mark(u, v, 0, .4, .4); b.add(part, p[0], p[1], y); b.reserve(p[0], p[1], .4); if (!burns || lamps > 48) return; lamps++; b.lamp(p[0] + Math.sin(y) * L.out, L.y, p[1] + Math.cos(y) * L.out, SODIUM, L.size, { id, group: 'street', reach: L.reach, power: L.power * power, live: live ?? (b.rnd() < .15 ? 1 : 0) }); b.whileLit(id, part + '_glow', p[0], p[1], y); }
    };
    return k;
  }
  // The even number of bays that fits into `room` metres, at most `most`.
  const fit = (room, most) => Math.max(2, Math.min(most, Math.floor(room / BAY / 2) * 2));

  /* ---------------------------------------------------------------- walls and gates */
  // Along a side, but not where a hall stands on the line itself; `gates`: their middles.
  // Walls meet at a corner without running past each other: a run ends at the outer face of the next side's wall (streets bend,
  // so s.from and s.to are out by a foot).
  function enclose(b, k, s, gates, sides) {
    const gaps = gates.map(t => [t - 4.1, t + 4.1]), d = s.edge + .35;
    for (const h of k.halls) { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => h.at(a * (h.L + .2), e * HALF)), t = c.map(p => s.along === 'x' ? p[0] : p[1]), mid = s.at((Math.min(...t) + Math.max(...t)) / 2, d), v = s.along === 'x' ? mid.z : mid.x, near = Math.min(...c.map(p => Math.abs((s.along === 'x' ? p[1] : p[0]) - v))); if (near < 2.6) gaps.push([Math.min(...t) + .1, Math.max(...t) - .1]); }
    for (const m of k.near) for (let t = 0; t <= BLOCK; t += 4) { const p = s.at(t, d); if (Math.hypot(m.x - b.x0 - p.x, m.z - b.z0 - p.z) < m.r + 1.5) gaps.push([t - 2.1, t + 2.1]); }
    const across = s.along === 'x' ? 'z' : 'x', reach = (o, t, r) => { if (!lives(o)) return t + r; const p = s.at(t, d), off = p[s.along] - t, v = p[across]; return o.at(v, o.edge + .215)[s.along] - off; };
    gaps.sort((a, c) => a[0] - c[0]); const from = reach(sides[s.along === 'x' ? 3 : 0], s.from, .2), end = reach(sides[s.along === 'x' ? 1 : 2], s.to, -.2), runs = []; let t = from; for (const [a, c] of gaps) { if (a > t) runs.push([t, Math.min(a, end)]); t = Math.max(t, c); } if (t < end) runs.push([t, end]);
    // (where two pieces lie over each other the second one stands a finger's breadth back, or their bricks flicker; under the Fold's paper there is no wall)
    const lay = (part, t0, y = 0) => { const p = s.at(t0, d + y * 2); if (P.foldDepth(b.x0 + p.x, b.z0 + p.z) > 0) b.add(part, p.x, p.z, p.yaw, 1, y); };
    for (const [a, c] of runs) { const l = c - a; if (l < .5) continue; if (l < 8) { const n = Math.ceil(l / 2.4); for (let i = 0; i < n; i++) lay(b.rnd() < .12 ? 'wall_high_b' : 'wall_high', l < 2.4 ? (a < from + .1 ? a + 1.2 : c > end - .1 ? c - 1.2 : (a + c) / 2) : a + 1.2 + (l - 2.4) * (n > 1 ? i / (n - 1) : 0), i % 2 * .006); continue; } let u = a; for (; c - u >= 8; u += 8) lay('work_wall', u + 4); if (c - u > .3) lay('work_wall', c - 4, .008); }
    for (const g of gates) { const p = s.at(g, d + .05), x = p.x, z = p.z; b.add('work_gate', x, z, p.yaw); b.reserve(x, z, 4.6); const q = s.at(g, s.edge + 9); b.strip('yard', x, z, q.x, q.z, 4, 1, .5); b.strip('grass', x, z, q.x, q.z, 4, 0, .5); b.grave(q.x, q.z); }
  }

  /* ---------------------------------------------------------------- what lies about in a yard */
  const HEAP = ['pallet', 'drum', 'drum_b', 'box_wood', 'pallet', 'stuff_crates', 'drum', 'stuff_tyre', 'rubble_s', 'weeds', 'bin_bags', 'stuff_barrel'];
  function strew(k, n, list = HEAP) { const { b } = k; for (let i = 0; i < n && things < 285; i++) { const u = b.rand(-k.U + 3, k.U - 3), v = b.rand(-k.V + 3, k.V - 3), p = b.pick(list); if (!k.put(p, u, v, b.rnd() * 6.3)) continue; if (/drum|pallet|box/.test(p)) for (let j = 0; j < 2; j++) if (b.rnd() < .65) k.put(b.pick(['drum', 'pallet', 'drum_b', 'box_wood']), u + b.rand(-1.3, 1.3), v + b.rand(-1.3, 1.3), b.rnd() * 6.3); if (b.rnd() < .5) k.paint('wet', u, v, b.rand(1.6, 3.4), b.rand(.7, 1), .7); } }
  // Pools, wheel ruts full of rain, oil; bare ground everywhere, and what the weeds have taken back.
  function soak(k, n = 9, deep = 1) { const { b, U, V } = k; for (let i = 0; i < n; i++) { const u = b.rand(-U, U), v = b.rand(-V, V), a = b.rnd() * 3.2, l = b.rand(3, 13); k.strip('wet', u, v, u + Math.cos(a) * l, v + Math.sin(a) * l, b.rand(1, 3.2), b.rand(.6, 1) * deep, .85); } for (let i = 0; i < 5; i++) k.paint(b.pick(['mud', 'gravel', 'mud']), b.rand(-U, U), b.rand(-V, V), b.rand(4, 11), b.rand(.5, .9), .8); }
  function floor(k, ch, a = 1) { const { b } = k; for (let z = k.z0 + 8; z < k.z1 + 8; z += 16) b.strip(ch, k.x0 + 4, Math.min(z, k.z1 - 6), k.x1 - 4, Math.min(z, k.z1 - 6), 9.5, a, .35, ch !== 'grass' && a < .5 ? true : undefined); }
  // The gatehouse beside a gate at (u, v): its back to the wall.
  const porter = (k, u, lit = .75) => k.house('work_gatehouse', u, k.V - 3.6, 0, { lit, shut: .15, name: `gate${k.b.bx}:${k.b.bz}` });
  // The queue of bicycles nobody came back for.
  function bicycles(k, u, v, turn, n) { const { b } = k, c = Math.cos(turn), s = Math.sin(turn); for (let i = 0; i < n; i++) { if (b.rnd() < .2) continue; k.set('bicycle', u + i * .62 * c, v - i * .62 * s, turn + Q + b.rand(-.06, .06), 1, 0, b.rand(-.03, .06), 0); } }
  function lorry(k, u, v, turn, lights = false) { const p = k.at(u, v); if (!k.clear(p[0], p[1], 5)) return; for (const e of [-2.6, 0, 2.6]) { const q = k.at(u + Math.sin(turn) * e, v + Math.cos(turn) * e); if (!k.b.free(q[0], q[1], 1.1)) return; } for (const e of [-2.6, 0, 2.6]) { const q = k.at(u + Math.sin(turn) * e, v + Math.cos(turn) * e); k.b.reserve(q[0], q[1], 1.6); } k.mark(u, v, turn, 1.4, 4.2); const y = Math.atan2(k.at(Math.sin(turn), Math.cos(turn))[0] - k.at(0, 0)[0], k.at(Math.sin(turn), Math.cos(turn))[1] - k.at(0, 0)[1]); P.car(k.b, 'lorry', p[0], p[1], y, lights ? { lights: true } : {}); if (lights) lamps += 3; }
  function siding(k, u, v, turn, n) { for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * 16; k.set('work_siding', u + d * Math.cos(turn), v - d * Math.sin(turn), turn, 1, 0); }
    const wagon = ['rail_wagon', 'rail_van', 'rail_tank'].filter(p => P.PARTS.has(p)); if (wagon.length) for (const e of [-1, .1]) { const d = e * 8 + k.b.rand(-1, 1); const long = P.PARTS.get(wagon[0]).size, t = long[2] > long[0] ? Q : 0; k.set(k.b.pick(wagon), u + d * Math.cos(turn), v - d * Math.sin(turn), turn + t); } }

  /* ---------------------------------------------------------------- the ground that is left */
  // Works grow until nothing fits any more. A grid of 3 m cells with its sums tells at once where a rectangle is still free;
  // halls go along the walls with their doors to the middle, heavy things into the corners between what stands already.
  // Lanes stay open: 4.5 m between halls, 1.7 m round everything else.
  const C = 3, PAD = 3, MORE = {
    mill: { halls: [['shed', 6], ['shed', 4], ['ware', 2]], props: ['work_coal', 'work_tank', 'work_bricks', 'work_timber', 'work_scrap'] }, sheds: { halls: [['shed', 6], ['ware', 4], ['shed', 4]], props: ['work_tank', 'work_bricks', 'work_coal', 'work_timber'] },
    gas: { halls: [['shed', 4], ['shed', 4]], props: ['work_coal', 'work_tank', 'work_coal', 'work_scrap'] }, ware: { halls: [['ware', 6], ['ware', 4], ['shed', 4]], props: ['work_bricks', 'work_timber', 'work_tank'] },
    scrap: { halls: [['ware', 4]], props: ['work_scrap', 'work_scrap', 'work_tank'] }, timber: { halls: [['shed', 4], ['ware', 2]], props: ['work_timber', 'work_timber', 'work_bricks'] }, kiln: { halls: [['shed', 4], ['ware', 4], ['shed', 2]], props: ['work_bricks', 'work_bricks', 'work_coal', 'work_timber'] },
    depot: { halls: [['ware', 6], ['ware', 4]], props: ['work_tank', 'work_tank', 'work_scrap'] }, hooks: { halls: [['shed', 6], ['shed', 4], ['shed', 4]], props: ['work_tank', 'work_coal', 'work_bricks'] }
  };
  function fill(k, name, gates) {
    const { b, U, V } = k, plan = MORE[name]; if (!plan) return; const nu = Math.floor(U * 2 / C), nv = Math.floor(V * 2 / C), w = nu + 2 * PAD, h = nv + 2 * PAD, W1 = w + 1, cell = new Uint8Array(w * h), sum = new Int32Array(W1 * (h + 1)), iu = u => (u + U) / C + PAD, iv = v => (v + V) / C + PAD;
    const block = ([a, c, d, e]) => { const i0 = Math.max(0, Math.floor(iu(a))), i1 = Math.min(w, Math.ceil(iu(d))), j1 = Math.min(h, Math.ceil(iv(e))); for (let j = Math.max(0, Math.floor(iv(c))); j < j1; j++) cell.fill(1, j * w + i0, Math.max(j * w + i0, j * w + i1)); };
    let seen = -1; const refresh = () => { if (seen === k.full.length) return; for (seen = Math.max(0, seen); seen < k.full.length; seen++) block(k.full[seen]); for (let j = 0, c = 0; j < h; j++) for (let i = 0, row = 0, o = (j + 1) * W1 + 1; i < w; i++, o++) { row += cell[c++]; sum[o] = sum[o - W1] + row; } };
    for (const m of k.near) { const [u, v] = k.back(m.x - b.x0, m.z - b.z0); block([u - m.r - 1, v - m.r - 1, u + m.r + 1, v + m.r + 1]); } for (const [x, z] of gates) { const [u, v] = k.back(x, z); block([u - 6.5, v - 6.5, u + 6.5, v + 6.5]); }
    // the best free place for a by d metres with `lane` round it; near: 1 along the walls, 2 beside what stands, 3 in the middle
    const find = (a, d, lane, near) => {
      refresh(); const cw = Math.ceil(a / C), cd = Math.ceil(d / C), l = Math.ceil(lane / C), A = cw + 2 * l, D = (cd + 2 * l) * W1, A2 = A + 2, D2 = D + 2 * W1; let bi = -1, bj = 0, top = -1e9;
      for (let j = 0; j + cd <= nv; j++) for (let i = 0, o = (j + PAD - l) * W1 + PAD - l; i + cw <= nu; i++, o++) {
        if (sum[o + D + A] - sum[o + A] - sum[o + D] + sum[o]) continue; const e = Math.min(i, nu - i - cw), f = Math.min(j, nv - j - cd), m = e < f ? e : f; let t;
        if (near === 1) t = -m * 3 - (e + f - m) * .4; else { const q = o - W1 - 1; t = sum[q + D2 + A2] - sum[q + A2] - sum[q + D2] + sum[q] + (near === 3 ? Math.min(m, 9) * 1.2 : -Math.min(m, 5) * .8) + ((i * 7919 + j * 6151 + b.bx * 31 + b.bz * 17) % 13 + 13) % 13 * .3; }
        if (t > top) { top = t; bi = i; bj = j; }
      }
      return bi < 0 ? null : [(bi + cw / 2) * C - U, (bj + cd / 2) * C - V];
    };
    for (const [kind, most] of plan.halls) for (let n = most; n >= 2 && things < 245; n -= 2) {
      const a = find(n * BAY + 1, DEEP + 1, 4.5, 1), c = find(DEEP + 1, n * BAY + 1, 4.5, 1), over = p => p ? Math.min(U - Math.abs(p[0]), V - Math.abs(p[1])) : 99, across = c && (!a || over(c) < over(a)), p = across ? c : a; if (!p) continue;
      const turn = across ? (p[0] > 0 ? -Q : Q) : p[1] > 0 ? PI : 0, i = b.rnd() * n | 0; if (k.hall(kind, p[0], p[1], turn, n, { doors: n > 2 ? [i, (i + n / 2) % n] : [i], lit: lamps < 34 && b.rnd() < .45 })) { k.loot(p[0], p[1]); break; }
    }
    // walls within the walls, eight metres a piece, a way left in each run
    for (let i = 0; i < 3 && name !== 'timber' && name !== 'scrap' && things < 235; i++) { const turn = b.rnd() < .5, p = find(turn ? 1 : 24, turn ? 24 : 1, 2.6, 3); if (!p) break; const way = b.rnd() * 3 | 0; for (let j = 0; j < 3; j++) { const d = (j - 1) * 8 + (j < way ? -1.2 : j > way ? 1.2 : 0); if (j === way && b.rnd() < .8) continue; k.set('work_wall', p[0] + (turn ? 0 : d), p[1] + (turn ? d : 0), turn ? Q : 0); } k.mark(p[0], p[1], turn ? Q : 0, 12, .5); }
    for (let i = 0; i < 18 && things < 262; i++) {
      const part = i % 4 === 3 ? null : b.pick(plan.props), z = part ? P.PARTS.get(part).size : [5, 0, 3.4], turn = b.rnd() < .5, p = find(turn ? z[2] : z[0], turn ? z[0] : z[2], 1.7, 2); if (!p) continue; const g = k.at(p[0], p[1]); if (!b.free(g[0], g[1], .8)) { k.mark(p[0], p[1], 0, 1, 1); continue; }
      if (part) { k.set(part, p[0], p[1], (turn ? Q : 0) + b.rand(-.04, .04)); if (part === 'work_timber' && b.rnd() < .6) k.set(part, p[0], p[1], turn ? Q : 0, 1, 1.66); if (i % 3 === 0) k.grave(p[0] + 4, p[1] + 3); continue; }
      // a corner where things were put down: crates, drums, a pallet leaning on them
      k.mark(p[0], p[1], turn ? Q : 0, 2.5, 1.7); k.paint('wet', p[0], p[1], 3, .8, .7); for (const [u, v, list] of [[-1.6, -.5, ['stuff_crates', 'box_wood']], [0, -.6, ['drum', 'stuff_barrel']], [.8, -.5, ['drum_b', 'drum']], [1.8, .3, ['pallet', 'stuff_crates']], [-.5, .7, ['drum', 'pallet']]]) if (b.rnd() < .85) k.put(b.pick(list), p[0] + (turn ? v : u), p[1] + (turn ? u : v), b.rnd() * 6.3);
    }
  }

  /* ---------------------------------------------------------------- the yards */
  // Each: fn(k): k is the frame above; its gate stands in the wall at v = V, at u = what it returns (gate), the second one in
  // `also` ([side turned from the front: 1 | 2 | 3, metres along it from the middle]).
  const YARDS = {
    // The mill on the street, its tower and its door to the yard; boilers, chimney and coal behind it, sheds at the far end.
    mill(k) {
      const { b, U, V } = k, n = fit(U * 2 - 34, 6), u = -U + n * 4 + .6, burn = b.rnd() < .55 || `${b.bx},${b.bz}` in THERE; k.hall('mill', u, V - HALF - .4, PI, n, { doors: [1, n - 2], tower: n - 2, lit: burn, inside: ['work_looms', 'work_looms', b.pick(['work_racks', 'work_looms'])] });
      k.set('work_boiler', -U + 9, -2, Q); k.set('work_chimney', -U + 19, -11, .1); k.set('work_coal', -U + 8, -V + 24.5, Q); const m = fit(U * 2 - 30, 6); k.hall('shed', U - m * 4 - .6, -V + HALF + .6, 0, m, { doors: [0, m - 2], lit: b.rnd() < .5 });
      k.set('work_pipes', -U + 20, 6.6, Q); k.set('work_pipes', -U + 20, 16.2 > V - DEEP - 9 ? 6.6 : 22.8, Q); steam(k, -U + 6, -2); lampsAt(k, [[2, 4, PI], [U - 22, -V + 28, 0], [U - 3, 10, -Q]]); siding(k, 6, -V + 24, 0, 3); if (k.D > 90) k.set('work_hopper', 6, -8, 0); bicycles(k, U - 24, V - 1.9, 0, 11); porter(k, U - 8.5); lorry(k, U - 12, 4, PI + .2); k.loot(-U + 12, 2.5); return { gate: U - 17, also: [3, 6] };
    },
    // Two rows of saw-tooth sheds along a street of the works' own, pipes across it.
    sheds(k) {
      const { b, U, V } = k, n = fit(U * 2 - 14, 10), a = V - HALF - .4, c = a - DEEP - 13, shift = U - n * 4 - .6; k.hall('shed', -shift, a, PI, n, { doors: [1, n / 2, n - 2], lit: true, inside: ['work_forge', 'work_looms', 'work_looms', 'work_bottling', 'work_looms'] }); k.hall('shed', -shift, c, 0, n, { doors: [0, n / 2 - 1, n - 1], lit: b.rnd() < .35, inside: ['work_looms', 'work_bottling', 'work_racks', 'work_looms', 'work_forge'] });
      const y = (a + c) / 2; k.set('work_pipes', -shift - 12, y, Q, .82); k.set('work_pipes', -shift + 20, y, Q, .82); k.strip('gravel', -U, y, U, y, 5.4, .4, .4); siding(k, -shift, y - 1.8, 0, Math.floor(n / 2)); for (let i = 0; i < 5; i++) k.put(b.pick(['work_bricks', 'pallet', 'drum', 'stuff_crates']), b.rand(-U + 8, U - 8), y + b.pick([-5.2, 5.2]), b.rand(-.1, .1));
      const back = -V + (V + c - HALF) / 2 + 0; k.set('work_boiler', -U + 9.6, -V + 8.2, 0); k.set('work_chimney', -U + 21, -V + 6, 0); k.set('work_coal', -U + 29.5, -V + 5.6, 0); k.set('work_tank', 4, -V + 5, .02); k.set('work_scrap', U - 12, -V + 7, 1); steam(k, -U + 12, -V + 5.4); lampsAt(k, [[-6, back - 2, 0], [U - 5, back, -Q]]); lorry(k, 18, back - 1, Q + .1); k.loot(U - 8, y); return { gate: null, also: [1, y], third: [3, -y] };
    },
    // Two gasholders, one of them full. The pipes that go from one to the other, the tanks, the hut where it was all looked after.
    gas(k) {
      const { b, U, V } = k, f = b.rnd() < .5 ? 0 : -5.4; for (const [u, v, y] of [[-U + 17, V - 25, f], [-U + 26, -V + 17, -6.6]]) { if (!k.set('work_holder', u, v, .1)) continue; k.set('work_bell', u, v, .1, 1, y); k.paint('gravel', u, v, 21, .8, .3); k.paint('grass', u, v, 20, .2, .5); for (let i = 0; i < 3; i++) k.grave(u + 17.5 * Math.cos(i * 2.1), v + 17.5 * Math.sin(i * 2.1)); }
      k.set('work_tanks', U - 12, -V + 13, 0); k.set('work_boiler', U - 9.5, 2, Q); k.set('work_chimney', U - 10, -10.5, 0); steam(k, U - 9, 2); for (const [u, v, t] of [[-U + 41, 8, .0], [-U + 57.4, 8, .0], [-U + 24, -V + 41, Q]]) k.set('work_pipes', u, v, t); lampsAt(k, [[-U + 37, V - 18, -Q], [U - 27, -4, Q], [-U + 47, -V + 20, -Q]]); k.set('work_hopper', 6, -V + 7, 0); k.set('work_coal', 25, -V + 6, 0); porter(k, U - 9, .85); if (b.rnd() < .5) k.house('work_weigh', 3, V - 9, 0, { lit: .3 }); lorry(k, 14, 18, Q); k.loot(U - 11, 5); return { gate: U - 18, also: [1, -14] };
    },
    // Two warehouses, the docks, a lorry backed in with its lights on; the weighbridge by the gate.
    ware(k) {
      const { b, U, V } = k, n = fit(U * 2 - 26, 8), lit = b.rnd() < .7; k.hall('ware', U - n * 4 - .6, -V + HALF + .6, 0, n, { doors: [0, n - 2], lit, inside: ['work_racks'] }); const e = U - n * 4 - .6, y = -V + DEEP + .6; k.set('work_dock', e - 4 * (n - 6) + 2, y + 1.75, 0); lorry(k, e - 4 * (n - 6) + 2, y + 7.6, 0, true); lorry(k, e - 4 * (n - 6) - 3.4, y + 8.6, .06);
      const m = fit(k.D - 46, 4); k.hall('ware', -U + HALF + .6, V - m * 4 - 7, Q, m, { doors: [0, m - 1], lit: b.rnd() < .4, inside: ['work_racks', 'work_bottling', null] }); k.house('work_weigh', U - 21, V - 13.5, 0, { lit: .9, shut: .1 }); const w = k.at(U - 21.2, V - 9.4); b.reserve(w[0], w[1], 4); porter(k, U - 5, .5); lampsAt(k, [[U - 27, V - 24, 0], [-U + 26, 2, Q], [U - 3, -6, -Q]]); for (let i = 0; i < 9; i++) k.put(b.pick(['pallet', 'stuff_crates', 'work_bricks', 'box_wood', 'pallet']), b.rand(-10, U - 5), b.rand(-V + 30, 2), b.rnd() * 3); k.loot(e, -V + 10); return { gate: U - 13, also: [1, 12] };
    },
    // Cars, three deep, in lanes one can lose somebody in. The crane still holds one up.
    scrap(k) {
      const { b, U, V } = k, low = ['car_crushed', 'car_crushed', 'car_burnt'], top = ['car_crushed', 'car_burnt', 'car_crushed', 'car_saloon_b', 'car_small_b']; k.paint('mud', 0, 0, 44, .85, .3); k.paint('wet', -8, 4, 16, .9, .7);
      const X = 4, Y = -4; k.set('work_crane', X, Y, .5); { const u = X + Math.sin(.5) * 6, v = Y + Math.cos(.5) * 6; k.set('car_crushed', u, v, 1.1, 1, 3.95, .05, .09); k.paint('wet', u, v, 3, 1, .6); const p = k.at(u, v); b.reserve(p[0], p[1], 3); }
      k.hall('shed', -U + 28, V - HALF - .5, PI, 2, { doors: [0], lit: b.rnd() < .6, inside: ['work_forge'] }); k.house('work_weigh', U - 14, V - 11, PI, { lit: .85 }); lampsAt(k, [[X - 9, Y + 7, 2.4], [U - 32, V - 8, PI]]);
      for (let r = 0; r < 9; r++) for (let i = 0; i < 12; i++) { const v = -V + 8 + r * 11.4 + (i % 2) * .6, u = -U + 6 + i * 8.1 + (r % 2) * 3; if (u > U - 5 || v > V - 8 || Math.hypot(u - X, v - Y) < 11 || Math.abs(u - U + 25) < 6 && v > V - 30 || b.rnd() < .14 + .05 * Math.max(0, r - 3)) continue; const h = 1 + (b.rnd() * (r % 2 ? 2 : 2.9) | 0), t = Q + b.rand(-.13, .13), p = k.at(u, v); if (things > 185 || !b.free(p[0], p[1], 1.6)) continue; for (let j = 0; j < h; j++) k.set(j ? b.pick(top) : b.pick(low), u + (j ? b.rand(-.25, .25) : 0), v + (j ? b.rand(-.2, .2) : 0), t + (j ? b.rand(-.2, .2) : 0) + (b.rnd() < .5 ? PI : 0), 1, j * .84, j ? b.rand(-.05, .05) : 0, j ? b.rand(-.05, .05) : 0); if (i % 3 === 0) k.grave(u, v + 5); }
      strew(k, 6, ['stuff_tyre', 'rubble_s', 'stuff_tyre', 'stuff_washers', 'drum'].filter(p => P.PARTS.has(p))); k.loot(X - 4, Y - 2); return { gate: U - 25, also: [2, 9] };
    },
    // Stacks of sawn boards in streets of their own, the saw shed open at both ends.
    timber(k) {
      const { b, U, V } = k; k.hall('ware', -U + 16 + 1, V - HALF - .5, PI, 4, { doors: [1], lit: b.rnd() < .6, inside: [null, 'work_racks'] }); k.paint('mud', 0, -8, 40, .5, .4);
      for (let r = 0; r < 9; r++) for (let i = 0; i < 13; i++) { const u = -U + 7 + i * 6.9 + (i > 5 ? 5 : 0), v = -V + 7 + r * 9.6; if (u > U - 5 || v > V - 26 || things > 185 || b.rnd() < .13 + (r > 5 ? .2 : 0)) continue; const p = k.at(u, v); if (!b.free(p[0], p[1], 1.2)) continue; const h = 1 + (b.rnd() * 2.6 | 0); for (let j = 0; j < h && things < 320; j++) { k.set('work_timber', u + (j ? b.rand(-.1, .1) : 0), v, (b.rnd() < .5 ? PI : 0) + b.rand(-.03, .03), 1, j * 1.66); } if (b.rnd() < .5) k.set('work_timber', u + b.rand(-.2, .2), v + 1.55, b.rand(-.03, .03), 1, 0); if (i % 4 === 1) k.grave(u + 3.4, v + 4.4); }
      for (let i = 0; i < 9; i++) k.put('log', b.rand(4, U - 12), V - b.rand(9, 22), b.rand(-.2, .2), b.rand(1, 1.5)); porter(k, U - 7, .6); lampsAt(k, [[-U + 6 + 6.9 * 5.8, -V + 26, 0], [U - 4, -V + 30, -Q], [14, V - 27, PI]]); lorry(k, 12, V - 16, Q + .12); k.loot(-U + 24, V - 12); return { gate: U - 15, also: [2, -3] };
    },
    // Three beehive kilns, bricks in rows as they were drawn, the pit they were dug from.
    kiln(k) {
      const { b, U, V } = k; k.paint('mud', 0, 0, 46, .7, .3); k.paint('gravel', -10, 10, 26, .7, .5); for (const [i, u, v] of [[0, -U + 12, 8], [1, -U + 27, -4], [2, -U + 43, 8]]) { k.set('work_kiln', u, v, i * .5 - .5); if (i !== 1) k.grave(u, v + 8); else { const p = k.at(u, v), id = `k${b.bx}:${b.bz}`; if (k.clear(p[0], p[1], 6)) { b.lamp(p[0], 1.5, p[1], EMBER, 0, { id, group: 'house', reach: 12, power: 2.2, live: 1 }); lamps++; } } }
      k.set('work_chimney', -U + 27, -18, 0); k.hall('shed', U - 17, -V + HALF + .6, 0, 4, { doors: [1, 2], lit: b.rnd() < .5, inside: ['work_racks', 'work_forge'] }); for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) if (b.rnd() < .85) k.put('work_bricks', U - 41 + i * 5.2, 6 + r * 5.4, b.rand(-.05, .05)); k.set('work_coal', -U + 9, -V + 8, .1); k.set('work_coal', -U + 21, -V + 7, -.05); for (let i = 0; i < 5; i++) { k.paint('wet', -U + 34 + i * 3.4, -V + 14 + Math.sin(i) * 2, 6, 1, .4); k.put(b.pick(['reeds', 'weeds', 'bush_a']), -U + 30 + i * 5, -V + 7 + b.rand(0, 4), i); } porter(k, U - 8, .5); lampsAt(k, [[-U + 35, 16, PI], [U - 24, 0, 0]]); lorry(k, U - 30, V - 12, -Q); k.loot(-U + 28.5, -3); return { gate: U - 17, also: [3, 4] };
    },
    // Nothing: a yard for five hundred men, wet from wall to wall, one lamp, and under it a chair.
    empty(k) {
      const { b, U, V } = k; k.paint('wet', 0, 0, 60, .82, .15); for (let i = 0; i < 9; i++) k.strip('wet', b.rand(-U, U), b.rand(-V, V), b.rand(-U, U), b.rand(-V, V), b.rand(2, 5), 1, .8); k.lamp(-1.2, 0, Q, { part: 'lamp_tall', live: 0, power: 1.25 }); k.set('stuff_chair', 1.25, .15, .35); for (let a = 0; a < 10; a++) k.grave(Math.cos(a * .63) * (U - 5), Math.sin(a * .63) * (V - 5)); porter(k, U - 8, 0); if (b.rnd() < .4) k.loot(1.9, .9); for (const [u, v] of [[-U + 4, -V + 5], [U - 5, -V + 4], [-U + 5, V - 5]]) { k.put('drum', u, v, 0); k.put('weeds', u + 1.4, v + .4, 2); k.put('pallet', u + 2, v - .5, .3); } return { gate: U - 17, also: [2, 0], bare: true };
    },
    // Fuel: tanks behind their walls, a lit roof with three pumps, the ground black with it.
    depot(k) {
      const { b, U, V } = k; k.set('work_tanks', -U + 12, -V + 13, 0); k.set('work_tanks', -U + 34, -V + 13, 0); k.set('work_tanks', -U + 12, -V + 27, 0); for (let i = 0; i < 3; i++) k.set('work_tank', U - 9, -V + 7 + i * 5.4, 0); k.set('work_pumps', 6, 12, 0); { const p = k.at(6, 12), id = `pump${b.bx}:${b.bz}`; if (k.clear(p[0], p[1], 5)) for (const e of [-2.4, 2.4]) { const q = k.at(6 + e, 12); b.lamp(q[0], 4.1, q[1], [.8, 1, .8], .3, { id, group: 'street', reach: 14, power: 1.2, live: e > 0 ? 1 : 0 }); lamps++; } }
      k.set('work_pipes', -U + 48, -V + 18, Q); k.set('work_pipes', -U + 48, -V + 34.2, Q); k.set('work_pipes', -U + 39.6, -2, 0); k.paint('wet', 6, 12, 15, 1, .4); k.paint('wet', -6, -8, 13, 1, .5); k.strip('wet', 6, 12, U - 16, V, 4, 1, .5); lorry(k, 6.5, 17.6, Q, b.rnd() < .5); lorry(k, 20, -6, .1); k.hall('ware', -U + 17, V - HALF - .5, PI, 4, { doors: [1], lit: b.rnd() < .4, inside: ['work_racks', null] }); porter(k, U - 8, .8); lampsAt(k, [[-U + 24.5, -V + 32, 0], [U - 18, -14, 0]]); k.loot(4, 9.8); strew(k, 7, ['drum', 'drum_b', 'drum', 'stuff_tyre']); return { gate: U - 17, also: [1, -6] };
    },
    // The slaughterhouse: pens, the ramp of the dock, a hall of white tiles, and every hook empty.
    hooks(k) {
      const { b, U, V } = k, n = fit(U * 2 - 40, 6); k.hall('shed', -U + n * 4 + .6, -V + HALF + 6, 0, n, { doors: [1, n - 2], lit: b.rnd() < .8, dead: .35, inside: ['work_slaughter'] }); const y = -V + DEEP + 6; k.set('work_dock', -U + n * 4 - 8.4 + (n > 4 ? 8 : 0), y + 1.75, 0); lorry(k, -U + n * 4 - 8.4 + (n > 4 ? 8 : 0) + 5.3, y + 7.6, 0); k.set('work_boiler', U - 9, -V + 16, -Q); k.set('work_chimney', U - 10, -V + 28.5, 0); steam(k, U - 12, -V + 16);
      // the pens: rails in rows, gates left open, straw gone to mud
      k.paint('mud', -U + 22, V - 18, 22, 1, .3); k.paint('wet', -U + 20, V - 16, 10, .9, .7); for (let r = 0; r < 4; r++) for (let i = 0; i < 13; i++) if (i % 5 !== 2 && b.rnd() < .93) k.set('railing', -U + 5 + i * 2.42, V - 8 - r * 7.4, b.rand(-.02, .02)); for (const i of [0, 5, 10, 13]) for (let r = 0; r < 3; r++) for (let j = 0; j < 3; j++) if (j !== 1 || i % 13) k.set('railing', -U + 3.8 + i * 2.42, V - 9.2 - r * 7.4 - j * 2.42, Q + b.rand(-.02, .02));
      k.house('work_weigh', 10, V - 12, 0, { lit: .7 }); { const w = k.at(9.8, V - 8); b.reserve(w[0], w[1], 4); } porter(k, U - 8, .5); lampsAt(k, [[-U + 38, V - 20, -Q], [2, -4, 0], [U - 4, 6, -Q]]); for (let i = 0; i < 4; i++) k.grave(-U + 9 + i * 7, V - 12); k.loot(-U + 14, -V + 12); return { gate: U - 17, also: [3, 2] };
    }
  };
  // Gratings the works breathe through: over a boiler house's drain, at (u, v).
  function steam(k, u, v) { k.paint('wet', u, v, 6, .8, .7); }
  function lampsAt(k, list) { list.forEach(([u, v, t], i) => k.lamp(u, v, t, { burns: i === 0 || k.b.rnd() < .62 })); }

  /* ---------------------------------------------------------------- a block */
  const NAMES = Object.keys(YARDS), CYCLE = ['mill', 'ware', 'sheds', 'gas', 'timber', 'hooks', 'empty', 'mill', 'scrap', 'sheds', 'kiln', 'depot', 'ware'];
  // The quarters near the market, by hand: [yard, the side its gate looks to (0 north, 1 east, 2 south, 3 west), mirrored].
  const THERE = { '1,-2': ['mill', 2, 1], '2,-2': ['hooks', 2, 1], '3,-2': ['sheds', 2, -1], '1,-1': ['ware', 0, 1], '2,-1': ['depot', 0, -1],
    '-4,-5': ['kiln', 1, 1], '-3,-5': ['timber', 0, 1], '-4,-4': ['mill', 2, -1], '-3,-4': ['gas', 3, 1], '-4,-3': ['empty', 0, 1], '-3,-3': ['sheds', 1, 1],
    '2,-5': ['scrap', 2, 1], '3,-5': ['mill', 2, 1], '3,-6': ['ware', 2, 1], '1,-4': ['gas', 1, 1], '2,-4': ['empty', 3, 1], '3,-4': ['hooks', 0, 1], '4,-4': ['depot', 3, -1], '1,-3': ['timber', 1, 1], '2,-3': ['mill', 0, -1], '3,-3': ['gas', 0, -1], '4,-3': ['kiln', 3, 1] };
  function make(given) {
    things = 0; lamps = 0; const b = Object.freeze({ ...given, add(...a) { things++; given.add(...a); }, put(...a) { const d = given.put(...a); if (d) things++; return d; } });
    const sides = P.sides(b), live = sides.map(lives), key = b.bx + ',' + b.bz, r = hash(b.bx, b.bz, 871, 5);
    // which yard: neighbours never the same; its gate to a street that is there
    let [name, front, flip] = THERE[key] || [CYCLE[((b.bx * 3 + b.bz * 5 + Math.floor(hash(b.bx >> 1, b.bz >> 1, 873, 5) * 3)) % CYCLE.length + CYCLE.length) % CYCLE.length], Math.floor(r * 4), r * 4 % 1 < .5 ? 1 : -1]; for (let i = 0; i < 4 && !live[front]; i++) front = (front + 1) % 4;
    const k = frame(b, sides, front, flip); lamps = 4 * live.filter(Boolean).length; floor(k, 'yard', 1); floor(k, 'grass', 0); soak(k, name === 'empty' ? 3 : 8);
    const plan = YARDS[name](k), along = (i, o) => { const s = sides[i], p = k.at(o[0], o[1]); return s.along === 'x' ? p[0] : p[1]; }, gates = [[], [], [], []];
    if (plan.gate !== null && live[front]) gates[front].push(along(front, [plan.gate, k.V])); for (const g of [plan.also, plan.third]) if (g) { const i = (front + (flip > 0 ? 4 - g[0] : g[0])) % 4; if (live[i]) gates[i].push(along(i, g[0] === 2 ? [g[1], -k.V] : [g[0] === 1 ? k.U : -k.U, g[1]])); }
    gates.forEach((g, i) => { if (sides[i].kind) gates[i] = g.map(t => Math.max(sides[i].from + 5, Math.min(sides[i].to - 5, t))); });
    if (!plan.bare) { fill(k, name, gates.flatMap((g, i) => g.map(t => { const p = sides[i].at(t, sides[i].edge + 7); return [p.x, p.z]; }))); strew(k, 6); }
    sides.forEach((s, i) => {
      if (s.kind === 'rail') { P.rail(b, s); return; } if (s.kind === 'motorway') { P.motorway(b, s); return; } if (!s.kind) return;
      P.pave(b, s, { drops: gates[i] }); enclose(b, k, s, gates[i], sides); if (things < 345) { P.clutter(b, s, { many: things > 260 ? .3 : .55 }); P.parked(b, s, { chance: .22 }); }
    });
    for (const q of GRATES) if (q.x >= b.x0 && q.x < b.x0 + BLOCK && q.z >= b.z0 && q.z < b.z0 + BLOCK) { b.add('manhole', q.x - b.x0, q.z - b.z0, .3); b.paint('wet', q.x - b.x0, q.z - b.z0, 2.6, 1, .7); }
  }
  // Gratings in the carriageway that breathe. (They lie where the streets are: the same in every run.)
  const GRATES = [['x', -1, 172], ['x', -1, 338], ['z', 2, -176], ['z', 3, -206], ['x', -3, 300], ['x', -3, -330], ['z', -3, -470], ['z', 3, -420], ['x', -4, 420]].filter(([a, l, t]) => { const s = P.street(a, l, Math.floor(t / BLOCK)); return s && s.kind !== 'rail'; }).map(([a, l, t]) => { const c = P.line(a, l)(t) + 1.3; return a === 'x' ? { x: t, z: c } : { x: c, z: t }; });
  for (const g of GRATES) P.spot('steam', { ...g, y: .04, place: 'works' });
  function ventsIn(block, out = []) { for (const it of block.items) { const list = WORKS.VENTS[it.part.name]; if (!list) continue; for (let i = 0; i < it.n; i++) { const o = i * 8, d = it.data, s = d[o + 3], c = Math.cos(d[o + 4]), n = Math.sin(d[o + 4]); for (const v of list) out.push({ x: block.x0 + d[o] + (v.x * c + v.z * n) * s, y: d[o + 1] + v.y * s, z: block.z0 + d[o + 2] + (v.z * c - v.x * n) * s, part: it.part.name, smoke: !!v.smoke }); } } return out; }

  P.land('works', { name: 'The Works', ground: { grass: .12, mud: .25, wet: .3, yard: .85, gravel: .12 }, make });
  return Object.assign(P, { workHall: hall, ventsIn, WORKYARDS: Object.freeze(NAMES) });
});
