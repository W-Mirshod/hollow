'use strict';
// The Congregation, The Eclipse's boss, by the level's place in the run (public/eclipse.js, BOSS and bossMind).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../public/eclipse.js'), D = require('../public/difficulty.js');
const { stage } = require('./helpers/eclipse-stage.js');
let dice = 1; test.beforeEach(() => { dice = 48271; }); Math.random = () => (dice = dice * 48271 % 2147483647) / 2147483647;   // the same run every time
const DT = 1 / 20, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// The level at the moment of the third wave, nobody else about. until(done): steps until it is so, at most `most` seconds.
async function third(tier, more = {}) {
  const it = await stage({ seed: 7, tier, ...more }), me = { x: 0, y: 0, z: 40, yaw: 0 };
  it.me = me; it.level.activate(); it.step(DT, [me]); it.level.skip(E.RITUAL); it.step(DT, [me]); it.level.skip(E.WAVES[2]); it.level.clearEnemies();
  it.boss = () => [...it.level.enemies()].find(e => e.K.boss); it.others = () => it.alive().filter(e => !e.K.boss);
  it.until = (done, most = 60, each) => { for (let t = 0; t < most; t += DT) { it.step(DT, [me]); each?.(t); if (done()) return t; } return Infinity; };
  return it;
}
const TIERS = D.TIERS.map(t => [t.place, t]);

test('the Congregation has the health and the blow of the level’s place, and more health for a group', async () => {
  for (const [place, tier] of TIERS) for (const players of [1, 3]) {
    const it = await third(tier, { players }); it.until(() => it.boss(), 20); const e = it.boss();
    assert.equal(e.maxHp, Math.round(tier.boss.hp * (1 + .4 * (players - 1))), 'place ' + place);
    assert.ok(Math.abs(e.stats.damage * D.hurt(tier, players) - tier.boss.blow) < 1e-9 && tier.boss.blow < 100, 'one blow never kills a healthy survivor');
  }
});

test('without a difficulty it is the one it was: 100 health, 45 a blow, no turns', async () => {
  const it = await third(null), states = new Set(); it.step(DT, [it.me]); const e = it.boss();
  assert.deepEqual([e.hp, e.maxHp, e.stats.damage], [100, 100, 45]);
  it.until(() => e.state === 'walk', 10); it.level.hit(e, 80, null); assert.equal(e.hp, 20);
  for (const o of it.others()) o.dead = true;
  let raised = 0, struck = null; it.until(() => false, 40, () => { states.add(e.state); if (e.state === 'attack') raised = e.t; if (e.attackN && struck === null) struck = raised; });
  assert.deepEqual([...states].sort(), ['attack', 'walk']); assert.ok(Math.abs(struck - 1) < .11, 'it lands after a second');
});

test('every blow is seen coming, and whoever runs gets away, a Blood Moon up or not', async () => {
  for (const [place, tier] of TIERS) for (const moon of [1, 1.3]) {
    assert.ok(E.BOSS.windup * tier.react >= .6, 'place ' + place);
    const it = await third(tier), me = it.me, pace = { pace: tier.speed * moon }; it.until(() => it.boss(), 20); const e = it.boss();
    const step = () => { it.step(DT, [me], pace); for (const o of it.others()) { o.dead = true; } };
    for (let t = 0; t < 60 && e.state !== 'attack'; t += DT) step(); assert.equal(e.state, 'attack', 'it reaches one who stands');
    const blows = it.hurts.length, first = gap(e.pos, me);
    // Half a second to notice it, then away at a run (6.8 m/s).
    const ux = (me.x - e.pos.x) / first, uz = (me.z - e.pos.z) / first;
    for (let t = 0; t < 4; t += DT) { if (t > .5) { me.x += ux * 6.8 * DT; me.z += uz * 6.8 * DT; } step(); }
    assert.equal(it.hurts.length, blows, 'place ' + place); assert.ok(gap(e.pos, me) > first + 2, 'place ' + place);
  }
});

test('at half its health it roars, goes under, and breaks out near its prey, never at their feet', async () => {
  for (const [place, tier] of TIERS) {
    const it = await third(tier), me = it.me; it.until(() => it.boss(), 20); const e = it.boss(); it.until(() => e.state !== 'rise', 10);
    it.level.hit(e, e.maxHp * .49, null); it.step(DT, [me]); assert.notEqual(e.state, 'roar');
    it.level.hit(e, e.maxHp * .02, null); it.step(DT, [me]); assert.equal(e.state, 'roar');
    assert.ok(it.heard.some(v => v.cue === 'howl' && v.type === 'colossus'));
    // While it roars most of a round is lost in it.
    const before = e.hp; it.level.hit(e, 4, null); assert.ok(Math.abs(before - e.hp - 4 * E.BOSS.guard) < 1e-9);
    it.until(() => e.state === 'under', 5); it.until(() => e.state === 'rise', 5); const hp = e.hp;
    // Under the ground nothing reaches it, and no ray meets it.
    assert.equal(it.level.hit(e, 50, null), false); it.level.laser(e.pos.x, e.pos.z, 5); assert.equal(e.hp, hp);
    const eye = { x: e.pos.x, y: 1.6, z: e.pos.z + 10 }; assert.notEqual(it.level.trace(eye, { x: 0, y: 0, z: -1 }, 40)?.e, e);
    const from = gap(e.pos, me), t = it.until(() => e.t >= 0, 20); assert.ok(Math.abs(t - E.BOSS.rest * tier.rests) < .2, `place ${place}: ${t} s under the ground`);
    assert.ok(gap(e.pos, me) >= 14 && gap(e.pos, me) < 45, `place ${place}: ${gap(e.pos, me)} m away, was ${from}`);
    it.until(() => e.state !== 'rise', 10); assert.equal(e.state, 'walk'); assert.equal(e.turns, 1);
    // A second time only on the hardest level.
    it.level.hit(e, e.maxHp * .27, null); it.step(DT, [me]); assert.equal(e.state === 'roar', tier.tricks >= 3, 'place ' + place);
  }
});

test('as the first boss it comes alone; later it calls a group, never more than the map may hold', async () => {
  for (const [place, tier] of TIERS) for (const low of [false, true]) {
    const it = await third(tier, { low }), cap = E.caps(3, 1, low, tier).ground; it.until(() => it.boss(), 20); const e = it.boss(); it.until(() => e.state !== 'rise', 10);
    if (!tier.tricks) assert.equal(it.others().length, 0);
    for (const o of it.others()) o.dead = true;
    it.level.hit(e, e.maxHp * .5, null); it.until(() => e.called, 5); const before = new Set(it.level.enemies()); let most = 0;
    it.until(() => tier.tricks ? it.others().some(o => !before.has(o) && !o.K.fly) : e.state === 'under', 5, () => { most = Math.max(most, it.alive().filter(o => !o.K.fly).length); });
    const came = it.others().filter(o => !before.has(o) && !o.K.fly);
    if (!tier.tricks) { it.until(() => e.t > 0 && e.state === 'walk', 30); assert.equal(it.others().length, 0, 'alone'); assert.ok(!it.said.some(s => /CALLS/.test(s.title))); continue; }
    // (on a phone some wait until there is room)
    assert.ok(low ? came.length >= 1 && came.length <= tier.group : came.length === tier.group, `place ${place}: ${came.length} came`); assert.ok(most <= cap);
    for (const o of came) assert.ok(gap(o.pos, it.me) > 8);
    assert.ok(it.said.some(s => /CALLS/.test(s.title)));
  }
});

test('on the first level it waits until the last few are down, but not for ever', async () => {
  const it = await stage({ seed: 7, tier: D.TIERS[0] }), me = { x: 0, y: 0, z: 40, yaw: 0 }; it.level.activate(); it.step(DT, [me]); it.level.skip(E.RITUAL); it.step(DT, [me]); it.level.skip(E.WAVES[2]);
  assert.ok(it.alive().length > 2); it.step(DT, [me]); const boss = () => it.alive().some(e => e.K.boss); assert.equal(boss(), false);
  let t = 0; for (; t < 30 && !boss(); t += DT) it.step(DT, [me]); assert.ok(t > 10 && t < 16, t + ' s');
});

test('outrun, it goes under and comes out nearer', async () => {
  const it = await third(D.TIERS[0]), me = it.me; it.until(() => it.boss(), 20); const e = it.boss(); it.until(() => e.state !== 'rise', 10);
  me.x += 200; it.step(DT, [me]); assert.equal(e.state, 'under'); it.until(() => e.state === 'walk', 30); assert.ok(gap(e.pos, me) < 45); assert.equal(e.turns, 0);
});

test('a guest is shown the same: it hears the roar, sees it go under and come up; a new host does not make it roar again', async () => {
  const tier = D.TIERS[3], host = await third(tier), guest = await stage({ seed: 7, tier }), at = { x: 4, y: 0, z: 44, yaw: 0 }, seen = [];
  const both = () => { host.step(DT, [host.me]); guest.level.apply(JSON.parse(JSON.stringify(host.level.frame()))); guest.step(DT, [at], { authoritative: false }); };
  for (let t = 0; t < 20 && !host.boss(); t += DT) both(); both();
  const e = host.boss(), its = () => [...guest.level.enemies()].find(o => o.K.boss);
  assert.ok(guest.said.some(s => s.title === 'THE CONGREGATION')); assert.equal(its().maxHp, e.maxHp);
  for (let t = 0; t < 10 && e.state === 'rise'; t += DT) both(); host.level.hit(e, e.maxHp * .5, null);
  for (let t = 0; t < 30 && !(e.state === 'walk' && e.turns); t += DT) { both(); const s = its().state + (its().t < 0 ? ' deep' : ''); if (seen.at(-1) !== s) seen.push(s); assert.ok(Math.abs(its().t - e.t) < .3 || its().state !== e.state); }
  assert.deepEqual(seen.filter(s => s !== 'attack'), ['roar', 'under', 'rise deep', 'rise', 'walk']);
  assert.ok(guest.heard.some(v => v.cue === 'howl' && v.type === 'colossus')); assert.ok(guest.said.some(s => /CALLS/.test(s.title)));
  guest.level.adopt(); for (let t = 0; t < 2; t += DT) { guest.step(DT, [at]); assert.notEqual(its().state, 'roar'); }
});
