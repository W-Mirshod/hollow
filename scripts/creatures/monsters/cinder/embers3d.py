# blender -b baked.blend -P embers3d.py -- out.blend [amount] : the picture only shows its front, so the cracks on its back and sides are lit here,
# on the texture itself: thin dark cracks in the char, in patches that run round the body (3D noise), hottest up the spine and over the hips.
import bpy, sys, os, tempfile, subprocess, numpy as np
out, *k = sys.argv[sys.argv.index('--') + 1 :]; k = k[0] if k else '1'; L = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons)); nt = L.data.materials[0].node_tree; bs = nt.nodes['Principled BSDF']
S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 1; b = S.render.bake; b.use_selected_to_active = False; b.margin = 6; T = 1024; d = tempfile.mkdtemp()
src = lambda s: bs.inputs[s].links[0].from_node; ci, gi = src('Base Color').image, src('Emission Color').image
bpy.ops.object.select_all(action='DESELECT'); L.select_set(True); bpy.context.view_layer.objects.active = L; t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t; A = {}
for what in ('POSITION', 'NORMAL'):
    im = bpy.data.images.new(what, T, T, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; t.image = im; bpy.ops.object.bake(type=what, **({'normal_space': 'OBJECT'} if what == 'NORMAL' else {})); q = np.empty(T * T * 4, np.float32); im.pixels.foreach_get(q); A[what] = q.reshape(T, T, 4)[..., :3]
nt.nodes.remove(t); n = ci.size[0]
for nm, i in (('c', ci), ('g', gi)): q = np.empty(n * n * 4, np.float32); i.pixels.foreach_get(q); A[nm] = q.reshape(n, n, 4)[..., :3]
np.savez(d + '/in.npz', **A); here = os.path.dirname(os.path.abspath(__file__)); print(subprocess.run(['python3', '-I', here + '/embers3d_np.py', d, k], capture_output=True, text=True)); R = np.load(d + '/out.npz')
for nm, i in (('c', ci), ('g', gi)): q = np.ones((n, n, 4), np.float32); q[..., :3] = R[nm]; i.pixels.foreach_set(q.ravel()); i.update(); i.pack()
bpy.ops.wm.save_as_mainfile(filepath=out)
