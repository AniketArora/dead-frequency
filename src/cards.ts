import { overdrive } from "./sim/overdrive";
import { Coins, Gauge } from "lucide-static";
import { TOME_BY_ID, TOMES } from "./data/tomes";
import { WEAPON_BY_ID } from "./data/weapons";
import { illustration } from "./kit";
import { BASE, finalStat, round2, type StatId } from "./math";
import { statName } from "./sim/game";
import type { GameState } from "./sim/types";

/** One thing on offer, whichever panel it is on. */
export type Choice = {
  art: string;
  kicker: string;
  name: string;
  effect: string;
  price?: number;
  /** Why it cannot be taken. Replaces the price. */
  blocked?: string;
};

/** The same card everywhere: picture, what it is, its name, what it does, what it costs. */
export function cardBody(c: Choice, key?: number): string {
  const cost = c.blocked ?? (c.price === undefined ? "" : `${c.price} gold`);
  return `${key ? `<kbd>${key}</kbd>` : ""}<i class="badge">${c.art}</i>
    <small>${c.kicker}</small><b>${c.name}</b><span>${c.effect}</span>
    ${cost ? `<strong>${c.blocked ? "" : Coins} ${cost}</strong>` : ""}`;
}

/** A price the player can or cannot meet. */
export function costOf(price: number, gold: number): Pick<Choice, "price" | "blocked"> {
  return gold >= price ? { price } : { blocked: `${price} gold · Need ${Math.ceil(price - gold)} more` };
}

const BORROWED: Partial<Record<StatId, string>> = {
  critDamage: "juice", jump: "feathers", extraJumps: "feathers", eliteDamage: "buster", eliteSpawns: "oldmask",
  powerupChance: "battery", powerupBoost: "battery", fallReduce: "socks",
};

/** A stat wears the picture of the tome that raises it, so the two read as one thing. */
export function statArt(stat: StatId): string {
  const id = TOMES.find((t) => t.stat === stat)?.id ?? BORROWED[stat];
  return id ? illustration(id, false) : Gauge;
}

const WHOLE = new Set<StatId>(["maxHp", "regen", "shield", "thorns", "quantity", "extraJumps", "pickup"]);

/** A stat's current value the way the cards count it. */
export function statValue(stat: StatId, value: number): string {
  if (stat === "jump") return Math.round(value * 100 / BASE.jump) + "%";
  if (!WHOLE.has(stat)) return round2(value * 100) + "%";
  return round2(value) + (stat === "regen" ? "/min" : stat === "pickup" ? " m" : "");
}

/** A Balance Shrine trade as two cards, each with the number before and after. */
export function tradeCards(g: GameState, up: StatId, down: StatId): string {
  const side = (stat: StatId, mul: number, kicker: string, tone: string) => {
    const now = g.stats[stat], after = { ...now, mul: now.mul * mul };
    return `<div class="card pick ${tone}">${cardBody({
      art: statArt(stat), kicker, name: statName(stat),
      effect: `${statValue(stat, finalStat(stat, now))} → ${statValue(stat, finalStat(stat, after))}`,
    })}</div>`;
  };
  return side(up, 2, "Doubled", "gain") + side(down, .5, "Halved", "loss");
}

/** Everything carried, as labelled pictures. */
export function loadout(g: Pick<GameState, "weapons" | "tomes">): string {
  const row = (id: string, level: number, weapon: boolean, amp = 0) => {
    const boost = weapon ? overdrive(g,level).damage : 1;
    return `<div><i class="badge">${illustration(id, weapon)}</i><b>${(weapon ? WEAPON_BY_ID : TOME_BY_ID)[id].name}</b><span>LV ${level}${amp ? ` · AMP ${amp}` : ""}${boost>1?` · ×${boost} DMG`:""}</span></div>`;
  };
  return `<div class="gear">${g.weapons.map((w) => row(w.id, w.level, true, w.amp)).join("")}${g.tomes.map((t) => row(t.id, t.level, false)).join("")}</div>`;
}
