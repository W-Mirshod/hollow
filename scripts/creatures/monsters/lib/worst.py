# blender -b --factory-startup -P worst.py -- built.blend [near|lod] : where skin stretches most, per clip (edges over 1.5 cm at rest, or drawn out past 6 cm)
import bpy,sys,json,numpy as np
a=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); sys.path.insert(0,'/root/lib/motion-kit'); import motion as M
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); lod=len(a)>1 and a[1]=='lod'; m=next(o for o in bpy.data.objects if o.type=='MESH' and o.name.endswith('_lod')==lod); r=M.Rig(arm,m); me=m.data
E=np.empty(len(me.edges)*2,np.int32); me.edges.foreach_get('vertices',E); E=E.reshape(-1,2); L0=np.linalg.norm(r.V[E[:,0]]-r.V[E[:,1]],axis=1); T=.12
for act in bpy.data.actions:
    P=r.take(act.name); S=P.skin(); L=np.linalg.norm(S[:,E[:,0]]-S[:,E[:,1]],axis=2); add=L-L0; k=L/np.maximum(L0,.02); k=np.where(L>.05,k,1); mx=k.max(0); w=np.argsort(-mx)[:300]; out=[]; seen=[]
    for i in w:
        c=r.V[E[i]].mean(0)
        if any(np.linalg.norm(c-s)<T for s in seen): continue
        seen.append(c); f=int(k[:,i].argmax()); out.append(f'{mx[i]:.1f}x +{add[f,i]*100:.0f}cm f{f} at {c.round(2).tolist()} {r.own[E[i,0]]}/{r.own[E[i,1]]}')
        if len(out)>=4: break
    print('WORST',act.name,'edges over 2x:',int((mx>2).sum()),'|',' | '.join(out))
