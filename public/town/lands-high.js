// The Folded Town's High Street: how its shops are set out. Unbroken fronts along the main roads, yards behind them with a wall
// and a gate, and in the middle of each block one of the HEARTS below: a mews, a warehouse yard, a market place, a cleared site ...
// Side streets have wider houses and wider gaps, now and then a PLOT that opens the row: a taxi rank, folded stalls, a hoarding.
// Plans of the houses: parts-high.js. The street itself, its lamps, cars and litter: street.js, clutter.js. Contracts: docs/TOWN.md.
//
// The fronts the player sees first (four stretches of the High Street round the crossing at z = 128) are written out in CORE and
// are the same in every run; the story's key and stand are in them. Everything else is dealt anew by the run's seed.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-high.js'), require('./street.js'), require('./clutter.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { BLOCK, HIGH } = P, Q = Math.PI / 2, DEEP = 12, GATE = 4, YARD = 6.6, WARM = [1, .66, .3], SODIUM = [1, .52, .14];
  const house = id => P.HOUSES.get(id), lives = s => !!s.kind && s.kind !== 'rail' && s.kind !== 'motorway';
  // Houses with the same walls stand well apart; what hangs over whose door; which pool a street draws from.
  const SKIN = { high_shoe: 'high_dress', high_book: 'high_barber', high_shut: 'high_butcher', high_toy: 'high_hard', high_smoke: 'high_chip', high_pawn: 'high_tv', high_small_b: 'high_small', high_par_b: 'high_par' }, skin = id => SKIN[id] || id;
  const SIGN = { high_grocer: 'a', high_butcher: 'b', high_barber: 'pole', high_cafe: 'pot', high_hard: 'key', high_chip: 'fish', high_book: 'a', high_toy: 'b', high_smoke: 'a', high_pawn: 'b', high_arch: 'boot', high_small: 'b' };
  const SHOPS = HIGH.main, SIDE = [...SHOPS.filter(id => id !== 'high_bank' && id !== 'high_dress'), 'high_small', 'high_small', 'high_small_b', 'high_small_b', 'high_ware', 'high_ware', 'high_ware'];

  /* ---------------------------------------------------------------- rows */
  // Houses for `length` metres: of a few deals the one that leaves least over, none near another of the same walls.
  // `has`: what stands there already (the end of the row before it). -> [ids, metres left]
  function deal(b, length, pool, has = [], arch = true, apart = 5) {
    let best = [], least = 1e9;
    for (let n = 0; n < 9 && least > .3; n++) {
      const deck = pool.slice(); for (let i = deck.length - 1; i > 0; i--) { const j = b.rnd() * (i + 1) | 0, t = deck[i]; deck[i] = deck[j]; deck[j] = t; } if (arch && length > 34) deck.splice(2 + (b.rnd() * 3 | 0), 0, 'high_arch');
      const row = [], near = has.slice(-apart).map(skin); let room = length;
      for (let k = 0; k < deck.length * 3 && room >= 5.4; k++) { const id = deck[k % deck.length], w = house(id).w; if (w > room || near.includes(skin(id)) || id === 'high_arch' && row.includes(id)) continue; row.push(id); near.push(skin(id)); if (near.length > apart) near.shift(); room -= w; }
      if (room < least) { least = room; best = row; }
    }
    return [best, least];
  }
  // Where a list of houses stands along a side: from t0 on, `gap` between them. -> [{ id, x, z, yaw, t }]
  function stand(s, ids, t0, back = 0, gap = 0) { const out = []; let t = t0; for (const id of ids) { const H = house(id), p = s.at(t + H.w / 2, s.edge + back + H.d / 2); out.push({ id, x: p.x, z: p.z, yaw: p.yaw, t: t + H.w / 2, w: H.w }); t += H.w + gap; } return out; }
  // One shop with what belongs to it: its sign, what stands before its door, what moves in it.
  const BURN = { high_tv: .62, high_cafe: .55, high_laund: .5, high_chip: .5, high_shut: .08, high_pawn: .15, high_bank: .15, high_small_b: .2, high_ware: .18, high_par_b: .2, high_arch: .6 };
  let burning = 0;                                   // lamps in the houses of the block at hand: with the street's own a block has 60
  function shop(b, s, o, how = {}) {
    const H = house(o.id), h = P.put(b, o.id, o.x, o.z, o.yaw, { force: true, lit: burning > 19 ? 0 : how.lit ?? BURN[o.id] ?? .36, shut: how.shut ?? .4, v: how.v || null, name: how.name || null }); if (!h) return null; if (h.lit) burning += H.lamps.length;
    const F = H.d / 2, at = (x, z) => h.at(x, z), S = SIGN[o.id], add = (part, x, z, turn = 0, y = 0) => { const q = at(x, z); b.add(part, q[0], q[1], h.yaw + turn, 1, y); }; h.t = o.t; h.w = o.w; h.side = s;
    if (S && H.sign && (how.lit !== undefined || b.rnd() < (s && s.kind === 'main' ? .6 : .3))) add('high_sign_' + S, H.sign[0], F + .02, 0, H.sign[1] + .1);
    if (o.id === 'high_hard' && b.rnd() < .8) add('high_buckets', 1.7 * (b.rnd() < .5 ? 1 : -1), F + .5, b.rand(-.2, .2)); else if (o.id === 'high_cafe' && b.rnd() < .7) add('high_seats', -2, F + .62, b.rand(-.3, .3)); else if (o.id === 'high_grocer' && b.rnd() < .5) add('high_crates', -2.1, F + .5, b.rand(-.1, .1));
    if (o.id === 'high_laund' && h.lit) moves(b, how, 'high_drum', h, H.drum); else if (o.id === 'high_butcher') moves(b, how, 'high_swing', h, H.swing);
    if (o.id === 'high_pub') { if (H.board) add('high_sign_pub', H.board[0], F + .02, 0, H.board[1]); if (b.rnd() < .6) add('high_kegs', 7.4, -4.9, Q); }
    return h;
  }
  // The drum that still turns, the lamp that still swings. In the CORE they are life.js's (P.spot 'turns', 'swings' below); elsewhere they stand still.
  function moves(b, how, part, h, m) { if (!m || how.moves) return; const q = h.at(m.x, m.z), yaw = h.yaw + (m.yaw || 0); if (part === 'high_drum') b.whileLit(h.key, part, q[0], q[1], yaw, 1, m.y, 0, 0); else { b.add(part, q[0], q[1], yaw, 1, m.y); if (h.lit) b.whileLit(h.key, part + '_glow', q[0], q[1], yaw, 1, m.y); } }

  // The stretches of a side that no landmark takes: [[t0, t1], ...].
  const near = b => P.LANDMARKS.filter(m => Math.abs(m.x - b.x0 - 64) < 66 + m.r && Math.abs(m.z - b.z0 - 64) < 66 + m.r).map(m => [m.x - b.x0, m.z - b.z0, m.r]);
  function open(b, s, from, to, back, marks) {
    if (!marks.length) return to - from > 5 ? [[from, to]] : []; const out = []; let a = null;
    const clear = t => { for (const d of [.4, 6, 11.6]) { const p = s.at(t, s.edge + back + d); for (const m of marks) if ((m[0] - p.x) ** 2 + (m[1] - p.z) ** 2 < (m[2] + .3) ** 2) return false; } return true; };
    for (let t = from; t <= to + .01; t += .5) { const ok = clear(Math.min(t, to)); if (ok && a === null) a = t; if (a !== null && (!ok || t + .5 > to + .01)) { const e = ok ? to : t - .5; if (e - a > 5) out.push([a, e]); a = null; } } return out;
  }
  const clearOf = (marks, x, z, r) => { for (const m of marks) if ((m[0] - x) ** 2 + (m[1] - z) ** 2 < (m[2] + r) ** 2) return false; return true; };

  // A yard wall from t0 to t1 of a side, d metres from the middle of its street, in long pieces, the last of a stretch reaching
  // back over its neighbour; a gate where `gates` says.
  function wall(b, s, t0, t1, d, marks, gates = []) {
    const cuts = [t0, ...gates.flatMap(g => [g - GATE / 2, g + GATE / 2]), t1];
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const l = cuts[i + 1] - cuts[i], w = l < 9.6 ? 2.4 : l < 16 ? 9.6 : 16, n = w < 3 ? Math.floor(l / w) : Math.ceil(l / w - .1); if (l < 1.8) continue;
      for (let k = 0; k < Math.max(1, n); k++) { const p = s.at(n > 1 ? cuts[i] + w / 2 + (l - w) * k / (n - 1) : cuts[i] + l / 2, d + (k % 2) * .03); if (clearOf(marks, p.x, p.z, w / 2)) b.add(w > 12 ? 'high_wall' : w > 3 ? 'terr_wall' : b.rnd() < .08 ? 'wall_high_b' : 'wall_high', p.x, p.z, p.yaw + (b.rnd() < .5 && w > 3 ? Math.PI : 0)); }
    }
    for (const g of gates) { const p = s.at(g, d); if (clearOf(marks, p.x, p.z, 2)) b.add(b.rnd() < .75 ? 'gate_yard_open' : 'terr_wall_gate', p.x, p.z, p.yaw); }
  }

  /* ---------------------------------------------------------------- plots: a row opened toward the street */
  // Each: fn(b, k, lit), k.at(u, v): u metres along from the plot's middle, v from the back of the pavement into it.
  // k.add(part, u, v, turn, y): turn 0 looks at the street. `wide` is what it takes.
  const plotAt = (b, s, t, w) => { const at = (u, v) => { const p = s.at(t + u, s.edge + v); return [p.x, p.z, p.yaw]; }, k = { t, w, s, at, add(part, u, v, turn = 0, y = 0) { const p = at(u, v); b.add(part, p[0], p[1], p[2] + turn, 1, y); const q = P.PARTS.get(part); if (q.reach) b.reserve(p[0], p[1], q.reach); }, paint(ch, u, v, r, a = 1, soft = .6, set) { const p = at(u, v); b.paint(ch, p[0], p[1], r, a, soft, set); }, grave(u, v) { const p = at(u, v); b.grave(p[0], p[1]); }, lamp(id, part, u, v, y, power, reach, c = SODIUM) { const p = at(u, v); b.lamp(p[0], y, p[1], c, .8, { id, group: 'street', reach, power, live: b.rnd() < .2 ? 1 : 0 }); if (part) b.whileLit(id, part, p[0], p[1], p[2]); } }; b.strip('pave', ...at(0, -.5).slice(0, 2), ...at(0, 9).slice(0, 2), w / 2, .9, .5); return k; };
  const PLOTS = {
    // The rank: a hut, two cabs that wait nose to tail, a bench, a telephone.
    taxi: { wide: 17, make(b, k) {
      k.add('high_hut', -5.6, 7.6, -Q); const id = `tx${b.bx}:${b.bz}${k.s.id}`; k.add('car_saloon_b', -1.8, 2.3, Q); k.add('car_saloon_a', 3.4, 2.4, Q); k.add('bench', 1.6, 8.8, Math.PI * 0); k.add('phone_box', 6.8, 7.4, -.2); k.add('bin_street', -.6, 8.6); k.add('planter', 7.2, 3.2, .4);
      const h = k.at(-5.6, 7.6), a = h[2] - Q; b.whileLit(id, 'high_hut_glow', h[0], h[1], a); b.lamp(h[0], 1.95, h[1], WARM, .3, { id, group: 'house', reach: 9, power: .8, house: [b.x0 + h[0], b.z0 + h[1], a, 1, 1.65] }); k.paint('wet', 1, 4, 3.4); k.grave(4, 6); } },
    // Market stalls tied up for the week, one that nobody struck, bills on a board behind.
    stalls: { wide: 24, make(b, k) {
      for (let i = 0; i < 7; i++) { if (i === 3) continue; k.add('high_stall', -8.4 + (i % 4) * 4 + (i > 3 ? 1.4 : 0), i > 3 ? 10.6 : 5.6, b.rand(-.12, .12) + (b.rnd() < .5 ? Math.PI : 0)); } k.add('high_stall_up', 5.4, 5.2, b.rand(-.1, .1)); k.add('high_crates', 8.4, 5.8, .3); k.add('box_wood', 3.2, 6.4, .5); k.add('high_poster', 0, 15.2); k.add('litter', 2, 8, 1); k.add('bin_bags', -10.4, 9, .4);
      k.add('lamp_old', -1, 8); if (b.rnd() < .8) k.lamp(`st${b.bx}:${b.bz}${k.s.id}`, 'lamp_old_glow', -1, 8, 3.6, 1.1, 15); k.paint('cobble', 0, 9, 9, .9); k.paint('wet', 4, 7, 4); k.grave(-4, 8.2); k.grave(6, 9); } },
    // A house is gone. What is left stands behind boards, and the cinema that shut has its bills on them.
    hoarding: { wide: 20, make(b, k) {
      k.add(b.rnd() < .5 ? 'hoarding' : 'hoarding_b', -5.6, 1.6); k.add('high_poster', 1.6, 1.5); for (let i = 0; i < 2; i++) k.add('fence_sheet', 6.2 + i * 2.42, 1.4 + i * .1, b.rand(-.05, .05)); k.add('rubble_l', -3.6, 7.4, b.rnd() * 6); k.add('rubble_s', 3.4, 8, b.rnd() * 6); k.add('bush_b', 5.8, 9.4, b.rnd() * 6); k.add('bush_a', -7.2, 10, b.rnd() * 6); k.add('skip', 6.4, 5.4, .3);
      k.paint('mud', 0, 7.5, 7, .9); k.paint('wet', 1, 9, 3.4); k.paint('pave', 0, 8, 8, 0, .4, true); k.paint('yard', 0, 8, 8, 0, .4, true); k.grave(.6, 5.6); k.grave(5, 11); } },
    // The bakery's yard, open to the street: a chimney, its shed, a float that came back in the night.
    bakery: { wide: 19, make(b, k) {
      k.add('high_stack', -5.4, 9.6); k.add('high_shed', 4.6, 10.4, 0); k.add('milk_float', 2.2, 4.6, .5); k.add('high_crates', -1.6, 9.4, .2); k.add('high_crates', -2.4, 2.6, 1.3); k.add('pallet', 6.8, 6.6, .3); k.add('drum', 7.4, 8, 0); k.paint('yard', 0, 7, 8); k.paint('wet', 0, 5, 3.4); k.grave(0, 7.4); k.grave(-3, 5.6); } }
  };

  /* ---------------------------------------------------------------- hearts: the middle of a block, behind the yards */
  // Each: fn(b, R, k), R { x0, x1, z0, z1, cx, cz, w, d } the ground that is left; k.house(id, x, z, yaw, how) sets one if it fits.
  const tools = (b, marks, R) => ({
    marks, fits: (x, z, r) => x - r > R.x0 && x + r < R.x1 && z - r > R.z0 && z + r < R.z1 && clearOf(marks, x, z, r),
    house(id, x, z, yaw, how) { const H = house(id), c = Math.abs(Math.cos(yaw)) > .7, hx = (c ? H.w : H.d) / 2, hz = (c ? H.d : H.w) / 2; if (x - hx < R.x0 || x + hx > R.x1 || z - hz < R.z0 || z + hz > R.z1 || !clearOf(marks, x, z, Math.max(hx, hz))) return null; b.strip('grass', x, z - hz + 3, x, z + hz - 3, hx, 0, .4); return shop(b, null, { id, x, z, yaw, t: 0, w: H.w }, { ...how }); },
    put(part, x, z, yaw = 0, y = 0) { const p = P.PARTS.get(part); if (things > 404 || !this.fits(x, z, Math.min(p.keep || .4, 5)) || !b.free(x, z, Math.min(p.reach || .3, 4), .1)) return false; b.add(part, x, z, yaw, 1, y); if (p.reach) b.reserve(x, z, p.reach); return true; },
    // Something big that belongs where it is put, at the edge or not: only a landmark is in its way.
    set(part, x, z, yaw = 0) { const p = P.PARTS.get(part); if (!clearOf(marks, x, z, p.reach || 2)) return; b.add(part, x, z, yaw); b.reserve(x, z, p.reach || 2); },
    lamp(x, z, id) { if (!this.put('lamp_old', x, z)) return; if (b.rnd() < .2) return; b.lamp(x, 3.6, z, SODIUM, .85, { id: `y${b.bx}:${b.bz}${id}`, group: 'street', reach: 15, power: 1.1, live: b.rnd() < .15 ? 1 : 0 }); b.whileLit(`y${b.bx}:${b.bz}${id}`, 'lamp_old_glow', x, z); }
  });
  // The ground of all of it: a mask laid (or, v 0, taken away) as far as k of its half width.
  const flood = (b, R, ch, k = 1, v = 1) => { const m = Math.min(R.w, R.d) / 2 * k, l = Math.max(R.w, R.d) / 2 - m, c = R.w > R.d; b.strip(ch, R.cx - (c ? l : 0), R.cz - (c ? 0 : l), R.cx + (c ? l : 0), R.cz + (c ? 0 : l), m, v, .12, !v); };
  const HEARTS = {
    // A lane of setts between two rows of small shops and stores.
    mews(b, R, k) {
      const tall = R.d >= R.w, L = tall ? R.d : R.w, at = (u, v) => tall ? [R.cx + v, R.cz + u] : [R.cx + u, R.cz + v], half = 3.3; let a = at(-L / 2, 0), e = at(L / 2, 0); b.strip('cobble', a[0], a[1], e[0], e[1], half + .6, 1, .4); b.strip('yard', a[0], a[1], e[0], e[1], half, 0, .4, true); a = at(-L / 2, half - .5); e = at(L / 2, half - .5); b.strip('wet', a[0], a[1], e[0], e[1], .6, .9, .7);
      for (const side of [-1, 1]) { const [ids, left] = deal(b, Math.min(L - 8, 42), ['high_small', 'high_small_b', 'high_ware', 'high_small', 'high_ware', 'high_book'], [], false, 1); let u = -Math.min(L - 8, 42) / 2 + left / 2 + side * 1.5; for (const id of ids) { const H = house(id), p = at(u + H.w / 2, side * (half + .7 + H.d / 2)); k.house(id, p[0], p[1], tall ? -side * Q : side > 0 ? Math.PI : 0, { shut: .3 }); u += H.w; } }
      for (const u of [-L / 2 + 6, 0, L / 2 - 6]) { const p = at(u, half - .2); k.lamp(p[0], p[1], 'm' + (u | 0)); } for (const e of [-1, 1]) { const p = at(e * (L / 2 - 4.3), e * 12); k.set('high_lockups', p[0], p[1], tall ? (e > 0 ? Math.PI : 0) : -e * Q); } for (let i = 0; i < 4; i++) { const p = at(b.rand(-L / 2 + 5, L / 2 - 5), (i % 2 ? 1 : -1) * (half - .4)); k.put(b.pick(['bin_wheel', 'box_wood', 'drum', 'bin_bags', 'high_keg', 'bicycle']), p[0], p[1], b.rnd() * 6); } for (let i = 0; i < 3; i++) { const p = at(b.rand(-L / 2 + 4, L / 2 - 4), b.rand(-1, 1)); b.grave(p[0], p[1]); }
      for (let i = 0; i < 9 && things < 372; i++) { const p = at((i % 5 - 2) * L * .17 + b.rand(-2, 2), (i < 5 ? 1 : -1) * b.rand(half + 15.5, (tall ? R.w : R.d) / 2 - 2)); k.put(b.pick(['high_shed', 'clothes_line', 'high_shed', 'bush_a', 'tree_bare_b', 'high_crates', 'pallet', 'drum', 'bush_b']), p[0], p[1], (i % 2 ? Math.PI : 0) + (tall ? Q : 0) + b.rand(-.1, .1)); }
    },
    // Warehouses round a cobbled yard, a lorry that was being loaded.
    depot(b, R, k) {
      flood(b, R, 'cobble', .9); b.paint('wet', R.cx + 4, R.cz, 6, 1, .6); const flip = b.rnd() < .5 ? 1 : -1; for (const u of [-1, 0, 1]) { k.house('high_ware', R.cx + u * 11.02, flip > 0 ? R.z0 + 6.1 : R.z1 - 6.1, flip > 0 ? 0 : Math.PI, { lit: u === 0 ? .6 : .12 }); }
      k.put('lorry', R.cx - 3, R.cz + flip * 1.5, Q + .12); k.set('high_stack', R.x0 + 5, R.cz + flip * 8); k.put('high_shed', R.x0 + 9, R.cz + flip * 12, Q); for (const u of [-6, 3.2, 12.4]) k.set('high_lockups', R.cx + u, flip > 0 ? R.z1 - 4.4 : R.z0 + 4.4, flip > 0 ? Math.PI : 0); if (R.w > 54) { k.house('high_ware', R.x0 + 6.4, R.cz - flip * 9, Q, { lit: .5 }); k.set('high_wall', R.x1 - 14, R.cz + flip * 9, Q); k.put('milk_float', R.x1 - 9, R.cz + flip * 7, .3); } k.lamp(R.cx + 7, R.cz + flip * 3, 'd');
      for (let i = 0; i < 8; i++) k.put(b.pick(['pallet', 'drum', 'drum_b', 'box_wood', 'high_crates', 'pallet', 'high_kegs']), R.cx + b.rand(-.46, .46) * R.w, R.cz + b.rand(-.42, .42) * R.d, b.rnd() * 6); for (let i = 0; i < 4; i++) b.grave(R.cx + b.rand(-9, 9), R.cz + flip * b.rand(3, 9));
    },
    // The covered market has no cover any more: stalls in rows, struck and tied, and the board of the cinema that shut.
    market(b, R, k) {
      flood(b, R, 'cobble', .94); for (let i = 0; i < 4; i++) b.paint('wet', R.cx + b.rand(-14, 14), R.cz + b.rand(-9, 9), b.rand(2.4, 4.4), 1, .6);
      const cols = Math.min(6, Math.floor((R.w - 6) / 5.6)); for (const j of R.d > 62 ? [-1, 0, 1, -2] : [-1, 0, 1]) for (let i = 0; i < cols; i++) { if (b.rnd() < .2 || j < -1 && things > 372) continue; k.put(b.rnd() < .22 ? 'high_stall_up' : 'high_stall', R.cx + (i - (cols - 1) / 2) * 5.6 + b.rand(-.3, .3), R.cz + j * 7.6, (j > 0 ? Math.PI : 0) + b.rand(-.1, .1)); }
      if (R.d > 48) for (const u of [-1, 0, 1]) k.house('high_ware', R.cx + u * 11.02, R.z1 - 6.4, Math.PI, { lit: u ? .15 : .6 }); k.set('high_poster', R.cx, R.z0 + 1.6, 0); k.set('hoarding', R.cx - 9, R.z0 + 1.7, .05); k.lamp(R.cx - 8.4, R.cz - 3.8, 'a'); k.lamp(R.cx + 8.4, R.cz + 3.8, 'b'); for (let i = 0; i < 6; i++) k.put(b.pick(['box_wood', 'high_crates', 'litter', 'bin_bags', 'trolley']), R.cx + b.rand(-12, 12), R.cz + b.rand(-10, 10), b.rnd() * 6); for (let i = 0; i < 4; i++) b.grave(R.cx + b.rand(-10, 10), R.cz + 3.2 * (i % 2 ? 1 : -1));
    },
    // Three houses' width of nothing: rubble, water, what grows in it.
    ruin(b, R, k) {
      const m = Math.min(R.w, R.d); flood(b, R, 'yard', .96, 0); flood(b, R, 'mud', .8); b.paint('grass', R.cx + 9, R.cz + 8, m * .3, .9, .7); b.paint('grass', R.cx - 12, R.cz - 9, m * .22, .9, .7); b.paint('wet', R.cx - 3, R.cz + 2, 5.4, 1, .6); k.set('terr_stubs', R.cx + 6, R.cz - 7, b.rand(-.1, .1)); k.set('terr_stubs', R.cx - 12, R.cz + 11, Q + b.rand(-.1, .1)); k.set('high_wall', R.cx + 14, R.cz + 3, Q + .04); for (const e of [-1, 1]) k.set(e > 0 ? 'hoarding' : 'hoarding_b', R.cx + e * 8, R.z0 + 1.6, 0); for (let i = 0; i < 3; i++) k.put('rubble_l', R.cx + b.rand(-.36, .36) * R.w, R.cz + b.rand(-.34, .34) * R.d, b.rnd() * 6); for (let i = 0; i < 12; i++) k.put(b.pick(['rubble_s', 'bush_a', 'bush_b', 'weeds', 'weeds', 'drum', 'wall_high_b']), R.cx + b.rand(-.45, .45) * R.w, R.cz + b.rand(-.45, .45) * R.d, b.rnd() * 6);
      for (let i = 0; i < 5; i++) k.put('fence_sheet', R.cx - 6 + i * 2.44, R.z1 - 1.4, b.rand(-.05, .05)); k.put('car_burnt', R.cx - 8, R.cz - 6, b.rnd() * 6); k.lamp(R.cx + 3, R.cz + 9, 'r'); for (let i = 0; i < 5; i++) b.grave(R.cx + b.rand(-12, 12), R.cz + b.rand(-9, 9));
    },
    // Cleared for cars: cinders, puddles, a man's hut, and more cars than people who will come for them.
    cars(b, R, k) {
      const m = Math.min(R.w, R.d); flood(b, R, 'gravel', .92); for (let i = 0; i < 4; i++) b.paint('wet', R.cx + b.rand(-12, 12), R.cz + b.rand(-9, 9), b.rand(2, 4), 1, .6); const list = P.CARS ? P.CARS.parked : ['car_saloon_a'];
      for (const v of R.d > 58 ? [-6.5, 6.5, -18, 18] : [-6.5, 6.5]) for (let u = -4; u <= 4; u++) if (b.rnd() < (Math.abs(v) > 9 ? .42 : .55) && (Math.abs(v) < 9 || things < 378)) k.put(b.rnd() < .08 ? 'car_burnt' : b.pick(list), R.cx + u * 2.7, R.cz + v, (v > 0 ? Math.PI : 0) + b.rand(-.06, .06)); k.put('high_hut', R.x0 + 3, R.cz, 0); for (const u of [-10, -.6, 8.8]) k.set('high_lockups', R.cx + u, R.z1 - 3.4, Math.PI); k.set('hoarding_b', R.cx + 6, R.z0 + 1.4, 0); k.put('trolley', R.cx + 2, R.cz + 1, 1); k.lamp(R.cx - 3, R.cz, 'c'); k.lamp(R.cx + 9, R.cz, 'e'); for (let i = 0; i < 4; i++) b.grave(R.cx + b.rand(-11, 11), R.cz + b.rand(-2, 2));
    },
    // Gardens the shopkeepers shared: planes, a bench, washing, sheds along the wall.
    green(b, R, k) {
      const m = Math.min(R.w, R.d); flood(b, R, 'yard', .97, 0); flood(b, R, 'grass', .97, .95); b.strip('gravel', R.x0, R.cz, R.x1, R.cz, 1.1, .9, .5); b.paint('mud', R.cx + 5, R.cz + 3, 6, .8, .7); for (const [u, v, id] of [[-.28, -.26, 'tree_plane_a'], [.26, .24, 'tree_plane_b'], [.3, -.3, 'tree_bare_a']]) k.put(id, R.cx + u * R.w, R.cz + v * R.d, b.rnd() * 6);
      k.put('bench', R.cx - 3, R.cz + 1.8, Math.PI); k.put('bench_b', R.cx + 4, R.cz - 1.8, 0); k.lamp(R.cx, R.cz + 1.7, 'g'); for (let i = 0; i < 3; i++) k.put('high_shed', R.cx + (i - 1) * 7, R.z1 - 1.8, Math.PI); for (let i = 0; i < 2; i++) k.put(b.pick(['clothes_line', 'clothes_line_b']), R.cx - 7 + i * 13, R.cz - 6, b.rand(-.2, .2)); for (let i = 0; i < 9; i++) k.put(b.pick(['leaves', 'leaves', 'bush_a', 'weeds', 'hedge_wild', 'litter_b']), R.cx + b.rand(-.42, .42) * R.w, R.cz + b.rand(-.4, .4) * R.d, b.rnd() * 6); for (let i = 0; i < 5; i++) b.grave(R.cx + b.rand(-12, 12), R.cz + b.rand(3, 8) * (i % 2 ? 1 : -1));
    }
  };
  // What a block is: its middle, the plot that opens one of its side streets, whether one side is the parade of 1964.
  const BLOCKS = [['mews', 'taxi'], ['depot', 'stalls'], ['cars', null, 'parade'], ['market', 'hoarding'], ['ruin', 'bakery'], ['green', 'stalls'], ['mews', 'hoarding', 'parade'], ['depot', 'taxi'], ['green', 'bakery']];
  const THERE = { '0,0': ['depot', 'stalls'], '-1,0': ['mews', 'hoarding'], '-1,1': ['depot', 'taxi'], '0,1': ['market', 'bakery'], '0,-1': ['green', 'taxi'], '-1,-1': ['cars', 'stalls'], '-1,2': ['ruin', null, 'parade'], '0,2': ['mews', 'taxi'] };

  /* ---------------------------------------------------------------- the first fronts, the same in every run */
  // Lists run along the side, north to south; from: 'n' they start at the crossing in the north, 's' they end at the one in the
  // south. [house, lit, { v, key, stand, moves }]. Warm, grey and green windows take turns; the pub closes the view on the right.
  const CORE = {
    '-1,1': { side: 1, end: 'n', row: [['high_dress', 1, { v: 'a' }], ['high_smoke', 0], ['high_tv', 1, { v: 'a' }], ['high_shut', 0], ['high_grocer', 1, { v: 'a' }], ['high_arch', 1], ['high_pawn', 0]] },
    '0,1': { side: 3, end: 'n', row: [['high_chem', 1, { v: 'a' }], ['high_toy', 0], ['high_laund', 1, { v: 'a', moves: true }], ['high_barber', 0], ['high_cafe', 1, { v: 'a' }], ['high_book', 0], ['high_chip', 1, { v: 'a' }], ['high_arch', 0]] },
    '-1,0': { side: 1, end: 's', row: [['high_shoe', 0], ['high_hard', 1, { v: 'a', key: true, place: 'the ironmonger\'s in the High Street' }], ['high_smoke', 0], ['high_butcher', 1, { v: 'a', moves: true }], ['high_pawn', 0], ['high_arch', 1], ['high_book', 1], ['high_bank', 1, { v: 'a' }]] },
    '0,0': { side: 3, end: 's', row: [['high_tv', 0], ['high_shoe', 0], ['high_barber', 1, { v: 'a' }], ['high_arch', 0], ['high_laund', 0, { v: 'b' }], ['high_grocer', 1, { v: 'b' }], ['high_pub', 1, { v: 'a', stand: true, place: 'the corner house in the High Street' }]] }
  };
  const sum = ids => ids.reduce((n, id) => n + house(id).w, 0), nameOf = (key, i) => `high:${key}:${i}`;
  function core(key, s) { const C = CORE[key], ids = C.row.map(r => r[0]); return stand(s, ids, C.end === 'n' ? s.from : s.to - sum(ids)); }
  for (const key of Object.keys(CORE)) {
    const [bx, bz] = key.split(',').map(Number), b = { bx, bz, x0: bx * BLOCK, z0: bz * BLOCK }, C = CORE[key];
    core(key, P.sides(b)[C.side]).forEach((o, i) => {
      const [id, lit, h = {}] = C.row[i], H = house(id), c = Math.cos(o.yaw), n = Math.sin(o.yaw), at = (x, z) => ({ x: b.x0 + o.x + x * c + z * n, z: b.z0 + o.z + z * c - x * n }), lamp = nameOf(key, i);
      if (h.key) P.spot('key', { ...at(H.keys[0], H.keys[2] + .07), y: H.keys[1], yaw: o.yaw, place: h.place, lamp }); if (h.stand) P.spot('stand', { ...at(-3.3, 1.7), yaw: o.yaw, place: h.place, lamp });
      if (h.moves) { const m = H.drum || H.swing; P.spot(H.drum ? 'turns' : 'swings', { ...at(m.x, m.z), y: m.y, yaw: o.yaw + (m.yaw || 0), part: H.drum ? 'high_drum' : 'high_swing', glow: H.drum ? null : 'high_swing_glow', lamp, place: 'high' }); }
    });
  }

  /* ---------------------------------------------------------------- a block */
  // (A block holds 420 things at most: they are counted as they come, and clutter and yards get what is left.)
  let things = 0; const counting = t => { things = 0; return Object.freeze({ ...t, add(...a) { things++; t.add(...a); }, put(...a) { const done = t.put(...a); if (done) things++; return done; } }); };
  function make(given) {
    burning = 0; const b = counting(given);
    const sides = P.sides(b), key = b.bx + ',' + b.bz, marks = near(b), C = CORE[key], [heart, plot, parade] = THERE[key] || BLOCKS[(((b.bx * 2 + b.bz * 5) % 9) + 9) % 9];
    // The rank of a side: whoever is higher has the corner. The parade gives way to all, being set back.
    const rank = sides.map((s, i) => !lives(s) ? -1 : (s.kind === 'main' ? 30 : s.kind === 'lane' ? 10 : 20) + (C && C.side === i ? 5 : 0) - i), low = rank.map((r, i) => [r, i]).filter(r => r[0] > 0).sort((p, q) => p[0] - q[0]).map(r => r[1]);
    const modern = parade && low.length > 1 && sides[low[0]].kind !== 'main' ? low[0] : -1, holed = plot && low.find(i => i !== modern && sides[i].kind !== 'main'), built = [], back = i => i === modern ? 8.4 : 0; if (modern >= 0) rank[modern] = 1; let dug = false;
    const own = (i, j) => rank[i] > rank[j];
    // Only one corner of a block has the pub: where a row that owns its corner ends the right way round (its flank to the crossing).
    const PUB = [[3, 0], [0, 1], [1, 1], [2, 1]], corner = C ? -1 : b.rnd() < .62 ? [0, 1, 2, 3].filter(i => rank[i] > 9 && lives(sides[PUB[i][0]]) && own(i, PUB[i][0]))[0] ?? -1 : -1;

    sides.forEach((s, i) => {
      if (s.kind === 'rail') { if (P.rail) P.rail(b, s); return; } if (s.kind === 'motorway') { if (P.motorway) P.motorway(b, s); return; } if (!s.kind) return;
      const [before, after] = i % 2 ? [0, 2] : [3, 1], room = j => own(i, j) || rank[j] < 0 ? 0 : (j === modern ? 8.4 : 0) + DEEP + GATE, houses = []; let from = s.from + room(before), to = s.to - room(after);
      const place = (list, how) => { for (const o of list) { if (!clearOf(marks, o.x, o.z, Math.min(o.w, house(o.id).d) / 2)) continue; const h = shop(b, s, o, how && how(o)); if (h) houses.push(h); } };
      // The gate beside the corner house of the street that has the corner: the way into the yards.
      for (const e of [0, 1]) { const j = e ? after : before; if (own(i, j) || rank[j] < 0) continue; const p = s.at(e ? to + GATE / 2 : from - GATE / 2, s.edge + .2); if (clearOf(marks, p.x, p.z, 2)) b.add(b.rnd() < .7 ? 'gate_yard_open' : 'terr_wall_gate', p.x, p.z, p.yaw); }
      if (C && C.side === i) {
        const list = core(key, s); list.forEach((o, n) => { const [, lit, h = {}] = C.row[n], it = shop(b, s, o, { lit, v: h.v, moves: h.moves, name: nameOf(key, n), shut: lit ? .25 : .5 }); if (it) houses.push(it); }); const end = C.end === 'n' ? list[list.length - 1].t + list[list.length - 1].w / 2 : null; if (end !== null) from = end; else to = from; }
      else if (corner === i) { const e = PUB[i][1], H = house('high_pub'); place(stand(s, ['high_pub'], e ? to - H.w : from), () => ({ lit: .75 })); if (e) to -= H.w; else from += H.w; }
      const last = C && C.side === i ? C.row.map(r => r[0]) : [];
      if (i === modern) { const n = Math.min(7, Math.floor((to - from) / 7.2)), t0 = (from + to) / 2 - n * 3.6; place(stand(s, Array.from({ length: n }, () => b.pick(HIGH.parade)), t0, 8.4)); forecourt(b, s, t0, t0 + n * 7.2, marks); }
      else for (let [a, e] of open(b, s, from, to, 0, marks)) {
        if (i === holed && !dug && e - a > PLOTS[plot].wide + 12) { const w = PLOTS[plot].wide, t = a + (e - a - w) * (.35 + b.rnd() * .3), mid = s.at(t + w / 2, s.edge + 7); if (clearOf(marks, mid.x, mid.z, w / 2)) { dug = true; PLOTS[plot].make(b, plotAt(b, s, t + w / 2, w)); fill(b, s, a, t, last, place, houses); fill(b, s, t + w, e, last, place, houses); continue; } }
        fill(b, s, a, e, last, place, houses);
      }
      built[i] = houses; P.pave(b, s); P.clutter(b, s, { doors: houses, many: (s.kind === 'main' ? 1 : .55) * (things > 225 ? .4 : 1) }); for (const o of C && C.side === i ? (b.bz ? [{ from: 9, to: 25, chance: .5 }, { from: 70, chance: .4 }] : [{ chance: .2 }]) : [{ chance: s.kind === 'main' ? .42 : .34 }]) P.parked(b, s, o);   // (nothing stands before the first fronts one sees)
    });

    // Behind the rows: a wall with its gates, and between it and the houses whatever does not go into a shop.
    const deep = i => !built[i] ? 0 : back(i) + DEEP + YARD, inner = i => sides[i].at(64, (sides[i].edge || 1.5) + deep(i)), R = { z0: inner(0).z, x1: inner(1).x, z1: inner(2).z, x0: inner(3).x };
    // (The two highest streets come first, and the parade: they have a yard each. The others get their wall if there is room for it.)
    const first = i => low.indexOf(i) >= low.length - 2 || i === modern;
    for (const i of [...low.filter(first), ...low.filter(i => !first(i))]) {
      const s = sides[i]; if (!built[i] || !first(i) && things > 338) continue; const [before, after] = i % 2 ? [0, 2] : [3, 1], a = (built[before] ? s.from + deep(before) : s.from) + .2, e = (built[after] ? s.to - deep(after) : s.to) - .2, arch = built[i].filter(h => h.id === 'high_arch').map(h => h.t - (i === 0 || i === 3 ? -1.05 : 1.05)), gates = arch.length ? arch : [a + (e - a) * b.rand(.3, .7)];
      wall(b, s, a, e, s.edge + deep(i), marks, gates.filter(g => g > a + 3 && g < e - 3)); if (first(i)) yards(b, s, built[i], built.flat(), marks, C && C.side === i);
    }
    Object.assign(R, { x0: R.x0 + .6, x1: R.x1 - .6, z0: R.z0 + .6, z1: R.z1 - .6 }); Object.assign(R, { cx: (R.x0 + R.x1) / 2, cz: (R.z0 + R.z1) / 2, w: R.x1 - R.x0, d: R.z1 - R.z0 }); if (R.w > 24 && R.d > 24) HEARTS[heart](b, R, tools(b, marks, R));
    // One block in four has something worth looking for, in the back room of one of its shops.
    if (b.rnd() < .27) { const all = built.flat().filter(h => h && house(h.id).finds.length); if (all.length) { const h = b.pick(all), f = b.pick(house(h.id).finds), q = h.at(f[0], f[1]); b.loot(b.pick(['ammo', 'ammo', 'med', 'cells']), q[0], q[1]); } }
    if (b.bx === 0 && (b.bz === 0 || b.bz === 1)) over(b);
  }
  // A stretch of a row. What is left over becomes one passage beside a house, or nothing one sees.
  function fill(b, s, a, e, last, place, houses) {
    if (e - a < 5.4) return; const main = s.kind === 'main', whole = main || b.rnd() < (s.kind === 'lane' ? .2 : .36), pool = main ? SHOPS : SIDE; let to = e; if (!whole && e - a > 40) to = a + (e - a) * b.rand(.42, .68);
    const [ids, left] = deal(b, to - a, pool, last); if (!ids.length) return; const list = stand(s, ids, a, 0, left < 1.2 ? left / Math.max(1, ids.length - 1) : 0);
    if (left >= 1.2) { const k = 1 + (b.rnd() * (ids.length - 1) | 0); list.slice(k).forEach(o => { const p = s.at(o.t += left, s.edge + house(o.id).d / 2); o.x = p.x; o.z = p.z; o.yaw = p.yaw; }); }
    place(list); if (to < e - 3) wallAlong(b, s, to + .1, e); for (const o of list) last.push(o.id);
  }
  // Where no house stands a wall keeps the line of the street, set a hand's breadth back.
  function wallAlong(b, s, a, e) { const g = e - a > 14 ? [(a + e) / 2] : []; wall(b, s, a, e, s.edge + .25, [], g); for (let t = a + 5; t < e - 4; t += b.rand(12, 20)) { const p = s.at(t, s.edge + b.rand(2.4, 6)); b.add(b.pick(['bush_a', 'tree_bare_b', 'bush_b', 'high_shed']), p.x, p.z, p.yaw + b.rand(-.2, .2)); } }
  // Before the parade: slabs, tubs, cars nosing up to the kerb.
  function forecourt(b, s, t0, t1, marks) {
    for (let t = t0; t < t1; t += 12) { const p = s.at(Math.min(t + 6, t1), s.edge + 4), x = p.x, z = p.z; b.paint('pave', x, z, 8, .95, .5); } for (let t = t0 + 4; t < t1 - 2; t += b.rand(9, 14)) { const p = s.at(t, s.edge + 1.6); if (clearOf(marks, p.x, p.z, 1)) b.add('planter', p.x, p.z, b.rnd()); }
    const list = P.CARS ? P.CARS.parked : ['car_saloon_a']; for (let t = t0 + 6; t < t1 - 4; t += b.rand(6, 16)) { const p = s.at(t, s.edge + 3.2); if (clearOf(marks, p.x, p.z, 2.6)) b.add(b.pick(list), p.x, p.z, p.yaw + Math.PI + b.rand(-.08, .08)); } for (const u of [.25, .75]) { const p = s.at(t0 + (t1 - t0) * u, s.edge + 5.6); if (b.rnd() < .8) b.add(b.pick(['bench', 'post_box', 'high_stall', 'trolley']), p.x, p.z, p.yaw); b.grave(p.x, p.z - .8); }
  }
  // The strip between the houses and their wall: sheds, bins, empties, a line of washing.
  const REAR = { high_pub: ['high_kegs', 'high_kegs', 'barrels'], high_cafe: ['bin_bags', 'high_crates'], high_chip: ['bin_open', 'drum'], high_grocer: ['high_crates', 'pallet'], high_butcher: ['bin_wheel', 'bin_wheel'], high_smoke: ['high_crates'], high_hard: ['pallet', 'high_buckets'] };
  // (Behind the first fronts the player looks for his key: there it is fuller, and a lamp burns where the way through comes out.)
  const within = (o, q, r) => { const H = house(o.id), c = Math.abs(Math.cos(o.yaw)) > .7; return Math.abs(q[0] - o.x) < (c ? H.w : H.d) / 2 + r && Math.abs(q[1] - o.z) < (c ? H.d : H.w) / 2 + r; };
  function yards(b, s, houses, rows, marks, full) {
    let n = 0, lamp = false; for (const h of houses) { const H = house(h.id), D = H.d; b.paint('grass', h.x, h.z, 7, 0, 1);
      if (!lamp && (h.id === 'high_arch' && (full || b.rnd() < .5) || full && n > 2)) { lamp = true; const q = h.at(h.id === 'high_arch' ? 1.6 : 0, -D / 2 - .02), a = h.yaw + Math.PI, id = `yd${b.bx}:${b.bz}${s.id}`; b.add('lamp_wall', q[0], q[1], a, 1, 2.75); if (full || b.rnd() < .8) { b.lamp(q[0] + Math.sin(a) * .42, 3.11, q[1] + Math.cos(a) * .42, SODIUM, .7, { id, group: 'street', reach: 13, power: .7, live: b.rnd() < .25 ? 1 : 0 }); b.whileLit(id, 'lamp_wall_glow', q[0], q[1], a, 1, 2.75); } }
      if (h.id === 'high_arch' || n > (full ? 10 : 5) || !full && things > 300 || b.rnd() < (full ? .1 : .5)) continue; const u = b.rand(-.3, .3) * H.w, q = h.at(u, -D / 2 - b.rand(2.6, 4.6)); if (!clearOf(marks, q[0], q[1], 1.6) || rows.some(o => o !== h && within(o, q, 1.5))) continue;
      const list = (REAR[h.id] || []).filter(p => P.PARTS.has(p)), part = list.length && b.rnd() < .75 ? b.pick(list) : b.pick(['high_shed', 'bin_wheel', 'high_shed', 'clothes_line', 'box_wood', 'bush_a', 'bin_bags', 'high_crates']); b.add(part, q[0], q[1], h.yaw + Math.PI + b.rand(-.1, .1)); b.reserve(q[0], q[1], P.PARTS.get(part).reach || .5); n++; if (n % 3 === 0) { const g = h.at(-u, -D / 2 - 2.2); b.grave(g[0], g[1]); } }
  }
  // Bulbs across the High Street, and the clock over it: where the street is seen from the bus. (The border of the blocks runs down its middle.)
  function over(b) {
    for (const [z, y] of b.bz ? [[25, 6.5], [43, 6.3]] : [[73, 6.4], [98, 6.6]]) { const id = `bulbs${b.bz}:${z}`; b.add('high_string', 0, z, 0, 1, y); b.whileLit(id, 'high_string_glow', 0, z, 0, 1, y); b.lamp(0, y - 1.3, z, WARM, 0, { id, group: 'street', reach: 13, power: .55 }); }
    const s = P.sides(b)[3], p = s.at(b.bz ? s.from + 5.9 : 84, s.edge - .04); b.add('high_clock', p.x, p.z, p.yaw, 1, 5.1); if (b.bz) { b.whileLit('clock' + b.bz, 'high_clock_glow', p.x, p.z, p.yaw, 1, 5.1); b.lamp(p.x - .74, 4.5, p.z, WARM, 0, { id: 'clock' + b.bz, group: 'street', reach: 7, power: .3 }); }
  }

  P.land('high', { name: 'The High Street', ground: { grass: .04, mud: .1, wet: .42, yard: .85, gravel: .08 }, make });
  P.HIGHSTREET = Object.freeze({ HEARTS: Object.keys(HEARTS), PLOTS: Object.keys(PLOTS), CORE });
  return P;
});
