#!/bin/bash
# make.sh [step ...] : the Bellringer from its raw shape to the game files. Steps: fix low bake rig far clips pack (all, in this order).
# Needs $KIT $BLENDER $HOLLOW_WORK $AI; run from this folder's parent with cut2.png and raw.glb in it.
set -e; . ~/env.sh; cd ~/ringer; B="$NICE $BLENDER -b --factory-startup"; K=$HOLLOW_WORK; F='^Blender|^Read|^$|Saved|Info|EGL|INFO'; steps=${@:-fix low bake rig far clips pack}
for s in $steps; do echo "== $s $(date +%T)"; case $s in
fix) bash build/fix.sh;;
low) $B -P build/lowpoly_r.py -- full.glb low.blend 2.25 13980 build/low_cfg.json 2>&1 | grep -vE "$F" | grep -E "REGION|OPEN|charts|LOW|Error|line";;
bake) $NICE $BLENDER -b low.blend -P $AI/bake.py -- baked.blend 2048 2>&1 | grep -E "wild|Error|Traceback" ;;
rig) $NICE $BLENDER -b baked.blend -P $AI/joints.py -- build/joints_guess.json build/joints.json 2>&1 | grep -E "pelvis|Error"; python3 build/joints_more.py; $NICE $BLENDER -b baked.blend -P $KIT/repo-scripts/autorig/autorig.py -- build/joints.json $K/work/ringer_rig0.blend build/rig 2>&1 | grep -E "autorig|Error"; $NICE $BLENDER -b $K/work/ringer_rig0.blend -P build/weights.py -- $K/work/ringer_rig.blend 2>&1 | grep -E "weights|Error|line";;
far) $B -P build/far_r.py 2>&1 | grep -E "tris|FAR|charts|Error|line" ;;
clips) $B -P ~/lib/motion-kit/stage.py -- ringer clips 2>&1 | grep -E "speeds|Error|line"; $B -P build/ringer_clips.py -- $K/work/ringer_clips.blend $K/build/ringer_built.blend $K/build/ringer.glb 2>&1 | grep -E "ringer\]|motion\]|STRETCH|Error|line" | grep -v wrote;;
pack) node build/pack_r.mjs $K/build/ringer.glb ringer.glb '{"tex":1024,"normal":1024,"orm":512,"lodOrm":256,"normalQuality":88,"level":"high"}'; node build/pack_r.mjs $K/build/ringer.glb ringer_lo.glb '{"tex":512,"normal":512,"orm":256,"keep":"_lod$","level":"high"}'; ls -la ringer.glb ringer_lo.glb;;
esac; done
