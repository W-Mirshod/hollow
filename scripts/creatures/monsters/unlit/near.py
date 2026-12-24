import bpy, sys
bpy.ops.wm.open_mainfile(filepath='/root/m/unlit/rig.blend')
for o in list(bpy.data.objects):
    if o.type=='MESH' and o.name.endswith('_lod'): bpy.data.objects.remove(o, do_unlink=True)
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); arm.animation_data_clear()
for b in arm.pose.bones: b.matrix_basis.identity()
bpy.ops.export_scene.gltf(filepath='/root/m/unlit/w/near.glb', export_animations=False)
