'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const HollowTension = require('../public/tension');

const run = (tension, seconds, threats, state = {}) => {
  const events = [];
  for (let i = 0; i < Math.round(seconds * 10); i++) events.push(...tension.update(.1, { threats: typeof threats === 'function' ? threats(i / 10) : threats, ...state }));
  return events;
};
const at = (d, more = {}) => ({ id: 'a', d, x: d, z: 0, hunting: true, seen: true, ...more });

test('the closer the hunters, the tighter; it climbs fast and lets go slowly', () => {
  const far = HollowTension.create(), near = HollowTension.create(), pack = HollowTension.create();
  run(far, 3, [at(28)]); run(near, 3, [at(6)]); run(pack, 3, [at(6), at(9, { id: 'b' }), at(12, { id: 'c' })]);
  assert.ok(far.threat > .02 && far.threat < near.threat && near.threat < pack.threat && pack.threat <= 1);
  const top = near.threat;
  run(near, 1, []); assert.ok(near.threat > top * .6, 'a second later it is still in the air');
  run(near, 15, []); assert.ok(near.threat < .02);
});

test('something that only wanders past is not a chase', () => {
  const tension = HollowTension.create();
  assert.deepEqual(run(tension, 5, [at(10, { hunting: false })]), []);
  assert.equal(tension.chase, false);
  assert.ok(tension.threat < .3);
});

test('the first hunter after a quiet stretch is a contact, once; losing it is a release', () => {
  const tension = HollowTension.create({ random: () => .99 });
  assert.deepEqual(run(tension, 12, []), []);
  assert.deepEqual(run(tension, 6, t => [at(25 - t)]).map(e => e.type), ['contact']);
  assert.equal(tension.chase, true);
  assert.deepEqual(run(tension, 2, [at(36)]), [], 'between the two distances it goes on');
  assert.equal(tension.chase, true);
  assert.deepEqual(run(tension, 5, []).map(e => e.type), ['release']);
  assert.equal(tension.chase, false);
  assert.deepEqual(run(tension, 3, [at(20)]), [], 'back at once: the chase is on, but it is no surprise');
  assert.equal(tension.chase, true);
});

test('behind: only for a hunter that is close, unseen and closing in, and not over and over', () => {
  const behind = threats => { const t = HollowTension.create(); run(t, 1, [at(20)]); return run(t, 12, threats).filter(e => e.type === 'behind'); };
  const creep = behind(t => [at(Math.max(2, 14 - 2 * t), { seen: false })]);
  assert.equal(creep.length, 1);
  assert.ok(creep[0].d < HollowTension.TUNING.behindNear);
  assert.equal(behind(t => [at(Math.max(2, 14 - 2 * t))]).length, 0, 'in plain sight');
  assert.equal(behind([at(6, { seen: false })]).length, 0, 'standing still');
  assert.equal(behind(t => [at(4 + t, { seen: false })]).length, 0, 'going away');
  assert.equal(behind(t => [at(Math.max(2, 14 - 2 * t), { seen: false, hunting: false })]).length, 0, 'not hunting');
});

test('dread is what comes unseen, and steps back once the fight is on', () => {
  const seen = HollowTension.create(), unseen = HollowTension.create();
  run(seen, 1, [at(8)]); run(unseen, 1, [at(8, { seen: false })]);
  assert.equal(seen.dread, 0); assert.ok(unseen.dread > .8);
  run(unseen, 15, [at(8, { seen: false })]);
  assert.ok(unseen.dread > .1 && unseen.dread < .45);
});

test('a long quiet has something far away in it, never while anything hunts or in safety', () => {
  const quiet = HollowTension.create(), events = run(quiet, 300, []);
  assert.ok(events.length >= 2 && events.length <= 6 && events.every(e => e.type === 'omen' && e.distance > 30), JSON.stringify(events));
  assert.equal(run(HollowTension.create(), 90, [at(12)]).filter(e => e.type === 'omen').length, 0);
  assert.deepEqual(run(HollowTension.create(), 90, [at(5, { seen: false })], { safe: true }), []);
});

test('not playing: everything lets go; reset forgets', () => {
  const tension = HollowTension.create();
  run(tension, 3, [at(5)]); assert.ok(tension.threat > .5);
  assert.deepEqual(run(tension, 4, [at(5)], { active: false }), []);
  assert.ok(tension.threat < .01 && !tension.chase);
  run(tension, 3, [at(5)]); tension.reset();
  assert.deepEqual([tension.threat, tension.chase, tension.dread, tension.snapshot().tracked], [0, false, 0, 0]);
});

const { SMALL, AVERAGE, HUNTER, BOSS, LEVEL_OF } = HollowTension;

test('every monster has a level, and only bosses are at the top', () => {
  const { THROATS } = require('../public/samples');
  for (const species of Object.keys(THROATS)) assert.ok(LEVEL_OF[species] >= SMALL && LEVEL_OF[species] <= BOSS, species);
  assert.deepEqual(Object.keys(LEVEL_OF).filter(k => LEVEL_OF[k] === BOSS).sort(), ['brute', 'butcher', 'colossus', 'eclipsed', 'mother']);
});

test('small ones keep the music low however many they are, a boss may have all of it', () => {
  const of = (level, count) => { const t = HollowTension.create(); run(t, 4, Array.from({ length: count }, (_, i) => at(3, { id: i, level, weight: level === BOSS ? 1.6 : 1 }))); return t.threat; };
  assert.ok(of(SMALL, 1) <= .33 && of(SMALL, 40) <= .56);
  assert.ok(of(AVERAGE, 3) <= .61 && of(AVERAGE, 3) > .55);
  assert.ok(of(HUNTER, 1) <= .81 && of(BOSS, 1) > .81);
});

test('voices: small ones quiet and rare, one for the whole pack; a boss loud and every time', () => {
  const heard = (species, cue, d) => { const t = HollowTension.create(); let n = 0, loud = 0; for (let i = 0; i < 300; i++) { t.update(.1, { threats: [] }); const v = t.voice(species, cue, d); if (v) { n++; loud = v; } } return [n, loud]; };
  const [small, smallLoud] = heard('hound', 'attack', 2), [average, averageLoud] = heard('lurker', 'attack', 2), [boss, bossLoud] = heard('mother', 'attack', 2);
  assert.ok(small <= 11 && small < average && average < boss && boss === 300, JSON.stringify([small, average, boss]));
  assert.ok(smallLoud < averageLoud && averageLoud < bossLoud && bossLoud === 1);
  assert.equal(heard('zombie', 'idle', 16)[0], 0, 'a small one murmurs only close by');
  assert.equal(heard('zombie', 'pain', 2)[0], 0);
  const t = HollowTension.create(); t.voice('hound', 'attack', 2);
  assert.equal(t.voice('crawler', 'attack', 2), 0);
  assert.ok(t.voice('crawler', 'attack', 2, true) > 0, 'a chosen moment is always spoken');
});

test('a boss makes one entrance, and the rest step back in front of it', () => {
  const t = HollowTension.create(), boss = at(30, { id: 'm', level: BOSS }), pack = [boss, at(5, { id: 'z', level: SMALL })];
  assert.deepEqual(run(t, 20, pack).map(e => e.type), ['boss']);
  assert.equal(t.voice('zombie', 'moan', 5), 0);
  const alone = HollowTension.create(); alone.update(.1, { threats: [] });
  assert.ok(t.voice('lurker', 'spot', 5) < alone.voice('lurker', 'spot', 5));
});
