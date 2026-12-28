import assert from "node:assert/strict";
import { test } from "node:test";
import { ITEMS } from "../src/data/items.ts";
import { TOMES } from "../src/data/tomes.ts";
import { WEAPONS } from "../src/data/weapons.ts";
import { CHARACTERS } from "../src/data/characters.ts";
import { armorBlock, chestPrice, evadeChance, OFFER_MULT, xpToNext } from "../src/math.ts";
import { CHALLENGES } from "../src/data/challenges.ts";
import { QUESTS } from "../src/data/quests.ts";
import { HATS, SKIN_QUESTS } from "../src/data/cosmetics.ts";
import { rankFromXp } from "../src/data/cosmetics.ts";

test("catalog counts", () => {
  assert.equal(WEAPONS.length, 31);
  assert.equal(TOMES.length, 23);
  assert.equal(ITEMS.length, 85);
  assert.equal(CHARACTERS.length, 21);
  assert.equal(CHALLENGES.length, 55);
  assert.equal(QUESTS.length, 117);
  assert.equal(HATS.length, 22);
  assert.equal(SKIN_QUESTS.length, 112);
});

test("rank 100 uses 2000 xp per rank", () => {
  assert.equal(rankFromXp(199999), 99);
  assert.equal(rankFromXp(200000), 100);
});

test("xp curve", () => {
  assert.equal(xpToNext(1), 7);
  assert.equal(Math.round(xpToNext(10)), 67);
  assert.equal(Math.round(xpToNext(100)), 723);
});

test("chest prices", () => {
  assert.equal(Math.round(chestPrice(0, 1)), 30);
  assert.equal(Math.round(chestPrice(1, 1)), 72);
  assert.equal(Math.round(chestPrice(11, 1)), 952);
});

test("armor and evasion curves", () => {
  assert.ok(Math.abs(armorBlock(0.75) - 0.4995) < 0.01);
  assert.ok(Math.abs(evadeChance(1) - 0.4995) < 0.01);
});

test("offer rarity multipliers match Megabonk 1.0.69", () => {
  assert.equal(OFFER_MULT.common, 1);
  assert.equal(OFFER_MULT.uncommon, 1.2);
  assert.equal(OFFER_MULT.rare, 1.4);
  assert.equal(OFFER_MULT.epic, 1.6);
  assert.equal(OFFER_MULT.legendary, 2.0);
});
