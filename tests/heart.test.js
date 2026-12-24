'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('../public/heart.js');

const cell = v => Math.floor(v / H.CELL);
const steps = (g, from, to) => H.field(g, cell(to.x), cell(to.z))[cell(from.z) * H.N + cell(from.x)];
const run = (st, seconds, targets = [], players = 1, dt = .1) => { const out = []; for (let t = 0; t < seconds; t += dt) out.push(...H.step(st, { dt, targets, players })); return out; };
const types = list => list.map(e => e.type);
const openDoor = st => { assert.deepEqual(types(H.use(st, 'key')), ['key']); assert.deepEqual(types(H.use(st, 'door')), ['door']); };

test('the narthex below the platform is shut off until the cathedral door opens', () => {
  const g = H.grid();
  const back = { x: H.at(17), z: H.at(33) };
  assert.ok(steps(g, H.START, back) > 0, 'the way back up to the train is cut off');
  assert.ok(steps(g, H.START, H.KEY_SPOT) > 0, 'the conductor cannot be reached');
  assert.equal(steps(g, H.START, { x: H.at(17), z: H.at(20) }), -1, 'the processional is open with the door shut');
  for (const [x, z] of H.DOOR_CELLS) g[z][x] = 0;
  for (const t of H.TOWERS) assert.ok(steps(g, H.START, t.bell) > 0, `tower ${t.key} cut off`);
  for (const a of H.ALTARS) assert.ok(steps(g, H.START, a) > 0, `altar ${a.id} cut off`);
  // The stair north stays shut behind its gate until the escape.
  assert.equal(steps(g, H.START, H.EXIT), -1, 'the way north is open before the escape');
  for (const [x, z] of H.GATE_CELLS) g[z][x] = 0;
  assert.ok(steps(g, H.START, H.EXIT) > 0, 'the open gate does not lead up the stair');
});

test('the crumbling stair runs cell by cell from the gate to the top', () => {
  for (let i = 1; i < H.STAIR.length; i++) {
    const [ax, az] = H.STAIR[i - 1], [bx, bz] = H.STAIR[i];
    assert.equal(Math.abs(ax - bx) + Math.abs(az - bz), 1, `stair breaks between ${i - 1} and ${i}`);
  }
  const top = H.STAIR[H.STAIR.length - 1];
  assert.equal(cell(H.EXIT.x), top[0]); assert.equal(cell(H.EXIT.z), top[1]);
  assert.ok(H.GATE_CELLS.some(([x, z]) => Math.abs(x - H.STAIR[0][0]) + Math.abs(z - H.STAIR[0][1]) <= 1));
});

test('the door wants the conductor\'s key, which lies with him in the narthex', () => {
  const st = H.initialState(5);
  assert.equal(H.usable(st, H.CATHEDRAL_DOOR), 'door');
  assert.deepEqual(types(H.use(st, 'door')), ['locked']);
  assert.equal(st.door, false);
  assert.equal(H.usable(st, H.KEY_SPOT), 'key');
  // Nothing beyond the door can be used while it is shut.
  assert.equal(H.usable(st, H.TOWERS[0].bell), null);
  openDoor(st);
  assert.equal(st.key, true); assert.equal(st.door, true);
  assert.equal(H.usable(st, H.CATHEDRAL_DOOR), null);
  assert.equal(H.usable(st, H.TOWERS[0].bell), 'bell:0');
  assert.deepEqual(H.use(st, 'door'), []);
});

test('each tower has its own way to its bell', () => {
  const st = H.initialState(9); openDoor(st);
  const [ash, chains, drowned, whispers] = H.TOWERS;
  // Ash: just reach it.
  assert.equal(H.usable(st, ash.bell), 'bell:0');
  // Chains: three winches, each wound by standing at it, then the bell comes down.
  assert.notEqual(H.usable(st, chains.bell), 'bell:1');
  assert.equal(H.locked(st, chains.bell), 'chains');
  for (const w of H.WINCHES) { assert.equal(H.usable(st, w), `winch:${w.id}`); H.use(st, `winch:${w.id}`); run(st, H.WIND + .5, [{ x: w.x, z: w.z }]); }
  assert.deepEqual(st.winches, [1, 1, 1]);
  run(st, 4);
  assert.equal(st.lowered, 1);
  assert.equal(H.usable(st, chains.bell), 'bell:1');
  // Drowned: open the sluice and wait for the water.
  assert.equal(H.locked(st, drowned.bell), 'water');
  assert.equal(H.usable(st, H.SLUICE), 'sluice'); H.use(st, 'sluice');
  run(st, H.DRAIN + 1);
  assert.equal(st.water, 0);
  assert.equal(H.usable(st, drowned.bell), 'bell:2');
  // Whispers: the chimes in the order on the wall; a wrong one starts them again.
  const wrong = st.order[1];
  assert.deepEqual(types(H.use(st, `chime:${wrong}`)), ['wrong']);
  st.order.forEach((k, n) => assert.deepEqual(types(H.use(st, `chime:${k}`)), n < 3 ? ['chime'] : ['chime', 'bell']));
  assert.equal(st.towers[whispers.id], true, 'the last chime does not ring the bell of whispers');
  for (let i = 0; i < 3; i++) assert.deepEqual(types(H.use(st, `bell:${i}`)), ['bell']);
  assert.deepEqual(types(run(st, .1)), ['ritual']);
  assert.equal(st.stage, 'ritual');
});

test('the ritual: a survivor alone lights all four altars before the first burns out; together, they keep them lit', () => {
  const ritual = () => { const st = H.initialState(1); openDoor(st); st.towers = [true, true, true, true]; run(st, .1); assert.equal(st.stage, 'ritual'); return st; };
  // Solo: walk from altar to altar.
  let st = ritual();
  for (const a of H.ALTARS) run(st, H.RITUAL.kindle + .2, [{ x: a.x, z: a.z }]);
  assert.equal(st.stage, 'rupture');
  // Solo, too slow: the first one gutters.
  st = ritual();
  run(st, H.RITUAL.kindle + .2, [{ x: H.ALTARS[0].x, z: H.ALTARS[0].z }]);
  const out = run(st, H.burnFor(1) + 1);
  assert.ok(types(out).includes('gutter'));
  assert.equal(st.altars[0], 0);
  // Four together, one at each altar.
  st = ritual();
  const all = H.ALTARS.map(a => ({ x: a.x, z: a.z }));
  run(st, H.RITUAL.kindle + .3, all, 4);
  assert.equal(st.stage, 'rupture');
  assert.ok(H.burnFor(4) < H.burnFor(1));
});

test('the heart bursts, the north door opens, and the stair falls behind whoever is still on it', () => {
  const st = H.initialState(3); openDoor(st); st.towers = [true, true, true, true]; run(st, .1);
  for (const a of H.ALTARS) run(st, H.RITUAL.kindle + .2, [{ x: a.x, z: a.z }]);
  assert.equal(st.stage, 'rupture');
  assert.deepEqual(types(run(st, H.ESCAPE.rupture + .2)).filter(t => t === 'escape'), ['escape']);
  assert.equal(st.stage, 'escape');
  const before = run(st, H.ESCAPE.frontDelay - .5);
  assert.equal(types(before).filter(t => t === 'fall').length, 0, 'the stair falls before its delay');
  const later = run(st, 20);
  const falls = later.filter(e => e.type === 'fall').map(e => e.index);
  assert.ok(falls.length > 5);
  assert.deepEqual(falls, falls.slice().sort((a, b) => a - b));
  assert.equal(falls[0], 0);
  // Out of time: buried.
  assert.ok(types(run(st, H.ESCAPE.time)).includes('buried'));
  assert.equal(st.escapeLeft, 0);
});

test('the level is left up the stair to the train (until the heart bursts) or out at the top of the north stair', () => {
  const back = { x: H.at(17), z: 100 }, top = { x: H.EXIT.x, z: 4 };
  assert.equal(H.leaving(back, 'towers'), 'back');
  assert.equal(H.leaving(back, 'ritual'), 'back');
  assert.equal(H.leaving(back, 'escape'), null);
  assert.equal(H.leaving(top, 'towers'), null);
  assert.equal(H.leaving(top, 'escape'), 'forward');
  assert.equal(H.leaving(H.START, 'towers'), null);
});

test('places the game stands people on are open ground', () => {
  const g = H.grid();
  for (const [x, z] of H.DOOR_CELLS) g[z][x] = 0;
  for (const p of [H.START, H.KEY_SPOT, H.CATHEDRAL_DOOR, H.SLUICE, ...H.WINCHES, ...H.CHIMES, ...H.ALTARS, ...H.TOWERS.map(t => t.bell)])
    assert.ok(!H.solidAt(g, p.x, p.z), `solid at ${p.x}, ${p.z}`);
  assert.equal(H.areaOf(H.START.x, H.START.z), 'narthex');
});

test('the game boots heart.js before game.js, checks it, and plays it as the last level in S2\'s place', () => {
  const boot = fs.readFileSync(path.join(__dirname, '../public/boot.mjs'), 'utf8');
  assert.ok(boot.indexOf("'heart.js'") > 0 && boot.indexOf("'heart.js'") < boot.indexOf("'game.js'"));
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  assert.equal(pkg.scripts.check, 'node scripts/check.mjs');   // it finds every script by itself
  const game = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
  assert.match(game, /f\.id==='graveyard'&&HEART_ON\?HEART_FLOOR/);
  assert.match(game, /code:'L5',name:'The Hollow Heart'/);
});

test('The Last Train is gone: Blood Eclipse leads straight on to The Hollow Heart, whose key lies inside it', () => {
  const game = fs.readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
  assert.ok(!fs.existsSync(path.join(__dirname, '../public/train.js')), 'train.js is removed');
  assert.doesNotMatch(game, /HollowTrain|isTrain|code:'L4'/);
  assert.doesNotMatch(game, /CONDUCTOR_KEY|giveKey/);
  // The Hollow Heart takes S2's place; S1's slot on the route is Blood Eclipse's.
  assert.match(game, /f\.id==='graveyard'&&HEART_ON\?HEART_FLOOR:f/);
  assert.match(game, /FLOOR_LIST\[i\]\.id==='garden'&&OSSUARY_INDEX>=0\?OSSUARY_INDEX:i/);
  // The key is found on the fallen conductor, inside the level.
  const w = H.initialState(1);
  assert.equal(w.key, false);
});
