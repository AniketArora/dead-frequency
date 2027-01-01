# Builds Station 07's common dead: an infected technician in torn coveralls.
# The body is modelled here from primitives and sculpted in code, so it is original to this project.
# It is fitted to the 17-joint humanoid rig that the game's clips drive, and the clips stay as they are.
#
# Usage: blender -b -P scripts/make_walker.py -- <rig.glb> <out-dir> [triangles]
# Writes <out-dir>/walker.json (skinned arrays in glTF axes) and <out-dir>/walker.png (colour with baked occlusion).
# scripts/splice-body.py then puts them into the rig's GLB.
import bpy, bmesh, sys, json, math
from mathutils import Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
rig_file, out_dir = argv[0], argv[1]
TRIANGLES = int(argv[2]) if len(argv) > 2 else 4200
TEXTURE = 1024
# Shading only: the game dresses the walker in a shader (src/outfits.ts). Pass --colour for a painted body.
SHADE = "--colour" not in argv

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=rig_file)
rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
for o in list(bpy.context.scene.objects):
    if o.type != "ARMATURE":
        bpy.data.objects.remove(o)
rig.animation_data.action = None
for pb in rig.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0)
    pb.location = (0, 0, 0)
bpy.context.view_layer.update()
joint = {b.name: (rig.matrix_world @ b.head_local).copy() for b in rig.data.bones}

# ---------------------------------------------------------------- skin-modifier armature
# Blender axes: x to the body's left, -y forward, z up.
verts, edges, radii = [], [], []
def v(p, rx, ry=None):
    verts.append(Vector(p)); radii.append((rx, ry if ry is not None else rx)); return len(verts) - 1
def chain(*ids):
    for a, b in zip(ids, ids[1:]): edges.append((a, b))

pelvis = v((0, .02, .87), .150, .112)
belly = v((0, .02, 1.0), .132, .094)
ribs = v((0, .006, 1.15), .158, .108)
chest = v((0, -.004, 1.29), .182, .12)
yoke = v((0, .014, 1.41), .16, .1)
neck0 = v((0, .004, 1.50), .066, .062)
neck1 = v((0, -.016, 1.585), .054, .052)
chain(pelvis, belly, ribs, chest, yoke, neck0, neck1)
for s in (1, -1):
    side = "Left" if s > 0 else "Right"
    ua, la, hd = joint[side + "UpperArm"], joint[side + "LowerArm"], joint[side + "Hand"]
    trap = v((s * .085, .022, 1.47), .055, .05)
    chain(yoke, trap, neck0)
    shoulder = v((s * .18, .028, 1.40), .074, .07)
    arm = v((ua.x, ua.y, ua.z), .056, .052)
    bicep = v((ua.lerp(la, .5)), .054, .05)
    elbow = v((la.x, la.y, la.z), .038, .036)
    fore = v((la.lerp(hd, .45)), .036, .03)
    wrist = v((hd.x, hd.y, hd.z), .026, .021)
    palm = v((hd.x + s * .006, hd.y - .016, hd.z - .05), .034, .016)
    chain(yoke, shoulder, arm, bicep, elbow, fore, wrist, palm)
    # Long, hooked fingers: the silhouette of a reaching hand at range.
    for k, (dx, length) in enumerate(((-.022, .1), (-.007, .112), (.008, .106), (.022, .088))):
        knuckle = v((hd.x + s * (.006 + dx * .9), hd.y - .032, hd.z - .08), .0105)
        mid = v((hd.x + s * (.006 + dx * 1.05), hd.y - .062, hd.z - .08 - length * .55), .009)
        tip = v((hd.x + s * (.006 + dx * 1.1), hd.y - .075, hd.z - .08 - length), .0065)
        chain(palm, knuckle, mid, tip)
    thumb0 = v((hd.x - s * .014, hd.y - .038, hd.z - .035), .012)
    thumb1 = v((hd.x - s * .024, hd.y - .078, hd.z - .08), .009)
    chain(palm, thumb0, thumb1)
    ul, ll, ft = joint[side + "UpperLeg"], joint[side + "LowerLeg"], joint[side + "Foot"]
    hip = v((ul.x, ul.y, ul.z + .01), .092, .095)
    thigh = v((ul.lerp(ll, .45)), .084, .086)
    knee = v((ll.x, ll.y, ll.z), .066, .068)
    calf = v((ll.lerp(ft, .35) + Vector((0, .01, 0))), .066, .07)
    shin = v((ll.lerp(ft, .72)), .068, .07)
    ankle = v((ft.x, ft.y, ft.z + .02), .072, .074)
    heel = v((ft.x, ft.y + .035, .05), .05, .046)
    boot = v((ft.x, ft.y - .01, .1), .05, .052)
    chain(ankle, boot)
    ball = v((ft.x + s * .006, ft.y - .11, .045), .052, .042)
    toe = v((ft.x + s * .01, ft.y - .17, .035), .042, .032)
    chain(pelvis, hip, thigh, knee, calf, shin, ankle, heel)
    chain(boot, ball, toe)

mesh = bpy.data.meshes.new("skin")
mesh.from_pydata([tuple(p) for p in verts], edges, [])
body = bpy.data.objects.new("walker-high", mesh)
bpy.context.scene.collection.objects.link(body)
skin = body.modifiers.new("skin", "SKIN")
for i, r in enumerate(radii):
    body.data.skin_vertices[0].data[i].radius = r
body.data.skin_vertices[0].data[pelvis].use_root = True
sub = body.modifiers.new("sub", "SUBSURF"); sub.levels = 2

# The skull: a long, narrow sphere, with the jaw hung below and in front.
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=1, location=(0, -.03, 1.70))
skull = bpy.context.object
skull.scale = (.082, .1, .1)
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1, location=(0, .0, 1.725))
cranium = bpy.context.object
cranium.scale = (.078, .085, .085)
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1, location=(0, -.088, 1.575))
chin = bpy.context.object
chin.scale = (.03, .028, .026)
ears = []
for s in (1, -1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1, location=(s * .082, -.02, 1.685))
    ear = bpy.context.object; ear.scale = (.012, .022, .03); ears.append(ear)
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1, location=(0, -.06, 1.606))
jaw = bpy.context.object
jaw.scale = (.064, .06, .052)
jaw.rotation_euler = (math.radians(-18), 0, 0)
for o in (body, skull, jaw, cranium, chin, *ears):
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.convert(target="MESH")
bpy.ops.object.join()
remesh = body.modifiers.new("remesh", "REMESH")
remesh.mode = "VOXEL"; remesh.voxel_size = .0055; remesh.use_smooth_shade = True
bpy.ops.object.modifier_apply(modifier="remesh")

# ---------------------------------------------------------------- sculpting in code
def bell(*d):
    return math.exp(-sum(x * x for x in d))
def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t)

# Which parts are bare skin, and which are torn coverall. Noise ragged the tear edges.
def bare(p):
    x, y, z = p
    if z > 1.49: return 1.0                              # neck and head
    ax = abs(x)
    if ax > .3 and z < .86: return 1.0                  # hands
    tear = noise.noise(Vector((x * 9, y * 9, z * 9))) * .5 + noise.noise(Vector((x * 31, y * 31, z * 31))) * .18
    if x > .2 and z < 1.36 + tear * .05: return 1.0     # the left sleeve is gone at the shoulder
    if ax > .26 and z < .99 + tear * .12: return 1.0    # the right one is torn back above the wrist
    chest_rip = bell((x - .03) / .11, (z - 1.24) / .14) * (1 if y < .03 else .25)
    if chest_rip + tear * .35 > .55: return 1.0         # the coverall ripped open over the ribs
    if ax < .26 and .2 < z < .42 and y < 0 and noise.noise(Vector((x * 14 + 3, 0, z * 14))) > .12: return 1.0  # shin through torn trousers
    return 0.0

bm = bmesh.new(); bm.from_mesh(body.data)
bm.normal_update()
skin_mask = {}
for vert in bm.verts:
    p = vert.co.copy(); n = vert.normal.copy(); x, y, z = p; ax = abs(x)
    b = bare(p); skin_mask[vert.index] = b
    push = 0.0
    if z > 1.55:
        front = smooth(-.03, -.11, y)
        push -= .016 * bell((ax - .045) / .022, (z - 1.688) / .018) * front        # eye sockets
        push += .007 * bell((ax - .046) / .04, (z - 1.712) / .012) * front         # brow ridge
        push -= .011 * bell((ax - .064) / .02, (z - 1.64) / .025) * front         # hollow cheeks
        push += .006 * bell(x / .012, (z - 1.656) / .02) * front                   # nose bridge, the tip rotted away
        push -= .018 * bell(x / .028, (z - 1.595) / .012) * smooth(-.07, -.13, y)   # a slack, open mouth
        push += .004 * bell((ax - .07) / .012, (z - 1.6) / .03) * front           # cheekbones under the skin
        push -= .004 * bell((ax - .09) / .01, (z - 1.636) / .02)                   # sunken temples
    elif z > 1.48:
        push -= .006 * bell((ax - .022) / .01, (z - 1.53) / .04) * smooth(0, -.05, y)  # neck cords
    if b and .98 < z < 1.42 and ax < .2:
        # Ribs that show through drawn skin, curving down and round the flanks.
        arc = z + .16 * (ax / .2) ** 2
        push += .0048 * max(0.0, math.sin(arc * 108)) ** 2 * smooth(1.0, 1.08, z) * (1 - smooth(1.34, 1.42, z)) - .003
        push -= .006 * bell(x / .02, (z - 1.2) / .12) * smooth(0, -.1, y)          # sternum groove
    if b and z < 1.48:
        push -= .002                                                              # skin sits under the cloth
    if not b:
        # Coverall: loose, with folds that pull across the joints and hang from the belt.
        fold = noise.noise(Vector((x * 6, y * 6, z * 22))) * .0045 + noise.noise(Vector((x * 18, y * 18, z * 40))) * .0018
        push += .004 + fold
        push += .006 * bell((z - .99) / .018)                                      # the belt line
        if ax > .25 and z > .95: push += .003 * math.sin(z * 90 + ax * 40)         # sleeve creases
    push += noise.noise(Vector((x * 60, y * 60, z * 60))) * (.0009 if b else .0006)
    vert.co += n * push
bm.to_mesh(body.data); bm.free()

# Colour: mottled grey skin, bruising, veins and blood; dirt-dark coverall with a worn reflective band.
colors = body.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
def mix(a, b, t): return [a[i] + (b[i] - a[i]) * t for i in range(3)]
for vert in body.data.vertices:
    p = vert.co; x, y, z = p; ax = abs(x); b = skin_mask[vert.index]
    n1 = noise.noise(Vector((x * 14, y * 14, z * 14))) * .5 + .5
    n2 = noise.noise(Vector((x * 55, y * 55, z * 55))) * .5 + .5
    if b:
        c = mix([.15, .16, .125], [.25, .24, .19], n1)
        c = mix(c, [.22, .16, .19], smooth(.6, .85, n2) * .5)              # bruising
        c = mix(c, [.14, .17, .2], smooth(.78, .9, noise.noise(Vector((x * 90, y * 20, z * 90))) * .5 + .5) * .6)  # veins
        blood = bell(x / .03, (z - 1.6) / .05) * smooth(-.06, -.12, y) + (1 if ax > .3 and z < .86 else 0) * smooth(.45, .75, n1)
        blood += bell((x - .02) / .09, (z - 1.2) / .1) * smooth(.4, .7, n2) * .8
        c = mix(c, [.2, .025, .02], min(1, blood) * .85)
        hair = smooth(1.72, 1.77, z + .5 * max(0.0, y + .02)) * smooth(.25, .45, noise.noise(Vector((x * 11, y * 11, z * 11))) * .5 + .5)
        c = mix(c, [.03, .028, .025], hair * .9)
        if z > 1.55 and y < -.05:
            c = mix(c, [.05, .04, .04], bell((ax - .045) / .016, (z - 1.688) / .013))  # sockets dark
            c = mix(c, [.03, .012, .012], bell(x / .026, (z - 1.595) / .011))           # mouth
    else:
        c = mix([.04, .045, .03], [.075, .078, .05], n1)
        band = (ax > .25 and abs(z - 1.08) < .018) or (ax < .22 and abs(z - .3) < .02)
        if band: c = mix([.3, .29, .2], c, smooth(.3, .8, n2))            # reflective tape, mostly rubbed off
        if abs(z - .99) < .022: c = [.045, .04, .035]                       # belt
        c = mix(c, [.11, .09, .06], smooth(.55, .9, n2) * .55)             # mud
        c = mix(c, [.16, .03, .025], smooth(.7, .95, noise.noise(Vector((x * 9 + 5, y * 9, z * 9))) * .5 + .5) * .7)  # old blood
        if z < .09: c = [.05, .045, .04]                                   # boots
    if SHADE:
        # The game paints the clothes and the face itself, and reads this map only for its shading.
        # Keep the hue out and the brightness where the shader expects cloth to sit.
        lum = .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
        c = [.17 * (.82 + .36 * n2) * min(1.3, .45 + lum * (3 if b else 9))] * 3
    colors.data[vert.index].color = (*c, 1)

# ---------------------------------------------------------------- the game mesh
high = body
bpy.ops.object.select_all(action="DESELECT")
high.select_set(True); bpy.context.view_layer.objects.active = high
bpy.ops.object.duplicate()
low = bpy.context.object; low.name = "walker"
dec = low.modifiers.new("dec", "DECIMATE"); dec.ratio = TRIANGLES / max(1, len(low.data.polygons) * 2)
bpy.ops.object.modifier_apply(modifier="dec")
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.quads_convert_to_tris()
bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.006)
bpy.ops.object.mode_set(mode="OBJECT")
for poly in low.data.polygons: poly.use_smooth = True
low.data.color_attributes.remove(low.data.color_attributes["Col"])

# Bake colour and occlusion from the sculpt onto the game mesh. This build's Cycles bakes black,
# so the transfer is done here: occlusion is ray-cast at each sculpt vertex, and each texel takes
# the colour of the nearest sculpt points.
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
hm = high.data
count = len(hm.vertices)
hp = np.array([v.co[:] for v in hm.vertices]); hn = np.array([v.normal[:] for v in hm.vertices])
hc = np.array([colors.data[i].color[:3] for i in range(count)])
tree = BVHTree.FromObject(high, bpy.context.evaluated_depsgraph_get())
golden = math.pi * (3 - math.sqrt(5))
dirs = [Vector((math.cos(i * golden) * math.sqrt(1 - (1 - (i + .5) / 14) ** 2), math.sin(i * golden) * math.sqrt(1 - (1 - (i + .5) / 14) ** 2), 1 - (i + .5) / 14)) for i in range(14)]
ao = np.ones(count)
for i in range(count):
    n = Vector(hn[i]); o = Vector(hp[i]) + n * .003
    q = Vector((0, 0, 1)).rotation_difference(n)
    hits = sum(1 for d in dirs if tree.ray_cast(o, q @ d, .22)[0] is not None)
    ao[i] = 1 - hits / len(dirs)
kd = KDTree(count)
for i in range(count): kd.insert(hp[i], i)
kd.balance()
size = TEXTURE
rgb = np.zeros((size, size, 3)); filled = np.zeros((size, size), bool)
lm = low.data; luv = lm.uv_layers.active.data
lm.calc_loop_triangles()
for tri in lm.loop_triangles:
    uvs = np.array([luv[l].uv[:] for l in tri.loops]) * size - .5
    ps = np.array([lm.vertices[v].co[:] for v in tri.vertices])
    x0, y0 = np.floor(uvs.min(0)).astype(int); x1, y1 = np.ceil(uvs.max(0)).astype(int)
    xs, ys = np.meshgrid(np.arange(max(0, x0), min(size, x1 + 1)), np.arange(max(0, y0), min(size, y1 + 1)))
    if not xs.size: continue
    (ax_, ay), (bx, by), (cx, cy) = uvs
    det = (by - cy) * (ax_ - cx) + (cx - bx) * (ay - cy)
    if abs(det) < 1e-12: continue
    l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / det
    l2 = ((cy - ay) * (xs - cx) + (ax_ - cx) * (ys - cy)) / det
    l3 = 1 - l1 - l2
    inside = (l1 >= -.02) & (l2 >= -.02) & (l3 >= -.02)
    for px, py, a, b, c in zip(xs[inside], ys[inside], l1[inside], l2[inside], l3[inside]):
        point = ps[0] * a + ps[1] * b + ps[2] * c
        total, acc = 0.0, np.zeros(3)
        for co, idx, dist in kd.find_n(point, 4):
            w = 1 / (dist + .002); total += w; acc += w * hc[idx] * (.2 + .8 * ao[idx])
        rgb[py, px] = acc / total; filled[py, px] = True
# Grow each island's edge outward so filtering never reaches the black between islands.
for _ in range(10):
    grow = np.zeros_like(rgb); hits = np.zeros((size, size))
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        sh = np.roll(np.roll(filled, dy, 0), dx, 1); sc = np.roll(np.roll(rgb, dy, 0), dx, 1)
        grow += sc * sh[..., None]; hits += sh
    new = (~filled) & (hits > 0)
    rgb[new] = grow[new] / hits[new][:, None]; filled |= new
srgb = np.where(rgb > .0031308, 1.055 * np.power(np.clip(rgb, 0, 1), 1 / 2.4) - .055, 12.92 * rgb)
pixels = np.concatenate([srgb, np.ones((size, size, 1))], 2).astype(np.float32)
final = bpy.data.images.new("walker", size, size)
final.pixels.foreach_set(pixels.ravel())
final.filepath_raw = f"{out_dir}/walker.png"; final.file_format = "PNG"; final.save()
print("baked", count, "sculpt vertices, occlusion mean", round(float(ao.mean()), 3))

# ---------------------------------------------------------------- weights
# The rig's bones all point up, as glTF left them. Weigh against a copy whose bones run joint to joint.
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.object.duplicate()
guide = bpy.context.object
bpy.ops.object.mode_set(mode="EDIT")
eb = guide.data.edit_bones
child = {"Hips": "Spine", "Spine": "Chest", "Chest": "Neck", "Neck": "Head"}
for s in ("Left", "Right"):
    child.update({s + "UpperArm": s + "LowerArm", s + "LowerArm": s + "Hand", s + "UpperLeg": s + "LowerLeg", s + "LowerLeg": s + "Foot"})
for b in eb:
    if b.name in child: b.tail = eb[child[b.name]].head.copy()
eb["Head"].tail = eb["Head"].head + Vector((0, -.01, .19))
for s, sx in (("Left", 1), ("Right", -1)):
    eb[s + "Hand"].tail = eb[s + "Hand"].head + Vector((sx * .01, -.05, -.16))
    eb[s + "Foot"].tail = Vector((eb[s + "Foot"].head.x, -.15, .03))
    eb[s + "UpperLeg"].head = eb[s + "UpperLeg"].head + Vector((0, 0, .04))
# Hips reach down into the pelvis, so the seat and groin follow it.
eb["Hips"].head = eb["Hips"].head + Vector((0, 0, -.06))
for b in eb: b.use_connect = False
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.object.select_all(action="DESELECT")
low.select_set(True); guide.select_set(True); bpy.context.view_layer.objects.active = guide
bpy.ops.object.parent_set(type="ARMATURE_AUTO")

# ---------------------------------------------------------------- export arrays in glTF axes
dg = bpy.context.evaluated_depsgraph_get()
m = low.data
m.calc_loop_triangles()
uv = m.uv_layers.active.data
names = [b.name for b in rig.data.bones]
groups = {g.index: g.name for g in low.vertex_groups}
# Split vertices only where UVs disagree.
key_to_index, positions, normals, uvs, joints, weights, indices = {}, [], [], [], [], [], []
for tri in m.loop_triangles:
    for li in tri.loops:
        vi = m.loops[li].vertex_index
        u, w = uv[li].uv
        key = (vi, round(u, 5), round(w, 5))
        if key not in key_to_index:
            vert = m.vertices[vi]
            key_to_index[key] = len(positions)
            co, no = vert.co, vert.normal
            positions.append([co.x, co.z, -co.y]); normals.append([no.x, no.z, -no.y]); uvs.append([u, 1 - w])
            infl = sorted(((g.weight, groups[g.group]) for g in vert.groups if g.weight > .001 and groups[g.group] in names), reverse=True)[:4]
            if not infl: infl = [(1.0, "Hips")]
            total = sum(w for w, _ in infl)
            joints.append([names.index(n) for _, n in infl] + [0] * (4 - len(infl)))
            weights.append([w / total for w, _ in infl] + [0] * (4 - len(infl)))
        indices.append(key_to_index[key])
json.dump({"joints": names, "positions": positions, "normals": normals, "uvs": uvs, "skin": joints, "weights": weights, "indices": indices},
          open(f"{out_dir}/walker.json", "w"))
print(f"walker: {len(indices) // 3} triangles, {len(positions)} vertices")
