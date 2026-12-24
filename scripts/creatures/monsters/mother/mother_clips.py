# The Hollow Mother's motion: blender -b mother_built.blend -P mother_clips.py -- [clip,clip]
# build.py has put the mocap gaits on; this gives the torn belly, the four arms at her back and the split face a life of their own,
# keys everything else by hand and exports. Lengths are written for a 2 m body and scaled (S).
import bpy, sys, os, math, json; sys.path[:0] = [os.environ.get('MONLIB', '/root/mon/lib'), os.environ['KIT'] + '/repo-scripts']
import keyer, hollow_rig as R
from math import sin, cos, pi
W = os.environ['HOLLOW_WORK'] + '/'; name = 'mother'; W2 = 2 * pi
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); K = keyer.Keyer(arm); near = bpy.data.objects[name]; far = bpy.data.objects[name + '_lod']
S = 5.6 / 2; r = {n: m.translation / S for n, m in K.rest.items()}
def h(sd, x=0, y=0, z=0):   # wrist: off its rest place, x outwards
    k = 1 if sd == 'l' else -1; p = r['hand_' + sd]; return (p.x + k * x, p.y + y, p.z + z)
def both(track, keys): return {f'{track}_{s}': [(k[0], h(s, *k[1:4])) + tuple(k[4:]) for k in keys] for s in 'lr'}
def sides(b, keys, m=(1, 1)):   # (pitch, roll, yaw) for the left bone, mirrored for the right
    return {f'b:{b}_{s}': [(k[0], (k[1][0], q * k[1][1], q * k[1][2])) + tuple(k[2:]) for k in keys] for s, q in (('l', 1), ('r', -1))}
def ribs(keys): return sides('lip', [(k[0], (0, 0, k[1] * .4)) + tuple(x for x in k[2:] if x != 'fast') for k in keys])   # the belly's two sides: slow, it only breathes
def back(keys):   # the four arms at her back: (frame, up2, reach2, up3, reach3): degrees raised, and brought forward (- : pushed back)
    o = {}
    for i, b in ((1, 'arm2'), (3, 'arm3')): o.update(sides(b, [(k[0], (0, -k[i], -k[i + 1])) + tuple(k[5:]) for k in keys])); o.update(sides(b + 'b', [(k[0], (0, -k[i] * .4, -k[i + 1] * .55)) + tuple(k[5:]) for k in keys]))
    return o
OPEN = .55   # the hinge sits far back beside the ears: 38 degrees here part the face by 30 cm
def face(keys): return sides('face', [(k[0], (0, -k[1] * .35 * OPEN, k[1] * OPEN)) + tuple(k[2:]) for k in keys])   # how far the two halves part
def elbows(keys): return {f'elbow_{s}': [(k[0], (k[1] * q, k[2], k[3])) for k in keys] for s, q in (('l', 1), ('r', -1))}
CLIPS = {}
def clip(n, frames, tracks, loop=False, extra=None, over=None, mode=None): CLIPS[n] = (frames, tracks, loop, extra, over, mode)
# The four arms never rest and never agree: each on its own slow beat, like weed in water (whole beats a loop, so loops close).
def alive(f, n, k=1., beats=(1, 2, 2, 3), reach=0.):
    t = W2 * f / n; o = {}; a, b, c, d = beats
    for s, q, p in (('l', 1, 0.), ('r', -1, 2.1)):
        for m, (bone, ph, u, fw) in enumerate((('arm2', 0., 5, 34), ('arm3', 1.4, 8, 46))):
            o[f'b:{bone}_{s}'] = (k * 3 * sin(b * t + p + ph), -q * (k * u * sin(a * t + p + ph) + reach * (-10 if m else -22)), -q * (k * 6 * sin(b * t + 1.1 + p + ph) + reach * fw))
            o[f'b:{bone}b_{s}'] = (k * 6 * sin(c * t + 1.3 + p + ph), -q * k * (7 * sin(b * t + p - .9 + ph) + 3 * sin(d * t + ph)), -q * (k * 9 * sin(c * t + p + .6 + ph) + reach * 22))
        o[f'b:lip_{s}'] = (0, 0, q * k * (2 + 2 * sin(b * t - .8)))
        o[f'b:face_{s}'] = (0, 0, q * k * (.8 + .8 * sin(a * t + .4)))
    return o
def add(*ds):
    o = {}
    for d in ds:
        for k, v in d.items(): o[k] = tuple(a + b for a, b in zip(o[k], v)) if k in o else v
    return o
def breath(f, n, c, size=1.):
    b = .5 - .5 * math.cos(W2 * c * f / n); return {'pel': (0, 0, .010 * size * b), 'spine': (-3 * size * b, 0, 0), 'head': (2 * size * b, 0, 0)}
def shake(f, a, b, amp, ease=4): return amp * max(0, min(1, (f - a) / ease, (b - f) / ease))
STAND = dict(pel=(0, .01, -.03), spine=(-3, 0, 0), neck=(2, 0, 0), head=(14, 0, 0))   # she is 5.6 m tall: the face looks down at you
HANDS = (.02, -.06, .05); P0 = STAND['pel']
# Almost still: she looks down at you, tilts her head as if listening, and the face parts a little.
clip('idle', 150, {**STAND, 'pel': [(0, P0), (50, (.03, .01, -.035)), (110, (-.025, .015, -.035)), (150, P0)], 'pelr': [(0, (0, 0, 0)), (50, (0, 1.5, 2)), (110, (0, -1.5, -1)), (150, (0, 0, 0))],
    'spine': [(0, (-3, 0, 0)), (50, (-2, -2.5, -3)), (110, (-4, 2, 2)), (150, (-3, 0, 0))], 'head': [(0, (14, 0, 0)), (44, (17, 3, 4)), (64, (19, 17, 8)), (108, (19, 19, 9)), (128, (14, 2, 0)), (150, (14, 0, 0))],
    **both('hand', [(0, *HANDS), (75, .05, -.09, .07), (150, *HANDS)]), **face([(0, 0), (60, 0), (84, 9), (108, 8), (126, 0), (150, 0)])}, True, lambda f, T: add(breath(f, 150, 2), alive(f, 150)))
# She cradles her belly like a mother near her time, and rocks it.
clip('idle2', 180, {**STAND, 'pel': [(0, P0), (50, (.02, .03, -.04)), (75, (-.03, .03, -.04)), (100, (.03, .03, -.04)), (125, (-.02, .03, -.04)), (180, P0)],
    'spine': [(0, (-3, 0, 0)), (45, (8, 2, 0)), (75, (9, -4, -4)), (100, (9, 4, 4)), (125, (9, -3, -3)), (180, (-3, 0, 0))], 'neck': [(0, (2, 0, 0)), (45, (10, 0, 0)), (130, (10, 0, 0)), (180, (2, 0, 0))],
    'head': [(0, (14, 0, 0)), (45, (22, 8, 0)), (75, (24, 12, 4)), (100, (24, -8, -4)), (125, (23, 9, 2)), (180, (14, 0, 0))],
    'hand_l': [(0, h('l', *HANDS)), (45, ('hold', 1, -.10)), (75, ('hold', 1, -.06)), (100, ('hold', 1, -.13)), (128, ('hold', 1, -.10)), (180, h('l', *HANDS))], 'hand_r': [(0, h('r', *HANDS)), (45, ('hold', -1, .14)), (75, ('hold', -1, .10)), (100, ('hold', -1, .17)), (128, ('hold', -1, .14)), (180, h('r', *HANDS))],
    **elbows([(0, .35, 1, -.15), (45, 1, .6, -.1), (128, 1, .6, -.1), (180, .35, 1, -.15)])}, True, lambda f, T: add(breath(f, 180, 3, .7), alive(f, 180, .8)))
# One hand comes over from behind her shoulder and rakes down through where you stand (the blow lands at frame 21).
clip('attack', 54, {'pel': [(0, P0), (12, (-.03, .10, -.02)), (15, (-.03, .10, -.02)), (21, (.03, -.17, -.17), 'fast'), (27, (.04, -.19, -.20)), (37, (.02, -.10, -.12)), (54, P0)], 'pelr': [(0, (0, 0, 0)), (14, (-4, -3, -14)), (21, (10, 3, 14), 'fast'), (28, (10, 3, 18)), (54, (0, 0, 0))],
    'spine': [(0, (-3, 0, 0)), (14, (-14, -8, -24)), (21, (26, 6, 20), 'fast'), (27, (34, 8, 28)), (37, (18, 3, 10)), (54, (-3, 0, 0))], 'neck': [(0, (2, 0, 0)), (14, (6, 0, 12)), (22, (-2, 0, -10)), (54, (2, 0, 0))],
    'head': [(0, (14, 0, 0)), (14, (18, 6, 14)), (22, (4, 0, -8), 'fast'), (34, (4, -8, 0)), (54, (14, 0, 0))],
    'hand_r': [(0, h('r', *HANDS)), (7, h('r', .20, -.16, .50)), (14, h('r', .02, .16, 1.02)), (16, h('r', .00, .15, 1.03)), (21, h('r', -.42, -.56, -.06), 'fast'), (26, h('r', -.80, -.40, -.14)), (36, h('r', -.48, -.36, .02)), (54, h('r', *HANDS))],
    'hand_l': [(0, h('l', *HANDS)), (14, h('l', .02, -.34, .42)), (22, h('l', .22, .16, .20)), (36, h('l', .06, -.16, .14)), (54, h('l', *HANDS))],
    'elbow_r': [(0, (-.35, 1, -.15)), (13, (-1.2, .3, .3)), (21, (-1, .4, .5)), (36, (-.6, .8, 0)), (54, (-.35, 1, -.15))], 'wrist_r': [(0, (0, 0, 0)), (14, (30, 0, 0)), (21, (-35, 0, 0), 'fast'), (30, (-20, 0, 0)), (54, (0, 0, 0))],
    'foot_l': [(0, (0, 0, 0)), (9, (0, 0, 0)), (15, (.01, -.10, .07)), (20, (.02, -.22, 0), 'fast'), (38, (.02, -.22, 0)), (46, (0, -.10, .05)), (52, (0, 0, 0)), (54, (0, 0, 0))], 'heel_r': [(0, 0), (15, 0), (21, 24), (34, 20), (46, 0)],
    **ribs([(0, 0), (14, 8), (21, 26, 'fast'), (34, 22), (54, 0)]), **face([(0, 0), (5, 6), (12, 30, 'slow'), (20, 34), (26, 16), (38, 12), (52, 0)]), **back([(0, 0, 0, 0, 0), (13, 22, -14, 26, -18), (16, 22, -12, 24, -16), (24, -26, 62, -20, 74, 'fast'), (33, -20, 50, -14, 60), (54, 0, 0, 0, 0)])}, extra=lambda f, T: alive(f, 54, .7))
# She stoops, both hands round behind you, the belly gapes, and she closes it.
clip('attack2', 54, {'pel': [(0, P0), (11, (0, .06, -.06)), (16, (0, .00, -.13)), (21, (0, -.20, -.30)), (30, (0, -.18, -.31)), (40, (0, -.06, -.13)), (54, P0)], 'pelr': [(0, (0, 0, 0)), (11, (-5, 0, 0)), (21, (17, 0, 0), 'fast'), (30, (16, 0, 0)), (54, (0, 0, 0))],
    'spine': [(0, (-3, 0, 0)), (12, (-13, 0, 0)), (21, (24, 0, 0), 'fast'), (30, (27, 3, 5)), (40, (6, -2, -2)), (54, (-3, 0, 0))], 'neck': [(0, (2, 0, 0)), (21, (0, 0, 0)), (32, (6, 0, 0)), (54, (2, 0, 0))],
    'head': [(0, (14, 0, 0)), (12, (10, 0, 0)), (21, (2, 0, 0)), (31, (8, 12, 0)), (42, (18, 4, 0)), (54, (14, 0, 0))], **both('hand', [(0, *HANDS), (12, .30, -.14, .46), (16, .28, -.40, .34), (21, -.14, -.56, -.10, 'fast'), (26, -.40, -.50, -.02), (32, -.42, -.44, .08), (54, *HANDS)]), **elbows([(0, .35, 1, -.15), (14, 1.3, .3, .2), (30, 1.2, .3, .3), (54, .35, 1, -.15)]),
    'foot_r': [(0, (0, 0, 0)), (10, (0, 0, 0)), (16, (0, -.10, .06)), (20, (0, -.20, 0), 'fast'), (38, (0, -.20, 0)), (46, (0, -.08, .05)), (52, (0, 0, 0)), (54, (0, 0, 0))], 'heel_l': [(0, 0), (14, 0), (21, 26), (33, 22), (44, 0)],
    **ribs([(0, 0), (12, 34, 'slow'), (20, 46), (25, -6, 'fast'), (29, 5), (33, -3), (54, 0)]), **face([(0, 0), (4, 4), (11, 28, 'slow'), (20, 36), (25, 6, 'fast'), (32, 14), (54, 0)]), **back([(0, 0, 0, 0, 0), (12, 18, -22, 10, -26), (22, -14, 66, 4, 84, 'fast'), (31, -20, 74, -2, 92), (42, 4, 20, 6, 26), (54, 0, 0, 0, 0)])}, extra=lambda f, T: alive(f, 54, .7))
clip('hit', 15, {'pel': [(0, P0), (4, (.02, .06, -.05), 'slow'), (15, P0)], 'spine': [(0, (-3, 0, 0)), (4, (-9, -4, -10), 'slow'), (10, (2, 1, 2)), (15, (-3, 0, 0))], 'neck': [(0, (2, 0, 0)), (15, (2, 0, 0))], 'head': [(0, (14, 0, 0)), (4, (-8, 12, 16), 'slow'), (10, (20, -2, -3)), (15, (14, 0, 0))],
    'hand_l': [(0, h('l', *HANDS)), (5, h('l', .08, -.16, .16), 'slow'), (15, h('l', *HANDS))], 'hand_r': [(0, h('r', *HANDS)), (5, h('r', .12, .06, .12), 'slow'), (15, h('r', *HANDS))], **ribs([(0, 0), (3, 14, 'slow'), (9, -2), (15, 0)]), **face([(0, 0), (3, 16, 'slow'), (15, 0)])}, extra=lambda f, T: alive(f, 15, .8, (1, 1, 1, 2)))
clip('scream', 78, {'pel': [(0, P0), (13, (0, .08, -.03)), (21, (0, -.05, -.11), 'fast'), (58, (0, -.05, -.10)), (78, P0)], 'spine': [(0, (-3, 0, 0)), (13, (-17, 0, 0)), (21, (20, 0, 0), 'fast'), (27, (16, 0, 0)), (58, (18, 0, 0)), (68, (2, 0, 0)), (78, (-3, 0, 0))], 'neck': [(0, (2, 0, 0)), (13, (-10, 0, 0)), (21, (6, 0, 0), 'fast'), (58, (6, 0, 0)), (78, (2, 0, 0))],
    'head': [(0, (14, 0, 0)), (13, (-18, 0, 0)), (21, (10, 0, 0), 'fast'), (40, (6, 11, 0)), (58, (8, -9, 0)), (68, (20, 0, 0)), (78, (14, 0, 0))], **both('hand', [(0, *HANDS), (13, .02, -.30, .30), (21, .28, .16, .40, 'fast'), (58, .30, .14, .38), (78, *HANDS)]), **elbows([(0, .35, 1, -.15), (22, .5, .8, -.6), (58, .5, .8, -.6), (78, .35, 1, -.15)]), 'wrist_l': [(0, (0, 0, 0)), (22, (24, 0, 0)), (58, (24, 0, 0)), (78, (0, 0, 0))], 'wrist_r': [(0, (0, 0, 0)), (22, (24, 0, 0)), (58, (24, 0, 0)), (78, (0, 0, 0))],
    **ribs([(0, 0), (13, -4), (21, 44, 'fast'), (58, 40), (66, -3, 'fast'), (78, 0)]), **face([(0, 0), (8, 0), (13, 7), (21, 40, 'fast'), (58, 36), (68, 2), (78, 0)]), **back([(0, 0, 0, 0, 0), (13, 30, -26, 36, -24), (21, 10, 34, -14, 52, 'fast'), (58, 14, 28, -8, 44), (78, 0, 0, 0, 0)])},
    extra=lambda f, T: add({f'b:{b}_{q}': (shake(f, 20, 60, 5) * sin(f * w + p), shake(f, 20, 60, 4) * sin(f * w * 1.2 + p), 0) for b, w, p in (('arm2', 1.9, 0), ('arm3', 2.2, 1), ('arm2b', 2.6, 2), ('arm3b', 2.4, 3)) for q in 'lr'}, alive(f, 78, 1), {'spine': (shake(f, 20, 60, .8) * sin(f * 2.6), 0, 0), 'head': (shake(f, 20, 60, 1.6) * sin(f * 2.3), shake(f, 20, 60, 2.2) * sin(f * 1.7), 0), 'b:face_l': (0, 0, shake(f, 20, 60, 3) * sin(f * 2.9)), 'b:face_r': (0, 0, shake(f, 20, 60, 3) * sin(f * 3.1))}))
# The knees go first, and the floor shakes; she kneels there holding her belly shut, then the whole of her goes over backwards.
clip('death', 105, {'pel': [(0, P0), (7, (0, .05, -.05), 'slow'), (16, (0, -.02, -.12)), (30, (0, -.02, 'kneel'), 'fast'), (33, (0, -.02, 'kneel+')), (36, (0, -.01, 'kneel')), (54, (0, .02, 'kneel')), (62, (0, .16, 'sit')), (73, (0, .24, 'lie'), 'fast'), (76, (0, .24, 'lie+')), (80, (0, .24, 'lie')), (105, (0, .24, 'lie'))],
    'pelr': [(0, (0, 0, 0)), (7, (-5, 0, 0)), (16, (8, 0, 0)), (30, (-2, 0, 0)), (36, (2, 0, 0)), (54, (-6, 0, 0)), (62, (-30, 0, 0)), (73, (-87, 3, 0), 'fast'), (77, (-83, 3, 0)), (81, (-88, 3, 0)), (105, (-88, 3, 0))],
    'spine': [(0, (-3, 0, 0)), (7, (-13, 0, 5), 'slow'), (16, (14, 0, 0)), (30, (10, 0, 0)), (34, (30, 0, 0)), (46, (22, 4, 0)), (56, (-6, 0, 0)), (64, (4, 0, 0)), (73, (8, 0, 0)), (77, (-5, 0, 0)), (105, (0, 0, 0))],
    'neck': [(0, (2, 0, 0)), (34, (14, 0, 0)), (46, (8, 0, 0)), (56, (-12, 0, 0)), (72, (10, 0, 0)), (78, (-4, 0, 0)), (105, (-4, 0, 0))], 'head': [(0, (14, 0, 0)), (7, (-14, 6, 0), 'slow'), (18, (18, 0, 0)), (35, (30, 0, 0)), (46, (18, 8, 0)), (57, (-26, 0, 0)), (72, (12, 0, 0)), (78, (-8, 0, 0), 'fast'), (105, (-4, 16, 0))],
    'foot_l': [(0, (0, 0, 0)), (17, (0, 0, 0)), (30, (.02, .30, 'knee'), 'fast'), (56, (.02, .30, 'knee')), (74, (.05, -.34, .03)), (84, (.08, -.42, 'heel')), (105, (.08, -.42, 'heel'))], 'foot_r': [(0, (0, 0, 0)), (17, (0, 0, 0)), (30, (-.02, .30, 'knee'), 'fast'), (56, (-.02, .30, 'knee')), (76, (-.05, -.14, .02)), (90, (-.10, -.30, 0)), (105, (-.10, -.32, 0))],
    'foot_p_l': [(0, 0), (17, 0), (30, 72), (56, 72), (74, -30), (84, -62), (105, -62)], 'foot_p_r': [(0, 0), (17, 0), (30, 72), (56, 72), (76, 0), (105, 0)], 'foot_yaw_l': [(0, 0), (60, 0), (84, 16), (105, 20)], 'foot_yaw_r': [(0, 0), (60, 0), (90, -22), (105, -24)],
    'knee_l': [(0, (0, 0, 0)), (58, (.05, 0, 0)), (70, (.3, -.8, .8)), (105, (.35, -1, 1))], 'knee_r': [(0, (0, 0, 0)), (58, (-.05, 0, 0)), (70, (-.3, -.8, .8)), (105, (-.35, -.8, 1))],
    'hand_l': [(0, h('l', *HANDS)), (8, h('l', .10, -.22, .24), 'slow'), (24, h('l', .10, -.10, .16)), (38, ('hold', 1, -.05)), (54, ('hold', 1, -.05)), (62, h('l', .16, -.30, .40)), (73, h('l', .26, -.10, .50)), (78, h('l', .34, .14, .34), 'fast'), (105, h('l', .34, .15, .33))],
    'hand_r': [(0, h('r', *HANDS)), (8, h('r', .06, -.26, .20), 'slow'), (24, h('r', .10, -.10, .16)), (40, ('hold', -1, .10)), (55, ('hold', -1, .10)), (63, h('r', .20, -.34, .44)), (73, h('r', .28, -.10, .56)), (79, h('r', .34, .14, .44), 'fast'), (105, h('r', .34, .15, .43))],
    **ribs([(0, 0), (6, 24, 'slow'), (20, 6), (31, 20, 'fast'), (40, -4), (54, -2), (64, 20), (74, 44, 'slow'), (90, 34), (105, 30)]), **face([(0, 0), (6, 20, 'slow'), (22, 6), (55, 4), (66, 30), (90, 34), (105, 26)]), **back([(0, 0, 0, 0, 0), (6, 20, 10, 24, 12, 'slow'), (22, -20, 20, -30, 16), (32, -44, 26, -50, 20, 'fast'), (55, -30, 20, -36, 16), (66, 16, 46, 20, 52), (76, 6, 10, -14, 6, 'fast'), (105, 4, 6, -20, 4)])},
    extra=lambda f, T: alive(f, 105, 1.1 * max(0, 1 - f / 98), (2, 3, 4, 7)), mode='death')
# The four arms at her back lift her: they push down on the floor, the chest comes up off it first, her own arms and head hanging, the feet
# find the ground, and the head comes last.
clip('rise', 78, {'pel': [(0, (0, .24, 'lie')), (13, (0, .24, 'lie')), (27, (0, .20, -.52)), (44, (0, .06, -.22)), (58, (0, .02, -.07)), (78, P0)], 'pelr': [(0, (-88, 3, 0)), (8, (-88, 3, 0)), (28, (-50, 0, 0)), (46, (-16, 0, 0)), (60, (-3, 0, 0)), (78, (0, 0, 0))],
    'spine': [(0, (0, 0, 0)), (10, (-20, 0, 0)), (30, (-34, 0, 0)), (48, (-24, 0, 0)), (60, (-10, 0, 0)), (78, (-3, 0, 0))], 'neck': [(0, (-4, 0, 0)), (30, (-24, 0, 0)), (50, (-22, 0, 0)), (62, (4, 0, 0)), (78, (2, 0, 0))], 'head': [(0, (-4, 16, 0)), (12, (-16, 4, 0)), (50, (-26, 0, 0)), (58, (24, -14, 0), 'fast'), (68, (20, 8, 0)), (78, (14, 0, 0))],
    'foot_l': [(0, (.08, -.42, 'heel')), (9, (.06, -.30, .04)), (17, (0, 0, 0)), (78, (0, 0, 0))], 'foot_r': [(0, (-.10, -.32, 0)), (15, (-.10, -.30, 0)), (22, (-.04, -.12, .05)), (28, (0, 0, 0)), (78, (0, 0, 0))], 'foot_p_l': [(0, -62), (9, -20), (16, 0)], 'foot_yaw_l': [(0, 20), (24, 0)], 'foot_yaw_r': [(0, -24), (30, 0)],
    'knee_l': [(0, (.35, -1, 1)), (26, (.2, -.2, .5)), (44, (0, 0, 0))], 'knee_r': [(0, (-.35, -.8, 1)), (26, (-.2, -.2, .5)), (44, (0, 0, 0))],
    'hand_l': [(0, h('l', .34, .15, .33)), (12, h('l', .30, .22, .20)), (32, h('l', .16, .34, .12)), (50, h('l', .08, .22, .06)), (66, h('l', .10, -.04, .10)), (78, h('l', *HANDS))], 'hand_r': [(0, h('r', .34, .15, .43)), (12, h('r', .30, .22, .28)), (32, h('r', .16, .34, .14)), (50, h('r', .08, .22, .06)), (66, h('r', .10, -.04, .10)), (78, h('r', *HANDS))],
    **ribs([(0, 30), (14, 40), (44, 30), (58, 44), (66, -3, 'fast'), (78, 0)]), **face([(0, 26), (40, 30), (62, 36), (70, 0, 'fast'), (78, 0)]), **back([(0, 4, 6, -20, 4), (9, 0, -20, -20, -26), (24, -12, -38, -20, -46), (40, -30, -44, -40, -52), (56, 10, -10, 4, -12), (66, 16, 10, 14, 14), (78, 0, 0, 0, 0)])}, extra=lambda f, T: alive(f, 78, min(1, max(0, f - 30) / 30)), mode='lift')
# The mocap gaits, borne like a procession: head level, the face opening as she hunts.
def gait(reach, k, part):
    def ex(f, T):
        n = T['n']; return add(alive(f, n, k, (1, 1, 2, 2), reach), {'b:lip_l': (0, 0, part), 'b:lip_r': (0, 0, -part), 'b:face_l': (0, -.3 * part * OPEN, part * OPEN), 'b:face_r': (0, .3 * part * OPEN, -part * OPEN)})
    return ex
clip('walk', 0, {'head': (9, 0, 0)}, True, gait(.15, .8, 2), over=True); clip('walk2', 0, {'head': (4, 0, 0)}, True, gait(.3, .8, 5), over=True); clip('run', 0, {'spine': (5, 0, 0), 'head': (4, 0, 0)}, True, gait(1, 1, 16), over=True); # The hunt is made from nothing (keyer.strider), at the speed the game chases with: enormous steps, both hands out for you, the face wide open.
PACE = {'sprint': (33, 4.7)}
def reach(n, x, y, z, sw, up): return {f'hand_{s}': [(f, h(s, x, y + k * sw * cos(W2 * (f / n - .06)), z - k * up * cos(W2 * (f / n - .1)))) for f in range(n)] for s, k in (('l', 1), ('r', -1))}
clip('sprint', PACE['sprint'][0], {**keyer.strider(PACE['sprint'][0], PACE['sprint'][1] / S, duty=.40, lift=.13, drop=.10, bob=.028, sway=.025, lean=17, twist=9, waddle=4, narrow=.09, push=46, foot=.10), **reach(33, -.10, -.44, .46, .12, .07), **elbows([(0, .9, .6, -.3)]),
    'neck': (0, 0, 0), 'head': (6, 0, 0), 'wrist_l': (-15, 0, 0), 'wrist_r': (-15, 0, 0)}, True, gait(1.2, 1.1, 26))

# Words in the keys above that depend on the finished body.
pz = r['pelvis'].z; an = r['foot_l'].z; kn = (r['calf_l'] - r['foot_l']).length; belly = json.loads(arm.get('belly', '[0.20, -0.28, 1.11]'))   # half width, front, height of the belly (metres / S)
Z = {'kneel': (r['thigh_l'] - r['calf_l']).length + .06 - r['thigh_l'].z, 'sit': .24 - pz, 'lie': .17 - pz, 'lie+': .15 - pz, 'heel': .07 - an, 'knee': .13 - an}; Z['kneel+'] = Z['kneel'] - .02
LEN = ('pel', 'foot_l', 'foot_r', 'hand_l', 'hand_r')
def word(track, v):
    if isinstance(v, tuple) and v and v[0] == 'hold': v = (v[1] * (belly[0] + .02), belly[1] + .06, belly[2] + v[2])   # a palm on the side of the belly
    if isinstance(v, tuple): v = tuple(Z[x] if isinstance(x, str) else x for x in v)
    return tuple(x * S for x in v) if track in LEN else v
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; only = set(a[0].split(',')) if a else None
    def scaled(ex): return (lambda f, T: {k: tuple(x * S for x in v) if k in LEN else v for k, v in ex(f, T).items()}) if ex else None
    pace = {n: keyer.lock_steps(K, n, near, drop=.10) for n in ('walk', 'walk2', 'run') if not only or n in only}   # planted feet stop sliding
    pace.update({n: v for n, (_, v) in PACE.items()})
    for n, (frames, tr, loop, extra, over, mode) in CLIPS.items():
        if only and n not in only: continue
        tr = {k: [(x[0], word(k, x[1])) + tuple(x[2:]) for x in v] if isinstance(v, list) else [(0, word(k, v))] for k, v in tr.items()}
        act = K.clip(n, frames, tr, loop, scaled(extra), over=bpy.data.actions[n] if over else None)
        if mode: R.ground(arm, [far], act, mode, pelvis='pelvis')
    info = json.loads(arm['hollow']); order = ['idle', 'idle2', 'walk', 'walk2', 'run', 'sprint', 'attack', 'attack2', 'hit', 'death', 'rise', 'scream']
    acts = [bpy.data.actions[n] for n in order]; info['speeds'] = {n: round(pace.get(n, info['speeds'].get(n, 0)), 3) for n in order}; arm['hollow'] = json.dumps(info)
    R.stretch_report(arm, [near], acts); bpy.ops.wm.save_as_mainfile(filepath=W + f'build/{name}_final.blend'); R.export(W + f'build/{name}_final.glb', arm, [near, far], acts)
