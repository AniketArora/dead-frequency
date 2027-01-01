import * as THREE from "three";
import { attribute, cameraPosition, cos, float, hash, mix, mx_noise_float, positionWorld, sin, smoothstep, time, uv, varying, vec3, vec4 } from "three/tsl";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { halo } from "./effects";

const FLAMES = 22;

/**
 * Fire in an open drum: camera-facing tongues that rise, shrink and cool from yellow to smoky red,
 * plus a flickering glow. Every fire on the map shares one draw for its flames and one for its glow.
 */
export function barrelFires(spots: { x: number; y: number; z: number }[]) {
  // One quad per tongue of flame. Every corner of a quad carries the same drum and seed; the shader does the rest.
  const quads = spots.length * FLAMES;
  const at = new Float32Array(quads * 16), corners = new Float32Array(quads * 8), index: number[] = [];
  spots.forEach(({ x, y, z }, i) => {
    for (let j = 0; j < FLAMES; j++) {
      const q = i * FLAMES + j;
      for (let k = 0; k < 4; k++) at.set([x, y, z, i * 31 + j], (q * 4 + k) * 4);
      corners.set([0, 0, 1, 0, 1, 1, 0, 1], q * 8);
      index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
    }
  });
  const flames = new THREE.BufferGeometry();
  flames.setAttribute("position", new THREE.BufferAttribute(new Float32Array(quads * 12), 3));
  flames.setAttribute("at", new THREE.BufferAttribute(at, 4));
  flames.setAttribute("uv", new THREE.BufferAttribute(corners, 2));
  flames.setIndex(index);
  const spot = attribute<"vec4">("at", "vec4");
  const one = hash(spot.w), two = hash(spot.w.add(17)), three = hash(spot.w.add(41));
  const life = varying(time.mul(one.mul(.9).add(1.3)).add(two).fract());
  const angle = three.mul(6.283);
  const spread = float(.2).mul(life.oneMinus().mul(.6).add(.4));
  const middle = spot.xyz.add(vec3(sin(angle).mul(spread), life.mul(two.mul(.5).add(.75)).add(.12), cos(angle).mul(spread)));
  const view = cameraPosition.sub(middle).normalize(), right = vec3(0, 1, 0).cross(view).normalize(), up = view.cross(right);
  const size = life.oneMinus().mul(.7).add(.35).mul(one.mul(.4).add(.8));
  const corner = uv().sub(.5);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, side: THREE.DoubleSide });
  material.positionNode = middle.add(right.mul(corner.x.mul(size))).add(up.mul(corner.y.add(.42).mul(size).mul(1.5)));
  // Yellow at the root, orange through the body, dull red as a tongue breaks off and cools.
  const heat = mix(vec3(1.25, .62, .16), mix(vec3(.95, .26, .03), vec3(.3, .05, .01), smoothstep(.45, 1, life)), smoothstep(.0, .35, life));
  // A tongue: narrow and pointed at the top, rounded at the base.
  const shape = attribute<"vec2">("uv", "vec2");
  const across = shape.x.sub(.5).abs().div(shape.y.oneMinus().mul(.75).add(.12));
  const soft = smoothstep(.5, .15, across).mul(smoothstep(0, .25, shape.y)).mul(smoothstep(1, .55, shape.y));
  // Rising turbulence tears each tongue into licks.
  const licks = smoothstep(-.25, .55, mx_noise_float(positionWorld.mul(vec3(3.2, 2.2, 3.2)).sub(vec3(0, time.mul(3.4), 0)).add(one.mul(9))));
  material.colorNode = vec4(heat.mul(soft).mul(licks).mul(life.oneMinus().pow(.5)).mul(1.9), 1);
  const fire = new THREE.Mesh(flames, material);
  fire.frustumCulled = false;
  fire.renderOrder = 3;
  fire.userData.camSkip = true;
  fire.name = "Station 07 drum fires";

  // One glow sprite per drum, pulsing like the fire under it.
  const glows = spots.map(({ x, y, z }, i) => {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xff7a2a, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    glow.position.set(x, y + .45, z);
    glow.scale.setScalar(2.6);
    glow.userData.camSkip = true;
    glow.userData.flicker = i * 1.7;
    glow.raycast = () => {};
    return glow;
  });
  return { fire, glows };
}

/** Breathes the glows. Call once a frame. */
export function flickerFires(glows: THREE.Sprite[], t: number) {
  for (const glow of glows) {
    const k = glow.userData.flicker as number;
    const f = .8 + .14 * Math.sin(t * 13 + k) + .09 * Math.sin(t * 29 + k * 3) + .06 * Math.sin(t * 5.3 + k);
    glow.material.opacity = .3 * f;
    glow.scale.setScalar(2.4 + f * .5);
  }
}
