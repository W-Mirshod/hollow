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

test('both helicopters carry a gun, the gunship rockets too', () => {
  for (const k of ['scout', 'gunship']) {
    const G = V.KINDS[k].gun;
    assert.ok(G && G.damage > 0 && G.interval > 0 && G.mount.length === 3, k);
  }
  assert.ok(V.KINDS.gunship.rockets.count > 0);
  assert.equal(V.make({ id: 8, kind: 'gunship' }).rockets, V.KINDS.gunship.rockets.count);
  const p = V.pointAt({ x: 10, y: 5, z: 20, yaw: 0 }, [1, .5, -2]);
  assert.deepEqual([p.x, p.y, p.z], [11, 5.5, 18]);
});

test('a flying helicopter burns fuel, glides down when it is empty and cannot lift off again until it fills up', () => {
  const v = V.make({ id: 7, kind: 'scout', x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 80; i++) V.stepHeli(v, { pilot: true, lift: 1 }, .1);
  const full = V.KINDS.scout.fuel;
  assert.ok(v.fuel < full && v.y > 5);
  v.fuel = .05;
  for (let i = 0; i < 600 && v.y > 0; i++) V.stepHeli(v, { pilot: true, lift: 1 }, .1);
  assert.equal(v.fuel, 0); assert.equal(v.y, 0);
  for (let i = 0; i < 60; i++) V.stepHeli(v, { pilot: true, lift: 1 }, .1);
  assert.equal(v.y, 0, 'no fuel, no lift');
  // Away from the pump nothing goes in; beside it the tank fills and the rockets come back.
  assert.equal(V.refuel(v, 1), false);
  const pump = V.PUMPS[0], g = V.make({ id: 8, kind: 'gunship', x: pump.x - 3, z: pump.z, yaw: 0 });
  g.fuel = 0; g.rockets = 0;
  for (let i = 0; i < 40; i++) V.refuel(g, .5);
  assert.equal(g.fuel, V.KINDS.gunship.fuel);
  assert.equal(g.rockets, V.KINDS.gunship.rockets.count);
  g.y = 5; g.fuel = 1;
  assert.equal(V.refuel(g, 1), false, 'not while in the air');
});
