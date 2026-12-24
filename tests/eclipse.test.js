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

const P = require('../public/plain/world.js');
const seeds = [1, 99, 4242, 123456];
const moved = (world, x, z, r) => { const p = world.resolve({ x, z }, r); return Math.hypot(p.x - x, p.z - z); };

test('the plain is ten kilometres square and the same for a seed', () => {
  assert.ok(P.MAX.x - P.MIN.x >= 10000 && P.MAX.z - P.MIN.z >= 10000);
  const a = E.layout(4242); assert.equal(E.layout(4242), a, 'kept, not made again');
  const at = w => { const out = []; for (let i = 0; i < 60; i++) out.push(w.grave(-1500 + i * 53, 900 - i * 31, 30)); return JSON.stringify(out); };
  const first = at(a), other = at(E.layout(4243));
  assert.notEqual(first, other); assert.equal(at(E.layout(4242)), first);
});

test('the way from the start to the kit and on to the gate is open, on foot and by car', () => {
  const avenue = P.ROADS.find(r => r.axis === 'z' && Math.abs(r.at) < 60 && r.from <= P.GATE.z + 40);
  assert.ok(avenue, 'a road runs from the start to the gate');
  for (const seed of seeds) {
    const world = E.layout(seed);
    // On foot up the middle of the avenue, stepping round the altar.
    for (let z = E.START.z; z >= E.GATE.z + 14; z -= .5) {
      const near = Math.abs(z) < 7, x = avenue.c(z) + (near ? 7 : 0);
      assert.ok(moved(world, x, z, .32) < .01, `seed ${seed}: blocked at ${x.toFixed(1)},${z}`);
    }
    // Two pickups abreast (a circle of 1.1 m each), from the fire's edge to the gate's forecourt.
    for (let z = -20; z >= E.GATE.z + 30; z -= 1) for (const side of [-2.4, 2.4])
      assert.ok(moved(world, avenue.c(z) + side, z, 1.1) < .01, `seed ${seed}: the avenue is blocked at ${z}`);
  }
});

test('every car, gun case, crate, pump and exit stands on free ground', () => {
  const V = require('../public/vehicles.js');
  for (const seed of seeds) {
    const world = E.layout(seed);
    for (const v of V.PARKED) assert.ok(moved(world, v.x, v.z, 1.2) < .01, `seed ${seed}: ${v.kind} ${v.id}`);
    for (const p of P.PADS) assert.ok(moved(world, p.x, p.z, 1.2) < .01, `seed ${seed}: pickup at ${p.id}`);
    for (const p of [...V.ARMORY, ...V.CRATES, E.START, E.BACK]) assert.ok(moved(world, p.x, p.z, .5) < .01, `seed ${seed}: ${p.x},${p.z}`);
  }
  const ids = [...V.PARKED.map(v => v.id), ...P.PADS.map((p, i) => 11 + i)];
  assert.equal(new Set(ids).size, ids.length, 'every vehicle has its own number');
});

test('fuel is there: at the start, and on the avenue north and south', () => {
  const V = require('../public/vehicles.js'), before = V.PUMPS.length;
  V.fuelStops(P.PUMPS);
  assert.equal(V.PUMPS.length, before, 'the pumps at the start stay as they are');
  for (const p of [...V.PUMPS, ...P.PUMPS]) assert.ok(V.pumpFor({ kind: 'pickup', x: p.x + 2.4, y: 0, z: p.z, fuel: 10 }), `no fuel at ${p.x},${p.z}`);
  assert.ok(P.PUMPS.some(p => p.z < -500) && P.PUMPS.some(p => p.z > 300));
  V.fuelStops([]);
});

test('solid things push a survivor out and stop bullets, and the border holds', () => {
  const world = E.layout(7), altar = world.resolve({ x: .2, z: 0 }, .32);
  assert.ok(Math.hypot(altar.x, altar.z) > 1, 'nobody stands inside the altar');
  assert.equal(world.blocks(0, .6, 0), true); assert.equal(world.blocks(0, 30, 0), false); assert.equal(world.blocks(5, -.1, 60), true);
  const out = world.resolve({ x: -9000, z: 20000 }, .32);
  assert.ok(P.crownDepth(out.x, out.z) >= P.WALL - .5, 'back inside the Crown');
});

test('three waves, harder each time, and larger for a group', () => {
  assert.deepEqual([0, 59, 60, 134, 135, 600].map(E.waveAt), [1, 1, 2, 2, 3, 3]);
  assert.ok(E.caps(2, 1, false).ground > E.caps(1, 1, false).ground);
  assert.ok(E.caps(1, 4, false).ground > E.caps(1, 1, false).ground);
  assert.ok(E.caps(3, 4, false).ground <= 24);
  assert.ok(E.caps(1, 1, true).ground < E.caps(1, 1, false).ground);
});

test('the shapes, surfaces and skies the level draws ship with the game and are credited', () => {
  const pub = path.join(__dirname, '..', 'public'), size = f => fs.statSync(path.join(pub, f)).size;
  const kit = JSON.parse(fs.readFileSync(path.join(pub, 'models/plain/kit.json'), 'utf8')), names = JSON.stringify(kit);
  for (const id of P.PARTS.keys()) assert.ok(names.includes(`"${id}"`), id + ' is not in the kit');
  assert.ok(size('models/plain/kit.glb') < 6.5e6); assert.ok(size('models/plain/kit_lo.glb') < 2.2e6, 'what a phone downloads');
  const credits = fs.readFileSync(path.join(pub, 'models/plain/CREDITS.html'), 'utf8');
  assert.ok(credits.length > 4000); assert.ok(fs.readFileSync(path.join(pub, 'models/eclipse/CREDITS.html'), 'utf8').includes('../plain/CREDITS.html'));
  const skies = fs.readFileSync(path.join(pub, 'textures/CREDITS.md'), 'utf8');
  for (const f of ['plain-4096', 'plain-2048', 'plain-scud-4096', 'plain-corona', 'plain-outlines']) assert.ok(size(`textures/sky/${f}.webp`) < 1e6);
  assert.ok(skies.includes('citrus_orchard_road_puresky') && skies.includes('overcast_soil_puresky'));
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
