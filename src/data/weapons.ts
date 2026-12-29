export type WeaponKind =
  | "patientZero" | "broadcaster" | "horizon"
  | "aegis"
  | "aura"
  | "axe"
  | "rang"
  | "hole"
  | "blood"
  | "bone"
  | "bow"
  | "orbit"
  | "corrupt"
  | "execute"
  | "dice"
  | "cone"
  | "fireball"
  | "trail"
  | "frost"
  | "hero"
  | "katana"
  | "lightning"
  | "mine"
  | "flask"
  | "revolver"
  | "scythe"
  | "shotgun"
  | "rocket"
  | "sniper"
  | "beam"
  | "sword"
  | "tornado"
  | "dagger";

export type UpgradeLine =
  | { stat: "dmg"; add: number }
  | { stat: "size"; pct: number }
  | { stat: "proj"; add: number }
  | { stat: "kb"; pct: number }
  | { stat: "dur"; pct?: number; add?: number }
  | { stat: "spd"; pct?: number; add?: number }
  | { stat: "bounce"; add: number }
  | { stat: "crit"; add: number }
  | { stat: "critDmg"; add: number };

export type WeaponDef = {
  id: string;
  name: string;
  kind: WeaponKind;
  dmg: number;
  proj: number;
  cd: number;
  proc: number;
  crit: number;
  pierce: number;
  bounce: number;
  dur: number;
  durCap: number;
  speed: number;
  kb: number;
  sizeCap: number;
  usesQty: boolean;
  usesDur: boolean;
  usesSpd: boolean;
  usesKb: boolean;
  lines: UpgradeLine[];
  defaultUnlock: boolean;
  burst: number;
  minGap: number;
};

const BURST: Record<string, number> = {
  rang: 0.9,
  hole: 1.5,
  blood: 0.02,
  bone: 1,
  corrupt: 0.8,
  execute: 0.8,
  dice: 1,
  fireball: 1,
  hero: 0.75,
  katana: 0.5,
  lightning: 0.3,
  mine: 1,
  flask: 1,
  revolver: 1.1,
  carbine: 1.0,
  scythe: 1.5,
  shotgun: 1,
  rocket: 1,
  sniper: 1,
  sword: 0.5,
  tornado: 1,
  dagger: 1.1,
};

const MIN_GAP: Record<string, number> = {
  rang: 0.1,
  hole: 0.5,
  blood: 0.02,
  bone: 0.1,
  corrupt: 0.14,
  execute: 0.04,
  dice: 0.15,
  fireball: 0.15,
  hero: 0.15,
  katana: 0.02,
  lightning: 0.04,
  mine: 0.25,
  flask: 0.2,
  revolver: 0.02,
  carbine: 0.02,
  scythe: 0.1,
  shotgun: 0.25,
  rocket: 0.1,
  sniper: 0.3,
  sword: 0.1,
  tornado: 0.1,
  dagger: 0.02,
  trail: 0.15,
};

const W = (
  id: string,
  name: string,
  kind: WeaponKind,
  dmg: number,
  proj: number,
  cd: number,
  proc: number,
  extra: Partial<WeaponDef> & { lines: UpgradeLine[] },
): WeaponDef => ({
  id,
  name,
  kind,
  dmg,
  proj,
  cd,
  proc,
  crit: extra.crit ?? 0,
  pierce: extra.pierce ?? 1,
  bounce: extra.bounce ?? 0,
  dur: extra.dur ?? 0.5,
  durCap: extra.durCap ?? extra.dur ?? 0.5,
  speed: extra.speed ?? 1,
  kb: extra.kb ?? 1,
  sizeCap: extra.sizeCap ?? 1e9,
  usesQty: extra.usesQty ?? true,
  usesDur: extra.usesDur ?? false,
  usesSpd: extra.usesSpd ?? false,
  usesKb: extra.usesKb ?? true,
  lines: extra.lines,
  defaultUnlock: extra.defaultUnlock ?? false,
  burst: extra.burst ?? BURST[id] ?? 0,
  minGap: MIN_GAP[id] ?? 0,
});

export const WEAPONS: WeaponDef[] = [
  W("aegis", "Riot Plate", "aegis", 10, 2, 1.5, 1, {
    bounce: 1, kb: 3, dur: 0, durCap: 0, usesDur: false, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "kb", pct: 0.25 }],
  }),
  W("aura", "Thermite Field", "aura", 6, 0, 0.3, 0.7, {
    kb: 0.5, usesQty: false, usesDur: false, usesSpd: false,
    lines: [{ stat: "dmg", add: 1.4 }, { stat: "size", pct: 0.14 }],
  }),
  W("axe", "Throwing Hatchet", "axe", 6, 2, 1.4, 0.7, {
    dur: 0.82, durCap: 8, speed: 0.5, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 1.5 }, { stat: "size", pct: 0.1 }, { stat: "proj", add: 1 }, { stat: "dur", pct: 0.1 }],
  }),
  W("rang", "Return Disc", "rang", 9, 1, 0.8, 1, {
    pierce: 99, dur: 3, durCap: 10, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.14 }, { stat: "proj", add: 1 }, { stat: "spd", pct: 0.1 }],
  }),
  W("hole", "Gravity Mine", "hole", 4.5, 1, 1, 0.7, {
    dur: 2, durCap: 7, speed: 20, kb: 6, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 1.25 }, { stat: "size", pct: 0.13 }, { stat: "proj", add: 1 }, { stat: "dur", add: 0.12 }],
  }),
  W("blood", "Hemorrhage Bolt", "blood", 9, 1, 1.5, 1, {
    pierce: 99, dur: 0.75, durCap: 0.75, usesSpd: true,
    lines: [{ stat: "dmg", add: 1.5 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }],
  }),
  W("bone", "Ricochet Round", "bone", 11, 1, 0.4, 1, {
    crit: 0.1, bounce: 1, dur: 3, durCap: 10, speed: 0.35, kb: 1.5, usesDur: true, usesSpd: true, defaultUnlock: true,
    lines: [
      { stat: "dmg", add: 2.5 }, { stat: "proj", add: 1 }, { stat: "bounce", add: 1 },
      { stat: "crit", add: 0.12 }, { stat: "critDmg", add: 0.25 }, { stat: "spd", add: 0.2 },
    ],
  }),
  W("bow", "Compound Bow", "bow", 9, 1, 0.92, 1, {
    pierce: 99, dur: 0.5, durCap: 1, speed: 1.5, kb: 0.5, usesDur: true, usesSpd: true, defaultUnlock: true,
    lines: [
      { stat: "dmg", add: 1.75 }, { stat: "proj", add: 1 }, { stat: "size", pct: 0.15 },
      { stat: "crit", add: 0.08 }, { stat: "critDmg", add: 0.18 }, { stat: "spd", pct: 0.2 },
    ],
  }),
  W("orbit", "Guard Drones", "orbit", 12, 3, 1.5, 0.8, {
    defaultUnlock: true,
    dur: 3, durCap: 1e9, speed: 1.5, kb: 2.5, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 3 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 },
      { stat: "kb", pct: 0.25 }, { stat: "spd", add: 0.35 },
    ],
  }),
  W("corrupt", "Berserker Blade", "corrupt", 12, 1, 0.8, 0.8, {
    dur: 0.5, durCap: 5, speed: 30, kb: 2, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "spd", add: 4 }],
  }),
  W("execute", "Guillotine", "execute", 9, 1, 0.8, 1, {
    pierce: 8, dur: 0.5, durCap: 0.5, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 }, { stat: "crit", add: 0.05 }],
  }),
  W("dice", "Loaded Dice", "dice", 0, 1, 0.5, 1, {
    crit: 0.1, dur: 2, durCap: 5, speed: 0.6, kb: 2.5, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 },
      { stat: "crit", add: 0.1 }, { stat: "critDmg", add: 0.2 }, { stat: "spd", add: 0.2 },
    ],
  }),
  W("cone", "Flamethrower", "cone", 16, 0, 2, 0.7, {
    dur: 1.5, durCap: 1e9, kb: 0.5, usesQty: false, usesDur: true, usesSpd: false,
    lines: [{ stat: "dmg", add: 4 }, { stat: "size", pct: 0.15 }, { stat: "dur", add: 0.2 }],
  }),
  W("fireball", "Flare Launcher", "fireball", 10, 1, 0.5, 1, {
    dur: 2, durCap: 5, speed: 0.5, usesDur: true, usesSpd: true, defaultUnlock: true,
    lines: [{ stat: "dmg", add: 2.5 }, { stat: "size", pct: 0.16 }, { stat: "proj", add: 1 }, { stat: "spd", pct: 0.2 }],
  }),
  W("trail", "Incendiary Trail", "trail", 5, 1, 0, 0.8, {
    defaultUnlock: true,
    dur: 1.5, durCap: 8, kb: 0, usesDur: true, usesSpd: false, usesKb: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "dur", pct: 0.12 }],
  }),
  W("frost", "Cryo Pulse", "frost", 9, 0, 1.25, 0.9, {
    dur: 1.6, durCap: 1e9, kb: 0.5, usesQty: false, usesDur: true, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.1 }, { stat: "dur", add: 0.12 }],
  }),
  W("hero", "Officer Saber", "hero", 11, 1, 0.75, 0.8, {
    dur: 0.5, durCap: 5, speed: 30, kb: 2, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "spd", add: 4 }],
  }),
  W("katana", "Combat Katana", "katana", 11, 1, 0.4, 0.95, {
    dur: 0.5, durCap: 0.5, usesSpd: false,
    lines: [
      { stat: "dmg", add: 2.2 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 },
      { stat: "crit", add: 0.08 }, { stat: "critDmg", add: 0.2 },
    ],
  }),
  W("lightning", "Tesla Coil", "lightning", 7, 1, 1.1, 1, {
    defaultUnlock: true,
    bounce: 0, dur: 1, durCap: 1, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 }, { stat: "bounce", add: 1 }],
  }),
  W("mine", "Claymore Mine", "mine", 10, 1, 1, 0.8, {
    dur: 4, durCap: 1e9, kb: 4, usesDur: true, usesSpd: false,
    lines: [{ stat: "dmg", add: 3 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "dur", add: 0.4 }],
  }),
  W("flask", "Toxin Flask", "flask", 1, 1, 0.8, 0.9, {
    dur: 3, durCap: 5, speed: 16, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 0.5 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 },
      { stat: "dur", add: 1 }, { stat: "spd", add: 2 },
    ],
  }),
  W("revolver", "Service Revolver", "revolver", 5, 6, 1.4, 0.9, {
    crit: 0.05, bounce: 0, dur: 1, durCap: 5, speed: 2, kb: 0.4, sizeCap: 4, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 2.5 }, { stat: "proj", add: 1 }, { stat: "crit", add: 0.1 },
      { stat: "critDmg", add: 0.2 }, { stat: "bounce", add: 1 }, { stat: "spd", pct: 0.2 },
    ],
  }),
  W("carbine", "Pulse Carbine", "revolver", 6, 3, 1.05, 0.9, {
    crit: 0.05, bounce: 0, dur: 1.2, durCap: 5, speed: 2, kb: 0.6, sizeCap: 4, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 2.5 }, { stat: "proj", add: 1 }, { stat: "crit", add: 0.1 },
      { stat: "critDmg", add: 0.2 }, { stat: "bounce", add: 1 }, { stat: "spd", pct: 0.2 },
    ],
  }),
  W("scythe", "Rotor Saw", "scythe", 11, 1, 0.85, 0.8, {
    dur: 0.5, durCap: 0.5, usesSpd: false,
    lines: [{ stat: "dmg", add: 1.5 }, { stat: "size", pct: 0.12 }, { stat: "proj", add: 1 }, { stat: "kb", pct: 0.15 }],
  }),
  W("shotgun", "Trench Shotgun", "shotgun", 9, 1, 1, 1, {
    crit: 0.05, dur: 0.8, durCap: 0.8, kb: 3, usesSpd: false,
    lines: [
      { stat: "dmg", add: 3 }, { stat: "proj", add: 1 }, { stat: "size", pct: 0.15 },
      { stat: "crit", add: 0.1 }, { stat: "critDmg", add: 0.2 },
    ],
  }),
  W("rocket", "Hunter Missile", "rocket", 11, 1, 0.3, 1, {
    crit: 0.05, dur: 5, durCap: 5, kb: 2, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "proj", add: 1 }, { stat: "crit", add: 0.08 }, { stat: "spd", pct: 0.2 }],
  }),
  W("sniper", "Marksman Rifle", "sniper", 22, 1, 1, 1.5, {
    crit: 0.05, pierce: 12, dur: 1, durCap: 1, kb: 4, usesSpd: false,
    lines: [{ stat: "dmg", add: 4 }, { stat: "proj", add: 1 }, { stat: "size", pct: 0.13 }],
  }),
  W("beam", "Link Beam", "beam", 10, 0, 1, 0.75, {
    dur: 4, durCap: 1e9, kb: 0.5, usesQty: false, usesDur: true, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.2 }, { stat: "dur", add: 0.2 }],
  }),
  W("sword", "Combat Knife", "sword", 11, 1, 0.75, 0.8, {
    dur: 0.5, durCap: 0.5, kb: 2, usesSpd: false, defaultUnlock: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 }, { stat: "kb", pct: 0.25 }],
  }),
  W("tornado", "Vortex Grenade", "tornado", 8, 1, 0.8, 1, {
    pierce: 99, dur: 1.2, durCap: 5, speed: 20, kb: 3, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 2 }, { stat: "size", pct: 0.14 }, { stat: "proj", add: 1 },
      { stat: "kb", pct: 0.2 }, { stat: "spd", pct: 0.2 },
    ],
  }),
  W("dagger", "Homing Dart", "dagger", 9, 1, 0.5, 0.9, {
    bounce: 1, dur: 2.5, durCap: 8, speed: 0.75, kb: 0.4, sizeCap: 3.5, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "proj", add: 1 }, { stat: "bounce", add: 1 }, { stat: "spd", pct: 0.15 }],
  }),
];

// Only the Mystery Box rolls this pool. Expedition offers iterate WEAPONS.
export const EXPERIMENTS = [
  W("singularity", "The Singularity", "hole", 13, 1, 3.2, 1, {
    usesQty:false, dur:2.4, durCap:4, usesDur:true, kb:0, speed:0, lines:[],
  }),
  W("thunderhead", "Thunderhead", "lightning", 12, 1, 1.65, 1, { bounce:10, kb:.25, lines:[] }),
  W("reaper", "The Reaper", "rang", 16, 3, 1.15, 1, { speed:1.55, dur:1.45, pierce:100, kb:.5, lines:[] }),
  W("patientZero", "Patient Zero", "patientZero", 14, 1, 2.8, 1, { usesQty:false, dur:9, usesDur:true, lines:[] }),
  W("broadcaster", "The Broadcaster", "broadcaster", 25, 1, 2.2, 1, { usesQty:false, kb:5, lines:[] }),
  W("horizon", "Event Horizon", "horizon", 10, 1, 3.6, 1, { usesQty:false, dur:2.2, usesDur:true, kb:0, lines:[] }),
];

export const experimentEffects: Record<string,string> = {
  singularity:"A gravity well pulls the horde into a crushing core",
  thunderhead:"Lightning jumps through up to 11 targets per bolt",
  reaper:"Blades slice through enemies again on the return trip",
  patientZero:"Turns a regular infected against the horde for 9 seconds",
  broadcaster:"A sonic pulse shreds the crowd and clears incoming shots",
  horizon:"Lifts and immobilizes nearby infected for 2.2 seconds",
};

export const WEAPON_BY_ID = Object.fromEntries([...WEAPONS, ...EXPERIMENTS].map((w) => [w.id, w]));
