# blender -b baked.blend -P swap.py -- out.blend prefix : the touched pictures go into the model (alpha stays out of it)
import bpy, sys
out, p = sys.argv[sys.argv.index('--') + 1:]; L = bpy.data.objects['body']; nt = L.data.materials[0].node_tree
for n in list(nt.nodes):
    if n.type != 'TEX_IMAGE': continue
    nm = n.image.name if n.image else ''
    if nm.startswith('ao'): nt.nodes.remove(n); continue
    for k, f, cs in (('col', '_col2', 'sRGB'), ('rough', '_rough2', 'Non-Color'), ('nrm', '_nrm2', 'Non-Color')):
        if nm.startswith(k): i = bpy.data.images.load(p + f + '.png', check_existing=False); i.colorspace_settings.name = cs; i.name = k; i.pack(); n.image = i
bpy.ops.wm.save_as_mainfile(filepath=out)
