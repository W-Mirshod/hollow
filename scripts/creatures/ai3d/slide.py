# How far a planted foot drifts while the body moves at the clip's own speed (cm per step), facing -Y.
import bpy, json, numpy as np

arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
sp = json.loads(arm['hollow'])['speeds']
sc = bpy.context.scene
for t in list(arm.animation_data.nla_tracks):
    arm.animation_data.nla_tracks.remove(t)
for c in ('walk', 'walk2', 'run', 'sprint'):
    a = bpy.data.actions[c]
    arm.animation_data.action = a
    arm.animation_data.action_slot = a.slots[0]
    s, e = [int(x) for x in a.frame_range]
    P = {k: [] for k in ('ball_l', 'ball_r')}
    for f in range(s, e + 1):
        sc.frame_set(f)
        for k in P:
            P[k].append(arm.pose.bones[k].head[:])
    out = []
    for k, p in P.items():
        p = np.array(p)
        y = p[:, 1] - sp[c] * np.arange(len(p)) / 30
        low = p[:, 2] < p[:, 2].min() + 0.025
        runs = []
        i = 0
        while i < len(p):
            j = i
            while j < len(p) and low[j]:
                j += 1
            if j - i >= 4:
                runs.append(100 * abs(y[j - 1] - y[i]))
            i = j + 1
        out += runs
    print('SL', c, sp[c], 'drift cm per planted step', [round(float(x), 1) for x in out])
