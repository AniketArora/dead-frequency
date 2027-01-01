import { arenaRadius } from "../src/sim/yard.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { buyReadyChar, completeQuest, defaultSave } from "../src/save.ts";
import { finalStat, xpToNext } from "../src/math.ts";
import { stickVector } from "../src/touch.ts";
import { WEAPON_BY_ID } from "../src/data/weapons.ts";
import { loadoutLimits, broadcast, describeOffer, waveState, acceptBalance, banishChest, buyVendor, closeOverlay, describeStatOffer, endRun, pickOffer, pickStat, startRun, step, terrainY, tryUse, tryUseManual, useTarget } from "../src/sim/game.ts";
import { QUESTS, SHOP } from "../src/data/quests.ts";
import type { Enemy, GameState } from "../src/sim/types.ts";
import "./seed.ts";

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
    elite: extra.elite ?? false,
    executable: extra.executable ?? true,
    kb: 0,
    boss: extra.boss ?? false,
    miniboss: false,
    poison: 0,
    poisonTicks: 0,
    poisonAcc: 0,
    burnTicks: 0,
    burnAcc: 0,
    burnSrc: "",
    freezeT: 0,
    stunT: 0,
    mark: 0,
    blood: 0,
    cursed: 0,
    airborne: 0,
    hitCd: extra.hitCd ?? 99,
    strikeT: extra.strikeT ?? 0,
    zoneCd: {},
    zoneCrit: {},
    zoneFork: {},
    attackCd: extra.attackCd ?? 99,
    specGap: 99,
    specCd: 99,
    atkCd: {},
    challenge: false,
    ally: false,
    life: 0,
    dead: false,
    locks: 0,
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

test("grounded slam rises before it dives", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 11 });
  const start = g.py;
  step(g, { mx: 0, mz: 0, jump: false, slam: true, flex: false }, 1 / 30, save);
  assert.ok(g.py > start);
  assert.equal(g.grounded, false);
  assert.equal(g.slamDive, true);
  let peak = g.py;
  for (let i = 0; i < 12; i++) {
    step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
    if (g.py > peak) peak = g.py;
  }
  assert.ok(peak > start + 0.3);
  assert.ok(g.vy < 0);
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
  g.px = arenaRadius(g.map) - .5;
  g.pz = 0;
  g.py = terrainY(g, g.px, g.pz) + 0.05;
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
  for (let i = 0; i < 120 && g.enemies.length === 0; i++) {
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
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  g.stageT = 16 * 60;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 0.05, save);
  assert.equal(g.phase, "stage");
  for (let i = 0; i < 40; i++) step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 0.05, save);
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

test("the crypt stays open after a visit, so its Use button is there when the swarm calls the player back", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 1, charId: "scout", save, clock: 1, seed: 9 });
  const crypt = g.interact.find((it) => it.kind === "crypt")!;
  const door = () => {
    [g.px, g.pz] = [crypt.x, crypt.z + 1];
    return useTarget(g);
  };
  assert.notEqual(door(), crypt, "locked until the key is found");
  g.cryptKey = true;
  assert.equal(door(), crypt);
  tryUseManual(g, save);
  assert.equal(g.inVault, true);
  const exit = g.interact.find((it) => it.kind === "cryptexit")!;
  [g.px, g.pz] = [exit.x, exit.z];
  tryUseManual(g, save);
  assert.equal(g.inVault, false);
  assert.equal(door(), crypt, "touch players only see Use when there is a target");
  g.phase = "swarm";
  assert.equal(door(), crypt);
  tryUseManual(g, save);
  assert.ok(g.interact.some((it) => it.kind === "portal"), "the way to the final boss");
});

test("a player already waiting in the crypt gets the portal when the swarm begins", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 1, charId: "scout", save, clock: 1, seed: 9 });
  const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  for (const kind of ["cryptkey", "crypt"]) {
    const at = g.interact.find((it) => it.kind === kind);
    assert.ok(at, kind);
    g.px = at.x;
    g.pz = at.z;
    tryUse(g, save);
  }
  assert.equal(g.inVault, true);
  g.stageT = 16 * 60;
  for (let i = 0; i < 60; i++) step(g, idle, 0.05, save);
  assert.equal(g.phase, "swarm");
  assert.equal(g.inVault, true, "the swarm must not throw the player out");
  const portal = g.interact.find((it) => it.kind === "portal");
  assert.ok(portal, "no way out of the crypt");
  g.px = portal.x;
  g.pz = portal.z;
  tryUse(g, save);
  for (let i = 0; i < 40; i++) step(g, idle, 0.05, save);
  assert.equal(g.phase, "bossmap");
  assert.ok(g.enemies.some((e) => e.kind === "final"));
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

test("a late Fog run can finish The Broadcast", () => {
  const save = defaultSave();
  save.unlocks.push("wep:bow", "tome:damage", "tome:cooldown");
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 3 });
  g.stats.enemyAmount.mul = 0;
  g.stats.maxHp.flat += 1e6;
  g.hp = 1e6;
  g.phase = "swarm";
  g.runT = 1100;
  g.realT = 1100;
  g.vaultOpened = true;
  g.inVault = true;
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  tryUse(g, save);
  assert.equal(g.phase, "bossmap");
  g.overlay = { kind: "level", offers: [{ kind: "newWeapon", id: "bow", rarity: "legendary" }] };
  pickOffer(g, 0, save);
  for (const id of ["damage", "cooldown"]) {
    g.overlay = { kind: "level", offers: [{ kind: "newTome", id, rarity: "legendary" }] };
    pickOffer(g, 0, save);
    for (let n = 1; n < 12; n++) {
      g.overlay = { kind: "level", offers: [{ kind: "tome", id, rarity: "legendary" }] };
      pickOffer(g, 0, save);
    }
  }
  for (const weapon of g.weapons) {
    for (let n = 1; n < 12; n++) {
      g.overlay = { kind: "level", offers: [{ kind: "weapon", id: weapon.id, rarity: "legendary", lines: [{ stat: "dmg", add: 4 }] }] };
      pickOffer(g, 0, save);
    }
  }
  const first = g.enemies.find((e) => e.kind === "final")!;
  assert.ok(first.maxHp < 80000, `The Broadcast opened at ${Math.round(first.maxHp)} HP`);
  let t = 0;
  while (t < 120 && !g.interact.some((it) => it.kind === "portal")) {
    const boss = g.enemies.find((e) => e.kind === "final" && e.hp > 0);
    if (boss) {
      g.px = boss.x;
      g.pz = boss.z + 3;
    }
    g.hp = 1e6;
    step(g, idle, 1 / 30, save);
    t += 1 / 30;
  }
  assert.ok(g.interact.some((it) => it.kind === "portal"), `The Broadcast was still up after ${t.toFixed(0)} s`);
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
  g.stats.enemyAmount.mul = 0;
  g.weapons.forEach((w) => {
    w.cd = 99;
  });
  const eggs = g.interact.filter((it) => it.kind === "egg");
  assert.ok(eggs.length >= 2);
  const killFrogs = () => {
    for (const e of g.enemies.filter((row) => row.kind === "frog")) {
      e.hp = 1;
      e.poison = 1;
      e.poisonTicks = 10;
    }
    for (let i = 0; i < 20; i++) {
      if (g.overlay.kind !== "none") closeOverlay(g, save);
      step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
    }
  };
  g.px = eggs[0].x;
  g.pz = eggs[0].z;
  tryUse(g, save);
  killFrogs();
  const afterFirst = g.interact.filter((it) => it.kind === "chest" && it.free).length;
  if (g.overlay.kind !== "none") closeOverlay(g, save);
  g.px = 40;
  g.pz = 40;
  step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  g.px = eggs[1].x;
  g.pz = eggs[1].z;
  tryUse(g, save);
  killFrogs();
  const afterSecond = g.interact.filter((it) => it.kind === "chest" && it.free).length;
  assert.equal(afterSecond, afterFirst + 1);
});

test("Fog Cemetery final boss leaves room to outrun it", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 3 });
  g.vaultOpened = true;
  g.phase = "swarm";
  g.interact.push({ kind: "portal", x: g.px, z: g.pz });
  tryUse(g, save);
  const boss = g.enemies.find((e) => e.kind === "final");
  assert.equal(g.phase, "bossmap");
  assert.ok(boss && boss.speed >= 9.5 && boss.speed <= 10.5);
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

test("killing the yard Lang fight unlocks Lang", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  const mark = g.interact.find((it) => it.kind === "secret" && it.id === "lang");
  assert.ok(mark);
  g.px = mark!.x;
  g.pz = mark!.z;
  tryUse(g, save);
  const foe = g.enemies.find((e) => e.kind === "lang");
  assert.ok(foe);
  foe!.hp = 1;
  foe!.poison = 1;
  foe!.poisonTicks = 10;
  for (let i = 0; i < 16; i++) step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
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
  for (let i = 0; i < 180; i++) {
    const drop = g.pickups.find((p) => p.kind === "gold" || p.kind === "xp");
    if (drop) {
      const dx = drop.x - g.px;
      const dz = drop.z - g.pz;
      const len = Math.hypot(dx, dz) || 1;
      step(g, { mx: dx / len, mz: dz / len, jump: false, slam: false, flex: false }, 1 / 30, save);
    } else step(g, { mx: 0, mz: 1, jump: false, slam: false, flex: false }, 1 / 30, save);
  }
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

test("a challenge shrine pack can roll an elite with 15 times HP", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 5 });
  g.stats.eliteSpawns.mul = 1000;
  g.interact.push({ kind: "challenge", x: g.px, z: g.pz, used: false });
  const shrine = g.interact.find((it) => it.kind === "challenge")!;
  g.px = shrine.x;
  g.pz = shrine.z;
  tryUse(g, save);
  const pack = g.enemies.filter((e) => e.challenge);
  assert.equal(pack.length, 12);
  assert.ok(pack.every((e) => e.elite));
  assert.ok(pack.every((e) => Math.abs(e.maxHp - 20 * 0.8 * 15) < 0.01));
  assert.ok(pack.every((e) => Math.abs(e.dmg - 20 * 0.75 * 1.5) < 0.01));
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
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  g.stageT = 16 * 60;
  for (let i = 0; i < 40; i++) step(g, idle, 0.05, save);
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
  for (let phase = 0; phase < 3; phase++) {
    const live = g.enemies.find((e) => e.kind === "final" && e.hp > 0);
    assert.ok(live, `phase ${phase + 1} never rose`);
    live!.hp = 0;
    for (let i = 0; i < 20; i++) {
      g.hp = 1e6;
      step(g, idle, 0.05, save);
    }
  }
  assert.equal(g.phase, "bossmap");
  assert.ok(g.interact.some((it) => it.kind === "portal"));
  assert.ok(save.quests.includes("q-scythe"));
});

test("the last final-boss kill clears leftover warning rings", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 9 });
  g.vaultOpened = true;
  g.phase = "swarm";
  g.interact.push({ kind: "portal", x: g.px, z: g.pz });
  tryUse(g, save);
  g.stats.enemyAmount.mul = 0;
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  for (let phase = 0; phase < 2; phase++) {
    const live = g.enemies.find((e) => e.kind === "final" && e.hp > 0);
    assert.ok(live, `phase ${phase + 1} never rose`);
    live!.hp = 0;
    for (let i = 0; i < 20; i++) {
      g.hp = 1e6;
      step(g, idle, 0.05, save);
    }
  }
  g.zones.push({ x: g.px, z: g.pz, r: 8, life: 8, arm: 2, dmg: 40, kind: "hazard", weapon: "hazard", proc: 0 });
  const last = g.enemies.find((e) => e.kind === "final" && e.hp > 0);
  assert.ok(last, "the last phase never rose");
  last!.hp = 0;
  for (let i = 0; i < 20; i++) {
    g.hp = 1e6;
    step(g, idle, 0.05, save);
  }
  assert.equal(g.zones.some((z) => z.kind === "hazard"), false, "a warning ring stayed after the last kill");
  assert.ok(g.interact.some((it) => it.kind === "portal"));
  assert.equal(g.zones.filter((z) => z.kind === "lamp").length, 4);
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

test("a shambler that closes to the stand-off ring hits a standing player", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.evasion.flat = 0;
  dummy(g, g.px + 4, g.pz, { hp: 5000, dmg: 20, speed: 5, hitCd: 0 });
  const hp = g.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 90; i++) step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(g.hp < hp);
  assert.ok(Math.hypot(g.enemies[0].x - g.px, g.enemies[0].z - g.pz) >= 1.5);
});

test("a live 50 ms step still lets a shambler hit a standing player", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.evasion.flat = 0;
  dummy(g, g.px + 4, g.pz, { hp: 5000, dmg: 15, speed: 6.5, hitCd: 0 });
  const hp = g.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 160; i++) step(g, idle, 0.05, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(g.hp < hp);
  assert.ok(Math.hypot(g.enemies[0].x - g.px, g.enemies[0].z - g.pz) >= 1.5);
});

test("running straight through a shambler still deals contact damage", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.evasion.flat = 0;
  dummy(g, g.px + 3, g.pz, { hp: 5000, dmg: 15, speed: 0, hitCd: 0 });
  const hp = g.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 20; i++) step(g, { mx: 1, mz: 0, jump: false, slam: false, flex: false }, 0.05, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(g.hp < hp);
});

test("a normal jump on uneven yard ground does not deal fall damage", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 11 });
  muteSpawn(g);
  const hp = g.hp;
  assert.ok(Math.abs(g.py - (terrainY(g, g.px, g.pz) + 0.05)) < 0.001);
  step(g, { mx: 0, mz: 0, jump: true, slam: false, flex: false }, 1 / 30, save);
  for (let i = 0; i < 50; i++) step(g, idle, 1 / 30, save);
  assert.equal(g.grounded, true);
  assert.equal(g.hp, hp);
});

test("an uncommon crit charge offer adds 6% crit as a flat bonus", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.overlay = { kind: "stats", offers: [{ stat: "crit", amount: 1, rarity: "uncommon", bracket: "flat" }] };
  pickStat(g, 0);
  assert.ok(Math.abs(g.stats.crit.flat - 0.06) < 0.0001);
  assert.equal(describeStatOffer("crit", "uncommon"), "+6% Crit chance");
  assert.equal(describeStatOffer("damage", "common"), "+12% Damage");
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
  dummy(g, g.px, g.pz, { dmg: 20, strikeT: 0.01 });
  const hp = g.hp;
  const blocks = g.aegisLeft;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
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

test("Recovery Magnet pulls XP from range 100 and not from 150", () => {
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
  const firstMini = g.stashEnemies.filter((e) => e.miniboss).map((e) => e.kind);
  assert.equal(firstMini.length, 1);
  assert.ok(firstMini[0] === "ghostham" || firstMini[0] === "calcium");
  assert.equal(g.stageBossUp, false);
  g.stageT = 500;
  step(g, idle, 0.05, save);
  const laterMini = g.stashEnemies.filter((e) => e.miniboss).map((e) => e.kind);
  assert.equal(laterMini.length, 2);
  assert.ok(laterMini.includes("ghostham") && laterMini.includes("calcium"));
  assert.equal(g.stashEnemies.some((e) => e.kind === "stageboss"), false);
  assert.equal(g.interact.some((it) => it.kind === "bossportal") || g.stashInteract.some((it) => it.kind === "bossportal"), false);
  assert.ok(g.interact.some((it) => it.kind === "crypt") || g.stashInteract.some((it) => it.kind === "crypt"));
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
  dummy(g, g.px, g.pz, { dmg: 40, strikeT: 0.01 });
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

test("a Bloater swells, then bursts on a player who stays", () => {
  const burst = (flee: boolean) => {
    const save = defaultSave();
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.evasion.mul = 0;
    g.stats.armor.mul = 0;
    g.stats.regen.mul = 0;
    dummy(g, g.px + 1, g.pz, { kind: "bloater", hp: 1, dmg: 30, speed: 0 });
    const hp = g.hp;
    g.weapons[0].cd = 0;
    while (g.enemies.length) step(g, idle, 1 / 60, save);
    g.weapons = [];
    const warned = g.zones.find((z) => z.kind === "hazard")!;
    assert.ok(warned && (warned.arm ?? 0) > 0.4, "no warning ring");
    assert.equal(g.hp, hp, "it hurt before the ring closed");
    for (let i = 0; i < 60; i++) step(g, { ...idle, mx: flee ? -1 : 0 }, 1 / 60, save);
    return hp - g.hp;
  };
  assert.equal(burst(false), 30);
  assert.equal(burst(true), 0);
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
  const randFar = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 20; i++) step(far, idle, 1 / 30, save);
  } finally {
    Math.random = randFar;
  }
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
  const randNear = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 20; i++) step(near, idle, 1 / 30, save);
    assert.equal(near.hp,hpNear);
    assert.ok(near.zones.some(z=>z.kind==="hazard" && (z.arm ?? 0)>0));
    for (let i = 0; i < 15; i++) step(near, idle, 1 / 30, save);
  } finally {
    Math.random = randNear;
  }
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
  g.stats.enemyAmount.mul = 0;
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
  const spit = dummy(g, g.px + 0.4, g.pz, { kind: "spitter", hp: 20, strikeT: 0.01, dmg: 1 });
  step(g, idle, 1 / 30, save);
  assert.equal(save.counters.cactus ?? 0, 0);
  spit.hp = 0.1;
  spit.x = g.px + 0.4;
  spit.z = g.pz;
  g.stats.thorns.flat = 40;
  spit.strikeT = 0.01;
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
  for (let i = 0; i < 50; i++) step(g, idle, 1 / 30, save);
  assert.equal(g.over, true);
  assert.equal(save.challenges, 1);
  assert.equal(save.counters["yard-t1-hold"], 2);
});

test("Dragon Breath crits on contact ticks", () => {
  const save = defaultSave();
  const plain = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 4 });
  muteSpawn(plain);
  plain.weapons = [{ id: "cone", level: 1, dmg: 16, size: 1, proj: 0, kb: 0.5, dur: 1.5, spd: 0, bounce: 0, crit: 0, critDmg: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  plain.stats.crit.flat = 0;
  plain.yaw = 0;
  const a = dummy(plain, plain.px, plain.pz + 2, { hp: 1e6 });
  const hpA = a.hp;
  const crit = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 4 });
  muteSpawn(crit);
  crit.weapons = [{ id: "cone", level: 1, dmg: 16, size: 1, proj: 0, kb: 0.5, dur: 1.5, spd: 0, bounce: 0, crit: 0, critDmg: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  crit.stats.crit.flat = 1;
  crit.yaw = 0;
  const b = dummy(crit, crit.px, crit.pz + 2, { hp: 1e6 });
  const hpB = b.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 30; i++) {
      step(plain, idle, 1 / 30, save);
      step(crit, idle, 1 / 30, save);
    }
  } finally {
    Math.random = rand;
  }
  assert.ok(hpA - a.hp > 0);
  assert.ok((hpB - b.hp) / (hpA - a.hp) > 1.8);
  assert.ok((save.counters.crits ?? 0) > 0);
});

test("a once hazard hits once at 30 and 60 fps", () => {
  const lost = (fps: number) => {
    const save = defaultSave();
    const g = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 5 });
    muteSpawn(g);
    g.stats.armor.flat = 0;
    g.stats.evasion.flat = 0;
    g.stats.evasion.mul = 0;
    g.stats.regen.flat = 0;
    g.stats.regen.mul = 0;
    g.shield = 0;
    g.zones.push({ x: g.px, z: g.pz, r: 4, life: 2, dmg: 1.5, kind: "hazard", weapon: "hazard", proc: 0, arm: 0, chase: 7, once: true });
    const hp0 = g.hp;
    const dt = 1 / fps;
    for (let t = 0; t < 1 - 1e-9; t += dt) step(g, idle, dt, save);
    return hp0 - g.hp;
  };
  const a = lost(30);
  const b = lost(60);
  assert.ok(Math.abs(a - 1.5) < 0.05);
  assert.ok(Math.abs(b - 1.5) < 0.05);
});

test("Burn Grid lava damage does not scale with frame rate", () => {
  const lost = (fps: number) => {
    const save = defaultSave();
    const g = startRun({ map: "dune", tier: 1, charId: "warden", save, clock: 1, seed: 5, challenge: "dune-t1-burn" });
    muteSpawn(g);
    g.stats.armor.flat = 0;
    g.stats.evasion.mul = 0;
    g.stats.regen.flat = 0;
    g.stats.regen.mul = 0;
    g.shield = 0;
    g.px = 0;
    g.pz = 0;
    g.stageT = 5.05;
    const hp0 = g.hp;
    const dt = 1 / fps;
    for (let t = 0; t < 1 - 1e-9; t += dt) step(g, idle, dt, save);
    return hp0 - g.hp;
  };
  const a = lost(30);
  const b = lost(60);
  assert.ok(Math.abs(a - 20) < 1);
  assert.ok(Math.abs(b - 20) < 1);
});

test("Riot Plate shockwaves after a block and not on a timer", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "aegis", save, clock: 1, seed: 6 });
  muteSpawn(g);
  g.weapons = [{ id: "aegis", level: 1, dmg: 10, size: 1, proj: 2, kb: 1, dur: 0, spd: 0, bounce: 0, crit: 0, critDmg: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  g.aegisLeft = 2;
  const e = dummy(g, g.px + 1.2, g.pz, { hp: 1e6, hitCd: 99 });
  const hp0 = e.hp;
  for (let i = 0; i < 90; i++) step(g, idle, 1 / 30, save);
  assert.equal(e.hp, hp0);
  e.strikeT = 0.01;
  e.x = g.px + 0.3;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(e.hp < hp0);
  assert.equal(g.aegisLeft, 1);
});

test("a miniboss at range 10 does not land a generic ranged hit", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 7 });
  muteSpawn(g);
  g.stats.armor.flat = 0;
  g.stats.evasion.flat = 0;
  dummy(g, g.px + 10, g.pz, { kind: "golem", hp: 500, dmg: 40, speed: 0, miniboss: true, attackCd: 0, specGap: 99, specCd: 99 });
  const hp0 = g.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(g.hp, hp0);
});

test("Mercy Spike rolls at most once per 0.3 seconds", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 9 });
  muteSpawn(g);
  g.items.daggeritem = 1;
  g.stats.powerupChance.mul = 0;
  g.lastKillChest = g.runT;
  g.weapons = [{ id: "aura", level: 1, dmg: 1, size: 1, proj: 1, kb: 0, dur: 0, spd: 0, bounce: 0, crit: 0, critDmg: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  for (let i = 0; i < 40; i++) dummy(g, g.px + 0.2, g.pz, { hp: 50 });
  const rand = Math.random;
  Math.random = () => 0;
  try {
    step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(g.enemies.filter((e) => e.hp > 0).length, 39);
  assert.equal(g.kills, 1);
});

test("egg frogs run away and keep knockback resistance 1", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 10 });
  g.stats.enemyAmount.mul = 0;
  g.weapons.forEach((w) => {
    w.cd = 99;
  });
  g.enemies = [];
  const egg = g.interact.find((it) => it.kind === "egg");
  assert.ok(egg);
  g.px = egg!.x;
  g.pz = egg!.z;
  tryUse(g, save);
  const frogs = g.enemies.filter((e) => e.kind === "frog");
  assert.equal(frogs.length, 3);
  assert.ok(frogs.every((e) => e.kb === 1));
  const d0 = frogs.map((e) => Math.hypot(e.x - g.px, e.z - g.pz));
  for (let i = 0; i < 30; i++) step(g, idle, 1 / 30, save);
  const left = g.enemies.filter((e) => e.kind === "frog");
  assert.ok(left.every((e, i) => Math.hypot(e.x - g.px, e.z - g.pz) > d0[i]));
});

test("chest Banish spends gold and withholds the item", () => {
  const save = defaultSave();
  save.shop.banish = 2;
  const g = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 17 });
  g.gold = 1000;
  const chest = g.interact.find((it) => it.kind === "chest" && !it.free)!;
  g.px = chest.x;
  g.pz = chest.z;
  tryUse(g, save);
  assert.equal(g.overlay.kind, "chest");
  const item = g.overlay.kind === "chest" ? g.overlay.item : "";
  assert.equal(g.items[item] ?? 0, 0);
  banishChest(g, save);
  assert.equal(g.items[item] ?? 0, 0);
  assert.ok(g.banned.includes(item));
  assert.equal(g.gold, 970);
  const chest2 = g.interact.find((it) => it.kind === "chest" && !it.free)!;
  g.px = chest2.x;
  g.pz = chest2.z;
  tryUse(g, save);
  const taken = g.overlay.kind === "chest" ? g.overlay.item : "";
  closeOverlay(g, save);
  assert.equal(g.items[taken] ?? 0, 1);
});

test("toggling off every Common skips that rarity in chests", () => {
  const save = defaultSave();
  save.disabledItems = ["borgar", "clover", "doll", "juice", "ghost", "goldglove", "gym", "icecrystal", "key", "medkit", "cheese", "oats", "oldmask", "skuleg", "slip", "glasses", "bracelet", "socks", "wrench", "battery", "buster", "cactus"];
  const counts: Record<string, number> = {};
  const rand = Math.random;
  Math.random = () => 0.01;
  try {
    for (let n = 0; n < 20; n++) {
      const g = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 30 + n });
      g.gold = 1e6;
      const chest = g.interact.find((it) => it.kind === "chest")!;
      g.px = chest.x;
      g.pz = chest.z;
      tryUse(g, save);
      const item = g.overlay.kind === "chest" ? g.overlay.item : "none";
      const rarity = g.overlay.kind === "chest" ? g.overlay.rarity : "none";
      counts[rarity] = (counts[rarity] ?? 0) + 1;
      counts[item] = (counts[item] ?? 0) + 1;
    }
  } finally {
    Math.random = rand;
  }
  assert.equal(counts.common ?? 0, 0);
  assert.ok((counts.legendary ?? 0) + (counts.epic ?? 0) + (counts.rare ?? 0) === 20);
});

test("USE on the Dust Tier 2 portal as Zip completes the beam quest", () => {
  const save = defaultSave();
  const g = startRun({ map: "dune", tier: 2, charId: "arc", save, clock: 1, seed: 21 });
  g.phase = "bossmap";
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  tryUse(g, save);
  assert.equal(g.overlay.kind, "won");
  assert.ok(save.quests.includes("q-beam"));
});

test("a spawned Cactus Spit fires after its cooldown", () => {
  const save = defaultSave();
  const g = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.zones = [];
  dummy(g, g.px + 6, g.pz, { kind: "spitter", hp: 500, dmg: 30, speed: 0, attackCd: 2 });
  const hp = g.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 30; i++) step(g, idle, 1 / 30, save);
    assert.equal(g.hp, hp);
    for (let i = 0; i < 90; i++) step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(g.hp < hp);
});

test("the final-boss map fills with swarm ghosts", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.phase = "swarm";
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  tryUse(g, save);
  g.stats.enemyAmount.mul = 1;
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  for (let i = 0; i < 90; i++) {
    g.hp = 1e6;
    step(g, idle, 1 / 30, save);
  }
  assert.equal(g.phase, "bossmap");
  assert.ok(g.enemies.some((e) => e.kind === "ghost"));
  assert.equal(g.enemies.some((e) => e.kind === "shambler"), false);
});

test("a hit blocks the next hit for 0.15 seconds", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.evasion.flat = 0;
  dummy(g, g.px, g.pz, { dmg: 20, speed: 0, strikeT: 0.01 });
  dummy(g, g.px, g.pz, { dmg: 20, speed: 0, strikeT: 0.01 });
  const hp = g.hp;
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  const lost = hp - g.hp;
  assert.ok(lost > 0);
  assert.ok(lost < 30);
});

test("a Magnet powerup sends every XP shard and coin flying in", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.pickups.push({ x: g.px + 40, z: g.pz, kind: "xp", value: 1 });
  g.pickups.push({ x: g.px - 60, z: g.pz, kind: "gold", value: 5 });
  g.pickups.push({ x: g.px, z: g.pz, kind: "power", value: 1, power: "magnet" });
  const gold = g.gold;
  step(g, idle, 1 / 30, save);
  // Caught, not teleported.
  assert.ok(g.pickups.every((p) => p.drawn !== undefined));
  assert.ok(g.pickups.every((p) => Math.hypot(p.x - g.px, p.z - g.pz) > 30));
  for (let i = 0; i < 45 && g.pickups.length; i++) step(g, idle, 1 / 30, save);
  assert.equal(g.pickups.length, 0);
  assert.ok(g.xp > 0);
  assert.equal(g.gold, gold + 5);
});

test("the magnet shrine reels in loot from across the map within about a second and a half", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.pickups = [
    { x: g.px + 180, z: g.pz, kind: "xp", value: 1 },
    { x: g.px, z: g.pz - 120, kind: "gold", value: 3 },
    { x: g.px + 50, z: g.pz + 50, kind: "borgar", value: 1 },
  ];
  g.interact = [{ kind: "magnet", x: g.px, z: g.pz, used: false }];
  tryUse(g, save);
  for (let i = 0; i < 45; i++) step(g, idle, 1 / 30, save);
  assert.deepEqual(g.pickups.map((p) => p.kind), ["borgar"]);
});

test("Root Warden phase 3 deals less than phase 1", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 2 });
  muteSpawn(g);
  g.phase = "swarm";
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  tryUse(g, save);
  const first = g.enemies.find((e) => e.kind === "final");
  assert.ok(first);
  const dmg1 = first!.dmg;
  first!.hp = 0;
  step(g, idle, 1 / 30, save);
  const second = g.enemies.find((e) => e.kind === "final");
  assert.ok(second);
  second!.hp = 0;
  step(g, idle, 1 / 30, save);
  const third = g.enemies.find((e) => e.kind === "final");
  assert.ok(third);
  assert.ok(third!.dmg < dmg1 * 0.7);
});

test("poison deals at least 1 per stack on each half-second tick", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.damage.flat = 0;
  g.stats.damage.mul = 0.1;
  const foe = dummy(g, g.px + 4, g.pz, { hp: 500, speed: 0 });
  foe.poison = 10;
  foe.poisonTicks = 10;
  const hp = foe.hp;
  step(g, idle, 0.49, save);
  assert.equal(foe.hp, hp);
  step(g, idle, 0.02, save);
  assert.equal(foe.hp, hp - 10);
});

test("burn hits once a second for base damage times 0.85", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  const foe = dummy(g, g.px + 4, g.pz, { hp: 500, speed: 0 });
  foe.burnTicks = 3;
  const hp = foe.hp;
  step(g, idle, 0.99, save);
  assert.equal(foe.hp, hp);
  step(g, idle, 0.02, save);
  assert.ok(Math.abs(foe.hp - (hp - (8 + g.level) * 0.85)) < 1e-6);
});

test("pickup range pulls XP and leaves powerups on the ground", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.pickups.push({ x: g.px + 3, z: g.pz, kind: "xp", value: 1 });
  g.pickups.push({ x: g.px + 3, z: g.pz, kind: "power", value: 1, power: "haste" });
  step(g, idle, 1 / 30, save);
  const xp = g.pickups.find((p) => p.kind === "xp");
  const power = g.pickups.find((p) => p.kind === "power");
  assert.ok(!xp || Math.hypot(xp.x - g.px, xp.z - g.pz) < 3);
  assert.ok(power);
  assert.ok(Math.hypot(power!.x - g.px, power!.z - g.pz) > 2.5);
});

test("stun lasts 3 seconds times Duration", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons.forEach((w) => {
    w.cd = 0;
  });
  g.items.mitts = 1;
  g.items.mittTick = 0;
  g.stats.duration.pct = 1;
  const foe = dummy(g, g.px, g.pz, { hp: 500, speed: 0 });
  step(g, idle, 1 / 30, save);
  assert.ok(foe.stunT > 5.5 && foe.stunT <= 6);
});

test("a Time powerup freezes enemies and leaves player speed alone", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.powerT.time = 12;
  const foe = dummy(g, g.px + 4, g.pz, { hp: 500, speed: 6 });
  const x0 = g.px;
  const ex = foe.x;
  for (let i = 0; i < 30; i++) step(g, { mx: 1, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
  assert.ok(g.px - x0 > 8);
  assert.equal(foe.x, ex);
});

test("a shield soak still starts the 0.15 second hit cooldown", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.evasion.mul = 0;
  g.shield = 100;
  dummy(g, g.px, g.pz, { dmg: 20, speed: 0, strikeT: 0.01 });
  dummy(g, g.px, g.pz, { dmg: 20, speed: 0, strikeT: 0.01 });
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(g.shield, 80);
  assert.ok(g.hurtUntil > g.realT);
});

test("one Hex Doll keeps at most two enemies cursed", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.doll = 1;
  for (let i = 0; i < 8; i++) dummy(g, g.px + 3 + i, g.pz, { hp: 5000, speed: 0 });
  for (let i = 0; i < 120; i++) step(g, idle, 1 / 30, save);
  assert.ok(g.enemies.filter((e) => e.cursed > 0).length <= 2);
});

test("lifetime kills unlock the Revolver quest", () => {
  const save = defaultSave();
  save.kills = 7499;
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  const foe = dummy(g, g.px + 2, g.pz, { hp: 1, speed: 0 });
  foe.poison = 1;
  foe.poisonTicks = 10;
  for (let i = 0; i < 16; i++) step(g, idle, 1 / 30, save);
  assert.ok(save.quests.includes("q-revolver"));
});

test("a burst hazard hits once and a laser can be dodged", () => {
  const save = defaultSave();
  const burst = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 5 });
  muteSpawn(burst);
  burst.stats.armor.flat = 0;
  burst.stats.evasion.mul = 0;
  burst.stats.regen.mul = 0;
  burst.shield = 0;
  burst.zones.push({ x: burst.px, z: burst.pz, r: 4, life: 2, dmg: 40, kind: "hazard", weapon: "hazard", proc: 0, arm: 0, chase: 0, once: true });
  const hp = burst.hp;
  for (let i = 0; i < 30; i++) step(burst, idle, 1 / 30, save);
  assert.equal(hp - burst.hp, 40);

  const laser = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 5 });
  muteSpawn(laser);
  laser.stats.armor.flat = 0;
  laser.stats.evasion.flat = 1000;
  laser.stats.regen.mul = 0;
  laser.shield = 0;
  laser.zones.push({ x: laser.px, z: laser.pz, r: 4, life: 2, dmg: 40, kind: "hazard", weapon: "hazard", proc: 0, arm: 0, chase: 18, pulse: true });
  const laserHp = laser.hp;
  const rand = Math.random;
  Math.random = () => 0;
  try {
    step(laser, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(laser.hp, laserHp);
});

test("a Microwave copy keeps item stats and does not destroy a capped item", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 5 });
  g.items.clover = 1;
  g.stats.luck.flat = 0.25;
  g.gold = 1e6;
  g.interact = [{ kind: "micro", x: g.px, z: g.pz, rarity: "common", uses: 3 }];
  tryUse(g, save);
  tryUse(g, save);
  tryUse(g, save);
  assert.equal(g.items.clover, 1);
  assert.equal(g.stats.luck.flat, 0.25);

  const cap = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 5 });
  cap.items.anvil = 1;
  cap.items.bigbonk = 1;
  cap.gold = 1e6;
  cap.interact = [{ kind: "micro", x: cap.px, z: cap.pz, rarity: "legendary", uses: 1 }];
  tryUse(cap, save);
  assert.equal((cap.items.anvil ?? 0) + (cap.items.bigbonk ?? 0), 2);
});

test("a Microwave charges the current chest price", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 5 });
  g.items.ccgreen = 2;
  g.items.clover = 1;
  g.chestsOpened = 5;
  g.gold = 1e6;
  const chest = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 5 });
  chest.items.ccgreen = 2;
  chest.chestsOpened = 5;
  chest.gold = 1e6;
  chest.interact = [{ kind: "chest", x: chest.px, z: chest.pz, free: false }];
  const chestGold = chest.gold;
  tryUse(chest, save);
  g.interact = [{ kind: "micro", x: g.px, z: g.pz, rarity: "common", uses: 1 }];
  const microGold = g.gold;
  tryUse(g, save);
  assert.ok(Math.abs(chestGold - chest.gold - (microGold - g.gold)) < 0.01);
});

test("a portal clears the sandstorm window", () => {
  const save = defaultSave();
  const g = startRun({ map: "dune", tier: 2, charId: "scout", save, clock: 1, seed: 5 });
  g.phase = "swarm";
  g.stage = 1;
  g.sandstormUntil = 101;
  g.stageT = 500;
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  tryUse(g, save);
  assert.equal(g.sandstormUntil, 0);
});

test("higher Difficulty refills the final swarm faster", () => {
  const save = defaultSave();
  const idleRun = (difficulty: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 5 });
    g.phase = "swarm";
    g.swarmT = 30;
    g.enemies = [];
    g.stats.difficulty.flat = difficulty;
    for (let i = 0; i < 30; i++) step(g, idle, 1 / 30, save);
    return g.enemies.filter((e) => e.hp > 0).length;
  };
  assert.ok(idleRun(10) > idleRun(0));
});

test("No Signal does not gain XP from a pot", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 3, challenge: "fog-t3-nosignal" });
  muteSpawn(g);
  g.interact = [{ kind: "pot", x: g.px, z: g.pz, big: false, silver: false, pumpkin: true, vault: false }];
  const rand = Math.random;
  Math.random = () => 0.5;
  try {
    tryUse(g, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(g.xp, 0);
  assert.equal(g.xpGained, 0);
  assert.equal(g.level, 1);
});

test("No Steel never offers a weapon", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3, challenge: "yard-t1-nosteel" });
  muteSpawn(g);
  assert.equal(g.weapons.length, 0);
  const kinds: string[] = [];
  for (let n = 0; n < 8; n++) {
    g.pickups.push({ x: g.px, z: g.pz, kind: "xp", value: 40 });
    step(g, idle, 1 / 60, save);
    if (g.overlay.kind === "level") {
      for (const o of g.overlay.offers) kinds.push(o.kind);
      pickOffer(g, 0, save);
      if (g.overlay.kind !== "none") closeOverlay(g, save);
    }
  }
  assert.equal(g.weapons.length, 0);
  assert.ok(kinds.length > 0);
  assert.ok(kinds.every((kind) => kind === "newTome" || kind === "tome"));
  g.interact = [{ kind: "secret", id: "disc", x: g.px, z: g.pz, used: false }];
  tryUse(g, save);
  assert.equal(g.weapons.length, 0);
  assert.ok(save.unlocks.includes("wep:rang"));
});

test("Hard Contact speeds up swarm-event and final-swarm spawns", () => {
  const save = defaultSave();
  const hard = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 7, challenge: "yard-t1-hard" });
  const plain = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 7 });
  const speedOf = (g: GameState, setup: (row: GameState) => void) => {
    g.enemies = [];
    g.interact = [];
    setup(g);
    step(g, idle, 1 / 30, save);
    const spawned = g.enemies.find(e => e.hp > 0);
    assert.ok(spawned);
    return spawned.speed;
  };
  const event = (g: GameState) => {
    g.phase = "stage";
    g.stageT = 250;
    g.swarmEventUntil = 280;
    g.swarmEventEnemy = "shambler";
    g.spawnBudget = 20;
  };
  const swarm = (g: GameState) => {
    g.phase = "swarm";
    g.swarmT = 30;
    g.spawnBudget = 20;
  };
  assert.ok(speedOf(hard, event) > speedOf(plain, event));
  assert.ok(speedOf(hard, swarm) > speedOf(plain, swarm));
});

test("Toxin Flask hits a far dummy and leaves a poison pool", () => {
  const save = defaultSave();
  save.unlocks.push("wep:flask");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons = [{ id: "flask", level: 1, dmg: 1, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 16, dur: 3, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const far = dummy(g, g.px + 12, g.pz, { hp: 500, speed: 0 });
  for (let i = 0; i < 180; i++) {
    if (g.overlay.kind !== "none") closeOverlay(g, save);
    step(g, idle, 1 / 60, save);
  }
  assert.ok(far.hp < 500 || far.poison > 0);
  assert.ok(g.zones.some((z) => z.kind === "poison"));
});

test("Incendiary Trail drops more patches at higher Attack Speed", () => {
  const save = defaultSave();
  const patches = (as: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.attackSpeed.mul = as;
    g.weapons = [{ id: "trail", level: 1, dmg: 5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1.5, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
    for (let i = 0; i < 24; i++) step(g, idle, 1 / 60, save);
    return g.zones.length;
  };
  assert.ok(patches(3) > patches(1));
});

test("a War Scythe elite kill charges the next sweep", () => {
  const save = defaultSave();
  save.unlocks.push("wep:scythe");
  const g = startRun({ map: "yard", tier: 1, charId: "reaper", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons = [{ id: "scythe", level: 1, dmg: 11, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
  dummy(g, g.px + 1, g.pz, { hp: 1, elite: true, speed: 0 });
  step(g, idle, 1 / 60, save);
  assert.equal(g.kills, 1);
  assert.equal(g.scytheCharge, true);
  if (g.overlay.kind === "level") pickOffer(g, 0, save);
  else if (g.overlay.kind !== "none") closeOverlay(g, save);
  g.weapons[0].cd = 0;
  const foe = dummy(g, g.px + 1, g.pz, { hp: 5000, speed: 0 });
  step(g, idle, 1 / 60, save);
  assert.ok(5000 - foe.hp > 11);
  assert.equal(g.scytheCharge, false);
});

test("a disco laser hits more than once", () => {
  const save = defaultSave();
  const g = startRun({ map: "dune", tier: 1, charId: "warden", save, clock: 1, seed: 5 });
  muteSpawn(g);
  g.phase = "bossmap";
  g.hp = 5000;
  g.stats.maxHp.flat = 4900;
  g.stats.armor.flat = 0;
  g.stats.armor.mul = 0;
  g.stats.evasion.flat = 0;
  g.stats.evasion.mul = 0;
  g.shield = 0;
  g.stats.regen.mul = 0;
  dummy(g, g.px, g.pz, {
    kind: "final",
    hp: 8000,
    dmg: 40,
    speed: 0,
    boss: true,
    specCd: 0,
  });
  g.enemies[0].specGap = 0;
  g.enemies[0].specCd = 0;
  g.enemies[0].atkCd = { disco: 0, laser: 99, predict: 99, circle: 99 };
  let hits = 0;
  let last = g.hp;
  for (let i = 0; i < 60 * 8; i++) {
    const z = g.zones.find((row) => row.kind === "hazard" && (row.arm ?? 0) <= 0);
    if (z) {
      g.px = z.x;
      g.pz = z.z;
    }
    step(g, idle, 1 / 60, save);
    if (g.hp < last - 0.01) hits++;
    last = g.hp;
  }
  assert.ok(hits > 1);
});

test("Orbit Stones can roll a contact proc more than once in one cycle", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons = [{ id: "orbit", level: 1, dmg: 12, size: 1, proj: 3, bounce: 0, crit: 0, critDmg: 0, spd: 1.5, dur: 3, kb: 2.5, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px + 2.4, g.pz, { hp: 1e6, speed: 0 });
  let procs = 0;
  let lastCd = 0;
  for (let i = 0; i < 60; i++) {
    e.x = g.px + 2.4;
    e.z = g.pz;
    step(g, idle, 1 / 60, save);
    const cd = e.zoneCd.orbit ?? 0;
    if (cd > lastCd + 0.05) procs++;
    lastCd = cd;
  }
  assert.ok(procs >= 2);
});

test("Toxin Flask lands sooner when Projectile Speed is doubled", () => {
  const save = defaultSave();
  save.unlocks.push("wep:flask");
  const land = (spdMul: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.projSpeed.mul = spdMul;
    g.weapons = [{ id: "flask", level: 1, dmg: 1, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 16, dur: 3, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
    for (let i = 0; i < 240; i++) {
      step(g, idle, 1 / 60, save);
      if (g.zones.some((z) => z.kind === "poison")) return (i + 1) / 60;
    }
    return 99;
  };
  const slow = land(1);
  const fast = land(2);
  assert.ok(fast < slow);
  assert.ok(slow < 3);
});

test("Incendiary Trail does not knock enemies", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons = [{ id: "trail", level: 1, dmg: 5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1.5, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px + 1.7, g.pz, { hp: 5000, speed: 0 });
  const hp0 = e.hp;
  const start = Math.hypot(e.x - g.px, e.z - g.pz);
  for (let i = 0; i < 20; i++) step(g, idle, 1 / 60, save);
  assert.ok(e.hp < hp0);
  assert.ok(Math.abs(Math.hypot(e.x - g.px, e.z - g.pz) - start) < 0.05);
});

test("Orbit Stones knockback uses the weapon knockback value", () => {
  const save = defaultSave();
  const push = (kb: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.weapons = [{ id: "orbit", level: 1, dmg: 12, size: 1, proj: 3, bounce: 0, crit: 0, critDmg: 0, spd: 1.5, dur: 3, kb, cd: 0, diceCrit: 0, bloodHp: 0 }];
    const e = dummy(g, g.px + 2.4, g.pz, { hp: 5000, speed: 0 });
    let peak = 0;
    for (let i = 0; i < 24; i++) {
      e.x = g.px + 2.4;
      e.z = g.pz;
      step(g, idle, 1 / 60, save);
      peak = Math.max(peak, Math.hypot(e.x - (g.px + 2.4), e.z - g.pz));
    }
    return peak;
  };
  assert.ok(push(10) > push(1));
});

test("Damage Tome multiplies with Bald Heads in either order", () => {
  const save = defaultSave();
  const run = (baldFirst: boolean) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    const tome = () => {
      for (let i = 0; i < 10; i++) {
        const kind = g.tomes.some((t) => t.id === "damage") ? "tome" : "newTome";
        g.overlay = { kind: "level", offers: [{ kind, id: "damage", rarity: "common" }] };
        pickOffer(g, 0, save);
      }
    };
    const bald = () => {
      g.overlay = { kind: "balance", trade: { up: "damage", down: "luck" } };
      acceptBalance(g);
    };
    if (baldFirst) {
      bald();
      tome();
    } else {
      tome();
      bald();
    }
    return finalStat("damage", g.stats.damage);
  };
  assert.ok(Math.abs(run(false) - run(true)) < 0.001);
  assert.ok(Math.abs(run(false) - 3.6) < 0.001);
});

test("a flask poison pool adds the same stacks at 30 and 60 fps", () => {
  const save = defaultSave();
  save.unlocks.push("wep:flask");
  const stacks = (fps: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.weapons = [{ id: "flask", level: 1, dmg: 1, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 16, dur: 3, kb: 1, cd: 99, diceCrit: 0, bloodHp: 0 }];
    const e = dummy(g, g.px, g.pz, { hp: 1e6, speed: 0 });
    g.zones.push({ x: g.px, z: g.pz, r: 2.2, life: 3, dmg: 1, kind: "poison", weapon: "flask", proc: 0.9 });
    for (let t = 0; t < 1 - 1e-9; t += 1 / fps) {
      e.x = g.px;
      e.z = g.pz;
      step(g, idle, 1 / fps, save);
    }
    return e.poison;
  };
  assert.ok(Math.abs(stacks(30) - stacks(60)) < 0.01);
});

test("Dragonfire burn lasts 3 seconds times Duration", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.duration.mul = 1.5;
  const foe = dummy(g, g.px + 4, g.pz, { hp: 500, speed: 0 });
  foe.burnTicks = 3 * 1.5;
  let t = 0;
  while (foe.burnTicks > 0 && t < 8) {
    step(g, idle, 1 / 60, save);
    t += 1 / 60;
  }
  assert.ok(t > 4.4 && t < 4.6);
});

test("Nox poison spread lasts 5 seconds times Duration", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "plague", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.duration.mul = 2;
  const dur = finalStat("duration", g.stats.duration);
  const src = dummy(g, g.px, g.pz, { hp: 1 });
  src.poison = 8;
  src.poisonTicks = 2;
  src.poisonAcc = 0.49;
  const near = dummy(g, g.px + 1.2, g.pz, { hp: 500 });
  for (let i = 0; i < 8; i++) step(g, idle, 1 / 60, save);
  assert.equal(src.dead, true);
  assert.equal(near.poison, 8);
  assert.equal(near.poisonTicks, Math.round(2 * 5 * dur));
});

test("flask poison lasts 3 seconds and caps at 5", () => {
  const save = defaultSave();
  save.unlocks.push("wep:flask");
  const lasted = (durMul: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.duration.mul = durMul;
    g.weapons = [{ id: "flask", level: 1, dmg: 1, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 16, dur: 3, kb: 1, cd: 99, diceCrit: 0, bloodHp: 0 }];
    const e = dummy(g, g.px, g.pz, { hp: 1e6, speed: 0 });
    g.zones.push({ x: g.px, z: g.pz, r: 2.2, life: 0.05, dmg: 1, kind: "poison", weapon: "flask", proc: 0.9 });
    step(g, idle, 1 / 60, save);
    g.zones = [];
    let t = 0;
    while (e.poison > 0 && t < 12) {
      step(g, idle, 1 / 60, save);
      t += 1 / 60;
    }
    return t;
  };
  assert.ok(lasted(1) > 2.8 && lasted(1) < 3.2);
  assert.ok(lasted(2) > 4.8 && lasted(2) < 5.2);
});

test("Gravity Charge does not use the contact proc window", () => {
  const save = defaultSave();
  save.unlocks.push("wep:hole");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.cleaver = 2;
  g.weapons = [{ id: "hole", level: 1, dmg: 4.5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 20, dur: 7, kb: 6, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px, g.pz, { hp: 1e9, speed: 0 });
  for (let i = 0; i < 60; i++) {
    e.x = g.px;
    e.z = g.pz;
    step(g, idle, 1 / 60, save);
  }
  assert.ok(e.blood <= 2);
});

test("Field Ration drops a healing pickup", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.borgar = 1;
  g.stats.regen.mul = 0;
  g.stats.pickup.mul = 0;
  g.hp = 20;
  dummy(g, g.px + 1, g.pz, { hp: 1, speed: 0 });
  g.weapons = [{ id: "sword", level: 1, dmg: 11, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 2, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const rand = Math.random;
  Math.random = () => 0;
  try {
    step(g, idle, 1 / 60, save);
    assert.ok(g.pickups.some((p) => p.kind === "borgar"));
    assert.ok(g.hp <= 20.01);
    if (g.overlay.kind !== "none") closeOverlay(g, save);
    const drop = g.pickups.find((p) => p.kind === "borgar")!;
    g.px = drop.x;
    g.pz = drop.z;
    step(g, idle, 1 / 60, save);
    assert.ok(g.hp > 30);
  } finally {
    Math.random = rand;
  }
});

test("winning Vault Break finishes the two-challenge quest in the same run", () => {
  const save = defaultSave();
  save.challenges = 1;
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 4, challenge: "fog-t3-vault" });
  const exit = g.interact.find((it) => it.kind === "cryptexit");
  assert.ok(exit);
  g.px = exit!.x;
  g.pz = exit!.z;
  tryUse(g, save);
  assert.equal(save.challenges, 2);
  assert.ok(save.quests.includes("q-arc"));
});

test("zone crits double Gravity Charge damage", () => {
  const save = defaultSave();
  const lost = (crit: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.crit.flat = crit;
    g.weapons = [{ id: "hole", level: 1, dmg: 4.5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 20, dur: 7, kb: 6, cd: 99, diceCrit: 0, bloodHp: 0 }];
    g.zones.push({ x: g.px, z: g.pz, r: 4, life: 7, dmg: 4.5, kind: "hole", weapon: "hole", proc: 0.7 });
    const e = dummy(g, g.px, g.pz, { hp: 1e9, speed: 0 });
    const rand = Math.random;
    Math.random = () => 0;
    const hp0 = e.hp;
    try {
      for (let i = 0; i < 60; i++) {
        e.x = g.px;
        e.z = g.pz;
        step(g, idle, 1 / 60, save);
      }
    } finally {
      Math.random = rand;
    }
    return hp0 - e.hp;
  };
  assert.ok(lost(1) / lost(0) > 1.8);
});

test("Gravity Charge keeps a nearby enemy inside the field", () => {
  const save = defaultSave();
  save.unlocks.push("wep:hole");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons = [{ id: "hole", level: 1, dmg: 4.5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 20, dur: 7, kb: 6, cd: 99, diceCrit: 0, bloodHp: 0 }];
  g.zones.push({ x: g.px, z: g.pz, r: 4, life: 7, dmg: 4.5, kind: "hole", weapon: "hole", proc: 0.7 });
  const e = dummy(g, g.px + 1, g.pz, { hp: 1e6, speed: 0 });
  for (let i = 0; i < 60; i++) step(g, idle, 1 / 60, save);
  assert.ok(Math.hypot(e.x - g.px, e.z - g.pz) < 4);
});

test("Dragon Breath knockback does not scale with frame rate", () => {
  const save = defaultSave();
  const push = (fps: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.weapons = [{ id: "cone", level: 1, dmg: 16, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1.5, kb: 0.5, cd: 99, diceCrit: 0, bloodHp: 0 }];
    g.zones.push({ x: g.px, z: g.pz, r: 8, life: 1.5, dmg: 16, kind: "cone", weapon: "cone", proc: 0.7, ang: 0 });
    const e = dummy(g, g.px, g.pz + 2, { hp: 1e6, speed: 0 });
    const z0 = e.z;
    for (let t = 0; t < 0.2 - 1e-9; t += 1 / fps) step(g, idle, 1 / fps, save);
    return e.z - z0;
  };
  assert.ok(Math.abs(push(30) - push(60)) < 0.05);
});

test("Orbit Stones crits do not scale with frame rate", () => {
  const crits = (fps: number) => {
    const runSave = defaultSave();
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save: runSave, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.crit.flat = 1;
    g.weapons = [{ id: "orbit", level: 1, dmg: 12, size: 1, proj: 3, bounce: 0, crit: 0, critDmg: 0, spd: 1.5, dur: 3, kb: 2.5, cd: 0, diceCrit: 0, bloodHp: 0 }];
    const e = dummy(g, g.px + 2.4, g.pz, { hp: 1e9, speed: 0 });
    const rand = Math.random;
    Math.random = () => 0;
    try {
      for (let t = 0; t < 1 - 1e-9; t += 1 / fps) {
        e.x = g.px + 2.4;
        e.z = g.pz;
        step(g, idle, 1 / fps, runSave);
      }
    } finally {
      Math.random = rand;
    }
    return runSave.counters.crits ?? 0;
  };
  const a = crits(30);
  const b = crits(60);
  assert.ok(a > 0);
  assert.ok(Math.abs(a - b) <= 1);
});

test("extra Gravity Charge holes add proc rolls on one enemy", () => {
  const save = defaultSave();
  save.unlocks.push("wep:hole");
  const rolls = (proj: number, as: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.items.cleaver = 2;
    g.stats.attackSpeed.mul = as;
    g.weapons = [{ id: "hole", level: 1, dmg: 4.5, size: 1, proj, bounce: 0, crit: 0, critDmg: 0, spd: 20, dur: 7, kb: 6, cd: 0, diceCrit: 0, bloodHp: 0 }];
    const e = dummy(g, g.px, g.pz, { hp: 1e9, speed: 0, kb: 99 });
    for (let i = 0; i < 600; i++) {
      const zs = g.zones.filter((z) => z.weapon === "hole");
      if (zs.length) {
        e.x = zs[zs.length - 1].x;
        e.z = zs[zs.length - 1].z;
      }
      if (g.overlay.kind !== "none") g.overlay = { kind: "none" };
      step(g, idle, 1 / 60, save);
    }
    return (e.blood / 10) * 0.7;
  };
  const base = rolls(1, 1);
  const mid = rolls(5, 2);
  assert.ok(Math.abs(base - 0.28) < 0.08);
  assert.ok(Math.abs(mid - 2) < 0.35);
});

test("extra Gale Charge tornadoes add proc rolls on one enemy", () => {
  const save = defaultSave();
  save.unlocks.push("wep:tornado");
  const rolls = (proj: number, as: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.items.cleaver = 2;
    g.stats.attackSpeed.mul = as;
    g.weapons = [{ id: "tornado", level: 1, dmg: 8, size: 1, proj, bounce: 0, crit: 0, critDmg: 0, spd: 20, dur: 1.2, kb: 3, cd: 0, diceCrit: 0, bloodHp: 0 }];
    const e = dummy(g, g.px, g.pz, { hp: 1e9, speed: 0, kb: 99 });
    for (let i = 0; i < 600; i++) {
      const zs = g.zones.filter((z) => z.weapon === "tornado");
      if (zs.length) {
        e.x = zs[zs.length - 1].x;
        e.z = zs[zs.length - 1].z;
      }
      if (g.overlay.kind !== "none") g.overlay = { kind: "none" };
      step(g, idle, 1 / 60, save);
    }
    return e.blood / 10;
  };
  const base = rolls(1, 1);
  const mid = rolls(5, 2);
  assert.ok(Math.abs(base - 0.56) < 0.12);
  assert.ok(Math.abs(mid - 5.56) < 0.8);
});

test("one Toxin Flask throw rolls on-hit once", () => {
  const save = defaultSave();
  save.unlocks.push("wep:flask");
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.cleaver = 2;
  g.weapons = [{ id: "flask", level: 1, dmg: 1, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 16, dur: 3, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px + 8, g.pz, { hp: 1e9, speed: 0 });
  for (let i = 0; i < 40; i++) {
    e.x = g.px + 8;
    e.z = g.pz;
    step(g, idle, 1 / 60, save);
  }
  assert.equal(e.blood, 1);
});

test("egg frogs stay inside the map edge", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  dummy(g, g.px + 4, g.pz, { kind: "frog", speed: 9, hp: 1000 });
  for (let i = 0; i < 60 * 25; i++) step(g, idle, 1 / 60, save);
  assert.ok(Math.hypot(g.enemies[0].x,g.enemies[0].z) <= arenaRadius(g.map)+1e-6);
});

test("a 3 second poison still ticks 6 times at 144 fps", () => {
  const save = defaultSave();
  const lost = (fps: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.regen.mul = 0;
    const e = dummy(g, g.px + 4, g.pz, { hp: 100000, speed: 0 });
    e.poison = 1;
    e.poisonTicks = 6;
    const hp0 = e.hp;
    for (let i = 0; i < Math.round(3 * fps); i++) step(g, idle, 1 / fps, save);
    return hp0 - e.hp;
  };
  assert.equal(lost(30), 6);
  assert.equal(lost(60), 6);
  assert.equal(lost(144), 6);
});

test("a 3 second burn still hits 3 times at 144 fps", () => {
  const save = defaultSave();
  const lost = (fps: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.regen.mul = 0;
    const e = dummy(g, g.px + 4, g.pz, { hp: 100000, speed: 0 });
    e.burnTicks = 3;
    const hp0 = e.hp;
    for (let i = 0; i < Math.round(3 * fps); i++) step(g, idle, 1 / fps, save);
    return hp0 - e.hp;
  };
  const hit = (8 + 1) * 0.85;
  assert.ok(Math.abs(lost(30) - hit * 3) < 1e-6);
  assert.ok(Math.abs(lost(60) - hit * 3) < 1e-6);
  assert.ok(Math.abs(lost(144) - hit * 3) < 1e-6);
});

test("Big Bonk from Gravity Charge uses the weapon hit, not one frame", () => {
  const save = defaultSave();
  const splash = (fps: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.items.bigbonk = 1;
    g.weapons = [{ id: "hole", level: 1, dmg: 4.5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 20, dur: 7, kb: 0, cd: 99, diceCrit: 0, bloodHp: 0 }];
    g.zones.push({ x: g.px, z: g.pz, r: 4, life: 7, dmg: 4.5, kind: "hole", weapon: "hole", proc: 0.7 });
    dummy(g, g.px, g.pz, { hp: 1e9, speed: 0 });
    const near = dummy(g, g.px + 5, g.pz, { hp: 1e9, speed: 0 });
    const rand = Math.random;
    Math.random = () => 0.012;
    const hp0 = near.hp;
    try {
      step(g, idle, 1 / fps, save);
    } finally {
      Math.random = rand;
    }
    return hp0 - near.hp;
  };
  const a = splash(30);
  const b = splash(144);
  assert.equal(a, 90);
  assert.equal(b, 90);
});

test("the 55th quest unlocks the second tome slot immediately", () => {
  const save = defaultSave();
  for (const q of QUESTS) {
    if (q.id === "q-shop-t2" || q.id === "q-shop-toggler") continue;
    if (save.quests.length >= 54) break;
    completeQuest(save, q.id);
  }
  completeQuest(save, "q-shop-toggler");
  assert.ok(save.quests.includes("q-shop-t2"));
  assert.ok(save.unlocks.includes("shop:tslots2"));
});

test("completing the 100th quest unlocks Pike immediately", () => {
  const save = defaultSave();
  const skip = new Set(["q-gambler", "q-shop-toggler"]);
  for (const q of QUESTS) {
    if (skip.has(q.id)) continue;
    if (save.quests.length >= 99) break;
    completeQuest(save, q.id);
  }
  completeQuest(save, "q-shop-toggler");
  assert.equal(save.quests.length, 101);
  assert.ok(save.quests.includes("q-gambler"));
  assert.ok(save.unlocks.includes("ready:gambler"));
});

test("ending a run that reaches 100 quests unlocks Pike", () => {
  const save = defaultSave();
  const skip = new Set(["q-gambler", "q-doll", "q-key", "q-sneakers", "q-anvil", "q-shop-refresh", "q-shop-w1", "q-shop-skip", "q-shop-t1", "q-shop-banish", "q-shop-w2", "q-shop-t2"]);
  for (const q of QUESTS) {
    if (skip.has(q.id)) continue;
    if (save.quests.length >= 98) break;
    completeQuest(save, q.id);
  }
  save.deaths = 10;
  save.challenges = 3;
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.chestsBought = 25;
  g.potsBroken = 150;
  endRun(g, save);
  assert.ok(save.quests.length >= 100);
  assert.ok(save.quests.includes("q-gambler"));
  assert.ok(save.unlocks.includes("ready:gambler"));
});

test("Snek burst fires once per full 100 percent", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  g.items.snek = 40;
  g.weapons = [{ id: "sword", level: 1, dmg: 1, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px + 1.1, g.pz, { hp: 1e9, speed: 0 });
  const rand = Math.random;
  Math.random = () => 0.99;
  const hp0 = e.hp;
  try {
    step(g, idle, 1 / 60, save);
  } finally {
    Math.random = rand;
  }
  const burst = (0.5 + 0.4 * 40) * 1;
  assert.ok(Math.abs(hp0 - e.hp - 1 - burst * 2) < 1e-6);
});

test("Dragonfire refresh does not stop burn ticks", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  g.items.dragonfire = 20;
  g.weapons = [{ id: "katana", level: 1, dmg: 1, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px + 1.2, g.pz, { hp: 1e9, speed: 0 });
  const rand = Math.random;
  Math.random = () => 0;
  const burnDmg = (8 + g.level) * 0.85;
  let hits = 0;
  try {
    for (let i = 0; i < 60 * 10; i++) {
      e.x = g.px + 1.2;
      e.z = g.pz;
      const hp = e.hp;
      step(g, idle, 1 / 60, save);
      if (g.overlay.kind !== "none") closeOverlay(g, save);
      if (hp - e.hp >= burnDmg - 0.05) hits++;
    }
  } finally {
    Math.random = rand;
  }
  assert.ok(hits >= 9);
});

test("Burn Ring keeps its attack rate at 30 and 144 fps", () => {
  const rate = (fps: number) => {
    const save = defaultSave();
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.attackSpeed.mul = 4;
    g.weapons = [{ id: "aura", level: 1, dmg: 5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
    const fired0 = g.projectilesFired;
    for (let i = 0; i < Math.round(10 * fps); i++) step(g, idle, 1 / fps, save);
    return (g.projectilesFired - fired0) / 10;
  };
  assert.ok(Math.abs(rate(30) - 13.333) < 0.4);
  assert.ok(Math.abs(rate(144) - 13.333) < 0.4);
});

test("Fog portal keeps the final boss out of contact range", () => {
  const save = defaultSave();
  save.unlocks.push("map:fog");
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 3 });
  g.phase = "swarm";
  g.inVault = true;
  g.vaultOpened = true;
  g.px = 0;
  g.pz = 11.8;
  g.yaw = 0;
  g.interact = [{ kind: "portal", x: 0, z: 12 }];
  g.enemies = [];
  tryUse(g, save);
  const boss = g.enemies.find((e) => e.kind === "final");
  assert.ok(boss);
  assert.ok(Math.hypot(boss!.x - g.px, boss!.z - g.pz) >= 4);
});

test("one Flare Staff fireball rolls on-hit once against one enemy", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.kevin = 1;
  g.weapons = [{ id: "fireball", level: 1, dmg: 10, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px + 3, g.pz, { hp: 1e6, speed: 0, hitCd: 99 });
  const rand = Math.random;
  Math.random = () => 0;
  try {
    for (let i = 0; i < 90 && g.projectilesFired < 1; i++) {
      e.x = g.px + 3;
      e.z = g.pz;
      step(g, idle, 1 / 60, save);
      if (g.overlay.kind !== "none") closeOverlay(g, save);
    }
    for (let i = 0; i < 30; i++) {
      e.x = g.px + 3;
      e.z = g.pz;
      g.weapons[0]!.cd = 99;
      step(g, idle, 1 / 60, save);
      if (g.overlay.kind !== "none") closeOverlay(g, save);
    }
  } finally {
    Math.random = rand;
  }
  assert.equal(g.projectilesFired, 1);
  assert.equal(save.counters.kevinPunch ?? 0, 1);
});

test("a capped tome cannot be raised past its cap", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.weapons = [
    { id: "sword", level: 40, dmg: 11, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 1, cd: 99, diceCrit: 0, bloodHp: 0 },
    { id: "aura", level: 40, dmg: 6, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 99, diceCrit: 0, bloodHp: 0 },
  ];
  g.tomes = [
    { id: "health", level: 99 },
    { id: "damage", level: 99 },
  ];
  g.pickups.push({ x: g.px, z: g.pz, kind: "xp", value: xpToNext(g.level) + 1 });
  step(g, idle, 1 / 60, save);
  assert.equal(g.overlay.kind, "none");
  assert.equal(g.tomes.find((t) => t.id === "health")?.level, 99);
});

test("one Claymore Mine explodes once when two enemies stand on it", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  const a = dummy(g, 0, 0, { hp: 100, speed: 0 });
  const b = dummy(g, 0.2, 0, { hp: 100, speed: 0 });
  g.px = 20;
  g.pz = 20;
  g.zones.push({ x: 0, z: 0, r: 1, life: 2, dmg: 10, kind: "mine", weapon: "mine", proc: 0.8 });
  step(g, idle, 1 / 60, save);
  assert.equal(a.hp, 90);
  assert.equal(b.hp, 90);
});

test("overlapping enemies take one Flare Staff hit and one splash", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  g.items.snek = 1;
  g.weapons = [{ id: "fireball", level: 1, dmg: 10, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const a = dummy(g, g.px + 3, g.pz, { hp: 1e6, speed: 0 });
  const b = dummy(g, g.px + 3, g.pz, { hp: 1e6, speed: 0 });
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    for (let i = 0; i < 40 && g.projectilesFired < 1; i++) {
      a.x = b.x = g.px + 3;
      a.z = b.z = g.pz;
      step(g, idle, 1 / 60, save);
      if (g.overlay.kind !== "none") closeOverlay(g, save);
    }
    for (let i = 0; i < 20; i++) {
      g.weapons[0]!.cd = 99;
      a.x = b.x = g.px + 3;
      step(g, idle, 1 / 60, save);
    }
  } finally {
    Math.random = rand;
  }
  const lost = [1e6 - a.hp, 1e6 - b.hp].sort((x, y) => x - y);
  assert.deepEqual(lost, [6, 10]);
  assert.equal(a.poison, 4);
  assert.equal(b.poison, 4);
});

test("an allied ghost does not eat a Flare Staff fireball", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  g.weapons = [{ id: "fireball", level: 1, dmg: 10, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const ally = dummy(g, g.px + 2, g.pz, { hp: 100, speed: 0 });
  ally.ally = true;
  ally.life = 30;
  const foe = dummy(g, g.px + 4, g.pz, { hp: 100, speed: 0 });
  for (let i = 0; i < 40 && g.projectilesFired < 1; i++) {
    ally.x = g.px + 2;
    foe.x = g.px + 4;
    step(g, idle, 1 / 60, save);
  }
  for (let i = 0; i < 20; i++) {
    g.weapons[0]!.cd = 99;
    step(g, idle, 1 / 60, save);
  }
  assert.equal(foe.hp, 90);
  assert.equal(ally.hp, 100);
});

test("a failed Mold Ration roll does not refresh poison", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  g.items.cheese = 1;
  g.weapons = [{ id: "sword", level: 1, dmg: 1, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px + 1.1, g.pz, { hp: 1e6, speed: 0 });
  e.poison = 5;
  e.poisonTicks = 2;
  const rand = Math.random;
  Math.random = () => 0.999;
  try {
    step(g, idle, 1 / 60, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(e.poison, 5);
  assert.ok(e.poisonTicks <= 2);
});

test("Dragon Breath duration is not capped at 99 seconds", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.duration.mul = 15;
  g.weapons = [{ id: "cone", level: 1, dmg: 16, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 10, kb: 0.5, cd: 0, diceCrit: 0, bloodHp: 0 }];
  step(g, idle, 1 / 60, save);
  assert.ok((g.zones[0]?.life ?? 0) > 140);
});

test("Service Revolver starts with no bounce", () => {
  assert.equal(WEAPON_BY_ID.revolver.bounce, 0);
});

test("Burn Grid lava hurts the player away from the map center", () => {
  const save = defaultSave();
  save.unlocks.push("map:dune");
  const g = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 3, challenge: "dune-t1-burn" });
  muteSpawn(g);
  g.stats.evasion.mul = 0;
  g.stats.armor.mul = 0;
  g.stats.regen.mul = 0;
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  g.stageT = 5.05;
  g.px = 40;
  g.pz = 40;
  const hp = g.hp;
  for (let i = 0; i < 60; i++) step(g, idle, 1 / 60, save);
  assert.ok(hp - g.hp > 15);
});

test("Burn Grid does not kill Rook in the first three seconds", () => {
  const save = defaultSave();
  save.unlocks.push("map:dune");
  const g = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 3, challenge: "dune-t1-burn" });
  g.stats.enemyAmount.mul = 0;
  g.weapons.forEach((w) => {
    w.cd = 99;
  });
  for (let i = 0; i < 180; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.over, false);
  assert.ok(g.hp > 0);
});

test("Dragon Breath radius is not capped at 99", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.size.mul = 200;
  g.weapons = [{ id: "cone", level: 1, dmg: 16, size: 1, proj: 0, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1.5, kb: 0.5, cd: 0, diceCrit: 0, bloodHp: 0 }];
  step(g, idle, 1 / 60, save);
  assert.ok((g.zones[0]?.r ?? 0) > 1000);
});

test("a trail contact backlog does not proc every frame on return", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.flat = 1;
  g.stats.crit.mul = 1;
  g.weapons = [{ id: "trail", level: 1, dmg: 5, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 8, kb: 0, cd: 99, diceCrit: 0, bloodHp: 0 }];
  const e = dummy(g, g.px, g.pz, { hp: 1e9, speed: 0 });
  g.zones.push({ x: g.px, z: g.pz, r: 3, life: 20, dmg: 5, kind: "fire", weapon: "trail", proc: 0.8 });
  step(g, idle, 1 / 60, save);
  e.x = g.px + 20;
  for (let i = 0; i < 300; i++) step(g, idle, 1 / 60, save);
  const before = save.counters.crits ?? 0;
  e.x = g.px;
  for (let i = 0; i < 12; i++) {
    e.x = g.px;
    step(g, idle, 1 / 60, save);
  }
  assert.ok((save.counters.crits ?? 0) - before <= 2);
  const first = save.counters.crits ?? 0;
  e.x = g.px + 20;
  for (let i = 0; i < 300; i++) step(g, idle, 1 / 60, save);
  e.x = g.px;
  step(g, idle, 1 / 60, save);
  step(g, idle, 1 / 60, save);
  assert.equal((save.counters.crits ?? 0) - first, 1);
});

test("Call Ghosts summons six ghosts once per interactable use", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.ghost = 1;
  g.interact = [{ kind: "egg", x: g.px, z: g.pz, used: false }];
  step(g, idle, 1 / 60, save);
  assert.equal(g.enemies.filter((e) => e.ally && e.hp > 0).length, 6);
  for (let i = 0; i < 60; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.enemies.filter((e) => e.ally && e.hp > 0).length, 6);
  g.interact = [{ kind: "secret", id: "disc", x: g.px, z: g.pz, used: true }];
  for (let i = 0; i < 60; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.enemies.filter((e) => e.ally && e.hp > 0).length, 6);
});

test("Riot Plate recharge spacing stays near 1.5 seconds at 30 and 60 fps", () => {
  const gap = (fps: number) => {
    const save = defaultSave();
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.weapons = [{ id: "aegis", level: 1, dmg: 10, size: 1, proj: 2, bounce: 1, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 99, diceCrit: 0, bloodHp: 0 }];
    g.aegisLeft = 0;
    g.aegisWait = 0;
    const times: number[] = [];
    for (let i = 0; i < 8 * fps; i++) {
      step(g, idle, 1 / fps, save);
      if (g.aegisLeft > 0) {
        times.push((i + 1) / fps);
        g.aegisLeft = 0;
      }
    }
    return times[2]! - times[1]!;
  };
  assert.ok(Math.abs(gap(30) - 1.5) < 0.04);
  assert.ok(Math.abs(gap(60) - 1.5) < 0.04);
});

test("a Size 2 Claymore Mine damages an enemy that sets it off", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  g.px = 20;
  g.pz = 20;
  const e = dummy(g, 3.5, 0, { hp: 100, speed: 0 });
  g.zones.push({ x: 0, z: 0, r: 3.2, life: 2, dmg: 10, kind: "mine", weapon: "mine", proc: 0.8 });
  step(g, idle, 1 / 60, save);
  assert.equal(e.hp, 90);
});

test("an allied ghost does not spend a Marksman Rifle pierce", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  g.yaw = 0;
  g.weapons = [{ id: "sniper", level: 1, dmg: 22, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 1, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const ally = dummy(g, g.px, g.pz + 2, { hp: 100, speed: 0 });
  ally.ally = true;
  ally.life = 30;
  const foes = [];
  for (let i = 0; i < 12; i++) foes.push(dummy(g, g.px, g.pz + 4 + i, { hp: 100, speed: 0 }));
  step(g, idle, 1 / 60, save);
  assert.equal(foes.filter((e) => e.hp < 100).length, 12);
});

test("allied ghost damage does not scale with frame rate", () => {
  const lost = (fps: number) => {
    const save = defaultSave();
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.crit.mul = 0;
    g.weapons.forEach((w) => {
      w.cd = 99;
    });
    const ally = dummy(g, g.px + 1, g.pz, { hp: 100, speed: 0 });
    ally.ally = true;
    ally.life = 30;
    ally.dmg = 10;
    ally.hitCd = 0;
    const foe = dummy(g, g.px + 1, g.pz, { hp: 1e9, speed: 0 });
    const hp = foe.hp;
    for (let i = 0; i < 10 * fps; i++) {
      ally.x = foe.x = g.px + 1;
      step(g, idle, 1 / fps, save);
    }
    return hp - foe.hp;
  };
  const a = lost(30);
  const b = lost(60);
  assert.ok(a >= 190);
  assert.equal(a, b);
});

test("Fog portal keeps the final boss in front of the player", () => {
  const save = defaultSave();
  save.unlocks.push("map:fog");
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 3 });
  g.phase = "swarm";
  g.inVault = true;
  g.vaultOpened = true;
  g.px = 3;
  g.pz = 11.8;
  g.yaw = 0;
  g.interact = [{ kind: "portal", x: 3, z: 12 }];
  g.enemies = [];
  tryUse(g, save);
  const boss = g.enemies.find((e) => e.kind === "final");
  assert.ok(boss);
  assert.ok(Math.hypot(boss!.x - g.px, boss!.z - g.pz) >= 4);
  const facing = ((boss!.x - g.px) * Math.sin(g.yaw) + (boss!.z - g.pz) * Math.cos(g.yaw)) / Math.hypot(boss!.x - g.px, boss!.z - g.pz);
  assert.ok(facing > 0.4);
});

test("two Common Burn Ring size upgrades add instead of compounding", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.weapons = [{ id: "aura", level: 1, dmg: 6, size: 1, proj: 0, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0, kb: 0.5, cd: 99, diceCrit: 0, bloodHp: 0 }];
  g.overlay = { kind: "level", offers: [{ kind: "weapon", id: "aura", rarity: "common" }] };
  const rand = Math.random;
  Math.random = () => 0;
  try {
    pickOffer(g, 0, save);
    g.overlay = { kind: "level", offers: [{ kind: "weapon", id: "aura", rarity: "common" }] };
    pickOffer(g, 0, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(Number(g.weapons[0]!.size.toFixed(4)), 1.28);
});

test("an allied ghost does not bank hits while flying to its prey", () => {
  const hits = (fps: number) => {
    const save = defaultSave();
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.crit.mul = 0;
    const ally = dummy(g, g.px + 25, g.pz, { hp: 100, speed: 7 });
    ally.ally = true;
    ally.flying = true;
    ally.life = 30;
    ally.dmg = 10;
    ally.hitCd = 0;
    const foe = dummy(g, g.px, g.pz, { hp: 1e9, speed: 0 });
    const times: number[] = [];
    for (let i = 0; i < 8 * fps; i++) {
      const before = foe.hp;
      step(g, idle, 1 / fps, save);
      if (foe.hp < before) times.push((i + 1) / fps);
    }
    return times;
  };
  for (const fps of [30, 60]) {
    const times = hits(fps);
    assert.ok(times.length >= 8);
    const first = times[0]!;
    assert.equal(times.filter((t) => t < first + 0.45).length, 1);
    for (let i = 1; i < times.length; i++) assert.ok(Math.abs(times[i]! - times[i - 1]! - 0.5) < 0.04);
  }
});

test("Ilya Size passive stops at 4x and keeps later Size bonuses", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "frost", save, clock: 1, seed: 3 });
  muteSpawn(g);
  for (let i = 0; i < 500; i++) {
    g.pickups.push({ kind: "xp", x: g.px, z: g.pz, value: 1e6 });
    step(g, idle, 1 / 60, save);
    while (g.overlay.kind === "level") pickOffer(g, 0, save);
  }
  assert.ok(g.frostPassive <= 3 + 1e-9);
  g.stats.size.pct += 0.6;
  const boosted = (1 + g.stats.size.pct) * g.stats.size.mul;
  g.pickups.push({ kind: "xp", x: g.px, z: g.pz, value: 1e6 });
  step(g, idle, 1 / 60, save);
  while (g.overlay.kind === "level") pickOffer(g, 0, save);
  assert.ok((1 + g.stats.size.pct) * g.stats.size.mul + 1e-6 >= boosted);
});

test("the Fog crypt floor keeps the player on y 0", () => {
  const save = defaultSave();
  save.unlocks.push("map:fog");
  const g = startRun({ map: "fog", tier: 1, charId: "scout", save, clock: 1, seed: 465449709 });
  muteSpawn(g);
  g.cryptKey = true;
  g.interact = [{ kind: "crypt", x: g.px, z: g.pz }];
  tryUse(g, save);
  for (let i = 0; i < 30; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.inVault, true);
  assert.ok(Math.abs(g.py - 0.05) < 0.02);
});

test("a full Charge Shrine pays out while the player stands in the zone", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.interact = [{ kind: "charge", x: g.px, z: g.pz, used: false, charge: 0 }];
  for (let i = 0; i < 12 * 60; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.interact[0]?.used, true);
  assert.equal(g.overlay.kind, "stats");
});

test("a Charge Shrine wait keeps a same-tick level-up offer", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.interact = [{ kind: "charge", x: g.px, z: g.pz, used: false, charge: 0.999 }];
  g.xp = xpToNext(g.level) - 0.01;
  g.pickups.push({ kind: "xp", x: g.px, z: g.pz, value: 1 });
  step(g, idle, 1 / 60, save);
  assert.equal(g.level, 2);
  assert.equal(g.overlay.kind, "level");
  assert.equal(g.interact[0]?.used, false);
  pickOffer(g, 0, save);
  step(g, idle, 1 / 60, save);
  assert.equal(g.interact[0]?.used, true);
  assert.equal(g.overlay.kind, "stats");
});

test("two Charge Shrines that fill together pay one panel at a time", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.interact = [
    { kind: "charge", x: g.px, z: g.pz, used: false, charge: 0.999 },
    { kind: "charge", x: g.px + 1, z: g.pz, used: false, charge: 0.999 },
  ];
  step(g, idle, 1 / 60, save);
  assert.equal(g.interact.filter((it) => it.kind === "charge" && it.used).length, 1);
  assert.equal(g.overlay.kind, "stats");
  pickStat(g, 0);
  step(g, idle, 1 / 60, save);
  assert.equal(g.interact.filter((it) => it.kind === "charge" && it.used).length, 2);
  assert.equal(g.overlay.kind, "stats");
});

test("Charge Beacon heals beside a charged shrine out to 8 plus 2n", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.beacon = 1;
  g.hp = 40;
  g.interact = [{ kind: "charge", x: g.px + 9.5, z: g.pz, used: true, charge: 1 }];
  const hp0 = g.hp;
  for (let i = 0; i < 60; i++) step(g, idle, 1 / 60, save);
  assert.ok(g.hp - hp0 > 4);
  g.hp = 40;
  g.px = (g.interact[0]?.x ?? 0) + 11;
  const hp1 = g.hp;
  for (let i = 0; i < 60; i++) step(g, idle, 1 / 60, save);
  assert.ok(g.hp - hp1 < 1);
});

test("Officer Saber upgrades projectile speed instead of knockback", () => {
  assert.deepEqual(WEAPON_BY_ID.hero.lines, [
    { stat: "dmg", add: 2 },
    { stat: "size", pct: 0.15 },
    { stat: "proj", add: 1 },
    { stat: "spd", add: 4 },
  ]);
});

test("final-swarm ghosts, swarm-event enemies, and eligible minibosses can spawn as elites", () => {
  const save = defaultSave();
  const spawn = (setup: (g: GameState) => void) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 7 });
    g.enemies = [];
    g.interact = [];
    g.stats.eliteSpawns.mul = 1000;
    setup(g);
    for (let i = 0; i < 40; i++) step(g, idle, 1 / 30, save);
    return g.enemies.filter((e) => e.hp > 0 && !e.ally);
  };
  const swarm = spawn((g) => {
    g.phase = "swarm";
    g.swarmT = 10;
    g.spawnBudget = 8;
  });
  assert.ok(swarm.length > 0);
  assert.ok(swarm.every((e) => e.elite));
  const event = spawn((g) => {
    g.stageT = 250;
    g.swarmEventUntil = 280;
    g.swarmEventEnemy = "shambler";
    g.spawnBudget = 20;
  });
  assert.ok(event.length > 0);
  assert.ok(event.every((e) => e.elite));
  const mini = spawn((g) => {
    g.stageT = 180;
    g.minibossDeck = ["brute"];
    g.spawnBudget = 0;
    g.stats.enemyAmount.mul = 0;
  });
  const brute = mini.find((e) => e.miniboss);
  assert.ok(brute);
  assert.equal(brute.elite, true);
});

test("Ghostham never rolls elite", () => {
  const save = defaultSave();
  const g = startRun({ map: "fog", tier: 3, charId: "scout", save, clock: 1, seed: 7 });
  g.enemies = [];
  g.interact = [];
  g.stats.eliteSpawns.mul = 1000;
  g.stats.enemyAmount.mul = 0;
  g.stageT = 180;
  g.minibossDeck = ["ghostham"];
  g.spawnBudget = 0;
  step(g, idle, 1 / 30, save);
  const ham = g.enemies.find((e) => e.kind === "ghostham");
  assert.ok(ham);
  assert.equal(ham.elite, false);
});

test("Powerup boost scales Haste, Rage, and Stonks strength", () => {
  const save = defaultSave();
  const moved = (boost: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.powerupBoost.mul = boost;
    g.pickups.push({ x: g.px, z: g.pz, kind: "power", value: 1, power: "haste" });
    step(g, idle, 1 / 30, save);
    const x0 = g.px;
    for (let i = 0; i < 30; i++) step(g, { mx: 1, mz: 0, jump: false, slam: false, flex: false }, 1 / 30, save);
    return g.px - x0;
  };
  const hasteRatio = moved(4) / moved(1);
  assert.ok(Math.abs(hasteRatio - 4) < 0.05);

  const hit = (boost: number, rage: boolean) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.powerupBoost.mul = boost;
    g.stats.crit.mul = 0;
    g.weapons = [{ id: "scythe", level: 1, dmg: 11, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
    if (rage) {
      g.pickups.push({ x: g.px, z: g.pz, kind: "power", value: 1, power: "rage" });
      step(g, idle, 1 / 30, save);
      g.weapons[0].cd = 0;
    }
    const foe = dummy(g, g.px + 1, g.pz, { hp: 5000, speed: 0 });
    const rand = Math.random;
    Math.random = () => 0.99;
    try {
      step(g, idle, 1 / 30, save);
    } finally {
      Math.random = rand;
    }
    return 5000 - foe.hp;
  };
  const plain = hit(1, false);
  assert.ok(plain > 0);
  assert.ok(Math.abs(hit(1, true) / plain - 1.5) < 0.05);
  assert.ok(Math.abs(hit(4, true) / plain - 6) < 0.05);

  const gold = (boost: number) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.stats.powerupBoost.mul = boost;
    g.pickups.push({ x: g.px, z: g.pz, kind: "power", value: 1, power: "stonks" });
    step(g, idle, 1 / 30, save);
    g.weapons = [{ id: "scythe", level: 1, dmg: 40, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
    dummy(g, g.px + 1, g.pz, { hp: 1, speed: 0 });
    const gold0 = g.gold;
    const rand = Math.random;
    Math.random = () => 0.99;
    try {
      step(g, idle, 1 / 30, save);
    } finally {
      Math.random = rand;
    }
    return g.gold - gold0;
  };
  assert.equal(gold(1), 2);
  assert.equal(gold(4), 8);
});

test("minibosses take boss execute, Sweep Lamp, Hex Doll, and Command Breaker rules", () => {
  const save = defaultSave();
  const spawnMini = () => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 7 });
    g.enemies = [];
    g.interact = [];
    g.stats.enemyAmount.mul = 0;
    g.stageT = 180;
    g.minibossDeck = ["golem"];
    g.spawnBudget = 0;
    step(g, idle, 1 / 30, save);
    const e = g.enemies.find((row) => row.miniboss)!;
    e.x = g.px + 1;
    e.z = g.pz;
    e.speed = 0;
    return { g, e };
  };

  {
    const { g, e } = spawnMini();
    const hp = e.hp;
    g.weapons = [{ id: "execute", level: 1, dmg: 0, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
    const rand = Math.random;
    Math.random = () => 0;
    try {
      step(g, idle, 1 / 30, save);
    } finally {
      Math.random = rand;
    }
    assert.ok(e.hp > 0);
    assert.ok(Math.abs(hp - e.hp - e.maxHp * 0.02) < 0.05);
  }

  {
    const { g, e } = spawnMini();
    g.items.boblight = 1;
    g.items.boblightTick = 0;
    e.x = g.px;
    e.z = g.pz;
    step(g, idle, 1 / 30, save);
    assert.ok(e.hp > 0);
  }

  {
    const { g, e } = spawnMini();
    e.cursed = 2;
    e.x = g.px + 20;
    const hp = e.hp;
    for (let i = 0; i < 30; i++) step(g, idle, 1 / 30, save);
    assert.ok(Math.abs(hp - e.hp - 0.7 * (8 + g.level)) < 0.2);
  }

  {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    muteSpawn(g);
    g.items.buster = 1;
    g.stats.crit.mul = 0;
    g.weapons = [{ id: "scythe", level: 1, dmg: 10, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
    const foe = dummy(g, g.px + 1, g.pz, { hp: 5000, speed: 0 });
    foe.miniboss = true;
    const rand = Math.random;
    Math.random = () => 0.99;
    try {
      step(g, idle, 1 / 30, save);
    } finally {
      Math.random = rand;
    }
    assert.ok(Math.abs(5000 - foe.hp - 11.5) < 0.05);
  }

  {
    const saveDagger = defaultSave();
    const hit = (miniboss: boolean) => {
      const g = startRun({ map: "yard", tier: 1, charId: "scout", save: saveDagger, clock: 1, seed: 3 });
      muteSpawn(g);
      g.stats.crit.mul = 0;
      g.items.daggeritem = 1;
      g.daggerCd = 0;
      g.weapons = [{ id: "scythe", level: 1, dmg: 10, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
      const foe = dummy(g, g.px + 1, g.pz, { hp: 500, speed: 0 });
      if (miniboss) foe.miniboss = true;
      const rand = Math.random;
      Math.random = () => 0;
      try {
        step(g, idle, 1 / 30, saveDagger);
      } finally {
        Math.random = rand;
      }
      return foe.hp;
    };
    assert.equal(hit(false), 0);
    assert.ok(hit(true) > 0);
  }
});

test("a failed execute on a Purple Ghost deals 2 percent of max HP under Rage", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.stats.crit.mul = 0;
  g.powerT.rage = 15;
  g.weapons = [{ id: "execute", level: 1, dmg: 0, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const foe = dummy(g, g.px + 1, g.pz, { kind: "purple", hp: 1000, speed: 0, executable: false });
  const rand = Math.random;
  Math.random = () => 0;
  try {
    step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.ok(Math.abs(1000 - foe.hp - 20) < 0.05);
});

test("nearby chests each require a separate press", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 4 });
  g.enemies = [];
  g.gold = 1000;
  g.interact = [
    { kind: "chest", x: g.px, z: g.pz, free: false },
    { kind: "chest", x: g.px + 0.2, z: g.pz, free: false },
  ];
  step(g, idle, 1 / 30, save);
  assert.equal(g.chestsOpened, 0);
  assert.equal(g.gold, 1000);
  tryUseManual(g, save);
  assert.equal(g.chestsOpened, 1);
  assert.equal(g.overlay.kind, "chest");
  assert.equal(g.interact.filter((it) => it.kind === "chest").length, 1);
  const gold = g.gold;
  closeOverlay(g, save);
  step(g, idle, 1 / 30, save);
  assert.equal(g.chestsOpened, 1);
  assert.equal(g.gold, gold);
  tryUseManual(g, save);
  assert.equal(g.chestsOpened, 2);
  assert.ok(g.gold < gold);
});

test("Sweep Lamp and Dexecutioner leave allied ghosts alive", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.boblight = 1;
  g.items.boblightTick = 0;
  const ally = dummy(g, g.px + 1, g.pz, { hp: 20, speed: 0 });
  ally.ally = true;
  ally.kind = "ally";
  ally.life = 30;
  const kills = g.kills;
  step(g, idle, 1 / 30, save);
  assert.equal(ally.hp, 20);
  assert.equal(g.kills, kills);

  g.items.boblight = 0;
  g.weapons = [{ id: "execute", level: 1, dmg: 9, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.5, kb: 0, cd: 0, diceCrit: 0, bloodHp: 0 }];
  const foe = dummy(g, g.px + 1.5, g.pz, { hp: 1e9, speed: 0, executable: false });
  const rand = Math.random;
  Math.random = () => 0;
  try {
    step(g, idle, 1 / 30, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(ally.hp, 20);
  assert.ok(foe.hp < 1e9);
});

test("a chest panel and a level-up panel wait for each other", () => {
  const save = defaultSave();
  const afterChest = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 4 });
  afterChest.enemies = [];
  afterChest.gold = 1000;
  afterChest.xp = 6;
  afterChest.level = 1;
  afterChest.interact = [
    { kind: "chest", x: afterChest.px, z: afterChest.pz, free: false },
    { kind: "pot", x: afterChest.px, z: afterChest.pz, big: false, silver: false, pumpkin: false, vault: false },
  ];
  const rand = Math.random;
  Math.random = () => 0.5;
  try {
    tryUseManual(afterChest, save);
  } finally {
    Math.random = rand;
  }
  assert.equal(afterChest.overlay.kind, "chest");
  assert.equal(afterChest.gold, 970);
  closeOverlay(afterChest, save);
  assert.ok(Object.keys(afterChest.items).length > 0);
  step(afterChest, idle, 1 / 30, save);
  assert.equal(afterChest.overlay.kind, "level");

  const afterLevel = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 4 });
  afterLevel.enemies = [];
  afterLevel.gold = 1000;
  afterLevel.xp = 6;
  afterLevel.level = 1;
  afterLevel.pickups = [{ x: afterLevel.px, z: afterLevel.pz, kind: "xp", value: 1 }];
  afterLevel.interact = [{ kind: "chest", x: afterLevel.px, z: afterLevel.pz, free: false }];
  step(afterLevel, idle, 1 / 30, save);
  tryUseManual(afterLevel, save);
  assert.equal(afterLevel.overlay.kind, "level");
  assert.equal(afterLevel.chestsOpened, 0);
  assert.equal(afterLevel.gold, 1000);
});

test("walking over a pot beside a chest breaks only the pot", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 4 });
  g.enemies = [];
  g.gold = 1000;
  g.interact = [
    { kind: "chest", x: g.px, z: g.pz, free: false },
    { kind: "pot", x: g.px, z: g.pz, big: false, silver: false, pumpkin: false, vault: false },
  ];
  step(g, idle, 1 / 30, save);
  assert.equal(g.chestsOpened, 0);
  assert.equal(g.interact.filter((it) => it.kind === "pot").length, 0);
});

test("Sprint Socks, Time Band, and Panic Cloak add to the flat bracket", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "warden", save, clock: 1, seed: 1 });
  const baseMove = finalStat("moveSpeed", g.stats.moveSpeed);
  const baseXp = finalStat("xpGain", g.stats.xpGain);
  g.overlay = { kind: "chest", item: "socks", rarity: "common" };
  closeOverlay(g, save);
  g.overlay = { kind: "chest", item: "bracelet", rarity: "common" };
  closeOverlay(g, save);
  g.overlay = { kind: "chest", item: "cloak", rarity: "common" };
  closeOverlay(g, save);
  assert.equal(g.stats.moveSpeed.flat, 0.18);
  assert.equal(g.stats.moveSpeed.pct, 0);
  assert.equal(g.stats.xpGain.flat, 0.08);
  assert.equal(g.stats.xpGain.pct, 0);
  g.overlay = { kind: "level", offers: [{ kind: "newTome", id: "agility", rarity: "common" }] };
  pickOffer(g, 0, save);
  g.overlay = { kind: "level", offers: [{ kind: "newTome", id: "xp", rarity: "common" }] };
  pickOffer(g, 0, save);
  const move = finalStat("moveSpeed", g.stats.moveSpeed);
  const xp = finalStat("xpGain", g.stats.xpGain);
  assert.ok(Math.abs(move - (baseMove + 0.2) * 1.15) < 1e-6);
  assert.ok(Math.abs(xp - (baseXp + 0.08) * 1.07) < 1e-6);
});

test("Hemorrhage Bolt mid-run proc rate matches 5.88 shots a second", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.stats.enemyAmount.mul = 0;
  g.interact = [];
  g.enemies = [];
  g.stats.attackSpeed.mul = 2;
  g.stats.quantity.flat = 4;
  g.weapons = [{ id: "blood", level: 1, dmg: 9, size: 1, proj: 1, bounce: 0, crit: 0, critDmg: 0, spd: 1, dur: 0.75, kb: 1, cd: 0, diceCrit: 0, bloodHp: 0 }];
  g.projectilesFired = 0;
  for (let i = 0; i < 3600; i++) {
    g.overlay = { kind: "none" };
    step(g, idle, 1 / 60, save);
  }
  assert.ok(Math.abs((g.projectilesFired - 5) / 60 - 5.88) < 0.05);
});

test("enemies that spawn on the same spot push apart", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.stats.enemyAmount.mul = 0;
  g.interact = [];
  g.enemies = [];
  dummy(g, 8, 8);
  dummy(g, 8, 8);
  dummy(g, 8.05, 8.02);
  step(g, idle, 1 / 60, save);
  const gaps = [];
  for (let i = 0; i < g.enemies.length; i++) {
    for (let j = i + 1; j < g.enemies.length; j++) {
      gaps.push(Math.hypot(g.enemies[i].x - g.enemies[j].x, g.enemies[i].z - g.enemies[j].z));
    }
  }
  assert.equal(g.enemies.length, 3);
  assert.ok(gaps.every((gap) => gap >= 1));
});

test("Soul Harvester hits a living enemy after a kill", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  g.items.souls = 1;
  const prey = dummy(g, g.px + 1.2, g.pz, { hp: 4, speed: 0 });
  const other = dummy(g, g.px + 6, g.pz, { hp: 200, speed: 0 });
  g.weapons[0].cd = 0;
  for (let i = 0; i < 90; i++) step(g, idle, 1 / 60, save);
  assert.ok(prey.hp <= 0 || g.kills >= 1);
  assert.ok(other.hp < 200);
});

test("an allied ghost can still close on a boss", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  muteSpawn(g);
  const boss = dummy(g, 6, 0, { hp: 5000, speed: 0, boss: true, r: 2.2 });
  const ally = dummy(g, 4.2, 0, { hp: 20, speed: 7, hitCd: 0 });
  ally.ally = true;
  ally.flying = true;
  ally.life = 10;
  const hp = boss.hp;
  for (let i = 0; i < 40; i++) step(g, idle, 1 / 60, save);
  assert.ok(boss.hp < hp);
});

function takeChest(g: GameState, save: ReturnType<typeof defaultSave>, id: string, rarity: "common" | "rare" | "epic" | "legendary"): void {
  g.overlay = { kind: "chest", item: id, rarity };
  closeOverlay(g, save);
}

test("Dead Ring grants with no stats and still counts as an item pickup", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 2 });
  muteSpawn(g);
  const stats = JSON.stringify(g.stats);
  takeChest(g, save, "ring", "legendary");
  assert.equal(g.items.ring, 1);
  assert.equal(JSON.stringify(g.stats), stats);
  assert.equal(g.hp, 100);
  assert.equal(finalStat("maxHp", g.stats.maxHp), 100);
  assert.equal(finalStat("damage", g.stats.damage), 1);
  assert.equal(finalStat("goldGain", g.stats.goldGain), 1);
  assert.equal(g.usedItem, true);
  const boss = dummy(g, g.px + 1.2, g.pz, { hp: 1, speed: 0, boss: true, kind: "stageboss" });
  g.weapons[0].cd = 0;
  for (let i = 0; i < 90 && boss.hp > 0; i++) step(g, idle, 1 / 30, save);
  assert.ok(boss.hp <= 0);
  assert.equal(save.quests.includes("q-hero"), false);
});

test("a stage boss kill with no items still unlocks Officer Saber", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 2 });
  muteSpawn(g);
  const boss = dummy(g, g.px + 1.2, g.pz, { hp: 1, speed: 0, boss: true, kind: "stageboss" });
  g.weapons[0].cd = 0;
  for (let i = 0; i < 90 && boss.hp > 0; i++) step(g, idle, 1 / 30, save);
  assert.ok(boss.hp <= 0);
  assert.equal(save.quests.includes("q-hero"), true);
});

test("Bulk Ring and Bulk Ration raise current HP with max HP", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 2 });
  muteSpawn(g);
  takeChest(g, save, "beefy", "epic");
  assert.equal(finalStat("maxHp", g.stats.maxHp), 110);
  assert.equal(g.hp, 110);
  takeChest(g, save, "oats", "common");
  assert.equal(finalStat("maxHp", g.stats.maxHp), 135);
  assert.equal(g.hp, 135);
});

test("Combat Brew clamps HP after the max HP cut", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 2 });
  muteSpawn(g);
  takeChest(g, save, "beer", "rare");
  assert.ok(Math.abs(finalStat("maxHp", g.stats.maxHp) - 95) < 0.01);
  assert.ok(g.hp <= finalStat("maxHp", g.stats.maxHp) + 0.01);
});


test("pulse clears nearby bolts and stuns ordinary enemies without chaining its own kills", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 8 });
  muteSpawn(g);
  const close = dummy(g, 4, 0);
  const far = dummy(g, 12, 0);
  const boss = dummy(g, 3, 0, { boss: true });
  const ally = dummy(g, 1, 0);
  ally.ally = true;
  dummy(g, 2, 0, { hp: 1 });
  g.bolts = [1, 12].map(x => ({ x, z: 0, vx: 0, vz: 0, dmg: 2, life: 3 }));
  broadcast(g, save);
  assert.equal(g.signal, 0);
  assert.equal(g.kills, 1);
  assert.equal(close.stunT, 2);
  assert.equal(boss.stunT, 0);
  assert.equal(ally.hp, ally.maxHp);
  assert.equal(far.hp, far.maxHp);
  assert.deepEqual(g.bolts.map(b => b.x), [12]);
  const hp = close.hp;
  broadcast(g, save);
  assert.equal(close.hp, hp);
});

test("stage spawning stays live and pickup range still pulls gold", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 9 });
  g.stageT = 25;
  g.spawnBudget = 2;
  g.pickups.push({x: 4, z: 0, kind: "gold", value: 1});
  step(g, idle, .05, save);
  assert.ok(g.enemies.length > 0);
  assert.ok(g.pickups.length === 0 || g.pickups[0].x < 4);
  g.stageT = 60;
  step(g, idle, .05, save);
  assert.equal(waveState(g).number, 2);
  assert.equal(waveState(g).respite, false);
});

test("a relay refills pulse and waits for the upgrade choice", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 9 });
  muteSpawn(g);
  g.signal = 0;
  g.interact.push({kind:"charge", x: 0, z: 0, charge:.999, used:false});
  step(g, idle, .05, save);
  assert.equal(g.signal, 100);
  assert.equal(g.overlay.kind, "stats");
  broadcast(g, save);
  assert.equal(g.signal, 100);
});

test("a weapon choice applies the stats previewed before selection", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 9 });
  const weapon = g.weapons[0];
  const before = weapon.dmg;
  g.overlay = {kind: "level", offers: [{kind: "weapon", id: weapon.id, rarity: "common", lines: [{stat:"dmg", add:3}]}]};
  assert.equal(describeOffer(g.overlay.offers[0]), "+3 damage");
  pickOffer(g, 0, save);
  assert.equal(weapon.dmg, before + 3);
});

test("spawn target grows with stage progress and keeps listed enemy speed", () => {
  const save = defaultSave();
  const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:4});
  g.weapons = [];
  g.interact = [];
  const counts: number[] = [];
  for (const t of [0, 120, 300, 540]) {
    g.stageT = t;
    g.enemies = [];
    g.spawnBudget = 80;
    step(g, idle, 1/30, save);
    counts.push(g.enemies.length);
    assert.ok(g.enemies.length >= 3);
    assert.ok(g.enemies.filter(e => !e.elite && !e.miniboss).every(e => e.speed >= 4));
  }
  assert.ok(counts[3] >= counts[0]);
});

test("checkpoint panels stop the player and walkers detour around their ends", () => {
  const save = defaultSave();
  const g = startRun({authored:true,map:"yard",tier:1,charId:"scout",save,clock:1,seed:5});
  muteSpawn(g);
  g.px = 10.5;
  g.pz = 9;
  for (let i=0; i<60; i++) step(g, {...idle,mz:1}, 1/60, save);
  assert.ok(g.pz >= 11 && g.pz < 11.5);
  const foe = dummy(g,8,16,{speed:3});
  let rounded = false;
  for (let i=0; i<360; i++) {
    step(g, idle, 1/60, save);
    if (foe.z > 11.5 && foe.z < 12.5) {
      assert.ok(foe.x < 4.5 || foe.x > 15.5);
      rounded = true;
    }
  }
  assert.ok(rounded);
  assert.ok(foe.z < 11.5);
});

test("the station ramp is walkable in both directions and the trench is lower", () => {
  const save = defaultSave();
  const g = startRun({authored:true,map:"yard",tier:1,charId:"scout",save,clock:1,seed:6});
  muteSpawn(g);
  for (const direction of [1,-1]) {
    for (let i=0;i<200;i++) {
      step(g,{...idle,mz:direction},1/60,save);
      assert.ok(g.grounded);
      assert.ok(Math.abs(g.py-terrainY(g,g.px,g.pz)-.05)<.001);
    }
    if (direction === 1) assert.ok(g.py > 4.9);
  }
  assert.ok(g.py < .1);
  assert.ok(terrainY(g,0,-34) < -3);
  assert.ok(terrainY(g,26,0) >= 3);
});

test("the crates below the north wall provide solid cover", () => {
  const save = defaultSave();
  const g = startRun({authored:true,map:"yard",tier:1,charId:"scout",save,clock:1,seed:5});
  muteSpawn(g);
  g.px = 8;
  g.pz = 9;
  for (let i=0; i<60; i++) step(g, {...idle,mz:1}, 1/60, save);
  assert.ok(g.pz >= 9 && g.pz < 9.7);
  const foe = dummy(g,8,16,{speed:3});
  for (let i=0; i<480; i++) step(g, idle, 1/60, save);
  assert.ok(Math.hypot(foe.x-g.px,foe.z-g.pz) < 2);
});

test("holding a jump preserves the next air jump until a second press", () => {
  const save = defaultSave();
  const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:77});
  muteSpawn(g);
  g.jumpsLeft = 1;
  step(g,{...idle,jump:true},1/60,save);
  for (let i=0;i<10;i++) step(g,{...idle,jumpHeld:true},1/60,save);
  assert.equal(g.jumpsLeft,1);
  const falling = g.vy;
  step(g,{...idle,jump:true},1/60,save);
  assert.equal(g.jumpsLeft,0);
  assert.ok(g.vy>falling);
});

test("a buffered slam rebound boosts movement, stuns walkers and spares allies", () => {
  const save = defaultSave();
  const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:77});
  muteSpawn(g);
  g.stats.size.mul = 1.6;
  const walker = dummy(g,4,0);
  const ally = dummy(g,-2,0);
  ally.ally = true;
  ally.life = 10;
  const boss = dummy(g,0,2,{boss:true});
  const before = ally.hp;
  step(g,{...idle,slam:true},1/60,save);
  for(let i=0;i<40 && !g.diving;i++) step(g,idle,1/60,save);
  assert.ok(g.diving);
  step(g,{...idle,jump:true},1/60,save);
  for(let i=0;i<6 && !g.impact?.rebounded;i++) step(g,idle,1/60,save);
  assert.ok(g.impact?.rebounded && g.vy>8 && g.powerT.rebound>0);
  assert.ok(walker.stunT>0);
  assert.equal(boss.stunT,0);
  assert.equal(ally.hp,before);
  for(let i=0;i<44;i++) step(g,idle,1/60,save);
  assert.equal(g.powerT.rebound,undefined);
});

test("Armory capacity controls new equipment offers independently of upgrades", () => {
  for (const [wslots,tslots] of [[0,0],[1,0],[0,2],[2,2],[10,10]]) {
    const save = defaultSave();
    Object.assign(save.shop,{wslots,tslots});
    const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
    muteSpawn(g);
    const weapons = Math.min(4,2+wslots), tomes = Math.min(4,2+tslots);
    assert.deepEqual(loadoutLimits(g,save),{weapons,tomes});
    function roll() {
      g.pickups.push({x:g.px,z:g.pz,kind:"xp",value:xpToNext(g.level)+.001});
      step(g,idle,1/60,save);
      assert.equal(g.overlay.kind,"level");
      return g.overlay.offers;
    }
    while (g.weapons.length < weapons || g.tomes.length < tomes) {
      let index = -1;
      for (let tries=0; tries<80 && index<0; tries++) {
        const offers = roll();
        const kind = g.weapons.length < weapons ? "newWeapon" : "newTome";
        index = offers.findIndex(o=>o.kind===kind);
        if (index<0) {
          const upgrade = offers.findIndex(o=>o.kind==="weapon" || o.kind==="tome");
          pickOffer(g, upgrade>=0 ? upgrade : 0, save);
        }
      }
      assert.ok(index>=0);
      pickOffer(g,index,save);
    }
    assert.equal(new Set(g.weapons.map(w=>w.id)).size,weapons);
    assert.equal(new Set(g.tomes.map(t=>t.id)).size,tomes);
    assert.ok(roll().every(o=>o.kind==="weapon" || o.kind==="tome"));
  }
});

test("time spent fighting does not inflate the next boss phase", () => {
  function nextPhase(seconds:number) {
    const save = defaultSave();
    const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
    muteSpawn(g);
    g.phase = "swarm";
    g.interact = [{kind:"portal",x:g.px,z:g.pz}];
    tryUse(g,save);
    assert.equal(g.phase,"bossmap");
    g.stageT = g.swarmT = seconds;
    g.enemies = [];
    g.signal = 0;
    g.hp = 40;
    step(g,idle,1/60,save);
    assert.equal(g.bossPhase,1);
    assert.equal(g.signal,100);
    assert.ok(g.hp>=55);
    const boss = g.enemies.find(e=>e.kind==="final")!;
    assert.ok(boss.dmg >= 25);
    assert.ok(boss.speed >= 6.5 && boss.speed < 8);
    return [boss.maxHp,boss.dmg];
  }
  assert.deepEqual(nextPhase(240),nextPhase(2));
});

test("ground movement reverses within four frames and stops on release", () => {
  const save = defaultSave();
  const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
  muteSpawn(g);
  for (let i=0;i<8;i++) step(g,{...idle,mx:1},1/60,save);
  assert.ok(g.vx>5);
  for (let i=0;i<4;i++) step(g,{...idle,mx:-1},1/60,save);
  assert.ok(g.vx<0);
  for (let i=0;i<4;i++) step(g,idle,1/60,save);
  assert.equal(g.vx,0);
});

test("fine stick movement survives simulation and diagonal throw stays capped", () => {
  const save = defaultSave();
  const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
  muteSpawn(g);
  assert.equal(stickVector(3,0,40).mx,0);
  const fine = stickVector(5,0,40);
  step(g,{...idle,...fine},1/60,save);
  assert.ok(g.vx>0 && g.vx<1);
  const diagonal = stickVector(30,40,40);
  assert.equal(Math.hypot(diagonal.mx,diagonal.mz),1);
  assert.deepEqual([diagonal.ox,diagonal.oy],[24,32]);
});

test("refreshing guard drones preserves the orbit", () => {
  const save = defaultSave();
  const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
  muteSpawn(g);
  g.overlay = {kind:"level",offers:[{kind:"newWeapon",id:"orbit",rarity:"common"}]};
  pickOffer(g,0,save);
  const drone = g.weapons.find(w=>w.id==="orbit")!;
  drone.cd=0;
  for(let i=0;i<20;i++) step(g,idle,1/60,save);
  const heading = () => g.zones.find(z=>z.kind==="orbit")!.ang!;
  const previous = heading();
  drone.cd=0;
  step(g,idle,1/60,save);
  assert.ok(heading()>previous && heading()-previous<.05);
});

test("new weapons start at base damage and rarity only scales the upgrade", () => {
  const save = defaultSave();
  const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
  g.overlay = {kind:"level",offers:[{kind:"newWeapon",id:"bow",rarity:"legendary"}]};
  assert.match(describeOffer(g.overlay.offers[0]), /9 damage/);
  pickOffer(g,0,save);
  const bow = g.weapons[1];
  assert.equal(bow.dmg,9);
  bow.level = 4;
  g.overlay = {kind:"level",offers:[{kind:"weapon",id:"bow",rarity:"legendary",lines:[{stat:"dmg",add:4},{stat:"proj",add:1}]}]};
  assert.equal(describeOffer(g.overlay.offers[0],5),"+8 damage · +2 projectiles");
  pickOffer(g,0,save);
  assert.equal(bow.dmg,17);
  assert.equal(bow.proj,3);
});

test("Link Beam waits for contact, splits links and drops stale endpoints", () => {
  const save = defaultSave();
  const g = startRun({authored:true,map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
  muteSpawn(g);
  g.weapons = [];
  g.overlay = {kind:"level",offers:[{kind:"newWeapon",id:"beam",rarity:"common"}]};
  pickOffer(g,0,save);
  g.weapons[0].cd = 0;
  step(g,idle,1/30,save);
  assert.equal(g.projectilesFired,0);
  const a = dummy(g,-3,4), b = dummy(g,3,4);
  step(g,idle,1/30,save);
  assert.ok(a.hp < a.maxHp);
  for(let i=0;i<36;i++) step(g,idle,1/30,save);
  assert.ok(b.hp < b.maxHp);
  assert.equal(new Set(g.zones.map(z=>z.x)).size,2);
  a.ally = true;
  a.life = 10;
  b.x = 7; b.z = 16;
  const hp = b.hp;
  step(g,idle,1/30,save);
  assert.equal(b.hp,hp);
  assert.equal(g.zones.length,0);
});

test("Link Beam spreads damage without multiplying it on a boss or a crossing", t => {
  function measure(id:string, count:number, haste=1) {
    const save=defaultSave();
    const g=startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
    muteSpawn(g);
    g.weapons=[];
    g.overlay={kind:"level",offers:[{kind:"newWeapon",id,rarity:"common"}]};
    pickOffer(g,0,save);
    g.stats.crit.mul=0;
    g.stats.attackSpeed.mul=haste;
    g.weapons[0].crit=0;
    const foes=[[0,4],[0,7],[-4,3],[4,3]].slice(0,count).map(([x,z],i)=>{
      const e=dummy(g,x,z,{boss:i===0});
      e.kb=999;
      return e;
    });
    for(let i=0;i<240;i++) step(g,idle,1/60,save);
    const start=foes.map(e=>e.hp);
    for(let i=0;i<240;i++) step(g,idle,1/60,save);
    return foes.map((e,i)=>Math.round((start[i]-e.hp)/4*100)/100);
  }
  const boss=measure("beam",1), crowd=measure("beam",4), fast=measure("beam",1,2);
  t.diagnostic(JSON.stringify({boss,crowd,fast,rifle:measure("sniper",1),carbine:measure("carbine",1)}));
  assert.deepEqual(boss,[10]);
  assert.deepEqual(crowd,[10,10,10,10]);
  assert.deepEqual(fast,boss);
});

test("late Link Beam has the same critical and on-hit cadence at 30, 60 and 120 Hz", t=>{
  for(const fps of [30,60,120]){
    const save=defaultSave();
    const g=startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
    muteSpawn(g);
    g.weapons=[];
    g.overlay={kind:"level",offers:[{kind:"newWeapon",id:"beam",rarity:"common"}]};
    pickOffer(g,0,save);
    for(let i=1;i<12;i++){
      g.overlay={kind:"level",offers:[{kind:"weapon",id:"beam",rarity:"common",lines:[{stat:"dmg",add:2}]}]};
      pickOffer(g,0,save);
    }
    g.tomes=[{id:"cooldown",level:12}];
    g.stats.attackSpeed.mul=3;
    g.stats.duration.mul=2;
    g.stats.crit.flat=.99;
    g.weapons[0].crit=0;
    g.weapons[0].cd=0;
    g.items.knuckles=2;
    const boss=dummy(g,0,5,{boss:true,hp:1e6});
    boss.kb=999;
    for(let i=0;i<fps*10;i++) step(g,idle,1/fps,save);
    const dps=(boss.maxHp-boss.hp)/10;
    t.diagnostic(JSON.stringify({fps,dps,crits:save.counters.crits}));
    assert.ok(Math.abs(dps-384)<.001);
    assert.equal(save.counters.crits,50);
  }
});
