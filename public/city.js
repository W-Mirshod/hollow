// The Hollow: "Who is alive?", the co-op town, folded shut (docs/TOWN.md). Two in the morning, an hour after rain, in a town
// whose streets stand up at its edge and close over the roofs. Ten errands on foot: the map in the bus, a key, a fuse in a
// boarded house, one in a place everybody knew, the breaker for half the town, two fuses in the tunnels, the radio mast, the
// stand on the market, three flares, and the helicopter that comes down through the one hole in the sky.
// With the first fuse in somebody's hand a siren begins to ask WHO IS ALIVE? The street lamps go out all over town, and whoever
// is not in a lit house when it stops is given away to everything that hunts here. The Lurker breaks the lamps of those houses
// one after another; and the Mimic knocks from inside a door, in a partner's body, with a partner's name over its head.
// The town itself (public/town/) is made block by block round the survivors and walked by its own field (plain/nav.js); this file
// is what happens in it. The first half is pure rules and runs in node for tests/city.test.js; create() hosts the world
// (stream, sky, ground, life, sound), moves the creatures and shows the night on the game's own scene.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { require('./plain/light.js'); require('./plain/nav.js'); module.exports = factory(require('./town/all.js'), require('./difficulty.js')); }
  else root.HollowCity = factory(root.HollowTown, root.HollowDifficulty);
})(typeof self !== 'undefined' ? self : this, function (P, D) {
  'use strict';

  /* ================================================================ rules */
  const { BLOCK, isUnder } = P, TAU = Math.PI * 2;
  const FUSES = 4;                                   // fuses the mast needs
  const HOLD = Object.freeze({ solo: 60, coop: 80 }); // seconds the mast must call before the helicopter comes
  const EVAC = 100;                                  // seconds the helicopter waits (it lands once the flares burn)
  const FLARES = 3;                                  // flares round the pad that bring it down
  const LAND = 8;                                    // seconds from the last flare to the skids on the pad: down through the hole
  const RIDE = 13;                                   // seconds the town is seen from above before the night is over
  const PAD_R = 4.2;                                 // reach of the landing pad
  const ROLL = Object.freeze({ first: 5, every: 120, window: 32, marked: 24 }); // first: after the first fuse is in hand
  // By the level's place in the run (difficulty.js), first without one: seconds at the mast alone, and seconds to reach a lit house.
  const PLACE = Object.freeze({ hold: Object.freeze([HOLD.solo, 45, 60, 75, 90]), window: Object.freeze([ROLL.window, 40, 32, 26, 20]) });
  // How they come there. On the way: how many are about at most (never more than half of a big fight), how many come together, and
  // the seconds between them, times this. At the mast: how many come together, and the seconds between those, times this.
  const PACE = Object.freeze({ road: Object.freeze([0, 4, 4, 4, 3]), troop: Object.freeze([0, 1, 2, 2, 2]), lull: Object.freeze([1, 1, 1.7, 3, 4]), pack: Object.freeze([0, 1, 2, 2, 2]), beat: Object.freeze([1, 1, 1.6, 3, 4.5]) });
  // The tricks of the harder places. AMBUSH: a Grinner drives a survivor down the street while a Lurker has gone round and stands at
  // its far end (`far` metres off, in sight), until they are `near` it or `wait` seconds are over. SIEGE: whoever stays `stay` seconds
  // in one lit house has a Lurker at its wall, heard for `beat` seconds; then that lamp is out.
  const AMBUSH = Object.freeze({ far: [17, 32], near: 10, wait: 16 }), SIEGE = Object.freeze({ stay: 34, beat: 4.2, look: .5 });
  // The Lurker breaking a lamp; lit houses it leaves within so many metres. Its first one is broken before somebody's eyes: a
  // house so near and so far down the street they look along; until `show` seconds of the night it waits for such a one.
  const LURK = Object.freeze({ first: 32, every: [38, 60], keep: 3, round: 95, eyes: [8, 23], show: 110, flick: [.4, .5, 1, 1.18, 1.3, 1.5] });
  const MIMIC = Object.freeze({ after: 120, again: 90, reveal: 2.6, stare: 1.6, look: 10, turn: 2 });
  // No weather of the game's own over the town: its sky is another street, no drop falls out of that, and a storm's flash and thunder
  // would talk over the siren. (still: the schedule stands, so nothing drifts into rain.)
  const DRY = Object.freeze({ rain: false, sky: false, shelter: 1, flash: 0, cloud: 0, thunder: 0, start: 'calm', still: true });
  const WAKE = Object.freeze({ first: .5, step: .42 });   // seconds after the breaker: the first lamp of its half of the town, and from one to the next
  const USE_REACH = 1.9;
  const STAGES = Object.freeze(['search', 'call', 'evac', 'gone']);
  const NOISE = Object.freeze({ shot: 60, run: 13, walk: 5, crouch: 1.2, door: 9, bash: 22, mast: 90, laser: 40, fuse: 8 });
  const KINDS = Object.freeze({
    // model: the creature it is drawn as (creatures.js); size: metres tall.
    lurker: Object.freeze({ name: 'The Lurker', model: 'lurker', kind: 'stalker', hp: 6.5, walk: 1.35, chase: 4.25, reach: 1.6, damage: 24, cooldown: 1.4, radius: .36, height: 2.2, head: 1.92, size: 2.2, vision: 19, hearing: 1, death: 'The Lurker took you in a house with no light left in it.' }),
    grinner: Object.freeze({ name: 'The Grinner', model: 'grin', kind: 'shrieker', hp: 4.6, walk: 1.8, chase: 5.2, reach: 1.45, damage: 19, cooldown: 1.2, radius: .34, height: 1.85, head: 1.6, size: 1.85, vision: 16, hearing: 1.1, death: 'The Grinner caught you out in the street, grinning all the way.' }),
    hound: Object.freeze({ name: 'The Sewer Hound', model: 'sewer', kind: 'crawler', hp: 3.4, walk: 1.7, chase: 5.6, reach: 2.4, damage: 15, cooldown: 1, radius: .38, height: 1.4, head: 1.15, size: 1.4, vision: 12, hearing: 1.3, death: 'Something ran you down in the tunnels under the town.' }),
    brute: Object.freeze({ name: 'The Butcher', model: 'butcher', kind: 'warden', hp: 60, walk: 1.6, chase: 3.7, reach: 2.2, damage: 42, cooldown: 1.9, radius: .62, height: 2.9, head: 2.5, size: 2.9, vision: 26, hearing: 2, boss: true, down: 9, blows: Object.freeze([.45, 1.1, 1.6]), death: 'The Butcher came for the radio, and you were standing by it.' }),
    // In a survivor's body (the game's own partner rigs); found out, it sheds the body for a Lurker's.
    mimic: Object.freeze({ name: 'The Mimic', model: null, kind: 'stalker', hp: 5, walk: 1.3, chase: 1.3, reach: 1.2, damage: 0, cooldown: 2, radius: .32, height: 1.8, head: 1.62, size: 1.8, vision: 14, hearing: 0, death: '' })
  });
  const KIND_IDS = Object.keys(KINDS);
  // A blow's timing, seconds from its start: when the arm lands, and last when it is over (a kind's own `blows` instead).
  const BLOWS = Object.freeze([.3, .9]);
  const STATES = Object.freeze(['rise', 'roam', 'hunt', 'attack', 'bash', 'down', 'dead', 'call']);

  /* ---------- the Butcher ---------- */
  // The one that comes back. What he can do goes by the level's place in the run (T, difficulty.js); without one he is KINDS.brute.
  //   blows    his blow has two halves, each half of `damage`: seconds until each lands, and until it is over. They lie further
  //            apart than T.breath, so that both count, and whoever steps back from the first is out of the second. Then his
  //            cleaver is stuck for `stuck` seconds, and he with it
  //   chase    metres a second: slower than ever, because he is never alone now, and whoever keeps moving stays ahead of him
  //   down     seconds on the ground; he gets up with BUTCHER.up of his health. lives: how often he can be brought down
  //   met, half, again   what he howls for others at: the first of the living he comes near, half his health lost, every so many
  //            seconds after that (0: never). A pair comes the first time, then a group (T.group; no more than
  //            `street` before the mast has called), from the other side of whoever he is after
  //   bars     he goes to stand between whoever runs for a lit house and its door
  //   siren    he comes at every siren, and knows where the living are while it sounds and once the mast has called
  const BUTCHER = Object.freeze({ up: .45, chase: 3.2, near: 30, howl: 2.1, cry: 1.1, first: 1.2, stuck: 1.4, rest: 1.6, stand: 7, again: 75, siren: [34, 52], street: 3 });
  const always = Object.freeze({ hp: KINDS.brute.hp, damage: KINDS.brute.damage, blows: KINDS.brute.blows, cooldown: KINDS.brute.cooldown, chase: KINDS.brute.chase, down: KINDS.brute.down, stare: 1.2, lives: Infinity, met: false, half: false, again: 0, bars: false, siren: false });
  function butcherOf(T, players = 1) {
    if (!T.place) return always;
    const { hp, damage } = D.boss(T, KINDS.brute, players), one = Math.max(.6, BUTCHER.first * T.react), two = one + T.breath + .12, end = two + BUTCHER.stuck * T.react;
    return Object.freeze({ hp, damage, blows: Object.freeze([one, two, end]), cooldown: end + BUTCHER.rest * T.react, chase: BUTCHER.chase, down: KINDS.brute.down * T.rests, stare: 1.2 * T.react, lives: T.tricks ? Infinity : 2,
      met: T.tricks > 0, half: T.tricks > 1, again: T.tricks > 2 ? BUTCHER.again : 0, bars: T.tricks > 1, siren: T.tricks > 2 });
  }
  const gap = (a, b) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));

  /* ---------- houses, lamps and doors ---------- */
  // Whether (x, z) lies between the walls of a house [x, z, yaw, hx, hz], or within `more` metres of them.
  function within(h, x, z, more = 0) {
    const dx = x - h[0], dz = z - h[1], c = Math.cos(h[2]), s = Math.sin(h[2]);
    return Math.abs(dx * c - dz * s) < h[3] + more && Math.abs(dx * s + dz * c) < h[4] + more;
  }
  // The lamp of the house (x, z) is in, or null: a house is safe while that lamp burns.
  const _lamps = [];
  function lampOver(world, x, z) {
    _lamps.length = 0; world.spots('lamps', x, z, 26, _lamps); let dark = null;
    for (const l of _lamps) if (l.house && within(l.house, x, z)) { if (world.strength(l) > .3) return l; dark = l; }
    return dark;
  }
  const inLight = (world, p) => { if (isUnder(p.z)) return false; const l = lampOver(world, p.x, p.z); return !!l && world.strength(l) > .3; };
  // Every lit house whose middle lies within `range` metres.
  function litNear(world, x, z, range, out = []) {
    _lamps.length = 0; world.spots('lamps', x, z, range, _lamps); out.length = 0;
    for (const l of _lamps) if (l.house && world.strength(l) > .3 && (l.house[0] - x) ** 2 + (l.house[1] - z) ** 2 < range * range) out.push(l);
    return out;
  }
  // The middle of a doorway, whichever way its leaf stands: a leaf hangs at one side, its solid's middle is the doorway's (its
  // size is the box round it as it swings, twice as wide).
  const mid = d => (P.PARTS.get(d.part)?.solid?.x || .45) * (d.s || 1);
  const midX = d => d.x + Math.cos(d.yaw) * mid(d), midZ = d => d.z - Math.sin(d.yaw) * mid(d);
  const _doors = [];
  function doorsNear(world, x, z, range) { _doors.length = 0; return world.spots('doors', x, z, range, _doors); }

  /* ---------- where it happens ---------- */
  // Everything of the night that the seed decides, the same on every machine. The builders of the town named the spots
  // (P.MARKED, docs/TOWN.md); the seed chooses among them, and so that the way on foot is neither over at once nor a march:
  // WAY is how many metres of street it may have, from the bus through everything to the mast.
  const WAY = Object.freeze([1900, 2900]);
  const streets = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  function plot(seed, world) {
    const r = P.dice((seed | 0) * 7919 + 17), pick = l => l[Math.floor(r() * l.length)], M = P.MARKED, START = P.START;
    const free = (x, z, R = .55, range = 20, ok = null) => {
      for (let d = 0; d < range; d += .5) for (let k = 0, n = d ? Math.max(8, Math.round(d * 5)) : 1; k < n; k++) { const px = x + Math.cos(k / n * TAU) * d, pz = z + Math.sin(k / n * TAU) * d; if (world.clear(px, pz, R) && (!ok || ok(px, pz))) return { x: px, z: pz }; }
      return { x, z };
    };
    const spot = s => ({ x: s.x, y: s.y || 0, z: s.z, yaw: s.yaw || 0, place: s.place || '', lamp: s.lamp || '' });
    // Where one stands on coming up a hatch: beside the lid, not on it.
    const hatches = Object.freeze(M.hatch.map((h, id) => { const up = free(h.x + Math.sin(h.yaw) * .9, h.z + Math.cos(h.yaw) * .9, .45, 6); return Object.freeze({ id, x: h.x, y: h.y || 0, z: h.z, yaw: h.yaw || 0, place: h.place || '', down: Object.freeze({ yaw: 0, ...h.down }), up: Object.freeze({ x: up.x, z: up.z, yaw: (h.yaw || 0) + Math.PI }) }); }));
    const ladder = (p, low) => hatches.reduce((a, h) => streets(low ? h.down : h, p) < streets(low ? a.down : a, p) ? h : a);
    const map = spot(M.map[0]), breaker = spot(M.breaker[0]), mast = { ...spot(M.mast[0]), top: M.mast[0].top }, pad = spot(M.pad[0]), above = M.fuse.filter(f => !f.deep), deep = M.fuse.filter(f => f.deep);
    // The boarded house and its key (never side by side), one place everybody knew, and two fuses in the tunnels, well apart,
    // the first one nearer to the way down from the waterworks.
    const down = ladder(breaker, false); let best = null, off = Infinity;
    for (let i = 0; i < 60 && off > 0; i++) {
      const s = pick(M.sealed), k = pick(M.key), f = pick(above), a = pick(deep), b = pick(deep); if (gap(k, s) < 40 || gap(a, b) < 70) continue; const low = streets(a, down.down) <= streets(b, down.down) ? [a, b] : [b, a], out = ladder(low[1], true);
      const way = streets(START, k) + streets(k, s) + streets(s, f) + streets(f, breaker) + streets(breaker, down) + streets(down.down, low[0]) + streets(low[0], low[1]) + streets(low[1], out.down) + streets(out, mast), miss = Math.max(0, WAY[0] - way, way - WAY[1]); if (miss < off) { off = miss; best = { s, k, f, low, way }; }
    }
    const { s, k, f, low, way } = best, sealed = Object.freeze({ doors: [s.door], x: s.x, z: s.z, yaw: s.yaw, place: s.place, lamp: s.lamp }), key = Object.freeze(spot(k));
    const fuses = Object.freeze([{ ...s.fuse, place: s.place }, f, ...low].map((q, id) => Object.freeze({ id, x: q.x, y: q.y || .9, z: q.z, yaw: q.yaw || 0, deep: id > 1, place: q.place || '' })));
    mast.use = free(mast.x + Math.sin(mast.yaw) * 1.4, mast.z + Math.cos(mast.yaw) * 1.4, .5, 5);
    // Where one stands who comes back to the town: on the square a few steps from the pad (not on it, or it would take off again).
    // And the way out by the bus: the road behind its platform, the way it came.
    const back = Object.freeze({ ...free(pad.x, pad.z + PAD_R + 3.4, .55), yaw: Math.PI }), stern = Object.freeze({ x: map.x - Math.sin(map.yaw) * 8.6, z: map.z - Math.cos(map.yaw) * 8.6 });
    const flares = Object.freeze(M.flare.slice(0, FLARES).map((q, id) => Object.freeze({ id, x: q.x, y: q.y || 0, z: q.z }))), stand = Object.freeze(M.stand.map(q => Object.freeze(spot(q))));
    // As the breaker goes in: the lamps that hang on it and are nearest, each by itself, one after another; the rest of its half
    // of the town follows them (power).
    const wake = [], near = []; _lamps.length = 0; for (const l of world.spots('lamps', breaker.x, breaker.z, 110, _lamps)) if (l.group === 'mains' && l.id && !isUnder(l.z)) near.push([gap(l, breaker), l.id]);
    near.sort((a, b) => a[0] - b[0]); for (const [, id] of near) if (wake.length < 12 && !wake.includes(id)) wake.push(id);
    // Pickups on the High Street and by the waterworks; ammunition where a fight is likely, within a hand's reach of the errand.
    const cars = [[3.1, 118, 0], [-3.1, -96, Math.PI], [P.line('z', 2)(-40) + 2.4, -40, 0]].map(([x, z, yaw], i) => { const p = free(x, z, 1.35, 14); return { id: 1 + i, kind: 'pickup', x: p.x, z: p.z, yaw }; });
    const beside = p => { const y = p.yaw || 0, at = { x: p.x + Math.sin(y) * 1.1, z: p.z + Math.cos(y) * 1.1 }, side = r() < .5 ? 1 : -1, q = free(at.x + Math.cos(y) * side * .9, at.z - Math.sin(y) * side * .9, .42, 4, (x, z) => through(world, at, x, z)); return [q.x, q.z]; };
    const stock = [[START.x - 2.4, START.z - 6], [pad.x + 4, pad.z - 5], [mast.x + 3, mast.z + 4], ...[fuses[1], breaker, fuses[0], fuses[2], fuses[3], key].map(beside), [START.x + 3, START.z - 14]];
    return Object.freeze({ seed: seed | 0, START, map, key, sealed, fuses, breaker, hatches, mast, pad, flares, stand, wake, back, stern, way: Math.round(way), cars, ammo: stock, lasers: [[mast.x - 4, mast.z + 3], beside({ ...fuses[2], x: fuses[2].x + Math.cos(fuses[2].yaw) * .8, z: fuses[2].z - Math.sin(fuses[2].yaw) * .8 })],
      MAST: mast, PAD: pad, HATCHES: hatches });
  }

  /* ---------- the night ---------- */
  // settled: the helicopter was reached once already (this run comes back to the town): every errand is done, and it stands on the
  // pad between its three flares and waits for as long as it takes.
  function initialState(S, players = 1, tier = D.PLAIN, settled = false) {
    const st = { seed: S.seed, players, tier, stays: new Map(), stayT: 0, stage: 'search', clock: 0, map: 0, key: 0, breaker: 0, fuses: S.fuses.map(() => 0), flares: S.flares.map(() => 0), hold: 0, evacLeft: EVAC, landT: 0, boardT: 0, goneT: 0, aboard: [], calls: 0,
      roll: { next: Infinity, open: 0, n: 0 }, marked: [], lurk: LURK.first, lurks: 0, mimic: MIMIC.after, dip: 0, doors: new Map(), wake: S.wake, wakeT: 0, flown: 0, settled: 0 };
    if (settled) { st.settled = st.flown = st.map = st.key = st.breaker = 1; st.fuses.fill(1); st.flares.fill(1); st.stage = 'evac'; st.landT = LAND; st.evacLeft = EVAC / 2; st.lurks = 1; st.wakeT = 99; }
    return st;
  }
  const count = l => { let n = 0; for (const v of l) if (v) n++; return n; };
  const fusesTaken = st => count(st.fuses);
  const holdFor = st => Math.round(PLACE.hold[st.tier.place] * (st.players > 1 ? HOLD.coop / HOLD.solo : 1)), windowFor = st => PLACE.window[st.tier.place];
  // What burns, group by group: the street lamps go out while the roll is called, and for good when the helicopter comes (it
  // cannot see the pad then); what hangs on the breaker (the tunnels and the streets round the waterworks) is dark until somebody
  // throws it, comes on lamp by lamp, and is gone again for a moment when a fuse is pulled down there (dip): then even the tunnels'
  // own lanterns only glow. As the helicopter lifts, the town lights up once more. The mast smoulders until it calls; then the town
  // hall's clock, which stood, begins to run.
  function power(st, world) {
    const on = !(st.roll.open > 0 || st.stage === 'evac' && !st.settled || st.stage === 'gone' && (st.goneT > RIDE - 3 || !st.aboard.length)), mains = on && !!st.breaker && !(st.dip > 0), n = Math.floor((st.wakeT - WAKE.first) / WAKE.step) + 1;
    world.setLamp('street', on); for (let i = 0; i < st.wake.length; i++) world.setLamp(st.wake[i], mains && i < n); world.setLamp('mains', mains && n > st.wake.length);
    world.setLamp('tunnel', st.dip > 0 ? .05 : 1); world.setLamp('wat:pilot', !st.breaker); world.setLamp('mark:mast', st.stage === 'search' && !st.calls ? .3 : 1); world.setLamp('mark:hands', st.stage === 'search' && !st.calls);
  }
  // Seconds since the breaker went in, on every machine.
  function waking(st, world, dt) { if (!st.breaker || st.wakeT > WAKE.first + WAKE.step * (st.wake.length + 1)) return; st.wakeT += dt; power(st, world); }
  // A place's name, no longer than the line it stands in.
  const brief = s => { s = s.replace(/^The /, 'the '); return s.length > 24 ? s.replace(/(,| in| by) .*$/, '') : s; };
  // The ten errands: which one it is, in a few words, and where.
  function objective(S, st) {
    const lit = count(st.flares), steps = [
      [st.map || st.key || fusesTaken(st), 'Take the map from the bus', S.map],
      [st.key || st.fuses[0], 'Find the key: ' + brief(S.key.place), S.key],
      [st.fuses[0], 'Take the fuse in the boarded house', S.fuses[0]],
      [st.fuses[1], 'Take the fuse in ' + brief(S.fuses[1].place), S.fuses[1]],
      [st.breaker, 'Throw the breaker at the waterworks', S.breaker],
      [st.fuses[2] && st.fuses[3], `Take the fuses in the tunnels (${(st.fuses[2] ? 1 : 0) + (st.fuses[3] ? 1 : 0)}/2)`, S.fuses[st.fuses[2] ? 3 : 2]],
      [st.stage !== 'search', st.calls ? 'Call the helicopter back' : 'Power the mast in the square', S.mast.use],
      [st.stage !== 'search' && st.stage !== 'call', 'Hold out until the helicopter finds you', S.mast],
      [lit >= FLARES || st.stage === 'gone', `Light the flares (${lit}/${FLARES})`, S.flares.find(f => !st.flares[f.id]) || S.pad],
      [st.stage === 'gone', 'Get on the helicopter', S.pad]];
    let i = steps.findIndex(s => !s[0]); if (i < 0) i = steps.length - 1; const t = steps[i][2];
    return { n: i + 1, of: steps.length, text: steps[i][1], target: { x: t.x, z: t.z, under: isUnder(t.z) } };
  }
  // The lit house whose lamp goes next: round one of the survivors, nobody in it, and never one of the last ones there; nor the
  // one the key lies in, nor the two on the market. The first of all is one somebody is looking at (undefined: none just now).
  const spared = (S, st, l) => l.id === S.key.lamp && !st.key || l.id === 'mark:hall' || l.id === 'mark:weigh';
  function prey(S, st, world, targets, rnd) {
    const out = targets.filter(t => !isUnder(t.z)), t = out.length ? out[Math.floor(rnd() * out.length)] : S.mast, lit = litNear(world, t.x, t.z, LURK.round); if (lit.length <= LURK.keep) return null;
    if (!st.lurks && st.clock < LURK.show) return before(world, t, lit.filter(l => !spared(S, st, l)));
    const free = lit.filter(l => !spared(S, st, l) && (l.house[0] - t.x) ** 2 + (l.house[1] - t.z) ** 2 > 144 && !targets.some(q => within(l.house, q.x, q.z, .6))); return free.length ? free[Math.floor(rnd() * free.length)] : null;
  }
  // The spot before a house's front where its lamp's light falls out: there it stands to reach in.
  const sill = (l, d = .75, to = {}) => { const [x, z, yaw, hx, hz] = l.house, s = Math.sin(yaw), c = Math.cos(yaw), u = Math.max(.6 - hx, Math.min(hx - .6, (l.x - x) * c - (l.z - z) * s)); to.x = x + u * c + s * (hz + d); to.z = z - u * s + c * (hz + d); return to; };
  function before(world, t, lit) {
    let best, bd = 1e9; const fx = -Math.sin(t.yaw || 0), fz = -Math.cos(t.yaw || 0), at = {};
    for (const l of lit) {
      sill(l, .75, at); const dx = at.x - t.x, dz = at.z - t.z, d = Math.sqrt(dx * dx + dz * dz); if (d < LURK.eyes[0] || d > LURK.eyes[1] || (dx * fx + dz * fz) / d < .8 || (dx * Math.sin(l.house[2]) + dz * Math.cos(l.house[2])) / d > -.25 || !world.clear(at.x, at.z, .36)) continue;
      let open = true; for (let k = 1; open && k < d - .5; k++) open = !world.blocks(t.x + dx / d * k, 1.6, t.z + dz / d * k); if (open && Math.abs(d - 13) < bd) { bd = Math.abs(d - 13); best = l; }
    }
    return best;
  }
  // The Lurker's own hand on a lamp: it is out for good, for everybody.
  function snuff(world, l) { world.setLamp(l.id, false); return { type: 'lamp', id: l.id, x: l.x, z: l.z }; }
  // No light lasts: who has been in the same lit house for long gets a Lurker at its wall, for the lamp over their head. Never while
  // the roll is called, never the last light about, nor one the story spares. (They leave, or go out and meet it.)
  function linger(S, st, world, targets, dt, lurk, ev) {
    for (const t of targets) {
      const l = isUnder(t.z) ? null : lampOver(world, t.x, t.z); let s = st.stays.get(t.id); if (!s) st.stays.set(t.id, s = { lamp: '', t: 0 });
      if (!l || world.strength(l) <= .3 || spared(S, st, l)) { s.lamp = ''; s.t = 0; continue; } if (s.lamp !== l.id) { s.lamp = l.id; s.t = 0; } s.t += dt;
      if (s.t < SIEGE.stay / st.tier.tempo || litNear(world, t.x, t.z, LURK.round).length < 2) continue; s.t = 0; if (lurk) lurk(l, false, true); else ev.push(snuff(world, l));
    }
  }
  const above = list => { for (const t of list) if (!isUnder(t.z)) return true; return false; };
  // One step of the night on the host (or solo). targets: the survivors [{ id, x, z, hidden }]. Returns what happened, for
  // present() to show. lurk: who breaks lamps (create()'s creature); without one they go out by themselves.
  const _ev = [];                                    // (one list for all steps: it is read before the next)
  function step(S, st, world, { dt, targets = [], lurk = null }) {
    const ev = _ev; ev.length = 0; st.clock += dt; if (st.dip > 0 && (st.dip -= dt) <= 0) power(st, world); waking(st, world, dt);
    if (st.stage === 'call') {
      st.hold += dt; if (st.hold >= holdFor(st)) { st.stage = 'evac'; st.evacLeft = EVAC; st.landT = st.boardT = 0; st.flares.fill(0); st.roll.open = 0; ev.push({ type: 'evac' }); }
    } else if (st.stage === 'evac') {
      if (!st.settled) st.evacLeft -= dt;
      if (st.landT < LAND && st.flares.every(Boolean)) { st.landT = Math.min(LAND, st.landT + dt); if (st.landT >= LAND) { st.evacLeft = Math.max(st.evacLeft, 35); ev.push({ type: 'landed' }); } }
      // It leaves when everybody who can still walk is aboard, or when it can wait no longer.
      let on = 0, all = 0; if (st.landT >= LAND) for (const t of targets) { all++; if (gap(t, S.pad) < PAD_R) on++; }
      st.boardT = on && on === all ? st.boardT + dt : 0;
      if (st.boardT > 1.4 || st.evacLeft <= 0) { st.stage = 'gone'; st.goneT = 0; st.aboard = st.landT >= LAND ? targets.filter(t => gap(t, S.pad) < PAD_R).map(t => String(t.id)) : []; if (st.aboard.length) st.flown = 1; ev.push({ type: 'gone', aboard: st.aboard }); }
    } else if (st.stage === 'gone') {
      const was = st.goneT; st.goneT += dt; if (was <= RIDE - 3 && st.goneT > RIDE - 3) ev.push({ type: 'dark' });
      // Whoever it left behind can call it again. (Where it waits, it is back by itself.)
      if (st.goneT > RIDE + 4 && targets.some(t => !st.aboard.includes(String(t.id)))) if (st.settled) { st.stage = 'evac'; st.goneT = st.boardT = 0; st.aboard = []; ev.push({ type: 'landed' }); } else { st.stage = 'search'; st.calls++; st.hold = st.landT = 0; st.flares.fill(0); st.aboard = []; st.roll.next = ROLL.every / 2; ev.push({ type: 'again' }); }
    }
    // The roll call: the siren, a window to reach the light, then whoever is out in the dark is given away. It is not asked of
    // those below, and there is none while the mast calls: then the whole town knows where they are anyway.
    const rc = st.roll;
    if (st.stage === 'search' && targets.length) {
      const up = above(targets);
      if (rc.open > 0) {
        rc.open -= dt;
        if (rc.open <= 0) {
          rc.open = 0; rc.next = ROLL.every; rc.n++;
          const out = targets.filter(t => !t.hidden && !isUnder(t.z) && !inLight(world, t)).map(t => String(t.id));
          st.marked = out.map(id => ({ id, t: ROLL.marked })); ev.push({ type: 'rollEnd', out });
        }
      } else if (rc.next < Infinity) { rc.next = Math.max(up ? -1 : 2, rc.next - dt); if (rc.next <= 0) { rc.open = windowFor(st); ev.push({ type: 'roll', n: rc.n + 1 }); } }
    }
    if (st.marked.length) { for (const m of st.marked) m.t -= dt; if (st.marked.some(m => m.t <= 0)) st.marked = st.marked.filter(m => m.t > 0); }
    st.lurk -= dt;
    if (st.lurk <= 0) {
      const rnd = P.dice((st.seed + Math.floor(st.clock * 10)) | 0); st.lurk = (LURK.every[0] + rnd() * (LURK.every[1] - LURK.every[0])) / st.tier.tempo;
      const l = prey(S, st, world, targets, rnd); if (l === undefined) st.lurk = 1.5; else if (l) { const first = !st.lurks++ && st.clock < LURK.show; if (lurk) lurk(l, first); else ev.push(snuff(world, l)); }
    }
    if (st.tier.tricks > 1 && st.stage === 'search' && !(rc.open > 0) && (st.stayT += dt) >= SIEGE.look) { linger(S, st, world, targets, st.stayT, lurk, ev); st.stayT = 0; }
    st.mimic -= dt;
    if (ev.length || st.stage === 'gone') power(st, world);
    return ev;
  }

  /* ---------- what one can do ---------- */
  const lockedDoor = (S, st, id) => !st.key && S.sealed.doors.includes(id);
  // Nothing in between: no key through a wall (the last stretch is the cabinet or the table it is on).
  function through(world, p, x, z) { for (let k = 1; k < 5; k++) { const t = k * .17; if (world.blocks(p.x + (x - p.x) * t, 1.35, p.z + (z - p.z) * t)) return false; } return true; }
  // (what hangs on a wall is reached from the room it looks into)
  const reachable = (f, p) => f.y < 1.1 || (p.x - f.x) * Math.sin(f.yaw) + (p.z - f.z) * Math.cos(f.yaw) > -.05;
  const names = new Map(), called = (kind, id) => { let m = names.get(kind); if (!m) names.set(kind, m = new Map()); let s = m.get(id); if (!s) m.set(id, s = kind + ':' + id); return s; };   // (asked for every frame)
  // What a survivor at p could use now: 'map', 'key', 'breaker', 'fuse:i', 'sealed:i', 'flare:i', 'mast', 'down:i', 'up:i',
  // 'door:<id>'; or null. yaw: which way they look, so that of two doors it is the one before them.
  function usable(S, st, world, p, yaw = null, only = null, slack = 0) {
    const R = USE_REACH + slack, near = (o, k = 1) => (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < R * R * k * k, item = (o, k) => near(o, k) && through(world, p, o.x, o.z), want = id => !only || only === id;
    if (!st.map && want('map') && near(S.map, 1.3)) return 'map';
    if (!st.key && want('key') && item(S.key)) return 'key';
    if (!st.breaker && want('breaker') && near(S.breaker)) return 'breaker';
    for (const f of S.fuses) if (!st.fuses[f.id] && reachable(f, p) && item(f)) { const id = called(f.deep && !st.breaker ? 'sealed' : 'fuse', f.id); if (want(id)) return id; }
    if (st.stage === 'evac') for (const f of S.flares) if (!st.flares[f.id] && near(f)) { const id = called('flare', f.id); if (want(id)) return id; }
    if (st.stage === 'search' && fusesTaken(st) >= FUSES && want('mast') && (near(S.mast.use, 1.4) || near(S.mast, 1.3))) return 'mast';
    for (const h of S.hatches) { if (near(h, .85) && want(called('down', h.id))) return called('down', h.id); if (near(h.down, .9) && want(called('up', h.id))) return called('up', h.id); }
    let best = null, bd = 1e9;
    for (const d of doorsNear(world, p.x, p.z, 3)) {
      if (st.doors.get(d.id) === 2 || only && only !== called('door', d.id)) continue;
      const dx = midX(d) - p.x, dz = midZ(d) - p.z, l = Math.sqrt(dx * dx + dz * dz); if (l > R) continue;
      const v = l + (yaw === null || l < .5 ? 0 : (1 + (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / l) * .9); if (v < bd) { bd = v; best = d; }   // (forward is -sin, -cos)
    }
    return best && called('door', best.id);
  }
  // A use by anyone, on the host (or solo). Returns the events.
  function use(S, st, id) {
    const ev = [], s = String(id), c = s.indexOf(':'), kind = c < 0 ? s : s.slice(0, c), rest = c < 0 ? '' : s.slice(c + 1), i = rest | 0;
    if (kind === 'map' && !st.map) { st.map = 1; ev.push({ type: 'map' }); }
    else if (kind === 'key' && !st.key) { st.key = 1; ev.push({ type: 'key' }); }
    else if (kind === 'breaker' && !st.breaker) { st.breaker = 1; ev.push({ type: 'breaker' }); }
    else if (kind === 'flare' && st.stage === 'evac' && rest !== '' && i >= 0 && i < st.flares.length && !st.flares[i]) { st.flares[i] = 1; ev.push({ type: 'flare', id: i, n: count(st.flares) }); }
    else if (kind === 'sealed') ev.push({ type: 'sealed', id: i });
    else if (kind === 'fuse' && rest !== '' && i >= 0 && i < st.fuses.length && !st.fuses[i] && !(S.fuses[i].deep && !st.breaker)) {
      st.fuses[i] = 1; ev.push({ type: 'fuse', id: i, n: fusesTaken(st) }); if (st.roll.next === Infinity) st.roll.next = ROLL.first;
    } else if (kind === 'mast' && st.stage === 'search' && fusesTaken(st) >= FUSES) { st.stage = 'call'; st.hold = 0; st.roll.open = 0; st.marked = []; ev.push({ type: 'call' }); }
    else if (kind === 'door' && lockedDoor(S, st, rest)) ev.push({ type: 'locked', id: rest });
    else if (kind === 'door' && st.doors.get(rest) !== 2) { const open = !st.doors.get(rest); st.doors.set(rest, open ? 1 : 0); ev.push({ type: open ? 'open' : 'shut', id: rest }); }
    return ev;
  }
  // Behind the bus, on the road it came by: back to the level before, where there is one.
  const atBack = (S, st, p, slack = 0) => st.stage !== 'gone' && gap(p, S.stern) < 2.2 + slack;
  // The survivor of that name is in the air: aboard when it left. (Where they stood on the pad there is nobody.)
  const carries = (st, id) => st.stage === 'gone' && st.aboard.includes(String(id));
  // The survivor of that name is out: aboard, and the town is far below.
  const leaving = (st, id) => carries(st, id) && st.goneT >= RIDE ? 'forward' : null;

  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '', QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';

  // The switch at the waterworks: a part of the town that life.js moves (its `move`), by as much as the story says here.
  const LEVER = { at: 0, down: 1.9 };
  P.spot('rocks', { ...P.MARKED.breaker[0], far: 46, move: { axis: 'x', angle: () => LEVER.at } });

  /* ================================================================ the level in the game */
  function create(env) {
    const THREE = env.THREE, TSL = env.TSL, scene = env.scene, { uv, vec3, float, pow, dot, clamp, uniform, texture, normalView, positionViewDirection, sin, time } = TSL;
    const rand = (a, b) => a + Math.random() * (b - a), clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
    const angle = (a, b, k) => { const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * k; };
    const quality = () => env.quality();
    const group = new THREE.Group(); group.name = 'city';
    const live = new THREE.Group(); live.name = 'city-live'; group.add(live);
    let S = null, st = null, world = null, nav = null, shown = false, authoritative = true, players = 1, guestBuild = false;
    let vis = 0, frameN = 0, nextId = 1, lastTargets = [], quiet = false, rush = 1, baseline = false;   // baseline: host by handoff, a partner's first hit report sets their totals (adopt)
    const bodies = [], dealt = new Map(), applied = new Map(), shotSeen = new Map(), heard = [];
    let spawnT = 30, waveT = 12, mimicT = 0, butcher = null, cameBack = false;
    // How hard it is here (difficulty.js): T is the level's tier, D.PLAIN for the night played by itself; tide: how a fight builds and rests.
    let T = D.PLAIN, tide = D.tide(T), drives = 0, limit = 99;
    const setTier = t => { if (t === T) return; T = t; tide = D.tide(T); if (st) st.tier = T; };

    /* ---------- the town ---------- */
    // Shapes, sky, ground, life and sound (public/town), made when the level is first loaded and given back when it is left.
    const land = env.landscape || (typeof self !== 'undefined' && self.HollowLandscape && self.HollowLandscape.kit) || null;
    let plain = null, tier = '', sound = null, guests = null; const parts = [], scenery = {}, facing = new THREE.Vector3(0, 0, -1), LAMPS = 10.5, INDOORS = { high: .3, medium: .3, low: .35 };   // LAMPS: how strong the lamps are against the night's own light. INDOORS: how much of that a roof keeps out: the rest comes in by the windows (low has no shade in its corners, so it lets a little less in)
    function stage() {
      if (plain || !land) return;
      const it = { THREE, TSL, renderer: env.renderer, scene, camera: env.camera, land, quality: tier = quality() };
      it.plain = plain = P.stream({ ...it, live: P.live && P.live(TSL) }); group.add(plain.group); parts.push(plain); if (plain.lamps) { plain.lamps.gain.value = LAMPS; plain.lamps.dim.value = INDOORS[tier]; }
      for (const name of P.scenery) {
        if (typeof P[name] !== 'function') { console.warn('[The Hollow] the town has no', name, 'yet'); continue; }
        try { const s = it[name] = scenery[name] = P[name](it); parts.push(s); if (s.group) group.add(s.group); } catch (error) { console.warn('[The Hollow] city:', name, 'skipped:', error); }
      }
      if (typeof P.sound === 'function') try { sound = P.sound({ ...it, audio: env.audio, local: env.local }); } catch (error) { console.warn('[The Hollow] city: sound skipped:', error); }
      guests = scenery.ground?.smears?.guests || null; if (guests) guests.length = 0;
      // (what life does by itself is heard too: a lamp that goes out behind a window, a door that falls to)
      if (scenery.life) scenery.life.hear = (what, x, y, z) => { const name = what === 'light' ? 'relay' : what === 'shut' ? 'doorShut' : ''; if (name && sound) sound.play?.(name, x, y, z, { gain: .5 }); };
      if (world) for (const p of parts) p.use?.(world);
    }
    function townStep(dt, eye) {
      if (!plain) return;
      const q = quality(); if (q !== tier) { tier = q; for (const p of parts) p.setQuality?.(q); if (plain.lamps) plain.lamps.dim.value = INDOORS[q]; sound?.setQuality?.(q); useShadow(true); }
      // (from the helicopter it is the picture's eye that counts, not the survivor's)
      if (shot.weight > 0 && riding()) { eye = shot.position; facing.set(0, 0, -1).applyQuaternion(shot.quaternion); } else env.camera.getWorldDirection(facing);
      plain.update(eye, facing, dt);
      // (the town plays none of its tricks while somebody near by is being hunted)
      for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; if ((e.state === 'hunt' || e.state === 'attack' || e.state === 'bash') && Math.hypot(e.pos.x - eye.x, e.pos.z - eye.z) < 60) { scenery.life?.busy?.(12); break; } }
      for (let i = 1; i < parts.length; i++) parts[i].update?.(eye, dt, 1);
    }

    /* ---------- light ---------- */
    // The sky says how the moon, the sky light, the fog and the exposure stand (sky.js recipe). Image lighting from the game's own
    // room is off out here. The moon's shadow follows the survivor: what stands still is drawn into it when they have moved on.
    const FAR = 2600, SHADOW = { high: [2048, 52, 40], medium: [1024, 40, 30] };
    const PLAIN_NIGHT = { hemi: { sky: [.3, .44, .48], ground: [.24, .27, .22], intensity: 2.6 }, sun: { color: [.6, .8, 1], intensity: 2.4, dir: [-.26, .83, -.49] }, fog: { color: [.027, .039, .04], density: .0062 }, exposure: 1.4, body: [.3, .38, .4] };
    let before = null, shadeX = 1e9, shadeZ = 1e9, shadeLists = -1, shadeRate = 0, shadeAt = 0; const MOON = new THREE.Vector3();
    const moonShade = land ? land.sunShadow(env.lights.sun, { distance: 120, far: 300 }) : null;
    function useLight(on) {
      if (on && !before) {
        before = { map: scene.environment, exposure: env.renderer.toneMappingExposure, far: env.camera.far, sky: env.sky.visible };
        scene.environment = null; env.camera.far = FAR; env.camera.updateProjectionMatrix();
      } else if (!on && before) {
        scene.environment = before.map; env.renderer.toneMappingExposure = before.exposure; env.camera.far = before.far; env.camera.updateProjectionMatrix(); env.sky.visible = before.sky; before = null;
      }
      if (on) { env.sky.visible = false; env.lights.sun.visible = true; }
    }
    function useShadow(on) {
      const light = env.lights.sun, spec = on && moonShade ? SHADOW[quality()] : null; light.castShadow = !!spec; shadeX = shadeZ = 1e9;
      if (spec) { moonShade.set(...spec); light.shadow.bias = -.0004; light.shadow.normalBias = spec[0] > 1024 ? .05 : .08; light.shadow.autoUpdate = false; light.shadow.needsUpdate = true; light.shadow.filterNode = plain?.thrift?.() || null; }
      else { light.shadow.autoUpdate = true; light.shadow.filterNode = null; light.target.position.set(0, 0, 0); light.target.updateMatrixWorld(); }
    }
    // The eye gets used to the dark. In a lane, a garden, a house without a lamp the picture opens, slowly; under the lamps of the
    // High Street it closes again, quicker: so both can be read, and lamplight stays the brighter of the two. Out of doors all
    // lamps round the survivor count, the near ones most; under a roof what falls on them there. A lamp lights
    // its own corner of a hall and no more, so in a room (and in the tunnels) the eye never closes as far.
    const PUPIL = Object.freeze({ dark: 1.5, lit: .73, full: 14, range: 60, indoors: 24, room: { dark: 2, lit: .95 } }), eyes = { k: 1, want: 1, x: 1e9, z: 1e9, t: 0, roof: 0, in: 0 };   // (in: how far one has come in under a roof)
    function eyeStep(eye, dt) {
      const jump = (eye.x - eyes.x) ** 2 + (eye.z - eyes.z) ** 2 > 400; eyes.x = eye.x; eyes.z = eye.z;
      if ((jump || (eyes.t -= dt) <= 0) && world) {
        let g = 0; eyes.t = .3;
        if (eyes.roof = +(world.under(eye.x, eye.z) > eye.y)) g = P.lightAt(world, eye.x, eye.z) * PUPIL.indoors;
        else {
          _lamps.length = 0; world.spots('lamps', eye.x, eye.z, PUPIL.range, _lamps);
          for (let i = 0; i < _lamps.length; i++) { const l = _lamps[i], d = (l.x - eye.x) ** 2 + (l.z - eye.z) ** 2, w = 1 - d / (PUPIL.range * PUPIL.range); if (w > 0) g += world.strength(l) * (l.power ?? 1) * w * w / (1 + d / 200); }
        }
        g = Math.min(1, g / PUPIL.full); const at = eyes.roof ? PUPIL.room : PUPIL; eyes.want = at.dark + (at.lit - at.dark) * g * (2 - g);
      }
      eyes.in = jump ? eyes.roof : eyes.in + (eyes.roof - eyes.in) * Math.min(1, dt * 4);
      return eyes.k = jump ? eyes.want : eyes.k + (eyes.want - eyes.k) * Math.min(1, dt * (eyes.want > eyes.k ? .45 : 1.3));
    }
    function lightStep(eye, dt) {
      const sky = scenery.sky, r = sky && sky.recipe ? sky.recipe(1) : PLAIN_NIGHT, e = env.lights, light = e.sun, pupil = eyeStep(eye, dt);
      e.hemi.color.fromArray(r.hemi.sky); e.hemi.groundColor.fromArray(r.hemi.ground); env.setLight(e.hemi, r.hemi.intensity / (e.hemi.userData.scale || 1));
      light.color.fromArray(r.sun.color); env.setLight(light, r.sun.intensity * (light.castShadow ? 1 : 1 - .8 * eyes.in) / (light.userData.scale || 1));   // (without shadows nothing would keep the moon out of a room)
      scene.fog.color.fromArray(r.fog.color); scene.fog.density = r.fog.density; env.renderer.toneMappingExposure = r.exposure * pupil;
      MOON.fromArray(r.sun.dir).normalize(); FILL.value.fromArray(r.body); env.lightBodies?.(FILL.value);
      if (!light.castShadow || !moonShade) { light.target.position.set(eye.x, 0, eye.z); light.position.copy(MOON).multiplyScalar(60).add(light.target.position); light.target.updateMatrixWorld(); return; }
      if ((eye.x - shadeX) ** 2 + (eye.z - shadeZ) ** 2 > 2.25) { moonShade.follow(eye.x, 0, eye.z, MOON); shadeX = eye.x; shadeZ = eye.z; shadeLists = -1; shadeAt = frameN; }
      const lists = plain ? plain.stats.refills : 0; if (lists !== shadeLists || frameN - shadeAt === 20 || frameN - shadeAt === 90 || shadeRate && frameN % shadeRate === 0) { shadeLists = lists; light.shadow.needsUpdate = true; }   // (twice more a little later: what a new place brings may come a few pictures after)
    }

    /* ---------- the things of the story ---------- */
    // Small things with a halo, so that they are found: the map, the key, the fuses, a lamp at the breaker's lever, the flares, the
    // mast's topmost lamp, a ring of lamps round the pad. Nothing here is a block's, so nothing of it is in the kit.
    const FILL = uniform(new THREE.Color(0, 0, 0));
    const softTexture = (() => { let t = null; return () => {
      if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.22, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }; })();
    const halo = (color, size, fog = true) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog })); h.scale.setScalar(size); return h; };
    const solid = (color, rough = .6, metal = 0, glow = null) => { const m = new THREE.MeshStandardNodeMaterial({ color, roughness: rough, metalness: metal }); m.emissiveNode = glow ? vec3(...glow) : vec3(new THREE.Color(color).r, new THREE.Color(color).g, new THREE.Color(color).b).mul(FILL); return m; };
    const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
    // One mesh for each material of a thing, however many pieces it is made of.
    function whole(g) {
      const by = new Map(), out = new THREE.Group(), n = new THREE.Matrix3(), v = new THREE.Vector3(); g.updateMatrixWorld(true);
      g.traverse(o => {
        if (!o.isMesh) return; let q = by.get(o.material); if (!q) by.set(o.material, q = { p: [], n: [], i: [] }); const a = o.geometry.attributes, ix = o.geometry.index, base = q.p.length / 3; n.getNormalMatrix(o.matrixWorld);
        for (let k = 0; k < a.position.count; k++) { v.fromBufferAttribute(a.position, k).applyMatrix4(o.matrixWorld); q.p.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, k).applyMatrix3(n).normalize(); q.n.push(v.x, v.y, v.z); }
        for (let k = 0; k < (ix ? ix.count : a.position.count); k++) q.i.push(base + (ix ? ix.getX(k) : k)); o.geometry.dispose();
      });
      for (const [m, q] of by) { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); b.setIndex(q.i); out.add(new THREE.Mesh(b, m)); }
      return out;
    }
    const props = new THREE.Group(); props.name = 'city-story'; group.add(props);
    let things = null;
    function thingsOnce() {
      if (things) return things;
      const brass = solid(0x9a7a3a, .35, .5), paper = solid(0xd8cfae, .9), wax = solid(0xa03018, .7), ceramic = solid(0xa39b88, .4);
      // A cartridge fuse as long as a hand: glazed china between two brass caps, a red band.
      const fuse = () => { const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.rotation.z = Math.PI / 2; const cap = new THREE.CylinderGeometry(.062, .062, .07, 14);
        body.add(mesh(new THREE.CylinderGeometry(.05, .05, .24, 14), ceramic), mesh(cap, brass, 0, .14), mesh(cap, brass, 0, -.14), mesh(new THREE.CylinderGeometry(.052, .052, .03, 14), wax), mesh(new THREE.BoxGeometry(.03, .12, .012), brass, 0, .22), mesh(new THREE.BoxGeometry(.03, .12, .012), brass, 0, -.22)); return g; };
      const key = new THREE.Group(); { const ring = mesh(new THREE.TorusGeometry(.03, .007, 8, 18), brass, 0, .05); key.add(ring, mesh(new THREE.CylinderGeometry(.007, .007, .09, 8), brass, 0, -.02), mesh(new THREE.BoxGeometry(.026, .022, .006), brass, .014, -.05), mesh(new THREE.BoxGeometry(.05, .07, .004), solid(0x7a2a1c, .8), -.03, .02)); key.scale.setScalar(1.5); }
      const chart = new THREE.Group(); chart.add(mesh(new THREE.BoxGeometry(.4, .006, .28), paper), mesh(new THREE.BoxGeometry(.006, .012, .28), solid(0x8c846a, .9)), mesh(new THREE.BoxGeometry(.11, .008, .09), solid(0x6a2a1e, .9), .1, .002, .04));
      const flare = () => { const g = new THREE.Group(); const stick = mesh(new THREE.CylinderGeometry(.022, .022, .3, 10), wax, 0, .05); stick.rotation.z = 1.35; g.add(stick); return g; };
      const make = (piece, color, size) => { const o = new THREE.Group(), h = halo(color, size), g = whole(piece); o.add(g, h); o.visible = false; props.add(o); return { o, g, h, size, x: 0, z: 0 }; };
      things = { map: make(chart, 0xfff0c0, .5), key: make(key, 0xffd060, .4), fuses: [0, 1, 2, 3].map(() => make(fuse(), 0xffc860, .6)), flares: [0, 1, 2].map(() => make(flare(), 0xff3018, .5)) };
      things.breaker = halo(0xff3020, .5); props.add(things.breaker);
      // The mast's lamp far up, and the pad's ring that wakes when the mast calls.
      things.mast = halo(0xff2010, 5, false); props.add(things.mast);
      things.ring = Array.from({ length: 8 }, () => { const h = halo(0xff2a1a, .5); props.add(h); return h; });
      return things;
    }
    function lay() {                                 // where this run's story puts them
      const T = thingsOnce(), at = (t, s, y) => { t.x = s.x; t.z = s.z; t.o.position.set(s.x, y ?? (s.y || .9), s.z); t.g.rotation.y = s.yaw || 0; };
      at(T.map, S.map); at(T.key, S.key); S.fuses.forEach((f, i) => at(T.fuses[i], f)); T.breaker.position.set(S.breaker.x + Math.sin(S.breaker.yaw) * .3, S.breaker.y + .72, S.breaker.z + Math.cos(S.breaker.yaw) * .3); S.flares.forEach((f, i) => at(T.flares[i], f, (f.y || 0) + .05));
      T.mast.position.set(S.mast.x, S.mast.top, S.mast.z); LEVER.at = st.breaker ? LEVER.down : 0;
      T.ring.forEach((h, i) => { const a = i / 8 * TAU; h.position.set(S.pad.x + Math.sin(a) * PAD_R, .12, S.pad.z + Math.cos(a) * PAD_R); });
    }
    // Two lights for all the story lights itself (always there: one more or less would build every lit surface anew): the flares,
    // or the fuse one stands before; and the helicopter's searchlight.
    const POUR = { y: 9, glow: 18 };
    const ember = env.physical(new THREE.PointLight(0xff3a18, 0, 26), 8, 1.4); group.add(ember);
    const beam = env.physical(new THREE.SpotLight(0xdfe9ff, 0, 150, .17, .55), 1600, 1.6); group.add(beam, beam.target);
    const coneLevel = uniform(0), coneMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    coneMat.colorNode = vec3(.62, .76, 1); coneMat.opacityNode = pow(uv().y, 1.7).mul(.16).mul(coneLevel).mul(dot(normalView, positionViewDirection).abs().pow(2)).mul(sin(uv().y.mul(9).sub(time.mul(1.3))).mul(.1).add(.9));
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.14, 1, 1, 28, 1, true).translate(0, -.5, 0), coneMat); cone.renderOrder = 3; cone.frustumCulled = false; group.add(cone);
    const mirrored = () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, soft: .02 }), FIRES = [mirrored(), mirrored(), mirrored()], RED = mirrored(), LIGHT = mirrored(), wet = (o, x, y, z, r, g, b) => { o.x = x; o.y = y; o.z = z; o.r = r; o.g = g; o.b = b; return o; };
    function storyStep(dt, me, eye) {
      if (!things) return; const T = things, under = isUnder(eye.z); let glowX = 0, glowZ = 0, glowY = .5, glow = 0, warm = false;
      const show = (t, on, spin) => { const d2 = (t.x - eye.x) ** 2 + (t.z - eye.z) ** 2, v = on && d2 < 4900 && isUnder(t.z) === under; if (t.o.visible !== v) t.o.visible = v; if (!v) return false; if (spin) t.g.rotation.y += dt * spin; t.h.material.opacity = .38 + .2 * Math.sin(vis * 2.6 + t.x); return d2 < 30; };
      const near = t => { if (!glow) { glowX = t.x; glowZ = t.z; glowY = t.o.position.y + .3; glow = .1; warm = true; } };
      if (show(T.map, !st.map)) near(T.map); if (show(T.key, !st.key, .9)) near(T.key);
      for (let i = 0; i < 4; i++) if (show(T.fuses[i], !st.fuses[i], .7)) near(T.fuses[i]);
      // (the lever goes over in a quarter of a second, and its lamp from red to green)
      LEVER.at += ((st.breaker ? LEVER.down : 0) - LEVER.at) * Math.min(1, dt * 9); T.breaker.visible = !under && (S.breaker.x - eye.x) ** 2 + (S.breaker.z - eye.z) ** 2 < 4900;
      if (T.breaker.visible) { T.breaker.material.color.setHex(st.breaker ? 0x40ff70 : 0xff3020); T.breaker.material.opacity = st.breaker ? .8 : .45 + .4 * Math.sin(vis * 4); }
      let burning = 0;
      for (let i = 0; i < 3; i++) {
        const t = T.flares[i], lit = !!st.flares[i] && st.stage !== 'search'; show(t, st.stage === 'evac' || st.stage === 'gone');
        if (lit) { burning++; glowX = (burning === 1 ? 0 : glowX) + t.x; glowZ = (burning === 1 ? 0 : glowZ) + t.z; t.h.scale.setScalar(1.5 + Math.random() * .7); t.h.material.opacity = 1; } else t.h.scale.setScalar(t.size * (1 + .3 * Math.sin(vis * 5 + i)));
      }
      if (burning) { glowX /= burning; glowZ /= burning; glowY = .7; glow = (.35 + burning * .28) * (.8 + Math.random() * .4); warm = false; }
      const beat = st.stage === 'search' ? (Math.sin(vis * 2.2) > .6 ? 1 : .06) : .7 + .3 * Math.sin(vis * 9);
      // (as long as the mast calls, its red comes down over the whole square: one sees there who comes, from every side)
      if (!glow && st.stage === 'call') { glowX = S.mast.x; glowZ = S.mast.z; glowY = POUR.y; glow = POUR.glow * Math.min(1, st.hold / 3) * (.55 + .45 * beat); warm = false; }
      ember.color.setHex(warm ? 0xffb050 : 0xff3414); ember.position.set(glowX, glowY, glowZ); env.setLight(ember, glow);
      T.mast.visible = !under; T.mast.material.opacity = beat;
      // What is no lamp of the town's lies in the wet as they do: the flares, the mast's lamp, the light the helicopter carries.
      if (guests) {
        guests.length = 0; if (!under) {
          for (let i = 0; i < 3; i++) if (st.flares[i] && st.stage !== 'search') guests.push(wet(FIRES[i], T.flares[i].x, .32, T.flares[i].z, 12 * T.flares[i].h.scale.x, 1.6, .5));
          guests.push(wet(RED, S.mast.x, S.mast.top, S.mast.z, 26 * beat, 1.1, .4)); if (heli.visible) guests.push(wet(LIGHT, lampAt.x, Math.max(.6, lampAt.y), lampAt.z, 22, 26, 34));
        }
      }
      const ring = !under && st.stage !== 'search'; for (let i = 0; i < T.ring.length; i++) { const h = T.ring[i]; h.visible = ring; if (ring) h.material.opacity = st.stage === 'evac' ? .35 + .5 * Math.max(0, Math.sin(vis * 5 - i * .785)) : .25; }
      void me;
    }

    /* ---------- the helicopter ---------- */
    // The scout that flies on the plain (models/vehicles), a copy of our own: down through the hole over the market on its own light,
    // and up again with whoever is aboard.
    const heli = new THREE.Group(); heli.name = 'city-helicopter'; heli.visible = false; group.add(heli);
    let rotor = null, tail = null, rotorT = 0; const lampAt = new THREE.Vector3(), aim = new THREE.Vector3(), _hole = new THREE.Vector3(), HIGH = 120;
    function dropHeli() {
      heli.traverse(o => { if (!o.isMesh) return; const m = o.material; o.geometry.dispose(); m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); });
      heli.clear(); rotor = tail = null;
    }
    async function loadHeli() {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
      const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
      const url = new URL('models/vehicles/scout.glb', SCRIPT || location.href).href, scene3 = (await loader.loadAsync(self.HollowStamp ? self.HollowStamp(url, QUERY) : url)).scene;
      scene3.traverse(o => { if (!o.isMesh) return; const m = o.material; o.frustumCulled = false; if (m.transparent) return; const n = new THREE.MeshStandardNodeMaterial({ map: m.map || null, normalMap: m.normalMap || null, color: m.color.getHex() ? m.color : new THREE.Color(.05, .07, .08), roughness: .55, metalness: .1, side: m.side }); n.emissiveNode = (m.map ? texture(m.map).rgb : vec3(.05, .07, .08)).mul(FILL).mul(.7); o.material = n; });
      const blades = scene3.children.filter(c => /^rotor/.test(c.name));
      if (blades.length) { const hub = new THREE.Group(); hub.position.copy(blades[0].position); for (const b of blades) { b.position.sub(hub.position); hub.add(b); } scene3.add(hub); rotor = hub; }
      tail = scene3.children.find(c => c.name === 'tail') || null; heli.add(scene3);
      for (const [x, y, z, color] of [[0, .55, -2.2, 0xe8f0ff], [0, 2.4, 4.2, 0xff3020], [-1, .9, 0, 0x40ff70]]) { const h = halo(color, color === 0xe8f0ff ? 2.4 : .8, false); h.position.set(x, y, z); heli.add(h); }
    }
    // Where it hangs: high over the hole until three flares burn, down in LAND seconds, up with the ride.
    function fly(dt, eye) {
      const on = !!st && (st.stage === 'evac' || st.stage === 'gone' && st.goneT < RIDE + 3); if (heli.visible !== (on && !isUnder(eye.z))) heli.visible = on && !isUnder(eye.z);
      // The hole over the market widens for it. While the roll is called, while it looks for the pad and at the very end, the lamps
      // of the town overhead go out too, in one wave from the north.
      const sky = scenery.sky; if (sky) { sky.gap = on ? 1 : 0; sky.blackout = st && (st.roll.open > 0 || st.stage === 'evac' && !st.settled || st.stage === 'gone' && (st.goneT > RIDE - 4 || !st.aboard.length)) ? 1 : 0; }
      if (!on) { env.setLight(beam, 0); coneLevel.value = 0; return; }
      const gone = st.stage === 'gone', came = clamp01((EVAC - st.evacLeft) / 7), k = st.landT / LAND, down = ease(k); let y, sway = 1 - down;
      if (gone) { const t = Math.max(0, st.goneT - .8); y = Math.min(HIGH * 2.4, .04 * t * t * t + t * t * .9); sway = Math.min(1, t * .3); } else y = HIGH + (1 - ease(came)) * 330 - (HIGH - .02) * down;
      // Its way is the line from the pad to the hole, where the moon looks in.
      if (sky && sky.hole) sky.hole(_hole); else _hole.set(S.pad.x, 700, S.pad.z); const lean = Math.max(0, y - 26) / Math.max(200, _hole.y - 26), offX = (_hole.x - S.pad.x) * lean, offZ = (_hole.z - S.pad.z) * lean;
      const a = vis * .45; heli.position.set(S.pad.x + offX + Math.cos(a) * 9 * sway * (k > 0 || gone ? .35 : 1), y, S.pad.z + offZ + Math.sin(a) * 9 * sway * (k > 0 || gone ? .35 : 1));
      heli.rotation.set(Math.sin(vis * .8) * .05 * sway - (gone ? .06 * Math.min(1, st.goneT * .3) : 0), S.pad.yaw + (gone ? st.goneT * .05 : a * sway * .3), Math.cos(vis * .63) * .05 * sway);
      if (rotor) rotor.rotation.y += dt * 27; if (tail) tail.rotation.x += dt * 44;
      // It looks for the pad with its lamp, from flare to flare once they burn.
      lampAt.set(0, .5, -2.1).applyEuler(heli.rotation).add(heli.position); const n = count(st.flares), look = n ? S.flares[Math.floor(vis * .7) % S.flares.length] : null, w = 1 - down;
      aim.x += ((look && st.flares[look.id] ? look.x : S.pad.x + Math.sin(vis * .5) * 34 * w) - aim.x) * Math.min(1, dt * 1.6); aim.z += ((look && st.flares[look.id] ? look.z : S.pad.z + Math.cos(vis * .37) * 30 * w) - aim.z) * Math.min(1, dt * 1.6); aim.y = 0;
      beam.position.copy(lampAt); beam.target.position.copy(aim); beam.target.updateMatrixWorld(); const far = lampAt.distanceTo(aim); env.setLight(beam, far < 4 ? .02 : Math.min(1, far * far / 9000 + .05));
      cone.position.copy(lampAt); cone.scale.set(far * .172, far, far * .172); cone.quaternion.setFromUnitVectors(UP, _v.copy(lampAt).sub(aim).normalize()); coneLevel.value = Math.min(1, far / 26);
      if (!sound && (rotorT -= dt) <= 0) { rotorT = .085; const [v] = place(heli.position.x, heli.position.z, 420); whoosh(170, .12, .11 * v * (1 - Math.min(.75, y / 220)), 0, 1.3, 105); }
      // Its wind over the square: whatever stands near feels it.
      if (y < 14 && gap3(eye) < 26 && env.shake && frameN % 20 === 0) env.shake(.05);
    }
    const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), gap3 = eye => Math.hypot(eye.x - S.pad.x, eye.z - S.pad.z);
    // The ride: beside it past the roofs, the square and the streets turning below; then it leaves the eye behind and climbs into the
    // hole, small before the moon, while the lamps of the town overhead go out.
    const shot = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), weight: 0, bars: 0, still: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() } }, _m = new THREE.Matrix4(), _to = new THREE.Vector3();
    const me = () => env.myId ? env.myId() : 'me', riding = () => !!st && carries(st, me());
    function camera() {
      if (!riding()) { shot.weight = 0; return null; }
      const t = st.goneT, a = .7 + t * .085, r = 9 + ease(t / 9) * 26, h = heli.position; shot.weight = ease(t / .9); shot.bars = shot.weight;
      const rise = 2.2 + 86 * ease((t - 1) / 7.5);
      shot.position.set(S.pad.x + Math.sin(a) * r, rise, S.pad.z + Math.cos(a) * r);
      // First the machine, then what lies under it, then up after it.
      const low = ease((t - 3) / 2.6), out = ease((t - 7.4) / 2.2);
      _to.set(h.x + (S.pad.x - h.x) * low, h.y + 1 + (-h.y - 1) * low * .92, h.z + (S.pad.z - 26 - h.z) * low); _to.lerp(h, out);
      shot.quaternion.setFromRotationMatrix(_m.lookAt(shot.position, _to, UP));
      // For whoever has camera motion off: one view from the edge of the square, the machine rising through it.
      shot.still.position.set(S.pad.x + 8.4, 2.2, S.pad.z + 9.9); shot.still.quaternion.setFromRotationMatrix(_m.lookAt(shot.still.position, _to.set(S.pad.x, 6, S.pad.z), UP)); return shot;
    }

    /* ---------- sound: synthesized, nothing to load ---------- */
    function tone(type, f0, f1, dur, peak, delay = 0, pan = 0) {
      const a = env.audio(); if (!a || peak < .0008) return; const { ac, out } = a, t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + Math.min(.05, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out); o.start(t); o.stop(t + dur + .05);
    }
    function whoosh(freq, dur, peak, delay = 0, q = 1, to = freq, pan = 0) {
      const a = env.audio(); if (!a || !a.noise || peak < .0008) return; const { ac, out, noise } = a, t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + dur * .2); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      s.connect(f); f.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out); s.start(t, Math.random()); s.stop(t + dur + .05);
    }
    // How loud and from which side something at (x, z) is heard: [0..1, -1..1].
    const heardAt = [0, 0];
    function place(x, z, range) {
      const m = env.local(), dx = x - m.x, dz = z - m.z, d = Math.sqrt(dx * dx + dz * dz), v = isUnder(z) !== isUnder(m.z) ? 0 : Math.max(0, 1 - d / range);
      heardAt[0] = v * v; heardAt[1] = d < .1 ? 0 : Math.max(-1, Math.min(1, (dx * Math.cos(m.yaw) - dz * Math.sin(m.yaw)) / d)); return heardAt;
    }
    // The town's own sounds (town/sound.js) where it has them, else one made here. cry(name, x, z) -> whether it was played.
    const cry = (name, x, z, more) => { if (!sound || !sound.play) return false; try { return sound.play(name, x, more && more.y, z, more) !== false; } catch (error) { console.warn('[The Hollow] city: sound', name, error); sound = null; return false; } };
    function siren(seconds) { if (cry('siren', undefined, undefined, { seconds })) return; for (let i = 0; i < 5; i++) { tone('sawtooth', 420, 820, 1.6, .05, i * 3.2); tone('sawtooth', 820, 420, 1.6, .05, i * 3.2 + 1.6); tone('sine', 210, 410, 1.6, .05, i * 3.2); } }
    function radio() { if (cry('radio', S.mast.x, S.mast.z)) return; for (let i = 0; i < 6; i++) { whoosh(1800, .4, .05, i * .5, 3); tone('square', 880, 880, .12, .03, i * .5 + .2); } }
    function pop(x, z) { if (cry('pop', x, z)) return; const [v, p] = place(x, z, 45); tone('square', 2400, 300, .08, .12 * v, 0, p); whoosh(4000, .3, .08 * v, 0, 2, 900, p); }
    function creak(x, z, shut) { if (cry(shut ? 'doorShut' : 'doorOpen', x, z)) return; const [v, p] = place(x, z, 25); tone('sawtooth', shut ? 160 : 220, shut ? 90 : 340, .45, .03 * v, 0, p); if (shut) { tone('square', 90, 50, .18, .08 * v, .3, p); whoosh(300, .25, .08 * v, .3, 1, 120, p); } }
    function crash(x, z) { if (cry('doorBreak', x, z)) return; const [v, p] = place(x, z, 60); tone('square', 120, 40, .5, .14 * (.1 + v), 0, p); whoosh(900, .8, .16 * (.1 + v), 0, .8, 200, p); for (let i = 0; i < 5; i++) whoosh(rand(1500, 3000), .08, .06 * v, rand(0, .3), 4, 800, p); }
    function bang(x, z) { if (cry('doorBang', x, z)) return; const [v, p] = place(x, z, 45); tone('square', 100, 55, .25, .14 * v, 0, p); whoosh(500, .3, .11 * v, 0, 1, 150, p); }
    function knock(x, z) { if (cry('knock', x, z)) return; const [v, p] = place(x, z, 34); for (let i = 0; i < 3; i++) { tone('sine', 190, 120, .09, .2 * v, i * .34, p); whoosh(700, .06, .1 * v, i * .34, 2, 300, p); } }
    function clank(x, z, what = 'pick') { if (cry(what, x, z)) return; const [v, p] = place(x, z, 30); tone('triangle', 1200, 900, .2, .05 * (.3 + v), 0, p); }
    function hiss(x, z) { if (cry('flare', x, z)) return; const [v, p] = place(x, z, 50); whoosh(3200, 2.6, .12 * v, 0, .8, 2100, p); }
    function lid(x, z) { if (cry('hatch', x, z)) return; tone('triangle', 420, 160, .5, .07); whoosh(260, .9, .1, .1, 1, 90); }
    function shriek(x, z) { if (cry('reveal', x, z)) return; const [v, p] = place(x, z, 60); for (const f of [700, 1050, 1320]) tone('sawtooth', f, f * .5, 1.1, .05 * (.3 + v), 0, p); whoosh(2400, 1.2, .1 * (.3 + v), 0, 3, 600, p); }
    function tread(x, z) { if (cry('tread', x, z)) return; const [v, p] = place(x, z, 70); tone('sine', 62, 30, .34, .3 * v, 0, p); whoosh(140, .3, .16 * v, 0, 1, 60, p); }
    // The lever and what it wakes (at the breaker), or everything running down.
    function breakers(on) { if (on ? cry('power', S.breaker.x, S.breaker.z) : cry('blackout')) return; for (let i = 0; i < 5; i++) { tone('square', 70, 45, .2, .12, i * .42); whoosh(900 - i * 90, .3, .07, i * .42, 1, 200); } tone('sawtooth', 48, 50, 4, .03, .4); }
    // The quarter that folded first settles a little further. The whole town hears it.
    function groan(k = 1) {
      if (!cry('groan', P.SPOTS.firstFold.x, P.SPOTS.firstFold.z, { power: k })) { tone('sawtooth', 44, 23, 6.5, .09 * k); tone('sine', 31, 19, 8, .22 * k); tone('sawtooth', 67, 38, 5, .035 * k, .7); whoosh(210, 7, .1 * k, 0, 4, 55); for (let i = 0; i < 6; i++) whoosh(rand(300, 900), .5, .05 * k, rand(1, 6), 3, 120, rand(-.7, .7)); }
      later(.4, () => env.shake(.45 * k)); later(2.2, () => env.shake(.3 * k));
    }

    /* ---------- the creatures ---------- */
    const HC = typeof self !== 'undefined' && self.HollowCreatures, CR = HC ? HC.create(THREE) : null;
    const CAI = typeof self !== 'undefined' && self.HollowCreatureAI && self.HollowCreatureAI.createDread ? self.HollowCreatureAI : null, dread = CAI ? CAI.createDread(THREE) : null;
    const creepy = () => !env.creepy || !!env.creepy();
    const EYES = { lurker: { at: [.06, 0, .08], size: .06, color: 0xe6eed8 }, grinner: { at: [.05, 0, .08], size: .06, color: 0xffd080 }, hound: { at: [.05, 0, .12], size: .05, color: 0xc4f0dc }, brute: { at: [.12, 0, .16], size: .1, color: 0xff6040 }, mimic: { at: [.05, 0, .08], size: .04, color: 0xffffff } };
    // Their painted skins, a little darker than day, wet, with the moon's thin rim round them: out here the lamps do the rest.
    const LOOK = { lurker: { tint: [.62, .6, .6], rough: .5 }, grinner: { tint: [.62, .58, .56], rough: .55 }, hound: { tint: [.52, .56, .58], rough: .42 }, brute: { tint: [.54, .55, .58], rough: .65 } };
    const rigs = new Map(), skins = new Map();
    function skin(src, type) {
      const id = src.uuid + type; let m = skins.get(id); if (m) return m; const L = LOOK[type], t = new THREE.Color().setRGB(...L.tint, THREE.SRGBColorSpace);
      m = new THREE.MeshStandardNodeMaterial({ map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null, aoMap: src.aoMap || null, color: t, roughness: L.rough, metalness: 0, side: src.side, transparent: !!src.transparent, opacity: src.opacity, depthWrite: !src.transparent, alphaTest: src.alphaTest || 0 });
      if (src.normalMap) m.normalScale.copy(src.normalScale);
      const own = (src.map ? texture(src.map).rgb : vec3(1, 1, 1)).mul(vec3(t.r, t.g, t.b)), edge = pow(float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)), 2.8);
      m.emissiveNode = own.mul(FILL).add(vec3(.3, .4, .52).mul(edge).mul(.5)); skins.set(id, m); return m;
    }
    let loading = null, loaded = false;
    function load() {
      if (loading) return loading;
      stage();
      loading = (async () => {
        const failed = what => error => console.warn('[The Hollow] city:', what, 'skipped:', error);
        let gate = Promise.resolve(); const quiet = () => new Promise(done => typeof requestIdleCallback === 'function' ? requestIdleCallback(done, { timeout: 250 }) : setTimeout(done, 16)), turn = () => (gate = gate.then(quiet));   // (the work on one file at a time, in quiet moments)
        await Promise.all([...parts.map((p, i) => Promise.resolve(p.load?.()).catch(failed(i ? P.scenery[i - 1] : 'shapes'))), Promise.resolve(sound?.load?.()).catch(failed('sound')), loadHeli().catch(failed('helicopter')),
          ...(CR ? KIND_IDS.filter(k => KINDS[k].model) : []).map(async k => { const name = KINDS[k].model; try { const rig = await CR.load(name, quality() === 'low' ? 'low' : 'high'); await turn(); rigs.set(name, rig); } catch (error) { failed(name)(error); } })]);
        thingsOnce(); if (S) lay();
        if (plain && world) await plain.prepare(entry().x, entry().z).catch(failed('blocks'));
        for (const e of bodies) dress(e); loaded = true;
      })().catch(error => { console.warn('[The Hollow] city unavailable:', error); loaded = true; loading = null; });
      return loading;
    }
    function dressed(type) { const b = CR.body(rigs.get(KINDS[type].model)); for (const m of [...b.near, ...b.far]) m.material = skin(m.material, type); return b; }
    // Bodies are made ahead, behind the curtain (prewarm), and go back into their pool: none is cloned in a fight.
    const pools = new Map(KIND_IDS.map(k => [k, []]));
    function dress(e) {
      const K = KINDS[e.type]; if (e.type === 'mimic') { if (!e.body && env.mimicBody) e.body = env.mimicBody(e.name); return; }
      const rig = rigs.get(K.model), head = e.g.userData.head; if (!rig || e.cr) return;
      const b = pools.get(e.type).pop() || dressed(e.type); e.inner.add(b.model); e.inner.scale.setScalar(K.size / rig.src);
      b.mixer.stopAllAction(); Object.assign(e, { cr: b, rig, mixer: b.mixer, actions: b.actions, headBone: b.headBone, current: null }); CR.cull(b, true); CR.anchor(b, e.g, head, EYES[e.type].at);
      if (b.info.eyes === null) e.glint = null;
      play(e, e.state === 'rise' && b.actions.rise ? 'rise' : 'walk', e.state === 'rise'); e.mixer.update(e.state === 'rise' ? 0 : rand(0, 2));
    }
    function play(e, name, once) {
      const a = e.actions[name]; if (!a || e.current === name) return; const prev = e.current && e.actions[e.current];
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play(); if (prev) a.crossFadeFrom(prev, .25, false); e.current = name;
    }
    function spawn(type, x, z, id, state = 'rise', name = '') {
      const K = KINDS[type], g = new THREE.Group(), inner = new THREE.Group(), head = new THREE.Object3D(); g.add(inner, head); live.add(g); head.position.set(0, K.head, .15 * K.size / 2); g.userData.head = head; g.userData.headHeight = K.head;
      const e = { id: id || nextId++, kind: K.kind, voiceKind: K.kind, type, city: true, boss: !!K.boss, g, inner, name, stats: { name: K.name, damage: K.damage, head: K.head, radius: K.radius, height: K.height }, deathLine: K.death,
        pos: new THREE.Vector3(x, 0, z), yaw: rand(0, 6.3), hp: K.boss ? his().hp : K.hp * T.health, max: K.boss ? his().hp : K.hp * T.health, state, t: 0, goal: { x, z, on: false }, wander: { x, z, t: 0 }, lost: 99, prey: null, preyD: 0, hush: null,
        attackN: 0, seenAttack: 0, struck: 0, cool: 1, voiceT: rand(2, 6), tx: x, tz: z, tyaw: 0, hitAt: -9, dead: false, deadT: 0, mixer: null, actions: {}, current: null, cr: null, rig: null, stuck: 0, bashT: 0, bashDoor: null, via: null, viaT: 0, stare: 0, trail: null, creep: null, wait: null, post: null, march: false, alone: 0 };
      if (e.boss) { e.stats.damage = his().damage; Object.assign(e, { falls: 0, calls: 0, met: false, halved: false, callT: 0, howled: false, bar: { x: 0, z: 0, on: false, t: 0, n: 0, lamp: null }, shown: '' }); }
      dress(e); bodies.push(e); if (state === 'rise' && type !== 'mimic') env.voice(K.kind, 'wake', x, K.head, z, .7, type); return e;
    }
    function removeBody(e) {
      live.remove(e.g); if (e.body && env.releaseMimic) env.releaseMimic(e.body); e.body = null;
      if (e.cr) { const h = e.g.userData.head; if (h.parent !== e.g) e.g.add(h); e.cr.mixer.stopAllAction(); e.cr.model.removeFromParent(); pools.get(e.type).push(e.cr); e.cr = e.mixer = null; }
    }
    function clearEnemies() { for (const e of bodies) removeBody(e); bodies.length = 0; }
    const aliveN = () => { let n = 0; for (const e of bodies) if (e.state !== 'dead') n++; return n; }, low = () => quality() === 'low', cap = () => D.crowd(T, (low() ? 6 : 8) + Math.min(2, players - 1), low(), players);
    // Something comes out of the dark near a survivor, never in their sight: out of a doorway, a drain, an alley (the world's
    // `graves`), or where there is room. way: from that side (radians), if there is room on it.
    const _p = { x: 0, z: 0 };
    function emerge(type, targets, from = 24, to = 44, at = null, way = null) {
      const t = at || (targets.length ? targets[Math.random() * targets.length | 0] : null); if (!t || aliveN() >= cap() && !KINDS[type].boss) return null;
      for (let i = 0; i < 14; i++) {
        const a = way === null ? rand(0, TAU) : way + rand(-1, 1) * (.3 + i * .09), d = rand(from, to), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (isUnder(z) !== isUnder(t.z)) continue;
        const g = world.grave(x, z, 10); _p.x = g ? g[0] : x; _p.z = g ? g[1] : z; if (!world.clear(_p.x, _p.z, .5) || !g && lampOver(world, x, z)) continue;
        let seen = false; for (const q of targets) { const far = gap(q, _p); if (far < from * .75 || far < 60 && nav.sees(q, _p)) { seen = true; break; } }
        if (!seen) return spawn(type, _p.x, _p.z, 0, type === 'mimic' ? 'roam' : 'rise');
      }
      return null;
    }
    // So many together round one of the survivors, from as many sides as the level has; they know where to. kind: (i) -> which.
    function band(n, kind, targets, from, to) {
      const t = targets[Math.random() * targets.length | 0]; if (!t) return 0; let came = 0;
      const ways = D.sides(T, n, rand(0, TAU)); for (let i = 0; i < n; i++) { const e = emerge(kind(i), targets, from, to, t, ways[i]); if (e) { came++; sic(e, t); } } return came;
    }
    const sic = (e, t) => { e.goal.x = t.x; e.goal.z = t.z; e.goal.on = true; e.lost = 0; e.then = 'hunt'; };
    // Drive and wait: down the street ahead of a survivor a Lurker takes its stand, and behind them a Grinner comes running.
    const _end = { x: 0, z: 0 };
    function drive(targets) {
      const t = targets[Math.random() * targets.length | 0]; if (!t || isUnder(t.z)) return false; const w = went.get(t.id), go = w && Math.hypot(w.mx, w.mz) > .004 ? Math.atan2(w.mz, w.mx) : Math.atan2(-Math.cos(t.yaw || 0), -Math.sin(t.yaw || 0)); let found = false;
      for (let i = 0; !found && i < 7; i++) for (let d = AMBUSH.far[1]; !found && d >= AMBUSH.far[0]; d -= 3) { const a = go + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .3; _end.x = t.x + Math.cos(a) * d; _end.z = t.z + Math.sin(a) * d; found = nav.open(_end.x, _end.z) && !lampOver(world, _end.x, _end.z) && nav.sees(t, _end); }
      if (!found) return false; const x = _end.x, z = _end.z, l = emerge('lurker', targets, 14, 30, _end); if (!l) return false; l.post = { x, z, t: 0, there: false };
      const g = emerge('grinner', targets, 26, 42, t, go + Math.PI); if (g) sic(g, t); return true;
    }
    // The one that waits: along the houses to its place, there upright and still, its face to whoever is being driven.
    function waitOn(e, dt, targets) {
      const p = e.post; let t = null, d = 1e9; for (const q of targets) if (!q.hidden && isUnder(q.z) === isUnder(e.pos.z)) { const v = gap(q, e.pos); if (v < d) { d = v; t = q; } } p.t += dt;
      if (!t || d < AMBUSH.near || p.t > (p.there ? AMBUSH.wait : 14)) { e.post = null; if (t) { sic(e, t); e.then = null; e.state = 'hunt'; env.voice(KINDS[e.type].kind, 'spot', e.pos.x, KINDS[e.type].head, e.pos.z, .9, e.type); } return; }
      if (!p.there) { if (gap(p, e.pos) > .8 && e.stuck < 1.2) { stride(e, p, KINDS[e.type].chase * .85, dt, false); return; } p.there = true; p.t = 0; if (!cry('strain', e.pos.x, e.pos.z, { gain: 2.4 })) env.voice(KINDS[e.type].kind, 'idle', e.pos.x, KINDS[e.type].head, e.pos.z, .9, e.type); }
      e.still = true; e.yaw = angle(e.yaw, Math.atan2(t.x - e.pos.x, t.z - e.pos.z), Math.min(1, dt * 6));
    }
    // A noise: whoever hunts here and hears it goes to see.
    function hear(x, z, r) { if (heard.length < 12) heard.push({ x, z, r }); }
    const isMarked = id => { for (const m of st.marked) if (m.id === String(id)) return true; return false; };
    const lookedAt = (e, list, dist) => { for (const t of list) if (!t.hidden && gap(t, e.pos) < dist && (!CAI || CAI.looking(t.x, t.z, t.yaw || 0, true, e.pos.x, e.pos.z)) && nav.sees(t, e.pos)) return true; return false; };
    const _way = { x: 0, z: 0, far: 0 };
    // One stride toward a goal, round the walls (direct: straight there). Returns the metres still to go; Infinity: shut in.
    function stride(e, goal, speed, dt, direct) {
      const K = KINDS[e.type]; if (direct) { _way.x = goal.x; _way.z = goal.z; _way.far = gap(goal, e.pos); } else nav.steer(e.pos, goal, .4, _way);
      const dx = _way.x - e.pos.x, dz = _way.z - e.pos.z, d = Math.sqrt(dx * dx + dz * dz); e.moving = d > .05; if (!e.moving) return _way.far;
      const k = Math.min(d, speed * dt * waded(e.pos.x, e.pos.z, .3)), ox = e.pos.x, oz = e.pos.z; e.pos.x += dx / d * k; e.pos.z += dz / d * k;
      for (const o of bodies) if (o !== e && o.state !== 'dead' && o.type !== 'mimic') { const ex = e.pos.x - o.pos.x, ez = e.pos.z - o.pos.z, dd = Math.sqrt(ex * ex + ez * ez), min = (KINDS[o.type].radius + K.radius) * .9; if (dd < min && dd > 1e-4) { e.pos.x += ex / dd * (min - dd) * .5; e.pos.z += ez / dd * (min - dd) * .5; } }
      world.resolve(e.pos, Math.min(.46, K.radius)); e.stuck = Math.hypot(e.pos.x - ox, e.pos.z - oz) < k * .25 ? e.stuck + dt : 0;
      e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8)); return _way.far;
    }
    // The shut door it should beat on to come to `goal`: the one before it, else one of the house the goal is in.
    function doorTo(e, goal) {
      let best = null, bd = 1e9; for (const d of doorsNear(world, goal.x, goal.z, 18)) {
        if (st.doors.get(d.id) || S.sealed.doors.includes(d.id) && !st.key) continue; const x = midX(d), z = midZ(d), a = (x - goal.x) ** 2 + (z - goal.z) ** 2, b = (x - e.pos.x) ** 2 + (z - e.pos.z) ** 2;
        if (a > 324 || b > 2500) continue; const v = Math.sqrt(a) + Math.sqrt(b) * .8; if (v < bd) { bd = v; best = d; }
      }
      return best;
    }
    const MIDDLE = P.line('z', 0);                   // of the High Street
    function think(e, dt, targets) {
      const K = KINDS[e.type]; e.t += dt; e.cool -= dt; e.voiceT -= dt; e.moving = false;
      if (e.state === 'dead') { e.deadT += dt; return; }
      if (e.state === 'down') { getUp(e, targets); return; }
      if (e.state === 'rise') { if (e.t > 1.5) { e.state = 'roam'; e.t = 0; } return; }
      e.still = false; if (e.type === 'mimic') return mimicThink(e, dt, targets);
      if (e.boss && calling(e, dt, targets)) return;
      // Down a hatch after somebody: it takes its time, and then it is there too.
      if (e.trail) { const h = e.trail; h.t -= dt; if (h.t > 0) { stride(e, h.from, K.chase * .8, dt, false); return; } e.trail = null; e.pos.x = h.to.x; e.pos.z = h.to.z; world.resolve(e.pos, K.radius); e.state = 'rise'; e.t = .3; e.goal.on = false; env.voice(K.kind, 'spot', e.pos.x, K.head, e.pos.z, .9, e.type); return; }
      // Whom it can see (looked for ten times a second); the marked it always knows.
      if ((frameN + e.id) % 6 === 0 || e.prey === null && (frameN + e.id) % 3 === 0) {
        e.prey = null; let bd = 1e9; for (const t of targets) {
          if (t.hidden || isUnder(t.z) !== isUnder(e.pos.z)) continue; const d = gap(t, e.pos), sight = e.march ? 15 : e.creep && (e.creep.bold || e.creep.siege) || e.post ? 6 : K.vision * T.senses;
          if (d < bd && (isMarked(t.id) || d < sight && (d < 2.2 || nav.sees(e.pos, t)))) { bd = d; e.prey = t.id; }
        }
      }
      let best = null, bd = 1e9; if (e.prey !== null) for (const t of targets) if (t.id === e.prey) { best = t; bd = gap(t, e.pos); }
      if (best) { e.goal.x = best.x; e.goal.z = best.z; e.goal.on = true; e.lost = 0; e.march = false; if (e.state === 'roam') { e.state = 'hunt'; e.creep = e.post = null; env.voice(K.kind, 'spot', e.pos.x, K.head, e.pos.z, .9, e.type); } }
      else {
        e.lost += dt;
        for (const n of heard) if (isUnder(n.z) === isUnder(e.pos.z) && gap(n, e.pos) < n.r * K.hearing * T.senses) { if (e.march || e.post || e.creep && e.creep.siege) continue; e.goal.x = n.x; e.goal.z = n.z; e.goal.on = true; if (e.state === 'roam') e.state = 'hunt'; e.lost = Math.min(e.lost, 2); }
        if (e.state === 'hunt' && (e.lost > 9 || e.goal.on && gap(e.goal, e.pos) < 1.2 && e.lost > 1)) { e.state = 'roam'; e.goal.on = false; }
      }
      if (e.state === 'attack') {
        const blows = e.boss ? his().blows : BLOWS; if (e.struck < blows.length - 1 && e.t >= blows[e.struck]) { e.struck++; e.attackN++; }
        if (e.t > blows[blows.length - 1]) { e.state = best ? 'hunt' : 'roam'; e.t = 0; }
      }
      if (best && bd < K.reach && (bd < 1 || nav.sees(e.pos, best, 1.2))) {
        e.yaw = angle(e.yaw, Math.atan2(best.x - e.pos.x, best.z - e.pos.z), Math.min(1, dt * 10));
        if (e.cool <= 0) { e.cool = e.boss ? his().cooldown : K.cooldown * T.react; e.struck = 0; e.state = 'attack'; e.t = 0; env.voice(K.kind, 'attack', e.pos.x, K.head, e.pos.z, .9, e.type); } return;
      }
      if (e.state === 'attack') return;
      // Caught in a survivor's eyes across the street: it stops dead and stares, then comes on in a lurch.
      if (CAI && e.state === 'hunt' && e.type !== 'hound' && best) {
        if ((frameN + e.id) % 5 === 0) e.watched = bd > 7 && lookedAt(e, targets, 30); e.caught = CAI.caughtStep(e.caught, !!e.watched, dt, e.boss ? his().stare : T.tricks > 2 ? .8 : CAI.CAUGHT.budget * T.react);
        if (e.caught.still) { e.still = true; e.yaw = angle(e.yaw, Math.atan2(best.x - e.pos.x, best.z - e.pos.z), Math.min(1, dt * 8)); return; }
      }
      if (e.voiceT <= 0) { e.voiceT = rand(4, 9); if (!e.creep) env.voice(K.kind, e.state === 'hunt' ? 'chase' : 'idle', e.pos.x, K.head, e.pos.z, .6, e.type); }
      if (e.creep && e.creep.siege) { if (e.state !== 'hunt') { creepOn(e, dt, targets); return; } letGo(e); } if (e.post && e.state === 'roam') { waitOn(e, dt, targets); return; }
      // At a shut door: it stands there and beats on it until it gives.
      if (e.state === 'bash') {
        const d = e.bashDoor; if (!d || st.doors.get(d.id)) { e.state = 'hunt'; e.t = 0; e.via = null; return; } const was = e.bashT; e.bashT += dt; e.yaw = angle(e.yaw, Math.atan2(midX(d) - e.pos.x, midZ(d) - e.pos.z), Math.min(1, dt * 8));
        if (Math.floor(e.bashT / .62) !== Math.floor(was / .62)) { e.attackN++; hear(d.x, d.z, NOISE.bash); }
        if (e.bashT > (e.boss ? 1.3 : 4.4 * T.react)) { setDoor(d.id, 2); present({ type: 'broken', id: d.id }, true); e.state = 'hunt'; e.t = 0; e.via = null; }
        else if (e.lost > 9) { e.state = 'roam'; e.via = null; } return;
      }
      if (e.march) {                                 // (down the middle, and only at the square over to the pad)
        const on = Math.abs(e.pos.z) > 17 && Math.abs(S.pad.z) < 40; if (on) { _p.z = e.pos.z - Math.sign(e.pos.z) * 7; _p.x = MIDDLE(_p.z); if (e.stuck > .4) { e.march = false; e.goal.x = S.mast.x; e.goal.z = S.mast.z; e.goal.on = true; e.state = 'hunt'; e.lost = 0; } }
        stride(e, on ? _p : S.pad, K.walk * 1.35, dt, false); if (gap(S.pad, e.pos) < 9) e.march = false; return; }
      if (e.creep) { creepOn(e, dt, targets); return; }
      if (e.state !== 'hunt' || !e.goal.on) { stroll(e, dt, targets); return; }
      if (e.boss && bar(e, best, bd, dt)) return;
      const speed = (e.boss ? his().chase : K.chase) * (e.caught && e.caught.lurch > 0 ? CAI.CAUGHT.speed : 1) * rush * (st.stage !== 'search' ? 1.06 : 1);
      e.viaT -= dt;
      if (e.via) {                                   // to the door that keeps it from its goal
        _p.x = midX(e.via); _p.z = midZ(e.via); const d = gap(_p, e.pos); if (st.doors.get(e.via.id) || e.viaT < -9) { e.via = null; return; }
        if (d < 1.15 || d < 2 && e.stuck > .3) { e.state = 'bash'; e.bashDoor = e.via; e.bashT = 0; e.stuck = 0; return; }
        const s = Math.sin(e.via.yaw), c = Math.cos(e.via.yaw), side = (e.pos.x - _p.x) * s + (e.pos.z - _p.z) * c > 0 ? .8 : -.8; _p.x += s * side; _p.z += c * side; stride(e, _p, speed, dt, false); return;
      }
      const far = stride(e, e.goal, speed, dt, false);
      if ((far === Infinity || e.stuck > .5) && e.viaT <= 0) { e.viaT = .8; e.via = doorTo(e, e.goal); if (e.via) e.viaT = 1; else if (e.stuck > 2) { e.stuck = 0; e.lost += 3; } }
    }
    // Nobody about: from one point in sight to the next, so that it costs no field.
    function stroll(e, dt, targets) {
      const K = KINDS[e.type], w = e.wander; w.t -= dt;
      if (w.t <= 0 || gap(w, e.pos) < 1 || e.stuck > .6) {
        e.stuck = 0; w.t = rand(4, 11); let t = null, td = 1e9; for (const q of targets) { const d = gap(q, e.pos); if (d < td) { td = d; t = q; } }
        for (let i = 0; i < 5; i++) {                // (it drifts toward the living without knowing it)
          const a = t && td > 22 && td < 200 ? Math.atan2(t.z - e.pos.z, t.x - e.pos.x) + rand(-1.3, 1.3) : rand(0, TAU), d = rand(6, 20); _p.x = e.pos.x + Math.cos(a) * d; _p.z = e.pos.z + Math.sin(a) * d;
          if (nav.open(_p.x, _p.z) && nav.sees(e.pos, _p, .7) && nav.sees(e.pos, _p, 1.6)) { w.x = _p.x; w.z = _p.z; break; }
        }
      }
      if (w.t > 1.2) stride(e, w, K.walk, dt, true);
    }
    // The Lurker on its way to a lamp, along the walls, still as long as anybody looks; then the house goes dark. The first of the
    // night (bold) lets itself be watched: it walks up to the lit front, looks in, the light in there flutters, and it reaches.
    function creepOn(e, dt, targets) {
      const K = KINDS.lurker, c = e.creep; c.t += dt; if (c.siege) { besiege(e, c, dt, targets); return; } if ((frameN + e.id) % 5 === 0 && !c.bold) c.seen = lookedAt(e, targets, 34); if (c.seen && !c.done) { e.still = true; c.stare += dt; if (c.stare > 3.2) { e.creep = null; e.state = 'hunt'; const t = targets[0]; if (t) { e.goal.x = t.x; e.goal.z = t.z; e.goal.on = true; e.lost = 0; } } return; }
      if (c.t > (c.bold ? 40 : 60) || world.strength(c.lamp) <= 0 && !c.done) { if (c.bold && !c.done) out(c.lamp); e.creep = null; return; }
      const near = c.bold ? gap(c.at, e.pos) < .7 || e.stuck > 1.5 && gap(c.at, e.pos) < 3 : within(c.lamp.house, e.pos.x, e.pos.z, 1.1) || gap(c.lamp, e.pos) < 2.4; if (!near && !c.done) { stride(e, c.bold ? c.at : c.lamp, K.walk * (c.bold ? 2.2 : 1.7), dt, false); return; }
      e.yaw = angle(e.yaw, Math.atan2(c.lamp.x - e.pos.x, c.lamp.z - e.pos.z), Math.min(1, dt * 6)); e.still = true; if (c.bold && !c.wait) cry('strain', e.pos.x, e.pos.z, { gain: 2.4 }); c.wait += dt; const long = c.bold ? 2.2 : 1.1;
      if (c.bold && c.beat < LURK.flick.length && c.wait > LURK.flick[c.beat]) { const v = c.beat++ % 2 ? 1 : .2; world.setLamp(c.lamp.id, v); note('l', c.lamp.id, v); present({ type: 'flutter', x: c.lamp.x, z: c.lamp.z }, true); }
      if (c.wait > long - .4 && !c.arm) { c.arm = true; e.attackN++; e.seenAttack = e.attackN; } if (c.wait > long && !c.done) { c.done = true; out(c.lamp); }
      if (c.wait > long + 1.5) { e.creep = null; e.wander.t = 0; }
    }
    // At the wall of a house somebody will not leave: it beats on it, the light in there flutters, and then that is out. It waits
    // as long as the roll is called, and lets go of the lamp when it is shot.
    function letGo(e) { const l = e.creep.lamp; e.creep = null; if (world.strength(l) > 0) { world.setLamp(l.id, 1); note('l', l.id, 1); } }
    function besiege(e, c, dt, targets) {
      const K = KINDS.lurker, l = c.lamp, there = gap(c.at, e.pos) < .9 || within(l.house, e.pos.x, e.pos.z, 1.1); if (c.t > 45 || world.strength(l) <= 0) { letGo(e); e.state = 'roam'; return; }
      if (e.state === 'roam' && !there) { stride(e, c.at, K.walk * 2.4, dt, false); if (e.stuck < 2) return; e.creep = null; return; }
      e.state = 'bash'; e.still = false; e.yaw = angle(e.yaw, Math.atan2(l.x - e.pos.x, l.z - e.pos.z), Math.min(1, dt * 6)); const was = c.wait; if (st.roll.open > 0) { e.still = true; return; } c.wait += dt;
      if (Math.floor(c.wait / .7) !== Math.floor(was / .7)) { e.attackN++; const v = c.beat++ % 2 ? 1 : .55; world.setLamp(l.id, v); note('l', l.id, v); present({ type: 'flutter', x: l.x, z: l.z }, true); }
      if (c.wait < SIEGE.beat) return; e.creep = null; out(l); e.state = 'hunt'; e.t = 0; let t = null; for (const q of targets) if (!t || gap(q, e.pos) < gap(t, e.pos)) t = q; if (t) { sic(e, t); e.then = null; }
    }
    const out = l => { const ev = snuff(world, l); note('l', l.id, 0); present(ev, true); };
    function sendLurker(l, first = false, siege = false) {
      let best = null, bd = 60; if (!first) for (const e of bodies) if (e.type === 'lurker' && e.state === 'roam' && !e.creep && !e.post) { const d = gap(e.pos, l); if (d < bd) { bd = d; best = e; } }
      if (!best) best = emerge('lurker', lastTargets, first ? 8 : 14, 30, l); if (best) best.creep = { lamp: l, at: sill(l), t: 0, wait: 0, stare: 0, seen: false, arm: false, done: false, bold: first, siege, beat: 0 }; else if (!siege) out(l);
    }
    // The Mimic: walks like one of you, stops in doorways and looks at you. Come close, or hold your eyes on it too long, and it
    // comes apart. Or it waits behind a door in a house with a light on, and knocks from inside.
    function mimicThink(e, dt, targets) {
      const K = KINDS.mimic; let near = null, nd = 1e9; for (const t of targets) { if (t.hidden || isUnder(t.z) !== isUnder(e.pos.z)) continue; const d = gap(t, e.pos); if (d < nd) { nd = d; near = t; } }
      if ((frameN + e.id) % 5 === 0) e.watched = !!near && nd < MIMIC.look && lookedAt(e, targets, MIMIC.look);
      e.stare = e.watched ? e.stare + dt : Math.max(0, e.stare - dt * .5); const open = !e.wait || st.doors.get(e.wait.door.id);
      // (Behind its door it stands with its back to whoever opens, and has the time to turn round.)
      if (e.wait && open && near && nd < MIMIC.look) e.wait.met += dt; const shy = e.wait && e.wait.met < MIMIC.turn;
      if (near && open && (nd < (shy ? 1.4 : MIMIC.reveal) && nav.sees(e.pos, near) || !shy && e.stare > MIMIC.stare) || e.hitAt > vis - 1) { reveal(e); return; }
      if (e.wait) {
        const w = e.wait; e.still = true; w.t -= dt; w.left -= dt; e.yaw = angle(e.yaw, near && w.met > .5 ? Math.atan2(near.x - e.pos.x, near.z - e.pos.z) : w.yaw, Math.min(1, dt * 3));
        if (!open && nd < 30 && w.t <= 0) { w.t = rand(2.6, 4.4); w.knocks++; e.attackN++; }
        // Whoever comes to the door finds that it opens.
        if (!open && nd < 5.5 && w.knocks > 1 && w.t < 2.4 || !open && w.left < 0) { setDoor(w.door.id, 1); present({ type: 'open', id: w.door.id }, true); }
        if (w.left < -14 || open && nd > 30) e.wait = null; return;
      }
      if (near && nd < 26) { if (nd <= 12) { e.yaw = angle(e.yaw, Math.atan2(near.x - e.pos.x, near.z - e.pos.z), Math.min(1, dt * 3)); e.still = true; return; } stride(e, near, K.walk, dt, false); return; }
      stroll(e, dt, targets); if (near && nd > 90) { e.alone += dt; if (e.alone > 8) { e.state = 'dead'; e.deadT = 99; } }
    }
    function reveal(e) {
      e.state = 'dead'; e.deadT = 99; e.revealed = true; mimicT = MIMIC.again; const m = spawn('lurker', e.pos.x, e.pos.z, 0, 'hunt'); m.yaw = e.yaw; m.lost = 0;
      let t = null; for (const q of lastTargets) if (!t || gap(q, e.pos) < gap(t, e.pos)) t = q; if (t) { m.goal.x = t.x; m.goal.z = t.z; m.goal.on = true; } present({ type: 'reveal', x: e.pos.x, z: e.pos.z, name: e.name }, true);
    }
    const wornName = () => { const l = env.names ? env.names() : ['Survivor']; return l[Math.random() * l.length | 0] || 'Survivor'; };
    const mimicOut = () => { for (const e of bodies) if (e.type === 'mimic' && e.state !== 'dead') return e; return null; };
    // Behind a shut door of a lit house near somebody who looks for one: true when there was such a door.
    function mimicWaits(targets) {
      const t = targets.length ? targets[Math.random() * targets.length | 0] : null; if (!t || isUnder(t.z)) return false; let best = null, bd = 60;
      for (const d of doorsNear(world, t.x, t.z, 50).slice()) { if (st.doors.get(d.id) || S.sealed.doors.includes(d.id)) continue; const x = midX(d), z = midZ(d), far = Math.hypot(x - t.x, z - t.z); if (far < 9 || far > bd) continue; const l = houseBehind(d); if (!l || world.strength(l) < .3 || targets.some(q => within(l.house, q.x, q.z, 1))) continue; bd = far; best = { d, l, x, z }; }
      if (!best) return false; const { d, l, x, z } = best, s = Math.sin(d.yaw), c = Math.cos(d.yaw), side = (l.house[0] - x) * s + (l.house[1] - z) * c > 0 ? 1 : -1; _p.x = x + s * side * 1.25; _p.z = z + c * side * 1.25; world.resolve(_p, .32);
      const e = mimicOut() || spawn('mimic', _p.x, _p.z, 0, 'roam', wornName()); e.pos.x = _p.x; e.pos.z = _p.z; e.wait = { door: d, yaw: Math.atan2(s * side, c * side), t: 1.5, left: windowFor(st) - 4, knocks: 0, met: 0 }; e.yaw = e.wait.yaw; return true;
    }
    const houseBehind = d => { _lamps.length = 0; world.spots('lamps', d.x, d.z, 14, _lamps); for (const l of _lamps) if (l.house && within(l.house, midX(d), midZ(d), .7)) return l; return null; };

    /* ---------- doors ---------- */
    // A leaf turns on its hinge in a third of a second. Whether one can pass changes at once when it opens, and when it shuts only
    // once it is shut. What changed is also written down in order (note), for the partners.
    const swings = [], OPEN = -1.75, log = []; let logN = 0;
    function note(kind, id, v) { log.push([++logN, kind, id, v]); if (log.length > 12) log.shift(); }
    // The boarded house shuts behind whoever took the fuse out of its cabinet (never on somebody in the doorway).
    function slam() {
      for (const id of S.sealed.doors) { const d = st.doors.get(id) === 1 ? doorAt(id) : null; if (!d || lastTargets.some(t => Math.hypot(t.x - midX(d), t.z - midZ(d)) < 1.3)) continue; setDoor(id, 0, false); note('s', id, 0); swings[swings.length - 1].long = .13; present({ type: 'slam', id }, true); hear(d.x, d.z, NOISE.bash); }
    }
    function setDoor(id, v, host = true, still = false) {
      const m = world.moved.get(id), from = m ? m.yaw || 0 : 0, to = v === 2 ? OPEN * 1.12 : v ? OPEN : 0; st.doors.set(id, v); if (host) note('d', id, v);
      for (let i = swings.length - 1; i >= 0; i--) if (swings[i].id === id) swings.splice(i, 1);
      if (still) { world.door(id, { yaw: to, solid: !v, ...(v === 2 ? { tx: .07, tz: .05 } : {}) }); return; }
      if (v) world.door(id, { yaw: from, solid: false, ...(v === 2 ? { tx: .07, tz: .05 } : {}) }); swings.push({ id, from, to, t: 0, long: v === 2 ? .16 : .35, shut: !v });
    }
    function swingStep(dt) {
      for (let i = swings.length - 1; i >= 0; i--) {
        const w = swings[i]; w.t += dt; const k = Math.min(1, w.t / w.long), q = 1 - (1 - k) * (1 - k); if (k >= 1) { world.door(w.id, { yaw: w.to, solid: w.shut }); swings.splice(i, 1); } else world.door(w.id, { yaw: w.from + (w.to - w.from) * q });
      }
    }
    // Where a door is (for its sound): among those round the survivors.
    const doorAt = id => { const m = env.local(); for (const d of doorsNear(world, m.x, m.z, 60)) if (d.id === id) return d; for (const t of lastTargets) for (const d of doorsNear(world, t.x, t.z, 60)) if (d.id === id) return d; return null; };

    /* ---------- what happens, shown and heard ---------- */
    const queue = [], later = (t, fn) => { queue.push({ t, fn }); };
    const say = text => { if (!quiet) env.msg(text, 3.2); }, announce = (title, kicker, tone, duration = 3) => { if (!quiet) env.banner(title, { tone, kicker, duration }); };
    // From one step to the next there is more of them, and it is worse.
    const wave = (n, type, from, to) => { if (T.place) { band(st.stage === 'search' ? Math.max(1, Math.min(n, limit - aliveN())) : n, typeof type === 'function' ? type : () => type, lastTargets, from, to); return; } for (let i = 0; i < n; i++) { const e = emerge(typeof type === 'function' ? type(i) : type, lastTargets, from, to); if (e) { const t = lastTargets[i % Math.max(1, lastTargets.length)]; e.state = 'rise'; if (t) { e.goal.x = t.x; e.goal.z = t.z; e.goal.on = true; e.lost = 0; e.then = 'hunt'; } } } };
    // The town's own small tricks (life.js), where the story wants one: near a place, or wherever it fits.
    const trick = (after, ...kinds) => later(after, () => { const l = scenery.life; if (l && l.scare) for (const [kind, x, z] of kinds) if (l.scare(kind, x, z)) break; });
    function present(ev, host) {
      const t = ev.type;
      if (t === 'map') { announce('THE TOWN MAP', 'Your next errand is marked on it', 'objective', 3); clank(S.map.x, S.map.z, 'paper'); later(2.4, () => cry('bell', P.SPOTS.hall.x, P.SPOTS.hall.z)); trick(5, ['dark'], ['figure']); }
      else if (t === 'key') { announce('A HOUSE KEY', 'It opens the boarded house', 'objective', 2.8); clank(S.key.x, S.key.z, 'key'); trick(.9, ['door', S.key.x, S.key.z], ['dark']); if (host) { hear(S.key.x, S.key.z, NOISE.fuse * 2); later(3, () => wave(1, 'grinner', 16, 30)); } }
      else if (t === 'locked') { const d = doorAt(ev.id); say('Locked. The key is somewhere else in town'); if (d) clank(d.x, d.z, 'locked'); }
      else if (t === 'sealed') say('Sealed. No power down here: find the breaker');
      else if (t === 'fuse') {
        const f = S.fuses[ev.id]; clank(f.x, f.z, 'fuse'); announce(`FUSE ${ev.n} / ${FUSES}`, ev.n < FUSES ? ev.n === 1 ? 'Something heard you take it' : 'They are closer now' : 'All four. Get them to the radio mast', ev.n < FUSES ? 'warn' : 'objective', 2.6);
        if (host) { hear(f.x, f.z, NOISE.fuse * 3); if (ev.id > 1) { later(2.6, intrude); later(4.5, () => wave(1, 'hound', 14, 30)); } else if (!ev.id) later(1.3, slam); if (ev.id < 2 && ev.n > 1) later(2.5, () => wave(2, i => i ? 'lurker' : 'grinner', 18, 34)); }
        // Pulled out of the mains, it takes the light down there with it: three seconds of nothing at all.
        if (ev.id > 1) { st.dip = 3.2; power(st, world); breakers(); env.shake(.2); later(3.2, () => cry('wake', f.x + 2, f.z, { y: 2.4 })); } else if (ev.id === 1) later(9, () => cry('train'));
        if (ev.n === FUSES) later(3.2, () => groan(1));
      }
      else if (t === 'breaker') { announce('HALF THE TOWN HAS POWER', 'The tunnels are open. Everything is awake', 'danger', 3.6); breakers(true); env.shake(.3); later(6.6, siren); later(9, () => groan(.6)); if (host) { hear(S.breaker.x, S.breaker.z, NOISE.mast); later(7, () => wave(2, i => i ? 'lurker' : 'grinner', 22, 40)); } }
      else if (t === 'call') { announce('THE MAST IS CALLING', `Hold on. The helicopter needs ${holdFor(st)} seconds to find you`, 'danger', 4); for (let i = 0; i < FUSES; i++) later(i * .3, () => clank(S.mast.use.x, S.mast.use.z, 'set')); later(1.4, radio); later(5, () => groan(1)); if (host) { hear(S.mast.x, S.mast.z, NOISE.mast); waveT = 6; } }
      else if (t === 'butcher') { announce('THE BUTCHER', ev.siren ? 'The siren calls him too' : 'He walks down the middle of the High Street', 'danger', 3.2); if (butcher) env.voice('warden', 'howl', butcher.pos.x, 2.5, butcher.pos.z, 1, 'brute'); env.onBoss?.('comes', 'brute'); }
      else if (t === 'evac') { announce('THE LAMPS ARE OUT', `It cannot see the pad. Light the ${FLARES} flares`, 'objective', 4); breakers(); later(1.8, () => cry('strain', S.mast.x, S.mast.z, { y: 30 })); }
      else if (t === 'flare') { const f = S.flares[ev.id]; hiss(f.x, f.z); announce(`FLARE ${ev.n} / ${FLARES}`, ev.n < FLARES ? 'Everything can see it' : 'It sees you. It is coming down', ev.n < FLARES ? 'warn' : 'objective', 2.6); if (host) hear(f.x, f.z, NOISE.door * 3); }
      else if (t === 'landed') announce('IT IS ON THE PAD', 'Get aboard. Now', 'objective', 3);
      else if (t === 'gone') { if (!ev.aboard || !ev.aboard.includes(String(me()))) announce('IT LEFT WITHOUT YOU', 'The mast can call it back', 'danger', 4); else later(2.4, () => groan(1)); }
      else if (t === 'dark') breakers();
      else if (t === 'again') say('Power the mast again');
      else if (t === 'roll') { announce('WHO IS ALIVE?', `Get inside a lit house. ${windowFor(st)} seconds`, 'danger', 3.6); siren(windowFor(st)); if (host && ev.n > 1) later(5, () => mimicWaits(lastTargets)); }
      else if (t === 'rollEnd') {
        const out = ev.out.includes(String(me())); later(1.2, () => cry('doors', undefined, undefined, { near: out })); if (out) { announce('YOU DID NOT ANSWER', 'They know where you are now. Run', 'danger', 3.2); later(.5, () => env.shake(.3)); } else announce('ANSWERED', ev.out.length ? `${ev.out.length} of you stayed in the dark` : 'Everyone is in the light. For now', 'objective', 2.4);
        if (host && ev.out.length) later(1, () => wave(1 + Math.min(2, st.roll.n), i => i === 1 ? 'lurker' : 'grinner', 20, 36));
      }
      else if (t === 'flutter') cry('relay', ev.x, ev.z, { y: 2.2, gain: 1.6 });
      else if (t === 'lamp') { pop(ev.x, ev.z); env.debris?.(ev.x, 2, ev.z); }
      else if (t === 'open' || t === 'shut') { const d = doorAt(ev.id); if (d) { creak(d.x, d.z, t === 'shut'); if (host) hear(d.x, d.z, NOISE.door); } }
      else if (t === 'slam') { const d = doorAt(ev.id); if (d) { bang(d.x, d.z); const m = env.local(); if (Math.hypot(m.x - d.x, m.z - d.z) < 12) env.shake(.3); } }
      else if (t === 'broken') { const d = doorAt(ev.id); if (d) { crash(d.x, d.z); const m = env.local(); if (Math.hypot(m.x - d.x, m.z - d.z) < 9) env.shake(.4); env.debris?.(midX(d), 1.2, midZ(d)); } }
      else if (t === 'reveal') { announce('THAT WAS NOT THEM', `It wore ${ev.name || 'a survivor'}'s face`, 'danger', 3); shriek(ev.x, ev.z); env.blood(ev.x, 1.4, ev.z, null, 2); env.shake(.35); }
    }

    // What the town does once, as one comes to a place (asked five times a second, on every machine by itself).
    const came = new Set(), first = (id, on) => { if (!on || came.has(id)) return false; came.add(id); return true; }, by = (p, r) => gap(p, _here) < r, _here = { x: 0, z: 0 };
    function moments(at) {
      _here.x = at.x; _here.z = at.z; if (st.stage !== 'search' || st.roll.open > 0) return;
      if (first('bus', st.clock > 2 && !st.map)) cry('doorOpen', S.map.x, S.map.z, { gain: 1.4 });           // (it stands behind one: it is heard)
      if (first('sealed', by(S.sealed, 30) && !st.fuses[0])) { trick(.2, ['figure', S.sealed.x, S.sealed.z], ['curtain']); cry('strain', S.sealed.x, S.sealed.z, { gain: 2 }); }
      if (first('second', by(S.fuses[1], 44) && !st.fuses[1])) { trick(.5, ['cat'], ['rat'], ['curtain']); cry('doors', undefined, undefined, { near: false }); }
      if (first('water', by(S.breaker, 60) && !st.breaker)) { trick(.5, ['figure'], ['crows'], ['dark']); later(2, () => groan(.5)); }
      if (first('mast', by(S.mast, 60) && fusesTaken(st) >= FUSES)) trick(.3, ['dark'], ['curtain'], ['paper']);
    }

    /* ---------- update ---------- */
    // Between two of the host's frames a guest's creatures go on as they were going, a little and no more.
    const lead = age => age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25));
    function reckonFrame(e, x, z, ts) {
      if (!Number.isFinite(ts)) { e.vx = e.vz = 0; e.age = 0; return; }
      if (Number.isFinite(e.hostTs) && ts > e.hostTs) { const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && Math.hypot(vx, vz) < 12; e.vx = ok ? vx : 0; e.vz = ok ? vz : 0; } else if (!Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
      e.hostTs = ts; e.age = 0;
    }
    const went = new Map();                          // where each survivor stood last: who went down a hatch, and what goes after them
    function follow(t) {
      let w = went.get(t.id); if (!w) went.set(t.id, w = { x: t.x, z: t.z, mx: 0, mz: 0, under: isUnder(t.z) }); const under = isUnder(t.z); w.mx += (t.x - w.x - w.mx) * .04; w.mz += (t.z - w.z - w.mz) * .04;   // (m: which way they have been going)
      if (under !== w.under) {
        let h = null, hd = 25; for (const q of S.hatches) { const p = w.under ? q.down : q, d = (p.x - w.x) ** 2 + (p.z - w.z) ** 2; if (d < hd) { hd = d; h = q; } }
        if (h) { const from = w.under ? h.down : h, to = w.under ? h.up : h.down; let n = 0; for (const e of bodies) if (e.state === 'hunt' && !e.boss && !e.trail && e.type !== 'mimic' && n < Math.max(2, T.group) && gap(from, e.pos) < 15) { e.trail = { t: 1.4 + gap(from, e.pos) / 4 + n * 1.3, from, to }; n++; } }
      }
      w.x = t.x; w.z = t.z; w.under = under;
    }
    const _in = { dt: 0, targets: null, lurk: sendLurker };
    function rule(dt, targets) {
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i], shots = t.shots || 0, was = shotSeen.has(t.id) ? shotSeen.get(t.id) : shots; if (shots > was) hear(t.x, t.z, NOISE.shot); if (shots !== was || !shotSeen.has(t.id)) shotSeen.set(t.id, shots); follow(t);
        if (frameN % 15 === 0) { const r = t.crouching || t.crouch ? NOISE.crouch : t.running || t.run ? NOISE.run : t.moving ? NOISE.walk : 0; if (r) hear(t.x, t.z, r); }
      }
      _in.dt = dt; _in.targets = targets; for (const ev of step(S, st, world, _in)) { if (ev.type === 'lamp') note('l', ev.id, 0); if (ev.type === 'roll' || ev.type === 'evac') tide.wake(); present(ev, true); }
      if (targets.length && st.stage !== 'gone') {
        // The town fills slowly; every errand done adds to it. The call brings them in waves.
        const below = !above(targets), want = Math.min(cap(), 2 + (players > 1 ? 1 : 0) + fusesTaken(st) + st.breaker);
        if (T.place) press(dt, targets, below);
        else {
          spawnT -= dt; if (spawnT <= 0) { spawnT = rand(16, 28) - (players - 1) * 2; if (aliveN() < want) emerge(below ? 'hound' : Math.random() < .55 ? 'grinner' : 'lurker', targets, 30, 48); }
          if (st.stage !== 'search' && !st.settled) { waveT -= dt; if (waveT <= 0) { waveT = rand(9, 14) - (players - 1) * 1.5; for (let i = 0; i < (players > 1 ? 2 : 1) + (st.stage === 'evac' ? 1 : 0); i++) { const e = emerge(Math.random() < .6 ? 'grinner' : 'lurker', targets, 26, 44); if (e) sic(e, S.mast); } } }
        }
        butcherStep(dt, targets);
        mimicT -= dt; if (st.mimic <= 0 && mimicT <= 0) { mimicT = MIMIC.again; if (!mimicOut()) { const e = emerge('mimic', targets, 26, 46); if (e) e.name = wornName(); else mimicT = 5; } }
      }
      for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; if (e.then && e.state === 'roam') { e.state = e.then; e.then = null; } think(e, dt, targets); }
      heard.length = 0;
      for (let i = bodies.length - 1; i >= 0; i--) {
        const e = bodies[i]; if (e.state === 'dead') { if (e.deadT > 7) { removeBody(e); bodies.splice(i, 1); } continue; }
        if (e.boss || (frameN + e.id) % 30) continue; let d = 1e9; for (const t of targets) if (isUnder(t.z) === isUnder(e.pos.z)) d = Math.min(d, gap(t, e.pos));   // (nobody near for a while: it is somewhere else now)
        e.alone = d > 95 ? e.alone + 30 * dt : 0; if (e.alone > 9 && targets.length) { removeBody(e); bodies.splice(i, 1); }
      }
    }
    // The same by the level's place: they come together and from its sides, faster the later it is, and not at all in the rest after a
    // fight. A machine that shows fewer of them is sent the next ones sooner.
    function press(dt, targets, below) {
      let near = 0; for (const e of bodies) if (e.state === 'hunt' || e.state === 'attack' || e.state === 'bash') for (const t of targets) if (gap(t, e.pos) < 45) { near++; break; }
      // As many as there may be only in the big fights: at the mast, and from the siren until the marked are forgotten. On the way, PACE.road.
      const most = cap(), all = D.crowd(T, 8, false, players), call = st.stage !== 'search' && !st.settled, full = call || st.roll.open > 0 || st.marked.length > 0 ? most : Math.min(most, PACE.road[T.place] + (players - 1) * 2), go = tide.step(dt, near / full), haste = T.tempo * Math.sqrt(all / most) * go, want = limit = Math.min(full, Math.round((2 + (players > 1 ? 1 : 0) + fusesTaken(st) + st.breaker) * T.most / 8));
      const n = PACE.pack[T.place], kind = () => below ? 'hound' : Math.random() < .55 ? 'grinner' : 'lurker';
      spawnT -= dt * haste; if (spawnT <= 0) { spawnT = (rand(16, 28) - (players - 1) * 2) * PACE.lull[T.place]; const room = call ? 0 : want - aliveN(); if (room > 0 && !(T.tricks > 0 && aliveN() + 2 <= full && !below && drives++ % 2 === 0 && drive(targets))) band(Math.min(PACE.troop[T.place], room), kind, targets, 30, 48); }
      if (call) { waveT -= dt * haste; if (waveT <= 0) { waveT = (rand(9, 14) - (players - 1) * 1.5) * PACE.beat[T.place]; band(n + (players > 1 ? 1 : 0), kind, targets, 26, 44); } }
    }
    // While it is dark in the tunnels: as the light comes back, something stands before whoever pulled the fuse, and looks at them.
    function intrude() {
      for (const t of lastTargets) if (isUnder(t.z) && aliveN() <= cap()) for (let i = 0; i < 90; i++) {
        const a = (t.yaw || 0) + rand(-1, 1) * (i < 20 ? .7 : 3.1), d = rand(i < 50 ? 7 : 4.5, 15); _p.x = t.x - Math.sin(a) * d; _p.z = t.z - Math.cos(a) * d; if (!world.clear(_p.x, _p.z, .45) || !nav.sees(t, _p) || T.place && lastTargets.some(q => gap(q, _p) < 4.5)) continue;
        const e = spawn('lurker', _p.x, _p.z, 0, 'hunt'); e.yaw = Math.atan2(t.x - _p.x, t.z - _p.z); e.goal.x = t.x; e.goal.z = t.z; e.goal.on = true; e.lost = 0; return;
      }
    }
    /* ---------- the Butcher: BUTCHER, butcherOf() ---------- */
    let ofHis = null, mineT = null, mineN = 0;
    function his() { if (mineT !== T || mineN !== players) { mineT = T; mineN = players; ofHis = butcherOf(T, players); } return ofHis; }
    // In the streets, before the mast has called, he is brought down twice and then lies until the next siren.
    const lives = () => his().siren && st.stage === 'search' ? 2 : his().lives;
    let sent = -1, kept = 0, seekT = 0;              // the siren he last came at; the health he went away with (0: all of it)
    const afoot = e => e.state === 'roam' || e.state === 'hunt';
    function nearestUp(targets, p, range = 1e9) { let t = null, d = range; for (const q of targets) if (!q.hidden && !isUnder(q.z)) { const v = gap(q, p); if (v < d) { d = v; t = q; } } return t; }
    function getUp(e, targets) {
      const K = KINDS.brute, B = his(); if (e.t <= B.down) return;
      if (e.falls >= lives()) { e.state = 'dead'; e.deadT = 0; if (B.siren) { kept = Math.round(B.hp * BUTCHER.up); if (butcher === e) butcher = null; } return; }
      e.state = 'rise'; e.t = 0; e.hp = Math.round(B.hp * BUTCHER.up); e.dead = false; env.voice(K.kind, 'wake', e.pos.x, K.head, e.pos.z, 1, e.type);
      const t = T.place > 1 ? nearestUp(targets, e.pos) : null; if (t) { sic(e, t); e.lost = -4; }   // (he comes back for whoever it was)
    }
    // He stands, howls, and others come (true while that is all he does). First a pair, then as many
    // as the place allows, round the other side: his own is his.
    function calling(e, dt, targets) {
      const B = his(), K = KINDS.brute;
      if (e.state === 'call') {
        e.yaw = angle(e.yaw, Math.atan2(e.goal.x - e.pos.x, e.goal.z - e.pos.z), Math.min(1, dt * 6));
        if (!e.howled && e.t > BUTCHER.cry) { e.howled = true; gather(e, targets); } if (e.t > BUTCHER.howl) { e.state = 'hunt'; e.t = 0; e.march = false; e.lost = -4; } return true;
      }
      e.callT -= dt; if (!B.met || !afoot(e)) return false;
      if (e.met && !(B.half && !e.halved && e.hp < e.max / 2) && !(B.again && e.callT <= 0) || aliveN() >= cap()) return false;
      const t = nearestUp(targets, e.pos, BUTCHER.near); if (!t || gap(t, e.pos) < K.reach) return false;
      if (e.hp < e.max / 2) e.halved = true; e.met = true; e.howled = false; e.callT = B.again; e.goal.x = t.x; e.goal.z = t.z; e.goal.on = true; e.lost = 0; e.state = 'call'; e.t = 0; return true;
    }
    function gather(e, targets) {
      const t = nearestUp(targets, e.pos); if (!t) return; const n = Math.min(T.group, e.calls++ ? st.stage === 'search' ? BUTCHER.street : T.group : 2), side = Math.atan2(e.pos.z - t.z, e.pos.x - t.x), ways = D.sides(T, n, side + Math.PI);
      for (let i = 0; i < n; i++) { const o = emerge(i % 3 === 1 ? 'lurker' : 'grinner', targets, 28, 42, t, Math.cos(ways[i] - side) > .5 ? side + Math.PI + rand(-.5, .5) : ways[i]); if (o) { sic(o, t); o.lost = -6; } }
    }
    // Whoever runs for a lit house finds him before its door, if he is nearer to it than they are; for a few seconds, and there are
    // other houses. True while he stands there.
    const _lit = [];
    function bar(e, t, d, dt) {
      const w = e.bar; w.t -= dt; if (!his().bars || !t || isUnder(t.z)) { w.on = false; return false; }
      if (w.on) {
        if (w.t <= 0 || d < 5 || world.strength(w.lamp) <= .3 || within(w.lamp.house, t.x, t.z, .4)) { w.on = false; w.t = BUTCHER.stand; return false; }
        if (gap(w, e.pos) < .7) { e.yaw = angle(e.yaw, Math.atan2(t.x - e.pos.x, t.z - e.pos.z), Math.min(1, dt * 6)); return true; } e.goal.x = w.x; e.goal.z = w.z; return false;
      }
      if (w.t > 0 || d < 6) return false; w.t = .4; const m = went.get(t.id), v = m ? Math.hypot(m.mx, m.mz) : 0, runs = v > 2 * dt && v < 9 * dt; if (!runs && !(st.roll.open > 0)) return false;
      let best = null, bd = 45; for (const l of litNear(world, t.x, t.z, 45, _lit)) {
        const x = l.house[0] - t.x, z = l.house[1] - t.z, far = Math.hypot(x, z); if (within(l.house, t.x, t.z)) return false; if (far < bd && (!runs || (x * m.mx + z * m.mz) / (far * v) > .7)) { bd = far; best = l; }
      }
      if (!best) return false; let door = null, dd = 1e9; for (const o of doorsNear(world, best.house[0], best.house[1], 14)) if (within(best.house, midX(o), midZ(o), .7)) { const far = Math.hypot(midX(o) - t.x, midZ(o) - t.z); if (far < dd) { dd = far; door = o; } }
      if (door) { const s = Math.sin(door.yaw), c = Math.cos(door.yaw), x = midX(door), z = midZ(door), out = (x - best.house[0]) * s + (z - best.house[1]) * c > 0 ? 1.7 : -1.7; w.x = x + s * out; w.z = z + c * out; } else sill(best, 1.7, w);
      if (gap(w, t) < 3 || gap(w, e.pos) > gap(w, t) || !nav.open(w.x, w.z)) return false; w.on = true; w.t = BUTCHER.stand; w.lamp = best; e.via = null; return false;
    }
    // When he comes: down the High Street once the mast has called for a while; and on the hardest place at every siren, too.
    function butcherStep(dt, targets) {
      const B = his(), due = st.stage === 'call' && st.hold > (T.place ? holdFor(st) * .2 : 16); if (!B.siren) { if (!butcher && due) sendButcher(targets); return; }
      const e = butcher && butcher.state !== 'dead' && bodies.includes(butcher) ? butcher : null; seekT -= dt; if (!e && due) { sendButcher(targets); return; }
      if (st.stage === 'search' && st.roll.open > 0 && st.roll.open < windowFor(st) - 4 && sent !== st.roll.n) {
        if (e) sent = st.roll.n; else {
          if (seekT > 0) return; seekT = .5; const t = nearestUp(targets, S.mast), o = t && emerge('brute', targets, BUTCHER.siren[0], BUTCHER.siren[1], t); if (!o) return;
          butcher = o; sent = st.roll.n; if (kept) o.hp = kept; sic(o, t); present({ type: 'butcher', siren: true }, true); return;
        }
      }
      if (!e || !afoot(e) || e.march || e.prey !== null) return;
      if (st.roll.open > 0 || st.stage !== 'search') {
        // It tells him where they are; round a lit house he only prowls.
        if (seekT > 0) return; seekT = 1.5; const t = nearestUp(targets, e.pos); if (t && (st.stage !== 'search' || gap(t, e.pos) > 12 || !inLight(world, t))) { sic(e, t); if (e.state === 'hunt') e.then = null; }
      } else if (e.state === 'roam' && e.lost > 10 && frameN % 30 === 0) {
        for (const t of targets) if (isUnder(t.z) === isUnder(e.pos.z) && (gap(t, e.pos) < 26 || gap(t, e.pos) < 60 && nav.sees(t, e.pos))) return; kept = e.hp; butcher = null; removeBody(e); bodies.splice(bodies.indexOf(e), 1);   // (nobody sees him go)
      }
    }
    // On every machine, when what he does changes.
    function regard(e, mine) {
      const first = !e.shown; e.shown = e.state; if (first && !authoritative && e.state !== 'dead') { if (T.place) present({ type: 'butcher', siren: st.stage === 'search' }, false); else env.onBoss?.('comes', 'brute'); }
      if (!authoritative && e.state === 'down') e.falls++; if (e.state !== 'call') return; if (!authoritative) { e.met = true; e.callT = his().again; }
      env.voice('warden', 'howl', e.pos.x, 2.5, e.pos.z, 1, 'brute'); const d = mine ? gap(mine, e.pos) : 99; if (d < 60) { env.shake(.3 * (1 - d / 60)); if (!e.heard) { e.heard = true; announce('HE CALLS THE OTHERS', 'They come round the other side', 'danger', 2.6); } }
    }
    // The clip of his blow, slowed so that both chops fall when they count.
    function swing(t) { const w = KINDS.brute.blows, b = his().blows, i = t < b[0] ? 0 : t < b[1] ? 1 : 2; return (w[i] - (i ? w[i - 1] : 0)) / (b[i] - (i ? b[i - 1] : 0)); }
    // He comes down the middle of the High Street, under its lamps, from the end one looks at; there is all the time in the world.
    function sendButcher(targets) {
      const t = targets[0]; let z = -66; if (t && Math.cos(t.yaw || 0) < 0 || S.pad.z < -40) z = 74; const x = P.line('z', 0); _p.x = x(z); _p.z = z; world.resolve(_p, .6);
      butcher = spawn('brute', _p.x, _p.z, 0, 'roam'); butcher.march = true; butcher.yaw = z < 0 ? 0 : Math.PI; present({ type: 'butcher' }, true);
    }
    function update(dt, ctx = {}) {
      if (!shown || !world) return;
      dt = Math.min(dt, .1); frameN++; vis += dt; const targets = ctx.targets || [], eye = ctx.viewer || env.local(), mine = ctx.local || null;
      lastTargets = targets; authoritative = ctx.authoritative !== false; players = Math.max(1, ctx.players || 1); st.players = players; rush = Number.isFinite(ctx.pace) && ctx.pace > 0 ? ctx.pace : 1; setTier(ctx.tier || env.tier?.() || D.PLAIN);
      for (let i = queue.length - 1; i >= 0; i--) { const q = queue[i]; q.t -= dt; if (q.t <= 0) { queue.splice(i, 1); q.fn(); } }
      swingStep(dt);
      if (authoritative) rule(dt, targets);
      else {
        st.clock += dt; if (st.dip > 0 && (st.dip -= dt) <= 0) power(st, world); waking(st, world, dt); if (st.stage === 'call') st.hold += dt; else if (st.stage === 'evac') { if (!st.settled) st.evacLeft = Math.max(0, st.evacLeft - dt); if (st.landT > 0) st.landT = Math.min(LAND, st.landT + dt); } else if (st.stage === 'gone') st.goneT += dt;
        if (st.roll.open > 0) st.roll.open = Math.max(.01, st.roll.open - dt); else st.roll.next -= dt;
        for (const e of bodies) {
          e.t += dt; if (e.state === 'dead') { e.deadT += dt; continue; } const k = Math.min(1, dt * 10), ahead = e.state === 'down' ? 0 : lead(e.age = (e.age || 0) + dt);
          if (Math.hypot(e.tx - e.pos.x, e.tz - e.pos.z) > 8) { e.pos.x = e.tx; e.pos.z = e.tz; }
          e.pos.x += (e.tx + (e.vx || 0) * ahead - e.pos.x) * k; e.pos.z += (e.tz + (e.vz || 0) * ahead - e.pos.z) * k; e.yaw = angle(e.yaw, e.tyaw, k);
        }
      }
      // Blows land on whoever is in reach when they fall, judged on each survivor's own screen; a door beaten, a knock from inside.
      for (const e of bodies) if (e.attackN !== e.seenAttack) {
        e.seenAttack = e.attackN; const K = KINDS[e.type]; if (e.type === 'mimic') { knock(e.pos.x, e.pos.z); continue; } if (e.state === 'bash') { bang(e.pos.x, e.pos.z); continue; }
        if (mine && e.state === 'attack' && isUnder(mine.z) === isUnder(e.pos.z) && gap(mine, e.pos) < K.reach + .55) env.hurt(e, e.boss ? his().damage / 2 : K.damage);   // (two chops share it)
        if (!cry(e.boss ? 'cleave' : 'swing', e.pos.x, e.pos.z)) whoosh(e.boss ? 300 : 700, .35, .05, 0, 2, 150);
      }
      for (const e of bodies) if (e.boss && e.shown !== e.state) regard(e, mine);
      show(dt, eye, mine);
      storyStep(dt, mine, eye); fly(dt, eye); lightStep(eye, dt); townStep(dt, eye);
      if (sound && sound.update) sound.update(eye, dt, ears()); else ambience(dt, eye);
      if ((hereT -= dt) <= 0) { hereT = .2; arrive(mine || eye); if (mine) moments(mine); } if (authoritative && frameN % 9 === 0) ways(mine || eye);
    }
    // Where creatures can walk in the nine blocks round a survivor, drawn a block at a time before anything hunts there.
    let wayN = 0;
    function ways(at) { const k = wayN++ % 9, bx = Math.floor(at.x / BLOCK) + k % 3 - 1, bz = Math.floor(at.z / BLOCK) + (k / 3 | 0) - 1; if (world.has(bx, bz) && !world.block(bx, bz).walk) nav.open((bx + .5) * BLOCK, (bz + .5) * BLOCK); }
    // What goes on sounding while it lasts (town/sound.js): the siren, the mast, the flares, the helicopter.
    const _ears = { roll: 0, dip: 0, call: 0, mast: null, flares: null, lit: null, heli: null, quiet: false };
    function ears() {
      const call = st.stage === 'call', fire = st.stage === 'evac' || st.stage === 'gone'; _ears.roll = st.roll.open > .02 ? st.roll.open : 0; _ears.dip = st.dip; _ears.call = call ? Math.min(1, st.hold / holdFor(st)) : 0; _ears.mast = call ? S.mast : null; _ears.flares = fire ? S.flares : null; _ears.lit = st.flares;
      _ears.heli = st.stage === 'evac' || st.stage === 'gone' && st.goneT < RIDE + 3 ? heli.position : null; _ears.quiet = riding(); return _ears;
    }
    let ambT = 3;
    function ambience(dt, eye) {
      ambT -= dt; if (ambT > 0) return; ambT = rand(5, 11);
      if (isUnder(eye.z)) { whoosh(rand(120, 300), rand(2, 4), .03, 0, .7, 80, rand(-.6, .6)); if (Math.random() < .4) tone('sine', rand(40, 70), 30, 3, .05); } else whoosh(rand(300, 700), rand(3, 6), .025, 0, .5, 200, rand(-1, 1));
    }
    // Where the survivor is: in whose house, and whether a lamp burns in it; the place, else the land. Five times a second.
    const here = { house: false, lit: false, under: false, name: '' }; let hereT = 0;
    function arrive(at) {
      here.under = isUnder(at.z); const l = here.under ? null : lampOver(world, at.x, at.z); here.house = !!l; here.lit = !!l && world.strength(l) > .3; if (!here.house && !here.under) here.house = indoors(at);
      let name = ''; if (here.under) name = 'The tunnels'; else for (const p of P.PLACES) if ((p.x - at.x) ** 2 + (p.z - at.z) ** 2 < 34 * 34) { name = p.name; break; } here.name = name || (P.LANDS.get(P.landAt(at.x, at.z)) || {}).name || 'The streets';
    }
    // Under a roof: seven numbers each, x, z, half sizes, cos, sin, top (world.js roof()).
    function indoors(at) {
      const r = world.at(at.x, at.z).roofs; for (let i = 0; i < r.length; i += 7) { const dx = at.x - r[i], dz = at.z - r[i + 1], c = r[i + 4], s = r[i + 5]; if (Math.abs(dx * c - dz * s) < r[i + 2] && Math.abs(dx * s + dz * c) < r[i + 3]) return true; } return false;
    }

    // The world is flat; where the first metres of the Fold rise, and in the drowned streets, feet and eyes belong higher or lower
    // than that. Who wades is slow: a survivor up to the knees at six tenths, what hunts them a little less.
    const floorAt = (x, z) => isUnder(z) ? 0 : P.foldRise(x, z) - P.waterAt(x, z), waded = (x, z, k) => isUnder(z) ? 1 : 1 - k * Math.min(1, P.waterAt(x, z) / .42);
    const lod = [], byFar = (a, b) => a.off - b.off;
    function show(dt, eye, mine) {
      const under = isUnder(eye.z), q = quality();
      if (frameN % 8 === 0 && CR) {                  // the nearest few wear the full mesh and cast a shadow
        lod.length = 0; for (const e of bodies) if (e.cr) { e.off = Math.hypot(e.pos.x - eye.x, e.pos.z - eye.z) - (e.boss ? 15 : 0); lod.push(e); } lod.sort(byFar); let casting = 0;
        for (let i = 0; i < lod.length; i++) { const e = lod[i], full = i < HC.nearMax(q) && e.off < HC.farAt(q) + 6; CR.setFar(e.cr, !full); const cast = q !== 'low' && !under && e.off < 34 && casting < 5; if (cast) casting++; if (e.casts !== cast) { e.casts = cast; for (const m of e.cr.near) m.castShadow = cast && !e.cr.far.length; for (const m of e.cr.far) m.castShadow = cast; } }
        shadeRate = casting ? 2 : 0;      // (every other frame: nobody sees the difference)
      }
      if (mine) { who.x = mine.x; who.z = mine.z; who.yaw = mine.yaw || 0; }
      for (let i = 0; i < bodies.length; i++) {
        const e = bodies[i], K = KINDS[e.type], f = e.g, s = e.state; f.position.set(e.pos.x, floorAt(e.pos.x, e.pos.z), e.pos.z); f.rotation.y = e.yaw; const off = Math.hypot(e.pos.x - eye.x, e.pos.z - eye.z);
        f.visible = off < 190 && isUnder(e.pos.z) === under && !(s === 'dead' && e.deadT > 6.5);
        const h = Math.max(dt, 1e-3), first = e.px === undefined, vx = first ? 0 : (e.pos.x - e.px) / h, vz = first ? 0 : (e.pos.z - e.pz) / h; e.px = e.pos.x; e.pz = e.pos.z; e.spd = (e.spd || 0) + (Math.min(Math.sqrt(vx * vx + vz * vz), 12) - (e.spd || 0)) * (1 - Math.exp(-dt * 6));
        if (e.type === 'mimic') { if (!e.body && env.mimicBody) e.body = env.mimicBody(e.name); if (e.body) { const b = e.pose || (e.pose = {}); b.x = e.pos.x; b.y = f.position.y; b.z = e.pos.z; b.yaw = e.yaw + Math.PI; b.vx = Math.abs(vx) > 8 ? 0 : vx; b.vz = Math.abs(vz) > 8 ? 0 : vz; b.visible = f.visible && s !== 'dead'; b.name = e.name; e.body.pose(b, dt); } continue; }
        const mdt = dread ? dread.hold(e, f, dt, creepy() && off > 5 && !e.boss && (s === 'hunt' || s === 'roam' && e.type !== 'hound')) : dt;
        if (dread && mine && (!e.rig || e.rig.info.eyes)) dread.shine(e, who, EYES[e.type], s === 'hunt' || s === 'attack' || s === 'bash' ? .8 : s === 'roam' ? .4 : 0, eyesMeet);
        if (e.mixer) {
          const act = e.actions, moving = s === 'roam' || s === 'hunt', stp = moving ? HC.gait(e.rig, K.size, Math.max(e.spd, s === 'hunt' ? 1 : .3), e.id % 2 ? 'walk2' : 'walk', e.current, .3) : null;
          // Standing (between blows, listening) it breathes and twitches rather than treading on the spot.
          const idle = e.id % 2 && act.idle2 ? 'idle2' : 'idle', stands = stp && act[idle] && e.spd < (e.current === idle ? .3 : .12);
          if (s === 'dead' || s === 'down') play(e, act.death ? e.id % 2 && act.death2 ? 'death2' : 'death' : 'walk', !!act.death);
          else if (s === 'attack' || s === 'bash') play(e, act.attack ? e.id % 2 && act.attack2 ? 'attack2' : 'attack' : 'walk', s === 'attack' && !!act.attack);
          else if (s === 'call') play(e, act.scream ? 'scream' : 'idle', !!act.scream);
          else if (s === 'rise') play(e, act.rise ? 'rise' : act.scream ? 'scream' : act.idle ? 'idle' : 'walk', !!act.rise); else play(e, stands ? idle : stp ? stp.clip : 'walk');
          const now = act[e.current]; if (now) now.timeScale = e.still ? .02 : stands ? 1 : stp ? stp.rate : s === 'rise' && e.current === 'rise' ? now.getClip().duration / 1.5 : e.boss && s === 'attack' ? swing(e.t) : 1;
          if (off < 60 || (frameN + e.id) % 3 === 0) { e.mixer.update((mdt + (e.owed || 0)) * (s === 'dead' && !act.death ? 0 : 1)); e.owed = 0; } else e.owed = (e.owed || 0) + mdt;
          if (e.boss && moving && e.spd > .5) { e.walked = (e.walked || 0) + e.spd * dt; if (e.walked > 1.5) { e.walked = 0; tread(e.pos.x, e.pos.z); if (mine && gap(mine, e.pos) < 28) env.shake(.16 * (1 - gap(mine, e.pos) / 28)); } }
        }
        const lay3 = (s === 'dead' || s === 'down') && !(e.actions && e.actions.death) ? Math.min(1, e.t * 2 + e.deadT) : 0; e.inner.rotation.z = lay3 * 1.45; e.inner.position.x = lay3 * K.size * .25;
        f.position.y = s === 'dead' ? -Math.max(0, (e.deadT - 4) * .4) : s === 'rise' && !e.fell && !(e.cr && e.cr.info.deep && e.actions.rise) ? -Math.max(0, 1 - e.t / 1.2) * K.size * (e.actions.rise ? .54 : 1) : 0;
        if (s === 'down') e.fell = true; if (e.hitAt > vis - .12) e.inner.position.x += Math.sin(vis * 80) * .03;
      }
    }
    const who = { x: 0, z: 0, yaw: 0, torch: true }, _a = { x: 0, z: 0 }, _b = { x: 0, z: 0 }, eyesMeet = (ax, az, bx, bz) => { _a.x = ax; _a.z = az; _b.x = bx; _b.z = bz; return nav.sees(_a, _b); };

    /* ---------- survivors' guns ---------- */
    function trace(o, d, max) {
      let best = null;
      for (const e of bodies) {
        if (e.state === 'dead' || e.state === 'down' || e.state === 'rise' && e.t < .4 || (o.x - e.pos.x) ** 2 + (o.z - e.pos.z) ** 2 > (max + 3) ** 2) continue;
        if (e.type === 'hound' && CR && e.cr) { const t = CR.headAt(e.cr, e.rig, o, d, best ? best.distance : max); if (t >= 0) { best = { e, distance: t, y: o.y + d.y * t, head: true }; continue; } }   // (one on all fours is hit in the face where its face is)
        const K = KINDS[e.type], ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = d.x * d.x + d.z * d.z; if (a < 1e-5) continue; const r = K.radius + .05, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * c; if (disc < 0) continue;
        let t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a); if (t < 0 || t >= max || best && t >= best.distance) continue; const y = o.y + d.y * t - e.g.position.y; if (y < 0 || y > K.height) continue; best = { e, distance: t, y, head: y > K.height * .82 };
      }
      return best;
    }
    function hit(e, damage, dir) {
      if (!e || !e.city || e.state === 'dead' || e.state === 'down') return false; e.hitAt = vis; env.blood(e.pos.x, KINDS[e.type].height * .6, e.pos.z, dir, Math.min(2, damage * .5));
      if (!authoritative) { const sum = (dealt.get(e.id) || 0) + damage; dealt.delete(e.id); dealt.set(e.id, sum); return false; } return wound(e, damage);
    }
    function wound(e, damage) {
      const K = KINDS[e.type]; if (e.type === 'mimic') { reveal(e); return false; } e.hp -= damage; let near = null; for (const t of lastTargets) if (!near || gap(t, e.pos) < gap(near, e.pos)) near = t;
      if (near && e.state !== 'attack' && e.state !== 'rise' && e.state !== 'call') { e.goal.x = near.x; e.goal.z = near.z; e.goal.on = true; e.state = 'hunt'; e.lost = 0; e.march = false; if (e.creep && e.creep.siege) letGo(e); e.creep = e.post = null; } if (e.hp > 0) return false;
      e.hp = 0; e.t = 0; e.dead = true; e.trail = e.creep = e.post = null; e.deadT = 0; e.state = K.boss ? 'down' : 'dead'; env.voice(K.kind, 'death', e.pos.x, K.head, e.pos.z, 1, e.type); if (K.boss) env.banner('THE BUTCHER FALLS', { tone: 'objective', kicker: ++e.falls < lives() ? 'Not for long' : 'He stays down', duration: 2.2 }); if (K.boss) env.onBoss?.('falls', 'brute'); return true;
    }
    function laser(x, z, range) {
      const out = [], at = { x, z }; for (const e of bodies) if (e.state !== 'dead' && e.state !== 'down' && e.type !== 'mimic' && gap(at, e.pos) < range && nav.sees(at, e.pos) && wound(e, e.boss ? 14 : 99)) out.push(e); hear(x, z, NOISE.laser); return out;
    }
    function bodyBlocks(from, to, r) {
      for (const e of bodies) { if (e.state === 'dead' || e.state === 'down' || e.type === 'mimic') continue; const min = r + KINDS[e.type].radius * .8, now = gap(to, e.pos); if (now < min && now < gap(from, e.pos)) return true; } return false;
    }
    function frameHead(e) {
      if (!e || !e.city || !e.headBone) return; const head = e.g.userData.head; e.g.updateMatrixWorld(true); if (head.parent !== e.g) return; e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------- co-op ---------- */
    // Host to guests, ten times a second: [stage, clock*10, fuse bits, hold*10, evacLeft*10, roll [next*10 (-1: not yet), open*10, n],
    //   errands (map | key << 1 | breaker << 2 | flare i << 3 + i | settled << 6), landing*10, marked ids, bodies [[id, kind, x*10, z*10, yaw*100, state,
    //   attacks, hp*10, name]], ride*10, aboard ids, calls, changes so far, the last of them [[n, 'l' | 'd' | 's' (slammed), id, value]], all of them]
    // The last is world.story(), every lamp and door that is not as it was built: every two seconds, for whoever joins or missed one.
    const MOST = 28, REPORT = 24;        // bodies a frame carries at most, the living first; creatures a partner's hits are told of
    const toTell = () => { const near = bodies.filter(e => !(e.state === 'dead' && e.deadT > 5)); return near.length > MOST ? [...near.filter(e => e.state !== 'dead'), ...near.filter(e => e.state === 'dead')].slice(0, MOST) : near; };
    let frames = 0, told = 0;
    function frame() {
      const full = frames++ % 20 === 0 && !swings.length;
      return [STAGES.indexOf(st.stage), Math.round(st.clock * 10), st.fuses.reduce((b, v, i) => b | (v ? 1 << i : 0), 0), Math.round(st.hold * 10), Math.round(st.evacLeft * 10), [st.roll.next === Infinity ? -1 : Math.round(st.roll.next * 10), Math.round(st.roll.open * 10), st.roll.n],
        (st.map ? 1 : 0) | (st.key ? 2 : 0) | (st.breaker ? 4 : 0) | (st.settled ? 64 : 0) | st.flares.reduce((b, v, i) => b | (v ? 8 << i : 0), 0), Math.round(st.landT * 10), st.marked.map(m => m.id).slice(0, 4),
        toTell().map(e => [e.id, KIND_IDS.indexOf(e.type), Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), Math.round(e.yaw * 100), STATES.indexOf(e.state), e.attackN, Math.round(e.hp * 10), e.type === 'mimic' ? String(e.name || '').slice(0, 18) : '']),
        Math.round(st.goneT * 10), st.aboard.slice(0, 8), st.calls, logN, log.slice(-6), full ? world.story() : 0];
    }
    const num = v => Number.isFinite(v) ? v : 0, isId = v => typeof v === 'string' && v.length < 48;
    function apply(data, ts) {
      if (!Array.isArray(data) || data.length < 15 || !Array.isArray(data[9]) || !Array.isArray(data[5]) || !Array.isArray(data[14])) return;
      const was = { stage: st.stage, fuses: st.fuses.slice(), open: st.roll.open, n: st.roll.n, map: st.map, key: st.key, breaker: st.breaker, flares: st.flares.slice(), landed: st.landT >= LAND, goneT: st.goneT, calls: st.calls }, ev = [];
      st.stage = STAGES[num(data[0])] || st.stage; st.clock = num(data[1]) / 10; const bits = num(data[2]), q = num(data[6]); st.fuses = st.fuses.map((_, i) => bits >> i & 1); st.hold = num(data[3]) / 10; st.evacLeft = num(data[4]) / 10;
      st.roll.next = num(data[5][0]) < 0 ? Infinity : num(data[5][0]) / 10; st.roll.open = num(data[5][1]) / 10; st.roll.n = num(data[5][2]); st.map = q & 1; st.key = q >> 1 & 1; st.breaker = q >> 2 & 1; st.settled = q >> 6 & 1; st.flares = st.flares.map((_, i) => q >> 3 + i & 1);
      st.landT = num(data[7]) / 10; st.marked = Array.isArray(data[8]) ? data[8].filter(isId).map(id => ({ id, t: 1 })) : []; st.goneT = num(data[10]) / 10; st.aboard = Array.isArray(data[11]) ? data[11].filter(isId) : []; st.calls = num(data[12]); if (st.settled || st.stage === 'gone' && st.aboard.length) st.flown = 1;
      if (st.map && !was.map) ev.push({ type: 'map' }); if (st.key && !was.key) ev.push({ type: 'key' });
      for (let i = 0; i < st.fuses.length; i++) if (st.fuses[i] && !was.fuses[i]) ev.push({ type: 'fuse', id: i, n: fusesTaken(st) }); if (st.breaker && !was.breaker) ev.push({ type: 'breaker' });
      if (was.stage !== st.stage) { if (st.stage === 'search') ev.push({ type: 'again' }); else for (let i = STAGES.indexOf(was.stage) + 1; i <= STAGES.indexOf(st.stage); i++) ev.push({ type: STAGES[i], aboard: st.aboard }); }
      for (let i = 0; i < st.flares.length; i++) if (st.flares[i] && !was.flares[i]) ev.push({ type: 'flare', id: i, n: count(st.flares) }); if (st.landT >= LAND && !was.landed && st.stage === 'evac') ev.push({ type: 'landed' });
      if (st.roll.open > 0 && !(was.open > 0)) ev.push({ type: 'roll', n: st.roll.n + 1 }); if (st.roll.n > was.n) ev.push({ type: 'rollEnd', out: st.marked.map(m => m.id) }); if (st.stage === 'gone' && was.goneT <= RIDE - 3 && st.goneT > RIDE - 3) ev.push({ type: 'dark' });
      // The lamps and doors: one after another as they changed; whoever has missed some waits for the whole.
      const n = num(data[13]), all = data[15]; if (n > told) {
        const list = data[14].filter(c => Array.isArray(c) && c[0] > told && isId(c[2])).sort((a, b) => a[0] - b[0]);
        if (list.length === n - told) { for (const [, kind, id, v] of list) if (kind === 'l') { const l = lampBy(id); world.setLamp(id, num(v)); if (l) ev.push({ type: num(v) ? 'flutter' : 'lamp', id, x: l.x, z: l.z }); } else { setDoor(id, num(v), false); ev.push({ type: kind === 's' ? 'slam' : v === 2 ? 'broken' : v ? 'open' : 'shut', id }); } told = logN = n; }
      }
      if (all && n >= told && Array.isArray(all.lamps) && Array.isArray(all.doors)) { retell(all); power(st, world); told = logN = n; }
      if (ev.length > 6 && st.breaker) st.wakeT = 99; if (ev.length || st.stage === 'gone') power(st, world); quiet = ev.length > 6; for (const e of ev) present(e, false); quiet = false;
      for (const v of data[9].slice(0, MOST)) {
        if (!Array.isArray(v) || v.length < 8 || !v.slice(0, 8).every(Number.isFinite)) continue; const type = KIND_IDS[v[1]]; if (!type) continue; let e = bodies.find(o => o.id === v[0]);
        if (!e) { e = spawn(type, v[2] / 10, v[3] / 10, v[0], STATES[v[5]] || 'roam', typeof v[8] === 'string' ? v[8] : ''); e.seenAttack = v[6]; if (e.boss) butcher = e; }
        reckonFrame(e, v[2] / 10, v[3] / 10, ts); e.tx = v[2] / 10; e.tz = v[3] / 10; e.tyaw = v[4] / 100; e.told = frameN; const s = STATES[v[5]] || 'roam';
        if (s !== e.state) { if ((s === 'dead' || s === 'down') && vis - e.hitAt < 1.6 && env.onKill && e.type !== 'mimic') env.onKill(e, false); e.state = s; e.t = 0; e.dead = s === 'dead' || s === 'down'; if (s === 'dead') e.deadT = 0; if (e.boss && s === 'down') env.onBoss?.('falls', 'brute'); }
        e.attackN = v[6]; e.hp = v[7] / 10;
      }
      for (let i = bodies.length - 1; i >= 0; i--) { const e = bodies[i]; if (e.told === frameN) continue; if (e.type === 'mimic' && e.state !== 'dead' && gap(e.pos, env.local()) < 40) present({ type: 'reveal', x: e.pos.x, z: e.pos.z, name: e.name }, false); removeBody(e); bodies.splice(i, 1); }
    }
    const lampBy = id => { const m = env.local(); _lamps.length = 0; for (const l of world.spots('lamps', m.x, m.z, 90, _lamps)) if (l.id === id) return l; return null; };
    // Everything that is not as it was built, at once and without a sound.
    function retell(all) {
      const doors = all.doors.filter(d => Array.isArray(d) && isId(d[0]) && d[1] && typeof d[1] === 'object'); world.tell({ lamps: all.lamps.filter(l => Array.isArray(l) && isId(l[0])).map(l => [l[0], num(l[1])]), doors });
      swings.length = 0; for (const [id, how] of doors) st.doors.set(id, how.solid === false ? how.tx ? 2 : 1 : 0);
    }
    function report() { if (!dealt.size) return null; return [...dealt].slice(-REPORT).map(([id, total]) => [id, Math.round(total * 10)]); }
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      // The first report from each partner after taking the town over (adopt) only sets where their totals stand.
      let done = applied.get(peer), first = false; if (!done) { applied.set(peer, done = new Map()); first = baseline; }
      for (const v of list.slice(0, REPORT)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue; if (first) { done.set(v[0], v[1] / 10); continue; }
        const total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue; done.set(v[0], total); const e = bodies.find(o => o.id === v[0]); if (e && e.state !== 'dead' && e.state !== 'down') wound(e, extra);
      }
    }
    // This machine takes the town over from a host who left (co-op): new creatures get ids past the ones it mirrors, each
    // partner's running hit totals count as already dealt, and what the old host knew this survivor by (their peer id) becomes 'me'.
    function adopt(myPeer) {
      let top = 0; st.lurks = 1; for (const e of bodies) { top = Math.max(top, e.id | 0); e.goal.on = false; e.via = e.trail = e.wait = null; e.wander.t = 0; if (e.boss) butcher = e; }
      nextId = Math.max(nextId, top + 1); dealt.clear(); applied.clear(); went.clear(); shotSeen.clear(); baseline = true; authoritative = true; guestBuild = false; frames = 0; spawnT = Math.max(spawnT, 8);
      if (st && myPeer) { for (const m of st.marked) { if (m.id === String(myPeer)) m.id = 'me'; m.t = Math.max(m.t, 6); } st.aboard = st.aboard.map(id => id === String(myPeer) ? 'me' : id); }
    }

    /* ---------- on and off ---------- */
    // from: 'start', or 'back' from the level after it (or down the road again once the helicopter was reached): all is done, it waits.
    const entry = () => cameBack ? S.back : S.START;
    function build(worldSeed, from = 'start') {
      clearEnemies(); const seed = worldSeed | 0 || 1;
      world = P.world(seed); nav = P.nav(world, { patient: true }); S = plot(seed, world); cameBack = from === 'back'; st = initialState(S, players, D.PLAIN, cameBack); T = null; setTier(env.tier?.() || D.PLAIN); drives = 0;
      power(st, world); nextId = 1; vis = 0; baseline = false; dealt.clear(); applied.clear(); shotSeen.clear(); went.clear(); came.clear(); heard.length = queue.length = swings.length = log.length = 0; logN = told = frames = 0; butcher = null; sent = -1; kept = seekT = 0;
      spawnT = 14; waveT = 10; mimicT = 0; usedAt = -1; hereT = 0;
      for (const p of parts) p.use?.(world); if (sound && sound.use) sound.use(world); if (things) lay(); if (plain && loaded) plain.prepare(entry().x, entry().z);
      // Two are about already, some streets away from the bus.
      if (!guestBuild) for (const [type, x, z] of [['grinner', 52, 108], ['lurker', -60, 110]]) { const g = world.grave(x, z, 30) || [x, z], p = world.resolve({ x: g[0], z: g[1] }, .4); spawn(type, p.x, p.z, 0, 'roam'); }
      load(); return world;
    }
    function free() {
      if (!plain || shown) return; if (!loaded) { loading?.then(() => free()); return; }
      clearEnemies(); for (let i = parts.length - 1; i >= 0; i--) { parts[i].free?.(); if (parts[i].group) group.remove(parts[i].group); } sound?.free?.(); parts.length = 0; for (const k in scenery) delete scenery[k]; plain = sound = null; tier = ''; loading = null; loaded = false; dropHeli();
      for (const l of pools.values()) l.length = 0;
    }
    function setShown(on) {
      if (on) useLight(true); if (on === shown) return; shown = on;
      if (on) { scene.add(group); useShadow(true); } else { scene.remove(group); clearEnemies(); sound?.stop?.(); useShadow(false); useLight(false); env.lightBodies?.(null); }
    }
    // Before a compile pass (game.js warmLevel): everything this level may draw is drawn once, so that no shader is built in play:
    // the town, the things of the story, the helicopter, and bodies of every kind, deep under the ground. Returns the undo.
    function prewarm() {
      if (!shown) return () => {}; const hidden = [], made = [], eye = env.camera.position, at = env.local(); if (world) { for (let i = 0; i < 9; i++) ways(at); for (let i = 0; i < 40; i++) { nav.steer(at, { x: at.x + i, z: at.z - 30 }, .4, _way); nav.settle(); nav.sees(at, { x: at.x + i, z: at.z - 40 }); } } if (plain && loaded) plain.fill(eye, env.camera.getWorldDirection(facing));
      group.traverse(o => { if (o.visible === false) { o.visible = true; hidden.push(o); } }); coneLevel.value = .01;
      if (CR && loaded) for (const type of KIND_IDS) {
        const K = KINDS[type], rig = K.model && rigs.get(K.model); if (!rig) continue; const pool = pools.get(type), n = type === 'brute' ? 1 : low() ? T.place > 1 ? 3 : 2 : Math.max(3, Math.ceil(T.most * .4)); while (pool.length < n) pool.push(dressed(type));
        for (const b of pool.slice()) { CR.cull(b, false); for (const m of [...b.near, ...b.far]) { m.visible = true; m.castShadow = quality() !== 'low'; } const g = new THREE.Group(); g.position.set(eye.x, -40, eye.z); g.scale.setScalar(K.size / rig.src); g.add(b.model); live.add(g); made.push({ b, g }); }
      }
      shadeLists = -1;
      return () => { for (const o of hidden) o.visible = false; for (const { b, g } of made) { b.model.removeFromParent(); live.remove(g); b.isFar = true; CR.setFar(b, false); for (const m of [...b.near, ...b.far]) m.castShadow = false; CR.cull(b, true); } };
    }

    /* ---------- the way in and out ---------- */
    // Below lies elsewhere (map.js P.under): down a hatch the eyes close, the place at its foot is made ready, and they open there.
    let passage = null; const passing = () => passage !== null;
    function pass(h, down) {
      if (passage) return null; const to = down ? h.down : h.up; lid(h.x, h.z);
      return passage = { x: to.x, z: to.z, yaw: to.yaw || 0, down, ready: (plain && loaded ? plain.prepare(to.x, to.z) : Promise.resolve()).catch(() => {}), done() { passage = null; hereT = 0; } };
    }
    let used = null, usedAt = -1, usedX = 0, usedZ = 0;
    // (asked for every frame: worked out anew when the survivor has moved, or a fifteenth of a second later)
    function usableHere(p) {
      if (vis === usedAt || vis - usedAt < .066 && Math.abs(p.x - usedX) + Math.abs(p.z - usedZ) < .3) return used; usedAt = vis; usedX = p.x; usedZ = p.z; if (st.stage === 'gone' || passage) return used = null;
      return used = usable(S, st, world, p, env.local().yaw);
    }
    // A use: a hatch moves only you (it answers where to); everything else is the host's to decide. The doors beside a door go with it.
    function useNow(id) {
      const s = String(id), i = s.indexOf(':'), kind = i < 0 ? s : s.slice(0, i), rest = s.slice(i + 1); if (kind === 'down' || kind === 'up') { const h = S.hatches[rest | 0]; return h ? pass(h, kind === 'down') : null; }
      if (!authoritative) return false; const ev = use(S, st, id); usedAt = -1;
      for (const e of ev) {
        if (e.type === 'open' || e.type === 'shut') { const v = e.type === 'open' ? 1 : 0, d = doorAt(rest); setDoor(rest, v); if (d) for (const o of doorsNear(world, d.x, d.z, 4)) if (o.id !== d.id && (st.doors.get(o.id) || 0) !== v && st.doors.get(o.id) !== 2 && twins(d, o)) setDoor(o.id, v); }
        present(e, true);
      }
      if (ev.length) power(st, world); return ev.length > 0;
    }
    // Two leaves that meet in the middle of one doorway.
    const twins = (a, b) => { const w = 2 * mid(a), v = 2 * mid(b); return Math.hypot(a.x + Math.cos(a.yaw) * w - b.x - Math.cos(b.yaw) * v, a.z - Math.sin(a.yaw) * w + Math.sin(b.yaw) * v) < .3; };
    function label(id) {
      const s = String(id), i = s.indexOf(':'), k = i < 0 ? s : s.slice(0, i), rest = s.slice(i + 1);
      return k === 'fuse' ? 'TAKE FUSE' : k === 'sealed' ? 'SEALED · NO POWER' : k === 'map' ? 'TAKE THE MAP' : k === 'key' ? 'TAKE THE KEY' : k === 'breaker' ? 'THROW THE BREAKER' : k === 'flare' ? 'LIGHT THE FLARE' : k === 'mast' ? 'POWER THE MAST'
        : k === 'down' ? 'CLIMB DOWN' : k === 'up' ? 'CLIMB UP' : k === 'door' ? lockedDoor(S, st, rest) ? 'LOCKED' : st.doors.get(rest) ? 'CLOSE' : 'OPEN' : '';
    }
    const status = () => ({ stage: st.stage, fuses: fusesTaken(st), need: FUSES, hold: st.hold, holdFor: holdFor(st), evacLeft: Math.ceil(st.evacLeft), roll: st.roll.open > 0 ? Math.ceil(st.roll.open) : 0, rollIn: st.roll.next === Infinity ? null : Math.max(0, Math.ceil(st.roll.next)), rolls: st.roll.n, marked: st.marked.map(m => m.id),
      map: !!st.map, key: !!st.key, breaker: !!st.breaker, flares: count(st.flares), landed: st.landT >= LAND, settled: !!st.settled, aboard: st.aboard.slice(), away: riding(), rideFor: st.stage === 'gone' ? st.goneT : 0, objective: objective(S, st), doors: st.doors.size, broken: [...st.doors.values()].filter(v => v === 2).length, enemies: bodies.filter(e => e.state !== 'dead' && e.type !== 'mimic').length, mimic: !!mimicOut(), boss: butcher && butcher.state !== 'dead' && bodies.includes(butcher) ? { hp: Math.max(0, butcher.hp), max: butcher.max, down: butcher.state === 'down' } : null, to: way(), area: here });
    // The way to the next errand: the thing itself, or the hatch that is nearest on the way there. Metres as the crow flies; 0
    // where there is nothing to walk to, or while one does not know where (without the map from the bus only that is known).
    const goal = { x: 0, z: 0, on: false };
    function way() {
      const o = objective(S, st), to = o.target, m = env.local(), under = isUnder(m.z); goal.on = !!st.map || o.n === 1; if (!goal.on || st.stage === 'gone') return 0; goal.x = to.x; goal.z = to.z; let far = gap(goal, m);
      if (to.under !== under) { far = 1e9; for (const h of S.hatches) { const p = under ? h.down : h, q = under ? h : h.down, d = gap(p, m) + gap(q, to); if (d < far) { far = d; goal.x = p.x; goal.z = p.z; } } }
      return st.stage === 'call' ? 0 : Math.round(far);
    }
    // The map: that, then what the map from the bus shows: fuses, hatches, the pad; while the roll is called every lit house about
    // (on the small map only: on the wide one the houses of two streets run together into one shape), and while the mast calls the
    // two on the square.
    const marksLit = [];
    function mapMarks({ mark, dot, inside, wide: big }) {
      const m = env.local(), under = isUnder(m.z); if (st.map) for (const h of S.hatches) { const p = under ? h.down : h; if (inside(p.x, p.z)) dot(p.x, p.z, big ? 1.4 : 2.2, '#8fb0b8'); }
      if (st.map && !under) for (const f of S.fuses) if (!f.deep && !st.fuses[f.id] && inside(f.x, f.z)) dot(f.x, f.z, 2.6, '#f3cf7a');
      if (st.roll.open > 0 && !under && !big) { litNear(world, m.x, m.z, 120, marksLit); for (const l of marksLit) if (inside(l.house[0], l.house[1])) dot(l.house[0], l.house[1], 2, '#ffd9a0'); }
      if (st.stage === 'call') for (const h of S.stand) if (gap(h, S.mast) < 70) dot(h.x, h.z, 2.6, '#ffd9a0');
      if (st.stage === 'evac') dot(S.pad.x, S.pad.z, 4, '#96eac5'); way(); if (goal.on) mark(goal.x, goal.z, '#ffffff', 4.5);
    }

    return {
      load, build, free, ahead: () => P.ahead(quality(), KIND_IDS.filter(k => KINDS[k].model && HC).map(k => HC.file(KINDS[k].model, quality() === 'low' ? 'low' : 'high'))), update, trace, hit, laser, bodyBlocks, frameHead, frame, apply, report, applyHits, adopt, clearEnemies, prewarm,
      stopSound() { sound?.stop?.(); }, show: () => setShown(true), hide: () => setShown(false), keepSky() { if (shown) { useLight(true); shadeX = 1e9; } }, guest(on) { guestBuild = !!on; },
      // An open world, as the game knows one (docs/REALMS.md).
      open: P, drives: true, get world() { return world; }, get nav() { return nav; }, sight: 34, mapNear: 95, mapWide: 520, mapMarks, camera, get cinematic() { return riding(); }, skip() { if (riding() && authoritative) st.goneT = RIDE; },
      get darkness() { return .92; }, weather: DRY, get life() { return scenery.life || null; }, get sky() { return scenery.sky || null; }, get plain() { return plain; }, get ground() { return scenery.ground || null; }, get sound() { return sound; },
      startle(x, z, r) { scenery.life?.startle?.(x, z, r); }, floorAt, wade: p => waded(p.x, p.z, .4), footing(x, z) { sound?.step?.(x, z); return P.footing(world, x, z); },
      resolve: (p, r) => world && world.resolve(p, r), blocks: (x, y, z) => !!world && world.blocks(x, y, z), clear: (ax, az, bx, bz) => eyesMeet(ax, az, bx, bz), prepare: (x, z) => plain && loaded ? plain.prepare(x, z) : Promise.resolve(),
      usable: usableHere, reaches: (id, p, slack = 1.5) => usable(S, st, world, p, null, String(id), slack) === String(id), use: useNow, label, passing,
      objective: () => objective(S, st), leaving: () => leaving(st, me()), carries: id => !!st && carries(st, id), atBack: (p, slack) => !!st && atBack(S, st, p, slack), get flown() { return !!st && !!st.flown; }, inLight: () => here.lit, area: () => here, status, layout: () => S, quest: () => S, fuseList: () => S.fuses.map(f => ({ ...f, taken: !!st.fuses[f.id] })),
      enemies: () => bodies.filter(e => e.state !== 'dead' && e.state !== 'down' && e.type !== 'mimic'), bodies: () => bodies, creep: () => false,
      qaSpawn: (type, x, z, state = 'roam', name = '') => authoritative && KINDS[type] ? spawn(type, x, z, 0, state, name) : null,
      // QA: jump the night forward ('quest', 'fuses', 'call', 'evac', 'flares', 'land', 'board', 'roll', 'lurk', 'knock', 'butcher'), or freeze its timers ('calm').
      cheat(what) {
        if (!authoritative) return; const all = l => { for (const id of l) useNow(id); }, hurry = () => { for (const e of step(S, st, world, { dt: .01, targets: lastTargets })) present(e, true); };
        if (/^(quest|fuses|call|evac)$/.test(what)) all(['map', 'key', 'breaker']); if (/^(fuses|call|evac)$/.test(what)) all(['fuse:0', 'fuse:1', 'fuse:2', 'fuse:3']); if (/^(call|evac)$/.test(what)) all(['mast']);
        if (what === 'evac') { st.hold = 999; hurry(); } if (what === 'flares' || what === 'land') all(['flare:0', 'flare:1', 'flare:2']); if (what === 'land') { st.landT = LAND - .01; hurry(); } if (what === 'board') { st.boardT = 9; hurry(); }
        if (what === 'roll') st.roll.next = .01; if (what === 'lurk') st.lurk = .01; if (what === 'knock') return mimicWaits(lastTargets); if (what === 'butcher') sendButcher(lastTargets);
        if (what === 'calm') { st.roll.next = st.lurk = st.mimic = spawnT = waveT = mimicT = 1e6; queue.length = 0; }
      },
      get state() { return st; }, get shown() { return shown; }, get loaded() { return loaded; }
    };
  }

  return Object.freeze({ FUSES, HOLD, EVAC, FLARES, LAND, RIDE, PAD_R, ROLL, PLACE, PACE, AMBUSH, SIEGE, LURK, MIMIC, WAKE, WAY, USE_REACH, STAGES, NOISE, KINDS, KIND_IDS, STATES, BUTCHER, butcherOf, START: P.START, plot, within, lampOver, inLight, litNear, doorsNear, midX, midZ, initialState, holdFor, windowFor, linger, fusesTaken, objective, power, lockedDoor, prey, sill, step, usable, use, carries, leaving, atBack, create });
});
