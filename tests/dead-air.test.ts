import { insideAir, type Control } from "../src/sim/air-access";
import { EXPERIMENTS, WEAPONS } from "../src/data/weapons";
import { activeEvent, specialRound } from "../src/sim/dead-air";
import { drawRadar } from "../src/radar";
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultSave } from "../src/save";
import { finalStat } from "../src/math";
import { exitLab, terrainY, broadcast, endRun, pickStat, spawnEnemy, startRun, step, takeRoll, tryUseManual } from "../src/sim/game";
import { buyStation, roundSize, type AirStation } from "../src/sim/dead-air";
import "./seed";

const idle = { mx:0, mz:0, jump:false, slam:false, flex:false };
function run() {
  const save = defaultSave();
  const g = startRun({map:"yard", tier:1, charId:"scout", clock:1, seed:9, deadAir:true, save});
  function access(action:Control["action"] | "lift") {
    const it = g.interact.find(it=>it.kind==="control" && it.action===action || it.kind==="device" && it.system===action);
    assert.ok(it,action);
    g.px=it.x;
    g.pz=it.z;
    g.py=terrainY(g,it.x,it.z)+.05;
    tryUseManual(g,save);
  }
  function use(service: AirStation["service"]) {
    const it = g.interact.find(it => it.kind === "station" && it.service === service)!;
    g.px = it.x;
    g.pz = it.z;
    g.py = terrainY(g,it.x,it.z)+.05;
    tryUseManual(g, save);
    return it;
  }
  return {g, save, a:g.air!, use, access, tick:()=>step(g,idle,.05,save)};
}

test("Dead Air has finite waves beyond the stage clock and no Expedition loot",()=>{
  const {g,save,a,tick} = run();
  assert.equal(g.interact.filter(it=>it.kind==="station").length,1);
  assert.ok(g.interact.every(it=>it.kind==="station" || it.kind==="control"));
  g.stageT = 850;
  for (let i=0;i<500 && !a.rest;i++) {
    tick();
    for (const e of g.enemies) { e.x=1; e.z=1; }
    g.signal=100;
    broadcast(g,save);
  }
  assert.equal(g.kills,roundSize(1));
  assert.equal(g.gold,1400);
  assert.equal(g.phase,"stage");
  assert.ok(g.pickups.every(p=>p.kind==="power"));
  assert.equal(a.rest,15);
  tryUseManual(g,save);
  tick();
  assert.equal(a.round,2);
  assert.equal(a.pending,roundSize(2));
});

test("third-round stat choice freezes the break, then the tenth round requires a boss kill",()=>{
  const {g,a,tick,save} = run();
  a.round=9;
  a.pending=0;
  tick();
  assert.equal(g.overlay.kind,"stats");
  assert.equal(new Set(g.overlay.offers.map(o=>o.stat)).size,3);
  tick();
  assert.equal(a.rest,15);
  pickStat(g,0);
  for(let i=0;i<301;i++) tick();
  assert.equal(a.round,10);
  const boss=g.enemies.find(e=>e.boss)!;
  assert.equal(boss.kind,"stageboss");
  a.pending=0;
  tick();
  assert.equal(a.rest,0);
  boss.x=boss.z=boss.hp=1;
  g.signal=100;
  broadcast(g,save);
  tick();
  assert.equal(a.rest,15);
  assert.equal(g.gold,1500);
  assert.ok(!g.interact.some(it=>it.kind==="chest" || it.kind==="portal"));
  assert.ok(g.pickups.some(p=>p.kind==="power"));
});

test("spins charge once, relocate the box and allow duplicates and full-slot swaps",()=>{
  const {g,a,use,save} = run();
  const box=use("box");
  assert.equal(a.spins,0);
  const old=[box.x,box.z];
  a.movesIn=1;
  g.gold=960;
  use("box");
  assert.equal(g.gold,10);
  assert.notDeepEqual([box.x,box.z],old);
  const stored=JSON.parse(JSON.stringify(g));
  assert.equal(stored.overlay.kind,"roll");
  takeRoll(stored,1,save);
  assert.equal(stored.overlay.kind,"none");
  g.overlay={kind:"none"};
  g.powerT.surge=1;
  use("box");
  assert.equal(g.gold,0);
  assert.equal(a.spins,2);
  g.overlay={kind:"roll",id:"rocket",grade:2};
  takeRoll(g,1,save);
  const dmg=g.weapons[1].dmg;
  g.overlay={kind:"roll",id:"rocket",grade:0};
  takeRoll(g,2,save);
  assert.ok(g.weapons[1].dmg>dmg);
  g.overlay={kind:"roll",id:"bow",grade:1};
  takeRoll(g,2,save);
  assert.equal(g.weapons.length,2);
  takeRoll(g,0,save);
  assert.deepEqual(g.weapons.map(w=>w.id),["bow","rocket"]);
});

test("perks cap at four, reject duplicates, and amplification stops after three tiers",()=>{
  const {g,a,use,access}=run();
  g.gold=5750;
  for (const key of ["generator","breaker","barracks","roofs","lab"] as const) access(key);
  assert.equal(g.gold,0);
  assert.equal(g.interact.filter(i=>i.kind==="station").length,7);
  const hp=finalStat("maxHp",g.stats.maxHp);
  g.gold=100000;
  for(const i of [0,0,1,2,3,4]) {
    use(i);
    buyStation(g,0);
    g.overlay={kind:"none"};
  }
  assert.equal(finalStat("maxHp",g.stats.maxHp),hp*2);
  assert.deepEqual(a.perks,[0,1,2,3]);
  assert.equal(g.gold,88000);
  a.rest=15;
  access("lift");
  const dmg=g.weapons[0].dmg;
  for(let i=0;i<4;i++) {
    use("amp");
    buyStation(g,0);
  }
  assert.equal(g.gold,38000);
  assert.equal(g.weapons[0].amp,3);
  assert.equal(g.weapons[0].dmg,dmg*6);
});

test("elite kills drop no chests and shorter attempts preserve records",()=>{
  const {g,a,save}=run();
  spawnEnemy(g,"shambler",1,1,1,{elite:true});
  g.enemies[0].x=g.enemies[0].z=1;
  g.signal=100;
  broadcast(g,save);
  assert.equal(g.gold,250);
  assert.ok(!g.interact.some(it=>it.kind==="chest"));
  a.round=11;
  endRun(g,save);
  endRun(run().g,save);
  assert.equal(save.counters.airRound,11);
  assert.equal(save.counters.airKills,1);
});

function enterRound(number: number) {
  const state = run();
  state.a.round = number - 1;
  state.a.rest = .01;
  state.tick();
  return state;
}

test("special rounds repeat without replacing a Warden round",()=>{
  for (const [round,event] of [[5,"hunt"],[8,"blood"],[12,"lost"],[15,"blackout"],[18,"breach"]] as const) {
    const {g,a,tick}=enterRound(round);
    assert.equal(activeEvent(g),event);
    assert.equal(specialRound(round+20),event);
    g.enemies=[];
    a.pending=0;
    tick();
    assert.equal(activeEvent(g),undefined);
    assert.equal(a.experimentalSpins,1);
    tick();
    assert.equal(a.experimentalSpins,1);
  }
  for(const round of [10,20,30,40]) assert.equal(specialRound(round),undefined);
});

test("The Hunt sends a smaller fast pack and grants a full resupply",()=>{
  const {g,a,tick}=enterRound(5);
  assert.ok(a.pending < roundSize(4));
  for(let i=0;i<24;i++) tick();
  assert.ok(g.enemies.length && g.enemies.every(e=>e.kind==="ghoul" && e.speed>10));
  g.signal=0;
  g.hp=1;
  g.enemies=[];
  a.pending=0;
  tick();
  assert.equal(g.signal,100);
  assert.ok(g.shield>=25);
  assert.equal(g.hp,finalStat("maxHp",g.stats.maxHp));
});

test("Blood Moon doubles credits and ends before the next wave",()=>{
  const {g,a,save,tick}=enterRound(8);
  a.pending=0;
  spawnEnemy(g,"shambler",1,1,1);
  g.enemies[0].x=g.enemies[0].z=1;
  g.signal=100;
  broadcast(g,save);
  tick();
  assert.equal(g.gold,200);
  assert.equal(a.rest,15);
  a.rest=.01;
  tick();
  assert.equal(activeEvent(g),undefined);
});

test("Signal Lost blanks radar during combat and Breach releases four elites together",()=>{
  const {g,tick}=enterRound(12);
  for(let i=0;i<22;i++) tick();
  assert.ok(g.enemies.length && g.enemies.every(e=>e.flying && ["ghost","greater"].includes(e.kind)));
  const labels:string[]=[];
  drawRadar({setTransform(){},clearRect(){},save(){},restore(){},fillText(s:string){labels.push(s)}} as unknown as CanvasRenderingContext2D,g);
  assert.deepEqual(labels,["OFFLINE"]);
  const breach=enterRound(18);
  assert.equal(breach.g.enemies.filter(e=>e.elite).length,4);
  assert.equal(breach.a.pending,roundSize(18)-4);
});

test("experimental credits survive saves and are consumed only on paid spins",()=>{
  const {g,a,use,save}=run();
  a.experimentalSpins=2;
  use("box");
  assert.equal(a.experimentalSpins,2);
  assert.equal(EXPERIMENTS.length,6);
  assert.ok(EXPERIMENTS.every(e=>!WEAPONS.some(w=>w.id===e.id)));
  g.gold=950;
  use("box");
  assert.equal(a.experimentalSpins,1);
  const resumed=JSON.parse(JSON.stringify(g));
  assert.equal(resumed.overlay.grade,5);
  assert.ok(EXPERIMENTS.some(w=>w.id===resumed.overlay.id));
  takeRoll(resumed,1,save);
  assert.equal(resumed.weapons.length,2);
  assert.equal(resumed.air.experimentalSpins,1);
});

function experiment(id:string) {
  const state=run(), {g,save}=state;
  g.overlay={kind:"roll",id,grade:5};
  takeRoll(g,0,save);
  g.weapons[0].cd=0;
  const foe=(z:number,hp=1000)=>{
    spawnEnemy(g,"shambler",hp,1,0);
    const e=g.enemies.at(-1)!;
    e.x=0; e.z=z;
    return e;
  };
  return {...state,foe};
}

test("Singularity forms on the target and pulls nearby enemies inward",()=>{
  const {g,foe,tick}=experiment("singularity");
  foe(3);
  const far=foe(8);
  tick();
  assert.ok(g.zones.some(z=>z.kind==="hole" && z.z===3));
  assert.ok(far.z<8);
});

test("Thunderhead arcs through a line of enemies",()=>{
  const {g,foe,tick}=experiment("thunderhead");
  const targets=Array.from({length:8},(_,i)=>foe(2+i*2));
  tick();
  assert.ok(targets.every(e=>e.hp<1000));
  assert.ok(g.strikes.some(s=>s.shape==="arc"));
});

test("The Reaper cuts the same target on its outward and return paths",()=>{
  const {g,foe,tick}=experiment("reaper");
  const e=foe(4);
  tick();
  g.weapons[0].cd=10;
  for(let i=0;i<10;i++) tick();
  const after=e.hp;
  assert.ok(after<1000);
  for(let i=0;i<18;i++) tick();
  assert.ok(e.hp<after);
});

test("Patient Zero turns a hostile into an ally that can finish the wave",()=>{
  const {g,a,foe,tick}=experiment("patientZero");
  a.pending=0;
  foe(3);
  foe(5,1);
  tick();
  assert.ok(g.enemies.some(e=>e.ally));
  for(let i=0;i<12;i++) tick();
  assert.equal(g.kills,2);
  assert.equal(a.rest>0,true);
});

test("The Broadcaster shreds nearby enemies and clears hostile shots",()=>{
  const {g,foe,tick}=experiment("broadcaster");
  const near=foe(4), far=foe(18);
  g.bolts.push({x:3,z:0,vx:0,vz:0,dmg:1,life:2,from:"spitter"});
  tick();
  assert.equal(g.bolts.length,0);
  assert.ok(near.hp<1000 && far.hp===1000);
});

test("Event Horizon lifts nearby enemies temporarily and leaves bosses grounded",()=>{
  const {g,foe,tick}=experiment("horizon");
  const e=foe(4), boss=foe(7);
  boss.boss=true;
  tick();
  assert.ok(e.stunT>0 && e.airborne>0 && e.y>1.5);
  assert.equal(boss.airborne,0);
  for(let i=0;i<46;i++) tick();
  assert.ok(e.stunT<=0 && e.airborne<=0);
});

test("gates stop airborne movement, require credits and expand only the purchased side",()=>{
  const {g,a,access,save}=run();
  g.gold=999;
  access("barracks");
  assert.equal(g.gold,999);
  g.py=9;
  g.grounded=false;
  g.vx=20;
  step(g,{...idle,mx:1,slide:true},.05,save);
  assert.ok(g.px<=11.5);
  g.gold=1000;
  access("barracks");
  assert.equal(g.gold,0);
  assert.deepEqual(a.access?.open,["barracks"]);
  assert.ok(insideAir(g,25,0) && !insideAir(g,-25,0));
  assert.ok(!g.interact.some(it=>it.kind==="control" && it.action==="barracks"));
  step(g,{...idle,mx:1},.05,save);
  assert.ok(g.px>12);
});

test("power gates perks and lab access, while the box keeps relocating within the open yard",()=>{
  const {g,a,access,use}=run();
  g.gold=50000;
  for(let i=0;i<8;i++){
    a.movesIn=1;
    const box=use("box");
    assert.ok(insideAir(g,box.x,box.z));
    g.overlay={kind:"none"};
  }
  access("lab");
  assert.equal(g.gold,42400);
  access("generator");
  use(5);
  assert.equal(g.overlay.kind,"none");
  access("breaker");
  assert.ok(a.access?.powered);
  use(5);
  buyStation(g,0);
  assert.deepEqual(a.perks,[5]);
  access("lab");
  access("lift");
  assert.equal(g.inVault,false);
  access("roofs");
  const lines=()=>g.interact.filter(it=>it.kind==="device" && it.system==="line");
  assert.equal(lines().length,2);
  access("barracks");
  assert.equal(lines().length,6);
  assert.ok(insideAir(g,0,114));
});

test("containment seals the lab, awards one spin and restores the original break and surface",()=>{
  const {g,a,access,save,tick}=run();
  g.gold=5750;
  access("generator");
  access("breaker");
  access("lab");
  a.rest=7;
  access("lift");
  assert.ok(g.inVault);
  assert.ok(g.interact.every(it=>it.kind!=="chest"));
  tick();
  assert.equal(a.rest,7);
  access("chamber");
  assert.equal(g.gold,0);
  assert.equal(g.enemies.length,5);
  exitLab(g,save);
  assert.ok(g.inVault);
  const resumed=JSON.parse(JSON.stringify(g));
  for (const e of resumed.enemies) { e.hp=1; e.x=8; e.z=0; }
  resumed.signal=100;
  broadcast(resumed,save);
  step(resumed,idle,.05,save);
  assert.equal(resumed.air.access.chamber,"clear");
  assert.equal(resumed.air.experimentalSpins,1);
  exitLab(resumed,save);
  assert.equal(resumed.inVault,false);
  assert.equal(resumed.air.rest,7);
  assert.equal(resumed.pz,-26);
  assert.ok(resumed.interact.some((it:AirStation)=>it.service==="box"));
  tryUseManual(resumed,save);
  assert.ok(resumed.inVault);
  assert.ok(!resumed.interact.some((it:Control)=>it.action==="chamber"));
});
