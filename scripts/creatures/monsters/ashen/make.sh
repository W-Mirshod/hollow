#!/bin/bash
# make.sh <cinder|ashen> <step...> : the whole way from the raw 3D to the game files, a step at a time. Work in ~/<name>/w.
#  fix    raw.glb + picture -> full.glb          mesh   full.glb -> baked.blend (14,000 triangles)
#  rig    baked.blend + guess.json + regions.json -> rig    far   rig -> rig + far mesh (3,000)
#  clips  the moves -> built.blend, <name>.glb   pack   -> out/<name>.glb, <name>_lo.glb      show  renders of the game mesh and every clip
. ~/env.sh; set -e; n=$1; shift; W=$HOLLOW_WORK/work; D=~/$n; w=$D/w; mkdir -p $w $D/out; B="$BLENDER -b --factory-startup"; M=~/ashen/mo
case $n in cinder) H=2.0 cut=$D/cut2.png more=ember;; ashen) H=1.85 cut=$D/cut.png more=;; esac
F='far\]|Error|error|Traceback|line [0-9]|autorig|REGION|EMBER|motion|SPEED|wild|TRIS|tris|HOLE|stretch|wrote|HEAD'
exec 9>~/heavy.lock   # one heavy job at a time
for s in "$@"; do case $s in fix|mesh|far|show) flock 9;; *) flock -u 9;; esac; echo "== $n $s $(date -u +%T)"; case $s in
 fix) [ -f $w/fix/POSITION.npy ] || $KIT/fix.sh $cut $D/raw.glb $w/fix $w/full.glb; python3 $D/proj_a.py $w/fix $w/fix/base.png $w/fix/base3.png; $B -P $D/finish_a.py -- $D/raw.glb $w/fix $w/fix/base3.png $w/full.glb 2>&1 | grep -E "$F" || true ;;
 mesh) $B -P $D/parts.py -- $w/full.glb $w/full.blend $H 2>&1 | grep -E "$F|PARTS" || true
       $B -P $D/lowpoly_a.py -- $w/full.blend $w/low.blend $H ${TRIS:-14000} 2>&1 | grep -E "$F|LOW|HIDDEN" || true
       $BLENDER -b $w/low.blend -P $D/bake_a.py -- $w/baked.blend 2048 2>&1 | grep -E "$F|PARTS" || true ;;
 rig) $BLENDER -b $w/baked.blend -P $AI/joints.py -- $D/guess.json $w/joints.json 2>&1 | grep -E "$F|\{" || true
      [ -f $D/joints_fix.py ] && python3 -I $D/joints_fix.py $w/joints.json
      $BLENDER -b $w/baked.blend -P $KIT/repo-scripts/autorig/autorig.py -- $w/joints.json $w/bound.blend $w/$n 2>&1 | grep -E "$F" || true
      if [ -f $D/regions.json ]; then $BLENDER -b $w/bound.blend -P $M/regions.py -- $D/regions.json $W/${n}_rig.blend 2>&1 | grep -E "$F"; [ -f $D/weights_a.py ] && $BLENDER -b $W/${n}_rig.blend -P $D/weights_a.py -- $W/${n}_rig.blend 2>&1 | grep -E "$F|teeth"; else cp $w/bound.blend $W/${n}_rig.blend; fi ;;
 far) $B -P $M/stage.py -- $n 2>&1 | grep -E "$F" || true ;;
 clips) if [ $n = cinder ]; then $B -P $M/stage.py -- $n clips 2>&1 | grep -E "$F" || true; in=$W/${n}_clips.blend; else in=$W/${n}_far.blend; fi
      $B -P $M/${n}_clips.py -- $in $w/built.blend $w/$n.glb 2>&1 | grep -E "$F" || true; python3 -I $M/seam.py $w/$n.glb > $w/seam.txt ;;
 pack) cd ~/pack; cp $D/pack_a.mjs .; node pack_a.mjs $w/$n.glb $D/out/$n.glb '{"tex":1024,"normal":1024,"orm":512,"cq":80,"nq":83,"rq":38,"level":"high"}'; node pack_a.mjs $w/$n.glb $D/out/${n}_lo.glb '{"tex":512,"normal":512,"orm":256,"cq":84,"nq":86,"rq":38,"level":"high","keep":"_lod$"}'; ls -la $D/out ;;
 show) $KIT/sheet.sh $w/$n.glb $w/show; ls -la $w/show_sheet.jpg ;;
esac; done; echo "== done $(date -u +%T)"
