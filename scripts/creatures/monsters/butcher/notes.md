# The Butcher: a flayed-hood giant with a cleaver, 2.9 m
- Near mesh 20,000 triangles (one mesh, one material), far mesh `butcher_lod` 5,476, cut from the full shape, not from the near mesh. 26 bones. 4 weights a vertex. Opaque.
- `butcher.glb` 1.25 MB (colour 1280, normal 1024, roughness 512); `butcher_lo.glb` 0.41 MB (768 / 768 / 256).
- Not deep: `rise` begins in the exact last pose of `death` (on its back), so it can also get up again after it was killed.
- Loops: idle 4.67 s, idle2 5.0 s (wipes and looks at the blade), walk 1.10 s at 1.62 m/s, walk2 .97 s at 1.20 (limp), run .97 s at 2.45, sprint .80 s at 3.62 (cleaver on the shoulder). Planted feet move at exactly these speeds.
- One-shots: attack 2.00 s (two chops, land at .45 s and 1.10 s), attack2 1.90 s (sweep at waist height, both ways), hit .83, death 2.60 (sits down, falls on its back, stays down), rise 2.77, scream 2.30.
- Spare bones: jaw, fingers_l, belly, apron. The cleaver is rigid on `hand_r`.
- Tested in the real game (town, `brute`): high (game.jpg) and low quality (game-phone.jpg), no errors.
- The generated blade floated behind it, so but_body.py builds a new nicked cleaver on the handle. paint.py adds the blood, the lashes and the stitched autopsy scar on the back.
Weak:
- When the cleaver arm swings far back (attack2, first .3 s) the skin under the armpit stretches a little.
- On phones the lower rim of the apron catches a thin line of the town's cold rim light.
- The mouth is shallow: wide open it shows teeth and a dark red floor, no throat.
- In the second chop the blade goes .26 m into the ground on purpose. The apron dips about .2 m into the ground for a moment in `rise`.
- The torn skin on the shoulders has flat facets within about 1 m.
- The town's lamps make its pale skin yellow; a slightly darker, cooler tint would bring back the grey-violet of sheet.jpg.
Rebuild: far.sh and shell.py (far mesh), scripts/but_body.py and paint.py (mesh and texture fixes), lp.sh (light mesh, bake), rig.sh (joints to clips), packs.sh with `86 86 78`, sheets.sh.
