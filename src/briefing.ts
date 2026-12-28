import { statValue } from "./cards";
import type { CharacterDef, CharVerb } from "./data/characters";
import { round2, type StatId } from "./math";
import { statName } from "./sim/game";

/** What an operator does that nobody else can. */
const KNACKS: Partial<Record<CharVerb, string>> = {
  gamba: "Every level also raises a random stat.",
  flex: "Brace for 2.5% more damage, for good. Higher levels brace more often.",
  float: "Hold Jump to float. Damage in the air grows with every level.",
  climb: "Runs up walls.",
  charge: "Running builds a charge. Slam lets it go.",
  mark: "Rifle hits mark their target, and the marks go off together.",
  plague: "A poisoned kill spreads its poison to everything close by.",
  dodgeExecute: "A dodged hit executes the nearest foe.",
  hoarder: "Free chests turn up during the run, each later than the last.",
  goldScale: "Damage grows with every 1,000 gold in hand.",
  speedScale: "Damage grows with move speed.",
  frozenScale: "Every frozen foe adds 1.5% damage.",
  bulwark: "Taking hits and holding relays fill the pulse. His pulse strikes ahead of him.",
  lowHp: "Below half HP, damage grows with every level.",
};

function change(stat: StatId, { flat, pct }: { flat?: number; pct?: number }): string {
  const by = pct ?? flat ?? 0;
  const size = pct ? round2(Math.abs(pct) * 100) + "%" : statValue(stat, Math.abs(by));
  return `${by < 0 ? "−" : "+"}${size} ${statName(stat)}`;
}

/** An operator in three short lines: what he starts with, what each level adds, and his knack. */
export function dossier(c: CharacterDef): string[] {
  const { stat } = c.passive;
  return [
    (Object.keys(c.deltas) as StatId[]).map((id) => change(id, c.deltas[id]!)).join(" · "),
    stat ? `Each level: ${change(stat, c.passive)}` : "",
    KNACKS[c.verb] ?? "",
  ].filter(Boolean);
}

/** One practical opening move for each starting weapon. */
export const weaponBrief: Record<string,string> = {
  fireball: "Flares explode on impact. Lead enemies into a tight group so one shot catches the pack.",
  carbine: "Fires three rounds in a tight spread. Hold a lane and use your forward pulse when enemies close in.",
  dice: "Each shot rolls for damage. Rolling a six also raises your critical chance for the rest of the run.",
  revolver: "Fans six rounds across a group. Close the gap to land more shots on one target.",
  bow: "Arrows pierce enemies. Line up a column of walkers and shoot through the front rank.",
  corrupt: "Cuts ahead and behind you, then sends a blade forward. The lower your health, the harder it hits.",
  katana: "Sweeps all around you. Slip through gaps and cut down enemies on both sides.",
  blood: "Bolts pierce the pack. Each kill with a bolt has a 5% chance to raise your maximum health by one.",
  axe: "Throws two slow hatchets. Draw pursuers into a narrow lane to catch them with both.",
  aura: "Burns nearby enemies in repeated pulses. Circle the edge of a crowd to keep it in range.",
  bone: "Rounds bounce to another enemy after impact. Keep moving to boost the damage of each hit.",
  hole: "Pulls enemies into a moving gravity well. Use the opening to cross a crowded lane.",
  frost: "Freezes nearby enemies in a circle. Move past the frozen front line before it thaws.",
  flask: "Leaves a pool of poison on impact. Lead the horde back across it to spread the infection.",
  aegis: "Starts with two recharging blocks. Each block sends out a shockwave that scales with Thorns.",
  execute: "Strikes enemies in front of you with a chance to execute. Keep the pack on one side.",
  tornado: "Launches a moving vortex that damages enemies inside it. Draw a crowd along its path.",
  sniper: "Pierces multiple enemies in a straight line. Find a long sightline to mark the whole column.",
  rang: "Cuts through enemies and flies back. Move sideways to sweep the disc through a second group.",
  scythe: "Sweeps a full circle. Killing an elite with the saw doubles the reach of your next sweep.",
  dagger: "Darts track enemies and bounce to a second target. Sprint between shots to charge your slam.",
};

export const playstyle: Record<string,string> = {
  scout: "A scavenger with a long pickup reach. Collect supplies without breaking your stride.",
  warden: "A heavily armored defender. Stand your ground on relays to charge a forward stun.",
  gambler: "An unpredictable scavenger. Adapt your build to the bonus stat you roll each level.",
  sparks: "A fast gunslinger with little health behind his shield. Break contact when it falls.",
  broker: "A mobile archer who hits harder with gold in reserve. Weigh each purchase against lost damage.",
  hex: "A front-line fighter who trades safety for power. Pressure rises with every level.",
  shade: "A nimble duelist. Build evasion to turn incoming attacks into instant kills.",
  leech: "A survivor who heals by dealing damage. Keep firing through the crowd to recover.",
  brute: "A slow, heavy hitter. Plan an exit before the horde surrounds you.",
  flex: "A close-range bruiser. Brace whenever you can to build damage for the rest of the run.",
  sprint: "A speed specialist. Movement upgrades give you more firepower as well as an escape route.",
  void: "A fast learner. Gather distant XP while the gravity well holds the pack together.",
  frost: "A crowd-control specialist. Freeze as many enemies as possible to boost your damage.",
  plague: "A poison specialist. Finish infected enemies near fresh targets to start a chain reaction.",
  aegis: "A counterattacker who gets stronger at low health. Use your blocks to survive close calls.",
  bandit: "A quick melee fighter. Attack speed gives you more chances to land an execution.",
  glider: "An airborne fighter. Chain jumps and float above the horde to deal extra damage.",
  marksman: "A precision shooter. Line up targets and build critical damage for powerful volleys.",
  climber: "A vertical scout. Use walls to escape when the streets fill up.",
  reaper: "A mobile scavenger. Watch for free chests and use dodges to reach them.",
  arc: "A fragile sprinter. Build charge on long runs and slam into the pack to release it.",
};
