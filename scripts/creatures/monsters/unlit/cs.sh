. ~/env.sh; cd /root/m/unlit; for a in "1 idle:5;idle2:5;walk:0,3,6,10,13;walk2:0,8,16,25,33;run:0,4,9,13,18;sprint:0,4,8,12,16" "2 attack:5;attack2:5;hit:5;death:5;rise:5;scream:5"; do set -- $a; NOSPEC=1 CZ=.55 nice -n 5 $BLENDER -b --factory-startup -P w/view.py -- rig.blend /tmp/cs$1.jpg "$2" 38 330 1.28 5 'unlit$' 2>&1 | grep -E "^Error|line [0-9]"; done
python3 - <<'P'
from PIL import Image, ImageDraw, ImageFont
A=[Image.open(f'/tmp/cs{i}.jpg').point(lambda v:min(255,int((v/255)**.60*255))) for i in (1,2)]; W,H=A[0].size; o=Image.new('RGB',(W*2+20,H),(20,20,20)); o.paste(A[0],(0,0)); o.paste(A[1],(W+20,0)); d=ImageDraw.Draw(o)
try: f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',22)
except OSError: f=ImageFont.load_default()
T=[['idle  5 s','idle2  5 s','walk  1.5 m/s','walk2  1.2 m/s','run  3.0 m/s','sprint  5.1 m/s'],['attack  hit .5 s','attack2  hit .5 s','hit  1 s loop','death  2 s','rise  1.8 s','scream  2 s']]
for c in (0,1):
    for r in range(6): d.text((c*(W+20)+10,r*330+8),T[c][r],fill=(20,20,20),font=f)
o.save('clips.jpg',quality=88); print(o.size)
P
