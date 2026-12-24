#!/bin/bash
# clipsheet.sh : clips.jpg, five frames of every clip of the packed file
cd ~/m/mourner; J=$(python3 -c "
import json
fr=dict(idle=[0,20,36,48,80],fly=[0,9,15,19,33],glide=[0,24,40,58,78],dive=[0,7,14,21,28],attack2=[0,7,12,16,24],hit=[0,3,8,14,22],death=[0,12,20,27,45])
print(json.dumps([dict(clip=c,f=f,az=32,el=6 if c!='death' else 14,z=1.0 if c not in('dive','death') else .8 if c=='dive' else .75,w=2.75,y=-.05) for c in fr for f in fr[c]]))"); SPP=10 ASP=.8 ./shots.sh w/mourner_plain.glb r/_cl.jpg 5 400 "$J"
python3 - <<'P'
import cv2
a=cv2.imread('/root/m/mourner/r/_cl.jpg'); h=a.shape[0]//7
for i,(c,t) in enumerate((('idle','3.2 s, loop'),('fly','1.47 s, loop'),('glide','3.0 s, loop'),('dive','1.0 s, loop'),('attack2','0.87 s, the warning'),('hit','0.8 s'),('death','1.5 s, last frame held'))): cv2.putText(a,f'{c}  {t}',(12,i*h+26),cv2.FONT_HERSHEY_SIMPLEX,.6,(235,235,235),1,cv2.LINE_AA)
cv2.imwrite('/root/m/mourner/out/clips.jpg',a,[1,90])
P
