import puppeteer from "puppeteer-core";
import { preview } from "vite";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const out="captures/field/live";
mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:"127.0.0.1",port:0}});
const browser=await puppeteer.launch({executablePath:process.env.CHROME||"/usr/bin/chromium-browser",args:["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
try{
  const p=await browser.newPage(),errors=[];
  p.on("pageerror",e=>errors.push(String(e)));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  const size=(width,height)=>p.setViewport({width,height,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await size(390,844);
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForFunction(()=>window.__df?.().ready,{timeout:90000});
  await p.tap("#go");
  await p.waitForFunction(()=>__df().game?.runT>0,{timeout:90000});
  const stick=await p.touchscreen.touchStart(70,730);
  await stick.move(126,730);
  await p.waitForFunction(()=>__df().game.px<-.45);
  await stick.end();
  const result=await p.evaluate(()=>({x:__df().game.px,backend:__view.renderer.backend.isWebGPUBackend?"WebGPU":"WebGL",time:__df().game.realT}));
  for(const [w,h] of [[390,844],[320,568],[844,390],[568,320]]){
    await size(w,h);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await p.screenshot({path:out+"/"+w+"x"+h+".png"});
  }
  writeFileSync(out+"/touch.json",JSON.stringify({result,errors},null,2));
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  await server.close();
}
