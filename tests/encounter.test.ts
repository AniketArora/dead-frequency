import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultSave } from "../src/save.ts";
import { ENTRANCE, spawnEnemy, startRun, step, terrainY, tryUse, tryUseManual } from "../src/sim/game.ts";
import type { GameState } from "../src/sim/types.ts";
import { arenaRadius, blockedShot, obstructed, resolveBlocks } from "../src/sim/yard.ts";
import "./seed.ts";

const idle = { mx: 0, mz: 0, jump: false, slam: false, flex: false };

function quiet(map: "yard" | "dune" | "fog" = "yard", seed = 3, charId = "scout") {
  const save = defaultSave();
  const g = startRun({ map, tier: 1, charId, save, clock: 1, seed });
  g.stats.enemyAmount.mul = 0;
  g.enemies = [];
  g.interact = [];
  for (const w of g.weapons) w.cd = 1e9;
  return { g, save };
}

function strike(g: GameState, dmg: number): void {
  // A bolt landing on the player goes through hurtPlayer like any other hit.
  g.hurtUntil = 0;
  g.bolts.push({ x: g.px, z: g.pz, vx: 0, vz: 0, dmg, life: 1 });
}

const noEvade = <T>(run: () => T): T => {
  const rand = Math.random;
  Math.random = () => 0.99;
  try {
    return run();
  } finally {
    Math.random = rand;
  }
};

test("an outer portal cuts to the final arena with the boss clear, visible and ahead", () => {
  for (const map of ["yard", "dune"] as const) {
    for (let seed = 1; seed <= 40; seed++) {
      const { g, save } = quiet(map, seed);
      const a = (seed / 40) * Math.PI * 2 + seed;
      const d = 40 + (seed % 8) * ((arenaRadius(map) - 44) / 7);
      const portal = { kind: "portal" as const, x: Math.cos(a) * d, z: Math.sin(a) * d };
      resolveBlocks(portal, 1.3, map);
      assert.ok(!obstructed(portal.x, portal.z, .48, map));
      g.px = portal.x;
      g.pz = portal.z;
      g.py = terrainY(g, portal.x, portal.z) + .05;
      g.yaw = seed;
      g.phase = "swarm";
      g.interact = [portal];
      tryUse(g, save);
      const boss = g.enemies.find((e) => e.kind === "final")!;
      const label = `${map} seed ${seed}`;
      assert.ok(Math.hypot(g.px, g.pz) <= 28.01, `${label}: player outside the arena`);
      assert.ok(!obstructed(g.px, g.pz, 0.4, map), `${label}: player in a wall`);
      const gap = Math.hypot(boss.x - g.px, boss.z - g.pz);
      assert.ok(gap >= 12, `${label}: boss ${gap.toFixed(1)} m away`);
      assert.ok(Math.hypot(boss.x, boss.z) <= 28, `${label}: boss outside the arena`);
      assert.ok(!obstructed(boss.x, boss.z, boss.r - 0.01, map), `${label}: boss in a wall`);
      assert.ok(!blockedShot(g.px, g.pz, boss.x, boss.z, map), `${label}: boss hidden`);
      const facing = ((boss.x - g.px) * Math.sin(g.camYaw) + (boss.z - g.pz) * Math.cos(g.camYaw)) / gap;
      assert.ok(facing > 0.99, `${label}: view faces away`);
      // The separation has to survive the clamp in the next tick, which is where the old spawn collapsed.
      boss.speed = 0;
      step(g, idle, 1 / 60, save);
      assert.ok(Math.hypot(boss.x - g.px, boss.z - g.pz) >= 11.5, `${label}: collapsed on the first tick`);
    }
  }
});

test("the crypt's final boss starts across the room and in view, wherever the portal stood", () => {
  for (const [x, z] of [[0, 11.8], [-12, 11.8], [13, -13], [0, 0], [6, 0], [-14, 2]]) for (const yaw of [0, 2, 4]) {
    const { g, save } = quiet("fog", 5);
    g.phase = "swarm";
    g.inVault = true;
    g.vaultOpened = true;
    g.px = x;
    g.pz = z;
    g.yaw = yaw;
    g.camYaw = 0;
    g.interact = [{ kind: "portal", x, z }];
    tryUse(g, save);
    const boss = g.enemies.find((e) => e.kind === "final")!;
    const gap = Math.hypot(boss.x - g.px, boss.z - g.pz);
    assert.ok(gap >= 12, `from ${x},${z} the boss stood ${gap.toFixed(1)} m away`);
    assert.ok(Math.abs(boss.x) <= 14 && Math.abs(boss.z) <= 14);
    assert.equal(g.camYaw, g.yaw);
    assert.ok(((boss.x - g.px) * Math.sin(g.yaw) + (boss.z - g.pz) * Math.cos(g.yaw)) / gap > 0.99);
  }
});

test("a boss stays where it rose until it is out of the ground", () => {
  const { g, save } = quiet("fog", 5);
  g.phase = "swarm";
  g.inVault = g.vaultOpened = true;
  g.px = 0;
  g.pz = 11.8;
  g.interact = [{ kind: "portal", x: 0, z: 12 }];
  tryUse(g, save);
  g.weapons = [];
  const boss = g.enemies.find((e) => e.kind === "final")!;
  const { x, z } = boss;
  for (let t = 0; t < ENTRANCE - 0.05; t += 1 / 60) step(g, idle, 1 / 60, save);
  assert.ok(Math.hypot(boss.x - x, boss.z - z) < 0.01, "it moved while half buried");
  for (let t = 0; t < 0.5; t += 1 / 60) step(g, idle, 1 / 60, save);
  assert.ok(Math.hypot(boss.x - x, boss.z - z) > 2, "it never set off");
});

test("Voss's shield returns after five clean seconds", () => {
  const { g, save } = quiet("yard", 3, "sparks");
  assert.equal(g.shield, 50);
  noEvade(() => {
    strike(g, 400);
    step(g, idle, 1 / 60, save);
  });
  assert.equal(g.shield, 0);
  for (let i = 0; i < 60 * 4.9; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.shield, 0);
  for (let i = 0; i < 60 * 1; i++) step(g, idle, 1 / 60, save);
  assert.ok(g.shield > 0 && g.shield < 50);
  for (let i = 0; i < 60 * 3; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.shield, 50);
});

test("another hit restarts the shield delay", () => {
  const { g, save } = quiet("yard", 3, "sparks");
  noEvade(() => {
    strike(g, 400);
    step(g, idle, 1 / 60, save);
    for (let i = 0; i < 60 * 4; i++) step(g, idle, 1 / 60, save);
    strike(g, 1);
    step(g, idle, 1 / 60, save);
    for (let i = 0; i < 60 * 4; i++) step(g, idle, 1 / 60, save);
  });
  assert.equal(g.shield, 0);
});

test("the hit that breaks a shield does not spill into HP", () => {
  const { g, save } = quiet("yard", 3, "sparks");
  const hp = g.hp;
  noEvade(() => {
    strike(g, 5000);
    step(g, idle, 1 / 60, save);
  });
  assert.equal(g.shield, 0);
  assert.equal(g.over, false);
  assert.ok(Math.abs(g.hp - hp) < 0.5);
  noEvade(() => {
    strike(g, 20);
    step(g, idle, 1 / 60, save);
  });
  assert.ok(g.hp < hp - 5);
});

test("a Shield pickup rides on top of the player's own shield and still expires", () => {
  const { g, save } = quiet("yard", 3, "sparks");
  g.pickups.push({ x: g.px, z: g.pz, kind: "power", value: 1, power: "shield" });
  step(g, idle, 1 / 60, save);
  assert.equal(g.shield, 75);
  noEvade(() => {
    strike(g, 10);
    step(g, idle, 1 / 60, save);
  });
  assert.ok(g.powerShield < 25 && g.shield < 75);
  const extra = g.powerShield;
  for (let i = 0; i < 60 * 8; i++) step(g, idle, 1 / 60, save);
  // The base refills around the pickup. The pickup itself is not topped up.
  assert.equal(g.powerShield, extra);
  assert.ok(Math.abs(g.shield - (50 + extra)) < 1e-6);
  for (let i = 0; i < 60 * 8; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.powerShield, 0);
  assert.ok(Math.abs(g.shield - 50) < 1e-6);
});

test("characters without shield never grow one", () => {
  const { g, save } = quiet();
  for (let i = 0; i < 60 * 8; i++) step(g, idle, 1 / 60, save);
  assert.equal(g.shield, 0);
});

test("Dust lifts cross the whole disk and turn only at its edge", () => {
  let far = 0, turns = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const save = defaultSave();
    const g = startRun({ map: "dune", tier: 1, charId: "scout", save, clock: 1, seed });
    g.stats.enemyAmount.mul = 0;
    g.stats.maxHp.flat = 1e6;
    g.hp = 1e6;
    g.interact = [];
    for (const w of g.weapons) w.cd = 1e9;
    const lifts = g.zones.filter((z) => z.kind === "lift");
    const from = lifts.map((z) => ({ x: z.x, z: z.z }));
    const travelled = lifts.map(() => 0);
    const heading = lifts.map((): [number, number] | null => null);
    for (let i = 0; i < 60 * 12; i++) {
      const was = lifts.map((z) => ({ x: z.x, z: z.z }));
      g.px = g.pz = 0;
      step(g, idle, 1 / 60, save);
      g.enemies = [];
      lifts.forEach((z, n) => {
        travelled[n] = Math.max(travelled[n], Math.hypot(z.x - from[n].x, z.z - from[n].z));
        assert.ok(Math.hypot(z.x, z.z) <= arenaRadius("dune") + 0.5);
        const dx = z.x - was[n].x, dz = z.z - was[n].z, moved = Math.hypot(dx, dz);
        assert.ok(moved < 0.2);
        const last = heading[n];
        if (last && dx * last[0] + dz * last[1] < moved * .999) {
          turns++;
          const at = Math.hypot(was[n].x, was[n].z);
          assert.ok(at > arenaRadius("dune") - 0.3, `seed ${seed} lift ${n} turned ${at.toFixed(1)} m out`);
        }
        heading[n] = [dx / moved, dz / moved];
      });
    }
    lifts.forEach((_, n) => {
      if (Math.hypot(from[n].x, from[n].z) > 40) far++;
      // 12 s at 4 m/s. Even a lift that starts beside the rim and turns once covers real ground.
      assert.ok(travelled[n] > 18, `seed ${seed} lift ${n} moved ${travelled[n].toFixed(1)} m`);
    });
  }
  assert.ok(far > 40);
  assert.ok(turns >= 10, `only ${turns} turns seen`);
});

test("a lift already past the edge keeps walking home instead of flipping in place", () => {
  const { g, save } = quiet("dune");
  const rim = arenaRadius("dune");
  g.zones = [{ x: rim + 3, z: 0, r: 3.2, life: 1e9, dmg: 0, kind: "lift", weapon: "wind", proc: 0, ang: Math.PI / 2 }];
  const lift = g.zones[0];
  for (let i = 0; i < 60 * 3; i++) step(g, idle, i % 2 ? 1 / 60 : 1 / 30, save);
  assert.ok(lift.x < rim - 6, `still at ${lift.x.toFixed(1)}`);
});

test("rolling Ash Tumbles stay inside the disk the player can reach", () => {
  const { g, save } = quiet("dune");
  g.interact = [{ kind: "tumble", x: 90, z: 90, vx: 7, vz: 6 }];
  const it = g.interact[0];
  g.px = g.pz = -60;
  for (let i = 0; i < 60 * 30; i++) {
    step(g, idle, 1 / 60, save);
    assert.ok(Math.hypot(it.x, it.z) <= arenaRadius("dune") + 0.5);
  }
});

test("nothing loose crosses the crypt door in either direction", () => {
  const { g, save } = quiet("fog", 4);
  g.cryptKey = true;
  g.interact = [{ kind: "crypt", x: 8, z: -6 }];
  g.px = 8;
  g.pz = -6;
  const gem = { x: 2, z: 2, kind: "gold" as const, value: 3 };
  g.pickups = [gem];
  g.bolts = [{ x: 0, z: 0, vx: 0, vz: 0, dmg: 50, life: 5 }];
  g.zones = [{ x: 0, z: 0, r: 4, life: 5, dmg: 50, kind: "hazard", weapon: "burst", proc: 0, pulse: true }];
  tryUse(g, save);
  assert.equal(g.inVault, true);
  assert.deepEqual([g.pickups.length, g.bolts.length, g.zones.length], [0, 0, 0]);

  g.pickups = [{ x: 1, z: 1, kind: "xp", value: 1 }];
  g.px = 0;
  g.pz = -12;
  tryUse(g, save);
  assert.equal(g.inVault, false);
  assert.deepEqual(g.pickups, [gem]);
  assert.ok(Math.abs(g.py - terrainY(g, g.px, g.pz)) < 0.1);
});

test("the way on opens in the open: in sight, in reach, and not underfoot", () => {
  for (const map of ["yard", "dune"] as const) for (const phase of ["stage", "bossmap"] as const) {
    const rim = phase === "bossmap" ? 28 : 90;
    let ahead = 0, tried = 0;
    for (let x = -rim; x <= rim; x += rim / 9) for (let z = -rim; z <= rim; z += rim / 9) {
      if (Math.hypot(x, z) > rim || obstructed(x, z, 0.48, map)) continue;
      const { g, save } = quiet(map, 5);
      Object.assign(g, { px: x, pz: z, phase, bossPhase: 2, camYaw: x + z });
      g.interact = [];
      if (phase === "stage") g.stageBossUp = true;
      for (let i = 0; i < 40 && !g.interact.length; i++) step(g, idle, 1 / 20, save);
      const portal = g.interact.find((it) => it.kind === "portal");
      assert.ok(portal, `${map} ${phase}: no portal`);
      const d = Math.hypot(portal.x - g.px, portal.z - g.pz), at = `${map} ${phase} from ${x.toFixed(0)},${z.toFixed(0)}`;
      assert.ok(d > 3.5 && d < 11, `${at}: ${d.toFixed(1)} m away`);
      assert.ok(!blockedShot(g.px, g.pz, portal.x, portal.z, map), `${at}: behind cover`);
      assert.ok(!obstructed(portal.x, portal.z, 1.2, map), `${at}: inside cover`);
      assert.ok(Math.hypot(portal.x, portal.z) <= (phase === "bossmap" ? 28.01 : 177));
      tried++;
      if (((portal.x - g.px) * Math.sin(g.camYaw) + (portal.z - g.pz) * Math.cos(g.camYaw)) / d > .5) ahead++;
    }
    assert.ok(tried > 100 && ahead > tried * .8, `${map} ${phase}: ahead of the camera ${ahead} of ${tried} times`);
  }
});

test("starter shots reach each portal boss through competing targets and bounded health scaling", () => {
  for (const stage of [1, 2, 3]) {
    const save = defaultSave();
    const g = startRun({ map:"yard", tier:3, charId:"scout", seed:3, clock:1, save });
    g.stage = stage;
    g.runT = stage * 270;
    g.stats.enemyAmount.mul = 0;
    g.interact = [{kind:"bossportal",x:g.px,z:g.pz,used:false,discovered:true}];
    tryUse(g, save);
    const boss = g.enemies.find(e => e.kind === "stageboss")!;
    Object.assign(boss, {x:0,z:6,speed:0,specCd:99});
    spawnEnemy(g, "shambler", 100, 1, 0);
    Object.assign(g.enemies.at(-1)!, {x:5,z:0});
    for (let i=0; i<300; i++) step(g, idle, 1/60, save);
    assert.ok(boss.maxHp <= 22000 && boss.maxHp > 4000, String(boss.maxHp));
    assert.ok(boss.maxHp - boss.hp >= 20, "boss should lose HP to repeated flares");
  }
});

for (const map of ["yard", "dune"] as const) {
  for (const late of [false, true]) {
    test(`${map}: using the arch ${late ? "after" : "before"} timeout requires every stage boss to fall`, () => {
      const save = defaultSave();
      const g = startRun({ map, tier: 1, charId: "scout", save, clock: 1, seed: 42 });
      const arch = g.interact.find(it => it.kind === "bossportal");
      assert.ok(arch && !arch.discovered);
      g.interact = [arch];
      g.weapons = [];
      g.stats.enemyAmount.mul = 0;
      g.bossCurses = 2;
      const portals = () => g.interact.filter(it => it.kind === "portal");
      const activate = () => {
        g.px = arch.x;
        g.pz = arch.z;
        g.py = terrainY(g, arch.x, arch.z) + .05;
        step(g, idle, .05, save);
        assert.ok(arch.discovered && !arch.used);
        tryUseManual(g, save);
        assert.ok(arch.used);
      };
      if (!late) activate();
      g.stageT = g.runT = 600;
      for (let i = 0; i < 40; i++) step(g, idle, .05, save);
      assert.equal(g.phase, "swarm");
      assert.equal(portals().length, 0);
      if (late) {
        assert.ok(!arch.discovered && !arch.used);
        activate();
      }
      const bosses = g.enemies.filter(e => e.kind === "stageboss");
      assert.equal(bosses.length, 3);
      bosses[0].hp = bosses[1].hp = 0;
      step(g, idle, .05, save);
      assert.equal(portals().length, 0);
      const elapsed = g.swarmT;
      bosses[2].hp = 0;
      for (let i = 0; i < 4; i++) step(g, idle, .05, save);
      assert.ok(g.swarmT > elapsed);
      assert.ok(save.quests.includes("q-speedboi"));
      assert.equal(portals().length, 1);
      const exit = portals()[0];
      g.px = exit.x;
      g.pz = exit.z;
      g.py = terrainY(g, exit.x, exit.z) + .05;
      step(g, idle, .05, save);
      assert.equal(g.phase, "bossmap");
    });
  }
}
