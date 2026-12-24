# The Ashen (Heart of the maze)
A bleached, cracked skull on a dried skeleton; the lower face is split into two fanged jaw arms; bone blades grow over both forearms.

Files: `ashen.glb` (near 13,999 + far 3,000 triangles, 24 bones, 1.04 MB), `ashen_lo.glb` (far mesh only, 0.36 MB). Textures 1024/1024/512 near, 512/512/512 far.
Clip speeds (m/s, also inside the files): walk 1.35, walk2 1.05, run 3.3, sprint 6.0. Blows land at .3 s, `rise` starts 25 cm under the ground.

heart.js LOOK: `ashen: { tint: [.64, .60, .56], rough: .9 }` (at .8 the skull burns out in the torch light; tried in the game).
Eyes: null. The sockets are empty and dark on purpose. If a glint is wanted: `eyes: [.043, .115, .165]` (measured, not tried in the game).
Bones beyond the usual: `jaw_l`, `jaw_r` (the jaw arms; rest pose is wide open). Blades are rigid on `lowerarm_l/r`, cloth hangs on `pelvis` and the thighs.

Checks: outline against the design .916; planted feet slide 2.1 cm at most (sprint's landing frame 4.5 cm); no bone flips; loops close within .04 cm;
no blade enters its own body in any clip; nothing goes under the floor except in `death` (left blade 22 cm for a moment as it falls, 5 cm at the end).

Rebuild: `build/make.sh ashen fix mesh rig far clips pack` (see its head; needs the 3D kit). Own steps: `proj_a.py` + `back_layer.py` (unseen side),
`finish_a.py` (shadows in the colour), `parts.py` (fangs, cord, cloth, blade points), `lowpoly_a.py`, `bake_a.py`, `weights_a.py`, `far_a.py`, `ashen_clips.py`.
Weak spots: up close the skull's outline shows its facets; cloth moves with the legs, it does not swing; game pictures are posed stills (high tier: game.jpg, game2.jpg; phone file: game_phone.jpg), no fight was played through.
