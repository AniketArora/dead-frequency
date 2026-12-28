import { execFileSync } from "node:child_process";
import { MeshoptSimplifier } from "meshoptimizer";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

mkdirSync("public/models/runtime", { recursive: true });
for (const [model, ratio] of Object.entries({ zombie: 0.1, zribcage: 0.25, trooper: 0.28, relay: 0.13, chest: 0.3 })) {
  execFileSync("gltfpack", [
    "-i", `public/models/${model}.glb`, "-o", `public/models/runtime/${model}.glb`,
    "-si", String(ratio), "-sa", "-noq", "-kn", "-v",
  ], { stdio: "inherit" });
}

for (const model of [
  "yard_container", "yard_gatepost", "yard_barricade", "dune_sandbag", "dune_barrier",
  "dune_aqueduct", "dune_cactus", "fog_fence", "fog_gravecluster", "fog_cryptdoor",
  "fog_deadpine", "fog_lantern",
]) {
  execFileSync("gltfpack", [
    "-i", `public/models/${model}.glb`, "-o", `public/models/runtime/${model}.glb`,
    "-si", "0.55", "-sa", "-noq", "-mm",
  ], { stdio: "inherit" });
}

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
