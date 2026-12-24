import numpy as np,cv2
def raster(P,F,s,y0,y1,z0,z1,st,xmin=0.0,col=None):
    """outermost s*x over (y,z)"""
    W=int(round((y1-y0)/st)); H=int(round((z1-z0)/st)); G=np.full((H,W),-9.,np.float64); C=np.zeros((H,W,3))
    T=P[F]; t=np.stack([(T[:,:,1]-y0)/st-.5,(T[:,:,2]-z0)/st-.5,s*T[:,:,0]],-1); ok=(t[...,0].max(1)>0)&(t[...,0].min(1)<W)&(t[...,1].max(1)>0)&(t[...,1].min(1)<H)&(t[...,2].max(1)>xmin)
    for i in np.where(ok)[0]:
        (ax,ay,az),(bx,by,bz),(cx,cy,cz)=t[i]; d=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
        if abs(d)<1e-9: continue
        x0,x1=max(0,int(np.ceil(min(ax,bx,cx)))),min(W-1,int(max(ax,bx,cx))); yy0,yy1=max(0,int(np.ceil(min(ay,by,cy)))),min(H-1,int(max(ay,by,cy)))
        if x1<x0 or yy1<yy0: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(yy0,yy1+1)); u=((X-ax)*(cy-ay)-(cx-ax)*(Y-ay))/d; v=((bx-ax)*(Y-ay)-(X-ax)*(by-ay))/d; m=(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6); z=az+u*(bz-az)+v*(cz-az)
        g=G[yy0:yy1+1,x0:x1+1]; m&=z>g; g[m]=z[m]
        if col is not None: C[yy0:yy1+1,x0:x1+1][m]=col[i]
    return G,C
if __name__=='__main__':
    d=np.load('w/full.npz'); P,F,col=d['P'].astype(float),d['F'],d['col']; o=[]
    for s in (1,-1):
        G,C=raster(P,F,s,-.06,.06,.19,.33,.0004,.02,col); n=np.dstack([-np.gradient(G,axis=1),-np.gradient(G,axis=0),np.full_like(G,.0004)]); n/=np.linalg.norm(n,axis=2,keepdims=True); sh=(n@np.array([-.5,.5,.7])).clip(0,1)*.9+.1
        im=(np.dstack([sh]*3)*255).astype(np.uint8); c=(C[...,::-1]*255).clip(0,255).astype(np.uint8)
        for q in (im,c):
            q=cv2.resize(q[::-1].copy(),None,fx=3,fy=3,interpolation=cv2.INTER_CUBIC)
            for k in range(-6,7): u=int((k*.01+.06)/.0004*3); cv2.line(q,(u,0),(u,q.shape[0]),(0,200,255),1); cv2.putText(q,f'{k*.01:.2f}',(u+2,12),0,.4,(0,255,0),1)
            for k in range(19,34): v=int((.33-k*.01)/.0004*3); cv2.line(q,(0,v),(q.shape[1],v),(0,200,255),1); cv2.putText(q,f'{k*.01:.2f}',(2,v-2),0,.4,(0,255,0),1)
            o.append(q)
    cv2.imwrite('r/g2.jpg',np.hstack(o))
