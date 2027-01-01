// Repeatable horde benchmark through __GAME_DEBUG__: node scripts/horde-bench.mjs [frames]
// Software rendering (SwiftShader) measures CPU-side cost only. Run on real hardware for GPU numbers.
import puppeteer from "puppeteer-core";
import { mkdirSync, writeFileSync } from "node:fs";
const frames = Number(process.argv[2] ?? 60), port = process.env.PORT ?? "5191";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium-browser",
  args: ["--no-sandbox", "--disable-dev-shm-usage", ...(process.env.GPU ? [] : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])],
});
const rows = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`http://127.0.0.1:${port}/?renderer=${process.env.BACKEND ?? (process.env.GPU ? "auto" : "webgl")}`, { timeout: 90000 });
  await page.waitForFunction(() => window.__GAME_DEBUG__ && window.__df?.().ready, { timeout: 120000 });
  for (const scene of ["horde100", "horde250", "horde500"]) {
    await page.evaluate((s) => window.__GAME_DEBUG__.scene(s, 42), scene);
    const r = await page.evaluate((n) => window.__GAME_DEBUG__.benchmark(n, 10), frames);
    rows.push(r);
    console.log(scene, r.enemies, "enemies", r.fps.toFixed(1), "fps p50", r.p50.toFixed(1), "p95", r.p95.toFixed(1), "sim", r.simulationMs.toFixed(2), "cpu", r.cpuMs.toFixed(2), r.drawCalls, "calls", r.triangles, "tris", Math.round((r.memory.heapBytes ?? 0) / 1e6), "MB heap");
  }
} finally {
  mkdirSync("captures", { recursive: true });
  writeFileSync("captures/horde-bench.json", JSON.stringify(rows, null, 2));
  await browser.close();
}
