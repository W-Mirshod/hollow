#!/bin/bash
# fix.sh : raw shape -> full model with the painted picture back on it (own copy: a finer 2x picture is projected)
set -e; . /root/env.sh; cd /root/m/lurker; A=/root/m/lurker/kit/ai3d; w=gen/w; r=gen/lurker.glb; mkdir -p $w; B="$BLENDER -b --factory-startup -P"
python3 -I $KIT/base.py $r $w/base.png; T=$(python3 -I -c "from PIL import Image;print(Image.open('$w/base.png').size[0])")
$B $A/maps.py -- $r $w $T 2>&1 | grep -E "Error|IMG" || true
python3 -I $A/ov.py cut.png $w; python3 -I $A/proj.py $w $w/base.png $w/base2.png cut.png cut_hi.png
$B $A/finish.py -- $r $w $w/base2.png gen/full.glb "$@" 2>&1 | grep -E "Error|HOLE|HAIR|EYE|TRIS" || true; ls -la gen/full.glb
