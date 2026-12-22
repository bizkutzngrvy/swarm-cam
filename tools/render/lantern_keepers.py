"""The Lantern Keepers: dusk lighthouse on a cliff, small figure with a lantern, warm rim light, letterbox.
Usage: blender -b -P lantern_keepers.py -- <out.png> [preview]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _mat
from mathutils import noise as mnoise

a = args()
OUT = a[0]
PREVIEW = len(a) > 1 and a[1] == "preview"
s = reset(1280, 720, samples=(16 if PREVIEW else 72), view="AgX", exposure=-0.3)
if PREVIEW:
    s.render.resolution_x, s.render.resolution_y = 640, 360
R = rng(21)

SUN_AZ = math.radians(-26)      # left of forward (+Y)
SUN_EL = math.radians(3.2)
SUN_DIR = Vector((math.sin(SUN_AZ) * math.cos(SUN_EL), math.cos(SUN_AZ) * math.cos(SUN_EL), math.sin(SUN_EL)))

# ------------------------------------------------------------------ sky (Nishita) + haze
w = s.world
nt = w.node_tree
nt.nodes.clear()
sky = nt.nodes.new("ShaderNodeTexSky")
sky.sky_type = "MULTIPLE_SCATTERING"
sky.sun_elevation = SUN_EL
# sun_rotation: angle of the sun around Z, 0 = +Y in Blender's sky texture
sky.sun_rotation = SUN_AZ
sky.sun_disc = True
sky.sun_size = math.radians(1.2)
sky.sun_intensity = 1.0
sky.air_density = 1.6
sky.aerosol_density = 2.2
sky.ozone_density = 1.2
sky.altitude = 10
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs[1].default_value = 0.42
out = nt.nodes.new("ShaderNodeOutputWorld")
nt.links.new(sky.outputs[0], bg.inputs[0])
nt.links.new(bg.outputs[0], out.inputs[0])
if hasattr(w, "sun_threshold"):
    w.sun_threshold = 1e5   # sun comes from the explicit light only

s.eevee.use_volume_custom_range = True
s.eevee.volumetric_start = 0.1
s.eevee.volumetric_end = 200.0
s.eevee.volumetric_samples = 96
volume_box((10, 90, 18), (260, 200, 70), density=0.0014, aniso=0.6, color=(1.0, 0.8, 0.7))


# ------------------------------------------------------------------ sea
def ocean():
    bm = bmesh.new()
    nx, ny = 300, 220
    for j in range(ny):
        r_ = 4 * (1.022 ** j)
        for i in range(nx):
            th = math.radians(-70 + 140 * i / (nx - 1))
            x, y = r_ * math.sin(th), r_ * math.cos(th)
            wave = (mnoise.fractal((x * 0.12, y * 0.12, 0), 0.6, 2.0, 4) * 0.5
                    + mnoise.fractal((x * 0.5 + 10, y * 0.5, 3), 0.5, 2.0, 3) * 0.05) * (0.25 + 0.006 * r_)
            bm.verts.new((x, y, wave))
    bm.verts.ensure_lookup_table()
    for j in range(ny - 1):
        for i in range(nx - 1):
            bm.faces.new((bm.verts[j * nx + i], bm.verts[j * nx + i + 1], bm.verts[(j + 1) * nx + i + 1], bm.verts[(j + 1) * nx + i]))
    return mesh_obj("Ocean", bm, None, smooth=True)


sea_m, snt = _mat("Sea")
so = [n for n in snt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
sp = snt.nodes.new("ShaderNodeBsdfPrincipled")
sp.inputs["Base Color"].default_value = (0.004, 0.018, 0.03, 1)
sp.inputs["Roughness"].default_value = 0.2
sp.inputs["IOR"].default_value = 1.33
stc = snt.nodes.new("ShaderNodeTexCoord")
sn1 = node(snt, "ShaderNodeTexNoise", inputs={"Scale": 1.0, "Detail": 6.0, "Roughness": 0.55})
smp = node(snt, "ShaderNodeMapping"); smp.inputs["Scale"].default_value = (1.8, 0.45, 1.0)
link(snt, stc.outputs["Object"], smp.inputs["Vector"]); link(snt, smp.outputs[0], sn1.inputs["Vector"])
sb = node(snt, "ShaderNodeBump", inputs={"Strength": 0.18, "Distance": 0.2})
link(snt, sn1.outputs["Fac"], sb.inputs["Height"]); link(snt, sb.outputs[0], sp.inputs["Normal"])
link(snt, sp.outputs[0], so.inputs[0])
ocean_ob = ocean(); ocean_ob.data.materials.append(sea_m)


# ------------------------------------------------------------------ terrain heightfield on a camera-centred fan grid
def smoothstep(a_, b_, x):
    t = max(0.0, min(1.0, (x - a_) / (b_ - a_)))
    return t * t * (3 - 2 * t)


BUMPS = [  # x, y, radius, height
    (22, 92, 34, 14.5),     # main headland with the lighthouse
    (0, 60, 9, 2.0),      # low rocks
    (-6.5, 19, 4.6, 2.3),     # foreground shelf for the figure
    (46, 40, 22, 9.0),      # right foreground mass
    (-38, 125, 16, 6.5),    # far islet
    (60, 120, 30, 18),      # far right massif
    (6, 44, 8, 3.0),
    (-14, 52, 5, 2.2),
]


def height(x, y):
    h = -2.0
    wx = x + (mnoise.fractal((x * 0.05, y * 0.05, 1.0), 0.7, 2.0, 3) * 6.0)
    wy = y + (mnoise.fractal((x * 0.05, y * 0.05, 7.0), 0.7, 2.0, 3) * 6.0)
    for (bx, by, br, bh) in BUMPS:
        d = math.hypot(wx - bx, wy - by) / br
        hh = bh * smoothstep(0.0, 0.26, 1.0 - d)
        if hh > 0:
            h = max(h, hh)
    tier = 1.35
    t1 = math.floor(h / tier) * tier
    f = (h / tier) % 1.0
    h2 = t1 + tier * smoothstep(0.55, 1.0, f)
    h = h * 0.45 + h2 * 0.55
    rock = mnoise.ridged_multi_fractal((x * 0.45, y * 0.45, 5.0), 1.0, 2.0, 5, 0.9, 1.2) - 0.35
    big = mnoise.fractal((x * 0.07, y * 0.07, 2.0), 0.6, 2.0, 4)
    if h > 0.2:
        h += rock * 1.0 * min(1.0, h / 3.0) + big * 0.9
    return h


def terrain():
    bm = bmesh.new()
    nth, nr = 260, 230
    verts = []
    for j in range(nr):
        r_ = 9 * (1.0155 ** j)
        row = []
        for i in range(nth):
            th = math.radians(-62 + 124 * i / (nth - 1))
            x, y = r_ * math.sin(th), r_ * math.cos(th)
            row.append(bm.verts.new((x, y, height(x, y))))
        verts.append(row)
    for j in range(nr - 1):
        for i in range(nth - 1):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    return mesh_obj("Terrain", bm, None, smooth=True)


ter_m, tnt = _mat("Terrain")
to = [n for n in tnt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
tp = tnt.nodes.new("ShaderNodeBsdfPrincipled")
tgeo = tnt.nodes.new("ShaderNodeNewGeometry")
tsep = tnt.nodes.new("ShaderNodeSeparateXYZ")
link(tnt, tgeo.outputs["Normal"], tsep.inputs[0])
tmask = node(tnt, "ShaderNodeMapRange", inputs={"From Min": 0.72, "From Max": 0.9, "To Min": 0.0, "To Max": 1.0})
link(tnt, tsep.outputs["Z"], tmask.inputs["Value"])
ttc = tnt.nodes.new("ShaderNodeTexCoord")
tn = node(tnt, "ShaderNodeTexNoise", inputs={"Scale": 1.4, "Detail": 10.0, "Roughness": 0.65})
link(tnt, ttc.outputs["Object"], tn.inputs["Vector"])
tn2 = node(tnt, "ShaderNodeTexNoise", inputs={"Scale": 14.0, "Detail": 6.0, "Roughness": 0.6})
link(tnt, ttc.outputs["Object"], tn2.inputs["Vector"])
rockc = ramp(tnt, [(0.25, (0.018, 0.015, 0.016)), (0.7, (0.085, 0.07, 0.065))])
link(tnt, tn.outputs["Fac"], rockc.inputs["Fac"])
grassc = ramp(tnt, [(0.3, (0.018, 0.026, 0.01)), (0.75, (0.07, 0.075, 0.025))])
link(tnt, tn2.outputs["Fac"], grassc.inputs["Fac"])
tmix = node(tnt, "ShaderNodeMix", data_type="RGBA")
link(tnt, tmask.outputs[0], tmix.inputs[0])
link(tnt, rockc.outputs[0], tmix.inputs[6]); link(tnt, grassc.outputs[0], tmix.inputs[7])
link(tnt, tmix.outputs[2], tp.inputs["Base Color"])
tp.inputs["Roughness"].default_value = 0.78
tbp = node(tnt, "ShaderNodeBump", inputs={"Strength": 0.6, "Distance": 0.1})
link(tnt, tn2.outputs["Fac"], tbp.inputs["Height"]); link(tnt, tbp.outputs[0], tp.inputs["Normal"])
link(tnt, tp.outputs[0], to.inputs[0])
ter = terrain(); ter.data.materials.append(ter_m)

# ------------------------------------------------------------------ lighthouse
LX, LY = 21.0, 90.0
LZ = height(LX, LY) - 0.4
print("lighthouse base z", LZ)
stripe_m, snt2 = _mat("Stripe")
so2 = [n for n in snt2.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
sp2 = snt2.nodes.new("ShaderNodeBsdfPrincipled")
stc2 = snt2.nodes.new("ShaderNodeTexCoord")
ssep = snt2.nodes.new("ShaderNodeSeparateXYZ")
link(snt2, stc2.outputs["Object"], ssep.inputs[0])
sdiv = node(snt2, "ShaderNodeMath", operation="DIVIDE", inputs={1: 4.2}); link(snt2, ssep.outputs["Z"], sdiv.inputs[0])
sfr = node(snt2, "ShaderNodeMath", operation="FRACT"); link(snt2, sdiv.outputs[0], sfr.inputs[0])
sgt = node(snt2, "ShaderNodeMath", operation="GREATER_THAN", inputs={1: 0.5}); link(snt2, sfr.outputs[0], sgt.inputs[0])
sn3 = node(snt2, "ShaderNodeTexNoise", inputs={"Scale": 5.0, "Detail": 8.0, "Roughness": 0.6})
link(snt2, stc2.outputs["Object"], sn3.inputs["Vector"])
wcol = ramp(snt2, [(0.3, (0.55, 0.52, 0.5)), (0.8, (0.85, 0.82, 0.78))])
link(snt2, sn3.outputs["Fac"], wcol.inputs["Fac"])
rcol = ramp(snt2, [(0.3, (0.25, 0.03, 0.025)), (0.8, (0.5, 0.07, 0.05))])
link(snt2, sn3.outputs["Fac"], rcol.inputs["Fac"])
smx = node(snt2, "ShaderNodeMix", data_type="RGBA")
link(snt2, sgt.outputs[0], smx.inputs[0]); link(snt2, wcol.outputs[0], smx.inputs[6]); link(snt2, rcol.outputs[0], smx.inputs[7])
link(snt2, smx.outputs[2], sp2.inputs["Base Color"])
sp2.inputs["Roughness"].default_value = 0.6
sbump = node(snt2, "ShaderNodeBump", inputs={"Strength": 0.25, "Distance": 0.05})
link(snt2, sn3.outputs["Fac"], sbump.inputs["Height"]); link(snt2, sbump.outputs[0], sp2.inputs["Normal"])
link(snt2, sp2.outputs[0], so2.inputs[0])

H_T = 16.0
tower = cyl("Tower", r=2.5, r2=1.65, depth=H_T, loc=(LX, LY, LZ + H_T / 2), mat=stripe_m, verts=48)
cyl("Gallery", r=2.55, depth=0.45, loc=(LX, LY, LZ + H_T + 0.2), mat=principled("Dark", (0.02, 0.02, 0.025), rough=0.5, metal=0.6), verts=48)
rail_m = principled("Rail", (0.02, 0.02, 0.025), rough=0.5, metal=0.7)
for k in range(30):
    ang = k * math.tau / 30
    cyl("rp", r=0.035, depth=1.05, loc=(LX + 2.4 * math.cos(ang), LY + 2.4 * math.sin(ang), LZ + H_T + 0.9), mat=rail_m, verts=6)
torus("rr", major=2.4, minor=0.04, loc=(LX, LY, LZ + H_T + 1.42), mat=rail_m, mseg=40, nseg=6)
glass = emission("LanternGlass", (1.0, 0.62, 0.22), 55.0)
cyl("Lantern", r=1.35, depth=2.6, loc=(LX, LY, LZ + H_T + 1.75), mat=glass, verts=28)
for k in range(8):
    ang = k * math.tau / 8
    cyl("mull", r=0.05, depth=2.7, loc=(LX + 1.38 * math.cos(ang), LY + 1.38 * math.sin(ang), LZ + H_T + 1.75), mat=rail_m, verts=6)
cyl("LRoof", r=1.8, r2=0.35, depth=1.25, loc=(LX, LY, LZ + H_T + 3.4), mat=principled("RoofDark", (0.03, 0.03, 0.035), rough=0.4, metal=0.7), verts=32)
sphere("LTop", r=0.28, loc=(LX, LY, LZ + H_T + 4.15), mat=rail_m)
cyl("LBase", r=1.6, depth=0.3, loc=(LX, LY, LZ + H_T + 0.4), mat=rail_m, verts=32)

wall_m = proc_surface("HouseWall", (0.5, 0.47, 0.44), (0.72, 0.68, 0.63), rough_lo=0.7, rough_hi=0.9, scale=6, bump=0.3)
roof_m = principled("HouseRoof", (0.06, 0.05, 0.055), rough=0.6)
hx, hy = LX - 9.5, LY - 1.5
hz = height(hx, hy) - 0.2
box("House", (8.0, 5.0, 3.2), loc=(hx, hy, hz + 1.6), mat=wall_m, bevel=0.05)
gable = extrude_poly("Gable", [(-4.3, 0), (4.3, 0), (0, 2.3)], 5.6, mat=roof_m, loc=(hx, hy, hz + 3.2))
gable.rotation_euler = (math.pi / 2, 0, 0)
box("Chimney", (0.7, 0.7, 2.2), loc=(hx + 2.2, hy, hz + 4.6), mat=wall_m, bevel=0.03)
box("Win", (0.9, 0.05, 1.0), loc=(hx - 1.5, hy - 2.52, hz + 1.8), mat=emission("WinGlow", (1.0, 0.6, 0.2), 14.0))
box("Win2", (0.9, 0.05, 1.0), loc=(hx + 0.8, hy - 2.52, hz + 1.8), mat=emission("WinGlow2", (1.0, 0.6, 0.2), 10.0))
for k in range(14):
    fx = LX - 18 + k * 1.8; fy = LY - 12 + math.sin(k * 0.5) * 1.2
    fz = height(fx, fy)
    if fz > 4:
        cyl("post", r=0.07, depth=1.3, loc=(fx, fy, fz + 0.65), mat=principled("Post", (0.03, 0.025, 0.02), rough=0.8), verts=6)

# ------------------------------------------------------------------ the keeper (small figure with a lantern)
best = (-9, 0, 0)
for ix in range(-80, -50, 2):
    for iy in range(170, 220, 2):
        hx_, hy_ = ix / 10.0, iy / 10.0
        hv = height(hx_, hy_)
        if hv > best[0]:
            best = (hv, hx_, hy_)
FZ, FX, FY = best
# flat plinth rock so the figure stands clear of noise
sphere("Plinth", r=1.5, loc=(FX, FY, FZ - 0.25), mat=ter_m, seg=24, rings=12, scale=(1.5, 1.2, 0.38))
print("figure z", FZ)
cloak_m = principled("Cloak", (0.012, 0.011, 0.013), rough=0.9)
skin_m = principled("Hood", (0.02, 0.02, 0.024), rough=0.8)
fg = empty("Keeper", (FX, FY, FZ))
fg.rotation_euler = (0, 0, math.radians(-155))
fg.scale = (1.3, 1.3, 1.3)
parts = []
parts.append(cyl("cloak", r=0.46, r2=0.17, depth=1.3, loc=(0, 0, 0.62), mat=cloak_m, verts=24))
parts.append(sphere("shoulders", r=0.27, loc=(0, 0, 1.18), mat=cloak_m, scale=(1.25, 0.85, 0.7)))
parts.append(sphere("head", r=0.15, loc=(0, 0, 1.42), mat=skin_m))
parts.append(cyl("hood", r=0.22, r2=0.13, depth=0.30, loc=(0, -0.04, 1.52), rot=(-0.25, 0, 0), mat=cloak_m, verts=16))
parts.append(cyl("arm", r=0.07, depth=0.62, loc=(0.40, 0.18, 1.0), rot=(0.9, 0, -0.35), mat=cloak_m, verts=10))
parts.append(cyl("cord", r=0.008, depth=0.34, loc=(0.52, 0.36, 0.76), mat=rail_m, verts=6))
parts.append(box("lantern", (0.17, 0.17, 0.24), loc=(0.52, 0.36, 0.55), mat=emission("HandLantern", (1.0, 0.55, 0.15), 90.0), bevel=0.01))
parts.append(box("lcap", (0.2, 0.2, 0.03), loc=(0.52, 0.36, 0.69), mat=rail_m))
parts.append(box("lbase", (0.2, 0.2, 0.03), loc=(0.52, 0.36, 0.42), mat=rail_m))
for p_ in parts:
    p_.parent = fg
    p_.matrix_parent_inverse = fg.matrix_world.inverted()
bpy.context.view_layer.update()
LANT_W = fg.matrix_world @ Vector((0.52, 0.36, 0.55))
light("POINT", (LANT_W.x, LANT_W.y, LANT_W.z), color=(1.0, 0.58, 0.22), power=300, size=0.08, name="LanternLight", volume=1.5)

# ------------------------------------------------------------------ distant clouds (backlit slabs)
cm = principled("Cloud", (0.10, 0.07, 0.12), rough=1.0, emit=(0.6, 0.22, 0.12), emit_strength=0.10)
for k in range(11):
    cx = R.uniform(-330, 120); cy = R.uniform(380, 650); cz = R.uniform(60, 130)
    n = R.randint(9, 16)
    for q in range(n):
        sphere("cl", r=R.uniform(4, 10), loc=(cx + q * R.uniform(6, 11), cy + R.uniform(-10, 10), cz + R.uniform(-2.5, 3.5)), mat=cm,
               seg=14, rings=8, scale=(2.2, 0.9, R.uniform(0.18, 0.32)))

# ------------------------------------------------------------------ lights
sun_pos = SUN_DIR * 400
light("SUN", tuple(sun_pos), color=(1.0, 0.5, 0.2), power=7.0, size=1.5, target=(0, 0, 0), name="Sun")
light("SUN", (150, -300, 180), color=(0.3, 0.45, 1.0), power=1.4, size=10, target=(0, 40, 0), name="Moonfill", volume=0.0)
beam = light("SPOT", (LX, LY, LZ + H_T + 1.8), color=(1.0, 0.78, 0.45), power=4.0e6, size=0.6, spot=9, blend=0.3,
             volume=1.0, name="Beam", shadow=False)
look_at(beam, (LX - 80, LY + 60, LZ + H_T + 7))
light("POINT", (LX, LY, LZ + H_T + 1.8), color=(1.0, 0.6, 0.25), power=3500, size=0.8, volume=1.0, name="LanternGlowL", shadow=False)

# ------------------------------------------------------------------ camera
if len(a) > 2 and a[2] == "figure":
    cam = camera((0.0, 0.0, 1.9), (FX, FY, FZ + 1.0), lens=70)
else:
    cam = camera((0.0, 0.0, 1.9), (4.0, 60.0, 7.6), lens=24)
render(OUT)
