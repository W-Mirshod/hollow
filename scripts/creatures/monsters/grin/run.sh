#!/bin/bash
# run.sh : everything from full.glb to the packed files, step by step (b/ holds the work; $1 = first step to run)
. /root/env.sh; export HOLLOW_WORK=/root/m/grin/w; G=/root/m/grin; B=${WB:-$G/b}; A=$G/scr/ai3d; [ -d $A ] || A=$AI; X="$BLENDER -b"; cd $B; n=${1:-1}; e=${2:-9}; [ $e = only ] && e=$n; L='grep -vE ^(Blender|Read|Saved|Info|Fra:|$)'; set -o pipefail
[ $n -le 1 ] && [ $e -ge 1 ] && { $X --factory-startup -P $G/mk/model.py -- $B/full.glb $B/pk/picks.json $B/low.blend 14000 2048 2>&1 | grep -E "^[A-Z]{2,}|Error|error|line|charts" || exit 1; }
[ $n -le 2 ] && [ $e -ge 2 ] && { $X low.blend -P $G/mk/joints2.py -- $B/guess.json $B/j.json 2>&1 | grep -E "^\{|Error|line"; python3 -c "
import json; I=json.load(open('$B/low_info.json')); I['cfg']=json.load(open('$B/cfg.json')); json.dump(I,open('$B/low_info.json','w'),indent=1)"; python3 $G/mk/joints_plus.py j.json low_info.json j2.json; $X low.blend -P $G/scr/autorig/autorig.py -- $B/j2.json $B/rig.blend $B/rig 2>&1 | grep -E "^[A-Z]{2,}|Error|line" | tail -20; }
[ $n -le 3 ] && [ $e -ge 3 ] && { $X rig.blend -P $G/mk/ready.py -- $B/low_info.json $B/low_far.blend $B/ready.blend 3000 1024 2>&1 | grep -E "^[A-Z]{2,}|Error|line|charts" || exit 1; }
[ $n -le 4 ] && [ $e -ge 4 ] && { $X ready.blend -P $G/anim/final.py -- $B/grin.glb 2>&1 | grep -E "^[A-Z]{2,}|Error|line" | tail -60; }
[ $n -le 5 ] && [ $e -ge 5 ] && { cd $G/mk; mkdir -p $B/out; node pack.mjs $B/grin.glb $B/out/grin.glb '{"tex":1024,"normal":1024,"orm":512,"nq":76,"cq":80,"tolerance":0.0006}'; node pack.mjs $B/grin.glb $B/out/grin_lo.glb '{"tex":512,"normal":512,"orm":256,"nq":78,"tolerance":0.0012,"keep":"_lod$"}'; python3 -I $G/mk/sizes.py $B/out/grin.glb; python3 -I $G/mk/sizes.py $B/out/grin_lo.glb; }
