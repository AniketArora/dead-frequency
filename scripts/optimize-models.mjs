import { execFileSync } from "node:child_process";

import { mkdirSync } from "node:fs";

mkdirSync("public/models/runtime", { recursive: true });
for (const [model, ratio] of Object.entries({ zribcage: 0.25, trooper: 0.28, relay: 0.13, chest: 0.3 })) {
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

// The common dead are built by scripts/build-walker.sh, which also writes their distant triangle list.
