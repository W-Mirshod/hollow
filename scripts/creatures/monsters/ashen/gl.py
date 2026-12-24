import json,struct,sys
for p in sys.argv[1:]:
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bv=j['bufferViews']; sz=lambda i: (bv[i].get('extensions',{}).get('EXT_meshopt_compression',{}) or bv[i]).get('byteLength')
    print(p, len(b), 'json', n); 
    for t,im in enumerate(j['images']): print('  img', im.get('name'), im.get('mimeType'), sz(im['bufferView']))
    ai=set(); [ai.update((s['input'],s['output'])) for a in j['animations'] for s in a['samplers']]; vs={j['accessors'][i]['bufferView'] for i in ai}; print('  anim', sum(sz(v) for v in vs), 'channels', sum(len(a['channels']) for a in j['animations'])); im={i['bufferView'] for i in j['images']}; print('  mesh', sum(sz(v) for v in range(len(bv)) if v not in vs and v not in im), [ (m['name'], [ (j['accessors'][q['indices']]['count']//3, j['accessors'][q['attributes']['POSITION']]['count'], list(q['attributes'])) for q in m['primitives']]) for m in j['meshes']], 'joints', [len(s['joints']) for s in j['skins']])
