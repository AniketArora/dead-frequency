"""Original low-poly military emergency field radio beacon for Dead Frequency.

Chunky olive radio stack on a squat stand, hazard bands, emissive cyan
screen/indicators, dials, cables, whip antenna and a reddish-orange beacon
dome. Front faces Blender -Y (glTF +Z after export). Static single mesh,
joined by material slot, normalised to 2.6 m tall, base at z=0 (glTF y=0),
centred on x/y. Run: blender --background --python scripts/make_relay.py
"""

import math
import os

import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "models")
OUT = os.path.normpath(os.path.join(OUT, "relay.glb"))
TARGET_H = 2.6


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


bpy.ops.wm.read_factory_settings(use_empty=True)

OLIVE = mat("OliveSteel", (0.34, 0.38, 0.21), rough=0.55, metal=0.45)
OLIVE_D = mat("OliveDark", (0.19, 0.22, 0.13), rough=0.62, metal=0.4)
STEEL = mat("DarkSteel", (0.14, 0.15, 0.16), rough=0.42, metal=0.75)
RUBBER = mat("RubberBlack", (0.045, 0.045, 0.045), rough=0.92, metal=0.0)
HAZARD = mat("HazardOrange", (0.96, 0.43, 0.04), rough=0.5, metal=0.15)
CYAN = mat("CyanEmissive", (0.08, 0.82, 0.95), rough=0.25, metal=0.0, emit=3.0)
BEACON = mat("BeaconEmissive", (1.0, 0.24, 0.04), rough=0.3, metal=0.0, emit=4.5)
LABEL = mat("PaleLabel", (0.86, 0.83, 0.71), rough=0.8, metal=0.0)

PARTS = []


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
    PARTS.append(obj)
    return obj


def cube(material, loc, dims, rot=(0, 0, 0), bevel=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.scale = dims
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    if bevel is None:
        bevel = min(0.016, min(dims) * 0.32)
    return finish(obj, material, bevel_w=bevel)


def cyl(material, loc, radius, depth, rot=(0, 0, 0), verts=16, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=radius, depth=depth, location=loc)
    obj = bpy.context.object
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    return finish(obj, material, smooth=smooth)


def cone(material, loc, r1, r2, depth, rot=(0, 0, 0), verts=12):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc)
    obj = bpy.context.object
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    return finish(obj, material, smooth=True)


def ball(material, loc, radius, scale=(1, 1, 1), segs=16):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segs, ring_count=max(8, segs // 2), radius=radius, location=loc)
    obj = bpy.context.object
    obj.scale = scale
    return finish(obj, material, smooth=True)


def torus(material, loc, major, minor, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=20,
        minor_segments=8, location=loc)
    obj = bpy.context.object
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    return finish(obj, material, smooth=True)


def strut(material, p1, p2, thick=0.07, depth=None):
    a, b = Vector(p1), Vector(p2)
    d = b - a
    bpy.ops.mesh.primitive_cube_add(size=1, location=(a + b) / 2)
    obj = bpy.context.object
    obj.scale = (thick, depth or thick, d.length)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = d.normalized().to_track_quat("Z", "Y")
    return finish(obj, material, bevel_w=min(0.012, thick * 0.25))


def tube(material, points, radius=0.022, cyclic=False):
    curve = bpy.data.curves.new("cable", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for bp, p in zip(spline.bezier_points, points):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    spline.use_cyclic_u = cyclic
    obj = bpy.data.objects.new("cable", curve)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.data.materials.append(material)
    for p in obj.data.polygons:
        p.use_smooth = True
    PARTS.append(obj)
    return obj


# ---------------------------------------------------------------- stand
for sx in (-1, 1):
    for sy in (-1, 1):
        cube(RUBBER, (0.58 * sx, 0.33 * sy, 0.04), (0.24, 0.24, 0.08))
        cyl(STEEL, (0.58 * sx, 0.33 * sy, 0.10), 0.045, 0.06, verts=10)
cube(OLIVE_D, (0, 0, 0.13), (1.40, 0.90, 0.11))                      # base plate
cube(HAZARD, (0, -0.455, 0.13), (1.30, 0.02, 0.07), bevel=0.004)     # front edge band
for sx in (-1, 1):
    for sy in (-1, 1):
        strut(STEEL, (0.54 * sx, 0.29 * sy, 0.16), (0.47 * sx, 0.23 * sy, 0.57), 0.09)
for sy in (-1, 1):  # front/back cross braces
    strut(STEEL, (-0.51, 0.26 * sy, 0.36), (0.51, 0.26 * sy, 0.36), 0.05)
    strut(STEEL, (-0.51, 0.26 * sy, 0.36), (0.49, 0.24 * sy, 0.54), 0.04)
    strut(STEEL, (0.51, 0.26 * sy, 0.36), (-0.49, 0.24 * sy, 0.54), 0.04)
cube(OLIVE_D, (0, 0, 0.32), (0.96, 0.56, 0.30))                      # battery box
cube(RUBBER, (0, -0.29, 0.32), (0.80, 0.02, 0.20), bevel=0.004)
cube(HAZARD, (-0.25, -0.305, 0.32), (0.20, 0.015, 0.12), rot=(0, 38, 0), bevel=0.003)
cube(HAZARD, (0.08, -0.305, 0.32), (0.20, 0.015, 0.12), rot=(0, 38, 0), bevel=0.003)
cube(HAZARD, (0.41, -0.305, 0.32), (0.20, 0.015, 0.12), rot=(0, 38, 0), bevel=0.003)
for sx in (-1, 1):  # side carry handles on battery box
    tube(STEEL, [(0.50 * sx, -0.14, 0.32), (0.60 * sx, -0.14, 0.32),
                 (0.60 * sx, 0.14, 0.32), (0.50 * sx, 0.14, 0.32)], 0.02)

# ---------------------------------------------------------------- cabinet
cube(OLIVE, (0, 0, 0.63), (1.32, 0.80, 0.14))                        # plinth
cube(OLIVE, (0, 0, 1.21), (1.24, 0.72, 1.04))                        # main body
for z in (0.88, 1.56):                                               # wrapping ribs
    cube(STEEL, (0, 0, z), (1.30, 0.78, 0.07))
for sx in (-1, 1):                                                   # corner guards
    for sy in (-1, 1):
        cube(STEEL, (0.605 * sx, 0.345 * sy, 1.21), (0.09, 0.09, 1.04))
        for z in (0.78, 1.21, 1.64):                                 # bolts
            cyl(STEEL, (0.605 * sx, 0.40 * sy, z), 0.022, 0.03,
                rot=(90, 0, 0), verts=6)
cube(OLIVE_D, (0, -0.375, 1.21), (1.08, 0.04, 0.90))                 # front panel
cube(OLIVE_D, (0, 0.375, 1.21), (1.08, 0.04, 0.90))                  # back panel

# hazard bands: front, back and both sides (diagonal orange stripes)
for side, y in (("f", -0.405), ("b", 0.405)):
    cube(RUBBER, (0, y, 0.95), (1.12, 0.025, 0.20), bevel=0.004)
    for i, x in enumerate((-0.44, -0.15, 0.14, 0.43)):
        cube(HAZARD, (x, y - 0.012 * (1 if y < 0 else -1), 0.95),
             (0.24, 0.02, 0.075), rot=(0, 40, 0), bevel=0.003)
for sx in (-1, 1):
    cube(RUBBER, (0.635 * sx, 0, 0.95), (0.025, 0.56, 0.20), bevel=0.004)
    for y in (-0.17, 0.0, 0.17):
        cube(HAZARD, (0.65 * sx, y, 0.95), (0.02, 0.20, 0.075),
             rot=(40, 0, 0), bevel=0.003)

# ---------------------------------------------------------------- front (-Y)
# main cyan screen with bezel and dark scan/waveform bars
cube(STEEL, (-0.27, -0.40, 1.44), (0.58, 0.05, 0.36))
cube(CYAN, (-0.27, -0.43, 1.44), (0.50, 0.02, 0.28), bevel=0.004)
for z, w in ((1.54, 0.36), (1.47, 0.22), (1.40, 0.40), (1.33, 0.28)):
    cube(RUBBER, (-0.27 - (0.50 - w) / 2 + 0.02, -0.445, z), (w, 0.012, 0.022), bevel=0.002)
box_x = -0.27
for i, dx in enumerate((-0.15, -0.05, 0.06, 0.16)):  # waveform steps
    cube(CYAN, (box_x + dx, -0.455, 1.36 + (0.05 if i % 2 else -0.02)),
         (0.07, 0.012, 0.05), bevel=0.002)
# dials on the right of the front panel
def dial(x, z, r):
    cyl(STEEL, (x, -0.41, z), r, 0.07, rot=(90, 0, 0), verts=20)
    torus(HAZARD, (x, -0.45, z), r * 0.82, 0.012, rot=(90, 0, 0))
    cyl(RUBBER, (x, -0.46, z), r * 0.62, 0.02, rot=(90, 0, 0), verts=16)
    cube(LABEL, (x + r * 0.3, -0.475, z + r * 0.25), (0.018, 0.01, r * 0.55),
         rot=(0, 0, 0), bevel=0.002)
    cube(LABEL, (x, -0.475, z + r * 0.95), (0.02, 0.01, 0.02), bevel=0.002)

dial(0.30, 1.50, 0.090)
dial(0.51, 1.50, 0.070)
dial(0.40, 1.26, 0.080)
# speaker grille, lower left
cube(RUBBER, (-0.30, -0.40, 1.14), (0.44, 0.03, 0.30))
for i in range(5):
    cube(STEEL, (-0.30, -0.42, 1.03 + i * 0.055), (0.36, 0.015, 0.022), bevel=0.002)
# indicator row + toggles + labels + big orange button
for i in range(5):
    cyl(CYAN, (-0.47 + i * 0.11, -0.41, 1.22), 0.019, 0.025, rot=(90, 0, 0), verts=10)
for i, x in enumerate((0.24, 0.34, 0.44)):
    cyl(STEEL, (x, -0.415, 1.13), 0.016, 0.04, rot=(90, 0, 0), verts=8)
    strut(STEEL, (x, -0.43, 1.13), (x + (0.03 if i % 2 else -0.03), -0.48, 1.17), 0.014)
cyl(HAZARD, (0.54, -0.42, 1.13), 0.035, 0.05, rot=(90, 0, 0), verts=14)
cube(LABEL, (-0.35, -0.405, 1.66), (0.34, 0.015, 0.07), bevel=0.002)
cube(RUBBER, (-0.35, -0.415, 1.66), (0.26, 0.01, 0.018), bevel=0.001)
cube(LABEL, (0.38, -0.405, 1.67), (0.26, 0.015, 0.06), bevel=0.002)
cube(HAZARD, (0.38, -0.415, 1.67), (0.20, 0.01, 0.016), bevel=0.001)
# panel screws
for sx in (-0.50, 0.50):
    for z in (0.82, 1.62):
        cyl(STEEL, (sx, -0.405, z), 0.016, 0.025, rot=(90, 0, 0), verts=6)

# ---------------------------------------------------------------- back (+Y)
strut(STEEL, (-0.48, 0.41, 0.84), (0.48, 0.41, 1.58), 0.065, depth=0.03)   # X brace
strut(STEEL, (-0.48, 0.41, 1.58), (0.48, 0.41, 0.84), 0.065, depth=0.03)
cube(OLIVE, (0, 0.40, 1.44), (0.62, 0.03, 0.24))                            # vent plate
for i in range(4):
    cube(RUBBER, (0, 0.425, 1.35 + i * 0.06), (0.52, 0.015, 0.028), bevel=0.002)
cube(STEEL, (-0.34, 0.42, 1.08), (0.30, 0.08, 0.24))                       # junction box
cyl(CYAN, (-0.34, 0.47, 1.14), 0.018, 0.025, rot=(90, 0, 0), verts=10)
cube(LABEL, (0.30, 0.405, 1.20), (0.30, 0.015, 0.18), bevel=0.002)         # warning plate
cube(HAZARD, (0.30, 0.415, 1.26), (0.24, 0.01, 0.045), bevel=0.002)
cube(RUBBER, (0.30, 0.415, 1.18), (0.20, 0.01, 0.02), bevel=0.001)
cube(RUBBER, (0.30, 0.415, 1.13), (0.15, 0.01, 0.02), bevel=0.001)

# ---------------------------------------------------------------- sides
for sx in (-1, 1):  # vent slots high on both flanks
    for i in range(4):
        cube(RUBBER, (0.63 * sx, 0, 1.38 + i * 0.07), (0.025, 0.42, 0.032), bevel=0.003)
# hand crank on left flank
cyl(STEEL, (-0.64, -0.10, 1.28), 0.05, 0.08, rot=(0, 90, 0), verts=12)
strut(STEEL, (-0.67, -0.10, 1.28), (-0.67, -0.10, 1.08), 0.032)
cyl(RUBBER, (-0.66, -0.10, 1.06), 0.030, 0.10, rot=(0, 90, 0), verts=10)
# coiled cable + junction on right flank
torus(RUBBER, (0.66, -0.12, 1.22), 0.15, 0.026, rot=(0, 90, 0))
torus(RUBBER, (0.68, -0.12, 1.22), 0.10, 0.024, rot=(0, 90, 0))
cube(STEEL, (0.64, 0.18, 1.22), (0.06, 0.16, 0.20))

# ---------------------------------------------------------------- upper tier + top
cube(OLIVE, (0, 0, 1.78), (1.14, 0.68, 0.10))                        # deck plinth
cube(OLIVE, (0, 0, 1.96), (1.02, 0.58, 0.30))                        # upper box
cube(STEEL, (0, 0, 2.135), (1.10, 0.66, 0.05))                       # top deck plate
cube(OLIVE_D, (0, -0.305, 1.96), (0.86, 0.03, 0.20))                 # upper front panel
cube(CYAN, (-0.22, -0.33, 1.96), (0.34, 0.02, 0.12), bevel=0.003)    # top screen
for z, w in ((2.00, 0.24), (1.94, 0.30), (1.88, 0.18)):
    cube(RUBBER, (-0.29 + (0.34 - w) / 2, -0.345, z), (w, 0.01, 0.016), bevel=0.001)
for i in range(3):                                                   # top tier indicators
    cyl(CYAN, (0.16 + i * 0.11, -0.33, 1.99), 0.016, 0.025, rot=(90, 0, 0), verts=10)
cube(LABEL, (0.27, -0.325, 1.88), (0.22, 0.012, 0.05), bevel=0.002)
for i in range(4):                                                   # top vents (read from above)
    cube(RUBBER, (0.30 + (i % 2) * 0.14, -0.15 + (i // 2) * 0.30, 2.165),
         (0.09, 0.18, 0.015), bevel=0.002)
cube(HAZARD, (0, -0.335, 2.12), (1.10, 0.02, 0.045), bevel=0.003)    # top front hazard edge

# carry handle arch across the deck
tube(STEEL, [(-0.42, 0.10, 2.16), (-0.44, 0.10, 2.30), (-0.20, 0.10, 2.36),
             (0.18, 0.10, 2.36), (0.42, 0.10, 2.30), (0.44, 0.10, 2.16)], 0.024)

# antenna mast (rear-left) crowned with the emissive beacon dome
cyl(STEEL, (-0.40, 0.18, 2.16), 0.075, 0.06, verts=12)               # mast foot
cyl(STEEL, (-0.40, 0.18, 2.28), 0.032, 0.24, verts=12)               # mast
for z in (2.20, 2.27, 2.34):
    torus(STEEL, (-0.40, 0.18, z), 0.040, 0.010)
cyl(OLIVE_D, (-0.40, 0.18, 2.43), 0.065, 0.07, verts=14)             # beacon housing
ball(BEACON, (-0.40, 0.18, 2.52), 0.095, scale=(1, 1, 0.95))         # beacon dome (top ~2.61 pre-normalise)
for a in (0, 120, 240):                                              # beacon cage bars
    rad, t = math.radians(a), 0.135
    x, y = -0.40 + t * math.cos(rad), 0.18 + t * math.sin(rad)
    strut(STEEL, (x, y, 2.40), (x, y, 2.56), 0.016)
torus(STEEL, (-0.40, 0.18, 2.40), 0.135, 0.012)
cone(STEEL, (-0.40, 0.18, 2.615), 0.030, 0.004, 0.05, verts=10)      # beacon tip cap

# slanted whip antenna (front-right of deck), two tapered sections
strut(STEEL, (0.42, -0.20, 2.14), (0.54, -0.24, 2.38), 0.030)
strut(STEEL, (0.54, -0.24, 2.38), (0.64, -0.27, 2.58), 0.016)
ball(STEEL, (0.64, -0.27, 2.59), 0.020)
for p, r in (((0.50, -0.228, 2.32), 0.030), ((0.58, -0.252, 2.48), 0.020)):
    cyl(HAZARD, p, r, 0.035, rot=(8, -24, 0), verts=10)

# cables: deck->mast feeder, side droop, back junction down to battery, deck drape
tube(RUBBER, [(-0.18, 0.22, 2.10), (-0.34, 0.24, 2.14), (-0.40, 0.22, 2.30)], 0.014)
tube(RUBBER, [(0.66, 0.18, 1.30), (0.68, 0.20, 1.05), (0.66, 0.10, 0.82),
              (0.60, 0.05, 0.68)], 0.020)
tube(RUBBER, [(-0.34, 0.46, 1.00), (-0.36, 0.50, 0.75), (-0.30, 0.38, 0.52),
              (-0.20, 0.20, 0.44)], 0.020)
tube(RUBBER, [(0.30, -0.30, 2.12), (0.48, -0.34, 1.95), (0.52, -0.30, 1.80)], 0.016)
tube(RUBBER, [(-0.55, -0.30, 0.20), (-0.30, -0.38, 0.19), (0.05, -0.34, 0.20),
              (0.35, -0.38, 0.19)], 0.016)

# ---------------------------------------------------------------- join + normalise
bpy.ops.object.select_all(action="DESELECT")
for o in PARTS:
    o.select_set(True)
bpy.context.view_layer.objects.active = PARTS[0]
bpy.ops.object.join()
relay = bpy.context.object
relay.name = "RelayBeacon"

# bake world coords into the mesh first so origin is world origin, then a
# uniform scale + offset lands exactly: centred x/y, base z=0, height target
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
corners = [relay.matrix_world @ Vector(c) for c in relay.bound_box]
mins = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
maxs = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
size = maxs - mins
k = TARGET_H / size.z
relay.scale = (k, k, k)
relay.location = Vector((-(mins.x + maxs.x) / 2 * k, -(mins.y + maxs.y) / 2 * k, -mins.z * k))
bpy.context.view_layer.update()
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

bpy.ops.object.select_all(action="DESELECT")
relay.select_set(True)
bpy.context.view_layer.objects.active = relay
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format="GLB", export_yup=True, export_apply=True,
    export_cameras=False, export_lights=False, use_selection=True)

corners = [relay.matrix_world @ Vector(c) for c in relay.bound_box]
mins = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
maxs = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
print(f"RELAY exported: {OUT}")
print(f"RELAY size XYZ: {tuple(round(v, 3) for v in (maxs - mins))} min: {tuple(round(v, 3) for v in mins)}")
print(f"RELAY materials: {[m.name for m in relay.data.materials if m]}")
print(f"RELAY verts: {len(relay.data.vertices)} polys: {len(relay.data.polygons)}")
