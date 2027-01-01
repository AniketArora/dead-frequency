# Replaces the skinned mesh and colour map of a rigged GLB, keeping its skeleton, skin and clips.
# Usage: python3 scripts/splice-body.py <rig.glb> <body.json> <colour.webp> <out.glb>
# body.json comes from scripts/make_walker.py: glTF-axis arrays with joints named, not numbered.
import json, struct, sys

rig, body_file, image_file, out = sys.argv[1:5]
data = open(rig, "rb").read()
length = struct.unpack("<I", data[12:16])[0]
gltf = json.loads(data[20:20 + length])
binary = data[20 + length + 8:]
body = json.load(open(body_file))

# Keep only the buffer views still in use once the old body is gone.
prim = gltf["meshes"][0]["primitives"][0]
old = set(prim["attributes"].values()) | {prim["indices"]}
skin = gltf["skins"][0]
order = [gltf["nodes"][j]["name"] for j in skin["joints"]]
remap = [order.index(name) for name in body["joints"]]

chunks, views = [], []
def add_view(blob, target=None):
    offset = sum(len(c) for c in chunks)
    chunks.append(blob + b"\0" * (-len(blob) % 4))
    view = {"buffer": 0, "byteOffset": offset, "byteLength": len(blob)}
    if target: view["target"] = target
    views.append(view)
    return len(views) - 1

kept = {}
accessors = []
for i, acc in enumerate(gltf["accessors"]):
    if i in old: accessors.append(None); continue
    bv = acc["bufferView"]
    if bv not in kept:
        src = gltf["bufferViews"][bv]
        start = src.get("byteOffset", 0)
        kept[bv] = add_view(binary[start:start + src["byteLength"]], src.get("target"))
        if "byteStride" in src: views[kept[bv]]["byteStride"] = src["byteStride"]
    accessors.append({**acc, "bufferView": kept[bv]})

def accessor(values, kind, component, fmt, target, minmax=False):
    flat = [x for row in values for x in row] if isinstance(values[0], list) else values
    blob = struct.pack(f"<{len(flat)}{fmt}", *flat)
    acc = {"bufferView": add_view(blob, target), "componentType": component, "count": len(values), "type": kind}
    if minmax:
        acc["min"] = [min(r[k] for r in values) for k in range(3)]
        acc["max"] = [max(r[k] for r in values) for k in range(3)]
    accessors.append(acc)
    return len(accessors) - 1

ARRAY, ELEMENTS = 34962, 34963
skin_rows = [[remap[j] for j in row] for row in body["skin"]]
prim["attributes"] = {
    "POSITION": accessor(body["positions"], "VEC3", 5126, "f", ARRAY, True),
    "NORMAL": accessor(body["normals"], "VEC3", 5126, "f", ARRAY),
    "TEXCOORD_0": accessor(body["uvs"], "VEC2", 5126, "f", ARRAY),
    "JOINTS_0": accessor(skin_rows, "VEC4", 5121, "B", ARRAY),
    "WEIGHTS_0": accessor(body["weights"], "VEC4", 5126, "f", ARRAY),
}
prim["indices"] = accessor(body["indices"], "SCALAR", 5123, "H", ELEMENTS)

# Dropped accessors leave holes. Renumber everything that points at an accessor.
numbers, packed = {}, []
for i, acc in enumerate(accessors):
    if acc is not None: numbers[i] = len(packed); packed.append(acc)
prim["attributes"] = {k: numbers[v] for k, v in prim["attributes"].items()}
prim["indices"] = numbers[prim["indices"]]
skin["inverseBindMatrices"] = numbers[skin["inverseBindMatrices"]]
for anim in gltf.get("animations", []):
    for sampler in anim["samplers"]:
        sampler["input"], sampler["output"] = numbers[sampler["input"]], numbers[sampler["output"]]
gltf["accessors"] = packed

# The new colour map replaces the old one.
image = gltf["images"][0]
image["bufferView"] = add_view(open(image_file, "rb").read())
image["mimeType"] = "image/webp"
for extra in gltf["images"][1:]:
    if extra.get("bufferView") is not None and extra["bufferView"] in kept: extra["bufferView"] = kept[extra["bufferView"]]
material = gltf["materials"][prim.get("material", 0)]
pbr = material.setdefault("pbrMetallicRoughness", {})
pbr["metallicFactor"], pbr["roughnessFactor"] = 0, 1
gltf["bufferViews"] = views
# The game keeps this body as modelled, without its own smoothing and face pass.
gltf["meshes"][0]["extras"] = {"sculpted": True}
blob = b"".join(chunks)
gltf["buffers"] = [{"byteLength": len(blob)}]
text = json.dumps(gltf, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
with open(out, "wb") as f:
    f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(blob)))
    f.write(struct.pack("<II", len(text), 0x4E4F534A) + text)
    f.write(struct.pack("<II", len(blob), 0x004E4942) + blob)
print(f"{out}: {len(body['indices']) // 3} triangles, {len(blob)} bytes of data")
