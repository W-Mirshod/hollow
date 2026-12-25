'use strict';
// The Hollow Mother's fight, by the level's place in the run (public/heart.js, public/difficulty.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../public/heart.js');
const D = require('../public/difficulty.js');

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), K = H.KINDS.mother, TIERS = [D.PLAIN, ...D.TIERS];
// Open ground with a few round pillars: all that play() asks of a world.
function field(pillars = []) {
  const hit = (x, z, r) => pillars.find(p => Math.hypot(x - p.x, z - p.z) < p.r + r - 1e-9), made = new Map();
  return {
    gateOpen: false, changes: 0, setLamp() {}, door() {}, round() {}, grave: () => null, clear: (x, z, r) => !hit(x, z, r), blocks: (x, y, z) => !!hit(x, z, 0),
    resolve(p, r) { const o = hit(p.x, p.z, r); if (o) { const d = Math.hypot(p.x - o.x, p.z - o.z) || 1; p.x = o.x + (p.x - o.x) / d * (o.r + r); p.z = o.z + (p.z - o.z) / d * (o.r + r); } return p; },
    at(x, z) { return this.block(Math.floor(x / 128), Math.floor(z / 128)); },
    block(bx, bz) { const k = bx + ' ' + bz; if (!made.has(k)) made.set(k, { bx, bz, x0: bx * 128, z0: bz * 128, solids: pillars.flatMap(p => [p.x - bx * 128, p.z - bz * 128, p.r, 0, 0, 1, 0, 0, 9]) }); return made.get(k); }
  };
}
// The level at a stage of its story. go(seconds, each): time passes.
function level(tier, stage, targets, { world = field(), low = false } = {}) {
  const events = [], it = H.play({ tier: () => tier, low: () => low, scares: () => false, moment: ev => events.push({ ...ev, at: it.clock }) }), ctx = () => ({ targets, players: targets.length, tier, pace: tier.speed });
  it.build(5, world); it.update(.01, ctx()); it.use('key'); it.use('door'); it.st.towers.fill(true); it.update(.01, ctx());
  if (stage === 'escape') { it.st.altars.fill(99); it.update(.01, ctx()); for (let t = 0; t < H.RUN.rupture + .1; t += .05) it.update(.05, ctx()); assert.equal(it.st.stage, 'escape'); it.st.front = 1e4; }
  const go = (seconds, each) => { for (let t = 0; t < seconds - 1e-6; t += .05) { it.update(.05, ctx()); if (each) each(); } };
  return { it, events, go, count: type => events.filter(e => e.type === type).length, others: () => it.bodies.filter(e => !e.boss && e.state !== 'dead') };
}
const me = (x, z, more) => ({ x, z, yaw: 0, id: 'me', local: true, moving: false, ...more });
// Nobody but her (and those she calls: `keep`).
const alone = l => { for (const e of l.others()) if (!e.mine) e.hp = 1, l.it.wound(e, 99); };

test('her health and her blow go by the level\'s place; as it was, she is as she was, for any number of survivors', () => {
  const at = (tier, n = 1) => { const l = level(tier, 'escape', Array.from({ length: n }, (_, i) => me(i * 3, -40, { id: 'p' + i }))); return l.it.mother; };
  for (const n of [1, 3]) { const m = at(D.PLAIN, n); assert.equal(m.hp, 170); assert.equal(m.max, 170); assert.equal(m.stats.damage, 58); assert.equal(m.blows, K.blows); }
  D.TIERS.forEach(t => { const m = at(t); assert.equal(m.hp, t.boss.hp); assert.ok(Math.abs(m.stats.damage * t.hurt - t.boss.blow) < 1e-9); assert.ok(t.boss.blow < 100, 'one blow kills'); assert.ok(at(t, 2).hp > m.hp); });
  assert.deepEqual(D.TIERS.map(t => at(t).blows.length - 1), [1, 1, 1, 2]);
});

test('she lies as long as the level lets her, and gets up with others from the second level on', () => {
  const lies = TIERS.map(tier => {
    const s = me(0, -40), l = level(tier, 'escape', [s]), m = l.it.mother; l.go(3); alone(l); l.it.wound(m, 999); assert.equal(m.state, 'down');
    let t = 0; while (m.state === 'down' && t < 30) { l.go(.05); t += .05; } assert.ok(Math.abs(t - K.down * tier.rests) < .2, `${t} s`); assert.equal(m.hp, Math.round(m.max * .45)); assert.equal(l.count('rises'), 1); return t;
  });
  assert.ok(lies[1] > lies[2] && lies[2] > lies[3] && lies[3] > lies[4] && lies[4] < 7);
  // How many come within two seconds of her getting up (the map's own are held back by the clock of the ritual: none is due in it).
  const comes = TIERS.map(tier => { const s = me(0, 0), l = level(tier, 'ritual', [s]), m = l.it.spawn('mother', 0, 60, 'down'); l.it.st.stage = 'duel'; m.t = 99; l.go(.05); const was = l.it.bodies.length; l.go(3); const up = l.others(); assert.ok(up.every(e => dist(e.pos, s) > 20)); return l.it.bodies.length - was; });
  assert.deepEqual(comes.slice(0, 2), [0, 0]); assert.ok(comes[2] >= 1 && comes[3] >= comes[2] && comes[4] >= 4, comes.join());
});

test('from the third level on she calls when half dead, once; on the fourth again and again; never past what the level holds', () => {
  const calls = TIERS.map(tier => { const s = me(0, -60, { hidden: false }), l = level(tier, 'escape', [s]), m = l.it.mother; let still = null, moved = 0; l.go(3); l.it.wound(m, m.max * .55);
    l.go(5, () => { if (m.state === 'call') { moved = Math.max(moved, still ? dist(still, m.pos) : 0); still = still || { ...m.pos }; } assert.ok(l.others().length <= l.it.cap()); }); assert.ok(moved < .01, 'she stands while she calls'); const half = l.count('calls'); l.go(H.MOTHER.every * 2 + 8, () => assert.ok(l.others().length <= l.it.cap())); return [half, l.count('calls')]; });
  assert.deepEqual(calls.slice(0, 4), [[0, 0], [0, 0], [0, 0], [1, 1]]); assert.ok(calls[4][0] === 1 && calls[4][1] >= 3, calls[4].join());
});

// Somebody she comes for, who does `how(blow, seconds since her arm went up, metres to her)` metres a second straight away from her.
function struck(tier, how) {
  const s = me(0, -30), l = level(tier, 'duel', [s]); l.it.st.stage = 'duel'; const m = l.it.spawn('mother', 0, -24, 'hunt'); m.cool = 0; let landed = 0, was = 0, first = null, up = null; const blows = [];
  l.go(m.blows[m.blows.length - 1], () => { l.it.st.since = 0; if (m.state === 'attack' && up === null) up = l.it.clock - m.t; if (m.attackN !== was) { was = m.attackN; blows.push(l.it.clock - up); if (first === null) first = l.it.clock - up; if (dist(m.pos, s) < K.reach + .55) landed++; }
    if (m.state === 'attack') { const d = dist(m.pos, s), v = how(m.t) * .05; s.x += (s.x - m.pos.x) / d * v; s.z += (s.z - m.pos.z) / d * v; } });
  return { landed, first, blows };
}
test('every blow is seen coming, and whoever runs when the arm goes up is out of reach of all of them', () => {
  for (const tier of TIERS) {
    const stands = struck(tier, () => 0), runs = struck(tier, t => t > .35 ? 6.8 : 0), walks = struck(tier, () => 3);
    assert.ok(stands.first >= .65, `${stands.first} s`); assert.equal(stands.landed, tier.tricks >= 3 ? 2 : 1); assert.equal(runs.landed, 0, 'one can run from it'); assert.equal(walks.landed, 0);
    if (tier.tricks >= 3) assert.ok(stands.blows[1] - stands.blows[0] > .85 && stands.blows[1] - stands.blows[0] > tier.breath, 'the second lands after the breath a survivor has');
  }
});

test('on the fourth level she breaks out when the third altar burns, for half a minute, once, and goes under', () => {
  for (const tier of TIERS) {
    const s = me(0, 20), l = level(tier, 'ritual', [s]), light = n => { for (let i = 0; i < 4; i++) l.it.st.altars[i] = i < n ? 30 : 0; }; light(2); l.go(4, () => light(2)); assert.equal(l.it.mother, null);
    let first = null; l.go(8, () => { light(3); if (l.it.mother && !first) first = { d: dist(l.it.mother.pos, s), state: l.it.mother.state }; }); if (tier.tricks < 3) { assert.equal(l.it.mother, null); continue; }
    assert.equal(first.state, 'rise'); assert.ok(first.d > 12, `${first.d} m`); assert.equal(l.count('early'), 1); const m = l.it.mother; l.it.wound(m, 100); assert.equal(m.hp, m.max - 100);
    s.x = 300; l.go(H.MOTHER.out + 6, () => light(3)); assert.equal(l.it.mother, null, 'she has gone under'); assert.equal(l.count('sinks'), 1); l.go(20, () => light(3)); assert.equal(l.count('early'), 1);
    // What she lost then she has lost.
    light(4); l.go(H.RUN.rupture + .3); assert.equal(l.it.st.stage, 'escape'); assert.ok(l.it.mother.hp === m.max - 100 && l.it.mother.max === m.max);
  }
});
test('out before her time and brought down, or when the Heart tears, she goes under at once; there is never a second one', () => {
  const out = () => { const s = me(10.6, 10.6), l = level(D.at(4), 'ritual', [s]); l.it.st.altars.fill(30, 0, 3); l.go(4, () => l.it.st.altars.fill(30, 0, 3)); assert.ok(l.it.mother); return l; };
  const a = out(); a.it.wound(a.it.mother, 999); a.go(8); assert.equal(a.it.mother, null); assert.equal(a.count('rises'), 0);
  const b = out(); b.it.st.altars.fill(30); b.go(.1); assert.equal(b.it.st.stage, 'rupture'); assert.equal(b.it.mother.state, 'sink'); b.go(H.RUN.rupture + .2); assert.equal(b.it.bodies.filter(e => e.boss).length, 1); assert.equal(b.it.mother.state, 'rise');
});

test('in the run she cuts off whoever leaves her behind on the fourth level, never close by, and not on the last stair', () => {
  const ahead = (tier, z) => { let n = 0; for (let i = 0; i < 12; i++) { const s = me(0, z + 150), l = level(tier, 'escape', [s]); l.go(3); s.z = z; const was = l.count('breaks'); l.go(3.2); const m = l.events.filter(e => e.type === 'breaks')[was]; if (m) { assert.ok(dist(m, s) >= 25.9, `${dist(m, s)} m`); n += m.z < s.z - 10; } } return n; };
  assert.equal(ahead(D.PLAIN, -200), 0); assert.equal(ahead(D.at(4), -200), 12); assert.equal(ahead(D.at(4), H.EXIT.z + 60), 0);
});

test('no corner is safe from her: held up, she strikes from further off or goes round', () => {
  const ring = Array.from({ length: 24 }, (_, i) => ({ x: Math.sin(i / 24 * 6.2832) * 5, z: -40 + Math.cos(i / 24 * 6.2832) * 5, r: .6 })), s = me(0, -40), l = level(D.at(4), 'duel', [s], { world: field(ring) }); l.it.st.stage = 'duel'; const m = l.it.spawn('mother', 0, -20, 'hunt');
  l.go(25, () => { l.it.st.since = 0; }); assert.ok(m.attackN > 0 || l.count('breaks') > 0);
});

test('a partner is shown it: her calling, her going under, her health', () => {
  const s = me(10.6, 10.6), l = level(D.at(4), 'ritual', [s]), heard = [], guest = H.play({ tier: () => D.at(4), moment: ev => heard.push(ev.type) }); guest.build(5, field()); guest.guest(true); let t = 0;
  const wire = () => { guest.apply(JSON.parse(JSON.stringify(l.it.frame())), t += .1); guest.update(.05, { targets: [s], authoritative: false, players: 2, tier: D.at(4) }); };
  const go = n => { for (let i = 0; i < n * 10; i++) { l.go(.1); wire(); } }; l.it.st.altars.fill(60, 0, 3); go(5); assert.ok(heard.includes('early')); assert.equal(guest.mother.hp, l.it.mother.hp); assert.ok(guest.mother.max >= guest.mother.hp); assert.ok(Math.abs(guest.mother.stats.damage * D.at(4).hurt - D.at(4).boss.blow) < 1e-9);
  l.it.wound(l.it.mother, 160); go(4); assert.ok(heard.includes('calls')); s.x = 400; go(34); assert.ok(heard.includes('sinks')); assert.equal(guest.mother, null);
  // The guest takes the level over in the ritual: she does not break out a second time.
  guest.adopt(); guest.st.altars.fill(60, 0, 3); for (let i = 0; i < 60; i++) guest.update(.05, { targets: [me(10.6, 10.6)], players: 1, tier: D.at(4) }); assert.equal(guest.mother, null);
});
