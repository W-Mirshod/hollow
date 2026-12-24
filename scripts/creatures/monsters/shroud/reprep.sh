#!/bin/bash
cd /root/m/shroud; . /root/env.sh; nice $BLENDER -b hi0.blend -P s/prep.py -- hi.blend pieces.json 2>&1 | grep -E "rror|HAIR|CUT|line"
