"""Shared helpers for the sample-board scenes. Blender 5.2 EEVEE, background mode.
Only primitives, modifiers, procedural materials and lights. No external assets."""
import bpy, bmesh, math, random, sys, os, time
from mathutils import Vector, Euler, Matrix

OUT_ROOT = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(OUT_ROOT, "work")
os.makedirs(WORK, exist_ok=True)


def args():
    a = sys.argv
    return a[a.index("--") + 1:] if "--" in a else []


# ---------------------------------------------------------------- scene setup
def reset(w=1280, h=720, samples=48, view="AgX", look=None, exposure=0.0, gamma=1.0, rt=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_depth = "8"
    ev = s.eevee
    ev.taa_render_samples = samples
    ev.use_raytracing = rt
    ev.use_shadows = True
    ev.shadow_ray_count = 2
    for sz in ("2048", "1024", "512"):
        try:
            ev.shadow_pool_size = sz
            break
        except Exception:
            pass
    ev.shadow_step_count = 6
    try:
        ev.ray_tracing_options.screen_trace_quality = 0.6
        ev.ray_tracing_options.trace_max_roughness = 0.6
        ev.fast_gi_method = "GLOBAL_ILLUMINATION"
    except Exception as e:
        print("rt opts", e)
    ev.volumetric_tile_size = "2"
    ev.volumetric_samples = 96
    ev.use_volumetric_shadows = True
    ev.volumetric_shadow_samples = 24
    s.view_settings.view_transform = view
    if look:
        try:
            s.view_settings.look = look
        except Exception as e:
            print("look failed", look, e)
    s.view_settings.exposure = exposure
    s.view_settings.gamma = gamma
    s.world = bpy.data.worlds.new("W")
    s.world.use_nodes = True
    return s


def world_color(color=(0.01, 0.01, 0.015), strength=1.0):
    w = bpy.context.scene.world
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (*color, 1)
    bg.inputs[1].default_value = strength


def world_sky_gradient(top, horizon, bottom=None, strength=1.0, sun_glow=None, coord="Object"):
    """Vertical gradient world, optional extra glow band near horizon."""
    w = bpy.context.scene.world
    nt = w.node_tree
    nt.nodes.clear()
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mp = nt.nodes.new("ShaderNodeMapRange")
    # use view direction: Generated for world = direction in world space
    nt.links.new(tc.outputs[coord], sep.inputs[0])
    mp.inputs[1].default_value = -0.3
    mp.inputs[2].default_value = 0.9
    nt.links.new(sep.outputs["Z"], mp.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*(bottom or horizon), 1)
    e1 = ramp.color_ramp.elements.new(0.35)
    e1.color = (*horizon, 1)
    ramp.color_ramp.elements[-1].position = 1.0
    ramp.color_ramp.elements[-1].color = (*top, 1)
    nt.links.new(mp.outputs[0], ramp.inputs[0])
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs[1].default_value = strength
    nt.links.new(ramp.outputs[0], bg.inputs[0])
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs[0], out.inputs[0])


def world_volume(density=0.01, anisotropy=0.4, color=(1, 1, 1)):
    w = bpy.context.scene.world
    nt = w.node_tree
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputWorld"][0]
    vs = nt.nodes.new("ShaderNodeVolumeScatter")
    vs.inputs["Density"].default_value = density
    vs.inputs["Anisotropy"].default_value = anisotropy
    vs.inputs["Color"].default_value = (*color, 1)
    nt.links.new(vs.outputs[0], out.inputs["Volume"])


def render(path, quiet=True):
    s = bpy.context.scene
    s.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    dt = time.time() - t
    print("RENDER_TIME %.1f" % dt)
    return dt


# ---------------------------------------------------------------- nodes / materials
def _mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.bl_idname not in ("ShaderNodeOutputMaterial",):
            nt.nodes.remove(n)
    return m, nt


def principled(name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, emit=None, emit_strength=0.0,
               coat=0.0, coat_rough=0.05, spec=0.5, alpha=1.0, trans=0.0, ior=1.45, aniso=0.0):
    m, nt = _mat(name)
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Alpha"].default_value = alpha
    p.inputs["IOR"].default_value = ior
    for k, v in (("Coat Weight", coat), ("Coat Roughness", coat_rough),
                 ("Transmission Weight", trans), ("Specular IOR Level", spec)):
        if k in p.inputs:
            p.inputs[k].default_value = v
    if emit is not None:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = emit_strength
    nt.links.new(p.outputs[0], out.inputs[0])
    if alpha < 1.0 and hasattr(m, "surface_render_method"):
        m.surface_render_method = "BLENDED"
    return m


def emission(name, color, strength):
    m, nt = _mat(name)
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*color, 1)
    e.inputs[1].default_value = strength
    nt.links.new(e.outputs[0], out.inputs[0])
    return m


def node(nt, kind, **kw):
    n = nt.nodes.new(kind)
    for k, v in kw.items():
        if k == "inputs":
            for ik, iv in v.items():
                if isinstance(ik, str) and ik not in n.inputs and hasattr(n, ik.lower()):
                    setattr(n, ik.lower(), iv)
                else:
                    n.inputs[ik].default_value = iv
        else:
            setattr(n, k, v)
    return n


def link(nt, a, b):
    nt.links.new(a, b)


def ramp(nt, stops):
    r = nt.nodes.new("ShaderNodeValToRGB")
    els = r.color_ramp.elements
    while len(els) > 2:
        els.remove(els[-1])
    els[0].position, els[0].color = stops[0][0], (*stops[0][1], 1) if len(stops[0][1]) == 3 else stops[0][1]
    els[1].position, els[1].color = stops[-1][0], (*stops[-1][1], 1) if len(stops[-1][1]) == 3 else stops[-1][1]
    for pos, col in stops[1:-1]:
        e = els.new(pos)
        e.color = (*col, 1)
    return r


def proc_surface(name, base_a, base_b, rough_lo=0.35, rough_hi=0.8, scale=6.0, detail=8.0, bump=0.15,
                 metal=0.0, coord="OBJECT", color_contrast=0.5, extra_scale=40.0, emit=None, emit_strength=0.0):
    """Generic noisy painted/worn surface: two-tone noise mix, noise bump, noise-driven roughness."""
    m, nt = _mat(name)
    out = [n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"][0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    co = tc.outputs[coord.capitalize() if coord != "OBJECT" else "Object"]
    n1 = node(nt, "ShaderNodeTexNoise", inputs={"Scale": scale, "Detail": detail, "Roughness": 0.6})
    n2 = node(nt, "ShaderNodeTexNoise", inputs={"Scale": extra_scale, "Detail": 4.0, "Roughness": 0.7})
    link(nt, co, n1.inputs["Vector"])
    link(nt, co, n2.inputs["Vector"])
    cr = ramp(nt, [(0.5 - color_contrast * 0.5, base_a), (0.5 + color_contrast * 0.5, base_b)])
    link(nt, n1.outputs["Fac"], cr.inputs["Fac"])
    rr = ramp(nt, [(0.3, (rough_lo,) * 3), (0.7, (rough_hi,) * 3)])
    link(nt, n2.outputs["Fac"], rr.inputs["Fac"])
    bp = node(nt, "ShaderNodeBump", inputs={"Strength": bump, "Distance": 0.02})
    link(nt, n2.outputs["Fac"], bp.inputs["Height"])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    link(nt, cr.outputs[0], p.inputs["Base Color"])
    link(nt, rr.outputs[0], p.inputs["Roughness"])
    link(nt, bp.outputs[0], p.inputs["Normal"])
    p.inputs["Metallic"].default_value = metal
    if emit is not None:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = emit_strength
    link(nt, p.outputs[0], out.inputs[0])
    return m


# ---------------------------------------------------------------- geometry
def _link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def assign(obj, mat):
    if obj.type == "MESH" or obj.type == "CURVE":
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    return obj


def mesh_obj(name, bm_or_mesh, mat=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    if isinstance(bm_or_mesh, bmesh.types.BMesh):
        me = bpy.data.meshes.new(name)
        bm_or_mesh.to_mesh(me)
        bm_or_mesh.free()
    else:
        me = bm_or_mesh
    ob = bpy.data.objects.new(name, me)
    _link(ob)
    ob.location, ob.rotation_euler, ob.scale = loc, rot, scale
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if mat:
        assign(ob, mat)
    return ob


def box(name, size=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.0, bevel_seg=2, flat=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    ob = mesh_obj(name, bm, mat, loc, rot, smooth=not flat)
    if bevel > 0:
        add_bevel(ob, bevel, bevel_seg)
    return ob


def add_bevel(ob, width, seg=2):
    md = ob.modifiers.new("bev", "BEVEL")
    md.width = width
    md.segments = seg
    md.limit_method = "ANGLE"
    md.angle_limit = math.radians(35)
    for p in ob.data.polygons:
        p.use_smooth = True
    wn = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    wn.keep_sharp = True
    wn.mode = "FACE_AREA"
    return ob


def cyl(name, r=0.5, depth=1.0, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, verts=32, r2=None, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts,
                          radius1=r, radius2=(r if r2 is None else r2), depth=depth)
    ob = mesh_obj(name, bm, mat, loc, rot)
    if bevel > 0:
        add_bevel(ob, bevel, 2)
    return ob


def sphere(name, r=0.5, loc=(0, 0, 0), mat=None, seg=32, rings=16, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    return mesh_obj(name, bm, mat, loc, scale=scale)


def plane(name, size=(1, 1), loc=(0, 0, 0), rot=(0, 0, 0), mat=None, subdiv=0):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=max(1, subdiv + 1), y_segments=max(1, subdiv + 1), size=0.5)
    for v in bm.verts:
        v.co.x *= size[0] * 2
        v.co.y *= size[1] * 2
    return mesh_obj(name, bm, mat, loc, rot, smooth=False)


def torus(name, major=1.0, minor=0.1, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, mseg=48, nseg=12):
    bm = bmesh.new()
    verts_ring = []
    for i in range(mseg):
        a = 2 * math.pi * i / mseg
        ring = []
        for j in range(nseg):
            b = 2 * math.pi * j / nseg
            x = (major + minor * math.cos(b)) * math.cos(a)
            y = (major + minor * math.cos(b)) * math.sin(a)
            z = minor * math.sin(b)
            ring.append(bm.verts.new((x, y, z)))
        verts_ring.append(ring)
    for i in range(mseg):
        for j in range(nseg):
            a = verts_ring[i][j]; b = verts_ring[i][(j + 1) % nseg]
            c = verts_ring[(i + 1) % mseg][(j + 1) % nseg]; d = verts_ring[(i + 1) % mseg][j]
            bm.faces.new((a, b, c, d))
    return mesh_obj(name, bm, mat, loc, rot)


def extrude_poly(name, pts, depth, mat=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Prism from a 2D polygon (x,y) extruded along z by depth (centered)."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, -depth / 2)) for x, y in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    vv = [e for e in r["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=vv, vec=(0, 0, depth))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, mat, loc, rot, smooth=False)


def empty(name, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    _link(o)
    o.location = loc
    return o


def look_at(obj, target, roll=0.0):
    d = Vector(target) - obj.location
    q = d.to_track_quat("-Z", "Y")
    obj.rotation_euler = q.to_euler()
    if roll:
        obj.rotation_euler.rotate_axis("Z", roll)


def camera(loc, target, lens=35, sensor=36, dof_focus=None, fstop=None, roll=0.0, clip_end=500):
    cd = bpy.data.cameras.new("Cam")
    cd.lens = lens
    cd.sensor_width = sensor
    cd.clip_end = clip_end
    co = bpy.data.objects.new("Cam", cd)
    _link(co)
    co.location = loc
    look_at(co, target, roll)
    bpy.context.scene.camera = co
    if dof_focus is not None and fstop:
        cd.dof.use_dof = True
        if isinstance(dof_focus, (tuple, list)):
            cd.dof.focus_distance = (Vector(dof_focus) - Vector(loc)).length
        else:
            cd.dof.focus_distance = dof_focus
        cd.dof.aperture_fstop = fstop
    return co


# ---------------------------------------------------------------- lights
def light(kind, loc, color=(1, 1, 1), power=1000, size=1.0, rot=None, target=None, spot=None, blend=0.3,
          volume=1.0, name="L", spec=1.0, shadow=True):
    ld = bpy.data.lights.new(name, kind)
    ld.color = color
    if kind == "SUN":
        ld.energy = power
        ld.angle = math.radians(size)
    else:
        ld.energy = power
        if kind == "AREA":
            ld.shape = "RECTANGLE"
            ld.size = size if not isinstance(size, (tuple, list)) else size[0]
            ld.size_y = size if not isinstance(size, (tuple, list)) else size[1]
        else:
            ld.shadow_soft_size = size
    if kind == "SPOT":
        ld.spot_size = math.radians(spot or 60)
        ld.spot_blend = blend
    if hasattr(ld, "volume_factor"):
        ld.volume_factor = volume
    if hasattr(ld, "specular_factor"):
        ld.specular_factor = spec
    ld.use_shadow = shadow
    lo = bpy.data.objects.new(name, ld)
    _link(lo)
    lo.location = loc
    if target is not None:
        look_at(lo, target)
    if rot is not None:
        lo.rotation_euler = rot
    return lo


def volume_box(loc, size, density=0.02, aniso=0.3, noise_scale=0.0, color=(1, 1, 1), emission=None, emis_strength=0.0):
    ob = box("VolBox", size, loc)
    m = bpy.data.materials.new("Vol")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.bl_idname != "ShaderNodeOutputMaterial":
            nt.nodes.remove(n)
    out = nt.nodes["Material Output"]
    vs = nt.nodes.new("ShaderNodeVolumeScatter")
    vs.inputs["Color"].default_value = (*color, 1)
    vs.inputs["Anisotropy"].default_value = aniso
    if noise_scale:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        nz = node(nt, "ShaderNodeTexNoise", inputs={"Scale": noise_scale, "Detail": 3.0, "Roughness": 0.6})
        link(nt, tc.outputs["Object"], nz.inputs["Vector"])
        mr = node(nt, "ShaderNodeMapRange", inputs={"From Min": 0.25, "From Max": 0.75, "To Min": 0.0, "To Max": density * 2})
        link(nt, nz.outputs["Fac"], mr.inputs["Value"])
        link(nt, mr.outputs[0], vs.inputs["Density"])
    else:
        vs.inputs["Density"].default_value = density
    if emission is not None:
        add = nt.nodes.new("ShaderNodeAddShader")
        em = nt.nodes.new("ShaderNodeVolumePrincipled") if False else nt.nodes.new("ShaderNodeEmission")
        em.inputs[0].default_value = (*emission, 1)
        em.inputs[1].default_value = emis_strength
        link(nt, vs.outputs[0], add.inputs[0])
        link(nt, em.outputs[0], add.inputs[1])
        link(nt, add.outputs[0], out.inputs["Volume"])
    else:
        link(nt, vs.outputs[0], out.inputs["Volume"])
    ob.data.materials.append(m)
    ob.display_type = "BOUNDS"
    return ob


# ---------------------------------------------------------------- misc
def rng(seed):
    return random.Random(seed)


def parent_keep(child, parent):
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def smooth_shade(ob, angle=40):
    for p in ob.data.polygons:
        p.use_smooth = True
