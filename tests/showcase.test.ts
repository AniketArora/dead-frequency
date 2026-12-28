import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {defaultSave} from "../src/save";
import {shipped} from "../src/assets";
import {featuredQuest,hatArt,portrait,showcase} from "../src/showcase";
import {HATS,SKINS} from "../src/data/cosmetics";
import {CHARACTERS} from "../src/data/characters";
import {WEAPONS} from "../src/data/weapons";
import {drawItem} from "../src/illustrations";
import {titleScreen} from "../src/title";

// The title asks the browser one thing: whether it can go fullscreen.
Object.assign(globalThis,{document:{fullscreenEnabled:true}});

test("the home objective follows a tracked reward and retires it on unlock or completion",()=>{
  const save=defaultSave();
  assert.equal(featuredQuest(save)?.id,"q-revolver");
  save.trackedQuest="q-beam";
  assert.equal(featuredQuest(save)?.id,"q-beam");
  save.unlocks.push("wep:beam");
  assert.notEqual(featuredQuest(save)?.id,"q-beam");
  save.trackedQuest="q-axe";
  save.quests.push("q-axe");
  assert.notEqual(featuredQuest(save)?.id,"q-axe");
});

test("all uniforms, headgear and weapons have preview art",()=>{
  const ids=[...SKINS.map(s=>s.id),...HATS.flatMap(h=>["hat-"+h.id,"worn-"+h.id])];
  for(const id of ids) assert.ok(existsSync("public/portraits/"+id+".webp"),id);
  for(const w of WEAPONS) assert.ok(!drawItem(w.id,true,"fallback").includes("fallback"),w.id);
  const save=defaultSave();
  save.hat="crown";
  for(const c of CHARACTERS) {
    const html=showcase(save,c.id);
    assert.ok(html.includes(save.skins[c.id]+".webp"));
    assert.ok(html.includes("worn-crown.webp"));
  }
});

test("a build ships every picture the menus ask for",()=>{
  // The dev server hands out all of public/, so a file missing from this list only breaks a release.
  const files=shipped(file=>readFileSync("public"+file));
  const save=defaultSave();
  const markup=SKINS.map(s=>portrait(s.charId,s.id));
  for(const hat of HATS) {
    save.hat=hat.id;
    markup.push(hatArt(hat.id),showcase(save,"scout"));
  }
  const asked=new Set(markup.join("").match(/(?<=src=")[^"]+/g));
  assert.ok(asked.size>=SKINS.length+2*HATS.length);
  assert.deepEqual([...asked].filter(file=>!files.has(file)),[]);
});

test("nothing in the HUD shares an id with the title screen",()=>{
  // The boss bar once shared one with the unlock card, whose styles laid it over the clock.
  const main=readFileSync("src/main.ts","utf8"),from=main.indexOf("function paintHud");
  const ids=(html:string)=>[...html.matchAll(/\bid="([\w-]+)"/g)].map(m=>m[1]);
  const hud=ids(main.slice(from,main.indexOf("\nfunction ",from)));
  const title=new Set(ids(titleScreen("Rook","Blackout Yard",1,0,showcase(defaultSave(),"scout"))));
  assert.ok(hud.length>20 && title.size>8);
  assert.deepEqual(hud.filter(id=>title.has(id)),[]);
});

test("a run that was left comes first on the title, with where it stands",()=>{
  const save=defaultSave();
  const first=(html:string)=>html.match(/<nav[^>]*>\s*<button[^>]*>(.*?)<\/button>/s)![1].replace(/<svg.*?<\/svg>/gs,"").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
  assert.equal(first(titleScreen("Rook","Blackout Yard",1,0,showcase(save,"scout"))),"Deploy");
  const kept=titleScreen("Rook","Blackout Yard",1,0,showcase(save,"scout"),undefined,"Dust Relay · LV 9 · 4:12");
  assert.equal(first(kept),"Resume run Dust Relay · LV 9 · 4:12");
  assert.match(kept,/New run/);
});

test("every operator has a playstyle, weapon tip and unlock requirement",async()=>{
  const {playstyle,weaponBrief,dossier}=await import("../src/briefing");
  const {QUESTS}=await import("../src/data/quests");
  for(const c of CHARACTERS) {
    assert.ok(playstyle[c.id],c.name);
    assert.ok(weaponBrief[c.startWeapon],c.startWeapon);
    assert.ok(dossier(c).length,c.name);
    if(c.unlock!=="default") assert.ok(QUESTS.some(q=>q.unlock==="char:"+c.id),c.name);
  }
});
