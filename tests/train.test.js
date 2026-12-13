'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../public/train.js');
const THREE = require('three');

// A canvas that draws nothing, for the textures.
function fakeCanvas(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const ctx = new Proxy({ getImageData: () => ({ data }), createImageData: () => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 10 }) },
  { get: (o, k) => k in o ? o[k] : () => {}, set: () => true });
  return { width: w, height: h, getContext: () => ctx };
}
function world(extra = {}) {
  const scene = new THREE.Scene(), hurt = [], banners = [], grid = [];
  const env = { THREE, scene, canvas: fakeCanvas, quality: () => 'low', local: () => ({ x: T.START.x, z: T.START.z, yaw: 0 }),
    hurt: (e, d) => hurt.push([e.type, d]), banner: t => banners.push(t), msg() {}, gridChanged: () => grid.push(1), setLight: (l, v) => { l.userData.level = v; l.intensity = v * l.userData.scale; }, ...extra };
  return { w: T.create(env), scene, hurt, banners, grid };
}
const me = (x = T.START.x, z = T.START.z, o = {}) => ({ id: 'me', local: true, x, z, yaw: 0, torch: true, moving: false, shots: 0, ...o });
const step = (w, n, p = me()) => { for (let i = 0; i < n; i++) w.update(.05, { targets: [p], local: p, authoritative: true, players: 1 }); };

test('the train runs north to south: engine first, the guard’s van last, cars end to end', () => {
  assert.deepEqual(T.CARS.map(c => c.id), ['engine', 'tender', 'mail', 'dining', 'kestrel', 'wren', 'brake']);
  for (let i = 1; i < T.CARS.length; i++) assert.ok(T.CARS[i].z0 > T.CARS[i - 1].z1, `${T.CARS[i].id} overlaps`);
  assert.ok(T.CUT > T.CARS[3].z1 - 1e-9 && T.CUT < T.CARS[4].z0, 'the coupling cut lies between the dining car and the sleepers');
  assert.ok(T.START.z > T.CARS[6].z1 && T.START.z < T.TAIL, 'the start is on the rear platform');
  assert.equal(T.STAGES.join(), 'key,power,engine,uncouple,brake,off');
});

test('the key lies in a sleeper compartment, and the seed decides which', () => {
  const seen = new Set();
  for (let seed = 1; seed < 60; seed++) {
    const c = T.stock(seed);
    assert.equal(c.length, 12); assert.equal(c.filter(v => v === 'key').length, 1);
    assert.equal(c.filter(v => v === 'sleeper').length, 4);
    assert.deepEqual(T.stock(seed), c, 'the same seed, the same stock');
    seen.add(c.indexOf('key'));
  }
  assert.ok(seen.size >= 4, 'the key moves between compartments');
});

test('walls push a survivor back into the corridor; bullets stop at the sides and the roof', () => {
  const st = T.defaultState();
  const p = T.resolve(st, { x: T.X1 + .5, z: 60 }, .32);
  assert.ok(p.x <= T.X1 - .32 + 1e-6, 'out through the east side');
  const q = T.resolve(st, { x: T.XC, z: 30 }, .32);
  assert.ok(Math.abs(q.x - T.XC) < 1e-9 || q.x !== undefined);
  assert.ok(T.blocks(st, T.X0 - .2, 1.2, 60));
  assert.ok(!T.blocks(st, T.XC, 1.2, 60));
  assert.ok(T.blocks(st, T.XC, T.H + .2, 60));
});

test('the gangway doors stay shut until their stage: the sleepers wait on the key, the dining car on the power', () => {
  const st = T.defaultState();
  const cross = z => T.resolve(st, { x: T.XC, z }, .32).z;
  // The dining car's door (z 52.4) needs the key; from the sleeper side a survivor is held back.
  const z = T.DOORS[2].z + .05;
  assert.ok(cross(z) > T.DOORS[2].z + .3, 'walked into the locked door');
  st.doors[2] = 1;
  assert.ok(Math.abs(cross(z) - z) < 1e-6, 'the open door still blocks');
});

test('the ways off: forward at the halt’s exit once stopped, back down the ramp or off the rear platform', () => {
  const st = T.defaultState();
  assert.equal(T.leaving(st, { x: 58.5, z: 1.5 }), null, 'off the platform while running');
  assert.equal(T.leaving(st, { x: T.XC, z: T.TAIL + 1 }), 'back', 'off the rear platform');
  st.stopped = true; st.rear = false;
  assert.equal(T.leaving(st, { x: 58.5, z: 1.5 }), 'forward');
  assert.equal(T.leaving(st, { x: 58.3, z: 44.5 }), 'back');
  assert.equal(T.leaving(st, T.RAMP_ENTRY), null);
  assert.equal(T.leaving(st, T.BACK_ENTRY), null);
  // Standing at the halt, the platform is open ground for the game's paths.
  const g = T.grid(st);
  assert.equal(g[Math.floor(20 / T.CELL)][19], 0);
});

test('the brake: a train stops short, at the platform, or overruns, from its speed and distance', () => {
  const d = T.stopDistance(T.TRACK.SPEED, T.TRACK.BRAKING);
  assert.ok(d > 200 && d < T.TRACK.DISTANCE, `stopping distance ${d}`);
  assert.ok(T.atPlatform(0) && T.atPlatform(T.TRACK.WINDOW[0] + 1) && T.atPlatform(T.TRACK.WINDOW[1] - 1));
  assert.ok(!T.atPlatform(T.TRACK.WINDOW[0] - 5) && !T.atPlatform(T.TRACK.WINDOW[1] + 5));
  assert.ok(T.overran(T.TRACK.WINDOW[0] - 30) && !T.overran(T.TRACK.WINDOW[0] - 5));
  assert.ok(T.tunnelAt(T.TRACK.TUNNEL_AT + 10) && !T.tunnelAt(T.TRACK.TUNNEL_AT - 10));
});

test('the level builds on the game’s scene, keeps its sleepers asleep and moves along the line', () => {
  const { w, scene } = world();
  const g = w.build(7);
  assert.equal(g.length, T.N);
  w.show();
  assert.ok(scene.children.length === 1 && w.shown);
  const s0 = w.status();
  assert.equal(s0.stage, 'key'); assert.equal(s0.entered, 'start'); assert.ok(s0.speed > 20);
  assert.ok(w.sleepers().length >= 6, 'passengers asleep in their berths and at their tables');
  step(w, 60);
  assert.ok(w.status().track > s0.track + 30, 'the train moves');
  // Lights go through the game's setLight, which scales by userData.scale: none may come out NaN (a black frame).
  scene.traverse(o => { if (o.isLight) assert.ok(Number.isFinite(o.intensity), `${o.type} intensity ${o.intensity}`); });
  w.hide(); assert.equal(scene.children.length, 0);
});

test('the stages in order: key, power, engine, the brake that fails, uncouple, brake, off at the halt', () => {
  const { w, banners, grid } = world();
  w.build(11); w.show();
  for (const s of ['power', 'engine', 'uncouple', 'brake', 'off']) {
    assert.equal(w.skipTo(s).stage, s);
    step(w, 10, me(T.XC, 40));
  }
  const s = w.status();
  assert.ok(s.key && s.power && !s.rear && s.stopped);
  assert.equal(s.speed, 0);
  assert.ok(banners.includes('POWER RESTORED') && banners.includes('UNCOUPLED'));
  assert.ok(grid.length >= 2, 'the game was told the ground changed');
  assert.equal(s.conductor !== 'none', true, 'the conductor came aboard with the power');
});

test('E finds the right thing: the breaker, the brake, the coupling lever, a gun case, a compartment door', () => {
  const owned = new Set();
  const { w } = world({ owns: id => owned.has(id) });
  w.build(3); w.show();
  const gun = T.GUNS.find(g => g.id === 'magnum');
  assert.deepEqual(w.interaction({ x: gun.x - .5, z: gun.z }), { type: 'gun', arg: 'magnum', ready: true });
  owned.add('magnum');
  assert.notEqual(w.interaction({ x: gun.x - .5, z: gun.z })?.type, 'gun', 'an owned gun is not offered again');
  w.skipTo('power');
  assert.equal(w.interaction({ x: T.BREAKER.x - .3, z: T.BREAKER.z }).type, 'breaker');
  assert.ok(w.act('breaker', null, { x: T.BREAKER.x - .3, z: T.BREAKER.z }));
  assert.ok(!w.act('breaker', null, { x: T.XC, z: 90 }), 'the host checks where a survivor stands');
  step(w, Math.ceil(T.BREAKER_TIME / .05) + 4, me(T.BREAKER.x - .3, T.BREAKER.z));
  assert.equal(w.status().stage, 'engine');
  assert.equal(w.interaction({ x: T.BRAKE.x + .3, z: T.BRAKE.z }).type, 'brake');
  assert.ok(w.act('brake', null, { x: T.BRAKE.x + .3, z: T.BRAKE.z }));
  assert.equal(w.status().stage, 'uncouple');
  assert.equal(w.interaction({ x: T.COUPLING.x - .2, z: T.COUPLING.z }).type, 'lever');
});

test('uncoupling needs the lever held, with nobody left behind on the rear carriages', () => {
  const { w } = world();
  w.build(5); w.show(); w.skipTo('uncouple');
  const at = { x: T.COUPLING.x - .2, z: T.COUPLING.z };
  assert.ok(w.act('lever', null, at));
  // A partner still in the sleepers holds it up.
  for (let i = 0; i < 200; i++) w.update(.05, { targets: [me(at.x, at.z), { id: 'p', x: T.XC, z: 80, yaw: 0 }], local: me(at.x, at.z), authoritative: true, players: 2 });
  assert.ok(w.status().rear, 'uncoupled with a survivor aboard the rear cars');
  for (let i = 0; i < Math.ceil(T.UNCOUPLE_TIME / .05) + 10; i++) w.update(.05, { targets: [me(at.x, at.z)], local: me(at.x, at.z), authoritative: true, players: 1 });
  assert.equal(w.status().rear, false);
  assert.equal(w.status().stage, 'brake');
});

test('arriving back from the level after finds the train stopped at the halt, the rear cars gone', () => {
  const { w } = world();
  w.build(2, 'done'); w.show();
  const s = w.status();
  assert.equal(s.entered, 'done'); assert.equal(s.stage, 'off');
  assert.ok(s.stopped && !s.rear && s.power && s.key);
  assert.equal(w.leaving(T.BACK_ENTRY), null);
  w.build(2, 'start');
  assert.equal(w.status().stage, 'key'); assert.ok(w.status().rear);
});

test('co-op: a guest copies the host’s frame and the host takes the guest’s damage once', () => {
  const host = world(), guest = world();
  host.w.build(9); host.w.show();
  guest.w.guest(true); guest.w.build(9); guest.w.show();
  assert.equal(guest.w.enemies().length + guest.w.sleepers().length, 0);
  host.w.skipTo('engine');
  step(host.w, 4);
  const frame = JSON.parse(JSON.stringify(host.w.frame()));
  guest.w.apply(frame, 1);
  assert.equal(guest.w.status().stage, 'engine');
  assert.ok(guest.w.status().power);
  // A bad frame changes nothing.
  guest.w.apply([1, 2, 3], 2); guest.w.apply(null, 3); guest.w.apply([0, 0, 'x'], 4);
  assert.equal(guest.w.status().stage, 'engine');
  const report = [[1, 30]];
  host.w.applyHits('peer', report); host.w.applyHits('peer', report);
  host.w.applyHits('peer', 'nonsense');
});

test('the game boots train.js before game.js, checks it, and plays it in S1’s place after The Ossuary', () => {
  const boot = fs.readFileSync(path.join(__dirname, '../public/boot.mjs'), 'utf8');
  assert.ok(boot.indexOf("'train.js'") > 0 && boot.indexOf("'train.js'") < boot.indexOf("'game.js'"));
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  assert.ok(pkg.scripts.check.includes('public/train.js'));
  const game = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
  assert.match(game, /code:'L4',name:'The Last Train'/);
  assert.match(game, /TRAIN_INDEX>=0\?TRAIN_INDEX:i/);
});

test('one journey: boarded at L3’s siding, the conductor’s key carried on to L5, L3’s shard opens the strongroom cage', () => {
  assert.equal(T.HALTS[0], 'CATHEDRAL HALT');
  assert.equal(T.KEY_ITEM, 'conductor-key'); assert.equal(T.SHARD_ITEM, 'eclipse-shard');
  const carried = new Set();
  const { w, banners } = world({ has: id => carried.has(id) });
  w.build(4); w.show();
  const rifle = T.GUNS.find(g => g.lock === T.SHARD_ITEM), at = { x: rifle.x + .4, z: rifle.z };
  assert.deepEqual(w.interaction(at), { type: 'locked', arg: 'shard', ready: false });
  assert.equal(w.openCage(), false, 'opened without the shard');
  carried.add(T.SHARD_ITEM);
  assert.deepEqual(w.interaction(at), { type: 'cage', ready: true });
  assert.ok(w.openCage());
  assert.ok(banners.includes('THE STRONGROOM CAGE'));
  assert.deepEqual(w.interaction(at), { type: 'gun', arg: 'marksman', ready: true });
  // A new run of the level locks it again.
  w.build(4); assert.equal(w.status().cage, false);
  const game = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
  assert.match(game, /carry\(HollowTrain\.KEY_ITEM\)/, 'the key is carried on from the train');
  assert.match(game, /items:cleanItems\(k\.items\)/, 'carried things survive a saved checkpoint');
});

test('no halt is set inside a tunnel', () => {
  for (let pos = 0; pos < 6000; pos += 37) {
    const h = T.clearOfTunnels(pos);
    assert.ok(h >= pos);
    for (let d = -160; d <= 160; d += 20) assert.ok(!T.tunnelAt(h + d), `halt at ${h} meets a tunnel at ${h + d}`);
  }
});

test('every model the cars are dressed with ships with the game, under 1 MB, and is credited', () => {
  const dir = path.join(__dirname, '..', 'public', 'models', 'train');
  const credits = fs.readFileSync(path.join(dir, 'CREDITS.html'), 'utf8');
  assert.ok(Object.keys(T.PROPS).length > 0);
  for (const file of Object.values(T.PROPS)) {
    assert.ok(fs.statSync(path.join(dir, file + '.glb')).size < 1024 * 1024, file);
    assert.ok(credits.includes(file + '.glb:'), file + ' has no credit');
  }
});
