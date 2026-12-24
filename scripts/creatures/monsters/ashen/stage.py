# blender -b --factory-startup -P stage.py -- <name> : the rigged creature centred over its feet, plus its far mesh -> work/<name>_far.blend
# blender -b --factory-startup -P stage.py -- <name> clips : every borrowed clip of ai3d/creatures/<name>.json on it -> work/<name>_clips.blend
# (build.py's own steps, split in two so that motion can be redone without baking the far mesh again)
import bpy, sys, os, json; A = os.environ['AI']; sys.path[:0] = [A, os.path.dirname(A)]; import build as B, hollow_rig as R; from mathutils import Matrix; W = B.W
key, *more = sys.argv[sys.argv.index('--') + 1 :]; cfg = B.recipe(key)
def rigged(o): return next(x for x in o if x.type == 'ARMATURE')
if not more:
    bpy.ops.wm.open_mainfile(filepath=W + f'work/{key}_rig.blend'); arm = rigged(bpy.data.objects); m = [o for o in bpy.data.objects if o.type == 'MESH'][0]; R.flatten(arm, [m], []); p = R.head_of(arm, 'pelvis')
    for o in (arm, m): o.matrix_world = Matrix.Translation((-p.x, -p.y, 0)) @ o.matrix_world
    R.select_only([arm, m]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); m.name = m.data.name = key; m.data.validate()
    own = os.path.expanduser(f'~/{key}/far_a.py'); lo = B.far_mesh(m, cfg['lo'], key + '_lod', cfg.get('lo_tex', 1024)) if not os.path.exists(own) else (sys.path.insert(0, os.path.dirname(own)), __import__('far_a').far_mesh(m, cfg['lo'], key + '_lod', cfg.get('lo_tex', 1024), W))[1]; R.log('tris', R.tris([m]), 'lod', R.tris([lo])); bpy.ops.wm.save_as_mainfile(filepath=W + f'work/{key}_far.blend')
else:
    src = W + f'work/{key}_far.blend'; bpy.ops.wm.open_mainfile(filepath=src if os.path.exists(src) else W + f'work/{key}_rig.blend'); bpy.context.scene.render.fps = R.FPS; arm = rigged(bpy.data.objects); ms = [o for o in bpy.data.objects if o.type == 'MESH']
    lo = [o for o in ms if o.name.endswith('_lod')] or ms; T = R.resolve(arm, {c: c for c in R.CANON if c in arm.data.bones}); meta = json.load(open(W + 'clips/clips.json')); S = {k: B.shipped(k) for k in {c[1].split(':')[0] for c in cfg['clips']} - {'s'}}; acts = []
    for name, source, o, mode in cfg['clips']:
        k, clip = source.split(':', 1); s = R.bvh_source(W + f'clips/{clip}.bvh') if k == 's' else S[k]
        a = R.retarget(s, s.action, arm, T, name, dict(o, frames=tuple(meta[clip]['frames']))) if k == 's' else R.retarget(s, B.act_named(source), arm, T, name, o)
        if mode == 'death': B.lay(arm, lo[0], a)
        R.ground(arm, lo, a, mode, pelvis='pelvis', loop=o.get('loop', False)); acts.append(a)
    for a in list(bpy.data.actions):
        if a not in acts: bpy.data.actions.remove(a)
    R.tag(arm, creature=key, height=cfg['height'], speeds={a.name: R.SPEEDS.get(a.name, 0) for a in acts}); print(arm['hollow'])
    for o in list(bpy.data.objects):
        if o not in [arm] + ms: bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.save_as_mainfile(filepath=W + f'work/{key}_clips.blend')
