# blender -b --factory-startup -P clay.py -- model.glb out.jpg [views az:el:zoom:x:z,...] [size] [color=TEXTURE|MATERIAL] : quick looks at a shape
import bpy, sys, math, os, numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True)
if a[0].endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a[0]))
else: bpy.ops.import_scene.gltf(filepath=a[0])
V = a[2] if len(a) > 2 else '0:0:1,35:5:1,90:0:1,180:0:1'; N = int(a[3]) if len(a) > 3 else 600; col = a[4] if len(a) > 4 else 'MATERIAL'; S = bpy.context.scene
ms = [o for o in S.objects if o.type == 'MESH']; hide = os.environ.get('HIDE'); 
if hide: [setattr(o, 'hide_render', True) for o in ms if o.name.startswith(hide)]; ms = [o for o in ms if not o.name.startswith(hide)]
for o in ms: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
vs = [o.matrix_world @ Vector(c) for o in ms for c in o.bound_box]; lo = Vector(map(min, zip(*vs))); hi = Vector(map(max, zip(*vs))); c = (lo + hi) / 2; R = max(hi - lo) * 1.05; print('BOX', [round(x, 3) for x in (*lo, *hi)], 'faces', sum(len(o.data.polygons) for o in ms))
S.render.engine = 'BLENDER_WORKBENCH'; sh = S.display.shading; sh.light = 'STUDIO'; sh.color_type = col; sh.show_cavity = True; sh.cavity_type = 'BOTH'; sh.show_shadows = False; S.display.render_aa = '8'; S.view_settings.view_transform = 'Standard'; wd = bpy.data.worlds.new('w'); wd.color = (.32, .34, .37); S.world = wd; sh.background_type = 'WORLD'
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; cam.clip_end = R * 9; S.render.resolution_x = S.render.resolution_y = N; S.render.image_settings.file_format = 'PNG'; row = []
for v in V.split(','):
    p = [float(x) for x in v.split(':')]; az, el, zo = math.radians(p[0]), math.radians(p[1]), p[2]; t = Vector((p[3] if len(p) > 3 else c.x, c.y, p[4] if len(p) > 4 else c.z)); cam.ortho_scale = R / zo
    co.location = t + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * R * 3; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = bpy.app.tempdir + 'f.png'; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(S.render.filepath); px = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(px); row.append(px.reshape(N, N, 4)[::-1, :, :3]); bpy.data.images.remove(im)
k = int(os.environ.get('COLS', len(row))); row += [np.ones_like(row[0])] * (-len(row) % k); g = np.vstack([np.hstack(row[i:i + k]) for i in range(0, len(row), k)]); im = bpy.data.images.new('s', g.shape[1], g.shape[0]); im.pixels.foreach_set(np.dstack([g, np.ones(g.shape[:2])])[::-1].astype(np.float32).ravel()); im.filepath_raw = os.path.abspath(a[1]); im.file_format = 'JPEG'; im.save()
