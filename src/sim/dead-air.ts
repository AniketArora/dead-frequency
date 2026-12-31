import { insideAir, surfaceAccess, type Access } from "./air-access";
import { addFlat, mulStat, finalStat } from "../math";
import type { GameState, WeaponInst } from "./types";
import { EXPERIMENTS, WEAPON_BY_ID } from "../data/weapons";

const events = {
  hunt: { name:"The Hunt", rule:"Fast pack · Full resupply on clear" },
  blood: { name:"Blood Moon", rule:"Faster horde · Double credits" },
  lost: { name:"Signal Lost", rule:"Radar offline · Wraiths incoming" },
  blackout: { name:"Blackout", rule:"Emergency lights only · Stay close" },
  breach: { name:"Containment Breach", rule:"Elite squads released" },
};
const rotation: Partial<Record<number,keyof typeof events>> = {
  5:"hunt", 8:"blood", 12:"lost", 15:"blackout", 18:"breach",
};
export const specialRound = (round: number) => rotation[round % 20];
export function activeEvent(g: GameState) {
  return g.air && !g.air.rest ? specialRound(g.air.round) : undefined;
}
export function eventInfo(round: number) {
  const key = specialRound(round);
  return key && events[key];
}

export const perks = [
  { name: "Iron Blood", price: 3000, effect: "Double maximum health and heal the difference" },
  { name: "Overclock", price: 3000, effect: "35% faster attacks" },
  { name: "Adrenaline", price: 2000, effect: "25% faster movement" },
  { name: "Double Feed", price: 4000, effect: "One extra projectile on compatible weapons" },
  { name: "Dead Signal", price: 2500, effect: "Double Pulse charge from kills" },
  { name: "Scavenger", price: 2000, effect: "30% more credits per kill" },
];
export const grades = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Anomalous"];
export const ampPrices = [5000, 15000, 30000];
export const ampEffects = ["Double damage", "+50% damage and +1 projectile or +30% size", "Double damage and +50% size"];
export const arsenal = ["carbine","shotgun","rocket","revolver","sniper","fireball","lightning","tornado","hole","frost","bow","axe","beam","orbit","katana","dagger"];
export type AirStation = { kind: "station"; service: "box" | "amp" | number; x: number; z: number };
export type AirRun = {
  access?: Access;
  round: number; pending: number; rest: number; perks: number[]; spins: number; movesIn: number;
  experimentalSpins?: number;
  sites: number[][]; site: number;
};
export function roundSize(round: number) {
  const total = 8 + 6 * round;
  return specialRound(round) === "hunt" ? Math.ceil(total * .55) : total;
}
export const boxPrice = (g: GameState) => g.powerT.surge ? 10 : 950;
export const untilMove = () => 4 + Math.floor(Math.random() * 5);
export function initAir(g: GameState, pads: number[][]) {
  g.air = { round: 1, pending: roundSize(1), rest: 0, perks: [], spins: 0, movesIn: untilMove(), sites: [pads[0],[-6,-6],pads[5],pads[8],[0,-19],[28,0],[-24,0],[0,25]], site: 0, access:{open:[],powered:false,chamber:"sealed"} };
  surfaceAccess(g);
}

export function visitStation(g: GameState, station: AirStation) {
  const a = g.air;
  if (!a || g.overlay.kind !== "none") return;
  if (station.service !== "box") {
    if (a.access && !a.access.powered) return;
    g.overlay = {kind:"station", service:station.service};
    return;
  }
  const price = boxPrice(g);
  if (g.gold < price) return;
  g.gold -= price;
  a.spins++;
  const guaranteed = (a.experimentalSpins ?? 0) > 0;
  if (a.experimentalSpins) a.experimentalSpins--;
  const r = guaranteed ? 1 : Math.random();
  const grade = r < .4 ? 0 : r < .7 ? 1 : r < .88 ? 2 : r < .97 ? 3 : r < .995 ? 4 : 5;
  const pool = grade === 5 ? EXPERIMENTS.map(w=>w.id) : arsenal;
  g.overlay = {kind:"roll", id:pool[Math.floor(Math.random()*pool.length)], grade};
  if (--a.movesIn === 0) {
    const sites = a.sites.map((_,i)=>i).filter(i=>i!==a.site && insideAir(g,a.sites[i][0],a.sites[i][1]));
    a.site = sites[Math.floor(Math.random()*sites.length)];
    [station.x,station.z] = a.sites[a.site];
    a.movesIn = untilMove();
  }
}

export function buyStation(g: GameState, slot: number) {
  const a = g.air, o = g.overlay;
  if (!a || o.kind !== "station" || (a.access && !a.access.powered)) return;
  if (o.service === "amp") {
    const w = g.weapons[slot];
    if (!w) return;
    const tier = w.amp ?? 0, price = ampPrices[tier];
    if (!price || g.gold < price) return;
    g.gold -= price;
    w.amp = tier + 1;
    w.dmg += Math.max(w.dmg, 5) * (tier === 1 ? .5 : 1);
    if (tier === 1 && WEAPON_BY_ID[w.id].usesQty) w.proj++;
    else if (tier === 1) w.size *= 1.3;
    if (tier === 2) w.size *= 1.5;
  } else {
    const i = o.service, perk = perks[i];
    if (!perk || a.perks.includes(i) || a.perks.length >= 4 || g.gold < perk.price) return;
    g.gold -= perk.price;
    a.perks.push(i);
    if (i === 0) {
      const hp = finalStat("maxHp",g.stats.maxHp);
      mulStat(g.stats,"maxHp",2);
      g.hp += finalStat("maxHp",g.stats.maxHp) - hp;
    }
    if (i === 1) mulStat(g.stats,"attackSpeed",1.35);
    if (i === 2) mulStat(g.stats,"moveSpeed",1.25);
    if (i === 3) addFlat(g.stats,"quantity",1);
  }
  g.overlay = {kind:"none"};
}

export function improveRoll(w: WeaponInst, grade: number, duplicate: boolean) {
  const base = WEAPON_BY_ID[w.id];
  w.dmg += base.dmg * ((duplicate ? .35 : 0) + grade * .3);
  w.level += grade + Number(duplicate);
  if (grade >= 3) {
    if (base.usesQty) w.proj++;
    else w.size += .3;
  }
}
