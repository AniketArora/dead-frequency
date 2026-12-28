import * as THREE from "three";
import { lit, Sculpt } from "./sculpt";

const iron = 0x2b343a, steel = 0xaab7ba, wood = 0x8a5a32, black = 0x14191c, brass = 0xc9973f, olive = 0x6d7a48;

/** Built around the middle of each piece, pointing along +z. */
const MODELS = {
  hatchet: () => new Sculpt()
    .bar(wood, [0, -.34, 0], [0, .3, 0], .07).box(black, 0, -.27, 0, .085, .16, .085)
    .taper(steel, 0, .14, .16, [.05, .2], [.05, .3], .24).box(0xe9f3f3, 0, .27, .31, .03, .27, .04, { glow: .5 }).box(iron, 0, .26, -.08, .08, .14, .12),
  disc: () => new Sculpt()
    .tube(iron, 0, 0, 0, .3, .3, .05, {}, 16).ring(0x6ff0ff, 0, 0, 0, .33, .035, { tilt: Math.PI / 2, glow: 2.6 })
    .box(steel, 0, .035, 0, .5, .02, .07).box(steel, 0, .035, 0, .07, .02, .5),
  arrow: () => new Sculpt()
    .bar(0xd9c49a, [0, 0, -.5], [0, 0, .42], .035).lathe(steel, 0, 0, .4, [[.075, 0], [.001, .2]], { tilt: Math.PI / 2 }, 4)
    .box(0xd6ffb4, 0, 0, -.42, .17, .012, .2, { glow: 1.1 }).box(0xd6ffb4, 0, 0, -.42, .012, .17, .2, { glow: 1.1 }),
  rocket: () => new Sculpt()
    .tube(olive, 0, 0, 0, .1, .1, .5, { tilt: Math.PI / 2 }).lathe(0xd9421e, 0, 0, .25, [[.1, 0], [.07, .1], [.001, .2]], { tilt: Math.PI / 2 }, 10)
    .ring(brass, 0, 0, .12, .1, .016).box(iron, 0, 0, -.22, .4, .02, .14).box(iron, 0, 0, -.22, .02, .4, .14)
    .ball(0xffb347, 0, 0, -.3, .09, [1, 1, 1.7], { glow: 4 }, 8),
  dice: () => {
    const die = new Sculpt().box(0xf6f0e2, 0, 0, 0, .36, .36, .36, { glow: .35 });
    for (const s of [-1, 1]) {
      die.box(0xd2203a, s * .185, 0, 0, .012, .1, .1, { glow: 1 });
      for (const t of [-1, 1]) die.box(black, s * .09, .185 * t, t * .09, .08, .012, .08).box(black, s * .09, t * .09, s * .185, .08, .08, .012);
    }
    return die;
  },
  flask: () => new Sculpt()
    .ball(0xa4f03c, 0, -.04, 0, .17, [1, 1, 1], { glow: 1.7 }, 10).tube(0xcfe9d8, 0, .16, 0, .055, .07, .16, { glow: .3 }, 8).tube(wood, 0, .26, 0, .06, .05, .06, {}, 8),
  dart: () => new Sculpt()
    .lathe(steel, 0, 0, .06, [[.05, 0], [.001, .3]], { tilt: Math.PI / 2 }, 6).tube(iron, 0, 0, -.05, .05, .05, .22, { tilt: Math.PI / 2 }, 8)
    .box(0xb994ff, 0, 0, -.17, .26, .016, .14, { glow: 2.6 }).box(0xb994ff, 0, 0, -.17, .016, .26, .14, { glow: 2.6 }),
  plate: () => new Sculpt()
    .box(iron, 0, 0, 0, .5, .78, .05).box(steel, 0, .4, 0, .54, .04, .07).box(steel, 0, -.4, 0, .54, .04, .07)
    .box(0x8fe0ff, -.27, 0, 0, .035, .8, .07, { glow: 2.4 }).box(0x8fe0ff, .27, 0, 0, .035, .8, .07, { glow: 2.4 })
    .box(0xbfe9f4, 0, .19, .02, .36, .15, .03, { glow: .9 }).box(0xe0a020, 0, -.06, .03, .44, .06, .01),
  claymore: () => new Sculpt()
    .box(olive, -.13, .24, .02, .2, .24, .07, { yaw: .3 }).box(olive, .13, .24, .02, .2, .24, .07, { yaw: -.3 }).box(0x4e5932, 0, .25, 0, .12, .22, .09)
    .bar(iron, [-.16, .14, 0], [-.22, 0, .08], .026).bar(iron, [.16, .14, 0], [.22, 0, .08], .026).bar(iron, [-.16, .14, 0], [-.2, 0, -.1], .026).bar(iron, [.16, .14, 0], [.2, 0, -.1], .026)
    .ball(0xff3a1e, 0, .41, 0, .05, [1, 1, 1], { glow: 4 }, 6),
};
export type Model = keyof typeof MODELS;

const capacity = 256;

/** Solid things that weapons throw, carry and leave behind. One draw call for each kind in play. */
export class Armory {
  private meshes = new Map<Model, THREE.InstancedMesh>();
  private pose = new THREE.Object3D();

  constructor(scene: THREE.Object3D) {
    for (const [name, build] of Object.entries(MODELS) as [Model, () => Sculpt][]) {
      const mesh = new THREE.InstancedMesh(build().build(0), lit, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.meshes.set(name, mesh);
    }
    this.begin();
    this.end();
  }

  begin() {
    for (const mesh of this.meshes.values()) mesh.count = 0;
  }

  add(model: Model, x: number, y: number, z: number, yaw: number, pitch: number, scale: number, roll = 0) {
    const mesh = this.meshes.get(model)!;
    if (mesh.count === capacity) return;
    this.pose.position.set(x, y, z);
    this.pose.rotation.set(pitch, yaw, roll, "YXZ");
    this.pose.scale.setScalar(scale);
    this.pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, this.pose.matrix);
  }

  end() {
    for (const mesh of this.meshes.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
