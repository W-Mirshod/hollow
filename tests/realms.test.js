'use strict';
// What the plain's engine promises to every other world (public/plain/world.js "a realm", light.js, nav.js): its own size,
// border and ground, lamps that light what they can see and nothing behind a wall, doors, and a way round everything.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const H = require('../public/plain/world.js');
require('../public/plain/light.js'); require('../public/plain/nav.js');

const WALL = { size: [8, 3, .3], solid: { hx: 4, hz: .15, h: 3 } };
// A square room of 8 m in the middle of one block, a door in its south wall, a lamp inside and one far off in the street.
const make = (id, more = {}) => {
  const P = H.realm({ id, min: { x: -1024, z: -512 }, max: { x: 1024, z: 512 }, edge: H.ring({ half: 460, corner: 100 }), gates: [{ id: 'east', x: 460, z: 0, half: 3, inX: -1, inZ: 0 }], regions: [[0, 0, 'town', 300], [700, 0, 'waste', 200]],
    channels: ['mud', 'moss', 'asphalt', 'cobble', 'gravel', 'wet', 'leaves', 'dust'], verge: 'mud', sets: ['gravel'], ground: { gravel: 1 }, roads(road) { road('street', 'z', 64, 4, 'asphalt'); }, ...more });
  P.part('wall', WALL); P.part('half', { size: [3.4, 3, .3], solid: { hx: 1.7, hz: .15, h: 3 } }); P.part('leaf', { size: [1.2, 2.2, .1], solid: { hx: .6, hz: .05, h: 2.2 } }); P.part('pane', { size: [1, 1, .1] });
  P.land('waste', { name: 'Waste', ground: { gravel: 0, moss: 1 }, make() {} });
  P.land('town', { name: 'Town', make(b) {
    b.add('wall', 40, 36); b.add('wall', 36, 40, Math.PI / 2); b.add('wall', 44, 40, Math.PI / 2); b.add('half', 37.7, 44); b.add('half', 42.3, 44);
    b.door(`door:${b.bx}:${b.bz}`, 'leaf', 40, 44); b.lamp(40, 2.4, 40, [1, .8, .6], 1, { reach: 14, power: 2, id: `room:${b.bx}:${b.bz}` }); b.whileLit(`room:${b.bx}:${b.bz}`, 'pane', 40, 36.2);
    b.lamp(60, 4, 100, 0, 1, { reach: 12, group: 'street' }); b.roof(40, 40, 4, 4, 0, 3);
  } });
  return P;
};
const P = make('testtown'), B = P.BLOCK;
const at = (g, x, z, c, n = B * g.fine) => g.a[(Math.floor(z * g.fine) * n + Math.floor(x * g.fine)) * 4 + c];

test('a realm has its own size, ground and border, and the plain keeps its own', () => {
  assert.equal(P.CHANNELS.cobble, 3); assert.equal(H.CHANNELS.track, 3); assert.notEqual(P.PARTS, H.PARTS); assert.equal(H.realms.get('testtown'), P);
  const w = P.world(5), m = w.masks(w.block(0, 0)), p = (d, x, z, c) => d[(z * B + x) * 4 + c];
  assert.ok(p(m.a, 64 + Math.round(P.ROADS[0].c(64.5) - 64), 64, 2) > 250, 'its road paints the ground it names'); assert.ok(p(m.b, 10, 10, 0) > 250); assert.equal(p(m.b, 10, 10, 2), 0);
  assert.equal(w.block(20, 0).inside, false); assert.throws(() => make('testtown')); assert.throws(() => H.realm({ id: 'odd', min: { x: 1, z: 0 }, max: { x: 9, z: 9 }, regions: [] }));
});

test('nobody passes its border but through an open gate, whichever way it looks', () => {
  const w = P.world(5), p = { x: 0, z: 0 }, walk = (x, z, dx, dz, n = 60) => { p.x = x; p.z = z; for (let i = 0; i < n; i++) { p.x += dx; p.z += dz; w.resolve(p, .4); } return p; };
  for (let s = 0; s < P.EDGE.length; s += 37) { const e = P.EDGE.at(s); walk(e.x + e.inX * 8, e.z + e.inZ * 8, -e.inX, -e.inZ); assert.ok(P.edgeDepth(p.x, p.z) > P.WALL + .3, `out at ${s}`); }
  w.gateOpen = 'west'; assert.ok(P.edgeDepth(walk(450, 0, 1, 0).x, p.z) > 0, 'another gate is open, not this one');
  w.gateOpen = 'east'; walk(450, 0, 1, .02); assert.ok(p.x > 470 && p.x <= 474.01, `stands at ${p.x}`); assert.ok(Math.abs(p.z) <= 2.61); assert.equal(w.blocks(465, 1.5, 0), false); assert.equal(w.blocks(465, 1.5, 9), true);
});

test('a lamp lights its room, not the street behind the wall; an open door lets it out; a dead lamp lights nothing', () => {
  const w = P.world(5), b = w.block(0, 0), shut = w.glow(b, 2);
  assert.ok(at(shut, 41, 41, 0) > 75); assert.ok(at(shut, 38, 38, 0) > 50); assert.equal(at(shut, 40, 33, 0), 0, 'behind the wall'); assert.equal(at(shut, 40, 47, 0), 0, 'behind the door');
  assert.ok(Math.abs(at(shut, 41, 41, 3) / 255 * 16 - 2.4) < .1, 'the height of the lamp is known');
  assert.ok(Math.abs(shut.b[(41 * 2 * 256 + 41 * 2) * 4 + 2] / 255 * 16 - 3) < .1 && shut.b[(33 * 2 * 256 + 40 * 2) * 4 + 2] === 0, 'and the roof over it');
  assert.ok(P.lightAt(w, 41, 41) > .8); assert.equal(P.lightAt(w, 40, 33), 0);
  w.door('door:0:0', { yaw: 1.5, solid: false }); assert.equal(b.glow, null, 'the light is baked anew'); assert.ok(w.stale.has(w.key(0, 0)));
  const ajar = w.glow(b, 2); assert.ok(at(ajar, 40, 47, 0) > 15, 'light falls through the door'); assert.equal(at(ajar, 46, 47, 0), 0, 'and only there');
  w.setLamp('room:0:0', false); assert.equal(at(w.glow(b, 2), 41, 41, 0), 0); assert.equal(P.lightAt(w, 41, 41), 0);
  assert.ok(at(w.glow(b, 2), 61, 101, 0) > 25); w.setLamp('street', .25); const low = at(w.glow(b, 2), 61, 101, 0); assert.ok(low > 8 && low < 25, 'a whole group can be turned down: ' + low);
});

test('a landmark has windows that go dark with their lamp too', () => {
  const Q = make('marktown'); Q.landmark({ id: 'house', name: 'House', x: -300, z: -300, r: 20, build(b) { b.lamp(0, 2, 0, 0, 1, { id: 'attic' }); b.whileLit('attic', 'pane', 3, 1, .5, 1, 2); } });
  const w = Q.world(5), b = w.block(Math.floor(-297 / B), Math.floor(-299 / B)), t = b.tied.find(v => v.id === 'attic');
  assert.deepEqual([t.part, ...t.at.slice(0, 5)], ['pane', -297 - b.x0, 2, -299 - b.z0, 1, .5]);
  assert.ok(w.strength(t) > 0); const n = b.turned || 0; w.setLamp('attic', false); assert.equal(w.strength(t), 0); assert.ok(b.turned > n, 'and the block is drawn anew');
});

test('it knows the roof overhead and those nearby, so that no rain falls indoors', () => {
  const w = P.world(5); w.block(0, 0); assert.equal(w.under(40, 40), 3); assert.equal(w.under(40, 50), 0);
  const out = Array.from({ length: 2 }, () => ({})), Q = make('rooftown'); assert.equal(w.roofs(40, 60, 30, out), 1);
  assert.deepEqual([out[0].x0, out[0].z0, out[0].x1, out[0].z1, out[0].roof], [36, 36, 44, 44, 3]); assert.equal(w.roofs(40, 100, 30, out), 0);
  Q.landmark({ id: 'row', name: 'Row', x: -300, z: -300, r: 40, build(b) { for (const [x, yaw] of [[0, 0], [30, 0], [12, Math.PI / 2], [-20, 0]]) b.roof(x, 0, 6, 2, yaw, 5); } });
  const v = Q.world(5); for (let i = -4; i < 0; i++) for (let j = -4; j < 0; j++) v.block(i, j);
  const near = Array.from({ length: 2 }, () => ({})), n = v.roofs(-300, -300, 40, near); assert.equal(n, 2);
  assert.deepEqual(near.map(o => [o.x0, o.x1, o.z0, o.z1].map(Math.round)), [[-306, -294, -302, -298], [-290, -286, -306, -294]], 'the nearest two, the second one turned');
});

test('what the story changed can be told to somebody who joins later', () => {
  const w = P.world(5), late = P.world(5); w.setLamp('street', false); w.door('door:0:0', { yaw: 1.2, solid: false }); late.tell(JSON.parse(JSON.stringify(w.story())));
  assert.equal(late.strength({ group: 'street' }), 0); const p = late.resolve({ x: 40, z: 44 }, .3); assert.ok(Math.abs(p.x - 40) + Math.abs(p.z - 44) < 1e-6, 'its door stands open too');
});

test('a block made in the worker brings its doors, lamps, roofs and light', () => {
  const far = P.world(5), near = P.world(5), names = [...P.PARTS.keys()], m = structuredClone(far.pack(0, 0, 2)), b = near.adopt(m, names), own = P.world(5), o = own.block(0, 0);
  assert.deepEqual(b.doors, o.doors); assert.deepEqual(b.lamps, o.lamps); assert.deepEqual(b.tied, o.tied); assert.deepEqual([...b.roofs], [...o.roofs]);
  assert.deepEqual(b.glow, own.glow(o, 2)); near.door('door:0:0', { solid: false }); assert.ok(near.clear(40, 44, .3));
});

test('the dead go round walls and through doors, and see only what can be seen', () => {
  const w = P.world(5), nav = P.nav(w), inside = { x: 40, z: 38 }, behind = { x: 40, z: 30 };
  assert.equal(nav.steer(behind, inside).far, Infinity, 'the room is shut'); assert.equal(nav.sees(behind, inside), false); assert.equal(nav.sees(behind, { x: 60, z: 30 }), true);
  w.door('door:0:0', { solid: false }); nav.steer(behind, inside); nav.settle(); const p = { ...behind }, out = {}; let steps = 0;
  for (; steps < 600 && Math.hypot(p.x - inside.x, p.z - inside.z) > .8; steps++) { nav.steer(p, inside, .4, out); const d = Math.hypot(out.x - p.x, out.z - p.z) || 1; p.x += (out.x - p.x) / d * .1; p.z += (out.z - p.z) / d * .1; w.resolve(p, .35); }
  assert.ok(steps < 400, `it took ${steps} steps, and stands at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  assert.equal(nav.steer(behind, inside, 1).far, Infinity, 'a big body does not fit through a door');
  assert.equal(nav.sees({ x: 40, z: 48 }, inside), true); assert.equal(nav.open(36, 40), false); assert.equal(nav.open(40, 40), true);
});

test('fields and light are cheap', t => {
  const w = P.world(5), nav = P.nav(w), b = w.block(0, 0); let t0 = performance.now(); for (let i = 0; i < 20; i++) { b.glow = null; w.glow(b, 2); } const bake = (performance.now() - t0) / 20;
  nav.steer({ x: 10, z: 10 }, { x: 40, z: 90 }); t0 = performance.now(); for (let i = 0; i < 40; i++) { nav.steer({ x: 10, z: 10 }, { x: 40 + i * 1.1, z: 90 }); nav.settle(); } const field = (performance.now() - t0) / 40;
  t0 = performance.now(); for (let i = 0; i < 1e4; i++) nav.steer({ x: 60 + i % 30, z: 60 }, { x: 82.9, z: 90 }); const look = (performance.now() - t0) / 1e4 * 1000;
  t.diagnostic(`a block's light ${bake.toFixed(1)} ms (in the worker), a field ${field.toFixed(2)} ms, a look ${look.toFixed(1)} us`); assert.ok(bake < 25 && field < 6 && look < 30);
});

test('every script of the boot order is checked, and is downloading before it is asked for', () => {
  const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const order = JSON.parse(read('public/boot.mjs').match(/BOOT_ORDER = (\[[^\]]+\])/)[1].replace(/'/g, '"')), page = read('public/index.html');
  const list = require('node:child_process').execFileSync(process.execPath, [path.join(root, 'scripts/check.mjs'), '--list'], { encoding: 'utf8' }).split('\n');
  for (const f of order) { assert.ok(list.includes('public/' + f), f + ' is not checked'); assert.ok(page.includes(`href="${f}" as="script"`), f + ' is not preloaded'); }
  const at = f => order.indexOf('plain/' + f + '.js');
  for (const [a, b] of [['world', 'light'], ['light', 'parts'], ['floor', 'ground'], ['horizon', 'sky'], ['sky', 'stream']]) assert.ok(at(a) >= 0 && at(a) < at(b), a + ' before ' + b);
});
