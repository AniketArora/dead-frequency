import { brushMap } from "./reclamation";
import { activeEvent } from "./sim/dead-air";
import { cloudMask } from "./clouds";
import { alpineSkyline } from "./alpine";
import { sitePools } from "./local-light";
import * as THREE from "three";
import { MeshBasicNodeMaterial, SpriteNodeMaterial } from "three/webgpu";
import {
  Fn, If, output, float, atan, cameraPosition, hash, instanceIndex, mix, mx_noise_float, positionLocal, positionWorld, rangeFogFactor,
  sin, smoothstep, texture, time, uniform, uv, varying, vec2, vec3, vec4,
} from "three/tsl";
import { MAP_BY_ID } from "./data/maps";
import { yardPlan } from "./sim/yard";
import type { GameState } from "./sim/types";
import { FINAL_RING, STORM_SECONDS, stormLeft } from "./sim/game";

type Dir = [number, number, number];
export type Look = {
  /** Haze at the horizon, and higher up where the frame ends. */
  haze: number; top: number; near: number; far: number;
  sky: number; earth: number; ambient: number;
  sun: number; sunPower: number; sunFrom: Dir;
  fill: number; fillPower: number;
  lamp: number; lampPower: number; lampReach: number;
  /** Colour, size, speed and share of the particles in the air. */
  motes: { color: number; size: number; wind: Dir; count: number };
};

export const LOOKS: Record<"yard" | "dune" | "fog" | "crypt", Look> = {
  yard: {
    haze: 0x283951, top: 0x080f1c, near: 11, far: 57,
    sky: 0xa6c8ed, earth: 0x35283b, ambient: .62,
    sun: 0xffce98, sunPower: 2.9, sunFrom: [11, 16, 24],
    fill: 0xf48e60, fillPower: .63,
    lamp: 0xffbf93, lampPower: 23, lampReach: 22,
    motes: { color: 0xff8a45, size: .033, wind: [.7, .5, -.3], count: 34 },
  },
  dune: {
    haze: 0x73512f, top: 0x2a1f22, near: 13, far: 52,
    sky: 0x94a6cc, earth: 0x6d4728, ambient: 1.05,
    sun: 0xffb06a, sunPower: 3.1, sunFrom: [22, 14, 9],
    fill: 0x7fa6e0, fillPower: 1.05,
    lamp: 0xffdcab, lampPower: 15, lampReach: 22,
    motes: { color: 0xe8bf86, size: .06, wind: [7.5, .15, 2.7], count: 60 },
  },
  fog: {
    haze: 0x2f4c4d, top: 0x0d161b, near: 10, far: 54,
    sky: 0x8fbad6, earth: 0x1d2c2b, ambient: 1.02,
    sun: 0xbfdcff, sunPower: 2.5, sunFrom: [14, 20, -7],
    fill: 0x7fb8c8, fillPower: 1,
    lamp: 0xffd7a2, lampPower: 19, lampReach: 24,
    motes: { color: 0xa9dfe0, size: .07, wind: [-.4, .12, .3], count: 40 },
  },
  crypt: {
    haze: 0x0d1115, top: 0x06080b, near: 15, far: 42,
    sky: 0x86a0ba, earth: 0x33201a, ambient: 1,
    sun: 0xc4d6ea, sunPower: 1.15, sunFrom: [10, 26, 10],
    fill: 0xff9a5c, fillPower: .85,
    lamp: 0xffc78c, lampPower: 17, lampReach: 20,
    motes: { color: 0xffb06b, size: .055, wind: [.1, .55, .06], count: 36 },
  },
};

/** What the extra particles do when a front passes: rain over the Yard, sand across the dunes. */
const WEATHER: Record<"yard" | "dune", { move: Dir; color: Dir; size: [number, number]; lean: number; count: number }> = {
  yard: { move: [-2.6, -13, -1.5], color: [.32, .48, .64], size: [.036, .68], lean: .17, count: 540 },
  dune: { move: [21, -.7, 8], color: [.62, .37, .16], size: [1.15, .036], lean: .05, count: 560 },
};
const sand = new THREE.Color(0xa06e3a);

const daylight = {
  haze: new THREE.Color(0x283951), top: new THREE.Color(0x080f1c),
  sun: new THREE.Color(0x9bbdff), sky: new THREE.Color(0x697da1),
  floor: new THREE.Vector3(.49, .49, .62),
};
const sunset = {
  haze: new THREE.Color(0x927c86), top: new THREE.Color(0x5c4766),
  sun: new THREE.Color(0xff9859), sky: new THREE.Color(0xdac0ed),
  floor: new THREE.Vector3(1.28, .81, .69),
};
const moonlight = {
  haze: new THREE.Color(0x243b53), top: new THREE.Color(0x0b1021),
  sun: new THREE.Color(0x9fb8dc), sky: new THREE.Color(0x8794aa),
  floor: new THREE.Vector3(.41, .61, .98),
};
const ember = new THREE.Color(LOOKS.yard.motes.color);
const overcast = new THREE.Color(0x537283);
type Lights = { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; lamp: THREE.PointLight };

const haze = uniform(new THREE.Color()), top = uniform(new THREE.Color());
const near = uniform(14);
/** Metres down the view at which the haze closes completely. */
export const far = uniform(48);
/** How clearly the skyline stands out, from 0 to 1. A storm hides it. */
const clear = uniform(1);

/** Haze by view angle, shared by the fog and the sky so the floor can end without a seam. */
const alpine=uniform(0), dawn=uniform(0);
const hazeAt = (slope: any) => mix(haze, top, smoothstep(alpine.mul(.18).sub(.17), alpine.mul(.44).sub(.02), slope));

// Far silhouettes. They sit behind the haze, just below the horizon, where a tall phone screen can see them.
function skyline(kind: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const roll = (n: number) => { const v = Math.sin(n * 127.1 + kind.length * 31.7) * 43758.5453; return v - Math.floor(v); };
  const poly = (points: number[][]) => {
    c.beginPath();
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.fill();
  };
  const light = (x: number, y: number) => { c.fillStyle = "#f00"; c.fillRect(x - 1.5, y - 1.5, 3, 3); c.fillStyle = "#0f0"; };
  // Green marks a silhouette and red marks a beacon.
  c.fillStyle = "#000";
  c.fillRect(0, 0, 2048, 128);
  c.fillStyle = "#0f0";
  const ridge = (base: number, swell: number, step: number) => {
    const points = [[0, 128]];
    for (let x = 0; x <= 2048; x += step) {
      const a = x / 2048 * Math.PI * 2;
      points.push([x, base - swell * (Math.sin(a * 3 + 1) + Math.sin(a * 7 + 2) * .6 + Math.sin(a * 17) * .25)]);
    }
    poly([...points, [2048, 128]]);
  };
  ridge(kind === "dune" ? 86 : 96, kind === "dune" ? 13 : 6, 16);
  for (let i = 0; i < 26; i++) {
    const x = 30 + i * 78 + roll(i) * 36, h = 26 + roll(i + 50) * 40, y = 98 - h;
    if (kind === "fog") {
      if (i % 9 === 4) {
        poly([[x - 9, 100], [x - 9, y + 22], [x, y - 8], [x + 9, y + 22], [x + 9, 100]]);
        c.fillRect(x - 1, y - 20, 2, 16);
        c.fillRect(x - 5, y - 15, 10, 2);
        continue;
      }
      c.strokeStyle = "#0f0";
      const branch = (bx: number, by: number, a: number, len: number, w: number) => {
        const ex = bx + Math.sin(a) * len, ey = by - Math.cos(a) * len;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(ex, ey);
        c.stroke();
        if (len < 7) return;
        branch(ex, ey, a - .45 - roll(i + len) * .3, len * .66, w * .65);
        branch(ex, ey, a + .4 + roll(i + len + 9) * .3, len * .6, w * .65);
      };
      branch(x, 100, (roll(i + 7) - .5) * .3, h * .42, 3.4);
    } else if (i % 4 === 1) {
      poly([[x - 5, 100], [x - 1, y], [x + 1, y], [x + 5, 100]]);
      for (let k = 1; k < 4; k++) c.fillRect(x - 7 + k, y + k * h * .2, 14 - k * 2, 1.6);
      light(x, y - 2);
    } else if (kind === "dune" ? i % 7 === 2 : i % 5 === 3) {
      c.beginPath();
      c.ellipse(x, y + 20, 17, 9, -.55, 0, Math.PI);
      c.fill();
      poly([[x - 3, 100], [x - 1, y + 20], [x + 2, y + 20], [x + 5, 100]]);
    } else if (kind === "yard") {
      const w = 12 + roll(i + 90) * 26;
      c.fillRect(x - w, y + h * .45, w * 2, 70);
      c.fillRect(x - w * .6, y + h * .2, 6, 40);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

/** Sky, haze, airborne particles and the wall of the final arena. */
export class Atmosphere {
  private sky: THREE.Mesh<THREE.SphereGeometry, MeshBasicNodeMaterial>;
  private horizon = texture(new THREE.Texture());
  private skylines = new Map<string, THREE.Texture>();
  private anchor = uniform(new THREE.Vector3());
  private wind = uniform(new THREE.Vector3());
  private tint = uniform(new THREE.Vector3());
  private size = uniform(.07);
  private motes: THREE.Sprite;
  /** Particles below this number drift as usual. The rest are weather. */
  private calm = uniform(0);
  private gust = uniform(new THREE.Vector3());
  private grain = uniform(new THREE.Vector3());
  private streak = uniform(new THREE.Vector2());
  private lean = uniform(0);
  /** How hard the rain or the sand comes down, from 0 to 1. */
  weather = 0;
  private blind = false;
  private localFog = uniform(0);
  private fogCenter = uniform(new THREE.Vector3());
  private fogRadius = uniform(new THREE.Vector3(1, 1, 1));
  private fogColor = uniform(new THREE.Color());
  private fogDensity = 0;
  private wall: THREE.Mesh<THREE.CylinderGeometry, MeshBasicNodeMaterial>;

  constructor(private scene: THREE.Scene, spark: THREE.Texture) {
    const ray = positionWorld.sub(cameraPosition);
    const slope = ray.normalize().y;
    const strokes = brushMap();
    const distanceFog = rangeFogFactor(near, far).mul(alpine.mul(smoothstep(.00,.28,slope)).mul(.52).oneMinus());
    (scene as THREE.Scene & { fogNode: unknown }).fogNode = Fn(() => {
      const paper = positionWorld.xz.add(positionWorld.y.mul(vec2(.38,1.3)));
      const pigment = texture(strokes,paper.mul(.25)).r.sub(.5);
      const painted = output.rgb.mul(pigment.mul(.34).add(1));
      const dusk = painted.mul(vec3(.54,.56,.63));
      // Desaturate shadowed surfaces while retaining the colour of lamps and signals.
      const luma = painted.dot(vec3(.21,.72,.07));
      const nightGrade = mix(vec3(luma),painted,smoothstep(.03,.38,luma).mul(.29).add(.65))
        .mul(vec3(.86,.8,.83)).add(vec3(.003,.004,.009));
      const sceneColor = mix(mix(painted,nightGrade,alpine), dusk, alpine.mul(smoothstep(5,15,ray.length())).mul(.65));
      const mist = smoothstep(20,40,ray.length()).mul(alpine).mul(.67);
      const color = mix(sceneColor, hazeAt(slope), distanceFog.max(mist)).toVar();
      If(this.localFog.greaterThan(0), () => {
        // Intersect only the visible part of the ray. Walls and actors stop the fog at their own depth.
        const start = cameraPosition.sub(this.fogCenter).div(this.fogRadius).toVar();
        const direction = ray.div(this.fogRadius).toVar();
        const a = direction.dot(direction).max(.00001).toVar();
        const b = start.dot(direction).toVar();
        const c = start.dot(start).sub(1).toVar();
        const discriminant = b.mul(b).sub(a.mul(c)).toVar();
        // An outside camera looking away from the volume cannot see any of its fog.
        If(discriminant.greaterThan(0).and(b.lessThan(0).or(c.lessThan(0))), () => {
          const root = discriminant.sqrt();
          const enter = b.negate().sub(root).div(a).max(0);
          const exit = b.negate().add(root).div(a).min(1);
          const depth = ray.length().mul(exit.sub(enter).max(0));
          const falloff = discriminant.div(a).saturate();
          const scatter = depth.mul(falloff).mul(this.localFog).negate().exp().oneMinus().min(.48);
          color.assign(mix(color, this.fogColor, scatter));
        });
      });
      return vec4(color, output.a);
    })();

    const sky = new MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
    const clouds = cloudMask();
    sky.colorNode = Fn(() => {
      const dir = positionLocal.normalize();
      const air = hazeAt(dir.y);
      const row = mix(dir.y.add(.2).div(.2),dir.y.add(.12).div(.48),alpine);
      const azimuth = atan(dir.x, dir.z).div(Math.PI * 2).add(.5);
      const coords = vec2(azimuth, row.clamp(.01, .99));
      // A quad crossing the panorama seam spans a few texels, not the whole map.
      const dx = coords.dFdx(), dy = coords.dFdy();
      const shape = this.horizon.sample(coords).grad(
        vec2(dx.x.sub(dx.x.round()), dx.y), vec2(dy.x.sub(dy.x.round()), dy.y)
      );
      const beat = smoothstep(.72, .95, sin(time.mul(1.9).add(dir.x.mul(9))));
      // The foot of the skyline sinks into the haze, so it never shows an edge against the end of the ground.
      const stands = smoothstep(-.19, -.06, dir.y).mul(clear);
      const radius = dir.sub(vec3(-.335,.317,.887).normalize()).length();
      const elevation = dir.y.mul(clouds.image.height - 1).add(.5).div(clouds.image.height);
      const streak = texture(clouds, vec2(azimuth, elevation)).level(float(0)).r;
      const corona = radius.mul(9).add(1).pow(-2);
      const disc = smoothstep(.034, .031, radius);
      const detail = texture(clouds,vec2(azimuth.mul(18),dir.y.mul(7).fract())).level(float(0)).r;
      const glow = corona.mul(.44).add(disc.mul(detail.mul(.53).oneMinus()).mul(1.2)).mul(streak.mul(.72).oneMinus());
      const moon = vec3(.45,.69,1).mul(glow.add(streak.mul(.052))).mul(clear);
      const sunrise = air.mul(streak.mul(.55).oneMinus()).add(moon);
      const mountains=mix(sunrise,mix(air,shape.rgb.mul(vec3(.15,.21,.32)).mul(dawn.mul(.55).add(.45)),.46),shape.a.mul(clear).mul(smoothstep(-.07,.04,dir.y)));
      const original=air.mul(shape.g.mul(.42).mul(stands).oneMinus()).add(vec3(1.2, .12, .04).mul(shape.r).mul(beat).mul(clear));
      return mix(original,mountains,alpine);
    })();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), sky);
    // Drawn after the solid scene, so only the pixels nothing else covered pay for it.
    this.sky.renderOrder = 1;
    this.sky.frustumCulled = false;

    const air = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const id = instanceIndex.toFloat();
    const seed = vec3(hash(id), hash(id.add(131)), hash(id.add(263)));
    const box = vec3(26, 7, 30);
    const path = seed.mul(box).add(this.wind.mul(time)).add(vec3(sin(time.mul(.6).add(id)), 0, sin(time.mul(.47).add(id.mul(2)))).mul(.7));
    // Extra instances in the same draw carry the weather.
    const drop = id.greaterThanEqual(this.calm);
    const fall = seed.mul(box).add(this.gust.mul(time));
    const place = drop.select(fall, path).sub(this.anchor).div(box).fract().sub(.5).mul(box);
    air.positionNode = this.anchor.add(place).add(vec3(0, 2.8, 0));
    const twinkle = sin(time.mul(seed.x.mul(3).add(1.2)).add(id)).mul(.35).add(.65);
    const edge = smoothstep(.5, .32, place.y.div(box.y).abs().max(place.x.div(box.x).abs()));
    // Drops falling through a Station 07 lamp pool catch its sodium light.
    const lit = sitePools(this.anchor.xz.add(place.xz)).mul(this.grain.y.mul(2.4));
    const glint = drop.select(this.grain.add(lit), this.tint.mul(twinkle));
    air.colorNode = texture(spark).mul(varying(glint.mul(edge)));
    air.scaleNode = varying(drop.select(this.streak, vec2(this.size)).mul(seed.y.mul(1.1).add(.6)));
    air.rotationNode = varying(drop.select(this.lean, 0));
    this.motes = new THREE.Sprite(air);
    this.motes.frustumCulled = false;

    const curtain = new MeshBasicNodeMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    });
    curtain.colorNode = Fn(() => {
      const around = uv().x.mul(64), up = uv().y;
      const bars = smoothstep(.42, .5, around.fract().sub(.5).abs());
      const noise = mx_noise_float(vec3(around.mul(.5), up.mul(3).sub(time.mul(1.1)), time.mul(.4))).mul(.5).add(.5);
      const fade = up.oneMinus().pow(2.2);
      return vec3(1, .13, .045).mul(fade.mul(noise.mul(.55).add(.16)).add(bars.mul(fade).mul(.35)).add(smoothstep(0, .03, up).oneMinus()));
    })();
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(FINAL_RING + .9, FINAL_RING + .9, 1, 96, 1, true), curtain);
    this.wall.frustumCulled = false;
    this.wall.visible = false;
    scene.add(this.sky, this.motes, this.wall);
  }

  /** Switches to a map's air. Uniforms only, so no material has to compile again. */
  set(kind: keyof typeof LOOKS, floor: (x: number, z: number) => number, blind: boolean, laboratory = false) {
    const look = LOOKS[kind];
    this.blind = blind;
    this.weather = 0;
    this.fogDensity = 0;
    // The mist pooled in the checkpoint corridor. A generated station has no corridor there.
    if (kind === "yard" && !yardPlan()) {
      this.fogCenter.value.set(0, floor(0, 12) + .85, 16.2);
      this.fogRadius.value.set(5.6, 3.9, 8);
      this.fogColor.value.setHex(0x394765);
      this.fogDensity = .056;
    } else if (kind === "crypt") {
      this.fogCenter.value.set(0, .56, laboratory ? 9 : 0);
      this.fogRadius.value.set(laboratory ? 7 : 10, .82, laboratory ? 7.1 : 11);
      this.fogColor.value.setHex(laboratory ? 0x42778a : 0x77968b);
      this.fogDensity = .074;
    }
    if (kind === "yard" || kind === "dune") {
      const { move, size, lean } = WEATHER[kind];
      this.gust.value.set(...move);
      this.streak.value.set(...size);
      this.lean.value = lean;
    }
    haze.value.setHex(look.haze);
    top.value.setHex(look.top);
    clear.value = blind ? 0 : 1;
    near.value = blind ? 8 : look.near;
    far.value = blind ? 34 : look.far;
    this.scene.background = new THREE.Color(look.haze);
    let map = this.skylines.get(kind);
    alpine.value=kind==="yard"?1:0;
    if (!map) this.skylines.set(kind, map = kind==="yard"?alpineSkyline():skyline(kind));
    this.horizon.value = map;
    this.sky.visible = kind !== "crypt";
    this.wind.value.set(...look.motes.wind);
    this.tint.value.setFromColor(new THREE.Color(look.motes.color));
    this.size.value = look.motes.size;
    this.motes.count = this.calm.value = look.motes.count;
    const { position, uv } = this.wall.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      position.setY(i, floor(position.getX(i), position.getZ(i)) + (uv.getY(i) > .5 ? 5.5 : 0));
    }
    position.needsUpdate = true;
    return look;
  }

  private blow(kind: keyof typeof WEATHER, strength: number) {
    this.weather = strength;
    this.motes.count = this.calm.value + Math.round(WEATHER[kind].count * strength);
    this.grain.value.set(...WEATHER[kind].color).multiplyScalar(strength);
  }

  /** A sandstorm: the haze closes in, the sun goes dull and sand streams past. */
  dune(g: GameState, lights: Lights) {
    const look = LOOKS.dune, left = stormLeft(g), smooth = THREE.MathUtils.smoothstep;
    const storm = smooth(left, 0, 3) * smooth(STORM_SECONDS - left, 0, 3);
    this.blow("dune", storm);
    haze.value.setHex(look.haze).lerp(sand, storm * .75);
    top.value.setHex(look.top).lerp(sand, storm * .5);
    if (!this.blind) {
      near.value = look.near - storm * 10;
      far.value = look.far - storm * 17;
      clear.value = 1 - storm;
    }
    lights.sun.intensity = look.sunPower * (1 - storm * .45);
  }

  yard(g: GameState, lights: Lights, floor: THREE.Vector3) {
    const timers = MAP_BY_ID.yard.timers;
    const final = g.phase === "bossmap";
    const event = activeEvent(g);
    const progress = final || event === "blackout" || event === "blood" ? 1 : g.stageT / timers[g.stage - 1];
    const smooth = THREE.MathUtils.smoothstep;
    // Station 07 is always fought at night. The stage clock only deepens it towards a moonless dark.
    const evening = 1;
    const night = .78 + .22 * smooth(progress, .4, .94);
    const clouds = final ? 0 : smooth(progress,.46,.61) - smooth(progress,.76,.93);
    dawn.value=(1-night)*(1-clouds*.84);
    if(!this.blind) clear.value=1-clouds*.54;
    // A drizzle never quite stops over Station 07. A front brings the real rain.
    this.blow("yard", Math.max(.22, smooth(clouds, .25, 1)));
    this.tint.value.setFromColor(ember).multiplyScalar(1 - this.weather);
    const blend = (out: THREE.Color, key: "haze" | "top" | "sun" | "sky") =>
      out.lerpColors(daylight[key], sunset[key], evening).lerp(moonlight[key], night);
    blend(haze.value, "haze").lerp(overcast, clouds * .64);
    blend(top.value, "top").multiplyScalar(1 - clouds * .45);
    if (!this.blind) {
      near.value = LOOKS.yard.near - clouds * 2;
      far.value = LOOKS.yard.far - clouds * 15;
    }
    blend(lights.sun.color, "sun");
    blend(lights.hemi.color, "sky");
    lights.sun.intensity = (1.5 - night * .62) * (1 - clouds * .46);
    lights.lamp.intensity = 20 + night * 16 + clouds * 6;
    floor.lerpVectors(daylight.floor, sunset.floor, evening).lerp(moonlight.floor, night).multiplyScalar(1 - clouds * .27);
    if (event === "blackout") {
      clear.value = 0;
      near.value = 7;
      far.value = 25;
      haze.value.setHex(0x070d17);
      top.value.setHex(0x040609);
      lights.hemi.color.multiplyScalar(.24);
      lights.sun.intensity = .18;
      lights.lamp.intensity = 36;
      floor.multiplyScalar(.36);
    } else if (event === "blood") {
      haze.value.setHex(0x842a25);
      top.value.setHex(0x420f24);
      lights.sun.color.setHex(0xff5634);
      lights.hemi.color.setHex(0xd78880);
      floor.y *= .55;
      floor.z *= .55;
    }
  }

  /** How far down the view anything can still be seen. */
  get depth() { return far.value; }

  update(camera: THREE.Camera, x: number, y: number, z: number, closed: boolean, effects: boolean, localFog: boolean) {
    this.sky.position.copy(camera.position);
    this.anchor.value.set(x, y, z);
    this.motes.visible = effects;
    this.wall.visible = closed;
    const distance = this.fogCenter.value.distanceTo(camera.position);
    this.localFog.value = localFog ? this.fogDensity * (1 - THREE.MathUtils.smoothstep(distance, 23, 35)) : 0;
  }
}
