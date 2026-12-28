import * as THREE from "three";
import type { Node, WebGPURenderer } from "three/webgpu";
import { agxToneMapping, luminance, max, min, smoothstep, vec3 } from "three/tsl";

/**
 * AgX keeps a dark field readable, but it bleaches anything bright: fire turns cream and a red warning turns pink.
 * This gives strong colours their strength back and leaves greys, skin and sand as they are.
 */
function vivid(color: Node, exposure: Node): Node {
  const flat = vec3(agxToneMapping(color, exposure) as Node<"vec3">).toVar();
  const chroma = max(flat.x, flat.y, flat.z).sub(min(flat.x, flat.y, flat.z)), grey = vec3(luminance(flat));
  return flat.sub(grey).mul(smoothstep(.1, .45, chroma).mul(.42).add(1)).add(grey).clamp();
}

export function gradeWith(renderer: WebGPURenderer, exposure: number) {
  renderer.library.addToneMapping(vivid, THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = exposure;
}
