#!/bin/bash
. ~/work/env.sh; cd ~/m/mourner; mkdir -p ~/work/work; $BLENDER -b w/baked.blend -P rig.py -- ~/work/work/mourner_rig.blend joints.json 2>&1 | grep -E "Error|line|BONES|JOINTS|rings|TRIS|CUT"
