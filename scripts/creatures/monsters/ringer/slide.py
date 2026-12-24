# blender -b --factory-startup -P slide.py -- built.blend clip,clip : slide of the planted foot only. For each frame the lower foot counts when it is moving back with the ground
import bpy,sys,json,numpy as np
a=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); sys.path.insert(0,'/root/lib/motion-kit'); import motion as M
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); m=next(o for o in bpy.data.objects if o.type=='MESH' and not o.name.endswith('_lod')); r=M.Rig(arm,m); sp=json.loads(arm['hollow'])['speeds']
for c in a[1].split(','):
    P=r.take(c); W=P.world(); n=P.n-1; per=[]; Z=[]
    for s in 'lr':
        S=P.skin(('foot_'+s,'ball_'+s),W)[:n]; z=S[...,2].min(1); g=S[...,2]<z[:,None]+.012; vy=(np.roll(S,-1,0)-np.roll(S,1,0))[...,1]*15; v=np.array([np.median(vy[f][g[f]]) for f in range(n)]); per.append(v); Z.append(z)
    v=np.array(per); Z=np.array(Z); low=Z.argmin(0); f=np.arange(n); e=np.abs(v-sp[c]); on=Z.min(0)<.02; best=e[low,f]; best=np.where((np.abs(Z[0]-Z[1])<.02), e.min(0), best)
    print('SLIDE',c,'of',n,'frames on the ground',int(on.sum()),'mean',round(float(best[on].mean()),3),'median',round(float(np.median(best[on])),3),'max',round(float(best[on].max()),2),'m/s; highest gap under the lower foot',round(float(Z.min(0).max()),3))
