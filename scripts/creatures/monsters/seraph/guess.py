# joints of the Seraph read off its picture (pixels of design.png; the picture's right is its left) -> guess.json for joints_free.py
import json
S = 1.9 / 697; q = lambda x, y, *d: [round((x - 634) * S, 4), round((785 - y) * S, 4), *d]
J = dict(hips=q(634, 520, .6), waist=q(634, 440, .7), breast=q(634, 350, .6), nape=[0, 1.415, None, -.27], skull=[.005, 1.565, None, -.415], crown=[.005, 1.885, None, -.46], hinge=[.008, 1.665, None, -.505], chin=[.008, 1.555, None, -.665],
         t1=q(634, 605), t2=q(634, 668), t3=q(632, 727), t4=q(632, 783),
         w0_l=q(738, 262), w1_l=q(868, 135), w2_l=q(1040, 165), w3_l=q(1205, 255), h0_l=q(812, 290), h1_l=q(806, 395),
         s0_l=q(722, 290), s1_l=q(794, 425), s2_l=q(850, 527), s3_l=q(868, 570), s4_l=q(884, 645))
B = [['pelvis', 'hips', 'waist', None, 1.3], ['spine', 'waist', 'breast', 'pelvis', 1.2], ['chest', 'breast', 'nape', 'spine', 1.7], ['neck', 'nape', 'skull', 'chest'], ['Head', 'skull', 'crown', 'neck', 1.4], ['jaw', 'hinge', 'chin', 'Head', .05],
     ['tail1', 'hips', 't1', 'pelvis'], ['tail2', 't1', 't2', 'tail1'], ['tail3', 't2', 't3', 'tail2'], ['tail4', 't3', 't4', 'tail3'],
     ['wing1_l', 'w0_l', 'w1_l', 'chest'], ['wing2_l', 'w1_l', 'w2_l', 'wing1_l'], ['wing3_l', 'w2_l', 'w3_l', 'wing2_l'], ['trail_l', 'h0_l', 'h1_l', 'wing1_l'],
     ['upperarm_l', 's0_l', 's1_l', 'chest'], ['lowerarm_l', 's1_l', 's2_l', 'upperarm_l'], ['hand_l', 's2_l', 's3_l', 'lowerarm_l'], ['fingers_l', 's3_l', 's4_l', 'hand_l']]
json.dump(dict(J, _opt={'bones': B, 'voxel': .010, 'sharp': 6, 'smooth': 3, 'masks': [{'bone': 'jaw', 'from': 'Head', 'z': [1.61, 1.69], 'y': [-.56, -.47]}]}), open('guess.json', 'w'), indent=1); print(len(B) + sum(b[0].endswith('_l') for b in B), 'bones')
# regions for flylow.py: where triangles and texture sharpness go
R = {'height': 1.9, 'x0': .0031, 'tris': {'body': 6500, 'head': 3050, 'tail': 450}, 'first': 50000, 'density': .9, 'keep': 0, 'regions': [
    {'at': q(980, 220)[:2], 'r': [.72, .55], 'density': .55, 'face': 'back'}, {'at': q(980, 220)[:2], 'r': [.72, .55], 'density': .8, 'face': 'front'},
    {'at': q(634, 400)[:2], 'r': [.24, .42], 'keep': .45, 'density': 1.25, 'face': 'front'}, {'at': q(868, 590)[:2], 'r': [.12, .2], 'keep': .85, 'density': 1.3}, {'at': q(637, 165)[:2], 'r': [.17, .235], 'keep': .3, 'density': 3.2}, {'at': q(637, 165)[:2], 'r': [.17, .235], 'density': 1.6, 'face': 'back'}]}
json.dump(R, open('regions.json', 'w'), indent=1)
