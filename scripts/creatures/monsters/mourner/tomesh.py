# blender -b --factory-startup -P tomesh.py -- in.npz out.blend : points, triangles, UVs with the full model's own material
import bpy,sys,numpy as np
a=sys.argv[sys.argv.index('--')+1:]; d=np.load(a[0])
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='full.glb'); m=next(o for o in bpy.context.scene.objects if o.type=='MESH'); mat=m.data.materials[0]

if len(a)>2:   # own colour and roughness
    nt=mat.node_tree; bs=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'); ic=bs.inputs['Base Color'].links[0].from_node; im=bpy.data.images.load(a[2]); im.colorspace_settings.name='sRGB'; ic.image=im
    r=nt.nodes.new('ShaderNodeTexImage'); r.image=bpy.data.images.load(a[3]); r.image.colorspace_settings.name='Non-Color'; nt.links.new(r.outputs['Color'],bs.inputs['Roughness']); [nt.links.remove(l) for l in list(bs.inputs['Metallic'].links)]; bs.inputs['Metallic'].default_value=0
P,F,U=d['P'].astype(np.float32),d['F'].astype(np.int32),d['U'].astype(np.float32); me=bpy.data.meshes.new('body'); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,3)); me.polygons.foreach_set('loop_total',np.full(len(F),3)); me.update(calc_edges=True); me.uv_layers.new(name='UVMap').data.foreach_set('uv',U.ravel()); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.materials.append(mat); print('valid',me.validate())
o=bpy.data.objects.new('hi_body',me); bpy.context.scene.collection.objects.link(o)
for x in list(bpy.data.objects):
    if x!=o: bpy.data.objects.remove(x,do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=a[1])
