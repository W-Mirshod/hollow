'use strict';
// Connected levels (public/levels.js): what a level is like when a survivor comes back to it.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../public/levels.js');
const { FLOORS, floorIndex } = require('../public/systems.js');
const E = require('../public/eclipse.js');

const left = (over = {}) => ({ seed: 4242, fuses: 2, powered: false, open: false, bossDead: false, eclipseDone: false,
  loot: ['r3:fuse', 'r7:medical'], boxes: [0, 4], lasers: [1], notes: ['r3'], ...over });

test('levels link both ways: on from the exit, back through the entrance', () => {
  const run = L.create(FLOORS.length), last = FLOORS.length - 1;
  assert.equal(run.backOf(0), -1, 'B1 has no level before it');
  assert.equal(run.nextOf(last), -1, 'the last level leads out, not on');
  for (let i = 1; i <= last; i++) { assert.equal(run.backOf(i), i - 1); assert.equal(run.nextOf(i - 1), i); }
  assert.equal(run.arrival(2, 1), 'back');
  assert.equal(run.arrival(1, 2), 'start');
});

test('a level left is remembered with its seed and what was taken', () => {
  const run = L.create(FLOORS.length);
  assert.equal(run.has(1), false);
  assert.equal(run.seed(1), 0);
  run.remember(1, left());
  assert.equal(run.has(1), true);
  assert.equal(run.seed(1), 4242);
  const rec = run.get(1);
  assert.deepEqual(rec.loot, ['r3:fuse', 'r7:medical']);
  assert.deepEqual(rec.boxes, [0, 4]);
  assert.equal(rec.visits, 1);
  rec.loot.push('changed');
  assert.equal(run.get(1).loot.length, 2, 'get hands out a copy');
});

test('coming back adds to the record: what was taken stays taken', () => {
  const run = L.create(FLOORS.length);
  run.remember(2, left({ seed: 7, loot: ['a'], bossDead: true }));
  run.remember(2, left({ seed: 7, loot: ['b'], bossDead: false }));
  const rec = run.get(2);
  assert.deepEqual(rec.loot.sort(), ['a', 'b']);
  assert.equal(rec.visits, 2);
  assert.equal(rec.bossDead, true, 'a dead boss stays dead');
  // A level built again from a different seed (a new run reusing the slot) starts over.
  run.remember(2, left({ seed: 8, loot: ['c'] }));
  assert.deepEqual(run.get(2).loot, ['c']);
  assert.equal(run.get(2).visits, 1);
});

test('the way on is open on coming back once it was opened', () => {
  const plain = FLOORS[floorIndex('b1')], boss = FLOORS.find(f => f.boss);
  assert.deepEqual(L.exitOnReturn(null, plain), { fuses: 0, powered: false, open: false });
  assert.deepEqual(L.exitOnReturn(L.clean(left()), plain), { fuses: 2, powered: false, open: false });
  assert.equal(L.exitOnReturn(L.clean(left({ open: true })), plain).open, true);
  // Powered and releasing when left: the release finished while the survivor was away.
  assert.deepEqual(L.exitOnReturn(L.clean(left({ powered: true, fuses: 3 })), plain), { fuses: 3, powered: true, open: true });
  // A boss holds its gate until it is dead.
  assert.equal(L.exitOnReturn(L.clean(left({ powered: true, fuses: 3 })), boss).open, false);
  assert.equal(L.exitOnReturn(L.clean(left({ powered: true, fuses: 3, bossDead: true })), boss).open, true);
  assert.equal(L.exitOnReturn(L.clean(left({ eclipseDone: true })), { eclipse: true }).open, true);
});

test('about half the creatures are up again on a level come back to', () => {
  for (const f of FLOORS) {
    const back = L.returnCounts(f);
    assert.ok(back.active >= 1, `${f.code}: at least one hunter`);
    assert.ok(back.active <= Math.max(1, f.active), `${f.code}: no more hunters than the first time`);
    assert.ok(back.sleepers <= f.sleepers, `${f.code}: no more sleepers than the first time`);
  }
  assert.deepEqual(L.returnCounts({ active: 9, sleepers: 5 }), { active: 5, sleepers: 3 });
  assert.deepEqual(L.returnCounts({}), { active: 1, sleepers: 0 });
});

test('a saved run comes back, and anything forged or out of range is dropped', () => {
  const run = L.create(FLOORS.length);
  run.remember(0, left({ seed: 11 }));
  run.remember(1, left({ seed: 12, open: true }));
  const saved = JSON.parse(JSON.stringify(run.save()));
  const again = L.create(FLOORS.length);
  assert.equal(again.load(saved), 2);
  assert.deepEqual(again.get(1), run.get(1));
  assert.equal(again.load({ v: 99, levels: saved.levels }), 0, 'another version is not read');
  assert.equal(again.has(0), false);
  const forged = { v: L.VERSION, levels: { 0: { seed: 0 }, 1: { seed: 5, fuses: 99, loot: [{}, 'x', 'x', 'y'.repeat(200)], visits: -4 }, 9: { seed: 3 }, x: { seed: 4 } } };
  assert.equal(again.load(forged), 1);
  const rec = again.get(1);
  assert.equal(rec.fuses, 3);
  assert.deepEqual(rec.loot, ['x']);
  assert.equal(rec.visits, 1);
  assert.equal(L.clean(null), null);
  assert.equal(L.clean({ seed: 'abc' }), null);
  const many = L.clean({ seed: 1, boxes: Array.from({ length: 1000 }, (_, i) => i) });
  assert.ok(many.boxes.length <= 256);
});

test('clearing forgets every level (a new run)', () => {
  const run = L.create(4);
  run.remember(1, left());
  run.clear();
  assert.equal(run.has(1), false);
  run.remember(3, left());
  run.forget(3);
  assert.equal(run.has(3), false);
  assert.equal(run.remember(7, left()), null, 'no level past the last');
});

test("The Eclipse's way back is a few steps behind the start, clear of graves and away from the gate", () => {
  assert.ok(E.BACK, 'the stair-head down to B1');
  const fromStart = Math.hypot(E.BACK.x - E.START.x, E.BACK.z - E.START.z);
  assert.ok(fromStart > 2.5 && fromStart < 6, `stair-head ${fromStart.toFixed(1)} m from the start`);
  // Behind the survivor: the start faces north (-z), so the stair-head is to the south.
  assert.ok(E.BACK.z > E.START.z);
  assert.ok(Math.hypot(E.BACK.x - E.GATE.x, E.BACK.z - E.GATE.z) > 150, 'nowhere near the north gate');
  for (const seed of [1, 99, 4242]) {
    const layout = E.layout(seed);
    assert.equal(layout.blocks(E.BACK.x, 1, E.BACK.z), false, `seed ${seed}: nothing solid on the stair-head`);
  }
});

test('a level appended to the list can be played in the middle of the route', () => {
  const run = L.create(5, [0, 1, 4, 2, 3]);
  assert.deepEqual(run.route, [0, 1, 4, 2, 3]);
  assert.equal(run.nextOf(1), 4);
  assert.equal(run.nextOf(4), 2);
  assert.equal(run.backOf(2), 4);
  assert.equal(run.backOf(4), 1);
  assert.equal(run.nextOf(3), -1);
  assert.equal(run.backOf(0), -1);
  assert.equal(run.place(4), 2);
  assert.equal(run.arrival(2, 4), 'back');
  assert.equal(run.arrival(4, 2), 'start');
  // A broken route (a repeat, an index out of range) falls back to plain order.
  assert.deepEqual(L.create(3, [0, 0, 1]).route, [0, 1, 2]);
  assert.deepEqual(L.create(3, [0, 5]).route, [0, 1, 2]);
  assert.equal(L.create(3).nextOf(7), -1);
});
