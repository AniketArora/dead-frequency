import type { Cue } from "./cues";
import { CHAR_BY_ID } from "./data/characters";
import { ITEM_BY_ID } from "./data/items";
import { MAP_BY_ID, MAPS, MINIBOSS, stageBossOf, type MapId } from "./data/maps";
import { SHOP } from "./data/quests";
import { TOME_BY_ID } from "./data/tomes";
import { WEAPON_BY_ID } from "./data/weapons";
import type { Enemy, Fallen, GameState } from "./sim/types";

/** Everything that is neither on a map's list nor a miniboss. */
const RARE: Record<string, string> = {
  coffin: "Pallbearer", dgrave: "Buried Sentry", undead: "The Monument", steve: "Dead Air", lang: "Lang",
  challenge: "Shrine Guard", grave: "Grave Riser", frog: "Egg Frog",
};

/** What the boss bar calls it. */
export function bossName(kind: string, map: MapId, stage: number): string {
  if (kind === "stageboss") return stageBossOf(map, stage).name;
  if (kind === "final") return MAP_BY_ID[map].boss.name;
  return MINIBOSS[kind]?.name ?? RARE[kind] ?? MAP_BY_ID[map].enemies.find(e => e.id === kind)?.name ?? CHAR_BY_ID[kind]?.name ?? "Unknown signal";
}

/** How full the boss bar is, from 0 to 1. The phases of a final boss share one bar, and `marks` is where each of the
 *  later ones begins. */
export function bossLife({ kind, hp, maxHp }: { kind: string; hp: number; maxHp: number }, map: MapId, phase: number): { left: number; marks: number[] } {
  const phases = kind === "final" ? MAP_BY_ID[map].boss.hp : [1], now = kind === "final" ? phase : 0;
  const after = (n: number) => phases.slice(n + 1).reduce((sum, part) => sum + part, 0) / phases.reduce((sum, part) => sum + part, 0);
  return { left: after(now) + (after(now - 1) - after(now)) * hp / maxHp, marks: phases.slice(1).map((_, n) => after(n)) };
}

type Bodies = Pick<GameState, "map" | "stage" | "bossPhase"> & { enemies: Pick<Enemy, "kind" | "boss" | "hp">[]; fallen: Pick<Fallen, "kind" | "boss">[] };
/** The banner for a boss that rose or fell since the last frame, as a heading and a name. Null if none did. */
export function bossBanner(g: Bodies, heard: Cue[]): [heading: string, name: string, tone: "threat" | "down"] | null {
  const boss = g.enemies.filter((e) => e.boss && e.hp > 0).pop(), fell = g.fallen.find((f) => f.boss);
  const name = (kind: string) => bossName(kind, g.map, g.stage);
  // A final boss with phases left gets up again at once, so that fall is not the end of it.
  if (boss && heard.includes("bossPhase")) return [`Phase ${g.bossPhase + 1} of ${MAP_BY_ID[g.map].boss.hp.length}`, name(boss.kind), "threat"];
  if (fell) return ["Target down", name(fell.kind), "down"];
  if (boss && heard.includes("boss")) return [boss.kind === "final" ? "Final boss" : "Boss incoming", name(boss.kind), "threat"];
  return null;
}

const HAZARDS: Record<string, string> = { fall: "The fall", burn: "Burn grid", clock: "Out of time" };

/** What ended the run. Empty if nothing did. */
export function causeOfDeath(by: string, map: MapId, stage: number): string {
  if (!by) return "";
  const foe = MAPS.flatMap(m => m.enemies).find(e => e.id === by);
  return HAZARDS[by] ?? foe?.name ?? bossName(by, map, stage);
}

/** What a quest opens up. Empty if it only pays silver. */
export function unlockName(unlock: string): string {
  const [kind, id] = unlock.split(":");
  if (kind === "shop") {
    const row = SHOP.find((item) => id.startsWith(item.id));
    return row ? `${row.name} in the Armory` : "";
  }
  const shelf: Record<string, Record<string, { name: string }>> = {
    char: CHAR_BY_ID, map: MAP_BY_ID, item: ITEM_BY_ID, tome: TOME_BY_ID, wep: WEAPON_BY_ID,
  };
  return shelf[kind]?.[id]?.name ?? "";
}
