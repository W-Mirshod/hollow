#!/bin/bash
# fix2.sh : the kit's fix.sh after its first two steps, with the Cinder's own back and sides (back_layer.py)
. ~/env.sh; w=~/cinder/w; python3 ~/cinder/mkproj2.py; cd $w/fix; python3 ~/cinder/proj2.py . base.png base2.png
flock ~/heavy.lock $BLENDER -b --factory-startup -P $AI/finish.py -- ~/cinder/raw.glb . base2.png $w/full.glb 2>&1 | grep -E "Error|HOLE|TRIS"; ls -la $w/full.glb; echo FIXDONE
