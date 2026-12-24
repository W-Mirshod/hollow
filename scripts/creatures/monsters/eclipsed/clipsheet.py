# python3 clipsheet.py <built.blend> <out.jpg> : five lit frames of every clip, named
import sys, os, subprocess, math; from PIL import Image, ImageDraw, ImageFont
C = dict(idle=180, idle2=180, walk=30, walk2=40, run=21, sprint=12, attack=48, attack2=48, hit=30, death=105, rise=75, scream=75); PICK = dict(attack=(0, 12, 21, 27, 40), attack2=(0, 12, 19, 25, 38), death=(3, 24, 50, 66, 105), rise=(0, 16, 32, 54, 75), hit=(0, 5, 10, 18, 30), scream=(0, 12, 28, 48, 70)); W, H = 250, 330; b, out = sys.argv[1:3]; o = Image.new('RGB', (W * 10 + 20, H * 6), (30, 32, 34)); look = os.path.dirname(os.path.abspath(__file__)) + '/look.py'; jobs = []
half = [list(C)[i::3] for i in range(3)]
for i, names in enumerate(half):
    spec = ';'.join(f"{52 if n != 'attack2' else 28},4,{0 if n not in ('death', 'rise') else -.75},{1.75 if n not in ('death', 'rise') else 1.6},{3.05 if n not in ('death', 'rise') else 3.7},{W},{n},{f},{H}" for n in names for f in PICK.get(n, [round(C[n] * k / 5) for k in range(5)])); jobs.append(subprocess.Popen([os.environ['BLENDER'], '-b', '--factory-startup', '-P', look, '--', b, f'/tmp/cs{i}.jpg', spec], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env={**os.environ, 'SPP': '6'}))
[j.wait() for j in jobs]; F = ImageFont.load_default(18); d = ImageDraw.Draw(o)
for i, names in enumerate(half):
    im = Image.open(f'/tmp/cs{i}.jpg')
    for k, n in enumerate(names): r = list(C).index(n); x, y = (r % 2) * (W * 5 + 20), (r // 2) * H; o.paste(im.crop((k * W * 5, 0, (k + 1) * W * 5, H)), (x, y)); d.text((x + 8, y + 6), n, fill=(255, 240, 220), font=F)
o.save(out, quality=88); print('ok', o.size)
