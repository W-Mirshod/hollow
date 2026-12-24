# python3 bones.py low.npz joints.json out.png : mesh points front and side, with the joints drawn on them (side: middle slice dark, the rest pale)
import sys, json, numpy as np
from PIL import Image, ImageDraw
d=np.load(sys.argv[1]); P=d['P']; F=d['F']; J=json.load(open(sys.argv[2])); H=1150; s=H/2.35; im=Image.new('RGB',(1500,H),'white'); D=ImageDraw.Draw(im)
fr=lambda p:(300+p[0]*s,H-20-p[2]*s); sd=lambda p:(720+p[1]*s,H-20-p[2]*s); sl=lambda p:(1120+p[1]*s,H-20-p[2]*s)
for f in F:
    q=P[f]; c=[tuple(x) for x in q]
    for a,b in ((0,1),(1,2),(2,0)):
        D.line([fr(q[a]),fr(q[b])],fill='#ddd'); D.line([sd(q[a]),sd(q[b])],fill='#e4e4e4')
        if abs(q[:,0]).max()<.09: D.line([sl(q[a]),sl(q[b])],fill='#bbb')
BN=[('pelvis','spine1'),('spine1','spine2'),('spine2','spine3'),('spine3','neck'),('neck','head'),('head','headtop'),('cloak0','cloak1'),('rope0','rope1'),('rope1','rope2'),('rope2','rope3')]
for t in 'lr': BN+=[(a+'_'+t,b+'_'+t) for a,b in (('clav','shoulder'),('shoulder','elbow'),('elbow','wrist'),('wrist','handtip'),('hip','knee'),('knee','ankle'),('ankle','ball'),('ball','toe'))]
for a,b in BN:
    if a in J and b in J:
        for v in (fr,sd)+((sl,) if not a[-2:] in('_l','_r') else ()): D.line([v(J[a]),v(J[b])],fill='red' if a[-2:]!='_r' else 'blue',width=2); [D.ellipse([v(J[k])[0]-3,v(J[k])[1]-3,v(J[k])[0]+3,v(J[k])[1]+3],outline='red') for k in (a,b)]
for z in np.arange(0,2.3,.1): D.text((2,H-26-z*s),f'{z:.1f}',fill='green')
for y in np.arange(-.1,.8,.1): D.text((1120+y*s,2),f'{y:.1f}',fill='green')
im.save(sys.argv[3])
