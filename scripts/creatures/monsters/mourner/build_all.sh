#!/bin/bash
. ~/work/env.sh; cd ~/m/mourner; flock ~/m/heavy.lock $BLENDER -b --factory-startup -P mourner_build.py -- mourner $1 2>&1 | grep -E "Error|line |tris|tretch|HEAD|FAR|chart|xport" | cut -c1-400
