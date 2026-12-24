# which triangle every texel of the full model's texture belongs to, and where in it -> w/tex.npz (rows top down)
import numpy as np, cv2
d=np.load('w/full.npz'); g=np.load('w/g1.npz'); a=np.load('w/ao.npz'); P,F,U=d['P'].astype(np.float32),d['F'],d['U']; T=4096; see=np.zeros(len(F),bool); see[g['src']]=True
I=np.full((T,T),-1,np.int32); uv=np.stack([U[...,0]*T-.5,(1-U[...,1])*T-.5],-1); q=np.round(uv*256).astype(np.int32)
for v in (False,True):
    for f in np.where(see==v)[0]: cv2.fillConvexPoly(I,q[f],int(f),lineType=8,shift=8)
ys,xs=np.where(I>=0); f=I[ys,xs]; m=see[f]; ys,xs,f=ys[m],xs[m],f[m]; t=uv[f]; X=np.stack([xs,ys],1).astype(np.float32)
A,B,C=t[:,0],t[:,1],t[:,2]; den=(B[:,0]-A[:,0])*(C[:,1]-A[:,1])-(C[:,0]-A[:,0])*(B[:,1]-A[:,1]); den=np.where(np.abs(den)<1e-9,1e-9,den); u=((X[:,0]-A[:,0])*(C[:,1]-A[:,1])-(C[:,0]-A[:,0])*(X[:,1]-A[:,1]))/den; v=((B[:,0]-A[:,0])*(X[:,1]-A[:,1])-(X[:,0]-A[:,0])*(B[:,1]-A[:,1]))/den; b=np.stack([1-u-v,u,v],1).clip(-.2,1.2); b/=b.sum(1,keepdims=True)
N=len(P); full=lambda k,w: (lambda z:(z.__setitem__(np.unique(g['F']),a[k]),z)[1])(np.zeros((N,)+a[k].shape[1:],np.float32))
ip=lambda V: (V[F[f]]*(b[...,None] if V.ndim>1 else b)).sum(1)
nn=ip(full('n',0)); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
np.savez('w/tex.npz',ys=ys.astype(np.int16),xs=xs.astype(np.int16),p=ip(P),n=nn,sky=ip(full('sky',0)),crev=ip(full('crev',0)),up=ip(full('up',0))); print('outer texels',len(ys)); pm=np.load('fix/POSITION.npy',mmap_mode='r')[ys[::999],xs[::999],:3]; print(np.percentile(np.abs(pm-ip(P)[::999]).max(1),[50,95,99]))
