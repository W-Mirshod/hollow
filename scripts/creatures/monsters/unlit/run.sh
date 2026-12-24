#!/bin/bash
# run.sh : every step from the picture to the game's files (a record; run from the work folder, long steps under ~/heavy.sh)
python3 retouch.py                                    # p1.png -> p2.png: picture touched up; cut.py cuts it out -> cut.png
python3 cut.py
~/kit/gen.sh cut.png raw                              # the 3D shape (TRELLIS)
python3 shape.py rawV.npy rawF.npy newV.npy           # muzzle drawn back, toe pegs flat, claws lengthened
$BLENDER -b --factory-startup -P shape_apply.py -- raw.glb newV.npy shape.glb
~/kit/fix.sh cut.png shape.glb fix full.glb           # the picture painted onto the front, gives fix/front_Position.npy and bbox.json
JOINTS=1 ./chain.sh full.glb fix 2048 0 u             # mouth.py, lowpoly_unlit.py (unwrap2.py), joints, bake_unlit.py, rig_unlit.py, far_unlit.py
./finish.sh                                           # unlit_clips.py -> rig.blend + build.glb, pack.sh, check_unlit.py, close-ups
bash w/cs.sh; python3 sheet.py w sheet.jpg            # clips.jpg, sheet.jpg
