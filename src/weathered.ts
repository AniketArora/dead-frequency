import * as THREE from "three";
import { MeshStandardNodeMaterial, type Node } from "three/webgpu";
import { bumpMap, float, mix, normalWorld, positionWorld, smoothstep, texture, vec3 } from "three/tsl";
import { outdoorProbe, poolSheen, yardLamps } from "./local-light";

let grit: THREE.DataTexture | undefined;

/** Tileable value noise: red is fine grit, green broad blotches, blue a mid scale for streaks. */
function gritTexture() {
  if (grit) return grit;
  const size = 128, pixels = new Uint8Array(size * size * 4);
  let state = 70913;
  const roll = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const lattice = (cells: number) => {
    const values = Array.from({ length: cells * cells }, roll);
    return (x: number, y: number) => {
      const fx = x / size * cells, fy = y / size * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const at = (i: number, j: number) => values[((j % cells) * cells) + (i % cells)];
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const top = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx;
      const bottom = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
      return top * (1 - sy) + bottom * sy;
    };
  };
  const fine = lattice(64), mid = lattice(16), broad = lattice(4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = fine(x, y) * .7 + roll() * .3;
    pixels.set([r * 255, (broad(x, y) * .75 + mid(x, y) * .25) * 255, mid(x, y) * 255, 255], (y * size + x) * 4);
  }
  grit = new THREE.DataTexture(pixels, size, size);
  grit.wrapS = grit.wrapT = THREE.RepeatWrapping;
  grit.generateMipmaps = true;
  grit.minFilter = THREE.LinearMipmapLinearFilter;
  grit.magFilter = THREE.LinearFilter;
  grit.needsUpdate = true;
  return grit;
}

/** The grit texture laid on from three sides by world position, so it needs no UVs and never stretches. */
function triplanar(scale: number): Node<"vec4"> {
  const map = gritTexture();
  const facing = normalWorld.abs().pow(vec3(4));
  const weights = facing.div(facing.x.add(facing.y).add(facing.z));
  const p = positionWorld.mul(scale);
  return texture(map, p.zy).mul(weights.x)
    .add(texture(map, p.xz).mul(weights.y))
    .add(texture(map, p.xy).mul(weights.z)) as Node<"vec4">;
}

/**
 * Turns a flat-colour PBR material into a weathered one: grit and blotches in the colour and roughness, relief in the
 * normal, grime settled near the ground, the outdoor reflection probe and, under rain, glossy wet upper faces.
 * The source's own colour, roughness, metalness and emission stay the base values.
 */
export function weathered(source: THREE.MeshStandardMaterial, wet: boolean): MeshStandardNodeMaterial {
  const node = new MeshStandardNodeMaterial();
  for (const key of ["transparent", "alphaTest", "side", "opacity", "emissiveIntensity", "flatShading", "vertexColors"] as const) {
    (node as any)[key] = (source as any)[key];
  }
  node.name = `${source.name} (weathered)`;
  node.emissive.copy(source.emissive);
  const fine = triplanar(2.1), broad = triplanar(.32);
  const rough = source.roughness ?? .7, metal = source.metalness ?? 0;
  const base = vec3(source.color.r, source.color.g, source.color.b);
  // Dirt splashes up the bottom half metre, and the blotches break up large flat faces.
  const grime = float(1).sub(smoothstep(0, .9, positionWorld.y)).mul(.28);
  const blotch = broad.g.sub(.5);
  const tone = float(1).add(blotch.mul(.34)).add(fine.r.sub(.5).mul(.12)).sub(grime);
  let color: Node<"vec3"> = base.mul(tone);
  let roughness: Node<"float"> = float(rough).add(fine.r.sub(.5).mul(.22)).add(blotch.mul(.18)).add(grime.mul(.3));
  if (wet) {
    const film = normalWorld.y.max(0).mul(.7).add(broad.b.mul(.12)).saturate();
    color = color.mul(film.mul(-.18).add(1));
    roughness = mix(roughness, float(.12), film.mul(.75));
  }
  node.colorNode = color;
  node.roughnessNode = roughness.clamp(.05, 1);
  // The baked lamp pools glint on it too, where the yard has them.
  node.emissiveNode = vec3(source.emissive.r, source.emissive.g, source.emissive.b).mul(source.emissiveIntensity ?? 1)
    .add(poolSheen(normalWorld, node.roughnessNode as Node<"float">, float(metal).mul(.5).add(.04), yardLamps()));
  node.metalnessNode = float(metal).mul(fine.r.mul(.3).add(.85)).clamp(0, 1);
  node.normalNode = bumpMap(fine.r.mul(.55).add(broad.b.mul(.45)), float(.025));
  node.envMap = outdoorProbe();
  node.envMapIntensity = .35;
  return node;
}

/** Only plain factor materials gain detail: anything that ships with texture maps keeps what the artist painted. */
export const weatherable = (material: THREE.Material): material is THREE.MeshStandardMaterial =>
  (material as THREE.MeshStandardMaterial).isMeshStandardMaterial === true && !(material as any).isNodeMaterial &&
  !(material as THREE.MeshStandardMaterial).map && !(material as THREE.MeshStandardMaterial).normalMap;
