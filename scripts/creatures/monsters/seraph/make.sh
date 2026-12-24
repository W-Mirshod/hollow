#!/bin/bash
# Seraph, from the two generated shapes to the game file. make.sh <step...> : head body graft low bake rig clips sheet pack
set -e; cd ~/work/seraph; export HOLLOW_WORK=~/work KIT=~/kit BLENDER=~/blender-4.5.18-linux-x64/blender FLY_REGIONS=~/work/seraph/regions.json; T=~/work/tools; B="$BLENDER -b --factory-startup -P"; AI=~/kit/repo-scripts/ai3d
for s in "$@"; do echo "== $s $(date +%T)"; case $s in
  head) $B headmesh.py -- head_raw.glb fixh cut_head.png head_full.blend .0018 0,-.42,.248,-.236 180 460 770 1270 2>&1 | grep -E 'rror|SHELL|seen|OUT' ;;
  body) $T/fix2.sh cut_body2.png body_raw.glb fixb body_full.glb .03 ;;
  graft) python3 place.py >/dev/null; $B tail.py -- fixb tail.blend 2>&1 | grep -E 'rror|TAIL'; $B $T/graft.py -- body_full.glb head_full.blend place.json full.blend 2>&1 | grep -E "rror|NECK|^Y|body|head|tail"; $BLENDER -b full.blend --factory-startup -P $T/shell.py -- body .0016 1.0 5 2>&1 | grep -E 'rror|solid|SHELL' ;;
  low) python3 guess.py; $B $T/flylow.py -- regions.json full.blend low.blend 2>&1 | grep -E "rror|SCALE|HIDDEN|chart|LOW" ;;
  bake) $BLENDER -b low.blend --factory-startup -P $T/flybake.py -- baked.blend 2048 2>&1 | grep -E "rror|wild" ;;
  rig) python3 guess.py; $BLENDER -b baked.blend --factory-startup -P $T/joints_free.py -- guess.json joints.json 2>&1 | grep -E "rror|JOINTS|joints"; $BLENDER -b baked.blend --factory-startup -P $T/flyrig.py -- joints.json ~/work/work/seraph_rig.blend 2>&1 | grep -E "rror|flyrig|vox" ;;
  clips) $B seraph_clips.py 2>&1 | grep -E "rror|rig\]|line" ;;
  preview) $B seraph_clips.py -- preview 2>&1 | grep -E "rror|rig\]|line" ;;
  sheet) $B $T/flysheet.py -- ~/work/build/seraph_built.blend clips.jpg frames=5 cell=${CELL:-400} azimuth=${AZ:-35} size=${SIZE:-4.2} mid=${MID:-.58} cols=1 ${CLIPS:+clips=$CLIPS} 2>&1 | grep -E "rror:|order" ;;
pack) N=~/work/build/seraph.glb; node slim.mjs $N /tmp/seraph_slim.glb .7; mkdir -p dist; O=$PWD/dist; (cd ~/pack; node pack.mjs /tmp/seraph_slim.glb $O/seraph.glb '{"tex":1024,"normal":1024,"orm":512,"level":"high"}'; node pack.mjs /tmp/seraph_slim.glb $O/seraph_lo.glb '{"tex":512,"normal":512,"orm":256,"keep":"_lod$","level":"high"}') 2>&1 | grep -E "wrote|rror"; node unpack.mjs dist/seraph.glb /tmp/seraph_plain.glb; ls -l dist ;;
  look) $B sheet.py -- /tmp/seraph_plain.glb sheet.jpg 0,-.5,1.66,.62 0,-.45,1.62,.78:40 2>&1 | grep -E "rror|BOX" ;;
esac; done
