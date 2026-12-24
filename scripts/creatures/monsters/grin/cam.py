# The generator's camera (maps.py): picture pixels (2048 square, pic.png of ov.py) <-> the generated model's own space.
import numpy as np
D = 1.8660254; F = 1024 / np.tan(np.radians(15))
def uv(p): p = np.asarray(p, float); k = F / (p[..., 1] + D); return np.stack([1023.5 + k * p[..., 0], 1023.5 - k * p[..., 2]], -1)
def at(u, v, y): k = (np.asarray(y, float) + D) / F; return np.stack([(np.asarray(u) - 1023.5) * k, np.broadcast_to(y, np.shape(k)) + 0 * k, (1023.5 - np.asarray(v)) * k], -1)
