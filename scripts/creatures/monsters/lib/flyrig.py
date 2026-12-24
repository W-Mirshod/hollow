# blender -b baked.blend --factory-startup -P flyrig.py -- joints.json out_rig.blend : skeleton and skin weights for a flyer.
# joints.json: {"<joint>": [x, y, z], ..., "_opt": {"bones": [[name, head, tail, parent, reach], ...], "voxel": .011, "sharp": 6, "smooth": 3}}
# (reach is optional: how far the bone holds on, 1 by default). Joints "<name>_l" are mirrored to "_r" when that one is missing.
import bpy, sys, os, json, subprocess, numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; J = json.load(open(a[0])); opt = J.pop('_opt'); HERE = os.path.dirname(os.path.abspath(__file__))
for k in list(J):
    if k.endswith('_l') and k[:-2] + '_r' not in J: x, y, z = J[k]; J[k[:-2] + '_r'] = [-x, y, z]
body = max((o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('hi_')), key=lambda o: len(o.data.polygons)); body.name = 'body'; me = body.data
for o in list(bpy.data.objects):
    if o != body: bpy.data.objects.remove(o, do_unlink=True)
P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); me.calc_loop_triangles(); F = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F)
ad = bpy.data.armatures.new('rig'); arm = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(arm); bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT'); eb = {}; reach = []
for n, h, t, p, *r in opt['bones']:
    b = ad.edit_bones.new(n); b.head = Vector(J[h]); b.tail = Vector(J[t]); b.align_roll(Vector((0, -1, 0)) if abs((b.tail - b.head).normalized().y) < .9 else Vector((0, 0, 1)))
    if p: b.parent = eb[p]
    eb[n] = b; reach.append(r[0] if r else 1)
bpy.ops.object.mode_set(mode='OBJECT'); names = [b[0] for b in opt['bones']]; H = np.array([J[b[1]] for b in opt['bones']]); T = np.array([J[b[2]] for b in opt['bones']]); t = a[1] + '.bind'
np.savez(t + '.npz', P=P, F=F.reshape(-1, 3), H=H, T=T, R=np.array(reach, float), h=opt.get('voxel', .011), k=opt.get('sharp', 6), smooth=opt.get('smooth', 3))
r = subprocess.run(['python3', '-I', HERE + '/geobind.py', t + '.npz', t + '.npy'], capture_output=True, text=True, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}); print(r.stdout, r.stderr[-800:]); W = np.load(t + '.npy')
# masks: a jaw is no limb, it is the lower front of a head. {"bone": "jaw", "from": "Head", "z": [all of it below, none above], "y": [all in front of, none behind]}:
# that share of what "from" holds goes to "bone", with a soft edge between the two values (metres, z up, -y front).
for m in opt.get('masks', []):
    f = np.ones(len(P))
    for ax, i in (('x', 0), ('y', 1), ('z', 2)):
        if ax in m: a0, a1 = m[ax]; t = np.clip((P[:, i] - a1) / (a0 - a1), 0, 1); f *= t * t * (3 - 2 * t)
    i, j = names.index(m['bone']), names.index(m['from']); mv = W[:, j] * f; W[:, i] += mv; W[:, j] -= mv; keep = np.argsort(-W, 1)[:, :4]; o = np.zeros_like(W); np.put_along_axis(o, keep, np.take_along_axis(W, keep, 1), 1); W = o / o.sum(1, keepdims=True)
body.vertex_groups.clear(); g = [body.vertex_groups.new(name=n) for n in names]
for b in range(len(names)):
    for v in np.where(W[:, b] > 0)[0]: g[b].add([int(v)], float(W[v, b]), 'REPLACE')
body.parent = arm; body.modifiers.clear(); body.modifiers.new('Armature', 'ARMATURE').object = arm
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a[1])); print('[flyrig]', len(names), 'bones', len(P), 'verts')
