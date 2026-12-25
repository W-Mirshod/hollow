// The Folded Town's terraces: how the rows are set out. A block has rows along its four streets, corner houses, yards behind
// them and cobbled lanes behind the yards; in the middle either an inner street with two more rows, or open ground. One of nine
// compositions (COMPOSE below) says which, and what one walks up to there. Plans: parts-terrace.js. Contracts: docs/TOWN.md.
//
// A side is laid out from tokens: S one house (6.5 m), P pairs (13 m) as many as fit, M the mouth of a lane (4.4 m and more),
// A an alley, W a wide gap where houses stood. What is left over goes to the mouths and alleys, so that no row has a hole
// nobody meant. Houses that are the same in every run (the story's) are in FIXED and SEALED at the end.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-terrace.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t, { BLOCK } = P, { UNIT, CORNER } = P.TERRACE, DEEP = 8.8, YARD = 7.2, BACK = DEEP + YARD, LANE = 4.2, MOUTH = 4.4, SODIUM = [1, .52, .14], WARM = [1, .66, .3];
  const lives = s => !!s.kind && s.kind !== 'rail' && s.kind !== 'motorway';

  /* ---------------------------------------------------------------- streets of a block's own */
  // A side along a street that runs through the middle of a block, half way between two of its sides (a0, a1). into: +1 when
  // its houses lie toward larger x or z. The same tools as street.js gives its sides.
  function within(a0, a1, into, half, pave, from, to) {
    const x = a0.along === 'x', o = { x: 0, z: 0, yaw: 0 }, M = []; for (let i = 0; i <= 17; i++) { const u = a0.at(i * 8 - 4, 0), v = x ? u.z : u.x, w = a1.at(i * 8 - 4, 0); M.push((v + (x ? w.z : w.x)) / 2); }      // (every 8 m, straight between)
    const mid = t => { const q = (t + 4) / 8, i = Math.max(0, Math.min(16, Math.floor(q))); return M[i] + (M[i + 1] - M[i]) * (q - i); };
    return { id: into > 0 ? 'j' : 'i', along: a0.along, kind: 'lane', half, pave, edge: half + pave, from, to, at(t, d) {
      const v = mid(t), g = (mid(t + 1) - mid(t - 1)) / 2, l = Math.sqrt(1 + g * g), dt = -g * into * d / l, du = into * d / l, ft = g * into / l, fu = -into / l;
      if (x) { o.x = t + dt; o.z = v + du; o.yaw = Math.atan2(ft, fu); } else { o.x = v + du; o.z = t + dt; o.yaw = Math.atan2(fu, ft); } return o;
    } };
  }
  // Something painted along a side, d metres from the middle of its street.
  function along(b, s, d, t0, t1, channel, half, v, soft = .4) { let p = s.at(t0, d), x = p.x, z = p.z; for (let t = t0; t < t1 - .01; t += 16) { p = s.at(Math.min(t1, t + 16), d); b.strip(channel, x, z, p.x, p.z, half, v, soft); x = p.x; z = p.z; } }
  // Its surface, kerbs and iron lamps (P.pave() is for the streets between blocks).
  function layStreet(b, s, { lamps = .75, first = 9, every = 26, mask = 'cobble', kerbs = true, group = 'street' } = {}) {
    const wide = Math.min(s.half, 5); along(b, s, s.half - wide / 2, s.from, s.to, mask, (wide / 2 + .3) / .8, 1, .4); if (s.half > wide) { along(b, s, (s.half - wide) / 2, s.from + 3, s.to - 3, 'grass', (s.half - wide) / 2 + .6, .85, .4); along(b, s, s.half - wide / 2, s.from, s.to, 'grass', wide / 2 + .2, 0, .4); } along(b, s, s.half + s.pave / 2, s.from, s.to, 'pave', s.pave / 2 + .5, 1, .7); along(b, s, s.half + s.pave / 2, s.from, s.to, 'grass', s.pave / 2 + .8, 0, .5); if (s.half <= wide) along(b, s, s.half / 2, s.from, s.to, 'grass', s.half / 2 + 1, 0, .8);
    if (kerbs) for (let t = s.from; t < s.to - 3;) { const l = s.to - t >= 16 ? 16 : 8, p = s.at(Math.min(t + l / 2, s.to - l / 2), s.half + .1); b.add(l > 8 ? 'kerb_long' : 'kerb', p.x, p.z, p.yaw); t += l; }
    for (let t = s.from + first, i = 0; t < s.to - 2; t += every, i++) lamp(b, s, t, s.half + .5, `t${b.bx}:${b.bz}${s.id}${i}`, b.rnd() < lamps, group);
  }
  // One cast-iron lamp. burns: false for a dead one.
  function lamp(b, s, t, d, id, burns = true, group = 'street', power = 1) {
    const p = s.at(t, d), x = p.x, z = p.z, yaw = p.yaw, L = P.LAMPS && P.LAMPS.lamp_old || { y: 3.6, power: .6, reach: 14, size: .85 }; if (!b.free(x, z, .15, .1)) return; b.add('lamp_old', x, z, yaw); b.reserve(x, z, .3); if (!burns) return;
    b.lamp(x, L.y, z, SODIUM, L.size, { id, group, reach: L.reach, power: L.power * power, live: b.rnd() < .12 ? 1 : 0 }); b.whileLit(id, 'lamp_old_glow', x, z, yaw);
  }
  // A lamp on a wall: x, z on its face, yaw the way out of it.
  function wallLamp(b, x, z, yaw, y, id, burns) { b.add('lamp_wall', x, z, yaw, 1, y); if (!burns) return; b.lamp(x + Math.sin(yaw) * .42, y + .36, z + Math.cos(yaw) * .42, SODIUM, .7, { id, group: 'street', reach: 12, power: .5, live: b.rnd() < .25 ? 1 : 0 }); b.whileLit(id, 'lamp_wall_glow', x, z, yaw, 1, y); }

  /* ---------------------------------------------------------------- a row */
  const KINDS = { flat: { ids: ['terr_a', 'terr_a2', 'terr_a3'], one: ['terr_e3', 'terr_e', 'terr_e2'], back: 0 }, bays: { ids: ['terr_b', 'terr_b3', 'terr_b2'], one: ['terr_e3', 'terr_e2', 'terr_e'], back: 2.1 }, tall: { ids: ['terr_c', 'terr_c2'], one: ['terr_e', 'terr_e3', 'terr_e2'], back: 0 } };
  let story = []; const spent = { things: 0, lamps: 0, lit: 17 };                 // discs of the story's houses in the block at hand (settled() below)
  // The stretches of a side on which a house can stand: landmarks and the houses of the story take their part of it.
  // (Only they are asked: the block's own streets are out of the way by what a side is, and asking b.free() costs milliseconds.)
  function frontage(b, s, from, to, back) {
    const near = P.LANDMARKS.filter(m => Math.abs(m.x - b.x0 - 64) < 66 + m.r && Math.abs(m.z - b.z0 - 64) < 66 + m.r).map(m => [m.x - b.x0, m.z - b.z0, m.r]).concat(story); const out = []; if (!near.length) return to - from > 3 ? [[from, to]] : out; let a = null;
    const clear = t => { for (const d of [1, 4.4, 8]) { const p = s.at(t, s.edge + back + d); for (const m of near) if ((m[0] - p.x) ** 2 + (m[1] - p.z) ** 2 < (m[2] + .12) ** 2) return false; } return true; };
    for (let t = from; t <= to + .01; t += .5) { const ok = clear(Math.min(t, to)); if (ok && a === null) a = t; if (a !== null && (!ok || t + .5 > to + .01)) { const e = ok ? to : t - .5; if (e - a > 3) out.push([a, e]); a = null; } } return out;
  }
  // The tokens of a stretch of `length` metres as widths: [[token, metres], ...], filled exactly.
  function measure(tokens, length, gapTooth) {
    const wide = t => t === 'S' || t === 'G' ? UNIT : t === 'M' ? MOUTH : t === 'A' ? 1.5 : t === 'W' ? UNIT * 2.6 : 0; let list = tokens.slice();
    while (list.length > 1 && list.reduce((n, t) => n + wide(t), 0) > length) list.splice(list.lastIndexOf('P') === list.length - 1 ? 0 : list.length - 1, 1);
    const fixed = list.reduce((n, t) => n + wide(t), 0), room = length - fixed, pairs = Math.max(0, Math.floor(room / (UNIT * 2))), places = list.filter(t => t === 'P').length; let left = room - pairs * UNIT * 2, k = 0; const out = [];
    for (const t of list) { if (t !== 'P') { out.push([t, wide(t)]); continue; } const n = Math.floor(pairs * (k + 1) / places) - Math.floor(pairs * k / places); k++; for (let i = 0; i < n; i++) out.push(['P', UNIT * 2]); }
    if (left >= UNIT) { out.splice(1 + Math.floor(out.length * .6), 0, [gapTooth ? 'G' : 'S', UNIT]); left -= UNIT; }
    const soft = out.filter(o => o[0] === 'M' || o[0] === 'A' || o[0] === 'W'); if (soft.length) for (const o of soft) o[1] += left / soft.length; else if (left > .06) { if (left < 1.3) for (const e of [0, 1]) out.splice(e ? out.length : 0, 0, ['-', left / 2]); else out.splice(1 + Math.floor(out.length / 2), 0, ['A', left]); }
    return out;
  }
  // Lays a side out. o: { tokens, from, to, kind, lit, shut, main (which of its skins most have), yards, gap, dark, each(house, token) }
  // -> { houses, mouths: [{ t, w }] }
  function row(b, s, o) {
    const K = KINDS[o.kind || 'flat'], back = K.back, made = { houses: [], mouths: [], kind: o.kind, back }, main = o.main ?? b.pick([0, 0, 1, 2]), parts = frontage(b, s, o.from ?? s.from, o.to ?? s.to, back), longest = parts.reduce((m, p) => Math.max(m, p[1] - p[0]), 0);
    for (const [a, e] of parts) {
      const last = ['', '']; let t = a; const plan = measure(e - a > longest - .1 ? o.tokens : ['P'], e - a, o.gap ?? b.rnd() < .35);
      for (const [token, w] of plan) {
        const mid = t + w / 2; t += w; if (token === '-') continue;
        if (token === 'M' || token === 'A' || token === 'W') { made.mouths.push({ t: mid, w, token }); const p = s.at(mid, s.edge + back + 1), x = p.x, z = p.z, q = s.at(mid, s.edge + back + BACK + 2.5); b.strip(token === 'W' ? 'mud' : 'cobble', x, z, q.x, q.z, w / 2 + .3, token === 'W' ? .7 : 1, .4); b.strip('grass', x, z, q.x, q.z, w / 2 + .4, token === 'W' ? .25 : 0, .6); if (token !== 'W') b.reserve(q.x, q.z, Math.min(2, w / 2)); if (token === 'M' && b.rnd() < .6) { const g = s.at(mid, s.edge + back + .5); b.add('terr_wall_gate', g.x, g.z, g.yaw); } continue; }
        const one = token !== 'P', set = back; let id = token === 'G' ? b.pick(['terr_gap', 'terr_gap2']) : one ? b.rnd() < .5 ? K.one[0] : b.pick(K.one) : b.rnd() < .68 ? K.ids[main % K.ids.length] : b.pick(K.ids); if (id === last[0] && id === last[1] && !one) id = K.ids[(K.ids.indexOf(id) + 1) % K.ids.length]; last.unshift(id);      // (never three alike side by side)
        const p = s.at(mid, s.edge + set + DEEP / 2);
        const h = P.put(b, id, p.x, p.z, p.yaw, { lit: spent.lamps >= spent.lit ? 0 : token === 'G' ? .3 : o.lit ?? .35, shut: o.shut ?? .35, ...(o.only ? { v: o.only } : {}) }); if (!h) continue;
        h.t = mid; h.w = w; h.side = s; h.token = token; made.houses.push(h); if (back && token === 'P') { const q = h.at(0, DEEP / 2 + 1.05); b.add(b.pick(['terr_front_a', 'terr_front_b']), q[0], q[1], h.yaw); }
        if (o.yards !== false) yard(b, h, one); if (o.each) o.each(h, token);
      }
    }
    // the ground under it all: bare under the floors, concrete and mud in the yards, a coal hole here and there
    const f = o.from ?? s.from, g = o.to ?? s.to; along(b, s, s.edge + back + 4.4, f, g, 'grass', 5.3, 0, .7); along(b, s, s.edge + back + 4.4, f, g, 'pave', 4.6, .6, .5); if (o.yards !== false) { along(b, s, s.edge + back + DEEP + 3.6, f, g, 'yard', 4.4, .75, .5); along(b, s, s.edge + back + DEEP + 3.6, f, g, 'grass', 4.2, .12, .6); }
    if (back) along(b, s, s.edge + back / 2, f, g, 'grass', 1.6, .45, .6);
    for (const m of made.mouths) if (m.token === 'W') { const p = s.at(m.t, s.edge + back + .6), x = p.x, z = p.z, q = s.at(m.t, s.edge + back + BACK); for (const c of ['pave', 'yard']) b.strip(c, x, z, q.x, q.z, m.w / 2, 0, .2, true); }
    return made;
  }
  function yard(b, h, one) {
    const w = one ? 2.6 : 5.8; for (const [x, z] of [[-w, -6.2], [w, -6.2], [-w, -11], [w, -11], [0, -11]]) { const q = h.at(x, z); if (!b.free(q[0], q[1], .25, .1)) return; }
    const q = h.at(0, -(DEEP / 2 + YARD / 2)); b.add(one ? 'terr_yard_s' : b.pick(['terr_yard_a', 'terr_yard_b', 'terr_yard_c', 'terr_yard_a']), q[0], q[1], h.yaw); h.yard = true;
    for (const x of one ? [0] : [-3.4, 3.4]) { const e = h.at(x, -8); b.reserve(e[0], e[1], 3.3); } if (b.rnd() < .1) { const g = h.at(one ? 0 : b.pick([-2.4, 2.4]), -7.2); b.grave(g[0], g[1]); }
  }
  // The corner house of two sides, its cut door to the crossing: where it stands. k: 0 north-west, 1 north-east, 2 south-east, 3 south-west.
  function cornerAt(sides, k) {
    const h = sides[k < 2 ? 0 : 2], v = sides[k === 0 || k === 3 ? 3 : 1], yaw = [PI, PI / 2, 0, -PI / 2][k], c = Math.cos(yaw), n = Math.sin(yaw); let x = k === 0 || k === 3 ? 0 : BLOCK, z = k < 2 ? 0 : BLOCK;
    for (let i = 0; i < 3; i++) { z = h.at(x, h.edge).z; x = v.at(z, v.edge).x; } return { x: x - (c + n) * CORNER / 2, z: z - (c - n) * CORNER / 2, yaw };
  }
  // Where along a side the first house beside a corner shop may start (end 1: the last one end). The streets bend a little and
  // the shop stands square, so its flank is measured against the house's own: they touch, and neither stands in the other's parlour.
  function beside(sides, s, k, back, end) {
    const q = cornerAt(sides, k), e = CORNER / 2, w = UNIT; let t = end ? s.to - CORNER : s.from + CORNER;
    for (let i = 0; i < 3; i++) {
      const p = s.at(end ? t - w : t + w, s.edge + back + DEEP / 2), c = Math.cos(p.yaw), n = Math.sin(p.yaw), at = (x, z) => (x - p.x) * c - (z - p.z) * n, far = Math.sign(at(q.x, q.z)); let near = 1e9;
      for (const [a, d] of [[-e, -e], [e, -e], [-e, e], [e, e]]) near = Math.min(near, far * at(q.x + a, q.z + d)); t += (w + .04 - near) * (end ? -1 : 1);
    }
    return t;
  }
  function corner(b, sides, k, shut, lit) { const p = cornerAt(sides, k); return P.put(b, shut ? 'terr_shop2' : 'terr_shop', p.x, p.z, p.yaw, { lit, shut: shut ? 1 : .15, v: shut ? 'b' : 'a' }); }

  /* ---------------------------------------------------------------- the ground behind */
  // Gardens in a rectangle, as strips about seven metres wide with their sheds at the far end; one shed may have its lamp lit.
  function gardens(b, x0, z0, x1, z1, { alongX = true, lit = .5, wild = .3, flip = false, name = 'g' } = {}) {
    const w = alongX ? x1 - x0 : z1 - z0, d = alongX ? z1 - z0 : x1 - x0; if (d < 4.4 || w < 8) return; const n = Math.floor(w / 7.4), at = (u, v) => { const q = flip ? d - v : v; return alongX ? [x0 + u, z0 + q] : [x0 + q, z0 + u]; }, turn = (alongX ? 0 : PI / 2) + (flip ? PI : 0), bright = Math.floor(b.rnd() * n);
    for (let i = 0; i < n; i++) {
      if (spent.things > MOST - 72) return; const u = (i + .5) * w / n, idle = b.rnd() < wild, shed = d > 12.6 && (b.rnd() < .3 || i === bright), q = at(u, 5.2);
      if (d > 10 && (!idle || i === bright)) { if (b.free(q[0], q[1], 2.6)) { b.add(b.pick(['terr_plot_a', 'terr_plot_a', 'terr_plot_b']), q[0], q[1], turn); b.reserve(q[0], q[1], 3.2); b.paint('mud', q[0], q[1], 4.6, .75, .4); } }
      else if (d > 10 || idle) { const e = at(u + b.rand(-1, 1), d * b.rand(.3, .7)); b.put(b.pick(['bush_a', 'bush_b', 'weeds']), e[0], e[1], b.rand(0, 6), b.rand(.8, 1.3)); }
      else { const e = at(u, d / 2); if (b.put(b.rnd() < .7 ? 'terr_beds' : 'terr_beans', e[0], e[1], turn)) b.paint('mud', e[0], e[1], 3, .75, .4); }
      if (shed) { const e = at(u + .4, d - 1.3); if (b.put('terr_shed', e[0], e[1], turn + PI + b.rand(-.05, .05)) && i === bright) { const o = at(u - 1.5, d - 1.1); b.put('terr_butt', o[0], o[1]); if (b.rnd() < lit) b.lamp(e[0], 1.7, e[1], WARM, .35, { id: `shed${b.bx}:${b.bz}:${name}`, group: 'house', reach: 8, power: .6, live: .5 }); if (b.chance(.4)) b.loot(b.pick(['cells', 'med']), e[0], e[1]); } }
    }
  }
  // A yard wall along the back of a side's pavement from t = a, where a way in is left, to e.
  function closeOff(b, s, a, e) {
    const f = e > a ? 1 : -1; let room = Math.abs(e - a), t = e; if (room < 4 || spent.things > MOST - 60) return;
    for (const [name, w] of [['terr_wall', 9.6], ['terr_wall', 9.6], ['wall_high', 2.4], ['wall_high', 2.4], ['wall_high', 2.4]]) { if (room - w < 1.3) continue; const p = s.at(t - f * w / 2, s.edge + .2), x = p.x, z = p.z; b.add(name, x, z, p.yaw + (name === 'terr_wall' && b.rnd() < .5 ? PI : 0)); for (let k = -w / 2 + .8; k < w / 2; k += 1.6) b.reserve(x + Math.cos(p.yaw) * k, z - Math.sin(p.yaw) * k, .5); t -= f * w; room -= w; }
    const p = s.at(t, s.edge + .2); b.add('wall_high_pier', p.x, p.z, p.yaw);
  }
  // Earth and grass where the neighbouring land's paving would reach in; and what grows along the edges of open ground.
  function bare(b, x, z, r) { for (const c of ['pave', 'yard', 'gravel']) b.paint(c, x, z, r, 0, .25, true); }
  function wild(b, x0, z0, x1, z1, n) { for (let i = 0; i < n; i++) { const e = b.rnd(), t = b.rnd(), m = b.rand(1.6, 6), [x, z] = e < .25 ? [x0 + m, lerp(z0, z1, t)] : e < .5 ? [x1 - m, lerp(z0, z1, t)] : e < .75 ? [lerp(x0, x1, t), z0 + m] : [lerp(x0, x1, t), z1 - m]; b.put(b.pick(['bush_a', 'bush_b', 'weeds', 'hedge_wild', 'weeds', 'bush_a', i < 3 ? 'tree_bare_b' : 'bush_b']), x, z, b.rand(0, 6), b.rand(.8, 1.3)); } }
  // Lines of washing nobody took in, post to post.
  function drying(b, x, z, yaw, n = 3) { const c = Math.cos(yaw), s = Math.sin(yaw); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 2.6, px = x + s * o, pz = z + c * o; if (!b.free(px, pz, 1.6)) continue; b.reserve(px, pz, 1.4); for (const e of [-1, 1]) b.add('terr_post', px + c * 2.4 * e, pz - s * 2.4 * e, yaw); if (b.rnd() < .85) b.add(b.pick(['terr_wash_a', 'terr_wash_b']), px, pz, yaw, 1, 2.3); } }
  // The lane behind a side's yards: setts, its middle gutter, washing across it, bins, a lamp at one end; and where things come from.
  function lane(b, s, d, t0, t1, { across = true, bright = .5 } = {}) {
    along(b, s, d, t0, t1, 'cobble', LANE / 2 + .5, 1, .35); along(b, s, d, t0, t1, 'grass', LANE / 2 + .5, 0, .5); along(b, s, d, t0 + 2, t1 - 2, 'wet', .55, .62, 1); let p;
    if (across) for (let t = t0 + b.rand(8, 16); t < t1 - 8; t += b.rand(16, 34)) { p = s.at(t, d); const w = b.pick(['terr_wash_a', 'terr_wash_b']); if (b.free(p.x, p.z, .5, -99)) b.add(w, p.x, p.z, p.yaw + PI / 2, LANE / 4.8 * 1.02, 2.12); }
    for (let t = t0 + b.rand(5, 16); t < t1 - 4; t += b.rand(18, 36)) { const name = b.pick(['bin_wheel', 'bin_bags', 'stuff_crates', 'stuff_mattress', 'stuff_chair_down', 'bin_wheel', 'stuff_tyre', 'weeds']); p = s.at(t, d + b.pick([-1, 1]) * (LANE / 2 - Math.max(.45, P.PARTS.get(name).size[2] / 2 + .08)));      /* (as far from the yard's wall as it is deep) */ b.put(name, p.x, p.z, p.yaw + (b.rnd() < .5 ? 0 : PI)); }
    for (let t = t0 + 8; t < t1; t += 40) { p = s.at(t, d); b.grave(p.x, p.z); } lamp(b, s, b.rand(t0 + 3, t1 - 3), d + LANE / 2 - .25, `l${b.bx}:${b.bz}${s.id}`, b.rnd() < bright);
  }

  /* ---------------------------------------------------------------- compositions */
  // Each: { inner: true (an inner street with two rows) | false (open ground in the middle), plain: its houses stand on the pavement
  // (their little gardens would make it too many things), weight, and how its rows are lit }.
  // scene(k): k is what frame() worked out: b, houses of the inner street (or the rectangle of open ground), sides.
  const COMPOSE = {
    // The tables of a street party, all down the street, as they stood when everybody got up at once.
    party: { inner: true, plain: true, weight: 1, lamps: .55, lit: .3, scene({ b, I, J, t0, t1 }) {
      const a = t0 + b.rand(10, 18), e = t1 - b.rand(10, 18); let p; for (let t = a, i = 0; t < e; t += 5.45, i++) { if (b.rnd() < .1) continue; p = I.at(t, 0); b.add('terr_party', p.x, p.z, p.yaw + (i % 2 ? PI : 0) + b.rand(-.02, .02)); b.reserve(p.x, p.z, 1.6); }
      for (let t = a - 6; t < e + 6; t += b.rand(7, 9)) { p = I.at(t, 0); b.add('terr_bunting', p.x, p.z, p.yaw + PI / 2, 1, b.rand(4.1, 4.6)); } p = I.at((a + e) / 2, 0); b.lamp(p.x, 3.2, p.z, WARM, .5, { id: `party${b.bx}:${b.bz}`, group: 'house', reach: 13, power: .8, live: .4 });
    } },
    // Every door of the street stands open, and before every one stands a pair of shoes.
    open: { inner: true, plain: true, weight: 1, shut: 0, lamps: .7, lit: .12, scene({ b, inside }) { for (const h of inside) { const d = P.HOUSES.get(h.id).doors[0]; if (!d || h.token === 'G') continue; const q = h.at(h.token === 'P' ? .45 : d.x + .45, d.z + .72); b.add(h.token === 'P' ? 'terr_shoes' : 'stuff_shoes', q[0], q[1], h.yaw); } } },
    // A dark street. One house has its light on and its door open, and a chair stands in the road before it, looking in.
    chair: { inner: true, weight: 1.2, lamps: 0, lit: 0, dark: true, scene({ b, inside }) {
      const l = inside.filter(h => h.token === 'P'), h = l[Math.floor(l.length * b.rand(.35, .65))]; if (!h) return; const H = P.HOUSES.get(h.id), d = H.doors[0], q = h.at(d.x + .45, d.z + 3.3), back = KINDS.bays.ids.includes(h.id) ? 2.1 : 0, r = back ? h.at(d.x + .45, d.z + 5) : q;
      if (!h.lit) { const key = h.key; H.lamps.forEach((L, i) => { const p = h.at(L.x, L.z); b.lamp(p[0], L.y ?? 2.1, p[1], WARM, .5, { id: key, group: 'house', reach: 12, power: 1, ...(i ? {} : { house: [b.x0 + h.x, b.z0 + h.z, h.yaw, H.w / 2, H.d / 2] }) }); }); b.whileLit(key, `${h.id}_lit_a`, h.x, h.z, h.yaw); h.lit = true; const p = h.at(d.x + .45, d.z - 1.2); b.lamp(p[0], 2.2, p[1], WARM, .4, { id: key, group: 'house', reach: 9, power: .8 }); }
      b.add('terr_chair', r[0], r[1], h.yaw + PI); b.reserve(r[0], r[1], 1.2); const g = h.at(d.x + 4, d.z + 4); b.grave(g[0], g[1]); if (b.chance(.5)) b.loot('med', ...h.at(4.3, 1.2));
    } },
    // They were moving out. The van is half full.
    removal: { inner: true, weight: 1, lamps: .6, lit: .3, scene({ b, inside }) {
      const l = inside.filter(h => h.token === 'P' && h.lit), h = l.length ? b.pick(l) : b.pick(inside); if (!h) return; const H = P.HOUSES.get(h.id), back = KINDS.bays.ids.includes(h.id) ? 2.1 : 0, v = h.at(6.2, DEEP / 2 + back + 3.6), m = h.at(.2, DEEP / 2 + back + 2.6);
      if (b.free(v[0], v[1], .8)) { b.add('van_b', v[0], v[1], h.yaw + PI / 2); b.reserve(v[0], v[1], 2.4); } if (b.free(m[0], m[1], .5)) { b.add('terr_removal', m[0], m[1], h.yaw + b.rand(-.15, .15)); b.reserve(m[0], m[1], 2.2); } const s = h.at(-4.2, DEEP / 2 + back + 2.2); b.put('stuff_piano', s[0], s[1], h.yaw + .35); if (H && b.chance(.4)) b.loot('ammo', ...h.at(1.5, 1.5));
    } },
    // No church, no hall: a green, a pump, a tree, and four benches from which nobody can see the street.
    square: { inner: true, wide: 11, weight: 1.2, lamps: .8, lit: .45, scene({ b, I, t0, t1 }) {
      const m = (t0 + t1) / 2, p = I.at(m, 0), x = p.x, z = p.z, yaw = p.yaw, c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v) => [x + u * c + v * s, z + v * c - u * s]; b.paint('cobble', x, z, 5.5, 1, .3); b.paint('wet', x, z, 2.6, 1, .8);
      b.add('terr_pump', x, z, yaw); b.reserve(x, z, 1.6); for (const [u, v, r] of [[-4, 0, PI / 2], [4, 0, -PI / 2], [0, 4, PI], [0, -4, 0]]) { const q = at(u, v); b.put('bench', q[0], q[1], yaw + r); } const t = at(-13, 1.5); b.put(b.pick(['tree_plane_a', 'tree_plane_b', 'tree_bare_b']), t[0], t[1], b.rand(0, 6), 1); const t2 = at(16, -1); b.put(b.pick(['tree_bare_a', 'tree_yew', 'tree_plane_b']), t2[0], t2[1], b.rand(0, 6), .95);
      for (const [u, v] of [[-13, 3], [-9, -2], [12, 1]]) { const q = at(u, v); b.put('leaves', q[0], q[1], b.rand(0, 6)); } lamp(b, I, m + 2.6, 2.6, `sq${b.bx}:${b.bz}`, true, 'street', 1.5); for (const u of [-26, 26]) { const q = at(u, 0); b.put(b.pick(['phone_box', 'post_box', 'bush_a', 'planter']), q[0], q[1], yaw); } if (b.chance(.4)) b.loot(b.pick(['ammo', 'med']), ...at(1.6, 1.4)); b.grave(...at(-20, 2)); b.grave(...at(20, -2));
    } },
    // Where the houses of a whole side stood, children had made a playground of the hole. The fire they built is still waiting.
    bomb: { inner: false, weight: 1.2, broken: true, lamps: .5, lit: .35, scene({ b, x0, z0, x1, z1, cx, cz, gap, x }) {
      // (u along the street that was here, v across it)
      const at = (u, v) => x ? [cx + u, cz + v] : [cx + v, cz - u], turn = x ? 0 : PI / 2, put = (n, u, v, y = b.rand(0, 6), s = 1) => { const q = at(u, v); return b.put(n, q[0], q[1], turn + y, s); }, L = (x ? x1 - x0 : z1 - z0) / 2, W = (x ? z1 - z0 : x1 - x0) / 2;
      bare(b, cx, cz, 40); b.paint('mud', cx, cz, 24, .8, .6); const a = at(-L + 1, 0), e = at(L - 1, 0); b.strip('cobble', a[0], a[1], e[0], e[1], 3.2, .8, .6); b.strip('grass', a[0], a[1], e[0], e[1], 3, .3, .8); for (let u = -L + 9; u < L - 9; u += 16) for (const v of [-3.1, 3.1]) if (b.rnd() < .6) { const q = at(u, v); b.add('kerb_long', q[0], q[1], turn + (v > 0 ? PI : 0)); }
      // (first what children need, then what is left of the houses round it)
      for (const e of [-1, 1]) { const n = Math.floor((2 * L - 6) / 13.2), skip = Math.floor(b.rnd() * n); for (let i = 0; i < n; i++) { const q = at((i - (n - 1) / 2) * 13.15, e * 9.6); if (e > 0 && i === 1) { b.put('terr_bonfire', q[0], q[1], turn); continue; } if (i === skip || W < 13 || e > 0 && i % 2) continue; if (b.free(q[0], q[1], 4)) { b.add('terr_stubs', q[0], q[1], turn + (e > 0 ? PI : 0)); b.reserve(q[0], q[1], 5.6); b.paint('mud', q[0], q[1], 7, .8, .4); } } }
      put('terr_swing', -7, 1, .1); put('terr_slide', 4, .8, 1.9); put('terr_crater', 13, -1, 0); { const q = at(13, -1); b.paint('wet', q[0], q[1], 2, 1, .5); }
      const p = at(-1, -1.4), y = turn, id = `play${b.bx}:${b.bz}`; b.add('lamp_post', p[0], p[1], y); b.reserve(p[0], p[1], .6); b.lamp(p[0] + Math.sin(y) * 1.24, 5.95, p[1] + Math.cos(y) * 1.24, SODIUM, 1.2, { id, group: 'street', reach: 20, power: 1.3, live: 1 }); b.whileLit(id, 'lamp_post_glow', p[0], p[1], y);
      for (let i = 0; i < 16; i++) put(b.pick(['rubble_s', 'bush_a', 'bush_b', 'weeds', 'weeds', 'stuff_mattress', 'stuff_tyre', 'hedge_wild']), b.rand(-L + 4, L - 4), b.pick([-1, 1]) * b.rand(5, W - 4)); put('car_burnt', b.pick([-1, 1]) * (L - 9), b.rand(-1, 1), b.rand(0, 6)); put('rubble_l', b.rand(-10, 10), W - 8); for (const u of [-L * .7, L * .6]) put(b.pick(['tree_bare_a', 'tree_bare_b']), u, b.pick([-1, 1]) * (W - 5)); if (W > 22) { const q = at(L * .4, W - 7); drying(b, q[0], q[1], turn, 2); }
      if (gap) { const s = gap.side, g = d => s.at(gap.t, s.edge + d); let p = g(6); b.put('rubble_l', p.x, p.z, p.yaw + .5); p = g(12.5); b.put('terr_crater', p.x, p.z, 1); for (const k of [-.36, -.12, .12, .36]) { p = s.at(gap.t + gap.w * k, s.edge + .8); if (b.rnd() < .6) b.add(b.pick(['hoarding', 'hoarding_b']), p.x, p.z, p.yaw); } p = g(16); b.grave(p.x, p.z); }
      for (const [u, v] of [[15, 9], [-18, 6], [0, -18], [20, -5], [-4, 16]]) b.grave(...at(u, v)); if (b.chance(.45)) b.loot(b.pick(['ammo', 'cells']), ...at(-4, .8));
    } },
    // Behind the rows every house had its strip of earth. One shed still has a lamp in it.
    plots: { inner: false, weight: 1, lamps: .75, lit: .4, scene({ b, x0, z0, x1, z1, cx, cz }) {
      const X = x1 - x0 > z1 - z0, half = 1.5; bare(b, cx, cz, 40); b.strip('gravel', X ? x0 : cx, X ? cz : z0, X ? x1 : cx, X ? cz : z1, 1.4, .9, .4);
      const deep = (X ? z1 - z0 : x1 - x0) / 2 - half; for (let e = -1, i = 0; e <= 1; e += 2, i++) { const m = Math.min(deep, 17); if (X) gardens(b, x0 + 2, e < 0 ? cz - half - m : cz + half, x1 - 2, e < 0 ? cz - half : cz + half + m, { alongX: true, flip: !i, lit: i ? 1 : .2, name: 'p' + i }); else gardens(b, e < 0 ? cx - half - m : cx + half, z0 + 2, e < 0 ? cx - half : cx + half + m, z1 - 2, { alongX: false, flip: !i, lit: i ? 1 : .2, name: 'p' + i }); }
      const t = X ? [x0 + 4, cz + b.pick([-1, 1]) * 20] : [cx + b.pick([-1, 1]) * 20, z0 + 4]; b.put(b.pick(['tree_bare_a', 'tree_bare_b', 'tree_plane_b']), t[0], t[1], b.rand(0, 6)); for (let i = 0; i < 6; i++) b.grave(X ? b.rand(x0 + 4, x1 - 4) : cx, X ? cz : b.rand(z0 + 4, z1 - 4)); wild(b, x0, z0, x1, z1, 13);
    } },
    // A drying green: forty sheets on their lines, and something that stands still between them when they do not.
    green: { inner: false, weight: 1, lamps: .6, lit: .35, scene({ b, x0, z0, x1, z1, cx, cz }) {
      bare(b, cx, cz, 40); b.paint('grass', cx, cz, 34, .8, .4); wild(b, x0, z0, x1, z1, 9); const yaw = b.pick([0, PI / 2]) + .06; for (let i = 0; i < 9; i++) drying(b, cx + (i % 3 - 1) * 12 + b.rand(-1.5, 1.5), cz + (Math.floor(i / 3) - 1) * 13 + b.rand(-1.5, 1.5), yaw, 3); const L = b.pick([[-15, -15], [15, 15]]), id = `dry${b.bx}:${b.bz}`; b.add('lamp_post', cx + L[0], cz + L[1], Math.atan2(-L[0], -L[1])); b.reserve(cx + L[0], cz + L[1], .5);
      b.lamp(cx + L[0] * .92, 5.95, cz + L[1] * .92, SODIUM, 1.2, { id, group: 'street', reach: 22, power: 1.4 }); b.whileLit(id, 'lamp_post_glow', cx + L[0], cz + L[1], Math.atan2(-L[0], -L[1])); for (const [u, v] of [[0, 5], [-14, 5], [14, -5], [0, -15], [18, 14]]) b.grave(cx + u, cz + v); b.put('stuff_chair', cx + 4.6, cz + 5, b.rand(0, 6)); b.put('tree_plane_a', x0 + 7, z1 - 7, 1); b.put('bush_a', x1 - 6, z0 + 6, 2); b.put('terr_shed', x1 - 7, z1 - 6, PI * 1.2); if (b.chance(.4)) b.loot('med', cx + 4.6, cz + 6.2);
    } },
    // A whole quarter without a light: every window dark but one, high up, and that one is never the same.
    dark: { inner: false, weight: .6, dark: true, lamps: 0, lit: .04, scene({ b, x0, z0, x1, z1, cx, cz }) { bare(b, cx, cz, 40); wild(b, x0, z0, x1, z1, 14); gardens(b, x0 + 2, cz - 16, x1 - 2, cz - 3, { lit: 0, wild: .7, name: 'd' }); b.put('terr_bonfire', cx + 6, cz + 10, b.rand(0, 6)); b.put('terr_swing', cx - 12, cz + 9, .3); for (let i = 0; i < 5; i++) b.grave(b.rand(x0 + 4, x1 - 4), b.rand(cz, z1 - 4)); drying(b, cx - 18, cz + 16, .4, 2); b.put('tree_bare_b', cx + 22, cz + 16, 1); } }
  };
  const NAMES = Object.keys(COMPOSE), TOTAL = NAMES.reduce((n, k) => n + COMPOSE[k].weight, 0);

  /* ---------------------------------------------------------------- one block */
  // The block's tools, counting: a block may hold 420 things and 60 lamps, and four rows of houses with yards come near that.
  // What must be there comes first (houses, kerbs, the scene); gardens and litter get what is left.
  const MOST = 412; function counting(t) { spent.things = spent.lamps = 0; spent.lit = 17; return Object.freeze({ ...t, add(...a) { spent.things++; t.add(...a); }, put(...a) { const done = t.put(...a); if (done) spent.things++; return done; }, lamp(...a) { spent.lamps++; t.lamp(...a); } }); }
  function make(tools) {
    const b = counting(tools), sides = P.sides(b), live = sides.map(lives), open = live.filter(Boolean).length; let r = b.rnd() * TOTAL, name = NAMES[0]; for (const k of NAMES) { r -= COMPOSE[k].weight; if (r <= 0) { name = k; break; } } const wanted = FORCE || P.TERRACE_SHOW; if (wanted) name = typeof wanted === 'string' ? wanted : wanted[`${b.bx},${b.bz}`] || name;
    if (COMPOSE[name].inner && (open < 2 || TOLD.has(b.bx + ',' + b.bz))) name = b.pick(['plots', 'bomb', 'green', 'dark']); const C = COMPOSE[name]; settled(b, sides);
    // Which pair of sides carries the long rows: those that are streets, else by chance.
    const ns = live[0] + live[2], we = live[1] + live[3], x = ns === we ? b.rnd() < .5 : ns > we, [A0, A1, B0, B1] = x ? [0, 2, 3, 1] : [3, 1, 0, 2], kinds = sides.map(s => s.kind === 'main' ? b.pick(['tall', 'flat', 'bays']) : s.kind === 'lane' ? 'flat' : b.pick(['flat', 'flat', 'bays', 'bays', 'tall']));
    // The corners, clockwise from the north-west.
    const cor = [0, 1, 2, 3].map(k => { const h = sides[k < 2 ? 0 : 2], v = sides[k === 0 || k === 3 ? 3 : 1], d = b.rnd(), told = FIXED.find(f => f.corner === k && f.bx === b.bx && f.bz === b.bz); if (told) return told; if (!lives(h) || !lives(v)) return null; return d < .85 ? corner(b, sides, k, d > .5, d > .5 ? .3 : C.dark ? 0 : .7) : null; }), at = (i, j) => i === 0 ? j ? 1 : 0 : i === 1 ? j ? 2 : 1 : i === 2 ? j ? 2 : 3 : j ? 3 : 0;      // (side i's corner at its start or its end)
    const rows = [null, null, null, null], broken = C.broken ? b.pick([A0, A1].filter(i => live[i])) ?? -1 : -1, lights = () => C.lit === 0 ? 0 : b.pick([.6, 1.4, 1.6, 1.9]) * C.lit, backs = i => live[i] ? KINDS[kinds[i]].back : 0;
    for (const i of [A0, A1]) if (live[i]) { const s = sides[i], a = cor[at(i, 0)], e = cor[at(i, 1)]; rows[i] = row(b, s, { from: a ? beside(sides, s, at(i, 0), backs(i), 0) : s.from, to: e ? beside(sides, s, at(i, 1), backs(i), 1) : s.to, kind: kinds[i], lit: lights(), shut: C.shut, gap: C.dark ? true : undefined, tokens: i === broken ? [...(a ? [] : ['S']), 'P', 'S', 'W', 'S', 'P', ...(e ? [] : ['S'])] : [...(a ? [] : ['S']), 'P', 'A', 'P', ...(e ? [] : ['S'])] }); }
    // (Two rows that both stand back behind gardens are deeper than the shop between them: the second starts behind the first.)
    // The cross sides: a house beside each corner, then the mouth of the lane; in between a row, or the ends of the inner one.
    const deep = i => live[i] ? sides[i].edge + backs(i) + BACK : 6, cut = (s, i, d) => { const t = i === A0 ? 0 : BLOCK, p = sides[i].at(s.id === 'w' || s.id === 'n' ? 2 : BLOCK - 2, d); return s.along === 'z' ? p.z : p.x; };      // where, along a cross side, d metres behind the street of a long one lies
    for (const i of [B0, B1]) {
      if (!live[i]) continue; const s = sides[i], a = cor[at(i, 0)], e = cor[at(i, 1)], l0 = live[A0], l1 = live[A1], set = C.inner ? 0 : backs(i), from = a ? Math.max(beside(sides, s, at(i, 0), set, 0), set && backs(A0) ? cut(s, A0, sides[A0].edge + backs(A0) + DEEP) + .3 : -99) : l0 ? cut(s, A0, deep(A0)) : s.from, to = e ? Math.min(beside(sides, s, at(i, 1), set, 1), set && backs(A1) ? cut(s, A1, sides[A1].edge + backs(A1) + DEEP) - .3 : 999) : l1 ? cut(s, A1, deep(A1)) : s.to, k = kinds[i];
      if (!C.inner) { rows[i] = row(b, s, { from, to, kind: k, lit: lights(), shut: C.shut, tokens: [...(a ? ['S'] : []), 'M', 'P', 'M', ...(e ? ['S'] : [])] }); continue; }
      const made = { houses: [], mouths: [], kind: 'flat', back: 0 }; for (const [q, t0, t1, j] of [[a, from, from + UNIT + .1, A0], [e, to - UNIT - .1, to, A1]]) { if (q) made.houses.push(...row(b, s, { from: t0, to: t1, kind: 'flat', lit: lights(), tokens: ['S'], yards: false }).houses); if (live[j]) made.mouths.push({ t: cut(s, j, deep(j) + LANE / 2), w: LANE, token: 'M' }); } rows[i] = made;
    }
    sides.forEach((s, i) => { if (s.kind === 'rail') P.rail(b, s); else if (s.kind === 'motorway') P.motorway(b, s); else if (s.kind) P.pave(b, s, { drops: rows[i] ? rows[i].mouths.filter(m => m.token === 'M').map(m => m.t) : null, ...(C.dark ? { dead: .85 } : {}) }); });
    // Lanes behind the long rows, from cross street to cross street; and behind the others where the middle is open.
    const reach = (i, j) => live[j] ? sides[j].edge + 1.5 : 2, ends = i => { const s = sides[i], u = q => { const p = sides[q].at(64, reach(i, q)); return s.along === 'x' ? p.x : p.z; }, [p, q] = i === A0 || i === A1 ? [B0, B1] : [A0, A1]; return [u(p), u(q)]; };
    const behind = i => live[i] ? deep(i) + LANE / 2 : 0; for (const i of [A0, A1]) if (live[i]) { const [t0, t1] = ends(i); lane(b, sides[i], behind(i), t0, t1, { bright: C.dark ? 0 : .6, across: true }); for (const m of rows[i].mouths) { const p = sides[i].at(m.t, sides[i].edge + backs(i) + 6); b.grave(p.x, p.z); } }
    const all = rows.flatMap(q => q ? q.houses : []), k = { b, sides, rows, houses: all, inside: [], x };
    if (C.inner) {
      // The inner street, half way between the two lanes, from cross street to cross street, and its two rows back to back with the others.
      spent.lit = Math.max(30, Math.min(41, spent.lamps + 13)); const half = C.wide || 3, pave = 1.7, s0 = sides[A0], s1 = sides[A1], end = q => { const p = sides[q].at(64, live[q] ? sides[q].edge : 0); return x ? p.x : p.z; }, t0 = end(B0) + .3, t1 = end(B1) - .3, I = within(s0, s1, -1, half, pave, t0, t1), J = within(s0, s1, 1, half, pave, t0, t1), kind = b.pick(C.wide ? ['bays', 'flat', 'tall'] : C.plain ? ['flat'] : ['flat', 'flat', 'bays']), main = b.pick([0, 1, 1, 2]), burn = C.lit * (C.dark ? 0 : b.pick([.8, 1.2]));
      const inset = b.pick([0, 0, UNIT]); for (const s of [I, J]) { const m = row(b, s, { from: t0 + inset, to: t1 - inset, kind, main, lit: burn, shut: C.shut, gap: b.rnd() < .5, tokens: ['S', 'P', 'A', 'P', 'S'] }); k.inside.push(...m.houses); layStreet(b, s, { lamps: C.lamps, first: s === I ? 9 : 22, mask: C.wide ? 'asphalt' : 'cobble' }); }
      // Toward the cross streets a yard wall closes what lies between a lane and the inner row's end; one gets in beside the lane.
      for (const q of [B0, B1]) if (live[q]) for (const [i, s] of [[A0, I], [A1, J]]) { if (!live[i]) continue; const c = sides[q], u = (o, d, t) => { const p = o.at(t, d); return x ? p.z : p.x; }, near = q === B0 ? 4 : BLOCK - 4, a = u(sides[i], behind(i) + LANE / 2, near), e = u(s, half + pave + KINDS[kind].back + (inset ? .4 : BACK), near); closeOff(b, c, a, e); }
      // What is left between the yards and the lanes is gardens.
      const v = (s, d) => { const p = s.at(64, d); return x ? p.z : p.x; }, w = KINDS[kind].back + BACK + half + pave; for (const [i, s, e] of [[A0, I, 1], [A1, J, -1]]) { const g0 = v(sides[i], behind(i) + LANE / 2 + .4), g1 = v(s, w + .3), [lo, hi] = [Math.min(g0, g1), Math.max(g0, g1)]; if ((g1 - g0) * e > 4.5) { if (x) gardens(b, t0 + 8, lo, t1 - 8, hi, { alongX: true, flip: e > 0, name: 'i' + e, lit: C.dark ? 0 : .3 }); else gardens(b, lo, t0 + 8, hi, t1 - 8, { alongX: false, flip: e > 0, name: 'i' + e, lit: C.dark ? 0 : .3 }); } }
      Object.assign(k, { I, J, t0, t1 }); for (let t = t0 + 14; t < t1; t += 27) { const p = I.at(t, 1.2); b.grave(p.x, p.z); }
    } else {
      for (const i of [B0, B1]) if (live[i]) { const o = [A0, A1].map(j => { const p = sides[j].at(64, live[j] ? behind(j) + LANE / 2 : 4); return x ? p.z : p.x; }); lane(b, sides[i], behind(i), Math.min(...o), Math.max(...o), { bright: C.dark ? 0 : .4, across: false }); }
      const edge = i => { const p = sides[i].at(64, live[i] ? behind(i) + LANE / 2 + .5 : 5); return i % 2 ? p.x : p.z; }; Object.assign(k, { x0: edge(3), x1: edge(1), z0: edge(0), z1: edge(2) }); k.cx = (k.x0 + k.x1) / 2; k.cz = (k.z0 + k.z1) / 2;
      if (broken >= 0) { const m = rows[broken].mouths.find(q => q.token === 'W'); if (m) k.gap = { ...m, side: sides[broken] }; }
    }
    C.scene(k);
    sides.forEach((s, i) => { if (!rows[i]) { if (!s.kind) border(b, s); return; } const doors = rows[i].houses, room = MOST - spent.things - 12 * live.slice(i + 1).filter(Boolean).length; if (room > 14) P.clutter(b, s, { doors, many: Math.min(C.dark || C.plain ? .5 : .75, room / 40) }); if (room > 34 && spent.lamps < 46) P.parked(b, s); for (const h of doors) if (h.lit && b.rnd() < .06) b.loot(b.pick(['ammo', 'med', 'cells']), ...h.at(3.2, .9)); });
    // A lamp on the end wall at the mouth of every other lane, so that one sees where it goes in.
    rows.forEach((q, i) => { if (q) for (const m of q.mouths) { if (spent.lamps > 53 || spent.things > MOST) return; if (m.token !== 'M' || b.rnd() < .5) continue; const s = sides[i], p = s.at(m.t - m.w / 2 - .2, s.edge + q.back + 3); if (b.free(p.x, p.z, .05, .1)) continue; const w = s.at(m.t - m.w / 2 + .02, s.edge + q.back + 3), yaw = w.yaw + (s.id === 'n' || s.id === 'e' ? -PI / 2 : PI / 2), x1 = w.x, z1 = w.z; wallLamp(b, x1, z1, yaw, 2.7, `m${b.bx}:${b.bz}${s.id}${Math.round(m.t)}`, !C.dark && b.rnd() < .7); } });
  }
  // A border without a street: the walls the neighbours put up, falling down by and by.
  function border(b, s) { if (s.id === 's' || s.id === 'e') return; for (let t = Math.max(7, s.from + 5.2); t < s.to - 4.9; t += 9.7) { if (b.rnd() < .22) continue; const p = s.at(t, .2), x = p.x, z = p.z; if (b.free(x, z, 1)) b.add('terr_wall', x, z, p.yaw); } }

  P.land('terrace', { name: 'The Terraces', ground: { grass: .42, mud: .3, wet: .32, yard: .12, gravel: .1 }, make });

  /* ---------------------------------------------------------------- the houses of the story: the same in every run */
  const FORCE = null, ground = (bx, bz) => P.sides({ bx, bz, x0: bx * BLOCK, z0: bz * BLOCK });
  const stand = (bx, bz, k, t, d) => { const p = ground(bx, bz)[k].at(t, ground(bx, bz)[k].edge + d); return { x: bx * BLOCK + p.x, z: bz * BLOCK + p.z, yaw: p.yaw }; };
  const from = (h, x, z) => ({ x: h.x + x * Math.cos(h.yaw) + z * Math.sin(h.yaw), z: h.z + z * Math.cos(h.yaw) - x * Math.sin(h.yaw) });
  // Ordinary houses with their lights on: { bx, bz, side (0 n, 1 e, 2 s, 3 w), t, id, v, key: where on a table it lies, stand }.
  const FIXED = [
    { bx: 1, bz: 0, side: 3, t: 44, id: 'terr_a', v: 'a', place: 'the house in the lane', key: [3.3, .79, -1.55], stand: [1.75, -1.1] },
    { bx: -2, bz: -1, side: 1, t: 96, id: 'terr_b', v: 'b', place: 'the house with the bay windows', key: [3.3, .79, -1.55], stand: [1.75, -1.1] },
    { bx: -2, bz: 0, corner: 1, id: 'terr_shop', v: 'a', place: 'the corner shop', stand: [1.9, 1.2] },
    { bx: 1, bz: 0, corner: 3, id: 'terr_shop', v: 'a', place: 'the corner shop in the lane', stand: [1.9, 1.2] }
  ];
  function settled(b, sides) {
    story = [];
    for (const f of FIXED) {
      if (f.bx !== b.bx || f.bz !== b.bz) continue; const p = placeOf(f, sides), h = P.put(b, f.id, p.x, p.z, p.yaw, { force: true, lit: 1, shut: 0, v: f.v, name: homeOf(f) }); if (f.corner !== undefined) continue;
      for (const x of [-4.1, 0, 4.1]) { const q = h.at(x, 0); story.push([q[0], q[1], 4.4]); } yard(b, h, false); if (f.id.startsWith('terr_b')) { const q = h.at(0, DEEP / 2 + 1.05); b.add('terr_front_a', q[0], q[1], h.yaw); }
    }
  }
  const homeOf = f => `home:${f.bx}:${f.bz}:${f.corner === undefined ? f.side : 'c' + f.corner}`;
  function placeOf(f, sides) { if (f.corner !== undefined) return cornerAt(sides, f.corner); const s = sides[f.side], p = s.at(f.t, s.edge + (f.id.startsWith('terr_b') ? 2.1 : 0) + DEEP / 2); return { x: p.x, z: p.z, yaw: p.yaw }; }
  for (const f of FIXED) {
    const p = placeOf(f, ground(f.bx, f.bz)), h = { x: f.bx * BLOCK + p.x, z: f.bz * BLOCK + p.z, yaw: p.yaw }, name = homeOf(f);
    if (f.key) P.spot('key', { ...from(h, f.key[0], f.key[2]), y: f.key[1], yaw: h.yaw, place: f.place, lamp: name }); if (f.stand) P.spot('stand', { ...from(h, ...f.stand), yaw: h.yaw, place: f.place, lamp: name });
  }
  // The sealed ones: nobody lives there, one light burns.
  const SEALED = [{ bx: 1, bz: 0, side: 2, t: 88, v: 'a' }, { bx: -2, bz: -1, side: 1, t: 58, v: 'b' }, { bx: -1, bz: 2, side: 3, t: 60, v: 'a' }, { bx: 0, bz: 2, side: 1, t: 52, v: 'b' }];
  // (Blocks where a house of the story may stand across the mouth of an inner street have none.)
  const TOLD = new Set([...FIXED.filter(f => f.corner === undefined), ...SEALED].map(f => f.bx + ',' + f.bz));
  SEALED.forEach((f, i) => {
    const h = stand(f.bx, f.bz, f.side, f.t, 4.6), id = 'sealed' + (i + 1), skin = i % 2 ? 'terr_x2' : 'terr_x', H = P.HOUSES.get(skin), F = P.SEALED.fuse, D = P.SEALED.door;
    P.landmark({ id, name: 'The boarded house', x: h.x, z: h.z, r: 4.6, clear: 5.2, grass: 0, build(b) {
      const at = (x, z) => { const q = from({ x: 0, z: 0, yaw: h.yaw }, x, z); return [q.x, q.z]; }; b.add(skin, 0, 0, h.yaw); b.add('terr_x_in_' + f.v, 0, 0, h.yaw); b.add(skin + '_lit_a', 0, 0, h.yaw); b.door(id + ':door', 'terr_nailed', ...at(D.x, D.z), h.yaw);
      H.lamps.forEach(l => b.lamp(...[at(l.x, l.z)[0], l.y, at(l.x, l.z)[1]], l.color, .4, { id: id + ':lamp', group: 'sealed', reach: l.reach, power: l.power, live: l.live })); b.lamp(...[at(-3.3, -3.0)[0], 1.7, at(-3.3, -3.0)[1]], [1, .3, .1], .3, { id: id + ':fuse', group: 'sealed', reach: 5, power: .35, live: 1 });
      b.grave(...at(1.2, -2.0)); b.grave(...at(0, 1.4)); const w = at(-4.2, 5.4); b.add('stuff_mattress', w[0], w[1], h.yaw + .3);
    } });
    const door = from(h, D.x, D.z), fuse = from(h, F.x, F.z); P.spot('sealed', { ...from(h, D.x + .48, D.z + 1.2), yaw: h.yaw, door: id + ':door', part: 'terr_nailed', hinge: door, fuse: { x: fuse.x, y: F.y, z: fuse.z, yaw: h.yaw + F.yaw }, lamp: id + ':lamp', place: ['the boarded house on Weaver\'s Row', 'the boarded house by the school', 'the boarded house west of the High Street', 'the boarded house east of the High Street'][i] });
  });
  P.TERRACES = Object.freeze({ COMPOSE: NAMES, FIXED, SEALED });
  return P;
});
