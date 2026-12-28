# The Hollow: Blackwater Ward

A self-hosted first-person survival horror game for desktop and phone browsers. Beneath the manor, an abandoned hospital treatment wing has gone dark, and it goes down three floors. Start with a sidearm that never runs dry, earn points for every creature that falls, buy the other guns from a store you open over the running game, creep past the bodies that are only sleeping, and climb out through the surface floodgate at the bottom of the Hollow, into an overgrown garden and then a graveyard, where the Gravekeeper guards the last gate. The game, rendering library, co-op connection, and community scoreboard are served locally; no third-party account or asset CDN is required.

## Run locally

Use Node.js 18 or newer; Node.js 22 LTS is recommended.

```bash
npm ci
npm start
```

Open <http://127.0.0.1:3077>. To try a phone on the same Wi-Fi, run `HOST=0.0.0.0 npm start` and open `http://YOUR_COMPUTER_LAN_IP:3077` on the phone. Allow that port through your local firewall. Use HTTPS for a public deployment.

Choose **Play** to start straight on **L1 · The Eclipse** (B1 · Blackwater Ward is off the route; `?b1=1` puts it back at the head of the run), or **Multiplay** to play with a friend. Dying offers **Retry L1** (or S1 · The Overgrown Garden, S2 · Blackwater Graveyard), which restarts that floor with what you carried down. Reaching each floor from B2 on saves a checkpoint on the device (the Garden and the Graveyard announce **CHECKPOINT REACHED**), and the main menu then shows **Continue** from the furthest floor reached. After escaping, **Play again** starts a fresh run. Both result screens also offer **Main menu**. A modern WebGL-capable browser is required.

## Ward navigation and escape

The 35 × 35 grid (105 m × 105 m) now forms a structured hospital wing, not a winding labyrinth. A central spine, broad cross-halls, and parallel service corridors provide alternate routes around enclosed rooms. Seeds vary secondary service routes while keeping room locations and objectives stable. Circulation does not require cutting through furnished rooms or locked shelters.

B1's ten labeled rooms include the infirmary, records archive, generator, armory, treatment room, supply store, and four lockable isolation shelters. Follow room labels and exit placards; press **M** to expand the floor plan. Amber diamonds mark fuses, green squares mark shelters, gun silhouettes mark weapons still lying where they fell, and red marks the exit. The HUD identifies the current room or wing and the next objective.

1. Recover the three fuses from **Records**, **Generator**, and **Treatment**. Fuse removal makes noise that attracts existing nearby monsters; do not linger after the relay clicks.
2. Reach the **east loading shutter** and press **E** to restore power. Collecting all three fuses alone does not open it.
3. Survive the **10-second simulation-time release**. The countdown is shown on the HUD, and the repeating alarm draws existing monsters toward the exit. The shutter remains blocked until release completes; then leave through the east exit, down to B2.

## Levels linked both ways

A run is four levels, each with a stronger boss than the last: **L1 · The Eclipse**, **L2 · Who is alive?** (the night town), **L3 · Blood Eclipse** and **L4 · The Hollow Heart**. Each level's way on leads to the next, and the way you came in leads back. Off the route, behind switches: **B1 · Blackwater Ward** (`?b1=1`, before The Eclipse), **S1 · The Overgrown Garden** (`?blood=0`) and **S2 · Blackwater Graveyard** (`?heart=0`).

| | Boss | Why it stands there |
|---|---|---|
| L1 · The Eclipse | the Congregation | its many creatures pay for the first guns |
| L2 · Who is alive? | the Butcher | errands on foot, and lit houses to hide in |
| L3 · Blood Eclipse | the Eclipsed | against the clock, and it gets up again |
| L4 · The Hollow Heart | the Hollow Mother | then the vault comes down and there is one way out: the end |

- To swap maps, change `ORDER` in `public/game.js` (one line of level ids). `?town=0` takes the night town out of the run again: three levels, as before it joined, with their old codes.
- The Eclipse is where a run starts, so it has no way back (with `?b1=1`, a stone stair-head a few steps behind the start goes back down to B1). In the night town the road behind the bus leads back to The Eclipse, and the helicopter flies on to L3. On L3 the arch of the Pilgrims' Stair, behind the start, leads back to the market of the town, where the helicopter stands and waits. On S1 and S2 the double doors at the start lead back to the level before. B1's own doors stay shut.
- Going back puts you just inside the previous level's way on, looking back in, with everything you carry. Its way on stays open behind you.
- A level is remembered from the moment you leave it (`public/levels.js`): it is rebuilt from the same seed, the fuses and keys you took stay taken, notes you read stay read, a dead Gravekeeper stays dead and a survived Eclipse comes back in daylight with its north gate open. About half the creatures are up again, in new places.
- Coming back is a checkpoint too, even on B1. The device save (version 2) keeps the levels remembered so far; saves from the old five-floor order are not continued.
- In co-op the group moves together: once everyone is out or down, the group goes on if anyone went on, and back if everyone who got out went back the way they came.
- To add a level, add it to `FLOORS` in `public/systems.js` (and its plan to `FLOOR_PLANS`, its words to `FLOOR_TEXT` in `public/game.js`), or append a level with its own world to `FLOOR_LIST` as Blood Eclipse is. The order of play is `ORDER`; the way back and the memory follow it.

Run/score time (`elapsed`) uses raw frame delta, separately from the capped simulation step (`simulationTime`, at most 0.05 seconds per frame). Movement, the director, and shutter release use simulation time, so the release can take longer than ten real seconds at low frame rates. Solo pause freezes gameplay; co-op continues while paused.

## The levels

| Floor | Objective | Hunting / asleep | Ammo boxes | Exit opens in | Guns lying there |
|---|---|---|---|---|---|
| B1 · Blackwater Ward (10 rooms) | 3 power fuses | 8 / up to 5 | 16 | 10 s | AR-27 carbine (Armory); KV-9 SMG (Supply store) |
| L1 · The Eclipse (10 km plain of graves) | take the kit, survive 3 waves, kill the Congregation | rise during the fight | respawning | when the Congregation falls | carbine, shotgun, M24, M249, .44 and KV-9 round the altar |
| L2 · Who is alive? (10 km folded night town) | map, key, 4 fuses, the breaker, the radio mast, 3 flares | the Lurkers, the Grinners, the hounds, the Mimic and the Butcher | 10 | when everybody is aboard the helicopter | none |
| L3 · Blood Eclipse (10 km white city under a frozen sea) | turn 3 sun mirrors, then burn the lens over the Sun Altar | Shades and the Eclipsed | along the way | 50 s of burning (31 s with two) | none |
| L4 · The Hollow Heart (10 km cave country) | ring 4 bells, light 4 altars, run north | the Bellringers, the Drowned, the Ashen and the Hollow Mother | along the way | when the Heart bursts | none |
| S1 · The Overgrown Garden (12 rooms) | 3 gate keys | 9 / up to 11 | 22 | 30 s | M24 (Potting shed); carbine (Orangery); .44 (Rose walk) |
| S2 · Blackwater Graveyard (13 rooms) | 3 crypt keys, then the Gravekeeper | 8 / up to 9, plus the boss | 24 | once the Gravekeeper is dead | M249 (Gravedigger's hut); shotgun (Vestry); M24 (Columbarium) |

- **Above ground.** Blood Eclipse's Sun Gate opens onto S1, a hedged night garden around a fountain lawn (glasshouse, orangery, ice house, summerhouse, the folly). Its gate leads into S2, a walled churchyard of graves, chapels and crypts; the crypts are its lockable shelters. Both are lit by the moon and lanterns instead of ceiling lamps.
- **The Gravekeeper.** Using the cemetery gate with all three crypt keys tolls the bell, and the Gravekeeper (3.6 m, 90 health) claws up out of a grave in front of the gate. The gate stays shut while it lives. It chases relentlessly, rears back before a charge, and raises its arms before a ground slam that hits everything within 4.5 m (jump it). At half health it screams, speeds up and calls three bodies up out of their graves. It shrugs off stagger and beats down crypt doors. Its health bar sits at the bottom of the screen; the gate opens within a few seconds of its death, and the run is won outside it. The M9's unlimited ammunition means it can always be killed; the M249 and the arena's supply packs make it quicker.

- A run starts with the M9 sidearm alone; it has unlimited ammunition (it still needs reloading). Everything else comes from the store.
- Guns, rounds, armour, grenades, decoys, laser charges and unspent points go down with you, and points from earlier floors stay banked. Each of the four levels is begun with full health. Each floor reached for the first time has a new seeded layout and its own case notes; a floor come back to keeps its own.
- **Sleepers.** Bodies lying along walls and between furniture are not dead. Each of these wakes one within a second or two: a torch beam on it (up to 15 m), walking within about 4 m, sprinting within about 9.5 m, or touching it. Lingering beside one wakes it more slowly. Chattering teeth mean it is about to wake. A gunshot wakes every sleeper within 70% of the gun's noise, nearest first: about 13 m for the sidearm, 22 m for the carbine and 31 m for the shotgun. A waking body roars, gets up off the floor and rouses other sleepers within 11 m. To slip past, crouch-walk at least 2 m away with the torch off. A shot that does not kill a sleeper wakes it at once.
- Taking an objective item wakes sleepers within 5 m and decoys wake those within 6 m. A Shrieker's scream wakes sleepers within 18 m of it. Starting the B1 shutter wakes sleepers within 18 m of the exit; opening a later floor's gate wakes them within 45 m. While the exit opens, its alarm keeps waking sleepers within 18 m of it.
- Hunting creatures howl across the floor when they lose your trail and snarl at arm's length. As they charge, Wardens and Shriekers scream; Stalkers and Crawlers growl.

## L1 · The Eclipse

The Eclipse is a plain ten kilometres square under a dying sun (`public/eclipse.js` is the story, `public/plain/` the world; the plan, the numbers it must keep and how to add to it are in [`docs/ECLIPSE_PLAIN.md`](docs/ECLIPSE_PLAIN.md)). It begins bright and empty. Walk north to the thread of light and press **E** (touch **USE**) at the black sun that hangs over the altar.

- **A world of our own blocks.** The plain is made of 128 m blocks: eleven kinds of land (a necropolis, war stones, burial pits, a field of bones, burnt country, standing stones, orchards, villages, deadwood, wheat and a mire), blended into each other, and 31 landmarks (the roofless cathedral, the drowned carnival, the dry pumps, the place where the sun came down…), laid out by a seed, so every run has another plain and every player in a room the same one. Blocks ahead are made in a background worker and those behind are let go, so walking, driving and flying never wait.
- **The Crown.** The plain is closed by a ring of basalt columns up to seventy metres high that nothing passes, on foot, by car or by air. The only way out is the gate in its north side, two kilometres up the avenue; it swings open when the Congregation falls.
- **Getting about.** On foot, or in a pickup or a helicopter from the store; there is fuel at the two filling stations on the avenue. **M** opens the map: roads, landmarks, fuel (amber) and cars.
- **Armour** from the store is a helmet and a vest: a second bar of 100 that takes every blow first. When it is used up it breaks off, and the store has more. What is left of it carries on to later levels.
- **The eclipse.** A ring of fire races round the altar, the sun is eaten and the camera watches it (about 14 seconds; **Enter** skips it in solo play).
- **Three waves** follow: the Hollowed, Gluttons, Fetches and Cinders climb out of the graves, while Shrouds, Seraphs, Severed heads, Choirs and stone Mourners circle and dive (each shrieks first). The third wave brings the Congregation; when it falls, the north gate opens onto the stair down to B3 · The Ossuary.
- In co-op the host runs the creatures and anyone can begin the night.
- Opening the game with `?eclipse=0` plays The Eclipse's level as the underground maze B2 · The Hollow (13 rooms, 3 floodgate keys, all six guns), which several browser specs use.

The scenery's models are third-party work under Creative Commons Attribution; the artists are listed in [`public/models/eclipse/CREDITS.html`](public/models/eclipse/CREDITS.html), which the menu links to, and [`public/models/plain/CREDITS.html`](public/models/plain/CREDITS.html) for the plain. Keep both files when copying the models.

## L3 · Blood Eclipse

Helion worshipped the sun. On the day of the eclipse its priests stopped it over the city, and the sea, which goes where the sky tells it, stood up all round the horizon and never fell. The level is that city: ten kilometres of dry sea floor, white marble, lime and salt, closed by a frozen wave, under a sun the moon is sliding over (`public/bloodeclipse.js` is the story, `public/helion/` the world; the plan, the numbers and how to add to it are in [`docs/HELION.md`](docs/HELION.md)).

- **The eclipse clock.** The HUD shows how much of the sun is covered. With nothing done it reaches totality in 13 minutes; each mirror that is home holds it back by a tenth, and while the lens burns it goes at about a third of its speed. It deepens in four stages: *partial*, *deep* (the light drops, lanterns start dying), *turning* (carved slabs rise and sink in the streets, time hiccups and every lamp falters) and *totality*.
- **Three sun mirrors** stand on white towers: Bell Square in the Shadow Market (west), the Ash Chapel (east) and the Observatory (north-west). Press **E** (touch **USE**) at the crank and stay within 6 m while it grinds round (9 s alone, about 5 s with two); left halfway it winds back. Turning is loud. Each mirror that is home throws a beam to the lens over the altar, seen for kilometres, blinds every Shade near it, and wakes the lanterns of its street for good.
- **The Sun Altar.** With all three home, press **E** at the altar to light the lens, then stay inside the Wheel round it while it burns the moon off the sun: 50 seconds with one survivor, about 31 with two, slower at totality, and not at all with nobody there. When it is done it is day, the sea begins to fall, and the Sun Gate opens in the north: run.
- **Shades** stand up where the light has died, see and hear, and are quick but frail. None sets foot in a lantern's pool or in a mirror's light, and what is caught there burns. The great bell in Bell Square, shot or struck, draws every Shade within 150 m to itself for a while.
- **The Eclipsed** comes down out of the black sun at totality, or once the lens is half burnt. Enough fire or a laser puts it down for 22 seconds. It burns away at dawn.
- **Beyond the city** lie eleven kinds of land (salt pans, a dry harbour, a dead reef, an idol quarry, the tombs of the sun kings…) and landmarks seen from far off, each with a cache. Few of the dead walk there. Pickups stand at the stair, by some of the landmarks and in the pans.
- **Back the way you came.** The arch at the head of the Pilgrims' Stair leads back to The Eclipse with everything you carry, solo or in co-op. Once the sun is free it stays free.
- `?blood=0` leaves the level out. (game.js still calls its hooks `ossuaryLevel` and friends: it plays in the slot The Ossuary had.)

## L4 · The Hollow Heart

Under the hill lies the inside of something that never quite died: ten kilometres of dark country under a vault of ribs and false stars, lit by candles, by glow-worms and by one red heart as high as a church (`public/heart.js` is the story, `public/abyss/` the world, [`docs/ABYSS.md`](docs/ABYSS.md) the plan).

- **The Narthex.** Take the key from the conductor's hand and open the bronze door.
- **Four belfries**, in any order, each at the end of a glowing artery, each guarding its bell its own way: *Ash* by bursts of fire, *Chains* by three winches in the yards round it, *Drowned* by a lake of blood that a sluice lets out, *Whispers* by four chimes to be rung in the order carved on the tower. Each bell rung kills one artery and its light.
- **Four altars** stand round the Heart. Stand on one for three seconds to kindle it; it burns on for a while after you leave (34 seconds alone, 24 in co-op). With all four alight the Heart bursts.
- **The run.** What lived in it comes after you and the vault comes down behind: seven hundred metres north and up the last stair, into daylight.
- **The border** is a cliff of the petrified dead climbing over one another. Nothing passes it. `?heart=0` leaves the level out.

## L2 · "Who is alive?" · the Folded Town

The second level of a run. It can also be played as a night of its own, which ends when the helicopter leaves: the last entry in the level picker, **Who is alive?**, alone or for up to four in co-op. A small industrial town, two in the morning, an hour after rain. Somebody folded it shut. At its edge the streets stand up and climb into the dark, and the far side of the town hangs overhead with its street lamps for stars. The only way out is by air, through the one hole in it, over the market (`public/city.js` is the story, `public/town/` the world, [`docs/TOWN.md`](docs/TOWN.md) the plan).

- **Ten steps.** The town map on the bus, a key in one of four houses, a fuse in a boarded house and one in a school, clinic, cinema or baths, the breaker at the waterworks, two more fuses in the tunnels, the radio mast, a stand in the market, three flares, and the helicopter.
- **Light is shelter.** The Lurker breaks lamps, one house after another. Every two minutes a siren calls the roll and the street lamps go out: only a lit house is safe, and one of the doors that opens to you is not a neighbour's.
- **Every house can be entered.** Ten kinds of town (the High Street, brick terraces, an old court of cottages, suburbs, an estate of slabs and towers, works, a park, allotments, drowned streets, the tunnels) stretch five kilometres each way to the Fold, and pickups stand ready to see them.

## The Follower

One creature comes with you from level to level (`public/nemesis.js`), and it learns how you play. It is very tall, in a rotten black overcoat, with one patient smile, unlike anything else on the level.

- **It arrives after you.** About a minute into the run's first level, half a minute into each one after, it shows itself at a distance, ahead of you and in plain view. Look at it and it slips away. Then it comes round behind you.
- **It telegraphs everything.** You hear it breathing, then whispering as it gets close. Seen in the dark, it goes still for a moment, then creeps; unseen, it moves fast. Before it strikes it stands and screams for just over a second. A strike takes about a third of your health (34), never more, and it goes away for 40 to 80 seconds after each encounter (longer if it hurt someone).
- **Every encounter has a way out.** Hold your torch beam on it (about a second; double-fast during the scream) and it flees. Shoot it enough (about nine carbine rounds) and it flees. A laser burst that reaches it drives it off at once. Step out of reach during the scream and the strike misses.
- **Ten shots to the head kill it, and nothing else does.** Each one makes it reel for half a second and shows the count (`HEAD 3/10`); a shotgun blast is one shot however many pellets land. The count stays when it gets away, on the next level, on a retry and after Continue, and in co-op everyone's shots count together. The tenth drops it: its body stays where it fell, and nothing follows you for the rest of the run. A new run starts with a new one. Body shots, explosions, the laser and cars never count.
- **It learns your habits.** It remembers, per level, where you stand still, crouch or hide (and for how long) and which ways you walk (a heat map of 4 m cells), and over the run how much you use the torch, run, crouch and shoot. Each way of getting rid of it that works twice teaches it a counter, announced on screen:
  - hiding → **it knows where you hide**: it checks your well-used hiding places first, and a learned one no longer hides you. It claws at it, loudly, for about four seconds first: get out, or light it up.
  - the torch → **your light holds it less**: the beam has to stay on it twice as long.
  - the gun → **it comes from behind now**: it approaches from outside your view.
  - running → **it waits on your way**: it heads for the most-walked place ahead of you.
- **It remembers you.** What it learned is kept on the device (`localStorage`, `hollow.follower.v1`) between levels and between runs. Habits fade a little every time you come back to a level, so it keeps up when you change how you play.
- **Co-op.** The host runs it and learns from everyone; it goes after the straggler (whoever stands farthest from the others). Partners draw it from the host's frames (ten a second, event `nm`), each machine decides whether a strike reached its own survivor, and a guest's rounds go to the host: a body shot as a passing event (`nh`), the shots to its head as a running total in the presence (`nk`), so a stutter of the connection cannot lose one. The host keeps the head count and sends it with its frames, along with what it has counted from whom (a new host carries on from there) and who fired the last one.
- `?follower=0` leaves it out. QA: `HollowTest.follower()` reports its state and memory; `follower('summon')`, `follower('place', {x, z, phase})`, `follower('teach', tactic)`, `follower('head')` (one shot to the head) and `follower('reset')` drive it.

## The score store

Nothing useful lies about on any map: no guns, ammunition, medicine, laser charges, cars or helicopters. Creatures pay for them (`public/store.js`).

- **Points.** Every creature has its price by how hard it is, from 60 for a Hollowed or a Shade to 200 for a Choir. A head shot pays half again as much, a distant one a little more, and kills in quick succession more and more. Bosses pay by far the most, and pay everybody who is there: the Congregation 1,500, the Butcher 2,000, the Eclipsed 3,000, the Hollow Mother 5,000; one that gets up and falls again pays a fifth. What each creature of the level pays stands along the bottom of the open store.
- **B** opens the store over the running game (on a phone, tap the score in the top corner). It is see-through and the middle stays open, because nothing stops for it: they keep coming, and you can keep walking. Click a thing, or press two numbers: its column, then the thing. **B**, the right mouse button or a click on nothing closes it.
- **For sale:** the sixteen other guns, each with a full magazine and spare rounds, and more rounds for a gun you own; six kinds of grenade; decoys; laser bursts; health; armour; a pickup truck, a scout helicopter and a gunship, which are set down out of the sky on open ground close by and crush what stands under them.
- **The score on the board never falls.** The number in the top corner is the money you have left to spend.
- **Money and what you own stay with your name:** see [Names and money](#names-and-money). Cars and helicopters are the exception: they stay on the level where they were bought.
- **One price everywhere.** A thing costs the same on every level (`ITEMS` in `public/store.js`). The prices are meant for many runs, because money and guns stay with a player: what one keeps is dear, up to 45,000 for the minigun, and what is used up costs a few minutes of fighting.
- **Health** is in the last column, on top: it makes one whole again at once, however much is missing, and it can be bought in the middle of a fight (press **B**, **6**, **1**, or tap it). It costs nothing when a boss is on its way: everybody is whole again then, and whoever is down gets up whole. Each level is also begun with full health.
- In co-op everybody has their own points and buys for themselves; a car that one of them buys stands there for all. More hands earn more, so on levels 2 and 3 every blow lands harder when there are partners (`mates` in `public/difficulty.js`).
- `?store=0` plays the old rules: guns, ammunition, medicine and cars lying about, and no store. QA: `HollowTest.store('open' | 'close' | 'buy' | 'points' | 'boss', …)`.

## Names and money

What a player owns is kept on the server under their name (`players.js` there, `public/wallet.js` in the browser): their money, guns with their rounds, grenades, decoys, laser charges and armour. It is there in the next game, on every level, in every co-op room, and after a death or a retry. A new player has nothing but the sidearm.

- **A name belongs to one player.** The first browser to type a free name gets it. The server gives that browser a secret key in a cookie the page's scripts cannot read, and keeps only the key's hash. Capital letters, spaces at the ends and the like do not make another name.
- **Typing somebody's name is not enough.** Anyone else is told that the name is taken. Its owner gets in on another device with the name's code, shown on the menu under **Code**. Wrong codes are limited to 12 an hour for an address and 100 an hour for a name.
- **Names from before.** Nothing in `scores.json` was changed. A name that stands on the scoreboard and that nobody has claimed waits 90 days for the browser it was played in. That browser proves it with its id, so the public board shows a one-way mark in place of ids. A name that was typed once and never played with is free again after a week.
- **One game at a time counts.** The last game begun under a name is the one that saves, so two open tabs cannot spend the same money twice, and a late save changes nothing.
- **When the server cannot be reached,** the browser plays on with its own copy and sends it later.
- The game itself runs in the browser, so somebody who knows how can give *themselves* money, as they can a score. They cannot reach what another name owns.
- Tests: `tests/wallet.test.js`, `tests/wallet.spec.js`. QA pages (`?qa=1`) keep nothing unless they are opened with `&wallet=1`.

You can fire at any time, standing, walking or sprinting; the shot goes as soon as the trigger is pressed (reloading still takes its time).

## The Eclipse's last stand

When the Congregation falls the sun comes back, and a hundred of the dead climb out round the altar. They stand and watch for 30 seconds, then run at the survivors. The north gate opens as before.

## The bestiary

The creatures of The Eclipse, Blood Eclipse, the Hollow Heart and the night town, and the Follower, are our own designs (`public/creatures.js`, `public/models/creatures/`). Each was painted as a picture, turned into a 3D body by a free model, painted from the picture again, rigged and animated; how, step by step, is in [`scripts/creatures/README.md`](scripts/creatures/README.md), and the tools and motion are credited in [`public/models/creatures/CREDITS.html`](public/models/creatures/CREDITS.html). Each comes as a near mesh and a far one with a single material and some thirty bones, so a crowd of them stays cheap.

## Atmosphere and case notes

- Procedural monsters have angular, asymmetric bodies, hooked fingers, and torn clinical remnants. The Warden is hunched and restrained; Stalkers have mismatched elongated limbs, and Crawlers move on contorted low limbs.
- **Faces** (`public/heads.js`). Each of these creatures wears a sculpted or scanned head: a skull for the Warden and the Gravekeeper, a corpse for the Stalker, a cracked doll for the Crawler and a banshee for the Shrieker. The jaw unhinges, the mouth moves with the voice and opens silently while you stare, the head snaps round to find you and sometimes convulses. Most have pinpoint eyes that show in the dark. Turning off **Disturbing effects** stops the convulsions. If a model cannot load, the procedural head stays. The artists (Creative Commons Attribution) are listed in [`public/models/heads/CREDITS.html`](public/models/heads/CREDITS.html); keep that file with the models. The Eclipse's creatures keep their own faces. Room detail includes stained bedding, privacy curtains, water damage, discarded records, and abandoned belongings; corridor detail adds worn surfaces, rails, overhead services, and wayfinding signs.
- Sparse working corridor lights leave stretches of darkness. Nearby practical lights share a small pool (up to three, one on low quality), alongside the player's torch.
- **Five wall-mounted case notes** are placed in the Infirmary, Records, Generator, Treatment, and Isolation B. Approach a note and press **E** (touch **USE**) to show its readable title and text; notes can be read again.
- A seeded atmospheric director schedules captioned footsteps, scrapes, pipe knocks, ventilation breaths, and smooth six-second power dips. It holds back ambient events during high threat, in shelters, and after exit power is restored. It never spawns or teleports monsters and never damages the player. Fuse noise and the exit alarm are separate gameplay alerts, not director-spawned threats.

Apart from the bestiary, The Eclipse's models, the creature heads and the creature voices, the models, surface textures, and atmospheric audio are generated procedurally.

No creature uses a woman's or a child's voice: the recorded creature voices keep only breath, growls, snarls, teeth and low voices, and every synthesized scream, howl, laugh and sob is held at or below 170 Hz in a grown man's throat (`VOICE_CEILING` in `public/audio.js`).

## Survival systems

- Four creature types: quiet flanking Stalkers, low ambushing Crawlers, alerting Shriekers, and the slow, durable Warden. Solo floors start with eight (B1), nine (S1) or eight (S2) creatures hunting (ten on the underground B2 with `?eclipse=0`), plus the sleepers; co-op adds four hunters to each floor for a pair (twelve on B1) and two more for each further player. Stalkers hesitate briefly when watched, then commit to a rush; staring never freezes them indefinitely. Breaking sight and hiding still work.
- **Ceiling sleepers and weeping.** Indoors, Stalkers start asleep clinging to the ceiling. One that sees a survivor close by, is lit by a torch, hears running, is shot or hears a loud noise near it wakes, crawls along the ceiling toward them, drops when about 3 m away and charges; with nobody around for a while it climbs back. Out of doors they walk. Stalkers and Crawlers weep when they find someone and keep weeping as they close in.
- **The manor and the night skyline** (`public/manor.js`, painted and built in code). B1 is dressed as a dark manor: oxblood damask over walnut panelling, herringbone parquet, a beamed ceiling, portraits along the walls and low amber light. Above ground, a ruined city stands round the garden and the graveyard, and a great house with lit windows and a red clock waits beyond the gate.
- Body-size-aware navigation routes creatures around furniture and closed doors. Shriekers call nearby threats; breaking sight, crouching, and noise decoys create opportunities to escape.
- Switchable weapons with distinct ammunition, fire rate, reload, recoil, spread, and damage: AR-27 carbine, M9 sidearm, SG-8 shotgun, KV-9 submachine gun (fast, light rounds), .44 revolver (six heavy rounds, cylinder reload), M24 marksman rifle (bolt-action, five rounds that drop a Warden in a few hits) and M249 light machine gun (100-round box, slower to walk with). Runs start with the sidearm; the others come from the store (keys **1**–**9**, **0**, **-** and **=** (each press the next of the heavy guns), **Q** or the mouse wheel switch, sprinting or not; one notch of the wheel is one gun, and it skips guns not found yet). The floor plan marks every gun still lying on the floor with a small silhouette of that gun at its exact spot. Only the selected gun appears in your hands; a shoulder torch provides light without a second hand-held prop.
- Four more, on keys **8**, **9**, **0** and **-**:
  - **XB-4 crossbow:** one bolt, no muzzle flash and nearly silent, so it only wakes a body lying right beside you. A bolt drops a Stalker, Crawler or Shrieker outright. Bolts stay where they land, stuck in the wall or on the floor under what they hit, and walking over one puts it back in your quiver.
  - **DB-2 coach gun:** two barrels fired as fast as you pull, nine pellets each, harder than the breacher up close and useless past a few rooms. It breaks open to reload both shells.
  - **FP-1 flare pistol:** one flare. It flies in a visible arc, lights the place red for about half a minute and pulls every awake creature within 16 m towards it, so it doubles as a long-burning decoy. A creature it hits catches fire, burns for a few seconds and comes for whoever shot it. Partners see every flare.
  - **NG-60 nail gun:** a 36-nail automatic that is quieter than the sidearm, quick to fire and weak beyond a few metres.
- **F** (or **N**) swings the gun butt at whatever is in front of you. It is quiet, staggers and shoves an awake creature, and kills a sleeping body (anything but a boss) before it wakes.
- Accelerated movement, sprint stamina, jumping, low-obstacle traversal, crouching, sliding, aim-down-sights, and camera/weapon motion.
- **Laser burst (G).** Red laser beams shoot out of the survivor on every side at three heights (ankle, chest and head). They reach 8.5 m in about a fifth of a second and sweep round. Every creature they reach in that time dies with its head cut off; the first two of a burst also lose an arm. That includes Crawlers and sleeping bodies on the floor, which the low beam cuts. Walls, closed doors and furniture stop the beams and shield whatever is behind them, and nothing beyond 8.5 m is touched. A run starts with one charge, and a survivor carries at most five. Each floor has two more lying in its corridors (three on S2), spread from near the start to the far side. Walk over one to take it; untaken charges are red stars on the floor plan. The burst is loud: it brings creatures within 30 m running and wakes sleepers within 14 m. The Gravekeeper is not cut down by one. Each burst takes 30 of its 90 health, so it takes three, or one to finish it off. In co-op, every player sees and hears everyone's bursts; the host decides what a guest's burst kills, and those kills count for the guest.
- An empty gun in hand starts reloading when rounds for it are bought. Fuses and keys are taken with **E / USE**.
- Monster hits reduce health without knockback, and body contact cannot shove the player through walls. Steady red screen corners intensify as health falls and recede when you are healed; the aiming area stays clear.
- **Caught.** Every creature kills in its own first-person sequence of about 3.5 seconds, ending in black: the Warden lifts you by the skull and slams you down, a Stalker tackles you and tears at your throat, a Crawler goes for your face, a Shrieker screams point-blank and bites, and the Gravekeeper impales you and buries you in a grave. Blood and cracks build up on the screen and the heartbeat runs down to a flatline; the death screen names the killer. After the first blows, a click or key skips to the end. Reduced motion keeps the framing without the shake.
- **Hits.** Every round lands somewhere: the head, neck, chest, gut, an arm or a leg, read from where the ray meets the creature's own body. A neck shot does half again as much damage, arms barely matter and legs a little; leg hits make it limp, and a heavy leg hit drops a Stalker or Shrieker to one knee for a moment. Each region reacts on its own: the head snaps back, a shoulder spins round, a knee buckles, the torso doubles over. How hard it reacts, how far it is knocked back (never through a wall), how much it bleeds and whether anything comes off all follow the gun's damage per round, its pellets and the range, so a .44 or M24 round slams a body back where a KV-9 burst makes it jerk and stumble, and only rounds that hit hard enough leave an exit wound. The Warden is barely moved and the Gravekeeper is never shoved or dropped to a knee, but both visibly flinch at every hit.
- **Gore.** Wounds stay on the joint they were shot into and move with it, exit spray paints the wall and floor behind a creature, wounded creatures leave drip trails, and corpses lie in spreading pools. A headshot kill can destroy the head and leave a pulsing neck fountain; a close blast can tear an arm or the jaw away. Chunks and severed limbs fall, bounce and stay where they land. Everything is pooled and capped, with less of it on low quality or with effects off; in co-op, guests see the wounds of their own shots but not the kill gore.
- **Deaths** carry the killing blow: a blast throws the body back, a destroyed head drops it where it stood, a body shot through the legs pitches forward, and with effects on it twitches once it is down. Flesh impacts sound wetter on the body, crack on a headshot and thud under a shotgun; a headshot or a gib gets a heavier hit marker and, in solo, a short hitstop.
- **Getting hit.** A creature's blow jolts the view toward where it came from and slows your legs for a moment, throws blood onto the screen on that side (raking gashes from Stalkers and Shriekers, a bite from below from a Crawler, heavy blunt splats from the Warden and the Gravekeeper) and, after a heavy blow, leaves your ears ringing and the world briefly dull.
- Directional creature audio uses irregular whispers, claw scrapes, guttural bursts, heavy creaks, and Shrieker wails, built from public-domain (CC0) recordings (`public/audio/creatures/`, sources in its `CREDITS.html`); footsteps, and any sound that fails to load, are synthesized. Quiet stalks avoid an immediate warning roar. Walls muffle the sounds, with a bounded, volume-limited mix rather than a continuous breathing loop for every monster. Every monster has a sound level (`LEVEL_OF` in `public/tension.js`): small ones are quiet and one voice stands for the pack, average ones get the middle, and the full drums, strings and roar are kept for bosses. The whoosh of a blow is heard whoever strikes. The menu, the pause screen (in co-op too) and the end screens are silent.
- Movement, gunfire, and light affect detection; the HUD shows contextual interactions.

The Warden takes 28 carbine body hits at full health. Ammunition is limited: retreat into a shelter, close and lock its door, crouch, and turn off your torch. Standing in an open doorway is not hiding. Use the bottom-of-screen prompt to see the current door or object action.

## Controls

| Action | Keyboard / mouse |
|---|---|
| Move / look | W A S D / mouse |
| Sprint | Hold Shift or Alt (forwards, or backwards at three-quarter speed; sideways does not sprint) |
| Jump / traverse low obstacles | Space |
| Crouch / slide while running | Hold C or Ctrl |
| Fire / aim down sights | Left mouse / hold right mouse |
| Reload | R |
| Switch weapon (guns you own) | 1–9, 0, -, = or Q / mouse wheel, also while sprinting |
| Open or close the score store | B |
| Gun-butt bash (finishes a sleeping creature) | F or N |
| Interact, read case note, use, close, lock, unlock | E; follow the contextual prompt |
| Throw a decoy | V |
| Laser burst | G |
| Expand map | M |
| Co-op voice: your mic / hear partners | T / Y |
| Pause / settings | Esc |

On phones and tablets, put your left thumb down anywhere in the lower left and the move stick comes to it; push it out past its ring, straight ahead or straight back, to sprint. Drag the right side to look. A tap on the score, beside the pause button, opens the store. **FIRE** and **AIM** also turn the view while you hold them, so you can fire and aim with one thumb. Buttons in the two corners provide fire, aim, jump, crouch, reload, gun-butt bash and pause; use, laser burst, grenade and decoy show only while there is something to use or throw. Tap the small map to open it, and its button to close it. The guns you carry stand at the bottom centre, the one in hand in the middle with one on each side: a short swipe moves one gun, a hard flick rolls through many like the time wheel of a phone's clock, and a tap on a side gun takes it. The gun's name shows while they turn.

Touch play has three settings, in **Settings**, shown only on touch devices:
- **Aim assist** (on by default): the view slows a little while it passes over a creature in your line of sight, and eases toward it while you hold **FIRE** or **AIM**. It never turns you through a wall or picks a target behind one.
- **Vibration** (on by default): a short tick per shot, a heavier one for the shotgun and other big guns, and a buzz when you are hurt or make a kill, on phones that allow it (Android Chrome; iPhone Safari does not).
- **Full screen** (on by default): starting or resuming play hides the browser bars and, where the browser allows it (Android), turns the game sideways. On iPhone, use Share, then Add to Home Screen, and open the game from there for a full screen.

Portrait and landscape layouts are supported; landscape gives you more room to see, and portrait shows a one-time hint saying so. While you play, the page does not scroll, refresh on a pull or zoom on a pinch or double tap. Phones start on the lowest detail tier (no post-processing or shadows), and on that tier the Eclipse horde's distant creatures animate at a lower rate.

Hold Fire for the automatic carbine. The sidearm and shotgun fire once per press/tap. Sprint, aim, and crouch are hold actions; release them to return to your normal stance. The torch slowly recharges while switched off.

Pause settings include adaptive/performance/balanced/high graphics, look sensitivity, master volume, camera motion, and **Disturbing effects**. Settings persist on the device. Turning off Disturbing effects disables power dips, film grain, gunfire flashes, and danger/damage flashes, and softens sudden creature cries independently of camera motion. The steady red **health** corners remain visible, including with reduced motion enabled. It does not remove monsters, prevent damage, or disable fuse/alarm attraction; atmospheric sounds and readable captions remain. Both motion and effects default to the browser's reduced-motion preference unless a saved setting overrides them.

Adaptive quality measures frame time over about two seconds of play and, below roughly 48 FPS, steps down through detail tiers and render resolution (the FPS readout shows the current tier and any reduced scale, such as `MEDIUM 85%`). It remembers where it settled on the device and starts one step above that next time. Actual FPS depends on device, browser, screen resolution, and thermal limits. Real-hardware performance is unverified; no desktop or phone frame-rate guarantee is made. Headphones make directional monster sounds easier to locate.

## Play together

Choose **Multiplay**, create a game, and share the four-character room code. Up to four players can play together: the host and up to three guests join from the same game server. The lobby lists everyone in the room, and the host starts the round once every player present is ready (at least two).

Everyone explores the same seeded ward. The ward scales with the group: on B1 twelve creatures hunt a pair, fourteen hunt three players and sixteen hunt four (every lower floor adds the same to its own hunters), and the floor's sleepers fill the remaining creature slots (up to twenty in all). A co-op run goes through all five floors like a solo one: once every player on a floor is out or down and at least one got out, the host builds the next floor and everyone goes on to it together, on the same layout. A player who joins (or rejoins) while the run is past B1 waits in the lobby and enters with the next run. Each player carries their own guns, rounds, decoys and laser charges down, and the run's score; a player who fell comes round on the next floor with at least half health. If everyone falls on the same floor and nobody got out, the host's **Retry** sends the whole group back to the start of that floor (a new layout), each player with the kit, score and time they had on arriving there, like a solo retry; on B1 it is simply a new run. The run ends when the cemetery gate on S2 is escaped. In co-op there is no Gravekeeper: S2's gate opens on its three crypt keys and its release. Every player starts with the sidearm, and each takes their own carbine from the Armory. Pickups are claimed by whoever reaches them first; ammunition belongs to the player carrying it. Fuses are shared, and the host synchronizes exit power, the release countdown, and the gate's open state. A guest can request activation but cannot independently finish the release. Friendly fire is always on: a partner's rounds hurt about as much as a creature's bite (roughly 12 per rifle round, 16 per pistol round, up to 75 for a close shotgun blast), and it can kill. Each partner is drawn as a modelled survivor carrying their equipped weapon, with walk, crouch, aim, reload and firing animation. A player who falls goes down where they stand, under a grave (a mound and cross with their name, a red ring on the ground and a red cross on everyone's floor plan), and spectates a living partner (press Space to switch between them). A living partner who stands in the ring and holds E (USE on a phone) for five seconds brings them back on the spot with 40 health and three seconds' grace; letting go, stepping out of the ring or hiding starts it over, and the fallen player is told who is reviving them and how far along it is. So the run goes on as long as anyone is still standing: the round ends for everyone only once every player is out or down. Pausing does **not** pause a co-op round or its shutter countdown. Each partner's result goes on the scoreboard, marked co-op, when the run ends (or the host leaves); only an escape through S2's gate counts as escaped.

**Voice chat** (`public/voice.js`). Everyone in a co-op room can talk, in the lobby, in play, paused and while spectating. Three buttons carry it: the microphone (off until you turn it on, or **T**), the speaker (hear your partners or not, **Y**) and the players' panel, where each partner has their own volume (0–200%) and mute. Those choices change only what you hear and are remembered on the device by player name. On desktop the pointer is captured during play, so pause to open the panel. Speech goes as 16 kHz IMA ADPCM through the same `/ws` connection as the game (about 90 kbit/s while someone is talking, nothing in silence), so it needs no peer-to-peer or third-party service; browsers allow the microphone only over HTTPS or on localhost.

The WebSocket endpoint is `/ws`. The protocol permits up to four connections in a room (a host and up to three guests), two room subscriptions per connection, and 1,024 active rooms. Oversized messages and invalid protocol frames are isolated to the offending connection. Idle clients are checked by a heartbeat. This is a lightweight client/host-authoritative game, not an authoritative anti-cheat server.

Motion and state travel separately. Each survivor sends a small pose frame 30 times a second (with the host's, the creatures; one lying still is sent as `0`) as a passing `emit` event that the server relays and does not keep. Everything else (doors, fuses, pickups, damage, the gate) is sent as presence when it changes and at least five times a second, and the server keeps it for anyone who joins late. Both are stamped with the sender's clock. The receiver draws partners and creatures between snapshots (`public/netsmooth.js`), a little behind the newest one. How far behind depends on the link: one send interval plus the lateness of most packets, between 40 ms and 300 ms. Clocks on the two machines do not have to agree. A step of more than 5 m is drawn as a cut, not a slide. If nothing arrives, partners and creatures run on at their last speed for up to about 0.35 s (easing off, never more than 0.2 s of travel) and then hold. When frames return after a stall, the picture catches up at up to three times real time, so it is current again within a few tenths of a second rather than lagging for seconds; ordinary jitter is still absorbed at no more than 30% fast. Guests draw the Eclipse's and Blood Eclipse's creatures the same way between the host's ten frames a second, which now carry the host's clock.

The pose, creature and level frames go straight from player to player over WebRTC when the players can reach each other (`public/bridge.js`), pinged four times a second. While the answers are late (a path that may just have died), those frames also go through the server, and the receiver keeps whichever copy is newer by the sender's clock; voice is never doubled. A backed-up direct channel hands the stream to the server instead of dropping it. Players whose networks cannot reach each other directly use the game server's own TURN relay (`coturn` in `docker-compose.yml`) over UDP, so a lost packet costs one frame, not a hold-up of everything behind it as over TCP. `GET /ice` hands each page twelve-hour relay credentials; the pause screen says **Direct link**, **Relay link (UDP)** or **Through the server**. A pose frame that would queue behind a backed-up connection is dropped (the next one replaces it) on the client and the server. A guest's door opens or closes at once, and the host's answer replaces that guess once the host has dealt with the request.

Opening a connection retries once, with timeouts. An interrupted live round is reported instead of silently resuming with a new host/peer identity; return to the co-op menu to create or join a fresh session. Scoreboard polling recovers automatically when the connection returns, and local results remain on the device.

## Verification

```bash
npm run check
npm test
npx playwright install chromium
npm run test:browser
```

`npm run test:all` runs the complete check sequence once the browser is installed. On a minimal Linux machine, `npx playwright install --with-deps chromium` also installs required browser system libraries.

The existing suites include:

- **Layout and navigation:** 250 deterministic ward seeds covering stable room geometry and objective locations, long main halls, enclosed rooms, shelter isolation, and independent service loops; 1,100 furnished navigation routes using actual room colliders and all four monster sizes; movement contacts and weapon/monster rules.
- **Procedural visuals and audio:** angular asymmetric creature models and additive animation poses, non-emissive eyes, bounded/disconnected spatial audio voices with occlusion and distinct creature cues, clinical room detail and clear navigation axes, deterministic surface maps, sparse corridor fixtures, route-aware exit signs, bounded geometry/draw counts, and resource disposal. These structural checks do not establish visual realism or real-device speed.
- **Server and bridge:** local asset MIME/cache handling, path traversal, score validation and persistence, WebSocket presence/room limits, malformed clients, heartbeat cleanup, and timeout/reconnection behavior. A live-server test exchanges co-op state between two independent bridge instances.
- **Campaign:** frozen floor rules, 250 connected and sealed seeds for each lower floor, furnished routes for all four monster sizes, and the sleeper and gunfire wake rules (`tests/floors.test.js`). In the browser (`tests/campaign.spec.js`): the sidearm-only start and weapon pickups; sleepers woken by walking, sprinting, the torch and gunfire (nearest first), chain wakes, and a crouch past in the dark that leaves them asleep; the B1 descent with the kit carried; retry and Continue from the B2 checkpoint; the B2 floodgate up to S1; and going back through the doors onto a level as it was left. Unit tests for the level memory are in `tests/levels.test.js`.
- **Browser UI and gameplay:** WebGL boot, menus/settings, movement, single-equipped-weapon rendering, automatic ammo/supply pickup and two-peer claim ownership, wall/door contact without hit knockback, persistent health corners, stalk-and-rush behavior, shelter concealment, medical aid, fuse-powered escape, two-peer world/fuse/door synchronization, and touch controls/layouts, using an isolated temporary scoreboard.
- **Above ground, guns, kills and hits:** the Garden and Graveyard checkpoints, retries and Continue, the Gravekeeper's toll, rise, attacks, enrage, death and its own kill, and the outdoor draw budget against B2 (`tests/above-ground.spec.js`); every gun picked up, selected, fired, reloaded and drawn on the floor plan at its spot (`tests/guns.spec.js`); each creature's kill sequence, skipping and reduced motion (`tests/kills.spec.js`, `tests/killcam.test.js`, `tests/kill-audio.test.js`); the hit-region classifier against raycasts on the real creature meshes, region damage, reactions, kneeling and deaths that rest on the floor, pooled gore within its caps, and the survivor's hurt effects (`tests/hitzones.test.js`, `tests/monster-hits.test.js`, `tests/gore.test.js`, `tests/hurtfx.test.js`, `tests/hits.spec.js`).
- **Co-op motion:** the playout clock and snapshot interpolation on clean, jittery and stalling links, against the old per-frame slide (`tests/netsmooth.test.js`); passing events relayed in order and never kept, and four players' pose frames all delivered (`tests/server.test.js`); events sent, heard and dropped on a backed-up socket (`tests/bridge.test.js`). In the browser (`tests/netsmooth.spec.js`): pose frames and state on the wire at their rates, still creatures sent as `0`, a partner and a creature drawn where the host has them after a step and a cut, and a guest's door that answers at once and is then confirmed by the host.
- **Laser burst:** charge placement, beam reach against walls and furniture, which bodies a burst cuts, and the pooled beam effect (`tests/laser.test.js`). In the browser (`tests/laser.spec.js`): one charge at the start; creatures on every side and a sleeper are cut down and decapitated, while one behind a wall and one out of range are spared; kills and score; pickups that are the same for a seed and capped at five; charges carried to the next floor and restored on a retry; the Gravekeeper losing 30 health per burst; and a co-op guest's burst and pickup confirmed by the host.

This is a coverage overview, not a claim that these commands have passed on the current build. Existing escape and co-op tests do not explicitly verify every new release/alarm condition. Dedicated verification is still needed for all five note interactions, director pacing and non-damaging behavior, fuse/alarm attraction, effects persistence and independence from motion, exact simulation-time release and host/guest gate agreement, and raw-delta elapsed time under slow frames.

Loopback-only `?qa=1` hooks let browser tests position players and monsters for individual mechanics; these mutation hooks are disabled on non-loopback hostnames. Tests are not a full human playthrough or a device benchmark. Mobile browser emulation is not a substitute for checking frame rate and touch comfort on real phones.

For a controlled renderer comparison, run `node scripts/profile-renderer.js`. It profiles the same seeded scene with rendering optimizations enabled and disabled through temporary browser responses, checks image equivalence, and writes results to `artifacts/performance.json`. It does not modify the game or production scores. Run it without other browser tests competing for the GPU. This compares rendering optimizations in the current build, not the original game, and software-renderer timings are not real-phone FPS measurements.

## Deploy

For production installs without the browser-testing packages:

```bash
npm ci --omit=dev
npm install -g pm2
pm2 start server.js --name hollow
pm2 save
pm2 startup
```

Run the startup command printed by PM2. Keep `DATA_DIR` on persistent storage and back up `scores.json` and the folder `players/` (names, money and what players own). Both SIGINT and SIGTERM flush pending scores before exit.

For a dedicated domain, point DNS to the server and proxy through nginx:

```nginx
server {
    server_name hollow.example.com;

    location / {
        proxy_pass http://127.0.0.1:3077;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_read_timeout 3600s;
    }
}
```

For `example.com/hollow/`, use this location instead. The trailing slashes matter:

```nginx
location = /hollow { return 301 /hollow/; }
location /hollow/ {
    proxy_pass http://127.0.0.1:3077/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_read_timeout 3600s;
}
```

Validate/reload nginx, then configure HTTPS with your normal certificate tooling. Set `TRUST_PROXY=1` only when this controlled reverse proxy is the sole way to reach Node: it allows the score cooldown to identify separate player IPs. Without it, forwarded headers are deliberately ignored.

The supplied Docker Compose file uses an existing external Docker network named `web`, intended for a reverse-proxy deployment, and a persistent `hollow_data` volume. It does not expose a host port by default. Create/use that network and route the reverse proxy to `hollow:3077`, or add an appropriate local port mapping for your own setup.

The co-op relay (`coturn` service, host networking) reads `TURN_SECRET`, `TURN_PUBLIC_IP` and `TURN_PRIVATE_IP` from an untracked `.env` beside the compose file (`TURN_SECRET=$(openssl rand -hex 32)`). The firewall must let in UDP 3478, TCP 3478 and UDP 49160-49260. It refuses to relay to private addresses. Without the ports open, players simply fall back to the server path as before.

## Server settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3077` | HTTP and WebSocket listening port |
| `HOST` | `127.0.0.1` | Bind address; `0.0.0.0` allows LAN/container access |
| `DATA_DIR` | `./data` | Directory containing persistent `scores.json` and `players/` |
| `TRUST_PROXY` | unset | Set to `1` only behind a trusted proxy that overwrites `X-Forwarded-For` |
| `TURN_SECRET` | unset | Shared secret of the co-op TURN relay (coturn `static-auth-secret`); keep it in the untracked `.env`. Unset: `/ice` offers public STUN only |
| `TURN_HOST` | unset | Host name players reach the relay at (`horror.wmirshod.uz` in `docker-compose.yml`) |
| `PRECOMPRESS` | on | `node server.js` compresses every asset at start-up and upgrades each to maximum brotli in the background (about 11 s of one core, once). `0` compresses on first request at faster settings instead |

`GET /health` returns `ok`. Only files inside `public/` and the explicit Three.js vendor path can be served.

Loading is built to cost the server as little as possible and to put the work on the player's machine:

- Each file is read once and kept in memory with its brotli and gzip bodies, keyed by size and modification time, so edits are picked up without a restart. Text assets travel compressed (about 4.8 MB of start-up JavaScript becomes about 0.9 MB).
- `index.html` is always revalidated. The server stamps each local script, stylesheet and font it references with `?v=<that file's content hash>`, and three.js with `vendor/three@<version>/`, and writes every file's stamp into the page (`window.HollowAssets`), so scripts load models, recordings and each other under their own stamps too. Those URLs are cached by browsers for a year (`immutable`), so a returning player starts the game without asking for a single file, and after an update downloads only the files whose content changed (about 130 KB for a change to `game.js`, where one stamp for everything meant all ~15 MB again). Unversioned URLs keep revalidating through ETags, and `/vendor/three/...` is cached for a day.
- `/api/scores` is serialized once per change and answers an unchanged poll with an empty `304`.
- In the browser, spare CPU cores paint the procedural textures in Web Workers (`prepaint.js`, `texture-worker.js`) while the engine downloads and the GPU starts. Creatures of one kind are built once and cloned.

A reverse proxy should pass `Content-Encoding` and `Cache-Control` through unchanged; nginx's defaults do. Serve players over HTTP/2 or HTTP/3 (for nginx, `listen 443 ssl http2`; Caddy does by default): start-up is about 35 requests, which HTTP/1.1 spreads over six connections and several round trips.

## Scoreboard and trust

Every finished run is submitted: solo or co-op, escaped or fallen, with its kill-streak score, time and kills. `data/scores.json` keeps one best run per browser identity, mode (solo or co-op) and player name, so players sharing a browser and both co-op partners each keep their own entries. Escapes rank above runs that ended in the ward, then higher score, then the faster escape (or the longer survival); the public board shows the top 100, and the menu lists the top ten plus the player's own best solo and co-op runs. Names are sanitized, escapes are bounded to 15–7,200 seconds and fallen runs to 0–7,200, scores to 0–1,000,000, kills to 0–12, request bodies are limited, and submissions have a three-second per-IP cooldown (the game retries when two co-op partners share a network). Files from older versions load as solo escapes. Scores are written through serialized temporary-file renames and flushed during graceful shutdown.

These checks prevent malformed data; they do **not** prove a run was legitimate. Scores and co-op state are reported by clients, scores are not verified, and deliberate cheating is possible. Do not use this board for prizes or security-sensitive rankings. To remove an entry, stop the server, back up the score file, edit that record, and restart. A claimed name's runs are taken only from its owner, whichever device they play on.
