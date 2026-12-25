// The Folded Town: the railway and the motorway, stretch by stretch. Every land calls them for a side of that kind; each
// block lays its own half, so that two neighbours together draw everything once:
//
//   P.rail(b, side)       track, cable run, fence with gaps, level crossings, signals, huts, a footbridge, what stopped there
//   P.motorway(b, side)   crash barriers, tall lamps, gantries, telephones, and those who tried to leave
//
// What reaches over the middle of a line (a crossing, a footbridge, a gantry, a row of poles) both blocks work out alike from
// the ground plan and P.hash, never from their own dice. Parts and sizes: parts-rail.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-rail.js'), require('./parts-cars.js'), require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { BLOCK, hash } = P, PI = Math.PI, HALF = PI / 2, RED = [1, .08, .035], AMBER = [1, .5, .08], WARM = [1, .64, .29], SODIUM = [1, .52, .14], TRACK = 2.2;
  const inPlace = (b, x, z, r = 0) => { for (const m of P.LANDMARKS) if (Math.hypot(m.x - b.x0 - x, m.z - b.z0 - z) < m.r + r) return true; return false; };
  // The hand that lays things along one side: t metres along it, d metres from the middle of the line, turned by `turn` from
  // looking at the line. u metres further on is u metres the way this half's traffic goes (hence `way`, +1 or -1 along t).
  function hand(b, s) {
    const way = s.id === 'n' || s.id === 'e' ? -1 : 1, at = (t, d) => { const p = s.at(t, d); return [p.x, p.z, p.yaw]; };
    return {
      way, at,
      put(name, t, d, turn = 0, y = 0, scale = 1, tx = 0, tz = 0) { const [x, z, yaw] = at(t, d); b.add(name, x, z, yaw + turn, scale, y, tx, tz); return [x, z, yaw + turn]; },
      free(t, d, r = .5, verge = .15) { const [x, z] = at(t, d); return b.free(x, z, r, verge); },
      keep(t, d, r) { const [x, z] = at(t, d); b.reserve(x, z, r); },
      taken(t, d, r = 0) { const [x, z] = at(t, d); return inPlace(b, x, z, r); }
    };
  }
  // The streets that meet a side at its two ends: { c: where along it, w: half their width with pavements, kind, both: they go on beyond }.
  function ends(b, s) {
    const X = s.along === 'x', m = X ? b.bx : b.bz, into = s.id === 'n' || s.id === 'w' ? 0 : -1, axis = X ? 'z' : 'x', at0 = X ? b.x0 : b.z0;
    return [0, 1].map(e => { const k = m + e, own = P.street(axis, k, s.line + into), over = P.street(axis, k, s.line - 1 - into); return { c: P.line(axis, k)(s.line * BLOCK) - at0, w: own ? own.half + own.pave : 0, half: own ? own.half : 0, kind: own && own.kind, both: !!own && !!over, over: over ? over.half + over.pave : 0 }; });
  }

  /* ================================================================ the railway */
  const near = b => Math.abs(b.bx + .5) < 2;                       // round the station nothing is left to the dice
  const bridgeAt = b => !near(b) && hash(b.bx, 3, 861, 5) < .15 ? 40 + hash(b.bx, 4, 861, 5) * 40 : null;
  const polesAt = bx => (bx < -2 || bx > 1) && hash(Math.floor(bx / 5), 5, 861, 5) < .55 && bx % 8 !== 0 && (bx + 1) % 8 !== 0;

  // A level crossing: boards from its middle into this block, a gate at the kerb that somebody left half shut.
  function crossing(b, s, h, o, e) {
    const inward = e ? -1 : 1;                                     // from the road's middle into this block, along t
    if (!o.both) return; const n = Math.ceil((o.w - .5) / 4.8); for (let i = 0; i < n; i++) h.put('rail_deck', o.c + inward * (2.4 + 4.8 * i), TRACK);
    const wide = o.half > 9, post = o.half + (wide ? 2.6 : .45), turn = Math.min(HALF, Math.acos(Math.min(1, (o.half - 1.25) / 4.2)) + .12 + b.rnd() * .4), [x, z] = h.at(o.c + inward * post, 5.7), [, , yaw] = h.at(o.c, 5.7);
    // (along: toward the road's middle; the leaf stands `turn` short of shut, swung in over the rails)
    const X = s.along === 'x', dx = -inward * Math.cos(turn), dz = Math.cos(yaw) * Math.sin(turn), a = Math.atan2(-dz, dx); if (!X) return;
    b.add('rail_gate', x, z, a, 1, 0, 0, b.rnd() < .15 ? -.03 : 0); b.reserve(x, z, .5); b.reserve(x + dx * 2.6, z + dz * 2.6, 1.6);
    if (b.rnd() < .55) { const id = `rg${b.bx}:${b.bz}${s.id}${e}`; b.whileLit(id, 'rail_gate_glow', x, z, a); b.lamp(x + dx * 2.1, 1.44, z + dz * 2.1, RED, .34, { id, group: 'rail', reach: 8, power: .42, live: b.rnd() < .25 ? 1 : 0 }); }
    if (s.id === 'n' && !e) { h.put('rail_bell', o.c + inward * (post + .75), 6.2, .4); h.keep(o.c + inward * (post + .75), 6.2, .4); }
    b.paint('mud', ...h.at(o.c + inward * (o.half + .6), 5.4).slice(0, 2), 1.8, .5, 1.4); b.paint('wet', ...h.at(o.c + inward * 1.6, 4.6).slice(0, 2), 2.2, .9, 1.4);
  }
  // Three coaches (or n) on the track of this half, their open doors to the fields. Lamps burn in some.
  function train(b, s, h, t, { n = 3, out = PI, dark = .2 } = {}) {
    for (let i = 0; i < n; i++) {
      const c = t + (i - (n - 1) / 2) * P.RAILWAY.pitch, [x, z, yaw] = h.put('rail_coach', c, TRACK, out); b.add('rail_coach_in', x, z, yaw); for (const u of [-7, 0, 7]) h.keep(c + u, TRACK, 3); if (b.rnd() < dark) continue;
      const id = `tr${b.bx}:${b.bz}${s.id}${i}`, live = b.rnd() < .3 ? 1 : 0; b.whileLit(id, 'rail_coach_lit', x, z, yaw);
      for (const u of [-5.2, 5.2]) { const [lx, lz] = h.at(c + u, TRACK - .1); b.lamp(lx, 2.3, lz, WARM, 0, { id, group: 'rail', reach: 11, power: .85, live }); }
    }
    const [x, z] = h.at(t + (b.rnd() < .5 ? -8.7 : 8.7), TRACK + 2.9); b.add('stuff_suitcase', x, z, b.rnd() * 6); b.grave(...h.at(t, 5.6).slice(0, 2)); if (b.rnd() < .5) b.loot(b.pick(['ammo', 'med', 'cells']), ...h.at(t + 20.2 * b.pick([-1, 0, 1]) + 1.9, TRACK).slice(0, 2));
  }
  const WAGON = [['rail_wagon', 7.15], ['rail_wagon', 7.15], ['rail_van', 7.75], ['rail_tank', 7.55]];
  // Goods wagons, some still coupled, some rolled apart: through the gaps one gets over the line.
  function wagons(b, h, t0, t1, n, kinds = WAGON) {
    let t = t0; for (let i = 0; i < n; i++) { const [name, l] = b.pick(kinds); if (t + l > t1) break; h.put(name, t + l / 2, TRACK, b.rnd() < .5 ? PI : 0); h.keep(t + l / 2 - 1.8, TRACK, 1.8); h.keep(t + l / 2 + 1.8, TRACK, 1.8); t += l + (b.rnd() < .45 ? b.rand(1.6, 4) : 0); }
    return t;
  }
  function shunter(b, s, h, t, lit) {
    const [x, z, yaw] = h.put('rail_shunter', t, TRACK); for (const u of [-2.4, 2.4]) h.keep(t + u, TRACK, 2); if (!lit) return;
    const id = `sh${b.bx}:${b.bz}${s.id}`; b.whileLit(id, 'rail_shunter_glow', x, z, yaw); const c = Math.cos(yaw), n = Math.sin(yaw); b.lamp(x + 4.2 * c, 2.55, z - 4.2 * n, [1, .78, .42], .5, { id, group: 'rail', reach: 4, power: .3 }); b.lamp(x + 9 * c, 1.6, z - 9 * n, [1, .78, .42], 0, { id, group: 'rail', reach: 17, power: 1.2 }); b.lamp(x - 2.4 * c, 2.5, z + 2.4 * n, WARM, 0, { id, group: 'rail', reach: 7, power: .5 });
  }

  P.rail = (b, s) => {
    const h = hand(b, s), [west, east] = ends(b, s), t0 = west.w ? west.c + west.w + (west.half > 9 ? 3.4 : 1) : 0, t1 = east.w ? east.c - east.w - (east.half > 9 ? 3.4 : 1) : BLOCK, lo = west.both ? t0 : Math.max(0, west.c + west.over), hi = east.both ? t1 : Math.min(BLOCK, east.c - east.over);
    // The ballast first: some lands' yards reach over the line with their setts, and sleepers do not lie on those.
    { const [x0, z0] = h.at(t0 + 2.6, 1.6), [x1, z1] = h.at(t1 - 2.6, 1.6); for (const ch of ['cobble', 'yard']) b.strip(ch, x0, z0, x1, z1, 3.5, 0, .1, true); b.strip('gravel', x0, z0, x1, z1, 3.3, 1, .4); }
    for (let i = 0; i < 8; i++) h.put('rail_track', 8 + 16 * i, TRACK, i % 2 ? PI : 0);                // (every other one end for end: no two joints alike)
    crossing(b, s, h, west, 0); crossing(b, s, h, east, 1);
    // A footbridge: this half of it; the other half stands across the line.
    const over = bridgeAt(b); if (over !== null) { h.put('rail_bridge', over, 0); h.keep(over + h.way * 6.7, 7.3, 2); h.keep(over + h.way * 3.4, 7.3, 1.6); h.keep(over, 7.3, 1.6); }

    /* what stopped here, and when it was too late */
    const [c0] = [(lo + hi) / 2], room = hi - lo, r = b.rnd(); let busy = null;
    if (near(b)) { if (b.bx === -1 && s.id === 's') { shunter(b, s, h, 93, true); wagons(b, h, 62, 88, 3); busy = [60, 99]; } else if (b.bx === -1) { wagons(b, h, 24, 60, 4); busy = [22, 58]; } }
    else if (r < .1 && room > 72) { const t = b.rand(lo + 34, hi - 34); train(b, s, h, t); busy = [t - 32, t + 32]; }
    else if (r < .3 && room > 40) { const n = 3 + (b.rnd() * 4 | 0), t = b.rand(lo + 3, Math.max(lo + 4, hi - n * 8.2 - 3)); busy = [t - 1, wagons(b, h, t, hi - 2, n) + 1]; }
    else if (r < .37 && room > 60) { const t = b.rand(lo + 26, hi - 26), f = h.way; shunter(b, s, h, t, b.rnd() < .6); const n = 1 + (b.rnd() * 2 | 0), e = f > 0 ? wagons(b, h, t - 5.2 - n * 7.75, t - 5, n) : wagons(b, h, t + 5.2, t + 22, n); busy = [Math.min(t, e) - 24, Math.max(t, e) + 6]; }
    const clear = (t, m = 1) => !busy || t < busy[0] - m || t > busy[1] + m;

    /* huts, the signal cabin where a big road goes over */
    // (in the High Street's yards they build right up to the ballast: there only the one before the station)
    const first = b.bx === 0 && s.id === 'n', tight = b.id === 'high' || b.id === 'flood'; let cabin = false; if (first || !tight && s.id === 'n' && west.both && hash(b.bx, 6, 861, 5) < (west.kind === 'main' ? .85 : west.kind === 'works' ? .3 : .06)) { const [x, z, yaw] = h.at(first ? 27.3 : west.c + west.w + 5.6, 8); cabin = !!P.put(b, 'rail_cabin', x, z, yaw, { lit: first ? 1 : .7, shut: .3 }); }
    if (!cabin && !tight && b.rnd() < (near(b) ? .9 : .32)) { const t = b.rand(t0 + 8, t1 - 8), [x, z, yaw] = h.at(t, 7.1), hut = P.put(b, 'rail_hut', x, z, yaw, { lit: .4, shut: .4 }); if (hut) { h.put('drum', t + 2.9, 6.4, 1); b.paint('mud', ...h.at(t, 5.2).slice(0, 2), 2.4, .7, 1.6); if (b.rnd() < .4) b.loot(b.pick(['cells', 'ammo']), ...h.at(t - .4, 7).slice(0, 2)); } }

    /* signals look at whoever comes; the box and the telephone by them */
    for (const [t, chance] of [[(h.way > 0 ? hi - 12 : lo + 12), .75], [c0 + b.rand(-18, 18), .25]]) {
      if (b.rnd() > chance || !clear(t, 2) || t < t0 + 1 || t > t1 - 1 || h.taken(t, 4.4) || !h.free(t, 5, .3, 0)) continue; const [x, z, yaw] = h.put('rail_signal', t, 4.25, -HALF, 0, 1, b.rand(-.02, .02), b.rand(-.02, .02)); h.keep(t, 5, .5);
      if (b.rnd() < .85) { const id = `sg${b.bx}:${b.bz}${s.id}${Math.round(t)}`; b.whileLit(id, 'rail_signal_glow', x, z, yaw); b.lamp(x + Math.sin(yaw) * .22, 6.17, z + Math.cos(yaw) * .22, RED, .55, { id, group: 'rail', reach: 11, power: .6 }); }
      const q = t - h.way * 2.6; if (h.free(q, 5.5, .8, 0)) { h.put('rail_box', q, 5.5, PI); h.keep(q, 5.5, .8); }
    }

    /* the fence: old sleepers or a wall by the stretch, or nothing at all; never closed for more than three pieces */
    const kind = hash(Math.floor((b.bx + (s.id === 'n' ? 1 : 0)) / 2), s.id === 'n' ? 7 : 8, 861, 5), what = kind < .46 ? 'rail_fence' : kind < .8 ? 'rail_wall' : null; let run = b.rnd() * 3 | 0;
    for (let t = t0 + 4 + b.rnd() * .4; t < t1 - 3.9; t += 8) {
      const off = Math.abs(t - (over ?? 1e3) - h.way * 3.4) < 9; if (off || run >= 3 || b.rnd() < .22 || !what || b.id === 'high' && (t < 30 || t > 98)) { run = 0; weeds(b, h, t); continue; }
      let ok = true; for (const u of [-3.4, 0, 3.4]) ok = ok && h.free(t + u, 6.7, .35, .1); if (!ok) { run = 0; continue; }
      h.put(what, t, 6.7, PI, 0, 1, what === 'rail_fence' ? b.rand(-.05, .05) : 0); for (const u of [-3, -1, 1, 3]) h.keep(t + u, 6.7, .7); run++; if (b.rnd() < .3) weeds(b, h, t + b.rand(-3, 3), 5.5);
    }
    /* cables beside the rails; wires on poles over the fence; pools, soft places in the ballast */
    for (let t = lo + 8; t < hi - 7.9; t += 16) if (clear(t, 3) && b.rnd() < .62 && !h.taken(t, 4) && [-7.8, -5.2, -2.6, 0, 2.6, 5.2, 7.8].every(u => h.free(t + u, 4.8, .9, -99))) h.put('rail_run', t, 4.35, PI);   // (looked at along its whole length: it ran through the feet of signals)
    if (s.id === 's' && polesAt(b.bx)) for (let t = 0; t < BLOCK; t += 32) { const [x, z, yaw] = h.at(t + 16, 7.6), leanT = b.rand(-.03, .03); b.add('pole_wire', x, z, yaw, 1, 0, 0, leanT); h.keep(t + 16, 7.6, .4); if (t < 90 || polesAt(b.bx + 1)) h.put('wire_span', t + 32, 7.6, 0, 6.84); }
    for (let i = 0; i < 4; i++) { const t = b.rand(t0 + 2, t1 - 2); b.paint(b.pick(['wet', 'wet', 'mud', 'grass']), ...h.at(t, b.rand(3.4, 5.6)).slice(0, 2), b.rand(1.2, 3), b.rand(.4, .9), 1.4); }
    for (let i = 0; i < 2; i++) { const t = b.rand(t0 + 4, t1 - 4); if (clear(t, 1)) b.grave(...h.at(t, 5.5).slice(0, 2)); }
    if (b.rnd() < .5) { const t = b.rand(t0 + 6, t1 - 6); if (h.free(t, 5.6, .8, 0)) { h.put(b.pick(['rubble_s', 'drum_b', 'stuff_tyre', 'pallet', 'cone']), t, 5.6, b.rnd() * 6); h.keep(t, 5.6, .8); } }
  };
  function weeds(b, h, t, d = 6.6) { for (let i = b.rnd() < .7 ? 1 : 2; i > 0; i--) { const u = t + b.rand(-3.4, 3.4), q = d + b.rand(-.7, .9), r = b.rnd(); if (h.free(u, q, .5, -.3)) h.put(r < .7 ? 'weeds' : r < .86 ? 'bush_b' : 'hedge_wild', u, q + (r < .86 ? 0 : .8), b.rnd() * 6, 0, b.rand(.7, 1.15)); } }

  /* ================================================================ the motorway */
  const LANES = [3, 6.1, 9.25], EDGE = 11.28;                       // the middles of its two lanes and of the hard shoulder, from the line's own; the crash barrier: houses may stand right behind it
  const gantryAt = (axis, m) => hash(m, axis === 'x' ? 1 : 2, 862, 5) < .15 ? 94 : null;
  // One car among many, t metres along: which part of it was left open, whose lamps still burn.
  function car(b, h, name, t, d, turn, lights) { const [x, z, yaw] = h.at(t, d); if (inPlace(b, x, z, 1) || !b.free(x, z, 1.4, -99)) return false; P.car(b, name, x, z, yaw + turn, { lights }); const L = P.PARTS.get(name).size[2] / 2 - .7; for (const u of [-L, 0, L]) h.keep(t + u * h.way, d, 1); return true; }
  const some = b => { const r = b.rnd(); return r < .16 ? 'car_saloon_c' : r < .24 ? 'van_a' : r < .28 ? 'van_b' : b.pick(['car_saloon_a', 'car_small_a', 'car_estate_b', 'car_small_b', 'car_saloon_b', 'car_small_c', 'car_estate_a']); };

  P.motorway = (b, s) => {
    const h = hand(b, s), [first, last] = ends(b, s), X = s.along === 'x', m = X ? b.bx : b.bz, mid = (X ? b.x0 : b.z0) + 64, gap = o => Math.max(o.w, o.over), t0 = first.w ? first.c + first.w + .8 : 0, t1 = last.w ? last.c - last.w - .8 : BLOCK;
    for (let i = 0; i < 3; i++) { const t = b.rand(6, 100), [x, z] = h.at(t, b.rand(9.8, 11)), [x1, z1] = h.at(t + b.rand(6, 20), 10.6); b.strip('wet', x, z, x1, z1, b.rand(.8, 1.6), b.rand(.6, 1), 1); }

    /* the strip in the middle: its blocks are laid from one side only; open where a street goes over, and now and then between */
    if (s.id === 'n' || s.id === 'w') { const cut = 1 + (hash(m, 5, 862, 5) * 5 | 0); for (let i = 0; i < 8; i++) { const t = 8 + 16 * i; if (t - 8 < first.c + gap(first) + 1 && gap(first) || t + 8 > last.c - gap(last) - 1 && gap(last) || i === cut + 1 && gap(first) || h.taken(t, 0, 6)) continue; h.put('road_mid', t, 0, i % 2 ? PI : 0); } }
    const over = gantryAt(s.along, m); if (over !== null && !h.taken(over, 12)) { h.put('road_gantry', over, 0); h.keep(over, 12.4, .9); }
    // Lamps from the middle over both carriageways, one after the other.
    const step = 128 / 3, burns = 1 - .16 - .3 * hash(m, 6, 862, 5) ** 3;
    for (let t = s.id === 'n' || s.id === 'w' ? step / 2 : step, i = 0; t < BLOCK - 6; t += step, i++) {
      if (t < t0 || t > t1 || h.taken(t, 3, 2)) continue; const k = 1.15, r = b.rnd(), a = P.lean(b, ...h.at(t, .3).slice(0, 2)) * .2, [x, z, yaw] = h.at(t, .3), look = yaw + PI, [tx, tz] = a ? P.tilt(b, x, z, look, a) : [b.rand(-.012, .012), b.rand(-.012, .012)], L = P.LAMPS.lamp_tall;
      b.add('lamp_tall', x, z, look, k, 0, tx, tz); if (r > burns) continue; const id = `mw${b.bx}:${b.bz}${s.id}${i}`, [lx, lz] = h.at(t, .3 + L.out * k); b.lamp(lx, L.y * k, lz, SODIUM, 1.9, { id, group: 'street', reach: 31, power: 6.6, live: r > burns - .08 ? 1 : 0 }); b.whileLit(id, 'lamp_tall_glow', x, z, look, k, 0, tx, tz);
    }
    /* those who left. Everybody drove for the end of the world by the shortest way; there they stand, nose to tail. The lane
       by the middle stays open: a car gets through, and so does what comes on foot. */
    const outward = h.way === Math.sign(mid), left = 4992 - Math.abs(mid), n = outward ? left < 230 ? 15 : left < 620 ? 14 : left < 1300 ? 8 : left < 2300 ? 4 : 1 + (b.rnd() * 3 | 0) : b.rnd() < .45 ? 1 : 0, r = b.rnd(); let lit = outward ? 2 : 1;
    const jack = left > 500 && r < .085, crash = left > 300 && r > .9 && !jack;
    if (jack || crash) {
      const t = b.rand(Math.max(t0, 24) + 6, Math.min(t1, 104) - 6);
      if (jack && !h.taken(t, 8, 9)) {
        const [x, z, yaw] = h.put('road_jack', t, 7.3); for (const [u, d] of [[-8, 6.9], [-4, 6.9], [0, 6.9], [1.8, 10.2], [-11, 6.9]]) h.keep(t + u * h.way, d, 1.9);
        if (b.rnd() < .7) { const id = `jk${b.bx}:${b.bz}${s.id}`, at = (u, v) => [x + u * Math.cos(yaw) + v * Math.sin(yaw), z + v * Math.cos(yaw) - u * Math.sin(yaw)]; b.whileLit(id, 'road_jack_lights', x, z, yaw); const p = at(1.9, -4.4), q = at(3, -7.4), g = at(-9.6, 1.5); b.lamp(p[0], .8, p[1], [1, .8, .5], .8, { id, group: 'car', reach: 3, power: .3 }); b.lamp(q[0], 1.3, q[1], [1, .8, .5], 0, { id, group: 'car', reach: 18, power: 1.2 }); b.lamp(g[0], 1, g[1], RED, .3, { id, group: 'car', reach: 6, power: .35, live: 1 }); }
        b.paint('wet', ...h.at(t, 9.6).slice(0, 2), 3.4, 1, 1.6); b.grave(...h.at(t - 14 * h.way, 6).slice(0, 2)); b.loot(b.pick(['ammo', 'med']), ...h.at(t - 11.5 * h.way, 9.4).slice(0, 2)); car(b, h, 'car_crushed', t - 17 * h.way, 8, HALF + .5, false);
      } else for (const [u, d, a, name] of [[0, 6.6, .9, 'car_crushed'], [-3.8, 9, .25, 'car_burnt'], [4.6, 8.6, 2.4, 'car_saloon_c'], [-8.8, 6.3, -.3, some(b)], [-9.6, 9.8, .12, 'van_a']]) if (car(b, h, name, t + (u + b.rand(-.3, .3)) * h.way, d, HALF + a, lit > 0 && name[4] !== 'c' && name[4] !== 'b' && b.rnd() < .6)) lit--;
      if (crash) { h.put('glass_spill', t + 2, 7.4, b.rnd() * 6); h.put('stuff_tyre', t - 5, 5, 1); b.paint('wet', ...h.at(t, 7).slice(0, 2), 3.4, 1, 1.5); b.grave(...h.at(t + 8, 5).slice(0, 2)); }
    }
    /* its edge: crash barrier, a telephone, scrub behind */
    for (let t = t0 + 8 + b.rnd(), i = b.rnd() * 3 | 0; t < t1 - 7.9; t += 16.2, i++) {
      if (i % 4 === 3 || ![-7, -3.5, 0, 3.5, 7].every(u => h.free(t + u, EDGE + .5, .3, -99))) continue; h.put('road_rail', t, EDGE);
    }
    { const t = 40 + hash(m, 7, 862, 5) * 40 + (s.id === 'n' || s.id === 'w' ? 0 : 9); if (h.free(t, 10.88, .3, -99)) { const [x, z, yaw] = h.put('road_phone', t, 10.88); h.keep(t, 10.88, .5); if (b.rnd() < .7) { const id = `ph${b.bx}:${b.bz}${s.id}m`; b.whileLit(id, 'road_phone_glow', x, z, yaw); b.lamp(x, 1.76, z, AMBER, .3, { id, group: 'street', reach: 6, power: .36, live: b.rnd() < .3 ? 1 : 0 }); } if (b.rnd() < .5) b.grave(...h.at(t + 2, 10).slice(0, 2)); } }
    const swept = b.bx === -16 && b.bz === 2;                      // (the way into the services is kept clear)
    for (let i = 0; i < 7; i++) { const t = b.rnd() < .5 ? b.rand(25, 42) : b.rand(82, 103), d = b.rand(12.6, 16), r = b.rnd(), big = r > .82; if (swept || !h.free(t, d, big ? 1.6 : .9, .1)) continue; h.put(big ? 'tree_poplar' : r < .4 ? 'bush_a' : r < .6 ? 'bush_b' : 'weeds', t, d, b.rnd() * 6, 0, b.rand(.8, 1.2)); h.keep(t, d, .9); }

    // Nose to tail before the Fold; farther off in twos and threes along the whole stretch.
    const space = left < 230 ? 8.6 : (t1 - t0 - 14) / Math.max(1, Math.ceil(n / 2)); let t = h.way > 0 ? t1 - 7 : t0 + 7;
    for (let i = 0; i < n; i++) {
      const lane = outward ? i % 2 ? 1 : 2 : b.rnd() < .3 ? 1 : 2, d = LANES[lane] + b.rand(-.2, .2), u = t + b.rand(-1, 1) * (space > 9 ? space * .22 : .7), name = b.rnd() < .04 && lane === 2 ? 'lorry' : some(b); if (u < t0 + 3 || u > t1 - 3) break;
      const shines = lit > 0 && b.rnd() < .34; if (car(b, h, name, u, d, HALF + b.rand(-.05, .05) + (b.rnd() < .12 ? b.rand(-.3, .3) : 0), shines)) { if (shines) lit--; if (b.rnd() < .22) h.put(b.pick(['luggage_a', 'stuff_suitcase', 'litter', 'luggage_open']), u - 1.2, d - 1.9, b.rnd() * 6); }
      if (lane === 1 || !outward) t -= h.way * (left < 230 ? space + (b.rnd() < .2 ? b.rand(3, 9) : 0) : outward ? space : b.rand(12, 50));
    }
    for (let i = 0; i < 2; i++) b.grave(...h.at(b.rand(t0 + 4, t1 - 4), b.pick([4.4, 7.7])).slice(0, 2));
  };
  return P;
});
