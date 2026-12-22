"""Kite Studio: laptop and phone on a desk showing a bold landing page with a kite mark, soft daylight.
Screens are painted by this script (numpy), no outside art, no letters.
Usage: blender -b -P kite_studio.py -- <out.png> [preview]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _mat
import numpy as np

a = args()
OUT = a[0]
PREVIEW = len(a) > 1 and a[1] == "preview"
s = reset(1280, 720, samples=(16 if PREVIEW else 96), view="AgX", exposure=0.05)
if PREVIEW:
    s.render.resolution_x, s.render.resolution_y = 640, 360
world_color((0.55, 0.62, 0.72), 0.9)
R = rng(14)

NAVY = (0.07, 0.09, 0.27)
CORAL = (1.0, 0.36, 0.27)
YEL = (1.0, 0.80, 0.16)
SKY = (0.25, 0.60, 1.0)
CREAM = (0.99, 0.96, 0.90)
WHITE = (1, 1, 1)


# ------------------------------------------------------------------ tiny painter
class Canvas:
    def __init__(self, w, h, bg, ss=2):
        self.w, self.h, self.ss = w, h, ss
        self.img = np.zeros((h * ss, w * ss, 3), np.float32)
        self.img[:] = bg
        yy, xx = np.mgrid[0:h * ss, 0:w * ss]
        self.X = (xx + 0.5) / ss
        self.Y = (yy + 0.5) / ss

    def _paint(self, cov, color, alpha=1.0):
        cov = np.clip(cov, 0, 1)[..., None] * alpha
        self.img = self.img * (1 - cov) + np.array(color, np.float32) * cov

    def rrect(self, x0, y0, x1, y1, r, color, alpha=1.0, outline=None):
        cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
        r = min(r, hx, hy)
        qx = np.abs(self.X - cx) - hx + r
        qy = np.abs(self.Y - cy) - hy + r
        d = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2) + np.minimum(np.maximum(qx, qy), 0) - r
        if outline:
            self._paint(0.5 - (np.abs(d + outline / 2) - outline / 2) * self.ss, color, alpha)
        else:
            self._paint(0.5 - d * self.ss, color, alpha)

    def circle(self, cx, cy, r, color, alpha=1.0):
        self._paint(0.5 - (np.hypot(self.X - cx, self.Y - cy) - r) * self.ss, color, alpha)

    def poly(self, pts, color, alpha=1.0):
        n = len(pts)
        gx = sum(p[0] for p in pts) / n; gy = sum(p[1] for p in pts) / n
        d = None
        for i in range(n):
            x0, y0 = pts[i]; x1, y1 = pts[(i + 1) % n]
            ex, ey = x1 - x0, y1 - y0
            L = math.hypot(ex, ey)
            sgn = 1.0 if ((gx - x0) * ey - (gy - y0) * ex) < 0 else -1.0
            di = sgn * ((self.X - x0) * ey - (self.Y - y0) * ex) / L
            d = di if d is None else np.maximum(d, di)
        self._paint(0.5 - d * self.ss, color, alpha)

    def line(self, p0, p1, width, color, alpha=1.0):
        (x0, y0), (x1, y1) = p0, p1
        ex, ey = x1 - x0, y1 - y0
        t = np.clip(((self.X - x0) * ex + (self.Y - y0) * ey) / (ex * ex + ey * ey), 0, 1)
        d = np.hypot(self.X - (x0 + t * ex), self.Y - (y0 + t * ey)) - width / 2
        self._paint(0.5 - d * self.ss, color, alpha)

    def result(self):
        ss = self.ss
        return np.clip(self.img.reshape(self.h, ss, self.w, ss, 3).mean(axis=(1, 3)), 0, 1)


def kite_mark(c, cx, cy, sc, tail=True):
    top, right, bot, left = (cx, cy - 250 * sc), (cx + 190 * sc, cy - 40 * sc), (cx, cy + 250 * sc), (cx - 190 * sc, cy - 40 * sc)
    mid = (cx, cy - 40 * sc)
    c.poly([top, mid, left], YEL)
    c.poly([top, right, mid], CORAL)
    c.poly([left, mid, bot], SKY)
    c.poly([mid, right, bot], CREAM)
    c.line(top, bot, 7 * sc, NAVY, 0.9)
    c.line(left, right, 7 * sc, NAVY, 0.9)
    if tail:
        pts = [(cx + math.sin(k / 40 * 7.0) * 55 * sc * (0.4 + k / 40), bot[1] + k / 40 * 420 * sc) for k in range(41)]
        for k in range(40):
            c.line(pts[k], pts[k + 1], 6 * sc, CREAM, 0.9)
        for k, col in enumerate([CORAL, YEL, SKY, CORAL, YEL, SKY]):
            px, py = pts[5 + k * 6]
            c.poly([(px, py), (px - 34 * sc, py - 22 * sc), (px - 34 * sc, py + 22 * sc)], col)
            c.poly([(px, py), (px + 34 * sc, py - 22 * sc), (px + 34 * sc, py + 22 * sc)], col)


def laptop_page(W=1600, H=1000):
    c = Canvas(W, H, NAVY)
    c.circle(1160, 440, 360, SKY, 0.16)
    c.circle(1160, 440, 250, SKY, 0.16)
    c.circle(1500, 120, 70, YEL, 0.9)
    c.circle(840, 880, 38, CORAL, 0.9)
    c.circle(1440, 800, 20, YEL, 0.9)
    kite_mark(c, 70, 60, 0.10, tail=False)
    c.rrect(104, 50, 250, 70, 10, WHITE)
    for k, wd in enumerate([88, 70, 100, 76]):
        c.rrect(760 + k * 150, 54, 760 + k * 150 + wd, 68, 7, WHITE, 0.6)
    c.rrect(1370, 36, 1540, 86, 25, CORAL)
    for k, (wd, col) in enumerate([(700, WHITE), (610, WHITE), (440, YEL)]):
        c.rrect(80, 230 + k * 100, 80 + wd, 230 + k * 100 + 66, 33, col)
    for k, wd in enumerate([560, 520, 380]):
        c.rrect(80, 560 + k * 38, 80 + wd, 560 + k * 38 + 16, 8, (0.72, 0.78, 1.0), 0.75)
    c.rrect(80, 720, 360, 800, 40, CORAL)
    c.rrect(390, 720, 620, 800, 40, WHITE, 1.0, outline=5)
    kite_mark(c, 1160, 400, 1.0)
    c.rrect(0, 860, W, H, 0, CREAM)
    for k in range(3):
        x0 = 80 + k * 500
        c.rrect(x0, 880, x0 + 440, 980, 24, WHITE)
        c.circle(x0 + 50, 930, 24, [CORAL, YEL, SKY][k])
        c.rrect(x0 + 96, 912, x0 + 300, 928, 8, NAVY, 0.9)
        c.rrect(x0 + 96, 940, x0 + 240, 952, 6, NAVY, 0.4)
    return c.result()


def phone_page(W=720, H=1560):
    c = Canvas(W, H, NAVY)
    c.circle(360, 560, 300, SKY, 0.16)
    c.circle(360, 560, 200, SKY, 0.16)
    c.circle(610, 160, 36, YEL, 0.9)
    kite_mark(c, 56, 72, 0.09, tail=False)
    c.rrect(90, 62, 210, 80, 9, WHITE)
    for k in range(3):
        c.rrect(590, 60 + k * 18, 660, 68 + k * 18, 4, WHITE)
    kite_mark(c, 360, 500, 0.95)
    for k, (wd, col) in enumerate([(560, WHITE), (430, YEL)]):
        c.rrect(80, 1000 + k * 88, 80 + wd, 1000 + k * 88 + 58, 29, col)
    for k, wd in enumerate([520, 470]):
        c.rrect(80, 1190 + k * 34, 80 + wd, 1190 + k * 34 + 14, 7, (0.72, 0.78, 1.0), 0.75)
    c.rrect(80, 1300, 640, 1388, 44, CORAL)
    c.rrect(0, 1456, W, H, 0, CREAM)
    for k in range(4):
        c.circle(120 + k * 160, 1508, 16, [CORAL, YEL, SKY, NAVY][k])
    return c.result()


def to_image(name, arr):
    h, w, _ = arr.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = arr[::-1]
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def screen_mat(img, strength=1.1):
    m, nt = _mat("Scr_" + img.name)
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = img; tx.interpolation = "Cubic"
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs[1].default_value = strength
    link(nt, tx.outputs["Color"], em.inputs[0])
    gl = nt.nodes.new("ShaderNodeBsdfGlossy"); gl.inputs["Roughness"].default_value = 0.08
    mx = nt.nodes.new("ShaderNodeMixShader"); mx.inputs[0].default_value = 0.04
    link(nt, em.outputs[0], mx.inputs[1]); link(nt, gl.outputs[0], mx.inputs[2])
    link(nt, mx.outputs[0], out.inputs[0])
    return m


def quad_uv(name, x0, x1, z0, z1, y, mat):
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new("UVMap")
    f = bm.faces.new([bm.verts.new((x0, y, z0)), bm.verts.new((x1, y, z0)), bm.verts.new((x1, y, z1)), bm.verts.new((x0, y, z1))])
    for l, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        l[uvl].uv = uv
    return mesh_obj(name, bm, mat, smooth=False)


def parent_all(objs, par):
    for o in objs:
        o.parent = par
        o.matrix_parent_inverse = Matrix.Identity(4)


lap_img = to_image("lap", laptop_page())
ph_img = to_image("phn", phone_page())

# ------------------------------------------------------------------ set
box("Wall", (9, 0.1, 4), loc=(0, 2.4, 2.0), mat=principled("Wall", (0.72, 0.6, 0.5), rough=0.85))
box("Floor", (9, 9, 0.1), loc=(0, 0, -0.05), mat=principled("Floor", (0.35, 0.3, 0.26), rough=0.5))
desk_m, nt = _mat("DeskWood")
out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
tc = nt.nodes.new("ShaderNodeTexCoord")
mp = node(nt, "ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.0, 24.0, 1.0)
link(nt, tc.outputs["Object"], mp.inputs["Vector"])
n1 = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 3.0, "Detail": 8.0, "Roughness": 0.55}); link(nt, mp.outputs[0], n1.inputs["Vector"])
wc = ramp(nt, [(0.3, (0.55, 0.36, 0.2)), (0.75, (0.72, 0.5, 0.3))]); link(nt, n1.outputs["Fac"], wc.inputs["Fac"])
wp = nt.nodes.new("ShaderNodeBsdfPrincipled"); link(nt, wc.outputs[0], wp.inputs["Base Color"])
wp.inputs["Roughness"].default_value = 0.38; wp.inputs["Coat Weight"].default_value = 0.2
wb = node(nt, "ShaderNodeBump", inputs={"Strength": 0.1, "Distance": 0.01}); link(nt, n1.outputs["Fac"], wb.inputs["Height"]); link(nt, wb.outputs[0], wp.inputs["Normal"])
link(nt, wp.outputs[0], out.inputs[0])
DZ = 0.74
box("Desk", (2.6, 1.1, 0.05), loc=(0, 0.2, DZ - 0.025), mat=desk_m, bevel=0.01, bevel_seg=3)

# paper kite on the wall
extrude_poly("WallKite", [(0, 0.34), (0.2, 0.03), (0, -0.34), (-0.2, 0.03)], 0.012, mat=principled("KiteM", CORAL, rough=0.6),
             loc=(0.15, 2.33, 1.5), rot=(math.pi / 2, 0, 0.0))
for k in range(7):
    box("kbow", (0.07, 0.01, 0.035), loc=(0.15 + 0.02 * k, 2.33, 1.1 - k * 0.075), rot=(0, 0.3 * (k % 2) - 0.15, 0.2),
        mat=principled("KB%d" % k, [CORAL, YEL, SKY][k % 3], rough=0.6))
# ------------------------------------------------------------------ laptop
lap = empty("Laptop", (-0.18, 0.40, DZ)); lap.rotation_euler = (0, 0, math.radians(-12))
al = principled("Alu", (0.62, 0.63, 0.66), rough=0.3, metal=1.0)
lp = [box("base", (0.34, 0.235, 0.014), loc=(0, 0, 0.007), mat=al, bevel=0.005, bevel_seg=3),
      box("kdeck", (0.30, 0.1, 0.002), loc=(0, 0.045, 0.0145), mat=principled("KDeck", (0.015, 0.015, 0.02), rough=0.6))]
keym = principled("Key", (0.03, 0.03, 0.035), rough=0.5)
for r_ in range(5):
    for k in range(13):
        lp.append(box("key", (0.0198, 0.0165, 0.003), loc=(-0.12 + k * 0.0205, 0.082 - r_ * 0.0205, 0.0165), mat=keym, bevel=0.002))
lp.append(box("space", (0.1, 0.0165, 0.003), loc=(0.0, 0.082 - 5 * 0.0205, 0.0165), mat=keym, bevel=0.002))
lp.append(box("tpad", (0.11, 0.07, 0.001), loc=(0, -0.073, 0.0145), mat=principled("TP", (0.5, 0.5, 0.53), rough=0.25, metal=1.0), bevel=0.002))
parent_all(lp, lap)
lid = empty("Lid", (0, 0.118, 0.012)); lid.parent = lap; lid.matrix_parent_inverse = Matrix.Identity(4)
LW, LH = 0.34, 0.225
SW, SH = 0.318, 0.1988
lq = [box("lidbody", (LW, 0.008, LH), loc=(0, 0.004, LH / 2), mat=al, bevel=0.004, bevel_seg=3),
      box("bezel", (LW - 0.012, 0.002, LH - 0.012), loc=(0, -0.0005, LH / 2), mat=principled("Bezel", (0.004, 0.004, 0.006), rough=0.3)),
      quad_uv("lapscreen", -SW / 2, SW / 2, LH / 2 - SH / 2, LH / 2 + SH / 2, -0.0016, screen_mat(lap_img, 1.15)),
      sphere("cam", r=0.0022, loc=(0, -0.0012, LH - 0.0045), mat=principled("Cam", (0.02, 0.05, 0.08), rough=0.1), seg=10, rings=6)]
parent_all(lq, lid)
lid.rotation_euler = (math.radians(14), 0, 0)      # leaning back from vertical, screen faces the viewer

# ------------------------------------------------------------------ phone on a wedge stand
ph = empty("Phone", (0.30, 0.02, DZ)); ph.rotation_euler = (0, 0, math.radians(-22))
wedge = box("pstand", (0.05, 0.03, 0.05), loc=(0, 0.04, 0.03), mat=principled("PStand", (0.9, 0.9, 0.92), rough=0.4), bevel=0.006, bevel_seg=3)
wedge.rotation_euler = (math.radians(35), 0, 0)
pg = empty("PhoneTilt", (0, 0, 0)); pg.rotation_euler = (math.radians(-9), 0, 0)
PW, PH_ = 0.071, 0.153
pp2 = [box("pbody", (PW, 0.0085, PH_), loc=(0, 0.0, PH_ / 2 + 0.01), mat=principled("PBody", (0.04, 0.045, 0.06), rough=0.25, metal=0.8), bevel=0.0035, bevel_seg=4),
       quad_uv("phscreen", -(PW - 0.005) / 2, (PW - 0.005) / 2, 0.01 + 0.0025, 0.01 + PH_ - 0.0025, -0.0045, screen_mat(ph_img, 1.1)),
       sphere("notch", r=0.0042, loc=(0, -0.0046, 0.01 + PH_ - 0.007), mat=principled("Notch", (0.005, 0.005, 0.008), rough=0.2), seg=12, rings=6, scale=(1, 0.2, 1))]
parent_all(pp2, pg)
parent_all([wedge, pg], ph)

# ------------------------------------------------------------------ desk props
cyl("mug", r=0.042, depth=0.095, loc=(0.5, 0.52, DZ + 0.0475), mat=principled("MugM", (0.95, 0.93, 0.9), rough=0.2, coat=0.6), verts=36, bevel=0.003)
cyl("mugin", r=0.036, depth=0.002, loc=(0.5, 0.52, DZ + 0.095), mat=principled("MugIn", (0.25, 0.12, 0.06), rough=0.2), verts=36)
torus("mugh", major=0.027, minor=0.0065, loc=(0.545, 0.52, DZ + 0.05), rot=(math.pi / 2, 0, 0), mat=principled("MugM2", (0.95, 0.93, 0.9), rough=0.2), mseg=24, nseg=8)
box("Notebook", (0.15, 0.21, 0.022), loc=(-0.72, 0.1, DZ + 0.011), rot=(0, 0, math.radians(14)), mat=principled("NB", (0.97, 0.93, 0.83), rough=0.7), bevel=0.003)
box("NBcover", (0.152, 0.212, 0.004), loc=(-0.72, 0.1, DZ + 0.024), rot=(0, 0, math.radians(14)), mat=principled("NBC", CORAL, rough=0.5), bevel=0.003)
box("NBband", (0.008, 0.212, 0.006), loc=(-0.69, 0.1, DZ + 0.026), rot=(0, 0, math.radians(14)), mat=principled("Band", NAVY, rough=0.5))
cyl("pencil", r=0.0045, depth=0.17, loc=(-0.52, -0.06, DZ + 0.005), rot=(math.pi / 2, 0, math.radians(70)), mat=principled("Pen", YEL, rough=0.4), verts=6)
for k, col in enumerate([CORAL, YEL, SKY, NAVY, CREAM]):
    box("sw%d" % k, (0.05, 0.05, 0.004), loc=(0.43 + k * 0.058, -0.18 + (k % 2) * 0.006, DZ + 0.002), rot=(0, 0, math.radians(R.uniform(-6, 6))),
        mat=principled("Sw%d" % k, col, rough=0.45, coat=0.2), bevel=0.004, bevel_seg=3)

# ------------------------------------------------------------------ light: big window with mullion shadows, bounce, top fill
light("AREA", (-2.6, -0.2, 1.7), color=(1.0, 0.93, 0.82), power=1300, size=(2.2, 1.7), target=(0.0, 0.3, 0.8), name="Window", volume=0)
mull_m = principled("Mul", (0.9, 0.9, 0.9))
box("mullV", (0.04, 0.05, 1.9), loc=(-2.35, -0.2, 1.7), mat=mull_m)
box("mullH", (0.04, 2.3, 0.05), loc=(-2.35, -0.2, 1.7), mat=mull_m)
light("SPOT", (-2.7, -0.4, 2.0), color=(1.0, 0.88, 0.7), power=2600, size=0.08, target=(0.6, 2.3, 1.1), spot=40, blend=0.2, name="SunShaft", volume=0)
light("AREA", (1.8, -1.6, 1.4), color=(0.75, 0.85, 1.0), power=160, size=(2.5, 2.5), target=(0, 0.3, 0.8), name="Bounce", volume=0)
light("AREA", (0.0, -1.5, 2.6), color=(1.0, 0.95, 0.9), power=140, size=(3, 3), target=(0, 0.3, 0.8), name="Top", volume=0)

cam = camera((0.62, -0.58, 1.0), (0.06, 0.26, 0.9), lens=34, dof_focus=(0.0, 0.25, 0.9), fstop=4.5)
render(OUT)
