import { CHAR_BY_ID } from "./data/characters";
import { MAP_BY_ID } from "./data/maps";
import { TOME_BY_ID } from "./data/tomes";
import { WEAPON_BY_ID } from "./data/weapons";
import { defaultSave } from "./save";
import { capSavedBossHealth, startRun } from "./sim/game";
import type { GameState } from "./sim/types";
import { dropStored, readStored, writeStored } from "./storage";

const KEY = "dead-frequency-run-v1";

/** A run between two sittings, with the silver it has earned and how many quests were done when it began. */
export type Kept = { run: GameState; earned: number; quests: number };

/** Stores a run beside the save. Write both together, or a run picked up later counts the same kills twice.
 *  False when the browser refused. */
export function putAway(run: GameState, since: Omit<Kept, "run">): boolean {
  // These only tell the view what to draw this frame.
  return writeStored(KEY, JSON.stringify({ ...since, run: { ...run, impacts: [], fallen: [], strikes: [] } }));
}

export function dropRun(): void {
  dropStored(KEY);
}

/** The stored run, or null if there is none that this build can play. */
export function takeOut(): Kept | null {
  try {
    const kept = JSON.parse(readStored(KEY) ?? "null") as Kept | null;
    if (!kept || !playable(kept.run)) return null;
    capSavedBossHealth(kept.run);
    return kept;
  } catch {
    return null;
  }
}

const type = (value: unknown) => (Array.isArray(value) ? "list" : typeof value);

/** An update can change what a run is made of. One value missing would turn into NaN and spread, so compare with a new run. */
function playable(run: GameState): boolean {
  if (run.over || !MAP_BY_ID[run.map] || !CHAR_BY_ID[run.charId]) return false;
  const fresh = startRun({ map: run.map, tier: run.tier, charId: run.charId, save: defaultSave(), clock: 1, seed: 1 });
  const alike = (Object.keys(fresh) as (keyof GameState)[]).every((key) => fresh[key] == null || type(run[key]) === type(fresh[key]));
  return alike && run.weapons.every((w) => WEAPON_BY_ID[w.id]) && run.tomes.every((t) => TOME_BY_ID[t.id]);
}
