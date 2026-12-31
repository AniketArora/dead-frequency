import { builds, shapeOperator } from "./physique";
import { MathUtils, Object3D, Quaternion, Vector3, Box3, SkinnedMesh } from "three";
import type { GameState } from "./sim/types";
import { blockedShot } from "./sim/yard";

const up = new Vector3(0, 1, 0);
const from = new Vector3(), to = new Vector3(), origin = new Vector3(), bend = new Vector3();
const parentRotation = new Quaternion(), worldRotation = new Quaternion(), turn = new Quaternion();

function pointBone(bone: Object3D, end: Object3D, goal: Vector3) {
  origin.setFromMatrixPosition(bone.matrixWorld);
  from.setFromMatrixPosition(end.matrixWorld).sub(origin).normalize();
  to.subVectors(goal, origin).normalize();
  turn.setFromUnitVectors(from, to);
  bone.getWorldQuaternion(worldRotation);
  bone.parent!.getWorldQuaternion(parentRotation);
  bone.quaternion.copy(parentRotation).invert().multiply(turn).multiply(worldRotation);
  bone.updateMatrixWorld(true);
}

export class Limb {
  readonly root = new Vector3();
  readonly goal = new Vector3();
  readonly pole = new Vector3();
  readonly a: number;
  readonly b: number;
  constructor(readonly upper: Object3D, readonly lower: Object3D, readonly end: Object3D) {
    this.a = upper.getWorldPosition(origin).distanceTo(lower.getWorldPosition(from));
    this.b = lower.getWorldPosition(origin).distanceTo(end.getWorldPosition(from));
  }
  solve() {
    this.root.setFromMatrixPosition(this.upper.matrixWorld);
    to.subVectors(this.goal, this.root);
    const d = MathUtils.clamp(to.length(), Math.abs(this.a - this.b) + .001, this.a + this.b - .001);
    to.normalize();
    const along = (this.a*this.a - this.b*this.b + d*d) / (2*d);
    bend.copy(this.pole).addScaledVector(to, -this.pole.dot(to)).normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, this.a*this.a - along*along)))
      .addScaledVector(to, along).add(this.root);
    pointBone(this.upper, this.lower, bend);
    pointBone(this.lower, this.end, this.goal);
  }
}

function limb(body: Object3D, side: "Left" | "Right", part: "Leg" | "Arm") {
  const name = (joint: string) => body.getObjectByName(side + joint) ?? body.getObjectByName(joint + side[0]);
  const upper = name("Upper"+part)!, lower = name("Lower"+part)!;
  const tip = part === "Leg" ? name("Foot")! : name("Hand") ?? name("Middle1")!;
  if (tip.parent === lower) return new Limb(upper, lower, tip);
  // The atlas rigs export the ankle as a separate control under Root.
  const socket = new Object3D();
  lower.add(socket);
  socket.position.copy(lower.worldToLocal(tip.getWorldPosition(new Vector3())));
  socket.updateMatrixWorld();
  return new Limb(upper, lower, socket);
}

export function fitOperator(body: Object3D, id:string, portrait=false) {
  const hip = body.getObjectByName("Hips");
  if (!hip) return;
  body.userData.mixer?.update(0);
  body.updateMatrixWorld(true);
  const bounds = new Box3();
  body.traverse(part => {
    if (part instanceof SkinnedMesh) bounds.expandByObject(part, true);
  });
  if (bounds.isEmpty()) return;
  const center = hip.getWorldPosition(new Vector3());
  shapeOperator(body,id);
  const scale = (portrait ? 1.82 : builds[id].height) / (bounds.max.y - bounds.min.y);
  body.scale.multiplyScalar(scale);
  body.position.set(-center.x, -bounds.min.y, -center.z).multiplyScalar(scale);
  body.updateMatrixWorld(true);
}

class Foot {
  readonly leg: Limb;
  readonly ankle: Object3D;
  readonly sole: number;
  readonly rotation = new Quaternion();
  readonly anchor = new Vector3();
  planted = false;
  constructor(body: Object3D, readonly side: number) {
    const name = side > 0 ? "Left" : "Right";
    this.leg = limb(body, name, "Leg");
    this.ankle = body.getObjectByName(name+"Foot") ?? body.getObjectByName("Foot"+name[0])!;
    this.sole = Math.max(.1*body.scale.y,this.ankle.getWorldPosition(origin).y);
    // The idle clip turns both feet to one side. Plant the sole relative to the hips instead.
    this.rotation.setFromAxisAngle(up,side*.14);
  }
  step(g: GameState, phase: number, stride: number, weight: number, yaw: number) {
    const { leg, side } = this;
    const contact = .54 / stride;
    const swing = Math.max(0, (phase-contact)/(1-contact));
    const z = phase < contact ? .27 - phase * stride : -.27 * Math.cos(Math.PI*swing);
    leg.goal.set(side*(.165-.048*weight), this.sole + .255*Math.sin(Math.PI*swing)*weight, side*.145*(1-weight))
      .applyAxisAngle(up,yaw);
    leg.goal.x += g.px + (g.vx / (Math.hypot(g.vx,g.vz)||1))*z*weight;
    leg.goal.y += g.py;
    leg.goal.z += g.pz + (g.vz / (Math.hypot(g.vx,g.vz)||1))*z*weight;
    const planted = swing === 0 && weight > .99;
    if (planted && this.planted && this.anchor.distanceToSquared(leg.goal) < 1) {
      leg.goal.x = this.anchor.x;
      leg.goal.z = this.anchor.z;
    } else this.anchor.copy(leg.goal);
    this.planted = planted;
    leg.pole.set(side*.12,0,1).applyAxisAngle(up,yaw);
    this.lift = .42*Math.sin(Math.PI*swing)*weight;
    const hip = leg.upper.getWorldPosition(origin);
    const lateral = (hip.x-leg.goal.x)**2 + (hip.z-leg.goal.z)**2;
    return leg.goal.y + Math.sqrt(Math.max(0,(leg.a+leg.b-.005)**2-lateral)) - hip.y;
  }
  private lift = 0;
  /** Blends from a stride into the slide: one leg out in front, the other folded under. */
  slide(g: GameState, heading: number, low: number) {
    const { leg, side } = this;
    const lead = side > 0;
    to.set(side*.12, g.py + this.sole + (lead ? .07 : .02), lead ? .8 : .22).applyAxisAngle(up,heading);
    leg.goal.lerp(to.set(to.x+g.px, to.y, to.z+g.pz), low);
    leg.pole.lerp(to.set(side*.35,1,.3).applyAxisAngle(up,heading), low);
    this.planted = false;
    this.lift *= 1-low;
  }
  solve(yaw: number) {
    const { leg, ankle } = this;
    leg.solve();
    if (ankle !== leg.end) ankle.position.copy(ankle.parent!.worldToLocal(leg.end.getWorldPosition(origin)));
    ankle.parent!.getWorldQuaternion(parentRotation);
    ankle.quaternion.copy(parentRotation).invert().multiply(turn.setFromAxisAngle(up,yaw)).multiply(this.rotation);
    ankle.rotateX(this.lift);
    ankle.updateMatrixWorld(true);
  }
}

export class Operator {
  readonly right: Limb;
  readonly left: Limb;
  readonly chest: Object3D;
  readonly feet: Foot[];
  readonly base: number;
  readonly muzzle = new Vector3();
  phase = 0;
  weight = 0;
  private low = 0;
  private fallen = 0;
  aim = 0;
  private facing = 0;
  private joints: { joint: Object3D; rotation: Quaternion; position: Vector3 }[] = [];
  private previous = new Vector3(Infinity,0,Infinity);
  constructor(readonly body: Object3D) {
    this.right = limb(body, "Right", "Arm");
    this.left = limb(body, "Left", "Arm");
    this.chest = body.getObjectByName("Chest") ?? body.getObjectByName("Torso")!;
    this.feet = [new Foot(body,1), new Foot(body,-1)];
    this.base = body.position.y;
    for (const joint of [this.chest, this.left.upper,this.left.lower,this.left.end,this.right.upper,this.right.lower,this.right.end,
      ...this.feet.flatMap(f => [f.leg.upper,f.leg.lower,f.ankle])]) {
      this.joints.push({joint,rotation:joint.quaternion.clone(),position:joint.position.clone()});
    }
  }

  /** Falls on his back where he stood. */
  collapse(dt: number) {
    this.fallen = Math.min(1, this.fallen + dt/.55);
    const t = this.fallen**2 * (3 - 2*this.fallen);
    this.body.quaternion.setFromAxisAngle(bend.set(-1,0,0), 1.5*t);
    this.body.position.y = this.base + .16*t;
  }

  restore() {
    for (const {joint,rotation,position} of this.joints) {
      joint.quaternion.copy(rotation);
      joint.position.copy(position);
    }
  }

  pose(g: GameState, dt: number, armed: boolean) {
    for (const {joint,rotation,position} of this.joints) {
      rotation.copy(joint.quaternion);
      position.copy(joint.position);
    }
    const pace = Math.hypot(g.vx,g.vz);
    const distance = Math.hypot(g.px-this.previous.x,g.pz-this.previous.z);
    this.previous.set(g.px,0,g.pz);
    const stride = MathUtils.clamp(1.15+pace*.24,1.35,4.2);
    this.phase = (this.phase + (distance < 2 ? distance : 0)/stride)%1;
    this.weight = MathUtils.clamp(this.weight + (pace > .25 ? 1 : -1)*dt/.16, 0,1);
    this.low = MathUtils.clamp(this.low + (g.sliding ? 1 : -1)*dt/.12, 0,1);
    const low = MathUtils.smoothstep(this.low,0,1);
    const age = armed ? g.realT - (g.primaryFire?.at ?? -Infinity) : Infinity;
    let target = g.yaw;
    if (armed && age < .17) target = g.primaryFire!.yaw;
    else if (armed) {
      let best = 36*36;
      for (const e of g.enemies) {
        const d = (e.x-g.px)**2+(e.z-g.pz)**2;
        if (e.hp<=0 || e.ally || d>=best || (!g.inVault && blockedShot(g.px,g.pz,e.x,e.z,g.map))) continue;
        best = d;
        target = Math.atan2(e.x-g.px,e.z-g.pz);
      }
    }
    const diff = target-this.aim;
    this.aim += Math.atan2(Math.sin(diff),Math.cos(diff))*(age<.17 ? 1 : 1-Math.exp(-22*dt));
    const heading = pace > .25 ? Math.atan2(g.vx,g.vz) : g.yaw;
    const yaw = this.aim-heading;
    const brace = armed ? (1-this.weight)*(1-low) : 0;
    const desired = this.aim - Math.asin(Math.sin(yaw)) * this.weight - .38*brace;
    const change = desired - this.facing;
    this.facing += MathUtils.clamp(Math.atan2(Math.sin(change),Math.cos(change)), -dt*12,dt*12);
    const remaining = this.aim - this.facing;
    const twist = MathUtils.clamp(Math.atan2(Math.sin(remaining),Math.cos(remaining)),-1.3,1.3);
    const facing = this.facing = this.aim - twist;
    const body = this.body;
    body.parent!.rotation.y = facing;
    body.position.y = this.base;
    // Leaning back from the way he is going, whichever way he is aiming.
    const travel = heading-facing;
    body.quaternion.setFromAxisAngle(bend.set(-Math.cos(travel),0,Math.sin(travel)), .42*low);
    body.parent!.updateMatrixWorld(true);
    if (g.grounded) {
      const foot = this.feet[0];
      const hip = foot.leg.upper.getWorldPosition(origin).y;
      const height = foot.leg.a + foot.leg.b;
      const reach = Math.sqrt(height**2 - (.115 + .19*this.weight)**2);
      const bounce = .022*Math.sin(this.phase*4*Math.PI)*this.weight;
      const left = this.feet[0].step(g,this.phase,stride,this.weight,facing);
      const right = this.feet[1].step(g,(this.phase+.5)%1,stride,this.weight,facing);
      body.position.y += Math.min(g.py+foot.sole+reach-hip-bounce, left, right) - .4*low - .048*brace;
      body.updateMatrixWorld(true);
      if (low) for (const foot of this.feet) foot.slide(g,heading,low);
      for (const foot of this.feet) foot.solve(facing);
    } else for (const foot of this.feet) foot.planted = false;
    this.chest.parent!.getWorldQuaternion(parentRotation);
    this.chest.quaternion.premultiply(worldRotation.copy(parentRotation).invert()
      .multiply(turn.setFromAxisAngle(up,twist-.16*brace)).multiply(parentRotation));
    if (armed) {
      const lean=.216+.065*this.weight+.014*Math.sin(g.realT*3.1);
      this.chest.rotateX(lean);
    }
    this.chest.updateMatrixWorld(true);
    return age < .21 ? Math.sin(Math.PI*Math.min(1,age/.21)**.55) : 0;
  }
}
