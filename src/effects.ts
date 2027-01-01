import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, SpriteNodeMaterial } from "three/webgpu";
import { atan, cameraViewMatrix, vec4, cameraProjectionMatrix, diffuseColor, instancedDynamicBufferAttribute, materialEmissive, normalView, positionView, positionViewDirection, texture, uniform, varying, vec2 } from "three/tsl";
import { preferences } from "./preferences";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type Floor, Stains } from "./decals";
import { inkOf } from "./palette";
import type { GameState } from "./sim/types";

function glowMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const glow = ctx.createRadialGradient(32,32,0,32,32,32);
  glow.addColorStop(0, "#fff");
  glow.addColorStop(0.2, "#ffffff91");
  glow.addColorStop(0.55, "#ffffff28");
  glow.addColorStop(1, "#ffffff00");
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(canvas);
}

export const halo = glowMap();

export function glow(color: number, size: number, opacity = 1) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    color, map: halo, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  sprite.scale.setScalar(size);
  sprite.userData.camSkip = true;
  sprite.raycast = () => {};
  return sprite;
}

/**
 * How a body takes the light of a blow. It brightens its own colours and burns along its outline. The same light laid
 * evenly over everything turns whoever is under fire into a pale cut-out.
 */
export const struck = (edge: ReturnType<typeof normalView.dot>) => diffuseColor.rgb.mul(2.2).add(edge.mul(.8)).add(.02);

/** Redraws a material with a lit outline: teal for the operator, and each boss in its own colour. Its emissive colour is the light of a blow. */
export function edgeLight(source: THREE.MeshStandardMaterial, rim = new THREE.Color().setRGB(.12, .72, .64), strength = 1) {
  const material = new MeshStandardNodeMaterial();
  material.setValues({
    color: source.color, map: source.map, roughness: source.roughness, metalness: source.metalness,
    normalMap: source.normalMap, roughnessMap: source.roughnessMap, metalnessMap: source.metalnessMap,
    emissive: source.emissive, emissiveMap: source.emissiveMap, emissiveIntensity: source.emissiveIntensity,
    side: source.side, transparent: source.transparent, opacity: source.opacity, alphaTest: source.alphaTest,
    vertexColors: source.vertexColors,
  });
  const edge = normalView.dot(positionViewDirection).saturate().oneMinus().pow(3);
  material.emissiveNode = materialEmissive.mul(struck(edge)).add(uniform(rim).mul(edge).mul(strength));
  return material;
}

/** Paints a shape only where something stands well in front of it. */
class HiddenLine extends MeshBasicNodeMaterial {
  constructor(color: number) {
    super();
    this.setValues({ color, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  }
  // The shape is tested a little nearer the camera, so boots in the grass do not count as hidden.
  override setupModelViewProjection() {
    return cameraProjectionMatrix.mul(positionView.mul(.94));
  }
}

/**
 * Keeps the operator readable inside a crowd. A glowing copy of his body shows through whatever covers him.
 * It has to draw after the scene and before him, so that he paints over it wherever he is in view.
 */
export function showThrough(operator: THREE.Object3D) {
  const bodies: THREE.SkinnedMesh[] = [];
  operator.traverse((part) => {
    part.renderOrder = 2;
    if (part instanceof THREE.SkinnedMesh && part.visible) bodies.push(part);
  });
  for (const body of bodies) {
    const shape = new THREE.SkinnedMesh(body.geometry, new HiddenLine(0x2c8f80));
    shape.bind(body.skeleton, body.bindMatrix);
    shape.renderOrder = 1;
    shape.frustumCulled = false;
    body.parent!.add(shape);
  }
}

const SOIL: Record<string, number> = { yard: 0x8d979a, dune: 0xc99e6c, fog: 0x71827f };
const soil = (map: string) => SOIL[map] ?? SOIL.yard;

/** Soft puffs that swell and drift away: the ground kicked up, and what is left of the dead. */
class Dust {
  private capacity = 160;
  /** Position and size, then colour and how solid each puff is. */
  private at = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4);
  private paint = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4);
  private drift = new Float32Array(this.capacity * 3);
  private age = new Float32Array(this.capacity).fill(1);
  private strength = new Float32Array(this.capacity);
  private cursor = 0;
  private busy = 0;
  private tint = new THREE.Color();
  readonly sprites: THREE.Sprite;

  constructor() {
    const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false });
    const at = instancedDynamicBufferAttribute(this.at, "vec4" as const);
    const paint = varying(instancedDynamicBufferAttribute(this.paint, "vec4" as const));
    material.positionNode = at.xyz;
    material.scaleNode = vec2(at.w);
    material.colorNode = paint.rgb;
    material.opacityNode = texture(halo).a.pow(.6).mul(paint.a);
    this.sprites = new THREE.Sprite(material);
    this.sprites.count = this.capacity;
    this.sprites.frustumCulled = false;
  }

  clear() {
    this.busy = 0;
    this.age.fill(1);
    this.at.array.fill(0);
    this.sprites.visible = false;
  }

  puff(x: number, y: number, z: number, vx: number, vz: number, size: number, color: number, solid = .52, vy = .55) {
    const i = this.cursor;
    this.cursor = (i + 1) % this.capacity;
    this.at.setXYZW(i, x, y, z, size);
    const { r, g, b } = this.tint.setHex(color);
    this.paint.setXYZW(i, r, g, b, solid);
    this.drift.set([vx, vy, vz], i * 3);
    this.age[i] = 0;
    this.strength[i] = solid;
    this.busy = .6;
  }

  update(dt: number) {
    this.sprites.visible = (this.busy -= dt) > 0;
    if (!this.sprites.visible) return;
    for (let i = 0; i < this.capacity; i++) {
      if (this.age[i] >= 1) continue;
      const age = this.age[i] = Math.min(1, this.age[i] + dt / .55), j = i * 3;
      // Transparent quads still run the fragment shader. Collapse expired puffs.
      if (age === 1) {
        this.at.setW(i, 0);
        continue;
      }
      this.paint.setW(i, this.strength[i] * (1 - age) ** 1.2);
      this.at.setXYZW(i, this.at.getX(i) + this.drift[j] * dt, this.at.getY(i) + this.drift[j + 1] * dt,
        this.at.getZ(i) + this.drift[j + 2] * dt, this.at.getW(i) + dt * 2.1);
    }
    this.at.needsUpdate = this.paint.needsUpdate = true;
  }
}

export class HitEffects {
  private capacity = 420;
  private points = new Float32Array(this.capacity * 3);
  private velocities = new Float32Array(this.capacity * 3);
  /** The colour each spark starts with, and how long it has left. */
  private heat = new Float32Array(this.capacity * 3);
  private life = new Float32Array(this.capacity);
  private cursor = 0;
  private sparkPositions = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3);
  private sparkVelocity = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3);
  private sparkColors = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3);
  private position = new THREE.Vector3();
  private tint = new THREE.Color();
  private activeUntil = 0;
  private sparks: THREE.Sprite;
  private loot = glow(0x74edff,1.9);
  private collected = 0;
  private dust = new Dust();
  private stains: Stains;
  private trail = 0;
  private aloft = false;

  constructor(scene: THREE.Scene) {
    // WebGPU point primitives are one pixel wide. Billboard the textured sparks instead.
    const material = new SpriteNodeMaterial({
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
    });
    material.positionNode = instancedDynamicBufferAttribute(this.sparkPositions, "vec3");
    const tint = instancedDynamicBufferAttribute(this.sparkColors, "vec3" as const);
    material.colorNode = texture(halo).mul(varying(tint));
    const velocity = instancedDynamicBufferAttribute(this.sparkVelocity, "vec3" as const);
    const travel = cameraViewMatrix.mul(vec4(velocity, 0)).xy;
    material.rotationNode = atan(travel.y, travel.x.add(.0001));
    material.scaleNode = vec2(travel.length().mul(.058).clamp(.085,.56), .064);
    const sparks = new THREE.Sprite(material);
    sparks.count = this.capacity;
    sparks.frustumCulled = false;
    this.sparks = sparks;
    this.stains = new Stains(scene);
    scene.add(sparks,this.loot,this.dust.sprites);
  }

  private floor: Floor = () => 0;
  lay(floor: Floor) {
    this.floor = floor;
  }

  /** A new stage starts on clean ground. */
  clear() {
    this.stains.clear();
    this.dust.clear();
    this.life.fill(0);
    this.activeUntil = this.collected = this.trail = 0;
    this.aloft = false;
    this.sparks.visible = this.loot.visible = false;
  }

  /** Earth thrown up around something that is climbing out of it. */
  emerge(x: number, y: number, z: number, size: number, map: string) {
    if (!preferences.effects) return;
    for (let i = 0; i < (preferences.economy ? 2 : 4); i++) {
      const a = Math.random() * 2 * Math.PI, out = Math.random() * .35 * size;
      this.dust.puff(x + Math.sin(a) * out, y + .12, z + Math.cos(a) * out, Math.sin(a) * 1.3, Math.cos(a) * 1.3, .5 * size, soil(map), .5, .9);
    }
  }

  /** What a body leaves behind as it drops. */
  spill(x: number, y: number, z: number, size: number, { mist, stain }: { mist: number; stain?: number }) {
    if (!preferences.effects) return;
    for (let i = 0; i < (preferences.economy ? 1 : 2); i++) {
      const a = Math.random() * 2 * Math.PI;
      this.dust.puff(x, y + .7 * size + i * .3, z, Math.sin(a) * 1.4, Math.cos(a) * 1.4, .39 * size, mist, .47, .2);
    }
    if (stain !== undefined) this.stains.add(this.floor, x + Math.random() * .5 - .25, z + Math.random() * .5 - .25, (.48 + Math.random() * .33) * size, stain);
  }

  /** A boss hitting the ground. */
  quake(x: number, y: number, z: number, map: string) {
    if (!preferences.effects) return;
    for (let i = 0; i < 18; i++) {
      const a = (i + Math.random() * .6) / 18 * 2 * Math.PI;
      this.dust.puff(x + Math.sin(a) * 1.2, y + .2, z + Math.cos(a) * 1.2, Math.sin(a) * 6, Math.cos(a) * 6, 1.3, soil(map), .6);
    }
    this.burst(x, y + .5, z, 0xffa040, 60, 15, .5);
  }

  /** A shower of sparks from one point. */
  burst(x: number, y: number, z: number, color: number, count: number, speed: number, seconds = .3) {
    if (!preferences.effects) return;
    this.activeUntil = Math.max(this.activeUntil, seconds + .35);
    this.tint.setHex(color);
    // Pale fire would burn out to white, so every colour gives off the same light.
    const { r, g, b } = this.tint, level = 9 / Math.max(.2, r * .5 + g + b * .4);
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (i + 1) % this.capacity;
      this.life[i] = seconds * (.5 + Math.random());
      const j = i * 3, core = n % 4 === 0 ? 3.5 : 0;
      this.points[j] = x;
      this.points[j+1] = y;
      this.points[j+2] = z;
      this.heat[j] = r * level + core;
      this.heat[j+1] = g * level + core;
      this.heat[j+2] = b * level + core;
      this.velocities[j] = (Math.random() - .5) * speed;
      this.velocities[j+1] = Math.random() * speed * .78;
      this.velocities[j+2] = (Math.random() - .5) * speed;
    }
  }

  /** Dust behind a slide, under a landing, and out from a slam. */
  private kick(g: GameState, dt: number) {
    const landed = this.aloft && g.grounded, color = soil(g.map);
    this.aloft = !g.grounded;
    this.dust.update(dt);
    if (!preferences.effects) return;
    if (landed) {
      const slam = !!g.impact && g.realT - g.impact.at < .1, n = slam ? 16 : 6;
      for (let i = 0; i < n; i++) {
        const a = (i + Math.random() * .6) / n * 2 * Math.PI, x = Math.sin(a), z = Math.cos(a), push = slam ? 6.5 : 1.6;
        const out = slam ? .9 : .35;
        this.dust.puff(g.px + x * out, g.py + .12, g.pz + z * out, x * push, z * push, slam ? .9 : .7, color);
      }
    }
    this.trail -= dt;
    if (g.sliding && this.trail <= 0 && Math.hypot(g.vx, g.vz) > 4) {
      this.trail = .03;
      const side = Math.random() - .5;
      this.dust.puff(g.px - g.vx * .04, g.py + .1, g.pz - g.vz * .04, g.vx * .22 - g.vz * side * .3, g.vz * .22 + g.vx * side * .3, .7, color);
    }
  }

  update(g: GameState, camera: THREE.Camera, dt: number, pickedUp: boolean) {
    this.kick(g, dt);
    this.stains.update(dt);
    if (pickedUp) this.collected = .22;
    this.collected = Math.max(0,this.collected-dt);
    this.loot.visible = preferences.effects && this.collected > 0;
    this.loot.position.set(g.px,g.py+1.35-this.collected*5,g.pz);
    this.loot.material.opacity = this.collected*3;
    this.activeUntil -= dt;
    const hud = document.querySelector("#impacts");
    for (const hit of g.impacts) {
      this.position.set(hit.x, hit.y + 1.6, hit.z).project(camera);
      if (this.position.z > 1 || Math.abs(this.position.x) > 1 || Math.abs(this.position.y) > 1) continue;
      if (preferences.numbers && hud && hud.childElementCount < (preferences.economy ? 7 : 18)) {
        const label = document.createElement("b");
        label.textContent = String(Math.ceil(hit.damage));
        if (hit.crit) label.className = "crit";
        label.style.left = (50 + this.position.x * 50) + "%";
        label.style.top = (50 - this.position.y * 50) + "%";
        hud.append(label);
        label.onanimationend = () => label.remove();
      }
      const heavy = hit.crit || hit.lethal;
      this.burst(hit.x, hit.y + .96, hit.z, inkOf(hit.weapon), preferences.economy ? 5 : heavy ? 18 : 9, heavy ? 13 : 10, heavy ? .29 : .21);
    }
    g.impacts.length = 0;
    this.sparks.visible = preferences.effects && this.activeUntil > 0;
    if (!this.sparks.visible) return;
    // Keep the simulation ring intact and submit only live sparks in slot order.
    let count = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.velocities[j+1] -= 18 * dt;
      const t = this.life[i] -= dt;
      if (t <= 0) continue;
      const brightness = Math.min(.45, t);
      const offset = count++ * 3;
      for (let axis = 0; axis < 3; axis++) {
        const velocity = this.velocities[j+axis];
        this.points[j+axis] += velocity * dt;
        this.sparkPositions.array[offset+axis] = this.points[j+axis];
        this.sparkVelocity.array[offset+axis] = velocity;
        this.sparkColors.array[offset+axis] = this.heat[j+axis] * brightness;
      }
    }
    // Keep Three on the instanced shader when the last spark fades.
    if (count === 1) {
      this.sparkColors.setXYZ(1, 0, 0, 0);
      count = 2;
    }
    this.sparks.count = count;
    this.sparks.visible = count > 0;
    if (!count) return;
    for (const attr of [this.sparkPositions, this.sparkVelocity, this.sparkColors]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, count * 3);
      attr.needsUpdate = true;
    }
  }
}

export function radioMast() {
  const bars: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const beam = (a: THREE.Vector3, b: THREE.Vector3, width: number, red: boolean) => {
    const delta = b.clone().sub(a);
    const box = new THREE.BoxGeometry(width, delta.length(), width);
    box.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()));
    const center = a.clone().lerp(b, .5);
    box.translate(center.x, center.y, center.z);
    const color = new THREE.Color(red ? 0xf04318 : 0x95afb2);
    const colors = new THREE.BufferAttribute(new Float32Array(box.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    box.setAttribute("color", colors);
    bars.push(box);
  };
  const corner = (i: number, j: number) => {
    const radius = 1.48 - j * .18;
    const a = i * 2 * Math.PI / 3;
    return new THREE.Vector3(radius * Math.cos(a), j * 1.5, radius * Math.sin(a));
  };
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 3; i++) {
      const red = j % 2 === 1;
      beam(corner(i,j), corner(i,j+1), .15, red);
      beam(corner(i,j), corner(i+1,j), .09, red);
      beam(corner(i,j), corner(i+1,j+1), .075, red);
      beam(corner(i+1,j), corner(i,j+1), .075, red);
    }
  }
  beam(new THREE.Vector3(0,8.5,0), new THREE.Vector3(0,11,0), .13,true);
  beam(new THREE.Vector3(-1,8.8,0),new THREE.Vector3(1,8.8,0),.21,false);
  const tower = new THREE.Mesh(mergeGeometries(bars), new THREE.MeshLambertMaterial({vertexColors:true}));
  const signal = glow(0xff3514, 2.8);
  signal.position.set(0,11,0);
  tower.add(signal);
  return tower;
}
