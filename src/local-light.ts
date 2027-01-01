import * as THREE from "three";
import { cameraPosition, cubeTexture, float, normalize, positionWorld, reflect, texture, uniform, vec2, vec3, vec4 } from "three/tsl";
import { blocksFor, obstructed, yardLayout, yardPlan } from "./sim/yard";
import type { Node } from "three/webgpu";

const amber = [.48, .17, .044] as const;
const teal = [.035, .32, .35] as const;
const red = [.47, .075, .029] as const;
const gate = {
  center: 12, span: 36,
  boxes: [
    { x: 0, z: 12, halfX: 4.65, halfZ: .85 },
    ...[-1, 1].flatMap(side => [
      { x: side * 4.7, z: 12, halfX: .65, halfZ: 1.1 },
      { x: side * 5, z: 19, halfX: .62, halfZ: 5 },
      { x: side * 10, z: 12, halfX: 5.35, halfZ: .5 },
    ]),
  ],
  lamps: [-1, 1].flatMap(side => [
    { x: side * 3.9, z: 10.1, reach: 5.8, color: amber },
    { x: side * 4.3, z: 16.4, reach: 3.6, color: red },
    { x: side * 4.3, z: 21.3, reach: 3.2, color: amber },
  ]),
};
const lab = {
  center: 0, span: 34,
  boxes: [
    { x: 0, z: 16.1, halfX: 16, halfZ: .65 },
    { x: 0, z: -16.1, halfX: 16, halfZ: .65 },
    ...[-1, 1].flatMap(side => [
      { x: side * 15.9, z: 0, halfX: .65, halfZ: 16 },
      { x: side * 3.15, z: side < 0 ? 9.6 : 8.9, halfX: 1.23, halfZ: 1.14 },
    ]),
  ],
  lamps: [
    { x: -3.1, z: 8.4, reach: 6.7, color: teal },
    { x: 3.1, z: 7.8, reach: 5.2, color: teal },
    { x: 5.4, z: 4.2, reach: 6, color: red },
    { x: -4.4, z: 14.8, reach: 5.4, color: teal },
    { x: .6, z: 14.4, reach: 5.1, color: red },
  ],
};

const maps = new Map<boolean, THREE.DataTexture>();
/** Whether the authored checkpoint stands at the helipad. A generated station has no gate there, so no gate light. */
let gateOn = true;

function accumulateLamps(out: THREE.Color, lamps: typeof lab.lamps | typeof gate.lamps, x: number, z: number) {
  for (const lamp of lamps) {
    const t = Math.max(0, 1 - ((x - lamp.x) ** 2 + (z - lamp.z) ** 2) / lamp.reach ** 2);
    out.r += lamp.color[0] * t * t;
    out.g += lamp.color[1] * t * t;
    out.b += lamp.color[2] * t * t;
  }
}

// Average a small patch of illuminated floor beneath the operator once per frame.
export function floorBounce(out: THREE.Color, interior: boolean, x: number, z: number) {
  const lamps = interior ? lab.lamps : gateOn ? gate.lamps : [];
  out.setRGB(0,0,0);
  for (const side of [-1,1]) {
    accumulateLamps(out, lamps, x + side, z);
    accumulateLamps(out, lamps, x, z + side);
  }
  return out.multiplyScalar((interior ? .34 : .24) / 4);
}

function bakeLightmap(interior: boolean, into?: THREE.DataTexture) {
  const { center, span, boxes, lamps } = interior || gateOn ? (interior ? lab : gate) : { ...gate, boxes: [], lamps: [] };
  const size = 128;
  const light = new THREE.Color();
  const pixels = into ? into.image.data as Uint8Array : new Uint8Array(size * size * 4);
  for (let row = 1; row < size - 1; row++) for (let col = 1; col < size - 1; col++) {
    const x = ((col + .5) / size - .5) * span;
    const z = center + ((row + .5) / size - .5) * span;
    const index = (row * size + col) * 4;
    const fade = Math.min(1, Math.min(row, col, size - 1 - row, size - 1 - col) / 8);
    let occlusion = 0;
    for (const box of boxes) {
      const dx = Math.max(0, Math.abs(x - box.x) - box.halfX);
      const dz = Math.max(0, Math.abs(z - box.z) - box.halfZ);
      occlusion = Math.max(occlusion, Math.exp(-(dx * dx + dz * dz) / 1.35));
    }
    accumulateLamps(light.setRGB(0,0,0), lamps, x, z);
    pixels[index] = 255 * Math.min(1, light.r * fade);
    pixels[index + 1] = 255 * Math.min(1, light.g * fade);
    pixels[index + 2] = 255 * Math.min(1, light.b * fade);
    pixels[index + 3] = 255 * occlusion * fade;
  }
  if (into) {
    into.needsUpdate = true;
    return into;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.name = interior ? "Research Lab lightmap" : "Station 07 checkpoint lightmap";
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Sodium wall packs that stayed on after the evacuation, two per facility wall face, plus the four searchlight masts. */
export type SiteLamp = { x: number; z: number; y: number; nx: number; nz: number; reach: number; color: readonly [number, number, number]; dead?: boolean; fire?: boolean };
/** Metres covered by the site lightmap: the whole playable disk, so a generated station is lit wherever its walls stand. */
const SITE_SPAN = 352;
/** About 0.27 m a texel, the detail the authored courtyard was baked at. */
const SITE_SIZE = 1280;
let lightSum: Float32Array | undefined, lensSum: Float32Array | undefined;
/** The authored compound only lights the walls round the courtyard, as it always has. */
const AUTHORED_REACH = 62;
const sodium = [.62, .3, .085] as const;
const failing = [.5, .09, .035] as const;
let siteLamps: SiteLamp[] | undefined, lampSeed = 0, lampLayout = "";
/** Which fixtures survived the evacuation changes with each run: some are dark, some failed to red. */
export function stationLamps(): SiteLamp[] {
  if (siteLamps) return siteLamps;
  siteLamps = [];
  let n = 0;
  const roll = (i: number) => {
    let h = Math.imul(i + 1, 2654435761) ^ Math.imul(lampSeed + 11, 1597334677);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967295;
  };
  const generated = !!yardPlan();
  for (const b of blocksFor("yard")) {
    if (b.kind !== "wall" || (!generated && Math.max(Math.abs(b.x), Math.abs(b.z)) > AUTHORED_REACH)) continue;
    // The checkpoint gate has its own fixtures.
    if (!generated && Math.abs(b.z - 12) < 1 && Math.abs(b.x) < 16) continue;
    const alongX = b.width > b.depth, length = Math.max(b.width, b.depth);
    const count = length > 14 ? 2 : 1;
    for (const face of [-1, 1]) for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : (i ? .3 : -.3) * length;
      const thick = (alongX ? b.depth : b.width) / 2 + .12;
      const x = alongX ? b.x + t : b.x + face * thick, z = alongX ? b.z + face * thick : b.z + t;
      const luck = roll(n++);
      siteLamps.push({ x, z, y: (b.roof ?? 2.4) - .22, nx: alongX ? 0 : face, nz: alongX ? face : 0, reach: 7.5,
        color: luck < .24 ? failing : sodium, dead: luck < .1 });
    }
  }
  for (const [x, z] of generated ? yardPlan()!.towers.map(t => [t.x, t.z]) : [[-9, 29], [9, 29]]) siteLamps.push({ x, z, y: 7.4, nx: 0, nz: -1, reach: 9, color: [.36, .3, .22] });
  // Survivors left a few fires burning in drums by the walls. Where, and how many, changes with the run.
  // Not in the gate corridor, where a drum would stand in the only lane.
  const walls = siteLamps.filter(lamp => lamp.reach === 7.5 && (generated || !(Math.abs(lamp.x) < 6 && lamp.z > 13 && lamp.z < 25)));
  const fires = generated ? 4 + Math.floor(roll(900) * 4) : 2 + Math.floor(roll(900) * 3);
  for (let i = 0; i < fires && walls.length; i++) {
    const wall = walls.splice(Math.floor(roll(901 + i) * walls.length), 1)[0];
    // Set to one side of the fixture, so its own light shaft doesn't swallow the fire.
    const along = (roll(950 + i) < .5 ? -1 : 1) * (2.6 + roll(970 + i) * 1.8);
    const x = wall.x + wall.nx * 1.3 + wall.nz * along, z = wall.z + wall.nz * 1.3 + wall.nx * along;
    // This run's containers or barriers may stand there.
    if (obstructed(x, z, .9)) { i--; continue; }
    siteLamps.push({ x: wall.x + wall.nx * 1.3 + wall.nz * along, z: wall.z + wall.nz * 1.3 + wall.nx * along, y: 1.1, nx: 0, nz: 0, reach: 5.2, color: [.78, .32, .07], fire: true });
  }
  return siteLamps;
}

/** Picks this run's surviving fixtures and rebakes the pools and lenses in place, so built materials keep working. */
export function reseedSite(seed: number) {
  if (gateOn !== !yardPlan()) {
    gateOn = !yardPlan();
    const gateMap = maps.get(false);
    if (gateMap) bakeLightmap(false, gateMap);
  }
  if (seed === lampSeed && lampLayout === yardLayout() && siteLamps) return;
  lampSeed = seed;
  lampLayout = yardLayout();
  siteLamps = undefined;
  if (siteMap) bakeSiteLightmap(siteMap);
  if (lensMap) bakeLensMap(lensMap);
}

function bakeSiteLightmap(into?: THREE.DataTexture) {
  const size = SITE_SIZE, scale = size / SITE_SPAN;
  const light = (lightSum ??= new Float32Array(size * size * 3)).fill(0);
  for (const lamp of stationLamps()) {
    if (lamp.dead) continue;
    // The pool sits a little out from the wall, in the direction the fixture faces.
    const cx = lamp.x + lamp.nx * lamp.reach * .32, cz = lamp.z + lamp.nz * lamp.reach * .32;
    const c0 = Math.max(0, Math.floor((cx - lamp.reach) * scale + size / 2)), c1 = Math.min(size - 1, Math.ceil((cx + lamp.reach) * scale + size / 2));
    const r0 = Math.max(0, Math.floor((cz - lamp.reach) * scale + size / 2)), r1 = Math.min(size - 1, Math.ceil((cz + lamp.reach) * scale + size / 2));
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const x = (col + .5) / scale - SITE_SPAN / 2, z = (row + .5) / scale - SITE_SPAN / 2;
      const dx = x - lamp.x, dz = z - lamp.z;
      // Nothing lands behind the wall the lamp is fixed to.
      if (dx * lamp.nx + dz * lamp.nz < -.15) continue;
      const d2 = ((x - cx) ** 2 + (z - cz) ** 2) / lamp.reach ** 2;
      if (d2 >= 1) continue;
      const t = (1 - d2) ** 2 * (1 + .6 * Math.exp(-d2 * 9));
      const i = (row * size + col) * 3;
      light[i] += lamp.color[0] * t; light[i + 1] += lamp.color[1] * t; light[i + 2] += lamp.color[2] * t;
    }
  }
  const pixels = into ? into.image.data as Uint8Array : new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    for (let k = 0; k < 3; k++) pixels[i * 4 + k] = 255 * Math.min(1, light[i * 3 + k]);
    pixels[i * 4 + 3] = 0;
  }
  if (into) {
    into.needsUpdate = true;
    return into;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.name = "Station 07 site lightmap";
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
/** The lamp lenses themselves, seen from below: small soft blobs at each fixture. Wet ground reflects these. */
function bakeLensMap(into?: THREE.DataTexture) {
  const size = SITE_SIZE, scale = size / SITE_SPAN;
  const glow = (lensSum ??= new Float32Array(size * size * 4)).fill(0);
  for (const lamp of stationLamps()) {
    if (lamp.dead) continue;
    const radius = lamp.y > 5 ? 1.5 : .9;
    const c0 = Math.max(0, Math.floor((lamp.x - radius) * scale + size / 2)), c1 = Math.min(size - 1, Math.ceil((lamp.x + radius) * scale + size / 2));
    const r0 = Math.max(0, Math.floor((lamp.z - radius) * scale + size / 2)), r1 = Math.min(size - 1, Math.ceil((lamp.z + radius) * scale + size / 2));
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const x = (col + .5) / scale - SITE_SPAN / 2, z = (row + .5) / scale - SITE_SPAN / 2;
      const d2 = ((x - lamp.x) ** 2 + (z - lamp.z) ** 2) / radius ** 2;
      if (d2 >= 1) continue;
      const t = Math.exp(-d2 * 4.5) * (1 - d2);
      const i = (row * size + col) * 4;
      // Wall packs keep their colour in rgb. The two searchlights, far higher up, go in alpha.
      if (lamp.y > 5) glow[i + 3] = Math.max(glow[i + 3], t);
      else for (let k = 0; k < 3; k++) glow[i + k] = Math.max(glow[i + k], lamp.color[k] * 1.6 * t);
    }
  }
  const pixels = into ? into.image.data as Uint8Array : new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    for (let k = 0; k < 4; k++) pixels[i * 4 + k] = 255 * Math.min(1, glow[i * 4 + k]);
  }
  if (into) {
    into.needsUpdate = true;
    return into;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.name = "Station 07 lamp lenses";
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
let lensMap: THREE.DataTexture | undefined;

/**
 * Sodium lamps mirrored in standing water. The reflected ray is followed up to three fixture heights,
 * which stretches each lamp into the vertical streak wet asphalt gives at night.
 */
export function siteReflection(normal: Node<"vec3">, rough: Node<"float">) {
  const lenses = lensMap ??= bakeLensMap();
  const ray = reflect(normalize(positionWorld.sub(cameraPosition)), normal);
  const rise = ray.y.max(.05);
  // Rough water smears each image towards and away from the viewer.
  const along = ray.xz.normalize().mul(float(rough).mul(.55).add(.35));
  const sum = vec3(0).toVar();
  for (const height of [2.6, 7.4]) {
    const hit = positionWorld.xz.add(ray.xz.mul(float(height).sub(positionWorld.y).div(rise)));
    for (const [step, share] of [[-1.6, .14], [-.5, .3], [.6, .3], [1.9, .14]] as const) {
      const lens = texture(lenses, hit.add(along.mul(step)).div(SITE_SPAN).add(.5), rough);
      sum.addAssign(height < 5 ? lens.rgb.mul(share) : vec3(.42, .38, .3).mul(lens.a).mul(share * .6));
    }
  }
  return sum.mul(9).mul(siteLit);
}

let siteMap: THREE.DataTexture | undefined;
/** 1 while Station 07's yard is loaded, so actors elsewhere ignore its lamp pools. */
export const siteLit = uniform(0);

/** Lamp pools on an actor standing at this point, brighter on surfaces turned up towards the fixtures. */
export function actorPools(up: Node<"float">) {
  const site = texture(siteMap ??= bakeSiteLightmap(), positionWorld.xz.div(SITE_SPAN).add(.5)).rgb;
  return site.mul(2.2).mul(up.mul(.5).add(.5)).mul(siteLit);
}

/**
 * The glint a lamp pool leaves on a surface of this roughness: a GGX highlight from fixtures overhead, with Schlick
 * Fresnel on a dielectric. The pools are baked light, so without this they only ever light a surface diffusely.
 */
export function poolSheen(normal: Node<"vec3">, roughness: Node<"float">, reflectance: Node<"float"> = float(.04),
  pools: Node<"vec3"> = sitePools(positionWorld.xz)) {
  const view = normalize(cameraPosition.sub(positionWorld));
  const light = normalize(vec3(.18, 1, .12));
  const half = normalize(view.add(light));
  const a = roughness.mul(roughness).max(.02), a2 = a.mul(a);
  const nh = normal.dot(half).max(0), nl = normal.dot(light).max(0);
  const d = nh.mul(nh).mul(a2.sub(1)).add(1);
  const ggx = a2.div(d.mul(d).mul(Math.PI));
  const fresnel = reflectance.add(float(1).sub(reflectance).mul(float(1).sub(view.dot(half).max(0)).pow(5)));
  // Bounded so a mirror-smooth puddle of blood cannot flash brighter than the lamp that lights it.
  return pools.mul(ggx.mul(fresnel).mul(nl).min(6));
}

/** The gate and site lamp light at a point on the open yard, as the walls and gate take it. Zero away from Station 07. */
export function yardLamps() {
  return localLight(false).rgb.mul(siteLit);
}

/** The Station 07 lamp pools at a ground point, for particles that have no surface of their own. */
export function sitePools(xz: Node<"vec2">) {
  return texture(siteMap ??= bakeSiteLightmap(), xz.div(SITE_SPAN).add(.5)).rgb.mul(2.2).mul(siteLit);
}

export function localLight(interior: boolean) {
  const { center, span } = interior ? lab : gate;
  let map = maps.get(interior);
  if (!map) maps.set(interior, map = bakeLightmap(interior));
  const local = texture(map, positionWorld.xz.sub(vec2(0, center)).div(span).add(.5));
  if (interior) return local;
  const site = texture(siteMap ??= bakeSiteLightmap(), positionWorld.xz.div(SITE_SPAN).add(.5));
  return vec4(local.rgb.add(site.rgb.mul(2.2)), local.a);
}

// A rough reflection bake of the room and gate. Large shapes and practical lights are enough at this probe resolution.
const probes = new Map<boolean, THREE.CubeTexture>();
export const probeStrength = uniform(1);
const probeFaces = [
  (u: number, v: number) => [1, -v, -u], (u: number, v: number) => [-1, -v, u],
  (u: number, v: number) => [u, 1, v], (u: number, v: number) => [u, -1, -v],
  (u: number, v: number) => [u, -v, 1], (u: number, v: number) => [-u, -v, -1],
];

function probeColor(out: THREE.Color, direction: THREE.Vector3, interior: boolean) {
  const { x, y, z } = direction;
  if (interior) {
    out.setRGB(.055, .077, .081).multiplyScalar(y > .5 ? 2 : 1);
    if (z > .3 && Math.abs(x / z) > .25 && Math.abs(x / z) < .66 && y > -.26 && y < .43) {
      out.setRGB(.055, .32, .32);
    }
    if (z > .5 && x > .27 && y > .29 && y < .51) out.setRGB(.58, .12, .047);
    if (y > .46 && Math.abs(x) < .55 && Math.abs(z - .32) < .095) out.setRGB(.64, .75, .69);
  } else {
    const horizon = 1 - Math.abs(y);
    // A night sky: deep navy overhead, a faint sodium glow on the horizon from the site's own lamps.
    out.setRGB(.05 + .1 * horizon, .06 + .07 * horizon, .1 + .05 * horizon);
    if (y < -.03) out.setRGB(.067, .081, .097);
    if (z > .3 && y > -.03) {
      const height = 3.6 * y / z, across = 3.6 * x / z;
      if (Math.abs(across) < 4.8 && height > 2.4 && height < 3.85) out.setRGB(.34, .15, .068);
      if (Math.abs(Math.abs(across) - 4.6) < 1.6 && height < 4.1) out.setRGB(.15, .18, .19);
      if (Math.abs(Math.abs(across) - 3.9) < .62 && height > 1.7 && height < 2.55) out.setRGB(.87, .55, .28);
    }
  }
}

function reflectionProbe(interior: boolean) {
  const cached = probes.get(interior);
  if (cached) return cached;
  const size = 32;
  const direction = new THREE.Vector3(), color = new THREE.Color();
  const images = probeFaces.map(face => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(size, size);
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      direction.fromArray(face((col + .5) * 2 / size - 1, (row + .5) * 2 / size - 1)).normalize();
      probeColor(color, direction, interior);
      const index = (row * size + col) * 4;
      image.data.set([color.r * 255, color.g * 255, color.b * 255, 255], index);
    }
    context.putImageData(image, 0, 0);
    return canvas;
  });
  const probe = new THREE.CubeTexture(images);
  probe.name = interior ? "Research Lab reflection probe" : "Station 07 reflection probe";
  probe.minFilter = THREE.LinearMipmapLinearFilter;
  probe.generateMipmaps = true;
  probe.needsUpdate = true;
  probes.set(interior, probe);
  return probe;
}

/** The Station 07 night-sky probe, for PBR props that need something to reflect. */
export const outdoorProbe = () => reflectionProbe(false);

export function localReflection(interior: boolean, normal: Node<"vec3">, mip: Node<"float"> | number) {
  const ray = normalize(positionWorld.sub(cameraPosition));
  return cubeTexture(reflectionProbe(interior), reflect(ray, normal), typeof mip === "number" ? float(mip) : mip).rgb.mul(probeStrength);
}

