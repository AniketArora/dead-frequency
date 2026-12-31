import type { Interact } from "./sim/types";

/** The game's rarity colours, as used on cards. */
export const RARITY_TINT: Record<string, number> = { common: 0xdfdfcf, rare: 0x58a9ff, epic: 0xc06cff, legendary: 0xffb52e };

/** What a prop offers: loot, help, danger or a way on. Its ground ring and its radar mark share the colour. Null leaves it unmarked. */
export function signalColor(it: Interact): number | null {
  if ("used" in it && it.used) return null;
  switch (it.kind) {
    case "control": return it.action==="breaker" || it.action==="generator" ? 0x54bdff : it.action==="chamber" ? 0xff4029 : 0xff8850;
    case "station": return it.service === "box" ? 0xffc241 : it.service === "amp" ? 0xc06cff : 0x74ffe6;
    case "device": return it.system==="fuel" ? null : it.system==="fuse" || it.system==="lift" ? 0xffc241 : 0x80eaf7;
    case "chest": return it.free ? 0x6dffd0 : 0xffb347;
    case "moai": return it.mode === 3 ? 0xffc83d : 0xa98bff;
    case "vendor": case "micro": return RARITY_TINT[it.rarity];
    case "magnet": case "balance": return 0x74e8ff;
    case "greed": case "goldkey": case "present": return 0xffc83d;
    case "challenge": return 0xff8a3a;
    case "curse": case "coffin": case "dgrave": case "bossportal": return 0xff3a22;
    case "grave": return 0x86ffc0;
    case "cryptkey": case "crypt": case "cryptexit": case "portal": return 0x8fe4ff;
    case "boom": case "egg": case "secret": case "oldmask": return 0xcf8dff;
    default: return null;
  }
}

/** The colour of each weapon's fire. Its shots, its strikes and the sparks where it lands all share it. */
const INK: Record<string, number> = {
  singularity:0xc053ff, thunderhead:0x61efff, reaper:0xff4050, patientZero:0x6fff61, broadcaster:0xffb335, horizon:0x65baff,
  fireball: 0xff6a18, cone: 0xff7a1e, trail: 0xff7a1e, aura: 0xff7a1e, rocket: 0xff8a3a, mine: 0xffa02e, shotgun: 0xffb85a,
  sniper: 0xfff0bc, revolver: 0xffcd6a, carbine: 0x5ffde0, bone: 0xf0e6c2, bow: 0xd6ffb4, axe: 0xdfe9ea, sword: 0xfff0d4,
  katana: 0x9ffcff, scythe: 0xffc23a, execute: 0xff3b36, hero: 0xffd45e, corrupt: 0xc84bff, blood: 0xff2a3c, dice: 0xff5cc8,
  dagger: 0xb994ff, rang: 0x6ff0ff, orbit: 0x9ff6ff, beam: 0x59ffe0, frost: 0x9fe2ff, lightning: 0xa9c8ff, tornado: 0xcfe6ea,
  hole: 0x8a5cff, flask: 0xa4f03c, aegis: 0x8fe0ff, pulse: 0x7affed, boblight: 0xffe08a,
};
export const inkOf = (weapon: string) => INK[weapon] ?? 0xffa252;
