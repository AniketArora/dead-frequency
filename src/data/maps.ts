export type MapId = "yard" | "dune" | "fog";

export type EnemyDef = {
  id: string;
  name: string;
  hp: number;
  dmg: number;
  speed: number;
  credits: number;
  flying: boolean;
  elite: boolean;
  executable: boolean;
  kb: number;
  fromSec: number;
};

export type MapDef = {
  id: MapId;
  name: string;
  stages: number;
  timers: number[];
  chestMul: number;
  shrineSlots: number;
  charges: number;
  greeds: number;
  pots: number;
  silverPots: number;
  pumpkins: boolean;
  fog: number;
  ground: number;
  sky: number;
  enemies: EnemyDef[];
  miniboss: string[];
  boss: { name: string; hp: number[]; dmg: number };
  stageBoss: { name: string; hp: number[]; dmg: number[]; speed: number[] };
  unlock: string;
};

const E = (
  id: string,
  name: string,
  hp: number,
  dmg: number,
  speed: number,
  credits: number,
  fromSec: number,
  extra: Partial<EnemyDef> = {},
): EnemyDef => ({
  id,
  name,
  hp,
  dmg,
  speed,
  credits,
  flying: extra.flying ?? false,
  elite: extra.elite ?? true,
  executable: extra.executable ?? true,
  kb: extra.kb ?? 0,
  fromSec,
});

export const MAPS: MapDef[] = [
  {
    id: "yard",
    name: "Blackout Yard",
    stages: 3,
    timers: [600, 540, 480],
    chestMul: 1,
    shrineSlots: 14,
    charges: 15,
    greeds: 8,
    pots: 55,
    silverPots: 7,
    pumpkins: false,
    fog: 0x101612,
    ground: 0x3a3a30,
    sky: 0x06080a,
    miniboss: ["golem", "brute"],
    boss: { name: "Containment Chief", hp: [9000, 8000, 10000], dmg: 40 },
    stageBoss: { name: "Yard Warden", hp: [9000, 8000, 10000], dmg: [40, 40, 22], speed: [7, 7, 3] },
    unlock: "default",
    enemies: [
      E("shambler", "Shambler", 7, 15, 5, 1, 0),
      E("runner", "Runner", 6, 8, 6.5, 0.75, 0),
      E("crawler", "Crawler", 10, 15, 6.5, 1, 0, { flying: true }),
      E("bloater", "Bloater", 18, 30, 6, 1.5, 0),
      E("bonewalker", "Bonewalker", 20, 20, 5.5, 1, 0),
      E("ghoul", "Ghoul", 9, 12, 9, 1, 0),
      E("brute", "Yard Brute", 15, 25, 5.5, 1.25, 0),
      E("husk", "Husk", 20, 20, 5, 1.5, 90, { kb: 1 }),
      E("plated", "Plated Dead", 30, 25, 4, 1.5, 90),
      E("tank", "Riot Corpse", 40, 30, 5, 2, 180, { kb: 1 }),
    ],
  },
  {
    id: "dune",
    name: "Dust Relay",
    stages: 3,
    timers: [600, 540, 480],
    chestMul: 1,
    shrineSlots: 14,
    charges: 15,
    greeds: 8,
    pots: 55,
    silverPots: 7,
    pumpkins: false,
    fog: 0x241c12,
    ground: 0x6a5430,
    sky: 0x0c0906,
    miniboss: ["sandgolem", "scorp"],
    boss: { name: "Sand Pharaoh", hp: [8000, 8000, 8000], dmg: 40 },
    stageBoss: { name: "Dune Marshal", hp: [8000, 8000, 8000], dmg: [40, 40, 40], speed: [7, 7, 3] },
    unlock: "dune",
    enemies: [
      E("mummy", "Wrapped Dead", 8, 13, 5.5, 1, 0),
      E("scorpion", "Ash Scorpion", 16, 20, 7, 1.2, 0),
      E("dustbone", "Dust Bone", 16, 22, 6.5, 2, 0),
      E("tumble", "Bone Roller", 7, 9, 11, 1, 0),
      E("wisp", "Sand Wisp", 8, 13, 7.5, 1, 0, { flying: true }),
      E("spitter", "Cactus Spit", 15, 30, 5, 1, 0),
      E("wraparmor", "Plated Wrap", 25, 16, 4.5, 3, 90),
      E("mummyTank", "Tomb Tank", 45, 30, 5, 2, 180, { kb: 1 }),
      E("midsorp", "Ridge Scorpion", 30, 30, 6.5, 1.1, 180),
      E("ancient", "Ancient Wrap", 70, 40, 5, 2.5, 360, { kb: 1 }),
    ],
  },
  {
    id: "fog",
    name: "Fog Cemetery",
    stages: 1,
    timers: [960],
    chestMul: 1.5,
    shrineSlots: 28,
    charges: 22,
    greeds: 12,
    pots: 105,
    silverPots: 14,
    pumpkins: true,
    fog: 0x141c22,
    ground: 0x343e44,
    sky: 0x070b0e,
    miniboss: ["ghostham", "calcium"],
    boss: { name: "The Broadcast", hp: [11000, 10000, 12000], dmg: 40 },
    stageBoss: { name: "Fog Warden", hp: [9000], dmg: [40], speed: [7] },
    unlock: "fog",
    enemies: [
      E("ghost", "Pale Ghost", 10, 10, 6, 1, 0, { flying: true }),
      E("head", "Lost Head", 12, 8, 7, 1, 0, { flying: true }),
      E("zombie", "Grave Dead", 12, 20, 6.5, 1, 0),
      E("bonewalker", "Bonewalker", 20, 20, 5.5, 1, 0),
      E("ghoul", "Ghoul", 9, 12, 9, 1, 0),
      E("plated", "Plated Dead", 30, 25, 4, 1.5, 90),
      E("greater", "Black Ghost", 20, 13, 7, 1.5, 180, { flying: true, kb: 1 }),
      E("purple", "Violet Ghost", 40, 20, 8, 1.5, 420, { flying: true, executable: false, kb: 5 }),
      E("red", "Red Ghost", 100, 30, 10, 1.5, 720, { flying: true, executable: false, kb: 50 }),
    ],
  },
];

export const MAP_BY_ID = Object.fromEntries(MAPS.map((m) => [m.id, m])) as Record<MapId, MapDef>;

/** Stages in a run: one per tier, except the cemetery's single long night. */
export const stagesIn = (map: MapId, tier: number) => Math.min(tier, MAP_BY_ID[map].stages);

export function stageBossOf(map: MapId, stage: number): { name: string; hp: number; dmg: number; speed: number } {
  const def = MAP_BY_ID[map].stageBoss;
  const i = Math.max(0, Math.min(def.hp.length - 1, stage - 1));
  return { name: def.name, hp: def.hp[i], dmg: def.dmg[i], speed: def.speed[i] };
}

export const SWARM_GHOSTS = [
  { id: "ghost", hp: 10, dmg: 10, speed: 6, executable: true, kb: 0, from: 0, elite: true },
  { id: "greater", hp: 20, dmg: 13, speed: 7, executable: true, kb: 1, from: 60, elite: true },
  { id: "purple", hp: 40, dmg: 20, speed: 8, executable: false, kb: 5, from: 360, elite: true },
  { id: "red", hp: 100, dmg: 30, speed: 10, executable: false, kb: 50, from: 720, elite: true },
];

export type StageEvent =
  | { at: number; dur: number; kind: "mini" }
  | { at: number; dur: number; kind: "swarm"; enemy: string };

export const STAGE_EVENTS: Record<MapId, StageEvent[][]> = {
  yard: [
    [
      { at: 180, dur: 30, kind: "mini" },
      { at: 240, dur: 30, kind: "swarm", enemy: "shambler" },
      { at: 420, dur: 30, kind: "swarm", enemy: "brute" },
      { at: 480, dur: 30, kind: "mini" },
    ],
    [
      { at: 120, dur: 15, kind: "mini" },
      { at: 180, dur: 30, kind: "swarm", enemy: "shambler" },
      { at: 360, dur: 30, kind: "swarm", enemy: "brute" },
      { at: 420, dur: 45, kind: "mini" },
    ],
    [
      { at: 90, dur: 30, kind: "mini" },
      { at: 150, dur: 30, kind: "swarm", enemy: "shambler" },
      { at: 240, dur: 30, kind: "swarm", enemy: "brute" },
      { at: 300, dur: 45, kind: "mini" },
    ],
  ],
  dune: [
    [
      { at: 180, dur: 30, kind: "mini" },
      { at: 240, dur: 30, kind: "swarm", enemy: "mummy" },
      { at: 420, dur: 30, kind: "swarm", enemy: "scorpion" },
      { at: 480, dur: 60, kind: "mini" },
    ],
    [
      { at: 120, dur: 30, kind: "mini" },
      { at: 180, dur: 30, kind: "swarm", enemy: "mummy" },
      { at: 360, dur: 30, kind: "swarm", enemy: "scorpion" },
      { at: 420, dur: 30, kind: "mini" },
    ],
    [
      { at: 90, dur: 30, kind: "mini" },
      { at: 150, dur: 30, kind: "swarm", enemy: "mummy" },
      { at: 240, dur: 30, kind: "swarm", enemy: "scorpion" },
      { at: 300, dur: 30, kind: "mini" },
    ],
  ],
  fog: [
    [
      { at: 180, dur: 30, kind: "mini" },
      { at: 240, dur: 30, kind: "swarm", enemy: "ghost" },
      { at: 420, dur: 30, kind: "mini" },
      { at: 480, dur: 30, kind: "swarm", enemy: "greater" },
      { at: 600, dur: 30, kind: "mini" },
      { at: 660, dur: 30, kind: "swarm", enemy: "purple" },
      { at: 780, dur: 30, kind: "mini" },
      { at: 840, dur: 30, kind: "swarm", enemy: "red" },
    ],
  ],
};

export const MINIBOSS: Record<string, { name: string; hp: number; dmg: number; speed: number; kb: number; flying?: boolean; elite: boolean }> = {
  golem: { name: "Siege Trooper", hp: 250, dmg: 40, speed: 6, kb: 4, elite: true },
  brute: { name: "Yard Brute", hp: 250, dmg: 40, speed: 6, kb: 3, elite: true },
  sandgolem: { name: "Breach Trooper", hp: 250, dmg: 40, speed: 6, kb: 4, elite: true },
  scorp: { name: "Ridge Queen", hp: 250, dmg: 35, speed: 7, kb: 3.5, elite: true },
  ghostham: { name: "Shroud Mother", hp: 320, dmg: 45, speed: 6.5, kb: 3, flying: true, elite: false },
  calcium: { name: "Ash Father", hp: 320, dmg: 40, speed: 8, kb: 4, elite: true },
};
