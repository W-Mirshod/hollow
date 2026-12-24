#!/bin/bash
# chain.sh <full.glb> <dir with front_Position.npy and bbox.json> <bake size> <threads, 0 = all> <name> : generated shape -> w/<name>_far.blend (both meshes,
# rigged). Then unlit_clips.py. TONE="lift,gamma,warmth" for the skin; SKIP=1 keeps the light mesh that is there and only bakes again.
. ~/env.sh; cd /root/m/unlit; B="$BLENDER -b --factory-startup"; g() { grep -E "Error|line [0-9]|patch|LOW|\[bake|\[tone|saved|\[far\]|heat|mouth\]" | grep -v -E "EGL|internal"; }
[ -n "$SKIP" ] || { $B -P mouth.py -- $1 $2 w/mouth.blend 2>&1 | g; $B -P lowpoly_unlit.py -- w/mouth.blend w/low.blend 2.2 14000 2>&1 | g; }
[ -z "$JOINTS" ] || { python3 mkguess.py; $BLENDER -b w/low.blend --factory-startup -P joints_unlit.py -- $2/bbox.json w/low.blend.fit.npz w/joints.json 2>&1 | grep -E "Error|line [0-9]"; }
$BLENDER -b w/low.blend -t $4 -P bake_unlit.py -- w/$5.blend $3 2>&1 | g; $B -P rig_unlit.py -- w/$5.blend w/joints.json w/$5_rig.blend 2>&1 | g
$B -t $4 -P far_unlit.py -- w/$5_rig.blend w/$5.blend w/joints.json w/$5_far.blend 3000 1024 512 2>&1 | g; echo CHAINDONE
