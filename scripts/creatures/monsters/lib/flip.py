# python3 flip.py model.glb clip bone [min degrees] : the frames where that bone jumps
import json,struct,math,sys
b=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
def acc(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; c={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); f=struct.unpack(f'<{a["count"]*c}f',B[o:o+4*c*a['count']]); return [f[i:i+c] for i in range(0,len(f),c)]
ang=lambda p,q:2*math.degrees(math.acos(min(1,abs(sum(x*y for x,y in zip(p,q))))))
for an in j['animations']:
    if an['name']!=sys.argv[2]: continue
    for c in an['channels']:
        if c['target']['path']=='rotation' and j['nodes'][c['target']['node']]['name']==sys.argv[3]:
            q=acc(an['samplers'][c['sampler']]['output']); print([(round(i/30,2),round(ang(x,y))) for i,(x,y) in enumerate(zip(q,q[1:])) if ang(x,y)>float((sys.argv+[0]*9)[4] or 20)])
