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
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Deploy");
  btn?.click();
});
await new Promise((r) => setTimeout(r, 1500));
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

fs.writeFileSync(
  `${out}/play.json`,
  JSON.stringify({ errors, hud, canvas, url: page.url() }, null, 2),
);
await browser.close();
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(hud);
console.log("ok", canvas);
