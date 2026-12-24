import cv2, numpy as np
a=cv2.imread('p1.png').astype(np.float32); H,W=a.shape[:2]; rng=np.random.default_rng(5); yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
def nz(s,sy=None):
    n=cv2.GaussianBlur(rng.normal(size=(H,W)).astype(np.float32),(0,0),s,sigmaY=sy or s); return n/n.std()
ss=lambda x,p,q:(lambda t:t*t*(3-2*t))(np.clip((x-p)/(q-p),0,1))
soft=lambda m,s=1.2:cv2.GaussianBlur(m.astype(np.float32),(0,0),s)[...,None]
L=a.max(2); lab=cv2.cvtColor((a/255).astype(np.float32),cv2.COLOR_BGR2LAB); A,B,l=lab[...,1],lab[...,2],lab[...,0]
box=lambda x0,x1,y0,y1:(xx>x0)&(xx<x1)&(yy>y0)&(yy<y1)
bg0=cv2.GaussianBlur(a,(0,0),2)
# dead grey skin, bruised in the hollows
skin=(box(352,492,400,595)|box(118,217,535,680)|box(643,732,528,672)|box(268,342,1165,1226)|box(508,582,1165,1228)|box(365,475,180,372))&(l>22)&(A<34)&(A>3)&~((B>24)&(l>60))
m=soft(skin)*.72; g=a.mean(2,keepdims=True); t=np.dstack([g*.80,g*.83,g*.86])*(1+.07*nz(3)[...,None]+.10*nz(11)[...,None])-6
a=a*(1-m)+t*m
# robe: grave dirt, faded worn patches, old blood run down from collar and chest
robe=((l<30)&(np.abs(A)<9)&(yy>370)&(xx>150)&(xx<690)); R=soft(cv2.morphologyEx(robe.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,5))),1)
streak=nz(2.2,34); blot=nz(26); fine=nz(1.3); dirt=np.clip(.35+.42*blot+.28*streak,0,1)[...,None]
a=a*(1-R*.0)+R*(dirt*np.array([17,19,22.])+3.2*fine[...,None]*(.4+dirt))
low=ss(yy,880,1190)[...,None]; a+=R*low*np.array([19,23,27.])*np.clip(.5+.5*nz(16,40)[...,None],0,1.4)
bl=np.clip(nz(5,60)*.6+nz(30)*.5-.35,0,1)*np.exp(-((xx-420)/125)**2)*(1-.75*ss(yy,640,1150)); a+=R*bl[...,None]*(np.array([12,8,48.])-a*.35)
# rips: long gashes in the cloth, dried red lining inside
for x,y,h,b in ((330,760,190,-.05),(540,820,230,.07),(505,690,120,.04),(300,980,170,-.04),(255,640,150,-.25),(590,650,170,.22),(520,1010,150,.05),(350,1050,110,0)):
    v=(yy-y)/h; c=x+b*(yy-y)+2.5*np.sin(yy*.031+x)+1.2*np.sin(yy*.17); on=ss(1-(2*v)**2,0,.12)[...,None]; w=(4.2+1.6*np.sin(yy*.11+x))*np.sqrt(np.clip(1-(2*v)**2,0,1)); d=np.abs(xx-c); inn=ss(w-d,-.5,1.5)[...,None]*R; edge=(ss(w+2-d,-.5,1.5)[...,None]*R-inn).clip(0)*on; inn=inn*on
    a=a*(1-inn*.85)+np.array([20,14,44.])*inn*.85; a+=edge*np.array([26,30,42.])
# the maw goes down into dark wet flesh, never black
d=np.hypot((xx-419)/46,(yy-257)/52); dk=np.clip((62-a.max(2))/30,0,1)*np.clip((1.02-d)/.15,0,1); th=np.arctan2(yy-262,xx-420); fl=(np.array([15,11,36.])+np.array([12,9,50.])*np.clip(d,0,1)[...,None])*(1+.12*np.sin(th*11+nz(4)*.7)[...,None]+.08*fine[...,None]); a=a*(1-dk[...,None])+fl*dk[...,None]
# halo: old stained bone, and a piece broken out of the ring
ring=np.hypot(xx-420,(yy-228)); hal=(yy<362)&(l>28)&(B>7)&(ring>100); hm=soft(hal,.8); stain=np.clip(.55+.35*nz(9)+.2*nz(2.5),.0,1)[...,None]; a=a*(1-hm)+hm*(a*(.66+.30*stain)-np.array([8,3,0])*(1-stain))
ang=np.degrees(np.arctan2(228-yy,xx-420)); jag=2.0*np.sin(ring*.9); cut=(ring>100)&(ring<142)&(ang>48.5+jag)&(ang<60.5-jag)&(yy<220)
cut=cv2.dilate(cut.astype(np.uint8),np.ones((3,3)))>0; clean=cv2.imread('d1.png'); bgc=np.stack([np.full((H,W),c) for c in np.median(a[60:90,560:700].reshape(-1,3),0)],-1); a=a*(1-soft(cut,.7))+bgc*soft(cut,.7)
a=a.clip(0,255).astype(np.uint8); cv2.imwrite('r1.png',a)
