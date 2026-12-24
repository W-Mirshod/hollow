# sheet.jpg: front, three-quarter, side, back on top; face, crossed arms, open face below   python3 sheet.py <w dir> <out.jpg>
import sys
from PIL import Image
d, out = sys.argv[1:3]
im = lambda n: Image.open(f'{d}/{n}.jpg').convert('RGB')
body, face, idle, cry = im('s_body'), im('s_face'), im('s_idle'), im('s_scream')
W = 3200; h = round(body.height * W / body.width); q = W // 4
sheet = Image.new('RGB', (W, h + q), (130, 134, 136))
sheet.paste(body.resize((W, h), Image.LANCZOS), (0, 0))
row = [face.crop((i * face.height, 0, (i + 1) * face.height, face.height)) for i in (0, 1)] + [idle, cry]
for i, p in enumerate(row): sheet.paste(p.resize((q, q), Image.LANCZOS), (i * q, h))
sheet.save(out, quality=90)
