# The Glutton's motion: blender -b glutton_built.blend -P glutton_clips.py -- [clip,clip]
# build.py has put the mocap gaits on; this adds the belly's two lips to them, keys everything else by hand and exports.
import bpy, sys, os, math, json; sys.path[:0] = [os.environ.get('MONLIB', '/root/mon/lib'), os.environ['KIT'] + '/repo-scripts']
import keyer, hollow_rig as R
from math import sin, cos, pi
W = os.environ['HOLLOW_WORK'] + '/'; name = 'glutton'
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); K = keyer.Keyer(arm)
near = bpy.data.objects[name]; far = bpy.data.objects[name + '_lod']
r = {n: m.translation for n, m in K.rest.items()}
def h(sd, x=0, y=0, z=0):   # wrist: metres off its rest place, x outwards
    k = 1 if sd == 'l' else -1; p = r['hand_' + sd]; return (p.x + k * x, p.y + y, p.z + z)
def lips(keys):             # degrees each lip swings open
    return {'b:lip_l': [(k[0], (0, 0, k[1])) + tuple(k[2:]) for k in keys], 'b:lip_r': [(k[0], (0, 0, -k[1])) + tuple(k[2:]) for k in keys]}
def both(track, keys, flip=None):   # the same keys for both hands: (frame, x, y, z[, ease])
    return {f'{track}_{s}': [(k[0], h(s, *k[1:4])) + tuple(k[4:]) for k in keys] for s in 'lr'}
W2 = 2 * pi
CLIPS = {}
def clip(n, frames, tracks, loop=False, extra=None, over=None, mode=None): CLIPS[n] = (frames, tracks, loop, extra, over, mode)
# Standing: knees soft, weight back to carry the belly, arms pushed out by the fat. Every clip starts and ends here.
STAND = dict(pel=(0, .03, -.05), spine=(-3, 0, 0), head=(10, 0, 0), neck=(4, 0, 0)); HANDS = (.03, -.10, .06)
S0 = lambda *t: [(f, STAND['pel']) for f in t]
def breath(f, n, breaths, size=1.):   # belly fills (the mouth is pushed open), then empties
    t = W2 * breaths * f / n; b = .5 - .5 * math.cos(t); late = .5 - .5 * math.cos(t - .7)
    return {'pel': (0, 0, .012 * size * b), 'spine': (-3.2 * size * b, 0, 0), 'head': (2.5 * size * late, 0, 0), 'b:lip_l': (0, 0, 9 * size * late), 'b:lip_r': (0, 0, -9 * size * late)}
clip('idle', 120, {**STAND, 'pel': [(0, (0, .03, -.05)), (34, (.06, .03, -.06)), (90, (-.05, .04, -.055)), (120, (0, .03, -.05))],
    'pelr': [(0, (0, 0, 0)), (34, (0, 2.5, 3)), (90, (0, -2, -2)), (120, (0, 0, 0))], 'spine': [(0, (-3, 0, 0)), (34, (-2, -4, -4)), (90, (-4, 3, 3)), (120, (-3, 0, 0))],
    'head': [(0, (10, 0, 0)), (40, (14, 12, 6)), (66, (15, 13, 7)), (71, (4, -9, -14), 'fast'), (75, (7, -7, -12)), (100, (13, -5, -6)), (120, (10, 0, 0))],
    **both('hand', [(0, *HANDS), (60, .05, -.07, .09), (120, *HANDS)]), **lips([(0, 4), (68, 5), (73, 15, 'fast'), (80, 3), (120, 4)])}, True, lambda f, T: breath(f, 120, 2))
# It takes hold of its own mouth, pulls it open and holds it to the air.
clip('idle2', 150, {**STAND, 'pel': [(0, (0, .03, -.05)), (45, (0, .06, -.09)), (100, (0, .10, -.12)), (150, (0, .03, -.05))],
    'spine': [(0, (-3, 0, 0)), (30, (8, 0, 0)), (62, (-13, 0, 0)), (104, (-14, 2, 0)), (118, (6, 0, 0)), (150, (-3, 0, 0))],
    'head': [(0, (10, 0, 0)), (30, (24, 4, 0)), (62, (-18, -6, 0)), (100, (-22, -10, 0)), (118, (16, 0, 0)), (150, (10, 0, 0))],
    **{f'hand_{s}': [(0, h(s, *HANDS)), (30, ('grip', 0)), (62, ('grip', 1)), (100, ('grip', 1.15)), (114, ('grip', 0), 'fast'), (150, h(s, *HANDS))] for s in 'lr'},
    **{f'elbow_{s}': [(0, (.35 * k, 1, -.15)), (30, (1 * k, .5, .1)), (110, (1 * k, .5, .1)), (150, (.35 * k, 1, -.15))] for s, k in (('l', 1), ('r', -1))},
    **lips([(0, 4), (30, 2), (62, 34), (100, 42), (113, -2, 'fast'), (120, 7), (150, 4)])}, True,
    lambda f, T: {**breath(f, 150, 2, .7), 'head': (1.5 * sin(f * 2.1) * (60 < f < 106), 0, 2.2 * sin(f * 1.7) * (60 < f < 106))})
# The bite: rears back with the belly gaping, throws its whole weight on, and shuts. Strikes at frame 15 (the game plays it at 1.15).
clip('attack', 38, {'pel': [(0, STAND['pel']), (7, (0, .16, -.12)), (10, (0, .18, -.13)), (15, (0, -.34, -.17), 'fast'), (19, (0, -.37, -.20)), (26, (0, -.22, -.15)), (38, STAND['pel'])],
    'pelr': [(0, (0, 0, 0)), (9, (-6, 0, 0)), (15, (13, 0, 0), 'fast'), (20, (12, 0, 0)), (38, (0, 0, 0))],
    'spine': [(0, (-3, 0, 0)), (9, (-17, 0, 0)), (15, (16, 0, 0), 'fast'), (18, (27, 0, 0)), (24, (22, 4, 5)), (30, (12, -3, -4)), (38, (-3, 0, 0))],
    'neck': [(0, (4, 0, 0)), (9, (-8, 0, 0)), (17, (10, 0, 0)), (38, (4, 0, 0))], 'head': [(0, (10, 0, 0)), (9, (-20, 0, 0)), (17, (18, 0, 0), 'fast'), (24, (24, 6, 8)), (38, (10, 0, 0))],
    'foot_l': [(0, (0, 0, 0)), (8, (0, .02, .10)), (14, (.03, -.34, 0), 'fast'), (27, (.03, -.34, 0)), (32, (0, -.12, .07)), (37, (0, 0, 0)), (38, (0, 0, 0))], 'heel_r': [(0, 0), (9, 0), (15, 30), (24, 26), (34, 0)],
    **both('hand', [(0, *HANDS), (9, .30, .12, .62), (15, -.12, -.62, .30, 'fast'), (18, -.42, -.62, .22), (25, -.44, -.56, .16), (38, *HANDS)]),
    **lips([(0, 4), (6, 26), (12, 50, 'slow'), (15, 48), (18, -4, 'fast'), (21, 9), (24, 0), (28, 8), (31, 1), (38, 4)])})
# Both fists over its head and down; the belly bursts open with the blow.
clip('attack2', 40, {'pel': [(0, STAND['pel']), (9, (0, .10, .015)), (11, (0, .10, .015)), (15, (0, -.20, -.30), 'fast'), (18, (0, -.22, -.34)), (27, (0, -.12, -.24)), (40, STAND['pel'])],
    'pelr': [(0, (0, 0, 0)), (10, (-5, 0, 0)), (15, (16, 0, 0), 'fast'), (27, (12, 0, 0)), (40, (0, 0, 0))],
    'spine': [(0, (-3, 0, 0)), (10, (-20, 0, 0)), (15, (34, 0, 0), 'fast'), (18, (42, 0, 0)), (27, (32, 0, 0)), (40, (-3, 0, 0))],
    'neck': [(0, (4, 0, 0)), (40, (4, 0, 0))], 'head': [(0, (10, 0, 0)), (10, (-16, 0, 0)), (16, (-14, 0, 0)), (26, (-20, 8, 0)), (40, (10, 0, 0))],
    **{f'elbow_{s}': [(0, (.35 * k, 1, -.15)), (10, (1.1 * k, -.2, .1)), (16, (1 * k, .3, .2)), (40, (.35 * k, 1, -.15))] for s, k in (('l', 1), ('r', -1))},
    **both('hand', [(0, *HANDS), (5, .10, -.45, .45), (10, -.40, .02, 1.36), (11, -.40, .04, 1.36), (15, -.42, -.72, .10, 'fast'), (18, -.40, -.62, -.06), (27, -.34, -.55, -.02), (40, *HANDS)]),
    **lips([(0, 4), (10, 0), (15, 12), (18, 44, 'slow'), (22, 20), (26, 30), (31, 8), (35, 12), (40, 4)])})
clip('hit', 14, {'pel': [(0, STAND['pel']), (3, (.03, .13, -.09), 'slow'), (14, STAND['pel'])], 'spine': [(0, (-3, 0, 0)), (3, (-14, -6, -16), 'slow'), (8, (5, 2, 4)), (14, (-3, 0, 0))],
    'neck': [(0, (4, 0, 0)), (14, (4, 0, 0))], 'head': [(0, (10, 0, 0)), (4, (-16, 14, 18), 'slow'), (9, (18, -4, -5)), (14, (10, 0, 0))],
    'hand_l': [(0, h('l', *HANDS)), (4, h('l', .12, -.30, .30), 'slow'), (14, h('l', *HANDS))], 'hand_r': [(0, h('r', *HANDS)), (4, h('r', .18, .10, .22), 'slow'), (14, h('r', *HANDS))],
    **lips([(0, 4), (3, 26, 'slow'), (7, 6), (10, 13), (14, 4)])})
# Its legs give, it sits down hard, rolls onto its back; the belly draws one last breath at the sky and lets go.
LIE = .44
clip('death', 84, {'pel': [(0, STAND['pel']), (5, (0, .10, -.07), 'slow'), (14, (0, .06, -.12)), (27, (0, .62, 'sit'), 'fast'), (30, (0, .66, 'sit+')), (33, (0, .68, 'sit')), (43, (0, .74, 'lie'), 'fast'), (46, (0, .75, 'lie+')), (50, (0, .76, 'lie')), (84, (0, .76, 'lie'))],
    'pelr': [(0, (0, 0, 0)), (5, (-6, 0, 0)), (14, (6, 0, 0)), (27, (-14, 0, 0)), (32, (-20, 3, 0)), (43, (-84, 4, 0), 'fast'), (47, (-80, 4, 0)), (51, (-86, 4, 0)), (84, (-86, 4, 0))],
    'spine': [(0, (-3, 0, 0)), (5, (-14, 0, 6), 'slow'), (15, (22, 0, 0)), (27, (24, 0, 0)), (31, (34, 0, 0)), (43, (4, 0, 0)), (47, (-6, 0, 0)), (60, (-9, 0, 0)), (66, (-1, 0, 0)), (84, (0, 0, 0))],
    'neck': [(0, (4, 0, 0)), (31, (10, 0, 0)), (44, (12, 0, 0)), (48, (-6, 0, 0)), (84, (-6, 0, 0))], 'head': [(0, (10, 0, 0)), (5, (-18, 6, 0), 'slow'), (15, (22, 0, 0)), (31, (26, 0, 0)), (44, (16, 0, 0)), (48, (-10, 6, 0), 'fast'), (62, (-14, 10, 0)), (84, (-6, 22, 0))],
    'foot_l': [(0, (0, 0, 0)), (27, (0, 0, 0)), (43, (.04, -.10, .16)), (52, (.10, -.20, 'heel'), 'fast'), (84, (.12, -.22, 'heel'))], 'foot_r': [(0, (0, 0, 0)), (27, (0, 0, 0)), (43, (-.04, -.06, .10)), (55, (-.14, -.16, 'heel'), 'fast'), (84, (-.16, -.18, 'heel'))],
    'foot_p_l': [(0, 0), (27, 0), (43, -20), (52, -62), (84, -58)], 'foot_p_r': [(0, 0), (27, 0), (43, -20), (55, -66), (84, -60)], 'foot_yaw_l': [(0, 0), (40, 0), (54, 24), (84, 30)], 'foot_yaw_r': [(0, 0), (40, 0), (57, -28), (84, -34)],
    'knee_l': [(0, (0, 0, 0)), (20, (.2, 0, .1)), (34, (.3, -.6, .8)), (84, (.5, -1, 1))], 'knee_r': [(0, (0, 0, 0)), (20, (-.2, 0, .1)), (34, (-.3, -.6, .8)), (84, (-.5, -1, 1))],
    **both('hand', [(0, *HANDS), (6, -.30, -.42, .22, 'slow'), (16, -.36, -.40, .10), (27, .10, -.10, .10), (33, .10, .10, .02), (43, .30, -.10, .50), (47, .34, .22, .42), (84, .32, .24, .40)]),
    **lips([(0, 4), (5, 40, 'slow'), (12, 16), (27, 10), (30, 34, 'slow'), (36, 12), (43, 18), (47, 44, 'slow'), (62, 50), (72, 20), (84, 15)])}, mode='death')
# Out of the grave: the hands first, then the head and shoulders on the arms, the belly dragged over the edge, a foot, and up.
# The body starts wholly under the ground (y = 0), so the game must not sink it as well.
clip('rise', 84, {'pel': [(0, (0, .10, -2.75)), (16, (0, .10, -2.35)), (24, (0, .08, -1.95), 'slow'), (31, (0, .08, -1.98)), (41, (0, .02, -1.28), 'slow'), (47, (0, .02, -1.30)), (58, (0, .06, -.62), 'slow'), (64, (0, .05, -.60)), (75, (0, 0, -.16)), (84, STAND['pel'])],
    'pelr': [(0, (0, 0, 0)), (24, (4, 6, 0)), (41, (10, -6, 0)), (58, (30, 4, 0)), (66, (34, 0, 0)), (76, (12, 0, 0)), (84, (0, 0, 0))],
    'spine': [(0, (0, 0, 0)), (20, (4, 8, 0)), (31, (12, -7, 0)), (41, (6, 6, 0)), (47, (20, 0, 0)), (58, (22, -4, 0)), (66, (26, 0, 0)), (76, (12, 0, 0)), (84, (-3, 0, 0))],
    'neck': [(0, (0, 0, 0)), (41, (-10, 0, 0)), (66, (-10, 0, 0)), (84, (4, 0, 0))], 'head': [(0, (0, 0, 0)), (24, (-14, 10, 0)), (34, (10, -10, 0)), (41, (-26, 0, 0)), (52, (8, 8, 0)), (60, (-22, 0, 0)), (70, (18, -8, 0)), (84, (10, 0, 0))],
    'hand_w_l': [(0, 1), (60, 1), (72, 0), (84, 0)], 'hand_w_r': [(0, 1), (56, 1), (66, 0), (84, 0)],
    'hand_r': [(0, (-.42, -.20, -.32)), (5, (-.40, -.22, .52), 'slow'), (10, (-.50, -.42, .40)), (14, (-.62, -.62, 'palm'), 'fast'), (56, (-.62, -.62, 'palm')), (66, h('r', -.10, -.45, -.05)), (84, h('r', *HANDS))],
    'hand_l': [(0, (.36, -.10, -.50)), (9, (.36, -.10, -.35)), (15, (.42, -.20, .60), 'slow'), (19, (.56, -.44, .42)), (23, (.66, -.58, 'palm'), 'fast'), (60, (.66, -.58, 'palm')), (71, h('l', -.05, -.40, .02)), (84, h('l', *HANDS))],
    **{f'elbow_{s}': [(0, (1 * k, .3, -.4)), (24, (1 * k, .7, .5)), (56, (.9 * k, .8, .6)), (74, (.35 * k, 1, -.15))] for s, k in (('l', 1), ('r', -1))},
    **{f'wrist_{s}': [(0, (0, 0, 0)), (12, (-20, 0, 0)), (24, (-62, 0, 0)), (56, (-62, 0, 0)), (70, (0, 0, 0))] for s in 'lr'},
    'foot_r': [(0, (0, .10, -2.75)), (41, (0, .10, -1.30)), (47, (0, .1, -1.2)), (57, (-.05, -.30, .06)), (60, (-.05, -.34, 0)), (74, (-.05, -.34, 0)), (79, (-.02, -.12, .06)), (84, (0, 0, 0))],
    'foot_l': [(0, (0, .10, -2.75)), (41, (0, .10, -1.30)), (56, (0, .22, -.58)), (64, (0, .22, -.45)), (72, (.02, .06, .08)), (75, (0, 0, 0)), (84, (0, 0, 0))],
    **lips([(0, 0), (36, 2), (42, 22, 'slow'), (47, 8), (57, 14), (62, 46, 'slow'), (70, 18), (76, 28), (84, 4)])}, extra=lambda f, T: {'spine': (0, 0, 2.2 * sin(f * 1.9) * (20 < f < 62)), 'head': (0, 0, 4 * sin(f * 1.5) * (20 < f < 66))})
clip('scream', 66, {'pel': [(0, STAND['pel']), (11, (0, -.02, -.16)), (17, (0, .12, -.07), 'fast'), (48, (0, .13, -.09)), (66, STAND['pel'])],
    'spine': [(0, (-3, 0, 0)), (11, (24, 0, 0)), (17, (-20, 0, 0), 'fast'), (48, (-17, 0, 0)), (56, (8, 0, 0)), (66, (-3, 0, 0))], 'neck': [(0, (4, 0, 0)), (11, (14, 0, 0)), (17, (-12, 0, 0)), (48, (-10, 0, 0)), (66, (4, 0, 0))],
    'head': [(0, (10, 0, 0)), (11, (24, 0, 0)), (17, (-28, 0, 0), 'fast'), (48, (-24, 6, 0)), (56, (20, 0, 0)), (66, (10, 0, 0))],
    **both('hand', [(0, *HANDS), (11, -.32, -.38, .24), (17, .32, .16, .34, 'fast'), (48, .34, .14, .30), (66, *HANDS)]),
    **lips([(0, 4), (11, -4), (17, 48, 'fast'), (46, 45), (52, 0, 'fast'), (57, 10), (66, 4)])},
    extra=lambda f, T: (lambda a: {'b:lip_l': (0, 0, a * 5 * sin(f * 2.5)), 'b:lip_r': (0, 0, a * 5 * sin(f * 2.3 + 1)), 'head': (a * 2 * sin(f * 2.7), a * 3 * sin(f * 1.9), 0), 'spine': (a * .9 * sin(f * 2.6), 0, 0)})(max(0, min(1, (f - 16) / 3, (49 - f) / 4))))
# The mocap gaits: the lips slap with each footfall, the head lolls; the sprint comes on with both arms out.
def slap(base, size, late=.9, head=5):
    def ex(f, T, n=[None]):
        n = T['n']; t = W2 * f / n; s = .5 - .5 * math.cos(2 * t - late); return {'b:lip_l': (0, 0, base + size * s + 3 * sin(t)), 'b:lip_r': (0, 0, -base - size * s + 3 * sin(t)), 'head': (3 * sin(2 * t + 1), head * sin(t), 0)}
    return ex
clip('walk', 0, {}, True, slap(4, 11), over=True); clip('walk2', 0, {}, True, slap(7, 13, 1.2, 8), over=True)
# Its run is made from nothing (keyer.strider): the game sends it on at 2.5 m/s and hunts at 4.4, and no borrowed run is that fast on legs this
# short. run: wading, the arms rowing wide round the belly. sprint: the whole mass thrown forward, both arms out, the belly open.
PACE = {'run': (25, 2.5), 'sprint': (19, 3.9)}
def rowing(n, y, z, sw, up, x):   # both wrists: middle place, swing fore and aft, rise with it
    o = {}
    for s, k in (('l', 1), ('r', -1)): o['hand_' + s] = [(f, h(s, x, y + k * sw * cos(W2 * (f / n - .06)), z - k * up * cos(W2 * (f / n - .10)))) for f in range(n)]
    return o
clip('run', PACE['run'][0], {**keyer.strider(*PACE['run'], duty=.43, lift=.13, drop=.115, bob=.035, sway=.045, lean=9, twist=9, waddle=8, narrow=.03), **rowing(25, -.16, .16, .24, .09, .05), 'neck': (2, 0, 0), 'head': (4, 0, 0),
    **{f'elbow_{s}': [(0, (.9 * k, 1, 0))] for s, k in (('l', 1), ('r', -1))}}, True, slap(8, 20, 1.4, 6))
clip('sprint', PACE['sprint'][0], {**keyer.strider(*PACE['sprint'], duty=.34, lift=.20, drop=.12, bob=.045, sway=.03, lean=20, twist=10, waddle=6, narrow=.05, push=50), **rowing(19, -.50, .44, .13, .06, -.10), 'neck': (-4, 0, 0), 'head': (-14, 0, 0),
    **{f'elbow_{s}': [(0, (1 * k, .5, -.2))] for s, k in (('l', 1), ('r', -1))}, 'wrist_l': (-20, 0, 0), 'wrist_r': (-20, 0, 0)}, True, slap(16, 24, 1.4, 5))
# Words in the keys above that depend on the finished body.
pz = r['pelvis'].z; tip = arm.data.bones['lip_l'].tail_local; an = r['foot_l'].z
Z = {'sit': .34 - pz, 'sit+': .30 - pz, 'lie': .36 - pz, 'lie+': .33 - pz, 'palm': .10, 'heel': .11 - an}
def word(track, v):
    if isinstance(v, tuple) and v and v[0] == 'grip':
        k = 1 if track.endswith('_l') else -1; return (k * (abs(tip.x) + .17 + .16 * v[1]), tip.y - .02 + .04 * v[1], tip.z + .02)
    return tuple(Z[x] if isinstance(x, str) else x for x in v) if isinstance(v, tuple) else v
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; only = set(a[0].split(',')) if a else None
    pace = {n: keyer.lock_steps(K, n, near, **k) for n, k in (('walk', {}), ('walk2', dict(stride=1.25, drop=.03))) if not only or n in only}   # planted feet stop sliding
    pace.update({n: v for n, (_, v) in PACE.items()})
    for n, (frames, tr, loop, extra, over, mode) in CLIPS.items():
        if only and n not in only: continue
        tr = {k: [(x[0], word(k, x[1])) + tuple(x[2:]) for x in v] if isinstance(v, list) else v for k, v in tr.items()}
        act = K.clip(n, frames, tr, loop, extra, over=bpy.data.actions[n] if over else None)
        if mode: R.ground(arm, [far], act, mode, pelvis='pelvis')
    info = json.loads(arm['hollow']); order = ['idle', 'idle2', 'walk', 'walk2', 'run', 'sprint', 'attack', 'attack2', 'hit', 'death', 'rise', 'scream']
    acts = [bpy.data.actions[n] for n in order]; info['speeds'] = {n: round(pace.get(n, info['speeds'].get(n, 0)), 3) for n in order}; arm['hollow'] = json.dumps(info)
    R.stretch_report(arm, [near], acts); bpy.ops.wm.save_as_mainfile(filepath=W + f'build/{name}_final.blend'); R.export(W + f'build/{name}_final.glb', arm, [near, far], acts)
