# The severed head's own clips (air.py explains P, S, ease, pulse, cfg). Its mouth stands wide open at rest: the jaw
# goes from SHUT (teeth meet) over 0 (the picture) to WIDE. It never learned to fly: the wings fight each other, one
# gives out, it drops, tips over and catches itself, and all the while it snaps at the air.
SHUT, WIDE = -14, 18


def key(u, pts):
    """smooth steps through (u, value) pairs"""
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if u <= b: return p + (q - p) * ease((u - a) / (b - a)) if u > a else p
    return pts[-1][1]


def beat(P, ph, l, r, up=6, back=0, late=.13, slip=.07):
    """ph in beats; l, r: degrees of each side's inner joint. Hard down, slower up; the hand trails the arm and the
    tip trails the hand, so that the skin cups on the way down and folds on the way up."""
    f = lambda p: S(p + .07 * S(p))
    for d, a, o in (('l', l, 0), ('r', r, slip)):
        p = ph + o
        P.wing('wing1', d, up + a * f(p), back + a * .20 * S(p + .25), a * .38 * S(p + .25))
        P.wing('wing2', d, -4 + a * .72 * f(p - late), a * .26 * S(p - late + .25), a * .16 * S(p - late + .25))
        P.wing('wing3', d, -3 + a * .62 * f(p - 2 * late), a * .16 * S(p - 2 * late + .25))


def idle(t, u, P):
    drop = pulse(u, .12, .40); catch = pulse(u, .30, .56); trip = pulse(u, .66, .86)
    l = 36 * (1 - .35 * drop + .30 * catch - .60 * trip); r = 40 * (1 - .82 * drop + .28 * catch + .10 * trip)
    ph = 12 * u + .28 * S(u - .1) + .14 * S(2 * u); beat(P, ph, l, r, -5 - 5 * drop, 0, slip=.07 + .10 * S(u))
    P.move(.03 * S(u) + .035 * drop, .02 * S(2 * u + .2), -.13 * pulse(u, .16, .52) + .045 * pulse(u, .44, .70) - .04 * trip - .030 * S(ph - .22) * (l + r) / 76)
    jerk = key(u, [(0, 0), (.555, 0), (.59, 1), (.665, 1), (.72, 0), (1, 0)])
    P.turn('Head', 2 + 5 * S(u + .3) + 15 * pulse(u, .14, .44) - 9 * pulse(u, .38, .60), 5 * S(u) + 19 * pulse(u, .15, .46) - 9 * pulse(u, .38, .62) - 15 * trip - 7 * jerk + 1.6 * S(ph), 8 * S(u + .1) + 13 * jerk)
    P.turn('jaw', key(u, [(0, -5), (.12, -7), (.20, 13), (.34, 10), (.43, -3), (.465, SHUT), (.50, 3), (.53, SHUT), (.57, 6), (.60, SHUT), (.64, SHUT), (.72, 2), (.80, -2), (.835, SHUT), (.875, 0), (1, -5)]) + 1.2 * S(ph + .1)); P.wind = .4; P.damp = .02


def fly(t, u, P):
    ph = 5 * u + .10 * S(u); beat(P, ph, 45 + 5 * S(u), 45 - 6 * S(u), -7, 13, slip=.06)
    P.move(.018 * S(u), 0, -.030 * S(ph - .22)); P.turn('Head', 9 + 5 * S(ph - .1) * .7 + 3 * S(2 * u), 11 * S(u) + 4 * S(3 * u), 7 * S(u + .25))
    P.turn('jaw', key(u, [(0, 4), (.12, 8), (.20, SHUT), (.27, SHUT), (.38, 9), (.50, 6), (.57, SHUT), (.64, 3), (.70, SHUT), (.78, SHUT), (.92, 6), (1, 4)])); P.wind = 7; P.damp = .015


def glide(t, u, P):
    flick = pulse(u, .52, .66); sag = pulse(u, .30, .60)
    for d, k, o in (('l', 1, 0), ('r', -1, .4)):
        P.wing('wing1', d, -15 + 3 * S(u + o) - 5 * k * S(u) - 9 * sag * (k > 0) + 24 * flick * (k > 0) - 14 * pulse(u, .60, .74) * (k > 0) + 1.2 * S(9 * u + o), 7)
        P.wing('wing2', d, -3 + 2.5 * S(7 * u + o) + 2 * S(2 * u + o) - 10 * flick * (k > 0), 4)
        P.wing('wing3', d, -4 + 5 * S(10 * u + o) + 3 * S(6 * u + o))
    P.turn('Head', 4 + 4 * S(u) + 5 * sag, 9 * S(u + .2) - 12 * sag + 7 * flick, 9 * S(u + .5)); P.move(0, 0, -.02 * S(u) - .03 * sag + .03 * flick)
    P.turn('jaw', key(u, [(0, 2), (.25, -6), (.45, 7), (.60, 9), (.66, SHUT), (.74, SHUT), (.84, -2), (1, 2)]) + .8 * S(8 * u)); P.wind = 6; P.damp = .06


def dive(t, u, P):
    """face first, wings swept back like a stooping hawk's, the mouth as wide as it goes"""
    for d, o in (('l', 0), ('r', .37)):
        P.wing('wing1', d, 20 + 2.2 * S(3 * u + o), 34 + 3 * S(2 * u + o)); P.wing('wing2', d, 4 + 3 * S(5 * u + o), 16); P.wing('wing3', d, -2 + 5 * S(6 * u + o), 12)
    P.turn('Head', -13 + 2.5 * S(3 * u), 8 * S(u), 3.5 * S(2 * u + .2)); P.turn('jaw', WIDE - 1.8 + 1.8 * S(6 * u)); P.move(.012 * S(2 * u), 0, .010 * S(3 * u)); P.wind = 15; P.damp = .02


def attack2(t, u, P):
    """it rears up with its teeth clenched and its wings flung high, holds dead still, then screams at you"""
    up = ease(u / .26); go = ease((u - .40) / .10); q = go * (1 - .35 * ease((u - .72) / .28))
    for d, o in (('l', 0), ('r', .11)):
        flap = (1 - up) * 26 * S(5 * u + o) + q * 5 * S(9 * u + o)
        P.wing('wing1', d, 6 + 34 * up - 9 * q + flap, -12 * up + 8 * q); P.wing('wing2', d, 12 * up - 4 * q + .8 * flap + 3 * q * S(11 * u + o), -10 * up); P.wing('wing3', d, 14 * up + .7 * flap + 6 * q * S(13 * u + o), -6 * up)
    P.turn('Head', -26 * up + 20 * go + 2.6 * q * S(13 * u), 9 * up * (1 - go) + 3.0 * q * S(11 * u + .1), -6 * up * (1 - go) + 3.2 * q * S(9 * u)); P.move(0, .07 * up - .15 * go, .09 * up - .04 * go)
    P.turn('jaw', key(u, [(0, -5), (.10, 3), (.20, SHUT), (.40, SHUT), (.49, WIDE), (1, WIDE - 1)]) + 1.5 * q * S(12 * u)); P.wind = .4; P.damp = .02


def death(t, u, P):
    """one spasm, then the wings let go, one after the other; it drops, rolls and comes to rest on its left cheek, the
    white eye up, with a last twitch in one wing. It ends lying on y = 0."""
    sp = pulse(u, 0, .22); a = ease((u - .10) / .42); b = ease((u - .18) / .48); fall = min(1, max(0, (u - .14) / .52)) ** 2; hop = pulse(u, .66, .82) * .035
    tw = pulse(u, .80, .87) + .6 * pulse(u, .90, .96)
    P.turn('Head', -24 * sp + 10 * b, 97 * ease((u - .16) / .50) - 9 * pulse(u, .66, .84), 14 * b); P.move(.0 * b, .02 * b, .05 * sp - .338 * fall + hop)
    P.wing('wing1', 'l', 34 * sp + 53 * a, 34 * a - 8 * sp); P.wing('wing2', 'l', 18 * sp + 2 * a, 14 * a); P.wing('wing3', 'l', 12 * sp - 4 * a, 10 * a)
    P.wing('wing1', 'r', 34 * sp + 34 * b - 8 * tw, 46 * b - 6 * sp); P.wing('wing2', 'r', 18 * sp + 30 * b - 12 * tw, 8 * b); P.wing('wing3', 'r', 12 * sp + 34 * b - 14 * tw, 6 * b)
    P.turn('jaw', key(u, [(0, -5), (.08, WIDE), (.20, WIDE - 3), (.34, -4), (.62, 2), (.68, 12), (.80, 8), (1, 9)]), 0, 5 * b); P.wind = 0; P.floor = .012; P.damp = .10 * ease((u - .45) / .25)


CLIPS = dict(death=death, idle=idle, fly=fly, glide=glide, dive=dive, attack2=attack2)
