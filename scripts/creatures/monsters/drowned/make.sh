#!/bin/bash
# make.sh [step ...] : the Drowned from its raw shape to the game files. Steps: fix parts low bake rig far clips pack (all, in this order).
# Needs $KIT $BLENDER $HOLLOW_WORK $AI; run from this folder's parent with cut.png and raw.glb in it.
set -e; . ~/env.sh; cd ~/drowned; B="$BLENDER -b --factory-startup"; K=$HOLLOW_WORK; F='^Blender|^Read|^$|Saved|Info|EGL|INFO'; steps=${@:-fix parts low bake rig far clips pack}
for s in $steps; do echo "== $s $(date +%T)"; case $s in
fix) mkdir -p fix; $B -P build/repair_d.py -- raw.glb repaired.glb 2>&1 | grep -E "PRESS|Error"; python3 -I $KIT/base.py repaired.glb fix/base.png; $B -P build/maps_d.py -- repaired.glb fix 4096 2>&1 | grep -E "Error:|line" | grep -v freed || true; python3 -I $AI/ov.py cut2.png fix; python3 build/proj_d.py fix fix/base.png fix/base2.png; $B -P build/finish_d.py -- repaired.glb fix fix/base2.png full.glb 2>&1 | grep -E "Error|line|TRIS" | grep -v freed || true;;
parts) $B -P tools/dumpfull.py -- repaired.glb fix/full.npz fix/base3.png 2>&1 | grep -E "DUMP|Error"; python3 build/parts_d.py fix/full.npz fix parts_hf.npz; cp parts_hf.npz parts.npz; python3 build/strands_d.py fix/full.npz fix parts.npz;;
low) $B -P build/lowpoly_d.py -- full.glb low.blend 2.0 14000 build/low_cfg.json 2>&1 | grep -vE "$F" | grep -E "SEAM|HIDDEN|REGION|BAND|LOW|Error|line|charts";;
bake) $BLENDER -b low.blend -P build/bake_d.py -- baked.blend 2048 2>&1 | grep -E "wild|PASS|Error|Traceback"; $BLENDER -b baked.blend -P build/grade_d.py 2>&1 | grep -E "GRADE|Error";;
rig) $BLENDER -b baked.blend -P build/rig_d.py -- $K/work/drowned_rig0.blend 1.3 2>&1 | grep -E "^RIG|Error|line"; $BLENDER -b $K/work/drowned_rig0.blend -P build/repose.py -- $K/work/drowned_rig.blend 2>&1 | grep -E "REPOSE|Error|line"; $BLENDER -b $K/work/drowned_rig.blend -P build/kneepaint_d.py 2>&1 | grep -E "KNEES|Error|line";;
far) $B -P build/far_d.py 2>&1 | grep -E "FAR|charts|Error|line" ;;
clips) $B -P build/drowned_clips.py -- $K/work/drowned_far.blend $K/build/drowned_built.blend $K/build/drowned.glb 2>&1 | grep -E "drowned\]|motion\]|STRETCH|Error|line" | grep -v wrote;;
pack) node build/pack_d.mjs $K/build/drowned.glb drowned.glb '{"tex":1024,"normal":1024,"orm":512,"lodOrm":256,"normalQuality":90,"colourQuality":87,"level":"high"}'; node build/pack_d.mjs $K/build/drowned.glb drowned_lo.glb '{"tex":512,"normal":512,"orm":256,"normalQuality":92,"colourQuality":88,"keep":"_lod$","level":"high"}'; ls -la drowned.glb drowned_lo.glb;;
esac; done
