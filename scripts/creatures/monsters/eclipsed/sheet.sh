#!/bin/bash
# sheet.sh <built.blend> <out.jpg> : front, three-quarter, side, back, then face, face from the side, chest and hand of the finished near mesh
. ~/env.sh; L="$BLENDER -b --factory-startup -P ~/m/eclipsed/tools/look.py --"
SPP=20 eval $L $1 /tmp/sh1.jpg '"0,2,0,1.80,1.90,600,,,1200;40,2,0,1.80,1.90,600,,,1200;90,2,0,1.80,1.90,600,,,1200;180,2,0,1.80,1.90,600,,,1200"' 2>&1 | grep -E "rror:|line"
SPP=20 eval $L $1 /tmp/sh2.jpg '"4,3,0,2.86,.62,800;42,3,0,2.80,.80,800;35,14,.35,1.95,.95,800"' 2>&1 | grep -E "rror:|line"
python3 -c "
from PIL import Image
a=Image.open('/tmp/sh1.jpg');b=Image.open('/tmp/sh2.jpg');o=Image.new('RGB',(2400,2000));o.paste(a,(0,0));o.paste(b,(0,1200));o.save('$2',quality=88)"
