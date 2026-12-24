#!/bin/bash
# all_f.sh : from the generated shape with its picture (fix/base2.png) to the two game files
. /root/env.sh; cd /root/m/follower; set -e; B="$BLENDER -b"; export TILT=16 DEPTH=.0751; q() { grep -E "LOW|FAR|share|check|rror:|Trace|wild" | cut -c1-220 || true; }
python3 -I s/teeth_round.py fix s/fit.json fix/base2.png fix/base3.png
[ -n "$SKIP" ] || $B --factory-startup -P $AI/finish.py -- raw.glb fix fix/base3.png full.glb 2>&1 | q
$B --factory-startup -P s/low_f.py -- full.glb low.blend 2.6 '{"0":6000,"1":1600,"2":2550,"3":2500,"4":850}' 2>&1 | q
$B low.blend -P $AI/bake.py -- low_bake.blend 1024 2>&1 | q
$B low_bake.blend -P s/mend_bake.py 2>&1 | grep -E 'MISSED|rror:'
$B low_bake.blend -P $KIT/repo-scripts/autorig/autorig.py -- joints.json rig0.blend rig0 2>&1 | q
$B rig0.blend -P s/follower_weights.py -- rigw.blend 2>&1 | q
$B --factory-startup -P s/far_f.py -- rigw.blend rigf.blend '{"0":1220,"1":297,"2":528,"3":478,"4":218}' 2>&1 | q
$B --factory-startup -P s/follower_clips.py -- rigf.blend anim.blend anim.glb 2>&1 | q
cd /root/pack; for f in "follower.glb {\"tex\":1024,\"normal\":1024,\"orm\":512}" "follower_lo.glb {\"tex\":512,\"normal\":512,\"orm\":256,\"keep\":\"_lod\$\"}"; do node pack.mjs /root/m/follower/anim.glb /root/m/follower/g/${f%% *} "${f#* }" 2>&1 | grep wrote; done; ls -la /root/m/follower/g; echo ALLDONE; date +%T
