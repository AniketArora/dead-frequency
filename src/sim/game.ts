import { CHALLENGE_BY_ID, type ChallengeDef } from "../data/challenges";
import { CHAR_BY_ID } from "../data/characters";
import { SKINS } from "../data/cosmetics";
import { ITEM_BY_ID, ITEMS } from "../data/items";
import { MAP_BY_ID, MINIBOSS, STAGE_EVENTS, SWARM_GHOSTS, type MapId } from "../data/maps";
import { CHAOS_STATS, TOME_BY_ID, TOMES } from "../data/tomes";
import { WEAPON_BY_ID, WEAPONS, type WeaponDef } from "../data/weapons";
import {
  addFlat,
  addPct,
  armorBlock,
  capBonus,
  chestPrice,
  clamp,
  diminishing,
  dist2,
  emptyStats,
  evadeChance,
  finalStat,
  mulberry32,
  mulStat,
  OFFER_MULT,
  overcritMultiplier,
  rsbGoldCost,
  rollCrits,
  luckWeight,
  rollItemRarity,
  rollOfferRarity,
  rollWeighted,
  round2,
  xpToNext,
  type OfferRarity,
  type StatId,
} from "../math";
import { addCharXp, completeQuest, grant, grantHat, grantSkin, hasUnlock, rankOf, sweepQuestMilestones, tomeSlots, weaponSlots, type SaveData } from "../save";
import type { Enemy, GameState, Interact, Offer, Pickup, Shot, WeaponInst, Zone } from "./types";

const MOVE = 8.5;
const GRAV = 28;
const WORLD = 90;

const CHARGE_STATS: StatId[] = [
  "maxHp", "regen", "shield", "thorns", "armor", "evasion",
  "size", "duration", "projSpeed", "damage", "attackSpeed",
  "lifesteal", "crit", "critDamage", "eliteDamage", "knockback", "moveSpeed",
  "quantity", "jump", "pickup", "luck", "goldGain", "xpGain",
  "powerupChance", "powerupBoost", "eliteSpawns", "difficulty", "extraJumps",
];

const BALANCE_STATS: StatId[] = [
  "maxHp", "regen", "shield", "thorns", "armor", "evasion",
  "size", "duration", "projSpeed", "damage", "attackSpeed",
  "lifesteal", "crit", "critDamage", "eliteDamage", "knockback", "moveSpeed",
  "jump", "pickup", "luck", "goldGain", "xpGain",
  "powerupChance", "powerupBoost", "fallReduce",
];

const ITEM_RANK = { common: 0, rare: 1, epic: 2, legendary: 3 } as const;

export type Input = { mx: number; mz: number; jump: boolean; slam: boolean; flex: boolean };

function S(g: GameState, id: StatId): number {
  let v = finalStat(id, g.stats[id]);
  if (id === "thorns" && g.items.spiky) v += 200 * finalStat("armor", g.stats.armor) * g.items.spiky;
  if (g.items.gasmask) {
    const poisoned = g.enemies.filter((e) => e.poison > 0 && !e.ally).length;
    if (id === "armor") v += Math.min(0.4 * g.items.gasmask, 0.005 * poisoned);
    if (id === "overheal") v += Math.min(0.25 * g.items.gasmask, 0.005 * poisoned);
  }
  return v;
}

function heal(g: GameState, amount: number, capped = true): void {
  const before = g.hp;
  const cap = capped ? S(g, "maxHp") * (1 + S(g, "overheal")) : S(g, "maxHp");
  g.hp = Math.min(cap, g.hp + amount);
  g.tickHeal += Math.max(0, g.hp - before);
}

function chal(g: GameState): ChallengeDef | null {
  return g.challenge ? CHALLENGE_BY_ID[g.challenge] ?? null : null;
}

function rollElite(g: GameState, can: boolean): boolean {
  return can && Math.random() < 0.006 * S(g, "eliteSpawns");
}

function shuffleDeck(ids: string[], rng: () => number): string[] {
  const rows = [...ids];
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows;
}

function finalBossDmg(g: GameState, base: number): number {
  return g.map === "yard" && g.bossPhase === 2 ? 22 : base;
}

function armSwarm(g: GameState): void {
  if (g.phase !== "stage" || g.swarmWait > 0) return;
  g.swarmWait = 1.5;
}

function itemOpen(g: GameState, save: SaveData, it: (typeof ITEMS)[number]): boolean {
  return (
    it.id !== "ring" &&
    (it.defaultUnlock || hasUnlock(save, `item:${it.id}`)) &&
    !save.disabledItems.includes(it.id) &&
    !g.banned.includes(it.id) &&
    (g.items[it.id] ?? 0) < it.cap
  );
}

function rollOpenRarity(g: GameState, save: SaveData, luck: number): ReturnType<typeof rollItemRarity> | null {
  const order = ["legendary", "epic", "rare", "common"] as const;
  const bases = [1.5, 6, 15, 70];
  const rows = order.flatMap((value, i) =>
    ITEMS.some((it) => it.rarity === value && itemOpen(g, save, it))
      ? [{ value, weight: luckWeight(bases[i], i, luck) }]
      : [],
  );
  return rows.length ? rollWeighted(rows, Math.random) : null;
}

function applyPoison(g: GameState, e: Enemy, stacks: number, seconds = 5 * S(g, "duration")): void {
  e.poison += stacks;
  if (seconds > e.poisonTicks * 0.5) {
    e.poisonTicks = Math.round(2 * seconds);
  }
}

function flaskTime(g: GameState): number {
  const w = g.weapons.find((row) => row.id === "flask")!;
  return Math.min(WEAPON_BY_ID.flask.durCap, w.dur * S(g, "duration"));
}

function heightAt(seed: number, x: number, z: number): number {
  return (
    Math.sin(x * 0.07 + seed) * 1.4 +
    Math.cos(z * 0.06 + seed * 0.3) * 1.2 +
    Math.sin((x + z) * 0.03) * 0.8
  );
}

function makeWeapon(id: string): WeaponInst {
  const d = WEAPON_BY_ID[id];
  return {
    id,
    level: 1,
    dmg: d.dmg,
    size: 1,
    proj: d.proj,
    kb: d.kb,
    dur: d.dur,
    spd: d.speed,
    bounce: d.bounce,
    crit: d.crit,
    critDmg: 0,
    cd: 0.2,
    diceCrit: 0,
    bloodHp: 0,
  };
}

function applyTome(g: GameState, id: string, rarity: OfferRarity): void {
  const t = TOME_BY_ID[id];
  const mul = OFFER_MULT[rarity];
  if (t.stat === "chaos") {
    const stat = CHAOS_STATS[Math.floor(Math.random() * CHAOS_STATS.length)];
    applyOfferStat(g, stat, mul);
    return;
  }
  const v = round2(t.perLevel * mul);
  if (t.bracket === "flat") addFlat(g.stats, t.stat, v);
  else if (t.bracket === "pct") addPct(g.stats, t.stat, v);
  else {
    const next = g.damageTome + v;
    g.stats.damage.mul *= next / g.damageTome;
    g.damageTome = next;
  }
  if (t.stat === "maxHp") g.hp += v;
  if (t.stat === "shield") g.shield += v;
}

function applyOfferStat(g: GameState, stat: StatId, rarityMul: number): void {
  const table: Partial<Record<StatId, { n: number; how: "flat" | "pct" }>> = {
    damage: { n: 0.12, how: "pct" },
    attackSpeed: { n: 0.06, how: "pct" },
    size: { n: 0.08, how: "pct" },
    duration: { n: 0.08, how: "pct" },
    projSpeed: { n: 0.1, how: "pct" },
    critDamage: { n: 0.1, how: "pct" },
    eliteDamage: { n: 0.1, how: "pct" },
    knockback: { n: 0.1, how: "pct" },
    moveSpeed: { n: 0.08, how: "pct" },
    jump: { n: 0.1, how: "pct" },
    pickup: { n: 0.2, how: "pct" },
    goldGain: { n: 0.075, how: "pct" },
    xpGain: { n: 0.075, how: "pct" },
    maxHp: { n: 15, how: "flat" },
    regen: { n: 20, how: "flat" },
    shield: { n: 5, how: "flat" },
    thorns: { n: 5, how: "flat" },
    quantity: { n: 1, how: "flat" },
    extraJumps: { n: 1, how: "flat" },
    crit: { n: 0.05, how: "flat" },
    luck: { n: 0.05, how: "flat" },
    armor: { n: 0.05, how: "flat" },
    evasion: { n: 0.05, how: "flat" },
    lifesteal: { n: 0.06, how: "flat" },
    difficulty: { n: 0.08, how: "flat" },
    eliteSpawns: { n: 0.15, how: "flat" },
    powerupBoost: { n: 0.1, how: "pct" },
    powerupChance: { n: 0.05, how: "pct" },
  };
  const row = table[stat] ?? { n: 0.05, how: "flat" as const };
  const v = row.n * rarityMul;
  if (row.how === "flat") addFlat(g.stats, stat, v);
  else addPct(g.stats, stat, v);
  if (stat === "shield") g.shield += v;
  if (stat === "maxHp") g.hp += v;
}

type BossMove = {
  id: string;
  cd: number;
  mul: number;
  range: number;
  pattern: "burst" | "line" | "predict" | "circle" | "chase" | "laser" | "dash" | "volley";
  arm: number;
  life: number;
  count: number;
  radius: number;
  skipPhase?: number;
};

function bossMoves(g: GameState, e: Enemy): BossMove[] {
  const phase = e.kind === "final" ? g.bossPhase : 0;
  const wide = 2.4 + phase * 0.4;
  if (e.kind === "final" && g.map === "yard") {
    const mul = phase === 2 ? 0.85 : 1;
    const arm = phase === 0 ? 1 : phase === 1 ? 0.88 : 0.75;
    return [
      { id: "roots", cd: phase === 0 ? 15 : 13, mul, range: 0, pattern: "chase", arm, life: 2.4, count: 1, radius: wide },
      { id: "lines3", cd: 8, mul, range: 0, pattern: "line", arm, life: 1.4, count: 3, radius: wide, skipPhase: 1 },
      { id: "line1", cd: 12, mul, range: 0, pattern: "line", arm, life: 1.4, count: 1, radius: wide },
      { id: "predict", cd: 12, mul, range: 0, pattern: "predict", arm, life: 1.4, count: 1, radius: wide },
      { id: "close", cd: 10, mul, range: 15, pattern: "burst", arm, life: 1.1, count: 1, radius: 3.2 + phase * 0.4 },
    ];
  }
  if (e.kind === "final" && g.map === "dune") {
    return [
      { id: "disco", cd: 25, mul: 0.15, range: 0, pattern: "volley", arm: 0.4, life: 14.5, count: 6, radius: 1.4 },
      { id: "laser", cd: [40, 30, 45][phase] ?? 40, mul: 0.05, range: 0, pattern: "laser", arm: 0.3, life: 8, count: 1, radius: 1.2 },
      { id: "predict", cd: 15, mul: 0.75, range: 0, pattern: "predict", arm: 0.8, life: 1.2, count: 3, radius: 1.8 },
      { id: "circle", cd: 15, mul: 0.75, range: 0, pattern: "circle", arm: 0.8, life: 1.2, count: 5, radius: 1.8 },
    ];
  }
  if (e.kind === "final" && g.map === "fog") {
    return [
      { id: "dark", cd: 40, mul: 1, range: 0, pattern: "burst", arm: 6.5, life: 2, count: 1, radius: 8 },
      { id: "roots", cd: 22, mul: 0.85, range: 0, pattern: "chase", arm: 0.8, life: 2.6, count: 1, radius: 2.4 },
      { id: "spikes", cd: 22, mul: 0.8, range: 0, pattern: "volley", arm: 1.5, life: 1.4, count: 4, radius: 1.6 },
    ];
  }
  if (e.kind === "bandit") {
    return [{ id: "dash", cd: 10, mul: 0.8, range: 15, pattern: "dash", arm: 0, life: 0, count: 1, radius: 0 }];
  }
  if (e.kind === "lang") {
    return [{ id: "snipe", cd: 12, mul: 0.8, range: 0, pattern: "dash", arm: 0, life: 0, count: 1, radius: 0 }];
  }
  if (e.kind === "ghostham" || e.kind === "brute") {
    return [
      { id: "slam", cd: 5, mul: 1, range: 14, pattern: "burst", arm: 0.4, life: 1, count: 1, radius: 2.6 },
      { id: "mud", cd: 5, mul: 0.7, range: 0, pattern: "burst", arm: 0.5, life: 1.1, count: 1, radius: 2.4 },
      { id: "mudlead", cd: 5, mul: 0.7, range: 0, pattern: "predict", arm: 0.5, life: 1.1, count: 1, radius: 2.4 },
    ];
  }
  if (e.kind === "golem" || e.kind === "sandgolem") {
    return [
      { id: "stone", cd: 8, mul: 1, range: 17, pattern: "burst", arm: 0.5, life: 1, count: 1, radius: 2.8 },
      { id: "stones", cd: 16, mul: 0.75, range: 0, pattern: "chase", arm: 0.4, life: 2.2, count: 1, radius: 2.2 },
    ];
  }
  if (e.kind === "scorp") {
    return [
      { id: "spikes", cd: 16, mul: 0.8, range: 0, pattern: "volley", arm: 0.5, life: 1.1, count: 4, radius: 1.5 },
      { id: "predict", cd: 12, mul: 1, range: 0, pattern: "predict", arm: 0.5, life: 1.1, count: 2, radius: 1.6 },
      { id: "hitscan", cd: 12, mul: 0.8, range: 0, pattern: "dash", arm: 0, life: 0, count: 1, radius: 0 },
    ];
  }
  if (e.kind === "calcium") {
    return [
      { id: "predict", cd: 15, mul: 0.75, range: 0, pattern: "predict", arm: 0.7, life: 1.2, count: 3, radius: 1.8 },
      { id: "circle", cd: 15, mul: 0.75, range: 0, pattern: "circle", arm: 0.7, life: 1.2, count: 5, radius: 1.8 },
      { id: "laser", cd: 40, mul: 0.05, range: 0, pattern: "laser", arm: 0.3, life: 8, count: 1, radius: 1.2 },
    ];
  }
  if (e.kind === "coffin") return [];
  return [{ id: "slam", cd: 5, mul: 0.8, range: 0, pattern: "burst", arm: 0.4, life: 1, count: 1, radius: 2.6 }];
}

function placeHazard(
  g: GameState,
  x: number,
  z: number,
  r: number,
  dmg: number,
  life: number,
  arm: number,
  chase = 0,
  pulse = false,
): void {
  g.zones.push({
    x,
    z,
    r,
    life: life + arm,
    dmg,
    kind: "hazard",
    weapon: "hazard",
    proc: 0,
    arm,
    chase,
    once: !pulse,
    pulse,
  });
}

function fireBossMove(g: GameState, e: Enemy, move: BossMove, save: SaveData): void {
  const dmg = e.dmg * move.mul;
  if (move.pattern === "dash") {
    hurtPlayer(g, dmg, true, save);
    return;
  }
  if (move.pattern === "burst") {
    placeHazard(g, g.px, g.pz, move.radius, dmg, move.life, move.arm);
    return;
  }
  if (move.pattern === "predict") {
    for (let i = 0; i < move.count; i++) {
      const lead = 0.8 + i * 0.15;
      placeHazard(g, g.px + g.vx * lead, g.pz + g.vz * lead, move.radius, dmg, move.life, move.arm);
    }
    return;
  }
  if (move.pattern === "line") {
    const dx = g.px - e.x;
    const dz = g.pz - e.z;
    const len = Math.hypot(dx, dz) || 1;
    for (let i = 1; i <= move.count; i++) {
      placeHazard(g, e.x + (dx / len) * i * 3.2, e.z + (dz / len) * i * 3.2, move.radius, dmg, move.life, move.arm);
    }
    return;
  }
  if (move.pattern === "circle") {
    for (let i = 0; i < move.count; i++) {
      const a = (i / move.count) * Math.PI * 2;
      placeHazard(g, g.px + Math.cos(a) * 4, g.pz + Math.sin(a) * 4, move.radius, dmg, move.life, move.arm);
    }
    return;
  }
  if (move.pattern === "chase" || move.pattern === "laser") {
    placeHazard(g, e.x, e.z, move.radius, dmg, move.life, move.arm, move.pattern === "laser" ? 18 : 7, move.pattern === "laser");
    return;
  }
  for (let i = 0; i < move.count; i++) {
    const a = (i / move.count) * Math.PI * 2 + Math.random();
    const dist = 2 + Math.random() * 3;
    placeHazard(
      g,
      g.px + Math.cos(a) * dist,
      g.pz + Math.sin(a) * dist,
      move.radius,
      dmg,
      move.life,
      move.arm,
      0,
      move.id === "disco",
    );
  }
}

function bossSpecial(g: GameState, e: Enemy, save: SaveData): void {
  const d = Math.hypot(g.px - e.x, g.pz - e.z);
  const phase = e.kind === "final" ? g.bossPhase : 0;
  const gap =
    e.kind === "final"
      ? g.map === "yard"
        ? [3, 2.5, 2.25][phase] ?? 2.25
        : g.map === "dune"
          ? [7, 4.2, 2.5][phase] ?? 2.5
          : 4
      : 2.5;
  const moves = bossMoves(g, e);
  const ready = moves.filter(
    (move) => (e.atkCd[move.id] ?? 0) <= 0 && (move.range <= 0 || d <= move.range) && move.skipPhase !== phase,
  );
  const move = ready[0];
  if (!move) {
    const wait = moves.reduce((best, row) => Math.min(best, e.atkCd[row.id] ?? 0), gap);
    e.specGap = Math.max(0.05, wait);
    return;
  }
  fireBossMove(g, e, move, save);
  e.atkCd[move.id] = Math.max(e.atkCd[move.id] ?? 0, 0) + move.cd;
  e.specGap = Math.max(e.specGap, 0) + (move.pattern === "laser" ? move.life + 5 : gap);
}

function nearest(g: GameState, x: number, z: number, max = 40): Enemy | null {
  let best: Enemy | null = null;
  let bd = max * max;
  for (const e of g.enemies) {
    if (e.ally) continue;
    const d = dist2(x, z, e.x, e.z);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

function spawnEnemy(
  g: GameState,
  kind: string,
  hp: number,
  dmg: number,
  speed: number,
  extra: Partial<Enemy> = {},
): void {
  const ang = Math.random() * Math.PI * 2;
  const dist = g.inVault ? 6 + Math.random() * 4 : 16 + Math.random() * 12;
  const edge = g.inVault ? 14 : WORLD;
  const x = clamp(g.px + Math.cos(ang) * dist, -edge, edge);
  const z = clamp(g.pz + Math.sin(ang) * dist, -edge, edge);
  g.enemies.push({
    id: g.nextEnemy++,
    kind,
    x,
    y: terrainY(g, x, z) + (extra.flying ? 1.4 : 0),
    z,
    hp,
    maxHp: hp,
    dmg,
    speed: extra.ally ? speed : speed * (chal(g)?.enemy ?? 1) * (chal(g)?.enemySpeed ?? 1),
    r: extra.boss ? 2.2 : extra.miniboss ? 1.4 : 0.55,
    flying: extra.flying ?? false,
    elite: extra.elite ?? false,
    executable: extra.executable ?? true,
    kb: extra.kb ?? 0,
    boss: extra.boss ?? false,
    miniboss: extra.miniboss ?? false,
    poison: 0,
    poisonTicks: 0,
    poisonAcc: 0,
    burnTicks: 0,
    burnAcc: 0,
    burnSrc: "",
    freezeT: 0,
    stunT: 0,
    mark: 0,
    blood: 0,
    cursed: 0,
    airborne: 0,
    hitCd: 0,
    zoneCd: {},
    zoneCrit: {},
    zoneFork: {},
    attackCd: 2,
    specGap: 0,
    specCd: 4,
    atkCd: kind === "final" && g.map === "fog" ? { dark: 15 } : {},
    challenge: extra.challenge ?? false,
    ally: extra.ally ?? false,
    life: extra.life ?? 0,
    dead: false,
    locks: 0,
  });
  if (chal(g)?.enemySize) {
    const last = g.enemies[g.enemies.length - 1];
    last.r *= chal(g)!.enemySize;
  }
}

function scaleHp(g: GameState, base: number, elite: boolean, boss: boolean, challenge: boolean, swarmSpawn = false): number {
  const map = MAP_BY_ID[g.map];
  const tier = g.map === "fog" ? 3 : g.tier;
  const tierMul = tier === 1 ? 0.8 : tier === 2 ? 0.95 : 1.05;
  const c = chal(g);
  const timeScale = c?.timeScale ?? 1;
  const minutes = (g.runT / 60) * timeScale;
  const swarmMin = swarming(g) ? g.swarmT / 60 : 0;
  const stageIdx = g.stage;
  const stageTerm =
    stageIdx <= 1 ? 0 : stageIdx === 2 ? 27 * (1 + 0.45 * S(g, "difficulty")) : 145 * (1 + 0.45 * S(g, "difficulty"));
  let type = 1;
  if (elite) type *= 10;
  if (challenge) type *= elite ? 15 / 10 : 7;
  if (boss) type *= (g.stage === 2 ? 2.5 : g.stage >= 3 ? 5 : 1) * (1 + 0.16 * g.bossCurses);
  const swarm = swarming(g) ? Math.pow(4, swarmMin) - 1 : 0;
  const swarmExtra = swarmSpawn ? 1.3 : 1;
  return (
    base *
    tierMul *
    (1 + minutes * 0.1 + swarm + stageTerm + 1.1 * S(g, "difficulty")) *
    type *
    swarmExtra *
    (c?.enemy ?? 1) *
    (c?.enemyHp ?? 1)
  );
}

function scaleDmg(g: GameState, base: number, elite: boolean): number {
  const tier = g.map === "fog" ? 3 : g.tier;
  const tierMul = tier === 1 ? 0.75 : tier === 2 ? 0.95 : 1.1;
  const c = chal(g);
  const timeScale = c?.timeScale ?? 1;
  const minutes = (g.runT / 60) * timeScale;
  const swarmMin = swarming(g) ? g.swarmT / 60 : 0;
  const stageTerm = g.stage <= 1 ? 0 : g.stage === 2 ? 2 : 4;
  const swarm = swarming(g) ? Math.pow(2, swarmMin) - 1 : 0;
  return (
    base *
    tierMul *
    (1 + 0.028 * minutes + swarm + stageTerm + S(g, "difficulty")) *
    (elite ? 1.5 : 1) *
    (c?.enemy ?? 1) *
    (c?.enemyDmg ?? 1)
  );
}

function placeWorld(g: GameState, rng: () => number): void {
  const map = MAP_BY_ID[g.map];
  const c = chal(g);
  g.boomOn = 0;
  const chests = c?.noItems ? 0 : Math.round(46 * map.chestMul);
  const spot = () => {
    const a = rng() * Math.PI * 2;
    const d = 8 + rng() * 70;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d };
  };
  const addPot = (big: boolean, silver: boolean, pumpkin: boolean) => {
    const p = spot();
    g.interact.push({ kind: "pot", x: p.x, z: p.z, big, silver, pumpkin, vault: false });
  };
  for (let i = 0; i < chests; i++) {
    const p = spot();
    g.interact.push({ kind: "chest", x: p.x, z: p.z, free: false });
  }
  if (map.pumpkins) {
    for (let i = 0; i < 75; i++) addPot(false, false, true);
    for (let i = 0; i < 30; i++) addPot(true, false, true);
    for (let i = 0; i < 12; i++) addPot(false, true, false);
    for (let i = 0; i < 2; i++) addPot(true, true, false);
  } else {
    for (let i = 0; i < 40; i++) addPot(false, false, false);
    for (let i = 0; i < 15; i++) addPot(true, false, false);
    for (let i = 0; i < 6; i++) addPot(false, true, false);
    addPot(true, true, false);
    if (g.stage > 1) {
      for (let n = 0; n < (g.items.pumpkin ?? 0); n++) {
        for (let i = 0; i < 8; i++) addPot(false, false, false);
        addPot(true, false, false);
        addPot(true, false, false);
      }
    }
  }
  const extraCharges = g.stage > 1 ? 2 * (g.items.beacon ?? 0) : 0;
  g.chargesDone = 0;
  g.chargeLeft = false;
  for (let i = 0; i < map.charges + extraCharges; i++) {
    const p = spot();
    g.interact.push({ kind: "charge", x: p.x, z: p.z, charge: 0, used: false });
  }
  for (let i = 0; i < map.greeds; i++) {
    const p = spot();
    g.interact.push({ kind: "greed", x: p.x, z: p.z, used: false });
  }
  const types: Interact["kind"][] =
    g.map === "fog"
      ? ["vendor", "moai", "curse", "magnet", "challenge", "balance"]
      : ["vendor", "moai", "curse", "magnet", "challenge"];
  const allowed = g.saveRuns <= 2 ? types.filter((t) => t !== "curse") : types;
  for (let i = 0; i < map.shrineSlots; i++) {
    const p = spot();
    const t = allowed[Math.floor(rng() * allowed.length)];
    if (t === "vendor") {
      const roll = rng();
      const rarity = roll < 0.533 ? "common" : roll < 0.8 ? "rare" : roll < 0.933 ? "epic" : "legendary";
      g.interact.push({ kind: "vendor", x: p.x, z: p.z, rarity, stock: [] });
    } else if (t === "moai") g.interact.push({ kind: "moai", x: p.x, z: p.z, used: false });
    else if (t === "curse") g.interact.push({ kind: "curse", x: p.x, z: p.z, used: false });
    else if (t === "magnet") g.interact.push({ kind: "magnet", x: p.x, z: p.z, used: false });
    else if (t === "challenge") g.interact.push({ kind: "challenge", x: p.x, z: p.z, used: false });
    else g.interact.push({ kind: "balance", x: p.x, z: p.z, used: false });
  }
  const micros = g.map === "fog" ? [4, 6, 8][Math.floor(rng() * 3)] : rng() < 0.5 ? 1 : 2;
  for (let i = 0; i < micros; i++) {
    const p = spot();
    const roll = rng();
    const rarity = roll < 0.75 ? "common" : roll < 0.9 ? "rare" : roll < 0.975 ? "epic" : "legendary";
    const uses = rarity === "common" ? 3 : rarity === "legendary" ? 1 : 2;
    g.interact.push({ kind: "micro", x: p.x, z: p.z, rarity, uses });
  }
  if (g.map === "fog") {
    for (let i = 0; i < 22; i++) {
      const p = spot();
      g.interact.push({ kind: "grave", x: p.x, z: p.z, used: false });
    }
    for (let i = 0; i < 4; i++) {
      const p = spot();
      g.interact.push({ kind: "coffin", x: p.x, z: p.z, used: false, idx: i });
    }
    const key = spot();
    g.interact.push({ kind: "cryptkey", x: key.x, z: key.z });
    g.interact.push({ kind: "crypt", x: 8, z: -6, used: false });
    g.interact.push({ kind: "oldmask", x: -24, z: 18 });
  }
  if (g.map === "yard") {
    g.interact.push({ kind: "secret", x: 22, z: -18, id: "disc", used: false });
    g.interact.push({ kind: "goldkey", x: -18, z: 8 });
    g.interact.push({ kind: "secret", x: -30, z: 24, id: "cage", used: false });
    g.interact.push({ kind: "present", x: 28, z: 16, used: false });
    for (let i = 0; i < 3; i++) {
      const p = spot();
      g.interact.push({ kind: "boom", x: p.x, z: p.z, used: false });
    }
    g.interact.push({ kind: "secret", x: -14, z: -32, id: "lang", used: false });
  }
  if (g.map === "dune") {
    g.interact.push({ kind: "secret", x: -20, z: -28, id: "bandit", used: false });
    g.interact.push({ kind: "secret", x: 34, z: 10, id: "statue", used: false });
    for (let i = 0; i < 6; i++) {
      const p = spot();
      g.interact.push({ kind: "tumble", x: p.x, z: p.z, vx: (rng() - 0.5) * 8, vz: (rng() - 0.5) * 8 });
    }
    g.interact.push({ kind: "secret", x: 18, z: -36, id: "dgrave", used: false });
    for (let i = 0; i < 4; i++) {
      const p = spot();
      g.zones.push({
        x: p.x,
        z: p.z,
        r: 3.2,
        life: 1e9,
        dmg: 0,
        kind: "lift",
        weapon: "wind",
        proc: 0,
        ang: rng() * Math.PI * 2,
      });
    }
  }
  for (let i = 0; i < 2; i++) {
    const p = spot();
    g.interact.push({ kind: "egg", x: p.x, z: p.z, used: false });
  }
  g.interact.push({ kind: "secret", x: 40, z: 40, id: "steve", used: false });
}

export function startRun(opts: {
  map: MapId;
  tier: 1 | 2 | 3;
  charId: string;
  save: SaveData;
  clock: number;
  seed?: number;
  challenge?: string | null;
}): GameState {
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9);
  const rng = mulberry32(seed);
  const ch = CHAR_BY_ID[opts.charId];
  const picked = opts.challenge ?? null;
  const chalDef = picked ? CHALLENGE_BY_ID[picked] : null;
  const challenge =
    chalDef && chalDef.map === opts.map && (opts.map === "fog" || chalDef.tier === opts.tier) ? picked : null;
  const stats = emptyStats();
  for (const [k, v] of Object.entries(ch.deltas)) {
    const id = k as StatId;
    if (v.flat) addFlat(stats, id, v.flat);
    if (v.pct) addPct(stats, id, v.pct);
  }
  const g: GameState = {
    map: opts.map,
    tier: opts.tier,
    stage: 1,
    seed,
    charId: opts.charId,
    stats,
    hp: finalStat("maxHp", stats.maxHp),
    shield: finalStat("shield", stats.shield),
    level: 1,
    xp: 0,
    gold: 0,
    silverRun: 0,
    kills: 0,
    weapons: [makeWeapon(ch.startWeapon)],
    tomes: [],
    items: {},
    banned: [],
    px: 0,
    py: 1,
    pz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    grounded: true,
    jumpsLeft: 0,
    enemies: [],
    shots: [],
    bolts: [],
    zones: [],
    pickups: [],
    interact: [],
    overlay: { kind: "none" },
    phase: "stage",
    stageT: 0,
    runT: 0,
    swarmT: 0,
    bossCurses: 0,
    chestsOpened: 0,
    potsBroken: 0,
    lastKillChest: 0,
    lastPower: 0,
    refreshUsed: 0,
    skipUsed: 0,
    banishUsed: 0,
    nextEnemy: 1,
    spawnBudget: 0,
    spawnPool: [MAP_BY_ID[opts.map].enemies[0].id],
    scriptFired: [],
    minibossDeck: shuffleDeck(MAP_BY_ID[opts.map].miniboss, rng),
    swarmWait: 0,
    firstEliteChest: false,
    usedItem: false,
    usedPower: false,
    usedShrine: false,
    noHitT: 0,
    flexStacks: 0,
    flexCd: 0,
    charge: 0,
    markCd: 8,
    hoardT: 0,
    hoardGap: 60,
    idleT: 0,
    stillDmg: 0,
    powerT: {},
    fatalSaves: 0,
    microwaveStreak: "",
    microwaveCount: 0,
    clock: opts.clock,
    over: false,
    challenge,
    bossPhase: 0,
    stageBossUp: false,
    saveRuns: opts.save.runs,
    swarmEventUntil: 0,
    swarmEventEnemy: "",
    miniEventUntil: 0,
    challengeFight: false,
    projectilesFired: 0,
    lifestealHealed: 0,
    bloodHits: 0,
    chargesDone: 0,
    chargeLeft: false,
    chaosStages: 0,
    miniSpawnAt: 0,
    bossSpawnAt: 0,
    bossTookDamage: false,
    runTookDamage: false,
    chestsBought: 0,
    vaultLeft: 0,
    vaultOpened: false,
    cryptKey: false,
    goldKey: false,
    sandstormUntil: 0,
    eggFrogs: [],
    eggPacks: [],
    boomOn: 0,
    diceUps: 0,
    diceT: 0,
    daggerCd: 0,
    glovesCd: 0,
    tickHeal: 0,
    cloakStacks: 0,
    scytheCharge: false,
    cannonFired: 0,
    inVault: false,
    stashInteract: [],
    stashEnemies: [],
    stashPx: 0,
    stashPz: 0,
    vaultLoot: [],
    xpGained: 0,
    armorBlocked: 0,
    cryptT: 0,
    wallSaves: 0,
    killWeapons: [],
    vendorRarity: "",
    hat: opts.save.hat,
    skin: opts.save.skins[opts.charId] ?? "",
    finalAt: 0,
    realT: 0,
    carried: false,
    aegisLeft: 0,
    aegisWait: 0,
    frostPassive: 0,
    powerShield: 0,
    hurtUntil: 0,
    damageTome: 1,
    nextZone: 1,
  };
  const c = chal(g);
  if (c) {
    if (c.dmg !== 1) mulStat(g.stats, "damage", c.dmg);
    if (c.move !== 1) mulStat(g.stats, "moveSpeed", c.move);
    if (c.size !== 1) mulStat(g.stats, "size", c.size);
    if (c.noWeapons) g.weapons = [];
  }
  g.jumpsLeft = Math.floor(S(g, "extraJumps"));
  const plate = g.weapons.find((w) => w.id === "aegis");
  if (plate) g.aegisLeft = plate.proj + Math.floor(S(g, "quantity"));
  placeWorld(g, rng);
  if (chal(g)?.vault) {
    g.cryptKey = true;
    enterVault(g, opts.save);
  }
  void opts.save;
  return g;
}

function swarming(g: GameState): boolean {
  return g.phase === "swarm" || g.phase === "bossmap";
}

function bossLike(e: Enemy): boolean {
  return e.boss || e.miniboss;
}

function ccCap(g: GameState): number {
  const t = swarming(g) ? g.swarmT : 0;
  if (t < 1200) return 15;
  if (t >= 3000) return 0;
  return 15 * (1 - (t - 1200) / 1800);
}

function applyLock(g: GameState, e: Enemy, kind: "freeze" | "stun", dur: number): void {
  if (e.locks >= ccCap(g)) return;
  e.locks++;
  if (kind === "freeze") e.freezeT = Math.max(e.freezeT, dur);
  else e.stunT = Math.max(e.stunT, dur);
}

function hurtPlayer(g: GameState, raw: number, boss: boolean, save: SaveData, lethal = true, tick = false): void {
  if (g.overlay.kind !== "none" && g.overlay.kind !== "pause") return;
  if (!tick && g.realT + 1e-4 < g.hurtUntil) return;
  const c = chal(g);
  if (c?.fragile && lethal) {
    g.hp = 0;
    g.over = true;
    g.overlay = { kind: "dead" };
    save.deaths++;
    return;
  }
  if (!tick && Math.random() < evadeChance(S(g, "evasion"))) {
    const ch = CHAR_BY_ID[g.charId];
    if (ch.verb === "dodgeExecute") {
      const e = nearest(g, g.px, g.pz, 6);
      if (e) execute(g, e, save);
    }
    if (g.items.shroud) g.powerT.shroud = 3 + 0.5 * g.items.shroud;
    return;
  }
  if (!tick && g.items.cloak) {
    g.cloakStacks = Math.min(2 * g.items.cloak, g.cloakStacks + 1);
    g.powerT.cloak = 2;
  }
  if (!tick && g.items.mirror && (g.items.mirrorCd ?? 0) <= 0) {
    g.items.mirrorCd = Math.max(4, 8 - g.items.mirror);
    g.powerT.mirror = 0.4;
    const dirx = Math.sin(g.yaw);
    const dirz = Math.cos(g.yaw);
    for (const e of g.enemies) {
      if (e.ally || e.hp <= 0) continue;
      const dx = e.x - g.px;
      const dz = e.z - g.pz;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 8 && (dx * dirx + dz * dirz) / d > 0.4) {
        deal(g, e, (1 + 0.25 * g.items.mirror) * S(g, "damage") * 8, save, "mirror", 2, false);
      }
    }
  }
  if (g.powerT.mirror) return;
  const plate = g.weapons.find((w) => w.id === "aegis");
  if (!tick && plate && g.aegisLeft > 0) {
    g.aegisLeft--;
    g.aegisWait = 1.5 / Math.max(0.2, S(g, "attackSpeed"));
    save.counters.aegisHits = (save.counters.aegisHits ?? 0) + 1;
    if ((save.counters.aegisHits ?? 0) >= 250) completeQuest(save, "q-thorns");
    aegisShock(g, save);
    return;
  }
  let armor = armorBlock(S(g, "armor"));
  if (boss) armor *= g.phase === "bossmap" ? 0.75 : 0.5;
  const blocked = raw * armor;
  if (g.charId === "warden") {
    g.armorBlocked += blocked;
    save.counters.armorBlock = (save.counters.armorBlock ?? 0) + blocked;
    if ((save.counters.armorBlock ?? 0) >= 500) completeQuest(save, "q-aegisw");
  }
  let dmg = tick ? raw * (1 - armor) : Math.max(1, raw * (1 - armor));
  if (g.shield > 0) {
    const take = Math.min(g.shield, dmg);
    g.shield -= take;
    g.powerShield = Math.max(0, g.powerShield - take);
    dmg -= take;
  }
  if (!tick) g.hurtUntil = g.realT + 0.15;
  if (dmg <= 0) {
    g.noHitT = 0;
    return;
  }
  g.hp -= dmg;
  g.noHitT = 0;
  g.bossTookDamage = true;
  g.runTookDamage = true;
  if (!tick && g.items.gshield) g.gold += 6 * g.items.gshield * S(g, "goldGain");
  if (!tick && g.items.barrel && (g.items.barrelCd ?? 0) <= 0) {
    g.items.barrelCd = 0.25;
    for (const e of g.enemies) {
      if (dist2(g.px, g.pz, e.x, e.z) < Math.pow((7 + g.items.barrel) * S(g, "size"), 2)) {
        applyPoison(g, e, 5 * g.items.barrel);
      }
    }
  }
  if (!tick && g.items.plug) {
    let n = 0;
    for (const e of g.enemies) {
      if (n >= 6 + 4 * g.items.plug) break;
      if (e.ally || e.hp <= 0) continue;
      if (dist2(g.px, g.pz, e.x, e.z) < Math.pow(12 + 4 * S(g, "size"), 2)) {
        deal(g, e, 0.8 * S(g, "damage") * (8 + g.level), save, "lightning", 1, false);
        n++;
      }
    }
  }
  if (!tick && g.items.cactus) {
    for (let i = 0; i < 2 * g.items.cactus; i++) {
      const e = nearest(g, g.px, g.pz, 12);
      if (e) deal(g, e, 5 * g.items.cactus + S(g, "thorns"), save, "thorns", 1, false);
    }
  }
  if (g.hp <= 0) {
    if (!lethal) {
      g.hp = 1;
      return;
    }
    if ((g.items.zawarudo ?? 0) > g.fatalSaves) {
      g.fatalSaves++;
      g.hp = 1;
      g.powerT.freeze = 3;
      return;
    }
    g.hp = 0;
    g.over = true;
    g.overlay = { kind: "dead" };
    save.deaths++;
  }
  if (!tick && g.items.speedboi && g.hp > 0 && g.hp < S(g, "maxHp") * 0.5 && (g.items.speedCd ?? 0) <= 0) {
    g.powerT.speedboi = Math.min(15, 8 + 2 * g.items.speedboi);
    g.items.speedCd = 10;
  }
}

function killEnemy(g: GameState, e: Enemy, save: SaveData, weapon: string): void {
  if (e.dead) return;
  e.dead = true;
  e.hp = 0;
  if (e.kind === "bloater" && dist2(g.px, g.pz, e.x, e.z) < 16) {
    hurtPlayer(g, e.dmg, false, save);
  }
  g.kills++;
  save.kills++;
  save.counters[`k:${weapon}`] = (save.counters[`k:${weapon}`] ?? 0) + 1;
  save.counters[`c:${g.charId}`] = (save.counters[`c:${g.charId}`] ?? 0) + 1;
  save.counters[`e:${e.kind}`] = (save.counters[`e:${e.kind}`] ?? 0) + 1;
  if (!g.grounded) save.counters.air = (save.counters.air ?? 0) + 1;
  if (weapon === "tornado" && g.carried && g.map === "dune") {
    save.counters.tornadoAir = (save.counters.tornadoAir ?? 0) + 1;
    if ((save.counters.tornadoAir ?? 0) >= 100) completeQuest(save, "q-glider");
  }
  if (g.idleT > 0.4) save.counters.idle = (save.counters.idle ?? 0) + 1;
  if (weapon === "scythe" && e.elite) g.scytheCharge = true;
  if (weapon === "thorns" && e.kind === "spitter") {
    save.counters.cactus = (save.counters.cactus ?? 0) + 1;
    if ((save.counters.cactus ?? 0) >= 100) completeQuest(save, "q-cactus");
  }
  const c = chal(g);
  const xp = (e.elite ? 10 : 1) * S(g, "xpGain") * (c?.xp ?? 1);
  if (!c?.noXp) g.pickups.push({ x: e.x, z: e.z, kind: "xp", value: xp });
  g.pickups.push({
    x: e.x + 0.25,
    z: e.z - 0.2,
    kind: "gold",
    value: 1 * S(g, "goldGain") * (c?.gold ?? 1) * (g.powerT.stonks ? 2 * S(g, "powerupBoost") : 1),
  });
  if (g.items.echo && Math.random() < 0.15) g.pickups.push({ x: e.x + 0.4, z: e.z, kind: "xp", value: xp });
  if (g.items.goldglove) {
    const n = g.items.goldglove * 0.15;
    const guaranteed = Math.floor(n);
    g.gold += (guaranteed + (Math.random() < n - guaranteed ? 1 : 0)) * S(g, "goldGain");
  }
  if (g.items.borgar && Math.random() < 0.02 + 0.01 * (g.items.borgar - 1)) {
    g.pickups.push({ x: e.x, z: e.z, kind: "borgar", value: S(g, "maxHp") * 0.08 + 10 });
  }
  if (g.items.demonsoul) {
    const cap = 1000 * g.items.demonsoul;
    const stacks = g.items.soulStacks ?? 0;
    if (stacks < cap) {
      g.items.soulStacks = stacks + 1;
      addPct(g.stats, "damage", 0.001);
    }
  }
  if (g.items.bloodhp) {
    const cap = 200 * g.items.bloodhp;
    const st = g.items.bloodStacks ?? 0;
    if (st < cap) {
      g.items.bloodStacks = st + 1;
      addFlat(g.stats, "maxHp", 0.5);
    }
  }
  const w = g.weapons.find((x) => x.id === weapon);
  if (weapon === "blood" && Math.random() < 0.05) {
    addFlat(g.stats, "maxHp", 1);
    if (w) w.bloodHp++;
    g.bloodHits++;
    if (g.bloodHits >= 400) completeQuest(save, "q-bloodhp");
  }
  if (
    weapon === "fireball" ||
    weapon === "trail" ||
    weapon === "cone" ||
    weapon === "dragonfire" ||
    (weapon === "dot" && e.burnSrc === "dragonfire")
  ) {
    save.counters.fire = (save.counters.fire ?? 0) + 1;
    if ((save.counters.fire ?? 0) >= 4000) completeQuest(save, "q-dragon");
  }
  if (weapon === "lightning" || weapon === "mitts") {
    save.counters.lightning = (save.counters.lightning ?? 0) + 1;
    if ((save.counters.lightning ?? 0) >= 3000) completeQuest(save, "q-orb");
  }
  if (weapon === "poison" || weapon === "flask" || weapon === "mold" || (weapon === "dot" && e.poison > 0)) {
    save.counters.poison = (save.counters.poison ?? 0) + 1;
    if ((save.counters.poison ?? 0) >= 2000) completeQuest(save, "q-barrel");
  }
  if (g.map === "dune" && g.charId === "scout" && e.kind === "wisp") {
    save.counters.wisp = (save.counters.wisp ?? 0) + 1;
    if ((save.counters.wisp ?? 0) >= 1000) completeQuest(save, "q-cone");
  }
  if (e.kind === "scorp") {
    save.counters.scorp = (save.counters.scorp ?? 0) + 1;
    if ((save.counters.scorp ?? 0) >= 3) completeQuest(save, "q-flask");
  }
  if (e.kind === "bandit") completeQuest(save, "q-bandit");
  if (e.kind === "steve") completeQuest(save, "q-reaper");
  if (e.kind === "undead" && g.map === "dune" && g.charId === "sprint" && g.tier === 2) completeQuest(save, "q-fog");
  if (e.kind === "dgrave") g.interact.push({ kind: "greed", x: e.x, z: e.z, used: false });
  if (e.kind === "lang") completeQuest(save, "q-marksman");
  if (e.kind === "final" && g.map === "fog" && weapon === "boblight") completeQuest(save, "q-boblight");
  if (e.kind === "stageboss") {
    if (g.realT - g.bossSpawnAt < 30) completeQuest(save, "q-buster");
    if (g.runT < 300) completeQuest(save, "q-cursed");
    if (g.hp / S(g, "maxHp") < 0.1) completeQuest(save, "q-goggles");
    if (!g.usedItem && !g.usedPower && !g.usedShrine) completeQuest(save, "q-hero");
    if (g.stage === 1 && !g.runTookDamage) completeQuest(save, "q-holy");
    if (g.charId === "aegis" && weapon === "aegis") completeQuest(save, "q-quin");
    if (g.stage === 1 && g.realT < 360) {
      const skin = SKINS.find((s) => s.charId === g.charId && s.unlock !== "default" && s.unlock.kind === "speed");
      if (skin) grantSkin(save, skin.id);
    }
  }
  if (e.miniboss && g.realT - g.miniSpawnAt < 25) completeQuest(save, "q-glasses");
  if ((e.boss || e.miniboss) && g.charId === "sparks") {
    const since = e.miniboss ? g.realT - g.miniSpawnAt : g.realT - (e.kind === "final" ? g.finalAt : g.bossSpawnAt);
    if (since < 1) grantHat(save, "sheriff");
  }
  if ((e.boss || e.miniboss) && g.phase !== "bossmap") g.interact.push({ kind: "chest", x: e.x, z: e.z, free: true });
  if (!g.killWeapons.includes(weapon)) g.killWeapons.push(weapon);
  if (g.charId === "aegis" && (g.items.quin ?? 0) > 0 && weapon === "quin") {
    save.counters.clown = (save.counters.clown ?? 0) + 1;
    if ((save.counters.clown ?? 0) >= 500) grantHat(save, "clown");
  }
  if (g.charId === "glider" && weapon === "mine" && !g.grounded) {
    save.counters.pilot = (save.counters.pilot ?? 0) + 1;
    if ((save.counters.pilot ?? 0) >= 1000) grantHat(save, "pilot");
  }
  if (g.eggFrogs.includes(e.id)) {
    g.eggFrogs = g.eggFrogs.filter((id) => id !== e.id);
    g.eggPacks = g.eggPacks
      .map((pack) => pack.filter((id) => id !== e.id))
      .filter((pack) => {
        if (pack.length) return true;
        g.interact.push({ kind: "chest", x: e.x, z: e.z, free: true });
        if (g.map === "yard") grantHat(save, g.stage === 1 ? "froggreen" : g.stage === 2 ? "frogblue" : "frogred");
        return false;
      });
  }
  if (CHAR_BY_ID[g.charId].verb === "plague" && e.poison > 0) {
    const r = Math.min(12, 4 + 0.05 * (g.level - 1));
    for (const o of g.enemies) {
      if (o.hp > 0 && dist2(e.x, e.z, o.x, o.z) < r * r) {
        applyPoison(g, o, e.poison, 5);
      }
    }
  }
  if (g.items.souls) {
    for (let i = 0; i < 2; i++) {
      const t = nearest(g, e.x, e.z, 50);
      if (t) deal(g, t, (8 + g.level) * g.items.souls * 1.75 * S(g, "damage"), save, "soul", 0, false);
    }
  }
  const since = g.runT - g.lastKillChest;
  const chance = 0.0005 * S(g, "powerupChance") * 2 * Math.min(1, since / 420) * (e.elite ? 2 : 1);
  if (Math.random() < chance) {
    g.interact.push({ kind: "chest", x: e.x, z: e.z, free: true });
    g.lastKillChest = g.runT;
  }
  if (e.elite && g.stage === 1 && !g.firstEliteChest) {
    g.interact.push({ kind: "chest", x: e.x, z: e.z, free: true });
    g.firstEliteChest = true;
  }
  if (!swarming(g) && g.pickups.filter((p) => p.kind === "power").length < 50) {
    const ramp = Math.min(1, (g.runT - g.lastPower) / 120);
    if (Math.random() < 0.01 * S(g, "powerupChance") * ramp) {
      const kinds = ["nuke", "time", "haste", "rage", "shield", "stonks", "magnet"];
      g.pickups.push({
        x: e.x,
        z: e.z,
        kind: "power",
        value: 1,
        power: kinds[Math.floor(Math.random() * kinds.length)],
      });
      g.lastPower = g.runT;
    }
  }
  if (Math.random() < 0.0001) {
    completeQuest(save, "q-luck");
    grant(save, "tome:luck");
  }
  void MAP_BY_ID;
}

function onHitItems(g: GameState, e: Enemy, dmg: number, weapon: WeaponInst, save: SaveData): void {
  const def = WEAPON_BY_ID[weapon.id];
  const lamps = 1 + (g.items.lamp ?? 0);
  for (let i = 0; i < lamps; i++) {
    const proc = (chance: number) => Math.random() < chance * def.proc;
    if (g.items.cheese) {
      const n = g.items.cheese * 0.4;
      const guaranteed = Math.floor(n);
      const left = n - guaranteed;
      const added = guaranteed + (Math.random() < left * def.proc ? 1 : 0);
      if (added > 0) {
        applyPoison(g, e, added);
        save.counters.cheesePoison = (save.counters.cheesePoison ?? 0) + 1;
        if ((save.counters.cheesePoison ?? 0) >= 50000) completeQuest(save, "q-plague");
      }
    }
    if (g.items.snek) {
      applyPoison(g, e, 4 * g.items.snek);
      const sn = g.items.snek * 0.05;
      const sure = Math.floor(sn);
      const left = sn - sure;
      const bursts = sure + (Math.random() < left * def.proc ? 1 : 0);
      for (let n = 0; n < bursts; n++) deal(g, e, (0.5 + 0.4 * g.items.snek) * dmg, save, "poison", 0, false);
    }
    if (g.items.icecrystal && proc(diminishing(0.075, g.items.icecrystal, 0.75))) {
      applyLock(g, e, "freeze", Math.min(6, 2.5 + 0.1 * g.items.icecrystal) * S(g, "duration"));
    }
    if (g.items.icecube) {
      const freezeCube = () => {
        applyLock(g, e, "freeze", 3 * S(g, "duration"));
        save.counters.freeze = (save.counters.freeze ?? 0) + 1;
        if ((save.counters.freeze ?? 0) >= 1000) completeQuest(save, "q-frostw");
      };
      if (proc(diminishing(0.4, g.items.icecube, 0.6))) freezeCube();
      if (proc(diminishing(0.2, g.items.icecube, 0.5))) {
        deal(g, e, 0.4 * g.items.icecube * dmg, save, "ice", 0, false);
        freezeCube();
      }
    }
    if (g.items.dragonfire) {
      if (proc(diminishing(0.15, g.items.dragonfire, 0.5))) {
        const next = 3 * S(g, "duration");
        if (next > e.burnTicks) {
          e.burnTicks = Math.round(next);
          e.burnSrc = "dragonfire";
        }
      }
      if (proc(diminishing(0.15, g.items.dragonfire, 0.5))) {
        g.zones.push({
          x: e.x,
          z: e.z,
          r: 6 * S(g, "size"),
          life: 3,
          dmg: dmg * 0.25,
          kind: "fire",
          weapon: "dragonfire",
          proc: 0,
        });
      }
    }
    if (g.items.orb) {
      const chance = Math.min(0.9, 0.9 * diminishing(0.25, g.items.orb, 0.6));
      if (proc(chance)) applyLock(g, e, "stun", 3 * S(g, "duration"));
      if (proc(chance)) {
        const near = g.enemies.filter((o) => o.hp > 0 && !o.ally && dist2(e.x, e.z, o.x, o.z) < 1600);
        const t = near[Math.floor(Math.random() * near.length)];
        if (t) {
          const r = 8 * S(g, "size");
          for (const o of g.enemies) {
            if (o.hp > 0 && !o.ally && dist2(t.x, t.z, o.x, o.z) < r * r) {
              deal(g, o, 0.4 * g.items.orb * dmg, save, "lightning", 0, false);
            }
          }
        }
      }
    }
    if (g.items.bigbonk && proc(0.02 + 0.015 * (g.items.bigbonk - 1))) {
      let hit = 0;
      for (const o of g.enemies) {
        if (hit >= 5) break;
        if (o.hp > 0 && !o.ally && dist2(e.x, e.z, o.x, o.z) < Math.pow(Math.min(10, 6 + g.items.bigbonk), 2)) {
          deal(g, o, dmg * (20 + 10 * (g.items.bigbonk - 1)), save, "bonk", 0, false);
          hit++;
        }
      }
    }
    if (g.items.meatball && proc(0.25)) {
      const r = Math.min(8, 3 + g.items.meatball) * S(g, "size");
      for (const o of g.enemies) {
        if (dist2(e.x, e.z, o.x, o.z) < r * r) deal(g, o, dmg * 0.65, save, "boom", 0, false);
      }
    }
    if (g.items.gloves && g.glovesCd <= 0 && proc(diminishing(0.08, g.items.gloves, 0.5))) {
      g.glovesCd = Math.max(0.4, 3.2 - 0.2 * g.items.gloves);
      const r = 10 + 5 * g.items.gloves;
      for (const o of g.enemies) {
        if (dist2(g.px, g.pz, o.x, o.z) < r * r) {
          deal(g, o, dmg * 1.25, save, "blast", 4, false);
        }
      }
    }
    if (g.items.cleaver) {
      const n = g.items.cleaver * 0.5;
      e.blood += Math.floor(n) + (Math.random() < (n - Math.floor(n)) * def.proc ? 1 : 0);
    }
    if (g.items.transfusion) {
      const n = g.items.transfusion * 0.35;
      e.blood += Math.floor(n) + (Math.random() < (n - Math.floor(n)) * def.proc ? 1 : 0);
    }
    if (g.items.cursedgloves && Math.random() < 0.5 * diminishing(0.05, g.items.cursedgloves, 0.8)) {
      for (const o of g.enemies) {
        if (!o.ally && dist2(e.x, e.z, o.x, o.z) < 16) {
          deal(g, o, 0.85 * (8 + g.level) * S(g, "damage"), save, "hex", 0, false);
        }
      }
    }
    if (g.items.daggeritem && g.daggerCd <= 0 && !bossLike(e)) {
      g.daggerCd = 0.3;
      if (Math.random() < 0.01) {
        execute(g, e, save);
        addPct(g.stats, "damage", 0.01 * g.items.daggeritem);
      }
    }
    if (g.items.cannon && g.cannonFired < 4 && proc(diminishing(0.2, g.items.cannon, 0.5))) {
      g.cannonFired++;
      deal(g, e, dmg * (1 + 0.4 * g.items.cannon), save, "cannon", 2, false);
    }
  }
}

function execute(g: GameState, e: Enemy, save: SaveData): void {
  if (bossLike(e) || !e.executable) {
    e.hp -= e.maxHp * 0.02;
    if (e.hp <= 0) killEnemy(g, e, save, "execute");
    return;
  }
  killEnemy(g, e, save, "execute");
}

function deal(
  g: GameState,
  e: Enemy,
  raw: number,
  save: SaveData,
  weaponId: string,
  kb: number,
  fromWeapon: boolean,
  rollCrit = fromWeapon,
  procDmg?: number,
): void {
  if (e.hp <= 0 || e.ally) return;
  let dmg = raw;
  if (g.powerT.shroud) {
    dmg *= 2 + 0.5 * (g.items.shroud ?? 1);
    delete g.powerT.shroud;
  }
  const w = g.weapons.find((x) => x.id === weaponId);
  if (rollCrit && w) {
    const chance = S(g, "crit") + w.crit + w.diceCrit;
    const crits = rollCrits(chance, Math.random);
    if (crits > 0) {
      dmg *= overcritMultiplier(crits) * (S(g, "critDamage") + w.critDmg);
      save.counters.crits = (save.counters.crits ?? 0) + 1;
      if ((save.counters.crits ?? 0) >= 100) completeQuest(save, "q-juice");
      if (g.items.tonic && Math.random() < 0.5 * WEAPON_BY_ID[w.id].proc) {
        const r = Math.min(8, (3 + g.items.tonic) * S(g, "size"));
        for (const o of g.enemies) {
          if (dist2(e.x, e.z, o.x, o.z) < r * r) deal(g, o, dmg * 0.5, save, "tonic", 1, false);
        }
      }
    }
    if (g.items.fork && Math.random() < 0.14 * g.items.fork * WEAPON_BY_ID[w.id].proc) {
      dmg *= 4 + 0.15 * g.items.fork;
    }
  }
  if (e.elite || bossLike(e)) dmg *= 1 + 0.15 * (g.items.buster ?? 0) + (S(g, "eliteDamage") - 1);
  if (e.hp / e.maxHp > 0.9) dmg *= 1 + 0.2 * (g.items.glasses ?? 0);
  if (e.airborne > 0) dmg *= 1 + 0.66 * (g.items.eagle ?? 0);
  if (g.items.scarf && !g.grounded) dmg *= 1 + 0.5 * g.items.scarf;
  if (g.items.goggles && g.hp / S(g, "maxHp") < 0.5) {
    const missing = 1 - g.hp / S(g, "maxHp");
    dmg *= 1 + Math.min(1, (missing - 0.5) * 2) * g.items.goggles;
  }
  if (!g.grounded && CHAR_BY_ID[g.charId].verb === "float") dmg *= 1 + 0.01 * (g.level - 1);
  if (CHAR_BY_ID[g.charId].verb === "frozenScale") {
    const frozen = g.enemies.filter((o) => o.freezeT > 0).length;
    dmg *= 1 + Math.min(3, 0.015 * frozen);
  }
  if (CHAR_BY_ID[g.charId].verb === "goldScale") {
    const gold = g.gold;
    let bonus = 0;
    const chunks = Math.floor(gold / 1000);
    for (let i = 0; i < chunks; i++) {
      if (i < 10) bonus += 0.2;
      else if (i < 200) bonus += 0.085;
      else if (i < 1000) bonus += 0.06;
      else bonus += 0.035;
    }
    dmg *= 1 + bonus;
  }
  if (CHAR_BY_ID[g.charId].verb === "speedScale") {
    dmg *= 1 + 0.5 * Math.max(0, S(g, "moveSpeed") - 1);
  }
  if (CHAR_BY_ID[g.charId].verb === "lowHp" && g.hp / S(g, "maxHp") < 0.5) {
    const missing = 1 - g.hp / S(g, "maxHp");
    dmg *= 1 + Math.min(1, (missing - 0.5) * 2) * 0.01 * (g.level - 1);
  }
  dmg *= 1 + g.flexStacks * 0.025;
  if (g.items.idle) dmg *= 1 + g.stillDmg;
  if (g.items.beefy) dmg *= 1 + 0.002 * (S(g, "maxHp") + g.shield) * g.items.beefy;
  if (g.items.knuckles && dist2(g.px, g.pz, e.x, e.z) < Math.pow(8 + 2 * g.items.knuckles, 2)) {
    dmg *= 1 + 0.25 * g.items.knuckles;
  }
  if (g.powerT.rage) dmg *= 1.5 * S(g, "powerupBoost");
  if (g.powerT.speedboi) dmg *= 2;
  e.hp -= dmg;
  const resist = e.kb >= 999 ? 0 : 1 / (1 + e.kb);
  const kbStat = fromWeapon && w && !WEAPON_BY_ID[w.id].usesKb ? 1 : S(g, "knockback");
  const push = kb * kbStat * resist * 0.35;
  const dx = e.x - g.px;
  const dz = e.z - g.pz;
  const len = Math.hypot(dx, dz) || 1;
  e.x += (dx / len) * push;
  e.z += (dz / len) * push;
  if (g.items.eagle && fromWeapon && w && Math.random() < diminishing(0.08, g.items.eagle, 0.5) * WEAPON_BY_ID[w.id].proc) {
    e.airborne = 1.2;
  }
  if (fromWeapon && w) onHitItems(g, e, procDmg ?? dmg, w, save);
  if (fromWeapon && g.items.kevin && Math.random() < 0.25 * g.items.kevin) {
    hurtPlayer(g, 4, false, save, false);
    save.counters.kevinPunch = (save.counters.kevinPunch ?? 0) + 1;
    if ((save.counters.kevinPunch ?? 0) >= 100000) grantHat(save, "kevin");
  }
  if (fromWeapon && g.items.demonblade && S(g, "lifesteal") > 0 && Math.random() < 0.25 * g.items.demonblade) {
    heal(g, 4);
  }
  if (g.items.slurp) {
    g.items.slurpTick = (g.items.slurpTick ?? 0);
    if ((g.items.slurpTick ?? 0) <= 0) {
      g.items.slurpTick = 9;
      for (const o of g.enemies) {
        if (dist2(g.px, g.pz, o.x, o.z) < 100) {
          deal(g, o, dmg * 3.15, save, "slurp", 2, false);
          o.blood += 1;
        }
      }
      heal(g, S(g, "maxHp") * 0.075);
    }
  }
  if (g.items.moldygloves && (g.items.moldTick ?? 0) <= 0) {
    g.items.moldTick = 8.5;
    for (const o of g.enemies) {
      if (dist2(g.px, g.pz, o.x, o.z) < 225) {
        applyPoison(g, o, 10 * g.items.moldygloves);
        deal(g, o, 1.5 * (8 + g.level) * S(g, "damage"), save, "mold", 0, false);
      }
    }
  }
  if (g.items.mitts && (g.items.mittTick ?? 0) <= 0) {
    g.items.mittTick = 10;
    for (const o of g.enemies) {
      if (dist2(g.px, g.pz, o.x, o.z) < 64) {
        deal(g, o, dmg * 3, save, "mitts", 1, false);
        applyLock(g, o, "stun", 3 * S(g, "duration"));
      }
    }
  }
  if (e.blood > 0) {
    const stored = e.blood * 0.75 * (8 + g.level) * S(g, "damage");
    if (stored >= e.hp) {
      e.hp -= stored;
      e.blood = 0;
    }
  }
  const ls = S(g, "lifesteal");
  if (ls > 0 && fromWeapon) {
    const heals = Math.floor(ls) + (Math.random() < ls - Math.floor(ls) ? 1 : 0);
    if (heals) {
      const before = g.hp;
      heal(g, heals * 2);
      const gained = g.hp - before;
      g.lifestealHealed += gained;
      if (g.lifestealHealed >= 350) completeQuest(save, "q-demonblade");
      if (g.items.cleaver) e.blood += 1;
    }
  }
  if (e.hp <= 0) killEnemy(g, e, save, weaponId);
}

function zoneDeal(g: GameState, e: Enemy, dmg: number, save: SaveData, z: Zone): void {
  if (z.id == null) z.id = g.nextZone++;
  const weapon = z.weapon;
  const def = WEAPON_BY_ID[weapon];
  const w = g.weapons.find((row) => row.id === weapon);
  const contact = !!def && (def.kind === "aegis" || def.kind === "orbit" || def.kind === "cone" || def.kind === "beam" || def.kind === "trail");
  const key = contact ? weapon : `${weapon}:${z.id}`;
  let procHit = false;
  if (def && (e.zoneCd[key] ?? 0) <= 0) {
    procHit = true;
    e.zoneCd[key] = contact ? (e.zoneCd[key] ?? 0) + 0.2 : Number.POSITIVE_INFINITY;
    if (w) {
      const crits = rollCrits(S(g, "crit") + w.crit + w.diceCrit, Math.random);
      e.zoneCrit[key] = crits > 0 ? overcritMultiplier(crits) * (S(g, "critDamage") + w.critDmg) : 1;
      if (crits > 0) {
        save.counters.crits = (save.counters.crits ?? 0) + 1;
        if ((save.counters.crits ?? 0) >= 100) completeQuest(save, "q-juice");
        if (g.items.tonic && Math.random() < 0.5 * def.proc) {
          const r = Math.min(8, (3 + g.items.tonic) * S(g, "size"));
          for (const o of g.enemies) {
            if (dist2(e.x, e.z, o.x, o.z) < r * r) deal(g, o, z.dmg * e.zoneCrit[key] * 0.5, save, "tonic", 1, false);
          }
        }
      }
      if (g.items.fork && Math.random() < 0.14 * g.items.fork * def.proc) e.zoneFork[key] = 4 + 0.15 * g.items.fork;
      else e.zoneFork[key] = 1;
    }
  }
  const hitMul = (e.zoneCrit[key] ?? 1) * (e.zoneFork[key] ?? 1);
  deal(g, e, dmg * hitMul, save, weapon, procHit ? (w ? w.kb : 0.4) : 0, procHit, false, procHit ? z.dmg * hitMul : undefined);
  if (weapon === "flask" && procHit) applyPoison(g, e, 3, flaskTime(g));
}

function finishChallenge(g: GameState, save: SaveData): void {
  if (!g.challenge) return;
  if ((save.counters[g.challenge] ?? 0) < 1) save.challenges++;
  save.counters[g.challenge] = (save.counters[g.challenge] ?? 0) + 1;
}

function aegisShock(g: GameState, save: SaveData): void {
  const w = g.weapons.find((row) => row.id === "aegis");
  if (!w) return;
  const def = WEAPON_BY_ID.aegis;
  const size = Math.min(def.sizeCap, w.size * S(g, "size"));
  const r = 2.6 * size;
  const dmg = (w.dmg + S(g, "thorns")) * S(g, "damage");
  for (const e of g.enemies) {
    if (dist2(g.px, g.pz, e.x, e.z) < r * r) deal(g, e, dmg, save, w.id, w.kb, true);
  }
}

function fireWeapon(g: GameState, w: WeaponInst, save: SaveData): void {
  const def = WEAPON_BY_ID[w.id];
  const size = Math.min(def.sizeCap, w.size * S(g, "size"));
  const qty = def.usesQty ? w.proj + Math.floor(S(g, "quantity")) : 1;
  g.projectilesFired += qty;
  const durMul = def.usesDur ? S(g, "duration") : 1;
  const spdMul = def.usesSpd ? S(g, "projSpeed") : 1;
  const target = nearest(g, g.px, g.pz, 36);
  const aimX = target ? target.x - g.px : Math.sin(g.yaw);
  const aimZ = target ? target.z - g.pz : Math.cos(g.yaw);
  const alen = Math.hypot(aimX, aimZ) || 1;
  const dirx = aimX / alen;
  const dirz = aimZ / alen;
  const dmgBase = () => {
    let d = w.dmg * S(g, "damage");
    if (def.kind === "dice") {
      const roll = 1 + Math.floor(Math.random() * 6);
      d = (w.dmg + roll) * S(g, "damage");
      if (roll === 6 && g.diceUps < 100) {
        w.diceCrit += 0.01;
        g.diceUps++;
      }
    }
    if (def.kind === "corrupt") d *= 1 + Math.max(0, 1 - g.hp / S(g, "maxHp"));
    return d;
  };

  const addShot = (partial: Partial<Shot> & { vx: number; vz: number }): void => {
    g.shots.push({
      x: g.px,
      y: g.py + 1,
      z: g.pz,
      vy: 0,
      life: Math.min(def.durCap || 4, w.dur * durMul || 1.2),
      dmg: dmgBase(),
      r: 0.35 * size,
      pierce: def.pierce,
      bounce: w.bounce,
      kb: w.kb,
      weapon: w.id,
      proc: def.proc,
      homing: def.kind === "rocket" || def.kind === "dagger",
      returning: def.kind === "rang",
      explode: def.kind === "fireball" ? 2.2 * size : 0,
      hit: [],
      ...partial,
    });
  };

  switch (def.kind) {
    case "aura":
    case "frost": {
      const r = (def.kind === "aura" ? 3.2 : 4.2) * size;
      for (const e of g.enemies) {
        if (dist2(g.px, g.pz, e.x, e.z) < r * r) {
          deal(g, e, dmgBase(), save, w.id, w.kb, true);
          if (def.kind === "frost") applyLock(g, e, "freeze", w.dur * durMul);
        }
      }
      break;
    }
    case "sword":
    case "katana":
    case "execute":
    case "scythe":
    case "hero":
    case "corrupt": {
      const charged = def.kind === "scythe" && g.scytheCharge;
      const r = (def.kind === "scythe" ? 3.4 : 2.6) * size * (charged ? 1.2 : 1);
      if (charged) g.scytheCharge = false;
      for (let n = 0; n < qty; n++) {
        for (const e of g.enemies) {
          const dx = e.x - g.px;
          const dz = e.z - g.pz;
          const d = Math.hypot(dx, dz);
          if (d > r) continue;
          const facing = (dx * dirx + dz * dirz) / (d || 1);
          const ok =
            def.kind === "scythe" ||
            def.kind === "katana" ||
            facing > 0.1 ||
            (def.kind === "corrupt" && facing < -0.1);
          if (ok) {
            deal(g, e, dmgBase() * (charged ? 2 : 1), save, w.id, w.kb, true);
            if (def.kind === "execute" && Math.random() < 0.12) execute(g, e, save);
          }
        }
      }
      if (def.kind === "hero" || def.kind === "corrupt") {
        addShot({ vx: dirx * 18 * w.spd * spdMul, vz: dirz * 18 * w.spd * spdMul });
      }
      break;
    }
    case "shotgun": {
      for (let n = 0; n < qty; n++) {
        for (const e of g.enemies) {
          const dx = e.x - g.px;
          const dz = e.z - g.pz;
          const d = Math.hypot(dx, dz);
          if (d < 7 * size && (dx * dirx + dz * dirz) / (d || 1) > 0.45) {
            deal(g, e, dmgBase(), save, w.id, w.kb, true);
          }
        }
      }
      break;
    }
    case "sniper": {
      let pierced = 0;
      const list = [...g.enemies].sort(
        (a, b) => dist2(g.px, g.pz, a.x, a.z) - dist2(g.px, g.pz, b.x, b.z),
      );
      for (const e of list) {
        const dx = e.x - g.px;
        const dz = e.z - g.pz;
        const d = Math.hypot(dx, dz);
        if (!e.ally && d < 40 && (dx * dirx + dz * dirz) / (d || 1) > 0.92) {
          deal(g, e, dmgBase(), save, w.id, w.kb, true);
          if (CHAR_BY_ID[g.charId].verb === "mark") e.mark += 1;
          pierced++;
          if (pierced >= def.pierce * qty) break;
        }
      }
      break;
    }
    case "lightning": {
      const hit = new Set<number>();
      for (let n = 0; n < qty; n++) {
        let current =
          g.enemies.find((e) => e.hp > 0 && !e.ally && !hit.has(e.id) && dist2(g.px, g.pz, e.x, e.z) < (18 * size) ** 2) ??
          null;
        for (let b = 0; b <= w.bounce && current; b++) {
          if (hit.has(current.id)) break;
          hit.add(current.id);
          deal(g, current, dmgBase(), save, w.id, w.kb, true);
          save.counters.chains = (save.counters.chains ?? 0) + 1;
          const next = g.enemies.find(
            (e) => e.hp > 0 && !e.ally && !hit.has(e.id) && dist2(current!.x, current!.z, e.x, e.z) < 64,
          );
          current = next ?? null;
        }
      }
      break;
    }
    case "cone": {
      g.zones.push({
        x: g.px,
        z: g.pz,
        r: 8 * size,
        life: Math.min(def.durCap, w.dur * durMul),
        dmg: dmgBase(),
        kind: "cone",
        weapon: w.id,
        proc: def.proc,
        ang: Math.atan2(dirx, dirz),
      });
      break;
    }
    case "trail": {
      for (let n = 0; n < qty; n++) {
        g.zones.push({
          x: g.px,
          z: g.pz,
          r: 1.3 * size,
          life: Math.min(def.durCap, w.dur * durMul),
          dmg: dmgBase(),
          kind: "fire",
          weapon: w.id,
          proc: def.proc,
        });
        save.counters.patches = (save.counters.patches ?? 0) + 1;
      }
      break;
    }
    case "mine": {
      for (let n = 0; n < qty; n++) {
        g.zones.push({
          x: g.px + (Math.random() - 0.5) * 2,
          z: g.pz + (Math.random() - 0.5) * 2,
          r: 1.6 * size,
          life: w.dur * durMul,
          dmg: dmgBase(),
          kind: "mine",
          weapon: w.id,
          proc: def.proc,
        });
      }
      break;
    }
    case "orbit": {
      g.zones = g.zones.filter((z) => z.kind !== "orbit");
      for (let n = 0; n < qty; n++) {
        g.zones.push({
          x: g.px,
          z: g.pz,
          r: 0.6 * size,
          life: w.dur * durMul,
          dmg: dmgBase(),
          kind: "orbit",
          weapon: w.id,
          proc: def.proc,
          ang: (n / qty) * Math.PI * 2,
          spd: w.spd,
        });
      }
      break;
    }
    case "beam": {
      if (!target) break;
      g.zones.push({
        x: target.x,
        z: target.z,
        r: size,
        life: Math.min(def.durCap, w.dur * durMul),
        dmg: dmgBase(),
        kind: "beam",
        weapon: w.id,
        proc: def.proc,
      });
      break;
    }
    case "tornado": {
      for (let n = 0; n < qty; n++) {
        g.zones.push({
          x: g.px + dirx * 4,
          z: g.pz + dirz * 4,
          r: 2.4 * size,
          life: Math.min(def.durCap, w.dur * durMul),
          dmg: dmgBase(),
          kind: "tornado",
          weapon: w.id,
          proc: def.proc,
          ang: Math.atan2(dirx, dirz),
          spd: w.spd * spdMul,
        });
      }
      break;
    }
    case "hole": {
      for (let n = 0; n < qty; n++) {
        g.zones.push({
          x: g.px + dirx * 6,
          z: g.pz + dirz * 6,
          r: 4 * size,
          life: Math.min(def.durCap, w.dur * durMul),
          dmg: dmgBase(),
          kind: "hole",
          weapon: w.id,
          proc: def.proc,
          ang: Math.atan2(dirx, dirz),
          spd: w.spd * spdMul,
        });
      }
      break;
    }
    default: {
      const nShots = def.kind === "revolver" ? qty : qty;
      for (let n = 0; n < nShots; n++) {
        const spread = def.kind === "revolver" ? (n - nShots / 2) * 0.08 : (n - nShots / 2) * 0.12;
        const cs = Math.cos(spread);
        const sn = Math.sin(spread);
        const vx = dirx * cs - dirz * sn;
        const vz = dirx * sn + dirz * cs;
        const spd = (def.kind === "flask" ? w.spd : 16 * Math.max(0.4, w.spd)) * spdMul;
        if (def.kind === "flask") {
          addShot({
            vx: vx * spd,
            vz: vz * spd,
            life: Math.max(0.05, (target ? Math.hypot(target.x - g.px, target.z - g.pz) : 36) / Math.max(0.01, spd)),
          });
        } else addShot({ vx: vx * spd, vz: vz * spd });
      }
    }
  }
}

function weaponCycle(def: WeaponDef, w: WeaponInst, g: GameState): number {
  let as = Math.max(0.2, S(g, "attackSpeed"));
  if (g.items.skates) {
    const spd = Math.hypot(g.vx, g.vz);
    as *= 1 + Math.min(0.4 * g.items.skates, Math.max(0, (spd - 4) / 8) * 0.4 * g.items.skates);
  }
  if (!def.usesQty) return Math.max(0.02, def.cd / as);
  const qty = Math.max(1, w.proj + Math.floor(S(g, "quantity")));
  if (def.kind === "trail") return Math.max(0.02, (def.minGap * qty) / as);
  const interval = def.burst > 0 ? Math.max(def.burst / qty / as, def.minGap / as, 0.02) : 0;
  return Math.max(0.02, def.cd / as + qty * interval);
}

function gainXp(g: GameState, amount: number, save: SaveData): void {
  if (chal(g)?.noXp) return;
  if (g.level >= 9999) return;
  g.xp += amount;
  g.xpGained += amount;
  while (g.xp >= xpToNext(g.level) && g.level < 9999) {
    g.xp -= xpToNext(g.level);
    g.level++;
    onLevel(g, save);
    if (g.overlay.kind === "level") break;
  }
}

function onLevel(g: GameState, save: SaveData): void {
  const ch = CHAR_BY_ID[g.charId];
  if (ch.passive.stat) {
    if (ch.passive.flat) addFlat(g.stats, ch.passive.stat, ch.passive.flat);
    if (ch.id === "frost" && ch.passive.pct) {
      const add = Math.min(ch.passive.pct, Math.max(0, 3 - g.frostPassive));
      if (add > 0) {
        addPct(g.stats, "size", add);
        g.frostPassive += add;
      }
    } else if (ch.passive.pct) addPct(g.stats, ch.passive.stat, ch.passive.pct);
  }
  if (ch.verb === "gamba") {
    const mul = clamp(0.75 / (1 + Math.pow(g.level / 50, 1.5)), 0.06, 1);
    const stat = CHAOS_STATS[Math.floor(Math.random() * CHAOS_STATS.length)];
    applyOfferStat(g, stat, mul);
  }
  const offers = rollOffers(g, save);
  g.overlay = offers.length ? { kind: "level", offers } : { kind: "none" };
}

function rollOffers(g: GameState, save: SaveData): Offer[] {
  const luck = S(g, "luck");
  const offers: Offer[] = [];
  const wCap = 40 + capBonus(g.items.steelpot ?? 0);
  const tCap = 99 + capBonus(g.items.hat ?? 0);
  for (let i = 0; i < 3; i++) {
    const rarity = rollOfferRarity(luck, Math.random);
    const pool: Offer[] = [];
    if (!chal(g)?.noWeapons) {
      for (const w of g.weapons) {
        if (w.level < wCap && !g.banned.includes(w.id)) pool.push({ kind: "weapon", id: w.id, rarity });
      }
    }
    for (const t of g.tomes) {
      if (t.level < tCap && !g.banned.includes(t.id)) pool.push({ kind: "tome", id: t.id, rarity });
    }
    const wSlots = chal(g)?.noWeapons ? 0 : chal(g)?.slots || weaponSlots(save);
    if (g.weapons.length < wSlots) {
      for (const w of WEAPONS) {
        if (!hasUnlock(save, `wep:${w.id}`) && !w.defaultUnlock) continue;
        if (g.weapons.some((x) => x.id === w.id) || g.banned.includes(w.id)) continue;
        pool.push({ kind: "newWeapon", id: w.id, rarity });
      }
    }
    const tSlots = chal(g)?.slots || tomeSlots(save);
    if (g.tomes.length < tSlots) {
      for (const t of TOMES) {
        if (!hasUnlock(save, `tome:${t.id}`) && !t.defaultUnlock) continue;
        if (g.tomes.some((x) => x.id === t.id) || g.banned.includes(t.id)) continue;
        pool.push({ kind: "newTome", id: t.id, rarity });
      }
    }
    const fresh = pool.filter((row) => !offers.some((o) => o.id === row.id));
    const pickFrom = fresh.length ? fresh : pool;
    if (!pickFrom.length) break;
    offers.push(pickFrom[Math.floor(Math.random() * pickFrom.length)]);
  }
  return offers;
}

export function pickOffer(g: GameState, index: number, save: SaveData): void {
  if (g.overlay.kind !== "level") return;
  const offer = g.overlay.offers[index];
  if (!offer) return;
  if (offer.kind === "newWeapon") {
    g.weapons.push(makeWeapon(offer.id));
    if (offer.id === "aegis") {
      const plate = g.weapons.find((w) => w.id === "aegis");
      if (plate) g.aegisLeft = plate.proj + Math.floor(S(g, "quantity"));
    }
  }
  if (offer.kind === "newTome") {
    g.tomes.push({ id: offer.id, level: 1 });
    applyTome(g, offer.id, offer.rarity);
  }
  if (offer.kind === "tome") {
    const t = g.tomes.find((x) => x.id === offer.id);
    if (t && t.level < 99 + capBonus(g.items.hat ?? 0)) {
      t.level++;
      applyTome(g, offer.id, offer.rarity);
    }
  }
  if (offer.kind === "weapon") {
    const w = g.weapons.find((x) => x.id === offer.id);
    const def = WEAPON_BY_ID[offer.id];
    if (w && def) {
      w.level++;
      if (g.charId === "leech" && (g.items.steelpot ?? 0) > 0 && w.level > 40) completeQuest(save, "q-hat");
      const lines = [...def.lines];
      const count = Math.min(lines.length, 2 + (g.items.anvil ? 1 : 0));
      for (let i = lines.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lines[i], lines[j]] = [lines[j], lines[i]];
      }
      for (let i = 0; i < count; i++) {
        const line = lines[i];
        const m = OFFER_MULT[offer.rarity];
        if (line.stat === "dmg") w.dmg += line.add * m;
        if (line.stat === "size") w.size += line.pct * m;
        if (line.stat === "proj") {
          const add = Math.max(1, Math.round(line.add * m));
          w.proj += add;
          if (w.id === "aegis") g.aegisLeft += add;
        }
        if (line.stat === "kb") w.kb += def.kb * line.pct * m;
        if (line.stat === "dur") w.dur += (line.add ?? def.dur * (line.pct ?? 0)) * m;
        if (line.stat === "spd") w.spd += (line.add ?? def.speed * (line.pct ?? 0)) * m;
        if (line.stat === "bounce") w.bounce += Math.max(1, Math.round(line.add * m));
        if (line.stat === "crit") w.crit += line.add * m;
        if (line.stat === "critDmg") w.critDmg += line.add * m;
      }
    }
  }
  g.overlay = { kind: "none" };
  if (g.xp >= xpToNext(g.level) && g.level < 9999) {
    g.xp -= xpToNext(g.level);
    g.level++;
    onLevel(g, save);
  }
}

function grantItem(g: GameState, id: string, save: SaveData): void {
  if (id === "ring") {
    g.items.ring = (g.items.ring ?? 0) + 1;
    return;
  }
  const def = ITEM_BY_ID[id];
  if (!def) return;
  const n = g.items[id] ?? 0;
  if (n >= def.cap) return;
  g.items[id] = n + 1;
  g.usedItem = true;
  if (id === "steelpot" && g.charId === "reaper" && g.items.steelpot >= 4) grantHat(save, "headpot");
  if (def.stats) {
    for (const s of def.stats) {
      if (s.flat) addFlat(g.stats, s.id, s.flat);
      if (s.pct) addPct(g.stats, s.id, s.pct);
    }
  }
  if (id === "cursedgloves") mulStat(g.stats, "maxHp", 0.8);
  if (id === "pumpkin" && g.stage > 1 && !g.inVault) {
    const add = (big: boolean) => {
      const a = Math.random() * Math.PI * 2;
      const d = 8 + Math.random() * 70;
      g.interact.push({
        kind: "pot",
        x: Math.cos(a) * d,
        z: Math.sin(a) * d,
        big,
        silver: false,
        pumpkin: false,
        vault: false,
      });
    };
    for (let i = 0; i < 8; i++) add(false);
    add(true);
    add(true);
  }
  void save;
}

function ungrantItem(g: GameState, id: string): void {
  g.items[id] -= 1;
  if (g.items[id] <= 0) delete g.items[id];
  const def = ITEM_BY_ID[id];
  if (def.stats) {
    for (const s of def.stats) {
      if (s.flat) addFlat(g.stats, s.id, -s.flat);
      if (s.pct) addPct(g.stats, s.id, -s.pct);
    }
  }
  if (id === "cursedgloves") mulStat(g.stats, "maxHp", 1 / 0.8);
}

function nextChestPrice(g: GameState): number {
  return chestPrice(g.chestsOpened, S(g, "chestPrice") * (1 + 0.1 * (g.items.ccgreen ?? 0))) * (chal(g)?.chestMul ?? 1);
}

function openChest(g: GameState, save: SaveData, free: boolean): void {
  if (!free) {
    const price = nextChestPrice(g);
    const keys = g.items.key ?? 0;
    const freeChance = (0.1 * keys) / (0.1 * keys + 1);
    if (Math.random() >= freeChance) {
      if (g.gold < price) return;
      g.gold -= price;
      g.chestsBought++;
    }
  }
  g.chestsOpened++;
  if (g.items.ccgreen) addFlat(g.stats, "luck", 0.02 * g.items.ccgreen);
  if (g.items.ccred) addFlat(g.stats, "damage", 0.025 * g.items.ccred);
  let rarity = rollOpenRarity(g, save, S(g, "luck"));
  if (!rarity) return;
  if (rarity === "legendary" && save.runs >= 6 && Math.random() < 0.0025) {
    g.overlay = { kind: "chest", item: "ring", rarity };
    return;
  }
  const pool = ITEMS.filter((it) => it.rarity === rarity && itemOpen(g, save, it));
  const pick = pool[Math.floor(Math.random() * pool.length)];
  if (!pick) return;
  g.overlay = { kind: "chest", item: pick.id, rarity: pick.rarity };
}

function summonGhosts(g: GameState): void {
  if (!g.items.ghost) return;
  for (let i = 0; i < 6 * g.items.ghost; i++) {
    spawnEnemy(g, "ally", 20, 8, 7, { ally: true, flying: true, life: 30 * S(g, "duration") });
  }
}

function applyInteract(g: GameState, it: Interact, save: SaveData): boolean {
  if (it.kind === "portal") {
    if (g.phase === "bossmap") {
      g.overlay = { kind: "won" };
      g.over = true;
      finishChallenge(g, save);
      tickQuests(g, save);
      return false;
    }
    const map = MAP_BY_ID[g.map];
    const last = g.stage >= (g.map === "fog" ? 1 : g.tier);
    if (last && g.map === "fog" && !g.vaultOpened) return false;
    g.enemies = [];
    g.shots = [];
    g.zones = [];
    g.interact = [];
    g.swarmT = 0;
    g.stageT = 0;
    g.spawnPool = [map.enemies[0].id];
    g.scriptFired = [];
    g.bossCurses = 0;
    g.stageBossUp = false;
    g.miniEventUntil = 0;
    g.swarmEventUntil = 0;
    g.swarmEventEnemy = "";
    g.sandstormUntil = 0;
    if (last) {
      g.phase = "bossmap";
      g.swarmT = 0;
      g.bossPhase = 0;
      const hp = map.boss.hp[0];
      g.finalAt = g.realT;
      spawnEnemy(g, "final", scaleHp(g, hp, false, true, false), scaleDmg(g, finalBossDmg(g, map.boss.dmg), false), g.map === "fog" ? 10 : 7, {
        boss: true,
        flying: g.map === "fog",
        executable: g.map !== "fog",
        kb: g.map === "fog" ? 999 : 2,
      });
      if (g.map === "fog") {
        const boss = g.enemies[g.enemies.length - 1];
        let best = -2;
        let bx = g.px;
        let bz = g.pz;
        for (let i = 0; i < 24; i++) {
          const a = g.yaw + ((i - 12) * Math.PI) / 24;
          const x = clamp(g.px + Math.sin(a) * 8, -14, 14);
          const z = clamp(g.pz + Math.cos(a) * 8, -14, 14);
          const d = Math.hypot(x - g.px, z - g.pz);
          if (d < 4) continue;
          const score = ((x - g.px) * Math.sin(g.yaw) + (z - g.pz) * Math.cos(g.yaw)) / d;
          if (score > best) {
            best = score;
            bx = x;
            bz = z;
          }
        }
        boss.x = bx;
        boss.z = bz;
        g.yaw = Math.atan2(bx - g.px, bz - g.pz);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          g.zones.push({
            x: Math.cos(a) * 8,
            z: Math.sin(a) * 8,
            r: 3.2,
            life: 1e9,
            dmg: 40,
            kind: "lamp",
            weapon: "boblight",
            proc: 0,
          });
        }
      }
    } else {
      g.stage++;
      g.phase = "stage";
      if (g.map === "yard" && g.tier === 2 && g.charId === "sparks" && g.stage >= 2) completeQuest(save, "q-dune");
      placeWorld(g, mulberry32(g.seed + g.stage * 99));
    }
    return false;
  }
  if (it.kind === "chest") {
    const before = g.chestsOpened;
    openChest(g, save, it.free);
    if (g.chestsOpened > before) {
      g.interact = g.interact.filter((x) => x !== it);
      if (it.vault) g.vaultLeft--;
      checkVault(g, save);
      return true;
    }
    return false;
  }
  if (it.kind === "pot") {
    g.interact = g.interact.filter((x) => x !== it);
    g.potsBroken++;
    if (it.vault) g.vaultLeft--;
    const luckGain = (g.stage === 1 ? 0.005 : g.stage === 2 ? 0.0075 : 0.01) * (it.big ? 1.5 : 1);
    if (g.map !== "fog") addFlat(g.stats, "luck", luckGain);
    const reward = 1 + 0.18 * (g.items.pumpkin ?? 0);
    const roll = Math.random();
    if (roll < 0.4) g.gold += (it.big ? 12 : 5) * S(g, "goldGain") * reward;
    else if (roll < 0.7) gainXp(g, (it.big ? 8 : 3) * S(g, "xpGain") * reward, save);
    else if (roll < 0.9) heal(g, 12 * reward, false);
    else {
      g.silverRun += (it.silver ? 2 : 1) * reward;
    }
    if (g.potsBroken >= 20) completeQuest(save, "q-xp");
    if (g.map === "fog" && g.charId === "reaper" && !g.inVault) {
      const left = g.interact.filter((x) => x.kind === "pot" && x.pumpkin).length;
      if (left === 0) completeQuest(save, "q-pumpkin");
    }
    checkVault(g, save);
    return true;
  }
  if (it.kind === "cryptkey") {
    g.interact = g.interact.filter((x) => x !== it);
    g.cryptKey = true;
    return true;
  }
  if (it.kind === "goldkey") {
    g.interact = g.interact.filter((x) => x !== it);
    g.goldKey = true;
    return true;
  }
  if (it.kind === "crypt") {
    if (!g.cryptKey && !g.vaultOpened) return false;
    it.used = true;
    enterVault(g, save);
    return true;
  }
  if (it.kind === "cryptexit") {
    leaveVault(g, save);
    return true;
  }
  if (it.kind === "oldmask") {
    g.interact = g.interact.filter((x) => x !== it);
    grant(save, "item:oldmask");
    completeQuest(save, "q-mask");
    return true;
  }
  if (it.kind === "egg" && !it.used) {
    it.used = true;
    const pack: number[] = [];
    for (let i = 0; i < 3; i++) {
      spawnEnemy(g, "frog", scaleHp(g, 1000, false, false, false), scaleDmg(g, 1, false), 9 + i * 0.5, { executable: true, kb: 1 });
      const id = g.enemies[g.enemies.length - 1].id;
      pack.push(id);
      g.eggFrogs.push(id);
    }
    g.eggPacks.push(pack);
    return true;
  }
  if (it.kind === "boom" && !it.used) {
    it.used = true;
    g.boomOn++;
    if (g.boomOn >= 3) {
      grant(save, "shop:boombox");
      completeQuest(save, "q-shop-boom");
    }
    return true;
  }
  if (it.kind === "present" && !it.used) {
    it.used = true;
    grantHat(save, "santa");
    return true;
  }
  if (it.kind === "tumble") {
    g.interact = g.interact.filter((x) => x !== it);
    g.silverRun += 1;
    gainXp(g, 4 * S(g, "xpGain"), save);
    if (g.stage === 1 && Math.random() < 0.05) {
      grant(save, "wep:katana");
      completeQuest(save, "q-katana");
    }
    if (g.stage === 2 && Math.random() < 0.05) {
      grant(save, "wep:shotgun");
      completeQuest(save, "q-shotgun");
    }
    return true;
  }
  if (it.kind === "greed" && !it.used) {
    it.used = true;
    addFlat(g.stats, "difficulty", 0.05);
    g.gold += nextChestPrice(g) * 0.1;
    g.usedShrine = true;
    return true;
  }
  if (it.kind === "magnet" && !it.used) {
    it.used = true;
    for (const p of g.pickups) if (p.kind === "xp") {
      p.x = g.px;
      p.z = g.pz;
    }
    g.usedShrine = true;
    save.counters.magnet = (save.counters.magnet ?? 0) + 1;
    if ((save.counters.magnet ?? 0) >= 8) completeQuest(save, "q-attr");
    return true;
  }
  if (it.kind === "curse" && !it.used) {
    it.used = true;
    g.bossCurses++;
    g.usedShrine = true;
    return true;
  }
  if (it.kind === "moai" && !it.used) {
    it.used = true;
    const rarity = rollOpenRarity(g, save, S(g, "luck"));
    const pool = rarity ? ITEMS.filter((i) => i.rarity === rarity && itemOpen(g, save, i)) : [];
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      grantItem(g, pick.id, save);
      g.overlay = { kind: "item", item: pick.id };
    }
    g.usedShrine = true;
    return true;
  }
  if (it.kind === "charge" && !it.used && it.charge >= 1) {
    it.used = true;
    g.chargesDone++;
    const offers = [0, 1, 2].map(() => {
      const rarity = rollOfferRarity(S(g, "luck"), Math.random);
      const stat = CHARGE_STATS[Math.floor(Math.random() * CHARGE_STATS.length)];
      return { stat, amount: 1, rarity, bracket: "pct" as const };
    });
    g.overlay = { kind: "stats", offers };
    g.usedShrine = true;
    if (g.map === "dune" && g.stageT <= g.sandstormUntil) completeQuest(save, "q-tornado");
    const total = g.interact.filter((x) => x.kind === "charge").length;
    if (g.chargesDone >= total) completeQuest(save, "q-magnet");
    if (g.map !== "fog" && g.tier === 3 && !g.chargeLeft && g.chargesDone >= total) {
      g.chaosStages++;
      if (g.chaosStages >= 3) completeQuest(save, "q-chaos");
    }
    return true;
  }
  if (it.kind === "challenge" && !it.used) {
    it.used = true;
    g.challengeFight = true;
    for (let i = 0; i < 12; i++) {
      const elite = Math.random() < 0.006 * S(g, "eliteSpawns");
      spawnEnemy(g, "challenge", scaleHp(g, 20, elite, false, true), scaleDmg(g, 20, elite), 6, { challenge: true, elite });
    }
    g.usedShrine = true;
    return true;
  }
  if (it.kind === "balance" && !it.used) {
    it.used = true;
    const up = BALANCE_STATS[Math.floor(Math.random() * BALANCE_STATS.length)];
    let down = BALANCE_STATS[Math.floor(Math.random() * BALANCE_STATS.length)];
    if (down === up) down = BALANCE_STATS[(BALANCE_STATS.indexOf(up) + 1) % BALANCE_STATS.length];
    g.overlay = { kind: "balance", trade: { up, down } };
    return true;
  }
  if (it.kind === "grave" && !it.used) {
    it.used = true;
    addPct(g.stats, "xpGain", 0.1);
    addFlat(g.stats, "difficulty", 0.05);
    if (Math.random() < 0.4) spawnEnemy(g, "grave", scaleHp(g, 20, false, false, false), scaleDmg(g, 20, false), 6);
    return true;
  }
  if (it.kind === "coffin" && !it.used) {
    it.used = true;
    const hp = [1100, 2250, 5500, 9000][it.idx];
    const dmg = [20, 25, 30, 35][it.idx];
    const kb = [1, 2, 3, 4][it.idx];
    spawnEnemy(g, "coffin", scaleHp(g, hp, false, true, false), scaleDmg(g, dmg, false), 7, {
      boss: true,
      flying: true,
      executable: false,
      kb,
    });
    return true;
  }
  if (it.kind === "micro" && it.uses <= 0) {
    g.interact = g.interact.filter((x) => x !== it);
    save.counters.microBoom = (save.counters.microBoom ?? 0) + 1;
    if ((save.counters.microBoom ?? 0) >= 50) grantHat(save, "micro");
    return true;
  }
  if (it.kind === "micro" && it.uses > 0) {
    const price = nextChestPrice(g);
    if (g.gold < price) return false;
    const owned = Object.keys(g.items).filter((id) => ITEM_BY_ID[id]?.rarity === it.rarity);
    if (!owned.length) return false;
    g.gold -= price;
    it.uses--;
    const take = owned[Math.floor(Math.random() * owned.length)];
    ungrantItem(g, take);
    const givePool = owned.filter((id) => (g.items[id] ?? 0) < ITEM_BY_ID[id].cap);
    const give = givePool[Math.floor(Math.random() * givePool.length)];
    grantItem(g, give, save);
    if (g.microwaveStreak === give) g.microwaveCount++;
    else {
      g.microwaveStreak = give;
      g.microwaveCount = 1;
    }
    if (give === "icecrystal" && g.microwaveCount >= 3) completeQuest(save, "q-frost");
    if (give === "cheese" && g.microwaveCount >= 3) completeQuest(save, "q-moldy");
    return true;
  }
  if (it.kind === "vendor") {
    const stock = [];
    for (let n = 0; n < 3; n++) {
      const rolled = rollItemRarity(S(g, "luck") * 0.5, Math.random);
      const rarity = ITEM_RANK[rolled] > ITEM_RANK[it.rarity] ? rolled : it.rarity;
      const pool = ITEMS.filter((i) => i.rarity === rarity && itemOpen(g, save, i));
      const item = pool[Math.floor(Math.random() * pool.length)];
      if (!item) continue;
      const mul = rarity === "common" ? 1 : rarity === "rare" ? 2 : rarity === "epic" ? 4 : 8;
      const spread = 0.9 + Math.random() * 0.2;
      stock.push({
        id: item.id,
        price: Math.round(30 * Math.pow(1.22, 0.65 * g.chestsOpened) * g.stage * mul * S(g, "chestPrice") * spread),
      });
    }
    g.overlay = { kind: "vendor", stock };
    g.vendorRarity = it.rarity;
    return true;
  }
  if (it.kind === "secret" && !it.used) {
    it.used = true;
    if (it.id === "disc") {
      grant(save, "wep:rang");
      completeQuest(save, "q-rang");
      if (!chal(g)?.noWeapons && g.weapons.length < weaponSlots(save) && !g.weapons.some((w) => w.id === "rang")) {
        g.weapons.push(makeWeapon("rang"));
      }
    }
    if (it.id === "cage") {
      if (!g.goldKey) {
        it.used = false;
        return false;
      }
      completeQuest(save, "q-climber");
    }
    if (it.id === "lang") spawnEnemy(g, "lang", scaleHp(g, 10000, false, true, false), scaleDmg(g, 45, false), 8.5, { miniboss: true, kb: 2 });
    if (it.id === "bandit") spawnEnemy(g, "bandit", scaleHp(g, 11000, false, true, false), scaleDmg(g, 50, false), 10, { miniboss: true, kb: 4 });
    if (it.id === "statue") spawnEnemy(g, "undead", scaleHp(g, 4000, false, true, false), scaleDmg(g, 40, false), 6, { boss: true });
    if (it.id === "dgrave") spawnEnemy(g, "dgrave", scaleHp(g, 1800, false, true, false), scaleDmg(g, 30, false), 6, { boss: true });
    if (it.id === "steve") spawnEnemy(g, "steve", 2147483647, 2147483647, 6.5, { boss: true, executable: false, kb: 1e10 });
    return true;
  }
  return false;
}

function useInteract(g: GameState, it: Interact, save: SaveData): void {
  if (applyInteract(g, it, save)) summonGhosts(g);
}

function fillVaultLoot(g: GameState): void {
  if (g.vaultLoot.length) return;
  const pots = 16 + Math.floor(Math.random() * 5);
  g.vaultLeft = 6 + pots;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.vaultLoot.push({ kind: "chest", x: Math.cos(a) * 10, z: Math.sin(a) * 10, free: false, vault: true });
  }
  for (let i = 0; i < pots; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 4 + Math.random() * 8;
    g.vaultLoot.push({
      kind: "pot",
      x: Math.cos(a) * d,
      z: Math.sin(a) * d,
      big: i % 5 === 0,
      silver: false,
      pumpkin: false,
      vault: true,
    });
  }
}

function enterVault(g: GameState, save: SaveData): void {
  if (g.inVault) return;
  if (!g.vaultOpened) {
    fillVaultLoot(g);
    g.vaultOpened = true;
    g.cryptT = 0;
    grantItem(g, "snek", save);
    completeQuest(save, "q-snek");
  }
  g.stashInteract = g.interact;
  g.stashEnemies = g.enemies;
  g.stashPx = g.px;
  g.stashPz = g.pz;
  g.interact = [...g.vaultLoot, { kind: "cryptexit", x: 0, z: -12 }];
  if (g.map === "fog" && g.phase === "swarm") g.interact.push({ kind: "portal", x: 0, z: 12 });
  g.enemies = [];
  g.shots = [];
  g.px = 0;
  g.pz = 0;
  g.py = 0.05;
  g.inVault = true;
}

function leaveVault(g: GameState, save: SaveData): void {
  if (!g.inVault) return;
  g.vaultLoot = g.interact.filter((it) => (it.kind === "chest" || it.kind === "pot") && it.vault);
  g.vaultLeft = g.vaultLoot.length;
  g.interact = g.stashInteract;
  g.enemies = g.stashEnemies;
  g.px = 8;
  g.pz = -6;
  g.inVault = false;
  const c = chal(g);
  if (c?.vault) {
    g.overlay = { kind: "won" };
    g.over = true;
    finishChallenge(g, save);
    tickQuests(g, save);
  }
}

function checkVault(g: GameState, save: SaveData): void {
  if (!g.inVault) return;
  if (g.vaultLeft > 0) return;
  completeQuest(save, "q-steelpot");
  const skin = SKINS.find((s) => s.charId === g.charId && s.unlock !== "default" && s.unlock.kind === "crypt");
  if (skin && skin.unlock !== "default" && skin.unlock.kind === "crypt" && g.cryptT <= skin.unlock.sec) grantSkin(save, skin.id);
}

export function buyVendor(g: GameState, id: string, price: number, save: SaveData): void {
  if (g.gold < price) return;
  g.gold -= price;
  grantItem(g, id, save);
  g.overlay = { kind: "none" };
  const rarity = g.vendorRarity || "common";
  save.counters[`vendor:${rarity}`] = (save.counters[`vendor:${rarity}`] ?? 0) + 1;
  if ((save.counters["vendor:common"] ?? 0) >= 100) grantHat(save, "shadyblack");
  if ((save.counters["vendor:rare"] ?? 0) >= 80) grantHat(save, "shadyblue");
  if ((save.counters["vendor:epic"] ?? 0) >= 60) grantHat(save, "shadypink");
  if ((save.counters["vendor:legendary"] ?? 0) >= 50) grantHat(save, "shadygold");
}

export function pickStat(g: GameState, index: number): void {
  if (g.overlay.kind !== "stats") return;
  const o = g.overlay.offers[index];
  if (!o) return;
  const wrench = 1 + 0.075 * (g.items.wrench ?? 0);
  applyOfferStat(g, o.stat, OFFER_MULT[o.rarity] * wrench);
  g.overlay = { kind: "none" };
}

export function acceptBalance(g: GameState): void {
  if (g.overlay.kind !== "balance") return;
  mulStat(g.stats, g.overlay.trade.up, 2);
  mulStat(g.stats, g.overlay.trade.down, 0.5);
  g.overlay = { kind: "none" };
}

export function refreshOffers(g: GameState, save: SaveData): void {
  if (g.overlay.kind !== "level") return;
  const charges = (save.shop.refresh ?? 0) + (save.runs >= 6 ? 1 : 0);
  if (g.refreshUsed >= charges) return;
  const cost = rsbGoldCost(g.refreshUsed);
  if (g.gold < cost) return;
  g.gold -= cost;
  g.refreshUsed++;
  const offers = rollOffers(g, save);
  g.overlay = offers.length ? { kind: "level", offers } : { kind: "none" };
}

export function skipOffer(g: GameState, save: SaveData): void {
  if (g.overlay.kind !== "level") return;
  const charges = (save.shop.skip ?? 0) + (save.runs >= 3 ? 1 : 0);
  if (g.skipUsed >= charges) return;
  const cost = rsbGoldCost(g.skipUsed);
  if (g.gold < cost) return;
  g.gold -= cost;
  g.skipUsed++;
  g.overlay = { kind: "none" };
}

export function banishChest(g: GameState, save: SaveData): void {
  if (g.overlay.kind !== "chest") return;
  const charges = (save.shop.banish ?? 0) + (save.runs >= 9 ? 1 : 0);
  if (g.banishUsed >= charges) return;
  const cost = rsbGoldCost(g.banishUsed);
  if (g.gold < cost) return;
  g.gold -= cost;
  g.banishUsed++;
  g.banned.push(g.overlay.item);
  g.overlay = { kind: "none" };
}

export function banishOffer(g: GameState, index: number, save: SaveData): void {
  if (g.overlay.kind !== "level") return;
  const charges = (save.shop.banish ?? 0) + (save.runs >= 9 ? 1 : 0);
  if (g.banishUsed >= charges) return;
  const offer = g.overlay.offers[index];
  if (!offer) return;
  const cost = rsbGoldCost(g.banishUsed);
  if (g.gold < cost) return;
  g.gold -= cost;
  g.banishUsed++;
  g.banned.push(offer.id);
  const offers = rollOffers(g, save);
  g.overlay = offers.length ? { kind: "level", offers } : { kind: "none" };
}

function tickScript(g: GameState, save: SaveData): void {
  const map = MAP_BY_ID[g.map];
  const t = g.stageT;
  const vaultStage = g.inVault && g.phase === "stage";
  const liveEnemies = g.enemies;
  const liveX = g.px;
  const liveZ = g.pz;
  if (vaultStage) {
    g.enemies = g.stashEnemies;
    g.px = g.stashPx;
    g.pz = g.stashPz;
  }
  const fire = (key: string, fn: () => void) => {
    if (g.scriptFired.includes(key)) return;
    g.scriptFired.push(key);
    fn();
  };
  const timer = map.timers[Math.min(g.stage, map.timers.length) - 1];
  if (g.phase === "stage") {
    const events = STAGE_EVENTS[g.map][Math.min(g.stage, STAGE_EVENTS[g.map].length) - 1] ?? [];
    events.forEach((ev, i) => {
      if (t >= ev.at) {
        fire(`ev${i}`, () => {
          if (ev.kind === "mini") {
            g.miniEventUntil = t + ev.dur;
            g.miniSpawnAt = g.realT;
            if (!g.minibossDeck.length) g.minibossDeck = shuffleDeck(MAP_BY_ID[g.map].miniboss, Math.random);
            const id = g.minibossDeck.shift() ?? MAP_BY_ID[g.map].miniboss[0];
            const def = MINIBOSS[id];
            const n = 1 + g.bossCurses;
            for (let k = 0; k < n; k++) {
              const elite = rollElite(g, def.elite);
              spawnEnemy(g, id, scaleHp(g, def.hp, elite, true, false), scaleDmg(g, def.dmg, elite), def.speed, {
                miniboss: true,
                elite,
                kb: def.kb,
                flying: def.flying ?? false,
              });
            }
          } else {
            g.swarmEventUntil = t + ev.dur;
            g.swarmEventEnemy = ev.enemy;
          }
        });
      }
    });
    const bossAt = Math.min(timer * 0.45, 270, (chal(g)?.timeLimit || 1e9) * 0.4);
    if (!g.stageBossUp && t >= bossAt) {
      g.stageBossUp = true;
      g.bossSpawnAt = g.realT;
      g.bossTookDamage = false;
      const n = 1 + g.bossCurses;
      for (let k = 0; k < n; k++) {
        spawnEnemy(g, "stageboss", scaleHp(g, 1800, false, true, false), scaleDmg(g, 40, false), 7, {
          boss: true,
          kb: 8,
        });
      }
    }
    if (g.stageBossUp && !g.enemies.some((e) => e.kind === "stageboss" && e.hp > 0)) {
      if (g.bossCurses >= 2) completeQuest(save, "q-speedboi");
      armSwarm(g);
    }
    if (t >= timer) armSwarm(g);
  }
  if (g.phase === "bossmap" && !g.enemies.some((e) => e.boss && e.hp > 0)) {
    const hps = map.boss.hp;
    if (g.bossPhase + 1 < hps.length) {
      g.bossPhase++;
      spawnEnemy(
        g,
        "final",
        scaleHp(g, hps[g.bossPhase], false, true, false),
        scaleDmg(g, finalBossDmg(g, map.boss.dmg), false),
        g.bossPhase >= 2 ? 3 : 7,
        { boss: true, flying: g.map === "fog", executable: g.map !== "fog", kb: g.bossPhase >= 2 ? 999 : 2 },
      );
    } else if (!g.interact.some((it) => it.kind === "portal")) {
      g.interact.push({ kind: "portal", x: g.px + 4, z: g.pz });
      if (g.map === "yard") completeQuest(save, g.tier === 1 ? "q-sparks" : g.tier === 2 ? "q-broker" : "q-hex");
      if (g.map === "dune" && g.tier === 1) completeQuest(save, "q-shade");
      if (g.map === "dune" && g.tier === 2) completeQuest(save, "q-leech");
      if (g.map === "fog") completeQuest(save, "q-scythe");
      save.counters.finals = (save.counters.finals ?? 0) + 1;
      const t3 = g.tier === 3 || g.map === "fog";
      if (t3) {
        const skin = SKINS.find((s) => s.charId === g.charId && s.unlock !== "default" && s.unlock.kind === "t3final");
        if (skin) grantSkin(save, skin.id);
      }
      if (g.charId === "plague" && t3 && (g.items.cheese ?? 0) >= 8 && (g.items.snek ?? 0) >= 1) grantHat(save, "cheesy");
      if (g.charId === "warden" && g.map === "yard" && g.tier === 3) {
        const have = ["sword", "hero", "corrupt", "scythe"];
        if (have.every((id) => g.weapons.some((w) => w.id === id) || g.killWeapons.includes(id))) grantHat(save, "iron");
      }
      if (g.charId === "sprint" && g.map === "fog" && g.realT - g.finalAt < 60) grantHat(save, "shades");
      if (g.charId === "flex" && g.map === "yard" && g.tier === 3 && g.hat === "kevin" && g.realT - g.finalAt < 60) {
        grantSkin(save, "titan-kevin");
      }
      if ((save.counters.finals ?? 0) >= 2) completeQuest(save, "q-energy");
    }
  }
  if (vaultStage) {
    g.stashEnemies = g.enemies;
    g.enemies = liveEnemies;
    g.px = liveX;
    g.pz = liveZ;
  }
  void save;
}

function startSwarm(g: GameState, save: SaveData): void {
  if (g.phase === "swarm") return;
  g.swarmWait = 0;
  if (g.map === "dune" && g.stage === 1 && g.charId === "shade" && g.bossCurses >= 2) grantHat(save, "headset");
  g.phase = "swarm";
  g.swarmT = 0;
  if (g.map !== "fog" || g.inVault) g.interact.push({ kind: "portal", x: g.inVault ? 0 : g.px + 6, z: g.inVault ? 12 : g.pz + 2 });
  const c = chal(g);
  if (c?.winOnSwarm) {
    g.overlay = { kind: "won" };
    g.over = true;
    if (save) finishChallenge(g, save);
  }
}

function growSpawnPool(g: GameState): void {
  const map = MAP_BY_ID[g.map];
  const want = Math.min(map.enemies.length, 1 + Math.floor(g.stageT / 60));
  while (g.spawnPool.length < want) {
    const open = map.enemies.filter((e) => g.stageT >= e.fromSec && !g.spawnPool.includes(e.id));
    if (!open.length) break;
    g.spawnPool.push(open[Math.floor(Math.random() * open.length)].id);
  }
}

function spawnTick(g: GameState, dt: number): void {
  if (g.inVault && g.phase !== "bossmap") return;
  const map = MAP_BY_ID[g.map];
  growSpawnPool(g);
  const progress = clamp(g.stageT / (map.timers[g.stage - 1] ?? 600), 0, 1);
  const stageIdx = g.stage - 1;
  const c = chal(g);
  const mul = (1 + 0.7 * S(g, "difficulty") + 0.4 * stageIdx) * S(g, "enemyAmount") * (c?.enemyCount ?? 1);
  let target = (5 + 200 * progress) * mul;
  if (swarming(g)) {
    const cap = g.swarmT < 120 ? 400 : 300;
    target = Math.min(Math.min(2.5 * g.swarmT, cap) * mul, cap);
  }
  target = Math.min(550, target);
  const alive = g.enemies.filter((e) => e.hp > 0 && !e.ally).length;
  if (alive >= target) return;
  const rate = (g.stageT < g.miniEventUntil ? 4.5 : 18) * (swarming(g) ? mul : 1);
  g.spawnBudget += dt * rate;
  while (g.spawnBudget >= 1 && g.enemies.filter((e) => e.hp > 0 && !e.ally).length < target) {
    if (swarming(g)) {
      let ghost = SWARM_GHOSTS[0];
      for (const row of SWARM_GHOSTS) if (g.swarmT >= row.from) ghost = row;
      if (g.spawnBudget < 1) break;
      g.spawnBudget -= 1;
      const elite = rollElite(g, ghost.elite);
      spawnEnemy(g, ghost.id, scaleHp(g, ghost.hp, elite, false, false, true), scaleDmg(g, ghost.dmg, elite), ghost.speed * 1.2, {
        flying: true,
        elite,
        executable: ghost.executable,
        kb: ghost.kb,
      });
    } else if (g.stageT < g.swarmEventUntil && g.swarmEventEnemy) {
      const def = map.enemies.find((e) => e.id === g.swarmEventEnemy) ?? map.enemies[0];
      if (g.spawnBudget < def.credits) break;
      g.spawnBudget -= def.credits;
      const elite = rollElite(g, def.elite);
      spawnEnemy(g, def.id, scaleHp(g, def.hp, elite, false, false), scaleDmg(g, def.dmg, elite), def.speed, {
        flying: def.flying,
        elite,
        executable: def.executable,
        kb: def.kb,
      });
    } else {
      const pool = map.enemies.filter((e) => g.spawnPool.includes(e.id));
      const def = pool[Math.floor(Math.random() * pool.length)] ?? map.enemies[0];
      if (g.spawnBudget < def.credits) break;
      g.spawnBudget -= def.credits;
      const elite = rollElite(g, def.elite);
      spawnEnemy(
        g,
        def.id,
        scaleHp(g, def.hp, elite, false, false),
        scaleDmg(g, def.dmg, elite),
        def.speed,
        { flying: def.flying, elite, executable: def.executable, kb: def.kb },
      );
    }
  }
}

export function step(g: GameState, input: Input, dtRaw: number, save: SaveData): void {
  if (g.over) return;
  if (g.overlay.kind !== "none") return;
  g.cannonFired = 0;
  const dt = dtRaw * (g.powerT.freeze ? 0.15 : g.powerT.speedboi ? 0.3 : 1);
  const c = chal(g);
  g.stageT += dtRaw * g.clock;
  g.realT += dtRaw;
  if (g.inVault) g.cryptT += dtRaw;
  if (g.phase !== "bossmap") g.runT += dtRaw * g.clock;
  if (swarming(g)) g.swarmT += dtRaw * g.clock;
  if (g.swarmWait > 0) {
    g.swarmWait -= dtRaw * g.clock;
    if (g.swarmWait <= 0) {
      g.swarmWait = 0;
      startSwarm(g, save);
    }
  }
  if (c?.timeLimit && g.runT > c.timeLimit && !g.over) {
    g.hp = 0;
    g.over = true;
    g.overlay = { kind: "dead" };
  }
  g.noHitT += dtRaw;
  if (g.noHitT >= 120) completeQuest(save, "q-aura");

  const speed =
    (MOVE + (g.powerT.feathers ? 2.2 * (g.items.feathers ?? 0) : 0)) *
    S(g, "moveSpeed") *
    (g.powerT.haste ? 1.75 * S(g, "powerupBoost") : 1) *
    (g.powerT.cloak ? 1 + 0.3 * Math.max(1, g.cloakStacks) : 1) *
    (g.powerT.shroud ? 1.3 : 1);
  let wishX = input.mx;
  let wishZ = input.mz;
  if (c?.invert) {
    wishX = -wishX;
    wishZ = -wishZ;
  }
  if (c?.afk) {
    wishX = 0;
    wishZ = 0;
  }
  g.carried = false;
  for (const z of g.zones) {
    if (z.kind !== "lift") continue;
    z.x += Math.sin(z.ang ?? 0) * 4 * dt;
    z.z += Math.cos(z.ang ?? 0) * 4 * dt;
    if (Math.abs(z.x) > 40) z.ang = (z.ang ?? 0) + Math.PI;
    if (Math.abs(z.z) > 40) z.ang = (z.ang ?? 0) + Math.PI;
    if (dist2(g.px, g.pz, z.x, z.z) < z.r * z.r) {
      g.carried = true;
      g.grounded = false;
      g.px += Math.sin(z.ang ?? 0) * 6 * dt;
      g.pz += Math.cos(z.ang ?? 0) * 6 * dt;
      g.py = Math.max(g.py, terrainY(g, g.px, g.pz) + 2.4);
    }
  }
  const moving = Math.hypot(wishX, wishZ) > 0.1;
  if (moving) {
    g.yaw = Math.atan2(wishX, wishZ);
    g.vx = wishX * speed;
    g.vz = wishZ * speed;
    g.idleT = 0;
    g.stillDmg = Math.max(0, g.stillDmg - dt);
    if (CHAR_BY_ID[g.charId].verb === "charge") g.charge = Math.min(100, g.charge + dt * 18);
    if (g.items.sneakers) g.gold += (0.1 + 0.05 * ((g.items.sneakers ?? 1) - 1)) * Math.hypot(g.vx, g.vz) * dt;
  } else {
    g.vx *= 0.8;
    g.vz *= 0.8;
    g.idleT += dt;
    if (g.items.idle) g.stillDmg = Math.min(1 * g.items.idle, g.stillDmg + 0.04 * dt);
  }

  const ground = terrainY(g, g.px, g.pz);
  if (input.jump && !c?.afk && (g.grounded || g.jumpsLeft > 0)) {
    if (!g.grounded) g.jumpsLeft--;
    g.vy = 6 + S(g, "jump") * 0.55;
    g.grounded = false;
    if (g.items.feathers) g.powerT.feathers = 0.8;
  }
  if (CHAR_BY_ID[g.charId].verb === "float" && input.jump && !g.grounded) g.vy = Math.max(g.vy, 1.5);
  if (input.slam && !g.grounded) g.vy = -22;
  if (input.slam && CHAR_BY_ID[g.charId].verb === "charge" && g.charge >= 20) {
    const burst = 8 + g.charge * 0.35;
    for (const e of g.enemies) {
      if (dist2(g.px, g.pz, e.x, e.z) < 36) deal(g, e, burst * S(g, "damage"), save, "dagger", 2, false);
    }
    g.charge = 0;
  }
  g.vy -= GRAV * dt;
  const edge = g.inVault ? 15 : WORLD;
  g.px = clamp(g.px + g.vx * dt, -edge, edge);
  g.pz = clamp(g.pz + g.vz * dt, -edge, edge);
  if (CHAR_BY_ID[g.charId].verb === "climb" && g.grounded && moving) {
    const wall = Math.abs(g.px) > WORLD - 1.6 || Math.abs(g.pz) > WORLD - 1.6;
    if (wall) {
      g.vy = 5 + S(g, "jump") * 0.4;
      g.grounded = false;
    }
  }
  g.py += g.vy * dt;
  if (g.py <= ground + 0.05) {
    if (!g.grounded && g.vy < -16) {
      const slammed = g.vy <= -21;
      const hug = Math.abs(Math.hypot(g.px, g.pz) - 42) < 2.4;
      if (!slammed) {
        const fall = (-g.vy - 16) * (1 - S(g, "fallReduce"));
        if (fall > 0 && hug) {
          g.wallSaves++;
          save.counters.wall = (save.counters.wall ?? 0) + 1;
          if ((save.counters.wall ?? 0) >= 10) completeQuest(save, "q-wall");
        } else if (fall > 0) hurtPlayer(g, fall, false, save);
      }
      for (const e of g.enemies) {
        if (dist2(g.px, g.pz, e.x, e.z) < 9) deal(g, e, 12 * S(g, "damage"), save, "slam", 3, false);
      }
    }
    g.py = ground + 0.05;
    g.vy = 0;
    g.grounded = true;
    g.jumpsLeft = Math.floor(S(g, "extraJumps"));
  }

  if (input.flex && CHAR_BY_ID[g.charId].verb === "flex" && g.flexCd <= 0) {
    g.flexStacks++;
    g.flexCd = Math.max(0.6, 4 - 0.2 * (g.level - 1));
  }
  g.flexCd -= dt;
  g.markCd -= dt;
  if (CHAR_BY_ID[g.charId].verb === "mark" && g.markCd <= 0) {
    g.markCd = Math.max(1, 8 * Math.pow(0.96, g.level - 1));
    for (const e of g.enemies) {
      if (e.mark <= 0 || e.hp <= 0) continue;
      deal(g, e, e.mark * 0.75 * (8 + g.level) * S(g, "damage"), save, "sniper", 1, false);
      e.mark = 0;
    }
  }

  if (g.items.speedCd) g.items.speedCd -= dt;
  if (g.items.barrelCd) g.items.barrelCd -= dt;
  g.glovesCd -= dt;
  g.daggerCd -= dt;
  g.diceT += dt;
  if (g.diceT >= 60) {
    g.diceT = 0;
    g.diceUps = 0;
  }
  heal(g, (S(g, "regen") / 60) * dt);
  if (g.items.campfire && g.idleT > 0.6) heal(g, (1100 / 60) * g.items.campfire * dt);
  if (g.items.slurpTick) g.items.slurpTick -= dt;
  if (g.items.moldTick) g.items.moldTick -= dt;
  if (g.items.mittTick) g.items.mittTick -= dt;
  if (g.items.mirrorCd) g.items.mirrorCd -= dt;
  if (g.items.beaconTick) g.items.beaconTick -= dt;
  if (lavaHot(g) && Math.abs(g.px) < 75 && Math.abs(g.pz) < 75) {
    hurtPlayer(g, 20 * dt, false, save, true, true);
  }
  if (g.items.bob) {
    g.items.bobTick = (g.items.bobTick ?? 0) + Math.hypot(g.vx, g.vz) * dt;
    if ((g.items.bobTick ?? 0) >= 14) {
      g.items.bobTick = 0;
      spawnEnemy(g, "ally", 20, 12 * 1.5 * g.items.bob, 7, {
        ally: true,
        flying: true,
        life: 10 * S(g, "duration"),
      });
    }
  }
  if (g.items.boblight) {
    g.items.boblightTick = (g.items.boblightTick ?? 45) - dt;
    if ((g.items.boblightTick ?? 0) <= 0) {
      g.items.boblightTick = Math.max(5, 45 - 3 * g.items.boblight);
      const r = Math.min(250, 50 + 10 * g.items.boblight);
      for (const e of g.enemies) {
        if (!bossLike(e) && dist2(g.px, g.pz, e.x, e.z) < r * r) {
          if (e.kind === "red" && Math.random() > 0.33) continue;
          killEnemy(g, e, save, "boblight");
        }
      }
    }
  }

  for (const key of Object.keys(g.powerT)) {
    g.powerT[key] -= dtRaw;
    if (g.powerT[key] <= 0) {
      delete g.powerT[key];
      if (key === "cloak") g.cloakStacks = 0;
      if (key === "shield") {
        g.shield = Math.max(0, g.shield - g.powerShield);
        g.powerShield = 0;
      }
    }
  }

  if (CHAR_BY_ID[g.charId].verb === "hoarder") {
    g.hoardT += dtRaw;
    if (g.hoardT >= g.hoardGap) {
      g.hoardT = 0;
      g.hoardGap = Math.min(120, g.hoardGap + 2.5);
      g.interact.push({ kind: "chest", x: g.px + 2, z: g.pz, free: true });
    }
  }

  const plate = g.weapons.find((w) => w.id === "aegis");
  if (plate) {
    const max = plate.proj + Math.floor(S(g, "quantity"));
    if (g.aegisLeft < max) {
      g.aegisWait -= dt;
      if (g.aegisWait <= 0) {
        g.aegisLeft++;
        g.aegisWait += 1.5 / Math.max(0.2, S(g, "attackSpeed"));
      }
    }
  }

  for (const w of g.weapons) {
    w.cd -= dt;
    let guard = 0;
    while (w.cd <= 0 && guard++ < 8) {
      if (w.id !== "aegis") fireWeapon(g, w, save);
      w.cd += weaponCycle(WEAPON_BY_ID[w.id], w, g);
    }
  }

  if (g.items.energy) {
    g.items.energyTick = (g.items.energyTick ?? 0) + dt;
    if ((g.items.energyTick ?? 0) >= 4) {
      g.items.energyTick = 0;
      const n = 4 + 2 * (g.items.energy - 1);
      for (let i = 0; i < n; i++) {
        const t = nearest(g, g.px, g.pz, 70);
        if (t) deal(g, t, (2 * (8 + g.level) + 8) * S(g, "damage"), save, "energy", 1, false);
      }
    }
  }
  if (g.items.holy) {
    g.items.holyTick = (g.items.holyTick ?? 0) + dt;
    if ((g.items.holyTick ?? 0) >= 1.5) {
      g.items.holyTick = 0;
      const r = (5 + g.items.holy) * S(g, "size");
      if (g.tickHeal > 0) {
        for (const e of g.enemies) {
          if (dist2(g.px, g.pz, e.x, e.z) < r * r) {
            deal(g, e, (8 + g.level) * 0.5 * g.tickHeal * S(g, "damage"), save, "holy", 0, false);
          }
        }
      }
      g.tickHeal = 0;
    }
  }
  if (g.items.doll) {
    g.items.dollTick = (g.items.dollTick ?? 0) + dt;
    if ((g.items.dollTick ?? 0) >= 1) {
      g.items.dollTick = 0;
      const cap = 2 * g.items.doll;
      let cursed = g.enemies.filter((e) => e.cursed > 0 && !e.ally).length;
      let n = 0;
      for (const e of g.enemies) {
        if (cursed >= cap || n >= 5) break;
        if (e.cursed <= 0 && e.hp > 0 && !e.ally) {
          e.cursed = 4;
          cursed++;
          n++;
        }
      }
    }
  }

  for (const s of g.shots) {
    if (s.homing) {
      const t = nearest(g, s.x, s.z, 30);
      if (t) {
        const dx = t.x - s.x;
        const dz = t.z - s.z;
        const len = Math.hypot(dx, dz) || 1;
        s.vx += (dx / len) * 30 * dt;
        s.vz += (dz / len) * 30 * dt;
      }
    }
    if (s.returning && s.life < 0.6) {
      s.vx = (g.px - s.x) * 3;
      s.vz = (g.pz - s.z) * 3;
    }
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.life -= dt;
    for (const e of g.enemies) {
      if (e.hp <= 0 || e.ally || s.life <= 0 || s.hit.includes(e.id)) continue;
      if (dist2(s.x, s.z, e.x, e.z) < (s.r + e.r) * (s.r + e.r)) {
        deal(g, e, s.dmg, save, s.weapon, s.kb, s.weapon !== "flask");
        s.hit.push(e.id);
        if (s.explode > 0) {
          for (const o of g.enemies) {
            if (o.id !== e.id && !o.ally && dist2(s.x, s.z, o.x, o.z) < s.explode * s.explode) deal(g, o, s.dmg * 0.6, save, s.weapon, s.kb, true);
          }
          s.life = 0;
          break;
        } else if (s.bounce > 0) {
          s.bounce--;
          const t = g.enemies.find((o) => o.hp > 0 && !o.ally && !s.hit.includes(o.id));
          if (t) {
            const dx = t.x - s.x;
            const dz = t.z - s.z;
            const len = Math.hypot(dx, dz) || 1;
            const spd = Math.hypot(s.vx, s.vz);
            s.vx = (dx / len) * spd;
            s.vz = (dz / len) * spd;
          }
        } else if (s.pierce > 1) s.pierce--;
        else {
          s.life = 0;
          break;
        }
      }
    }
    if (s.weapon === "flask" && s.life <= 0) {
      const w = g.weapons.find((row) => row.id === "flask")!;
      const size = Math.min(WEAPON_BY_ID.flask.sizeCap, w.size * S(g, "size"));
      g.zones.push({
        x: s.x,
        z: s.z,
        r: 2.2 * size,
        life: flaskTime(g),
        dmg: s.dmg,
        kind: "poison",
        weapon: "flask",
        proc: 0.9,
      });
    }
  }
  g.shots = g.shots.filter((s) => s.life > 0);

  for (const z of g.zones) {
    z.life -= dt;
    if (z.chase) {
      const dx = g.px - z.x;
      const dz = g.pz - z.z;
      const len = Math.hypot(dx, dz) || 1;
      z.x += (dx / len) * z.chase * dt;
      z.z += (dz / len) * z.chase * dt;
    }
    if (z.arm && z.arm > 0) {
      z.arm -= dt;
      continue;
    }
    if (z.kind === "orbit") {
      z.ang = (z.ang ?? 0) + dt * (z.spd ?? 1.5) * S(g, "projSpeed");
      z.x = g.px + Math.cos(z.ang) * 2.4 * S(g, "size");
      z.z = g.pz + Math.sin(z.ang) * 2.4 * S(g, "size");
    }
    if (z.kind === "tornado") {
      const spd = z.spd ?? 20;
      z.x += Math.sin(z.ang ?? 0) * spd * dt;
      z.z += Math.cos(z.ang ?? 0) * spd * dt;
    }
    if (z.kind === "hole") {
      const spd = z.spd ?? 20;
      z.x += Math.sin(z.ang ?? 0) * spd * 0.15 * dt;
      z.z += Math.cos(z.ang ?? 0) * spd * 0.15 * dt;
      for (const e of g.enemies) {
        const dx = z.x - e.x;
        const dz = z.z - e.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d < z.r * 1.6) {
          e.x += (dx / d) * 6 * dt;
          e.z += (dz / d) * 6 * dt;
        }
      }
    }
    if (z.kind === "cone") {
      const dirx = Math.sin(z.ang ?? 0);
      const dirz = Math.cos(z.ang ?? 0);
      z.x = g.px;
      z.z = g.pz;
      for (const e of g.enemies) {
        const dx = e.x - g.px;
        const dz = e.z - g.pz;
        const d = Math.hypot(dx, dz);
        if (d < z.r && (dx * dirx + dz * dirz) / (d || 1) > 0.5) {
          zoneDeal(g, e, z.dmg * dt * 2, save, z);
        }
      }
      continue;
    }
    if (z.kind === "beam") {
      const target = nearest(g, g.px, g.pz, 36);
      if (target) {
        z.x = target.x;
        z.z = target.z;
        const steps = 8;
        const hit = new Set<number>();
        for (let i = 1; i <= steps; i++) {
          const x = g.px + ((target.x - g.px) * i) / steps;
          const zz = g.pz + ((target.z - g.pz) * i) / steps;
          for (const e of g.enemies) {
            if (hit.has(e.id)) continue;
            if (dist2(x, zz, e.x, e.z) < z.r * z.r) {
              hit.add(e.id);
              zoneDeal(g, e, z.dmg * dt * 2, save, z);
            }
          }
        }
      }
      continue;
    }
    if (z.kind === "hazard") {
      if (dist2(z.x, z.z, g.px, g.pz) < z.r * z.r) {
        if (z.once) {
          if (!z.struck) {
            hurtPlayer(g, z.dmg, true, save);
            z.struck = true;
          }
        } else if (z.pulse) hurtPlayer(g, z.dmg, true, save);
      }
      continue;
    }
    if (z.kind === "lamp") {
      for (const e of g.enemies) {
        if (e.hp <= 0) continue;
        if (dist2(z.x, z.z, e.x, e.z) < (z.r + e.r) * (z.r + e.r)) {
          deal(g, e, z.dmg * dt, save, "boblight", 0, false);
        }
      }
      continue;
    }
    for (const e of g.enemies) {
      if (e.hp <= 0 || e.ally) continue;
      if (dist2(z.x, z.z, e.x, e.z) < (z.r + e.r) * (z.r + e.r)) {
        if (z.kind === "mine") {
          if (z.life <= 0) break;
          for (const o of g.enemies) {
            if (o.hp > 0 && !o.ally && dist2(z.x, z.z, o.x, o.z) < (z.r + o.r) * (z.r + o.r)) deal(g, o, z.dmg, save, z.weapon, 4, true);
          }
          z.life = 0;
          break;
        } else {
          zoneDeal(g, e, z.dmg * dt * 2, save, z);
        }
      }
    }
  }
  g.zones = g.zones.filter((z) => z.life > 0);
  const liveZones = new Set(g.zones.filter((z) => z.id != null).map((z) => `${z.weapon}:${z.id}`));

  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    if (e.ally) {
      e.life -= dt;
      if (e.life <= 0) {
        e.hp = 0;
        continue;
      }
      const prey = nearest(g, e.x, e.z, 40);
      if (prey) {
        const dx = prey.x - e.x;
        const dz = prey.z - e.z;
        const d = Math.hypot(dx, dz) || 1;
        e.x += (dx / d) * e.speed * dt;
        e.z += (dz / d) * e.speed * dt;
        e.y = terrainY(g, e.x, e.z) + 1.4;
        e.hitCd = Math.max(-dt, e.hitCd - dt);
        if (d < 1.2 && e.hitCd <= 0) {
          deal(g, prey, e.dmg * S(g, "damage"), save, "ghost", 0, false);
          e.hitCd += 0.5;
        }
      }
      continue;
    }
    if (e.poisonTicks > 0) {
      e.poisonAcc += dt;
      while (e.poisonAcc + 1e-8 >= 0.5 && e.poisonTicks > 0) {
        e.poisonAcc -= 0.5;
        e.poisonTicks--;
        e.hp -= e.poison * Math.max(1, S(g, "damage") * S(g, "poisonDamage")) * (e.elite ? S(g, "eliteDamage") : 1);
      }
      if (e.poisonTicks <= 0) {
        e.poison = 0;
        e.poisonAcc = 0;
      }
    }
    if (e.burnTicks > 0) {
      e.burnAcc += dt;
      while (e.burnAcc + 1e-8 >= 1 && e.burnTicks > 0) {
        e.burnAcc -= 1;
        e.burnTicks--;
        e.hp -= (8 + g.level) * S(g, "damage") * 0.85;
      }
      if (e.burnTicks <= 0) {
        e.burnAcc = 0;
      }
    }
    if (e.cursed > 0) {
      e.cursed -= dt;
      if (!bossLike(e)) e.hp -= e.maxHp * 0.3 * dt;
      else e.hp -= 0.7 * (8 + g.level) * S(g, "damage") * dt;
    }
    if (e.freezeT > 0) e.freezeT -= dt;
    if (e.stunT > 0) e.stunT -= dt;
    if (e.airborne > 0) e.airborne -= dt;
    if (e.hp <= 0) {
      killEnemy(g, e, save, "dot");
      continue;
    }
    const slow = g.powerT.time || e.stunT > 0 ? 0 : e.freezeT > 0 ? 0.3 : 1;
    const dx = g.px - e.x;
    const dz = g.pz - e.z;
    const d = Math.hypot(dx, dz) || 1;
    const dir = e.kind === "frog" ? -1 : 1;
    const cap = swarming(g) && g.swarmT >= 720 ? Math.min(250, 90 + 6 * (g.swarmT / 60 - 12)) : 90;
    const spd = Math.min(e.speed, cap);
    e.x += dir * (dx / d) * spd * slow * dt;
    e.z += dir * (dz / d) * spd * slow * dt;
    const edge = g.inVault ? 14 : WORLD;
    e.x = clamp(e.x, -edge, edge);
    e.z = clamp(e.z, -edge, edge);
    e.y = terrainY(g, e.x, e.z) + (e.flying ? 1.4 : 0);
    e.hitCd -= dt;
    if (e.kind === "spitter") e.attackCd -= dt;
    for (const key of Object.keys(e.zoneCd)) {
      if (key.includes(":") && !liveZones.has(key)) {
        delete e.zoneCd[key];
        delete e.zoneCrit[key];
        delete e.zoneFork[key];
      } else e.zoneCd[key] = Math.max(-dt, e.zoneCd[key]! - dt);
    }
    if (e.kind === "spitter" && e.attackCd <= 0 && d < 22) {
      const inv = d || 1;
      g.bolts.push({
        x: e.x,
        z: e.z,
        vx: (dx / inv) * 14,
        vz: (dz / inv) * 14,
        dmg: e.dmg,
        life: 2.2,
      });
      e.attackCd = 2;
    }
    if (d < e.r + 0.55 && e.hitCd <= 0) {
      hurtPlayer(g, e.dmg, e.boss || e.miniboss, save);
      e.hitCd = 0.7;
      if (S(g, "thorns") > 0) {
        deal(g, e, S(g, "thorns"), save, "thorns", 0, false);
        if (g.items.quin && Math.random() < 0.5) {
          const r = Math.min(10, (5 + g.items.quin) * S(g, "size"));
          for (const o of g.enemies) {
            if (dist2(e.x, e.z, o.x, o.z) < r * r) deal(g, o, S(g, "thorns") * 0.5, save, "quin", 1, false);
          }
        }
      }
    }
    if ((e.boss || e.miniboss) && e.hp > 0) {
      if (e.specCd <= 0) e.specGap = Math.max(-dt, e.specGap - dt);
      e.specCd -= dt;
      for (const key of Object.keys(e.atkCd)) e.atkCd[key] = Math.max(-dt, (e.atkCd[key] ?? 0) - dt);
      if (e.specGap <= 0 && e.specCd <= 0) bossSpecial(g, e, save);
    }
  }
  g.enemies = g.enemies.filter((e) => e.hp > 0);

  for (const b of g.bolts) {
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.life -= dt;
    if (b.life > 0 && dist2(b.x, b.z, g.px, g.pz) < 0.7) {
      hurtPlayer(g, b.dmg, false, save);
      b.life = 0;
    }
  }
  g.bolts = g.bolts.filter((b) => b.life > 0);

  const pickupR = S(g, "pickup");
  for (const p of g.pickups) {
    const d = Math.hypot(p.x - g.px, p.z - g.pz);
    const reach = g.items.magnet && p.kind === "xp" ? 100 : pickupR;
    if (p.kind !== "power" && d < reach) {
      const pull = Math.max(16, Math.hypot(g.vx, g.vz) + 12);
      const stepLen = Math.min(d, pull * dt);
      const inv = d || 1;
      p.x += ((g.px - p.x) / inv) * stepLen;
      p.z += ((g.pz - p.z) / inv) * stepLen;
      if (g.items.shard && p.kind === "xp") {
        for (const e of g.enemies) {
          if (!e.ally && e.hp > 0 && dist2(p.x, p.z, e.x, e.z) < 1.4) {
            deal(g, e, (4 + g.items.shard) * S(g, "damage"), save, "shard", 0, false);
          }
        }
      }
    }
    if (Math.hypot(p.x - g.px, p.z - g.pz) < 1.1) {
      if (p.kind === "xp") gainXp(g, p.value, save);
      if (p.kind === "gold") g.gold += p.value;
      if (p.kind === "borgar") heal(g, p.value);
      if (p.kind === "power" && p.power) {
        g.usedPower = true;
        const boost = S(g, "powerupBoost");
        if (p.power === "nuke") {
          for (const e of g.enemies) {
            if (!e.boss && !e.ally && dist2(g.px, g.pz, e.x, e.z) < Math.pow(150 * boost, 2)) killEnemy(g, e, save, "nuke");
          }
        }
        if (p.power === "time") g.powerT.time = 12 * boost;
        if (p.power === "haste") g.powerT.haste = 20 * boost;
        if (p.power === "rage") g.powerT.rage = 15 * boost;
        if (p.power === "shield") {
          const add = 25 * boost;
          g.shield += add;
          g.powerShield += add;
          g.powerT.shield = 15 * boost;
        }
        if (p.power === "stonks") g.powerT.stonks = 15 * boost;
        if (p.power === "magnet") {
          for (const xp of g.pickups) if (xp.kind === "xp") {
            xp.x = g.px;
            xp.z = g.pz;
          }
        }
      }
      p.value = -1;
    }
  }
  g.pickups = g.pickups.filter((p) => p.value >= 0);

  let openedChest = false;
  for (const it of g.interact) {
    if (it.kind === "charge" && !it.used) {
      const near = dist2(g.px, g.pz, it.x, it.z) < 16;
      if (near) {
        const rate = 0.18 * (1 + 0.04 * (g.items.wrench ?? 0));
        it.charge = Math.min(1, it.charge + dt * rate);
      } else if (it.charge > 0 && it.charge < 1) g.chargeLeft = true;
      if (it.charge >= 1 && g.overlay.kind === "none") useInteract(g, it, save);
    }
    if (
      it.kind === "charge" &&
      it.used &&
      g.items.beacon &&
      (g.items.beaconTick ?? 0) <= 0 &&
      dist2(g.px, g.pz, it.x, it.z) < Math.pow(8 + 2 * g.items.beacon, 2)
    ) {
      g.items.beaconTick = 0.5;
      heal(g, S(g, "maxHp") * 0.025 * g.items.beacon);
    }
    if (it.kind === "tumble") {
      it.x += it.vx * dt;
      it.z += it.vz * dt;
      if (Math.abs(it.x) > WORLD) it.vx *= -1;
      if (Math.abs(it.z) > WORLD) it.vz *= -1;
    }
    const reach = it.kind === "portal" ? 3.2 : 2.1;
    if (dist2(g.px, g.pz, it.x, it.z) < reach * reach) {
      if (
        it.kind === "pot" ||
        it.kind === "chest" ||
        it.kind === "portal" ||
        it.kind === "secret" ||
        it.kind === "cryptkey" ||
        it.kind === "goldkey" ||
        it.kind === "tumble" ||
        it.kind === "egg" ||
        it.kind === "oldmask"
      ) {
        if (it.kind === "chest" && openedChest) continue;
        const opened = g.chestsOpened;
        useInteract(g, it, save);
        if (it.kind === "chest" && g.chestsOpened > opened) openedChest = true;
      }
    }
  }

  if (g.map === "dune" && g.phase === "stage" && Math.floor(g.stageT / 90) % 2 === 1) {
    g.sandstormUntil = g.stageT + 1;
  }
  if (g.challengeFight && !g.enemies.some((e) => e.challenge && e.hp > 0)) {
    g.challengeFight = false;
    g.interact.push({ kind: "chest", x: g.px + 1, z: g.pz, free: true });
    save.counters.shrineChallenges = (save.counters.shrineChallenges ?? 0) + 1;
  }

  tickScript(g, save);
  spawnTick(g, dtRaw);

  if (save.kills >= 7500) completeQuest(save, "q-revolver");
  if (save.kills >= 12500) completeQuest(save, "q-bloody");
  if (swarming(g) && g.swarmT >= 60) completeQuest(save, "q-ghost");
  if (swarming(g) && g.swarmT >= 120) completeQuest(save, "q-bob");
  if (swarming(g) && g.swarmT >= 360) completeQuest(save, "q-souls");
  if (S(g, "difficulty") >= 0.4) completeQuest(save, "q-skuleg");
  if (S(g, "maxHp") >= 500) completeQuest(save, "q-chonk");
  if (g.projectilesFired >= 5000) completeQuest(save, "q-qty");
  if ((g.items.leechcrystal ?? 0) >= 3) completeQuest(save, "q-kevin");
  const cool = g.tomes.find((t) => t.id === "cooldown");
  const agi = g.tomes.find((t) => t.id === "agility");
  if ((cool?.level ?? 0) >= 5) completeQuest(save, "q-battery");
  if ((agi?.level ?? 0) >= 5) completeQuest(save, "q-socks");
  if ((cool?.level ?? 0) >= 5 && (agi?.level ?? 0) >= 5) completeQuest(save, "q-skates");
  if ((g.tomes.find((t) => t.id === "xp")?.level ?? 0) >= 8) completeQuest(save, "q-echo");
  if ((g.tomes.find((t) => t.id === "regen")?.level ?? 0) >= 8) completeQuest(save, "q-leechcrystal");
  if ((g.tomes.find((t) => t.id === "cursed")?.level ?? 0) >= 10) completeQuest(save, "q-cgloves");
  if ((g.tomes.find((t) => t.id === "attraction")?.level ?? 0) >= 8) completeQuest(save, "q-shard");
  if (g.charId === "sprint" && g.level >= 30) completeQuest(save, "q-demonsoul");
  if (g.charId === "leech" && g.level >= 50) completeQuest(save, "q-cleaver");
  tickQuests(g, save);
}

function tickQuests(g: GameState, save: SaveData): void {
  const k = (id: string) => save.counters[`k:${id}`] ?? 0;
  const c = (id: string) => save.counters[`c:${id}`] ?? 0;
  const e = (id: string) => save.counters[`e:${id}`] ?? 0;
  const tome = (id: string) => g.tomes.find((t) => t.id === id)?.level ?? 0;
  const wep = (id: string) => g.weapons.find((w) => w.id === id)?.level ?? 0;
  if (e("bonewalker") >= 1000) completeQuest(save, "q-sprint");
  if (e("shambler") >= 15000) completeQuest(save, "q-brute");
  if (k("sword") >= 2000) completeQuest(save, "q-axe");
  if (k("sword") >= 5000) completeQuest(save, "q-knuckles");
  if (k("sword") >= 12500) completeQuest(save, "q-exec");
  if (k("rocket") >= 5000) completeQuest(save, "q-cannon");
  if (k("rocket") >= 7500) completeQuest(save, "q-mine");
  if (k("sniper") >= 3000) completeQuest(save, "q-tonic");
  if (k("execute") >= 10000) completeQuest(save, "q-jdagger");
  if (k("frost") >= 50) completeQuest(save, "q-ice");
  if (c("warden") >= 5000) completeQuest(save, "q-armor");
  if (c("sparks") >= 15000) completeQuest(save, "q-rocket");
  if (c("glider") >= 10000) completeQuest(save, "q-eagle");
  if (c("plague") >= 5000) completeQuest(save, "q-gasmask");
  if ((save.counters.tornadoAir ?? 0) >= 100) completeQuest(save, "q-glider");
  if ((save.counters.idle ?? 0) >= 500) completeQuest(save, "q-idle");
  if (tome("damage") >= 7) completeQuest(save, "q-flex");
  if (tome("knockback") >= 10) completeQuest(save, "q-hole");
  if (tome("bloody") >= 12) completeQuest(save, "q-blood");
  if (tome("luck") >= 12) completeQuest(save, "q-dice");
  if (tome("precision") >= 10) completeQuest(save, "q-sniper");
  if (wep("lightning") >= 15) completeQuest(save, "q-dagger");
  if (tome("thorns") >= 9) completeQuest(save, "q-aegis");
  if (tome("cursed") >= 20 && g.runT < 600) completeQuest(save, "q-corrupt");
  if (wep("axe") >= 10) completeQuest(save, "q-dur");
  if (g.map === "yard" && g.kills >= 100000) grantHat(save, "tophat");
  if (g.map === "yard" && g.kills >= 300000) grantHat(save, "longhat");
  if (g.charId === "scout") {
    const fire = g.weapons.find((w) => w.id === "fireball")?.level ?? 0;
    const bolt = g.weapons.find((w) => w.id === "lightning")?.level ?? 0;
    const blood = g.weapons.find((w) => w.id === "blood")?.level ?? 0;
    if (fire >= 40 && bolt >= 40 && blood >= 40) grantHat(save, "magic");
  }
  if (g.map === "dune" && g.charId === "arc" && g.tier === 2 && g.overlay.kind === "won") completeQuest(save, "q-beam");
  if (save.quests.length >= 100) completeQuest(save, "q-gambler");
  if (save.challenges >= 2) completeQuest(save, "q-arc");
  if (save.challenges >= 5) completeQuest(save, "q-chal-5");
  if (save.challenges >= 6) completeQuest(save, "q-void");
  if (save.challenges >= 10) completeQuest(save, "q-chal-10");
  if (save.challenges >= 20) completeQuest(save, "q-chal-20");
  if (save.challenges >= 30) completeQuest(save, "q-chal-30");
}

export function tryUse(g: GameState, save: SaveData): void {
  let best: Interact | null = null;
  let bd = 9;
  for (const it of g.interact) {
    const d = dist2(g.px, g.pz, it.x, it.z);
    if (d < bd) {
      bd = d;
      best = it;
    }
  }
  if (best) useInteract(g, best, save);
}

export function closeOverlay(g: GameState, save: SaveData): void {
  if (g.overlay.kind === "chest") grantItem(g, g.overlay.item, save);
  if (g.overlay.kind === "chest" || g.overlay.kind === "item" || g.overlay.kind === "vendor" || g.overlay.kind === "balance") {
    g.overlay = { kind: "none" };
  }
}

export function terrainY(g: GameState, x: number, z: number): number {
  return g.inVault ? 0 : heightAt(g.seed, x, z);
}

export function lavaHot(g: GameState): boolean {
  return !!chal(g)?.lava && Math.floor(g.stageT) % 8 >= 5;
}

export function endRun(g: GameState, save: SaveData): void {
  save.runs++;
  const silver = Math.round((8 + g.kills * 0.02 + g.silverRun) * S(g, "silverGain") * (1 + 0.025 * (save.shop.silver ?? 0)));
  const bonus = g.challenge ? (CHALLENGE_BY_ID[g.challenge]?.bonus ?? 1) - 1 : 0;
  save.silver += Math.round(silver * (1 + bonus));
  if (save.deaths >= 10) {
    grant(save, "item:doll");
    completeQuest(save, "q-doll");
  }
  save.counters.chests = (save.counters.chests ?? 0) + g.chestsBought;
  save.counters.pots = (save.counters.pots ?? 0) + g.potsBroken;
  if ((save.counters.chests ?? 0) >= 25) completeQuest(save, "q-key");
  if ((save.counters.pots ?? 0) >= 150) completeQuest(save, "q-sneakers");
  if (save.challenges >= 3) completeQuest(save, "q-anvil");
  if (save.purchased >= 40) completeQuest(save, "q-shop-toggler");
  sweepQuestMilestones(save);
  addCharXp(save, g.charId, g.xpGained);
  for (const s of SKINS) {
    if (s.charId !== g.charId || s.unlock === "default") continue;
    if (s.unlock.kind === "kills" && (save.counters[`c:${g.charId}`] ?? 0) >= s.unlock.n) grantSkin(save, s.id);
    if (s.unlock.kind === "rank" && rankOf(save, g.charId) >= s.unlock.n) grantSkin(save, s.id);
  }
}
