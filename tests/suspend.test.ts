import "./seed.ts";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { Pilot } from "../scripts/pilot.ts";
import { mulberry32 } from "../src/math.ts";
import { defaultSave } from "../src/save.ts";
import { buyVendor, spawnEnemy, startRun, step, tryUseManual } from "../src/sim/game.ts";
import type { GameState } from "../src/sim/types.ts";
import { dropRun, putAway, takeOut } from "../src/suspend.ts";

const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage"), rows = new Map<string, string>();

beforeEach(() => {
  rows.clear();
  const store = { getItem: (k: string) => rows.get(k) ?? null, setItem: (k: string, v: string) => void rows.set(k, v), removeItem: (k: string) => void rows.delete(k) };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: store });
});
afterEach(() => {
  if (real) Object.defineProperty(globalThis, "localStorage", real);
  else delete (globalThis as { localStorage?: Storage }).localStorage;
});

/** Storage writes the run as plain data, so whatever is not plain, or is there twice, would come back broken. */
function plain(g: GameState): void {
  const seen = new Set<object>();
  const walk = (value: unknown, path: string): void => {
    if (typeof value === "number") return assert.ok(Number.isFinite(value), `${path} is ${value}`);
    if (value === null || value === undefined || typeof value === "string" || typeof value === "boolean") return;
    assert.equal(typeof value, "object", path);
    assert.ok(!seen.has(value as object), `${path} is the same object as something else in the run`);
    seen.add(value as object);
    const kind = Object.getPrototypeOf(value);
    assert.ok(kind === Object.prototype || kind === Array.prototype, `${path} is not plain`);
    for (const [key, inner] of Object.entries(value as object)) walk(inner, `${path}.${key}`);
  };
  walk(g, "run");
}
const written = (g: GameState) => JSON.parse(JSON.stringify({ ...g, impacts: [], fallen: [], strikes: [] }));

for (const [map, tier, spots] of [["yard", 2, 9000], ["fog", 3, 9000]] as const) {
  test(`${map}: a run put away at any moment comes back whole, and plays on`, () => {
    const save = defaultSave();
    save.runs = 5;
    let g = startRun({ map, tier, charId: "scout", save, clock: 4, seed: 3 });
    const pilot = new Pilot({ bossLevels: [18, 30, 95], bossAt: 200 }), panels = new Set<string>();
    for (let i = 0; i < spots && !g.over; i++) {
      const panel = g.overlay.kind;
      if (i % 600 === 0 || (panel !== "none" && !panels.has(panel))) {
        panels.add(panel);
        plain(g);
        const before = written(g);
        assert.equal(putAway(g, { earned: 12, quests: 3 }), true);
        const kept = takeOut();
        assert.ok(kept, `lost at tick ${i} with ${panel} up`);
        assert.deepEqual(kept.run, before);
        assert.deepEqual([kept.earned, kept.quests], [12, 3]);
        g = kept.run;
      }
      step(g, pilot.act(g, save), 1 / 30, save);
    }
    assert.ok(g.kills > 200 && panels.has("level"), `${g.kills} kills, saw ${[...panels].join()}`);
  });
}

test("a vendor still packs up when the run was put away with its shop open", () => {
  Math.random = mulberry32(5);
  const save = defaultSave();
  for (let seed = 1; seed < 80; seed++) {
    const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed });
    const vendor = g.interact.find((it) => it.kind === "vendor");
    if (!vendor) continue;
    Object.assign(g, { px: vendor.x, pz: vendor.z, gold: 1e6 });
    g.interact = g.interact.filter((it) => it === vendor || Math.hypot(it.x - vendor.x, it.z - vendor.z) > 8);
    tryUseManual(g, save);
    assert.equal(g.overlay.kind, "vendor");
    putAway(g, { earned: 0, quests: 0 });
    const back = takeOut()!.run;
    assert.ok(back.overlay.kind === "vendor");
    buyVendor(back, back.overlay.stock[0].id, back.overlay.stock[0].price, save);
    const sold = back.interact.find((it) => it.kind === "vendor");
    assert.ok(sold?.kind === "vendor" && sold.used, "the vendor is still open for a second sale");
    return;
  }
  assert.fail("no layout had a vendor");
});

test("a run this build cannot play is left out", () => {
  const save = defaultSave(), g = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed: 1 });
  const key = () => [...rows.keys()][0];
  const tamper = (edit: (kept: { run: Record<string, unknown> }) => void) => {
    putAway(g, { earned: 0, quests: 0 });
    const kept = JSON.parse(rows.get(key())!);
    edit(kept);
    rows.set(key(), JSON.stringify(kept));
    return takeOut();
  };
  assert.ok(tamper(() => {}));
  assert.equal(tamper((kept) => delete kept.run.spitTurn), null, "a value the rules need is missing");
  assert.equal(tamper((kept) => { kept.run.enemies = 4; }), null, "a list turned into a number");
  assert.equal(tamper((kept) => { kept.run.map = "moon"; }), null, "no such map");
  assert.equal(tamper((kept) => { (kept.run.weapons as { id: string }[])[0].id = "laser-spoon"; }), null, "no such weapon");
  assert.equal(tamper((kept) => { kept.run.over = true; }), null, "it already ended");
  rows.set(key(), "{not json");
  assert.equal(takeOut(), null);
  putAway(g, { earned: 0, quests: 0 });
  dropRun();
  assert.equal(takeOut(), null);
});

test("blocked storage costs the stored run and nothing else", () => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new DOMException("no", "SecurityError"); } });
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save: defaultSave(), clock: 1, seed: 1 });
  assert.equal(putAway(g, { earned: 0, quests: 0 }), false);
  assert.equal(takeOut(), null);
  dropRun();
});

test("resuming an old portal encounter preserves the fraction of health remaining", () => {
  const g = startRun({map:"yard",tier:3,charId:"scout",save:defaultSave(),clock:1,seed:3});
  g.stage = 3;
  g.runT = 810;
  spawnEnemy(g, "stageboss", 7735875, 20, 3, {boss:true});
  g.enemies.at(-1)!.hp /= 2;
  putAway(g,{earned:0,quests:0});
  const boss = takeOut()!.run.enemies.find(e => e.boss)!;
  assert.ok(boss.maxHp < 22000);
  assert.equal(boss.hp, boss.maxHp / 2);
});

test("old two-million HP minibosses are repaired even outside the crypt", () => {
  const g = startRun({map:"yard",tier:3,charId:"scout",save:defaultSave(),clock:1,seed:3});
  g.stage = 3;
  g.runT = 810;
  for (const kind of ["golem","brute","scorp","sandgolem","ghostham","calcium","lang","bandit","coffin","undead","dgrave"]) {
    const boss = ["coffin","undead","dgrave"].includes(kind);
    spawnEnemy(g,kind,2_000_000,20,3,{boss,miniboss:!boss,kb:2});
    const e=g.enemies.at(-1)!;
    e.hp/=4;
    if (kind==="brute") g.stashEnemies.push(g.enemies.pop()!);
  }
  putAway(g,{earned:0,quests:0});
  const run=takeOut()!.run;
  for(const e of [...run.enemies,...run.stashEnemies]){
    assert.ok(e.maxHp < (e.miniboss ? 5000 : 10000),e.kind);
    assert.equal(e.hp,e.maxHp/4);
  }
});

for (const [from, to] of [[34, 114], [114, 34]]) {
  test(`legacy zip line from ${from} resumes mid-ride and reaches ${to}`, () => {
    const save = defaultSave();
    const run = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
    const riding = { from, to, elapsed: 1.41 };
    rows.set("dead-frequency-run-v1", JSON.stringify({ run: { ...run, px: 0, pz: 74, riding }, earned: 0, quests: 0 }));
    const g = takeOut()!.run;
    assert.deepEqual(g.riding, { fromX: 0, fromZ: from, toX: 0, toZ: to, elapsed: 1.41 });
    const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };
    for (let i = 0; i < 24 && g.riding; i++) {
      step(g, idle, .05, save);
      assert.ok([g.px, g.py, g.pz].every(Number.isFinite));
    }
    assert.equal(g.riding, undefined);
    assert.equal(g.pz, to);
  });
}

test("legacy Dead Air health, contact damage and pending slam are repaired together", () => {
  const g = startRun({map:"yard", tier:3, charId:"scout", save:defaultSave(), clock:1, seed:3});
  g.stage = 3;
  g.runT = 1200;
  const old = 2_147_483_647;
  spawnEnemy(g, "steve", old, old, 6.5, {boss:true});
  g.enemies.at(-1)!.hp *= .25;
  g.zones.push({ kind:"hazard", from:"steve", x:0, z:0, r:2.6, life:1, dmg:old * .8, weapon:"hazard", proc:0 });
  putAway(g, {earned:0, quests:0});
  const resumed = takeOut()!.run;
  const boss = resumed.enemies.find(e => e.kind === "steve")!;
  assert.ok(boss.maxHp > 0 && boss.maxHp <= 16000);
  assert.equal(boss.hp, boss.maxHp / 4);
  assert.ok(boss.dmg > 0 && boss.dmg <= 80);
  assert.equal(resumed.zones.find(z => z.from === "steve")!.dmg, boss.dmg * .8);
});

test("resuming a timed-out stage keeps only an earned exit", () => {
  const run = startRun({ map: "yard", tier: 1, charId: "scout", save: defaultSave(), clock: 1, seed: 3 });
  const arch = run.interact.find(it => it.kind === "bossportal");
  assert.ok(arch);
  run.phase = "swarm";
  run.interact.push({ kind: "portal", x: 7, z: 0 });
  const resume = () => {
    putAway(run, { earned: 0, quests: 0 });
    return takeOut()!.run;
  };
  const waiting = resume();
  assert.ok(waiting.interact.some(it => it.kind === "bossportal" && !it.used));
  assert.ok(!waiting.interact.some(it => it.kind === "portal"));
  arch.used = run.stageBossUp = true;
  spawnEnemy(run, "stageboss", 100, 10, 5, { boss: true });
  assert.ok(!resume().interact.some(it => it.kind === "portal"));
  run.enemies = [];
  assert.ok(resume().interact.some(it => it.kind === "portal"));
});
