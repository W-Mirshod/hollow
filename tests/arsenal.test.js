'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('three');
const Arsenal = require('../public/arsenal.js');

const { FLARE, BOLTS, MELEE } = Arsenal;
function setup(extra = {}) {
  const scene = new THREE.Scene();
  return { scene, fx: Arsenal.create({ THREE, scene, ...extra }) };
}
function run(fx, seconds, viewer, dt = 1 / 60) {
  const seen = [];
  for (let t = 0; t < seconds - 1e-9; t += dt) for (const e of fx.update(dt, viewer)) seen.push({ ...e });
  return seen;
}

test('loads as a browser global and a CommonJS module, with frozen tuning', () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/arsenal.js'), 'utf8'), context);
  for (const api of [context.HollowArsenal, Arsenal]) {
    assert.ok(Object.isFrozen(api));
    for (const f of ['create', 'arc', 'meleePick', 'meleeDamage']) assert.equal(typeof api[f], 'function', f);
  }
  assert.ok(Object.isFrozen(FLARE) && Object.isFrozen(FLARE.ignite) && Object.isFrozen(BOLTS) && Object.isFrozen(MELEE));
  assert.throws(() => Arsenal.create({}), /THREE and a scene/);
});

test('a flare arcs from the muzzle, sagging in the middle, and arrives at the end of its flight', () => {
  const from = { x: 0, y: 1.5, z: 0 }, to = { x: 0, y: 1.5, z: -19 }, out = {};
  assert.equal(Arsenal.arc(from, to, 0, out), false);
  assert.deepEqual(out, { x: 0, y: 1.5, z: 0 });
  const half = 19 / FLARE.speed / 2;
  assert.equal(Arsenal.arc(from, to, half, out), false);
  assert.ok(Math.abs(out.z + 9.5) < 1e-9);
  assert.ok(out.y < 1.5 - .5 * FLARE.drop, 'it droops on the way');
  assert.equal(Arsenal.arc(from, to, 1, out), true);
  assert.deepEqual(out, to);
  // A point-blank shot lands at once; nonsense time is the start.
  assert.equal(Arsenal.arc(from, from, 0, out), true);
  Arsenal.arc(from, to, NaN, out);
  assert.deepEqual(out, from);
});

test('a burning flare lands, lights the nearest place red, lures on a pulse and goes out after its burn', () => {
  const { scene, fx } = setup();
  assert.ok(fx.root.parent === scene && fx.light.isPointLight && fx.light.intensity === 0, 'the one light is there, dark, from the start');
  const lightsBefore = [];
  scene.traverse(o => { if (o.isLight) lightsBefore.push(o); });
  fx.flare({ x: 0, y: 1.5, z: 0 }, { x: 0, y: .05, z: -10 });
  let events = run(fx, .2, { x: 0, y: 1.6, z: 0 });
  assert.equal(events.filter(e => e.type === 'land').length, 0, 'still in the air');
  events = run(fx, .2, { x: 0, y: 1.6, z: 0 });
  assert.deepEqual(events.filter(e => e.type === 'land').map(e => [e.x, e.z]), [[0, -10]]);
  assert.equal(events.filter(e => e.type === 'lure').length, 1, 'it lures the moment it lands');
  assert.ok(fx.light.intensity > 0 && Math.abs(fx.light.position.z + 10) < 1e-6, 'the light sits on the flare');
  events = run(fx, FLARE.pulse * 2 + .05, { x: 0, y: 1.6, z: 0 });
  assert.equal(events.filter(e => e.type === 'lure').length, 2, 'then once a pulse');
  events = run(fx, FLARE.burn, { x: 0, y: 1.6, z: 0 });
  assert.equal(events.filter(e => e.type === 'out').length, 1);
  assert.equal(fx.light.intensity, 0);
  assert.deepEqual(fx.snapshot().flares, []);
  const lightsAfter = [];
  scene.traverse(o => { if (o.isLight) lightsAfter.push(o); });
  assert.deepEqual(lightsAfter, lightsBefore, 'no light is ever added or removed');
  fx.dispose();
  assert.equal(fx.root.parent, null);
});

test('a flare in a creature sticks to it while it burns, then drops; the light follows the flare nearest the viewer', () => {
  const { fx } = setup();
  const body = { x: 2, y: 1.2, z: -6 };
  fx.flare({ x: 0, y: 1.5, z: 0 }, { x: 2, y: 1.2, z: -6 }, { follow: () => body });
  run(fx, .3, { x: 0, y: 1.6, z: 0 });
  body.x = 4; body.z = -8;
  run(fx, .1, { x: 0, y: 1.6, z: 0 });
  let [flare] = fx.snapshot().flares;
  assert.ok(flare.landed && flare.stuck && flare.x === 4 && flare.z === -8, 'carried along by the creature');
  run(fx, FLARE.ignite.every * FLARE.ignite.ticks + 1, { x: 0, y: 1.6, z: 0 });
  [flare] = fx.snapshot().flares;
  assert.ok(!flare.stuck && flare.y < .1, 'burnt out of it and lying on the floor');
  // A second flare far away does not take the light; one beside the viewer does.
  fx.flare({ x: 0, y: 1.5, z: 0 }, { x: 0, y: .05, z: -1 }, { remote: true });
  run(fx, .2, { x: 0, y: 1.6, z: 0 });
  assert.ok(Math.abs(fx.light.position.z + 1) < 1e-6);
  assert.ok(fx.snapshot().flares.some(f => f.remote));
  // Low quality keeps the glow but drops the light.
  fx.setQuality('low');
  run(fx, .1, { x: 0, y: 1.6, z: 0 });
  assert.equal(fx.light.intensity, 0);
});

test('at most FLARE.max flares burn: the oldest goes out first', () => {
  const { fx } = setup();
  for (let i = 0; i < FLARE.max + 2; i++) { fx.flare({ x: 0, y: 1.5, z: 0 }, { x: i, y: .05, z: -2 }); run(fx, .2); }
  const xs = fx.snapshot().flares.map(f => Math.round(f.x)).sort((a, b) => a - b);
  assert.deepEqual(xs, Array.from({ length: FLARE.max }, (_, i) => i + 2));
  fx.clear();
  assert.deepEqual(fx.snapshot(), { flares: [], bolts: [], light: 0 });
});

test('bolts lie where they stopped and are picked up by walking over them', () => {
  const { fx } = setup();
  fx.bolt({ x: 1, y: .02, z: 1 }, { x: 0, y: 0, z: -1 });
  fx.bolt({ x: 1.4, y: 1.3, z: 1 }, { x: 0, y: .1, z: -1 });
  fx.bolt({ x: 9, y: .02, z: 9 }, { x: 1, y: 0, z: 0 });
  assert.equal(fx.snapshot().bolts.length, 3);
  assert.equal(fx.pickupBolts(1.2, 1.4), 2, 'both near bolts, the lying one and the one in the wall');
  assert.equal(fx.pickupBolts(1.2, 1.4), 0);
  assert.equal(fx.pickupBolts(9, 9 + BOLTS.reach + .1), 0, 'out of reach');
  assert.equal(fx.pickupBolts(9, 9.5), 1);
  for (let i = 0; i < BOLTS.max + 3; i++) fx.bolt({ x: i * 3, y: .02, z: 0 });
  const left = fx.snapshot().bolts.map(b => b.x / 3).sort((a, b) => a - b);
  assert.deepEqual(left, Array.from({ length: BOLTS.max }, (_, i) => i + 3), 'the oldest bolts are lost first');
});

test('the bash reaches the nearest body in front within range, and finishes a sleeping one', () => {
  const origin = { x: 0, z: 0 }, ahead = { x: 0, z: -1 };
  const bodies = [
    { x: 0, z: -1.6, radius: .34 },
    { x: 0, z: -1.2, radius: .34, dead: true },
    { x: 1.4, z: -.4, radius: .34 },
    { x: 0, z: 1.2, radius: .34 },
    { x: 0, z: -3, radius: .34 }
  ];
  assert.equal(Arsenal.meleePick(origin, ahead, bodies), 0, 'the live one ahead, past the dead one');
  assert.equal(Arsenal.meleePick(origin, { x: 1, z: 0 }, bodies), 2);
  assert.equal(Arsenal.meleePick(origin, { x: 0, z: 1 }, bodies), 3);
  assert.equal(Arsenal.meleePick(origin, { x: -1, z: 0 }, bodies), -1, 'nothing to the left');
  assert.equal(Arsenal.meleePick(origin, ahead, [{ x: 0, z: -3, radius: .34 }]), -1, 'out of reach');
  assert.equal(Arsenal.meleePick(origin, { x: -1, z: 0 }, [{ x: .3, z: .1, radius: .34 }]), 0, 'pressed up against it, any facing reaches');
  assert.equal(Arsenal.meleePick(origin, { x: 0, z: 0 }, bodies), -1);
  assert.equal(Arsenal.meleePick(origin, ahead, null), -1);
  assert.equal(Arsenal.meleeDamage({ dormant: false, hp: 7 }), MELEE.damage);
  assert.ok(Arsenal.meleeDamage({ dormant: true, hp: 28 }) >= 28, 'even a sleeping Warden');
  assert.equal(Arsenal.meleeDamage({ dormant: true, boss: true, hp: 200 }), MELEE.damage, 'never a boss');
  assert.equal(Arsenal.meleeDamage(null), 0);
});
