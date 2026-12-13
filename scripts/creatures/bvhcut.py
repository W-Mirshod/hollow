# Cut the best gait cycle / idle span out of 100STYLE takes into small BVH files (60 fps rows kept as they are).
# usage: python3 bvhcut.py <out dir> <take.bvh>[:kind[:minlen:maxlen]] ...   kind = ID|FW|FR (default from the file name)
# Writes <out>/<take>.bvh and appends {take: {frames, heading, speed m/s, cost}} to <out>/clips.json
import sys, json, re, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bvhloop import parse

def best_span(path, kind, L0=None, L1=None):
    cols, d, ft = parse(path)
    idx = {c: i for i, c in enumerate(cols)}
    rot = lambda n: [idx[(n, c)] for c in ('Yrotation', 'Xrotation', 'Zrotation')]
    feat = ['LeftHip', 'RightHip', 'LeftKnee', 'RightKnee', 'LeftShoulder', 'RightShoulder', 'LeftElbow', 'RightElbow', 'Chest', 'Neck']
    F = d[:, sum([rot(b) for b in feat], [])]
    yaw = d[:, idx[('Hips', 'Yrotation')]]
    px, py, pz = (d[:, idx[('Hips', a + 'position')]] for a in 'XYZ')
    n = len(d)
    if L0 is None:
        L0, L1 = {'FW': (54, 96), 'FR': (30, 60), 'ID': (180, 300)}[kind]
    best = (1e18, 0, 0)
    for L in range(L0, L1):
        a, b = F[:n - L], F[L:]
        diff = np.abs(((a - b) + 180) % 360 - 180).sum(1)
        yawd = np.abs(((yaw[:n - L] - yaw[L:]) + 180) % 360 - 180)
        cost = diff + yawd * 4 + np.abs(py[:n - L] - py[L:]) * 3
        if kind != 'ID':
            dist = np.hypot(px[L:] - px[:n - L], pz[L:] - pz[:n - L])
            cost = cost + np.where(dist < (35 if kind == 'FW' else 70) * L / 60, 500, 0)
            # a straight stretch: yaw inside the span must not wander (turns read as a limp)
        else:
            dist = np.hypot(px[L:] - px[:n - L], pz[L:] - pz[:n - L])
            cost = cost + dist * 2
        cost[:120] += 1e6; cost[-120:] += 1e6
        i = int(np.argmin(cost))
        if cost[i] < best[0]: best = (float(cost[i]), i, i + L)
    c, s, e = best
    dist = float(np.hypot(px[e] - px[s], pz[e] - pz[s]))
    return dict(start=s, end=e, cost=round(c, 1), speed=round(dist / 100 / ((e - s) * ft), 3), ft=ft)

def write_trim(src, dst, s, e, pad=0):
    txt = open(src).read()
    hier, motion = txt.split('MOTION')
    lines = motion.strip().splitlines()
    rows = lines[2:][s:e + 1 + pad]
    with open(dst, 'w') as f:
        f.write(hier + 'MOTION\nFrames: %d\n%s\n' % (len(rows), lines[1]))
        f.write('\n'.join(rows) + '\n')

if __name__ == '__main__':
    out = sys.argv[1]
    meta_path = os.path.join(out, 'clips.json')
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
    for arg in sys.argv[2:]:
        parts = arg.split(':')
        p = parts[0]
        take = os.path.basename(p)[:-4]
        kind = parts[1] if len(parts) > 1 and parts[1] else re.search(r'_(ID|FW|FR)$', take).group(1)
        L0 = int(parts[2]) if len(parts) > 2 else None
        L1 = int(parts[3]) if len(parts) > 3 else None
        r = best_span(p, kind, L0, L1)
        name = take if len(parts) < 3 else f'{take}_{L0}'
        write_trim(p, os.path.join(out, name + '.bvh'), r['start'], r['end'])
        r['frames'] = [0, r['end'] - r['start']]
        meta[name] = r
        print(name, json.dumps(r), flush=True)
    json.dump(meta, open(meta_path, 'w'), indent=1)
