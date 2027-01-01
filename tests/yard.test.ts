import assert from "node:assert/strict";
import { test } from "node:test";
import { arenaRadius, serviceRoad, stations, blockedShot, obstructed, blocks, layoutYard } from "../src/sim/yard.ts";
import { startRun, step, tryUse, closeOverlay } from "../src/sim/game.ts";
import { defaultSave, purchaseSlot, slotUpgrade } from "../src/save.ts";
import { ITEMS, ITEM_BY_ID } from "../src/data/items.ts";
import { describeItem } from "../src/item-details.ts";
import "./seed.ts";

test("the road gates allow shots through while concrete and freight stop them", () => {
  layoutYard(0); // The authored cover, whatever run came before.
  assert.equal(blockedShot(0,0,0,30),false);
  assert.equal(blockedShot(0,0,30,0),false);
  assert.equal(blockedShot(7,8,7,16),true);
  assert.equal(blockedShot(26,12,26,2),true);
  assert.equal(blockedShot(7,8,7,9),false);
  assert.equal(blockedShot(7,8,7,10),true);
});

test("yard objectives and loot stay accessible across random layouts", () => {
  for (let seed=1;seed<=30;seed++) {
    const g = startRun({map:"yard",tier:1,charId:"scout",clock:1,save:defaultSave(),seed});
    for (const it of g.interact) assert.ok(!obstructed(it.x,it.z,.5), JSON.stringify(it));
  }
});

test("every item explains its effect, including tradeoffs and stacked totals", () => {
  for (const item of ITEMS) {
    const line = describeItem(item);
    assert.ok(line && !/undefined|NaN/.test(line),item.id);
  }
  assert.match(describeItem(ITEM_BY_ID.goldglove,2),/30%/);
  assert.equal(describeItem(ITEM_BY_ID.beer,2),"+40% Damage · -10% Max HP");
  assert.equal(describeItem(ITEM_BY_ID.oats,2),"+50 Max HP");
  assert.equal(describeItem(ITEM_BY_ID.medkit),"+45 HP regen\/min");
});

test("the entire service road has operator clearance and a paid cache at every station", () => {
  layoutYard(0); // The authored cover, whatever run came before.
  const g=startRun({authored:true,map:"yard",tier:1,charId:"scout",save:defaultSave(),clock:1,seed:123});
  for (const [i,a] of serviceRoad.entries()) {
    const b=serviceRoad[(i+1)%serviceRoad.length];
    assert.ok(!blockedShot(a.x,a.z,b.x,b.z,"yard",.48),JSON.stringify({a,b}));
  }
  const caches=stations.map(({x,z})=>g.interact.find(it=>it.kind==="chest" && it.x===x && it.z===z));
  assert.ok(caches.every(it=>it?.kind==="chest" && !it.free && !("rarity" in it)));
  assert.ok(g.interact.every(it=>it.kind!=="chest" || !("rarity" in it)));
  assert.ok(g.interact.some(it=>it.kind==="pot" && Math.hypot(it.x,it.z)>150));
});

test("connected walkable area exceeds four original disks, including operator clearance", () => {
  layoutYard(0); // The authored cover, whatever run came before.
  const radius = arenaRadius("yard");
  const width = 2*radius+1;
  const seen = new Uint8Array(width*width);
  const queue = [[0,0]];
  let area = 0;
  while (queue.length) {
    const [x,z] = queue.pop()!;
    const index = (x+radius)*width+z+radius;
    if (seen[index]) continue;
    seen[index]=1;
    // Count only whole square metres with room for a .48 m operator throughout.
    if (Math.hypot(Math.abs(x)+.5,Math.abs(z)+.5)>radius || obstructed(x,z,.98)) continue;
    area++;
    queue.push([x-1,z],[x+1,z],[x,z-1],[x,z+1]);
  }
  console.log(area,"connected square metres");
  assert.ok(area >= 4*Math.PI*84**2);
});

test("identical cases roll the eligible tier on opening and never charge for an empty pool", () => {
  const save=defaultSave();
  const g=startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:42});
  const tiers=["common","rare","epic","legendary"] as const;
  for (const rarity of tiers) {
    g.interact=[{kind:"chest",x:g.px,z:g.pz,free:false}];
    save.disabledItems=ITEMS.filter(it=>it.rarity!==rarity).map(it=>it.id);
    g.gold=10000;
    tryUse(g,save);
    assert.equal(g.overlay.kind,"chest");
    if (g.overlay.kind==="chest") assert.equal(ITEM_BY_ID[g.overlay.item].rarity,rarity);
    closeOverlay(g,save);
  }
  save.disabledItems=ITEMS.map(it=>it.id);
  g.interact=[{kind:"chest",x:g.px,z:g.pz,free:false}];
  const gold=g.gold;
  tryUse(g,save);
  assert.equal(g.gold,gold);
  assert.equal(g.chestsOpened,4);
  assert.equal(g.interact.length,1);
});

test("the boss arch summons a scaled stage boss and the horde keeps coming", () => {
  const save=defaultSave();
  const g=startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:147});
  g.stageT=g.runT=270;
  g.scriptFired=["ev0","ev1"];
  g.hp=10000;
  g.stats.maxHp.flat=10000;
  g.weapons=[];
  g.spawnPool=["shambler"];
  g.interact=[{kind:"bossportal",x:g.px,z:g.pz,used:false,discovered:true}];
  const tick=()=>step(g,{mx:0,mz:0,slam:false,jump:false,flex:false},1/30,save);
  tryUse(g, save);
  const boss=g.enemies.find(e=>e.kind==="stageboss")!;
  assert.ok(boss.maxHp>4000 && boss.speed>5);
  const initial=g.enemies.length;
  for(let i=0;i<40;i++) tick();
  assert.ok(g.enemies.length>=initial);
});

test("slot purchases respect milestones, funds, sequence and repeated taps", () => {
  for (const track of ["wslots","tslots"] as const) {
    const save = defaultSave();
    const [first,second] = track==="wslots" ? [25,125] : [35,135];
    save.silver = first+second;
    assert.equal(purchaseSlot(save,track,3),false);
    save.unlocks.push("shop:"+track);
    assert.equal(purchaseSlot(save,track,4),false);
    assert.equal(purchaseSlot(save,track,3),true);
    assert.equal(purchaseSlot(save,track,3),false);
    assert.equal(save.silver,second);
    assert.equal(purchaseSlot(save,track,4),false);
    save.unlocks.push("shop:"+track+"2");
    save.silver--;
    assert.equal(purchaseSlot(save,track,4),false);
    save.silver++;
    assert.equal(purchaseSlot(save,track,4),true);
    assert.equal(save.silver,0);
    assert.equal(slotUpgrade(save,track).owned,4);
    assert.equal(slotUpgrade(save,track).canBuy,false);
  }
});

test("each run moves the Yard's loose cover but never walls off an objective", () => {
  const radius = arenaRadius("yard"), width = 2*radius+1;
  const layouts = new Set<string>();
  for (const seed of [3, 17, 256, 9001, 123456, 777777]) {
    const g = startRun({map:"yard",tier:1,charId:"scout",clock:1,save:defaultSave(),seed});
    const loose = blocks.filter(b => b.kind === "barrier" || b.kind === "cargo" || b.kind === "freight");
    assert.ok(loose.some(b => b.kind === "barrier"), `seed ${seed} has barrier runs`);
    layouts.add(loose.map(b => `${b.x.toFixed(1)},${b.z.toFixed(1)}`).join(" "));
    const seen = new Uint8Array(width*width), queue = [[0,0]];
    while (queue.length) {
      const [x,z] = queue.pop()!;
      const index = (x+radius)*width+z+radius;
      if (seen[index]) continue;
      seen[index]=1;
      if (Math.hypot(Math.abs(x)+.5,Math.abs(z)+.5)>radius || obstructed(x,z,.6)) { seen[index]=2; continue; }
      queue.push([x-1,z],[x+1,z],[x,z-1],[x,z+1]);
    }
    const reached = (px: number, pz: number) => {
      for (let dx=-2;dx<=2;dx++) for (let dz=-2;dz<=2;dz++) {
        const x=Math.round(px)+dx, z=Math.round(pz)+dz;
        if (Math.abs(x)<=radius && Math.abs(z)<=radius && seen[(x+radius)*width+z+radius]===1) return true;
      }
      return false;
    };
    for (const it of g.interact) assert.ok(reached(it.x,it.z), `seed ${seed}: ${JSON.stringify(it)}`);
  }
  assert.equal(layouts.size, 6);
});
