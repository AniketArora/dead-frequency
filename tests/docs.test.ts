import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CHALLENGES } from "../src/data/challenges.ts";
import { MAPS } from "../src/data/maps.ts";
import { TOMES } from "../src/data/tomes.ts";
import { FINAL_RING, OPENING, PULSE_RADIUS, SHIELD_DELAY, SHIELD_REFILL, SLIDE_FADE, SPIT_WINDUP, STORM_SECONDS, STRIKE_WINDUP } from "../src/sim/game.ts";
import { fieldGuide } from "../src/title.ts";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const readme = read("README.md"), sim = read("src/sim/game.ts"), main = read("src/main.ts");
/** The table row that starts with this rule. */
const row = (rule: string) => {
  const line = readme.split("\n").find((text) => text.startsWith(`| ${rule}`));
  assert.ok(line, `the README has no row for "${rule}"`);
  return line;
};
/** A number the code keeps to itself. */
const inside = (source: string, pattern: RegExp) => {
  const found = source.match(pattern);
  assert.ok(found, `${pattern} is gone from the code, so this check needs a new home`);
  return found.slice(1).map(Number);
};

test("the README states the timings the game uses", () => {
  assert.match(row("Shield return"), new RegExp(`after ${SHIELD_DELAY} s`));
  assert.match(row("Shield refill rate"), new RegExp(`${SHIELD_REFILL * 100}%.*\\| Yes`), "the refill rate must stay labelled as a default");
  assert.match(row("Contact blow"), new RegExp(`${STRIKE_WINDUP} s`));
  assert.match(row("Pulse burst"), new RegExp(`Radius ${PULSE_RADIUS} m`));
  assert.match(row("First stage opening"), new RegExp(`first ${OPENING} s`));
  assert.match(row("Final arena"), new RegExp(`^\\| Final arena \\| ${FINAL_RING} m`));
  assert.ok(readme.includes(`fades in ${SLIDE_FADE} seconds`));

  const [strike, boss] = inside(sim, /STRIKE_GAP = ([\d.]+), BOSS_STRIKE_GAP = ([\d.]+)/);
  assert.match(row("Next blow"), new RegExp(`${strike} s later, or ${boss} s`));
  const [gap] = inside(sim, /SPIT_GAP = ([\d.]+)/);
  assert.match(row("Cactus Spit"), new RegExp(`${SPIT_WINDUP} s.*every ${gap} s`));
  const [fuse, radius] = inside(sim, /BURST_FUSE = ([\d.]+), BURST_RADIUS = ([\d.]+)/);
  assert.match(row("Bloater"), new RegExp(`${fuse} s after death over ${radius} m`));
  const [first, later] = inside(sim, /arm = Math\.max\(arm, g\.tier === 1 \? ([\d.]+) : ([\d.]+)\)/);
  assert.match(row("Warning before"), new RegExp(`${first} s on Tier 1 and ${later} s`));
  const [bossSafe, safe] = inside(sim, /g\.hurtUntil = g\.realT \+ \(boss \? ([\d.]+) : ([\d.]+)\)/);
  assert.match(row("Safe time"), new RegExp(`${safe} s, or ${bossSafe} s`));
  const [heal] = inside(sim, /heal\(g,S\(g,"maxHp"\)\*([\d.]+)\);\s+spawnEnemy\(\s+g,\s+"final"/);
  assert.match(row("Between final boss"), new RegExp(`${heal * 100}% of Max HP`));
  const [every] = inside(sim, /STORM_EVERY = (\d+)/);
  assert.match(row("Sandstorm"), new RegExp(`first ${STORM_SECONDS} s of every ${every}`));
  const [room] = inside(sim, /const minP = e\.r \+ ([\d.]+)/);
  assert.match(row("Personal space"), new RegExp(`${room} m`));

  const [caught] = inside(main, /Math\.min\(([\d.]+), frameMs \/ 1000/);
  assert.ok(readme.includes(`up to ${caught} seconds`), `a slow frame catches up ${caught} s`);
});

test("the README states the upgrade and stage numbers", () => {
  const rule = row("Common upgrade");
  for (const [id, digits] of [["damage", 2], ["cooldown", 3], ["size", 2]] as const) {
    const tome = TOMES.find((t) => t.id === id)!;
    assert.ok(rule.includes(`${tome.name} +${tome.perLevel.toFixed(digits)}`), tome.name);
  }
  for (const { name, timers } of MAPS) {
    const minutes = timers.map((s) => s / 60);
    const text = minutes.length > 1 ? `${minutes.slice(0, -1).join(", ")} and ${minutes.at(-1)} minutes` : `${minutes[0]} minutes`;
    assert.ok(readme.includes(`| ${text} |`), `${name}: ${text}`);
  }
  const clocks = CHALLENGES.filter((c) => c.name.startsWith("Vault Break")).map((c) => c.timeLimit);
  assert.ok(row("Vault Break").includes(`${clocks.slice(0, -1).join(", ")} and ${clocks.at(-1)} s`));
});

test("the README and the field guide list every control", () => {
  const cell = (action: string) => row(action).split("|").map((text) => text.trim());
  for (const action of ["Move", "Look", "Jump", "Slide", "Slam", "Pulse", "Use", "Brace", "Pause"]) assert.ok(cell(`${action}`)[3], `${action} has no touch control listed`);
  assert.equal(cell("Slide |")[2], "Ctrl or C");
  assert.equal(cell("Slide |")[3], "Slide");
  for (const touch of [true, false]) assert.match(fieldGuide(touch), /Slide/);
  assert.match(fieldGuide(false), /<kbd>Ctrl<\/kbd><kbd>C<\/kbd>/);
});

test("the field guide's shield promise matches the game", () => {
  assert.equal(SHIELD_DELAY, 5);
  assert.match(fieldGuide(true), /A shield comes back after five seconds/);
});
