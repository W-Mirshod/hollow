#!/bin/bash
# deliver.sh <name> : everything the brief asks for, copied to out/<name>/ ; DONE last
set -e; cd /home/user; . env.sh; n=$1; O=/mnt/project-files/new-monsters/out/$n; mkdir -p $O/src $O/tools
cp pack/$n.glb pack/${n}_lo.glb $O/; cp dl/$n/sheet.jpg dl/$n/clips.jpg dl/$n/game*.jpg dl/$n/notes.md dl/$n/roster.json $O/; cp work/$n.joints.json $O/joints.json; cp $HOLLOW_WORK/build/$n.clips.json $O/clips.json
cp q/${n}_clips.py q/${n}_paint.py $O/; cp q/{quad,moves,build4,lowquad,thin,skinfix,paint,level,views,grid,strip,clips4,render4,weights}.py q/{body,pack,deliver,queue3d,inpaint}.sh q/game_shot.js pack/packq.mjs $O/tools/
cp work/$n/full.glb $O/src/full.glb; cp work/work/${n}_rig.blend $O/src/rig.blend; cp work/$n.cfg.json $O/src/lowquad.json; cp t/turn_$n.json $O/src/turn.json; cp pics/${n}_cut.png $O/src/cutout.png
sleep 1; for f in $n.glb ${n}_lo.glb; do cmp pack/$f $O/$f; done; date -u > $O/DONE; ls -la $O $O/src
