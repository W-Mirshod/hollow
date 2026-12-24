# how open every outer vertex lies (long rays: sky; short rays: crevices), for paint.py
import numpy as np, trimesh, time
from trimesh.ray.ray_pyembree import RayMeshIntersector
d=np.load('w/g1.npz'); P,F=d['P'].astype(float),d['F']; R=RayMeshIntersector(trimesh.Trimesh(P,F,process=False)); u=np.unique(F)
q=P[F]; fn=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); N=np.zeros_like(P); [np.add.at(N,F[:,i],fn) for i in range(3)]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12; p,n=P[u],N[u]
rng=np.random.default_rng(2); sky=np.zeros(len(u)); crev=np.zeros(len(u)); up=np.zeros(len(u)); K=128
for i in range(K):
    v=rng.normal(size=(len(u),3)); v/=np.linalg.norm(v,axis=1,keepdims=True); v=n+v*.999; v/=np.linalg.norm(v,axis=1,keepdims=True)
    o=p+n*4e-4; loc,ri,_=R.intersects_location(o,v,multiple_hits=False); t=np.full(len(u),9.); t[ri]=np.linalg.norm(loc-o[ri],axis=1); sky+=t>1; crev+=np.clip(t/.022,0,1); up+=(t>1)*(v[:,2]>.35)
np.savez('w/ao.npz',p=p,n=n,sky=sky/K,crev=crev/K,up=up/K); print(np.percentile(sky/K,[5,25,50,75,95]),np.percentile(crev/K,[5,25,50,75,95]))
