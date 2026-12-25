'use strict';
// The rules of the Folded Town (public/town): the same town for everybody, nothing to get stuck in, no way out over its edge,
// every place of the story to be reached on foot, and no block dearer than it may be. Pure node, no three.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const P = require('../public/town/all.js'), C = require('../public/city.js');
const B = P.BLOCK, TAU = Math.PI * 2;

const dice = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const flat = b => ({ id: b.id, count: b.count, items: b.items.map(it => [it.part.name, it.n, [...it.data]]), solids: [...b.solids], graves: b.graves, lamps: b.lamps, doors: b.doors, loot: b.loot });
// Some blocks of every land wherever the map puts them, the ones the story happens in, and those of the tunnels.
const sample = (() => {
  const by = new Map(), out = [];
  for (let n = 0; n < 78 * 78; n++) {
    const k = (n * 2749) % 6084, bx = k % 78 - 39, bz = Math.floor(k / 78) - 39; if (P.foldDepth((bx + .5) * B, (bz + .5) * B) < 60) continue;
    const id = P.landAt((bx + .5) * B, (bz + .5) * B); let l = by.get(id); if (!l) by.set(id, l = []); if (l.length < 6) l.push([bx, bz]);
  }
  for (const l of by.values()) out.push(...l);
  for (let bx = -3; bx <= 3; bx++) for (let bz = -4; bz <= 3; bz++) out.push([bx, bz]);
  by.set('under', []); for (let bx = -3; bx <= 2; bx++) for (let bz = -1; bz <= 1; bz++) { by.get('under').push([bx, bz + P.UNDER / B]); out.push([bx, bz + P.UNDER / B]); }
  return { by, list: out };
})();
const seven = P.world(7);

test('the same seed makes the same block, whatever was visited before', () => {
  const a = P.world(4242), b = P.world(4242), c = P.world(99), list = sample.list.filter((v, i) => i % 2 === 0); let differ = 0;
  for (const [x, z] of list) a.block(x, z);
  for (const [x, z] of [...list].reverse()) { b.masks(b.block(x, z)); b.resolve({ x: x * B + 3, z: z * B + 3 }, .4); }
  for (const [x, z] of list) { const p = flat(a.block(x, z)); assert.deepEqual(p, flat(b.block(x, z)), `block ${x},${z}`); if (JSON.stringify(flat(c.block(x, z))) !== JSON.stringify(p)) differ++; }
  assert.ok(differ > list.length * .5, 'another seed must be another town');
});

test('a block made in the worker is the block made here, to the last bit', () => {
  const far = P.world(7), near = P.world(7), here = P.world(7), names = [...P.PARTS.keys()];
  for (const [x, z] of sample.list.filter((v, i) => i % 4 === 0)) {
    const b = near.adopt(structuredClone(far.pack(x, z, 2)), names), c = here.block(x, z); assert.deepEqual(flat(b), flat(c), `block ${x},${z}`); assert.deepEqual([...b.roofs], [...c.roofs]);
    assert.deepEqual(b.masks, here.masks(c)); assert.deepEqual(b.glow, here.glow(c, 2), `the light of ${x},${z}`);
  }
});

test('every land of the map is there, every part has a shape or is known to miss one', t => {
  const kinds = [...new Set(P.REGIONS.map(r => r[2]))]; assert.deepEqual(kinds.filter(k => !P.LANDS.has(k)), [], 'lands on the map that nobody made');
  for (const [x, z] of sample.list) for (const it of seven.block(x, z).items) assert.ok(P.PARTS.get(it.part.name) === it.part);
  for (const L of P.LANDMARKS) { assert.ok(L.id && L.r > 0); assert.ok(P.foldDepth(L.x, L.z) > 0 || P.isUnder(L.z), L.id + ' lies outside the town'); }
  const kit = path.join(__dirname, '../public/models/town/kit.json'); if (!fs.existsSync(kit)) { t.diagnostic('the kit is not packed yet'); return; }
  const made = JSON.parse(fs.readFileSync(kit, 'utf8')).parts, bare = [...P.PARTS.values()].filter(p => p.size && !p.none && !made[p.name]).map(p => p.name);
  assert.deepEqual(bare, [], 'parts that would stand there as plain blocks');
});

test('no cross, by name', () => {
  const bad = /cross(?!ing)|crucifi|\brood\b|church|chapel|\bplus\b/i;
  for (const n of P.PARTS.keys()) assert.doesNotMatch(n, bad); for (const [id, l] of P.LANDS) assert.doesNotMatch(id + ' ' + l.name, bad); for (const l of [...P.LANDMARKS, ...P.PLACES]) assert.doesNotMatch(l.id + ' ' + l.name, bad);
});

test('blocks are well furnished and never too dear', t => {
  const dear = [], time = [];
  for (const [id, list] of sample.by) {
    const counts = [], kinds = [], lamps = [], doors = [];
    for (const [x, z] of list) {
      const b = seven.block(x, z), n = b.solids.length / 9; counts.push(b.count); kinds.push(b.items.length); lamps.push(b.lamps.length); doors.push(b.doors.length);
      if (b.count > 420) dear.push(`${id} ${x},${z}: ${b.count} things`); if (n > 4000) dear.push(`${id} ${x},${z}: ${n} solids`); if (b.lamps.length > 60) dear.push(`${id} ${x},${z}: ${b.lamps.length} lamps`);
      for (const it of b.items) for (let i = 0; i < it.data.length; i++) assert.ok(Number.isFinite(it.data[i]), `${id}: ${it.part.name} has no place`);
      for (const l of b.lamps) assert.ok(!l.house || l.house.length === 5 && l.house[3] > .6 && l.house[4] > .6, `${id}: a lamp in no house`);
    }
    const s = l => { l.sort((a, b) => a - b); return `${l[0]}-${l.at(-1)}`; }; if (counts.length) t.diagnostic(`${id}: ${s(counts)} things of ${s(kinds)} kinds, ${s(lamps)} lamps, ${s(doors)} doors`);
  }
  const three = [P.world(7), P.world(7), P.world(7)]; for (const n of three) n.fixed;   // the best of three: this machine may be busy
  for (const [x, z] of sample.list) time.push(Math.min(...three.map(n => { const t0 = performance.now(); n.block(x, z); return performance.now() - t0; })));
  time.sort((a, b) => a - b); const mid = time[time.length >> 1], most = time[Math.floor(time.length * .95)]; t.diagnostic(`a block: ${mid.toFixed(2)} ms, 19 in 20 under ${most.toFixed(2)} ms`);
  assert.deepEqual(dear, [], 'blocks that cost too much'); assert.ok(mid < 3 && most < 9, `a block takes ${mid.toFixed(2)} ms, some ${most.toFixed(2)}`);
});

test('nobody is ever left inside something solid', () => {
  const r = dice(5), p = { x: 0, z: 0 }; let pushed = 0, deep = 0; const stuck = [];
  for (const [bx, bz] of sample.list) for (let k = 0; k < 60; k++) {
    const x = (bx + r()) * B, z = (bz + r()) * B, R = k % 3 ? .32 : 1.1;
    // (nobody comes to stand four metres deep in the heap where it folded first, or in a hall that is all wall)
    let near = false; for (let a = 0; a < 16 && !near; a++) for (let d = 0; d < 4.1; d += .5) if (seven.clear(x + Math.cos(a * .3927) * d, z + Math.sin(a * .3927) * d, .3)) { near = true; break; } if (!near) { deep++; continue; }
    p.x = x; p.z = z; seven.resolve(p, R); if (Math.abs(p.x - x) + Math.abs(p.z - z) > 1e-3) pushed++;
    assert.ok(Math.hypot(p.x - x, p.z - z) < 30, `thrown ${Math.hypot(p.x - x, p.z - z)} m from ${x},${z}`);
    if (R < 1 && !seven.clear(p.x, p.z, R - .06)) stuck.push(`${p.x.toFixed(2)},${p.z.toFixed(2)} from ${x.toFixed(2)},${z.toFixed(2)} (${P.landAt(x, z)})`);
  }
  assert.ok(pushed > 50); assert.ok(deep < sample.list.length * 60 * .1, `${deep} points deep inside something`); assert.deepEqual(stuck.slice(0, 8), [], `${stuck.length} times inside something`);
});

test('the Fold lets nobody through along its whole length: on foot, in a car, the biggest of the dead, and no shot either', () => {
  const w = P.world(3), r = dice(11), p = { x: 0, z: 0 };
  for (let k = 0; k < 4000; k++) {
    const at = P.foldAt((k + r()) / 4000 * P.FOLD_LENGTH), speed = k % 4 === 0 ? 40 * r() : 1.2 * r(), R = [.32, .4, .62, 1.1][k % 4], a = Math.atan2(-at.inX, -at.inZ) + (r() - .5) * 2.4;
    p.x = at.x + at.inX * (6 + r() * 6); p.z = at.z + at.inZ * (6 + r() * 6); w.resolve(p, R);
    for (let i = 0; i < 12; i++) { p.x += Math.sin(a) * speed; p.z += Math.cos(a) * speed; w.resolve(p, R); assert.ok(P.foldDepth(p.x, p.z) > P.WALL + R - .1, `out at ${p.x},${p.z}`); }
    if (k % 8 === 0) for (const y of [.5, 12, 59]) assert.equal(w.blocks(at.x - at.inX * (.2 + r() * 40), y, at.z - at.inZ * (.2 + r() * 40)), true);
  }
});

test('the tunnels keep whoever is in them', () => {
  const w = P.world(3), r = dice(19), p = { x: 0, z: 0 };
  for (let k = 0; k < 400; k++) {
    const S = C.plot(3, w), h = S.hatches[k % S.hatches.length], a = r() * TAU; p.x = h.down.x; p.z = h.down.z; let yaw = a;
    for (let i = 0; i < 120; i++) { yaw += (r() - .5) * .5; p.x += Math.sin(yaw) * .9; p.z += Math.cos(yaw) * .9; w.resolve(p, .32); }
    assert.ok(P.isUnder(p.z) && P.underDepth(p.x, p.z) > 0, `out of the tunnels at ${p.x.toFixed(1)},${p.z.toFixed(1)}`); if (k > 60) break;
  }
});

/* ---------- on foot ---------- */
const N = .4, R = .32;                                // a survivor (game.js PR) on a grid of 40 cm
function flood(w, from, reach) {
  const W = Math.round(2 * reach / N), seen = new Uint8Array(W * W), q = new Int32Array(W * W), col = x => Math.round((x - from.x) / N) + W / 2, row = z => Math.round((z - from.z) / N) + W / 2; let h = 0, e = 0;
  q[e++] = col(from.x) * W + row(from.z); seen[q[0]] = 1;
  while (h < e) {
    const k = q[h++], i = k / W | 0, j = k % W;
    for (let d = 0; d < 4; d++) { const a = i + (d === 0) - (d === 1), b = j + (d === 2) - (d === 3), m = a * W + b; if (a < 0 || b < 0 || a >= W || b >= W || seen[m]) continue; if (w.clear(from.x + (a - W / 2) * N, from.z + (b - W / 2) * N, R)) { seen[m] = 1; q[e++] = m; } else seen[m] = 2; }
  }
  const it = {
    size: e, taken: (x, z) => { const i = col(x), j = row(z); return i > 0 && j > 0 && i < W && j < W && seen[i * W + j] === 1; },
    // the first place reached within r metres of p that passes a test
    find(p, r, ok = () => true) { const i = col(p.x), j = row(p.z), n = Math.ceil(r / N); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const x = from.x + (i + a - W / 2) * N, z = from.z + (j + b - W / 2) * N; if (seen[(i + a) * W + j + b] === 1 && Math.hypot(x - p.x, z - p.z) < r && ok({ x, z })) return { x, z }; } return null; },
    // The same, once more on a grid of 13 cm round p: a passage may lie between the lines of the wide one.
    reach(p, r, ok) {
      const at = it.find(p, r, ok); if (at) return at; const n = .13, far = 10, V = Math.round(2 * far / n), done = new Uint8Array(V * V), todo = [];
      for (let a = 0; a < V; a++) for (let b = 0; b < V; b++) { const x = p.x - far + a * n, z = p.z - far + b * n; if ((a % 6 === 0 && b % 6 === 0) && w.clear(x, z, R) && it.taken(x, z) && it.taken(x + N, z) && it.taken(x, z + N)) { done[a * V + b] = 1; todo.push(a * V + b); } }
      while (todo.length) { const k = todo.pop(), i = k / V | 0, j = k % V, x = p.x - far + i * n, z = p.z - far + j * n; if (Math.hypot(x - p.x, z - p.z) < r && ok({ x, z })) return { x, z }; for (let d = 0; d < 4; d++) { const a = i + (d === 0) - (d === 1), b = j + (d === 2) - (d === 3), m = a * V + b; if (a < 0 || b < 0 || a >= V || b >= V || done[m]) continue; done[m] = 1; if (w.clear(p.x - far + a * n, p.z - far + b * n, R)) todo.push(m); } }
      return null;
    }
  };
  return it;
}
const open = (w, x, z, range, but = []) => { for (const d of C.doorsNear(w, x, z, range).slice()) if (!but.includes(d.id)) w.door(d.id, { solid: false }); };

for (const seed of [1, 7, 12345]) test(`seed ${seed}: the whole night can be walked, from the bus to the pad and under the town`, t => {
  const w = P.world(seed), S = C.plot(seed, w), st = C.initialState(S), bad = [];
  const hand = (f, id, p) => { if (!f.reach(p, 3.2, q => C.usable(S, st, w, q, null, id) === id)) bad.push(`${id} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`); };
  // Everybody opens doors; the boarded house's opens with the key, so the key lies on this side of it.
  open(w, 0, 0, 480, S.sealed.doors); let f = flood(w, S.START, 440); t.diagnostic(`${Math.round(f.size * N * N / 1000)} thousand square metres to walk`); assert.ok(f.size * N * N > 60000, 'the streets are shut off');
  hand(f, 'map', S.map); hand(f, 'key', S.key); hand(f, 'breaker', S.breaker); hand(f, 'fuse:1', S.fuses[1]);
  for (const id of S.sealed.doors) { const d = C.doorsNear(w, S.sealed.x, S.sealed.z, 40).find(d => d.id === id); assert.ok(d, 'no such door: ' + id); }
  assert.ok(S.sealed.doors.some(id => { const d = C.doorsNear(w, S.sealed.x, S.sealed.z, 40).find(d => d.id === id); return f.reach(d, 3, q => C.usable(S, st, w, q, null, 'door:' + id) === 'door:' + id); }), 'the boarded door cannot be reached');
  assert.equal(f.reach(S.fuses[0], 2.6, q => C.usable(S, st, w, q, null, 'fuse:0') === 'fuse:0'), null, 'the fuse in the boarded house is to be had without the key');
  st.key = 1; for (const id of S.sealed.doors) w.door(id, { solid: false }); f = flood(w, S.START, 440); hand(f, 'fuse:0', S.fuses[0]);
  st.fuses.fill(1); hand(f, 'mast', S.mast.use); st.stage = 'evac'; S.flares.forEach((p, i) => hand(f, 'flare:' + i, p)); if (!f.find(S.pad, 2)) bad.push('the pad'); st.fuses.fill(0); st.breaker = 1;
  // (and whatever another seed would have chosen, in this very town)
  const other = (f, id, q, more) => { if (!f.reach(q, 3.2, p => C.usable({ ...S, ...more }, st, w, p, null, id) === id)) bad.push(`${id} of another night at ${q.x.toFixed(1)},${q.z.toFixed(1)}`); }, lying = (q, deep) => ({ fuses: [{ id: 0, y: q.y || .9, x: q.x, z: q.z, yaw: q.yaw || 0, deep }] });
  st.key = 0; for (const k of P.MARKED.key) other(f, 'key', k, { key: k }); st.key = 1; for (const q of P.MARKED.fuse) if (!q.deep) other(f, 'fuse:0', q, lying(q, false));
  for (const c of S.cars) if (!w.clear(c.x, c.z, 1.1) || !f.find(c, 3)) bad.push(`the car at ${c.x.toFixed(1)},${c.z.toFixed(1)}`);
  // Every hatch: a way to its lid, firm ground at its foot, and from any one of them to all the others and both fuses.
  assert.ok(S.hatches.length >= 6); open(w, 0, P.UNDER, 480); const g = flood(w, S.hatches[0].down, 460);
  for (const h of S.hatches) {
    hand(f, 'down:' + h.id, h); hand(g, 'up:' + h.id, h.down); assert.ok(P.isUnder(h.down.z) && !P.isUnder(h.z)); assert.ok(w.clear(h.down.x, h.down.z, R), `hatch ${h.id} ends in a wall`); assert.ok(w.clear(h.up.x, h.up.z, R) && f.find(h.up, 1), `hatch ${h.id} opens into a wall`);
  }
  hand(g, 'fuse:2', S.fuses[2]); hand(g, 'fuse:3', S.fuses[3]); for (const q of P.MARKED.fuse) if (q.deep) other(g, 'fuse:0', q, lying(q, true));
  for (const [x, z] of S.ammo) if (!(P.isUnder(z) ? g : f).reach({ x, z }, 1.2, () => true)) bad.push(`ammunition at ${x.toFixed(1)},${z.toFixed(1)}`);
  assert.deepEqual(bad, [], 'out of reach'); assert.ok(C.litNear(w, S.START.x, S.START.z, 110).length >= 3, 'no lit house near the bus'); assert.ok(C.litNear(w, S.mast.x, S.mast.z, 130).length >= 3, 'no lit house near the market');
});

test('the houses of the story\'s quarter: the light is behind their doors, and one can get to it', t => {
  const w = P.world(7); open(w, 0, 0, 480); const f = flood(w, P.START, 330), lit = C.litNear(w, 0, 40, 260), out = [];
  for (const l of lit) if (!f.reach({ x: l.house[0], z: l.house[1] }, Math.min(l.house[3], l.house[4]), q => C.within(l.house, q.x, q.z, -.2))) out.push(`${l.id} at ${l.x.toFixed(1)},${l.z.toFixed(1)} (${P.landAt(l.x, l.z)})`);
  t.diagnostic(`${lit.length} lit houses within 260 m of the market`); assert.ok(lit.length > 20); assert.deepEqual(out.slice(0, 10), [], `${out.length} lit houses nobody can enter`);
});

test('what the houses hide is hidden, and nothing else', t => {
  // The list with walls against the list without, from random places in the streets; then for each thing left out: is there a
  // wall between the eye and every corner of its top, from where the eye is and from half a step beside it? Every other time
  // the walls were looked at from nearly a step away, as they are while one walks: then also from there, and from half way.
  require('../public/plain/stream.js'); const w = seven, r = dice(5), kinds = [], order = [], of = new Map(); let hidden = 0, open = 0;
  for (const p of P.PARTS.values()) { const [a, h, d] = p.size; of.set(p, kinds.length); order.push(kinds.length); kinds.push({ part: p, far: Math.min(p.far, 340), d1: 1e9, d2: 1e9, r: Math.hypot(a, h, d) / 2, mid: (p.hangs ? -h : h) / 2, top: p.macro ? 0 : h, wide: Math.hypot(a, d) / 2, casts: false, first: kinds.length, levels: 1 }); }
  const out = [0, 1].map(() => new Float32Array(16384 * 8)), [all, some] = out.map(o => P.lister({ kinds, order, out: o, screens: true })), pack = P.packer(kinds);
  const read = (l, o) => { const m = new Map(); kinds.forEach((k, g) => { for (let i = 0; i < l.n0[g]; i++) { const v = o.subarray((l.start[g] + i) * 8, (l.start[g] + i) * 8 + 8); m.set([g, ...Array.from(v.subarray(0, 3), x => x.toFixed(2))].join(), [k, Array.from(v)]); } }); return m; };
  for (let n = 0; n < 32; n++) {
    let x, z; do { x = (r() - .5) * 1600; z = (r() - .5) * 1600; } while (Math.hypot(...Object.values(w.resolve({ x, z }, .5)).slice(0, 2).map((v, k) => v - [x, z][k])) > .01);
    const far = n % 2 ? 1.85 : 0, way = r() * TAU, sx = Math.cos(way) * far, sz = Math.sin(way) * far, spots = far ? [[0, 0], [sx / 2, sz / 2], [sx, sz]] : [[0, 0], [.8, 0], [-.8, 0], [0, .8], [0, -.8]];
    const blocks = [], packs = [], a = r() * TAU, y = 1.7, walls = [], see = { x, y, z, fx: Math.sin(a), fy: 0, fz: Math.cos(a), angle: 1.1 };
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const b = w.block(Math.floor(x / B) + i, Math.floor(z / B) + j); b.screens = P.screens(b); blocks.push(b); packs.push(pack(b.x0, b.z0, B, b.items.map(it => ({ kind: of.get(it.part), data: it.data })))); for (let o = 0; o < b.screens.length; o += 5) walls.push(b.screens.subarray(o, o + 5)); }
    all.make(packs, packs.length, see, null, 0, 0); some.skyline(blocks, blocks.length, x + sx, y, z + sz); some.make(packs, packs.length, see, null, 0, 0);
    const kept = read(some, out[1]);
    for (const [id, [k, v]] of read(all, out[0])) if (!kept.has(id)) {
      hidden++; const [wide, high, deep] = k.part.size, c = Math.cos(v[4]) * v[3] / 2, s = Math.sin(v[4]) * v[3] / 2, top = v[1] + (k.part.hangs ? 0 : high * v[3]);
      const free = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].some(([p, q]) => spots.some(([ex, ez]) => {
        const dx = v[0] + p * wide * c + q * deep * s - x - ex, dz = v[2] + q * deep * c - p * wide * s - z - ez;
        return !walls.some(([x0, z0, x1, z1, h]) => { const ux = x1 - x0, uz = z1 - z0, D = dx * uz - dz * ux, ax = x0 - x - ex, az = z0 - z - ez, T = (ax * uz - az * ux) / D, S = (ax * dz - az * dx) / D; return T > 0 && T < 1 && S >= 0 && S <= 1 && y + (top - y) * T < h; });
      })); if (free) open++;
    }
  }
  t.diagnostic(`${hidden} things hidden, ${open} of them not wholly`); assert.ok(hidden > 3000); assert.ok(open <= hidden / 500, `${open} of ${hidden} hidden things can be seen`);
});
