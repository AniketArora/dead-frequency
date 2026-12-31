import { machinedBox } from "./machined";
import * as THREE from "three";
import { MeshLambertNodeMaterial } from "three/webgpu";
import { normalLocal, positionLocal, texture, vec2, attribute, luminance, mix, sin, time, uniform, vec3 } from "three/tsl";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Pose = {
  /** Turns about the up, side and forward axes, in radians. */
  yaw?: number; tilt?: number; roll?: number;
  /** Light the part gives off. 0 is plain paint. */
  glow?: number;
};

/** Builds a prop out of painted solids. The result is one geometry, so one draw call. */
export class Sculpt {
  private parts: THREE.BufferGeometry[] = [];
  private tint = new THREE.Color();

  /** Adds any geometry. `at` moves it after the pose turns it. */
  add(geometry: THREE.BufferGeometry, color: number, at: [number, number, number] = [0, 0, 0], { yaw = 0, tilt = 0, roll = 0, glow = 0 }: Pose = {}) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (roll) part.rotateZ(roll);
    if (tilt) part.rotateX(tilt);
    if (yaw) part.rotateY(yaw);
    part.translate(...at);
    const { count } = part.attributes.position;
    this.tint.setHex(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) this.tint.toArray(colors, i * 3);
    part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    part.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(count).fill(glow), 1));
    part.deleteAttribute("uv");
    this.parts.push(part);
    return this;
  }

  /** A box around a centre point. */
  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, pose?: Pose) {
    const size = Math.min(w,h,d);
    const shape = size >= .22 ? machinedBox(w,h,d,Math.min(.045,size*.1),1) : new THREE.BoxGeometry(w,h,d);
    return this.add(shape, color, [x, y, z], pose);
  }

  /** A block standing on `y` whose top differs in size from its foot. */
  taper(color: number, x: number, y: number, z: number, [w0, d0]: [number, number], [w1, d1]: [number, number], h: number, pose?: Pose) {
    const block = new THREE.BoxGeometry(1, h, 1);
    const { position } = block.attributes;
    for (let i = 0; i < position.count; i++) {
      const up = position.getY(i) > 0;
      position.setX(i, position.getX(i) * (up ? w1 : w0));
      position.setZ(i, position.getZ(i) * (up ? d1 : d0));
    }
    block.computeVertexNormals();
    return this.add(block, color, [x, y + h / 2, z], pose);
  }

  /** A cylinder or cone around a centre point. */
  tube(color: number, x: number, y: number, z: number, top: number, foot: number, h: number, pose?: Pose, sides = 10) {
    return this.add(new THREE.CylinderGeometry(top, foot, h, sides===10 && Math.max(top,foot)>.12 ? 28 : sides), color, [x, y, z], pose);
  }

  ball(color: number, x: number, y: number, z: number, r: number, [sx, sy, sz] = [1, 1, 1], pose?: Pose, detail = 10) {
    return this.add(new THREE.SphereGeometry(r, detail, Math.ceil(detail * .7)).scale(sx, sy, sz), color, [x, y, z], pose);
  }

  ring(color: number, x: number, y: number, z: number, r: number, thick: number, pose?: Pose, arc = Math.PI * 2) {
    return this.add(new THREE.TorusGeometry(r, thick, 10, Math.max(12, Math.round(36 * arc / Math.PI / 2)), arc), color, [x, y, z], pose);
  }

  /** Turned on a wheel: pairs of radius and height, from the foot up. */
  lathe(color: number, x: number, y: number, z: number, profile: [number, number][], pose?: Pose, sides = 12) {
    return this.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides), color, [x, y, z], pose);
  }

  /** A bar between two points. */
  bar(color: number, a: [number, number, number], b: [number, number, number], width: number, glow = 0) {
    const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from);
    const bar = new THREE.BoxGeometry(width, way.length(), width).toNonIndexed();
    bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
    from.addScaledVector(way, .5);
    return this.add(bar, color, [from.x, from.y, from.z], { glow });
  }

  /** Merges the parts. Paint darkens over the lowest `ground` metres, which seats a prop on the floor. */
  build(ground = .7) {
    const geometry = mergeGeometries(this.parts);
    const { position, color, glow } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const shade = glow.getX(i) || !ground ? 1 : .5 + .5 * Math.min(1, Math.max(0, position.getY(i) / ground));
      color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function propPaint(glow: number, tone: number, faded: number) {
  const raw = attribute("color", "vec3"), light = attribute("glow", "float");
  const paint = mix(raw, vec3(luminance(raw)), uniform(faded)).mul(uniform(tone));
  const material = new MeshLambertNodeMaterial();
  material.colorNode = paint;
  // Lit parts breathe a little, which picks a working prop out of still scenery.
  // A little self-light keeps the shaded side readable on a phone in daylight.
  material.emissiveNode = paint.mul(light).mul(sin(time.mul(2.6)).mul(.16).add(1)).mul(uniform(glow)).add(paint.mul(.2));
  return material;
}

/** Shared by every prop. `cold` is for one that has been used up. */
export const lit = propPaint(.55, 1, 0);
export const cold = propPaint(.03, .2, .75);

let aged: MeshLambertNodeMaterial | undefined;

/** A single tiled sample for rain streaks and pitted paint on architecture. */
export function weathered() {
  if (aged) return aged;
  const n=256, pixels=new Uint8Array(n*n);
  let seed=147;
  const noise=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  for(let i=0;i<pixels.length;i++) pixels[i]=206+noise()*49;
  for(let i=0;i<1300;i++) {
    const x=Math.floor(noise()*n), y=Math.floor(noise()*n);
    const r=1+Math.floor(noise()*4), h=2+Math.floor(noise()**3*90);
    const depth=12+noise()*72;
    for(let v=0;v<h;v++) for(let u=-r;u<=r;u++) {
      const k=((y-v+n)%n)*n+(x+u+n)%n;
      pixels[k]=Math.max(52,pixels[k]-depth*(1-v/h)*(1-Math.abs(u)/r));
    }
  }
  const tile=new THREE.DataTexture(pixels,n,n,THREE.RedFormat);
  tile.wrapS=tile.wrapT=THREE.RepeatWrapping;
  tile.magFilter=THREE.LinearFilter;
  tile.minFilter=THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps=true;
  tile.needsUpdate=true;
  const across=positionLocal.x.add(positionLocal.z);
  const coords=vec2(across,positionLocal.y.add(positionLocal.z.mul(normalLocal.y))).mul(.176);
  aged=propPaint(.55,1,0);
  aged.colorNode=aged.colorNode!.mul(texture(tile,coords).r.mul(1.09));
  return aged;
}
