# The Sewer Hound (`sewer`, night-town `hound`)
A long hairless body between man and rat, too many ribs, a rat's tail, human ears, no eyes: the face is one hole of human teeth.
- Near 13,999 triangles, far 3,000, 26 bones, one material each. `sewer.glb` 1.05 MB, `sewer_lo.glb` 0.43 MB.
- Four jaws, a bone each: `jaw_u`, `jaw_d` (teeth), `jaw_l`, `jaw_r` (cheek corners). Half shut at rest, they gape in `attack`, `attack2`, `hit`, `rise`, `scream`.
- Height 1.4 is the game's size; the metres in the file are the game's metres (skull top at 1.16 m, low in every clip; 2.9 m with the tail).
- Clips: idle 4.0 s; walk 0.8 s at 1.7 m/s; run 0.467 s at 5.4 m/s; attack and attack2 0.9 s, blow at .30 s; hit 0.5 s; death 1.9 s
  (rolls on its back, lies on the floor); rise 2.5 s from under the floor (`deep`); scream 1.8 s.
- Motion is our own script (tools/quad.py + sewer_clips.py), no capture data. Hands are pinned to the ground, so no sliding at these speeds.
- Not the brief's flower-petal jaws: they looked like a known film monster, so the mouth is a wide human one with four corners.
- In city.js the town's lamps are orange; `hound: { tint: [.50, .55, .58], rough: .42 }` in LOOK keeps the skin a dead grey-pink under them.
- Rebuild: tools/ (`body.sh`, `pack.sh`, `deliver.sh`); picture `design.png`, cut-out and full 295k mesh in src/.
- Weak: no toe bones (26-bone budget), so claws turn as one piece; the right side was never in the picture and is a little plainer.
