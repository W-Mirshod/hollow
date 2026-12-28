'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('../public/heart.js');
const P = require('../public/abyss/map.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const types = list => list.map(e => e.type), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const run = (st, seconds, targets = [], players = 1, dt = .05) => { const out = []; for (let t = 0; t < seconds - 1e-6; t += dt) out.push(...H.step(st, { dt, targets, players })); return out; };
const opened = seed => { const st = H.initialState(seed); H.use(st, 'key'); H.use(st, 'door'); return st; };
const S = H.SITES, bell = k => S.bells[k];

// Open ground with a few round pillars: all that play() asks of a world.
function field(pillars = []) {
  const hit = (x, z, r) => pillars.find(p => Math.hypot(x - p.x, z - p.z) < p.r + r - 1e-9);
  const world = {
    lamps: {}, doors: {}, gateOpen: false, setLamp(id, on) { this.lamps[id] = +on; }, door(id, how) { this.doors[id] = { ...this.doors[id], ...how }; },
    resolve(p, r) { const o = hit(p.x, p.z, r); if (o) { const d = Math.hypot(p.x - o.x, p.z - o.z) || 1; p.x = o.x + (p.x - o.x) / d * (o.r + r); p.z = o.z + (p.z - o.z) / d * (o.r + r); } return p; },
    clear: (x, z, r) => !hit(x, z, r), blocks: (x, y, z) => !!hit(x, z, 0), grave: (x, z) => [Math.round(x / 7) * 7, Math.round(z / 7) * 7]
  };
  // (its blocks, for the engine's nav.js: a block's solids are [x, z, radius, half sizes, turn, bottom, top] from its corner)
  const made = new Map();
  world.changes = 0; world.round = () => {}; world.at = (x, z) => world.block(Math.floor(x / 128), Math.floor(z / 128));
  world.block = (bx, bz) => { const k = bx + ' ' + bz; if (!made.has(k)) made.set(k, { bx, bz, x0: bx * 128, z0: bz * 128, solids: pillars.flatMap(p => [p.x - bx * 128, p.z - bz * 128, p.r, 0, 0, 1, 0, 0, 9]) }); return made.get(k); };
  return world;
}
const survivor = (x, z, more) => ({ x, z, yaw: 0, id: 'me', local: true, moving: false, ...more });
// A level under way: the door open, everybody where they are said to be.
function level(targets, { seed = 5, world = field(), ...hooks } = {}) {
  const events = [], it = H.play({ moment: ev => events.push(ev), ...hooks }); it.build(seed, world); it.update(.01, { targets, players: targets.length }); it.use('key'); it.use('door');
  const go = (seconds, ctx = {}, each) => { for (let t = 0; t < seconds; t += .05) { it.update(.05, { targets, players: targets.length, ...ctx }); if (each) each(t); } };
  return { it, world, events, go, targets };
}
const upright = it => it.bodies.filter(e => e.state !== 'dead');

test('the key is in the dead conductor\'s hand, and nothing else can be done before the door is open', () => {
  const st = H.initialState(5);
  assert.equal(H.areaOf(H.START.x, H.START.z), 'narthex'); assert.equal(H.areaOf(S.key.x, S.key.z), 'narthex');
  assert.equal(H.usable(st, H.DOOR), 'door'); assert.deepEqual(types(H.use(st, 'door')), ['locked']); assert.equal(st.door, false);
  assert.equal(H.usable(st, S.key), 'key'); assert.equal(H.usable(st, bell(0)), null);
  assert.deepEqual(types(H.use(st, 'key')), ['key']); assert.deepEqual(types(H.use(st, 'door')), ['door']);
  assert.equal(H.usable(st, H.DOOR), null); assert.equal(H.usable(st, bell(0)), 'bell:0'); assert.deepEqual(H.use(st, 'door'), []);
});

test('each belfry has its own way to its bell, in any order', () => {
  const st = opened(9);
  assert.equal(H.usable(st, bell(0)), 'bell:0');
  // Chains: three winches, each wound by whoever stands at it; it keeps what it has when left; then the bell comes down.
  assert.equal(H.locked(st, bell(1)), 'chains');
  for (const w of S.winches) {
    assert.equal(H.usable(st, w), 'winch:' + w.id); H.use(st, 'winch:' + w.id);
    run(st, H.WIND / 2, [w]); const half = st.winches[w.id]; run(st, 5, [H.START]); assert.equal(st.winches[w.id], half);
    assert.ok(types(run(st, H.WIND / 2 + .1, [w])).includes('winchDone'));
  }
  assert.ok(types(run(st, 4)).includes('lowered')); assert.equal(H.usable(st, bell(1)), 'bell:1'); assert.equal(H.locked(st, bell(1)), '');
  // Drowned: the sluice, and the time the lake takes.
  assert.equal(H.locked(st, bell(2)), 'water'); assert.ok(H.inWater(S.lake.x, S.lake.z, st.water));
  assert.equal(H.usable(st, S.sluice), 'sluice'); H.use(st, 'sluice');
  assert.ok(!types(run(st, H.DRAIN - 1)).includes('drained')); assert.ok(types(run(st, 1.2)).includes('drained'));
  assert.equal(H.usable(st, bell(2)), 'bell:2'); assert.ok(!H.inWater(S.lake.x, S.lake.z, st.water));
  // Whispers: the order of this night; a wrong one begins it again.
  for (const c of S.chimes) assert.equal(H.usable(st, c), 'chime:' + c.id);
  H.use(st, 'chime:' + st.order[0]); assert.deepEqual(types(H.use(st, 'chime:' + st.order[2])), ['wrong']); assert.deepEqual(st.chimes, []);
  const ev = st.order.flatMap(i => H.use(st, 'chime:' + i)); assert.deepEqual(types(ev), ['chime', 'chime', 'chime', 'chime', 'bell']);
  for (const k of [2, 0, 1]) assert.deepEqual(types(H.use(st, 'bell:' + k)), ['bell']);
  assert.deepEqual(types(H.step(st, { dt: .1 })), ['ritual']);
});

test('the order of the chimes comes from the level\'s seed, and is not always the same', () => {
  const orders = new Set();
  for (let seed = 1; seed < 60; seed++) { const o = H.chimeOrder(seed); assert.deepEqual(o, H.chimeOrder(seed)); assert.deepEqual(o.slice().sort(), [0, 1, 2, 3]); orders.add(o.join()); }
  assert.ok(orders.size > 12);
});

test('the vents never shut the hall: whenever one comes, one can walk through it unburnt', () => {
  const v = S.vents, STEP = .5, dt = STEP / 3, ticks = Math.round(H.VENT.period / dt), HALF = 6.2, x0 = P.BELFRIES[0].x - HALF, W = Math.floor(HALF * 2 / STEP) + 1;
  const zs = v.map(o => o.z), z0 = Math.min(...zs) - 5, D = Math.ceil((Math.max(...zs) - Math.min(...zs) + 10) / STEP);
  const burns = Array.from({ length: ticks }, (_, t) => { const a = new Uint8Array(W * D), lit = v.filter(o => H.ventPhase(o, t * dt) === 2 || H.ventPhase(o, (t + 1) * dt) === 2); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) if (lit.some(o => Math.hypot(x0 + i * STEP - o.x, z0 + j * STEP - o.z) < o.r + .1)) a[j * W + i] = 1; return a; });
  for (let start = 0; start < ticks; start += 3) {
    // Everywhere one can stand unburnt, a step (or a pause) at a time, from the hall's far end.
    let here = new Uint8Array(W * D), through = false; here.fill(1, (D - 1) * W);
    for (let t = 1; t < 60 / dt && !through; t++) {
      const next = new Uint8Array(W * D), fire = burns[(start + t) % ticks];
      for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) if (here[j * W + i]) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < W && z < D && !fire[z * W + x]) next[z * W + x] = 1; }
      here = next; through = here.subarray(0, W).some(Boolean);
    }
    assert.ok(through, 'no way through for one who comes at ' + (start * dt).toFixed(1) + ' s');
  }
});

test('the ritual: alone, one walks round and lights all four before the first burns out; together they are held', () => {
  const ready = () => { const st = opened(3); st.towers.fill(true); H.step(st, { dt: .1 }); assert.equal(st.stage, 'ritual'); return st; };
  // At a walk, 3 m/s, from each altar to the next.
  const st = ready(), me = { x: H.ALTARS[0].x, z: H.ALTARS[0].z }; let i = 0, t = 0;
  for (; st.stage === 'ritual' && t < 60; t += .05) { const a = H.ALTARS[i], d = dist(me, a); if (d > 1.2) { me.x += (a.x - me.x) / d * .15; me.z += (a.z - me.z) / d * .15; } H.step(st, { dt: .05, targets: [me] }); if (st.altars[i] > 0 && i < 3) i++; }
  assert.equal(st.stage, 'rupture'); assert.ok(t < H.RITUAL.burnSolo + H.RITUAL.kindle, `took ${t} s`);
  // One alone who stays at the first never does it; the fire he left goes out.
  const idle = ready(); assert.ok(!types(run(idle, 90, [H.ALTARS[0]])).includes('rupture')); assert.ok(types(run(idle, H.RITUAL.burnSolo + 1)).includes('gutter'));
  // Two: each holds one while the other two burn.
  const both = ready(); run(both, H.RITUAL.kindle + .1, [H.ALTARS[0], H.ALTARS[2]], 2); assert.equal(both.altars.filter(v => v > 0).length, 2);
  assert.ok(types(run(both, 12, [H.ALTARS[1], H.ALTARS[3]], 2)).includes('rupture'));
  assert.equal(H.burnFor(2), H.RITUAL.burnCoop); assert.equal(H.burnFor(1), H.RITUAL.burnSolo);
});

// Somebody running for the stair: speed(t) metres a second. Returns how it went.
function flee(from, speed, others = [], tier) {
  const st = opened(2); st.stage = 'rupture'; const me = { ...from }; let least = Infinity, falls = 0, t = 0;
  for (; t < 1200; t += .05) {
    falls += types(H.step(st, { dt: .05, targets: [me, ...others], players: 1 + others.length, tier })).filter(k => k === 'fall').length;
    if (st.stage !== 'escape') continue;
    const d = dist(me, H.EXIT), v = speed(t) * .05; if (d > v) { me.x += (H.EXIT.x - me.x) / d * v; me.z += (H.EXIT.z - me.z) / d * v; } else return { out: true, least, t: st.since, falls };
    const gap = H.ahead(st, me); least = Math.min(least, gap); if (gap < -H.RUN.grace) return { out: false, least, t: st.since, falls };
  }
  return { out: false, least, t };
}
test('the run: honest on foot, generous by car, and nobody can stay', () => {
  const heart = { x: 0, z: 14 };
  const walk = flee(heart, () => 3), jog = flee(heart, () => 5), rests = flee(heart, t => t % 40 < 26 ? 6 : 0), car = flee(heart, () => 20), stands = flee(heart, () => 0);
  assert.ok(walk.out && walk.least > 25, `a walker is caught (${walk.least.toFixed(0)} m)`); assert.ok(walk.falls > 20);
  assert.ok(jog.out && jog.least > 45 && jog.t > 135 && jog.t < 180, `${jog.t.toFixed(0)} s`);
  assert.ok(rests.out && rests.least > 15, 'no breath to be had'); assert.ok(car.out && car.least > 50);
  assert.ok(!stands.out && stands.t < 60, 'one can stand still');
});
test('the run is fair to whoever is four kilometres away when the Heart bursts', () => {
  const far = flee({ x: 2600, z: 3100 }, () => 5), near = flee({ x: 0, z: 14 }, () => 5, [{ x: 2600, z: 3100 }]);
  assert.ok(far.out && far.least > 45); assert.ok(near.out && near.least > 45);
});

test('the way out is up the last stair, and only once the vault has cracked', () => {
  const top = { x: H.EXIT.x, z: H.EXIT.z - 1 };
  assert.equal(H.leaving(top, 'towers'), null); assert.equal(H.leaving(top, 'escape'), 'forward'); assert.equal(H.leaving(P.STAIR, 'escape'), null); assert.equal(H.leaving({ x: 30, z: top.z }, 'escape'), null);
  assert.equal(H.floorAt(0, 0), 0); let was = 0; for (let z = P.STAIR.z; z >= H.EXIT.z; z -= .25) { const y = H.floorAt(0, z); assert.ok(y >= was - 1e-6 && y - was < .6, `a step of ${y - was} m at ${z}`); was = y; } assert.ok(was > 8);
});

test('one alone plays it from the key to the stair', () => {
  const me = survivor(H.START.x, H.START.z), { it, world, events, go } = level([me]); const stand = p => { me.x = p.x; me.z = p.z; }, use = id => { assert.equal(H.usable(it.st, me), id); assert.ok(it.use(id)); };
  go(2); assert.equal(world.doors.narthexL.solid, false); assert.equal(world.doors.narthexR.solid, false);
  stand(bell(0)); use('bell:0'); assert.equal(world.lamps.artery0, 0); assert.equal(world.lamps.bell0, 1); assert.equal(world.lamps.artery1, 1);
  for (const w of S.winches) { stand(w); use('winch:' + w.id); go(H.WIND + .2); } go(4); stand(bell(1)); use('bell:1');
  stand(S.sluice); use('sluice'); go(H.DRAIN + .2); stand(bell(2)); use('bell:2');
  for (const i of it.st.order) { stand(S.chimes[i]); use('chime:' + i); }
  go(.1); assert.equal(it.st.stage, 'ritual'); assert.equal(world.gateOpen, false);
  for (const a of H.ALTARS) { stand(a); go(H.RITUAL.kindle + .1); go(2); } assert.equal(it.st.stage, 'rupture');
  go(H.RUN.rupture + .2); assert.equal(it.st.stage, 'escape'); assert.equal(world.gateOpen, 'stair'); assert.equal(it.mother.type, 'mother');
  for (let k = 0; k < 4; k++) assert.equal(world.lamps['artery' + k], 0);
  stand(H.EXIT); me.z -= 1; assert.equal(H.leaving(me, it.st.stage), 'forward');
  for (const t of ['key', 'door', 'bell', 'winch', 'winchDone', 'lowered', 'sluice', 'drained', 'chime', 'ritual', 'kindle', 'rupture', 'escape']) assert.ok(types(events).includes(t), t);
});

test('they come up near the survivors, never on top of them, never more than now, and more with every bell', () => {
  const me = survivor(0, 170, { moving: true }), born = [], { it, go } = level([me], { born: e => { if (it0.on && !e.boss) born.push(dist(e.pos, me)); } }), it0 = { on: true };
  go(2); assert.equal(it.bodies.length, 0, 'nobody comes before one has looked about');
  let most = 0; const count = () => { most = Math.max(most, upright(it).length); }; it.st.towers.fill(true, 0, 3); go(240, {}, count);
  assert.ok(born.length > 4); assert.ok(born.every(d => d > 13), `one came up ${Math.min(...born)} m away`); assert.ok(most <= it.cap() && it.cap() === 8 && most >= 3, most);
});

test('nobody sees a creature that is far from everybody: it is given up', () => {
  const me = survivor(0, 170), { it, go } = level([me]); const e = it.spawn('ringer', 10, 150, 'roam');
  me.x = 900; go(1); assert.ok(!it.bodies.includes(e));
  // One who hunts gives up when the trail is cold.
  const f = it.spawn('ringer', 925, 170, 'roam'); go(1); assert.equal(f.state, 'hunt'); me.hidden = true; me.x = 960; go(14); assert.notEqual(f.state, 'hunt');
});

test('a belfry whose bell still hangs has a Bellringer about it, who stays with it', () => {
  const b = P.BELFRIES[1], me = survivor(b.x - 100, b.z, { hidden: true }), { it, go } = level([me]); go(4);
  const e = it.bodies.find(q => q.home === 1); assert.ok(e && e.type === 'ringer'); let far = 0; go(120, {}, () => { if (it.bodies.includes(e)) far = Math.max(far, dist(e.pos, b)); }); assert.ok(far < b.r + 45, far);
  me.x = b.x - 400; go(1); assert.ok(!it.bodies.includes(e));
});

test('they see and hear: past a pillar no, a shot yes; and they get round what is in the way', () => {
  const world = field([{ x: 0, z: 80, r: 4 }]), me = survivor(0, 70), { it, go } = level([me], { world }), e = it.spawn('ringer', 0, 92, 'roam');
  e.wander = { x: 0, z: 95 }; e.wanderT = 99; e.yaw = 0; go(.5); assert.equal(e.state, 'roam'); me.shots = 0; go(.1); me.shots = 1; go(.3); assert.equal(e.state, 'hunt'); go(12); assert.ok(dist(e.pos, me) < 3 && e.attackN > 0, `${dist(e.pos, me)} m`);
});

test('two survivors four kilometres apart both have company; the lake gives up its drowned', () => {
  const a = survivor(0, 170), b = survivor(2400, 3300, { id: 'you', local: false }), { it, go } = level([a, b]); let nearA = 0, nearB = 0; it.st.towers.fill(true, 0, 2);
  go(150, {}, () => { nearA += it.bodies.some(e => dist(e.pos, a) < 80); nearB += it.bodies.some(e => dist(e.pos, b) < 80); assert.ok(upright(it).length <= 9); }); assert.ok(nearA > 500 && nearB > 500, `${nearA} ${nearB}`);
  Object.assign(a, { x: S.sluice.x, z: S.sluice.z }); it.use('sluice'); go(8); assert.ok(it.bodies.filter(e => e.type === 'drowned').length >= 2);
});

test('the Mother falls, rises again, and is never long behind', () => {
  const me = survivor(0, -60), { it, go, events } = level([me]); it.st.towers.fill(true); go(.1); it.st.altars.fill(99); go(.1); go(H.RUN.rupture + .1); const m = it.mother; assert.ok(m.boss); go(3);
  assert.equal(it.wound(m, 999), true); assert.equal(m.state, 'down'); assert.equal(it.hit(m, 5), false); go(m.boss && H.KINDS.mother.down + .2); assert.equal(m.state, 'rise'); assert.ok(m.hp > 50); assert.ok(types(events).includes('rises'));
  go(3); me.z = -420; go(4); assert.ok(dist(m.pos, me) < 60, `${dist(m.pos, me)} m behind`);
});

test('a frame says all a partner needs, and goes through the wire unharmed', () => {
  const me = survivor(150, 180), host = level([me], { seed: 77 }); host.it.st.towers[0] = true; host.it.use('sluice'); host.go(20); const e = host.it.spawn('ashen', 4321.4, 8765.6, 'hunt');
  const guest = H.play({ moment: ev => heard.push(ev) }), heard = [], ground = field(); guest.build(77, ground); guest.guest(true); assert.equal(guest.use('key'), false);
  const wire = JSON.stringify(host.it.frame()); assert.ok(wire.length < 900, `${wire.length} bytes`); guest.apply(JSON.parse(wire), 1);
  assert.deepEqual(guest.st.towers, host.it.st.towers); assert.equal(guest.st.door, true); assert.ok(Math.abs(guest.st.water - host.it.st.water) < .01); assert.deepEqual(guest.st.order, host.it.st.order);
  assert.equal(ground.lamps.artery0, 0); assert.equal(ground.lamps.bell0, 1); assert.deepEqual(guest.bodies.map(q => q.id), host.it.bodies.map(q => q.id));
  const g = guest.bodies.find(q => q.id === e.id); assert.ok(dist(g.pos, { x: 4321.4, z: 8765.6 }) < .1);
  // The run's front, a creature's way between two frames, and nonsense.
  for (let t = 1.1; t < 2; t += .1) { host.go(.1); guest.apply(JSON.parse(JSON.stringify(host.it.frame())), t); for (let i = 0; i < 2; i++) guest.update(.05, { targets: [me], authoritative: false }); }
  for (const q of guest.bodies) { const h = host.it.bodies.find(o => o.id === q.id); assert.ok(dist(q.pos, h.pos) < 1.2, `${dist(q.pos, h.pos)} m off`); }
  const before = JSON.stringify(guest.st); for (const bad of [null, [], [1], Array(16).fill(null), [...JSON.parse(wire).slice(0, 13), NaN, 0, []]]) guest.apply(bad, 3); assert.equal(JSON.stringify(guest.st), before);
  const st = host.it.st; st.stage = 'escape'; st.front = -123.4; guest.apply(host.it.frame(), 4); assert.equal(guest.st.front, -123.4); assert.equal(ground.gateOpen, 'stair'); assert.ok(types(heard).includes('escape'));
});

test('a guest\'s shots count on the host once, and a new host takes over what it saw', () => {
  const me = survivor(0, 170), you = survivor(6, 170, { id: 'you', local: false }), host = level([me, you]), guest = H.play(), third = [], e = host.it.spawn('ringer', 0, 150, 'roam'); guest.build(5, field()); guest.guest(true); guest.apply(host.it.frame(), 1);
  const g = guest.bodies.find(q => q.id === e.id); assert.equal(guest.hit(g, 2), false); const said = guest.report(); host.it.applyHits('you', said); host.it.applyHits('you', said); assert.equal(e.hp, H.KINDS.ringer.hp - 2);
  guest.hit(g, 9); host.it.applyHits('you', guest.report()); assert.equal(e.state, 'dead');
  // The host leaves: the guest runs the level on, with new numbers; what a partner had already done is not done again.
  const f = host.it.spawn('ashen', 20, 150, 'roam'); guest.apply(host.it.frame(), 2); guest.adopt(); guest.update(.05, { targets: [you], players: 2 }); const h = guest.bodies.find(q => q.id === f.id);
  guest.applyHits('new', [[f.id, 30]]); assert.equal(h.hp, h.max); guest.applyHits('new', [[f.id, 40]]); assert.equal(h.hp, h.max - 1);
  assert.ok(guest.use('bell:0')); assert.ok(guest.spawn('ringer', 0, 100).id > f.id); assert.equal(third.length, 0);
});

test('a Bellringer may stand behind one; a Blood Moon hurries them', () => {
  const me = survivor(0, 120), { it, go } = level([me]); go(.1); assert.ok(it.behindYou(0, true)); const e = it.bodies.find(q => q.lurkT > 0); assert.ok(e.pos.z > me.z + 4 && dist(e.pos, me) < 10); go(1); assert.ok(e.still); me.yaw = Math.PI; go(.8); assert.notEqual(e.state, 'roam');
  const pace = by => { const l = level([survivor(0, 120)]), q = l.it.spawn('ashen', 0, 100, 'hunt'); l.go(1.5, { pace: by }); return q.pos.z - 100; }; assert.ok(pace(1.3) > pace(1) * 1.2);
});

// The real country: every page of it, as the game loads them.
const country = () => { for (const f of fs.readdirSync(path.join(__dirname, '../public/abyss')).sort()) if (f.endsWith('.js')) require('../public/abyss/' + f); return P.world(7); };
test('in the country itself one can stand at everything the story asks for, and the tower shows the chimes\' own signs', () => {
  const world = country(), round = (o, r, ok) => { let n = 0; for (let a = 0; a < 6.28; a += .2) for (let d = .2; d < r; d += .2) n += ok(o.x + Math.sin(a) * d, o.z + Math.cos(a) * d); return n; };
  for (const o of [S.key, S.door, S.sluice, ...S.winches, ...S.chimes, ...S.bells, ...H.ALTARS]) assert.ok(round(o, (o.r || H.RITUAL.reach) - .2, (x, z) => world.clear(x, z, .4)) > 20, `no room at ${o.x}, ${o.z}`);
  assert.deepEqual(P.CHIMES.map(c => c.sign), [...P.SIGNS]); assert.equal(P.ORDER_SLOTS.length, 4); assert.equal(P.BELL_DROP.length, 4);
  for (const v of S.vents) assert.equal(H.areaOf(v.x, v.z), 'ash');
  world.gateOpen = 'stair'; const p = { x: 0, z: P.STAIR.z + 12 }; for (let i = 0; i < 600 && !H.leaving(p, 'escape'); i++) { p.z -= .1; world.resolve(p, .4); } assert.equal(H.leaving(p, 'escape'), 'forward', 'the Stair is climbed to its end'); assert.ok(H.floorAt(p.x, p.z) > 11);
});
test('the lake lets nobody in until it is shallow', () => {
  const world = country(), l = S.lake, ways = () => { let n = 0, was = false; for (let a = 0; a < 360; a += .5) { let open = true; for (let d = l.r - 2.5; d < l.r + 3; d += .2) open = open && world.clear(l.x + Math.sin(a / 57.3) * d, l.z + Math.cos(a / 57.3) * d, .4); if (open && !was) n++; was = open; } return n; };
  assert.equal(ways(), 0); const it = H.play(); it.build(5, world); it.update(.05, { targets: [], players: 1 }); it.use('key'); it.use('door'); it.use('sluice');
  for (let t = 0; t < 9; t += .05) it.update(.05, { targets: [], players: 1 }); assert.equal(ways(), 0); for (let t = 0; t < 5; t += .05) it.update(.05, { targets: [], players: 1 }); assert.ok(ways() >= 2);
});
// Everywhere a survivor can walk to from the start, half a metre a cell, in the country round the Heart.
function walked(world, nav) {
  const X = -384, Z = -760, W = 768 * 2, D = 1160 * 2, seen = new Uint8Array(W * D), queue = new Int32Array(W * D); let from = 0, to = 0;
  const put = (i, j) => { if (i < 0 || j < 0 || i >= W || j >= D || seen[j * W + i]) return; seen[j * W + i] = 1; if (nav.open(X + (i + .5) / 2, Z + (j + .5) / 2, .4)) { seen[j * W + i] = 2; queue[to++] = j * W + i; } };
  put((H.START.x - X) * 2 | 0, (H.START.z - Z) * 2 | 0); while (from < to) { const k = queue[from++], i = k % W, j = k / W | 0; put(i + 1, j); put(i - 1, j); put(i, j + 1); put(i, j - 1); }
  return (x, z) => seen[((z - Z) * 2 | 0) * W + ((x - X) * 2 | 0)] === 2;
}
test('in the country itself every place of the story is reached, by the living and by what hunts them', () => {
  const world = country(), it = H.guide(world); for (const id of ['shore', 'narthexL', 'narthexR']) world.door(id, { solid: false }); world.gateOpen = 'stair';
  const been = walked(world, it.nav), places = [S.key, S.sluice, ...S.winches, ...S.chimes, ...S.bells, ...H.ALTARS.map(a => ({ x: a.x, z: a.z, r: H.RITUAL.reach })), { ...H.EXIT, r: 1.5 }].map(p => ({ ...p }));
  for (const p of places) { let room = 0; for (let x = -p.r; x <= p.r; x += .5) for (let z = -p.r; z <= p.r; z += .5) if (Math.hypot(x, z) < p.r && been(p.x + x, p.z + z)) { room++; p.at = { x: p.x + x, z: p.z + z }; } assert.ok(room > 12, `no way to ${p.x}, ${p.z}`); }
  // whoever stands at a bell or an altar is come to from thirty metres off, on every side one can be on
  for (const p of places.slice(1, -1)) for (let a = 0; a < 4; a++) {
    const e = { pos: { x: p.x + Math.sin(a * 1.57 + .4) * 30, z: p.z + Math.cos(a * 1.57 + .4) * 30 } }; if (!been(e.pos.x, e.pos.z)) continue;
    let near = false; it.steer(e, p.at.x, p.at.z, .4, true); it.nav.settle();
    for (let t = 0; t < 90 && !near; t += .1) { const w = it.steer(e, p.at.x, p.at.z, .4, true), d = dist(e.pos, w) || 1, k = Math.min(d, .3); e.pos.x += (w.x - e.pos.x) / d * k; e.pos.z += (w.z - e.pos.z) / d * k; world.resolve(e.pos, H.girth(.4)); near = dist(e.pos, p.at) < 1.5; }
    assert.ok(near, `it never comes to ${p.x}, ${p.z} from side ${a}: stands at ${e.pos.x.toFixed(1)}, ${e.pos.z.toFixed(1)}`);
  }
});

/* ---------- by the level's place in the run (difficulty.js) ---------- */
const D = require('../public/difficulty.js'), [T1, T2, T3, T4] = D.TIERS;
// The same evening each time, whatever a test asks of chance.
const steady = (seed, f) => { const was = Math.random; let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; try { return f(); } finally { Math.random = was; } };
const ritual = (tier, me, more = {}) => { const l = level([me], more); l.it.st.towers.fill(true); l.at = (seconds, each) => l.go(seconds, { tier }, each); return l; };

test('without a tier the level is what it was', () => {
  const l = level([survivor(0, 170)]); assert.equal(l.it.tier, D.PLAIN); assert.equal(l.it.cap(), 8); assert.equal(H.burnFor(1), 34); assert.equal(H.burnFor(2), 24); assert.equal(H.paceOf(0), H.RUN.slow);
  const e = l.it.spawn('ringer', 0, 150, 'roam'); assert.equal(e.hp, H.KINDS.ringer.hp); l.go(.5); assert.equal(e.state, 'hunt', 'it does not ring');
  const evening = tier => steady(9, () => { const me = survivor(0, 170, { moving: true }), q = level([me]); q.it.st.towers.fill(true, 0, 3); q.go(120, tier ? { tier } : {}); return JSON.stringify(q.it.frame()); });
  assert.equal(evening(), evening(D.PLAIN));
});

test('each place in the run sends more, and never more than there may be, nor too near; a phone draws no more than it did', () => {
  // Whoever comes is dead ten seconds later: how many come in four minutes round the Heart?
  const come = (tier, low) => steady(3, () => {
    const me = survivor(0, 14), since = new Map(); let came = 0, most = 0, least = 99;
    const l = ritual(tier, me, { low: () => low, born: e => { came++; since.set(e, 0); if (e.state === 'rise') least = Math.min(least, dist(e.pos, me)); } });
    l.at(240, () => { most = Math.max(most, upright(l.it).length); for (const e of l.it.bodies) if (e.state !== 'dead') { since.set(e, since.get(e) + .05); if (since.get(e) > 10) l.it.wound(e, 99); } });
    assert.ok(most <= l.it.cap(), `${most} at once at tier ${tier.place}`); assert.ok(least > 13, `one came up ${least.toFixed(1)} m away`); return { came: came / 4, most, cap: l.it.cap() };
  });
  const high = D.TIERS.map(t => come(t, false)), low = D.TIERS.map(t => come(t, true));
  assert.deepEqual(high.map(r => r.cap), D.TIERS.map(t => t.most)); assert.deepEqual(low.map(r => r.cap), [6, 6, 6, 6]);
  for (const list of [high, low]) { const n = list.map(r => r.came), all = n.join(' '); assert.ok(n[1] > n[0] * 1.2 && n[2] > n[1] * 1.2 && n[3] >= n[2] * .9, all); }
});

test('a wave of the ritual comes from one side on an easy level, from opposite sides on the others', () => {
  // How much of a wave comes from the same way: 1 all of it.
  const alike = tier => steady(4, () => { const me = survivor(0, 0), out = []; let t = 0; const l = ritual(tier, me, { born: e => { if (e.state !== 'rise') return; const a = Math.atan2(e.pos.x, e.pos.z), g = out[out.length - 1], w = g && t - g.t < 1.6 ? g : (out.push({ t, x: 0, z: 0, n: 0 }), out[out.length - 1]); w.x += Math.sin(a); w.z += Math.cos(a); w.n++; } });
    l.at(240, () => { t += .05; for (const e of l.it.bodies) if (e.t > 2) l.it.wound(e, 99); }); const many = out.filter(w => w.n > 1); assert.ok(many.length > 3); return many.reduce((n, w) => n + Math.hypot(w.x, w.z) / w.n, 0) / many.length; });
  assert.ok(alike(T1) > .8, alike(T1)); assert.ok(alike(T2) < .5, alike(T2));
});

test('the bell carries: a Bellringer that sees somebody calls those within sixty metres; hit first, it does not', () => {
  const scene = tier => { const me = survivor(0, 170), l = level([me]), ringer = l.it.spawn('ringer', 0, 146, 'roam'), near = l.it.spawn('ashen', 45, 130, 'roam'), far = l.it.spawn('ashen', 0, 100, 'roam'); for (const e of [near, far]) { e.wander = { x: e.pos.x, z: e.pos.z - 20 }; e.wanderT = 99; } far.pos.z = far.tz = 80; ringer.wanderT = 99; ringer.wander = { x: 0, z: 100 }; return { ...l, ringer, near, far, me }; };
  const a = scene(T2); a.go(.4, { tier: T2 }); assert.equal(a.ringer.state, 'toll'); const stood = { ...a.ringer.pos }; assert.notEqual(a.near.state, 'hunt'); a.go(H.TOLL.time - .6, { tier: T2 }); assert.equal(a.ringer.state, 'toll', 'there is time to shoot it'); assert.ok(dist(stood, a.ringer.pos) < .01, 'it stands to ring');
  a.go(.5, { tier: T2 }); assert.equal(a.ringer.state, 'hunt'); assert.equal(a.near.state, 'hunt'); assert.ok(dist(a.near.goal, a.me) < 1); assert.notEqual(a.far.state, 'hunt', 'too far to hear it'); assert.deepEqual(types(a.events).filter(t => t.startsWith('toll')), ['toll', 'tolled']);
  const before = dist(a.near.pos, a.me); a.go(5, { tier: T2 }); assert.ok(dist(a.near.pos, a.me) < before - 15);
  // it rings once, not at every glance; and those it called do not ring in turn
  a.go(15, { tier: T2 }); assert.equal(types(a.events).filter(t => t === 'toll').length, 1);
  const b = scene(T2); b.go(.6, { tier: T2 }); assert.equal(b.ringer.state, 'toll'); b.it.wound(b.ringer, 1); assert.equal(b.ringer.state, 'hunt'); b.go(3, { tier: T2 }); assert.notEqual(b.near.state, 'hunt'); assert.ok(!types(b.events).includes('tolled'));
  const c = scene(T1); c.go(3, { tier: T1 }); assert.ok(!types(c.events).includes('toll'), 'not on an easy level');
});

test('a partner is shown the bell, and hears it', () => {
  const me = survivor(0, 170), l = level([me]), heard = [], guest = H.play({ moment: ev => heard.push(ev) }); guest.build(5, field()); guest.guest(true);
  const e = l.it.spawn('ringer', 0, 146, 'roam'); e.wanderT = 99; e.wander = { x: 0, z: 100 }; guest.apply(JSON.parse(JSON.stringify(l.it.frame())), 0); heard.length = 0;
  for (let t = .1; t < 3; t += .1) { l.go(.1, { tier: T4 }); guest.apply(JSON.parse(JSON.stringify(l.it.frame())), t); for (let i = 0; i < 2; i++) guest.update(.05, { targets: [me], authoritative: false, tier: T4 }); if (Math.abs(t - 1) < .01) assert.equal(guest.bodies.find(q => q.id === e.id).state, 'toll'); }
  assert.deepEqual(types(heard).filter(t => t.startsWith('toll')), ['toll', 'tolled']); assert.equal(heard.find(q => q.type === 'toll').x, 0);
});

test('out of the ground: in the ritual a wave from one side hides a second one behind whoever turns to it', () => {
  // The groups of one ritual: when each came and from which way.
  const waves = tier => steady(6, () => {
    const me = survivor(0, 0), out = []; let t = 0; const l = ritual(tier, me, { born: e => { const a = Math.atan2(e.pos.x, e.pos.z), g = out[out.length - 1]; if (g && t - g.t < 1.6) { g.x += Math.sin(a); g.z += Math.cos(a); g.n++; g.kinds.add(e.type); } else out.push({ t, x: Math.sin(a), z: Math.cos(a), n: 1, kinds: new Set([e.type]) }); } });
    l.at(150, () => { t += .05; for (const e of l.it.bodies) if (e.t > 2) l.it.wound(e, 99); }); return out;
  });
  const behind = list => list.filter((g, i) => { const p = list[i - 1]; return p && Math.abs(g.t - p.t - H.FEINT) < .5 && !g.kinds.has('ringer') && (g.x * p.x + g.z * p.z) / Math.hypot(g.x, g.z) / Math.hypot(p.x, p.z) < -.5; }).length;
  assert.ok(behind(waves(T3)) >= 2); assert.ok(behind(waves(T4)) >= 2); assert.equal(behind(waves(T2)), 0);
});

test('whoever runs can outrun them, at every place in the run', () => {
  for (const tier of [D.PLAIN, ...D.TIERS]) {
    const me = survivor(0, -100), l = level([me]); Object.assign(l.it.st, { stage: 'escape', front: 400 }); const e = l.it.spawn('ashen', 0, -92, 'hunt'), was = dist(e.pos, me);
    for (let t = 0; t < 6; t += .05) { me.z -= 6.8 * .05; l.it.update(.05, { targets: [me], players: 1, tier, pace: tier.speed }); } assert.ok(dist(e.pos, me) > was, `tier ${tier.place}: ${dist(e.pos, me).toFixed(1)} m`);
  }
});

test('the ritual and the race are tighter at the end of the run, by 15 % at most, and can still be done', () => {
  for (const [i, tier] of D.TIERS.entries()) { const k = H.burnFor(1, tier) / H.RITUAL.burnSolo; assert.ok(k >= .85 && k <= 1.15); if (i) assert.ok(k < H.burnFor(1, D.TIERS[i - 1]) / H.RITUAL.burnSolo); assert.ok(H.paceOf(0, tier) < 3, 'a walker is not caught'); }
  // All four altars at a walk.
  const st = opened(3), me = { x: H.ALTARS[0].x, z: H.ALTARS[0].z }; st.towers.fill(true); H.step(st, { dt: .1, tier: T4 }); let i = 0, t = 0;
  for (; st.stage === 'ritual' && t < 60; t += .05) { const a = H.ALTARS[i], d = dist(me, a); if (d > 1.2) { me.x += (a.x - me.x) / d * .15; me.z += (a.z - me.z) / d * .15; } H.step(st, { dt: .05, targets: [me], tier: T4 }); if (st.altars[i] > 0 && i < 3) i++; }
  assert.equal(st.stage, 'rupture', 'the first burns out before the last is lit');
  const heart = { x: 0, z: 14 }, walk = flee(heart, () => 3, [], T4), spent = flee(heart, s => s % 14 < 8 ? 6.8 : 0, [], T4), stands = flee(heart, () => 0, [], T4);
  assert.ok(walk.out && walk.least > 5, `a walker is caught (${walk.least.toFixed(0)} m)`); assert.ok(spent.out && spent.least > 15, `no breath to be had (${spent.least.toFixed(0)} m)`); assert.ok(!stands.out);
});

test('the ritual waits for somebody to be there, holds its next wave back while enough still stand, and the flames hold while the Mother is out', () => {
  const me = survivor(0, 200), l = ritual(T4, me); let came = 0; l.at(60, () => { came = Math.max(came, upright(l.it).filter(e => dist(e.pos, { x: 0, z: 0 }) < 50).length); }); assert.equal(came, 0);
  me.z = 0; l.at(90); const n = upright(l.it).length; assert.ok(n >= 3 && n <= 9, `${n} round one who kills none`);
  const st = opened(3); st.towers.fill(true); H.step(st, { dt: .1 }); st.altars[0] = 9; run(st, 1, []); assert.ok(st.altars[0] < 8.1); H.step(st, { dt: 5, targets: [], held: true }); assert.ok(st.altars[0] > 7.9);
});

test('three or four, with an altar each, need longer to light them on the harder levels; one or two do not', () => {
  for (const tier of [D.PLAIN, ...D.TIERS]) for (const n of [1, 2]) assert.equal(H.kindleFor(n, tier), H.RITUAL.kindle); for (const n of [3, 4]) { assert.equal(H.kindleFor(n), H.RITUAL.kindle); assert.equal(H.kindleFor(n, T1), H.RITUAL.kindle); assert.ok(H.kindleFor(n, T4) > H.kindleFor(n, T3)); }
  const st = opened(3), all = H.ALTARS.map(a => ({ x: a.x, z: a.z })); st.towers.fill(true); let t = 0; for (; st.stage !== 'rupture' && t < 60; t += .05) H.step(st, { dt: .05, targets: all, players: 4, tier: T4 }); assert.ok(t > 8 && t < 13, `${t.toFixed(1)} s`);
});

test('two boxes and two tins by the Heart are always there', () => {
  const world = country(), boxes = D.TIERS.map(t => D.share(H.SUPPLIES.ammo, t.ammo).filter(b => H.areaOf(b[0], b[1]) === 'heart').length); assert.ok(boxes.every(n => n === 2), String(boxes));
  assert.equal(H.SUPPLIES.ammo.length, 17, 'the game lays out no more'); assert.equal(H.SUPPLIES.ammo.filter(b => b[2]).length, 2); assert.equal(H.TINS.length, 2); for (const tin of H.TINS) { assert.equal(H.areaOf(tin.x, tin.z), 'heart'); assert.ok(world.clear(tin.x, tin.z, .6), 'a tin lies inside something'); }
});

test('with the most there may be about, a frame still goes through the wire, the living first', () => {
  const me = survivor(0, 0), l = level([me, { ...me, id: 'b' }, { ...me, id: 'c' }, { ...me, id: 'd' }]); l.go(.1, { tier: T4 }); assert.equal(l.it.cap(), 22);
  for (let i = 0; i < 12; i++) l.it.wound(l.it.spawn('ashen', i * 3, 60, 'hunt'), 99); for (let i = 0; i < 22; i++) l.it.spawn('ringer', -400 + i, -412, 'hunt');
  const f = l.it.frame(), wire = JSON.stringify(f); assert.equal(f[15].filter(v => H.STATES[v[5]] !== 'dead').length, 22); assert.ok(wire.length < 1600, `${wire.length} bytes`);
});

test('a partner\'s shots all reach the host, however many they hit before', () => {
  const me = survivor(0, 170), l = level([me]), guest = H.play(), first = l.it.spawn('mother', 0, 100, 'hunt'); for (let i = 0; i < 11; i++) l.it.spawn('ringer', 10 + i, 100, 'hunt'); guest.build(5, field()); guest.guest(true); guest.apply(l.it.frame(), 1);
  const say = () => l.it.applyHits('you', guest.report()), was = first.hp; for (const g of guest.bodies) guest.hit(g, 1); say(); guest.hit(guest.bodies.find(q => q.id === first.id), 5); say(); assert.equal(first.hp, was - 6);
});

test('nothing here reads the old grid, and the game plays it as the last level', () => {
  const heart = read('public/heart.js'), game = read('public/game.js'), boot = read('public/boot.mjs');
  assert.doesNotMatch(heart, /\bCELL\b|cellOf|\bgrid\b|gridChanged|solidCell|downhill/); assert.match(heart, /ctx\.pace/);
  assert.match(game, /f\.id==='graveyard'&&HEART_ON\?HEART_FLOOR:f/); assert.match(game, /code:TOWN_ON\?'L4':'L5',name:'The Hollow Heart'/); assert.match(game, /ORDER=\[B1_ON\?\['b1'\]:\[\],\['hollow'\],TOWN_ON\?\['city'\]:\[\],\['bloodeclipse','garden'\],\['heart','graveyard'\]\]/);
  assert.ok(!fs.existsSync(path.join(__dirname, '../public/train.js'))); assert.doesNotMatch(game, /HollowTrain|isTrain|CONDUCTOR_KEY|giveKey/);
});
