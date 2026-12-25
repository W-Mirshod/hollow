'use strict';
// The rules of the plain (public/plain): the same country for everybody, nothing to get stuck in, no way out but the
// gate, and no block dearer than it may be. Pure node, no three.js: it runs in a few seconds.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '../public/plain'), P = require(path.join(DIR, 'world.js'));
// Every file that describes the country, in the order the page loads them: parts first, then the rest by name.
const DRAWS = ['world.js', 'parts.js', 'ground.js', 'sky.js', 'life.js', 'stream.js'];
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.js') && !DRAWS.includes(f)).sort();
for (const f of ['parts.js', ...files]) require(path.join(DIR, f));
require(path.join(DIR, 'stream.js'));
const have = f => files.includes(f), B = P.BLOCK;

// Our own dice, so that a failure can be repeated.
const dice = P.stream && (seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
const flat = b => ({ id: b.id, count: b.count, items: b.items.map(it => [it.part.name, it.n, [...it.data]]), solids: [...b.solids], graves: b.graves, pyres: b.pyres, lamps: b.lamps, loot: b.loot });
// A sample that has every kind of land, wherever the map puts them: some blocks of each, and the ones a run always crosses.
const sample = (() => {
  const by = new Map(), out = [];
  for (let i = 0; i < 80 * 80 && [...by.values()].some(l => l.length < 7) | by.size < 11; i++) {
    const n = (i * 2749) % 6400, bx = n % 80 - 40, bz = Math.floor(n / 80) - 16, id = P.landAt((bx + .5) * B, (bz + .5) * B);
    if (P.crownDepth((bx + .5) * B, (bz + .5) * B) < 100) continue;
    let l = by.get(id); if (!l) by.set(id, l = []); if (l.length < 7) l.push([bx, bz]);
  }
  for (const l of by.values()) out.push(...l);
  for (let bz = -15; bz <= 1; bz++) for (const bx of [-1, 0]) out.push([bx, bz]);
  return { by, list: out };
})();

const seven = P.world(7);                            // one world for all that only look at it

test('the same seed makes the same block, whatever was visited before', () => {
  const a = P.world(4242), b = P.world(4242), c = P.world(99), list = sample.list.filter((v, i) => i % 3 === 0); let differ = 0;
  for (const [x, z] of list) a.block(x, z);
  for (const [x, z] of [...list].reverse()) { b.masks(b.block(x, z)); b.resolve({ x: x * B + 3, z: z * B + 3 }, .4); }
  for (const [x, z] of list) {
    assert.deepEqual(flat(a.block(x, z)), flat(b.block(x, z)), `block ${x},${z}`);
    if (JSON.stringify(flat(c.block(x, z))) !== JSON.stringify(flat(a.block(x, z)))) differ++;
  }
  if (P.LANDS.size) assert.ok(differ > list.length * .6, 'another seed must be another country');
});

test('a block made in the worker is the block made here, to the last bit', () => {
  const far = P.world(7), near = P.world(7), here = P.world(7), names = [...P.PARTS.keys()];
  for (const [x, z] of sample.list.filter((v, i) => i % 5 === 0)) {
    const b = near.adopt(structuredClone(far.pack(x, z)), names), c = here.block(x, z);
    assert.deepEqual(flat(b), flat(c)); assert.deepEqual([...b.bins], [...c.bins]); assert.deepEqual([...b.list], [...c.list]);
    const m = b.masks; assert.deepEqual(m, here.masks(c)); b.masks = null;
    assert.deepEqual(near.masks(b), m, 'and its ground can be painted again on this side');
    assert.equal(near.adopt(far.pack(x, z), names), b, 'a block already here stays');
    assert.deepEqual(b.roads.map(r => r.id), c.roads.map(r => r.id));
  }
});

test('every land on the map exists, and every part a block, a landmark or the Crown names', t => {
  const kinds = [...new Set(P.REGIONS.map(r => r[2]))], missing = kinds.filter(k => !P.LANDS.has(k));
  if (have('lands-graves.js') && have('lands-living.js')) assert.deepEqual(missing, [], 'lands on the map that nobody made'); else t.diagnostic('lands not made yet: ' + missing.join(' '));
  for (const id of P.LANDS.keys()) assert.ok(kinds.includes(id), id + ' lies nowhere on the map');
  const w = seven;                               // (making anything with a part that does not exist throws)
  for (const [x, z] of sample.list) for (const it of w.block(x, z).items) assert.ok(P.PARTS.get(it.part.name) === it.part);
  for (const f of w.fixed) assert.ok(P.PARTS.get(f.part.name) === f.part);
  for (const L of P.LANDMARKS) { assert.ok(L.r > 0 && L.id, L.id); w.at(L.x, L.z); assert.ok(P.crownDepth(L.x, L.z) > 0 || Math.abs(L.x) < 40, L.id + ' lies inside the Crown'); }
  if (have('landmarks.js')) assert.ok(P.LANDMARKS.length >= 5);
});

test('no cross, by name', () => {
  const bad = /cross|crucifi|\brood\b/i;
  for (const n of P.PARTS.keys()) assert.doesNotMatch(n, bad);
  for (const [id, l] of P.LANDS) assert.doesNotMatch(id + ' ' + l.name, bad);
  for (const l of P.LANDMARKS) assert.doesNotMatch(l.id + ' ' + l.name, bad);
});

test('blocks are well furnished and never too dear', t => {
  const w = seven, time = [], report = [], dear = [];
  for (const [id, list] of sample.by) {
    if (!P.LANDS.has(id)) continue; const counts = [], kinds = [], graves = [];
    for (const [x, z] of list) {
      const b = w.block(x, z); if (b.count > 380) dear.push(`${id} ${x},${z}: ${b.count} things`); if (b.marks.length) continue;
      counts.push(b.count); kinds.push(b.items.length); graves.push(b.graves.length / 2);
      for (const it of b.items) for (let i = 0; i < it.data.length; i += 8) {
        const d = it.data; for (let k = 0; k < 8; k++) assert.ok(Number.isFinite(d[i + k]), `${id}: ${it.part.name} has no place`);
        assert.ok(d[i] >= -24 && d[i] <= B + 24 && d[i + 2] >= -24 && d[i + 2] <= B + 24, `${id}: ${it.part.name} stands outside its block`);
        assert.ok(d[i + 3] > .1 && d[i + 3] < 6 && d[i + 1] > -12 && d[i + 1] < 40, `${id}: ${it.part.name} scale ${d[i + 3]} height ${d[i + 1]}`);
      }
    }
    if (!counts.length) continue; counts.sort((a, b) => a - b); kinds.sort((a, b) => a - b); graves.sort((a, b) => a - b);
    report.push(`${id} ${counts[0]}-${counts.at(-1)} things, up to ${kinds.at(-1)} kinds, ${graves[0]}+ graves`);
    assert.ok(kinds.at(-1) <= 34, `${id}: ${kinds.at(-1)} kinds of part in one block`); assert.ok(graves[0] >= 5, `${id}: a block with ${graves[0]} graves`);
  }
  // the best of three, each time from nothing: this machine may be busy with other things
  const three = [P.world(7), P.world(7), P.world(7)]; for (const n of three) n.fixed;
  for (const [x, z] of sample.list) time.push(Math.min(...three.map(n => { const t0 = performance.now(); n.block(x, z); return performance.now() - t0; })));
  time.sort((a, b) => a - b); const mid = time[time.length >> 1], worst = time[Math.floor(time.length * .95)];
  t.diagnostic(`a block: ${mid.toFixed(2)} ms, 19 in 20 under ${worst.toFixed(2)} ms`); for (const r of report) t.diagnostic(r);
  assert.deepEqual(dear, [], 'blocks of more than 380 things');
  assert.ok(mid < 1.6 && worst < 6, `a block takes ${mid.toFixed(2)} ms, some ${worst.toFixed(2)}`);
});

test('nobody is ever left inside something solid', () => {
  const w = seven, r = dice(5), p = { x: 0, z: 0 }; let pushed = 0;
  for (const [bx, bz] of sample.list) for (let k = 0; k < 90; k++) {
    const x = (bx + r()) * B, z = (bz + r()) * B, R = k % 3 ? .4 : 1.1; p.x = x; p.z = z; w.resolve(p, R);
    if (Math.abs(p.x - x) + Math.abs(p.z - z) > 1e-3) pushed++;
    assert.ok(Math.hypot(p.x - x, p.z - z) < 14, `thrown ${Math.hypot(p.x - x, p.z - z)} m from ${x},${z}`);
    const b = w.at(p.x, p.z), s = b.solids, lx = p.x - b.x0, lz = p.z - b.z0;
    for (let o = 0; o < s.length; o += 9) {
      if (s[o + 7] > 1.7) continue; const dx = lx - s[o], dz = lz - s[o + 1]; let gap;
      if (s[o + 2] > 0) gap = Math.hypot(dx, dz) - s[o + 2]; else gap = Math.hypot(Math.max(0, Math.abs(dx * s[o + 5] - dz * s[o + 6]) - s[o + 3]), Math.max(0, Math.abs(dx * s[o + 6] + dz * s[o + 5]) - s[o + 4]));
      assert.ok(gap > R - .03, `${(R - gap).toFixed(3)} m inside a solid at ${p.x.toFixed(2)},${p.z.toFixed(2)} (came from ${x.toFixed(2)},${z.toFixed(2)}, radius ${R})`);
    }
  }
  if (P.LANDS.size) assert.ok(pushed > 50);
});

test('the Crown lets nobody through, on foot or at the speed of a machine, at any height', () => {
  const w = P.world(3), r = dice(11), p = { x: 0, z: 0 };
  for (let k = 0; k < 6000; k++) {
    const at = P.crownAt(r() * P.CROWN_LENGTH), speed = k % 4 === 0 ? 40 * r() : 1.2 * r(), R = k % 3 ? .4 : 1.1, a = Math.atan2(-at.inX, -at.inZ) + (r() - .5) * 2.4;
    p.x = at.x + at.inX * (3 + r() * 6); p.z = at.z + at.inZ * (3 + r() * 6);
    for (let i = 0; i < 12; i++) { p.x += Math.sin(a) * speed; p.z += Math.cos(a) * speed; w.resolve(p, R); assert.ok(P.crownDepth(p.x, p.z) > P.WALL + R - .1, `out at ${p.x},${p.z}`); }
    for (const y of [.5, 12, 59, 61, 300]) { const out = .2 + r() * 40; assert.equal(w.blocks(at.x - at.inX * out, y, at.z - at.inZ * out), true); }
  }
  for (let k = 0; k < 60; k++) {                      // straight at the shut gate
    p.x = (r() - .5) * 6; p.z = P.GATE.z + 6; for (let i = 0; i < 20; i++) { p.z -= .1 + k * .3; w.resolve(p, .4); assert.ok(p.z > P.GATE.z + P.WALL); }
  }
  assert.equal(w.blocks(0, 1.5, P.GATE.z - 3), true);
});

test('the open gate lets a survivor and a car through, and only there', () => {
  const w = P.world(3), r = dice(13), p = { x: 0, z: 0 }; w.gateOpen = true;
  assert.equal(w.blocks(0, 1.5, P.GATE.z - 3), false); assert.equal(w.blocks(0, 20, P.GATE.z - 3), true); assert.equal(w.blocks(30, 1.5, P.GATE.z - 3), true);
  for (const R of [.4, 1.1]) for (let k = 0; k < 200; k++) {
    p.x = (r() - .5) * 5; p.z = P.GATE.z + 8; const drift = ((r() - .5) * 4.6 - p.x) / 50;   // (at another point of the opening, and on against the wall behind it)
    for (let i = 0; i < 160; i++) {
      p.x += drift; p.z -= .15; const x = p.x, z = p.z; w.resolve(p, R);
      assert.ok(Math.hypot(p.x - x, p.z - z) < .5, `thrown ${Math.hypot(p.x - x, p.z - z).toFixed(1)} m at ${x.toFixed(2)},${z.toFixed(2)}`); assert.ok(p.z > P.GATE.z || Math.abs(p.x) <= 3.4 - R + .02);
    }
    assert.ok(p.z < P.GATE.z - 12, `held at ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
  }
  for (const x of [-40, -12, 12, 40]) { p.x = x; p.z = P.GATE.z + 4; for (let i = 0; i < 100; i++) { p.z -= .3; w.resolve(p, .4); } assert.ok(P.crownDepth(p.x, p.z) > P.WALL, 'over the stones beside the gate'); }
});

test('every road is open along its whole length', () => {
  const w = seven, mine = (x, z) => Math.hypot(x, z) < 34;        // (round the altar one drives as the camp allows)
  const shut = [];
  for (const r of P.ROADS) for (let t = Math.ceil(r.from); t < r.to; t += 1.5) {
    const c = r.c(t), k = (r.c(t + 1) - r.c(t - 1)) / 2, n = Math.hypot(1, k), lanes = r.half > 5 ? [-3.6, 0, 3.6] : r.half > 4 ? [-1.9, 1.9] : [0];
    for (const lane of lanes) {
      const u = c + lane / n, v = t - lane * k / n, x = r.axis === 'z' ? u : v, z = r.axis === 'z' ? v : u;
      if (P.crownDepth(x, z) < 6 || mine(x, z) || lane && P.crownDepth(x, z) < 40) continue;   // (one car at a time through the gate)
      if (!w.clear(x, z, 1.1)) shut.push(`${r.id} at ${x.toFixed(1)},${z.toFixed(1)} (${P.landAt(x, z)})`);
    }
  }
  assert.deepEqual(shut.slice(0, 12), [], `roads blocked in ${shut.length} places`);
});

test('the start, the altar and the gate are open ground', () => {
  for (const seed of [1, 7, 4242]) {
    const w = P.world(seed);
    assert.ok(w.clear(P.START.x, P.START.z, 2.4), 'the start');
    for (let z = P.START.z; z > 4; z -= .5) assert.ok(w.clear(0, z, .5), `the way to the altar at ${z}`);
    for (let a = 0; a < 6.28; a += .2) assert.ok(w.clear(Math.cos(a) * 3.2, Math.sin(a) * 3.2, .5), 'round the altar');
    for (let z = P.GATE.z + 60; z > P.GATE.z + P.WALL + 1.6; z -= .5) for (const x of [-2, 0, 2]) assert.ok(w.clear(x, z, 1.1), `before the gate at ${x},${z}`);
    if (P.LANDS.size) assert.ok(w.grave(0, 40, 120), 'the dead need graves near the altar');
  }
});

test('graves lie on free ground', () => {
  const w = seven; let n = 0;
  for (const [x, z] of sample.list) { const g = w.block(x, z).graves; for (let i = 0; i < g.length; i += 2) { n++; assert.ok(w.clear(g[i], g[i + 1], .5), `a grave under something at ${g[i].toFixed(1)},${g[i + 1].toFixed(1)} (${w.at(g[i], g[i + 1]).id})`); } }
  if (P.LANDS.size) assert.ok(n > 300);
});

test('the ground is painted: roads bare and hard, borders without a seam', () => {
  const w = seven, at = (x, z, c) => { const b = w.at(x, z), m = w.masks(b), i = Math.floor(z - b.z0) * B + Math.floor(x - b.x0); return (c < 4 ? m.a : m.b)[i * 4 + (c & 3)]; }, C = P.CHANNELS;
  const m = w.masks(w.block(3, 3)); assert.equal(m.a.length, B * B * 4); assert.equal(m.b.length, B * B * 4); assert.equal(w.masks(w.block(3, 3)), m);
  for (let z = -1900; z < 3000; z += 97) { const x = P.ROADS[0].c(z); if (Math.hypot(x, z) < 60) continue; assert.ok(at(x, z, C.asphalt) > 230, `no road at ${z}`); assert.ok(at(x, z, C.grass) < 20); assert.ok(at(x + 14, z, C.asphalt) < 20); }
  const track = P.ROADS.find(r => r.kind === 'track' && r.axis === 'z'); for (let z = -1000; z < 3000; z += 131) if (P.roadAt(track.c(z), z, P.ROADS.filter(r => r !== track)).d > 12) assert.ok(at(track.c(z), z, C.track) > 200);
  // across a border the ground may change no faster than it does inside the blocks on either side of it
  const seen = new Array(8).fill(0), inside = new Array(8).fill(0); let pairs = 0;
  for (const [bx, bz] of sample.list.filter((v, i) => i % 3 === 0)) for (const [ix, iz] of [[1, 0], [0, 1]]) {
    const p = w.masks(w.block(bx, bz)), q = w.masks(w.block(bx + ix, bz + iz)); pairs++;
    for (let t = 0; t < B; t++) for (let c = 0; c < 8; c++) {
      const get = (n, u) => (c < 4 ? n.a : n.b)[(ix ? t * B + u : u * B + t) * 4 + (c & 3)];
      if (Math.abs(get(p, B - 1) - get(q, 0)) > 40) seen[c]++;
      for (const u of [30, 60, 90, 120]) if (Math.abs(get(p, u) - get(p, u + 1)) > 40) inside[c]++;
    }
  }
  seen.forEach((n, c) => assert.ok(n <= inside[c] / 4 * 1.8 + pairs * .6, `${Object.keys(C)[c]}: ${n} breaks on borders, ${(inside[c] / 4).toFixed(0)} elsewhere (${pairs} borders)`));
});

test('far from the altar everything is as firm as beside it', () => {
  const w = seven, far = sample.list.filter(([x, z]) => Math.hypot(x, z) > 40);
  for (const [bx, bz] of far) {
    const b = w.block(bx, bz), s = b.solids;
    for (let o = 0; o < Math.min(s.length, 270); o += 9) {
      if (!(s[o + 2] > 0) || s[o + 7] > 1.7) continue;
      const p = { x: b.x0 + s[o] + .01, z: b.z0 + s[o + 1] }; w.resolve(p, .4); const q = w.resolve({ ...p }, .4);
      assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < .03, 'it trembles'); assert.ok(Math.hypot(p.x - b.x0 - s[o], p.z - b.z0 - s[o + 1]) > s[o + 2] + .37);
    }
  }
});

test('what is in view is on the list, what is not is passed over, and no detail flickers', () => {
  // kinds as stream.js makes them, then random eyes: checked thing by thing against the plain sum
  const kinds = [], order = [], of = new Map(), w = seven, r = dice(3);
  for (const p of P.PARTS.values()) { const size = Math.max(...p.size); of.set(p, kinds.length); kinds.push({ far: Math.min(p.far, 400), d1: size * 9, d2: size * 26, r: Math.hypot(...p.size) / 2, mid: p.size[1] / 2, casts: p.shadow, first: kinds.length * 3, levels: 3 }); }
  for (let l = 0; l < 3; l++) for (const k of kinds) order.push(k.first + l);
  const out = new Float32Array(8192 * 8), list = P.lister({ kinds, order, out }), pack = P.packer(kinds), packs = [], all = [];
  for (let bx = -3; bx < 3; bx++) for (let bz = -3; bz < 3; bz++) { const b = w.block(bx, bz); packs.push(pack(b.x0, b.z0, B, b.items.map(it => ({ kind: of.get(it.part), data: it.data })))); for (const it of b.items) for (let i = 0; i < it.data.length; i += 8) all.push([of.get(it.part), b.x0 + it.data[i], it.data[i + 1], b.z0 + it.data[i + 2], it.data[i + 3]]); }
  const sun = { rx: 1, ry: 0, rz: 0, ux: 0, uy: .8, uz: -.6, cx: 0, cy: 0, hw: 40, hh: 30, reach: 75 };
  for (let k = 0; k < 40; k++) {
    const a = r() * 6.28, pitch = (r() - .5) * 1.2, h = Math.cos(pitch), see = { x: (r() - .5) * 200, y: 1.7 + r() * 30, z: (r() - .5) * 200, fx: Math.sin(a) * h, fy: Math.sin(pitch), fz: Math.cos(a) * h, angle: 1 };
    const n = list.make(packs, packs.length, see, sun, 0, 0), sum = l => l.reduce((x, y) => x + y, 0); assert.equal(sum(list.n0) + sum(list.n1) + sum(list.n2), n); assert.equal(list.clipped, 0);
    let must = 0, may = 0, cast = 0;
    for (const [q, x, y, z, s] of all) {
      const K = kinds[q], dx = x - see.x, dy = y + K.mid * s - see.y, dz = z - see.z, d2 = dx * dx + dz * dz; if (d2 > K.far * K.far) continue;
      const d = Math.sqrt(d2 + dy * dy), off = Math.acos(P.clamp((dx * see.fx + dy * see.fy + dz * see.fz) / d, -1, 1)) - see.angle, side = Math.asin(Math.min(1, K.r * s / d)), wide = Math.asin(Math.min(1, (K.r * s + 2.2) / d));
      if (off < 0) must++; if (off < wide + .02 || d < K.r * s + 2.2) may++; void side;
      if (K.casts && Math.abs(dx) < sun.hw && Math.abs(dy * sun.uy + dz * sun.uz) < sun.hh) cast++;
    }
    const seen = sum(list.n0) + sum(list.n1); assert.ok(seen >= must, `${seen} on the list, ${must} in view`); assert.ok(seen <= may, `${seen} on the list, ${may} near the view`); assert.ok(sum(list.n1) + sum(list.n2) >= cast);
    // pacing to and fro over a hand's breadth: after the first round nothing changes its detail any more
    const pace = () => { list.make(packs, packs.length, { ...see, x: see.x + .3 }, sun, 0, 0); list.make(packs, packs.length, see, sun, 0, 0); }; pace();
    const before = packs.map(p => p.level.slice()); pace(); pace(); let flips = 0; packs.forEach((p, i) => p.level.forEach((l, j) => { if (l !== before[i][j]) flips++; })); assert.equal(flips, 0, `${flips} things flicker between two details`);
  }
});

test('a shape is painted from its skin inwards, whole and in its old order within a layer', () => {
  // a box in a box in a box, the innermost first in the file: squares of two triangles, looking outwards
  const pos = [], from = [], box = (x, y, z, r) => { for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const side of [-1, 1]) {
    const k = pos.length / 3, mid = [x, y, z]; for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = mid.slice(); p[c] += r * side; p[a] += r * u; p[b] += r * w * side; pos.push(...p); } from.push(k, k + 1, k + 2, k, k + 2, k + 3); } };
  const spare = 5; for (const r of [1, 2.5, 4]) box(3, 5, -2, r); const at = 6, to = new Uint32Array(at + from.length), shifted = [...new Array(spare * 3).fill(99), ...pos];
  P.outside(from, shifted, spare, to, at); assert.deepEqual([...to.subarray(0, at)], [0, 0, 0, 0, 0, 0]);
  const tri = (l, i) => l.slice(i * 3, i * 3 + 3).join(), was = Array.from({ length: from.length / 3 }, (_, i) => tri(from.map(k => k + spare), i)), is = was.map((_, i) => tri([...to.subarray(at)], i));
  assert.deepEqual([...is].sort(), [...was].sort(), 'no triangle is lost or turned round');
  assert.deepEqual(is, [...was.slice(24), ...was.slice(12, 24), ...was.slice(0, 12)]);
});

test('the nearest wall counts, not the middle: how far off each thing of the list is', () => {
  const kinds = [{ far: 400, d1: 100, d2: 200, r: 8, mid: 3, casts: false, first: 0, levels: 1, top: 6, wide: Math.hypot(6, 5), sideX: 6, sideZ: 5 }], out = new Float32Array(64 * 8), list = P.lister({ kinds, order: [0], out }), pack = P.packer(kinds);
  const data = [40, 0, 20, 1, 0, 0, 0, .5, 40, 0, 60, 1, Math.PI / 2, 0, 0, .5], see = { x: 40, y: 1.7, z: 0, fx: 0, fy: 0, fz: 1, angle: 1 };
  assert.equal(list.make([pack(0, 0, B, [{ kind: 0, data }])], 1, see, null, 0, 0), 2);
  const near = [...list.away.subarray(0, 2)].map(v => Math.round(v)); assert.deepEqual(near.sort((a, b) => a - b), [15, 54]); assert.equal(Math.round(list.close[0]), 15);
});
