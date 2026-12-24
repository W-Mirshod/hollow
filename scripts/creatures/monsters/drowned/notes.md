# The Drowned
- Near mesh 13,976 triangles, far mesh 2,997; 26 bones; one mesh and one opaque material each; 4 weights a vertex at most.
- drowned.glb 1,066,772 bytes (1024 colour, 1024 normal, 512 roughness; far mesh 512/512/256). drowned_lo.glb 383,972 bytes.
- 1.12 m at its highest in idle (the knees), feet on y = 0, faces +Z. `deep`: rise starts 2.2 m under the floor, needs no sinking of its own.
- The rest pose is the crawl itself. joints.json holds the joints of the standing body it was folded from (metres).
- roster.json has `eyes`; the game's drowned line in public/creatures.js needs the same: [.061, .285, .171] (it is null there now).

| clip | length | speed | notes |
|---|---|---|---|
| idle | 4.0 s | - | breathes, head drops on its side and snaps back; loop gap 0 |
| walk | 1.6 s | 1.55 m/s | loop gap .12 cm; planted hands and feet slide .004 m/s (median), 95% under .58 |
| run | .8 s | 4.9 m/s | loop gap 0; .012 m/s (median), 95% under 1.9, all in the frames where a palm or heel peels off |
| attack, attack2 | 1.0 s | - | lunge with the jaw open, and a raised slap; both land at .3 s |
| hit, scream | .6, 2.2 s | - | |
| death, rise | 1.9, 3.0 s | - | death rolls over and stays flat, .58 m at its highest; rise claws up through the floor |

Worst stretch (edge against rest, near mesh): death 5.0x (hip rag), scream 4.7x (mouth corners), rise 4.5x, attack 4.0x, attack2 3.7x, hit 3.2x, the rest under 2.8x.
Weak: the hip rags are flat stiff blades; a blocky slab of hair under the left jaw; a small nick where hair meets the left shoulder; the far mesh dips up to 1.7 cm under the floor in walk and run and tears wide at the mouth corners (6.6x).
Legs (09:15 update): build/knee_d.py starves them round the knee and cuts the folded club to a kneecap; build/kneepaint_d.py paints tendons, shin and veins into the maps.
Pictures: sheet, face, clips, game (high), game_phone (low). Build: build/make.sh (all steps), tools/ (checks and pictures).
build/rig_d.py holds the weights (no weights.py). The red patch on the left forearm is meant to be there.
Game: heart.js lets shots through above 1.15 m, but in attack, attack2 and scream the face rears to 1.6 m, so shots at it then miss; a head hit
needs .94 m, which is the level of its eyes in idle, so the mouth counts as body. Not changed.
