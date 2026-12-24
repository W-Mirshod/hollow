# python3 base.py model.glb out.png : the colour texture out of a generated model
import sys, json, struct, io
from PIL import Image
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20 : 20 + n]); bin_ = b[28 + n :]
m = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']; t = j['textures'][m]
s = t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source')); v = j['bufferViews'][j['images'][s]['bufferView']]
i = Image.open(io.BytesIO(bin_[v.get('byteOffset', 0) :][: v['byteLength']])).convert('RGB'); i.save(sys.argv[2], compress_level=1); print(i.size)
