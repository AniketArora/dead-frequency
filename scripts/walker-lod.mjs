// Writes the walker's distant triangle list. It shares the near body's skin, UVs and animations.
import { MeshoptSimplifier } from "meshoptimizer";
import { readFileSync, writeFileSync } from "node:fs";

// Save just the distant triangle list. It shares the walker's skin, UVs and animations.
const glb = readFileSync("public/models/runtime/zombie.glb");
const end = 20 + glb.readUInt32LE(12);
const data = JSON.parse(glb.toString("utf8",20,end));
const primitive = data.meshes[0].primitives[0];
function readAttribute(id, ArrayType, components, componentType) {
  const a = data.accessors[id];
  const view = data.bufferViews[a.bufferView];
  if (a.componentType !== componentType || view.byteStride && view.byteStride !== components*ArrayType.BYTES_PER_ELEMENT) {
    throw new Error("Unexpected packed zombie vertex format");
  }
  return new ArrayType(glb.buffer, glb.byteOffset + end + 8 + view.byteOffset + (a.byteOffset ?? 0), a.count*components);
}
const vertices = readAttribute(primitive.attributes.POSITION, Float32Array, 3, 5126);
const indices = readAttribute(primitive.indices, Uint16Array, 1, 5123);
await MeshoptSimplifier.ready;
const [far] = MeshoptSimplifier.simplify(new Uint32Array(indices), vertices, 3, 1800, .04, ["Permissive"]);
writeFileSync("public/models/runtime/zombie-lod.bin", new Uint16Array(far));
