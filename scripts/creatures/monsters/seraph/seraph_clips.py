# Motion of the Seraph: a hanged corpse carried by wings that are not its own. The wings work; the body only hangs from them,
# and wakes in jerks. blender -b --factory-startup -P seraph_clips.py [-- preview]   (needs flykit.py, HOLLOW_WORK, KIT, FLY_REGIONS)
import sys, os; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.expanduser('~/work/tools')]
import flykit; from flykit import *
k = flykit.Kit('seraph', 1.9, 2500, far='preview' not in sys.argv)
TAIL = [('tail1', 90, 6, 45), ('tail2', 60, 4.5, 45), ('tail3', 42, 3.5, 50), ('tail4', 30, 2.5, 60)]
ARMS = [(f'{b}_{s}', st, c, l) for b, st, c, l in (('upperarm', 90, 7, 35), ('lowerarm', 60, 5, 45), ('hand', 70, 5, 45)) for s in 'lr']
NECK = [('neck', 160, 10, 25), ('Head', 130, 8, 35)]
FLAP = [(f'{b}_{s}', st, c, l) for b, st, c, l in (('wing3', 260, 9, 28), ('trail', 120, 6, 40)) for s in 'lr' if f'{b}_{s}' in k.i]
def wings(k, p, a, up=0, fold=1, odd=0, sweep=0):
    """One moment of a beat: p phase, a half the arc in degrees at the shoulder; the outer wing follows late and folds as it rises."""
    k.both('wing1', up=up + a * stroke(p), back=sweep + 10 * fold * rising(p), x=-14 * a / 40 * math.sin(2 * math.pi * (p + .04)), odd=odd)
    k.both('wing2', up=.45 * a * stroke(p - .1), back=26 * fold * rising(p - .05), odd=odd * .6)
    k.both('wing3', up=.5 * a * stroke(p - .2), back=20 * fold * rising(p - .1))
def fingers(k, curl, spread=0):
    for s in 'lr': k.rot('fingers_' + s, x=-curl)
def mouth(k, open_): k.rot('jaw', x=open_)
# Hover, 3 s: five beats, one of them missed: it drops and the wings snatch it up again. The head lolls on a broken neck, until it snaps upright and looks at you.
A = [1, .92, 1.08, .34, 1.35]; Z = heave(A, .20)
def idle(k, t, u):
    p, a = beats(A, u); k.move('pelvis', z=Z(u), y=.03 * wave(u)); wings(k, p, 34 * a, up=6, odd=7 * wave(u, 1, .3))
    wake = jerk(t, 1.95, .07, .35, .55); k.rot('pelvis', x=-4 + 5 * wave(u, 1, .1), z=6 * wave(u, 1, .4)); k.rot('spine', x=6 - 10 * wake, y=4 * wave(u, 1, .2)); k.rot('chest', x=5 - 9 * wake)
    k.rot('neck', x=5 * (1 - wake), y=14 * (1 - wake), z=6 * wave(u, 1, .15)); k.rot('Head', x=3 * (1 - wake) - 4 * wake, y=30 * (1 - wake) - 12 * wake, z=-9 * (1 - wake))
    k.both('upperarm', up=-6, x=-8 - 16 * wake); k.both('lowerarm', x=-18 - 14 * wake); fingers(k, 18 - 34 * wake); mouth(k, -6 + 22 * wake + 3 * wave(u, 5))
k.clip('idle', 3.0, idle, loop=True, springs=TAIL + ARMS + NECK + FLAP)
# Travelling: laid forward on the air, hard uneven beats, the head held up and level on the prey while everything else is thrown about.
B = [1, .82, 1.12]; ZF = heave(B, .14)
def fly(k, t, u):
    p, a = beats(B, u); k.move('pelvis', z=ZF(u)); wings(k, p, 44 * a, up=8, fold=1.25, odd=5 * wave(u)); d = stroke(p + .1)
    k.rot('pelvis', x=52 + 5 * d); k.rot('spine', x=-4 + 6 * d); k.rot('chest', x=-8 + 6 * d); k.rot('neck', x=-20 - 6 * d); k.rot('Head', x=-24 - 11 * d, y=6 * wave(u, 1, .2)); mouth(k, 6 + 4 * wave(u, 3))
    k.both('upperarm', up=-12, x=34); k.both('lowerarm', x=-16); fingers(k, 25)
k.clip('fly', 1.4, fly, loop=True, springs=TAIL + ARMS + FLAP, wind=(0, 22, 0))
# Gliding: wings locked out and shivering, the body hung under them; the head turns slowly from side to side, listening.
def glide(k, t, u):
    q = 1.4 * wave(u, 13) + .8 * wave(u, 21, .3); k.move('pelvis', z=.05 * wave(u, 1), x=.04 * wave(u, 1, .25))
    k.both('wing1', up=15 + 3 * wave(u, 1) + q * .3, back=4, odd=6 * wave(u, 1, .2)); k.both('wing2', up=-5 + 2 * wave(u, 2, .1) + q * .5, back=6); k.both('wing3', up=7 + 2.5 * wave(u, 2, .3) + q, back=8)
    k.rot('pelvis', x=38 + 3 * wave(u, 1, .3), y=5 * wave(u, 1, .1)); k.rot('spine', x=-6); k.rot('chest', x=-8); k.rot('neck', x=-12, z=14 * wave(u, 1)); k.rot('Head', x=-14, z=24 * wave(u, 1, -.06), y=12 * wave(u, 2, .1)); mouth(k, -4 + 4 * wave(u, 2))
    k.both('upperarm', up=-4, x=4); k.both('lowerarm', x=-24); fingers(k, 10)
k.clip('glide', 3.2, glide, loop=True, springs=TAIL + ARMS + FLAP, wind=(0, 12, 0))
# The warning, held .85 s: a last great upstroke, then dead still, wings high, arms thrown open; the chest is thrown back, the head snaps straight at you and the mouth opens too far.
def attack2(k, t, u):
    r = ramp(0, .3, t); snap = ramp(.34, .40, t); go = ramp(.80, 1.0, t); q = tremble(t, 15) * snap * (1 - go)
    k.move('pelvis', z=.16 * r - .05 * snap); k.both('wing1', up=46 * r - 8 * snap - 12 * go, back=6 * r - 40 * snap + 74 * go, x=-10 * r + 24 * snap - 14 * go); k.both('wing2', up=20 * r + q, back=-8 * r + 30 * go); k.both('wing3', up=16 * r + 1.6 * q, back=-8 * r + 24 * go)
    k.rot('pelvis', x=-10 * r - 6 * snap + 40 * go); k.rot('spine', x=10 * r - 20 * snap + 10 * go); k.rot('chest', x=10 * r - 24 * snap + 6 * go + .6 * q); k.rot('neck', x=26 * r - 10 * snap - 12 * go); k.rot('Head', x=30 * r - 12 * snap - 34 * go, y=20 * r - 26 * snap + 1.5 * q); mouth(k, -8 * r + 52 * snap)
    k.both('upperarm', up=8 * r + 26 * snap - 20 * go, x=-10 * snap - 60 * go, back=10 * snap * (1 - go)); k.both('lowerarm', x=-10 * r - 26 * snap, up=10 * snap); fingers(k, 30 * r - 62 * snap)
k.clip('attack2', 1.0, attack2, springs=TAIL + FLAP)
# Falling on its prey: wings folded back and rattling, arms straight out in front, the mouth first.
def dive(k, t, u):
    q = wave(u, 15); r = wave(u, 11, .2); k.both('wing1', up=18 + 2 * r, back=58, x=-16); k.both('wing2', up=-6 + 3 * q, back=34); k.both('wing3', up=4 + 5 * r, back=26 + 3 * q)
    k.rot('pelvis', x=58, y=5 * wave(u)); k.rot('spine', x=-6 + 3 * wave(u, 2)); k.rot('chest', x=-10); k.rot('neck', x=-20 + 2 * q * .5); k.rot('Head', x=-34, y=7 * wave(u, 1, .1)); mouth(k, 46 + 5 * wave(u, 4))
    for s, o in (('l', 0), ('r', .5)): k.rot('upperarm_' + s, x=-96 + 9 * wave(u, 2, o)); k.rot('lowerarm_' + s, x=-22 - 20 * wave(u, 2, o + .1)); k.rot('hand_' + s, x=24 + 12 * wave(u, 2, o + .2)); k.rot('fingers_' + s, x=26 - 40 * max(0, wave(u, 2, o + .15)))
k.clip('dive', 1.0, dive, loop=True, springs=TAIL, wind=(0, 26, 0))
# Shot: thrown back off its beat, one wing buckles, it catches itself.
def hit(k, t, u):
    j = jerk(t, 0, .05, .06, .36); b = ramp(.12, .6, t); p = .42 + b * 1.0; k.move('pelvis', y=.16 * j, z=-.10 * jerk(t, .05, .12, .05, .3)); k.both('wing1', up=6 - 30 * j + 30 * stroke(p) * b * (1 - b) * 4 * .5, back=16 * j, odd=46 * j); k.both('wing2', up=-26 * j, back=22 * j, odd=-20 * j); k.both('wing3', up=-20 * j, back=18 * j)
    k.rot('pelvis', x=-18 * j, z=12 * j); k.rot('spine', x=-16 * j, y=10 * j); k.rot('chest', x=-14 * j, z=10 * j); k.rot('neck', x=5 * (1 - j) - 20 * j, y=14 * (1 - j)); k.rot('Head', x=3 * (1 - j) - 30 * j, y=30 * (1 - j) - 20 * j); mouth(k, -6 + 34 * j)
    k.both('upperarm', up=-6 + 22 * j, x=-8 - 24 * j); k.both('lowerarm', x=-18 - 16 * j); fingers(k, 18 - 40 * j)
k.clip('hit', .6, hit, springs=TAIL + ARMS + FLAP)
# Killed: every string cut at once. The wings go up as the body drops out of them (the game lets it fall for .6 s), it lands on its back,
# bounces once, and everything sinks flat: ribs up, head rolled aside, mouth open. The last angles were searched for the flattest lie.
def death(k, t, u):
    j = jerk(t, 0, .06, .05, .3); f = ramp(.05, .55, t); hit_ = jerk(t, .58, .05, .03, .3); g = ramp(.55, 1.15, t)
    k.rot('pelvis', x=-10 * j - 84 * f - 21 * g + 5 * hit_, y=12 * f, z=16 * f); k.rot('spine', x=-10 * j + 14 * f - 11 * g + 12 * hit_); k.rot('chest', x=-8 * j + 16 * f - 36 * g + 14 * hit_); k.rot('neck', x=-20 * j + 26 * f - 36 * g + 20 * hit_); k.rot('Head', x=-24 * j + 24 * f - 23 * g + 26 * hit_, y=12 * f - 12 * g, z=44 * g); k.rot('tail1', x=-16 * g); mouth(k, 24 * j + 20 * f + 10 * g)
    k.both('wing1', up=50 * f - 58 * g, back=26 * f - 34 * g, odd=24 * f - 10 * g); k.both('wing2', up=16 * f - 20 * g, back=16 * f - 6 * g, odd=16 * g); k.both('wing3', up=20 * f - 22 * g, back=14 * f - 4 * g)
    k.both('upperarm', up=30 * f + 14 * g, x=-46 * f + 30 * g, odd=22 * f); k.both('lowerarm', x=-30 * f + 6 * g, up=14 * g); fingers(k, -20 * f + 58 * g)
DR = [('wing1', .15, .5, .95), ('wing2', .11, .55, 1.05), ('wing3', .05, .6, 1.15), ('trail', .19, .55, 1.1), ('upperarm', .06, .55, .9), ('lowerarm', .05, .6, 1.0), ('hand', .04, .62, 1.1), ('fingers', .03, .65, 1.15)]
k.clip('death', 1.5, death, springs=[(n, a * .8, c, l) for n, a, c, l in TAIL + ARMS + FLAP], ground=(.3, .6), drape=[(f'{b}_{s}', r, t0, t1) for b, r, t0, t1 in DR for s in 'lr'] + [(f'tail{i}', (.17, .08, .04, .03)[i - 1], .5 + .05 * i, .95 + .06 * i) for i in (1, 2, 3, 4)])
k.finish()
