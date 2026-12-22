"""Ops Hive: dark control-room graph. Glowing nodes, one hub, label-free cards, cyan and amber.
Usage: blender -b -P ops_hive.py -- <out.png> [preview]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _mat

a = args()
OUT = a[0]
PREVIEW = len(a) > 1 and a[1] == "preview"
s = reset(1280, 720, samples=(16 if PREVIEW else 64), view="Standard", exposure=-0.5)
if PREVIEW:
    s.render.resolution_x, s.render.resolution_y = 640, 360
world_color((0.004, 0.008, 0.014), 1.0)
R = rng(77)
CY = (0.08, 0.85, 1.0)
AM = (1.0, 0.36, 0.03)
s.eevee.use_volume_custom_range = True
s.eevee.volumetric_start = 0.1
s.eevee.volumetric_end = 80.0
volume_box((0, 0, 8), (70, 70, 26), density=0.006, aniso=0.45, color=(0.5, 0.8, 1.0))


# ------------------------------------------------------------------ floor: glossy dark with faint grid
def floor_mat():
    m, nt = _mat("Floor")
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    link(nt, tc.outputs["Object"], sep.inputs[0])
    def lines(src, size, width):
        d = node(nt, "ShaderNodeMath", operation="DIVIDE", inputs={1: size}); link(nt, src, d.inputs[0])
        f = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, d.outputs[0], f.inputs[0])
        lo = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: width}); link(nt, f.outputs[0], lo.inputs[0])
        hi = node(nt, "ShaderNodeMath", operation="GREATER_THAN", inputs={1: 1 - width}); link(nt, f.outputs[0], hi.inputs[0])
        ad = node(nt, "ShaderNodeMath", operation="ADD"); link(nt, lo.outputs[0], ad.inputs[0]); link(nt, hi.outputs[0], ad.inputs[1])
        return ad
    lx = lines(sep.outputs["X"], 2.0, 0.012)
    ly = lines(sep.outputs["Y"], 2.0, 0.012)
    gm = node(nt, "ShaderNodeMath", operation="MAXIMUM"); link(nt, lx.outputs[0], gm.inputs[0]); link(nt, ly.outputs[0], gm.inputs[1])
    # fade grid with distance from center
    vec = nt.nodes.new("ShaderNodeVectorMath"); vec.operation = "LENGTH"; link(nt, tc.outputs["Object"], vec.inputs[0])
    fade = node(nt, "ShaderNodeMapRange", inputs={"From Min": 4.0, "From Max": 22.0, "To Min": 1.0, "To Max": 0.0})
    link(nt, vec.outputs["Value"], fade.inputs["Value"])
    gf = node(nt, "ShaderNodeMath", operation="MULTIPLY"); link(nt, gm.outputs[0], gf.inputs[0]); link(nt, fade.outputs[0], gf.inputs[1])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = (0.012, 0.016, 0.026, 1)
    p.inputs["Roughness"].default_value = 0.16
    p.inputs["Specular IOR Level"].default_value = 0.7
    p.inputs["Emission Color"].default_value = (*CY, 1)
    es = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 0.5}); link(nt, gf.outputs[0], es.inputs[0])
    link(nt, es.outputs[0], p.inputs["Emission Strength"])
    nz = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 1.2, "Detail": 6.0})
    link(nt, tc.outputs["Object"], nz.inputs["Vector"])
    bp = node(nt, "ShaderNodeBump", inputs={"Strength": 0.04, "Distance": 0.02}); link(nt, nz.outputs["Fac"], bp.inputs["Height"])
    link(nt, bp.outputs[0], p.inputs["Normal"])
    link(nt, p.outputs[0], out.inputs[0])
    return m


plane("Floor", (90, 90), loc=(0, 0, 0), mat=floor_mat())

CYAN_E = lambda st: principled("cy%.1f" % st, (0.02, 0.1, 0.12), rough=0.3, emit=CY, emit_strength=st)
AMBER_E = lambda st: principled("am%.1f" % st, (0.12, 0.05, 0.01), rough=0.3, emit=AM, emit_strength=st)
GLASS = principled("DarkGlass", (0.01, 0.02, 0.03), rough=0.08, metal=0.0, coat=1.0, coat_rough=0.03)
PANEL = principled("Panel", (0.012, 0.02, 0.032), rough=0.2, coat=0.8, coat_rough=0.05)
DARKMETAL = principled("DarkMetal", (0.03, 0.035, 0.045), rough=0.25, metal=1.0)


# ------------------------------------------------------------------ hub
HUB = Vector((0, 0, 2.6))
core = sphere("HubCore", r=0.62, loc=HUB, mat=emission("HubCoreEm", (1.0, 0.36, 0.04), 5.0), seg=48, rings=24)
shell = sphere("HubShell", r=1.3, loc=HUB, mat=principled("HubShellM", (0.01, 0.03, 0.04), rough=0.05, trans=0.0, coat=1.0, alpha=0.35), seg=64, rings=32)
wire = sphere("HubWire", r=1.32, loc=HUB, mat=CYAN_E(2.0), seg=24, rings=12)
md = wire.modifiers.new("wf", "WIREFRAME"); md.thickness = 0.014; md.use_replace = True
for k, (rx, ry, rr, st) in enumerate([(0.0, 0.0, 2.0, 2.6), (1.1, 0.3, 2.45, 2.0), (-0.7, 0.9, 2.9, 1.8)]):
    torus("HubRing%d" % k, major=rr, minor=0.025, loc=HUB, rot=(rx, ry, 0), mat=CYAN_E(st), mseg=96, nseg=8)
    # beads on the ring
    for q in range(3):
        ang = R.uniform(0, math.tau)
        v = Vector((rr * math.cos(ang), rr * math.sin(ang), 0))
        v.rotate(Euler((rx, ry, 0)))
        sphere("bead", r=0.075, loc=HUB + v, mat=AMBER_E(4.0), seg=16, rings=8)
# pedestal rings on the floor under the hub
for rr_, st in [(2.6, 1.2), (3.4, 0.8), (4.2, 0.5)]:
    torus("FloorRing", major=rr_, minor=0.02, loc=(0, 0, 0.02), mat=CYAN_E(st), mseg=96, nseg=6)
cyl("PedestalBeam", r=0.04, depth=HUB.z - 1.2, loc=(0, 0, (HUB.z - 1.2) / 2), mat=CYAN_E(1.6), verts=12)


# ------------------------------------------------------------------ nodes and links
def bez_tube(p0, p1, bulge=1.2, radius=0.016, mat=None, lift=0.0):
    p0 = Vector(p0); p1 = Vector(p1)
    cd = bpy.data.curves.new("link", "CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = radius
    cd.bevel_resolution = 3
    cd.resolution_u = 24
    sp = cd.splines.new("BEZIER")
    sp.bezier_points.add(1)
    a_, b_ = sp.bezier_points[0], sp.bezier_points[1]
    a_.co, b_.co = p0, p1
    mid = (p0 + p1) / 2 + Vector((0, 0, bulge))
    d = (p1 - p0)
    a_.handle_left = p0 - d * 0.2; a_.handle_right = p0 + d * 0.33 + Vector((0, 0, bulge))
    b_.handle_left = p1 - d * 0.33 + Vector((0, 0, bulge)); b_.handle_right = p1 + d * 0.2
    ob = bpy.data.objects.new("link", cd)
    bpy.context.scene.collection.objects.link(ob)
    cd.materials.append(mat)
    return ob, (p0, a_.handle_right, b_.handle_left, p1)


def bez_pt(c, t):
    p0, p1, p2, p3 = c
    u = 1 - t
    return p0 * (u ** 3) + p1 * (3 * u * u * t) + p2 * (3 * u * t * t) + p3 * (t ** 3)


nodes = []
rings = [(4.4, 6, 0.30), (7.4, 9, 0.26), (10.6, 12, 0.22)]
for ri, (rad, n, nr) in enumerate(rings):
    for i in range(n):
        ang = i * math.tau / n + R.uniform(-0.18, 0.18) + ri * 0.35
        r_ = rad + R.uniform(-0.7, 0.7)
        z = R.uniform(0.9, 3.8) + ri * 0.15
        p = Vector((r_ * math.cos(ang), r_ * math.sin(ang), z))
        amber = R.random() < 0.28
        nodes.append((p, nr * R.uniform(0.8, 1.35), amber, ri))

link_cy = CYAN_E(1.6)
link_am = AMBER_E(1.8)
packet_m = AMBER_E(6.0)
for k, (p, nr, amber, ri) in enumerate(nodes):
    # node body: glowing sphere inside a dark ring housing
    em = (principled("nodeA%d" % k, (0.5, 0.12, 0.01), rough=0.18, coat=1.0, coat_rough=0.03, emit=AM, emit_strength=1.1) if amber
          else principled("nodeC%d" % k, (0.02, 0.2, 0.28), rough=0.18, coat=1.0, coat_rough=0.03, emit=CY, emit_strength=1.0))
    sphere("node", r=nr, loc=p, mat=em, seg=32, rings=16)
    torus("nodering", major=nr * 1.65, minor=nr * 0.07, loc=p, rot=(R.uniform(0, 3.1), R.uniform(0, 3.1), 0),
          mat=AMBER_E(1.6) if amber else CYAN_E(1.3), mseg=40, nseg=6)
    # stem to floor
    cyl("stem", r=0.008, depth=p.z, loc=(p.x, p.y, p.z / 2), mat=CYAN_E(0.7), verts=6)
    sphere("foot", r=0.12, loc=(p.x, p.y, 0.02), mat=CYAN_E(1.4), seg=12, rings=6, scale=(1, 1, 0.2))
    # link toward the previous layer (nearest inner node) or the hub
    if ri == 0:
        tgt = HUB + Vector((0, 0, 0))
        dirv = (p - HUB); dirv.z = 0; dirv.normalize()
        end = HUB + dirv * 1.3
    else:
        inner = [q for q in nodes if q[3] == ri - 1]
        qn = min(inner, key=lambda q: (q[0] - p).length)
        end = qn[0]
    ob, c = bez_tube(p, end, bulge=R.uniform(0.6, 1.6), radius=0.016 if ri else 0.024, mat=link_am if amber else link_cy)
    # data packets travelling on the link
    for pk in range(R.randint(1, 3)):
        t = R.uniform(0.12, 0.88)
        pp = bez_pt(c, t)
        box("packet", (0.085, 0.085, 0.085), loc=pp, rot=(R.uniform(0, 3), R.uniform(0, 3), R.uniform(0, 3)),
            mat=packet_m if (amber or R.random() < 0.4) else CYAN_E(5.0), bevel=0.01)

# some cross-links among the outer ring
outer = [q for q in nodes if q[3] == 2]
for i in range(8):
    a_, b_ = R.sample(outer, 2)
    if (a_[0] - b_[0]).length < 7.0:
        bez_tube(a_[0], b_[0], bulge=R.uniform(0.3, 1.0), radius=0.008, mat=CYAN_E(0.9))


# ------------------------------------------------------------------ label-free cards
def card(pos, w, h, face_to, amber=False, seed=0):
    r = rng(seed)
    g = empty("card", pos)
    look_at(g, face_to)
    g.rotation_euler = Euler((g.rotation_euler.x, 0, g.rotation_euler.z), "XYZ") if False else g.rotation_euler
    parts = []
    # card faces -Z of its own frame after look_at (camera-style); build in local XY plane facing +Z -> flip by rotating 180 on X
    parts.append(box("cbody", (w, h, 0.04), loc=(0, 0, 0), mat=PANEL, bevel=0.015, bevel_seg=2))
    edge = AMBER_E(2.0) if amber else CYAN_E(1.8)
    parts.append(box("cedgeT", (w, 0.018, 0.045), loc=(0, h / 2, 0.003), mat=edge))
    parts.append(box("cedgeB", (w, 0.018, 0.045), loc=(0, -h / 2, 0.003), mat=edge))
    parts.append(box("cedgeL", (0.018, h, 0.045), loc=(-w / 2, 0, 0.003), mat=edge))
    parts.append(box("cedgeR", (0.018, h, 0.045), loc=(w / 2, 0, 0.003), mat=edge))
    # header dot + bars (abstract rows, no glyphs)
    parts.append(sphere("cdot", r=0.04, loc=(-w / 2 + 0.12, h / 2 - 0.14, 0.03), mat=AMBER_E(4.0) if amber else CYAN_E(4.0), seg=12, rings=6, scale=(1, 1, 0.4)))
    for k in range(r.randint(3, 5)):
        bw = r.uniform(0.25, 0.8) * (w - 0.4)
        em = AMBER_E(2.4) if r.random() < 0.25 else CYAN_E(1.5)
        parts.append(box("cbar", (bw, 0.035, 0.012), loc=(-w / 2 + 0.16 + bw / 2, h / 2 - 0.32 - k * 0.15, 0.03), mat=em))
    # tiny bar chart
    for k in range(5):
        bh = r.uniform(0.06, 0.3) * h
        parts.append(box("cchart", (0.05, bh, 0.012), loc=(w / 2 - 0.2 - k * 0.09, -h / 2 + 0.12 + bh / 2, 0.03), mat=CYAN_E(2.0)))
    for p_ in parts:
        p_.parent = g
        p_.matrix_parent_inverse = g.matrix_world.inverted()
    return g


# cards placed around, tilted toward the camera
CAMP = Vector((-2.0, -18.0, 4.2))
bpy.context.view_layer.update()
card_spots = [(-6.6, 3.5, 2.6, 1.7, 1.15, False), (5.6, 6.0, 3.9, 1.9, 1.2, True), (-9.0, 8.5, 4.6, 2.0, 1.3, False),
              (8.8, 1.0, 2.2, 1.6, 1.05, False), (-3.2, 11.5, 5.4, 1.8, 1.2, True), (2.4, 9.0, 4.6, 1.6, 1.0, False),
              (-12.0, 1.0, 3.4, 1.9, 1.2, False), (12.0, 7.0, 4.8, 2.0, 1.3, False), (0.5, -3.6, 1.1, 1.3, 0.85, True),
              (-4.5, -4.5, 1.5, 1.2, 0.8, False), (5.0, -4.0, 1.4, 1.2, 0.8, False)]
for i, (x, y, z, w_, h_, am) in enumerate(card_spots):
    g = card((x, y, z), w_, h_, CAMP, amber=am, seed=40 + i)
    # look_at faces -Z toward camera; flip so +Z content faces the camera
    g.rotation_euler = look_at_euler = Vector(CAMP - Vector((x, y, z))).to_track_quat("Z", "Y").to_euler()

# ------------------------------------------------------------------ lights
light("SPOT", (0, 0, 15), color=(0.2, 0.8, 1.0), power=26000, size=0.5, target=(0, 0, 0), spot=42, blend=0.7, volume=1.0, name="TopCyan")
light("SPOT", (0.0, 0, 7.0), color=(1.0, 0.55, 0.15), power=2400, size=0.3, target=(0, 0, 2.6), spot=60, blend=0.8, volume=0.8, name="HubAmber")
light("POINT", tuple(HUB), color=(1.0, 0.55, 0.15), power=2200, size=0.5, name="HubGlow", volume=1.0)
light("AREA", (-14, -10, 6), color=(0.1, 0.5, 1.0), power=6000, size=(12, 5), target=(0, 3, 2), name="RimBlue", volume=0.3)
light("AREA", (14, -6, 5), color=(1.0, 0.5, 0.15), power=2500, size=(10, 4), target=(0, 3, 2), name="RimAmber", volume=0.3)

# ------------------------------------------------------------------ camera
cam = camera(tuple(CAMP), (0.4, 2.0, 2.9), lens=34, dof_focus=tuple(HUB), fstop=1.8, roll=math.radians(-3.0))
render(OUT)
