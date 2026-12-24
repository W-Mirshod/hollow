#!/bin/bash
# How mourner was built, step by step (paths are those of the build machine: work folder ~/m/mourner, big work files in w/).
# Needs fix/ from the projection step (kit/fix.sh), python3 with numpy scipy opencv xatlas trimesh embreex matplotlib, node packages in ~/pack.
. ~/work/env.sh; cd ~/m/mourner
for k in full raw; do $BLENDER -b --factory-startup -P dump.py -- $k.glb w/$k.npz; done; $BLENDER -b --factory-startup -P ext.py      # arrays, textures
python3 geo1.py; python3 geo2.py; python3 geo3.py  # red slab and inner shell out; side heads: second nose cut away; feet level
python3 ao.py; python3 texmap.py; python3 holes.py
python3 paint.py                                   # stone weathering, cracks, lichen, hair of the side heads, eyes, tears
$BLENDER -b --factory-startup -P hi.py -- w/g3.npz w/hi.blend $PWD/w/base_p.png $PWD/w/rough_p.png
./light.sh                                         # cutmouth, dec, parts (mouth, teeth, eyes, sinews), unwrap2, mkbake
./rig.sh                                           # rig.py: 24 bones, weights by rule, blocks cut apart and closed -> rig.blend, joints.json
./build_all.sh                                     # mourner_build.py = air.py + far mesh of its own; clips from motion_mourner.py, clips.json (= mourner.json)
./pack.sh; ./pics.sh                               # the two game files; sheet.jpg, statue.jpg
./clipsheet.sh                                     # clips.jpg
./gshot.sh high night; ./gshot.sh low night        # the real game, on ~/hollow-mourner with game_test.diff
