import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { cloudMask } from "../src/clouds.ts";

test("the cloud panorama fades at the horizon, wraps in azimuth and meets at the pole", () => {
  const map = cloudMask();
  const { width, data } = map.image;
  assert.equal(map.wrapS, THREE.RepeatWrapping);
  assert.equal(map.wrapT, THREE.ClampToEdgeWrapping);
  assert.ok(data.subarray(0,width).every(value => value === 0));
  assert.ok(data.subarray(-width).every(value => value === data.at(-1)));
  assert.ok(data.some(value => value > 200));
  map.dispose();
});
