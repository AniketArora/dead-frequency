"""Colt (Holt/warden rework) held props for Dead Frequency: riot shield + pulse carbine.

Original low-poly military-horror props, built from beveled primitives in the
same style as scripts/make_relay.py. Replaces the Quaternius rig's ten stacked
hand weapons (Axe/Guitar/Knife/Pistol/Rifle/Shotgun/SMG/Spear/bats) for Holt:
the shield straps to the LEFT forearm, the carbine sits in the RIGHT hand.

Shield: Blender front = -Y (glTF +Z), centred at origin, 0.54 x 0.80 m.
Carbine: muzzle +X (Blender), grip at origin, ~1.45 m long incl. stock.

Run: blender --background --python scripts/make_colt_props.py
Writes public/models/colt_shield.glb and colt_carbine.glb, plus a preview
render at concepts/colt/colt-props-blender.png.
"""

import math
import os

import bpy
from mathutils import Vector

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(ROOT, "public", "models")
PREVIEW = os.path.join(ROOT, "concepts", "colt", "colt-props-blender.png")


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


GUNMETAL = mat("Gunmetal", (0.16, 0.18, 0.20), rough=0.45, metal=0.65)
STEEL_LT = mat("SteelLight", (0.38, 0.41, 0.43), rough=0.38, metal=0.7)
DARKSTEEL = mat("DarkSteel", (0.09, 0.095, 0.10), rough=0.5, metal=0.6)
RUBBER = mat("RubberBlack", (0.04, 0.04, 0.045), rough=0.92)
BRASS = mat("WornBrass", (0.72, 0.53, 0.18), rough=0.32, metal=0.8)
OLIVE = mat("OlivePolymer", (0.30, 0.34, 0.19), rough=0.62, metal=0.25)
OLIVE_DK = mat("OliveDark", (0.19, 0.22, 0.13), rough=0.66, metal=0.3)
CYAN = mat("PulseCyan", (0.10, 0.85, 0.90), rough=0.25, emit=3.2)
CYAN_GLASS = mat("CyanGlass", (0.08, 0.55, 0.60), rough=0.15, metal=0.1, emit=1.1)
HAZARD = mat("HazardOrange", (0.90, 0.42, 0.08), rough=0.5, metal=0.15, emit=0.5)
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


def cone(material, loc, r1, r2, depth, rot=(0, 0, 0), verts=18):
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


def strut(material, p1, p2, thick=0.02):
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


# ---------------------------------------------------------------- shield
def build_shield():
    p = []
    p.append(cube(GUNMETAL, (0, 0, 0), (0.54, 0.055, 0.80), bevel=0.02))                 # main plate
    p.append(cube(STEEL_LT, (0, -0.034, 0), (0.44, 0.02, 0.68), bevel=0.012))             # front inset panel
    for sx in (-1, 1):                                                                    # side rim bars
        p.append(cube(DARKSTEEL, (0.248 * sx, -0.042, 0), (0.045, 0.022, 0.74), bevel=0.006))
    for sz in (-1, 1):                                                                    # top/bottom rim bars
        p.append(cube(DARKSTEEL, (0, -0.042, 0.362 * sz), (0.50, 0.022, 0.05), bevel=0.006))
    p.append(cube(DARKSTEEL, (0, -0.05, 0.245), (0.27, 0.016, 0.095), bevel=0.006))       # viewport frame
    p.append(cube(CYAN_GLASS, (0, -0.058, 0.245), (0.22, 0.008, 0.062), bevel=0.003))     # viewport glass
    p.append(cone(GUNMETAL, (0, -0.055, -0.07), 0.175, 0.035, 0.07, rot=(90, 0, 0)))     # dish cone
    p.append(torus(CYAN, (0, -0.088, -0.07), 0.168, 0.013, rot=(90, 0, 0)))               # dish rim
    p.append(torus(CYAN, (0, -0.09, -0.07), 0.095, 0.010, rot=(90, 0, 0)))                # inner ring
    p.append(cyl(DARKSTEEL, (0, -0.078, -0.07), 0.036, 0.05, rot=(90, 0, 0)))             # hub
    p.append(ball(CYAN, (0, -0.108, -0.07), 0.029, scale=(1, 0.55, 1)))                   # hub lamp
    for deg in (45, 135, 225, 315):                                                       # emblem spokes
        a = math.radians(deg)
        p1 = (math.cos(a) * 0.16, -0.086, -0.07 + math.sin(a) * 0.16)
        p2 = (math.cos(a) * 0.04, -0.086, -0.07 + math.sin(a) * 0.04)
        p.append(strut(DARKSTEEL, p1, p2, 0.016))
    p.append(cube(DARKSTEEL, (0.15, -0.05, 0.03), (0.17, 0.006, 0.018), rot=(0, 35, 0), bevel=0.002))   # cracks
    p.append(cube(DARKSTEEL, (-0.16, -0.05, -0.19), (0.14, 0.006, 0.016), rot=(0, -50, 0), bevel=0.002))
    p.append(cube(DARKSTEEL, (0.06, -0.05, -0.27), (0.11, 0.006, 0.014), rot=(0, 72, 0), bevel=0.002))
    for sx in (-1, 1):                                                                    # rivets
        for z in (-0.30, -0.10, 0.10, 0.30):
            p.append(cyl(BRASS, (0.212 * sx, -0.052, z), 0.014, 0.02, rot=(90, 0, 0), verts=10))
    p.append(cube(STEEL_LT, (0, -0.015, -0.435), (0.40, 0.09, 0.08), rot=(16, 0, 0), bevel=0.01))       # bottom guard
    p.append(cube(CYAN, (0, -0.056, -0.362), (0.30, 0.008, 0.024), bevel=0.002))          # ID stripe
    p.append(cyl(DARKSTEEL, (0.20, 0, 0.455), 0.012, 0.15, rot=(0, -12, 0), verts=10))    # antenna stub
    p.append(ball(CYAN, (0.216, 0, 0.53), 0.02))                                        # antenna tip
    # back (+Y): forearm pad, straps, grip handle
    p.append(cube(RUBBER, (0, 0.06, -0.05), (0.30, 0.07, 0.34), bevel=0.02))
    p.append(cube(OLIVE_DK, (0, 0.10, -0.05), (0.24, 0.03, 0.28), bevel=0.012))
    for z in (0.13, -0.23):
        p.append(cube(RUBBER, (0, 0.065, z), (0.46, 0.028, 0.07), bevel=0.008))
    p.append(cube(BRASS, (0.17, 0.09, 0.13), (0.07, 0.02, 0.05), bevel=0.004))
    p.append(cube(BRASS, (-0.17, 0.09, -0.23), (0.07, 0.02, 0.05), bevel=0.004))
    p.append(cyl(DARKSTEEL, (-0.19, 0.10, -0.05), 0.022, 0.26, verts=12))                 # grip handle
    for z in (0.05, -0.15):
        p.append(cube(STEEL_LT, (-0.19, 0.06, z), (0.05, 0.08, 0.045), bevel=0.006))
    return p


# ---------------------------------------------------------------- carbine
def build_carbine():
    p = []
    p.append(cube(DARKSTEEL, (0.05, 0, 0.06), (0.54, 0.085, 0.135), bevel=0.015))          # receiver
    p.append(cube(STEEL_LT, (0.08, 0, 0.135), (0.44, 0.05, 0.03), bevel=0.006))            # top rail
    for x in (-0.10, 0.14, 0.24, 0.32):                                                   # rail notches (cell sits at 0.02)
        p.append(cube(GUNMETAL, (x, 0, 0.158), (0.035, 0.056, 0.02), bevel=0.003))
    for sy in (-1, 1):                                                                    # olive side plates
        p.append(cube(OLIVE, (-0.05, 0.049 * sy, 0.055), (0.28, 0.012, 0.085), bevel=0.005))
    p.append(cyl(STEEL_LT, (0.50, 0, 0.075), 0.024, 0.38, rot=(0, 90, 0), verts=14))       # barrel
    p.append(cyl(GUNMETAL, (0.38, 0, 0.075), 0.043, 0.22, rot=(0, 90, 0), verts=14))       # shroud
    p.append(cube(RUBBER, (0.32, 0, 0.122), (0.035, 0.05, 0.02), bevel=0.003))             # shroud vents
    for sy in (-1, 1):
        p.append(cube(RUBBER, (0.38, 0.044 * sy, 0.075), (0.05, 0.012, 0.03), bevel=0.003))
    p.append(cyl(STEEL_LT, (0.695, 0, 0.075), 0.033, 0.085, rot=(0, 90, 0), verts=14))     # muzzle brake
    p.append(torus(BRASS, (0.73, 0, 0.075), 0.030, 0.009, rot=(0, 90, 0)))                # muzzle ring
    p.append(cyl(RUBBER, (0.738, 0, 0.075), 0.015, 0.02, rot=(0, 90, 0), verts=12))        # bore
    p.append(cube(DARKSTEEL, (0.42, 0, 0.16), (0.018, 0.018, 0.07), bevel=0.003))          # front sight post
    p.append(ball(CYAN, (0.42, 0, 0.20), 0.013))                                          # fiber-optic tip
    p.append(torus(DARKSTEEL, (-0.17, 0, 0.17), 0.028, 0.007, rot=(0, 90, 0)))            # rear sight ring
    p.append(cube(DARKSTEEL, (-0.17, 0, 0.135), (0.016, 0.016, 0.04), bevel=0.003))
    p.append(cyl(STEEL_LT, (0.25, 0, 0.20), 0.011, 0.17, rot=(0, -18, 0), verts=10))       # dish stem
    p.append(cone(BRASS, (0.295, 0, 0.275), 0.088, 0.016, 0.055, rot=(0, -52, 0)))         # dish antenna
    p.append(torus(CYAN, (0.322, 0, 0.29), 0.082, 0.008, rot=(0, -52, 0)))                # dish rim
    p.append(cyl(RUBBER, (-0.20, 0.035, 0.28), 0.008, 0.30, rot=(0, 16, 0), verts=8))      # whip antenna
    p.append(ball(CYAN, (-0.245, 0.035, 0.425), 0.018))                                   # whip tip
    p.append(cube(CYAN, (0.02, 0, 0.152), (0.15, 0.052, 0.032), bevel=0.008))              # top power cell
    p.append(cube(CYAN, (0.03, -0.052, 0.06), (0.19, 0.01, 0.068), bevel=0.003))           # side cell panel
    for x in (-0.035, 0.095):                                                             # cell dividers
        p.append(cube(DARKSTEEL, (x, -0.054, 0.06), (0.014, 0.012, 0.072), bevel=0.002))
    for x in (-0.10, 0.145):                                                              # cell caps
        p.append(cyl(BRASS, (x, -0.052, 0.06), 0.017, 0.02, rot=(90, 0, 0), verts=10))
    p.append(cube(DARKSTEEL, (0.10, 0, -0.015), (0.12, 0.075, 0.08), bevel=0.01))          # mag well
    p.append(cube(OLIVE_DK, (0.145, 0, -0.105), (0.09, 0.06, 0.20), rot=(0, -16, 0), bevel=0.01))  # magazine
    p.append(cube(RUBBER, (0.178, 0, -0.20), (0.11, 0.075, 0.032), rot=(0, -16, 0), bevel=0.006))
    p.append(cube(HAZARD, (0.168, -0.041, -0.185), (0.09, 0.006, 0.018), rot=(0, -16, 0), bevel=0.002))
    p.append(cube(RUBBER, (-0.13, 0, -0.095), (0.07, 0.056, 0.165), rot=(0, 20, 0), bevel=0.012))  # grip
    for dz in (-0.045, -0.09, -0.135):                                                    # grip grooves
        p.append(cube(DARKSTEEL, (-0.13 - dz * 0.34, 0, dz), (0.078, 0.062, 0.014), rot=(0, 20, 0), bevel=0.002))
    p.append(torus(DARKSTEEL, (-0.015, 0, -0.05), 0.05, 0.009, rot=(90, 0, 0), scale=(1.35, 1, 0.85)))  # trigger guard
    p.append(cube(DARKSTEEL, (-0.035, 0, -0.045), (0.016, 0.02, 0.055), rot=(0, 14, 0), bevel=0.003))   # trigger
    p.append(cube(GUNMETAL, (-0.27, 0, 0.05), (0.10, 0.062, 0.11), bevel=0.01))            # stock mount
    p.append(cube(OLIVE, (-0.41, 0, 0.028), (0.23, 0.056, 0.135), rot=(0, 10, 0), bevel=0.014))  # stock
    p.append(cube(RUBBER, (-0.535, 0, 0.008), (0.036, 0.068, 0.175), rot=(0, 10, 0), bevel=0.01))  # butt pad
    p.append(cube(RUBBER, (-0.39, 0, 0.112), (0.17, 0.06, 0.036), rot=(0, 10, 0), bevel=0.008))    # cheek riser
    p.append(cube(RUBBER, (0.34, 0, -0.06), (0.056, 0.05, 0.125), rot=(0, -24, 0), bevel=0.01))   # foregrip
    for sy in (-1, 1):                                                                    # sling rings
        p.append(torus(BRASS, (-0.30, 0.048 * sy, 0.015), 0.022, 0.006, rot=(90, 0, 0)))
    for x in (-0.18, 0.24):                                                               # receiver pins
        p.append(cyl(BRASS, (x, 0, 0.06), 0.013, 0.10, rot=(90, 0, 0), verts=10))
    p.append(cube(RUBBER, (0.17, -0.054, 0.095), (0.12, 0.008, 0.034), bevel=0.002))       # ejection port
    p.append(cube(STEEL_LT, (-0.04, 0.052, 0.085), (0.045, 0.02, 0.016), rot=(0, 0, 0), bevel=0.003))  # selector
    return p


def export_prop(name, parts):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    if parts:
        bpy.context.view_layer.objects.active = parts[0]
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True)
    print("wrote", path, len(parts), "parts")


def clear_objects():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def render_preview():
    clear_objects()
    shield = translate(build_shield(), (-0.95, 0, 0.55))
    carbine = translate(build_carbine(), (0.55, 0, 0.42))
    bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 0, -0.02))
    ground = bpy.context.object
    ground.data.materials.append(GROUND_M)
    bpy.ops.object.light_add(type="SUN", location=(3, -4, 6))
    sun = bpy.context.object
    sun.data.energy = 4.6
    sun.rotation_euler = (math.radians(42), math.radians(8), math.radians(128))
    bpy.ops.object.light_add(type="POINT", location=(2.2, -2.4, 1.4))
    pt = bpy.context.object
    pt.data.energy = 60
    pt.data.color = (0.2, 0.9, 0.95)
    bpy.ops.object.light_add(type="POINT", location=(-2.4, -1.6, 0.9))
    pt2 = bpy.context.object
    pt2.data.energy = 25
    pt2.data.color = (1.0, 0.72, 0.42)
    bpy.ops.object.camera_add(location=(0.05, -4.0, 1.05))
    cam = bpy.context.object
    cam.rotation_euler = (math.radians(80), 0, 0)
    cam.data.lens = 46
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
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1000
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print("rendered", PREVIEW)


def main():
    export_prop("colt_shield", build_shield())
    clear_objects()
    export_prop("colt_carbine", build_carbine())
    render_preview()


main()
