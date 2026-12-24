# The Sewer's filth: hands and shins dipped in black sludge, blood from the split mouth down the throat, bruises everywhere.
import numpy as np
def paint(c, q, n, noise, smooth):
    x, y, z = q.T; mul = lambda c, w, k: c * (1 - w[:, None] * (1 - np.float32(k)))
    lum = c.mean(1, keepdims=True); teeth = (c[:, 0] > .45) & (c[:, 0] - c[:, 2] > .13) & (y < -1.15) & (z > .6); inside = np.linalg.norm(q - np.float32([.05, -1.36, .88]), axis=1) < .23
    c = lum + (c - lum) * 1.12   # the unseen side came out grey
    b1, b2 = noise(.35, 1), noise(.22, 2); c = mul(c, smooth(.55, .9, b1) * .55, (.78, .60, .72)); c = mul(c, smooth(.6, .95, b2) * .5, (.72, .74, .52))   # purple and sick green
    v = noise(.035, 5, 2, (1, 1, 3)); c = mul(c, smooth(.72, .95, v) * .35, (.7, .45, .5))
    d = noise(.10, 3, 4, (1, 1, 3.5)); h = z - .20 * d + .10; sl = (1 - smooth(.10, .36, h)) * (y > -1.4) + 0
    c = mul(c, sl * .85, (.30, .27, .22))
    under = smooth(.1, .8, -n[:, 2]) * (z > .35) * (.4 + .6 * noise(.2, 6)); c = mul(c, under * .45 * ~inside, (.5, .45, .42))
    r = np.sqrt((x - .05) ** 2 + ((z - .80) * .8) ** 2); dr = noise(.05, 4, 3, (1, 1, 5)); lips = (1 - smooth(.17, .30, r + .12 * dr)) * smooth(1.02, 1.30, -y); chin = (1 - smooth(.10, .24, np.abs(x - .05) + .12 * dr)) * smooth(.86, .74, z) * smooth(.52, 1.0, -y) * (z > .45)
    bl = np.clip(np.maximum(lips * .55, chin * .85), 0, 1) * ~inside * ~teeth; c = c * (1 - bl[:, None]) + bl[:, None] * (c * np.float32([.55, .10, .08]) + np.float32([.035, .0, .0]))
    return c
