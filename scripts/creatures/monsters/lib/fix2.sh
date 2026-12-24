#!/bin/bash
# fix2.sh <cutout.png> <raw.glb> <workdir> <full.glb> <thin m, 0 = off> [finish.py options] : kit/fix.sh with the front picture also laid on
# the back of thin wing skin (proj.py here, everything else from the kit)
set -e; T0=$(dirname "$(readlink -f "$0")"); K=~/kit; A=$K/repo-scripts/ai3d; B="${BLENDER:?} -b --factory-startup -P"; c=$1 r=$2 w=$3 o=$4 th=$5; shift 5; mkdir -p $w
python3 -I $K/base.py $r $w/base.png; T=$(python3 -I -c "from PIL import Image;print(Image.open('$w/base.png').size[0])")
$B $A/maps.py -- $r $w $T 2>&1 | grep -E "Error|IMG" || true
python3 -I $A/ov.py $c $w; python3 -I $T0/proj.py $w $w/base.png $w/base2.png $th; [ -z "$POST" ] || python3 $POST $w   # POST: a script that paints on base2.png
$B $A/finish.py -- $r $w $w/base2.png $o "$@" 2>&1 | grep -E "Error|HOLE|HAIR|EYE|TRIS" || true; ls -la $o
