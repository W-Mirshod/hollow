#!/bin/bash
# build.sh <assembled far.blend> <out dir> : borrowed walks, every clip, game file, packed files
set -e; . ~/env.sh; D=$2; mkdir -p $D; cd ~/m/eclipsed/tools; cp $1 ~/work/work/eclipsed_far.blend
$BLENDER -b --factory-startup -P stage.py -- eclipsed clips 2>&1 | grep -E "Error|speeds" ; $BLENDER -b --factory-startup -P eclipsed_clips.py -- ~/work/work/eclipsed_clips.blend $D/eclipsed_built.blend $D/eclipsed.glb 2>&1 | grep -E "Error|rror:|line|motion"
cd ~/m/eclipsed/tools; Q='"nq":81,"tolerance":0.0002'; node pack.mjs $D/eclipsed.glb $D/pack_full.glb "{\"tex\":1280,\"normal\":1024,\"orm\":512,$Q}" | tail -1; node pack.mjs $D/eclipsed.glb $D/pack_lo.glb "{\"tex\":512,\"normal\":512,\"orm\":256,$Q,\"keep\":\"_lod\$\"}" | tail -1; ls -la $D/*.glb
