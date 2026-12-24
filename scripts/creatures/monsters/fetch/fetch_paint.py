# The Fetch: grave dirt ground into the four hands, old blood under the jaw and down the forelegs, dark hollows; raw meat stays raw.
import numpy as np
def paint(c, q, n, noise, smooth):
    x, y, z = q.T; mul = lambda c, w, k: c * (1 - w[:, None] * (1 - np.float32(k)))
    lum = c.mean(1, keepdims=True); red = np.clip((c[:, 0] - c[:, 1]) / (lum[:, 0] + .05), 0, 1); c = lum + (c - lum) * (1 + .30 * red[:, None]); head = (y < -.90) & (z > 1.05)
    c = mul(c, smooth(.55, .9, noise(.30, 1)) * .45, (.62, .50, .52)); c = mul(c, smooth(.62, .95, noise(.12, 2)) * .35 * ~head, (.72, .40, .40))   # bruised and bloodied patches
    c = mul(c, red * ~head * .35, (.95, .55, .55))   # the meat is dark and wet, not orange
    d = noise(.09, 3, 4, (1, 1, 3)); h = z - .22 * d + .11; c = mul(c, (1 - smooth(.06, .34, h)) * .72, (.40, .33, .29))   # dirt
    under = smooth(.2, .9, -n[:, 2]) * (z > .5) * (.4 + .6 * noise(.2, 6)); c = mul(c, under * .4, (.5, .42, .42))
    dr = noise(.045, 4, 3, (1, 1, 5)); jaw = smooth(1.30, 1.16, z + .10 * dr) * smooth(.92, 1.05, -y) * (z > 1.0); gum = (1 - smooth(.02, .09, np.abs(z - 1.27 + .10 * (y + 1.2)) + .06 * dr)) * smooth(.98, 1.08, -y) * .35
    crack = smooth(.80, .97, noise(.05, 8, 2)) * head * .5; c = mul(c, crack, (.55, .42, .33)); c = mul(c, smooth(.45, .9, noise(.16, 9)) * head * .5, (.74, .62, .48))   # stained bone
    legs = smooth(.55, .9, noise(.05, 7, 3, (1, 1, 7))) * smooth(1.0, .8, z) * smooth(.2, .45, z) * .6; bl = np.clip(np.maximum(np.maximum(jaw * .6, gum), legs), 0, 1)[:, None]
    return c * (1 - bl) + bl * (c * np.float32([.50, .09, .08]) + np.float32([.03, 0, 0]))
