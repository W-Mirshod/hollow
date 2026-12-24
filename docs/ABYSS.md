# The Body: the world of The Hollow Heart

Level 5, rebuilt from nothing: ten kilometres by ten of dark country under a vault of ribs, because the cave under the hill is the inside of something that lived. Three things matter, in this order: **it never stutters, it looks like a film, it is never the same twice.**

This is the plan everybody builds against. The machinery (blocks, parts, budgets, house rules) is that of [ECLIPSE_PLAIN.md](ECLIPSE_PLAIN.md): read it first, everything in it holds here unless this page says otherwise.

## The place

Something vast crept under the hill to die and did not finish. Its heart still beats. For a thousand years the living came down to worship it: they carried down their dead, their candles, their churches, their bells. The churches sank in, the wax ran into hills, the bones became streets. Those who tried to leave climbed the wall over one another until all of them were stone.

**One picture to hold on to:** a red heart as high as a church, hung in ribs, beating in the middle of a cold teal night under a roof of false stars, and from it to the horizon, candles.

- **The Heart**, 40 m high, hangs in the Rib Cathedral at (0, 0). Every beat runs as red light along **four arteries** thick as houses, out over the ground to **four belfries**. They are the lamps and the way. Each bell rung kills one artery and its light.
- **The border is the Climb:** a cliff 120 m high made of the petrified dead climbing over one another toward a light that is not there. Life-size at the foot, giants near the top. Nobody passes it. One stair goes up it, in a cleft 700 m north of the Heart, and it leads nowhere until the Heart dies, the vault cracks and for the first time there is a light.
- **The vault:** 200 m overhead, never reached: rock between colossal ribs, hung with glow-worm threads, millions of cold blue-green points like stars (Waitomo). They are the moonlight of this place.

## Light and colour: the one law

| | |
|---|---|
| **Cold** | The dark is a colour: deep teal, never black. It comes from above (glow-worms) and it is the air. Shadows, distances, wet rock, everything a candle does not reach. |
| **Warm** | Wax-amber candlelight. Low, near the ground, in pools and rows. It shows the way and what to look at. |
| **Red** | **Only the Heart, its arteries and what bleeds from them.** No other red light anywhere. Blood on the ground is nearly black until the Heart lights it. |

**Every view has a warm place and a cold depth.** Not one brown soup: bone, wax and stone are pale (they carry the light), rock and roots are dark (they carry the shape). A composition without a warm focal point is not finished; nor is one without emptiness round it. There is no hand torch: anything within 40 m must be readable by the cold light alone, and 60 % of the ground lies in no candle's pool.

References: Sedlec and the Paris catacombs (bones laid in patterns: rows of femur ends, bands of skulls), Waitomo's glow-worm caves, Beksiński (cathedrals of bone and web, a cold sky behind warm forms), Rodin's Gates of Hell (the mass of figures), Giger only for the arteries, Doré's Inferno for scale, Elden Ring's Siofra (a cave with a sky), candle caves of pilgrim churches, Zdzisław's hanging drapery.

**Never:** crosses of any kind (churches too: finials are spikes, hands, eyes, rings); real names, logos or readable words; children, cradles, anything of a child in the Broods; gore jokes. Nothing modern except wreckage that fell in: a few cars, pylons, a tram.

## Numbers

Metres; x east, z south, **north is -z**; the Heart is at (0, 0). The world spans x ±5120, z −1024 .. 9216. Yaw 0 looks north; an object's front is **+z** in its own space. `public/abyss/map.js` is the truth for every coordinate; the names below are in it.

| Place | Where | |
|---|---|---|
| Start, in the **Narthex** | (0, 352), looking north | a church front swallowed whole, sealed by rock; its bronze door at (0, 326) faces the Heart |
| **The Heart** | (0, 0) | the Rib Cathedral's ring of ribs stands at 34 m; four altars at 15 m on the diagonals; the four openings on the axes |
| **Belfry of Ash** | (−232, −176) | vents of fire |
| **Belfry of Chains** | (244, −150) | three winches, the bell high in the tower |
| **Drowned Belfry** | (218, 196) | in a lake of blood; a sluice on its dam |
| **Belfry of Whispers** | (−206, 214) | four chimes among the cocoons |
| **The Stair**, the way out | (0, −700) | the cleft in the Climb, straight north of the Heart |

The **Processional**, flagged, 10 m wide, runs straight north and south through the Narthex door and the Heart to the Stair (the Heart's ring is walked round), and wanders on south for nine kilometres. Trails cross the country about every kilometre. Leave lanes of 5 m through every block; never close a ring. Arteries lie across the country between the Heart and the belfries: each rises off the ground in arches 9 m wide and 6 m high at least every 60 m.

**Lands** (`map.js` REGIONS): `nave` round the Heart and at the Stair's foot; `skulls` the Streets of Skulls (from the door to the Heart); `wax` the Candle Hills (round Ash); `chains` the Chain Yards (round Chains); `marsh` the Blood Marsh (round the Drowned); `silk` the Cocoon Rows (round Whispers); `organ` the Organ Canyons (the run north goes through one); `teeth` the Field of Teeth (before the Stair); `roots` the Root Forest; `churches` the Swallowed Churches; `broods` the Broods.

## The story, and how it plays

1. **The Narthex.** Closed, small, one lantern. The conductor lies dead with his key in his hand. The key turns, two bronze leaves seven metres high groan open, and there it all is: the vault of false stars, the Street of Skulls with ten thousand candles, and at its end the Heart. The first beat is heard then.
2. **The four belfries**, in any order. Each is a tower 45 to 60 m high with a red light in its top, seen from everywhere; the light turns gold when its bell has rung. *Ash:* cross a hall of vents between bursts of fire. *Chains:* wind three winches that stand in the yards round the tower, and the bell comes down. *Drowned:* open the sluice, the lake runs out, what lay on its bed gets up, the bell lies there. *Whispers:* four chimes hang among the cocoons; ring them in the order carved on the tower. Every bell is heard over the whole country; the artery goes dark from its belfry back to the Heart, and the Heart beats faster.
3. **The four altars** round the Heart: kindle all four and keep them alight, while they come.
4. **The burst.** The Heart tears. The red goes out of the world. The Hollow Mother drops out of it.
5. **The run.** Far north the vault cracks and a blade of white daylight falls on the Stair. 640 m, past the ribs, through the organ canyon, over the field of teeth, with the vault coming down behind and the candles going out, and the Mother after you; then up the Stair, through the petrified dead, into the light.

On foot 10 to 20 minutes. **Cars:** pickups that fell in through the hill make sense for the outer country and for the run; their places are `P.PADS` in `map.js`, one before the Narthex, one north of the Heart, the rest far out.

## Files and who owns them

Each family is one slice: its rows of parts, its land, its builder. **Edit only your own files.**

| Slice | Page | Builder |
|---|---|---|
| map, coordinates, roads, border line | `public/abyss/map.js` | |
| `skulls` Streets of Skulls, all bones | `public/abyss/skulls.js` | `scripts/abyss/build/skulls.mjs` |
| `wax` Candle Hills, all candles, lanterns, wax | `public/abyss/wax.js` | `…/wax.mjs` |
| `marsh` Blood Marsh | `public/abyss/marsh.js` | `…/marsh.mjs` |
| `roots` Root Forest | `public/abyss/roots.js` | `…/roots.mjs` |
| `churches` Swallowed Churches | `public/abyss/churches.js` | `…/churches.mjs` |
| `organ` Organ Canyons | `public/abyss/organ.js` | `…/organ.mjs` |
| `teeth` Field of Teeth | `public/abyss/teeth.js` | `…/teeth.mjs` |
| `silk` Cocoon Rows | `public/abyss/silk.js` | `…/silk.mjs` |
| `chains` Chain Yards | `public/abyss/chains.js` | `…/chains.mjs` |
| `broods` the Broods | `public/abyss/broods.js` | `…/broods.mjs` |
| the Climb and the Stair | `public/abyss/climb.js` | `…/climb.mjs` |
| the Heart itself and the arteries, their beat (`P.live`) | `public/abyss/core.js` | `scripts/abyss/core.mjs` |
| the Rib Cathedral, the altars, the land `nave` | `public/abyss/nave.js` | `…/nave.mjs` |
| belfries of Ash and of Chains, their machines | `public/abyss/belfry-fire.js` | `…/belfry-fire.mjs` |
| the Drowned belfry and that of Whispers | `public/abyss/belfry-water.js` | `…/belfry-water.mjs` |
| the Narthex, its door, the conductor | `public/abyss/narthex.js` | `…/narthex.mjs` |
| the far landmarks | `public/abyss/places-a.js`, `places-b.js` | `…/places-a.mjs`, `places-b.mjs` |
| vault, glow-worms, light recipe, horizon | `public/abyss/vault.js` | `scripts/abyss/vault.mjs` |
| the ground | `public/abyss/floor.js` | `scripts/abyss/ground.mjs` |
| what moves in the air, the daylight, the collapse | `public/abyss/air.js` | |
| our own surfaces | `scripts/abyss/tiles.mjs` | `scripts/abyss/surfaces.mjs` |
| sound of the place | `public/abyss/sound.js` | |
| the level: story, creatures, co-op | `public/heart.js` | |

`docs/ABYSS.md`, `map.js`, `tiles.mjs` and `scripts/abyss/peek*` belong to the thread's lead: ask for changes in your report. **Do not commit, stash, checkout, reset, push or `git add`.** Do not install anything into the repository. Every part name is unique in the realm; use the names of the shared list below when you need another slice's things, and never make a second skull or candle.

A page file:

```js
// public/abyss/teeth.js
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  P.part('molar_a', { size: [3.2, 3.6, 3], solid: { hx: 1.4, hz: 1.3, h: 3.4 }, far: 260 });
  P.land('teeth', { name: 'The Field of Teeth', ground: { silt: .8, loam: .1 }, make(b) { /* six compositions or more */ } });
  return P;
});
```

`P.part`, `P.land`, `P.landmark`, `P.fixed` and the block's tools are the engine's: read the header comments of `public/plain/world.js` from "a realm" down (rows of parts, what `b` offers), and `light.js`'s. What matters here:

- `b.lamp(x, y, z, colour, size, { reach, power, id, group, live })` is a real light: it lights the ground, the walls and whoever stands near, and is stopped by whatever is solid. `colour` 0 is candle amber; the cold corpse-light is `[.35, .95, .85]`; **red belongs to core.js alone**. `reach` in metres (candle cluster 7, shrine 12, brazier 16, bonfire 22), `power` about 1. Two to ten a block, each where a part with a flame stands.
- `b.put(name, x, z, yaw, scale, y, tiltX, tiltZ)` places only where it is free, `b.add` anywhere, `b.free(x, z, r)`, `b.reserve`, `b.paint`, `b.strip`, `b.rand`, `b.pick`, `b.chance`. Roads, arteries, pads and landmarks are kept free by `put` and `free`, not by `add`.
- `b.grave(x, z)`: a creature may come up here, at least 5 a block. There are no pyres.
- a landmark's `b.door(id, part, x, z, yaw, scale, y)` is a thing the story moves (`world.door(id, { yaw, x, y, z, solid })`); lamps with an `id` or `group` can be put out (`world.setLamp(id, 0..1)`); a part's `roof: { hx, hz, h }` keeps the sky's light out below it.
- a part that hangs has its origin at its top and y below 0; place it with its y.

**Ground channels** (`b.paint(channel, …)`, `b.strip(…)`, and a land's `ground`), eight masks 0..1:

| | |
|---|---|
| `flags` | worn paving of gravestones: roads, courts, church floors |
| `ash` | black ash and cinder |
| `bone` | trodden bone, chips, teeth, ribs |
| `skin` | leathery living ground, veined: near the Heart, the arteries, the Broods |
| `silt` | pale cracked cave clay (goes to its value) |
| `wet` | damp, then puddles, then standing blood or water (over .75) |
| `wax` | run candle wax (goes to its value) |
| `loam` | black root soil, matted fibres (goes to its value) |

With none of them the ground is dark wet cave rock. A land's `ground` gives its usual values, e.g. `{ silt: .6, wet: .2 }`; blocks paint the rest.

## Surfaces

The plain's twelve (`stone rock wall brick slate planks bark iron bone cloth earth straw`) and eight of our own (`scripts/abyss/tiles.mjs`), all tileable, mapped in metres:

| | metres a repeat | |
|---|---|---|
| `skulls` | 2.4 | a wall of laid skulls, eight across, rows staggered, crumbs of bone between: v runs up |
| `femurs` | 1.6 | stacked long bones seen end on, knobs outward |
| `dead` | 9 | bas-relief of tangled petrified bodies climbing (v runs up): the Climb, tomb fronts, tower friezes |
| `wax` | 2 | run candle wax, drips along v, cream |
| `flesh` | 4 | dark muscle, fibres along v, fat and vessels |
| `hide` | 3 | stretched membrane, veined, half see-through in look only |
| `silk` | 2 | layered web and thread, dirty white, strands along v |
| `flow` | 5 | wet flowstone: ripples and runs down v, pale and dark bands |

Flat walls wearing `skulls` or `dead` are cheap and rich: put real, modelled skulls and bodies only where the eye comes near or along an edge, so the outline is never flat.

## Parts others will use

Whoever owns the slice makes these names; everybody may place them. Sizes w × h × d.

- **skulls.js:** `skull` (.17 .2 .22), `skull_heap` (1.6 .8 1.5), `skull_wall` (4 2.6 .7), `skull_wall_low` (4 1.2 .7), `skull_pillar` (1.1 3.4 1.1), `skull_arch` (6.4 6 1.2, 4 m clear), `femur_stack` (3 1.6 .9), `bone_heap` (2.4 .8 2.2), `bones_loose` (1.6 .15 1.4), `rib_small` (2.6 4.4 .8, foot at the origin, bends to +x), `rib_great` (12 22 3, the same), `vertebra` (2.8 2.4 2.9), `niche_shrine` (1.6 2.6 .9, candles in it), `bone_lamp` (.5 2.4 .5, a standing candle-holder of bones)
- **wax.js:** `candle` (.12 .35 .12), `candles_few` (.5 .4 .5), `candles_many` (1.3 .6 1.2), `candle_bank` (3 1.1 1.4, a stepped bank), `candle_drift` (5 .5 4, a carpet of small ones), `candle_tall` (.5 1.9 .5, an iron stand), `wax_mound_a` (6 2.4 5), `wax_mound_b` (10 4.6 9), `wax_pillar` (1.6 5 1.6), `wax_hill` (24 11 22), `wax_figure_a/b/c` (a robed dead man run over with wax, 1 1.9 1), `lantern` (.3 .5 .3), `brazier` (.9 1.1 .9)
- **churches.js:** `pew`, `column_fallen` (6 1 1), `column_stump` (1.2 2 1.2), `church_rubble` (4 1.4 3.6), `window_lit` (2.4 5 .5, standing tracery with a warm glow), `statue_hood_a/b` (1 2.6 1), `bell_fallen` (2.4 2 2.4)
- **roots.js:** `root_curtain` (6 14 2, hangs: origin at its top), `root_great` (9 60 8, from the ground into the vault), `root_knee` (4 2.2 2), `root_arch` (9 6 3), `stalagmite_a/b` (1.6 4 1.6 / 3 9 3), `stalactite` (hangs, 3 12 3)
- **silk.js:** `cocoon_hung` (.8 3.4 .8, origin at its top), `cocoon_stood` (.8 2 .7), `silk_sheet` (5 6 .4), `silk_floor` (4 .1 4)
- **chains.js:** `chain_long` (.4 40 .4, hangs from the vault: origin at its foot, 5 m up is right), `cage_hung` (1.4 9 1.4, origin at its top), `cage_fallen`, `iron_rail` (3 1.1 .1), `gibbet` (2.6 6 .6)
- **marsh.js:** `cilia` (1.2 1.6 1.2, sways), `clot` (2 .5 1.8), `bone_walk` (1.8 .35 4, a boardwalk of ribs), `body_wrapped` (.5 .35 1.9)
- **teeth.js:** `tooth_small` (.7 .9 .6), `molar_a`, `fang_a` (1.6 6 1.6)
- **broods.js:** `egg` (.9 1.3 .9), `egg_cluster` (3 1.7 2.6), `cord` (6 .5 1, lies on the ground)
- **organ.js:** `pipes_a` (5 14 2.4), `pipes_b` (7 22 3), `pipe_fallen` (.7 .7 6)

**Candle flames are geometry**, in every shape that has candles: `flame(s, x, y, z, size)` from `scripts/abyss/kit.mjs` adds a slim six-sided drop with `glow` 1 and `sway`, so a million of them cost no more than their triangles. Keep wicks and flames at the second and third level too (a flame there is one tetrahedron): **from afar a candle hill must still glitter.**

## Seeing what you make

- `node scripts/abyss/peek.mjs <out.png> --parts skull_wall,skull_arch [--views 25:14,205:8] [--lod 1] [--clay]`: a sheet of parts from their files in `/home/user/abyss-parts`, drawn by the processor in a second or two. No browser, no queue: use it for nearly everything.
- `node scripts/abyss/peek.mjs <out.png> --land teeth [--seed 7] [--block 12,20] [--view x,z,yaw[,y,pitch]]…`: a block of a land with its neighbours, under the realm's light, fog and lamps. Parts not made yet stand in as boxes. `--top` draws it from above, `--at x,z,yaw` stands anywhere in the world. Run it without arguments for all it can do.
- The real renderer (`scripts/plain/view.mjs`, one browser at a time on the machine, minutes a picture) is the lead's. Ask in your report for what only it can show.

**Budgets** are the plain's: 90 to 220 things a block, never above 380; about 25 kinds of part a block; 1.5 ms to make; triangles as in ECLIPSE_PLAIN.md (small things 150 to 700, medium 500 to 2,500, landmarks and cliff up to 12,000). Lighter is better.

**Done means:** you looked at every part near and far, at all three levels, and at every composition of your land from a survivor's eyes, at least four views each, and redid what was only good enough. Then report: what you made, what it costs, what still bothers you.

## What it costs, and where to turn it

- **Where the time goes** (high, 960x540, before the Heart, on a processor that plays graphics card): what every level shares (film look, weapon, cars) nearly half, the ground 15 to 20 %, shapes and the Heart about 12 % each, the vault 2 %. The vault was 15 % until its worms were counted only where the haze lets one see them.
- **In the Narthex** nothing outside is drawn until the bronze door gives (`stage.js`, `open`).
- **How far and how fine** the lands are drawn: `tiers` in `map.js`, the realm's own limits over the plain's. The fog lets 5 % through at 300 m, so there is no use in more.
- **Shadows:** `SHADOW` in `stage.js`. They are drawn anew only when the survivor has moved a metre and a half or something moves nearby.
- **Arteries** have two shapes on high and medium: the phones' one is drawn when nobody stands within 40 m (`core.js`).
- **Light:** `LIGHT` in `vault.js` is the whole recipe. Round the Heart and on the street before it `stage.js` holds the cold part back by a fifth. The ground's own brightness, layer by layer, is `lift` in `floor.js`. Goal: an average picture of 45 to 70 of 255, and nowhere black.
- **The Heart's red** is held below what the film would turn yellow (`held` in `core.js`); only flames may burn white.
- **Measuring:** timings of a game that runs freely swing up to twofold on a processor. Open the old and the new side by side, call each game's frame by hand in turns, wait for `device.queue.onSubmittedWorkDone()`, and take medians. The cloud's software graphics shades hidden pixels too (a real card throws them away early), so ground under a floor or a vault behind a wall costs there: do not draw what a closed room hides.
- **Branches:** TSL's `select` becomes an `if`. In the ground's program, which picks two of nine surfaces for every pixel, that was some forty of them; `floor.js` now packs share and number into one figure and keeps the greatest by `max` and `min`. With water, rims and worms worked out only where they show, Ash on low went from .86 to .56 s a picture.
- **The kit:** `scripts/abyss/build/*.mjs` write part files, `scripts/plain/slim.mjs` thins them with `scripts/abyss/slim-tables.mjs`, `scripts/plain/pack.mjs` packs them. All parts must be built before packing: the packer takes what is in the folder.
