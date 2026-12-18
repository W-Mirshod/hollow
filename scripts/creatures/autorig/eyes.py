import bpy, sys, numpy as np, json
a = sys.argv[sys.argv.index('--') + 1:]
rect = [float(x) for x in a[0].split(',')]   # x,y,w,h in atlas pixels
W, H = float(a[1]), float(a[2])
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE' and 'hollow' in o)
m = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name == json.loads(arm['hollow'])['creature'])
me = m.data
uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
x0, y0, w, h = rect[0] / W, rect[1] / H, rect[2] / W, rect[3] / H
sel = (uv[:, 0] >= x0) & (uv[:, 0] <= x0 + w) & (uv[:, 1] >= y0) & (uv[:, 1] <= y0 + h)
vi = np.unique(lv[sel])
co = np.array([tuple(m.matrix_world @ me.vertices[i].co) for i in vi])
hb = arm.data.bones[a[3]]; hp = arm.matrix_world @ hb.head_local
print('EYEVERTS', len(vi), 'bbox', co.min(0).round(3).tolist(), co.max(0).round(3).tolist())
for side, s in (('L', co[:, 0] > hp.x), ('R', co[:, 0] <= hp.x)):
    c = (co[s].min(0) + co[s].max(0)) / 2
    print('EYE', side, c.round(4).tolist(), 'rel head (blender)', (c - np.array(hp)).round(4).tolist())
print('HEADPOS', [round(x, 4) for x in hp])
