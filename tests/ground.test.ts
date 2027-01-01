import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { LOOKS } from "../src/atmosphere.ts";
import { ChaseCamera } from "../src/camera.ts";
import { CHUNK, floorRadius, GroundMesh, marksSpan } from "../src/ground.ts";
import { mulberry32 } from "../src/math.ts";
import { defaultSave } from "../src/save.ts";
import { startRun, step, terrainY } from "../src/sim/game.ts";
import { trails } from "../src/sim/trails.ts";
import { arenaRadius, blockedShot } from "../src/sim/yard.ts";
import "./seed.ts";

const maps = ["yard", "dune", "fog"] as const;
const runOn = (map: (typeof maps)[number], challenge: string | null = null) => {
  const save = defaultSave();
  return { save, g: startRun({ map, tier: 1, charId: "scout", clock: 1, save, seed: 6, challenge }) };
};

test("the floor and its markings cover the whole playable disk, and the view past its edge", () => {
  for (const map of maps) {
    const { g } = runOn(map);
    const height = (x: number, z: number) => terrainY(g, x, z);
    const ground = new GroundMesh(floorRadius(map, false, LOOKS[map].far), height);
    const has = (x: number, z: number) => ground.chunks.some(({ box }) =>
      x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z);
    for (let a = 0; a < 360; a += 3) for (const r of [0, 60, 101, 103, 125, arenaRadius(map), arenaRadius(map) + LOOKS[map].far - 12]) {
      const x = Math.cos(a * Math.PI / 180) * r, z = Math.sin(a * Math.PI / 180) * r;
      assert.ok(has(x, z), `${map}: no floor at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
    assert.ok(marksSpan(map) / 2 >= arenaRadius(map) + 2, `${map}: markings stop short`);
    // The surface follows the terrain players walk on.
    const { position } = ground.geometry.attributes;
    for (let i = 0; i < position.count; i += 97) {
      assert.ok(Math.abs(position.getY(i) - height(position.getX(i), position.getZ(i))) < 1e-4);
    }
  }
});

test("floor detail keeps one scale however large the floor is", () => {
  const flat = () => 0;
  const scale = (radius: number) => {
    const { position, uv } = new GroundMesh(radius, flat, 17).geometry.attributes;
    return Math.max(...Array.from({ length: 50 }, (_, i) => Math.abs(uv.getX(i * 7 + 1) / position.getX(i * 7 + 1) * 17 - 1) || 0));
  };
  assert.ok(scale(64) < 1e-3 && scale(190) < 1e-3);
});

test("culling at any heading keeps every visible patch of floor and drops the rest", () => {
  const rnd = mulberry32(12);
  for (const map of maps) {
    const { g } = runOn(map);
    const height = (x: number, z: number) => terrainY(g, x, z);
    const depth = LOOKS[map].far;
    const ground = new GroundMesh(floorRadius(map, false, depth), height);
    const drawn = () => {
      const { index, drawRange } = ground.geometry;
      const seen = new Set<string>();
      const { position } = ground.geometry.attributes;
      for (let i = 0; i < drawRange.count; i += 6) {
        // The first and last corner of each cell span it, so their middle is inside one chunk.
        const a = index!.getX(i), d = index!.getX(i + 4);
        const x = (position.getX(a) + position.getX(d)) / 2, z = (position.getZ(a) + position.getZ(d)) / 2;
        seen.add(Math.floor(x / CHUNK) + "," + Math.floor(z / CHUNK));
      }
      return seen;
    };
    const frustum = new THREE.Frustum(), forward = new THREE.Vector3();
    let most = 0;
    for (const aspect of [390 / 844, 16 / 9]) for (let turn = 0; turn < 360; turn += 9) {
      const camera = new THREE.PerspectiveCamera(52, aspect, .12, 260);
      const a = rnd() * 7, r = rnd() * arenaRadius(map);
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      new ChaseCamera().update(camera, { px, pz, py: height(px, pz), camYaw: turn * Math.PI / 180, lookPitch: rnd() - .5 }, height, .016);
      frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      camera.getWorldDirection(forward);
      const count = ground.cull(frustum, camera.position, forward, depth);
      most = Math.max(most, count / ground.chunks.length);
      const seen = drawn();
      assert.equal(seen.size, count);
      // Trace rays through the frame. Whatever floor they reach before the haze closes must be drawn.
      for (let i = 0; i < 60; i++) {
        const ray = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, .5).unproject(camera).sub(camera.position).normalize();
        for (let t = 1; t < depth * 1.6; t += .4) {
          const x = camera.position.x + ray.x * t, y = camera.position.y + ray.y * t, z = camera.position.z + ray.z * t;
          if (y > height(x, z) + .1) continue;
          if (ray.dot(forward) * t < depth - 1 && Math.hypot(x, z) < arenaRadius(map) + depth - CHUNK) {
            assert.ok(seen.has(Math.floor(x / CHUNK) + "," + Math.floor(z / CHUNK)),
              `${map}: hole at ${x.toFixed(1)}, ${z.toFixed(1)} heading ${turn}`);
          }
          break;
        }
      }
    }
    assert.ok(most < .12, `${map}: drew ${(most * 100).toFixed(1)}% of the floor`);
  }
});

test("a steady camera leaves the index alone", () => {
  const ground = new GroundMesh(160, () => 0);
  const camera = new THREE.PerspectiveCamera(52, .5, .12, 260);
  const frustum = new THREE.Frustum(), forward = new THREE.Vector3();
  const chase = new ChaseCamera();
  const look = (px: number, camYaw: number) => {
    chase.update(camera, { px, pz: 3, py: 0, camYaw, lookPitch: 0 }, () => 0, .016);
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    ground.cull(frustum, camera.position, camera.getWorldDirection(forward), 48);
    return ground.geometry.index!.version;
  };
  const first = look(3, 1);
  assert.equal(look(3.01, 1), first);
  assert.ok(look(3, 2.6) > first);
});

test("trails run through the gaps in cover and stay inside the arena", () => {
  for (const [map, rows] of Object.entries(trails)) for (const { half, points } of rows) {
    for (const [i, [x, z]] of points.entries()) {
      assert.ok(Math.hypot(x, z) < arenaRadius(map));
      if (!i) continue;
      const [ax, az] = points[i - 1];
      assert.ok(!blockedShot(ax, az, x, z, map, half * .6), `${map}: trail blocked between ${ax},${az} and ${x},${z}`);
    }
  }
});

test("the Burn Grid floor burns out to the rim", () => {
  const { g, save } = runOn("dune", "dune-t1-burn");
  g.stats.enemyAmount.mul = 0;
  g.interact = [];
  g.px = arenaRadius("dune") * .7;
  g.pz = arenaRadius("dune") * .6;
  const wait = (from: number) => {
    g.stageT = from;
    const hp = g.hp;
    for (let i = 0; i < 30; i++) step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 60, save);
    return hp - g.hp;
  };
  assert.ok(wait(5.2) > 3, "standing at the rim was safe while the floor burned");
  assert.ok(wait(1) <= 0, "the floor should be cool between burns");
});

test("baked contact shade stays local and overlapping cover cannot black out the floor", () => {
  const floor = new GroundMesh(20,()=>0);
  const positions = floor.geometry.attributes.position;
  const colors = new Float32Array(positions.count*3).fill(1);
  const wall = {kind:"wall" as const, x:0, z:0, width:4, depth:1};
  floor.bakeOcclusion([wall,wall],colors);
  for (let i=0; i<positions.count; i++) {
    const r = Math.hypot(positions.getX(i),positions.getZ(i));
    if (r===0) assert.ok(Math.abs(colors[3*i]-.76)<1e-5);
    if (r>7) assert.equal(colors[3*i],1);
  }
  floor.geometry.dispose();
});

test("Station 07 frames the shoulder immediately at every heading and centers portrait play", () => {
  for (const aspect of [16/9, 9/16]) for (const vault of [true,false]) {
    const chase = new ChaseCamera();
    const camera = new THREE.PerspectiveCamera(60, aspect, .05, 200);
    for (const camYaw of [0, Math.PI/2, Math.PI, -Math.PI/2]) {
      chase.snap();
      chase.update(camera, {px:0,py:0,pz:0,camYaw,lookPitch:0}, () => 0, 1/60, {yard:!vault,vault});
      const head = new THREE.Vector3(0,1.76,0).project(camera);
      assert.ok(aspect > 1 ? head.x < -.08 && head.x > -.4 : Math.abs(head.x)<.001);
      assert.ok(head.y < .1 && head.y > -.6);
    }
  }
});

test("terrain range uploads reproduce the complete draw buffer while turning", () => {
  const ground = new GroundMesh(160, (x, z) => Math.sin(x) + Math.cos(z));
  const index = ground.geometry.index!;
  assert.notEqual(index.usage, THREE.DynamicDrawUsage);
  const uploaded = index.array.slice();
  const camera = new THREE.PerspectiveCamera(52, 16 / 9, .12, 260);
  const frustum = new THREE.Frustum(), forward = new THREE.Vector3();
  let partial = false;
  for (let frame = 0; frame < 180; frame++) {
    const angle = frame * Math.PI / 90;
    camera.position.set(45 * Math.sin(angle), 6, 45 * Math.cos(angle));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    ground.cull(frustum, camera.position, camera.getWorldDirection(forward), 88);
    const count = ground.geometry.drawRange.count;
    for (const range of index.updateRanges) {
      uploaded.set(index.array.subarray(range.start, range.start + range.count), range.start);
      if (range.count < count) partial = true;
    }
    index.clearUpdateRanges();
    assert.deepEqual(uploaded.subarray(0, count), index.array.subarray(0, count));
  }
  assert.ok(partial);
});
