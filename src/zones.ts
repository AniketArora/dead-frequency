import * as THREE from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import {
  abs, attribute, atan, cameraPosition, cos, hash, length, mix, mx_noise_float, positionGeometry, positionWorld, sin, smoothstep, step,
  texture, time, uniform, uv, varying, vec2, vec3, vec4,
} from "three/tsl";
import type { Armory } from "./armory";
import { Batch } from "./batch";
import { type Floor, slopeAt, slopePaint } from "./decals";
import { halo } from "./effects";
import { inkOf } from "./palette";
import { preferences } from "./preferences";
import type { GameState, Zone } from "./sim/types";
import type { Strikes } from "./strikes";
import { droneGeometry } from "./supplies";
import { fireMap } from "./yard-art";

type Laid = "warning" | "lamp";

const SPOKES = 36, RINGS = [.3, .56, .78, .92, 1];
const directions = Array.from({ length: SPOKES + 1 }, (_, i) => {
  const angle = Math.fround(i / SPOKES) * Math.PI * 2;
  return { x: Math.sin(angle), z: Math.cos(angle) };
});
/** Puffs of flame in one burst of the Flamethrower, and half the angle it covers. */
const PUFFS = 60, THROW = 1.02;

/** A disc laid over the ground. A flat one sinks into any slope and hides the very edge a player has to read. */
class Drape {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private x = NaN;
  private z = NaN;
  private r = NaN;

  constructor() {
    const count = 1 + RINGS.length * (SPOKES + 1), geometry = new THREE.BufferGeometry();
    const polar = new Float32Array(count * 2), index: number[] = [];
    RINGS.forEach((ring, k) => {
      for (let s = 0; s <= SPOKES; s++) {
        const i = 1 + k * (SPOKES + 1) + s;
        polar.set([ring, s / SPOKES], i * 2);
        if (s === SPOKES) continue;
        if (!k) index.push(0, i, i + 1);
        else index.push(i - SPOKES - 1, i, i + 1, i - SPOKES - 1, i + 1, i - SPOKES);
      }
    });
    geometry.setIndex(index);
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(polar, 2));
    geometry.boundingSphere = new THREE.Sphere();
    this.mesh = new THREE.Mesh(geometry);
  }

  lay(floor: Floor, x: number, z: number, r: number) {
    if (Math.abs(x - this.x) + Math.abs(z - this.z) + Math.abs(r - this.r) < .02) return;
    this.x = x;
    this.z = z;
    this.r = r;
    const { position, uv } = this.mesh.geometry.attributes, middle = floor(x, z) + .1;
    position.setXYZ(0, x, middle, z);
    for (let i = 1; i < position.count; i++) {
      const dir = directions[(i - 1) % (SPOKES + 1)];
      const out = uv.getX(i) * r, u = x + dir.x * out, v = z + dir.z * out;
      position.setXYZ(i, u, floor(u, v) + .1, v);
    }
    position.needsUpdate = true;
    const bounds = this.mesh.geometry.boundingSphere!;
    bounds.center.set(x, middle, z);
    bounds.radius = r + 2;
  }
}

/** Read from each mesh as it is drawn, so every zone of a kind shares one material. */
const own = (key: string) => uniform(0).onObjectUpdate(({ object }) => (object?.userData[key] as number | undefined) ?? 0);

function laidPaint(): Record<Laid, MeshBasicNodeMaterial> {
  const make = (blending: THREE.Blending = THREE.NormalBlending) => new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending, fog: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const out = uv().x, ready = own("ready"), live = own("live");

  // A dark backing keeps the outline readable over fire, snow or bright sand.
  const warning = make(), rim = smoothstep(.915, .935, out), filled = step(out, ready);
  const front = smoothstep(ready.sub(.14), ready, out).mul(filled), heat = mix(vec3(.78, .32, .004), vec3(.82, .045, .008), live);
  const flare = mx_noise_float(vec3(positionWorld.xz.mul(1.3), time.mul(2.6))).mul(.5).add(.5);
  warning.colorNode = mix(vec3(.05, .012, .004), heat.mul(front.mul(.35).add(rim.mul(.55)).add(.62).add(live.mul(flare).mul(.7))), rim.max(filled.mul(.86)));
  warning.opacityNode = rim.mul(.95).max(filled.mul(front.mul(.42).add(.2).add(live.mul(flare.mul(.4).add(.14))))).max(.13);

  const lamp = make(THREE.AdditiveBlending), pool = out.oneMinus().pow(1.4);
  lamp.colorNode = vec4(vec3(.8, .5, .14).mul(pool.mul(.42).add(smoothstep(.9, .97, out).mul(.8))), 1);

  return { warning, lamp };
}

/** A spinning column of air. `play` is a seed, its height, its spin and how solid it is. */
function funnelPaint() {
  const at = attribute("at", "vec4"), play = attribute("play", "vec4"), tint = attribute("tint", "vec4");
  const angle = uv().x.mul(Math.PI * 2), up = uv().y;
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const r = mix(.2, 1, up.pow(1.5)).mul(at.w), sway = up.mul(at.w).mul(.16);
  material.positionNode = vec3(
    at.x.add(sin(angle).mul(r)).add(sin(up.mul(5).add(time.mul(4.3)).add(play.x)).mul(sway)), at.y.add(up.mul(play.y)),
    at.z.add(cos(angle).mul(r)).add(cos(up.mul(4).add(time.mul(3.7)).add(play.x)).mul(sway)));
  const wind = sin(angle.mul(2).add(up.mul(10)).sub(time.mul(play.z)).add(play.x)).add(sin(angle.mul(5).add(up.mul(17)).sub(time.mul(play.z.mul(1.6)))).mul(.5));
  const band = smoothstep(-.2, 1.25, wind), ends = smoothstep(0, .1, up).mul(smoothstep(1, .62, up));
  material.colorNode = tint.rgb.mul(band.mul(.8).add(.5));
  material.opacityNode = band.mul(.6).add(.1).mul(ends).mul(play.w);
  return material;
}

/** The mouth of a Gravity Mine: light wound into a dark centre. */
function mawPaint() {
  const at = attribute("at", "vec4"), play = attribute("play", "vec4"), tint = attribute("tint", "vec4");
  const flat = uv().sub(.5).mul(2), out = length(flat), angle = atan(flat.y, flat.x);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  material.positionNode = vec3(at.x.add(flat.x.mul(at.w)), at.y.add(out.mul(out).mul(.5)), at.z.add(flat.y.mul(at.w)));
  const arm = sin(angle.mul(3).add(out.add(.06).log().mul(7)).add(time.mul(7)).add(play.x)).mul(.5).add(.5);
  const disc = smoothstep(1, .5, out), core = smoothstep(.27, .2, out), lip = smoothstep(.07, .0, abs(out.sub(.27)));
  material.colorNode = mix(tint.rgb.mul(arm.pow(2).mul(1.7).add(.12)).add(vec3(1.7, 1.3, 2.6).mul(lip)), vec3(0), core);
  material.opacityNode = core.max(lip).max(disc.mul(arm.mul(.7).add(.16))).mul(play.w);
  return material;
}

/** Fire from the Flamethrower. Each puff is a square facing the camera whose flight is worked out in the shader. */
function flamePaint() {
  const at = attribute("at", "vec4"), play = attribute("play", "vec4");
  const seed = play.y, one = hash(seed.mul(7).add(1)), two = hash(seed.mul(7).add(2)), three = hash(seed.mul(7).add(3));
  // Worked out once for each corner. Per pixel, rounding would give neighbours a different seed and speckle the fire.
  const flight = varying(time.mul(one.mul(.5).add(1.7)).add(two).fract());
  const angle = play.x.add(three.sub(.5).mul(2).mul(play.z)), far = flight.pow(.8).mul(at.w).mul(one.mul(.22).add(.84)).add(.55);
  const middle = at.xyz.add(vec3(sin(angle), 0, cos(angle)).mul(far)).add(vec3(0, flight.mul(two.mul(1.3).add(.1)).sub(.1), 0));
  const view = cameraPosition.sub(middle).normalize(), right = vec3(0, 1, 0).cross(view).normalize();
  const corner = uv().sub(.5), spin = flight.mul(3).add(one.mul(6)), size = flight.mul(at.w.mul(.27).add(.6)).add(.42);
  const turned = vec2(corner.x.mul(cos(spin)).sub(corner.y.mul(sin(spin))), corner.x.mul(sin(spin)).add(corner.y.mul(cos(spin))));
  const material = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
  });
  material.positionNode = middle.add(right.mul(turned.x).add(view.cross(right).mul(turned.y)).mul(size));
  const heat = mix(vec3(1.1, .62, .14), mix(vec3(.78, .17, .006), vec3(.26, .02, .002), smoothstep(.35, 1, flight)), smoothstep(0, .3, flight));
  material.colorNode = vec4(heat.mul(texture(halo, uv()).a.pow(.8)).mul(flight.oneMinus().pow(.7)).mul(play.w), 1);
  return material;
}

function patchPaint() {
  const { material, flat, seed, solid } = slopePaint(THREE.AdditiveBlending);
  const boil = vec2(sin(flat.y.mul(7).add(time.mul(6.1)).add(seed)), cos(flat.x.mul(6).sub(time.mul(5.3)).add(seed))).mul(.035);
  const flicker = sin(time.mul(17).add(seed.mul(3))).mul(.12).add(.95);
  const flame = texture(fireMap(), uv().add(boil));
  const falloff = smoothstep(.16, 1, length(flat)).oneMinus();
  material.colorNode = vec4(flame.rgb.mul(flame.a).mul(falloff).mul(vec3(.84, .66, .34)).mul(solid).mul(flicker), 1);
  return material;
}

/** Poison that bubbles, with a bright skin where it thins out. */
function toxinPaint() {
  const { material, out, solid } = slopePaint(THREE.NormalBlending);
  // Bubbles of every size swell, burst and leave some of the surface still.
  const cell = positionWorld.xz.mul(1.15), id = cell.floor(), seed = hash(id.x.add(2048).add(id.y.add(2048).mul(4096))), other = hash(id.x.mul(31).add(id.y.mul(17)).add(9000));
  const life = time.mul(seed.mul(.4).add(.35)).add(seed.mul(9)).fract(), reach = life.sqrt().mul(other.mul(.24).add(.07));
  const spot = length(cell.fract().sub(.5).add(vec2(seed, other).sub(.5).mul(.42)));
  const bubble = smoothstep(.05, .015, abs(spot.sub(reach))).add(smoothstep(reach, 0, spot).mul(.35)).mul(smoothstep(1, .7, life)).mul(step(.4, other));
  const drift = mx_noise_float(vec3(positionWorld.xz.mul(1.6), time.mul(.4))), edge = smoothstep(1, .76, out.add(drift.mul(.2)));
  const skin = edge.mul(edge.oneMinus()).mul(4);
  material.colorNode = vec3(.035, .13, .008).mul(drift.mul(.6).add(1)).add(vec3(.24, .62, .03).mul(bubble.mul(.9).add(skin.mul(.8))));
  material.opacityNode = edge.mul(bubble.mul(.3).add(skin.mul(.2)).add(.6)).mul(solid);
  return material;
}

/** The reach of a mine: a broken ring that turns slowly. */
function triggerPaint() {
  const { material, flat, out, solid } = slopePaint(THREE.AdditiveBlending);
  const dash = step(.42, atan(flat.y, flat.x).div(Math.PI * 2).mul(12).add(time.mul(.4)).fract());
  const ring = smoothstep(.9, .93, out).mul(smoothstep(1, .97, out)), pool = smoothstep(1, .2, out).mul(.1);
  material.colorNode = vec4(vec3(.8, .3, .01).mul(ring.mul(dash).mul(1.1).add(pool)).mul(solid), 1);
  return material;
}

/** Everything that stays on the field for a while: fire, poison, mines, winds and the ground a boss is about to hit. */
export class Zones {
  private paint = laidPaint();
  private laid = new Map<Zone, Drape>();
  private spare: Drape[] = [];
  private patches: Batch;
  private toxins: Batch;
  private triggers: Batch;
  private funnels: Batch;
  private maws: Batch;
  private flames: Batch;
  private drones: THREE.InstancedMesh;
  private pose = new THREE.Object3D();
  private group = new THREE.Group();
  private tint = new THREE.Color();

  constructor(scene: THREE.Object3D, private armory: Armory) {
    scene.add(this.group);
    const square = new THREE.PlaneGeometry(1, 1);
    this.patches = new Batch(scene, square, patchPaint(), 320, ["at", "play"]);
    this.toxins = new Batch(scene, square, toxinPaint(), 96, ["at", "play"]);
    this.triggers = new Batch(scene, square, triggerPaint(), 96, ["at", "play"]);
    this.funnels = new Batch(scene, new THREE.PlaneGeometry(1, 1, 24, 8), funnelPaint(), 48, ["at", "play", "tint"]);
    this.maws = new Batch(scene, new THREE.PlaneGeometry(1, 1, 10, 10), mawPaint(), 32, ["at", "play", "tint"]);
    this.flames = new Batch(scene, square, flamePaint(), PUFFS * 6, ["at", "play"]);
    this.drones = new THREE.InstancedMesh(droneGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), 48);
    this.drones.frustumCulled = false;
    this.group.add(this.drones);
  }

  private drape(z: Zone, floor: Floor, kind: Laid) {
    let drape = this.laid.get(z);
    if (!drape) this.laid.set(z, drape = this.spare.pop() ?? new Drape());
    if (!drape.mesh.parent) this.group.add(drape.mesh);
    drape.mesh.material = this.paint[kind];
    drape.lay(floor, z.x, z.z, z.r);
    return drape.mesh.userData;
  }

  update(g: GameState, floor: Floor, strikes: Strikes, muzzle: THREE.Vector3 | undefined) {
    const { pose, patches, toxins, triggers, funnels, maws, flames, drones, armory } = this;
    const batches = [patches, toxins, triggers, funnels, maws, flames];
    for (const batch of batches) batch.begin();
    drones.count = 0;
    let throws = 0, plumes = 0;
    const lie = (batch: Batch, z: Zone, r: number, y: number, seed: number, solid: number) => {
      batch.add([z.x, y + .1, z.z, r], [...slopeAt(floor, z.x, z.z, Math.max(.5, r * .7)), seed, Math.min(1, solid)]);
    };
    const now = new Set(g.zones);
    for (const [z, drape] of this.laid) {
      if (now.has(z)) continue;
      drape.mesh.removeFromParent();
      this.laid.delete(z);
      this.spare.push(drape);
    }
    const hand = muzzle ?? { x: g.px, y: g.py + 1.05, z: g.pz };
    for (const z of g.zones) {
      const y = floor(z.x, z.z), seed = (z.x * 7.3 + z.z * 3.1) % 6.28;
      switch (z.kind) {
        case "hazard": {
          const left = Math.max(0, z.arm ?? 0);
          const state = this.drape(z, floor, "warning");
          state.ready = 1 - left / (z.warning || 1);
          state.live = left ? 0 : 1;
          // One that has struck is over, whatever time it has left.
          this.laid.get(z)!.mesh.visible = !z.struck;
          break;
        }
        case "poison":
          lie(toxins, z, z.r, y, seed, z.life * 2);
          break;
        case "lamp":
          this.drape(z, floor, "lamp");
          break;
        case "mine":
          lie(triggers, z, z.r, y, seed, z.life * 2);
          armory.add("claymore", z.x, y + .02, z.z, seed, 0, 1.55);
          break;
        case "fire":
          lie(patches, z, z.r * 1.15, y, seed, z.life * 3);
          break;
        case "orbit":
          if (drones.count === drones.instanceMatrix.count) break;
          pose.position.set(z.x, y + 1.15, z.z);
          pose.rotation.set(0, -(z.ang ?? 0), 0);
          pose.scale.setScalar(Math.min(.38, Math.max(.22, z.r * .45)));
          pose.updateMatrix();
          drones.setMatrixAt(drones.count++, pose.matrix);
          break;
        case "tornado": case "lift": {
          const lift = z.kind === "lift", { r, g: green, b } = this.tint.setHex(lift ? 0xe2b878 : inkOf("tornado"));
          funnels.add([z.x, y - .1, z.z, z.r * (lift ? .9 : 1)], [seed, lift ? 5.2 : 2.2 + z.r * .8, lift ? 7 : 13, Math.min(1, z.life * 3) * (lift ? .8 : 1)], [r, green, b, 1]);
          if (preferences.effects) strikes.wave(z.x, z.z, z.r, lift ? 0xe2b878 : inkOf("tornado"), .3, { tall: .3 });
          break;
        }
        case "hole": {
          const { r, g: green, b } = this.tint.setHex(inkOf(z.weapon)), solid = Math.min(1, z.life * 3);
          maws.add([z.x, y + .75, z.z, z.r], [seed, 0, 0, solid], [r, green, b, 1]);
          strikes.wave(z.x, z.z, z.r, inkOf(z.weapon), .5 * solid, { tall: .4 });
          break;
        }
        case "cone": {
          const n = preferences.economy || !preferences.effects ? PUFFS / 2 : PUFFS;
          for (let i = 0; i < n; i++) flames.add([hand.x, hand.y, hand.z, z.r], [z.ang ?? 0, i + PUFFS * throws, THROW, Math.min(1, z.life * 4)]);
          throws++;
          break;
        }
        case "beam": {
          if (z.link == null) break;
          const to = { x: z.x, y: z.linkY ?? y + 1, z: z.z }, throb = 1 + .14 * Math.sin(g.realT * 31), solid = Math.min(1, z.life * 5);
          strikes.streak(hand, to, inkOf("beam"), .34 * solid, { width: Math.min(1.3, z.r * .85), white: .15 });
          strikes.streak(hand, to, inkOf("beam"), solid, { width: .19 * throb, jag: .1, seed: 3, white: 2.4 });
          break;
        }
        case "blast": {
          const t = 1 - Math.min(1, z.life / .28), electric = z.weapon === "lightning";
          const color = electric ? 0xb266ff : inkOf(z.weapon);
          strikes.ring(z, t * .3, .3, z.r, color, .68, 1);
          if (!electric) patches.add([z.x, y + .14, z.z, z.r * (.75 + .4 * t)], [...slopeAt(floor, z.x, z.z, Math.max(.5, z.r * .7)), seed, 1.36 * (1 - t) ** 1.4]);
          // Keep the remaining streak slots free for weapon fire during a chain reaction.
          if (!preferences.effects || preferences.economy || plumes++ >= 4) break;
          const base = { x:z.x, y:y+.23, z:z.z };
          const reach = Math.min(4.5, z.r);
          for (let i=0; i<10; i++) {
            const a = i * 2.4 + seed, lift = .54 + .4 * Math.sin(i*17 + seed);
            const spread = reach * (1-lift*.64);
            const tip = { x:z.x+Math.sin(a)*spread, y:y+.3+lift*reach, z:z.z+Math.cos(a)*spread };
            const head = Math.min(1.08, .18 + t * (1.3 + lift));
            strikes.streak(base, tip, color, (1-t)**1.35, {
              width: electric ? .085 : .028 + .09 * (1-t) * lift, white:2.1,
              jag: electric ? .7 : .035, seed:i+seed, head, tail:head-.12-.19*(1-t),
            });
          }
          break;
        }
      }
    }
    for (const batch of batches) batch.end();
    drones.visible = drones.count > 0;
    if (drones.visible) drones.instanceMatrix.needsUpdate = true;
  }
}
