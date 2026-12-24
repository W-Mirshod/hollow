#!/bin/bash
# everything after the pictures: all.sh [colour] [mesh] [bake] [rig] ; run under the heavy lock
cd /root/m/shroud; . /root/env.sh; set -e; B="$BLENDER -b --factory-startup"; G='grep -E rror|HAIR|CUT|SKIN|SHARE|HIDDEN|LOW|patches|BAKE|HEAT|MESH|CLIP|STRETCH|HEAD|TRIS|TEETH|line'
for w in "$@"; do echo "== $w $(date +%T)"; case $w in
colour) python3 -I s/viewproj.py fix view.json back fix/base3.png fix/base3v.png; $BLENDER -b --factory-startup -P s/finish_s.py -- raw.glb fix fix/base3v.png full.glb 2>&1 | $G; $BLENDER -b --factory-startup -P s/prep0.py -- full.glb gen_cut.png view.json hi0.blend 2>&1 | $G || true; $BLENDER -b hi0.blend -P s/prep.py -- hi.blend pieces.json 2>&1 | $G;;
mesh) $BLENDER -b hi.blend -P s/shell1.py -- /tmp/shroud_a.npz > /dev/null 2>&1; python3 -I s/shell2.py /tmp/shroud_a.npz /tmp/shroud_b.npz; $BLENDER -b --factory-startup -P s/shell3.py -- /root/m/shroud/hi.blend /tmp/shroud_b.npz /root/m/shroud/skin.blend 2>&1 | $G; $BLENDER -b skin.blend -P s/low2.py -- low.blend 0 0 2>&1 | $G;;
bake) python3 -I s/strip_paint.py strip design_target.png; $BLENDER -b low.blend -P s/bake2.py -- baked.blend strip near=2048 far=1024 2>&1 | $G;;
strip) python3 -I s/strip_paint.py strip design_target.png; $BLENDER -b baked.blend -P s/restrip.py -- strip 2>&1 | $G || true;;
rig) $BLENDER -b baked.blend -P s/bind.py -- joints.json bound.blend face.json 2>&1 | $G; python3 -I s/locks.py pieces.json; $BLENDER -b bound.blend -P s/assemble.py -- built.blend built.glb 2>&1 | $G; mkdir -p out; s/pack.sh /root/m/shroud/built.glb /root/m/shroud/out;;
esac; done; echo "ALL DONE $(date +%T)"
