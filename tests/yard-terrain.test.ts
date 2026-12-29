import assert from "node:assert/strict";
import { test } from "node:test";
import { blockedShot, blocks, convoy, stations, trees, yardHeight } from "../src/sim/yard.ts";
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

test("every convoy tyre sits on the road and the trucks clear adjacent buildings",()=>{
  for(const [x,z,yaw] of convoy) {
    const truck=blocks.find(b=>b.x===x && b.z===z)!;
    for(const other of blocks) {
      if(other===truck) continue;
      assert.ok(Math.abs(other.x-x)*2>=truck.width+other.width || Math.abs(other.z-z)*2>=truck.depth+other.depth,
        `truck at ${x},${z} intersects ${other.kind} at ${other.x},${other.z}`);
    }
    const c=Math.cos(yaw),s=Math.sin(yaw);
    for(const axle of [-2.59,1.18,2.48]) for(const side of [-1.02,1.02]){
      const tx=x+axle*c+side*s,tz=z-axle*s+side*c;
      assert.ok(Math.abs(yardHeight(tx,tz)-yardHeight(x,z))<.03);
      assert.ok(Math.abs(tx-x)<truck.width/2 && Math.abs(tz-z)<truck.depth/2);
    }
  }
});

test("the cooling plant service lane stays level and clear of trees", () => {
  for (const {x,z} of trees) assert.ok(Math.abs(x - 88) >= 10 || z <= -101 || z >= -40);
  for (const seed of [41, 42, 543595670]) {
    for (let z = -87; z <= -50; z++) for (let x = 83; x <= 93; x++) {
      assert.equal(yardHeight(x,z,seed), yardHeight(88,-70,seed));
    }
  }
});

test("the two Ground Zero exits stay clear through the blast berms", () => {
  for (const [side, z, crest] of [[-1,-96,-104],[1,-102,-94]]) {
    assert.equal(blockedShot(0,z,side*28,z,"yard",.8), false);
    for (const seed of [0,41,42,543595670]) {
      for (let x=0; x<=28; x++) {
        assert.equal(yardHeight(side*x,z,seed), yardHeight(0,z,seed));
      }
      assert.ok(yardHeight(side*14,crest,seed) > yardHeight(0,crest,seed)+3);
    }
  }
});
