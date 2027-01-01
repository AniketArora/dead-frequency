import {test} from "node:test";
import assert from "node:assert/strict";
import {defaultSave,hasUnlock} from "../src/save.ts";
import {exitLab,startRun,pickOffer,step,tryUseManual,terrainY,spawnEnemy,useTarget,floorY} from "../src/sim/game.ts";
import {hiddenArmory,remainingFuses,zips} from "../src/sim/expedition.ts";
import type {Device} from "../src/sim/expedition.ts";
import {townLots} from "../src/sim/town.ts";
import {fieldHint} from "../src/hints.ts";
import "./seed.ts";

function yard(){
  const save=defaultSave();
  const g=startRun({authored:true,map:"yard",tier:1,charId:"scout",save,seed:1,clock:1});
  g.stats.enemyAmount.mul=0;
  g.weapons=[];
  g.interact=g.interact.filter(it=>it.kind==="device");
  function press(system:Device["system"]|"cryptexit"){
    const it=g.interact.find(row=>row.kind==="device"?row.system===system && !row.used:row.kind===system)!;
    g.px=it.x;g.pz=it.z;g.py=terrainY(g,it.x,it.z)+.05;
    tryUseManual(g,save);
  }
  function advance(frames:number,slide=false){
    for(let i=0;i<frames;i++) step(g,{mx:slide?1:0,mz:0,slide,jump:false,slam:false,flex:false},1/60,save);
  }
  return {g,save,press,advance};
}

test("both breakers power the lab, stash the guard and preserve loot on return",()=>{
  const {g,save,press,advance}=yard();
  press("fuse");press("lift");
  assert.equal(g.inVault,false);
  assert.equal(remainingFuses(g).length,1);
  press("fuse");
  assert.ok(g.enemies.some(e=>e.miniboss));
  press("lift");
  assert.ok(g.inVault);
  assert.equal(g.enemies.length,0);
  assert.equal(g.interact.filter(i=>i.kind==="chest").length,2);
  g.gold=19;press("cache");
  assert.ok(!hasUnlock(save,"wep:beam"));
  g.gold=20;press("cache");
  assert.ok(hasUnlock(save,"wep:beam"));
  assert.deepEqual(g.weapons.map(w=>w.id),["beam"]);
  assert.equal(g.gold,0);
  press("cryptexit");
  assert.deepEqual([g.px,g.pz],[0,-26]);
  press("lift");
  assert.equal(g.interact.filter(i=>i.kind==="chest").length,3);
  assert.ok(!g.interact.some(i=>i.kind==="device"));
  g.swarmWait=.01;advance(2);
  assert.ok(!g.inVault && !g.interact.some(i=>i.kind==="portal"));
});

test("cable crosses the north sector and launch pad supports one directional dash",()=>{
  const {g,press,advance}=yard();
  press("line");
  const start=g.py;
  advance(1);
  assert.ok(g.py>start && g.py-start<.1);
  advance(84);
  assert.ok(g.pz>72 && g.pz<80 && g.py>terrainY(g,0,g.pz)+2);
  advance(110);
  assert.ok(!g.riding && g.grounded && g.pz===114);
  const hp=g.hp;
  press("launch");advance(28);
  assert.ok(g.py-terrainY(g,g.px,g.pz)>6);
  advance(1,true);
  assert.ok(g.airDash && g.vx>=21);
  advance(160);
  assert.ok(!g.airDash && g.grounded && g.hp===hp);
});

test("command roof holds the player and walking off it starts a fall",()=>{
  const {g,advance}=yard();
  const b=townLots.find(l=>l.name==="COMMAND")!;
  g.px=b.x;g.pz=b.z;g.py=terrainY(g,b.x,b.z)+b.roof+.1;
  g.grounded=false;g.vy=-2;
  advance(10);
  assert.ok(g.grounded && g.py>b.roof-.1);
  g.px=b.x+b.width/2-.04;
  g.vx=9;
  advance(1);
  assert.ok(!g.grounded && g.py>b.roof-.1);
});

test("fuel is destroyed and the electric trap stuns a nearby enemy",()=>{
  const {g,press}=yard();
  spawnEnemy(g,"shambler",500,1,1,{});
  const e=g.enemies[0];
  Object.assign(e,{x:0,z:18});
  press("coil");
  assert.ok(e.stunT>0);
  const hp=e.hp;
  Object.assign(e,{x:5,z:6});
  press("fuel");
  assert.ok(e.hp<hp && !g.interact.some(i=>i.kind==="device" && i.system==="fuel" && i.x===5));
});

test("the diner footbridge carries a player up to the clinic with street clearance below",()=>{
  const {g,save}=yard();
  g.px=-89;g.pz=32;g.py=3.7;g.grounded=true;
  const input={mx:1,mz:0,jump:false,slam:false,flex:false};
  for(let i=0;i<240 && g.px< -70;i++){
    step(g,input,1/60,save);
    assert.ok(g.grounded && g.py>=3.64,`lost footing at ${g.px},${g.py}`);
  }
  assert.ok(g.px>=-70 && g.py>=6.5);
  g.px=-78;g.pz=31;g.py=.05;
  for(let i=0;i<20;i++) step(g,{...input,mx:0,mz:1},1/60,save);
  assert.ok(g.py<.1 && g.pz>32);
});

test("the footbridge cannot operate a breaker or open a case on the road below",()=>{
  const {g,save,advance}=yard();
  const fuse:Device={kind:"device",system:"fuse",x:-78,z:32,used:false};
  g.interact=[fuse,{kind:"chest",x:-78,z:32,free:true}];
  g.px=-78;g.pz=32;g.py=7;g.grounded=true;
  g.py=floorY(g,g.px,g.pz)+.05;
  assert.equal(useTarget(g),null);
  assert.doesNotMatch(fieldHint(g,save,true),/FREE CHEST|Connect lab/);
  tryUseManual(g,save);
  advance(3);
  assert.equal(fuse.used,false);
  assert.equal(g.chestsOpened,0);
  g.py=.05;
  assert.equal(useTarget(g),fuse);
  tryUseManual(g,save);
  assert.equal(fuse.used,true);
  advance(1);
  assert.equal(g.chestsOpened,0);
  tryUseManual(g,save);
  assert.equal(g.chestsOpened,1);
});

test("return cable and early release do not activate ground loot",()=>{
  const {g,save,advance}=yard();
  g.px=0;g.pz=114;g.py=terrainY(g,0,114)+.05;
  g.interact.push({kind:"chest",free:true,x:0,z:114});
  tryUseManual(g,save);
  advance(40);
  assert.ok(g.pz<110 && g.riding);
  assert.equal(g.chestsOpened,0);
  assert.match(fieldHint(g,save,true),/release/);
  step(g,{mx:0,mz:0,slide:false,jump:true,slam:false,flex:false},1/60,save);
  assert.equal(g.riding,undefined);
  advance(90);
  assert.ok(g.grounded && g.pz>34);
});

test("the next Yard stage has fresh lab supplies and a new pair of breakers",()=>{
  const {g,save,press,advance}=yard();
  g.tier=2;
  press("fuse");press("fuse");press("lift");
  g.interact=g.interact.filter(it=>it.kind==="cryptexit");
  press("cryptexit");
  g.phase="swarm";
  g.interact=[{kind:"portal",x:g.px,z:g.pz}];
  advance(1);
  assert.equal(g.stage,2);
  assert.equal(g.vaultOpened,false);
  assert.equal(remainingFuses(g).length,2);
  press("fuse");press("fuse");press("lift");
  assert.equal(g.interact.filter(it=>it.kind==="chest").length,2);
});


test("the lab unlocks Link Beam without replacing a full loadout",()=>{
  const {g,save,press}=yard();
  for(const id of ["bow","shotgun"]) {
    g.overlay={kind:"level",offers:[{kind:"newWeapon",id,rarity:"common"}]};
    pickOffer(g,0,save);
  }
  press("fuse");press("fuse");press("lift");
  g.gold=20;
  press("cache");
  assert.ok(hasUnlock(save,"wep:beam"));
  assert.deepEqual(g.weapons.map(w=>w.id),["bow","shotgun"]);
});

test("breaching both hatches links the powered lab to both districts without duplicating drops",()=>{
  const {g,save,press}=yard();
  press("breach");press("tunnel");
  assert.ok(!g.inVault);
  press("breach");
  press("fuse");press("fuse");press("lift");
  assert.ok(g.inVault);
  const gates=g.interact.filter(it=>it.kind==="cryptexit");
  assert.equal(gates.length,3);
  const forest=gates.find(it=>it.destination?.name==="Dead Forest")!;
  g.px=forest.x;g.pz=forest.z;
  tryUseManual(g,save);
  assert.deepEqual([g.px,g.pz],[-88,75]);
  assert.ok(g.enemies.some(e=>e.miniboss));
  assert.equal(g.interact.filter(it=>it.kind==="chest").length,2);
  press("tunnel");
  assert.ok(g.inVault);
  assert.ok(g.interact.some(it=>it.kind==="cryptexit" && it.destination?.name==="Checkpoint"));
  press("cryptexit");
  assert.deepEqual([g.px,g.pz],[-88,75]);
  assert.equal(g.interact.filter(it=>it.kind==="chest").length,2);
});

test("tower zip lines carry a player across the compound",()=>{
  const {g,save,advance}=yard();
  const zip=zips[2];
  g.px=zip.ax;g.pz=zip.az;g.py=terrainY(g,zip.ax,zip.az)+.05;
  tryUseManual(g,save);
  assert.ok(g.riding);
  advance(20);
  assert.ok(g.py>terrainY(g,g.px,g.pz)+2);
  advance(180);
  assert.ok(!g.riding && g.grounded);
  assert.ok(Math.hypot(g.px-zip.bx,g.pz-zip.bz)<1.6);
});

test("each run hides one free armory cache behind the western compound",()=>{
  const save=defaultSave();
  const spots=new Set<string>();
  for (const seed of [1,2,3]) {
    const g=startRun({map:"yard",tier:1,charId:"scout",save,seed,clock:1});
    const cache=hiddenArmory(g.seed+g.stage);
    const chest=g.interact.find(it=>it.kind==="chest" && it.free && it.x===cache.x && it.z===cache.z);
    assert.ok(chest);
    spots.add(`${cache.x},${cache.z}`);
  }
  assert.equal(spots.size,3);
});

test("the supply roof can be reached from the crate stairs",()=>{
  const {g,advance}=yard();
  g.px=-61.4;g.pz=9.4;g.py=terrainY(g,-61.4,9.4)+1.2;g.grounded=true;
  advance(4);
  assert.ok(g.grounded && g.py>1);
  g.px=-68;g.pz=13;g.py=terrainY(g,-68,13)+3.7;g.grounded=false;g.vy=-1;
  advance(12);
  assert.ok(g.grounded && g.py>3.4);
});

test("the timed breach opens one service hatch once",()=>{
  const {g,advance}=yard();
  g.stageT=179.98;
  advance(1);
  assert.equal(g.interact.filter(it=>it.kind==="chest").length,0);
  advance(6);
  assert.equal(g.interact.filter(it=>it.kind==="device" && it.system==="tunnel").length,1);
  assert.equal(g.interact.filter(it=>it.kind==="chest").length,1);
});

test("service hatches and their reward spots stay clear of station and random loot",()=>{
  for (const seed of [1,2,3,7,71,543595670]) {
    const g=startRun({map:"yard",tier:1,charId:"scout",save:defaultSave(),seed,clock:1});
    const hatches=g.interact.filter(it=>it.kind==="device" && it.system==="breach");
    assert.equal(hatches.length,2);
    for(const hatch of hatches) for(const x of [hatch.x,hatch.x+3]){
      for(const it of g.interact) if(it!==hatch) assert.ok(Math.hypot(it.x-x,it.z-hatch.z)>2.8,seed+" "+it.kind);
    }
  }
});

test("lab doors stay usable when walking all the way to the wall",()=>{
  for (const [mx,mz] of [[0,-1],[-1,0],[1,0]]) {
    const {g,save,press}=yard();
    press("breach");press("breach");press("fuse");press("fuse");press("lift");
    const gate=g.interact.find(it=>it.kind==="cryptexit" && Math.sign(it.x)===mx);
    assert.ok(gate?.kind==="cryptexit");
    for(let i=0;i<240;i++) step(g,{mx,mz,jump:false,slam:false,flex:false},1/60,save);
    assert.equal(Math.max(Math.abs(g.px),Math.abs(g.pz)),15);
    assert.equal(useTarget(g),gate);
    tryUseManual(g,save);
    assert.equal(g.inVault,false);
    assert.deepEqual([g.px,g.pz],[gate.destination?.x??0,gate.destination?.z??-26]);
  }
});

test("Exit lab returns to the original entrance from the cache and preserves unopened loot",()=>{
  const {g,save,press}=yard();
  press("fuse");press("fuse");press("lift");
  const loot=g.interact.filter(it=>it.kind!=="cryptexit");
  g.pz=12;
  g.overlay={kind:"pause"};
  exitLab(g,save);
  assert.ok(g.inVault);
  g.overlay={kind:"none"};
  exitLab(g,save);
  assert.equal(g.inVault,false);
  assert.deepEqual([g.px,g.pz],[0,-26]);
  press("lift");
  assert.deepEqual(g.interact.filter(it=>it.kind!=="cryptexit"),loot);
});
