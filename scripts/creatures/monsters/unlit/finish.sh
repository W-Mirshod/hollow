#!/bin/bash
# finish.sh : clips, export, pack, numbers, pictures (after chain.sh; run it all under heavy.sh)
. ~/env.sh; cd /root/m/unlit; g() { grep -E "Error|line [0-9]|unlit\]|rig\]|check\]" | grep -v EGL; }
$BLENDER -b --factory-startup -P unlit_clips.py -- w/u_far.blend rig.blend build.glb 2>&1 | g; ./pack.sh $PWD/build.glb $PWD/unlit; $BLENDER -b --factory-startup -P check_unlit.py -- $PWD/build.glb 2>&1 | g
$BLENDER -b --factory-startup -P w/near.py 2>&1 | g; bash w/sheet2.sh 2>&1 | g; echo FINISHED
