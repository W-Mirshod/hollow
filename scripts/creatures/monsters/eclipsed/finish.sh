#!/bin/bash
# finish.sh <bake dir> <build dir> [threads] : weathering, torn threads, clips, game files, numbers
. ~/env.sh; T=~/m/eclipsed/tools; R="$BLENDER -b --factory-startup -P"; w=$1; b=$2; mkdir -p $b
$R $T/rebind.py -- $w/far.blend $w/joints.json 2>&1 | grep -E "rror:|line|bind|stub|shin"; $R $T/grime.py -- $w/far.blend $w/grime.blend $w ${TONE:-3.2} 2>&1 | grep -E "rror:|line|grime\]"; $R $T/fringe.py -- $w/grime.blend $w/fringe.blend $w ${3:-270} 0 .014 2>&1 | grep -E "rror:|line|fringe\]"; bash $T/build.sh $w/fringe.blend $b 2>&1 | grep -E "rror:|line|triangles|glb"
$R $T/check.py -- $b/eclipsed_built.blend 2>&1 | grep check
. ~/env.sh; $BLENDER -b --factory-startup -P ~/m/eclipsed/tools/poke.py -- $b/eclipsed_built.blend 2>&1 | grep poke
