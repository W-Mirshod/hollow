#!/bin/bash
# fix.sh <cutout.png> <raw.glb> <workdir> <full.glb> [finish.py options] : puts the picture back on the generated shape
# (about 4 minutes). $BLENDER, $AI3D (folder of maps.py, proj.py, finish.py). Look at workdir/ov_full.jpg: IoU should be over .9.
set -e; K=$(cd "$(dirname "$0")"; pwd); A=${AI3D:-$K}; B="${BLENDER:?} -b --factory-startup -P"; c=$1 r=$2 w=$3 o=$4; shift 4; mkdir -p $w
python3 -I $K/base.py $r $w/base.png; T=$(python3 -I -c "from PIL import Image;print(Image.open('$w/base.png').size[0])")
$B $A/maps.py -- $r $w $T 2>&1 | grep -E "Error|IMG" || true
python3 -I $A/ov.py $c $w; python3 -I $A/proj.py $w $w/base.png $w/base2.png
$B $A/finish.py -- $r $w $w/base2.png $o "$@" 2>&1 | grep -E "Error|HOLE|HAIR|EYE|TRIS" || true; ls -la $o
