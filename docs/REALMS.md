# Open worlds

The Eclipse, Blood Eclipse, The Hollow Heart and the night town are kilometres wide. None of them exists as a whole: the
country is a set of rules, made block by block (128 m squares) from the run's seed as someone comes near, the same on every
machine. Everything they share lives in `public/plain/`; what is particular to one lives in its own folder and its own
level module.

| world | id | its own files | the level's story |
| --- | --- | --- | --- |
| The Eclipse | `plain` | `public/plain/{parts,crown,landmarks,lands-*,ground,sky,life}.js` | `public/eclipse.js` |
| Blood Eclipse | `helion` | `public/helion/` | `public/bloodeclipse.js` |
| The Hollow Heart | `abyss` | `public/abyss/` | `public/heart.js` |
| Who is alive? | `town` | `public/town/` | `public/city.js` |

## The shared engine

| file | what it does |
| --- | --- |
| `world.js` | `HollowPlain.realm(def)` makes a world of its own: its corners, border, gates, roads, lands, ground masks. `P.world(seed)`: blocks, collision, sight, lamps and doors that the story changes. Also runs as the worker that makes blocks beside the game. |
| `light.js` | Lamps that light the ground, walls, things and bodies they can see, and nothing behind a wall. Baked per block in the worker; one light in the shader however many lamps there are. |
| `stream.js` | `P.stream(env)`: draws what is near (one draw for all shapes of a material; what is big and close says how far away it is before anything is painted, so that nothing behind it costs a pixel), `prepare`, `fill`, `move` (doors), `free`. `P.ahead(quality)`: only fetches the files. |
| `floor.js` | `P.floor(env, def)`: layered ground from the masks, wet, with the lamps' shine in it. |
| `horizon.js` | `P.horizon(env, opts)`: the far things as silhouettes. Pictures: `PLAIN_REALM=<id> node scripts/plain/sky.mjs outlines`. |
| `nav.js` | `P.nav(world)`: how creatures walk round walls and through doors. |
| `chart.js` | `P.chart(world)`: border, roads, walls and places on the survivor's map. |

The full contract of each is the comment at its head. `tests/realms.test.js` holds the engine to it for a small world that is
not the plain, `tests/plain.test.js` for the plain.

A tool that every world should have is added with `HollowPlain.tool(P => ({ name: ... }))`, with a second argument `true`
when the worker needs it too.

## A world of many files

A world is written in as many small scripts as is pleasant to work in. They travel as one: `public/<id>/all.js` only names
them, in the order they run (`map.js` first), and `server.js` sends all of them for it, one behind the other. That one name
goes into `BOOT_ORDER` (boot.mjs) and `index.html`; the workshop's viewer reads the same list. In node it loads them too:

```js
// The Hollow Heart's world, in the order it is put together.
//= map.js skulls.js wax.js
//= vault.js floor.js air.js
if (typeof module === 'object') for (const [, l] of require('node:fs').readFileSync(__filename, 'utf8').matchAll(/^\/\/= (.+)$/gm)) for (const f of l.trim().split(/\s+/)) require('./' + f);
```

The worker runs the same file: nothing in it may touch the page (`document`, `window`) while it loads.

## What the game asks of a level

`game.js` treats a level as an open world as soon as the object its module's `create()` returns has `open`.

| field | |
| --- | --- |
| `open` | its realm. Gives the level the wide map, its limits, its own light (clarity.js stays out), the curtain it opens behind |
| `world` | `P.world(seed)`, once built. Loose supplies are its blocks' `loot` |
| `resolve`, `blocks`, `bodyBlocks`, `trace`, `hit`, `enemies` | as for every level with a world of its own |
| `load`, `prewarm`, `show`, `hide`, `keepSky` | as The Eclipse has them. `prewarm()` draws once everything the level may ever draw: whatever is missing there will stutter in a fight |
| `ahead()` | fetches its files while the level before is played |
| `free()` | the level is left: gives its memory back. `load()` and `show()` bring it all again |
| `darkness` | 0 to 1: the film look and the cars' headlights follow it |
| `weather` | what differs from open country in `weather.mjs` (`{ start: 'drizzle', cloud: .4, thunder: .5 }`; `rain: false` for none). No drop falls under a part's `roof`, and it sounds muffled there |
| `drives` | cars and helicopters run here |
| `cinematic`, `camera()`, `skip(s)` | the level's own camera has the survivors |
| `nav`, `sight` | the Follower walks by it, and sees this far (44 m) |
| `startle(x, z, r)` | a shot was heard |
| `floorAt(x, z)` | metres the ground underfoot looks higher or lower than the flat one everyone walks on |
| `footing(x, z)` | what a step sounds like: `grass`, `wood`, `carpet`, `metal` |
| `life` | `{ loot, collected(x, z) }`: the glints it draws over supplies |
| `mapNear`, `mapWide`, `mapMarks(m)` | the map's reach in metres, and the level's marks on it: `m` = `{ ctx, mark, dot, inside, at, k, range, wide }` |

In `game.js`, a level's `xLevel()` creates it with `unseeded(() => HollowX.create(openHooks({ ... })))` and its `buildX()` is
`clearOpen()`, then `unseeded(() => world.build(worldSeed))`, then `stockOpen({ vehicles, pumps, armory, crates, ammo, lasers })`.
(`unseeded`: three.js names its objects with `Math.random`, which is the seed's while a level is built. Built twice from one
seed, a lamp and a picture once got the same name, and the shader broke.)

## Rules that keep it fast

- Nothing is made, compiled or uploaded in a frame of play: blocks in the worker, shaders behind the curtain.
- One material per surface set, one draw per material and distance. A new shape costs triangles, not draws.
- The number of lights never changes while a level is played.
- No object is allocated in a frame's path.
- The shapes travel light: `slim.mjs` thins them (tables in `scripts/<id>/slim-tables.mjs`), then `pack.mjs` writes `kit.glb`
  (14 MB at most; over 16 the server neither compresses nor stamps it) and `kit_lo.glb`, all a phone loads.
- A sky that has a colour in every direction gives it to the far towers by itself (`P.haze(env)`); for everything else the
  level sets `scene.fogNode` to its fog node in `show()` and takes it away in `hide()`. Weather and Blood Moon bend
  `scene.fog`, so that node reads its colour and density by reference.
- Measure: `PLAIN_REALM=<id> node scripts/plain/measure.mjs`, look: `PLAIN_REALM=<id> node scripts/plain/view.mjs`.
