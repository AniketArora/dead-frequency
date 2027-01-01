import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultSave } from "../src/save.ts";
import { layoutMap, planSeed, startRun, terrainY, tryUseManual } from "../src/sim/game.ts";
import { generateYard, trailGap } from "../src/sim/yard-gen.ts";
import { generateDune, generateFog } from "../src/sim/open-gen.ts";
import { CABLE_CLEARANCE, arenaRadius, blocks, blocksFor, obstructed, secretSpots, stations, yardPads, yardPlan } from "../src/sim/yard.ts";
import { hangHeight, zips } from "../src/sim/expedition.ts";
import type { GameState } from "../src/sim/types.ts";
import "./seed.ts";

const run = (map: "yard" | "dune" | "fog", seed: number) =>
  startRun({ map, tier: map === "fog" ? 3 : 1, charId: "scout", clock: 1, save: defaultSave(), seed });

/** Every square metre an operator can walk to from the middle of the map. */
function walkable(map: string) {
  const radius = arenaRadius(map), width = 2 * radius + 1, seen = new Uint8Array(width * width), queue = [[0, 0]];
  while (queue.length) {
    const [x, z] = queue.pop()!;
    const i = (x + radius) * width + z + radius;
    if (seen[i]) continue;
    seen[i] = 1;
    if (Math.hypot(Math.abs(x) + .5, Math.abs(z) + .5) > radius - 2 || obstructed(x, z, .6, map)) { seen[i] = 2; continue; }
    queue.push([x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]);
  }
  return (px: number, pz: number) => {
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const x = Math.round(px) + dx, z = Math.round(pz) + dz;
      if (Math.abs(x) <= radius && Math.abs(z) <= radius && seen[(x + radius) * width + z + radius] === 1) return true;
    }
    return false;
  };
}

test("a seed always builds the same Station 07, and different seeds build different ones", () => {
  const a = JSON.stringify(generateYard(77)), b = JSON.stringify(generateYard(77)), c = JSON.stringify(generateYard(78));
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(JSON.stringify(generateDune(5)), JSON.stringify(generateDune(5)));
  assert.equal(JSON.stringify(generateFog(5)), JSON.stringify(generateFog(5)));
});

test("the relays, stations and finds land somewhere new on every run", () => {
  const seen = { pads: new Set<string>(), stations: new Set<string>(), secrets: new Set<string>() };
  for (const seed of [3, 17, 256, 9001, 123456]) {
    run("yard", seed);
    assert.ok(yardPlan(), "an Expedition run generates its map");
    assert.equal(stations.length, 8);
    assert.equal(new Set(stations.map(s => s.name)).size, 8);
    assert.equal(yardPads.length, 9);
    seen.pads.add(JSON.stringify(yardPads));
    seen.stations.add(JSON.stringify(stations.map(s => [s.x, s.z])));
    seen.secrets.add(JSON.stringify(secretSpots("yard")));
  }
  for (const set of Object.values(seen)) assert.equal(set.size, 5);
});

test("every relay, chest, secret and device on a generated map can be walked to", () => {
  for (const map of ["yard", "dune", "fog"] as const) for (const seed of [1, 42, 31337, 8080]) {
    const g = run(map, seed);
    const reached = walkable(map);
    for (const it of g.interact) {
      assert.ok(!obstructed(it.x, it.z, .5, map), `${map} ${seed}: ${it.kind} stands in cover`);
      assert.ok(reached(it.x, it.z), `${map} ${seed}: ${JSON.stringify(it)}`);
    }
  }
});

test("generated roads stay open for an operator end to end, and nothing stands on them", () => {
  for (const seed of [5, 66, 4242]) {
    const plan = generateYard(seed);
    for (const b of plan.blocks) {
      for (const [x, z] of [[b.x, b.z], [b.x - b.width / 2, b.z], [b.x + b.width / 2, b.z], [b.x, b.z - b.depth / 2], [b.x, b.z + b.depth / 2]]) {
        assert.ok(trailGap(plan.roads, x, z) > -.3, `seed ${seed}: ${b.kind} at ${b.x},${b.z} sits on a road`);
      }
    }
    // Every station and compound is on the network.
    for (const s of plan.stations) assert.ok(trailGap(plan.roads, s.x, s.z) < 0, `seed ${seed}: ${s.name} has a road`);
    for (const c of plan.compounds) assert.ok(trailGap(plan.roads, c.x, c.z) < 0, `seed ${seed}: compound ${c.x},${c.z} has a road`);
  }
});

test("a generated cable clears the ground the whole way across", () => {
  let cables = 0;
  for (let seed = 1; seed <= 40; seed++) for (const stage of [1, 2, 3]) {
    const plan = planSeed(seed * 7919, stage);
    layoutMap({ map: "yard", cover: plan, plan });
    const ground = (x: number, z: number) => terrainY({ map: "yard", inVault: false, seed: plan } as GameState, x, z);
    for (const zip of zips) {
      cables++;
      for (let t = 0; t <= 1; t += .02) {
        const x = zip.ax + (zip.bx - zip.ax) * t, z = zip.az + (zip.bz - zip.az) * t;
        const clear = hangHeight(ground, x, z) - ground(x, z);
        assert.ok(clear >= CABLE_CLEARANCE - .2, `plan ${plan}: the cable at ${x.toFixed(1)},${z.toFixed(1)} hangs ${clear.toFixed(1)} m up`);
      }
    }
  }
  // Most stations still get their cables.
  assert.ok(cables > 240, `${cables} cables over 120 stations`);
});

test("the open maps lay out the same whatever Station 07 stood before", () => {
  const layout = (g: GameState) => JSON.stringify(g.interact.map(it => [it.kind, it.x.toFixed(2), it.z.toFixed(2)]));
  const first = layout(run("dune", 50));
  run("yard", 4321);
  assert.equal(layout(run("dune", 50)), first);
});

test("each stage is a new map, and the operator arrives on open ground", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 3, charId: "scout", clock: 1, save, seed: 99 });
  const first = JSON.stringify(blocks.map(b => [b.x, b.z]));
  g.px = 60; g.pz = -40;
  g.interact.push({ kind: "portal", x: g.px, z: g.pz });
  g.py = terrainY(g, g.px, g.pz) + .05;
  tryUseManual(g, save);
  assert.equal(g.stage, 2);
  assert.equal(g.plan, planSeed(99, 2));
  assert.notEqual(JSON.stringify(blocks.map(b => [b.x, b.z])), first);
  assert.deepEqual([g.px, g.pz], [0, 0]);
  assert.ok(!obstructed(0, 0, 1));
  assert.ok(g.interact.some(it => it.kind === "charge"));
});

test("Dead Air and runs saved before maps were generated keep the authored Station 07", () => {
  const air = startRun({ map: "yard", tier: 1, charId: "scout", clock: 1, save: defaultSave(), seed: 12, deadAir: true });
  assert.equal(air.plan, 0);
  assert.equal(yardPlan(), null);
  assert.deepEqual([stations[0].x, stations[0].z], [0, 124]);
  const old = run("yard", 13) as GameState;
  delete old.plan;
  layoutMap(old);
  assert.equal(yardPlan(), null);
  layoutMap({ map: "fog", cover: 0 });
  assert.deepEqual(secretSpots("fog")[0], [8, -6]);
  run("dune", 14);
  assert.ok(blocksFor("dune").length > 40);
});
