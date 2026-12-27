"""A sheet of pictures for the HUD: sheet.py <folder with list.json and <id>.png> <out.webp> (called by guns.mjs and things.mjs)."""
import json, sys
import numpy as np
from PIL import Image, ImageChops, ImageFilter

folder, out = sys.argv[1:3]
things = json.load(open(f'{folder}/list.json'))
W, H, ROWS = 384, 168, -(-len(things) // 4)   # styles.css .dial-gun and store.css .store-pic: background-size 400% <ROWS>00%
sheet = Image.new('RGBA', (W * 4, H * ROWS))
for i, thing in enumerate(things):
    im = Image.open(f"{folder}/{thing['id']}.png").convert('RGBA')
    # A long gun fills the cell; a pistol is drawn smaller, but not as small as it is. Everything else is cut out and fills it.
    if 'len' in thing:
        w = int((W - 16) * min(1, max(.56, (thing['len'] / 1.35) ** .5)))
    else:
        im, w = im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()), W - 16
    h = int(w * im.height / im.width)
    if h > H - 14:
        w, h = int(w * (H - 14) / h), H - 14
    a = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    rgb, alpha = a[..., :3], a[..., 3]
    # Black guns are lifted until they read on a dark ground; bright ones stay as they are.
    light = (rgb * [.3, .59, .11]).sum(-1)
    mid = np.percentile(light[alpha > .6], 55)
    gamma = min(1, max(.42, np.log(.30) / np.log(max(mid, .01))))
    light = np.clip(light, 1e-3, 1)
    rgb = np.clip(rgb * (light ** gamma / light)[..., None], 0, 1)
    pic = Image.fromarray((np.dstack([rgb, alpha]) * 255).astype('uint8'))
    cell = Image.new('RGBA', (W, H))
    cell.paste(pic, ((W - w) // 2, (H - h) // 2), pic)
    # A thin bone-coloured edge keeps the shape on any background.
    mask = cell.getchannel('A')
    ring = ImageChops.subtract(mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(.7)), mask)
    edge = Image.new('RGBA', (W, H), (236, 229, 216, 0))
    edge.putalpha(ring.point(lambda v: int(v * .5)))
    sheet.alpha_composite(Image.alpha_composite(edge, cell), ((i % 4) * W, (i // 4) * H))
sheet.save(out, quality=86, method=5)
print(out, sheet.size)
