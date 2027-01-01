import type { MapId } from "./data/maps";
import * as THREE from "three";
import { graphics, graphicsPreset } from "./graphics";
import { finalStat, mulberry32, xpToNext, type StatId } from "./math";
import type { View } from "./render";
import { defaultSave, type SaveData } from "./save";
import {
  ENTRANCE,
  pickOffer,
  spawnEnemy,
  startRun,
  step,
  terrainY,
  tryUseManual,
  waveState,
  type Input,
} from "./sim/game";
import { chaseTarget } from "./sim/navigation";
import type { Enemy, GameState } from "./sim/types";
import { obstructed, openPlan, yardPlan } from "./sim/yard";
import { ChaseCamera } from "./camera";

const scenes = [
  "exploration",
  "camera",
  "animation",
  "early",
  "breach",
  "horde100",
  "horde250",
  "horde500",
  "boss",
  "upgrade",
  "touch",
  "stress",
  "lab",
] as const;
type Scene = (typeof scenes)[number];
// Station 07's own roster, weighted towards the common walkers as in a real wave.
const YARD_MIX = ["shambler", "runner", "shambler", "bonewalker", "ghoul", "shambler", "crawler", "brute"];
const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };
const raf = () =>
  new Promise<number>((resolve) => requestAnimationFrame(resolve));

// Scope the simulation's legacy random calls to synchronous work only.
function seeded<T>(rng: () => number, fn: () => T) {
  const previous = Math.random;
  Math.random = rng;
  try {
    return fn();
  } finally {
    Math.random = previous;
  }
}

function setup(name: Scene, seed: number, save: SaveData, map: MapId = "yard") {
  const g = startRun({
    map,
    tier: map === "fog" ? 3 : 1,
    charId: "scout",
    seed,
    clock: 1,
    save,
  });
  g.enemies = [];
  if (name === "lab") {
    for (const system of ["fuse", "lift"]) {
      for (const device of g.interact) {
        if (device.kind !== "device" || device.system !== system) continue;
        g.px = device.x;
        g.pz = device.z;
        g.py = terrainY(g, g.px, g.pz) + 0.05;
        tryUseManual(g, save);
      }
    }
    if (!g.inVault) throw new Error("Could not activate the lab lift");
  }
  if (name === "upgrade") {
    g.pickups.push({ kind: "xp", x: g.px, z: g.pz, value: xpToNext(g.level) });
    step(g, idle, 1 / 60, save);
  }
  if (name !== "early") g.spawnBudget = -1e6;
  const breach = name === "breach";
  if (breach) {
    g.realT = g.stageT = 100;
    for (let i = 0; i < 9; i++) {
      const id = i % 2 ? g.weapons[0].id : "lightning";
      g.overlay = {
        kind: "level",
        offers: [
          { kind: i === 0 ? "newWeapon" : "weapon", id, rarity: "rare" },
        ],
      };
      pickOffer(g, 0, save);
      if (!g.weapons.some((w) => w.id === id))
        throw new Error("Breach loadout unavailable");
      g.level++;
    }
  }
  const count = breach
    ? 36
    : name.startsWith("horde")
      ? Number(name.slice(5))
      : name === "stress"
        ? 550
        : name === "boss"
          ? 41
          : name === "early"
            ? 8
            : 0;
  let candidate = 0;
  for (let i = 0; i < count; i++) {
    const boss = i === 0 && (name === "boss" || name === "stress");
    spawnEnemy(
      g,
      boss
        ? "stageboss"
        : YARD_MIX[i % YARD_MIX.length],
      breach ? 75 : name === "early" ? 25 : 100000,
      name === "early" ? 5 : 0,
      boss ? 3 : 2,
      { boss },
    );
    const e = g.enemies.at(-1)!;
    for (let j = 0; j < 100; j++) {
      const a = candidate++ * 2.399963,
        r = boss ? 12 : 5 + Math.sqrt(candidate) * 0.89;
      const x =
          g.px +
          (breach
            ? ((candidate % 9) - 4) * 1.65 + Math.sin(a) * 0.45
            : Math.sin(a) * r),
        z =
          g.pz +
          (breach
            ? 5 + Math.floor(candidate / 9) * 1.6 + Math.cos(a) * 0.5
            : Math.cos(a) * r);
      if (obstructed(x, z, e.r, g.map)) continue;
      Object.assign(e, { x, z, y: terrainY(g, x, z), born: -2 });
      break;
    }
  }
  return g;
}

function aiState(g: GameState, e: Enemy) {
  if (e.dead || e.hp <= 0) return "dead";
  if (g.powerT.time) return "paused";
  if (e.stunT > 0) return "stunned";
  if (e.boss && g.realT - e.born < ENTRANCE) return "entering";
  if (e.spitT) return "spitting";
  if (e.strikeT > 0) return "striking";
  if (e.climbing) return "climbing";
  if (e.kind === "frog") return "fleeing";
  if (e.ally) return "ally";
  return e.speed > 0 ? "pursuing" : "stationary";
}

export function installDebug(
  engine: () => Promise<View>,
  mount: (g: GameState, save: SaveData, touch: boolean) => void,
  refresh: () => void,
  current: () => { game: GameState; view: View; controlled: boolean } | null,
) {
  let view: View,
    g: GameState,
    save: SaveData,
    name: Scene,
    rng: () => number,
    tick = 0;
  function check() {
    const run = current();
    if (!g || !run?.controlled || run.game !== g)
      throw new Error("Load a debug scene first");
  }
  let drawCalls = 0,
    triangles = 0;
  function draw(frameMs?: number) {
    // Three resets counters on the next animation frame, before the next inspection.
    const { info } = view.renderer;
    info.reset();
    view.sync(g, frameMs);
    drawCalls = info.render.drawCalls;
    triangles = info.render.triangles;
  }
  let liveFrame:
    | {
        frameMs: number;
        simulationMs: number;
        drawCalls: number;
        triangles: number;
      }
    | undefined;
  function stats(view: View) {
    const { info, domElement, backend } = view.renderer;
    const memory = (
      performance as Performance & { memory?: { usedJSHeapSize: number } }
    ).memory;
    return {
      renderer: "device" in backend ? "webgpu" : "webgl",
      preset: graphicsPreset(),
      graphics: { ...graphics },
      width: domElement.width,
      height: domElement.height,
      drawCalls,
      triangles,
      gpuMs: view.gpuMilliseconds || null,
      memory: { ...info.memory, heapBytes: memory?.usedJSHeapSize ?? null },
    };
  }
  function inspect({ allEnemies = false } = {}) {
    const run = current();
    if (!run) return null;
    const { game: g, view, controlled } = run;
    const {
      px,
      py,
      pz,
      vx,
      vy,
      vz,
      hp,
      yaw,
      grounded,
      sliding,
      level,
      xp,
      kills,
      phase,
      realT,
      seed,
    } = g;
    const rig = view["rig"],
      action = view.player.children[0]?.userData.anim;
    const ai = (allEnemies ? g.enemies : g.enemies.slice(0, 8)).map((e) => {
      // Route queries update the shared navigation cache, so leave live paths untouched.
      const next =
        controlled && !g.inVault && !e.flying ? chaseTarget(g, e) : null;
      return {
        id: e.id,
        kind: e.kind,
        state: aiState(g, e),
        distance: Math.hypot(e.x - px, e.z - pz),
        attackCd: e.attackCd,
        hitCd: e.hitCd,
        freezeT: e.freezeT,
        stunT: e.stunT,
        flying: e.flying,
        elite: e.elite,
        miniboss: e.miniboss,
        x: e.x,
        y: e.y,
        z: e.z,
        hp: e.hp,
        boss: e.boss,
        strikeT: e.strikeT,
        blocked: !g.inVault && !e.flying && obstructed(e.x, e.z, e.r, g.map),
        next: next ? { x: next.x, z: next.z, over: !!next.over } : null,
      };
    });
    return {
      scene: controlled ? name : "live",
      seed,
      tick: controlled ? tick : null,
      player: { px, py, pz, vx, vy, vz, hp, yaw, grounded, sliding },
      animation: {
        clip: action?.getClip().name,
        time: action?.time,
        phase: rig?.phase,
        weight: rig?.weight,
        aim: rig?.aim,
        feet: rig?.feet.map((f) => ({
          planted: f.planted,
          goal: f.leg.goal.toArray(),
        })),
      },
      camera: {
        yaw: g.camYaw,
        pitch: g.lookPitch,
        position: view.camera.position.toArray(),
        quaternion: view.camera.quaternion.toArray(),
        fov: view.camera.fov,
      },
      gameplay: {
        realT,
        map: g.map,
        charId: g.charId,
        level,
        xp,
        kills,
        phase,
        inVault: g.inVault,
        stage: g.stage,
        stageT: g.stageT,
        gold: g.gold,
        wave: waveState(g),
        weapons: structuredClone(g.weapons),
        stats: Object.fromEntries(
          (Object.keys(g.stats) as StatId[]).map((id) => [
            id,
            finalStat(id, g.stats[id]),
          ]),
        ),
        upgrades: structuredClone({
          tomes: g.tomes,
          items: g.items,
          offers: g.overlay.kind === "level" ? g.overlay.offers : [],
        }),
        overlay: g.overlay.kind,
        enemies: g.enemies.length,
        shots: g.shots.length,
        pickups: g.pickups.length,
      },
      collision: {
        terrain: terrainY(g, px, pz),
        blocked: !g.inVault && obstructed(px, pz, 0.4, g.map),
      },
      ai,
      stats: { ...stats(view), ...(!controlled && liveFrame) },
    };
  }
  function simulate(input?: Partial<Input>) {
    check();
    tick++;
    const scripted =
      name === "animation"
        ? { mz: 1, jump: tick % 180 === 90, slide: tick % 180 > 140 }
        : name === "exploration"
          ? { mz: 1 }
          : {};
    if (name === "camera") g.camYaw = (tick * Math.PI) / 90;
    if (g.overlay.kind === "none")
      seeded(rng, () =>
        step(g, { ...idle, ...(input ?? scripted) }, 1 / 60, save),
      );
    view.debugTime = ((tick + 1) * 1000) / 60;
  }
  function advance(input?: Partial<Input>, frameMs?: number) {
    const start = performance.now();
    simulate(input);
    const updated = performance.now();
    draw(frameMs);
    if (tick % 6 === 0 || g.overlay.kind !== "none") refresh();
    return { simulation: updated - start, cpu: performance.now() - start };
  }
  const api = {
    scenes,
    /** Loads a scene on Station 07, or on `map` for the exploration and horde scenes. */
    async scene(scene: Scene, seed = 42, map: MapId = "yard") {
      const runState = current();
      if (runState && !runState.controlled)
        throw new Error("Return to the menu before loading a debug scene");
      if (!scenes.includes(scene))
        throw new Error("Unknown debug scene: " + scene);
      view = await engine();
      const temporary = defaultSave(),
        random = mulberry32(seed);
      const run = seeded(random, () => setup(scene, seed, temporary, map));
      await view.prepare(run.map, false, () => true, run);
      mount(run, temporary, scene === "touch");
      g = run;
      save = temporary;
      rng = random;
      name = scene;
      tick = 0;
      Object.assign(view.chase, new ChaseCamera());
      view.animClock = 0;
      view.debugTime = 1000 / 60;
      view.setOperator(g.charId);
      view.enterMap(g);
      draw();
      return inspect();
    },
    inspect,
    /** Where this stage's generated map put its landmarks, or null for an authored layout. */
    layout() {
      check();
      const plan = g.map === "yard" ? yardPlan() : null;
      if (plan) return {
        map: g.map, seed: plan.seed, stations: plan.stations, compounds: plan.compounds, towers: plan.towers,
        reactor: { x: plan.reactor.x, z: plan.reactor.z }, pads: plan.pads,
      };
      const open = openPlan(g.map);
      return open ? { map: g.map, seed: open.seed, models: open.models, spots: open.spots } : null;
    },
    camera(yaw: number, pitch = 0) {
      check();
      g.camYaw = yaw;
      g.lookPitch = pitch;
      view.chase.snap();
      draw();
      return inspect()!.camera;
    },
    step(frames = 1, input?: Partial<Input>) {
      check();
      if (!Number.isSafeInteger(frames) || frames < 1)
        throw new Error("Invalid tick count");
      for (let i = 0; i < frames; i++) advance(input);
      refresh();
      return inspect();
    },
    fastForward(frames: number, input?: Partial<Input>) {
      check();
      if (!Number.isSafeInteger(frames) || frames < 1)
        throw new Error("Invalid tick count");
      for (let i = 0; i < frames; i++) simulate(input);
      draw();
      refresh();
      return inspect();
    },
    async benchmark(frames = 60, warmup = 10) {
      check();
      if (
        !Number.isInteger(frames) ||
        frames < 1 ||
        !Number.isInteger(warmup) ||
        warmup < 0
      )
        throw new Error("Invalid sample count");
      let last = await raf(),
        simulation = 0,
        cpu = 0;
      const times: number[] = [],
        gpu: number[] = [];
      let previousMs = 1000 / 60;
      for (let i = -warmup; i < frames; i++) {
        const sample = advance(undefined, previousMs);
        const now = await raf();
        previousMs = now - last;
        if (i >= 0) {
          times.push(now - last);
          simulation += sample.simulation;
          cpu += sample.cpu;
          if (view.gpuMilliseconds > 0) gpu.push(view.gpuMilliseconds);
        }
        last = now;
      }
      times.sort((a, b) => a - b);
      const percentile = (p: number) => times[Math.ceil(p * frames) - 1];
      return {
        scene: name,
        seed: g.seed,
        frames,
        warmup,
        enemies: g.enemies.length,
        fps: (1000 * frames) / times.reduce((a, b) => a + b, 0),
        p50: percentile(0.5),
        p95: percentile(0.95),
        p99: percentile(0.99),
        longFrames: times.filter((t) => t > 50).length,
        simulationMs: simulation / frames,
        cpuMs: cpu / frames,
        ...stats(view),
        gpuMs: gpu.length ? gpu.reduce((a, b) => a + b, 0) / gpu.length : null,
      };
    },
    /** Every instanced draw with its live count and triangles per instance, heaviest first. */
    instanced() {
      check();
      const rows: { name: string; material: string; count: number; triangles: number }[] = [];
      view.scene.traverse((node) => {
        if (!(node instanceof THREE.InstancedMesh) || !node.visible || !node.count) return;
        const g = node.geometry, per = (g.index ? g.index.count : g.attributes.position.count) / 3;
        const material = Array.isArray(node.material) ? node.material[0] : node.material;
        rows.push({ name: node.name, material: material?.name || material?.type, count: node.count, triangles: per * node.count });
      });
      return rows.sort((a, b) => b.triangles - a.triangles);
    },
    /** Meshes whose bounds come within `radius` metres of a point (the player by default), largest first. */
    near(radius = 4, x?: number, z?: number) {
      check();
      const at = new THREE.Vector3(x ?? g.px, 0, z ?? g.pz), box = new THREE.Box3(), size = new THREE.Vector3();
      const found: { name: string; material: string; type: string; center: number[]; size: number[] }[] = [];
      view.scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || !node.visible || node instanceof THREE.InstancedMesh) return;
        box.setFromObject(node);
        if (box.isEmpty()) return;
        at.y = THREE.MathUtils.clamp(at.y, box.min.y, box.max.y);
        if (box.distanceToPoint(at) > radius) return;
        const material = Array.isArray(node.material) ? node.material[0] : node.material;
        let name = node.name, parent = node.parent;
        while (!name && parent) { name = parent.name; parent = parent.parent; }
        found.push({ name, material: material?.name || material?.type, type: node.geometry.type,
          center: box.getCenter(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), size: box.getSize(size).toArray().map((v) => +v.toFixed(2)) });
      });
      return found.sort((a, b) => b.size[0] * b.size[1] * b.size[2] - a.size[0] * a.size[1] * a.size[2]);
    },
  };
  Object.assign(window, { __GAME_DEBUG__: api });
  return (view: View, frameMs: number, simulationMs: number) => {
    const { drawCalls, triangles } = view.renderer.info.render;
    liveFrame = { frameMs, simulationMs, drawCalls, triangles };
  };
}
