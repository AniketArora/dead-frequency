import puppeteer from "puppeteer-core";
const browser=await puppeteer.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
try{
 const page=await browser.newPage();
 page.on('pageerror',e=>console.log(e.message));
 page.on('console',m=>{if(m.type()==="error") console.log(m.text().slice(0,200))});
 await page.setViewport({width:844,height:390,deviceScaleFactor:1.5,isMobile:true,hasTouch:true});
 await page.evaluateOnNewDocument(()=>{const raf=requestAnimationFrame.bind(window);window.requestAnimationFrame=fn=>fn.name==="loop"?1:raf(fn)});
 await page.goto("http://127.0.0.1:5174/?renderer=webgl",{waitUntil:'domcontentloaded'});
 await page.waitForSelector("#go");await page.tap("#go");
 await page.waitForFunction(()=>window.__df().game,{timeout:120000});
 console.log(await page.evaluate(async()=>{
 const {spawnEnemy,terrainY}=await import('/src/sim/game.ts');
 const g=__df().game; g.enemies=[];g.realT=5;
 for(let i=0;i<18;i++){
 const x=g.px+(i%6-2.5)*1.6,z=g.pz+(3+Math.floor(i/6)*1.8)*Math.cos(g.camYaw);
 spawnEnemy(g,["runner","husk","ghoul","bloater","shambler","shambler","shambler"][i%7],90,10,1);
 Object.assign(g.enemies.at(-1),{x,z,y:terrainY(g,x,z),born:0});
 }
 __view.sync(g);return [g.enemies.length,g.camYaw,__view.renderer.info.render.triangles]
 }));
 await page.screenshot({path:'docs/field/infected/yard.png'});
}finally{await browser.close()}
