import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { StaticProps } from "../src/static-props.ts";

test("static batches follow culling and leave faded props and child lights independent", () => {
  const props = new StaticProps(), world = new THREE.Group();
  const geometry = new THREE.BoxGeometry(), solid = new THREE.MeshBasicMaterial();
  const sources = [1, 2, 3].map(x => {
    const source = props.add(new THREE.Mesh(geometry, solid));
    source.position.x = x;
    source.updateMatrix();
    return source;
  });
  const lamp = new THREE.Sprite();
  sources[1].add(lamp);
  props.build(world);
  const batch = world.children[0] as THREE.InstancedMesh;
  const positions = () => {
    props.update();
    return Array.from({ length: batch.count }, (_, i) => {
      const matrix = new THREE.Matrix4();
      batch.getMatrixAt(i, matrix);
      return matrix.elements[12];
    });
  };
  assert.deepEqual(positions(), [1, 2, 3]);
  const version = batch.instanceMatrix.version;
  props.update();
  assert.equal(batch.instanceMatrix.version, version);
  assert.ok(!sources[1].layers.isEnabled(0) && lamp.layers.isEnabled(0));
  sources[0].visible = false;
  sources[1].material = solid.clone();
  assert.deepEqual(positions(), [3]);
  assert.ok(sources[1].layers.isEnabled(0));
  sources[1].material = solid;
  assert.deepEqual(positions(), [2, 3]);
  sources.forEach(source => source.visible = false);
  assert.deepEqual(positions(), []);
  assert.equal(batch.visible, false);
  sources[2].visible = true;
  assert.deepEqual(positions(), [3]);
  assert.equal(batch.visible, true);
  let disposed = false;
  batch.addEventListener("dispose", () => disposed = true);
  props.clear();
  assert.ok(disposed);
});
