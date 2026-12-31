import * as THREE from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";

/** Bake the upper hemisphere once. Sampling on the sphere keeps the panorama seamless. */
export function cloudMask() {
  const width = 1024, height = 256;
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
      let cloud = .5;
      for (let scale = 1; scale <= 16; scale *= 2) {
        cloud += noise.noise(dx[x] * radius * scale, up * 19 * scale, dz[x] * radius * scale) * .52 / scale;
      }
      pixels[y * width + x] = Math.round(fade * smooth(cloud, .42, .77));
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RedFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
