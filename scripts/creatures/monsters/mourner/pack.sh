#!/bin/bash
. ~/work/env.sh; mkdir -p ~/m/mourner/out; cp ~/m/mourner/pack_mourner.mjs ~/pack/; cd ~/pack
node pack_mourner.mjs ~/work/build/mourner.glb ~/m/mourner/out/mourner.glb '{"tex":1024,"normal":1024,"orm":512,"nq":84,"lodTex":512,"tolerance":0.0003}'
node pack_mourner.mjs ~/work/build/mourner.glb ~/m/mourner/out/mourner_lo.glb '{"tex":512,"normal":512,"orm":256,"nq":84,"tolerance":0.0003,"keep":"_lod$"}'
ls -l ~/m/mourner/out/*.glb
