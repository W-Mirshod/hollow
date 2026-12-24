# blender -b --factory-startup -P rig_unlit.py -- <baked.blend> <joints.json> <out.blend> : skeleton and weights (autorig.py), then what this body needs besides:
# the two halves of the face on their own bones, every tooth moving as one piece, the second arms kept off the ribs, the ribcage kept stiff.
import bpy, bmesh, sys, os, json, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import kdtree
baked, jf, out = sys.argv[sys.argv.index('--') + 1 :]; AI = os.environ['AI']; HERE = os.path.dirname(os.path.abspath(out))
bpy.ops.wm.open_mainfile(filepath=baked)
for o in [o for o in bpy.data.objects if o.name.startswith(('keep_', 'hi_'))]: bpy.data.objects.remove(o, do_unlink=True)
sys.argv = ['x', '--', jf, HERE + '/rig0.blend', HERE + '/rig0']; HERE_ = os.path.dirname(os.path.abspath(__file__)); exec(compile(open(AI + '/../autorig/autorig.py').read(), 'autorig', 'exec'), {'__name__': 'autorig'})
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); body = next(o for o in bpy.data.objects if o.type == 'MESH'); me = body.data; names = [b.name for b in arm.data.bones]; n = len(me.vertices)
P = np.array([v.co for v in me.vertices]); W = np.zeros((n, len(names))); G = {g.index: names.index(g.name) for g in body.vertex_groups}; ix = names.index
for v in me.vertices:
    for g in v.groups: W[v.index, G[g.group]] = g.weight
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
from unlit_weights import *   # shared with the far mesh
part = np.zeros(n, int); fp = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', fp)
for p in me.polygons:
    for i in p.vertices: part[i] = max(part[i], fp[p.index])
E = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
W = settle(W, P, part, E, names, json.load(open(jf)))
for g in list(body.vertex_groups): body.vertex_groups.remove(g)
gs = [body.vertex_groups.new(name=x) for x in names]
for i in range(n):
    k = np.argsort(-W[i])[:4]; w = W[i, k]; w = w / w.sum()
    for j, x in zip(k, w):
        if x > .008: gs[j].add([i], float(x), 'REPLACE')
bpy.ops.wm.save_as_mainfile(filepath=out); print('[rig] saved', out)
