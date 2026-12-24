import numpy as np,cv2
from gmap import raster
d=np.load('w/g2.npz'); P,F=d['P'],d['F']; st=.001; x0,x1,z0,z1=-.5,.5,.1,.41
R=np.stack([P[:,1]+1,P[:,0],P[:,2]],1); G,_=raster(R,F,1,x0,x1,z0,z1,st,.9); G=np.where(G<0,np.nan,G-1)
g=np.nan_to_num(G,nan=-.3).astype(np.float32); m=~np.isnan(G); k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(61,61)); inside=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((15,15)))
c=cv2.morphologyEx(g,cv2.MORPH_CLOSE,k); diff=(c-g)*inside; h=(diff>.012)&(inside>0); n,l,s,ce=cv2.connectedComponentsWithStats(h.astype(np.uint8))
for i in range(1,n):
    if s[i,4]>40: b=s[i]; q=l==i; print(i,b[4],'x',round(x0+b[0]*st,3),round(x0+(b[0]+b[2])*st,3),'z',round(z0+b[1]*st,3),round(z0+(b[1]+b[3])*st,3),'depth',round(float(diff[q].max()),3),'y',round(float(g[q].min()),3),round(float(c[q].mean()),3))
im=(np.clip((g+.1)/.3,0,1)*255).astype(np.uint8); im=cv2.applyColorMap(im,cv2.COLORMAP_VIRIDIS); im[h]=(im[h]*.5+np.array([0,0,127])).astype(np.uint8); cv2.imwrite('r/holes.jpg',cv2.resize(im[::-1,::-1],None,fx=2,fy=2)); np.savez('w/holes.npz',G=G,c=c,diff=diff)
