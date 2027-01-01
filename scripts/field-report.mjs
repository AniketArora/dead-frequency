import fs from "node:fs";
import path from "node:path";
const dir=path.resolve("captures/playtest");
const scenes={early:"Opening fight",dense:"Horde",gate:"Quarantine lab",site:"Road lighting",boss:"Boss",upgrade:"Upgrades",menu:"Title",end:"Debrief"};
const runs=JSON.parse(fs.readFileSync(dir+"/benchmark.json"));
const looks=JSON.parse(fs.readFileSync(dir+"/looks.json"));
function bar(label,data) {
  const values=data.map(d=>d.p50).sort((a,b)=>a-b);
  const mid=values[2];
  return `<div class="bar"><span>${label}</span><div class="track"><div style="width:${mid/70*100}%"></div><i style="left:${values[0]/70*100}%;width:${(values[4]-values[0])/70*100}%"></i></div><b>${mid.toFixed(1)} ms</b></div>`;
}
const singles=Object.entries(scenes).map(([id,label],i)=>`<section ${i?'hidden':''} id="${id}">${["before","after"].map((version,j)=>`<figure><figcaption>${j?"After":"Before"}</figcaption><img alt="${label}, ${version}" src="${version}-${id}.png"></figure>`).join("")}</section>`).join("");
const prototypes=["A","B","C"];
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dead Frequency • Field tests</title>
<style>
body{color:var(--foreground,CanvasText);font:14px/1.4 var(--font-sans,system-ui);margin:0 auto;max-width:780px}
nav{display:flex;gap:6px;flex-wrap:wrap}
button{color:inherit;font:inherit;border:1px solid var(--border,GrayText);padding:7px 10px;border-radius:6px;background:transparent;cursor:pointer}
button[aria-pressed=true]{background:var(--foreground,CanvasText);color:var(--background,Canvas)}
section:not([hidden]){display:flex;gap:8px;align-items:start;justify-content:center}
figure{margin:0;min-width:0;max-width:318px;flex:1}
img{display:block;width:100%;border-radius:5px}
figcaption{font-weight:600;margin:9px 0 5px}h3{margin:18px 0 6px;font-size:16px}
.bar{display:grid;grid-template-columns:104px 1fr 64px;gap:8px;align-items:center;margin:5px 0;font-variant-numeric:tabular-nums}
.track{background:var(--muted,ButtonFace);height:12px;position:relative}
.track div{height:100%;background:var(--chart-1,SteelBlue)}
.bar:nth-child(even) .track div{background:var(--chart-2,DarkCyan)}
.track i{position:absolute;top:5px;height:2px;background:var(--foreground,CanvasText)}
.bar b{text-align:right}
p{margin:6px 0 12px;color:var(--secondary-foreground,CanvasText)}
</style><nav>${Object.entries(scenes).map(([id,label],i)=>`<button aria-pressed="${!i}" aria-controls="${id}">${label}</button>`).join("")}</nav>
${singles}
<h3>Three lighting studies</h3>
<section id="studies">${prototypes.map((n,i)=>`<figure><figcaption>${["A · Retro","B · Low-poly","C · Comic"][i]}</figcaption><img src="${n}.png" alt="Study ${n}"></figure>`).join("")}</section>
<h3>Frame time on Chromium software rendering</h3>
<p>Shorter is better. Bars show the median of five runs. Lines show the range. Each study uses the opening fight.</p>
<div>${prototypes.map(n=>bar("Study "+n,looks.filter(r=>r.name===n))).join("")}</div><hr>
<div>${["early","dense"].map(s=>["before","after"].map(n=>bar((s==="early"?"Early":"Horde")+" · "+n,runs.filter(r=>r.scene===s&&r.name===n))).join("")).join("")}</div>
<p>The ranges overlap. These measurements do not establish phone performance.</p>
<script>document.querySelectorAll("button").forEach(button=>button.onclick=()=>{for(const b of document.querySelectorAll("button")){b.setAttribute("aria-pressed",String(b===button));document.getElementById(b.getAttribute("aria-controls")).hidden=b!==button}})</script></html>`;
fs.writeFileSync(dir+"/comparison.html",html);
fs.writeFileSync("/tmp/df-inline.html",html.replaceAll('src="','src="'+dir+'/'));
