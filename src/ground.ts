import { brushMap } from "./reclamation";
import * as THREE from "three";
import { type Node, MeshBasicNodeMaterial } from "three/webgpu";
import {
  Fn, If, atan, attribute, cameraPosition, cameraViewMatrix, float, fwidth, int, materialColor, mix, mrt, normalLocal, positionLocal, positionWorld,
  smoothstep, step, texture, time, uniform, varying, vec2, vec3, vec4,
} from "three/tsl";
import { concreteMap } from "./yard-art";
import { SCAN_LAYER, flatArray } from "./scan-array";
import { localLight, localReflection, probeStrength, siteLit, sitePools, siteReflection } from "./local-light";
import { rippleSlope } from "./puddle";
import { bakeYardShade } from "./yard-shade";
import { far, LOOKS } from "./atmosphere";
import { FINAL_RING } from "./sim/game";
import { trails } from "./sim/trails";
import { yardTrails } from "./sim/yard-trails";
import { type Block, GROUND_CELL, arenaRadius, serviceRoad, stations, yardPlan } from "./sim/yard";

/** Side of one culling chunk, in metres. */
export const CHUNK = 16;
const CELL = GROUND_CELL;
const STEPS = CHUNK / CELL;

type Chunk = { box: THREE.Box3; start: number; x: number; y: number; z: number; halfHeight: number };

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
      this.chunks.push({
        start, box: new THREE.Box3(new THREE.Vector3(x, low, z), new THREE.Vector3(x + CHUNK, high, z + CHUNK)),
        x: x + CHUNK / 2, y: (low + high) / 2, z: z + CHUNK / 2, halfHeight: (high - low) / 2,
      });
    }
    this.rows = position.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index);
    const { geometry } = this;
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(normal), 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
    geometry.setIndex(new THREE.BufferAttribute(this.rows.slice(), 1));
    // DynamicDrawUsage would upload the whole index even when the visible chunks stay put.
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
    const { next, seen, chunks } = this;
    const horizontal = CHUNK / 2 * (Math.abs(forward.x) + Math.abs(forward.z));
    const vertical = Math.abs(forward.y);
    next.length = 0;
    for (let i = 0; i < chunks.length; i++) {
      const { box, x, y, z, halfHeight } = chunks[i];
      const half = horizontal + halfHeight * vertical;
      const middle = (x - eye.x) * forward.x + (y - eye.y) * forward.y + (z - eye.z) * forward.z;
      if (middle - half > depth || middle + half < 0 || !frustum.intersectsBox(box)) continue;
      next.push(i);
    }
    let first = 0;
    while (first < next.length && next[first] === seen[first]) first++;
    if (first === next.length && first === seen.length) return first;

    const index = this.geometry.index!;
    const run = STEPS * STEPS * 6;
    let end = next.length;
    while (end > first && next[end - 1] === seen[end - 1]) end--;
    for (let i = first; i < end; i++) {
      const start = chunks[next[i]].start;
      index.array.set(this.rows.subarray(start, start + run), i * run);
    }
    if (end > first) {
      index.addUpdateRange(first * run, (end - first) * run);
      index.needsUpdate = true;
    }
    this.geometry.setDrawRange(0, next.length * run);
    this.seen = next;
    this.next = seen;
    return next.length;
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
  const plan = map === "yard" ? yardPlan() : null;
  const routes = plan ? plan.paths : map === "yard" ? yardTrails(seed) : trails[map] ?? [];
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
  /**
   * Scanned asphalt, potholes and concrete, one array layer each (`SCAN_LAYER`): colour with roughness
   * in alpha, and normal, occlusion and height. Arrays keep the floor within 16 sampled textures.
   */
  detail?: { albedo: THREE.DataArrayTexture; relief: THREE.DataArrayTexture; variation: THREE.Texture };
  haze: THREE.Color;
  actorShadow: Node<"float">;
  /**
   * A generated Station 07's paving (`pavingMap`): red, the distance to the nearest road centreline over
   * `PAVING_REACH` metres; green, the compound floors and station pads; blue, 1 where that road runs along X.
   */
  paving?: THREE.Texture;
};

/** Values the floor reads every frame. */
export const floorState = {
  rain: uniform(0),
  wetness: uniform(.24),
  yardLight: uniform(new THREE.Vector3(1,1,1)),
  /** 1 on presets that can afford per-pixel relief lighting, glints and mirrored lamps on the floor. */
  detail: uniform(1),
  /** Moves the patching, puddles and stains for each run's seed, so no two Station 07 floors match. */
  seed: uniform(new THREE.Vector2()),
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

const r0 = (xy: Node<"vec2">) => xy.length();

let flat: GroundLook["detail"];
/** Mid-grey stand-ins, for a floor built before the scans arrive. */
function flatDetail() {
  const variation = new THREE.DataTexture(new Uint8Array([128, 100, 128, 0]), 1, 1);
  variation.needsUpdate = true;
  return flat ??= {
    albedo: flatArray([[60, 60, 62, 180], [60, 60, 62, 180], [90, 90, 90, 200]], THREE.NoColorSpace),
    relief: flatArray([[128, 128, 230, 220], [128, 128, 230, 220], [128, 128, 230, 220]], THREE.NoColorSpace),
    variation,
  };
}
/** One sample of a scan layer. */
const scan = (map: THREE.DataArrayTexture, at: Node<"vec2">, layer: number) => texture(map, at).depth(int(layer));

/** Metres covered by a generated Station 07's paving map, and how far from a centreline its distances reach. */
export const PAVING_SPAN = 352;
export const PAVING_REACH = 8;

/** Bakes a generated Station 07's roads and paved floors, for the floor shader. See `GroundLook.paving`. */
export function pavingMap(roads: { half: number; points: [number, number][] }[], floors: { x: number; z: number; hw: number; hd: number }[]) {
  const size = 1024, cell = PAVING_SPAN / size;
  const distance = new Float32Array(size * size).fill(PAVING_REACH), along = new Uint8Array(size * size);
  const texel = (v: number) => Math.floor((v + PAVING_SPAN / 2) / cell);
  for (const { points } of roads) for (let k = 1; k < points.length; k++) {
    const [ax, az] = points[k - 1], [bx, bz] = points[k], dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1e-9;
    const alongX = Math.abs(dx) >= Math.abs(dz) ? 1 : 0;
    const c0 = Math.max(0, texel(Math.min(ax, bx) - PAVING_REACH)), c1 = Math.min(size - 1, texel(Math.max(ax, bx) + PAVING_REACH));
    const r0 = Math.max(0, texel(Math.min(az, bz) - PAVING_REACH)), r1 = Math.min(size - 1, texel(Math.max(az, bz) + PAVING_REACH));
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const x = (col + .5) * cell - PAVING_SPAN / 2, z = (row + .5) * cell - PAVING_SPAN / 2;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t), i = row * size + col;
      if (d < distance[i]) { distance[i] = d; along[i] = alongX; }
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.round(255 * Math.min(1, distance[i] / PAVING_REACH));
    data[i * 4 + 2] = along[i] * 255;
    data[i * 4 + 3] = 255;
  }
  for (const f of floors) {
    // A soft margin, so the shader's noise can fray the edge of the slab.
    const c0 = Math.max(0, texel(f.x - f.hw - 2)), c1 = Math.min(size - 1, texel(f.x + f.hw + 2));
    const r0 = Math.max(0, texel(f.z - f.hd - 2)), r1 = Math.min(size - 1, texel(f.z + f.hd + 2));
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const x = (col + .5) * cell - PAVING_SPAN / 2, z = (row + .5) * cell - PAVING_SPAN / 2;
      const out = Math.max(Math.abs(x - f.x) - f.hw, Math.abs(z - f.z) - f.hd);
      const i = (row * size + col) * 4 + 1;
      data[i] = Math.max(data[i], Math.round(255 * Math.min(1, Math.max(0, (1.5 - out) / 3))));
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.name = "Generated Station 07 paving";
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Metres covered by the variation map: the whole fenced compound and its approaches. */
export const VARIATION_SPAN = 256;
/**
 * Low-frequency noise for one run, baked once so the floor shader needs a single fetch.
 * Red: old and new tar. Green: where concrete repair patches sit. Blue: where puddles gather. Alpha: where the tar has broken up.
 */
export function groundVariation(seed: number) {
  const size = 512, cell = VARIATION_SPAN / size;
  const lattice = (ix: number, iz: number, k: number) => {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(k + seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  // The axes share the same coordinates. Compute the interpolation weights once
  // per axis and hash only the lattice points covered by each octave.
  const data = new Uint8Array(size * size * 4);
  const sum = new Float64Array(size * size);
  const cols = new Int32Array(size), weights = new Float64Array(size);
  function addOctave(scale: number, octave: number, key: number) {
    const amplitude = .5 ** (octave + 1);
    for (let i = 0; i < size; i++) {
      let x = ((i + .5) * cell - VARIATION_SPAN / 2) / scale;
      for (let j = 0; j < octave; j++) x *= 2.03;
      cols[i] = Math.floor(x);
      const t = x - cols[i];
      weights[i] = t * t * (3 - 2 * t);
    }
    const start = cols[0], width = cols[size - 1] - start + 2;
    const grid = new Float64Array(width * width);
    for (let z = 0; z < width; z++) for (let x = 0; x < width; x++) {
      grid[z * width + x] = lattice(start + x, start + z, key);
    }
    for (let row = 0; row < size; row++) {
      const offset = (cols[row] - start) * width - start, v = weights[row];
      for (let col = 0; col < size; col++) {
        const i = offset + cols[col], u = weights[col];
        const a = grid[i], b = grid[i + 1], c = grid[i + width], d = grid[i + width + 1];
        sum[row * size + col] += (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * amplitude;
      }
    }
  }
  for (const [channel, scale] of [23, 11, 7, 15].entries()) {
    sum.fill(0);
    for (let i = 0; i < 3; i++) addOctave(scale, i, 1 + channel * 4 + i * 17);
    for (let i = 0; i < sum.length; i++) data[i * 4 + channel] = 255 * (sum[i] / .875);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.name = `Station 07 floor variation ${seed}`;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
const yardSurface = (map: THREE.Texture, ink: any, look: GroundLook, splat: Node<"vec4">, lampAt: Node<"vec3">, lampColor: Node<"vec3">) => {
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
  const pave = look.paving ? texture(look.paving, xy.div(PAVING_SPAN).add(.5)) : undefined;
  const lane = pave ? pave.r.mul(PAVING_REACH) : side;
  const road = smoothstep(4,4.65,lane.add(grit.mul(.36))).oneMinus().mul(perimeter.oneMinus());
  const concrete = texture(concreteMap(),xy.div(12).add(.125).add(floorState.seed));
  const slabs = concrete.r;
  // Scanned asphalt at its real scale, sampled twice at unrelated periods so the tile never repeats visibly.
  const d = look.detail ?? flatDetail();
  const seed = floorState.seed.mul(97);
  const vary = texture(d.variation, xy.div(VARIATION_SPAN).add(.5));
  const drift = vary.r, patchNoise = vary.g.mul(2).sub(1);
  const ua = xy.div(3.1), ub = xy.div(4.27).add(vec2(.37,.61));
  const swap = smoothstep(.38,.62,drift);
  // Sound tar, and zones broken into potholes that move with each run's seed.
  const up = xy.div(3.3).add(vec2(.19,.83));
  const broken = smoothstep(.5,.64,vary.a.add(drift.sub(.5).mul(.2))).toVar();
  const holes = scan(d.albedo,up,SCAN_LAYER.potholes);
  const holeColor = vec4(mix(vec3(holes.rgb.dot(vec3(.3,.59,.11))), holes.rgb, .4).mul(vec3(.92,.95,1.04)).mul(1.1), holes.a);
  const tarColor = mix(mix(scan(d.albedo,ua,SCAN_LAYER.asphalt), scan(d.albedo,ub,SCAN_LAYER.asphalt), swap), holeColor, broken);
  const tarRelief = mix(mix(scan(d.relief,ua,SCAN_LAYER.asphalt), scan(d.relief,ub,SCAN_LAYER.asphalt), swap), scan(d.relief,up,SCAN_LAYER.potholes), broken);
  const us = xy.div(3).add(seed.mul(.01));
  const us2 = xy.div(4.1).add(vec2(.53,.29));
  const slabColor = mix(scan(d.albedo,us,SCAN_LAYER.slab), scan(d.albedo,us2,SCAN_LAYER.slab), swap), slabRelief = mix(scan(d.relief,us,SCAN_LAYER.slab), scan(d.relief,us2,SCAN_LAYER.slab), swap);
  // Poured concrete on the helipad, and repair patches that change from run to run.
  const pad = smoothstep(15,13,r0(xy));
  const slab = pave ? smoothstep(.4,.62,pave.g.add(drift.sub(.5).mul(.3))) : undefined;
  const patch = smoothstep(.34,.46,patchNoise.add(slabRelief.a.mul(.1))).mul(road.oneMinus()).mul(slab ?? 1).max(pad).toVar();
  const albedo = mix(tarColor, slabColor.mul(vec4(.82,.82,.84,1)), patch);
  const relief = mix(tarRelief, slabRelief, patch).toVar();
  // Old and new tar: broad tone changes, then the photo's own stones and cracks.
  const tone = drift.mul(.34).add(.82).mul(slabs.mul(.16).add(.92));
  // Lift the aggregate against the binder, so the stones read at night.
  const pavement = albedo.rgb.mul(albedo.rgb.dot(vec3(.3,.59,.11)).mul(13).add(.8)).mul(tone).add(vec3(.004,.006,.009)).toVar();
  // Everything inside the fence is paved; past it the scans only tint the old ground.
  const paved = (slab ? road.max(slab).max(pad) : road.max(patch).max(smoothstep(66,58,along.add(drift.mul(6))))).toVar();
  base.assign(mix(base.mul(vec3(.78,.78,.85)).mul(albedo.rgb.mul(1.6).add(.35)),pavement,paved));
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
  });
  if (pave) If(r.greaterThan(6.6).and(lane.lessThan(4.2)), () => {
    // Generated roads: kerb lines and a dashed centre, along whichever axis the road runs.
    const mileage = mix(xy.y, xy.x, pave.b);
    const edge = line(lane.sub(3.72).abs(),.057);
    const stripe = line(lane.sub(.135).abs(),.044).mul(dash(mileage.div(5),5,.38));
    base.assign(mix(base,vec3(.7,.74,.64),edge.mul(wear).mul(.66)));
    base.assign(mix(base,vec3(.98,.44,.03),stripe.mul(wear).mul(smoothstep(9,12,r))));
  });
  else If(along.greaterThan(6.45).and(r.greaterThan(6.6)), () => {
    const edge = line(side.sub(3.72).abs(),.057);
    const stripe = line(side.sub(.135).abs(),.044).mul(dash(along.div(5),5,.38));
    const crossing = line(along,7.45).mul(dash(side.mul(1.72),1/1.72,.38)).mul(line(side,3.54));
    base.assign(mix(base,vec3(.7,.74,.64),edge.max(crossing).mul(wear).mul(.66)));
    base.assign(mix(base,vec3(.98,.44,.03),step(7.7,along).mul(stripe).mul(wear)));
  });
  if (!pave) If(xy.y.greaterThan(14).and(xy.y.lessThan(22.5)), () => {
    const u = p.x.sub(1.95).abs();
    const v = xy.y.sub(14).mod(3);
    const arrow = line(v.sub(2).add(u.mul(.74)).abs(),.155).mul(line(u,1.35));
    base.assign(mix(base,vec3(1,.56,.11),arrow.mul(wear).mul(1.35)));
  });
  const sheen = smoothstep(.042,.19,grit);
  const shoulder = smoothstep(2.85,4.35,lane.add(grain.mul(.5)));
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
    // A generated station is wild ground wherever it isn't paved.
    const blend = pave ? smoothstep(15,23,r).mul(paved.oneMinus()) : smoothstep(25,41,r).mul(smoothstep(4.3,6.6,side)).mul(smoothstep(0,5,town));
    base.assign(mix(base,mix(hillside,dirt,trail),blend.max(perimeter)));
  }
  const runway = vec2(p.x.sub(4.42).mul(2.8),xy.y.add(2).mod(4).sub(2));
  const flare = runway.dot(runway).mul(-.82).exp().mul(step(6.7,p.y)).mul(perimeter.oneMinus());
  if (!pave) base.addAssign(vec3(.16,.049,.015).mul(flare).mul(sheen.add(.32)));
  // Recessed expansion joints and perimeter drains in the sunken lab.
  if (!pave) If(xy.y.lessThan(-17).and(xy.y.greaterThan(-43)).and(p.x.lessThan(21)), () => {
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
  if (!pave) If(r.greaterThan(98).and(r.lessThan(139)), () => {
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
  const wet = smoothstep(.55,.9,albedo.a).oneMinus().mul(paved).mul(wetness.mul(.57).add(.43));
  const flat = smoothstep(.991,.999,normalLocal.y);
  const downhill = normalLocal.xz;
  const flow = xy.mul(vec2(5.1, 1.2)).sub(downhill.mul(time.mul(2.4)));
  const runoff = texture(look.trails!, flow.mul(.048).fract()).g.mul(.72).add(flow.x.mul(11).sin().mul(.1));
  const runoffMask = smoothstep(.22,.6,runoff).mul(flat.oneMinus()).mul(wetness).mul(road);
  // Water settles in the scan's own hollows first, then spreads with the rain.
  const basin = vary.b;
  const pooling = relief.a.oneMinus().mul(.55).add(basin.mul(.55)).add(concrete.g.mul(.18)).add(wetness.mul(.2));
  const puddle = smoothstep(.64,.84,pooling).mul(paved).mul(flat).mul(wetness.mul(.6).add(.4));
  const ripples = vec2(0).toVar();
  If(floorState.rain.greaterThan(0).and(puddle.greaterThan(0)), () => {
    ripples.assign(rippleSlope(xy, floorState.rain).mul(puddle));
  });
  const gritSlope = texture(map,xy.mul(.79)).rg.sub(.12).mul(.18);
  // The scan's normal, flattened under standing water.
  const bump = relief.rg.mul(2).sub(1).mul(vec2(1,-1)).mul(puddle.mul(.9).oneMinus());
  const waterNormal = vec3(ripples.x.add(gritSlope.x.mul(.3)).add(bump.x), 1, ripples.y.add(gritSlope.y.mul(.3)).add(bump.y)).normalize();
  const surfaceNormal = vec3(bump.x.mul(2.4), 1, bump.y.mul(2.4)).normalize();
  // Relief: stones and cracks face towards or away from the nearest lamp pool, and the operator's lamp.
  If(siteLit.greaterThan(0).and(floorState.detail.greaterThan(0)), () => {
    const here = sitePools(xy).dot(vec3(.3,.59,.11));
    const slope = vec2(sitePools(xy.add(vec2(.7,0))).dot(vec3(.3,.59,.11)).sub(here), sitePools(xy.add(vec2(0,.7))).dot(vec3(.3,.59,.11)).sub(here));
    const towards = slope.div(slope.length().max(.004)).mul(smoothstep(.0,.05,slope.length()));
    base.mulAssign(surfaceNormal.xz.dot(towards).mul(here.min(1).mul(1.4).add(.25)).add(1).clamp(.55,1.6));
  });
  const moonFacing = surfaceNormal.dot(vec3(-.34,.86,-.38)).sub(.86).mul(2.2).add(1);
  // Occlusion and depth: cracks and pothole floors sit in their own shadow.
  base.mulAssign(moonFacing.clamp(.6,1.4).mul(relief.b.mul(.6).add(.4)).mul(smoothstep(.05,.6,relief.a).mul(.45).add(.55)));
  // The operator's lamp rakes the surface around them: relief in the diffuse, and wet glints off every stone.
  const toLamp = lampAt.sub(positionWorld), lampDistance = toLamp.length();
  const L = toLamp.div(lampDistance);
  const near = smoothstep(16, 4, lampDistance);
  base.mulAssign(mix(float(1), surfaceNormal.dot(L).div(L.y.max(.25)).clamp(.35,1.9), near.mul(.85)));
  const eye = cameraPosition.sub(positionWorld).normalize();
  const gloss = albedo.a.oneMinus().mul(.7).add(wetness.mul(.3)).add(puddle.mul(.5)).saturate();
  const lampGlint = surfaceNormal.dot(L.add(eye).normalize()).max(0).pow(gloss.mul(90).add(12)).mul(gloss.mul(gloss)).mul(near);
  const lampSpecular = lampColor.mul(lampGlint).mul(.055).mul(floorState.detail).toVar();
  const glint = halfVector.dot(waterNormal).max(0).pow(96).mul(wet).add(halfVector.dot(normalLocal).max(0).pow(62).mul(runoffMask).mul(.46));
  const grazing = view.y.clamp(0,1).oneMinus().pow(3);
  base.mulAssign(puddle.mul(.3).add(runoffMask.mul(.2)).oneMinus());
  base.addAssign(vec3(.026,.04,.075).mul(grazing).mul(puddle));
  base.addAssign(vec3(.55,.35,.21).mul(glint).mul(puddle.add(.25)));
  const specular = vec3(0).toVar();
  const checkpoint = xy.sub(vec2(0, 12)).length();
  const standing = puddle.add(wet.mul(.28)).add(runoffMask.mul(.4)).saturate();
  If(siteLit.greaterThan(0).and(floorState.detail.greaterThan(0)).and(standing.greaterThan(.01)), () => {
    const blur = mix(.4, 3.2, grit.mul(4).add(ripples.length().mul(6)).saturate());
    specular.addAssign(siteReflection(waterNormal, blur).mul(standing).mul(grazing.mul(1.6).add(.35)).mul(wetness.add(.5)));
  });
  if (!pave) If(probeStrength.greaterThan(0).and(puddle.add(wet).greaterThan(0)).and(checkpoint.lessThan(24)), () => {
    const region = smoothstep(13, 24, checkpoint).oneMinus();
    const probe = localReflection(false, waterNormal, mix(1.3, 3.8, grit.mul(5).saturate()));
    // A film of water over all the wet tar reflects too, just blurrier than the puddles.
    specular.addAssign(probe.mul(region).mul(puddle.add(wet.mul(.5)).saturate()).mul(grazing.mul(.35).add(.055)));
    const broken = texture(brushMap(),xy.mul(vec2(.21,.65))).r;
    const fragments = broken.add(gritSlope.x.mul(8)).add(ripples.x.mul(2))
      .add(texture(map,xy.mul(vec2(.73,1.54))).g.sub(.13).mul(1.4));
    const sheenMask = smoothstep(.49,.81,fragments).mul(puddle.mul(.81).add(wet.mul(.35)).add(.12));
    const lamps = lampImage(-4.68,6.51,10.71,.37,3.8).add(lampImage(4.68,6.51,10.71,.37,3.8));
    const cold = lampImage(-4.3,3.6,16.4,.78,3.7).add(lampImage(4.3,3.6,16.4,.78,3.7));
    specular.addAssign(vec3(.07,.17,.39).mul(cold).mul(sheenMask).mul(region));
    specular.addAssign(vec3(2.4,.79,.24).mul(lamps).mul(sheenMask).mul(wetness.add(.36)).mul(region));
  });
  base.mulAssign(grain.mul(1.75).add(.78).clamp(.76,1.48));
  specular.addAssign(lampSpecular);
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
  if (map === "yard" && !crypt && look.detail) {
    // For screen-space reflections: a thin film over the wet scan, mirror-like where the seed pools water.
    const xy = positionWorld.xz;
    const rough = scan(look.detail.albedo, xy.div(3.1), SCAN_LAYER.asphalt).a;
    const vary = texture(look.detail.variation, xy.div(VARIATION_SPAN).add(.5));
    const inside = smoothstep(66, 58, xy.x.abs().max(xy.y.abs()));
    const pooled = smoothstep(.56, .74, vary.b.add(floorState.wetness.mul(.08)));
    const strength = rough.oneMinus().mul(.5).mul(floorState.wetness).max(pooled.mul(.9)).mul(inside);
    ground.mrtNode = mrt({ reflect: vec2(strength, mix(rough.mul(.55), float(.04), pooled)) });
  }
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
      const surface = yardSurface(photo, ink, look, splat, spot, lampLight as unknown as Node<"vec3">);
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
