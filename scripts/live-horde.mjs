import puppeteer from "puppeteer-core";
import { preview } from "vite";
import fs from "node:fs";
import assert from "node:assert/strict";

const server=await preview({preview:{host:"127.0.0.1",port:0}});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/chromium-browser",args:["--no-sandbox","--enable-unsafe-swiftshader","--enable-precise-memory-info"]});
try {
  const page=await browser.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(()=>window.__df?.().ready,{timeout:60000});
  await page.tap("#go");
  await page.waitForFunction(()=>window.__df().game?.enemies.length>0);
  const rows=await page.evaluate(async()=>{
    const g=window.__df().game,v=window.__view;
    const base=g.enemies[0];
    g.enemies=Array.from({length:120},(_,i)=>{
      const r=6+Math.sqrt(i)*1.25, a=i*2.39996;
      return {...structuredClone(base), id:g.nextEnemy++,x:r*Math.cos(a),z:r*Math.sin(a),kind:i%6?"shambler":"runner",hp:90,maxHp:90,speed:1.75};
    });
    g.stageT=210;g.realT=210;g.level=24;
    g.stats.maxHp.flat+=100000;g.hp=100000;
    g.interact=[];g.weapons[0].level=10;g.weapons[0].proj=4;
    const rows=[], start=performance.now();
    let intervalStart=start, last=start, frame=v.renderer.info.frame;
    const deltas=[];
    while(performance.now()-start<60000){
      await new Promise(requestAnimationFrame);
      const now=performance.now();
      if(g.overlay.kind==="level")document.querySelector("#offers button")?.click();
      if(g.overlay.kind!=="none")throw Error("Interrupted "+g.overlay.kind);
      const render=v.renderer.info.render;
      if(v.renderer.info.frame===frame)continue;
      frame=v.renderer.info.frame;
      deltas.push(now-last);last=now;
      if(now-intervalStart>=5000){
        deltas.sort((a,b)=>a-b);
        rows.push({seconds:+((now-start)/1000).toFixed(2),frames:deltas.length,p50:+deltas[Math.floor(deltas.length*.5)].toFixed(1),p95:+deltas[Math.floor(deltas.length*.95)].toFixed(1),width:v.renderer.domElement.width,enemies:g.enemies.length,kills:g.kills,shots:g.projectilesFired,calls:render.drawCalls,triangles:render.triangles,heapMB:Math.round(performance.memory.usedJSHeapSize/1048576),...v.renderer.info.memory});
        intervalStart=now;deltas.length=0;
      }
    }
    return rows;
  });
  assert.deepEqual(errors,[]);
  assert.ok(rows.at(-1).shots>rows[0].shots&&rows.at(-1).kills>rows[0].kills);
  fs.writeFileSync("docs/playtest/live.json",JSON.stringify(rows,null,2));
  console.table(rows);
}finally{await browser.close();await server.close()}
