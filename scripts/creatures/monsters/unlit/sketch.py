import cv2, numpy as np
s=832/512; H,W=1248,960; ox=(W-832)//2
im=cv2.resize(cv2.imread('d1c.png',-1),None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
im=cv2.copyMakeBorder(im,0,0,ox,ox,cv2.BORDER_CONSTANT)
g=cv2.cvtColor(im[...,:3],cv2.COLOR_BGR2GRAY).astype(np.float32); body=np.dstack([g*.72+10,g*.72+9,g*.76+11]).clip(0,255).astype(np.uint8); a=im[...,3]
canvas=np.full((H,W,3),(196,198,200),np.uint8)
def paste(c,src,al): al=al[...,None].astype(np.float32)/255; return (c*(1-al)+src*al).astype(np.uint8)
X=lambda p: np.array(p,float)*s+[ox,0]
P=X([[185,180],[215,190],[205,240],[190,300],[165,400],[170,500],[110,505],[110,400],[150,290]]); m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[P.astype(int)],1)
mir=np.float32([[-1,0,2*(264*s+ox)],[0,1,0]])
def arm(c,ang,k,to):
    sh=X([200,195]); R=cv2.getRotationMatrix2D(tuple(sh),ang,k); R[:,2]+=X(to)-sh
    b2=cv2.warpAffine(body,R,(W,H),flags=cv2.INTER_AREA); a2=cv2.warpAffine(a*m,R,(W,H))
    c=paste(c,b2,a2); return paste(c,cv2.warpAffine(b2,mir,(W,H)),cv2.warpAffine(a2,mir,(W,H)))
canvas=arm(canvas,-14,.70,[219,262]); 
# body without its arms and head
am=np.zeros((H,W),np.uint8); cv2.fillPoly(am,[X([[188,235],[205,240],[192,300],[170,400],[180,505],[100,505],[100,400],[140,290]]).astype(int)],1); am|=cv2.warpAffine(am,mir,(W,H))
hm=(1-am); hm[:int(143*s)]=0
canvas=arm(canvas,-21,1.0,[200,195]); canvas=paste(canvas,body,a*hm)
cx=int(264*s)+ox; t,b=int(22*s),int(152*s); cy=(t+b)//2
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); v=(yy-cy)/((b-t)/2); hw=(29*s)*(1-.2*v); d=((xx-cx)/hw)**2+v**2
sh=np.sqrt(np.clip(1-d,0,1)); rng=np.random.default_rng(1); n=cv2.GaussianBlur(rng.normal(size=(H,W)).astype(np.float32),(0,0),4); n/=n.std()
hd=((30+66*sh)*(1+.10*n))[...,None]*np.array([1,.98,1.04]); canvas=paste(canvas,hd.clip(0,255).astype(np.uint8),np.clip((1-d)*12,0,1)*255)
mw=(11.5*s)*np.sqrt(np.clip(1-(v/.88)**2,0,1)); r=np.abs(xx-cx)
lip=(r<mw+2.4*s)&(mw>0); canvas[lip]=(36,30,58); canvas[(r<mw)]=(34,22,96); canvas[r<mw*.45]=(24,14,58)
N=26
for i in range(N):
    ph=-np.pi/2+np.pi*(i+.5)/N; y=cy+np.sin(ph)*(b-t)/2*.86
    w=float(mw[int(y),cx]); L=4.6*s*(.8+.25*np.sin(i*2.1)); q=2.0*s
    for sd in (-1,1):
        x=cx+sd*w; pts=np.array([[x+sd,y-q],[x+sd,y+q],[x-sd*L,y+q*.7],[x-sd*L,y-q*.7]]).astype(int); cv2.fillConvexPoly(canvas,pts,(196,216,226),cv2.LINE_AA)
cv2.imwrite('sketch.png',cv2.GaussianBlur(canvas,(0,0),.9))
