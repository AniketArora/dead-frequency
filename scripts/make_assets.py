import math
import os

import bpy

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "models")
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.7):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    return m


def export(name):
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB")


def add(op, material, **kw):
    op(**kw)
    bpy.context.object.data.materials.append(material)
    return bpy.context.object


def soldier():
    reset()
    olive = mat("olive", (0.22, 0.26, 0.14))
    vest = mat("vest", (0.16, 0.18, 0.12))
    dark = mat("dark", (0.08, 0.08, 0.07))
    skin = mat("skin", (0.42, 0.32, 0.24))
    brass = mat("brass", (0.55, 0.42, 0.18), 0.4)
    torso = add(bpy.ops.mesh.primitive_cube_add, olive, size=1, location=(0, 0, 0.95))
    torso.scale = (0.28, 0.16, 0.32)
    plate = add(bpy.ops.mesh.primitive_cube_add, vest, size=1, location=(0, 0.02, 1.02))
    plate.scale = (0.3, 0.18, 0.22)
    add(bpy.ops.mesh.primitive_uv_sphere_add, skin, radius=0.16, location=(0, 0, 1.42))
    helm = add(bpy.ops.mesh.primitive_uv_sphere_add, dark, radius=0.18, location=(0, 0, 1.5))
    helm.scale = (1, 1, 0.7)
    brim = add(bpy.ops.mesh.primitive_cylinder_add, dark, radius=0.22, depth=0.04, location=(0, 0.02, 1.4))
    brim.rotation_euler[0] = math.radians(8)
    arm = add(bpy.ops.mesh.primitive_cylinder_add, olive, radius=0.06, depth=0.52, location=(0.34, 0.04, 1.02))
    arm.rotation_euler[1] = math.radians(18)
    arm2 = add(bpy.ops.mesh.primitive_cylinder_add, olive, radius=0.06, depth=0.52, location=(-0.32, 0.08, 0.98))
    arm2.rotation_euler[1] = math.radians(-22)
    leg = add(bpy.ops.mesh.primitive_cylinder_add, dark, radius=0.07, depth=0.62, location=(0.1, 0, 0.34))
    leg2 = add(bpy.ops.mesh.primitive_cylinder_add, dark, radius=0.07, depth=0.62, location=(-0.1, 0, 0.34))
    boot = add(bpy.ops.mesh.primitive_cube_add, dark, size=1, location=(0.1, 0.04, 0.06))
    boot.scale = (0.08, 0.12, 0.05)
    boot2 = add(bpy.ops.mesh.primitive_cube_add, dark, size=1, location=(-0.1, 0.04, 0.06))
    boot2.scale = (0.08, 0.12, 0.05)
    gun = add(bpy.ops.mesh.primitive_cube_add, brass, size=1, location=(0.28, 0.22, 0.92))
    gun.scale = (0.04, 0.28, 0.05)
    barrel = add(bpy.ops.mesh.primitive_cylinder_add, dark, radius=0.015, depth=0.34, location=(0.28, 0.48, 0.94))
    barrel.rotation_euler[0] = math.radians(90)
    export("soldier")


def zombie():
    reset()
    flesh = mat("flesh", (0.38, 0.46, 0.28))
    rot = mat("rot", (0.22, 0.16, 0.1))
    rag = mat("rag", (0.18, 0.16, 0.14))
    eye = mat("eye", (0.72, 0.12, 0.08), 0.3)
    torso = add(bpy.ops.mesh.primitive_cube_add, rag, size=1, location=(0, 0.04, 0.88))
    torso.scale = (0.26, 0.16, 0.3)
    torso.rotation_euler[0] = math.radians(12)
    add(bpy.ops.mesh.primitive_uv_sphere_add, flesh, radius=0.17, location=(0.02, 0.1, 1.3))
    jaw = add(bpy.ops.mesh.primitive_cube_add, rot, size=1, location=(0.03, 0.18, 1.2))
    jaw.scale = (0.09, 0.07, 0.05)
    add(bpy.ops.mesh.primitive_uv_sphere_add, eye, radius=0.035, location=(0.07, 0.22, 1.34))
    add(bpy.ops.mesh.primitive_uv_sphere_add, eye, radius=0.035, location=(-0.05, 0.22, 1.34))
    arm = add(bpy.ops.mesh.primitive_cylinder_add, flesh, radius=0.055, depth=0.62, location=(0.22, 0.28, 1.02))
    arm.rotation_euler[0] = math.radians(78)
    arm2 = add(bpy.ops.mesh.primitive_cylinder_add, flesh, radius=0.055, depth=0.62, location=(-0.2, 0.26, 0.98))
    arm2.rotation_euler[0] = math.radians(70)
    add(bpy.ops.mesh.primitive_cylinder_add, rag, radius=0.065, depth=0.58, location=(0.1, 0, 0.34))
    add(bpy.ops.mesh.primitive_cylinder_add, rag, radius=0.065, depth=0.58, location=(-0.1, 0, 0.34))
    export("zombie")


def boss():
    reset()
    flesh = mat("flesh", (0.28, 0.34, 0.2))
    rot = mat("rot", (0.16, 0.1, 0.08))
    rag = mat("rag", (0.1, 0.1, 0.09))
    eye = mat("eye", (0.85, 0.18, 0.08), 0.25)
    torso = add(bpy.ops.mesh.primitive_cube_add, rag, size=1, location=(0, 0.06, 1.05))
    torso.scale = (0.42, 0.24, 0.4)
    torso.rotation_euler[0] = math.radians(10)
    add(bpy.ops.mesh.primitive_uv_sphere_add, flesh, radius=0.24, location=(0.02, 0.14, 1.58))
    jaw = add(bpy.ops.mesh.primitive_cube_add, rot, size=1, location=(0.03, 0.26, 1.44))
    jaw.scale = (0.12, 0.09, 0.06)
    add(bpy.ops.mesh.primitive_uv_sphere_add, eye, radius=0.05, location=(0.1, 0.3, 1.64))
    add(bpy.ops.mesh.primitive_uv_sphere_add, eye, radius=0.05, location=(-0.08, 0.3, 1.64))
    arm = add(bpy.ops.mesh.primitive_cylinder_add, flesh, radius=0.08, depth=0.82, location=(0.34, 0.36, 1.18))
    arm.rotation_euler[0] = math.radians(72)
    arm2 = add(bpy.ops.mesh.primitive_cylinder_add, flesh, radius=0.08, depth=0.82, location=(-0.32, 0.34, 1.14))
    arm2.rotation_euler[0] = math.radians(66)
    add(bpy.ops.mesh.primitive_cylinder_add, rag, radius=0.09, depth=0.72, location=(0.14, 0, 0.4))
    add(bpy.ops.mesh.primitive_cylinder_add, rag, radius=0.09, depth=0.72, location=(-0.14, 0, 0.4))
    export("boss")


def grave():
    reset()
    stone = mat("stone", (0.42, 0.44, 0.4), 0.85)
    moss = mat("moss", (0.18, 0.24, 0.16))
    slab = add(bpy.ops.mesh.primitive_cube_add, stone, size=1, location=(0, 0, 0.55))
    slab.scale = (0.28, 0.08, 0.5)
    cap = add(bpy.ops.mesh.primitive_cylinder_add, stone, radius=0.28, depth=0.08, location=(0, 0, 1.02))
    cap.rotation_euler[0] = math.radians(90)
    add(bpy.ops.mesh.primitive_cube_add, moss, size=0.1, location=(0.08, 0.05, 0.22))
    export("grave")


def pumpkin():
    reset()
    rind = mat("rind", (0.72, 0.32, 0.08), 0.55)
    stem = mat("stem", (0.18, 0.22, 0.08))
    body = add(bpy.ops.mesh.primitive_uv_sphere_add, rind, radius=0.32, location=(0, 0, 0.3))
    body.scale = (1, 1, 0.82)
    add(bpy.ops.mesh.primitive_cylinder_add, stem, radius=0.04, depth=0.12, location=(0, 0, 0.58))
    export("pumpkin")


def mask():
    reset()
    bone = mat("bone", (0.78, 0.74, 0.66), 0.45)
    dark = mat("dark", (0.08, 0.08, 0.08))
    face = add(bpy.ops.mesh.primitive_uv_sphere_add, bone, radius=0.22, location=(0, 0, 0.28))
    face.scale = (1, 0.55, 1.1)
    add(bpy.ops.mesh.primitive_uv_sphere_add, dark, radius=0.05, location=(0.07, 0.1, 0.32))
    add(bpy.ops.mesh.primitive_uv_sphere_add, dark, radius=0.05, location=(-0.07, 0.1, 0.32))
    export("mask")


def chest():
    reset()
    wood = mat("wood", (0.32, 0.2, 0.09))
    brass = mat("brass", (0.68, 0.52, 0.2), 0.35)
    box = add(bpy.ops.mesh.primitive_cube_add, wood, size=1, location=(0, 0, 0.32))
    box.scale = (0.72, 0.5, 0.32)
    lid = add(bpy.ops.mesh.primitive_cube_add, brass, size=1, location=(0, 0, 0.58))
    lid.scale = (0.74, 0.52, 0.1)
    export("chest")


def wall():
    reset()
    conc = mat("conc", (0.2, 0.19, 0.15))
    rust = mat("rust", (0.28, 0.16, 0.1))
    slab = add(bpy.ops.mesh.primitive_cube_add, conc, size=1, location=(0, 0, 1.5))
    slab.scale = (3.1, 0.38, 1.5)
    bar = add(bpy.ops.mesh.primitive_cube_add, rust, size=1, location=(0, 0.22, 2.4))
    bar.scale = (3.1, 0.08, 0.08)
    export("wall")


def barrel():
    reset()
    rust = mat("rust", (0.35, 0.18, 0.08), 0.5)
    add(bpy.ops.mesh.primitive_cylinder_add, rust, radius=0.38, depth=0.9, location=(0, 0, 0.45))
    export("barrel")


def crate():
    reset()
    wood = mat("wood", (0.28, 0.2, 0.1))
    box = add(bpy.ops.mesh.primitive_cube_add, wood, size=1, location=(0, 0, 0.4))
    box.scale = (0.8, 0.8, 0.4)
    export("crate")


def tower():
    reset()
    metal = mat("metal", (0.18, 0.2, 0.18), 0.4)
    add(bpy.ops.mesh.primitive_cylinder_add, metal, radius=0.18, depth=4.2, location=(0, 0, 2.1))
    dish = add(bpy.ops.mesh.primitive_cylinder_add, metal, radius=0.7, depth=0.08, location=(0, 0.3, 4.1))
    dish.rotation_euler[0] = math.radians(70)
    export("tower")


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
print("wrote", OUT)
