# read off the body from the front and the side (metres, front is -y): the spine through the back, hips under the thighs, the jaw's hinge below the ears and its tip on the chin
import json, sys; p = sys.argv[1]; J = json.load(open(p))
J['spine1'][1], J['spine2'][1], J['spine3'][1] = .045, .055, .075; J['hip_l'][0], J['hip_r'][0] = .108, -.118
J['jaw_h'] = [-.012, -.045, 1.775]; J['jaw_t'] = [-.012, -.160, 1.660]; J['headtop'][1] = J['head'][1] - .02; json.dump(J, open(p, 'w'), indent=1)
