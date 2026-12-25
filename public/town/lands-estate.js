// The Folded Town's estate: how its slabs, towers and garage courts are set out. A block here has no rows along its streets:
// long houses stand at angles on trodden grass, paths go round it and feet have gone across. One of ten compositions (COMPOSE
// below) says what stands there and what one walks up to; towers stand where TOWERS says, the same in every run, for one
// steers by them. At the end the flats, a place of the story. Plans: parts-estate.js. Contracts: docs/TOWN.md.
//
//   P.slab(b, 'abSab', x, z, yaw, o) -> { at(u, v) -> [x, z], L, homes, stair } or null     a slab out of bays a, b and stair
//        towers S, its middle at (x, z), its decks looking along yaw. o: { skin: 1 | 2, lit (share of its bays), decks (share of
//        its lamps that burn), shut, name (its lamps' ids begin with it; a landmark must give one), force }. at: its own metres.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-estate.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, HALF = PI / 2, { BLOCK } = P, E = P.ESTATE, SODIUM = [1, .52, .14], DECK = [1, .6, .22], COLD = [.78, 1, .72], lives = s => !!s.kind && s.kind !== 'rail' && s.kind !== 'motorway';
  const frame = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (u, v) => [x + u * c + v * s, z + v * c - u * s]; };

  // What a block has been given so far: it may hold 420 things and 60 lamps.
  let lamps = 0, things = 0;
  const counting = t => { lamps = things = 0; return Object.freeze({ ...t, add(...a) { things++; t.add(...a); }, put(...a) { const ok = t.put(...a); if (ok) things++; return ok; }, lamp(...a) { lamps++; t.lamp(...a); } }); };
  // A landmark's tools have neither free() nor reserve(): there everything stands where it is put.
  const landmark = t => { lamps = things = 0; return Object.freeze({ ...t, bx: Math.floor(t.x0 / BLOCK), bz: Math.floor(t.z0 / BLOCK), free: () => true, reserve() { }, put(...a) { t.add(...a); return true; } }); };

  /* ---------------------------------------------------------------- a slab */
  const wide = t => t === 'S' ? E.STAIR.w : E.BAY;
  function slab(b, plan, x, z, yaw, { skin = 1, lit = .4, decks = .8, shut = .5, name = null, force = false } = {}) {
    let L = 0; for (const t of plan) L += wide(t); const at = frame(x, z, yaw), end = L / 2 + E.END.w / 2, key = name || `e${b.bx}:${b.bz}:${Math.round(x)}:${Math.round(z)}`;
    if (!force) for (let u = -L / 2; u <= L / 2 + .1; u += L / Math.ceil(L / 5)) for (const v of [-4.6, .7, 6]) { const q = at(u, v); if (!b.free(q[0], q[1], 1, .6)) return null; }
    // the ground first: bare under it, flags where the front doors are, mud where the balconies drip
    const strip = (ch, v, half, k, soft = .4, over = 0) => { const p = at(-L / 2 - over, v), q = at(L / 2 + over, v); b.strip(ch, p[0], p[1], q[0], q[1], half, k, soft); };
    strip('grass', .8, 6.4, 0, .5); strip('pave', 5.9, 1.7, 1, .4, 1); strip('mud', -5.4, 1.5, .75, .7); strip('wet', 6.3, .8, .8, .9); strip('pave', 0, 4, .7, .3);
    const homes = [], out = { at, L, homes, stair: null, key, yaw }; let u = -L / 2, i = 0, burning = false, id = '';
    for (const t of plan) {
      const w = wide(t), m = u + w / 2; u += w;
      if (t === 'S') { const p = at(m, E.STAIR.z), h = P.put(b, 'esta_stair', p[0], p[1], yaw, { force: true, lit: lamps > 42 ? 0 : decks > 0 ? .75 : .5, name: `${key}:s${i}` }); out.stair = { ...h, u: m }; const g = at(m, -6.4), f = at(m, 8.4); b.grave(g[0], g[1]); b.strip('pave', ...at(m, 5), ...f, 1.4, 1, .4); b.strip('grass', ...at(m, 5), ...f, 1.5, 0, .4); continue; }
      const p = at(m, 0), v = b.rnd() < .55 ? 'a' : 'b', h = P.put(b, skin === 2 ? 'esta_a2' : `esta_${t}`, p[0], p[1], yaw, { force: true, lit: lamps > 34 ? 0 : lit, v, shut, name: `${key}:${i}` }); h.u = m; h.kind = t; homes.push(h);
      // the television of one variant was never turned off: in a dark flat it is all the light there is
      if (v === 'a' && !h.lit && lamps < 40 && b.rnd() < .6) { const T = E.TV[t], q = at(m + T[0], T[2]); b.lamp(q[0], T[1], q[1], [.42, .62, .85], .01, { id: `${key}:tv${i}`, group: 'house', reach: 7, power: .75, live: 1 }); }
      // the decks' lamps: one light for two bays, a row of bulkheads on each
      if (i % 2 === 0 || !id) { id = `${key}:d${i}`; burning = b.rnd() < decks && lamps < 46; if (burning) { const q = at(m, 5); b.lamp(q[0], 4.7, q[1], DECK, .01, { id, group: 'street', reach: 13, power: 2.3, live: b.rnd() < .12 ? 1 : 0 }); } }
      if (burning) b.whileLit(id, 'esta_decks', p[0], p[1], yaw); i++;
    }
    const murals = b.rnd() < .5; for (const e of [-1, 1]) { const p = at(e * end, E.END.z); b.add(murals === e > 0 ? 'esta_end' : 'esta_end_b', p[0], p[1], yaw + (e > 0 ? 0 : PI)); }
    if (b.chance(.28) && homes.length) { const h = b.pick(homes), q = at(h.u - 1.5, -2.9); b.loot(b.pick(['ammo', 'med', 'cells']), q[0], q[1]); }
    return out;
  }

  /* ---------------------------------------------------------------- what stands between */
  // The composition's own metres: (0, 0) the block's middle, turned by quarters: u to the right, v toward its open side.
  function lampAt(b, x, z, yaw, id, burns = true, kind = 'lamp_steel', power = 1) {
    if (!b.free(x, z, .3, .3)) return; const L = P.LAMPS[kind]; b.add(burns ? kind : P.PARTS.has(kind + '_dead') ? kind + '_dead' : kind, x, z, yaw); b.reserve(x, z, .4); if (!burns || lamps > 52) return;
    b.lamp(x + Math.sin(yaw) * L.out, L.y, z + Math.cos(yaw) * L.out, SODIUM, L.size, { id, group: 'street', reach: L.reach, power: L.power * power, live: b.rnd() < .12 ? 1 : 0 }); b.whileLit(id, kind + '_glow', x, z, yaw);
  }
  let walks = [];                                         // where people go in the block at hand: [x, z, x1, z1]
  function path(b, pts, half = .95) { for (let i = 0; i + 1 < pts.length; i++) { walks.push([...pts[i], ...pts[i + 1]]); b.strip('grass', ...pts[i], ...pts[i + 1], half + .15, 0, .3); b.strip('pave', ...pts[i], ...pts[i + 1], half, 1, .25); } }
  // Where everybody has walked instead.
  function trod(b, p, q) { walks.push([...p, ...q]); b.strip('grass', ...p, ...q, .75, .1, .8); b.strip('mud', ...p, ...q, .55, .85, .7); const m = b.rand(.3, .7), x = p[0] + (q[0] - p[0]) * m, z = p[1] + (q[1] - p[1]) * m; b.paint('wet', x, z, 1.1, 1, .7); }
  function tree(b, x, z) { if (b.put('esta_tree', x, z, b.rnd() * 6.3, b.rand(.85, 1.15), 0, b.rand(-.06, .06), b.rand(-.06, .06))) b.paint('mud', x, z, 1.1, .8, .6); }
  function rails(b, p, q, miss = .15) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.floor(L / 4.8), yaw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]); for (let i = 0; i < n; i++) { if (b.rnd() < miss) continue; const t = (i + .5) / n, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; if (b.free(x, z, 1.2, .3)) b.add('esta_rail', x, z, yaw, 1, 0, 0, b.rnd() < .1 ? b.rand(-.05, .05) : 0); } }
  // Hard standing: L along yaw's right, W deep; the bays painted on one side of it, cars in some.
  function carpark(b, x, z, yaw, L, W, { cars = 4, burnt = true, light = true, name = 'c' } = {}) {
    const at = frame(x, z, yaw), half = W / 2, h2 = Math.min(half, L / 2), p = at(-L / 2 + h2 * .6, 0), q = at(L / 2 - h2 * .6, 0); b.strip('grass', ...p, ...q, half + .6, 0, .3); b.strip('yard', ...p, ...q, half + .3, 1, .25); for (let i = 0; i < 3; i++) { const e = at(b.rand(-L / 2, L / 2), b.rand(-half, half)); b.paint('wet', e[0], e[1], b.rand(1.4, 2.8), 1, .6); }
    const n = Math.max(1, Math.floor(L / 12.4)); for (let i = 0; i < n; i++) { const e = at((i - (n - 1) / 2) * 12.2, -half + 2.6); if (b.free(e[0], e[1], 2, .2)) b.add('esta_lines', e[0], e[1], yaw); }
    const bays = []; for (let i = 0; i < n * 5; i++) bays.push((i - (n * 5 - 1) / 2) * 2.4); const fire = burnt ? Math.floor(b.rnd() * bays.length) : -1;
    for (let i = 0, left = cars, before = ''; i < bays.length; i++) { const e = at(bays[i], -half + 2.7); if (i === fire) { if (b.free(e[0], e[1], 1, .2)) { b.add('car_burnt', e[0], e[1], yaw + b.rand(-.1, .1)); b.reserve(e[0], e[1], 1.6); b.paint('mud', e[0], e[1], 3, .8, .6); } continue; } if (left > 0 && b.rnd() < cars / bays.length * 1.3 && b.free(e[0], e[1], 1, .2)) { const l = P.CARS.parked; let car = b.pick(l); if (car === before) car = l[(l.indexOf(car) + 1) % l.length]; before = car; P.car(b, car, e[0], e[1], yaw + (b.rnd() < .5 ? 0 : PI) + b.rand(-.04, .04)); b.reserve(e[0], e[1], 1.2); left--; } }
    if (light) { const e = at(L / 2 - 1, half + .8); lampAt(b, e[0], e[1], yaw + PI, `${name}${b.bx}:${b.bz}`, b.rnd() < .85); }
    const g = at(0, half * .4); b.grave(g[0], g[1]); return at;
  }
  // Two rows of lock-ups across a yard; o.what: what the open one of a row holds. (x, z) the yard's middle, yaw along it.
  function lockups(b, x, z, yaw, { many = 2, gap = 9, both = true, lit = .8 } = {}) {
    const at = frame(x, z, yaw), G = E.GARAGES + .25, L = many * G; b.strip('grass', ...at(-L / 2 + 4, 0), ...at(L / 2 - 4, 0), gap / 2 + 6, 0, .2); b.strip('yard', ...at(-L / 2 + 3, 0), ...at(L / 2 - 3, 0), gap / 2 + 1, 1, .2); b.strip('wet', ...at(-L / 2 + 2, .5), ...at(L / 2 - 2, -.5), 1, 1, .8); const open = [], taken = [];
    for (const e of both ? [-1, 1] : [-1]) for (let i = 0; i < many; i++) { const u = (i - (many - 1) / 2) * G, p = at(u, e * (gap / 2 + 2.8)); let ok = true; for (const d of [-5, 0, 5]) { const q = at(u + d, e * (gap / 2 + 2.8)); ok = ok && b.free(q[0], q[1], 2.4, .4); } if (!ok) continue; const a = (i + (e > 0)) % 2 === 0, turn = yaw + (e < 0 ? 0 : PI); b.add(a ? 'esta_garages' : 'esta_garages_b', p[0], p[1], turn); for (const d of [-5.4, 0, 5.4]) taken.push(at(u + d, e * (gap / 2 + 2.8))); if (a) open.push({ p, turn, u }); }
    for (const q of taken) b.reserve(q[0], q[1], 2.7);      // (all at once: a row stands wall to wall)
    open.forEach((o, i) => {
      const own = frame(o.p[0], o.p[1], o.turn), q = own(E.OPEN, -.4), what = i === 0 ? 'esta_bench' : i === 1 ? 'esta_chained' : null; if (!what) { b.grave(...own(E.OPEN, 3.6)); return; } b.add(what, q[0], q[1], o.turn);
      if (what === 'esta_bench') { if (b.rnd() < lit) b.lamp(...[own(E.OPEN + .75, -1.5)[0], 1.75, own(E.OPEN + .75, -1.5)[1]], [1, .66, .3], .4, { id: `bench${b.bx}:${b.bz}`, group: 'house', reach: 10, power: 1 }); if (b.chance(.5)) b.loot(b.pick(['cells', 'ammo']), ...own(E.OPEN + .3, .7)); } else b.grave(...own(E.OPEN, 4.4));
    }); const m = at(L / 2 + .6, gap / 2 - 1); lampAt(b, m[0], m[1], yaw - HALF, `lock${b.bx}:${b.bz}`, b.rnd() < .7); return at;
  }
  function patios(b, x, z, yaw, n, { lit = .35, name = 'p' } = {}) {
    const at = frame(x, z, yaw), w = E.PATIO, L = n * w; b.strip('grass', ...at(-L / 2, 0), ...at(L / 2, 0), 6.4, 0, .3); b.strip('pave', ...at(-L / 2 - 1, 6.7), ...at(L / 2 + 1, 6.7), 1.3, 1, .3); b.strip('mud', ...at(-L / 2, -6.6), ...at(L / 2, -6.6), 1, .8, .4);
    // (four and four together, every other four a step back, a way through between them)
    const homes = []; for (let i = 0; i < n; i++) { const k = Math.floor(i / 4); if (i && i % 4 === 0 && i === n - 1) break; const p = at((i - (n - 1) / 2) * w + (k - Math.floor((n - 1) / 4) / 2) * 2.6, k % 2 ? -.7 : .5); homes.push(P.put(b, 'esta_patio', p[0], p[1], yaw, { lit: lamps > 34 ? 0 : lit, shut: .45, name: `${name}${b.bx}:${b.bz}:${i}` })); }
    return { at, homes: homes.filter(Boolean) };
  }
  function playground(b, x, z, yaw) { const at = frame(x, z, yaw); b.paint('grass', x, z, 9, .12, .4); b.paint('yard', x, z, 7.4, .9, .3); b.put('esta_play', x, z, yaw); const r = at(-1.2, 7.4); b.paint('mud', r[0], r[1], 2.6, .9, .4); b.put('esta_roundabout', r[0], r[1], b.rnd() * 6.3); b.paint('wet', ...at(2.9, 2.3), 1, 1, .5); const l = at(7.4, 5.2); lampAt(b, l[0], l[1], yaw - 2.4, `play${b.bx}:${b.bz}`, true, 'lamp_steel', 1.1); b.grave(...at(8.6, -4)); }
  function behind(b, S, u, kind = 'esta_bins') { const p = S.at(u, kind === 'esta_bins' ? -7.4 : -8), w = P.PARTS.get(kind).size[0] / 2 - .4; for (const e of [-w, 0, w]) { const q = S.at(u + e, -7.6); if (!b.free(q[0], q[1], 1.3, .3)) return; } b.add(kind, p[0], p[1], S.yaw + PI); b.reserve(p[0], p[1], 3); b.paint('yard', p[0], p[1], 3.6, 1, .3); b.paint('grass', p[0], p[1], 3.8, 0, .3); }
  // Sheets on lines between posts (parts-terrace.js), three lines of them.
  function drying(b, x, z, yaw, rows = 3, cols = 3) { const at = frame(x, z, yaw); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = at((j - (cols - 1) / 2) * 5, (i - (rows - 1) / 2) * 3.4); if (!b.free(p[0], p[1], 1.4, .3)) continue; const q = at((j - (cols - 1) / 2) * 5 - 2.5, (i - (rows - 1) / 2) * 3.4); b.add('terr_post', q[0], q[1], yaw); if (j === cols - 1) { const e = at((j - (cols - 1) / 2) * 5 + 2.5, (i - (rows - 1) / 2) * 3.4); b.add('terr_post', e[0], e[1], yaw); } if (b.rnd() < .8) b.add(b.pick(['terr_wash_a', 'terr_wash_b']), p[0], p[1], yaw, 1, 2.3); b.reserve(p[0], p[1], 1); } }
  const LEFT = ['stuff_sofa', 'stuff_mattress', 'trolley', 'stuff_tyre', 'bin_bags', 'stuff_tv', 'stuff_armchair', 'pram', 'stuff_cooker', 'bicycle', 'stuff_fridge'];
  function strewn(b, at, h, n) { for (let i = 0; i < n; i++) { const p = at(b.rand(-h, h), b.rand(-h, h)); b.put(b.rnd() < .3 ? b.pick(LEFT) : b.pick(['weeds', 'weeds', 'bush_b', 'leaves', 'litter']), p[0], p[1], b.rnd() * 6.3); } }

  /* ---------------------------------------------------------------- compositions */
  // scene(k): k { b, at(u, v), yaw, h (half the open ground), lit, decks, T (the block's tower, its middle in the same metres) }
  const PLANS = { short: ['aSb', 'bSa', 'abS'], mid: ['abSa', 'bSab', 'aSab'], long: ['abSab', 'baSba', 'abSba', 'aabSb'], great: ['abSbab', 'babSab', 'abbSaa'] };
  const COMPOSE = {
    // Three slabs round a green that was meant for children. The roundabout turns when there is no wind.
    court: { weight: 1.2, scene({ b, at, yaw, h, lit, decks }) {
      const j = () => b.rand(-.05, .05), N = slab(b, b.pick(PLANS.great), ...at(b.rand(-3, 3), -h + 7), yaw + j(), { skin: 1, lit, decks }), W = slab(b, b.pick(PLANS.mid), ...at(-h + 7.2, 9), yaw + HALF + j(), { skin: 2, lit, decks }), O = slab(b, b.pick(PLANS.mid), ...at(h - 7.2, 11), yaw - HALF + j(), { skin: 1, lit, decks });
      playground(b, ...at(b.rand(-5, 5), 4), yaw + b.rand(-.5, .5)); for (const S of [N, W, O]) if (S) behind(b, S, b.pick([-1, 1]) * 9, b.pick(['esta_bins', 'esta_store'])); path(b, [at(-h + 14, 32), at(0, 27), at(h - 14, 32)]); path(b, [at(0, 27), at(0, h)]); trod(b, at(-h + 15, -22), at(16, 26)); trod(b, at(h - 15, -20), at(6, 8)); for (const [u, v] of [[-17, -16], [17, -14], [-18, 20], [19, 19], [3, 22]]) tree(b, ...at(u, v)); lampAt(b, ...at(-14, 26), yaw + PI, `ct${b.bx}:${b.bz}`); b.put('bench', ...at(9, -9), yaw + 2.6); if (b.chance(.4)) b.loot('med', ...at(9, -7.6));
    } },
    // Slabs one behind the other, all turned from the street by the same angle, as the plan had it from the air.
    ranks: { weight: 1.2, scene({ b, at, yaw, h, lit, decks }) {
      const a = b.pick([-1, 1]) * b.rand(.38, .58), n = [Math.sin(a), Math.cos(a)], l = []; for (const d of [-31, 0, 31]) l.push(slab(b, b.pick(d ? PLANS.mid : PLANS.long), ...at(n[0] * d, n[1] * d), yaw + a, { skin: d ? 1 : 2, lit, decks: d < 0 ? decks * .5 : decks }));
      carpark(b, ...at(n[0] * -16, n[1] * -16), yaw + a, 27, 11, { cars: 4 }); const g = frame(...at(n[0] * 15, n[1] * 15), yaw + a); path(b, [g(-19, 1), g(19, 1)]); trod(b, g(-16, 5.6), g(10, -7)); for (const [u, v] of [[-13, 4], [-4, 5], [6, 4], [15, 5.5]]) tree(b, ...g(u, v)); rails(b, g(-18, 2.8), g(18, 2.8)); lampAt(b, ...g(-9, 2.4), yaw + a + PI, `rk${b.bx}:${b.bz}`); if (l[1]) behind(b, l[1], 10); if (l[2]) behind(b, l[2], -8, 'esta_store'); strewn(b, at, h, 8); b.grave(...g(0, 6)); b.grave(...at(-h + 6, h - 6)); b.grave(...at(h - 6, -h + 6));
    } },
    // The tower, a slab beneath it, and wind.
    tower: { weight: 0, scene({ b, at, yaw, h, lit, decks, T }) {
      const s = T.u > 0 ? -1 : 1; const S = slab(b, b.pick(PLANS.long), ...at(s * (h - 7.5), b.rand(-3, 3)), yaw - s * HALF + b.rand(-.09, .09), { skin: b.pick([1, 2]), lit, decks }); if (S) behind(b, S, 9);
      carpark(b, ...at(T.u, T.v + (T.v > 0 ? -26 : 26)), yaw + (T.v > 0 ? 0 : PI), 27, 11, { cars: 5 }); path(b, [at(s * (h - 16), T.v * .4), at(T.u - 14 * Math.sign(T.u), T.v)]); trod(b, at(s * 22, -26), at(T.u * .3, T.v + 10)); for (const [u, v] of [[4, -30], [-6, -8], [3, 9], [-4, 26], [8, 31], [-10, -34]]) tree(b, ...at(u, v)); rails(b, at(-8, -36), at(-8, -14)); b.put('phone_box', ...at(T.u * .2, T.v * .5), yaw); b.put('esta_roundabout', ...at(s * 12, 18), 0); lampAt(b, ...at(0, T.v * .3), yaw, `tw${b.bx}:${b.bz}`); lampAt(b, ...at(s * 14, T.v * -.5), yaw + PI, `tw2${b.bx}:${b.bz}`, b.rnd() < .6); strewn(b, at, h, 9); b.grave(...at(0, 0)); b.grave(...at(s * 20, 24)); b.grave(...at(T.u, -T.v));
    } },
    // Low houses, each behind its own wall, in rows so close that one hears next door's wireless; a slab looks into all their courts.
    patios: { weight: 1, scene({ b, at, yaw, h, lit, decks }) {
      const S = slab(b, b.pick(PLANS.great), ...at(0, -h + 7), yaw, { skin: b.pick([1, 2]), lit: lit * .8, decks }), n = Math.floor((2 * h - 8) / E.PATIO); for (let i = 0; i < 3; i++) { const v = -h + 28 + i * 21, m = n - (i === 1 ? 2 : 1), u = i === 1 ? 6 : -4; const R = patios(b, ...at(u, v), yaw + (i === 2 ? PI : 0), m, { lit: i === 1 ? .5 : .3, name: 'p' + i }); if (R.homes.length) { const q = at(u - m * 4.2 - 1.6, v + 7.6); lampAt(b, q[0], q[1], yaw + PI, `pt${b.bx}:${b.bz}:${i}`, b.rnd() < .8, 'lamp_steel', .9); const g = at(u + 8, v + (i === 2 ? -8 : 8)); b.grave(g[0], g[1]); } }
      if (S) behind(b, S, 12); trod(b, at(-h + 5, -h + 17), at(h - 5, -h + 18)); for (const u of [-24, -8, 12, 28]) tree(b, ...at(u, -h + 17)); b.put('stuff_rocking_horse', ...at(-14, -h + 19), 1); strewn(b, at, h, 6);
    } },
    // Lock-ups on two sides of a yard. In one somebody left a lamp on. In another, something under a sheet has chains round it.
    lockups: { weight: 1.2, scene({ b, at, yaw, h, lit, decks }) {
      const N = slab(b, b.pick(PLANS.long), ...at(b.rand(-4, 4), -h + 7), yaw, { skin: 2, lit, decks }), S = slab(b, b.pick(PLANS.long), ...at(b.rand(-4, 4), h - 9), yaw + b.rand(-.1, .1), { skin: 1, lit, decks }); lockups(b, ...at(0, 0), yaw, { many: 3, gap: 9.5 }); if (N) behind(b, N, -10); if (S) behind(b, S, 10); for (const [u, v] of [[-26, -h + 19], [-8, -h + 20], [14, -h + 19], [28, -h + 21]]) tree(b, ...at(u, v)); path(b, [at(-h + 2, -h + 17), at(h - 2, -h + 17)]); trod(b, at(-28, -h + 18), at(-23, 24)); b.put('car_burnt', ...at(b.rand(-14, 14), b.rand(-1, 1)), b.rnd() * 6); b.put('stuff_mattress', ...at(-6, 3), 1); strewn(b, at, h, 6); b.grave(...at(30, 0)); b.grave(...at(-31, 1)); b.grave(...at(8, 0));
    } },
    // A bank between two slabs, for a road that was never built; one goes under it. Of two tubes one works.
    subway: { weight: 1.2, scene({ b, at, yaw, h, lit, decks }) {
      const a = yaw + b.rand(-.08, .08), s = b.rand(-10, 10), M = frame(...at(s, 0), a); b.strip('grass', ...M(0, -h * .7), ...M(0, h * .7), 1.7, 0, .3); b.strip('pave', ...M(0, -h * .75), ...M(0, h * .75), 1.4, 1, .3); b.paint('wet', ...M(0, 8.4), 2.4, 1, .5); b.paint('wet', ...M(.4, -1), 1.6, 1, .5);
      if (b.free(...M(0, 0), 7.5)) { b.add('esta_subway', ...M(0, 0), a); b.reserve(...M(0, 0), 8); const id = `sub${b.bx}:${b.bz}`; b.whileLit(id, 'esta_subway_glow', ...M(0, 0), a); const l = M(0, 4); b.lamp(l[0], 2.24, l[1], COLD, .3, { id, group: 'street', reach: 11, power: .8, live: .6 }); b.grave(...M(0, -3)); }
      for (const e of [-1, 1]) { const p = M(e * 18.95, 0), q = M(e * 14.5, 0), o = M(e * 24, 0); if (b.free(q[0], q[1], 5.6, .5) && b.free(o[0], o[1], 5, .5)) { b.add('esta_bank', p[0], p[1], a + (e < 0 ? PI : 0)); b.reserve(q[0], q[1], 7.4); b.reserve(o[0], o[1], 6); } } b.strip('grass', ...M(-27, 0), ...M(27, 0), 8.6, .7, .3); b.strip('mud', ...M(-22, 0), ...M(22, 0), 7.6, .6, .5);
      const N = slab(b, b.pick(PLANS.great), ...at(b.rand(-4, 4), -h + 7), yaw + b.rand(-.05, .05), { skin: 1, lit, decks }), S = slab(b, b.pick(PLANS.long), ...at(b.rand(-4, 4), h - 9), yaw + PI + b.rand(-.12, .12), { skin: 2, lit, decks }); if (N) behind(b, N, 9); for (const [u, v] of [[-20, -18], [6, -20], [22, -17], [-24, 17], [-12, 19], [17, 16]]) tree(b, ...at(u, v)); lampAt(b, ...M(2.6, -13), a + PI, `su${b.bx}:${b.bz}`); lampAt(b, ...M(-2.6, 14), a, `sv${b.bx}:${b.bz}`, b.rnd() < .6); trod(b, at(-26, -h + 15), M(-.5, -9)); strewn(b, at, h, 6); b.grave(...M(6, 12)); b.grave(...M(-8, -12));
    } },
    // Forty lines of washing on the grass between two slabs. Nothing moves in the air, and one of the sheets does.
    drying: { weight: 1, scene({ b, at, yaw, h, lit, decks }) {
      const N = slab(b, b.pick(PLANS.great), ...at(2, -h + 8), yaw + .05, { skin: 2, lit, decks }), W = slab(b, b.pick(PLANS.long), ...at(-h + 8, 13), yaw + HALF - .06, { skin: 2, lit, decks }); drying(b, ...at(8, -4), yaw + .12, 4, 4); drying(b, ...at(11, 19), yaw + .12, 3, 3); for (const S of [N, W]) if (S) { behind(b, S, 11, 'esta_store'); behind(b, S, -9); }
      path(b, [at(-h + 16, -h + 19), at(-13, 30), at(4, h)]); trod(b, at(-26, -20), at(h - 8, 8)); trod(b, at(26, -h + 16), at(15, -8)); trod(b, at(2, 11), at(-14, 27)); lampAt(b, ...at(-9, 8), yaw + HALF, `dr${b.bx}:${b.bz}`, true, 'lamp_steel', 1.2); for (const [u, v] of [[32, -20], [36, 4], [31, 30], [-20, -12]]) tree(b, ...at(u, v)); b.put('stuff_chair', ...at(8.4, 6.6), yaw + 1); b.put('pram', ...at(-2, 12), 2); rails(b, at(h - 3, -28), at(h - 3, 36)); strewn(b, at, h, 6); b.grave(...at(9, 8)); b.grave(...at(20, 11)); b.grave(...at(-6, -14)); if (b.chance(.4)) b.loot('ammo', ...at(9, 7.6));
    } },
    // The first of them to be pulled down, before the money ran out. The other stands with every door open and no light but its stair's.
    condemned: { weight: 1, dark: true, scene({ b, at, yaw, h }) {
      const S = slab(b, b.pick(PLANS.great), ...at(0, -h + 8), yaw + b.rand(-.07, .07), { skin: 1, lit: 0, decks: 0, shut: 0 }), y = yaw + .1; b.strip('grass', ...at(-20, 14), ...at(20, 14), 11, .1, .4); b.strip('mud', ...at(-22, 14), ...at(22, 14), 10, .95, .5); b.strip('yard', ...at(-19, 14), ...at(19, 14), 5, .7, .2);
      for (const [n, u, v] of [['rubble_l', -16, 12], ['rubble_l', -4, 17], ['rubble_l', 9, 11], ['rubble_l', 19, 16], ['rubble_s', -9, 9], ['rubble_s', 3, 10], ['rubble_s', 14, 20], ['lorry', 6, 27], ['skip', -12, 26], ['terr_bonfire', -26, -8], ['stuff_wardrobe', -21, 20], ['stuff_bath', 0, 12.6], ['stuff_sofa', -20, -15], ['stuff_tv', -18.6, -13]]) b.put(n, ...at(u, v), y + b.rand(0, 6)); for (const u of [-24, 24]) { const p = at(u, 14); if (b.free(p[0], p[1], 5)) { b.add('esta_end', p[0], p[1], yaw + (u > 0 ? 0 : PI)); b.reserve(p[0], p[1], 5); } }
      for (let u = -h + 8; u < h - 6; u += 6.7) { const p = at(u, h - 4); if (b.rnd() < .75 && b.free(p[0], p[1], 2.8)) { b.add(b.pick(['hoarding', 'hoarding_b']), p[0], p[1], yaw); b.reserve(p[0], p[1], 3); } } trod(b, at(-30, -h + 17), at(16, 30)); for (const [u, v] of [[-30, 4], [31, -6], [33, 27]]) tree(b, ...at(u, v)); lampAt(b, ...at(26, -14), yaw + PI, `cd${b.bx}:${b.bz}`, true, 'lamp_steel', 1.1); strewn(b, at, h, 9); if (S) behind(b, S, -12); for (const [u, v] of [[0, -20], [-12, 0], [18, 5], [28, 20]]) b.grave(...at(u, v)); if (b.chance(.6)) b.loot(b.pick(['ammo', 'cells']), ...at(-13, 8));
    } },
    // The community room: chairs set out before a screen, a projector with no slide in it. The square of light can be seen from the street.
    hall: { weight: 1.2, scene({ b, at, yaw, h, lit, decks }) {
      const N = slab(b, b.pick(PLANS.long), ...at(-6, -h + 9), yaw + .16, { skin: 2, lit, decks }), O = slab(b, b.pick(PLANS.long), ...at(h - 9, 9), yaw - HALF + .1, { skin: 1, lit, decks }), r = at(-10, 9); b.strip('grass', ...at(-13, 15), ...at(-3, 15), 4.6, 0, .4); b.strip('pave', ...at(-13, 15.4), ...at(-3, 15.4), 3.4, 1, .3); b.paint('grass', r[0], r[1], 7, 0, .4);
      P.put(b, 'esta_hut', r[0], r[1], yaw + b.rand(-.06, .06), { lit: 1, shut: .2, name: `hut${b.bx}:${b.bz}` }); path(b, [at(-8, 17), at(-8, h)]); path(b, [at(-4, 16), at(h - 16, 18)]); trod(b, at(-20, -h + 17), at(-2, 14)); for (const [u, v] of [[-24, 0], [-26, 20], [8, 3], [12, 27], [-20, 32]]) tree(b, ...at(u, v)); for (const u of [-15, -1]) b.put('bench', ...at(u, 21), yaw + PI); b.put('planter', ...at(-8, 21.5), 0); lampAt(b, ...at(2.4, 18.6), yaw + PI, `ha${b.bx}:${b.bz}`); lampAt(b, ...at(-10, 34), yaw + HALF, `hb${b.bx}:${b.bz}`, b.rnd() < .7); b.put('esta_roundabout', ...at(-28, 31), 0); carpark(b, ...at(-h + 9, -12), yaw + HALF, 14, 11, { cars: 2, light: false, burnt: b.rnd() < .5 }); if (N) behind(b, N, 12); if (O) behind(b, O, -10, 'esta_store'); strewn(b, at, h, 7); b.grave(...at(-20, 12)); b.grave(...at(4, 30)); if (b.chance(.5)) b.loot('med', ...at(-14, 7.5));
    } },
    // One long slab, nearly the whole of a side, and nothing before it but grass, a goal of two posts and the people who watch it.
    pitch: { weight: .8, scene({ b, at, yaw, h, lit, decks }) {
      const N = slab(b, 'abSabaSb', ...at(0, -h + 8), yaw, { skin: b.pick([1, 2]), lit: lit * 1.2, decks }), S = b.rnd() < .7 && slab(b, b.pick(PLANS.short), ...at(b.pick([-1, 1]) * 22, h - 9), yaw + PI + b.rand(-.3, .3), { skin: 1, lit, decks }); b.paint('grass', ...at(0, 6), 22, .55, .3); for (const e of [-1, 1]) { b.paint('mud', ...at(e * 21, 5), 4.5, .95, .4); b.paint('wet', ...at(e * 20, 5.4), 2, 1, .5); for (const v of [1.6, 8.4]) b.put('terr_post', ...at(e * 24, v), 0); } b.paint('mud', ...at(0, 5), 3, .8, .5);
      rails(b, at(-32, -18), at(32, -18)); path(b, [at(-h + 3, -20), at(h - 3, -20)]); trod(b, at(-34, -17), at(30, 28)); trod(b, at(34, -17), at(24, 2)); trod(b, at(-2, 18), at(-12, 33)); lampAt(b, ...at(-14, -21.2), yaw, `pi${b.bx}:${b.bz}`); lampAt(b, ...at(18, -21.2), yaw, `pj${b.bx}:${b.bz}`, b.rnd() < .7); for (const [u, v] of [[-34, 18], [-30, 32], [36, 14], [0, 31]]) tree(b, ...at(u, v)); if (N) { behind(b, N, -24); behind(b, N, 15, 'esta_store'); } b.put('stuff_sofa', ...at(27, -6), yaw - 1.2); b.put('stuff_armchair', ...at(27.6, -3.4), yaw - 1.7); strewn(b, at, h, 6); for (const [u, v] of [[0, 5], [-20, 20], [20, 22], [-8, -12]]) b.grave(...at(u, v));
    } }
  };
  const NAMES = Object.keys(COMPOSE), TOTAL = NAMES.reduce((n, k) => n + COMPOSE[k].weight, 0);

  /* ---------------------------------------------------------------- towers */
  // One in about nine blocks of the estates, never two in a row: { bx, bz, x, z (in the block), yaw, turn }.
  const TOWERS = new Map();
  (function () {
    const key = (i, j) => i + ',' + j; for (const [x, z, land, reach] of P.REGIONS) {
      if (land !== 'estate') continue; const n = Math.ceil(reach / BLOCK) + 1, i0 = Math.floor(x / BLOCK), j0 = Math.floor(z / BLOCK);
      for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) {
        if (P.hash(i, j, 881, 5) > .2 || TOWERS.has(key(i, j)) || P.foldDepth((i + .5) * BLOCK, (j + .5) * BLOCK) < 150 || P.landAt((i + .5) * BLOCK, (j + .5) * BLOCK) !== 'estate') continue; let near = false; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) near = near || TOWERS.has(key(i + a, j + c)); if (near) continue;
        const r = P.dice((P.hash(i, j, 882, 5) * 4294967296) >>> 0), turn = Math.floor(r() * 4) * HALF, u = (r() < .5 ? -1 : 1) * 25, v = (r() < .5 ? -1 : 1) * 14, p = frame(64, 64, turn)(u, v); TOWERS.set(key(i, j), { bx: i, bz: j, x: p[0], z: p[1], u, v, turn, yaw: turn + (v > 0 ? PI : 0) + (r() < .4 ? (r() - .5) * 1.2 : 0), stair: r() < .3 });
      }
    }
  })();
  const steps = (b, x, z, yaw, id, stair) => {
    const at = frame(x, z, yaw); b.paint('grass', x, z, 13.5, 0, .3); b.paint('pave', x, z, 11.6, 1, .25); b.paint('wet', ...at(1, 10.5), 2.6, 1, .6); b.add('esta_tower', x, z, yaw); b.add('esta_tower_in', x, z, yaw); b.add('esta_tower_tv', x, z, yaw); if (stair) b.add('esta_tower_stair', ...at(0, 7.29), yaw, 1, 3.25);
    b.lamp(...[at(0, 3.4)[0], 2.45, at(0, 3.4)[1]], COLD, .3, { id: id + ':lobby', group: 'house', reach: 13, power: 1.1, live: .5 }); b.lamp(...[at(0, 8.4)[0], 2.4, at(0, 8.4)[1]], COLD, .3, { id: id + ':door', group: 'street', reach: 12, power: .9 }); b.grave(...at(0, -9)); b.grave(...at(5, 10.6));
  };
  for (const T of TOWERS.values()) P.landmark({ id: `tower_${T.bx}_${T.bz}`, name: 'The tower', x: T.bx * BLOCK + T.x, z: T.bz * BLOCK + T.z, r: 12.4, clear: 11, grass: 0, build: t => steps(landmark(t), 0, 0, T.yaw, `tower${T.bx}:${T.bz}`, T.stair) });

  /* ---------------------------------------------------------------- one block */
  function make(tools) {
    walks = []; const b = counting(tools), sides = P.sides(b), T = TOWERS.get(b.bx + ',' + b.bz); let r = b.rnd() * TOTAL, name = NAMES[0]; for (const k of NAMES) { r -= COMPOSE[k].weight; if (r <= 0 && COMPOSE[k].weight) { name = k; break; } }
    const show = P.ESTATE_SHOW; if (show) name = typeof show === 'string' ? show : show[`${b.bx},${b.bz}`] || name; if (T) name = 'tower'; else if (name === 'tower') name = 'court'; const C = COMPOSE[name], dim = C.dark;
    for (const s of sides) if (lives(s)) P.pave(b, s, { dead: dim ? .75 : .18, live: .14 }); else { if (s.kind === 'rail' && P.rail) P.rail(b, s); if (s.kind === 'motorway' && P.motorway) P.motorway(b, s); }
    // the open ground: what the pavements leave, and a verge
    const gap = s => lives(s) ? s.edge + 2.2 : s.kind ? s.half + 5 : 1.5; let x0 = 0, z0 = 0, x1 = BLOCK, z1 = BLOCK; for (const t of [6, 64, 122]) { z0 = Math.max(z0, sides[0].at(t, gap(sides[0])).z); x1 = Math.min(x1, sides[1].at(t, gap(sides[1])).x); z1 = Math.min(z1, sides[2].at(t, gap(sides[2])).z); x0 = Math.max(x0, sides[3].at(t, gap(sides[3])).x); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = Math.min(x1 - x0, z1 - z0) / 2, turn = T ? T.turn : Math.floor(b.rnd() * 4) * HALF, at = T ? frame(64, 64, turn) : frame(cx, cz, turn);
    C.scene({ b, at, yaw: turn, h: T ? Math.min(h, 64 - Math.max(x0, z0, BLOCK - x1, BLOCK - z1)) : h, lit: b.pick([.25, .35, .45, .55]), decks: b.pick([.55, .8, .9]), T });
    // the streets last: they get what is left
    sides.forEach((s, i) => { if (!lives(s)) return; const quiet = things > 300; if (!quiet) P.clutter(b, s, { many: i % 2 ? .6 : .9 }); if (b.rnd() < .7 && things < 380) P.parked(b, s, { share: .3 }); });
    // knee rails along two streets, a gap wherever anybody wanted one
    for (const s of [sides[0], sides[3]]) if (lives(s) && things < 350) for (let t = s.from + 6; t < s.to - 6; t += 4.85) { if (b.rnd() < .3) continue; const p = s.at(t, s.edge + .5); if (b.free(p.x, p.z, .8, .1)) b.add('esta_rail', p.x, p.z, p.yaw); }
    for (let i = 0; i < 4; i++) { const p = at(b.rand(-h, h), b.rand(-h, h)); if (b.free(p[0], p[1], 1)) b.grave(p[0], p[1]); }
    // the lawns nobody mows: thickets beside the paths, never on them
    const near = (x, z) => walks.some(([x0, z0, x1, z1]) => { const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) < 4.2; }); if (things < 330) P.copse(b, { most: Math.min(8, Math.floor((370 - things) / 8)), off: near });
  }
  P.land('estate', { name: 'The Estate', ground: { grass: .72, mud: .3, wet: .3, yard: .1, gravel: .06 }, make });

  /* ---------------------------------------------------------------- the flats: a place of the story */
  // Two slabs and the tower round a square the wind goes round in. A telephone rings in the middle of it. The tower's stair is
  // alight from its foot to its roof and looks over the houses toward the market: that is how one finds the way here.
  const FLATS = { x: 320, z: 190, r: 52.5, tower: [-15, 26, -PI * .74], hut: [11, 33.5, PI - .1], phone: [-7, -3, -2.2], round: [8, -9] }, inHut = frame(FLATS.x + FLATS.hut[0], FLATS.z + FLATS.hut[1], FLATS.hut[2]);
  P.landmark({ id: 'flats', name: 'The flats', x: FLATS.x, z: FLATS.z, r: FLATS.r, clear: 46, grass: .55, build(t) {
    const b = landmark(t); for (const ch of ['asphalt', 'cobble', 'pave', 'yard']) b.paint(ch, 0, 0, 46, 0, .15, true);      // (the lane of the close this was built over ends behind the second slab)
    b.paint('pave', 0, 0, 21, 1, .2); b.paint('yard', 0, 0, 13, .8, .3); b.paint('grass', 0, 0, 21.5, 0, .2); for (const [x, z, r] of [[-7, -1, 4], [3, 6, 3], [9, -8, 3], [-14, 8, 2.6], [2, -14, 3.4]]) b.paint('wet', x, z, r, 1, .7);
    const S1 = slab(b, 'baSabb', 31, 1, -HALF, { skin: 1, lit: .5, decks: 1, shut: .4, name: 'flats1', force: true }), S2 = slab(b, 'abSba', -11, -34, .1, { skin: 2, lit: .5, decks: 1, shut: .4, name: 'flats2', force: true });
    steps(b, FLATS.tower[0], FLATS.tower[1], FLATS.tower[2], 'flats:tower', true); b.strip('pave', -11, 14, 0, 4, 2.4, 1, .3);
    // the community room: somebody has put out the chairs
    { const [x, z, yaw] = FLATS.hut; P.put(b, 'esta_hut', x, z, yaw, { lit: 1, shut: 0, name: 'flats:hut' }); b.paint('grass', x, z, 7, 0, .3); b.strip('pave', x, z - 4, 4, 16, 1.6, 1, .3); }
    // the telephone
    { const [x, z, yaw] = FLATS.phone; b.add('phone_box', x, z, yaw); b.whileLit('flats:phone', 'phone_box_glow', x, z, yaw); b.lamp(x, 2, z, [1, .8, .42], .35, { id: 'flats:phone', group: 'street', reach: 9, power: .7 }); }
    b.add('esta_roundabout', FLATS.round[0], FLATS.round[1], .4); b.paint('mud', FLATS.round[0], FLATS.round[1], 2.4, .8, .4);
    for (const [x, z, y] of [[-16, -12, .8], [14, 9, -1.6], [-20, 4, 1.2]]) { b.add('bench', x, z, y); } for (const [x, z] of [[-2, -18], [15, -3], [15, -16], [-19, -5], [3, 14], [-24, 10], [18, 17]]) tree(b, x, z); for (const [x, z] of [[-12, 4], [4, -4]]) b.add('planter', x, z, .4);
    for (const [x, z, y, id] of [[-22, -16, 1.1, 'a'], [17, 22, -2.4, 'b'], [-27, 11, 1.5, 'c'], [20, -24, -.8, 'd']]) lampAt(b, x, z, y, 'flats:l' + id, id !== 'd');
    carpark(b, -39, -6, HALF, 26, 10, { cars: 3, name: 'flats:c' }); behind(b, S1, -12); behind(b, S1, 14, 'esta_store'); behind(b, S2, 10); rails(b, [-32, 12], [-32, -20], .25); trod(b, [-46, 14], [-24, 2]); for (const [x, z, n, y] of [[20, -20, 'trolley', 1], [-28, 24, 'stuff_sofa', 2.2], [2, 22, 'pram', .6], [-3, -20, 'bin_bags', 1]]) b.add(n, x, z, y);
    b.strip('pave', -46, 2, -20, 2, 1.4, 1, .3); for (const [x, z] of [[-4, 12], [16, 2], [-26, -22], [4, -22], [40, -8], [-30, 34], [0, 40], [22, 30]]) b.grave(x, z); b.loot('med', ...frame(FLATS.hut[0], FLATS.hut[1], FLATS.hut[2])(-1.7, -2.6));
  } });
  { const q = inHut(-1.2, 1.9); P.spot('stand', { x: q[0], z: q[1], yaw: FLATS.hut[2] + PI, place: 'the community room at the flats', lamp: 'flats:hut' }); }
  P.spot('ring', { x: FLATS.x + FLATS.phone[0], z: FLATS.z + FLATS.phone[1], y: 1.4, yaw: FLATS.phone[2], place: 'the flats' });
  P.ESTATES = Object.freeze({ COMPOSE: NAMES, TOWERS: Object.freeze([...TOWERS.values()]) });
  return Object.assign(P, { slab });
});
