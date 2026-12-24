#!/bin/bash
# pics.sh : every picture of the delivery but game.jpg, from the packed game files
cd ~/pack; for k in mourner mourner_lo; do node unpack_mourner.mjs ~/m/mourner/out/$k.glb ~/m/mourner/w/${k}_plain.glb >/dev/null; done; cd ~/m/mourner
G=w/mourner_plain.glb
[ -n "$1" ] || ASP=1.12 ./shots.sh $G r/_st.jpg 4 640 '[{"clip":"idle","f":0,"az":16,"z":0.93,"w":2.35,"box":1},{"clip":"idle","f":48,"az":16,"z":0.93,"w":2.35,"box":1},{"clip":"glide","f":0,"az":16,"z":0.93,"w":2.35,"box":1},{"clip":"attack2","f":15.6,"az":16,"z":0.93,"w":2.35,"box":1}]'
ASP=.85 ./shots.sh $G r/_a.jpg 4 640 '[{"az":0,"z":0.93,"w":2.3},{"az":38,"z":0.93,"w":2.3},{"az":90,"z":0.93,"w":2.3},{"az":180,"z":0.93,"w":2.3,"turnlight":1}]'
SPP=30 ./shots.sh $G r/_b.jpg 3 853 '[{"az":0,"z":1.36,"y":-0.1,"w":0.42},{"az":0,"z":1.30,"y":-0.15,"w":0.15},{"clip":"attack2","f":22,"az":-32,"z":1.33,"y":-0.1,"w":0.46}]'
LOD=1 ASP=.85 ./shots.sh w/mourner_lo_plain.glb r/_c.jpg 4 640 '[{"az":0,"z":0.93,"w":2.3},{"az":180,"z":0.93,"w":2.3,"turnlight":1},{"az":0,"z":1.33,"y":-0.1,"w":0.6},{"clip":"dive","f":4,"az":35,"z":0.95,"y":-0.2,"w":1.7}]'
python3 - <<'P'
import cv2,numpy as np
r=lambda k:cv2.imread(f'r/{k}.jpg'); a,b,c=r('_a'),r('_b'),r('_c'); w=a.shape[1]; f=lambda i:cv2.resize(i,(w,round(i.shape[0]*w/i.shape[1])),interpolation=cv2.INTER_AREA); rows=[a,f(b),f(c)]
for im,t in zip(rows,(['near, 9,992 triangles: front','three-quarter','side','back'],['face','mouth','scream, attack2'],['far and phone, 2,496 triangles: front','back','face','dive'])):
    for i,k in enumerate(t): cv2.putText(im,k,(i*w//len(t)+14,30),cv2.FONT_HERSHEY_SIMPLEX,.7,(230,230,230),1,cv2.LINE_AA)
cv2.imwrite('out/sheet.jpg',np.vstack(rows),[1,90]); s=r('_st')
if s is not None:
    for i,k in enumerate(('idle 0','idle half way','glide 0','attack2 at 60%')): cv2.putText(s,k,(i*s.shape[1]//4+14,30),cv2.FONT_HERSHEY_SIMPLEX,.7,(230,230,230),1,cv2.LINE_AA)
    cv2.imwrite('out/statue.jpg',s,[1,90])
p=cv2.imread('picture.png')[165:270,580:685]; m=b[:,853:1706]; cv2.imwrite('r/mouth_cmp.jpg',np.hstack([cv2.resize(p,(853,853),interpolation=cv2.INTER_CUBIC),m]),[1,90])
P
