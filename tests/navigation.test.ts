import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultSave } from "../src/save.ts";
import { FINAL_RING, spawnEnemy, spawnPosition, startRun, step } from "../src/sim/game.ts";
import { chaseTarget } from "../src/sim/navigation.ts";
import { arenaRadius, obstructed, resolveBlocks } from "../src/sim/yard.ts";
import "./seed.ts";

test("walkers and bosses round cover and reach the operator", () => {
  for (const [map, px, pz] of [
    ["yard", 10.23, 11.02], ["yard", -26, 29], ["yard", 0, -34],
    ["fog", 0, 0], ["dune", 0, 0],
  ] as const) {
    for (const r of [.55, 1.4, 2.2]) for (const sign of [-1, 1]) {
      const e = { x: 48 * sign, z: 48 * sign, r };
      const distance = () => Math.hypot(e.x - px, e.z - pz);
      for (let i = 0; i < 600 && distance() >= r + 1.22; i++) {
        const target = chaseTarget({map, px, pz}, e) ?? { x: px, z: pz };
        const dx = target.x - e.x, dz = target.z - e.z;
        const stride = Math.min(1, .25 / (Math.hypot(dx, dz) || 1));
        e.x += stride * dx;
        e.z += stride * dz;
        resolveBlocks(e, r, map);
        assert.ok(!obstructed(e.x, e.z, r - 1e-6, map));
      }
      assert.ok(distance() < r + 1.22, JSON.stringify({map, px, pz, e}));
    }
  }
});

test("a final boss reaches the player from every corner of its ring, and never leaves it", () => {
  for (const map of ["yard", "dune"] as const) {
    const save = defaultSave();
    const g = startRun({ map, tier: 1, charId: "scout", clock: 1, save, seed: 1 });
    Object.assign(g, { phase: "bossmap", interact: [], weapons: [], tomes: [] });
    g.stats.enemyAmount.mul = 0;
    const rise = () => {
      g.enemies = [];
      spawnEnemy(g, "final", 1e9, 0, 7, { boss: true, kb: 999 });
      const [boss] = g.enemies;
      boss.specCd = 1e9;
      boss.born = -10;
      return boss;
    };
    const { r } = rise();
    const spots: { x: number; z: number }[] = [];
    for (let x = -28; x <= 28; x += 1.75) for (let z = -28; z <= 28; z += 1.75) {
      if (Math.hypot(x, z) <= FINAL_RING && !obstructed(x, z, r - .02, map)) spots.push({ x, z });
    }
    assert.ok(spots.length > 300);
    const stuck: string[] = [];
    for (const [px, pz] of [[0, 0], [12.1, -15.2], [-26, 6]]) for (const at of spots) {
      const boss = rise();
      Object.assign(boss, at);
      Object.assign(g, { px, pz, hp: 1e9 });
      let t = 0;
      for (; t < 14 && Math.hypot(boss.x - g.px, boss.z - g.pz) > r + 1.3; t += 1 / 20) {
        step(g, { mx: 0, mz: 0, jump: false, slam: false, flex: false }, 1 / 20, save);
        Object.assign(g, { px, pz });
        assert.ok(Math.hypot(boss.x, boss.z) <= FINAL_RING + 1e-6, `${map}: it left the ring`);
      }
      if (t >= 14) stuck.push(`${at.x},${at.z} to ${px},${pz}`);
    }
    assert.deepEqual(stuck, [], map);
  }
});

test("spawns clear cover, the player and the arena boundary", () => {
  for (const map of ["yard", "dune", "fog"] as const) {
    const g = startRun({ map, tier: 1, charId: "scout", clock: 1, save: defaultSave(), seed: 1 });
    for (const [x, z] of [[0, 0], [10.23, 11.02], [arenaRadius(map), 0], [0, -arenaRadius(map)]]) {
      g.px = x;
      g.pz = z;
      for (const r of [.55, 1.4, 2.2, 4.4]) {
        const p = spawnPosition(g, r);
        assert.ok(Math.hypot(p.x, p.z) <= arenaRadius(map)+1e-6);
        assert.ok(Math.hypot(p.x - x, p.z - z) >= 10);
        assert.ok(!obstructed(p.x, p.z, r, map));
      }
    }
  }
});

test("a spawn lands inside the arena wherever the operator stands", () => {
  for (const map of ["yard", "dune", "fog"] as const) for (const phase of ["stage", "bossmap"] as const) {
    if (map === "fog" && phase === "bossmap") continue; // Fog's final fight is inside the crypt.
    const g = startRun({ map, tier: 1, charId: "scout", clock: 1, save: defaultSave(), seed: 1 });
    g.phase = phase;
    const rim = phase === "bossmap" ? FINAL_RING : arenaRadius(map);
    for (let ring = 0; ring <= 1; ring += .125) for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      g.px = Math.cos(a) * rim * ring;
      g.pz = Math.sin(a) * rim * ring;
      for (const r of [.55, 2.2]) {
        const p = spawnPosition(g, r);
        assert.ok(Math.hypot(p.x, p.z) <= rim + 1e-6, `${map} ${phase}: ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        assert.ok(Math.hypot(p.x - g.px, p.z - g.pz) >= 10 - 1e-6);
      }
    }
  }
});

test("the operator accelerates, turns across the yaw seam and brakes on release", () => {
  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", clock: 1, save, seed: 1 });
  g.yaw = Math.PI - .1;
  const tick = (mx: number, mz: number) => step(g, {mx, mz, jump: false, slam: false, flex: false}, 1/60, save);
  tick(-.1, -.99);
  assert.ok(g.yaw > Math.PI - .1 && g.yaw < Math.PI);
  const first = -g.vz;
  for (let i = 0; i < 8; i++) tick(-.1, -.99);
  assert.ok(first > 0 && first < -g.vz);
  const full = -g.vz;
  tick(0, 0);
  assert.ok(-g.vz > 0 && -g.vz < full);
  for (let i = 0; i < 5; i++) tick(0, 0);
  assert.equal(Math.hypot(g.vx, g.vz), 0);
});
