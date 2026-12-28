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

### With the score store, first prices, 2026-12-27

Everything came from the store and was paid with what a run had earned; armour cost 1,000 to 4,000 by the level, and health was not for sale. The middling
survivor alone got through in 95, 61 to 68, 48 to 65 and 16 to 33 % of tries, a very good one in 98, 69, 100 and 75 %.

### Money that stays, 2026-12-28

Boss: health in the store, one price on every level, and much higher prices, because money and guns now stay with a player (README, "Names and money"). So how
hard a level is depends on what somebody owns by then. The goals above are for a **new player's first run**: nothing but the sidearm at the start, and after a
lost try the same level again with what is left. `--run --runs 12 --tries 4`, in % of tries:

| level | goal | new player's first run | arrives with |
| --- | --- | --- | --- |
| 1 The Eclipse | 95 | 86 of 14 tries; 100 of 32 played by itself | the sidearm |
| 2 The night town | 65 to 85 | 80 | a first gun, about 1,800 |
| 3 Blood Eclipse | 35 to 55 | 42 | the same gun, about 2,800 |
| 4 The Hollow Heart | 8 to 22 | 10 | the same gun, about 2,500 |

(Level 1's 86 % was measured with blows of .65 and a tempo of .7, which did not help and were not kept.)
Two of them together, with the same things, 8 runs each: 75, 50 and 13 % on levels 2 to 4; four: 63, 100 and 0 %.

What a level is like with better things, 12 runs each, before levels 2 and 3 were made milder and at dearer prices for health (2,000) and armour (3,000):

| owns | level 2 | level 3 | level 4 |
| --- | --- | --- | --- |
| the sidearm | 8 | 0 | 0 |
| submachine gun | 42 | 25 | 0 |
| carbine, armour | 67 | 50 | 0 |
| light machine gun, armour | 67 | 100 | 17 |
| all of the big ones, 20,000 to spend | 92 | 100 | 100 |

- A first try at prices ten times as high left new players stuck: 17 % on level 2 and none on level 3. First guns must be within reach of what level 1 pays
  (about 5,300); then a level's own numbers do the rest. That is why the first guns cost about three times what they did and the big ones five.
- A won run pays about 25,000. Rounds, health and armour take most of what a level pays while somebody is still weak, so a big gun takes several runs.
- Known and open: whoever owns every big gun walks through level 4. Four survivors never lose Blood Eclipse and hardly win the Heart. Not measured on real people.

The survivor comes with what it owns by then. `--careers 3` follows one through three runs. `measure.mjs --run --kits kits.json` plays whole runs and writes that down,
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
