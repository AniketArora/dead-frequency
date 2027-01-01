import * as THREE from "three";
import type { Node, WebGPURenderer } from "three/webgpu";
import { agxToneMapping, luminance, max, min, mix, screenUV, smoothstep, vec3 } from "three/tsl";

/**
 * AgX keeps a dark field readable, but it bleaches anything bright: fire turns cream and a red warning turns pink.
 * This gives strong colours their strength back and leaves greys, skin and sand as they are.
 */
function vivid(color: Node, exposure: Node): Node {
  const flat = vec3(agxToneMapping(color, exposure) as Node<"vec3">).toVar();
  const chroma = max(flat.x, flat.y, flat.z).sub(min(flat.x, flat.y, flat.z)), grey = vec3(luminance(flat));
  const rich = flat.sub(grey).mul(smoothstep(.1, .45, chroma).mul(.42).add(1)).add(grey).clamp().toVar();
  // Night grade: a filmic toe pulls AgX's lifted blacks down, shadows lean blue-green and lit areas stay warm.
  const l = luminance(rich);
  // Surfaces that only the moon reaches sink, while lamp pools, fire and signals keep their level.
  const pools = rich.mul(smoothstep(.12, .78, l).mul(.5).add(.5));
  const toe = mix(pools, pools.mul(pools).mul(pools.mul(-2).add(3)), .38);
  const split = toe.add(vec3(-.008, .002, .01).mul(smoothstep(.35, 0, l))).add(vec3(.012, .004, -.012).mul(smoothstep(.4, .9, l)));
  // A soft lens falloff keeps attention in the centre where the fight is.
  const edge = screenUV.sub(.5).mul(vec3(1.25, 1, 0).xy).length();
  return split.mul(smoothstep(.95, .38, edge).mul(.3).add(.7)).clamp();
}

export function gradeWith(renderer: WebGPURenderer, exposure: number) {
  renderer.library.addToneMapping(vivid, THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = exposure;
}
