#!/bin/bash
# fix.sh : repair the generated shape, put the picture back on it, finish it -> full.glb (about 4 minutes). Run from ~/ringer. SKIPMAPS=1 keeps the maps.
set -e; . ~/env.sh; w=fix; B="$BLENDER -b --factory-startup -P"; mkdir -p $w; F="Error|line|WAIST|ROOM|IMG|KILL|CAPS|TRIS|AO"
if [ -z "$SKIPMAPS" ]; then $B build/repair.py -- raw.glb repaired.glb 2>&1 | grep -E "$F"; python3 -I $KIT/base.py repaired.glb $w/base.png; T=$(python3 -I -c "from PIL import Image;print(Image.open('$w/base.png').size[0])")
$B build/maps_r.py -- repaired.glb $w $T 2>&1 | grep -E "Error:|line" | grep -v freed || true; python3 -I $AI/ov.py cut2.png $w; fi
python3 build/proj_r.py $w $w/base.png $w/base2.png; [ -n "$ONLYPROJ" ] || $B build/finish_r.py -- repaired.glb $w $w/base2.png full.glb 2>&1 | grep -E "Error|line|TRIS|AO" | grep -v freed || true; ls -la full.glb
