import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultSave } from "../src/save.ts";
import { startRun, step, tryUse } from "../src/sim/game.ts";

test("run starts with a weapon and spawns the horde", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 7 });
  assert.equal(g.weapons.length, 1);
  assert.ok(g.interact.some((it) => it.kind === "chest"));
  for (let i = 0; i < 90; i++) {
    step(g, { mx: 0.4, mz: 0.2, jump: false, slam: false, flex: false }, 1 / 30, save);
  }
  assert.ok(g.enemies.length > 0);
  assert.ok(g.kills >= 0);
  assert.equal(g.over, false);
});

test("slam does not apply fall damage", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 11 });
  const hp = g.hp;
  step(g, { mx: 0, mz: 0, jump: true, slam: false, flex: false }, 1 / 30, save);
  for (let i = 0; i < 8; i++) step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  step(g, { mx: 0, mz: 0, jump: false, slam: true, flex: false }, 1 / 30, save);
  for (let i = 0; i < 40; i++) step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.ok(g.hp >= hp - 1);
});

test("clock does not double-scale the stage timer", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 8, seed: 3 });
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1, save);
  assert.ok(Math.abs(g.stageT - 8) < 0.05);
});

test("fresh saves keep Boss Curse shrines off the map", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 21 });
  assert.equal(g.interact.some((it) => it.kind === "curse"), false);
});

test("Fog Cemetery places pumpkins, a crypt key, and a crypt", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  assert.equal(g.interact.filter((it) => it.kind === "pot" && it.pumpkin).length, 105);
  assert.ok(g.interact.some((it) => it.kind === "cryptkey"));
  assert.ok(g.interact.some((it) => it.kind === "crypt"));
});

test("a mid-stage swarm replaces the normal spawn pool", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 4 });
  g.stageT = 241;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  g.enemies = [];
  g.spawnBudget = 8;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.ok(g.enemies.length > 0);
  assert.ok(g.enemies.every((e) => e.kind === "shambler"));
});

test("challenge shrine fights pay a chest only after the pack dies", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 5 });
  g.interact.push({ kind: "challenge", x: g.px, z: g.pz, used: false });
  const shrine = g.interact.find((it) => it.kind === "challenge")!;
  g.px = shrine.x;
  g.pz = shrine.z;
  const before = g.interact.filter((it) => it.kind === "chest" && it.free).length;
  tryUse(g, save);
  assert.equal(g.challengeFight, true);
  assert.equal(g.interact.filter((it) => it.kind === "chest" && it.free).length, before);
  for (const e of g.enemies) if (e.challenge) e.hp = 0;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.equal(g.challengeFight, false);
  assert.ok(g.interact.filter((it) => it.kind === "chest" && it.free).length > before);
});
