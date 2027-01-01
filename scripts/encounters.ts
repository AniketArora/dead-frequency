// Can the game be won? The pilot plays whole runs through the real rules and this counts how they end.
//   bun run encounters                          eight Tier 1 runs on every map, each from an empty save
//   MAP=yard TIER=2 RUNS=24 bun run encounters  one map and tier
//   CAREER=24 bun run encounters                four players from an empty save, buying upgrades between 24 runs each
import { fork } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { MAPS, stagesIn, type MapId } from "../src/data/maps";
import { mulberry32 } from "../src/math";
import { defaultSave, hasUnlock, purchaseSlot, slotUpgrade, tomeSlots, weaponSlots, type SaveData } from "../src/save";
import type { GameState } from "../src/sim/types";
import { fly, type Flight, type Habits } from "./pilot";

type Job = { flight: Flight & { seed: number }; career?: number };
type Report = { job: Job; won: boolean; seconds: number; text: string };

const { MAP, TIER, RUNS = "8", CAREER = "0" } = process.env;
const ending = (g: GameState) => (g.overlay.kind === "won" ? "won" : g.over ? `lost to ${g.hurtBy}` : "ran out of time");
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function single({ flight }: Job): Omit<Report, "job"> {
  Math.random = mulberry32(flight.seed * 7717);
  const beats: string[] = [];
  let was = "stage 1";
  const g = fly(defaultSave(), flight, {}, (now) => {
    const place = now.phase === "stage" ? `stage ${now.stage}` : now.phase;
    if (place !== was) beats.push(`${(was = place)} ${clock(now.realT)} L${now.level}`);
  });
  const kit = [...g.weapons, ...g.tomes].map((row) => `${row.id} ${row.level}`).join(", ");
  return { won: g.overlay.kind === "won", seconds: g.realT, text: `${ending(g)} at ${clock(g.realT)}, level ${g.level}, ${g.kills} kills. ${beats.join(" > ")}. ${kit}` };
}

/** What a player would do next: clear what is open, then whatever opens the next map. */
function next(save: SaveData): { flight: Omit<Flight, "seed">; habits: Partial<Habits>; why: string } {
  const has = (id: string) => hasUnlock(save, `char:${id}`), done = (id: string) => save.quests.includes(id);
  const plan = (map: MapId, tier: 1 | 2 | 3, charId: string, why: string, habits = {}) => ({ flight: { map, tier, charId }, habits, why });
  const usual = has("sparks") ? "sparks" : "scout";
  if (!done("q-sparks")) return plan("yard", 1, "scout", "clear Yard 1");
  if (!hasUnlock(save, "map:dune")) return plan("yard", 2, usual, "open Dust");
  if (!done("q-shade")) return plan("dune", 1, usual, "clear Dust 1");
  if (!hasUnlock(save, "map:fog")) {
    return has("sprint") ? plan("dune", 2, "sprint", "open Fog", { errand: { id: "statue", level: 26 } }) : plan("yard", 2, "scout", "earn Ash");
  }
  if (!done("q-scythe")) return plan("fog", 3, "sprint", "clear Fog");
  return plan("yard", 3, "scout", "clear Yard 3");
}

function career({ career: runs = 0, flight }: Job): Omit<Report, "job"> {
  Math.random = mulberry32(flight.seed * 104729);
  const save = defaultSave(), firsts = new Map<string, number>(), lines: string[] = [];
  let seconds = 0;
  for (let n = 1; n <= runs; n++) {
    const { flight: to, habits, why } = next(save);
    const g = fly(save, { ...to, seed: flight.seed * 1000 + n }, habits);
    seconds += g.realT;
    for (const track of ["wslots", "tslots"] as const) while (purchaseSlot(save, track, slotUpgrade(save, track).owned + 1)) { /* buy what it can */ }
    lines.push(`  ${String(n).padStart(2)} ${why.padEnd(13)} ${ending(g)}, stage ${g.stage}/${stagesIn(g.map, g.tier)}, level ${g.level}. Now ${save.quests.length} quests, ${weaponSlots(save)}+${tomeSlots(save)} slots`);
    const marks: [string, boolean][] = [
      ["Yard 1 cleared", save.quests.includes("q-sparks")], ["Dust open", hasUnlock(save, "map:dune")], ["Dust 1 cleared", save.quests.includes("q-shade")],
      ["Fog open", hasUnlock(save, "map:fog")], ["Fog cleared", save.quests.includes("q-scythe")], ["Yard 3 cleared", save.quests.includes("q-hex")],
      ["3 weapons", weaponSlots(save) > 2], ["4 weapons", weaponSlots(save) > 3], ["3 tomes", tomeSlots(save) > 2], ["4 tomes", tomeSlots(save) > 3],
    ];
    for (const [mark, reached] of marks) if (reached && !firsts.has(mark)) firsts.set(mark, n);
  }
  const reached = [...firsts].map(([mark, n]) => `${mark} on run ${n}`).join(", ");
  return { won: hasUnlock(save, "map:fog"), seconds, text: `${clock(seconds)} of play. ${reached}\n${lines.join("\n")}` };
}

if (process.send) {
  process.on("message", (job: Job) => process.send!({ job, ...(job.career ? career(job) : single(job)) } satisfies Report));
} else {
  const maps = MAPS.filter((m) => !MAP || m.id === MAP), jobs: Job[] = [];
  if (Number(CAREER)) for (let seed = 1; seed <= 4; seed++) jobs.push({ career: Number(CAREER), flight: { map: "yard", tier: 1, charId: "scout", seed } });
  else for (const { id } of maps) for (let seed = 1; seed <= Number(RUNS); seed++) {
    jobs.push({ flight: { map: id, tier: id === "fog" ? 3 : Number(TIER ?? 1) as 1 | 2 | 3, charId: "scout", seed } });
  }
  const queue = [...jobs], reports: Report[] = [];
  await Promise.all(Array.from({ length: Math.min(queue.length, availableParallelism()) }, () => new Promise<void>((done, fail) => {
    const worker = fork(fileURLToPath(import.meta.url), { execArgv: ["--import", "tsx"] });
    const feed = () => { const job = queue.shift(); if (job) worker.send(job); else { worker.kill(); done(); } };
    worker.on("message", (report: Report) => { reports.push(report); feed(); });
    worker.on("exit", (code) => { if (code) fail(new Error(`A worker stopped with code ${code}.`)); });
    feed();
  })));
  const middle = (rows: number[]) => rows.sort((a, b) => a - b)[rows.length >> 1];
  if (Number(CAREER)) for (const r of reports.sort((a, b) => a.job.flight.seed - b.job.flight.seed)) console.log(`\nPlayer ${r.job.flight.seed}: ${r.text}`);
  else for (const { id, name } of maps) {
    const rows = reports.filter((r) => r.job.flight.map === id).sort((a, b) => a.job.flight.seed - b.job.flight.seed);
    console.log(`\n${name}, Tier ${rows[0].job.flight.tier}: ${rows.filter((r) => r.won).length} of ${rows.length} won, ${clock(middle(rows.map((r) => r.seconds)))} long`);
    for (const r of rows) console.log(`  #${r.job.flight.seed} ${r.text}`);
  }
}
