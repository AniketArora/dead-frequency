import assert from "node:assert/strict";
import { test } from "node:test";
import { buyReadyChar, completeQuest, defaultSave } from "../src/save.ts";
import { finalStat } from "../src/math.ts";
import { buyVendor, pickOffer, startRun, step, tryUse } from "../src/sim/game.ts";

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

test("Fog Cemetery places pumpkins, a crypt key, a crypt, and the elite mask", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  assert.equal(g.interact.filter((it) => it.kind === "pot" && it.pumpkin).length, 105);
  assert.ok(g.interact.some((it) => it.kind === "cryptkey"));
  assert.ok(g.interact.some((it) => it.kind === "crypt"));
  assert.ok(g.interact.some((it) => it.kind === "oldmask"));
});

test("yard places a present, three boomboxes, and frog eggs", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 2 });
  assert.ok(g.interact.some((it) => it.kind === "present"));
  assert.equal(g.interact.filter((it) => it.kind === "boom").length, 3);
  assert.equal(g.interact.filter((it) => it.kind === "egg").length, 2);
});

test("the Fog Cemetery mask unlocks when you walk onto it", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  const mask = g.interact.find((it) => it.kind === "oldmask")!;
  g.px = mask.x;
  g.pz = mask.z;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.ok(save.quests.includes("q-mask"));
  assert.ok(save.unlocks.includes("item:oldmask"));
});

test("present grants the Santa hat", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 2 });
  const present = g.interact.find((it) => it.kind === "present")!;
  g.px = present.x;
  g.pz = present.z;
  tryUse(g, save);
  assert.ok(save.unlocks.includes("hat:santa"));
});

test("quest-then-buy characters stay locked until silver is spent", () => {
  const save = defaultSave();
  save.silver = 40;
  save.unlocks.push("ready:sparks");
  assert.equal(save.unlocks.includes("char:sparks"), false);
  assert.equal(buyReadyChar(save, "sparks"), true);
  assert.ok(save.unlocks.includes("char:sparks"));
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

test("Dust Relay places tornadoes that can carry the player", () => {
  const save = defaultSave();
  const g = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 8 });
  const wind = g.zones.filter((z) => z.kind === "lift");
  assert.ok(wind.length >= 4);
  g.px = wind[0].x;
  g.pz = wind[0].z;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.equal(g.carried, true);
});

test("Juno climbs when she walks into the yard wall", () => {
  const save = defaultSave();
  save.unlocks.push("char:climber");
  const g = startRun({ map: "yard", tier: 1, charId: "climber", save, clock: 1, seed: 6 });
  g.px = 89.5;
  g.pz = 0;
  step(g, { mx: 1, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.equal(g.grounded, false);
  assert.ok(g.vy > 0);
});

test("Nyx stays locked until the katana is owned", () => {
  const save = defaultSave();
  completeQuest(save, "q-shade");
  assert.equal(save.unlocks.includes("char:shade"), false);
  completeQuest(save, "q-katana");
  assert.ok(save.unlocks.includes("char:shade"));
});

test("Brakk stays locked until the hatchet is owned", () => {
  const save = defaultSave();
  completeQuest(save, "q-brute");
  assert.equal(save.unlocks.includes("ready:brute"), false);
  completeQuest(save, "q-axe");
  assert.ok(save.unlocks.includes("ready:brute"));
});

test("Rhea stays locked until Riot Plate and Spike Vest are owned", () => {
  const save = defaultSave();
  completeQuest(save, "q-aegis");
  assert.equal(save.unlocks.includes("ready:aegis"), false);
  completeQuest(save, "q-aegisw");
  assert.equal(save.unlocks.includes("ready:aegis"), false);
  completeQuest(save, "q-thorns");
  assert.ok(save.unlocks.includes("ready:aegis"));
});

test("Mold Ration poison counts toward the Nox unlock", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 2 });
  g.items.cheese = 5;
  for (let i = 0; i < 40 && g.enemies.length === 0; i++) {
    step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  }
  const foe = g.enemies[0];
  assert.ok(foe);
  foe.hp = 9999;
  foe.maxHp = 9999;
  foe.x = g.px + 1;
  foe.z = g.pz;
  for (let i = 0; i < 90; i++) step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.ok((save.counters.cheesePoison ?? 0) > 0);
});

test("breaking every pumpkin as Moth completes the pumpkin quest", () => {
  const save = defaultSave();
  save.unlocks.push("char:reaper", "wep:scythe");
  const g = startRun({ map: "fog", tier: 3, charId: "reaper", save, clock: 1, seed: 9 });
  for (let n = 0; n < 120; n++) {
    const pot = g.interact.find((it) => it.kind === "pot" && it.pumpkin);
    if (!pot) break;
    g.px = pot.x;
    g.pz = pot.z;
    g.hp = 80;
    tryUse(g, save);
    while (g.overlay.kind === "offer") pickOffer(g, 0, save);
  }
  assert.ok(save.quests.includes("q-pumpkin"));
});

test("a paid chest counts toward the key quest, a free chest does not", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 2 });
  const paid = g.interact.find((it) => it.kind === "chest" && !it.free)!;
  g.gold = 0;
  g.px = paid.x;
  g.pz = paid.z;
  tryUse(g, save);
  assert.equal(g.chestsBought, 0);
  g.gold = 1000;
  tryUse(g, save);
  assert.equal(g.chestsBought, 1);
});

test("opening the Fog crypt and clearing it unlocks Snek and the Steel Pot", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 4 });
  const key = g.interact.find((it) => it.kind === "cryptkey");
  assert.ok(key);
  g.px = key!.x;
  g.pz = key!.z;
  tryUse(g, save);
  const crypt = g.interact.find((it) => it.kind === "crypt");
  assert.ok(crypt);
  g.px = crypt!.x;
  g.pz = crypt!.z;
  tryUse(g, save);
  assert.equal(g.vaultOpened, true);
  assert.ok(save.quests.includes("q-snek"));
  g.gold = 1e9;
  for (const it of [...g.interact]) {
    if (!it.vault) continue;
    g.px = it.x;
    g.pz = it.z;
    tryUse(g, save);
    if (g.overlay.kind !== "none") g.overlay = { kind: "none" };
  }
  assert.equal(g.vaultLeft, 0);
  assert.ok(save.quests.includes("q-steelpot"));
  assert.equal(g.inVault, true);
  assert.ok(g.interact.some((it) => it.kind === "cryptexit"));
  assert.equal(g.interact.some((it) => it.kind === "grave"), false);
  for (let i = 0; i < 90; i++) {
    if (g.overlay.kind === "level" || g.overlay.kind === "offer") pickOffer(g, 0, save);
    if (g.overlay.kind !== "none") g.overlay = { kind: "none" };
    step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  }
  assert.equal(g.enemies.filter((e) => e.hp > 0).length, 0);
});

test("leaving the Fog crypt restores the cemetery and wins Vault Break", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 4, challenge: "fog-t3-vault" });
  assert.equal(g.inVault, true);
  const exit = g.interact.find((it) => it.kind === "cryptexit");
  assert.ok(exit);
  g.px = exit!.x;
  g.pz = exit!.z;
  tryUse(g, save);
  assert.equal(g.inVault, false);
  assert.equal(g.over, true);
  assert.equal(g.overlay.kind, "won");
  assert.ok(g.interact.some((it) => it.kind === "grave"));
});

test("Fog Cemetery swarm portal appears only inside the crypt", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  g.stageT = 16 * 60;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 0.05, save);
  assert.equal(g.phase, "swarm");
  assert.equal(g.interact.some((it) => it.kind === "portal"), false);
  const key = g.interact.find((it) => it.kind === "cryptkey");
  assert.ok(key);
  g.px = key!.x;
  g.pz = key!.z;
  tryUse(g, save);
  const crypt = g.interact.find((it) => it.kind === "crypt");
  assert.ok(crypt);
  g.px = crypt!.x;
  g.pz = crypt!.z;
  tryUse(g, save);
  assert.equal(g.inVault, true);
  assert.ok(g.interact.some((it) => it.kind === "portal"));
});

test("Fog Cemetery last portal places boss-room lamps", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  g.vaultOpened = true;
  g.phase = "swarm";
  g.interact.push({ kind: "portal", x: g.px, z: g.pz });
  tryUse(g, save);
  assert.equal(g.phase, "bossmap");
  assert.equal(g.zones.filter((z) => z.kind === "lamp").length, 4);
});

test("Damage Tome level 10 multiplies damage by 1.80", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.overlay = { kind: "level", offers: [{ kind: "newTome", id: "damage", rarity: "common" }] };
  pickOffer(g, 0, save);
  for (let i = 0; i < 9; i++) {
    g.overlay = { kind: "level", offers: [{ kind: "tome", id: "damage", rarity: "common" }] };
    pickOffer(g, 0, save);
  }
  assert.equal(g.tomes.find((t) => t.id === "damage")?.level, 10);
  assert.ok(Math.abs(g.stats.damage.mul - 1.8) < 0.001);
});

test("two Hex Gloves leave 64 max HP", () => {
  const save = defaultSave();
  save.unlocks.push("item:cursedgloves");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  buyVendor(g, "cursedgloves", 0, save);
  buyVendor(g, "cursedgloves", 0, save);
  assert.equal(g.items.cursedgloves, 2);
  assert.ok(Math.abs(finalStat("maxHp", g.stats.maxHp) - 64) < 0.01);
});

test("Combat Knife attacks about 0.8 times a second", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.weapons = [{ id: "sword", level: 1, dmg: 11, size: 1, proj: 1, kb: 2, dur: 0.5, spd: 1, bounce: 0, crit: 0, critDmg: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  g.projectilesFired = 0;
  for (let i = 0; i < 300; i++) {
    g.hp = 100;
    g.enemies = [];
    g.overlay = { kind: "none" };
    step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  }
  assert.ok(g.projectilesFired >= 7 && g.projectilesFired <= 9);
});

test("each frog egg pays its own chest", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const eggs = g.interact.filter((it) => it.kind === "egg");
  assert.ok(eggs.length >= 2);
  const killFrogs = () => {
    for (const e of g.enemies.filter((row) => row.kind === "frog")) {
      e.hp = 1e-9;
      e.poison = 1;
      e.poisonT = 5;
    }
    step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  };
  g.px = eggs[0].x;
  g.pz = eggs[0].z;
  tryUse(g, save);
  killFrogs();
  const afterFirst = g.interact.filter((it) => it.kind === "chest" && it.free).length;
  g.px = eggs[1].x;
  g.pz = eggs[1].z;
  tryUse(g, save);
  killFrogs();
  const afterSecond = g.interact.filter((it) => it.kind === "chest" && it.free).length;
  assert.equal(afterSecond, afterFirst + 1);
});

test("Fog Cemetery final boss moves at speed 10", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 3 });
  g.vaultOpened = true;
  g.phase = "swarm";
  g.interact.push({ kind: "portal", x: g.px, z: g.pz });
  tryUse(g, save);
  const boss = g.enemies.find((e) => e.kind === "final");
  assert.equal(g.phase, "bossmap");
  assert.equal(boss?.speed, 10);
});

test("boomboxes must all be activated on the same stage", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 2, charId: "scout", save, clock: 1, seed: 3 });
  const booms = g.interact.filter((it) => it.kind === "boom");
  assert.ok(booms.length >= 2);
  g.px = booms[0].x;
  g.pz = booms[0].z;
  tryUse(g, save);
  g.px = booms[1].x;
  g.pz = booms[1].z;
  tryUse(g, save);
  g.phase = "swarm";
  g.px = 0;
  g.pz = 0;
  g.interact.push({ kind: "portal", x: 0, z: 0 });
  tryUse(g, save);
  assert.equal(g.stage, 2);
  const next = g.interact.find((it) => it.kind === "boom");
  assert.ok(next);
  g.px = next!.x;
  g.pz = next!.z;
  tryUse(g, save);
  assert.equal(save.unlocks.includes("shop:boombox"), false);
});

test("killing the yard bush unlocks Lang", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const bush = g.interact.find((it) => it.kind === "secret" && it.id === "bush");
  assert.ok(bush);
  g.px = bush!.x;
  g.pz = bush!.z;
  tryUse(g, save);
  const foe = g.enemies.find((e) => e.kind === "bush");
  assert.ok(foe);
  foe!.hp = 1e-9;
  foe!.poison = 1;
  foe!.poisonT = 5;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.ok(save.quests.includes("q-marksman"));
});

test("holding north keeps Rook alive before the yard wall", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 7 });
  for (let i = 0; i < 8 * 30; i++) {
    if (g.overlay.kind === "level" || g.overlay.kind === "offer") pickOffer(g, 0, save);
    step(g, { mx: 0, mz: 1, jump: false, slam: false, flex: false }, 1 / 30, save);
  }
  assert.equal(g.over, false);
  assert.ok(g.hp > 40);
  assert.ok(Math.abs(g.pz) < 80);
});

test("kiting still pulls kill XP and gold onto the player", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 7 });
  for (let i = 0; i < 24 * 30 && g.kills < 3; i++) {
    if (g.overlay.kind === "level" || g.overlay.kind === "offer") pickOffer(g, 0, save);
    step(g, { mx: 0, mz: 1, jump: false, slam: false, flex: false }, 1 / 30, save);
  }
  for (let i = 0; i < 45; i++) step(g, { mx: 0, mz: 1, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.ok(g.kills >= 3);
  assert.ok(g.gold > 0);
  assert.ok(g.xp > 0 || g.level > 1);
});

test("the yard spawn pool starts on shamblers and adds one type each minute", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 9 });
  g.enemies = [];
  g.spawnBudget = 20;
  for (let i = 0; i < 30; i++) step(g, { mx: 1, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.deepEqual([...new Set(g.enemies.filter((e) => !e.ally).map((e) => e.kind))], ["shambler"]);
  g.stageT = 60;
  g.enemies = [];
  g.spawnBudget = 40;
  step(g, { mx: 1, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.equal(g.spawnPool.length, 2);
  assert.equal(g.spawnPool[0], "shambler");
  assert.ok(g.enemies.some((e) => e.kind === g.spawnPool[1]));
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
