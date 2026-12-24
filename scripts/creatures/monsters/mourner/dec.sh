#!/bin/bash
. ~/work/env.sh; cd ~/m/mourner; $BLENDER -b --factory-startup -P dec.py -- "$@" 2>&1 | grep -E "Error|line|open|hidden|SHARE|BODY"
