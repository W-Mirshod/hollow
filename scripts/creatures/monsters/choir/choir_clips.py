# Motion of the Choir: too heavy to fly and flying all the same. Four wings row against each other, the great face hangs between
# them, six arms dangle and feel about like a spider's legs; then everything holds its breath and the mouth opens.
# blender -b --factory-startup -P choir_clips.py [-- preview]   (needs flykit.py, HOLLOW_WORK, KIT, FLY_REGIONS)
import sys, os; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.expanduser('~/work/tools')]
import flykit; from flykit import *
k = flykit.Kit('choir', 2.8, 2500, far='preview' not in sys.argv)
P = ('arma', 'armb', 'armc')   # front, middle, rear pair
LIMP = [(f'{b}_{s}', st, c, l) for b, st, c, l in (('arma1', 110, 9, 30), ('arma2', 70, 6, 40), ('arma3', 60, 5, 45), ('armb1', 100, 8, 32), ('armb2', 60, 5, 45), ('armc1', 80, 6, 40)) for s in 'lr']
FLAP = [(f'wing3_{s}', 240, 10, 24) for s in 'lr'] + [(f'wingb2_{s}', 230, 9, 28) for s in 'lr']; SAG = [('belly', 120, 6, 16)]
def wings(k, p, a, up=0, low=0, fold=1, odd=0, sweep=0, late=.38):
    """Upper pair at phase p, the lower pair a good third of a beat behind it. a: half the arc at the shoulder."""
    k.both('wing1', up=up + a * stroke(p), back=sweep + 8 * fold * rising(p), x=-16 * a / 40 * math.sin(2 * math.pi * (p + .04)), odd=odd); k.both('wing2', up=.35 * a * stroke(p - .1), back=12 * fold * rising(p - .05)); k.both('wing3', up=.42 * a * stroke(p - .2), back=10 * fold * rising(p - .1))
    q = p - late; k.both('wingb1', up=low + .85 * a * stroke(q), back=sweep + 6 * fold * rising(q), x=-14 * a / 40 * math.sin(2 * math.pi * (q + .04)), odd=-odd); k.both('wingb2', up=.5 * a * stroke(q - .14), back=12 * fold * rising(q - .08))
def arms(k, u, feel=0, spread=0, reach=0, n=1):
    """All six: feel = how much they grope about (each in its own time), spread outwards, reach forwards."""
    for i, (b, ph, sp) in enumerate(((P[0], 0, 1), (P[1], .37, .8), (P[2], .71, .6))):
        for s, o in (('l', 0), ('r', .23)):
            m = 1 if s == 'l' else -1; w = wave(u, n + i % 2, ph + o) * feel; v = wave(u, n + (i + 1) % 2, ph + o + .3) * feel
            k.rot(f'{b}1_{s}', x=-reach * (1 - .12 * i) + 10 * w, y=-m * (spread * sp + 6 * v))
            if b + '2_' + s in k.i: k.rot(f'{b}2_{s}', x=-.35 * reach - 14 * v, y=-m * (.25 * spread * sp))
            if b + '3_' + s in k.i: k.rot(f'{b}3_{s}', x=.25 * reach + 16 * w)
def mouth(k, a, nod=0): k.rot('jaw', x=a); k.rot('Head', x=nod - .16 * a)
# Hover, 3.6 s: five slow heavy beats, the fourth nearly fails; it sinks, sways, and hauls itself up again. The mouth works as if it sang.
A = [1, .9, 1.05, .45, 1.3]; Z = heave(A, .24)
def idle(k, t, u):
    p, a = beats(A, u); k.move('pelvis', z=Z(u), x=.05 * wave(u, 1, .2)); wings(k, p, 30 * a, up=2, low=2, odd=6 * wave(u, 1, .3)); k.rot('pelvis', x=2 + 4 * wave(u, 1, .1), y=5 * wave(u, 1, .35), z=7 * wave(u)); k.rot('belly', x=5 * wave(u, 2, .2))
    tic = jerk(t, 2.35, .06, .12, .3); mouth(k, -13 + 9 * wave(u, 2, .1) + 26 * tic, nod=-4 + 4 * wave(u, 1, .6)); k.rot('Head', y=9 * tic + 3 * wave(u, 1, .8), z=-6 * wave(u, 1, .1)); arms(k, u, feel=1, spread=2 + 4 * tic)
k.clip('idle', 3.6, idle, loop=True, springs=SAG + LIMP + FLAP)
# Travelling: the face leans into the wind, wings rowing hard, all the arms streaming behind.
B = [1, .85, 1.15]; ZF = heave(B, .16)
def fly(k, t, u):
    p, a = beats(B, u); d = stroke(p + .1); k.move('pelvis', z=ZF(u)); wings(k, p, 40 * a, up=4, low=4, fold=1.2, odd=5 * wave(u)); k.rot('pelvis', x=30 + 4 * d, y=3 * wave(u)); k.rot('belly', x=8); mouth(k, -8 + 8 * wave(u, 3), nod=-18 - 4 * d); arms(k, u, feel=.6, spread=-3, reach=-26, n=1)
k.clip('fly', 1.7, fly, loop=True, springs=SAG + LIMP + FLAP, wind=(0, 20, 0))
# Gliding: wings held out and shaking under the weight, turning slowly, the arms opening and closing under it.
def glide(k, t, u):
    q = 1.2 * wave(u, 14) + .8 * wave(u, 23, .3); k.move('pelvis', z=.06 * wave(u), x=.05 * wave(u, 1, .25)); k.both('wing1', up=8 + 3 * wave(u) + q * .3, odd=6 * wave(u, 1, .2)); k.both('wing2', up=3 + q * .4); k.both('wing3', up=6 + 2 * wave(u, 2, .3) + q)
    k.both('wingb1', up=10 + 3 * wave(u, 1, .4) - q * .3, odd=-5 * wave(u, 1, .2)); k.both('wingb2', up=7 + 2 * wave(u, 2, .6) - q); k.rot('pelvis', x=20 + 3 * wave(u, 1, .3), y=7 * wave(u, 1, .1), z=5 * wave(u)); k.rot('belly', x=4 * wave(u, 2)); mouth(k, -6 + 12 * wave(u, 1, .2), nod=-11); k.rot('Head', z=9 * wave(u, 1, -.1), y=5 * wave(u, 1, .3)); arms(k, u, feel=1.2, spread=6 + 6 * wave(u, 1, .5), reach=-8)
k.clip('glide', 3.4, glide, loop=True, springs=SAG + LIMP + FLAP, wind=(0, 11, 0))
# The warning, held .85 s: it rears back, wings wrenched up, six arms flung wide, and stops dead with every mouth open.
def attack2(k, t, u):
    r = ramp(0, .28, t); s = ramp(.30, .40, t); g = ramp(.82, 1.05, t); q = tremble(t, 13) * s * (1 - g); k.move('pelvis', z=.18 * r - .06 * s, y=.10 * r - .06 * g)
    k.both('wing1', up=30 * r - 12 * g, back=-4 * r + 32 * g, x=-8 * r); k.both('wing2', up=10 * r + .6 * q, back=16 * g); k.both('wing3', up=12 * r + 1.4 * q, back=14 * g); k.both('wingb1', up=34 * r - 16 * g, back=-4 * r + 34 * g); k.both('wingb2', up=12 * r - 1.4 * q, back=16 * g)
    k.rot('pelvis', x=-12 * r - 6 * s + 34 * g + .5 * q); k.rot('belly', x=-14 * r + 18 * s); mouth(k, -13 - 11 * r + 58 * s + 1.2 * q, nod=12 * r - 16 * s - 10 * g); k.rot('Head', y=7 * r - 7 * s); arms(k, 0, 0, spread=-8 * r + 44 * s - 22 * g, reach=6 * r + 16 * s + 40 * g)
k.clip('attack2', 1.05, attack2, springs=SAG + FLAP)
# Falling on its prey: wings swept back and rattling, the open mouth in front, six arms snatching one after another.
def dive(k, t, u):
    q = wave(u, 15); r = wave(u, 11, .2); k.both('wing1', up=22 + 2 * r, back=50, x=-12); k.both('wing2', up=2 * q, back=22); k.both('wing3', up=4 * r, back=18 + 2 * q); k.both('wingb1', up=8 - 2 * r, back=54, x=-10); k.both('wingb2', up=-4 * q, back=24)
    k.rot('pelvis', x=40, y=5 * wave(u)); k.rot('belly', x=10 + 4 * wave(u, 2)); mouth(k, 34 + 5 * wave(u, 4), nod=-26); k.rot('Head', y=5 * wave(u, 1, .1))
    for i, b in enumerate(P):
        for s, o in (('l', 0), ('r', .5)):
            g = wave(u, 2, i * .33 + o); h = wave(u, 2, i * .33 + o - .12); m = 1 if s == 'l' else -1; k.rot(f'{b}1_{s}', x=-(88 - 12 * i) + 13 * g, y=-m * (10 - 10 * max(0, g)))
            if b + '2_' + s in k.i: k.rot(f'{b}2_{s}', x=-10 - 22 * h, y=m * 6 * max(0, h))
            if b + '3_' + s in k.i: k.rot(f'{b}3_{s}', x=18 - 34 * h)
k.clip('dive', 1.0, dive, loop=True, springs=SAG + FLAP, wind=(0, 24, 0))
# Shot: the whole weight is knocked round, a wing gives way, the arms fly up.
def hit(k, t, u):
    j = jerk(t, 0, .05, .07, .4); k.move('pelvis', y=.18 * j, z=-.12 * jerk(t, .06, .12, .05, .32)); k.both('wing1', up=2 - 20 * j, back=14 * j, odd=36 * j); k.both('wing2', up=-14 * j, back=14 * j); k.both('wing3', up=-14 * j); k.both('wingb1', up=2 - 16 * j, back=12 * j, odd=-28 * j); k.both('wingb2', up=-14 * j)
    k.rot('pelvis', x=2 - 16 * j, y=9 * j, z=14 * j); k.rot('belly', x=18 * j); mouth(k, -13 + 44 * j, nod=-4 - 12 * j); k.rot('Head', y=-10 * j); arms(k, 0, 0, spread=2 + 22 * j, reach=26 * j)
k.clip('hit', .66, hit, springs=SAG + LIMP + FLAP)
# Killed: the wings fly up as it drops out of them, then fold down over it; the faces sag, the arms curl in like a dead spider's.
def death(k, t, u):
    j = jerk(t, 0, .06, .05, .3); f = ramp(.08, .7, t); g = ramp(.5, 1.4, t); q = tremble(t, 8) * (1 - ramp(.7, 1.3, t)) * f
    k.rot('pelvis', x=-14 * j + 18 * g, y=16 * f, z=12 * f); k.rot('belly', x=16 * f); mouth(k, -13 + 40 * j + 36 * f, nod=-14 * f + 26 * g); k.rot('Head', y=14 * f)
    k.both('wing1', up=42 * f - 96 * g + 2 * q, back=8 * f + 30 * g, odd=26 * f); k.both('wing2', up=14 * f - 44 * g, back=12 * g); k.both('wing3', up=16 * f - 40 * g + 3 * q); k.both('wingb1', up=48 * f - 92 * g - 2 * q, back=8 * f + 24 * g, odd=-20 * f); k.both('wingb2', up=20 * f - 46 * g - 3 * q)
    for i, b in enumerate(P):
        for s, m in (('l', 1), ('r', -1)):
            c = ramp(.42 + .1 * i + (.07 if s == 'r' else 0), 1.3, t); k.rot(f'{b}1_{s}', x=-20 * f + (30, 8, -46)[i] * c, y=-m * (34 * f - 40 * c))
            if b + '2_' + s in k.i: k.rot(f'{b}2_{s}', x=-12 * f - (92, 84, 70)[i] * c, y=-m * 34 * c)
            if b + '3_' + s in k.i: k.rot(f'{b}3_{s}', x=-10 * f - 74 * c)
k.clip('death', 1.5, death, springs=SAG + FLAP, ground=(.2, .62))   # the game lets it fall for .6 s: from then on its lowest point lies on the ground
k.finish()
