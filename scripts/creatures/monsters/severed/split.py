# blender -b severed_built.blend -P split.py -- outdir : near and far mesh as plain GLBs in the rest pose, for pictures; textures at the game's size
import bpy, sys
o = sys.argv[sys.argv.index('--') + 1]
for i in bpy.data.images:
    if i.size[0] > 768: i.scale(768, 768)
for n in ('severed', 'severed_lod'):
    bpy.ops.object.select_all(action='DESELECT'); m = bpy.data.objects[n]; m.hide_render = m.hide_viewport = False
    c = m.copy(); c.data = m.data.copy(); c.parent = None; c.modifiers.clear(); bpy.context.scene.collection.objects.link(c); bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); bpy.context.view_layer.objects.active = c
    bpy.ops.export_scene.gltf(filepath=f'{o}/{n}_still.glb', use_selection=True, export_animations=False, export_skins=False)
