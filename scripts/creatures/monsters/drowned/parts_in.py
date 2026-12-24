# parts_in.py : pieces out of parts.npz as Blender objects, coloured by their vertices (colour and roughness)
import bpy, numpy as np
def lin(c): c = np.asarray(c, float) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def material():
    m = bpy.data.materials.get('grown')
    if m: return m
    m = bpy.data.materials.new('grown'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; c = n.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'Col'; r = n.nodes.new('ShaderNodeVertexColor'); r.layer_name = 'Rough'; n.links.new(c.outputs['Color'], b.inputs['Base Color']); s = n.nodes.new('ShaderNodeSeparateColor'); n.links.new(r.outputs['Color'], s.inputs[0]); n.links.new(s.outputs[0], b.inputs['Roughness']); return m
def make(name, P, F, C=None, R=None, flat=False):
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', np.asarray(P, np.float32).ravel()); F = np.asarray(F, np.int32); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * F.shape[1]); me.polygons.foreach_set('loop_total', np.full(len(F), F.shape[1], np.int32)); me.update(); me.validate(); me.polygons.foreach_set('use_smooth', [not flat] * len(me.polygons))
    if C is not None:
        for n, v in (('Col', lin(np.asarray(C)[:, ::-1])), ('Rough', np.repeat(np.asarray(R)[:, None], 3, 1))): a = me.color_attributes.new(n, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[v, np.ones(len(v))].astype(np.float32).ravel())
        me.materials.append(material())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def load(path, names=None):
    D = np.load(path); return {k[:-2]: make(k[:-2], D[k], D[k[:-2] + '_F'], D.get(k[:-2] + '_C'), D.get(k[:-2] + '_R')) for k in D.files if k.endswith('_P') and (names is None or k[:-2] in names)}
