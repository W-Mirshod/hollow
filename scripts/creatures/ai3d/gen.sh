#!/bin/bash
# gen.sh <cutout.png> <out prefix> [res] : picture -> 3D (Pixal3D on the CPU). Resumes from its checkpoints if stopped.
# Needs $KIT/trellis-cli and $WEIGHTS (see weights.sh). Writes <out prefix>.glb and .log.
K=$(cd "$(dirname "$0")"; pwd); W=${WEIGHTS:?folder of weights.sh}
TRELLIS_CKPT=$2.ck TRELLIS_CPU_AMX=1 GGML_FA_MKL=1 "$K/trellis-cli" "$1" "$2.glb" --models "$W" --seed ${SEED:-42} --backend CPU --threads 4 --verbose \
  --model pixal3d --fov 30 --res ${3:-1024} --faces ${FACES:-300000} --atlas 4096 > "$2.log" 2>&1
