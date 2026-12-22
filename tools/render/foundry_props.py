"""Foundry Props: sci-fi crate and barrel on a turntable, studio three-point lighting.
mode a: crate half wireframe + barrel;  mode b: crate with final textures (newer picture).
Usage: blender -b -P foundry_props.py -- <a|b> <out.png> [preview]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _mat

a = args()
MODE = a[0]
OUT = a[1]
PREVIEW = len(a) > 2 and a[2] == "preview"
s = reset(1280, 720, samples=(16 if PREVIEW else 80), view="AgX", exposure=0.0)
if PREVIEW:
    s.render.resolution_x, s.render.resolution_y = 640, 360
world_color((0.16, 0.17, 0.19), 1.0)
R = rng(3)
HALF = MODE == "a"
WIRE_NX = 1.0      # half-space: world x < CUT_X shows wireframe clay
CUT_X = -0.95
CRATE_YAW = math.radians(-28)


# ------------------------------------------------------------------ helpers: wrap a material with the wire/clay half
def with_wire(mat, cut_x=CUT_X):
    if not HALF:
        return mat
    nt = mat.node_tree
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    src = out.inputs[0].links[0].from_socket
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    link(nt, geo.outputs["Position"], sep.inputs[0])
    msk = node(nt, "ShaderNodeMapRange", inputs={"From Min": cut_x - 0.02, "From Max": cut_x + 0.02, "To Min": 1.0, "To Max": 0.0})
    link(nt, sep.outputs["X"], msk.inputs["Value"])
    # clay + wire
    clay = nt.nodes.new("ShaderNodeBsdfPrincipled")
    clay.inputs["Base Color"].default_value = (0.42, 0.43, 0.46, 1)
    clay.inputs["Roughness"].default_value = 0.55
    wf = nt.nodes.new("ShaderNodeWireframe"); wf.use_pixel_size = True; wf.inputs["Size"].default_value = 1.1
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs[0].default_value = (0.1, 0.75, 1.0, 1); em.inputs[1].default_value = 2.6
    cm = nt.nodes.new("ShaderNodeMixShader")
    link(nt, wf.outputs[0], cm.inputs[0]); link(nt, clay.outputs[0], cm.inputs[1]); link(nt, em.outputs[0], cm.inputs[2])
    # glowing cut line
    ln = node(nt, "ShaderNodeMapRange", inputs={"From Min": 0.0, "From Max": 1.0})
    ab = node(nt, "ShaderNodeMath", operation="SUBTRACT", inputs={1: cut_x}); link(nt, sep.outputs["X"], ab.inputs[0])
    ab2 = node(nt, "ShaderNodeMath", operation="ABSOLUTE"); link(nt, ab.outputs[0], ab2.inputs[0])
    lg = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: 0.012}); link(nt, ab2.outputs[0], lg.inputs[0])
    em2 = nt.nodes.new("ShaderNodeEmission"); em2.inputs[0].default_value = (0.3, 0.9, 1.0, 1); em2.inputs[1].default_value = 6.0
    m2 = nt.nodes.new("ShaderNodeMixShader")
    link(nt, lg.outputs[0], m2.inputs[0]); link(nt, cm.outputs[0], m2.inputs[1]); link(nt, em2.outputs[0], m2.inputs[2])
    fin = nt.nodes.new("ShaderNodeMixShader")
    link(nt, msk.outputs[0], fin.inputs[0]); link(nt, src, fin.inputs[1]); link(nt, m2.outputs[0], fin.inputs[2])
    link(nt, fin.outputs[0], out.inputs[0])
    return mat


def worn_paint(name, base, edge=(0.45, 0.45, 0.47), rough=0.45, scale=6.0, wear=0.5, coat=0.4, dirt=0.5):
    m, nt = _mat(name)
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = node(nt, "ShaderNodeTexNoise", inputs={"Scale": scale, "Detail": 10.0, "Roughness": 0.65})
    n2 = node(nt, "ShaderNodeTexNoise", inputs={"Scale": scale * 11, "Detail": 6.0, "Roughness": 0.6})
    vo = node(nt, "ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE", inputs={"Scale": scale * 5, "Randomness": 1.0})
    for n_ in (n1, n2, vo):
        link(nt, tc.outputs["Object"], n_.inputs["Vector"])
    # chips: high noise areas expose metal
    chip = node(nt, "ShaderNodeMapRange", inputs={"From Min": 0.80 - wear * 0.1, "From Max": 0.86 - wear * 0.1, "To Min": 0.0, "To Max": 1.0})
    mul = node(nt, "ShaderNodeMath", operation="MULTIPLY"); link(nt, n1.outputs["Fac"], mul.inputs[0]); link(nt, n2.outputs["Fac"], mul.inputs[1])
    mul2 = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 2.2}); link(nt, mul.outputs[0], mul2.inputs[0])
    link(nt, mul2.outputs[0], chip.inputs["Value"])
    # dirt gradient
    dcol = ramp(nt, [(0.25, base), (0.8, tuple(c * (1 - dirt * 0.5) for c in base))])
    link(nt, n1.outputs["Fac"], dcol.inputs["Fac"])
    mix = node(nt, "ShaderNodeMix", data_type="RGBA")
    link(nt, chip.outputs[0], mix.inputs[0]); link(nt, dcol.outputs[0], mix.inputs[6]); mix.inputs[7].default_value = (*edge, 1)
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    link(nt, mix.outputs[2], p.inputs["Base Color"])
    mt = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 1.0}); link(nt, chip.outputs[0], mt.inputs[0])
    link(nt, mt.outputs[0], p.inputs["Metallic"])
    rr = node(nt, "ShaderNodeMapRange", inputs={"From Min": 0.0, "From Max": 1.0, "To Min": rough, "To Max": rough + 0.35})
    link(nt, n2.outputs["Fac"], rr.inputs["Value"]); link(nt, rr.outputs[0], p.inputs["Roughness"])
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.25
    bp = node(nt, "ShaderNodeBump", inputs={"Strength": 0.3, "Distance": 0.01}); link(nt, n2.outputs["Fac"], bp.inputs["Height"])
    link(nt, bp.outputs[0], p.inputs["Normal"])
    link(nt, p.outputs[0], out.inputs[0])
    return with_wire(m)


def hazard_mat():
    m, nt = _mat("Hazard")
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); link(nt, tc.outputs["Object"], sep.inputs[0])
    add = node(nt, "ShaderNodeMath", operation="ADD"); link(nt, sep.outputs["X"], add.inputs[0]); link(nt, sep.outputs["Z"], add.inputs[1])
    dv = node(nt, "ShaderNodeMath", operation="DIVIDE", inputs={1: 0.18}); link(nt, add.outputs[0], dv.inputs[0])
    fr = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, dv.outputs[0], fr.inputs[0])
    gt = node(nt, "ShaderNodeMath", operation="GREATER_THAN", inputs={1: 0.5}); link(nt, fr.outputs[0], gt.inputs[0])
    mix = node(nt, "ShaderNodeMix", data_type="RGBA"); link(nt, gt.outputs[0], mix.inputs[0])
    mix.inputs[6].default_value = (0.92, 0.65, 0.03, 1); mix.inputs[7].default_value = (0.02, 0.02, 0.02, 1)
    nz = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 30.0, "Detail": 6.0}); link(nt, tc.outputs["Object"], nz.inputs["Vector"])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    link(nt, mix.outputs[2], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = 0.5
    bp = node(nt, "ShaderNodeBump", inputs={"Strength": 0.2, "Distance": 0.01}); link(nt, nz.outputs["Fac"], bp.inputs["Height"])
    link(nt, bp.outputs[0], p.inputs["Normal"])
    link(nt, p.outputs[0], out.inputs[0])
    return with_wire(m)


PAINT = worn_paint("CratePaint", (0.045, 0.16, 0.19), edge=(0.2, 0.2, 0.22), rough=0.4, scale=3.0, wear=0.6)
FRAME = worn_paint("CrateFrame", (0.07, 0.075, 0.085), edge=(0.3, 0.3, 0.32), rough=0.32, scale=4.0, wear=0.8, coat=0.1, dirt=0.7)
DARK = with_wire(principled("CrateDark", (0.012, 0.014, 0.018), rough=0.5, metal=0.6))
LIGHT_G = with_wire(principled("LightG", (0.02, 0.2, 0.05), rough=0.2, emit=(0.15, 1.0, 0.3), emit_strength=6.0))
LIGHT_A = with_wire(principled("LightA", (0.2, 0.08, 0.01), rough=0.2, emit=(1.0, 0.5, 0.08), emit_strength=6.0))
SCREEN = with_wire(principled("Screen", (0.01, 0.08, 0.1), rough=0.1, emit=(0.1, 0.8, 1.0), emit_strength=2.2))
STEEL = with_wire(principled("Steel", (0.5, 0.5, 0.52), rough=0.28, metal=1.0))
HAZ = hazard_mat()
YEL = with_wire(principled("Yel", (0.9, 0.6, 0.04), rough=0.5, coat=0.3))
RUBBER = with_wire(principled("Rubber", (0.01, 0.01, 0.012), rough=0.8))


# ------------------------------------------------------------------ studio: cyclorama + turntable
def cyc():
    prof = [(-40, 0)]
    for k in range(0, 21):
        ang = math.radians(90 * k / 20)
        prof.append((12 - 9 * math.sin(ang) * 1.0 + 0, 0)) if False else None
    # floor to y=9, then fillet radius 7 up to wall
    pts = [(-30.0, 0.0), (6.0, 0.0)]
    rad = 7.0
    cx, cz = 6.0, rad
    for k in range(1, 25):
        ang = math.radians(-90 + 90 * k / 24)
        pts.append((cx + rad * math.cos(ang) + 0.0 + rad * 0, cz + rad * math.sin(ang)))
    pts = [(-30.0, 0.0), (6.0, 0.0)]
    for k in range(1, 25):
        ang = math.radians(90 * k / 24)
        pts.append((6.0 + rad * math.sin(ang), rad - rad * math.cos(ang)))
    pts.append((13.0, 40.0))
    bm = bmesh.new()
    W = 70
    rows = []
    for (y, z) in pts:
        rows.append((bm.verts.new((-W, y, z)), bm.verts.new((W, y, z))))
    for i in range(len(rows) - 1):
        bm.faces.new((rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]))
    o = mesh_obj("Cyc", bm, None, smooth=True)
    return o


m_cyc, nt = _mat("CycMat")
out_ = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
p_ = nt.nodes.new("ShaderNodeBsdfPrincipled")
p_.inputs["Base Color"].default_value = (0.42, 0.43, 0.46, 1)
p_.inputs["Roughness"].default_value = 0.55
p_.inputs["Specular IOR Level"].default_value = 0.35
nz = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 120.0, "Detail": 3.0}); tcn = nt.nodes.new("ShaderNodeTexCoord"); link(nt, tcn.outputs["Object"], nz.inputs["Vector"])
bpn = node(nt, "ShaderNodeBump", inputs={"Strength": 0.03, "Distance": 0.01}); link(nt, nz.outputs["Fac"], bpn.inputs["Height"]); link(nt, bpn.outputs[0], p_.inputs["Normal"])
link(nt, p_.outputs[0], out_.inputs[0])
c = cyc(); c.data.materials.append(m_cyc)
# rotate: cyc built along +Y; wall is behind the turntable (far +Y); fine as is.

TT_R = 2.55
tt = cyl("Turntable", r=TT_R, depth=0.16, loc=(0, 0, 0.08), mat=principled("TT", (0.035, 0.037, 0.042), rough=0.42, metal=0.9), verts=96, bevel=0.02)
cyl("TTtop", r=TT_R - 0.18, depth=0.02, loc=(0, 0, 0.165), mat=principled("TTtop", (0.09, 0.095, 0.105), rough=0.5, metal=0.6), verts=96)
for k in range(72):
    ang = k * math.tau / 72
    big = (k % 6 == 0)
    box("tick", (0.12 if big else 0.06, 0.02, 0.01), loc=((TT_R - 0.09) * math.cos(ang), (TT_R - 0.09) * math.sin(ang), 0.178),
        rot=(0, 0, ang), mat=emission("tickE", (0.8, 0.95, 1.0), 2.0 if big else 1.2))
torus("TTglow", major=TT_R + 0.01, minor=0.012, loc=(0, 0, 0.1), mat=emission("TTglow", (0.2, 0.8, 1.0), 2.2), mseg=96, nseg=6)
TOPZ = 0.175


# ------------------------------------------------------------------ crate
def crate(cx, cy, yaw, scale=1.0):
    g = empty("crate", (cx, cy, TOPZ))
    g.rotation_euler = (0, 0, yaw)
    g.scale = (scale, scale, scale)
    parts = []
    L, Wd, H = 1.7, 1.0, 0.92
    z0 = 0.12
    parts.append(box("body", (L, Wd, H), loc=(0, 0, z0 + H / 2), mat=PAINT, bevel=0.03, bevel_seg=3))
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(box("post", (0.16, 0.16, H + 0.06), loc=(sx * (L / 2 - 0.04), sy * (Wd / 2 - 0.04), z0 + H / 2), mat=FRAME, bevel=0.03, bevel_seg=3))
    for zz in (z0 + 0.03, z0 + H - 0.03):
        for sy in (-1, 1):
            parts.append(box("railL", (L, 0.12, 0.09), loc=(0, sy * (Wd / 2 - 0.03), zz), mat=FRAME, bevel=0.02, bevel_seg=2))
        for sx in (-1, 1):
            parts.append(box("railW", (0.12, Wd, 0.09), loc=(sx * (L / 2 - 0.03), 0, zz), mat=FRAME, bevel=0.02, bevel_seg=2))
    # feet
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(box("foot", (0.22, 0.22, 0.12), loc=(sx * 0.66, sy * 0.34, 0.06), mat=RUBBER, bevel=0.02))
    # side panels, ribs, rivets, hazard
    for sy in (-1, 1):
        yy = sy * (Wd / 2 + 0.004)
        parts.append(box("panel", (1.2, 0.03, 0.56), loc=(0, yy, z0 + 0.44), mat=DARK, bevel=0.01))
        parts.append(box("panelF", (1.14, 0.034, 0.5), loc=(0, yy + sy * 0.004, z0 + 0.44), mat=PAINT, bevel=0.012))
        parts.append(box("rib", (0.05, 0.04, 0.5), loc=(0, yy + sy * 0.008, z0 + 0.44), mat=FRAME, bevel=0.01))
        parts.append(box("rib2", (1.14, 0.04, 0.05), loc=(0, yy + sy * 0.008, z0 + 0.44), mat=FRAME, bevel=0.01))
        parts.append(box("haz", (1.45, 0.012, 0.10), loc=(0, yy + sy * 0.002, z0 + H - 0.16), mat=HAZ))
        for ix in (-1, 1):
            for iz in (-1, 1):
                parts.append(sphere("rivet", r=0.018, loc=(ix * 0.55, yy + sy * 0.03, z0 + 0.44 + iz * 0.23), mat=STEEL, seg=10, rings=6))
    # ends: vents, status lights, display, handle, latch
    for sx in (-1, 1):
        xx = sx * (L / 2 + 0.004)
        parts.append(box("vent", (0.03, 0.62, 0.34), loc=(xx, 0, z0 + 0.5), mat=DARK, bevel=0.008))
        for k in range(7):
            parts.append(box("slot", (0.034, 0.5, 0.018), loc=(xx + sx * 0.006, 0, z0 + 0.36 + k * 0.044), mat=FRAME))
        parts.append(box("hnd", (0.05, 0.3, 0.05), loc=(sx * (L / 2 + 0.06), 0, z0 + 0.8), mat=STEEL, bevel=0.015))
        for sy in (-1, 1):
            parts.append(box("hndleg", (0.06, 0.04, 0.09), loc=(sx * (L / 2 + 0.03), sy * 0.14, z0 + 0.78), mat=STEEL, bevel=0.01))
    # lid details
    parts.append(box("lidplate", (0.9, 0.55, 0.03), loc=(0, 0, z0 + H + 0.012), mat=FRAME, bevel=0.01))
    parts.append(box("lidscreen", (0.34, 0.2, 0.012), loc=(0.2, 0, z0 + H + 0.034), mat=SCREEN))
    for k in range(4):
        parts.append(box("lidbar", (0.05 + 0.03 * (k % 3), 0.02, 0.012), loc=(0.2, -0.06 + k * 0.045, z0 + H + 0.043), mat=emission("bars", (0.7, 1.0, 1.0), 3.0)))
    parts.append(sphere("lg", r=0.032, loc=(-0.28, 0.12, z0 + H + 0.04), mat=LIGHT_G, seg=16, rings=8, scale=(1, 1, 0.5)))
    parts.append(sphere("la", r=0.032, loc=(-0.28, 0.0, z0 + H + 0.04), mat=LIGHT_A, seg=16, rings=8, scale=(1, 1, 0.5)))
    tri = extrude_poly("arrow", [(-0.12, -0.08), (0.12, 0), (-0.12, 0.08)], 0.01, mat=YEL, loc=(-0.15, -0.16, z0 + H + 0.034))
    parts.append(tri)
    for sy in (-1, 1):
        parts.append(cyl("latch", r=0.04, depth=0.05, loc=(0.5 * sy * 0, sy * (Wd / 2 + 0.05), z0 + 0.8), rot=(math.pi / 2, 0, 0), mat=STEEL, verts=16))
    for p_ in parts:
        p_.parent = g
        p_.matrix_parent_inverse = Matrix.Identity(4)
    return g


# ------------------------------------------------------------------ barrel (single revolved mesh + rings)
def barrel(cx, cy, yaw=0.0):
    prof = [(0.0, 0.0), (0.34, 0.0), (0.355, 0.012), (0.37, 0.05), (0.385, 0.12), (0.40, 0.25), (0.41, 0.4), (0.405, 0.55),
            (0.41, 0.7), (0.40, 0.85), (0.385, 0.98), (0.37, 1.05), (0.355, 1.088), (0.34, 1.10), (0.31, 1.10), (0.30, 1.08), (0.0, 1.08)]
    # rolled hoops built into the profile
    def hoop(zc, hgt=0.045, amp=0.028):
        return [(0.405, zc - hgt * 1.6), (0.405 + amp, zc - hgt), (0.405 + amp * 1.25, zc), (0.405 + amp, zc + hgt), (0.405, zc + hgt * 1.6)]
    pr = [(0.0, 0.0), (0.33, 0.0), (0.36, 0.01), (0.385, 0.06), (0.40, 0.16)]
    for zc in (0.26, 0.55, 0.84):
        pr += hoop(zc)
        if zc != 0.84:
            pr.append((0.41, zc + 0.14))
    pr += [(0.395, 0.95), (0.375, 1.04), (0.36, 1.085), (0.35, 1.10), (0.31, 1.10), (0.30, 1.075), (0.0, 1.075)]
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0, z)) for (r, z) in pr]
    for i in range(len(verts) - 1):
        bm.edges.new((verts[i], verts[i + 1]))
    bmesh.ops.spin(bm, geom=list(bm.verts) + list(bm.edges), axis=(0, 0, 1), cent=(0, 0, 0), angle=math.tau, steps=64, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bar_m = worn_paint("BarrelPaint", (0.55, 0.08, 0.02), edge=(0.2, 0.19, 0.18), rough=0.38, scale=3.2, wear=0.9, coat=0.45, dirt=0.8)
    ob = mesh_obj("Barrel", bm, bar_m, loc=(cx, cy, TOPZ), rot=(0, 0, yaw), smooth=True)
    ob.scale = (0.92, 0.92, 1.0)
    # bands: hazard stripe and a label block (no glyphs)
    band = cyl("band", r=0.4165, depth=0.1, loc=(cx, cy, TOPZ + 0.69), mat=HAZ, verts=64)
    band.rotation_euler = (0, 0, yaw)
    # bungs
    cyl("bung", r=0.075, depth=0.04, loc=(cx + 0.16, cy + 0.08, TOPZ + 1.095), mat=STEEL, verts=24, bevel=0.01)
    cyl("bung2", r=0.045, depth=0.04, loc=(cx - 0.15, cy - 0.12, TOPZ + 1.095), mat=STEEL, verts=24, bevel=0.01)
    torus("bungring", major=0.092, minor=0.01, loc=(cx + 0.16, cy + 0.08, TOPZ + 1.1), mat=DARK, mseg=32, nseg=6)
    # label plate on the side facing the camera
    lab = box("label", (0.3, 0.012, 0.22), loc=(cx - 0.02, cy - 0.41, TOPZ + 0.38), mat=YEL, bevel=0.005)
    for k in range(3):
        box("lbar", (0.2 - 0.04 * k, 0.014, 0.018), loc=(cx - 0.02, cy - 0.416, TOPZ + 0.43 - k * 0.05), mat=DARK)
    return ob


if MODE == "a":
    crate(-0.95, 0.15, CRATE_YAW)
    barrel(1.2, 0.55, 0.4)
else:
    crate(0.0, 0.0, math.radians(-24), scale=1.0)
    barrel(1.9, 1.9, 0.4)

# ------------------------------------------------------------------ lights: key / fill / rim
light("AREA", (-5.5, -6.5, 5.5), color=(1.0, 0.95, 0.9), power=1100, size=(4.0, 3.0), target=(0, 0, 0.6), name="Key", volume=0)
light("AREA", (6.5, -5.0, 2.8), color=(0.75, 0.85, 1.0), power=260, size=(3.0, 3.0), target=(0, 0, 0.6), name="Fill", volume=0)
light("AREA", (3.5, 6.0, 5.2), color=(1.0, 0.98, 0.95), power=700, size=(5.0, 1.4), target=(0, 0, 0.8), name="Rim", volume=0)
light("AREA", (-4.0, 5.0, 4.0), color=(0.5, 0.8, 1.0), power=300, size=(4.0, 1.0), target=(0, 0, 0.8), name="RimCool", volume=0)
light("AREA", (0, -2, 9), color=(1, 1, 1), power=900, size=(6, 6), target=(0, 8, 2), name="WallWash", volume=0)

# ------------------------------------------------------------------ camera
if MODE == "a":
    cam = camera((0.9, -6.0, 2.1), (0.1, 0.2, 0.7), lens=44, dof_focus=(-0.2, 0.3, 0.6), fstop=6.0)
else:
    cam = camera((3.0, -4.3, 1.95), (0.3, 0.1, 0.55), lens=50, dof_focus=(0.4, -0.3, 0.6), fstop=3.2)
render(OUT)
