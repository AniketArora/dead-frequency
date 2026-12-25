import { CHARACTERS } from "./data/characters";
import { ITEMS } from "./data/items";
import { TOMES } from "./data/tomes";
import { WEAPONS } from "./data/weapons";
import { QUESTS } from "./data/quests";

const KEY = "dead-frequency-save-v1";

export type SaveData = {
  silver: number;
  runs: number;
  deaths: number;
  quests: string[];
  unlocks: string[];
  shop: Record<string, number>;
  disabledItems: string[];
  kills: number;
  challenges: number;
  counters: Record<string, number>;
};

export function defaultSave(): SaveData {
  const unlocks = [
    ...CHARACTERS.filter((c) => c.unlock === "default").map((c) => `char:${c.id}`),
    ...WEAPONS.filter((w) => w.defaultUnlock).map((w) => `wep:${w.id}`),
    ...TOMES.filter((t) => t.defaultUnlock).map((t) => `tome:${t.id}`),
    ...ITEMS.filter((i) => i.defaultUnlock).map((i) => `item:${i.id}`),
    "map:yard",
  ];
  return {
    silver: 0,
    runs: 0,
    deaths: 0,
    quests: [],
    unlocks,
    shop: { wslots: 0, tslots: 0, refresh: 0, skip: 0, banish: 0, silver: 0, toggler: 0 },
    disabledItems: [],
    kills: 0,
    challenges: 0,
    counters: {},
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return defaultSave();
    return { ...defaultSave(), ...(parsed as SaveData) };
  } catch {
    return defaultSave();
  }
}

export function writeSave(save: SaveData): void {
  localStorage.setItem(KEY, JSON.stringify(save));
}

export function hasUnlock(save: SaveData, id: string): boolean {
  return save.unlocks.includes(id);
}

export function grant(save: SaveData, id: string): void {
  if (!save.unlocks.includes(id)) save.unlocks.push(id);
}

export function completeQuest(save: SaveData, questId: string): void {
  if (save.quests.includes(questId)) return;
  const q = QUESTS.find((row) => row.id === questId);
  if (!q) return;
  save.quests.push(questId);
  save.silver += q.reward;
  grant(save, q.unlock);
}

export function weaponSlots(save: SaveData): number {
  return 2 + (save.shop.wslots ?? 0);
}

export function tomeSlots(save: SaveData): number {
  return 2 + (save.shop.tslots ?? 0);
}
