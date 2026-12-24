#!/bin/bash
# pack.sh <in.glb> <out dir> : the full file and the phone file
cd /root/pack; node pack.mjs $1 $2/shroud.glb '{"tex":1024,"normal":1024,"orm":512}'; node pack.mjs $1 $2/shroud_lo.glb '{"tex":512,"normal":512,"orm":256,"keep":"_lod$"}'; ls -la $2/shroud*.glb
