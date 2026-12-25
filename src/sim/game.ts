import { CHALLENGE_BY_ID, type ChallengeDef } from "../data/challenges";
import { CHAR_BY_ID } from "../data/characters";
import { ITEM_BY_ID, ITEMS } from "../data/items";
import { MAP_BY_ID, SWARM_GHOSTS, type MapId } from "../data/maps";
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
  rollItemRarity,
  rollOfferRarity,
  round2,
  xpToNext,
  type OfferRarity,
  type StatId,
} from "../math";
import { completeQuest, grant, hasUnlock, tomeSlots, weaponSlots, type SaveData } from "../save";
import type { Enemy, GameState, Interact, Offer, Pickup, Shot, WeaponInst, Zone } from "./types";

const MOVE = 8.5;
const GRAV = 28;
const WORLD = 90;

export type Input = { mx: number; mz: number; jump: boolean; slam: boolean; flex: boolean };

function S(g: GameState, id: StatId): number {
  return finalStat(id, g.stats[id]);
}

function chal(g: GameState): ChallengeDef | null {
  return g.challenge ? CHALLENGE_BY_ID[g.challenge] ?? null : null;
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
    applyOfferStat(g, stat, 1);
    return;
  }
  const v = round2(t.perLevel * mul);
  if (t.bracket === "flat") addFlat(g.stats, t.stat, v);
  else if (t.bracket === "pct") addPct(g.stats, t.stat, v);
  else mulStat(g.stats, "damage", 1 + v);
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
}

function nearest(g: GameState, x: number, z: number, max = 40): Enemy | null {
  let best: Enemy | null = null;
  let bd = max * max;
  for (const e of g.enemies) {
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
  const dist = 16 + Math.random() * 12;
  const x = g.px + Math.cos(ang) * dist;
  const z = g.pz + Math.sin(ang) * dist;
  g.enemies.push({
    id: g.nextEnemy++,
    kind,
    x,
    y: heightAt(g.seed, x, z) + (extra.flying ? 1.4 : 0),
    z,
    hp,
    maxHp: hp,
    dmg,
    speed,
    r: extra.boss ? 2.2 : extra.miniboss ? 1.4 : 0.55,
    flying: extra.flying ?? false,
    elite: extra.elite ?? false,
    executable: extra.executable ?? true,
    kb: extra.kb ?? 0,
    boss: extra.boss ?? false,
    miniboss: extra.miniboss ?? false,
    poison: 0,
    poisonT: 0,
    burnT: 0,
    freezeT: 0,
    stunT: 0,
    mark: 0,
    cursed: 0,
    airborne: 0,
    hitCd: 0,
  });
}

function scaleHp(g: GameState, base: number, elite: boolean, boss: boolean, challenge: boolean): number {
  const map = MAP_BY_ID[g.map];
  const tier = g.map === "fog" ? 3 : g.tier;
  const tierMul = tier === 1 ? 0.8 : tier === 2 ? 0.95 : 1.05;
  const c = chal(g);
  const timeScale = c?.timeScale ?? 1;
  const minutes = (g.runT / 60) * timeScale;
  const swarmMin = g.phase === "swarm" ? g.swarmT / 60 : 0;
  const stageIdx = g.stage;
  const stageTerm =
    stageIdx <= 1 ? 0 : stageIdx === 2 ? 27 * (1 + 0.45 * S(g, "difficulty")) : 145 * (1 + 0.45 * S(g, "difficulty"));
  let type = 1;
  if (elite) type *= 10;
  if (challenge) type *= elite ? 15 / 10 : 7;
  if (boss) type *= (g.stage === 2 ? 2.5 : g.stage >= 3 ? 5 : 1) * (1 + 0.16 * g.bossCurses);
  const swarm = g.phase === "swarm" ? Math.pow(4, swarmMin) - 1 : 0;
  const swarmExtra = g.phase === "swarm" ? 1.3 : 1;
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
  const swarmMin = g.phase === "swarm" ? g.swarmT / 60 : 0;
  const stageTerm = g.stage <= 1 ? 0 : g.stage === 2 ? 2 : 4;
  const swarm = g.phase === "swarm" ? Math.pow(2, swarmMin) - 1 : 0;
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
  const chests = c?.noItems ? 0 : Math.round(46 * map.chestMul);
  const spot = () => {
    const a = rng() * Math.PI * 2;
    const d = 8 + rng() * 70;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d };
  };
  for (let i = 0; i < chests; i++) {
    const p = spot();
    g.interact.push({ kind: "chest", x: p.x, z: p.z, free: false });
  }
  for (let i = 0; i < map.pots; i++) {
    const p = spot();
    g.interact.push({
      kind: "pot",
      x: p.x,
      z: p.z,
      big: i >= map.pots - Math.round(map.pots * 0.27),
      silver: false,
    });
  }
  const extraCharges = g.stage > 1 ? 2 * (g.items.beacon ?? 0) : 0;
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
  for (let i = 0; i < map.shrineSlots; i++) {
    const p = spot();
    let t = types[Math.floor(rng() * types.length)];
    if (t === "curse" && g.stage === 1) t = "magnet";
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
  }
  if (g.map === "yard") {
    g.interact.push({ kind: "secret", x: 22, z: -18, id: "disc", used: false });
    g.interact.push({ kind: "secret", x: -30, z: 24, id: "cage", used: false });
    g.interact.push({ kind: "secret", x: 12, z: 36, id: "bush", used: false });
  }
  if (g.map === "dune") {
    g.interact.push({ kind: "secret", x: -20, z: -28, id: "bandit", used: false });
    g.interact.push({ kind: "secret", x: 34, z: 10, id: "statue", used: false });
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
    scriptFired: [],
    minibossDeck: [...MAP_BY_ID[opts.map].miniboss],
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
    challenge: opts.challenge ?? null,
    bossPhase: 0,
    stageBossUp: false,
  };
  const c = chal(g);
  if (c) {
    if (c.dmg !== 1) mulStat(g.stats, "damage", c.dmg);
    if (c.move !== 1) mulStat(g.stats, "moveSpeed", c.move);
    if (c.size !== 1) mulStat(g.stats, "size", c.size);
    if (c.noWeapons) g.weapons = [];
  }
  g.jumpsLeft = Math.floor(S(g, "extraJumps"));
  placeWorld(g, rng);
  void opts.save;
  return g;
}

function hurtPlayer(g: GameState, raw: number, boss: boolean, save: SaveData): void {
  if (g.overlay.kind !== "none" && g.overlay.kind !== "pause") return;
  const c = chal(g);
  if (c?.fragile) {
    g.hp = 0;
    g.over = true;
    g.overlay = { kind: "dead" };
    save.deaths++;
    return;
  }
  if (Math.random() < evadeChance(S(g, "evasion"))) {
    const ch = CHAR_BY_ID[g.charId];
    if (ch.verb === "dodgeExecute") {
      const e = nearest(g, g.px, g.pz, 6);
      if (e) killEnemy(g, e, save, "dodge");
    }
    if (g.items.shroud) g.powerT.shroud = 3;
    return;
  }
  let armor = armorBlock(S(g, "armor"));
  if (boss) armor *= g.phase === "bossmap" ? 0.75 : 0.5;
  let dmg = Math.max(1, raw * (1 - armor));
  if (g.shield > 0) {
    const take = Math.min(g.shield, dmg);
    g.shield -= take;
    dmg -= take;
  }
  if (dmg <= 0) {
    g.noHitT = 0;
    return;
  }
  g.hp -= dmg;
  g.noHitT = 0;
  if (g.items.gshield) g.gold += 6 * g.items.gshield * S(g, "goldGain");
  if (g.items.barrel) {
    for (const e of g.enemies) {
      if (dist2(g.px, g.pz, e.x, e.z) < Math.pow((7 + g.items.barrel) * S(g, "size"), 2)) {
        e.poison += 5 * g.items.barrel;
        e.poisonT = 5 * S(g, "duration");
      }
    }
  }
  if (g.items.plug) {
    let n = 0;
    for (const e of g.enemies) {
      if (n >= 6 + 4 * g.items.plug) break;
      if (dist2(g.px, g.pz, e.x, e.z) < Math.pow(12 + 4 * S(g, "size"), 2)) {
        deal(g, e, 0.8 * S(g, "damage") * (8 + g.level), save, "lightning", 1, false);
        n++;
      }
    }
  }
  if (g.items.cactus) {
    for (let i = 0; i < 2 * g.items.cactus; i++) {
      const e = nearest(g, g.px, g.pz, 12);
      if (e) deal(g, e, 5 * g.items.cactus + S(g, "thorns"), save, "thorns", 1, false);
    }
  }
  if (g.hp <= 0) {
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
  if (g.items.speedboi && g.hp > 0 && g.hp < S(g, "maxHp") * 0.5 && (g.items.speedCd ?? 0) <= 0) {
    g.powerT.speedboi = Math.min(15, 8 + 2 * g.items.speedboi);
    g.items.speedCd = 10;
  }
}

function killEnemy(g: GameState, e: Enemy, save: SaveData, weapon: string): void {
  if (e.hp > 0 && weapon !== "force") {
    /* already handled */
  }
  e.hp = 0;
  g.kills++;
  save.kills++;
  save.counters[`k:${weapon}`] = (save.counters[`k:${weapon}`] ?? 0) + 1;
  save.counters[`c:${g.charId}`] = (save.counters[`c:${g.charId}`] ?? 0) + 1;
  save.counters[`e:${e.kind}`] = (save.counters[`e:${e.kind}`] ?? 0) + 1;
  if (!g.grounded) save.counters.air = (save.counters.air ?? 0) + 1;
  if (g.idleT > 0.4) save.counters.idle = (save.counters.idle ?? 0) + 1;
  const c = chal(g);
  const xp = (e.elite ? 10 : 1) * S(g, "xpGain") * (c?.xp ?? 1);
  if (!c?.noXp) g.pickups.push({ x: e.x, z: e.z, kind: "xp", value: xp });
  g.gold += 1 * S(g, "goldGain") * (c?.gold ?? 1);
  if (g.items.echo && Math.random() < 0.15) g.pickups.push({ x: e.x + 0.4, z: e.z, kind: "xp", value: xp });
  if (g.items.goldglove) {
    const n = g.items.goldglove * 0.15;
    const guaranteed = Math.floor(n);
    g.gold += (guaranteed + (Math.random() < n - guaranteed ? 1 : 0)) * S(g, "goldGain");
  }
  if (g.items.borgar && Math.random() < 0.02 + 0.01 * (g.items.borgar - 1)) {
    g.hp = Math.min(S(g, "maxHp") * (1 + S(g, "overheal")), g.hp + S(g, "maxHp") * 0.08 + 10);
  }
  if (g.items.demonsoul) {
    const stacks = Math.min(1000 * g.items.demonsoul, (g.items as Record<string, number>).soulStacks ?? 0);
    (g.items as Record<string, number>).soulStacks = stacks + 1;
  }
  if (g.items.bloodhp) {
    const st = Math.min(200 * g.items.bloodhp, g.items.bloodStacks ?? 0);
    g.items.bloodStacks = st + 1;
    addFlat(g.stats, "maxHp", 0.5);
  }
  const w = g.weapons.find((x) => x.id === weapon);
  if (weapon === "blood" && Math.random() < 0.05) {
    addFlat(g.stats, "maxHp", 1);
    if (w) w.bloodHp++;
  }
  if (CHAR_BY_ID[g.charId].verb === "plague" && e.poison > 0) {
    const r = 4 + 0.05 * (g.level - 1);
    for (const o of g.enemies) {
      if (o.hp > 0 && dist2(e.x, e.z, o.x, o.z) < r * r) {
        o.poison += e.poison;
        o.poisonT = Math.max(o.poisonT, 5);
      }
    }
  }
  if (g.items.souls) {
    for (let i = 0; i < 2 * g.items.souls; i++) {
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
  if (g.phase !== "swarm") {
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
      e.poison += guaranteed + (Math.random() < left * def.proc ? 1 : 0);
      e.poisonT = 5 * S(g, "duration");
    }
    if (g.items.snek) {
      e.poison += 4 * g.items.snek;
      e.poisonT = 5 * S(g, "duration");
      if (proc(g.items.snek * 0.05)) deal(g, e, (0.5 + 0.4 * g.items.snek) * dmg, save, "poison", 0, false);
    }
    if (g.items.icecrystal && proc(diminishing(0.075, g.items.icecrystal, 0.75))) {
      e.freezeT = Math.min(6, 2.5 + 0.1 * g.items.icecrystal) * S(g, "duration");
    }
    if (g.items.icecube) {
      if (proc(diminishing(0.4, g.items.icecube, 0.6))) e.freezeT = 3 * S(g, "duration");
      if (proc(diminishing(0.2, g.items.icecube, 0.5))) deal(g, e, 0.4 * g.items.icecube * dmg, save, "ice", 0, false);
    }
    if (g.items.dragonfire) {
      if (proc(diminishing(0.15, g.items.dragonfire, 0.5))) e.burnT = 3 * S(g, "duration");
      if (proc(diminishing(0.15, g.items.dragonfire, 0.5))) {
        g.zones.push({
          x: e.x,
          z: e.z,
          r: 6 * S(g, "size"),
          life: 3,
          dmg: dmg * 0.25,
          kind: "fire",
          weapon: "item",
          proc: 0,
        });
      }
    }
    if (g.items.orb && proc(Math.min(0.9, 0.9 * diminishing(0.25, g.items.orb, 0.6)))) {
      e.stunT = 3;
      const t = g.enemies[Math.floor(Math.random() * g.enemies.length)];
      if (t) deal(g, t, 0.4 * g.items.orb * dmg, save, "lightning", 0, false);
    }
    if (g.items.bigbonk && proc(0.02 + 0.015 * (g.items.bigbonk - 1))) {
      let hit = 0;
      for (const o of g.enemies) {
        if (hit >= 5) break;
        if (dist2(e.x, e.z, o.x, o.z) < Math.pow(6 + Math.min(10, g.items.bigbonk), 2)) {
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
    if (g.items.gloves && proc(diminishing(0.08, g.items.gloves, 0.5))) {
      const r = 10 + 5 * g.items.gloves;
      for (const o of g.enemies) {
        if (dist2(g.px, g.pz, o.x, o.z) < r * r) {
          deal(g, o, dmg * 1.25, save, "blast", 4, false);
        }
      }
    }
    if (g.items.cleaver) {
      const n = g.items.cleaver * 0.5;
      e.mark += Math.floor(n) + (Math.random() < n - Math.floor(n) ? 1 : 0);
    }
    if (g.items.transfusion) {
      const n = g.items.transfusion * 0.35;
      e.mark += Math.floor(n) + (Math.random() < (n - Math.floor(n)) * def.proc ? 1 : 0);
    }
    if (g.items.daggeritem && Math.random() < 0.01 * g.items.daggeritem && !e.boss) {
      execute(g, e, save);
      addPct(g.stats, "damage", 0.01 * g.items.daggeritem);
    }
    if (g.items.cannon && proc(diminishing(0.2, g.items.cannon, 0.5))) {
      deal(g, e, dmg * (1 + 0.4 * g.items.cannon), save, "cannon", 2, false);
    }
  }
}

function execute(g: GameState, e: Enemy, save: SaveData): void {
  if (e.boss || !e.executable) {
    deal(g, e, e.maxHp * 0.02, save, "execute", 0, false);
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
): void {
  if (e.hp <= 0) return;
  let dmg = raw;
  const w = g.weapons.find((x) => x.id === weaponId);
  if (fromWeapon && w) {
    const chance = S(g, "crit") + w.crit + w.diceCrit;
    const crits = rollCrits(chance, Math.random);
    if (crits > 0) {
      dmg *= overcritMultiplier(crits) * (S(g, "critDamage") + w.critDmg);
      save.counters.crits = (save.counters.crits ?? 0) + 1;
      if ((save.counters.crits ?? 0) >= 100) completeQuest(save, "q-juice");
    }
    if (g.items.fork && Math.random() < 0.14 * g.items.fork * WEAPON_BY_ID[w.id].proc) {
      dmg *= 4 + 0.15 * g.items.fork;
    }
  }
  if (e.elite || e.boss) dmg *= 1 + 0.15 * (g.items.buster ?? 0) + (S(g, "eliteDamage") - 1);
  if (e.hp / e.maxHp > 0.9) dmg *= 1 + 0.2 * (g.items.glasses ?? 0);
  if (e.airborne > 0) dmg *= 1 + 0.66 * (g.items.eagle ?? 0) + 0.5 * (g.items.scarf ?? 0);
  if (g.items.goggles && g.hp / S(g, "maxHp") < 0.5) {
    const missing = 1 - g.hp / S(g, "maxHp");
    dmg *= 1 + Math.min(1, missing * 2) * g.items.goggles;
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
  dmg *= 1 + g.flexStacks * 0.025;
  if (g.items.idle) dmg *= 1 + g.stillDmg;
  if (g.items.beefy) dmg *= 1 + 0.002 * S(g, "maxHp") * g.items.beefy;
  if (g.items.knuckles && dist2(g.px, g.pz, e.x, e.z) < Math.pow(8 + 2 * g.items.knuckles, 2)) {
    dmg *= 1 + 0.25 * g.items.knuckles;
  }
  if (g.powerT.rage) dmg *= 1.5;
  if (g.powerT.speedboi) dmg *= 2;
  e.hp -= dmg;
  const resist = e.kb >= 999 ? 0 : 1 / (1 + e.kb);
  const push = kb * S(g, "knockback") * resist * 0.35;
  const dx = e.x - g.px;
  const dz = e.z - g.pz;
  const len = Math.hypot(dx, dz) || 1;
  e.x += (dx / len) * push;
  e.z += (dz / len) * push;
  if (g.items.eagle) e.airborne = 1.2;
  if (fromWeapon && w) onHitItems(g, e, dmg, w, save);
  if (weaponId === "flask") {
    e.poison += 3;
    e.poisonT = 5 * S(g, "duration");
  }
  if (g.items.kevin && Math.random() < 0.25 * g.items.kevin) {
    g.hp = Math.max(1, g.hp - 4);
  }
  if (g.items.slurp) {
    g.items.slurpTick = (g.items.slurpTick ?? 0);
    if ((g.items.slurpTick ?? 0) <= 0) {
      g.items.slurpTick = 9;
      for (const o of g.enemies) {
        if (dist2(g.px, g.pz, o.x, o.z) < 100) {
          deal(g, o, dmg * 3.15, save, "slurp", 2, false);
          o.mark += 1;
        }
      }
      g.hp = Math.min(S(g, "maxHp") * (1 + S(g, "overheal")), g.hp + S(g, "maxHp") * 0.075);
    }
  }
  if (g.items.moldygloves && (g.items.moldTick ?? 0) <= 0) {
    g.items.moldTick = 8.5;
    for (const o of g.enemies) {
      if (dist2(g.px, g.pz, o.x, o.z) < 225) {
        o.poison += 10 * g.items.moldygloves;
        o.poisonT = 5;
        deal(g, o, 1.5 * (8 + g.level) * S(g, "damage"), save, "mold", 0, false);
      }
    }
  }
  if (g.items.mitts && (g.items.mittTick ?? 0) <= 0) {
    g.items.mittTick = 10;
    for (const o of g.enemies) {
      if (dist2(g.px, g.pz, o.x, o.z) < 64) {
        deal(g, o, dmg * 3, save, "mitts", 1, false);
        o.stunT = 3;
      }
    }
  }
  if (e.mark > 0) {
    const stored = e.mark * 0.75 * (8 + g.level) * S(g, "damage");
    if (stored >= e.hp) {
      e.hp -= stored;
      e.mark = 0;
    }
  }
  const ls = S(g, "lifesteal");
  if (ls > 0 && fromWeapon) {
    const heals = Math.floor(ls) + (Math.random() < ls - Math.floor(ls) ? 1 : 0);
    if (heals) g.hp = Math.min(S(g, "maxHp") * (1 + S(g, "overheal")), g.hp + heals * 2);
  }
  if (e.hp <= 0) killEnemy(g, e, save, weaponId);
}

function fireWeapon(g: GameState, w: WeaponInst, save: SaveData): void {
  const def = WEAPON_BY_ID[w.id];
  const size = Math.min(def.sizeCap, w.size * S(g, "size"));
  const qty = def.usesQty ? w.proj + Math.floor(S(g, "quantity")) : 1;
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
      if (roll === 6) w.diceCrit = Math.min(1, w.diceCrit + 0.01);
    }
    if (def.kind === "aegis") d += S(g, "thorns");
    if (def.kind === "corrupt") d *= 1 + Math.max(0, 1 - g.hp / S(g, "maxHp"));
    return d;
  };

  const addShot = (partial: Partial<Shot> & { vx: number; vz: number }): void => {
    g.shots.push({
      x: g.px,
      y: g.py + 1,
      z: g.pz,
      vy: 0,
      life: Math.min(def.durCap || 4, w.dur * S(g, "duration") || 1.2),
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
          if (def.kind === "frost") e.freezeT = Math.max(e.freezeT, w.dur * S(g, "duration"));
        }
      }
      break;
    }
    case "aegis": {
      const r = 2.6 * size;
      for (const e of g.enemies) {
        if (dist2(g.px, g.pz, e.x, e.z) < r * r) deal(g, e, dmgBase(), save, w.id, w.kb, true);
      }
      break;
    }
    case "sword":
    case "katana":
    case "execute":
    case "scythe":
    case "hero":
    case "corrupt": {
      const r = (def.kind === "scythe" ? 3.4 : 2.6) * size;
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
            deal(g, e, dmgBase(), save, w.id, w.kb, true);
            if (def.kind === "execute" && Math.random() < 0.12) execute(g, e, save);
          }
        }
      }
      if (def.kind === "hero" || def.kind === "corrupt") {
        addShot({ vx: dirx * 18 * w.spd * S(g, "projSpeed"), vz: dirz * 18 * w.spd * S(g, "projSpeed") });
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
        if (d < 40 && (dx * dirx + dz * dirz) / (d || 1) > 0.92) {
          deal(g, e, dmgBase(), save, w.id, w.kb, true);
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
          g.enemies.find((e) => e.hp > 0 && !hit.has(e.id) && dist2(g.px, g.pz, e.x, e.z) < (18 * size) ** 2) ??
          null;
        for (let b = 0; b <= w.bounce && current; b++) {
          if (hit.has(current.id)) break;
          hit.add(current.id);
          deal(g, current, dmgBase(), save, w.id, w.kb, true);
          const next = g.enemies.find(
            (e) => e.hp > 0 && !hit.has(e.id) && dist2(current!.x, current!.z, e.x, e.z) < 64,
          );
          current = next ?? null;
        }
      }
      break;
    }
    case "cone": {
      for (const e of g.enemies) {
        const dx = e.x - g.px;
        const dz = e.z - g.pz;
        const d = Math.hypot(dx, dz);
        if (d < 8 * size && (dx * dirx + dz * dirz) / (d || 1) > 0.5) {
          deal(g, e, dmgBase() * 0.35, save, w.id, w.kb, true);
        }
      }
      w.cd = Math.max(w.cd, 0.12);
      break;
    }
    case "trail": {
      for (let n = 0; n < qty; n++) {
        g.zones.push({
          x: g.px,
          z: g.pz,
          r: 1.3 * size,
          life: Math.min(def.durCap, w.dur * S(g, "duration")),
          dmg: dmgBase(),
          kind: "fire",
          weapon: w.id,
          proc: def.proc,
        });
      }
      break;
    }
    case "mine": {
      for (let n = 0; n < qty; n++) {
        g.zones.push({
          x: g.px + (Math.random() - 0.5) * 2,
          z: g.pz + (Math.random() - 0.5) * 2,
          r: 1.6 * size,
          life: w.dur * S(g, "duration"),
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
          life: w.dur * S(g, "duration"),
          dmg: dmgBase(),
          kind: "orbit",
          weapon: w.id,
          proc: def.proc,
          ang: (n / qty) * Math.PI * 2,
        });
      }
      break;
    }
    case "beam": {
      if (!target) break;
      const steps = 8;
      for (let i = 1; i <= steps; i++) {
        const x = g.px + ((target.x - g.px) * i) / steps;
        const z = g.pz + ((target.z - g.pz) * i) / steps;
        for (const e of g.enemies) {
          if (dist2(x, z, e.x, e.z) < size * size) deal(g, e, dmgBase() * 0.35, save, w.id, w.kb, true);
        }
      }
      break;
    }
    case "hole": {
      for (let n = 0; n < qty; n++) {
        g.zones.push({
          x: g.px + dirx * 6,
          z: g.pz + dirz * 6,
          r: 4 * size,
          life: Math.min(def.durCap, w.dur * S(g, "duration")),
          dmg: dmgBase(),
          kind: "hole",
          weapon: w.id,
          proc: def.proc,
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
        const spd = 16 * Math.max(0.4, w.spd) * S(g, "projSpeed");
        addShot({ vx: vx * spd, vz: vz * spd });
      }
    }
  }
}

function weaponCycle(def: WeaponDef, w: WeaponInst, g: GameState): number {
  let as = Math.max(0.2, S(g, "attackSpeed"));
  if (g.items.skates && Math.hypot(g.vx, g.vz) > 4) as *= 1 + Math.min(0.4 * g.items.skates, 0.4 * g.items.skates);
  const qty = def.usesQty ? w.proj + Math.floor(S(g, "quantity")) : 1;
  return def.cd / as + (def.kind === "revolver" ? qty * 0.05 : 0);
}

function gainXp(g: GameState, amount: number, save: SaveData): void {
  if (g.level >= 9999) return;
  g.xp += amount;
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
    if (ch.passive.pct) addPct(g.stats, ch.passive.stat, ch.passive.pct);
    if (ch.id === "frost") {
      const size = S(g, "size");
      if (size > 4) g.stats.size.pct = 4 / ((1 + 0) * g.stats.size.mul) - 1;
    }
  }
  if (ch.verb === "gamba") {
    const mul = clamp(0.75 / (1 + Math.pow(g.level / 50, 1.5)), 0.06, 1);
    const stat = CHAOS_STATS[Math.floor(Math.random() * CHAOS_STATS.length)];
    applyOfferStat(g, stat, mul);
  }
  g.overlay = { kind: "level", offers: rollOffers(g, save) };
}

function rollOffers(g: GameState, save: SaveData): Offer[] {
  const luck = S(g, "luck");
  const offers: Offer[] = [];
  const wCap = 40 + capBonus(g.items.steelpot ?? 0);
  const tCap = 99 + capBonus(g.items.hat ?? 0);
  for (let i = 0; i < 3; i++) {
    const rarity = rollOfferRarity(luck, Math.random);
    const pool: Offer[] = [];
    for (const w of g.weapons) {
      if (w.level < wCap && !g.banned.includes(w.id)) pool.push({ kind: "weapon", id: w.id, rarity });
    }
    for (const t of g.tomes) {
      if (t.level < tCap && !g.banned.includes(t.id)) pool.push({ kind: "tome", id: t.id, rarity });
    }
    const wSlots = chal(g)?.slots || weaponSlots(save);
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
    if (!pickFrom.length) pickFrom.push({ kind: "tome", id: g.tomes[0]?.id ?? "health", rarity });
    offers.push(pickFrom[Math.floor(Math.random() * pickFrom.length)]);
  }
  return offers;
}

export function pickOffer(g: GameState, index: number, save: SaveData): void {
  if (g.overlay.kind !== "level") return;
  const offer = g.overlay.offers[index];
  if (!offer) return;
  if (offer.kind === "newWeapon") g.weapons.push(makeWeapon(offer.id));
  if (offer.kind === "newTome") {
    g.tomes.push({ id: offer.id, level: 1 });
    applyTome(g, offer.id, offer.rarity);
  }
  if (offer.kind === "tome") {
    const t = g.tomes.find((x) => x.id === offer.id);
    if (t) {
      t.level++;
      applyTome(g, offer.id, offer.rarity);
    }
  }
  if (offer.kind === "weapon") {
    const w = g.weapons.find((x) => x.id === offer.id);
    const def = WEAPON_BY_ID[offer.id];
    if (w && def) {
      w.level++;
      const lines = [...def.lines];
      const count = Math.min(lines.length, 2 + (g.items.anvil ? 1 : 0));
      for (let i = 0; i < count; i++) {
        const line = lines[Math.floor(Math.random() * lines.length)];
        const m = OFFER_MULT[offer.rarity];
        if (line.stat === "dmg") w.dmg += line.add * m;
        if (line.stat === "size") w.size *= 1 + line.pct * m;
        if (line.stat === "proj") w.proj += Math.max(1, Math.round(line.add * m));
        if (line.stat === "kb") w.kb *= 1 + line.pct * m;
        if (line.stat === "dur") w.dur += (line.add ?? w.dur * (line.pct ?? 0)) * m;
        if (line.stat === "spd") w.spd += (line.add ?? w.spd * (line.pct ?? 0)) * m;
        if (line.stat === "bounce") w.bounce += line.add;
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
  if (def.stats) {
    for (const s of def.stats) {
      if (s.flat) addFlat(g.stats, s.id, s.flat);
      if (s.pct) addPct(g.stats, s.id, s.pct);
    }
  }
  if (id === "spiky") addFlat(g.stats, "thorns", 200 * S(g, "armor"));
  void save;
}

function openChest(g: GameState, save: SaveData, free: boolean): void {
  if (!free) {
    const price =
      chestPrice(g.chestsOpened, S(g, "chestPrice") * (1 + 0.1 * (g.items.ccgreen ?? 0))) * (chal(g)?.chestMul ?? 1);
    const keys = g.items.key ?? 0;
    const freeChance = (0.1 * keys) / (0.1 * keys + 1);
    if (Math.random() >= freeChance) {
      if (g.gold < price) return;
      g.gold -= price;
    }
  }
  g.chestsOpened++;
  if (g.items.ccgreen) addFlat(g.stats, "luck", 0.02 * g.items.ccgreen);
  if (g.items.ccred) addFlat(g.stats, "damage", 0.025 * g.items.ccred);
  let rarity = rollItemRarity(S(g, "luck"), Math.random);
  if (rarity === "legendary" && save.runs >= 6 && Math.random() < 0.0025) {
    g.overlay = { kind: "chest", item: "ring", rarity };
    grantItem(g, "ring", save);
    return;
  }
  const pool = ITEMS.filter(
    (it) =>
      it.rarity === rarity &&
      it.id !== "ring" &&
      (hasUnlock(save, `item:${it.id}`) || it.defaultUnlock) &&
      !save.disabledItems.includes(it.id) &&
      !g.banned.includes(it.id) &&
      (g.items[it.id] ?? 0) < it.cap,
  );
  const pick = pool[Math.floor(Math.random() * pool.length)] ?? ITEMS.find((i) => i.defaultUnlock)!;
  grantItem(g, pick.id, save);
  g.overlay = { kind: "chest", item: pick.id, rarity: pick.rarity };
}

function useInteract(g: GameState, it: Interact, save: SaveData): void {
  if (it.kind === "portal") {
    if (g.phase === "bossmap") {
      g.overlay = { kind: "won" };
      g.over = true;
      if (g.challenge) {
        save.challenges++;
        save.counters[g.challenge] = (save.counters[g.challenge] ?? 0) + 1;
      }
      return;
    }
    const map = MAP_BY_ID[g.map];
    const last = g.stage >= (g.map === "fog" ? 1 : g.tier);
    g.enemies = [];
    g.shots = [];
    g.zones = [];
    g.interact = [];
    g.swarmT = 0;
    g.stageT = 0;
    g.scriptFired = [];
    g.bossCurses = 0;
    g.stageBossUp = false;
    if (last) {
      g.phase = "bossmap";
      g.bossPhase = 0;
      const hp = map.boss.hp[0];
      spawnEnemy(g, "final", scaleHp(g, hp, false, true, false), scaleDmg(g, map.boss.dmg, false), 7, {
        boss: true,
        flying: g.map === "fog",
        executable: g.map !== "fog",
        kb: 2,
      });
    } else {
      g.stage++;
      g.phase = "stage";
      if (g.map === "yard" && g.tier === 2 && g.charId === "sparks" && g.stage >= 2) completeQuest(save, "q-dune");
      placeWorld(g, mulberry32(g.seed + g.stage * 99));
    }
    return;
  }
  if (it.kind === "chest") {
    const before = g.chestsOpened;
    openChest(g, save, it.free);
    if (g.chestsOpened > before) g.interact = g.interact.filter((x) => x !== it);
    return;
  }
  if (it.kind === "pot") {
    g.interact = g.interact.filter((x) => x !== it);
    g.potsBroken++;
    const luckGain = (g.stage === 1 ? 0.005 : g.stage === 2 ? 0.0075 : 0.01) * (it.big ? 1.5 : 1);
    if (g.map !== "fog") addFlat(g.stats, "luck", luckGain);
    const roll = Math.random();
    if (roll < 0.4) g.gold += (it.big ? 12 : 5) * S(g, "goldGain");
    else if (roll < 0.7) gainXp(g, (it.big ? 8 : 3) * S(g, "xpGain"), save);
    else if (roll < 0.9) g.hp = Math.min(S(g, "maxHp"), g.hp + 12);
    else {
      g.silverRun += it.silver ? 2 : 1;
    }
    if (g.potsBroken >= 20) completeQuest(save, "q-xp");
    return;
  }
  if (it.kind === "greed" && !it.used) {
    it.used = true;
    addFlat(g.stats, "difficulty", 0.05);
    g.gold += chestPrice(g.chestsOpened, 1) * 0.1;
    g.usedShrine = true;
    return;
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
    return;
  }
  if (it.kind === "curse" && !it.used) {
    it.used = true;
    g.bossCurses++;
    g.usedShrine = true;
    return;
  }
  if (it.kind === "moai" && !it.used) {
    it.used = true;
    const rarity = rollItemRarity(S(g, "luck"), Math.random);
    const pool = ITEMS.filter(
      (i) =>
        i.rarity === rarity &&
        i.id !== "ring" &&
        (i.defaultUnlock || hasUnlock(save, `item:${i.id}`)) &&
        (g.items[i.id] ?? 0) < i.cap,
    );
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      grantItem(g, pick.id, save);
      g.overlay = { kind: "item", item: pick.id };
    }
    g.usedShrine = true;
    return;
  }
  if (it.kind === "charge" && !it.used && it.charge >= 1) {
    it.used = true;
    const offers = [0, 1, 2].map(() => {
      const rarity = rollOfferRarity(S(g, "luck"), Math.random);
      const stat = (["damage", "luck", "maxHp", "attackSpeed", "crit", "xpGain", "armor"] as StatId[])[
        Math.floor(Math.random() * 7)
      ];
      return { stat, amount: 1, rarity, bracket: "pct" as const };
    });
    g.overlay = { kind: "stats", offers };
    g.usedShrine = true;
    return;
  }
  if (it.kind === "challenge" && !it.used) {
    it.used = true;
    for (let i = 0; i < 12; i++) {
      spawnEnemy(g, "challenge", scaleHp(g, 20, false, false, true), scaleDmg(g, 20, false), 6, {});
    }
    g.interact.push({ kind: "chest", x: it.x, z: it.z, free: true });
    save.counters.shrineChallenges = (save.counters.shrineChallenges ?? 0) + 1;
    g.usedShrine = true;
    return;
  }
  if (it.kind === "balance" && !it.used) {
    it.used = true;
    mulStat(g.stats, "powerupChance", 2);
    mulStat(g.stats, "luck", 0.5);
    return;
  }
  if (it.kind === "grave" && !it.used) {
    it.used = true;
    addPct(g.stats, "xpGain", 0.1);
    addFlat(g.stats, "difficulty", 0.05);
    if (Math.random() < 0.4) spawnEnemy(g, "grave", scaleHp(g, 20, false, false, false), scaleDmg(g, 20, false), 6);
    return;
  }
  if (it.kind === "coffin" && !it.used) {
    it.used = true;
    const hp = [1100, 2250, 5500, 9000][it.idx];
    spawnEnemy(g, "coffin", scaleHp(g, hp, false, true, false), scaleDmg(g, 25, false), 7, {
      boss: true,
      flying: true,
      executable: false,
    });
    return;
  }
  if (it.kind === "micro" && it.uses > 0) {
    const price = chestPrice(g.chestsOpened, S(g, "chestPrice"));
    if (g.gold < price) return;
    const owned = Object.keys(g.items).filter((id) => ITEM_BY_ID[id]?.rarity === it.rarity);
    if (!owned.length) return;
    g.gold -= price;
    it.uses--;
    const pick = owned[Math.floor(Math.random() * owned.length)];
    grantItem(g, pick, save);
    if (g.microwaveStreak === pick) g.microwaveCount++;
    else {
      g.microwaveStreak = pick;
      g.microwaveCount = 1;
    }
    if (pick === "icecrystal" && g.microwaveCount >= 3) completeQuest(save, "q-frost");
    return;
  }
  if (it.kind === "vendor") {
    const pool = ITEMS.filter(
      (i) => (i.defaultUnlock || hasUnlock(save, `item:${i.id}`)) && i.rarity === it.rarity && i.id !== "ring",
    );
    const stock = [];
    const copy = [...pool];
    while (stock.length < 3 && copy.length) {
      const idx = Math.floor(Math.random() * copy.length);
      const item = copy.splice(idx, 1)[0];
      stock.push({
        id: item.id,
        price: Math.round(30 * Math.pow(1.22, 0.65 * g.chestsOpened) * g.stage * (item.rarity === "common" ? 1 : 2)),
      });
    }
    g.overlay = { kind: "vendor", stock };
    return;
  }
  if (it.kind === "secret" && !it.used) {
    it.used = true;
    if (it.id === "disc") {
      grant(save, "wep:rang");
      completeQuest(save, "q-rang");
      if (g.weapons.length < weaponSlots(save) && !g.weapons.some((w) => w.id === "rang")) {
        g.weapons.push(makeWeapon("rang"));
      }
    }
    if (it.id === "cage") completeQuest(save, "q-climber");
    if (it.id === "bush") {
      spawnEnemy(g, "bush", 10000, 45, 8.5, { miniboss: true });
    }
    if (it.id === "bandit") spawnEnemy(g, "bandit", 11000, 50, 10, { miniboss: true });
    if (it.id === "statue") spawnEnemy(g, "undead", scaleHp(g, 4000, false, true, false), scaleDmg(g, 40, false), 6, { boss: true });
    if (it.id === "steve") spawnEnemy(g, "steve", 50000, 80, 6.5, { boss: true, executable: false, kb: 50 });
  }
}

export function buyVendor(g: GameState, id: string, price: number, save: SaveData): void {
  if (g.gold < price) return;
  g.gold -= price;
  grantItem(g, id, save);
  g.overlay = { kind: "none" };
}

export function pickStat(g: GameState, index: number): void {
  if (g.overlay.kind !== "stats") return;
  const o = g.overlay.offers[index];
  if (!o) return;
  applyOfferStat(g, o.stat, OFFER_MULT[o.rarity]);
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
  g.overlay = { kind: "level", offers: rollOffers(g, save) };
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
  g.overlay = { kind: "level", offers: rollOffers(g, save) };
}

function tickScript(g: GameState, save: SaveData): void {
  const map = MAP_BY_ID[g.map];
  const t = g.stageT;
  const fire = (key: string, fn: () => void) => {
    if (g.scriptFired.includes(key)) return;
    g.scriptFired.push(key);
    fn();
  };
  const timer = map.timers[Math.min(g.stage, map.timers.length) - 1];
  if (g.phase === "stage") {
    const miniAt = g.map === "fog" ? [180, 420, 600, 780] : g.stage === 1 ? [180, 480] : g.stage === 2 ? [120, 420] : [90, 300];
    miniAt.forEach((sec, i) => {
      if (t >= sec) {
        fire(`mini${i}`, () => {
          const n = 1 + g.bossCurses;
          for (let k = 0; k < n; k++) {
            spawnEnemy(g, "miniboss", scaleHp(g, 250, false, true, false), scaleDmg(g, 40, false), 6, {
              miniboss: true,
              kb: 4,
            });
          }
        });
      }
    });
    const bossAt = Math.min(timer * 0.45, 270, (chal(g)?.timeLimit || 1e9) * 0.4);
    if (!g.stageBossUp && t >= bossAt) {
      g.stageBossUp = true;
      const n = 1 + g.bossCurses;
      for (let k = 0; k < n; k++) {
        spawnEnemy(g, "stageboss", scaleHp(g, 1800, false, true, false), scaleDmg(g, 40, false), 7, {
          boss: true,
          kb: 8,
        });
      }
    }
    if (g.stageBossUp && !g.enemies.some((e) => e.kind === "stageboss" && e.hp > 0)) startSwarm(g, save);
    if (t >= timer) startSwarm(g, save);
  }
  if (g.phase === "bossmap" && !g.enemies.some((e) => e.boss && e.hp > 0)) {
    const hps = map.boss.hp;
    if (g.bossPhase + 1 < hps.length) {
      g.bossPhase++;
      spawnEnemy(
        g,
        "final",
        scaleHp(g, hps[g.bossPhase], false, true, false),
        scaleDmg(g, map.boss.dmg, false),
        g.bossPhase >= 2 ? 3 : 7,
        { boss: true, flying: g.map === "fog", executable: g.map !== "fog", kb: g.bossPhase >= 2 ? 999 : 2 },
      );
    } else if (!g.interact.some((it) => it.kind === "portal")) {
      g.interact.push({ kind: "portal", x: g.px + 4, z: g.pz });
      if (g.map === "yard") completeQuest(save, g.tier === 1 ? "q-sparks" : g.tier === 2 ? "q-broker" : "q-hex");
      if (g.map === "yard" && g.tier === 2) completeQuest(save, "q-bow");
      if (g.map === "dune") completeQuest(save, g.tier === 1 ? "q-shade" : g.tier === 2 ? "q-leech" : "q-leech");
      if (g.map === "fog") completeQuest(save, "q-scythe");
      save.counters.finals = (save.counters.finals ?? 0) + 1;
      if ((save.counters.finals ?? 0) >= 2) completeQuest(save, "q-energy");
    }
  }
  void save;
}

function startSwarm(g: GameState, save?: SaveData): void {
  if (g.phase === "swarm") return;
  g.phase = "swarm";
  g.swarmT = 0;
  g.interact.push({ kind: "portal", x: g.px + 6, z: g.pz + 2 });
  const c = chal(g);
  if (c?.winOnSwarm) {
    g.overlay = { kind: "won" };
    g.over = true;
    if (save && g.challenge) {
      save.challenges++;
      save.counters[g.challenge] = (save.counters[g.challenge] ?? 0) + 1;
    }
  }
  if (c?.vault && save) {
    g.overlay = { kind: "won" };
    g.over = true;
    save.challenges++;
    save.counters[g.challenge!] = (save.counters[g.challenge!] ?? 0) + 1;
  }
}

function spawnTick(g: GameState, dt: number): void {
  const map = MAP_BY_ID[g.map];
  const progress = clamp(g.stageT / (map.timers[g.stage - 1] ?? 600), 0, 1);
  const stageIdx = g.stage - 1;
  const c = chal(g);
  const mul = (1 + 0.7 * S(g, "difficulty") + 0.4 * stageIdx) * S(g, "enemyAmount") * (c?.enemyCount ?? 1);
  let target = (5 + 200 * progress) * mul;
  if (g.phase === "swarm") {
    const cap = g.swarmT < 120 / g.clock ? 400 : 300;
    target = Math.min(2.5 * g.swarmT, cap) * mul;
  }
  target = Math.min(550, target);
  const alive = g.enemies.filter((e) => e.hp > 0).length;
  if (alive >= target) return;
  g.spawnBudget += dt * 18;
  while (g.spawnBudget >= 1 && g.enemies.filter((e) => e.hp > 0).length < target) {
    g.spawnBudget -= 1;
    if (g.phase === "swarm") {
      let ghost = SWARM_GHOSTS[0];
      for (const row of SWARM_GHOSTS) if (g.swarmT >= row.from) ghost = row;
      spawnEnemy(g, ghost.id, scaleHp(g, ghost.hp, false, false, false), scaleDmg(g, ghost.dmg, false), ghost.speed * 1.2, {
        flying: true,
        executable: ghost.executable,
        kb: ghost.kb,
      });
    } else {
      const pool = map.enemies.filter((e) => g.stageT >= e.fromSec);
      const def = pool[Math.floor(Math.random() * pool.length)] ?? map.enemies[0];
      const elite = Math.random() < 0.006 * S(g, "eliteSpawns");
      spawnEnemy(
        g,
        def.id,
        scaleHp(g, def.hp, elite, false, false),
        scaleDmg(g, def.dmg, elite),
        def.speed * (c?.enemy ?? 1) * (c?.enemySpeed ?? 1),
        { flying: def.flying, elite, executable: def.executable, kb: def.kb },
      );
    }
  }
}

export function step(g: GameState, input: Input, dtRaw: number, save: SaveData): void {
  if (g.over) return;
  if (g.overlay.kind !== "none") return;
  const dt = dtRaw * (g.powerT.freeze || g.powerT.time ? 0.15 : g.powerT.speedboi ? 0.3 : 1);
  const c = chal(g);
  g.stageT += dtRaw * g.clock;
  if (g.phase !== "bossmap") g.runT += dtRaw * g.clock;
  if (g.phase === "swarm") g.swarmT += dtRaw * g.clock;
  if (c?.timeLimit && g.runT > c.timeLimit && !g.over) {
    g.hp = 0;
    g.over = true;
    g.overlay = { kind: "dead" };
  }
  g.noHitT += dtRaw;
  if (g.noHitT >= 120) completeQuest(save, "q-aura");

  const speed = MOVE * S(g, "moveSpeed") * (g.powerT.haste ? 1.75 : 1);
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

  const ground = heightAt(g.seed, g.px, g.pz);
  if (input.jump && !c?.afk && (g.grounded || g.jumpsLeft > 0)) {
    if (!g.grounded) g.jumpsLeft--;
    g.vy = 6 + S(g, "jump") * 0.55;
    g.grounded = false;
  }
  if (CHAR_BY_ID[g.charId].verb === "float" && input.jump && !g.grounded) g.vy = Math.max(g.vy, 1.5);
  if (input.slam && !g.grounded) g.vy = -22;
  g.vy -= GRAV * dt;
  g.px = clamp(g.px + g.vx * dt, -WORLD, WORLD);
  g.pz = clamp(g.pz + g.vz * dt, -WORLD, WORLD);
  g.py += g.vy * dt;
  if (g.py <= ground + 0.05) {
    if (!g.grounded && g.vy < -16) {
      const slammed = g.vy <= -21;
      if (!slammed) {
        const fall = (-g.vy - 16) * (1 - S(g, "fallReduce"));
        if (fall > 0) hurtPlayer(g, fall, false, save);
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

  if (g.items.speedCd) g.items.speedCd -= dt;
  g.hp = Math.min(S(g, "maxHp") * (1 + S(g, "overheal")), g.hp + (S(g, "regen") / 60) * dt);
  if (g.items.campfire && g.idleT > 0.6) g.hp += (1100 / 60) * g.items.campfire * dt;
  if (g.items.slurpTick) g.items.slurpTick -= dt;
  if (g.items.moldTick) g.items.moldTick -= dt;
  if (g.items.mittTick) g.items.mittTick -= dt;
  if (c?.lava && Math.floor(g.stageT) % 8 < 3 && Math.abs(g.px) + Math.abs(g.pz) < 50) {
    hurtPlayer(g, 8 * dt * 10, false, save);
  }
  if (g.items.bob) {
    g.items.bobTick = (g.items.bobTick ?? 0) + Math.hypot(g.vx, g.vz) * dt;
    if ((g.items.bobTick ?? 0) >= 14) {
      g.items.bobTick = 0;
      const t = nearest(g, g.px, g.pz, 20);
      if (t) deal(g, t, 12 * S(g, "damage") * 1.5 * g.items.bob, save, "bob", 1, false);
    }
  }
  if (g.items.boblight) {
    g.items.boblightTick = (g.items.boblightTick ?? 45) - dt;
    if ((g.items.boblightTick ?? 0) <= 0) {
      g.items.boblightTick = Math.max(5, 45 - 3 * g.items.boblight);
      const r = Math.min(250, 50 + 10 * g.items.boblight);
      for (const e of g.enemies) {
        if (!e.boss && dist2(g.px, g.pz, e.x, e.z) < r * r) {
          if (e.kind === "red" && Math.random() > 0.33) continue;
          killEnemy(g, e, save, "boblight");
        }
      }
    }
  }

  for (const key of Object.keys(g.powerT)) {
    g.powerT[key] -= dtRaw;
    if (g.powerT[key] <= 0) delete g.powerT[key];
  }

  if (CHAR_BY_ID[g.charId].verb === "hoarder") {
    g.hoardT += dtRaw;
    if (g.hoardT >= g.hoardGap) {
      g.hoardT = 0;
      g.hoardGap = Math.min(120, g.hoardGap + 2.5);
      g.interact.push({ kind: "chest", x: g.px + 2, z: g.pz, free: true });
    }
  }

  for (const w of g.weapons) {
    w.cd -= dt;
    if (w.cd <= 0) {
      fireWeapon(g, w, save);
      w.cd = weaponCycle(WEAPON_BY_ID[w.id], w, g);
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
      const heal = (S(g, "regen") / 60) * 1.5;
      const r = (5 + g.items.holy) * S(g, "size");
      for (const e of g.enemies) {
        if (dist2(g.px, g.pz, e.x, e.z) < r * r) deal(g, e, (8 + g.level) * 0.5 * heal * S(g, "damage"), save, "holy", 0, false);
      }
    }
  }
  if (g.items.doll) {
    g.items.dollTick = (g.items.dollTick ?? 0) + dt;
    if ((g.items.dollTick ?? 0) >= 1) {
      g.items.dollTick = 0;
      let n = 0;
      for (const e of g.enemies) {
        if (n >= 2 * g.items.doll) break;
        if (e.cursed <= 0 && e.hp > 0) {
          e.cursed = 4;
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
      if (e.hp <= 0 || s.hit.includes(e.id)) continue;
      if (dist2(s.x, s.z, e.x, e.z) < (s.r + e.r) * (s.r + e.r)) {
        deal(g, e, s.dmg, save, s.weapon, s.kb, true);
        s.hit.push(e.id);
        if (s.explode > 0) {
          for (const o of g.enemies) {
            if (dist2(s.x, s.z, o.x, o.z) < s.explode * s.explode) deal(g, o, s.dmg * 0.6, save, s.weapon, s.kb, true);
          }
          s.life = 0;
        } else if (s.bounce > 0) {
          s.bounce--;
          const t = g.enemies.find((o) => o.hp > 0 && !s.hit.includes(o.id));
          if (t) {
            const dx = t.x - s.x;
            const dz = t.z - s.z;
            const len = Math.hypot(dx, dz) || 1;
            const spd = Math.hypot(s.vx, s.vz);
            s.vx = (dx / len) * spd;
            s.vz = (dz / len) * spd;
          }
        } else if (s.pierce > 1) s.pierce--;
        else s.life = 0;
      }
    }
  }
  g.shots = g.shots.filter((s) => s.life > 0);

  for (const z of g.zones) {
    z.life -= dt;
    if (z.kind === "orbit") {
      z.ang = (z.ang ?? 0) + dt * 3;
      z.x = g.px + Math.cos(z.ang) * 2.4 * S(g, "size");
      z.z = g.pz + Math.sin(z.ang) * 2.4 * S(g, "size");
    }
    if (z.kind === "hole") {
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
    for (const e of g.enemies) {
      if (e.hp <= 0) continue;
      if (dist2(z.x, z.z, e.x, e.z) < (z.r + e.r) * (z.r + e.r)) {
        if (z.kind === "mine") {
          for (const o of g.enemies) {
            if (dist2(z.x, z.z, o.x, o.z) < 9) deal(g, o, z.dmg, save, z.weapon, 4, true);
          }
          z.life = 0;
        } else {
          deal(g, e, z.dmg * dt * 2, save, z.weapon, 0.4, z.weapon !== "item");
          if (z.kind === "poison") {
            e.poison += dt * 2;
            e.poisonT = 5;
          }
        }
      }
    }
  }
  g.zones = g.zones.filter((z) => z.life > 0);

  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    if (e.poisonT > 0) {
      e.poisonT -= dt;
      e.hp -= Math.max(1, e.poison) * S(g, "damage") * S(g, "poisonDamage") * dt * 2;
      if (e.poisonT <= 0) e.poison = 0;
    }
    if (e.burnT > 0) {
      e.burnT -= dt;
      e.hp -= (8 + g.level) * S(g, "damage") * 0.85 * dt;
    }
    if (e.cursed > 0) {
      e.cursed -= dt;
      if (!e.boss) e.hp -= e.maxHp * 0.3 * dt;
      else e.hp -= 0.7 * (8 + g.level) * dt;
    }
    if (e.freezeT > 0) e.freezeT -= dt;
    if (e.stunT > 0) e.stunT -= dt;
    if (e.airborne > 0) e.airborne -= dt;
    if (e.hp <= 0) {
      killEnemy(g, e, save, "dot");
      continue;
    }
    const slow = e.stunT > 0 ? 0 : e.freezeT > 0 ? 0.3 : 1;
    const dx = g.px - e.x;
    const dz = g.pz - e.z;
    const d = Math.hypot(dx, dz) || 1;
    e.x += (dx / d) * e.speed * slow * dt;
    e.z += (dz / d) * e.speed * slow * dt;
    e.y = heightAt(g.seed, e.x, e.z) + (e.flying ? 1.4 : 0);
    e.hitCd -= dt;
    if (d < e.r + 0.55 && e.hitCd <= 0) {
      hurtPlayer(g, e.dmg, e.boss || e.miniboss, save);
      e.hitCd = 0.7;
      if (S(g, "thorns") > 0) deal(g, e, S(g, "thorns"), save, "thorns", 0, false);
    }
    if (e.boss && e.kind === "final" && Math.random() < dt * 0.4) {
      hurtPlayer(g, e.dmg * 0.8, true, save);
    }
  }
  g.enemies = g.enemies.filter((e) => e.hp > 0);

  const pickupR = S(g, "pickup") * (g.items.magnet ? 20 : 1);
  for (const p of g.pickups) {
    if (g.powerT.magnet && p.kind === "xp") {
      p.x = g.px;
      p.z = g.pz;
    }
    const d = Math.hypot(p.x - g.px, p.z - g.pz);
    if (d < pickupR) {
      p.x += (g.px - p.x) * 8 * dt;
      p.z += (g.pz - p.z) * 8 * dt;
    }
    if (d < 1.1) {
      if (p.kind === "xp") gainXp(g, p.value, save);
      if (p.kind === "gold") g.gold += p.value;
      if (p.kind === "power" && p.power) {
        g.usedPower = true;
        const boost = S(g, "powerupBoost");
        if (p.power === "nuke") {
          for (const e of g.enemies) {
            if (!e.boss && dist2(g.px, g.pz, e.x, e.z) < Math.pow(150 * boost * 0.08, 2)) killEnemy(g, e, save, "nuke");
          }
        }
        if (p.power === "time") g.powerT.time = 12 * boost;
        if (p.power === "haste") g.powerT.haste = 20 * boost;
        if (p.power === "rage") g.powerT.rage = 15 * boost;
        if (p.power === "shield") g.shield += 25 * boost;
        if (p.power === "stonks") g.powerT.stonks = 15 * boost;
        if (p.power === "magnet") g.powerT.magnet = 1;
      }
      p.value = -1;
    }
  }
  g.pickups = g.pickups.filter((p) => p.value >= 0);

  for (const it of g.interact) {
    if (it.kind === "charge" && !it.used) {
      if (dist2(g.px, g.pz, it.x, it.z) < 16) {
        const rate = 0.18 * (1 + 0.04 * (g.items.wrench ?? 0));
        it.charge = Math.min(1, it.charge + dt * rate);
      }
    }
    const reach = it.kind === "portal" ? 3.2 : 2.1;
    if (dist2(g.px, g.pz, it.x, it.z) < reach * reach) {
      if (it.kind === "pot" || it.kind === "chest" || it.kind === "portal" || it.kind === "secret") useInteract(g, it, save);
    }
  }

  spawnTick(g, dtRaw);
  tickScript(g, save);

  if (g.phase === "stage" && !g.enemies.some((e) => e.miniboss) && g.scriptFired.includes("mini0") && g.stageT > 20) {
    /* miniboss death can drop chest */
  }
  if (g.kills >= 7500) completeQuest(save, "q-revolver");
  if (g.kills >= 12500) completeQuest(save, "q-bloody");
  if (g.phase === "swarm" && g.swarmT >= 60) completeQuest(save, "q-ghost");
  if (g.phase === "swarm" && g.swarmT >= 120) completeQuest(save, "q-bob");
  if (g.phase === "swarm" && g.swarmT >= 360) completeQuest(save, "q-souls");
  if (S(g, "difficulty") >= 0.4) completeQuest(save, "q-skuleg");
  if (S(g, "maxHp") >= 500) completeQuest(save, "q-chonk");
  if (g.gold >= 1000) completeQuest(save, "q-other-gold");
  if (g.runT >= 600) completeQuest(save, "q-other-survive");
  if (g.chestsOpened >= 10) completeQuest(save, "q-other-chests");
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
  if (e("bonewalker") >= 1000) {
    completeQuest(save, "q-sprint");
    completeQuest(save, "q-bone");
  }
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
  if ((save.counters.air ?? 0) >= 100) completeQuest(save, "q-glider");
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
  if (g.weapons.some((w) => w.id === "orbit")) completeQuest(save, "q-orbit");
  if (g.map === "dune" && g.charId === "sprint" && g.tier === 2 && g.phase === "bossmap") completeQuest(save, "q-fog");
  if (g.map === "dune" && g.charId === "arc" && g.tier === 2 && g.overlay.kind === "won") completeQuest(save, "q-beam");
  if (save.quests.length >= 100) completeQuest(save, "q-gambler");
  if (save.challenges >= 2) completeQuest(save, "q-arc");
  if (save.challenges >= 6) completeQuest(save, "q-void");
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

export function closeOverlay(g: GameState): void {
  if (g.overlay.kind === "chest" || g.overlay.kind === "item" || g.overlay.kind === "vendor") {
    g.overlay = { kind: "none" };
  }
}

export function terrainY(g: GameState, x: number, z: number): number {
  return heightAt(g.seed, x, z);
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
  save.counters.chests = (save.counters.chests ?? 0) + g.chestsOpened;
  save.counters.pots = (save.counters.pots ?? 0) + g.potsBroken;
  if ((save.counters.chests ?? 0) >= 25) completeQuest(save, "q-key");
  if ((save.counters.pots ?? 0) >= 150) completeQuest(save, "q-sneakers");
  if (save.challenges >= 3) completeQuest(save, "q-anvil");
  if (save.quests.length >= 20) completeQuest(save, "q-shop-refresh");
  if (save.quests.length >= 25) completeQuest(save, "q-shop-w1");
  if (save.quests.length >= 30) completeQuest(save, "q-shop-skip");
  if (save.quests.length >= 35) completeQuest(save, "q-shop-t1");
  if (save.quests.length >= 40) completeQuest(save, "q-shop-banish");
  if (save.quests.length >= 45) completeQuest(save, "q-shop-w2");
  if (g.map === "fog") grant(save, "item:oldmask");
}
