import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyOf } from "../src/assets.ts";
import { swingPose } from "../src/crowd.ts";
import { describeUse } from "../src/hints.ts";
import { mulberry32 } from "../src/math.ts";
import { defaultSave } from "../src/save.ts";
import { broadcast, OPENING, SPIT_WINDUP, startRun, step, STRIKE_WINDUP, tryUseManual, useTarget } from "../src/sim/game.ts";
import type { Enemy } from "../src/sim/types.ts";
import "./seed.ts";

const still = { mx: 0, mz: 0, jump: false, slam: false, flex: false };

/** A run with one walker standing in reach of the player and nothing else going on. */
function faceOff(more: Partial<Enemy> = {}) {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.interact = [];
  g.weapons = [];
  g.stats.evasion.mul = 0;
  g.stats.regen.mul = 0;
  g.stats.enemyAmount.mul = 1;
  while (!g.enemies.length) step(g, still, 1 / 60, save);
  g.stats.enemyAmount.mul = 0;
  const [e] = g.enemies;
  g.enemies = [e];
  Object.assign(e, { x: g.px + 1.6, z: g.pz, hp: 1e6, maxHp: 1e6, dmg: 20, speed: 0, ...more });
  g.hp = 100;
  return { g, save, e };
}

test("a touch lands only after its wind-up, at any frame rate", () => {
  for (const fps of [20, 30, 60, 144]) {
    const { g, save } = faceOff();
    const from = g.realT;
    while (g.hp === 100 && g.realT < from + 2) step(g, still, 1 / fps, save);
    const took = g.realT - from;
    assert.ok(took > STRIKE_WINDUP - 1e-6 && took < STRIKE_WINDUP + 2.1 / fps, `${fps} fps: ${took.toFixed(3)} s`);
  }
});

test("one enemy lands a blow every 0.7 s on a player who stands there", () => {
  const { g, save } = faceOff({ dmg: 5 });
  const at: number[] = [];
  for (let i = 0, hp = g.hp; i < 60 * 6; i++) {
    step(g, still, 1 / 60, save);
    if (g.hp < hp) at.push(g.realT);
    hp = g.hp;
  }
  assert.ok(at.length >= 8, `${at.length} blows`);
  for (let i = 1; i < at.length; i++) assert.ok(Math.abs(at[i] - at[i - 1] - .7) < .04, `gap ${(at[i] - at[i - 1]).toFixed(2)} s`);
});

test("stepping clear or jumping in the wind-up avoids the blow, and the enemy tries again", () => {
  const { g, save, e } = faceOff();
  for (let i = 0; i < 6; i++) step(g, still, 1 / 60, save);
  assert.ok(e.strikeT > 0, "the swing should have started");
  for (let i = 0; i < 24; i++) step(g, { ...still, mx: -1 }, 1 / 60, save);
  assert.equal(g.hp, 100);
  for (let i = 0; i < 12; i++) step(g, still, 1 / 60, save);
  e.x = g.px + 1.5;
  e.z = g.pz;
  for (let i = 0; i < 60; i++) step(g, still, 1 / 60, save);
  assert.ok(g.hp < 100);

  const hop = faceOff();
  for (let i = 0; i < 6; i++) step(hop.g, still, 1 / 60, hop.save);
  step(hop.g, { ...still, jump: true }, 1 / 60, hop.save);
  for (let i = 0; i < 24; i++) step(hop.g, still, 1 / 60, hop.save);
  assert.equal(hop.g.hp, 100);
});

test("a jump does not save the player from something that flies", () => {
  const { g, save } = faceOff({ flying: true });
  for (let i = 0; i < 6; i++) step(g, still, 1 / 60, save);
  step(g, { ...still, jump: true }, 1 / 60, save);
  for (let i = 0; i < 24; i++) step(g, still, 1 / 60, save);
  assert.ok(g.hp < 100);
});

test("Pulse breaks a swing that has already started", () => {
  const { g, save, e } = faceOff();
  for (let i = 0; i < 6; i++) step(g, still, 1 / 60, save);
  assert.ok(e.strikeT > 0);
  g.signal = 100;
  broadcast(g, save);
  e.x = g.px + 1.5;
  e.z = g.pz;
  for (let i = 0; i < 60; i++) step(g, still, 1 / 60, save);
  assert.equal(g.hp, 100);
});

/** A Cactus Spit ten metres away, ready to fire, with nothing else on the field. */
function spitter() {
  const { g, save, e } = faceOff({ kind: "spitter", dmg: 30 });
  Object.assign(e, { x: g.px + 10, z: g.pz, speed: 5, attackCd: 0 });
  return { g, save, e };
}

test("a Cactus Spit stands still and swells before every shot", () => {
  const { g, save, e } = spitter();
  const fired: number[] = [];
  let swelling = 0, moved = 0;
  for (let i = 0; i < 60 * 5; i++) {
    const before = g.bolts.length, x = e.x, already = e.spitT;
    step(g, still, 1 / 60, save);
    if (already) moved += Math.abs(e.x - x);
    if (e.spitT) swelling += 1 / 60;
    if (g.bolts.length > before) {
      fired.push(g.realT);
      assert.ok(Math.abs(swelling - SPIT_WINDUP) < .04, `warned for ${swelling.toFixed(2)} s`);
      swelling = 0;
    }
  }
  assert.ok(fired.length >= 2, `${fired.length} shots`);
  for (let i = 1; i < fired.length; i++) assert.ok(Math.abs(fired[i] - fired[i - 1] - 2) < .06);
  assert.ok(moved < .1, `it walked ${moved.toFixed(2)} m while swelling`);
});

test("Pulse stops a Cactus Spit that is about to fire, and it stays quiet while stunned", () => {
  const { g, save, e } = spitter();
  e.x = g.px + 6;
  while (!e.spitT) step(g, still, 1 / 60, save);
  g.signal = 100;
  broadcast(g, save);
  assert.ok(e.stunT > 0);
  while (e.stunT > 0) {
    step(g, still, 1 / 60, save);
    assert.equal(g.bolts.length, 0);
  }
});

/** A ring of Cactus Spits, all ready to fire at once, 6 to 20 m out. */
function battery(stageT: number) {
  const { g, save, e } = spitter();
  g.map = "dune";
  g.stageT = stageT;
  g.enemies = Array.from({ length: 24 }, (_, i) => {
    const a = i * 2.4, d = 6 + i * .6;
    return { ...e, id: 1000 + i, x: g.px + Math.cos(a) * d, z: g.pz + Math.sin(a) * d, speed: 0, zoneCd: {}, zoneCrit: {}, zoneFork: {} };
  });
  return { g, save };
}

test("a crowd of Cactus Spits takes turns, nearest first, and the pace builds with the stage", () => {
  const { g, save } = battery(0);
  while (!g.enemies.some((e) => e.spitT)) step(g, still, 1 / 60, save);
  assert.equal(g.enemies.filter((e) => e.spitT).length, 1, "one at a time, not a wall");
  assert.equal(g.enemies.find((e) => e.spitT)!.id, 1000, "the nearest goes first, where it can be seen");

  const pace = (stageT: number) => {
    const { g, save } = battery(stageT);
    let shots = 0;
    for (let i = 0; i < 60 * 10; i++) {
      const before = new Set(g.bolts);
      g.stageT = stageT;
      g.hp = 100;
      step(g, still, 1 / 60, save);
      shots += g.bolts.filter((b) => !before.has(b)).length;
    }
    return shots / 10;
  };
  const early = pace(60), late = pace(590);
  assert.ok(early > 1 && early < 2.5, `${early} shots a second after one minute`);
  assert.ok(late > early * 1.8 && late < 6, `${late} shots a second at the end`);
});

test("the one enemy that shoots has a body of its own", () => {
  assert.equal(bodyOf("spitter", "dune"), "cactus");
  for (const kind of ["shambler", "ghoul", "brute", "crawler"]) assert.notEqual(bodyOf(kind, "dune"), "cactus");
});

test("the body lunges on the frame the damage lands", () => {
  const start = swingPose(STRIKE_WINDUP, STRIKE_WINDUP, 9), late = swingPose(STRIKE_WINDUP * .35, STRIKE_WINDUP, 9);
  const hit = swingPose(1e-6, STRIKE_WINDUP, 9), after = swingPose(0, STRIKE_WINDUP, 0), done = swingPose(0, STRIKE_WINDUP, 1);
  assert.ok(late.lean < -.2 && late.glow > .5, "it should rock back and light up first");
  assert.ok(hit.lean > .3 && hit.reach > .3);
  // Nothing jumps between winding up, landing and recovering.
  assert.ok(Math.abs(start.lean) < .01 && Math.abs(hit.lean - after.lean) < .01 && Math.abs(hit.clip! - after.clip!) < .01);
  assert.deepEqual(done, { clip: undefined, lean: 0, reach: 0, glow: 0 });
});

test("quick and heavy attack poses keep the same impact frame and recover at different speeds", () => {
  const quickWindup = swingPose(STRIKE_WINDUP * .4, STRIKE_WINDUP, 1, "quick");
  const heavyWindup = swingPose(STRIKE_WINDUP * .4, STRIKE_WINDUP, 1, "heavy");
  assert.ok(heavyWindup.lean < quickWindup.lean);
  for (const style of ["quick", "heavy"] as const) {
    const before = swingPose(1e-6, STRIKE_WINDUP, 1, style);
    const after = swingPose(0, STRIKE_WINDUP, 0, style);
    assert.ok(Math.abs(before.clip! - after.clip!) < .01);
    assert.ok(Math.abs(before.reach - after.reach) < .01);
  }
  assert.equal(swingPose(0, STRIKE_WINDUP, .35, "quick").clip, undefined);
  assert.ok(swingPose(0, STRIKE_WINDUP, .35, "heavy").lean > 0);
});

test("the opening leaves time to find the controls, then reaches full strength", () => {
  const real = Math.random;
  try {
    for (const map of ["yard", "dune"] as const) {
      const lasted: number[] = [], firstHit: number[] = [];
      for (let seed = 1; seed <= 30; seed++) {
        Math.random = mulberry32(seed * 7919 + 13);
        const save = defaultSave();
        const g = startRun({ map, tier: 1, charId: "scout", save, clock: 1, seed });
        let hit = 0;
        while (!g.over && g.realT < 90) {
          step(g, still, 1 / 30, save);
          if (!g.over) g.overlay = { kind: "none" };
          if (!hit && g.hp < 100) hit = g.realT;
        }
        assert.ok(g.enemies.length > 0, "an idle player still has to face something");
        lasted.push(g.realT);
        firstHit.push(hit);
      }
      const middle = (rows: number[]) => rows.sort((a, b) => a - b)[rows.length >> 1];
      assert.ok(middle(firstHit) > 6, `${map}: first hit at ${middle(firstHit).toFixed(1)} s, before the first tip ends`);
      assert.ok(middle(lasted) > 15, `${map}: a player who does nothing lasts ${middle(lasted).toFixed(1)} s`);
      assert.ok(middle(lasted) < 60, `${map}: doing nothing should not be safe`);
    }
  } finally {
    Math.random = real;
  }

  // The refill itself is back at its normal rate once the opening ends.
  const arrivals = (from: number) => {
    const save = defaultSave();
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 4 });
    g.interact = [];
    g.weapons = [];
    g.spawnPool = ["shambler"];
    g.stageT = from;
    g.stats.maxHp.flat = 1e6;
    g.hp = 1e6;
    let made = 0;
    for (let i = 0; i < 60; i++) {
      step(g, still, 1 / 60, save);
      made += g.enemies.length;
      g.enemies = [];
    }
    return made;
  };
  assert.ok(arrivals(0) <= 1);
  assert.ok(arrivals(OPENING) >= 12, `${arrivals(OPENING)} walkers a second after the opening`);
});

test("a secret that wakes a boss waits for a press", () => {
  for (const [map, id, kind] of [["yard", "lang", "lang"], ["yard", "steve", "steve"], ["dune", "bandit", "bandit"], ["dune", "statue", "undead"], ["dune", "dgrave", "dgrave"]] as const) {
    const save = defaultSave();
    const g = startRun({ map, tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    const mark = g.interact.find((it) => it.kind === "secret" && it.id === id)!;
    assert.ok(mark, `${map} should place ${id}`);
    g.interact = [mark];
    g.stats.enemyAmount.mul = 0;
    g.px = mark.x;
    g.pz = mark.z;
    for (let i = 0; i < 30; i++) step(g, still, 1 / 60, save);
    assert.ok(!g.enemies.some((e) => e.kind === kind), `${id} woke when the player walked over it`);
    assert.equal(useTarget(g), mark);
    assert.match(describeUse(g, mark), /Wakes/);
    tryUseManual(g, save);
    assert.ok(g.enemies.some((e) => e.kind === kind), `${id} ignored the press`);
    assert.equal(useTarget(g), null);
  }
});

test("a harmless secret still opens on touch", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const disc = g.interact.find((it) => it.kind === "secret" && it.id === "disc")!;
  g.interact = [disc];
  g.stats.enemyAmount.mul = 0;
  g.px = disc.x;
  g.pz = disc.z;
  assert.equal(useTarget(g), null);
  step(g, still, 1 / 60, save);
  assert.ok(save.unlocks.includes("wep:rang"));
});

test("Dead Air scales as a secret boss and can be defeated for the Reaper quest", () => {
  const save = defaultSave();
  save.unlocks.push("wep:scythe");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const mark = g.interact.find(it => it.kind === "secret" && it.id === "steve")!;
  g.px = mark.x;
  g.pz = mark.z;
  assert.match(describeUse(g, mark), /Wakes Dead Air/);
  tryUseManual(g, save);
  const boss = g.enemies.find(e => e.kind === "steve")!;
  assert.ok(boss.hp > 0 && boss.hp <= 4000);
  assert.ok(boss.dmg > 0 && boss.dmg <= 80);
  boss.x = g.px + 1;
  boss.z = g.pz;
  for (let i = 0; i < 250 && boss.hp > 0; i++) {
    g.signal = 100;
    broadcast(g, save);
  }
  assert.ok(save.quests.includes("q-reaper"));
  assert.ok(save.unlocks.includes("ready:reaper"));
});
