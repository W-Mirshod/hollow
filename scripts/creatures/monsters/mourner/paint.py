# Weathers the stone where the picture does not show it, blackens the hollows of the eyes, lets them weep, takes out the
# generator's red and white spots. Works on the full model's texture, in its own units. -> w/base_p.png, w/rough_p.png
import numpy as np, cv2, time
from scipy.spatial import cKDTree
t0=time.time(); say=lambda *a: print(round(time.time()-t0),*a,flush=True)
ss=lambda x,a,b:(lambda k:k*k*(3-2*k))(np.clip((x-a)/(b-a),0,1)).astype(np.float32)
rng=np.random.default_rng(11); _h=rng.random(1<<16).astype(np.float32)
def noise(p,f,seed=0):
    q=p*f+100+seed*17.3; i=np.floor(q).astype(np.int32); t=(q-i).astype(np.float32); t=t*t*(3-2*t); r=0
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1):
                h=_h[((i[:,0]+dx)*73856093^(i[:,1]+dy)*19349663^(i[:,2]+dz)*83492791)&0xffff]; r=r+h*(t[:,0] if dx else 1-t[:,0])*(t[:,1] if dy else 1-t[:,1])*(t[:,2] if dz else 1-t[:,2])
    return r*2-1
fbm=lambda p,f,n=3,seed=0: sum(noise(p,f*2**k,seed+k)*.5**k for k in range(n))
B=cv2.imread('w/base2.png')[...,::-1].astype(np.float32)/255; T=B.shape[0]; W=cv2.imread('fix/weight.png',-1).astype(np.float32)/255
x_=np.load('w/tex.npz'); ys,xs=x_['ys'].astype(int),x_['xs'].astype(int); p,n,sky,crev,up=[x_[k].astype(np.float32) for k in ('p','n','sky','crev','up')]; a=np.load('w/ao.npz')
c=B[ys,xs].copy(); w=W[ys,xs]; un=1-ss(w,.15,.75); say('texels',len(p),'unseen by the picture',un.mean())
lay=lambda c,k,t: c*(1-k[:,None])+np.asarray(t,np.float32)*k[:,None]
lum=c.mean(1); R=np.full(len(p),.82,np.float32)
x,y,z=p.T
# ---- what may be red: the mouth, the wound, the hole in the breast, the torn hem
redzone=((np.abs(x-.007)<.024)&(y<-.045)&(z>.195)&(z<.262))|((x>-.02)&(x<.07)&(y<-.05)&(z>-.09)&(z<.125))|((x>-.06)&(x<-.02)&(y<-.035)&(z>.115)&(z<.165))|((z<-.19)&(x>-.045)&(x<.045)&(y<.13)&(n[:,0]*np.sign(.02-x)>-.3))
red=ss(c[:,0]-np.maximum(c[:,1],c[:,2]),.05,.12); k=red*(~redzone); g=c.mean(1); c=lay(c,k,0)+np.outer(k*(g*.6+.2),np.array([1.04,1.0,.90],np.float32))
# ---- pale rims and spots the generator left on the edges of the feathers
l=c.mean(1); hot=ss(l,.60,.80)*un; c*=(1-hot*(1-.52/np.maximum(l,.52)))[:,None]
# ---- stone tone: the unseen side takes the warm grey-green of the picture's stone
ref=np.array([.500,.488,.440],np.float32); m=un*(1-red); l=c.mean(1,keepdims=True); c=c*(1-.55*m[:,None])+.55*m[:,None]*l*ref/ref.mean()*1.02
f1,f2,f3=fbm(p,9,4,20),fbm(p,26,4,30),fbm(p,80,3,40); say('noise')
c=c*(1+m*(.20*f1+.16*f2+.10*f3))[:,None]; c=lay(c,m*ss(f1+.5*f2,.05,.65)*.34,[.42,.385,.300]); c=lay(c,m*ss(-f1+.4*f2,.1,.7)*.35,[.33,.345,.335])
# ---- dirt in every crevice, everywhere (more where the picture did not shade it)
cav=1-ss(crev+.10*f2,.60,.98); c=lay(c,cav*(.62*un+.18*w)*(1-red),[.115,.100,.080]); R+=cav*.08
low=1-ss(sky+.12*f1,.10,.55); c=lay(c,low*.40*m,[.13,.115,.095])
# ---- water: dark streaks that run down from ledges, a few pale lime ones
def streak(f,zf,seed): q=np.stack([(.82*x+.57*y)*f+.9*noise(p,14,seed),(.82*y-.57*x)*f+.9*noise(p,14,seed+1),z*zf+.31*x*f],1); return noise(q,1,seed+2)+.5*noise(q,2.3,seed+3)
steep=1-ss(np.abs(n[:,2]),.55,.9); s1,s2,s3=streak(120,6,60),streak(52,4,64),streak(190,9,68); dark=ss(s1,.35,.95)*.55+ss(s2,.30,.95)*.65; c=lay(c,np.clip(dark,0,1)*steep*m*.70*ss(fbm(p,7,2,72),-.45,.25),[.105,.093,.076])
c=lay(c,ss(s3+.5*s2*-1,.75,1.25)*steep*m*.55,[.60,.585,.52]); say('streaks')
# ---- lichen: crusty round colonies, pale green-grey, some ochre, some black
q=a['p'][a['sky']>.35]; pick=q[rng.choice(len(q),1500,replace=False)]; keep=fbm(pick.astype(np.float32),8,2,80)>-.05; pick=pick[keep]; rad=rng.gamma(2.2,.0026,len(pick)).clip(.0018,.016); kind=rng.choice(3,len(pick),p=[.60,.22,.18]).astype(int)
dd,ii=cKDTree(pick).query(p,k=3,workers=4,distance_upper_bound=.022); wob=1+.28*noise(p,240,90)+.22*noise(p,620,91)
for j in range(3):
    hit=np.isfinite(dd[:,j]); r=np.full(len(p),9.,np.float32); r[hit]=dd[hit,j]/rad[ii[hit,j]]; r=r*wob; kk=np.full(len(p),-1); kk[hit]=kind[ii[hit,j]]; body=1-ss(r,.80,1.0); ring=np.exp(-((r-.86)/.10)**2); hole=(1-ss(r,.25,.6))*.45
    for t,(col,edge,amt) in enumerate((([.545,.560,.455],[.66,.67,.58],.72),([.43,.355,.175],[.52,.44,.24],.60),([.085,.085,.075],[.15,.15,.13],.70))):
        g=(kk==t)*(.18+.82*un)*(1-red)*ss(sky,.2,.4); k=np.clip(body-hole,0,1)*g*amt*(.75+.35*f3); c=lay(c,np.clip(k,0,1),col); c=lay(c,np.clip(ring*g*amt*.7,0,1),edge); R+=k*.12
say('lichen')
# ---- moss where rain lies: shoulders, folds of the robe, tops of the wings, only in the unseen half
moss=ss(up*.7+n[:,2]*.6+.35*f2-.25*crev,.55,1.0)*m*ss(fbm(p,16,3,95),.0,.5); c=lay(c,moss*.62,np.array([.170,.195,.085],np.float32)); c=lay(c,moss*ss(f3,.2,.7)*.4,[.30,.33,.15]); R+=moss*.1
# ---- cracks: edges of large jittered cells, broken off here and there
def cracks(num,seed,wd):
    r=np.random.default_rng(seed); u=a['p'][r.choice(len(a['p']),num,replace=False)]; q=p+.0045*np.stack([fbm(p,70,2,seed),fbm(p,70,2,seed+3),fbm(p,70,2,seed+6)],1)+.0012*np.stack([noise(p,420,seed+9),noise(p,420,seed+10),noise(p,420,seed+11)],1)
    dist,idx=cKDTree(u).query(q,k=2,workers=4); e=(dist[:,1]**2-dist[:,0]**2)/(2*np.linalg.norm(u[idx[:,0]]-u[idx[:,1]],axis=1)+1e-9); gate=((idx[:,0]*7919+idx[:,1]*7919+idx[:,0]*idx[:,1])%100<46); ww=wd*(.35+.65*ss(fbm(p,30,2,seed+20),-.4,.6)); return np.exp(-(e/ww)**2)*gate*ss(fbm(p,11,2,seed+30),-.15,.25),e,gate
k1,e1,g1=cracks(150,5,.00115); k2,_,_=cracks(700,9,.00060); cr=np.clip(k1+.8*k2,0,1).astype(np.float32); c=lay(c,cr*(.88*un+.0*w)*(1-red),[.040,.034,.028]); lip=np.exp(-((e1-.0021)/.0009)**2)*(k1.max()>0)*g1*ss(fbm(p,11,2,35),-.15,.25); c=lay(c,lip.astype(np.float32)*un*.30,[.66,.64,.56]); say('cracks')
# ---- pits
pit=ss(noise(p,520,120),.62,.80)*ss(noise(p,60,121),.0,.5)*un; c=lay(c,pit*.6*(1-red),[.12,.11,.09])
rimk=(1-ss(np.abs(x),.052,.066))*ss(np.abs(x),.040,.050)*(y>-.045)*(y<.05)*(z>.212)*(z<.318)*(.5+.3*f2); c=lay(c,np.clip(rimk,0,1).astype(np.float32),[.16,.145,.12])
# ---- the shells behind the side faces were bald: strands of carved hair, and the edge of each face sinks into their shadow
ax_=np.abs(x-.001); shell=ss(ax_,.029,.036)*(1-ss(ax_,.0585,.0605))*(y>-.012)*ss(z,.214,.222)*(1-ss(z,.300,.314)); q_=p*np.array([1,1,.38],np.float32); s_=ax_+.0052*np.sin(z*44+1.2+2*np.sign(x))+.0022*np.sin(z*103+x*40)+.0050*noise(q_,75,77)+.0026*noise(q_,190,79); ph=np.cos(s_/.0060*2*np.pi); fine=np.cos(s_/.00155*2*np.pi+3*f3); gr=ss(ph,.05,.98)*(.42+.58*ss(noise(p,95,78),-.45,.35)); c=lay(c,(shell*(.30+.10*f2)).astype(np.float32),[.33,.315,.27]); c=lay(c,(shell*np.clip(gr*.80+.24*ss(fine,.3,1)*(1-gr),0,1)).astype(np.float32),[.055,.048,.040]); c=lay(c,(shell*ss(-ph,.55,1)*.34).astype(np.float32),[.60,.58,.51])
sh=(1-ss(ax_+.0035*f2+.0025*f3,.0585,.076))*ss(ax_,.050,.057)*(y>-.050)*(y<.06)*ss(z,.206,.216)*(1-ss(z,.312,.322)); c=lay(c,(sh*.72).astype(np.float32),[.115,.102,.085])
c=np.clip(c,0,1)
# ---- eyes of the side faces: black, wet hollows; tears that run on down the cheeks of all three
FP=np.load('fix/front_Position.npy')
def line(pts):
    pts=np.array(pts,float); o=[]
    for (u0,v0),(u1,v1) in zip(pts,pts[1:]):
        for t in np.linspace(0,1,40): o.append(FP[int(round(v0+(v1-v0)*t)),int(round(u0+(u1-u0)*t))])
    o=np.array(o); o=o[np.abs(o).sum(1)>0]; m=np.median(o[:,1]); return o[np.abs(o[:,1]-m)<.02]
def run(pts,w0,w1,amt,dry=(.030,.028,.034),wet=.16):
    global c,R
    L=line(pts); dist,idx=cKDTree(L).query(p,workers=4,distance_upper_bound=.01); t=np.clip(idx/len(L),0,1); wd=(w0+(w1-w0)*t)*(1+.25*noise(p,260,130)+.2*noise(p,90,131)); k=np.where(np.isfinite(dist),1-ss(np.where(np.isfinite(dist),dist,9)/wd,.55,1.15),0).astype(np.float32)*amt; c=lay(c,k,dry); R=R*(1-k)+wet*k
    s=np.where(np.isfinite(dist),np.exp(-(np.where(np.isfinite(dist),dist,9)/(wd*2.6))**2),0).astype(np.float32)*.38*amt; c=lay(c,s*(1-k),[.17,.16,.165])
def hollow(px,rx,rz,deep):
    global c,R
    e=FP[px[1],px[0]]; q=p-e; s=np.sign(e[0]); r=np.sqrt((q[:,1]/rx)**2+(q[:,2]/rz)**2)*(1+.12*noise(p,200,140)); on=(s*p[:,0]>.05)&(np.abs(q[:,0])<.02); k=(1-ss(r,.55,1.25))*on; h=np.exp(-(r/1.9)**2)*on*.65; c=lay(c,h*(1-k),[.090,.080,.085]); c=lay(c,k*.985,deep); R=R*(1-k)+.13*k; return e
eR=hollow((880,480),.0056,.0040,[.010,.009,.013]); eL=hollow((1181,476),.0056,.0040,[.010,.009,.013]); print('side eyes',eR,eL)
run([(882,486),(887,497),(889,508),(893,519),(897,531),(899,545)],.0008,.0005,.95); run([(876,486),(876,500),(878,512)],.0006,.0003,.8)
run([(1178,484),(1174,495),(1172,508),(1168,518),(1164,528),(1160,545)],.0008,.0005,.95); run([(1185,484),(1185,498),(1183,510)],.0006,.0003,.8)
run([(996,440),(996,462),(995,480),(996,500)],.0011,.0006,.92); run([(1003,440),(1002,456),(1003,472)],.0006,.0003,.7); run([(989,440),(988,452),(987,468)],.0005,.0003,.5)
run([(1079,440),(1079,462),(1077,490),(1076,520),(1073,552),(1068,574)],.0011,.0007,.92); run([(1073,440),(1072,455),(1073,468)],.0006,.0003,.7); run([(1040,586),(1040,610),(1041,640),(1042,660)],.0022,.0014,.9,wet=.2)
# main eyes: darker, wetter round the sockets
for u,v in ((1000,431),(1078,430)):
    e=np.array([(u-1023.5)*(1.8660254-.08)/3821.7,-.079,-(v-1023.5)*(1.8660254-.08)/3821.7]); q=p-e; r=np.sqrt((q[:,0]/.0072)**2+(q[:,2]/.0046)**2)*(1+.1*noise(p,200,141)); on=np.abs(q[:,1])<.025; k=(1-ss(r,.7,1.3))*on; c=lay(c,k*.9,[.014,.013,.018]); R=R*(1-k)+.15*k; h=np.exp(-(r/1.7)**2)*on*.35; c=lay(c,h*(1-k),[.07,.062,.07])
# ---- wet things: blood and flesh shine a little, dried runs less
red=ss(c[:,0]-np.maximum(c[:,1],c[:,2]),.05,.14); R=R*(1-red)+(.34+.14*f3)*red
# the wound: the parts the picture did not reach get the colour of its flesh, dark in the depth
wz=((x-.0225)/.036)**2+((z-.066)/.052)**2; inw=(wz<1.25)&(y<-.030)&(y>-.115)&(crev<.80); k=inw*un*ss(.92-crev,.05,.25); fl=lay(np.outer(.55+.6*ss(fbm(p,120,3,150),-.6,.6),np.array([.30,.045,.060],np.float32)).astype(np.float32),ss(fbm(p,60,3,155),.0,.5)*.6,[.075,.018,.040]); c=c*(1-k[:,None])+fl*k[:,None]; R=R*(1-k)+.25*k
B[ys,xs]=np.clip(c,0,1); Ro=np.full((T,T),.85,np.float32); Ro[ys,xs]=np.clip(R,.1,1); say('done')
v=np.zeros((T,T),bool); v[ys,xs]=True
def spread(a,v,n=6):
    v=v.copy()
    for _ in range(n):
        for ax,d in ((0,1),(0,-1),(1,1),(1,-1)): q=np.roll(a,d,ax); u=np.roll(v,d,ax); t=u&~v; a[t]=q[t]; v|=t
spread(B,v); spread(Ro,v); cv2.imwrite('w/base_p.png',(B[...,::-1]*255+.5).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,1]); cv2.imwrite('w/rough_p.png',(Ro*255).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,1]); say('saved')
