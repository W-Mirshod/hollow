# Helion, the city under the standing sea

Level 3, Blood Eclipse, rebuilt from nothing: a white holy city on ten kilometres of dry sea floor, made block by block as one walks, closed by a wave that never fell. In this order: **it never stutters, it looks like a film, it is never the same twice.**

**`docs/ECLIPSE_PLAIN.md` holds for Helion too**: how a part is made, how a land is furnished, budgets, precision, house rules. Read it first. This file says what is different and what Helion is.

## The place

Helion worshipped the sun. On the day of the eclipse its priests stopped the sun over the city with three great mirrors, so that it would never be dark. The sea, which goes where the sky tells it, stood up all round the horizon and never fell. The city drowned, the city dried. Everyone who knelt that day still kneels, turned to salt, facing the sun. The moon has been sliding over that stopped sun ever since, a little more each hour.

The survivor comes down the Pilgrims' Stair in the south. Straight ahead, thousands of kneeling backs, a white avenue, an altar with a bronze eye hung over it, a bronze gate, and behind and above all of it **a wave up to 300 m high, frozen as it breaks over the city, with a black sun standing on its lip.** That one picture is the level. Everything else serves it.

**The look: ivory, black, one red.**
- Everything men made is white: marble, lime plaster, salt. It is what makes the level readable without a torch, under any sky.
- The sun stands low in the north and burns red-orange behind the moon. Whoever walks north sees everything from its shaded side, in soft ivory-grey, **edged with a thin line of blood red**. Whoever looks back south sees the whole city lit like embers. Shadows are long and point at the survivor.
- Shade is never black and never brown. It is a cool bone grey, filled by the salt's own glow.
- Second colours, sparingly: verdigris (old bronze), gold leaf, the amber of lanterns. Nothing green grows.
- As the eclipse deepens the red goes out of the light and into the sky. At totality the city is moon-pale, the horizon is a ring of dull red evening all the way round, and lanterns are the only warmth.
- At dawn: real gold, a real blue far up, the first the player has seen.

References to have in mind: the Great Wave (its claws of foam), salt flats at Uyuni and the Danakil, ship graveyards of the Aral Sea, the Jantar Mantar at Jaipur (the great sundial: a stair 27 m high in the air, quadrants of marble 15 m in radius), Luxor's avenue, Petra, Santorini and Shibam for the tenements, Fatehpur Sikri, Pompeii's casts, the capuchin crypts, Beksinski, Gustave Dore's Deluge, John Martin's The Great Day of His Wrath, the parting of the sea in old engravings.

**Never:** crosses of any kind (also not in window bars, masts with yards, scaffolds, bracing, graves). A ship's mast is a bare leaning pole. No readable writing: the city writes in *sun signs* (discs, rays, half discs, dots, waves). No real names or logos, no real religion's signs. No woman's or child's voice, no children, no small kneelers. Nothing modern except what the sea brought: two steamers, buoys, an iron crane, wrecked cars.

## Numbers

Metres; x east, z south, **north is -z, and the sun is north**. The Sun Altar is (0, 0). The world is x -5120 .. 5120, z -1024 .. 9216, in blocks of 128 m. Yaw 0 looks north. A part's front is +z.

- **The sun**: straight north on the avenue's axis (azimuth 0), 21 degrees up, direction to it `(0, .3584, -.9336)`. It does not move: the city stopped it. Its disc is .105 rad in radius, twelve times larger than life.
- **The sea's foot** is a rounded rectangle, x +-4860, z -440 .. 9000, corners 1600, with slow bays of some 50 m (none within 500 m of the gate). The wave is 90 to 140 m high; on both sides of the gate it rears up to about 300 m, and dips to 140 m between, where the sun stands. Its lip hangs 25 to 45 m inward (`stand()` in sea.js).
- **The avenue**: x = 0, 14 m wide, marble, straight from the gate to z = 700, then a causeway that sways on south.
- **The cross streets**, 8 m wide, marble: `z = 168` from x -560 to 560, `z = -192` from -430 to 430. **The long streets**: `x = -232` and `x = 240`, z -192 to 560. The mirrors and the Hall of Hours stand where these meet, so the core is a simple grid one can hold in one's head.
- Beyond the core, causeways and cart tracks about every kilometre.

### The core (all of the story; the same in every run, but dressed anew by the seed)

| Place | Where | What |
|---|---|---|
| The Pilgrims' Stair | (0, 436) | Arrival. A broken gate tower and a stair up into the dark. START is (0, 418), yaw 0 |
| The Avenue of Kings | x 0, z 110 to 400 | Small seated kings of stone on plinths every 16 m on both hands, columns behind them, the kneeling multitude beyond |
| Bell Square, mirror 0 | (-232, 168) | In the Shadow Market. A white heliostat tower 24 m tall; the great bell on its frame |
| The Ash Chapel, mirror 1 | (240, 168) | In the Ash Orchard. A heliostat tower grown out of a roofless round chapel |
| The Observatory, mirror 2 | (-232, -192) | A heliostat tower among bronze instruments; a split dome |
| The Hall of Hours | (240, -192) | The great sundial: a stair of white stone 27 m into the air between two quadrants |
| The Sun Altar | (0, 0) | Plaza of 100 m radius. Dais of 7 m, over it the lens: a ring of bronze and gold 14 m across hung 22 m up between two giant bronze arms that rise out of the ground |
| The Wheel | radius 92 round the altar | A ring wall 9 m high, eight gateways 8 m wide at the eight winds; in each a carved slab that rises or sinks as the world turns |
| The Sun Gate | (0, -440) | Bronze doors 9 m clear, 20 m tall, in a white portal 38 m tall under a gold sun ring; behind it a stair up through the parted sea |

The run: stair, mirror 0, mirror 2, altar, mirror 1, altar, gate is about 2.5 km on foot: 12 to 20 minutes with what is in the way.

### The lands (each block of 128 m is one of these)

| id | Name shown | Idea |
|---|---|---|
| `tenement` | The Pilgrims' Quarter | White lime houses of three to five floors, lanes 5 to 7 m wide, arches over them, outside stairs, roof terraces, shrouds on lines, salt drifted to the window sills |
| `market` | The Shadow Market | Squares and lanes of stalls, torn awnings stretched from house to house, strings of lanterns, bales, jars, cages |
| `colonnade` | The Thousand Columns | Forests of columns on paving, some standing, some lying in their drums like cut fruit |
| `dials` | The Garden of Hours | Sundials from knee height to 12 m, all their shadows agreeing |
| `kneeling` | The Kneeling Multitude | Thousands of salt figures in rows, all facing the sun. Some rows have gaps |
| `salt` | The Salt Pans | White polygons to the horizon, brine that mirrors the sky, cones of raked salt, sluices, a dead windpump |
| `harbour` | The Dry Harbour | Quays with nothing below them, ships on their sides, chains thick as a man, anchors |
| `reef` | The Dead Reef | Coral heads taller than a man, fans, tubes, giant clams, ribs of whales |
| `orchard` | The Ash Orchard | White dead olive trees in rows between low walls, grey ash knee deep in the ditches |
| `quarry` | The Idol Quarry | Cut cliffs of white stone in steps, half-born idols still held in the rock, sledges, a crane |
| `tombs` | The Tombs of the Sun Kings | Stepped tombs, obelisks, avenues of lying kings, sealed doors with a gold sun |

**Aqueducts** (not a land: fixed lines, like the pylons of the plain): arches 17 m tall that march for kilometres from the sea to the city. Follow one and one gets home.

**Landmarks out there**, each seen from 600 m and more, each with a cache: the Arena (-640, 780), Fallen Helios (900, 640), the Pharos and the dry quay (1650, 960), the Tomb of the First King (-2400, 900), the Whale (-1250, 1500), the Unfinished Idol (2700, 2300), the Temple of the Wheel (420, 2600), the Brine Mirror (-700, 2900), the Flagship (3400, 1200), Leviathan (-4755, 2700, half out of the Standing Sea), the Orrery (1900, 4300), the Choir of Buoys (-2100, 5200), the Stair to Nothing (120, 6600), the Thousand Suns (-900, 7900).

**Cars** make sense everywhere but in the lanes: the avenue, the cross streets, the plaza and all of the open lands are wide enough, and salt is the best road there is. Pickups stand at the stair's foot, by the Arena, on the quay, at the quarry and in the pans.

## Files and who owns them

| File | What |
|---|---|
| `public/helion/map.js` | the realm: bounds, roads, regions, border, gate, the core's places (`P.PLACES`) |
| `public/helion/parts-<family>.js` | the rows of one family of parts; one owner each |
| `scripts/helion/build/<family>.mjs` | the builders of that family |
| `scripts/helion/surfaces.mjs`, `tiles.mjs` | the eight surfaces of Helion's own and the ground's layers |
| `public/helion/core.js` | the core's landmarks and streets |
| `public/helion/lands-*.js`, `landmarks.js` | the lands; the places far out |
| `public/helion/sea.js` | the Standing Sea |
| `public/helion/sky.js` | black sun, sky, `recipe()`, horizon |
| `public/helion/ground.js`, `life.js` | the ground; what moves |
| `public/bloodeclipse.js`, `public/helion/story-*.js` | the story, its machines and creatures |

A parts file is a UMD like `public/plain/parts.js`: `module.exports = factory(require('./map.js'))` in node, `factory(root.HollowHelion)` in the page. Rows as on the plain: `P.part(name, { size: [w, h, d], solid, far, keep, shadow, macro })`.

Several people work in this checkout at once. **Edit only your own files.** Do not commit, stash, checkout, reset or push, never `git add`: one person does that. Install nothing into the repository.

## The workshop

```
PLAIN_REALM=helion node scripts/helion/build/city.mjs house_a          # build (kit: ../../plain/kit.mjs) into ~/helion-parts
PLAIN_REALM=helion node scripts/plain/view.mjs /tmp/out --parts house_a,house_b --views 25:14,205:8 [--lod 1|2] [--clay]
PLAIN_REALM=helion node scripts/plain/pack.mjs                         # all parts into public/models/helion/kit.glb
```
Look at what you made with the Read tool, near and far, all three levels of detail, from the front and the back, and judge it as an art director: compare with photographs, not with game props. Redo what is only good enough. **A white thing lives by its shadows**: bevels that catch light, deep reveals, undercuts, stains, broken edges; use `shade()` with a reach that suits the size, `warp`, `fbm` tints. A flat white box is a failure.

Surfaces: the plain's twelve (`stone rock wall brick slate planks bark iron bone cloth earth straw`) and Helion's `marble plaster glyph verdigris gold salt coral hull`. Tint 1 is the surface as it is; ivory things want about `[1.0, .97, .9]`, salt-crusted feet `[1.15, 1.13, 1.1]`, tide marks and stains `[.6, .5, .42]`.

**Salt marks everything**: a crust on every foot up to a hand or a knee, drifts on the south side (the sea came from the north and the wind still does), and one level **tide line** on tall things at 6.5 m: below it duller, stained, crusted with barnacles and coral here and there; above it clean.

Triangles as on the plain, or fewer. Write the third level by hand for anything with holes, legs or thin limbs: it must keep the outline and the average colour, and be one to six dozen triangles. **At most 24 kinds of part in one block, so make parts that combine**: one wall used five ways beats five walls.

## The Standing Sea

Glass the colour of black cherries, red where the sun shines through it (thin places: the lip, the ridges), black where it is deep. Veins of frozen foam run up it like marble. Inside, dim and huge, seen as if through dark ice: hulls, whales, chains of drowned giants with their hands on the glass. At the top it curls inward and breaks into claws of ivory foam that never fall. At its foot: a bank of salt, wreckage, spray frozen into thorns.
It answers the eclipse: from the deep stage water runs down it; from the turning it leans further in and groans; at every hiccup it moves; at dawn it falls back, outward, into a white mist, and there is a horizon.

## Life of the level (stages of the eclipse, k 0 to 1)

`0 partial` (k < .34), `1 deep`, `2 turning` (k > .67), `3 totality` (k = 1), `4 dawn` (the sun was freed). Lanterns die district by district with the stages; Shades fear light, now truly: `world.lightAt`. Slabs of the Wheel and of the streets rise and sink; at every stage every place of the story can be reached. Each mirror turned throws a beam as thick as a man from its tower to the lens, seen for kilometres, and wakes the lanterns along its street: a road of light home.

## How the story reaches the stones

Everything below is plain names, so that the core, the lands, the picture and the rules can be written side by side. `state` is the whole story in numbers; the host works it out, partners are told it, and both sides show it the same way.

```
state = {
  k: 0..1            how far the moon has come          stage: 0..4
  dawn: 0..1         from the moment the sun is freed
  mirrors: [a, b, c] 0..1 each: how far it is turned; 1 is burning (P.MIRRORS: bell, chapel, observatory)
  burn: 0..1         all three burn and the lens cuts the moon loose; 1: done
  up: { id: true }   the slabs that stand out of the ground now (P.slabsUp(stage, mirrors, seed), machines.js, pure)
  gate: 0..1         how far the Sun Gate is open
  bell: seconds since the great bell was struck (large: at rest)
  blink: seconds the lamps still gutter after time has slipped (they light nobody's way meanwhile)
}
```

**Doors** (`b.door(id, part, x, z, yaw, s, y)`, put down once by `core.js` and the lands; moved only by `machines.js` through `world.door(id, { yaw, y, x, z, tx, tz, solid, gone })`, whose numbers are added to where the door stands):

| id | part | where it is put down |
|---|---|---|
| `yoke-i`, `dish-i`, `dull-i` | `helio_yoke` y 20, `helio_dish` y 24, `helio_dish_dull` y 24 | on tower i, yaw 0: looking south |
| `crank-i` | `helio_crank` y .8 on `helio_block` | `P.MIRRORS[i].crank` |
| `wheel-0` .. `wheel-7` | the slabs of `P.WHEEL.gates[k]` | standing up, y 0; 0 is south |
| `slab-<n>` | `glyph_wall_6`, `glyph_wall_4` | standing up, in the streets and lanes near the core: `P.SLABS` = [{ id, x, z, yaw, wide }], filled by `core.js`. Never two ways shut at once: every place can always be reached |
| `lens`, `lens-lit` | `lens_glass`, `lens_glass_lit` y 22 | the altar |
| `gate-w`, `gate-e` | `gate_leaf` | shut |
| `bell` | `bell_great` y 5.2 in `bell_frame` | swings about x (`tx`) |

**Lamps**: always `P.lantern(b, part, x, z, yaw, y, { ... })` (`lamps.js`), which gives each its group: `street-i` (dark until mirror i burns, then for ever), `street-3` (from the altar to the gate, dark until dawn), `lamps-1`, `-2`, `-3` (go out at stage 1, 2, 3). The story's own ids: `altar` (the eight braziers), `stair`, `gate`, `hours`. Landmarks far out keep their own.

**What the core exports** beside `P.PLACES`, `P.MIRRORS`: `P.STATUES` = [{ x, z, yaw, y }] (the plinths of the avenue, where the seated kings sit; plain stone, set down with the plinths), `P.SLABS`, `P.PADS` = [{ x, z, yaw }] (where pickups stand), `P.SUPPLIES` = { ammo: [[x, z]], lasers: [[x, z]] }, `P.stairHeight(x, z)` (metres underfoot on the stair behind the gate, 0 elsewhere).

**`machines.js`** (pure, runs in node): `P.machines(world) -> { set(state, dt) }` moves doors, solids and lamp groups to what `state` says; `P.slabsUp`. **`stage.js`**: `P.stage(env)` is the whole picture (stream, sky, ground, life, sea, horizon, beams, dust, dawn) and draws `state`; it knows no rules. **`sound.js`**: `P.sound(...)`. **`public/bloodeclipse.js`**: the rules, `play()` in node, the creatures, `create(env)` for the game.

## What it may cost

Measured at the start: high about 220 draws and 375 k triangles, low 110 draws and 160 k; JavaScript under 4 ms. Lighter than the old Blood Eclipse on every quality (`tiers` in `map.js` says how soon shapes give way; small things cast no shadow: `shadow: false`). Kit at most 12 MB in a file, all of Helion 25 MB, of which a visitor loads one kit and one size of each picture. `tests/helion.test.js` holds the budgets, the border and the roads.

**Still water** (`ground.js`, `mirrored`) shows the sky of the hour in few strokes: haze, evening ring, sun or corona, and the wave. The game has no reflections to lend, so what changes in `sky.js` HOURS changes there by itself, but a new thing in the sky has to be told to it.

**Evenly readable without a torch**: mean of the picture and of the ground at least 45 of 255 at every stage, judged in the game with its film look, pixels under 16 below a fifth.
