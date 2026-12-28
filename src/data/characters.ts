import type { StatId } from "../math";

export type CharVerb =
  | "none"
  | "gamba"
  | "flex"
  | "float"
  | "climb"
  | "charge"
  | "mark"
  | "plague"
  | "dodgeExecute"
  | "hoarder"
  | "goldScale"
  | "speedScale"
  | "frozenScale"
  | "bulwark"
  | "lowHp";

export type CharacterDef = {
  id: string;
  name: string;
  startWeapon: string;
  deltas: Partial<Record<StatId, { flat?: number; pct?: number }>>;
  passive: { stat?: StatId; flat?: number; pct?: number; mul?: number };
  verb: CharVerb;
  unlock: string;
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: "scout",
    name: "Rook",
    startWeapon: "fireball",
    deltas: { luck: { flat: 0.15 }, evasion: { flat: 0.05 }, moveSpeed: { flat: 0.04 }, pickup: { flat: 4 }, jump: { flat: 1 } },
    passive: { stat: "luck", flat: 0.015 },
    verb: "none",
    unlock: "default",
  },
  {
    id: "warden",
    name: "Colt",
    startWeapon: "carbine",
    deltas: { maxHp: { flat: 50 }, armor: { flat: 0.15 }, moveSpeed: { flat: -0.02 } },
    passive: { stat: "armor", flat: 0.01 },
    verb: "bulwark",
    unlock: "default",
  },
  {
    id: "gambler",
    name: "Pike",
    startWeapon: "dice",
    deltas: { evasion: { flat: 0.05 }, crit: { flat: 0.05 }, pickup: { flat: 5 }, goldGain: { flat: 0.05 } },
    passive: {},
    verb: "gamba",
    unlock: "quests:100",
  },
  {
    id: "sparks",
    name: "Voss",
    startWeapon: "revolver",
    deltas: { shield: { flat: 50 }, maxHp: { flat: -60 }, moveSpeed: { flat: 0.07 }, jump: { flat: 2 }, fallReduce: { flat: 0.5 } },
    passive: { stat: "crit", flat: 0.01 },
    verb: "none",
    unlock: "map:yard:t1",
  },
  {
    id: "broker",
    name: "Keene",
    startWeapon: "bow",
    deltas: { goldGain: { flat: 0.05 }, moveSpeed: { flat: 0.075 }, jump: { flat: 3 } },
    passive: { stat: "goldGain", pct: 0.01 },
    verb: "goldScale",
    unlock: "map:yard:t2",
  },
  {
    id: "hex",
    name: "Marrow",
    startWeapon: "corrupt",
    deltas: { difficulty: { flat: 0.1 }, maxHp: { flat: 50 }, armor: { flat: 0.2 }, moveSpeed: { flat: -0.03 } },
    passive: { stat: "difficulty", flat: 0.01 },
    verb: "none",
    unlock: "map:yard:t3",
  },
  {
    id: "shade",
    name: "Nyx",
    startWeapon: "katana",
    deltas: { moveSpeed: { flat: 0.15 }, evasion: { flat: 0.05 }, jump: { flat: 2 }, fallReduce: { flat: 0.5 } },
    passive: { stat: "evasion", flat: 0.005 },
    verb: "dodgeExecute",
    unlock: "map:dune:t1",
  },
  {
    id: "leech",
    name: "Sable",
    startWeapon: "blood",
    deltas: { lifesteal: { flat: 0.05 }, evasion: { flat: 0.05 }, moveSpeed: { flat: 0.04 } },
    passive: { stat: "lifesteal", flat: 0.01 },
    verb: "none",
    unlock: "map:dune:t2",
  },
  {
    id: "brute",
    name: "Brakk",
    startWeapon: "axe",
    deltas: { damage: { flat: 0.1 }, maxHp: { flat: 40 }, armor: { flat: 0.05 }, moveSpeed: { flat: -0.06 }, luck: { flat: -0.01 } },
    passive: { stat: "damage", pct: 0.015 },
    verb: "none",
    unlock: "kills:shambler:15000",
  },
  {
    id: "flex",
    name: "Titan",
    startWeapon: "aura",
    deltas: { maxHp: { flat: 20 }, moveSpeed: { flat: -0.05 } },
    passive: {},
    verb: "flex",
    unlock: "tome:damage:7",
  },
  {
    id: "sprint",
    name: "Ash",
    startWeapon: "bone",
    deltas: { moveSpeed: { flat: 0.15 }, jump: { flat: 1.5 } },
    passive: { stat: "damage", pct: 0.007 },
    verb: "speedScale",
    unlock: "kills:bonewalker:1000",
  },
  {
    id: "void",
    name: "Quill",
    startWeapon: "hole",
    deltas: { xpGain: { flat: 0.05 }, maxHp: { flat: 10 }, pickup: { flat: 5 } },
    passive: { stat: "xpGain", pct: 0.01 },
    verb: "none",
    unlock: "challenges:6",
  },
  {
    id: "frost",
    name: "Ilya",
    startWeapon: "frost",
    deltas: { moveSpeed: { flat: 0.075 }, evasion: { flat: 0.05 }, jump: { flat: 3 } },
    passive: { stat: "size", pct: 0.007 },
    verb: "frozenScale",
    unlock: "micro:ice:3",
  },
  {
    id: "plague",
    name: "Nox",
    startWeapon: "flask",
    deltas: { maxHp: { flat: 30 }, armor: { flat: 0.1 }, size: { flat: 0.2 }, duration: { flat: 0.2 } },
    passive: { stat: "poisonDamage", pct: 0.01 },
    verb: "plague",
    unlock: "poison:50000",
  },
  {
    id: "aegis",
    name: "Rhea",
    startWeapon: "aegis",
    deltas: { maxHp: { flat: 25 }, armor: { flat: 0.15 }, thorns: { flat: 5 } },
    passive: { stat: "thorns", flat: 2 },
    verb: "lowHp",
    unlock: "tome:thorns:9",
  },
  {
    id: "bandit",
    name: "Crow",
    startWeapon: "execute",
    deltas: { evasion: { flat: 0.1 }, moveSpeed: { flat: 0.05 } },
    passive: { stat: "attackSpeed", pct: 0.01 },
    verb: "none",
    unlock: "secret:bandit",
  },
  {
    id: "glider",
    name: "Wren",
    startWeapon: "tornado",
    deltas: { extraJumps: { flat: 1 }, jump: { flat: 2 }, moveSpeed: { flat: 0.05 } },
    passive: {},
    verb: "float",
    unlock: "tornadoAir:100",
  },
  {
    id: "marksman",
    name: "Lang",
    startWeapon: "sniper",
    deltas: { evasion: { flat: 0.1 }, pickup: { flat: 6 } },
    passive: { stat: "critDamage", pct: 0.01 },
    verb: "mark",
    unlock: "q-marksman",
  },
  {
    id: "climber",
    name: "Juno",
    startWeapon: "rang",
    deltas: { damage: { flat: 0.15 }, maxHp: { flat: 35 }, jump: { flat: 2 } },
    passive: { stat: "maxHp", flat: 2 },
    verb: "climb",
    unlock: "secret:cage",
  },
  {
    id: "reaper",
    name: "Moth",
    startWeapon: "scythe",
    deltas: { evasion: { flat: 0.15 }, moveSpeed: { flat: 0.04 } },
    passive: {},
    verb: "hoarder",
    unlock: "secret:steve",
  },
  {
    id: "arc",
    name: "Zip",
    startWeapon: "dagger",
    deltas: { moveSpeed: { flat: 0.3 }, shield: { flat: 10 }, maxHp: { flat: -30 }, fallReduce: { flat: 1 } },
    passive: { stat: "pickup", pct: 0.02 },
    verb: "charge",
    unlock: "challenges:2",
  },
];

export const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
