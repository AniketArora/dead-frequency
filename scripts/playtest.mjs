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

const dismiss = async () => {
  for (let i = 0; i < 12; i++) {
    const busy = await page.evaluate(() => {
      const cards = [...document.querySelectorAll("#offers .card, .panel .card")];
      const take = cards.find((c) => /Take|Accept|Leave|Compound|newWeapon|newTome|weapon|tome/.test(c.textContent ?? ""));
      const first = [...document.querySelectorAll("#offers .card")].find((c) => c.textContent && !c.textContent.includes("Banish"));
      (first ?? take)?.click();
      return Boolean(document.querySelector("#hud.busy") || document.querySelector("#over .panel"));
    });
    if (!busy) break;
    await new Promise((r) => setTimeout(r, 200));
  }
};

await clickText("Locker");
await page.screenshot({ path: `${out}/01b-locker.png` });
await clickText("Back");

await clickText("Armory");
await page.screenshot({ path: `${out}/01c-armory.png` });
await clickText("Back");

await clickText("Deploy");
await new Promise((r) => setTimeout(r, 2500));
await dismiss();
await page.screenshot({ path: `${out}/02-run.png` });

for (let i = 0; i < 60; i++) {
  await dismiss();
  const done = await page.evaluate(() => {
    const snap = window.__df?.();
    const g = snap?.game;
    if (!g) return false;
    const present = g.interact.find((it) => it.kind === "present");
    if (!present) return true;
    g.hp = Math.max(g.hp, 80);
    const dx = present.x - g.px;
    const dz = present.z - g.pz;
    const len = Math.hypot(dx, dz) || 1;
    g.px += (dx / len) * 1.6;
    g.pz += (dz / len) * 1.6;
    return false;
  });
  if (done) break;
  await new Promise((r) => setTimeout(r, 80));
}
await page.evaluate(() => {
  const snap = window.__df?.();
  if (snap?.game) {
    const present = snap.game.interact.find((it) => it.kind === "present");
    if (present) {
      snap.game.px = present.x;
      snap.game.pz = present.z;
    }
  }
});
await page.keyboard.press("e");
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: `${out}/02b-present.png` });

await page.keyboard.down("w");
await new Promise((r) => setTimeout(r, 1800));
await page.keyboard.up("w");
await page.keyboard.press(" ");
await new Promise((r) => setTimeout(r, 4500));
await dismiss();
await page.screenshot({ path: `${out}/03-move.png` });

const hud = await page.evaluate(() => document.querySelector("#hud")?.innerText ?? "");
const canvas = await page.evaluate(() => {
  const c = document.querySelector("canvas");
  return c ? { w: c.width, h: c.height } : null;
});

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
  const snap = window.__df?.();
  if (!snap) return;
  snap.save.unlocks = [...new Set([...(snap.save.unlocks ?? []), "map:dune", "map:fog", "hat:santa"])];
  snap.save.hat = "santa";
});
await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
await page.goto(`http://127.0.0.1:${port}/?fast=1`, { waitUntil: "networkidle0", timeout: 20000 });
await clickText("Fog Cemetery");
await clickText("Deploy");
await new Promise((r) => setTimeout(r, 2500));
await dismiss();
await page.screenshot({ path: `${out}/06-fog.png` });

for (let i = 0; i < 80; i++) {
  await dismiss();
  const done = await page.evaluate(() => {
    const snap = window.__df?.();
    const g = snap?.game;
    if (!g) return false;
    const mask = g.interact.find((it) => it.kind === "oldmask");
    if (!mask) return true;
    const dx = mask.x - g.px;
    const dz = mask.z - g.pz;
    const len = Math.hypot(dx, dz) || 1;
    g.px += (dx / len) * 1.4;
    g.pz += (dz / len) * 1.4;
    return false;
  });
  if (done) break;
  await new Promise((r) => setTimeout(r, 80));
}
await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: `${out}/07-mask.png` });
const fogHud = await page.evaluate(() => document.querySelector("#hud")?.innerText ?? "");
const mask = await page.evaluate(() => {
  const save = JSON.parse(localStorage.getItem("dead-frequency-save-v1") ?? "{}");
  const snap = window.__df?.();
  return Boolean(
    save.unlocks?.includes("item:oldmask") ||
      save.quests?.includes("q-mask") ||
      snap?.save?.unlocks?.includes("item:oldmask"),
  );
});
const hatOn = await page.evaluate(() => Boolean(window.__df?.()?.game?.hat === "santa" || window.__df?.()?.save?.hat === "santa"));
const santa = await page.evaluate(() => {
  const save = JSON.parse(localStorage.getItem("dead-frequency-save-v1") ?? "{}");
  const snap = window.__df?.();
  return Boolean(save.unlocks?.includes("hat:santa") || snap?.save?.unlocks?.includes("hat:santa"));
});
const armory = fs.existsSync(`${out}/01c-armory.png`);

fs.writeFileSync(
  `${out}/play.json`,
  JSON.stringify({ errors, hud, fogHud, canvas, mask, hatOn, santa, armory, url: page.url() }, null, 2),
);
await browser.close();
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
if (!mask) {
  console.error("mask not collected");
  process.exit(1);
}
if (!santa) {
  console.error("santa hat not unlocked");
  process.exit(1);
}
if (hud.includes("Overrun")) {
  console.error("yard run died during playtest");
  process.exit(1);
}
console.log(hud);
console.log("--- fog ---");
console.log(fogHud);
console.log("ok", canvas, "mask", mask, "hat", hatOn);
