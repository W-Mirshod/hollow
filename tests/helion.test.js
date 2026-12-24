'use strict';
// The rules of Helion (public/helion), the country of Blood Eclipse: the same for everybody, nothing to get stuck in, no way
// out but the Sun Gate, no block dearer than it may be, no cross in it. Pure node, no three.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '../public/helion'), P = require(path.join(DIR, 'all.js')), B = P.BLOCK;
const KIT = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/models/helion/kit.json'), 'utf8'));
const dice = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const flat = b => ({ id: b.id, count: b.count, items: b.items.map(it => [it.part.name, it.n, [...it.data]]), solids: [...b.solids], graves: b.graves, lamps: b.lamps, loot: b.loot });
// Some blocks of every land, wherever the map puts them, and the ones a run always crosses.
const sample = (() => {
  const by = new Map(), out = [], W = (P.MAX.x - P.MIN.x) / B, D = (P.MAX.z - P.MIN.z) / B;
  for (let i = 0; i < W * D; i++) {
    const n = i * 2749 % (W * D), bx = n % W + P.MIN.x / B, bz = Math.floor(n / W) + P.MIN.z / B, id = P.landAt((bx + .5) * B, (bz + .5) * B);
    if (P.edgeDepth((bx + .5) * B, (bz + .5) * B) < 100) continue;
    let l = by.get(id); if (!l) by.set(id, l = []); if (l.length < 7) l.push([bx, bz]);
  }
  for (const l of by.values()) out.push(...l);
  for (let bz = -5; bz <= 3; bz++) for (const bx of [-2, -1, 0, 1]) out.push([bx, bz]);
  return { by, list: out };
})();
const BODILESS = [];
const seven = P.world(7);                            // one world for all that only look at it

test('the same seed makes the same block, whatever was visited before; another seed another country', () => {
  const a = P.world(4242), b = P.world(4242), c = P.world(99), list = sample.list.filter((v, i) => i % 3 === 0); let differ = 0;
  for (const [x, z] of list) a.block(x, z);
  for (const [x, z] of [...list].reverse()) { b.masks(b.block(x, z)); b.resolve({ x: x * B + 3, z: z * B + 3 }, .4); }
  for (const [x, z] of list) { assert.deepEqual(flat(a.block(x, z)), flat(b.block(x, z)), `block ${x},${z}`); if (JSON.stringify(flat(c.block(x, z))) !== JSON.stringify(flat(a.block(x, z)))) differ++; }
  assert.ok(differ > list.length * .5, `only ${differ} of ${list.length} blocks differ`);
});

test('a block made in the worker is the block made here, to the last bit', () => {
  const far = P.world(7), near = P.world(7), here = P.world(7), names = [...P.PARTS.keys()];
  for (const [x, z] of sample.list.filter((v, i) => i % 5 === 0)) {
    const b = near.adopt(structuredClone(far.pack(x, z)), names), c = here.block(x, z);
    assert.deepEqual(flat(b), flat(c)); assert.deepEqual([...b.bins], [...c.bins]); assert.deepEqual([...b.list], [...c.list]); assert.deepEqual(b.masks, here.masks(c));
  }
});

test('ten kilometres each way, every land on the map, and every part they name is in the kit', () => {
  assert.equal(P.MAX.x - P.MIN.x, 10240); assert.equal(P.MAX.z - P.MIN.z, 10240);
  const kinds = new Set(P.REGIONS.map(r => r[2])); assert.deepEqual([...kinds].sort(), [...P.LANDS.keys()].sort()); assert.equal(sample.by.size, kinds.size, 'every land lies somewhere on the map');
  // (these have no shape on purpose: a place's own walls to bump into)
  const bodiless = new Set(BODILESS), missing = new Set(), see = part => { assert.equal(P.PARTS.get(part.name), part); if (!KIT.parts[part.name] && !bodiless.has(part.name)) missing.add(part.name); };
  for (const [x, z] of sample.list) for (const it of seven.block(x, z).items) see(it.part);
  for (const f of seven.fixed) see(f.part);
  for (const L of P.LANDMARKS) { for (const it of seven.at(L.x, L.z).items) see(it.part); assert.ok(L.r > 0 && L.id); assert.ok(P.edgeDepth(L.x, L.z) > 0 || Math.abs(L.x) < 40, L.id + ' lies in the sea'); }
  assert.deepEqual([...missing], []); assert.ok(P.LANDMARKS.filter(l => l.name).length >= 20);
  assert.equal([...P.PLACES].length, Object.keys(P.PLACES).length, 'the chart can go through the places');
});

test('no cross and no child, by name', () => {
  const bad = /\bcross\b|cross_|_cross|crucifi|\brood\b|child|baby|girl|boy\b/i;
  for (const n of P.PARTS.keys()) assert.doesNotMatch(n, bad);
  for (const [id, l] of P.LANDS) assert.doesNotMatch(id + ' ' + l.name, bad);
  for (const l of P.LANDMARKS) assert.doesNotMatch(l.id + ' ' + (l.name || ''), bad);
});

test('blocks are well furnished and never too dear', t => {
  const time = [], report = [], dear = [];
  for (const [id, list] of sample.by) {
    const counts = [], kinds = [];
    for (const [x, z] of list) {
      const b = seven.block(x, z); if (b.count > (id === 'kneeling' ? 520 : 440)) dear.push(`${id} ${x},${z}: ${b.count} things`); if (b.marks.length) continue; counts.push(b.count); kinds.push(b.items.length);
      for (const it of b.items) for (let i = 0, d = it.data; i < d.length; i += 8) {
        for (let k = 0; k < 8; k++) assert.ok(Number.isFinite(d[i + k]), `${id}: ${it.part.name} has no place`);
        assert.ok(d[i] >= -24 && d[i] <= B + 24 && d[i + 2] >= -24 && d[i + 2] <= B + 24, `${id}: ${it.part.name} stands outside its block`);
      }
    }
    if (!counts.length) continue; counts.sort((a, b) => a - b); kinds.sort((a, b) => a - b); report.push(`${id} ${counts[0]}-${counts.at(-1)} things, up to ${kinds.at(-1)} kinds`);
    assert.ok(kinds.at(-1) <= 42, `${id}: ${kinds.at(-1)} kinds of part in one block`); assert.ok(counts[counts.length >> 1] >= (id === 'salt' ? 8 : 40), `${id}: only ${counts[counts.length >> 1]} things`);
  }
  // the best of three, each time from nothing: this machine may be busy with other things (they are made in the worker, not between two pictures)
  const three = [P.world(7), P.world(7), P.world(7)]; for (const n of three) n.fixed;
  for (const [x, z] of sample.list) time.push(Math.min(...three.map(n => { const t0 = performance.now(); n.block(x, z); return performance.now() - t0; })));
  time.sort((a, b) => a - b); const mid = time[time.length >> 1], worst = time[Math.floor(time.length * .95)];
  t.diagnostic(`a block: ${mid.toFixed(2)} ms, 19 in 20 under ${worst.toFixed(2)} ms`); for (const r of report) t.diagnostic(r);
  assert.deepEqual(dear, [], 'blocks with more things than their land may have'); assert.ok(mid < 2 && worst < 14, `a block takes ${mid.toFixed(2)} ms, some ${worst.toFixed(2)}`);
});

// How far a point is from every solid a walker can bump into; less than nothing: how deep inside.
const gaps = (b, x, z) => { const s = b.solids, lx = x - b.x0, lz = z - b.z0, out = []; for (let o = 0; o < s.length; o += 9) { if (s[o + 7] > 1.7) continue; const dx = lx - s[o], dz = lz - s[o + 1]; if (s[o + 2] > 0) { out.push(Math.hypot(dx, dz) - s[o + 2]); continue; } const u = Math.abs(dx * s[o + 5] - dz * s[o + 6]) - s[o + 3], v = Math.abs(dx * s[o + 6] + dz * s[o + 5]) - s[o + 4]; out.push(Math.hypot(Math.max(0, u), Math.max(0, v)) + Math.min(0, Math.max(u, v))); } return out; };
// (nobody gets deeper than that into rock in one step, nor into the seam of two rocks that stand back to back)
const deep = l => l.some(g => g < -2.5) || l.filter(g => g < .3).length > 1;
test('nobody is ever left inside something solid', () => {
  const w = seven, r = dice(5), p = { x: 0, z: 0 }; let pushed = 0;
  for (const [bx, bz] of sample.list) for (let k = 0; k < 90; k++) {
    const x = (bx + r()) * B, z = (bz + r()) * B, R = k % 3 ? .4 : 1.1; if (P.edgeDepth(x, z) < 6 || deep(gaps(w.at(x, z), x, z))) continue; p.x = x; p.z = z; w.resolve(p, R);
    if (Math.abs(p.x - x) + Math.abs(p.z - z) > 1e-3) pushed++;
    assert.ok(Math.hypot(p.x - x, p.z - z) < 16, `thrown ${Math.hypot(p.x - x, p.z - z).toFixed(1)} m from ${x.toFixed(1)},${z.toFixed(1)}`);
    for (const gap of gaps(w.at(p.x, p.z), p.x, p.z)) assert.ok(gap > R - .05, `${(R - gap).toFixed(3)} m inside a solid at ${p.x.toFixed(2)},${p.z.toFixed(2)} (came from ${x.toFixed(2)},${z.toFixed(2)}, radius ${R})`);
  }
  assert.ok(pushed > 50);
});

// (the water's foot is at 0; one is held 2.5 m before it, a machine at a thousand kilometres an hour a little nearer)
test('the sea lets nobody through, on foot, by car or by air', () => {
  const w = P.world(3), r = dice(11), p = { x: 0, z: 0 };
  for (let k = 0; k < 6000; k++) {
    const at = P.seaAt(r() * P.SEA.length), speed = k % 4 === 0 ? 40 * r() : 1.2 * r(), R = k % 3 ? .4 : 1.1, a = Math.atan2(-at.inX, -at.inZ) + (r() - .5) * 2.4;
    p.x = at.x + at.inX * (4 + r() * 6); p.z = at.z + at.inZ * (4 + r() * 6);
    for (let i = 0; i < 12; i++) { p.x += Math.sin(a) * speed; p.z += Math.cos(a) * speed; w.resolve(p, R); assert.ok(P.edgeDepth(p.x, p.z) > (speed > 5 ? 0 : 1.7), `out at ${p.x.toFixed(1)},${p.z.toFixed(1)}`); }
    const out = 2 + r() * 40, ox = at.x - at.inX * out, oz = at.z - at.inZ * out; if (P.edgeDepth(ox, oz) < 0) for (const y of [.5, 12, 59, 120, 300]) assert.equal(w.blocks(ox, y, oz), true, `open at ${ox.toFixed(0)}, ${y}, ${oz.toFixed(0)}`);
  }
  // straight at the shut Sun Gate
  for (let k = 0; k < 60; k++) { p.x = (r() - .5) * 8; p.z = P.PLACES.gate.z + 8; for (let i = 0; i < 20; i++) { p.z -= .1 + k * .3; w.resolve(p, .4); assert.ok(p.z > P.PLACES.gate.z, `through the shut gate to ${p.z}`); } }
});

test('a car gets along every road, whatever the seed', () => {
  // (on foot: within the Wheel, round the mirrors' towers, which stand on their crossings, through the arrival tower, and past the
  // great slabs in the streets, that rise and sink with the mirrors: helion-machines.test.js)
  const onFoot = (x, z) => Math.hypot(x, z) < 110 || [...P.MIRRORS, { x: 240, z: -192 }].some(m => Math.hypot(m.x - x, m.z - z) < 32) || P.SLABS.some(s => Math.hypot(s.x - x, s.z - z) < 7) || Math.abs(x) < 9 && z > 426 && z < 472;
  for (const seed of [7, 4242]) {
    const w = P.world(seed), shut = [];
    for (const r of P.ROADS) for (let t = Math.ceil(r.from); t < r.to; t += 1.5) {
      const c = r.c(t), k = (r.c(t + 1) - r.c(t - 1)) / 2, n = Math.hypot(1, k); let open = false, x = 0, z = 0;
      for (const lane of [0, -1.2, 1.2, -2.4, 2.4]) { const u = c + lane / n, v = t - lane * k / n; x = r.axis === 'z' ? u : v; z = r.axis === 'z' ? v : u; if (P.edgeDepth(x, z) < 12 || onFoot(x, z) || w.clear(x, z, 1.1)) { open = true; break; } }
      if (!open) shut.push(`${r.id} at ${x.toFixed(1)},${z.toFixed(1)} (${P.landAt(x, z)})`);
    }
    assert.deepEqual(shut.slice(0, 12), [], `seed ${seed}: roads blocked in ${shut.length} places`);
  }
});

test('the start, the vehicles and the way out are open ground, whatever the seed', () => {
  // (that every mirror and the altar can be reached: helion-machines.test.js)
  for (const seed of [1, 7, 4242]) {
    const w = P.world(seed); assert.ok(w.clear(P.START.x, P.START.z, 1.2), 'the start');
    for (const pad of P.PADS) assert.ok(w.clear(pad.x, pad.z, 1.4), `a vehicle stands in something at ${pad.x}, ${pad.z}`);
    P.machines(w).set({ k: 0, stage: 4, dawn: 1, mirrors: [1, 1, 1], burn: 1, up: {}, gate: 1, bell: 1e9 }); w.gateOpen = P.GATES[0].id; const p = { x: 0, z: P.PLACES.gate.z + 20 }; for (let i = 0; i < 400; i++) { p.z -= .15; w.resolve(p, .4); } assert.ok(p.z < P.PLACES.gate.z - 6, `held in the open gate at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  }
});

test('the ground is painted without a seam where blocks meet', () => {
  // (paths, furrows and burnt lines are a metre or two wide and may end in a border; a land that ended there would break it from corner to corner)
  const seen = new Array(8).fill(0); let pairs = 0;
  for (const [bx, bz] of sample.list.filter((v, i) => i % 3 === 0)) for (const [ix, iz] of [[1, 0], [0, 1]]) {
    const p = seven.masks(seven.block(bx, bz)), q = seven.masks(seven.block(bx + ix, bz + iz)); pairs++; assert.equal(p.a.length, B * B * 4);
    const get = (m, u, t, c) => (c < 4 ? m.a : m.b)[(ix ? t * B + u : u * B + t) * 4 + (c & 3)];
    for (let t = 0; t < B; t++) for (let c = 0; c < 8; c++) if (Math.abs(get(p, B - 1, t, c) - get(q, 0, t, c)) > 60) seen[c]++;
  }
  seen.forEach((n, c) => assert.ok(n < pairs * B * .06, `channel ${c}: ${n} breaks on ${pairs} borders of ${B} m`));
});

test('what is downloaded stays within its limits', () => {
  const root = path.join(__dirname, '../public'), size = f => fs.statSync(path.join(root, f)).size, K = 1024 * 1024;
  const all = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)]);
  const total = [...all('models/helion'), ...all('textures/helion')].reduce((s, f) => s + size(f), 0);
  assert.ok(size('models/helion/kit.glb') < 12 * K); assert.ok(size('models/helion/kit_lo.glb') < 5 * K); assert.ok(total < 28 * K, `${(total / K).toFixed(1)} MB in all`);
  assert.ok(KIT.layers.tile.length <= 16, 'a sampler holds sixteen surfaces'); assert.equal(KIT.lo, true); assert.ok(fs.existsSync(path.join(root, 'textures/helion/CREDITS.md')));
});
