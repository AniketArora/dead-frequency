"""Map asset kits for Dead Frequency (Yard reskin + Dust Relay + Fog Cemetery).

Original low-poly props built from beveled primitives (same helpers/style as
make_colt_props.py / make_relay.py). Front faces Blender -Y (glTF +Z).
All kits sit on z=0 (glTF y=0), centred on x/y unless noted.

Yard:    yard_container (6.1m), yard_barricade (6m panel), yard_gatepost
Dune:    dune_sandbag (6m segment), dune_aqueduct (9m arch), dune_cactus,
         dune_barrier (jersey segment)
Fog:     fog_fence (6m segment), fog_gravecluster, fog_cryptdoor,
         fog_deadpine, fog_lantern

Run: blender --background --python scripts/make_map_kits.py
Writes public/models/<kit>.glb + preview concepts/maps/map-kits-blender.png.
"""

import math
import os

import bpy
from mathutils import Vector

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(ROOT, "public", "models")
PREVIEW = os.path.join(ROOT, "concepts", "maps", "map-kits-blender.png")


def srgb(c):
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def mat(name, color, rough=0.6, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    lin = srgb(color)
    bsdf.inputs["Base Color"].default_value = (*lin, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        key = "Emission Color" if "Emission Color" in bsdf.inputs else "Emission"
        bsdf.inputs[key].default_value = (*lin, 1)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


CONCRETE = mat("Concrete", (0.52, 0.52, 0.48), rough=0.9)
CONCRETE_DK = mat("ConcreteDark", (0.32, 0.33, 0.31), rough=0.92)
STEEL = mat("Steel", (0.30, 0.32, 0.34), rough=0.45, metal=0.7)
IRON = mat("IronDark", (0.08, 0.09, 0.10), rough=0.5, metal=0.7)
RUST = mat("Rust", (0.45, 0.22, 0.10), rough=0.62, metal=0.3)
BRASS = mat("WornBrass", (0.72, 0.53, 0.18), rough=0.32, metal=0.8)
CYAN = mat("PulseCyan", (0.10, 0.85, 0.90), rough=0.25, emit=3.0)
AMBER = mat("AmberLamp", (1.0, 0.62, 0.18), rough=0.3, emit=2.6)
HAZARD = mat("HazardOrange", (0.92, 0.45, 0.08), rough=0.55, emit=0.4)
CONT_RED = mat("ContainerRed", (0.52, 0.20, 0.11), rough=0.55, metal=0.35)
CONT_BLUE = mat("ContainerBlue", (0.24, 0.31, 0.37), rough=0.55, metal=0.35)
SANDBAG = mat("SandbagCloth", (0.55, 0.45, 0.28), rough=0.95)
TARP = mat("TarpOlive", (0.28, 0.32, 0.18), rough=0.8)
STONE_SAND = mat("SandStone", (0.62, 0.52, 0.36), rough=0.9)
STONE_GREY = mat("GreyStone", (0.42, 0.46, 0.44), rough=0.88)
STONE_DK = mat("StoneDark", (0.26, 0.30, 0.29), rough=0.9)
DIRT = mat("DirtMound", (0.25, 0.18, 0.12), rough=1.0)
CACTUS = mat("CactusGreen", (0.20, 0.42, 0.18), rough=0.65)
CACTUS_LT = mat("CactusLight", (0.30, 0.52, 0.24), rough=0.65)
WOOD = mat("DarkWood", (0.30, 0.20, 0.12), rough=0.85)
GROUND_M = mat("PreviewGround", (0.10, 0.11, 0.10), rough=0.95)


def finish(obj, material, bevel_w=0.0, smooth=False):
    obj.data.materials.append(material)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel_w:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel_w
        mod.segments = 2
        mod.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def cube(material, loc, dims, rot=(0, 0, 0), bevel=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.scale = dims
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    if bevel is None:
        bevel = min(0.014, min(dims) * 0.3)
    return finish(obj, material, bevel_w=bevel)


def cyl(material, loc, radius, depth, rot=(0, 0, 0), verts=14):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc)
    obj = bpy.context.object
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    return finish(obj, material, smooth=True)


def cone(material, loc, r1, r2, depth, rot=(0, 0, 0), verts=14):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc)
    obj = bpy.context.object
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    return finish(obj, material, smooth=True)


def ball(material, loc, radius, scale=(1, 1, 1), segs=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=max(8, segs // 2), radius=radius, location=loc)
    obj = bpy.context.object
    obj.scale = scale
    return finish(obj, material, smooth=True)


def torus(material, loc, major, minor, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=24,
                                     minor_segments=8, location=loc)
    obj = bpy.context.object
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    obj.scale = scale
    return finish(obj, material, smooth=True)


def strut(material, p1, p2, thick=0.03):
    a, b = Vector(p1), Vector(p2)
    d = b - a
    bpy.ops.mesh.primitive_cube_add(size=1, location=(a + b) / 2)
    obj = bpy.context.object
    obj.scale = (thick, thick, d.length)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = d.normalized().to_track_quat("Z", "Y")
    return finish(obj, material, bevel_w=min(0.008, thick * 0.3))


def translate(parts, off):
    v = Vector(off)
    for o in parts:
        o.location += v
    return parts


def clear_objects():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


# ---------------------------------------------------------------- yard kit
def build_yard_container():
    p = []
    L, Wd, H = 6.1, 2.44, 2.59
    p.append(cube(CONT_RED, (0, 0, H / 2), (L, Wd, H), bevel=0.02))
    for i in range(13):  # corrugation ribs on both long sides
        x = -L / 2 + 0.35 + i * ((L - 0.7) / 12)
        for sy in (-1, 1):
            p.append(cube(CONT_RED, (x, sy * (Wd / 2 + 0.015), H / 2), (0.09, 0.03, H - 0.25), bevel=0.008))
    for sy in (-1, 1):  # top/bottom side rails
        p.append(cube(IRON, (0, sy * (Wd / 2 + 0.02), H - 0.06), (L, 0.05, 0.12), bevel=0.01))
        p.append(cube(IRON, (0, sy * (Wd / 2 + 0.02), 0.10), (L, 0.05, 0.20), bevel=0.01))
    for sx in (-1, 1):  # end doors (+X face) with locking rods
        p.append(cube(CONT_BLUE, (sx * (L / 2 + 0.015), 0, H / 2), (0.03, Wd - 0.12, H - 0.22), bevel=0.008))
        for sy in (-0.62, 0, 0.62):
            if sx > 0:
                p.append(cyl(STEEL, (sx * (L / 2 + 0.05), sy, H / 2), 0.022, H - 0.4, verts=10))
        p.append(cube(HAZARD, (sx * (L / 2 + 0.04), -Wd / 2 + 0.28, H - 0.22), (0.015, 0.42, 0.10), bevel=0.004))
    for sx in (-1, 1):  # corner castings
        for sy in (-1, 1):
            for sz in (0.09, H - 0.09):
                p.append(cube(IRON, (sx * (L / 2 - 0.02), sy * (Wd / 2 - 0.02), sz), (0.16, 0.16, 0.16), bevel=0.01))
    p.append(cube(RUST, (-1.4, -Wd / 2 - 0.02, 0.42), (1.15, 0.015, 0.5), rot=(0, 0, 4), bevel=0.004))  # rust patch front
    p.append(cube(RUST, (1.9, -Wd / 2 - 0.02, 1.15), (0.7, 0.015, 0.34), rot=(0, 0, -3), bevel=0.004))
    p.append(cube(STEEL, (-0.4, -Wd / 2 - 0.06, 1.65), (1.05, 0.02, 0.30), bevel=0.004))  # data plate
    return p


def build_yard_barricade():
    p = []
    Wd, H = 6.0, 2.8
    p.append(cube(CONCRETE, (0, 0, H / 2), (Wd, 0.42, H), bevel=0.025))
    p.append(cube(CONCRETE_DK, (0, -0.02, 0.32), (Wd, 0.46, 0.5), bevel=0.015))  # base band
    for i in range(6):  # panel seams front
        x = -Wd / 2 + 0.55 + i * 1.0
        p.append(cube(CONCRETE_DK, (x, -0.225, H / 2 + 0.15), (0.045, 0.02, H - 0.7), bevel=0.004))
    for i in range(12):  # hazard teeth along top front
        x = -Wd / 2 + 0.3 + i * 0.5
        p.append(cube(HAZARD, (x, -0.225, H - 0.16), (0.26, 0.02, 0.17), rot=(0, 0, 38 if i % 2 else -38), bevel=0.003))
    p.append(cube(STEEL, (0, -0.23, 1.62), (1.15, 0.02, 0.34), bevel=0.005))  # stencil plate
    for sx in (-1.9, 0, 1.9):  # back buttresses + feet
        p.append(cube(CONCRETE_DK, (sx, 0.42, H / 2 - 0.2), (0.34, 0.55, H - 0.4), rot=(14, 0, 0), bevel=0.015))
        p.append(cube(CONCRETE_DK, (sx, 0.62, 0.16), (0.5, 0.85, 0.30), bevel=0.015))
    for sx in (-2.7, 2.7):  # lifting lugs
        p.append(torus(IRON, (sx, 0, H + 0.02), 0.09, 0.022, rot=(0, 0, 0)))
    p.append(cube(CYAN, (0, -0.225, 2.18), (0.55, 0.015, 0.10), bevel=0.003))  # relay ID strip
    return p


def build_yard_gatepost():
    p = []
    p.append(cube(CONCRETE_DK, (0, 0, 0.22), (0.55, 0.55, 0.44), bevel=0.03))
    p.append(cyl(STEEL, (0, 0, 1.15), 0.085, 1.85, verts=12))
    p.append(cube(IRON, (0, 0, 2.18), (0.30, 0.24, 0.16), bevel=0.02))
    p.append(ball(AMBER, (0, -0.16, 2.18), 0.075))  # lamp front
    p.append(cube(HAZARD, (0.06, 0, 1.05), (0.10, 0.20, 0.30), rot=(0, 0, 30), bevel=0.01))  # arm stripe base
    p.append(cyl(IRON, (1.55, 0, 1.02), 0.045, 2.9, rot=(0, 90, 0), verts=12))  # barrier arm +X
    for x in (0.7, 1.5, 2.3):
        p.append(cube(HAZARD, (x, 0, 1.02), (0.20, 0.11, 0.11), bevel=0.01))
    p.append(cube(STEEL, (0, -0.10, 0.62), (0.20, 0.06, 0.26), bevel=0.01))  # control box
    return p


# ---------------------------------------------------------------- dune kit
def build_dune_sandbag():
    p = []
    L = 6.0
    rows = [(0.34, 0.88, 7), (0.78, 0.80, 7), (1.18, 0.70, 6)]
    seed = 0
    for zi, (zc, wd, n) in enumerate(rows):
        off = 0.22 if zi % 2 else -0.1
        for i in range(n):
            x = -L / 2 + 0.45 + i * ((L - 0.8) / max(1, n - 1)) + off
            jitter = ((seed * 37) % 10 - 5) * 0.012
            seed += 1
            p.append(cube(SANDBAG, (x, jitter, zc), (0.78, wd, 0.34), rot=(0, jitter * 120, jitter * 200), bevel=0.11))
    p.append(cube(TARP, (-1.2, 0.05, 1.42), (2.6, 0.76, 0.10), rot=(4, 0, 2), bevel=0.03))  # tarp on top
    p.append(cube(TARP, (2.0, -0.08, 0.55), (0.9, 0.06, 0.7), rot=(10, 0, -5), bevel=0.02))  # loose flap front
    for sx in (-1, 1):
        p.append(cube(WOOD, (sx * (L / 2 - 0.15), 0, 0.5), (0.14, 0.95, 1.0), bevel=0.02))  # end stakes
    return p


def build_dune_aqueduct():
    p = []
    for sx in (-3.2, 3.2):  # piers
        p.append(cube(STONE_SAND, (sx, 0, 1.9), (1.7, 1.8, 3.8), bevel=0.04))
        p.append(cube(STONE_SAND, (sx, 0, 0.22), (2.1, 2.2, 0.44), bevel=0.03))
        p.append(cube(STONE_SAND, (sx, 0, 3.85), (2.0, 2.0, 0.35), bevel=0.03))
        for z in (1.1, 2.2, 3.1):  # pier block seams front/back
            for sy in (-1, 1):
                p.append(cube(STONE_DK, (sx, sy * 0.92, z), (1.72, 0.03, 0.07), bevel=0.005))
    p.append(cube(STONE_SAND, (-1.55, 0, 4.35), (3.4, 1.7, 0.75), bevel=0.04))  # lintel left (broken)
    p.append(cube(STONE_SAND, (2.15, 0, 4.35), (1.9, 1.7, 0.75), rot=(0, 0, -2), bevel=0.04))  # lintel right stub
    p.append(cube(STONE_SAND, (4.6, -1.7, 0.45), (2.0, 1.5, 0.9), rot=(14, 8, 24), bevel=0.05))  # fallen chunk
    p.append(cube(STONE_DK, (0.55, -0.87, 4.35), (0.22, 0.03, 0.72), rot=(0, 0, 12), bevel=0.005))  # crack at break
    p.append(ball(STONE_SAND, (-4.4, 0.9, 0.3), 0.42, scale=(1.3, 1, 0.7)))  # rubble balls
    p.append(ball(STONE_DK, (4.2, 1.4, 0.25), 0.34, scale=(1.2, 1, 0.65)))
    return p


def build_dune_cactus():
    p = []
    p.append(cyl(CACTUS, (0, 0, 1.05), 0.24, 2.1, verts=12))
    p.append(ball(CACTUS, (0, 0, 2.1), 0.24))
    for sx in (-1, 1):  # arms: out then up
        p.append(cyl(CACTUS, (sx * 0.38, 0, 1.25), 0.13, 0.55, rot=(0, 90, 0), verts=10))
        p.append(cyl(CACTUS, (sx * 0.62, 0, 1.5), 0.125, 0.75, verts=10))
        p.append(ball(CACTUS_LT, (sx * 0.62, 0, 1.88), 0.125))
    p.append(ball(CACTUS_LT, (0.55, 0.5, 0.32), 0.30, scale=(1, 1, 0.85)))  # barrel cactus
    for k in range(6):
        a = k * math.pi / 3
        p.append(strut(CACTUS, (0.55 + math.cos(a) * 0.2, 0.5 + math.sin(a) * 0.2, 0.12),
                       (0.55 + math.cos(a) * 0.27, 0.5 + math.sin(a) * 0.27, 0.5), 0.035))
    p.append(ball(HAZARD, (0, 0, 2.38), 0.09))  # flower
    return p


def build_dune_barrier():
    p = []
    L = 6.0
    p.append(cube(CONCRETE, (0, 0, 0.18), (L, 1.05, 0.36), bevel=0.03))   # base
    p.append(cube(CONCRETE, (0, 0, 0.52), (L, 0.62, 0.34), bevel=0.03))   # waist
    p.append(cube(CONCRETE, (0, 0, 0.82), (L, 0.42, 0.28), bevel=0.03))   # top
    p.append(cube(HAZARD, (0, -0.34, 0.52), (L - 0.4, 0.025, 0.14), bevel=0.005))  # front stripe
    for x in (-2.2, -0.7, 0.8, 2.3):
        p.append(cube(RUST, (x, -0.54, 0.22), (0.4, 0.015, 0.3), rot=(0, 0, 6), bevel=0.004))
    for sx in (-1, 1):
        p.append(cyl(IRON, (sx * (L / 2 - 0.12), 0, 0.8), 0.035, 0.25, verts=8))  # top pins
    p.append(cube(CYAN, (0, -0.36, 0.52), (0.5, 0.02, 0.10), bevel=0.003))
    return p


# ---------------------------------------------------------------- fog kit
def build_fog_fence():
    p = []
    L = 6.0
    for i in range(14):
        x = -L / 2 + 0.3 + i * ((L - 0.6) / 13)
        p.append(cyl(IRON, (x, 0, 1.02), 0.028, 1.95, verts=8))
        p.append(cone(IRON, (x, 0, 2.12), 0.045, 0.0, 0.22, verts=8))
    for sx in (-L / 2 + 0.12, 0, L / 2 - 0.12):  # posts
        p.append(cube(IRON, (sx, 0, 1.08), (0.13, 0.13, 2.3), bevel=0.015))
        p.append(ball(IRON, (sx, 0, 2.30), 0.075))
        p.append(cube(STONE_DK, (sx, 0, 0.12), (0.3, 0.3, 0.24), bevel=0.02))
    for z in (0.55, 1.45, 2.02):
        p.append(cube(IRON, (0, 0, z), (L, 0.055, 0.07), bevel=0.008))
    p.append(torus(BRASS, (-L / 2 + 0.12, -0.09, 1.35), 0.085, 0.016, rot=(90, 0, 0)))  # gate ring
    return p


def build_fog_gravecluster():
    p = []
    p.append(ball(DIRT, (0, 0, 0.05), 1.0, scale=(1.75, 1.3, 0.28)))  # mound
    stones = [(-0.95, -0.35, 0.95, -10), (0.05, -0.55, 1.15, 4), (0.95, -0.25, 0.85, 14)]
    for (x, y, hgt, rot) in stones:
        p.append(cube(STONE_GREY, (x, y, hgt / 2 + 0.08), (0.62, 0.14, hgt), rot=(0, 0, rot), bevel=0.03))
        p.append(cyl(STONE_GREY, (x, y, hgt + 0.08), 0.31, 0.14, rot=(0, 0, rot), verts=12))
        p.append(cube(STONE_DK, (x, y - 0.09, hgt * 0.55), (0.34, 0.02, 0.08), rot=(0, 0, rot), bevel=0.004))
    # small cross stone
    p.append(cube(STONE_GREY, (-0.45, 0.55, 0.45), (0.13, 0.11, 0.9), bevel=0.02))
    p.append(cube(STONE_GREY, (-0.45, 0.55, 0.68), (0.52, 0.11, 0.13), bevel=0.02))
    p.append(ball(STONE_DK, (0.85, 0.5, 0.16), 0.3, scale=(1.2, 0.9, 0.6)))
    return p


def build_fog_cryptdoor():
    p = []
    # facade front = -Y
    for sx in (-2.1, 2.1):  # pillars
        p.append(cube(STONE_GREY, (sx, 0, 1.7), (0.85, 0.8, 3.4), bevel=0.03))
        p.append(cube(STONE_DK, (sx, -0.05, 3.55), (1.05, 0.95, 0.3), bevel=0.02))
        p.append(cube(STONE_DK, (sx, -0.05, 0.18), (1.05, 0.95, 0.36), bevel=0.02))
    p.append(cube(STONE_GREY, (0, 0, 3.25), (5.0, 0.8, 0.75), bevel=0.03))  # lintel band
    p.append(cube(STONE_DK, (0, -0.06, 3.72), (5.3, 0.9, 0.22), bevel=0.02))  # crown
    p.append(cube(STONE_DK, (-0.7, 0, 3.95), (0.8, 0.7, 0.28), rot=(6, 0, 9), bevel=0.03))  # broken crown chunk
    for sx in (-0.82, 0.82):  # double doors
        p.append(cube(WOOD, (sx, 0.18, 1.42), (1.55, 0.16, 2.84), bevel=0.015))
        for z in (0.62, 1.42, 2.22):
            p.append(cube(IRON, (sx, 0.08, z), (1.5, 0.05, 0.10), bevel=0.005))
        p.append(torus(BRASS, (sx * 0.32, 0.02, 1.45), 0.11, 0.022, rot=(90, 0, 0)))
    p.append(cube(STONE_GREY, (0, 0.45, 1.7), (3.4, 0.5, 3.4), bevel=0.02))  # dark backing mass
    p.append(cube(STONE_DK, (0, -0.55, 0.14), (4.4, 1.3, 0.28), bevel=0.02))  # steps
    p.append(cube(STONE_DK, (0, -0.95, 0.07), (4.8, 0.8, 0.14), bevel=0.015))
    for sx in (-2.1, 2.1):  # lanterns on pillars
        p.append(cube(IRON, (sx, -0.48, 2.45), (0.20, 0.12, 0.08), bevel=0.01))
        p.append(cube(AMBER, (sx, -0.52, 2.22), (0.16, 0.10, 0.30), bevel=0.01))
        p.append(cone(IRON, (sx, -0.52, 2.47), 0.16, 0.03, 0.14, verts=8))
    p.append(cube(CYAN, (0, -0.42, 3.25), (0.8, 0.02, 0.12), bevel=0.004))  # relay sigil strip
    return p


def build_fog_deadpine():
    p = []
    p.append(cyl(WOOD, (0, 0, 1.4), 0.17, 2.9, rot=(4, -3, 0), verts=10))
    p.append(cyl(WOOD, (0.14, 0.02, 3.3), 0.11, 2.2, rot=(8, -10, 0), verts=10))
    branches = [
        ((0.1, 0, 2.2), (-0.9, 0.25, 2.75)),
        ((0.16, 0.05, 3.0), (1.05, -0.3, 3.35)),
        ((0.2, 0.02, 3.8), (-0.75, -0.35, 4.3)),
        ((0.22, 0.02, 4.2), (0.65, 0.4, 4.75)),
    ]
    for a1, b1 in branches:
        p.append(strut(WOOD, a1, b1, 0.075))
        p.append(strut(WOOD, b1, (b1[0] * 1.35, b1[1] * 1.3, b1[2] + 0.22), 0.04))
    p.append(cyl(WOOD, (0, 0, 0.18), 0.26, 0.36, verts=10))  # root flare
    return p


def build_fog_lantern():
    p = []
    p.append(cyl(IRON, (0, 0, 1.1), 0.055, 2.2, verts=10))
    p.append(cube(STONE_DK, (0, 0, 0.14), (0.42, 0.42, 0.28), bevel=0.02))
    p.append(strut(IRON, (0, 0, 2.12), (0.52, 0, 2.22), 0.05))  # arm +X
    p.append(cyl(IRON, (0.52, 0, 2.08), 0.015, 0.22, verts=8))  # chain
    p.append(cube(AMBER, (0.52, 0, 1.82), (0.24, 0.24, 0.34), bevel=0.015))  # lamp glass
    p.append(cone(IRON, (0.52, 0, 2.06), 0.24, 0.04, 0.16, verts=10))
    p.append(cube(IRON, (0.52, 0, 1.62), (0.26, 0.26, 0.05), bevel=0.008))
    for k in range(4):
        a = k * math.pi / 2
        p.append(cube(IRON, (0.52 + math.cos(a) * 0.13, math.sin(a) * 0.13, 1.82), (0.035, 0.035, 0.36), bevel=0.004))
    return p


KITS = [
    ("yard_container", build_yard_container),
    ("yard_barricade", build_yard_barricade),
    ("yard_gatepost", build_yard_gatepost),
    ("dune_sandbag", build_dune_sandbag),
    ("dune_aqueduct", build_dune_aqueduct),
    ("dune_cactus", build_dune_cactus),
    ("dune_barrier", build_dune_barrier),
    ("fog_fence", build_fog_fence),
    ("fog_gravecluster", build_fog_gravecluster),
    ("fog_cryptdoor", build_fog_cryptdoor),
    ("fog_deadpine", build_fog_deadpine),
    ("fog_lantern", build_fog_lantern),
]


def export_kit(name, parts):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    if parts:
        bpy.context.view_layer.objects.active = parts[0]
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True)
    print("wrote", path, len(parts), "parts")


def render_preview():
    clear_objects()
    layout = [
        # (builder, x, y-depth)
        (build_yard_container, -10.5, 0), (build_yard_barricade, -3.5, 0), (build_yard_gatepost, 3.5, 0),
        (build_dune_sandbag, -10.5, -7), (build_dune_aqueduct, -3.0, -7), (build_dune_cactus, 3.5, -7), (build_dune_barrier, 10.5, -7),
        (build_fog_fence, -11, -14), (build_fog_gravecluster, -4.5, -14), (build_fog_cryptdoor, 2.5, -14),
        (build_fog_deadpine, 9.5, -14), (build_fog_lantern, 13.5, -14),
    ]
    for fn, x, y in layout:
        translate(fn(), (x, y, 0))
    bpy.ops.mesh.primitive_plane_add(size=46, location=(0, -7, -0.02))
    ground = bpy.context.object
    ground.data.materials.append(GROUND_M)
    bpy.ops.object.light_add(type="SUN", location=(6, -8, 12))
    sun = bpy.context.object
    sun.data.energy = 4.2
    sun.rotation_euler = (math.radians(48), math.radians(10), math.radians(135))
    bpy.ops.object.light_add(type="POINT", location=(0, -6, 5))
    pt = bpy.context.object
    pt.data.energy = 120
    pt.data.color = (0.85, 0.95, 1.0)
    bpy.ops.object.camera_add(location=(0, -38, 26))
    cam = bpy.context.object
    cam.rotation_euler = (math.radians(52), 0, 0)
    cam.data.lens = 36
    bpy.context.scene.camera = cam
    world = bpy.data.worlds.new("W")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.012, 0.016, 0.014, 1)
    bpy.context.scene.world = world
    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except Exception:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 2000
    scene.render.resolution_y = 1300
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print("rendered", PREVIEW)


def main():
    for name, fn in KITS:
        export_kit(name, fn())
        clear_objects()
    render_preview()


main()
