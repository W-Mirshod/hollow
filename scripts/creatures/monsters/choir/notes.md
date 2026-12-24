# The Choir (`choir`, Eclipse kind `maw`, 2.8 m, a flyer, in place of the Carrion queen)
- Near 9,951 triangles, far 2,499, 26 bones, at most 4 weights a vertex, one mesh and one opaque material each. Origin at the lowest hand.
- choir.glb 966,772 bytes (1024 / 1024 / 512, far 512 / 512 / 256); choir_lo.glb 331,544 bytes (512 / 512 / 256). Budget 1.0 / 0.4 MB.
- Clips, 30 fps, in place, speed 0: idle 3.6 s, fly 1.7, glide 3.4, dive 1.0 (these loop, first = last frame); attack2 1.05
  (mouth bursts open at .30-.40 s, holds until .82, then tips into dive); hit .66; death 1.5 (hold the last frame).
- Death is made for the game's fall of .6 s: from .62 s on the lowest point is on y = 0. The last frame is 1.3 m high.
- eyes in roster.json are the measured sockets. One holds a dead dark ball, the other is empty: a glow is optional, null also looks right.
- The great face has its own close-up shape (face_raw, 512) grafted into the body (graft_face.py), so its teeth are single teeth.
- make.sh <step...>: face body skin graft low bake rig clips sheet pack look. It stops at the first step with an error.
  It expects ~/work/choir and src/tools in ~/work/tools. raw.glb and face_raw.glb are the generator's shapes: not kept here (full.blend is).
- Packed with meshopt level "high" (filters): the loader needs the normal MeshoptDecoder, nothing else.
- sheet.jpg is the packed file itself, unpacked again; sheet_lo.jpg the phone file; clips.jpg rows from the top: attack2, death, dive,
  fly, glide, hit, idle.
## Weak
- The small faces are smooth in shape: eyes and mouths there are mostly texture and normal map. They do not move.
- Wing backs are plainer than the fronts (the picture does not show them).
- STRETCH (worst edge): idle 4.8, fly 4.9, death 2.9, hit and dive 2.9 or less. Nothing visible in the frames looked at.
- Rear arms have two bones, no wrist. Fingers do not move by themselves.
- Seen in the real game (game.jpg), no page errors. Tint and rim in eclipse.js LOOK are still to be set: pale skin gets bright rims beside fire.
