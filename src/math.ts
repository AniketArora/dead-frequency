export type Bracket = { flat: number; pct: number; mul: number };

export type StatId =
  | "maxHp"
  | "regen"
  | "damage"
  | "attackSpeed"
  | "crit"
  | "critDamage"
  | "size"
  | "duration"
  | "projSpeed"
  | "quantity"
  | "knockback"
  | "moveSpeed"
  | "jump"
  | "extraJumps"
  | "pickup"
  | "luck"
  | "difficulty"
  | "armor"
  | "evasion"
  | "lifesteal"
  | "shield"
  | "thorns"
  | "overheal"
  | "xpGain"
  | "goldGain"
  | "silverGain"
  | "powerupChance"
  | "powerupBoost"
  | "eliteSpawns"
  | "eliteDamage"
  | "fireDamage"
  | "iceDamage"
  | "lightningDamage"
  | "poisonDamage"
  | "fallReduce"
  | "enemyAmount"
  | "chestPrice";

export const STAT_IDS: StatId[] = [
  "maxHp",
  "regen",
  "damage",
  "attackSpeed",
  "crit",
  "critDamage",
  "size",
  "duration",
  "projSpeed",
  "quantity",
  "knockback",
  "moveSpeed",
  "jump",
  "extraJumps",
  "pickup",
  "luck",
  "difficulty",
  "armor",
  "evasion",
  "lifesteal",
  "shield",
  "thorns",
  "overheal",
  "xpGain",
  "goldGain",
  "silverGain",
  "powerupChance",
  "powerupBoost",
  "eliteSpawns",
  "eliteDamage",
  "fireDamage",
  "iceDamage",
  "lightningDamage",
  "poisonDamage",
  "fallReduce",
  "enemyAmount",
  "chestPrice",
];

export const BASE: Record<StatId, number> = {
  maxHp: 100,
  regen: 10,
  damage: 1,
  attackSpeed: 1,
  crit: 0.01,
  critDamage: 1,
  size: 1,
  duration: 1,
  projSpeed: 1,
  quantity: 0,
  knockback: 1,
  moveSpeed: 1,
  jump: 7,
  extraJumps: 0,
  pickup: 5,
  luck: 0,
  difficulty: 0,
  armor: 0,
  evasion: 0.01,
  lifesteal: 0,
  shield: 0,
  thorns: 0,
  overheal: 0,
  xpGain: 1,
  goldGain: 1,
  silverGain: 1,
  powerupChance: 1,
  powerupBoost: 1,
  eliteSpawns: 1,
  eliteDamage: 1,
  fireDamage: 1,
  iceDamage: 1,
  lightningDamage: 1,
  poisonDamage: 1,
  fallReduce: 0,
  enemyAmount: 1,
  chestPrice: 1,
};

export function emptyStats(): Record<StatId, Bracket> {
  const out = {} as Record<StatId, Bracket>;
  for (const id of STAT_IDS) out[id] = { flat: 0, pct: 0, mul: 1 };
  return out;
}

export function finalStat(id: StatId, b: Bracket): number {
  const v = (BASE[id] + b.flat) * (1 + b.pct) * b.mul;
  if (id === "maxHp") return Math.max(1, v);
  return v;
}

export function addFlat(stats: Record<StatId, Bracket>, id: StatId, n: number): void {
  stats[id].flat += n;
}

export function addPct(stats: Record<StatId, Bracket>, id: StatId, n: number): void {
  stats[id].pct += n;
}

export function mulStat(stats: Record<StatId, Bracket>, id: StatId, n: number): void {
  stats[id].mul *= n;
}

export function armorBlock(armor: number): number {
  return (armor / (armor + 0.75)) * 0.999;
}

export function evadeChance(evasion: number): number {
  return (evasion / (evasion + 1)) * 0.999;
}

export function xpToNext(level: number): number {
  if (level <= 1) return 7;
  return 5 + 5.325 * Math.pow(level, 1.065);
}

export function luckWeight(base: number, stepsBelowTop: number, luck: number): number {
  return base * Math.pow(1.5, -stepsBelowTop * 1.5 * Math.log(1 + luck));
}

export function rollWeighted<T>(
  rows: { value: T; weight: number }[],
  rng: () => number,
): T {
  let sum = 0;
  for (const r of rows) sum += r.weight;
  let t = rng() * sum;
  for (const r of rows) {
    t -= r.weight;
    if (t <= 0) return r.value;
  }
  return rows[rows.length - 1].value;
}

export type OfferRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type ItemRarity = "common" | "rare" | "epic" | "legendary";

export const OFFER_MULT: Record<OfferRarity, number> = {
  common: 1,
  uncommon: 1.2,
  rare: 1.4,
  epic: 1.6,
  legendary: 2.0,
};

export function rollOfferRarity(luck: number, rng: () => number): OfferRarity {
  const order: OfferRarity[] = ["legendary", "epic", "rare", "uncommon", "common"];
  const bases = [0.0085, 0.04, 0.15, 0.3, 1.5];
  const rows = order.map((value, i) => ({
    value,
    weight: luckWeight(bases[i], i, luck),
  }));
  return rollWeighted(rows, rng);
}

export function rollItemRarity(luck: number, rng: () => number): ItemRarity {
  const order: ItemRarity[] = ["legendary", "epic", "rare", "common"];
  const bases = [1.5, 6, 15, 70];
  const rows = order.map((value, i) => ({
    value,
    weight: luckWeight(bases[i], i, luck),
  }));
  return rollWeighted(rows, rng);
}

export function chestPrice(opened: number, mul: number): number {
  const n = opened;
  let p = 30 * Math.pow(1.22, n) + 35 * n;
  if (n > 10) p += 300 * (n - 10);
  if (n > 20) p += 550 * (n - 20);
  if (n > 30) p += 1200 * (n - 30);
  if (n > 40) p += 2400 * (n - 30);
  if (n > 50) p += 4500 * (n - 30);
  return p * mul;
}

export function rsbGoldCost(paidUses: number): number {
  if (paidUses <= 0) return 0;
  const n = paidUses;
  return 5 * Math.pow(2, n - 1) + 15 * (n - 1);
}

export function diminishing(perCopy: number, copies: number, k: number, max = 1): number {
  const x = perCopy * copies;
  return (max * x) / (x + k);
}

export function overcritMultiplier(crits: number): number {
  if (crits <= 0) return 1;
  if (crits === 1) return 2;
  return Math.pow(1 + crits / 2, 2);
}

export function rollCrits(chance: number, rng: () => number): number {
  const guaranteed = Math.floor(chance);
  const extra = rng() < chance - guaranteed ? 1 : 0;
  return guaranteed + extra;
}

export function capBonus(copies: number): number {
  let bonus = 0;
  for (let k = 1; k <= copies; k++) bonus += Math.max(2, 11 - k);
  return bonus;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}
