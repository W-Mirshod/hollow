# rig.sh = everything, rig.sh far = from the far mesh on (after far.sh), rig.sh clips = the clips only
# joints -> rig -> skin of the extra bones -> far mesh -> borrowed clips -> all 12 clips at real size
. ~/env.sh; export AI BLENDER KIT EDGE='(1,0,0)'; cd ~/work/butcher; W=~/work/work; K2=~/work/kit2; N=butcher
if [ -z "$1" ]; then
$BLENDER -b low.blend -P $K2/pick.py -- cut2.png low_xf.json points_s.json joints_s.json 2>&1 | grep -E "MISS|near|Error"; python3 skin.py
$BLENDER -b baked.blend -P $KIT/repo-scripts/autorig/autorig.py -- joints.json $W/${N}_rig.blend $W/$N 2>&1 | grep -E "unweighted|Error|line"
$BLENDER -b $W/${N}_rig.blend -P $K2/spare.py -- spare.json 2>&1 | grep -E "spare\]|solid\]|Error|line"
fi
if [ "$1" != clips ]; then $BLENDER -b --factory-startup -P $K2/stage.py -- $N 2>&1 | grep -E "tris|far|Error|line"; fi
clips() { $BLENDER -b --factory-startup -P $K2/stage.py -- $N clips 2>&1 | grep -E "Error|line|speeds"; $BLENDER -b --factory-startup -P $K2/but_clips.py -- $W/${N}_clips.blend $W/${N}_all.blend $W/$N.glb 2>&1 | grep -E "Error|line [0-9]|SPEEDS|locked|exported"; }
clips
# (tear.py is not needed here: his arms hang free of his flanks)
