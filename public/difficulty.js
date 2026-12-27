/* How hard each level is, by its place in the run (1 to 4) and never by its map: a map that moves to another place takes
 * that place's numbers. The plan behind them is docs/DIFFICULTY.md.
 *   at(place)              the tier of the level played place-th (1 to 4; beyond either end, the nearest)
 *   crowd(tier, own, low, players)   how many may be about at once; own: the map's own number, which a weak machine never exceeds
 *   boss(tier, own, players)         { hp, damage } of the level's boss; own: the map's own
 *   hurt(tier, players)    what every blow is multiplied by
 *   share(list, part)      an even part of a list laid out in order, always with its first
 *   pack(ix, iz, seed, o)  the tin of medicine in one square of the grid, or null
 *   sides(tier, n, a, r)   from which way each of a group of n comes, the first from `a` (radians)
 *   tide(tier)             the breathing of a fight: it builds, peaks, and leaves a rest
 * Pure and renderer-free, shared with the tests and scripts/difficulty. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowDifficulty = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  // What game.js does by itself with a tier:
  //   hurt     a creature's blow, times this            breath   seconds after a blow in which no other lands
  //   mates    and by so much more with a partner (hurt()): everybody earns for the store, and whoever falls is helped up
  //   speed    creatures' speed, times this (it comes to a level inside ctx.pace, with the Blood Moon's: do not add it again)
  //   grace    quiet seconds on arrival
  //   packs    part of the medicine tins that lie about  heal     health one gives     back  seconds until it is there again (0: never)
  //   ammo     part of the ammunition boxes laid out     rounds   what a box gives, times this
  //   refill   The Eclipse's night: seconds until a box taken is there again (0: never)
  //   lasers   part of the laser charges laid out
  //   purse    points for the store (store.js) when a run is started here, on a level it would have come to by itself
  //   armor    what armour costs there: nothing else that is for sale keeps one alive, so it grows dearer
  // What each level's own module does with it:
  //   most     how many may be about at once (through crowd())     tempo    how fast new ones come: divide the seconds between them
  //   health   a creature's health, times this
  //   boss     what the level's boss can take, and what its blow does to a survivor in the end (through boss())
  //   rests    a boss that gets up again stays down this part of its time
  //   senses   how far they see and hear, times this               react    seconds between blows, how long they stare or falter, times this
  //   sides    from how many sides a group comes                   group    how many come together, at most
  //   calm     seconds of rest after a peak (tide)                 tricks   which of the level's tricks are awake (0 to 3)
  const make = o => Object.freeze(o);
  // The game as it was before levels had a difficulty: what a level module falls back on when it is told nothing.
  const PLAIN = make({ place: 0, name: '', hurt: 1, mates: 0, breath: 1.05, speed: 1, grace: 10, packs: 1, heal: 45, back: 20, ammo: 1, rounds: 1, refill: 40, lasers: 1, purse: 2500, armor: 1500,
    most: 0, tempo: 1, health: 1, boss: null, rests: 1, senses: 1, react: 1, sides: 1, group: 1, calm: 0, tricks: 0 });
  const TIERS = Object.freeze([
    make({ place: 1, name: 'Easy', hurt: .7, mates: 0, breath: 1.35, speed: .92, grace: 14, packs: 1, heal: 45, back: 20, ammo: 1, rounds: 1.25, refill: 30, lasers: 1, purse: 0, armor: 1000,
      most: 8, tempo: .75, health: .9, boss: make({ hp: 60, blow: 28 }), rests: 1.3, senses: .8, react: 1.3, sides: 1, group: 1, calm: 16, tricks: 0 }),
    make({ place: 2, name: 'Advanced', hurt: 1, mates: .3, breath: 1.05, speed: 1, grace: 10, packs: .65, heal: 40, back: 45, ammo: .85, rounds: 1, refill: 50, lasers: 1, purse: 4500, armor: 1500,
      most: 10, tempo: 1, health: 1, boss: make({ hp: 90, blow: 42 }), rests: 1, senses: 1, react: 1, sides: 2, group: 2, calm: 10, tricks: 1 }),
    make({ place: 3, name: 'Hard', hurt: 1.25, mates: .5, breath: .95, speed: 1.05, grace: 8, packs: .5, heal: 40, back: 60, ammo: .75, rounds: .9, refill: 70, lasers: .7, purse: 5000, armor: 2500,
      most: 13, tempo: 1.25, health: 1.05, boss: make({ hp: 140, blow: 58 }), rests: .8, senses: 1.15, react: .85, sides: 3, group: 3, calm: 6, tricks: 2 }),
    make({ place: 4, name: 'Nearly impossible', hurt: 1.6, mates: 0, breath: .85, speed: 1.1, grace: 6, packs: .35, heal: 35, back: 0, ammo: .6, rounds: .8, refill: 0, lasers: .5, purse: 9500, armor: 4000,
      most: 16, tempo: 1.55, health: 1.1, boss: make({ hp: 250, blow: 80 }), rests: .6, senses: 1.3, react: .7, sides: 4, group: 5, calm: 3, tricks: 3 })
  ]);
  function at(place) { const n = Math.round(Number(place)); return TIERS[Math.max(1, Math.min(TIERS.length, Number.isFinite(n) ? n : 1)) - 1]; }

  // own: what the map had for this machine and so many players. A phone draws no more bodies than it did: there a harder level
  // sends the next one sooner (tempo) instead.
  function crowd(tier, own, low = false, players = 1) { if (!tier.most) return own; const n = Math.min(22, tier.most + 2 * (Math.max(1, players) - 1)); return low ? Math.min(own, n) : n; }

  // (the second survivor counts whole, the third a third of that, the fourth a sixth: no common creature strikes harder than the boss)
  function hurt(tier, players = 1) { return tier.hurt * (1 + (tier.mates || 0) * 2 * (1 - 1 / Math.max(1, players))); }

  // The boss grows with the level, not with the map it happens to stand on. own: { hp, damage } for one survivor; more of them
  // make it tougher as before (each adds `each`). damage is what the creature deals before game.js adds the tier's `hurt`.
  function boss(tier, own, players = 1, each = .4) {
    const more = 1 + each * (Math.max(1, players) - 1), b = tier.boss; return b ? { hp: Math.round(b.hp * more), damage: b.blow / hurt(tier, players) } : { hp: Math.round(own.hp * more), damage: own.damage };
  }

  // Every machine keeps the same ones, and they stay spread over the whole way. One marked [x, z, true] is never left out.
  function share(list, part) { return part >= 1 ? list.slice() : list.filter((v, i) => v[2] === true || Math.ceil((i + 1) * part - 1e-9) > Math.ceil(i * part - 1e-9)); }

  // Medicine lies in a grid of squares, one tin in some of them. hash(ix, iz, k, seed): 0 to 1 (HollowPlain.hash); some: the
  // part of the squares that have one before the tier's own `packs`. Harder tiers keep some of the easier ones' tins.
  const GRID = 14;
  function pack(ix, iz, seed, { hash, some = 1, tier = PLAIN }) {
    if (hash(ix, iz, 73, seed) > some * tier.packs) return null;
    return { id: ix + ',' + iz, x: (ix + .2 + hash(ix, iz, 71, seed) * .6) * GRID, z: (iz + .2 + hash(ix, iz, 72, seed) * .6) * GRID };
  }

  // The first comes from `a`; the others from as many sides as the tier has: the one opposite first, then the flanks.
  const WAYS = Object.freeze([0, .5, .25, .75]);
  function sides(tier, n, a = 0, rand = Math.random) {
    const out = [], of = Math.max(1, Math.min(WAYS.length, tier.sides));
    for (let i = 0; i < n; i++) out.push(((a + WAYS[i % of] * TAU + (rand() - .5) * .5) % TAU + TAU) % TAU);
    return out;
  }

  // The breathing of a fight. step(dt, load): load is how full the fight is, 0 to 1 (those near over how many there may be).
  // Returns how fast new ones may come now: 1 while it builds, 0 in the rest. It peaks when `load` has been over .8 for
  // PEAK seconds, or has built for LONG; the rest lasts until most of them are dead and the tier's `calm` has passed.
  const PEAK = 9, LONG = 75;
  function tide(tier) {
    let phase = 'build', t = 0, full = 0;
    return {
      get phase() { return phase; },
      step(dt, load) {
        t += dt;
        if (phase === 'build') { full = load > .8 ? full + dt : Math.max(0, full - dt); if (tier.calm > 0 && (full > PEAK || t > LONG)) { phase = 'rest'; t = 0; full = 0; } }
        else if (load > .3) t = Math.min(t, tier.calm * .5); else if (t >= tier.calm) { phase = 'build'; t = 0; }
        return phase === 'build' ? 1 : 0;
      },
      // The story wants a fight now (a bell, a lit lens): the rest is over.
      wake() { phase = 'build'; t = 0; full = 0; }
    };
  }

  return Object.freeze({ PLAIN, TIERS, GRID, at, crowd, hurt, boss, share, pack, sides, tide });
});
