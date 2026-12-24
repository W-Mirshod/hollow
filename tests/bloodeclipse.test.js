'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../public/bloodeclipse.js');
const THREE = require('three');

const cell = v => Math.floor(v / B.CELL);
const steps = (g, from, to) => B.field(g, cell(to.x), cell(to.z))[cell(from.z) * B.N + cell(from.x)];
const open = (g, p) => !B.solid(g, cell(p.x), cell(p.z));

test('the map is 35 by 35, walled all round, and everything stands on open ground', () => {
  assert.equal(B.PLAN.length, B.N);
  for (const row of B.PLAN) assert.equal(row.length, B.N);
  const g = B.grid();
  for (let i = 0; i < B.N; i++) {
    assert.ok(B.solid(g, i, 0) && B.solid(g, i, B.N - 1) && B.solid(g, 0, i) && B.solid(g, B.N - 1, i), `edge open at ${i}`);
  }
  for (const list of [B.MIRRORS, B.STATUES, B.PLINTHS, B.WELLS, B.LANTERNS, B.TREES, [B.START, B.BACK_ENTRY]])
    for (const p of list) assert.ok(open(g, p), `something stands in a wall at ${p.x}, ${p.z}`);
});

test('at every stage of the eclipse each mirror and the altar can be reached from the stair', () => {
  const altarFront = { x: B.ALTAR.x, z: B.ALTAR.z + B.CELL * 1.5 };
  for (let s = 0; s <= 4; s++) {
    const g = B.gridFor(s, s === 4);
    for (const r of B.MIRRORS) assert.ok(steps(g, B.START, r) > 0, `stage ${s}: ${r.name} cut off`);
    assert.ok(steps(g, B.START, altarFront) > 0, `stage ${s}: the altar cut off`);
  }
  // The carved walls really move: the way round changes between the stages.
  const lengths = [0, 1, 2, 3].map(s => steps(B.gridFor(s), B.START, B.MIRRORS[2]));
  assert.ok(new Set(lengths).size > 1, 'the walls change nothing');
  const exit = { x: B.GATE.x, z: B.GATE.z - B.CELL };
  assert.equal(steps(B.gridFor(3), B.START, exit), -1, 'the way north is open before dawn');
  assert.ok(steps(B.gridFor(4, true), B.START, exit) > 0, 'the open gate does not lead north');
});

test('the eclipse clock: stages, rates and the shifting walls', () => {
  assert.deepEqual([0, .3, .5, .8, 1].map(k => B.stageOf(k)), [0, 0, 1, 2, 3]);
  assert.equal(B.stageOf(.9, true), 4);
  assert.ok(B.eclipseRate(1) < B.eclipseRate(0) && B.eclipseRate(3) < B.eclipseRate(2));
  assert.ok(B.eclipseRate(3, true) < B.eclipseRate(3) && B.eclipseRate(0, false, true) < 0);
  assert.ok(Math.abs(1 / B.eclipseRate(0) - B.ECLIPSE.time) < 1e-6);
  assert.equal(B.burnRate(0), 0); assert.ok(B.burnRate(2) > B.burnRate(1) && B.burnRate(1, true) < B.burnRate(1));
  assert.equal(B.turnRate(0), 0); assert.ok(B.turnRate(2) > B.turnRate(1));
  for (const [mark, list] of Object.entries(B.SHIFT_STAGES)) {
    for (let s = 0; s < 4; s++) assert.equal(B.shiftSolid(mark, s), list.includes(s));
    assert.equal(B.shiftSolid(mark, 4), false, `wall ${mark} still up at dawn`);
  }
  assert.equal(B.areaAt(B.ALTAR.x, B.ALTAR.z), 'THE SUN ALTAR');
  assert.equal(B.areaAt(B.MIRRORS[0].x, B.MIRRORS[0].z), 'BELL SQUARE');
  assert.equal(B.areaAt(B.START.x, B.START.z), 'THE PILGRIMS’ STAIR');
  assert.equal(B.leaving({ x: B.START.x, z: 98 }), 'back');
  assert.equal(B.leaving({ x: B.GATE.x, z: 4 }, false), null);
  assert.equal(B.leaving({ x: B.GATE.x, z: 4 }, true), 'forward');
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
  scene.fog = new THREE.FogExp2(0, .02);
  const lights = { hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight() };
  const env = { THREE, scene, lights, canvas: fakeCanvas, quality: () => 'low', local: () => ({ x: B.START.x, z: B.START.z, yaw: 0 }),
    hurt: (e, d) => hurt.push([e.type, d]), banner: t => banners.push(t), msg() {}, gridChanged: () => grid.push(1), ...extra };
  return { w: B.create(env), scene, hurt, banners, grid, lights };
}
const me = (x = B.START.x, z = B.START.z, o = {}) => ({ id: 'me', local: true, x, z, yaw: 0, torch: true, moving: false, shots: 0, ...o });
const run = (w, seconds, who, dt = .1) => { for (let t = 0; t < seconds; t += dt) w.update(dt, { targets: who, local: who.find(t => t.local) || null, authoritative: true, players: who.length || 1 }); };

test('the level builds, shows and steps on the game’s scene, and the sun darkens as the moon closes', () => {
  const { w, scene, lights } = world();
  const g = w.build(7);
  assert.equal(g[B.GATE.cz][B.GATE.cx], 1);
  w.show();
  assert.ok(scene.children.includes(w.shown ? scene.children[0] : null) && w.shown);
  const s = w.status();
  assert.equal(s.relics, 0); assert.equal(s.gate, 0); assert.equal(s.stage, 0); assert.equal(s.mourners, 3); assert.equal(s.shades, 1);
  run(w, 10, [me()], .05);
  const before = lights.sun.intensity;
  run(w, 60, [me({ hidden: true })]);
  assert.ok(w.status().k > s.k, 'the moon does not move');
  assert.ok(lights.sun.intensity < before, 'the light does not fail');
  w.hide();
  assert.equal(scene.children.length, 0);
});

test('a Mourner never moves while it is watched, and closes in once it is not', () => {
  const { w } = world();
  w.build(3); w.show();
  const m = w.enemies().find(e => e.type === 'mourner');
  // Down the avenue: the survivor stands four cells south of it, looking north at it.
  m.pos.set(B.CELL * 17.5, 0, B.CELL * 19.5);
  const watcher = me(B.CELL * 17.5 + .01, B.CELL * 24.5, { yaw: 0 });
  const before = m.pos.clone();
  run(w, 2, [watcher], .05);
  assert.ok(m.pos.distanceTo(before) < 1e-6, 'moved while watched');
  const away = { ...watcher, yaw: Math.PI };
  run(w, 1, [away], .05);
  assert.ok(m.pos.z > before.z + 2, 'did not move once unwatched');
  // Bullets do not touch it; the laser crumbles it for a while.
  assert.equal(w.hit(m, 10, null), false);
  w.laser(m.pos.x, m.pos.z + 1, 6);
  assert.ok(!w.enemies().includes(m), 'the laser did not crumble it');
});

test('three mirrors turned, the lens burnt on the altar: the sun is free and the gate opens north', () => {
  const { w, banners, grid } = world();
  w.build(11); w.show();
  assert.equal(w.start(), false);
  for (const r of B.MIRRORS) {
    assert.equal(w.relicAt({ x: r.x + 1, z: r.z }), r.id);
    assert.equal(w.take(r.id), true);
    const rate = B.eclipseRate(w.status().relics);
    run(w, B.TURN + .5, [me(r.x + 1, r.z)]);
    assert.equal(w.status().mirrors[r.id], true, `${r.name} did not turn`);
    assert.ok(B.eclipseRate(w.status().relics) < rate);
  }
  assert.ok(banners.includes('ALL THREE SUN MIRRORS'));
  assert.equal(w.relicAt({ x: B.MIRRORS[0].x, z: B.MIRRORS[0].z }), -1);
  const altar = me(B.ALTAR.x, B.ALTAR.z + 3);
  assert.ok(w.canStart(altar));
  assert.equal(w.start(), true);
  assert.ok(banners.includes('THE LENS IS BURNING'));
  // Nobody on the dais: it does not burn.
  run(w, 5, [me(B.START.x, B.START.z, { hidden: true })]);
  assert.equal(w.status().burn, 0);
  // Two on the dais burn it faster than one.
  run(w, B.BURN / 1.6 + 1, [altar, { ...altar, id: 'p2', local: false, x: altar.x + 1 }]);
  assert.ok(w.gateOpen);
  assert.ok(banners.includes('THE SUN IS FREE'));
  assert.equal(w.grid()[B.GATE.cz][B.GATE.cx], 0);
  for (const s of B.SHIFTS) assert.equal(w.grid()[s.cz][s.cx], 0);
  assert.ok(grid.length >= 1);
  assert.equal(w.leaving({ x: B.GATE.x, z: 4 }), 'forward');
  run(w, 8, [altar]);
  assert.equal(w.enemies().length, 0, 'the creatures outlast the dawn');
});

test('the eclipse deepens through its stages, moving the carved walls; at totality the Eclipsed comes down', () => {
  const { w, banners, grid } = world();
  w.build(4); w.show();
  const hidden = [me(B.START.x, B.START.z, { hidden: true })];
  let stage = 0;
  for (let t = 0; t < B.ECLIPSE.time + 30 && w.status().stage < 3; t += 1) { run(w, 1, hidden, .25); stage = w.status().stage; }
  assert.equal(stage, 3);
  assert.ok(banners.includes('THE SHADOWS LENGTHEN') && banners.includes('THE WORLD TURNS') && banners.includes('TOTALITY'));
  assert.ok(grid.length >= 3);
  for (const s of B.SHIFTS) assert.equal(w.grid()[s.cz][s.cx], B.shiftSolid(s.mark, 3) ? 1 : 0);
  assert.ok(w.status().hiccups >= 1, 'time never slipped');
  run(w, 6, hidden);
  assert.equal(w.status().eclipsed, 'hunt');
  assert.ok(banners.includes('THE ECLIPSED'));
});

test('Shades take bullets, burn in lantern light and come back as the dark grows', () => {
  const { w } = world();
  w.build(5); w.show();
  const sh = w.enemies().find(e => e.type === 'shade');
  sh.state = 'roam';
  sh.pos.set(B.CELL * 6.5, 0, B.CELL * 21.5);
  const o = new THREE.Vector3(sh.pos.x - 6, 1.4, sh.pos.z), d = new THREE.Vector3(1, 0, 0);
  const hit = w.trace(o, d, 20);
  assert.ok(hit && hit.e === sh);
  let killed = false;
  for (let i = 0; i < 10 && !killed; i++) killed = w.hit(sh, 1.35, d);
  assert.ok(killed && sh.dead);
  assert.equal(w.trace(o, d, 20), null, 'a fallen Shade still takes bullets');
  // In a lantern's light a Shade burns away.
  const l = B.LANTERNS.find(x => x.out === 9);
  w.update(.1, { targets: [], local: null, authoritative: true });
  const lantern = w.enemies().find(e => e.type === 'shade');
  if (lantern) {
    lantern.state = 'roam'; lantern.pos.set(l.x + .5, 0, l.z);
    run(w, 3, [me(B.START.x, B.START.z, { hidden: true })]);
    assert.ok(lantern.dead || lantern.state === 'burn' || Math.hypot(lantern.pos.x - l.x, lantern.pos.z - l.z) > 1);
  }
  assert.ok(w.lit(l.x, l.z));
});

test('co-op: a guest copies the host’s frame and the host takes the guest’s damage once', () => {
  const host = world(), guest = world();
  host.w.build(9); host.w.show();
  guest.w.guest(true); guest.w.build(9); guest.w.show();
  assert.equal(guest.w.enemies().length, 0);
  host.w.take(1);
  run(host.w, B.TURN + .5, [me(B.MIRRORS[1].x + 1, B.MIRRORS[1].z)]);
  const frame = JSON.parse(JSON.stringify(host.w.frame()));
  guest.w.apply(frame, 1);
  assert.deepEqual(guest.w.relics, [false, true, false]);
  assert.ok(Math.abs(guest.w.status().k - host.w.status().k) < .001);
  assert.equal(guest.w.enemies().filter(e => e.type === 'mourner').length, host.w.enemies().filter(e => e.type === 'mourner').length);
  const S = guest.w.enemies().find(e => e.type === 'shade'), hostS = host.w.enemies().find(e => e.id === S.id);
  guest.w.update(.05, { targets: [], local: me(), authoritative: false });
  assert.equal(guest.w.hit(S, 2, null), false);
  const report = guest.w.report();
  host.w.applyHits('peer', report); host.w.applyHits('peer', report);
  assert.ok(Math.abs(hostS.hp - (B.SHADE.hp - 2)) < 1e-9);
  // A bad frame changes nothing.
  guest.w.apply([1, 2, 3]); guest.w.apply(null); guest.w.apply([0, 0, 'x', 0, 0, 0, 0, 0, 0, [['a']], []]);
  assert.deepEqual(guest.w.relics, [false, true, false]);
});

test('co-op handoff: a guest whose host left takes the level over without counting old hits twice or reusing ids', () => {
  const host = world(), guest = world();
  host.w.build(9); host.w.show();
  guest.w.guest(true); guest.w.build(9); guest.w.show();
  run(host.w, 1, [me(B.START.x, B.START.z, { hidden: true })]);
  guest.w.apply(JSON.parse(JSON.stringify(host.w.frame())), 1);
  const S = guest.w.enemies().find(e => e.type === 'shade');
  // A third survivor already hurt this Shade, and the old host counted it.
  const before = S.hp, old = [[S.id, 20]];
  host.w.applyHits('third', old);
  // The host leaves: the guest takes over. The third survivor keeps sending the same running total.
  guest.w.adopt();
  guest.w.applyHits('third', old);
  assert.equal(S.hp, before, 'hits the old host counted are not counted again');
  guest.w.applyHits('third', [[S.id, 35]]);
  assert.ok(Math.abs(S.hp - (before - 1.5)) < 1e-9, 'new hits after the handoff count');
  // It runs the level now: its own new creatures take ids past the ones it mirrored.
  const ids = new Set(guest.w.enemies().map(e => e.id));
  const fresh = guest.w.qaSpawn('shade', B.START.x + 4, B.START.z);
  run(guest.w, .2, [me(B.START.x, B.START.z, { hidden: true })]);
  assert.ok(fresh && !ids.has(fresh.id));
});

test('arriving back from the level after finds the sun free and the gate open', () => {
  const { w } = world();
  w.build(2, 'back');
  assert.ok(w.gateOpen);
  assert.deepEqual(w.relics, [true, true, true]);
  assert.equal(w.status().entered, 'back');
  assert.equal(w.status().stageName, 'dawn');
  assert.ok(steps(w.grid(), B.BACK_ENTRY, B.START) > 0);
});

test('past the Sun Gate: the last train pulls in at Eclipse Siding once the sun is free, and is already there coming back', () => {
  const { w } = world();
  w.build(4); w.show();
  run(w, 5, [me()]);
  assert.equal(w.train, 0, 'the train comes before the sun is free');
  w.qa({ mirrors: [true, true, true], gate: 2 });
  assert.ok(w.gateOpen);
  run(w, 20, [me()]);
  assert.equal(w.train, 1);
  assert.equal(B.leaving({ x: B.GATE.x, z: 3 }, true), 'forward');
  const back = world().w;
  back.build(4, 'back');
  assert.equal(back.train, 1);
});

test('the game boots bloodeclipse.js before game.js, checks it, and keeps The Eclipse as it was', () => {
  const boot = fs.readFileSync(path.join(__dirname, '../public/boot.mjs'), 'utf8');
  assert.ok(boot.indexOf("'bloodeclipse.js'") > 0 && boot.indexOf("'bloodeclipse.js'") < boot.indexOf("'game.js'"));
  assert.ok(boot.includes("'eclipse.js'"));
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  assert.equal(pkg.scripts.check, 'node scripts/check.mjs');   // it finds every script by itself
  const game = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
  assert.ok(game.includes("name:'Blood Eclipse'"));
});
