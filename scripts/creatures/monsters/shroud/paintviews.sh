#!/bin/bash
# paints over the straight-on views of the model, one after the other, for the sides the design picture never shows
. /root/env.sh; cd /root/m/shroud/back
for j in "180 back" "95 side" "-95 side"; do set -- $j
flock /root/heavy.lock bash -c "sync; echo 1 > /proc/sys/vm/drop_caches; GGML_FA_MKL=1 $KIT/sd-cli --diffusion-model $WEIGHTS/z-image-turbo-BF16.gguf --llm $WEIGHTS/Qwen3-4B-Q8_0.gguf --vae $WEIGHTS/ae.safetensors --mmap -t 4 --attn-type flash --cfg-scale 1 --steps 9 -W 832 -H 1248 -s 5 -i v$1.png --strength .55 -p \"\$(cat $2.txt)\" -o p$1.png > p$1.log 2>&1"
done; echo DONE > done.txt
