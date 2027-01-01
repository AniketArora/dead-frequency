import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultSave } from "../src/save.ts";
import { SLIDE_FADE, SLIDE_REFILL, SLIDE_REST, startRun, step, terrainY } from "../src/sim/game.ts";
import type { GameState } from "../src/sim/types.ts";
import "./seed.ts";

const DT = 1 / 60;

function quiet(map: "yard" | "dune") {
  const save = defaultSave();
  const g = startRun({ authored: true, map, tier: 1, charId: "scout", clock: 1, save, seed: 4 });
  g.interact = [];
  g.weapons = [];
  g.stats.enemyAmount.mul = 0;
  g.hp = g.stats.maxHp.flat = 1e6;
  return { g, save };
}

function run(g: GameState, save: ReturnType<typeof defaultSave>, seconds: number, mz: number, slide: boolean, mx = 0) {
  let far = 0;
  for (let t = 0; t < seconds; t += DT) {
    const { px, pz } = g;
    step(g, { mx, mz, jump: false, slam: false, flex: false, slide }, DT, save);
    far += Math.hypot(g.px - px, g.pz - pz);
  }
  return far;
}

const pace = (g: GameState) => Math.hypot(g.vx, g.vz);

test("a slide is a burst that fades to a run on level ground", () => {
  const { g, save } = quiet("yard");
  // The yard is level along this road.
  run(g, save, .4, 0, false, -1);
  const running = pace(g);
  run(g, save, DT, 0, true, -1);
  assert.ok(pace(g) > running * 1.4, `${pace(g)} at the start against a run of ${running}`);
  run(g, save, SLIDE_FADE + .5, 0, true, -1);
  assert.equal(g.slide, 0);
  assert.ok(Math.abs(pace(g) - running) < running * .03, `${pace(g)} once spent against a run of ${running}`);
});

test("holding slide all the time is no faster than using it well", () => {
  const far = (press: (t: number) => boolean) => {
    const { g, save } = quiet("dune");
    let total = 0;
    // Turning round every two seconds keeps the run near the middle, where it crosses its own slopes both ways.
    for (let i = 0; i < 12 * 60; i++) total += run(g, save, DT / 2, Math.floor(i / 120) % 2 ? -1 : 1, press(i / 60));
    return total;
  };
  const rest = SLIDE_FADE + SLIDE_REST + SLIDE_REFILL;
  const held = far(() => true), timed = far((t) => t % rest < SLIDE_FADE), tapped = far((t) => t % .2 < .1), walked = far(() => false);
  assert.ok(timed > walked * 1.04, `timed ${timed} against ${walked} on foot`);
  assert.ok(timed > held, `timed ${timed} against ${held} held`);
  assert.ok(timed > tapped, `timed ${timed} against ${tapped} tapped`);
});

test("the burst waits, then comes back", () => {
  const { g, save } = quiet("yard");
  run(g, save, SLIDE_FADE + .2, 0, true, -1);
  assert.equal(g.slide, 0);
  run(g, save, SLIDE_REST - .1, 0, false, -1);
  assert.equal(g.slide, 0);
  run(g, save, SLIDE_REFILL + .2, 0, false, -1);
  assert.equal(g.slide, 1);
});

test("a slide lasts downhill and drags uphill", () => {
  const steepest = () => {
    const { g } = quiet("dune");
    let best = { fall: 0, x: 0, z: 0, a: 0 };
    for (let x = -30; x <= 30; x += 2) for (let z = -30; z <= 30; z += 2) for (let a = 0; a < 6.2; a += .4) {
      const fall = terrainY(g, x, z) - terrainY(g, x + Math.sin(a) * 6, z + Math.cos(a) * 6);
      if (fall > best.fall) best = { fall, x, z, a };
    }
    return best;
  };
  const slope = steepest();
  const slide = (turn: number) => {
    const { g, save } = quiet("dune");
    g.px = slope.x;
    g.pz = slope.z;
    g.py = terrainY(g, g.px, g.pz) + .05;
    run(g, save, .5, Math.cos(slope.a) * turn, true, Math.sin(slope.a) * turn);
    return { left: g.slide, pace: pace(g) };
  };
  const down = slide(1), up = slide(-1);
  assert.ok(down.left > up.left + .2, `${down.left} left going down, ${up.left} going up`);
  assert.ok(down.pace > up.pace * 1.15, `${down.pace} down, ${up.pace} up`);
});

test("letting go of the stick ends a spent slide", () => {
  const { g, save } = quiet("yard");
  run(g, save, SLIDE_FADE + .3, 0, true, -1);
  run(g, save, .5, 0, true);
  assert.equal(g.sliding, false);
  assert.ok(pace(g) < .5);
});
