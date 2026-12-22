"""Low Tide Beats: dim studio desk, pad controller with glowing pads, waveform screen, purple and teal light.
Usage: blender -b -P low_tide_beats.py -- <out.png> [preview]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _mat

a = args()
OUT = a[0]
PREVIEW = len(a) > 1 and a[1] == "preview"
s = reset(1280, 720, samples=(16 if PREVIEW else 96), view="AgX", exposure=0.15)
if PREVIEW:
    s.render.resolution_x, s.render.resolution_y = 640, 360
world_color((0.006, 0.005, 0.012), 1.0)
R = rng(9)
TEAL = (0.0, 0.85, 0.75)
PURP = (0.55, 0.12, 1.0)
PINK = (1.0, 0.15, 0.55)
s.eevee.use_volume_custom_range = True
s.eevee.volumetric_start = 0.1
s.eevee.volumetric_end = 14.0
volume_box((0, 1.0, 1.3), (8, 6, 3.2), density=0.035, aniso=0.5, color=(0.8, 0.75, 1.0))

DESK_Z = 0.75


def glossy(name, color, rough=0.25, metal=0.0, coat=0.0):
    return principled(name, color, rough=rough, metal=metal, coat=coat, coat_rough=0.1)


# ------------------------------------------------------------------ room
wall_m = principled("Wall", (0.012, 0.011, 0.02), rough=0.9)
box("Floor", (9, 9, 0.1), loc=(0, 1.5, -0.05), mat=principled("FloorM", (0.02, 0.018, 0.026), rough=0.35, coat=0.3))
box("BackWall", (9, 0.1, 4), loc=(0, 2.2, 2.0), mat=wall_m)
box("SideWallL", (0.1, 9, 4), loc=(-3.0, 1.5, 2.0), mat=wall_m)
box("SideWallR", (0.1, 9, 4), loc=(3.2, 1.5, 2.0), mat=wall_m)
# acoustic slat panel behind the desk with LED glow behind
slat_m = principled("Slat", (0.12, 0.07, 0.05), rough=0.5)
glow_p = emission("GlowP", PURP, 7.0)
glow_t = emission("GlowT", TEAL, 6.0)
box("PanelBack", (3.6, 0.04, 1.7), loc=(0.2, 2.06, 1.55), mat=principled("PB", (0.01, 0.01, 0.015), rough=0.8))
for k in range(31):
    x = -1.5 + k * 0.1 + 0.2
    box("slat", (0.055, 0.06, 1.6), loc=(x, 2.0, 1.55), mat=slat_m, bevel=0.008)
box("LEDstripP", (3.4, 0.02, 0.04), loc=(0.2, 2.03, 0.78), mat=glow_p)
box("LEDstripT", (3.4, 0.02, 0.04), loc=(0.2, 2.03, 2.33), mat=glow_t)
box("LEDvert", (0.03, 0.03, 1.6), loc=(-1.62, 2.02, 1.55), mat=glow_p)
box("LEDvertR", (0.03, 0.03, 1.6), loc=(2.02, 2.02, 1.55), mat=glow_t)
# neon ring on the side wall (teal) far left
torus("NeonRing", major=0.55, minor=0.018, loc=(-2.93, 1.7, 1.9), rot=(0, math.pi / 2, 0), mat=emission("NeonRing", (0.1, 0.9, 1.0), 9.0), mseg=64, nseg=8)

# ------------------------------------------------------------------ desk
wood_m, nt = _mat("Wood")
out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
tc = nt.nodes.new("ShaderNodeTexCoord")
mp = node(nt, "ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.2, 28.0, 1.2)
link(nt, tc.outputs["Object"], mp.inputs["Vector"])
n1 = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 3.0, "Detail": 8.0, "Roughness": 0.6}); link(nt, mp.outputs[0], n1.inputs["Vector"])
wc = ramp(nt, [(0.3, (0.025, 0.012, 0.007)), (0.75, (0.07, 0.036, 0.02))]); link(nt, n1.outputs["Fac"], wc.inputs["Fac"])
wp = nt.nodes.new("ShaderNodeBsdfPrincipled"); link(nt, wc.outputs[0], wp.inputs["Base Color"])
wp.inputs["Roughness"].default_value = 0.28; wp.inputs["Coat Weight"].default_value = 0.5; wp.inputs["Coat Roughness"].default_value = 0.1
wb = node(nt, "ShaderNodeBump", inputs={"Strength": 0.08, "Distance": 0.01}); link(nt, n1.outputs["Fac"], wb.inputs["Height"]); link(nt, wb.outputs[0], wp.inputs["Normal"])
link(nt, wp.outputs[0], out.inputs[0])
box("DeskTop", (2.4, 0.85, 0.05), loc=(0.1, 0.1, DESK_Z - 0.025), mat=wood_m, bevel=0.012, bevel_seg=3)
for sx in (-1, 1):
    box("DeskLeg", (0.05, 0.75, 0.74), loc=(0.1 + sx * 1.12, 0.1, 0.37), mat=glossy("LegM", (0.01, 0.01, 0.012), 0.4, 0.8))
box("Under", (2.2, 0.025, 0.02), loc=(0.1, -0.30, DESK_Z - 0.07), mat=emission("UnderGlow", PURP, 1.2))
# desk mat
box("Mat", (1.3, 0.48, 0.006), loc=(0.15, -0.02, DESK_Z + 0.004), mat=principled("MatM", (0.008, 0.008, 0.012), rough=0.7), bevel=0.003)

# ------------------------------------------------------------------ pad controller (hero)
CX, CY = 0.32, -0.09
pc = empty("PadCtl", (CX, CY, DESK_Z + 0.007)); pc.rotation_euler = (0, 0, math.radians(9))
parts = []
ctl_m = glossy("CtlBody", (0.025, 0.026, 0.03), rough=0.32, metal=0.5, coat=0.3)
parts.append(box("body", (0.42, 0.38, 0.042), loc=(0, 0, 0.021), mat=ctl_m, bevel=0.012, bevel_seg=4))
parts.append(box("faceplate", (0.40, 0.36, 0.004), loc=(0, 0, 0.044), mat=glossy("Face", (0.01, 0.01, 0.014), 0.25, 0.8), bevel=0.003))
cols = [TEAL, PURP, PINK, (0.1, 0.5, 1.0)]
for r_ in range(4):
    for c_ in range(4):
        x = -0.115 + c_ * 0.077; y = -0.09 + r_ * 0.077 - 0.02
        lit = R.random() < 0.65
        col = R.choice(cols)
        st = R.uniform(0.7, 1.5) if lit else 0.0
        pm = principled("Pad%d%d" % (r_, c_), (0.012, 0.012, 0.016) if not lit else tuple(c * 0.12 for c in col), rough=0.18,
                        coat=1.0, coat_rough=0.05, emit=col if lit else None, emit_strength=st)
        parts.append(box("pad", (0.066, 0.066, 0.014), loc=(x, y, 0.052), mat=pm, bevel=0.011, bevel_seg=4))
# knobs row and display
for k in range(4):
    parts.append(cyl("knob", r=0.017, depth=0.022, loc=(-0.14 + k * 0.058, 0.152, 0.057), mat=glossy("Knob", (0.03, 0.03, 0.035), 0.3, 0.7), verts=28, bevel=0.002))
    parts.append(box("knobtick", (0.004, 0.012, 0.004), loc=(-0.14 + k * 0.058, 0.158, 0.07), mat=emission("tick", TEAL, 3.0)))
parts.append(box("disp", (0.11, 0.045, 0.004), loc=(0.11, 0.15, 0.047), mat=emission("Disp", PURP, 0.9)))
for k in range(6):
    h = R.uniform(0.006, 0.026)
    parts.append(box("dbar", (0.008, h, 0.004), loc=(0.067 + k * 0.014, 0.133 + h / 2, 0.05), mat=emission("DispBar", (0.7, 1.0, 1.0), 4.0)))
# slider strip on the right edge
parts.append(box("fader", (0.012, 0.15, 0.004), loc=(0.185, 0.02, 0.047), mat=ctl_m))
parts.append(box("faderK", (0.03, 0.016, 0.012), loc=(0.185, 0.0, 0.052), mat=glossy("FK", (0.6, 0.6, 0.65), 0.25, 1.0), bevel=0.003))
for p_ in parts:
    p_.parent = pc
    p_.matrix_parent_inverse = Matrix.Identity(4)

# ------------------------------------------------------------------ monitor with waveform
SC_W, SC_H = 0.62, 0.34
scr_m, nt = _mat("WaveScreen")
out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
tc = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ"); link(nt, tc.outputs["UV"], sep.inputs[0])
# UV: 0..1. x = U, y = V-0.5
xN = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 64.0}); link(nt, sep.outputs["X"], xN.inputs[0])
cell = node(nt, "ShaderNodeMath", operation="FLOOR"); link(nt, xN.outputs[0], cell.inputs[0])
cfr = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, xN.outputs[0], cfr.inputs[0])
barw = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: 0.62}); link(nt, cfr.outputs[0], barw.inputs[0])
# envelope: smooth noise along x, with fast white noise for texture
cm = nt.nodes.new("ShaderNodeCombineXYZ"); link(nt, sep.outputs["X"], cm.inputs["X"]); cm.inputs["Z"].default_value = 3.0
env = node(nt, "ShaderNodeTexNoise", inputs={"Scale": 7.0, "Detail": 3.0, "Roughness": 0.5}); env.noise_dimensions = "2D"
link(nt, cm.outputs[0], env.inputs["Vector"])
cmw = nt.nodes.new("ShaderNodeCombineXYZ"); link(nt, cell.outputs[0], cmw.inputs["X"])
wnz = nt.nodes.new("ShaderNodeTexWhiteNoise"); wnz.noise_dimensions = "2D"; link(nt, cmw.outputs[0], wnz.inputs["Vector"])
e1 = node(nt, "ShaderNodeMapRange", inputs={"From Min": 0.3, "From Max": 0.7, "To Min": 0.12, "To Max": 1.0}); link(nt, env.outputs["Fac"], e1.inputs["Value"])
wmix = node(nt, "ShaderNodeMath", operation="MULTIPLY"); link(nt, wnz.outputs["Value"], wmix.inputs[0]); wmix.inputs[1].default_value = 0.35
wadd = node(nt, "ShaderNodeMath", operation="ADD", inputs={1: 0.65}); link(nt, wmix.outputs[0], wadd.inputs[0])
hgt = node(nt, "ShaderNodeMath", operation="MULTIPLY"); link(nt, e1.outputs[0], hgt.inputs[0]); link(nt, wadd.outputs[0], hgt.inputs[1])
hscale = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 0.4}); link(nt, hgt.outputs[0], hscale.inputs[0])
yc = node(nt, "ShaderNodeMath", operation="SUBTRACT", inputs={1: 0.5}); link(nt, sep.outputs["Y"], yc.inputs[0])
yab = node(nt, "ShaderNodeMath", operation="ABSOLUTE"); link(nt, yc.outputs[0], yab.inputs[0])
inb = node(nt, "ShaderNodeMath", operation="LESS_THAN"); link(nt, yab.outputs[0], inb.inputs[0]); link(nt, hscale.outputs[0], inb.inputs[1])
bars = node(nt, "ShaderNodeMath", operation="MULTIPLY"); link(nt, inb.outputs[0], bars.inputs[0]); link(nt, barw.outputs[0], bars.inputs[1])
# color: teal near center to purple at tips, with a played portion (left of the playhead) brighter
tipf = node(nt, "ShaderNodeMath", operation="DIVIDE"); link(nt, yab.outputs[0], tipf.inputs[0]); tipf.inputs[1].default_value = 0.2
barc = ramp(nt, [(0.0, TEAL), (1.0, PURP)]); link(nt, tipf.outputs[0], barc.inputs["Fac"])
played = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: 0.58}); link(nt, sep.outputs["X"], played.inputs[0])
pl = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 0.55}); link(nt, played.outputs[0], pl.inputs[0])
pld = node(nt, "ShaderNodeMath", operation="ADD", inputs={1: 0.45}); link(nt, pl.outputs[0], pld.inputs[0])
# playhead line
ph = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: 0.0035}); phd = node(nt, "ShaderNodeMath", operation="SUBTRACT", inputs={1: 0.58}); link(nt, sep.outputs["X"], phd.inputs[0])
pha = node(nt, "ShaderNodeMath", operation="ABSOLUTE"); link(nt, phd.outputs[0], pha.inputs[0]); link(nt, pha.outputs[0], ph.inputs[0])
# center axis line
ax = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: 0.0035}); link(nt, yab.outputs[0], ax.inputs[0])
# grid
gx = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 16.0}); link(nt, sep.outputs["X"], gx.inputs[0])
gfx = node(nt, "ShaderNodeMath", operation="FRACT"); link(nt, gx.outputs[0], gfx.inputs[0])
gl = node(nt, "ShaderNodeMath", operation="LESS_THAN", inputs={1: 0.03}); link(nt, gfx.outputs[0], gl.inputs[0])
# compose emission color
em_bar = nt.nodes.new("ShaderNodeEmission"); link(nt, barc.outputs[0], em_bar.inputs[0])
sc_ = node(nt, "ShaderNodeMath", operation="MULTIPLY", inputs={1: 1.5}); link(nt, pld.outputs[0], sc_.inputs[0]); link(nt, sc_.outputs[0], em_bar.inputs[1])
em_bg = nt.nodes.new("ShaderNodeEmission"); em_bg.inputs[0].default_value = (0.06, 0.03, 0.16, 1); em_bg.inputs[1].default_value = 0.8
em_gr = nt.nodes.new("ShaderNodeEmission"); em_gr.inputs[0].default_value = (0.2, 0.3, 0.7, 1); em_gr.inputs[1].default_value = 0.9
em_ph = nt.nodes.new("ShaderNodeEmission"); em_ph.inputs[0].default_value = (1.0, 1.0, 1.0, 1); em_ph.inputs[1].default_value = 2.5
em_ax = nt.nodes.new("ShaderNodeEmission"); em_ax.inputs[0].default_value = (0.4, 0.9, 1.0, 1); em_ax.inputs[1].default_value = 2.0
m1 = nt.nodes.new("ShaderNodeMixShader"); link(nt, gl.outputs[0], m1.inputs[0]); link(nt, em_bg.outputs[0], m1.inputs[1]); link(nt, em_gr.outputs[0], m1.inputs[2])
m2 = nt.nodes.new("ShaderNodeMixShader"); link(nt, ax.outputs[0], m2.inputs[0]); link(nt, m1.outputs[0], m2.inputs[1]); link(nt, em_ax.outputs[0], m2.inputs[2])
m3 = nt.nodes.new("ShaderNodeMixShader"); link(nt, bars.outputs[0], m3.inputs[0]); link(nt, m2.outputs[0], m3.inputs[1]); link(nt, em_bar.outputs[0], m3.inputs[2])
m4 = nt.nodes.new("ShaderNodeMixShader"); link(nt, ph.outputs[0], m4.inputs[0]); link(nt, m3.outputs[0], m4.inputs[1]); link(nt, em_ph.outputs[0], m4.inputs[2])
link(nt, m4.outputs[0], out.inputs[0])

MX, MY, MZ = -0.12, 0.42, DESK_Z + 0.42
mon = empty("Monitor", (MX, MY, MZ)); mon.rotation_euler = (math.radians(-6), 0, math.radians(-4))
mparts = []
mparts.append(box("mbody", (SC_W + 0.04, 0.03, SC_H + 0.04), loc=(0, 0, 0), mat=glossy("MBody", (0.01, 0.01, 0.012), 0.3, 0.7), bevel=0.008, bevel_seg=3))
# screen plane with UVs
bm = bmesh.new()
uvl = bm.loops.layers.uv.new("UVMap")
vs = [bm.verts.new((-SC_W / 2, -0.0165, -SC_H / 2)), bm.verts.new((SC_W / 2, -0.0165, -SC_H / 2)),
      bm.verts.new((SC_W / 2, -0.0165, SC_H / 2)), bm.verts.new((-SC_W / 2, -0.0165, SC_H / 2))]
f = bm.faces.new(vs)
for l, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
    l[uvl].uv = uv
mparts.append(mesh_obj("screen", bm, scr_m, smooth=False))
mparts.append(box("stand", (0.06, 0.05, 0.28), loc=(0, 0.06, -0.28), mat=glossy("MStand", (0.02, 0.02, 0.025), 0.3, 0.9), bevel=0.005))
mparts.append(box("foot", (0.3, 0.2, 0.012), loc=(0, 0.02, -0.42), mat=glossy("MFoot", (0.02, 0.02, 0.025), 0.3, 0.9), bevel=0.004))
for p_ in mparts:
    p_.parent = mon
    p_.matrix_parent_inverse = Matrix.Identity(4)
# small sequencer window under the monitor: LED strip showing 16 steps
for k in range(16):
    lit = R.random() < 0.4 or k == 6
    box("step", (0.026, 0.012, 0.012), loc=(-0.12 + k * 0.0165 * 0 + (k - 7.5) * 0.034 + 0.0, MY - 0.12, DESK_Z + 0.02),
        mat=emission("step%d" % k, PINK if k == 6 else TEAL if lit else (0.05, 0.1, 0.12), 2.2 if lit else 0.3), bevel=0.003)

# ------------------------------------------------------------------ speakers
def speaker(x, y, yaw):
    g = empty("spk", (x, y, DESK_Z)); g.rotation_euler = (0, 0, yaw)
    ps = []
    ps.append(box("cab", (0.26, 0.24, 0.40), loc=(0, 0, 0.20 + 0.03), mat=glossy("SpkBody", (0.014, 0.014, 0.018), 0.5, 0.2), bevel=0.012, bevel_seg=3))
    ps.append(box("bf", (0.28, 0.26, 0.03), loc=(0, 0, 0.015), mat=glossy("SpkBase", (0.01, 0.01, 0.012), 0.3, 0.9)))
    for (zz, rr) in ((0.15, 0.095), (0.34, 0.03)):
        ps.append(cyl("surr", r=rr * 1.15, depth=0.01, loc=(0, -0.121, zz), rot=(math.pi / 2, 0, 0), mat=glossy("Surr", (0.02, 0.02, 0.022), 0.5, 0.4), verts=40))
        ps.append(cyl("cone", r=rr, depth=0.03, r2=rr * 0.35, loc=(0, -0.118, zz), rot=(-math.pi / 2, 0, 0), mat=glossy("Cone", (0.008, 0.008, 0.01), 0.35, 0.3), verts=40))
        ps.append(sphere("dust", r=rr * 0.34, loc=(0, -0.125, zz), mat=glossy("Dust", (0.01, 0.01, 0.012), 0.2, 0.7), seg=20, rings=10, scale=(1, 0.5, 1)))
    ps.append(sphere("led", r=0.006, loc=(0, -0.122, 0.42), mat=emission("LedT", TEAL, 10.0), seg=10, rings=6))
    for p_ in ps:
        p_.parent = g
        p_.matrix_parent_inverse = Matrix.Identity(4)

speaker(-0.78, 0.38, math.radians(-14))
speaker(0.62, 0.40, math.radians(12))

# ------------------------------------------------------------------ MIDI keyboard (left foreground)
kb = empty("Keys", (-0.72, -0.18, DESK_Z + 0.007)); kb.rotation_euler = (0, 0, math.radians(-6))
kp = []
kp.append(box("kbody", (0.52, 0.16, 0.03), loc=(0, 0, 0.015), mat=glossy("KBody", (0.012, 0.012, 0.016), 0.4, 0.4), bevel=0.006, bevel_seg=3))
wk = glossy("WKey", (0.5, 0.5, 0.52), 0.35, 0.0, coat=0.3)
bk = glossy("BKey", (0.008, 0.008, 0.01), 0.3, 0.0)
for k in range(14):
    kp.append(box("wk", (0.0345, 0.12, 0.014), loc=(-0.2275 + k * 0.035, -0.012, 0.037), mat=wk, bevel=0.0025))
for k in range(14):
    if k % 7 in (0, 1, 3, 4, 5):
        kp.append(box("bk", (0.02, 0.07, 0.016), loc=(-0.2275 + k * 0.035 + 0.0175, 0.012, 0.047), mat=bk, bevel=0.002))
for k in range(5):
    kp.append(cyl("kk", r=0.009, depth=0.012, loc=(0.2 - k * 0.0, 0.0 + 0.0, 0.0) if False else (-0.22 + k * 0.03, 0.073, 0.036), mat=glossy("KKnob", (0.03, 0.03, 0.035), 0.3, 0.7), verts=16))
for p_ in kp:
    p_.parent = kb
    p_.matrix_parent_inverse = Matrix.Identity(4)

# headphones on the desk edge, mug, small plant for life
hp_m = glossy("HP", (0.02, 0.02, 0.025), 0.4, 0.5, coat=0.2)
torus("hpband", major=0.085, minor=0.007, loc=(0.85, 0.22, DESK_Z + 0.09), rot=(math.pi / 2, 0, math.radians(20)), mat=hp_m, mseg=40, nseg=8)
for sx in (-1, 1):
    cyl("hpcup", r=0.055, depth=0.04, loc=(0.85 + sx * 0.085 * math.cos(math.radians(20)), 0.22 + sx * 0.085 * math.sin(math.radians(20)), DESK_Z + 0.08),
        rot=(0, math.pi / 2, math.radians(20)), mat=hp_m, verts=28, bevel=0.01)
cyl("mug", r=0.04, depth=0.09, loc=(0.78, -0.18, DESK_Z + 0.045), mat=glossy("Mug", (0.7, 0.7, 0.72), 0.25, 0.0, coat=0.5), verts=28, bevel=0.004)
torus("mughandle", major=0.025, minor=0.006, loc=(0.82, -0.18, DESK_Z + 0.045), rot=(math.pi / 2, 0, 0), mat=glossy("Mug", (0.7, 0.7, 0.72), 0.25), mseg=24, nseg=8)
# plant
cyl("pot", r=0.06, r2=0.045, depth=0.1, loc=(-1.0, 0.48, DESK_Z + 0.05), mat=glossy("Pot", (0.06, 0.05, 0.08), 0.5), verts=24)
for k in range(9):
    ang = k * math.tau / 9
    leaf = sphere("leaf", r=0.07, loc=(-1.0 + 0.07 * math.cos(ang), 0.48 + 0.07 * math.sin(ang), DESK_Z + 0.2 + 0.03 * (k % 3)),
                  mat=glossy("Leaf", (0.02, 0.25, 0.12), 0.4), scale=(0.35, 0.9, 1.5))
    leaf.rotation_euler = (0.4 * math.cos(ang), 0.4 * math.sin(ang), ang)

# ------------------------------------------------------------------ lights
light("AREA", (-1.8, 0.9, 1.8), color=PURP, power=140, size=(1.2, 1.2), target=(0.1, 0.1, 0.9), name="PurpleKey", volume=0.7)
light("AREA", (1.9, 0.7, 1.5), color=TEAL, power=120, size=(1.2, 1.2), target=(0.1, 0.1, 0.9), name="TealKey", volume=0.7)
light("AREA", (0.0, 1.2, 1.8), color=(0.6, 0.4, 1.0), power=50, size=(1.5, 0.3), target=(0.1, 0.0, 0.8), name="Back", volume=0.4)
light("POINT", (CX, CY, DESK_Z + 0.16), color=(0.4, 0.5, 1.0), power=6, size=0.1, name="PadGlow", volume=0.5)
light("POINT", (MX, MY - 0.3, MZ), color=(0.55, 0.45, 1.0), power=12, size=0.1, name="ScreenSpill", volume=0.5)
light("SPOT", (0.7, -0.3, 1.9), color=(1.0, 0.85, 0.7), power=40, size=0.05, target=(0.3, -0.05, 0.78), spot=22, blend=0.8, name="PadSpot", volume=0.6)

# ------------------------------------------------------------------ camera
cam = camera((0.95, -1.12, 1.12), (-0.02, 0.15, 0.9), lens=30, dof_focus=(CX - 0.05, CY, DESK_Z + 0.05), fstop=3.4)
render(OUT)
