import * as THREE from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";

/** Bake the upper hemisphere once. Sampling on the sphere keeps the panorama seamless. */
export function cloudMask() {
  const width = 384, height = 128;
  const pixels = new Uint8Array(width * height);
  const noise = new ImprovedNoise();
  const smooth = THREE.MathUtils.smoothstep;
  const dx = new Float32Array(width), dz = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const angle = ((x + .5) / width - .5) * 2 * Math.PI;
    dx[x] = Math.sin(angle);
    dz[x] = Math.cos(angle);
  }
  for (let y = 0; y < height; y++) {
    const up = y / (height - 1);
    const radius = Math.sqrt(1 - up * up) * 6;
    const fade = 255 * smooth(up, .02, .23);
    for (let x = 0; x < width; x++) {
      const cloud = noise.noise(dx[x] * radius, up * 19, dz[x] * radius) * .5 + .5;
      pixels[y * width + x] = Math.round(fade * smooth(cloud, .42, .77));
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RedFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
