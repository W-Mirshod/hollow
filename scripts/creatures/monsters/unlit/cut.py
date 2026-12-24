# the Unlit is dark on light grey: cut it out by brightness alone (cutout.py took bits of its smooth shins for floor shadow)
import cv2, numpy as np
a=cv2.imread('p2.png'); H,W=a.shape[:2]; yy,xx=np.mgrid[0:H,0:W]
Z=lambda x,y:(400+x/4,30+y/4); x,y=Z(487,278); m=np.clip(1.6-np.hypot((xx-x)/5,(yy-y)/5),0,1)[...,None]; g=a.mean(2,keepdims=True)*.9; a=(a*(1-m)+g*m).astype(np.uint8)
# red thread off the lower elbow: right of the forearm's own edge (a line in the picture)
x0,y0=180*1.0+0,0; s=960/677.; X=(xx-int(180*s))*4; Y=(yy-int(330*s))*4; th=(Y>285)&(Y<435)&(X>468-(Y-285)*.62)&(X<490); bgc=np.median(a[430:560,200:240].reshape(-1,3),0); bgc=a[600,250]
a[th]=a[600,250]
L=a.max(2).astype(np.float32); bg=cv2.GaussianBlur(np.where(L>165,L,196).astype(np.float32),(0,0),25)
al=np.clip((bg-22-L)/38,0,1); al*=np.where(yy>1150,np.clip((150-L)/25,0,1),1); hard=(al>.5).astype(np.uint8)
n,lb,st,_=cv2.connectedComponentsWithStats(1-hard,connectivity=4)
for i in range(1,n):
    if st[i,4]<700: hard[lb==i]=1; al[lb==i]=1      # teeth and wet highlights inside the body
n,lb,st,_=cv2.connectedComponentsWithStats(hard); keep=lb==1+st[1:,4].argmax(); al*=cv2.dilate(keep.astype(np.uint8),np.ones((3,3)))
al=np.maximum(al,cv2.erode(hard,np.ones((5,5)))*keep)
# rims mixed with the grey background take the colour just inside
core=cv2.erode((al>.98).astype(np.uint8),np.ones((3,3))); _,lab=cv2.distanceTransformWithLabels(1-core,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); ys,xs=np.where(core); lut=np.zeros((lab.max()+1,3),np.uint8); lut[lab[ys,xs]]=a[ys,xs]; c=np.where(core[...,None]>0,a,lut[lab])
cv2.imwrite('design.png',a); cv2.imwrite('cut.png',np.dstack([c,(al*255).astype(np.uint8)])); print('share',keep.mean(),'pieces',n-1)
b=(c*al[...,None]+np.array([60,230,60])*(1-al[...,None])).astype('uint8'); cv2.imwrite('z.png',np.hstack([b,cv2.resize(b[480:1240,280:660],(624,1248))]))
