# Find a clean gait cycle (or calm idle span) in a long 100STYLE take. Prints JSON: {start, end, yaw} in source frames (60 fps).
import sys, json, re, numpy as np
def parse(path):
    txt = open(path).read()
    hier, motion = txt.split('MOTION')
    names, chans = [], []
    for line in hier.splitlines():
        t = line.split()
        if not t: continue
        if t[0] in ('ROOT', 'JOINT'): names.append(t[1])
        if t[0] == 'CHANNELS': chans.append((names[-1], t[2:]))
    cols = []
    for n, cs in chans: cols += [(n, c) for c in cs]
    lines = motion.strip().splitlines()
    ft = float(lines[1].split(':')[1])
    data = np.loadtxt(lines[2:], dtype=np.float32)
    return cols, data, ft
def find(path, kind):
    cols, d, ft = parse(path)
    idx = {c: i for i, c in enumerate(cols)}
    rot = lambda n: [idx[(n, c)] for c in ('Yrotation', 'Xrotation', 'Zrotation')]
    feat_bones = ['LeftHip', 'RightHip', 'LeftKnee', 'RightKnee', 'LeftShoulder', 'RightShoulder', 'LeftElbow', 'RightElbow', 'Chest']
    F = d[:, sum([rot(b) for b in feat_bones], [])]
    yaw = d[:, idx[('Hips', 'Yrotation')]]
    px, pz = d[:, idx[('Hips', 'Xposition')]], d[:, idx[('Hips', 'Zposition')]]
    n = len(d)
    if kind == 'FW': L0, L1 = 54, 90
    elif kind == 'FR': L0, L1 = 32, 56
    else: L0, L1 = 150, 260
    best = (1e9, 0, 0)
    for L in range(L0, L1, 1):
        a = F[:n - L]; b = F[L:]
        diff = np.abs(((a - b) + 180) % 360 - 180).sum(1)
        # yaw stays put across the span (walking straight / standing still)
        yawd = np.abs(((yaw[:n - L] - yaw[L:]) + 180) % 360 - 180)
        cost = diff + yawd * 4
        if kind != 'ID':
            # must actually travel (a real step cycle), at a steady speed
            dist = np.hypot(px[L:] - px[:n - L], pz[L:] - pz[:n - L])
            cost = cost + np.where(dist < (40 if kind == 'FW' else 80) * L / 60, 500, 0)
        # avoid the first and last seconds of the take
        cost[:120] += 1000; cost[-120:] += 1000
        i = int(np.argmin(cost))
        if cost[i] < best[0]: best = (float(cost[i]), i, i + L)
    s, e = best[1], best[2]
    # mean travel heading over the span (for walks), else hips yaw
    if kind != 'ID':
        hd = np.degrees(np.arctan2(px[e] - px[s], pz[e] - pz[s]))
    else:
        hd = float(np.mean(yaw[s:e]))
    return {'start': s, 'end': e, 'cost': round(best[0], 1), 'heading': float(hd), 'ft': ft}
if __name__ == '__main__':
    out = {}
    for p in sys.argv[1:]:
        k = re.search(r'_(ID|FW|FR)\.bvh$', p).group(1)
        out[p.split('/')[-1][:-4]] = find(p, k)
    print(json.dumps(out))
