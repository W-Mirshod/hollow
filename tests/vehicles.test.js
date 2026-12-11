'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const V = require('../public/vehicles');
const rules = require('../public/systems');

test('there are cars and helicopters, each parked once on The Eclipse', () => {
  const types = V.ORDER.map(k => V.KINDS[k].type);
  assert.ok(types.filter(t => t === 'car').length >= 4);
  assert.ok(types.filter(t => t === 'heli').length >= 2);
  const ids = new Set();
  for (const p of V.PARKED) {
    assert.ok(V.KINDS[p.kind], p.kind);
    assert.ok(!ids.has(p.id)); ids.add(p.id);
    for (const n of [p.x, p.z, p.yaw]) assert.ok(Number.isFinite(n));
  }
  for (const k of V.ORDER) assert.ok(V.PARKED.some(p => p.kind === k), `${k} is parked`);
});

test('the armoury holds only the heavy guns and the crates hold known grenades', () => {
  const O = require('../public/ordnance');
  assert.deepEqual(V.ARMORY.map(a => a.gun).sort(), [...rules.HEAVY_WEAPONS].sort());
  for (const c of V.CRATES) for (const k of c.kinds) assert.ok(O.GRENADES[k], k);
});

test('a car speeds up, turns right on right steer and stops with the handbrake', () => {
  const v = V.make({ id: 1, kind: 'jeep', x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 60; i++) V.stepCar(v, { throttle: 1 }, 1 / 30);
  assert.ok(v.speed > 5, `speed ${v.speed}`);
  assert.ok(v.z < -3, 'forward is -z at yaw 0');
  const yaw = v.yaw;
  for (let i = 0; i < 20; i++) V.stepCar(v, { throttle: 1, steer: 1 }, 1 / 30);
  assert.ok(v.yaw < yaw, 'right steer lowers yaw');
  for (let i = 0; i < 120; i++) V.stepCar(v, { brake: true }, 1 / 30);
  assert.equal(v.speed, 0);
  assert.ok(v.speed <= V.KINDS.jeep.top);
});

test('a car out of fuel does not drive, and a wall stops it', () => {
  const v = V.make({ id: 1, kind: 'hearse', x: 0, z: 0, yaw: 0 }); v.fuel = 0;
  V.stepCar(v, { throttle: 1 }, .1);
  assert.equal(v.speed, 0);
  const w = V.make({ id: 2, kind: 'pickup', x: 0, z: 0, yaw: 0 });
  const wall = p => { if (p.z < -4) p.z = -4; };
  let lost = 0;
  for (let i = 0; i < 90; i++) lost = Math.max(lost, V.stepCar(w, { throttle: 1 }, 1 / 30, wall));
  assert.ok(w.z >= -4 - V.KINDS.pickup.length, `z ${w.z}`);
  assert.ok(lost > 0);
});

test('a helicopter spools up before it lifts, climbs, and settles down without a pilot', () => {
  const v = V.make({ id: 7, kind: 'scout', x: 0, z: 0, yaw: 0 });
  V.stepHeli(v, { pilot: true, lift: 1 }, .1);
  assert.equal(v.y, 0, 'no lift on a cold rotor');
  for (let i = 0; i < 80; i++) V.stepHeli(v, { pilot: true, lift: 1 }, .1);
  assert.ok(v.y > 5, `y ${v.y}`);
  assert.ok(v.y <= V.MAX_ALT);
  for (let i = 0; i < 60; i++) V.stepHeli(v, { pilot: true, forward: 1 }, .1);
  assert.ok(v.z < -10, 'flies forward');
  for (let i = 0; i < 400; i++) V.stepHeli(v, { pilot: false }, .1);
  assert.equal(v.y, 0);
});

test('seats sit inside the body and the bumper is in front of a car', () => {
  const v = V.make({ id: 3, kind: 'ambulance', x: 10, z: 20, yaw: 0 });
  const s = V.seatAt(v, 0), L = V.KINDS.ambulance.length;
  assert.ok(Math.hypot(s.x - 10, s.z - 20) < L);
  const b = V.bumperAt(v);
  assert.ok(b.z < 20, 'front is -z at yaw 0');
});
