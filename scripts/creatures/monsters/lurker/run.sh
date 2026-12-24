#!/bin/bash
# run.sh <folder> : light mesh with pictures (baked.blend) -> touched skin, teeth, rig, clips, far mesh, both game files. HEADUV set by the caller.
. /root/env.sh; cd /root/m/lurker; d=$1; B="nice -n 5 $BLENDER -b --factory-startup"; G='rror:|WFIX|TEETH|STRETCH|tris|CLIP|strip'
[ -e $d/baked_ao.png ] || $B $d/baked.blend -P kit/ao.py -- $d/baked ${AO:-1024} 2>&1 | grep -E "$G"
python3 -I kit/tex.py $d/baked $d/cfg.json; $B $d/baked.blend -P kit/swap.py -- $d/tex.blend $d/baked 2>&1 | grep -E "$G"
$B $d/tex.blend -P kit/teeth.py -- $d/teeth.blend $d/cfg.json $d/baked 2>&1 | grep -E "$G"
$B $d/teeth.blend -P kit/ljoints.py -- $d/guess.json $d/joints.json 2>&1 | grep -E "$G"; python3 kit/mkopt.py $d/joints.json
$B $d/teeth.blend -P kit/autorig/autorig.py -- $d/joints.json $d/rig0.blend $d/r 2>&1 | grep -E "$G|unweighted"; $B $d/rig0.blend -P kit/wfix.py -- $d/rig.blend 2>&1 | grep -E "$G"
LO=${LO:-3000} FAR=1 $B -P kit/lbuild.py -- $d/rig.blend $d 2>&1 | grep -E "$G"
cd /root/pack && node pack.mjs $OLDPWD/$d/lurker.glb $OLDPWD/$d/p.glb '{"tex":1024,"normal":1024,"orm":512}' | grep wrote; node pack.mjs $OLDPWD/$d/lurker.glb $OLDPWD/$d/p_lo.glb '{"tex":512,"normal":512,"orm":256,"keep":"_lod$"}' | grep wrote; ls -la $OLDPWD/$d/p*.glb
