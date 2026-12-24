#!/bin/bash
# go.sh clips "az,az" frames size : rebuild clips and draw them to shots/st.jpg
. ~/env.sh; cd ~/ringer; export NICE="nice -n 5"; [ "$5" = skip ] || bash build/make.sh clips 2>&1 | grep -E "SPEEDS|Error|line|gap|locked"; $NICE $BLENDER -b --factory-startup -P ~/lib/motion-kit/strip.py -- ~/work/build/ringer_built.blend shots/st.jpg $1 $3 $2 $4 2>&1 | grep -E "rows|Error"
