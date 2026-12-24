# python3 lift.py in.png out.png gain : the same lift for the pictures the modelled parts take their colour from
import sys, cv2, numpy as np
i = cv2.imread(sys.argv[1]).astype(np.float32) / 255; g = float(sys.argv[3]); x = np.where(i < .04045, i / 12.92, ((i + .055) / 1.055) ** 2.4); x = x * g / (1 + x * (g - 1))
cv2.imwrite(sys.argv[2], (np.where(x < .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-7) ** (1 / 2.4) - .055) * 255).clip(0, 255).astype(np.uint8))
