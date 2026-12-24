# The Mourner (`mourner`, Eclipse kind `stonewing`, 1.7 m)
- Near 9,992 triangles, far 2,496, 24 bones: pelvis, spine 2, neck, Head (all three heads), jaw, arms 4 + 4 (one finger
  bundle a hand), wing1-3 l/r, legs 2 (robe and feet, stiff), sinew 2. One material each, 4 weights or fewer.
- mourner.glb 922,924 bytes (1024/1024/512, far mesh 512); mourner_lo.glb 309,400 bytes (512/512/256). Budget 1.0 / 0.4 MB.
- Clips, 30 fps, in place, speed 0: idle 3.2 s, fly 1.47, glide 3.0, dive 1.0 (loops); attack2 0.87, hit 0.8, death 1.5 (once,
  hold the last frame: face down, wings spread, lowest point on the floor).
- Statue: idle 0, idle half way (1.6 s), glide 0, attack2 at 60 % (0.52 s) stand upright, both feet at height 0 (statue.jpg).
  Bones that never move in a clip have no channel: when a clip is frozen by hand, put the skeleton in its rest pose first.
- Game side, tried in `game_test.diff` (test only; it also holds the Severed's lines): warn = attack2 once, dive, fly, glide / idle.
- LOOK.stonewing that worked: tint [.36, .365, .37], grey 0, wet .75, rim .22. Brighter looks like fresh plaster.
- eyes is null on purpose: they are black wet balls in the mesh.
- Own work on the raw shape: red slab under the hem out, a second nose on the back of each side head replaced by a mirrored
  half, feet levelled; mouth, 19 teeth, gums, tongue, eyes, torn cheeks, four broken wing places, three sinews modelled here.
- rig.py cuts the stone where the sculpt had run together (wing with waist and sleeve, sleeve with ribs) and closes both
  sides, so the wings lift off like broken blocks and no feather stretches there.
- build.sh lists the steps; clips.json = mourner.json (recipe for air.py), the motion itself is in motion_mourner.py.
## Weak
- Armpits: in dive and death the sleeve still stretches, up to about 16 cm; it reads as cloth, not as stone.
- From behind, the edge between the side faces and the back of the head shows; the hair there is painted, not modelled.
- Closer than about half a metre the face is soft (1024 for the whole body) and the lips look a little glossy.
- Phone file: fingers are one wedge, nose and hairline are faceted, no tongue, gums or sinews.
- Checked in Chrome at 1-2 frames a second (software rendering): the clips' speed in the real game was not seen live.
