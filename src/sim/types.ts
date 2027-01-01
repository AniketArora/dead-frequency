import type { Ride } from "./expedition";
import type { OfferRarity, StatId, Bracket } from "../math";
import type { UpgradeLine } from "../data/weapons";
import type { MapId } from "../data/maps";

export type WeaponInst = {
  amp?: number;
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
  /** When it last went off, on the `realT` clock. */
  firedAt?: number;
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
  poisonTicks: number;
  poisonAcc: number;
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
  /** Seconds until a contact blow lands. Zero when the enemy is not swinging. */
  strikeT: number;
  /** Seconds until a Cactus Spit fires. Set only while it swells. */
  spitT?: number;
  /** A boss with no way round the cover, on its way over the top. */
  climbing?: boolean;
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
  /** `realT` when it entered the field. The view raises it out of the ground from here. */
  born: number;
};

export type Shot = {
  firedAt?: number;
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
  link?: number;
  linkY?: number;
  id?: number;
  x: number;
  z: number;
  r: number;
  life: number;
  dmg: number;
  kind: "fire" | "poison" | "mine" | "hole" | "orbit" | "hazard" | "tornado" | "lift" | "lamp" | "cone" | "beam" | "blast";
  weapon: string;
  proc: number;
  ang?: number;
  spd?: number;
  arm?: number;
  warning?: number;
  chase?: number;
  once?: boolean;
  pulse?: boolean;
  struck?: boolean;
  /** The enemy behind a hazard. */
  from?: string;
};

export type Pickup = {
  x: number;
  z: number;
  kind: "xp" | "gold" | "power" | "borgar";
  value: number;
  power?: string;
  /** Seconds since a magnet caught it. Below zero it is still waiting its turn to lift off. */
  drawn?: number;
};

export type Bolt = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  dmg: number;
  life: number;
  /** The kind of enemy that threw it. */
  from?: string;
};

/** A blow that lands the moment a weapon fires. No rule reads these: they are here so the view has something to draw. */
export type Strike = {
  shape: "swing" | "spin" | "blast" | "trace" | "arc" | "wave";
  weapon: string;
  /** `realT` when it landed. */
  at: number;
  /** Its place in a burst, so a volley plays out one after another. */
  turn: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  reach: number;
  /** Where an arc or a trace ends. */
  to?: { x: number; y: number; z: number };
};

/** Somebody who just died, for the view to lay down. */
/** `again` marks a final boss with phases left: he goes to ground and comes up somewhere else. */
export type Fallen = Pick<Enemy, "id" | "kind" | "x" | "y" | "z" | "elite" | "boss" | "miniboss"> & { by: string; again?: boolean };

export type Interact =
  | import("./air-access").Control
  | import("./dead-air").AirStation
  | import("./expedition").Device
  /** `keyRoll` is the Skeleton Key count this chest already refused, so standing on it cannot reroll. */
  | { kind: "chest"; x: number; z: number; free: boolean; vault?: boolean; keyRoll?: number }
  | { kind: "pot"; x: number; z: number; big: boolean; silver: boolean; pumpkin: boolean; vault: boolean }
  | { kind: "charge"; x: number; z: number; charge: number; used: boolean; golden?: boolean }
  | { kind: "greed"; x: number; z: number; used: boolean }
  | { kind: "moai"; x: number; z: number; used: boolean; mode: 0 | 1 | 2 | 3 }
  | { kind: "bossportal"; x: number; z: number; used: boolean; discovered: boolean }
  | { kind: "dgrave"; x: number; z: number; used: boolean }
  | { kind: "curse"; x: number; z: number; used: boolean }
  | { kind: "magnet"; x: number; z: number; used: boolean }
  | { kind: "challenge"; x: number; z: number; used: boolean }
  | { kind: "balance"; x: number; z: number; used: boolean }
  | { kind: "grave"; x: number; z: number; used: boolean }
  | { kind: "coffin"; x: number; z: number; used: boolean; idx: number }
  | { kind: "micro"; x: number; z: number; rarity: "common" | "rare" | "epic" | "legendary"; uses: number }
  /** Stock is rolled once when the stage is built. `spread` keeps each item's haggle fixed between visits. */
  | { kind: "vendor"; x: number; z: number; used: boolean; rarity: "common" | "rare" | "epic" | "legendary"; stock: { id: string; spread: number }[] }
  | { kind: "portal"; x: number; z: number }
  | { kind: "secret"; x: number; z: number; id: string; used: boolean }
  | { kind: "crypt"; x: number; z: number }
  | { kind: "cryptexit"; x: number; z: number; destination?: {x:number; z:number; name:string} }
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
  | { kind: "weapon"; id: string; rarity: OfferRarity; lines?: UpgradeLine[] }
  | { kind: "newTome"; id: string; rarity: OfferRarity }
  | { kind: "tome"; id: string; rarity: OfferRarity };

export type Overlay =
  | { kind: "roll"; id: string; grade: number }
  | { kind: "station"; service: "amp" | number }
  | { kind: "none" }
  | { kind: "level"; offers: Offer[] }
  | { kind: "chest"; item: string; rarity: string; pool?: string[] }
  | { kind: "stats"; offers: { stat: StatId; amount: number; rarity: OfferRarity; bracket: "flat" | "pct" }[]; golden?: boolean }
  | { kind: "item"; item: string }
  | { kind: "moai"; items: { id: string; rarity: string }[]; golden: boolean }
  /** `from` is the vendor's place in `interact`. A run is stored as plain data, so nothing in it may point at anything else in it. */
  | { kind: "vendor"; stock: { id: string; price: number }[]; from?: number }
  | { kind: "balance"; trade: OverlayBalance }
  | { kind: "pause" }
  | { kind: "dead" }
  | { kind: "won" };

export type RunPhase = "stage" | "swarm" | "bossmap";

export type GameState = {
  air?: import("./dead-air").AirRun;
  map: MapId;
  tier: 1 | 2 | 3;
  stage: number;
  seed: number;
  /** The seed the Yard's loose cover was laid out from. Runs saved before the cover moved keep the authored layout, 0. */
  cover: number;
  /**
   * The seed this stage's map was generated from. 0 keeps the authored layout: Dead Air, and runs saved
   * before maps were generated, which have no value at all.
   */
  plan?: number;
  charId: string;
  stats: Record<StatId, Bracket>;
  hp: number;
  shield: number;
  level: number;
  xp: number;
  gold: number;
  silverRun: number;
  kills: number;
  signal: number;
  impacts: { id: number; weapon: string; x: number; y: number; z: number; damage: number; crit: boolean; lethal: boolean }[];
  /** Emptied by the view as it draws them, and capped for a run nobody is watching. */
  fallen: Fallen[];
  /** Oldest first. `step` drops them once they are over. */
  strikes: Strike[];
  pulse: { x: number; z: number; at: number } | null;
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
  camYaw: number;
  lookPitch: number;
  sliding: boolean;
  /** What is left of the slide's burst, from 0 to 1, and the wait before it starts to come back. */
  slide: number;
  slideRest: number;
  airDash?: boolean;
  launched?: boolean;
  riding?: Ride;
  grounded: boolean;
  slamDive: boolean;
  diving: boolean;
  jumpBuffer: number;
  impact?: { x: number; z: number; at: number; radius: number; rebounded: boolean };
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
  /** Seconds until another Cactus Spit may start to swell. */
  spitTurn: number;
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
  /** Enemy ids per activated Challenge Shrine. Each pack pays once, when its last member is killed. */
  challengePacks: number[][];
  projectilesFired: number;
  primaryFire?: { at: number; yaw: number };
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
  stashPickups: Pickup[];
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
  frostPassive: number;
  powerShield: number;
  hurtUntil: number;
  /** What last got through: an enemy kind, "fall", "burn" or "clock". */
  hurtBy: string;
  /** Where that blow came from. Null for a fall or a fire underfoot. */
  hurtFrom: { x: number; z: number } | null;
  damageTome: number;
  nextZone: number;
  pendingLevels: number;
};
