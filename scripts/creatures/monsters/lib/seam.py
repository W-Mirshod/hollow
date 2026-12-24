# python3 seam.py model.glb : the fastest turn of any bone from one frame to the next, per clip (a jump shows as a big number)
import json,struct,math,sys
b=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
def acc(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; c={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); f=struct.unpack(f'<{a["count"]*c}f',B[o:o+4*c*a['count']]); return [f[i:i+c] for i in range(0,len(f),c)]
ang=lambda p,q:2*math.degrees(math.acos(min(1,abs(sum(x*y for x,y in zip(p,q))))))
for an in j['animations']:
    w={}
    for c in an['channels']:
        if c['target']['path']=='rotation':
            q=acc(an['samplers'][c['sampler']]['output']); w[j['nodes'][c['target']['node']]['name']]=round(max((ang(x,y) for x,y in zip(q,q[1:])),default=0),1)
    print(an['name'], ' '.join(f'{k}:{v}' for k,v in sorted(w.items(),key=lambda x:-x[1])[:5]))
