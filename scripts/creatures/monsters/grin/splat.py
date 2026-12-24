# python3 splat.py fxdir texture.png out.jpg : the head's texture seen unlit from six sides (a quick check without a render)
import numpy as np, cv2, sys
P=np.load(sys.argv[1]+'/POSITION.npy',mmap_mode='r'); B=cv2.imread(sys.argv[2])
s=np.asarray(P[...,2]); ys,xs=np.where((s>.28)&(np.abs(np.asarray(P[...,0]))+np.abs(s)>1e-6)); p=np.asarray(P[ys,xs,:3]).astype(float); p[:,1]-=.198
out=[]
for az in (0,50,90,-50,-90,180):
    a=np.radians(az); x=p[:,0]*np.cos(a)+p[:,1]*np.sin(a); d=-p[:,0]*np.sin(a)+p[:,1]*np.cos(a)
    N=520; u=((x/.13+1)*N/2).astype(int); v=((.51-p[:,2])/.23*N*.9).astype(int); k=(u>=0)&(u<N)&(v>=0)&(v<N)
    o=np.argsort(-d[k]); g=np.zeros((N,N,3),np.uint8); g[v[k][o],u[k][o]]=B[ys[k][o],xs[k][o]]; out.append(cv2.medianBlur(g,3))
cv2.imwrite(sys.argv[3],np.vstack([np.hstack(out[:3]),np.hstack(out[3:])]))
