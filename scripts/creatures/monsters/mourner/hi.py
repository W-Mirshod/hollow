# blender -b --factory-startup -P hi.py -- g3.npz hi.blend base.png rough.png : the full model with its paint, and fine relief baked from the paint
import bpy,sys,os,numpy as np
exec(open('tomesh.py').read().split("bpy.ops.wm.save_as_mainfile")[0]); T=im.size[0]; S=bpy.context.scene
S.render.engine='CYCLES'; S.cycles.samples=4; S.cycles.device='CPU'
for l in list(bs.inputs['Normal'].links): nt.links.remove(l)
bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.6; bu.inputs['Distance'].default_value=.0016; bw=nt.nodes.new('ShaderNodeRGBToBW'); nt.links.new(ic.outputs['Color'],bw.inputs[0]); nt.links.new(bw.outputs[0],bu.inputs['Height']); nt.links.new(bu.outputs[0],bs.inputs['Normal'])
nm=bpy.data.images.new('nrm_p',T,T); nm.colorspace_settings.name='Non-Color'; tn=nt.nodes.new('ShaderNodeTexImage'); tn.image=nm
for x in nt.nodes: x.select=x==tn
nt.nodes.active=tn; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.bake(type='NORMAL',margin=6)
q=np.empty(T*T*4,np.float32); nm.pixels.foreach_get(q); q=q.reshape(-1,4); bad=q[:,2]<.55; q[bad,:3]=(.5,.5,1); nm.pixels.foreach_set(q.ravel()); print('RELIEF dead spots',bad.mean()); nm.filepath_raw=os.path.abspath('w/nrm_p.png'); nm.file_format='PNG'; nm.save()
k=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs[0],k.inputs['Color']); nt.links.new(k.outputs[0],bs.inputs['Normal'])
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a[1]))
