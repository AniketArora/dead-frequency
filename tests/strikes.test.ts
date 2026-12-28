import assert from "node:assert/strict";
import { test } from "node:test";
import { WEAPONS } from "../src/data/weapons.ts";
import { defaultSave } from "../src/save.ts";
import { startRun, step, tryUse } from "../src/sim/game.ts";
import type { Enemy, GameState, WeaponInst } from "../src/sim/types.ts";
import "./seed.ts";

const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };

const weapon = (id: string, extra: Partial<WeaponInst> = {}): WeaponInst =>
  ({ id, level: 1, dmg: 10, size: 1, proj: 1, kb: 0, dur: 0.5, spd: 1, bounce: 0, crit: 0, critDmg: 0, cd: 0, diceCrit: 0, bloodHp: 0, ...extra });

function dummy(g: GameState, x: number, z: number, extra: Partial<Enemy> = {}): Enemy {
  const e: Enemy = {
    id: g.nextEnemy++, kind: "shambler", x, y: 1, z, hp: 5000, maxHp: 5000, dmg: 0, speed: 0, r: 0.55, flying: false, elite: false,
    executable: false, kb: 0, boss: false, miniboss: false, poison: 0, poisonTicks: 0, poisonAcc: 0, burnTicks: 0, burnAcc: 0, burnSrc: "",
    freezeT: 0, stunT: 0, mark: 0, blood: 0, cursed: 0, airborne: 0, hitCd: 99, strikeT: 0, zoneCd: {}, zoneCrit: {}, zoneFork: {},
    attackCd: 99, specGap: 99, specCd: 99, atkCd: {}, challenge: false, ally: false, life: 0, dead: false, locks: 0, born: 0, ...extra,
  };
  g.enemies.push(e);
  return e;
}

/** An empty field with one weapon, facing down a clear lane. */
function range(armed: WeaponInst) {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 2, charId: "scout", save, clock: 1, seed: 3 });
  g.stats.enemyAmount.mul = 0;
  g.enemies = [];
  g.interact = [];
  g.weapons = [armed];
  g.px = g.pz = g.yaw = 0;
  return { g, save };
}

/** Whether one shot of a weapon hurts somebody that far ahead, and what the view was told about it. */
function fireAt(id: string, distance: number) {
  const { g, save } = range(weapon(id));
  const foe = dummy(g, 0, distance);
  step(g, idle, 1 / 60, save);
  return { hurt: foe.hp < 5000, strikes: g.strikes };
}

test("a blow that lands at once is drawn exactly as far as it reaches", () => {
  for (const [id, shape] of [["frost", "wave"], ["sword", "swing"], ["execute", "swing"], ["hero", "swing"], ["corrupt", "swing"],
    ["katana", "spin"], ["scythe", "spin"], ["shotgun", "blast"], ["sniper", "trace"]]) {
    const [shown] = fireAt(id, 1.5).strikes;
    assert.equal(shown?.shape, shape, id);
    assert.equal(fireAt(id, shown.reach - 0.1).hurt, true, `${id} misses inside its own mark`);
    // These two also throw something, which flies on past the blade.
    if (id !== "hero" && id !== "corrupt") assert.equal(fireAt(id, shown.reach + 0.2).hurt, false, `${id} hits beyond its mark`);
  }
});

test("lightning is drawn from body to body", () => {
  const { g, save } = range(weapon("lightning", { bounce: 2 }));
  const row = [3, 6, 9].map((z) => dummy(g, 0, z));
  step(g, idle, 1 / 60, save);
  assert.equal(g.strikes.length, 3);
  assert.ok(row.every((e) => e.hp < 5000));
  for (const [i, arc] of g.strikes.entries()) {
    assert.ok(row.some((e) => Math.hypot(e.x - arc.to!.x, e.z - arc.to!.z) < 0.2), `arc ${i} ends on nobody`);
    if (i) assert.deepEqual([arc.x, arc.z], [g.strikes[i - 1].to!.x, g.strikes[i - 1].to!.z]);
  }
});

test("the list of blows stays short and empties itself", () => {
  const { g, save } = range(weapon("katana", { proj: 40 }));
  g.weapons = Array.from({ length: 12 }, () => weapon("katana", { proj: 40 }));
  dummy(g, 0, 1.5);
  for (let i = 0; i < 90; i++) {
    step(g, idle, 1 / 60, save);
    assert.ok(g.strikes.length <= 48, `${g.strikes.length} blows`);
  }
  assert.ok(g.strikes.length > 0);
  g.weapons = [];
  for (let i = 0; i < 45; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.strikes.length, 0);
});

test("a portal leaves the last stage's blows behind", () => {
  const { g, save } = range(weapon("sword"));
  dummy(g, 0, 1.5);
  step(g, idle, 1 / 60, save);
  assert.ok(g.strikes.length);
  g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
  tryUse(g, save);
  assert.equal(g.stage, 2);
  assert.equal(g.strikes.length, 0);
});

test("a boss is always laid to rest, however many fall with it", () => {
  const { g, save } = range(weapon("frost"));
  for (let i = 0; i < 90; i++) dummy(g, Math.sin(i) * 2, Math.cos(i) * 2, { hp: 1 });
  dummy(g, 0, 2, { kind: "stageboss", hp: 1, boss: true });
  step(g, idle, 1 / 60, save);
  assert.equal(g.kills, 91);
  assert.ok(g.fallen.length < 60, `${g.fallen.length} bodies`);
  assert.equal(g.fallen.filter((f) => f.boss).length, 1);
});

test("a final boss goes to ground between his phases, and falls for good in the last", () => {
  const { g, save } = range(weapon("frost"));
  g.phase = "bossmap";
  const falls = [1, 2, 3].map((phase) => {
    g.enemies = [];
    g.fallen = [];
    dummy(g, 0, 2, { kind: "final", hp: 1, boss: true });
    for (let i = 0; i < 300 && !g.fallen.length; i++) step(g, idle, 1 / 60, save);
    assert.equal(g.bossPhase, Math.min(phase, 2));
    return g.fallen[0].again;
  });
  assert.deepEqual(falls, [true, true, false]);
});

test("firing marks the weapon, so each one can be heard", () => {
  const { g, save } = range(weapon("sword"));
  dummy(g, 0, 1.5);
  step(g, idle, 1 / 60, save);
  assert.equal(g.weapons[0].firedAt, g.realT);
});

test("every weapon has a sound, except the ones that never stop", async () => {
  const g = globalThis as Record<string, unknown>;
  const kept = { matchMedia: g.matchMedia, Audio: g.Audio, window: g.window };
  Object.assign(g, { matchMedia: () => ({ matches: false }), Audio: class { pause() {} }, window: {} });
  try {
    const { REPORT } = (await import("../src/sound.ts?reports")) as typeof import("../src/sound.ts");
    assert.deepEqual(WEAPONS.filter((w) => !REPORT[w.id]).map((w) => w.id).sort(), ["aegis", "aura", "trail"]);
  } finally {
    Object.assign(g, kept);
  }
});
