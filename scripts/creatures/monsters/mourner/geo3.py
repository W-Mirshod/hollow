# the feet at one height (she has to stand on a plinth), then everything is saved for Blender
import numpy as np
d=dict(np.load('w/g2.npz')); P=d['P']; ss=lambda x,a,b:(lambda k:k*k*(3-2*k))(np.clip((x-a)/(b-a),0,1)); x,y,z=P.T.copy()
r=ss(y,.060,.072)*(1-ss(np.abs(x+.002),.030,.036))*ss(-z,.295,.365); l=(1-ss(y,.062,.075))*ss(x,.012,.020)*ss(y,-.03,-.01)*ss(-z,.27,.335)
P[:,2]+=.0170*r-.0168*l; u=np.unique(d['F']); print('low',P[u,2].min(), 'right',P[u][(y[u]>.08)&(np.abs(x[u])<.03),2].min(),'left',P[u][(l[u]>.5),2].min()); np.savez('w/g3.npz',**d)
