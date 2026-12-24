# test body: the ribcage zombie with two toothed jaw halves on their own bones and long forearm blades
import bpy, sys, numpy as np; from mathutils import Vector
src, out = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=src); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT'); eb = arm.data.edit_bones; hd = eb['Head'].head.copy(); J = {}
for s, k in (('l', 1), ('r', -1)): b = eb.new('jaw_' + s); b.head = hd + Vector((.05 * k, -.06, .0)); b.tail = b.head + Vector((.20 * k, -.02, .06)); b.parent = eb['Head']; J[s] = np.array(b.head)
bpy.ops.object.mode_set(mode='OBJECT'); V, F, G = [], [], []
def tube(pts, rad, grp):
    i0 = len(V)
    for p, r in zip(pts, rad): V.extend([tuple(np.array(p) + r * np.array(q)) for q in ((0, 1, 0), (0, 0, 1), (0, -1, 0), (0, 0, -1))])
    for i in range(len(pts) - 1):
        for j in range(4): a = i0 + i * 4 + j; b = i0 + i * 4 + (j + 1) % 4; F.append((a, b, b + 4, a + 4))
    G.append((grp, range(i0, len(V))))
for s, k in (('l', 1), ('r', -1)):
    h = J[s]; P = [h + np.array(q) * (k, 1, 1) for q in ((0, 0, 0), (.07, -.02, .035), (.14, -.03, .06), (.20, -.03, .06), (.235, -.03, .03), (.24, -.03, -.01))]; tube(P, (.022, .02, .017, .013, .008, .001), 'jaw_' + s)
    for t in np.linspace(.15, .85, 6): i = int(t * 3); p = P[i] + (P[i + 1] - P[i]) * (t * 3 - i); tube([p + (0, 0, -.01), p + (0, 0, -.042)], (.006, .0005), 'jaw_' + s)
    a, b = np.array(arm.data.bones['lowerarm_' + s].head_local), np.array(arm.data.bones['hand_' + s].head_local); d = (b - a) / np.linalg.norm(b - a); o = np.array((.03 * k, 0, 0)); tube([a + d * .15 + o, b + o * 1.3, b + d * .22 + o * 1.8, b + d * .42 + o * 1.0], (.008, .014, .012, .001), 'lowerarm_' + s)
me = bpy.data.meshes.new('blades'); me.from_pydata(V, [], F); o = bpy.data.objects.new('blades', me); bpy.context.scene.collection.objects.link(o); o.parent = arm
mt = bpy.data.materials.new('bone'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.55, .42, .24, 1); mt.diffuse_color = (.7, .55, .3, 1); me.materials.append(mt)
for g, q in G: (o.vertex_groups.get(g) or o.vertex_groups.new(name=g)).add(list(q), 1, 'REPLACE')
o.modifiers.new('a', 'ARMATURE').object = arm; bpy.ops.wm.save_as_mainfile(filepath=out)
