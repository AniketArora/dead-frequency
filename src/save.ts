import { CHARACTERS } from "./data/characters";
import { BUY_CHARS, HATS, SKINS, SKIN_QUESTS, rankFromXp } from "./data/cosmetics";
import { ITEMS } from "./data/items";
import { TOMES } from "./data/tomes";
import { WEAPONS } from "./data/weapons";
import { QUESTS, SHOP } from "./data/quests";
import { readProfile, writeProfile } from "./profile-store";

const KEY = "dead-frequency-save-v1";

export type SaveData = {
  silver: number;
  runs: number;
  deaths: number;
  quests: string[];
  trackedQuest?: string;
  unlocks: string[];
  shop: Record<string, number>;
  disabledItems: string[];
  kills: number;
  challenges: number;
  counters: Record<string, number>;
  hat: string;
  skins: Record<string, string>;
  charXp: Record<string, number>;
  music: string;
  purchased: number;
};

export function defaultSave(): SaveData {
  const unlocks = [
    ...CHARACTERS.filter((c) => c.unlock === "default").map((c) => `char:${c.id}`),
    ...WEAPONS.filter((w) => w.defaultUnlock).map((w) => `wep:${w.id}`),
    ...TOMES.filter((t) => t.defaultUnlock).map((t) => `tome:${t.id}`),
    ...ITEMS.filter((i) => i.defaultUnlock).map((i) => `item:${i.id}`),
    "map:yard",
    ...SKINS.filter((s) => s.unlock === "default").map((s) => `skin:${s.id}`),
  ];
  const skins: Record<string, string> = {};
  for (const s of SKINS) if (s.unlock === "default") skins[s.charId] = s.id;
  return {
    silver: 0,
    runs: 0,
    deaths: 0,
    quests: [],
    unlocks,
    shop: { wslots: 0, tslots: 0, refresh: 0, skip: 0, banish: 0, silver: 0, toggler: 0, boombox: 0 },
    disabledItems: [],
    kills: 0,
    challenges: 0,
    counters: {},
    hat: "",
    skins,
    charXp: {},
    music: "static",
    purchased: 0,
  };
}

export function loadSave(): SaveData {
  try {
    const raw = readProfile(KEY);
    if (!raw) return defaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return defaultSave();
    const base = defaultSave();
    const next = { ...base, ...(parsed as SaveData) };
    next.unlocks = [...new Set([...(next.unlocks ?? []), ...base.unlocks])];
    next.skins = { ...base.skins, ...(next.skins ?? {}) };
    next.shop = { ...base.shop, ...(next.shop ?? {}) };
    next.charXp = { ...(next.charXp ?? {}) };
    next.counters = { ...(next.counters ?? {}) };
    next.quests = [...(next.quests ?? [])];
    sweepQuestMilestones(next);
    return next;
  } catch {
    return defaultSave();
  }
}

/** False when the browser refused the write. The run and this save object carry on in memory either way. */
export function writeSave(save: SaveData): boolean {
  return writeProfile(KEY, JSON.stringify(save));
}

export function hasUnlock(save: SaveData, id: string): boolean {
  return save.unlocks.includes(id);
}

function addUnlock(save: SaveData, id: string): void {
  if (!save.unlocks.includes(id)) save.unlocks.push(id);
}

export const CHAR_NEED: Record<string, string[]> = {
  shade: ["wep:katana"],
  marksman: ["wep:sniper"],
  reaper: ["wep:scythe"],
  brute: ["wep:axe"],
  void: ["wep:hole"],
  aegis: ["wep:aegis", "tome:thorns"],
  arc: ["wep:dagger"],
};

export function tryUnlockChars(save: SaveData): void {
  for (const c of CHARACTERS) {
    if (c.unlock === "default") continue;
    const quest = QUESTS.find((q) => q.unlock === `char:${c.id}`);
    if (!quest || !save.quests.includes(quest.id)) continue;
    if ((CHAR_NEED[c.id] ?? []).some((need) => !hasUnlock(save, need))) continue;
    if (hasUnlock(save, `char:${c.id}`)) continue;
    if (BUY_CHARS[c.id]) addUnlock(save, `ready:${c.id}`);
    else addUnlock(save, `char:${c.id}`);
  }
}

export function grant(save: SaveData, id: string): void {
  addUnlock(save, id);
  tryUnlockChars(save);
}

export function rankOf(save: SaveData, charId: string): number {
  return rankFromXp(save.charXp[charId] ?? 0);
}

export function addCharXp(save: SaveData, charId: string, xp: number): void {
  save.charXp[charId] = (save.charXp[charId] ?? 0) + xp;
  if (rankOf(save, charId) >= 100) grant(save, `skin:${SKINS_GOLD[charId]}`);
  if (CHARACTERS.every((c) => rankOf(save, c.id) >= 100)) grantHat(save, "crown");
}

const SKINS_GOLD: Record<string, string> = {
  scout: "rook-gold",
  warden: "holt-gold",
  gambler: "pike-gold",
  sparks: "voss-gold",
  broker: "keene-gold",
  hex: "marrow-gold",
  shade: "nyx-gold",
  leech: "sable-gold",
  brute: "brakk-gold",
  flex: "titan-gold",
  sprint: "ash-gold",
  void: "quill-gold",
  frost: "ilya-gold",
  plague: "nox-gold",
  aegis: "rhea-gold",
  bandit: "crow-gold",
  glider: "wren-gold",
  marksman: "lang-gold",
  climber: "juno-gold",
  reaper: "moth-gold",
  arc: "zip-gold",
};

export function grantHat(save: SaveData, id: string): void {
  const hat = HATS.find((h) => h.id === id);
  if (!hat || hasUnlock(save, `hat:${id}`)) return;
  grant(save, `hat:${id}`);
  save.silver += hat.reward;
}

const QUEST_MILESTONES: [number, string][] = [
  [20, "q-shop-refresh"],
  [25, "q-shop-w1"],
  [30, "q-shop-skip"],
  [35, "q-shop-t1"],
  [40, "q-shop-banish"],
  [45, "q-shop-w2"],
  [55, "q-shop-t2"],
  [100, "q-gambler"],
];

export function sweepQuestMilestones(save: SaveData): void {
  for (const [need, id] of QUEST_MILESTONES) {
    if (save.quests.length >= need && !save.quests.includes(id)) completeQuest(save, id);
  }
}

export function completeQuest(save: SaveData, questId: string): void {
  if (!save.quests.includes(questId)) {
    const q = QUESTS.find((row) => row.id === questId);
    if (!q) return;
    save.quests.push(questId);
    save.silver += q.reward;
    if (q.unlock.startsWith("char:")) tryUnlockChars(save);
    else grant(save, q.unlock);
  }
  sweepQuestMilestones(save);
}

export function buyReadyChar(save: SaveData, id: string): boolean {
  const price = BUY_CHARS[id];
  if (price == null || !hasUnlock(save, `ready:${id}`) || hasUnlock(save, `char:${id}`)) return false;
  if (save.silver < price) return false;
  save.silver -= price;
  grant(save, `char:${id}`);
  save.purchased++;
  if (save.purchased >= 40) completeQuest(save, "q-shop-toggler");
  return true;
}

export function weaponSlots(save: SaveData): number {
  return 2 + Math.min(2, Math.max(0, Math.floor(save.shop.wslots ?? 0)));
}

export function tomeSlots(save: SaveData): number {
  return 2 + Math.min(2, Math.max(0, Math.floor(save.shop.tslots ?? 0)));
}

export function skinUnlocked(save: SaveData, skinId: string): boolean {
  const row = SKIN_QUESTS.find((s) => s.id === skinId);
  if (!row) return skinId.endsWith("-default");
  return hasUnlock(save, `skin:${skinId}`);
}

export function grantSkin(save: SaveData, skinId: string): void {
  grant(save, `skin:${skinId}`);
}

export type SlotTrack = "wslots" | "tslots";

export function slotUpgrade(save: SaveData, track: SlotTrack) {
  const item = SHOP.find(row => row.id === track)!;
  const owned = track === "wslots" ? weaponSlots(save) : tomeSlots(save);
  const index = owned - 2;
  const cost = item.prices[index];
  const required = item.unlockQuests[index];
  const unlocked = hasUnlock(save, "shop:" + track + (index === 0 ? "" : "2"));
  const remaining = unlocked || !required ? 0 : Math.max(0, required - save.quests.length);
  return { owned, cost, remaining, canBuy: owned < 4 && !remaining && save.silver >= cost };
}

export function purchaseSlot(save: SaveData, track: SlotTrack, slot: number) {
  const { owned, cost, canBuy } = slotUpgrade(save, track);
  if (!canBuy || slot !== owned + 1) return false;
  save.silver -= cost;
  save.shop[track] = slot - 2;
  save.purchased++;
  if (save.purchased >= 40) completeQuest(save, "q-shop-toggler");
  return true;
}
