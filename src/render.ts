import { sculptSurface } from "./character-surface";
import { brushMap, floodBeam, reclamation } from "./reclamation";
import { AirPerimeter } from "./air-perimeter";
import { activeEvent } from "./sim/dead-air";
import { stationVehicles } from "./vehicles";
import { apronDebris, roadFinish } from "./yard-art";
import { STACK_RIM, receiver, coolingStack, rupturedCoil, districtDress, searchlight, sirenBeacon } from "./station";
import type { HatDef } from "./data/cosmetics";
import { uniformMap } from "./uniform";
import { hangHeight } from "./sim/expedition";
import { createTown, markTown } from "./town";
import { labMarkings, labWalls, labDress, cables, skybridge, underpass, carriage } from "./expedition-art";
import { fitOperator, Operator } from "./operator";
import { makeHat, outfit, updateGear } from "./equipment";
import { containment } from "./containment";
import { preferences } from "./preferences";
import { Tracers } from "./tracers";
import { supplyBatches, supplyCase } from "./supplies";
import { BUILT, walker, wraith } from "./bodies";
import { Armory } from "./armory";
import { ACTOR_SHADOW_LAYER, MAX_ACTOR_SHADOWS, AnimatedCrowd, HUMANOID, swingPose, type Swing } from "./crowd";
import { bodyOf, compressedGround, CORE, GROUND_SCANS, DISTANT_WALKER, GAITS, groundFile, isGhost, KIT, modelFile, VARIANTS, wraithLight } from "./assets";
import { bossLook, BossRigs, expectedLooks } from "./bosses";
import { Falls, remainsOf, risen, skinTint, stature } from "./enemies";
import { outfitOf } from "./outfits";
import { cloneRig, playAnim } from "./rig";
import { Strikes } from "./strikes";
import { gradeWith } from "./tone";
import { wallLamps } from "./wall-lamps";
import { Visibility } from "./visibility";
import { SpatialPipeline, FrameTimer } from "./upscale";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { NativeAA, Smaa, TemporalUpscale } from "./antialiasing";
import { EffectsPipeline, type EffectsOptions } from "./effects-pipeline";
import { weathered, weatherable } from "./weathered";
import { floorBounce, localReflection, probeStrength, siteLit, actorPools, reseedSite, stationLamps } from "./local-light";
import { barrelFires, flickerFires } from "./barrel-fire";
import { AdaptiveResolution, pixelRatio } from "./resolution";
import { graphics } from "./graphics";
import { checkpointPuddle } from "./puddle";
import { steamPlume } from "./steam";
import { Zones } from "./zones";
import { arenaRadius, stations, reactorFootprint, blocks, blocksFor, trees, yardPlan, openPlan, type Block, type YardPlan } from "./sim/yard";
import { Atmosphere, LOOKS } from "./atmosphere";
import { ChaseCamera } from "./camera";
import { floorRadius, floorState, groundMaterial, groundVariation, GroundMesh, Marks, marksSpan, pavingMap, trailMap } from "./ground";
import { scanArray, SCAN_LAYER } from "./scan-array";
import { frogMesh, landmark, setUsed, Signals, stir } from "./landmarks";
import { StaticProps } from "./static-props";
import { CONIFER_HEIGHT, conifer, GroundCover, lampPost, lamps, setPiece, vaultWalls, wires } from "./scenery";
import { facility } from "./facility";
import * as THREE from "three";
import { getConsoleFunction, setConsoleFunction } from "three";
import { watchGpuErrors } from "./gpu-errors";
import { reportError } from "./metrics";
import { GameRenderer } from "./game-renderer";
import { type MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { Fn, If, float, materialColor, normalWorld, positionGeometry, positionWorld, texture, vec2, shadow, smoothstep, uniform } from "three/tsl";
import { edgeLight, glow, halo, HitEffects, radioMast, showThrough } from "./effects";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CHALLENGE_BY_ID } from "./data/challenges";
import type { MapId } from "./data/maps";
import { finalStat } from "./math";
import type { GameState, Interact, Pickup } from "./sim/types";
import { DRAW_HOP, FINAL_RING, GIRTH, SPIT_WINDUP, STRIKE_WINDUP, lavaHot, terrainY, floorY, layoutMap } from "./sim/game";
import { chart } from "./sim/navigation";
import { rehearsal } from "./rehearsal";
import { propSurface, yardClutter, type Piece } from "./yard-props";
import { trails } from "./sim/trails";

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 0.013) * 43758.5453;
  return n - Math.floor(n);
}

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

function scaleToHeight(obj: THREE.Object3D, target: number): void {
  obj.scale.setScalar(1);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const h = box.max.y - box.min.y;
  if (h > 0.02) obj.scale.setScalar(target / h);
}

function plantOn(obj: THREE.Object3D, x: number, z: number, y: number): void {
  obj.position.set(x, y, z);
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(obj);
  if (Number.isFinite(box.min.y)) obj.position.y += y - box.min.y;
}

const graded = new WeakMap<THREE.Material, Map<number, THREE.Material>>();
/**
 * Darkens a prop for the night maps, and gives plain factor materials weathered PBR detail, wet on top under rain.
 * Props that share a material keep sharing the graded one.
 */
function nightGrade(obj: THREE.Object3D, amount = 0.42, wet = false): void {
  const key = amount + (wet ? 10 : 0);
  const dim = (raw: THREE.Material) => {
    let made = graded.get(raw);
    if (!made) graded.set(raw, made = new Map());
    let mat = made.get(key) as THREE.MeshStandardMaterial | undefined;
    if (mat) return mat;
    made.set(key, mat = raw.clone() as THREE.MeshStandardMaterial);
    if (!mat.color) return mat;
    mat.color.multiplyScalar(1 - amount * 0.72);
    mat.color.lerp(new THREE.Color(0x1c221c), amount * 0.42);
    if ("roughness" in mat) mat.roughness = Math.min(1, (mat.roughness ?? 0.7) + 0.12);
    if (mat.emissive) mat.emissive.multiplyScalar(1 - amount * 0.4);
    if (weatherable(mat)) {
      const worn = weathered(mat, wet);
      mat.dispose();
      made.set(key, worn);
      return worn;
    }
    return mat;
  };
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(dim) : dim(o.material);
  });
}

function scatter(seed: number, n: number): number {
  return hash2(n, n * 0.37, seed);
}

/** Stands in for the operator if his model never arrives. */
function standIn(): THREE.Object3D {
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.35, .8, 4, 8), new THREE.MeshStandardMaterial({ color: 0x3f4a30 }));
  body.position.y = .8;
  return body;
}

function setActorShadow(actor: THREE.Object3D, enabled: boolean) {
  actor.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    part.castShadow = enabled;
    if (enabled) part.layers.enable(ACTOR_SHADOW_LAYER);
    else part.layers.disable(ACTOR_SHADOW_LAYER);
  });
}

/** A stand-in for the precast barrier scan, shared by every run so it is never rebuilt. */
const BARRIER_HEIGHT = 1.05;
/** An emptied fuel drum, one per drum surface, so each run's drums share it. */
const DRAINED = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();
const barrierStand = new THREE.MeshLambertMaterial({ color: 0x55524b });

/**
 * How loot the magnet caught rides through the air: it pops up off the floor, sails in at chest height
 * and dips into the operator over the last few metres.
 */
function magnetFlight(p: Pickup, g: GameState): { lift: number; up: number; spin: number } {
  const t = p.drawn;
  if (t === undefined || t <= 0) return { lift: 0, up: 0, spin: 0 };
  const rise = Math.min(1, t / DRAW_HOP);
  const up = rise * (2 - rise);
  const near = Math.min(1, Math.hypot(p.x - g.px, p.z - g.pz) / 3.5);
  return { lift: up * (.25 + .95 * near), up, spin: t * t * 40 };
}
/** Which build of a map's shaders a run needs. Dead Air and old saves draw the authored Station 07 floor. */
const variant = (map: MapId, run?: GameState) => map === "yard" && run && !run.plan ? "yard authored" : map;

export class View {
  renderer: GameRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, 1, 0.12, 260);
  player: THREE.Group;
  private crowds = new Map<string, AnimatedCrowd>();
  /** A shorter triangle list for walkers in the distance. */
  private walkerLod?: Uint16Array;
  private fallbackEnemies: THREE.Mesh[] = [];
  private bosses?: BossRigs;
  private frogs = frogMesh();
  private shadows = new THREE.InstancedMesh(
    new THREE.CircleGeometry(.7, 14),
    new THREE.MeshBasicMaterial({ color: 0x050604, transparent: true, depthWrite: false, opacity: .29 }),
    550,
  );
  private shadowTransform = new THREE.Object3D();
  private actorShade = uniform(0);
  private bounce = uniform(new THREE.Color(0));
  private checkpointReflection = uniform(0);
  private labReflection = uniform(0);
  private multisample?: NativeAA;
  private smaa?: Smaa;
  private spatial?: SpatialPipeline;
  private post?: EffectsPipeline;
  private gpuTimer: FrameTimer;
  private compressed?: KTX2Loader;
  private temporal?: TemporalUpscale;
  private puddle = checkpointPuddle(floorState.rain, floorState.wetness);
  private wetness = .58;
  private aa: string | null;
  shamblerMat = new THREE.MeshStandardMaterial({
    color: 0x8aa35c,
    roughness: 0.75,
    emissive: 0x4a6230,
    emissiveIntensity: 0.7,
  });
  eliteMat = new THREE.MeshStandardMaterial({
    color: 0xc44838,
    roughness: 0.6,
    emissive: 0x5a1810,
    emissiveIntensity: 0.5,
  });
  private armory = new Armory(this.scene);
  private strikes = new Strikes(this.scene);
  private zones = new Zones(this.scene, this.armory);
  private tracers = new Tracers(this.scene, this.armory, this.strikes);
  private pickups = supplyBatches();
  private shardLight = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.36,1.36),
    new THREE.MeshBasicMaterial({ map:halo, color:0x249fff, transparent:true, depthWrite:false,
      blending:THREE.AdditiveBlending, opacity:.58, toneMapped:false }), 2048);
  private pickupMeshes = [...Object.values(this.pickups), this.shardLight];
  private pickupTransform = new THREE.Object3D();
  loot = new THREE.Group();
  interactMesh = new WeakMap<Interact, THREE.Object3D>();
  private relayRings = new Map<string, THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>>();
  horde = new THREE.Group();


  lamp: THREE.PointLight;
  fill: THREE.DirectionalLight;
  playerShadow: THREE.Mesh;
  /** The bright part of the ring at his feet: how much of a slide is left. */
  private slideRing: THREE.Mesh;
  skinColor = 0x3f4a30;
  hat?: HatDef;
  private perimeter = new AirPerimeter();
  world = new THREE.Group();
  private floor?: GroundMesh;
  private ground?: THREE.Mesh<THREE.BufferGeometry, MeshBasicNodeMaterial>;
  /** Made for one stage and freed with it. */
  private paint: (THREE.Texture | THREE.BufferGeometry | THREE.Material)[] = [];
  private atmosphere = new Atmosphere(this.scene, halo);
  private signals = new Signals();
  private cover = new GroundCover();
  vaultBuilt = false;
  private builtStage = 0;
  loader = new GLTFLoader();
  models: Record<string, THREE.Object3D> = {};
  groundMaps: Record<string, THREE.Texture> = {};
  operatorId = "scout";
  private rig?: Operator;
  /** Rejects when the browser cannot draw 3D at all. */
  readonly started: Promise<unknown>;
  private files = new Map<string, Promise<void>>();
  private arrived = new Set<string>();
  private kits = new Map<MapId, Promise<void>>();
  /** True while a run is on screen. Shaders are only built ahead of time when nobody is watching. */
  live = false;
  private preparedMap?: GameState;
  /** Maps whose shaders are built, by `variant`: Station 07's floor differs between generated and authored layouts. */
  private rehearsed = new Set<string>();
  private rehearsals: Promise<void> = Promise.resolve();
  private rehearsing = 0;
  private built = 0;
  debugTime?: number;
  animClock = performance.now();
  readonly chase = new ChaseCamera();
  private ride = carriage();
  private visibility?: Visibility;
  private coverBoxes: THREE.Box3[] = [];
  private props = new StaticProps();
  private fireGlows: THREE.Sprite[] = [];
  private scenery: { object: THREE.Object3D; box: THREE.Box3 }[] = [];
  private sight = new THREE.Ray();
  private frustum = new THREE.Frustum();
  private projection = new THREE.Matrix4();
  private forward = new THREE.Vector3();
  private enemyBounds = new THREE.Sphere();
  private hitPoint = new THREE.Vector3();
  private occlusionBox = new THREE.Box3();
  private faded = new WeakMap<THREE.Material, THREE.Material>();
  private adaptive = new AdaptiveResolution();
  private wiped = false;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  private outerSun = new THREE.DirectionalLight();
  private outerShade = uniform(0);
  private lastHp = 0;
  private lastXp = 0;
  private lastSlam = 0;
  private falls = new Falls();
  /** Below 1 while a boss goes down. The game loop slows by the same amount. */
  slowed = 1;
  /** Seconds the picture has run on since the run ended, so the last blow plays out. */
  private after = 0;
  private gait = new WeakMap<GameState["enemies"][number], {x:number;z:number;distance:number;speed:number;swinging:boolean;swungAt:number}>();
  private effects = new HitEffects(this.scene);
  /** Each enemy's health last frame, and when it last lit up. */
  private struck = new WeakMap<GameState["enemies"][number], { hp: number; at: number }>();

  constructor(canvas: HTMLCanvasElement) {
    const params = new URLSearchParams(location.search);
    this.aa = params.get("aa");
    // These identity parents never move. Rebuilding them forces every static
    // descendant to recompute its world matrix, even with local updates off.
    this.scene.matrixAutoUpdate = this.world.matrixAutoUpdate = false;
    this.renderer = new GameRenderer(canvas, params.get("renderer"));
    // Each kind of GPU failure is reported once, as the opt-in "graphics" error code.
    watchGpuErrors(this.renderer, { get: getConsoleFunction, set: setConsoleFunction }, () => reportError("graphics"));
    this.gpuTimer = new FrameTimer(this.renderer);
    gradeWith(this.renderer, 1.44);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.player = new THREE.Group();
    this.scene.add(this.player, this.ride.trolley);
    this.playerShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.72, 18),
      new THREE.MeshBasicMaterial({ color: 0x031416, transparent: true, opacity: 0.52 }),
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    const marker = (width: number, opacity: number) => new THREE.Mesh(new THREE.RingGeometry(.79 - width, .79 + width, 48, 1, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff943b, depthWrite:false, blending:THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity }));
    this.playerShadow.add(marker(.066, .095), marker(.009, .39), this.slideRing = marker(.026, 1));
    this.scene.add(this.playerShadow);
    for (const mesh of this.pickupMeshes) {
      mesh.frustumCulled = false;
      mesh.count = 0;
    }
    this.shadows.frustumCulled = false;
    this.shadows.count = 0;
    this.scene.add(this.perimeter.mesh, this.shadows, this.horde, ...this.pickupMeshes, this.loot, this.world, this.signals.mesh, this.cover.group, this.frogs);
    this.hemi = new THREE.HemisphereLight(0x9aa494, 0x2a241c, 0.88);
    this.sun = new THREE.DirectionalLight(0xd0d4c8, 1.28);
    this.sun.position.set(18, 28, 8);
    const shadowCamera = this.sun.shadow.camera;
    Object.assign(shadowCamera, { left: -9, right: 9, top: 9, bottom: -9, near: .5, far: 68 });
    this.sun.shadow.mapSize.set(512, 512);
    this.sun.shadow.camera.layers.set(ACTOR_SHADOW_LAYER);
    this.sun.shadow.normalBias = .045;
    this.sun.shadow.bias = -.00025;
    this.sun.shadow.autoUpdate = false;
    this.outerSun.target = this.sun.target;
    const outer = this.outerSun.shadow;
    Object.assign(outer.camera, { left: -21, right: 21, top: 21, bottom: -21, near: .5, far: 94 });
    outer.camera.layers.set(ACTOR_SHADOW_LAYER);
    outer.mapSize.set(512, 512);
    outer.normalBias = .09;
    outer.bias = -.0004;
    outer.autoUpdate = false;
    this.lamp = new THREE.PointLight(0xffc878, 6.2, 22);
    this.fill = new THREE.DirectionalLight(0x91cfff, 1.12);
    this.fill.target = this.sun.target;
    this.fill.position.set(-10, 16, -14);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.lamp, this.fill);
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.started = this.renderer.init();
    this.started.catch(() => { /* deploy() reports it */ });
  }

  /** How hard it is raining, or how thick the sand is, from 0 to 1. */
  get qualityScale(){return this.renderScale();}
  get gpuMilliseconds() { return this.gpuTimer.ms ?? 0; }
  get weather() { return this.atmosphere.weather; }

  /** False while any map is still using the scene to build its shaders. */
  isReady(map: MapId, run?: GameState): boolean {
    return this.rehearsed.has(variant(map, run)) && !this.rehearsing;
  }

  /** How far along a map is, from 0 to 1: mostly its files, then its shaders. */
  progress(map: MapId): number {
    const wanted = this.wanted(map);
    return wanted.filter(({ file }) => this.arrived.has(file)).length / wanted.length * .7 + this.built * .3;
  }

  private wanted(map: MapId): { file: string; get: () => Promise<void> }[] {
    const { models, ground } = KIT[map];
    return [
      { file: DISTANT_WALKER, get: async () => {
        this.walkerLod = await fetch(DISTANT_WALKER).then(async r => r.ok ? new Uint16Array(await r.arrayBuffer()) : undefined).catch(() => undefined);
      } },
      ...[...CORE, ...models].map((name) => ({ file: modelFile(name), get: () => this.fetchModel(name) })),
      ...ground.map((name) => ({ file: groundFile(name), get: () => this.fetchGround(name) })),
    ];
  }

  /**
   * Fetches what a map still needs, so it can be called again at no cost. Rejects if a file is lost after a retry.
   * `partial` goes ahead without whatever is missing.
   */
  preload(map: MapId, partial = false): Promise<void> {
    let kit = this.kits.get(map);
    if (!kit || partial) {
      kit = this.gather(map, partial);
      this.kits.set(map, kit);
      kit.catch(() => { if (this.kits.get(map) === kit) this.kits.delete(map); });
    }
    return kit;
  }

  async prepare(map: MapId, partial = false, current = () => true, run?: GameState): Promise<void> {
    await this.preload(map, partial);
    const job = this.rehearsals.then(async () => {
      if (!current() || this.live || this.rehearsed.has(variant(map, run))) return;
      this.mountOperator();
      await this.prepareBodies(map,current);
      await this.rehearse(map,current,run);
    });
    this.rehearsals = job.catch(() => {});
    await job;
  }

  /** Compile combat materials without submitting a throwaway frame to the GPU. */
  private async rehearse(map: MapId, current: () => boolean, run: GameState | undefined): Promise<void> {
    if (!current() || this.live || this.rehearsed.has(variant(map, run))) return;
    this.rehearsing++;
    try {
      // Chart the routes round the destination's own layout, which the scenes below lay out again at the end.
      if (run) layoutMap(run);
      for (const girth of Object.values(GIRTH)) {
        chart(map, girth);
        await pause(0);
        if (!current()) return;
        if (map !== "fog") chart(map, girth, FINAL_RING);
      }
      // Rehearse on the destination's seed, so the throwaway run lays out the same cover and the charts above stay valid.
      const scenes = rehearsal(map, this.operatorId, run?.seed);
      // Finish on the destination so its terrain and materials survive compilation.
      if (run && !run.inVault) scenes.reverse();
      for (const [i, g] of scenes.entries()) {
        if (!current()) return;
        const destination = run && run.inVault === g.inVault ? run : undefined;
        if (destination) {
          g.stage = destination.stage;
          g.seed = destination.seed;
          g.cover = destination.cover;
          g.plan = destination.plan;
        }
        this.buildMap(destination ?? g);
        this.pose(g);
        // Match the actual render target and MRT layout so the first frame reuses these pipelines.
        const post = this.effectsPipeline(preferences.economy ? "adaptive" : this.antialiasMode());
        this.built = (i + .1) / scenes.length;
        const compiled = post ? post.compileScene(this.renderer) : this.renderer.compileAsync(this.scene, this.camera, null, ({ loaded, total }) => {
          this.built = (i + loaded / Math.max(1, total)) / scenes.length;
        });
        // A driver that never answers must not lock the player out.
        await Promise.race([compiled, pause(9000)]);
        if (!current()) return;
        this.preparedMap = destination;
      }
    } catch (error) {
      console.warn("Shaders will be built during play instead.", error);
    } finally {
      this.built = 0;
      this.rehearsing--;
      if (current()) this.rehearsed.add(variant(map, run));
    }
  }

  private async gather(map: MapId, partial: boolean): Promise<void> {
    const files = Promise.allSettled(this.wanted(map).map(({ file, get }) => {
      let wait = this.files.get(file);
      if (!wait) {
        wait = get().catch(() => pause(700).then(get)).then(() => { this.arrived.add(file); });
        this.files.set(file, wait);
        wait.catch(() => this.files.delete(file));
      }
      return wait;
    }));
    await this.started;
    const results = await files;
    const lost = results.filter((r) => r.status === "rejected").length;
    if (lost && !partial) throw new Error(`${lost} file${lost > 1 ? "s" : ""} did not arrive.`);
  }

  private async prepareBodies(map: MapId, current: () => boolean) {
    for (const name of [...CORE, ...KIT[map].models]) {
      if (!GAITS[name] || this.crowds.has(name) || !this.models[name]) continue;
      // Baking poses takes a while on a phone. A pause between bodies keeps the menu alive.
      await pause(0);
      if (!current()) return;
      this.addCrowd(name);
    }
    await this.addVariants(map,current);
    if (!current()) return;
    if (this.models.trooper) {
      this.bosses ??= new BossRigs(this.horde, () => cloneRig(this.models.trooper));
      this.bosses.warm(expectedLooks(map));
    }
    if (!this.crowds.has("zombie") && !this.fallbackEnemies.length) {
      const capsule = new THREE.CapsuleGeometry(.34, .78, 3, 6);
      for (let i = 0; i < 180; i++) {
        const mesh = new THREE.Mesh(capsule, this.shamblerMat);
        mesh.visible = false;
        this.horde.add(mesh);
        this.fallbackEnemies.push(mesh);
      }
    }
  }

  private async fetchModel(name: string): Promise<void> {
    const { scene, animations } = await this.loader.loadAsync(modelFile(name));
    const heights: Record<string, number> = { trooper: 1.82, zombie: 1.78, ghost: 1.72, mummy: 1.72, scorpion: .78, zribcage: .72 };
    scene.userData.clips = animations;
    if (name === "trooper") scene.traverse(part => {
      if (part instanceof THREE.SkinnedMesh) part.geometry = sculptSurface(part.geometry);
    });
    // The source model is a round toy. Low and long, it reads as something that hunts.
    if (name === "scorpion") scene.scale.set(1.2, .74, 1.38);
    if (heights[name]) {
      scene.updateMatrixWorld(true);
      const { min, max } = new THREE.Box3().setFromObject(scene);
      scene.userData.fit = max.y - min.y > .05 ? heights[name] / (max.y - min.y) : 1;
    }
    this.models[name] = scene;
  }

  private async fetchGround(name: string): Promise<void> {
    const file = groundFile(name);
    let map: THREE.Texture | undefined;
    const compressed = compressedGround(name);
    if (compressed) await this.started;
    if (compressed && ["bc", "astc", "etc2", "s3tc"].some(format => this.renderer.hasFeature("texture-compression-" + format))) {
      this.compressed ??= new KTX2Loader().setWorkerLimit(2).detectSupport(this.renderer);
      try {
        map = await this.compressed.loadAsync(file.replace(".webp", ".ktx2"));
      } catch {
        // A blocked worker or WASM module should not prevent map loading.
      }
    }
    map ??= await new THREE.TextureLoader().loadAsync(file);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    // Normals, occlusion and height are data, not colour.
    map.colorSpace = name.endsWith("-relief") ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    map.anisotropy = this.groundAnisotropy();
    this.groundMaps[name] = map;
  }

  /** The six floor scans as two array textures, packed once. They stay in `groundMaps` so resizing updates their anisotropy. */
  private scanArrays() {
    const maps = this.groundMaps, layers = Object.keys(SCAN_LAYER);
    const pack = (kind: "albedo" | "relief") => {
      const key = `scan-${kind}`;
      if (!maps[key]) {
        const packed = scanArray(layers.map(name => maps[`${name}-${kind}`]), kind === "albedo" ? THREE.SRGBColorSpace : THREE.NoColorSpace, `Station 07 floor ${kind}`);
        packed.anisotropy = this.groundAnisotropy();
        maps[key] = packed;
      }
      return maps[key] as THREE.DataArrayTexture;
    };
    return { albedo: pack("albedo"), relief: pack("relief") };
  }

  private groundAnisotropy() {
    // Keep the sampler stable across scale changes to avoid reuploading every terrain scan.
    if (graphics.aa === "off" && graphics.resolution === "adaptive") return 2;
    if (preferences.economy || graphics.resolution === "reduced") return 2;
    return graphics.resolution === "full" ? 8 : 4;
  }

  private addCrowd(name: string): void {
    const body = this.models[name];
    const clip = THREE.AnimationClip.findByName(body.userData.clips, GAITS[name]);
    if (!clip) return;
    this.crowds.set(name, name === "ghost" ? wraith(this.horde, body, clip) : name === "zombie" ? walker(this.horde, body, clip, this.walkerLod)
      : new AnimatedCrowd(this.horde, name, body, clip));
  }

  private async addVariants(map: MapId, current: () => boolean): Promise<void> {
    const body = this.models.zombie;
    const clip = body && THREE.AnimationClip.findByName(body.userData.clips, GAITS.zombie);
    if (!clip) return;
    for (const name of VARIANTS[map]) {
      if (this.crowds.has(name)) continue;
      await pause(0);
      if (!current()) return;
      this.crowds.set(name, BUILT[name](this.horde, body, clip, this.walkerLod));
    }
  }

  private dyedMap?: THREE.Texture;

  setOperator(id: string, skin = 0x3f4a30, hat?: HatDef): void {
    this.skinColor = skin;
    this.hat = hat;
    this.operatorId = id;
    this.mountOperator();
  }

  mountOperator(): void {
    this.player.traverse((part) => {
      if (part instanceof THREE.Mesh) (part.material as THREE.Material).dispose();
      if (part instanceof THREE.SkinnedMesh) { part.skeleton.dispose(); part.geometry.dispose(); }
    });
    this.dyedMap?.dispose();
    this.dyedMap = undefined;
    this.player.clear();
    this.rig = undefined;
    if (!this.models.trooper) {
      const body = standIn();
      setActorShadow(body, true);
      this.player.add(body);
      return;
    }
    const body = cloneRig(this.models.trooper);
    body.visible = true;
    fitOperator(body,this.operatorId);
    this.rig = new Operator(body);
    outfit(body,false,this.operatorId,!!this.hat);
    this.player.add(body);
    this.dress(this.skinColor, this.hat);
    setActorShadow(this.player, true);
    showThrough(body);
  }

  private dress(skin: number, hat?: HatDef): void {
    this.player.traverse(part => {
      if (part instanceof THREE.SkinnedMesh && part.material.map) {
        part.material.map = this.dyedMap ??= uniformMap(part.material.map, skin, this.operatorId);
      }
      if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial) {
        const material = edgeLight(part.material, new THREE.Color().setRGB(.24,.31,.45), .28);
        // Bind-space strokes stay on the fabric as the skeleton bends.
        const clothUV = positionGeometry.xy.add(positionGeometry.z.mul(vec2(.52,.76)));
        const wash = texture(brushMap(),clothUV.mul(1.7)).r;
        material.colorNode = materialColor.mul(wash.mul(.78).add(.63));
        const underside = normalWorld.y.oneMinus().mul(.5);
        material.emissiveNode = (material.emissiveNode as Node<"vec3">)
          .add(this.bounce.mul(underside).mul(materialColor.rgb.sqrt()))
          .add(actorPools(normalWorld.y).mul(materialColor.rgb).mul(.8));
        if (part.name === "IssueHelmet") {
          const base = material.emissiveNode as Node<"vec3">;
          material.emissiveNode = Fn(() => {
            const light = base.toVar();
            If(this.checkpointReflection.greaterThan(0), () => {
              light.addAssign(localReflection(false, normalWorld, 2.4).mul(this.checkpointReflection).mul(.094));
            }).ElseIf(this.labReflection.greaterThan(0), () => {
              light.addAssign(localReflection(true, normalWorld, 2.4).mul(.094));
            });
            return light;
          })();
        }
        part.material = material;
      }
    });
    if (!hat) return;
    const mesh = makeHat(hat);
    mesh.renderOrder = 2;
    (this.player.getObjectByName("Head") ?? this.player).add(mesh);
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ratio = pixelRatio(w, h, window.devicePixelRatio, graphics.resolution, this.adaptive.scale,
      preferences.economy, ["temporal","fsr"].includes(this.antialiasMode()));
    this.gpuTimer.reset();
    this.renderer.setDrawingBufferSize(w, h, ratio);
    const anisotropy = this.groundAnisotropy();
    for (const map of Object.values(this.groundMaps)) {
      if (map.anisotropy === anisotropy) continue;
      map.anisotropy = anisotropy;
      map.needsUpdate = true;
    }
    this.wiped = true;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  private antialiasMode() { return this.aa === "temporal" || this.aa === "smaa" || this.aa === "native" ? this.aa : graphics.aa; }

  private renderScale() {
    if (preferences.economy || graphics.resolution === "adaptive") return this.adaptive.scale;
    return graphics.resolution === "reduced" ? .75 : 1;
  }

  enterMap(g: GameState): void {
    if (this.preparedMap === g) this.resetRunVisuals(g);
    else this.buildMap(g);
    this.preparedMap = undefined;
  }

  private resetRunVisuals(g: GameState) {
    this.temporal?.dispose();
    this.temporal = undefined;
    this.wetness = .76;
    this.chase.snap();
    this.falls.clear();
    this.effects.clear();
    this.lastHp = g.hp;
    this.lastXp = g.xpGained;
    this.lastSlam = g.impact?.at ?? 0;
    while (this.loot.children.length) this.loot.remove(this.loot.children[0]);
    for (const ring of this.relayRings.values()) for (const part of [ring, ...ring.children as typeof ring[]]) {
      part.geometry.dispose();
      part.material.dispose();
    }
    this.relayRings.clear();
    this.interactMesh = new WeakMap();
  }

  buildMap(g: GameState): void {
    this.preparedMap = undefined;
    layoutMap(g);
    const height = (x: number, z: number) => g.inVault ? 0 : terrainY(g, x, z);
    const floorY = height(g.px, g.pz);
    const look = this.atmosphere.set(g.inVault ? "crypt" : g.map, height, !!(g.challenge && CHALLENGE_BY_ID[g.challenge]?.blind), g.inVault && g.map === "yard");
    this.hemi.color.setHex(look.sky);
    this.hemi.groundColor.setHex(look.earth);
    this.hemi.intensity = look.ambient;
    this.sun.color.setHex(look.sun);
    this.sun.intensity = look.sunPower;
    this.fill.color.setHex(look.fill);
    this.fill.intensity = look.fillPower;
    this.lamp.color.setHex(look.lamp);
    this.lamp.intensity = look.lampPower;
    this.lamp.distance = look.lampReach;
    if (g.inVault && g.map === "yard") {
      // The research lab runs on emergency power: the vats and alarm lamps carry the room, the ceiling barely does.
      this.hemi.intensity *= .5;
      this.sun.intensity *= .45;
      this.fill.intensity *= .6;
    }
    this.fill.position.set(g.px - 10, floorY + 16, g.pz - 14);
    this.resetRunVisuals(g);
    siteLit.value = !g.inVault && g.map === "yard" ? 1 : 0;
    if (g.map === "yard") reseedSite(g.seed);
    this.visibility?.dispose();
    this.visibility = undefined;
    this.props.clear();
    this.fireGlows = [];
    this.scenery.length = 0;
    this.ground?.geometry.dispose();
    this.ground?.material.dispose();
    for (const map of this.paint) map.dispose();
    this.paint.length = 0;
    while (this.world.children.length) this.world.remove(this.world.children[0]);
    this.vaultBuilt = g.inVault;
    this.builtStage = g.stage;
    const floor = this.floor = new GroundMesh(floorRadius(g.map, g.inVault, this.atmosphere.depth),
      height, g.inVault ? 4 : g.map === "yard" ? 20.4 : g.map === "dune" ? 17 : 11);
    const { position, normal } = floor.geometry.attributes;
    // The sun, sky and fill directions stay fixed throughout a stage.
    const colors = new Float32Array(position.count * 3);
    const key = new THREE.Vector3(...look.sunFrom).normalize();
    const fill = new THREE.Vector3(-10,16,-14).normalize();
    const n = new THREE.Vector3(), light = new THREE.Color(), contribution = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const t = Math.max(0, Math.min(1, (position.getY(i) + 5.4) / 10.8));
      const shade = g.inVault ? 0.96 : 0.62 + t * 0.52;
      n.fromBufferAttribute(normal,i);
      light.copy(this.hemi.groundColor).lerp(this.hemi.color,.5+.5*n.y).multiplyScalar(this.hemi.intensity);
      light.add(contribution.copy(this.sun.color).multiplyScalar(Math.max(0,n.dot(key))*this.sun.intensity));
      light.add(contribution.copy(this.fill.color).multiplyScalar(Math.max(0,n.dot(fill))*this.fill.intensity));
      light.multiplyScalar(shade/Math.PI).toArray(colors,i*3);
    }
    if (!g.inVault) floor.bakeOcclusion(blocksFor(g.map), colors);
    floor.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    if (g.inVault) this.world.add(...(g.map==="yard" ? [...labWalls(), ...labDress(), this.labSteam] : vaultWalls()));
    else this.raiseRim(g);
    const marks = new Marks(g.inVault && g.map==="yard" ? 32 : marksSpan(g.map));
    if(g.inVault && g.map==="yard") labMarkings(marks.c);
    const plan = g.map === "yard" ? yardPlan() : null;
    if (!g.inVault && plan) this.buildGeneratedYard(g, marks, plan);
    else if (!g.inVault && g.map === "yard") this.buildYard(g, marks);
    else if (!g.inVault) {
      this.buildLayoutProps(g);
      this.markOpenGround(g, marks);
    }
    const stamp = marks.texture();
    const posts = g.inVault ? [] : lamps(g.map).filter(({ x, z }) => g.interact.every((it) => Math.hypot(it.x - x, it.z - z) > 2.4));
    for (const lamp of posts) {
      this.world.add(this.props.add(lampPost(g.map, lamp, height(lamp.x, lamp.z) - .06)));
      if (!lamp.from || !posts.includes(lamp.from)) continue;
      const line = wires(lamp.from, lamp, height);
      this.paint.push(line.geometry);
      this.world.add(line);
    }
    const trails = !g.inVault ? trailMap(g.map, g.seed, posts) : undefined;
    this.paint.push(stamp, ...trails ? [trails] : []);
    const photo = this.groundMaps[g.map === "yard" ? "asphalt" : g.map] ?? null;
    const scans = this.groundMaps;
    const detail = g.map === "yard" && GROUND_SCANS.every(name => scans[name])
      ? { ...this.scanArrays(), variation: groundVariation(g.seed) }
      : undefined;
    floorState.seed.value.set((g.seed * .6180339) % 1, (g.seed * .4142135) % 1);
    if (detail) this.paint.push(detail.variation);
    const shadowMap = shadow(this.sun);
    const outerMap = shadow(this.outerSun);
    const center = uniform(this.sun.target.position);
    const actorShadow = Fn(() => {
      const factor = float(1).toVar();
      const distance = positionWorld.xz.sub(center.xz).length();
      If(this.actorShade.greaterThan(0).and(distance.lessThan(8.5)), () => {
        const fade = smoothstep(5.5, 8.5, distance).oneMinus();
        factor.subAssign((shadowMap as unknown as Node<"vec3">).r.oneMinus().mul(this.actorShade).mul(fade));
      });
      If(this.outerShade.greaterThan(0).and(distance.greaterThan(5.5)).and(distance.lessThan(19)), () => {
        const fade = smoothstep(5.5, 8.5, distance).mul(smoothstep(15, 19, distance).oneMinus());
        factor.subAssign((outerMap as unknown as Node<"vec3">).r.oneMinus().mul(this.outerShade).mul(fade));
      });
      return factor;
    })();
    const paving = plan && !g.inVault
      ? pavingMap(plan.roads, [...plan.compounds, ...plan.stations.map(({ x, z }) => ({ x, z, hw: 15, hd: 9 }))])
      : undefined;
    if (paving) this.paint.push(paving);
    this.ground = new THREE.Mesh(floor.geometry, groundMaterial(g.map, g.inVault, photo,
      { lamp: this.lamp, marks: stamp, trails, cover: this.groundMaps.yard, haze: new THREE.Color(look.haze), actorShadow, detail, paving }));
    this.ground.material.addEventListener("dispose", () => { shadowMap.dispose(); outerMap.dispose(); });
    this.ground.userData.camSkip = true;
    // Let opaque scenery occlude the expensive terrain shader before drawing the sky.
    this.ground.renderOrder = .5;
    this.ground.frustumCulled = false;
    this.world.add(this.ground);
    this.cover.build(g.inVault ? "crypt" : g.map, g.seed, height);
    for (const object of this.world.children) {
      if (object.userData.camSkip) continue;
      object.updateMatrixWorld(true);
      object.traverse(node => { node.matrixAutoUpdate = false; });
      this.scenery.push({ object, box: new THREE.Box3().setFromObject(object) });
    }
    this.props.build(this.world);
  }

  private floodlights = [-1,1].flatMap(side => {
    const lights = [glow(0xff6d21,4.25,.4), glow(0xff973e,1.91,.92), glow(0xfff0cc,1.06,1)];
    for (const light of lights) light.position.set(side*4.68,6.51,10.55);
    return [...lights, floodBeam(side)];
  });
  private dish = receiver();
  private stack = coolingStack();
  private reactor = rupturedCoil();
  private mast = radioMast();
  private steam = [steamPlume(77, STACK_RIM, -88, false), steamPlume(99, STACK_RIM, -88, false)];
  private labSteam = steamPlume(-3.15, .55, 8.3, true);
  private lamps = [searchlight(-9, 29), searchlight(9, 29), searchlight(-108, 24), searchlight(-108, -24)];
  /** Searchlights on a generated station's cable towers, made as the towers need them. */
  private towerLights: THREE.Group[] = [];
  private sirens = [sirenBeacon(-6.2, 14.6), sirenBeacon(6.2, 14.6), sirenBeacon(-72.4, 4.8), sirenBeacon(-86.2, -18.6)];

  /** The wall around an open map. Each segment is stretched to meet the next. */
  private raiseRim(g: GameState): void {
    const { map } = g;
    const main = map === "dune" ? this.models.dune_sandbag : map === "fog" ? this.models.fog_fence : this.models.yard_barricade;
    const ring = arenaRadius(map) + 2;
    const count = Math.max(48, Math.ceil((Math.PI * 2 * ring) / 6.2));
    const want = ((Math.PI * 2 * ring) / count) * 1.08;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2, x = Math.cos(a) * ring, z = Math.sin(a) * ring;
      const source = map === "dune" && i % 3 === 2 ? this.models.dune_barrier ?? main : main;
      if (!source) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(want, 3.4, 1.1), new THREE.MeshLambertMaterial({ color: 0x3a3428 }));
        wall.position.set(x, terrainY(g, x, z) + 1.7, z);
        wall.rotation.y = a + Math.PI / 2;
        this.world.add(wall);
        continue;
      }
      const wall = source.clone(true);
      scaleToHeight(wall, map === "dune" ? 1.35 : map === "fog" ? 2.3 : 2.8);
      wall.updateWorldMatrix(true, true);
      const size = new THREE.Box3().setFromObject(wall).getSize(new THREE.Vector3());
      const alongX = size.x >= size.z, span = Math.max(size.x, size.z);
      if (span > .05) wall.scale[alongX ? "x" : "z"] *= want / span;
      wall.rotation.y = alongX ? a + Math.PI / 2 : a;
      plantOn(wall, x, z, terrainY(g, x, z));
      nightGrade(wall, map === "fog" ? .62 : .48, map === "yard");
      this.world.add(wall);
    }
  }

  /** Sits a set piece on the slope: walls follow the ground, wrecks lean with it, and buildings stand plumb. */
  private placePiece(g: GameState, b: Block): THREE.Mesh | undefined {
    const piece = setPiece(b, g.map);
    if (!piece) return;
    const ground = (x: number, z: number) => terrainY(g, x, z);
    if (b.kind === "adobe" || b.kind === "nave") {
      piece.geometry = piece.geometry.clone();
      this.paint.push(piece.geometry);
      const { position } = piece.geometry.attributes;
      for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + ground(b.x + position.getX(i), b.z + position.getZ(i)) - .05);
      piece.geometry.computeBoundingBox();
      piece.position.set(b.x, 0, b.z);
    } else if (["hull", "wing", "truck", "slab", "tent", "crates"].includes(b.kind)) {
      const w = b.width / 2, d = b.depth / 2;
      const lean = new THREE.Vector3((ground(b.x - w, b.z) - ground(b.x + w, b.z)) / b.width, 1, (ground(b.x, b.z - d) - ground(b.x, b.z + d)) / b.depth);
      piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean.normalize());
      piece.position.set(b.x, (ground(b.x - w, b.z) + ground(b.x + w, b.z) + ground(b.x, b.z - d) + ground(b.x, b.z + d)) / 4 - .08, b.z);
    } else {
      let low = ground(b.x, b.z);
      for (const i of [-.5, .5]) for (const j of [-.5, .5]) low = Math.min(low, ground(b.x + i * b.width, b.z + j * b.depth));
      piece.position.set(b.x, low - .05, b.z);
    }
    this.world.add(piece);
    return piece;
  }

  private buildLayoutProps(g: GameState): void {
    const night = g.map === "fog" ? 0.5 : 0.42;
    const placeOne = (name: string, x: number, z: number, height: number, yaw = 0, grade = night) => {
      const src = this.models[name];
      if (!src) return;
      const obj = src.clone(true);
      scaleToHeight(obj, height);
      obj.rotation.y = yaw;
      plantOn(obj, x, z, terrainY(g, x, z) - 0.04);
      nightGrade(obj, grade, g.map === "yard");
      this.world.add(obj);
    };
    const tile = (name: string, b: Block, height: number) => {
      const src = this.models[name];
      if (!src) return;
      const alongX = b.width >= b.depth;
      const len = alongX ? b.width : b.depth;
      const probe = src.clone(true);
      scaleToHeight(probe, height);
      probe.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(probe).getSize(new THREE.Vector3());
      const segLen = Math.max(0.5, size.x);
      const n = Math.max(1, Math.round(len / segLen));
      for (let i = 0; i < n; i++) {
        const t = ((i + .5)/n - .5) * len;
        const obj = src.clone(true);
        scaleToHeight(obj, height);
        obj.scale.x *= len / (n * segLen);
        obj.rotation.y = alongX ? 0 : Math.PI / 2;
        const x = alongX ? b.x + t : b.x;
        const z = alongX ? b.z : b.z + t;
        plantOn(obj, x, z, terrainY(g, x, z) - 0.04);
        nightGrade(obj, night, g.map === "yard");
        this.world.add(obj);
      }
    };
    let i = 0;
    for (const b of blocksFor(g.map)) {
      i++;
      switch (b.kind) {
        case "sandbag": tile("dune_sandbag", b, 1.35); break;
        case "fence": tile("fog_fence", b, 2.3); break;
        case "grave": placeOne("fog_gravecluster", b.x, b.z, 1.25, i * 0.7); break;
        case "cactus": placeOne("dune_cactus", b.x, b.z, 2.3, i * 1.3); break;
        case "stone": placeOne("rubble", b.x, b.z, 0.95, i * 0.9); break;
        case "pine": placeOne("fog_deadpine", b.x, b.z, 4.6, i * 1.1); break;
        case "arch": case "prop": case "barrier": break; // these stand under the landmarks below
        default: {
          const piece = this.placePiece(g, b);
          // A generated map's pieces are rebuilt with each new layout.
          if (piece && openPlan(g.map)) this.paint.push(piece.geometry);
        }
      }
    }
    const open = openPlan(g.map);
    if (open) for (const m of open.models) placeOne(m.name, m.x, m.z, m.height, m.yaw, m.name === "fog_cryptdoor" ? .45 : night);
    else if (g.map === "dune") {
      placeOne("dune_aqueduct", -24, 24, 4.7);
      placeOne("watertower", 18, -22, 9.2);
    }
    else if (g.map === "fog") placeOne("fog_cryptdoor", 11, -6, 4.0, -2.5, 0.45);
  }

  private markOpenGround(g: GameState, marks: Marks): void {
    const { c } = marks;
    const dust = g.map === "dune";
    // Contact shade around every solid, and wheel ruts down the main tracks.
    for (const b of blocksFor(g.map)) {
      const reach = Math.max(b.width, b.depth) / 2 + 1.6;
      if (b.kind === "sandbag" || b.kind === "fence") {
        c.fillStyle = dust ? "#1d120866" : "#060c0d70";
        c.fillRect(b.x - b.width / 2 - .4, b.z - b.depth / 2 - .5, b.width + .8, b.depth + 1);
      } else marks.pool(b.x, b.z, reach, dust ? "#1d1208e0" : "#050a0bdc");
    }
    if (dust) for (const { half, points } of trails.dune) for (const side of [-.72, .72]) {
      const rut = points.map(([x, z], i): [number, number] => {
        const [ax, az] = points[Math.max(0, i - 1)], [bx, bz] = points[Math.min(points.length - 1, i + 1)];
        const len = Math.hypot(bx - ax, bz - az) || 1;
        return [x - (bz - az) / len * side * half * .55, z + (bx - ax) / len * side * half * .55];
      });
      marks.line(rut, .42, "#2a1a0c57");
    }
    for (let i = 0; i < 90; i++) {
      const a = i * 2.39996, r = 8 + Math.sqrt(scatter(g.seed, i + 430)) * (arenaRadius(g.map) - 12);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      marks.pool(x, z, .8 + scatter(g.seed, i + 71) * 1.6, dust ? "#3c0d07a8" : "#2d0709b8");
      c.fillStyle = dust ? "#3a0b06a0" : "#2c0608b0";
      for (let j = 0; j < 9; j++) {
        const d = scatter(g.seed, i * 9 + j + 900), turn = j * 2.39;
        c.beginPath();
        c.arc(x + Math.cos(turn) * d * 2.1, z + Math.sin(turn) * d * 1.5, .05 + (1 - d) * .15, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (const it of g.interact) {
      if (it.kind === "charge") marks.pool(it.x, it.z, 4, "#09988acc");
      if (it.kind === "bossportal") marks.pool(it.x, it.z, 5.5, "#7a1408c4");
    }
  }

  /** A photoscanned prop on the ground, near and far models paired, with its contact shadow. */
  private scanPiece(g: GameState, p: Piece, pool: Marks["pool"]) {
    const src = this.models[`ph/${p.name}`];
    if (!src) return;
    src.updateMatrixWorld(true);
    // The far model keeps the near one's primitives in order, so the two pair up by position in the tree.
    const far: THREE.BufferGeometry[] = [];
    this.models[`ph/${p.name}-far`]?.traverse(child => { if (child instanceof THREE.Mesh) far.push(child.geometry); });
    let part = 0;
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.roll ?? 0, p.yaw, 0, "YXZ"));
    const placed = new THREE.Matrix4().compose(new THREE.Vector3(p.x, terrainY(g, p.x, p.z) + (p.y ?? 0) - .02, p.z), turn, new THREE.Vector3(1, 1, 1));
    const local = new THREE.Matrix4();
    src.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      const mesh = new THREE.Mesh(child.geometry, propSurface(child.material));
      if (far[part]) mesh.userData.distant = far[part];
      part++;
      local.multiplyMatrices(placed, child.matrixWorld).decompose(mesh.position, mesh.quaternion, mesh.scale);
      this.world.add(this.props.add(mesh));
    });
    if (!p.y) pool(p.x, p.z, p.name === "barrier_concrete" ? 1.6 : .9, "#010512b8");
  }

  /** Precast sections end to end along a barrier run, each set a little off true, as a crane dropped them. */
  private barrierRun(g: GameState, block: Block, marks: Marks) {
    const pool = marks.pool.bind(marks);
    const alongX = block.width > block.depth, length = Math.max(block.width, block.depth), n = Math.round(length / 1.6);
    for (let k = 0; k < n; k++) {
      const t = ((k + .5) / n - .5) * length, wobble = Math.sin(block.x * 3.1 + block.z * 1.7 + k * 2.3);
      const x = alongX ? block.x + t : block.x + wobble * .05, z = alongX ? block.z + wobble * .05 : block.z + t;
      this.scanPiece(g, { name: "barrier_concrete", x, z, yaw: (alongX ? 0 : Math.PI / 2) + wobble * .04 + (k % 2) * Math.PI }, pool);
    }
    if (!this.models["ph/barrier_concrete"]) {
      // The scan did not load, but the barrier still stops bodies and shots, so it must still be seen.
      const box = new THREE.BoxGeometry(block.width, BARRIER_HEIGHT, block.depth);
      this.paint.push(box);
      const slab = new THREE.Mesh(box, barrierStand);
      slab.position.set(block.x, terrainY(g, block.x, block.z) + BARRIER_HEIGHT / 2, block.z);
      this.world.add(slab);
    }
    marks.c.fillStyle = "#03091691";
    marks.c.fillRect(block.x-block.width/2-.45,block.z-block.depth/2-.8,block.width+.6,block.depth+1);
  }

  /** A Station 07 generated for this stage: the same kit of walls, plants, wrecks and props, wherever the plan put them. */
  private buildGeneratedYard(g: GameState, marks: Marks, plan: YardPlan) {
    const { c } = marks;
    const pool = marks.pool.bind(marks);
    const height = (x: number, z: number) => terrainY(g, x, z);
    for (const { x, z, color } of plan.stations) for (const s of [-1, 1]) pool(x + s * 9, z - 3, 6, color + "99");
    // Concrete floors in the compounds and on the station pads: seams, and oil where the trucks stood.
    for (const f of plan.compounds) {
      c.strokeStyle = "#0306104a";
      c.lineWidth = .09;
      for (let u = -f.hw + 3; u < f.hw; u += 6) { c.beginPath(); c.moveTo(f.x + u, f.z - f.hd); c.lineTo(f.x + u, f.z + f.hd); c.stroke(); }
      for (let v = -f.hd + 3; v < f.hd; v += 6) { c.beginPath(); c.moveTo(f.x - f.hw, f.z + v); c.lineTo(f.x + f.hw, f.z + v); c.stroke(); }
    }
    const fires = stationLamps().filter(lamp => lamp.fire);
    for (const piece of yardClutter([...g.interact, ...fires], g.seed)) this.scanPiece(g, piece, pool);
    if (fires.length) {
      for (const [i, f] of fires.entries()) this.scanPiece(g, { name: "drum_hazard", x: f.x, z: f.z, yaw: i * 2.3 + g.seed }, pool);
      const { fire, glows } = barrelFires(fires.map(f => ({ x: f.x, y: terrainY(g, f.x, f.z) + .8, z: f.z })));
      this.paint.push(fire.geometry, fire.material as THREE.Material, ...glows.map(glow => glow.material));
      this.world.add(fire, ...glows);
      this.fireGlows = glows;
    }
    const fixtures = wallLamps(height);
    this.paint.push(...fixtures.flatMap(mesh => [mesh.geometry, mesh.material as THREE.Material]));
    this.world.add(...fixtures);
    const core = plan.reactor;
    this.reactor.housing.position.set(core.x, height(core.x, core.z), core.z);
    this.world.add(this.reactor.housing);
    pool(core.x, core.z, 9, "#cd301890");
    if (plan.dish) {
      this.dish.scale.setScalar(.78);
      this.dish.position.set(plan.dish.x, height(plan.dish.x, plan.dish.z), plan.dish.z);
      this.world.add(this.dish);
    }
    if (this.groundMaps.ivy) {
      const growth = reclamation(height, this.groundMaps.ivy, g.seed);
      this.paint.push(growth.geometry);
      this.world.add(growth);
    }
    const lines = cables(height);
    this.paint.push(...lines.map(line => line.geometry));
    this.world.add(...lines);
    // Searchlights on the cable towers, aimed back along the line.
    while (this.towerLights.length < plan.towers.length) this.towerLights.push(searchlight(0, 0));
    plan.towers.forEach((t, i) => {
      const light = this.towerLights[i];
      light.position.set(t.x, height(t.x, t.z) + 8.1, t.z);
      this.world.add(light);
    });
    this.steam.forEach((plume, i) => {
      const stack = plan.stacks[i];
      if (!stack) return;
      plume.position.set(stack.x, height(stack.x, stack.z) + STACK_RIM, stack.z);
      this.world.add(plume);
    });
    for (const block of blocks) {
      const { x, z, width, depth, kind } = block;
      if (kind === "barrier") { this.barrierRun(g, block, marks); continue; }
      if (kind === "prop") continue;
      if (block.tag === "dish") {
        // The dish stands in for the building, as on the authored ridge. Only its crossings are drawn.
        const parts = facility(block).slice(1).filter(Boolean);
        this.paint.push(...parts.map(mesh => mesh.geometry));
        this.world.add(...parts);
      } else if (kind === "silo" && block.tag === "stack") {
        const landmark = this.stack.clone();
        landmark.position.set(x, height(x, z), z);
        const parts = facility(block).slice(1).filter(Boolean);
        // A generated station's blocks go with its stage, so their geometry goes with the next rebuild.
        this.paint.push(...parts.map(mesh => mesh.geometry));
        this.world.add(landmark, ...parts);
        pool(x, z, 7, "#061c28be");
      } else if (kind === "wall" || kind === "cargo" || kind === "freight" || kind === "radar" || kind === "silo" || kind === "turbine") {
        const parts = facility(block).filter(Boolean);
        this.paint.push(...parts.map(mesh => mesh.geometry));
        this.world.add(...parts);
        if (kind !== "wall") pool(x, z, 3.8, "#010810c9");
      } else {
        // Wrecks, tanks, tents and crates from the open maps' kit, sat on the slope.
        const piece = this.placePiece(g, block);
        if (piece) this.paint.push(piece.geometry);
        pool(x, z, Math.max(width, depth) / 2 + 1.4, "#010810b0");
      }
      c.fillStyle = "#03091691";
      c.fillRect(x - width / 2 - .45, z - depth / 2 - .8, width + .6, depth + 1);
    }
    for (const [i, { x, z, height: tall }] of trees.entries()) {
      const tree = this.props.add(conifer(i));
      tree.scale.setScalar(tall / CONIFER_HEIGHT);
      tree.rotation.y = x * 7 + z;
      tree.position.set(x, height(x, z) - .06, z);
      this.world.add(tree);
      pool(x, z, tall * .62, "#010512f5");
    }
    for (const it of g.interact) if (it.kind === "charge") pool(it.x, it.z, 4, "#09988acc");
    // Old blood, thickest round the helipad where the last stand was.
    for (let i = 0; i < 60; i++) {
      const a = i * 2.39996, r = 6 + Math.sqrt(scatter(g.seed, i + 430)) * 140;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      pool(x, z, 1.3, "#4f0608c9");
      c.fillStyle = "#50060cc2";
      for (let j = 0; j < 20; j++) {
        const d = scatter(g.seed, i * 20 + j), turn = j * 2.39;
        c.beginPath();
        c.arc(x + Math.cos(turn) * d * 1.6, z + Math.sin(turn) * d, .04 + (.95 - d) * .13, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  private buildYard(g: GameState, marks: Marks) {
    const { c } = marks;
    const pool = marks.pool.bind(marks);
    const place = (name: string, x: number, z: number, height: number, yaw = 0) => {
      const obj = this.models[name]?.clone(true);
      if (!obj) return;
      scaleToHeight(obj,height);
      obj.rotation.y = yaw;
      plantOn(obj,x,z,terrainY(g,x,z)-.06);
      this.world.add(obj);
      pool(x,z,Math.max(1.6,height*1.35),"#010512f5");
      return obj;
    };
    const beacon = (x: number,z: number) => {
      const light = glow(0xff5424, 1.5);
      light.position.set(x,terrainY(g,x,z)+.48,z);
      this.world.add(light);
      pool(x,z,2.7,"#da45129c");
    };
    for(const {x,z,color} of stations) {
      for(const s of [-1,1]) pool(x+s*9,z-3,6,color+"99");
    }
    const scan = (p: Piece) => this.scanPiece(g, p, pool);
    const fires = stationLamps().filter(lamp => lamp.fire);
    for (const piece of yardClutter([...g.interact, ...fires], g.seed)) scan(piece);
    if (fires.length) {
      for (const [i, f] of fires.entries()) scan({ name: "drum_hazard", x: f.x, z: f.z, yaw: i * 2.3 + g.seed });
      const { fire, glows } = barrelFires(fires.map(f => ({ x: f.x, y: terrainY(g, f.x, f.z) + .8, z: f.z })));
      this.paint.push(fire.geometry, fire.material as THREE.Material, ...glows.map(glow => glow.material));
      this.world.add(fire, ...glows);
      this.fireGlows = glows;
    }
    const fixtures = wallLamps((x,z)=>terrainY(g,x,z));
    this.paint.push(...fixtures.flatMap(mesh => [mesh.geometry, mesh.material as THREE.Material]));
    this.world.add(...fixtures);
    const debris=apronDebris((x,z)=>terrainY(g,x,z),c,g.seed);
    this.world.add(debris);
    this.paint.push(debris.geometry);
    const core=reactorFootprint;
    this.reactor.housing.position.set(core.x,terrainY(g,core.x,core.z),core.z);
    this.world.add(this.reactor.housing);
    pool(core.x,core.z,9,"#cd301890");
    this.dish.scale.setScalar(.78);
    this.dish.position.set(11,terrainY(g,11,124),124);
    this.world.add(this.dish, this.puddle, ...containment());
    if (this.groundMaps.ivy) {
      const growth = reclamation((x,z)=>terrainY(g,x,z), this.groundMaps.ivy, g.seed);
      this.paint.push(growth.geometry);
      this.world.add(growth);
    }
    for (const light of this.floodlights) this.world.add(light);
    const districts = districtDress((x,z)=>terrainY(g,x,z));
    this.paint.push(...districts.map(mesh => mesh.geometry));
    this.world.add(...[...createTown(g.seed).children, skybridge(), ...underpass(g.seed), ...cables((x,z)=>terrainY(g,x,z)), ...districts, ...stationVehicles((x,z)=>terrainY(g,x,z),marks)].filter(Boolean));
    this.steam.forEach((plume, i) => {
      const x = i ? 99 : 77;
      plume.position.set(x, terrainY(g, x, -88) + STACK_RIM * (x===99 ? 1.08 : 1), -88);
      this.world.add(plume);
    });
    for (const lamp of this.lamps) {
      lamp.position.y = terrainY(g, lamp.position.x, lamp.position.z) + (Math.abs(lamp.position.x) > 20 ? 8.1 : 7.4);
      this.world.add(lamp);
    }
    for (const siren of this.sirens) {
      siren.position.y = terrainY(g, siren.position.x, siren.position.z);
      this.world.add(siren);
    }
    markTown(c);
    roadFinish(c);
    c.fillStyle="#040e1ba8";
    c.fillRect(48,-5.4,14,10.8);
    for (const block of blocks) {
      if (block.kind==="prop" && block.roof != null) continue;
      if (block.kind==="barrier") {
        this.barrierRun(g, block, marks);
        continue;
      }
      const {x,z,width,depth,kind} = block;
      if ((kind==="radar" && x===11 && z===124) || (kind==="radar" && z===88 && x===-99)) {
        for (const crossing of facility(block).slice(1)) this.world.add(crossing);
      } else if (kind==="silo" && z===-88 && x>0) {
        const landmark=this.stack.clone();
        landmark.position.set(x,terrainY(g,x,z),z);
        if(x===99) landmark.scale.set(1.04,1.08,1.04);
        this.world.add(landmark,...facility(block).slice(1).filter(Boolean));
        pool(x,z,7,"#061c28be");
      } else if (kind === "wall" || (kind === "prop" && Math.abs(z) > 12)) {
        this.world.add(...facility(block).filter(Boolean));
        if (z === -34) pool(x,z-1,4,x < 0 ? "#a0131cbc" : "#119d99bc");
        if (z === -27) pool(x,z-1,3,"#6dc8cf8f");
      } else if (kind === "prop") {
        if (z < 0) {
          const side = Math.sign(x);
          if (this.models["ph/crate_military"]) {
            scan({ name: "crate_military", x: x-.2*side, z, yaw: .12 });
            scan({ name: "crate_military", x: x-.18*side, z, yaw: .2, y: .26 });
            scan({ name: "drum_hazard", x: x-1.5*side, z: z+.1, yaw: side });
            scan({ name: "generator", x: x+1.3*side, z, yaw: Math.PI - .08 });
          } else {
            place("crate",x-.2*side,z,1.15,.12);
            place("barrel",x-1.5*side,z,1.25);
            place("crate",x+1.3*side,z,.9,-.08);
          }
        }
      } else {
        this.world.add(...facility(block));
        pool(x,z,3.8,"#010810c9");
      }
      c.fillStyle = "#03091691";
      c.fillRect(x-width/2-.45,z-depth/2-.8,width+.6,depth+1);
    }
    for (const side of [-1,1]) {
      for (const z of [-40,-12,12,36]) beacon(side*4.4,z-.7);
      for (const z of [14,19,24]) beacon(side*4.35,z);
      for (const x of [-34,-12,12,34]) beacon(x,side*3.9);
      const tower = this.mast.clone();
      const x = side*9, z = 29;
      tower.scale.set(.86,1,.86);
      tower.position.set(x,terrainY(g,x,z)+.48,z);
      this.world.add(tower);
      pool(x,z,4,"#00030cef");
    }
    for (const [i, { x, z, height }] of trees.entries()) {
      const tree = this.props.add(conifer(i));
      tree.scale.setScalar(height / CONIFER_HEIGHT);
      tree.rotation.y = x * 7 + z;
      tree.position.set(x, terrainY(g, x, z) - .06, z);
      this.world.add(tree);
      pool(x, z, height * .62, "#010512f5");
    }
    c.save();
    c.rotate(Math.PI);
    c.textAlign = "center";
    c.font = "900 1.7px sans-serif";
    for (const [label, z] of [["RELAY", -25], ["SUMP", 28]] as const) {
      c.fillStyle = "#172733";
      c.fillRect(-3.65,z-1.6,7.3,2);
      c.fillStyle = "#f4d396";
      c.fillText(label,0,z,6);
    }
    c.restore();
    for (const it of g.interact) {
      if (it.kind === "charge") pool(it.x,it.z,4,"#09988acc");
    }
    for (let i=0;i<42;i++) {
      const x = (scatter(g.seed,i+430)-.5)*75;
      const z = (scatter(g.seed,i+620)-.5)*75;
      if (Math.hypot(x,z)<4) continue;
      pool(x,z,1.3,"#4f0608c9");
      c.fillStyle = "#50060cc2";
      for (let j=0;j<20;j++) {
        const d = scatter(g.seed, i*20+j);
        const a = j*2.39;
        c.beginPath();
        c.arc(x+Math.cos(a)*d*1.6,z+Math.sin(a)*d,.04+(.95-d)*.13,0,Math.PI*2);
        c.fill();
      }
    }
  }

  private updateVisibility(object: THREE.Object3D, box: THREE.Box3, origin: THREE.Vector3) {
    const wall = object.userData.wall as THREE.Plane | undefined;
    if (wall) {
      object.visible = wall.distanceToPoint(this.camera.position) > 0;
      return;
    }
    object.visible = this.frustum.intersectsBox(box) && box.distanceToPoint(origin) <= this.atmosphere.depth;
    if (!object.visible) return;
    if (object instanceof THREE.Mesh && object.geometry.userData.distantCount) {
      const geometry = object.geometry;
      const threshold = geometry.drawRange.count === Infinity ? 36 : 32;
      geometry.setDrawRange(0, box.distanceToPoint(this.camera.position) > threshold ? geometry.userData.distantCount : Infinity);
    }
    this.occlusionBox.copy(box).expandByScalar(.55);
    this.occlusionBox.min.z = box.min.z;
    const hit = this.sight.intersectBox(this.occlusionBox, this.hitPoint);
    const obscures = !!hit && hit.distanceToSquared(this.camera.position) < this.camera.position.distanceToSquared(origin);
    if (object.userData.overhead) {
      object.visible = !obscures;
      return;
    }
    if (obscures === !!object.userData.obscures) return;
    object.userData.obscures = obscures;
    const fade = (source: THREE.Material) => {
      let mat = this.faded.get(source);
      if (!mat) {
        mat = source.clone();
        mat.transparent = true;
        mat.opacity = .11;
        mat.depthWrite = false;
        this.faded.set(source,mat);
      }
      return mat;
    };
    object.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      if (obscures) {
        node.userData.solid = node.material;
        node.material = Array.isArray(node.material) ? node.material.map(fade) : fade(node.material);
      } else {
        node.material = node.userData.solid;
        delete node.userData.solid;
      }
    });
  }

  /** Tracks how far an enemy has really walked, which drives its stride. Returns its smoothed speed. */
  private pace(e: GameState["enemies"][number], dt: number): number {
    let gait = this.gait.get(e);
    if (!gait) this.gait.set(e, gait = { x: e.x, z: e.z, distance: 0, speed: e.speed, swinging: false, swungAt: -9 });
    const moved = Math.hypot(e.x - gait.x, e.z - gait.z);
    gait.distance += moved;
    gait.speed += (moved / dt - gait.speed) * Math.min(1, dt * 8);
    gait.x = e.x;
    gait.z = e.z;
    return gait.speed;
  }

  /** Where this enemy is in a contact blow. A stun cuts the swing short, with nothing to recover from. */
  private swing(e: GameState["enemies"][number], t: number): Swing {
    const gait = this.gait.get(e)!;
    const swinging = e.strikeT > 0;
    if (gait.swinging && !swinging && e.stunT <= 0) gait.swungAt = t;
    gait.swinging = swinging;
    const style = e.boss || e.elite || e.kind === "tank" || e.kind === "bloater" ? "heavy"
      : e.kind === "runner" || e.kind === "ghoul" ? "quick" : "standard";
    return swingPose(e.strikeT, STRIKE_WINDUP, t - gait.swungAt, style);
  }

  sync(g: GameState, frameMs?: number): void {
    if (frameMs !== undefined && (preferences.economy || graphics.resolution === "adaptive") &&
        this.adaptive.sample(frameMs, preferences.economy, this.gpuTimer.ms)) this.resize();
    this.pose(g);
    const timed = frameMs !== undefined && (graphics.resolution === "adaptive" || (import.meta.env.DEV && this.debugTime !== undefined)) && this.gpuTimer.begin();
    try {
      this.drawScene();
      this.wiped = false;
    } finally {
      if (timed) this.gpuTimer.end();
    }
  }

  private effectsPipeline(mode: typeof graphics.aa) {
    // Bloom, screen-space reflections and AO share one pipeline. Temporal and FSR keep their own paths.
    const enabled = !preferences.economy && mode !== "temporal" && mode !== "fsr" &&
      (graphics.bloom === "subtle" || graphics.reflections === "ssr");
    const fx: EffectsOptions | null = enabled ? {
      bloom: graphics.bloom === "subtle", reflections: graphics.reflections === "ssr", occlusion: mode === "cinematic",
      aa: mode === "off" ? "off" : mode === "smaa" || mode === "adaptive" || mode === "native" ? "smaa" : "fxaa",
    } : null;
    // Adaptive resolution that has had to drop this far is a device that cannot afford the extra passes either.
    // The pipeline is kept rather than rebuilt, so a scale hovering at the line does not recompile it.
    const shed = mode === "adaptive" && this.renderScale() <= .86;
    if (fx && !shed) {
      const key = JSON.stringify(fx);
      if (this.post?.key !== key) {
        this.post?.dispose();
        this.post = new EffectsPipeline(this.renderer, this.scene, this.camera, fx);
      }
      return this.post;
    }
    if (this.post && !shed) {
      this.post.dispose();
      this.post = undefined;
    }
  }

  private drawScene() {
    const mode = preferences.economy ? "adaptive" : this.antialiasMode();
    const post = this.effectsPipeline(mode);
    if (post) return post.render();
    if (this.spatial && this.spatial.mode !== mode) {
      this.spatial.dispose();
      this.spatial = undefined;
    }
    const multisample = !preferences.economy && mode === "native" && window.devicePixelRatio < 1.5;
    if (this.multisample && !multisample) {
      this.multisample.dispose();
      this.multisample = undefined;
    }
    if (!preferences.economy && mode === "temporal") {
      this.temporal ??= new TemporalUpscale(this.renderer, this.scene, this.camera);
      this.temporal.render(THREE.MathUtils.clamp(this.renderScale() * .87, .62, .78));
      return;
    }
    if (this.temporal) {
      this.temporal.dispose();
      this.temporal = undefined;
    }
    if (mode === "fxaa" || mode === "fsr" || mode === "cinematic") {
      this.spatial ??= new SpatialPipeline(this.renderer, this.scene, this.camera, mode);
      this.spatial.render(mode === "fsr" ? Math.min(.77, this.renderScale()) : 1);
    } else if (!preferences.economy && (mode === "smaa" || mode === "adaptive" && this.renderScale() > .86)) {
      this.smaa ??= new Smaa(this.renderer);
      this.smaa.render(this.scene, this.camera);
    } else if (multisample) {
      this.multisample ??= new NativeAA(this.renderer, this.scene, this.camera);
      this.multisample.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** Resizing wipes the canvas. Behind a panel nothing else would draw it again. */
  repaint(g: GameState): void {
    if (this.wiped) this.sync(g);
  }

  /** Moves everything to where the simulation says it is. */
  private pose(g: GameState): void {
    this.perimeter.update(g);
    if (this.vaultBuilt !== g.inVault || this.builtStage !== g.stage) this.buildMap(g);
    const now = import.meta.env.DEV ? this.debugTime ?? performance.now() : performance.now();
    const frameMs = now - this.animClock;
    const dt = Math.min(0.08, Math.max(0.001, frameMs / 1000)) * this.slowed;
    this.animClock = now;
    this.after = g.over ? this.after + dt : 0;
    this.player.position.set(g.px, g.py, g.pz);
    const {trolley,tether}=this.ride;
    trolley.visible=!!g.riding;
    if(g.riding) {
      const rail=hangHeight((x,z)=>terrainY(g,x,z),g.px,g.pz);
      trolley.position.set(g.px,rail,g.pz);
      tether.scale.y=rail-g.py-1.28;
    }
    const spin = now / 1000;
    if (this.reactor.housing.visible && g.map === "yard" && !g.inVault) {
      this.reactor.impeller.rotation.z = g.stageT * .75;
      this.reactor.impeller.updateMatrix();
    }
    for (const lamp of this.lamps) lamp.rotation.y = spin * .35 + lamp.position.x * .02;
    const alarm = g.map === "yard" && (activeEvent(g) === "blackout" || g.stageT >= 180 || g.interact.some((it) => it.kind === "device" && it.system === "breach" && it.used));
    for (const siren of this.sirens) {
      const pulse = alarm ? .72 + .28 * Math.sin(spin * 8.4 + siren.position.x) : .16;
      const halo = siren.userData.halo as THREE.Mesh;
      const lamp = siren.userData.lamp as THREE.Mesh;
      (halo.material as THREE.MeshBasicMaterial).opacity = pulse * .62;
      lamp.scale.setScalar(alarm ? 1 + pulse * .28 : .72);
    }
    this.player.rotation.y = g.yaw;
    this.player.scale.setScalar(1);
    const pace = Math.hypot(g.vx, g.vz);
    const body = this.player.children[0];
    this.rig?.restore();
    const down = g.overlay.kind === "dead";
    if (body) playAnim(body, down ? "idle" : !g.grounded ? "jump" : pace > 6.4 ? "run" : pace > 0.35 ? "walk" : "idle", dt);
    if (down) this.rig?.collapse(dt);
    const muzzle = this.rig && !down ? updateGear(this.rig, g, dt) : undefined;
    const ground = terrainY(g, g.px, g.pz);
    const surface = floorY(g,g.px,g.pz);
    const air = Math.max(0, g.py - surface);
    const castShadows = !preferences.economy && graphics.shadows !== "contact" && this.renderScale() >= .72;
    (this.playerShadow.material as THREE.MeshBasicMaterial).opacity = castShadows ? .08 : .52;
    this.playerShadow.position.set(g.px, surface + 0.07, g.pz);
    this.playerShadow.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), new THREE.Vector3(
      terrainY(g, g.px-.5, g.pz) - terrainY(g, g.px+.5, g.pz), 1,
      terrainY(g, g.px, g.pz-.5) - terrainY(g, g.px, g.pz+.5)).normalize());
    if (surface > ground) this.playerShadow.rotation.set(-Math.PI/2,0,0);
    this.playerShadow.scale.setScalar(Math.max(0.55, 1 - air * 0.18));
    this.slideRing.geometry.setDrawRange(0, Math.round(g.slide * 48) * 6);
    // The operator's lamp hangs a little behind them, towards the camera, so the side the player sees is lit.
    const back = Math.hypot(this.camera.position.x - g.px, this.camera.position.z - g.pz) || 1;
    this.lamp.position.set(g.px + (this.camera.position.x - g.px) / back * 1.6, g.py + 3.6, g.pz + (this.camera.position.z - g.pz) / back * 1.6);
    const [sx, sy, sz] = LOOKS[g.inVault ? "crypt" : g.map].sunFrom;
    this.sun.position.set(g.px + sx, ground + sy, g.pz + sz);
    this.sun.target.position.set(g.px, ground, g.pz);
    this.sun.target.updateMatrixWorld();
    this.sun.shadow.needsUpdate = castShadows;
    const cascaded = castShadows && graphics.shadows === "cascaded";
    if (cascaded) {
      this.outerSun.position.set(sx,sy,sz).setLength(44).add(this.sun.target.position);
      this.outerSun.updateMatrixWorld();
    }
    this.outerSun.shadow.needsUpdate = cascaded;
    probeStrength.value = graphics.reflections === "off" ? 0 : 1;
    floorState.detail.value = preferences.economy || graphics.reflections === "off" ? 0 : 1;
    this.checkpointReflection.value = g.map === "yard" && !g.inVault && !yardPlan()
      ? 1 - THREE.MathUtils.smoothstep(Math.hypot(g.px, g.pz - 12), 9, 21) : 0;
    if (g.map === "yard") floorBounce(this.bounce.value, g.inVault, g.px, g.pz);
    else this.bounce.value.setRGB(0,0,0);
    this.labReflection.value = g.map === "yard" && g.inVault ? 1 : 0;
    if (preferences.effects && muzzle && g.primaryFire) {
      const flare = Math.max(0, 1 - (g.realT - g.primaryFire.at) / .105);
      this.bounce.value.r += flare * .17;
      this.bounce.value.g += flare * .052;
    }
    if (g.hp < this.lastHp) this.chase.knock(.42 + Math.min(.5, (this.lastHp - g.hp) / Math.max(1, finalStat("maxHp", g.stats.maxHp)) * 3));
    this.lastHp = g.hp;
    if (g.impact && g.impact.at !== this.lastSlam) {
      this.lastSlam = g.impact.at;
      this.chase.knock(.62);
      this.chase.land(.75);
    }
    const boss = g.enemies.some(e => e.boss && e.hp > 0 && (e.x - g.px) ** 2 + (e.z - g.pz) ** 2 < 34 ** 2);
    this.chase.update(this.camera, g, (x, z) => terrainY(g, x, z), dt, { yard:g.map==="yard" && !g.inVault, vault:g.map==="yard" && g.inVault, pressure:Math.min(1,g.enemies.length/90), shake: preferences.shake, sliding: g.sliding, boss, now, over: g.over });
    const effects = preferences.effects && !preferences.economy;
    const yard = g.map === "yard" && !g.inVault;
    this.puddle.visible = yard && !preferences.economy && graphics.reflections === "planar" && this.puddle.position.distanceToSquared(this.camera.position) < 33 ** 2;
    for (const plume of this.steam) plume.visible = yard && effects && plume.position.distanceToSquared(this.camera.position) < 69 ** 2;
    this.labSteam.visible = g.map === "yard" && g.inVault && effects && this.labSteam.position.distanceToSquared(this.camera.position) < 30 ** 2;
    const from = new THREE.Vector3(g.px, g.py + 1.35, g.pz);
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse), this.camera.coordinateSystem);
    if (g.map === "yard" && !g.inVault) this.atmosphere.yard(g, this, floorState.yardLight.value);
    if (g.map === "dune") this.atmosphere.dune(g, this);
    this.actorShade.value = castShadows ? Math.min(.74, .3 + this.sun.intensity * .17) : 0;
    this.outerShade.value = cascaded ? this.actorShade.value : 0;
    this.floor?.cull(this.frustum, this.camera.position, this.camera.getWorldDirection(this.forward), this.atmosphere.depth);
    this.atmosphere.update(this.camera, g.px, ground, g.pz, g.phase === "bossmap" && !g.inVault, effects, !preferences.economy && graphics.fog === "on");
    this.cover.update(g.px, ground, g.pz, preferences.effects && !g.inVault);
    floorState.rain.value = this.atmosphere.weather;
    this.wetness += (Math.max(.76, this.atmosphere.weather) - this.wetness) * (1 - Math.exp(-dt * (this.atmosphere.weather > this.wetness ? .75 : .09)));
    floorState.wetness.value = this.wetness;
    floorState.ring.value = g.phase === "bossmap" && !g.inVault ? 1 : 0;
    // The Burn Grid floor glows for a second before it burns.
    const beat = g.stageT % 8;
    floorState.heat.value = lavaHot(g) ? 1 : g.challenge && CHALLENGE_BY_ID[g.challenge]?.lava && beat > 4 ? (beat - 4) * .55 : 0;
    this.sight.origin.copy(this.camera.position);
    this.sight.direction.subVectors(from, this.camera.position).normalize();
    const backend = this.renderer.backend as typeof this.renderer.backend & { device?: GPUDevice };
    const device = graphics.visibility === "gpu" && yard && !preferences.economy && this.antialiasMode() !== "temporal" ? backend.device : undefined;
    if (device && this.scenery.length) {
      this.visibility ??= new Visibility(device, this.scenery.map(item => item.box));
      this.coverBoxes.length = 0;
      for (const {object, box} of this.scenery) {
        if (!(object instanceof THREE.Mesh) || !object.geometry.userData.cover?.length) continue;
        this.updateVisibility(object, box, from);
        if (object.visible && !object.userData.obscures) this.coverBoxes.push(...object.geometry.userData.cover);
      }
    }
    const mask = device && this.visibility?.update(this.projection, this.camera.position, this.coverBoxes);
    for (let i=0; i<this.scenery.length; i++) {
      const {object, box} = this.scenery[i];
      if (device && object instanceof THREE.Mesh && object.geometry.userData.cover?.length) continue;
      if (mask && !mask[i] && !object.userData.wall) object.visible = false;
      else this.updateVisibility(object, box, from);
    }
    const lean = preferences.economy || graphics.resolution === "reduced" || this.renderScale() <= .86;
    this.props.update(this.camera.position, lean);
    if (this.fireGlows.length) flickerFires(this.fireGlows, g.realT);
    this.fill.position.set(g.px - 10, ground + 16, g.pz - 14);

    const live = g.enemies.filter(e => {
      if (e.hp <= 0) return false;
      const bounds = this.enemyBounds;
      bounds.center.set(e.x, e.y + 1, e.z);
      bounds.radius = e.boss ? 4 : 1.8;
      return this.frustum.intersectsSphere(bounds);
    });
    if (live.length > 640) live.sort((a, b) => {
      const da = (a.x - g.px) ** 2 + (a.z - g.pz) ** 2;
      const db = (b.x - g.px) ** 2 + (b.z - g.pz) ** 2;
      return da - db;
    });
    type LiveEnemy = (typeof live)[number];
    const eligible = castShadows ? live.filter(enemy => !enemy.ally && !isGhost(enemy.kind) && enemy.kind !== "frog"
      && (enemy.x - g.px) ** 2 + (enemy.z - g.pz) ** 2 < (cascaded ? 17 : 5.5) ** 2) : [];
    eligible.sort((a, b) => (a.x - g.px) ** 2 + (a.z - g.pz) ** 2 - (b.x - g.px) ** 2 - (b.z - g.pz) ** 2);
    const casters = new Set(eligible.slice(0, MAX_ACTOR_SHADOWS * (cascaded ? 2 : 1)));
    /** How brightly a hit still shows, from 1 to 0. Steady damage makes a body flicker. It never leaves one white. */
    const flashing = (e: LiveEnemy) => {
      let hit = this.struck.get(e);
      if (!hit) this.struck.set(e, hit = { hp: e.hp, at: -1e9 });
      if (e.hp < hit.hp - .01 && now - hit.at > 280) hit.at = now;
      hit.hp = e.hp;
      return Math.max(0, 1 - (now - hit.at) / 130);
    };
    const cam = this.camera.position;
    const ax = g.px - cam.x, az = g.pz - cam.z;
    const span2 = ax*ax + az*az || 1;
    const obscures = (e: LiveEnemy) => {
      const along = ((e.x-cam.x)*ax + (e.z-cam.z)*az) / span2;
      return !e.boss && along > .08 && along < .88 &&
        (e.x-cam.x-ax*along)**2 + (e.z-cam.z-az*along)**2 < 1.44;
    };
    this.shadows.count = 0;
    const shade = this.shadowTransform;
    const up = new THREE.Vector3(0,0,1);
    const normal = new THREE.Vector3();
    const slope = (x: number, z: number) => normal.set(terrainY(g,x-.5,z)-terrainY(g,x+.5,z), 1,
      terrainY(g,x,z-.5)-terrainY(g,x,z+.5)).normalize();
    const shadow = (e: LiveEnemy, hover: number, floor: number) => {
      if (this.shadows.count >= this.shadows.instanceMatrix.count) return;
      shade.position.set(e.x, floor + 0.05, e.z);
      shade.quaternion.setFromUnitVectors(up,slope(e.x,e.z));
      shade.scale.setScalar(e.elite ? 1.12 : hover ? 0.72 : 0.92);
      shade.updateMatrix();
      this.shadows.setMatrixAt(this.shadows.count++, shade.matrix);
    };
    for (const crowd of this.crowds.values()) crowd.begin();
    const light = new THREE.Color(), spark = new THREE.Color().setHex(0xffc991).multiplyScalar(2.4);
    // A body about to land a blow warms to amber.
    const tell = new THREE.Color().setHex(0xffa024).multiplyScalar(1.5), venom = new THREE.Color().setHex(0xb4ff2e).multiplyScalar(1.7);
    let fallbackCount = 0;
    this.bosses?.begin();
    this.frogs.count = 0;
    const nearRange = lean ? 4 ** 2 : 6 ** 2;
    const farRange = lean ? 11 ** 2 : 17 ** 2;
    for (const e of live) {
      const dist = (e.x-cam.x)**2 + (e.z-cam.z)**2;
      if (dist <= 1.7**2 || dist >= 45**2) continue;
      const floor = terrainY(g, e.x, e.z), rise = risen(g, e);
      if (rise < 1 && (e.boss || g.realT - e.born < .1 && !this.gait.has(e))) this.effects.emerge(e.x, floor, e.z, e.boss ? 2 : e.miniboss ? 1.6 : 1, g.map);
      const flash = flashing(e);
      const elite = e.elite || e.miniboss;
      const ghost = e.ally || isGhost(e.kind);
      const yaw = Math.atan2(g.px-e.x,g.pz-e.z);
      // The dead climb out of the ground. Anything that floats or hops grows into view instead.
      const buried = ghost || e.kind === "frog" ? 0 : (1 - rise) * (e.boss ? 3.6 : e.miniboss ? 2.6 : 1.75);
      const scale = stature(g, e) * (ghost || e.kind === "frog" ? .15 + .85 * rise : 1);
      if (e.ally) light.setHex(0x3dffb4).multiplyScalar(.7);
      else if (elite) light.setHex(0xff3208).multiplyScalar(.66);
      else if (ghost) light.setHex(wraithLight(e.kind));
      else light.setHex(skinTint(e.kind)).multiplyScalar(e.kind === "shambler" ? .19 : .6);
      if (!e.ally) light.lerp(spark, flash * (preferences.effects ? .19 : .08));
      if (e.kind === "frog") {
        const hop = Math.abs(Math.sin(g.realT * 7 + e.id));
        shade.position.set(e.x, e.y + hop * .7, e.z);
        shade.rotation.set(-.3 * Math.cos(g.realT * 7 + e.id), yaw + Math.PI, 0, "YXZ");
        shade.scale.setScalar(scale / .92);
        shade.updateMatrix();
        this.pace(e, dt);
        if (this.frogs.count < this.frogs.instanceMatrix.count) this.frogs.setMatrixAt(this.frogs.count++, shade.matrix);
        shadow(e, hop, floor);
        continue;
      }
      const costume = e.boss || e.miniboss ? bossLook(e, g.map) : null;
      if (this.bosses && (e.boss || e.miniboss)) this.bosses.mark(e.x, floor + .09, e.z, slope(e.x, e.z), e.boss ? 2.1 : 1.45, g.realT);
      if (this.bosses && costume) {
        const boss = this.bosses.take(costume);
        const casts = casters.has(e);
        if (casts !== !!boss.userData.castsShadow) {
          setActorShadow(boss, casts);
          boss.userData.castsShadow = casts;
        }
        if (!casts) shadow(e,0,floor);
        const gait = this.pace(e, dt);
        const swing = this.swing(e, g.realT);
        boss.position.set(e.x + Math.sin(yaw) * swing.reach, e.y - buried, e.z + Math.cos(yaw) * swing.reach);
        boss.rotation.set(swing.lean * .7, yaw, 0, "YXZ");
        boss.scale.set(1.12,1,1.08).multiplyScalar(boss.userData.fit * scale * 1.4);
        playAnim(boss, e.y - floor > .8 || gait < .3 ? "idle" : gait > 5.2 ? "run" : "walk", dt);
        (boss.userData.flash as THREE.Color).copy(spark).multiplyScalar(.5 * flash).lerp(tell, .4 * swing.glow);
        boss.updateMatrixWorld(true);
        continue;
      }
      const model = bodyOf(e.ally ? "ghost" : e.kind, g.map);
      const crowd = this.crowds.get(model) ?? this.crowds.get("zombie");
      const hover = ghost ? .18 + .12*Math.sin(g.realT*7 + e.id) : 0;
      if (crowd) {
        const range = (g.px-e.x)**2 + (g.pz-e.z)**2;
        const detailed = !preferences.economy && (elite || range < nearRange);
        const feet = !e.airborne && (model === "scorpion" || model === "zribcage") ? floor : e.y;
        const build = e.kind === "bloater" || e.kind === "tank" ? 1.32 : e.kind === "runner" ? .86 : 1.08;
        this.pace(e, dt);
        const { distance } = this.gait.get(e)!;
        const swing = this.swing(e, g.realT);
        // A Cactus Spit swells and turns green before it fires.
        const swell = e.spitT ? 1 - e.spitT / SPIT_WINDUP : 0;
        const tilt = (preferences.effects ? -.26 * flash : 0) + swing.lean - .3 * swell;
        light.lerp(tell, .34 * swing.glow).lerp(venom, .6 * swell);
        const humanoid = HUMANOID.has(model);
        const attacking = humanoid && swing.clip !== undefined;
        const run = humanoid && (e.kind === "runner" || e.kind === "ghoul");
        const cycle = distance / (scale * (model === "roller" ? Math.PI : run ? 3.4 : 2.45));
        const posture = humanoid && detailed;
        const asymmetry = e.id % 2 ? 1 : -1;
        const shoulders = posture ? (build - 1) * .55 + scatter(e.id, 188) * .22 - .045 : 0;
        const recoil = preferences.effects ? flash * (.10 + scatter(e.id, 261) * .15) : 0;
        const roll = posture ? asymmetry * ((attacking ? swing.lean * .42 : .032 + Math.sin(cycle * Math.PI * 2) * .044) - recoil) : 0;
        const brace = posture && attacking ? 1 + swing.glow * (run ? -.13 : .18) : 1;
        crowd.add(e.x + Math.sin(yaw) * swing.reach, feet+hover-buried, e.z + Math.cos(yaw) * swing.reach, yaw,scale,light,ghost ? g.realT : cycle*crowd.duration,
          e.id,detailed,obscures(e),tilt,build * (1 + .24 * swell),attacking ? 2 : run ? 1 : 0, attacking ? swing.clip : undefined, outfitOf(e.kind, g.map, e.id),casters.has(e), shoulders * brace, roll, !elite && range > farRange);
      } else if (fallbackCount < this.fallbackEnemies.length) {
        const mesh = this.fallbackEnemies[fallbackCount++];
        mesh.visible = true;
        mesh.material = elite || e.boss ? this.eliteMat : this.shamblerMat;
        mesh.position.set(e.x,e.y+.75,e.z);
        mesh.scale.setScalar(scale);
        mesh.castShadow = casters.has(e);
        if (mesh.castShadow) mesh.layers.enable(ACTOR_SHADOW_LAYER);
        else mesh.layers.disable(ACTOR_SHADOW_LAYER);
      }
      if (!casters.has(e)) shadow(e,hover,floor);
    }
    const floor = (x: number, z: number) => terrainY(g, x, z);
    this.armory.begin();
    this.strikes.begin(g, floor);
    this.effects.lay(floor);
    for (const f of this.falls.take(g)) this.effects.spill(f.x, f.y, f.z, stature(g, f), remainsOf(f, g));
    this.falls.draw(dt, this.crowds, this.bosses, floor, (f) => {
      if (f.again) for (const size of [2.6, 1.6]) this.effects.emerge(f.x, floor(f.x, f.z), f.z, size, g.map);
      else this.effects.quake(f.x, floor(f.x, f.z), f.z, g.map);
      this.chase.knock(.5);
    });
    for (const crowd of this.crowds.values()) crowd.end();
    this.bosses?.end();
    this.frogs.instanceMatrix.needsUpdate = this.frogs.count > 0;
    this.frogs.visible = this.frogs.count > 0;
    for (let i=fallbackCount; i<this.fallbackEnemies.length; i++) this.fallbackEnemies[i].visible = false;
    this.shadows.instanceMatrix.clearUpdateRanges();
    this.shadows.instanceMatrix.addUpdateRange(0,this.shadows.count*16);
    this.shadows.instanceMatrix.needsUpdate = this.shadows.count > 0;

    this.zones.update(g, floor, this.strikes, muzzle);
    this.tracers.update(g, floor, muzzle);
    this.strikes.update(g, g.realT + this.after);
    this.strikes.end();
    this.armory.end();

    const transform = this.pickupTransform;
    for (const mesh of this.pickupMeshes) mesh.count = 0;
    for (const p of g.pickups) {
      const drops = this.pickups[p.kind];
      if (drops.count >= drops.instanceMatrix.count || (p.x-g.px) ** 2 + (p.z-g.pz) ** 2 > 32 ** 2) continue;
      const flight = magnetFlight(p, g);
      this.enemyBounds.center.set(p.x,terrainY(g,p.x,p.z)+.55+flight.lift,p.z);
      this.enemyBounds.radius = .55;
      if (!this.frustum.intersectsSphere(this.enemyBounds)) continue;
      const phase = now / 400 + p.x + p.z;
      transform.position.copy(this.enemyBounds.center);
      transform.position.y += Math.sin(phase * 2) * 0.08 * (1 - flight.up);
      transform.scale.setScalar((p.kind === "xp" || p.kind === "gold" ? .83 : 1) * (1 + .18 * flight.up));
      transform.rotation.x = p.kind === "gold" ? .5 : 0;
      transform.rotation.y = (p.kind === "gold" || p.kind === "borgar" ? Math.sin(phase) * .68 : phase) + flight.spin;
      transform.updateMatrix();
      drops.setMatrixAt(drops.count++, transform.matrix);
      if (p.kind === "xp" && effects) {
        transform.quaternion.copy(this.camera.quaternion);
        transform.updateMatrix();
        this.shardLight.setMatrixAt(this.shardLight.count++, transform.matrix);
        transform.rotation.z = 0;
      }
    }
    for (const mesh of this.pickupMeshes) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }

    const shown = new Set<THREE.Object3D>();
    this.signals.begin();
    for (const it of g.interact) {
      const away = Math.hypot(it.x - g.px, it.z - g.pz);
      if (away > 42) continue;
      let mesh = this.interactMesh.get(it);
      if (!mesh) this.interactMesh.set(it, mesh = this.makeLoot(it, g.map==="yard"));
      if (!mesh.parent) this.loot.add(mesh);
      shown.add(mesh);
      const { userData } = mesh;
      if (userData.placedX !== it.x || userData.placedZ !== it.z) {
        plantOn(mesh, it.x, it.z, terrainY(g, it.x, it.z) - .03);
        userData.bounds = new THREE.Box3().setFromObject(mesh);
        userData.floor = mesh.position.y;
        userData.placedX = it.x;
        userData.placedZ = it.z;
      }
      this.updateVisibility(mesh, userData.bounds, from);
      const offline = it.kind==="station" && typeof it.service==="number" && g.air?.access?.powered===false;
      const used = offline || ("used" in it && !!it.used);
      // A see-through prop holds a borrowed material, so its change waits until it is solid again.
      if (!!userData.used !== used && !userData.obscures) {
        userData.used = used;
        setUsed(mesh, used, it.kind);
      }
      if (mesh.visible) stir(mesh, it, g.realT);
      if (!offline) this.signals.add(it, it.x, terrainY(g, it.x, it.z) + .05, it.z, away);
      if (it.kind === "charge") {
        const lamp = mesh.getObjectByName("lamp");
        if (lamp instanceof THREE.Sprite) lamp.material.color.setHex(it.used ? 0x2fe8c4 : 0xff4a17);
        if (!it.used && away < 18) shown.add(this.relayRing(g, it));
      }
    }
    this.signals.end();
    for (const child of [...this.loot.children]) {
      if (!shown.has(child)) this.loot.remove(child);
    }
    this.effects.update(g, this.camera, dt, g.xpGained > this.lastXp);
    this.lastXp = g.xpGained;
  }

  private makeLoot(it: Interact, yard: boolean): THREE.Object3D {
    if (it.kind === "chest") return supplyCase(it.vault ? (it.x < 0 ? 1 : 2) : it.free ? 2 : 0);
    // Station 07's fuel points are the scanned hazard drum, a little oversized so they read as something to use.
    const drum = yard && it.kind === "device" && it.system === "fuel" && this.models["ph/drum_hazard"]?.getObjectByProperty("type", "Mesh");
    if (drum instanceof THREE.Mesh) {
      const fresh = propSurface(drum.material) as THREE.MeshStandardMaterial;
      let drained = DRAINED.get(fresh);
      if (!drained) {
        DRAINED.set(fresh, drained = fresh.clone());
        drained.color.multiplyScalar(.38);
      }
      const mesh = new THREE.Mesh(drum.geometry, fresh);
      mesh.scale.setScalar(1.35);
      mesh.userData.scan = { fresh, drained };
      return mesh;
    }
    const mark = landmark(it, yard);
    if (mark) return mark;
    // Only a relay gets this far. Its model is loaded with the map.
    const relay = new THREE.Group();
    const tower = this.models.relay?.clone(true) ?? this.mast.clone();
    if (this.models.relay) nightGrade(tower, 0, yard);
    tower.scale.multiplyScalar(.77);
    tower.rotation.y = Math.PI;
    const lamp = glow(0xff4a17, .95);
    lamp.name = "lamp";
    lamp.position.set(0, 1.96, 0);
    relay.add(tower, lamp);
    return relay;
  }

  /** The circle to stand in, laid over the slope. The bright part grows with the charge. */
  private relayRing(g: GameState, it: Extract<Interact, { kind: "charge" }>): THREE.Object3D {
    const key = it.x + "," + it.z;
    let ring = this.relayRings.get(key);
    if (!ring) {
      const drape = (inner: number, outer: number, lift: number, color: number, opacity: number) => {
        const band = new THREE.RingGeometry(inner, outer, 64, 1, Math.PI / 2);
        const { position } = band.attributes;
        for (let i = 0; i < position.count; i++) {
          const x = it.x + position.getX(i), z = it.z + position.getY(i);
          position.setXYZ(i, x, terrainY(g, x, z) + lift, z);
        }
        band.computeBoundingSphere();
        return new THREE.Mesh(band, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false }));
      };
      ring = drape(3.86, 4, .08, it.golden ? 0xffc83d : 0x57ffef, .5);
      ring.add(drape(3.5, 4, .1, it.golden ? 0xffe08a : 0x9dfff2, .95));
      this.relayRings.set(key, ring);
    }
    if (!ring.parent) this.loot.add(ring);
    const filled = ring.children[0] as THREE.Mesh;
    filled.visible = it.charge > 0;
    filled.geometry.setDrawRange(0, Math.round(it.charge * 64) * 6);
    return ring;
  }
}
