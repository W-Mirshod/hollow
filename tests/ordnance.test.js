'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const O = require('../public/ordnance');

test('six grenade kinds, including one that only helps', () => {
  assert.deepEqual([...O.ORDER].sort(), ['fire', 'flash', 'frag', 'holy', 'smoke', 'sticky']);
  for (const k of O.ORDER) assert.ok(O.GRENADES[k].radius > 0, k);
  assert.ok(O.SHOTS.rocket.damage > O.SHOTS.shell.damage);
});

test('blast falloff is whole in the middle, smaller at the edge and none past it', () => {
  assert.equal(O.falloff(0, 6), 1);
  assert.equal(O.falloff(2, 6), 1);
  assert.ok(Math.abs(O.falloff(6, 6) - .25) < 1e-9);
  assert.equal(O.falloff(6.1, 6), 0);
  assert.equal(O.falloff(1, 0), 0);
  assert.equal(O.falloff(NaN, 6), 0);
});

test('a thrown grenade arcs, lands, bounces and comes to rest on the ground', () => {
  const b = Object.assign(O.launch({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }), { g: O.THROW.gravity });
  assert.ok(b.vy > 0 && b.vz < 0);
  let hit = false;
  for (let i = 0; i < 400 && !b.rest; i++) hit = O.step(b, 1 / 30) === 'hit' || hit;
  assert.ok(hit); assert.ok(b.rest);
  assert.ok(b.y >= 0 && b.y < .2);
  assert.ok(b.z < -5, `travelled ${b.z}`);
});

test('a wall turns a grenade back', () => {
  const b = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: -15, g: 0 };
  O.step(b, .5, (x, y, z) => z < -2);
  assert.ok(b.vz > 0);
  assert.ok(b.z >= -2.1);
});
