import puppeteer from "puppeteer-core";
import fs from "node:fs";

const out = "/root/deadfreq-play";
fs.mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/chromium-browser",
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-gpu",
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--window-size=390,844",
  ],
});

const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (err) => errors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

const port = process.env.PORT ?? "5174";
await page.goto(`http://127.0.0.1:${port}/?fast=1`, { waitUntil: "networkidle0", timeout: 20000 });
await page.screenshot({ path: `${out}/01-menu.png` });

const clickText = async (text) => {
  await page.evaluate((label) => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent === label);
    btn?.click();
  }, text);
};

await clickText("Deploy");
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: `${out}/02-run.png` });

await page.keyboard.down("w");
await new Promise((r) => setTimeout(r, 1800));
await page.keyboard.up("w");
await page.keyboard.press(" ");
await new Promise((r) => setTimeout(r, 4500));
await page.screenshot({ path: `${out}/03-move.png` });

const hud = await page.evaluate(() => document.querySelector("#hud")?.innerText ?? "");
const canvas = await page.evaluate(() => {
  const c = document.querySelector("canvas");
  return c ? { w: c.width, h: c.height } : null;
});

await page.evaluate(() => {
  const cards = [...document.querySelectorAll("#offers .card, .panel .card")];
  cards[0]?.click();
});
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: `${out}/04-after.png` });

const stick = await page.$("#stick");
if (stick) {
  const box = await stick.boundingBox();
  if (box) {
    await page.touchscreen.touchStart(box.x + box.width / 2, box.y + box.height / 2);
    await page.touchscreen.touchMove(box.x + box.width / 2 + 36, box.y + box.height / 2);
    await new Promise((r) => setTimeout(r, 700));
    await page.touchscreen.touchEnd();
  }
}
await page.screenshot({ path: `${out}/05-stick.png` });

await page.evaluate(() => {
  const raw = localStorage.getItem("dead-frequency-save-v1");
  const save = raw ? JSON.parse(raw) : { unlocks: [] };
  save.unlocks = [...new Set([...(save.unlocks ?? []), "map:dune", "map:fog"])];
  localStorage.setItem("dead-frequency-save-v1", JSON.stringify(save));
});
await page.goto(`http://127.0.0.1:${port}/?fast=1`, { waitUntil: "networkidle0", timeout: 20000 });
await clickText("Fog Cemetery");
await clickText("Deploy");
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: `${out}/06-fog.png` });
const fogHud = await page.evaluate(() => document.querySelector("#hud")?.innerText ?? "");

fs.writeFileSync(
  `${out}/play.json`,
  JSON.stringify({ errors, hud, fogHud, canvas, url: page.url() }, null, 2),
);
await browser.close();
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(hud);
console.log("--- fog ---");
console.log(fogHud);
console.log("ok", canvas);
