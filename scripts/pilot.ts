import { finalStat } from "../src/math";
import type { SaveData } from "../src/save";
import {
  FINAL_RING, acceptBalance, broadcast, canRebound, closeOverlay, endRun, hasChestReward, nextChestPrice, pickMoai, pickOffer, pickStat, startRun, step,
  tryUseManual, useTarget, type Input,
} from "../src/sim/game";
import { chaseTarget } from "../src/sim/navigation";
import type { GameState, Interact, Offer } from "../src/sim/types";
import { arenaRadius, resolveBlocks } from "../src/sim/yard";

type Point = { x: number; z: number };
type Goal = Point & { why: string; stay?: boolean };

/** What a player can take in at a glance: the screen shows about this far, and a hand corrects course about eight times a second. */
const SIGHT = 24, REACTION = 0.12;
const LOOK_AHEAD = [0.18, 0.4, 0.7, 1.05];
const HEADINGS = 16;
/** Seconds after which a run counts as stuck. */
const LONGEST = 2600;

const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export type Habits = {
  /** The level it wants before it wakes the boss of each stage. Below that it waits for the clock to open the portal. */
  bossLevels: number[];
  /** Seconds into the first stage after which it wakes the boss anyway. */
  bossAt: number;
  /** A secret to go and wake once it is strong enough, for the quests that ask for one. */
  errand?: { id: string; level: number };
};

/**
 * Plays the game to find out whether it can be won. It sees what the screen shows, reacts late, and acts only through
 * the calls the HUD makes. It does know where shrines and keys are, which saves it the searching a person would do.
 */
export class Pilot {
  readonly input: Input = { mx: 0, mz: 0, jump: false, slam: false, flex: false, slide: false };
  goal: Goal | null = null;
  private due = 0;
  private refused = new Set<Interact>();
  private stuckAt = { x: 0, z: 0, t: 0 };

  constructor(private readonly habits: Habits) {}

  /** Call once per tick, before `step`. */
  act(g: GameState, save: SaveData): Input {
    this.input.jump = this.input.slam = this.input.flex = false;
    if (g.overlay.kind !== "none") {
      this.choose(g, save);
      return this.input;
    }
    if (g.realT < this.due) return this.input;
    this.due = g.realT + REACTION;
    this.goal = this.want(g, save);
    this.steer(g);
    this.press(g, save);
    return this.input;
  }

  private choose(g: GameState, save: SaveData): void {
    const o = g.overlay;
    if (o.kind === "level") pickOffer(g, best(o.offers, (offer) => taste(g, offer)), save);
    else if (o.kind === "stats") pickStat(g, best(o.offers, (offer) => STAT_TASTE[offer.stat] ?? 0.3));
    else if (o.kind === "moai") {
      pickMoai(g, best(o.items, (row) => ["common", "rare", "epic", "legendary"].indexOf(row.rarity)), save);
      closeOverlay(g, save);
    } else if (o.kind === "balance") {
      if ((STAT_TASTE[o.trade.up] ?? 0.3) > (STAT_TASTE[o.trade.down] ?? 0.3)) acceptBalance(g);
      else closeOverlay(g, save);
    } else closeOverlay(g, save);
  }

  /** What it would walk to if nothing were chasing it. */
  private want(g: GameState, save: SaveData): Goal | null {
    const me = { x: g.px, z: g.pz };
    const go = (it: Interact | undefined, why: string, stay = false): Goal | null => (it ? { x: it.x, z: it.z, why, stay } : null);
    const find = (kind: Interact["kind"]) => g.interact.find((it) => it.kind === kind && !("used" in it && it.used));
    const portal = find("portal");
    if (portal) return go(portal, "portal");
    if (g.phase === "swarm" && g.map === "fog" && !g.inVault) {
      return go(g.cryptKey || g.vaultOpened ? find("crypt") : find("cryptkey"), "crypt");
    }
    if (g.inVault && g.phase === "stage") {
      const loot = nearestOf(me, g.interact.filter((it) => it.kind === "pot" || (it.kind === "chest" && (it.free || g.gold >= nextChestPrice(g)))), 40);
      return loot ? go(loot, "crypt loot") : go(find("cryptexit"), "crypt exit");
    }
    // A boss dies faster from close by, where the weapons pick it over the crowd.
    const boss = g.enemies.find((e) => e.boss && e.hp > 0);
    if (boss) return away(me, boss) > 9 ? { x: boss.x, z: boss.z, why: "boss" } : null;
    if (g.phase === "bossmap") return null;

    const errand = this.habits.errand;
    const secret = errand && g.level >= errand.level && g.phase === "stage" ? g.interact.find((it) => it.kind === "secret" && it.id === errand.id && !it.used) : undefined;
    if (secret) return go(secret, "errand");
    const ready = g.level >= (this.habits.bossLevels[g.stage - 1] ?? Infinity) || (g.stage === 1 && g.stageT > this.habits.bossAt);
    const arch = g.interact.find((it) => it.kind === "bossportal" && !it.used);
    if (g.phase === "stage" && ready && !boss && arch) return go(arch, "arch");

    const price = nextChestPrice(g);
    const useful = (it: Interact) => {
      if (this.refused.has(it) || ("used" in it && it.used)) return 0;
      const d = away(me, it);
      if (it.kind === "chest") return (it.free || g.gold >= price) && hasChestReward(g, save) && d < 60 ? 60 - d : 0;
      if (it.kind === "charge") return d < 45 && crowdNear(g, 9) < 12 ? 48 - d + 30 * it.charge : 0;
      if (it.kind === "moai") return d < 45 ? 50 - d : 0;
      if (it.kind === "magnet") return d < 20 && g.pickups.length > 40 ? 40 - d : 0;
      if (it.kind === "pot") return d < 9 ? 14 - d : 0;
      if (it.kind === "cryptkey") return d < 30 ? 40 - d : 0;
      return 0;
    };
    let pick: Interact | undefined, worth = 0;
    for (const it of g.interact) {
      const value = useful(it);
      if (value > worth) [pick, worth] = [it, value];
    }
    // Drops in view are worth a detour, but not a trip across the map.
    const drops = heap(g);
    if (drops && drops.worth > worth) return { ...drops, why: "drops" };
    if (pick) return go(pick, pick.kind, pick.kind === "charge");
    // Nothing in reach: wander towards the nearest relay it has not held.
    return go(nearestOf(me, g.interact.filter((it) => it.kind === "charge" && !it.used), 400), "far relay");
  }

  private steer(g: GameState): void {
    const pace = 8.5 * finalStat("moveSpeed", g.stats.moveSpeed) * (g.powerT.haste ? 1.75 : 1);
    const hp = Math.max(1, g.hp + g.shield);
    const near = g.enemies.filter((e) => e.hp > 0 && !e.ally && Math.hypot(e.x - g.px, e.z - g.pz) < SIGHT);
    const goal = this.goal;
    let gx = 0, gz = 0, togo = 0;
    if (goal) {
      const via = g.inVault ? null : chaseTarget({ map: g.map, px: goal.x, pz: goal.z }, { x: g.px, z: g.pz, r: 0.48 }, g.phase === "bossmap" ? FINAL_RING : undefined);
      const to = via ?? goal;
      togo = away(goal, { x: g.px, z: g.pz });
      const len = Math.hypot(to.x - g.px, to.z - g.pz) || 1;
      gx = (to.x - g.px) / len;
      gz = (to.z - g.pz) / len;
    }
    const radius = g.phase === "bossmap" && !g.inVault ? FINAL_RING : arenaRadius(g.map);
    let top = -Infinity;
    for (let n = -1; n < HEADINGS; n++) {
      const a = (n / HEADINGS) * Math.PI * 2;
      const hx = n < 0 ? 0 : Math.sin(a), hz = n < 0 ? 0 : Math.cos(a);
      let danger = 0;
      let walked = 0;
      for (const [i, t] of LOOK_AHEAD.entries()) {
        const p = { x: g.px + hx * pace * t, z: g.pz + hz * pace * t };
        if (g.inVault) {
          p.x = Math.max(-15, Math.min(15, p.x));
          p.z = Math.max(-15, Math.min(15, p.z));
        } else {
          const r = Math.hypot(p.x, p.z);
          if (r > radius) { p.x *= radius / r; p.z *= radius / r; }
          resolveBlocks(p, 0.48, g.map);
        }
        walked = Math.hypot(p.x - g.px, p.z - g.pz) / (pace * t);
        const soon = 1 / (1 + i);
        for (const e of near) {
          const still = e.stunT > t || g.powerT.time;
          const reach = e.r + 1.22 + (still ? 0 : e.speed * t * 0.8);
          const gap = Math.hypot(p.x - e.x, p.z - e.z) - reach;
          const hurt = Math.min(1.2, (e.dmg / hp) * (e.boss || e.miniboss ? 2.4 : 1));
          danger += gap < 0 ? (0.35 + hurt) * soon * Math.min(1.6, 0.5 - gap * 0.25) : (0.05 * soon) / (0.4 + gap);
        }
        for (const z of g.zones) {
          if (z.kind !== "hazard") continue;
          const live = (z.arm ?? 0) < t + 0.12 && z.life > t;
          let zx = z.x, zz = z.z;
          if (z.chase) {
            const len = Math.hypot(p.x - zx, p.z - zz) || 1, moved = Math.min(len, z.chase * t);
            zx += ((p.x - zx) / len) * moved;
            zz += ((p.z - zz) / len) * moved;
          }
          if (Math.hypot(p.x - zx, p.z - zz) < z.r + 0.6) danger += (live ? 2.6 : 0.5) * Math.min(1.4, 0.3 + (z.dmg / hp) * 2.2) * soon;
        }
        for (const b of g.bolts) {
          if (Math.hypot(p.x - b.x - b.vx * t, p.z - b.z - b.vz * t) < 1.3) danger += 1.2 * soon;
        }
      }
      let score = -danger - (n >= 0 && walked < 0.5 ? 0.9 : 0);
      if (goal) {
        const pull = goal.stay && togo < 3 ? 0 : 0.55;
        score += pull * (hx * gx + hz * gz);
        if (goal.stay && togo < 3.2) score += n < 0 ? 0.8 : Math.hypot(g.px + hx * 2 - goal.x, g.pz + hz * 2 - goal.z) < 3.2 ? 0.5 : -0.4;
      } else {
        // With nowhere to be, keep circling and stay off the walls.
        const mid = Math.hypot(g.px + hx * 6, g.pz + hz * 6) / radius;
        score -= 0.6 * Math.max(0, mid - 0.55);
        score += 0.12 * (hx * Math.sin(g.yaw) + hz * Math.cos(g.yaw));
      }
      if (n >= 0) score += 0.08 * (hx * this.input.mx + hz * this.input.mz);
      if (score > top) {
        top = score;
        this.input.mx = hx;
        this.input.mz = hz;
      }
    }
    // A minute of getting nowhere means the goal is somewhere it cannot go.
    if (goal && away(this.stuckAt, { x: g.px, z: g.pz }) > 6) this.stuckAt = { x: g.px, z: g.pz, t: g.realT };
    else if (goal && !goal.stay && g.realT - this.stuckAt.t > 25) {
      const it = g.interact.find((row) => row.x === goal.x && row.z === goal.z);
      if (it && it.kind !== "portal" && it.kind !== "bossportal") this.refused.add(it);
      this.stuckAt.t = g.realT;
    }
  }

  private press(g: GameState, save: SaveData): void {
    const close = crowdNear(g, 3.4), around = crowdNear(g, 8);
    const low = g.hp < 0.45 * finalStat("maxHp", g.stats.maxHp);
    if (g.signal >= 100 && (around >= 9 || (low && around >= 3) || (g.phase === "bossmap" && around >= 1))) broadcast(g, save);
    const penned = close >= 3;
    this.input.jump = (penned && g.grounded) || canRebound(g);
    this.input.slam = !g.grounded && g.vy < 0 && around >= 7 && !g.diving;
    this.input.slide = close >= 1 && g.grounded && g.slide > 0.4;
    const target = useTarget(g);
    if (!target || away(target, { x: g.px, z: g.pz }) > 2.9) return;
    const wanted = target.kind === "moai" || target.kind === "magnet" || target.kind === "crypt" || target.kind === "cryptexit"
      || (target.kind === "chest" && (target.free || g.gold >= nextChestPrice(g)))
      || (target.kind === "bossportal" && this.goal?.why === "arch") || (target.kind === "secret" && this.goal?.why === "errand");
    if (wanted) tryUseManual(g, save);
  }
}

function crowdNear(g: GameState, r: number): number {
  let n = 0;
  for (const e of g.enemies) if (e.hp > 0 && !e.ally && Math.hypot(e.x - g.px, e.z - g.pz) < r + e.r) n++;
  return n;
}

function nearestOf<T extends Point>(me: Point, list: T[], max: number): T | undefined {
  let found: T | undefined, reach = max;
  for (const row of list) {
    const d = away(me, row);
    if (d < reach) [found, reach] = [row, d];
  }
  return found;
}

/** The richest patch of XP on screen. */
function heap(g: GameState): (Point & { worth: number }) | null {
  const cells = new Map<string, { x: number; z: number; value: number; n: number }>();
  for (const p of g.pickups) {
    const d = Math.hypot(p.x - g.px, p.z - g.pz);
    if (d > SIGHT || d < 1) continue;
    const key = `${Math.floor(p.x / 6)},${Math.floor(p.z / 6)}`, cell = cells.get(key) ?? { x: 0, z: 0, value: 0, n: 0 };
    cell.x += p.x; cell.z += p.z; cell.n++;
    cell.value += p.kind === "power" ? 14 : p.kind === "borgar" ? (g.hp < 60 ? 20 : 4) : p.value;
    cells.set(key, cell);
  }
  let top: (Point & { worth: number }) | null = null;
  for (const c of cells.values()) {
    const at = { x: c.x / c.n, z: c.z / c.n };
    const worth = 10 + Math.min(40, c.value * 2) - 0.8 * Math.hypot(at.x - g.px, at.z - g.pz);
    if (worth > (top?.worth ?? 0)) top = { ...at, worth };
  }
  return top;
}

const best = <T>(rows: T[], score: (row: T) => number): number =>
  rows.reduce((top, row, i) => (score(row) > score(rows[top]) ? i : top), 0);

const GRADE = { common: 0, uncommon: 0.25, rare: 0.5, epic: 0.75, legendary: 1.1 };
const TOME_TASTE: Record<string, number> = {
  damage: 2.2, cooldown: 2.1, quantity: 2.6, size: 1.4, precision: 1.2, health: 1.5, regen: 1.1, armor: 1.4, shield: 1.4, evasion: 1.3,
  agility: 1.3, bloody: 1.3, xp: 1.6, luck: 1.1, duration: 0.8, speed: 0.6, knockback: 0.7, attraction: 0.8, golden: 0.7, silver: 0.1, thorns: 0.5, cursed: 0.2, chaos: 0.9,
};
const STAT_TASTE: Record<string, number> = {
  quantity: 3, damage: 2.2, attackSpeed: 1.9, maxHp: 1.6, armor: 1.5, moveSpeed: 1.4, lifesteal: 1.3, crit: 1.2, critDamage: 0.9, size: 1.2,
  evasion: 1.2, shield: 1.2, regen: 1, luck: 0.9, xpGain: 1.1, goldGain: 0.7, duration: 0.7, projSpeed: 0.5, extraJumps: 0.8, pickup: 0.6,
};

/** The usual advice: fill the weapon slots, take damage and speed, then stack what is already carried. */
function taste(g: GameState, offer: Offer): number {
  const grade = GRADE[offer.rarity];
  if (offer.kind === "newWeapon") return 3 + grade;
  if (offer.kind === "newTome") return 1.1 + (TOME_TASTE[offer.id] ?? 0.5) + grade;
  if (offer.kind === "tome") return 0.5 + (TOME_TASTE[offer.id] ?? 0.5) + grade;
  const lines = offer.lines ?? [];
  return 1.7 + grade + 0.45 * lines.filter((line) => line.stat === "dmg" || line.stat === "proj").length + 0.1 * Math.min(6, g.level / 5);
}

export type Flight = Pick<Parameters<typeof startRun>[0], "map" | "tier" | "charId" | "seed" | "challenge">;

/** Plays one run to its end and banks it, as the page would. `watch` is called after every tick. */
export function fly(save: SaveData, flight: Flight, habits: Partial<Habits> = {}, watch?: (g: GameState) => void): GameState {
  const g = startRun({ ...flight, save, clock: 1 });
  const fog = flight.map === "fog";
  const pilot = new Pilot({ bossLevels: fog ? [] : [26, 60, 95], bossAt: fog ? Infinity : 330, ...habits });
  while (!g.over && g.realT < LONGEST) {
    step(g, pilot.act(g, save), 1 / 30, save);
    watch?.(g);
  }
  endRun(g, save);
  return g;
}
