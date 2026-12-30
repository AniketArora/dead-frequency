import type { GameState } from "./sim/types";
type Totals = { weapon: string; amount: number; kills: number };
let current: GameState | undefined;
let damage = new Map<string, Totals>();
let bossSeconds = 0,
  swarmSeconds = 0,
  portalSeconds = -1,
  bossHP = 0;
export function track(run?: GameState) {
  current = run;
  damage = new Map();
  bossSeconds = swarmSeconds = bossHP = 0;
  portalSeconds = -1;
}
export function hit(run: GameState, weapon: string, amount: number) {
  if (current !== run) return;
  let row = damage.get(weapon);
  if (!row) {
    row = { weapon, amount: 0, kills: 0 };
    damage.set(weapon, row);
  }
  if (amount === 0) row.kills++;
  else row.amount += amount;
}
export function observe(g: GameState, dt: number) {
  if (current !== g) return;
  if (g.phase === "swarm") swarmSeconds += dt;
  if (
    portalSeconds < 0 &&
    g.interact.some((i) => i.kind === "bossportal" && i.discovered)
  )
    portalSeconds = g.realT;
  const boss = g.enemies.find((e) => e.boss);
  if (boss) {
    bossSeconds += dt;
    bossHP = Math.max(bossHP, boss.maxHp);
  }
}
export function totals() {
  return {
    damage: [...damage.values()].slice(0, 32),
    bossSeconds,
    swarmSeconds,
    portalSeconds,
    bossHP,
  };
}
