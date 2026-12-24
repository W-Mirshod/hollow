# The Severed (`severed`, Eclipse kind `skull`, 0.9 m)
- Near 6,999 triangles, far 1,800, 18 bones: Head, jaw, wing1-3 l/r, skin l/r, spine_1-5, tail_1-3 (bony back tail).
- severed.glb 577,608 bytes (near 768 px, far 384 px); severed_lo.glb 280,096 bytes (512 px). Budget 0.6 / 0.3 MB.
- Clips, 30 fps, all in place, speed 0: idle 2.4 s, fly 1.0 (loses the beat, tips, catches itself), glide 2.0, dive 1.0
  (loops), attack2 0.87 (rears up, teeth shut, then the scream; plays once), hit 0.6, death 1.5 (lies on its left
  cheek, white eye up; hold the last frame).
- Game side, tried in `game_test.diff` (test only, not for merging as it is): warn = attack2 once, dive = dive, retreat
  or fast = fly, else glide / idle. Dead: no spin, stop the fall at pos.y = size / 2, play death once and hold.
- LOOK.skull that worked: tint [.42, .41, .41], grey 0, wet .6, rim .35. Brighter or more rim looks like plastic.
- eyes is null on purpose: one eye is a white ball in the texture, the other a torn hole.
- Own work on the raw shape (prep.py): two wire strands cut, the ball in the torn socket made a black pit, back of the
  skull given veins, bruises and the torn-off scalp with bone and a knocked-in hole (the picture does not show the back).
- Jaw, teeth, wings, neck and tail weights are analytic (weights.py), not heat weights: teeth stay whole.
- Normals in the pit, mouth and nostrils face front and have no shine: the game's backlight made them look like glass.
- build.sh lists the steps. joints.json replaces guess_severed.json; clips.json = severed.json (recipe for air.py),
  the motion itself is in motion_severed.py.
## Weak
- Seen from under half a metre the teeth are a little soft (768 px for the whole body).
- One mouth corner (its right) stretches about 5 cm at the widest scream; it lies in the shadow of the cheek.
- Far mesh: one small dark wing tip at the back right; the wing edge is coarse.
- Checked in Chrome at 1-2 frames a second (software rendering): the clips' speed in the real game was not seen live.
