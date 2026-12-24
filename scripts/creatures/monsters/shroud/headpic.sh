#!/bin/bash
# headpic.sh strength seed out : the head of full.png repainted close up (the same steps as /root/head.sh, but in this folder)
. /root/env.sh; cd /root/m/shroud/pic
python3 -I -c "
from PIL import Image;x,y,s=262,14,312;Image.open('full.png').convert('RGB').crop((x,y,x+s,y+s)).resize((832,832),Image.LANCZOS).save('$3.in.png')"
flock /root/heavy.lock bash -c "[ -e /root/m/shroud/PICTURE_READY ] && exit; sync; echo 1 > /proc/sys/vm/drop_caches; GGML_FA_MKL=1 $KIT/sd-cli --diffusion-model $WEIGHTS/z-image-turbo-BF16.gguf --llm $WEIGHTS/Qwen3-4B-Q8_0.gguf --vae $WEIGHTS/ae.safetensors --mmap -t 4 --attn-type flash --cfg-scale 1 --steps 9 -W 832 -H 832 -s $2 -i $3.in.png --strength $1 -p \"\$(cat shead.txt)\" -o $3 > $3.log 2>&1"
