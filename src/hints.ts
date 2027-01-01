import { chamberPrice, wings } from "./sim/air-access";
import { activeEvent, boxPrice, eventInfo, perks } from "./sim/dead-air";
import { labelFor, movementLabel } from "./bindings";
import { remainingFuses } from "./sim/expedition";
import { yardPlan } from "./sim/yard";
import { MAP_BY_ID, stageBossOf } from "./data/maps";
import { bossName } from "./names";
import type { SaveData } from "./save";
import { canEquipBeam, aboveGroundLoot, hasChestReward, nextChestPrice, useTarget } from "./sim/game";
import type { GameState, Interact } from "./sim/types";

/** The crypt key is a small prop in a 140 m cemetery. Its signal shows once the player is this close. */
export const KEY_SIGNAL = 45;

const away = (g: GameState, it: { x: number; z: number }) => Math.hypot(it.x - g.px, it.z - g.pz);
const metres = (g: GameState, it: { x: number; z: number }) => Math.round(away(g, it)) + " m";

export function countdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Seconds until the stage timer runs out and the swarm starts. */
export function swarmIn(g: GameState): number {
  const timers = MAP_BY_ID[g.map].timers;
  return Math.max(0, timers[Math.min(g.stage, timers.length) - 1] - g.stageT);
}

/** What pressing Use would do here, in a few words. */
export function describeUse(g: GameState, it: Interact): string {
  switch (it.kind) {
    case "control": {
      if (it.action === "breaker") return "Restore power · Perks and lab";
      if (it.action === "chamber") return "Containment · "+chamberPrice+" CR · Defeat five elites for an experimental spin";
      const door = wings[it.action];
      if (it.action === "lab" && !g.air?.access?.powered) return "Lab locked · Restore power at the blue diamond";
      return door.name+" · "+(g.gold < door.cost ? "Need " : "")+door.cost+" CR · "+door.reward;
    }
    case "station": {
      if (it.service === "amp") return "Weapon Amplifier";
      if (it.service === "box") return (g.air?.experimentalSpins ? "Experimental spin · " : "Mystery Box · ") + (g.gold < boxPrice(g) ? "Need " : "") + boxPrice(g) + " credits";
      const p = perks[it.service];
      if (g.air?.access && !g.air.access.powered) return p.name + " · Restore power at the blue diamond";
      return p.name + (g.air?.perks.includes(it.service) ? " · Equipped" : " · " + p.price + " credits");
    }
    case "device": {
      if (g.air && it.system==="lift") return g.air.rest ? "Enter lab · Round timer pauses" : "Lab lift · Available between rounds";
      const left = remainingFuses(g).length;
      switch(it.system) {
        case "fuel": return "Detonate fuel · 6 m blast";
        case "coil": return "Discharge coil · Stun nearby enemies";
        case "line": return "Ride zip line · Jump to release";
        case "launch": return "Launch forward · Slide to air dash";
        case "cache": return "Unlock Link Beam permanently · 20 gold";
        case "fuse": return left===1 ? "Restore lab power · Wakes a guard" : "Connect lab power · 1 of 2";
        case "breach": return "Breach service hatch · Free supply chest";
        case "tunnel":
        case "lift": return left ? "Lab locked · Find both breakers" : g.stageBossUp || g.swarmWait>0 ? "Lift offline during lockdown" : "Descend to the lab";
      }
    }
    case "chest": return it.free ? "OPEN FREE CHEST" : `OPEN CHEST · ${Math.round(nextChestPrice(g))} GOLD`;
    case "vendor": return "Black market · One sale only";
    case "moai": return it.mode === 3 ? "Gold Moai · Pick a Legendary item" : "Moai · Pick an item";
    case "greed": return `Greed shrine · +${Math.round(nextChestPrice(g) * 0.1)} gold, +5% difficulty`;
    case "magnet": return "Magnet shrine · Pulls in all XP and gold";
    case "curse": return "Boss curse · One more boss, more HP";
    case "challenge": return "Challenge shrine · Beat the pack for a free chest";
    case "balance": return "Balance shrine · Double one stat, halve another";
    case "grave": return "Grave · +10% XP gain, +5% difficulty";
    case "coffin": return "Sealed coffin · Wakes a boss";
    case "dgrave": return "Sand grave · Wakes a boss";
    case "secret": return it.id === "steve" ? "Dead signal · Wakes Dead Air"
      : `Odd signal · Wakes ${it.id === "dgrave" ? "a " : ""}${bossName(it.id === "statue" ? "undead" : it.id, g.map, g.stage)}`;
    case "micro": return it.uses > 0 ? `Microwave · Swap a ${it.rarity} item for ${Math.round(nextChestPrice(g))} gold` : "Burnt-out microwave · Clear it";
    case "crypt": return "Enter the crypt";
    case "cryptexit": return it.destination ? "Surface · "+it.destination.name : g.map==="yard" ? "Return to entry" : "Leave the crypt";
    case "boom": return `Boombox · ${g.boomOn} of 3 playing`;
    case "present": return "Open the present";
    case "bossportal": return `Boss arch · Wakes the ${stageBossOf(g.map, g.stage).name}`;
    default: return "Use";
  }
}

/** The controls and the first relay, before anything else has a claim on the line. */
function openingTip(g: GameState, touch: boolean): string {
  const tips: { until: number; text: string; known?: boolean }[] = [
    { until: 6, text: `${touch ? "Drag the left side to move" : movementLabel() + " to move"} · Weapons fire automatically` },
    { until: 10, text: "Brace · +2.5% damage per use", known: g.charId !== "flex" },
    { until: 14, text: "Hold a cyan ring to power a relay", known: g.chargesDone > 0 },
    { until: 20, text: "Jump on slam impact for a boost" },
  ];
  return tips.find((tip) => g.realT < tip.until && !tip.known)?.text ?? "";
}

/** Where to go next. Empty while a boss bar already says it. */
export function objective(g: GameState): string {
  const find = (kind: Interact["kind"]) => g.interact.find((it) => it.kind === kind);
  const portal = find("portal");
  if (portal) return `${g.phase === "bossmap" ? "Extraction" : "Portal"} · ${metres(g, portal)}`;
  if (g.phase === "bossmap") return "";
  if (g.inVault && g.map==="yard") return g.interact.some(it=>it.kind==="cryptexit" && it.destination) ? "Blue doors · Choose a surface exit" : "Research lab · Exit at the blue door";
  if (g.inVault) {
    const left = g.interact.filter((it) => (it.kind === "chest" || it.kind === "pot") && it.vault).length;
    const wait = `Portal opens in ${countdown(swarmIn(g))}`;
    return left ? `Loot the crypt · ${wait}` : `Crypt cleared · ${wait}`;
  }
  if (g.map === "fog") {
    const key = find("cryptkey");
    if (!g.cryptKey && key) return away(g, key) < KEY_SIGNAL ? `Crypt key · ${metres(g, key)}` : "Find the crypt key";
    const crypt = find("crypt");
    if (!crypt) return "";
    if (!g.vaultOpened) return `Find the crypt · ${metres(g, crypt)}`;
    return g.phase === "swarm" ? `Return to the crypt · ${metres(g, crypt)}` : `Survive · Crypt portal in ${countdown(swarmIn(g))}`;
  }
  if(g.map==="yard" && g.phase==="stage" && !g.vaultOpened && !g.stageBossUp) {
    const next=remainingFuses(g).sort((a,b)=>away(g,a)-away(g,b))[0] ?? g.interact.filter(it=>it.kind==="device" && (it.system==="lift" || it.system==="tunnel")).sort((a,b)=>away(g,a)-away(g,b))[0];
    if(next && next.kind==="device" && (next.system!=="fuse" || away(g,next)<30 || remainingFuses(g).length===1))
      return (next.system!=="fuse" ? "Lab powered" : next.x<0 ? (yardPlan() ? "West breaker" : "Compound breaker") : "East breaker")+" · "+metres(g,next);
  }
  const arch = find("bossportal");
  if (arch?.kind === "bossportal" && !arch.used) return arch.discovered ? `Boss arch · ${metres(g, arch)}` : "Find the boss arch";
  return "";
}

/** The single line above the controls. Danger first, then the thing underfoot, then lessons, then the objective. */
export function fieldHint(g: GameState, save: SaveData, touch: boolean): string {
  if (g.zones.some((z) => z.kind === "hazard" && (z.arm ?? 0) > 0 && away(g, z) < z.r)) return "Move out of the warning ring";

  if (g.riding) return "Jump to release the zip line";
  if (aboveGroundLoot(g)) return g.grounded ? (g.air ? "" : objective(g)) : g.airDash ? "Slam to dive" : "Slide in midair to dash";
  const relay = g.interact.find((it) => it.kind === "charge" && !it.used && away(g, it) < 4);
  if (relay?.kind === "charge") return `HOLD RELAY · ${Math.round(relay.charge * 100)}%`;
  const target = useTarget(g);
  if (target?.kind === "chest") {
    if (!hasChestReward(g, save)) return "NO ELIGIBLE ITEMS";
    if (!target.free && g.gold < nextChestPrice(g) && (g.items.key ?? 0) <= (target.keyRoll ?? 0)) {
      return `NEED ${Math.round(nextChestPrice(g))} GOLD`;
    }
  }
  if (target?.kind==="device" && target.system==="cache") {
    const reward=canEquipBeam(g,save) ? "Equip Link Beam + case" : save.unlocks.includes("wep:beam") ? "Bonus case" : "Unlock Link Beam + case";
    return reward + (g.gold<20 ? " · Need "+Math.ceil(20-g.gold)+" more gold" : " · 20 gold");
  }
  if (target) return (touch ? "" : labelFor("use") + " · ") + describeUse(g, target);
  const oven = g.interact.find((it) => it.kind === "micro" && away(g, it) < 3);
  if (oven) return `Microwave · NEED ${Math.round(nextChestPrice(g))} GOLD`;

  if (g.powerT.rebound) return "Boost · Momentum up";
  const crowd = g.enemies.filter((e) => e.hp > 0 && !e.ally && away(g, e) < 6).length;
  if (g.realT >= 6 && g.realT < 90 && g.signal >= 100 && crowd >= 5) return touch ? "Surrounded · Tap Pulse" : "Surrounded · " + labelFor("pulse") + " to pulse";
  if (g.air) {
    const access = g.air.access;
    if (g.inVault) return access?.chamber==="active" ? "Containment sealed · Eliminate the squad"
      : access?.chamber==="clear" ? "Containment clear · Experimental spin earned" : "Violet · Amplifier   /   Red · Containment";
    if (g.air.rest) {
      const next = eventInfo(g.air.round+1);
      const action = (touch ? "Tap Next" : labelFor("use")) + " · Start round " + (g.air.round+1);
      return next ? next.name + " · " + action : g.air.experimentalSpins ? "Experimental spin ready · " + action : action;
    }
    const event = activeEvent(g);
    if (event) return eventInfo(g.air.round)!.rule;
    if (access && !access.powered && (g.gold>=wings.generator.cost || access.open.includes("generator"))) {
      return access.open.includes("generator") ? "Blue diamond · Switch on the generator" : "Blue diamond · Open generator room · 1,250 CR";
    }
    const box = g.interact.find(it => it.kind === "station" && it.service === "box");
    return box && (g.air.spins === 0 || g.powerT.surge || g.air.experimentalSpins) ? "Gold diamond · Mystery Box · " + metres(g,box) : "";
  }
  return (g.inVault || g.phase === "bossmap" ? "" : openingTip(g, touch)) || objective(g);
}
