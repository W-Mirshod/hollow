# blender -b --factory-startup -P lie.py -- clips.blend [frames] : death: which part touches the floor in each frame, and how high each part's lowest skin lies in the last
import bpy,sys,numpy as np
a=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); sys.path.insert(0,'/root/lib/motion-kit'); import motion as M
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); m=next(o for o in bpy.data.objects if o.type=='MESH' and not o.name.endswith('_lod')); r=M.Rig(arm,m); P=r.take('death'); S=P.skin()[...,2]; low={b:S[:,r.own==b].min(1) for b in r.names if (r.own==b).any()}
for f in range(0,P.n,3): o=sorted(low,key=lambda b:low[b][f])[:3]; print('LIE',f,[(b,round(float(low[b][f]),2)) for b in o],'body',round(min(float(low[b][f]) for b in low if b.startswith(('spine','pelvis','Head'))),2))
print('LIE last',{b:round(float(low[b][-1]),2) for b in low},'top',S[-1].max().round(2))
