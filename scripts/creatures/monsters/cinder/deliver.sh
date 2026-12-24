#!/bin/bash
# deliver.sh <cinder|ashen> <sheet|clips|copy> : the pictures and the files for out/<name>/ (DONE is written by hand, last)
. ~/env.sh; set -e; n=$1; D=~/$n; w=$D/w; O=/mnt/project-files/new-monsters/out/$n; L="$BLENDER -b --factory-startup -P $HOME/cinder/mo/look3d.py --"; mkdir -p $D/out
case $2 in
 sheet) (PX=1100 W=.62 timeout 280 $L $w/built.blend $D/out/s1.jpg rest:0:0:1:.5 rest:0:40:1:.5 rest:0:90:1:.5 rest:0:180:1:.5 2>&1 | grep -E "Error|sheet") ; (PX=909 W=1 timeout 200 $L $w/built.blend $D/out/s2.jpg rest:0:0:.24:.89 rest:0:38:.24:.89 idle:10:20:.45:.75 2>&1 | grep -E "Error|sheet")
   python3 -I -c "
from PIL import Image; a,b=Image.open('$D/out/s1.jpg'),Image.open('$D/out/s2.jpg'); b=b.resize((a.width,b.height*a.width//b.width)); o=Image.new('RGB',(a.width,a.height+b.height)); o.paste(a,(0,0)); o.paste(b,(0,a.height)); o.save('$D/out/sheet.jpg',quality=90); print(o.size)" ;;
 clips) Q=2.45 EXPO=.7 timeout 280 $BLENDER -b --factory-startup -P ~/cinder/mo/strip.py -- $w/built.blend $D/out/clips.jpg all 5 55 360 2>&1 | grep -E "rows|Error" ;;
 copy) mkdir -p $O/src $O/build; cp $D/out/$n.glb $D/out/${n}_lo.glb $D/out/sheet.jpg $D/out/clips.jpg $O/; [ -f $D/out/game.jpg ] && cp $D/out/game*.jpg $O/; cp $D/roster.json $D/notes.md $O/; cp $w/joints.json $O/joints.json; cp $AI/creatures/$n.json $O/clips.json
   cp ~/cinder/mo/{motion,body,stage,strip,regions,look3d,seam,flip,${n}_clips}.py ~/cinder/mo/make.sh $D/*.py $D/regions.json $D/guess.json $O/build/; if [ $n = cinder ]; then cp ~/cinder/mo/{build,loop}.py ~/cinder/mo/deliver.sh $D/fix2.sh $D/*.mjs $D/*.js $O/build/; rm -f $O/build/{embers,retouch,night}.*; else cp $AI/bake.py $AI/build.py $O/build/; fi; cp $w/full.glb $O/src/full.glb; cp $HOLLOW_WORK/work/${n}_rig.blend $O/src/rig.blend; cp $w/built.blend $O/src/built.blend; ls -la $O $O/src ;;
esac
