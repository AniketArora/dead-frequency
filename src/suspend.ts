import { CHAR_BY_ID } from "./data/characters";
import { MAP_BY_ID } from "./data/maps";
import { TOME_BY_ID } from "./data/tomes";
import { WEAPON_BY_ID } from "./data/weapons";
import { defaultSave } from "./save";
import { capSavedBossHealth, startRun } from "./sim/game";
import type { Ride } from "./sim/expedition";
import type { GameState } from "./sim/types";
import { dropProfile, readProfile, writeProfile } from "./profile-store";

const KEY = "dead-frequency-run-v1";

/** A run between two sittings, with the silver it has earned and how many quests were done when it began. */
export type Kept = { run: GameState; earned: number; quests: number };

/** Stores a run beside the save. Write both together, or a run picked up later counts the same kills twice.
 *  False when the browser refused. */
export function putAway(run: GameState, since: Omit<Kept, "run">): boolean {
  // These only tell the view what to draw this frame.
  return writeProfile(KEY, JSON.stringify({ ...since, run: { ...run, impacts: [], fallen: [], strikes: [] } }));
}

export function dropRun(): void {
  dropProfile(KEY);
}

/** The stored run, or null if there is none that this build can play. */
export function takeOut(): Kept | null {
  try {
    const kept = JSON.parse(readProfile(KEY) ?? "null") as Kept | null;
    // Runs saved before the Yard's cover moved per seed were placed around the authored layout.
    if (kept && kept.run && kept.run.cover == null) kept.run.cover = 0;
    if (!kept || !playable(kept.run)) return null;
    if (kept.run.riding) kept.run.riding = restoreRide(kept.run.riding);
    const { run } = kept;
    // Older builds opened the exit at timeout, even before the arch was used.
    if (run.phase === "swarm" && run.map !== "fog" &&
        (run.interact.some(it => it.kind === "bossportal" && !it.used) ||
         run.enemies.some(e => e.kind === "stageboss" && e.hp > 0))) {
      run.interact = run.interact.filter(it => it.kind !== "portal");
    }
    capSavedBossHealth(run);
    return kept;
  } catch {
    return null;
  }
}

// The original north cable stored only the two Z coordinates.
function restoreRide(ride: Ride | { from: number; to: number; elapsed: number }): Ride | undefined {
  const current = "from" in ride
    ? { fromX: 0, fromZ: ride.from, toX: 0, toZ: ride.to, elapsed: ride.elapsed }
    : ride;
  const { fromX, fromZ, toX, toZ, elapsed } = current;
  return [fromX, fromZ, toX, toZ, elapsed].every(Number.isFinite) ? current : undefined;
}

const type = (value: unknown) => (Array.isArray(value) ? "list" : typeof value);

/** An update can change what a run is made of. One value missing would turn into NaN and spread, so compare with a new run. */
function playable(run: GameState): boolean {
  if (run.over || !MAP_BY_ID[run.map] || !CHAR_BY_ID[run.charId]) return false;
  const fresh = startRun({ map: run.map, tier: run.tier, charId: run.charId, save: defaultSave(), clock: 1, seed: 1 });
  // A run saved before maps were generated has no plan, and keeps the authored layout.
  const optional = new Set<keyof GameState>(["plan"]);
  const alike = (Object.keys(fresh) as (keyof GameState)[]).every((key) => fresh[key] == null || (optional.has(key) && run[key] == null) || type(run[key]) === type(fresh[key]));
  return alike && run.weapons.every((w) => WEAPON_BY_ID[w.id]) && run.tomes.every((t) => TOME_BY_ID[t.id]);
}
