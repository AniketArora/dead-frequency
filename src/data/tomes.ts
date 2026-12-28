import type { StatId } from "../math";

export type TomeBracket = "flat" | "pct" | "mul";

export type TomeDef = {
  id: string;
  name: string;
  stat: StatId | "chaos";
  perLevel: number;
  bracket: TomeBracket;
  defaultUnlock: boolean;
};

export const TOMES: TomeDef[] = [
  { id: "xp", name: "Field Manual", stat: "xpGain", perLevel: 0.07, bracket: "pct", defaultUnlock: false },
  { id: "luck", name: "Lucky Coin", stat: "luck", perLevel: 0.08, bracket: "flat", defaultUnlock: false },
  { id: "cursed", name: "Red Protocol", stat: "difficulty", perLevel: 0.035, bracket: "flat", defaultUnlock: false },
  { id: "chaos", name: "Wild Card", stat: "chaos", perLevel: 1, bracket: "flat", defaultUnlock: false },
  { id: "precision", name: "Zeroing Chart", stat: "crit", perLevel: 0.07, bracket: "flat", defaultUnlock: true },
  { id: "damage", name: "Warhead Primer", stat: "damage", perLevel: 0.08, bracket: "mul", defaultUnlock: true },
  { id: "cooldown", name: "Cyclic Rate", stat: "attackSpeed", perLevel: 0.075, bracket: "pct", defaultUnlock: true },
  { id: "quantity", name: "Belt Feed", stat: "quantity", perLevel: 1, bracket: "flat", defaultUnlock: false },
  { id: "size", name: "Blast Radius", stat: "size", perLevel: 0.10, bracket: "pct", defaultUnlock: true },
  { id: "duration", name: "Burn Time", stat: "duration", perLevel: 0.15, bracket: "pct", defaultUnlock: false },
  { id: "speed", name: "Muzzle Velocity", stat: "projSpeed", perLevel: 0.15, bracket: "pct", defaultUnlock: true },
  { id: "knockback", name: "Stopping Power", stat: "knockback", perLevel: 0.2, bracket: "pct", defaultUnlock: true },
  { id: "shield", name: "Trauma Plate", stat: "shield", perLevel: 25, bracket: "flat", defaultUnlock: true },
  { id: "health", name: "Blood Pack", stat: "maxHp", perLevel: 25, bracket: "flat", defaultUnlock: true },
  { id: "regen", name: "Clot Kit", stat: "regen", perLevel: 40, bracket: "flat", defaultUnlock: true },
  { id: "armor", name: "Ceramic Insert", stat: "armor", perLevel: 0.12, bracket: "flat", defaultUnlock: false },
  { id: "evasion", name: "Slip Drill", stat: "evasion", perLevel: 0.1, bracket: "flat", defaultUnlock: true },
  { id: "bloody", name: "Leech Rounds", stat: "lifesteal", perLevel: 0.1, bracket: "flat", defaultUnlock: false },
  { id: "thorns", name: "Spike Vest", stat: "thorns", perLevel: 15, bracket: "flat", defaultUnlock: false },
  { id: "attraction", name: "Magnet Rig", stat: "pickup", perLevel: 0.75, bracket: "pct", defaultUnlock: false },
  { id: "agility", name: "Sprint Drill", stat: "moveSpeed", perLevel: 0.15, bracket: "pct", defaultUnlock: true },
  { id: "golden", name: "Payroll", stat: "goldGain", perLevel: 0.12, bracket: "pct", defaultUnlock: true },
  { id: "silver", name: "Hazard Pay", stat: "silverGain", perLevel: 0.12, bracket: "pct", defaultUnlock: true },
];

export const TOME_BY_ID = Object.fromEntries(TOMES.map((t) => [t.id, t]));

export const CHAOS_STATS: StatId[] = [
  "maxHp",
  "regen",
  "shield",
  "thorns",
  "armor",
  "evasion",
  "size",
  "duration",
  "projSpeed",
  "damage",
  "attackSpeed",
  "lifesteal",
  "crit",
  "critDamage",
  "eliteDamage",
  "knockback",
  "moveSpeed",
  "quantity",
];
