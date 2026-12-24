# python3 -I locks.py pieces.json : lays out the hair (lopsided: long over the viewer's left shoulder and chest) and the torn linen that trails from the legs
import json, sys, random, math
p = sys.argv[1]; K = json.load(open(p)); r = random.Random(4); L = []; skip = []; back = K['hair'].get('back', .10); U = r.uniform
def lock(t, az, ln, w, off, ax, ay, far=True):
    if not far: skip.append(len(L))
    L.append([round(x, 4) for x in (t, az, ln, w, off)] + [r.randrange(8), round(ax, 3), round(ay, 3)])
def fan(az): return min(1, .15 + (abs(az) - 60) / 95)   # side locks leave the parting further forward than back ones
# under layer: broad locks round the back and sides
for i in range(18):
    az = 78 + (360 - 156) * i / 17 + U(-3, 3); az = az if az <= 180 else az - 360; a = math.radians(az); lock(fan(az), az, U(.66, .86) + (.16 if az < 0 else 0), U(.050, .068), .006, math.sin(a) * .15, .02 - math.cos(a) * .10)
for az, ax in ((176, .03), (-172, -.035), (-179, 0), (165, .07), (-162, -.075)): lock(U(.8, 1), az, U(.72, .95), .062, .007, ax, .13)   # the nape
# front curtains: over the temple, down beside the face, over the shoulder, onto the chest; many narrow locks, none like its neighbour
for i in range(13): f = i / 12; lock(.26 * f, -58 - 31 * f + U(-3, 3), U(.84, 1.22), U(.020, .030), U(.012, .026), -.095 - .095 * f + U(-.015, .015), -.20 + .08 * f, i % 2 == 0)
for i in range(11): f = i / 10; lock(.26 * f, 58 + 31 * f + U(-3, 3), U(.46, .82), U(.018, .030), U(.012, .024), .105 + .08 * f + U(-.012, .012), -.14 + .10 * f, i % 2 == 0)
# upper layer: narrower, uneven, stands a little off
for i in range(34):
    az = 80 + (360 - 160) * i / 33 + U(-5, 5); az = az if az <= 180 else az - 360; a = math.radians(az); lock(fan(az), az, U(.50, 1.02), U(.015, .030), U(.012, .024), math.sin(a) * .17 + U(-.02, .02), .03 - math.cos(a) * .12, i % 2 == 0)
# wet wisps
for az, ln, ax in ((-60, 1.22, -.09), (-70, 1.0, -.14), (-84, 1.28, -.17), (-95, 1.1, -.2), (-125, 1.1, -.16), (-160, 1.1, -.06), (150, .96, .08), (110, .9, .17), (78, .94, .16), (66, .84, .12), (58, .62, .10), (-76, 1.3, -.15), (-64, 1.15, -.12), (70, 1.02, .14), (-105, 1.2, -.18), (130, 1.05, .14), (-140, 1.15, -.12), (-54, .5, -.085), (52, .40, .09)): lock(max(0, fan(az) - .1), az, ln, U(.008, .013), U(.014, .022), ax, -.18 if abs(az) < 90 else .1, False)
# wet strands stuck to the face itself
for t, az, ln, w, ax in ((0, -20, .40, .0060, -.052), (0, -8, .27, .0045, -.030), (0, 14, .33, .0055, .046), (0, 30, .24, .0042, .070)): lock(t, az, ln, w, .006, ax, -.24, False); L[-1].append(1)
skip.append(17); K['hair'] = dict(K['hair'], locks=L, far_skip=skip, wild=.34, slack=.026, fall=.8, gap=.004, parting=[0.0, -.075, .085])
K['rags'] = dict(axis=[0.0, .12], strips=[[-70, 1.00, .74, .062, 0], [-92, .84, .62, .044, 1], [-112, .72, .80, .060, 1], [-25, .80, .46, .034, 1], [28, .78, .56, .044, 0], [58, .92, .60, .038, 1], [80, .66, .72, .058, 1], [112, .92, .86, .056, 0], [160, .80, .90, .066, 1], [-150, .62, .74, .060, 0], [178, .60, .66, .040, 0]])
json.dump(K, open(p, 'w'), indent=1); len(skip) and None; print(len(L), 'locks', len(skip), 'near only')
