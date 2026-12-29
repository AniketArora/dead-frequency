import assert from "node:assert/strict";
import { test } from "node:test";
import { ITEM_BY_ID } from "../src/data/items.ts";
import { mulberry32 } from "../src/math.ts";
import { defaultSave } from "../src/save.ts";
import { buyVendor, closeOverlay, nextChestPrice, startRun, step, tryUse, tryUseManual } from "../src/sim/game.ts";
import type { GameState, Interact } from "../src/sim/types.ts";
import { obstructed, trunkAt } from "../src/sim/yard.ts";
import "./seed.ts";

const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };

function quiet(map: "yard" | "dune" | "fog" = "yard", seed = 3) {
  const save = defaultSave();
  const g = startRun({ map, tier: 1, charId: "scout", save, clock: 1, seed });
  g.stats.enemyAmount.mul = 0;
  g.enemies = [];
  for (const w of g.weapons) w.cd = 1e9;
  return { g, save };
}

function withRandom<T>(roll: () => number, run: () => T): T {
  const rand = Math.random;
  Math.random = roll;
  try {
    return run();
  } finally {
    Math.random = rand;
  }
}

function standOnChest(g: GameState): Extract<Interact, { kind: "chest" }> {
  const chest = { kind: "chest" as const, x: g.px, z: g.pz, free: false };
  g.interact = [chest];
  return chest;
}

test("repeated attempts to open a paid chest roll the Skeleton Key once", () => {
  let opened = 0;
  const trials = 400;
  withRandom(mulberry32(5), () => {
    for (let n = 0; n < trials; n++) {
      const { g, save } = quiet();
      g.items.key = 1;
      g.gold = 0;
      const chest = standOnChest(g);
      step(g, idle, 1 / 60, save);
      assert.equal(chest.keyRoll, undefined);
      for (let i = 0; i < 10 && g.overlay.kind === "none"; i++) tryUseManual(g, save);
      if (g.chestsOpened) opened++;
    }
  });
  // One key is worth 0.1 / 1.1. The old per-tick roll opened nearly all of these.
  assert.ok(opened / trials > 0.05 && opened / trials < 0.14, `${opened} of ${trials}`);
});

test("walking off a refused chest and back does not buy another key roll", () => {
  const { g, save } = quiet();
  g.items.key = 1;
  g.gold = 0;
  const chest = standOnChest(g);
  let rolls = 0;
  withRandom(() => { rolls++; return 0.99; }, () => {
    tryUseManual(g, save);
    for (let i = 0; i < 20; i++) {
      g.px = chest.x + 30;
      step(g, idle, 1 / 60, save);
      g.px = chest.x;
      step(g, idle, 1 / 60, save);
    }
  });
  assert.equal(chest.keyRoll, 1);
  // Any later lucky number must not be consulted for this chest.
  withRandom(() => 0, () => tryUseManual(g, save));
  assert.equal(g.chestsOpened, 0);
  assert.ok(rolls > 0);
});

test("a refused chest still sells at full price, and a second key only adds its own share", () => {
  const { g, save } = quiet();
  g.items.key = 1;
  g.gold = 0;
  const chest = standOnChest(g);
  withRandom(() => 0.99, () => tryUse(g, save));
  assert.equal(g.chestsOpened, 0);

  const price = nextChestPrice(g);
  g.gold = price + 5;
  withRandom(() => 0, () => tryUse(g, save));
  assert.equal(g.chestsOpened, 1);
  assert.equal(g.chestsBought, 1);
  assert.ok(Math.abs(g.gold - 5) < 1e-6);
  closeOverlay(g, save);

  // Two keys promise 1/6 in total. After a refusal at 1/11 the remaining roll is 1/12.
  const again = standOnChest(g);
  g.gold = 0;
  withRandom(() => 0.99, () => tryUse(g, save));
  assert.equal(again.keyRoll, 1);
  g.items.key = 2;
  withRandom(() => 1 / 12 + 0.001, () => tryUse(g, save));
  assert.equal(g.chestsOpened, 1);
  again.keyRoll = 1;
  withRandom(() => 1 / 12 - 0.001, () => tryUse(g, save));
  assert.equal(g.chestsOpened, 2);
  assert.equal(g.chestsBought, 1);
  assert.notEqual(chest, again);
});

test("a chest opened by the key costs nothing and does not count as bought", () => {
  const { g, save } = quiet();
  g.items.key = 1;
  g.gold = 1000;
  standOnChest(g);
  withRandom(() => 0, () => tryUse(g, save));
  assert.equal(g.chestsOpened, 1);
  assert.equal(g.chestsBought, 0);
  assert.equal(g.gold, 1000);
});

function firstVendor(seedFrom = 1): { g: GameState; save: ReturnType<typeof defaultSave>; vendor: Extract<Interact, { kind: "vendor" }> } {
  for (let seed = seedFrom; seed < seedFrom + 60; seed++) {
    const { g, save } = quiet("yard", seed);
    const vendor = g.interact.find((it) => it.kind === "vendor");
    if (vendor?.kind === "vendor") return { g, save, vendor };
  }
  throw new Error("no vendor in 60 seeds");
}

test("a vendor carries the stock it was built with, however often it is opened", () => {
  const { g, save, vendor } = firstVendor();
  assert.equal(vendor.stock.length, 3);
  assert.equal(new Set(vendor.stock.map((row) => row.id)).size, 3);
  g.px = vendor.x;
  g.pz = vendor.z;
  g.interact = [vendor];
  const seen = new Set<string>();
  for (let i = 0; i < 20; i++) {
    tryUseManual(g, save);
    assert.equal(g.overlay.kind, "vendor");
    if (g.overlay.kind === "vendor") seen.add(JSON.stringify(g.overlay.stock));
    closeOverlay(g, save);
  }
  assert.equal(seen.size, 1);
});

test("the same seed and unlocks always stock the same vendors, and unlocks never move the layout", () => {
  const save = defaultSave();
  const richer = defaultSave();
  richer.unlocks.push("item:kevin", "item:ghost", "item:beacon");
  const layout = (s: typeof save) => {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save: s, clock: 1, seed: 14 });
    return {
      spots: g.interact.map((it) => [it.kind, it.x, it.z]),
      stock: g.interact.flatMap((it) => (it.kind === "vendor" ? [it.stock] : [])),
    };
  };
  assert.deepEqual(layout(save), layout(defaultSave()));
  assert.deepEqual(layout(save).spots, layout(richer).spots);
});

test("vendor stock honours the vendor's rarity floor on every stage", () => {
  const rank = { common: 0, rare: 1, epic: 2, legendary: 3 };
  let vendors = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const { g } = quiet("yard", seed);
    for (const it of g.interact) {
      if (it.kind !== "vendor") continue;
      vendors++;
      for (const row of it.stock) assert.ok(rank[ITEM_BY_ID[row.id].rarity] >= rank[it.rarity]);
    }
  }
  assert.ok(vendors > 20);
});

test("a vendor packs up after one sale, and the hat counter still advances", () => {
  const { g, save, vendor } = firstVendor();
  g.px = vendor.x;
  g.pz = vendor.z;
  g.interact = [vendor];
  g.gold = 1e6;
  tryUseManual(g, save);
  assert.equal(g.overlay.kind, "vendor");
  if (g.overlay.kind !== "vendor") return;
  const row = g.overlay.stock[0];
  buyVendor(g, row.id, row.price, save);
  assert.equal(g.items[row.id], 1);
  assert.equal(g.gold, 1e6 - row.price);
  assert.equal(save.counters[`vendor:${vendor.rarity}`], 1);
  assert.equal(vendor.used, true);
  tryUseManual(g, save);
  assert.equal(g.overlay.kind, "none");
});

test("browsing a vendor without buying leaves it open and summons no ghosts", () => {
  const { g, save, vendor } = firstVendor();
  g.px = vendor.x;
  g.pz = vendor.z;
  g.interact = [vendor];
  g.items.ghost = 1;
  for (let i = 0; i < 5; i++) {
    tryUseManual(g, save);
    closeOverlay(g, save);
  }
  assert.equal(vendor.used, false);
  assert.equal(g.enemies.filter((e) => e.ally).length, 0);
  g.gold = 1e6;
  tryUseManual(g, save);
  if (g.overlay.kind === "vendor") buyVendor(g, g.overlay.stock[0].id, g.overlay.stock[0].price, save);
  assert.equal(g.enemies.filter((e) => e.ally).length, 6);
});

test("a vendor never offers an item that has since hit its cap", () => {
  const { g, save, vendor } = firstVendor();
  g.px = vendor.x;
  g.pz = vendor.z;
  g.interact = [vendor];
  const [first] = vendor.stock;
  g.items[first.id] = ITEM_BY_ID[first.id].cap;
  tryUseManual(g, save);
  assert.equal(g.overlay.kind, "vendor");
  if (g.overlay.kind === "vendor") assert.ok(!g.overlay.stock.some((row) => row.id === first.id));
});

function openChallenge(map: "yard" | "dune" | "fog" = "yard") {
  const { g, save } = quiet(map);
  g.interact = g.interact.filter((it) => it.kind === "crypt" || it.kind === "bossportal");
  g.interact.push({ kind: "challenge", x: g.px, z: g.pz, used: false });
  tryUse(g, save);
  assert.equal(g.challengeFight, true);
  assert.equal(g.enemies.filter((e) => e.challenge).length, 12);
  for (const e of g.enemies) e.speed = 0;
  g.stats.maxHp.flat = 1e6;
  g.hp = 1e6;
  return { g, save };
}

const freeChests = (g: GameState) => g.interact.filter((it) => it.kind === "chest" && it.free).length;

test("taking a stage portal abandons a Challenge Shrine without paying it", () => {
  const { g, save } = openChallenge();
  g.tier = 2;
  g.phase = "swarm";
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  tryUse(g, save);
  assert.equal(g.stage, 2);
  const chests = freeChests(g);
  for (let i = 0; i < 5; i++) step(g, idle, 1 / 60, save);
  assert.equal(freeChests(g), chests);
  assert.equal(g.challengeFight, false);
  assert.equal(save.counters.shrineChallenges ?? 0, 0);
});

test("the final boss portal does not pay an unfinished Challenge Shrine", () => {
  const { g, save } = openChallenge();
  g.phase = "swarm";
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  tryUse(g, save);
  assert.equal(g.phase, "bossmap");
  for (let i = 0; i < 5; i++) step(g, idle, 1 / 60, save);
  assert.equal(freeChests(g), 0);
  assert.equal(save.counters.shrineChallenges ?? 0, 0);
});

test("a Challenge Shrine waits outside the crypt and pays only after the pack is beaten", () => {
  const { g, save } = openChallenge("fog");
  g.cryptKey = true;
  const crypt = g.interact.find((it) => it.kind === "crypt")!;
  g.px = crypt.x;
  g.pz = crypt.z;
  tryUse(g, save);
  assert.equal(g.inVault, true);
  for (let i = 0; i < 10; i++) step(g, idle, 1 / 60, save);
  assert.equal(freeChests(g), 0);
  assert.equal(save.counters.shrineChallenges ?? 0, 0);

  g.px = 0;
  g.pz = -12;
  tryUse(g, save);
  assert.equal(g.inVault, false);
  assert.equal(g.enemies.filter((e) => e.challenge).length, 12);
  for (const e of g.enemies) e.hp = 0;
  step(g, idle, 1 / 60, save);
  assert.equal(save.counters.shrineChallenges, 1);
  assert.equal(g.challengeFight, false);
});

test("two Challenge Shrines at once pay one chest for each beaten pack", () => {
  const { g, save } = openChallenge();
  g.interact.push({ kind: "challenge", x: g.px, z: g.pz, used: false });
  g.interact = g.interact.filter((it) => !("used" in it) || !it.used);
  tryUse(g, save);
  assert.equal(g.challengePacks.length, 2);
  const [first, second] = g.challengePacks;
  for (const e of g.enemies) {
    e.speed = 0;
    if (first.includes(e.id)) e.hp = 0;
  }
  step(g, idle, 1 / 60, save);
  assert.equal(save.counters.shrineChallenges, 1);
  assert.equal(g.challengeFight, true);
  for (const e of g.enemies) if (second.includes(e.id)) e.hp = 0;
  if (g.overlay.kind !== "none") g.overlay = { kind: "none" };
  step(g, idle, 1 / 60, save);
  assert.equal(save.counters.shrineChallenges, 2);
  assert.equal(g.challengeFight, false);
});

test("Grave Pumpkin supplies never land inside a wall or a tree", () => {
  for (const map of ["yard", "dune", "fog"] as const) {
    const { g, save } = quiet(map);
    g.stage = 2;
    const before = g.interact.length;
    for (let seed = 0; seed < 12; seed++) withRandom(mulberry32(seed), () => {
      g.items = {};
      g.overlay = { kind: "vendor", stock: [{ id: "pumpkin", price: 0 }] };
      buyVendor(g, "pumpkin", 0, save);
    });
    const pots = g.interact.slice(before);
    assert.ok(pots.length > 0, map);
    for (const p of pots) assert.ok(!obstructed(p.x, p.z, 1.35, map) && !trunkAt(p.x, p.z, 1.6, map), `${map} ${p.x} ${p.z}`);
  }
});
