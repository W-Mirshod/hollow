import cv2, numpy as np
a=cv2.imread('p1.png'); H,W=a.shape[:2]; rng=np.random.default_rng(2)
def nz(s): n=cv2.GaussianBlur(rng.normal(size=(H,W)).astype(np.float32),(0,0),s); return n/n.std()
N1,N2=nz(2.2),nz(7)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
Z=lambda x,y:(400+x/4,30+y/4)           # zoom crop -> picture
def ell(cx,cy,rx,ry,soft=.35): d=np.hypot((xx-cx)/rx,(yy-cy)/ry); return np.clip((1-d)/soft+.0,0,1)
def fill(m,col,t1=.10,t2=.10):
    global a; c=np.array(col,float)*(1+t1*N1[...,None]+t2*N2[...,None]); a=(a*(1-m[...,None])+c*m[...,None]).clip(0,255).astype(np.uint8)
# blank skin where eyes and cheek pits were: inpaint from the skin round them, then skin noise back on top
hole=np.zeros((H,W),np.uint8)
for x,y,rx,ry in ((238,300,54,66),(508,300,42,58),(222,470,32,56),(522,430,40,46)): cv2.ellipse(hole,tuple(int(v) for v in Z(x,y)),(int(rx/4),int(ry/4)),0,0,360,255,-1)
mouth=(np.hypot((xx-Z(378,525)[0])/(100/4),(yy-Z(378,525)[1])/(296/4))<1); hole[mouth]=0
# keep background out of the source: paint the background near the head skin-dark for the inpaint only
g=a.copy(); bg=np.all(np.abs(a.astype(int)-np.array(a[5,5],int))<26,axis=2); g2=cv2.inpaint(g,(hole|((bg&(yy<240)&(yy>40)).astype(np.uint8)*255)),7,cv2.INPAINT_TELEA)
m=cv2.GaussianBlur((hole>0).astype(np.float32),(0,0),1.6)*(~bg); c=g2*(1+.07*N1[...,None]+.08*N2[...,None])+3
a=(a*(1-m[...,None])+c*m[...,None]).clip(0,255).astype(np.uint8)
# throat: dark wet red flesh with folds instead of black
t=((xx-Z(372,0)[0])/(62/4))**2+((yy-Z(0,530)[1])/(235/4))**2; l=a.max(2).astype(np.float32); dark=np.clip((58-l)/24,0,1)*np.clip((1.05-t)/.15,0,1)
fold=.5+.5*np.sin((yy-Z(0,530)[1])*.62+2.2*np.abs(xx-Z(372,0)[0])*.35+N2*.8); r=np.sqrt(np.clip(t,0,1)); base=(np.array([22,16,62.])[None,None]*(1-r[...,None])+np.array([32,24,104.])[None,None]*r[...,None])*(.88+.24*fold[...,None])
a=(a*(1-dark[...,None])+base*dark[...,None]).clip(0,255).astype(np.uint8)
# chest: nothing black or see-through between the ribs, but dark burnt flesh
l=a.max(2).astype(np.float32); box=np.clip((1-np.maximum(np.abs(xx-492)/84,np.abs(yy-375)/112))/.12,0,1)
d=cv2.GaussianBlur(np.clip((34-l)/20,0,1),(0,0),.8)*box*.6; c=np.array([34,31,50.])*(1+.18*N1[...,None]+.16*N2[...,None]); a=(a*(1-d[...,None]*.8)+c*d[...,None]*.8).clip(0,255).astype(np.uint8)
flat=cv2.blur(np.ptp(a,axis=2).astype(np.float32),(3,3))<14; see=((a.min(2)>135)&(np.abs(xx-532)<14)&(np.abs(yy-404)<9)).astype(np.uint8)
see=cv2.dilate(see,np.ones((3,3))); a=np.where(see[...,None]>0,(np.array([36,30,66.])*(1+.2*N1[...,None])).clip(0,255).astype(np.uint8),a)
# loose tendril over its left collarbone, and the drip in the air: gone
tm=np.zeros((H,W),np.uint8); pts=np.array([[562,252],[556,268],[543,290],[538,312],[539,340],[543,372]]); cv2.polylines(tm,[pts],False,255,11); tm[(yy<262)]=0
a=cv2.inpaint(a,tm,5,cv2.INPAINT_TELEA)
top=((np.abs(xx-560)<9)&(yy>245)&(yy<272)&(a.max(2)<150)); a[top]=a[250,600]
drip=(np.abs(xx-257)<9)&(yy>526)&(yy<558); a[drip]=a[600,250]
cv2.imwrite('r1.png',a)
h=cv2.resize(a[30:250,400:590],None,fx=4,fy=4,interpolation=cv2.INTER_CUBIC);t=cv2.resize(a[235:645,340:640],(644,880),interpolation=cv2.INTER_CUBIC);cv2.imwrite('z.png',np.hstack([h,t]))
