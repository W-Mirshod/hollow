# blender -b m.blend -P retex.py -- base.png out.blend : another colour texture on the same model (to look at it quickly)
import bpy, sys; b, out = sys.argv[sys.argv.index('--') + 1 :]; o = max((x for x in bpy.data.objects if x.type == 'MESH'), key=lambda x: len(x.data.vertices)); nt = o.data.materials[0].node_tree; p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); t = p.inputs['Base Color'].links[0].from_node
while t.type != 'TEX_IMAGE': t = next(l.from_node for i in t.inputs for l in i.links)
t.image = bpy.data.images.load(b); bpy.ops.wm.save_as_mainfile(filepath=out)
