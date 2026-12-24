# rope.py : a frayed bell rope hanging from a wrist. hi = three twisted strands (bake source), low = a plain tube (game mesh).
import bpy, math, numpy as np
def tube(P, R, sides, cap=True):
    """Rings of `sides` round a line of points; R a radius for each."""
    P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; u = np.cross(T[0], [0.3, 1, 0.1]); u /= np.linalg.norm(u); V = []; F = []
    for i in range(len(P)):
        u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); w = np.cross(T[i], u); a = np.arange(sides) * 2 * math.pi / sides; V += [P[i] + R[i] * (math.cos(x) * u + math.sin(x) * w) for x in a]
    for i in range(len(P) - 1):
        for j in range(sides): k = (j + 1) % sides; F.append((i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j))
    if cap: n = len(P) - 1; F.append(tuple(range(sides))[::-1]); F.append(tuple(n * sides + j for j in range(sides)))
    return V, F
def obj(name, V, F, mat, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in V], [], F); m.update(); m.polygons.foreach_set('use_smooth', [smooth] * len(m.polygons)); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    if mat: m.materials.append(mat)
    return o
def hemp():
    """Old hemp, greasy and dark where hands have been, blood soaked into the last third."""
    k = bpy.data.materials.new('rope'); k.use_nodes = True; n = k.node_tree; b = n.nodes['Principled BSDF']; g = n.nodes.new('ShaderNodeNewGeometry'); a = n.nodes.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = 420; a.inputs['Detail'].default_value = 3; c = n.nodes.new('ShaderNodeTexNoise'); c.inputs['Scale'].default_value = 14; r = n.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    e[0].position, e[1].position = .30, .72; e[0].color, e[1].color = (.055, .040, .022, 1), (.27, .222, .145, 1); d = n.nodes.new('ShaderNodeValToRGB'); f = d.color_ramp.elements; f[0].position, f[1].position = .42, .62; f[0].color, f[1].color = (.24, .085, .07, 1), (1, .95, .88, 1); m = n.nodes.new('ShaderNodeMixRGB'); m.blend_type = 'MULTIPLY'; m.inputs[0].default_value = 1
    for x in (a, c): n.links.new(g.outputs['Position'], x.inputs['Vector'])
    n.links.new(a.outputs['Fac'], r.inputs[0]); n.links.new(c.outputs['Fac'], d.inputs[0]); n.links.new(r.outputs[0], m.inputs[1]); n.links.new(d.outputs[0], m.inputs[2]); n.links.new(m.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .9; return k
def rope(line, radius=.017, seed=3, low_sides=6, low_rings=22):
    """line: points from the wrist down (metres). Returns (hi, low) objects; the last 9 cm are frayed open."""
    rng = np.random.default_rng(seed); L = np.asarray(line, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; at = lambda s: np.stack([np.interp(s, d, L[:, i]) for i in range(3)], -1); n = 340; s = np.linspace(0, d[-1], n); C = at(s); mat = hemp(); V, F = [], []
    fr = np.clip((s - (d[-1] - .09)) / .09, 0, 1)
    for k in range(3):   # strands wound round each other, opening at the end
        a = s / .062 * 2 * math.pi + k * 2 * math.pi / 3; q = C + np.stack([np.cos(a), np.sin(a), 0 * a], -1) * (radius * .52 * (1 + fr * 2.2))[:, None]; v, f = tube(q, radius * .56 * (1 - fr * .45), 10); F += [tuple(i + len(V) for i in x) for x in f]; V += v
    for k in range(26):  # loose fibres
        e = rng.uniform(0, 1) < .55; s0 = d[-1] - .05 if e else rng.uniform(.03, d[-1] - .1); p = at(np.array([s0]))[0] + rng.normal(size=3) * radius * .4; g = rng.normal(size=3) * [1, 1, .5]; g /= np.linalg.norm(g); l = rng.uniform(.05, .10) if e else rng.uniform(.015, .035); t = np.linspace(0, 1, 6)[:, None]; q = p + g * (radius * .8 + l * .45 * t) + np.array([0, 0, -1]) * l * t; v, f = tube(q, np.linspace(.0016, .0007, 6), 4); F += [tuple(i + len(V) for i in x) for x in f]; V += v
    hi = obj('hi_rope', V, F, mat); ls = np.r_[np.linspace(0, d[-1] - .09, low_rings - 3), d[-1] - .06, d[-1] - .025, d[-1] + .004]; R = np.full(len(ls), radius * 1.06); R[-3:] = radius * np.array([1.45, 1.75, .7]); v, f = tube(at(np.minimum(ls, d[-1])) + np.array([[0, 0, -max(0, x - d[-1])] for x in ls]), R, low_sides); return hi, obj('rope_low', v, f, None)
