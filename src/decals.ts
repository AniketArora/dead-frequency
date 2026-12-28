import * as THREE from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { attribute, length, mx_noise_float, smoothstep, uv, vec3 } from "three/tsl";
import { Batch } from "./batch";

export type Floor = (x: number, z: number) => number;

/** A square on the ground, tipped to lie along the slope. `play` is the slope both ways, a seed and how solid it is. */
export function slopePaint(blending: THREE.Blending, fog = false) {
  const at = attribute("at", "vec4"), play = attribute("play", "vec4"), flat = uv().sub(.5).mul(2);
  const material = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending, toneMapped: false, fog,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  material.positionNode = vec3(at.x.add(flat.x.mul(at.w)), at.y.add(flat.x.mul(play.x).add(flat.y.mul(play.y)).mul(at.w)), at.z.add(flat.y.mul(at.w)));
  return { material, flat, out: length(flat), seed: play.z, solid: play.w };
}

/** The slope under a patch of ground, as metres of rise for each metre along x and z. */
export function slopeAt(floor: Floor, x: number, z: number, wide: number): [number, number] {
  return [(floor(x + wide, z) - floor(x - wide, z)) / (2 * wide), (floor(x, z + wide) - floor(x, z - wide)) / (2 * wide)];
}

const LAST = 8;

/** What the dead leave on the ground. It dries up after a few seconds, so old fights do not cover new warnings. */
export class Stains {
  private batch: Batch;
  private marks: { x: number; y: number; z: number; r: number; slope: [number, number]; seed: number; age: number; tint: THREE.Color }[] = [];

  constructor(scene: THREE.Object3D, private limit = 72) {
    const { material, flat, out, seed, solid } = slopePaint(THREE.NormalBlending, true);
    const ragged = out.add(mx_noise_float(vec3(flat.mul(2.1), seed)).mul(.42)).add(mx_noise_float(vec3(flat.mul(6), seed.add(9))).mul(.16));
    material.colorNode = attribute("tint", "vec4").rgb;
    material.opacityNode = smoothstep(.72, .5, ragged).mul(solid);
    this.batch = new Batch(scene, new THREE.PlaneGeometry(1, 1), material, limit, ["at", "play", "tint"]);
  }

  clear() {
    this.marks.length = 0;
  }

  add(floor: Floor, x: number, z: number, r: number, color: number) {
    if (this.marks.length === this.limit) this.marks.shift();
    this.marks.push({ x, y: floor(x, z) + .045, z, r, slope: slopeAt(floor, x, z, r * .6), seed: Math.random() * 40, age: 0, tint: new THREE.Color(color) });
  }

  update(dt: number) {
    this.batch.begin();
    while (this.marks.length && this.marks[0].age > LAST) this.marks.shift();
    for (const m of this.marks) {
      m.age += dt;
      const spread = 1 - (1 - Math.min(1, m.age / .5)) ** 3;
      this.batch.add([m.x, m.y, m.z, m.r * (.45 + .55 * spread)], [...m.slope, m.seed, .78 * Math.min(1, m.age * 5) * Math.min(1, Math.max(0, LAST - m.age) / 2.5)], [m.tint.r, m.tint.g, m.tint.b, 1]);
    }
    this.batch.end();
  }
}
