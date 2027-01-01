import * as THREE from "three";
import type { GameState } from "./sim/types";

type Floor = (x: number, z: number) => number;
/** What the camera needs to know about a run. */
export type Subject = Pick<GameState, "px" | "py" | "pz" | "camYaw" | "lookPitch" | "riding">;

const LOOK_AHEAD = 2.8;
/** How far the Station 07 camera sits to the operator's side, so they stand left of the crosshair. */
const SHOULDER = -1.25;
/** Farther than anyone travels in a frame, so it can only be a portal or a door. */
const TELEPORT = 9;

/** The chase camera: follows the operator, and answers hits, landings, slides and bosses. */
export class ChaseCamera {
  /** Smoothed point on the ground the camera hangs from. */
  x = 0;
  z = 0;
  private placed = false;
  private trauma = 0;
  private drop = 0;
  private pressure = 0;
  private wide = 0;
  private back = 0;
  private offset = 0;
  private close = 0;
  private look = new THREE.Vector3();

  /** Jumps to the operator on the next update instead of travelling there. */
  snap() { this.placed = false; }

  /** Shakes the view. 1 is a direct hit from a boss. Repeated knocks do not pile up past that. */
  knock(amount: number) { this.trauma = Math.min(1, Math.max(this.trauma, amount)); }

  /** Sinks the view for a moment, as a heavy landing does. */
  land(amount: number) { this.drop = Math.max(this.drop, amount); }

  update(camera: THREE.PerspectiveCamera, g: Subject, floor: Floor, dt: number,
    { yard = false, vault = false, pressure = 0, shake = false, sliding = false, boss = false, now = 0, over = false } = {}) {
    if (!this.placed || Math.hypot(g.px - this.x, g.pz - this.z) > TELEPORT) {
      this.x = g.px;
      this.z = g.pz;
      this.placed = true;
      this.offset = (yard || vault) && camera.aspect >= 1 && !g.riding ? SHOULDER : 0;
      this.trauma = this.drop = 0;
    } else {
      const follow = 1 - Math.exp(-23 * dt);
      this.x += (g.px - this.x) * follow;
      this.z += (g.pz - this.z) * follow;
    }
    this.wide += (Number(sliding) - this.wide) * (1 - Math.exp(-9 * dt));
    this.back += (Number(boss) - this.back) * (1 - Math.exp(-1.6 * dt));
    this.close += (Number(over) - this.close) * (1 - Math.exp(-2.2 * dt));
    this.trauma *= Math.exp(-7 * dt);
    this.drop *= Math.exp(-9 * dt);

    const portrait = camera.aspect < 1;
    this.pressure += ((yard ? pressure : 0)-this.pressure)*(1-Math.exp(-1.5*dt));
    const fov = (yard ? portrait ? 66 : 56 : vault ? portrait ? 62 : 52 : portrait ? 61 : 44) + this.wide * 4.5;
    if (Math.abs(camera.fov - fov) > .01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const air = Math.max(0, g.py - floor(g.px, g.pz));
    const ground = floor(this.x,this.z) + Math.max(0,air-1.6);
    // The end of a run is seen from closer in.
    const near = 1 - this.close * .38;
    const shoulder = (yard || vault) && !portrait && !g.riding;
    const distance = ((shoulder ? 6.6 + this.pressure * 1.6 : yard ? 8.6 + this.pressure*4.2 : vault ? 6.8 : portrait ? 11.4 : 11.6) + this.back * 1.7) * near;
    const height = ((shoulder ? 4 + this.pressure * 1.1 : yard ? 5.5 + this.pressure*2.42 : vault ? 3.2 : portrait ? 7.6 : 8.5) + this.back * 1.1) * near - this.drop;
    const pitch = THREE.MathUtils.clamp(g.lookPitch || 0, -.55, .55);
    const ax = Math.sin(g.camYaw), az = Math.cos(g.camYaw);
    this.offset += ((shoulder ? SHOULDER : Number(!!g.riding)*4.8)-this.offset)*(1-Math.exp(-9*dt));
    camera.position.set(this.x - ax * distance + az*this.offset,
      ground + THREE.MathUtils.clamp(height - pitch * (shoulder ? 3 : 6), 1.15, 13), this.z - az * distance - ax*this.offset);
    const ahead=shoulder ? 5.6 : yard ? 7.8 : vault ? 5.2 : LOOK_AHEAD;
    this.look.set(this.x + ax * ahead, ground + (shoulder ? 1.45 : yard ? .92 : vault ? 1.9 : 1.15) + pitch * 2 + Math.min(.65, air * .26) - this.drop * .4, this.z + az * ahead);
    for (let i=1;i<=6;i++) {
      const t=i/6;
      const ridge=floor(this.x+(camera.position.x-this.x)*t,this.z+(camera.position.z-this.z)*t);
      camera.position.y=Math.max(camera.position.y,this.look.y+(ridge+.65-this.look.y)/t);
    }
    if (shake && this.trauma > .01) {
      // Three out-of-step waves, across the view as much as up it, so no single axis judders.
      const push = this.trauma ** 2 * .34;
      camera.position.x += Math.sin(now * .071) * push;
      camera.position.y += Math.sin(now * .093 + 2) * push;
      camera.position.z += Math.sin(now * .083 + 4) * push;
    }
    camera.lookAt(this.look);
    camera.updateMatrixWorld();
  }
}
