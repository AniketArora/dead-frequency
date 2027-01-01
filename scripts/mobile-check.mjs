import puppeteer from "puppeteer-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import fs from "node:fs";

const out="captures/playtest";
fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:"127.0.0.1",port:0}});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/chromium-browser",args:["--no-sandbox","--enable-unsafe-swiftshader"]});
try {
  const page=await browser.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  const size=(width,height)=>page.setViewport({width,height,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await size(390,844);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(()=>window.__df?.().ready,{timeout:60000});
  const snap=name=>page.screenshot({path:out+"/mobile-"+name+".png"});
  await page.tap("#setup");
  await snap("setup");
  await page.tap("#go");
  await page.waitForFunction(()=>window.__df().game?.runT>0);
  await page.evaluate(()=>{
    const g=window.__df().game;
    g.stats.enemyAmount.mul=0;
    g.enemies=[];g.interact=[];g.pickups=[];
    g.charId="glider";
  });
  const stick=await page.touchscreen.touchStart(75,723);
  await stick.move(121,723);
  await page.waitForFunction(()=>window.__df().game.px<-.45);
  const jump=await page.touchscreen.touchStart(343,796);
  await page.waitForFunction(()=>!window.__df().game.grounded);
  await stick.end();
  await page.waitForFunction(()=>!document.querySelector("#stick").classList.contains("active"),{timeout:2500});
  await new Promise(r=>setTimeout(r,450));
  assert.ok(await page.evaluate(()=>window.__df().game.vy>0),"float stopped when releasing stick");
  await jump.end();
  await page.tap("#slam");
  await page.waitForFunction(()=>window.__df().game.impact);
  await page.tap("#pulse");
  await page.waitForFunction(()=>window.__df().game.signal<100);
  await page.tap("#pause");
  await page.waitForSelector(".settings");
  for(const key of ["economy","numbers","shake","effects","vibration"]){
    const sel='[data-option="'+key+'"]';
    const before=await page.$eval(sel,b=>b.ariaPressed);
    await page.tap(sel);
    assert.notEqual(await page.$eval(sel,b=>b.ariaPressed),before);
  }
  await snap("options");
  await page.tap("#ok");
  await page.evaluate(()=>{
    const g=window.__df().game;
    g.charId="scout";g.interact=[{kind:"vendor",rarity:"common",x:g.px,z:g.pz,stock:[]}];
  });
  await page.waitForSelector("#use.show");
  for(const [w,h] of [[320,568],[568,320],[844,390],[390,844]]){
    await size(w,h);
    await new Promise(r=>setTimeout(r,300));
    const collisions=await page.evaluate(()=>{
      const keys=["#jump","#slam","#slide","#use","#pause","#pulse","#minimap",".time",".vitals","#stick"];
      const boxes=keys.map(k=>document.querySelector(k).getBoundingClientRect());
      const problems=[];
      boxes.forEach((b,i)=>{
        if(!b.width||b.left<0||b.right>innerWidth+1||b.top<0||b.bottom>innerHeight+1)problems.push(keys[i]+" clipped");
        for(let j=0;j<i;j++){
          const a=boxes[j];
          if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)problems.push(keys[j]+" vs "+keys[i]);
        }
      });
      return problems;
    });
    await snap(w+"x"+h);
    if(collisions.length)errors.push([w,h,collisions]);
  }
  await page.tap("#use");
  await page.waitForSelector("#vd");
  await page.tap("#no");
  await page.evaluate(()=>{
    const g=window.__df().game;
    g.interact=[];g.pickups=[{kind:"xp",x:g.px,z:g.pz,value:7}];
  });
  await page.waitForSelector("#offers");
  await page.tap("#offers button");
  await page.waitForFunction(()=>window.__df().game.overlay.kind==="none");
  await page.evaluate(()=>{
    const g=window.__df().game;
    g.hp=1;g.shield=0;
    g.stats.evasion.mul=0;
    g.bolts.push({x:g.px,z:g.pz,vx:0,vz:0,dmg:10000,life:5});
  });
  await page.waitForSelector("#retry");
  await page.tap("#retry");
  await page.waitForFunction(()=>window.__df().game?.runT>0 && window.__df().game.level===1);
  assert.deepEqual(errors,[]);
  console.log("PASS • stick + held jump, slam, pulse, settings, layouts, vendor, upgrade, retry");
}finally{await browser.close();await server.close()}
