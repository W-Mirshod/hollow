# The Folded Town ("Who is alive?")

The design page of the level `city`, world `town`. Whoever works on it builds against this page. The engine under it:
[REALMS.md](REALMS.md); how parts and lands are made and what they may cost: [ECLIPSE_PLAIN.md](ECLIPSE_PLAIN.md)
("Making a part", "Furnishing the land"), read `plain` as `town`. Performance first, then quality; both have to be great.

## The place

A whole town, ten kilometres across, an hour after rain, at two in the morning. Somebody folded it shut. At its edge the
streets stand up: carriageway, kerbs, houses, lit lamps and parked cars climb a hundred and fifty metres into the dark and
curl over your head, and in some of the windows up there somebody stands. Where the sky should be hangs the far side of the
town, upside down, its street lamps for stars. There is one hole in it, over the market, and through it the moon looks in.
The only way out is by air, through that hole.

**What frightens:** an ordinary street. Things a second from normal: a kettle on, a television's blue flicker, a front door
open on a dark hall, a house whose light goes out while you look at it. Never gore for its own sake.

**The look.** Wet black asphalt that carries every lamp as a long smear of light. Three lights only: *sodium* orange from the
street lamps (linear 1, .52, .14), *warm* windows (1, .62, .26), and *moon*, a cold blue-grey key from high in the north-west
that models every wall and roof the lamps do not reach (a television or a chip shop's tube may add a little cyan or green).
Colours of things are drained and dirty: brick, soot, bottle green, oxblood, cream gone grey. Reds stay red. Dark is a colour
here (deep blue-green), never black: every place can be read without a torch; nobody carries one. Mist lies between the
lamps, breath deep, thicker far off. Everything is wet: roofs shine, gutters run, drips fall. Period: a small industrial
town that stopped about 1979; brick terraces, chapels never (see below), a cinema, a working men's club, corner shops.

**Never:** crosses of any kind (no churches, no grave crosses, no chemist's or first-aid cross, no window with one bar each
way, no single-armed-both-sides poles or signposts, no scarecrows on a pole, no plus signs, no crossed beams at right angles
standing up; look at your silhouettes); real names, brands or logos; signs that say something that matters (lettering is worn
marks, or shapes); a woman's or a child's voice; flags; anything read as a religion.

## Where things are

Metres, x east, z south, north is -z. A street line lies on **every** block border (x = 128 k, z = 128 k), swaying up to 8 m;
what runs on it differs stretch by stretch: `P.street(axis, k, m)`. Streets, lands and landmarks are the same in every run;
houses, rooms, doors, lamps and what lies about come from the run's seed.

| place | x, z | what it is for |
| --- | --- | --- |
| the bus (`P.START`) | 0, 190 | the run begins at its front, looking north up the High Street (x = 0) to the market |
| market square | 0, 0 | mast (-24, -22), landing pad (16, 12), town hall with a clock tower north of it; the stand, the end |
| town hall | 30, -58 | |
| cinema · arcade · baths | 192, -34 · 100, 88 · -192, 170 | cinema on Market Street (z = 0) |
| clinic · school | -192, 36 · -192, -170 | |
| railway | z = -256, the whole width of the world | station at 64, -232; level crossings where streets cross |
| waterworks | 330, -64 | the breaker for the whole town |
| flats | 320, 192 | two slabs and a tower |
| where it folded first | 0, -440 | past the crossing the High Street itself stands up: a whole quarter on end, seen from the start |
| motorway | x = -2048 and z = 1792 | runs straight up into the Fold |
| the Fold's foot | a square 4,992 m from the middle, corners round (640 m) | `P.foldDepth(x, z)`, `P.foldAt(s)` |
| the tunnels | the place above, z + 5760 (`P.under(z)`) | |x| <= 512, |z - 5760| <= 240; the world is flat, so they are a country of their own beyond the Fold |

Lands (`P.LANDS`, id): `high` High Street, shops · `terrace` brick rows with back lanes · `court` the old town: setts, cottages,
arches, yards · `closes` semis, bungalows, hedges, garages · `estate` slabs, towers, playground · `works` factories, sheds,
gasworks · `park` · `allot` allotments, greenhouses, rough grass · `flood` terraces standing in black water · `under` tunnels.
Within 420 m of the Fold everything starts to lean toward it (`P.lean`, `P.tilt`).

Cars: two to four pickups stand on the High Street and by the waterworks. The story is done on foot in 10 to 20 minutes, all
of it within 450 m of the market; a car is for looking at the other nine kilometres, and for getting away from a Butcher.
Streets must stay passable for one: at least 3.2 m clear between parked cars.

## Its place in a run

The second level: The Eclipse's gate leads to the bus, and the helicopter sets the survivors down on L3 · Blood Eclipse. Whoever
comes back finds the night over (`initialState(S, players, true)`: `settled`): they stand at `layout().back` on the market, the
lamps burn, and the helicopter waits on its pad for as long as it takes. The road behind the bus (`layout().stern`) leads back to
The Eclipse. The same town is also in the level list as a night of its own, which ends with the ride.

## The story, ten steps (public/city.js)

Map (in the bus) → key (one of four houses or shops) → fuse 1 in a boarded house → fuse 2 in a school, clinic, cinema or
baths → the breaker in the waterworks: half the town goes light, sirens → fuses 3 and 4 in the tunnels → the mast → hold the
market → light three flares → the helicopter comes down through the hole in the sky and takes off with whoever is aboard.
Every two minutes the siren calls the roll: the street lamps go out all over town and only a lit house is safe, and one of
the doors that opens to you is not a neighbour's. The Lurker breaks lamps, one house after another, so there are ever fewer.

**What the story needs** is named by whoever builds the place: `P.spot(kind, { x, z, y, yaw, place })` in world metres:

| kind | how many | who |
| --- | --- | --- |
| `map` | 1, on the bus's dashboard or step | bus |
| `key` | 4 or more, each on a table or a hook indoors | terrace, court, high |
| `sealed` | 3 boarded houses in the core: `door` (id of its boarded door), `fuse` { x, y, z } inside | terrace |
| `fuse` | 1 or more in each of cinema, baths, clinic, school, station; 4 or more in the tunnels (`deep: true`) | places, tunnels |
| `breaker` | 1, a wall cabinet with a lever | waterworks |
| `hatch` | 6 or more pairs: { x, z, down: { x, z, yaw } } above; the way up stands at `down` | tunnels, with the places |
| `mast`, `pad` | 1 each | market |
| `flare` | 3 round the pad, 6 to 9 m from it | market |
| `stand` | lit houses near the market with room for four | whoever has one |

A lamp whose id a story step changes has a fixed id. Lamps in houses carry `group: 'house'` and `house: [x, z, yaw, hx, hz]`,
street lamps `group: 'street'`; what the breaker brings back has `group: 'mains'` (dark until then: city.js puts it out).

## The files, and who owns them

Edit only your own; many people work in this checkout at once. The names below exist already (some as stubs) and are listed
in `public/town/all.js`, so nobody has to touch that file. Need something changed elsewhere? Say so in your report; small
missing hooks in `street.js` or `house.mjs` you may add yourself if they break nobody (re-read the file, one exact replacement).

| what | files |
| --- | --- |
| realm, streets, places | `public/town/map.js`, `plans.js`, `street.js`, `scripts/town/house.mjs` (the lead of this level) |
| own surfaces | `scripts/town/surfaces.mjs`, `scripts/town/tiles.mjs`, `public/textures/town/{render,concrete,paint,paper,lino,glass,hedge,carpet}` |
| ground | `public/town/ground.js`, `public/textures/town/g_*` |
| sky, light, fog, rain | `public/town/sky.js`, `public/textures/sky/town-*` |
| the Fold | `parts-fold.js`, `fold.js`, `scripts/town/build/fold.mjs` |
| things in streets | `parts-street.js`, `clutter.js`, `build/street.mjs` · cars: `parts-cars.js`, `build/cars.mjs` · green: `parts-green.js`, `build/green.mjs` |
| things in rooms | `scripts/town/stuff.mjs`, `parts-stuff.js`, `build/stuff.mjs` |
| each land | `parts-<land>.js` (plans, sizes), `lands-<land>.js` (furnishing), `build/<land>.mjs` (shapes) |
| market | `parts-market.js`, `places-market.js`, `build/market.mjs` |
| places | `places-civic.js`, `places-care.js`, `places-rail.js`, `parts-civic.js`, `parts-rail.js`, `lines.js` and their builders |
| tunnels | `parts-under.js`, `under.js`, `build/under.mjs` |
| what moves | `public/town/life.js` · sounds: `public/town/sound.js` |
| the story | `public/city.js`, the town's functions in `public/game.js`, `tests/city.test.js` |

New part names start with your family's prefix (`terr_`, `clos_`, `cour_`, `high_`, `esta_`, `work_`, `rail_`, `park_`, `mark_`,
`floo_`, `civ_`, `care_`, `tun_`, `fold_`, `stuff_`). Files that several write (`all.js`) stay in the lead's hands.

## Building with it

**A house** is one plan (`public/town/plans.js`, read its head) and one builder (`scripts/town/house.mjs`, read its head):
`P.house('terr_a', { w, d, out, up, in, doors, lamps, rooms, insides, finds })` makes the shell and room parts with their
solids; `shell()`, `rooms()`, `lit()` make the shapes from the same numbers, and you add what makes it a real house: porch,
bay, gutter pipes, aerial, ivy, wallpaper peeling, the stairs that go up into a wall. `parts-terrace.js` and
`build/terrace.mjs` are the worked example.

- Every house can be entered: at least one door, real rooms, two or three furnished variants (`insides`), something found in
  one of them. Doorways .9 m or wider, 2.05 high; passages .9 m; a survivor is .4 m in radius. A room must have a way out for
  a creature's path: no furniture within .9 m of a door.
- Upstairs cannot be reached: the stairs end at a wall, folded away. Upper windows are for show.
- Shell 2,500 to 6,000 triangles, rooms with furniture up to 4,500, a third level under 350 and 300: **make all three levels**
  (house.mjs does); at the third a house is a box with a roof and dark panes.
- `lit` parts glow only while the house's lamp burns. A front-room window of kind `open` shows the room behind it.
- Same shape, other colours: a second and third skin of a plan (tints, door, a satellite window broken) costs only
  triangles in memory: do it, sameness is what kills a street.

**A land** furnishes one block of 128 m: `P.sides(b)`, `P.pave(b, side, opts)`, `P.row(b, side, opts)`, `P.put(b, house, x, z, yaw, opts)`,
`P.clutter`, `P.parked`, `P.rail`, `P.motorway` (heads of street.js, clutter.js, lines.js). Everything random from `b.rnd()`.
Rails and motorways replace a side's pavement and houses: call `P.rail(b, s)` / `P.motorway(b, s)` for such a side and keep
your things off it. The inside of a block (behind the rows) is yours: yards, lanes, washing lines, sheds, a hidden court.
At least **six compositions** a land, picked by `b.rnd()`, each with one thing worth walking up to; empty ground between.
Half the doors stand open. 30 to 45 % of houses are lit, some streets wholly dark, some with one lit window in a whole row.
Loot: `b.loot('ammo' | 'med' | 'cells', x, z)` about one block in four, indoors or where a lamp points.
`b.grave(x, z)` marks where a creature may come from (a doorway's dark, a drain, an alley): 8 or more a block, on clear ground.
Budget a block: 150 to 300 things, never above 420; under 2 ms to make in node; under 4,000 solids; under 60 lamps.

**A place** is a `P.landmark({ id, name, x, z, r, build(b) })` with (0, 0) at its middle; `r` keeps the land's things out.

**The ground's masks** (one texel a metre): `asphalt cobble pave gravel` · `wet grass mud yard` (yard: concrete hard standing).
`b.paint(ch, x, z, r, v, soft)`, `b.strip(ch, x0, z0, x1, z1, half, v, soft)`; grass goes to v, the others rise to it. Streets
paint themselves. Keep grass out from under floors (paint `grass` to 0 there). `wet` 1 is standing water.

**Sizes to agree on:** storey 2.6 m, door .9 x 2.05, sill .75 to .95, window head 2.1, kerb .12, garden wall .85, yard wall 2.1.

## Looking at it

```
export PLAIN_REALM=town
node scripts/town/build/terrace.mjs terr_a                                   # builds parts into /home/user/town-parts
node scripts/plain/view.mjs /tmp/<you>/ --parts terr_a,terr_a_in_a --views 25:12,205:30 [--lod 2] [--clay]
PLAIN_OUT=/tmp/<you>/kit node scripts/plain/pack.mjs --quiet                  # packs everything there is now
PLAIN_KIT=/tmp/<you>/kit node scripts/plain/view.mjs /tmp/<you>/ '[{"name":"a","x":0,"z":178,"yaw":0}]' --q high
```

The browser takes turns by itself: several shots in one run, at most a dozen, never another browser. Four cores for
everybody: builders under a minute. **Look at every picture with the Read tool** and judge it as an art director would,
against photographs of real night streets; then make it better, three rounds at least. Bodies of 1.8 m are your scale.
Nobody but the lead runs git. Nothing is installed into the repository. Scratch goes to `/tmp/<you>/`.
Test: `node --test tests/town.test.js` (walkable, budgets, no thing without a shape, no crosses in the lists).
