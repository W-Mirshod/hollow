#!/bin/bash
# far_only.sh : the far mesh, clips and both packed files again, from the weighted rig (rigw.blend)
. /root/env.sh; cd /root/m/follower; B="nice $BLENDER -b --factory-startup"
$B -P s/far_f.py -- rigw.blend rigf.blend '{"0":1220,"1":297,"2":528,"3":478,"4":218}' 2>&1 | grep -E "FAR|rror:|Trace"
$B -P s/follower_clips.py -- rigf.blend anim.blend anim.glb 2>&1 | grep -E "rror|Trace"; cd /root/pack
(node pack.mjs /root/m/follower/anim.glb /root/m/follower/g/follower.glb '{"tex":1024,"normal":1024,"orm":512}' & node pack.mjs /root/m/follower/anim.glb /root/m/follower/g/follower_lo.glb '{"tex":512,"normal":512,"orm":256,"keep":"_lod$"}' & wait) | grep wrote; ls -la /root/m/follower/g
