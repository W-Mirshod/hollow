# The Follower (keeps its name, new body)
- Triangles: 13,962 near, 2,993 far. 26 bones, 4 weights. One mesh and one opaque material each. Textures 1024/1024/512 near, 512/512/256 far.
- Files: follower.glb 948,928 bytes, follower_lo.glb 391,320 bytes. 2.6 m tall, feet at 0, faces +Z.
- Clips (30 fps, in place): idle 8.7 s, idle2 6.5 s, walk 1.3 m/s, walk2 1.7, run 4.3, sprint 6.0 (loops); attack and attack2 .9 s, blow at .3 s; hit 1.0 s, death 2.8 s, rise 3.1 s (once). Speeds are in the armature's `hollow` extras too.
- death falls backwards like a post, is down at 1.3 s and stays flat on its back, .6 m high. rise starts from that pose and does not start under the ground: no `deep`.
- Checked in Blender: planted feet slide 0.00 cm, the head stays level within .1 cm in walk and .6 cm in sprint, lowest skin -3 cm in death, -2 cm in rise.
- Game look: `CR.wear(nem,rig,{size:2.6,look:{tint:[.8,.79,.78]},key:'follower',glint:GLINT_AT.stalker})`: only the tint changes, the old .96 washes the skull out at night. roster.json has `eyes`, measured in the sockets, so the eyeshine and the kill camera land there. I have not seen the eyeshine itself in a shot.
- In the real game (scratch clone, software renderer, high quality, no console errors): the game's own clip picker played idle, walk2 at 1.35 m/s, run at 4.3 m/s and attack2. game.jpg, game_face.jpg and game_attack.jpg are the delivered near mesh; for game_attack.jpg I set the clip by hand. game_day.jpg is the delivered near mesh with the sun behind it. game_walk.jpg (day) is an earlier texture bake with the same motion. The delivered phone mesh was seen in Blender only (phone.jpg).
- Rebuild: work folder /root/m/follower with the scripts in s/, raw.glb and fix/ (fix_f.sh makes it), then all_f.sh. Motion alone: `blender -b --factory-startup -P follower_clips.py -- src/rig.blend out.blend out.glb`, with AI set to repo-scripts/ai3d.
- Tricks: the shape came out leaning 16 degrees forward, low_f.py stands it up; teeth_round.py carries the front teeth round the sides of the mouth; mend_bake.py and the sharp edges in low_f.py take away most bright specks in low sun; far_f.py bakes with `use_clear` off, or the phone mesh gets dark lines along its seams.
Weak:
- A thin light line or a few specks still show along the open edge of the coat with the sun behind it.
- Trousers and coat are one skin at the sides, so the skirt follows the thighs; in run the front panel lifts in one piece.
- One finger bone per hand, no jaw: the grin is fixed, on purpose.
- Real frame rate is not measured (software renderer, 1 to 3 fps for the whole scene).
