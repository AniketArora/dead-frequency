import math
import os

import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "models")
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.7, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = metal
    if emit and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*color, 1)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


def export(name):
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB")


def active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def smooth(obj):
    active(obj)
    bpy.ops.object.shade_smooth()


def bevel(obj, width=0.012, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    active(obj)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def add(op, material, **kw):
    op(**kw)
    obj = bpy.context.object
    obj.data.materials.append(material)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def cube(material, loc, scale, rot=(0, 0, 0), do_bevel=True):
    obj = add(bpy.ops.mesh.primitive_cube_add, material, size=1, location=loc)
    obj.scale = scale
    obj.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if do_bevel:
        bevel(obj, 0.018 if max(scale) > 0.2 else 0.008)
    smooth(obj)
    return obj


def cyl(material, loc, radius, depth, rot=(0, 0, 0), verts=20):
    obj = add(
        bpy.ops.mesh.primitive_cylinder_add,
        material,
        radius=radius,
        depth=depth,
        location=loc,
        vertices=verts,
    )
    obj.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    smooth(obj)
    return obj


def sphere(material, loc, radius, scale=(1, 1, 1), segs=20):
    obj = add(
        bpy.ops.mesh.primitive_uv_sphere_add,
        material,
        radius=radius,
        location=loc,
        segments=segs,
        ring_count=max(10, segs // 2),
    )
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    smooth(obj)
    return obj


def joint(material, loc, radius):
    return sphere(material, loc, radius, segs=16)


def cone(material, loc, radius1, radius2, depth, rot=(0, 0, 0), verts=18):
    obj = add(
        bpy.ops.mesh.primitive_cone_add,
        material,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        location=loc,
        vertices=verts,
    )
    obj.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    smooth(obj)
    return obj


def limb(material, start, end, radius, verts=16):
    sx, sy, sz = start
    ex, ey, ez = end
    dx, dy, dz = ex - sx, ey - sy, ez - sz
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    mid = ((sx + ex) / 2, (sy + ey) / 2, (sz + ez) / 2)
    obj = add(
        bpy.ops.mesh.primitive_cylinder_add,
        material,
        radius=radius,
        depth=max(0.04, length),
        location=mid,
        vertices=verts,
    )
    direction = Vector((dx, dy, dz)).normalized()
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    smooth(obj)
    return obj


def taper(material, start, end, r0, r1, verts=14):
    sx, sy, sz = start
    ex, ey, ez = end
    dx, dy, dz = ex - sx, ey - sy, ez - sz
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    mid = ((sx + ex) / 2, (sy + ey) / 2, (sz + ez) / 2)
    obj = add(
        bpy.ops.mesh.primitive_cone_add,
        material,
        radius1=r0,
        radius2=r1,
        depth=max(0.04, length),
        location=mid,
        vertices=verts,
    )
    direction = Vector((dx, dy, dz)).normalized()
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    smooth(obj)
    return obj


def empty(name, loc=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    return obj


def bind(obj, parent):
    obj.parent = parent
    obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


def soldier():
    reset()
    olive = mat("olive", (0.28, 0.32, 0.16), 0.68)
    cloth = mat("cloth", (0.18, 0.2, 0.11), 0.78)
    vest = mat("vest", (0.3, 0.22, 0.12), 0.5)
    dark = mat("dark", (0.05, 0.05, 0.04), 0.34)
    skin = mat("skin", (0.7, 0.5, 0.36), 0.46)
    brass = mat("brass", (0.78, 0.58, 0.2), 0.26, 0.55)
    metal = mat("metal", (0.1, 0.1, 0.09), 0.22, 0.84)
    lamp = mat("lamp", (1.0, 0.82, 0.32), 0.16, 0, 3.4)
    boot = mat("boot", (0.07, 0.06, 0.04), 0.55)
    strap = mat("strap", (0.32, 0.18, 0.08), 0.58)
    pack = mat("pack", (0.16, 0.17, 0.1), 0.7)
    helm = mat("helm", (0.12, 0.14, 0.08), 0.34)
    pad = mat("pad", (0.12, 0.13, 0.09), 0.5)
    root = empty("root")
    hips = empty("hips", (0, 0, 0.98))
    bind(hips, root)
    torso = empty("torso", (0, 0, 1.24))
    bind(torso, hips)
    head = empty("head", (0, 0.02, 1.58))
    bind(head, torso)
    for side, name in ((1, "legL"), (-1, "legR")):
        leg = empty(name, (0.12 * side, 0.0, 0.96))
        bind(leg, hips)
        bind(cube(boot, (0.12 * side, 0.12, 0.07), (0.14, 0.32, 0.1)), leg)
        bind(cube(dark, (0.12 * side, 0.12, 0.02), (0.15, 0.34, 0.035)), leg)
        bind(taper(cloth, (0.12 * side, 0.02, 0.14), (0.12 * side, 0.03, 0.52), 0.072, 0.08), leg)
        bind(joint(cloth, (0.12 * side, 0.03, 0.52), 0.07), leg)
        bind(taper(olive, (0.12 * side, 0.03, 0.52), (0.11 * side, 0.0, 0.96), 0.088, 0.1), leg)
        bind(cube(pad, (0.12 * side, 0.1, 0.64), (0.12, 0.04, 0.05)), leg)
        bind(cube(strap, (0.12 * side, 0.08, 0.78), (0.11, 0.03, 0.035)), leg)
    bind(cube(olive, (0, 0.0, 1.04), (0.38, 0.24, 0.16)), hips)
    bind(cube(olive, (0, 0.0, 1.28), (0.4, 0.24, 0.34)), torso)
    bind(cube(vest, (0, 0.04, 1.3), (0.52, 0.3, 0.34)), torso)
    bind(cube(vest, (0.22, 0.04, 1.46), (0.14, 0.26, 0.1)), torso)
    bind(cube(vest, (-0.22, 0.04, 1.46), (0.14, 0.26, 0.1)), torso)
    bind(cube(pad, (0.17, 0.18, 1.18), (0.13, 0.1, 0.14)), torso)
    bind(cube(pad, (-0.17, 0.18, 1.18), (0.13, 0.1, 0.14)), torso)
    bind(cube(brass, (0, 0.2, 1.36), (0.16, 0.04, 0.08)), torso)
    bind(cube(pack, (0, -0.26, 1.3), (0.36, 0.2, 0.42)), torso)
    bind(cube(pack, (0, -0.28, 1.08), (0.26, 0.14, 0.14)), torso)
    bind(cube(strap, (0.13, -0.1, 1.48), (0.05, 0.22, 0.04)), torso)
    bind(cube(strap, (-0.13, -0.1, 1.48), (0.05, 0.22, 0.04)), torso)
    bind(cube(brass, (0.14, 0.2, 1.34), (0.04, 0.02, 0.04)), torso)
    bind(cube(brass, (-0.14, 0.2, 1.34), (0.04, 0.02, 0.04)), torso)
    bind(taper(skin, (0, 0.02, 1.46), (0, 0.03, 1.56), 0.055, 0.05, 12), head)
    bind(sphere(skin, (0, 0.05, 1.66), 0.118, (0.92, 1.0, 1.12), 22), head)
    bind(cube(skin, (0, 0.15, 1.62), (0.045, 0.045, 0.055)), head)
    bind(cube(dark, (0.034, 0.155, 1.68), (0.02, 0.014, 0.014), do_bevel=False), head)
    bind(cube(dark, (-0.034, 0.155, 1.68), (0.02, 0.014, 0.014), do_bevel=False), head)
    bind(sphere(helm, (0, -0.02, 1.76), 0.175, (1.18, 1.22, 0.72), 22), head)
    bind(cube(helm, (0, 0.16, 1.64), (0.36, 0.16, 0.045)), head)
    bind(cube(dark, (0, -0.02, 1.52), (0.24, 0.1, 0.05)), head)
    bind(cube(lamp, (0.0, 0.2, 1.7), (0.09, 0.018, 0.022), do_bevel=False), head)
    bind(cube(strap, (0.12, 0.02, 1.54), (0.03, 0.05, 0.1)), head)
    bind(cube(strap, (-0.12, 0.02, 1.54), (0.03, 0.05, 0.1)), head)
    bind(cube(pad, (0, -0.16, 1.74), (0.1, 0.08, 0.06)), head)
    for side, name in ((1, "armL"), (-1, "armR")):
        arm = empty(name, (0.3 * side, 0.0, 1.42))
        bind(arm, torso)
        bind(joint(olive, (0.3 * side, 0.0, 1.42), 0.078), arm)
        bind(taper(olive, (0.3 * side, 0.01, 1.4), (0.34 * side, 0.1, 1.16), 0.066, 0.056), arm)
        bind(joint(olive, (0.34 * side, 0.1, 1.16), 0.05), arm)
        bind(taper(olive, (0.34 * side, 0.1, 1.16), (0.18 * side, 0.28, 1.06), 0.052, 0.044), arm)
        bind(sphere(skin, (0.16 * side, 0.34, 1.04), 0.04, segs=12), arm)
        bind(cube(pad, (0.3 * side, 0.02, 1.46), (0.12, 0.12, 0.08)), arm)
    rifle = empty("rifle", (0.22, -0.16, 1.18))
    bind(rifle, torso)
    bind(cube(metal, (0.18, -0.22, 1.18), (0.045, 0.07, 1.18), (math.radians(8), 0, math.radians(-12))), rifle)
    bind(cube(dark, (0.08, -0.28, 0.62), (0.05, 0.1, 0.22)), rifle)
    bind(cube(brass, (0.14, -0.2, 1.08), (0.04, 0.06, 0.14)), rifle)
    bind(cube(metal, (0.22, -0.18, 1.72), (0.032, 0.04, 0.34), (math.radians(8), 0, math.radians(-12))), rifle)
    bind(limb(metal, (0.24, -0.16, 1.88), (0.28, -0.12, 2.18), 0.016, 10), rifle)
    bind(cube(dark, (0.18, -0.18, 1.34), (0.03, 0.05, 0.16)), rifle)
    bind(cube(metal, (0.12, -0.24, 0.9), (0.032, 0.07, 0.16)), rifle)
    bind(cube(dark, (0.2, -0.16, 1.52), (0.028, 0.036, 0.12)), rifle)
    export("soldier")


def zombie():
    reset()
    flesh = mat("flesh", (0.42, 0.46, 0.28), 0.62)
    rot = mat("rot", (0.26, 0.12, 0.08), 0.56)
    rag = mat("rag", (0.1, 0.07, 0.05), 0.88)
    wound = mat("wound", (0.58, 0.08, 0.05), 0.4)
    bone = mat("bone", (0.82, 0.74, 0.52), 0.42)
    eye = mat("eye", (1.0, 0.28, 0.04), 0.1, 0, 7.2)
    shirt = mat("shirt", (0.28, 0.1, 0.06), 0.82)
    pants = mat("pants", (0.1, 0.1, 0.08), 0.86)
    hair = mat("hair", (0.08, 0.06, 0.04), 0.7)
    root = empty("root")
    hips = empty("hips", (0, 0, 0.82))
    bind(hips, root)
    torso = empty("torso", (0.02, 0.12, 1.0))
    bind(torso, hips)
    torso.rotation_euler = (math.radians(22), 0, math.radians(10))
    head = empty("head", (0.04, 0.3, 1.26))
    bind(head, torso)
    for side, name, x in ((1, "legL", 0.12), (-1, "legR", -0.11)):
        leg = empty(name, (x, 0.05, 0.8))
        bind(leg, hips)
        bind(cube(rot, (x, 0.14, 0.05), (0.13, 0.28, 0.07)), leg)
        bind(taper(pants, (x, 0.06, 0.12), (x, 0.08, 0.42), 0.062, 0.072), leg)
        bind(joint(pants, (x, 0.08, 0.42), 0.064), leg)
        bind(taper(flesh, (x, 0.08, 0.42), (x, 0.03, 0.8), 0.068, 0.078), leg)
        bind(cube(wound, (x, 0.13, 0.52), (0.055, 0.03, 0.09), do_bevel=False), leg)
    bind(cube(shirt, (0.02, 0.12, 1.02), (0.42, 0.26, 0.38), (math.radians(8), 0, math.radians(4))), torso)
    bind(cube(rag, (0.12, 0.02, 0.86), (0.2, 0.14, 0.18), (math.radians(22), 0, 0.24)), torso)
    bind(cube(shirt, (-0.14, 0.18, 0.88), (0.16, 0.1, 0.2), (0.34, 0, -0.22)), torso)
    bind(cube(wound, (0.08, 0.24, 1.06), (0.16, 0.04, 0.13), do_bevel=False), torso)
    bind(cube(bone, (0.02, 0.24, 1.1), (0.026, 0.02, 0.18), do_bevel=False), torso)
    bind(cube(bone, (-0.05, 0.24, 1.0), (0.024, 0.02, 0.13), do_bevel=False), torso)
    bind(taper(flesh, (0.03, 0.18, 1.14), (0.05, 0.32, 1.26), 0.062, 0.054, 12), head)
    bind(sphere(flesh, (0.05, 0.34, 1.38), 0.158, (1.06, 1.04, 1.18), 22), head)
    bind(cube(hair, (0.03, 0.22, 1.52), (0.2, 0.14, 0.06)), head)
    bind(cube(flesh, (0.05, 0.46, 1.3), (0.13, 0.08, 0.09)), head)
    bind(cube(wound, (0.05, 0.5, 1.26), (0.09, 0.03, 0.04), do_bevel=False), head)
    bind(sphere(eye, (0.09, 0.48, 1.43), 0.048, segs=10), head)
    bind(sphere(eye, (-0.04, 0.48, 1.42), 0.044, segs=10), head)
    bind(cube(rot, (0.04, 0.38, 1.52), (0.18, 0.045, 0.04), (math.radians(10), 0, 0)), head)
    bind(cube(bone, (0.05, 0.46, 1.28), (0.09, 0.022, 0.02), do_bevel=False), head)
    for side, name in ((1, "armL"), (-1, "armR")):
        arm = empty(name, (0.24 * side, 0.16, 1.12))
        bind(arm, torso)
        bind(joint(shirt, (0.24 * side, 0.14, 1.14), 0.058), arm)
        bind(taper(flesh, (0.24 * side, 0.16, 1.1), (0.3 * side, 0.46, 1.06), 0.054, 0.046), arm)
        bind(joint(flesh, (0.3 * side, 0.46, 1.06), 0.044), arm)
        bind(taper(flesh, (0.3 * side, 0.46, 1.06), (0.26 * side, 0.74, 1.02), 0.046, 0.036), arm)
        bind(sphere(flesh, (0.24 * side, 0.82, 1.0), 0.046, segs=10), arm)
        bind(cube(bone, (0.23 * side, 0.88, 0.99), (0.018, 0.055, 0.016), do_bevel=False), arm)
    export("zombie")


def boss():
    reset()
    flesh = mat("flesh", (0.5, 0.52, 0.28), 0.6)
    rot = mat("rot", (0.32, 0.1, 0.06), 0.56)
    rag = mat("rag", (0.16, 0.12, 0.08), 0.84)
    wound = mat("wound", (0.4, 0.07, 0.04), 0.38)
    bone = mat("bone", (0.74, 0.68, 0.5), 0.42)
    eye = mat("eye", (1.0, 0.24, 0.04), 0.12, 0, 7.2)
    for side in (1, -1):
        cube(rot, (0.28 * side, 0.16, 0.12), (0.22, 0.36, 0.12))
        taper(rag, (0.28 * side, 0.04, 0.18), (0.28 * side, 0.02, 0.7), 0.14, 0.16)
        joint(rag, (0.28 * side, 0.02, 0.72), 0.17)
        taper(rag, (0.28 * side, 0.02, 0.72), (0.26 * side, 0.0, 1.12), 0.16, 0.17)
    cube(rag, (0, 0.14, 1.42), (0.98, 0.52, 0.68), (math.radians(16), 0, 0))
    cube(flesh, (0, 0.3, 1.5), (0.68, 0.28, 0.38), (math.radians(10), 0, 0))
    cube(wound, (0.16, 0.42, 1.46), (0.26, 0.045, 0.18), do_bevel=False)
    cube(bone, (0.0, 0.34, 1.54), (0.055, 0.028, 0.26), do_bevel=False)
    taper(flesh, (0.02, 0.26, 1.68), (0.05, 0.38, 1.84), 0.14, 0.12, 12)
    sphere(flesh, (0.05, 0.4, 2.04), 0.32, (1.12, 1.04, 1.14), 22)
    cube(flesh, (0.06, 0.66, 1.84), (0.18, 0.09, 0.12))
    cube(rot, (0.06, 0.46, 2.16), (0.32, 0.18, 0.07))
    sphere(eye, (0.14, 0.68, 2.1), 0.062, segs=12)
    sphere(eye, (-0.08, 0.68, 2.08), 0.056, segs=12)
    joint(flesh, (0.56, 0.3, 1.58), 0.18)
    taper(flesh, (0.56, 0.3, 1.58), (0.72, 0.82, 1.4), 0.13, 0.1)
    joint(flesh, (0.72, 0.82, 1.4), 0.12)
    taper(flesh, (0.72, 0.82, 1.4), (0.68, 1.32, 1.28), 0.1, 0.08)
    sphere(flesh, (0.66, 1.46, 1.26), 0.11, segs=12)
    joint(flesh, (-0.54, 0.28, 1.52), 0.18)
    taper(flesh, (-0.54, 0.28, 1.52), (-0.7, 0.8, 1.34), 0.13, 0.1)
    joint(flesh, (-0.7, 0.8, 1.34), 0.12)
    taper(flesh, (-0.7, 0.8, 1.34), (-0.66, 1.3, 1.22), 0.1, 0.08)
    sphere(flesh, (-0.64, 1.44, 1.2), 0.11, segs=12)
    export("boss")


def grave():
    reset()
    stone = mat("stone", (0.38, 0.4, 0.36), 0.88)
    moss = mat("moss", (0.16, 0.24, 0.12), 0.92)
    dirt = mat("dirt", (0.18, 0.16, 0.1), 0.95)
    cube(dirt, (0, 0.18, 0.04), (0.7, 0.42, 0.05))
    cube(stone, (0, 0, 0.1), (0.5, 0.26, 0.1))
    cube(stone, (0, 0, 0.62), (0.36, 0.1, 0.56))
    cyl(stone, (0, 0, 1.14), 0.34, 0.1, (math.radians(90), 0, 0), 18)
    cube(moss, (0.12, 0.06, 0.28), (0.14, 0.05, 0.1))
    cube(stone, (0, 0.06, 0.7), (0.18, 0.02, 0.04), do_bevel=False)
    export("grave")


def pumpkin():
    reset()
    rind = mat("rind", (0.82, 0.36, 0.06), 0.5)
    stem = mat("stem", (0.16, 0.22, 0.07), 0.8)
    glow = mat("glow", (1.0, 0.45, 0.08), 0.3, 0, 2.4)
    sphere(rind, (0, 0, 0.3), 0.34, (1.1, 1.1, 0.84), 18)
    for i in range(6):
        a = i * math.pi / 3
        cyl(rind, (math.cos(a) * 0.18, math.sin(a) * 0.18, 0.3), 0.12, 0.44, verts=10)
    cube(glow, (0.08, 0.28, 0.32), (0.06, 0.02, 0.05), do_bevel=False)
    cube(glow, (-0.08, 0.28, 0.32), (0.06, 0.02, 0.05), do_bevel=False)
    cube(glow, (0, 0.3, 0.22), (0.1, 0.02, 0.04), do_bevel=False)
    cyl(stem, (0, 0, 0.6), 0.038, 0.14, verts=8)
    export("pumpkin")


def mask():
    reset()
    bone = mat("bone", (0.82, 0.78, 0.68), 0.4)
    dark = mat("dark", (0.05, 0.05, 0.05), 0.4)
    sphere(bone, (0, 0, 0.28), 0.24, (1, 0.55, 1.14), 18)
    sphere(dark, (0.08, 0.11, 0.33), 0.048, segs=10)
    sphere(dark, (-0.08, 0.11, 0.33), 0.048, segs=10)
    cube(dark, (0, 0.11, 0.22), (0.09, 0.022, 0.032), do_bevel=False)
    export("mask")


def chest():
    reset()
    wood = mat("wood", (0.42, 0.24, 0.1), 0.64)
    brass = mat("brass", (0.78, 0.58, 0.2), 0.28, 0.7)
    iron = mat("iron", (0.12, 0.12, 0.11), 0.36, 0.7)
    cube(wood, (0, 0, 0.28), (0.92, 0.6, 0.4))
    cube(wood, (0, 0, 0.56), (0.96, 0.64, 0.14))
    cube(brass, (0, 0.32, 0.42), (0.12, 0.05, 0.14))
    cube(iron, (0.42, 0, 0.32), (0.05, 0.62, 0.38))
    cube(iron, (-0.42, 0, 0.32), (0.05, 0.62, 0.38))
    cube(iron, (0, 0, 0.48), (0.94, 0.05, 0.035))
    cube(brass, (0.42, 0.28, 0.56), (0.08, 0.08, 0.08))
    cube(brass, (-0.42, 0.28, 0.56), (0.08, 0.08, 0.08))
    export("chest")


def wall():
    reset()
    conc = mat("conc", (0.32, 0.31, 0.26), 0.9)
    rust = mat("rust", (0.4, 0.2, 0.08), 0.5, 0.42)
    dark = mat("dark", (0.08, 0.08, 0.07), 0.55)
    bag = mat("bag", (0.4, 0.34, 0.18), 0.88)
    cube(conc, (0, 0, 1.4), (3.4, 0.48, 1.4))
    cube(conc, (0, 0, 2.68), (3.4, 0.32, 0.2))
    cube(rust, (0, 0.26, 2.22), (3.3, 0.06, 0.07))
    for x in (-1.3, -0.45, 0.45, 1.3):
        cyl(dark, (x, 0.24, 2.42), 0.028, 0.78, verts=8)
        cube(dark, (x, 0.24, 2.78), (0.08, 0.04, 0.04), do_bevel=False)
    for x in (-1.1, 0, 1.1):
        cube(bag, (x, 0.42, 0.16), (0.42, 0.22, 0.14))
        cube(bag, (x, 0.42, 0.4), (0.42, 0.22, 0.14))
    export("wall")


def barrel():
    reset()
    rust = mat("rust", (0.46, 0.2, 0.08), 0.46, 0.3)
    iron = mat("iron", (0.14, 0.14, 0.13), 0.36, 0.58)
    stripe = mat("stripe", (0.7, 0.55, 0.12), 0.5)
    cyl(rust, (0, 0, 0.5), 0.38, 0.96, verts=20)
    cyl(iron, (0, 0, 0.22), 0.4, 0.055, verts=20)
    cyl(iron, (0, 0, 0.76), 0.4, 0.055, verts=20)
    cyl(stripe, (0, 0, 0.5), 0.385, 0.08, verts=20)
    export("barrel")


def crate():
    reset()
    wood = mat("wood", (0.4, 0.26, 0.12), 0.72)
    dark = mat("dark", (0.16, 0.1, 0.05), 0.82)
    iron = mat("iron", (0.18, 0.18, 0.16), 0.4, 0.55)
    stencil = mat("stencil", (0.72, 0.62, 0.28), 0.6)
    cube(wood, (0, 0, 0.42), (0.9, 0.9, 0.42))
    cube(dark, (0, 0, 0.42), (0.94, 0.08, 0.08))
    cube(dark, (0, 0, 0.42), (0.08, 0.94, 0.08))
    cube(dark, (0, 0, 0.66), (0.92, 0.92, 0.05))
    for x, y in ((0.4, 0.4), (0.4, -0.4), (-0.4, 0.4), (-0.4, -0.4)):
        cube(iron, (x, y, 0.42), (0.08, 0.08, 0.42))
    cube(stencil, (0, 0.46, 0.5), (0.28, 0.02, 0.08), do_bevel=False)
    export("crate")


def tower():
    reset()
    metal = mat("metal", (0.16, 0.17, 0.14), 0.36, 0.62)
    lamp = mat("lamp", (1.0, 0.78, 0.32), 0.22, 0, 2.4)
    rust = mat("rust", (0.32, 0.16, 0.08), 0.5, 0.3)
    cyl(metal, (0, 0, 2.3), 0.13, 4.6, verts=12)
    cube(metal, (0, 0, 4.55), (0.78, 0.78, 0.08))
    cyl(lamp, (0, 0.22, 4.32), 0.11, 0.16, (math.radians(90), 0, 0), 14)
    cube(rust, (0.08, 0, 1.2), (0.04, 0.04, 0.5), do_bevel=False)
    export("tower")


def shrine():
    reset()
    stone = mat("stone", (0.34, 0.36, 0.3), 0.82)
    moss = mat("moss", (0.14, 0.28, 0.12), 0.9)
    iron = mat("iron", (0.16, 0.16, 0.14), 0.38, 0.58)
    glow = mat("glow", (0.32, 0.95, 0.42), 0.2, 0, 2.8)
    rune = mat("rune", (0.55, 0.85, 0.4), 0.35, 0, 1.6)
    cyl(stone, (0, 0, 0.08), 0.78, 0.12, verts=18)
    cyl(stone, (0, 0, 0.24), 0.58, 0.16, verts=16)
    cube(stone, (0, 0, 0.72), (0.42, 0.42, 0.4))
    cube(stone, (0, 0, 1.22), (0.62, 0.62, 0.12))
    for a in range(4):
        ang = a * math.pi / 2
        cube(iron, (math.cos(ang) * 0.34, math.sin(ang) * 0.34, 0.78), (0.06, 0.06, 0.42))
    cyl(iron, (0, 0, 1.36), 0.22, 0.06, verts=14)
    sphere(glow, (0, 0, 1.62), 0.22, segs=18)
    cube(rune, (0, 0.22, 0.78), (0.12, 0.02, 0.18), do_bevel=False)
    cube(moss, (0.28, 0.12, 0.3), (0.16, 0.08, 0.1))
    export("shrine")


def pot():
    reset()
    clay = mat("clay", (0.62, 0.34, 0.16), 0.7)
    dark = mat("dark", (0.28, 0.14, 0.06), 0.82)
    rim = mat("rim", (0.5, 0.26, 0.12), 0.68)
    band = mat("band", (0.42, 0.22, 0.1), 0.74)
    sphere(clay, (0, 0, 0.32), 0.34, (1.08, 1.08, 0.82), 18)
    cyl(clay, (0, 0, 0.18), 0.26, 0.22, verts=16)
    cyl(band, (0, 0, 0.34), 0.35, 0.05, verts=16)
    cyl(rim, (0, 0, 0.58), 0.2, 0.1, verts=16)
    cyl(dark, (0, 0, 0.64), 0.14, 0.05, verts=14)
    export("pot")


def fence():
    reset()
    wood = mat("wood", (0.3, 0.2, 0.1), 0.84)
    rust = mat("rust", (0.34, 0.16, 0.08), 0.48, 0.38)
    for x in (-1.5, 0, 1.5):
        cube(wood, (x, 0, 0.78), (0.12, 0.12, 0.78))
        cube(rust, (x, 0, 1.52), (0.08, 0.08, 0.06))
    cube(wood, (0, 0, 1.22), (1.7, 0.06, 0.06))
    cube(wood, (0, 0, 0.58), (1.7, 0.06, 0.06))
    cube(rust, (0, 0.03, 0.9), (1.62, 0.02, 0.02), do_bevel=False)
    export("fence")


def rubble():
    reset()
    conc = mat("conc", (0.34, 0.32, 0.27), 0.92)
    rust = mat("rust", (0.3, 0.14, 0.07), 0.58, 0.32)
    cube(conc, (0, 0, 0.2), (0.78, 0.5, 0.2), (0.22, 0.12, 0.42))
    cube(conc, (0.38, 0.16, 0.14), (0.38, 0.3, 0.14), (0.12, 0.32, -0.52))
    cube(rust, (-0.28, -0.12, 0.12), (0.3, 0.14, 0.09), (0.42, 0, 0.22))
    cube(conc, (0.1, -0.28, 0.1), (0.26, 0.22, 0.1), (0.1, -0.2, 0.3))
    export("rubble")


def sandbag():
    reset()
    cloth = mat("cloth", (0.5, 0.4, 0.2), 0.9)
    dark = mat("dark", (0.28, 0.2, 0.1), 0.92)
    seam = mat("seam", (0.22, 0.16, 0.08), 0.88)
    for i, x in enumerate((-0.36, 0.0, 0.36)):
        cube(cloth, (x, 0, 0.14), (0.34, 0.22, 0.13), (0, 0, 0.1 * (i - 1)))
        cube(seam, (x, 0.1, 0.14), (0.28, 0.03, 0.04), do_bevel=False)
    for x in (-0.18, 0.18):
        cube(cloth, (x, 0.02, 0.38), (0.34, 0.22, 0.13))
        cube(dark, (x, 0.12, 0.38), (0.26, 0.03, 0.04), do_bevel=False)
    cube(cloth, (0, 0.02, 0.62), (0.34, 0.22, 0.13))
    cube(dark, (0, 0.12, 0.62), (0.26, 0.03, 0.04), do_bevel=False)
    export("sandbag")


def wreck():
    reset()
    hull = mat("hull", (0.16, 0.2, 0.12), 0.58, 0.38)
    dark = mat("dark", (0.06, 0.06, 0.05), 0.48, 0.42)
    rust = mat("rust", (0.42, 0.18, 0.07), 0.48, 0.32)
    glass = mat("glass", (0.12, 0.18, 0.16), 0.18, 0.12)
    seat = mat("seat", (0.12, 0.1, 0.08), 0.8)
    cube(hull, (0, 0, 0.58), (2.15, 1.02, 0.34))
    cube(hull, (0.22, 0, 0.96), (1.2, 0.92, 0.32))
    cube(hull, (-0.92, 0, 0.88), (0.62, 0.94, 0.24))
    cube(glass, (0.72, 0, 1.16), (0.05, 0.74, 0.24), do_bevel=False)
    cube(seat, (0.08, 0.2, 0.9), (0.3, 0.24, 0.12))
    cube(seat, (0.08, -0.2, 0.9), (0.3, 0.24, 0.12))
    cube(rust, (-0.18, 0.86, 0.56), (0.78, 0.08, 0.18))
    cube(dark, (1.08, 0, 0.66), (0.08, 0.78, 0.2))
    cube(rust, (-1.12, 0, 0.7), (0.1, 0.7, 0.16))
    for x, y in ((-1.22, 0.86), (0.92, 0.86), (-1.22, -0.86), (0.92, -0.86)):
        cyl(dark, (x, y, 0.34), 0.36, 0.22, (math.radians(90), 0, 0), 16)
        cyl(rust, (x, y, 0.34), 0.16, 0.24, (math.radians(90), 0, 0), 12)
    export("wreck")


def ghost():
    reset()
    veil = mat("veil", (0.7, 0.84, 0.9), 0.36, 0, 0.42)
    hood = mat("hood", (0.12, 0.2, 0.26), 0.44, 0, 0.12)
    eye = mat("eye", (0.9, 1.0, 1.0), 0.1, 0, 9.2)
    dark = mat("dark", (0.03, 0.05, 0.07), 0.5, 0, 0.05)
    tatter = mat("tatter", (0.34, 0.48, 0.54), 0.5, 0, 0.12)
    cone(veil, (0.0, 0.02, 0.78), 0.4, 0.18, 1.1, verts=18)
    cube(veil, (0, 0.02, 1.24), (0.48, 0.26, 0.24))
    sphere(hood, (0.0, 0.0, 1.54), 0.26, (1.12, 1.08, 0.9), 18)
    cube(hood, (0.0, -0.04, 1.36), (0.32, 0.18, 0.18))
    cube(dark, (0.0, 0.18, 1.5), (0.18, 0.07, 0.12), do_bevel=False)
    sphere(eye, (0.055, 0.23, 1.52), 0.036, segs=10)
    sphere(eye, (-0.055, 0.23, 1.51), 0.034, segs=10)
    taper(veil, (0.18, 0.04, 1.26), (0.36, 0.28, 1.08), 0.058, 0.038)
    taper(veil, (-0.18, 0.04, 1.24), (-0.34, 0.26, 1.06), 0.054, 0.034)
    sphere(veil, (0.38, 0.32, 1.04), 0.046, segs=8)
    sphere(veil, (-0.36, 0.3, 1.02), 0.042, segs=8)
    for i, x in enumerate((-0.18, -0.06, 0.07, 0.19)):
        cube(tatter, (x, 0.02, 0.18), (0.08, 0.055, 0.3), (0.2, 0, 0.16 * (i - 1.5)))
    export("ghost")


def mummy():
    reset()
    wrap = mat("wrap", (0.78, 0.66, 0.4), 0.78)
    stain = mat("stain", (0.4, 0.28, 0.14), 0.84)
    dark = mat("dark", (0.14, 0.1, 0.05), 0.72)
    eye = mat("eye", (0.98, 0.74, 0.16), 0.16, 0, 6.2)
    linen = mat("linen", (0.66, 0.54, 0.3), 0.78)
    root = empty("root")
    hips = empty("hips", (0, 0, 0.86))
    bind(hips, root)
    torso = empty("torso", (0.02, 0.06, 1.08))
    bind(torso, hips)
    torso.rotation_euler = (math.radians(10), 0, 0)
    head = empty("head", (0.02, 0.12, 1.42))
    bind(head, torso)
    for side, name, x in ((1, "legL", 0.12), (-1, "legR", -0.12)):
        leg = empty(name, (x, 0.02, 0.84))
        bind(leg, hips)
        bind(cube(stain, (x, 0.1, 0.05), (0.12, 0.24, 0.07)), leg)
        bind(limb(wrap, (x, 0.03, 0.12), (x, 0.04, 0.48), 0.068), leg)
        bind(joint(wrap, (x, 0.04, 0.48), 0.072), leg)
        bind(limb(linen, (x, 0.04, 0.48), (x, 0.02, 0.84), 0.074), leg)
        bind(cyl(stain, (x, 0.04, 0.28), 0.076, 0.03, verts=12), leg)
        bind(cyl(stain, (x, 0.04, 0.64), 0.08, 0.028, verts=12), leg)
    bind(cube(wrap, (0.02, 0.05, 1.08), (0.4, 0.24, 0.36), (math.radians(6), 0, 0)), torso)
    bind(cube(stain, (0.02, 0.05, 1.22), (0.42, 0.26, 0.04)), torso)
    bind(cube(linen, (0.02, 0.05, 1.08), (0.42, 0.26, 0.034)), torso)
    bind(cube(stain, (0.02, 0.05, 0.94), (0.4, 0.25, 0.034)), torso)
    bind(cube(linen, (0.11, 0.02, 1.14), (0.045, 0.26, 0.3), (0, 0, 0.4)), torso)
    bind(cube(dark, (0.02, 0.16, 1.1), (0.13, 0.028, 0.09), do_bevel=False), torso)
    bind(limb(wrap, (0.02, 0.1, 1.22), (0.02, 0.12, 1.34), 0.055, 12), head)
    bind(sphere(wrap, (0.02, 0.14, 1.5), 0.148, (1.0, 0.96, 1.08), 20), head)
    bind(cyl(stain, (0.02, 0.14, 1.52), 0.152, 0.028, (math.radians(78), 0, 0), 16), head)
    bind(cyl(linen, (0.02, 0.14, 1.43), 0.15, 0.026, (math.radians(70), 0, 0), 16), head)
    bind(cube(dark, (0.02, 0.27, 1.51), (0.13, 0.022, 0.03), do_bevel=False), head)
    bind(sphere(eye, (0.045, 0.28, 1.52), 0.028, segs=8), head)
    bind(sphere(eye, (-0.02, 0.28, 1.51), 0.026, segs=8), head)
    for side, name in ((1, "armL"), (-1, "armR")):
        arm = empty(name, (0.24 * side, 0.08, 1.16))
        bind(arm, torso)
        bind(joint(wrap, (0.24 * side, 0.08, 1.16), 0.064), arm)
        bind(limb(wrap, (0.24 * side, 0.08, 1.16), (0.3 * side, 0.3, 1.06), 0.048), arm)
        bind(joint(linen, (0.3 * side, 0.3, 1.06), 0.048), arm)
        bind(limb(linen, (0.3 * side, 0.3, 1.06), (0.28 * side, 0.54, 1.0), 0.042), arm)
        bind(sphere(wrap, (0.27 * side, 0.62, 0.98), 0.044, segs=10), arm)
        bind(cyl(stain, (0.29 * side, 0.22, 1.1), 0.054, 0.024, (math.radians(70), 0, math.radians(20 * side)), 10), arm)
    export("mummy")


def crawler():
    reset()
    flesh = mat("flesh", (0.46, 0.5, 0.26), 0.64)
    rot = mat("rot", (0.32, 0.12, 0.08), 0.54)
    bone = mat("bone", (0.78, 0.72, 0.52), 0.42)
    eye = mat("eye", (1.0, 0.26, 0.05), 0.12, 0, 7.4)
    shell = mat("shell", (0.18, 0.2, 0.1), 0.76)
    sphere(shell, (0.0, 0.02, 0.28), 0.28, (1.55, 1.05, 0.58), 16)
    sphere(flesh, (0.03, 0.28, 0.42), 0.16, (1.1, 0.94, 0.9), 16)
    cube(rot, (0.06, 0.36, 0.36), (0.13, 0.055, 0.055))
    sphere(eye, (0.09, 0.38, 0.48), 0.036, segs=8)
    sphere(eye, (-0.04, 0.38, 0.47), 0.032, segs=8)
    for side, y in ((1, 0.18), (-1, 0.02), (1, -0.12), (-1, -0.24)):
        limb(flesh, (0.12 * side, y, 0.26), (0.38 * side, y + 0.1, 0.1), 0.042)
        limb(bone, (0.38 * side, y + 0.1, 0.1), (0.52 * side, y + 0.02, 0.03), 0.028)
    export("crawler")


soldier()
zombie()
boss()
chest()
wall()
barrel()
crate()
tower()
grave()
pumpkin()
mask()
shrine()
pot()
fence()
rubble()
sandbag()
wreck()
ghost()
mummy()
crawler()
print("wrote", OUT)
