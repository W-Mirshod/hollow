#!/bin/bash
# How severed was built, step by step (paths are those of the build machine: work folder ~/m/severed, air.py and friends in ~/work/air).
# prep.py also needs fix/ from the projection step (POSITION.npy, weight.png) and scipy for Blender in ~/blsp.
. ~/work/env.sh; cd ~/m/severed; W=.95,.98,.85,.5,.33,.46,.4,.68,.32,.33
$BLENDER -b --factory-startup -P prep.py -- full.glb fix full2.glb
$BLENDER -b --factory-startup -P lowpoly_severed.py -- full2.glb w/low.blend .9 7000 0 $W
$BLENDER -b w/low.blend -P bake_severed.py -- w/baked.blend 2048
$BLENDER -b w/baked.blend -P ~/kit/repo-scripts/autorig/autorig.py -- joints.json ~/work/work/severed_heat.blend w/ar
$BLENDER -b ~/work/work/severed_heat.blend -P weights.py -- ~/work/work/severed_rig.blend
$BLENDER -b --factory-startup -P ~/work/air/severed_build.py -- severed
cd ~/pack; node pack_severed.mjs ~/work/build/severed.glb ~/m/severed/out/severed.glb '{"tex":768,"normal":768,"orm":256,"nq":82,"lodTex":384,"tolerance":0.0003}'
node pack_severed.mjs ~/work/build/severed.glb ~/m/severed/out/severed_lo.glb '{"tex":512,"normal":512,"orm":256,"nq":84,"tolerance":0.0003,"keep":"_lod$"}'
