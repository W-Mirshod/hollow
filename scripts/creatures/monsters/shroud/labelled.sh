#!/bin/bash
# labelled.sh out.jpg : the clip sheet with names
cd /root/m/shroud; . /root/env.sh; nice $BLENDER -b --factory-startup -P s/clipsheet.py -- built.glb /tmp/shroud_cl.png 400 2>&1 | grep -E "rror:|line"; python3 -I - $1 <<'P'
import sys
from PIL import Image, ImageDraw, ImageFont
im=Image.open('/tmp/shroud_cl.png').convert('RGB'); d=ImageDraw.Draw(im); f=ImageFont.load_default(26)
for i,t in enumerate(('idle 4.0 s loop','fly 1.8 s loop','glide 2.4 s loop','dive 1.33 s loop','attack2 1.1 s','hit 0.6 s','death 1.5 s')): d.text((10,400*i+8),t,(20,20,24),font=f)
im.save(sys.argv[1],quality=90)
P
