import assert from "node:assert/strict";
import { test } from "node:test";
import { blockedShot, blocks, stations, yardHeight } from "../src/sim/yard.ts";
import { yardTrails } from "../src/sim/yard-trails.ts";

test("the hills change between runs without shifting buildings or station pads", () => {
  const fixed = (x: number, z: number) => assert.equal(yardHeight(x,z,41), yardHeight(x,z,42));
  for (const {x,z,width,depth} of blocks) {
    for (const a of [-1,1]) for (const b of [-1,1]) fixed(x + a * width / 2, z + b * depth / 2);
  }
  for (const {x,z} of stations) fixed(x,z);
  assert.notEqual(yardHeight(96, 48, 41), yardHeight(96, 48, 42));
  assert.equal(yardHeight(-78, 35, 41), 0);
});

test("seeded footpaths pass through the gaps between checkpoints", () => {
  assert.notDeepEqual(yardTrails(1), yardTrails(2));
  for (let seed = 0; seed < 100; seed++) for (const { points, half } of yardTrails(seed)) {
    for (let i = 1; i < points.length; i++) {
      const [x,z] = points[i-1], [u,v] = points[i];
      assert.ok(!blockedShot(x,z,u,v,"yard",half * .6), `blocked from ${x},${z} to ${u},${v}`);
    }
  }
});

test("the walking surface follows both triangles of each terrain cell", () => {
  for (let x = -174; x < 174; x += 6) for (let z = -174; z < 174; z += 6) {
    const y = (dx: number, dz: number) => yardHeight(x + dx, z + dz, 14);
    const middle = (y(2,0) + y(0,2)) / 4;
    assert.ok(Math.abs(y(.5,.5) - middle - y(0,0) / 2) < 1e-6);
    assert.ok(Math.abs(y(1.5,1.5) - middle - y(2,2) / 2) < 1e-6);
  }
});
