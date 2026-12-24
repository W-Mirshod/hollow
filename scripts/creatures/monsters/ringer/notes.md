# The Bellringer
- Near mesh 13,985 triangles, far mesh 2,999; 26 bones; one mesh and one opaque material each; 4 weights a vertex at most.
- ringer.glb 1,063,452 bytes (1024 colour, 1024 normal, 512 roughness; far mesh 512/512/256). ringer_lo.glb 398,920 bytes.
- 2.25 m tall, feet on y = 0, faces +Z. `deep`: rise starts 2.27 m under the floor and needs no sinking of its own.
- eyes: the seeing eye and the blind one sit 2 cm to its left of the middle, so the glint is up to 2 cm off either.

| clip | length | speed | notes |
|---|---|---|---|
| idle, idle2 | 4.0, 5.0 s | - | the bell tolls from side to side; it tries to tear the bell off. Loop gaps 1.2 and .2 cm |
| walk, walk2 | 1.0, 1.1 s | 1.315, 1.213 m/s | planted foot slides .04 and .07 m/s (median), up to .68 in the frames where the foot rolls over |
| run, sprint | .73, .57 s | 2.40, 4.15 m/s | .08 and .10 m/s (median), 2 m/s in the single landing frame; sprint holds the bell on with the left hand |
| attack, attack2 | 1.0 s | - | bell butt and rope lash, both land at .3 s |
| hit, scream | .7, 2.8 s | - | |
| death, rise | 1.9, 3.0 s | - | death holds its last frame, flat on its belly, the face looking out along the ground |

Worst stretch (edge against rest, near mesh): rise 4.1x, sprint 3.9x, run 3.6x, attack 3.4x, scream 3.3x, death 3.2x, the rest under 3.1x.
All of it is a few short edges (at most 54 a clip over 2x) in the cloak's hem, the right elbow and the wrists.

Weak: the near mesh splits into about 1,800 texture patches; the bell's lip shows small notches from very close; at arm's length
there is a small dark nick by one nostril; the far mesh's cloak edge is ragged; the bell's far side is painted from the front.
Pictures: sheet, face, clips, death, game (high), game_phone (low). Build: build/make.sh (all steps), tools/ (checks and pictures). Packing moved no bone more than .13 degrees or 1 mm.
