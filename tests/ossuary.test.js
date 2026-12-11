'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const O = require('../public/ossuary.js');
const THREE = require('three');

const cell = v => Math.floor(v / O.CELL);
const steps = (g, from, to) => O.field(g, cell(to.x), cell(to.z))[cell(from.z) * O.N + cell(from.x)];

test('from the stair, every relic and the gate can be reached, and the way up opens with the gate', () => {
  const g = O.grid();
  for (const r of O.RELICS) assert.ok(steps(g, O.START, r) > 0, `relic ${r.id} cut off`);
  const gateFront = { x: O.GATE.x, z: O.GATE.z + O.CELL * 1.5 };
  assert.ok(steps(g, O.START, gateFront) > 0);
  const exit = { x: O.GATE.x, z: O.GATE.z - O.CELL };
  assert.equal(steps(g, O.START, exit), -1, 'the way north is open before the gate');
  g[O.GATE.cz][O.GATE.cx] = 0;
  assert.ok(steps(g, O.START, exit) > 0, 'the open gate does not lead north');
  // Every open cell but the garden stair behind the gate is part of one catacomb.
  const f = O.field(O.grid(), cell(O.START.x), cell(O.START.z));
  let cut = 0;
  for (let z = 0; z < O.N; z++) for (let x = 0; x < O.N; x++) if (!O.solid(O.MAP, x, z) && f[z * O.N + x] < 0) cut++;
  assert.equal(cut, 1);
});

test('the edges the game uses for its lobby and east exit stay solid rock', () => {
  for (let z = 0; z < O.N; z++) { assert.equal(O.MAP[z][0], 1); assert.equal(O.MAP[z][O.N - 1], 1); }
  for (const p of [O.START, O.BACK_ENTRY, ...O.CHOIR, ...O.NICHES, ...O.CANDLES, ...O.HANGING, ...O.RELICS])
    assert.ok(!O.solid(O.MAP, cell(p.x), cell(p.z)), `inside rock at ${p.x}, ${p.z}`);
});

test('walls push a survivor out and stop bullets; the floor and the vault bound them', () => {
  const g = O.grid();
  const p = O.resolve(g, { x: O.START.x + 2.8, z: O.START.z }, .32);   // the landing's east wall is at x 63
  assert.ok(p.x <= 63 - .32 + 1e-6);
  assert.ok(O.blocks(g, 1, 1.2, 1));
  assert.ok(!O.blocks(g, O.START.x, 1.2, O.START.z));
  assert.ok(O.blocks(g, O.START.x, O.H + .1, O.START.z));
  assert.ok(O.blocks(g, O.START.x, -.1, O.START.z));
  const body = [{ x: O.START.x, z: O.START.z, r: .4, h: 2 }];
  assert.ok(O.blocks(g, O.START.x + .2, 1, O.START.z, body));
  assert.ok(!O.blocks(g, O.START.x + .2, 2.5, O.START.z, body));
});

test('the Still are seen in the light, close by, and never through rock or in the dark', () => {
  const g = O.grid(), me = { x: O.START.x, z: O.START.z, yaw: 0, torch: true };   // yaw 0 looks north (-z)
  assert.ok(O.observed(g, { x: me.x, z: me.z - 10 }, [me], null, false));
  assert.ok(!O.observed(g, { x: me.x, z: me.z + 3 }, [me], null, false), 'seen behind');
  assert.ok(O.observed(g, { x: me.x, z: me.z + 1.5 }, [me], null, false), 'not felt at arm’s length');
  assert.ok(!O.observed(g, { x: me.x, z: me.z - 10 }, [me], null, true), 'seen in the guttered dark');
  assert.ok(!O.observed(g, { x: me.x, z: me.z - 10 }, [{ ...me, torch: false }], null, false), 'seen in the dark without a torch');
  assert.ok(O.observed(g, { x: me.x, z: me.z - 10 }, [{ ...me, torch: false }], () => true, false), 'a candle does not show it');
  assert.ok(!O.observed(g, { x: me.x + 12, z: me.z - 2 }, [me], null, false), 'seen out of the corner of the eye');
  assert.ok(!O.observed(g, { x: 7.5, z: 31.5 }, [me], null, false), 'seen through rock');
  assert.ok(!O.observed(g, { x: me.x, z: me.z - 10 }, [{ ...me, hidden: true }], null, false));
});

test('noise: running carries, crouching hardly, the water doubles it', () => {
  const t = { x: O.START.x, z: O.START.z, moving: true };
  assert.equal(O.noiseOf({ ...t, moving: false }), 0);
  assert.equal(O.noiseOf({ ...t, running: true }), O.NOISE.run);
  assert.equal(O.noiseOf({ ...t, crouching: true }), O.NOISE.crouch);
  assert.equal(O.noiseOf({ ...t, x: 15, z: 40 }), O.NOISE.walk * O.NOISE.water);
  assert.ok(O.inWater(15, 40) && !O.inWater(O.START.x, O.START.z));
});

test('the stair back and the gate on are found where they should be', () => {
  assert.equal(O.leaving({ x: O.START.x, z: 97 }, false), 'back');
  assert.equal(O.leaving({ x: O.START.x, z: 4 }, false), null);
  assert.equal(O.leaving({ x: O.START.x, z: 4 }, true), 'forward');
  assert.equal(O.leaving(O.START, true), null);
  assert.equal(O.leaving(O.BACK_ENTRY, true), null);
  for (const r of O.RELICS) assert.ok(O.canTake(r, { x: r.x + 1, z: r.z }));
  assert.ok(O.atGate({ x: O.GATE.x, z: 10.5 }) && !O.atGate(O.START));
});

// A canvas that draws nothing, for the textures.
function fakeCanvas(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const ctx = new Proxy({ getImageData: () => ({ data }), createImageData: () => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) },
  { get: (o, k) => k in o ? o[k] : () => {}, set: () => true });
  return { width: w, height: h, getContext: () => ctx };
}
function world(extra = {}) {
  const scene = new THREE.Scene(), hurt = [], banners = [], grid = [];
  const env = { THREE, scene, canvas: fakeCanvas, quality: () => 'low', local: () => ({ x: O.START.x, z: O.START.z, yaw: 0 }),
    hurt: (e, d) => hurt.push([e.type, d]), banner: t => banners.push(t), msg() {}, gridChanged: () => grid.push(1), ...extra };
  return { w: O.create(env), scene, hurt, banners, grid };
}
const me = (x = O.START.x, z = O.START.z, o = {}) => ({ id: 'me', local: true, x, z, yaw: 0, torch: true, moving: false, shots: 0, ...o });

test('the level builds, shows and steps on the game’s scene', () => {
  const { w, scene } = world();
  const g = w.build(7);
  assert.equal(g[O.GATE.cz][O.GATE.cx], 1);
  w.show();
  assert.ok(scene.children.length === 1 && w.shown);
  const s = w.status();
  assert.equal(s.relics, 0); assert.equal(s.gate, 0); assert.equal(s.stills, 5); assert.equal(s.listener, 'roam');
  for (let i = 0; i < 200; i++) w.update(.05, { targets: [me()], local: me(), authoritative: true, players: 1 });
  w.hide();
  assert.equal(scene.children.length, 0);
});

test('a Still never moves while it is watched, and closes in once it is not', () => {
  const { w } = world();
  w.build(3); w.show();
  const still = w.enemies().find(e => e.type === 'still');
  // It stands in the south gallery; the survivor is four cells south down the west charnel walk, facing it.
  still.pos.set(O.CELL * 8.5, 0, O.CELL * 21.5);
  const watcher = me(O.CELL * 8.5 + .01, O.CELL * 25.5, { yaw: 0 });
  const before = still.pos.clone();
  for (let i = 0; i < 40; i++) w.update(.05, { targets: [watcher], local: watcher, authoritative: true });
  assert.ok(still.pos.distanceTo(before) < 1e-6, 'moved while watched');
  const away = { ...watcher, yaw: Math.PI };
  for (let i = 0; i < 20; i++) w.update(.05, { targets: [away], local: away, authoritative: true });
  assert.ok(still.pos.z > before.z + 2, 'did not move once unwatched');
});

test('relics wake the dead, three open the gate after the release, and the grid opens', () => {
  const { w, banners, grid } = world();
  w.build(11); w.show();
  assert.equal(w.start(), false);
  for (let i = 0; i < 3; i++) assert.equal(w.take(i), true);
  assert.equal(w.take(0), false);
  assert.ok(w.status().stills >= 11);
  assert.equal(w.status().listener, 'hunt');
  assert.ok(banners.includes('ALL THREE RELICS'));
  assert.equal(w.start(), true);
  const safe = me(O.GATE.x, O.GATE.z + 3, { hidden: true });
  for (let t = 0; t < O.RELEASE + 1; t += .1) w.update(.1, { targets: [safe], local: null, authoritative: true });
  assert.ok(w.gateOpen);
  assert.equal(w.grid()[O.GATE.cz][O.GATE.cx], 0);
  assert.equal(grid.length, 1);
  assert.equal(w.leaving({ x: O.GATE.x, z: 4 }), 'forward');
});

test('the Listener hears a gunshot down the passages and is cut down by fire', () => {
  const { w } = world();
  w.build(5); w.show();
  const L = w.enemies().find(e => e.type === 'listener');
  const shooter = me(O.CELL * 4.5, O.CELL * 21.5);   // in the south gallery, below the crypt
  w.update(.05, { targets: [shooter], local: shooter, authoritative: true });
  w.update(.05, { targets: [{ ...shooter, shots: 1 }], local: shooter, authoritative: true });
  assert.equal(L.state, 'hunt');
  let killed = false;
  for (let i = 0; i < 40 && !killed; i++) killed = w.hit(L, 1.35, new THREE.Vector3(1, 0, 0));
  assert.ok(killed && L.dead);
  assert.ok(!w.enemies().includes(L));
  const o = new THREE.Vector3(L.pos.x - 5, 1.5, L.pos.z), d = new THREE.Vector3(1, 0, 0);
  assert.equal(w.trace(o, d, 20), null, 'a downed Listener still takes bullets');
});

test('co-op: a guest copies the host’s frame and the host takes the guest’s damage once', () => {
  const host = world(), guest = world();
  host.w.build(9); host.w.show();
  guest.w.guest(true); guest.w.build(9); guest.w.show();
  assert.equal(guest.w.enemies().length, 0);
  host.w.take(1);
  const frame = JSON.parse(JSON.stringify(host.w.frame()));
  guest.w.apply(frame);
  assert.deepEqual(guest.w.relics, [false, true, false]);
  assert.equal(guest.w.enemies().filter(e => e.type === 'still').length, host.w.enemies().filter(e => e.type === 'still').length);
  const L = guest.w.enemies().find(e => e.type === 'listener'), hostL = host.w.enemies().find(e => e.type === 'listener');
  guest.w.update(.05, { targets: [], local: me(), authoritative: false });
  assert.equal(guest.w.hit(L, 3, null), false);
  const report = guest.w.report();
  host.w.applyHits('peer', report); host.w.applyHits('peer', report);
  assert.equal(hostL.hp, O.LISTENER.hp - 3);
  // A bad frame changes nothing.
  guest.w.apply([1, 2, 3]); guest.w.apply(null); guest.w.apply([0, 0, 'x', 0, 0, 0, 0, [['a']]]);
  assert.deepEqual(guest.w.relics, [false, true, false]);
});

test('arriving back from the garden finds the gate open and the relics gone', () => {
  const { w } = world();
  w.build(2, 'back');
  assert.ok(w.gateOpen);
  assert.deepEqual(w.relics, [true, true, true]);
  assert.equal(w.status().entered, 'back');
});

test('the game boots ossuary.js before game.js and checks it', () => {
  const boot = fs.readFileSync(path.join(__dirname, '../public/boot.mjs'), 'utf8');
  assert.ok(boot.indexOf("'ossuary.js'") > 0 && boot.indexOf("'ossuary.js'") < boot.indexOf("'game.js'"));
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  assert.ok(pkg.scripts.check.includes('public/ossuary.js'));
});
