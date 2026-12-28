import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
const [label="candidate", port="5174", mode="all"] = process.argv.slice(2);
const dir="docs/field/"+label;
mkdirSync(dir,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME || "/usr/bin/chromium-browser",args:["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-dev-shm-usage"]});
try {
const p=await browser.newPage(), errors=[];
p.on("pageerror",e=>{errors.push(String(e));console.error(e)});
p.on("console",m=>{if(m.type()==="error") {errors.push(m.text()); console.error(m.text().slice(0,350))}});
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:1});
await p.evaluateOnNewDocument(()=>{
  let seed=937;
  window.resetSeed=n=>seed=n;
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const raf=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>fn.name==="loop" ? (window.tick=fn,1) : raf(fn);
});
await p.setRequestInterception(true);
p.on("request",async req=>{
  if(new URL(req.url()).pathname!=="/src/main.ts") return req.continue();
  const src=await (await fetch(req.url())).text();
  const body=src+
    "\nwindow.refreshHud=refreshHud;";
  await req.respond({status:200,contentType:"text/javascript",body});
});
await p.goto("http://localhost:"+port+"/?look="+label+"&renderer="+(process.env.BACKEND||"webgl"));
await p.waitForFunction(()=>window.__df?.().ready,{timeout:90000});
async function captureLab(){
  await p.evaluate(async()=>{
    const {tryUseManual}=await import("/src/sim/game.ts");
    for(const it of g.interact.filter(i=>i.kind==="device" && i.system==="fuse")){g.px=it.x;g.pz=it.z;g.py=terrainY(g,it.x,it.z)+.05;tryUseManual(g,save)}
    g.px=0;g.pz=-26;g.py=terrainY(g,0,-26)+.05;g.camYaw=g.yaw=0;tryUseManual(g,save);
    if(!g.inVault) throw Error("lab inaccessible");
    locate(0,0);refreshHud();
  });
  await shot("lab");
}
const shot=name=>p.screenshot({path:dir+"/"+name+".png"});
await shot("menu");
await p.evaluate(()=>document.querySelector("#setup").click());
await shot("selection");
await p.evaluate(async()=>{
  const {terrainY,step}=await import("/src/sim/game.ts");
  const look=new URLSearchParams(location.search).get("look");
  if(["retro","modern","ink"].includes(look)){
    const T=await import("/node_modules/.vite/deps/three.js");
    const v=__view;
    const pass=look==="retro" ? `
      float l=dot(gl_FragColor.rgb,vec3(.21,.72,.07));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(l)*vec3(1.11,1.08,.72),.48);
      gl_FragColor.rgb=floor(gl_FragColor.rgb*26.+fract(dot(gl_FragCoord.xy,vec2(.5,.75))))/26.;
    ` : look==="ink" ? `
      vec3 ink=gl_FragColor.rgb;
      float l=dot(ink,vec3(.21,.72,.07));
      float hatch=step(.73,fract((gl_FragCoord.x+gl_FragCoord.y)*.25));
      gl_FragColor.rgb=mix(ink,ink*(floor(l*6.)+.45)/max(.4,l*6.),.72)*(1.-.33*hatch*(1.-smoothstep(.15,.43,l)));
    ` : "";
    T.ShaderChunk.colorspace_fragment+="\n"+pass;
    v.renderer.toneMapping=look==="modern"?T.AgXToneMapping:T.ACESFilmicToneMapping;
    v.renderer.toneMappingExposure=look==="modern"?1.5:1.12;
  }
  window.resetSeed(117);
  document.querySelector("#go").click();
  const {game:g,save}=__df(), v=__view;
  Object.assign(window,{g,v,step,save,terrainY});
  v.renderer.info.autoReset=false;
  window.draw=()=>{v.renderer.info.reset();v.resolution=1; v.slowFrames=0; v.animClock=performance.now()-1000/30; v.sync(g);window.stats={...v.renderer.info.render}};
  window.locate=(x,z)=>{g.px=x;g.pz=z;g.py=terrainY(g,x,z);v.chase.snap();draw()};
  locate(0,0);
});
await shot("landing");
await p.evaluate(()=>{
  window.input={mx:0,mz:0,jump:false,slam:false,flex:false};
  for(let i=0;i<80&&!g.enemies.length;i++)step(g,input,1/30,save);
  const base=g.enemies[0];
  if(!base)throw Error("no spawn");
  window.populate=n=>{
    g.enemies=[];
    for(let i=0;i<n;i++){
      const a=i*2.4,r=2.8+Math.sqrt(i)*.67,x=Math.sin(a)*r,z=Math.cos(a)*r+2;
      g.enemies.push({...structuredClone(base),id:g.nextEnemy++,x,z,y:terrainY(g,x,z),kind:["shambler","runner","bloater","shambler","plated"][i%5],hp:12,maxHp:12});
    }
    draw();
  };
  populate(12);refreshHud();
});
await shot("combat");
console.log(label,await p.evaluate(()=>[g.seed,g.charId,g.enemies.length,stats]));
if(mode==="roster"){
  const ids=await p.evaluate(async()=> {
    const {CHARACTERS}=await import("/src/data/characters.ts");
    window.roster=CHARACTERS;
    v.renderer.setSize(300,360,false); v.camera.aspect=300/360;v.camera.updateProjectionMatrix();
    v.world.visible=v.loot.visible=v.playerShadow.visible=false;
    v.scene.background.setHex(0x26343e);
    window.single=structuredClone(g.enemies[0]);
    return CHARACTERS.map(c=>c.id);
  });
  for(const id of [...ids, ...["shambler","runner","bloater","crawler","bonewalker","ghoul","brute","husk","plated","tank","final","ghost","mummy","scorpion","dustbone"].map(id=>"enemy-"+id)]){
    const sheet=await p.evaluate(id=>{
      const foe=id.startsWith("enemy-"),kind=id.slice(6);
      g.enemies=[];
      v.player.visible=!foe;
      if(foe){
        g.enemies=[{...single,id:g.nextEnemy++,kind,boss:kind==="final",x:0,y:0,z:0}];
        if(kind==="dustbone")g.map="dune";
      }else{
        g.charId=id;v.setOperator(id);g.weapons[0].id=roster.find(c=>c.id===id).startWeapon;
      }
      g.yaw=0;draw();
      const sheet=document.createElement("canvas");
      sheet.width=1200;sheet.height=360;
      const ctx=sheet.getContext("2d");
      for(let i=0;i<4;i++){
        const d=kind==="final"?4.8:kind==="tank"||kind==="brute"||kind==="bloater"?3:2.4;
        const y=kind==="final"?1.75:kind==="crawler"||kind==="scorpion"?.5:1;
        if(i!==3){
          v.camera.position.set(Math.sin(i*Math.PI/2)*d,y,Math.cos(i*Math.PI/2)*d);
          v.camera.lookAt(0,y,0);
        }else{v.camera.position.set(0,7.6,-11.4);v.camera.lookAt(0,1.15,1.25)}
        v.renderer.render(v.scene,v.camera);
        ctx.drawImage(v.renderer.domElement,i*300,0,300,360);
      }
      return sheet.toDataURL().split(",")[1];
    },id);
    writeFileSync(dir+"/"+id+".png",Buffer.from(sheet,"base64"));
  }
}
else
if(mode==="bench"){
  const samples=[];
  for(const n of [12,50,100,200,300,550]){
    const row=await p.evaluate(async n=>{
      populate(n);g.hp=100000;g.level=100;g.xp=0;
      g.weapons[0].cd=0;
      g.weapons[0].dmg=100;
      g.pickups=Array.from({length:24},(_,i)=>({x:Math.cos(i)*7,z:Math.sin(i)*7,kind:"gold",value:1}));
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const times=[],cpu=[],counts=[];
      let last=await frame(), kills=g.kills,shots=g.projectilesFired;
      for(let i=0;i<35;i++){
        if(g.overlay.kind!=="none")throw Error("benchmark paused");
        if(i%8===0)g.weapons[0].cd=0;
        const start=performance.now();
        input.mx=Math.cos(i*.14);input.mz=Math.sin(i*.14);
        step(g,input,1/30,save);draw();
        const submitted=performance.now()-start;
        const now=await frame();
        if(i>=5){
          times.push(now-last);cpu.push(submitted);
          counts.push([g.enemies.length,stats.drawCalls ?? stats.calls,stats.triangles,
            v.effects.life.filter(t=>t>0).length,g.pickups?.length]);
        }
        last=now;
      }
      const percentiles=a=>[.5,.95,.99].map(q=>a.toSorted((a,b)=>a-b)[Math.ceil(q*a.length)-1]);
      return {n,interval:percentiles(times),submission:percentiles(cpu),heap:performance.memory?.usedJSHeapSize,
        kills:g.kills-kills,shots:g.projectilesFired-shots,overlay:g.overlay.kind,counts,times};
    },n);
    samples.push(row);console.log(n,row.interval,row.counts.at(-1),row.shots,row.kills,row.overlay);
    writeFileSync(dir+"/bench.json",JSON.stringify(samples,null,2));
    await p.evaluate(()=>{g.overlay={kind:"none"};locate(0,0)});
  }
}
else
if(mode==="beam"){
  const report=await p.evaluate(async()=>{
    const zone=document.querySelector("#stickzone"), stick=document.querySelector("#stick");
    const pointer=(type,x,y,id=5)=>zone.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x,clientY:y}));
    const base=()=>[stick.style.left,stick.style.top];
    pointer("pointerdown",90,670);
    const origin=base();
    pointer("pointermove",180,470);
    pointer("pointerdown",120,630,6);
    pointer("pointerup",120,630,6);
    const dragged=base();
    pointer("pointermove",90,670);
    const centered=document.querySelector("#knob").style.transform;
    pointer("pointercancel",90,670);
    const released=base();
    const {pickOffer}=await import("/src/sim/game.ts");
    g.weapons=[];
    g.overlay={kind:"level",offers:[{kind:"newWeapon",id:"beam",rarity:"common"}]};
    pickOffer(g,0,save);
    g.weapons[0].cd=0;
    g.stats.enemyAmount.mul=0;
    g.enemies=g.enemies.slice(0,4);
    g.enemies.forEach((e,i)=>Object.assign(e,{x:[-3,3,-1,1][i],z:[3,3,6,6][i],hp:500,maxHp:500,speed:0}));
    for(let i=0;i<105;i++)step(g,input,1/30,save);
    draw();refreshHud();
    return {origin,dragged,centered,released,hp:g.enemies.map(e=>e.hp),links:g.zones.filter(z=>z.kind==="beam").map(z=>[z.x,z.z])};
  });
  console.log(report);
  writeFileSync(dir+"/probe.json",JSON.stringify(report,null,2));
  assert.ok(report.origin[0]);
  assert.deepEqual(report.origin,report.dragged);
  assert.match(report.centered,/translate\(0px, 0px\)$/);
  assert.deepEqual(report.released,["",""]);
  assert.equal(new Set(report.links.map(point=>point.join(","))).size,4);
  assert.ok(report.hp.every(value=>value<500));
  await shot("beam");
  await p.evaluate(()=>{g.enemies=[];step(g,input,1/30,save);draw()});
  assert.equal(await p.evaluate(()=>g.zones.some(z=>z.kind==="beam")),false);
  await shot("clear");
  await p.evaluate(()=>{g.camYaw=g.yaw=1.05;g.stageT=g.realT=140;locate(-77,-21);refreshHud()});
  await shot("avenue");
  await captureLab();
} else if(mode==="drive"){
  const tmp=mkdtempSync(dir+"/drive-");
  await p.evaluate(()=>{
    g.enemies=[];
    g.interact=g.interact.filter(it=>it.kind==="chest");
    g.gold=0;
    locate(0,105);
    input.mz=1;
  });
  for (let i=0;i<120;i++) {
    const data=await p.evaluate(i=>{
      if(g.overlay.kind!=="none")throw Error("Drive paused at "+i);
      step(g,input,1/30,save);
      draw();
      return v.renderer.domElement.toDataURL("image/jpeg",.96).split(",")[1];
    },i);
    writeFileSync(tmp+"/"+i+".jpg",Buffer.from(data,"base64"));
  }
  execFileSync("ffmpeg",["-loglevel","error","-y","-framerate","30","-i",tmp+"/%d.jpg","-pix_fmt","yuv420p","-c:v","libx264","-crf","16",dir+"/drive.mp4"]);
  rmSync(tmp,{recursive:true});
} else if(mode==="expedition"){
  if(process.env.RIDE!=="only") for(const [name,x,z,yaw,t] of [
    ["tunnel",39,0,1.57,80],["tunnel-exit",57,0,1.57,280],["town",-78,-43,0,20],["street",-78,14,0,300],["bridge",-78,22,-.33,190],["avenue",-77,-21,1.05,140],["valley",84,50,-.45,220],["clinic",-79,35,1.57,80],
    ["highland",46,91,1,55],["pass",96,-60,1.7,300],["wilderness",35,-139,1,42],
    ["trench",0,-32,0,440],["uplink",0,108,0,120],["line",0,28,0,300],
    ["night",-78,-19,0,580],["dawn",0,0,0,0],["rain",0,0,0,90],["sunset",0,0,0,300],["dark",0,0,0,590]
  ]){
    await p.evaluate(([x,z,yaw,t])=>{g.enemies=[];g.stageT=g.realT=t;g.camYaw=g.yaw=yaw;locate(x,z);refreshHud()},[x,z,yaw,t]);
    await shot(name);
  }
  await captureLab();
  if(process.env.RIDE){
    const tmp=mkdtempSync(dir+"/ride-");
    await p.evaluate(async()=>{
      const {tryUseManual}=await import("/src/sim/game.ts");
      g.px=0;g.pz=-12;tryUseManual(g,save);
      g.interact=g.interact.filter(it=>it.kind==="device");
      g.enemies=[];g.stats.enemyAmount.mul=0;
      g.stageT=230;g.realT=230;g.camYaw=g.yaw=0;
      locate(0,34);tryUseManual(g,save);
      if(!g.riding)throw Error("Cable did not engage");
    });
    try {
      for(let i=0;i<45;i++){
        const frame=await p.evaluate(()=>{
          for(let sub=0;sub<4;sub++)step(g,input,1/60,save);
          draw();
          return v.renderer.domElement.toDataURL("image/jpeg",.95).split(",")[1];
        });
        writeFileSync(tmp+"/"+i+".jpg",Buffer.from(frame,"base64"));
      }
      execFileSync("ffmpeg",["-loglevel","error","-y","-framerate","15","-i",tmp+"/%d.jpg","-pix_fmt","yuv420p","-c:v","libx264","-crf","17",dir+"/ride.mp4"]);
    } finally { rmSync(tmp,{recursive:true}); }
  }
} else if(mode==="perimeter"){
  const points=await p.evaluate(async()=>{
    g.enemies=[];
    const {stations}=await import("/src/sim/yard.ts");
    return stations.flatMap(({x,z,name})=>[[name,x,z-6],[name+"-plant",x+10,z-9]]);
  });
  for (const [name,x,z] of points) {
    await p.evaluate((x,z)=>{locate(x,z);refreshHud()},x,z);
    await shot(name);
  }
  await p.evaluate(()=>{
    g.interact=[{kind:"chest",free:false,x:0,z:4}];
    locate(0,0);refreshHud();
  });
  await shot("cases");
} else if(mode==="look")process.exitCode=errors.length?1:0;
else {
const points=mode==="film"?[]:[[0,6],[7,6],[-8,6],[0,16],[0,25],[0,32],[0,-35],[0,-25],[0,-16],[26,0],[-26,0],[49,0],[10,-39],[-10,-39],[10,-31],[-10,-31],[9,24],[-9,24],[0,-19],[0,9]];
await p.evaluate(()=>{g.enemies=[];refreshHud()});
for(const [x,z] of points){
  await p.evaluate(([x,z])=>(locate(x,z),refreshHud()),[x,z]);await shot("zone_"+x+"_"+z);
}
await p.evaluate(()=>{locate(0,0);populate(100);refreshHud()});
await shot("dense");
await p.evaluate(()=>{populate(8);Object.assign(g.enemies[0],{boss:true,kind:"final",z:5,x:0});draw();refreshHud()});
await shot("boss");
for(const [name,color,intensity] of [["low",0x8ca7c5,.52],["high",0xffebc8,4.7],["key",0xffce98,2.9]]){
  await p.evaluate((color,intensity)=>{
    v.sun.color.setHex(color);
    v.sun.intensity=intensity;
    v.renderer.render(v.scene,v.camera);
  },color,intensity);
  await shot("light-"+name);
}
if(mode!=="still"){
const tmp=dir+"/frames";mkdirSync(tmp,{recursive:true});
await p.evaluate(()=>{populate(25);g.stats.maxHp.flat+=100000;g.hp=100000;g.level=100;g.weapons[0].cd=0});
for(let i=0;i<(mode==="film"?300:90);i++){
  const data=await p.evaluate(i=>{
    if(g.overlay.kind!=="none")throw Error("recording paused at "+i+" by "+g.overlay.kind);
    input.mx=Math.cos(i*.066);input.mz=Math.sin(i*.066);
    step(g,input,1/30,save);draw();
    return v.renderer.domElement.toDataURL("image/jpeg",.94).split(",")[1];
  },i);
  writeFileSync(tmp+"/"+i+".jpg",Buffer.from(data,"base64"));
}
for(const fps of [30,10])execFileSync("ffmpeg",["-loglevel","error","-y","-framerate",String(fps),"-i",tmp+"/%d.jpg","-pix_fmt","yuv420p","-c:v","libx264",dir+"/move-"+fps+".mp4"]);
}
await p.evaluate(()=>{g.overlay={kind:"level",offers:[{kind:"newWeapon",id:"bow",rarity:"rare"},{kind:"newTome",id:"damage",rarity:"common"},{kind:"newTome",id:"agility",rarity:"epic"}]};refreshHud()});
await shot("upgrade");
await p.evaluate(()=>{g.hp=0;g.over=true;g.overlay={kind:"dead"};refreshHud()});
await shot("end");
}
if(errors.length)process.exitCode=1;
writeFileSync(dir+"/errors.json",JSON.stringify(errors,null,2));
}finally{await browser.close()}
