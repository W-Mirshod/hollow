'use strict';
// Co-op downed state, revive and carry (public/downed.js) and how game.js wires it in.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const D = require('../public/downed.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

test('a survivor goes down only in company, and the third fall on a floor kills', () => {
  const rec = D.create();
  assert.equal(D.canGoDown(rec, 0), false, 'nobody left standing: no one to lift you');
  assert.equal(D.canGoDown(rec, 1), true);
  assert.equal(D.goDown(rec, 'stalker'), D.RULES.bleed[0]);
  assert.equal(rec.down, true);
  assert.equal(D.canGoDown(rec, 1), false, 'already down');
  D.getUp(rec);
  assert.equal(D.goDown(rec), D.RULES.bleed[1], 'the second fall bleeds out sooner');
  assert.ok(D.RULES.bleed[1] < D.RULES.bleed[0]);
  assert.equal(D.lastChance(rec), true);
  D.getUp(rec);
  assert.equal(D.canGoDown(rec, 3), false, 'a third fall is fatal');
  D.heal(rec);
  assert.equal(D.canGoDown(rec, 1), true, 'a medical kit clears the count');
});

test('the bleed-out clock runs, drains faster under attack, and stops on safe ground', () => {
  const rec = D.create();
  D.goDown(rec);
  assert.equal(D.step(rec, 10, {}), null);
  assert.equal(rec.bleed, D.RULES.bleed[0] - 10);
  const before = rec.bleed;
  D.hit(rec, 20);
  assert.ok(Math.abs(rec.bleed - (before - 20 * D.RULES.hitBleed)) < 1e-9);
  const held = rec.bleed;
  for (let i = 0; i < 10; i++) assert.equal(D.step(rec, .5, { safe: true }), null);
  assert.equal(rec.bleed, held, 'no bleeding in a safe zone');
  assert.ok(D.safeShare(rec) > .5 && D.safeShare(rec) < 1);
  let r = null;
  for (let i = 0; i < 40 && !r; i++) r = D.step(rec, .1, { safe: true });
  assert.equal(r, 'up', 'steadied on safe ground');
  const rec2 = D.create();
  D.goDown(rec2);
  r = null;
  for (let t = 0; t < 120 && !r; t += 1) r = D.step(rec2, 1, {});
  assert.equal(r, 'dead');
  assert.equal(rec2.bleed, 0);
});

test('leaving safe ground loses the steadying faster than it was gained', () => {
  const rec = D.create();
  D.goDown(rec);
  D.step(rec, 4, { safe: true });
  D.step(rec, 1, {});
  assert.equal(rec.safe, 2);
});

test('the last survivor standing gone, a downed survivor dies at once unless safe', () => {
  const rec = D.create();
  D.goDown(rec);
  assert.equal(D.step(rec, .016, { alone: true, safe: true }), null);
  assert.equal(D.step(rec, .016, { alone: true }), 'dead');
});

test('who carries whom: the current carrier keeps them, else the lowest peer id', () => {
  assert.equal(D.chooseCarrier([], null), null);
  assert.equal(D.chooseCarrier(['p9', 'p2', 'p5'], null), 'p2');
  assert.equal(D.chooseCarrier(['p9', 'p2'], 'p9'), 'p9');
  assert.equal(D.chooseCarrier(['p2'], 'p9'), 'p2', 'a carrier who let go loses them');
  assert.equal(D.chooseCarrier([null, '', 7, 'p4'], null), 'p4');
});

test('reviving: held time adds, a hit on the reviver sets it back', () => {
  let p = D.reviveStep(0, 2, 0);
  assert.equal(p, 2);
  p = D.reviveStep(p, .1, 10);
  assert.ok(Math.abs(p - (2.1 - D.RULES.reviveKnock)) < 1e-9);
  assert.equal(D.reviveStep(.2, 0, 10), 0);
  assert.ok(D.RULES.reviveTime < 5, 'faster than bringing back the dead from a grave');
});

test('safe zones, the pickup-bed stretcher and the shoulder carry', () => {
  assert.equal(D.inSafeZone(0, 0, [{ x: 3, z: 4 }]), true);
  assert.equal(D.inSafeZone(0, 0, [{ x: 30, z: 4 }]), false);
  assert.equal(D.inSafeZone(0, 0, [{ x: 3, z: 4, r: 2 }]), false);
  assert.equal(D.safeVehicle('pickup'), true);
  assert.equal(D.safeVehicle('ambulance'), false, 'no ambulance any more');
  assert.equal(D.safeVehicle('scout'), false);
  assert.equal(D.stretcherSeat([[0, 0, 0], [1, 0, 0], [0, 0, 1]]), 2);
  assert.equal(D.stretcherSeat([[0, 0, 0]]), -1, 'no back seat on a one-seater');
  const s = D.shoulder({ x: 10, y: 0, z: 10, yaw: 0 });
  assert.ok(s.y > 1.2 && s.y < 1.5, 'at shoulder height');
  assert.ok(Math.hypot(s.x - 10, s.z - 10) < .4, 'on the carrier');
  assert.equal(D.clock(65.2), '1:06');
  assert.equal(D.clock(-3), '0:00');
});

test('every vehicle on The Eclipse with a back seat can take a downed survivor', () => {
  const V = require('../public/vehicles.js');
  const bed = V.KINDS.pickup;
  assert.ok(D.stretcherSeat(bed.seats) > 0, 'the pickup bed takes a stretcher');
  for (const k of D.RULES.safeVehicles) assert.ok(V.KINDS[k], `safe vehicle ${k} exists`);
  for (const k of V.ORDER) assert.ok(D.stretcherSeat(V.KINDS[k].seats) >= 1, k);
});

test('game.js: co-op deaths go through the downed state first', () => {
  const g = read('game.js');
  assert.match(g, /function caught\(m\)\{\s*if\(!localInDanger\(\)\)return;if\(NET\.inGame&&tryGoDown\(/, 'a creature\'s kill downs first');
  assert.match(g, /function coopLocalDone\(how\)\{[^]*?tryGoDown\(cause\|\|'hurt'\)\)return;/, 'level hazards and partner fire down first');
  assert.match(g, /function takeDamage\(damage\)\{\s*if\(downRec&&downRec\.down\)\{DWN\.hit\(downRec,damage\)/, 'blows while down drain the clock');
  assert.match(g, /DWN\.reviveStep\(NET\.rvT,0,damage\)/, 'a hit on the reviver knocks the revive back');
  assert.match(g, /if\(cause==='fall'\|\|cause==='buried'\)return false;/, 'a fall into the dark is final');
});

test('game.js: carrying and being down take the right things out of the survivor\'s hands', () => {
  const g = read('game.js');
  assert.match(g, /DOWN_BUSY=\['grenade','gkind','decoy','laser','melee','weapon','drop','jump','sprint'\]/);
  assert.match(g, /CARRY_BUSY=\[[^\]]*'fire'[^\]]*\]/, 'no shooting with a partner on the shoulder');
  assert.match(g, /!\(downRec&&downRec\.down&&weaponDefs\[weaponIndex\]\.id!=='pistol'\)/, 'sidearm only while down');
  assert.match(g, /laden\?DWN\.RULES\.carrySpeed/, 'a carrier is slowed');
  assert.match(g, /if\(downRec&&downRec\.down\)\{downedMove\(dt,ix,iz\);return;\}/, 'the downed crawl');
});

test('game.js: the wire carries down, carried-by, in-vehicle and carrying', () => {
  const g = read('game.js');
  assert.match(g, /pk\.dn=d\?\[Math\.ceil\(downRec\.bleed\)/);
  assert.match(g, /pk\.cb=d&&downRec\.carrier\|\|''/, 'cleared fields are sent cleared: presence merges');
  assert.match(g, /pk\.iv=d&&downRec\.vehicle\|\|0/);
  assert.match(g, /pk\.cr=carryPeer\|\|''/);
  assert.match(g, /readDown\(r,pr\)/);
  assert.match(g, /DWN\.chooseCarrier\(claims,downRec\.carrier\)/, 'the downed survivor decides who carries them');
});

test('downed.js loads before game.js and is syntax-checked', () => {
  const boot = read('boot.mjs');
  assert.ok(boot.indexOf("'downed.js'") > 0 && boot.indexOf("'downed.js'") < boot.indexOf("'game.js'"));
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'), /node scripts\/check\.mjs/);   // it finds every script by itself
});
