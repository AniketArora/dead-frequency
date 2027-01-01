// Photographs generated maps: the helipad, a station, a compound and a cable tower on each seed.
// Usage: node scripts/map-capture.mjs <label> [yard|dune|fog] [seed,seed...]
// Needs the dev server (PORT, default 5191). Writes captures/<label>/<map>-<seed>-<spot>.png.
import puppeteer from "puppeteer-core";
import { mkdirSync, writeFileSync } from "node:fs";

const [label = "maps", map = "yard", seeds = "3,17,256"] = process.argv.slice(2);
const port = process.env.PORT ?? "5191";
const out = `captures/${label}`;
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium-browser",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage", "--ignore-gpu-blocklist"],
});
const layouts = [];
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/?renderer=${process.env.BACKEND ?? "webgl"}`, { timeout: 90000 });
  await page.waitForFunction(() => window.__GAME_DEBUG__ && window.__df?.().ready, { timeout: 180000 });
  for (const seed of seeds.split(",").map(Number)) {
    await page.evaluate(([m, s]) => {
      // The exploration scene on the chosen map.
      const d = window.__GAME_DEBUG__;
      return d.scene("exploration", s, m);
    }, [map, seed]);
    const layout = await page.evaluate(() => window.__GAME_DEBUG__.layout());
    layouts.push(layout);
    const spots = [["helipad", 0, 0]];
    if (layout?.stations) {
      spots.push(["station", layout.stations[0].x, layout.stations[0].z - 6]);
      if (layout.compounds[0]) spots.push(["compound", layout.compounds[0].x, layout.compounds[0].z]);
      if (layout.towers[0]) spots.push(["tower", layout.towers[0].x + 3, layout.towers[0].z + 3]);
      spots.push(["reactor", layout.reactor.x, layout.reactor.z + 12]);
    } else if (layout?.models) {
      for (const m of layout.models) spots.push([m.name, m.x + 6, m.z + 6]);
    }
    for (const [name, x, z] of spots) {
      await page.evaluate(([x, z]) => {
        const g = window.__df().game;
        g.px = x; g.pz = z;
        // A level-up card would hide the view.
        g.stats.xpGain && (g.xp = 0);
        g.overlay = { kind: "none" };
      }, [x, z]);
      await page.evaluate(() => window.__GAME_DEBUG__.step(2));
      await page.evaluate(() => window.__GAME_DEBUG__.camera(Math.PI * .25, 0));
      await page.screenshot({ path: `${out}/${map}-${seed}-${name}.png` });
      console.log(map, seed, name, x.toFixed(0), z.toFixed(0));
    }
  }
  if (errors.length) console.log("errors", errors.slice(0, 10));
} finally {
  writeFileSync(`${out}/layouts.json`, JSON.stringify(layouts, null, 2));
  await browser.close();
}
