# opens the generator's false mouth along the outline of the lips in the picture (pixels of fix/war.png) -> w/g3m.npz
import numpy as np
from matplotlib.path import Path
OUT=np.array([(1039,484),(1048,482),(1058,486),(1064.5,496),(1069,509),(1070,522),(1069,535),(1067,548),(1064,561),(1057,572),(1049,579),(1040,581),(1030,579),(1020,572),(1013,561),(1009.5,548),(1007,535),(1006,521),(1008,507),(1012.5,495),(1020.5,486),(1030,482)],float)
def px(P): d=P[:,1]+1.8660254; return np.stack([3821.7*P[:,0]/d+1023.5,1023.5-3821.7*P[:,2]/d],1)
def smooth(o,k=3):
    for _ in range(k): o=np.stack([.75*o+.25*np.roll(o,-1,0),.25*o+.75*np.roll(o,-1,0)],1).reshape(-1,2)
    return o
O=smooth(OUT)
def sd(q,O=O):
    O2=np.roll(O,-1,0)
    """signed distance to the outline in pixels, below 0 inside"""
    e=O2-O; w=q[:,None]-O[None]; t=np.clip((w*e).sum(-1)/(e*e).sum(-1),0,1); d=np.linalg.norm(w-t[...,None]*e,axis=-1).min(1); return np.where(Path(O).contains_points(q),-d,d)
def clip(T,s,snap=0):
    """T: triangles x 3 x k (first three columns are the place), s: field at the corners -> triangles where it is above 0"""
    lo=(s<=0).all(1); hi=(s>=0).all(1)&~lo; o=[]
    for i in np.where(~lo&~hi)[0]:
        L=[]
        for k in range(3):
            a,b,u,w=T[i,k],T[i,(k+1)%3],s[i,k],s[i,(k+1)%3]
            if u>=0: L.append(a)
            if u*w<0: L.append(a+(b-a)*u/(u-w))
        for k in range(1,len(L)-1): o.append(np.stack([L[0],L[k],L[k+1]]))
    return np.concatenate([T[hi]]+([np.array(o)] if o else []))
def weld(T,d=1.5e-5):
    q=T[:,:,:3].reshape(-1,3); _,f,i=np.unique(np.round(q/d).astype(np.int64),axis=0,return_index=True,return_inverse=True); i=i.reshape(-1,3); g=(i[:,0]!=i[:,1])&(i[:,1]!=i[:,2])&(i[:,0]!=i[:,2]); return q[f],i[g]
def almond(u,v,a,b,tilt): t=np.linspace(0,2*np.pi,24,endpoint=False); x=a*np.cos(t); y=b*np.sin(t)*(1-.35*(np.abs(np.cos(t))**3)); return np.stack([u+x,v+y+tilt*x],1)
EYES=[almond(1000.5,431.5,12.5,6.2,-.10),almond(1078,431,12.5,6.2,.10)]
if __name__=='__main__':
    d=np.load('w/g3.npz'); P,F=d['P'],d['F']; T=P[F]; c=T.mean(1); near=(np.abs(c[:,0]-.007)<.04)&(c[:,1]<-.047)&(c[:,2]>.19)&(c[:,2]<.27); q=T[near]; s=np.empty(q.shape[:2]); z=px(q.reshape(-1,3)); s=sd(z).reshape(-1,3); s[np.abs(s)<.15]=0
    N=clip(q,s); T=np.concatenate([T[~near],N])
    for EY in EYES:   # the eyes: lids with a hard edge, the ball comes behind them
        c=T.mean(1); near=(np.abs(c[:,0]-.007)<.034)&(c[:,1]<-.050)&(c[:,2]>.265)&(c[:,2]<.290); q=T[near]; s=sd(px(q.reshape(-1,3)),EY).reshape(-1,3); s[np.abs(s)<.12]=0; T=np.concatenate([T[~near],clip(q,s)])
    P2,F2=weld(T); np.savez('w/g3m.npz',P=P2,F=F2); print('mouth cut',near.sum(),'->',len(N))
