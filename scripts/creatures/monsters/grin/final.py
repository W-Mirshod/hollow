# blender -b ready.blend -P final.py -- out.glb : makes every clip, measures floor contact and foot drift, tags the speeds, exports
import bpy, bmesh, sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import grin_clips as G, mo, hollow_rig as R
a = sys.argv[sys.argv.index('--') + 1:]; S = bpy.context.scene; S.render.fps = 30
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = bpy.data.objects['grin']; lod = bpy.data.objects['grin_lod']
for x in list(bpy.data.actions): bpy.data.actions.remove(x)
acts = G.make(arm); ad = arm.animation_data
def low(act, f):
    ad.action = act; ad.action_slot = act.slots[0]; S.frame_set(f); e = m.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); c = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', c); e.to_mesh_clear(); return c.reshape(-1, 3)
for act in list(acts):
    if act.name == 'walk': R.ground(arm, [m], act, 'lift', pelvis='pelvis', loop=True)
    if act.name == 'death':
        # the trunk decides where the ground is, not the blades; then both arms are laid down with the blades flat on it
        t = m.copy(); t.data = m.data.copy(); S.collection.objects.link(t); part = np.zeros(len(t.data.vertices), np.int32); t.data.attributes['part'].data.foreach_get('value', part); far_ = set()
        gi = {g.index for g in t.vertex_groups if g.name.startswith(('hand_', 'lowerarm_', 'upperarm_', 'knives_'))}; b = bmesh.new(); b.from_mesh(t.data); b.verts.ensure_lookup_table()
        bmesh.ops.delete(b, geom=[v for v in b.verts if part[v.index] == 5 or sum(g.weight for g in t.data.vertices[v.index].groups if g.group in gi) > .3], context='VERTS'); b.to_mesh(t.data); b.free(); R.ground(arm, [t], act, 'death', pelvis='pelvis'); bpy.data.objects.remove(t, do_unlink=True); G.lay_arms(arm, act)
acts = [bpy.data.actions[n] for n in G.ORDER]
for act in acts:
    n = int(act.frame_range[1]); z = [low(act, f)[:, 2].min() for f in range(0, n + 1, 2)]; print('FLOOR', act.name, 'lowest point cm', round(100 * min(z), 1), 'to', round(100 * max(z), 1), 'last', round(100 * z[-1], 1))
    if act.name == 'death': c = low(act, n); print('DEATH ends', c.min(0).round(2), c.max(0).round(2))
ad.action = None; R.stretch_report(arm, [m], acts)
sp = {x.name: G.SP.get(x.name, 0) for x in acts}; R.tag(arm, creature='grin', height=1.85, speeds=sp); print('SPEEDS', json.dumps(sp)); print('HEAD', [round(x, 4) for x in arm.data.bones['Head'].head_local])
bpy.ops.wm.save_as_mainfile(filepath=a[0].replace('.glb', '_built.blend')); R.export(a[0], arm, [m, lod], acts)
