'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../public/eclipse.js');

test('armour takes a blow first and breaks for good', () => {
  assert.deepEqual(E.absorb(100, 22), [78, 0, false]);
  assert.deepEqual(E.absorb(12, 22), [0, 10, true]);
  assert.deepEqual(E.absorb(22, 22), [0, 0, true]);
  assert.deepEqual(E.absorb(0, 22), [0, 22, false]);
});

test('the graveyard covers the square kilometre and is the same for a seed', () => {
  const a = E.layout(4242), b = E.layout(4242), other = E.layout(4243);
  let graves = 0, different = 0;
  for (let ix = 0; ix < E.SIZE / E.GRAVE.dx; ix += 3) for (let iz = 0; iz < E.SIZE / E.GRAVE.dz; iz += 3) {
    assert.deepEqual(a.grave(ix, iz), b.grave(ix, iz));
    if (a.grave(ix, iz)) graves++;
    if (JSON.stringify(a.grave(ix, iz)) !== JSON.stringify(other.grave(ix, iz))) different++;
  }
  // Thinned out for the cars (DENSITY), but still a crowded graveyard.
  assert.ok(graves > 2500, `only ${graves} graves in the sample`);
  assert.ok(different > 2000);
  assert.equal(a.grave(-1, 10), null);
  assert.equal(a.grave(Math.ceil(E.SIZE / E.GRAVE.dx) + 2, 10), null);
});

test('the way from the start to the kit and on to the gate is open', () => {
  for (const seed of [1, 99, 4242, 123456]) {
    const layout = E.layout(seed);
    // Walk the north avenue, stepping round the altar.
    for (let z = E.START.z; z >= E.GATE.z - 4; z -= .25) {
      const x = Math.abs(z - E.CENTRE.z) < 5 ? E.CENTRE.x + 2.4 : E.CENTRE.x;
      const p = layout.resolve({ x, z }, .32);
      assert.ok(Math.hypot(p.x - x, p.z - z) < .01, `seed ${seed}: blocked at ${x},${z}`);
    }
  }
});

test('cars can drive the length of the avenue and every cross lane, two abreast', () => {
  const car = 1.1; // half a car's width (vehicles.js circles)
  for (const seed of [1, 99, 4242, 123456]) {
    const layout = E.layout(seed);
    const free = (x, z) => { const p = layout.resolve({ x, z }, car); return Math.hypot(p.x - x, p.z - z) < .01; };
    // The altar ring (crypts and angels) and the cemetery gate are driven round or through, not along two lanes.
    const nearAltar = (x, z) => Math.hypot(x - E.CENTRE.x, z - E.CENTRE.z) < 30 || Math.abs(z - E.GATE.z) < 4 && Math.abs(x - E.GATE.x) < 18;
    // Two lanes of traffic on the avenue, a car's width either side of its middle.
    for (let z = 2; z < E.SIZE - 2; z += .5) for (const dx of [-2.4, 2.4]) {
      const x = E.CENTRE.x + dx; if (nearAltar(x, z)) continue;
      assert.ok(free(x, z), `seed ${seed}: avenue blocked at ${x},${z}`);
    }
    for (let k = -11; k <= 11; k++) {
      const z = E.CENTRE.z + k * E.LANE; if (z < 2 || z > E.SIZE - 2) continue;
      for (let x = 2; x < E.SIZE - 2; x += .5) for (const dz of [-1.6, 1.6]) {
        if (nearAltar(x, z + dz)) continue;
        assert.ok(free(x, z + dz), `seed ${seed}: lane ${k} blocked at ${x},${z + dz}`);
      }
    }
  }
});

test('solid things push a survivor out and stop bullets, and the edge holds', () => {
  const layout = E.layout(7);
  const altar = layout.resolve({ x: E.CENTRE.x + .2, z: E.CENTRE.z }, .32);
  assert.ok(Math.hypot(altar.x - E.CENTRE.x, altar.z - E.CENTRE.z) >= 1.56);
  const crypt = layout.marks.find(l => l.model === 'crypt');
  assert.equal(layout.blocks(crypt.x, 1.2, crypt.z), true);
  assert.equal(layout.blocks(crypt.x, 9, crypt.z), false);
  assert.equal(layout.blocks(500, -.1, 600), true);
  assert.deepEqual(layout.resolve({ x: -500, z: 9000 }, .32), { x: -E.EDGE, z: E.SIZE + E.EDGE });
});

test('three waves, harder each time, and larger for a group', () => {
  assert.deepEqual([0, 59, 60, 134, 135, 600].map(E.waveAt), [1, 1, 2, 2, 3, 3]);
  assert.ok(E.caps(2, 1, false).ground > E.caps(1, 1, false).ground);
  assert.ok(E.caps(1, 4, false).ground > E.caps(1, 1, false).ground);
  assert.ok(E.caps(3, 4, false).ground <= 24);
  assert.ok(E.caps(1, 1, true).ground < E.caps(1, 1, false).ground);
});

test('every model the level draws ships with the game and is credited', () => {
  const dir = path.join(__dirname, '..', 'public', 'models', 'eclipse');
  const credits = fs.readFileSync(path.join(dir, 'CREDITS.html'), 'utf8');
  const wanted = new Set([...E.GRAVES.map(g => g[1]), 'crypt', 'fence', 'gate', 'tree', 'tree2', 'angel', 'angels', 'ruin']);
  for (const name of wanted) {
    assert.ok(fs.statSync(path.join(dir, name + '.glb')).size < 1024 * 1024, name);
    assert.ok(credits.includes(name + '.glb:'), name + ' has no credit');
  }
});

test('every creature the level sends is one of the bestiary', () => {
  const C = require('../public/creatures.js');
  for (const [kind, K] of Object.entries(E.KINDS)) {
    assert.ok(C.ROSTER[K.model], kind + ' is drawn as an unknown creature');
    assert.ok(K.size > 0 && K.r > 0 && K.hp > 0 && K.speed > 0, kind);
  }
});

test('the horde wears two bodies, about half each, and every player sees the same one on the same creature', () => {
  const C = require('../public/creatures.js');
  const all = E.KINDS.zombie.models;
  assert.deepEqual([...all], ['burial', 'ribcage']);
  for (const name of all) assert.ok(C.ROSTER[name], name);
  for (const seed of [1, 4242, 987654321]) {
    const worn = Array.from({ length: 400 }, (_, id) => E.modelFor('zombie', id + 1, seed));
    const suits = worn.filter(name => name === 'burial').length;
    assert.ok(suits > 150 && suits < 250, `${suits} of 400 in suits`);
    assert.deepEqual(worn, Array.from({ length: 400 }, (_, id) => E.modelFor('zombie', id + 1, seed)));
  }
  assert.equal(E.modelFor('ghoul', 7, 1), E.KINDS.ghoul.model);
});
