'use strict';
// The Butcher, boss of the night town, by the level's place in the run (butcherOf and the block "the Butcher" in public/city.js).
// The town runs as in play, without a picture (scripts/difficulty/butcher.mjs town()).
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../public/city.js'), D = require('../public/difficulty.js'), P = require('../public/town/all.js');
const K = C.KINDS.brute, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), DT = 1 / 30;
let dice = 48271; Math.random = () => (dice = dice * 48271 % 2147483647) / 2147483647;   // (the same night every time)

// The town at a place of the run (0: played by itself), empty and calm, with one survivor by the mast and `others` beside.
async function market(place, { others = 0, host = true, id = 'me' } = {}) {
  dice = 48271; const { town } = await import('../scripts/difficulty/butcher.mjs'), tier = place ? D.at(place) : D.PLAIN, at = { x: 0, y: 0, z: 0, yaw: 0 }, hurts = [];
  const c = await town({ tier, seed: 7, at, hurt: (e, d) => hurts.push([m.t, e.type, d]) }), S = c.layout(), list = [{ id: 'me', x: 0, z: 0, yaw: 0, shots: 0 }];
  for (let i = 0; i < others; i++) list.push({ id: 'g' + (i + 1), x: 0, z: 0, yaw: 0, shots: 0 });
  const m = { c, S, at, tier, hurts, list, host, id, t: 0, most: 0, seen: [], put(x, z) { list.forEach((q, i) => { q.x = x + i; q.z = z; }); const mine = list.find(q => q.id === m.id) || list[0]; at.x = mine.x; at.z = mine.z; },
    go(s, f) { for (let k = 0; k < s / DT; k++) { if (f && f(k) === false) return true; const mine = list.find(q => q.id === m.id); at.x = mine.x; at.z = mine.z; c.nav.settle(); c.update(DT, { viewer: at, local: at, authoritative: m.host, players: list.length, targets: list, tier, pace: tier.speed }); m.t += DT; m.most = Math.max(m.most, c.enemies().length); } return false; },
    boss: () => c.bodies().find(e => e.boss && e.state !== 'dead'), pack: () => c.bodies().filter(e => !e.boss && e.state !== 'dead') };
  m.put(S.mast.use.x, S.mast.use.z); m.go(DT); c.clearEnemies(); c.cheat('calm'); return m;
}
const call = m => { m.c.cheat('call'); m.c.cheat('calm'); m.c.clearEnemies(); };
const states = (m, s) => { const out = []; m.go(s, () => { const b = m.boss(), v = b ? b.state : 'gone'; if (v !== out[out.length - 1]) out.push(v); }); return out; };

test('his numbers: the table\'s, every blow seen coming, never the end of a healthy survivor', () => {
  let last = null;
  for (const T of D.TIERS) for (const players of [1, 2, 4]) {
    const b = C.butcherOf(T, players), [one, two, end] = b.blows; assert.equal(b.hp, D.boss(T, K, players).hp); if (players === 1) assert.equal(b.hp, T.boss.hp);
    assert.ok(Math.abs(b.damage * D.hurt(T, players) - T.boss.blow) < 1e-9); assert.ok(b.damage * D.hurt(T, players) < 100); assert.ok(one >= .6, `${T.name}: ${one} s to see it coming`); assert.ok(two - one > T.breath, `${T.name}: the second chop would not count`); assert.ok(b.cooldown > end && end > two);
    if (players > 1) continue; if (last) { assert.ok(b.hp > last.hp && b.damage * T.hurt > last.blow && b.down < last.down && b.cooldown < last.cooldown); } last = { ...b, blow: b.damage * T.hurt };
  }
  assert.equal(C.butcherOf(D.at(2)).down, K.down);
  for (const players of [1, 4]) { const b = C.butcherOf(D.PLAIN, players); assert.deepEqual([b.hp, b.damage, b.down, b.cooldown, b.lives, b.met, b.half, b.again, b.bars, b.siren], [60, 42, 9, 1.9, Infinity, false, false, 0, false, false]); assert.deepEqual([...b.blows], [.45, 1.1, 1.6]); }
});

test('off the route he is as he always was: alone, after sixteen seconds, up again after nine with 27', async () => {
  const m = await market(0); call(m); m.go(15.8); assert.ok(!m.boss()); m.go(.5); const e = m.boss(); assert.ok(e && e.march && e.hp === 60);
  for (const n of [1, 2, 3]) { m.c.hit(e, 999); assert.equal(e.state, 'down'); m.go(8.9); assert.equal(e.state, 'down'); m.go(.2); assert.equal(e.state, 'rise', 'fall ' + n); assert.equal(e.hp, 27); m.go(2); }
  m.put(e.pos.x + 5, e.pos.z);
  assert.ok(!states(m, 30).includes('call')); assert.equal(m.pack().length, 0); const b = m.hurts.filter(h => h[1] === 'brute'); assert.ok(b.length && b.every(h => h[2] === 21));
});

test('level 1: he comes alone, and stays down the second time', async () => {
  const m = await market(1); call(m); m.go(10); const e = m.boss(); assert.ok(e); assert.equal(e.hp, 60); assert.ok(!states(m, 40).includes('call')); assert.equal(m.pack().length, 0);
  m.c.hit(e, 999); m.go(K.down * 1.3 + 2); assert.ok(m.boss(), 'he did not get up once'); m.c.hit(e, 999); m.go(30); assert.ok(!m.boss()); assert.ok(m.c.said.filter(s => s === 'THE BUTCHER FALLS').length === 2); assert.equal(m.c.status().boss, null);
});

test('level 2: a pair comes with him, not from his side, and he gets up for whoever he was after', async () => {
  const m = await market(2); call(m); assert.ok(m.go(60, () => m.boss()?.state !== 'call'), 'he never called'); const e = m.boss(), side = Math.atan2(e.pos.z - m.at.z, e.pos.x - m.at.x);
  assert.ok(m.c.said.includes('HE CALLS THE OTHERS')); assert.equal(m.pack().length, 0, 'they were there before he howled'); m.go(1.4); const pack = m.pack(); assert.ok(pack.length > 0 && pack.length <= 2);
  for (const o of pack) { assert.ok(gap(o.pos, m.at) > 14, `one ${gap(o.pos, m.at).toFixed(0)} m off`); assert.ok(Math.cos(Math.atan2(o.pos.z - m.at.z, o.pos.x - m.at.x) - side) < .5, 'one came from his own side'); }
  // Shot while he howls, he goes on howling; brought down, he comes for the same one again, and calls nobody more.
  assert.equal(e.state, 'call'); m.c.hit(e, 1); assert.equal(e.state, 'call'); m.go(1); assert.equal(e.state, 'hunt'); m.c.hit(e, 999); const from = gap(e.pos, m.at); m.go(K.down + 3.5); assert.equal(e.hp, Math.round(D.at(2).boss.hp * .45)); assert.ok(e.state === 'hunt' || e.state === 'attack', e.state); m.go(3); assert.ok(gap(e.pos, m.at) < Math.max(3, from), 'he forgot them'); assert.ok(!states(m, 20).includes('call'));
});

test('his blow: both chops count on who stands still, and who steps back from the first is out of the second', async () => {
  for (const place of [1, 2, 3, 4]) {
    const m = await market(place), b = C.butcherOf(m.tier), e = m.c.qaSpawn('brute', m.at.x + 1.6, m.at.z, 'hunt'); e.met = true; e.callT = 99; e.cool = 0; let began = 0; m.go(4.5, () => { if (!began && e.state === 'attack') began = m.t; }); assert.ok(began, 'he never struck');
    const own = m.hurts.filter(h => h[1] === 'brute' && h[0] - began < b.blows[2]); assert.equal(own.length, 2, `level ${place}`); assert.ok(own[0][0] - began > .55 && own[1][0] - own[0][0] > m.tier.breath, `level ${place}`); assert.ok(Math.abs((own[0][2] + own[1][2]) * m.tier.hurt - m.tier.boss.blow) < 1e-6);
    const n = await market(place), g = n.c.qaSpawn('brute', n.at.x + 1.6, n.at.z, 'hunt'); g.met = true; g.callT = 99; g.cool = 0; let hit = 0, start = 0; n.go(5, () => { if (g.state === 'attack' && !start) start = n.t; if (start && n.hurts.length && !hit) { hit = n.hurts.length; n.put(n.at.x - 3, n.at.z); } if (start && n.t - start > b.blows[1] + .2) return false; }); assert.equal(n.hurts.length, 1, `level ${place}: out of reach and struck`);
  }
});

test('level 3: a group at half his health, and he stands before the door of the house one runs for', async () => {
  const m = await market(3); call(m); m.go(60, () => m.boss()?.state !== 'call'); const e = m.boss(); m.go(4); assert.equal(e.calls, 1); m.c.hit(e, 80); m.go(1, () => e.state !== 'call'); assert.equal(e.state, 'call', 'half his health and he does not call'); m.go(1.5); assert.equal(e.calls, 2); assert.ok(m.pack().length > 2 && m.pack().length <= 5);
  // A lit house with room before it: they run for it from afar, he is nearer to it than they are.
  const n = await market(3), w = n.c.world; let tried = 0, barred = 0;
  for (const l of C.litNear(w, 0, 120, 260).slice()) {
    const door = C.doorsNear(w, l.house[0], l.house[1], 14).find(d => C.within(l.house, C.midX(d), C.midZ(d), .7)); if (!door || tried > 11) continue; const s = Math.sin(door.yaw), c = Math.cos(door.yaw), x = C.midX(door), z = C.midZ(door), k = (x - l.house[0]) * s + (z - l.house[1]) * c > 0 ? 1 : -1;
    const from = { x: x + s * k * 24, z: z + c * k * 24 }, his = { x: x + s * k * 7 + c * 7, z: z + c * k * 7 - s * 7 }, post = { x: x + s * k * 1.7, z: z + c * k * 1.7 }; if (![from, his, post].every(p => n.c.nav.open(p.x, p.z)) || !n.c.nav.sees(from, his) || !n.c.nav.sees(from, post)) continue; tried++;
    n.c.clearEnemies(); n.put(from.x, from.z); n.list[0].yaw = Math.atan2(s * k, c * k) + Math.PI; n.go(6); const b = n.c.qaSpawn('brute', his.x, his.z, 'hunt'); b.met = b.halved = true; b.caught = { still: false, budget: 0, lurch: 0 }; let on = false, least = 9;
    n.go(3.2, () => { const d = gap(n.list[0], post); if (d > 8) n.put(n.at.x + (post.x - n.at.x) / d * 5 * DT, n.at.z + (post.z - n.at.z) / d * 5 * DT); on ||= b.bar.on && b.bar.lamp.id === l.id; if (b.bar.on) least = Math.min(least, gap(b.pos, post)); }); if (on && least < 2.5) barred++;
  }
  assert.ok(tried >= 3, `${tried} houses to try`); assert.ok(barred >= tried * .5, `he barred ${barred} of ${tried}`);
  // He does not stand there for ever.
  n.c.clearEnemies(); const b = n.c.qaSpawn('brute', 0, 100, 'hunt'); b.met = b.halved = true; b.caught = { still: false, budget: 0, lurch: 0 }; b.bar.on = true; b.bar.lamp = C.litNear(w, 0, 120, 260)[0]; b.bar.t = -1; b.prey = null; n.put(0, 112); n.go(2); assert.ok(!b.bar.on || b.bar.t > 0);
});

test('level 4: he comes at every siren, never near or in sight, prowls round the lit, and goes when nobody is found', async () => {
  const m = await market(4), { c, S } = m, w = c.world; c.use('map'); m.put(0, 150); c.state.roll.next = .05; m.go(3); assert.ok(!m.boss(), 'before one has heard the siren'); m.go(8, () => !m.boss()); const e = m.boss(); assert.ok(e, 'the siren did not call him'); assert.ok(gap(e.pos, m.at) > 25, `${gap(e.pos, m.at).toFixed(0)} m off`); assert.ok(c.said.includes('THE BUTCHER')); assert.equal(e.hp, 250);
  assert.ok(m.go(16, () => gap(e.pos, m.at) > 20), 'he does not find them'); assert.ok(m.pack().length <= 3); m.c.hit(e, 40);
  // Down the hatch: he looks for them, then he is gone, and is back at the next siren as he left.
  const h = S.hatches[0]; m.put(h.down.x, h.down.z); for (const o of m.pack()) { o.state = 'dead'; o.deadT = 99; } c.state.roll.open = 0; c.state.marked = []; c.state.roll.next = 1e6; m.go(40); assert.ok(!m.boss(), 'he still walks about'); assert.ok(!c.bodies().includes(e));
  m.put(0, 150); c.state.roll.n++; c.state.roll.next = .05; m.go(12, () => !m.boss()); const back = m.boss(); assert.ok(back, 'not at the second siren'); assert.equal(back.hp, 210); back.met = true; back.callT = 99;
  // Twice down in the streets, and there is peace until the next.
  for (let i = 0; i < 2; i++) { m.go(5); m.c.hit(back, 9999); m.go(K.down * .6 + .5); } m.go(8); assert.ok(!m.boss()); assert.ok(w);
});

test('level 4: at the mast he calls again and again, and never more than the town can hold', async () => {
  const m = await market(4); call(m); let calls = 0, was = ''; const c = m.c; const M = m.S.mast.use; m.go(240, k => { if (k % 450 === 0) m.put(M.x, M.z + (k % 900 ? 11 : 0)); m.c.state.hold = Math.min(m.c.state.hold, 60); const b = m.boss(); if (b) { if (b.state === 'call' && was !== 'call') calls++; was = b.state; } }); assert.ok(calls >= 3, calls + ' calls'); assert.ok(m.most <= D.crowd(m.tier, 8, false, 1) + 1, `${m.most} at once`); assert.ok(c.status().boss.max === 250);
});

test('a partner is shown it all, and carries it on when the host leaves', async () => {
  const host = await market(2, { others: 1 }), guest = await market(2, { others: 1, host: false, id: 'g1' }); let ts = 0; const both = (s, f) => { for (let k = 0; k < s * 10; k++) { if (f && f() === false) return true; host.go(.1); ts += .1; guest.c.apply(JSON.parse(JSON.stringify(host.c.frame())), ts); guest.go(.1); } return false; };
  call(host); both(1); assert.ok(both(60, () => host.boss()?.state !== 'call')); both(.3); const e = host.boss(), g = guest.boss(); const two = Math.round(D.at(2).boss.hp * 1.4); assert.equal(e.max, two); assert.equal(g.state, 'call'); assert.equal(g.max, two); assert.ok(guest.c.said.includes('THE BUTCHER') && guest.c.said.includes('HE CALLS THE OTHERS')); both(3);
  guest.host = true; guest.c.adopt('g1'); guest.list.shift(); guest.list[0].id = guest.id = 'me'; assert.equal(guest.c.bodies().filter(b => b.boss).length, 1); guest.go(5); assert.equal(guest.c.bodies().filter(b => b.boss).length, 1); assert.notEqual(guest.boss().state, 'call', 'the pair comes twice');
});
