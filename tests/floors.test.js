'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../public/systems');
const navigation = require('../public/navigation');
const { collidersForRooms, collidersForGrounds } = require('./helpers/visuals-fixture');

const W = rules.SIZE;
// Levels are named by id, so a level added to the campaign is covered without renumbering these tests.
const at = id => { const i = rules.floorIndex(id); assert.ok(i >= 0, `${id} is in the campaign`); return i; };
const LATER = rules.FLOORS.map((_, i) => i).slice(1);
const inside = (room, x, z) => x >= room.x && x < room.x + room.w && z >= room.z && z < room.z + room.d;

test('the campaign starts on B1, goes on to The Eclipse\'s level, then above ground, with rising pressure and weapons that must be found', () => {
  const floors = rules.FLOORS, ids = rules.WEAPONS.map(w => w.id), found = new Set(rules.STARTING_WEAPONS);
  assert.equal(Object.isFrozen(floors), true);
  assert.deepEqual(floors.slice(0, 4).map(f => f.id), ['b1', 'hollow', 'garden', 'graveyard'], 'B1 first, B2 gone, the Hollow (The Eclipse) second');
  assert.deepEqual(floors.slice(0, 4).map(f => f.code), ['B1', 'B2', 'S1', 'S2']);
  assert.equal(new Set(floors.map(f => f.id)).size, floors.length, 'level ids are unique');
  assert.equal(new Set(floors.map(f => f.code)).size, floors.length, 'level codes are unique');
  assert.equal(rules.floorIndex('b2'), -1, 'the old Records & Morgue floor is gone');
  assert.deepEqual([...rules.STARTING_WEAPONS], ['pistol'], 'a run starts with the sidearm alone');
  assert.equal(Object.isFrozen(rules.STARTING_WEAPONS), true);
  floors.forEach((floor, index) => {
    assert.equal(Object.isFrozen(floor), true);
    assert.equal(Object.isFrozen(floor.weapons), true);
    for (const key of ['id', 'code', 'name', 'item', 'items', 'exit']) assert.ok(typeof floor[key] === 'string' && floor[key], `${floor.id}.${key}`);
    for (const key of ['active', 'sleepers', 'ammo', 'release']) assert.ok(Number.isInteger(floor[key]) && floor[key] > 0, `${floor.id}.${key}`);
    assert.ok(floor.active + floor.sleepers <= 20, `${floor.id} fits the twenty-body monster pool`);
    const { rooms } = rules.generateFloor(index, rules.seeded(index));
    // floorWeapons adds the second wave of guns (crossbow, coach gun, flare pistol, nail gun) to the floor's own list.
    for (const [gun, roomId] of Object.entries(rules.floorWeapons(floor))) {
      assert.ok(ids.includes(gun) && !rules.STARTING_WEAPONS.includes(gun), `${floor.id}: ${gun} is a pickup`);
      const room = rooms.find(r => r.id === roomId);
      assert.ok(room && !room.shelter && !room.fuse, `${floor.id}: the ${gun} lies in an open room without an objective`);
      found.add(gun);
    }
    if (!index) return;
    const previous = floors[index - 1];
    // A boss floor leaves pool slots free for the bodies its boss calls up: those and the boss itself count as bodies.
    const bodies = f => f.active + f.sleepers + (f.boss ? 1 + f.boss.summons.length : 0);
    assert.ok(floor.ammo > previous.ammo, 'each floor stocks more ammunition');
    assert.ok(bodies(floor) > bodies(previous) || floor.active + floor.sleepers === 20, 'each floor holds more bodies, or fills the pool');
    assert.ok(floor.release > previous.release, 'deeper exits take longer to open');
  });
  // The heavy arsenal waits in The Eclipse's armoury beside the vehicles (vehicles.js ARMORY), not in a maze room.
  for (const gun of rules.HEAVY_WEAPONS) found.add(gun);
  assert.deepEqual([...found].sort(), [...ids].sort(), 'every gun can be found');
  assert.equal(floors[0].release, 10, 'B1 keeps the original release time');
  assert.deepEqual(Object.keys(floors[0].weapons), ['rifle', 'smg'], 'B1 hides the carbine and the KV-9; the shotgun waits below');
});

test('guns turn up progressively: one more on B1, and a gun missed above lies again further down', () => {
  const floors = rules.FLOORS, ids = rules.WEAPONS.map(w => w.id), first = {};
  floors.forEach((floor, index) => {
    const { rooms } = rules.generateFloor(index, rules.seeded(index)), used = new Set();
    for (const [gun, roomId] of Object.entries(rules.floorWeapons(floor))) {
      if (!(gun in first)) first[gun] = index;
      assert.ok(!used.has(roomId), `${floor.id}: one gun per room (${roomId})`);
      used.add(roomId);
      assert.ok(rooms.some(r => r.id === roomId && !r.shelter && !r.fuse), `${floor.id}: ${gun} in ${roomId}`);
    }
  });
  assert.ok(Object.keys(floors[0].weapons).length <= 2, 'the first floor stays tense: at most two guns lie there');
  for (const id of ids.filter(id => !rules.STARTING_WEAPONS.includes(id) && !rules.HEAVY_WEAPONS.includes(id))) assert.ok(id in first, `${id} lies somewhere`);
  // B1 holds the carbine and the KV-9; level 2 (The Eclipse's altar, or the Hollow) holds every gun, so a gun walked
  // past on B1 lies again on the next level.
  const byId = Object.fromEntries(floors.map(f => [f.id, f.weapons]));
  assert.ok(byId.b1.smg && byId.hollow.magnum && byId.hollow.marksman && byId.hollow.lmg && byId.hollow.shotgun);
  for (const gun of Object.keys(byId.b1)) assert.ok(gun in byId.hollow, `${gun} is found again on level 2`);
});

test('floor B1 is the original ward and consumes the same random draws', () => {
  for (let seed = 0; seed < 50; seed++) {
    assert.deepEqual(rules.generateFloor(0, rules.seeded(seed)), rules.generateMaze(rules.seeded(seed)), `seed ${seed}`);
  }
  const a = rules.seeded(9), b = rules.seeded(9);
  rules.generateFloor(0, a); rules.generateMaze(b);
  assert.equal(a(), b());
  assert.deepEqual(rules.generateFloor(-3, rules.seeded(4)), rules.generateFloor(0, rules.seeded(4)));
  assert.deepEqual(rules.generateFloor(9, rules.seeded(4)), rules.generateFloor(rules.FLOORS.length - 1, rules.seeded(4)));
});

for (const index of LATER) {
  const code = rules.FLOORS[index].code;
  test(`250 seeded ${code} layouts are connected, sealed and never rely on rooms for circulation`, () => {
    const variants = new Set();
    for (let seed = 0; seed < 250; seed++) {
      const layout = rules.generateFloor(index, rules.seeded(seed)), { grid, rooms } = layout, label = `${code} seed ${seed}`;
      assert.deepEqual(Object.keys(layout).sort(), ['grid', 'rooms']);
      assert.equal(grid.length, W);
      assert.ok(grid.every(row => row.length === W && row.every(cell => cell === 0 || cell === 1)), label);
      variants.add(grid.map(row => row.join('')).join(''));
      assert.ok(rooms.length > 10, `${label}: more rooms than B1`);
      assert.equal(new Set(rooms.map(r => r.id)).size, rooms.length);
      assert.equal(rooms.filter(r => r.fuse).length, 3, label);
      assert.ok(rooms.filter(r => r.shelter).length >= 3, label);
      const distances = rules.flood(grid, 1, 1);
      let open = 0;
      for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
        if (!grid[z][x]) { open++; assert.ok(distances[z * W + x] >= 0, `${label}: disconnected ${x},${z}`); }
        if (x === 0 || z === 0 || x === W - 1 || z === W - 1) {
          const gate = (x === 0 && z === 2) || (x === W - 1 && z === W - 2);
          assert.equal(grid[z][x], gate ? 0 : 1, `${label}: boundary ${x},${z}`);
        }
      }
      assert.ok(open > 600, `${label}: only ${open} open cells`);
      for (let z = 1; z <= 3; z++) for (let x = 1; x <= 5; x++) assert.equal(grid[z][x], 0, `${label}: arrival lobby ${x},${z}`);
      assert.equal(grid[W - 2][W - 2], 0, `${label}: exit approach`);
      const locked = new Set(rooms.filter(r => r.shelter).map(r => r.door.z * W + r.door.x));
      const lockedDistances = rules.flood(grid, 1, 1, (x, z) => locked.has(z * W + x));
      assert.ok(lockedDistances[(W - 2) * W + W - 1] >= 0, `${label}: locked shelters block the exit`);
      const doors = new Set(rooms.map(r => r.door.z * W + r.door.x));
      const circulation = rules.flood(grid, 1, 1, (x, z) => doors.has(z * W + x));
      for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
        if (!grid[z][x] && !doors.has(z * W + x) && !rooms.some(r => inside(r, x, z))) {
          assert.ok(circulation[z * W + x] >= 0, `${label}: room-dependent circulation ${x},${z}`);
        }
      }
      for (const room of rooms) {
        assert.ok(room.x > 0 && room.z > 0 && room.x + room.w < W - 1 && room.z + room.d < W - 1, `${label}: bounds ${room.id}`);
        assert.deepEqual(room.door, { x: room.x + (room.w >> 1) - (room.w === 3 ? 1 : 0), z: room.z + room.d });
        for (let z = room.z - 1; z <= room.z + room.d; z++) for (let x = room.x - 1; x <= room.x + room.w; x++) {
          if (inside(room, x, z)) {
            assert.equal(grid[z][x], 0, `${label}: blocked floor ${room.id}`);
            assert.equal(lockedDistances[z * W + x] >= 0, !room.shelter, `${label}: shelter isolation ${room.id}`);
            continue;
          }
          assert.equal(grid[z][x], x === room.door.x && z === room.door.z ? 0 : 1, `${label}: envelope ${room.id} at ${x},${z}`);
        }
        const below = (room.door.z + 1) * W + room.door.x;
        assert.ok(circulation[below] >= 0, `${label}: ${room.id} door opens onto a hall`);
      }
    }
    assert.ok(variants.size >= 24, `${code}: only ${variants.size} distinct layouts`);
  });
}

test('lower floors are deterministic and never share mutable room state', () => {
  for (const index of LATER) {
    const first = rules.generateFloor(index, rules.seeded(0x2468)), repeat = rules.generateFloor(index, rules.seeded(0x2468));
    assert.deepEqual(first, repeat);
    assert.notDeepEqual(first.grid, rules.generateFloor(index, rules.seeded(0x2469)).grid);
    first.rooms[0].door.x = -100; first.rooms[0].fuse = 'mutated';
    const again = rules.generateFloor(index, rules.seeded(0x2468));
    assert.notEqual(again.rooms[0].door.x, -100);
    assert.notEqual(again.rooms[0].fuse, 'mutated');
  }
});

// Outdoor floors are furnished by their grounds too (trees, statues, gravestones), not only by their rooms.
const furniture = (index, layout, seed) => collidersForRooms(layout.rooms).concat(rules.FLOORS[index].outdoor ? collidersForGrounds(layout, index, seed) : []);

test('furnished lower floors stay connected for all four monster types', () => {
  const start = [13.5, 7.5], circles = [{ x: 16.5, z: 7.5, r: .42 }, { x: 10.5, z: 7.5, r: .75 }];
  for (const index of LATER) for (let seed = 0; seed < 8; seed++) {
    const layout = rules.generateFloor(index, rules.seeded(seed)), label = `${rules.FLOORS[index].code} seed ${seed}`;
    const doors = layout.rooms.filter(r => r.shelter).map(r => ({ x: (r.door.x + .5) * 3, z: (r.door.z + .5) * 3, w: 3, d: .25, open: true }));
    const nav = navigation.create({ grid: layout.grid, props: furniture(index, layout, seed), circles, doors: () => doors });
    const targets = layout.rooms.map(r => ({ id: r.id, x: (r.x + r.w / 2) * 3, z: (r.z + r.d / 2) * 3 }));
    targets.push({ id: 'exit', x: 100.5, z: 100.5 });
    for (const [kind, monster] of Object.entries(rules.MONSTERS)) {
      // The boss never walks the shared pool's floors; its own test below covers the Graveyard.
      if (monster.boss) continue;
      for (const target of targets) {
        const points = nav.path(...start, target.x, target.z, monster.radius);
        assert.ok(points.length, `${label}: a ${kind} cannot reach ${target.id}`);
        let previous = start;
        for (const point of points) {
          assert.equal(nav.clear(previous[0], previous[1], point[0], point[1], monster.radius), true, `${label}: ${kind} to ${target.id}`);
          previous = point;
        }
        assert.deepEqual(points[points.length - 1], [target.x, target.z]);
      }
    }
  }
});

test('sleepers wake within seconds of a torch beam, a sprint or footsteps, but a careful crouch slips past', () => {
  const S = rules.SLEEP, rate = rules.sleepDisturbance, seconds = (distance, stimulus) => S.wake / rate(distance, stimulus);
  assert.equal(Object.isFrozen(S), true);
  assert.equal(rate(.5, {}), Infinity, 'bumping into a body wakes it');
  assert.equal(rate(.5, { moving: true, crouching: true }), Infinity);
  for (const distance of [2, 6, 10, 14]) assert.ok(seconds(distance, { torch: true }) < 1, `torch at ${distance} m`);
  assert.ok(rate(3, { torch: true }) > rate(12, { torch: true }), 'a close beam is worse');
  assert.equal(rate(S.torch + .1, { torch: true }), 0);
  for (const distance of [2, 5, 9]) assert.ok(seconds(distance, { moving: true, running: true }) < 1.5, `sprint at ${distance} m`);
  assert.equal(rate(S.run + .1, { moving: true, running: true }), 0);
  assert.ok(seconds(3, { moving: true }) < 1, 'walking past at arm\'s length');
  assert.equal(rate(S.walk + .1, { moving: true }), 0);
  assert.equal(rate(2.5, { moving: true, crouching: true }), 0, 'a crouch-walk at a respectful distance is silent');
  assert.ok(rate(1.5, { moving: true, crouching: true }) > 0);
  assert.ok(rate(1.5, { moving: true, crouching: true }) < rate(1.5, { moving: true }));
  assert.ok(rate(1.5, { moving: true }) < rate(1.5, { moving: true, running: true }));
  assert.ok(rate(1.5, {}) > 0 && seconds(1.5, {}) > 3, 'lingering beside a body wakes it eventually');
  assert.equal(rate(3, {}), 0);
  assert.ok(rate(5, { torch: true, moving: true, running: true }) > rate(5, { torch: true }), 'stimuli add up');
  for (const bad of [NaN, Infinity, undefined]) assert.equal(rate(bad, { torch: true, moving: true, running: true }), 0);
  assert.equal(rate(5, null), 0);
  assert.ok(S.chain > S.walk && S.rise > 0 && S.rise < 1.5 && S.decay > 0);
});

test('gunfire wakes every sleeper within earshot, nearest first, louder guns further', () => {
  for (const weapon of rules.WEAPONS) {
    const reach = weapon.noise * rules.SLEEP.shot, near = rules.shotWakeDelay(2, weapon.noise), far = rules.shotWakeDelay(reach - .5, weapon.noise);
    // The crossbow is the one near-silent weapon: only a body standing beside the shooter hears it.
    assert.ok(reach > (weapon.bolt ? 2 : 10), `${weapon.id} carries down a hall`);
    assert.ok(near > 0 && near < far && far <= 1.05, weapon.id);
    assert.equal(rules.shotWakeDelay(reach + .5, weapon.noise), -1);
  }
  const loud = id => rules.WEAPONS.find(w => w.id === id).noise;
  assert.ok(rules.shotWakeDelay(25, loud('shotgun')) > 0);
  assert.equal(rules.shotWakeDelay(25, loud('pistol')), -1, 'the sidearm is the quiet option');
  for (const bad of [[NaN, 30], [5, NaN], [-1, 30], [Infinity, 30], [5, 0], [5, -10]]) assert.equal(rules.shotWakeDelay(...bad), -1);
});

test('later-level case notes hang in real Hollow, S1 and S2 rooms, never replace a B1 note, and agree with the level rules', () => {
  const { RECORDS, FLOOR_RECORDS } = require('../public/horror');
  assert.equal(Object.isFrozen(FLOOR_RECORDS), true);
  for (const index of [at('hollow'), at('garden'), at('graveyard')]) {
    const ids = rules.generateFloor(index, rules.seeded(index)).rooms.map(r => r.id);
    const notes = ids.filter(id => FLOOR_RECORDS[id]);
    assert.ok(notes.length >= 4, `${rules.FLOORS[index].code} has its own case notes`);
  }
  const lower = new Set(LATER.flatMap(index => rules.generateFloor(index, rules.seeded(index)).rooms.map(r => r.id)));
  for (const [id, record] of Object.entries(FLOOR_RECORDS)) {
    assert.ok(lower.has(id), `${id} is a lower-floor room`);
    assert.ok(!(id in RECORDS), `${id} does not replace a B1 note`);
    assert.ok(record.title.length > 3 && record.text.length > 40, id);
  }
  assert.equal(rules.FLOORS[at('hollow')].weapons.rifle, 'h-guard', 'the Guard post note promises a carbine');
  assert.match(FLOOR_RECORDS['h-control'].text, /twenty-five seconds/);
  assert.equal(rules.FLOORS[at('hollow')].release, 25);
  // The surface notes promise a gun in their gun rooms (whichever gun lands there) and explain the Graveyard's boss.
  assert.ok(Object.values(rules.FLOORS[at('garden')].weapons).includes('g-potting') && /rifle/.test(FLOOR_RECORDS['g-potting'].text));
  assert.ok(Object.values(rules.FLOORS[at('graveyard')].weapons).includes('y-gravedigger') && /gun/.test(FLOOR_RECORDS['y-gravedigger'].text));
  assert.match(FLOOR_RECORDS['g-folly'].text, /thirty seconds/);
  assert.equal(rules.FLOORS[at('garden')].release, 30);
  assert.match(FLOOR_RECORDS['y-crypt-b'].text, /Gravekeeper/);
});

test('the surface floors are outdoors, keep an open room for a gun, and the Graveyard ends with the Gravekeeper', () => {
  const floors = rules.FLOORS, boss = rules.MONSTERS.gravekeeper, warden = rules.MONSTERS.warden;
  assert.deepEqual(floors.slice(0, 4).map(f => !!f.outdoor), [false, false, true, true]);
  assert.deepEqual(floors.slice(0, 4).map(f => f.boss ? f.boss.kind : null), [null, null, null, 'gravekeeper'], 'the Graveyard has the boss');
  // Rooms that can take a gun pickup at merge time (S1: marksman, S2: lmg): open, no objective, a hut to search.
  for (const [index, id, look] of [[at('garden'), 'g-potting', 'shed'], [at('graveyard'), 'y-gravedigger', 'hut']]) {
    const { rooms } = rules.generateFloor(index, rules.seeded(index)), room = rooms.find(r => r.id === id);
    assert.ok(room && !room.shelter && !room.fuse && room.look === look, `${floors[index].code}: ${id} stays an open room for a gun`);
    assert.ok(rooms.every(r => typeof r.look === 'string' && r.look), `${floors[index].code}: every room is dressed for outdoors`);
  }
  for (const index of [at('hollow')]) assert.ok(rules.generateFloor(index, rules.seeded(1)).rooms.every(r => r.look === undefined), 'indoor rooms keep their dressing');
  const fight = floors[at('graveyard')].boss;
  assert.ok(Object.isFrozen(fight) && Object.isFrozen(fight.arena) && Object.isFrozen(fight.summons) && fight.summons.every(Object.isFrozen));
  assert.ok(floors[at('graveyard')].active + floors[at('graveyard')].sleepers + fight.summons.length <= 20, 'summoned bodies fit the twenty-body pool');
  assert.ok(fight.summons.length >= 2 && fight.summons.length <= 3);
  // The contract with the creature model: a 3.6 m giant whose head is still hittable from the ground.
  assert.deepEqual([boss.height, boss.head, boss.radius], [3.6, 3.05, .8]);
  assert.equal(boss.boss, true);
  assert.ok(Object.isFrozen(boss));
  assert.ok(boss.hp >= warden.hp * 3, 'the boss outlasts three Wardens');
  assert.ok(boss.damage < 100 && boss.damage * 3 > 100, 'a full-health survivor takes three hits, not one');
  assert.ok(boss.chase > warden.chase && boss.chase < rules.PLAYER.run, 'relentless, but a fresh sprint still opens a gap');
  assert.ok(boss.hearing > warden.hearing && boss.vision > warden.vision);
});

test('250 seeded S2 layouts keep the Gravekeeper\'s arena open, room-free and joined to the gate', () => {
  const { arena: [x0, z0, x1, z1], grave, summons } = rules.FLOORS[at('graveyard')].boss;
  const inArena = ([x, z]) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  assert.ok(inArena(grave) && summons.every(inArena) && inArena([W - 2, W - 2]), 'the grave, the summons and the gate approach lie in the arena');
  assert.ok(Math.hypot(W - 1 - grave[0], W - 2 - grave[1]) > 4, 'the boss rises a few strides in front of the gate, not on it');
  for (let seed = 0; seed < 250; seed++) {
    const { grid, rooms } = rules.generateFloor(at('graveyard'), rules.seeded(seed)), label = `S2 seed ${seed}`;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) assert.equal(grid[z][x], 0, `${label}: arena cell ${x},${z}`);
    for (const r of rooms) assert.ok(r.x + r.w < x0 || r.z + r.d < z0, `${label}: ${r.id} reaches into the arena`);
    const distances = rules.flood(grid, 1, 1);
    for (const [x, z] of [grave, ...summons, [W - 1, W - 2]]) assert.ok(distances[z * W + x] >= 0, `${label}: ${x},${z} unreachable`);
  }
  // Furnished: the boss paths at the shared .58 radius (its body is .8) from its grave to the gate, the summons and the lobby.
  const boss = rules.MONSTERS.gravekeeper, centre = ([x, z]) => [(x + .5) * 3, (z + .5) * 3];
  for (let seed = 0; seed < 6; seed++) {
    const layout = rules.generateFloor(at('graveyard'), rules.seeded(seed)), props = furniture(at('graveyard'), layout, seed);
    const nav = navigation.create({ grid: layout.grid, props, circles: [{ x: 16.5, z: 7.5, r: .42 }, { x: 10.5, z: 7.5, r: .75 }] });
    const from = centre(grave);
    assert.ok(nav.clear(...from, ...from, boss.radius), `seed ${seed}: the grave is clear for the body`);
    for (const to of [centre([W - 2, W - 2]), ...summons.map(centre), [13.5, 7.5]]) {
      assert.ok(nav.path(...from, ...to, .58).length, `seed ${seed}: the boss cannot reach ${to}`);
    }
    for (const [x, z] of [grave, [W - 2, W - 2], ...summons]) {
      const [cx, cz] = centre([x, z]);
      assert.ok(!props.some(p => Math.abs(p.x - cx) < p.w / 2 + 1 && Math.abs(p.z - cz) < p.d / 2 + 1), `seed ${seed}: ${x},${z} is free of furniture`);
    }
  }
});

test('the second arsenal only names floors and rooms that exist', () => {
  for (const [id, guns] of Object.entries(rules.NEW_WEAPON_ROOMS)) {
    const index = rules.floorIndex(id);
    assert.ok(index >= 0, `${id} is a level`);
    const { rooms } = rules.generateFloor(index, rules.seeded(index));
    for (const [gun, roomId] of Object.entries(guns)) assert.ok(rooms.some(r => r.id === roomId), `${id}: ${gun} room ${roomId}`);
  }
  assert.deepEqual(rules.altarWeapons(rules.FLOORS[rules.floorIndex('hollow')]).slice(-4).sort(), [...rules.ALTAR_WEAPONS].sort());
});
