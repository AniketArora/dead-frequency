import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { bodyOf, bulkOf, CORE, GAITS, KIT, VARIANTS, wraithLight } from "../src/assets.ts";
import { BUILT, walker, wraith } from "../src/bodies.ts";
import { samplePoses, WEAR } from "../src/crowd.ts";
import { MAPS, STAGE_EVENTS, SWARM_GHOSTS } from "../src/data/maps.ts";
import { GEAR, outfitOf, OUTFITS, type OutfitId } from "../src/outfits.ts";

/** The common dead's joints, with a plain block for a skin. */
function rig(): THREE.Group {
  const body = new THREE.Group();
  const joints = ["Hips", "Chest", "Neck", "Head", "Body"];
  for (const side of ["Left", "Right"]) for (const part of ["UpperArm", "LowerArm", "Hand", "UpperLeg", "LowerLeg", "Foot"]) joints.push(side + part);
  for (const [i, name] of joints.entries()) {
    const joint = new THREE.Object3D();
    joint.name = name;
    joint.position.y = .2 + i % 5 * .3;
    body.add(joint);
  }
  body.add(new THREE.Mesh(new THREE.BoxGeometry(.4, 1.8, .3), new THREE.MeshStandardMaterial()));
  body.userData = { fit: 1, clips: [] };
  return body;
}

test("every enemy a map can send has its body loaded there", () => {
  for (const { id, enemies, miniboss } of MAPS) {
    const loaded = new Set([...[...CORE, ...KIT[id].models].filter((name) => GAITS[name]), ...VARIANTS[id]]);
    const swarms = STAGE_EVENTS[id].flat().flatMap((event) => event.kind === "swarm" ? [event.enemy] : []);
    for (const kind of [...enemies.map((e) => e.id), ...miniboss, ...swarms, ...SWARM_GHOSTS.map((e) => e.id), "challenge", "grave"]) {
      const body = bodyOf(kind, id);
      assert.ok(loaded.has(body), `${kind} on ${id} wants a ${body}, which that map never loads`);
    }
  }
});

test("a map only asks for bodies the game knows how to build", () => {
  for (const [map, names] of Object.entries(VARIANTS)) for (const name of names) assert.ok(BUILT[name], `${name} on ${map}`);
});

// They share one body, and the last of them hits three times as hard as the first.
test("a deadlier wraith stands larger and glows in a colour of its own", () => {
  const ids = SWARM_GHOSTS.map(({ id }) => id);
  for (let i = 1; i < ids.length; i++) assert.ok(bulkOf(ids[i]) > bulkOf(ids[i - 1]), `${ids[i]} is no larger than ${ids[i - 1]}`);
  assert.equal(new Set(ids.map(wraithLight)).size, ids.length);
});

// One part without an index or texture coordinates fails the whole merge, and the map then never loads.
test("every built body bakes into a single mesh and leaves the rig as it was", () => {
  const still = new THREE.AnimationClip("still", 1, []);
  for (const [name, build] of Object.entries({ ...BUILT, ghost: wraith, zombie: walker })) {
    const body = rig(), before = body.getObjectsByProperty("isMesh", true).length;
    const crowd = build(new THREE.Group(), body, still);
    crowd.begin();
    crowd.add(0, 0, 0, 0, 1, new THREE.Color(), 0, 1, true, false);
    crowd.end();
    assert.equal(crowd.count, 1, name);
    assert.equal(body.getObjectsByProperty("isMesh", true).length, before, `${name} left parts on the shared rig`);
  }
});

const names = Object.keys(OUTFITS) as OutfitId[];
const worn = (kind: string, map: string, ids = 200) => new Set(Array.from({ length: ids }, (_, id) => names[outfitOf(kind, map, id)]));

test("the common dead are a mixed crowd, and each keeps its clothes for life", () => {
  for (const { id: map } of MAPS) {
    assert.ok(worn("shambler", map).size >= 3, `${map} dresses its dead alike`);
    for (let id = 0; id < 200; id++) {
      const run = [0, 1, 2, 3].map((n) => outfitOf("shambler", map, id + n));
      assert.equal(outfitOf("shambler", map, id), run[0]);
      // Enemies that rise together have ids in a row, and must not come out as twins.
      assert.ok(new Set(run).size > 1, `${map} sends four alike from ${id}`);
    }
  }
});

test("an enemy that behaves differently is never dressed as a common one", () => {
  for (const { id: map } of MAPS) {
    const common = worn("shambler", map);
    for (const kind of ["runner", "ghoul", "bloater", "husk", "brute", "tank", "spitter"]) {
      const own = worn(kind, map);
      assert.equal(own.size, 1, `${kind} has no fixed look`);
      assert.ok(!common.has([...own][0]), `${kind} on ${map} looks like everyone else`);
    }
  }
});

test("one number carries an enemy's outfit and its pose without mixing them", () => {
  const parent = new THREE.Group(), crowd = walker(parent, rig(), new THREE.AnimationClip("still", 1, []));
  const near = parent.children[0] as THREE.InstancedMesh, walk = near.geometry.attributes.walk;
  crowd.begin();
  const wanted: [number, number][] = [];
  for (let wear = 0; wear < names.length; wear++) for (const [action, progress] of [[0, 0], [2, .5], [3, 1]]) {
    crowd.add(0, 0, 0, 0, 1, new THREE.Color(), 0, 0, true, false, 0, 1, action, progress, wear);
    wanted.push([wear, action * 24 + progress * 23]);
  }
  crowd.end();
  for (const [i, [wear, pose]] of wanted.entries()) {
    const packed = walk.getW(i);
    assert.equal(Math.floor(packed / WEAR), wear);
    assert.ok(Math.abs(packed % WEAR - pose) < .01, `outfit ${wear} moved the pose to ${packed % WEAR}, not ${pose}`);
  }
});

test("the walker carries every piece of headgear an outfit calls for", () => {
  const parent = new THREE.Group();
  walker(parent, rig(), new THREE.AnimationClip("still", 1, []));
  const { uv } = (parent.children[0] as THREE.InstancedMesh).geometry.attributes;
  const carried = new Set(Array.from({ length: uv.count }, (_, i) => -uv.getX(i) - 1));
  for (const [name, look] of Object.entries(OUTFITS)) {
    if ("gear" in look) assert.ok(carried.has(GEAR[look.gear]), `${name} wants a ${look.gear} the walker does not have`);
  }
});

test("walker mutations change the silhouette and shed small fittings at distance", () => {
  const parent = new THREE.Group();
  const crowd = walker(parent, rig(), new THREE.AnimationClip("still",1,[]), new Uint16Array([0,1,2]));
  const [near, far] = parent.children as THREE.InstancedMesh[];
  crowd.begin();
  const widths=new Set<number>(), heights=new Set<number>();
  const matrix=new THREE.Matrix4();
  for(const [i] of Object.keys(OUTFITS).entries()){
    crowd.add(0,0,0,0,1,new THREE.Color(),0,i,true,false,0,1,0,0,i);
    near.getMatrixAt(i,matrix);
    widths.add(matrix.elements[0]);
    heights.add(matrix.elements[5]);
  }
  crowd.end();
  assert.ok(widths.size>=8 && heights.size>=8);
  assert.ok(far.geometry.index!.count<near.geometry.index!.count*.8);
});

test("walker batches submit only the gear worn in that pass and reuse unchanged indices", () => {
  const parent = new THREE.Group();
  const crowd = walker(parent, rig(), new THREE.AnimationClip("still", 1, []), new Uint16Array([0,1,2]));
  const [near, far, faded, shadow] = parent.children as THREE.InstancedMesh[];
  function gear(mesh: THREE.InstancedMesh) {
    const {index, attributes, drawRange} = mesh.geometry;
    const pieces = new Set<number>();
    assert.ok(drawRange.count > 0 && drawRange.count <= index!.count);
    for (let i=0; i<drawRange.count; i++) {
      const id = -1-attributes.uv.getX(index!.getX(i));
      if (id > 0) pieces.add(id);
    }
    return pieces;
  }
  function add(name: OutfitId, detailed = true, fades = false, casts = false) {
    crowd.add(0,0,0,0,1,new THREE.Color(),0,1,detailed,fades,0,1,0,0,names.indexOf(name),casts);
  }
  crowd.begin();
  add("infantry", true, false, true);
  add("docker");
  add("runner", false);
  add("ghoul", true, true);
  crowd.end();
  assert.deepEqual(gear(near), new Set([GEAR.helmet, GEAR.hardhat]));
  assert.deepEqual(gear(far), new Set([GEAR.hood]));
  assert.deepEqual(gear(faded), new Set([GEAR.ribs]));
  assert.deepEqual(gear(shadow), new Set([GEAR.helmet]));
  const index = near.geometry.index!;
  assert.notEqual(index.usage, THREE.DynamicDrawUsage);
  index.clearUpdateRanges();
  const version = index.version;
  crowd.begin();
  add("docker");
  add("infantry");
  crowd.end();
  assert.equal(index.version, version);
  assert.equal(index.updateRanges.length, 0);
  assert.equal(shadow.visible, false);
  crowd.begin();
  add("runner");
  crowd.end();
  assert.deepEqual(gear(near), new Set([GEAR.hood]));
  assert.ok(index.version > version);
  const [range] = index.updateRanges;
  assert.ok(range.start > 0);
  assert.equal(range.start + range.count, near.geometry.drawRange.count);
});

test("the filtered animation atlas wraps each clip independently and keeps the feet grounded", () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1,2,1));
  const clips = [0,5].map(x => new THREE.AnimationClip(String(x), 1, [
    new THREE.NumberKeyframeTrack(".position[x]", [0,1], [x,x+1]),
  ]));
  const poses = samplePoses(mesh,[mesh],clips);
  assert.equal(poses.type, THREE.HalfFloatType);
  assert.equal(poses.minFilter, THREE.LinearFilter);
  assert.equal(poses.magFilter, THREE.LinearFilter);
  const {width,height,data} = poses.image;
  assert.equal(height,100);
  const row = (n: number) => data.slice(n*width*4,(n+1)*width*4);
  for (const first of [0,25,50,75]) assert.deepEqual(row(first),row(first+24));
  const read = THREE.DataUtils.fromHalfFloat;
  assert.equal(read(row(25)[0])-read(row(0)[0]),5);
  assert.equal(read(row(12)[0])-read(row(0)[0]),.5);
  const feet = Array.from({length:width},(_,i) => read(row(0)[4*i+1]));
  assert.equal(Math.min(...feet),0);
  assert.equal(Math.max(...feet),2);
  assert.equal(read(row(50)[0]),1);
  poses.dispose();
});

test("large walkers keep interpolated poses and normals across atlas pages", () => {
  const geo=new THREE.BufferGeometry();
  const p=new THREE.Float32BufferAttribute(new Float32Array(8193*3),3);
  const n=p.clone();
  p.setXYZ(4097,3,7,-4);
  n.setXYZ(4097,0,0,-1);
  geo.setAttribute("position",p);
  geo.setAttribute("normal",n);
  const mesh=new THREE.Mesh(geo);
  const clip=new THREE.AnimationClip("step",1,[new THREE.NumberKeyframeTrack(".position[x]",[0,1],[0,2])]);
  const poses=samplePoses(mesh,[mesh],[clip]);
  const {width,height,data}=poses.image;
  assert.equal(width,4097);
  assert.equal(height,100);
  const read=(row:number,k:number)=>THREE.DataUtils.fromHalfFloat(data[row*width*4+k]);
  assert.equal(read(25,0),3);
  assert.equal(read(25,1),7);
  assert.equal(read(37,0),4);
  assert.equal(read(49,0),3);
  assert.equal(read(75,2),-1);
  assert.equal(read(99,2),-1);
  poses.dispose();
});

test("distant walkers stay animated without drawing accessory triangles", () => {
  const parent = new THREE.Group();
  const crowd = walker(parent, rig(), new THREE.AnimationClip("still",1,[]), new Uint16Array([0,1,2]));
  crowd.begin();
  crowd.add(1,0,20,0,1,new THREE.Color(),.4,1,false,false,0,1,0,undefined,0,false,0,0,true);
  crowd.end();
  const visible = parent.children.filter(m=>m.visible) as THREE.InstancedMesh[];
  assert.equal(visible.length,1);
  assert.equal(visible[0].geometry.index!.count,3);
  assert.ok(visible[0].geometry.attributes.walk.getW(0)>0);
  assert.equal(crowd.count,1);
});
