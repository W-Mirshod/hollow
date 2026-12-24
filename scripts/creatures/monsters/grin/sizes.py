# python3 -I sizes.py x.glb : what takes the room in a packed file, and its counts against the budget
import sys, json, struct
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bv = j['bufferViews']; L = lambda i: (bv[i].get('extensions', {}).get('EXT_meshopt_compression') or bv[i])['byteLength']
use = {}
for im in j.get('images', []): use[im['bufferView']] = 'image ' + im.get('name', '')
A = j['accessors']
for a in j.get('animations', []):
    for s in a['samplers']: use.setdefault(A[s['input']]['bufferView'], 'anim'); use.setdefault(A[s['output']]['bufferView'], 'anim')
for m in j['meshes']:
    t = 0
    for p in m['primitives']:
        t += A[p['indices']]['count'] // 3; use.setdefault(A[p['indices']]['bufferView'], 'index')
        for k, v in p['attributes'].items(): use.setdefault(A[v]['bufferView'], 'vertex')
        print('MESH', m['name'], 'tris', A[p['indices']]['count'] // 3, 'verts', A[p['attributes']['POSITION']]['count'], sorted(p['attributes']))
o = {}
for i in range(len(bv)): k = use.get(i, 'other'); o[k] = o.get(k, 0) + L(i)
print('BYTES', len(b), 'json', n, {k: v for k, v in sorted(o.items(), key=lambda x: -x[1])}); print('bones', [len(s['joints']) for s in j.get('skins', [])], 'materials', len(j['materials']), 'clips', [a['name'] for a in j['animations']])
