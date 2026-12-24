#!/bin/bash
# deliver.sh : copies the finished files into the shared folder (DONE is written by hand, after looking)
S=/root/m/unlit; O=/mnt/project-files/new-monsters/out/unlit; cd $S; mkdir -p $O/scripts/w $O/src
cp unlit.glb unlit_lo.glb unlit_clips.py sheet.jpg clips.jpg game.jpg game_pack.jpg game_phone.jpg out/roster.json out/joints.json out/clips.json out/notes.md $O/
cp mouth.py lowpoly_unlit.py unwrap2.py bakeparts.py bake_unlit.py mkguess.py joints_unlit.py rig_unlit.py unlit_weights.py far_unlit.py \
   check_unlit.py run.sh cut.py retouch.py shape.py shape_apply.py sketch.py sheet.py chain.sh finish.sh pack.sh deliver.sh ~/mk/motion.py $O/scripts/
cp w/{face.py,wb.py,fartest.py,near.py,posed.py,view.py,sheet2.sh,cs.sh,gs.js,gs.sh,rim.npy} $O/scripts/w/
cp full.glb raw.glb shape.glb cut.png rig.blend $O/src/
ls -la $O $O/scripts $O/src
