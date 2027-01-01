// Captures every __GAME_DEBUG__ scene from fixed seeds and camera angles.
// Usage: node scripts/visual-capture.mjs <label> [scene,scene...]
// Writes captures/<label>/<viewport>-<scene>-<angle>.png and metrics.json.
import puppeteer from "puppeteer-core";
import { mkdirSync, writeFileSync } from "node:fs";

const [label = "candidate", only] = process.argv.slice(2);
const port = process.env.PORT ?? "5191";
const out = `captures/${label}`;
mkdirSync(out, { recursive: true });

const viewports = {
  desktop: { width: 1280, height: 720, deviceScaleFactor: 1 },
  phone: { width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
};
const plan = [
  ["exploration", [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5], 0],
  ["early", [0], 30],
  ["horde250", [0], 20],
  ["boss", [0], 30],
  ["upgrade", [0], 0],
  ["lab", [0, Math.PI], 0],
  ["animation", [Math.PI * 0.5], 50],
].filter(([s]) => !only || only.split(",").includes(s));
const which = (process.env.VIEWPORTS ?? "desktop").split(",");

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium-browser",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage", "--ignore-gpu-blocklist"],
});
const metrics = [];
try {
  for (const vp of which) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
    await page.setViewport(viewports[vp]);
    // GRAPHICS=reflections=ssr,bloom=off sets graphics controls before the game reads them.
    if (process.env.GRAPHICS) await page.evaluateOnNewDocument((pairs) => {
      for (const pair of pairs.split(",")) { const [k, v] = pair.split("="); localStorage.setItem("df-graphics-" + k, v); }
    }, process.env.GRAPHICS);
    await page.goto(`http://127.0.0.1:${port}/?renderer=${process.env.BACKEND ?? "webgl"}`, { timeout: 90000 });
    await page.waitForFunction(() => window.__GAME_DEBUG__ && window.__df?.().ready, { timeout: 120000 });
    for (const [scene, yaws, frames] of plan) {
      const t0 = Date.now();
      await page.evaluate(([s, seed]) => window.__GAME_DEBUG__.scene(s, seed), [scene, Number(process.env.SEED ?? 42)]);
      // PLAYER=x,z moves the operator before the first frame, to frame a particular spot.
      if (process.env.PLAYER) await page.evaluate(([x, z]) => { const g = window.__df().game; g.px = x; g.pz = z; }, process.env.PLAYER.split(",").map(Number));
      if (frames) await page.evaluate((n) => window.__GAME_DEBUG__.step(n), frames);
      for (const [i, yaw] of yaws.entries()) {
        await page.evaluate((y) => window.__GAME_DEBUG__.camera(y, 0), yaw);
        await page.evaluate(() => window.__GAME_DEBUG__.step(1));
        await page.screenshot({ path: `${out}/${vp}-${scene}-${i}.png` });
      }
      const s = await page.evaluate(() => {
        const r = window.__GAME_DEBUG__.inspect();
        return { stats: r.stats, enemies: r.gameplay.enemies, anim: r.animation.clip, camera: r.camera };
      });
      metrics.push({ vp, scene, loadMs: Date.now() - t0, ...s });
      console.log(vp, scene, s.stats.drawCalls, "calls", s.stats.triangles, "tris");
    }
    if (errors.length) console.log("errors", errors.slice(0, 10));
    await page.close();
  }
} finally {
  writeFileSync(`${out}/metrics.json`, JSON.stringify(metrics, null, 2));
  await browser.close();
}
