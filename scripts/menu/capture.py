# Photographs the menu's scene out of the running level (lab.cjs must be up). Writes PNGs into the folder given.
import base64, io, json, os, sys, time, urllib.request
from PIL import Image
def run(js):
    r=urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request('http://127.0.0.1:3199/run',data=js.encode()),timeout=300).read().decode()
    if r.startswith('ERR'): raise SystemExit(r)
    return json.loads(r)
def img(u): return Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB')
HERE=os.path.dirname(os.path.abspath(__file__));OUT=sys.argv[1]
BASE=open(os.path.join(HERE,'figures.js')).read()
def shoot(cfg,name):
    o=run('const C='+json.dumps(cfg)+';'+BASE)
    for k,v in o['img'].items(): img(v).save(os.path.join(OUT,f'{name}-{k}.png'))
    return o['info']

print(run(open(os.path.join(HERE,'cast.js')).read()));time.sleep(2)
# Upright and wide screens have their own picture; far and near are the two stands the dead take.
L=dict(eye=[0,.9,92],pitch=.175,yaw=.253,fov=44,size=[2880,1620])
far=[[0,27,0,0],[1,17,-.2,.2],[2,21,.115,-.1],[3,25,-.3,.1],[4,31,.2,0],[5,18,.235,-.2],[7,29,-.44,.2],[8,34,-.1,0],[9,27,.32,0]]
near=[[0,22.5,0,0],[1,9,-.17,.1],[2,12.5,.15,-.1],[3,15,-.33,.1],[4,20,.235,0],[5,9.5,.3,-.15],[7,19,-.46,.2],[8,22,-.13,0],[9,16,.37,0]]
shoot(dict(L,plate=1,sets=dict(far=far)),'L');time.sleep(1.5);shoot(dict(L,sets=dict(near=near)),'L')
V=dict(eye=[0,.9,92],pitch=.063,yaw=.05,fov=62,size=[1620,3240])
far=[[0,27,0,0],[1,16,-.15,.2],[2,20,.12,-.1],[3,25,-.2,.1],[4,31,.17,0],[7,29,-.26,.2],[8,33,-.09,0],[5,19,.21,0]]
near=[[0,21,0,0],[1,8.5,-.13,.1],[2,12,.13,-.1],[3,16,-.22,.1],[4,20,.2,0],[7,20,-.09,.2],[8,22,.08,0],[5,12,.25,0]]
shoot(dict(V,plate=1,sets=dict(far=far)),'V');time.sleep(1.5);shoot(dict(V,sets=dict(near=near)),'V')
