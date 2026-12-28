# The lime plaster on the back wall, made from layered noise. Run: uv run --with numpy --with pillow python wall.py assets/wall.jpg
import sys
import numpy as np
from PIL import Image
W, H = 3000, 1800
rng = np.random.default_rng(9)
def layer(cells):
    small = rng.random((max(2, round(cells * H / W)), cells)).astype("float32")
    return np.asarray(Image.fromarray(small).resize((W, H), Image.BICUBIC))
n = sum(layer(c) * a for c, a in [(14, 1.0), (34, .6), (80, .35), (200, .2), (520, .12), (1400, .08)])
n = (n - n.mean()) / n.std()
t = np.clip(.5 + n * .17, 0, 1)[..., None]
lin = np.array([.50, .445, .37]) * (1 - t) + np.array([.68, .625, .545]) * t
srgb = np.where(lin < .0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - .055)
Image.fromarray((srgb * 255 + rng.random((H, W, 1))).clip(0, 255).astype("uint8")).save(sys.argv[1], quality=90)
