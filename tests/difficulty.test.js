// How hard each level is: by its place, always harder than the one before, never more for a phone to draw (public/difficulty.js).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../public/difficulty.js');
const hash = require('../public/plain/world.js').hash;

test('each level asks more than the one before, and none is a wall', () => {
  assert.equal(D.TIERS.length, 4);
  const up = ['hurt', 'speed', 'most', 'tempo', 'health', 'senses', 'sides', 'group', 'tricks'], down = ['breath', 'grace', 'packs', 'heal', 'ammo', 'rounds', 'lasers', 'rests', 'react', 'calm'];
  for (let i = 1; i < 4; i++) {
    const a = D.TIERS[i - 1], b = D.TIERS[i];
    for (const k of up) assert.ok(b[k] >= a[k], `${k} at ${i + 1}`); for (const k of down) assert.ok(b[k] <= a[k], `${k} at ${i + 1}`);
    assert.ok(b.boss.hp > a.boss.hp && b.boss.blow > a.boss.blow);
  }
  for (const t of D.TIERS) { assert.ok(t.boss.blow < 100, 'no blow kills a healthy survivor'); assert.ok(t.packs > 0 && t.ammo > 0 && t.lasers > 0); assert.ok(5.9 * t.speed < 6.8, 'whoever runs can still outrun them'); }
});

test('the place decides, and a place that is none of the four takes the nearest', () => {
  assert.equal(D.at(1).place, 1); assert.equal(D.at(4).place, 4); assert.equal(D.at(5), D.at(4)); assert.equal(D.at(0), D.at(1)); assert.equal(D.at('x'), D.at(1));
  assert.ok(!D.TIERS.includes(D.PLAIN));
});

test('a phone never draws more than it did; more survivors meet more', () => {
  for (const t of D.TIERS) { assert.ok(D.crowd(t, 6, true) <= 6); assert.equal(D.crowd(t, 6, false), t.most); assert.ok(D.crowd(t, 6, false, 3) > t.most); assert.ok(D.crowd(t, 6, false, 40) <= 22); }
  assert.equal(D.crowd(D.PLAIN, 14, false, 2), 14);
  const own = { hp: 100, damage: 45 }; assert.deepEqual(D.boss(D.PLAIN, own), own); assert.equal(D.boss(D.PLAIN, own, 2).hp, 140);
  for (const t of D.TIERS) { const b = D.boss(t, own, 3); assert.equal(b.hp, Math.round(t.boss.hp * 1.8)); assert.ok(Math.abs(b.damage * D.hurt(t, 3) - t.boss.blow) < 1e-9); }
  // Blows land harder for each partner where a level asks for it, never softer, and one alone never feels it.
  for (const t of [D.PLAIN, ...D.TIERS]) { assert.equal(D.hurt(t), t.hurt); assert.equal(D.hurt(t, 1), t.hurt); assert.ok(D.hurt(t, 3) >= D.hurt(t, 2) && D.hurt(t, 2) >= t.hurt); } assert.equal(D.hurt(D.PLAIN, 4), 1);
});

test('what is left out leaves the rest spread over the way, the same everywhere', () => {
  const list = Array.from({ length: 20 }, (_, i) => i);
  assert.deepEqual(D.share(list, 1), list); assert.deepEqual(D.share([], .5), []); assert.deepEqual(D.share([7], .2), [7]);
  const promised = [[0, 0], [1, 0], [2, 0, true], [3, 0]]; assert.deepEqual(D.share(promised, .25), [[0, 0], [2, 0, true]]);
  for (const part of [.85, .65, .5]) { const kept = D.share(list, part); assert.equal(kept.length, Math.ceil(20 * part)); assert.equal(kept[0], 0); for (let i = 1; i < kept.length; i++) assert.ok(kept[i] - kept[i - 1] <= Math.ceil(1 / part)); }
});

test('medicine thins out from level to level, and what is left lies where it lay', () => {
  const found = [D.PLAIN, ...D.TIERS].map(tier => { const m = new Map(); for (let x = -30; x < 30; x++) for (let z = -30; z < 30; z++) { const p = D.pack(x, z, 42, { hash, some: .5, tier }); if (p) m.set(p.id, p.x + ',' + p.z); } return m; });
  assert.equal(found[0].size, found[1].size);
  for (let i = 2; i < 5; i++) { assert.ok(found[i].size < found[i - 1].size * .8 && found[i].size > 100); for (const [id, at] of found[i]) assert.equal(found[i - 1].get(id), at); }
});

test('a group comes from as many sides as the level has', () => {
  const quiet = () => .5, spread = t => new Set(D.sides(t, 8, 1, quiet).map(a => a.toFixed(2))).size;
  assert.deepEqual(D.TIERS.map(spread), [1, 2, 3, 4]); assert.equal(D.sides(D.TIERS[0], 0).length, 0);
  const [a, b] = D.sides(D.TIERS[1], 2, 0, quiet); assert.ok(Math.abs(Math.abs(a - b) - Math.PI) < 1e-9, 'front and back');
});

test('a fight builds, peaks and rests; the later the level, the shorter the rest; without a tier there is none', () => {
  const rests = D.TIERS.map(t => { const tide = D.tide(t); let rest = 0; for (let i = 0; i < 6000; i++) { const go = tide.step(.05, rest > 0 && tide.phase === 'rest' ? 0 : 1); if (!go) rest += .05; } return rest; });
  for (let i = 1; i < 4; i++) assert.ok(rests[i] < rests[i - 1], String(rests));
  const flat = D.tide(D.PLAIN); for (let i = 0; i < 9000; i++) assert.equal(flat.step(.05, 1), 1);
  const w = D.tide(D.TIERS[0]); for (let i = 0; i < 400; i++) w.step(.05, 1); assert.equal(w.phase, 'rest'); w.wake(); assert.equal(w.step(.05, 1), 1);
  const stuck = D.tide(D.TIERS[2]); for (let i = 0; i < 400; i++) stuck.step(.05, 1); assert.equal(stuck.phase, 'rest', 'no rest is over while they still stand round one');
});
