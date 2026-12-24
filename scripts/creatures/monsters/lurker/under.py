# blender -b built.blend -P under.py -- clip t t t : which bones' skin is lowest, and how high the body lies
import bpy, sys, numpy as np
a = sys.argv[sys.argv.index('--')+1:]; o = max((o for o in bpy.data.objects if o.type=='MESH' and not o.name.endswith('_lod')), key=lambda o: len(o.data.polygons)); arm=next(x for x in bpy.data.objects if x.type=='ARMATURE'); S=bpy.context.scene
gn=[g.name for g in o.vertex_groups]; dom=[]
for v in o.data.vertices: g=max(v.groups,key=lambda g:g.weight); dom.append(gn[g.group])
dom=np.array(dom); ad=arm.animation_data; [ad.nla_tracks.remove(t) for t in list(ad.nla_tracks)]; act=bpy.data.actions[a[0]]; ad.action=act; ad.action_slot=act.slots[0]
for t in a[1:]:
    S.frame_set(int(round(float(t)*30))); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); z=np.array([(o.matrix_world@v.co).z for v in m.vertices]); e.to_mesh_clear()
    r=sorted(((round(float(z[dom==b].min()),3),b) for b in set(dom))); print('UNDER',a[0],t,r[:9])
