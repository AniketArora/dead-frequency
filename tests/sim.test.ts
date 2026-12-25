import assert from "node:assert/strict";
import { test } from "node:test";
import { buyReadyChar, completeQuest, defaultSave } from "../src/save.ts";
import { finalStat } from "../src/math.ts";
import { buyVendor, pickOffer, pickStat, startRun, step, tryUse } from "../src/sim/game.ts";
import { SHOP } from "../src/data/quests.ts";
import type { Enemy, GameState } from "../src/sim/types.ts";

function dummy(g: GameState, x: number, z: number, extra: Partial<Enemy> = {}): Enemy {
  const row: Enemy = {
    id: g.nextEnemy++,
    kind: extra.kind ?? "shambler",
    x,
    y: 1,
    z,
    hp: extra.hp ?? 5000,
    maxHp: extra.maxHp ?? extra.hp ?? 5000,
    dmg: extra.dmg ?? 8,
    speed: extra.speed ?? 0,
    r: extra.r ?? 0.55,
    flying: false,
    elite: false,
    executable: extra.executable ?? true,
    kb: 0,
    boss: extra.boss ?? false,
    miniboss: false,
    poison: 0,
    poisonT: 0,
    burnT: 0,
    burnSrc: "",
    freezeT: 0,
    stunT: 0,
    mark: 0,
    blood: 0,
    cursed: 0,
    airborne: 0,
    hitCd: extra.hitCd ?? 99,
    zoneCd: {},
    attackCd: extra.attackCd ?? 99,
    specGap: 99,
    specCd: 99,
    atkCd: {},
    challenge: false,
    ally: false,
    life: 0,
  };
  g.enemies.push(row);
  return row;
}

function muteSpawn(g: GameState): void {
  g.stats.enemyAmount.mul = 0;
  g.interact = [];
  g.enemies = [];
  g.weapons.forEach((w) => {
    w.cd = 99;
  });
}

const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };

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

test("Fog crypt portal kill of the final boss drops the win portal", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  g.hp = 1e9;
  g.stageT = 16 * 60;
  step(g, idle, 0.05, save);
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
  const portal = g.interact.find((it) => it.kind === "portal");
  assert.ok(portal);
  g.px = portal!.x;
  g.pz = portal!.z;
  tryUse(g, save);
  const boss = g.enemies.find((e) => e.kind === "final");
  assert.ok(boss);
  assert.ok(Math.abs(boss!.x) <= 14 && Math.abs(boss!.z) <= 14);
  boss!.hp = 0;
  for (let i = 0; i < 20; i++) {
    g.hp = 1e9;
    step(g, idle, 0.05, save);
  }
  assert.equal(g.phase, "bossmap");
  assert.ok(g.interact.some((it) => it.kind === "portal"));
  assert.ok(save.quests.includes("q-scythe"));
});

test("breaking a vault pot does not finish the pumpkin quest", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "reaper", save, clock: 1, seed: 9 });
  g.cryptKey = true;
  const crypt = g.interact.find((it) => it.kind === "crypt");
  assert.ok(crypt);
  g.px = crypt!.x;
  g.pz = crypt!.z;
  tryUse(g, save);
  assert.equal(g.inVault, true);
  const pot = g.interact.find((it) => it.kind === "pot");
  assert.ok(pot);
  g.px = pot!.x;
  g.pz = pot!.z;
  tryUse(g, save);
  assert.equal(save.quests.includes("q-pumpkin"), false);
});

test("a mismatched challenge does not start", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 2, charId: "scout", save, clock: 1, seed: 3, challenge: "yard-t1-tight" });
  assert.equal(g.challenge, null);
  assert.ok(Math.abs(finalStat("damage", g.stats.damage) - 1) < 0.001);
});

test("silver gain prices sum to 2666", () => {
  const row = SHOP.find((item) => item.id === "silver");
  assert.ok(row);
  assert.deepEqual(row!.prices, [5, 11, 18, 25, 32, 40, 49, 59, 70, 82, 97, 113, 133, 156, 184, 217, 258, 307, 368, 442]);
  assert.equal(row!.prices.reduce((a, b) => a + b, 0), 2666);
});

test("Brakk plus five Combat Sauce is 1.60 damage", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "brute", save, clock: 1, seed: 3 });
  for (let i = 0; i < 5; i++) buyVendor(g, "gym", 0, save);
  assert.ok(Math.abs(finalStat("damage", g.stats.damage) - 1.6) < 0.001);
});

test("a Shield shrine offer fills the shield pool", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.overlay = { kind: "stats", offers: [{ stat: "shield", amount: 5, rarity: "common", bracket: "flat" }] };
  pickStat(g, 0);
  assert.ok(g.shield >= 5);
});

test("Live Wire cannot kill or spend Dead Clock", () => {
  const save = defaultSave();
  save.unlocks.push("item:kevin");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  for (let i = 0; i < 4; i++) buyVendor(g, "kevin", 0, save);
  g.items.zawarudo = 1;
  g.fatalSaves = 0;
  const e = dummy(g, g.px, g.pz, { hp: 5000 });
  g.weapons[0].cd = 0;
  g.hp = 1;
  const deaths = save.deaths;
  for (let i = 0; i < 45; i++) {
    g.hp = Math.min(g.hp, 1);
    step(g, idle, 1 / 30, save);
  }
  assert.equal(g.over, false);
  assert.ok(g.hp >= 1);
  assert.equal(save.deaths, deaths);
  assert.equal(g.fatalSaves, 0);
});

test("Cryo Cube freeze counts without a kill", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  buyVendor(g, "icecube", 0, save);
  dummy(g, g.px + 1, g.pz, { hp: 5000 });
  g.weapons[0].cd = 0;
  const rand = Math.random;
  Math.random = () => 0;
  try {
    for (let i = 0; i < 45; i++) step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.ok((save.counters.freeze ?? 0) >= 1);
  assert.equal(g.enemies[0].hp > 0, true);
});

test("Riot Plate blocks a hit and counts the block", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "aegis", save, clock: 1, seed: 3 });
  muteSpawn(g);
  dummy(g, g.px, g.pz, { dmg: 20, hitCd: 0 });
  const hp = g.hp;
  const blocks = g.aegisLeft;
  step(g, idle, 1 / 30, save);
  assert.ok(g.aegisLeft < blocks);
  assert.equal(g.hp, hp);
  assert.ok((save.counters.aegisHits ?? 0) >= 1);
});

test("Storm Orb strike hits enemies in its radius", () => {
  const save = defaultSave();
  save.unlocks.push("item:orb");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  buyVendor(g, "orb", 0, save);
  g.weapons = [{ id: "bone", level: 1, dmg: 11, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 3, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const a = dummy(g, g.px + 1, g.pz, { hp: 500 });
  const b = dummy(g, g.px + 8, g.pz, { hp: 500 });
  const rand = Math.random;
  Math.random = () => 0;
  try {
    for (let i = 0; i < 20; i++) step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(a.hp < 500);
  assert.ok(b.hp < 500);
});

test("Suck Rig pulls XP from range 100 and not from 150", () => {
  const save = defaultSave();
  save.unlocks.push("item:magnet");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  buyVendor(g, "magnet", 0, save);
  g.stats.pickup.flat = 4;
  g.pickups.push({ x: g.px + 90, z: g.pz, kind: "xp", value: 4 });
  g.pickups.push({ x: g.px + 150, z: g.pz, kind: "xp", value: 7 });
  step(g, idle, 1 / 30, save);
  const near = g.pickups.find((p) => p.value === 4);
  const far = g.pickups.find((p) => p.value === 7);
  assert.ok(!near || Math.hypot(near.x - g.px, near.z - g.pz) < 90);
  assert.ok(far);
  assert.ok(Math.abs(far!.x - (g.px + 150)) < 0.01);
});

test("stage events keep firing on the cemetery while the player is in the crypt", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  g.hp = 1e9;
  g.stageT = 170;
  step(g, idle, 0.05, save);
  g.cryptKey = true;
  const crypt = g.interact.find((it) => it.kind === "crypt");
  assert.ok(crypt);
  g.px = crypt!.x;
  g.pz = crypt!.z;
  tryUse(g, save);
  g.stageT = 200;
  step(g, idle, 0.05, save);
  assert.deepEqual(
    g.stashEnemies.filter((e) => e.miniboss).map((e) => e.kind),
    ["ghostham"],
  );
  assert.equal(g.stageBossUp, false);
  g.stageT = 500;
  step(g, idle, 0.05, save);
  assert.ok(g.stashEnemies.some((e) => e.kind === "calcium"));
  assert.ok(g.stashEnemies.some((e) => e.kind === "stageboss"));
});

test("Hex Doll boss damage follows the Damage stat", () => {
  const save = defaultSave();
  save.unlocks.push("item:doll");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  buyVendor(g, "doll", 0, save);
  const boss = dummy(g, g.px + 4, g.pz, { hp: 1000, boss: true, kind: "stageboss" });
  boss.cursed = 5;
  const before = boss.hp;
  g.stats.damage.mul = 1;
  for (let i = 0; i < 60; i++) step(g, idle, 1 / 30, save);
  const lost1 = before - boss.hp;
  boss.hp = before;
  boss.cursed = 5;
  g.stats.damage.mul = 3;
  for (let i = 0; i < 60; i++) step(g, idle, 1 / 30, save);
  const lost3 = before - boss.hp;
  assert.ok(lost3 > lost1 * 2);
});

test("Riot Plate waits before restoring a charge", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "aegis", save, clock: 1, seed: 3 });
  muteSpawn(g);
  dummy(g, g.px, g.pz, { dmg: 40, hitCd: 0 });
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    step(g, idle, 1 / 30, save);
    assert.equal(g.aegisLeft, 1);
    step(g, idle, 1 / 30, save);
    assert.equal(g.aegisLeft, 1);
  } finally {
    Math.random = rand;
  }
});

test("Live Wire punches do not scale with frame rate on a contact zone", () => {
  const punches = (fps: number) => {
    const save = defaultSave();
    save.unlocks.push("item:kevin", "wep:hole");
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.weapons = [{ id: "hole", level: 1, dmg: 4.5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 7, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
    for (let i = 0; i < 4; i++) buyVendor(g, "kevin", 0, save);
    dummy(g, g.px + 1, g.pz, { hp: 500000 });
    const rand = Math.random;
    Math.random = () => 0;
    try {
      for (let i = 0; i < fps; i++) step(g, idle, 1 / fps, save);
    } finally {
      Math.random = rand;
    }
    return save.counters.kevinPunch ?? 0;
  };
  const a = punches(30);
  const b = punches(120);
  assert.ok(a >= 1);
  assert.ok(Math.abs(a - b) <= 2);
});

test("Burn Ring kills do not count as fire damage", () => {
  const save = defaultSave();
  save.unlocks.push("wep:aura");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons = [{ id: "aura", level: 1, dmg: 6, size: 1, proj: 0, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0, kb: 0.5, cd: 0, diceCrit: 0, bloodHp: 0 }];
  dummy(g, g.px + 0.5, g.pz, { hp: 1 });
  step(g, idle, 1 / 30, save);
  assert.equal(g.kills, 1);
  assert.equal(save.counters.fire ?? 0, 0);
});

test("Arc Staff starts with no chain bounce", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons = [{ id: "lightning", level: 1, dmg: 7, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const a = dummy(g, g.px + 2, g.pz, { hp: 500 });
  const b = dummy(g, g.px + 4, g.pz, { hp: 500 });
  step(g, idle, 1 / 30, save);
  assert.ok(a.hp < 500);
  assert.equal(b.hp, 500);
});

test("a Legendary Wild Card Max HP roll beats a Common roll", () => {
  const save = defaultSave();
  save.unlocks.push("tome:chaos");
  const common = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const legendary = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const rand = Math.random;
  Math.random = () => 0;
  try {
    common.overlay = { kind: "level", offers: [{ kind: "newTome", id: "chaos", rarity: "common" }] };
    pickOffer(common, 0, save);
    legendary.overlay = { kind: "level", offers: [{ kind: "newTome", id: "chaos", rarity: "legendary" }] };
    pickOffer(legendary, 0, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(legendary.stats.maxHp.flat > common.stats.maxHp.flat);
  assert.ok(legendary.hp > common.hp);
});

test("a shield pickup expires after 15 seconds", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.pickups.push({ x: g.px, z: g.pz, kind: "power", value: 1, power: "shield" });
  step(g, idle, 1 / 30, save);
  assert.ok(g.shield >= 25);
  for (let i = 0; i < 16 * 30; i++) step(g, idle, 1 / 30, save);
  assert.equal(g.shield, 0);
});

test("a Bloater explosion damages a nearby player", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons[0].cd = 0;
  dummy(g, g.px + 1, g.pz, { kind: "bloater", hp: 1, dmg: 30 });
  const hp = g.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 20; i++) step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(g.hp < hp);
});

test("Cactus Spit fires a bolt that can hit the player", () => {
  const save = defaultSave();
  const g = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  dummy(g, g.px + 6, g.pz, { kind: "spitter", hp: 500, dmg: 30, speed: 0, attackCd: 0 });
  const hp = g.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 40; i++) step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(g.hp < hp);
});

test("Bandit dash misses beyond 15 and hits inside 15", () => {
  const save = defaultSave();
  const far = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const mark = far.interact.find((it) => it.kind === "secret" && it.id === "bandit");
  assert.ok(mark);
  far.px = mark!.x;
  far.pz = mark!.z;
  tryUse(far, save);
  far.stats.enemyAmount.mul = 0;
  far.weapons.forEach((w) => {
    w.cd = 99;
  });
  far.enemies = far.enemies.filter((e) => e.kind === "bandit");
  far.stats.maxHp.flat = 1e6;
  far.stats.regen.mul = 0;
  far.hp = 1e6;
  const bandit = far.enemies.find((e) => e.kind === "bandit");
  assert.ok(bandit);
  bandit!.x = far.px + 20;
  bandit!.z = far.pz;
  bandit!.speed = 0;
  bandit!.attackCd = 99;
  bandit!.specGap = 0;
  bandit!.specCd = 0;
  const hpFar = far.hp;
  for (let i = 0; i < 20; i++) step(far, idle, 1 / 30, save);
  assert.ok(far.hp >= hpFar);

  const near = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const mark2 = near.interact.find((it) => it.kind === "secret" && it.id === "bandit");
  assert.ok(mark2);
  near.px = mark2!.x;
  near.pz = mark2!.z;
  tryUse(near, save);
  near.stats.enemyAmount.mul = 0;
  near.weapons.forEach((w) => {
    w.cd = 99;
  });
  near.enemies = near.enemies.filter((e) => e.kind === "bandit");
  near.stats.maxHp.flat = 1e6;
  near.stats.regen.mul = 0;
  near.hp = 1e6;
  const close = near.enemies.find((e) => e.kind === "bandit");
  assert.ok(close);
  close!.x = near.px + 4;
  close!.z = near.pz;
  close!.speed = 0;
  close!.attackCd = 99;
  close!.specGap = 0;
  close!.specCd = 0;
  const hpNear = near.hp;
  for (let i = 0; i < 20; i++) step(near, idle, 1 / 30, save);
  assert.ok(near.hp < hpNear);
});

test("Fog final boss darkness waits 15 seconds then places a wide hazard", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  g.vaultOpened = true;
  g.phase = "swarm";
  g.interact.push({ kind: "portal", x: g.px, z: g.pz });
  tryUse(g, save);
  const boss = g.enemies.find((e) => e.kind === "final");
  assert.ok(boss);
  g.weapons.forEach((w) => {
    w.cd = 99;
  });
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  boss!.attackCd = 99;
  boss!.specGap = 0;
  boss!.specCd = 0;
  for (let i = 0; i < 14 * 30; i++) {
    g.hp = 1e6;
    step(g, idle, 1 / 30, save);
  }
  assert.equal(g.zones.some((z) => z.kind === "hazard" && z.r >= 7.5), false);
  for (let i = 0; i < 3 * 30; i++) {
    g.hp = 1e6;
    step(g, idle, 1 / 30, save);
  }
  assert.ok(g.zones.some((z) => z.kind === "hazard" && z.r >= 7.5));
});

test("thorns hits on a cactus do not finish the cactus quest until the kill", () => {
  const save = defaultSave();
  const g = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.thorns.flat = 4;
  const spit = dummy(g, g.px + 0.4, g.pz, { kind: "spitter", hp: 20, hitCd: 0, dmg: 1 });
  step(g, idle, 1 / 30, save);
  assert.equal(save.counters.cactus ?? 0, 0);
  spit.hp = 0.1;
  spit.x = g.px + 0.4;
  spit.z = g.pz;
  g.stats.thorns.flat = 40;
  spit.hitCd = 0;
  step(g, idle, 1 / 30, save);
  assert.equal(save.counters.cactus ?? 0, 1);
});

test("repeating a finished challenge does not raise the unique count", () => {
  const save = defaultSave();
  save.runs = 3;
  save.challenges = 1;
  save.counters["yard-t1-hold"] = 1;
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3, challenge: "yard-t1-hold" });
  g.hp = 1e9;
  g.stageT = 600;
  step(g, idle, 1 / 30, save);
  assert.equal(g.over, true);
  assert.equal(save.challenges, 1);
  assert.equal(save.counters["yard-t1-hold"], 2);
});
