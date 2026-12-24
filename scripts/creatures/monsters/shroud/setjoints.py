# python3 -I setjoints.py joints_new.json joints.json : corrections by hand to the joints read off the picture (depths measured on the shape, jaw hinge under the ear, long hair chains)
import json, sys
J = json.load(open(sys.argv[1])); J.update(jaw=[.0065, -.070, 2.268], chin=[.0065, -.165, 2.135], neck=[.006, .045, 2.09], head=[.0065, -.012, 2.225], headtop=[.0065, -.075, 2.495], g1=[.004, .075, 1.21], g2=[.004, -.030, .955], g3=[.004, .075, .69], g4=[.006, .30, .44], g5=[.01, .33, .14],
    hair0_l=[.100, -.010, 2.29], hair1_l=[.135, -.010, 2.0], hair2_l=[.145, -.020, 1.62], hair0_r=[-.095, -.010, 2.29], hair1_r=[-.130, -.010, 2.0], hair2_r=[-.150, -.020, 1.50])
json.dump(J, open(sys.argv[2], 'w'), indent=1)
