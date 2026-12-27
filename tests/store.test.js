// The score store's rules (public/store.js): what every creature pays, what is for sale and what one press on it does.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../public/store.js'), D = require('../public/difficulty.js'), { WEAPONS, LASER } = require('../public/systems.js'), ORD = require('../public/ordnance.js'), VEH = require('../public/vehicles.js'), chaos = require('../public/chaos.js');
const LEVELS = { eclipse: require('../public/eclipse.js'), city: require('../public/city.js'), ossuary: require('../public/bloodeclipse.js'), heart: require('../public/heart.js') };
const kindsOf = level => LEVELS[level].KIND_IDS || Object.keys(LEVELS[level].KINDS || { shade: LEVELS[level].SHADE, eclipsed: LEVELS[level].ECLIPSED });
const RUN = ['eclipse', 'city', 'ossuary', 'heart'], guns = Object.values(S.ITEMS).filter(i => i.sort === 'gun');
const have = (o = {}) => ({ purse: 0, owned: () => false, spare: () => 0, count: () => 0, ride: () => '', ...o });

test('every creature of every level pays, by name, the easiest least and the boss most', () => {
  for (const level of RUN) {
    const kinds = kindsOf(level), listed = S.MONSTERS[level].map(([k]) => k);
    assert.deepEqual(kinds.filter(k => !(k in S.BOUNTY)), [], `${level}: nothing is without a price`);
    assert.deepEqual([...listed].sort(), [...kinds].sort(), `${level}: the store's list is who walks there`);
    const pays = listed.map(k => S.bounty(k)); assert.deepEqual(pays, [...pays].sort((a, b) => a - b), `${level}: the easiest first`);
    const boss = listed.at(-1); assert.ok(S.BOSSES.includes(boss)); assert.ok(pays.at(-1) >= 5 * pays.at(-2), `${level}: the boss pays by far the most`);
    for (const k of listed) assert.ok(S.nameOf(k, level).length > 2);
  }
  const bosses = RUN.map(l => S.bounty(S.MONSTERS[l].at(-1)[0])); assert.deepEqual(bosses, [...new Set(bosses)].sort((a, b) => a - b), 'each boss pays more than the one before');
});

test('a boss that got up again pays a fifth, and an unknown creature something', () => {
  assert.equal(S.bounty('brute', true), S.bounty('brute') * S.AGAIN); assert.equal(S.bounty('nobody'), 100); assert.equal(S.bounty('toString'), 100); assert.equal(S.nameOf('nobody'), 'Nobody');
});

test('a kill pays its price, more for the head, a long shot and a chain; a boss is added as it is', () => {
  const s = chaos.createStreak(); assert.equal(s.kill(1, { worth: 60 }).points, 60); assert.equal(s.kill(60, { worth: 60, headshot: true }).points, 90); assert.ok(s.kill(61, { worth: 60 }).points > 60); assert.ok(s.kill(99, { worth: 100, distance: 25 }).points > 100);
  const before = s.snapshot().points; s.add(1500); assert.equal(s.snapshot().points, before + 1500); assert.equal(s.snapshot().kills, 4, 'and is no kill of anybody');
});

test('every gun but the sidearm is for sale, once, and nothing heals', () => {
  assert.deepEqual(guns.map(g => g.id).sort(), WEAPONS.map(w => w.id).filter(id => id !== 'pistol').sort());
  const sold = S.COLUMNS.flatMap(c => c.ids); assert.deepEqual([...sold].sort(), Object.keys(S.ITEMS).sort()); assert.equal(new Set(sold).size, sold.length); for (const c of S.COLUMNS) assert.ok(c.ids.length <= 6 && c.ids.length > 0, 'two digits reach everything');
  for (const c of S.COLUMNS.slice(0, 4)) { const p = c.ids.map(id => S.ITEMS[id].price); assert.deepEqual(p, [...p].sort((a, b) => a - b), c.name); }
  assert.ok(!Object.values(S.ITEMS).some(i => /health|medic|bandage/i.test(i.name + i.sort)));
  for (const g of guns) { assert.ok(g.ammo < g.price && g.rounds > 0); assert.ok(g.say.length > 5); }
  assert.equal(S.CHEAPEST, Math.min(...guns.map(g => g.price)));
});

test('what one can carry is what the game lets one carry', () => {
  for (const [id, g] of Object.entries(ORD.GRENADES)) assert.equal(S.ITEMS[id].most, g.max, id);
  assert.equal(S.ITEMS.laser.most, LASER.max); assert.equal(S.ITEMS.armor.most, LEVELS.eclipse.ARMOR);
  assert.deepEqual(Object.values(S.ITEMS).filter(i => i.sort === 'ride').map(i => i.id).sort(), Object.keys(VEH.KINDS).sort());
  assert.deepEqual([...S.PICTURES].sort(), Object.values(S.ITEMS).filter(i => i.sort !== 'gun').map(i => i.id).sort(), 'each has its picture');
});

test('what a press does: a gun, then its rounds, until it takes no more; never on credit', () => {
  let o = S.offer('smg', have({ purse: S.ITEMS.smg.price - 1 })); assert.equal(o.does, 'buy'); assert.equal(o.need, 1); assert.ok(!S.sells(o));
  assert.ok(S.sells(S.offer('smg', have({ purse: S.ITEMS.smg.price }))));
  o = S.offer('smg', have({ purse: 5000, owned: id => id === 'smg', spare: () => 10 })); assert.equal(o.does, 'rounds'); assert.equal(o.price, S.ITEMS.smg.ammo); assert.ok(S.sells(o));
  o = S.offer('smg', have({ purse: 5000, owned: () => true, spare: () => S.ITEMS.smg.rounds * S.FULL })); assert.equal(o.does, 'full'); assert.ok(!S.sells(o));
  o = S.offer('frag', have({ purse: 5000, count: () => S.ITEMS.frag.most })); assert.equal(o.does, 'full');
  o = S.offer('pickup', have({ purse: 5000, ride: id => id === 'pickup' ? 'No room here' : '' })); assert.equal(o.does, 'no'); assert.equal(o.why, 'No room here'); assert.ok(!S.sells(o)); assert.equal(S.offer('scout', have({ purse: 5000, ride: id => id === 'pickup' ? 'No room here' : '' })).does, 'buy'); assert.equal(S.offer('nothing', have()).does, 'no');
});

test('armour costs what the level asks, more on each', () => {
  const costs = D.TIERS.map(t => S.offer('armor', have({ purse: 9000, plate: t.armor })).price); assert.deepEqual(costs, D.TIERS.map(t => t.armor)); for (let i = 1; i < 4; i++) assert.ok(costs[i] > costs[i - 1]);
  assert.equal(S.offer('armor', have()).price, S.ITEMS.armor.price); assert.equal(S.offer('smg', have({ plate: 9 })).price, S.ITEMS.smg.price);
  assert.equal(S.offer('armor', have({ purse: 9000, count: () => 40 })).does, 'buy', 'a cracked one is made whole');
});

test('whoever starts at the first level has nothing, later ones can buy a gun at once', () => {
  assert.equal(D.TIERS[0].purse, 0); for (const t of [...D.TIERS.slice(1), D.PLAIN]) assert.ok(t.purse >= 1500 && t.purse % 100 === 0);
  assert.ok(S.ITEMS.pickup.price <= S.bounty('colossus'), 'the way out of The Eclipse is a long one: its boss pays for a truck');
});
