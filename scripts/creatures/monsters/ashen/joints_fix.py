# the two jaw halves hinge at the corners of the mouth and reach out to their tips (metres: front is -y)
import json, sys; p = sys.argv[1]; J = json.load(open(p)); h = J['head']; y = h[1] - .03
J['jawh_l'], J['jawt_l'] = [.062, y, 1.625], [.26, y - .02, 1.66]; J['jawh_r'], J['jawt_r'] = [-.072, y, 1.625], [-.28, y - .02, 1.66]; json.dump(J, open(p, 'w'), indent=1)
