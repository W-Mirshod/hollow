#!/bin/bash
# pic2.sh <prompt> <w> <h> <seed> <out.png> [extra sd-cli options] : kit/pic.sh with the 12 GB model read ahead in one go
# (mapped page by page it takes 3 minutes at the start of every picture; read straight through, 6 seconds)
K=~/kit; W=~/weights; p=$1 w=$2 h=$3 s=$4 o=$5; shift 5
( for i in $(seq 1 60); do grep -q 'sampling started' "$o.log" 2>/dev/null && break; sleep 1; done; for r in 1 2 3; do sleep 4; dd if=$W/z-image-turbo-BF16.gguf of=/dev/null bs=32M 2>/dev/null; done ) &
rm -f "$o.log"; GGML_FA_MKL=1 "$K/sd-cli" --diffusion-model $W/z-image-turbo-BF16.gguf --llm $W/Qwen3-4B-Q8_0.gguf --vae $W/ae.safetensors --mmap -t 4 \
  --attn-type flash --cfg-scale 1 --steps ${STEPS:-8} -W $w -H $h -s $s -p "$(cat "$p")" -o "$o" "$@" > "$o.log" 2>&1
