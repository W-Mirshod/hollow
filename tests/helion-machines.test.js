// The great machinery of Helion (public/helion/machines.js): the slabs never shut anybody out, the mirrors throw the sun at
// the lens, and what stands where depends on the story's numbers alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const need = createRequire(import.meta.url);
const Plain = need('../public/plain/world.js'); need('../public/plain/light.js'); need('../public/helion/all.js');
const P = Plain.realms.get('helion');
const NONE = [0, 0, 0], all = Array.from({ length: 8 }, (_, i) => [i & 1, i >> 1 & 1, i >> 2 & 1]), seeds = n => Array.from({ length: n }, (_, i) => i * 7919 + 1);
// Every state a run can be in: a stage is how many mirrors are home, in any order; and the last one after all three.
const STATES = [[0, NONE], ...all.filter(m => m[0] + m[1] + m[2] > 0).map(m => [m[0] + m[1] + m[2], m]), [4, [1, 1, 1]]];
const wheel = ids => ids.filter(id => id.startsWith('wheel-')).map(id => +id.slice(6)), street = ids => ids.filter(id => !id.startsWith('wheel-'));
const state = (more = {}) => ({ k: 0, stage: 0, dawn: 0, mirrors: [0, 0, 0], burn: 0, up: {}, gate: 0, bell: 1e9, ...more });
const ups = ids => Object.fromEntries(ids.map(id => [id, true]));

/* ---------------------------------------------------------------- can one get there? */
// The core as cells of half a metre: where a survivor (radius .4) can stand when no slab is up. The slabs' own places are kept
// apart, so that one drawing of the ground answers for every way the slabs can stand.
const CELL = .5, X0 = -330, X1 = 330, Z0 = -470, Z1 = 470, NX = (X1 - X0) / CELL, NZ = (Z1 - Z0) / CELL, R = .4;
function ground(seed) {
  const world = P.world(seed), M = P.machines(world); M.set(state({ gate: 1 }));
  const shut = new Uint8Array(NX * NZ), slabAt = new Uint8Array(NX * NZ);
  const stamp = (x, z, r, hx, hz, c, q, into, value) => {
    const ex = (r || Math.abs(hx * c) + Math.abs(hz * q)) + R, ez = (r || Math.abs(hx * q) + Math.abs(hz * c)) + R;
    for (let j = Math.max(0, Math.floor((z - ez - Z0) / CELL)); j <= Math.min(NZ - 1, Math.floor((z + ez - Z0) / CELL)); j++) for (let i = Math.max(0, Math.floor((x - ex - X0) / CELL)); i <= Math.min(NX - 1, Math.floor((x + ex - X0) / CELL)); i++) {
      const dx = X0 + (i + .5) * CELL - x, dz = Z0 + (j + .5) * CELL - z, d = r > 0 ? Math.hypot(dx, dz) - r : Math.hypot(Math.max(0, Math.abs(dx * c - dz * q) - hx), Math.max(0, Math.abs(dx * q + dz * c) - hz));
      if (d < R) into[j * NX + i] = value;
    }
  };
  const B = P.BLOCK; for (let bz = Math.floor(Z0 / B) - 1; bz <= Math.floor(Z1 / B) + 1; bz++) for (let bx = Math.floor(X0 / B) - 1; bx <= Math.floor(X1 / B) + 1; bx++) {
    const s = world.block(bx, bz).solids; for (let o = 0; o < s.length; o += 9) if (s[o + 7] < 1.7) stamp(bx * B + s[o], bz * B + s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5], s[o + 6], shut, 1);
  }
  M.slabs.forEach((t, n) => { stamp(t.x, t.z, 0, t.hx, t.hz, Math.cos(t.yaw), Math.sin(t.yaw), slabAt, n + 1); });
  // Pieces of ground that hang together without passing any slab's place, and which of them each slab's place joins.
  const piece = new Int32Array(NX * NZ).fill(-1), queue = new Int32Array(NX * NZ), touch = M.slabs.map(() => new Set()); let pieces = 0;
  for (let from = 0; from < piece.length; from++) {
    if (piece[from] >= 0 || shut[from] || slabAt[from]) continue; let head = 0, tail = 0; queue[tail++] = from; piece[from] = pieces;
    while (head < tail) {
      const c = queue[head++], i = c % NX, j = (c - i) / NX;
      for (const [u, v] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (u < 0 || v < 0 || u >= NX || v >= NZ) continue; const q = v * NX + u; if (shut[q]) continue; if (slabAt[q]) { touch[slabAt[q] - 1].add(pieces); continue; } if (piece[q] < 0) { piece[q] = pieces; queue[tail++] = q; } }
    }
    pieces++;
  }
  // (a slab's place is only a way through where the ground on it is free: what touches it on both sides counts, nothing else does)
  return { world, M, at: (x, z) => { let best = -1, d = 9; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const p = piece[(Math.floor((z - Z0) / CELL) + j) * NX + Math.floor((x - X0) / CELL) + i]; if (p >= 0 && Math.hypot(i, j) < d) { d = Math.hypot(i, j); best = p; } } return best; }, touch, pieces };
}
const PLACES = () => [...P.MIRRORS.map((m, i) => ['mirror ' + i, m.crank.x, m.crank.z]), ['the altar', P.PLACES.altar.x, P.PLACES.altar.z + 12], ['the gate', P.PLACES.gate.x, P.PLACES.gate.z + 14], ['the stair behind it', P.PLACES.gate.x, P.PLACES.gate.z - 12]];

test('whatever stands, every mirror, the altar and the gate can be reached', t => {
  let least = 99, tried = 0;
  for (const seed of [1, 7, 99]) {
    const g = ground(seed), from = g.at(P.START.x, P.START.z), goals = PLACES().map(([name, x, z]) => [name, g.at(x, z)]); assert.ok(from >= 0, 'nobody can stand at the start');
    for (const [name, p] of goals) assert.ok(p >= 0, `no room to stand at ${name} (seed ${seed})`);
    const reach = up => { const seen = new Set([from]); for (let grew = true; grew;) { grew = false; g.touch.forEach((set, n) => { if (up.has(g.M.slabs[n].id)) return; const l = [...set]; if (l.some(p => seen.has(p)) && !l.every(p => seen.has(p))) { l.forEach(p => seen.add(p)); grew = true; } }); } return seen; };
    for (const s of seeds(seed === 7 ? 1500 : 300)) for (const [stage, mirrors] of STATES) {
      const ids = P.slabsUp(stage, mirrors, s), seen = reach(new Set(ids)); tried++; least = Math.min(least, seen.size);
      for (const [name, p] of goals) assert.ok(seen.has(p), `${name} is shut off: seed ${s}, stage ${stage}, mirrors ${mirrors}, up ${ids}`);
    }
    if (seed === 7) t.diagnostic(`${g.pieces} pieces of ground; each slab joins ${g.touch.map(s => s.size).join(' ')}`);
  }
  t.diagnostic(`${tried} ways the slabs can stand`);
});

/* ---------------------------------------------------------------- the Wheel turns */
test('the Wheel shuts three or four gateways, others each time, and never both beside the one toward a mirror that waits', () => {
  const toward = P.MIRRORS.map(m => ((Math.round(Math.atan2(m.x, m.z) / Math.PI * 4)) % 8 + 8) % 8, 0), kinds = new Set();
  for (const s of seeds(600)) for (const [stage, mirrors] of STATES) {
    const ids = P.slabsUp(stage, mirrors, s), w = wheel(ids), shut = new Set(w); assert.deepEqual(ids, P.slabsUp(stage, mirrors, s)); kinds.add(w.join());
    if (stage === 4) { assert.deepEqual(ids, []); continue; }
    if (stage === 0) { assert.ok(w.length <= 1 && !shut.has(0) && street(ids).length <= 1, ids.join()); continue; }
    assert.ok(w.length === 3 || w.length === 4, ids.join()); assert.ok(!shut.has(0) || !shut.has(1) || !shut.has(7), 'the way from the avenue');
    for (let i = 0; i < 3; i++) if (!mirrors[i]) assert.ok(!shut.has((toward[i] + 1) % 8) || !shut.has((toward[i] + 7) % 8), `toward mirror ${i}: ${w}`);
    for (let k = 0; k < 8; k++) assert.ok(!(shut.has(k) && shut.has((k + 1) % 8) && shut.has((k + 2) % 8)), 'three side by side');
  }
  assert.ok(kinds.size > 12, 'the Wheel has too few faces: ' + kinds.size);
});

test('when a mirror comes home, other gateways are shut than before', () => {
  let same = 0, n = 0; const before = [[1, [1, 0, 0]], [2, [1, 0, 1]], [3, [1, 1, 1]]];
  for (const s of seeds(300)) { let was = wheel(P.slabsUp(0, NONE, s)); for (const [stage, mirrors] of before) { const is = wheel(P.slabsUp(stage, mirrors, s)); n++; same += is.filter(k => was.includes(k)).length; was = is; assert.notDeepEqual(is, []); } }
  assert.ok(same / n < 1, 'gateways that stay shut, on the average: ' + same / n);
});

test('in the streets no two stones stand near each other, nor at both ways out of one place', () => {
  const by = new Map(P.SLABS.map(s => [s.id, s]));
  for (const s of seeds(600)) for (const [stage, mirrors] of STATES) {
    const up = street(P.slabsUp(stage, mirrors, s)).map(id => by.get(id)); assert.ok(up.every(Boolean)); if (stage > 0 && stage < 4) assert.ok(up.length >= 1 && up.length <= P.SLABS.length / 2);
    for (let i = 0; i < up.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(up[i].x - up[j].x, up[i].z - up[j].z) > 100);
  }
});

/* ---------------------------------------------------------------- the mirrors */
test('a mirror that is home throws the sun at the lens', () => {
  const lens = [P.PLACES.altar.x, P.PLACES.altar.lens, P.PLACES.altar.z], H = P.MACHINES.heliostat;
  P.MIRRORS.forEach((m, i) => {
    const a = P.aim(i), s = P.SUN, n = [a.nx, a.ny, a.nz], k = 2 * (s[0] * n[0] + s[1] * n[1] + s[2] * n[2]), out = n.map((v, q) => v * k - s[q]), l = [lens[0] - a.x, lens[1] - a.y, lens[2] - a.z], d = Math.hypot(...l);
    const miss = Math.hypot(out[0] - l[0] / d, out[1] - l[1] / d, out[2] - l[2] / d) * d; assert.ok(miss < .05, `mirror ${i} misses the lens by ${miss.toFixed(2)} m`); assert.ok(k > 0, 'its back is to the sun');
    // the same way, by the turn of its yoke and the tip of its dish, as the parts are put down (yaw about y, then the tip about its own x)
    const f = [Math.sin(a.yaw) * Math.cos(a.tilt), -Math.sin(a.tilt), Math.cos(a.yaw) * Math.cos(a.tilt)]; assert.ok(Math.hypot(f[0] - n[0], f[1] - n[1], f[2] - n[2]) < 1e-6); assert.ok(a.tilt > H.up && a.tilt < H.down, 'its yoke lets it');
  });
});

/* ---------------------------------------------------------------- state in, stones out */
const looks = M => [...M.slabs, ...M.movers].map(t => [t.id, t.x, +t.y.toFixed(3), t.z, +t.yaw.toFixed(3), +t.tx.toFixed(3), t.gone, t.solid]).sort((a, b) => a[0] < b[0] ? -1 : 1);
const lamps = w => [...w.lit].map(([k, v]) => [k, v]).filter(([, v]) => v !== 1).sort((a, b) => a[0] < b[0] ? -1 : 1);

test('who comes late stands before the same stones and lamps', () => {
  const a = P.world(5), b = P.world(5), A = P.machines(a), B = P.machines(b); A.lend(true); B.lend(true); let mirrors = [0, 0, 0], stage = 0;
  const now = () => state({ stage, mirrors, k: [.1, .42, .8, 1][stage], up: ups(P.slabsUp(stage, mirrors, 5)), burn: stage === 3 ? .4 : 0, bell: 40 });
  A.set(now()); for (const i of [0, 2, 1]) { for (let k = 0; k <= 1; k += .05) { mirrors = mirrors.map((v, q) => q === i ? Math.min(1, k) : v); A.set(now(), .1); } mirrors = mirrors.map((v, q) => q === i ? 1 : v); stage++; for (let t = 0; t < 26; t += 1 / 30) A.set(now(), 1 / 30); }
  B.set(now()); assert.deepEqual(looks(A), looks(B)); assert.deepEqual(lamps(a), lamps(b)); assert.equal(B.events.length, 0, 'and it is quiet about it');
});

test('a slab takes five seconds, stops a man when it is a metre up, and shuts nobody in', () => {
  const w = P.world(3), M = P.machines(w), id = 'wheel-3'; M.set(state()); const t = M.slabs.find(s => s.id === id), p = { x: t.x, z: t.z }, up = state({ up: { [id]: true } }); assert.equal(M.rising(id), null); assert.equal(M.over(p.x, p.z), null);
  const free = () => { const q = { x: t.x, z: t.z }; w.resolve(q, .4); return Math.hypot(q.x - t.x, q.z - t.z) < .01; }; assert.ok(free(), 'nothing stands in an open gateway');
  let time = 0, last = 0, solidAt = 0, worst = 0; const step = () => { M.set(up, 1 / 60); time += 1 / 60; assert.ok(t.up >= last - 1e-9, 'it slips back'); worst = Math.max(worst, t.up - last); last = t.up; };
  step(); assert.equal(M.events[0].what, 'grind'); assert.equal(M.rising(id), t); assert.equal(M.over(p.x, p.z), t); assert.ok(M.push(p, .4)); assert.equal(M.over(p.x, p.z, .4), null); assert.ok(Math.hypot(p.x - t.x, p.z - t.z) < 1.1, 'only a step aside');
  while (t.h < 1) { step(); assert.equal(t.solid, t.up >= 1); assert.equal(free(), !t.solid); if (t.solid && !solidAt) { solidAt = time; assert.equal(M.rising(id), null); } }
  assert.ok(Math.abs(time - 5) < .1, time + ' s'); assert.ok(solidAt > .9 && solidAt < 3, 'solid after ' + solidAt); assert.ok(worst < .16, 'a jump of ' + worst); assert.equal(M.events.at(-1).what, 'home');
  // held, it waits below a man's knees until it is let go
  M.set(state()); M.hold(id); for (let i = 0; i < 600; i++) M.set(up, 1 / 60); assert.ok(!t.solid && t.up > .5 && t.up < 1); M.hold(id, false); for (let i = 0; i < 300; i++) M.set(up, 1 / 60); assert.ok(t.solid && t.h === 1);
});

test('the gate stops everybody until it is open, and then only at its sides', () => {
  const w = P.world(4), M = P.machines(w), g = P.PLACES.gate, z = g.z + P.MACHINES.gate.door, stands = (x, zz) => { const q = { x, z: zz }; w.resolve(q, .4); return Math.hypot(q.x - x, q.z - zz) < .01; };
  M.set(state()); for (let x = -4; x <= 4; x += .5) assert.ok(!stands(x, z), 'a gap at ' + x); M.set(state({ gate: 1, stage: 4, dawn: 1 })); w.gateOpen = 'sun'; for (let q = z + 4; q > z - 6; q -= .5) assert.ok(stands(0, q) && stands(2.5, q), 'shut at ' + q);
});

/* ---------------------------------------------------------------- the lanterns */
test('the dark comes piece by piece, a street wakes outward from its mirror, and the bakes are few', () => {
  const w = P.world(6), M = P.machines(w); M.lend(true); M.set(state()); const told = [], set = w.setLamp; w.setLamp = (id, on) => { told.push([time, id, on]); return set.call(w, id, on); }; let time = 0; const start = w.changes;
  const s = state({ stage: 1, k: .42, mirrors: [1, 0, 0], up: ups(P.slabsUp(1, [1, 0, 0], 6)) }); for (; time < 25; time += 1 / 30) M.set(s, 1 / 30);
  const dark = told.filter(([, id]) => id.startsWith('lamps-1:')), wake = told.filter(([, id]) => id.startsWith('street-0:')); assert.ok(told.every(([, id]) => /^(lamps-1|street-0)/.test(id)), 'other lamps changed as well');
  assert.equal(dark.length, 10); assert.ok(dark.every(d => !d[2])); assert.ok(dark.at(-1)[0] < 20 && dark.at(-1)[0] - dark[0][0] > 10); for (let i = 1; i < 10; i++) assert.ok(dark[i][0] - dark[i - 1][0] > 1);
  assert.deepEqual(wake.map(d => d[1]), Array.from({ length: 10 }, (_, k) => 'street-0:' + k)); assert.ok(wake.every(d => d[2])); assert.ok(wake[0][0] > 1, 'the light has to get there first'); assert.ok(w.changes - start < 45, w.changes - start + ' times the light was baked anew');
});

test('nearly every lantern of the streets and the town has a piece of its own', () => {
  const w = P.world(7); let n = 0, own = 0; for (let bz = -4; bz <= 3; bz++) for (let bx = -3; bx <= 2; bx++) for (const l of w.block(bx, bz).lamps || []) { if (!/^(street|lamps)-\d$/.test(l.group || '') || /^[a-z]+$/.test(l.id || '')) continue;      // (what the story names, it lights itself)
    n++; if (/^(street|lamps)-\d:\d$/.test(l.id || '')) own++; else assert.equal(l.id, undefined); }
  assert.ok(n > 60, 'only ' + n + ' lanterns in the core'); assert.ok(own / n > .9, `${n - own} of ${n} go out with the last of their district`);
});

test('what the machines move is what the core put down, where it put it', () => {
  const w = P.world(8), M = P.machines(w), doors = new Map(); M.set(state()); for (let bz = -5; bz <= 4; bz++) for (let bx = -4; bx <= 3; bx++) for (const d of w.block(bx, bz).doors || []) doors.set(d.id, d);
  M.lend(true); const seen = new Set(); for (const t of [...M.slabs, ...M.movers]) { const d = doors.get(t.id); seen.add(t.id); assert.ok(d, 'the core has no ' + t.id); assert.ok(Math.hypot(d.x - t.x, d.z - t.z) < .02 && d.part === t.part && Math.abs(d.y - t.home.y) < .02 && Math.abs(Math.sin(d.yaw - t.home.yaw)) < .01, `${t.id}: put down as ${JSON.stringify(d)}, moved as ${t.part} ${t.x} ${t.home.y} ${t.z} ${t.home.yaw}`); }
  assert.ok(seen.size >= 20);
});
