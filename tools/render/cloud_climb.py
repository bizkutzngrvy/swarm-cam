"""Cloud Climb: bright blocky floating islands, jump pads, rainbow bridge, toy plastic, blue sky.
Usage: blender -b -P cloud_climb.py -- <out.png> [preview]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _mat

a = args()
OUT = a[0]
PREVIEW = len(a) > 1 and a[1] == "preview"
s = reset(1280, 720, samples=(16 if PREVIEW else 64), view="Standard", exposure=-0.25)
if PREVIEW:
    s.render.resolution_x, s.render.resolution_y = 640, 360
world_sky_gradient(top=(0.02, 0.18, 0.85), horizon=(0.35, 0.65, 1.0), bottom=(0.5, 0.75, 1.0), strength=1.0)
s.eevee.use_volume_custom_range = True
s.eevee.volumetric_start = 0.1
s.eevee.volumetric_end = 260.0
s.eevee.volumetric_samples = 64
volume_box((0, 80, 20), (320, 340, 120), density=0.00045, aniso=0.45, color=(0.5, 0.72, 1.0))
R = rng(5)


def plastic(name, color, rough=0.28, coat=0.5, emit=None, es=0.0):
    return principled(name, color, rough=rough, coat=coat, coat_rough=0.08, emit=emit, emit_strength=es)


def grass_mat():
    m, nt = _mat("Grass")
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = node(nt, "ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1, 1)
    link(nt, tc.outputs["Object"], mp.inputs["Vector"])
    br = node(nt, "ShaderNodeTexBrick", inputs={"Color1": (0.20, 0.78, 0.12, 1), "Color2": (0.14, 0.66, 0.10, 1),
                                                 "Mortar": (0.10, 0.52, 0.08, 1), "Scale": 0.5, "Mortar Size": 0.015,
                                                 "Mortar Smooth": 0.2, "Brick Width": 2.0, "Row Height": 2.0})
    br.offset = 0.0
    link(nt, mp.outputs[0], br.inputs["Vector"])
    nz = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 0.35, "Detail": 3.0, "Roughness": 0.5})
    link(nt, mp.outputs[0], nz.inputs["Vector"])
    cr = ramp(nt, [(0.35, (0.85, 0.95, 0.75)), (0.65, (1.12, 1.08, 0.95))])
    link(nt, nz.outputs["Fac"], cr.inputs["Fac"])
    mx = node(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    mx.inputs[0].default_value = 1.0
    link(nt, br.outputs["Color"], mx.inputs[6]); link(nt, cr.outputs[0], mx.inputs[7])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    link(nt, mx.outputs[2], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.42
    p.inputs["Coat Weight"].default_value = 0.3
    link(nt, p.outputs[0], out.inputs[0])
    return m


def dirt_mat():
    m, nt = _mat("Dirt")
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 1.2, "Detail": 6.0, "Roughness": 0.6})
    link(nt, tc.outputs["Object"], nz.inputs["Vector"])
    cr = ramp(nt, [(0.3, (0.26, 0.14, 0.07)), (0.7, (0.45, 0.27, 0.13))])
    link(nt, nz.outputs["Fac"], cr.inputs["Fac"])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    link(nt, cr.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.62
    bp = node(nt, "ShaderNodeBump", inputs={"Strength": 0.3, "Distance": 0.1})
    link(nt, nz.outputs["Fac"], bp.inputs["Height"]); link(nt, bp.outputs[0], p.inputs["Normal"])
    link(nt, p.outputs[0], out.inputs[0])
    return m


GRASS = grass_mat()
DIRT = dirt_mat()
STONE = plastic("Stone", (0.78, 0.78, 0.84), rough=0.4, coat=0.2)
ROOF = plastic("Roof", (0.9, 0.12, 0.08))
WOOD = plastic("Wood", (0.42, 0.24, 0.1), rough=0.5, coat=0.1)
LEAF = plastic("Leaf", (0.1, 0.55, 0.12), rough=0.45, coat=0.3)
LEAF2 = plastic("Leaf2", (0.22, 0.7, 0.14), rough=0.45, coat=0.3)
CLOUD = principled("Cloud", (1.0, 1.0, 1.0), rough=1.0, emit=(0.8, 0.9, 1.0), emit_strength=0.25)
GOLD = principled("Gold", (1.0, 0.65, 0.08), rough=0.18, metal=1.0, emit=(1.0, 0.55, 0.05), emit_strength=0.4)
CYAN = principled("PadGlow", (0.1, 0.9, 1.0), rough=0.2, emit=(0.1, 0.9, 1.0), emit_strength=3.0)
PADBASE = plastic("PadBase", (0.15, 0.2, 0.45), rough=0.3, coat=0.6)
WHITE = plastic("White", (0.95, 0.95, 0.95))
RB = [(0.95, 0.1, 0.1), (1.0, 0.5, 0.05), (1.0, 0.85, 0.05), (0.2, 0.8, 0.15), (0.1, 0.8, 0.95), (0.15, 0.3, 0.95), (0.6, 0.2, 0.9)]
RBM = [principled("RB%d" % i, c, rough=0.25, coat=0.6, emit=c, emit_strength=0.8) for i, c in enumerate(RB)]


# ------------------------------------------------------------------ islands
def island(name, x, y, z, w, d, depth=7.0, trees=0, seed=1, rim=None):
    r = rng(seed)
    top = box(name + "_top", (w, d, 1.0), loc=(x, y, z - 0.5), mat=GRASS, bevel=0.28, bevel_seg=4)
    # soil layers shrinking downward
    layers = 6
    for i in range(layers):
        f = 1.0 - (i + 1) * (0.85 / layers)
        hh = depth / layers
        ox, oy = r.uniform(-0.6, 0.6) * (1 - f), r.uniform(-0.6, 0.6) * (1 - f)
        box(name + "_d%d" % i, (w * f * r.uniform(.94, 1.0), d * f * r.uniform(.94, 1.0), hh * 1.1),
            loc=(x + ox, y + oy, z - 1.0 - hh * (i + 0.5)), mat=DIRT, bevel=0.3, bevel_seg=3)
    # tiny stalactites
    for i in range(4):
        cyl(name + "_st", r=0.5 * r.uniform(.5, 1), r2=0.0, depth=r.uniform(1.5, 3.2),
            loc=(x + r.uniform(-w * .2, w * .2), y + r.uniform(-d * .2, d * .2), z - depth - 0.5),
            rot=(math.pi, 0, 0), mat=DIRT, verts=8)
    # grass edge fringe: small cubes around top rim
    for i in range(int((w + d) * 1.4)):
        side = r.choice(["x", "y"]); sg = r.choice([-1, 1])
        if side == "x":
            px, py = x + sg * w / 2, y + r.uniform(-d / 2, d / 2)
        else:
            px, py = x + r.uniform(-w / 2, w / 2), y + sg * d / 2
        sz = r.uniform(0.35, 0.8)
        box(name + "_tuft", (sz, sz, sz * 0.9), loc=(px, py, z - 0.1), rot=(0, 0, r.uniform(0, 1.5)), mat=GRASS, bevel=0.1)
    for i in range(trees):
        tx = x + r.uniform(-w * .35, w * .35); ty = y + r.uniform(-d * .35, d * .35)
        tree(tx, ty, z, r.uniform(0.8, 1.35), r)
    return top


def tree(x, y, z, k, r):
    h = 2.4 * k
    cyl("trunk", r=0.32 * k, depth=h, loc=(x, y, z + h / 2), mat=WOOD, verts=10, bevel=0.03)
    for i, (cs, cz) in enumerate([(2.6, h + 0.6), (1.9, h + 2.0), (1.1, h + 3.0)]):
        box("leaf", (cs * k, cs * k, 1.5 * k), loc=(x, y, z + cz * k * 0.92), rot=(0, 0, r.uniform(0, 0.6) + i * 0.4),
            mat=LEAF if i % 2 == 0 else LEAF2, bevel=0.35 * k, bevel_seg=3)


def cloud(x, y, z, size, seed, squash=0.45):
    r = rng(seed)
    n = int(6 + size * 0.7)
    for i in range(n):
        rr = size * r.uniform(0.18, 0.4)
        sphere("c", r=rr, loc=(x + r.uniform(-1, 1) * size * 0.8, y + r.uniform(-1, 1) * size * 0.5,
                               z + r.uniform(-0.2, 0.4) * size * squash), mat=CLOUD, seg=20, rings=12,
               scale=(1, 1, 0.7))


# main islands
island("A", 0, 0, 0, 19, 17, depth=8, trees=0, seed=2)
for (tx, ty, tk) in [(-9.2, 2.0, 0.95), (8.8, 2.5, 0.85)]:
    tree(tx, ty, 0.0, tk, R)
island("B", 8, 38, 5, 14, 13, depth=9, trees=0, seed=3)
tree(13.0, 43.0, 5.0, 0.9, R)
tree(14.0, 33.0, 5.0, 0.7, R)
island("C", -7, 84, 17, 20, 18, depth=11, trees=0, seed=4)
island("D", -27, 28, -3, 9, 8, depth=6, trees=2, seed=6)
island("E", 31, 56, 9, 7, 7, depth=5, trees=1, seed=7)
island("F", -23, 62, 7, 6, 6, depth=5, trees=1, seed=8)
island("G", 34, 14, 5, 6, 6, depth=5, trees=0, seed=9)
island("H", 24, 96, 24, 8, 8, depth=6, trees=1, seed=10)
island("I", -36, 78, 14, 7, 7, depth=5, trees=1, seed=11)

# ------------------------------------------------------------------ castle tower on C
def castle(x, y, z):
    box("keep", (8, 8, 7), loc=(x, y, z + 3.5), mat=STONE, bevel=0.25, bevel_seg=3)
    for ix in (-1, 1):
        for iy in (-1, 1):
            box("turret", (2.6, 2.6, 11), loc=(x + ix * 4.4, y + iy * 4.4, z + 5.5), mat=STONE, bevel=0.2, bevel_seg=3)
            cyl("roof", r=2.2, r2=0.0, depth=3.2, loc=(x + ix * 4.4, y + iy * 4.4, z + 12.6), mat=ROOF, verts=4)
            # crenel blocks
    for k in range(8):
        ang = k * math.pi / 4
        box("cren", (1.1, 1.1, 1.0), loc=(x + 3.4 * math.cos(ang), y + 3.4 * math.sin(ang), z + 7.6), mat=STONE, bevel=0.1)
    box("tower", (4.4, 4.4, 8), loc=(x, y, z + 11), mat=STONE, bevel=0.2, bevel_seg=3)
    cyl("toproof", r=3.4, r2=0.0, depth=6.5, loc=(x, y, z + 18.2), mat=ROOF, verts=4)
    # flag
    cyl("pole", r=0.1, depth=3.4, loc=(x, y, z + 23.2), mat=WHITE, verts=8)
    flag = extrude_poly("flag", [(0, 0), (2.0, 0.55), (0, 1.1)], 0.08, mat=plastic("Flag", (1.0, 0.15, 0.25)),
                        loc=(x + 0.05, y, z + 24.1), rot=(math.pi / 2, 0, 0))
    # door arch
    box("door", (2.0, 0.4, 3.2), loc=(x, y - 4.05, z + 1.6), mat=plastic("Door", (0.2, 0.12, 0.06)), bevel=0.1)

castle(-7, 84, 17.5)

# little house on B
box("house", (4, 4, 3), loc=(12.5, 38.5, 5 + 1.5), mat=plastic("House", (0.98, 0.9, 0.65)), bevel=0.2, bevel_seg=3)
cyl("hroof", r=3.4, r2=0.0, depth=2.6, loc=(12.5, 38.5, 5 + 4.3), mat=ROOF, verts=4, rot=(0, 0, math.pi / 4))

# ------------------------------------------------------------------ jump pads
def pad(x, y, z, rot=0.0, scale=1.0):
    cyl("padbase", r=1.35 * scale, depth=0.35, loc=(x, y, z + 0.18), mat=PADBASE, verts=40, bevel=0.06)
    cyl("padglow", r=1.0 * scale, depth=0.12, loc=(x, y, z + 0.38), mat=CYAN, verts=40)
    torus("padring", major=1.22 * scale, minor=0.07 * scale, loc=(x, y, z + 0.37), mat=CYAN, mseg=48, nseg=8)
    # arrow chevrons
    for k, dz in enumerate((0.0, 0.5)):
        o = extrude_poly("chev", [(-0.55, -0.25 + dz), (0, 0.25 + dz), (0.55, -0.25 + dz), (0.55, -0.55 + dz), (0, -0.05 + dz), (-0.55, -0.55 + dz)],
                         0.06, mat=emission("Arrow", (0.9, 1.0, 1.0), 6.0), loc=(x, y, z + 0.47),
                         rot=(0, 0, rot))
        o.scale = (scale * 0.9, scale * 0.9, 1)
        # local polygon is in XY; lay flat already

pad(2.5, 6.0, 0.0, rot=0.0)
pad(11, 30, 5.0, rot=0.0, scale=0.9)
pad(-27, 28, -3.0, rot=0.0, scale=0.8)
pad(-5, 70, 17.0, rot=0.0, scale=0.9)

# ------------------------------------------------------------------ stepping tiles (obby)
tile_cols = [(1.0, 0.25, 0.3), (1.0, 0.8, 0.1), (0.2, 0.8, 0.4), (0.2, 0.55, 1.0), (0.8, 0.3, 1.0)]
for k in range(9):
    t = k / 8.0
    px = 3.0 + t * 2.0 + (0.9 if k % 2 else -0.9); py = 11.0 + t * 20.0; pz = 0.2 + t * 4.3
    size = 2.4 - 0.1 * (k % 3)
    box("tile", (size, size, 0.45), loc=(px, py, pz), rot=(0, 0, 0.25 * math.sin(k)),
        mat=plastic("Tile%d" % k, tile_cols[k % 5]), bevel=0.14, bevel_seg=3)

# spinning bar obstacle on island A (long bar on post)
cyl("post", r=0.25, depth=2.8, loc=(-5, 8.5, 1.4), mat=PADBASE, verts=16)
box("bar", (9.0, 0.55, 0.55), loc=(-5, 8.5, 2.5), rot=(0, 0, 0.5), mat=plastic("Bar", (1.0, 0.2, 0.25)), bevel=0.15, bevel_seg=3)
for sx in (-1, 1):
    sphere("bar_end", r=0.5, loc=(-5 + sx * 4.1 * math.cos(0.5), 8.5 + sx * 4.1 * math.sin(0.5), 2.5), mat=plastic("BarEnd", (1.0, 0.9, 0.2)))

# ------------------------------------------------------------------ rainbow bridge (B -> C), banded ribbons
def arc_pt(t, p0, p1, peak):
    p0 = Vector(p0); p1 = Vector(p1)
    p = p0.lerp(p1, t)
    p.z += peak * math.sin(math.pi * t)
    return p

def rainbow(p0, p1, peak, width=5.6, thick=0.55, segs=60):
    nb = 7
    bw = width / nb
    for bi in range(nb):
        bm = bmesh.new()
        prev = None
        for i in range(segs + 1):
            t = i / segs
            p = arc_pt(t, p0, p1, peak)
            q = arc_pt(min(1, t + 0.01), p0, p1, peak) - arc_pt(max(0, t - 0.01), p0, p1, peak)
            q.normalize()
            side = q.cross(Vector((0, 0, 1))).normalized()
            up = side.cross(q).normalized()
            off = (bi - (nb - 1) / 2) * bw
            c = p + side * off
            ring = [bm.verts.new(c + side * (-bw / 2) + up * (-thick / 2)), bm.verts.new(c + side * (bw / 2) + up * (-thick / 2)),
                    bm.verts.new(c + side * (bw / 2) + up * (thick / 2)), bm.verts.new(c + side * (-bw / 2) + up * (thick / 2))]
            if prev:
                for k in range(4):
                    bm.faces.new((prev[k], prev[(k + 1) % 4], ring[(k + 1) % 4], ring[k]))
            prev = ring
        bm.faces.new(prev[::-1])
        first = [v for v in bm.verts][:4]
        bm.faces.new(first)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = mesh_obj("rb%d" % bi, bm, RBM[bi], smooth=False)
        add_bevel(o, 0.08, 2)

rainbow((5.5, 45.0, 5.3), (-3.0, 74.0, 17.3), peak=10.0, width=6.6)
# railing posts along the bridge sides
for i in range(11):
    t = (i + 0.5) / 11
    p = arc_pt(t, (5.5, 45.0, 5.3), (-3.0, 74.0, 17.3), 10.0)
    q = arc_pt(min(1, t + 0.01), (5.5, 45.0, 5.3), (-3.0, 74.0, 17.3), 10.0) - arc_pt(max(0, t - 0.01), (5.5, 45.0, 5.3), (-3.0, 74.0, 17.3), 10.0)
    q.normalize(); side = q.cross(Vector((0, 0, 1))).normalized()
    for sg in (-1, 1):
        cyl("rail", r=0.12, depth=1.4, loc=p + side * sg * 3.3 + Vector((0, 0, 1.0)), mat=WHITE, verts=10)
        sphere("railtop", r=0.22, loc=p + side * sg * 3.3 + Vector((0, 0, 1.75)), mat=WHITE, seg=14, rings=8)

# ------------------------------------------------------------------ coins
def coin(x, y, z, rz=0.0):
    o = cyl("coin", r=0.55, depth=0.14, loc=(x, y, z), rot=(math.pi / 2, 0, rz), mat=GOLD, verts=28, bevel=0.025)
    cyl("coinc", r=0.32, depth=0.17, loc=(x, y, z), rot=(math.pi / 2, 0, rz), mat=principled("GoldIn", (1, .8, .3), rough=0.25, metal=1.0), verts=20)

for k in range(12):
    ang = k * math.tau / 12
    coin(-23 + 3.0 * math.cos(ang), 62 + 3.0 * math.sin(ang) * 0.2, 11.5 + 3.0 * math.sin(ang) * 0.8, rz=0.4)
for k in range(7):
    t = k / 6
    p = arc_pt(t, (5.5, 45.0, 5.3), (-3.0, 74.0, 17.3), 10.0)
    coin(p.x, p.y, p.z + 2.4, rz=0.5 + t)
for k in range(6):
    coin(-3 + k * 1.5, 14 + k * 2.4, 2.4 + k * 0.9, rz=0.1 * k)

# ------------------------------------------------------------------ hero character (rounded buddy, from behind), on island A
BUD = plastic("Buddy", (1.0, 0.45, 0.08), rough=0.3, coat=0.7)
BUD2 = plastic("BuddyCap", (0.1, 0.2, 0.85), rough=0.3, coat=0.7)
def buddy(x, y, z, yaw):
    g = empty("buddy", (x, y, z)); g.rotation_euler = (0, 0, yaw)
    parts = []
    parts.append(sphere("body", r=0.62, loc=(0, 0, 1.0), mat=BUD, scale=(1, 0.95, 1.25)))
    parts.append(sphere("head", r=0.5, loc=(0, 0, 2.05), mat=BUD))
    parts.append(sphere("cap", r=0.54, loc=(0, 0.0, 2.2), mat=BUD2, scale=(1, 1, 0.62)))
    parts.append(box("brim", (0.9, 0.7, 0.1), loc=(0, 0.6, 2.18), mat=BUD2, bevel=0.04))
    parts.append(box("pack", (0.8, 0.45, 1.0), loc=(0, -0.62, 1.15), mat=plastic("Pack", (0.9, 0.9, 0.95)), bevel=0.14, bevel_seg=3))
    for sx in (-1, 1):
        parts.append(sphere("arm", r=0.22, loc=(sx * 0.72, 0.0, 1.2), mat=BUD))
        parts.append(sphere("foot", r=0.28, loc=(sx * 0.3, 0.1, 0.22), mat=BUD2, scale=(1, 1.3, 0.8)))
    for p in parts:
        p.parent = g
        p.matrix_parent_inverse = g.matrix_world.inverted()
buddy(-3.2, 1.8, 0.0, math.radians(-12))

# ------------------------------------------------------------------ clouds (sea below, horizon, sky)
for i in range(26):
    cloud(R.uniform(-90, 90), R.uniform(-20, 140), R.uniform(-26, -14), R.uniform(7, 14), 100 + i)
for i in range(14):
    cloud(R.choice([-1, 1]) * R.uniform(18, 48), R.uniform(0, 70), R.uniform(-12, -7), R.uniform(8, 12), 400 + i)
for i in range(10):
    cloud(R.choice([-1, 1]) * R.uniform(55, 120), R.uniform(70, 170), R.uniform(6, 30), R.uniform(10, 18), 200 + i, squash=0.35)
for i in range(6):
    cloud(R.uniform(-60, 60), R.uniform(150, 220), R.uniform(15, 45), R.uniform(14, 22), 300 + i)

# ------------------------------------------------------------------ lights
light("SUN", (-40, -30, 55), color=(1.0, 0.93, 0.82), power=7.0, size=2.0, target=(0, 30, 6), name="Sun")
light("AREA", (30, -20, 18), color=(0.6, 0.75, 1.0), power=1500, size=(30, 16), target=(0, 20, 4), name="SkyFill", volume=0.0)

# ------------------------------------------------------------------ camera
cam = camera((-3.5, -17.5, 5.6), (2.0, 56.0, 11.0), lens=26, dof_focus=(5, 42, 6), fstop=8.0)
render(OUT)
