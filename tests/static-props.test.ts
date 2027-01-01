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
  batch.instanceMatrix.clearUpdateRanges();
  const version = batch.instanceMatrix.version;
  props.update();
  assert.equal(batch.instanceMatrix.version, version);
  assert.ok(!sources[1].layers.isEnabled(0) && lamp.layers.isEnabled(0));
  sources[0].visible = false;
  sources[1].material = solid.clone();
  assert.deepEqual(positions(), [3]);
  assert.deepEqual(batch.instanceMatrix.updateRanges, [{ start: 0, count: 16 }]);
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

test("a tree switches batches only after crossing the near and far thresholds", () => {
  const props = new StaticProps(), world = new THREE.Group();
  const geometry = new THREE.BoxGeometry(), far = new THREE.ConeGeometry(), material = new THREE.MeshBasicMaterial();
  for (const x of [0, 100]) {
    const tree = props.add(new THREE.Mesh(geometry,material));
    tree.userData.distant = far;
    tree.position.x = x;
    tree.updateMatrix();
  }
  props.build(world);
  const counts = (x: number) => {
    props.update(new THREE.Vector3(x,0,0));
    return world.children.map(mesh => (mesh as THREE.InstancedMesh).count);
  };
  assert.deepEqual(counts(0), [1,1]);
  assert.deepEqual(counts(49), [1,1]);
  assert.deepEqual(counts(52), [0,2]);
  assert.deepEqual(counts(48), [0,2]);
  assert.deepEqual(counts(43), [1,1]);
  props.clear();
});

test("under load, props switch to distant geometry sooner and can recover", () => {
  const props = new StaticProps(), world = new THREE.Group();
  const geometry = new THREE.BoxGeometry(), far = new THREE.ConeGeometry(), material = new THREE.MeshBasicMaterial();
  for (const x of [18, 38]) {
    const source = props.add(new THREE.Mesh(geometry, material));
    source.position.x = x;
    source.userData.distant = far;
  }
  props.build(world);
  const counts = (lean: boolean) => {
    props.update(new THREE.Vector3(), lean);
    return world.children.map(mesh => (mesh as THREE.InstancedMesh).count);
  };
  assert.deepEqual(counts(false), [2, 0]);
  assert.deepEqual(counts(true), [1, 1]);
  assert.deepEqual(counts(false), [2, 0]);
  props.clear();
});
