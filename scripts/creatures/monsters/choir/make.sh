#!/bin/bash
# Choir, from the generated shapes to the game file. make.sh <step...> : face body skin graft low bake rig clips preview sheet pack
set +e; cd ~/work/choir; export HOLLOW_WORK=~/work KIT=~/kit BLENDER=~/blender-4.5.18-linux-x64/blender FLY_REGIONS=~/work/choir/regions.json; T=~/work/tools; B="$BLENDER -b --factory-startup -P"
for s in "$@"; do echo "== $s $(date +%T)"; { case $s in
  face) python3 facecut.py; $B facemesh.py -- face_raw.glb fixf cut_face.png face_full.blend '.0018' 'p:1,0,.19;.7593,-.6507,.1344' 155 342 811 1229 2>&1 | grep -E 'rror:|SHELL|seen|IoU|OUT' ;;
  body) POST=wound.py $T/fix2.sh cut.png raw.glb fixb body_full.glb .03 ;;
  skin) $B solo.py -- body_full.glb body.blend 2>&1 | grep -E "rror:"; $BLENDER -b body.blend --factory-startup -P $T/shell.py -- body .0016 1.0 4 2>&1 | grep -E 'rror|solid|SHELL' ;;
  graft) $B graft_face.py -- body.blend face_full.blend full.blend 2>&1 | grep -E "rror|FRAME|CUT|FILL|BACK|JOIN|line" ;;
  low) python3 guess.py; $B $T/flylow.py -- regions.json full.blend low.blend 2>&1 | grep -E "rror|SCALE|HIDDEN|chart|LOW" ;;
  bake) MISS=.16,.09,.08 $BLENDER -b low.blend --factory-startup -P $T/flybake.py -- baked.blend 2048 2>&1 | grep -E "rror|wild|missed" ;;
  rig) python3 guess.py; $BLENDER -b baked.blend --factory-startup -P $T/joints_free.py -- guess.json joints.json 2>&1 | grep -E "rror|JOINTS|joints"; $BLENDER -b baked.blend --factory-startup -P $T/flyrig.py -- joints.json ~/work/work/choir_rig.blend 2>&1 | grep -E "rror|flyrig|vox" ;;
  clips) $B choir_clips.py 2>&1 | grep -E "rror|rig\]|line" ;;
  preview) $B choir_clips.py -- preview 2>&1 | grep -E "rror|rig\]|line" ;;
  sheet) $B $T/flysheet.py -- ~/work/build/choir_built.blend clips.jpg frames=5 cell=${CELL:-400} azimuth=${AZ:-35} size=${SIZE:-4.7} mid=${MID:-.9} cols=1 ${CLIPS:+clips=$CLIPS} 2>&1 | grep -E "rror:|order" ;;
  pack) N=~/work/build/choir.glb; node slim.mjs $N /tmp/choir_slim.glb .7; mkdir -p dist; O=$PWD/dist; (cd ~/pack; node pack.mjs /tmp/choir_slim.glb $O/choir.glb '{"tex":1024,"normal":1024,"orm":512,"level":"high"}'; node pack.mjs /tmp/choir_slim.glb $O/choir_lo.glb '{"tex":512,"normal":512,"orm":256,"keep":"_lod$","level":"high"}') 2>&1 | grep -E "wrote|rror"; node unpack.mjs dist/choir.glb /tmp/choir_plain.glb; ls -l dist ;;
  look) $B sheet.py -- /tmp/choir_plain.glb sheet.jpg 0,-1,1.6,1.15 0,-1,1.6,1.15:32 2>&1 | grep -E "rror|BOX" ;;
esac; } | tee /tmp/choir_step.log; grep -q "Error:" /tmp/choir_step.log && { echo "STOP at $s"; exit 1; }; done; echo ALLDONE
