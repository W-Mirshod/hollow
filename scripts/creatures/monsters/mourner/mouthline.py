# the outline of the mouth in pixels of the front picture, and the signed distance to it (numpy only, so Blender can use it too)
import numpy as np
OUT=np.array([(1039,484),(1048,482),(1058,486),(1064.5,496),(1069,509),(1070,522),(1069,535),(1067,548),(1064,561),(1057,572),(1049,579),(1040,581),(1030,579),(1020,572),(1013,561),(1009.5,548),(1007,535),(1006,521),(1008,507),(1012.5,495),(1020.5,486),(1030,482)],float)
def px(P): d=P[:,1]+1.8660254; return np.stack([3821.7*P[:,0]/d+1023.5,1023.5-3821.7*P[:,2]/d],1)
def smooth(o,k=3):
    for _ in range(k): o=np.stack([.75*o+.25*np.roll(o,-1,0),.25*o+.75*np.roll(o,-1,0)],1).reshape(-1,2)
    return o
O=smooth(OUT)
def sd(q):
    a=O; e=np.roll(O,-1,0)-O; w=q[:,None]-a[None]; t=np.clip((w*e).sum(-1)/(e*e).sum(-1),0,1); d=np.linalg.norm(w-t[...,None]*e,axis=-1).min(1); b=a+e
    with np.errstate(divide='ignore',invalid='ignore'): c=((a[None,:,1]>q[:,None,1])!=(b[None,:,1]>q[:,None,1]))&(q[:,None,0]<(b[:,0]-a[:,0])*(q[:,None,1]-a[:,1])/(b[:,1]-a[:,1])+a[:,0])
    return np.where(c.sum(1)%2==1,-d,d)
