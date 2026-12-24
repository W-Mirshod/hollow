# python3 unwrap2.py low.npz out.npy size padding max_cost [far] : UVs by xatlas, with more room in the texture where the eye goes:
# each region is unwrapped as a mesh of its own, blown up by its factor, and all are packed into one square
import sys, numpy as np, xatlas
src,out=sys.argv[1:3]; size,pad,cost=[float(x) for x in sys.argv[3:6]]; far=len(sys.argv)>6
d=np.load(src); P,F,part=d['P'].astype(float),d['F'],d['part']; c=P[F].mean(1); n=np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12; x,y,z=c.T; ax=np.abs(x)
s=np.select([part==1,part==2,part==3,part==4,part==5,part==6,part==7,part==8,(np.abs(x-.007)<.036)&(y<-.040)&(z>.195)&(z<.315),(ax>.050)&(ax<.118)&(z>.212)&(z<.30)&(y<.03),(z>.19)&(ax<.112)&(y<.045),(np.abs(x-.022)<.042)&(z>.005)&(z<.13)&(y<-.045),(ax>.165)&(z<.02)&(y<.03),(ax<.11)&(y<-.03)&(z>-.02),(ax>.10)&(y>0)&(z>0)&(n[:,1]>0),(n[:,1]>.35)],[2.9,2.9,1.6,1.8,2.6,.8,.75,1.2,2.9,1.9,1.15,1.4,1.15,1.15,.70,.75],1.)
if far: s=np.where(s>1.6,1.6+(s-1.6)*.6,s)
s=np.where((part==0)&(n[:,2]<-.75)&(z<-.1),.7,s)
# regions: smooth out single faces of another factor (each border is a seam)
e=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1); fi=np.tile(np.arange(len(F)),3); o=np.lexsort((e[:,1],e[:,0])); e,fi=e[o],fi[o]; g=(e[1:]==e[:-1]).all(1); A,B=fi[:-1][g],fi[1:][g]; lv=np.unique(s); k=np.searchsorted(lv,s)
for _ in range(6):
    V=np.zeros((len(F),len(lv))); V[np.arange(len(F)),k]+=1.2; np.add.at(V,(A,k[B]),1); np.add.at(V,(B,k[A]),1); k2=V.argmax(1); k=np.where((part==0),k2,k)
s=lv[k]; key=s*100+part*0; at=xatlas.Atlas(); idx=[]
for v in np.unique(key):
    f=np.where(key==v)[0]; u,i=np.unique(F[f],return_inverse=True); at.add_mesh((P[u]*s[f[0]]).astype(np.float32),i.reshape(-1,3).astype(np.uint32)); idx.append(f)
co=xatlas.ChartOptions(); co.max_iterations=4; co.max_cost=cost; co.normal_deviation_weight=.7 if cost<=12 else .3; co.roundness_weight=.005; co.straightness_weight=3; co.normal_seam_weight=1
po=xatlas.PackOptions(); po.resolution=int(size); po.padding=int(pad); po.bilinear=True; po.create_image=False; at.generate(co,po); U=np.zeros((len(F),3,2))
assert at.atlas_count==1
for m,f in enumerate(idx): vm,i,uv=at[m]; U[f]=uv[i].reshape(-1,3,2)
np.save(out,U.reshape(-1,2)); a3=np.linalg.norm(np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0]),axis=1)/2; d1,d2=U[:,1]-U[:,0],U[:,2]-U[:,0]; a2=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0])/2
print('charts',at.chart_count,'filled',round(at.utilization,2),'corners',len(np.unique(np.c_[np.round(U.reshape(-1,2)*1e5),F.ravel()],axis=0)),'px a model unit at 1024:',{float(v):round(1024*float(np.sqrt(a2[s==v].sum()/a3[s==v].sum()))) for v in np.unique(s)})
