#!/bin/bash
# bind + bone check
cd /root/m/shroud; . /root/env.sh; nice $BLENDER -b ${1:-low.blend} -P s/bind.py -- joints.json ${2:-bound.blend} face.json 2>&1 | grep -E "rror|HEAT|line"
