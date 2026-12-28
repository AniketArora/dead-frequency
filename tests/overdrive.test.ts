import { test } from "node:test";
import assert from "node:assert/strict";
import { startRun, step } from "../src/sim/game.ts";
import { defaultSave } from "../src/save.ts";
import { boostPreview, overdrive } from "../src/sim/overdrive.ts";
import "./seed.ts";

test("the lower shared rank controls actual projectile damage and blast radius",()=>{
  for (const [weapon,tome,mult,size] of [[1,12,1,1],[3,2,1,1],[3,3,1.5,1.15],[6,9,2,1.3],[12,9,3,1.5],[12,12,4,1.75],[40,99,4,1.75]]) {
    const save=defaultSave();
    const g=startRun({map:"yard",tier:1,charId:"scout",save,seed:1,clock:1});
    g.stats.enemyAmount.mul=0;
    g.interact=[];
    const w=g.weapons[0];
    w.level=weapon;
    w.cd=0;
    g.tomes=[{id:"health",level:tome}];
    step(g,{mx:0,mz:0,jump:false,slam:false,flex:false},1/30,save);
    assert.equal(g.shots[0].dmg,w.dmg*mult);
    assert.equal(g.shots[0].explode,2.2*size);
    assert.equal(w.dmg,10);
  }
});

test("a second tome cannot grant a duplicate milestone",()=>{
  const g=startRun({map:"yard",tier:1,charId:"scout",save:defaultSave(),seed:2,clock:1});
  g.weapons[0].level=6;
  g.tomes=[{id:"size",level:5}];
  const offer={kind:"tome",id:"size",rarity:"rare"} as const;
  assert.equal(boostPreview(g,offer,6),"Overdrive ×2 damage");
  g.tomes.push({id:"damage",level:9});
  assert.equal(boostPreview(g,offer,6),"");
  assert.equal(overdrive(g,6).damage,2);
});
