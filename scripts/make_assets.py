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
    olive = mat("olive", (0.18, 0.22, 0.12))
    dark = mat("dark", (0.07, 0.08, 0.06))
    brass = mat("brass", (0.55, 0.42, 0.18), 0.4)
    add(bpy.ops.mesh.primitive_cylinder_add, olive, radius=0.28, depth=0.92, location=(0, 0, 0.72))
    add(bpy.ops.mesh.primitive_uv_sphere_add, dark, radius=0.2, location=(0, 0, 1.38))
    add(bpy.ops.mesh.primitive_cylinder_add, dark, radius=0.24, depth=0.12, location=(0, 0, 1.5))
    add(bpy.ops.mesh.primitive_cube_add, olive, size=0.16, location=(0.34, 0.02, 0.88))
    add(bpy.ops.mesh.primitive_cube_add, olive, size=0.16, location=(-0.34, 0.02, 0.88))
    add(bpy.ops.mesh.primitive_cube_add, dark, size=0.18, location=(0.12, 0, 0.18))
    add(bpy.ops.mesh.primitive_cube_add, dark, size=0.18, location=(-0.12, 0, 0.18))
    gun = add(bpy.ops.mesh.primitive_cube_add, brass, size=0.08, location=(0.28, 0.28, 0.92))
    gun.scale = (0.4, 1.6, 0.4)
    export("soldier")


def zombie():
    reset()
    flesh = mat("flesh", (0.32, 0.4, 0.26))
    rot = mat("rot", (0.22, 0.16, 0.1))
    add(bpy.ops.mesh.primitive_cylinder_add, flesh, radius=0.3, depth=0.95, location=(0, 0, 0.7))
    add(bpy.ops.mesh.primitive_uv_sphere_add, flesh, radius=0.24, location=(0.06, 0.02, 1.36))
    arm = add(bpy.ops.mesh.primitive_cylinder_add, flesh, radius=0.08, depth=0.62, location=(0.4, 0.18, 0.95))
    arm.rotation_euler[1] = math.radians(78)
    arm2 = add(bpy.ops.mesh.primitive_cylinder_add, flesh, radius=0.08, depth=0.62, location=(-0.38, 0.16, 0.92))
    arm2.rotation_euler[1] = math.radians(-70)
    add(bpy.ops.mesh.primitive_cube_add, rot, size=0.12, location=(0.1, 0.12, 1.4))
    export("zombie")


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
chest()
wall()
barrel()
crate()
tower()
print("wrote", OUT)
