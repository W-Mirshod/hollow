# rig.sh = everything, rig.sh far = from the far mesh on (after far.sh), rig.sh clips = the clips only
# joints -> rig -> skin of the extra bones -> far mesh -> borrowed clips -> all 12 clips at real size
. ~/env.sh; export AI BLENDER KIT; cd ~/work/congregation; W=~/work/work; K2=~/work/kit2
if [ -z "$1" ]; then
python3 skulls.py pts; $BLENDER -b low.blend -P $K2/pick.py -- cut2.png low_xf.json points_s.json joints_s.json 2>&1 | grep -E "MISS|Error"; python3 skulls.py cfg
python3 -c "import json;J=json.load(open('joints_s.json'));json.dump({k:v for k,v in J.items() if not (k[0]=='s' and k[1:].isdigit())},open('joints.json','w'),indent=1)"
$BLENDER -b baked.blend -P $KIT/repo-scripts/autorig/autorig.py -- joints.json $W/congregation_rig.blend $W/congregation 2>&1 | grep -E "unweighted|Error|line"
$BLENDER -b $W/congregation_rig.blend -P $K2/spare.py -- spare.json 2>&1 | grep -E "spare\]|Error|line"
fi
if [ "$1" != clips ]; then $BLENDER -b --factory-startup -P $K2/stage.py -- congregation 2>&1 | grep -E "tris|far|Error|line"; fi
clips() { $BLENDER -b --factory-startup -P $K2/stage.py -- congregation clips 2>&1 | grep -E "Error|line|speeds"; $BLENDER -b --factory-startup -P $K2/con_clips.py -- $W/congregation_clips.blend $W/congregation_all.blend $W/congregation.glb 2>&1 | grep -E "Error|line [0-9]|SPEEDS|exported"; }
clips
if [ "$1" != clips ]; then $BLENDER -b --factory-startup -P $K2/tear.py -- $W/congregation_far.blend $W/congregation_all.blend 2>&1 | grep -E "tear|Error|line"; clips; fi
