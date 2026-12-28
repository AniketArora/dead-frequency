import * as THREE from "three";
import { bodyOf, bulkOf, isGhost } from "./assets";
import { bossLook, type BossLook, type BossRigs } from "./bosses";
import { HUMANOID, type AnimatedCrowd } from "./crowd";
import { CHALLENGE_BY_ID } from "./data/challenges";
import type { Floor } from "./decals";
import { outfitOf } from "./outfits";
import { preferences } from "./preferences";
import { playAnim } from "./rig";
import { ENTRANCE } from "./sim/game";
import type { Enemy, Fallen, GameState } from "./sim/types";

type Kind = Pick<Enemy, "kind" | "elite" | "boss" | "miniboss">;

/** How large a body stands, next to the one it is modelled on. */
export function stature(g: GameState, e: Kind): number {
  const size = g.challenge ? CHALLENGE_BY_ID[g.challenge]?.enemySize ?? 1 : 1;
  // A miniboss without a costume of its own is a common body grown far past its kind.
  if (e.miniboss && !bossLook(e, g.map)) return size * (e.kind === "scorp" ? 2.1 : 1.72);
  return size * bulkOf(e.kind) * (e.boss ? 1.42 : e.miniboss ? 1.28 : e.elite ? 1.16 : isGhost(e.kind) ? .96 : .92);
}

export function skinTint(kind: string): number {
  if (kind === "runner" || kind === "ghoul" || kind === "tumble") return 0x2a2418;
  if (kind === "bloater") return 0x3a4a18;
  if (kind === "bonewalker" || kind === "dustbone" || kind === "husk") return 0x4a4638;
  if (kind === "brute" || kind === "tank" || kind === "mummyTank" || kind === "ancient") return 0x2a1814;
  if (kind === "plated" || kind === "wraparmor") return 0x2a3034;
  return 0x402c21;
}

/** How far a new enemy has come up out of the ground, from 0 to 1. A boss takes longer. */
export function risen(g: GameState, e: Pick<Enemy, "born" | "boss" | "miniboss">): number {
  const t = (g.realT - e.born) / (e.boss ? ENTRANCE : e.miniboss ? .8 : .42);
  return t >= 0 && t < 1 ? 1 - (1 - t) ** 2 : 1;
}

/** What a body is made of: the mist it leaves in the air, and the stain on the ground if it is the kind that bleeds. */
const REMAINS: Record<string, { mist: number; stain?: number }> = {
  zombie: { mist: 0x5c100c, stain: 0x240404 }, riot: { mist: 0x5c100c, stain: 0x240404 }, zribcage: { mist: 0x5c100c, stain: 0x240404 },
  cactus: { mist: 0x5f8a2a, stain: 0x1c2c0a }, scorpion: { mist: 0x7d7420, stain: 0x2a2708 },
  bones: { mist: 0xb9b199 }, mummy: { mist: 0xb39466 }, roller: { mist: 0x8a6a3c }, ghost: { mist: 0x3fa9c4 },
};
export const remainsOf = (f: Fallen, g: GameState) => bossLook(f, g.map) ? REMAINS.zombie : REMAINS[bodyOf(f.kind, g.map)] ?? REMAINS.zombie;

/** Seconds a boss takes to go down, when it hits the ground, and how long one with phases left takes to sink out of sight. */
export const TOPPLE = 1.5, THUD = .62, SINK = .85;

type Body = Fallen & { age: number; yaw: number; scale: number; look: BossLook | null; model: string; wear: number; landed: boolean };

/** The rules drop the dead at once. This plays out the fall. */
export class Falls {
  private bodies: Body[] = [];
  private light = new THREE.Color();
  private spark = new THREE.Color().setHex(0xffc991).multiplyScalar(2);
  private ash = new THREE.Color().setHex(0x642620);

  clear() {
    this.bodies.length = 0;
  }

  /** Takes in everyone who died since the last frame. A crowd too large to follow only loses its common dead. */
  take(g: GameState): Fallen[] {
    const dead = g.fallen.splice(0), limit = !preferences.effects ? 0 : preferences.economy ? 12 : 44;
    for (const f of dead) {
      if (!f.boss && !f.miniboss && this.bodies.length >= limit) continue;
      this.bodies.push({ ...f, age: 0, yaw: Math.atan2(g.px - f.x, g.pz - f.z), scale: stature(g, f), look: bossLook(f, g.map), model: bodyOf(f.kind, g.map), wear: outfitOf(f.kind, g.map, f.id), landed: false });
    }
    return dead;
  }

  /** `thud` hears about each boss as it hits the ground, or as it starts to sink into it. */
  draw(dt: number, crowds: Map<string, AnimatedCrowd>, rigs: BossRigs | undefined, floor: Floor, thud: (f: Fallen) => void) {
    this.bodies = this.bodies.filter((f) => {
      f.age += dt;
      return f.age < (f.again ? SINK : f.look ? TOPPLE : .9);
    });
    for (const f of this.bodies) {
      // The blow carries a body back, away from whoever dealt it.
      const t = f.age / .9, slide = (1 - (1 - Math.min(1, t * 1.4)) ** 3) * (f.look ? .5 : 1.15);
      const x = f.x - Math.sin(f.yaw) * slide, z = f.z - Math.cos(f.yaw) * slide, ground = floor(x, z);
      if (f.look && rigs) {
        this.topple(f, rigs, x, ground, z, dt);
        if (!f.landed && f.age >= (f.again ? .2 : THUD)) {
          f.landed = true;
          thud({ ...f, x, z });
        }
        continue;
      }
      const crowd = crowds.get(f.model) ?? crowds.get("zombie");
      if (!crowd) continue;
      const light = this.light.copy(this.spark).lerp(this.ash, Math.min(1, t * 5)), sink = Math.max(0, t - .7) * 2.4;
      // See-through, so a wraith that is gone never passes for one that is still coming.
      if (f.model === "ghost") crowd.add(x, Math.max(ground, f.y) + t * 1.1, z, f.yaw + t * 4, f.scale * (1 - t) ** .7, light.setHex(0x9ff0ff).multiplyScalar(1 - t), f.age, f.id, false, true);
      else if (HUMANOID.has(f.model)) crowd.add(x, ground - sink, z, f.yaw, f.scale, light, 0, f.id, false, false, 0, 1.08, 3, Math.min(1, t * 1.35), f.wear);
      else {
        // Bodies without a fall of their own rock back, drop and go under.
        const back = Math.min(1, t * 2.2) ** 2, low = f.model === "scorpion" || f.model === "zribcage" || f.model === "roller";
        crowd.add(x, ground - sink, z, f.yaw, f.scale * (1 - .25 * t), light, 0, f.id, false, false, low ? -.45 * back : -1.45 * back, 1);
      }
    }
  }

  private topple(f: Body, rigs: BossRigs, x: number, ground: number, z: number, dt: number) {
    const rig = rigs.take(f.look!);
    if (f.again) {
      // He doubles over and the ground takes him, the way it gave him up.
      const t = f.age / SINK;
      rig.position.set(x, ground - 3.8 * Math.max(0, (t - .2) / .8) ** 1.7, z);
      rig.rotation.set(.62 * Math.min(1, t * 3), f.yaw, .07 * Math.sin(f.age * 43) * (1 - t), "YXZ");
    } else {
      // He staggers, then goes over backwards and settles.
      const fall = Math.min(1, Math.max(0, f.age - .18) / (THUD - .18)) ** 2.4, bounce = f.age > THUD ? Math.sin(Math.min(1, (f.age - THUD) / .22) * Math.PI) * .07 : 0;
      const sink = Math.max(0, f.age - (TOPPLE - .4)) * 2.2;
      rig.position.set(x, ground + .16 * fall - sink, z);
      rig.rotation.set(-1.46 * fall + bounce, f.yaw, .1 * Math.sin(f.age * 31) * (1 - fall), "YXZ");
    }
    rig.scale.set(1.12, 1, 1.08).multiplyScalar(rig.userData.fit * f.scale * 1.4);
    playAnim(rig, "idle", dt);
    (rig.userData.flash as THREE.Color).copy(this.spark).multiplyScalar(.55 * Math.max(0, 1 - f.age / .7) * (.6 + .4 * Math.sin(f.age * 50)));
    rig.updateMatrixWorld(true);
  }
}
