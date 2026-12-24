#!/bin/bash
# pack.sh <name> : clips + far mesh, then the two game files
cd /home/user; . env.sh; n=$1; $BLENDER -b --factory-startup -P q/build4.py -- $n > t/build_$n.log 2>&1; grep -E "tris|OVER|Error|line" t/build_$n.log; cd pack; W=$HOLLOW_WORK/build
node packq.mjs $W/$n.glb $n.glb "{\"tex\":1024,\"normal\":1024,\"orm\":512,\"q\":${2:-[82,76,45]}}" | tail -1; node packq.mjs $W/$n.glb ${n}_lo.glb '{"tex":512,"normal":512,"orm":256,"keep":"_lod$"}' | tail -1
ls -la $n.glb ${n}_lo.glb; cp $n.glb ${n}_lo.glb ../hollow/public/models/creatures/
