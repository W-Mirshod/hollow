// The Hollow: the great works of Helion that stand where they are whatever the seed: four aqueducts that march from the
// foot of the Standing Sea to the city, and the Arena. Follow an aqueduct and one gets home. The shapes and how they join:
// parts-works.js; the workshop: scripts/helion/build/works.mjs.
//
//   P.AQUEDUCTS   [{ id, points: [[x, z] ...] }]   the four lines, for a map (every hundred metres or so)
//   P.aqueductAt(x, z) -> metres to the middle of the nearest line (1e9 when none is within 200 m)
//   P.ARENA       { x, z, r, gates: [{ x, z, yaw }] (yaw: the way out), pads: [{ x, z, yaw }] (free ground for a pickup) }
//
// Where the lines run is the same in every run; which bays fell, broke or leak goes by the seed. Under them lie small places
// without a name (landmarks 'aqueduct-...'), which keep the lands' houses and trees off the piers: put() and free() know them.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'), require('./parts-works.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, atan2, abs, max, min, floor, round, ceil } = Math, TAU = PI * 2, RAD = PI / 180;

  /* ================================================================ the aqueducts */
  // Each line by the points it passes, from west to east (so that every bay's lee side, +z, looks south).
  const LINES = [
    { id: 'north-west', way: [[-4400, 40], [-3700, 190], [-2700, 60], [-1700, 130], [-1150, -60], [-650, -70]] },
    { id: 'north-east', way: [[655, -50], [1250, 90], [2000, -40], [3000, 130], [3700, 20], [4400, 60]] },
    { id: 'south-east', way: [[610, 520], [1230, 1330], [1700, 2350], [2520, 3300], [2830, 4400], [3480, 5550], [3700, 7000], [4370, 8500]] },
    { id: 'south', way: [[330, 700], [620, 1400], [880, 2480], [760, 3650], [900, 5150], [590, 6900], [690, 8960]] }
  ];
  const BAY = 12, WIDE = 24, CORE = { x: 0, z: 100, r: 628 }, SHORE = 62;
  // The curve through those points (Catmull-Rom), measured: at(s) -> where it is s metres along, and which way it runs.
  function curve(way) {
    const X = [], Z = [], S = [0], g = [[2 * way[0][0] - way[1][0], 2 * way[0][1] - way[1][1]], ...way, [2 * way[way.length - 1][0] - way[way.length - 2][0], 2 * way[way.length - 1][1] - way[way.length - 2][1]]];
    const c = (a, b, d, e, t) => .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
    for (let k = 1; k + 2 < g.length; k++) { const n = ceil(hypot(g[k + 1][0] - g[k][0], g[k + 1][1] - g[k][1]) / 6); for (let i = k === 1 ? 0 : 1; i <= n; i++) { X.push(c(g[k - 1][0], g[k][0], g[k + 1][0], g[k + 2][0], i / n)); Z.push(c(g[k - 1][1], g[k][1], g[k + 1][1], g[k + 2][1], i / n)); } }
    for (let i = 1; i < X.length; i++) S.push(S[i - 1] + hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]));
    const length = S[S.length - 1], last = S.length - 2; let j = 0;     // (asked for in order nearly always: the search begins where the last one ended)
    return { length, at(s) { s = max(0, min(length - .01, s)); while (S[j] > s) j--; while (j < last && S[j + 1] <= s) j++; const t = (s - S[j]) / (S[j + 1] - S[j]), dx = X[j + 1] - X[j], dz = Z[j + 1] - Z[j], l = hypot(dx, dz); return { x: X[j] + dx * t, z: Z[j] + dz * t, dx: dx / l, dz: dz / l }; } };
  }
  // Where a line meets the roads: an arch of double width stands over the road when it crosses squarely enough for that
  // (19 m clear between piers 3.6 m deep), and where it does not the bays are gone.
  function crossings(line) {
    const out = [], off = (r, s) => { const p = line.at(s), t = r.axis === 'z' ? p.z : p.x, u = (r.axis === 'z' ? p.x : p.z) - r.at; return t < r.from || t > r.to ? null : abs(u) > 90 ? u : u + r.at - r.c(t); };
    for (const r of P.ROADS) for (let s = 0, was = off(r, 0); s < line.length; s += 10) {
      const now = off(r, s + 10); if (was !== null && now !== null && was * now <= 0 && was !== now) {
        let a = s, b = s + 10; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (off(r, m) * was > 0) a = m; else b = m; }
        const p = line.at(a), t = r.axis === 'z' ? p.z : p.x, k = (r.c(t + 2) - r.c(t - 2)) / 4, l = hypot(1, k), rx = (r.axis === 'z' ? k : 1) / l, rz = (r.axis === 'z' ? 1 : k) / l, square = abs(p.dx * rz - p.dz * rx), along = abs(p.dx * rx + p.dz * rz);
        out.push({ s: a, half: (r.half + .7 + 1.8 * along) / max(.05, square) });
      }
      was = now;
    }
    return out.sort((a, b) => a.s - b.s);
  }
  // The line laid out: pieces of whole bays between the crossings, and in each at least one place where some fell, which also
  // takes up what is left over when a length is cut into bays. Same for all; `gaps` then vary with the seed.
  let laid = null;
  const layout = () => laid || (laid = LINES.map((def, li) => {
    const line = curve(def.way), good = s => { const p = line.at(s); return P.sea(p.x, p.z) >= SHORE && hypot(p.x - CORE.x, p.z - CORE.z) >= CORE.r; };
    let s0 = 0, s1 = line.length; while (!good(s0)) s0 += 2; while (!good(s1)) s1 -= 2;
    const cuts = []; let last = s0;
    for (const c of crossings(line)) { if (c.s < s0 + 30 || c.s > s1 - 30) { if (c.s > s0 - 20 && c.s < s1 + 20) cuts.push({ a: max(s0, c.s - c.half - 2), b: min(s1, c.s + c.half + 2), arch: false }); continue; } const arch = c.half <= 9.45 && c.s - WIDE / 2 - last > 60; const h = arch ? WIDE / 2 : c.half + 2; cuts.push({ a: c.s - h, b: c.s + h, arch, s: c.s }); last = c.s + h; }
    const free = []; let a = s0, open = false; for (const c of [...cuts, { a: s1, b: s1, arch: false }]) { if (c.a - a > BAY) free.push({ a, b: c.a, from: open, to: c.arch }); a = max(a, c.b); open = c.arch; }
    return { id: def.id, li, line, free, arches: cuts.filter(c => c.arch) };
  }));
  const HASH = (a, b, salt, seed) => P.hash(a, b, salt, seed);

  // One line's bays for one world: [{ part, s, turn }].
  function bays(L, seed) {
    const out = L.arches.map(c => ({ part: 'aqueduct_road', s: c.s }));
    L.free.forEach((f, fi) => {
      const n = floor((f.b - f.a) / BAY), rest = f.b - f.a - n * BAY, h = (k, salt) => HASH(k + fi * 1000 + L.li * 100000, 7, salt, seed);
      // which bays fell: groups of one to four, a group every quarter of a kilometre; bay `slack` also holds what is left over
      const gone = new Uint8Array(n), slack = min(n - 1, max(0, round(n * (.25 + .5 * h(1, 631)))));
      for (let k = 0; k < n; k++) if (h(k, 632) < .045) for (let j = 0, m = 1 + floor(h(k, 633) * 3.4); j < m; j++) gone[min(n - 1, k + j)] = 1;
      gone[slack] = 1; if (f.from) gone[0] = gone[1] = 0; if (f.to) gone[n - 1] = gone[n - 2] = 0;
      if (n < 5) { for (let k = 0; k < n; k++) gone[k] = f.from && k < 1 || f.to && k > n - 2 ? 0 : 1; }
      const mid = k => f.a + (k + .5) * BAY + (k > slack ? rest : k === slack ? rest / 2 : 0), stands = k => k < 0 ? f.from : k >= n ? f.to : !gone[k];
      for (let k = 0; k < n; k++) {
        const s = mid(k);
        if (gone[k]) {
          if (h(k, 634) < .78) out.push({ part: 'aqueduct_fallen', s, turn: h(k, 635) < .5, y: -.5 * h(k, 636), loose: true });
          // a pier alone, where two bays that fell met
          if (k + 1 < n && gone[k + 1] && h(k, 637) < .6) out.push({ part: 'aqueduct_pier', s: (s + mid(k + 1)) / 2, turn: h(k, 638) < .5, loose: true });
          continue;
        }
        const l = stands(k - 1) && !(k - 1 === slack && k > slack), r = stands(k + 1);
        if (l && r) out.push({ part: h(k, 639) < .045 ? 'aqueduct_leak' : 'aqueduct_bay', s });
        else if (l) out.push({ part: 'aqueduct_broken', s }); else if (r) out.push({ part: 'aqueduct_broken', s, turn: true });
        else out.push({ part: 'aqueduct_pier', s: s - BAY / 2, loose: true });
      }
    });
    return out;
  }
  const onRoad = (x, z, r) => P.roadAt(x, z).d < r;
  P.fixed(f => {
    const others = P.LANDMARKS.filter(l => !/^aqueduct-/.test(l.id));
    for (const L of layout()) for (const b of bays(L, f.seed)) {
      const p = L.line.at(b.s), yaw = atan2(-p.dz, p.dx), far = b.part === 'aqueduct_road' ? 14 : 8;
      if (P.sea(p.x, p.z) < SHORE - 1 || others.some(l => hypot(l.x - p.x, l.z - p.z) < l.r + far)) continue;
      if (b.loose && onRoad(p.x, p.z, b.part === 'aqueduct_pier' ? 3.4 : 7)) continue;
      f.add(b.part, p.x, p.z, yaw + (b.turn ? PI : 0), 1, b.y || 0);
    }
  });
  // The ground under them: salt that ran from the channels, a cache now and then for whoever follows the line, and no house.
  P.AQUEDUCTS = Object.freeze(layout().map(L => {
    const from = L.free[0].a, to = L.free[L.free.length - 1].b, points = [];
    for (let s = from, k = 0; s < to; s += 32, k++) {
      const p = L.line.at(s), nx = -p.dz, nz = p.dx; if (k % 3 === 0) points.push(Object.freeze([round(p.x), round(p.z)]));
      P.landmark({ id: `aqueduct-${L.li}-${k}`, name: '', x: p.x, z: p.z, r: 18, clear: 0, build(b) {
        b.paint('salt', nx * 2, nz * 2, 13, .85, .8); if (b.chance(.4)) b.paint('wet', nx * 3, nz * 3, 5, .7, .7);
        if (k % 11 === 6 && !onRoad(p.x + nx * 6.5, p.z + nz * 6.5, 1)) b.loot(b.pick(['ammo', 'ammo', 'med', 'cells']), nx * 6.5, nz * 6.5);
        for (const e of [-1, 1]) if (b.chance(.35)) { const u = b.rand(-10, 10), v = e * b.rand(8, 15); b.grave(p.dx * u + nx * v, p.dz * u + nz * v); }
      } });
    }
    const q = L.line.at(to); points.push(Object.freeze([round(q.x), round(q.z)])); return Object.freeze({ id: L.id, points: Object.freeze(points) });
  }));
  P.aqueductAt = (x, z) => {
    let best = 1e9; for (const { points } of P.AQUEDUCTS) for (let i = 0; i + 1 < points.length; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1]; if (min(ax, bx) - 200 > x || max(ax, bx) + 200 < x || min(az, bz) - 200 > z || max(az, bz) + 200 < z) continue;
      const dx = bx - ax, dz = bz - az, t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d;
    } return best;
  };

  /* ================================================================ the Arena */
  // They had come for the games on the day the sun was stopped, and kept their seats. Whoever steps out on the sand is what
  // they were waiting for. Its north-eastern side has come down: from the breach one looks up at rows upon rows of them, red
  // with the light that falls in over the wall; from the sand one sees through it to the city and the wave.
  const AT = { x: -640, z: 780 }, R0 = 47.5, GATES = [0, 90, 180, 270];                 // degrees from south (+z) by east: 90 is east, 180 north
  const FALLEN = { 113: 'arena_bay_broken', 124: 'arena_bay_ruin', 135: 'arena_bay_ruin', 146: 'arena_bay_ruin', 157: 'arena_bay_broken_b' };
  const polar = (deg, r) => [sin(deg * RAD) * r, cos(deg * RAD) * r];
  P.landmark({
    id: 'arena', name: 'The Arena', ...AT, r: 62,
    build(b) {
      const put = (part, deg, r, turn = 0, s = 1, y = 0, tx = 0, tz = 0) => { const [x, z] = polar(deg, r); b.add(part, x, z, deg * RAD + turn, s, y, tx, tz); };
      /* ---------- the ground ---------- */
      b.paint('sand', 0, 0, 43, 1, .06); b.paint('paved', 0, 0, 7, .5, .4);
      for (let i = 0; i < 22; i++) { const [x, z] = polar(i * 16.36, 59); b.paint('salt', x, z, 10, .95, .6); }
      for (const g of GATES) { const [x0, z0] = polar(g, 36), [x1, z1] = polar(g, 66); b.strip('track', x0, z0, x1, z1, 3, .8, .5); }
      // salt has come in over the southern seats and lies along the podium there
      for (const d of [22, 38, 55, 306, 325, 341]) { const [x, z] = polar(d, 36); b.paint('salt', x, z, b.rand(5, 9), .9, .7); }
      for (let i = 0; i < 9; i++) { const [x, z] = polar(b.rand(0, 360), b.rand(10, 32)); b.paint(b.chance(.5) ? 'mud' : 'salt', x, z, b.rand(3, 7), b.rand(.3, .6), .9); }
      /* ---------- the ring ---------- */
      for (const g of GATES) put('arena_gate', g, R0);
      const whole = [];
      for (const g of GATES) for (let i = 0; i < 7; i++) { const deg = g + 12 + i * 11, part = FALLEN[deg] || 'arena_bay'; put(part, deg, R0); if (part !== 'arena_bay_ruin') whole.push([deg, part]); }
      // the masts of the awning, two to a bay; the wind has bent, broken and taken some
      for (const [deg, part] of whole) for (const o of [-4.1, 1.4]) {
        if (part !== 'arena_bay' && (part === 'arena_bay_broken') === o > 0 || part === 'arena_bay_broken_b' || b.chance(.2)) continue;
        const [x, z] = polar(deg + o, 55.48); b.add(b.chance(.24) ? 'arena_mast_rag' : 'arena_mast', x, z, b.rand(-.3, .3), b.rand(.8, 1.12), 12.74, cos(deg * RAD) * .06 + b.rand(-.04, .07), -sin(deg * RAD) * .06 + b.rand(-.05, .05));
      }
      /* ---------- the dead in their seats ---------- */
      // Two fives to a tier and a bay, a stair between the bays. A few places are empty: those had left early.
      for (const [deg, part] of whole) for (let i = 0; i < 5; i++) for (const f of [-1, 1]) {
        if (part !== 'arena_bay' && (part === 'arena_bay_broken') === f > 0 || b.chance(.13)) continue;
        const r = 40.75 + 1.9 * i; put('arena_spectator_' + b.pick(['a', 'b', 'c']), deg + f * 1.79 / r / RAD, r + b.rand(-.03, .05), PI + b.rand(-.02, .02), b.rand(.96, 1.02), 1.8 + .9 * i - .01, 0, 0);
      }
      /* ---------- the sand ---------- */
      b.add('arena_sun', 0, 0, 0);
      // drifts: inside along the southern podium, outside against the arches, never before a way in
      for (const [d, s] of [[25, .8], [44, 1], [317, .9], [334, .7]]) put('arena_salt', d, 37.9 - s * 1.6, PI, s, -.1);
      for (const [d, s] of [[20, 1.1], [41, .85], [63, 1], [202, .8], [226, 1.05], [249, .8], [292, 1.1], [314, .9], [336, 1.15]]) put('arena_salt', d + b.rand(-2, 2), 55.6 + s * 2.4, 0, s, -.1);
      // fire on either hand of each way in, where it opens on the sand; one outside
      for (const [i, g] of GATES.entries()) {
        for (const f of [-1, 1]) { const c = cos(g * RAD), n = sin(g * RAD), x = f * 5.6, z = 37.9, X = x * c + z * n, Z = z * c - x * n; b.add('arena_bowl', X, Z, b.rand(0, TAU), 1.1); b.lamp(X, 2, Z, [1, .5, .16], 1.8, { reach: 15, group: 'arena', id: `arena-${i}-${f > 0 ? 1 : 0}`, live: true }); }
        const c = cos(g * RAD), n = sin(g * RAD), x = 6.6, z = 59.4, X = x * c + z * n, Z = z * c - x * n; if (P.roadAt(AT.x + X, AT.z + Z).d > 1.2) { b.add('arena_bowl', X, Z, 0, 1); b.lamp(X, 1.85, Z, [1, .5, .16], 1.5, { reach: 12, group: 'arena', id: `arena-${i}-2`, live: true }); }
      }
      b.loot('cells', 0, 0); b.loot('ammo', 1.9, -1.2); b.loot('med', -1.9, -1.2); for (const [d, kind] of [[238, 'ammo'], [57, 'med']]) b.loot(kind, ...polar(d, 51.8));   // (two lie in the passage under the seats)
      for (let i = 0; i < 26; i++) { const [x, z] = polar(i * 137.5, 12 + 20 * Math.sqrt((i + .5) / 26)); b.grave(x, z); }
    }
  });
  // A pickup stands outside the southern way in, by the road.
  P.ARENA = Object.freeze({ ...AT, r: 62, gates: Object.freeze(GATES.map(g => { const [x, z] = polar(g, 58); return Object.freeze({ x: AT.x + x, z: AT.z + z, yaw: g * RAD }); })), pads: Object.freeze([Object.freeze({ x: AT.x + 17, z: AT.z + 60.4, yaw: PI / 2 })]) });
  return P;
});
