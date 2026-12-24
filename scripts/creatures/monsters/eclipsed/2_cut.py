# last touches on the Eclipsed's picture, and its cutout: a piece broken out of the halo, no background showing through the cloth
import cv2, numpy as np, subprocess
a=cv2.imread('p2.png').astype(np.float32); H,W=a.shape[:2]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); rng=np.random.default_rng(1)
soft=lambda m,s=.7:cv2.GaussianBlur(m.astype(np.float32),(0,0),s)[...,None]
ring=np.hypot(xx-420,yy-228); ang=np.degrees(np.arctan2(228-yy,xx-420)); jag=1.6*np.sin(ring*.9)+1.1*np.sin(ring*2.3)
cut=(ring>104)&(ring<140)&(ang>40.5+jag)&(ang<55+jag*.8)&(yy<220); near=cv2.dilate(cut.astype(np.uint8),np.ones((3,3)))
bgc=cv2.inpaint(a.astype(np.uint8),cv2.dilate(((ring>104)&(ring<142)&(yy<220)).astype(np.uint8),np.ones((5,5))),9,cv2.INPAINT_TELEA).astype(np.float32); s=soft(near); a=a*(1-s)+bgc*s
edge=(ring>108)&(ring<136)&(yy<220)&(((ang>55)&(ang<57.5))|((ang>38)&(ang<40.5)))&(a[...,2]-a[...,0]>18); e=soft(edge,1); a=a*(1-.45*e)     # the broken ends, dirty
# grey background seen through rips in the cloth: dark lining instead
sat=np.ptp(a,axis=2); l=a.min(2); thr=(l>115)&(sat<22)
body=np.zeros((H,W),np.uint8); cv2.fillPoly(body,[np.array([[300,380],[540,380],[618,505],[640,560],[648,800],[640,860],[560,740],[528,600],[575,1180],[285,1180],[322,600],[285,740],[225,860],[205,800],[215,560],[235,500]])],1)
n,lb,st,_=cv2.connectedComponentsWithStats((thr&(body>0)).astype(np.uint8)); hole=np.zeros((H,W),np.uint8)
for i in range(1,n):
    x,y,w,h,k=st[i]; 
    if 20<k<260 and not (355<x<490 and 400<y<595): hole[lb==i]=1; pass
hole=cv2.dilate(hole,np.ones((3,3))); c=np.array([22,18,34.])*(1+.2*cv2.GaussianBlur(rng.normal(size=(H,W)).astype(np.float32),(0,0),1.5)[...,None]); a=a*(1-soft(hole))+c*soft(hole)
cv2.imwrite('design.png',a.clip(0,255).astype(np.uint8)); subprocess.run(['python3','/root/kit/cutout.py','design.png','cut.png'],check=True)
c=cv2.imread('cut.png',-1); al=c[...,3]
b=c[...,:3].astype(np.float32); floor=(yy>1140)&(b.min(2)>70)&(np.ptp(b,axis=2)<16)&~(((xx>270)&(xx<330)&(yy>1168)|(xx>518)&(xx<580)&(yy>1172)))
al[floor]=0; k=(al>128).astype(np.uint8); n,lb,st,_=cv2.connectedComponentsWithStats(k); keep=np.isin(lb,[i for i in range(1,n) if st[i,4]>900]); al[~cv2.dilate(keep.astype(np.uint8),np.ones((3,3))).astype(bool)]=0; c[...,3]=al; cv2.imwrite('cut.png',c); print('pieces',keep.max(),n-1)
m=al[...,None]/255.; b=(c[...,:3]*m+np.array([60,230,60])*(1-m)).astype('uint8'); cv2.imwrite('z.png',np.hstack([b,cv2.resize(b[0:420,190:650],(912,832)) if 0 else np.vstack([cv2.resize(b[0:380,200:640],(832,718)),cv2.resize(b[1110:1248,230:610],(832,302)),np.zeros((228,832,3),np.uint8)])]))
