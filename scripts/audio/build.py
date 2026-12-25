"""Builds public/audio/fx/*.mp3 and index.json from Freesound CC0 recordings (see README.md).
   AUDIO_SRC=<folder of <freesound id>.wav> python scripts/audio/build.py [pack ...]"""
import os, sys
import numpy as np
from kit import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'audio', 'fx')


def harvest(clip, n, a=0, b=None, gap=.09, longest=.42, before=.012, st=0, hp=0, lp=0):
    """The n loudest separate hits of a long recording (footsteps, brass, knocks), each cut on its own attack."""
    x = raw(clip)
    from_, to = int(a * SR), len(x) if b is None else int(b * SR)
    hop = 80
    env = np.sqrt(np.convolve(x[from_:to] ** 2, np.ones(320) / 320, 'same')[::hop])
    order, taken = np.argsort(-env), []
    for i in order:
        if len(taken) >= n:
            break
        if all(abs(i - j) * hop / SR > gap + .16 for j in taken):
            taken.append(i)
    out = []
    for i in sorted(taken):
        # Back from the loudest point to where the hit starts.
        k = i
        while k > 0 and i - k < .12 * SR / hop and env[k] > env[i] * .12:
            k -= 1
        start = (from_ + k * hop) / SR - before
        later = [j for j in taken if j > i]
        room = min([longest] + [((from_ + j * hop) / SR - .06) - start for j in later])
        out.append(cut(clip, max(0, start), start + room, st=st, hp=hp, lp=lp, fin=.004, fout=min(.12, room / 3)))
    return out


# ---------- guns ----------
def guns():
    sub = lambda f0=95, f1=38, n=.5: tone(f0, f1, n, .002, 6)
    boom = lambda st=0: cut(434431, 0, .9, st=st, lp=700, snap=True, fout=.4)

    def shot(body, low=-9, tail=None, tail_db=-15, f=(95, 38, .4), drive=1.6, target=-9.5, boom_db=None):
        """A close shot: the recording, a sub punch under it, and air ringing behind it."""
        x = body / np.abs(body).max()
        layers = [np.tanh(x * drive) / np.tanh(drive), (sub(*f), .001, low)]
        if boom_db is not None:
            layers.append((boom(-2), .002, boom_db))
        if tail is not None:
            layers.append((tail, .03, tail_db))
        return master(lay(*layers), target)

    far = lambda st=0, n=1.1: cut(431825, .54, .54 + n, st=st, snap=True, fout=.7, fin=.03)
    far2 = lambda st=0, n=1.1: cut(431822, .31, .31 + n, st=st, snap=True, fout=.7, fin=.03)
    c = lambda i, a=0, n=.6, st=0, **k: cut(i, a, a + n, st=st, snap=True, fout=k.pop('fout', n * .5), **k)
    R = {
        'rifle': [shot(c(404562, 0, .5, -1), -8, far(), -17), shot(c(404561, 0, .5, -1), -8, far2(), -17),
                  shot(c(432366, .06, .6, -1), -8, far(), -18), shot(c(162397, .03, .5, -2), -7, far2(), -17)],
        'pistol': [shot(c(395789, .02, .6), -9, far2(2), -19, target=-10.5), shot(c(392229, 0, .5), -9, far(2), -19, target=-10.5),
                   shot(c(427598, .03, .45), -9, far2(2), -19, target=-10.5)],
        'magnum': [shot(c(49512, 0, .55, -2), -5, far(-3, 1.3), -11, (90, 34, .6), 2.2, -8, -8),
                   shot(c(396316, 0, .27, -1), -5, far2(-3, 1.3), -10, (90, 34, .6), 2.2, -8, -8),
                   shot(c(337166, .04, 1.1, 0), -6, far(-3, 1.3), -12, (90, 34, .6), 2, -8, -10)],
        'shotgun': [shot(c(257963, .03, .95, -1), -6, far(-3, 1.2), -13, (88, 34, .5), 1.8, -8.5),
                    shot(c(159706, .22, 1.0, -1), -6, None, 0, (88, 34, .5), 1.6, -8.5),
                    shot(c(163455, .01, .4, -2), -5, far2(-3, 1.2), -11, (88, 34, .5), 1.8, -8.5)],
        'coach': [shot(c(159705, .1, 1.1, -3), -4, far(-5, 1.3), -11, (82, 31, .7), 2.2, -7.5, -7),
                  shot(c(257963, .03, .95, -4), -4, far2(-5, 1.3), -11, (82, 31, .7), 2.2, -7.5, -7)],
        'auto': [shot(c(233044, 4.04, .5, -3), -6, far(-3), -15, (90, 36, .4)), shot(c(233044, 5.41, .5, -3), -6, far2(-3), -15, (90, 36, .4)),
                 shot(c(163455, .01, .4, -3), -6, far(-4), -15, (90, 36, .4))],
        'smg': [shot(c(390663, 0, .4, 1), -10, None, 0, (110, 46, .2), 1.6, -11), shot(c(392229, 0, .35, 2), -9, None, 0, (110, 46, .2), 1.6, -11),
                shot(c(392226, 0, .35, 2), -10, None, 0, (110, 46, .2), 1.6, -11)],
        'marksman': [shot(c(351777, 2.0, 1.2, -1), -6, far(-2, 1.4), -10, (92, 34, .6), 2, -8),
                     shot(c(431831, 1.26, .85, -2), -6, far2(-2, 1.4), -10, (92, 34, .6), 2, -8)],
        'lmg': [shot(c(388054, 0, .5, -1), -6, far(-1), -17, (92, 40, .3), 2, -9.5), shot(c(370304, .01, .55, 0), -7, far2(-1), -17, (92, 40, .3), 2, -9.5),
                shot(c(162403, 0, .5, -3), -6, far(-1), -17, (92, 40, .3), 2, -9.5)],
        'minigun': [shot(c(388054, 0, .22, 1), -9, None, 0, (110, 50, .12), 1.8, -12), shot(c(404562, 0, .22, 1), -9, None, 0, (110, 50, .12), 1.8, -12),
                    shot(c(162397, .03, .22, 1), -9, None, 0, (110, 50, .12), 1.8, -12)],
        'barrett': [shot(c(386842, 0, 1.2, -5), -3, c(113747, 0, 2.2, -1, lp=900), -7, (84, 28, .9), 2.6, -6.5, -5),
                    shot(c(160355, 3.29, 1.4, -4), -3, c(114049, 0, 2.2, -2, lp=900), -8, (84, 28, .9), 2.4, -6.5, -5)],
        'launcher': [shot(c(157799, .02, .7, -7, lp=2600), -3, c(186949, 0, .8, 0, lp=900), -8, (96, 36, .5), 1.4, -11)],
        'rpg': [shot(lay(c(186932, 1.2, 1.6, 0, lp=5000), (cut(170824, .1, 1.05, fout=.7), 0, -5)), -4, None, 0, (90, 30, .8), 1.8, -8.5, -6)],
        'flare': [shot(lay(c(157799, .02, .6, -4), (cut(170824, .2, 1.05, st=-3, fout=.6), .02, -9)), -5, None, 0, (100, 40, .4), 1.4, -12)],
        'flamer': [master(cut(33943, a, a + .75, fin=.06, fout=.35, drive=1.8), -14) for a in (3.9, 5.2, 6.6)],
        'crossbow': [master(lay(cut(72193, .02, .4, st=2, snap=True), (cut(364722, 0, .3, st=-7, snap=True), 0, -2), (cut(427823, .15, .4), .01, -9), (tone(150, 60, .18), 0, -7)), -15),
                     master(lay(cut(72193, .02, .4, st=0, snap=True), (cut(364724, 0, .3, st=-8, snap=True), 0, -2), (cut(60006, 0, .3), .01, -9), (tone(145, 58, .18), 0, -7)), -15)],
        'nailgun': [master(lay(cut(328768, a, a + .3, snap=True, st=-2), (tone(170, 60, .1), 0, -6)), -14) for a in (.3, 2.15, 4.12)],
        # Explosions: near, and the long rubble after them.
        'boom': [master(lay(cut(113748, 0, 3.2, snap=True, drive=2, fout=1.8), (cut(366088, .08, 3.4, fout=2), 0, -4), (cut(132929, .3, 2.6, fout=1), .1, -14)), -6, .92),
                 master(lay(cut(114049, 0, 3.4, snap=True, drive=2, fout=1.8), (cut(366090, .1, 3.2, fout=2), 0, -5), (cut(132929, 2.9, 5.6, fout=1), .15, -13)), -6, .92),
                 master(lay(cut(211436, 0, 3.2, snap=True, drive=2, fout=1.8), (cut(113747, 0, 3.2, fout=2), 0, -3), (cut(132929, .3, 2.6, fout=1), .12, -14)), -6, .92)],
    }
    return R


# ---------- handling, brass and hits ----------
def foley():
    m = lambda x, t=-20, w=.03: master(x, t, .8, w)
    R = {
        # A bolt or slide slamming home, a small latch, a magazine or shell knocking against the gun.
        'clack': [m(cut(159710, 1.25, 1.42, snap=True, fout=.05)), m(cut(149177, 1.36, 1.5, snap=True, fout=.05)), m(cut(148836, 1.88, 2.06, snap=True, fout=.06)),
                  m(cut(148836, 4.51, 4.7, snap=True, fout=.06)), m(cut(233044, 5.96, 6.14, snap=True, fout=.05))],
        'click': [m(cut(67605, .1, .2, snap=True, fout=.03), -23), m(cut(67605, .6, .68, snap=True, fout=.03), -23), m(cut(148836, 6.18, 6.3, snap=True, fout=.04), -23),
                  m(cut(94122, .1, .22, snap=True, fout=.04), -23), m(cut(406091, 2.49, 2.6, snap=True, fout=.04), -23)],
        'thunk': [m(cut(415296, 1.24, 1.5, st=1, snap=True, fout=.08)), m(cut(415296, 2.16, 2.4, st=1, snap=True, fout=.08)), m(cut(415296, 3.6, 3.86, st=2, snap=True, fout=.08)),
                  m(cut(96137, .02, .24, st=1, snap=True, fout=.08))],
        'brass': [m(x, -26, .05) for x in (cut(337233, 1.36, 2.2, fout=.2), cut(337233, 0, .69, fout=.2), cut(337233, 4.84, 5.46, fout=.2), cut(337233, 8.15, 8.54, fout=.1),
                                           cut(337235, .01, .53, fout=.15))],
        'flesh': [m(lay(cut(360942, 0, .27), (cut(209392, .3, .42, snap=True), 0, -4), (tone(130, 55, .12), 0, -3)), -15), m(lay(cut(361030, 0, .35), (tone(120, 50, .12), 0, -3)), -15),
                  m(lay(cut(402402, 0, .27, st=-2), (cut(413292, 13.17, 13.24, st=-6, snap=True), 0, -5), (tone(130, 55, .12), 0, -2)), -15),
                  m(lay(cut(148972, .16, .5, st=-1), (cut(413292, 10.81, 10.9, st=-7, snap=True), 0, -4), (tone(120, 50, .14), 0, -2)), -15)],
        'bone': [m(lay(cut(144159, .3, .6, snap=True), (cut(360942, 0, .27, st=-2), .01, -6), (tone(120, 50, .1), 0, -5)), -14),
                 m(lay(cut(145361, .38, .56, snap=True), (cut(361030, 0, .3), .012, -5), (tone(120, 50, .1), 0, -5)), -14),
                 m(lay(cut(355052, .1, .5, snap=True, st=-2), (cut(402402, 0, .27, st=-3), .01, -5), (tone(120, 50, .1), 0, -5)), -14)],
        # A body coming apart: the end of a heavy kill.
        'gore': [m(lay(cut(166605, .3, 1.3, st=-3), (cut(361030, 0, .35, st=-5), 0, -2), (cut(355052, .1, .9, st=-4), .03, -5), (tone(100, 40, .3), 0, -3)), -14, .08),
                 m(lay(cut(195952, 0, 1.0, st=-3, snap=True), (cut(360942, 0, .27, st=-6), 0, -2), (cut(249811, 2.8, 3.0, st=-5), .04, -6), (tone(100, 40, .3), 0, -3)), -14, .08)],
        'metal': [m(cut(267893, .27, .69, snap=True, fout=.2), -16), m(lay(cut(340533, 1.2, 1.5, st=5, snap=True, fout=.15), (cut(267893, .27, .4, st=4, snap=True), 0, -5)), -16),
                  m(lay(cut(340533, 3.52, 3.75, st=4, snap=True, fout=.12), (cut(267893, .27, .4, st=2, snap=True), 0, -5)), -16)],
        'stone': [m(lay(cut(109359, .01, .09, st=3), (cut(263931, 2.5, 2.9, st=-2, fout=.2), .004, -7), (tone(170, 80, .05), 0, -8)), -17),
                  m(lay(cut(109359, 1.03, 1.12, st=4, snap=True), (cut(263931, 1.4, 1.8, st=-3, fout=.2), .004, -7), (tone(170, 80, .05), 0, -8)), -17),
                  m(lay(cut(380643, 0, .1, st=2), (cut(263931, .5, .9, st=-2, fout=.2), .004, -6), (tone(170, 80, .05), 0, -8)), -17)],
        'wood': [m(cut(380643, 0, .14, st=-3), -17), m(lay(cut(109359, 1.03, 1.32, snap=True), (cut(380643, 0, .14, st=-6), 0, -4)), -17)],
        'swing': [m(cut(i, a, b, st=-4, fout=.1), -21, .1) for i, a, b in ((60011, 0, .69), (60002, 0, .4), (60006, 0, .39))],
    }
    return R


# ---------- feet ----------
def steps():
    m = lambda x: master(x, -20, .8, .05)
    tread = lambda x, st: master(lay(x, (tone(70, 30, .4, .003, 5), 0, -1), (cut(332661, 0, .25, st=st), 0, -4)), -13, .85, .08)
    dirt, bare = harvest(353799, 6), harvest(197401, 6, st=-3)
    gravel = harvest(401346, 6, longest=.3)
    return {
        'dirt': [m(x) for x in dirt],
        'gravel': [m(x) for x in gravel],
        'grass': [m(x) for x in harvest(264470, 5) + harvest(48248, 3)],
        'stone': [m(x) for x in harvest(50725, 6, 2.4, longest=.24) + [cut(166509, 0, .15)]],
        'wood': [m(x) for x in harvest(405112, 5, longest=.26)],
        'metal': [m(lay(cut(421134, 0, .22), (cut(340533, 4.44, 4.6, st=-3, snap=True), 0, -16))), m(cut(421147, .02, .23)), m(cut(421141, .6, .9, snap=True, st=2)), m(cut(421134, 0, .22, st=-2))],
        'water': [m(x) for x in harvest(189229, 5, longest=.5) + harvest(119086, 2, longest=.5)],
        'snow': [m(x) for x in harvest(382275, 6, longest=.4)],
        'carpet': [m(x) for x in harvest(371017, 5, longest=.3, lp=2600)],
        # The monsters' feet: bare skin, claws, and something that weighs a ton.
        'bare': [m(lay(x, (tone(90, 45, .1), 0, -7))) for x in bare],
        'claw': [m(lay(x, (cut(364722, .0, .2, st=-3, snap=True), .015, -12))) for x in harvest(401346, 4, st=-4, longest=.25)],
        'tread': [tread(cut(334228, a, a + .5, st=-3, drive=1.2, lp=1800, fout=.3), -5) for a in (6.28, 7.45, 11.51)] + [tread(harvest(353799, 3, st=-8, longest=.4)[2], -7)],
    }


# ---------- the danger itself ----------
def danger():
    # Freesound ids of single orchestral notes (Versilian VSCO 2, recorded by Samulis), with the sounding pitch.
    tromb = lambda st=0, n=2.4, k=1.0: lay(cut(375035, 0, n, st=st, fout=.9), (cut(374986, 0, n, st=st - 6, fout=.9), .01, -2), (cut(374953, 0, n, st=st, fout=.9), .015, -4),
                                        (cut(374265, 0, n, st=st, fout=.9), 0, 0))
    gong = lambda i=375532, n=4, st=-3: cut(i, 0, n, st=st, snap=True, fout=n * .6)
    timp = lambda i=373919, st=-4: cut(i, 0, 2.6, st=st, snap=True, fout=1.4)
    bow = lambda i, st, n=3, to=None, **k: cut(i, .15, .15 + n, st=st, to=to, fin=k.get('fin', .15), fout=k.get('fout', .5))
    sub = lambda f0=78, f1=27, n=1.8: tone(f0, f1, n, .004, 4)
    # Strings scraping a semitone apart: nothing in it settles.
    knot = lambda n=2.2, up=0, high=True: lay(bow(372853, 0, n, up), (bow(372858, 1, n, up), 0, -2), (bow(372863, 0, n, up), 0, -5),
                                              (bow(374485, 0, n, up), 0, -5), (bow(374485, 1, n, up), 0, -6), *([(bow(373803, 0, n, up), 0, -9), (bow(373803, 1, n, up), 0, -10)] if high else []))
    unit = lambda x: x / np.abs(x).max()
    braam = lambda st=0, n=2.6: np.tanh(unit(tromb(st, n)) * 2.4)
    m = lambda x, t, w=.3: master(x, t, .9, w)
    hit = lambda: lay((unit(timp()), 0, -2), (unit(timp(373914, -2)), .006, -4), (cut(255111, 0, 3, snap=True, fout=1.8), 0, 0), (cut(394127, 0, 1.6, snap=True, fout=1), 0, -8))
    roll = lambda n: swell(cut(373943, 1, 1 + n, st=-3, fin=.2, fout=.02), 1.6)
    reverse = lambda n, st=-4: swell(cut(375530, 0, n * 2 ** (st / 12), st=st, rev=True, fin=.3, fout=.008), 1.4)
    R = {
        # Jump scare: everything at once, then the room ringing. No voice in it.
        'scare': [m(lay((unit(hit()), 0, 0), (braam(1, 1.3), .0, -5), (unit(knot(1.1)), .0, -7), (unit(gong(375531, 3)), 0, -7), (sub(), 0, -2)), -8, .2),
                  m(lay((unit(hit()), 0, 0), (unit(cut(172407, .7, 2.2, st=-9, fout=.9)), 0, -8), (braam(-1, 1.2), 0, -5), (unit(knot(1.0, 2)), 0, -7), (sub(84, 26, 2), 0, -2)), -8, .2)],
        # Something is seen: the strings climb and the brass opens under them.
        'reveal': [m(space(lay((swell(unit(knot(2.4, 2)), 1.2), 0, -5), (braam(-2, 3), 1.5, -2), (unit(timp()), 1.5, -4), (sub(60, 30, 2), 1.5, -5)), 1.8, .22), -12)],
        # The hunt is on.
        'chase': [m(lay((unit(hit()), 0, -2), (unit(hit()), .46, 0), (braam(0, 2.4), .46, -3), (unit(knot(1.6)), .46, -10)), -9.5),
                  m(lay((unit(hit()), 0, -3), (unit(hit()), .23, -2), (unit(hit()), .69, 0), (braam(-2, 2.4), .69, -3), (unit(knot(1.4, 1)), .69, -11)), -9.5)],
        # Behind you: thin, high and close, one bow dragged over a dead note.
        'behind': [m(lay((unit(bow(373803, -1, 1.4, -.5, fin=.02, fout=.9)), 0, -6), (unit(bow(373803, 0, 1.4, .5, fin=.02, fout=.9)), 0, -7), (unit(bow(374485, 0, 1.4, fin=.02, fout=.9)), 0, -6), (unit(timp(373914, -5)), 0, -11), (sub(60, 30, 1), 0, -8)), -14),
                   m(lay((unit(cut(330136, .3, 1.7, st=-8, fout=.9)), 0, -5), (unit(bow(373803, -2, 1.3, -3, fin=.02, fout=.9)), 0, -8), (unit(timp(373914, -6)), 0, -11), (sub(56, 28, 1), 0, -8)), -14),
                   m(lay((unit(cut(396536, .3, 1.5, st=-14, fout=.8)), 0, -7), (unit(bow(374485, 1, 1.3, .3, fin=.02, fout=.9)), 0, -5), (unit(cut(372778, 0, 1.9, st=-1)), 0, -6), (sub(56, 28, 1), 0, -8)), -14)],
        'nearmiss': [m(lay((unit(cut(60002, 0, .4, st=-9)), 0, -5), (unit(cut(372778, 0, 1.9)), .06, 0), (unit(cut(372860, .15, 1.2, st=-1, fin=.01, fout=.8)), .06, -3), (unit(timp(373914, -4)), .06, -4), (sub(90, 32, .8), .06, -4)), -12, .2)],
        'climax': [m(lay((roll(1.6), 0, -6), (unit(hit()), 1.6, 0), (braam(-3, 3.4), 1.6, -2), (unit(knot(2.8, 1)), 1.6, -9), (unit(gong(375532, 5, -5)), 1.6, -6), (sub(70, 24, 2.6), 1.6, -2)), -8.5)],
        # A wave rising out of the ground.
        'wave': [m(space(lay((roll(2.2), 0, -4), (reverse(2.2), 0, -9), (unit(hit()), 2.2, 0), (braam(-1, 3.4), 2.2, -2), (braam(0, 1.6), 2.95, -7), (sub(66, 25, 2.4), 2.2, -3)), 2, .18), -9.5)],
        'down': [m(space(lay((unit(cut(374735, 0, 3, st=-3, to=-7, fout=1.4)), 0, -2), (unit(cut(374735, 0, 3, st=-4, to=-9, fout=1.4)), 0, -3), (unit(timp(373914, -6)), 0, -2), (unit(gong(375557, 4, -5)), 0, -4), (sub(60, 24, 2.4), 0, -3)), 2.2, .25), -11)],
        'adrenaline': [m(lay((unit(hit()), 0, -1), (braam(2, 1.2), 0, -5), (unit(cut(255111, 0, 1.6, snap=True, st=2, fout=1)), .3, -3)), -10.5, .2)],
        # Before a strike: it draws in and stops dead. The silence after it is the point.
        'riser': [m(lay((roll(2.4), 0, -5), (reverse(2.4), 0, -3), (swell(unit(knot(2.3, 3)), 2), 0, -5)), -13),
                  m(lay((reverse(1.5, -2), 0, -2), (swell(unit(cut(172407, .5, 2.4, st=-6, fin=.2, fout=.01))[:int(1.5 * SR)], 1.8), 0, -7), (swell(unit(knot(1.4, 2)), 2), 0, -5)), -13)],
        # The war drums under a hunt, struck one by one by the score so they can follow the danger.
        'drum': [m(lay((unit(timp(373914, -5)), 0, 0), (cut(255111, 0, .9, snap=True, fout=.6), 0, -4)), -13, .12), m(lay((unit(timp(373928, -5)), 0, 0), (cut(394128, 0, .6, snap=True, st=-3, fout=.4), 0, -8)), -13, .12),
                 m(lay((unit(timp(373914, -7)), 0, 0), (cut(255111, 0, .9, snap=True, st=-1, fout=.6), 0, -4)), -13, .12)],
        'tom': [m(cut(373919, 0, .9, st=-2, snap=True, fout=.6), -16, .12), m(cut(373933, 0, .9, st=-2, snap=True, fout=.6), -16, .12), m(cut(373929, 0, .9, st=-1, snap=True, fout=.6), -16, .12)],
        'low': [m(np.tanh(unit(lay(cut(374270, 0, 1.6, st=-1, fout=.8), (cut(374265, 0, 1.6, fout=.8), 0, -1), (cut(374724, 0, 1.6, st=0, fout=.8), 0, -5))) * 1.6), -15)],
        # Far away, and not far enough.
        'omen': [m(space(x, rt, .8, lp), -21, .4) for x, rt, lp in (
            (cut(53759, .23, 2.6, st=-6, lp=1500), 3.2, 900), (cut(350424, 6.56, 9, st=-10, lp=1600), 3.4, 1100), (cut(410343, 1.43, 4.4, st=-5, lp=1500), 3.2, 900),
            (lay(*[(cut(334228, 6.28, 6.7, st=-5), i * .82, -i) for i in range(4)]), 2.4, 700), (cut(73257, 6.4, 9.4, st=-9), 3, 1500),
            (cut(372901, 0, 1.6, st=-5), 3.2, 1100), (cut(253945, 3.4, 6.2, st=-9, lp=1500), 3.4, 1000), (cut(109359, 1.03, 1.32, st=-5), 2.6, 1800))],
    }
    # Trimmed: the hits come one after another, so their long tails would only pile up.
    for key, n in (('drum', 1.5), ('nearmiss', 1.7), ('behind', 2.3)):
        R[key] = [fade(x[:int(n * SR)], 0, n * .4) for x in R[key]]
    # Two beds that loop: the content repeats every PERIOD seconds, so any loop of that length is seamless.
    R['bed'] = [loop(lay((unit(cut(374010, .4, 9, st=-5)), 0, -2), (unit(cut(374256, .4, 9, st=-6)), .5, -3), (unit(cut(372860, .3, 7.6, st=-4)), .8, -9), (unit(cut(275289, 1, 11, st=-3, lp=500)), 0, -5)), 8, -20)]
    R['knot'] = [loop(lay((unit(knot(6.6, high=False)), 0, 0)), 6, -20)]
    return R


def stings():
    return {k: x for k, x in danger().items() if k not in DREAD}


def dread():
    return {k: x for k, x in danger().items() if k in DREAD}


DREAD = ('omen', 'bed', 'knot')


def loop(x, period, target):
    """Folds a long take over itself so it repeats every `period` seconds, and writes one period plus half a second."""
    n = int(period * SR)
    x = x[:min(len(x), 2 * n)]
    over = len(x) - n
    y = x[:n].copy()
    if over > 0:
        ramp = np.sin(np.linspace(0, np.pi / 2, over)).astype(np.float32)
        y[:over] = y[:over] * ramp + x[n:] * np.sqrt(1 - ramp ** 2)
    y = band(np.concatenate([y, y, y]), hp=30)[n:2 * n]
    y *= 10 ** ((target - loud(y, 1.0)) / 20)
    return np.concatenate([y, y[:SR // 2]])


# ---------- the monsters ----------
def beasts():
    """Seven throats. Deep animals, dead men's groans and wet meat; nothing that could be a woman or a child."""
    v = lambda *p, t=-14: master(lay(*p), t, .88, .2)
    under = lambda i, a, b, st, db=-4, at=0, **k: (cut(i, a, b, st=st, lp=k.pop('lp', 700), fout=.3, **k), at, db)
    c = cut
    return {
        'dead': {
            'idle': [v(c(196718, .2, 2.25, st=-3, fout=.2), t=-18), v(c(196721, .35, 2.0, st=-4, fout=.25), t=-18), v(c(196718, .9, 2.25, st=-6, fout=.3), (c(396048, .35, 1.9, st=-7, fout=.4), 0, -3), t=-18), v(c(396048, .35, 2.3, st=-5, fout=.3), t=-19)],
            'alert': [v(c(193759, .1, 1.65, st=-5, fout=.25), under(20208, 3.3, 5.2, -4)), v(c(261149, .01, 1.9, st=-4, fout=.3), under(196718, .2, 2.2, -8))],
            'attack': [v(c(196720, .2, .85, st=-4, fout=.15), under(157890, .23, 1.3, -4, -2)), v(c(261149, 2.31, 3.77, st=-4, fout=.25), under(196723, .07, 1.6, -7)), v(c(193759, .1, 1.1, st=-3, fout=.2), under(389615, 0, .97, -5, -2))],
            'pain': [v(c(329908, 4.55, 5.23, st=-7, fout=.2), under(261149, 2.4, 3.2, -6, -2, lp=1600)), v(c(218894, 6.18, 6.66, st=-8, fout=.15), under(389615, 0, .6, -5))],
            'death': [v(c(196721, .35, 3.4, st=-4, to=-11, fout=.6), (c(218195, .3, 2.6, st=-6, fout=.8), .3, -9)), v(c(196723, .07, 2.8, st=-5, to=-11, lp=2600, fout=.6), (c(209576, .1, .58, st=-6), 1.2, -8))]},
        'wet': {
            'idle': [v(c(234237, .22, 2.4, st=-5, fout=.3), under(20208, .1, 2, -6, -6), t=-19), v(c(218195, .3, 2.4, st=-8, fout=.3), t=-19), v(c(233111, 3.3, 5.6, st=-7, fout=.3), t=-19)],
            'alert': [v(c(344972, .1, 2.35, st=-6, fout=.2), (c(218195, 3.5, 5, st=-7, fout=.4), .4, -7)), v(c(345731, .97, 1.65, st=-7, fout=.2), (c(234237, 5.3, 6.8, st=-6, fout=.4), .2, -5))],
            'attack': [v(c(261149, .01, 1.3, st=-7, fout=.25), (c(370710, 3.92, 5.0, st=-5, fout=.3), 0, -4)), v(c(157890, .23, 1.36, st=-6, fout=.2), (c(234237, 8.5, 9.6, st=-5, fout=.3), 0, -3)), v(c(345731, .97, 1.65, st=-4, fout=.2), under(389617, .1, 1.2, -9, -3))],
            'pain': [v(c(218195, 4.1, 4.8, st=-4, fout=.2), under(389615, 0, .8, -7, 0, lp=1600)), v(c(218195, 6.7, 7.5, st=-5, fout=.2), under(157890, 2.31, 3.2, -7, -3))],
            'death': [v(c(370710, 2.52, 3.59, st=-6, fout=.3), (c(218195, .3, 3.2, st=-6, to=-12, fout=.9), .5, -2), under(20208, 3.3, 5.6, -7, -4)), v(c(157890, .23, 1.36, st=-6, to=-12, fout=.5), (c(234237, .3, 2.8, st=-7, fout=.8), .3, -3))]},
        'hound': {
            'idle': [v(c(341178, 2.4, 3.8, st=-5, fout=.25), t=-18), v(c(341178, 8.45, 9.85, st=-6, fout=.3), t=-18), v(c(337167, 8.9, 10.7, st=-6, fout=.3), under(395921, 3.4, 5, -8, -6), t=-18)],
            'alert': [v(c(395921, .05, 1.5, st=-5, fout=.25), under(341178, .2, 2, -9)), v(c(434049, 5.6, 6.74, st=-7, fout=.2), under(395921, 3.3, 5, -8))],
            'attack': [v(c(341090, 11.1, 12.3, st=-7, fout=.2), under(395921, 4, 5.4, -7)), v(c(341178, 7.07, 8.28, st=-6, fout=.2), under(345731, .97, 1.6, -5, -5)), v(c(341090, 8.05, 9.2, st=-8, fout=.2), under(395921, .3, 1.8, -7))],
            'pain': [v(c(434049, 1.9, 2.46, st=-7, fout=.15)), v(c(341090, 4.03, 4.75, st=-8, fout=.2), under(341178, .2, .9, -7))],
            'death': [v(c(341090, 5.79, 6.92, st=-7, to=-14, fout=.4), under(341178, 2.4, 3.8, -8, -4, to=-14)), v(c(434049, 11.22, 12.07, st=-7, to=-13, fout=.4), under(395921, 5, 7, -9, -3))]},
        'giant': {
            'idle': [v(c(276577, 1.4, 4.4, st=-4, fout=.5), t=-16), v(c(326743, 6.26, 7.26, st=-6, fout=.25), under(20208, .1, 2.2, -7), t=-16), v(c(410343, 1.43, 4.2, st=-6, fout=.5), t=-16)],
            'alert': [v(c(253945, 3.25, 6.4, st=-8, fout=.6), under(276577, 1.4, 4.4, -7, -3), t=-11), v(c(53759, .23, 2.69, st=-7, fout=.5), under(410343, 1.5, 4.4, -9, -2), (tone(60, 28, 1.4), 0, -8), t=-11)],
            'attack': [v(c(326743, 3.38, 4.38, st=-5, fout=.2), under(185069, 11.4, 13.4, -6, -3), t=-12), v(c(185069, .34, 2.0, st=-5, fout=.3), under(345731, .97, 1.65, -8, -3), t=-12), v(c(253945, .1, 1.6, st=-8, fout=.4), under(326743, 6.26, 7.26, -8, -2), t=-12)],
            'pain': [v(c(157890, 2.31, 3.21, st=-8, fout=.2), under(389615, 0, .97, -9, -2)), v(c(389617, .08, 1.28, st=-8, lp=2600, fout=.2), under(157890, 4, 5, -9, -2))],
            'death': [v(c(253945, .05, 3.2, st=-7, to=-15, fout=1), under(276577, 1.4, 5, -6, -2, to=-13), (tone(48, 24, 1.6), 2.2, -4), t=-11)]},
        'shade': {
            'idle': [v(c(320345, 2.98, 5.4, st=-4, fout=.4), t=-19), v(c(269111, .37, 2.7, st=-8, fout=.4), t=-20), v(c(154637, 13.6, 14.1, st=-5), (c(154637, 10.95, 11.35, st=-5), .7, -2), t=-19)],
            'alert': [v(c(154637, 1.49, 2.06, st=-6, fout=.15), (c(269111, .37, 2, st=-7, fout=.5), .25, -5)), v(c(389708, 1.2, 2.85, st=-10, fout=.4), under(154637, 4.5, 6, -9))],
            'attack': [v(c(154637, 4.46, 5.8, st=-6, fout=.2), under(20208, .1, 1.7, -4)), v(c(154637, 5.8, 7.2, st=-7, fout=.25), (c(146961, .05, 1.2, st=-9, fout=.4), 0, -8)), v(c(320345, 1.64, 2.35, st=-6, fout=.15), under(154637, 8.5, 8.95, -8, -2))],
            'pain': [v(c(154637, 8.52, 8.93, st=-7, fout=.12)), v(c(320345, .27, .56, st=-5, fout=.1), (c(154637, .26, .68, st=-7), .1, -2))],
            'death': [v(c(154637, 4.6, 7.29, st=-7, to=-15, fout=.7), (c(269111, .37, 2.7, st=-9, fout=.8), .8, -5)), v(c(389708, 1.2, 2.85, st=-10, to=-17, fout=.6), (c(320345, 2.98, 5.4, st=-7, fout=.8), .5, -3))]},
        'wing': {
            'idle': [v(c(410343, 1.43, 3.2, st=-3, lp=2200, fout=.4), (c(188041, .06, .38, st=-19, fout=.2), .2, -9), t=-19), v(c(369590, 1.69, 2.75, st=-4, fout=.3), (c(182090, 1.24, 1.83, st=-18, lp=2000, fout=.3), .1, -9), t=-19), v(c(185069, 15.95, 17.4, st=-3, lp=2400, fout=.3), t=-19)],
            'alert': [v(c(319619, 1.39, 1.95, st=-19, fout=.4), under(410343, 1.5, 3.4, -5, -5), t=-13), v(c(350424, .3, 2.0, st=-10, lp=2600, fout=.5), under(188041, .06, .38, -20, -4), t=-13)],
            'attack': [v(c(188041, .86, 1.2, st=-16, fout=.2), under(154637, 4.46, 5.8, -8, -2, lp=2000)), v(c(319619, 7.59, 8.03, st=-17, fout=.25), under(341178, 7.07, 8.28, -7, -3, lp=2000)), v(c(350419, .07, 1.03, st=-10, lp=2800, fout=.3), under(389615, 0, .97, -8, -3))],
            'pain': [v(c(369590, 7.81, 8.69, st=-3, fout=.15), (c(182090, .51, .91, st=-17, fout=.15), 0, -8)), v(c(389617, .08, .9, st=-5, fout=.15), (c(54973, 0, .34, st=-17, fout=.15), 0, -8))],
            'death': [v(c(350424, 6.6, 8.4, st=-9, to=-18, lp=2600, fout=.7), under(410343, 1.5, 4.4, -8, -4)), v(c(319619, .52, 1.05, st=-17, to=-26, fout=.5), under(253945, 4, 6.4, -11, -3, lp=1600))]},
        # The Follower: it hardly speaks. Air through something that has no lungs left.
        'stalk': {
            'idle': [v(c(369590, 1.69, 2.75, st=-7, fout=.3), t=-20), v(c(256519, 6.71, 9.2, st=-6, lp=1500, fout=.5), t=-21), v(c(369590, 4.01, 4.87, st=-8, fout=.25), t=-20), v(c(410343, 1.43, 4.2, st=-8, lp=1400, fout=.6), t=-20)],
            'alert': [v(c(863, .04, 2.6, st=-7, fout=.5), under(276577, 1.4, 4, -7)), v(c(369590, 7.81, 8.69, st=-6, fout=.25), under(389617, .08, 1.28, -10, -2))],
            'attack': [v(c(185069, 7.53, 9.2, st=-6, fout=.3), under(389615, 0, .97, -8, -2)), v(c(396048, .37, 2.0, st=-6, fout=.4), under(326743, 3.38, 4.38, -7, -2))],
            'pain': [v(c(389617, .08, 1.28, st=-7, fout=.2)), v(c(369590, 2.93, 3.85, st=-7, fout=.2))],
            'death': [v(c(863, .04, 3.2, st=-6, to=-13, fout=.9), under(276577, 1.4, 5, -7, -3, to=-13))]},
    }


def main():
    os.makedirs(OUT, exist_ok=True)
    want = set(sys.argv[1:])
    path = os.path.join(OUT, 'index.json')
    index = json.load(open(path)) if os.path.exists(path) else {'mark': MARK, 'packs': {}}
    used = index.pop('used', None) or json.load(open('/tmp/fx-used.json')) if os.path.exists('/tmp/fx-used.json') else {}
    jobs = {'guns': (guns, '80k'), 'foley': (foley, '64k'), 'steps': (steps, '64k'), 'danger': (stings, '72k'), 'dread': (dread, '56k')}
    for name, (make, rate) in jobs.items():
        if want and name not in want:
            continue
        USED.clear()
        index['packs'][name] = pack(name, make(), OUT, rate)
        used[name] = sorted(USED, key=int)
    if not want or 'beasts' in want:
        USED.clear()
        for name, sounds in beasts().items():
            index['packs'][name] = pack(name, sounds, OUT, '56k')
        used['beasts'] = sorted(USED, key=int)
    write_json(path, index)
    write_json('/tmp/fx-used.json', used)


if __name__ == '__main__':
    main()
