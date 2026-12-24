# The Glutton (Eclipse `ghoul`, replaces the Sow)

- Near mesh 13,999 triangles, far mesh 2,999, 26 bones, one material each, at most 4 weights a vertex. `glutton.glb` 1.06 MB, `glutton_lo.glb` 0.38 MB.
- The belly's two sides are the bones `lip_l` / `lip_r` (hinges in the flanks). The organ in the middle stays with the body, so the wound opens round it;
  the teeth ride on the sides and do not stretch (`flaps.py` finds the groove between the two and weighs along the skin).
- Eyes shut and dead: `eyes: null`. `rise` starts wholly under the ground: `"deep": true`, the game must not sink it as well.
- Clips, ground speed at 1x: idle 0, idle2 0 (pulls its own mouth open), walk 1.13, walk2 0.93, run 2.5, sprint 3.9, attack (the bite, lands at .5 s),
  attack2 (both fists, .5 s), hit, death 2.8 s (sits, then falls on its back), rise 2.8 s (hands first), scream 2.2 s.
- `run` and `sprint` are made from nothing (`keyer.strider`), at the speeds the game asks for: planted feet cannot slide. The walks are 100STYLE takes
  (BigSteps_FW, Heavyset_FW; CC BY 4.0), steps locked. Everything else is keyed in `glutton_clips.py`.
- Light: its pale skin burns out under the Eclipse with the Sow's numbers. This looks right in eclipse.js LOOK:
  `ghoul: { tint: [.46, .44, .44], grey: 0, wet: .65, rim: .4 }` (game.jpg is taken with it).
- Checked: loops close (0.0 cm), skin never deeper than 3 cm under the floor but in `rise`, picture and shape agree to 97%.
- Weak: in `attack2` the armpit stretches while both arms are straight up (about 0.1 s). Fingers do not bend on their own.
- Build (scripts/run.sh has every command): gen.sh, fix.sh, `lowpoly_keep.py` (2.3 m, 14000, regions.json), `bake_reach.py`, autorig (joints.json), `flaps.py`
  ai3d/build.py (clips.json), `glutton_clips.py`, pack.mjs with `"nq":85,"level":"high"` (`nq` = quality of the normal map, one word added to pack.mjs).
