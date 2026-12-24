import cv2, numpy as np
s=832/512; H,W=1248,832; rng=np.random.default_rng(3)
im=cv2.resize(cv2.imread('d1.png'),(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)
# lift the black cloth a little so its folds read
l=im.mean(2,keepdims=True); im=np.where(l<70,im*1.15+12*(1-l/70),im)
c=im.clip(0,255).astype(np.uint8)
S=4; big=cv2.resize(c,(W*S,H*S),interpolation=cv2.INTER_LINEAR)
P=lambda x,y:(int(x*s*S),int(y*s*S))
def bone(p,q,r,col):
    p=np.array(p,float);q=np.array(q,float);d=(q-p)/np.linalg.norm(q-p);n=np.array([-d[1],d[0]])
    dk=tuple(int(v*.45) for v in col); hi=tuple(min(255,int(v*1.15)) for v in col)
    for k,cc in ((1.25,dk),(1,col)):
        poly=[p+n*r*.95*k,p+(q-p)*.3+n*r*.6*k,p+(q-p)*.7+n*r*.55*k,q+n*r*.9*k,q-n*r*.9*k,p+(q-p)*.7-n*r*.55*k,p+(q-p)*.3-n*r*.6*k,p-n*r*.95*k]
        cv2.fillPoly(big,[np.array([P(*v) for v in poly])],cc,cv2.LINE_AA)
        for e in (p,q):
            for sg in (-1,1): cv2.circle(big,P(*(e+n*r*.45*sg)),int(r*.75*k*s*S),cc,-1,cv2.LINE_AA)
    cv2.line(big,P(*(p+(q-p)*.15-n*r*.2)),P(*(p+(q-p)*.85-n*r*.2)),hi,max(1,int(r*.35*s*S)),cv2.LINE_AA)
# the ring: knuckle bones end to end over the plain hoop, broken open at the upper right
cx,cy,R=257.5,132,70
N=22
for i in range(N):
    a0=2*np.pi*i/N-np.pi/2; a1=a0+2*np.pi/N*.93
    if i in (3,): continue
    y=cy+R*np.sin((a0+a1)/2); x=cx+R*np.cos((a0+a1)/2)
    if y>186 : continue
    rr=R+rng.uniform(-1.5,1.5); g=rng.uniform(.78,1.0); col=(int(118*g),int(168*g),int(196*g))
    bone((cx+rr*np.cos(a0),cy+rr*np.sin(a0)),(cx+rr*np.cos(a1),cy+rr*np.sin(a1)),4.4,col)
c=cv2.resize(big,(W,H),interpolation=cv2.INTER_AREA)
# grey through the break
bgc=c[int(30*s),int(200*s)].tolist()
# head: a wide crater instead of a face
big=cv2.resize(c,(W*S,H*S),interpolation=cv2.INTER_LINEAR); hx,hy=258,158; A,B=35,44
yy,xx=np.mgrid[int((hy-B-6)*s*S):int((hy+B+6)*s*S),int((hx-A-6)*s*S):int((hx+A+6)*s*S)].astype(np.float32)
u=(xx/(s*S)-hx)/A; v=(yy/(s*S)-hy)/B; r=np.hypot(u,v); th=np.arctan2(v,u)
nz=cv2.GaussianBlur(rng.normal(size=r.shape).astype(np.float32),(0,0),9); nz/=nz.std(); n2=cv2.GaussianBlur(rng.normal(size=r.shape).astype(np.float32),(0,0),3); n2/=n2.std()
wob=r+.025*np.sin(th*7+1)+.02*np.sin(th*13)+.012*nz
flesh=np.zeros(r.shape+(3,),np.float32)
skin=np.array([52,50,70.])*(1+.16*nz[...,None]+.1*n2[...,None])              # charred skull skin around
rim=np.array([44,40,128.])*(1+.18*nz[...,None]+.12*n2[...,None])              # raw lip
t=np.clip(wob/.72,0,1)[...,None]; bowl=(np.array([22,18,58.])*(1-t)+np.array([34,28,112.])*t)*(1+.14*nz[...,None]+.1*n2[...,None])
bowl*= (1+.18*np.sin(th*16+nz*.6)[...,None]*t)
k=np.clip((wob-.72)/.05,0,1)[...,None]; k2=np.clip((wob-.90)/.05,0,1)[...,None]; flesh=(bowl*(1-k)+rim*k)*(1-k2)+skin*k2
al=np.clip((1-wob)*18,0,1)[...,None]; y0,x0=int(yy[0,0]),int(xx[0,0]); reg=big[y0:y0+r.shape[0],x0:x0+r.shape[1]]; reg[:]=(reg*(1-al)+flesh*al).clip(0,255).astype(np.uint8)
for ring,(r0,L,N,q) in enumerate(((.80,.27,24,.085),(.60,.17,18,.06))):
    for i in range(N):
        a=2*np.pi*(i+.5*ring)/N+rng.uniform(-.04,.04); LL=L*rng.uniform(.75,1.15); g=rng.uniform(.75,1.0)*(1 if ring==0 else .72)
        f=lambda rr,aa:P(hx+A*rr*np.cos(aa),hy+B*rr*np.sin(aa)); w=q*1.35
        for m,col in ((1.25,(20,18,52)),(1,(int(120*g),int(176*g),int(200*g)))):
            cv2.fillPoly(big,[np.array([f(r0+.03,a-w*m),f(r0+.05,a),f(r0+.03,a+w*m),f(r0-LL*.6,a+w*.62*m),f(r0-LL*(1+.06*(m-1)),a),f(r0-LL*.6,a-w*.62*m)])],col,cv2.LINE_AA)
cv2.imwrite('sketch.png',cv2.GaussianBlur(cv2.resize(big,(W,H),interpolation=cv2.INTER_AREA),(0,0),.8))
