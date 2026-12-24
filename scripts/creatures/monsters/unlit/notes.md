# The Unlit (Blood Eclipse, replaces the Shade)

- Near mesh 13,999 triangles, far mesh 2,999, 26 bones, one opaque material each, at most 4 weights a vertex. `unlit.glb` 0.84 MB, `unlit_lo.glb` 0.35 MB
  (1024 / 1024 / 512, phone 512 / 512 / 256).
- **It has no eyes: `eyes: null`, and the game must draw NO coals for it.** The game copy tested here still floated two orange ones beside the head; `w/gs.js` hid them for game.jpg.
- `rise` starts wholly under the ground: `"deep": true`, the game must not sink the body as well.
- Bones besides the biped's: `arm2_upper/lower_l/r` (small arms, hand rides on the forearm), `lip_l`, `lip_r` (the halves of the face). No `ball_*`.
- The mouth is modelled (`mouth.py`): 31 teeth on the slit, 22 hooked fangs deeper in, a throat that goes to black. The far mesh has both rows too.
- Clips, ground speed at 1x: idle 5 s, idle2 5 s, walk 2 s (1.5 m/s), walk2 2.2 s (1.2), run 1.2 s (3.0), sprint 1.07 s (5.1), attack and attack2 1.17 s (hit at .5 s),
  hit 1 s (a loop, for burning), death 2 s (keeps its last frame), rise 1.8 s, scream 2 s. All keyed by hand in `unlit_clips.py`, no captured motion.
- Light: right as it is with tint 1 and roughness .8 in LOOK.shade; do not darken the skin further.
- Checked: clip lengths in the packed files; on the exported model, loops close within .3 cm; skin never more than 5 mm under the floor except in `rise`; planted soles slide under .07 m/s.
- Seen in the real level (L3, clear and at 30, 60 and 90% eclipse, posed and hunting by itself; phone file at low quality), no page errors.
- Weak: armpits and lips stretch up to 3x for a moment in attack2 and scream; from the side the muzzle is a little like a beak; fingers do not bend, small arms have
  no wrist; toes are simple; attacks start 17 cm off the idle pose (the game's .25 s blend hides it); the far mesh is angular at the shoulders up close.
- Build: `scripts/run.sh` lists every step.
- Two traps in the shared kit: `motion.finish()` exports at the blend's frame rate (set 30, or every clip is 1.25x slow), and `spring(loop=True)` leaves loops
  up to 15 cm open (see the wrapper in `unlit_clips.py`). `kit/gshot.js` lands in L5, not L3: use `T.floor(T.route().ossuary)`.
