import { brushMap } from "./reclamation";
import * as THREE from "three";
import { type Node, MeshBasicNodeMaterial } from "three/webgpu";
import {
  Fn, If, atan, attribute, cameraPosition, cameraViewMatrix, float, fwidth, materialColor, mix, normalLocal, positionLocal, positionWorld,
  smoothstep, step, texture, time, uniform, varying, vec2, vec3, vec4,
} from "three/tsl";
import { concreteMap } from "./yard-art";
import { localLight, localReflection, probeStrength, siteLit, siteReflection } from "./local-light";
import { rippleSlope } from "./puddle";
import { bakeYardShade } from "./yard-shade";
import { far, LOOKS } from "./atmosphere";
import { FINAL_RING } from "./sim/game";
import { trails } from "./sim/trails";
import { yardTrails } from "./sim/yard-trails";
import { type Block, GROUND_CELL, arenaRadius, serviceRoad, stations } from "./sim/yard";

/** Side of one culling chunk, in metres. */
export const CHUNK = 16;
const CELL = GROUND_CELL;
const STEPS = CHUNK / CELL;

type Chunk = { box: THREE.Box3; start: number };

/**
 * A round height field cut into square chunks. Every chunk owns one run of the index,
 * so a single draw call can cover exactly the chunks the camera sees.
 */
export class GroundMesh {
  readonly geometry = new THREE.BufferGeometry();
  readonly chunks: Chunk[] = [];
  private vertices: (i: number, j: number) => number;
  private rows: Uint16Array | Uint32Array;
  private seen: number[] = [];
  private next: number[] = [];
  private center = new THREE.Vector3();
  private extent = new THREE.Vector3();

  constructor(radius: number, height: (x: number, z: number) => number, tile = 1) {
    const reach = Math.ceil(radius / CHUNK);
    const side = 2 * reach * STEPS + 1;
    const at = (n: number) => n * CELL - reach * CHUNK;
    // One extra row all round gives border vertices the same smooth normal as the rest.
    const wide = side + 2;
    const heights = new Float32Array(wide * wide);
    for (let i = 0; i < wide; i++) for (let j = 0; j < wide; j++) heights[i * wide + j] = height(at(i - 1), at(j - 1));

    const ids = new Int32Array(side * side).fill(-1);
    this.vertices = (i, j) => {
      const a = i + reach * STEPS, b = j + reach * STEPS;
      return a < 0 || a >= side || b < 0 || b >= side ? -1 : ids[a * side + b];
    };
    const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
    const n = new THREE.Vector3();
    const vertex = (i: number, j: number) => {
      const key = i * side + j;
      if (ids[key] >= 0) return ids[key];
      const h = (di: number, dj: number) => heights[(i + 1 + di) * wide + j + 1 + dj];
      n.set(h(-1, 0) - h(1, 0), 2 * CELL, h(0, -1) - h(0, 1)).normalize();
      position.push(at(i), h(0, 0), at(j));
      normal.push(n.x, n.y, n.z);
      uv.push(at(i) / tile, at(j) / tile);
      return ids[key] = position.length / 3 - 1;
    };
    for (let ci = 0; ci < 2 * reach; ci++) for (let cj = 0; cj < 2 * reach; cj++) {
      const x = at(ci * STEPS), z = at(cj * STEPS);
      if (Math.hypot(Math.max(x, -x - CHUNK, 0), Math.max(z, -z - CHUNK, 0)) >= radius) continue;
      const start = index.length;
      let low = Infinity, high = -Infinity;
      for (let i = ci * STEPS; i < (ci + 1) * STEPS; i++) for (let j = cj * STEPS; j < (cj + 1) * STEPS; j++) {
        const a = vertex(i, j), b = vertex(i, j + 1), c = vertex(i + 1, j), d = vertex(i + 1, j + 1);
        index.push(a, b, c, b, d, c);
        for (const v of [a, b, c, d]) {
          low = Math.min(low, position[v * 3 + 1]);
          high = Math.max(high, position[v * 3 + 1]);
        }
      }
      this.chunks.push({ start, box: new THREE.Box3(new THREE.Vector3(x, low, z), new THREE.Vector3(x + CHUNK, high, z + CHUNK)) });
    }
    this.rows = position.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index);
    const { geometry } = this;
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(normal), 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
    geometry.setIndex(new THREE.BufferAttribute(this.rows.slice(), 1));
    geometry.index!.setUsage(THREE.DynamicDrawUsage);
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius * 2);
    this.seen = this.chunks.map((_, i) => i);
  }

  /** Bake soft contact darkening around solid cover into the vertex lighting once per map. */
  bakeOcclusion(blocks: readonly Block[], colors: Float32Array) {
    const shade = new Float32Array(colors.length / 3);
    for (const { x, z, width, depth, kind } of blocks) {
      if (kind === "arch" || kind === "fence") continue;
      const w = width / 2, d = depth / 2;
      for (let i = Math.ceil((x-w-3)/CELL); i <= (x+w+3)/CELL; i++) {
        for (let j = Math.ceil((z-d-3)/CELL); j <= (z+d+3)/CELL; j++) {
          const id = this.vertices(i, j);
          if (id < 0) continue;
          const dx = Math.max(0, Math.abs(i*CELL-x)-w), dz = Math.max(0, Math.abs(j*CELL-z)-d);
          shade[id] = Math.max(shade[id], .24 * Math.exp(-.6 * (dx*dx + dz*dz)));
        }
      }
    }
    for (let i = 0; i < shade.length; i++) {
      if (!shade[i]) continue;
      for (let c = 0; c < 3; c++) colors[i*3+c] *= 1-shade[i];
    }
  }

  /**
   * Draws only the chunks inside the frustum and less than `depth` metres down the view.
   * Boxes are tested whole, so a chunk with any visible corner always stays. Returns the count.
   */
  cull(frustum: THREE.Frustum, eye: THREE.Vector3, forward: THREE.Vector3, depth: number): number {
    const { next, center, extent } = this;
    next.length = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      const { box } = this.chunks[i];
      box.getCenter(center).sub(eye);
      box.getSize(extent).multiplyScalar(.5);
      const half = extent.x * Math.abs(forward.x) + extent.y * Math.abs(forward.y) + extent.z * Math.abs(forward.z);
      const middle = center.dot(forward);
      if (middle - half > depth || middle + half < 0 || !frustum.intersectsBox(box)) continue;
      next.push(i);
    }
    if (next.length === this.seen.length && next.every((id, i) => id === this.seen[i])) return next.length;
    [this.seen, this.next] = [next, this.seen];
    const index = this.geometry.index!;
    const run = STEPS * STEPS * 6;
    this.seen.forEach((id, i) => {
      const { start } = this.chunks[id];
      index.array.set(this.rows.subarray(start, start + run), i * run);
    });
    this.geometry.setDrawRange(0, this.seen.length * run);
    index.clearUpdateRanges();
    index.addUpdateRange(0, this.seen.length * run);
    index.needsUpdate = true;
    return this.seen.length;
  }
}

/** The floor runs past the outer wall until the haze has closed over it. In the crypt it stops at the walls. */
export const floorRadius = (map: string, inVault: boolean, haze: number) => inVault ? 15.9 : arenaRadius(map) + haze;

const ATLAS = 2304;
/** Width of the square that painted markings cover. It always holds the whole playable disk. */
export const marksSpan = (map: string) => map === "yard" ? 384 : 288;

/** Paint that sits on the ground: shadows under props, light pools, blood and wheel ruts. */
export class Marks {
  readonly c: CanvasRenderingContext2D;
  private canvas = document.createElement("canvas");

  constructor(readonly span: number, size = ATLAS) {
    this.canvas.width = this.canvas.height = size;
    this.c = this.canvas.getContext("2d")!;
    this.c.translate(size / 2, size / 2);
    this.c.scale(size / span, size / span);
    this.c.lineCap = this.c.lineJoin = "round";
  }

  /** A soft round stain. `color` is #rrggbbaa. */
  pool(x: number, z: number, r: number, color: string) {
    const fade = this.c.createRadialGradient(x, z, 0, x, z, r);
    fade.addColorStop(0, color);
    fade.addColorStop(1, color.slice(0, 7) + "00");
    this.c.fillStyle = fade;
    this.c.fillRect(x - r, z - r, r * 2, r * 2);
  }

  line(points: readonly (readonly [number, number])[], width: number, color: string) {
    const { c } = this;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(...points[0]);
    // Curve through the midpoints, so corners stay soft without leaving the route.
    for (let i = 1; i < points.length - 1; i++) {
      const [x, z] = points[i], [nx, nz] = points[i + 1];
      c.quadraticCurveTo(x, z, (x + nx) / 2, (z + nz) / 2);
    }
    c.lineTo(...points.at(-1)!);
    c.stroke();
  }

  texture(srgb = false) {
    const map = new THREE.CanvasTexture(this.canvas);
    map.flipY = false;
    if (srgb) map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }
}

/** Red: trail strength, falling off from the centreline. Green: rough patches. Blue: yard shadow or lamplight. */
export function trailMap(map: string, seed: number, lit: { x: number; z: number }[] = []) {
  const splat = new Marks(marksSpan(map), 1024);
  const { c } = splat;
  c.fillStyle = "#000";
  c.fillRect(-splat.span / 2, -splat.span / 2, splat.span, splat.span);
  c.globalCompositeOperation = "lighter";
  const routes = map === "yard" ? yardTrails(seed) : trails[map] ?? [];
  for (const { half, points } of routes) {
    // Ten nested strokes build a ramp the shader can cut a crisp, ragged edge from.
    for (let i = 0; i < 10; i++) splat.line(points, 2 * half * (1.75 - i * .13), "#1c0000");
  }
  splat.pool(0, 0, 9, "#ff0000ff");
  const roll = (n: number) => { const v = Math.sin(n * 91.7 + seed * .37) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < 150; i++) {
    const r = Math.sqrt(roll(i)) * arenaRadius(map) * 1.02, a = i * 2.39996;
    splat.pool(Math.cos(a) * r, Math.sin(a) * r, 5 + roll(i + 400) * 13, "#00c000" + (roll(i + 800) > .5 ? "ff" : "90"));
  }
  if(map==="yard") bakeYardShade(c,LOOKS.yard.sunFrom);
  else for (const { x, z } of lit) splat.pool(x, z, 7.5, "#0000ffff");
  return splat.texture();
}

export type GroundLook = {
  /** Lights the floor from the operator's lamp. */
  lamp: THREE.PointLight;
  marks: THREE.Texture;
  trails?: THREE.Texture;
  /** Second photo, for maps that mix two surfaces. */
  cover?: THREE.Texture;
  pavement?: THREE.Texture;
  haze: THREE.Color;
  actorShadow: Node<"float">;
};

/** Values the floor reads every frame. */
export const floorState = {
  rain: uniform(0),
  wetness: uniform(.24),
  yardLight: uniform(new THREE.Vector3(1,1,1)),
  /** 0 to 1 as the Burn Grid floor heats up. */
  heat: uniform(0),
  /** 1 while the final boss arena is closed. */
  ring: uniform(0),
};

// Intersect the eye-to-mirrored-lamp segment with the deck. Rough surfaces
// stretch highlights along the sightline while keeping their width across it.
function lampImage(x: number, height: number, z: number, width: number, spread: number) {
  const axis = vec2(x,z).sub(cameraPosition.xz);
  const center = cameraPosition.xz.add(axis.mul(cameraPosition.y.div(cameraPosition.y.add(height).max(.1))));
  const offset = positionWorld.xz.sub(center);
  const direction = axis.div(axis.length().max(.01));
  const transverseSq = offset.dot(offset).sub(offset.dot(direction).mul(offset.dot(direction))).max(0).div(width * width);
  const along = offset.dot(direction).div(spread);
  return transverseSq.add(along.mul(along)).negate().exp();
}

const yardSurface = (map: THREE.Texture, ink: any, look: GroundLook, splat: Node<"vec4">) => {
  const base = materialColor.rgb.toVar();
  const xy = positionWorld.xz;
  const p = xy.abs(), side = p.x.min(p.y), along = p.x.max(p.y);
  const grain = texture(map,xy.mul(.23)).g;
  const grit = texture(map).g.mul(.72).add(grain.mul(.28));
  const pixel = fwidth(xy).toVar();
  const aa = pixel.x.max(pixel.y).mul(.48).clamp(.009,.12).toVar();
  const line = (distance: Node<"float">, width: number) =>
    smoothstep(aa.negate(),aa,distance.sub(width)).oneMinus();
  // Filter both ends of each dash using the pixel footprint in world units.
  const dash = (phase: Node<"float">, period: number, gap: number) =>
    line(phase.sub(gap / 2).fract().sub(.5).abs().mul(period), period * (1 - gap) / 2);
  ink.mulAssign(grit.mul(1.7).add(.73));
  const wear = smoothstep(.045,.19,grit).mul(.27).add(.14);
  const perimeter = smoothstep(161,173,along.add(grit.mul(5)));
  const road = smoothstep(4,4.65,side.add(grit.mul(.36))).oneMinus().mul(perimeter.oneMinus());
  const concrete = texture(concreteMap(),xy.div(12).add(.125));
  const slabs = concrete.r;
  const asphalt = texture(look.pavement ?? map,xy.mul(vec2(.056,.05)).add(vec2(.49,.43))).rgb;
  // Slab staining stays subtle: at night broad pale patches read as snow rather than worn concrete.
  const pavement = asphalt.mul(1.52).add(vec3(.012,.017,.024)).mul(slabs.mul(.42).add(.52)).mul(vec3(.84,.78,.72));
  base.assign(mix(base.mul(vec3(.78,.78,.85)),pavement,road));
  const r = p.length();
  base.assign(mix(pavement,base,smoothstep(8,15,r)));
  If(r.lessThan(6.6), () => {
    const joint = xy.div(3).fract().sub(.5).abs().mul(3);
    const seam = line(joint.x.min(joint.y),.0225);
    base.assign(pavement.mul(1.08).mul(seam.mul(.35).oneMinus()));
    const stripes = dash(atan(xy.y,xy.x).mul(10.1859),.6,.48);
    const rim = line(r.sub(5.78).abs(),.14).max(line(r.sub(6.14).abs(),.18).mul(stripes).mul(.5));
    const letter = line(p.x.sub(1.42).abs(),.34).mul(line(p.y,2.15)).max(line(p.x,1.38).mul(line(p.y,.33)));
    base.assign(mix(base,vec3(.75,.79,.72),letter.mul(wear).mul(.19)));
    base.assign(mix(base,vec3(1,.47,.045),rim.mul(wear)));
  }).ElseIf(along.greaterThan(6.45), () => {
    const edge = line(side.sub(3.72).abs(),.057);
    const stripe = line(side.sub(.135).abs(),.044).mul(dash(along.div(5),5,.38));
    const crossing = line(along,7.45).mul(dash(side.mul(1.72),1/1.72,.38)).mul(line(side,3.54));
    base.assign(mix(base,vec3(.7,.74,.64),edge.max(crossing).mul(wear).mul(.66)));
    base.assign(mix(base,vec3(.98,.44,.03),step(7.7,along).mul(stripe).mul(wear)));
  });
  If(xy.y.greaterThan(14).and(xy.y.lessThan(22.5)), () => {
    const u = p.x.sub(1.95).abs();
    const v = xy.y.sub(14).mod(3);
    const arrow = line(v.sub(2).add(u.mul(.74)).abs(),.155).mul(line(u,1.35));
    base.assign(mix(base,vec3(1,.56,.11),arrow.mul(wear).mul(1.35)));
  });
  const sheen = smoothstep(.042,.19,grit);
  const shoulder = smoothstep(2.85,4.35,side.add(grain.mul(.5)));
  base.mulAssign(shoulder.mul(.21).oneMinus());
  // Wind-scoured shale on steep faces, ochre scree to the east and moss in the hollows.
  if (look.trails) {
    const turf = texture(look.cover ?? map, vec2(xy.y,xy.x.negate()).mul(.105));
    const patch = texture(look.cover ?? map, xy.mul(.019)).g;
    const edge = turf.g.sub(.14).mul(1.7).add(grit.sub(.12));
    const east = smoothstep(-15,28,xy.x.add(xy.y.mul(.35)).add(patch.mul(55)));
    const scrub = mix(vec3(.089,.12,.068),vec3(.195,.143,.071),east);
    const moss = mix(scrub,vec3(.075,.104,.049),splat.g.mul(.67));
    const soil = moss.mul(turf.g.mul(3.4).add(.48)).mul(patch.mul(1.6).add(.7));
    const escarpment = smoothstep(.042,.18,normalLocal.y.oneMinus().add(edge.mul(.12)));
    const strata = positionWorld.y.mul(.54).add(xy.x.mul(.12)).add(patch.mul(2)).add(edge).fract();
    const stone = vec3(.125,.133,.16).mul(grit.mul(3).add(.59)).mul(smoothstep(.06,.3,strata).mul(.27).add(.73));
    const hillside = mix(soil,stone,escarpment);
    const trail = smoothstep(.32,.54,splat.r.add(edge.mul(.53)));
    const rut = smoothstep(.06,.16,splat.r.sub(.73).abs()).oneMinus();
    const dirt = vec3(.222,.16,.096).mul(grit.mul(2.9).add(.65)).mul(rut.mul(.32).oneMinus());
    const town = xy.x.add(81).abs().sub(17).max(p.y.sub(68));
    const blend = smoothstep(25,41,r).mul(smoothstep(4.3,6.6,side)).mul(smoothstep(0,5,town));
    base.assign(mix(base,mix(hillside,dirt,trail),blend.max(perimeter)));
  }
  const runway = vec2(p.x.sub(4.42).mul(2.8),xy.y.add(2).mod(4).sub(2));
  const flare = runway.dot(runway).mul(-.82).exp().mul(step(6.7,p.y)).mul(perimeter.oneMinus());
  base.addAssign(vec3(.16,.049,.015).mul(flare).mul(sheen.add(.32)));
  // Recessed expansion joints and perimeter drains in the sunken lab.
  If(xy.y.lessThan(-17).and(xy.y.greaterThan(-43)).and(p.x.lessThan(21)), () => {
    const panel = xy.div(2).fract().sub(.5).abs();
    const joint = smoothstep(.482,.498,panel.x.max(panel.y));
    const drain = p.x.sub(3.76).abs().lessThan(.19);
    const deck = vec3(.092,.149,.158).mul(grit.mul(1.05).add(.68)).mul(joint.mul(.63).oneMinus());
    const inset = vec3(.018,.034,.04).add(step(.72,xy.y.mul(6).fract()).mul(.09));
    const band = step(3.15,p.x).mul(step(p.x,3.38)).mul(step(.45,xy.y.add(xy.x).fract()));
    const floor = mix(drain.select(inset,deck),vec3(.85,.52,.12),band.mul(wear));
    base.assign(mix(base,floor,smoothstep(17,25,p.y).mul(smoothstep(39,43,p.y).oneMinus())));
  });
  // The centreline is symmetric across both axes. Trace only one quadrant.
  If(r.greaterThan(98).and(r.lessThan(139)), () => {
    const distance = float(200).toVar();
    const mileage = float(0).toVar();
    let start = 0;
    for (let i = 0; i < serviceRoad.length / 4; i++) {
      const a = serviceRoad[i], b = serviceRoad[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx,dz);
      const tangent = vec2(dx/len,dz/len);
      const offset = p.sub(vec2(a.x,a.z));
      const t = offset.dot(tangent).clamp(0,len);
      const d = offset.sub(tangent.mul(t)).length().toVar();
      mileage.assign(d.lessThan(distance).select(t.add(start),mileage));
      distance.assign(distance.min(d));
      start += len;
    }
    const shoulder = smoothstep(4.05,4.7,distance.add(grit.mul(.55))).oneMinus();
    const tracks = smoothstep(.08,.31,distance.sub(2).abs().sub(.79).abs()).oneMinus();
    const tar = pavement.mul(tracks.mul(.25).oneMinus()).mul(.93);
    base.assign(mix(base,tar,shoulder));
    const curb = line(distance.sub(3.88).abs(),.078);
    const dash = line(distance,.107).mul(line(mileage.div(6).fract().sub(.5).abs().mul(6),1.49));
    base.assign(mix(base,vec3(.69,.75,.73),curb.mul(wear).mul(.75)));
    base.assign(mix(base,vec3(.98,.48,.06),dash.mul(wear)));

    const local = vec2(100).toVar();
    const tint = vec3(0).toVar();
    for (const {x,z,color} of stations) {
      const offset = xy.sub(vec2(x,z));
      const rgb = new THREE.Color(color);
      If(offset.x.abs().lessThan(7).and(offset.y.abs().lessThan(6)), () => {
        local.assign(offset);
        tint.assign(vec3(rgb.r,rgb.g,rgb.b));
      });
    }
    If(local.x.lessThan(7), () => {
      const u = local.x.abs(), v = local.y;
      const radius = local.length();
      const ring = line(radius.sub(3.3).abs(),.091);
      const inner = line(radius.sub(3.03).abs(),.03).mul(step(2.5,u.max(v.abs())));
      const arrow = line(v.add(4.1).add(u.mul(.48)).abs(),.165).mul(line(u,2.4));
      const ticks = line(u.sub(6.35).abs(),.22).mul(line(v.div(.85).fract().sub(.5).abs(),.23));
      const paint = ring.max(inner).max(arrow).max(ticks);
      const panel = local.div(3).fract().sub(.5).abs();
      const joint = line(panel.x.max(panel.y).negate().add(.5).mul(3),.023);
      base.assign(mix(base,tar.mul(1.31),.82).mul(joint.mul(.55).oneMinus()));
      base.assign(mix(base,tint,paint.mul(wear).mul(1.52)));
    });
  });
  const view = cameraPosition.sub(positionWorld).normalize();
  const halfVector = view.add(vec3(.363,.528,.792)).normalize();
  const wetness = floorState.wetness;
  const wet = smoothstep(.03,.16,grit).oneMinus().mul(road).mul(wetness.mul(.57).add(.43));
  const flat = smoothstep(.991,.999,normalLocal.y);
  const downhill = normalLocal.xz;
  const flow = xy.mul(vec2(5.1, 1.2)).sub(downhill.mul(time.mul(2.4)));
  const runoff = texture(look.trails!, flow.mul(.048).fract()).g.mul(.72).add(flow.x.mul(11).sin().mul(.1));
  const runoffMask = smoothstep(.22,.6,runoff).mul(flat.oneMinus()).mul(wetness).mul(road);
  const pooling = concrete.g.add(grit.mul(.61)).add(wetness.mul(.195));
  const puddle = smoothstep(.24,.48,pooling).mul(road).mul(flat).mul(wetness.mul(.6).add(.4));
  const ripples = vec2(0).toVar();
  If(floorState.rain.greaterThan(0).and(puddle.greaterThan(0)), () => {
    ripples.assign(rippleSlope(xy, floorState.rain).mul(puddle));
  });
  const gritSlope = texture(map,xy.mul(.79)).rg.sub(.12).mul(.18);
  const waterNormal = vec3(ripples.x.add(gritSlope.x), 1, ripples.y.add(gritSlope.y)).normalize();
  const glint = halfVector.dot(waterNormal).max(0).pow(96).mul(wet).add(halfVector.dot(normalLocal).max(0).pow(62).mul(runoffMask).mul(.46));
  const grazing = view.y.clamp(0,1).oneMinus().pow(3);
  base.mulAssign(puddle.mul(.41).add(runoffMask.mul(.24)).oneMinus());
  base.addAssign(vec3(.026,.04,.075).mul(grazing).mul(puddle));
  base.addAssign(vec3(.55,.35,.21).mul(glint).mul(puddle.add(.25)));
  const specular = vec3(0).toVar();
  const checkpoint = xy.sub(vec2(0, 12)).length();
  const standing = puddle.add(wet.mul(.28)).add(runoffMask.mul(.4)).saturate();
  If(siteLit.greaterThan(0).and(standing.greaterThan(.01)), () => {
    const blur = mix(.4, 3.2, grit.mul(4).add(ripples.length().mul(6)).saturate());
    specular.addAssign(siteReflection(waterNormal, blur).mul(standing).mul(grazing.mul(1.6).add(.35)).mul(wetness.add(.5)));
  });
  If(probeStrength.greaterThan(0).and(puddle.greaterThan(0)).and(checkpoint.lessThan(24)), () => {
    const region = smoothstep(13, 24, checkpoint).oneMinus();
    const probe = localReflection(false, waterNormal, mix(1.3, 3.8, grit.mul(5).saturate()));
    specular.addAssign(probe.mul(region).mul(puddle).mul(grazing.mul(.35).add(.055)));
    const broken = texture(brushMap(),xy.mul(vec2(.21,.65))).r;
    const fragments = broken.add(gritSlope.x.mul(8)).add(ripples.x.mul(2))
      .add(texture(map,xy.mul(vec2(.73,1.54))).g.sub(.13).mul(1.4));
    const sheenMask = smoothstep(.49,.81,fragments).mul(puddle.mul(.81).add(.19));
    const lamps = lampImage(-4.68,6.51,10.71,.37,3.8).add(lampImage(4.68,6.51,10.71,.37,3.8));
    const cold = lampImage(-4.3,3.6,16.4,.78,3.7).add(lampImage(4.3,3.6,16.4,.78,3.7));
    specular.addAssign(vec3(.07,.17,.39).mul(cold).mul(sheenMask).mul(region));
    specular.addAssign(vec3(2.4,.79,.24).mul(lamps).mul(sheenMask).mul(wetness.add(.36)).mul(region));
  });
  base.mulAssign(grain.mul(1.75).add(.78).clamp(.76,1.48));
  return { base, specular };
};

// Packed supply tracks over wind-rippled sand, with loose sand streaming downwind.
const dustSurface = (map: THREE.Texture, paths: THREE.Texture, span: number) => {
  const xy = positionWorld.xz;
  const photo = texture(map);
  const grain = texture(map, vec2(xy.y, xy.x.negate()).mul(.21)).g;
  const drift = texture(map, xy.mul(.0117)).g;
  const splat = texture(paths, xy.div(span).add(.5));
  const grit = photo.g.mul(.6).add(grain.mul(.4));
  const road = smoothstep(.36, .6, splat.r.add(grit.sub(.33).mul(.9)));
  const berm = smoothstep(.1, .36, splat.r).mul(road.oneMinus());

  const phase = xy.y.mul(3.05).add(xy.x.mul(1.35)).add(drift.mul(22)).add(xy.x.mul(.13).sin().mul(1.7)).toVar();
  const fine = smoothstep(.45, 1.5, fwidth(phase)).oneMinus();
  const open = smoothstep(.2, .36, drift).mul(road.oneMinus()).mul(fine);
  const ripple = phase.cos().mul(.25).add(phase.mul(2).sin().mul(.07)).mul(open);

  const sand = photo.rgb.mul(vec3(1.12, .83, .6)).mul(grain.mul(.9).add(.62)).mul(drift.mul(1.5).add(.42)).mul(ripple.add(1)).toVar();
  const stone = smoothstep(.36, .62, splat.g.add(grit.sub(.33).mul(1.3)));
  sand.assign(mix(sand, vec3(.17, .118, .083).mul(grain.mul(2.1).add(.3)), stone.mul(.72)));
  sand.mulAssign(berm.mul(.2).add(1));
  const track = vec3(.235, .172, .118).mul(grit.mul(1.5).add(.42));
  const base = mix(sand, track, road.mul(.86)).toVar();

  const downwind = xy.x.mul(.94).add(xy.y.mul(.34)), across = xy.y.mul(.94).sub(xy.x.mul(.34));
  const snake = texture(map, vec2(downwind.mul(.017).sub(time.mul(.16)), across.mul(.085).add(downwind.mul(.06).add(time.mul(.5)).sin().mul(.05)))).g;
  base.addAssign(vec3(.2, .145, .085).mul(smoothstep(.36, .52, snake)).mul(.55));
  base.mulAssign(vec3(1.1, 2.1, 3.3).mul(splat.b.mul(splat.b)).add(1));
  return base;
};

// Wet gravel between plots of dark turf. Mist slides over both and thins out around the operator.
const cemeterySurface = (map: THREE.Texture, turfMap: THREE.Texture, paths: THREE.Texture, span: number, lamp: Node<"vec3">, haze: THREE.Color) => {
  const xy = positionWorld.xz;
  const gravel = texture(map).g;
  const grain = texture(map, vec2(xy.y, xy.x.negate()).mul(.24)).g;
  const turf = texture(turfMap, xy.mul(.11));
  const patches = texture(turfMap, xy.mul(.0131)).g;
  const splat = texture(paths, xy.div(span).add(.5));
  const grit = gravel.mul(.45).add(grain.mul(.55));
  const path = smoothstep(.34, .54, splat.r.add(grit.sub(.27).mul(1.5)).add(turf.g.sub(.15).mul(.4)));

  const blade = smoothstep(-.02, .1, turf.g.sub(turf.r));
  const soil = vec3(.052, .05, .046).mul(turf.r.mul(3).add(.5));
  const moss = vec3(.03, .082, .058).mul(turf.g.mul(4.4).add(.35));
  const lawn = mix(soil, moss, blade.mul(.8).add(splat.g.mul(.35)).clamp(0, 1)).mul(patches.mul(2.2).add(.62));
  // Worn setts in offset rows. Each stone keeps its own tone, and moss fills the joints.
  const laid = xy.mul(vec2(1.7, 2.35)).add(vec2(grain, gravel).mul(.42)).add(vec2(turf.g, turf.r).mul(1.5)).toVar();
  const cell = vec2(laid.x.add(laid.y.floor().mod(2).mul(.5)), laid.y).toVar();
  const inset = cell.fract().sub(.5).abs(), id = cell.floor();
  const tone = id.x.mul(12.9898).add(id.y.mul(78.233)).sin().mul(43758.5453).fract();
  const sharp = smoothstep(.1, .4, fwidth(xy.x).max(fwidth(xy.y))).oneMinus();
  const joint = smoothstep(.33, .49, inset.x.max(inset.y)).mul(sharp);
  const setts = vec3(.118, .13, .142).mul(grit.mul(2.6).add(.26)).mul(tone.mul(.5).add(.72));
  // Where the paving has gone, only wet gravel is left.
  const broken = smoothstep(.34, .6, splat.g.add(grit.sub(.27).mul(1.4)).add(patches.mul(.5)));
  const stones = mix(mix(setts, vec3(.03, .048, .04), joint.mul(.8)), vec3(.092, .1, .1).mul(grit.mul(3).add(.18)), broken.mul(.85));
  const verge = smoothstep(.12, .34, splat.r).mul(path.oneMinus());
  const base = mix(lawn.mul(verge.mul(.32).oneMinus()), stones, path).toVar();

  const puddle = smoothstep(.5, .66, splat.g.add(grit.sub(.27).mul(.5))).mul(path);
  base.mulAssign(puddle.mul(.62).oneMinus());
  const halfVector = cameraPosition.sub(positionWorld).normalize().add(vec3(.45, .6, .66)).normalize();
  base.addAssign(vec3(.32, .46, .56).mul(halfVector.y.max(0).pow(46)).mul(puddle.mul(1.1).add(path.mul(.14))));

  const flow = texture(turfMap, xy.mul(.0092).add(vec2(time.mul(.0042), time.mul(-.0027)))).g;
  const wisps = texture(turfMap, xy.mul(.023).add(vec2(time.mul(-.008), time.mul(.0051)))).g;
  const mist = smoothstep(.12, .42, flow.add(wisps.mul(.7))).mul(smoothstep(3.5, 13, xy.sub(lamp.xz).length()));
  const warm = splat.b.mul(splat.b).toVar();
  base.mulAssign(vec3(7.5, 3.7, 1).mul(warm).add(1));
  return { base, mist: mist.mul(.42), haze: vec3(haze.r, haze.g, haze.b).add(vec3(.2, .095, .025).mul(warm)) };
};

// Offset stone slabs with worn joints, and the seal the last broadcast is fought on.
const cryptSurface = (map: THREE.Texture) => {
  const xy = positionWorld.xz;
  const grain = texture(map, xy.mul(.27)).g, wide = texture(map, xy.mul(.061)).g;
  const row = xy.y.div(1.9), shift = row.floor().mod(2).mul(.5);
  const cell = vec2(xy.x.div(2.7).add(shift), row);
  const id = cell.floor(), edge = cell.fract().sub(.5).abs();
  const tone = id.x.mul(12.9898).add(id.y.mul(78.233)).sin().mul(43758.5453).fract();
  const joint = smoothstep(.476, .492, edge.x).max(smoothstep(.468, .488, edge.y));
  const slab = vec3(.082, .098, .112).mul(tone.mul(.5).add(.72)).mul(grain.mul(2.3).add(.32)).mul(wide.mul(1.6).add(.55)).toVar();
  slab.mulAssign(joint.mul(.74).oneMinus());
  const r = xy.length(), turn = atan(xy.y, xy.x);
  const ring = (at: number, width: number) => smoothstep(width, width + .05, r.sub(at).abs()).oneMinus();
  const teeth = smoothstep(.3, .36, turn.mul(12 / Math.PI).fract().sub(.5).abs()).oneMinus().mul(ring(5.05, .34));
  const spoke = smoothstep(.02, .035, turn.mul(3 / Math.PI).fract().sub(.5).abs()).oneMinus().mul(step(1.6, r)).mul(step(r, 4.6));
  const seal = ring(4.6, .05).max(ring(5.5, .07)).max(ring(1.6, .06)).max(teeth).max(spoke);
  return mix(slab, vec3(.52, .055, .035).mul(grain.mul(2).add(.3)), seal.mul(smoothstep(.1, .3, grain)).mul(.85));
};

/** Builds the floor material for a map, or for the crypt under Fog Cemetery. */
export function groundMaterial(map: string, crypt: boolean, photo: THREE.Texture | null, look: GroundLook) {
  const ground = new MeshBasicNodeMaterial({
    color: crypt || map === "fog" || map === "dune" ? 0xffffff : 0xd0ccc0, map: photo,
  });
  // Past the haze the ground falls out of view, so it ends on one level line whichever chunks are drawn.
  const past = cameraViewMatrix.mul(vec4(positionLocal, 1)).z.negate().sub(far).max(0);
  ground.positionNode = positionLocal.sub(vec3(0, past.mul(2), 0));
  const spot = uniform(look.lamp.position);
  const delta = spot.sub(positionLocal);
  const distanceSq = delta.dot(delta).max(1);
  const incidence = normalLocal.dot(delta).max(0).mul(distanceSq.inverseSqrt());
  const lampLight = uniform(look.lamp.color.clone().multiplyScalar(look.lamp.intensity / Math.PI));
  const baked = attribute("color", "vec3");
  const ambient = !crypt && map === "yard" ? baked.mul(floorState.yardLight) : baked;
  const lighting = varying(ambient.add(lampLight.mul(incidence.div(distanceSq))));
  const span = crypt && map==="yard" ? 32 : marksSpan(map);
  const stamp = texture(look.marks, positionWorld.xz.div(span).add(.5));
  const rim = arenaRadius(map);
  const practical = map === "yard" ? localLight(crypt) : undefined;
  ground.colorNode = Fn(() => {
    const ink = stamp.rgb.mul(stamp.rgb).mul(.7).toVar();
    const lit = vec3(0).toVar();
    const highlights = vec3(0).toVar();
    const xy = positionWorld.xz, r = xy.length();
    if (!photo) lit.assign(mix(materialColor.rgb.mul(.2), ink, stamp.a).mul(lighting));
    else if (crypt && map==="yard") {
      const tile = xy.div(1.6).fract().sub(.5).abs();
      const seam = smoothstep(.485,.499,tile.x.max(tile.y));
      const steel = vec3(.14,.19,.21).mul(texture(photo,xy.mul(.22)).g.add(.52)).mul(seam.mul(.72).oneMinus());
      lit.assign(mix(steel,ink,stamp.a).mul(lighting));
      If(probeStrength.greaterThan(0), () => {
        const scuffs = texture(photo,xy.mul(vec2(.35,1.3))).g;
        const polish = smoothstep(.08,.46,scuffs).mul(.72).add(.28).mul(seam.oneMinus());
        const vats = lampImage(-3.15,2.25,8.58,.85,2.1).add(lampImage(3.15,2.25,7.88,.85,2.1));
        const alarms = lampImage(-3.15,4.95,8.38,.26,1.45).add(lampImage(3.15,4.95,7.68,.26,1.45));
        const reflected = localReflection(true,vec3(0,1,0),mix(4,2,polish));
        highlights.assign(reflected.mul(.13).add(vec3(.045,.36,.33).mul(vats))
          .add(vec3(.66,.066,.015).mul(alarms)).mul(polish));
      });
    }
    else if (crypt) lit.assign(mix(cryptSurface(photo), ink, stamp.a).mul(lighting));
    else if (map === "yard") {
      const splat = texture(look.trails!,xy.div(span).add(.5)).toVar();
      const shadow = splat.b.mul(floorState.rain.mul(.66).oneMinus());
      // Moonlight casts only faint shadows, so the old daylight shadow splat barely shows at night.
      const shade=mix(vec3(.5,.53,.58),vec3(.42,.47,.56),shadow);
      const surface = yardSurface(photo, ink, look, splat);
      lit.assign(mix(surface.base,ink,stamp.a).mul(lighting).mul(shade));
      highlights.assign(surface.specular);
    }
    else if (map === "fog" && look.cover) {
      const { base, mist, haze } = cemeterySurface(photo, look.cover, look.trails!, span, spot as any, look.haze);
      lit.assign(mix(mix(base, ink, stamp.a).mul(lighting), haze, mist));
    } else lit.assign(mix(dustSurface(photo, look.trails!, span), ink, stamp.a).mul(lighting));

    if (practical) {
      lit.mulAssign(practical.a.mul(.36).oneMinus());
      lit.addAssign(practical.rgb.mul(lit.max(0).sqrt()).mul(.85));
    }
    lit.mulAssign(look.actorShadow);
    if (practical) lit.addAssign(highlights.mul(stamp.a.mul(.82).oneMinus()));

    if (!crypt) {
      // The line nobody crosses, dashed so it reads as a marked perimeter from any side.
      If(r.sub(rim + .4).abs().lessThan(.24), () => {
        const dash = step(.42, atan(xy.y, xy.x).mul(rim / 2 / Math.PI / .55).fract());
        const border = smoothstep(.16, .24, r.sub(rim + .4).abs()).oneMinus().mul(dash);
        lit.assign(mix(lit, vec3(.85, .2, .06), border.mul(.8)));
      });
      // The final arena closes at a fixed radius. Its glow falls off inwards, where the player stands.
      If(floorState.ring.greaterThan(0), () => {
        const inside = r.sub(FINAL_RING + .9);
        const wall = smoothstep(.1, .2, inside.abs()).oneMinus().add(inside.min(0).mul(.55).exp().mul(step(inside, 0)).mul(.3));
        lit.addAssign(vec3(1.1, .12, .04).mul(wall).mul(floorState.ring));
      });
    }
    if (photo) {
      // Burn Grid: seams brighten for a second as a warning, then the whole floor lights up.
      If(floorState.heat.greaterThan(0), () => {
        const crust = texture(photo, xy.mul(.075).add(time.mul(.012))).g.mul(.6).add(texture(photo, xy.mul(.19).sub(time.mul(.02))).g.mul(.4));
        const seams = smoothstep(0, floorState.heat.mul(.42).add(.02), crust.sub(.1).max(0)).oneMinus();
        const glow = mix(vec3(.9, .1, .012), vec3(1.6, .62, .1), seams);
        lit.assign(mix(lit, glow, floorState.heat.mul(seams.mul(.62).add(floorState.heat.mul(.36)))));
      });
    }
    return lit;
  })();
  return ground;
}
