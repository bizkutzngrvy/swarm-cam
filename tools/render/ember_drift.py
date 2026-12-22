"""Ember Drift: low-poly sports car drifting on a neon track at night, motion streaks, sparks.
Usage: blender -b -P ember_drift.py -- <out.png> [preview]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _mat

a = args()
OUT = a[0]
PREVIEW = len(a) > 1 and a[1] == "preview"
s = reset(1280, 720, samples=(16 if PREVIEW else 72), view="Standard", exposure=-0.2)
CAM_P = Vector((-7.4, 8.4, 1.1))
LOOK = Vector((1.8, 1.0, 0.85))
VDIR = (LOOK - CAM_P); VDIR.z = 0; VDIR.normalize()
def polar(dist, az_deg, z):
    d = VDIR.copy(); d.rotate(Euler((0, 0, math.radians(az_deg))))
    return Vector((CAM_P.x + d.x * dist, CAM_P.y + d.y * dist, z))
if PREVIEW:
    s.render.resolution_x, s.render.resolution_y = 640, 360
world_sky_gradient(top=(0.004, 0.0, 0.04), horizon=(0.22, 0.03, 0.26), bottom=(0.03, 0.01, 0.06), strength=0.9)
R = rng(31)
MAG = (1.0, 0.1, 0.65)
CYN = (0.05, 0.85, 1.0)
EMB = (1.0, 0.38, 0.05)
s.eevee.use_volume_custom_range = True
s.eevee.volumetric_start = 0.1
s.eevee.volumetric_end = 120.0
volume_box((-6, 20, 4), (120, 120, 14), density=0.004, aniso=0.5, color=(0.8, 0.6, 1.0))


def neon(name, col, st):
    return emission(name, col, st)


def flat(ob):
    for p in ob.data.polygons:
        p.use_smooth = False
    return ob


# ------------------------------------------------------------------ ground with synthwave grid
def ground_mat():
    m, nt = _mat("Ground")
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); link(nt, tc.outputs["Object"], sep.inputs[0])
    def lines(src, size, width):
        d = node(nt, "ShaderNodeMath", operation="DIVIDE", inputs={1: size}); link(nt, src, d.inputs[0])
        f = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, d.outputs[0], f.inputs[0])
        lo = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: width}); link(nt, f.outputs[0], lo.inputs[0])
        hi = node(nt, "ShaderNodeMath", operation="GREATER_THAN", inputs={1: 1 - width}); link(nt, f.outputs[0], hi.inputs[0])
        ad = node(nt, "ShaderNodeMath", operation="ADD"); link(nt, lo.outputs[0], ad.inputs[0]); link(nt, hi.outputs[0], ad.inputs[1])
        return ad
    lx = lines(sep.outputs["X"], 8.0, 0.02); ly = lines(sep.outputs["Y"], 8.0, 0.02)
    gm = node(nt, "ShaderNodeMath", operation="MAXIMUM"); link(nt, lx.outputs[0], gm.inputs[0]); link(nt, ly.outputs[0], gm.inputs[1])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = (0.012, 0.006, 0.03, 1); p.inputs["Roughness"].default_value = 0.5
    p.inputs["Emission Color"].default_value = (*MAG, 1)
    es = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 0.9}); link(nt, gm.outputs[0], es.inputs[0])
    link(nt, es.outputs[0], p.inputs["Emission Strength"])
    link(nt, p.outputs[0], out.inputs[0])
    return m


plane("Ground", (300, 300), loc=(0, 40, -0.06), mat=ground_mat())

# ------------------------------------------------------------------ track on a left-hand arc
RAD = 30.0
CXY = Vector((-RAD, 0.0))
TW = 15.0           # track width
TH_A, TH_B = math.radians(-70), math.radians(85)


def arc_pt(theta, off=0.0, z=0.0):
    """theta: angle around centre, 0 -> (0,0) heading +Y. off: lateral offset (+ = outside / right)."""
    r = RAD + off
    return Vector((CXY.x + r * math.cos(theta), CXY.y + r * math.sin(theta), z))


def ribbon(name, th0, th1, off0, off1, z, mat, steps=80, thick=0.0):
    bm = bmesh.new()
    prev = None
    for i in range(steps + 1):
        th = th0 + (th1 - th0) * i / steps
        a_, b_ = bm.verts.new(arc_pt(th, off0, z)), bm.verts.new(arc_pt(th, off1, z))
        if prev:
            bm.faces.new((prev[0], prev[1], b_, a_))
        prev = (a_, b_)
    return mesh_obj(name, bm, mat, smooth=False)


asph_m, nt = _mat("Asphalt")
out_ = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
ap = nt.nodes.new("ShaderNodeBsdfPrincipled")
ap.inputs["Base Color"].default_value = (0.02, 0.02, 0.035, 1); ap.inputs["Roughness"].default_value = 0.2
ap.inputs["Specular IOR Level"].default_value = 0.8
atc = nt.nodes.new("ShaderNodeTexCoord")
anz = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 2.0, "Detail": 6.0, "Roughness": 0.6}); link(nt, atc.outputs["Object"], anz.inputs["Vector"])
arr = ramp(nt, [(0.3, (0.12, 0.12, 0.12)), (0.7, (0.4, 0.4, 0.4))]); link(nt, anz.outputs["Fac"], arr.inputs["Fac"]); link(nt, arr.outputs[0], ap.inputs["Roughness"])
abp = node(nt, "ShaderNodeBump", inputs={"Strength": 0.05, "Distance": 0.01}); link(nt, anz.outputs["Fac"], abp.inputs["Height"]); link(nt, abp.outputs[0], ap.inputs["Normal"])
link(nt, ap.outputs[0], out_.inputs[0])
ribbon("Track", TH_A, TH_B, -TW / 2, TW / 2, 0.0, asph_m, steps=120)
# neon edges
ribbon("EdgeOut", TH_A, TH_B, TW / 2 - 0.35, TW / 2, 0.015, neon("EdgeOutM", MAG, 7.0), steps=120)
ribbon("EdgeIn", TH_A, TH_B, -TW / 2, -TW / 2 + 0.35, 0.015, neon("EdgeInM", CYN, 7.0), steps=120)
# lane dashes
for k in range(46):
    th = TH_A + (TH_B - TH_A) * (k + 0.5) / 46
    p = arc_pt(th, 0.0, 0.012)
    box("dash", (0.18, 2.4, 0.01), loc=p, rot=(0, 0, th), mat=neon("DashM", (0.9, 0.85, 1.0), 2.2))
# barriers: low-poly blocks with glowing tops, outside and inside
bar_m = principled("Barrier", (0.04, 0.03, 0.08), rough=0.4)
for k in range(60):
    th = TH_A + (TH_B - TH_A) * (k + 0.5) / 60
    for off, gm_ in ((TW / 2 + 1.3, MAG), (-TW / 2 - 1.3, CYN)):
        p = arc_pt(th, off, 0.5)
        b_ = box("bar", (0.7, 3.6, 1.0), loc=p, rot=(0, 0, th), mat=bar_m)
        flat(b_)
        box("barglow", (0.72, 3.4, 0.08), loc=p + Vector((0, 0, 0.52)), rot=(0, 0, th), mat=neon("BG", gm_, 5.0))
# tyre skid marks (rubber) following the drift
skid_m = principled("Skid", (0.004, 0.004, 0.006), rough=0.9)
for off, w in ((1.8, 0.35), (3.0, 0.35)):
    ribbon("skid", math.radians(-52), math.radians(2), off - 0.0, off + w, 0.012, skid_m, steps=50)

# ------------------------------------------------------------------ skyline, sun, mountains
# synthwave sun disc with slits
sun_m, nt = _mat("Sun")
out_ = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
stc = nt.nodes.new("ShaderNodeTexCoord")
ssep = nt.nodes.new("ShaderNodeSeparateXYZ"); link(nt, stc.outputs["UV"], ssep.inputs[0])
sg = ramp(nt, [(0.0, (1.0, 0.08, 0.5)), (0.55, (1.0, 0.35, 0.2)), (1.0, (1.0, 0.85, 0.2))]); link(nt, ssep.outputs["Y"], sg.inputs["Fac"])
# slits: below y=0.5, dark bands with growing width
sl = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 22.0}); link(nt, ssep.outputs["Y"], sl.inputs[0])
sf = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, sl.outputs[0], sf.inputs[0])
thr = node(nt, "ShaderNodeMapRange", inputs={"From Min": 0.0, "From Max": 0.55, "To Min": 0.75, "To Max": 0.0}); link(nt, ssep.outputs["Y"], thr.inputs["Value"])
sc2 = node(nt, "ShaderNodeMath", operation="LESS_THAN"); link(nt, sf.outputs[0], sc2.inputs[0]); link(nt, thr.outputs[0], sc2.inputs[1])
keep = node(nt, "ShaderNodeMath", operation="SUBTRACT", inputs={0: 1.0}); link(nt, sc2.outputs[0], keep.inputs[1])
sem = nt.nodes.new("ShaderNodeEmission"); link(nt, sg.outputs[0], sem.inputs[0]); sem.inputs[1].default_value = 1.7
tr = nt.nodes.new("ShaderNodeBsdfTransparent")
sm = nt.nodes.new("ShaderNodeMixShader"); link(nt, keep.outputs[0], sm.inputs[0]); link(nt, tr.outputs[0], sm.inputs[1]); link(nt, sem.outputs[0], sm.inputs[2])
link(nt, sm.outputs[0], out_.inputs[0])
sun_m.surface_render_method = "BLENDED" if hasattr(sun_m, "surface_render_method") else None
# a disc mesh with uv
bm = bmesh.new(); uvl = bm.loops.layers.uv.new("UVMap")
cx_, cy_ = bm.verts.new((0, 0, 0)), None
ring = [bm.verts.new((math.cos(a_) * 1, 0, math.sin(a_) * 1)) for a_ in [i * math.tau / 64 for i in range(64)]]
for i in range(64):
    f = bm.faces.new((cx_, ring[i], ring[(i + 1) % 64]))
    for l in f.loops:
        v = l.vert.co
        l[uvl].uv = (v.x * 0.5 + 0.5, v.z * 0.5 + 0.5)
sp_ = polar(210, 18, 40)
sun = mesh_obj("SunDisc", bm, sun_m, loc=tuple(sp_), smooth=False)
sun.scale = (40, 40, 40)
# disc lies in XZ plane facing -Y; yaw it to face the camera
face = (CAM_P - sp_); face.z = 0
sun.rotation_euler = (0, 0, math.atan2(face.x, -face.y) * -1 if False else math.atan2(-face.x, face.y) * -1 + math.pi * 0)
sun.rotation_euler = (0, 0, Vector((0, -1, 0)).angle(face.normalized()) * (1 if face.x < 0 else -1))

# low-poly mountains
mt_m = principled("Mount", (0.025, 0.008, 0.06), rough=0.8, emit=(0.5, 0.05, 0.3), emit_strength=0.05)
for k in range(30):
    pm = polar(R.uniform(190, 260), R.uniform(-48, 50), 0)
    h = R.uniform(18, 52); r_ = h * R.uniform(0.9, 1.5)
    c_ = cyl("mount", r=r_, r2=0.0, depth=h, loc=(pm.x, pm.y, h / 2 - 1), mat=mt_m, verts=R.choice([5, 6, 7]))
    flat(c_)
    c_.rotation_euler = (0, 0, R.uniform(0, 3))
# skyline across the bend interior
win_m = principled("CityWall", (0.02, 0.012, 0.045), rough=0.7)
for k in range(52):
    pm = polar(R.uniform(95, 170), R.uniform(-42, 44), 0)
    x, y = pm.x, pm.y
    w_ = R.uniform(5, 12); h = R.uniform(14, 60)
    b_ = box("bld", (w_, w_ * R.uniform(.8, 1.3), h), loc=(x, y, h / 2), rot=(0, 0, R.uniform(0, 1.2)), mat=win_m)
    # neon window columns
    for q in range(R.randint(2, 5)):
        col = R.choice([MAG, CYN, EMB])
        box("bw", (0.5, w_ * 1.0 + 0.1, R.uniform(3, h * 0.7)), loc=(x + R.uniform(-w_ * 0.3, w_ * 0.3), y - 0.2, R.uniform(4, h * 0.6)),
            rot=(0, 0, b_.rotation_euler.z), mat=neon("BW", col, 2.5))

# ------------------------------------------------------------------ the car (low-poly loft)
PAINT = principled("CarPaint", (0.9, 0.14, 0.02), rough=0.22, metal=0.4, coat=1.0, coat_rough=0.05)
GLASS = principled("CarGlass", (0.005, 0.01, 0.03), rough=0.05, metal=0.0, coat=1.0, coat_rough=0.02, emit=(0.1, 0.2, 0.6), emit_strength=0.25)
DARK = principled("CarDark", (0.01, 0.01, 0.015), rough=0.5, metal=0.6)
HEAD = emission("Head", (1.0, 0.95, 0.8), 5.0)
TAIL = emission("Tail", (1.0, 0.03, 0.05), 12.0)

SECT = [  # y, half-width, z-bottom, z-shoulder, z-top, roof half-width
    (-2.18, 0.86, 0.36, 0.64, 0.72, 0.76),
    (-1.80, 0.92, 0.30, 0.74, 0.88, 0.80),
    (-0.95, 0.96, 0.28, 0.76, 1.10, 0.64),
    (-0.10, 0.96, 0.28, 0.76, 1.20, 0.58),
    (0.75, 0.95, 0.28, 0.72, 1.00, 0.64),
    (1.45, 0.92, 0.27, 0.62, 0.70, 0.78),
    (2.18, 0.86, 0.30, 0.50, 0.52, 0.80),
]


def car_hull():
    bm = bmesh.new()
    secs = []
    for (y, w, zb, zs, zt, rw) in SECT:
        secs.append([bm.verts.new(p) for p in [(-w, y, zb), (w, y, zb), (w, y, zs), (rw, y, zt), (-rw, y, zt), (-w, y, zs)]])
    for i in range(len(secs) - 1):
        A, B = secs[i], secs[i + 1]
        for k in range(6):
            f = bm.faces.new((A[k], A[(k + 1) % 6], B[(k + 1) % 6], B[k]))
            ctr = f.calc_center_median()
            glass = (k in (2, 3, 4)) and (-1.0 < ctr.y < 0.85) and ctr.z > 0.80
            f.material_index = 1 if glass else 0
    bm.faces.new(secs[0][::-1]); bm.faces.new(secs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("hull")
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("CarHull", me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(PAINT); me.materials.append(GLASS)
    for p in me.polygons:
        p.use_smooth = False
    return ob


CAR_YAW = math.radians(34)
CAR_POS = Vector((0.9, 1.2, 0.0))
car = empty("Car", CAR_POS); car.rotation_euler = (0, 0, CAR_YAW)
parts = [car_hull()]
# wheel arches and wheels
for (xx, yy, steer) in [(-0.93, 1.38, math.radians(-30)), (0.93, 1.38, math.radians(-30)), (-0.95, -1.35, 0), (0.95, -1.35, 0)]:
    wh = cyl("wheel", r=0.37, depth=0.3, loc=(xx, yy, 0.37), rot=(0, math.pi / 2, 0), mat=principled("Tyre", (0.01, 0.01, 0.012), rough=0.8), verts=10)
    flat(wh)
    wh.rotation_euler = Euler((0, math.pi / 2, 0)).to_matrix().to_4x4().to_euler()
    parts.append(wh)
    rim = cyl("rim", r=0.24, depth=0.32, loc=(xx + (0.01 if xx > 0 else -0.01), yy, 0.37), rot=(0, math.pi / 2, 0), mat=neon("Rim", CYN, 3.0) if xx < 0 else neon("Rim2", CYN, 3.0), verts=10)
    flat(rim)
    parts.append(rim)
    # parent each wheel to a steer pivot
    pv = empty("pv", (xx, yy, 0.37)); pv.rotation_euler = (0, 0, steer)
    wh.location = (0, 0, 0); rim.location = (0.01 if xx > 0 else -0.01, 0, 0)
    wh.parent = pv; rim.parent = pv
    parts[-1] = pv; parts[-2] = pv
    wh.matrix_parent_inverse = Matrix.Identity(4); rim.matrix_parent_inverse = Matrix.Identity(4)
# rear wing
wing = box("wing", (1.75, 0.42, 0.05), loc=(0, -2.12, 1.06), rot=(math.radians(-8), 0, 0), mat=DARK); flat(wing); parts.append(wing)
for sx in (-1, 1):
    st = box("wstrut", (0.05, 0.26, 0.34), loc=(sx * 0.55, -2.05, 0.88), mat=DARK); parts.append(st)
    parts.append(box("wend", (0.05, 0.46, 0.2), loc=(sx * 0.88, -2.12, 1.08), mat=neon("WE", MAG, 6.0)))
# lights, stripes, underglow, vents
parts.append(box("hl1", (0.38, 0.08, 0.1), loc=(-0.58, 2.17, 0.5), mat=HEAD))
parts.append(box("hl2", (0.38, 0.08, 0.1), loc=(0.58, 2.17, 0.5), mat=HEAD))
parts.append(box("tl", (1.55, 0.06, 0.1), loc=(0, -2.2, 0.62), mat=TAIL))
for sx in (-1, 1):
    parts.append(box("stripe", (0.03, 3.8, 0.05), loc=(sx * 0.968, 0.0, 0.5), mat=neon("Stripe", MAG, 5.0)))
parts.append(box("under", (1.6, 3.6, 0.03), loc=(0, 0, 0.12), mat=neon("Under", CYN, 5.0)))
parts.append(box("scoop", (0.5, 0.7, 0.04), loc=(0, 0.7, 1.205), mat=DARK))
for p in parts:
    p.parent = car
    p.matrix_parent_inverse = Matrix.Identity(4)
bpy.context.view_layer.update()
M = car.matrix_world
def car_pt(x, y, z):
    return M @ Vector((x, y, z))

# lights on the car
for sx in (-1, 1):
    hp = car_pt(sx * 0.58, 2.2, 0.5)
    light("SPOT", tuple(hp), color=(1.0, 0.92, 0.75), power=2200, size=0.1, spot=38, blend=0.6, volume=0.8, name="Head",
          target=tuple(car_pt(sx * 0.7, 18, 0.2)))
tp = car_pt(0, -2.4, 0.7)
light("POINT", tuple(tp), color=(1.0, 0.05, 0.1), power=900, size=0.3, volume=0.7, name="TailGlow")
ug = car_pt(0, 0, 0.1)
light("POINT", (ug.x, ug.y, 0.2), color=CYN, power=520, size=0.6, name="Under", volume=0.5)

# ------------------------------------------------------------------ tyre smoke (low-poly puffs), sparks, light trails
smoke_m = principled("Smoke", (0.55, 0.45, 0.7), rough=1.0, alpha=0.16, emit=(0.6, 0.2, 0.7), emit_strength=0.12)
rear_l = car_pt(-0.95, -1.35, 0.3); rear_r = car_pt(0.95, -1.35, 0.3)
back = Vector((-math.sin(CAR_YAW) * -1, -math.cos(CAR_YAW), 0))  # roughly behind the car
for k in range(12):
    t = k / 11
    base = rear_r.lerp(rear_l, 0.5)
    pos = base + Vector((R.uniform(-0.8, 0.8), 0, 0)) + Vector((1.0, -1.7, 0.0)) * (t * 5.5) + Vector((0, 0, 0.2 + t * 1.8))
    rad = 0.45 + t * 1.0
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=rad)
    sm_ = mesh_obj("puff", bm, smoke_m, loc=pos, smooth=False)
    sm_.rotation_euler = (R.uniform(0, 3), R.uniform(0, 3), R.uniform(0, 3))
    sm_.scale = (1.2, 1.2, 0.8)
    sm_.visible_shadow = False
spark_m = emission("Spark", (1.0, 0.55, 0.12), 22.0)
spark_w = emission("SparkW", (1.0, 0.9, 0.6), 30.0)
for k in range(46):
    base = rear_l if k % 2 else rear_r
    d = Vector((R.uniform(-1.2, 0.2), R.uniform(-2.2, -0.2), 0)).normalized()
    L = R.uniform(0.25, 1.1)
    pos = base + Vector((d.x * R.uniform(0.2, 2.5), d.y * R.uniform(0.2, 2.5), R.uniform(0.0, 1.0)))
    o = box("spark", (0.025, L, 0.025), loc=pos, mat=spark_w if k % 5 == 0 else spark_m)
    o.rotation_euler = Euler((R.uniform(-0.5, 0.2), 0, math.atan2(-d.x, d.y) + 0.0 + R.uniform(-0.2, 0.2)))
light("POINT", tuple(rear_l + Vector((0, 0, 0.3))), color=EMB, power=1200, size=0.3, name="SparkL", volume=0.8)
light("POINT", tuple(rear_r + Vector((0.5, -0.5, 0.3))), color=EMB, power=900, size=0.3, name="SparkR", volume=0.8)

# taillight trails along the arc behind the car
def trail(th0, th1, off, z, col, st, width=0.09):
    bm = bmesh.new()
    prev = None
    n = 40
    for i in range(n + 1):
        th = th0 + (th1 - th0) * i / n
        c = arc_pt(th, off, z)
        tn = Vector((-math.sin(th), math.cos(th), 0))
        sdv = Vector((math.cos(th), math.sin(th), 0)) * width * (1.0 - 0.8 * i / n)
        a_, b_ = bm.verts.new(c - sdv), bm.verts.new(c + sdv)
        if prev:
            bm.faces.new((prev[0], prev[1], b_, a_))
        prev = (a_, b_)
    return mesh_obj("trail", bm, emission("Trail", col, st), smooth=False)

for off in (2.6, 4.1):
    trail(math.radians(-1), math.radians(-48), off, 0.62, (1.0, 0.05, 0.1), 7.0)
trail(math.radians(-1), math.radians(-40), 3.3, 0.9, MAG, 4.0, 0.05)
# speed streaks
streak_cols = [(0.8, 0.9, 1.0), CYN, MAG, (1.0, 0.8, 0.4)]
for k in range(150):
    th = R.uniform(math.radians(-60), math.radians(40))
    off = R.choice([-1, 1]) * R.uniform(2.0, 40.0)
    z = R.uniform(0.08, 7.0) ** 1.0
    L = R.uniform(2.5, 14.0)
    p = arc_pt(th, off, z)
    o = box("streak", (0.025, L, 0.025), loc=p, rot=(0, 0, th), mat=neon("Sk%d" % (k % 4), R.choice(streak_cols), R.uniform(2.0, 5.0)))

# ------------------------------------------------------------------ fill lights
light("AREA", (-18, -10, 8), color=MAG, power=5500, size=(14, 5), target=(0, 2, 1), name="MagFill", volume=0.4)
light("AREA", (22, 8, 7), color=CYN, power=3000, size=(12, 5), target=(0, 2, 1), name="CyanFill", volume=0.4)
light("SPOT", (4, -6, 14), color=(0.9, 0.8, 1.0), power=9000, size=0.5, target=(0.9, 1.2, 0.6), spot=40, blend=0.8, name="Top", volume=0.3)

# ------------------------------------------------------------------ camera
cam = camera(tuple(CAM_P), tuple(LOOK), lens=28, dof_focus=tuple(CAR_POS + Vector((0, 0, 0.6))), fstop=4.0, roll=math.radians(-2.5))
render(OUT)
