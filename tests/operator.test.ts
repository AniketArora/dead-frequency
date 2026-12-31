import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AnimationMixer, Group, Mesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { fitOperator, Operator } from "../src/operator";
import { builds } from "../src/physique";
import { outfit, updateGear } from "../src/equipment";
import type { GameState } from "../src/sim/types";
import { CHARACTERS } from "../src/data/characters";
import { WEAPONS } from "../src/data/weapons";

Object.assign(globalThis, { self: globalThis, createImageBitmap: async () => ({}) });

for (const {id:name} of CHARACTERS) {
  test(name+" grip, muzzle and stance", async t => {
    const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync("public/models/runtime/trooper.glb")).buffer,"");
    const body = gltf.scene;
    const mixer = body.userData.mixer = new AnimationMixer(body);
    const clips = new Map(gltf.animations.map(c => [c.name,mixer.clipAction(c)]));
    const actions = ["idle-a","walk","jog","jump-2"].map(id=>clips.get(id)!);
    (clips.get("Idle") ?? clips.get("idle-subtle") ?? actions[0]).play();
    fitOperator(body,name);
    const face = body.getObjectByName("Face");
    assert.ok(face instanceof Mesh && face.parent === body.getObjectByName("Head"));
    const rig = new Operator(body);
    outfit(body,false,name);
    const player = new Group();
    player.add(body);
    const weapon = body.children.find(o=>o instanceof Mesh && o.userData.colt)!;
    const g = {realT:0,px:0,py:0,pz:0,yaw:0,grounded:true,enemies:[]} as unknown as GameState;
    let grip=0, slide=0, muzzleError=0, contacts=0;
    const dt=1/60;
    const planted = new Map<number,Vector3>();
    for (const {id} of WEAPONS) {
      g.weapons = [{id,level:6}] as GameState["weapons"];
      const armed = ["carbine","revolver","sniper","shotgun","bone","beam","fireball","rocket","cone"].includes(id);
      for (let frame=0;frame<(armed ? 180 : 1);frame++) {
        const mode = Math.min(3,Math.floor(frame/45));
        const speed = [0,3,7,5][mode];
        g.grounded = mode<3;
        g.py = g.grounded ? 0 : .8;
        g.realT+=dt;
        g.yaw+=.012;
        g.vx=Math.sin(g.yaw)*speed;
        g.vz=Math.cos(g.yaw)*speed;
        g.px+=g.vx*dt;
        g.pz+=g.vz*dt;
        player.position.set(g.px,g.py,g.pz);
        if(frame%15===0) g.primaryFire = {at:g.realT,yaw:g.yaw+frame*.038};
        rig.restore();
        if(frame%45===0) {
          mixer.stopAllAction();
          actions[mode].reset().play();
        }
        mixer.update(dt);
        const muzzle = updateGear(rig,g,dt);
        assert.equal(!!muzzle,armed);
        if(!muzzle) continue;
        if (g.primaryFire?.at === g.realT) {
          const direction = weapon.getWorldDirection(new Vector3());
          assert.ok(Math.abs(direction.x-Math.sin(g.primaryFire.yaw)) < .0001);
          assert.ok(Math.abs(direction.z-Math.cos(g.primaryFire.yaw)) < .0001);
        }
        const launcher = ["fireball","rocket","cone"].includes(id);
        const tip = weapon.localToWorld(new Vector3(0,launcher?.12:.093,launcher?.69:.7155));
        muzzleError=Math.max(muzzleError,tip.distanceTo(muzzle));
        for(const arm of [rig.right,rig.left]) {
          const socket=weapon.localToWorld(new Vector3(0,0,arm===rig.right?0:.18));
          grip=Math.max(grip,socket.distanceTo(arm.end.getWorldPosition(new Vector3())));
          const palm = arm.end.getWorldDirection(new Vector3());
          assert.ok(palm.dot(weapon.getWorldDirection(new Vector3())) > .9999);
        }
        for(const foot of rig.feet) if(foot.planted) {
          contacts++;
          const toe = foot.ankle.getWorldDirection(new Vector3());
          assert.ok(Math.abs(toe.y)<.001, "planted sole must be level");
          assert.ok(toe.dot(player.getWorldDirection(new Vector3()))>.98, "toes follow the hips");
          const ankle=foot.ankle.getWorldPosition(new Vector3());
          if (!planted.has(foot.side)) planted.set(foot.side,ankle);
          const start = planted.get(foot.side)!;
          slide=Math.max(slide,Math.hypot(ankle.x-start.x,ankle.z-start.z));
        } else planted.delete(foot.side);
      }
    }
    t.diagnostic(JSON.stringify({grip,slide,muzzleError,contacts}));
    assert.ok(contacts>100);
    assert.ok(grip<=builds[name].height*.02);
    assert.ok(slide<builds[name].height*.03);
    assert.ok(muzzleError<.0001);
  });
}
