import type { GameState, Offer } from "./types";

type Kit = Pick<GameState, "weapons" | "tomes">;
const stages = [
  { damage: 1, size: 1 },
  { damage: 1.5, size: 1.15 },
  { damage: 2, size: 1.3 },
  { damage: 3, size: 1.5 },
  { damage: 4, size: 1.75 },
];

export function overdrive(kit: Kit, weaponLevel: number, pendingTome = 0) {
  let tomeLevel = pendingTome;
  for (const t of kit.tomes) tomeLevel = Math.max(tomeLevel, t.level);
  const tier = Math.floor(Math.min(weaponLevel, tomeLevel) / 3);
  return stages[Math.min(stages.length-1, tier)];
}

export function boostPreview(kit: Kit, offer: Offer, level: number) {
  if (level%3 || level>12) return "";
  const weapon = offer.kind==="weapon";
  for (const w of kit.weapons) {
    if (weapon && w.id!==offer.id) continue;
    const before = overdrive(kit,w.level);
    const after = weapon ? overdrive(kit,level) : overdrive(kit,w.level,level);
    if (before !== after) return `Overdrive ×${after.damage} damage`;
  }
  return "";
}
