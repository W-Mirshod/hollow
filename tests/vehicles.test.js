'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const V = require('../public/vehicles');
const rules = require('../public/systems');

test('one car kind, the open-bed pickup, and the two helicopters, each parked on The Eclipse', () => {
  assert.deepEqual([...V.ORDER], ['pickup', 'scout', 'gunship']);
  assert.deepEqual(V.ORDER.filter(k => V.KINDS[k].type === 'car'), ['pickup']);
  assert.deepEqual(V.ORDER.filter(k => V.KINDS[k].type === 'heli'), ['scout', 'gunship']);
  assert.equal(V.KINDS.ambulance, undefined, 'the ambulance is gone');
  assert.ok(V.PARKED.filter(p => p.kind === 'pickup').length >= 4, 'enough pickups for a squad each');
  // Two of its four seats are in the open bed, behind the cab, out in the air.
  assert.ok(V.KINDS.pickup.seats.slice(2).every(s => s[2] > 1), 'bed seats behind the cab');
  // Bed riders kneel up: seat height plus eye clears the cab roof.
  const P = V.KINDS.pickup;
  assert.equal(P.eyes.length, P.seats.length);
  for (const i of [2, 3]) assert.ok(P.seats[i][1] + P.eyes[i] > P.height + .3, `bed seat ${i} eye over the cab`);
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
  const v = V.make({ id: 1, kind: 'pickup', x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 60; i++) V.stepCar(v, { throttle: 1 }, 1 / 30);
  assert.ok(v.speed > 5, `speed ${v.speed}`);
  assert.ok(v.z < -3, 'forward is -z at yaw 0');
  const yaw = v.yaw;
  for (let i = 0; i < 20; i++) V.stepCar(v, { throttle: 1, steer: 1 }, 1 / 30);
  assert.ok(v.yaw < yaw, 'right steer lowers yaw');
  for (let i = 0; i < 120; i++) V.stepCar(v, { brake: true }, 1 / 30);
  assert.equal(v.speed, 0);
  assert.ok(v.speed <= V.KINDS.pickup.top);
});

test('a car out of fuel does not drive, and a wall stops it', () => {
  const v = V.make({ id: 1, kind: 'pickup', x: 0, z: 0, yaw: 0 }); v.fuel = 0;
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

test('seats sit inside the body', () => {
  const v = V.make({ id: 3, kind: 'pickup', x: 10, z: 20, yaw: 0 });
  const s = V.seatAt(v, 0), L = V.KINDS.pickup.length;
  assert.ok(Math.hypot(s.x - 10, s.z - 20) < L);
});

test('a car runs over what its body reaches, not what stands beside it or falls behind', () => {
  const v = V.make({ id: 3, kind: 'pickup', x: 10, z: 20, yaw: 0 }), r = .4; v.speed = 10;
  assert.equal(V.touches(v, 10.4, 17.2, r), 1, 'at the bumper, to the right');
  assert.equal(V.touches(v, 9.6, 19.5, r), -1, 'under it, to the left');
  assert.equal(V.touches(v, 10, 16.5, r), 0, 'still ahead'); assert.equal(V.touches(v, 11.6, 19, r), 0, 'beside the door');
  assert.equal(V.touches(v, 10, 22.4, r), 0, 'at the tailgate while it drives off');
  v.speed = -5; assert.notEqual(V.touches(v, 10, 22.4, r), 0, 'at the tailgate while it backs up');
  v.speed = 10; v.yaw = Math.PI / 2; assert.notEqual(V.touches(v, 7.4, 20, r), 0, 'turned, the front is -x');
  const h = V.make({ id: 7, kind: 'scout', x: 0, z: 0 }); assert.notEqual(V.touches(h, 1, 1, r), 0); assert.equal(V.touches(h, 4, 0, r), 0);
});

test('a moving car kills every ordinary monster on every level at once, and only hurts the bosses', () => {
  const E = require('../public/eclipse').KINDS || {};
  for (const hp of [1.6, 3.4, 4.5, 7, 10]) {
    const k = V.ram(6, { hp }); assert.ok(k.kills && k.damage >= hp * 2, `${hp}`); assert.ok(k.speed > 5, 'it drives on');
  }
  for (const [name, K] of Object.entries(E)) assert.equal(V.ram(12, { hp: K.hp, boss: K.boss }).kills, !K.boss, name);
  for (const foe of [{ hp: 100, boss: true }, { hp: 170 }, { hp: 60 }, { hp: 70 }]) {
    const k = V.ram(V.KINDS.pickup.top, foe);
    assert.ok(!k.kills && k.damage > 10 && k.damage < foe.hp / 2, 'hurt, not killed');
    assert.ok(k.damage <= 30, 'a guest may report at most 30 at once'); assert.ok(k.speed < 0, 'thrown back');
    assert.ok(k.hull < V.KINDS.pickup.hp / 3, 'the car takes several of these');
  }
  assert.equal(V.ram(2, { hp: 4 }), null, 'a car that barely rolls hurts nobody');
  assert.ok(V.ram(V.KINDS.pickup.top, { hp: 7 }).hull * 60 < V.KINDS.pickup.hp, 'sixty heavy ones do not wreck it');
});

test('the driver has a one-handed gun from the first minute, and only guns that exist count', () => {
  for (const id of rules.ONE_HANDED) assert.ok(rules.WEAPONS.some(w => w.id === id), id);
  assert.ok(rules.STARTING_WEAPONS.some(id => rules.ONE_HANDED.includes(id)));
  for (const id of ['rifle', 'shotgun', 'marksman', 'lmg', ...rules.HEAVY_WEAPONS]) assert.ok(!rules.ONE_HANDED.includes(id), id);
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

test('every car and helicopter carries two to four, the wheel first; seats sit inside the body and apart', () => {
  for (const k of V.ORDER) {
    const K = V.KINDS[k], n = V.seatCount(k);
    assert.ok(n >= 2 && n <= 4, `${k}: ${n} seats`);
    const v = V.make({ id: 1, kind: k, x: 0, z: 0, yaw: .7 });
    const at = K.seats.map((_, i) => V.seatAt(v, i));
    for (const s of at) {
      // In the vehicle's own frame, within its length and width.
      const lx = s.x * Math.cos(.7) - s.z * Math.sin(.7), lz = s.x * Math.sin(.7) + s.z * Math.cos(.7);
      assert.ok(Math.abs(lx) <= K.width / 2 && Math.abs(lz) <= K.length / 2, `${k} seat inside`);
    }
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++)
      assert.ok(Math.hypot(at[i].x - at[j].x, at[i].z - at[j].z) > .6, `${k} seats ${i} and ${j} apart`);
  }
  // Most of them take a full squad of four.
  assert.ok(V.ORDER.every(k => V.seatCount(k) === 4));
  assert.equal(V.seatCount('nope'), 0);
});

test('pickSeat takes the wheel when free, else the first free seat, and -1 when full', () => {
  assert.equal(V.pickSeat('pickup', []), 0);
  assert.equal(V.pickSeat('pickup', new Set([0])), 1);
  assert.equal(V.pickSeat('pickup', [0, 1, 3]), 2);
  assert.equal(V.pickSeat('pickup', new Set([0, 1, 2, 3])), -1);
  assert.equal(V.pickSeat('ambulance', []), -1, 'gone kinds have no seats');
  assert.equal(V.pickSeat('scout', null), 0);
});

test('nextSeat goes round the free seats and stays put when the rest are taken', () => {
  assert.equal(V.nextSeat('gunship', [], 0), 1);
  assert.equal(V.nextSeat('gunship', [1, 2], 0), 3);
  assert.equal(V.nextSeat('gunship', [0], 3), 1);
  assert.equal(V.nextSeat('gunship', new Set([0, 1, 3]), 2), 2);
  assert.equal(V.nextSeat('pickup', [2], 3), 0);
});

test("a partner's vehicle runs ahead of its last report at the speed it was going, so riders move smoothly", () => {
  const THREE = require('three');
  const scene = new THREE.Scene(), fleet = V.create({ THREE, scene, quality: 'low' });
  fleet.spawn([{ id: 1, kind: 'pickup', x: 0, z: 0, yaw: 0 }]);
  const v = fleet.get(1), world = { resolve() {}, blocks: () => false };
  // Reports ten times a second of a pickup doing 20 m/s toward -z.
  let z = 0;
  for (let i = 0; i < 10; i++) {
    fleet.apply(1, { x: 0, y: 0, z, yaw: 0, speed: 20 }, 'peer');
    for (let f = 0; f < 6; f++) fleet.update(1 / 60, { world });
    z -= 2;
  }
  // Between reports it keeps moving: never more than a couple of metres from the true track, and still going.
  const before = v.z;
  for (let f = 0; f < 6; f++) fleet.update(1 / 60, { world });
  assert.ok(v.z < before - .5, 'keeps rolling between reports');
  assert.ok(Math.abs(v.z - (z + 2 - 2)) < 2.5, `near the true track (${v.z} vs ${z})`);
  fleet.dispose();
});
