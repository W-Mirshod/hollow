# The Mourner: a grave angel. Stone does not flow: it grinds from one pose to the next and stands dead still between.
# Every clip is its own (air.py hands in S = a sine of whole turns, and ease); clip lengths are in mourner.json.
# idle at 0 and at half way, glide at 0 and attack2 at 60 % are also used as standing statues: upright, legs as carved, root at 0.
def steps(u, keys, soft=.05):
    """keys [(when, value[, soft]), ...]: hold each value, then jerk to the next, arriving at `when` and stopping dead (no ease out)."""
    v = keys[0][1]
    for a, b in zip(keys, keys[1:]):
        s = b[2] if len(b) > 2 else soft; k = min(1, max(0, (u - b[0] + s) / s)); v += (b[1] - a[1]) * k ** 1.7
    return v


def grind(u, keys, soft=.05, n=1.0):
    """steps, plus the shiver of stone on stone while it moves, and only then."""
    d = steps(u + .004, keys, soft) - steps(u - .004, keys, soft); return steps(u, keys, soft) + n * .55 * S(u * 61.3) * min(1, abs(d))


def wings(P, up, back=0, fold=0, twist=0, late=0, l=0, r=0):
    """all three blocks a side; late: how far the outer ones hang behind in a slam; l, r: extra on one side"""
    for s, e in (('l', l), ('r', r)): P.wing('wing1', s, up + e, back, twist); P.wing('wing2', s, up * .22 + late, fold); P.wing('wing3', s, up * .14 + late * .9, fold * .7)


def arms(P, reach, open_=0, l=0, r=0, elbow=0):
    """reach 0 (as carved: forward and down) .. 1 (straight out at you); open_: degrees away from the body"""
    for s, k, e in (('l', 1, l), ('r', -1, r)): P.turn('upperarm_' + s, -84 * reach + e, -open_ * k, 14 * reach * k); P.turn('lowerarm_' + s, -14 * reach - e * .5 - elbow); P.turn('hand_' + s, 12 * reach); P.turn('fingers_' + s, 14 * reach)


def claw(P, u, l, r):
    """the fingers close and open in notches"""
    P.turn('fingers_l', grind(u, l, .02)); P.turn('fingers_r', grind(u, r, .02))


def legs(P, a, b): P.turn('legs_01', a); P.turn('legs_02', b)


def idle(t, u, P):
    # two beats: three grinding notches up while she sinks, then one slam that throws her up again
    p = (u * 2) % 1; k = [(0, 0), (.20, 15), (.37, 27), (.54, 38), (.83, -17, .075), (.985, 0, .09)]; a = grind(p, k, .045); slam = steps(p, [(0, 0), (.80, 1, .05), (.90, 0, .06)])
    wings(P, a, 2, 0, late=13 * slam); P.move(0, 0, -.075 * ease((p - .06) / .68) + .135 * ease((p - .77) / .12) - .06 * ease((p - .89) / .11)); P.turn('spine_01', 2.5 * slam); P.turn('spine_02', 2.5 * slam)
    P.turn('neck_01', grind(u, [(0, 5), (.30, 9), (.66, 2), (.94, 5)], .025), 0, grind(u, [(0, 0), (.24, 6), (.44, -9), (.94, 0)], .025))
    P.turn('Head', grind(u, [(0, 7), (.30, 13), (.66, -3), (.94, 7)], .025), grind(u, [(0, 6), (.16, -5), (.44, 15), (.72, -10), (.94, 6)], .025), grind(u, [(0, -4), (.24, 14), (.44, -24), (.80, 6), (.94, -4)], .025))
    P.turn('jaw', grind(u, [(0, -11), (.30, -4), (.36, -11), (.66, 5), (.72, -11)], .02)); arms(P, 0, 0, grind(u, [(0, 0), (.46, -13), (.88, 0)], .03), grind(u, [(0, 0), (.18, -10), (.62, 0)], .03))
    claw(P, u, [(0, 0), (.12, 16), (.20, 30), (.58, 12), (.90, 0)], [(0, 0), (.34, 22), (.52, 6), (.70, 28), (.96, 0)]); P.wind = .4; P.damp = .01


def fly(t, u, P):
    p = (u * 2) % 1; k = [(0, -26), (.22, -4, .10), (.40, 14, .10), (.58, 33, .10), (.90, -26, .17)]; a = grind(p, k, .10); slam = steps(p, [(0, 0), (.84, 1, .10), (.99, 0, .12)])
    wings(P, a, 8, 5, late=14 * slam); P.move(0, 0, .03 - .07 * ease(p / .72) + .07 * ease((p - .76) / .22)); P.turn('pelvis', 30 + 3 * slam); P.turn('spine_01', 4); P.turn('spine_02', 4); P.turn('neck_01', -13); P.turn('Head', -15, grind(u, [(0, 4), (.36, -9), (.86, 4)], .05), grind(u, [(0, 0), (.36, 10), (.86, 0)], .05))
    P.turn('jaw', grind(u, [(0, -6), (.40, 9), (.88, -6)], .05)); arms(P, .42, 6, grind(u, [(0, 0), (.30, -9), (.80, 0)], .05), grind(u, [(0, -8), (.55, 0), (.97, -8)], .05)); legs(P, 10, 9); P.wind = 7; P.damp = .01


def glide(t, u, P):
    # she does not lean into it: the statue simply comes, upright, and only the head grinds round
    wings(P, grind(u, [(0, 5), (.38, 10), (.82, 5)], .03), 4, 2); P.turn('pelvis', grind(u, [(0, 0), (.42, 7), (.86, 0)], .04)); P.turn('neck_01', grind(u, [(0, 3), (.42, -3), (.86, 3)], .04), 0, grind(u, [(0, 0), (.26, 10), (.64, -9), (.92, 0)], .03))
    P.turn('Head', grind(u, [(0, 10), (.42, 2), (.86, 10)], .03), grind(u, [(0, -9), (.26, 12), (.64, -14), (.92, -9)], .03), grind(u, [(0, 0), (.26, 26), (.64, -24), (.92, 0)], .03))
    P.turn('jaw', grind(u, [(0, -12), (.30, 2), (.36, -12), (.70, 6), (.76, -12)], .025)); arms(P, 0, 4, grind(u, [(0, -10), (.50, -22), (.88, -10)], .03), grind(u, [(0, -10), (.34, -2), (.78, -10)], .03))
    claw(P, u, [(0, 6), (.20, 24), (.60, 6)], [(0, 6), (.46, 26), (.90, 6)]); P.wind = 3; P.damp = .01


def dive(t, u, P):
    # a falling statue: wings laid back along the body, both arms out for you, the mouth torn open
    n = .9 * S(u * 9) + .5 * S(u * 13); wings(P, -66 + n, 34, 10, 0, 0, 2, -3); P.turn('pelvis', 60 + .6 * S(u * 7)); P.turn('spine_01', -3); P.turn('spine_02', -6); P.turn('neck_01', -20); P.turn('Head', -30 + n, 1.5 * S(u * 5), 1.8 * S(u * 7)); P.turn('jaw', 27 + 1.4 * S(u * 11))
    arms(P, 1.06, 2, 2.5 * S(u * 8), -2.5 * S(u * 8 + .2)); claw(P, u, [(0, -26), (.30, 14), (.60, -26)], [(0, 10), (.40, -26), (.85, 10)]); legs(P, 4, 7); P.wind = 13; P.damp = .01


def attack2(t, u, P):
    # The warning. Everything stops. The head comes up in notches, the arms open, and the jaw drops far too wide.
    wings(P, grind(u, [(0, 0), (.13, 17), (.29, 32), (.45, 46)], .07), -4); P.turn('spine_02', grind(u, [(0, 4), (.30, -5)], .07)); P.turn('neck_01', grind(u, [(0, 14), (.17, 8), (.33, -1), (.49, -9)], .05))
    P.turn('Head', grind(u, [(0, 22), (.17, 12), (.33, 0), (.49, -13)], .05), grind(u, [(0, 0), (.33, 9), (.57, -8), (.80, 11)], .04)); j = u > .60
    P.turn('jaw', grind(u, [(0, -12), (.40, 2), (.50, 14), (.58, 28), (.80, 32)], .045) + (1.6 * S(u * 13.4) if j else 0)); s = .7 * S(u * 15.1) if j else 0
    arms(P, grind(u, [(0, 0), (.24, .06), (.40, .13), (.56, .20)], .05, 0), grind(u, [(0, 0), (.24, 10), (.40, 21), (.56, 33)], .05), s, -s); claw(P, u, [(0, 0), (.56, -26, .1)], [(0, 0), (.48, -26, .1)]); P.wind = .4; P.damp = .02


def hit(t, u, P):
    # knocked off its pins as one block, then it grinds back in three notches
    k = min(1, u / .09) * steps(u, [(0, 1), (.42, .62), (.68, .28), (.93, 0)], .09); q = .5 * S(u * 17) * (k > .02); wings(P, 14 * k, 16 * k, 0, 0, -8 * k, 14 * k, -10 * k); P.turn('pelvis', -13 * k + q, 9 * k); P.turn('spine_02', -5 * k, 0, 7 * k); P.turn('neck_01', -6 * k); P.turn('Head', 5 - 16 * k, 16 * k, 24 * k)
    P.turn('jaw', -10 + 34 * k); arms(P, .10 * k, 26 * k, -20 * k, 14 * k); claw(P, u, [(0, 0), (.1, -24), (.7, 0)], [(0, 0), (.1, -24), (.8, 0)]); legs(P, -5 * k, 8 * k); P.move(.02 * k, .10 * k, -.03 * k); P.wind = .4


def death(t, u, P):
    # The joints let go one after the other, like a statue coming off its pins; then the whole weight topples and stays down.
    f = lambda a, b: min(1, max(0, (u - a) / (b - a))) ** 1.9; fall = f(.16, .60); thud = (S((u - .60) * 5.5) * 2.4 * (1 - (u - .60) / .18)) if .60 < u < .78 else 0
    P.turn('pelvis', 84 * fall - abs(thud), 11 * f(.24, .60)); P.move(0, -.10 * fall, -.365 * fall)
    wl, wr, wl2, wr2 = f(.04, .22), f(.16, .36), f(.58, .74), f(.62, .84); P.wing('wing1', 'l', -62 * wl + 10 * wl2, 8 * wl - 14 * wl2, 0); P.wing('wing2', 'l', -20 * wl + 6 * wl2, -14 * wl2); P.wing('wing3', 'l', -14 * f(.10, .26), -10 * wl2)
    P.wing('wing1', 'r', -56 * wr + 34 * wr2, 14 * wr - 20 * wr2, 0); P.wing('wing2', 'r', -22 * wr + 4 * wr2, -10 * wr2); P.wing('wing3', 'r', -16 * f(.24, .40), -8 * wr2)
    P.turn('spine_01', 6 * f(.30, .5) - 6 * f(.56, .62)); P.turn('neck_01', 18 * f(0, .12) - 30 * f(.5, .62), 0, 8 * f(.70, .84)); P.turn('Head', 5 + 22 * f(0, .14) - 58 * f(.48, .62), 14 * f(.70, .86), 20 * f(.68, .86)); P.turn('jaw', -10 - 2 * f(0, .1) + 34 * f(.78, .93))
    a, b = f(.10, .26), f(.46, .64); P.turn('upperarm_l', 18 * a - 40 * b, -92 * b); P.turn('lowerarm_l', 14 * a - 6 * b, -18 * b); P.turn('hand_l', 14 * a - 20 * b); P.turn('fingers_l', 8 * a - 12 * b)
    a, b = f(.26, .42), f(.50, .68); P.turn('upperarm_r', 18 * a - 6 * b, 46 * b); P.turn('lowerarm_r', 14 * a + 10 * b, 10 * b); P.turn('hand_r', 14 * a + 6 * b); P.turn('fingers_r', 8 * a - 12 * b)
    legs(P, 6 * f(.36, .56) + 10 * f(.50, .62), 8 * f(.40, .62)); P.wind = 0; P.damp = .03; P.floor = .01


CLIPS = dict(idle=idle, fly=fly, glide=glide, dive=dive, attack2=attack2, hit=hit, death=death)
