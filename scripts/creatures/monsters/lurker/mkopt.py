# adds the bone list (and autorig's options) to a joints file: python3 mkopt.py joints.json
import json, sys; sys.path.insert(0, '/root/m/lurker/anim'); from rig import BONES
f = sys.argv[1]; J = json.load(open(f)); o = J.get('_opt') or {}
o.update(dict(bones=[list(b) for b in BONES], blur=o.get('blur', .022), blur_iters=2, heat_proxy=40000, proxy_merge=.003, island_min=.03, no_deform=[])); J['_opt'] = o; json.dump(J, open(f, 'w'), indent=1)
