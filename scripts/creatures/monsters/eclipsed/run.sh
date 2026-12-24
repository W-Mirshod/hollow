#!/bin/bash
# every step, in order (needs env.sh of the kit: BLENDER, KIT, AI; paths assume this folder is ~/m/eclipsed/tools and src/*.png lie one level up)
$BLENDER -b --factory-startup -P noteeth.py                                                     # design and cut-out without the teeth on the cheeks (nothing to paint twice)
$KIT/fix.sh ../cut_nt.png ../raw.glb ../fix ../full.glb                                         # the picture put back on the generated shape
$BLENDER -b --factory-startup -P assemble.py -- ../full.glb guess ../w/r2 19160 4950             # J.py joints, cut.py + parts.py (crater sewn in, halo, hands, feet), light meshes, bakes, weigh.py
bash finish.sh ../w/r2 ../w/b6                                                                  # rebind, grime, fringe, build.sh (stage.py, eclipsed_clips.py, pack.mjs), check.py, poke.py
bash sheet.sh ../w/r2/fringe.blend sheet.jpg; python3 clipsheet.py ../w/b6/eclipsed_built.blend clips.jpg; bash game.sh "attack game.png 3.3 5 .44 .16 .35 90"
