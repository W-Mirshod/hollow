#!/bin/bash
# crop_paint.sh in.png(1664 wide) prompt x y size strength seed out : repaints a square of the picture at 832 (coordinates of the 832-wide picture)
. /root/env.sh; cd /root/m/shroud/pic
python3 -I -c "
from PIL import Image;x,y,s=$3*2,$4*2,$5*2;Image.open('$1').convert('RGB').crop((x,y,x+s,y+s)).resize((832,832),Image.LANCZOS).save('$8.in.png')"
flock /root/heavy.lock bash -c "sync; echo 1 > /proc/sys/vm/drop_caches; GGML_FA_MKL=1 $KIT/sd-cli --diffusion-model $WEIGHTS/z-image-turbo-BF16.gguf --llm $WEIGHTS/Qwen3-4B-Q8_0.gguf --vae $WEIGHTS/ae.safetensors --mmap -t 4 --attn-type flash --cfg-scale 1 --steps 9 -W 832 -H 832 -s $7 -i $8.in.png --strength $6 -p \"\$(cat $2)\" -o $8 > $8.log 2>&1"
