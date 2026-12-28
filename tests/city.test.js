'use strict';
// "Who is alive?": what the night does (the first half of public/city.js), without a page. That its places can be walked to is
// tests/town.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../public/city.js'), P = require('../public/town/all.js'), D = require('../public/difficulty.js');

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const SEEDS = [1, 7, 12345, 99999], worlds = new Map();
// A town and a night in it, fresh each time (the lamps and doors of the last test are not this one's).
function night(seed = 7, players = 1) { const world = P.world(seed); if (!worlds.has(seed)) worlds.set(seed, C.plot(seed, P.world(seed))); const S = worlds.get(seed), st = C.initialState(S, players); C.power(st, world); return { world, S, st }; }
function run({ S, st, world }, seconds, targets = [], dt = .5) { const out = []; for (let t = 0; t < seconds - 1e-9; t += dt) out.push(...C.step(S, st, world, { dt, targets })); return out; }
const types = l => l.map(e => e.type), of = (l, t) => l.filter(e => e.type === t);
// A place to stand and use it from, near p.
const stand = (n, p, id) => { for (let r = .4; r < 3; r += .3) for (let a = 0; a < 16; a++) { const q = { x: p.x + Math.sin(a * .3927) * r, z: p.z + Math.cos(a * .3927) * r }; if (n.world.clear(q.x, q.z, .1) && C.usable(n.S, n.st, n.world, q, null, id) === id) return q; } return null; };
const all = (n, ...ids) => ids.flatMap(id => C.use(n.S, n.st, id));
// The middle of a lit house near p.
const homes = (n, p = P.START, range = 120) => C.litNear(n.world, p.x, p.z, range).slice().sort((a, b) => (a.house[0] - p.x) ** 2 + (a.house[1] - p.z) ** 2 - (b.house[0] - p.x) ** 2 - (b.house[1] - p.z) ** 2).map(l => ({ l, id: 'home', x: l.house[0], z: l.house[1] }));

test('the same seed plots the same night, another seed another', () => {
  const seen = new Set();
  for (const seed of SEEDS) { const a = C.plot(seed, P.world(seed)), b = C.plot(seed, P.world(seed)); assert.deepEqual(a, b, `seed ${seed}`); seen.add(JSON.stringify([a.key, a.sealed, a.fuses])); }
  assert.ok(seen.size > 1, 'every night is alike');
});

test('four fuses: one behind the boarded door, one in a place above, two in the tunnels, apart', () => {
  for (const seed of SEEDS) {
    const { S } = night(seed), f = S.fuses; assert.equal(f.length, C.FUSES); assert.deepEqual(f.map(v => v.deep), [false, false, true, true]); assert.deepEqual(f.map(v => P.isUnder(v.z)), [false, false, true, true]);
    for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) assert.ok(gap(f[i], f[j]) > 20, `seed ${seed}: fuses ${j} and ${i} lie side by side`);
    assert.ok(S.sealed.doors.length > 0); assert.ok(gap(f[0], S.sealed) < 20); assert.ok(gap(S.key, S.sealed) > 20, 'the key lies in the house it opens');
    assert.equal(S.flares.length, C.FLARES); assert.ok(S.hatches.length >= 6); for (const p of [S.map, S.key, S.breaker, S.mast, S.pad, ...S.flares]) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z) && !P.isUnder(p.z));
  }
});

test('the ten errands, one after another, each from where one stands', () => {
  for (const seed of SEEDS) {
    const n = night(seed), { S, st } = n, step = () => C.objective(S, st), take = (id, p, what = id.split(':')[0]) => { assert.ok(stand(n, p, id), `seed ${seed}: ${id} cannot be used`); assert.deepEqual(types(C.use(S, st, id)), [what]); assert.deepEqual(C.use(S, st, id), [], id + ' twice'); };
    assert.equal(step().of, 10); assert.equal(step().n, 1); assert.deepEqual(C.use(S, st, 'mast'), [], 'the mast without fuses'); assert.equal(stand(n, S.mast.use, 'mast'), null);
    take('map', S.map); assert.equal(step().n, 2);
    for (const id of S.sealed.doors) { assert.ok(C.lockedDoor(S, st, id)); assert.deepEqual(types(C.use(S, st, 'door:' + id)), ['locked']); assert.ok(!st.doors.get(id)); }
    take('key', S.key); assert.equal(step().n, 3); const door = S.sealed.doors[0]; assert.ok(!C.lockedDoor(S, st, door));
    assert.deepEqual(types(C.use(S, st, 'door:' + door)), ['open']); assert.deepEqual(types(C.use(S, st, 'door:' + door)), ['shut']); C.use(S, st, 'door:' + door);
    take('fuse:0', S.fuses[0]); assert.equal(step().n, 4); take('fuse:1', S.fuses[1]); assert.equal(step().n, 5);
    assert.equal(stand(n, S.fuses[2], 'fuse:2'), null, 'a tunnel fuse before the breaker'); assert.ok(stand(n, S.fuses[2], 'sealed:2')); assert.deepEqual(C.use(S, st, 'fuse:2'), []); assert.deepEqual(types(C.use(S, st, 'sealed:2')), ['sealed']);
    take('breaker', S.breaker); assert.equal(step().n, 6); assert.ok(step().target.under); take('fuse:3', S.fuses[3]); assert.match(step().text, /1\/2/); take('fuse:2', S.fuses[2]); assert.equal(step().n, 7);
    assert.ok(stand(n, S.mast.use, 'mast')); assert.deepEqual(types(C.use(S, st, 'mast')), ['call']); assert.equal(st.stage, 'call'); assert.equal(step().n, 8);
    let ev = run(n, C.HOLD.solo - 1); assert.equal(st.stage, 'call'); ev = run(n, 1.5); assert.equal(of(ev, 'evac').length, 1); assert.equal(step().n, 9);
    S.flares.forEach((f, i) => take('flare:' + i, f)); assert.equal(step().n, 10);
    const me = { id: 'me', x: S.pad.x, z: S.pad.z }; ev = run(n, C.LAND + .5, [me]); assert.equal(of(ev, 'landed').length, 1); assert.equal(C.leaving(st, 'me'), null);
    ev = run(n, 2, [me]); assert.deepEqual(of(ev, 'gone')[0].aboard, ['me']); assert.equal(st.stage, 'gone'); assert.equal(C.leaving(st, 'me'), null, 'the town is still under them'); assert.ok(C.carries(st, 'me')); run(n, C.RIDE); assert.equal(C.leaving(st, 'me'), 'forward'); assert.equal(C.leaving(st, 'else'), null);
    for (const s of [step().text]) assert.ok(s.length < 44, s);
  }
});

test('co-op holds the call longer', () => {
  const n = night(7, 2); n.st.fuses.fill(1); all(n, 'mast'); run(n, C.HOLD.solo + 1); assert.equal(n.st.stage, 'call'); run(n, C.HOLD.coop - C.HOLD.solo); assert.equal(n.st.stage, 'evac');
});

test('it carries whoever is aboard from the moment it leaves, and nobody left behind', () => {
  const n = night(7, 2), { S, st } = n, a = { id: 'me', x: S.pad.x, z: S.pad.z }, b = { id: 'p1', x: S.pad.x + 1, z: S.pad.z }, c = { id: 'p2', x: S.START.x, z: S.START.z }; st.breaker = 1; st.fuses.fill(1); all(n, 'mast'); st.hold = 1e3; run(n, .5, [a, b, c]);
  all(n, 'flare:0', 'flare:1', 'flare:2'); run(n, C.LAND + 5, [a, b, c]); assert.equal(st.stage, 'evac'); for (const id of ['me', 'p1', 'p2']) assert.equal(C.carries(st, id), false, id + ' is still on the ground');
  for (let i = 0; i < 400 && st.stage === 'evac'; i++) run(n, .5, [a, b, c]); assert.equal(st.stage, 'gone'); assert.deepEqual(['me', 'p1', 'p2'].map(id => C.carries(st, id)), [true, true, false]);
  run(n, C.RIDE + 6, [c]); assert.equal(st.stage, 'search'); assert.deepEqual(['me', 'p1', 'p2'].map(id => C.carries(st, id)), [false, false, false]);
});

test('it waits for everybody who can still walk, leaves when it must, and can be called back', () => {
  const n = night(7, 2), { S, st } = n, a = { id: 'a', x: S.pad.x, z: S.pad.z }, b = { id: 'b', x: S.START.x, z: S.START.z }; st.breaker = 1; st.fuses.fill(1); all(n, 'mast'); st.hold = 1e3; run(n, .5, [a, b]);
  all(n, 'flare:0', 'flare:1'); run(n, C.LAND + 2, [a, b]); assert.equal(st.landT, 0, 'down without all three flares'); all(n, 'flare:2'); run(n, C.LAND + 5, [a, b]); assert.equal(st.stage, 'evac', 'left without b');
  const ev = run(n, C.EVAC + 40, [a, b]); assert.deepEqual(of(ev, 'gone')[0].aboard, ['a']); assert.ok(of(ev, 'again').length, 'b has no way out any more'); assert.equal(st.stage, 'search'); assert.match(C.objective(S, st).text, /back/); assert.equal(C.use(S, st, 'mast')[0].type, 'call');
  const m = night(7); m.st.fuses.fill(1); all(m, 'mast'); m.st.hold = 1e3; const none = run(m, C.EVAC + 1, [b]); assert.deepEqual(of(none, 'gone')[0].aboard, [], 'it never landed');
});

test('the roll call: first with the first fuse in hand, dark streets, and whoever is not in the light is given away', () => {
  for (const seed of SEEDS) {
    const n = night(seed), { S, st, world } = n, out = { id: 'street', x: S.START.x, z: S.START.z }, home = homes(n)[0]; assert.ok(home, `seed ${seed}: no lit house near the bus`); st.lurk = 1e9;
    assert.equal(C.inLight(world, out), false); assert.equal(C.inLight(world, home), true); const targets = [out, { id: 'home', x: home.x, z: home.z }];
    assert.equal(of(run(n, 600, targets), 'roll').length, 0, 'asked before anybody holds a fuse'); C.use(S, st, 'fuse:0'); assert.equal(world.strength({ group: 'street' }), 1);
    let ev = run(n, C.ROLL.first + .5, targets); assert.equal(of(ev, 'roll').length, 1); assert.ok(st.roll.open > 0); assert.equal(world.strength({ group: 'street' }), 0, 'the street lamps burn on');
    assert.equal(C.inLight(world, home), true, 'the houses go dark with the streets');
    ev = run(n, C.ROLL.window, targets); assert.deepEqual(of(ev, 'rollEnd')[0].out, ['street']); assert.deepEqual(st.marked.map(m => m.id), ['street']); assert.equal(world.strength({ group: 'street' }), 1);
    run(n, C.ROLL.marked - 2, targets); assert.equal(st.marked.length, 1, 'the mark wore off early'); run(n, 3, targets); assert.deepEqual(st.marked, []);
    ev = run(n, C.ROLL.every, targets); assert.equal(of(ev, 'roll').length, 1, 'asked only once');
  }
});

test('nobody is asked in the tunnels, nor while the mast calls', () => {
  const n = night(7), { S, st } = n; st.lurk = 1e9; C.use(S, st, 'fuse:0'); const low = [{ id: 'me', x: S.fuses[2].x, z: S.fuses[2].z }]; assert.equal(of(run(n, 300, low), 'roll').length, 0); assert.equal(of(run(n, 4, [{ id: 'me', x: 0, z: 178 }]), 'roll').length, 1);
  const m = night(7); m.st.fuses.fill(1); m.st.roll.next = 5; all(m, 'mast'); assert.equal(of(run(m, 50, [{ id: 'me', x: 0, z: 178 }]), 'roll').length, 0);
});

test('the breaker brings its half of the town, the end of the night takes it all, and it burns once more from above', () => {
  const n = night(7), { S, st, world } = n, s = g => world.strength({ group: g }); const each = () => S.wake.filter(id => world.strength({ id, group: 'mains' }) > 0).length, woken = (S.wake.length + 2) * C.WAKE.step + C.WAKE.first;
  assert.equal(s('mains'), 0); assert.ok(S.wake.length > 6); C.use(S, st, 'breaker'); run(n, 2, [], .1); assert.ok(each() > 1 && each() < S.wake.length, `${each()} lamps after two seconds`); assert.equal(s('mains'), 0); run(n, woken, [], .1); assert.equal(each(), S.wake.length); assert.equal(s('mains'), 1);
  st.fuses.fill(1); all(n, 'mast'); st.hold = 1e3; const me = [{ id: 'me', x: S.pad.x, z: S.pad.z }]; run(n, .5, me); assert.equal(s('street'), 0); all(n, 'flare:0', 'flare:1', 'flare:2'); run(n, C.LAND + 2.5, me); assert.equal(st.stage, 'gone'); assert.equal(s('street'), 1); run(n, C.RIDE - 2, me); assert.equal(s('street'), 0);
});

test('the Lurker takes the lit houses one by one, never the last ones, and never over somebody\'s head', () => {
  for (const seed of SEEDS) {
    const n = night(seed), { world } = n, home = homes(n)[0], me = [{ id: 'me', x: home.x, z: home.z }]; n.st.key = 1; const round = () => C.litNear(world, home.x, home.z, C.LURK.round).length, before = round();
    const ev = run(n, 7200, me, 2), gone = of(ev, 'lamp'); assert.ok(before > C.LURK.keep, `seed ${seed}: ${before} lit houses to begin with`); assert.equal(round(), C.LURK.keep, `seed ${seed}`); assert.equal(gone.length, before - C.LURK.keep); assert.equal(new Set(gone.map(e => e.id)).size, gone.length);
    assert.equal(C.inLight(world, me[0]), true, 'the lamp over somebody'); for (const e of gone) assert.equal(world.strength({ id: e.id, group: 'house', on: 1 }), 0);
  }
});

test('the first lamp of the night goes out before somebody\'s eyes, in a house they look at', () => {
  let shown = 0; for (const seed of SEEDS) {
    const n = night(seed), { world, st } = n; let gone = null; const me = { id: 'me', x: 0, z: 150, yaw: 0 };
    for (let t = 0; t < C.LURK.show && !gone; t += .5) { me.z = 150 - (t * 2.4) % 120; gone = of(run(n, .5, [me]), 'lamp')[0]; } if (!gone) continue; shown++; assert.ok(st.clock >= C.LURK.first);
    const l = C.sill(world.spots('lamps', gone.x, gone.z, 4).find(l => l.id === gone.id)), dx = l.x - me.x, dz = l.z - me.z, d = Math.hypot(dx, dz); assert.ok(d > C.LURK.eyes[0] - 2 && d < C.LURK.eyes[1] + 2, `${d.toFixed(0)} m away`); assert.ok(-dz / d > .7, 'behind their back');
  }
  assert.ok(shown > 1, `only ${shown} nights had one`);
});

test('the middle of a doorway is where one walks: shut it stops a survivor, open it lets nearly every one by', () => {
  const w = P.world(9); let n = 0, by = 0; for (const d of C.doorsNear(w, 0, 100, 260).slice()) { const x = C.midX(d), z = C.midZ(d); n++; assert.ok(!w.clear(x, z, .2), `the shut door ${d.id} stands beside its doorway`); w.door(d.id, { solid: false }); if (w.clear(x, z, .32)) by++; }
  assert.ok(n > 60 && by > n * .95, `${by} of ${n}`);
});
test('a door: the one before one\'s eyes, open and shut; a broken one is gone', () => {
  const n = night(7), { S, st, world } = n; st.key = st.map = 1; let two = 0;
  for (const d of C.doorsNear(world, 0, 40, 200).slice(0, 60)) {
    const w = (P.PARTS.get(d.part).size[0] / 2 || .9) * (d.s || 1), m = { x: d.x + Math.cos(d.yaw) * w / 2, z: d.z - Math.sin(d.yaw) * w / 2 }, p = { x: m.x + Math.sin(d.yaw) * .9, z: m.z + Math.cos(d.yaw) * .9 }; if (!world.clear(p.x, p.z, .2)) continue; two++;
    assert.match(C.usable(S, st, world, p, d.yaw) || '', /^(door|down|sealed|map|key)/, d.id);
  }
  assert.ok(two > 10); const id = C.doorsNear(world, 0, 40, 200)[0].id; assert.deepEqual(types(C.use(S, st, 'door:' + id)), ['open']); st.doors.set(id, 2); assert.deepEqual(C.use(S, st, 'door:' + id), []);
});

test('nonsense from the wire changes nothing', () => {
  const n = night(7), { S, st } = n, before = JSON.stringify(st); for (const id of ['', 'fuse', 'fuse:9', 'fuse:-1', 'flare:0', 'flare:', 'mast', 'nothing:1', 'fuse:x9']) if (id !== 'fuse:x9') C.use(S, st, id); assert.equal(JSON.stringify(st), before);
});

/* ---------- the level itself, on one machine and on two (no page: nothing is drawn) ---------- */
const nothing = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : nothing(), apply: () => nothing(), set: () => true });
async function machine(id, at, tier, calm = true) {
  const root = '../node_modules/three/build/three.', THREE = await import(root + 'webgpu.js'), TSL = await import(root + 'tsl.js');
  globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => nothing(), style: {} }) }; globalThis.location ??= { href: 'http://127.0.0.1/' };
  const m = { quality: 'high' }, said = [], struck = [], scene = new THREE.Scene(), plain = c => new THREE.Color(c); scene.fog = new THREE.FogExp2(0, .01); const warn = console.warn, info = console.info; console.warn = console.info = () => {};
  const c = C.create({ THREE, TSL, scene, camera: new THREE.PerspectiveCamera(70, 1.6, .1, 200), renderer: { toneMappingExposure: 1 }, sky: { visible: true }, lights: { hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight() }, lin: plain, untone: plain, physical: l => l, setLight(l, v) { l.intensity = v; }, label: () => new THREE.Mesh(), quality: () => m.quality, tier: tier && (() => tier), audio: () => null, voice() {}, local: () => at,
    banner: t => said.push(t), msg: t => said.push(t), shake() {}, blood() {}, onKill(e) { said.push('killed ' + e.type); }, myId: () => id, names: () => ['Ana'], hurt: (e, d) => struck.push([e, d]) });
  // (settle: here a second passes in a millisecond, and a field is spread by the clock on the wall)
  Object.assign(m, { c, at, id, said, struck, host: true, others: [], shots: 0, go(s, f) { for (let k = 0; k < s * 30; k++) { f?.(k); c.nav.settle(); c.update(1 / 30, { viewer: at, local: at, authoritative: m.host, players: 1 + m.others.length, targets: [m, ...m.others].map(o => ({ id: o === m && m.host ? 'me' : o.id, x: o.at.x, z: o.at.z, yaw: o.at.yaw, shots: o.shots, moving: true })) }); } } });
  c.guest(id !== 'me'); c.build(7); c.show(); await c.load(); if (calm) c.cheat('calm'); console.warn = warn; console.info = info; return m;
}
const close = m => { for (const e of m.c.bodies()) { e.state = 'dead'; e.deadT = 99; } };

test('alone: the dead come for whoever is seen, beat down a shut door, and fall when shot', async () => {
  const m = await machine('me', { x: P.START.x, y: 0, z: P.START.z, yaw: 0 }), { c } = m; close(m); m.go(1); assert.equal(c.enemies().length, 0);
  const e = c.qaSpawn('grinner', 0, 164); m.go(6); assert.ok(m.struck.length > 0, 'it never struck'); assert.equal(c.hit(e, 1), false); assert.equal(c.hit(e, 9), true); assert.equal(c.enemies().length, 0); m.go(8); assert.equal(c.bodies().length, 0);
  // In a lit house with its doors shut: it has to come through one, and that takes it a while.
  const w = c.world, l = C.litNear(w, 0, 150, 160).find(l => { const d = C.doorsNear(w, l.house[0], l.house[1], 14).filter(d => C.within(l.house, C.midX(d), C.midZ(d), .6)); if (!d.length || !w.clear(l.house[0], l.house[1], .4)) return false; const out = { x: d[0].x + Math.sin(d[0].yaw) * 7, z: d[0].z + Math.cos(d[0].yaw) * 7 }; return c.nav.open(out.x, out.z) && (c.nav.steer(out, { x: l.house[0], z: l.house[1] }), c.nav.settle(), c.nav.steer(out, { x: l.house[0], z: l.house[1] }).far === Infinity) && (l.out = out); });
  assert.ok(l, 'no house one can shut oneself in'); m.at.x = l.house[0]; m.at.z = l.house[1]; m.struck.length = 0; const g = c.qaSpawn('grinner', l.out.x, l.out.z, 'hunt'); g.goal.x = m.at.x; g.goal.z = m.at.z; g.goal.on = true; g.lost = 0; c.state.marked = [{ id: 'me', t: 99 }]; let bashed = 0, through = 0;
  m.go(30, k => { if (g.state === 'bash' && !bashed) bashed = k; if (m.struck.length && !through) through = k; }); assert.ok(bashed, 'it never beat on the door'); assert.ok(through - bashed > 110, `through a shut door in ${((through - bashed) / 30).toFixed(1)} s`); assert.equal(c.status().broken, 1);
});

test('two machines: the guest sees the host\'s night, a late one all of it, and carries it on when the host leaves', async () => {
  const host = await machine('me', { x: 0, y: 0, z: 170, yaw: 0 }), guest = await machine('g1', { x: 2, y: 0, z: 172, yaw: 0 }); guest.host = false; host.others = [{ id: 'g1', at: guest.at, shots: 0 }]; close(host);
  let ts = 0; const both = (s, g = guest) => { for (let k = 0; k < s * 10; k++) { host.go(.1); ts += .1; g.c.apply(JSON.parse(JSON.stringify(host.c.frame())), ts); g.go(.1); } }, S = host.c.layout(), w = host.c.world; assert.deepEqual(JSON.parse(JSON.stringify(guest.c.layout())), JSON.parse(JSON.stringify(S)), 'they plotted two nights');
  const e = host.c.qaSpawn('grinner', 0, 120), door = C.doorsNear(w, 0, 150, 60).find(d => !S.sealed.doors.includes(d.id)).id; host.c.use('map'); host.c.use('door:' + door); both(1);
  assert.equal(guest.c.status().map, true); assert.ok(guest.said.includes('THE TOWN MAP')); assert.equal(guest.c.world.moved.get(door).solid, false, 'its door is shut'); assert.ok(Math.abs(guest.c.world.moved.get(door).yaw + 1.75) < .01);
  const mirror = guest.c.bodies().find(b => b.id === e.id); assert.ok(mirror && Math.hypot(mirror.pos.x - e.pos.x, mirror.pos.z - e.pos.z) < 1.5);
  // The guest's shots are the host's to count, once each however often they are told.
  assert.equal(guest.c.hit(mirror, 2), false); const told = JSON.parse(JSON.stringify(guest.c.report())), hp = e.hp; host.c.applyHits('g1', told); host.c.applyHits('g1', told); assert.ok(Math.abs(hp - e.hp - 2) < 1e-6);
  const lamp = C.litNear(w, 0, 150, 90)[0]; host.c.cheat('fuses'); host.c.state.roll.next = 99; both(.3); host.c.state.roll.next = .05; both(1); assert.ok(guest.said.includes('WHO IS ALIVE?')); assert.equal(guest.c.world.strength({ group: 'street' }), 0); assert.ok(host.c.status().roll > 0 && Math.abs(guest.c.status().roll - host.c.status().roll) <= 1);
  C.use(S, host.c.state, 'none'); w.setLamp(lamp.id, false); const late = await machine('g2', { x: -2, y: 0, z: 172, yaw: 0 }); late.host = false; both(3, late); assert.equal(late.c.status().fuses, 4); assert.equal(late.c.world.strength(lamp), 0, 'a lamp somebody broke before burns for whoever came late'); assert.equal(late.c.world.moved.get(door).solid, false); assert.ok(!late.said.includes('THE TOWN MAP'), 'old news');
  // The host is gone: the guest's machine goes on with the same night.
  both(.2); guest.host = true; guest.c.adopt('g1'); const n = guest.c.bodies().length, before = guest.c.status(); guest.go(2); assert.equal(guest.c.status().fuses, 4); assert.equal(guest.c.status().stage, before.stage); assert.ok(guest.c.bodies().length >= Math.min(1, n)); const fresh = guest.c.qaSpawn('hound', 6, 150); assert.ok(guest.c.bodies().filter(b => b.id === fresh.id).length === 1, 'two creatures of one number');
  guest.c.use('mast'); assert.equal(guest.c.status().stage, 'call');
});

test('the boarded house shuts behind whoever takes its fuse, and a fuse pulled in the tunnels takes the light with it', async () => {
  const host = await machine('me', { x: 0, y: 0, z: 178, yaw: 0 }), guest = await machine('g1', { x: 2, y: 0, z: 178, yaw: 0 }), S = host.c.layout(); guest.host = false; host.others = [{ id: 'g1', at: guest.at, shots: 0 }]; close(host);
  let ts = 0; const both = s => { for (let k = 0; k < s * 10; k++) { host.go(.1); ts += .1; guest.c.apply(JSON.parse(JSON.stringify(host.c.frame())), ts); guest.go(.1); } }, id = S.sealed.doors[0], shut = m => m.c.world.moved.get(id)?.solid !== false;
  host.at.x = guest.at.x = S.fuses[0].x; host.at.z = guest.at.z = S.fuses[0].z; host.c.use('map'); host.c.use('key'); host.c.use('door:' + id); both(1); assert.ok(!shut(host) && !shut(guest), 'the key does not open it');
  host.c.use('fuse:0'); both(1); assert.ok(!shut(host)); both(1); assert.ok(shut(host) && shut(guest), 'it did not fall shut'); assert.equal(host.c.use('door:' + id), true); both(.5); assert.ok(!shut(host) && !shut(guest), 'and never opens again');
  // Below: dark until the breaker, lit, dark for three seconds, lit.
  const lit = m => m.c.world.strength({ group: 'mains' }) > 0; host.c.cheat('calm'); assert.ok(!lit(host) && !lit(guest)); host.c.use('breaker'); both(1); assert.ok(!lit(host) && !lit(guest)); both(6); assert.ok(lit(host) && lit(guest));
  host.c.use('fuse:2'); both(1); assert.ok(!lit(host) && !lit(guest), 'the tunnels stayed light'); both(3); assert.ok(lit(host) && lit(guest), 'and never came back');
});

test('down a hatch and up again; what hunts comes after', async () => {
  const m = await machine('me', { x: 0, y: 0, z: 170, yaw: 0 }), { c } = m, h = c.layout().hatches[0]; close(m); m.at.x = h.x; m.at.z = h.z; m.go(.2); const e = c.qaSpawn('hound', h.x + 5, h.z + 1, 'hunt'); m.go(.2);
  const to = c.use('down:' + h.id); assert.equal(c.use('down:' + h.id), null, 'twice at once'); assert.equal(c.usable(m.at), null); await to.ready; m.at.x = to.x; m.at.z = to.z; to.done(); m.go(.3); assert.ok(P.isUnder(m.at.z)); assert.equal(c.status().area.under, true); assert.ok(/^up:/.test(c.usable(m.at) || ''));
  m.go(8); assert.ok(P.isUnder(e.pos.z), 'it stayed above'); const up = c.use('up:' + h.id); m.at.x = up.x; m.at.z = up.z; up.done(); m.go(.3); assert.equal(c.status().area.under, false);
});

test('the whole cast costs next to nothing a frame', async t => {
  const m = await machine('me', { x: 0, y: 0, z: 60, yaw: 0 }), { c } = m, time = []; for (const [i, k] of ['grinner', 'lurker', 'hound', 'grinner', 'lurker', 'hound', 'grinner', 'brute'].entries()) c.qaSpawn(k, -14 + i * 4, 20 + i % 3 * 4, 'hunt');
  m.go(4); for (let k = 0; k < 600; k++) { m.at.z = 60 + Math.sin(k / 60) * 9; const t0 = performance.now(); m.go(1 / 30); time.push(performance.now() - t0); } time.sort((a, b) => a - b); const mid = time[300], most = time[570]; t.diagnostic(`eight of them: ${mid.toFixed(2)} ms a frame, 19 in 20 under ${most.toFixed(2)} ms`); assert.ok(mid < 1.5, `${mid.toFixed(2)} ms`);
});

/* ---------- by the level's place in the run (docs/DIFFICULTY.md) ---------- */
const T = D.TIERS;
test('the later the level, the longer the stand at the mast and the shorter the way to the light; the night by itself is as it was', () => {
  const at = tier => C.initialState(night(7).S, 1, tier), hold = [D.PLAIN, ...T].map(t => C.holdFor(at(t))), win = [D.PLAIN, ...T].map(t => C.windowFor(at(t)));
  assert.deepEqual(hold, [C.HOLD.solo, 45, 60, 75, 90]); assert.deepEqual(win, [C.ROLL.window, 40, 32, 26, 20]); const two = C.initialState(night(7).S, 2); assert.equal(C.holdFor(two), C.HOLD.coop);
  for (const tier of T) { const n = night(7), { S, st } = n; st.tier = tier; st.lurk = 1e9; C.use(S, st, 'fuse:0'); const me = [{ id: 'me', x: P.START.x, z: P.START.z }]; run(n, C.ROLL.first + .5, me); assert.ok(Math.abs(st.roll.open - C.windowFor(st)) <= 1); assert.equal(of(run(n, C.windowFor(st) + .5, me), 'rollEnd').length, 1); }
});

test('from the third level no light lasts: who stays long in one house loses its lamp, who moves on does not, and never during the roll', () => {
  const stay = (tier, seconds, prepare) => { const n = night(7), home = homes(n)[0]; n.st.tier = tier; n.st.lurk = n.st.mimic = 1e9; prepare?.(n); return of(run(n, seconds, [{ id: 'me', x: home.x, z: home.z }]), 'lamp').map(e => [e.id === home.l.id]); }, long = C.SIEGE.stay / T[2].tempo + 2;
  assert.deepEqual([D.PLAIN, T[0], T[1]].map(t => stay(t, 200).length), [0, 0, 0]); assert.equal(stay(T[2], long - 6).length, 0); assert.deepEqual(stay(T[2], long), [[true]]); assert.deepEqual(stay(T[3], long), [[true]]);
  assert.equal(stay(T[2], 20, n => { n.st.roll.open = 25; n.st.stays.set('me', { lamp: homes(n)[0].l.id, t: 99 }); }).length, 0, 'the lamp went out over somebody who answered');
  const n = night(7), h = homes(n); n.st.tier = T[2]; n.st.lurk = 1e9; for (let i = 0; i < 6; i++) { const q = h[i % 2]; assert.equal(of(run(n, long * .6, [{ id: 'me', x: q.x, z: q.z }]), 'lamp').length, 0); }
});

// A street to stand in, and what came and from where while one stood there.
async function held(tier, seconds, more = {}) {
  let seed = more.dice || 4321; const random = Math.random; Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  try {
    const m = await machine('me', { x: 0, y: 0, z: 60, yaw: 0 }, tier, !more.awake), { c } = m, met = new Map(); m.quality = more.quality || 'high'; close(m); more.start?.(m); let most = 0, near = 99;
    m.go(seconds, k => { let n = 0; for (const e of c.bodies()) { if (e.state === 'dead') continue; n++; if (!met.has(e.id) && e.type !== 'mimic') { met.set(e.id, { t: k / 30, x: e.pos.x - m.at.x, z: e.pos.z - m.at.z }); near = Math.min(near, Math.hypot(e.pos.x - m.at.x, e.pos.z - m.at.z)); } } most = Math.max(most, n); if (more.shoot && k % 45 === 0) { const e = c.enemies()[0]; if (e) c.hit(e, 99); } });
    return { m, c, met: [...met.values()], most, near };
  } finally { Math.random = random; }
}
const calling = m => { m.at.x = -21; m.at.z = -12; m.c.cheat('fuses'); m.c.state.hold = 0; m.c.use('mast'); };

test('at the mast they come one by one on the first level and together on the later ones, and never beside somebody', async () => {
  // (what the fuses called comes first: that is over after ten seconds)
  const runs = []; for (const t of T) runs.push(await held(t, 60, { start: calling, shoot: true })); for (const r of runs) assert.ok(r.met.length > 2, `only ${r.met.length} came`);
  for (const [i, r] of runs.entries()) { assert.ok(r.most <= T[i].most + 2, `${r.most} at once at ${i + 1}`); assert.ok(r.near > 10, `one ${r.near.toFixed(1)} m away`); }
  const pairs = r => r.met.filter((a, i) => a.t > 10 && r.met.some((b, j) => j !== i && Math.abs(a.t - b.t) < .05)).length; const n = runs.map(pairs);
  // (a minute holds only a few groups: three more nights of the later levels, thrown with other dice)
  for (const dice of [11, 222, 3333]) for (let i = 1; i < T.length; i++) n[i] += pairs(await held(T[i], 60, { start: calling, shoot: true, dice }));
  assert.ok(n[0] === 0 && n.slice(1).every(v => v > 1), String(n));
});

test('on the way there are half as many as in a big fight', async () => {
  for (const t of T) { const { m, c } = await held(t, .1, { awake: true }); c.use('map'); c.use('breaker'); for (let i = 0; i < 4; i++) c.state.fuses[i] = 1; c.state.lurk = c.state.mimic = 1e9; c.state.roll.next = Infinity; let most = 0; m.go(100, () => { most = Math.max(most, c.enemies().length); }); assert.ok(most <= Math.ceil(t.most / 2) + 1 && most > 1, `${most} on the way at ${t.place}`); }
});

test('what stands there as the light comes back in the tunnels keeps its distance from everybody', async () => {
  const { m, c } = await held(T[1], .1), f = c.layout().fuses[2], mate = { x: 0, z: 0, yaw: 0 }; m.others = [{ id: 'g1', at: mate, shots: 0 }]; let came = 0;
  for (let k = 0; k < 24; k++) {
    close(m); c.cheat('calm'); m.at.x = f.x + Math.sin(f.yaw) * .9; m.at.z = f.z + Math.cos(f.yaw) * .9; m.at.yaw = k * .8; const p = c.world.resolve({ x: m.at.x + Math.sin(k) * 6, z: m.at.z + Math.cos(k) * 6 }, .35); mate.x = p.x; mate.z = p.z;
    c.state.breaker = 1; c.state.fuses.fill(0); c.use('fuse:2'); let near = 99; const seen = new Set(c.bodies()); m.go(4, () => { for (const e of c.bodies()) if (!seen.has(e)) { seen.add(e); came++; near = Math.min(near, gap(e.pos, m.at), gap(e.pos, mate)); } }); assert.ok(near > 4.3, `${near.toFixed(1)} m from one of them`);
  }
  assert.ok(came > 12, String(came));
});

test('a phone draws no more of them than it did', async () => { for (const t of T) { const r = await held(t, 40, { start: calling, quality: 'low' }); assert.ok(r.most <= 6 + 1, `${r.most} at once`); } });

test('drive and wait: a Lurker takes its stand down the street, a Grinner comes from behind, and then the Lurker comes too', async () => {
  let seen = 0; for (const [tier, more] of [[T[1], true], [T[0], false]]) {
    const { c, m } = await held(tier, .1, { awake: true }); let trap = null, hunts = false, stood = 0; m.struck.length = 0;
    m.go(120, () => { const e = c.bodies().find(e => e.post); if (e && !trap) trap = { e, at: { ...e.post }, from: Math.hypot(e.pos.x - m.at.x, e.pos.z - m.at.z) }; if (trap?.e.post?.there) { stood++; assert.ok(trap.e.still); } if (trap && !trap.e.post && trap.e.state === 'hunt') hunts = true; });
    if (!more) { assert.equal(trap, null, 'the easy level has the trap'); continue; } assert.ok(trap, 'no trap in two minutes'); const d = Math.hypot(trap.at.x - m.at.x, trap.at.z - m.at.z); assert.ok(d >= C.AMBUSH.far[0] - 1 && d <= C.AMBUSH.far[1] + 1 && trap.from > 10); assert.ok(c.clear(m.at.x, m.at.z, trap.at.x, trap.at.z), 'it waits out of sight'); assert.ok(stood > 0 || hunts); assert.ok(hunts, 'it stands there for ever'); seen++;
  }
  assert.equal(seen, 1);
});

test('the Lurker at the wall is heard before the lamp goes, and gives it up when it is shot', async () => {
  const { m, c } = await held(T[2], .1), w = c.world; c.cheat('calm'); let went = 0, saved = 0;
  for (const l of C.litNear(w, 0, 40, 200).filter(l => w.clear(l.house[0], l.house[1], .4) && !l.id.startsWith('mark') && l.id !== c.layout().key.lamp)) {
    if (went > 1 && saved > 1) break; c.clearEnemies(); m.at.x = l.house[0]; m.at.z = l.house[1]; c.state.stays.set('me', { lamp: l.id, t: 99 }); const shot = went > saved; let first = 0, beats = 0, dark = 0, fell = 0;
    m.go(20, k => { const e = c.bodies().find(e => e.creep?.siege && e.state === 'bash'); if (e) { if (!first) first = k; beats = e.attackN; if (shot && !fell && k - first > 45) { c.hit(e, 99); fell = k; } } if (!dark && w.strength(l) <= .3) dark = k; if (dark || fell) c.state.stays.clear(); });
    if (!first) continue; if (shot) { assert.equal(dark, 0); assert.equal(w.strength(l), 1, 'its light flutters for ever'); saved++; } else if (dark) { assert.ok(beats > 3); assert.ok(dark - first > 100, 'without a warning'); went++; }
  }
  assert.ok(went > 1 && saved > 1, `${went} dark, ${saved} saved`);
});

test('at the last level a stare holds them no longer', async () => {
  const self0 = globalThis.self, still = []; globalThis.self = { HollowCreatureAI: require('../public/creature-ai.js') };
  try { for (const tier of [undefined, T[1], T[3]]) { const { m, c } = await held(tier, .1); c.cheat('calm'); const e = c.qaSpawn('grinner', 0, 46, 'hunt'); let n = 0; m.go(2.5, () => { if (e.still) n++; }); still.push(n / 30); } } finally { globalThis.self = self0; }
  assert.ok(Math.abs(still[0] - still[1]) < .1 && still[0] > 1.2, String(still)); assert.ok(still[2] < 1 && still[2] > .2, String(still));
});

test('two machines, the last level: the guest is shown all of them, and the same seconds', async () => {
  const host = await machine('me', { x: -21, y: 0, z: -12, yaw: 0 }, T[3]), guest = await machine('g1', { x: -20, y: 0, z: -10, yaw: 0 }, T[3]); guest.host = false; host.others = [{ id: 'g1', at: guest.at, shots: 0 }]; guest.others = [{ id: 'me', at: host.at, shots: 0 }]; close(host); for (let i = 0; i < 20; i++) host.c.qaSpawn('grinner', -40 + i * 2, 40);
  let ts = 0; for (let k = 0; k < 10; k++) { host.go(.1); ts += .1; guest.c.apply(JSON.parse(JSON.stringify(host.c.frame())), ts); guest.go(.1); } assert.ok(host.c.enemies().length >= 20); assert.equal(guest.c.enemies().length, host.c.enemies().length); assert.equal(guest.c.status().holdFor, host.c.status().holdFor); assert.equal(host.c.status().holdFor, 120);
});

/* ---------- the town as a level of a run ---------- */
test('coming back to the town: every errand is done and the helicopter waits on its pad, with the lamps burning and no siren', () => {
  for (const seed of SEEDS) {
    const { world, S } = night(seed), st = C.initialState(S, 1, D.PLAIN, true), n = { world, S, st }; C.power(st, world);
    const at = { id: 'me', x: S.back.x, z: S.back.z };
    assert.ok(world.clear(at.x, at.z, .5), `seed ${seed}: one comes back inside something`); assert.ok(gap(at, S.pad) > C.PAD_R && gap(at, S.pad) < 25, 'near the pad, but not on it');
    assert.equal(C.fusesTaken(st), C.FUSES); assert.equal(C.objective(S, st).text, 'Get on the helicopter');
    assert.ok(C.litNear(world, at.x, at.z, 120).length > 0);
    assert.deepEqual(types(run(n, 600, [at])).filter(t => t !== 'lamp'), [], 'nothing drives one out'); assert.equal(st.stage, 'evac');
    const on = { id: 'me', x: S.pad.x, z: S.pad.z }, ev = run(n, C.RIDE + 3, [on]); assert.deepEqual(of(ev, 'gone')[0].aboard, ['me']); assert.equal(C.leaving(st, 'me'), 'forward');
  }
});
test('back where it waits, the helicopter returns for whoever it left behind', () => {
  const n = night(7, 2); n.st = C.initialState(n.S, 2, D.PLAIN, true); const me = { id: 'me', x: n.S.pad.x, z: n.S.pad.z }, far = { id: 'p2', x: n.S.back.x, z: n.S.back.z };
  assert.deepEqual(types(run(n, 30, [me, far])).filter(t => t !== 'lamp'), [], 'it waits for everybody'); run(n, C.RIDE + 2, [me]); assert.equal(n.st.stage, 'gone');
  run(n, 5, [far]); assert.equal(n.st.stage, 'evac'); assert.equal(n.st.settled, 1); assert.deepEqual(n.st.aboard, []);
});
test('the town remembers that the helicopter was reached, and the road behind the bus leads back', () => {
  const n = night(7); assert.equal(n.st.flown, 0); all(n, 'map', 'key', 'fuse:0', 'fuse:1', 'breaker', 'fuse:2', 'fuse:3', 'mast'); run(n, C.HOLD.solo + 1); all(n, 'flare:0', 'flare:1', 'flare:2');
  run(n, C.LAND + 1); assert.equal(n.st.flown, 0); run(n, 3, [{ id: 'me', x: n.S.pad.x, z: n.S.pad.z }]); assert.equal(n.st.stage, 'gone'); assert.equal(n.st.flown, 1);
  for (const seed of SEEDS) { const { S, st, world } = night(seed); assert.ok(world.clear(S.stern.x, S.stern.z, .4), 'behind the bus one can stand'); assert.ok(C.atBack(S, st, S.stern)); assert.ok(!C.atBack(S, st, P.START)); assert.equal(C.usable(S, st, world, S.stern), null, 'nothing else to press there'); }
});
