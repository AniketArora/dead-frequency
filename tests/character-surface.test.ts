import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { roundBody } from "../src/character-surface.ts";

Object.assign(globalThis, { self: globalThis, createImageBitmap: async () => ({}) });

for (const name of ["trooper", "zombie"]) {
  test(name + " curved mesh keeps original indices usable and skin weights normalized", async () => {
    const bytes = readFileSync("public/models/runtime/"+name+".glb");
    const {scene} = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,"");
    const body = scene.getObjectByProperty("isSkinnedMesh",true) as SkinnedMesh;
    const source = body.geometry;
    const refined = roundBody(source);
    const {position,skinWeight,skinIndex,normal} = refined.attributes;
    assert.equal(refined.index!.count,4*source.index!.count);
    const point = new Vector3();
    for(let i=0;i<position.count;i++) {
      if(i<source.attributes.position.count) {
        assert.ok(point.fromBufferAttribute(position,i).equals(new Vector3().fromBufferAttribute(source.attributes.position,i)));
      }
      let total=0;
      for(let j=0;j<4;j++) {
        assert.ok(skinIndex.getComponent(i,j)<body.skeleton.bones.length);
        total+=skinWeight.getComponent(i,j);
      }
      assert.ok(Math.abs(total-1)<.005);
      assert.ok(Number.isFinite(point.fromBufferAttribute(normal,i).lengthSq()));
    }
  });
}
