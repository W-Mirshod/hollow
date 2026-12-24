# The Shroud (replaces the Pale wraith)
- Triangles: 13,977 near, 2,974 far. 26 bones. One mesh and one opaque material each. Textures 1024/1024/512 near, 512/512/256 far (far shrunk to fit the full file under 1.1 MB).
- Files: shroud.glb 1,061,752 bytes, shroud_lo.glb 372,188 bytes. 2.49 m tall, faces +Z.
- Clips (30 fps, all in place, speed 0): idle 4.0 s loop, fly 1.8 s loop, glide 2.4 s loop, dive 1.33 s loop, attack2 1.1 s once (0.85 used), hit 0.6 s once, death 1.5 s once. Gown and hair are baked damped chains.
- Game look, public/eclipse.js LOOK: `wraith: { tint: [.38, .38, .4], grey: .2, wet: .6, rim: .45 }`. Leave `ghost` out: with the old line she burnt out to white and see-through by day.
- KIND: `wraith: { name: 'The Shroud', model: 'shroud', size: 2.5, ... fly: true }`, without `pose`.
- Motion alone, tried from this folder: `blender -b src/rig.blend -P motion_shroud.py -- out.blend`. Whole rebuild, not tried from this copy: work folder /root/m/shroud, scripts in s/, src/raw.glb, src/data/* and src/pic/* beside them (v*.png in back/), then reproject.sh and `all.sh colour mesh bake strip rig`.
- Pictures: the finished pictures for the head and torso never arrived in this folder, so I repainted those two close-ups of the design with the shared picture tool, and also painted the back and both sides, which the design does not show. design_target.png is the design as it was used; it differs a little from design.png.
- Game shots: game.jpg (dive, night), game_warning.jpg (attack2, night), game_day.jpg (attack2, day). The real game in the scratch clone, with her held in place close to the camera and the clip chosen by a test script; no console errors.
- Teeth are real geometry (9 upper, 11 lower), the jaw opens and shuts.
- death (changed later): she goes over backwards while the game drops her, lies flat on her back at 0.6 s, 0.47 m high, arms, head and hair arrive after; only hair tips dip under the ground. Cloth and hair are pressed flat there by scale keys on gown_02, hair_l1, hair_r1 (death only). lie.py finds the lying arms, restage.py keys single clips again without baking.
Weak:
- Hair is flat opaque ribbons. In studio light at arm's length they read as ribbons, and with two bones a side they fold sharply in hit and death.
- A small lobe of the hair cap stands beside the jaw, seen only very close.
- One finger bone per hand: the fingers close together, not one by one.
- Far mesh: coarse hands and a dark smudge on the neckline of the gown; fine from the distance it is used at.
- The largest stretch of an edge is 6.5x (hair folds and armpit linen in dive). I see no tear in the renders.
- Rag tips reach 8 cm under y = 0 at rest; she flies, so nothing was done about it.
- Tested in the software-rendered game only (about 1 fps there), so real frame rate is not measured.
- Kit: build.py far_mesh leaves `use_clear` at its default, so the spread of colour into the texture gaps probably never runs there.
