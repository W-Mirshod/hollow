import bpy,sys
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='full.glb')
for i in bpy.data.images: i.filepath_raw='/root/m/mourner/w/'+i.name+'.png'; i.file_format='PNG'; i.save(); print('IMG',i.name,i.size[:])
