# joints of the Choir, read off the front and side views of its raw shape (generator units; the picture's right is its left) -> guess.json for
# joints_free.py, and regions.json for flylow.py: where triangles and texture sharpness go
import json, os
K, X0, Z0 = 2.8 / .706, .0055, -.329; g = lambda x, y, z: [round((x and x - 0) * K, 4), round((z - Z0) * K, 4), None, round(y * K, 4)]; q = lambda x, z: [round((x) * K, 4), round((z - Z0) * K, 4)]
J = dict(root=g(0, -.05, .075), belly=g(0, .055, -.015), end=g(0, .24, -.12), face=g(0, -.17, .085), crown=g(0, -.25, .21), hinge=g(0, -.205, .055), chin=g(0, -.29, -.055),
         u0_l=g(.118, -.065, .095), u1_l=g(.245, -.018, .253), u2_l=g(.375, .08, .322), u3_l=g(.492, .172, .37), v0_l=g(.118, 0, .06), v1_l=g(.288, .155, .10), v2_l=g(.463, .292, .112),
         a0_l=g(.118, -.105, .03), a1_l=g(.165, -.0955, -.082), a2_l=g(.203, -.208, -.178), a3_l=g(.198, -.22, -.295), b0_l=g(.09, -.02, 0), b1_l=g(.13, .059, -.102), b2_l=g(.12, .008, -.30), c0_l=g(.065, .20, -.06), c1_l=g(.07, .298, -.22))
B = [['pelvis', 'root', 'belly', None, 2.5], ['belly', 'belly', 'end', 'pelvis', 1.6], ['Head', 'face', 'crown', 'pelvis', 1.3], ['jaw', 'hinge', 'chin', 'Head', .05],
     ['wing1_l', 'u0_l', 'u1_l', 'pelvis'], ['wing2_l', 'u1_l', 'u2_l', 'wing1_l'], ['wing3_l', 'u2_l', 'u3_l', 'wing2_l'], ['wingb1_l', 'v0_l', 'v1_l', 'pelvis'], ['wingb2_l', 'v1_l', 'v2_l', 'wingb1_l'],
     ['arma1_l', 'a0_l', 'a1_l', 'pelvis'], ['arma2_l', 'a1_l', 'a2_l', 'arma1_l'], ['arma3_l', 'a2_l', 'a3_l', 'arma2_l'], ['armb1_l', 'b0_l', 'b1_l', 'pelvis'], ['armb2_l', 'b1_l', 'b2_l', 'armb1_l'], ['armc1_l', 'c0_l', 'c1_l', 'belly']]
Z = lambda z: round((z - Z0) * K, 3); Y = lambda y: round(y * K, 3)
json.dump(dict(J, _opt={'bones': B, 'voxel': .016, 'sharp': 6, 'smooth': 3, 'masks': [{'bone': 'jaw', 'from': 'Head', 'z': [Z(0), Z(.06)], 'y': [Y(-.225), Y(-.18)]}]}), open('guess.json', 'w'), indent=1); print(len(B) + sum(b[0].endswith('_l') for b in B), 'bones')
R = {'height': 2.8, 'x0': X0, 'tris': {'body': 10000} if os.environ.get('SOLO') else {'body': 6100, 'face': 3900}, 'first': 50000, 'seen': 1, 'density': .8, 'keep': 0, 'regions': [
    {'at': q(.33, .19), 'r': [.24 * K, .22 * K], 'density': .45, 'face': 'back'}, {'at': q(.33, .19), 'r': [.24 * K, .22 * K], 'density': .75, 'face': 'front'},
    {'at': q(0, .085), 'r': [.15 * K, .15 * K], 'keep': .55, 'density': 1.5, 'face': 'front'}, {'at': q(0, .085), 'r': [.15 * K, .15 * K], 'density': .7, 'face': 'back'},
    {'at': q(.2, -.25), 'r': [.05 * K, .08 * K], 'keep': .5, 'density': .9}, {'at': q(.12, -.28), 'r': [.05 * K, .05 * K], 'keep': .5, 'density': .9},
    {'at': q(0, .07), 'r': [.066 * K, .15 * K], 'keep': .4, 'density': 3.4, 'face': 'front'}, {'at': q(0, .07), 'r': [.066 * K, .15 * K], 'density': .9, 'face': 'back'}]}
json.dump(R, open('regions.json', 'w'), indent=1)
