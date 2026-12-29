import * as THREE from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { attribute, cameraPosition, length, mix, smoothstep, uv, vec2, vec3 } from "three/tsl";
import type { Armory, Model } from "./armory";
import { Batch } from "./batch";
import type { Floor } from "./decals";
import { glow } from "./effects";
import { inkOf } from "./palette";
import { preferences } from "./preferences";
import type { GameState } from "./sim/types";
import type { Strikes } from "./strikes";

/** Weapons that throw something solid: what it is, its size, and how it turns in the air. The rest fire bright slugs. */
const THROWN: Record<string, { model: Model; size: number; tumble?: number; spin?: number }> = {
  reaper: { model:"disc", size:1.75, spin:38 },
  axe: { model: "hatchet", size: 1.4, tumble: 17 }, rang: { model: "disc", size: 1.35, spin: 24 }, bow: { model: "arrow", size: 1.35 },
  rocket: { model: "rocket", size: 1.35 }, dice: { model: "dice", size: 1.2, tumble: 11, spin: 7 }, flask: { model: "flask", size: 1.4, tumble: 9 },
  dagger: { model: "dart", size: 1.45 },
};

/** Venom green, so an incoming spit is never taken for the operator's own fire. */
const VENOM = 0x84d81e;

/**
 * A slug of light: a hot round head, and a tail that thins out behind it. `head` is its place and size, `tail` the way it
 * flies and how much of it trails, and the last number in `tint` is how white it burns. It dims whatever it covers, so
 * it reads on bright sand as well as in the dark.
 */
function slugPaint() {
  const head = attribute("head", "vec4"), tail = attribute("tail", "vec4"), tint = attribute("tint", "vec4");
  // Along the strip: 0 at the tip of the tail, 1 just behind the head and 2 in front of it.
  const part = uv().x.mul(2), across = uv().y.sub(.5).mul(2);
  const side = tail.xyz.cross(cameraPosition.sub(head.xyz)).normalize(), ahead = cameraPosition.sub(head.xyz).normalize().cross(side);
  const behind = part.oneMinus().max(0), front = part.sub(1).max(0).mul(2).sub(1);
  const material = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  material.positionNode = head.xyz.add(ahead.mul(front).add(side.mul(across)).mul(head.w)).sub(tail.xyz.mul(behind).mul(tail.w));
  // Everything below is measured in radii of the head.
  const long = tail.w.div(head.w), along = front.sub(behind.mul(long)), fade = along.min(0).div(long.add(1)).add(1);
  const body = smoothstep(fade.mul(.66).add(.1), 0, length(vec2(along.max(0), across))).mul(fade.pow(1.6));
  const hot = smoothstep(.46, .1, length(vec2(along, across))).mul(tint.a);
  material.colorNode = tint.rgb.mul(body.mul(2.1)).add(mix(tint.rgb, vec3(1), .72).mul(hot).mul(1.7));
  material.opacityNode = body.mul(.5).max(hot.mul(.85));
  return material;
}

export class Tracers {
  private slugs: Batch;
  private flash = glow(0xff9a35,1.3);
  private tint = new THREE.Color();
  private at = new THREE.Vector3();

  constructor(scene: THREE.Scene, private armory: Armory, private strikes: Strikes) {
    this.slugs = new Batch(scene, new THREE.PlaneGeometry(1, 1, 2, 1), slugPaint(), 640, ["head", "tail", "tint"]);
    scene.add(this.flash);
  }

  private slug(x: number, y: number, z: number, dx: number, dz: number, size: number, long: number, color: number, heat: number) {
    const { r, g, b } = this.tint.setHex(color);
    this.slugs.add([x, y, z, size], [dx, 0, dz, long], [r, g, b, heat]);
  }

  update(g: GameState, floor: Floor, muzzle?: THREE.Vector3) {
    const { flash, at } = this;
    this.slugs.begin();
    for (const b of g.bolts) {
      const speed=Math.hypot(b.vx,b.vz)||1;
      this.slug(b.x,floor(b.x,b.z)+1.05,b.z,b.vx/speed,b.vz/speed,.62,1.5,VENOM,1.1);
    }
    const age = g.realT - (g.primaryFire?.at ?? -Infinity);
    flash.visible = preferences.effects && !!muzzle && age >= 0 && age < .085;
    if (flash.visible && muzzle) {
      flash.position.copy(muzzle);
      flash.material.color.setHex(inkOf(g.weapons[0]?.id));
    }
    for(const s of g.shots){
      const speed=Math.hypot(s.vx,s.vz)||1, dx=s.vx/speed, dz=s.vz/speed, yaw=Math.atan2(s.vx,s.vz);
      const level=g.weapons.find(w=>w.id===s.weapon)?.level ?? 1;
      const power=Math.min(1,(level-1)/9);
      const swell=Math.min(3,Math.sqrt(s.r/.35));
      const color=inkOf(s.weapon);
      at.set(s.x,s.y+.18,s.z);
      const atMuzzle = muzzle && s.weapon === g.weapons[0]?.id && s.firedAt === g.primaryFire?.at && age < .07;
      if (atMuzzle) at.lerp(muzzle, 1-age/.07);
      const {x,y,z} = at;
      if (s.weapon==="hero" || s.weapon==="corrupt") {
        // A blade's own arc, thrown.
        const r=1.25*swell;
        this.strikes.blade(x-dx*r*.7,y,z-dz*r*.7,r,yaw,1.15,.56,color,.95);
        continue;
      }
      const long=preferences.effects ? Math.min(1.7,speed*.05)*(1+power*.55)*(atMuzzle ? age/.07 : 1) : 0;
      const thrown=THROWN[s.weapon];
      if (!thrown) {
        this.slug(x,y,z,dx,dz,(s.explode>0?.44:.3)*(1+power*.3)*swell,long,color,.75+power*.35);
        continue;
      }
      const turn=g.realT+s.hit.length, burning=thrown.model==="rocket";
      this.armory.add(thrown.model,x,y,z,yaw+turn*(thrown.spin??0),turn*(thrown.tumble??0),thrown.size*Math.min(2,swell),thrown.model==="disc"?.24:0);
      if (long) this.slug(x-dx*(burning?.42:.1),y,z-dz*(burning?.42:.1),dx,dz,(burning?.34:.17)*swell,long*(burning?1.5:1),color,burning?.8:0);
    }
    this.slugs.end();
    // Riot Plate: each charge is a plate circling him, so a glance shows how many blows it will still take.
    for (let i=0;i<Math.min(8,g.aegisLeft);i++) {
      const a=g.realT*1.5+i/Math.min(8,g.aegisLeft)*Math.PI*2;
      this.armory.add("plate",g.px+Math.sin(a)*1.05,g.py+1.02,g.pz+Math.cos(a)*1.05,a,0,.82);
    }
  }
}
