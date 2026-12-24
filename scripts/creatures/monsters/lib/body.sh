#!/bin/bash
# body.sh <name> : full.glb -> light mesh -> bake -> skeleton (about a minute)
cd /home/user; . env.sh; n=$1; ( $BLENDER -b --factory-startup -P q/lowquad.py -- work/$n/full.glb work/$n/low.blend work/$n.cfg.json 2>&1 | grep -E "HIDDEN|charts|LOW|Error"
$BLENDER -b work/$n/low.blend -P $AI/bake.py -- work/$n/baked.blend 2048 2>&1 | grep -E "Error" ; [ -f work/$n.joints.json ] && $BLENDER -b work/$n/baked.blend --python $KIT/repo-scripts/autorig/autorig.py -- work/$n.joints.json work/work/${n}_rig.blend t/$n 2>&1 | grep -E "autorig|Error" )
