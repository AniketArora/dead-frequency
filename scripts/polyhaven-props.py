# Reduces the CC0 Poly Haven models fetched by scripts/polyhaven-fetch.mjs to game budgets and exports them to
# public/models/ph/<name>.glb with WebP textures. Run from the repository root:
#   blender -b -P scripts/polyhaven-props.py
# Each model is decimated to its triangle budget, textures are scaled to the listed size, and the origin is
# moved to the centre of the base so it plants on the ground.
import bpy, bmesh, json, os, re

ROOT = os.getcwd()
CACHE = os.path.join(ROOT, "assets/.cache/polyhaven")
OUT = os.path.join(ROOT, "public/models/ph")
os.makedirs(OUT, exist_ok=True)

def triangles(objects):
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects)

for entry in json.load(open(os.path.join(ROOT, "assets/polyhaven.json"))):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(CACHE, entry["id"], entry["id"] + ".gltf"))
    keep = re.compile(entry["keep"]) if entry.get("keep") else None
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH" or (keep and not keep.search(o.name)):
            bpy.data.objects.remove(o, do_unlink=True)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    # Bake every transform into the vertices, then join into one object.
    for o in meshes:
        o.parent = None
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    before = triangles([body])
    ratio = entry["triangles"] / before
    if ratio < 1:
        mod = body.modifiers.new("budget", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Base centre at the origin.
    xs = [v.co.x for v in body.data.vertices]; ys = [v.co.y for v in body.data.vertices]; zs = [v.co.z for v in body.data.vertices]
    shift = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs))
    for v in body.data.vertices:
        v.co.x -= shift[0]; v.co.y -= shift[1]; v.co.z -= shift[2]
    body.location = (0, 0, 0)
    body.name = entry["name"]
    # Specular-colour maps don't survive the WebP export and the game's materials don't read them.
    for material in bpy.data.materials:
        if material.node_tree:
            for node in list(material.node_tree.nodes):
                if node.type == "TEX_IMAGE" and node.image and "spec" in node.image.name:
                    material.node_tree.nodes.remove(node)
    size = entry["texture"]
    for image in bpy.data.images:
        if image.size[0] > size:
            image.scale(size, size)
    path = os.path.join(OUT, entry["name"] + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_image_format="WEBP", export_image_quality=82,
                              export_yup=True, export_apply=True, use_selection=False, export_animations=False)
    print("PROP", entry["name"], before, "->", triangles([body]), "tris,", round(os.path.getsize(path) / 1024), "KB")
    # A quarter of the triangles for the far distance. Same materials and primitive order, no textures of its own.
    mod = body.modifiers.new("far", "DECIMATE")
    mod.ratio = .25
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    far = os.path.join(OUT, entry["name"] + "-far.glb")
    bpy.ops.export_scene.gltf(filepath=far, export_format="GLB", export_image_format="NONE", export_materials="PLACEHOLDER",
                              export_yup=True, export_apply=True, use_selection=False, export_animations=False)
    print("FAR", entry["name"], triangles([body]), "tris,", round(os.path.getsize(far) / 1024), "KB")
