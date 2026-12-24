#!/bin/bash
# pack.sh <glb from unlit_clips.py> <out prefix> : the game's two files
cd ~/pack; P='"tolerance":0.0003,"level":"high"'; node pack.mjs $1 $2.glb '{"tex":1024,"normal":1024,"orm":512,'$P'}' | tail -1; node pack.mjs $1 $2_lo.glb '{"tex":512,"normal":512,"orm":256,"keep":"_lod$",'$P'}' | tail -1; ls -l $2.glb $2_lo.glb | awk '{print $5,$9}'
