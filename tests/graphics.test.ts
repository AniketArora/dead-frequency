import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { graphics, graphicsControls, graphicsKeys, graphicsPreset, presets, setGraphicsControl, setGraphicsPreset } from "../src/graphics.ts";

test("presets round trip and custom upscalers survive invalid settings", () => {
  for (const [key, values] of Object.entries(presets)) {
    setGraphicsPreset(key);
    assert.equal(graphicsPreset(),key);
    for (const k of graphicsKeys) assert.ok(Object.hasOwn(graphicsControls[k].values, values[k]));
  }
  for (const mode of ["fsr", "fxaa", "temporal"]) {
    setGraphicsControl("aa",mode);
    setGraphicsControl("aa","unknown");
    assert.equal(graphics.aa,mode);
    assert.equal(graphicsPreset(),"custom");
  }
  setGraphicsPreset("balanced");
});

test("compressed terrain includes complete mip chains alongside the WebP fallback", () => {
  for (const name of ["asphalt","yard","dune","fog"]) {
    const path = "public/textures/runtime/" + name;
    const ktx = readFileSync(path+".ktx2");
    const webp = readFileSync(path+".webp");
    assert.equal(ktx.toString("ascii",1,7),"KTX 20");
    assert.equal(ktx.readUInt32LE(20),1024);
    assert.equal(ktx.readUInt32LE(24),1024);
    assert.equal(ktx.readUInt32LE(40),11);
    assert.equal(webp.toString("ascii",8,12),"WEBP");
  }
});
