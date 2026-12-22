"""Iron Meridian: night rain on a ruined concrete plaza, first-person rifle, sodium lamps, fog.
Usage: blender -b -P iron_meridian.py -- <mode> <out.png> [preview]
mode: still | flash | clip   (clip renders PNG frames into out dir)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _mat

a = args()
MODE = a[0]
OUT = a[1]
PREVIEW = len(a) > 2 and a[2] == "preview"
FLASH = MODE == "flash"

s = reset(1280, 720, samples=(20 if PREVIEW else (32 if MODE == "clip" else 56)), exposure=0.0)
if PREVIEW:
    s.render.resolution_x, s.render.resolution_y = 640, 360
world_sky_gradient(top=(0.004, 0.014, 0.034), horizon=(0.02, 0.07, 0.11), bottom=(0.006, 0.01, 0.014), strength=0.8, coord="Generated")
world_volume(density=0.0042, anisotropy=0.5, color=(0.6, 0.85, 1.0))
R = rng(11)

SODIUM = (1.0, 0.52, 0.16)
LAMP_K = 0.45 if FLASH else 1.0

# ------------------------------------------------------------------ materials
def ground_mat():
    m, nt = _mat("Ground")
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    br = node(nt, "ShaderNodeTexBrick", inputs={
        "Color1": (0.11, 0.115, 0.12, 1), "Color2": (0.075, 0.08, 0.088, 1), "Mortar": (0.012, 0.012, 0.014, 1),
        "Scale": 1.0, "Mortar Size": 0.02, "Mortar Smooth": 0.1, "Bias": 0.0, "Brick Width": 4.5, "Row Height": 4.5})
    br.offset = 0.0
    mp = node(nt, "ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1, 1, 1)
    link(nt, tc.outputs["Object"], mp.inputs["Vector"])
    link(nt, mp.outputs[0], br.inputs["Vector"])
    # puddle mask: low-frequency noise thresholded
    pn = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 0.16, "Detail": 5.0, "Roughness": 0.55, "Distortion": 0.6})
    link(nt, mp.outputs[0], pn.inputs["Vector"])
    pm = node(nt, "ShaderNodeMapRange", inputs={"From Min": 0.40, "From Max": 0.52, "To Min": 0.0, "To Max": 1.0})
    link(nt, pn.outputs["Fac"], pm.inputs["Value"])
    # fine grain
    fn = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 22.0, "Detail": 8.0, "Roughness": 0.65})
    link(nt, mp.outputs[0], fn.inputs["Vector"])
    # cracks
    vo = node(nt, "ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE", inputs={"Scale": 0.55, "Randomness": 1.0})
    link(nt, mp.outputs[0], vo.inputs["Vector"])
    vm = node(nt, "ShaderNodeMapRange", inputs={"From Min": 0.0, "From Max": 0.02, "To Min": 0.0, "To Max": 1.0, "Clamp": True})
    link(nt, vo.outputs["Distance"], vm.inputs["Value"])
    # base color = brick color * crack darkening * grain
    mixc = node(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    mixc.inputs[0].default_value = 1.0
    link(nt, br.outputs["Color"], mixc.inputs[6])
    cr = ramp(nt, [(0.0, (0.35, 0.35, 0.37)), (1.0, (1.25, 1.2, 1.2))])
    link(nt, fn.outputs["Fac"], cr.inputs["Fac"])
    link(nt, cr.outputs[0], mixc.inputs[7])
    mixd = node(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    mixd.inputs[0].default_value = 1.0
    link(nt, mixc.outputs[2], mixd.inputs[6])
    cv = ramp(nt, [(0.0, (0.35, 0.35, 0.35)), (1.0, (1.0, 1.0, 1.0))])
    link(nt, vm.outputs[0], cv.inputs["Fac"])
    link(nt, cv.outputs[0], mixd.inputs[7])
    # puddles darken
    mixp = node(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MIX")
    link(nt, pm.outputs[0], mixp.inputs[0])
    link(nt, mixd.outputs[2], mixp.inputs[6])
    mixp.inputs[7].default_value = (0.012, 0.014, 0.017, 1)
    # roughness: dry 0.6-0.8 grain, puddle 0.02, general wet film 0.25
    rr = ramp(nt, [(0.0, (0.12, 0.12, 0.12)), (1.0, (0.5, 0.5, 0.5))])
    link(nt, fn.outputs["Fac"], rr.inputs["Fac"])
    rmix = node(nt, "ShaderNodeMix", data_type="FLOAT")
    link(nt, pm.outputs[0], rmix.inputs[0])
    link(nt, rr.outputs[0], rmix.inputs[2])  # A float
    rmix.inputs[3].default_value = 0.025
    # cracks rougher
    rmax = node(nt, "ShaderNodeMath", operation="MAXIMUM")
    link(nt, rmix.outputs[0], rmax.inputs[0])
    inv = node(nt, "ShaderNodeMath", operation="SUBTRACT", inputs={0: 0.9})
    link(nt, vm.outputs[0], inv.inputs[1])
    # bump
    bp = node(nt, "ShaderNodeBump", inputs={"Strength": 0.08, "Distance": 0.02})
    link(nt, fn.outputs["Fac"], bp.inputs["Height"])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    link(nt, mixp.outputs[2], p.inputs["Base Color"])
    link(nt, rmix.outputs[0], p.inputs["Roughness"])
    link(nt, bp.outputs[0], p.inputs["Normal"])
    p.inputs["Specular IOR Level"].default_value = 0.6
    link(nt, p.outputs[0], out.inputs[0])
    return m


def facade_mat(name, cell_u=2.3, cell_v=3.1, lit=0.055, seed=1.0, tone=(0.06, 0.065, 0.075)):
    m, nt = _mat(name)
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    link(nt, tc.outputs["Object"], sep.inputs[0])
    uu = node(nt, "ShaderNodeMath", operation="ADD")
    link(nt, sep.outputs["X"], uu.inputs[0]); link(nt, sep.outputs["Y"], uu.inputs[1])
    def cell(valout, size):
        d = node(nt, "ShaderNodeMath", operation="DIVIDE", inputs={1: size})
        link(nt, valout, d.inputs[0])
        return d
    du = cell(uu.outputs[0], cell_u); dv = cell(sep.outputs["Z"], cell_v)
    fu = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, du.outputs[0], fu.inputs[0])
    fv = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, dv.outputs[0], fv.inputs[0])
    def band(src, lo, hi):
        g = node(nt, "ShaderNodeMath", operation="GREATER_THAN", inputs={1: lo}); link(nt, src, g.inputs[0])
        l = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: hi}); link(nt, src, l.inputs[0])
        mm = node(nt, "ShaderNodeMath", operation="MULTIPLY")
        link(nt, g.outputs[0], mm.inputs[0]); link(nt, l.outputs[0], mm.inputs[1])
        return mm
    bu = band(fu.outputs[0], 0.16, 0.84); bv = band(fv.outputs[0], 0.22, 0.78)
    win = node(nt, "ShaderNodeMath", operation="MULTIPLY")
    link(nt, bu.outputs[0], win.inputs[0]); link(nt, bv.outputs[0], win.inputs[1])
    # per-cell random
    fl_u = node(nt, "ShaderNodeMath", operation="FLOOR"); link(nt, du.outputs[0], fl_u.inputs[0])
    fl_v = node(nt, "ShaderNodeMath", operation="FLOOR"); link(nt, dv.outputs[0], fl_v.inputs[0])
    cmb = nt.nodes.new("ShaderNodeCombineXYZ")
    link(nt, fl_u.outputs[0], cmb.inputs["X"]); link(nt, fl_v.outputs[0], cmb.inputs["Y"])
    cmb.inputs["Z"].default_value = seed
    wn = nt.nodes.new("ShaderNodeTexWhiteNoise"); wn.noise_dimensions = "3D"
    link(nt, cmb.outputs[0], wn.inputs["Vector"])
    islit = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: lit}); link(nt, wn.outputs["Value"], islit.inputs[0])
    lit_mask = node(nt, "ShaderNodeMath", operation="MULTIPLY")
    link(nt, win.outputs[0], lit_mask.inputs[0]); link(nt, islit.outputs[0], lit_mask.inputs[1])
    # warm variation
    colr = ramp(nt, [(0.0, (1.0, 0.30, 0.05)), (0.66, (1.0, 0.50, 0.12)), (0.67, (0.15, 0.7, 1.0)), (1.0, (0.1, 0.5, 1.0))])
    link(nt, wn.outputs["Value"], colr.inputs["Fac"])
    # wall with vertical streaks
    sn = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 3.0, "Detail": 7.0, "Roughness": 0.65})
    mp = node(nt, "ShaderNodeMapping"); mp.inputs["Scale"].default_value = (2.2, 2.2, 0.12)
    link(nt, tc.outputs["Object"], mp.inputs["Vector"]); link(nt, mp.outputs[0], sn.inputs["Vector"])
    wcol = ramp(nt, [(0.3, tone), (0.75, (tone[0] * 2.4, tone[1] * 2.3, tone[2] * 2.2))])
    link(nt, sn.outputs["Fac"], wcol.inputs["Fac"])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    # window recess: darker, glossy
    mixc = node(nt, "ShaderNodeMix", data_type="RGBA")
    link(nt, win.outputs[0], mixc.inputs[0])
    link(nt, wcol.outputs[0], mixc.inputs[6]); mixc.inputs[7].default_value = (0.004, 0.005, 0.007, 1)
    link(nt, mixc.outputs[2], p.inputs["Base Color"])
    rmx = node(nt, "ShaderNodeMix", data_type="FLOAT")
    link(nt, win.outputs[0], rmx.inputs[0]); rmx.inputs[2].default_value = 0.85; rmx.inputs[3].default_value = 0.08
    link(nt, rmx.outputs[0], p.inputs["Roughness"])
    bp = node(nt, "ShaderNodeBump", inputs={"Strength": 0.4, "Distance": 0.05})
    link(nt, sn.outputs["Fac"], bp.inputs["Height"]); link(nt, bp.outputs[0], p.inputs["Normal"])
    link(nt, colr.outputs[0], p.inputs["Emission Color"])
    # blinds: horizontal slats, plus per-window brightness
    sl = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 11.0}); link(nt, sep.outputs["Z"], sl.inputs[0])
    sf = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, sl.outputs[0], sf.inputs[0])
    sg = node(nt, "ShaderNodeMath", operation="GREATER_THAN", inputs={1: 0.35}); link(nt, sf.outputs[0], sg.inputs[0])
    sb = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 0.55}); link(nt, sg.outputs[0], sb.inputs[0])
    sa = node(nt, "ShaderNodeMath", operation="ADD", inputs={1: 0.45}); link(nt, sb.outputs[0], sa.inputs[0])
    wv = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 1.6}); link(nt, wn.outputs["Value"], wv.inputs[0])
    wv2 = node(nt, "ShaderNodeMath", operation="ADD", inputs={1: 0.35}); link(nt, wv.outputs[0], wv2.inputs[0])
    e1 = node(nt, "ShaderNodeMath", operation="MULTIPLY"); link(nt, sa.outputs[0], e1.inputs[0]); link(nt, wv2.outputs[0], e1.inputs[1])
    es = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 2.2})
    link(nt, lit_mask.outputs[0], es.inputs[0])
    es2 = node(nt, "ShaderNodeMath", operation="MULTIPLY"); link(nt, es.outputs[0], es2.inputs[0]); link(nt, e1.outputs[0], es2.inputs[1])
    link(nt, es2.outputs[0], p.inputs["Emission Strength"])
    link(nt, p.outputs[0], out.inputs[0])
    return m


concrete = proc_surface("Concrete", (0.06, 0.063, 0.068), (0.16, 0.16, 0.165), rough_lo=0.55, rough_hi=0.9,
                        scale=2.5, detail=9.0, bump=0.5, extra_scale=12.0, color_contrast=0.8)
concrete_dark = proc_surface("ConcreteDark", (0.035, 0.037, 0.04), (0.09, 0.092, 0.1), rough_lo=0.6, rough_hi=0.9,
                             scale=3.0, detail=9.0, bump=0.5, extra_scale=14.0, color_contrast=0.8)
rebar = principled("Rebar", (0.16, 0.07, 0.04), rough=0.55, metal=0.9)
metal_lamp = principled("LampMetal", (0.04, 0.045, 0.05), rough=0.45, metal=0.9)
lamp_glow = emission("LampGlow", (1.0, 0.62, 0.22), 38.0)
gun_metal = proc_surface("GunMetal", (0.05, 0.054, 0.06), (0.11, 0.115, 0.125), rough_lo=0.28, rough_hi=0.5,
                         scale=18.0, detail=4.0, bump=0.04, metal=1.0, extra_scale=90.0, color_contrast=0.9)
gun_poly = proc_surface("GunPoly", (0.02, 0.022, 0.025), (0.04, 0.042, 0.046), rough_lo=0.45, rough_hi=0.7,
                        scale=40.0, detail=3.0, bump=0.6, metal=0.0, extra_scale=240.0)
gun_dark = principled("GunDark", (0.008, 0.008, 0.01), rough=0.5, metal=0.6)
glove = proc_surface("Glove", (0.006, 0.006, 0.007), (0.016, 0.017, 0.019), rough_lo=0.6, rough_hi=0.85, scale=60.0,
                     detail=3.0, bump=0.3, extra_scale=300.0)
sleeve = proc_surface("Sleeve", (0.02, 0.024, 0.016), (0.04, 0.046, 0.03), rough_lo=0.8, rough_hi=0.95, scale=30.0,
                      detail=4.0, bump=0.3, extra_scale=240.0)
tritium = emission("Tritium", (0.35, 1.0, 0.5), 4.0)
for _m in (glove, sleeve):
    for _n in _m.node_tree.nodes:
        if _n.bl_idname == "ShaderNodeBsdfPrincipled":
            _n.inputs["Specular IOR Level"].default_value = 0.02

# ------------------------------------------------------------------ ground
g = plane("Ground", (160, 160), loc=(0, 40, 0), mat=ground_mat())

# ------------------------------------------------------------------ buildings (ruined, lit windows)
def building(name, x, y, w, d, h, seed, lit=0.07, tone=(0.06, 0.065, 0.075), cuts=3):
    mt = facade_mat(name + "M", lit=lit, seed=float(seed), tone=tone)
    b = box(name, (w, d, h), loc=(x, y, h / 2), mat=mt)
    r = rng(seed)
    for i in range(cuts):
        cw, cd, ch = r.uniform(w * .25, w * .65), r.uniform(d * 1.2, d * 1.4), r.uniform(h * .15, h * .5)
        cx = x + r.choice([-1, 1]) * r.uniform(0, w / 2)
        cz = h - r.uniform(0, ch * 0.5)
        cut = box(name + "cut%d" % i, (cw, cd, ch), loc=(cx, y, cz),
                  rot=(0, r.uniform(-.5, .5), r.uniform(-.2, .2)))
        md = b.modifiers.new("cut%d" % i, "BOOLEAN")
        md.operation = "DIFFERENCE"; md.object = cut; md.solver = "EXACT"
        cut.hide_render = True; cut.display_type = "WIRE"
    return b

# left side
building("BL1", -23, 8, 14, 22, 24, 3, lit=0.05)
building("BL2", -24, 32, 16, 26, 38, 5, lit=0.06, cuts=4)
building("BL3", -27, 60, 20, 30, 30, 8, lit=0.08)
# right side
building("BR1", 22, 6, 14, 24, 19, 13, lit=0.05)
building("BR2", 25, 34, 18, 30, 46, 17, lit=0.07, cuts=4)
building("BR3", 28, 66, 22, 30, 34, 21, lit=0.1)
# far backdrop
for i, (x, h, w) in enumerate([(-9, 52, 11), (2, 66, 13), (14, 44, 12), (-18, 40, 10), (24, 38, 9)]):
    building("BF%d" % i, x, 112 + (i % 2) * 8, w, 14, h, 30 + i, lit=0.12, tone=(0.05, 0.06, 0.08))

# broken floor plates hanging out of the facades
for (x, y, z, w_, rz, rx) in [(-15.6, 12, 14, 7, 0.0, 0.22), (-15.2, 24, 20, 6, 0.1, -0.18), (15.0, 10, 11, 6, 0.0, -0.25),
                               (14.8, 28, 22, 8, -0.1, 0.2), (-14.6, 40, 26, 7, 0.0, 0.3)]:
    box("plate", (w_, 6.0, 0.55), loc=(x, y, z), rot=(rx * 0.3, rx, rz), mat=concrete_dark, bevel=0.04)
    for k in range(5):
        cyl("rbp", r=0.03, depth=R.uniform(1.0, 2.4), loc=(x + R.uniform(-w_ / 2, w_ / 2), y + R.uniform(-2.5, 2.5), z - 0.4),
            rot=(R.uniform(-.5, .5), R.uniform(-.5, .5), 0), mat=rebar, verts=8)

# ------------------------------------------------------------------ collapsed overpass (silhouette frame)
def pillar(name, x, y, w, h, tilt=0.0):
    p = box(name, (w, w, h), loc=(x, y, h / 2), rot=(0, tilt, 0), mat=concrete_dark, bevel=0.06)
    # rebar sticking out at top
    for k in range(7):
        rx, ry = x + R.uniform(-w * .4, w * .4), y + R.uniform(-w * .4, w * .4)
        L = R.uniform(1.2, 3.0)
        cyl("rb%s%d" % (name, k), r=0.04, depth=L, loc=(rx, ry, h + L * .4),
            rot=(R.uniform(-.35, .35), R.uniform(-.35, .35), 0), mat=rebar, verts=8)
    return p

pillar("P1", -11.0, 27, 3.4, 16.0)
pillar("P2", 12.5, 27, 3.4, 14.0, tilt=0.03)
# slab remnants
box("SlabA", (17.0, 11.0, 1.9), loc=(-15.0, 27, 16.1), rot=(0, -0.05, 0), mat=concrete_dark, bevel=0.05)
box("SlabB", (10.0, 11.0, 1.9), loc=(9.0, 27, 13.9), rot=(0, 0.16, 0.0), mat=concrete_dark, bevel=0.05)
box("SlabFall", (11.0, 7.0, 1.2), loc=(-2.5, 21.0, 1.0), rot=(0.05, -0.16, 0.22), mat=concrete_dark, bevel=0.05)
# broken edge teeth
for k in range(6):
    box("tooth%d" % k, (R.uniform(.7, 1.6), 11, R.uniform(.6, 1.3)),
        loc=(3.4 + k * 1.1 + R.uniform(-.2, .2), 27, 13.9 - 0.2 * k + R.uniform(-.3, .3)),
        rot=(0, R.uniform(-.3, .3), 0), mat=concrete_dark)

# ------------------------------------------------------------------ plaza dressing
# big tilted slab foreground-left with a lamp pool on it
box("SlabL", (4.5, 3.2, 0.5), loc=(-4.6, 9.5, 0.7), rot=(0.04, -0.28, 0.35), mat=concrete, bevel=0.03)
box("SlabR", (3.8, 2.6, 0.45), loc=(5.6, 14.5, 0.55), rot=(-0.05, 0.3, -0.5), mat=concrete, bevel=0.03)
# jersey barriers
def jersey(x, y, rz):
    pts = [(-0.30, 0), (0.30, 0), (0.30, 0.1), (0.14, 0.55), (0.10, 0.8), (-0.10, 0.8), (-0.14, 0.55), (-0.30, 0.1)]
    o = extrude_poly("jersey", pts, 3.0, mat=concrete, loc=(x, y, 0))
    o.rotation_euler = (Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")).to_euler()
    return o

for k, (x, y, rz) in enumerate([(-2.8, 5.0, 0.15), (-2.9, 8.2, 0.05), (-2.6, 11.6, -0.1), (-7.2, 6.2, 0.3),
                                (8.6, 9.4, 1.4), (-5.5, 19.0, 0.9), (4.0, 20.0, -0.3)]):
    jersey(x, y, rz)

# rubble piles
def rubble(cx, cy, n, spread, size):
    for i in range(n):
        s_ = R.uniform(size * 0.25, size)
        x = cx + R.gauss(0, spread); y = cy + R.gauss(0, spread * 0.8)
        b = box("rub", (s_ * R.uniform(.6, 1.4), s_ * R.uniform(.6, 1.4), s_ * R.uniform(.4, 1.0)),
                loc=(x, y, s_ * 0.3), rot=(R.uniform(-.7, .7), R.uniform(-.7, .7), R.uniform(0, 6.28)),
                mat=R.choice([concrete, concrete_dark]), bevel=s_ * 0.06)

rubble(-7.0, 14, 70, 2.6, 0.7)
rubble(7.8, 22, 60, 2.8, 0.8)
rubble(0.5, 28, 80, 3.5, 0.7)
rubble(-2.0, 3.0, 25, 1.4, 0.3)
rubble(5.0, 4.0, 18, 1.2, 0.25)
rubble(-10, 40, 60, 3.0, 0.9)
rubble(11, 44, 50, 3.0, 0.9)

# broken column foreground right (strong silhouette)
col = box("ColR", (1.4, 1.4, 6.5), loc=(11.2, 9.0, 3.0), rot=(0.0, 0.14, 0.05), mat=concrete_dark, bevel=0.05)
for k in range(8):
    cyl("rbc%d" % k, r=0.03, depth=R.uniform(.8, 1.8), loc=(11.2 + R.uniform(-.5, .5), 9.0 + R.uniform(-.5, .5), 6.4 + R.uniform(0, .6)),
        rot=(R.uniform(-.3, .3), R.uniform(-.3, .3), 0), mat=rebar, verts=8)

# ------------------------------------------------------------------ lamps
def lamp(x, y, h=8.0, arm=1.6, side=1, on=True):
    cyl("pole", r=0.12, depth=h, loc=(x, y, h / 2), mat=metal_lamp, verts=12)
    cyl("arm", r=0.07, depth=arm, loc=(x - side * arm / 2, y, h), rot=(0, math.radians(90), 0), mat=metal_lamp, verts=10)
    hx = x - side * arm
    box("head", (0.7, 0.35, 0.16), loc=(hx, y, h - 0.05), mat=metal_lamp, bevel=0.03)
    if on:
        box("glow", (0.6, 0.28, 0.04), loc=(hx, y, h - 0.15), mat=lamp_glow)
        light("SPOT", (hx, y, h - 0.3), color=SODIUM, power=LAMP_K * 5200, size=0.3, target=(hx, y, 0), spot=118,
              blend=0.6, volume=1.0, name="Lamp")
        light("POINT", (hx, y, h - 0.6), color=SODIUM, power=LAMP_K * 260, size=0.4, volume=1.0, name="LampFog",
              shadow=False)

for i, y in enumerate([-8, 4, 14, 26, 42, 58, 76]):
    lamp(-8.5 - (i % 2) * 0.5, y, h=8.5 + (i % 3) * 0.5, side=-1)   # arm points to +x, wait: head at x - side*arm
for i, y in enumerate([-3, 9, 20, 34, 50, 68, 90]):
    lamp(8.8 + (i % 2) * 0.5, y, h=8.5 + (i % 3) * 0.5, side=1)
# far glow lamps (just sources, small)
for y in (110, 125, 140):
    for x in (-14, 0, 12):
        sphere("farlamp", r=0.5, loc=(x + R.uniform(-3, 3), y, 6), mat=lamp_glow)
        light("POINT", (x, y, 6), color=SODIUM, power=7000, size=1.0, volume=1.0, shadow=False)

# backlight behind overpass to carve the silhouette: big warm area light low, plus cool rim
light("AREA", (0, 62, 14), color=(1.0, 0.55, 0.22), power=(3.2e3 if not FLASH else 1.5e3), size=(22, 8),
      target=(0, 0, 6), volume=1.0, name="Backglow")
light("SPOT", (-30, 5, 24), color=(0.35, 0.55, 1.0), power=(26000 if not FLASH else 9000), size=1.0,
      target=(0, 14, 2), spot=70, blend=0.7, volume=0.6, name="CoolRim")
light("SPOT", (32, 0, 22), color=(0.3, 0.5, 1.0), power=(20000 if not FLASH else 7000), size=1.0,
      target=(0, 18, 1), spot=60, blend=0.7, volume=0.6, name="CoolRim2")

# fire barrel glow near right mid-ground for variety
cyl("barrel", r=0.32, depth=0.9, loc=(3.2, 17.0, 0.45), mat=principled("Barrel", (0.12, 0.05, 0.03), rough=0.6, metal=0.8))
sphere("embers", r=0.27, loc=(3.2, 17.0, 0.86), mat=emission("Embers", (1.0, 0.35, 0.08), 9.0), scale=(1, 1, 0.35))
light("POINT", (3.2, 17.0, 1.2), color=(1.0, 0.4, 0.12), power=900, size=0.3, volume=1.0, name="Fire")

# ------------------------------------------------------------------ rain
def rain_mesh(count, seed, xr, yr, zr, length=1.0, width=0.014, tilt=0.12):
    r = rng(seed)
    bm = bmesh.new()
    for i in range(count):
        x = r.uniform(*xr); y = r.uniform(*yr); z = r.uniform(*zr)
        L = length * r.uniform(0.6, 1.3)
        d = Vector((tilt * r.uniform(0.7, 1.2), 0.0, -1.0)).normalized()
        # quad facing camera (normal roughly along -Y)
        side = Vector((1, 0, 0)) * width * 0.5
        p0 = Vector((x, y, z)); p1 = p0 + d * L
        vs = [bm.verts.new(p0 - side), bm.verts.new(p0 + side), bm.verts.new(p1 + side), bm.verts.new(p1 - side)]
        bm.faces.new(vs)
    me = bpy.data.meshes.new("rain")
    bm.to_mesh(me); bm.free()
    return me

rain_m = principled("Rain", (0.6, 0.7, 0.9), rough=0.4, emit=(0.5, 0.65, 1.0), emit_strength=0.4, alpha=0.20)
H = 26.0
rme = rain_mesh(5200, 99, (-16, 16), (5, 46), (-1, H - 1), length=0.8, width=0.010)
rain_pivot = empty("RainPivot", (0, 0, 0))
rainA = bpy.data.objects.new("RainA", rme); bpy.context.scene.collection.objects.link(rainA); rainA.data.materials.append(rain_m)
rainB = bpy.data.objects.new("RainB", rme); bpy.context.scene.collection.objects.link(rainB); rainB.data.materials.append(rain_m)
rainA.location = (0, 0, 0); rainB.location = (0, 0, H)
for rr in (rainA, rainB):
    rr.parent = rain_pivot
for rr in (rainA, rainB):
    rr.visible_shadow = False

# rain splash rings on ground puddles
ring_m = principled("Ring", (0.7, 0.8, 1.0), rough=0.1, emit=(0.6, 0.7, 1.0), emit_strength=0.15)
for i in range(120):
    x = R.uniform(-9, 9); y = R.uniform(1.5, 26)
    rr_ = R.uniform(0.05, 0.22)
    continue  # ripple rings removed (looked odd close to camera); loop kept so random draws stay the same

# ------------------------------------------------------------------ camera + rifle
cam_start = Vector((-0.4, -14.0, 1.68))
cam = camera(cam_start, (0.5, 40, 5.2), lens=21, dof_focus=None)
cam.data.sensor_width = 36

rg = bpy.data.objects.new("RifleGroup", None); bpy.context.scene.collection.objects.link(rg)
rg.parent = cam
rg.location = (0.185, -0.195, -0.50)
rg.rotation_euler = (math.radians(-90 + 1.0), math.radians(0), math.radians(4.0))  # barrel -> camera forward
rg.scale = (0.82, 0.82, 0.82)

def rbox(name, size, loc, mat, rot=(0, 0, 0), bevel=0.003):
    o = box(name, size, loc=loc, rot=rot, mat=mat, bevel=bevel, bevel_seg=2)
    o.parent = rg
    return o

def rcyl(name, r, depth, loc, rot, mat, verts=24):
    o = cyl(name, r=r, depth=depth, loc=loc, rot=rot, mat=mat, verts=verts)
    o.parent = rg
    return o

X90 = math.radians(90)
# receiver
rbox("lower", (0.044, 0.25, 0.062), (0, 0.04, 0.0), gun_metal, bevel=0.004)
rbox("upper", (0.046, 0.33, 0.058), (0, 0.10, 0.058), gun_metal, bevel=0.004)
rbox("ejport", (0.004, 0.07, 0.025), (-0.024, 0.07, 0.062), gun_dark, bevel=0.0015)
rbox("chandle", (0.012, 0.03, 0.016), (-0.033, 0.14, 0.065), gun_dark, bevel=0.003)
rbox("rail", (0.022, 0.62, 0.010), (0, 0.18, 0.092), gun_metal, bevel=0.0015)
for k in range(24):
    rbox("railtick", (0.020, 0.005, 0.0045), (0, -0.10 + k * 0.0265, 0.0975), gun_dark, bevel=0.0007)
# handguard
rbox("hg", (0.060, 0.30, 0.056), (0, 0.46, 0.04), gun_poly, bevel=0.006)
for k in range(7):
    rbox("slot", (0.002, 0.026, 0.020), (-0.0306, 0.34 + k * 0.038, 0.04), gun_dark, bevel=0.0008)
    rbox("slotR", (0.002, 0.026, 0.020), (0.0306, 0.34 + k * 0.038, 0.04), gun_dark, bevel=0.0008)
rbox("hgtop", (0.024, 0.30, 0.010), (0, 0.46, 0.072), gun_metal, bevel=0.0015)
# barrel + muzzle
rcyl("barrel", 0.0105, 0.32, (0, 0.76, 0.044), (-X90, 0, 0), gun_metal)
rcyl("shroud", 0.0165, 0.06, (0, 0.65, 0.044), (-X90, 0, 0), gun_metal)
rcyl("muzzle", 0.0175, 0.075, (0, 0.945, 0.044), (-X90, 0, 0), gun_dark)
for k in range(3):
    rcyl("ring", 0.0185, 0.006, (0, 0.92 + k * 0.022, 0.044), (-X90, 0, 0), gun_metal)
# sights
rbox("fs_base", (0.014, 0.03, 0.03), (0, 0.68, 0.076), gun_metal)
rbox("fs_post", (0.003, 0.003, 0.030), (0, 0.68, 0.105), gun_metal, bevel=0.0007)
rcyl("dot", 0.0022, 0.002, (0, 0.6815, 0.109), (-X90, 0, 0), tritium, verts=10)
rbox("rs_base", (0.020, 0.02, 0.02), (0, -0.01, 0.105), gun_metal)
rbox("rs_wL", (0.004, 0.02, 0.030), (-0.0105, -0.012, 0.118), gun_metal, bevel=0.001)
rbox("rs_wR", (0.004, 0.02, 0.030), (0.0105, -0.012, 0.118), gun_metal, bevel=0.001)
# magazine
rbox("mag", (0.034, 0.075, 0.17), (0, 0.145, -0.115), gun_poly, rot=(math.radians(-14), 0, 0), bevel=0.004)
rbox("magrib", (0.036, 0.006, 0.14), (0, 0.118, -0.12), gun_dark, rot=(math.radians(-14), 0, 0), bevel=0.001)
# grip + trigger guard
rbox("grip", (0.035, 0.045, 0.115), (0, -0.045, -0.085), gun_poly, rot=(math.radians(22), 0, 0), bevel=0.005)
rbox("tg", (0.010, 0.085, 0.006), (0, 0.025, -0.035), gun_metal, bevel=0.001)
rbox("trig", (0.006, 0.006, 0.026), (0, 0.010, -0.030), gun_dark, rot=(math.radians(15), 0, 0), bevel=0.001)
# stock
rbox("stock", (0.042, 0.26, 0.075), (0, -0.215, 0.035), gun_poly, rot=(math.radians(-5), 0, 0), bevel=0.008)
rbox("butt", (0.045, 0.03, 0.12), (0, -0.35, 0.02), gun_dark, rot=(math.radians(-5), 0, 0), bevel=0.006)

# hands and sleeves: limb(p0, p1, radius)
def limb(name, p0, p1, r, mat, verts=20):
    p0 = Vector(p0); p1 = Vector(p1)
    d = p1 - p0
    mid = (p0 + p1) / 2
    o = cyl(name, r=r, depth=d.length, loc=mid, mat=mat, verts=verts)
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    o.parent = rg
    return o

# right hand on grip: palm block and fingers wrapping the front, thumb on near side, forearm back out of frame
rbox("rpalm", (0.052, 0.055, 0.075), (0.002, -0.052, -0.058), glove, rot=(math.radians(22), 0, 0), bevel=0.014)
rbox("rknuck", (0.055, 0.05, 0.03), (0.002, -0.020, -0.012), glove, rot=(0, 0, 0), bevel=0.012)
for k in range(4):
    limb("rf%d" % k, (0.020, -0.012, -0.020 - k * 0.0135), (0.016, 0.030, -0.028 - k * 0.0135), 0.0082, glove, 12)
limb("rthumb", (-0.022, -0.065, -0.040), (-0.020, -0.005, 0.012), 0.0098, glove, 12)
limb("rforearm", (0.004, -0.10, -0.075), (0.08, -0.34, -0.20), 0.030, sleeve)
limb("rglovewrist", (0.004, -0.10, -0.075), (0.040, -0.20, -0.130), 0.0345, glove)
# left hand cradling the handguard from below, thumb on the near side
rbox("lpalm", (0.060, 0.090, 0.040), (-0.004, 0.42, -0.012), glove, bevel=0.016)
for k in range(4):
    limb("lf%d" % k, (0.0, 0.385 + k * 0.021, -0.018), (0.040, 0.390 + k * 0.021, 0.030), 0.0085, glove, 12)
limb("lthumb", (-0.012, 0.38, -0.008), (-0.032, 0.48, 0.035), 0.0105, glove, 12)
limb("lforearm", (-0.016, 0.34, -0.020), (-0.14, -0.10, -0.20), 0.030, sleeve)
limb("lglovewrist", (-0.016, 0.34, -0.020), (-0.050, 0.23, -0.060), 0.0345, glove)

# fill so the weapon reads: soft sodium bounce and cool kick from above
light("AREA", (0.14, -0.15, 0.0), color=(1.0, 0.62, 0.3), power=(5 if not FLASH else 3), size=0.4,
      target=(0.17, -0.55, -0.15), name="WeaponFill", volume=0.0, spec=1.0).parent = cam
light("AREA", (0.35, 0.25, -0.25), color=(0.5, 0.65, 1.0), power=(14 if not FLASH else 8), size=0.4,
      target=(0.17, -0.55, -0.20), name="WeaponRim", volume=0.0).parent = cam

# muzzle flash
if FLASH:
    hot_m = emission("FlashHot", (1.0, 0.93, 0.7), 260.0)
    orange_m = emission("FlashOrange", (1.0, 0.5, 0.12), 70.0)
    halo_m = principled("FlashHalo", (1.0, 0.5, 0.15), rough=1.0, emit=(1.0, 0.45, 0.1), emit_strength=22.0, alpha=0.28)
    mp0 = Vector((0, 0.985, 0.044))
    for k in range(7):
        ang = k * (math.tau / 7) + R.uniform(-.25, .25)
        L = R.uniform(0.09, 0.2)
        o = cyl("spike", r=0.010, r2=0.0, depth=L, verts=8, mat=orange_m,
                loc=(mp0.x + math.cos(ang) * L / 2, mp0.y + 0.02, mp0.z + math.sin(ang) * L / 2))
        o.rotation_euler = Vector((math.cos(ang), 0.15, math.sin(ang))).to_track_quat("Z", "Y").to_euler()
        o.parent = rg
    o = cyl("fwd", r=0.020, r2=0.0, depth=0.42, verts=14, mat=orange_m, loc=(0, mp0.y + 0.21, mp0.z))
    o.rotation_euler = (-X90, 0, 0); o.parent = rg
    o = sphere("core", r=0.02, loc=(0, mp0.y + 0.02, mp0.z), mat=hot_m, scale=(1, 1.6, 1)); o.parent = rg
    o = sphere("halo", r=0.06, loc=(0, mp0.y + 0.03, mp0.z), mat=halo_m, scale=(1, 1.3, 1)); o.parent = rg
    fl = light("POINT", (0, 1.04, 0.05), color=(1.0, 0.72, 0.4), power=2400, size=0.06, volume=0.12, name="MuzzleFlash")
    fl.parent = rg
    fl2 = light("SPOT", (0, 1.0, 0.05), color=(1.0, 0.75, 0.42), power=38000, size=0.05, spot=95, blend=0.9,
                volume=0.10, name="FlashSpot")
    fl2.parent = rg
    fl2.rotation_euler = (X90, 0, 0)
    rg.location = (0.185, -0.195, -0.47)
    rg.rotation_euler = (math.radians(-90 + 3.2), 0, math.radians(4.0))

# ------------------------------------------------------------------ animation (clip)
if MODE == "clip":
    s.frame_start, s.frame_end = 1, 96
    N = 96
    for f in range(1, N + 1):
        tt = (f - 1) / (N - 1)
        e = tt * tt * (3 - 2 * tt) * 0.35 + tt * 0.65          # gentle ease at the ends
        cam.location = (-0.4 + 0.5 * e + 0.05 * math.sin(tt * 9.4), -14.0 + 17.0 * e, 1.68 + 0.03 * math.sin(tt * 31.4))
        cam.keyframe_insert("location", frame=f)
        rain_pivot.location = (cam.location.x, cam.location.y - 2.0, -H * tt)
        rain_pivot.keyframe_insert("location", frame=f)
    s.frame_set(1)
    os.makedirs(OUT, exist_ok=True)
    s.render.filepath = os.path.join(OUT, "f_")
    t0 = time.time()
    if PREVIEW:
        s.frame_end = 2
    bpy.ops.render.render(animation=True)
    print("RENDER_TIME %.1f" % (time.time() - t0))
else:
    # rain pivot stays centred on the camera
    rain_pivot.location = (cam.location.x, cam.location.y - 2.0, 0)
    render(OUT)
