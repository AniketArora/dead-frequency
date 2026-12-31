import * as THREE from "three";
import { cameraPosition, cubeTexture, float, normalize, positionWorld, reflect, texture, uniform, vec2 } from "three/tsl";
import type { Node } from "three/webgpu";

const amber = [.48, .17, .044] as const;
const teal = [.035, .32, .35] as const;
const red = [.47, .075, .029] as const;
const gate = {
  center: 12, span: 36,
  boxes: [
    { x: 0, z: 12, halfX: 4.65, halfZ: .85 },
    ...[-1, 1].flatMap(side => [
      { x: side * 4.7, z: 12, halfX: .65, halfZ: 1.1 },
      { x: side * 5, z: 19, halfX: .62, halfZ: 5 },
      { x: side * 10, z: 12, halfX: 5.35, halfZ: .5 },
    ]),
  ],
  lamps: [-1, 1].flatMap(side => [
    { x: side * 3.9, z: 10.1, reach: 5.8, color: amber },
    { x: side * 4.3, z: 16.4, reach: 3.6, color: red },
    { x: side * 4.3, z: 21.3, reach: 3.2, color: amber },
  ]),
};
const lab = {
  center: 0, span: 34,
  boxes: [
    { x: 0, z: 16.1, halfX: 16, halfZ: .65 },
    { x: 0, z: -16.1, halfX: 16, halfZ: .65 },
    ...[-1, 1].flatMap(side => [
      { x: side * 15.9, z: 0, halfX: .65, halfZ: 16 },
      { x: side * 3.15, z: side < 0 ? 9.6 : 8.9, halfX: 1.23, halfZ: 1.14 },
    ]),
  ],
  lamps: [
    { x: -3.1, z: 8.4, reach: 6.7, color: teal },
    { x: 3.1, z: 7.8, reach: 5.2, color: teal },
    { x: 5.4, z: 4.2, reach: 6, color: red },
    { x: -4.4, z: 14.8, reach: 5.4, color: teal },
    { x: .6, z: 14.4, reach: 5.1, color: red },
  ],
};

const maps = new Map<boolean, THREE.DataTexture>();

function accumulateLamps(out: THREE.Color, lamps: typeof lab.lamps | typeof gate.lamps, x: number, z: number) {
  for (const lamp of lamps) {
    const t = Math.max(0, 1 - ((x - lamp.x) ** 2 + (z - lamp.z) ** 2) / lamp.reach ** 2);
    out.r += lamp.color[0] * t * t;
    out.g += lamp.color[1] * t * t;
    out.b += lamp.color[2] * t * t;
  }
}

// Average a small patch of illuminated floor beneath the operator once per frame.
export function floorBounce(out: THREE.Color, interior: boolean, x: number, z: number) {
  const lamps = interior ? lab.lamps : gate.lamps;
  out.setRGB(0,0,0);
  for (const side of [-1,1]) {
    accumulateLamps(out, lamps, x + side, z);
    accumulateLamps(out, lamps, x, z + side);
  }
  return out.multiplyScalar((interior ? .34 : .24) / 4);
}

function bakeLightmap(interior: boolean) {
  const { center, span, boxes, lamps } = interior ? lab : gate;
  const size = 128;
  const light = new THREE.Color();
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 1; row < size - 1; row++) for (let col = 1; col < size - 1; col++) {
    const x = ((col + .5) / size - .5) * span;
    const z = center + ((row + .5) / size - .5) * span;
    const index = (row * size + col) * 4;
    const fade = Math.min(1, Math.min(row, col, size - 1 - row, size - 1 - col) / 8);
    let occlusion = 0;
    for (const box of boxes) {
      const dx = Math.max(0, Math.abs(x - box.x) - box.halfX);
      const dz = Math.max(0, Math.abs(z - box.z) - box.halfZ);
      occlusion = Math.max(occlusion, Math.exp(-(dx * dx + dz * dz) / 1.35));
    }
    accumulateLamps(light.setRGB(0,0,0), lamps, x, z);
    pixels[index] = 255 * Math.min(1, light.r * fade);
    pixels[index + 1] = 255 * Math.min(1, light.g * fade);
    pixels[index + 2] = 255 * Math.min(1, light.b * fade);
    pixels[index + 3] = 255 * occlusion * fade;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.name = interior ? "Research Lab lightmap" : "Station 07 checkpoint lightmap";
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function localLight(interior: boolean) {
  const { center, span } = interior ? lab : gate;
  let map = maps.get(interior);
  if (!map) maps.set(interior, map = bakeLightmap(interior));
  return texture(map, positionWorld.xz.sub(vec2(0, center)).div(span).add(.5));
}

// A rough reflection bake of the room and gate. Large shapes and practical lights are enough at this probe resolution.
const probes = new Map<boolean, THREE.CubeTexture>();
export const probeStrength = uniform(1);
const probeFaces = [
  (u: number, v: number) => [1, -v, -u], (u: number, v: number) => [-1, -v, u],
  (u: number, v: number) => [u, 1, v], (u: number, v: number) => [u, -1, -v],
  (u: number, v: number) => [u, -v, 1], (u: number, v: number) => [-u, -v, -1],
];

function probeColor(out: THREE.Color, direction: THREE.Vector3, interior: boolean) {
  const { x, y, z } = direction;
  if (interior) {
    out.setRGB(.055, .077, .081).multiplyScalar(y > .5 ? 2 : 1);
    if (z > .3 && Math.abs(x / z) > .25 && Math.abs(x / z) < .66 && y > -.26 && y < .43) {
      out.setRGB(.055, .32, .32);
    }
    if (z > .5 && x > .27 && y > .29 && y < .51) out.setRGB(.58, .12, .047);
    if (y > .46 && Math.abs(x) < .55 && Math.abs(z - .32) < .095) out.setRGB(.64, .75, .69);
  } else {
    const horizon = 1 - Math.abs(y);
    out.setRGB(.19 + .33 * horizon, .23 + .24 * horizon, .28 + .11 * horizon);
    if (y < -.03) out.setRGB(.067, .081, .097);
    if (z > .3 && y > -.03) {
      const height = 3.6 * y / z, across = 3.6 * x / z;
      if (Math.abs(across) < 4.8 && height > 2.4 && height < 3.85) out.setRGB(.34, .15, .068);
      if (Math.abs(Math.abs(across) - 4.6) < 1.6 && height < 4.1) out.setRGB(.15, .18, .19);
      if (Math.abs(Math.abs(across) - 3.9) < .62 && height > 1.7 && height < 2.55) out.setRGB(.87, .55, .28);
    }
  }
}

function reflectionProbe(interior: boolean) {
  const cached = probes.get(interior);
  if (cached) return cached;
  const size = 32;
  const direction = new THREE.Vector3(), color = new THREE.Color();
  const images = probeFaces.map(face => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(size, size);
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      direction.fromArray(face((col + .5) * 2 / size - 1, (row + .5) * 2 / size - 1)).normalize();
      probeColor(color, direction, interior);
      const index = (row * size + col) * 4;
      image.data.set([color.r * 255, color.g * 255, color.b * 255, 255], index);
    }
    context.putImageData(image, 0, 0);
    return canvas;
  });
  const probe = new THREE.CubeTexture(images);
  probe.name = interior ? "Research Lab reflection probe" : "Station 07 reflection probe";
  probe.minFilter = THREE.LinearMipmapLinearFilter;
  probe.generateMipmaps = true;
  probe.needsUpdate = true;
  probes.set(interior, probe);
  return probe;
}

export function localReflection(interior: boolean, normal: Node<"vec3">, mip: Node<"float"> | number) {
  const ray = normalize(positionWorld.sub(cameraPosition));
  return cubeTexture(reflectionProbe(interior), reflect(ray, normal), typeof mip === "number" ? float(mip) : mip).rgb.mul(probeStrength);
}

