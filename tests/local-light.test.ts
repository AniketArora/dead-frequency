import assert from "node:assert/strict";
import test from "node:test";
import { Color } from "three";
import { floorBounce } from "../src/local-light";

test("the gate returns amber light symmetrically and fades beyond the lamps", () => {
  const sample = new Color();
  const left = floorBounce(sample, false, -3.9, 10.1).clone();
  assert.ok(left.r > left.g && left.g > left.b);
  assert.deepEqual(floorBounce(sample, false, 3.9, 10.1), left);
  assert.deepEqual(floorBounce(sample, false, 0, 40), new Color(0));
});

test("entering the lab replaces the gate light with the vat light", () => {
  const sample = new Color();
  floorBounce(sample, false, -3.1, 8.4);
  assert.ok(sample.r > sample.b);
  floorBounce(sample, true, -3.1, 8.4);
  assert.ok(sample.b > sample.r && sample.g > sample.r);
});
