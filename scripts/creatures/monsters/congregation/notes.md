# The Congregation: a walking mass grave, 8.5 m
- Near mesh 19,855 triangles (one mesh, one material), far mesh `congregation_lod` 5,436, cut from the full shape, not from the near mesh. 30 bones. 4 weights a vertex. Opaque.
- `congregation.glb` 1.31 MB (colour 1280, normal 1024, roughness 512); `congregation_lo.glb` 0.52 MB (768 / 768 / 256).
- `"deep": true`: `rise` starts with all of it under the ground.
- Loops: idle 5.0 s, idle2 5.5 s, walk 2.13 s at 2.35 m/s, walk2 1.60 s at 1.74, run 1.63 s at 3.64, sprint 1.30 s at 4.54 (planted feet move at exactly these speeds).
- One-shots: attack 1.87 s (both fists overhead, land at .85 s), attack2 1.87 s (sweep, .85 s), hit .90, death 3.60 (kneels, falls on its face, stays down), rise 3.20, scream 2.50.
- Spare bones: jaw, fingers_l/r, spare_arm_l/r (two dead arms on the shoulders twitch), spare_head_a/b/c (three heads loll and jerk).
- Second version: new far mesh, feet planted longer in walks and runs, no arm turns over in one frame in the slam any more.
- Tested in the real game (Eclipse colossus): high (game.jpg) and low quality (game-phone.jpg), no errors.
- The generator left the back bare. con_back.py sinks 24 copies of its own heads and 8 arms into the back and arms.
- tear.py cuts the skin that was fused between the hanging arms and the flanks, so nothing stretches when the arms go up.
- `eyes` are the giant's own two eyes; its face is turned a little to its left, so the pair sits about .14 m left of the bone.
Weak:
- The Eclipse's low sun turns bone yellow. In eclipse.js LOOK use `colossus: { tint: [.5, .47, .46], grey: 0, wet: .6, rim: .5 }`; game.jpg was taken with it.
- The calves and forearms are plain skin from behind; the small skulls have flat facets within about 3 m.
- One head on the chest has a split skull: that is how the generator read the picture.
Rebuild: far.sh and shell.py (far mesh), scripts/lp.sh (light mesh, bake), scripts/rig.sh (joints to clips), scripts/packs.sh, scripts/sheets.sh.
