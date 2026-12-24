#!/bin/bash
# shots.sh model.glb out.jpg cols N json
. ~/work/env.sh; cd ~/m/mourner; flock ~/m/heavy.lock $BLENDER -b --factory-startup -P shots.py -- "$@" 2>&1 | grep -E "^Error|line |Traceback"; true
