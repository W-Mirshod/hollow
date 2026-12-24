. ~/env.sh; cd /root/m/unlit; B="$BLENDER -b --factory-startup"
$BLENDER -b rig.blend --factory-startup -P w/posed.py -- idle 62 w/p_idle.blend >/dev/null 2>&1; $BLENDER -b rig.blend --factory-startup -P w/posed.py -- scream 32 w/p_scream.blend > /dev/null 2>&1
export HH=2.2
SPP=20 PX=1000 $B -P w/face.py -- w/near.glb w/s_body.jpg '' 0,40,90,180 .5 1.1
SPP=32 PX=800 CYY=-.06 $B -P w/face.py -- w/near.glb w/s_face.jpg '' 0,-35 .885 .24
SPP=32 PX=800 CYY=-.02 $B -P w/face.py -- w/p_idle.blend w/s_idle.jpg '' 20 .90 .42
SPP=32 PX=800 CYY=.02 $B -P w/face.py -- w/p_scream.blend w/s_scream.jpg '' 12 .99 .36
