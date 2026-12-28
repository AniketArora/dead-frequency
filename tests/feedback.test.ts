import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dossier } from "../src/briefing.ts";
import { reelNames } from "../src/caches.ts";
import { costOf, statValue, tradeCards } from "../src/cards.ts";
import { cues, listen } from "../src/cues.ts";
import { CHARACTERS } from "../src/data/characters.ts";
import { MAPS, MINIBOSS, stagesIn } from "../src/data/maps.ts";
import { QUESTS } from "../src/data/quests.ts";
import { bossBanner, bossLife, bossName, causeOfDeath, unlockName } from "../src/names.ts";
import { leads, onRadar, RADAR_RANGE } from "../src/radar.ts";
import { defaultSave } from "../src/save.ts";
import { CHALLENGES } from "../src/data/challenges.ts";
import { finalStat } from "../src/math.ts";
import { acceptBalance, startRun, step, STORM_SECONDS, stormLeft, tryUse, tryUseManual } from "../src/sim/game.ts";
import type { GameState, Interact } from "../src/sim/types.ts";
import "./seed.ts";

const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };

function quiet(map: "yard" | "dune" | "fog" = "yard") {
  const save = defaultSave();
  const g = startRun({ map, tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.stats.enemyAmount.mul = 0;
  g.stats.evasion.mul = 0;
  g.enemies = [];
  g.weapons = [];
  g.interact = [];
  return { g, save };
}

/** What a player would hear while `run` changes the game. */
function heard(g: GameState, run: () => void) {
  const was = listen(g);
  run();
  return cues(was, listen(g));
}

test("a quiet moment makes no sound", () => {
  const { g, save } = quiet();
  assert.deepEqual(heard(g, () => step(g, idle, 0.05, save)), []);
});

test("jumping, landing and sliding are each heard once", () => {
  const { g, save } = quiet();
  g.px = -30; g.pz = 0;
  step(g, idle, 0.05, save);
  assert.ok(heard(g, () => step(g, { ...idle, jump: true, jumpHeld: true }, 0.05, save)).includes("jump"));
  let landings = 0;
  for (let i = 0; i < 60; i++) landings += Number(heard(g, () => step(g, idle, 0.05, save)).includes("land"));
  assert.equal(landings, 1);
  let slides = 0;
  for (let i = 0; i < 6; i++) slides += Number(heard(g, () => step(g, { ...idle, mx: -1, slide: true }, 0.05, save)).includes("slide"));
  assert.equal(slides, 1);
});

test("a shield hit and a health hit sound different", () => {
  const { g } = quiet();
  g.shield = 20;
  assert.deepEqual(heard(g, () => { g.shield -= 5; }), ["shield"]);
  assert.deepEqual(heard(g, () => { g.shield = 0; }), ["shieldBreak"]);
  assert.deepEqual(heard(g, () => { g.hp -= 5; }), ["hurt"]);
});

test("a portal that clears the field is not heard as a boss kill", () => {
  const { g } = quiet();
  const boss = { boss: true, miniboss: false, hp: 10, ally: false } as GameState["enemies"][number];
  g.enemies = [boss];
  assert.deepEqual(heard(g, () => { g.enemies = []; g.stage++; }), ["travel"]);
  g.enemies = [boss];
  assert.deepEqual(heard(g, () => { boss.hp = 0; }), ["bossDown"]);
});

test("a final boss that gets up again is a new phase, and only its last fall is a kill", () => {
  const { g, save } = quiet("yard");
  g.phase = "swarm";
  g.stage = 9;
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  const start = listen(g);
  tryUse(g, save);
  assert.deepEqual(bossBanner(g, cues(start, listen(g))), ["Final boss", "Containment Chief", "threat"]);
  const banners = [1, 2, 3].map(() => {
    g.fallen = [];
    const boss = g.enemies.find((e) => e.kind === "final")!;
    boss.hp = 0;
    const was = listen({ ...g, enemies: [{ ...boss, hp: 1 }] });
    step(g, idle, 0.05, save);
    // The view keeps a body for the fall whether or not he gets up.
    g.fallen = [{ kind: "final", boss: true } as GameState["fallen"][number]];
    const rang = cues(was, listen(g));
    assert.equal(rang.includes("bossPhase"), !rang.includes("bossDown"));
    return bossBanner(g, rang)?.[0];
  });
  assert.deepEqual(banners, ["Phase 2 of 3", "Phase 3 of 3", "Target down"]);
});

test("the phases of a final boss share one life bar that only ever goes down", () => {
  for (const { id, boss: { hp } } of MAPS) {
    let last = 1.0001;
    for (let phase = 0; phase < hp.length; phase++) for (const part of [1, .5, .01]) {
      const { left, marks } = bossLife({ kind: "final", hp: part * 900, maxHp: 900 }, id, phase);
      assert.ok(left < last && left > 0, `${id} phase ${phase + 1}`);
      assert.equal(marks.length, hp.length - 1);
      // A phase starts where its mark is.
      if (part === 1) assert.ok(Math.abs(left - (phase ? marks[phase - 1] : 1)) < 1e-9);
      last = left;
    }
  }
  assert.deepEqual(bossLife({ kind: "stageboss", hp: 30, maxHp: 120 }, "yard", 0), { left: .25, marks: [] });
});

test("waking the boss at the arch is heard, and so is the way into the crypt", () => {
  const yard = quiet("yard");
  yard.g.interact = [{ kind: "bossportal", x: yard.g.px, z: yard.g.pz, used: false, discovered: true }];
  assert.ok(heard(yard.g, () => tryUseManual(yard.g, yard.save)).includes("boss"));
  const fog = quiet("fog");
  fog.g.cryptKey = true;
  fog.g.interact = [{ kind: "crypt", x: fog.g.px, z: fog.g.pz }];
  assert.ok(heard(fog.g, () => tryUseManual(fog.g, fog.save)).includes("travel"));
});

test("the radar puts whatever the camera faces at the top", () => {
  for (let yaw = -7; yaw < 7; yaw += 0.37) {
    const [right, down] = onRadar(-Math.sin(yaw) * -10, -Math.cos(yaw) * -10, yaw);
    assert.ok(Math.abs(right) < 1e-9 && Math.abs(down + 10) < 1e-9, `yaw ${yaw}: ${right}, ${down}`);
  }
});

test("the radar never mirrors the field", () => {
  for (let yaw = -4; yaw < 4; yaw += 0.61) {
    const [ax, ay] = onRadar(1, 0, yaw), [bx, by] = onRadar(0, 1, yaw);
    assert.ok(Math.abs(ax * by - ay * bx - 1) < 1e-9);
  }
});

test("the radar points to ways on from anywhere, and to the arch only once it is found", () => {
  const arch = { kind: "bossportal", x: 0, z: 0, used: false, discovered: false } as Extract<Interact, { kind: "bossportal" }>;
  assert.equal(leads(arch, 5), false);
  arch.discovered = true;
  assert.equal(leads(arch, 200), true);
  assert.equal(leads({ kind: "portal", x: 0, z: 0 }, 200), true);
  assert.equal(leads({ kind: "cryptkey", x: 0, z: 0 }, RADAR_RANGE), true);
  assert.equal(leads({ kind: "cryptkey", x: 0, z: 0 }, 100), false);
  assert.equal(leads({ kind: "chest", x: 0, z: 0, free: true }, 1), false);
});

test("a price the player cannot meet says how much is missing", () => {
  assert.deepEqual(costOf(30, 30), { price: 30 });
  assert.deepEqual(costOf(30, 12.4), { blocked: "30 gold · Need 18 more" });
});

test("stats read the way the cards count them", () => {
  assert.equal(statValue("damage", 1.08), "108%");
  assert.equal(statValue("maxHp", 125), "125");
  assert.equal(statValue("regen", 40), "40/min");
  assert.equal(statValue("jump", 7), "100%");
  assert.equal(statValue("jump", 8), "114%");
});

test("a Balance Shrine shows and then gives the same numbers", () => {
  const { g } = quiet();
  g.stats.maxHp = { flat: 0, pct: 0, mul: 1 };
  g.hp = 100;
  assert.match(tradeCards(g, "damage", "maxHp"), /100 → 50/);
  g.overlay = { kind: "balance", trade: { up: "damage", down: "maxHp" } };
  acceptBalance(g);
  assert.ok(g.hp <= 50, `${g.hp} HP out of 50`);

  g.overlay = { kind: "balance", trade: { up: "maxHp", down: "damage" } };
  acceptBalance(g);
  assert.equal(g.hp, 100);
});

test("a Balance Shrine only offers trades that change both stats", () => {
  for (const map of ["yard", "dune", "fog"] as const) for (let i = 0; i < 150; i++) {
    const { g, save } = quiet(map);
    g.interact = [{ kind: "balance", x: g.px, z: g.pz, used: false }];
    tryUseManual(g, save);
    assert.equal(g.overlay.kind, "balance");
    if (g.overlay.kind !== "balance") return;
    const { up, down } = g.overlay.trade;
    assert.notEqual(up, down);
    const before = [finalStat(up, g.stats[up]), finalStat(down, g.stats[down])];
    acceptBalance(g);
    assert.notEqual(finalStat(up, g.stats[up]), before[0], `${up} doubled to the same number`);
    assert.notEqual(finalStat(down, g.stats[down]), before[1], `${down} halved to the same number`);
  }
});

test("a blow remembers which side it came from, and the ground has no side", () => {
  const { g, save } = quiet();
  g.enemies = [];
  g.stats.enemyAmount.mul = 1;
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  g.shield = 0;
  for (let i = 0; i < 4000 && !g.hurtFrom; i++) step(g, idle, 0.05, save);
  assert.ok(g.hurtFrom, "nothing reached him");
  const near = Math.min(...g.enemies.map((e) => Math.hypot(e.x - g.hurtFrom!.x, e.z - g.hurtFrom!.z)));
  assert.ok(near < 1.5, `the nearest enemy is ${near.toFixed(1)} m from where the blow came from`);

  const lava = quiet();
  lava.g.challenge = CHALLENGES.find((c) => c.lava)!.id;
  lava.g.hurtFrom = { x: 9, z: 9 };
  for (let i = 0; i < 200 && lava.g.hurtBy !== "burn"; i++) step(lava.g, idle, 0.05, lava.save);
  assert.equal(lava.g.hurtBy, "burn");
  assert.equal(lava.g.hurtFrom, null);
});

test("a sandstorm opens each stretch of Dust Relay, counts down, and stays off the other maps", () => {
  const { g, save } = quiet("dune");
  const blowing: number[] = [];
  for (let i = 0; i < 180 * 20; i++) {
    step(g, idle, 0.05, save);
    if (stormLeft(g) > 0) blowing.push(g.stageT);
  }
  assert.ok(blowing.every((t) => t % 90 <= STORM_SECONDS + 0.1), "a storm outside its window");
  assert.ok(Math.abs(blowing.length * 0.05 - 2 * STORM_SECONDS) < 0.3, `${blowing.length * 0.05} s of storm in two stretches`);
  for (const map of ["yard", "fog"] as const) {
    const other = quiet(map);
    step(other.g, idle, 0.05, other.save);
    assert.equal(stormLeft(other.g), 0);
  }
});

test("a chest reel keeps its winner to itself until it stops", () => {
  const pool = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })) as Parameters<typeof reelNames>[0];
  assert.deepEqual([...reelNames(pool, pool[1])].sort(), ["A", "C", "D"]);
  assert.deepEqual(reelNames([], pool[1]), ["B"]);
});

test("the report names whatever ended the run", () => {
  assert.equal(causeOfDeath("fall", "yard", 1), "The fall");
  assert.equal(causeOfDeath("final", "fog", 1), "The Broadcast");
  assert.equal(causeOfDeath("", "yard", 1), "");
  for (const map of MAPS) for (const foe of map.enemies) assert.equal(causeOfDeath(foe.id, map.id, 1), foe.name);
  for (const [id, { name }] of Object.entries(MINIBOSS)) assert.equal(bossName(id, "yard", 1), name);
  // Whatever the sim can put on the field needs a name for the boss bar and the debrief.
  const sim = readFileSync(new URL("../src/sim/game.ts", import.meta.url), "utf8");
  const sent = new Set([...sim.matchAll(/spawnEnemy\(\s*g,\s*"(\w+)"/g)].map((m) => m[1]).filter((kind) => kind !== "ally"));
  assert.ok(sent.size >= 10, [...sent].join());
  for (const kind of sent) assert.notEqual(bossName(kind, "yard", 1), "Unknown signal", kind);

  const { g, save } = quiet();
  g.hp = 1;
  g.enemies = [];
  g.stats.enemyAmount.mul = 1;
  for (let i = 0; i < 4000 && !g.over; i++) {
    g.hp = Math.min(g.hp, 1);
    if (g.overlay.kind !== "none" && !g.over) g.overlay = { kind: "none" };
    step(g, idle, 0.05, save);
  }
  assert.equal(g.overlay.kind, "dead");
  assert.ok(causeOfDeath(g.hurtBy, g.map, g.stage), `nothing named for "${g.hurtBy}"`);
});

test("every quest reward that opens something can be named", () => {
  for (const q of QUESTS) {
    if (/^(chal|ach):/.test(q.unlock)) assert.equal(unlockName(q.unlock), "");
    else assert.ok(unlockName(q.unlock), `${q.id} opens ${q.unlock}`);
  }
});

test("a tier never promises more stages than its map has", () => {
  assert.deepEqual([1, 2, 3].map((tier) => stagesIn("yard", tier)), [1, 2, 3]);
  assert.deepEqual([1, 2, 3].map((tier) => stagesIn("fog", tier)), [1, 1, 1]);
});

test("every operator's briefing says what they start with", () => {
  for (const c of CHARACTERS) {
    const lines = dossier(c);
    assert.ok(lines.length > 0, `${c.name} has no briefing`);
    for (const line of lines) assert.doesNotMatch(line, /undefined|NaN/, `${c.name}: ${line}`);
  }
});
