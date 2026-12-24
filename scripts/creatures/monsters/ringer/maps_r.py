# maps.py for a body with metal on it (the bell): its colour is read without the metal, and the roughness / metal map is kept
# blender -b -P maps.py -- model.glb outdir texsize : generator-camera passes + texture-space position/normal
import bpy, sys, math, numpy as np, os

g, o, T = sys.argv[sys.argv.index('--') + 1 :]
T = int(T)
os.makedirs(o, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=g)
S = bpy.context.scene
ms = [x for x in S.objects if x.type == 'MESH']
assert len(ms) == 1
m = ms[0]
bpy.context.view_layer.objects.active = m
m.select_set(True)
bpy.ops.object.transform_apply()


def px(i):
    a = np.empty(i.size[0] * i.size[1] * 4, np.float32)
    i.pixels.foreach_get(a)
    return a.reshape(i.size[1], i.size[0], 4)[::-1]


for i in bpy.data.images:
    print('IMG', i.name, i.size[:], i.colorspace_settings.name)
for q in m.data.materials[0].node_tree.nodes:   # metal has no diffuse colour: a bell would come out black
    if q.type == 'BSDF_PRINCIPLED': [m.data.materials[0].node_tree.links.remove(l) for l in list(q.inputs['Metallic'].links)]; q.inputs['Metallic'].default_value = 0
for q in bpy.data.images:
    if q.colorspace_settings.name != 'sRGB': np.save(o + '/mr.npy', (px(q)[..., 1:3] * 255).astype(np.uint8))
S.render.engine = 'CYCLES'
S.cycles.device = 'CPU'
S.cycles.samples = 1
S.cycles.use_denoising = False
S.cycles.pixel_filter_type = 'BOX'
S.render.film_transparent = True
cam = bpy.data.cameras.new('c')
co = bpy.data.objects.new('c', cam)
S.collection.objects.link(co)
S.camera = co
cam.sensor_width = 36
cam.lens = 18 / math.tan(math.radians(15))
cam.clip_start = 0.01
S.render.resolution_x = S.render.resolution_y = 2048
vl = S.view_layers[0]
vl.use_pass_diffuse_color = vl.use_pass_position = vl.use_pass_normal = True
vl.use_pass_glossy_color = True
S.use_nodes = True
nt = S.node_tree
rl = nt.nodes.new('CompositorNodeRLayers')
for d, r in (('front', 0), ('back', math.pi)):
    co.location = (1.8660254 * math.sin(r), -1.8660254 * math.cos(r), 0)
    co.rotation_euler = (math.pi / 2, 0, r)
    fo = nt.nodes.new('CompositorNodeOutputFile')
    fo.base_path = o
    fo.format.file_format = 'OPEN_EXR'
    fo.format.color_depth = '32'
    fo.file_slots.clear()
    for k in ('DiffCol', 'Position', 'Normal'):
        fo.file_slots.new(f'{d}_{k}_')
        nt.links.new(rl.outputs[k], fo.inputs[f'{d}_{k}_'])
    S.frame_set(1)
    bpy.ops.render.render()
    nt.nodes.remove(fo)
    for k in ('DiffCol', 'Position', 'Normal'):
        np.save(f'{o}/{d}_{k}.npy', px(bpy.data.images.load(f'{o}/{d}_{k}_0001.exr'))[..., :3].astype(np.float32))
mat = m.data.materials[0]
n = mat.node_tree
for k in ('POSITION', 'NORMAL'):
    im = bpy.data.images.new(k, T, T, float_buffer=True, alpha=True)
    im.colorspace_settings.name = 'Non-Color'
    im.generated_color = (0, 0, 0, 0)
    t = n.nodes.new('ShaderNodeTexImage')
    t.image = im
    n.nodes.active = t
    for x in n.nodes:
        x.select = x == t
    S.render.bake.normal_space = 'OBJECT'
    bpy.ops.object.bake(type=k, margin=0, use_clear=True, **({'normal_space': 'OBJECT'} if k == 'NORMAL' else {}))
    np.save(f'{o}/{k}.npy', px(im).astype(np.float32))
