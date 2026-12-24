# blender -b hi.blend -P mkbake.py -- low.npz low_uv.npy baked.blend size : the light mesh, the full model's colour, relief and roughness baked onto it,
# and the new parts (mouth, teeth, eyes, sinews, flesh) painted straight into the texture. Everything turned into metres here.
import bpy, sys, os, numpy as np
sys.path.insert(0,os.path.expanduser('~/m/mourner')); from gutter import cover, clean as grow, paint
from mathutils import Matrix
a=sys.argv[sys.argv.index('--')+1:]; T=int(a[3]); out=os.path.abspath(a[2]); d=np.load(a[0]); UV=np.load(a[1]).astype(np.float32); K=1.7/(.39924+.37211); CX,Z0=.004,-.37211
S=bpy.context.scene; hi=bpy.data.objects['hi_body']; P,F,part=d['P'],d['F'],d['part']; Q=(P-[CX,0,Z0])*K; hi.data.transform(Matrix.Scale(K,4)@Matrix.Translation((-CX,0,-Z0)))
me=bpy.data.meshes.new('body'); me.from_pydata(Q.tolist(),[],F.tolist()); L=bpy.data.objects.new('body',me); S.collection.objects.link(L); me.uv_layers.new(name='UVMap').data.foreach_set('uv',UV.ravel()); me.polygons.foreach_set('use_smooth',[True]*len(F))
for n,k,t,dom in (('part',part,'INT','FACE'),('jaw',d['jaw'],'FLOAT','POINT'),('al',d['al'],'FLOAT','POINT')): me.attributes.new(n,t,dom).data.foreach_set('value',k.astype(np.int32 if t=='INT' else np.float32))
mt=bpy.data.materials.new('skin'); mt.use_nodes=True; me.materials.append(mt); nt=mt.node_tree; bs=nt.nodes['Principled BSDF']
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=4; b=S.render.bake; b.use_selected_to_active=True; b.margin=0; b.use_clear=True
bpy.ops.object.select_all(action='DESELECT'); hi.hide_viewport=False; hi.select_set(True); L.select_set(True); bpy.context.view_layer.objects.active=L; U=UV.reshape(-1,3,2); MASK=cover(U,T); print('charts cover',MASK.mean().round(3))
body=cover(U[part==0],T)
def bake(n,what,col,**k):
    got=None; im=bpy.data.images.new(n,T,T,alpha=True,float_buffer=not col); im.colorspace_settings.name='sRGB' if col else 'Non-Color'; t=nt.nodes.new('ShaderNodeTexImage'); t.image=im
    for x in nt.nodes: x.select=x==t
    nt.nodes.active=t
    for ext,reach in ((.007,.018),(.014,.04),(.03,.09)):
        b.cage_extrusion=ext; b.max_ray_distance=reach; bpy.ops.object.bake(type=what,**k); px=np.empty(T*T*4,np.float32); im.pixels.foreach_get(px); px=px.reshape(T,T,4); hit=px[...,:3].sum(-1)>1e-5
        if got is None: got,ok=px,hit
        else: f=~ok&hit; got[f]=px[f]; ok|=hit; print(n,'reach',reach,'adds',round(float((f&body).mean()),4))
    print(n,'never hit',round(float((body&~ok).mean()),4)); nt.nodes.remove(t); bpy.data.images.remove(im); return got
nrm=bake('nrm','NORMAL',False,normal_space='TANGENT'); rgh=bake('rough','ROUGHNESS',False)
m=hi.data.materials[0].node_tree; p=next(x for x in m.nodes if x.type=='BSDF_PRINCIPLED'); e=m.nodes.new('ShaderNodeEmission'); o=next(x for x in m.nodes if x.type=='OUTPUT_MATERIAL'); m.links.new(p.inputs['Base Color'].links[0].from_socket,e.inputs['Color']); m.links.new(e.outputs[0],o.inputs['Surface']); S.cycles.samples=8; col=bake('col','EMIT',True)
wild=nrm[...,2]<.55; nrm[wild]=(.5,.5,1,1)
grow(col,body,(.2,.18,.16,1)); grow(rgh,body,(.8,.8,.8,1)); grow(nrm,body,(.5,.5,1,1))
# ---- the new parts
own=part!=0; tr=np.where(own)[0]; ft=F[tr]; V=np.concatenate([P[ft],d['al'][ft][...,None],np.repeat(part[tr][:,None,None],3,1).astype(float)],2); at=paint(U[tr],V.astype(np.float32),T); om=cover(U[tr],T); ys,xs=np.where(at[...,4]>.5); q=at[ys,xs]; x,y,z,al=q[:,0],q[:,1],q[:,2],q[:,3]; pt=np.round(q[:,4]).astype(int); p3=q[:,:3].astype(np.float64)
rng=np.random.default_rng(4); _h=rng.random(1<<16); ss=lambda x,a,b:(lambda k:k*k*(3-2*k))(np.clip((x-a)/(b-a),0,1))
def noise(p,f,seed=0):
    q=p*f+100+seed*17.3; i=np.floor(q).astype(np.int64); t=q-i; t=t*t*(3-2*t); r=0
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1): h=_h[((i[:,0]+dx)*73856093^(i[:,1]+dy)*19349663^(i[:,2]+dz)*83492791)&0xffff]; r=r+h*(t[:,0] if dx else 1-t[:,0])*(t[:,1] if dy else 1-t[:,1])*(t[:,2] if dz else 1-t[:,2])
    return r*2-1
fbm=lambda p,f,n=3,seed=0: sum(noise(p,f*2**k,seed+k)*.5**k for k in range(n))
C=np.zeros((len(q),3)); R=np.full(len(q),.4); H=np.zeros(len(q)); lay=lambda c,k,t: c*(1-k[:,None])+np.asarray(t)*k[:,None]; n1,n2,n3=fbm(p3,260,3,1),fbm(p3,620,3,5),fbm(p3,120,2,9)
# lips and lining: raw red at the rim, black a finger deep
i=pt==1; c=lay(np.tile([.33,.026,.032],(len(q),1)),ss(n1,-.25,.45)*.85,[.115,.008,.013]); c=lay(c,ss(n2,.30,.7)*.35,[.50,.11,.10]); c=lay(c,ss(n3-.4*n2,.10,.45)*.7,[.060,.010,.012]); c=lay(c,ss(al,.40,.70),[.085,.010,.014]); c=lay(c,ss(al,.62,.86),[.010,.003,.004]); c=lay(c,(1-ss(al,.0,.17))*.55,[.16,.030,.028]); C[i]=c[i]; R[i]=(.30+.16*n2+.10*n1+.8*ss(al,.40,.62))[i]
i=pt==4; c=lay(np.tile([.30,.050,.052],(len(q),1)),ss(n1,-.1,.5)*.8,[.13,.014,.018]); c=lay(c,ss(n2,.2,.7)*.5,[.50,.20,.18]); C[i]=c[i]; R[i]=(.22+.1*n2)[i]
# teeth: brown and bloody at the root, old bone, darker cracks along them
i=pt==2; g=noise(p3*[1,1,.12],1500,20); c=lay(np.tile([.74,.655,.455],(len(q),1)),ss(n3,-.4,.5)*.5,[.60,.48,.28]); c=lay(c,ss(g,.30,.75)*.55,[.33,.22,.11]); c=lay(c,ss(al,.55,1.)*.45,[.80,.75,.60]); c=lay(c,(1-ss(al+.10*n2,.04,.46))*.85,[.30,.095,.050]); c=lay(c,ss(n1+.5*n3,.35,.75)*.55*(1-ss(al,.6,1)),[.30,.030,.030]); c=lay(c,ss(y-(-.0775),.002,.009)*.72,[.10,.035,.028]); C[i]=c[i]; R[i]=(.26+.12*n3)[i]
i=pt==3; c=lay(np.tile([.185,.115,.165],(len(q),1)),ss(n1,-.2,.6)*.6,[.09,.05,.095]); c=lay(c,ss(n2,.2,.6)*.4,[.30,.20,.25]); c=lay(c,ss(y,-.070,-.056)*.95,[.012,.006,.012]); C[i]=c[i]; R[i]=.62
# eyes: black and wet, only the ghost of an iris
i=pt==5; s=np.where(x>.007,1,-1); r=np.hypot(x-np.where(s>0,.0252,-.0108),z-np.where(s>0,.2768,.2766)); an=np.arctan2(z-.2767,x-np.where(s>0,.0252,-.0108)); ir=np.exp(-((r-.0029)/.0008)**2); c=np.tile([.022,.021,.028],(len(q),1)); c=lay(c,ir*(.55+.35*np.sin(an*23+3*n1)),[.235,.265,.300]); c=lay(c,(1-ss(r,.0014,.0022)),[.002,.002,.003]); c=lay(c,ss(r,.0040,.0060)*.8,[.035,.012,.014]); c=lay(c,(al>.02)*1.,[.016,.010,.012]); c=lay(c,(al>.02)*ss(n1,0,.5),[.060,.012,.014]); C[i]=c[i]; R[i]=.09+.86*(al[i]>.02)
i=pt==6; c=lay(np.tile([.40,.055,.060],(len(q),1)),ss(noise(p3*[1,1,.2],900,30),-.1,.6)*.7,[.19,.018,.024]); c=lay(c,ss(noise(p3*[1,1,.15],1300,31),.35,.8)*.6,[.62,.30,.25]); c=lay(c,ss(al,.6,1.)*.6,[.12,.012,.016]); C[i]=c[i]; R[i]=.27
i=pt==7; w=noise((p3@np.array([[.86,0,.5],[0,1,0],[-.5,0,.86]]).T)*[.22,1,1],520,40)+.5*n2; c=lay(np.tile([.155,.018,.024],(len(q),1)),ss(w,-.1,.7)*.85,[.34,.060,.058]); c=lay(c,ss(-w,.2,.8)*.8,[.035,.006,.010]); c=lay(c,ss(n3,.25,.6)*.55,[.40,.30,.21]); C[i]=c[i]; R[i]=.36
i=pt==8; g=noise(p3*[1,1,.1],430,50)+.6*noise(p3*[1,1,.3],950,51); c=lay(np.tile([.085,.007,.011],(len(q),1)),ss(g,-.1,.75),[.235,.022,.026]); c=lay(c,ss(-g,.05,.55),[.016,.003,.005]); c=lay(c,ss(g,.75,1.0)*.7,[.42,.17,.13]); C[i]=c[i]; R[i]=.85
col[ys,xs,:3]=np.clip(C,0,1); rgh[ys,xs,:3]=np.clip(R,.06,1)[:,None]; nrm[ys,xs,:3]=(.5,.5,1)
# ---- blood that has run into the stone round the mouth and along the tear
from mouthline import px,sd
for f in tr:      # faces of the new parts too thin to own a texel get their part's colour put down where they lie
    c8={1:(.20,.012,.018),4:(.16,.02,.022),8:(.085,.007,.011),5:(.016,.010,.012)}.get(int(part[f])); 
    if c8 is None: continue
    for k in ((1/3,1/3,1/3),(.8,.1,.1),(.1,.8,.1),(.1,.1,.8)):
        u_,v_=np.floor((U[f]*np.array(k)[:,None]).sum(0)*T).astype(int)
        for dy in (0,1,-1):
            for dx in (0,1,-1):
                if not MASK[v_+dy,u_+dx]: MASK[v_+dy,u_+dx]=True; col[v_+dy,u_+dx,:3]=c8; rgh[v_+dy,u_+dx,:3]=.3; nrm[v_+dy,u_+dx,:3]=(.5,.5,1)
near=np.where((part==0)&(np.abs(P[F].mean(1)[:,0]-.0069)<.036)&(P[F].mean(1)[:,1]<-.036)&(np.abs(P[F].mean(1)[:,2]-.232)<.034))[0]; at=paint(U[near],P[F[near]].astype(np.float32),T); on=cover(U[near],T)&(np.abs(at[...,:3]).sum(-1)>1e-6); ys,xs=np.where(on); p3=at[ys,xs][:,:3].astype(np.float64); D=np.concatenate([sd(q) for q in np.array_split(px(p3),max(1,len(p3)//20000))]); f1,f2=fbm(p3,300,4,60),fbm(p3*[1,1,.3],700,2,70)
cr=np.abs((p3[:,2]-.2440)-.212*(p3[:,1]+.0385)); side=np.where(p3[:,0]<.0069,ss(-p3[:,1],.070,.0765),1.); g=np.maximum(1-ss(D+7*f1,1,13),(1-ss(cr+.0022*f1,.0006,.0052))*side); drip=ss(f2,.15,.55)*(1-ss(D,8,46))*(p3[:,2]<.236)*.7; g=np.clip(np.maximum(g*.93,drip),0,1)
base=col[ys,xs,:3]; tgt=np.stack([np.full(len(g),.16),np.full(len(g),.014),np.full(len(g),.018)],1)*(1+.5*f2)[:,None]; tgt=tgt*(1-.7*ss(cr,.0022,.0004)*(D>3)*side)[:,None]; col[ys,xs,:3]=np.clip(base*(1-g)[:,None]+tgt*g[:,None],0,1); rgh[ys,xs,:3]=rgh[ys,xs,:3]*(1-g)[:,None]+(.34+.12*f1)[:,None]*g[:,None]
grow(col,MASK,(.2,.18,.16,1)); grow(rgh,MASK,(.8,.8,.8,1)); grow(nrm,MASK,(.5,.5,1,1)); print('wild normals',round(float(wild.mean()),4))
tx={}
for n,px,c in (('col',col,1),('nrm',nrm,0),('rough',rgh,0)):
    im=bpy.data.images.new(n,T,T); im.colorspace_settings.name='sRGB' if c else 'Non-Color'; px[...,3]=1; im.pixels.foreach_set(px.astype(np.float32).ravel()); im.filepath_raw=out.replace('.blend',f'_{n}.png'); im.file_format='PNG'; im.save(); im.pack(); t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; tx[n]=t
nt.links.new(tx['col'].outputs[0],bs.inputs['Base Color']); k=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tx['nrm'].outputs[0],k.inputs['Color']); nt.links.new(k.outputs[0],bs.inputs['Normal']); nt.links.new(tx['rough'].outputs[0],bs.inputs['Roughness']); bs.inputs['Metallic'].default_value=0; mt.use_backface_culling=True
bpy.data.objects.remove(hi,do_unlink=True); bpy.data.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=out); print('BAKED',len(F))
