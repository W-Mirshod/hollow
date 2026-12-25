// The Folded Town: what lies about in its streets: bins put out, a sofa nobody took in, wires from pole to pole, parked cars.
// It is set out in small groups with empty pavement between them: a street reads by its gaps. Everything stands along the kerb
// (lamps and doors stay free), so that 1.2 m of the pavement can be walked; in lanes, that have none, one walks on the setts.
//
//   P.clutter(b, side, opts)    2 to 4 groups along a side of a block, 6 to 14 things. opts:
//                               groups { name: weight } instead of the land's own (MIX below) · many (1: how much of it)
//                               from, to (metres along) · wires false: none · every, first: the lamps', if pave() had them
//                               doors: what P.row() gave back: then dustbins stand by those doors, and nothing in front of one
//   P.parked(b, side, opts)     cars along its kerb: { chance (or share: .4 of the places), kinds (names of parts), from, to }. Never
//                               nearer than 9 m to a crossing; where a street is narrow they stand on one side at a time, so that
//                               3.2 m stay free. Lanes have no room for any.
//   P.ours(b, side, t, r)        may something stand in the road on this side from t - r to t + r, or do the cars over the way?
//   P.wires(b, side)            only the poles and wires; clutter() calls it, for one side of the streets that have some
//   P.GROUPS                    each group by name: fn(k), k as made in kit() below: a land may add its own
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { BLOCK, hash } = P, HALF = Math.PI / 2, AMBER = [1, .5, .08];
  // What a group is laid with: put(name, along, out, turn, y, tiltX, tiltZ): metres from the group's middle along the side, and
  // from the kerb: out > 0 on the pavement, < 0 on the road; turn 0 looks at the road. It keeps the place of what is solid.
  const at_ = { x: 0, z: 0, yaw: 0 };
  const inPlace = (b, x, z) => { for (const m of P.LANDMARKS) if (Math.hypot(m.x - b.x0 - x, m.z - b.z0 - z) < m.r) return true; return false; };
  // (the outermost streets run on into the Fold: nothing stands where it already rises)
  const beyond = (b, x, z) => P.foldDepth(b.x0 + x, b.z0 + z) < 4;
  function kit(b, s) {
    const k = {
      b, s, t: 0, n: 0, wide: s.pave, ways: [],
      at(u, out) { const p = s.at(k.t + u, s.half + out); at_.x = p.x; at_.z = p.z; at_.yaw = p.yaw; return at_; },
      put(name, u, out, turn = 0, y = 0, tx = 0, tz = 0) { const p = k.at(u, out), x = p.x, z = p.z, yaw = p.yaw + turn, q = P.PARTS.get(name); if (inPlace(b, x, z) || beyond(b, x, z)) return false; if (out > 0 && q.reach && k.ways.some(w => Math.abs(k.t + u - w) < .42 + q.reach)) return false; b.add(name, x, z, yaw, 1, y, tx, tz); if (q.reach || out < 0 && q.size[0] > 1.2) b.reserve(x, z, q.reach || q.size[0] / 2); k.n++; return true; },      // (what lies flat in the road keeps the cars off as well)
      wet(u, out, r, v = 1) { const p = k.at(u, out); b.paint('wet', p.x, p.z, r, v, .7); },
      litter(u, out) { k.put(b.rnd() < .55 ? 'litter' : 'litter_b', u, out, b.rnd() * 6.3); }
    };
    return k;
  }

  /* ---------------------------------------------------------------- the groups: each round its middle, 2 to 6 m long */
  const BINS = ['bin_wheel', 'bin_wheel', 'bin_askew', 'bin_open'];
  const GROUPS = {
    // Put out for a morning that did not come.
    bins(k) { const { b } = k, n = 2 + (b.rnd() * 2 | 0); for (let i = 0; i < n; i++) k.put(b.pick(BINS), (i - (n - 1) / 2) * .74 + b.rand(-.06, .06), .42 + b.rand(-.03, .08), b.rnd() * 6.3); if (b.rnd() < .5) k.put('bin_bag', n * .37 + .32, .45, b.rnd() * 6.3); else if (b.rnd() < .4) { k.put('bin_down', n * .37 + .9, -.5, b.rand(-.6, .6)); k.litter(n * .37 + 1.9, -.6); } },
    bags(k) { const { b } = k; k.put('bin_bags', 0, .62, b.rand(-.4, .4)); if (b.rnd() < .6) k.put('bin_bag', 1.15, .42, b.rnd() * 6); if (b.rnd() < .4) k.put('box_wood', -1.25, .5, b.rand(-.3, .3)); k.litter(b.rand(-1, 1), -.3); },
    // Somebody was moving out, or was moved.
    sofa(k) { const { b } = k, road = k.wide < 3; k.put('sofa_out', 0, road ? -.62 : .75, road ? b.rand(-.12, .12) : Math.PI + b.rand(-.2, .2)); k.put('telly_out', road ? 1.75 : -1.7, road ? -.5 : .55, b.rand(-.5, .5)); if (b.rnd() < .6) k.put('box_wood', -1.9, road ? -.45 : .5, b.rnd()); k.litter(.6, -1.4); },
    mattress(k) { const { b } = k; if (b.rnd() < .5) { k.put('mattress', 0, k.wide < 3 ? -.75 : .8, b.rand(-.2, .2)); k.put('bin_bag', 1.3, .4, 1); } else { k.put('junction_box', 0, .42, 0); k.put('mattress_up', .1, .1, 0); } k.litter(-1.3, -.4); },
    letters(k) { k.put('post_box', 0, .5, Math.PI); if (k.b.rnd() < .5) k.put('junction_box', 1.6, .4, Math.PI); k.litter(.4, -.4); },
    // The telephone: lit, its receiver off. It looks along the pavement.
    phone(k) { const { b } = k; if (k.wide < 2) return GROUPS.letters(k); if (!k.put('phone_box', 0, .72, HALF * (b.rnd() < .5 ? 1 : -1))) return; if (b.rnd() < .75) { const p = k.at(0, .72), id = `ph${b.bx}:${b.bz}${k.s.id}`; b.whileLit(id, 'phone_box_glow', p.x, p.z, p.yaw + 0); b.lamp(p.x, 2.0, p.z, [1, .8, .42], .3, { id, group: 'street', reach: 6, power: .32, live: b.rnd() < .4 ? 1 : 0 }); } if (k.wide > 3) k.put('bin_street', 1.5, .5, 0); },
    stop(k) { const { b } = k; if (k.wide > 3) { k.put('bus_shelter', 0, 1.02, 0); k.put('bus_stop', 2.5, .35, HALF); k.litter(.5, .6); k.put('bin_street', -2.4, .5); } else { k.put('bus_stop', 0, .35, HALF); k.put('bin_street', .8, .42); } },
    bench(k) { if (k.wide < 2) return GROUPS.leaves(k); const { b } = k; k.put(b.rnd() < .3 ? 'bench_b' : 'bench', 0, .55, 0); if (k.wide > 3) k.put('planter', b.rnd() < .5 ? -1.9 : 1.9, .95, b.rnd()); k.put('bin_street', 1.3, .4); k.litter(-1, .9); },
    bicycle(k) { k.put('bollard', .3, .35); k.put('bicycle', 0, .52, Math.PI); k.litter(-1.4, -.4); },
    trolley(k) { const { b } = k; k.put('trolley', 0, -.7, b.rnd() * 6.3); if (b.rnd() < .5) k.put('bin_bag', .9, -.6, b.rnd() * 6); k.litter(-1, -.5); },
    pram(k) { k.put('pram', 0, -1.2, k.b.rand(-.7, .7) + HALF); },
    crates(k) { const { b } = k; k.put('pallet', 0, .62, b.rand(-.1, .1)); k.put('box_wood', .05, .6, b.rand(-.2, .2), .14); k.put('box_wood', 1.1, .5, b.rand(-.3, .3)); if (b.rnd() < .5) k.put('box_wood', .1, .58, b.rand(-.5, .5), .79); k.litter(-1.2, -.3); },
    drums(k) { const { b } = k, D = ['drum', 'drum_b']; k.put(b.pick(D), 0, .5, b.rnd() * 6); k.put(b.pick(D), .66, .44, b.rnd() * 6); if (b.rnd() < .6) k.put(b.pick(D), .3, 1.05, b.rnd() * 6); if (b.rnd() < .5) k.put('pallet', -1.2, .6, .1, .02, -.02); k.wet(.4, -.4, 2); },
    bollards(k) { for (let i = -1; i <= 1; i++) k.put('bollard', i * 1.5, .3, k.b.rnd() * 6); k.litter(.8, -.4); },
    skip(k) { const { b } = k; k.put('skip', 0, -1.1, b.rand(-.04, .04)); k.put('cone', -2.3, -1.7, 1); k.put('cone', 2.3, -1.6, 2); k.put('rubble_s', 1.2, .35, 1.5); },
    rubble(k) { k.put('rubble_s', 0, -.3, k.b.rnd() * 6); k.put('cone', 1.6, -1, 1); k.litter(-1.4, .2); },
    sandbags(k) { k.put('sandbags', 0, .5, 0); k.put('sandbags', 2.3, .56, .12); k.litter(-1, -.3); },
    leaves(k) { const { b } = k; k.put('litter_b', 0, -.35, b.rnd() * 6); k.put('litter_b', 2.1, -.3, b.rnd() * 6); if (b.rnd() < .5) k.put('litter', -1.9, .3, b.rnd() * 6); },
    // A main has burst under the road: a plank before it, cones, an amber lamp still winking. The street runs with it.
    burst(k) { const { b, s } = k; if (s.half < 3) return GROUPS.rubble(k); k.put('burst_main', 0, -1.55, b.rnd() * 6); works(k, 0); k.put('cone', -1.9, -2.5, 1); k.put('cone', .4, -3.1, 2, 0, 0, b.rnd() < .5 ? 1.45 : 0); k.wet(0, -1.5, 5, 1); for (let u = 3; u < 19; u += 5) k.wet(u, -.7, 3, 1 - u * .03); },
    manhole(k) { const { b, s } = k; if (s.half < 3) return GROUPS.leaves(k); k.put('manhole_open', 0, -1.5, 0); works(k, .4); k.put('cone', -1.6, -2.4, 1); const p = k.at(0, -1.5); b.grave(p.x, p.z + .1); }
  };
  function works(k, u) {
    const { b, s } = k, turn = -HALF + b.rand(-.2, .2); if (!k.put('barrier_road', u + 2.5, -1.4, turn)) return;
    const p = k.at(u + 2.5, -1.4), a = p.yaw + turn, id = `wk${b.bx}:${b.bz}${s.id}`; b.whileLit(id, 'barrier_road_glow', p.x, p.z, a); b.lamp(p.x + Math.cos(a) * .96, 1.16, p.z - Math.sin(a) * .96, AMBER, .3, { id, group: 'works', reach: 6, power: .3, live: 1 });
  }
  // Those that lie in the road, and how far they reach along it: in a narrow street only where this side has the parked cars
  // (ours() below), so that nothing stands over against them and a car gets through; the long ones never in a lane.
  const INROAD = { sofa: 2.6, mattress: 1.4, trolley: 1.2, pram: 1, skip: 2.8, burst: 3.4, manhole: 3.6, rubble: 1.8 };
  // How often each lies in a street of a land.
  const MIX = {
    high: { bench: 2.4, phone: 1.4, letters: 1, stop: 1.4, bags: 2.2, bins: 1.2, sofa: .3, trolley: .7, bicycle: .8, crates: 1, burst: .3, manhole: .4 },
    terrace: { bins: 4, bags: 1.6, sofa: .8, mattress: .7, letters: .8, phone: .4, bicycle: .9, pram: .2, crates: .5, leaves: 1.2, skip: .25, burst: .3, manhole: .35 },
    court: { bins: 1.6, crates: 2, bollards: 1.6, bags: 1.2, bicycle: 1, rubble: 1, letters: .3, leaves: 1.4, pram: .2 },
    closes: { bins: 2, letters: 1, leaves: 3, bicycle: .6, skip: .5, mattress: .3, burst: .25, stop: .6, pram: .15 },
    estate: { bags: 2.6, trolley: 1.8, sofa: 1, mattress: 1.4, bins: .6, leaves: .8, stop: .7, phone: .6, skip: .5, manhole: .3 },
    works: { drums: 2.6, crates: 2.6, skip: 1, rubble: 1.2, bags: .7, manhole: .6, burst: .4, leaves: .6 },
    park: { leaves: 4, bench: 1.4, bicycle: .4, bags: .3 }, allot: { leaves: 3, crates: .8, bins: .6, bags: .5 },
    flood: { sandbags: 3, crates: 1, bags: 1, bins: 1, leaves: 1, mattress: .4 }
  };
  const draw = (b, mix) => { let sum = 0; for (const n in mix) sum += mix[n]; let r = b.rnd() * sum; for (const n in mix) if ((r -= mix[n]) < 0) return n; return 'leaves'; };

  function clutter(b, s, { groups = null, many = 1, from = s.from, to = s.to, wires: wired = true, every = s.kind === 'main' ? 25.6 : 32, first = null, doors = null } = {}) {
    if (!s.kind || !s.pave) return;
    const k = kit(b, s), mix = groups || MIX[b.id] || MIX.terrace, off = first ?? (s.id === 'n' || s.id === 'w' ? every * .25 : every * .75), poles = wired ? wires(b, s) : false, spots = [];
    // Where things already stand at the kerb: lamps, poles, and the way out of a door.
    const busy = t => { const l = Math.abs(((t - off) % every + every * 1.5) % every - every / 2); if (l < 2.2 || poles && Math.abs(((t - 16) % 32 + 48) % 32 - 16) < 1.8) return true; return spots.some(q => Math.abs(q - t) < 9); };
    const ways = []; if (doors) for (const h of doors) { const H = h && P.HOUSES.get(h.id); if (!H) continue; for (const d of H.doors) { const a = d.yaw || 0, q = h.at(d.x + Math.cos(a) * .45, d.z - Math.sin(a) * .45), u = s.along === 'x' ? q[0] : q[1], v = s.at(u, s.edge); if (Math.hypot(v.x - q[0], v.z - q[1]) < 3) ways.push(u); } } k.ways = ways;
    const n = Math.max(1, Math.round((to - from) / 128 * (2.4 + b.rnd() * 2) * many)), room = (to - from - 12) / n; if (room < 5) return;
    let last = null;
    for (let i = 0; i < n && k.n < 14; i++) {
      let t = 0, ok = false; for (let q = 0; q < 5 && !ok; q++) { t = from + 6 + room * (i + .12 + b.rnd() * .76); ok = !busy(t) && !ways.some(w => Math.abs(w - t) < 1.7); } if (!ok) continue;
      let name = draw(b, mix); if (name === last) name = draw(b, mix); last = name; spots.push(t); k.t = t; GROUPS[INROAD[name] && (s.half < 3 && INROAD[name] > 1.8 || !ours(b, s, t, INROAD[name])) ? 'leaves' : name](k);
    }
    // By a door or two: one dustbin, close to the wall.
    if (ways.length) for (let i = 0; i < 2; i++) { k.t = b.pick(ways); const e = b.rnd() < .5 ? .98 : -.98; if (!ways.some(w => Math.abs(w - k.t - e) < .85)) k.put(b.pick(BINS), e, s.pave - (s.pave > 3 ? .62 : .36), b.rnd() * 6); }
    // The near corner: a sign on a pole, or the street's name, that nobody can read any more; on a main road amber lights,
    // where the round kerb ends.
    if (s.from > 1 && from === s.from) { k.t = s.from; const r = b.rnd(); if (s.kind === 'main') { const o = P.street(s.along === 'x' ? 'z' : 'x', s.along === 'x' ? b.bx : b.bz, s.along === 'x' ? b.bz : b.bx); k.t += 4.7 - (o ? o.pave : 0); signals(k); } else if (r < .3) k.put(r < .2 ? 'sign_round' : 'sign_round_b', 2.4, .4, HALF); else if (r < .5 && k.wide > 1.4) k.put('sign_street', 1.4, s.pave - .1, 0); }
    // Iron in the road, once for both its sides, and where something may climb out.
    if (s.id === 'n' || s.id === 'w') for (let t = from + b.rand(8, 30); t < to - 4; t += b.rand(38, 62)) { k.t = t; k.put('manhole', 0, -s.half + b.rand(-.7, .7), b.rnd() * 6); }
    for (let i = 0; i < 3; i++) { k.t = from + (to - from) * (i + b.rnd()) / 3; const p = k.at(0, i === 1 && s.pave > 1.5 ? s.pave * .5 : -.75); b.grave(p.x, p.z); }
  }
  // Traffic lights that have stood on amber since that night: one a corner, seen by whoever comes to the crossing.
  function signals(k) {
    const { b, s } = k, turn = -HALF; if (!k.put('traffic_light', -.4, .4, turn)) return;
    const p = k.at(-.4, .4), id = `tl${b.bx}:${b.bz}${s.id}`, a = p.yaw + turn; b.whileLit(id, 'traffic_light_glow', p.x, p.z, a); b.lamp(p.x + Math.sin(a) * .35, 2.86, p.z + Math.cos(a) * .35, AMBER, .4, { id, group: 'street', reach: 7, power: .3 });
  }

  /* ---------------------------------------------------------------- wires */
  // Which side of a street has the poles (0: none, 1: the block south or east of it, -1: the other): the same all along it.
  const poleSide = (axis, line) => { const h = hash(line, axis === 'x' ? 1 : 2, 831, 5); return h < .26 ? 1 : h < .52 ? -1 : 0; };
  function wires(b, s) {
    if (s.kind !== 'street' && s.kind !== 'works') return false; const into = s.id === 'n' || s.id === 'w' ? 1 : -1; if (poleSide(s.along, s.line) !== into) return false;
    const m = s.along === 'x' ? b.bx : b.bz, next = P.street(s.along, s.line, m + 1), D = s.half + .42;
    for (let t = 16; t < BLOCK; t += 32) {
      let p = s.at(t, D); const x = p.x, z = p.z, yaw = p.yaw, on = !inPlace(b, x, z) && !beyond(b, x, z) && t > s.from && t < s.to; if (on) b.add('pole_wire', x, z, yaw, 1, 0, b.rand(-.02, .02), b.rand(-.02, .02));
      if (t + 32 > BLOCK && !(next && next.pave && next.half === s.half)) continue;
      p = s.at(t + 32, D); if (beyond(b, x, z) || beyond(b, p.x, p.z)) continue; const dx = p.x - x, dz = p.z - z, L = Math.hypot(dx, dz); b.add('wire_span', x + dx / 2, z + dz / 2, Math.atan2(-dz, dx), L / 32, 8.24 - 1.4 * L / 32);
      // to a house over the way, now and then to one behind it
      for (let i = 0; i < 2; i++) if (on && b.rnd() < .55) { const a = yaw - HALF + b.rand(-.55, .55), fall = b.rand(-.24, -.17), l = 6 * Math.cos(fall); b.add('wire_drop', x + Math.cos(a) * l, z - Math.sin(a) * l, a, 1, 8.2 - 1.4 + 6 * Math.sin(fall), 0, fall); }
    }
    return true;
  }

  /* ---------------------------------------------------------------- parked cars */
  // In a narrow street cars stand on one side at a time, by stretches of 21 m: is it this one, from t - r to t + r?
  function ours(b, s, t, r) { if (s.half >= 4.3) return true; const m = s.along === 'x' ? b.bx : b.bz, here = s.id === 'n' || s.id === 'w' ? 1 : 0; for (const q of [t - r, t + r]) if ((hash(s.line * 7 + m, Math.floor(q / 21), s.along === 'x' ? 841 : 842, 5) < .5 ? 1 : 0) !== here) return false; return true; }
  function parked(b, s, { share = .4, chance = share, kinds = null, from = s.from + 9.5, to = s.to - 9.5 } = {}) {
    if (!s.kind || !s.pave || s.half < 3) return;
    const C = P.CARS || {}, list = kinds || C.parked || ['car_saloon_a', 'car_small_a'], narrow = s.half < 4.3, set = P.car || ((g, ...a) => g.add(...a.slice(0, 4)));
    let before = '', left = b.rnd() < .5 ? 2 + (b.rnd() * 3 | 0) : 0;  // (they stand in clusters: some run of places full, then a gap)
    for (let t = from + b.rnd() * 3; t < to;) {
      let name = b.rnd() < .05 && C.broken ? b.pick(C.broken) : b.pick(list); if (name === before) name = list[(list.indexOf(name) + 1) % list.length]; const size = P.PARTS.get(name).size, long = size[2], u = t + long / 2; if (u + long / 2 > to) break;
      if (left <= 0) { if (b.rnd() < chance * .55) left = 1 + (b.rnd() * 4 | 0); else { t += long + 1.5; continue; } } left--;
      if (!ours(b, s, u, long / 2 + .8)) { t += 3; continue; }
      const r = b.rnd(), up = !narrow || r > .16 ? 0 : 1, wide = Math.min(size[0], 1.98), away = b.rnd() < .18 ? -HALF : HALF, p = s.at(u, s.half - wide / 2 - (up ? -.38 : b.rand(.14, .34)));
      // (nor on the sofa or the hole somebody left at the kerb)
      const c = Math.sin(p.yaw + HALF), d = Math.cos(p.yaw + HALF); let room = !inPlace(b, p.x, p.z) && !beyond(b, p.x, p.z); for (let q = -1; q <= 1 && room; q++) room = b.free(p.x + c * q * (long / 2 - .5), p.z + d * q * (long / 2 - .5), .7, -9);
      if (room) before = name; if (room) set(b, name, p.x, p.z, p.yaw + away + b.rand(-.025, .025), { lights: r > .93 && C.broken && !C.broken.includes(name), y: up ? .05 : 0, tz: up ? .055 * (away > 0 ? 1 : -1) : 0 });
      t += long + b.rand(.7, 2.4);
    }
  }
  /* ---------------------------------------------------------------- ground nobody uses */
  // What has grown where nobody built: up to `most` thickets, a tree with scrub at its foot, on what a land has left free of its
  // block. off(x, z): true where people walk. Called last of all, so that nothing else has to give way.
  const TREES = ['tree_bare_a', 'tree_plane_b', 'tree_bare_b', 'tree_poplar', 'tree_willow'], SCRUB = ['bush_a', 'bush_b', 'weeds', 'hedge_wild', 'bush_b', 'weeds'], THROWN = ['stuff_tyre', 'trolley', 'log', 'stuff_mattress', 'pram', 'rubble_s'];
  function copse(b, { most = 6, room = 6.5, off = null, x0 = 9, z0 = 9, x1 = BLOCK - 9, z1 = BLOCK - 9 } = {}) {
    let n = 0, last = ''; for (let i = 0; i < most * 5 && n < most; i++) {
      const x = b.rand(x0, x1), z = b.rand(z0, z1); if (beyond(b, x, z) || off && off(x, z) || !b.free(x, z, room, .2)) continue; n++;
      let tree = b.pick(TREES); if (tree === last) tree = TREES[(TREES.indexOf(tree) + 1) % TREES.length]; last = tree; const bare = b.rnd() < .22; if (!bare) b.add(tree, x, z, b.rnd() * 6, b.rand(.8, 1.2)); b.reserve(x, z, 3.6); b.paint('mud', x, z, 3.4, .6, .8);
      for (let j = bare ? 4 : 3, a = b.rnd() * 6; j > 0; j--) { a += b.rand(1.2, 2.4); const r = b.rand(1.9, 3.3); b.add(b.pick(SCRUB), x + Math.cos(a) * r, z + Math.sin(a) * r, b.rnd() * 6, b.rand(.75, 1.2)); }
      if (b.rnd() < .3) b.add(b.pick(THROWN), x + b.rand(-.5, .5) + (bare ? 0 : 1.3), z + b.rand(-.6, .6), b.rnd() * 6);
    }
    return n;
  }
  return Object.assign(P, { clutter, parked, wires, ours, copse, GROUPS, CLUTTER: MIX });
});
