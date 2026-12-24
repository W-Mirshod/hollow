# pose.sh source.blend : rig, repose, four clay views of the crawl
. ~/env.sh; cd ~/drowned; $BLENDER -b $1 -P build/rig_d.py -- /tmp/r0.blend ${SIZE:-1.25} 2>&1 | grep -E "Error|line"; $BLENDER -b /tmp/r0.blend -P build/repose.py -- /tmp/r1.blend 2>&1 | grep -E "REPOSE|Error|line"
$BLENDER -b --factory-startup -P tools/look.py -- /tmp/r1.blend shots/r2.jpg 700 "90,5,0,0,.6,2.3;0,8,0,0,.6,2.3;40,15,0,0,.6,2.3;150,30,0,0,.6,2.3" ${2:-clay} 6 2>&1 | grep Error; true
