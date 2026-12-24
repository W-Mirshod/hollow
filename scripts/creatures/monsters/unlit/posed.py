import bpy, sys
a=sys.argv[sys.argv.index('--')+1:]
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); ad=arm.animation_data
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for o in list(bpy.data.objects):
    if o.type=='MESH' and o.name.endswith('_lod'): bpy.data.objects.remove(o, do_unlink=True)
act=bpy.data.actions[a[0]]; ad.action=act; ad.action_slot=act.slots[0]; bpy.context.scene.frame_set(int(a[1])); bpy.ops.wm.save_as_mainfile(filepath=a[2])
