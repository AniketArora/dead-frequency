import * as THREE from "three";
import { diffuseColor, normalWorld, vec3 } from "three/tsl";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { mulberry32 } from "./math";
import { actorPools, outdoorProbe } from "./local-light";
import { blocksFor, obstructed, yardPlan } from "./sim/yard";

export type Piece = { name: string; x: number; z: number; yaw: number; y?: number; roll?: number };
type Cluster = (at: (along: number, out: number) => [number, number], yaw: number, random: () => number) => Piece[];

// Each cluster is laid out in the wall's frame: `along` the face and `out` from it.
const CLUSTERS: Cluster[] = [
  (at, yaw, r) => [
    { name: "drum_hazard", ...xz(at(0, .32)), yaw: r() * 6 },
    { name: r() < .5 ? "drum_blue" : "drum_hazard", ...xz(at(.66, .36)), yaw: r() * 6 },
    { name: "drum_blue", ...xz(at(.2, 1.1)), yaw: yaw + 1.2, roll: Math.PI / 2, y: .31 },
  ],
  (at, yaw, r) => [
    { name: "crate_military", ...xz(at(0, .3)), yaw: yaw + (r() - .5) * .2 },
    { name: "crate_military", ...xz(at(.04, .3)), yaw: yaw + (r() - .5) * .3, y: .26 },
    { name: "ammo_box", ...xz(at(.62, .3)), yaw: yaw + 1.57 + r() * .4 },
    { name: "jerrycan", ...xz(at(-.62, .3)), yaw: yaw + r() * .5 },
  ],
  (at, yaw, r) => [
    { name: "generator", ...xz(at(0, .45)), yaw: yaw + (r() - .5) * .4 },
    { name: "jerrycan", ...xz(at(.7, .32)), yaw: yaw + .3 },
    { name: "jerrycan", ...xz(at(.95, .5)), yaw: yaw - .9 },
  ],
  (at, yaw, r) => [
    { name: "trashbag", ...xz(at(0, .34)), yaw: r() * 6 },
    { name: "trashbag", ...xz(at(.5, .5)), yaw: r() * 6 },
    { name: "tyre", ...xz(at(-.75, .4)), yaw: r() * 6, roll: Math.PI / 2, y: .08 },
    { name: "tyre", ...xz(at(-.78, .4)), yaw: r() * 6, roll: Math.PI / 2, y: .24 },
  ],
  (at, yaw) => [
    { name: "barrier_concrete", ...xz(at(-.85, .32)), yaw },
    { name: "barrier_concrete", ...xz(at(.85, .3)), yaw: yaw + .05 },
  ],
  (at, yaw, r) => [
    { name: "propane", ...xz(at(0, .28)), yaw: r() * 6 },
    { name: "propane", ...xz(at(.4, .3)), yaw: r() * 6 },
    { name: "crate_military", ...xz(at(-.6, .3)), yaw: yaw + .1 },
  ],
];
function xz([x, z]: [number, number]) { return { x, z }; }

/** Clutter against the Station 07 walls: where it can't block a lane, but still catches the lamp pools. */
export function yardClutter(avoid: { x: number; z: number }[], seed: number): Piece[] {
  const random = mulberry32(7007 + seed * 7919), pieces: Piece[] = [];
  const generated = !!yardPlan();
  for (const b of blocksFor("yard")) {
    if (b.kind !== "wall" || (!generated && Math.max(Math.abs(b.x), Math.abs(b.z)) > 62)) continue;
    if (!generated && Math.abs(b.z - 12) < 1 && Math.abs(b.x) < 16) continue;
    const alongX = b.width > b.depth, length = Math.max(b.width, b.depth), thick = Math.min(b.width, b.depth) / 2;
    for (const face of [-1, 1]) {
      const slots = Math.max(1, Math.floor(length / 7));
      for (let i = 0; i < slots; i++) {
        if (random() < .3) continue;
        const t = ((i + .5) / slots - .5) * length + (random() - .5) * 2;
        // The wall's frame: along runs with the face, out points away from it.
        const at = (along: number, out: number): [number, number] => alongX
          ? [b.x + t + along, b.z + face * (thick + out)]
          : [b.x + face * (thick + out), b.z + t + along];
        const [cx, cz] = at(0, 0);
        if (avoid.some(p => (p.x - cx) ** 2 + (p.z - cz) ** 2 < 16)) continue;
        // Nor against this run's containers and barriers, where it would fill the last gap.
        const [ox, oz] = at(0, 1.1);
        if (obstructed(ox, oz, .8)) continue;
        const yaw = alongX ? (face > 0 ? 0 : Math.PI) : (face > 0 ? Math.PI / 2 : -Math.PI / 2);
        pieces.push(...CLUSTERS[Math.floor(random() * CLUSTERS.length)](at, yaw, random));
      }
    }
  }
  return pieces;
}

const surfaces = new Map<THREE.Material, THREE.Material>();
/** Scanned PBR surfaces, plus the Station 07 lamp pools the scene lights can't carry. Glass glows as a lit lens. */
export function propSurface(source: THREE.Material) {
  let material = surfaces.get(source);
  if (material) return material;
  const src = source as THREE.MeshStandardMaterial;
  const node = new MeshStandardNodeMaterial();
  for (const key of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "roughness", "metalness", "transparent", "alphaTest", "side", "opacity"] as const) {
    (node as any)[key] = (src as any)[key];
  }
  node.color.copy(src.color);
  node.envMap = outdoorProbe();
  node.envMapIntensity = .7;
  const pools = diffuseColor.rgb.mul(actorPools(normalWorld.y)).mul(.85);
  node.emissiveNode = /glass/i.test(src.name) ? vec3(2.6, 2.1, 1.5) : pools;
  node.name = `${src.name} (Station 07)`;
  surfaces.set(source, node);
  return node;
}
