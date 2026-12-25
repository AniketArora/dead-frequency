import type { MapId } from "./maps";

export type ChallengeDef = {
  id: string;
  name: string;
  map: MapId;
  tier: 1 | 2 | 3;
  bonus: number;
  needs: number;
  dmg: number;
  move: number;
  size: number;
  enemy: number;
  enemyHp: number;
  enemyDmg: number;
  enemySpeed: number;
  enemySize: number;
  enemyCount: number;
  xp: number;
  gold: number;
  chestMul: number;
  timeScale: number;
  timeLimit: number;
  invert: boolean;
  fragile: boolean;
  afk: boolean;
  winOnSwarm: boolean;
  blind: boolean;
  noItems: boolean;
  noWeapons: boolean;
  noXp: boolean;
  lava: boolean;
  vault: boolean;
  slots: number;
  prev: string;
};

const C = (
  id: string,
  name: string,
  map: MapId,
  tier: 1 | 2 | 3,
  bonus: number,
  needs: number,
  extra: Partial<ChallengeDef> = {},
): ChallengeDef => ({
  id, name, map, tier, bonus, needs,
  dmg: 1, move: 1, size: 1, enemy: 1,
  enemyHp: 1, enemyDmg: 1, enemySpeed: 1, enemySize: 1, enemyCount: 1,
  xp: 1, gold: 1, chestMul: 1, timeScale: 1, timeLimit: 0,
  invert: false, fragile: false, afk: false, winOnSwarm: false, blind: false,
  noItems: false, noWeapons: false, noXp: false, lava: false, vault: false, slots: 0, prev: "",
  ...extra,
});

export const CHALLENGES: ChallengeDef[] = [
  C("yard-t1-tight", "Tight Kit", "yard", 1, 1.5, 0, { dmg: 0.8, move: 0.8, size: 0.8 }),
  C("yard-t1-clock", "Clock Run", "yard", 1, 1.5, 0, { timeLimit: 360 }),
  C("yard-t1-cheap", "Cheap Crates", "yard", 1, 1.5, 0, { chestMul: 0.04, timeScale: 5 }),
  C("yard-t1-mirror", "Mirror Stick", "yard", 1, 1.5, 0, { invert: true }),
  C("yard-t1-glass", "Glass Vest", "yard", 1, 1.6, 0, { fragile: true }),
  C("yard-t1-hold", "Hold Position", "yard", 1, 1.5, 1, { afk: true, winOnSwarm: true }),
  C("yard-t1-blackfog", "Black Fog", "yard", 1, 1.5, 1, { blind: true }),
  C("yard-t1-empty", "Empty Pockets", "yard", 1, 1.5, 1, { noItems: true }),
  C("yard-t1-hard", "Hard Contact", "yard", 1, 1.5, 1, { enemy: 1.25 }),
  C("yard-t1-clockp", "Clock Run+", "yard", 1, 2.0, 1, { timeLimit: 255, prev: "yard-t1-clock" }),
  C("yard-t1-heavier", "Heavier Dead", "yard", 1, 1.75, 2, { enemy: 1.5 }),
  C("yard-t1-nosteel", "No Steel", "yard", 1, 2.0, 2, { noWeapons: true }),
  C("yard-t1-outbreak", "Outbreak", "yard", 1, 2.0, 3, { enemy: 2 }),
  C("yard-t2-clock", "Clock Run", "yard", 2, 1.5, 0, { timeLimit: 840 }),
  C("yard-t2-hard", "Hard Contact", "yard", 2, 1.5, 0, { enemy: 1.25 }),
  C("yard-t2-glass", "Glass Vest", "yard", 2, 1.6, 0, { fragile: true }),
  C("yard-t2-heavier", "Heavier Dead", "yard", 2, 1.75, 0, { enemy: 1.5 }),
  C("yard-t2-clockp", "Clock Run+", "yard", 2, 2.0, 0, { timeLimit: 720 }),
  C("yard-t2-outbreak", "Outbreak", "yard", 2, 2.0, 0, { enemy: 2 }),
  C("yard-t3-clock", "Clock Run", "yard", 3, 1.5, 0, { timeLimit: 1800 }),
  C("yard-t3-hard", "Hard Contact", "yard", 3, 1.5, 0, { enemy: 1.25 }),
  C("yard-t3-glass", "Glass Vest", "yard", 3, 1.6, 0, { fragile: true }),
  C("yard-t3-heavier", "Heavier Dead", "yard", 3, 1.75, 0, { enemy: 1.5 }),
  C("yard-t3-clockp", "Clock Run+", "yard", 3, 2.0, 0, { timeLimit: 1560 }),
  C("yard-t3-outbreak", "Outbreak", "yard", 3, 2.0, 0, { enemy: 2 }),
  C("dune-t1-swollen", "Swollen Dead", "dune", 1, 1.5, 0, { enemyHp: 2, enemyDmg: 1.5, enemySpeed: 0.85, enemySize: 2 }),
  C("dune-t1-overcharge", "Overcharge", "dune", 1, 1.5, 0, { xp: 2, gold: 2, timeScale: 4 }),
  C("dune-t1-clock", "Clock Run", "dune", 1, 1.5, 0, { timeLimit: 360 }),
  C("dune-t1-double", "Double Wave", "dune", 1, 1.5, 0, { enemyCount: 2, enemySpeed: 1.5, xp: 0.75 }),
  C("dune-t1-burn", "Burn Grid", "dune", 1, 1.5, 0, { lava: true }),
  C("dune-t1-hard", "Hard Contact", "dune", 1, 1.5, 1, { enemy: 1.25 }),
  C("dune-t1-heavier", "Heavier Dead", "dune", 1, 1.75, 1, { enemy: 1.5 }),
  C("dune-t1-clockp", "Clock Run+", "dune", 1, 2.0, 1, { timeLimit: 255, prev: "dune-t1-clock" }),
  C("dune-t1-outbreak", "Outbreak", "dune", 1, 2.0, 1, { enemy: 2 }),
  C("dune-t2-clock", "Clock Run", "dune", 2, 1.5, 0, { timeLimit: 840 }),
  C("dune-t2-hard", "Hard Contact", "dune", 2, 1.5, 0, { enemy: 1.25 }),
  C("dune-t2-heavier", "Heavier Dead", "dune", 2, 1.75, 0, { enemy: 1.5 }),
  C("dune-t2-clockp", "Clock Run+", "dune", 2, 2.0, 0, { timeLimit: 720 }),
  C("dune-t2-outbreak", "Outbreak", "dune", 2, 2.0, 0, { enemy: 2 }),
  C("dune-t3-clock", "Clock Run", "dune", 3, 1.5, 0, { timeLimit: 1800 }),
  C("dune-t3-hard", "Hard Contact", "dune", 3, 1.5, 0, { enemy: 1.25 }),
  C("dune-t3-heavier", "Heavier Dead", "dune", 3, 1.75, 0, { enemy: 1.5 }),
  C("dune-t3-clockp", "Clock Run+", "dune", 3, 2.0, 0, { timeLimit: 1560 }),
  C("dune-t3-outbreak", "Outbreak", "dune", 3, 2.0, 0, { enemy: 2 }),
  C("fog-t3-vault", "Vault Break", "fog", 3, 1.5, 0, { vault: true, timeLimit: 240 }),
  C("fog-t3-clock", "Clock Run", "fog", 3, 1.5, 0, { timeLimit: 840 }),
  C("fog-t3-vaultp", "Vault Break+", "fog", 3, 1.5, 1, { vault: true, timeLimit: 180, prev: "fog-t3-vault" }),
  C("fog-t3-hard", "Hard Contact", "fog", 3, 1.5, 1, { enemy: 1.25 }),
  C("fog-t3-nosignal", "No Signal", "fog", 3, 2.0, 1, { noXp: true }),
  C("fog-t3-onekit", "One Kit", "fog", 3, 2.0, 1, { noItems: true, slots: 1 }),
  C("fog-t3-clockp", "Clock Run+", "fog", 3, 2.0, 1, { timeLimit: 540, prev: "fog-t3-clock" }),
  C("fog-t3-vaultpp", "Vault Break++", "fog", 3, 1.5, 2, { vault: true, timeLimit: 120, prev: "fog-t3-vaultp" }),
  C("fog-t3-heavier", "Heavier Dead", "fog", 3, 1.75, 2, { enemy: 1.5, prev: "fog-t3-hard" }),
  C("fog-t3-vaultppp", "Vault Break+++", "fog", 3, 1.5, 3, { vault: true, timeLimit: 90, prev: "fog-t3-vaultpp" }),
  C("fog-t3-outbreak", "Outbreak", "fog", 3, 2.0, 3, { enemy: 2, prev: "fog-t3-heavier" }),
];
export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));
