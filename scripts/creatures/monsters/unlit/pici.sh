#!/bin/bash
# pici.sh <prompt.txt> <init.png> <strength> <width> <height> <seed> <out.png> : a design picture guided by a rough layout sketch
K=$(cd "$(dirname "$0")"; pwd); W=${WEIGHTS:?folder of weights.sh}
GGML_FA_MKL=1 "$K/sd-cli" --diffusion-model $W/z-image-turbo-BF16.gguf --llm $W/Qwen3-4B-Q8_0.gguf --vae $W/ae.safetensors --mmap -t 4 \
  --attn-type flash --cfg-scale 1 --steps ${STEPS:-10} -i "$2" --strength $3 -W $4 -H $5 -s $6 -p "$(cat "$1")" -o "$7" > "$7.log" 2>&1
