'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../public/bloodeclipse.js');
const P = require('../public/helion/map.js');

// (chance is the same every time a test is run: DICE=7 node --test ... throws others)
let dice = +process.env.DICE || 1; Math.random = () => { dice = dice * 48271 % 2147483647; return dice / 2147483647; };
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), types = list => list.map(e => e.type), DT = 1 / 30;
const run = (st, seconds, targets = [], dt = .05) => { const out = []; for (let t = 0; t < seconds - 1e-6; t += dt) B.step(st, { dt, targets }, out); return out; };
const crank = i => B.MIRRORS[i].crank, survivor = (x, z, more) => ({ x, z, yaw: 0, id: 'me', local: true, moving: false, ...more });
const toward = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));

// Open ground with a few round pillars and lamps: all that play() asks of a world.
function field({ pillars = [], lamps = [] } = {}) {
  const hit = (x, z, r) => pillars.find(p => Math.hypot(x - p.x, z - p.z) < p.r + r - 1e-9), made = new Map();
  const world = {
    lit: new Map(), doors: {}, changes: 0, gateOpen: false, strength: l => world.lit.get(l.id) ?? world.lit.get(l.group) ?? 1,
    setLamp(id, on) { world.lit.set(id, on === true ? 1 : +on || 0); world.changes++; }, door(id, how) { world.doors[id] = { ...world.doors[id], ...how }; },
    resolve(p, r) { for (let i = 0; i < 4; i++) { const o = hit(p.x, p.z, r); if (!o) break; const d = Math.hypot(p.x - o.x, p.z - o.z) || 1; p.x = o.x + (p.x - o.x) / d * (o.r + r); p.z = o.z + (p.z - o.z) / d * (o.r + r); } return p; },
    clear: (x, z, r) => !hit(x, z, r), blocks: (x, y, z) => y < 9 && !!hit(x, z, 0), grave: (x, z) => [Math.round(x / 7) * 7, Math.round(z / 7) * 7],
    at: (x, z) => world.block(Math.floor(x / 128), Math.floor(z / 128)), round: (b, kind, fn) => { for (const v of b[kind]) fn(v, b); },
    // (a block's solids are [x, z, radius, half sizes, turn, bottom, top] from its corner)
    block(bx, bz) { const k = bx + ' ' + bz; if (!made.has(k)) made.set(k, { bx, bz, x0: bx * 128, z0: bz * 128, lamps, doors: [], solids: pillars.flatMap(p => [p.x - bx * 128, p.z - bz * 128, p.r, 0, 0, 1, 0, 0, 9]) }); return made.get(k); }
  };
  return world;
}
const lamp = (x, z, more) => ({ x, y: 2.9, z, reach: 13, power: 1.6, ...more });
// The city's lamps as far as the story knows them: the four streets, the altar's braziers, a few elsewhere.
function city() {
  const lamps = [];
  for (const s of P.STREETS) for (let k = 1; k < s.length; k++) { const [ax, az] = s[k - 1], [bx, bz] = s[k], long = Math.hypot(bx - ax, bz - az), ns = Math.abs(bz - az) > 1; for (let d = 0; d < long; d += 12) for (const o of [-6, 6]) { const x = ax + (bx - ax) * d / long + (ns ? o : 0), z = az + (bz - az) * d / long + (ns ? 0 : o); lamps.push(lamp(x, z, { group: P.lampGroup(x, z) })); } }
  for (let k = 0; k < 8; k++) lamps.push({ x: Math.sin((k + .5) * Math.PI / 4) * 10.9, y: 1.35, z: Math.cos((k + .5) * Math.PI / 4) * 10.9, reach: 14, power: 1.7, id: 'altar' });
  for (let i = 0; i < 60; i++) { const x = Math.sin(i * 12.99) * 380, z = Math.cos(i * 7.13) * 400; lamps.push(lamp(x, z, { group: P.lampGroup(x, z) })); }
  return field({ pillars: [{ x: -3, z: 300, r: 1 }, { x: 120, z: 170, r: 1.4 }, { x: -120, z: 60, r: 1 }], lamps });
}
// A level under way with everybody where they are said to be.
function level(targets, { seed = 5, world = field(), from, stage, ...hooks } = {}) {
  const events = [], it = B.play({ moment: ev => events.push(ev), ...hooks }); it.build(seed, from, world); if (stage !== undefined) { it.st.stage = stage; it.st.k = [.1, .4, .7, 1][stage]; it.st.next = 1e9; } it.st.clock = 60;
  const go = (seconds, ctx = {}, each) => { for (let t = 0; t < seconds; t += DT) { it.update(DT, { targets, players: targets.length, ...ctx }); if (each) each(t); } };
  return { it, world, events, go, targets };
}
const upright = it => it.bodies.filter(e => !e.dead && !e.boss);
// In the light: past its edge, where it burns them.
const scorched = (it, p) => B.inBeam(it.st, p.x, p.z) || it.lamplight(p.x, p.z) > B.SCORCH;
const ALONE = 1e9;                                   // (a clock so far off that nothing comes by itself)

// Somebody who plays: goes to each mirror of `plan`, stays with the crank, lights the lens, holds the altar, runs north. They
// turn to what is near and shoot badly.
function player(id, x, z, plan) {
  const b = survivor(x, z, { id, local: id === 'me', shots: 0, running: true, plan: plan.slice(), fire: 0, out: 0 }), at = { x: 0, z: 9.4 };
  b.play = (it, world, dt, t, use = it) => {
    const st = it.st; while (b.plan.length && st.mirrors[b.plan[0]] >= 1) b.plan.shift(); let goal = at, stay = .4;
    if (st.free) goal = { x: 0, z: B.EXIT.z - 2 }; else if (b.plan.length) { const i = b.plan[0]; goal = crank(i); stay = 2.2; if (B.canTake(B.MIRRORS[i], b) && !st.engaged[i]) use.take(i); } else if (st.mirrors.every(v => v >= 1) && !st.lit && B.atGate(b)) use.light();
    const d = dist(b, goal); b.moving = d > stay; if (b.moving) { const v = Math.min(d, 5.4 * dt); b.yaw = toward(b, goal); b.x += (goal.x - b.x) / d * v; b.z += (goal.z - b.z) / d * v; world.resolve(b, .35); }
    let near = null, nd = 20; for (const e of it.bodies) if (!e.dead && e.state !== 'rise' && e.state !== 'descend' && dist(e.pos, b) < nd) { nd = dist(e.pos, b); near = e; }
    if (near && (b.fire -= dt) <= 0) { b.fire = .55; b.shots++; b.yaw = toward(b, near.pos); if (Math.sin(b.shots * 78.2) > .1) use.hit(near, 1.7); }
    if (B.leaving(b, st) === 'forward' && !b.out) b.out = t;
  };
  return b;
}
function whole(plans, seed, tier) {
  const world = city(), bots = plans.map((p, i) => player(i ? 'p' + i : 'me', i * 1.5, 418, p)), seen = { most: 0, spawns: [], bright: 0, worst: 0 }, inLight = new Map(), events = [];
  const it = B.play({ moment: ev => events.push(ev), born: e => { if (!e.boss) seen.spawns.push(Math.min(...bots.map(b => dist(b, e.pos)))); } }); it.build(seed, 'start', world);
  let t = 0; for (; t < 1500 && !bots.every(b => b.out); t += DT) {
    for (const b of bots) b.play(it, world, DT, t); it.update(DT, { targets: bots, players: bots.length, tier });
    seen.most = Math.max(seen.most, upright(it).length);
    if (!it.st.free) for (const e of upright(it)) { const on = it.st.blink <= 0 && ['roam', 'hunt', 'search'].includes(e.state) && scorched(it, e.pos) ? (inLight.get(e) || 0) + DT : 0; inLight.set(e, on); seen.worst = Math.max(seen.worst, on); }
  }
  return { it, world, bots, events, seen, t };
}

test('the places the game counts on are there, and everywhere has a name', () => {
  assert.deepEqual(B.START, P.START); assert.equal(B.RELICS, B.MIRRORS); assert.equal(B.MIRRORS.length, 3);
  for (const m of B.MIRRORS) { assert.ok(B.canTake(m, { x: m.crank.x + 1.6, z: m.crank.z })); assert.ok(!B.canTake(m, { x: m.crank.x + 5, z: m.crank.z })); assert.ok(B.canTake(m, { x: m.crank.x + 5, z: m.crank.z }, 3)); }
  assert.ok(B.GATE.z < B.BACK_ENTRY.z && B.BACK_ENTRY.z < B.GATE.z + 20); assert.equal(B.BACK_ENTRY.yaw, Math.PI);
  assert.ok(B.EXIT.z < B.GATE.z - 10, 'out is up the stair, beyond the gate'); assert.ok(B.floorAt(0, B.EXIT.z) > 1); assert.equal(B.floorAt(0, 0), 0);
  for (const [x, z, name] of [[0, 0, 'THE SUN ALTAR'], [0, -430, 'THE SUN GATE'], [0, 300, 'THE AVENUE OF KINGS'], [-232, 168, 'BELL SQUARE'], [240, 168, 'THE ASH CHAPEL'], [-232, -192, 'THE OBSERVATORY'], [240, -192, 'THE HALL OF HOURS'], [B.START.x, B.START.z, 'THE PILGRIMS\u2019 STAIR']]) assert.equal(B.areaAt(x, z), name);
  for (let i = 0; i < 300; i++) { const n = B.areaAt(Math.sin(i * 3.7) * 4800, 4200 + Math.cos(i * 1.9) * 4700); assert.ok(n && n === n.toUpperCase() && n.length < 40, n); }
  assert.ok(B.SUPPLIES.ammo.length >= 6 && B.SUPPLIES.lasers.length >= 2 && B.PADS.length >= 1); for (const p of B.PADS) assert.ok([p.x, p.z, p.yaw].every(Number.isFinite));
});

test('the moon needs thirteen minutes; mirrors hold it back, and no stage is ever taken back', () => {
  const st = B.initialState(3), ev = run(st, 780); assert.deepEqual(ev.filter(e => e.type === 'stage').map(e => e.n), [1, 2, 3]); assert.equal(st.k, 1);
  const quick = B.eclipseRate(0, false, false); assert.ok(Math.abs(1 / quick - 780) < 1); assert.ok(B.eclipseRate(3, false, false) < quick * .8); assert.ok(B.eclipseRate(3, true, false) < quick * .4); assert.ok(B.eclipseRate(3, true, true) < 0);
  const late = B.initialState(3); late.k = .671; late.stage = 1; run(late, .1); assert.equal(late.stage, 2); late.engaged[0] = true; late.mirrors[0] = .999; run(late, .1, [crank(0)]); assert.equal(late.mirrors[0], 1); assert.ok(late.k >= .67); assert.equal(late.stage, 2);
  // Late in it time slips now and then, and for two breaths every lamp falters.
  const slips = run(late, 120).filter(e => e.type === 'hiccup'); assert.ok(slips.length >= 3 && slips.length <= 7, String(slips.length)); assert.ok(slips.every(e => !e.by));
});

test('a crank turns while somebody stays, faster for two, and winds back when it is let go', () => {
  const st = B.initialState(5), me = survivor(crank(1).x, crank(1).z + 1.5);
  run(st, 5, [me]); assert.equal(st.mirrors[1], 0, 'nothing turns by itself'); assert.deepEqual(types(B.take(st, 1)), ['turn']); assert.deepEqual(B.take(st, 1), []); assert.deepEqual(B.take(st, 7), []);
  run(st, 4.5, [me]); assert.ok(Math.abs(st.mirrors[1] - .5) < .02);
  const left = run(st, 5, [survivor(0, 0)]); assert.deepEqual(types(left).filter(t => t === 'slip'), ['slip']); assert.ok(st.mirrors[1] < .5 && st.mirrors[1] > .3, 'slowly');
  const back = run(st, 6.6, [me]); assert.ok(types(back).includes('tick')); assert.deepEqual(back.filter(e => e.type === 'catch'), [{ type: 'catch', id: 1, n: 1 }]); assert.ok(back.some(e => e.type === 'hiccup' && e.by)); assert.equal(st.blink, 0, 'and no lamp falters for that');
  assert.deepEqual(B.take(st, 1), []); run(st, 30, [survivor(0, 0)]); assert.equal(st.mirrors[1], 1, 'home is home');
  B.take(st, 0); run(st, 5.4, [survivor(crank(0).x, crank(0).z), survivor(crank(0).x + 2, crank(0).z)]); assert.equal(st.mirrors[0], 1);
  B.take(st, 2); run(st, 1, [survivor(crank(2).x, crank(2).z)]); run(st, 40); assert.equal(st.mirrors[2], 0); assert.equal(st.engaged[2], false); assert.deepEqual(types(B.take(st, 2)), ['turn'], 'and can be begun again');
});

test('the lens needs all three, and somebody within the Wheel; then it is day and the gate opens', () => {
  const st = B.initialState(5), me = survivor(0, 11); assert.deepEqual(B.light(st), []); st.mirrors.fill(1); assert.deepEqual(types(B.light(st)), ['lit']); assert.deepEqual(B.light(st), []);
  // Lit early, it draws the moon to itself: the end is never fought by day.
  const first = run(st, 13, [me]); assert.ok(st.stage >= 2); assert.ok(types(first).includes('stage'));
  const was = st.burn, away = run(st, 10, [survivor(0, 200)]); assert.ok(Math.abs(st.burn - was) < 1e-9); assert.ok(types(away).includes('lose')); assert.ok(types(run(st, 1, [survivor(80, 0)])).includes('hold'));
  assert.ok(B.burnRate(2, false) > B.burnRate(1, false)); assert.ok(B.burnRate(1, true) < B.burnRate(1, false)); assert.equal(B.burnRate(0, false), 0);
  const ev = run(st, 40, [me]); assert.ok(types(ev).includes('freed')); assert.equal(st.free, true); assert.equal(st.stage, 4); assert.equal(B.leaving({ x: 0, z: B.EXIT.z - 1 }, { ...st, gate: 0 }), null);
  const day = run(st, 30, [me]); assert.ok(types(day).includes('open')); assert.equal(st.gate, 1); assert.equal(st.dawn, 1); assert.equal(st.k, 0); assert.deepEqual(st.up, {});
  assert.equal(B.leaving({ x: 0, z: B.EXIT.z - 1 }, st), 'forward'); assert.equal(B.leaving({ x: 9, z: B.EXIT.z - 1 }, st), null); assert.equal(B.leaving({ x: 0, z: 0 }, st), null); assert.equal(B.leaving(B.START, st), null); assert.equal(B.leaving(B.BACK_ENTRY, st), null);
});

test('a run alone, from the stair to the sea, whatever the seed', () => {
  for (const seed of [1, 2, 77]) {
    const { it, bots, events, seen } = whole([[0, 2, 1]], seed), at = t => events.findIndex(e => e.type === t);
    assert.ok(bots[0].out > 200 && bots[0].out < 900, `out after ${bots[0].out}`); assert.deepEqual(events.filter(e => e.type === 'catch').map(e => [e.id, e.n]), [[0, 1], [2, 2], [1, 3]]); assert.ok(at('catch') < at('lit') && at('lit') < at('freed') && at('freed') < at('open'));
    assert.ok(events.some(e => e.type === 'boss' && e.what === 'come'), 'the Eclipsed came'); assert.ok(events.some(e => e.type === 'boss' && e.what === 'gone'), 'and the day took it');
    assert.ok(seen.most >= 6 && seen.most <= 12, `${seen.most} Shades at once`); assert.ok(seen.spawns.length > 20 && Math.min(...seen.spawns) >= 13.9, `one came up ${Math.min(...seen.spawns)} m from the survivor`);
    assert.ok(seen.worst < .4, `one stood in the light for ${seen.worst.toFixed(2)} s`); assert.equal(it.world.gateOpen, 'sun');
  }
});

test('two at it, each at a mirror of their own', () => {
  const { bots, events, seen } = whole([[0, 2], [1]], 9); assert.ok(bots.every(b => b.out > 120 && b.out < 700)); assert.equal(events.filter(e => e.type === 'catch').length, 3); assert.ok(seen.most <= 18 && seen.most > 6, String(seen.most)); assert.ok(seen.worst < .4);
});

test('light keeps the Shades out: they go along its edge; when the lamp dies they come, and while all falter too', () => {
  const me = survivor(0, 300), l = lamp(0, 300, { group: 'lamps-9' }), world = field({ lamps: [l] }), { it, go, events } = level([me], { world, stage: 1 }); let struck = 0, closest = 99, round = 0;
  const three = [0, 2, 4].map(a => it.spawn('shade', Math.sin(a) * 17, 300 + Math.cos(a) * 17, 'roam')), from = three.map(e => Math.atan2(e.pos.x, e.pos.z - 300)), watch = () => { for (const e of it.bodies) { struck += e.attackN; closest = Math.min(closest, dist(e.pos, me)); } };
  go(14, {}, () => { it.st.next = ALONE; watch(); }); assert.equal(struck, 0); assert.ok(closest > 4 && closest < 9, `they came as near as ${closest.toFixed(1)} m`); assert.ok(three.every(e => e.state === 'hunt' && !scorched(it, e.pos)));
  three.forEach((e, i) => { round = Math.max(round, Math.abs(Math.atan2(Math.sin(Math.atan2(e.pos.x, e.pos.z - 300) - from[i]), Math.cos(Math.atan2(e.pos.x, e.pos.z - 300) - from[i])))); }); assert.ok(round > .5, 'and went round it');
  // Time slips: for two breaths no lamp holds them off, and then those who came in are caught in its light.
  it.st.blink = B.BLINK; closest = 99; go(1.9, {}, watch); assert.ok(closest < 3.5, `in the dark moment they came to ${closest.toFixed(1)} m`); go(1.5); assert.ok(events.some(e => e.type === 'hiss')); go(3); assert.ok(upright(it).every(e => dist(e.pos, me) > 3.5));
  const burnt = it.bodies.filter(e => e.hp < B.SHADE.hp); assert.ok(burnt.length > 0); world.setLamp('lamps-9', false); go(9, {}, watch); assert.ok(struck > 0, 'a dead lamp holds nobody off');
});

test('the foot of a mirror that is home burns them, and the moment it catches it burns whoever it had called', () => {
  const m = B.MIRRORS[0], me = survivor(crank(0).x + 1.6, crank(0).z), { it, go, events } = level([me], { stage: 1 }); it.take(0); it.st.mirrors[0] = .97;
  const near = it.spawn('shade', m.x + 20, m.z, 'roam'), far = it.spawn('shade', m.x - 55, m.z, 'roam'); go(.4); assert.equal(it.st.mirrors[0], 1); assert.ok(near.dead); assert.ok(!far.dead && far.state === 'burn'); assert.ok(events.some(e => e.type === 'ash'));
  assert.ok(B.inBeam(it.st, m.x, m.z + 5)); assert.ok(!B.inBeam(it.st, m.x, m.z + 15)); assert.ok(!B.inBeam(it.st, B.MIRRORS[1].x, B.MIRRORS[1].z));
  const e = it.spawn('shade', m.x + 4, m.z + 4, 'roam'), hp = e.hp; go(.4); assert.ok(e.hp < hp && e.state === 'burn'); go(2); assert.ok(e.dead || dist(e.pos, m) > B.BEAM.foot - .8, 'it is out of it, or ash');
});

test('the great bell draws every Shade in earshot for a dozen seconds, by a shot of the host\'s or a guest\'s', () => {
  const b = P.PLACES.bell, me = survivor(b.x + 90, b.z), { it, go, events } = level([me], { stage: 1 }), near = [0, 1, 2].map(i => it.spawn('shade', b.x + 84 - i * 6, b.z + 10 + i * 5, 'roam')), far = it.spawn('shade', b.x + 170, b.z, 'roam');
  go(.5); assert.ok(near.some(e => e.state === 'hunt')); assert.equal(it.hit(it.great, 2), false); assert.equal(it.st.bell, 0); assert.ok(types(events).includes('bell')); const was = near.map(e => dist(e.pos, b)); go(2); it.hit(it.great, 2); assert.ok(it.st.bell > 1.9, 'it has to swing out first'); go(6);
  near.forEach((e, i) => assert.ok(dist(e.pos, b) < was[i] - 25, 'they go to it, whoever they were after')); assert.ok(far.lure <= 0); assert.equal(near.reduce((n, e) => n + e.attackN, 0), 0);
  go(7); assert.ok(near.every(e => e.lure <= 0)); it.applyHits('p1', [[0, 10]]); assert.equal(it.st.bell, 0);
});

// The statues that crept up on whoever looked away are gone for good (the owner's word, 2026-12-25): nothing on the avenue moves.
test('the kings of the avenue are stone: a plinth each, the same in every run, and nobody else walks up unseen', () => {
  const kings = seed => {
    const world = P.world(seed);
    return P.STATUES.map(s => { const b = world.at(s.x, s.z), found = []; for (const { part, n, data } of b.items) if (/^king_/.test(part.name)) for (let i = 0; i < n; i++) if (Math.hypot(b.x0 + data[i * 8] - s.x, b.z0 + data[i * 8 + 2] - s.z) < .1 && Math.abs(data[i * 8 + 1] - s.y) < .01) found.push(part.name); assert.equal(found.length, 1, `one on the plinth at ${s.x}, ${s.z}`); return found[0]; });
  };
  const a = kings(1); assert.deepEqual(kings(7), a); assert.ok(a.includes('king_headless') && a.filter(k => k === 'king_seated').length > 24);
  const me = survivor(0, 250, { yaw: Math.PI }), { it, go, events } = level([me], { stage: 2 }); go(150);
  assert.ok(it.bodies.every(e => e.type === 'shade' || e.type === 'eclipsed')); assert.ok(it.enemies().every(e => it.bodies.includes(e))); assert.ok(events.every(e => !['tear', 'stone', 'crumble', 'behind'].includes(e.type))); assert.equal(it.frame().length, 12);
});

test('the Eclipsed comes at totality, is driven off for a while, and the sun can still be freed', () => {
  const me = survivor(0, 40), { it, go, events } = level([me]); it.st.k = .9999; go(1); assert.equal(it.st.stage, 3); const e = it.boss; assert.ok(e && e.state === 'descend'); assert.ok(dist(e.pos, B.ALTAR) < 20, 'at the altar'); assert.ok(!it.enemies().includes(e)); go(5); assert.equal(e.state, 'hunt');
  const was = dist(e.pos, me); go(3); assert.ok(dist(e.pos, me) < was - 6 || e.state === 'attack'); assert.equal(it.hit(e, 40), false); assert.equal(it.hit(e, 40), true); assert.equal(e.state, 'down'); assert.ok(!it.enemies().includes(e)); go(B.ECLIPSED.down + 3); assert.equal(e.state, 'hunt'); assert.equal(e.hp, e.max);
  // Left far behind it goes back into the sun and comes down again nearer.
  me.x = 200; me.z = -190; it.st.next = ALONE; go(16); assert.ok(dist(e.pos, me) < 60, `it is ${dist(e.pos, me).toFixed(0)} m off`); assert.ok(events.filter(v => v.type === 'boss' && v.what === 'come').length >= 2);
  it.st.mirrors.fill(1); me.x = 0; me.z = 12; it.light(); go(B.BURN / .7 - 4); assert.equal(it.st.free, false, 'harder against a whole moon'); go(8); assert.equal(it.st.free, true); go(.5); assert.equal(e.state, 'gone'); go(4); assert.equal(it.boss, null);
});

/* ---------- the Eclipsed, by the level's place in the run (docs/DIFFICULTY.md) ---------- */
const D = require('../public/difficulty.js'), EVERY = [D.PLAIN, ...D.TIERS], K = B.ECLIPSED, named = t => t.place ? 'tier ' + t.place : 'as it was';
// The Eclipsed at `at` and a survivor at 0, 200, far from the altar's story; nobody comes by itself. blows: when an arm fell and how near.
function duel(tier, { at = [0, 215], hp, me = survivor(0, 200), more = [] } = {}) {
  const L = level([me, ...more]), blows = []; let was = 0; L.it.st.clock = -ALONE; L.it.st.next = ALONE; L.it.update(DT, { targets: L.targets, players: L.targets.length, tier }); const e = L.it.spawn('eclipsed', at[0], at[1], 'hunt'); if (hp) e.hp = e.max * hp;
  let t = 0; const go = (seconds, each) => { for (let u = 0; u < seconds; u += DT) { t += DT; L.it.update(DT, { targets: L.targets, players: L.targets.length, tier }); if (e.attackN > was) { was = e.attackN; blows.push({ t, d: dist(e.pos, me), second: e.state === 'again' }); } if (each) each(t); } };
  return { ...L, me, e, blows, go };
}
const comes = (L, what) => L.events.filter(v => v.type === 'boss' && v.what === what);

test('the Eclipsed: health and blow by the place in the run, and one blow never kills whoever is whole', () => {
  for (const tier of EVERY) for (const n of [1, 3]) {
    const L = duel(tier, { more: Array.from({ length: n - 1 }, (_, i) => survivor(300 + i, 200, { id: 'p' + i, local: false })) }), more = 1 + .4 * (n - 1);
    assert.equal(L.e.hp, Math.round((tier.boss ? tier.boss.hp : 70) * more), named(tier)); assert.equal(L.e.max, L.e.hp); const lost = L.e.stats.damage * D.hurt(tier, n); assert.ok(Math.abs(lost - (tier.boss ? tier.boss.blow : 52)) < 1e-9); assert.ok(lost < 100);
  }
  assert.equal(K.hp, 70); assert.equal(K.damage, 52);
});

test('it lies down and rests between blows as long as its place says, and the words on the screen say so too', () => {
  for (const tier of EVERY) {
    const L = duel(tier), lies = K.down * tier.rests; L.it.hit(L.e, 1e4); assert.equal(L.e.state, 'down'); assert.equal(comes(L, 'down')[0].lies, Math.round(lies)); L.go(lies - .2); assert.equal(L.e.state, 'down', named(tier)); L.go(.4); assert.equal(L.e.state, 'rise'); assert.equal(L.e.hp, L.e.max);
    const F = duel(tier, { at: [0, 202] }); F.go(12); assert.ok(F.blows.length >= 3); for (let i = 1; i < F.blows.length; i++) assert.ok(Math.abs(F.blows[i].t - F.blows[i - 1].t - (K.blow[1] + K.cooldown * tier.react)) < .15, `${named(tier)}: ${F.blows[i].t - F.blows[i - 1].t}`);
  }
});

test('Shades come up with it when it rises, from as many sides as the tier has, never near and never over the cap', () => {
  for (const tier of EVERY) for (const low of [false, true]) {
    const born = [], L = duel(tier), me = L.me, it = B.play({ low: () => low, born: e => { if (!e.boss) born.push({ d: dist(e.pos, me), a: Math.atan2(e.pos.x - me.x, e.pos.z - me.z) }); } }); it.build(5, 'start', field()); it.st.clock = -ALONE; it.st.next = ALONE;
    const go = seconds => { for (let t = 0; t < seconds; t += DT) it.update(DT, { targets: [me], tier }); }; go(.1); const e = it.spawn('eclipsed', 0, 230, 'hunt'); it.hit(e, 1e4); go(K.down * tier.rests + K.rise + .3); assert.equal(e.state, 'hunt');
    const n = tier.tricks >= 1 ? tier.group : 0; assert.ok(born.length <= n && born.length >= Math.min(n, n - 1), `${named(tier)}: ${born.length}`); assert.ok(born.every(b => b.d >= 13.9), named(tier));
    if (tier.place === 3) { assert.equal(born.length, 3); born.forEach((b, i) => born.slice(i + 1).forEach(c => assert.ok(Math.abs(Math.atan2(Math.sin(b.a - c.a), Math.cos(b.a - c.a))) > .15, 'each from its own side'))); }
    // With the place already full nobody more is called.
    const full = it.cap(); while (it.bodies.filter(b => b.type === 'shade' && !b.dead).length < full) it.spawn('shade', 60, 260, 'roam'); born.length = 0; it.hit(e, 1e4); go(K.down * tier.rests + K.rise - .5); assert.ok(it.bodies.filter(b => b.type === 'shade' && !b.dead).length <= full); 
  }
});

test('under half its health it calls once more from tier 3 on, standing still and seen to do it; at tier 4 again and again', () => {
  for (const tier of EVERY) {
    const L = duel(tier); L.go(.2); L.it.hit(L.e, L.e.max * .4); L.go(.5); assert.equal(comes(L, 'call').length, 0, 'not yet'); L.it.hit(L.e, L.e.max * .2); L.go(DT * 2); assert.equal(L.e.state === 'call', tier.tricks >= 2, named(tier));
    if (tier.tricks < 2) { L.go(20); assert.equal(comes(L, 'call').length, 0); assert.equal(upright(L.it).length, 0); continue; }
    const x = L.e.pos.x, z = L.e.pos.z; L.go(K.call.first - .2); assert.equal(upright(L.it).length, 0, 'it is seen calling before they come'); L.go(K.call.time - K.call.first); const n = upright(L.it).length; assert.ok(n >= tier.group - 1 && n <= tier.group, `${n} came`); assert.ok(Math.hypot(L.e.pos.x - x, L.e.pos.z - z) < .6, 'it stands meanwhile');
    L.go(40, () => { for (const e of L.it.bodies) if (!e.boss) e.hp = 1e9; }); assert.equal(comes(L, 'call').length, tier.tricks >= 3 ? 2 : 1, named(tier));
  }
});

test('in a rage, from tier 3 on, a second blow follows: seen coming, never both on one survivor, and never on one who runs', () => {
  for (const tier of EVERY) {
    const L = duel(tier, { at: [0, 202.2], hp: .4 }); L.e.raged = true; L.go(9); const seconds = L.blows.filter(b => b.second); if (tier.tricks < 2) { assert.equal(seconds.length, 0, named(tier)); continue; }
    assert.ok(seconds.length >= 2); L.blows.forEach((b, i) => { if (!b.second) return; const gapT = b.t - L.blows[i - 1].t; assert.ok(gapT > .6 && gapT < tier.breath, `${gapT.toFixed(2)} s after the first, while ${tier.breath} s protect whoever that hit`); }); assert.ok(K.again.blow[0] >= .6 && K.blow[0] >= .6);
    // One step back is enough for the first and not for the second.
    const S = duel(tier, { at: [0, 202.4], hp: .4 }); S.e.raged = true; S.e.rushT = ALONE; S.e.cool = 0; let back = 0; S.go(1.6, t => { if (S.e.state === 'attack' && S.e.t > .45 && back < 2.2) { S.me.z -= 5 * DT; back += 5 * DT; } }); assert.equal(S.blows.length, 2); assert.ok(S.blows[0].d > K.reach + .55, `the first missed by ${S.blows[0].d.toFixed(2)}`); assert.ok(S.blows[1].d < K.reach + .55, `the second did not: ${S.blows[1].d.toFixed(2)}`);
  }
});

test('from tier 3 on it rushes whoever keeps away: seen coming, past whoever runs, and never through a pillar', () => {
  // d: how far off it stands. runs: metres a second, `late` seconds after it raised its arms, `way`: radians from straight away.
  const rush = (tier, d, { runs = 0, late = 0, way = 0, pillars = [], hp } = {}) => {
    const me = survivor(0, 200), L = level([me], { world: field({ pillars }) }); L.it.st.clock = -ALONE; L.it.st.next = ALONE; L.it.update(DT, { targets: [me], tier }); const e = L.it.spawn('eclipsed', 0, 200 + d, 'hunt'); if (hp) { e.hp = e.max * hp; e.raged = true; } e.rushT = e.cool = 0; const near = []; let saw = null, up = 0, first = 0;
    for (let t = 0; t < 4; t += DT) { L.it.update(DT, { targets: [me], tier, pace: tier.speed }); if (e.state === 'rush' && !saw) saw = { x: e.pos.x, z: e.pos.z }; if (saw) up += DT; if (up > late && runs) { me.x += Math.sin(way) * runs * DT; me.z -= Math.cos(way) * runs * DT; } if (e.attackN > near.length) { near.push(dist(e.pos, me)); first = first || up; } if (near.length && e.state === 'hunt') break; }
    return { near, first, up, saw };
  };
  for (const tier of EVERY) {
    if (tier.tricks < 2) { const R = rush(tier, 8); assert.equal(R.up, 0, named(tier)); continue; }
    for (const d of [4.5, 6, 8, 9.4]) {
      const still = rush(tier, d); assert.equal(still.near.length, 1); assert.ok(still.near[0] < K.reach + .55, `${named(tier)}: ${still.near[0].toFixed(1)} m from who stood ${d} m off`); assert.ok(still.first > 1.3, 'more than a second to see it coming');
      // Whoever runs half a second after its arms went up is hit by nothing, not in its rage either, whichever way they run.
      for (const way of [0, .8, Math.PI / 2]) for (const hp of [1, .4]) { const R = rush(tier, d, { runs: 6.8 * .9, late: .5, way, hp }); assert.ok(R.near.length >= 1 && R.near.every(n => n > K.reach + .55), `${named(tier)}, ${d} m off, way ${way.toFixed(1)}: ${R.near.map(n => n.toFixed(1))}`); assert.equal(R.near.length, hp < .5 ? 2 : 1); }
    }
    const round = rush(tier, 9, { pillars: [{ x: 0, z: 204, r: 1.2 }] }); assert.ok(round.saw && Math.abs(round.saw.x) > .5, 'it comes round the pillar first');
  }
  assert.ok(K.rush.wind >= .6);
});

test('its shadow slows the lens from tier 3 on, until it falls; at tier 4 it comes at a quarter, and hunts on until it is full day', () => {
  for (const tier of EVERY) {
    const me = survivor(0, 12), L = level([me]), ctx = { tier }, burnt = seconds => { const was = L.it.st.burn; L.go(seconds, ctx, () => { L.it.st.next = ALONE; for (const e of L.it.bodies) { e.cool = 9; e.raged = true; e.sinceCall = 0; e.rushT = 9; } }); return (L.it.st.burn - was) * B.BURN / seconds; };
    L.it.st.k = .7; L.it.st.stage = 2; L.it.st.clock = -ALONE; L.it.st.mirrors.fill(1); L.it.light(); burnt(B.BURN * .24); assert.equal(L.it.boss, null); burnt(B.BURN * .03); assert.equal(!!L.it.boss, tier.tricks >= 3, named(tier)); if (!L.it.boss) burnt(B.BURN * .24); assert.ok(L.it.boss && L.it.boss.state === 'descend'); assert.ok(burnt(1) > .97, 'no shadow yet'); burnt(K.falls); const slow = burnt(2); assert.ok(tier.tricks >= 2 ? Math.abs(slow - K.shadow[tier.tricks - 2]) < .03 : slow > .97, `${named(tier)}: ${slow}`);
    const e = L.it.boss; L.it.hit(e, 1e4); burnt(.1); assert.ok(burnt(2) > .97, 'and none while it lies'); e.hp = e.max; e.state = 'hunt'; L.it.free(); const all = { ...ctx }; L.go(2, all); assert.equal(e.state === 'gone', tier.tricks < 3, named(tier)); if (tier.tricks >= 3) { L.go(B.DAWN.time - 4, all); assert.notEqual(e.state, 'gone'); L.go(3, all); assert.equal(e.state, 'gone'); } L.go(4, all); assert.equal(L.it.boss, null);
  }
});

test('a partner is shown its call and its second blow, and knows its health', () => {
  const tier = D.at(3), L = duel(tier, { at: [0, 202.2] }), told = [], g = B.play({ moment: ev => told.push(ev), tier: () => tier }), seen = new Set(); g.build(5, 'start', field()); g.guest(true); let n = 0, ts = 0; const show = () => { if (++n % 3 === 0) g.apply(JSON.parse(JSON.stringify(L.it.frame())), ts += .1); g.update(DT, { targets: [L.me], authoritative: false, tier }); if (g.boss) seen.add(g.boss.state); };
  L.go(1, show); assert.equal(g.boss.max, tier.boss.hp); assert.ok(Math.abs(g.boss.stats.damage * tier.hurt - tier.boss.blow) < 1e-9); L.it.hit(L.e, L.e.max * .6); L.go(9, show); L.me.z -= 6; L.e.state = 'hunt'; L.e.rushT = L.e.cool = 0; L.go(3, show); for (const s of ['attack', 'call', 'again', 'rush']) assert.ok(seen.has(s), s); assert.ok(told.some(v => v.type === 'boss' && v.what === 'call')); assert.ok(g.boss.attackN >= 2);
  // Whoever takes the level over in the middle of a call goes on with it.
  L.e.raged = false; L.e.hp = L.e.max * .4; L.e.state = 'hunt'; L.go(.3, show); assert.equal(g.boss.state, 'call'); g.adopt(); for (let t = 0; t < 4; t += DT) g.update(DT, { targets: [L.me], tier }); assert.notEqual(g.boss.state, 'call');
});

test('far out in the country there are few, and something keeps every landmark', () => {
  const l = P.LANDMARKS.find(q => q.id === 'arena'), me = survivor(l.x + 6000 * 0 + 2600, 4600), { it, go } = level([me], { stage: 1 }); go(60); assert.ok(upright(it).length <= 1, 'the open country is nearly empty');
  me.x = l.x + l.r + 60; me.z = l.z; go(1); const kept = upright(it).filter(e => e.home); assert.ok(kept.length >= 1 && kept.length <= 3); assert.ok(kept.every(e => dist(e.pos, l) < l.r + 8));
});

/* ---------- how hard, by the level's place in the run ---------- */
const T = n => D.at(n), bearing = (e, p) => Math.atan2(e.pos.x - p.x, e.pos.z - p.z), apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// Somebody under one lamp, and Shades who have seen them, all on one side.
function besieged(n, tier, players = 1) {
  const me = survivor(0, 300), l = level([me], { world: field({ lamps: [lamp(0, 300, { group: 'lamps-9' })] }), stage: 2 }); l.it.st.clock = 21; const all = Array.from({ length: n }, (_, i) => l.it.spawn('shade', -8 + i * 16 / (n - 1), 318, 'roam'));
  return { me, all, ...l, go: (s, each) => l.go(s, { tier, players }, t => { for (const e of l.it.bodies.filter(e => !all.includes(e))) e.hp = -1; if (each) each(t); }) };
}

test('told no tier, or the plain one, it is the game as it was', () => {
  const a = B.initialState(3), b = B.initialState(3); run(a, 1); assert.equal(B.TASK[0].turn, B.TURN); assert.equal(B.TASK[0].last, B.BLINK); assert.equal(B.turnRate(1), B.turnRate(1, B.TASK[0].turn)); assert.equal(B.TASK[0].lunge, 0); assert.equal(B.TASK[0].haste, 1);
  for (let t = 0; t < 1 - 1e-6; t += .05) B.step(b, { dt: .05, targets: [], tier: D.PLAIN }); assert.deepEqual(a, b);
  for (const [low, players, most] of [[false, 1, 12], [false, 2, 18], [true, 1, 8], [true, 2, 12]]) { const { it, go } = level([survivor(0, 300)], { stage: 1, low: () => low }); go(.1, { players }); assert.equal(it.cap(), most); assert.equal(it.spawn('shade', 30, 300).hp, B.SHADE.hp); }
  const { all, go, it } = besieged(6, D.PLAIN); go(8); assert.ok(all.every(e => e.post === null && !e.waits && e.go === 0)); assert.equal(it.frame()[11], 0);
});

test('the later the level, the more of them come together, from more sides; a phone never shows more than it did', () => {
  const most = [], together = [], sides = [];
  for (const n of [1, 2, 3, 4]) {
    const born = [], me = survivor(0, 0), { it, go } = level([me], { stage: 2, born: e => { if (!e.boss) born.push([it.clock, bearing(e, me), dist(e.pos, me)]); } }); let top = 0;
    go(150, { tier: T(n) }, t => { it.st.next = ALONE; it.st.k = .7; top = Math.max(top, upright(it).length); if (Math.floor(t) % 25 === 24) for (const e of it.bodies) if (!e.boss) e.hp = -1, it.hit(e, 9); });
    const groups = new Map(); for (const [t, a] of born) groups.set(t, [...groups.get(t) || [], a]); const size = Math.max(...[...groups.values()].map(g => g.length)); together.push(size); most.push(top);
    sides.push(Math.max(...[...groups.values()].map(g => Math.max(0, ...g.flatMap(a => g.map(b => apart(a, b))))))); assert.ok(born.every(b => b[2] >= 13.9), 'none comes up beside somebody'); assert.ok(top <= T(n).most, `${top} at once at ${n}`);
    const phone = level([me], { stage: 2, low: () => true }); phone.go(.1, { tier: T(n) }); assert.ok(phone.it.cap() <= 8); phone.go(.1, { tier: T(n), players: 2 }); assert.ok(phone.it.cap() <= 12);
  }
  assert.deepEqual(together.map((n, i) => n <= T(i + 1).group), [true, true, true, true]); assert.equal(together[0], 1); assert.ok(together[1] === 2 && together[2] === 3 && together[3] >= 4, String(together)); assert.ok(most[0] < most[2] && most[2] < most[3], String(most)); assert.ok(sides[1] > 1.2 && sides[2] > 1.2, 'front and back at once');
});

test('from level 2 on a crank has to be held longer, and the later the level, the sooner time begins to slip', () => {
  const held = n => { const st = B.initialState(5), me = survivor(crank(1).x, crank(1).z), out = []; B.take(st, 1); let t = 0; for (; st.mirrors[1] < 1; t += .05) B.step(st, { dt: .05, targets: [me], tier: T(n) }, out); return t; }, t = [1, 2, 3, 4].map(held);
  assert.ok(t[0] < B.TURN && t.slice(1).every(v => v > B.TURN && v < 17), t.map(v => v.toFixed(1)).join(' '));
  const slips = n => { const out = []; for (let k = 0; k < 20; k++) { const st = B.initialState(5); st.k = .4; st.stage = 1; for (let i = 0; i < 1200; i++) B.step(st, { dt: .05, targets: [], tier: n ? T(n) : undefined }, out); } return out.filter(e => e.type === 'hiccup').length / 20; };   // (when it slips is chance: a mean of twenty)
  assert.equal(slips(0), 0); assert.equal(slips(2), 0); assert.ok(slips(3) > 1.5 && slips(4) > slips(3) - .5, `${slips(3)} ${slips(4)}`); assert.ok(B.TASK[4].last > B.TASK[3].last && B.TASK[3].last > B.TASK[2].last && B.TASK[2].last >= B.TASK[1].last);
});

test('from level 2 on some hold somebody in the light from the front while others close the way behind', () => {
  for (const n of [1, 2, 3]) {
    const { me, all, it, go } = besieged(6, T(n)); let struck = 0, inside = 0; const on = new Map(); go(11, () => { it.st.next = ALONE; for (const e of all) { struck += e.attackN; const lit = e.state === 'hunt' && scorched(it, e.pos) ? (on.get(e) || 0) + DT : 0; on.set(e, lit); inside = Math.max(inside, lit); } });
    const behind = all.filter(e => e.behind && e.post !== null); assert.equal(struck, 0); assert.ok(inside < .4, 'nobody crosses the light');
    if (n === 1) { assert.equal(behind.length, 0); continue; } const front = all.filter(e => !behind.includes(e)); assert.equal(behind.length, 3); for (const e of behind) { assert.ok(e.still, 'it stands there'); assert.ok(Math.min(...front.map(q => apart(bearing(q, me), bearing(e, me)))) > 1, 'on the far side'); }
    // Out of the light there is nothing to go round: all of them come.
    me.x = 60; go(.6); assert.ok(all.every(e => e.post === null));
  }
});

test('from level 3 on they wait at the edge, hiss half a second before the lamps falter, and come as one', () => {
  for (const n of [2, 3, 4]) {
    const { me, all, it, events, go } = besieged(6, T(n)); let waiting = 0; go(10, () => { it.st.next = ALONE; waiting = Math.max(waiting, all.filter(e => e.post !== null && e.still).length); }); events.length = 0; let hissed = 0, blinked = 0, near = 99, fast = 0; it.st.next = 2; const was = new Map();
    go(2 + B.TASK[n].last, t => { if (!hissed && events.some(e => e.type === 'omen')) hissed = t; if (!blinked && it.st.blink > 0) blinked = t; if (it.st.blink > 0) for (const e of all) { near = Math.min(near, dist(e.pos, me)); const o = was.get(e); if (o && t - o.t > .4) { if (e.state === 'hunt' && o.hunt) fast = Math.max(fast, Math.hypot(e.pos.x - o.x, e.pos.z - o.z) / (t - o.t)); was.delete(e); } if (!was.has(e)) was.set(e, { x: e.pos.x, z: e.pos.z, t, hunt: e.state === 'hunt' }); } });
    assert.ok(near < 1.6, 'they get there'); assert.ok(fast < 6.8, `whoever runs is faster (${fast.toFixed(1)})`); if (n === 2) { assert.equal(hissed, 0); continue; }
    assert.equal(waiting, 6); assert.ok(blinked - hissed > .35 && blinked - hissed < .65, `${(blinked - hissed).toFixed(2)} s before`); assert.equal(it.frame()[11], 1);
  }
});

test('in the dark whoever is there first waits out of reach for the others, but not for ever', () => {
  const me = survivor(0, 200), { it, go, events } = level([me], { stage: 1 }); it.st.clock = -ALONE; const a = it.spawn('shade', 0, 226, 'roam'); go(4, { tier: T(3) }); assert.ok(a.waits && dist(a.pos, me) > 16, `it waits ${dist(a.pos, me).toFixed(1)} m off`); assert.ok(!events.some(e => e.type === 'omen'));
  const more = [-6, -2, 2, 6].map(x => it.spawn('shade', x, 224, 'roam')); go(1.4, { tier: T(3) }); assert.ok(events.some(e => e.type === 'omen')); assert.ok([a, ...more].filter(e => e.go > it.clock).length >= 4); go(4, { tier: T(3) }); assert.ok(a.attackN + more.reduce((n, e) => n + e.attackN, 0) > 0);
  const alone = level([me], { stage: 1 }); alone.it.st.clock = -ALONE; const b = alone.it.spawn('shade', 0, 226, 'roam'); alone.go(14, { tier: T(4) }); assert.ok(b.attackN > 0, 'nobody else came: it comes alone');
});

test('a step back does not save one from an arm on the hard levels, running does', () => {
  const blows = (tier, speed) => { const me = survivor(0, 200), { it, go } = level([me], { stage: 1 }); it.st.clock = -ALONE; const e = it.spawn('shade', 0, 201.4, 'hunt'); let hits = 0, n = 0; e.cool = 0; go(3, { tier, pace: tier.speed }, () => { if (e.state === 'attack' || n) me.z -= speed * DT; if (e.attackN > n) { n = e.attackN; if (dist(e.pos, me) < B.SHADE.reach + .55) hits++; } }); return hits; };
  assert.equal(blows(D.PLAIN, 2.2), 0); assert.ok(blows(T(3), 2.2) > 0); assert.ok(blows(T(4), 0) > 0); for (const n of [1, 2, 3, 4]) assert.equal(blows(T(n), 6.8), 0, 'level ' + n);
});

test('the story can be played to its end at every place in the run, alone and by two', () => {
  for (const [n, plans] of [[1, [[0, 2, 1]]], [3, [[0, 2, 1]]], [4, [[0, 2], [1]]]]) {
    const { bots, events, seen } = whole(plans, 4, T(n)); assert.ok(bots.every(b => b.out > 100 && b.out < 1100), `${n}: out after ${bots.map(b => b.out)}`); assert.equal(events.filter(e => e.type === 'catch').length, 3); assert.ok(seen.most <= D.crowd(T(n), 12, false, bots.length), String(seen.most)); assert.ok(Math.min(...seen.spawns) >= 13.9); assert.ok(seen.worst < .4, `one stood in the light for ${seen.worst.toFixed(2)} s`);
  }
});

/* ---------- partners ---------- */
const wire = d => JSON.parse(JSON.stringify(d));
test('a guest who is shown the frames sees the same', () => {
  const world = city(), a = player('me', 0, 418, [0, 2]), b = player('p1', 2, 418, [1]), host = B.play({}), told = [], guest = B.play({ moment: (ev, quiet) => { if (!quiet) told.push(ev); } }), ghost = city(); host.build(21, 'start', world); guest.build(21, 'start', ghost); guest.guest(true);
  const mine = { ...b, local: true }, theirs = { ...a, local: false }, asks = { take: i => host.take(i), light: () => host.light(), hit: (e, d) => { const g = guest.bodies.find(q => q.id === e.id); return g ? guest.hit(g, d) : false; } }; let worst = 0, big = 0, n = 0, t = 0;
  for (; t < 900 && !(a.out && b.out); t += DT) {
    a.play(host, world, DT, t); b.play(host, world, DT, t, asks); host.update(DT, { targets: [a, b], players: 2 }); Object.assign(mine, b, { local: true, play: undefined }); Object.assign(theirs, a, { local: false, play: undefined }); guest.update(DT, { targets: [mine, theirs], players: 2, authoritative: false });
    if (++n % 3 === 0) { const f = wire(host.frame()), size = JSON.stringify(f).length; big = Math.max(big, size); guest.apply(f, t); const hits = guest.report(); if (hits) host.applyHits('p1', wire(hits)); }
    if (n % 30 === 0) { for (const e of upright(host)) { const g = guest.bodies.find(q => q.id === e.id); if (!g) continue; worst = Math.max(worst, dist(g.pos, e.pos)); } assert.equal(guest.st.stage, host.st.stage); assert.deepEqual(guest.st.up, host.st.up); assert.ok(Math.abs(guest.st.k - host.st.k) < .01); assert.deepEqual(guest.st.mirrors.map(v => v >= 1), host.st.mirrors.map(v => v >= 1)); assert.ok(Math.abs(guest.bodies.length - host.bodies.length) <= 3); }
  }
  assert.ok(a.out && b.out, 'both are out'); assert.ok(worst < 2.5, `a body was ${worst.toFixed(2)} m off`); assert.ok(big < 1500, `${big} letters a frame`);
  const heard = types(told); for (const type of ['turn', 'catch', 'lit', 'stage', 'hiccup', 'freed', 'open', 'rise', 'boss']) assert.ok(heard.includes(type), 'the guest was told of ' + type); assert.equal(heard.filter(x => x === 'catch').length, 3); assert.equal(heard.filter(x => x === 'freed').length, 1); assert.equal(ghost.gateOpen, 'sun');
});

test('a guest hears them hiss, and its lamps falter as long as the host\'s', () => {
  const { it, go } = besieged(6, D.at(3)), told = [], g = B.play({ moment: (ev, quiet) => { if (!quiet) told.push(ev.type); }, tier: () => D.at(3) }); g.build(5, 'start', field()); g.guest(true); go(10, () => { it.st.next = ALONE; }); g.apply(wire(it.frame()), 1); told.length = 0; it.st.next = 1.2; let k = 0;
  go(1.4, () => { if (++k % 3 === 0) { g.update(DT * 3, { targets: [survivor(0, 300)], players: 2, authoritative: false, tier: D.at(3) }); g.apply(wire(it.frame()), 1 + k * DT); } }); assert.ok(told.indexOf('omen') >= 0 && told.indexOf('omen') < told.indexOf('hiccup'), String(told)); assert.ok(Math.abs(g.st.blink - it.st.blink) < .2 && g.st.blink > 2);
});

test('one who joins late finds everything as it is, without a word', () => {
  const { it } = level([survivor(0, 12)], { stage: 2 }); it.st.mirrors.fill(1); it.light(); it.st.burn = .6; it.update(DT, { targets: [survivor(0, 12)] }); const told = [], late = B.play({ moment: (ev, quiet) => { if (!quiet && ev.type !== 'rise') told.push(ev.type); } }); late.build(5, 'start', field()); late.guest(true); late.apply(wire(it.frame()), 1);
  assert.deepEqual(told.filter(x => x !== 'boss'), []); assert.equal(late.st.lit, true); assert.equal(late.st.stage, 2); assert.ok(Math.abs(late.st.burn - it.st.burn) < .01); assert.equal(late.bodies.length, it.bodies.length);
});

test('bad frames and bad reports change nothing', () => {
  const { it } = level([survivor(0, 12)], { stage: 1 }); it.spawn('shade', 20, 20, 'roam'); const good = wire(it.frame()), g = B.play({}); g.build(5, 'start', field()); g.guest(true); g.apply(good, 1); const was = JSON.stringify(g.frame());
  for (const bad of [null, 7, [], 'x', [1, 2], good.slice(0, 9), Object.assign([...good], { 2: [1, 'a', 3] }), Object.assign([...good], { 10: 4 }), Object.assign([...good], { 0: null })]) g.apply(bad, 2); assert.equal(JSON.stringify(g.frame()), was);
  g.apply(Object.assign([...good], { 10: [...good[10], [1, 2], 'x', [NaN, 0, 0, 0, 0, 0, 0, 0], [900, 7, 0, 0, 0, 0, 0, 0]] }), 2); assert.equal(g.bodies.length, 1);
  for (const bad of [null, 5, [[1]], [['a', 'b']], [[1, NaN]]]) it.applyHits('p1', bad); assert.equal(it.bodies[0].hp, B.SHADE.hp);
});

test('a partner\'s shot counts once, and whoever takes over counts on', () => {
  const me = survivor(0, 200), { it, go } = level([me], { stage: 1 }), e = it.spawn('shade', 30, 200, 'roam'); go(.1); it.applyHits('p1', [[e.id, 20]]); it.applyHits('p1', [[e.id, 20]]); assert.equal(e.hp, B.SHADE.hp - 2); it.applyHits('p1', [[e.id, 25]]); assert.ok(Math.abs(e.hp - (B.SHADE.hp - 2.5)) < 1e-9);
  // The host leaves in the middle of a burn: a guest goes on with what it was shown.
  it.st.mirrors.fill(1); it.light(); go(3); const g = B.play({}), world = field(), you = survivor(0, 14); g.build(5, 'start', world); g.guest(true); g.apply(wire(it.frame()), 1); const ids = g.bodies.map(q => q.id); g.adopt(); assert.equal(g.host, true);
  const left = g.bodies.find(q => q.id === e.id); g.applyHits('p2', [[e.id, 30]]); assert.equal(left.hp, Math.round(e.hp * 10) / 10, 'what the old host had counted is not counted again'); g.applyHits('p2', [[e.id, 40]]); assert.ok(left.hp < e.hp);
  const fresh = g.spawn('shade', 40, 40); assert.ok(!ids.includes(fresh.id)); for (let t = 0; t < 90 && !g.st.free; t += DT) g.update(DT, { targets: [you], players: 1 }); assert.equal(g.st.free, true); for (let t = 0; t < 12; t += DT) g.update(DT, { targets: [you], players: 1 }); assert.equal(world.gateOpen, 'sun');
});

test('coming back from the level after, it is day and the gate stands open', () => {
  const me = survivor(B.BACK_ENTRY.x, B.BACK_ENTRY.z), { it, world, go } = level([me], { from: 'back' }); assert.equal(it.st.free, true); assert.equal(it.st.stage, 4); assert.equal(world.gateOpen, 'sun'); go(40); assert.equal(it.bodies.length, 0, 'the day is empty of Shades'); assert.equal(B.leaving(me, it.st), null); assert.equal(B.leaving({ x: 0, z: B.EXIT.z - 1 }, it.st), 'forward');
});

test('a Blood Moon\'s pace hurries them', () => {
  const far = pace => { const me = survivor(0, 200), { it, go } = level([me], { stage: 1 }), e = it.spawn('shade', 0, 176, 'roam'); it.st.clock = -ALONE; go(2.5, { pace }); return 24 - dist(e.pos, me); }; assert.ok(far(1.3) > far(1) * 1.15);
});

/* ---------- on the real ground ---------- */
// Everywhere a survivor can walk to from the start, on a grid of a metre, through whatever gates and slabs stand open.
function walked(world) {
  const nav = P.nav(world), X = 330, Z0 = -480, Z1 = 450, W = 2 * X + 1, seen = new Uint8Array(W * (Z1 - Z0 + 1)), list = [], put = (x, z) => { if (x < -X || x > X || z < Z0 || z > Z1) return; const k = (z - Z0) * W + x + X; if (seen[k] || !nav.open(x, z, .4) || z < -432 && !world.clear(x, z, .4)) return; seen[k] = 1; list.push(x, z); };
  put(B.START.x, B.START.z); while (list.length) { const z = list.pop(), x = list.pop(); put(x + 1, z); put(x - 1, z); put(x, z + 1); put(x, z - 1); }
  return (x, z, r = 2.6) => { for (let i = Math.ceil(x - r); i <= x + r; i++) for (let j = Math.ceil(z - r); j <= z + r; j++) if (Math.hypot(i - x, j - z) <= r && i >= -X && i <= X && j >= Z0 && j <= Z1 && seen[(j - Z0) * W + i + X]) return true; return false; };
}
test('in the real city the way is open at every stage: to each crank, to the altar, and at last through the gate', () => {
  for (const seed of [1, 7]) {
    const world = P.world(seed), M = P.machines(world);
    for (const [stage, mirrors] of [[0, [0, 0, 0]], [1, [1, 0, 0]], [2, [1, 0, 1]], [2, [1, 1, 1]], [3, [0, 0, 0]], [3, [1, 1, 1]]]) {
      const st = B.initialState(seed); st.stage = stage; st.mirrors = mirrors.slice(); st.up = Object.fromEntries(P.slabsUp(stage, mirrors, seed).map(id => [id, true])); M.set(st); const there = walked(world);
      for (const m of B.MIRRORS) assert.ok(there(m.crank.x, m.crank.z), `seed ${seed}, stage ${stage}: ${m.name}`); assert.ok(there(0, 10.2, 1.5) || there(0, -10.2, 1.5) || there(8, 8, 2), `seed ${seed}, stage ${stage}: the altar`); assert.ok(there(B.GATE.x, B.GATE.z + 8), `seed ${seed}, stage ${stage}: before the gate`); assert.ok(!there(B.GATE.x, B.GATE.z - 6, 3), 'which is shut');
    }
    const day = B.initialState(seed, 'back'); M.set(day); world.gateOpen = 'sun'; const p = { x: 0, z: B.GATE.z + 6 }; for (let i = 0; i < 200; i++) { p.z -= .3; world.resolve(p, .35); } assert.ok(B.leaving(p, day) === 'forward', `one stops at ${p.z.toFixed(1)}`); assert.ok(world.clear(B.BACK_ENTRY.x, B.BACK_ENTRY.z, .5)); assert.ok(world.clear(B.START.x, B.START.z, .5));
  }
});

test('in the real city they come up, hunt round corners, and stay out of its lamplight', () => {
  const it = B.play({}), me = survivor(0, 300, { moving: true }); it.build(7); it.st.clock = 60; it.st.stage = 1; it.st.k = .4; it.st.next = ALONE; let worst = 0, near = 99, most = 0; const on = new Map();
  for (let t = 0; t < 60; t += DT) { it.update(DT, { targets: [me], players: 1 }); for (const e of it.bodies) { near = Math.min(near, dist(e.pos, me)); assert.ok(it.world.clear(e.pos.x, e.pos.z, .15), `${e.state} at ${e.pos.x}, ${e.pos.z}`); const lit = ['roam', 'hunt', 'search'].includes(e.state) && scorched(it, e.pos) ? (on.get(e) || 0) + DT : 0; on.set(e, lit); worst = Math.max(worst, lit); } most = Math.max(most, it.bodies.length); }
  assert.ok(most >= 2, 'some came'); assert.ok(near < 3, `the nearest came to ${near.toFixed(1)} m`); assert.ok(worst < .6, `one stood in the light for ${worst.toFixed(2)} s`);
});

/* ---------- wiring ---------- */
test('the game boots it after its world and before game.js, and finds in it all that it asks for', () => {
  const boot = read('public/boot.mjs'), game = read('public/game.js'); assert.ok(boot.indexOf("'bloodeclipse.js'") > 0 && boot.indexOf("'bloodeclipse.js'") < boot.indexOf("'game.js'")); assert.ok(boot.indexOf("'helion/all.js'") > 0 && boot.indexOf("'helion/all.js'") < boot.indexOf("'bloodeclipse.js'"));
  for (const [, name] of game.matchAll(/HollowOssuary\.([A-Za-z_]+)/g)) assert.ok(name in B, 'HollowBloodEclipse.' + name); const src = read('public/bloodeclipse.js'), made = src.slice(src.indexOf('const RELIC = ['));
  for (const name of new Set([...game.matchAll(/ossuaryWorld\??\.([A-Za-z_]+)/g), ...game.matchAll(/ossuaryLevel\(\)\??\.([A-Za-z_]+)/g)].map(m => m[1]))) assert.ok(new RegExp('\\b' + name + '\\b').test(made), 'the world has ' + name);
  for (const name of ['open', 'world', 'nav', 'darkness', 'drives', 'weather', 'mapNear', 'mapWide', 'mapMarks', 'floorAt', 'footing', 'startle', 'life', 'sight', 'load', 'ahead', 'prewarm', 'show', 'hide', 'keepSky', 'free', 'guest', 'build', 'update', 'resolve', 'blocks', 'bodyBlocks', 'trace', 'hit', 'laser', 'enemies', 'take', 'relicAt', 'relics', 'canStart', 'start', 'atGate', 'gateOpen', 'status', 'frame', 'apply', 'report', 'applyHits', 'adopt', 'clearEnemies', 'stopSound', 'noise', 'wade', 'frameHead', 'qaSpawn', 'qa', 'torch', 'loaded', 'shown', 'dressed']) assert.ok(new RegExp('\\b' + name + '\\b').test(made), 'the world has ' + name);
});
