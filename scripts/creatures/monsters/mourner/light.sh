#!/bin/bash
# light.sh [body triangles] : mouth cut, light mesh, parts, unwrap, bake
. ~/work/env.sh; cd ~/m/mourner; python3 cutmouth.py; ./dec.sh w/body.npz ${1:-8470}; python3 parts.py; python3 unwrap2.py w/low.npz w/low_uv.npy 2048 5 45
$BLENDER -b w/hi.blend -P mkbake.py -- w/low.npz w/low_uv.npy w/baked.blend 2048 2>&1 | grep -E "Error|line|charts|reach|never|wild|BAKED"
