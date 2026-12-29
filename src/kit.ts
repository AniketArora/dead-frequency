import { drawItem } from "./illustrations";
import {
  LockKeyhole, Activity, ArrowUpRight, Axe, BadgeDollarSign, BicepsFlexed, Bomb, BookOpen, BowArrow, CircleDollarSign,
  CircleDot, CircleFadingPlus, Clover, Coins, Cross, Crosshair, Dice5, Disc, Droplet, Eclipse, Expand,
  Flame, FlameKindling, FlaskConical, Footprints, Gauge, HeartPulse, Magnet, Milestone, MoveRight, Orbit,
  Radiation, Radio, Rocket, ScanLine, Shield, ShieldPlus, Skull, Snowflake, Sparkles, Sword, Swords,
  Target, Timer, Tornado, TriangleAlert, Wind, Zap,
} from "lucide-static";
import { TOME_BY_ID } from "./data/tomes";
import { WEAPON_BY_ID } from "./data/weapons";

const weapons: Record<string,string> = {
  singularity:Magnet, thunderhead:Zap, reaper:Disc, patientZero:Radiation, broadcaster:Radio, horizon:Orbit,
  aegis: Shield, aura: CircleFadingPlus, axe: Axe, rang: Disc, hole: Eclipse, blood: Droplet, bone: Milestone,
  bow: BowArrow, orbit: Orbit, corrupt: Swords, execute: Skull, dice: Dice5, cone: FlameKindling,
  fireball: Flame, trail: Footprints, frost: Snowflake, hero: Sword, katana: Swords, lightning: Zap,
  mine: TriangleAlert, flask: FlaskConical, revolver: CircleDot, carbine: Radio, scythe: Skull,
  shotgun: ScanLine, rocket: Rocket, sniper: Crosshair, beam: Activity, sword: Sword, tornado: Tornado, dagger: ArrowUpRight,
};
const tomes: Record<string,string> = {
  xp: BookOpen, luck: Clover, cursed: Radiation, chaos: Sparkles, precision: Target, damage: Bomb,
  cooldown: Gauge, quantity: CircleFadingPlus, size: Expand, duration: Timer, speed: MoveRight,
  knockback: BicepsFlexed, shield: ShieldPlus, health: HeartPulse, regen: Cross, armor: Shield,
  evasion: Wind, bloody: Droplet, thorns: TriangleAlert, attraction: Magnet, agility: Footprints,
  golden: CircleDollarSign, silver: BadgeDollarSign,
};

export function insignia(id: string, weapon: boolean) {
  return weapon ? weapons[id] ?? Crosshair : tomes[id] ?? Coins;
}

export function kitRow(items: { id: string; level: number }[], slots: number, weapon: boolean) {
  const defs = weapon ? WEAPON_BY_ID : TOME_BY_ID;
  const empty = weapon ? Crosshair : BookOpen;
  return Array.from({length: 4}, (_,i) => {
    const item = items[i];
    if (i>=slots) return `<i class="locked" aria-label="Locked ${weapon?"weapon":"tome"} slot">${LockKeyhole}</i>`;
    if (!item) return `<i class="vacant" aria-label="Empty ${weapon ? "weapon" : "tome"} slot">${empty}</i>`;
    const name = `${defs[item.id].name} LV ${item.level}`;
    return `<i title="${name}" aria-label="${name}">${insignia(item.id,weapon)}<b>${item.level}</b></i>`;
  }).join("");
}

export function illustration(id: string, weapon: boolean): string {
  return drawItem(id, weapon, insignia(id, weapon));
}
