#!/bin/bash
# run.sh <name> <height> <tris> <stage...> : one monster from its raw shape to its packed files. Stages: fix low bake joints rig build clips pack
. ~/env.sh; export MONLIB=~/mon/lib; n=$1 H=$2 T=$3; shift 3; D=~/mon/$n; B="$BLENDER -b --factory-startup"; cd $D
F='Error|error|HOLE|TRIS|IoU|LOW|HIDDEN|wild|autorig|flaps|keyer|SPEED|tris|lock|stretch|charts|bake'
for s in "$@"; do t=$SECONDS; case $s in
 fix) $KIT/fix.sh $D/cut_fix.png $D/raw_fix.glb $D/fix $D/full.glb $FIXOPT ;;
 low) $B -P ~/mon/lib/lowpoly_keep.py -- $D/full.glb $D/low.blend $H $T $D/regions.json 2>&1 | grep -E "$F" ;;
 bake) $BLENDER -b $D/low.blend -P ~/mon/lib/bake_reach.py -- $D/baked.blend 2048 $(python3 -c "print($H/2.0)") 2>&1 | grep -E "$F" ;;
 joints) [ -f $D/joints_a.json ] || [ ! -f $D/joints.json ] || { echo "joints.json written by hand"; continue; }; $BLENDER -b $D/baked.blend -P $AI/joints.py -- $D/guess_$n.json $D/joints_a.json 2>&1 | grep -E "Error|pelvis" ; python3 -I $D/joints_more.py $D/joints_a.json $D/joints.json ;;
 rig) $BLENDER -b $D/baked.blend -P $KIT/repo-scripts/autorig/autorig.py -- $D/joints.json $HOLLOW_WORK/work/${n}_rig0.blend $D/rig 2>&1 | grep -E "$F"
      $BLENDER -b $HOLLOW_WORK/work/${n}_rig0.blend -P ~/mon/lib/flaps.py -- $D/flaps.json $HOLLOW_WORK/work/${n}_rig.blend 2>&1 | grep -E "$F" ;;
 quick) $BLENDER -b $HOLLOW_WORK/work/${n}_rig.blend -P ~/mon/lib/quick.py -- $HOLLOW_WORK/build/${n}_built.blend 2>&1 | grep -E "$F" ;;
far) $B -P ~/mon/lib/lowpoly_keep.py -- $D/full.glb $D/far.blend $H ${FAR:-4950} $D/regions_far.json 2>&1 | grep -E "$F"; cp $D/far.blend.npz $HOLLOW_WORK/work/${n}_far.npz ;;
 build) $B -P $AI/build.py -- $n 2>&1 | grep -E "$F" ;;
 clips) $BLENDER -b $HOLLOW_WORK/build/${n}_built.blend -P $D/${n}_clips.py -- $ONLY 2>&1 | grep -E "$F" ;;
 pack) cd ~/pack; mkdir -p $D/out; c=1024; [ $n = mother ] && c=1280; node pack.mjs $HOLLOW_WORK/build/${n}_final.glb $D/out/$n.glb "{\"tex\":$c,\"normal\":1024,\"orm\":512,\"nq\":${NQ:-85},\"level\":\"high\"}"; node pack.mjs $HOLLOW_WORK/build/${n}_final.glb $D/out/${n}_lo.glb '{"tex":512,"normal":512,"orm":256,"nq":85,"level":"high","keep":"_lod$"}'; ls -la $D/out; cd $D; for f in $n ${n}_lo; do grep -aq "\"${n}_lod\"" out/$f.glb && grep -aq '"meshes":\[' out/$f.glb || echo "BROKEN $f.glb: no far mesh called ${n}_lod"; done ;;
esac; echo "== $n $s $((SECONDS-t)) s"; done
