# blender -b built.blend -P lowz.py -- clip,clip : lowest point a frame (stone only) and the block it belongs to
import bpy, sys, numpy as np
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); m=bpy.data.objects['mourner']; ad=arm.animation_data or arm.animation_data_create(); gn={g.index:g.name for g in m.vertex_groups}; own=np.array([gn[max(v.groups,key=lambda g:g.weight).group] for v in m.data.vertices])
for c in sys.argv[sys.argv.index('--')+1].split(','):
    a=bpy.data.actions[c]; ad.action=a; ad.action_slot=a.slots[0]; out=[]
    for f in range(0,int(a.frame_range[1])+1):
        bpy.context.scene.frame_set(f); e=m.evaluated_get(bpy.context.evaluated_depsgraph_get()); P=np.empty(len(own)*3,np.float32); e.data.vertices.foreach_get('co',P); z=P.reshape(-1,3)[:,2]; lo={k:z[own==k].min() for k in set(own) if not k.startswith('sinew')}; k=sorted(lo,key=lo.get)[:3]; out.append(f'{f}:'+' '.join(f'{q}{lo[q]:+.2f}' for q in k))
    print('LOW',c,' | '.join(out))
