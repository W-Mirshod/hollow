# blender -b baked.blend -P rig.py -- mourner_rig.blend joints.json : skeleton and weights of the Mourner, all by rule. She is stone: every
# block (chest, belly, skirt, shins, upper arm, ...) hangs on one bone, and only a narrow band at each joint blends into the next.
import bpy, sys, os, json, numpy as np
from mathutils import Vector, Matrix
a=sys.argv[sys.argv.index('--')+1:]; K=1.7/(.39924+.37211); OFF=np.array([.004,0,-.37211]); D=1.8660254
m=bpy.data.objects['body']; me=m.data; n=len(me.vertices); P=np.empty(n*3,np.float32); me.vertices.foreach_get('co',P); P=P.reshape(-1,3).astype(float)/K+OFF; x,y,z=P.T
E=np.empty(len(me.edges)*2,np.int32); me.edges.foreach_get('vertices',E); E=E.reshape(-1,2); F=np.empty(len(me.polygons)*3,np.int32); me.polygons.foreach_get('vertices',F); F=F.reshape(-1,3)
part=np.empty(len(F),np.int32); me.attributes['part'].data.foreach_get('value',part); vp=np.zeros(n,int); vp[F.ravel()]=np.repeat(part,3); inner=np.zeros(n,int); np.maximum.at(inner,F.ravel(),np.repeat(part,3)); jaw0=np.empty(n,np.float32); me.attributes['jaw'].data.foreach_get('value',jaw0); al=np.empty(n,np.float32); me.attributes['al'].data.foreach_get('value',al)
u,v=3821.7*x/(y+D)+1023.5,1023.5-3821.7*z/(y+D); ss=lambda t,a,b:(lambda k:k*k*(3-2*k))(np.clip((t-a)/(b-a),0,1))
wingy=y>np.interp(np.abs(x),[.05,.10,.16,.3,.5],[.012,.030,.040,.055,.07])
def at(uv,sel,r=26):   # the place in the body behind a pixel of the picture: midway between front and back there
    d=np.where(sel,np.hypot(u-uv[0],v-uv[1]),1e9); q=y[d<max(r,np.sort(d)[10])]; yy=(np.percentile(q,8)+np.percentile(q,92))/2; return [(uv[0]-1023.5)*(yy+D)/3821.7,float(yy),(1023.5-uv[1])*(yy+D)/3821.7]
J={'hip':[.004,-.018,-.045],'waist':[.004,-.024,.036],'chest':[.004,-.022,.090],'collar':[.005,-.022,.166],'neck':[.007,-.026,.208],'crown':[.007,-.042,.338],'hinge':[.0069,-.0385,.2440],'chin':[.0069,-.080,.204],'thigh':[.006,-.020,-.105],'knee':[.012,-.010,-.232],'toe':[.018,.062,-.368],'sin0':[.013,-.060,-.212],'sin1':[.011,-.058,-.288],'sin2':[.013,-.055,-.358]}
body=~wingy
for s,sg,pts,wp in (('r',-1,dict(shoulder=(872,712),elbow=(778,900),wrist=(660,1088),knuckle=(612,1158),tip=(604,1236)),((806,640),(706,500),(486,432),(112,290))),('l',1,dict(shoulder=(1212,712),elbow=(1302,900),wrist=(1424,1086),knuckle=(1472,1152),tip=(1492,1236)),((1246,645),(1342,500),(1566,425),(1938,286)))):
    for k,q in pts.items(): J[f'{k}_{s}']=at(q,body&(x*sg>.05),20 if k in('knuckle','tip') else 28)
    for i,q in enumerate(wp): J[f'wing{i}_{s}']=at(q,wingy&(x*sg>.05) if i else (x*sg>.055)&(y>-.01),24)
B=[['pelvis','hip','waist',None],['spine_01','waist','chest','pelvis'],['spine_02','chest','collar','spine_01'],['neck_01','collar','neck','spine_02'],['Head','neck','crown','neck_01'],['jaw','hinge','chin','Head'],['legs_01','thigh','knee','pelvis'],['legs_02','knee','toe','legs_01'],['sinew_1','sin0','sin1','legs_02'],['sinew_2','sin1','sin2','sinew_1']]
for s in 'lr': B+=[[f'upperarm_{s}',f'shoulder_{s}',f'elbow_{s}','spine_02'],[f'lowerarm_{s}',f'elbow_{s}',f'wrist_{s}',f'upperarm_{s}'],[f'hand_{s}',f'wrist_{s}',f'knuckle_{s}',f'lowerarm_{s}'],[f'fingers_{s}',f'knuckle_{s}',f'tip_{s}',f'hand_{s}'],[f'wing1_{s}',f'wing0_{s}',f'wing1_{s}','spine_02'],[f'wing2_{s}',f'wing1_{s}',f'wing2_{s}',f'wing1_{s}'],[f'wing3_{s}',f'wing2_{s}',f'wing3_{s}',f'wing2_{s}']]
met=lambda p:((np.array(p)-OFF)*K).round(4).tolist(); json.dump(dict({k:met(p) for k,p in J.items()},_opt={'bones':B}),open(a[1],'w'),indent=1)
names=[b[0] for b in B]; W={k:np.zeros(n) for k in names}; J={k:np.array(p,float) for k,p in J.items()}
def pieces(sel):
    p=np.arange(n)
    def f(i):
        while p[i]!=i: p[i]=p[p[i]]; i=p[i]
        return i
    for i,j in E:
        if sel[i] and sel[j]: p[f(i)]=f(j)
    r=np.array([f(i) if sel[i] else -1 for i in range(n)]); return [r==k for k in np.unique(r[r>=0])]
own=inner>0; stone=~own
# ---- the head and the neck: one block each; the neck line lies under the collar's edge at the back and under the chin at the front
hz=.200+.10*np.clip(-y-.045,0,.04)*-1; head=ss(z+ -.25*np.clip(y-.0,0,.05),.196,.212); side=(np.abs(x)>.045)&(z>.2135)&(np.abs(x)<.118)&(y<.045); head=np.where(side,1,head); front=(y<-.062)&(z>.196)&(np.abs(x-.007)<.035); head=np.where(front,1,head)
nk=ss(z,.160,.176)*(np.abs(x)<.050+.0*z)*(y<.03); nk=nk*(1-ss(np.abs(x),.040,.052))
# ---- wings: what belongs to them, then the three blocks, cut along the feathers
rest=np.ones(n)
for s,sg in (('l',1),('r',-1)):
    X=x*sg; root=ss(X+.55*np.clip(y-.028,0,.10),.062,.104)*ss(y,.004,.026)*ss(z,-.03,-.01)*(1-ss(z,.36,.40)*0)
    root=np.where((X>.118)&(z>.02)&(y>np.interp(X,[.118,.16,.3],[.022,.030,.04])),1,root); root=np.where((X<.118)&(z>.205),0,root); root=np.where((X>.15)&(z>.12)|(X>.125)&(z>.172),1,root); root*=(X>0)
    # lines of the cut in the picture's plane: from the joint outwards along the feathers
    def beyond(joint,to,w): a_=np.array([joint[0]*sg,joint[2]]); d=np.array(to)-a_; d/=np.linalg.norm(d); q=np.stack([X,z],1)-a_; k=q@np.array([-d[1],d[0]]) ; return k   # distance to the line, positive on the tip's side
    k1=beyond(J[f'wing1_{s}'],(.262,.045),0); k2=beyond(J[f'wing2_{s}'],(.415,.215),0)
    o1=ss(k1,-.016,.016); o2=ss(k2,-.020,.020); W[f'wing1_{s}']=root*(1-o1); W[f'wing2_{s}']=root*o1*(1-o2); W[f'wing3_{s}']=root*o1*o2; rest-=root
    # ---- arms: cut at the shoulder along the seam of the robe
    # below the armpit arm and robe are separate shells: flood from the forearm finds the arm; above it a plane through the shoulder cuts
    q=[J[f'{k}_{s}'] for k in('shoulder','elbow','wrist','knuckle','tip')]; dist=np.full(n,9.)
    for a_,b_,r0,r1 in zip(q,q[1:],(.052,.042,.036,.056),(.046,.034,.054,.062)): e=b_-a_; t_=np.clip(((P-a_)@e)/(e@e),0,1); dist=np.minimum(dist,np.linalg.norm(P-a_-t_[:,None]*e,axis=1)/(r0+(r1-r0)*t_))
    free=stone&~wingy&(z<.108)&(z>-.16)&(X>.02)&(dist<1); near=np.where(free)[0][np.argmin(np.linalg.norm(P[free]-(J[f'elbow_{s}']*.4+J[f'wrist_{s}']*.6),axis=1))]; low=next(c for c in pieces(free) if c[near]); print('ARM',s,low.sum(),'z',P[low][:,2].min().round(3),'x',X[low].min().round(3))
    up=(z>=.100)&(z<.186); q=J[f'shoulder_{s}']; dn=np.array([sg*.93,0,-.37]); arm=np.where(up,ss((P-q)@dn,-.012,.010)*(X>.055)*(X<.19)*(y<.065),0)*(1-root); arm=np.where(low,1-root,arm); arm=np.minimum(arm,rest)
    ax_=lambda b,c: (J[f'{c}_{s}']-J[f'{b}_{s}'])/np.linalg.norm(J[f'{c}_{s}']-J[f'{b}_{s}'])
    def past(j,d0,d1,w): d=d0+d1; d/=np.linalg.norm(d); return ss((P-J[f'{j}_{s}'])@d,-w,w)
    e=past('elbow',ax_('shoulder','elbow'),ax_('elbow','wrist'),.010); w_=past('wrist',ax_('elbow','wrist'),ax_('wrist','knuckle'),.007); f_=past('knuckle',ax_('wrist','knuckle'),ax_('knuckle','tip'),.006)
    W[f'upperarm_{s}']=arm*(1-e); W[f'lowerarm_{s}']=arm*e*(1-w_); W[f'hand_{s}']=arm*e*w_*(1-f_); W[f'fingers_{s}']=arm*e*w_*f_; rest-=arm
rest=np.clip(rest,0,1)
# ---- the trunk, block on block
hd=rest*head; nn=(rest-hd)*nk; t=rest-hd-nn; c2=ss(z,.080,.100); c1=ss(z,.026,.044); W['Head']=hd; W['neck_01']=nn; W['spine_02']=t*c2; W['spine_01']=t*(1-c2)*c1; lo=t*(1-c2)*(1-c1); g1=1-ss(z,-.135,-.085); kn=1-ss(z-.35*np.clip(-y-.05,0,.1)-.10*np.clip(y-.03,0,.1),-.262,-.222); W['pelvis']=lo*(1-g1); W['legs_01']=lo*g1*(1-kn); W['legs_02']=lo*g1*kn
# ---- the jaw: everything between the crack and the groove over the throat, as one block that turns about the hinge
r=np.hypot(y+.0385,z-.2440); th=np.degrees(np.arctan2(.2440-z,-.0385-y)); inj=(np.abs(x-.0069)<.034)&(y<-.0385)&(z>.196)&stone; hair=inj&(np.abs(x-.0069)>.0265)&(y>-.060)
j=np.where(inj&(th>12.2),1-ss(th,47,58),0.)*(z<.2425); tr=np.where(x<.0069,ss(-y,.0737,.0832),1.); j=np.where((x<.0069)&inj&(y>-.0742)&(z<.2425),np.minimum(ss(th,-2,26),1-ss(th,47,58)),j); j=np.where(hair,0,j)
j0=np.where((vp==8)|(jaw0>=0)&stone,.5+(jaw0-.5)*tr,jaw0); on8=np.zeros(n,bool); on8[F[part==8].ravel()]=True; j0=np.where(on8,.5+(jaw0-.5)*tr,jaw0); j=np.where(jaw0>=0,j0,j)   # on her right the tear ends in the middle of the cheek: it runs out to a point there
for k in names:
    if k!='jaw': W[k]=np.where(own&(inner<6)|(inner==8),0,W[k])
W['Head']=np.where(own&((inner<6)|(inner==8)),1,W['Head']); on=(jaw0>=0)|inj; W['Head']=np.where(jaw0>=0,1,W['Head']); 
for k in names:
    if k not in('Head','jaw'): W[k]=np.where(jaw0>=0,0,W[k])
W['jaw']=W['Head']*j; W['Head']=W['Head']*(1-j)
# ---- sinews on their own two bones; flesh in the wings moves with the stone round it
sw=inner==6; k=ss(z,-.310,-.262); top=ss(z,-.235,-.205)
for q in names: W[q]=np.where(sw,0,W[q])
W['legs_02']=np.where(sw,top,W['legs_02']); W['sinew_1']=np.where(sw,(1-top)*k,0); W['sinew_2']=np.where(sw,(1-top)*(1-k),0)
A=np.stack([W[q] for q in names],1); A/=np.maximum(A.sum(1,keepdims=True),1e-9); fl=np.where(inner==7)[0]; st=np.where(stone&wingy)[0]
for i in fl: d=np.linalg.norm(P[st]-P[i],axis=1); q=np.argsort(d)[:6]; A[i]=A[st[q]].mean(0)
# ---- crumbs of the mesh that hang on nothing go with the block they lie on, whole
for c in pieces(stone):
    if c.sum()<60 and not own[c].any(): w=A[c].mean(0); A[c]=w
deg=np.maximum(np.bincount(E.ravel(),minlength=n),1)[:,None]; hold=own|(jaw0>=0)
for _ in range(1): Sx=np.zeros_like(A); np.add.at(Sx,E[:,0],A[E[:,1]]); np.add.at(Sx,E[:,1],A[E[:,0]]); A=np.where(hold[:,None],A,.7*A+.3*Sx/deg)
A[:,names.index('jaw')]=np.where((A[:,names.index('jaw')]<.03),0,A[:,names.index('jaw')]); o=np.argsort(-A,1)[:,:4]; kp=np.zeros_like(A,bool); np.put_along_axis(kp,o,True,1); A=np.where(kp&(A>.02),A,0); A/=A.sum(1,keepdims=True)
# ---- where the sculpt has run together what must move apart (feathers with sleeve and waist, sleeve with ribs) the stone is cut and both faces of the cut are closed
grp={k_:('W'+k_[-1] if k_.startswith('wing') else 'A'+k_[-1] if k_.startswith(('upperarm','lowerarm','hand','fingers')) else 'T') for k_ in names}; gl=['T','Wl','Wr','Al','Ar']; GA=np.stack([A[:,[i for i,k_ in enumerate(names) if grp[k_]==g]].sum(1) for g in gl],1)
fl_=GA[F].sum(1).argmax(1); fl_[part!=0]=np.where(part[part!=0]==7,fl_[part!=0],0); C=P[F].mean(1)
ZW,ZA=.128,.098      # above these heights wing and arm stay joined to the back and the shoulder
from collections import defaultdict
ef=defaultdict(list)
for i,t in enumerate(F):
    for k_ in range(3): ef[tuple(sorted((int(t[k_]),int(t[(k_+1)%3]))))].append(i)
seam=[]
for (p_,q_),fs in ef.items():
    if len(fs)!=2 or fl_[fs[0]]==fl_[fs[1]]: continue
    g=sorted((fl_[fs[0]],fl_[fs[1]])); zz=(z[p_]+z[q_])/2; isw=g[1] in(1,2) and g[0]==0; isa=g[0]==0 and g[1] in(3,4)
    if isw and zz<ZW or isa and zz<ZA or g[0]!=0: seam.append((p_,q_,fs))
sv=set(v_ for p_,q_,_ in seam for v_ in(p_,q_)); vf=defaultdict(list)
for i,t in enumerate(F):
    for v_ in t:
        if int(v_) in sv: vf[int(v_)].append(i)
cutE=set((p_,q_) for p_,q_,_ in seam); nP=[p_ for p_ in P]; nA=[a_ for a_ in A]; F0=F.copy(); src=list(range(n)); cols=[[i for i,k_ in enumerate(names) if grp[k_]==g] for g in gl]
def only(w,g):
    r=np.zeros_like(w); r[cols[g]]=w[cols[g]]; return r/r.sum() if r.sum()>1e-3 else None
for v_ in sv:      # walk round the vertex: fans of faces parted by cut edges get a copy each
    fs=vf[v_]; left=set(fs); fans=[]
    while left:
        st=[left.pop()]; fan=list(st)
        while st:
            i=st.pop()
            for w_ in F0[i]:
                e_=tuple(sorted((v_,int(w_))))
                if w_!=v_ and e_ not in cutE:
                    for j_ in ef[e_]:
                        if j_ in left: left.discard(j_); st.append(j_); fan.append(j_)
        fans.append(fan)
    if len(fans)<2: continue
    for k_,fan in enumerate(fans):
        g=int(np.bincount(fl_[fan],minlength=5).argmax()); w_=only(A[v_],g)
        if w_ is None: nb=[x_ for i in fan for x_ in F0[i] if x_!=v_]; w_=only(A[nb].mean(0),g); w_=A[v_] if w_ is None else w_
        if k_==0: j_=v_; nA[v_]=w_
        else:
            j_=len(nP); nP.append(P[v_].copy()); nA.append(w_); src.append(v_)
            for i in fan: F[i]=np.where(F0[i]==v_,j_,F[i])
near=[v_ for v_ in range(n) if v_ not in sv and 0<GA[v_].max()<.999 and stone[v_]]; fv=defaultdict(list)
for i,t in enumerate(F0):
    for v_ in t: fv[int(v_)].append(i)
for v_ in near:    # neighbours of a cut do not pull across it either
    g=set(fl_[fv[v_]]); 
    if len(g)==1:
        g=g.pop(); lim=ZW if (GA[v_][1:3].sum()>.001) else ZA
        if z[v_]<lim or GA[v_][1:3].sum()>.001 and GA[v_][3:].sum()>.001: w_=only(A[v_],int(g)); nA[v_]=A[v_] if w_ is None else w_
# close both sides: chains of edges that have no partner any more
VG=np.stack([np.array(nA)[:,cols[g]].sum(1) for g in range(5)],1); split=set(src[i] for i in range(n,len(nP))); issp=np.array([src[i] in split for i in range(len(nP))]); own_={(int(t[k_]),int(t[(k_+1)%3])):i for i,t in enumerate(F) for k_ in range(3)}; de0=set((int(t[k_]),int(t[(k_+1)%3])) for t in F0 for k_ in range(3)); caps=[]; capg=[]
nxg=[defaultdict(list) for _ in range(5)]
for (a_,b_),i in own_.items():
    if (b_,a_) in own_ or (src[b_],src[a_]) not in de0: continue
    c_=[v_ for v_ in (a_,b_) if issp[v_]]; gs=set(int(VG[v_].argmax()) for v_ in c_); g=gs.pop() if len(gs)==1 else int(fl_[i]); nxg[g][b_].append(a_)
for g,nx in enumerate(nxg):
    starts=[v_ for v_ in nx if not any(v_ in q_ for q_ in nx.values())]+list(nx)
    for s_ in starts:
        while nx.get(s_):
            path=[s_]
            while nx.get(path[-1]):
                w_=nx[path[-1]].pop()
                if w_ in path:      # a closed ring: cap it, go on with the rest of the chain
                    k0=path.index(w_); ring_=path[k0:]; path=path[:k0+1]
                    if len(ring_)>2: caps.append((g,ring_))
                else: path.append(w_)
            if len(path)>2: caps.append((g,path))
tri=[]; vn=np.zeros((len(nP),3)); CN0=np.empty(len(F0)*9,np.float32); me.corner_normals.foreach_get('vector',CN0); np.add.at(vn,F.ravel(),CN0.reshape(-1,3)); vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-9
for g,c_ in caps:      # each hole is closed over a point sunk into the block
    q_=np.array([nP[i] for i in c_]); mid=q_.mean(0); d_=-vn[c_].mean(0); d_/=np.linalg.norm(d_)+1e-9; rad=np.linalg.norm(q_-mid,axis=1).mean(); o_=len(nP); nP.append(mid+d_*np.clip(.45*rad,.004,.016)); nA.append(np.mean([nA[i] for i in c_],0)); src.append(src[c_[0]]); tri+=[(o_,c_[k_],c_[(k_+1)%len(c_)]) for k_ in range(len(c_))]
print('rings',[(gl[g],len(c_)) for g,c_ in caps]); caps=tri
print('CUT edges',len(seam),'new verts',len(nP)-n,'caps',len(caps),'chains at z',sorted(set(round(float((z[p_]+z[q_])/2),2) for p_,q_,_ in seam))); 
UV=np.empty(len(F)*6,np.float32); me.uv_layers[0].data.foreach_get('uv',UV); UV=UV.reshape(-1,3,2); CN=np.empty(len(F)*9,np.float32); me.corner_normals.foreach_get('vector',CN); CN=CN.reshape(-1,3,3)
big=np.where((part==0)&(C[:,1]>0)&(C[:,2]<0)&(np.abs(C[:,0])<.1))[0]; im_=bpy.data.images['col']; px_=np.empty(im_.size[0]**2*4,np.float32); im_.pixels.foreach_get(px_); px_=px_.reshape(im_.size[0],-1,4)[...,:3].mean(-1); cu_=(UV[big].mean(1)*im_.size[0]).astype(int); lm=px_[cu_[:,1],cu_[:,0]]; big=big[lm<np.quantile(lm,.10)]; ua=np.abs(np.cross(UV[big][:,1]-UV[big][:,0],UV[big][:,2]-UV[big][:,0])); bt=UV[big[ua.argmax()]]; Pn=np.array(nP); cu=[]; cn=[]
for t in caps: q_=(Pn[list(t)]-Pn[t[0]])@np.array([[1,.3],[.2,1],[.7,.7]]); w_=np.clip(np.abs(q_)*6,0,.45); cu.append([bt[0]+(bt[1]-bt[0])*a_+(bt[2]-bt[0])*b_ for a_,b_ in w_]); nn_=np.cross(Pn[t[1]]-Pn[t[0]],Pn[t[2]]-Pn[t[0]]); nn_=nn_/(np.linalg.norm(nn_)+1e-12); cn.append([nn_]*3)
if caps: F=np.concatenate([F,np.array(caps,F.dtype)]); UV=np.concatenate([UV,np.array(cu,np.float32)]); CN=np.concatenate([CN,np.array(cn,np.float32)]); part=np.r_[part,np.zeros(len(caps),part.dtype)]
A=np.array(nA); jaw0=jaw0[src]; al=al[src]; P=Pn; mat=me.materials[0]; m2=bpy.data.meshes.new('body2'); m2.from_pydata(((P-OFF)*K).tolist(),[],F.tolist()); m2.uv_layers.new(name='UVMap').data.foreach_set('uv',UV.ravel()); m2.materials.append(mat); m2.polygons.foreach_set('use_smooth',[True]*len(F))
for nme,k_,t_,dom in (('part',part,'INT','FACE'),('jaw',jaw0,'FLOAT','POINT'),('al',al,'FLOAT','POINT')): m2.attributes.new(nme,t_,dom).data.foreach_set('value',k_.astype(np.int32 if t_=='INT' else np.float32))
# the game puts a backlight on whatever turns away from the eye, also deep in the mouth, where it looks like glass: down there the walls face the front
kn=np.zeros(F.shape); kn[part==1]=np.clip((al[F[part==1]]-.25)/.2,0,1); kn[(part==8)]=.85; kn[part==3]=.8; kn[part==4]=.5; q_=(part==5); kn[q_]=(al[F[q_]]>.5)*1.
CN=CN*(1-kn)[...,None]+np.array([0,-1,0])*kn[...,None]; CN/=np.linalg.norm(CN,axis=-1,keepdims=True)+1e-9
m2.normals_split_custom_set(CN.reshape(-1,3).tolist()); m.data=m2; me=m2; n=len(P); print('TRIS',len(F))
o=np.argsort(-A,1)[:,:4]; kp=np.zeros_like(A,bool); np.put_along_axis(kp,o,True,1); A=np.where(kp&(A>.02),A,0); A/=A.sum(1,keepdims=True)
ad=bpy.data.armatures.new('rig'); arm=bpy.data.objects.new('rig',ad); bpy.context.scene.collection.objects.link(arm); bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active=arm; bpy.ops.object.mode_set(mode='EDIT'); eb={}
for nme,h,t_,p in B:
    b=ad.edit_bones.new(nme); b.head=Vector(met(J[h])); b.tail=Vector(met(J[t_])); b.align_roll(Vector((0,0,1)) if nme.startswith(('upperarm','lowerarm','hand','fingers','wing')) else Vector((0,-1,0)))
    if p: b.parent=eb[p]; b.use_connect=False
    eb[nme]=b
bpy.ops.object.mode_set(mode='OBJECT')
for g in list(m.vertex_groups): m.vertex_groups.remove(g)
for i,k_ in enumerate(names):
    vg=m.vertex_groups.new(name=k_)
    for q in np.where(A[:,i]>0)[0]: vg.add([int(q)],float(A[q,i]),'REPLACE')
m.parent=arm; md=m.modifiers.new('Armature','ARMATURE'); md.object=arm
# a picture of the blocks for checking
np.savez(os.path.expanduser('~/m/mourner/w/weights.npz'),P=(P-OFF)*K,F=F,A=A,names=np.array(names))
print('BONES',len(names),{k_:round(float(A[:,i].sum())) for i,k_ in enumerate(names)}); print('JOINTS',{k_:np.round(p,3).tolist() for k_,p in J.items()}); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a[0]))
