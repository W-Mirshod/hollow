#!/bin/bash
# inpaint.sh prompt.txt init.png mask.png strength seed out.png [steps] : redraws the white part of the mask, keeps the rest of the picture
. /home/user/env.sh; read W H < <(python3 -c "from PIL import Image;import sys;print(*Image.open(sys.argv[1]).size)" $2)
GGML_FA_MKL=1 $KIT/sd-cli --diffusion-model $WEIGHTS/z-image-turbo-BF16.gguf --llm $WEIGHTS/Qwen3-4B-Q8_0.gguf --vae $WEIGHTS/ae.safetensors --mmap -t 4 --attn-type flash --cfg-scale 1 --steps ${7:-8} \
  -W $W -H $H -s $5 -i $2 --mask $3 --strength $4 -p "$(cat $1)" -o $6 > $6.log 2>&1
