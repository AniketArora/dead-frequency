import {createServer} from "vite";
import puppeteer from "puppeteer-core";
import {mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const out=process.env.CAPTURE_DIR ?? "docs/field/ready-room";
mkdirSync(out,{recursive:true});
const server=await createServer({server:{watch:null,hmr:false,host:"localhost",port:5389}});
await server.listen();
const browser=await puppeteer.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
try {
  const page=await browser.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  if(!process.env.LIVE) await page.setRequestInterception(true);
  if(!process.env.LIVE) page.on("request",r=>new URL(r.url()).pathname==="/src/render.ts" ? r.respond({contentType:"text/javascript",body:"await new Promise(()=>{});"}) : r.continue());
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  if(process.env.LIVE) await page.evaluateOnNewDocument(()=>{
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=fn=>fn.name==="loop"?1:raf(fn);
  });
  await page.goto(server.resolvedUrls.local[0]+"?renderer=webgl",{waitUntil:"domcontentloaded"});
  await page.waitForSelector("#go",{timeout:9000});
  const shot=async name=>{
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all([...document.images].filter(i=>i.offsetHeight).map(i=>{i.loading="eager";return i.decode()}));
    });
    await page.screenshot({path:out+"/"+name+".png"});
  };
  const click=sel=>page.click(sel);
  await shot("home");
  await click("#operators");
  await shot("operators");
  await click("#nextOp");
  await click("#choose");
  assert.equal(await page.$eval(".callsign b",b=>b.textContent),"Colt");
  await shot("colt");
  await click("#inspect");
  await click("#prevOp");
  await click("#choose");
  await click("#target");
  await page.waitForSelector(".featured");
  await shot("reward");
  await click('[data-track-quest="q-axe"]');
  await click("#back");
  assert.equal(await page.$eval("#target",b=>b.dataset.quest),"q-axe");
  for(const name of ["setup","locker","shop","quests"]){
    await click("#"+name);
    await shot(name);
    if(name==="setup"){
      await click("#changeOp");
      await click('[data-operator="gambler"]');
      assert.ok(await page.$eval("#choose",b=>b.disabled));
      await shot("roster");
      await click("#back");
      assert.equal(await page.$eval("#changeOp b",b=>b.textContent),"Rook");
    }
    if(name==="locker"){await click(".locker summary");await page.$eval("#locked-hats",b=>b.scrollIntoView());await shot("hats")}
    if(name==="shop"){await page.$eval(".field-body",b=>b.scrollTop=b.scrollHeight);await shot("upgrades")}
    await click("#back");
  }
  for(const [width,height] of [[320,568],[844,390],[1280,720]]){
    await page.setViewport({width,height,isMobile:width<1000,hasTouch:width<1000});
    await shot("home-"+width);
    await click("#operators");
    await shot("operators-"+width);
    await click("#back");
  }
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await page.evaluate(()=>__df().save.unlocks.push("skin:rook-ice","hat:crown"));
  await click("#locker");
  await click("#skins button:nth-child(2)");
  await click("#hats button:nth-child(2)");
  await click("#back");
  await shot("equipped");
  assert.deepEqual(await page.evaluate(()=>[__df().save.skins.scout,__df().save.hat]),["rook-ice","crown"]);
  if(process.env.LIVE){
    await click("#go");
    await page.waitForFunction(()=>window.__df().game,{timeout:120000});
    await shot("deployed");
    assert.equal(await page.evaluate(()=>__view.hat.id),"crown");
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();await server.close()}
