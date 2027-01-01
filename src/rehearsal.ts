import type { MapId } from "./data/maps";
import { defaultSave } from "./save";
import { spawnEnemy, startRun, terrainY } from "./sim/game";
import type { GameState, Interact, Strike, Zone } from "./sim/types";

/** One of each body the crowds are made of. A map without that body draws a walker instead. */
const CROWD = ["shambler", "crawler", "tank", "spitter", "ghost", "mummy", "scorpion", "bonewalker", "frog"];
/** One weapon for each look a shot can have: thrown, slung as a blade, or fired as a slug. */
const SHOTS = ["axe", "rang", "bow", "rocket", "dice", "flask", "dagger", "hero", "revolver"];
const STRIKES: Strike["shape"][] = ["swing", "spin", "blast", "trace", "arc", "wave"];
const ZONES: Zone["kind"][] = ["fire", "poison", "mine", "hole", "orbit", "hazard", "tornado", "lift", "lamp", "cone", "beam", "blast"];

/**
 * A throwaway run with one of everything in front of the camera. Drawing it once builds a map's shaders, so the first
 * shot, the first boss and the first step into the crypt do not stall. Fog has a second scene for its crypt.
 */
export function rehearsal(map: MapId, charId: string, seed = 1): GameState[] {
  const open = scene(map, charId, false, seed);
  return map === "fog" ? [open, scene(map, charId, true, seed)] : [open];
}

function scene(map: MapId, charId: string, inVault: boolean, seed: number): GameState {
  const g = startRun({ map, tier: map === "fog" ? 3 : 1, charId, save: defaultSave(), clock: 1, seed });
  g.inVault = inVault;
  if (inVault) g.px = g.pz = 0;
  const floor = (x: number, z: number) => inVault ? 0 : terrainY(g, x, z);
  g.py = floor(g.px, g.pz);

  const cast: [kind: string, as: { boss?: boolean; miniboss?: boolean; elite?: boolean; ally?: boolean }][] = [
    ...CROWD.map((kind): [string, object] => [kind, {}]),
    ["shambler", { elite: true }], ["ghost", { ally: true }],
    ["stageboss", { boss: true }], ["final", { boss: true }], ["coffin", { boss: true }], ["golem", { miniboss: true }],
  ];
  g.enemies = [];
  for (const [kind, as] of cast) spawnEnemy(g, kind, 100, 0, 1, as);
  g.enemies.forEach((e, i) => { e.x = g.px + (i % 5 - 2) * 2.2; e.z = g.pz + 4 + Math.floor(i / 5) * 2.4; });
  // Anyone between the camera and the operator is drawn see-through.
  for (const kind of CROWD) {
    spawnEnemy(g, kind, 100, 0, 1);
    Object.assign(g.enemies.at(-1)!, { x: g.px, z: g.pz - 3 });
  }
  for (const e of g.enemies) {
    e.y = floor(e.x, e.z);
    e.born = -9;
  }

  const placed = new Map<string, Interact>();
  for (const it of g.interact) if (!placed.has(it.kind)) placed.set(it.kind, it);
  for (const kind of ["portal", "cryptkey", "bossportal"] as const) {
    if (!placed.has(kind)) placed.set(kind, { kind, x: 0, z: 0, used: false, discovered: true } as Interact);
  }
  g.interact = [...placed.values()];
  g.interact.forEach((it, i) => { it.x = g.px + (i % 7 - 3) * 2.6; it.z = g.pz + 5 + Math.floor(i / 7) * 2.6; });
  for (const it of g.interact) if (it.kind === "charge") it.charge = .5;

  g.zones = ZONES.map((kind, i) => ({ kind, link: kind === "beam" ? i : undefined, x: g.px + (i % 6 - 2.5) * 2, z: g.pz + 3 + Math.floor(i / 6) * 3, r: 1, life: .2, dmg: 0, weapon: "", proc: 0, arm: .5, warning: 1 }));
  g.pickups = (["xp", "gold", "power", "borgar"] as const).map((kind, i) => ({ kind, x: g.px + i - 1.5, z: g.pz + 2, value: 1 }));
  g.bolts = [{ x: g.px + 1, z: g.pz + 3, vx: 1, vz: 0, dmg: 0, life: 1 }];
  g.shots = SHOTS.map((weapon, i) => ({ x: g.px + (i % 5 - 2) * 1.4, y: g.py + 1, z: g.pz + 3 + Math.floor(i / 5) * 2, vx: 0, vy: 0, vz: 9, life: 1, dmg: 0, r: .3, pierce: 0, bounce: 0, kb: 0, weapon, proc: 0, homing: false, returning: false, explode: 0, hit: [] }));
  g.weapons.push({ ...g.weapons[0], id: "aura" });
  g.aegisLeft = 2;
  g.realT = 1;
  g.strikes = STRIKES.map((shape) => ({ shape, weapon: "", at: g.realT - .08, turn: 0, x: g.px, y: g.py + 1, z: g.pz, yaw: 0, reach: 3, to: { x: g.px + 1, y: g.py + 1, z: g.pz + 4 } }));
  g.fallen = [...CROWD, "stageboss"].map((kind, i) => ({ id: i, kind, x: g.px + (i % 5 - 2) * 2, y: g.py, z: g.pz + 6, elite: false, boss: kind === "stageboss", miniboss: false, by: "" }));
  g.impacts = [{ id: 0, weapon: "", x: g.px, y: g.py, z: g.pz + 4, damage: 1, crit: false, lethal: true }];
  g.primaryFire = { at: g.realT, yaw: 0 };
  g.pulse = { x: g.px, z: g.pz, at: g.realT };
  g.impact = { x: g.px, z: g.pz, at: g.realT, radius: 4, rebounded: false };
  return g;
}
