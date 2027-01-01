import assert from "node:assert/strict";
import { test } from "node:test";
import { AdaptiveResolution, pixelRatio } from "../src/resolution";

test("a 1x desktop actually reduces its drawing buffer under uneven load", () => {
  const adaptive = new AdaptiveResolution();
  const ratio = () => pixelRatio(1280, 720, 1, "adaptive", adaptive.scale, false, false);
  assert.equal(ratio(), 1);
  for (let i = 0; i < 8; i++) adaptive.sample(i % 2 ? 33 : 16, false);
  assert.equal(ratio(), .85);
  for (let i = 0; i < 32; i++) adaptive.sample(40, false);
  assert.equal(ratio(), .62);
  for (let i = 0; i < 152; i++) adaptive.sample(16, false);
  assert.ok(ratio() > .62 && ratio() < 1);
});

test("a single stall and steady 30 FPS in battery saver leave resolution alone", () => {
  const adaptive = new AdaptiveResolution();
  adaptive.sample(500, false);
  for (let i = 0; i < 159; i++) adaptive.sample(16.7, false);
  for (let i = 0; i < 160; i++) adaptive.sample(33.3, true);
  assert.equal(adaptive.scale, 1);
});

test("large displays scale below the pixel budget without double-scaling temporal output", () => {
  const budget = Math.sqrt(1550000 / (3840 * 2160));
  assert.equal(pixelRatio(3840, 2160, 1, "adaptive", .62, false, false), budget * .62);
  assert.equal(pixelRatio(3840, 2160, 1, "adaptive", .62, false, true), budget);
  assert.equal(pixelRatio(1920, 1080, 2, "full", .62, false, false), 2);
  assert.equal(pixelRatio(1280, 720, 1, "reduced", .62, false, false), .75);
});

test("adaptive rendering responds to GPU pressure when presentation still looks smooth", () => {
  const scale = new AdaptiveResolution();
  for (let i=0; i<8; i++) scale.sample(16, false, 20);
  assert.equal(scale.scale, .85);
  for (let i=0; i<152; i++) scale.sample(16, false, 12);
  assert.ok(scale.scale > .85);
});

test("sustained severe stalls go directly to the minimum buffer size", () => {
  for (const economy of [false, true]) {
    const adaptive = new AdaptiveResolution();
    let changes = 0;
    for (let i = 0; i < 32; i++) if (adaptive.sample(85, economy)) changes++;
    assert.equal(changes, 1);
    assert.equal(adaptive.scale, economy ? .72 : .62);
  }
});

test("a failed resolution increase delays the next attempt", () => {
  const adaptive = new AdaptiveResolution();
  const run = (frames: number, ms: number) => {
    for (let i = 0; i < frames; i++) adaptive.sample(ms, false);
  };
  run(8, 60);
  run(152, 16);
  assert.ok(adaptive.scale > .62);
  run(8, 33);
  run(152, 16);
  assert.equal(adaptive.scale, .62);
  run(152, 16);
  assert.ok(adaptive.scale > .62);
});
