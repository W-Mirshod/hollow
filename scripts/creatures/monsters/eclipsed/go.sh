#!/bin/bash
# go.sh <clips> <frames> <azimuths> <size> : redo these clips on the current body and draw them
. ~/env.sh; cd ~/m/eclipsed/tools; IN=${IN:-$HOME/work/work/eclipsed_clips.blend}; nice -n 5 $BLENDER -b --factory-startup -P eclipsed_clips.py -- $IN ~/m/eclipsed/w/try.blend "" $1 2>&1 | grep -E "Error|error|line|motion|Traceback" ; nice -n 5 $BLENDER -b --factory-startup -P strip.py -- ~/m/eclipsed/w/try.blend ${OUT:-/tmp/s.jpg} $1 ${2:-9} ${3:-50} ${4:-230} 2>&1 | grep -E "rows|Error"
