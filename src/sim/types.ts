import type { OfferRarity, StatId, Bracket } from "../math";
import type { MapId } from "../data/maps";

export type WeaponInst = {
  id: string;
  level: number;
  dmg: number;
  size: number;
  proj: number;
  kb: number;
  dur: number;
  spd: number;
  bounce: number;
  crit: number;
  critDmg: number;
  cd: number;
  diceCrit: number;
  bloodHp: number;
};

export type TomeInst = { id: string; level: number };

export type Enemy = {
  id: number;
  kind: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  r: number;
  flying: boolean;
  elite: boolean;
  executable: boolean;
  kb: number;
  boss: boolean;
  miniboss: boolean;
  poison: number;
  poisonT: number;
  poisonTicks: number;
  poisonAcc: number;
  burnT: number;
  burnTicks: number;
  burnAcc: number;
  burnSrc: string;
  freezeT: number;
  stunT: number;
  mark: number;
  blood: number;
  cursed: number;
  airborne: number;
  hitCd: number;
  zoneCd: Record<string, number>;
  zoneCrit: Record<string, number>;
  zoneFork: Record<string, number>;
  attackCd: number;
  specGap: number;
  specCd: number;
  atkCd: Record<string, number>;
  challenge: boolean;
  ally: boolean;
  life: number;
  dead: boolean;
  locks: number;
};

export type Shot = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  dmg: number;
  r: number;
  pierce: number;
  bounce: number;
  kb: number;
  weapon: string;
  proc: number;
  homing: boolean;
  returning: boolean;
  explode: number;
  hit: number[];
};

export type Zone = {
  id?: number;
  x: number;
  z: number;
  r: number;
  life: number;
  dmg: number;
  kind: "fire" | "poison" | "mine" | "hole" | "orbit" | "hazard" | "tornado" | "lift" | "lamp" | "cone" | "beam";
  weapon: string;
  proc: number;
  ang?: number;
  spd?: number;
  arm?: number;
  chase?: number;
  once?: boolean;
  pulse?: boolean;
  struck?: boolean;
};

export type Pickup = {
  x: number;
  z: number;
  kind: "xp" | "gold" | "power" | "borgar";
  value: number;
  power?: string;
};

export type Bolt = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  dmg: number;
  life: number;
};

export type Interact =
  | { kind: "chest"; x: number; z: number; free: boolean; vault?: boolean }
  | { kind: "pot"; x: number; z: number; big: boolean; silver: boolean; pumpkin: boolean; vault: boolean }
  | { kind: "charge"; x: number; z: number; charge: number; used: boolean }
  | { kind: "greed"; x: number; z: number; used: boolean }
  | { kind: "moai"; x: number; z: number; used: boolean }
  | { kind: "curse"; x: number; z: number; used: boolean }
  | { kind: "magnet"; x: number; z: number; used: boolean }
  | { kind: "challenge"; x: number; z: number; used: boolean }
  | { kind: "balance"; x: number; z: number; used: boolean }
  | { kind: "grave"; x: number; z: number; used: boolean }
  | { kind: "coffin"; x: number; z: number; used: boolean; idx: number }
  | { kind: "micro"; x: number; z: number; rarity: "common" | "rare" | "epic" | "legendary"; uses: number }
  | { kind: "vendor"; x: number; z: number; rarity: "common" | "rare" | "epic" | "legendary"; stock: string[] }
  | { kind: "portal"; x: number; z: number }
  | { kind: "secret"; x: number; z: number; id: string; used: boolean }
  | { kind: "crypt"; x: number; z: number; used: boolean }
  | { kind: "cryptexit"; x: number; z: number }
  | { kind: "cryptkey"; x: number; z: number }
  | { kind: "egg"; x: number; z: number; used: boolean }
  | { kind: "boom"; x: number; z: number; used: boolean }
  | { kind: "present"; x: number; z: number; used: boolean }
  | { kind: "tumble"; x: number; z: number; vx: number; vz: number }
  | { kind: "goldkey"; x: number; z: number }
  | { kind: "oldmask"; x: number; z: number };

export type OverlayBalance = {
  up: StatId;
  down: StatId;
};

export type Offer =
  | { kind: "newWeapon"; id: string; rarity: OfferRarity }
  | { kind: "weapon"; id: string; rarity: OfferRarity }
  | { kind: "newTome"; id: string; rarity: OfferRarity }
  | { kind: "tome"; id: string; rarity: OfferRarity };

export type Overlay =
  | { kind: "none" }
  | { kind: "level"; offers: Offer[] }
  | { kind: "chest"; item: string; rarity: string }
  | { kind: "stats"; offers: { stat: StatId; amount: number; rarity: OfferRarity; bracket: "flat" | "pct" }[] }
  | { kind: "item"; item: string }
  | { kind: "vendor"; stock: { id: string; price: number }[] }
  | { kind: "balance"; trade: OverlayBalance }
  | { kind: "pause" }
  | { kind: "dead" }
  | { kind: "won" };

export type RunPhase = "stage" | "swarm" | "bossmap";

export type GameState = {
  map: MapId;
  tier: 1 | 2 | 3;
  stage: number;
  seed: number;
  charId: string;
  stats: Record<StatId, Bracket>;
  hp: number;
  shield: number;
  level: number;
  xp: number;
  gold: number;
  silverRun: number;
  kills: number;
  weapons: WeaponInst[];
  tomes: TomeInst[];
  items: Record<string, number>;
  banned: string[];
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  jumpsLeft: number;
  enemies: Enemy[];
  shots: Shot[];
  bolts: Bolt[];
  zones: Zone[];
  pickups: Pickup[];
  interact: Interact[];
  overlay: Overlay;
  phase: RunPhase;
  stageT: number;
  runT: number;
  swarmT: number;
  swarmWait: number;
  bossCurses: number;
  chestsOpened: number;
  potsBroken: number;
  lastKillChest: number;
  lastPower: number;
  refreshUsed: number;
  skipUsed: number;
  banishUsed: number;
  nextEnemy: number;
  spawnBudget: number;
  spawnPool: string[];
  scriptFired: string[];
  minibossDeck: string[];
  firstEliteChest: boolean;
  usedItem: boolean;
  usedPower: boolean;
  usedShrine: boolean;
  noHitT: number;
  flexStacks: number;
  flexCd: number;
  charge: number;
  markCd: number;
  hoardT: number;
  hoardGap: number;
  idleT: number;
  stillDmg: number;
  powerT: Record<string, number>;
  fatalSaves: number;
  microwaveStreak: string;
  microwaveCount: number;
  clock: number;
  over: boolean;
  challenge: string | null;
  bossPhase: number;
  stageBossUp: boolean;
  saveRuns: number;
  swarmEventUntil: number;
  swarmEventEnemy: string;
  miniEventUntil: number;
  challengeFight: boolean;
  projectilesFired: number;
  lifestealHealed: number;
  bloodHits: number;
  chargesDone: number;
  chargeLeft: boolean;
  chaosStages: number;
  miniSpawnAt: number;
  bossSpawnAt: number;
  bossTookDamage: boolean;
  runTookDamage: boolean;
  chestsBought: number;
  vaultLeft: number;
  vaultOpened: boolean;
  cryptKey: boolean;
  goldKey: boolean;
  sandstormUntil: number;
  eggFrogs: number[];
  eggPacks: number[][];
  boomOn: number;
  diceUps: number;
  diceT: number;
  daggerCd: number;
  glovesCd: number;
  tickHeal: number;
  cloakStacks: number;
  scytheCharge: boolean;
  cannonFired: number;
  inVault: boolean;
  stashInteract: Interact[];
  stashEnemies: Enemy[];
  stashPx: number;
  stashPz: number;
  vaultLoot: Interact[];
  xpGained: number;
  armorBlocked: number;
  cryptT: number;
  wallSaves: number;
  killWeapons: string[];
  vendorRarity: string;
  hat: string;
  skin: string;
  finalAt: number;
  realT: number;
  carried: boolean;
  aegisLeft: number;
  aegisWait: number;
  powerShield: number;
  hurtCd: number;
  damageTome: number;
  nextZone: number;
};
