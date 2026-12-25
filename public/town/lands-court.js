// The Folded Town's old courts: how they are set out. Nobody drew these streets. Along the four streets of a block stand
// houses of every depth, their fronts broken; behind them runs an alley, and inside it lie eight plots that turn round a court
// in the middle like the sails of a mill: every alley ends at a wall, and stumps of wall stand out into the long one behind the rows: one seldom sees further than thirty metres. A
// plot is four houses and more round a yard, and one in the middle of it. Each house has two doors, each yard two ways out at least, and there is a loop round
// everything: the best ground of the whole town for hiding, and for being found.
//
// layout() works out where the plots lie (numbers only); make() builds on them. One of nine compositions (COMPOSE) says
// what stands in the middle court. The block of the porter's house (HOME) is the same in every run. Plans: parts-court.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-court.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, { BLOCK } = P, SODIUM = [1, .52, .14], WARM = [1, .62, .26], DEEP = 9.3, WALL = 6, GATE = 4, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const fronts = s => !s.kind || s.kind !== 'rail' && s.kind !== 'motorway';

  /* ---------------------------------------------------------------- where everything lies */
  // -> { X0, Z0, X1, Z1 (what the alley behind the rows runs round), c: [x0, z0, x1, z1] (the middle court), alleys: [[x0, z0, x1, z1, half]],
  //      plots: [{ r: [x0, z0, x1, z1], face: the side of it that looks at the middle court, or -1 }] }. Sides: 0 n, 1 e, 2 s, 3 w.
  const RING = 2.9;
  function layout(sides, rnd) {
    const back = i => { const s = sides[i]; let m = i === 0 || i === 3 ? -1e9 : 1e9; for (const t of [14, 38, 64, 90, 114]) { const p = s.at(t, s.edge + (s.kind ? 0 : 1.4) + (s.kind === 'rail' ? 1.2 : s.kind === 'motorway' ? 2 : DEEP)), v = i % 2 ? p.x : p.z; m = i === 0 || i === 3 ? Math.max(m, v) : Math.min(m, v); } return m; };
    const Z0 = back(0) + RING, X1 = back(1) - RING, Z1 = back(2) - RING, X0 = back(3) + RING, W = X1 - X0, D = Z1 - Z0, a = 2.95, w = 16.5 + rnd() * 3, d = 15 + rnd() * 3, mirror = rnd() < .5;
    const x0 = X0 + (W - w) * (.44 + rnd() * .12), z0 = Z0 + (D - d) * (.44 + rnd() * .12), x1 = x0 + w, z1 = z0 + d, alleys = [], plots = [], m = x => mirror ? X0 + X1 - x : x, R = (p, q, r, s) => mirror ? [m(r), q, m(p), s] : [p, q, r, s], side = i => mirror && i % 2 ? 4 - i : i;
    // The four sails, each cut in two by an alley of its own; the half beside the middle looks at it.
    const sail = (p, q, r, s, along, facing, nearEnd) => {
      const L = along ? s - q : r - p, k = L * (.47 + rnd() * .06), g = 1.35, cut = (along ? q : p) + k, one = along ? [p, q, r, cut - g] : [p, q, cut - g, s], two = along ? [p, cut + g, r, s] : [cut + g, q, r, s];
      plots.push({ r: R(...one), face: nearEnd ? -1 : side(facing) }, { r: R(...two), face: nearEnd ? side(facing) : -1 }); const v = along ? R(p, cut - g, r, cut + g) : R(cut - g, q, cut + g, s); alleys.push([...v, !along]);
    };
    sail(X0, Z0, x1 - a, z0, false, 2, true); sail(x1, Z0, X1, z1 - a, true, 3, true); sail(x0 + a, z1, X1, Z1, false, 0, false); sail(X0, z0 + a, x0, Z1, true, 1, false);
    const arms = [[x1 - a, Z0, x1, z0, true], [x1, z1 - a, X1, z1, false], [x0, z1, x0 + a, Z1, true], [X0, z0, x0, z0 + a, false]].map(([p, q, r, s, v]) => [...R(p, q, r, s), v]);
    return { X0, Z0, X1, Z1, c: R(x0, z0, x1, z1), arms, alleys, plots, mirror };
  }

  /* ---------------------------------------------------------------- the block's tools, counting */
  const MOST = 402, spent = { things: 0, lamps: 0 };
  const counting = (t, rnd) => { spent.things = spent.lamps = 0; const dice = rnd ? { rnd, rand: (a, b) => a + rnd() * (b - a), pick: l => l[Math.floor(rnd() * l.length)], chance: p => rnd() < p } : null; return Object.freeze({ ...t, ...dice, add(...a) { spent.things++; t.add(...a); }, put(...a) { const ok = t.put(...a); if (ok) spent.things++; return ok; }, lamp(...a) { spent.lamps++; t.lamp(...a); } }); };
  const put = (b, id, x, z, yaw, o = {}) => P.put(b, id, x, z, yaw, { v: P.COURT_ROOMS[id], shut: .3, ...o });
  // Where a house burns whose lamp must (a court with every window lit).
  function oldLamp(b, x, z, id, { burns = true, power = 1, yaw = 0 } = {}) { if (!b.free(x, z, .16, .1)) return false; const L = P.LAMPS.lamp_old; b.add('lamp_old', x, z, yaw); b.reserve(x, z, .3); if (burns) { b.lamp(x, L.y, z, SODIUM, L.size, { id, group: 'street', reach: L.reach, power: L.power * power, live: b.rnd() < .14 ? 1 : 0 }); b.whileLit(id, 'lamp_old_glow', x, z, yaw); } return true; }
  function wallLamp(b, x, z, yaw, y, id, burns = true) { b.add('lamp_wall', x, z, yaw, 1, y); if (!burns) return; const L = P.LAMPS.lamp_wall; b.lamp(x + Math.sin(yaw) * L.out, y + L.y, z + Math.cos(yaw) * L.out, SODIUM, L.size, { id, group: 'street', reach: L.reach + 1, power: L.power * 1.25, live: b.rnd() < .16 ? 1 : 0 }); b.whileLit(id, 'lamp_wall_glow', x, z, yaw, 1, y); }

  /* ---------------------------------------------------------------- what a quarter is built of */
  // Every block has its own few kinds of houses (a street of everything looks like nothing, and each kind costs a draw call).
  const TRADES = [['cour_w', 'cour_f'], ['cour_s', 'cour_f'], ['cour_w', 'cour_s2'], ['cour_s2', 'cour_f2'], ['cour_m', 'cour_s'], ['cour_m', 'cour_w'], ['cour_f2', 'cour_w']];
  function quarter(b, C) {
    const low = b.pick([['cour_a', 'cour_a2'], ['cour_a', 'cour_a2'], ['cour_a', 'cour_a3'], ['cour_a2', 'cour_a3']]), tall = ['cour_b', 'cour_b2'], gate = 'cour_g', trade = C.trade || b.pick(TRADES);
    return { low, tall, gate, trade, wall: b.pick(['cour_wall', 'cour_wall_b']), all: [low[0], low[1], tall[0], tall[1], low[0], ...trade, ...trade] };
  }
  const wide = id => P.HOUSES.get(id).w, deep = id => P.HOUSES.get(id).d;

  /* ---------------------------------------------------------------- the rows along the streets */
  // Houses of every depth with their backs in one line, so that their fronts are not; after every one, two or three an alley or an archway.
  function row(b, s, Q, from, to, lit) {
    const out = [], set = s.kind ? 0 : 1.4, list = []; let left = to - from, run = 1 + Math.floor(b.rnd() * 2), last = null;
    for (let guard = 0; guard < 24; guard++) {
      if (run <= 0) { if (b.rnd() < .5 && left > wide(Q.gate) + 1) { list.push([Q.gate, wide(Q.gate) + .1]); left -= wide(Q.gate) + .1; last = Q.gate; } else if (left > 9) { list.push([null, 1.75]); left -= 1.75; } run = 2 + Math.floor(b.rnd() * 2); continue; }
      const fit = Q.all.filter(id => wide(id) + .1 <= left && id !== last && (wide(id) > 8.8 || spent.things + list.length * 3 < 272)); if (!fit.length) break; last = b.pick(fit); list.push([last, wide(last) + .08]); left -= wide(last) + .08; run--;
    }
    const gaps = list.filter(e => !e[0]); if (left > 0) { if (gaps.length) for (const g of gaps) g[1] += Math.min(1.9, left / gaps.length); else if (left > 1.5) list.splice(1 + Math.floor(b.rnd() * Math.max(1, list.length - 1)), 0, [null, Math.min(3.6, left)]); }
    let t = from + (left > 0 && !gaps.length ? 0 : 0); for (const [id, w] of list) {
      const mid = t + w / 2; t += w; let p; if (!id) { p = s.at(mid, s.edge + set + .2); const x = p.x, z = p.z; p = s.at(mid, s.edge + set + DEEP + 1); b.strip('cobble', x, z, p.x, p.z, w / 2 + .4, 1, .4); out.push({ gap: true, t: mid, w }); continue; }
      const H = P.HOUSES.get(id), room = Math.max(0, DEEP - H.d - (H.fore || 0)), u = b.rnd(), d = s.edge + set + (H.fore || 0) + room * (u < .3 ? b.rand(0, .15) : u < .55 ? b.rand(.4, .7) : 1) + H.d / 2; p = s.at(mid, d); const h = put(b, id, p.x, p.z, p.yaw + b.rand(-.022, .022), { shut: .6, lit: spent.lamps > 28 ? 0 : lit }); if (h) { h.t = mid; h.w = w; h.side = s; out.push(h); }
    }
    return out;
  }

  /* ---------------------------------------------------------------- a plot */
  // One side of it: u runs from the corner it owns to the next side's house. at(u, v): u along, v metres in from the alley.
  function edge([x0, z0, x1, z1], k, turn, cut) {
    const L = (k % 2 ? z1 - z0 : x1 - x0) - cut, fwd = turn ? k === 0 || k === 1 : k === 2 || k === 3;
    const at = (u, v) => { const a = fwd ? u : -u; return k === 0 ? [fwd ? x0 + a : x1 + a, z0 + v] : k === 2 ? [fwd ? x0 + a : x1 + a, z1 - v] : k === 1 ? [x1 - v, fwd ? z0 + a : z1 + a] : [x0 + v, fwd ? z0 + a : z1 + a]; };
    return { k, L, at, out: [PI, PI / 2, 0, -PI / 2][k] };                                  // out: the way a house on it looks when it looks at the alley
  }
  // Where the porter's house stands: first on that side of its plot that looks at the middle court (see HOME).
  const CUT = 6.75; function homely(r, face) { const e = edge(r, face, true, CUT), H = P.HOUSES.get('cour_g'), p = e.at(H.w / 2 + .04, H.d / 2 + .05); return { x: p[0], z: p[1], yaw: e.out }; }
  // From u0 to u1: pieces of wall 6 m long that overlap where they must, a doorway of 4 m first or last where one may go in.
  let stood = [];                                                                          // the walls of this block: [x, z, yaw, name]
  function walled(b, Q, e, u0, u1, open) {
    const len = u1 - u0, clear = u => { const p = e.at(u, .35); return b.free(p[0], p[1], 1.2, .3); }, one = (name, u, i, sure) => { const [x, z] = e.at(u, .35 + (i % 2) * .03); if (!sure && !clear(u)) return; stood.push([x, z, e.out, name]); b.add(name, x, z, e.out, 1, (i % 2) * .008); if (name !== 'cour_gate') for (const g of [-1.9, 1.9]) { const p = e.at(u + g, .35); b.reserve(p[0], p[1], .3); } };
    if (len < 3.4) return; if (len < WALL - .6) return one('cour_gate', (u0 + u1) / 2, 0);       // (too narrow for a wall: a way in)
    let a = u0, c = u1; if (open) { const first = b.rnd() < .5, rest = len - GATE; one('cour_gate', first ? a + GATE / 2 : c - GATE / 2, 1); if (rest < 3.4) return; if (rest < 4.8) return one('cour_gate', first ? c - GATE / 2 : a + GATE / 2, 0); if (first) a = Math.min(a + GATE - .05, c - WALL); else c = Math.max(c - GATE + .05, a + WALL); }
    const n = Math.max(1, Math.ceil((c - a - .7) / WALL)); const at = []; for (let i = 0; i < n; i++) at.push(n === 1 ? (a + c) / 2 : a + WALL / 2 + i * (c - a - WALL) / (n - 1)); at.filter(clear).forEach((u, i) => one(Q.wall, u, i, true));
  }
  function plot(b, Q, { r, face }, o) {
    const [x0, z0, x1, z1] = r, turn = o.told ? true : b.rnd() < .5, cut = CUT, yard = [x0 + cut, z0 + cut, x1 - cut, z1 - cut], cx = (yard[0] + yard[2]) / 2, cz = (yard[1] + yard[3]) / 2, made = { houses: [], facing: [], yard, cx, cz, r }, archAt = o.gate ?? (b.rnd() < .7 ? [0, 1, 2, 3].filter(k => k !== face)[Math.floor(b.rnd() * 3)] : -1); let ways = archAt >= 0 ? 1 : 0;
    for (let i = 0; i < 4; i++) {
      const k = (face >= 0 ? face + i : i) % 4, e = edge(r, k, turn, cut), front = k === face, ids = []; let left = e.L;
      const take = list => { const l = list.filter(id => wide(id) + .1 <= left && deep(id) < 7.1 && !ids.includes(id)); if (!l.length) return; const id = b.pick(l); ids.push(id); left -= wide(id) + .08; };
      if (front && o.front) for (const id of o.front) { if (wide(id) + .1 <= left) { ids.push(id); left -= wide(id) + .08; } } else if (k === archAt) ids.push(Q.gate), left -= wide(Q.gate); else take([...Q.low, ...Q.trade, ...Q.low]);
      if (front && !o.front) take([...Q.low, ...Q.trade]); if (!front && ids.length && left > 6.5 && spent.things < o.most && b.rnd() < .4) { const id = b.pick(Q.tall); ids.push(id); left -= wide(id) + .08; }
      // what is left over lies between the houses, or at one end: a wall with a doorway in it, or simply a way in
      const open = k === archAt ? false : ways < 2 || b.rnd() < .35; if (open) ways++; const first = b.rnd() < .5 && !(front && o.told); let u = 0; const spare = left > .3 ? left : 0;
      if (first && spare) { walled(b, Q, e, 0, spare, open); u = spare; }
      ids.forEach((id, j) => {
        const H = P.HOUSES.get(id), w = wide(id) + .08, inward = front ? false : id === Q.gate ? b.rnd() < .5 : H.fore ? true : b.rnd() < .6, p = e.at(u + w / 2, H.d / 2 + (front || inward ? b.rand(0, .12) : b.rand(.02, .2))), told = front && o.told && !j ? o.told : null;
        if (told) { const q = homely(r, face); p[0] = q.x; p[1] = q.z; } const h = put(b, id, p[0], p[1], e.out + (told ? 0 : (inward ? PI : 0) + b.rand(-.018, .018)), { lit: front && o.frontLit !== undefined ? o.frontLit : spent.lamps > 40 ? 0 : o.lit, ...(front && o.frontShut !== undefined ? { shut: o.frontShut } : {}), ...told }); u += w; if (!h) return; h.w = w; h.k = k; h.inward = inward; h.H = H; made.houses.push(h); if (front) made.facing.push(h);
      });
      if (!first && spare) walled(b, Q, e, u, e.L, open);
    }
    parted(b, Q, made, o); return made;
  }
  // A house in the middle of the yard makes two small courts of it, and a lane down each side of the house.
  function parted(b, Q, y, o) {
    const [x0, z0, x1, z1] = y.yard, w = x1 - x0, d = z1 - z0, along = d > w; if (Math.min(w, d) < 10.4 || Math.max(w, d) < 14 || spent.things > o.most + 14) return;
    const id = b.pick([...Q.low, ...Q.trade].filter(i => wide(i) < 10.6 && deep(i) < 7)), H = P.HOUSES.get(id), yaw = (along ? PI / 2 : 0) + (b.rnd() < .5 ? PI : 0) + b.rand(-.03, .03), slip = b.rand(-.5, .5) * Math.max(0, Math.max(w, d) - H.w - 7), x = y.cx + (along ? 0 : slip), z = y.cz + (along ? slip : 0), c = Math.cos(yaw), n = Math.sin(yaw);
    for (const e of [-1, 1]) for (const u of [-.5, -.25, 0, .25, .5]) { const p = u * H.w, q = e * (H.d / 2 + 1.35); if (!b.free(x + p * c + q * n, z + q * c - p * n, .6, .2)) return; }
    const h = put(b, id, x, z, yaw, { lit: spent.lamps > 30 ? 0 : o.lit }); if (!h) return; h.H = H; h.w = H.w; h.inward = true; y.houses.push(h);
    // (what stands in the yard stands in its larger half from now on)
    const m = H.w / 2 + 1; if (along) y.yard = slip > 0 ? [x0, z0, x1, z - m] : [x0, z + m, x1, z1]; else y.yard = slip > 0 ? [x0, z0, x - m, z1] : [x + m, z0, x1, z1]; y.cx = (y.yard[0] + y.yard[2]) / 2; y.cz = (y.yard[1] + y.yard[3]) / 2;
  }
  // What stands in a yard: little, along its walls, and room to run between.
  const YARDS = {
    privy(b, y) { side(b, y, 'cour_privy', .95); side(b, y, 'stuff_crates', .6); drying(b, y); },
    cart(b, y) { b.put('cour_cart', y.cx + b.rand(-1, 1), y.cz + b.rand(-1.5, 1.5), b.rand(0, 6)); side(b, y, 'stuff_barrel', .6); side(b, y, 'stuff_barrel', .6); side(b, y, 'cour_privy', .95); },
    tree(b, y) { b.put(b.pick(['tree_bare_a', 'tree_plane_b', 'tree_yew']), y.cx, y.cz, b.rand(0, 6), .8); b.put('leaves', y.cx + 1.5, y.cz + 1, b.rand(0, 6)); side(b, y, 'bench', .5); for (const c of ['pave', 'cobble']) b.paint(c, y.cx, y.cz, 2.2, 0, .3, true); b.paint('mud', y.cx, y.cz, 2.4, .8, .5); },
    pump(b, y) { b.put('terr_pump', y.cx, y.cz, b.rand(0, 6)); b.paint('wet', y.cx, y.cz, 2.4, 1, .7); drying(b, y); side(b, y, 'stuff_bucket', .4); },
    heap(b, y) { side(b, y, 'rubble_s', 1); side(b, y, 'stuff_mattress', 1); side(b, y, 'cour_privy', .95); side(b, y, 'weeds', .7); side(b, y, 'bin_wheel', .4); },
    bare(b, y) { side(b, y, 'stuff_chair', .5); b.paint('wet', y.cx, y.cz, 3, .8, 1.5); }
  };
  function side(b, y, name, off) { const [x0, z0, x1, z1] = y.yard, k = Math.floor(b.rnd() * 4), t = b.rand(.2, .8), x = k === 1 ? x1 - off : k === 3 ? x0 + off : x0 + (x1 - x0) * t, z = k === 0 ? z0 + off : k === 2 ? z1 - off : z0 + (z1 - z0) * t; return P.PARTS.has(name) && b.put(name, x, z, [0, -PI / 2, PI, PI / 2][k]); }
  function drying(b, y) { const [x0, , x1] = y.yard, n = Math.floor((x1 - x0) / 3.4), z = y.cz + b.rand(-3, 3); for (let i = 0; i < n; i++) { const x = y.cx + (i - (n - 1) / 2) * 3.4; if (b.rnd() < .75 && [-1.6, 0, 1.6].every(u => b.free(x + u, z, .25, .05))) b.add('cour_wash', x, z, b.rnd() < .5 ? 0 : PI, 1, 1.95); } }

  /* ---------------------------------------------------------------- compositions */
  // What one finds in the middle. k: { b, c (the court), cx, cz, w, d, houses (those that look at it), Q, id }.
  // front: the houses that look at it; frontLit, frontShut: their lights, their doors; lamps: how it is lit.
  const COMPOSE = {
    // Every window is lit, every door is open, every fire burns. Nobody is there.
    lit: { frontLit: 1, frontShut: 0, lamps: 0, scene({ b, cx, cz }) { b.put('terr_pump', cx, cz, .4); b.paint('wet', cx, cz, 3.4, 1, 1); b.put('stuff_chair', cx + 3.2, cz - 2.2, 2.2); b.put('stuff_bucket', cx + .9, cz + .5, 0); b.put('stuff_shoes', cx - 3.6, cz + 1.4, 1); } },
    // The rope goes down, and it moves (life.js has it by its name).
    well: { lamps: 1, scene({ b, cx, cz, id }) { b.put('cour_well', cx, cz, .3); b.add('cour_well_rope', cx, cz, .3, 1, .32); b.paint('wet', cx, cz, 3.2, 1, .9); oldLamp(b, cx + 3.4, cz + 2.6, id + ':w', { power: 1.35 }); b.put('bench', cx - 4.2, cz + .4, PI / 2); b.put('stuff_bucket', cx - 1.6, cz + 1.5, 0); if (b.chance(.5)) b.loot('med', cx + 1.8, cz - 1.6); } },
    // All of them stopped at five past four.
    clocks: { trade: ['cour_s', 'cour_w'], lamps: 1, scene({ b, cx, cz, id }) { for (const [u, v, y] of [[0, -5.2, 0], [5.4, .4, -PI / 2], [-5.4, -.4, PI / 2], [.6, 5.2, PI]]) { if (!b.free(cx + u, cz + v, 1.4)) continue; b.add('cour_clocks', cx + u, cz + v, y + .04); for (const e of [-1.5, 0, 1.5]) b.reserve(cx + u + Math.cos(y) * e, cz + v - Math.sin(y) * e, .5); } b.put('cour_clocks_b', cx + .5, cz + .3, .5); b.put('stuff_armchair', cx - 1.8, cz - .8, .9); oldLamp(b, cx + 2.6, cz - 2.4, id + ':w', { power: 1.4 }); if (b.chance(.5)) b.loot('cells', cx - 2.4, cz + 1.6); } },
    // The mask-maker hung them out to dry. They have dried.
    masks: { trade: ['cour_s2', 'cour_f'], lamps: 1, scene({ b, cx, cz, id }) { const y = b.rand(-.1, .1); for (const [u, v] of [[-2.7, -3.4], [2.7, -3.6], [-2.9, .1], [2.5, .2], [0, 3.8]]) { if (!b.free(cx + u, cz + v, 2.2)) continue; b.add('cour_masks', cx + u, cz + v, y + b.rand(-.05, .05)); for (const e of [-1.5, 0, 1.5]) b.reserve(cx + u + e, cz + v, .6); } b.put('stuff_table', cx + 6, cz + 4.2, 1.4); b.put('stuff_stool', cx + 5, cz + 4.6, 0); oldLamp(b, cx, cz - 6.2, id + ':w', { power: 1.3 }); wallLampOn(b, id + ':x'); if (b.chance(.5)) b.loot('ammo', cx + 5.6, cz + 2.8); } },
    // The table is laid, the candles burn.
    table: { lamps: 0, front: null, scene({ b, cx, cz, w, d, id }) { const y = w > d ? 0 : PI / 2, c = Math.cos(y), n = Math.sin(y); for (const e of [-1, 1]) { const x = cx + c * e * 3.35, z = cz - n * e * 3.35, t = y + (e < 0 ? PI : 0), key = `${id}:t${e}`; b.add('cour_table', x, z, t); for (const u of [-2.4, -.8, .8, 2.4]) b.reserve(x + c * u, z - n * u, .8); b.lamp(x, 1.35, z, [1, .55, .2], 0, { id: key, group: 'house', reach: 8, power: .75, live: .5 }); b.whileLit(key, 'cour_table_lit', x, z, t); } if (b.chance(.6)) b.loot('med', cx, cz + (y ? 0 : 1.9)); } },
    // The curtain is shut. The stools are all empty but none of them is dry.
    booth: { lamps: 1, scene({ b, cx, cz, id }) { const y = b.pick([0, PI / 2, PI, -PI / 2]) + b.rand(-.1, .1), c = Math.cos(y), n = Math.sin(y); if (!b.free(cx, cz, 2.4)) return; b.add('cour_booth', cx, cz, y); b.reserve(cx, cz, 2.6); b.lamp(cx - n * .2, 2.7, cz - c * .2, WARM, .3, { id: id + ':b', group: 'house', reach: 8, power: .9, live: .3 }); oldLamp(b, cx + c * 4.4 + n * 2, cz - n * 4.4 + c * 2, id + ':w'); b.put('stuff_suitcase', cx + c * 1.4 - n * 2.4, cz - n * 1.4 - c * 2.4, y + .3); if (b.chance(.5)) b.loot('cells', cx - n * 3.2, cz - c * 3.2); } },
    // He was lighting them, and had got as far as the last but one.
    ladder: { lamps: 4, scene({ b, cx, cz, id }) { const l = [[-5, -5], [5, -5], [5, 5], [-5, 5]], dark = Math.floor(b.rnd() * 4); l.forEach(([u, v], i) => { const x = cx + u, z = cz + v; if (!oldLamp(b, x, z, `${id}:l${i}`, { burns: i !== dark })) return; if (i !== dark) return; const y = Math.atan2(-u, -v); b.add('cour_ladder', x + Math.sin(y) * .55, z + Math.cos(y) * .55, y); b.reserve(x + Math.sin(y) * .9, z + Math.cos(y) * .9, .5); b.grave(cx + u * .2, cz + v * .2); }); b.put('cour_cart', cx + b.rand(-1, 1), cz, b.rand(0, 6)); if (b.chance(.5)) b.loot('ammo', cx + 1.7, cz + 1.7); } },
    // Almshouses round a green. The old people used to sit out here.
    green: { front: ['cour_a3', 'cour_a3'], lamps: 1, grass: true, frontLit: .5, scene({ b, cx, cz, w, d, id }) { b.put(b.pick(['tree_yew', 'tree_plane_a', 'tree_yew']), cx + 1, cz - 1, b.rand(0, 6), .95); for (const [u, v, y] of [[-.33, 0, PI / 2], [.36, .05, -PI / 2], [0, .36, PI]]) b.put('bench', cx + u * w, cz + v * d, y); b.put('stuff_wheelchair', cx - w * .2, cz + d * .22, 2.6); for (let i = 0; i < 3; i++) b.put('leaves', cx + b.rand(-5, 5), cz + b.rand(-5, 5), b.rand(0, 6)); oldLamp(b, cx - w * .3, cz + d * .31, id + ':w', { power: 1.3 }); if (b.chance(.5)) b.loot('med', cx + w * .3, cz + 1.2); } },
    // The inn's yard: a gallery to look down from. The stairs to it are walled up.
    inn: { front: ['cour_n'], lamps: 1, frontLit: .6, trade: ['cour_f', 'cour_s'], scene({ b, cx, cz, id }) { b.put('cour_cart', cx + 2.4, cz + 1.4, .7); b.put('stuff_barrel', cx - 2.2, cz - 1.2, 0); b.put('stuff_barrel', cx - 1.5, cz - 1.5, 1); b.put('stuff_barrel', cx - 2.4, cz - 2, 2); b.put('stuff_bench', cx - 3.4, cz + 2.6, .4); oldLamp(b, cx, cz + 3.8, id + ':w', { power: 1.4 }); if (b.chance(.6)) b.loot('ammo', cx - 1, cz - 2.6); } }
  };
  const NAMES = Object.keys(COMPOSE); let scene = null;
  function wallLampOn(b, id) { const h = scene.houses[0]; if (h) onFront(b, h, id); }
  // A lamp on the front of a house, over its door.
  function onFront(b, h, id, burns = true) { const d = h.H.doors[0], x = d ? d.x + (h.H.id === 'cour_n' ? 1.7 : 1.35) : 0, p = h.at(x, h.H.d / 2 + (h.H.jetty ? h.H.jetty.out + .02 : .02)); wallLamp(b, p[0], p[1], h.yaw, h.H.jetty ? 2.75 : 2.3, id, burns); }

  /* ---------------------------------------------------------------- one block */
  // (-300, 200): the porter's house looks at the middle court of this block, whatever the run; its whole block is the same every time.
  const HOME = Object.freeze({ bx: -3, bz: 1, name: 'home:court', scene: 'well' }), same = (n = 77) => () => { n = (n + 0x6D2B79F5) >>> 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function make(tools) {
    const home = tools.bx === HOME.bx && tools.bz === HOME.bz, sides = P.sides(tools), lay = home ? layout(sides, same()) : null, b = counting(tools, home ? same(5) : null), L = lay || layout(sides, b.rnd), id = `c${b.bx}:${b.bz}`;
    // Neighbours never have the same thing in their middle: the nine go round by the block's place, the run says where they begin.
    const wanted = P.COURT_SHOW, name = wanted ? typeof wanted === 'string' ? wanted : wanted[`${b.bx},${b.bz}`] || 'lit' : home ? HOME.scene : NAMES[(((Math.floor(P.hash(b.seed, 3, 5, 7) * 9) + b.bx * 2 + b.bz * 5) % 9) + 9) % 9], C = COMPOSE[name], Q = quarter(b, C), [x0, z0, x1, z1] = L.c, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, mood = b.pick([.18, .3, .36]);
    // the ground: setts wherever one walks, grass nowhere, water down the middle of every alley
    const mx = (L.X0 + L.X1) / 2, mz = (L.Z0 + L.Z1) / 2; b.strip('grass', mx, L.Z0 - 14, mx, L.Z1 + 14, (L.X1 - L.X0) / 2 + 14, 0, .1); b.strip('cobble', mx, L.Z0 + 2, mx, L.Z1 - 2, (L.X1 - L.X0) / 2 + 9, 1, .06);
    for (const [p, q, r, s, v] of [...L.arms, ...L.alleys]) { const x = (p + r) / 2, z = (q + s) / 2; if (v) b.strip('wet', x, q + 2, x, s - 2, .7, .75, 1); else b.strip('wet', p + 2, z, r - 2, z, .7, .75, 1); }
    // What must be there comes first: the houses that look at the middle, then the plots, then the rows along the streets.
    stood = []; scene = { b, c: L.c, cx, cz, w: x1 - x0, d: z1 - z0, houses: [], Q, id, name }; const plots = [];
    for (const q of [...L.plots].sort((m, n) => (n.face >= 0) - (m.face >= 0))) {
      const front = q.face >= 0, told = front && home && !plots.length ? { force: true, lit: 1, shut: 0, name: HOME.name } : null;
      const m = plot(b, Q, q, { most: 24 * plots.length + 10, lit: mood, front: told ? ['cour_g'] : front ? C.front && (name !== 'inn' || !scene.houses.length) ? C.front : null : null, frontLit: front ? C.frontLit : undefined, frontShut: front ? C.frontShut : undefined, told, gate: told ? -1 : undefined }); plots.push(m); scene.houses.push(...m.facing);
    }
    C.scene(scene); if (C.grass) { b.paint('grass', cx, cz, Math.min(scene.w, scene.d) * .5, .9, .25); b.paint('cobble', cx, cz, Math.min(scene.w, scene.d) * .48, 0, .2, true); }
    const rows = sides.map((s, i) => { if (s.kind === 'rail' || s.kind === 'motorway') { (s.kind === 'rail' ? P.rail : P.motorway)(b, s); return null; } let from = s.from + .3, to = s.to - .3; if (i % 2) { if (fronts(sides[0])) from = Math.max(from, sides[0].at(i === 1 ? 120 : 8, sides[0].edge + DEEP + 2.2).z); if (fronts(sides[2])) to = Math.min(to, sides[2].at(i === 1 ? 120 : 8, sides[2].edge + DEEP + 2.2).z); } return row(b, s, Q, from, to, mood); });
    sides.forEach((s, i) => { if (s.kind && fronts(s)) P.pave(b, s, { drops: rows[i].filter(h => h.gap).map(h => h.t).slice(0, 3) }); });
    stumps(b, L, sides, rows, plots); lights(b, L, scene, rows, plots, C, id); across(b, L, id, plots); const all = Object.keys(YARDS), from = Math.floor(b.rnd() * all.length), list = [0, 2, 3].map(k => all[(from + k) % all.length]); for (const y of plots) { if (spent.things > MOST - 26) break; YARDS[b.pick(list)](b, y); }
    // where they come from: the dark ends of alleys, the yards, the way in under the houses
    for (const y of plots) b.grave(y.cx + b.rand(-2, 2), y.cz + b.rand(-3, 3)); for (const [p, q, r, s] of [...L.arms, ...L.alleys]) if (b.rnd() < .7) b.grave((p + r) / 2, (q + s) / 2); for (const [x, z] of [[L.X0, L.Z0], [L.X1, L.Z0], [L.X1, L.Z1], [L.X0, L.Z1]]) b.grave(x + Math.sign(mx - x) * -1.4, z + Math.sign(mz - z) * -1.4);
    for (const h of [...plots.flatMap(p => p.houses)]) if (h.lit && !h.told && b.rnd() < .05) { const F = h.H.finds[0]; if (F) b.loot(b.pick(['ammo', 'med', 'cells']), ...h.at(F[0], F[1])); }
    rows.forEach((l, i) => { const room = MOST - spent.things; if (l && sides[i].kind && room > 12) P.clutter(b, sides[i], { doors: l.filter(h => !h.gap), many: Math.min(.6, room / 60), wires: false }); });
  }
  // Iron lamps where alleys meet, lamps on the walls of yards. Every fifth is dead.
  function lights(b, L, S, rows, plots, C, id) {
    const at = [], a = 1.05; for (const [p, q, r, s, v] of L.arms) at.push(v ? [q < S.cz ? [p + .4, L.Z0 - 1.9] : [p + .4, L.Z1 + 1.9]] : [p < S.cx ? [L.X0 - 1.9, q + .4] : [L.X1 + 1.9, q + .4]]);
    at.forEach(([p], i) => { if (spent.lamps < 38) oldLamp(b, p[0], p[1], `${id}:a${i}`, { burns: b.rnd() < .85 }); }); let i = 0; for (const [x, z] of [[L.X0 - a, L.Z0 - a], [L.X1 + a, L.Z0 - a], [L.X1 + a, L.Z1 + a], [L.X0 - a, L.Z1 + a]]) { if (spent.lamps < 40) oldLamp(b, x, z, `${id}:e${i}`, { burns: b.rnd() < .7 }); i++; }
    if (C.lamps && S.houses.length > 1) for (const [j, h] of [S.houses[1], S.houses[S.houses.length - 1]].entries()) if (spent.lamps < 42) onFront(b, h, `${id}:f${j}`);
    for (const [j, y] of plots.entries()) { if (spent.lamps > 43) return; const h = y.houses.find(h => h.inward); if (h && b.rnd() < .62) onFront(b, h, `${id}:y${j}`, b.rnd() < .85); }
  }
  // Houses over the alleys, and washing from wall to wall.
  function across(b, L, id, plots) {
    // (no vault before a door: where every house of the plots is entered, in front and behind)
    const doors = plots.flatMap(p => p.houses).flatMap(h => { const H = h.H, back = H.out[1][5].find(o => o[4] === 'arch' && o[1] < 1.2), l = [h.at(H.doors[0].x + .45, H.d / 2 + 1)]; if (back) l.push(h.at(back[0], -H.d / 2 - 1)); return l; }), shuts = (x, z) => doors.some(d => Math.abs(d[0] - x) < 2.9 && Math.abs(d[1] - z) < 2.9);
    const all = [...L.arms.map(v => [v, 1]), ...L.alleys.map(v => [v, 0])]; all.forEach(([[p, q, r, s, v], arm], i) => {
      const x = (p + r) / 2, z = (q + s) / 2, len = v ? s - q : r - p; if (spent.things > MOST - 20) return;
      if (arm ? i % 2 === 0 || b.rnd() < .5 : b.rnd() < .28) { const u = arm ? (v ? (z < (L.c[1] + L.c[3]) / 2 ? 1 : -1) : x < (L.c[0] + L.c[2]) / 2 ? 1 : -1) * (len / 2 - b.rand(4.2, 8)) : b.rand(-3, 3), X = v ? x : x + u, Z = v ? z + u : z; if (b.free(X, Z, 1, .3) && !shuts(X, Z)) { b.add('cour_vault', X, Z, v ? 0 : PI / 2); if (spent.lamps < 47) b.lamp(X, 2.05, Z, SODIUM, .35, { id: `${id}:v${i}`, group: 'street', reach: 7, power: .4, live: .3 }); } }
      else for (let u = -len / 2 + b.rand(4, 9); u < len / 2 - 4; u += b.rand(6, 14)) if (b.rnd() < .8) b.add('cour_wash', v ? x : x + u, v ? z + u : z, v ? 0 : PI / 2, 1, 1.98);
    });
  }

  // The alley behind the rows runs straight for ninety metres. Stumps of wall stand out into it, two and two from both sides,
  // half of its width each: whoever walks there goes round them, and sees no further than the next.
  function stumps(b, L, sides, rows, plots) {
    const houses = [...plots.flatMap(p => p.houses), ...rows.flatMap(r => r ? r.filter(h => !h.gap) : [])];
    // How far behind the line the wall starts that looks out here (null: a window, a door, nothing): (nx, nz) points into it.
    const root = (x, z, nx, nz) => {
      for (const h of houses) {
        const H = P.HOUSES.get(h.id), c = Math.cos(h.yaw), n = Math.sin(h.yaw), dx = x + nx * 1.4 - h.x, dz = z + nz * 1.4 - h.z, u = dx * c - dz * n, v = dx * n + dz * c, gu = Math.abs(u) - H.w / 2, gv = Math.abs(v) - H.d / 2; if (gu > 0 || gv > 0) continue;
        const long = Math.abs(nx * n + nz * c) > .7, wall = H.out[long ? v > 0 ? 0 : 1 : u < 0 ? 2 : 3], t = long ? u : v; if ((long ? gu : gv) > -.3 || long && v > 0 && H.fore) return null;
        return (wall[5] || []).some(o => o[2] < 2.2 && Math.abs(o[0] - t) < o[1] / 2 + (o[2] ? .25 : 1.1)) ? null : (long ? gv : gu) + 1.4;
      }
      for (const [wx, wz, yaw, name] of stood) { const dx = x - wx, dz = z - wz, out = dx * Math.sin(yaw) + dz * Math.cos(yaw), along = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)); if (name !== 'cour_gate' && along < 2.6 && Math.abs(out) < .9 && Math.abs(nx * Math.sin(yaw) + nz * Math.cos(yaw)) > .9) return Math.abs(out) - .16; }
      return null;
    };
    const X = [L.X0 - RING, L.X1 + RING], Z = [L.Z0 - RING, L.Z1 + RING];
    sides.forEach((s, i) => {
      if (!rows[i]) return; const v = i % 2, a = (v ? L.Z0 : L.X0) + 7, c = (v ? L.Z1 : L.X1) - 9, outer = i === 0 ? Z[0] : i === 1 ? X[1] : i === 2 ? Z[1] : X[0], into = i === 0 || i === 3 ? 1 : -1, inner = outer + into * RING, at = [];
      const one = (t, line, n) => { const x = v ? line : t, z = v ? t : line, nx = v ? n : 0, nz = v ? 0 : n, back = root(x, z, nx, nz); if (back === null || back < -.2 || back > 1.3 || !b.free(x - nx * 1.1, z - nz * 1.1, .55, .1)) return null; return [back > .6 ? 'cour_stub_l' : 'cour_stub', x + nx * back, z + nz * back, Math.atan2(nz, -nx)]; };
      for (let k = 0; k < 26 && at.length < 3; k++) { const t = a + (c - a) * b.rnd(), e = b.rnd() < .5 ? 2.5 : -2.5; if (spent.things > MOST - 32) return; if (at.some(o => Math.abs(o - t) < 17)) continue; const p = one(t, outer, -into), q = p && one(t + e, inner, into); if (!q) continue; at.push(t); for (const e of [p, q]) { b.add(...e); for (const u of [.5, 1.2]) b.reserve(e[1] + Math.cos(e[3]) * u, e[2] - Math.sin(e[3]) * u, .4); } }
    });
  }

  P.land('court', { name: 'The Old Courts', ground: { grass: .12, mud: .2, wet: .36, cobble: .6 }, make });

  /* ---------------------------------------------------------------- the porter's house: the same in every run */
  {
    const b = { bx: HOME.bx, bz: HOME.bz, x0: HOME.bx * BLOCK, z0: HOME.bz * BLOCK }, L = layout(P.sides(b), same()), q = L.plots.filter(p => p.face >= 0)[0], h = homely(q.r, q.face), K = P.COURT_KEYS, c = Math.cos(h.yaw), n = Math.sin(h.yaw), at = (x, z) => ({ x: b.x0 + h.x + x * c + z * n, z: b.z0 + h.z + z * c - x * n });
    P.spot('key', { ...at(K.x, K.z + .09), y: K.y, yaw: h.yaw, place: 'the porter\'s house in the old courts', lamp: HOME.name });
    P.COURTS = Object.freeze({ COMPOSE: NAMES, HOME, layout, porter: Object.freeze({ x: b.x0 + h.x, z: b.z0 + h.z, yaw: h.yaw }) });
  }
  return P;
});
