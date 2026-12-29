import assert from "node:assert/strict";
import { test } from "node:test";
import { countdown, describeUse, fieldHint, objective, swarmIn } from "../src/hints.ts";
import { defaultSave } from "../src/save.ts";
import { startRun, step, useTarget } from "../src/sim/game.ts";
import type { GameState } from "../src/sim/types.ts";
import "./seed.ts";

const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };

function run(map: "yard" | "dune" | "fog" = "yard", charId = "scout") {
  const save = defaultSave();
  const g = startRun({ map, tier: 1, charId, save, clock: 1, seed: 3 });
  g.stats.enemyAmount.mul = 0;
  g.enemies = [];
  // Keep only what sets the objective, so nothing underfoot takes the line.
  g.interact = g.interact.filter((it) => it.kind === "bossportal" || it.kind === "cryptkey" || it.kind === "crypt");
  return { g, save };
}

const at = (g: GameState, t: number) => {
  g.realT = t;
  return g;
};

test("a first run opens with the controls, then the relay, then the slam, on every map", () => {
  for (const map of ["yard", "dune", "fog"] as const) {
    const { g, save } = run(map);
    assert.match(fieldHint(at(g, 0), save, false), /^WASD to move · Weapons fire automatically$/);
    assert.match(fieldHint(at(g, 5.9), save, true), /^Drag the left side to move · Weapons fire automatically$/);
    assert.match(fieldHint(at(g, 7), save, false), /cyan ring/);
    assert.match(fieldHint(at(g, 15), save, false), /slam impact/);
  }
});

test("the opening tips hold even while the first walkers close in", () => {
  const { g, save } = run();
  g.stats.enemyAmount.mul = 1;
  let nearest = Infinity;
  while (g.realT < 5.9) {
    step(g, idle, 1 / 60, save);
    for (const e of g.enemies) nearest = Math.min(nearest, Math.hypot(e.x - g.px, e.z - g.pz));
    assert.match(fieldHint(g, save, false), /Weapons fire automatically/);
  }
  assert.ok(nearest < 16, "nobody came");
});

test("the objective follows the lessons, and a powered relay is not taught twice", () => {
  const { g, save } = run();
  g.chargesDone = 1;
  assert.match(fieldHint(at(g, 7), save, false), /slam impact/);
  assert.equal(fieldHint(at(g, 21), save, false), "Find the boss arch");
  const arch = g.interact.find((it) => it.kind === "bossportal")!;
  if (arch.kind === "bossportal") arch.discovered = true;
  assert.match(fieldHint(g, save, false), /^Boss arch · \d+ m$/);
});

test("Titan learns to brace before the relay", () => {
  const { g, save } = run("yard", "flex");
  assert.match(fieldHint(at(g, 7), save, true), /^Brace/);
  assert.match(fieldHint(at(g, 11), save, true), /cyan ring/);
});

test("danger and the thing underfoot come before any lesson", () => {
  const { g, save } = run();
  g.interact.push({ kind: "charge", x: g.px, z: g.pz, charge: 0.4, used: false });
  assert.equal(fieldHint(at(g, 1), save, false), "HOLD RELAY · 40%");
  g.zones.push({ x: g.px, z: g.pz, r: 3, life: 2, arm: 1, dmg: 10, kind: "hazard", weapon: "burst", proc: 0 });
  assert.equal(fieldHint(g, save, false), "Move out of the warning ring");
});

test("the Fog objective walks through key, crypt, wait and return", () => {
  const { g, save } = run("fog");
  at(g, 30);
  const key = g.interact.find((it) => it.kind === "cryptkey")!;
  g.px = key.x > 0 ? key.x - 70 : key.x + 70;
  g.pz = key.z;
  assert.equal(fieldHint(g, save, false), "Find the crypt key");
  g.px = key.x + 20;
  assert.equal(fieldHint(g, save, false), "Crypt key · 20 m");
  g.cryptKey = true;
  g.interact = g.interact.filter((it) => it !== key);
  assert.match(fieldHint(g, save, false), /^Find the crypt · \d+ m$/);
  g.vaultOpened = true;
  g.stageT = 960 - 95;
  assert.equal(fieldHint(g, save, false), "Survive · Crypt portal in 1:35");
  g.phase = "swarm";
  assert.match(fieldHint(g, save, false), /^Return to the crypt · \d+ m$/);
});

test("inside the crypt the line explains the missing portal", () => {
  const { g, save } = run("fog");
  at(g, 200);
  g.inVault = true;
  g.stageT = 900;
  g.interact = [{ kind: "chest", x: 9, z: 9, free: false, vault: true }];
  assert.equal(fieldHint(g, save, false), "Loot the crypt · Portal opens in 1:00");
  g.interact = [];
  assert.equal(fieldHint(g, save, false), "Crypt cleared · Portal opens in 1:00");
  assert.equal(fieldHint(at(g, 12), save, false), "Crypt cleared · Portal opens in 1:00", "there is no relay down here to teach");
});

test("standing at a shrine names it and what it will do", () => {
  const { g, save } = run();
  g.interact = [{ kind: "greed", x: g.px, z: g.pz, used: false }];
  assert.match(fieldHint(at(g, 1), save, false), /^E · Greed shrine · \+\d+ gold, \+5% difficulty$/);
  assert.match(fieldHint(g, save, true), /^Greed shrine/);
  g.interact = [{ kind: "micro", x: g.px, z: g.pz, rarity: "common", uses: 2 }];
  g.gold = 0;
  assert.match(fieldHint(g, save, false), /^Microwave · NEED \d+ GOLD$/);
  g.gold = 1e6;
  assert.match(fieldHint(g, save, false), /Swap a common item/);
});

test("the open prompt follows the nearest chest and shows its cost", () => {
  const { g, save } = run();
  g.gold = 30;
  g.interact = [
    { kind: "chest", x: g.px + 2, z: g.pz, free: true },
    { kind: "chest", x: g.px, z: g.pz, free: false },
  ];
  assert.equal(fieldHint(g, save, false), "E · OPEN CHEST · 30 GOLD");
  g.gold = 0;
  assert.equal(fieldHint(g, save, true), "NEED 30 GOLD");
  g.px += 2;
  assert.equal(fieldHint(g, save, true), "OPEN FREE CHEST");
  g.px += 4;
  assert.equal(useTarget(g), null);
});

test("every manual interactable on every map has a real description", () => {
  const kinds = new Set<string>();
  for (const map of ["yard", "dune", "fog"] as const) {
    for (let seed = 1; seed <= 12; seed++) {
      const save = defaultSave();
      save.runs = 5;
      const g = startRun({ map, tier: 1, charId: "scout", save, clock: 1, seed });
      g.cryptKey = true;
      g.gold = 1e6;
      for (const it of g.interact) {
        g.px = it.x;
        g.pz = it.z;
        const target = useTarget(g);
        if (target !== it) continue;
        kinds.add(it.kind);
        assert.notEqual(describeUse(g, it), "Use", it.kind);
      }
    }
  }
  assert.ok(kinds.size >= 12, [...kinds].join());
});

test("the stage countdown uses the current stage's own timer", () => {
  const { g, save } = run();
  assert.equal(swarmIn(g), 600);
  g.stage = 3;
  g.stageT = 100;
  assert.equal(swarmIn(g), 380);
  assert.equal(countdown(61), "1:01");
  assert.equal(countdown(-3), "0:00");
  g.phase = "bossmap";
  g.interact = [];
  assert.equal(objective(g), "");
  assert.equal(fieldHint(at(g, 7), save, false), "", "the arena is not the place to teach the first relay");
});
