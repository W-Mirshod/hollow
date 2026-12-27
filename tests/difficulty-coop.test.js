// The same difficulty for two, three and four survivors (docs/DIFFICULTY.md): how many come and how tough the boss is for so
// many, that a partner is shown every creature the host has however full the fight is, and that every shot of a partner's
// counts. In real browsers: tests/difficulty-coop.spec.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../public/difficulty.js');
const PLAYERS = [1, 2, 3, 4], LAST = D.TIERS[3];

test('more survivors meet more, on every level, and a later level always more than the one before', () => {
  for (const n of PLAYERS) for (let i = 0; i < 4; i++) {
    const t = D.TIERS[i], many = D.crowd(t, 8, false, n), boss = D.boss(t, { hp: 100, damage: 45 }, n);
    if (n > 1) { assert.ok(many > D.crowd(t, 8, false, n - 1), `level ${i + 1}, ${n} survivors`); assert.ok(boss.hp > D.boss(t, { hp: 100, damage: 45 }, n - 1).hp); }
    if (i) { assert.ok(many > D.crowd(D.TIERS[i - 1], 8, false, n)); assert.ok(boss.hp > D.boss(D.TIERS[i - 1], { hp: 100, damage: 45 }, n).hp); }
    // Never more for each of them than for one alone: whoever plays with friends is not punished for it.
    assert.ok(many / n <= D.crowd(t, 8, false, 1)); assert.ok(boss.hp / n <= t.boss.hp);
    // One blow of the boss is the same for everybody, however many they are.
    assert.ok(Math.abs(boss.damage * D.hurt(t, n) - t.boss.blow) < 1e-9);
  }
});

/* ---------- a host and a partner, without a page ---------- */
const wire = d => JSON.parse(JSON.stringify(d));
// Open ground: all that the two levels which can be played without a picture ask of a world.
const field = () => {
  const made = new Map(), world = { lit: new Map(), doors: {}, changes: 0, gateOpen: false, strength: () => 1, setLamp() {}, door() {}, resolve: p => p, clear: () => true, blocks: () => false, grave: (x, z) => [Math.round(x / 7) * 7, Math.round(z / 7) * 7], round() {}, at: (x, z) => world.block(Math.floor(x / 128), Math.floor(z / 128)),
    block(bx, bz) { const k = bx + ' ' + bz; if (!made.has(k)) made.set(k, { bx, bz, x0: bx * 128, z0: bz * 128, lamps: [], doors: [], solids: [] }); return made.get(k); } }; return world;
};
const nothing = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : nothing(), apply: () => nothing(), set: () => true });
const NOBODY = { targets: [], players: 4, authoritative: false, pace: 1, tier: LAST, viewer: { x: 0, y: 0, z: 0 }, local: null };   // (what a partner's level is told each frame)
// Each map as { host, guest }: list() its creatures, spawn(i) one more of the common ones, boss() the boss of the level.
const MAPS = {
  async eclipse() {
    const { stage } = require('./helpers/eclipse-stage.js'), one = async () => (await stage({ seed: 5, tier: LAST, players: 4 })).level;
    const host = await one(), guest = await one(), at = { x: 0, z: 0 }; guest.update(.01, NOBODY);
    return { host, guest, list: l => [...l.enemies()], spawn: () => host.debug.riser('zombie', at, 9, 40), boss: () => host.debug.riser('colossus', at, 17, 24), kill: e => host.hit(e, 999) };
  },
  async city() {
    const C = require('../public/city.js'), root = '../node_modules/three/build/three.', THREE = await import(root + 'webgpu.js'), TSL = await import(root + 'tsl.js');
    globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => nothing(), style: {} }) }; globalThis.location ??= { href: 'http://127.0.0.1/' };
    const one = async mirror => {
      const scene = new THREE.Scene(), color = c => new THREE.Color(c), { warn, info } = console; scene.fog = new THREE.FogExp2(0, .01); console.warn = console.info = () => {};
      const c = C.create({ THREE, TSL, scene, camera: new THREE.PerspectiveCamera(70, 1.6, .1, 200), renderer: { toneMappingExposure: 1 }, sky: { visible: true }, lights: { hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight() }, lin: color, untone: color, physical: l => l, setLight() {}, label: () => new THREE.Mesh(), quality: () => 'high', tier: () => LAST, audio: () => null, voice() {}, local: () => ({ x: 0, y: 0, z: 150, yaw: 0 }), banner() {}, msg() {}, shake() {}, blood() {}, onKill() {}, myId: () => 'me', names: () => ['Ana'], hurt() {} });
      c.guest(mirror); c.build(7); c.show(); await c.load(); c.cheat('calm'); console.warn = warn; console.info = info; return c;
    };
    const host = await one(false), guest = await one(true); guest.update(.01, NOBODY); for (const e of host.bodies()) { e.state = 'dead'; e.deadT = 99; } let n = 0;
    return { host, guest, list: c => c.bodies(), spawn: () => host.qaSpawn('grinner', n++ % 9 - 4, 150 - n), boss: () => host.qaSpawn('brute', 0, 100), kill: e => host.hit(e, 999) };
  },
  async bloodeclipse() {
    const B = require('../public/bloodeclipse.js'), one = mirror => { const it = B.play({}); it.build(5, 'start', field()); it.guest(mirror); return it; }, host = one(false), guest = one(true); let n = 0;
    return { host, guest, list: it => it.bodies, spawn: () => host.spawn('shade', n++ * 3, 40, 'roam'), boss: () => host.spawn('eclipsed', 0, 60, 'roam'), kill: e => host.hit(e, 999) };
  },
  async heart() {
    const H = require('../public/heart.js'), one = mirror => { const it = H.play({}); it.build(5, field()); it.guest(mirror); return it; }, host = one(false), guest = one(true); let n = 0;
    return { host, guest, list: it => it.bodies, spawn: () => host.spawn('ashen', n++ * 3, 40, 'roam'), boss: () => host.spawn('mother', 0, 60, 'roam'), kill: e => host.hit(e, 999) };
  }
};
const standing = list => list.filter(e => !e.dead && e.state !== 'dead' && e.state !== 'down');
// (The Eclipse lets a crowd that appears at once in over several frames.)
const tell = m => { for (let i = 1; i < 9; i++) m.guest.apply(wire(m.host.frame()), i / 10); };

for (const [name, make] of Object.entries(MAPS)) {
  test(`${name}: at its fullest, with four survivors, a partner is shown every creature and the boss`, async () => {
    const m = await make(), many = D.crowd(LAST, 8, false, 4), fallen = [];
    // Some have just fallen and still lie there: they must not push the living out of the frame.
    for (let i = 0; i < 6; i++) fallen.push(m.spawn()); for (const e of fallen) if (e) m.kill(e);
    for (let i = 0; i < many; i++) m.spawn(); const boss = m.boss(); assert.ok(boss, 'no boss'); tell(m);
    const here = standing(m.list(m.host)).map(e => e.id), there = new Set(m.list(m.guest).filter(e => !e.dead).map(e => e.id)); assert.ok(here.length > many, `only ${here.length} came`);
    assert.ok(there.has(boss.id), 'the partner is not shown the boss');
    assert.deepEqual(here.filter(id => !there.has(id)), [], `${here.filter(id => !there.has(id)).length} of ${here.length} creatures are missing for the partner`);
    // (server.js drops a passing event of more than 4 KB without a word; round the frame go the room, the round and the clock)
    const long = JSON.stringify(m.host.frame()).length; assert.ok(long < 4000, `${long} bytes: too long for the wire`);
  });

  test(`${name}: a partner's shots at the first one still count after it has struck thirty-six others`, async () => {
    const m = await make(), first = m.spawn(), mirror = e => m.list(m.guest).find(q => q.id === e.id); assert.ok(first);
    const shoot = (e, damage) => { m.guest.hit(mirror(e), damage); m.host.applyHits('p1', wire(m.guest.report())); }; tell(m); shoot(first, .5);
    for (let wave = 0; wave < 3; wave++) { const all = []; for (let i = 0; i < 12; i++) all.push(m.spawn()); assert.ok(all.every(Boolean)); tell(m); for (const e of all) { assert.ok(mirror(e), 'a creature is missing for the partner'); shoot(e, .5); } for (const e of all) m.kill(e); tell(m); }
    const hp = first.hp; shoot(first, .5); assert.ok(Math.abs(hp - first.hp - .5) < 1e-6, `${(hp - first.hp).toFixed(1)} of .5 arrived`);
  });
}
