#!/bin/bash
# sheet.sh <model.glb> <out prefix> : front, three-quarter, side, back, face, chest on one picture (about a minute)
K=$(cd "$(dirname "$0")"; pwd); B="${BLENDER:?} -b --factory-startup -P $K/render.py -- $1 $2"
(timeout 280 $B front,back,face 2>&1 | grep Error) & (timeout 280 $B q,chest,side 2>&1 | grep Error) & wait
python3 -I - $2 <<'P'
import sys
from PIL import Image
p=sys.argv[1]; o=Image.new('RGB',(2400,2100))
for k,v in enumerate(('front','q','side','back')): o.paste(Image.open(f'{p}_{v}.jpg').resize((600,1200)),(k*600,0))
for k,v in enumerate(('face','chest')): o.paste(Image.open(f'{p}_{v}.jpg'),(k*900,1200))
o.save(p+'_sheet.jpg',quality=90)
P
