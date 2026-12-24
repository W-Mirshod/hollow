# finish.py without the zombies' parts, plus the roughness and height maps of skin_d.py: shadow in the hollows, relief from the picture
# blender -b -P finish.py -- in.glb mapsdir base.png out.glb [hole=x0,x1,z0,z1] [hair=zmin] [strands=N]
import bpy, os, sys, math, random, numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

a = sys.argv[sys.argv.index('--') + 1 :]
o = a[1]
kw = dict(x.split('=') for x in a[4:])
random.seed(4)
rng = np.random.default_rng(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
S = bpy.context.scene
m = [x for x in S.objects if x.type == 'MESH'][0]
bpy.context.view_layer.objects.active = m
m.select_set(True)
bpy.ops.object.transform_apply()
me = m.data
mat = me.materials[0]
nt = mat.node_tree
bs = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'][0]
img = bpy.data.images.load(a[2])
T = img.size[0]
t = nt.nodes.new('ShaderNodeTexImage')
t.image = img
nt.links.new(t.outputs['Color'], bs.inputs['Base Color'])


def newmat(n, c, r, im=None):
    k = bpy.data.materials.new(n)
    k.use_nodes = True
    b = k.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = r
    if im is not None:
        x = k.node_tree.nodes.new('ShaderNodeTexImage')
        x.image = im
        k.node_tree.links.new(x.outputs['Color'], b.inputs['Base Color'])
    return k


def mk(name, v, f, mt, uv=None, smooth=True):
    d = bpy.data.meshes.new(name)
    d.from_pydata(v, [], f)
    d.materials.append(mt)
    d.polygons.foreach_set('use_smooth', [smooth] * len(d.polygons))
    if uv is not None:
        l = d.uv_layers.new(name='UVMap')
        li = np.empty(len(d.loops), np.int32)
        d.loops.foreach_get('vertex_index', li)
        l.data.foreach_set('uv', np.asarray(uv, np.float32)[li].ravel())
    ob = bpy.data.objects.new(name, d)
    S.collection.objects.link(ob)
    return ob


extra = []
# deep hollows go dark: ambient occlusion baked into the colour where almost no light reaches
S.render.engine = 'CYCLES'
S.cycles.samples = 16
S.cycles.device = 'CPU'
wd = bpy.data.worlds.new('w')
S.world = wd
wd.light_settings.distance = 0.16
for k in extra:
    if k.name == 'back_inner':
        q = k.data.materials[0].node_tree.nodes['Principled BSDF']
        q.inputs['Base Color'].default_value = (0.004, 0.001, 0.001, 1)
        q.inputs['Roughness'].default_value = 1
        q.inputs['Specular IOR Level'].default_value = 0
ai = bpy.data.images.new('ao', 2048, 2048)
ai.colorspace_settings.name = 'Non-Color'
an = nt.nodes.new('ShaderNodeTexImage')
an.image = ai
for x in nt.nodes:
    x.select = x == an
nt.nodes.active = an
bpy.ops.object.select_all(action='DESELECT')
m.select_set(True)
bpy.context.view_layer.objects.active = m
bpy.ops.object.bake(type='AO', margin=4)
AO = np.empty(2048 * 2048 * 4, np.float32)
ai.pixels.foreach_get(AO)
AO = AO.reshape(2048, 2048, 4)[..., 0]
AO = (AO + np.roll(AO, 1, 0) + np.roll(AO, 1, 1) + np.roll(AO, (1, 1), (0, 1))) / 4
AO = np.repeat(np.repeat(AO, T // 2048, 0), T // 2048, 1)
q = np.clip((AO - 0.05) / 0.33, 0, 1)
q = 0.03 + 0.97 * q * q * (3 - 2 * q)
wi = bpy.data.images.load(o + '/weight.png')
wi.colorspace_settings.name = 'Non-Color'
WW = np.empty(T * T * 4, np.float32)
wi.pixels.foreach_get(WW)
WW = WW.reshape(T, T, 4)[..., 0]
q = q + (1 - q) * WW  # the picture already holds its own shadows
B = np.empty(T * T * 4, np.float32)
img.pixels.foreach_get(B)
B = B.reshape(T, T, 4)
B[..., :3] *= q[..., None]
img.pixels.foreach_set(B.ravel()); img.update(); img.filepath_raw = o + '/base3.png'; img.file_format = 'PNG'; img.save()
# fine relief from the picture: bump -> baked tangent normal map
S.render.engine = 'CYCLES'
S.cycles.samples = 4
S.cycles.device = 'CPU'
b = nt.nodes.new('ShaderNodeBump')
b.inputs['Strength'].default_value = 0.55
b.inputs['Distance'].default_value = 0.0016
bw = nt.nodes.new('ShaderNodeRGBToBW')
nt.links.new(t.outputs['Color'], bw.inputs[0])
nt.links.new(bw.outputs[0], b.inputs['Height'])
hi_ = bpy.data.images.load(o + '/high.png'); hi_.colorspace_settings.name = 'Non-Color'; ht = nt.nodes.new('ShaderNodeTexImage'); ht.image = hi_; b0 = nt.nodes.new('ShaderNodeBump'); b0.inputs['Strength'].default_value = 1.0; b0.inputs['Distance'].default_value = 0.0022; nt.links.new(ht.outputs[0], b0.inputs['Height']); nt.links.new(b0.outputs[0], b.inputs['Normal'])
old = [l.from_socket for l in bs.inputs['Normal'].links]
nt.links.new(b.outputs[0], bs.inputs['Normal'])
im = bpy.data.images.new('nrm', T, T)
im.colorspace_settings.name = 'Non-Color'
tn = nt.nodes.new('ShaderNodeTexImage')
tn.image = im
for x in nt.nodes:
    x.select = x == tn
nt.nodes.active = tn
bpy.ops.object.select_all(action='DESELECT')
m.select_set(True)
bpy.context.view_layer.objects.active = m
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
bpy.ops.object.bake(type='NORMAL', margin=6)
im.filepath_raw = o + '/normal.png'
im.file_format = 'PNG'
im.save()
[nt.links.remove(l) for k in ('Metallic', 'Roughness') for l in list(bs.inputs[k].links)]; bs.inputs['Metallic'].default_value = 0; ri = bpy.data.images.load(o + '/rough.png'); ri.colorspace_settings.name = 'Non-Color'; rt = nt.nodes.new('ShaderNodeTexImage'); rt.image = ri; sc = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(rt.outputs[0], sc.inputs[0]); nt.links.new(sc.outputs['Green'], bs.inputs['Roughness'])
nm = nt.nodes.new('ShaderNodeNormalMap')
nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
nt.links.new(nm.outputs[0], bs.inputs['Normal'])
print('TRIS', sum(sum(len(p.vertices) - 2 for p in x.data.polygons) for x in S.objects if x.type == 'MESH'))
bpy.ops.export_scene.gltf(filepath=a[3], export_image_format='JPEG', export_jpeg_quality=94, export_tangents=False)
