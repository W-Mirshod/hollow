import numpy as np, trimesh, time
from trimesh.ray.ray_pyembree import RayMeshIntersector
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
d=np.load('w/full.npz'); r=np.load('w/raw.npz'); print('same',(d['F']==r['F']).all(),np.abs(d['P']-r['P']).max())
P,F,U,E=d['P'].astype(float),d['F'],d['U'],d['E']; rc=r['col']; n=len(P)
red=(rc[:,0]>.12)&(rc[:,1]<.45*rc[:,0])
# the slab: the red block between the shins
Q=P[F]; box=lambda a,b: ((Q>np.array(a))&(Q<np.array(b))).all((1,2))
# grow over red faces from the block's own bottom corner
seed=red&box((.005,-.1,-.345),(.04,.0,-.27)); ok=red&(box((.005,-.1,-.345),(.0385,.004,-.2135)))
import collections
e=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1); fi=np.tile(np.arange(len(F)),3); o=np.lexsort((e[:,1],e[:,0])); e,fi=e[o],fi[o]; s=(e[1:]==e[:-1]).all(1); A,B=fi[:-1][s],fi[1:][s]; adj=(A,B)
g=ok[A]&ok[B]; k,l=connected_components(coo_matrix((np.ones(g.sum()),(A[g],B[g])),(len(F),len(F))),directed=False); L=set(l[seed]); slab=np.isin(l,list(L))&ok; print('slab faces',slab.sum(),Q[slab].reshape(-1,3).min(0).round(3),Q[slab].reshape(-1,3).max(0).round(3))
keep=~slab
t0=time.time(); M=trimesh.Trimesh(P,F[keep],process=False); R=RayMeshIntersector(M); idx=np.where(keep)[0]; C=Q[idx].mean(1); N=np.cross(Q[idx][:,1]-Q[idx][:,0],Q[idx][:,2]-Q[idx][:,0]); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
rng=np.random.default_rng(1); K=96; D=rng.normal(size=(K,3)); D/=np.linalg.norm(D,axis=1,keepdims=True); hit=np.zeros(len(idx)); tot=np.zeros(len(idx))
for v in D:
    dr=np.where((N@v)[:,None]>0,v,-v); u=R.intersects_any(C+N*2e-4,dr); c=np.abs(N@v); g=c>.05; hit+=(~u)*g; tot+=g
vis=hit/tot; print('visible share',(vis>0).mean(),'secs',time.time()-t0)
see=np.zeros(len(F),bool); see[idx]=vis>.03
for _ in range(3): q=see.copy(); q[A]|=see[B]; q[B]|=see[A]; see=q&keep
print('kept faces',see.sum(),'of',len(F)); V=np.zeros(len(F)); V[idx]=vis; np.savez('w/g1.npz',P=P,F=F[see],U=U[see],vis=V[see],src=np.where(see)[0])
