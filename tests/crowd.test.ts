import assert from "node:assert/strict";
import { test } from "node:test";
import { mulberry32 } from "../src/math.ts";
import { defaultSave } from "../src/save.ts";
import { LOOT_LIMIT, startRun, step } from "../src/sim/game.ts";
import type { Enemy, GameState } from "../src/sim/types.ts";
import { arenaRadius, blockedShot, blocksFor, obstructed } from "../src/sim/yard.ts";
import "./seed.ts";

const still = { mx: 0, mz: 0, jump: false, slam: false, flex: false };

function quietRun(map: "yard" | "dune" | "fog") {
  const save = defaultSave();
  const g = startRun({ map, tier: 1, charId: "scout", clock: 1, save, seed: 4 });
  g.interact = [];
  g.weapons = [];
  g.stats.enemyAmount.mul = 0;
  g.stats.maxHp.flat = 1e9;
  g.hp = 1e9;
  return { g, save };
}

let ids = 5000;
function walker(x: number, z: number, more: Partial<Enemy> = {}): Enemy {
  return {
    id: ids++, kind: "shambler", x, y: 0, z, hp: 1e6, maxHp: 1e6, dmg: 0, speed: 6, r: .55,
    flying: false, elite: false, executable: false, kb: 0, boss: false, miniboss: false,
    poison: 0, poisonTicks: 0, poisonAcc: 0, burnTicks: 0, burnAcc: 0, burnSrc: "", freezeT: 0, stunT: 0,
    mark: 0, blood: 0, cursed: 0, airborne: 0, hitCd: 0, strikeT: 0, zoneCd: {}, zoneCrit: {}, zoneFork: {},
    attackCd: 9, specGap: 9, specCd: 9, atkCd: {}, challenge: false, ally: false, life: 1e9, dead: false, locks: 0,
    ...more,
  };
}

// The straightforward version: test the segment against every block on the map.
function crossesAny(x: number, z: number, tx: number, tz: number, map: string, clearance: number) {
  const dx = tx - x, dz = tz - z;
  return blocksFor(map).some(b => {
    const bx = b.x - x, bz = b.z - z;
    const width = b.width + 2 * clearance, depth = b.depth + 2 * clearance;
    return Math.abs(bx * 2 - dx) <= width + Math.abs(dx) && Math.abs(bz * 2 - dz) <= depth + Math.abs(dz) &&
      2 * Math.abs(bx * dz - bz * dx) <= width * Math.abs(dz) + depth * Math.abs(dx);
  });
}

test("sight lines agree with a check of every block on the map", () => {
  const rnd = mulberry32(21);
  for (const map of ["yard", "dune", "fog"]) {
    const reach = arenaRadius(map) + 6;
    let blocked = 0;
    for (let i = 0; i < 20000; i++) {
      const at = () => (rnd() * 2 - 1) * reach;
      const x = at(), z = at();
      // Vertical, horizontal and zero-length lines are the awkward cases for a grid walk.
      const tx = i % 11 === 0 ? x : i % 2 ? at() : x + (rnd() - .5) * 24;
      const tz = i % 13 === 0 ? z : i % 2 ? at() : z + (rnd() - .5) * 24;
      const clearance = [0, .535, 1.385, 4.385][i % 4];
      const want = crossesAny(x, z, tx, tz, map, clearance);
      blocked += +want;
      assert.equal(blockedShot(x, z, tx, tz, map, clearance), want, JSON.stringify({ map, x, z, tx, tz, clearance }));
    }
    assert.ok(blocked > 2000, `${map} sampled too little cover`);
  }
});

test("walkers that take turns to replan still round cover and reach the player", () => {
  for (const map of ["yard", "dune", "fog"] as const) {
    const { g, save } = quietRun(map);
    const starts = [[52, 47], [-49, 52], [47, -58], [-58, -47], [0, 61], [61, 2]];
    g.enemies = starts.flatMap(([x, z]) => [0, 1, 2].map(i => walker(x + i * 1.6, z, { speed: 12 })))
      .filter(e => !obstructed(e.x, e.z, e.r, map));
    const count = g.enemies.length;
    assert.ok(count >= 12);
    const reached = new Set<number>();
    for (let i = 0; i < 60 * 14 && reached.size < count; i++) {
      step(g, still, 1 / 60, save);
      for (const e of g.enemies) {
        assert.ok(!obstructed(e.x, e.z, e.r - .02, map), `${map}: a walker stood inside cover`);
        if (Math.hypot(e.x - g.px, e.z - g.pz) < 7) reached.add(e.id);
      }
    }
    assert.equal(reached.size, count, `${map}: every walker should arrive`);
  }
});

test("a packed horde spreads out without entering cover or the player", () => {
  const { g, save } = quietRun("yard");
  const rnd = mulberry32(3);
  g.enemies = Array.from({ length: 300 }, () => walker(6 + rnd() * 9, -9 + rnd() * 6));
  for (let i = 0; i < 180; i++) step(g, still, 1 / 60, save);
  let worst = 0;
  for (const [i, a] of g.enemies.entries()) {
    assert.ok(!obstructed(a.x, a.z, a.r - .02, "yard"));
    assert.ok(Math.hypot(a.x - g.px, a.z - g.pz) > 1.2);
    for (const b of g.enemies.slice(i + 1)) worst = Math.max(worst, a.r + b.r - Math.hypot(a.x - b.x, a.z - b.z));
  }
  assert.ok(worst < .45, `bodies overlap by ${worst.toFixed(2)} m`);
});

test("old drops merge past the limit and keep their total", () => {
  const { g, save } = quietRun("dune");
  const rnd = mulberry32(8);
  const drop = (kind: "xp" | "gold" | "power", r: number) => {
    const a = rnd() * 7;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, kind, value: kind === "power" ? 1 : 1 + (rnd() * 3 | 0), power: "haste" };
  };
  g.pickups = [
    ...Array.from({ length: 2600 }, (_, i) => drop(i % 2 ? "xp" : "gold", 45 + rnd() * 80)),
    ...Array.from({ length: 30 }, () => drop("power", 60)),
    ...Array.from({ length: 200 }, () => drop("xp", 14 + rnd() * 18)),
  ];
  const sum = (s: GameState, kind: string) => s.pickups.filter(p => p.kind === kind).reduce((n, p) => n + p.value, 0);
  const near = () => g.pickups.filter(p => Math.hypot(p.x, p.z) < 40 && p.kind === "xp").length;
  const before = [sum(g, "xp"), sum(g, "gold"), near()];
  for (let i = 0; i < 90; i++) step(g, still, 1 / 60, save);
  assert.ok(g.pickups.length <= LOOT_LIMIT, `${g.pickups.length} drops left`);
  assert.deepEqual([sum(g, "xp"), sum(g, "gold"), near()], before);
  assert.equal(g.pickups.filter(p => p.kind === "power").length, 30);
});

test("a short field of drops is left alone", () => {
  const { g, save } = quietRun("dune");
  g.pickups = Array.from({ length: LOOT_LIMIT }, (_, i) => ({ x: 60 + (i % 30) * .1, z: 50, kind: "xp" as const, value: 1 }));
  for (let i = 0; i < 90; i++) step(g, still, 1 / 60, save);
  assert.equal(g.pickups.length, LOOT_LIMIT);
});

test("Shard Rain damages foes along the shard's path and spares the rest", () => {
  const { g, save } = quietRun("dune");
  g.items.shard = 1;
  const beside = walker(3.2, .6, { speed: 0 });
  const far = walker(9, 9, { speed: 0 });
  const ally = walker(2.6, -.6, { speed: 0, ally: true });
  g.enemies = [beside, far, ally];
  g.stats.pickup.flat = 20;
  g.pickups = [{ x: 5, z: 0, kind: "xp", value: 1 }];
  for (let i = 0; i < 40; i++) step(g, still, 1 / 60, save);
  assert.ok(beside.hp < 1e6);
  assert.equal(far.hp, 1e6);
  assert.equal(ally.hp, 1e6);
});

test("the gas mask still counts every poisoned foe", () => {
  const taken = (poisoned: number) => {
    const { g, save } = quietRun("dune");
    g.items.gasmask = 1;
    g.stats.evasion.mul = 0;
    g.stats.maxHp.flat = 1e4;
    g.hp = 1e4;
    g.enemies = Array.from({ length: 60 }, (_, i) => walker(30 + (i % 10) * 2, 30 + Math.floor(i / 10) * 2,
      { speed: 0, poison: i < poisoned ? 1 : 0, poisonTicks: 50 }));
    g.enemies.push(walker(1.6, 0, { dmg: 100, speed: 6 }));
    for (let i = 0; i < 30; i++) step(g, still, 1 / 60, save);
    return 1e4 - g.hp;
  };
  const plain = taken(0), poisoned = taken(60);
  assert.ok(plain > 0);
  assert.ok(poisoned < plain * .8, `${poisoned} against ${plain}`);
});
