#!/bin/bash
. ~/work/env.sh; cd ~/m/mourner; flock ~/m/heavy.lock $BLENDER -b w/hi.blend -P mkbake.py -- w/low.npz w/low_uv.npy w/baked.blend 2048 2>&1 | grep -E "Error|line|never|wild|BAKED"
