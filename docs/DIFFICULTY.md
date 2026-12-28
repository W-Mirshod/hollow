# How hard each level is

Four levels, each clearly harder than the one before: easy, advanced, hard, nearly impossible (it can be won, but only just).
Hard means **more to think about**, not more health to shoot through: groups that come together and from several sides, less rest,
less medicine and ammunition, a boss with more in hand. The difficulty belongs to the **place in the run**, never to a map: move a
map and it takes the numbers of its new place.

The table is `public/difficulty.js`. Order now: 1 The Eclipse, 2 the night town, 3 Blood Eclipse, 4 The Hollow Heart.

## What boss asked for

| | 1 Easy | 2 Advanced | 3 Hard | 4 Nearly impossible |
| --- | --- | --- | --- | --- |
| monsters out at once (more for each partner) | 8 | 9 | 12 | 16 |
| on a phone (never more than today) | 8 | 6 | 8 | 6, but the next come sooner |
| how they come | one at a time, from one side | in pairs, front and back | groups of three, three sides | groups of up to five, all round |
| rest after a big fight | 16 s | 10 s | 6 s | 3 s |
| a hit takes, against the game before the levels | 0.7 | 0.8 | 1.1 | 1.6 |
| and so much more with one, two, three partners | - | 30, 40, 45 % | 50, 67, 75 % | - |
| the boss: health, and one blow (of 100) | 60, 28 | 75, 36 | 140, 58 | 250, 80 |
| what the boss does | comes alone and slowly, gives you time | comes back for you, with a pair at its side | calls a group at half health, gets up sooner | calls groups again and again, hunts you to the way out |

No price is in this table: whatever the store sells costs the same on every level (boss, 2026-12-28). A level is made harder or easier with the numbers above, never with a price.
Health is for sale; nothing that heals lies about, and everybody is whole again, for nothing, as a level begins and as its boss comes.
Rounds come from the store too; the pistol never runs out. (The older rules, `?store=0`, still lay out medicine and ammunition by `packs`, `heal`, `ammo` and `rounds`.)

"Out at once" is for the big fights of a level (a ritual, the lens, the mast, a wave of the night). On the way between them a map keeps to about half of it.
The horde that ends The Eclipse is a set piece and stands outside "out at once": 100 today, 60 as level 1.
The Follower's rule does not change on any level: ten shots in the head, nothing else.

## The ruler

`node scripts/difficulty/measure.mjs` sends the same middling survivor (`player.mjs`) through every map's whole story. How often it wins, alone:

| level | wins | arrivals a minute in the main fight |
| --- | --- | --- |
| 1 | 95 % or more | about 10 |
| 2 | 65 to 85 % | about 16 |
| 3 | 35 to 55 % | about 24 |
| 4 | 8 to 22 % | about 34 |

The wins are the goal, the arrivals only a guide. Two survivors together: within 15 points of one. A phone's caps (`--low`): the same bands.
The survivor's own numbers (`SKILL`) are one for all maps: no map changes them.

### First version, 2026-12-25 (guns, rounds and medicine lying about)

How often the middling survivor gets through, alone, in % (the whole table before: `measure.mjs --plain`):

| level | before | now |
| --- | --- | --- |
| 1 The Eclipse | 4 | 95 |
| 2 The night town | 92 | 63 to 65 |
| 3 Blood Eclipse | 100 | 48 |
| 4 The Hollow Heart | 83 | 13 to 19 |

Known and open: four survivors have it easier than one on The Hollow Heart (about 55 %) and a phone's caps make place 2 easier on Blood Eclipse;
the town is not winnable at place 4 and the Heart was only tuned for places 2 to 4. That matters when a map moves.

### With the score store, 2026-12-27

Guns, rounds, armour, cars and helicopters come from the store (`public/store.js`) and are paid with what the dead of a level are worth, so a level is as
hard as what one can buy by then. The table keeps the level's part of it: `purse` (points for a run that starts there), `armor` (its price there) and
`mates` (blows land harder with partners, because everybody earns and whoever falls is helped up). How often the middling survivor gets through, in %:

| level | alone | two | four | a phone's caps | started there | a very good player (`--skill expert`) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 The Eclipse | 95 | 92 | 88 | 94 | 95 | 98 |
| 2 The night town | 61 to 68 | 80 | 70 | 88 | 60 | 69 |
| 3 Blood Eclipse | 48 to 65 | 67 | 100 | 50 | 46 | 100 |
| 4 The Hollow Heart | 16 to 33 | 8 | 10 | 15 | 25 | 75 |

A won level pays about 5,600, 3,100, 7,600 and 9,300 points. Ten to forty runs a number, so any of them can be ten points off.

Known and open: four survivors, and a very good one alone, never lose Blood Eclipse, and the very good one wins the Heart more often than without the
store (about 44 %). Tried on the Heart, 12 to 36 runs each: monsters with 30 % more health, harder blows, a faster stream, more of them standing at once, a
Mother with 420 health or shorter pauses. None took the very good one below 65 %, and more of them at once left the middling one 6 %. Armour for 5,000 or
7,000 does the same (8 and 6 % against 69 and 64 %). Seven of the very good one's nine losses (36 runs) were to the Mother, so she is where to look next.

The survivor comes with what it carried out of the level before. `measure.mjs --run --kits kits.json` plays whole runs and writes that down,
`--kits kits.json` with a level's name plays that level with it. `--what-if '{"armor":1500,"shade":80,"3":{"mates":0.5}}'` tries other prices, bounties or
numbers of a tier without touching a file, `--old` plays without the store.

## What the game already does (game.js, the lead's)

A blow's strength and the pause after it, creatures' speed (inside `ctx.pace`: do not add it again), quiet on arrival, the store. With `?store=0` also medicine,
ammunition boxes and rounds, laser charges, The Eclipse's refill. A level module does nothing for these but say when its boss comes and falls (`env.onBoss`).

## What a level module does

It is told its tier in `env.tier()` (at any time, also in `build`) and in `ctx.tier` (every `update`). Without one it uses `D.PLAIN`, which is the game as
it was: **with `PLAIN` nothing may change**, because the co-op night in the town is played off the route with it, and the old tests hold it.

```js
const D = typeof module === 'object' ? require('./difficulty.js') : root.HollowDifficulty;   // in the module's factory line
D.crowd(tier, own, low, players)      // how many at once; own: the map's number for this machine and these players
D.boss(tier, { hp, damage }, players) // the boss, by its place
D.sides(tier, n, a)                   // from which ways a group of n comes, the first from `a` (radians)
const tide = D.tide(tier)             // tide.step(dt, load) -> 1 send them, 0 rest; tide.wake() when the story wants a fight
tier.tempo tier.group tier.health tier.senses tier.react tier.rests tier.tricks
```

- A group arrives together: `1..tier.group` bodies placed by `D.sides`, seconds between groups divided by `tier.tempo`, none while the tide rests.
- Each map has three **tricks** (its brief names them): the first is awake from tier 2, the second from tier 3, the third at tier 4 (`tier.tricks >= n`). A trick is seen or heard before it hurts.
- Everything is decided by the host. A guest is told by what the frames already carry; a new field goes at the end of a frame.
- Players' share stays as it is today, on top of the tier.
- Phones: no more bodies than today, no new light, material or shader, nothing allocated in a frame's path. A creature that must be ready is made behind the curtain (`prewarm`).
- What must always be there: an ammunition box marked `[x, z, true]` is never left out, and a level's own `tins: [{ x, z }]` always lie there.
- Nobody is ever trapped: nothing appears nearer than today's least distance, and whoever runs can still outrun them.
- `?tier=1` to `?tier=4` plays any level as that one. `HollowTest.tier()` says which.
