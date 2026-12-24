# Which part of the Follower a point belongs to, and how many triangles and how much texture each part is worth.
import numpy as np, json, os
J = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'guess_follower.json')))
H = 2.6
def part(P):
    """0 body, 1 head, 2 face, 3 hand, 4 foot. P in metres, feet at 0, facing -Y."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; o = np.zeros(len(P), int); chin = J['chin'][1]; hx, hy = J['headbox']
    head = (z > chin - .03) & (x < hx); o[head] = 1; o[head & (y < hy) & (z < J['brow'][1])] = 2
    o[(x > J['wrist'][0] - .18) & (z < J['wrist'][1] + .02) & (z > .8)] = 3; o[z < J['ankle'][1] + .05] = 4; return o
