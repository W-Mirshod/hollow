'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../public/city.js');

const SEEDS = [1, 7, 12345, 99999];
const cache = new Map();
const town = seed => { if (!cache.has(seed)) cache.set(seed, C.layout(seed)); return cache.get(seed); };
const cellAt = p => [C.cellOf(p.x), C.cellOf(p.z)];
// The field from the bus. (city.js can park a car on START, see the todo test below; walk from the nearest open
// cell so the rest of the town is still checked.)
const fieldFromStart = L => {
  const [sx, sz] = cellAt(L.START);
  for (let r = 0; r < 8; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (L.g[C.idx(sx + dx, sz + dz)] === C.OPEN) return C.field(L, sx + dx, sz + dz);
  return C.field(L, sx, sz);
};
// The open cells just inside a door.
const inside = (L, d) => d.cells.map(([x, z]) => [x - d.out[0], z - d.out[1]]).filter(([x, z]) => L.g[C.idx(x, z)] === C.OPEN);
const steps = (f, p) => { const [cx, cz] = cellAt(p); return f[C.idx(cx, cz)]; };
const run = (L, st, seconds, targets = [], dt = .5) => { const out = []; for (let t = 0; t < seconds - 1e-9; t += dt) out.push(...C.step(L, st, { dt, targets })); return out; };
const sig = L => JSON.stringify({ g: Buffer.from(L.g).toString('base64'), doors: L.doors, hatches: L.hatches, spots: L.spots, houses: L.houses.map(h => [h.x0, h.z0, h.x1, h.z1, h.lit, h.storeys]) });

// Open cells of house h that cannot be walked to from inside its front door.
function shutOff(L, h) {
  const into = inside(L, L.doors[h.door]);
  if (!into.length) return ['front door opens onto a wall'];
  const [sx, sz] = into[0], seen = new Set([C.idx(sx, sz)]), q = [[sx, sz]];
  while (q.length) {
    const [x, z] = q.pop();
    for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, nz = z + oz;
      if (nx <= h.x0 || nx >= h.x1 || nz <= h.z0 || nz >= h.z1) continue;
      const i = C.idx(nx, nz); if (seen.has(i) || L.g[i] !== C.OPEN) continue;
      seen.add(i); q.push([nx, nz]);
    }
  }
  const out = [];
  for (let z = h.z0 + 1; z < h.z1; z++) for (let x = h.x0 + 1; x < h.x1; x++) if (L.g[C.idx(x, z)] === C.OPEN && !seen.has(C.idx(x, z))) out.push(x + ',' + z);
  return out;
}

test('the layout is the same for a seed and differs between seeds', () => {
  for (const s of SEEDS) assert.equal(sig(C.layout(s)), sig(town(s)), `seed ${s} is not deterministic`);
  const sigs = new Set(SEEDS.map(s => sig(town(s))));
  assert.equal(sigs.size, SEEDS.length, 'two seeds made the same town');
});

for (const seed of SEEDS) {
  test(`seed ${seed}: every door, fuse, the mast, the pad and every hatch can be reached from the bus`, () => {
    const L = town(seed), f = fieldFromStart(L);
    assert.ok(steps(f, L.START) >= 0 || L.g[C.idx(...cellAt(L.START))] !== C.OPEN, 'the bus is cut off');
    for (const h of L.houses) for (const [cx, cz] of L.doors[h.door].cells) assert.ok(f[C.idx(cx, cz)] >= 0, `house ${h.id} front door cut off`);
    for (const s of C.fuseSpots(L, seed)) assert.ok(steps(f, s) >= 0, `fuse ${s.id} (${s.under ? 'under' : 'house ' + s.house}) cut off`);
    for (const s of L.spots) assert.ok(steps(f, s) >= 0, `possible fuse spot at ${s.x},${s.z} cut off`);
    assert.ok(steps(f, L.MAST.use) >= 0, 'mast use point cut off');
    assert.ok(steps(f, L.PAD) >= 0, 'landing pad cut off');
    assert.ok(L.hatches.length >= 6, 'too few hatches');
    for (const h of L.hatches) {
      assert.ok(f[C.idx(h.cx, h.cz)] >= 0, `hatch ${h.id} cut off`);
      assert.ok(f[C.idx(h.under.cx, h.under.cz)] >= 0, `hatch ${h.id} landing cut off`);
      assert.ok(C.underground(h.under.z), `hatch ${h.id} landing is not underground`);
    }
  });

  // A house whose front door's first cell opens onto the partition wall has its furniture check switched off in
  // layout() (reach() starts from that cell and finds nothing): those are a known city.js bug, checked as todo below.
  const halfWalled = (L, h) => L.g[C.idx(L.doors[h.door].cells[0][0] - L.doors[h.door].out[0], L.doors[h.door].cells[0][1] - L.doors[h.door].out[1])] !== C.OPEN;
  test(`seed ${seed}: furniture never cuts a house in two`, () => {
    const L = town(seed);
    for (const h of L.houses.filter(h => !halfWalled(L, h))) assert.deepEqual(shutOff(L, h), [], `house ${h.id}: cells shut off from the front door`);
  });
  test(`seed ${seed}: furniture never cuts a house in two, even behind a half-walled door`, () => {
    const L = town(seed);
    for (const h of L.houses.filter(h => halfWalled(L, h))) assert.deepEqual(shutOff(L, h), [], `house ${h.id}: cells shut off from the front door`);
  });

  test(`seed ${seed}: four fuses, two in houses and two underground`, () => {
    const L = town(seed), fs = C.fuseSpots(L, seed);
    assert.equal(fs.length, C.FUSES);
    assert.equal(fs.filter(f => !f.under).length, 2);
    assert.equal(fs.filter(f => f.under).length, 2);
    for (const f of fs.filter(f => !f.under)) assert.ok(f.house >= 0 && !C.underground(f.z));
    for (const f of fs.filter(f => f.under)) assert.ok(C.underground(f.z));
    assert.equal(new Set(fs.map(f => f.x + ',' + f.z)).size, 4, 'two fuses on one spot');
    assert.deepEqual(C.fuseSpots(L, seed), fs);
  });
}

// Known city.js bugs, kept as todo so they show without failing the run.
test('the bus stop is clear of cars', () => {
  for (const seed of SEEDS) { const L = town(seed); assert.equal(L.g[C.idx(...cellAt(L.START))], C.OPEN, `seed ${seed}: START is not an open cell`); }
});
test('both cells of every door open into the house', () => {
  for (const seed of SEEDS) { const L = town(seed); for (const d of L.doors) assert.equal(inside(L, d).length, 2, `seed ${seed}: door ${d.id} of house ${d.house} is half walled off`); }
});

test('resolve pushes a body out of a wall; a shut door blocks and an open one lets through', () => {
  for (const seed of SEEDS) {
    const L = town(seed), st = C.initialState(L, seed, 1);
    const w = L.walls.find(w => w.kind === 'wall' && (w.x1 - w.x0 >= 3 || w.z1 - w.z0 >= 3));
    const cx = w.x0 + ((w.x1 - w.x0) >> 1), cz = w.z0 + ((w.z1 - w.z0) >> 1);
    const horiz = w.z0 === w.z1, n = horiz ? [0, C.OPEN === L.g[C.idx(cx, cz - 1)] ? -1 : 1] : [C.OPEN === L.g[C.idx(cx - 1, cz)] ? -1 : 1, 0];
    // a body that has walked .1 m into the wall face
    const p = C.resolve(L, st.doors, { x: C.at(cx) + n[0] * (C.CELL / 2 - .1), z: C.at(cz) + n[1] * (C.CELL / 2 - .1) }, .3);
    assert.equal(C.solidCell(L, st.doors, C.cellOf(p.x), C.cellOf(p.z)), false, `seed ${seed}: body left inside a wall`);
    for (const c of [[-.3, 0], [.3, 0], [0, -.3], [0, .3]]) assert.equal(C.solidCell(L, st.doors, C.cellOf(p.x + c[0] * .99), C.cellOf(p.z + c[1] * .99)), false, `seed ${seed}: body still overlaps a wall`);

    const d = L.doors.find(d => d.front);
    const walk = () => {
      const p = { x: d.x + d.out[0] * 1.5, z: d.z + d.out[1] * 1.5 };
      for (let k = 0; k < 40; k++) { p.x -= d.out[0] * .1; p.z -= d.out[1] * .1; C.resolve(L, st.doors, p, .3); }
      return C.houseAt(L, p);
    };
    st.doors[d.id] = 0;
    assert.equal(C.solidCell(L, st.doors, d.cells[0][0], d.cells[0][1]), true);
    assert.notEqual(walk(), d.house, `seed ${seed}: walked through a shut door`);
    st.doors[d.id] = 1;
    assert.equal(C.solidCell(L, st.doors, d.cells[0][0], d.cells[0][1]), false);
    assert.equal(walk(), d.house, `seed ${seed}: an open door did not let the body in`);
  }
});

test('the roll call opens on time and gives away whoever is out in the dark', () => {
  for (const seed of SEEDS) {
    const L = town(seed), st = C.initialState(L, seed, 2);
    st.lurk = 1e9; // keep the Lurker out of it
    const lit = L.houses.find(h => st.lamps[h.id]);
    const street = { id: 'street', x: L.START.x, z: L.START.z }, home = { id: 'home', x: lit.lamp.x, z: lit.lamp.z };
    assert.equal(C.inLight(L, st, street), false); assert.equal(C.inLight(L, st, home), true);
    const targets = [street, home];
    let ev = run(L, st, C.ROLL.first - 1, targets);
    assert.ok(!ev.some(e => e.type === 'roll'), 'the roll call came early');
    ev = run(L, st, 1, targets);
    assert.deepEqual(ev.filter(e => e.type === 'roll').map(e => e.n), [1]);
    assert.ok(st.roll.open > 0);
    ev = run(L, st, C.ROLL.window, targets);
    const end = ev.find(e => e.type === 'rollEnd');
    assert.ok(end, 'the roll call never ended');
    assert.deepEqual(end.out, ['street']);
    assert.deepEqual(st.marked.map(m => m.id), ['street']);
    assert.equal(st.roll.n, 1);
    run(L, st, C.ROLL.marked - 1, targets);
    assert.deepEqual(st.marked.map(m => m.id), ['street'], 'the mark wore off early');
    run(L, st, 1, targets);
    assert.deepEqual(st.marked, [], 'the mark never wore off');
  }
});

test('fuses, the mast, the call, the helicopter and leaving', () => {
  for (const seed of SEEDS) {
    const L = town(seed), st = C.initialState(L, seed, 1);
    st.lurk = 1e9; st.roll.next = 1e9;
    assert.deepEqual(C.use(L, st, 'mast'), [], 'the mast powered without fuses');
    assert.notEqual(C.usable(L, st, L.MAST.use), 'mast');
    const fs = C.fuseSpots(L, seed), q = C.quest(L, seed);
    for (const f of fs) {
      if (f.under && !st.breaker) {
        assert.equal(C.usable(L, st, f), 'sealed:' + f.id, 'a tunnel fuse open before the breaker');
        assert.deepEqual(C.use(L, st, 'fuse:' + f.id), [], 'a sealed fuse taken');
        assert.equal(C.usable(L, st, q.breaker), 'breaker'); assert.deepEqual(C.use(L, st, 'breaker').map(e => e.type), ['breaker']);
      }
      assert.equal(C.usable(L, st, f), 'fuse:' + f.id);
      assert.deepEqual(C.use(L, st, 'fuse:' + f.id).map(e => e.type), ['fuse']);
      assert.deepEqual(C.use(L, st, 'fuse:' + f.id), [], 'a fuse taken twice');
    }
    assert.equal(C.fusesTaken(st), C.FUSES);
    assert.equal(st.stage, 'search');
    assert.equal(C.leaving(L, st, L.PAD), null);
    assert.equal(C.usable(L, st, L.MAST.use), 'mast');
    assert.deepEqual(C.use(L, st, 'mast').map(e => e.type), ['call']);
    assert.equal(st.stage, 'call'); assert.equal(st.powered, true);
    assert.equal(C.leaving(L, st, L.PAD), null, 'left before the helicopter came');
    run(L, st, C.HOLD.solo - 1);
    assert.equal(st.stage, 'call');
    const ev = run(L, st, 1);
    assert.equal(st.stage, 'evac');
    assert.deepEqual(ev.filter(e => e.type === 'evac').length, 1);
    // It hovers until the flares burn, then lands.
    assert.equal(C.leaving(L, st, L.PAD), null, 'aboard before the flares');
    for (const f of q.flares) { assert.equal(C.usable(L, st, f), 'flare:' + f.id); assert.deepEqual(C.use(L, st, 'flare:' + f.id).map(e => e.type), ['flare']); }
    assert.equal(C.leaving(L, st, L.PAD), null, 'aboard before it landed');
    const landed = run(L, st, C.LAND);
    assert.equal(landed.filter(e => e.type === 'landed').length, 1);
    assert.equal(C.leaving(L, st, L.PAD), 'forward');
    assert.equal(C.leaving(L, st, { x: L.PAD.x + C.PAD_R + .5, z: L.PAD.z }), null, 'left from off the pad');
    assert.equal(C.leaving(L, st, L.START), null);
    run(L, st, C.EVAC - C.LAND - 1);
    assert.equal(st.stage, 'evac');
    run(L, st, 1);
    assert.equal(st.stage, 'gone');
    assert.equal(C.leaving(L, st, L.PAD), null, 'left after the helicopter went');
  }
});

test('co-op holds the call longer', () => {
  const L = town(7), st = C.initialState(L, 7, 2);
  st.fuses = st.fuses.map(() => 1); C.use(L, st, 'mast');
  run(L, st, C.HOLD.solo + 1);
  assert.equal(st.stage, 'call');
  run(L, st, C.HOLD.coop - C.HOLD.solo);
  assert.equal(st.stage, 'evac');
});

test('the Lurker never leaves fewer than three lit houses', () => {
  for (const seed of SEEDS) {
    const L = town(seed), st = C.initialState(L, seed, 1);
    st.roll.next = 1e9;
    const start = st.lamps.filter(Boolean).length;
    assert.ok(start > 3, `seed ${seed}: only ${start} lit houses to begin with`);
    const ev = run(L, st, 3600);
    const lit = st.lamps.filter(Boolean).length;
    assert.ok(lit >= 3, `seed ${seed}: ${lit} lit houses left`);
    assert.equal(lit, 3, `seed ${seed}: the Lurker stopped early at ${lit}`);
    assert.equal(ev.filter(e => e.type === 'lamp').length, start - 3);
    // with someone standing in a lit house, that house keeps its lamp
    const st2 = C.initialState(L, seed, 1); st2.roll.next = 1e9;
    const h = L.houses.find(h => st2.lamps[h.id]);
    run(L, st2, 3600, [{ id: 'a', x: h.lamp.x, z: h.lamp.z }]);
    assert.equal(st2.lamps[h.id], 1, `seed ${seed}: the Lurker broke the lamp over someone`);
    assert.ok(st2.lamps.filter(Boolean).length >= 3);
  }
});

test('the night\'s errands: map, boarded house and its key, breaker, flares; all reachable, one step at a time', () => {
  for (const seed of SEEDS) {
    const L = town(seed), st = C.initialState(L, seed, 1), q = C.quest(L, seed), fs = C.fuseSpots(L, seed);
    const f = C.field(L, C.cellOf(L.START.x), C.cellOf(L.START.z)), reach = p => f[C.idx(C.cellOf(p.x), C.cellOf(p.z))] >= 0;
    for (const [what, p] of [['map', q.map], ['key', q.key], ['breaker', q.breaker], ...q.flares.map(fl => ['flare', fl])]) assert.ok(reach(p), `seed ${seed}: the ${what} cannot be reached`);
    assert.ok(q.house >= 0 && fs[0].house === q.house, 'the boarded house holds the first fuse');
    assert.notEqual(C.houseAt(L, q.key), q.house, 'the key is locked in with the fuse');
    assert.ok(C.underground(q.breaker.z), 'the breaker is in the tunnels');
    assert.equal(C.objective(L, st).n, 1);
    assert.equal(C.usable(L, st, q.map), 'map'); C.use(L, st, 'map');
    assert.equal(C.objective(L, st).n, 2);
    // The boarded house: shut, locked until the key comes.
    const doors = L.doors.filter(d => d.house === q.house);
    assert.ok(doors.length > 0);
    for (const d of doors) { assert.equal(st.doors[d.id], 0); assert.ok(C.lockedDoor(L, st, d.id)); assert.deepEqual(C.use(L, st, 'door:' + d.id).map(e => e.type), ['locked']); assert.equal(st.doors[d.id], 0); }
    assert.equal(C.usable(L, st, q.key), 'key'); C.use(L, st, 'key');
    assert.equal(C.objective(L, st).n, 3);
    for (const d of doors) assert.ok(!C.lockedDoor(L, st, d.id));
    assert.deepEqual(C.use(L, st, 'door:' + doors[0].id).map(e => e.type), ['open']);
    C.use(L, st, 'fuse:0'); C.use(L, st, 'fuse:1');
    assert.equal(C.objective(L, st).n, 5);
    C.use(L, st, 'breaker'); C.use(L, st, 'fuse:2'); C.use(L, st, 'fuse:3');
    assert.equal(C.objective(L, st).n, 7);
    assert.match(C.objective(L, st).text, /mast/);
  }
});
