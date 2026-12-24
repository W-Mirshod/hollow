#!/bin/bash
# the picture (teeth painted out) back onto the generated shape, detail on unseen sides, final full model
cd /root/m/shroud; . /root/env.sh; set -e
python3 -I $AI/ov.py proj_cut.png fix; python3 -I $AI/proj.py fix fix/base.png fix/base2.png; python3 -I s/detail.py fix view.json fix/base3.png
$BLENDER -b --factory-startup -P s/finish_s.py -- raw.glb fix fix/base3.png full.glb 2>&1 | grep -E "Error|TRIS|HOLE"
$BLENDER -b --factory-startup -P s/prep0.py -- full.glb gen_cut.png view.json hi0.blend 2>&1 | grep -E "Error|view|TOP|{" ; echo DONE
