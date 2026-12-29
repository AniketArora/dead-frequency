import type { GameState } from "./sim/types";

export type Cue =
  | "jump" | "land" | "slam" | "slide" | "fire" | "hit"
  | "hurt" | "shield" | "shieldBreak"
  | "xp" | "gold" | "power" | "key" | "charging" | "level"
  | "boss" | "miniboss" | "bossPhase" | "bossDown" | "swarm" | "travel"
  | "won" | "lost" | "breach";

const POWERS = ["time", "haste", "rage", "shield", "stonks", "surge"] as const;

/** What the ears remember of a run between two frames. */
export function listen(g: GameState) {
  const alive = (big: "boss" | "miniboss") => g.enemies.reduce((n, e) => n + Number(e[big] && e.hp > 0 && !e.ally), 0);
  return {
    tunnels: g.map==="yard" ? g.interact.filter(it=>it.kind==="device" && it.system==="tunnel").length : 0,
    hp: g.hp, shield: g.shield, xp: g.xpGained, gold: g.gold, shots: g.projectilesFired, now: g.realT,
    vy: g.vy, grounded: g.grounded, sliding: g.sliding, slamAt: g.impact?.at,
    powers: POWERS.map((id) => g.powerT[id] ?? 0),
    charge: g.interact.reduce((most, it) => (it.kind === "charge" && !it.used ? Math.max(most, it.charge) : most), 0),
    bosses: alive("boss"), minibosses: alive("miniboss"), bossPhase: g.bossPhase,
    phase: g.phase, place: `${g.stage}${g.inVault}${g.phase === "bossmap"}`, key: g.cryptKey,
    hits: g.impacts.length, panel: g.overlay.kind,
  };
}

export type Heard = ReturnType<typeof listen>;

/** Everything worth hearing that happened between two frames. */
export function cues(was: Heard, now: Heard): Cue[] {
  const moved = was.place !== now.place;
  const heard: [boolean, Cue][] = [
    [!moved && now.tunnels>was.tunnels, "breach"],
    [now.vy > was.vy + 3 && now.vy > 4 && !now.grounded, "jump"],
    [now.slamAt !== was.slamAt, "slam"],
    [now.grounded && !was.grounded && now.slamAt === was.slamAt, "land"],
    [now.sliding && !was.sliding, "slide"],
    [now.shots > was.shots, "fire"],
    [now.hits > 0, "hit"],
    [now.hp < was.hp - 0.01, "hurt"],
    [now.shield < was.shield - 0.01 && now.shield > 0, "shield"],
    [was.shield > 0 && now.shield <= 0, "shieldBreak"],
    [now.xp > was.xp, "xp"],
    [now.gold >= was.gold + 1, "gold"],
    [now.powers.some((left, i) => left > was.powers[i]), "power"],
    [now.key && !was.key, "key"],
    [now.charge > was.charge && !moved, "charging"],
    [now.panel !== was.panel && (now.panel === "level" || now.panel === "stats"), "level"],
    [now.bosses > was.bosses, "boss"],
    [now.minibosses > was.minibosses, "miniboss"],
    [now.bossPhase > was.bossPhase, "bossPhase"],
    // A portal clears the field too, and that is no victory.
    [now.bosses < was.bosses && !moved, "bossDown"],
    [now.phase === "swarm" && was.phase !== "swarm", "swarm"],
    [moved, "travel"],
    [now.panel !== was.panel && now.panel === "won", "won"],
    [now.panel !== was.panel && now.panel === "dead", "lost"],
  ];
  return heard.filter(([happened]) => happened).map(([, cue]) => cue);
}
