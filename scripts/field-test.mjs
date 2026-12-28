import { build, preview } from "vite";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] || "after";
const tuning = process.env.DF_TUNING === "1";
const out = tuning ? "docs/tuning" : "docs/playtest";
fs.mkdirSync(out,{recursive:true});
const dir = name => path.resolve((tuning ? "/tmp/df-tuning-" : "/tmp/df-field-")+name);
if (mode === "before" || mode === "after") {
  await build({build:{outDir:dir(mode),emptyOutDir:true},plugins:[{
    name:"test-scenes", enforce:"pre",
    transform(code,id) {
      if (!id.endsWith("/src/main.ts")) return;
      return code.replaceAll("requestAnimationFrame(loop);","").replace("charId, save, clock, challenge:", "charId, save, clock, seed:42, challenge:")
        + '\nimport * as THREE from "three";import {terrainY} from "./sim/game";Object.assign(window,{THREE,step,terrainY,refreshHud});';
    }
  }]});
}
const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/chromium-browser",
  args:["--no-sandbox","--enable-unsafe-swiftshader","--enable-precise-memory-info"]});
const servers = {};
const errors = [];
async function open(name) {
  servers[name] ??= await preview({build:{outDir:dir(name)},preview:{host:"127.0.0.1",port:0}});
  const page = await browser.newPage();
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("console",m=>{if(m.type()==="error") errors.push(m.text())});
  page.on("response",r=>{if(r.status()>=400) errors.push(r.url())});
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await page.goto(servers[name].resolvedUrls.local[0]);
  await page.waitForFunction(()=>window.__df?.().ready,{timeout:60000});
  await page.evaluate(async()=>{await document.fonts.ready;localStorage.setItem("df-music","0")});
  return page;
}
async function deploy(page) {
  await page.click("#go");
  await page.evaluate(()=>{
    const {game:g,save}=window.__df(), v=window.__view;
    const idle={mx:0,mz:0,jump:false,slam:false,flex:false};
    for(let i=0;i<60&&!g.enemies.length;i++) window.step(g,idle,1/30,save);
    const base=structuredClone(g.enemies[0]);
    if(!base) throw Error("No enemy");
    const start=structuredClone(g);
    window.stageScene=(name)=>{
      Object.assign(g,structuredClone(start));
      const dense=name==="dense", boss=name==="boss";
      const n=dense?120:name==="site"?0:boss?7:10;
      g.realT=g.stageT=dense?211:8;
      g.kills=dense?364:5;
      g.level=dense?24:2;
      g.weapons[0].level=dense?12:2;
      g.stats.enemyAmount.mul=0;
      g.enemies=Array.from({length:n},(_,i)=>{
        const angle=i*2.39996, r=3+Math.sqrt(i)*(dense?1.22:1.55);
        const x=boss&&!i?0:Math.cos(angle)*r,z=boss&&!i?5:Math.sin(angle)*r+1.6;
        return {...base,id:g.nextEnemy++,x,z,y:window.terrainY(g,x,z),kind:boss&&!i?"undead":i%8===5?"bloater":"shambler",
          boss:boss&&!i,elite:i%19===4,hp:2000,maxHp:2500,speed:1.25};
      });
      g.pickups=Array.from({length:dense?240:n?9:0},(_,i)=>({x:Math.cos(i*4.29)*(3.5+i/16),z:Math.sin(i*4.29)*(3.5+i/16),kind:i%3?"xp":"gold",value:1}));
      if(name==="site"){g.pz=6;g.py=window.terrainY(g,0,6)+.05}
      if(name==="upgrade")g.overlay={kind:"level",offers:[{kind:"newWeapon",id:"bow",rarity:"rare"},{kind:"newTome",id:"damage",rarity:"common"},{kind:"newTome",id:"agility",rarity:"epic"}]};
      if(name==="end"){g.hp=0;g.over=true;g.overlay={kind:"dead"}}
      if(n&&g.overlay.kind==="none"){g.weapons[0].cd=0;window.step(g,idle,1/30,save)}
      v.camReady=false;
      window.refreshHud();
    };
    window.draw=()=>{v.quickFrames=v.slowFrames=0;v.animClock=performance.now()-16.67;v.sync(g)};
    window.stageScene("early");window.draw();
    window.idle=idle;
  });
}
async function sample(page,scene,frames) {
  return page.evaluate(async(scene,frames)=>{
    const v=window.__view,{game:g,save}=window.__df();
    window.stageScene(scene);
    const data=[],sim=[],submit=[];
    let prev=0;
    for(let i=-5;i<frames;i++){
      await new Promise(requestAnimationFrame);
      const t=performance.now();
      window.step(g,window.idle,1/60,save);
      const mid=performance.now();
      window.draw();
      const end=performance.now();
      if(i>=0){data.push(t-prev);sim.push(mid-t);submit.push(end-mid)}
      prev=t;
    }
    const {drawCalls,calls:legacyCalls,triangles}=v.renderer.info.render;
    const calls=drawCalls ?? legacyCalls;
    const {frame}=v.renderer.info;
    const visible=[...v.crowds.values()].reduce((s,c)=>s+c.count,0);
    if(!visible||!calls||g.overlay.kind!=="none")throw Error("Invalid sample "+JSON.stringify([visible,calls,g.overlay]));
    const pct=(a,q=.5)=>+a.sort((a,b)=>a-b)[Math.floor(a.length*q)].toFixed(2);
    return {scene,frames,p50:pct(data),p95:pct(data,.95),sim:pct(sim),submit:pct(submit),calls,triangles,visible,enemies:g.enemies.length,frame,
      width:v.renderer.domElement.width,heapMB:Math.round(performance.memory.usedJSHeapSize/1048576),...v.renderer.info.memory};
  },scene,frames);
}
try {
  console.log(await browser.version());
  if(mode==="soak"){
    const p=await open("after");
    await deploy(p);
    const rows=[], start=Date.now();
    while(Date.now()-start < 120000) {
      const row=await sample(p,"dense",60);
      rows.push({...row,seconds:+((Date.now()-start)/1000).toFixed(2)});
      fs.writeFileSync(out+"/soak.json",JSON.stringify(rows,null,2));
    }
    console.table(rows);
  } else if(mode==="gate"){
    for(const name of ["before","after"]) {
      const p=await open(name);
      await deploy(p);
      await p.evaluate(()=>{
        const g=window.__df().game;
        window.stageScene("site");
        g.px=7.6;g.pz=4.2;g.py=window.terrainY(g,g.px,g.pz)+.05;
        window.__view.camReady=false;
        window.refreshHud();window.draw();
      });
      await p.screenshot({path:out+"/"+name+"-gate.png"});
      await p.close();
    }
  } else if(["before","after"].includes(mode)){
    const p=await open(mode);
    const snap=async n=>p.screenshot({path:out+"/"+mode+"-"+n+".png"});
    await snap("menu");await deploy(p);
    for(const n of ["early","site","dense","boss","upgrade","end"]){
      await p.evaluate(n=>{window.stageScene(n);window.draw()},n);await snap(n);
    }
    console.log(await sample(p,"dense",12));
  } else {
    const looks=mode==="looks", names=looks?["A","B","C"]:["before","after"];
    const pages={},rows=[];
    for(const name of names){
      const p=pages[name]=await open(looks?"before":name);
      await deploy(p);
      if(looks){
        await p.evaluate("("+fs.readFileSync("scripts/looks/"+name+".js","utf8").trim().replace(/;$/,"") + ")(__view,THREE,__df().game)");
        await p.evaluate(()=>window.draw());await p.screenshot({path:out+"/"+name+".png"});
      }
    }
    for(let trial=0;trial<5;trial++) for(const name of names) {
      const p=pages[name];await p.bringToFront();
      for(const scene of looks?["early"]:["early","dense"]){
        const row={trial,name,...await sample(p,scene,looks?10:tuning?32:18)};
        console.log(row.name,scene,row.p50,row.calls,row.triangles);
        rows.push(row);
        fs.writeFileSync(out+"/"+mode+".json",JSON.stringify(rows,null,2));
      }
    }
  }
  if(errors.length)throw Error(errors.join("\n").slice(0,2000));
} finally {await browser.close();for(const s of Object.values(servers))await s.close()}
