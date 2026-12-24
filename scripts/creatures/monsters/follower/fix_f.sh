#!/bin/bash
# fix_f.sh : the picture back on the generated shape (sharper projection of our own), then finish.py's hollows and relief
. /root/env.sh; cd /root/m/follower; set -e; B="$BLENDER -b --factory-startup -P"; mkdir -p fix
python3 -I $KIT/base.py raw.glb fix/base.png; T=$(python3 -I -c "from PIL import Image;print(Image.open('fix/base.png').size[0])")
$B $AI/maps.py -- raw.glb fix $T 2>&1 | grep -E "rror:|IMG" || true
python3 -I s/ov_f.py cut.png fix; python3 -I s/proj_f.py fix fix/base.png fix/base2.png
$B $AI/finish.py -- raw.glb fix fix/base2.png full.glb 2>&1 | grep -E "rror:|TRIS|line" || true; ls -la full.glb; date +%T
