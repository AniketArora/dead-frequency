export type WeaponKind =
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
  source: string;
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
};

const W = (
  id: string,
  name: string,
  source: string,
  kind: WeaponKind,
  dmg: number,
  proj: number,
  cd: number,
  proc: number,
  extra: Partial<WeaponDef> & { lines: UpgradeLine[] },
): WeaponDef => ({
  id,
  name,
  source,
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
  sizeCap: extra.sizeCap ?? 99,
  usesQty: extra.usesQty ?? true,
  usesDur: extra.usesDur ?? false,
  usesSpd: extra.usesSpd ?? false,
  usesKb: extra.usesKb ?? true,
  lines: extra.lines,
  defaultUnlock: extra.defaultUnlock ?? false,
});

export const WEAPONS: WeaponDef[] = [
  W("aegis", "Riot Plate", "Aegis", "aegis", 10, 2, 1.5, 1, {
    bounce: 1, kb: 3, dur: 0, durCap: 0, usesDur: false, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "kb", pct: 0.25 }],
  }),
  W("aura", "Burn Ring", "Aura", "aura", 6, 0, 0.3, 0.7, {
    kb: 0.5, usesQty: false, usesDur: false, usesSpd: false,
    lines: [{ stat: "dmg", add: 1.4 }, { stat: "size", pct: 0.14 }],
  }),
  W("axe", "Throwing Hatchet", "Axe", "axe", 6, 2, 1.4, 0.7, {
    dur: 0.82, durCap: 8, speed: 0.5, usesDur: true, usesSpd: true, defaultUnlock: true,
    lines: [{ stat: "dmg", add: 1.5 }, { stat: "size", pct: 0.1 }, { stat: "proj", add: 1 }, { stat: "dur", pct: 0.1 }],
  }),
  W("rang", "Return Disc", "Bananarang", "rang", 9, 1, 0.8, 1, {
    pierce: 99, dur: 3, durCap: 10, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.14 }, { stat: "proj", add: 1 }, { stat: "spd", pct: 0.1 }],
  }),
  W("hole", "Gravity Charge", "Black Hole", "hole", 4.5, 1, 1, 0.7, {
    dur: 2, durCap: 7, speed: 20, kb: 6, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 1.25 }, { stat: "size", pct: 0.13 }, { stat: "proj", add: 1 }, { stat: "dur", add: 0.12 }],
  }),
  W("blood", "Hemorrhage Bolt", "Blood Magic", "blood", 9, 1, 1.5, 1, {
    pierce: 99, dur: 0.75, durCap: 0.75, usesSpd: true,
    lines: [{ stat: "dmg", add: 1.5 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }],
  }),
  W("bone", "Ricochet Round", "Bone", "bone", 11, 1, 0.4, 1, {
    crit: 0.1, bounce: 1, dur: 3, durCap: 10, speed: 0.35, kb: 1.5, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 2.5 }, { stat: "proj", add: 1 }, { stat: "bounce", add: 1 },
      { stat: "crit", add: 0.12 }, { stat: "critDmg", add: 0.25 }, { stat: "spd", add: 0.2 },
    ],
  }),
  W("bow", "Compound Bow", "Bow", "bow", 9, 1, 0.92, 1, {
    pierce: 99, dur: 0.5, durCap: 1, speed: 1.5, kb: 0.5, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 1.75 }, { stat: "proj", add: 1 }, { stat: "size", pct: 0.15 },
      { stat: "crit", add: 0.08 }, { stat: "critDmg", add: 0.18 }, { stat: "spd", pct: 0.2 },
    ],
  }),
  W("orbit", "Orbit Stones", "Chunkers", "orbit", 12, 3, 1.5, 0.8, {
    dur: 3, durCap: 99, speed: 1.5, kb: 2.5, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 3 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 },
      { stat: "kb", pct: 0.25 }, { stat: "spd", add: 0.35 },
    ],
  }),
  W("corrupt", "Cursed Blade", "Corrupted Sword", "corrupt", 12, 1, 0.8, 0.8, {
    dur: 0.5, durCap: 5, speed: 30, kb: 2, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "spd", add: 4 }],
  }),
  W("execute", "Guillotine", "Dexecutioner", "execute", 9, 1, 0.8, 1, {
    pierce: 8, dur: 0.5, durCap: 0.5, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 }, { stat: "crit", add: 0.05 }],
  }),
  W("dice", "Loaded Dice", "Dice", "dice", 0, 1, 0.5, 1, {
    crit: 0.1, dur: 2, durCap: 5, speed: 0.6, kb: 2.5, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 },
      { stat: "crit", add: 0.1 }, { stat: "critDmg", add: 0.2 }, { stat: "spd", add: 0.2 },
    ],
  }),
  W("cone", "Dragon Breath", "Dragon's Breath", "cone", 16, 0, 2, 0.7, {
    dur: 1.5, durCap: 99, kb: 0.5, usesQty: false, usesDur: true, usesSpd: false,
    lines: [{ stat: "dmg", add: 4 }, { stat: "size", pct: 0.15 }, { stat: "dur", add: 0.2 }],
  }),
  W("fireball", "Flare Staff", "Firestaff", "fireball", 10, 1, 0.5, 1, {
    dur: 2, durCap: 5, speed: 0.5, usesDur: true, usesSpd: true, defaultUnlock: true,
    lines: [{ stat: "dmg", add: 2.5 }, { stat: "size", pct: 0.16 }, { stat: "proj", add: 1 }, { stat: "spd", pct: 0.2 }],
  }),
  W("trail", "Incendiary Trail", "Flamewalker", "trail", 5, 1, 0.35, 0.8, {
    dur: 1.5, durCap: 8, kb: 0, usesDur: true, usesSpd: false, usesKb: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "dur", pct: 0.12 }],
  }),
  W("frost", "Cryo Pulse", "Frostwalker", "frost", 9, 0, 1.25, 0.9, {
    dur: 1.6, durCap: 99, kb: 0.5, usesQty: false, usesDur: true, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.1 }, { stat: "dur", add: 0.12 }],
  }),
  W("hero", "Officer Saber", "Hero Sword", "hero", 11, 1, 0.75, 0.8, {
    dur: 0.5, durCap: 5, speed: 30, kb: 2, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "kb", pct: 0.2 }],
  }),
  W("katana", "Combat Katana", "Katana", "katana", 11, 1, 0.4, 0.95, {
    dur: 0.5, durCap: 0.5, usesSpd: false,
    lines: [
      { stat: "dmg", add: 2.2 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 },
      { stat: "crit", add: 0.08 }, { stat: "critDmg", add: 0.2 },
    ],
  }),
  W("lightning", "Arc Staff", "Lightning Staff", "lightning", 7, 1, 1.1, 1, {
    bounce: 1, dur: 1, durCap: 1, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 }, { stat: "bounce", add: 1 }],
  }),
  W("mine", "Claymore Mine", "Mines", "mine", 10, 1, 1, 0.8, {
    dur: 4, durCap: 99, kb: 4, usesDur: true, usesSpd: false,
    lines: [{ stat: "dmg", add: 3 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 }, { stat: "dur", add: 0.4 }],
  }),
  W("flask", "Toxin Flask", "Poison Flask", "flask", 1, 1, 0.8, 0.9, {
    dur: 3, durCap: 5, speed: 16, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 0.5 }, { stat: "size", pct: 0.15 }, { stat: "proj", add: 1 },
      { stat: "dur", add: 1 }, { stat: "spd", add: 2 },
    ],
  }),
  W("revolver", "Service Revolver", "Revolver", "revolver", 5, 6, 1.4, 0.9, {
    crit: 0.05, bounce: 1, dur: 1, durCap: 5, speed: 2, kb: 0.4, sizeCap: 4, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 2.5 }, { stat: "proj", add: 1 }, { stat: "crit", add: 0.1 },
      { stat: "critDmg", add: 0.2 }, { stat: "bounce", add: 1 }, { stat: "spd", pct: 0.2 },
    ],
  }),
  W("scythe", "War Scythe", "Scythe", "scythe", 11, 1, 0.85, 0.8, {
    dur: 0.5, durCap: 0.5, usesSpd: false,
    lines: [{ stat: "dmg", add: 1.5 }, { stat: "size", pct: 0.12 }, { stat: "proj", add: 1 }, { stat: "kb", pct: 0.15 }],
  }),
  W("shotgun", "Trench Shotgun", "Shotgun", "shotgun", 9, 1, 1, 1, {
    crit: 0.05, dur: 0.8, durCap: 0.8, kb: 3, usesSpd: false,
    lines: [
      { stat: "dmg", add: 3 }, { stat: "proj", add: 1 }, { stat: "size", pct: 0.15 },
      { stat: "crit", add: 0.1 }, { stat: "critDmg", add: 0.2 },
    ],
  }),
  W("rocket", "Hunter Missile", "Homing Rocket", "rocket", 11, 1, 0.3, 1, {
    crit: 0.05, dur: 5, durCap: 5, kb: 2, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "proj", add: 1 }, { stat: "crit", add: 0.08 }, { stat: "spd", pct: 0.2 }],
  }),
  W("sniper", "Marksman Rifle", "Sniper Rifle", "sniper", 22, 1, 1, 1.5, {
    crit: 0.05, pierce: 12, dur: 1, durCap: 1, kb: 4, usesSpd: false,
    lines: [{ stat: "dmg", add: 4 }, { stat: "proj", add: 1 }, { stat: "size", pct: 0.13 }],
  }),
  W("beam", "Link Beam", "Space Noodle", "beam", 10, 0, 1, 0.75, {
    dur: 4, durCap: 99, kb: 0.5, usesQty: false, usesDur: true, usesSpd: false,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.2 }, { stat: "dur", add: 0.2 }],
  }),
  W("sword", "Combat Knife", "Sword", "sword", 11, 1, 0.75, 0.8, {
    dur: 0.5, durCap: 0.5, kb: 2, usesSpd: false, defaultUnlock: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "size", pct: 0.2 }, { stat: "proj", add: 1 }, { stat: "kb", pct: 0.25 }],
  }),
  W("tornado", "Gale Charge", "Tornado", "tornado", 8, 1, 0.8, 1, {
    pierce: 99, dur: 1.2, durCap: 5, speed: 20, kb: 3, usesDur: true, usesSpd: true,
    lines: [
      { stat: "dmg", add: 2 }, { stat: "size", pct: 0.14 }, { stat: "proj", add: 1 },
      { stat: "kb", pct: 0.2 }, { stat: "spd", pct: 0.2 },
    ],
  }),
  W("dagger", "Homing Dart", "Wireless Dagger", "dagger", 9, 1, 0.5, 0.9, {
    bounce: 1, dur: 2.5, durCap: 8, speed: 0.75, kb: 0.4, sizeCap: 3.5, usesDur: true, usesSpd: true,
    lines: [{ stat: "dmg", add: 2 }, { stat: "proj", add: 1 }, { stat: "bounce", add: 1 }, { stat: "spd", pct: 0.15 }],
  }),
];

export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
