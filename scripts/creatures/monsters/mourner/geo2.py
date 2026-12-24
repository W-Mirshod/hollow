# side heads: the generator gave each of them two noses, one for the front view and one for the back view. The front half
# (which the picture shows) stays; the back half is cut out and replaced by a mirrored copy of the front half, with the
# same texture, so that each is one whole weeping face from the side and from behind. The copy's rim is pulled onto the
# rim of the cut, so nothing shows of the seam but a change of colour, which paint.py covers.
import numpy as np, cv2, json
from gmap import raster
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix,diags
from scipy.sparse.csgraph import connected_components
d=np.load('w/g1.npz'); P,F,U,vis,src=d['P'].copy(),d['F'],d['U'],d['vis'],d['src']
ss=lambda x,a,b:(lambda k:k*k*(3-2*k))(np.clip((x-a)/(b-a),0,1))
#         front edge, front nose, where it goes, back edge, cut x, cut z
SIDE={1:(-.026,-.006,-.001,.026,.058,.2150),-1:(-.033,-.0075,-.0065,.021,.055,.2145)}
def cut(S,ax,val):
    """S: list of arrays, first is triangles x 3 x 5 (x y z u v), then per-face data -> (below, above)"""
    T=S[0]; s=T[:,:,ax]-val; s=np.where(np.abs(s)<1e-9,0,s); lo=(s<=0).all(1); hi=(s>=0).all(1)&~lo; x=np.where(~lo&~hi)[0]; A,B,ia,ib=[],[],[],[]
    for i in x:
        t,q=T[i],s[i]; po,ne=[],[]
        for k in range(3):
            a,b=t[k],t[(k+1)%3]; u,w=q[k],q[(k+1)%3]
            if u>=0: po.append(a)
            if u<=0: ne.append(a)
            if u*w<0: c=a+(b-a)*u/(u-w); c[ax]=val; po.append(c); ne.append(c)
        for L,o,io in ((ne,A,ia),(po,B,ib)):
            for k in range(1,len(L)-1): o.append(np.stack([L[0],L[k],L[k+1]])); io.append(i)
    f=lambda m,o,io: [np.concatenate([T[m]]+([np.array(o)] if o else []))]+[np.concatenate([y[m],y[np.array(io,int)]]) for y in S[1:]]
    return f(lo,A,ia),f(hi,B,ib)
join=lambda *L:[np.concatenate(x) for x in zip(*L)]
for s,(ye,yn,yc,yb,xs,zb) in SIDE.items():
    X=s*P[:,0]; w=(X<.118)*ss(X,.050,.066)*ss(P[:,2],.2085,.216)*(1-ss(P[:,2],.316,.326))*(P[:,1]>-.05)*(P[:,1]<.045); y=P[:,1]; P[:,1]=y+w*(np.interp(y,[-1,ye,yn,yb,1],[-1,ye,yc,yb,1])-y)
S=[np.concatenate([P[F],U],2),vis,src,np.zeros(len(F))]
for s,(ye,yn,yc,yb,xs,zb) in SIDE.items():
    S[0][:,:,0]*=s; c=S[0].mean(1); near=(S[0][:,:,0]>xs-.03).all(1)&(c[:,0]<.118)&(c[:,1]<.045)&(c[:,1]>-.05)&(c[:,2]>.19)&(c[:,2]<.335); rest=[x[~near] for x in S]; N=[x[near] for x in S]
    a,b=cut(N,0,xs); c0,b=cut(b,2,zb); front,b=cut(b,1,yc); keep=join(a,c0,front)
    ok=front[0][:,:,1].min(1)>ye-.0035; m=[x[ok].copy() for x in front]; T=m[0]; T[:,:,1]=yc+(yc-T[:,:,1])*(yb-yc)/(yc-ye); T[:]=T[:,::-1]; m[3][:]=1
    # rim of the hole: points of the cut on the planes x = xs and z = zb, behind the middle of the face
    q=join(a,c0)[0].reshape(-1,5)[:,:3]; e1=q[(np.abs(q[:,0]-xs)<1e-9)&(q[:,1]>yc-.001)&(q[:,2]>zb-1e-6)]; e2=q[(np.abs(q[:,2]-zb)<1e-9)&(q[:,1]>yc-.001)&(q[:,0]>xs-1e-6)]; rim=np.concatenate([e1,e2]); print(s,'rim',len(e1),len(e2),'dropped',len(b[0]),'mirrored',len(T))
    v=T.reshape(-1,5); xyz=v[:,:3]; to=rim[cKDTree(rim).query(xyz)[1]]
    k=np.maximum(1-ss(xyz[:,0]-xs,0,.012),1-ss(xyz[:,2]-zb,0,.006)); k*=ss(xyz[:,1],yc,yc+.004); dv=(to-xyz); dv*=np.minimum(1,.012/(np.linalg.norm(dv,axis=1)+1e-9))[:,None]; xyz+=dv*k[:,None]; v[:,:3]=xyz
    S=join(rest,keep,m); S[0][:,:,0]*=s
T=S[0]; _,first,F=np.unique(np.round(T[:,:,:3].reshape(-1,3)/1.5e-5).astype(np.int64),axis=0,return_index=True,return_inverse=True); P=T[:,:,:3].reshape(-1,3)[first]; F=F.reshape(-1,3); U,vis,src,mir=T[:,:,3:],S[1],S[2],S[3]
g=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]); F,U,vis,src,mir=F[g],U[g],vis[g],src[g],mir[g]
E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0); n=len(P); A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(n,n)); A=(A+A.T).tocsr(); L=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
for s,(ye,yn,yc,yb,xs,zb) in SIDE.items():   # no crease down the middle
    w=(1-ss(np.abs(P[:,1]-yc),.001,.0035))*(s*P[:,0]>.060)*(s*P[:,0]<.118)*(P[:,2]>.2145)*(P[:,2]<.33)
    for _ in range(4): P=P+(w*.5)[:,None]*(L@P-P)
k,l=connected_components(A,directed=False); ct=np.bincount(l); small=ct[l]<200; g=~small[F].any(1); print('components',k,'loose faces dropped',(~g).sum()); F,U,src,vis,mir=F[g],U[g],src[g],vis[g],mir[g]
np.savez('w/g2.npz',P=P,F=F,U=U,vis=vis,src=src,mir=mir)
