import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium-browser",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  await page.setViewport({ width: 960, height: 540 });
  await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5173}`);
  await page.waitForFunction(() => window.__df?.().ready);
  await page.click("#go");
  await page.waitForFunction(() => window.__df().game?.enemies.length > 0);
  const samples = await page.evaluate(async () => {
    const { game, save } = window.__df();
    game.overlay = { kind: "pause" };
    const view = window.__view;
    const { startRun, step, terrainY } = await import("/src/sim/game.ts");
    const run = startRun({map:"yard", tier:1, charId:"scout", clock:1, seed:42, save});
    const base = game.enemies[0];
    view.buildMap(run);
    const results = [];
    for (const [enemies, drops, live, mixed=false] of [[5,0,false], [120,400,false], [120,400,true], [120,400,true,true]]) {
      const g = structuredClone(run);
      g.enemies = Array.from({length:enemies}, (_,i) => {
        const x = Math.cos(i * 2.39) * (5 + i/9), z = Math.sin(i * 2.39) * (5 + i/9);
        return {...structuredClone(base), id:g.nextEnemy++, x, z,
          kind:mixed ? ["ghost","crawler","scorpion","bonewalker","mummy","shambler"][i%6] : "shambler",
          flying:mixed && i%6===0, y:terrainY(g,x,z), hp:1000, maxHp:1000, speed:2};
      });
      g.pickups = Array.from({length:drops}, (_,i) => ({
        x: Math.cos(i*4.29) * (10+i/32), z: Math.sin(i*4.29) * (10+i/32),
        kind:i%2 ? "gold" : "xp", value:1,
      }));
      const input = {mx:0,mz:0,jump:false,slam:false,flex:false};
      const intervals = [], updates = [], renders = [];
      let previous = 0;
      for (let frame=0; frame<60; frame++) {
        const now = await new Promise(requestAnimationFrame);
        const start = performance.now();
        if (live) step(g,input,1/30,save);
        const updated = performance.now();
        view.sync(g);
        if (frame >= 24) {
          intervals.push(now-previous);
          updates.push(updated-start);
          renders.push(performance.now()-updated);
        }
        previous = now;
      }
      if (g.overlay.kind !== "none" || g.enemies.length !== enemies) throw Error("Combat sample interrupted");
      const active = [...view.crowds.values()].filter(crowd => crowd.count);
      if (active.length !== (mixed ? 6 : 1)) throw Error("Missing enemy models in combat sample");
      const visible = active.reduce((sum,crowd) => sum + crowd.count,0);
      const pct = (values, q=.5) => +values.sort((a,b) => a-b)[Math.floor(values.length*q)].toFixed(2);
      const { drawCalls: calls, triangles } = view.renderer.info.render;
      results.push({enemies, drops, live, mixed, visible, calls, triangles, width:view.renderer.domElement.width,
        medianMs:pct(intervals), p95Ms:pct(intervals,.95), simMs:pct(updates), syncMs:pct(renders)});
    }
    return results;
  });
  if (errors.length) throw new Error(errors.join("\n"));
  console.table(samples);
  if (process.env.SHOT) await page.screenshot({path:process.env.SHOT});
} finally {
  await browser.close();
}
