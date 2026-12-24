#!/bin/bash
# pic.sh <prompt.txt> <width> <height> <seed> <out.png> : one design picture, about 8 minutes at 832x1248 (sides: multiples of 16).
K=$(cd "$(dirname "$0")"; pwd); W=${WEIGHTS:?folder of weights.sh}
# The weights only just fit in 16 GB: let go of files read earlier, or the pages chase each other and a step takes minutes.
sync; { echo 1 > /proc/sys/vm/drop_caches; } 2>/dev/null
# Once the words are read, stream the big weights in one go (6 seconds); page by page it takes three minutes.
( for i in $(seq 300); do sleep 1; grep -q "sampling" "$5.log" 2>/dev/null && { dd if=$W/z-image-turbo-BF16.gguf of=/dev/null bs=32M 2>/dev/null; break; }; done ) &
rm -f "$5.log"
GGML_FA_MKL=1 "$K/sd-cli" --diffusion-model $W/z-image-turbo-BF16.gguf --llm $W/Qwen3-4B-Q8_0.gguf --vae $W/ae.safetensors --mmap -t 4 \
  --attn-type flash --cfg-scale 1 --steps 8 -W $2 -H $3 -s $4 -p "$(cat "$1")" -o "$5" > "$5.log" 2>&1
