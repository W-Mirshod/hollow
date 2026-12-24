# The Seraph (`seraph`, Eclipse kind `fiend`, 1.9 m, a flyer, in place of the Carrion wasp)
- Near 9,999 triangles, far 2,499, 26 bones, at most 4 weights a vertex, one mesh and one opaque material each. Origin at the tip of the tail.
- seraph.glb 978,396 bytes (1024 / 1024 / 512, far 512 / 512 / 256); seraph_lo.glb 323,400 bytes (512 / 512 / 256). Budget 1.0 / 0.4 MB.
- 1.9 m from tail tip to crown, but the wings span 3.4 m at rest: the hit shape should follow the body, not the wings.
- Clips, 30 fps, in place, speed 0: idle 3.0 s, fly 1.4, glide 3.2, dive 1.0 (these loop, first = last frame); attack2 1.0 (face snaps at the
  player at .34-.40 s, holds until .80, then tips into dive); hit .6; death 1.5 (hold the last frame).
- Death is made for the game's fall of .6 s: from .6 s on the lowest point is on y = 0. It lands on its back, wings thrown open, .60 m high at the end.
- It has no eyes, so eyes is null and no eye glow is wanted.
- The head has its own close-up shape (512) with single teeth and a real throat, grafted at the neck (graft.py). The spine tail is built by tail.py,
  because the generator dropped the thin end of it.
- make.sh <step...>: head body graft low bake rig clips sheet pack look. It expects ~/work/seraph and src/tools in ~/work/tools.
- Packed with meshopt level "high". Loaded and shown in the real game (game.jpg) without page errors.
## Weak
- Skull, flanks and wing backs are not in the picture, so they are plainer than the front.
- STRETCH (worst edge): dive 5.5, attack2 4.9, fly 4.7, idle 4.7, hit 4.2, death 3.7, glide 1.4. Nothing visible in the frames looked at.
- Fingers move as one bone a hand. The mouth never shuts fully: it was drawn open.
- Pale skin gets bright rims beside fire at night: tint and rim in eclipse.js LOOK are still to be set for it.
