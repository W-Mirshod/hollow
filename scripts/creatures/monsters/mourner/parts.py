# body.npz + a real mouth, wet eyes, torn sinews, dark flesh behind the holes in the wings -> low.npz
# part: 0 stone, 1 lips and mouth lining, 2 teeth, 3 tongue, 4 gums, 5 eyes, 6 sinews, 7 flesh in the wings, 8 torn cheek
# jaw: how far each vertex follows the jaw bone (-1: weights.py decides); own: 1 if it belongs to the head whatever it lies on
import numpy as np, json
from cutmouth import clip, weld, px, sd, O as OUT
rng=np.random.default_rng(3); d=np.load('w/body.npz'); P,F=d['P'].astype(float),d['F']; XC,ZC=.0069,.2300
HY,HZ,SL=-.0385,.2440,.212      # hinge of the jaw, and how the crack runs from there to the corner of the mouth
crack=lambda p:(p[...,2]-HZ)-SL*(p[...,1]-HY)
# ---- the crack through the cheeks, along which the jaw tears off
T=P[F]; c=T.mean(1); near=(T[:,:,1]<HY-.003).any(1)&(T[:,:,1]<HY+.004).all(1)&(np.abs(T[:,:,0]-XC)<.0285).all(1)&(np.abs(c[:,2]-HZ)<.03)
# only what hangs together with the corners of the mouth: hair in front of the cheek stays whole
idx=np.where(near)[0]; e={}; 
for j in idx:
    for a,b in ((0,1),(1,2),(2,0)): e.setdefault(tuple(sorted((F[j,a],F[j,b]))),[]).append(j)
from collections import deque
seed=[j for j in idx if abs(abs(c[j,0]-XC)-.017)<.005 and c[j,1]<-.066]; got=set(seed); q=deque(seed); nb={}
for f in e.values():
    for a in f:
        for b in f:
            if a!=b: nb.setdefault(a,[]).append(b)
while q:
    j=q.popleft()
    for k in nb.get(j,[]):
        if k not in got: got.add(k); q.append(k)
sel=np.zeros(len(F),bool); sel[list(got)]=True; s=crack(T[sel]); s[np.abs(s)<.0004]=0; up=clip(T[sel],s); lo=clip(T[sel],-s)
# cut only as far back as HY-.004: behind that the two halves stay one
END=HY-.0035; n_cut=len(up)+len(lo); Tu=np.concatenate([T[~sel],up]); 
Pu,Fu=weld(np.concatenate([Tu,lo])); lowf=np.zeros(len(Fu),bool)
def ofs(p,f): return p[f].mean(1)
q0=ofs(Pu,Fu); 
# which faces lie on the jaw's side of the crack, and touch it
on=np.abs(crack(Pu))<1e-7; on&=(np.abs(Pu[:,0]-XC)<.033)&(Pu[:,1]<END)&(Pu[:,1]>-.095); low=on[Fu].any(1)&(crack(q0)<0)&(np.abs(q0[:,0]-XC)<.034)&(q0[:,1]<-.03)
eg=np.sort(np.concatenate([Fu[:,[0,1]],Fu[:,[1,2]],Fu[:,[2,0]]]),1); eu,ect=np.unique(eg,axis=0,return_counts=True); line=eu[on[eu].all(1)&(ect==2)]
twin=np.full(len(Pu),-1); vs=np.unique(line); P2=list(Pu); 
for v in vs: twin[v]=len(P2); P2.append(Pu[v].copy())
Pn=np.array(P2); F2=Fu.copy(); t=twin[F2]; m=low[:,None]&(t>=0); F2[m]=t[m]
mid={}
for v in vs: p=Pu[v].copy(); p[1]+=.0022; p[0]+=(XC-p[0])*.10; mid[v]=len(P2); P2.append(p)
band=[]
for a,b in line:
    f=next(f for f in Fu[~low] if a in f and b in f); i=[list(f).index(a),list(f).index(b)]; a_,b_=(a,b) if (i[0]+1)%3==i[1] else (b,a)     # order as in the upper face
    band+=[(b_,a_,mid[a_]),(b_,mid[a_],mid[b_]),(mid[b_],mid[a_],twin[a_]),(mid[b_],twin[a_],twin[b_])]
P=np.array(P2); F=np.concatenate([F2,np.array(band,int)]); part=np.r_[np.zeros(len(F2),int),np.full(len(band),8)]; print('crack: edges',len(line),'verts',len(vs))
jaw=np.full(len(P),-1.); jaw[vs]=0; jaw[twin[vs]]=1; jaw[[mid[v] for v in vs]]=.5
P[twin[vs],2]-=.0005
# ---- the rim of the mouth, in order, starting at the top
def loop(P,F):
    d={}
    for f in F:
        for a,b in ((0,1),(1,2),(2,0)): d[(f[a],f[b])]=1
    nx={a:b for (a,b) in d if (b,a) not in d}; g=[v for v in nx if abs(P[v,0]-XC)<.022 and P[v,1]<-.058 and .2<P[v,2]<.258]; s=max(g,key=lambda v:P[v,2]); o=[s]
    while nx[o[-1]]!=s: o.append(nx[o[-1]]); assert len(o)<400
    return o
def split_rim(P,F,part,jaw):
    # the rim as round as the picture's: long edges get a new point on the outline
    L=loop(P,F); P=list(P); F=[tuple(f) for f in F]; part=list(part); jaw=list(jaw)
    for a,b in zip(L,L[1:]+L[:1]):
        if np.linalg.norm(P[a]-P[b])<.0032 or part[next(i for i,f in enumerate(F) if a in f and b in f)]!=0: continue
        m=(P[a]+P[b])/2; q=px(m[None])[0]; e=np.roll(OUT,-1,0)-OUT; t=np.clip(((q-OUT)*e).sum(1)/(e*e).sum(1),0,1); n=OUT+t[:,None]*e; n=n[np.linalg.norm(n-q,axis=1).argmin()]; dd=m[1]+1.8660254; m=np.array([(n[0]-1023.5)*dd/3821.7,m[1],(1023.5-n[1])*dd/3821.7])
        i=next(i for i,f in enumerate(F) if a in f and b in f); f=F[i]; k=next(k for k in range(3) if {f[k],f[(k+1)%3]}=={a,b}); x,y,z=f[k],f[(k+1)%3],f[(k+2)%3]; j=len(P); P.append(m); jaw.append(jaw[a] if jaw[a]==jaw[b] else -1.); F[i]=(x,j,z); F.append((j,y,z)); part.append(part[i])
    return np.array(P),np.array(F),np.array(part),np.array(jaw)
P,F,part,jaw=split_rim(P,F,part,jaw); L=loop(P,F); print('rim',len(L)); L=L[::-1]   # now with the hole on the inner side
A=np.array(L); R0=P[A]; cen=np.array([XC,0,ZC]); K=len(A)
jl=np.where(jaw[A]>=0,jaw[A],(crack(R0)<0)*1.); jaw[A]=jl
AL=[np.zeros(len(P))]; V=[P]; FF=[F]; PT=[part]; JW=[jaw]; nv=len(P)
def add(v,f,pt,j,al=0.):
    global nv
    v=np.asarray(v,float); AL.append(np.broadcast_to(np.asarray(al,float),(len(v),)).copy()); V.append(v); FF.append(np.asarray(f,int)+nv); PT.append(np.full(len(f),pt)); JW.append(np.broadcast_to(np.asarray(j,float),(len(v),)).copy()); nv+=len(v); return nv-len(v)
r=cen-R0; r[:,1]=0; r/=np.linalg.norm(r,axis=1,keepdims=True); yb=R0[:,1]
def ring(inw,back,flat=0,zlow=None):
    q=R0+r*inw; q[:,1]=yb+back; q[:,1]=q[:,1]*(1-flat)+flat*(np.median(yb)+back)
    if zlow is not None: q[:,2]=np.maximum(q[:,2],zlow)
    return q
wob=lambda s: 1+s*np.convolve(np.pad(rng.normal(size=K),1,'wrap'),[.3,.6,.3],'valid')
rings=[(ring((.0009*wob(.5))[:,None],-.0011*wob(.35)),1),(ring((.0024*wob(.3))[:,None],-.0006),1),(ring(.0036,.0020),1),(ring(.0030,.0085,.5,.2095),1),(ring(.0050,.0180,.8,.2195),1)]
prev=A; start=None; pv=None
for k,(q,pt) in enumerate(rings):
    b=nv; f=[]; 
    for i in range(K):
        j=(i+1)%K; a0,a1=(prev[i],prev[j]); c0,c1=b+i,b+j; f+=[(a0,a1,c1),(a0,c1,c0)]
    V.append(q); AL.append(np.full(K,(k+1)/6)); FF.append(np.array(f)); PT.append(np.full(len(f),pt)); dj=[1,1,1,1,.75][k]; JW.append(jl*dj+(1-dj)*.4*(jl>.5)); nv+=K; prev=np.arange(b,b+K)
b=add([[XC,-.0475,.2345]],np.zeros((0,3),int),1,.15,1.); FF.append(np.array([(prev[i],prev[(i+1)%K],b) for i in range(K)])); PT.append(np.full(K,1))
# ---- gums and teeth. Places along the arch: x from the middle; the arch bends back towards the corners
zt=np.interp; up_=jl<.5; ux=R0[up_,0]-XC; o=np.argsort(ux); UX,UZ,UY=ux[o],R0[up_][o][:,2],R0[up_][o][:,1]; lx=R0[~up_,0]-XC; o=np.argsort(lx); LX,LZ,LY=lx[o],R0[~up_][o][:,2],R0[~up_][o][:,1]
top=lambda x:(np.interp(x,UX,np.convolve(np.pad(UZ,1,'edge'),[.25,.5,.25],'valid')),np.interp(x,UX,UY)); bot=lambda x:(np.interp(x,LX,np.convolve(np.pad(LZ,1,'edge'),[.25,.5,.25],'valid')),np.interp(x,LX,LY))
def arch(x,upper):
    z,y=(top if upper else bot)(x*1.04); return np.array([XC+x,y+.0036+34*x*x if upper else y+.0040+30*x*x,z-.0043 if upper else z+.0062])
def gum(xs,upper,j):
    v=[];f=[]; s=1 if upper else -1
    for x in xs:
        p=arch(x,upper); h=.0009*np.sin(x*2600)
        v+=[p+[0,-.0012,s*.0032],p+[0,-.0017,s*.0006-h*s],p+[0,.0002,-s*.0004],p+[0,.0026,s*.0012]]
    for i in range(len(xs)-1):
        for k in range(3):
            a,b_,c_,e_=4*i+k,4*i+k+1,4*i+4+k,4*i+5+k; f+=[(a,b_,e_),(a,e_,c_)] if upper else [(a,e_,b_),(a,c_,e_)]
    add(v,f,4,j)
gum(np.linspace(-.0140,.0140,10),True,0.); gum(np.linspace(-.0110,.0110,8),False,1.)
def tooth(x,upper,h,w,th,lean=(0,0),curve=0,blunt=0,sink=.0012):
    """a four-sided tooth: root ring, a ring two thirds down, and a point (or a worn, slanting edge)"""
    p=arch(x,upper); dn=-1. if upper else 1.; tz=68*x*(1 if upper else .9); ax=np.array([1.,tz,0]); ax/=np.linalg.norm(ax); ay=np.array([-ax[1],ax[0],0]); tip=np.array([lean[0],lean[1],dn]); tip/=np.linalg.norm(tip)
    ring=lambda t,k: [p+tip*(t*h-sink)+ay*curve*t*t*h+ax*w*k*cx/2+ay*th*k*cy/2 for cx,cy in ((-1,-.55),(-.45,-1),(.45,-1),(1,-.55),(0,1))]
    v=ring(0,.92)+ring(.52,.86 if not blunt else 1.0); n=5
    if blunt: v+=[q+tip*blunt*h*rng.uniform(-.10,.10) for q in ring(1.,.66)]; f=[(10,12,11),(10,13,12),(10,14,13)]; rows=2
    else: v.append(p+tip*(h-sink)+ay*curve*h); f=[(5+i,10,5+(i+1)%5) for i in range(5)]; rows=1
    for r_ in range(rows):
        for i in range(5): a,b_=r_*5+i,r_*5+(i+1)%5; f+=[(a,a+5,b_+5),(a,b_+5,b_)]
    f=[g[::-1] for g in f] if not upper else f
    al=[0.]*5+[.55]*5+[1.]*(len(v)-10); add(v,f,2,0. if upper else 1.,al)
J=lambda s: rng.uniform(-s,s)
for x,h,w,th,cv,bl in ((-.0128,.0046,.0025,.0024,.1,0),(-.0106,.0058,.0027,.0026,.1,0),(-.0079,.0118,.0037,.0034,.16,0),(-.0047,.0052,.0031,.0022,.05,0),(-.0016,.0060,.0032,.0022,0,.9),(.0017,.0055,.0032,.0022,0,.9),(.0047,.0057,.0030,.0022,.05,0),(.0078,.0112,.0036,.0034,.16,0),(.0105,.0060,.0027,.0026,.1,0),(.0127,.0044,.0025,.0024,.1,0)): tooth(x+J(.0002),True,h*(1+J(.06)),w,th,(-x*6+J(.06),.10+J(.05)),cv,bl)
for x,h,w,th,bl in ((-.0101,.0046,.0026,.0024,0),(-.0078,.0076,.0030,.0028,0),(-.0050,.0052,.0029,.0022,1),(-.0022,.0040,.0028,.0022,1),(.0006,.0049,.0028,.0022,1),(.0034,.0034,.0028,.0022,1),(.0062,.0050,.0029,.0023,0),(.0086,.0070,.0029,.0028,0),(.0106,.0040,.0024,.0024,0)): tooth(x+J(.0002),False,h*(1+J(.08)),w,th,(x*4+J(.08),-.10+J(.06)),0,bl)
# ---- tongue: a dark lump that lies behind the lower teeth
v=[];f=[]; NX,NY=5,5
for iy,t in enumerate(np.linspace(0,1,NY)):
    y=np.median(yb)+.0088+t*.0230; wd=[.0040,.0072,.0080,.0078,.0072][iy]; zt_=[.2168,.2198,.2212,.2212,.2230][iy]
    for ix,u in enumerate(np.linspace(-1,1,NX)): v.append([XC+u*wd,y,zt_-.0030*u*u-(.0012*np.exp(-(u/.25)**2))-(.0025 if abs(u)==1 else 0)])
for iy in range(NY-1):
    for ix in range(NX-1): a=iy*NX+ix; f+=[(a,a+1,a+NX+1),(a,a+NX+1,a+NX)]
add(v,f,3,1.)
# ---- eyes: wet black balls deep in the sockets
for ex,ez,ey in ((-.0109,.2766,-.0700),(.0256,.2768,-.0690)):
    v=[[ex,ey-.0072,ez]];f=[]; n=9
    for a in (.45,1.25): v+=[[ex+.0082*np.sin(a)*np.cos(t),ey-.0072*np.cos(a),ez+.0066*np.sin(a)*np.sin(t)] for t in np.linspace(0,2*np.pi,n,endpoint=False)]
    f=[(0,1+i,1+(i+1)%n) for i in range(n)]
    for k in range(1):
        for i in range(n): a,b_=1+k*n+i,1+k*n+(i+1)%n; f+=[(a,a+n,b_+n),(a,b_+n,b_)]
    add(v,[g for g in f],5,0.)
# the sockets: from the edge of the lids back and outwards to behind the ball, so no angle shows a gap
def loops(F_):
    d=set(); 
    for f in F_:
        for a,b_ in ((0,1),(1,2),(2,0)): d.add((int(f[a]),int(f[b_])))
    nx={}
    for a,b_ in d:
        if (b_,a) not in d: nx.setdefault(b_,[]).append(a)      # already turned round: the order a face filling the hole needs
    out=[]
    while nx:
        path=[next(iter(nx))]
        while True:
            c_=path[-1]
            if c_ not in nx: break
            t=nx[c_].pop(); 
            if not nx[c_]: del nx[c_]
            if t in path: k=path.index(t); out.append(path[k:]); path=path[:k+1]
            else: path.append(t)
            if len(path)==1 and path[0] not in nx: break
    return out
Pa,Fa=np.concatenate(V),np.concatenate(FF); Pt=np.concatenate(PT); lp=loops(Fa[(Pt==0)|(Pt==1)|(Pt==8)]); eyes_=[]; fill=[]
for l in lp:
    q=Pa[l]; c_=q.mean(0); per=np.linalg.norm(q-np.roll(q,-1,0),axis=1).sum()
    e_=[k for k,(ex,ez) in enumerate(((-.0109,.2766),(.0256,.2768))) if np.hypot(c_[0]-ex,c_[2]-ez)<.006 and c_[1]<-.06]
    if e_: eyes_.append((e_[0],l)); continue
    if len(l)>2 and per<.075: fill.append((l,per))
print('open loops',len(lp),'eyes',[(k,len(l)) for k,l in eyes_],'filled',len(fill),'with',sum(len(l)-2 for l,_ in fill),'left open',[(len(l),round(float(np.linalg.norm(Pa[l]-np.roll(Pa[l],-1,0),axis=1).sum()),3),Pa[l].mean(0).round(2).tolist()) for l in lp if not any(l is g for g,_ in fill) and not any(l is g for _,g in eyes_)])
for k,l in eyes_:
    ex,ez,ey=((-.0109,.2766,-.0700),(.0256,.2768,-.0690))[k]; q=Pa[l]; c_=q.mean(0); m=len(l); r1=q+(q-c_)*[.25,0,.35]+[0,.0032,0]; t=np.arctan2(q[:,2]-c_[2],(q[:,0]-c_[0])*.8); r2=np.stack([ex+.0088*np.cos(t),np.full(m,ey-.0006),ez+.0074*np.sin(t)],1); b_=nv; i=np.arange(m); j=(i+1)%m; L_=np.array(l); f=[]
    for a in range(m): f+=[(L_[a],L_[j[a]],b_+j[a]),(L_[a],b_+j[a],b_+a),(b_+a,b_+j[a],b_+m+j[a]),(b_+a,b_+m+j[a],b_+m+a)]
    add(np.concatenate([r1,r2]),np.array(f)-b_,5,0.,1.)
for l,per in fill:
    q=Pa[l]; m=len(l); s_=min(range(m),key=lambda k:np.linalg.norm(q-q[k],axis=1).max()+(0 if JW[0][l[k]]<0 else .001) if l[k]<len(JW[0]) else 9); pt=8 if (Pt[np.isin(Fa,l).any(1)]==8).any() else 0
    f=[(l[s_],l[(s_+k)%m],l[(s_+k+1)%m]) for k in range(1,m-1)]; FF.append(np.array(f)); PT.append(np.full(len(f),pt))
# ---- sinews that hang out of the torn hem
def cord(pts,rad,seg):
    pts=np.array(pts,float); t=np.linspace(0,1,len(pts)); u=np.linspace(0,1,seg+1); from scipy.interpolate import CubicSpline; c_=CubicSpline(t,pts)(u); v=[];f=[]
    for i,p in enumerate(c_):
        tn=c_[min(i+1,seg)]-c_[max(i-1,0)]; tn/=np.linalg.norm(tn); a=np.cross(tn,[0,1,0]); a/=np.linalg.norm(a)+1e-9; b_=np.cross(tn,a); rr=rad*(1-.62*u[i]**1.5)
        for k in range(3): an=k*2.0944+i*.35; v.append(p+rr*(a*np.cos(an)+b_*np.sin(an)))
    for i in range(seg):
        for k in range(3): a=3*i+k; b_=3*i+(k+1)%3; f+=[(a,b_+3,b_),(a,a+3,b_+3)]
    add(v,f,6,-1.,np.repeat(u,3))
cord([(.012,-.066,-.205),(.009,-.066,-.245),(.016,-.063,-.290),(.007,-.060,-.330),(.015,-.058,-.362)],.0019,9)
cord([(.016,-.058,-.205),(.019,-.057,-.250),(.010,-.056,-.292),(.017,-.054,-.328),(.022,-.052,-.352)],.0016,8)
cord([(.013,-.050,-.215),(.006,-.050,-.262),(.002,-.050,-.300),(.006,-.048,-.336)],.0014,7)
# ---- dark flesh a little under the broken places of the wings
h=np.load('w/holes.npz'); C,D=h['c'],h['diff']; st=.001; import cv2
G=np.nan_to_num(h['G'],nan=-9)
ok_=cv2.erode((G>-5).astype(np.uint8),np.ones((3,3))).astype(np.float32); cc=np.where(ok_>0,np.where(D>.010,np.nan,h['G']),np.nan); v_=np.isfinite(cc).astype(np.float32); C=cv2.GaussianBlur(np.nan_to_num(cc).astype(np.float32)*v_,(0,0),9)/np.maximum(cv2.GaussianBlur(v_,(0,0),9),1e-4); inn=cv2.erode((G>-5).astype(np.uint8),np.ones((9,9)))
for x0,x1,z0,z1,sink in ((.155,.245,.258,.328,.010),(.158,.188,.214,.237,.007),(-.216,-.182,.280,.305,.009)):
    m=((D>.010)&(G>-5)).astype(np.uint8); m[:, :int((x0+.5)/st)]=0; m[:, int((x1+.5)/st):]=0; m[:int((z0-.1)/st)]=0; m[int((z1-.1)/st):]=0; m=cv2.dilate(m,np.ones((13,13))); g=.0095; xs=np.arange(x0-.01,x1+.012,g); zs=np.arange(z0-.01,z1+.012,g); id_={}; v=[]; f=[]
    def at(i,j):
        if (i,j) not in id_: x,z=xs[i],zs[j]; a,b_=int((z-.1)/st),int((x+.5)/st); id_[(i,j)]=len(v); v.append([x,C[a,b_]-sink+rng.uniform(-.0016,.0016),z])
        return id_[(i,j)]
    for i in range(len(xs)-1):
        for j in range(len(zs)-1):
            a0,a1,b0,b1=[int(q_) for q_ in ((zs[j]-.1)/st,(zs[j+1]-.1)/st,(xs[i]+.5)/st,(xs[i+1]+.5)/st)]
            if m[a0:a1+1,b0:b1+1].any() and inn[a0,b0] and inn[a1,b0] and inn[a0,b1] and inn[a1,b1]: a,b_,c_,e_=at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1); f+=[(a,c_,b_),(a,e_,c_)]
    add(v,f,7,-1.); print('flesh patch',len(f))
P=np.concatenate(V); F=np.concatenate(FF); part=np.concatenate(PT); jaw=np.concatenate(JW); al=np.concatenate(AL); assert len(al)==len(P); assert len(P)==len(jaw) and len(F)==len(part)
import collections; print('PARTS',dict(collections.Counter(part.tolist())),'ALL',len(F)); np.savez('w/low.npz',P=P,F=F,part=part,jaw=jaw,al=al)
