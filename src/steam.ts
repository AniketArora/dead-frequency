import * as THREE from "three";
import { SpriteNodeMaterial } from "three/webgpu";
import {
  cameraFar, hash, instanceIndex, linearDepth, mrt, mx_noise_float, smoothstep, texture, time,
  uv, varying, vec2, vec3, viewportLinearDepth,
} from "three/tsl";
import { halo } from "./effects";

export function steamPlume(x: number, y: number, z: number, inside: boolean) {
  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const id = instanceIndex.toFloat();
  const random = hash(id.add(inside ? 3 : 55));
  const side = hash(id.add(17.3)).sub(.5);
  const age = time.mul(inside ? .31 : .12).add(id.mul(.618034)).fract();
  material.positionNode = inside
    ? vec3(age.mul(1.2).add(side.mul(age.add(.2))), age.mul(1.4), age.mul(-2.2).add(side.mul(.6)))
    : vec3(age.mul(age).mul(16).add(side.mul(2)), age.mul(14), side.mul(age.mul(10).add(2)));
  const diameter = age.mul(inside ? 2.0 : 11).add(inside ? .26 : 2.3).mul(random.mul(.4).add(.8));
  material.scaleNode = vec2(diameter, diameter.mul(inside ? .75 : 1.15));
  material.rotationNode = random.mul(7).add(age.mul(.65));
  material.colorNode = vec3(inside ? .47 : .74, inside ? .74 : .80, inside ? .77 : .86);
  const phase = varying(age);
  const life = smoothstep(0, .13, phase).mul(smoothstep(.57, 1, phase).oneMinus());
  const billow = mx_noise_float(vec3(uv().mul(4.5), phase.mul(2))).mul(.44).add(.6);
  const intersection = viewportLinearDepth.sub(linearDepth()).mul(cameraFar).div(inside ? .55 : 2).saturate();
  material.opacityNode = texture(halo).a.mul(life).mul(billow).mul(intersection).mul(inside ? .32 : .28);
  material.mrtNode = mrt({ velocity: vec2(2) });
  const plume = new THREE.Sprite(material);
  plume.position.set(x, y, z);
  plume.count = inside ? 18 : 24;
  plume.frustumCulled = false;
  plume.userData.camSkip = true;
  plume.renderOrder = .7;
  return plume;
}
