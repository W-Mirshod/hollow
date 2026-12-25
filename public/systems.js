/* Deterministic, renderer-independent game rules. Shared by the browser and tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowSystems = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SIZE = 35, CELL = 3, BASELINE_SIZE = 23;
  const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const WEAPONS = Object.freeze([
    Object.freeze({id:'rifle', name:'AR-27 · Carbine', capacity:30, reserve:15, damage:1, pellets:1, interval:.115, reload:2.15, spread:.008, recoil:.015, noise:32, automatic:true}),
    Object.freeze({id:'pistol', name:'M9 · Sidearm', capacity:12, reserve:12, damage:1.35, pellets:1, interval:.29, reload:1.45, spread:.005, recoil:.025, noise:18, automatic:false}),
    Object.freeze({id:'shotgun', name:'SG-8 · Breacher', capacity:6, reserve:2, damage:.78, pellets:8, interval:.88, reload:2.85, spread:.059, recoil:.068, noise:45, automatic:false}),
    // Found below (appended: saves index guns by position). move: walking-speed factor while it is drawn.
    Object.freeze({id:'smg', name:'KV-9 · Submachine gun', capacity:32, reserve:16, damage:.65, pellets:1, interval:.068, reload:1.75, spread:.012, recoil:.01, noise:24, automatic:true}),
    Object.freeze({id:'magnum', name:'.44 · Revolver', capacity:6, reserve:6, damage:3.6, pellets:1, interval:.55, reload:3.1, spread:.005, recoil:.09, noise:50, automatic:false}),
    Object.freeze({id:'marksman', name:'M24 · Marksman rifle', capacity:5, reserve:5, damage:7.5, pellets:1, interval:1.25, reload:3.4, spread:.0012, recoil:.11, noise:60, automatic:false}),
    Object.freeze({id:'lmg', name:'M249 · Light machine gun', capacity:100, reserve:50, damage:1.05, pellets:1, interval:.08, reload:4.6, spread:.024, recoil:.02, noise:42, automatic:true, move:.86}),
    // The second arsenal (appended after the M249). crossbow: all but silent, a bolt that kills most things outright and
    // can be pulled back out of what it hit (bolt: true). coach: two barrels emptied almost together, brutal up close.
    // flare: one burning round that lights where it lands and draws the dead to it (flare: true). nailgun: a quiet
    // pneumatic automatic for close work.
    Object.freeze({id:'crossbow', name:'XB-4 · Crossbow', capacity:1, reserve:1, damage:7.2, pellets:1, interval:.6, reload:1.9, spread:.0015, recoil:.05, noise:4, automatic:false, bolt:true}),
    Object.freeze({id:'coach', name:'DB-2 · Coach gun', capacity:2, reserve:2, damage:.92, pellets:9, interval:.17, reload:2.4, spread:.072, recoil:.13, noise:54, automatic:false}),
    Object.freeze({id:'flare', name:'FP-1 · Flare pistol', capacity:1, reserve:1, damage:2.2, pellets:1, interval:.5, reload:1.6, spread:.004, recoil:.07, noise:20, automatic:false, flare:true}),
    Object.freeze({id:'nailgun', name:'NG-60 · Nail gun', capacity:36, reserve:36, damage:.72, pellets:1, interval:.13, reload:2.05, spread:.016, recoil:.011, noise:15, automatic:true}),
    // The heavy arsenal (appended after the nail gun), found in The Eclipse's armoury beside the vehicles. Loud, scarce
    // and brutal: every shot from these carries across the whole cemetery. auto: a drum-fed automatic shotgun. minigun:
    // six barrels that spin up (spin: seconds to full rate), slow to carry. barrett: a .50 anti-materiel rifle whose
    // round goes through a body into the next (pierce). launcher: a revolving grenade launcher (blast: ordnance kind
    // its rounds burst as; damage is a direct hit). rpg: one rocket at a time (blast). flamer: a short stream of burning
    // fuel (range in m, flame: sets what it touches burning); each round is one puff of the stream.
    Object.freeze({id:'auto', name:'AA-12 · Auto shotgun', capacity:12, reserve:6, damage:.7, pellets:7, interval:.21, reload:3.2, spread:.066, recoil:.06, noise:52, automatic:true, move:.9}),
    Object.freeze({id:'minigun', name:'M134 · Minigun', capacity:150, reserve:75, damage:1.15, pellets:1, interval:.045, reload:5.6, spread:.03, recoil:.012, noise:72, automatic:true, move:.7, spin:.55}),
    Object.freeze({id:'barrett', name:'M82 · Anti-materiel rifle', capacity:5, reserve:3, damage:16, pellets:1, interval:1.35, reload:3.9, spread:.0008, recoil:.22, noise:85, automatic:false, move:.82, pierce:3}),
    Object.freeze({id:'launcher', name:'M32 · Grenade launcher', capacity:6, reserve:3, damage:2.5, pellets:1, interval:.6, reload:4.2, spread:.004, recoil:.09, noise:40, automatic:false, move:.88, blast:'shell'}),
    Object.freeze({id:'rpg', name:'RPG-7 · Rocket launcher', capacity:1, reserve:1, damage:6, pellets:1, interval:1, reload:3.3, spread:.002, recoil:.16, noise:78, automatic:false, move:.8, blast:'rocket'}),
    Object.freeze({id:'flamer', name:'M2 · Flamethrower', capacity:90, reserve:45, damage:.32, pellets:3, interval:.07, reload:3.6, spread:.07, recoil:.004, noise:30, automatic:true, move:.85, range:9, flame:true})
  ]);
  // Rounds each gun gets from an ammunition box and from a supply crate (kept for guns not found yet).
  const AMMO_DROPS = Object.freeze({
    ammo: Object.freeze({rifle:20, pistol:6, shotgun:3, smg:16, magnum:3, marksman:2, lmg:15, crossbow:2, coach:2, flare:1, nailgun:18,
      auto:4, minigun:40, barrett:1, launcher:1, rpg:1, flamer:20}),
    supplies: Object.freeze({rifle:30, pistol:12, shotgun:6, smg:24, magnum:6, marksman:3, lmg:25, crossbow:4, coach:4, flare:2, nailgun:30,
      auto:8, minigun:75, barrett:2, launcher:2, rpg:2, flamer:40})
  });
  // Headshot multipliers: a revolver round takes a head apart; a marksman round goes through a Warden's plating.
  const HEADSHOT = Object.freeze({magnum:2.2, crossbow:2.4, barrett:2}), WARDEN_HEADSHOT = Object.freeze({marksman:1.6, crossbow:1.4, barrett:1.5});
  // Speeds in m/s. A lunge multiplies chase speed by lungeSpeed for lungeTime seconds when the
  // target is within lungeRange metres, then waits lungeCooldown seconds before the next one.
  const MONSTERS = Object.freeze({
    warden: Object.freeze({name:'Warden',hp:28,walk:1.2,chase:3.2,search:2.2,damage:68,radius:.58,height:2.8,head:2.35,hearing:17,vision:12,lungeRange:2.6,lungeSpeed:1.35,lungeTime:.5,lungeCooldown:3.4}),
    stalker: Object.freeze({name:'Stalker',hp:7,walk:1.6,chase:5.5,search:2.75,damage:32,radius:.34,height:2.65,head:2.12,hearing:11,vision:11,lungeRange:4.4,lungeSpeed:1.5,lungeTime:.42,lungeCooldown:2.6}),
    crawler: Object.freeze({name:'Crawler',hp:4,walk:1.9,chase:6.2,search:3.35,damage:19,radius:.43,height:.9,head:.55,hearing:8,vision:8,lungeRange:3.6,lungeSpeed:1.6,lungeTime:.35,lungeCooldown:2.8}),
    shrieker: Object.freeze({name:'Shrieker',hp:6,walk:1.4,chase:4.4,search:2.6,damage:24,radius:.34,height:2.3,head:1.9,hearing:15,vision:16,lungeRange:3.2,lungeSpeed:1.45,lungeTime:.4,lungeCooldown:2.8}),
    // The Graveyard's boss (boss: never in the shared pool, never stunned by a hit). Its lunge is the charge.
    gravekeeper: Object.freeze({name:'The Gravekeeper',hp:90,walk:1.3,chase:3.6,search:2.4,damage:45,radius:.8,height:3.6,head:3.05,hearing:40,vision:30,lungeRange:4.5,lungeSpeed:1.5,lungeTime:.5,lungeCooldown:4,boss:true})
  });
  // Player movement (m/s) and stamina (0..1 per second). Sprinting reaches full speed over
  // sprintAccel seconds; at zero stamina the player is exhausted until exhaustedRecover.
  const PLAYER = Object.freeze({
    walk:3, run:6.8, crouch:1.5, aimWalk:2.1, sprintAccel:.45,
    staminaDrain:1/14, staminaRegenIdle:1/5, staminaRegenMove:1/8,
    exhaustedRecover:.35, exhaustedSpeed:.85, jumpCost:.08, slideCost:.16, slideSpeed:7.5, slideTime:.65
  });
  // The campaign, in the order it is played: B1 (the ward), B2 (The Eclipse in the browser; the underground Hollow with
  // ?eclipse=0), then S1 and S2 above ground. Levels are connected both ways: each exit leads on to the next level and
  // each level's entrance leads back to the one before. A new level is one more entry here (with its `plan` in
  // FLOOR_PLANS under the same id) plus its wording in the game's per-level tables, which are keyed by id.
  // Each level has three objective items behind one exit. active: monsters awake on arrival;
  // sleepers: bodies on the floor that wake when disturbed; ammo: supply boxes; lasers: laser burst charges lying along
  // the corridors; release: seconds the exit takes to open
  // once powered (B1 keeps HollowHorror.RELEASE_SECONDS). weapons: gun -> room id where it lies, if not yet owned.
  const FLOORS = Object.freeze([
    Object.freeze({id:'b1', code:'B1', name:'Blackwater Ward', item:'power fuse', items:'power fuses', exit:'east loading shutter',
      active:8, sleepers:5, ammo:16, lasers:2, release:10, weapons:Object.freeze({rifle:'armory', smg:'stores'})}),
    // Level 2 is played as The Eclipse (public/eclipse.js), an open graveyard with its own rules; the rooms and counts
    // here are the underground Hollow the campaign falls back to when that level is switched off (?eclipse=0).
    Object.freeze({id:'hollow', code:'B2', name:'The Hollow', item:'floodgate key', items:'floodgate keys', exit:'surface floodgate',
      active:10, sleepers:9, ammo:20, lasers:2, release:25, weapons:Object.freeze({rifle:'h-guard', shotgun:'h-cell-a', marksman:'h-control', lmg:'h-cistern', magnum:'h-store', smg:'h-cell-b'})}),
    // Above ground (outdoor: a night sky, hedges or churchyard walls). S2's gate opens only once its boss is dead: the
    // Gravekeeper rises from `grave` inside the open `arena` [x0, z0, x1, z1] (cells), and later calls the bodies in
    // `summons` up out of their graves into the pool slots left free after active + sleepers.
    Object.freeze({id:'garden', code:'S1', name:'The Overgrown Garden', item:'gate key', items:'gate keys', exit:'garden gate',
      active:9, sleepers:11, ammo:22, lasers:2, release:30, outdoor:true, fountain:Object.freeze([17, 17]), weapons:Object.freeze({marksman:'g-potting', rifle:'g-orangery', magnum:'g-rose'})}),
    Object.freeze({id:'graveyard', code:'S2', name:'Blackwater Graveyard', item:'crypt key', items:'crypt keys', exit:'cemetery gate',
      active:8, sleepers:9, ammo:24, lasers:3, release:35, outdoor:true, weapons:Object.freeze({lmg:'y-gravedigger', shotgun:'y-vestry', marksman:'y-columbarium'}),
      boss:Object.freeze({kind:'gravekeeper', grave:Object.freeze([29, 30]), arena:Object.freeze([21, 21, 33, 33]),
        summons:Object.freeze([Object.freeze([23, 23]), Object.freeze([31, 23]), Object.freeze([23, 31])])})})
  ]);
  // Where the second arsenal lies, floor id -> gun -> room id (open rooms without an objective, one gun per room), kept
  // apart from each floor's own list so the floors can change without touching it. B1 keeps its two guns: the new ones
  // start on B2, where The Eclipse stands all four (ALTAR_WEAPONS) round its altar and the maze (?eclipse=0) has the
  // coach gun in its one free room. floorWeapons(floor): the floor's guns and these.
  const NEW_WEAPON_ROOMS = Object.freeze({
    hollow: Object.freeze({coach:'h-infirm'}),
    garden: Object.freeze({nailgun:'g-aviary', flare:'g-wild', coach:'g-herb'}),
    graveyard: Object.freeze({crossbow:'y-sexton', coach:'y-ossuary', nailgun:'y-embalm'})
  });
  const ALTAR_WEAPONS = Object.freeze(['crossbow', 'coach', 'flare', 'nailgun']);
  // The heavy arsenal: on The Eclipse it stands in the armoury beside the vehicles (vehicles.js ARMORY), and the auto
  // shotgun also lies in the Graveyard's paupers' room for a run that plays the maze levels.
  // Guns one hand can fire: the driver of a car keeps the other on the wheel (game.js).
  const ONE_HANDED = Object.freeze(['pistol', 'magnum', 'smg', 'nailgun', 'flare']);
  const HEAVY_WEAPONS = Object.freeze(['auto', 'minigun', 'barrett', 'launcher', 'rpg', 'flamer']);
  function floorWeapons(floor) {
    if (!floor) return {};
    return Object.assign({}, floor.weapons || {}, NEW_WEAPON_ROOMS[floor.id] || {});
  }
  // The Eclipse's ring of gun cases: B2's own guns, then the second arsenal.
  function altarWeapons(floor) {
    const list = Object.keys(floorWeapons(floor));
    for (const id of ALTAR_WEAPONS) if (!list.includes(id)) list.push(id);
    return list;
  }
  // Every run starts with the sidearm alone; the other guns lie somewhere below and are picked up when found.
  const STARTING_WEAPONS = Object.freeze(['pistol']);
  // The laser burst (G): beams out of the survivor on every side at `heights` (m above their feet) that kill every
  // creature within `range` m the walls, closed doors and furniture do not shield. A run starts with `start` charges and
  // carries at most `max`; the Gravekeeper only loses `boss` of its health to one. noise: how far it is heard; wake:
  // sleepers that far off get up. cooldown: seconds between two bursts.
  const LASER = Object.freeze({range:8.5, heights:Object.freeze([.45, 1.15, 1.85]), start:1, max:5, boss:30, noise:30, wake:14, cooldown:1.2});
  // Sleeping bodies build disturbance toward `wake` and lose it at `decay` per second when left alone. Distances in
  // metres: a torch beam (within `cone` radians of its axis), a sprint, a walk or a crouch-walk inside its range, or
  // lingering beside one (`near`); contact (`touch`) wakes at once. A gunshot wakes sleepers within noise x `shot`.
  // A woken body needs `rise` seconds to stand, then rouses other sleepers within `chain` metres.
  const SLEEP = Object.freeze({wake:1, decay:.3, touch:1, torch:15, cone:.45, run:9.5, walk:4, crouch:1.8, near:1.8,
    shot:.7, rise:.9, chain:11});
  // Disturbance per second a sleeper at `distance` gets from one survivor: {torch, moving, running, crouching}.
  // torch means the beam is on the body with a clear line of sight. Infinity: woken at once.
  function sleepDisturbance(distance, stimulus) {
    const s = stimulus || {}, d = Number.isFinite(distance) ? Math.max(0, distance) : Infinity;
    if (d < SLEEP.touch) return Infinity;
    let rate = 0;
    if (s.torch && d < SLEEP.torch) rate += 1.2 + 1.5 * (1 - d / SLEEP.torch);
    if (s.moving && s.running) { if (d < SLEEP.run) rate += 2.6 * (1.3 - d / SLEEP.run); }
    else if (s.moving && s.crouching) { if (d < SLEEP.crouch) rate += .9; }
    else if (s.moving) { if (d < SLEEP.walk) rate += 1.7; }
    else if (d < SLEEP.near) rate += .25;
    return rate;
  }
  // Seconds until a gunshot of `noise` wakes a sleeper at `distance`, or -1 when it sleeps through it.
  function shotWakeDelay(distance, noise) {
    const reach = (Number(noise) || 0) * SLEEP.shot, d = Number(distance);
    if (!(reach > 0) || !Number.isFinite(d) || d < 0 || d >= reach) return -1;
    return .15 + .9 * d / reach;
  }
  function seeded(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function roomDefinitions() {
    return [
      {id:'infirmary',name:'01 / Infirmary',type:'infirmary',x:7,z:3,w:3,d:3},
      {id:'archive',name:'02 / Records',type:'archive',x:17,z:3,w:5,d:3,fuse:true},
      {id:'refuge-a',name:'03 / Isolation A',type:'security',x:9,z:11,w:3,d:3,shelter:true},
      {id:'generator',name:'04 / Generator',type:'generator',x:27,z:7,w:5,d:5,fuse:true},
      {id:'armory',name:'05 / Armory',type:'armory',x:3,z:19,w:5,d:3},
      {id:'refuge-b',name:'06 / Isolation B',type:'security',x:21,z:17,w:3,d:3,shelter:true},
      {id:'refuge-c',name:'07 / Isolation C',type:'security',x:29,z:25,w:3,d:3,shelter:true},
      {id:'laboratory',name:'08 / Treatment',type:'maintenance',x:19,z:27,w:5,d:5,fuse:true},
      {id:'refuge-d',name:'09 / Isolation D',type:'security',x:3,z:29,w:3,d:3,shelter:true},
      {id:'stores',name:'10 / Supply store',type:'lounge',x:11,z:25,w:3,d:3}
    ].map(r => ({...r,door:{x:r.x+(r.w>>1)-(r.w===3?1:0),z:r.z+r.d}}));
  }
  // Lower floors keep fixed rooms around their own hall plans. Each `optional` side passage opens on a coin flip and
  // each `debris` cell is walled on one, so every seed reshuffles the shortcuts without moving a room.
  const room = (id, name, type, x, z, w, d, flags) => Object.freeze({id, name, type, x, z, w, d, ...flags});
  const FLOOR_PLANS = Object.freeze({b1: null, hollow: Object.freeze({
    rooms: [
      room('h-guard', '01 / Guard post', 'armory', 4, 5, 3, 3),
      room('h-pump', '02 / Pump room', 'generator', 10, 5, 5, 3, {fuse:true}),
      room('h-safe-a', '03 / Bulkhead A', 'security', 18, 5, 3, 3, {shelter:true}),
      room('h-control', '04 / Floodgate control', 'maintenance', 25, 5, 5, 3),
      room('h-infirm', '05 / Sick bay', 'infirmary', 4, 12, 3, 3),
      room('h-safe-b', '06 / Bulkhead B', 'security', 4, 19, 3, 3, {shelter:true}),
      room('h-cell-b', '07 / Cell block B', 'security', 27, 12, 3, 3),
      room('h-store', '08 / Flood store', 'lounge', 27, 19, 3, 3),
      room('h-well', '09 / The Well', 'generator', 15, 15, 5, 5, {fuse:true}),
      room('h-cell-a', '10 / Cell block A', 'security', 4, 28, 3, 3),
      room('h-nest', '11 / The Nest', 'morgue', 10, 28, 5, 3, {fuse:true}),
      room('h-safe-c', '12 / Bulkhead C', 'security', 18, 28, 3, 3, {shelter:true}),
      room('h-cistern', '13 / Cistern', 'maintenance', 25, 28, 5, 3)
    ],
    halls: [[1,1,33,2], [1,1,2,33], [32,1,33,33], [1,32,33,33], [1,9,33,10], [1,24,33,25], [9,9,10,25], [24,9,25,25],
      [11,11,23,23], [1,16,10,17], [24,16,33,17]],
    optional: [[8,3,8,8], [16,3,16,8], [22,3,22,8], [23,3,23,8], [8,26,8,31], [16,26,16,31], [22,26,22,31], [23,26,23,31], [6,3,33,3]],
    pillars: [[12,12], [22,12], [12,22], [22,22], [17,12], [12,17], [22,17]],
    debris: [[14,12], [20,12], [12,14], [12,20], [22,14], [22,20], [14,22], [20,22]]
  }), garden: Object.freeze({
    // S1: hedged garden rooms around an open lawn with a fountain; `look` picks each room's outdoor dressing.
    rooms: [
      room('g-potting', '01 / Potting shed', 'armory', 4, 5, 3, 3, {look:'shed'}),
      room('g-glasshouse', '02 / Glasshouse', 'maintenance', 10, 5, 5, 3, {fuse:true, look:'glasshouse'}),
      room('g-icehouse', '03 / Ice house', 'security', 18, 5, 3, 3, {shelter:true, look:'icehouse'}),
      room('g-orangery', '04 / Orangery', 'lounge', 24, 5, 5, 3, {look:'orangery'}),
      room('g-herb', '05 / Physic garden', 'infirmary', 4, 12, 3, 3, {look:'herb'}),
      room('g-bothy', '06 / Bothy', 'security', 4, 19, 3, 3, {shelter:true, look:'bothy'}),
      room('g-aviary', '07 / Aviary', 'lounge', 28, 12, 3, 3, {look:'aviary'}),
      room('g-rose', '08 / Rose walk', 'lounge', 28, 19, 3, 3, {look:'rose'}),
      room('g-wild', '09 / Wild garden', 'morgue', 4, 28, 3, 3, {look:'wild'}),
      room('g-cottage', '10 / Gardener\'s cottage', 'morgue', 10, 28, 5, 3, {fuse:true, look:'cottage'}),
      room('g-summer', '11 / Summerhouse', 'security', 18, 28, 3, 3, {shelter:true, look:'summerhouse'}),
      room('g-folly', '12 / The Folly', 'maintenance', 24, 28, 5, 3, {fuse:true, look:'folly'})
    ],
    halls: [[1,1,33,2], [1,1,2,33], [32,1,33,33], [1,32,33,33], [1,9,33,10], [1,24,33,25], [9,9,10,25], [24,9,25,25],
      [11,11,23,23], [1,16,10,17], [24,16,33,17]],
    optional: [[8,3,8,8], [16,3,16,8], [22,3,22,8], [30,3,30,8], [8,26,8,31], [16,26,16,31], [22,26,22,31], [30,26,30,31],
      [3,11,3,15], [26,11,26,15], [26,18,26,22], [3,18,3,22]],
    pillars: [[13,13], [14,13], [13,14], [21,13], [20,13], [21,14], [13,21], [14,21], [13,20], [21,21], [20,21], [21,20]],
    debris: [[17,12], [12,17], [22,17], [17,22], [15,15], [19,15], [15,19], [19,19]]
  }), graveyard: Object.freeze({
    // S2: crypts and chapels along gravel walks; the south-east plot before the gate is kept open for the boss fight.
    rooms: [
      room('y-sexton', '01 / Sexton\'s lodge', 'infirmary', 4, 5, 3, 3, {look:'lodge'}),
      room('y-chapel', '02 / Cemetery chapel', 'maintenance', 10, 5, 5, 3, {fuse:true, look:'chapel'}),
      room('y-crypt-a', '03 / Crypt of St Agnes', 'security', 18, 5, 3, 3, {shelter:true, look:'crypt'}),
      room('y-gravedigger', '04 / Gravedigger\'s hut', 'armory', 23, 5, 3, 3, {look:'hut'}),
      room('y-columbarium', '05 / Columbarium', 'lounge', 28, 5, 3, 3, {look:'columbarium'}),
      room('y-ossuary', '06 / Ossuary', 'morgue', 4, 12, 3, 3, {look:'ossuary'}),
      room('y-mausoleum', '07 / Blackwater mausoleum', 'morgue', 13, 12, 5, 5, {fuse:true, look:'mausoleum'}),
      room('y-charnel', '08 / Charnel house', 'morgue', 27, 12, 3, 3, {fuse:true, look:'charnel'}),
      room('y-crypt-b', '09 / Crypt of St Jude', 'security', 4, 19, 3, 3, {shelter:true, look:'crypt'}),
      room('y-vestry', '10 / Vestry', 'lounge', 22, 12, 3, 3, {look:'vestry'}),
      room('y-paupers', '11 / Paupers\' chapel', 'lounge', 4, 28, 3, 3, {look:'paupers'}),
      room('y-embalm', '12 / Embalming house', 'maintenance', 10, 28, 5, 3, {look:'embalm'}),
      room('y-crypt-c', '13 / Crypt of St Mary', 'security', 16, 28, 3, 3, {shelter:true, look:'crypt'})
    ],
    halls: [[1,1,33,2], [1,1,2,33], [32,1,33,33], [1,32,33,33], [1,9,33,10], [9,9,10,33], [19,9,20,33], [1,16,10,17],
      [1,24,20,25], [11,19,20,20], [21,17,33,19], [23,20,24,20], [29,20,30,20], [21,21,33,33]],
    optional: [[8,3,8,8], [16,3,16,8], [21,3,21,8], [26,3,26,8], [3,11,3,15], [8,11,8,15], [11,11,11,18], [26,11,26,16], [31,11,31,16],
      [8,26,8,31], [15,26,15,31], [20,26,20,31], [3,18,3,22], [8,18,8,22], [26,20,27,20]],
    pillars: [],
    debris: [[10,21], [19,22], [22,18], [25,18], [28,18], [31,18]]
  })});
  // The level at `index` (clamped to the campaign), and its index from an id (-1 when there is none).
  function floorAt(index) { return FLOORS[Math.max(0, Math.min(FLOORS.length - 1, index | 0))]; }
  function floorIndex(id) { return FLOORS.findIndex(f => f.id === id); }
  function generateFloor(index, random) {
    const plan = FLOOR_PLANS[floorAt(index).id] || null;
    if (!plan) return generateMaze(random);
    random = random || Math.random;
    const w = SIZE, grid = Array.from({length:w}, () => Array(w).fill(1)), reserved = new Set();
    const rooms = plan.rooms.map(r => ({...r, door:{x:r.x+(r.w>>1)-(r.w===3?1:0), z:r.z+r.d}}));
    for (const r of rooms) for (let z = r.z-1; z <= r.z+r.d; z++) for (let x = r.x-1; x <= r.x+r.w; x++) reserved.add(z*w+x);
    const corridor = (x0, z0, x1, z1) => {
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (!reserved.has(z*w+x)) grid[z][x] = 0;
    };
    for (const hall of plan.halls) corridor(...hall);
    for (const hall of plan.optional) if (random() < .5) corridor(...hall);
    for (const [x, z] of plan.pillars) grid[z][x] = 1;
    for (const [x, z] of plan.debris) if (random() < .5) grid[z][x] = 1;
    // Doors face south and run straight to the first open hall cell.
    for (const r of rooms) {
      for (let z = r.z; z < r.z+r.d; z++) for (let x = r.x; x < r.x+r.w; x++) grid[z][x] = 0;
      grid[r.door.z][r.door.x] = 0;
      for (let z = r.door.z+1; z < w-1 && grid[z][r.door.x] && !reserved.has(z*w+r.door.x); z++) grid[z][r.door.x] = 0;
    }
    corridor(1, 1, 5, 3);
    grid[2][0] = grid[w-2][w-1] = 0;
    return {grid, rooms};
  }
  function flood(grid, sx, sz, blocked) {
    const w = grid.length, distances = new Int32Array(w*w).fill(-1);
    if (!grid[sz] || grid[sz][sx] !== 0) return distances;
    const queue = new Int32Array(w*w); let head=0,tail=1;
    queue[0]=sz*w+sx;distances[queue[0]]=0;
    while(head<tail){const at=queue[head++],x=at%w,z=(at/w)|0;
      for(const [dx,dz] of DIRECTIONS){const nx=x+dx,nz=z+dz,n=nz*w+nx;
        if(nx<0||nz<0||nx>=w||nz>=w||grid[nz][nx]||distances[n]>=0||(blocked&&blocked(nx,nz)))continue;
        distances[n]=distances[at]+1;queue[tail++]=n;
      }
    }
    return distances;
  }
  function generateMaze(random) {
    random=random||Math.random;
    const w=SIZE, grid=Array.from({length:w},()=>Array(w).fill(1));
    const rooms=roomDefinitions(), reserved=new Set();
    // Reserve whole room envelopes before circulation: halls must go around
    // treatment rooms, never through their furniture or isolation walls.
    for(const r of rooms){
      for(let z=r.z-1;z<=r.z+r.d;z++)for(let x=r.x-1;x<=r.x+r.w;x++)reserved.add(z*w+x);
    }
    function corridor(x0,z0,x1,z1){
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)if(!reserved.has(z*w+x))grid[z][x]=0;
    }
    // A continuous central spine and four cross-halls make the wing legible.
    // Wide halls narrow only alongside existing room envelopes.
    corridor(14,1,16,33);
    for(const [z0,z1] of [[1,2],[7,9],[14,15],[22,23],[32,33]])corridor(1,z0,33,z1);
    // Parallel service routes reconnect at cross-halls, providing escape loops
    // even when every isolation door is locked.
    for(const [x0,x1] of [[1,2],[25,26],[32,33]])corridor(x0,1,x1,33);
    corridor(7,29,33,30);
    // Seeded changes move entire secondary routes, not individual maze walls.
    for(const [baseX,z0,z1] of [[4,7,17],[7,23,33],[18,7,25],[29,13,23]]){
      const x=baseX+(random()*2|0);corridor(x,z0,x+1,z1);
    }
    const serviceZ=18+(random()*3|0);
    corridor(1,serviceZ,15,serviceZ+1);
    corridor(15,20,33,21);
    // Each south-facing doorway has a short, straight approach to a hall.
    // Objective rooms and their clear central floors stay stable for fixtures.
    for(const r of rooms){
      for(let z=r.z;z<r.z+r.d;z++)for(let x=r.x;x<r.x+r.w;x++)grid[z][x]=0;
      grid[r.door.z][r.door.x]=0;
      const hallZ=[7,15,23,29,33].find(z=>z>r.door.z);
      corridor(r.door.x,r.door.z+1,r.door.x,hallZ);
    }
    corridor(1,1,5,3);
    grid[2][0]=grid[w-2][w-1]=0;
    return {grid,rooms};
  }
  function circleBox(p,r,b){
    const nx=Math.max(b.x-b.w/2,Math.min(p.x,b.x+b.w/2));
    const nz=Math.max(b.z-b.d/2,Math.min(p.z,b.z+b.d/2));
    const dx=p.x-nx,dz=p.z-nz,d=Math.hypot(dx,dz);
    if(d>=r)return false;
    if(d>.00001){p.x+=dx/d*(r-d);p.z+=dz/d*(r-d);}
    else {const left=p.x-(b.x-b.w/2),right=b.x+b.w/2-p.x,top=p.z-(b.z-b.d/2),bottom=b.z+b.d/2-p.z;
      const min=Math.min(left,right,top,bottom);
      if(min===left)p.x=b.x-b.w/2-r;else if(min===right)p.x=b.x+b.w/2+r;else if(min===top)p.z=b.z-b.d/2-r;else p.z=b.z+b.d/2+r;
    }
    return true;
  }
  // Block approaching/crossing another body, but always let an overlapped actor
  // move away. Contact constrains movement; it must never shove the other actor.
  function blocksCircleMove(from,to,radius,other){
    const dx=to.x-from.x,dz=to.z-from.z,ox=from.x-other.x,oz=from.z-other.z;
    const limit=radius+other.r,initial=ox*ox+oz*oz,dot=ox*dx+oz*dz;
    if(initial<limit*limit+1e-8&&dot>=-1e-8)return false;
    const length=dx*dx+dz*dz,k=length>1e-10?Math.max(0,Math.min(1,-dot/length)):0;
    return (ox+dx*k)**2+(oz+dz*k)**2<limit*limit-1e-8;
  }
  function injuryLevel(health){
    const value=Number.isFinite(health)?Math.max(0,Math.min(100,health)):100;
    return Math.pow(1-value/100,1.15);
  }
  function insideRoom(room,x,z,margin){margin=margin||0;return x>room.x*CELL+margin&&x<(room.x+room.w)*CELL-margin&&z>room.z*CELL+margin&&z<(room.z+room.d)*CELL-margin;}
  function weaponDamage(kind,headshot,distance,monsterKind){
    const w=WEAPONS.find(v=>v.id===kind)||WEAPONS[0];
    const falloff=kind==='shotgun'?Math.max(.22,1-Math.max(0,distance-7)/25):kind==='pistol'?Math.max(.6,1-Math.max(0,distance-18)/70):
      kind==='smg'?Math.max(.45,1-Math.max(0,distance-8)/24):kind==='magnum'?Math.max(.7,1-Math.max(0,distance-20)/60):
      kind==='lmg'?Math.max(.75,1-Math.max(0,distance-25)/60):kind==='coach'?Math.max(.15,1-Math.max(0,distance-5)/17):
      kind==='nailgun'?Math.max(.3,1-Math.max(0,distance-6)/14):kind==='flare'?Math.max(.5,1-Math.max(0,distance-15)/40):
      kind==='auto'?Math.max(.2,1-Math.max(0,distance-7)/22):kind==='minigun'?Math.max(.7,1-Math.max(0,distance-25)/70):
      kind==='flamer'?Math.max(.05,1-Math.max(0,distance-4)/6):1;
    return w.damage*falloff*(headshot?(monsterKind==='warden'?WARDEN_HEADSHOT[kind]||1.1:HEADSHOT[kind]||1.85):1);
  }
  return {SIZE,CELL,BASELINE_SIZE,DIRECTIONS,WEAPONS,AMMO_DROPS,NEW_WEAPON_ROOMS,ALTAR_WEAPONS,HEAVY_WEAPONS,ONE_HANDED,floorWeapons,altarWeapons,MONSTERS,PLAYER,FLOORS,FLOOR_PLANS,floorAt,floorIndex,STARTING_WEAPONS,LASER,SLEEP,seeded,generateMaze,generateFloor,flood,circleBox,blocksCircleMove,injuryLevel,insideRoom,weaponDamage,sleepDisturbance,shotWakeDelay};
});
