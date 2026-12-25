'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../public/eclipse.js');

test('armour takes a blow first and breaks for good', () => {
  assert.deepEqual(E.absorb(100, 22), [78, 0, false]);
  assert.deepEqual(E.absorb(12, 22), [0, 10, true]);
  assert.deepEqual(E.absorb(22, 22), [0, 0, true]);
  assert.deepEqual(E.absorb(0, 22), [0, 22, false]);
});

const P = require('../public/plain/world.js');
const seeds = [1, 99, 4242, 123456];
const moved = (world, x, z, r) => { const p = world.resolve({ x, z }, r); return Math.hypot(p.x - x, p.z - z); };

test('the plain is ten kilometres square and the same for a seed', () => {
  assert.ok(P.MAX.x - P.MIN.x >= 10000 && P.MAX.z - P.MIN.z >= 10000);
  const a = E.layout(4242); assert.equal(E.layout(4242), a, 'kept, not made again');
  const at = w => { const out = []; for (let i = 0; i < 60; i++) out.push(w.grave(-1500 + i * 53, 900 - i * 31, 30)); return JSON.stringify(out); };
  const first = at(a), other = at(E.layout(4243));
  assert.notEqual(first, other); assert.equal(at(E.layout(4242)), first);
});

test('the way from the start to the kit and on to the gate is open, on foot and by car', () => {
  const avenue = P.ROADS.find(r => r.axis === 'z' && Math.abs(r.at) < 60 && r.from <= P.GATE.z + 40);
  assert.ok(avenue, 'a road runs from the start to the gate');
  for (const seed of seeds) {
    const world = E.layout(seed);
    // On foot up the middle of the avenue, stepping round the altar.
    for (let z = E.START.z; z >= E.GATE.z + 14; z -= .5) {
      const near = Math.abs(z) < 7, x = avenue.c(z) + (near ? 7 : 0);
      assert.ok(moved(world, x, z, .32) < .01, `seed ${seed}: blocked at ${x.toFixed(1)},${z}`);
    }
    // Two pickups abreast (a circle of 1.1 m each), from the fire's edge to the gate's forecourt.
    for (let z = -20; z >= E.GATE.z + 30; z -= 1) for (const side of [-2.4, 2.4])
      assert.ok(moved(world, avenue.c(z) + side, z, 1.1) < .01, `seed ${seed}: the avenue is blocked at ${z}`);
  }
});

test('every car, gun case, crate, pump and exit stands on free ground', () => {
  const V = require('../public/vehicles.js');
  for (const seed of seeds) {
    const world = E.layout(seed);
    for (const v of V.PARKED) assert.ok(moved(world, v.x, v.z, 1.2) < .01, `seed ${seed}: ${v.kind} ${v.id}`);
    for (const p of P.PADS) assert.ok(moved(world, p.x, p.z, 1.2) < .01, `seed ${seed}: pickup at ${p.id}`);
    for (const p of [...V.ARMORY, ...V.CRATES, E.START, E.BACK]) assert.ok(moved(world, p.x, p.z, .5) < .01, `seed ${seed}: ${p.x},${p.z}`);
  }
  const ids = [...V.PARKED.map(v => v.id), ...P.PADS.map((p, i) => 11 + i)];
  assert.equal(new Set(ids).size, ids.length, 'every vehicle has its own number');
});

test('fuel is there: at the start, and on the avenue north and south', () => {
  const V = require('../public/vehicles.js'), before = V.PUMPS.length;
  V.fuelStops(P.PUMPS);
  assert.equal(V.PUMPS.length, before, 'the pumps at the start stay as they are');
  for (const p of [...V.PUMPS, ...P.PUMPS]) assert.ok(V.pumpFor({ kind: 'pickup', x: p.x + 2.4, y: 0, z: p.z, fuel: 10 }), `no fuel at ${p.x},${p.z}`);
  assert.ok(P.PUMPS.some(p => p.z < -500) && P.PUMPS.some(p => p.z > 300));
  V.fuelStops([]);
});

test('solid things push a survivor out and stop bullets, and the border holds', () => {
  const world = E.layout(7), altar = world.resolve({ x: .2, z: 0 }, .32);
  assert.ok(Math.hypot(altar.x, altar.z) > 1, 'nobody stands inside the altar');
  assert.equal(world.blocks(0, .6, 0), true); assert.equal(world.blocks(0, 30, 0), false); assert.equal(world.blocks(5, -.1, 60), true);
  const out = world.resolve({ x: -9000, z: 20000 }, .32);
  assert.ok(P.crownDepth(out.x, out.z) >= P.WALL - .5, 'back inside the Crown');
});

test('three waves, harder each time, and larger for a group', () => {
  assert.deepEqual([0, 59, 60, 134, 135, 600].map(E.waveAt), [1, 1, 2, 2, 3, 3]);
  assert.ok(E.caps(2, 1, false).ground > E.caps(1, 1, false).ground);
  assert.ok(E.caps(1, 4, false).ground > E.caps(1, 1, false).ground);
  assert.ok(E.caps(3, 4, false).ground <= 24);
  assert.ok(E.caps(1, 1, true).ground < E.caps(1, 1, false).ground);
});

test('the shapes, surfaces and skies the level draws ship with the game and are credited', () => {
  const pub = path.join(__dirname, '..', 'public'), size = f => fs.statSync(path.join(pub, f)).size;
  const kit = JSON.parse(fs.readFileSync(path.join(pub, 'models/plain/kit.json'), 'utf8')), names = JSON.stringify(kit);
  for (const id of P.PARTS.keys()) assert.ok(names.includes(`"${id}"`), id + ' is not in the kit');
  assert.ok(size('models/plain/kit.glb') < 6.5e6); assert.ok(size('models/plain/kit_lo.glb') < 2.2e6, 'what a phone downloads');
  const credits = fs.readFileSync(path.join(pub, 'models/plain/CREDITS.html'), 'utf8');
  assert.ok(credits.length > 4000); assert.ok(fs.readFileSync(path.join(pub, 'models/eclipse/CREDITS.html'), 'utf8').includes('../plain/CREDITS.html'));
  const skies = fs.readFileSync(path.join(pub, 'textures/CREDITS.md'), 'utf8');
  for (const f of ['plain-4096', 'plain-2048', 'plain-scud-4096', 'plain-corona', 'plain-outlines']) assert.ok(size(`textures/sky/${f}.webp`) < 1e6);
  assert.ok(skies.includes('citrus_orchard_road_puresky') && skies.includes('overcast_soil_puresky'));
});

test('every creature the level sends is one of the bestiary', () => {
  const C = require('../public/creatures.js');
  for (const [kind, K] of Object.entries(E.KINDS)) {
    assert.ok(C.ROSTER[K.model], kind + ' is drawn as an unknown creature');
    assert.ok(K.size > 0 && K.r > 0 && K.hp > 0 && K.speed > 0, kind);
  }
});

test('the horde wears two bodies, about half each, and every player sees the same one on the same creature', () => {
  const C = require('../public/creatures.js');
  const all = E.KINDS.zombie.models;
  assert.deepEqual([...all], ['burial', 'ribcage']);
  for (const name of all) assert.ok(C.ROSTER[name], name);
  for (const seed of [1, 4242, 987654321]) {
    const worn = Array.from({ length: 400 }, (_, id) => E.modelFor('zombie', id + 1, seed));
    const suits = worn.filter(name => name === 'burial').length;
    assert.ok(suits > 150 && suits < 250, `${suits} of 400 in suits`);
    assert.deepEqual(worn, Array.from({ length: 400 }, (_, id) => E.modelFor('zombie', id + 1, seed)));
  }
  assert.equal(E.modelFor('ghoul', 7, 1), E.KINDS.ghoul.model);
});

/* ---------- how hard it is, by its place in the run (docs/DIFFICULTY.md) ---------- */
const D = require('../public/difficulty.js');
const { stage } = require('./helpers/eclipse-stage.js');
const [EASY, ADVANCED, HARD, WORST] = D.TIERS, away = (a, b) => Math.hypot(a.pos.x - b.x, a.pos.z - b.z);
// The same dice every time.
const dice = async (seed, fn) => { const real = Math.random; let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; try { return await fn(); } finally { Math.random = real; } };
// A night by the altar at one place in the run: the survivor stands there facing north, and what comes near is shot.
async function night(tier, seconds, { watch, low = false, kill = 1, reach = 8 } = {}) {
  const it = await stage({ seed: 5, tier, low }), me = { x: 0, y: 0, z: 9, yaw: 0 }, dt = .05, born = []; it.me = me;
  it.level.activate(); let t = 0, next = 0; const seen = new Set();
  while (it.level.phase === 'ritual') it.step(dt, [me]);
  for (const e of it.level.enemies()) seen.add(e.id);
  for (; t < seconds && it.level.phase === 'night'; t += dt) {
    it.step(dt, [me]);
    for (const e of it.level.enemies()) if (!seen.has(e.id)) { seen.add(e.id); born.push({ t: it.t, e, type: e.type, fly: !!e.K.fly, x: e.pos.x, z: e.pos.z, d: away(e, me) }); }
    if (watch) watch(it, t);
    if ((next -= dt) <= 0) { next = .5; const near = it.alive().filter(e => !e.K.boss && away(e, me) < reach).sort((a, b) => away(a, me) - away(b, me)).slice(0, kill); for (const e of near) it.level.hit(e, 30, null); }
  }
  return { it, born, me };
}

test('without a difficulty the night is the one it was', async () => {
  assert.deepEqual([1, 2, 3].map(w => E.caps(w, 1, false)), [{ every: 2.4, ground: 9, air: 2 }, { every: 1.7, ground: 14, air: 4 }, { every: 1.9, ground: 13, air: 5 }]);
  assert.deepEqual(E.caps(2, 3, true, D.PLAIN), E.caps(2, 3, true));
  const h = E.horde(D.PLAIN); assert.deepEqual([h.count, h.charge, h.every, h.near, h.stand], [E.HORDE.count, E.HORDE.charge, E.HORDE.chase.every, E.HORDE.chase.near, E.HORDE.stand.count]);
  const play = tier => dice(3, async () => { const { it, born } = await night(tier, 60); return JSON.stringify([it.level.frame(), born.length]); });
  await play(null); assert.equal(await play(null), await play(D.PLAIN));
});

test('each place sends more at once and sooner, a phone never more than it did', () => {
  for (const wave of [1, 2, 3]) {
    const all = D.TIERS.map(t => E.caps(wave, 1, false, t));
    for (let i = 0; i < 4; i++) {
      const c = all[i], n = c.ground + c.air; assert.ok(n <= D.crowd(D.TIERS[i], 0)); if (wave === 3) assert.equal(n, D.TIERS[i].most);
      assert.ok(c.air >= 1 && c.ground >= 4 * c.air, `most of them on the ground: ${c.ground}, ${c.air}`);
      if (i) { assert.ok(n > all[i - 1].ground + all[i - 1].air); assert.ok(c.every < all[0].every, 'the first level leaves the most time'); }
      const was = E.caps(wave, 1, true), now = E.caps(wave, 1, true, D.TIERS[i]); assert.ok(now.ground + now.air <= was.ground + was.air && now.air <= was.air);
      const two = E.caps(wave, 2, false, D.TIERS[i]); assert.ok(two.ground + two.air > n && two.every < c.every);
    }
  }
  const hordes = D.TIERS.map(E.horde); assert.deepEqual(hordes.map(h => h.count), [60, 80, 100, 100]);
  for (let i = 1; i < 4; i++) for (const k of ['charge', 'every']) assert.ok(hordes[i][k] < hordes[i - 1][k], k);
  for (const h of hordes) { assert.ok(h.count <= E.HORDE.count && h.near <= E.HORDE.chase.near && h.stand <= E.HORDE.stand.count); assert.ok(h.charge > 12, 'time to get away'); }
});

test('the first night: slow ones, one after another, and only one diver at a time', () => dice(7, async () => {
  let divers = 0, most = 0;
  const { born } = await night(EASY, 130, { watch: it => { const up = it.alive(); most = Math.max(most, up.length); divers = Math.max(divers, up.filter(e => e.state === 'warn' || e.state === 'dive').length); } });
  const ground = born.filter(b => !b.fly); assert.ok(ground.length > 8, String(ground.length)); assert.equal(divers, 1); assert.ok(most <= EASY.most);
  for (let i = 1; i < ground.length; i++) assert.ok(ground[i].t - ground[i - 1].t > 2.5, 'two came together');
  assert.ok(ground.every(b => b.type !== 'burnt'), 'none that run, before the last wave'); assert.ok(born.every(b => b.type !== 'maw'));
}));

test('the pincer: slow ones in front, a quick pair behind, heard before it is seen', () => dice(11, async () => {
  const { it, born, me } = await night(ADVANCED, 125), screams = it.heard.filter(h => h.cue === 'scream' && ['burnt', 'crawler'].includes(h.type) && h.y < 1);
  assert.ok(screams.length >= 4, `${screams.length} heard`);
  const pairs = born.filter(b => screams.some(s => b.type === s.type && Math.hypot(s.x - b.x, s.z - b.z) < .5 && b.t - s.t > 1.4 && b.t - s.t < 2.2)); assert.ok(pairs.length >= 4, 'they come up where they were heard');
  for (const b of pairs) { assert.ok(b.d >= 12 * .7, 'never at their heels'); assert.ok(b.z > me.z - 3, 'behind a survivor who looks north'); }
  const first = pairs[0], front = born.filter(b => !b.fly && b.t < first.t && b.t > first.t - 2.2); assert.ok(front.length && front.every(b => b.z < me.z && ['zombie', 'ghoul'].includes(b.type)), 'with slow ones in front, a moment sooner');
  assert.ok((await night(EASY, 60)).it.heard.every(h => !(h.cue === 'scream' && ['burnt', 'crawler'].includes(h.type) && h.y < 1)), 'not on the first level');
}));

test('from above and below: the divers wait for the dead on the ground, and come together', () => dice(5, async () => {
  const it = await stage({ seed: 5, tier: HARD }), me = { x: 0, y: 0, z: 9, yaw: 0 }; it.level.activate(); while (it.level.phase === 'ritual') it.step(.05, [me]);
  const only = keep => { for (const e of it.alive()) if (!keep.includes(e)) it.level.hit(e, 1e3, null); };
  const air = [0, 1, 2].map(() => it.level.debug.flier('wraith', me)), diving = () => air.filter(e => e.state === 'warn' || e.state === 'dive').length;
  for (const e of air) e.wait = 4;
  for (let i = 0; i < 20 * 10; i++) { it.step(.05, [me]); only(air); assert.equal(diving(), 0, 'nothing on the ground is near yet'); }
  const ground = [6, 7].map(d => it.level.debug.riser('zombie', me, d, d + 1)); let together = 0;
  for (let i = 0; i < 20 * 6; i++) { it.step(.05, [me]); only([...air, ...ground]); together = Math.max(together, diving()); }
  assert.equal(together, 3);
  // Without them they do not circle for ever.
  const alone = it.level.debug.flier('wraith', me); alone.wait = 1; only([alone]); let came = false; for (let i = 0; i < 20 * 16 && !came; i++) { it.step(.05, [me]); only([alone]); came = alone.state === 'dive'; } assert.ok(came);
}));

test('the horde at the end: sixty on the first level, a hundred on the last, and it charges when it is told to', () => dice(2, async () => {
  for (const [tier, low] of [[EASY, false], [WORST, false], [WORST, true]]) {
    const it = await stage({ seed: 5, tier, low }), me = { x: 0, y: 0, z: 90, yaw: 0 }, H = E.horde(tier); it.level.activate(); while (it.level.phase === 'ritual') it.step(.05, [me]);
    for (let i = 0; i < 20 * 400 && it.level.phase === 'night'; i++) { it.step(.05, [me]); if (i % 10 === 0) { it.level.skip(3); for (const e of it.alive()) it.level.hit(e, 60, null); } }
    assert.equal(it.level.phase, 'dawn'); let risen = 0; for (let i = 0; i < 20 * (H.charge - 1); i++) { it.step(.05, [me]); risen = Math.max(risen, it.alive().length); }
    assert.equal(risen, H.count); assert.ok(it.alive().every(e => Math.hypot(e.pos.x, e.pos.z) < 20), 'they stand and wait'); assert.ok(it.said.some(s => s.kicker && s.kicker.startsWith(H.said)));
    for (let i = 0; i < 20 * 4; i++) it.step(.05, [me]); assert.ok(it.alive().some(e => Math.hypot(e.pos.x, e.pos.z) > 21), 'then they run');
  }
}));

test('nothing climbs out at anybody\'s feet, and there are never more than there may be', () => dice(9, async () => {
  for (const tier of D.TIERS) for (const low of [false, true]) {
    let most = 0; const { born } = await night(tier, 134, { low, kill: 2, reach: 6, watch: it => { most = Math.max(most, it.alive().length); } });
    const cap = E.caps(2, 1, low, tier); assert.ok(most <= cap.ground + cap.air, `${tier.name}: ${most} of ${cap.ground + cap.air}`);
    for (const b of born) if (!b.fly) assert.ok(b.d > 6, `${tier.name}: ${b.type} came up ${b.d.toFixed(1)} m away`);
  }
}));

test('with partners about, nothing climbs out at the feet of any of them', () => dice(4, async () => {
  for (const tier of D.TIERS) {
    const it = await stage({ seed: 5, tier, players: 3 }), all = [{ x: 0, y: 0, z: 9, yaw: 0 }, { x: 0, y: 0, z: -7, yaw: 0 }, { x: 13, y: 0, z: 3, yaw: 2 }], seen = new Set(); let nearest = 99, n = 0;
    it.level.activate(); while (it.level.phase === 'ritual') it.step(.05, all); for (const e of it.level.enemies()) seen.add(e.id);
    for (let i = 0; i < 20 * 134; i++) {
      it.step(.05, all);
      for (const e of it.level.enemies()) if (!seen.has(e.id)) { seen.add(e.id); if (!e.K.fly) { n++; for (const p of all) nearest = Math.min(nearest, away(e, p)); } }
      if (i % 10 === 0) for (const e of it.alive()) if (all.some(p => away(e, p) < 6)) it.level.hit(e, 60, null);
    }
    assert.ok(n > 10 && nearest > 6, `${tier.name}: ${nearest.toFixed(1)} m from somebody (${n} came)`);
  }
}));
