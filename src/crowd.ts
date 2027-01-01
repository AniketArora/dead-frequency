import * as THREE from "three";
import { MeshStandardNodeMaterial, type Node, type NodeBuilder } from "three/webgpu";
import { float, texture, uv, vec2, vec3, vec4, abs, attribute, diffuseColor, luminance, mix, mrt, normalLocal, normalView, normalWorld, positionLocal, positionViewDirection, select, smoothstep, step, uniform, varying, vertexIndex } from "three/tsl";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GEAR, outfit, walkerGear, walkerShapes } from "./outfits";
import { actorPools, poolSheen, yardLamps } from "./local-light";

const frames = 24;
const capacity = 640;
/** One number carries both the pose and the outfit. Poses stay below this. */
export const WEAR = 256;

// Position rows occupy the top half, normals the bottom. Repeat the first
// pose after each clip so linear filtering wraps within that animation.
const rowsPerClip = frames + 1;
const pageWidth = 8192;
export function samplePoses(body: THREE.Object3D, parts: THREE.Mesh[], clips: THREE.AnimationClip[]) {
  const count = parts.reduce((n, part) => n + part.geometry.attributes.position.count, 0);
  const rows = rowsPerClip * clips.length;
  // Stack vertex pages vertically. Adjacent animation frames stay on adjacent
  // scanlines so the GPU can interpolate even on devices limited to 8K textures.
  const pages = Math.ceil(count/pageWidth), width = Math.ceil(count/pages);
  const stride = width * 4;
  const pixels = new Uint16Array(stride * rows * pages * 2);
  const heights = new Float32Array(count);
  const half = THREE.DataUtils.toHalfFloat;
  const point = new THREE.Vector3();
  const normal = new THREE.Vector4();
  const normalMatrix = new THREE.Matrix3();
  const direction = new THREE.Vector3();
  const mixer = new THREE.AnimationMixer(body);
  for (const [index,clip] of clips.entries()) {
    mixer.clipAction(clip).play();
    for (let frame = 0; frame < frames; frame++) {
      mixer.setTime(clip.duration * frame / frames);
      body.updateMatrixWorld(true);
      const start = (frame + index * rowsPerClip) * stride;
      let floor = Infinity;
      let vertex = 0;
      for (const part of parts) {
        const normals = part.geometry.attributes.normal;
        normalMatrix.getNormalMatrix(part.matrixWorld);
        for (let i = 0; i < normals.count; i++) {
          part.getVertexPosition(i,point).applyMatrix4(part.matrixWorld);
          const offset = start + Math.floor(vertex/width)*rows*stride + (vertex%width)*4;
          pixels[offset] = half(point.x);
          heights[vertex] = point.y;
          pixels[offset+2] = half(point.z);
          floor = Math.min(floor,point.y);
          normal.set(normals.getX(i),normals.getY(i),normals.getZ(i),0);
          if (part instanceof THREE.SkinnedMesh) part.applyBoneTransform(i,normal);
          direction.set(normal.x,normal.y,normal.z).applyNormalMatrix(normalMatrix);
          const row = offset + rows * pages * stride;
          pixels[row] = half(direction.x);
          pixels[row+1] = half(direction.y);
          pixels[row+2] = half(direction.z);
          vertex++;
        }
      }
      for (let i = 0; i < count; i++) {
        pixels[start + Math.floor(i/width)*rows*stride + 4*(i%width) + 1] = half(heights[i] - floor);
      }
    }
    for (let page=0; page<pages*2; page++) {
      const first = index * rowsPerClip + page*rows;
      pixels.copyWithin((first + frames) * stride, first * stride, (first + 1) * stride);
    }
    mixer.stopAllAction();
  }
  const poses = new THREE.DataTexture(pixels,width,rows*pages*2,THREE.RGBAFormat,THREE.HalfFloatType);
  poses.userData.rows = rows;
  poses.minFilter = poses.magFilter = THREE.LinearFilter;
  poses.needsUpdate = true;
  return poses;
}

/** Turns the white of a scorpion's eye into a lit amber one. The pupil stays black. */
const amber = new THREE.Color().setRGB(4.4,1.5,.12);
/** Linear colours for the wraith's own materials. The eyes are brighter than white so they burn in the dark. */
const WRAITH: Record<string, [number, number, number]> = {
  "Magic glow": [1.5, 5.2, 5.8], "Dark eye": [.002, .003, .005], Bone: [.5, .53, .44], "Wraith robe": [.03, .056, .068],
};

// Keep vertex order identical to the pose texture, including rigid animated limbs.
function crowdGeometry(parts: THREE.Mesh[], name: string) {
  return mergeGeometries(parts.map(part => {
    const geo = new THREE.BufferGeometry();
    const {position, uv} = part.geometry.attributes;
    geo.setIndex(part.geometry.index);
    geo.setAttribute("position",position);
    geo.setAttribute("normal",part.geometry.attributes.normal);
    if (uv || name === "ghost") geo.setAttribute("uv",uv ?? new THREE.BufferAttribute(new Float32Array(position.count*2),2));
    const color = (part.material as THREE.MeshStandardMaterial).color.clone();
    if (name === "zribcage") color.setHex(0xc4dfc8);
    if (name === "ghost") color.setRGB(...(WRAITH[(part.material as THREE.Material).name] ?? color.toArray()));
    // Bleached linen, so the wrapped dead stand clear of the sand.
    if (name === "mummy") color.multiply(new THREE.Color(0xe2d6b8));
    if (name === "scorpion") color.setRGB(.5,.36,.32);
    const eyes = name === "scorpion" && part instanceof THREE.SkinnedMesh ? part.skeleton.bones.map(bone => /Eye/.test(bone.name)) : [];
    const colors = new Float32Array(position.count*3);
    for (let i=0; i<position.count; i++) {
      if (eyes[part.geometry.attributes.skinIndex?.getX(i)]) amber.toArray(colors,3*i);
      else color.toArray(colors,3*i);
    }
    geo.setAttribute("color",new THREE.BufferAttribute(colors,3));
    return geo;
  }));
}

function crowdMaterial(map: THREE.Texture | null, poses: THREE.DataTexture, opacity: number, rim: THREE.Vector3, wears: boolean) {
  const walk = attribute("walk", "vec4");
  const worn = walk.w.div(WEAR).floor();
  const frame = walk.w.sub(worn.mul(WEAR));
  const row = frame.add(frame.div(frames).floor()).add(.5);
  const column = vertexIndex.toFloat().add(.5).div(poses.image.width);
  const x = column.fract();
  const y = row.add(column.floor().mul(Number(poses.userData.rows))).div(poses.image.height);
  const pose = (offset: number) => texture(poses, vec2(x, y.add(offset))).level(float(0)).xyz;
  const clothes = map && wears ? outfit(map, varying(worn)) : null;
  // Fittings carry a texture coordinate below zero: -1 is always on, and each step below that is one piece of headgear.
  const piece = uv().x.negate().sub(1);
  class CrowdMaterial extends MeshStandardNodeMaterial {
    override setupPosition(builder: NodeBuilder) {
      // Apply the shared pose before Three transforms each instance into world space.
      const body = pose(0).toVar();
      const look = attribute("silhouette", "vec2");
      const height = body.y.mul(look.y);
      const shoulders = smoothstep(.48, .74, height).mul(smoothstep(.83, 1.03, height).oneMinus());
      body.x.mulAssign(shoulders.mul(look.x).add(1));
      positionLocal.assign(clothes ? select(piece.lessThan(.5).or(abs(piece.sub(clothes.gear)).lessThan(.5)), body, vec3(0)) : body);
      normalLocal.assign(pose(.5));
      return super.setupPosition(builder);
    }
  }
  const material = new CrowdMaterial({
    map, vertexColors: true, opacity, depthWrite: opacity === 1,
  });
  // Crowd instances are compacted into new slots each frame. Reject temporal history on those silhouettes.
  material.mrtNode = mrt({ velocity: vec2(2) });
  // Faded bodies blend into the scene before the operator is drawn, so they never wash him out.
  if (opacity < 1) material.setValues({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const skin = step(0,uv().x);
  if(map) material.colorNode = mix(vec4(1),clothes ? vec4(clothes.color,1) : texture(map),skin);
  // Physically shaded, so the lamps catch wet skin and fresh blood while the cloth stays matte. Fittings are dull gear.
  material.roughnessNode = clothes ? mix(float(.7), clothes.roughness, skin) : float(.78);
  material.metalnessNode = float(0);
  const edge = normalView.dot(positionViewDirection).saturate().oneMinus();
  // An elite's colour gathers at its outline, so the body keeps its detail. A hit or a tell is bright enough to reach the
  // rest of it, and even that brightens its own colours instead of painting over them.
  const fill = smoothstep(.12, .5, luminance(walk.rgb)).mul(diffuseColor.rgb.mul(.8).add(.04)).add(.09);
  const light = walk.rgb.mul(edge.mul(edge).mul(1.7).add(fill)).add(uniform(rim).mul(wears ? skin.mul(.7).add(.3) : 1).mul(edge.pow(3).add(smoothstep(.36,.5,edge).mul(.045))));
  // Wall lamps at Station 07 light whoever walks through their pools.
  const pooled = light.add(diffuseColor.rgb.mul(actorPools(normalWorld.y)).mul(.9))
    .add(poolSheen(normalWorld, material.roughnessNode as Node<"float">, undefined, yardLamps()));
  material.emissiveNode = clothes ? pooled.add(clothes.glow.mul(skin)) : pooled;
  return material;
}

export const ACTOR_SHADOW_LAYER = 1;
export const MAX_ACTOR_SHADOWS = 12;

// Keep the shared pose atlas intact. Only the triangle list changes when an
// outfit enters or leaves this batch, including independent fade and shadow passes.
function gearFilter(geometry: THREE.BufferGeometry) {
  const index = geometry.index!.clone();
  const uv = geometry.attributes.uv;
  const groups = Array.from({length: Object.keys(GEAR).length}, () => [] as number[]);
  for (let i=0; i<index.count; i+=3) {
    const gear = Math.max(0, -1-uv.getX(index.getX(i)));
    groups[gear].push(index.getX(i),index.getX(i+1),index.getX(i+2));
  }
  geometry.setIndex(index);
  index.array.set(groups[0]);
  let previous = -1;
  return (mask: number) => {
    if (mask === previous) return;
    previous = mask;
    let count = groups[0].length;
    for (let gear=1; gear<groups.length; gear++) {
      if (!(mask & (1 << gear))) continue;
      index.array.set(groups[gear], count);
      count += groups[gear].length;
    }
    geometry.setDrawRange(0, count);
    const base = groups[0].length;
    if (count > base) {
      index.addUpdateRange(base, count - base);
      index.needsUpdate = true;
    }
  };
}

function batch(source: THREE.BufferGeometry, material: THREE.Material, filterGear: boolean, indices?: Uint16Array, limit = capacity) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",source.attributes.position);
  geo.setAttribute("normal",source.attributes.normal);
  geo.setAttribute("color",source.attributes.color);
  if (source.attributes.uv) geo.setAttribute("uv",source.attributes.uv);
  geo.setIndex(indices ? new THREE.BufferAttribute(indices,1) : source.index);
  const walk = new THREE.InstancedBufferAttribute(new Float32Array(limit*4),4);
  const silhouette = new THREE.InstancedBufferAttribute(new Float32Array(limit*2),2);
  geo.setAttribute("walk",walk.setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("silhouette",silhouette.setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.InstancedMesh(geo,material,limit);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return { mesh, walk, silhouette, gear: 0, filter: filterGear ? gearFilter(geo) : undefined };
}

export type Plate = (joint: string, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, glow?: number, gear?: keyof typeof GEAR) => void;

/**
 * Fixes rigid parts to a rig and bakes them into the pose atlas with the body.
 * A `bare` body keeps the rig's motion and leaves its own skin out.
 */
export function dressed(parent: THREE.Group, name: string, body: THREE.Object3D, clip: THREE.AnimationClip, lod: Uint16Array | undefined, dress: (plate: Plate) => void, bare = false) {
  const skins: [THREE.Object3D, THREE.Object3D][] = [];
  if (bare) body.traverse(part => { if (part instanceof THREE.Mesh) skins.push([part, part.parent!]); });
  for (const [skin] of skins) skin.removeFromParent();
  const fittings: THREE.Mesh[] = [];
  dress((joint, geo, color, x, y, z, glow = 1, gear = "none") => {
    const uv = geo.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setX(i,-1-GEAR[gear]);
    const mesh = new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color}));
    mesh.material.color.multiplyScalar(glow);
    mesh.position.set(x,y,z);
    body.getObjectByName(joint)!.add(mesh);
    fittings.push(mesh);
  });
  const crowd=new AnimatedCrowd(parent,name,body,clip,lod);
  for(const part of fittings) {
    part.removeFromParent();
    part.geometry.dispose();
    (part.material as THREE.Material).dispose();
  }
  for (const [skin, home] of skins) home.add(skin);
  return crowd;
}

/** Bodies built on the common dead, so they share its walk, run, punch and fall. */
export const HUMANOID = new Set(["zombie", "riot", "cactus", "bones"]);
/** The ones that keep its skin, and so wear clothes. */
const CLOTHED = new Set(["zombie", "riot", "cactus"]);

/** Seconds a body takes to recover its stance after a blow. */
const RECOVER = .45;
/** The punch clip has the fist fully out on this fraction of its length. */
const IMPACT = 6 / 23;

export type Swing = { clip: number | undefined; lean: number; reach: number; glow: number };
const settled: Swing = { clip: undefined, lean: 0, reach: 0, glow: 0 };

/**
 * How a body moves through a contact blow. It rocks back and lights up while the blow winds up,
 * then snaps forward so the fist is out on the frame the damage lands. `left` is the wind-up still
 * to go, `total` its full length and `since` the time since the last blow.
 */
export function swingPose(left: number, total: number, since: number, style: "standard" | "heavy" | "quick" = "standard"): Swing {
  const recover = style === "heavy" ? .53 : style === "quick" ? .30 : RECOVER;
  const windback = style === "heavy" ? .41 : style === "quick" ? .21 : .3;
  const drive = style === "quick" ? .39 : .34;
  if (left > 0) {
    const t = 1 - Math.min(1, left / total);
    const back = Math.sin(Math.min(1, t / .7) * Math.PI / 2), snap = Math.max(0, (t - .7) / .3) ** 2;
    return { clip: IMPACT * (t * .5 + snap * .5), lean: -windback * back * (1 - snap) + drive * snap, reach: -.12 * back * (1 - snap) + drive * snap, glow: t };
  }
  if (since >= recover) return settled;
  const t = since / recover, rest = (1 - t) ** 2;
  return { clip: IMPACT + (1 - IMPACT) * t, lean: drive * rest, reach: drive * rest, glow: 0 };
}

export class AnimatedCrowd {
  private transform = new THREE.Object3D();
  private near;
  private far;
  private distant;
  private faded;
  private caster;
  private batches;
  readonly duration: number;
  private fit: number;
  private walker: boolean;

  constructor(parent: THREE.Group, name: string, body: THREE.Object3D, clip: THREE.AnimationClip, indices?: Uint16Array) {
    this.duration = clip.duration;
    this.fit = body.userData.fit;
    this.walker = name==="zombie";
    const parts: THREE.Mesh[] = [];
    body.traverse(part => { if (part instanceof THREE.Mesh) parts.push(part); });
    // Keep the fittings' indices intact. Only the first submesh shares the walker's LOD.
    const fitted = CLOTHED.has(name) && parts.length > 1;
    if (indices && fitted) parts.sort((a,b)=>Number(b instanceof THREE.SkinnedMesh)-Number(a instanceof THREE.SkinnedMesh));
    const geometry = crowdGeometry(parts,name);
    const filterGear = this.walker && fitted;
    const bareLod = this.walker && fitted ? indices : undefined;
    if (indices && fitted) {
      // Keep silhouette pieces at range. Tiny fittings like teeth and fingers disappear first.
      const equipment:number[]=[];
      let start=parts[0].geometry.index!.count;
      for(const part of parts.slice(1)){
        const end=start+part.geometry.index!.count;
        part.geometry.computeBoundingSphere();
        if(part.geometry.boundingSphere!.radius>=.085) {
          for(let i=start;i<end;i++) equipment.push(geometry.index!.getX(i));
        }
        start=end;
      }
      const far = new Uint16Array(indices.length + equipment.length);
      far.set(indices);
      far.set(equipment, indices.length);
      indices = far;
    }
    const clips = [clip];
    if (HUMANOID.has(name)) {
      for (const action of ["jog","punch-cross","death-d"]) {
        clips.push(THREE.AnimationClip.findByName(body.userData.clips,action) ?? clip);
      }
    }
    const poses = samplePoses(body,parts,clips);
    const map = (parts[0].material as THREE.MeshStandardMaterial).map;
    // Each wraith brings a light of its own.
    const rim = name === "ghost" ? new THREE.Vector3() : new THREE.Vector3(.24,.072,.019), wears = CLOTHED.has(name);
    const material = crowdMaterial(map,poses,1,rim,wears);
    this.near = batch(geometry,material,filterGear);
    this.far = indices ? batch(geometry,material,filterGear,indices) : this.near;
    this.distant = bareLod ? batch(geometry,material,false,bareLod) : this.far;
    this.faded = batch(geometry,crowdMaterial(map,poses,.36,rim,wears),filterGear);
    this.faded.mesh.renderOrder = .5;
    this.caster = batch(geometry,material,filterGear,indices,MAX_ACTOR_SHADOWS * 2);
    this.caster.mesh.castShadow = true;
    this.caster.mesh.layers.set(ACTOR_SHADOW_LAYER);
    this.batches = indices ? [this.near,this.far,this.faded,this.caster] : [this.near,this.faded,this.caster];
    if (bareLod) this.batches.push(this.distant);
    for (const {mesh} of this.batches) {
      mesh.name = name;
      parent.add(mesh);
    }
  }

  get count() {
    return this.batches.reduce((total, {mesh}) => total + mesh.count, 0) - this.caster.mesh.count;
  }

  begin() {
    for (const batch of this.batches) {
      batch.mesh.count = 0;
      batch.gear = 0;
    }
  }

  /** `wear` is an outfit from `outfitOf`. Bodies without clothes ignore it. */
  add(x: number, y: number, z: number, yaw: number, scale: number, light: THREE.Color,
      seconds: number, id: number, detailed: boolean, fades: boolean, tilt = 0, build = 1, action = 0, progress?: number, wear = 0, casts = false, shoulders = 0, roll = 0, distant = false) {
    const batch = fades ? this.faded : detailed ? this.near : distant ? this.distant : this.far;
    const {mesh,walk,silhouette} = batch;
    if (mesh.count === capacity) return;
    if (batch.filter) batch.gear |= 1 << walkerGear[wear];
    const t = this.transform;
    t.position.set(x,y,z);
    t.rotation.set(tilt,yaw,roll,"YXZ");
    const shape=this.walker ? walkerShapes[wear] : undefined;
    const size=scale*this.fit;
    t.scale.set(size*build*(shape?.[0]??1),size*(shape?.[1]??1),size*(shape?.[2]??1));
    t.updateMatrix();
    if(shape){
      const m=t.matrix.elements;
      for(let i=0;i<3;i++) m[4+i]+=m[i]*shape[3];
    }
    mesh.setMatrixAt(mesh.count,t.matrix);
    const phase = (seconds/this.duration + id*.618034) % 1;
    const frame = wear*WEAR + action*frames + (progress === undefined ? phase*frames : Math.min(1,Math.max(0,progress))*(frames-1));
    silhouette.setXY(mesh.count, shoulders, this.fit / 1.82);
    walk.setXYZW(mesh.count++, light.r,light.g,light.b,frame);
    if (casts && this.caster.mesh.count < this.caster.mesh.instanceMatrix.count) {
      if (this.caster.filter) this.caster.gear |= 1 << walkerGear[wear];
      const index = this.caster.mesh.count++;
      this.caster.mesh.setMatrixAt(index, t.matrix);
      this.caster.walk.setXYZW(index, 0, 0, 0, frame);
      this.caster.silhouette.setXY(index, shoulders, this.fit / 1.82);
    }
  }

  end() {
    for (const {mesh,walk,silhouette,filter,gear} of this.batches) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      filter?.(gear);
      for (const attr of [mesh.instanceMatrix,walk,silhouette]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,mesh.count*attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
}
