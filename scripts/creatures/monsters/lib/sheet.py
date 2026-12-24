# blender -b --factory-startup -P sheet.py -- model.glb out.jpg x,y,z,size [x,y,z,size:az] : the finished game mesh of a wide body, lit, normal map on:
# front, three-quarter, side / back, face close-up, one more detail. (kit/render.py frames standing bodies and cuts wings off.) x,y,z in Blender axes, facing -Y.
import bpy, sys, os, math, numpy as np
from mathutils import Vector
src, out, *cl = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene
for o in S.objects:
    if o.type == 'MESH' and '_lod' in o.name: o.hide_render = True
    if o.type == 'ARMATURE': o.animation_data_clear(); [setattr(b, 'matrix_basis', b.matrix_basis.Identity(4)) for b in o.pose.bones]; o.data.pose_position = 'REST'
bpy.context.view_layer.update(); ms = [o for o in S.objects if o.type == 'MESH' and not o.hide_render]; vs = [o.matrix_world @ Vector(c) for o in ms for c in o.bound_box]; lo = Vector(map(min, zip(*vs))); hi = Vector(map(max, zip(*vs))); c = (lo + hi) / 2; H = hi.z - lo.z; W = max(hi.x - lo.x, H); print('BOX', lo[:], hi[:])
S.render.engine = 'CYCLES'; S.cycles.samples = int(os.environ.get('SPP', 14)); S.cycles.use_denoising = True; S.cycles.device = 'CPU'; S.view_settings.view_transform = 'AgX'; w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.32, .34, .36, 1); bg.inputs[1].default_value = .7
def light(p, e, s): d = bpy.data.lights.new('l', 'AREA'); d.energy = e * H * H; d.size = s * H; o = bpy.data.objects.new('l', d); S.collection.objects.link(o); o.location = c + Vector(p) * H; o.rotation_euler = (c - o.location).to_track_quat('-Z', 'Y').to_euler()
light((-1.4, -1.8, 1.2), 80, 1); light((1.8, -1, .3), 28, 1.2); light((.6, 2, 1.2), 70, .8); light((-1.5, 1.5, .4), 28, 1)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; cam.lens = 85; N = int(os.environ.get('CELL', 800)); S.render.resolution_x = S.render.resolution_y = N; S.render.image_settings.file_format = 'PNG'
V = [(0, c, W), (38, c, W), (90, c, W), (180, c, W)]
for q in cl: p, _, az = q.partition(':'); x, y, z, s = map(float, p.split(',')); V.append((float(az or 0), Vector((x, y, z)), s))
im = []
for az, t, s in V:
    r = math.radians(az); d = s * 1.05 * 85 / 36; co.location = t + Vector((math.sin(r), -math.cos(r), .05)) * d; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = bpy.app.tempdir + 'v.png'; bpy.ops.render.render(write_still=True)
    i = bpy.data.images.load(S.render.filepath); a = np.empty(N * N * 4, np.float32); i.pixels.foreach_get(a); im.append(a.reshape(N, N, 4)[..., :3]); bpy.data.images.remove(i)
while len(im) % 3: im.append(np.ones_like(im[0]) * .5)
g = np.vstack([np.hstack(im[k:k + 3]) for k in range(0, len(im), 3)][::-1]); i = bpy.data.images.new('s', g.shape[1], g.shape[0]); i.pixels.foreach_set(np.dstack([g, np.ones(g.shape[:2], np.float32)]).ravel()); i.filepath_raw = os.path.abspath(out); i.file_format = 'JPEG'; S.render.image_settings.quality = 92; i.save()
