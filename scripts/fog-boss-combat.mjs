import puppeteer from "puppeteer-core";
import fs from "node:fs";

const out = "/root/deadfreq-play";
fs.mkdirSync(out, { recursive: true });

const log = (row) => {
  process.stdout.write(`${JSON.stringify(row)}\n`);
};

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/chromium-browser",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--window-size=390,844"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (err) => errors.push(String(err)));
await page.goto("http://127.0.0.1:5174/", { waitUntil: "networkidle0", timeout: 20000 });
await page.waitForFunction(() => window.__df?.()?.ready, { timeout: 20000 });
await page.evaluate(() => {
  const snap = window.__df?.();
  if (!snap) return;
  snap.save.unlocks = [...new Set([...(snap.save.unlocks ?? []), "map:fog", "map:dune"])];
  snap.save.runs = Math.max(snap.save.runs ?? 0, 3);
});
await page.goto("http://127.0.0.1:5174/", { waitUntil: "networkidle0", timeout: 20000 });
await page.waitForFunction(() => window.__df?.()?.ready, { timeout: 20000 });

const clickText = async (text) => {
  await page.evaluate((label) => {
    const btn = [...document.querySelectorAll("button")].find((b) => (b.textContent ?? "") === label);
    btn?.click();
  }, text);
};

const dismiss = async () => {
  for (let i = 0; i < 10; i++) {
    const busy = await page.evaluate(() => {
      const overlay = window.__df?.()?.game?.overlay?.kind ?? "none";
      if (overlay === "dead" || overlay === "won") return false;
      const first = [...document.querySelectorAll("#offers .card, .panel .card")].find((c) => {
        const t = c.textContent ?? "";
        return t && !t.includes("Banish") && !t.includes("locked") && t !== "Return";
      });
      first?.click();
      return Boolean(document.querySelector("#hud.busy"));
    });
    if (!busy) break;
    await new Promise((r) => setTimeout(r, 150));
  }
};

const tank = () =>
  page.evaluate(() => {
    const g = window.__df?.()?.game;
    if (!g) return;
    g.stats.maxHp.flat = 1e6;
    g.hp = 1e6;
  });

const snap = () =>
  page.evaluate(() => {
    const live = window.__df?.();
    const g = live?.game;
    const boss = g?.enemies.find((e) => e.kind === "final" || e.boss);
    return {
      hasGame: Boolean(g),
      map: g?.map ?? "",
      phase: g?.phase ?? "",
      inVault: g?.inVault ?? false,
      overlay: g?.overlay?.kind ?? "",
      over: g?.over ?? false,
      hp: g?.hp ?? 0,
      maxHp: g ? g.stats.maxHp.flat : 0,
      bossHp: boss?.hp ?? 0,
      bossMax: boss?.maxHp ?? 0,
      portal: Boolean(g?.interact.some((it) => it.kind === "portal")),
      kills: g?.kills ?? 0,
      lamps: g?.zones.filter((z) => z.kind === "lamp").length ?? 0,
      speed: boss?.speed ?? 0,
      kb: boss?.kb ?? 0,
      hud: document.querySelector("#hud")?.innerText ?? "",
    };
  });

const maps = await page.evaluate(() => [...document.querySelectorAll("#maps button")].map((b) => b.textContent));
await clickText("Fog Cemetery");
await clickText("Deploy");
await new Promise((r) => setTimeout(r, 900));
await dismiss();
await tank();

const entered = await page.evaluate(() => {
  const g = window.__df?.()?.game;
  if (!g) return { ok: false, reason: "no game" };
  g.cryptKey = true;
  const crypt = g.interact.find((it) => it.kind === "crypt");
  if (!crypt) return { ok: false, reason: "no crypt", map: g.map, kinds: [...new Set(g.interact.map((it) => it.kind))] };
  g.px = crypt.x;
  g.pz = crypt.z;
  return { ok: true, map: g.map, x: crypt.x, z: crypt.z };
});
await page.evaluate(() => document.querySelector("#use")?.dispatchEvent(new Event("click")));
await new Promise((r) => setTimeout(r, 300));
await dismiss();
await tank();

await page.evaluate(() => {
  const g = window.__df?.()?.game;
  if (!g) return;
  g.phase = "swarm";
  g.swarmT = 0;
  g.vaultOpened = true;
  if (g.inVault && !g.interact.some((it) => it.kind === "portal")) g.interact.push({ kind: "portal", x: 0, z: 12 });
  const portal = g.interact.find((it) => it.kind === "portal");
  if (portal) {
    g.px = portal.x;
    g.pz = portal.z;
  }
});
await page.evaluate(() => document.querySelector("#use")?.dispatchEvent(new Event("click")));
await new Promise((r) => setTimeout(r, 400));
await dismiss();
await tank();

const room = { maps, entered, ...(await snap()) };
await page.screenshot({ path: `${out}/08-fog-boss.png` });
log({ step: "room", room });

await page.evaluate(() => {
  const g = window.__df?.()?.game;
  if (!g) return;
  g.stats.damage.mul = 80;
  g.stats.attackSpeed.mul = 4;
  const boss = g.enemies.find((e) => e.boss);
  if (boss) {
    g.px = boss.x;
    g.pz = boss.z + 2;
  }
});

let after = await snap();
const trail = [];
for (let i = 0; i < 180; i++) {
  await dismiss();
  await tank();
  await page.evaluate(() => {
    const g = window.__df?.()?.game;
    if (!g || g.overlay.kind === "dead" || g.overlay.kind === "won") return;
    const boss = g.enemies.find((e) => e.boss && e.hp > 0);
    if (boss) {
      g.px = boss.x;
      g.pz = boss.z + 1.6;
    }
  });
  after = await snap();
  if (i % 10 === 0 || after.overlay === "dead" || after.overlay === "won" || after.portal || !after.hasGame) {
    trail.push({ i, ...after, hud: after.hud.slice(0, 80) });
    log({ step: "tick", i, hp: after.hp, bossHp: after.bossHp, overlay: after.overlay, kills: after.kills, portal: after.portal, phase: after.phase, hasGame: after.hasGame });
  }
  if (!after.hasGame) break;
  if (after.overlay === "dead" || after.over) break;
  if (after.portal && after.bossHp <= 0 && after.phase === "bossmap") break;
  await new Promise((r) => setTimeout(r, 200));
}
await page.screenshot({ path: `${out}/09-fog-win-portal.png` });

await page.evaluate(() => {
  const g = window.__df?.()?.game;
  const portal = g?.interact.find((it) => it.kind === "portal");
  if (g && portal) {
    g.px = portal.x;
    g.pz = portal.z;
  }
});
await page.evaluate(() => document.querySelector("#use")?.dispatchEvent(new Event("click")));
await new Promise((r) => setTimeout(r, 300));
const won = await page.evaluate(() => ({
  over: window.__df?.()?.game?.over ?? false,
  overlay: window.__df?.()?.game?.overlay?.kind ?? "",
  hud: document.querySelector("#over")?.innerText ?? "",
}));
await page.screenshot({ path: `${out}/10-fog-win.png` });
const result = { errors, maps, entered, room, after, won, trail };
fs.writeFileSync(`${out}/fog-boss.json`, JSON.stringify(result, null, 2));
log({ step: "done", won, after: { ...after, hud: after.hud.slice(0, 120) } });
await browser.close();
if (errors.length || room.map !== "fog" || room.phase !== "bossmap" || !after?.portal || won.overlay !== "won" || (after.kills ?? 0) < 1) process.exit(1);
