import puppeteer from "puppeteer-core";
import fs from "node:fs";

const out = process.env.PLAYTEST_OUT ?? "/root/deadfreq-play";
fs.mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium-browser",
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
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: Number(process.env.PLAYTEST_DPR ?? 2), isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (err) => errors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

const port = process.env.PORT ?? "5174";
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle0", timeout: 20000 });
await page.screenshot({ path: `${out}/01-menu.png` });

const clickText = async (text) => {
  await page.evaluate((label) => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label || b.ariaLabel === label);
    if (!btn) throw new Error(`No ${label} button on this screen`);
    btn.click();
  }, text);
};

// This run checks menus, secrets and the crypt, so the player is kept alive for all of it.
const deploy = async () => {
  await clickText("Deploy");
  await page.waitForFunction(() => window.__df()?.game, { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.__df().game;
    g.stats.maxHp.flat += 100000;
    g.hp = 100000;
  });
};

const dismiss = async () => {
  for (let i = 0; i < 12; i++) {
    const busy = await page.evaluate(() => {
      const cards = [...document.querySelectorAll("#offers .card, .panel .card")];
      const take = cards.find((c) => /Take|Accept|Leave|Compound|newWeapon|newTome|weapon|tome/.test(c.textContent ?? ""));
      const first = [...document.querySelectorAll("#offers .card, #st .card")].find((c) => c.textContent && !c.textContent.includes("Banish"));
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

await page.waitForFunction(() => window.__df?.()?.ready, { timeout: 20000 });
await deploy();
await new Promise((r) => setTimeout(r, 800));
await dismiss();

const kite = async (ms) => {
  const end = Date.now() + ms;
  let forward = true;
  while (Date.now() < end) {
    const key = forward ? "w" : "s";
    await page.keyboard.down(key);
    const slice = Math.min(2200, end - Date.now());
    const sliceEnd = Date.now() + slice;
    while (Date.now() < sliceEnd) {
      await dismiss();
      await new Promise((r) => setTimeout(r, 200));
    }
    await page.keyboard.up(key);
    forward = !forward;
  }
};

await kite(3600);
await page.screenshot({ path: `${out}/02-run.png` });

for (let i = 0; i < 80; i++) {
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
    return len < 1.2;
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
      snap.game.hp = Math.max(snap.game.hp, 80);
    }
  }
});
await page.keyboard.press("e");
await page.keyboard.down("w");
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: `${out}/02b-present.png` });
await page.keyboard.up("w");

await kite(7000);
await page.keyboard.press(" ");
await kite(2500);
for (let i = 0; i < 30; i++) {
  await page.evaluate(() => {
    const g = window.__df?.()?.game;
    if (g) g.hp = Math.max(g.hp, 80);
  });
  const leveled = await page.evaluate(() => (window.__df?.()?.game?.level ?? 1) >= 2);
  if (leveled) break;
  await kite(800);
}
await page.screenshot({ path: `${out}/03b-level.png` });
await dismiss();
await page.screenshot({ path: `${out}/03-move.png` });

const hud = await page.evaluate(() => document.querySelector("#hud")?.innerText ?? "");
const moved = await page.evaluate(() => {
  const g = window.__df?.()?.game;
  return g ? Math.hypot(g.px, g.pz) : 0;
});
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

for (let n = 0; n < 3; n++) {
  await dismiss();
  await page.evaluate(() => {
    const g = window.__df?.()?.game;
    if (!g) return;
    const boom = g.interact.find((it) => it.kind === "boom" && !it.used);
    if (!boom) return;
    g.hp = Math.max(g.hp, 80);
    g.px = boom.x;
    g.pz = boom.z;
  });
  await page.keyboard.press("e");
  await new Promise((r) => setTimeout(r, 200));
}
await page.screenshot({ path: `${out}/05b-boom.png` });

await page.evaluate(() => {
  const snap = window.__df?.();
  if (!snap) return;
  snap.save.unlocks = [...new Set([...(snap.save.unlocks ?? []), "map:dune", "map:fog"])];
  snap.save.silver = Math.max(snap.save.silver ?? 0, 20);
  if (snap.save.unlocks.includes("hat:santa")) snap.save.hat = "santa";
});
await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle0", timeout: 20000 });
await page.waitForFunction(() => window.__df?.()?.ready, { timeout: 20000 });
await clickText("Armory");
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim().startsWith("Boombox "));
  btn?.click();
});
await page.screenshot({ path: `${out}/05c-boombox.png` });
const boomBought = await page.evaluate(() => {
  const save = JSON.parse(localStorage.getItem("dead-frequency-save-v1") ?? "{}");
  const tracks = [...document.querySelectorAll("button")].some((b) => (b.textContent ?? "").trim() === "Static Yard");
  return Boolean((save.shop?.boombox ?? 0) > 0 || window.__df?.()?.save?.shop?.boombox) && tracks;
});
await clickText("Back");
await clickText("Run setup");
await clickText("Fog Cemetery");
await deploy();
await new Promise((r) => setTimeout(r, 800));
await dismiss();
await kite(2400);
await page.screenshot({ path: `${out}/06-fog.png` });

for (let i = 0; i < 80; i++) {
  await dismiss();
  const done = await page.evaluate(() => {
    const snap = window.__df?.();
    const g = snap?.game;
    if (!g) return false;
    const mask = g.interact.find((it) => it.kind === "oldmask");
    if (!mask) return true;
    g.hp = Math.max(g.hp, 80);
    const dx = mask.x - g.px;
    const dz = mask.z - g.pz;
    const len = Math.hypot(dx, dz) || 1;
    g.px += (dx / len) * 1.4;
    g.pz += (dz / len) * 1.4;
    return len < 1.2;
  });
  if (done) break;
  await new Promise((r) => setTimeout(r, 80));
}
await kite(1200);

const walkTo = async (kind) => {
  for (let i = 0; i < 90; i++) {
    await dismiss();
    const done = await page.evaluate((want) => {
      const snap = window.__df?.();
      const g = snap?.game;
      if (!g || g.over) return true;
      const it = g.interact.find((row) => row.kind === want && !row.used);
      if (!it) return true;
      g.hp = Math.max(g.hp, 80);
      const dx = it.x - g.px;
      const dz = it.z - g.pz;
      const len = Math.hypot(dx, dz) || 1;
      g.px += (dx / len) * 1.6;
      g.pz += (dz / len) * 1.6;
      return len < 1.2;
    }, kind);
    if (done) break;
    await new Promise((r) => setTimeout(r, 80));
  }
  await page.keyboard.press("e");
  await new Promise((r) => setTimeout(r, 200));
};

await walkTo("cryptkey");
await walkTo("crypt");
await page.evaluate(() => {
  const g = window.__df?.()?.game;
  if (!g) return;
  g.cryptKey = true;
  const crypt = g.interact.find((it) => it.kind === "crypt") ?? g.stashInteract?.find((it) => it.kind === "crypt");
  if (crypt && !g.inVault) {
    g.px = crypt.x;
    g.pz = crypt.z;
  }
});
await page.evaluate(() => document.querySelector("#use")?.dispatchEvent(new Event("click")));
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: `${out}/07a-crypt-in.png` });
await page.evaluate(() => {
  const g = window.__df?.()?.game;
  if (g) g.gold = 1e6;
});
for (let n = 0; n < 40; n++) {
  const left = await page.evaluate(() => window.__df?.()?.game?.vaultLeft ?? 0);
  if (!left) break;
  await page.evaluate(() => {
    const g = window.__df?.()?.game;
    if (!g) return;
    const it = g.interact.find((row) => row.vault);
    if (!it) return;
    g.hp = Math.max(g.hp, 80);
    g.px = it.x;
    g.pz = it.z;
  });
  await page.evaluate(() => document.querySelector("#use")?.dispatchEvent(new Event("click")));
  await dismiss();
}
await dismiss();
await page.screenshot({ path: `${out}/07b-crypt.png` });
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
const crypt = await page.evaluate(() => {
  const save = JSON.parse(localStorage.getItem("dead-frequency-save-v1") ?? "{}");
  const snap = window.__df?.();
  return Boolean(
    (save.quests?.includes("q-snek") && save.quests?.includes("q-steelpot")) ||
      (snap?.save?.quests?.includes("q-snek") && snap?.save?.quests?.includes("q-steelpot")),
  );
});
const boombox = await page.evaluate(() => {
  const save = JSON.parse(localStorage.getItem("dead-frequency-save-v1") ?? "{}");
  const snap = window.__df?.();
  return Boolean(save.unlocks?.includes("shop:boombox") || snap?.save?.unlocks?.includes("shop:boombox"));
});
const armory = fs.existsSync(`${out}/01c-armory.png`);

fs.writeFileSync(
  `${out}/play.json`,
  JSON.stringify({ errors, hud, fogHud, canvas, mask, hatOn, santa, boombox, boomBought, crypt, armory, moved, url: page.url() }, null, 2),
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
if (!boombox) {
  console.error("boombox not unlocked");
  process.exit(1);
}
if (!boomBought) {
  console.error("boombox not bought");
  process.exit(1);
}
if (!crypt) {
  console.error("crypt quests not completed");
  process.exit(1);
}
if (hud.includes("Overrun")) {
  console.error("yard run died during playtest");
  process.exit(1);
}
if (moved < 8) {
  console.error("player did not move during playtest");
  process.exit(1);
}
if (!hud.includes("LV 2") && !hud.includes("LV 3") && !hud.includes("LV 4")) {
  console.error("yard run did not level up");
  process.exit(1);
}
console.log(hud);
console.log("--- fog ---");
console.log(fogHud);
console.log("ok", canvas, "mask", mask, "hat", hatOn);
