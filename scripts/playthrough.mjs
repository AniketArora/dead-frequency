// Plays the live game in a browser with real keys and touches, and checks what a player would notice.
//
//   bun run dev            (in another terminal)
//   bun run verify         BASE=http://127.0.0.1:5173 OUT=/tmp/dead-frequency CHROME_PATH=... ONLY=chest,fog BACKEND=webgl
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";

/** Players get WebGPU, so the checks run on it too. It refuses shaders that the WebGL fallback draws without a word. */
const webgl = process.env.BACKEND === "webgl";
const base = (process.env.BASE ?? `http://127.0.0.1:${process.env.PORT ?? 5173}`) + (webgl ? "/?renderer=webgl" : "");
const out = process.env.OUT ?? "/tmp/dead-frequency";
const only = process.env.ONLY?.split(",");
mkdirSync(out, { recursive: true });

const KEY = "dead-frequency-save-v1";
const explorer = { unlocks: ["map:dune", "map:fog"], silver: 200, runs: 3 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Chromium's notes about its own software renderer are not the game's errors. */
const noise = /ReadPixels|GPU stall|swiftshader|apple-mobile|Driver Message/i;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium-browser",
  protocolTimeout: 600000,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "--use-angle=swiftshader",
    ...(webgl ? ["--use-gl=angle"] : ["--enable-unsafe-webgpu", "--enable-features=Vulkan,WebGPU", "--use-webgpu-adapter=swiftshader", "--use-vulkan=swiftshader", "--ignore-gpu-blocklist"])],
});

const phone = { width: 390, height: 844, isMobile: true, hasTouch: true };
const desk = { width: 1280, height: 720 };

/** A fresh browser profile, on the title screen and ready to deploy. */
async function visit({ view = desk, save = null, blocked = false } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e).slice(0, 500)));
  page.on("console", (m) => { if (m.type() === "error" && !noise.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  page.setDefaultTimeout(180000);
  await page.setViewport({ deviceScaleFactor: 1, ...view });
  await page.evaluateOnNewDocument((key, save, blocked) => {
    Object.assign(window, { notices: [], banners: [], covered: 0 });
    new MutationObserver((changes) => {
      for (const { target, addedNodes } of changes) {
        for (const node of addedNodes) if (node.className === "notice") window.notices.push(node.textContent);
        if (target.id === "banner" && addedNodes.length) window.banners.push(target.firstChild.textContent);
      }
    }).observe(document, { childList: true, subtree: true });
    // A quest line that opens over a banner hides the one thing the player should be reading.
    setInterval(() => {
      const banner = document.querySelector("#banner")?.getAnimations()[0];
      window.covered += Number(!!document.querySelector("#toast.show") && banner?.playState === "running" && banner.currentTime > 400);
    }, 100);
    if (blocked) for (const call of ["getItem", "setItem", "removeItem"]) Storage.prototype[call] = () => { throw new DOMException("blocked", "SecurityError"); };
    else if (save) localStorage.setItem(key, JSON.stringify(save));
  }, KEY, save, blocked);
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__df?.().ready);
  return { page, errors, snap: (name) => page.screenshot({ path: `${out}/${name}.png` }), close: () => context.close() };
}

const click = (page, selector) => page.evaluate((s) => {
  const node = document.querySelector(s);
  if (!node) throw new Error(`nothing matches ${s}`);
  node.click();
}, selector);
const run = (page, fn, ...args) => page.evaluate(fn, ...args);
/** Whether the game still thinks a slide key is down. */
const slideHeld = (page) => run(page, async () => (await import("/src/controls.ts")).input.slide);
/** Whether two parts of the page lie on top of each other. */
const overlap = (page, a, b) => run(page, (a, b) => {
  const [p, q] = [a, b].map((s) => document.querySelector(s).getBoundingClientRect());
  return p.width * q.width > 0 && p.right > q.left && q.right > p.left && p.bottom > q.top && q.bottom > p.top;
}, a, b);
const until = (page, fn, ...args) => page.waitForFunction(fn, { polling: 80 }, ...args);
/** Boss line against the operator mesh, the boss mesh, and the touch controls. */
const bossPlate = (page) => run(page, () => {
  const g = window.__df().game, cam = window.__view.camera;
  const plate = document.querySelector("#banner").getBoundingClientRect();
  const bar = document.querySelector("#boss").getBoundingClientRect();
  const hit = (a, b) => b && a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top;
  const screen = (x, y, z) => {
    const v = cam.position.clone().set(x, y, z).project(cam);
    return { x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight };
  };
  const boxOf = (x, y, z, hw, h) => {
    const pts = [];
    for (const dx of [-hw, hw]) for (const dy of [0.04, h * .5, h]) for (const dz of [-hw, hw]) pts.push(screen(x + dx, y + dy, z + dz));
    return { left: Math.min(...pts.map((p) => p.x)), right: Math.max(...pts.map((p) => p.x)), top: Math.min(...pts.map((p) => p.y)), bottom: Math.max(...pts.map((p) => p.y)) };
  };
  const player = boxOf(g.px, g.py, g.pz, .42, 1.85);
  const boss = g.enemies.find((e) => e.boss && e.hp > 0);
  const foe = boss ? boxOf(boss.x, boss.y, boss.z, Math.max(boss.r, .7) * 1.25, 4.4) : null;
  const hud = ["#pulse", "#slide", "#jump", "#slam", ".stick"]
    .map((sel) => [sel, document.querySelector(sel)])
    .filter(([, node]) => node && node.getBoundingClientRect().width && getComputedStyle(node).display !== "none")
    .map(([sel, node]) => [sel, node.getBoundingClientRect()]);
  return {
    width: innerWidth, height: innerHeight, text: document.querySelector("#banner").innerText,
    top: plate.top, bottom: plate.bottom, left: plate.left, bar: bar.bottom,
    hudHit: hud.filter(([, box]) => hit(plate, box)).map(([sel]) => sel),
    playerHit: hit(plate, player), bossHit: foe ? hit(plate, foe) : false,
  };
});
const holdBanner = (page) => run(page, () => {
  const el = document.querySelector("#banner");
  el.getAnimations().forEach((a) => a.cancel());
  el.style.opacity = "1";
  el.style.transform = "translate(-50%,0)";
});

async function deploy(page, map) {
  if (map) {
    await click(page, "#setup");
    await page.waitForSelector("#maps button");
    await run(page, (name) => [...document.querySelectorAll("#maps button")].find((b) => b.textContent.includes(name)).click(), map);
    await click(page, "#go");
  } else await page.keyboard.press("Enter");
  await until(page, () => window.__df().game?.runT > 0);
}

/** An empty field and a player nothing can kill, so one thing at a time can be checked. */
const quiet = (page) => run(page, () => {
  const g = window.__df().game;
  g.stats.enemyAmount.mul = 0;
  g.enemies = [];
  g.pickups = [];
  g.xp = -1e9;
  g.stats.maxHp.flat += 1e5;
  g.hp = 1e5;
});

const checks = {
  async title() {
    const { page, errors, snap, close } = await visit();
    assert.match(await page.$eval("#hud", (h) => h.textContent), /Deploy/);
    await snap("title-desktop");
    await deploy(page);
    assert.equal(await run(page, () => !!window.__view.renderer.backend.isWebGPUBackend), !webgl, "the game picked the other renderer");
    await until(page, () => document.querySelector("#hint")?.textContent.length > 8);
    assert.match(await page.$eval("#hint", (h) => h.textContent), /WASD to move.*Weapons fire automatically/, "the first hint teaches the controls");
    await snap("opening-desktop");
    assert.deepEqual(errors, []);
    await close();
  },

  async slide() {
    const { page, errors, snap, close } = await visit();
    await deploy(page);
    await quiet(page);
    for (const key of ["Control", "c"]) {
      const from = await run(page, () => ({ x: window.__df().game.px, z: window.__df().game.pz }));
      await page.keyboard.down("w");
      await wait(500);
      await page.keyboard.down(key);
      await until(page, () => window.__df().game.sliding);
      if (key === "c") await snap("slide-desktop");
      // The window losing focus never sends a key-up, so the game has to let go by itself.
      await run(page, () => window.dispatchEvent(new Event("blur")));
      assert.equal(await slideHeld(page), false, `${key} stayed down after the window lost focus`);
      await page.keyboard.up(key);
      await page.keyboard.up("w");
      assert.ok(await run(page, (from) => Math.hypot(window.__df().game.px - from.x, window.__df().game.pz - from.z) > 2, from), `${key} did not move the player`);
      if (await page.$("#ok")) await click(page, "#ok");
      await until(page, () => window.__df().game.overlay.kind === "none");
      await wait(1800);
    }
    await page.keyboard.down("w");
    await page.keyboard.down("Control");
    await until(page, () => window.__df().game.sliding);
    await page.keyboard.press("Escape");
    await until(page, () => window.__df().game.overlay.kind === "pause");
    assert.equal(await slideHeld(page), false, "pausing must release the slide");
    await click(page, "#ok");
    await until(page, () => window.__df().game.overlay.kind === "none");
    // Pause freezes the last pose. The next stepped frame is what shows whether slide came back.
    const resumedAt = await run(page, () => window.__df().game.runT);
    await until(page, (t) => window.__df().game.runT > t, resumedAt);
    assert.equal(await run(page, () => window.__df().game.sliding), false, "the slide came back after the pause");
    assert.equal(await slideHeld(page), false, "the slide key came back after the pause");
    await page.keyboard.up("Control");
    await page.keyboard.up("w");
    await page.keyboard.press("Escape");
    await until(page, () => window.__df().game.overlay.kind === "pause");
    await page.waitForSelector("#over .panel.pause");
    const haptics = await run(page, () => {
      const row = [...document.querySelectorAll("#over .settings button")].find((node) => /Haptics/.test(node.textContent));
      const scroller = document.querySelector("#over .scroller");
      const resume = document.querySelector("#ok").getBoundingClientRect();
      row.scrollIntoView({ block: "nearest" });
      const box = row.getBoundingClientRect(), view = scroller.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, viewTop: view.top, viewBottom: view.bottom, resumeTop: resume.top };
    });
    assert.ok(haptics.top >= haptics.viewTop - 1 && haptics.bottom <= haptics.viewBottom + 1, "Haptics is cut off in the pause list");
    assert.ok(haptics.bottom <= haptics.resumeTop + 1, "Haptics sits under Resume");
    await snap("pause-desktop");
    await click(page, "#ok");
    await until(page, () => window.__df().game.overlay.kind === "none");
    assert.deepEqual(errors, []);
    await close();
  },

  async chest() {
    const { page, errors, snap, close } = await visit({ view: phone });
    await deploy(page, "Station 07");
    await quiet(page);
    await run(page, () => {
      const g = window.__df().game;
      const chest = g.interact.find((i) => i.kind === "chest" && !i.free);
      g.gold = 1e4;
      g.interact = [chest];
      chest.x = g.px;
      chest.z = g.pz;
    });
    await until(page, () => document.querySelector("#use.show")?.textContent === "OPEN");
    assert.equal(await run(page, () => window.__df().game.gold), 1e4);
    await page.tap("#use");
    await until(page, () => window.__df().game.overlay.kind === "chest");
    await wait(900);
    await snap("chest-spin-phone");
    await run(page, () => [...document.querySelectorAll("#over button")].find((b) => /skip/i.test(b.textContent)).click());
    await wait(900);
    await snap("chest-reward-phone");
    await click(page, "#ok");
    await until(page, () => window.__df().game.overlay.kind === "none");
    const after = await run(page, () => ({ gold: window.__df().game.gold, items: Object.keys(window.__df().game.items).length, opened: window.__df().game.chestsOpened }));
    assert.ok(after.items >= 1 && after.opened === 1 && after.gold < 1e4, JSON.stringify(after));
    assert.deepEqual(errors, []);
    await close();
  },

  async moai() {
    const { page, errors, snap, close } = await visit({ view: phone });
    await deploy(page, "Station 07");
    await quiet(page);
    await run(page, () => { const g = window.__df().game; g.interact = [{ kind: "moai", x: g.px, z: g.pz, used: false, mode: 1 }]; });
    await page.waitForSelector("#use.show");
    await page.tap("#use");
    await until(page, () => window.__df().game.overlay.kind === "moai");
    assert.equal(await page.$$eval("button.pick", (b) => b.length), 3);
    await wait(500);
    await snap("moai-phone");
    await click(page, "button.pick");
    await until(page, () => window.__df().game.overlay.kind !== "moai");
    assert.ok(await run(page, () => Object.keys(window.__df().game.items).length >= 1));
    assert.deepEqual(errors, []);
    await close();
  },

  async relay() {
    const { page, errors, snap, close } = await visit({ view: phone });
    await deploy(page, "Station 07");
    await quiet(page);
    await run(page, () => {
      const g = window.__df().game;
      const relay = g.interact.find((i) => i.kind === "charge");
      g.interact = [relay];
      g.signal = 0;
      g.px = relay.x + 1;
      g.pz = relay.z + 1;
    });
    await until(page, () => window.__df().game.interact[0]?.charge > .3);
    await snap("relay-filling-phone");
    await until(page, () => document.querySelectorAll("button.pick").length === 3);
    await wait(400);
    await snap("relay-offer-phone");
    await click(page, "button.pick");
    await until(page, () => window.__df().game.overlay.kind === "none");
    assert.equal(await run(page, () => window.__df().game.signal), 100, "a relay refills Pulse");
    assert.deepEqual(errors, []);
    await close();
  },

  async fog() {
    const { page, errors, snap, close } = await visit({ view: phone, save: explorer });
    await deploy(page, "Fog Cemetery");
    await quiet(page);
    const hint = () => page.$eval("#hint", (h) => h.textContent);
    // Past the opening lines, the objective takes over.
    await run(page, () => { window.__df().game.stageT = 60; window.__df().game.runT = 60; window.__df().game.realT = 60; });
    await until(page, () => /crypt key/i.test(document.querySelector("#hint").textContent));
    await snap("fog-key-hint-phone");
    const stand = (kind) => run(page, (kind) => {
      const g = window.__df().game, at = g.interact.find((i) => i.kind === kind);
      g.px = at.x;
      g.pz = at.z;
    }, kind);
    await stand("cryptkey");
    if (await page.$("#use.show")) await page.tap("#use");
    await until(page, () => window.__df().game.cryptKey);
    await until(page, () => /crypt/i.test(document.querySelector("#hint").textContent) && !/key/i.test(document.querySelector("#hint").textContent));
    const next = await hint();
    await stand("crypt");
    await page.waitForSelector("#use.show");
    await page.tap("#use");
    await until(page, () => window.__df().game.inVault);
    await wait(1200);
    await snap("fog-crypt-phone");
    // The clock running out inside the crypt has to open the way to the final boss.
    await run(page, () => { window.__df().game.stageT = 960; });
    await until(page, () => window.__df().game.interact.some((i) => i.kind === "portal"));
    await stand("portal");
    await wait(300);
    if (await page.$("#use.show")) await page.tap("#use");
    await until(page, () => window.__df().game.phase === "bossmap" && window.__df().game.enemies.some((e) => e.kind === "final"));
    const gap = await run(page, () => { const g = window.__df().game, b = g.enemies.find((e) => e.kind === "final"); return Math.hypot(b.x - g.px, b.z - g.pz); });
    assert.ok(gap > 4, `the final boss started ${gap.toFixed(1)} m away`);
    await until(page, () => /final boss/i.test(document.querySelector("#banner")?.innerText || ""));
    await wait(500);
    await holdBanner(page);
    await snap("fog-final-phone");
    const fogBanner = await bossPlate(page);
    assert.ok(fogBanner.top >= fogBanner.bar - 1, `the boss banner covered the bar: ${JSON.stringify(fogBanner)}`);
    assert.deepEqual(fogBanner.hudHit, [], `the boss banner covered a control: ${JSON.stringify(fogBanner)}`);
    assert.equal(fogBanner.playerHit, false, `the boss banner covered the operator: ${JSON.stringify(fogBanner)}`);
    assert.equal(fogBanner.bossHit, false, `the boss banner covered The Broadcast: ${JSON.stringify(fogBanner)}`);
    assert.equal(await run(page, () => window.covered), 0, "a quest line covered a banner");
    assert.deepEqual(errors, []);
    await close();
    return next;
  },

  /** Boss lines sit off the operator and the boss. A chest point missed the plate over the feet. */
  async landscape() {
    const seen = [];
    const check = (box, width, height) => {
      seen.push(box);
      assert.ok(box.top >= box.bar - 1, `the boss banner covered the bar at ${width}x${height}: ${JSON.stringify(box)}`);
      assert.deepEqual(box.hudHit, [], `the boss banner covered a control at ${width}x${height}: ${JSON.stringify(box)}`);
      assert.equal(box.playerHit, false, `the boss banner covered the operator at ${width}x${height}: ${JSON.stringify(box)}`);
      assert.equal(box.bossHit, false, `the boss banner covered the boss at ${width}x${height}: ${JSON.stringify(box)}`);
    };
    {
      const { page, errors, snap, close } = await visit({ view: desk, save: explorer });
      await deploy(page, "Station 07");
      await quiet(page);
      await run(page, () => {
        const g = window.__df().game;
        g.phase = "swarm";
        g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
      });
      await until(page, () => window.__df().game.phase === "bossmap" && window.__df().game.enemies.some((e) => e.kind === "final"));
      await until(page, () => /final boss/i.test(document.querySelector("#banner")?.innerText || ""));
      await wait(500);
      await holdBanner(page);
      await snap("boss-landscape-1280");
      check(await bossPlate(page), 1280, 720);
      assert.deepEqual(errors, []);
      await close();
    }
    const { page, errors, snap, close } = await visit({ view: { width: 844, height: 390, isMobile: true, hasTouch: true }, save: explorer });
    await deploy(page, "Station 07");
    await quiet(page);
    await run(page, () => {
      const g = window.__df().game;
      g.phase = "swarm";
      g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
    });
    await until(page, () => window.__df().game.phase === "bossmap" && window.__df().game.enemies.some((e) => e.kind === "final"));
    await until(page, () => /final boss/i.test(document.querySelector("#banner")?.innerText || ""));
    for (const [width, height] of [[844, 390], [736, 414], [667, 375], [568, 320]]) {
      await page.setViewport({ width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      await wait(500);
      await holdBanner(page);
      await wait(280);
      await snap(`boss-landscape-${width}`);
      check(await bossPlate(page), width, height);
    }
    assert.deepEqual(errors, []);
    await close();
    return seen.map((box) => `${box.width}x${box.height}`).join(", ");
  },

  /** Short portrait has no shared under-operator gap, so each phone size keeps its own slot. */
  async portrait() {
    const seen = [];
    const { page, errors, snap, close } = await visit({ view: phone });
    await deploy(page, "Station 07");
    await quiet(page);
    await run(page, () => {
      const g = window.__df().game;
      g.phase = "swarm";
      g.interact = [{ kind: "portal", x: g.px, z: g.pz }];
    });
    await until(page, () => window.__df().game.phase === "bossmap" && window.__df().game.enemies.some((e) => e.kind === "final"));
    await until(page, () => /final boss/i.test(document.querySelector("#banner")?.innerText || ""));
    for (const [width, height] of [[390, 844], [375, 667], [360, 640], [320, 568]]) {
      await page.setViewport({ width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      await wait(500);
      await holdBanner(page);
      await wait(500);
      await snap(`boss-portrait-${width}`);
      const box = await bossPlate(page);
      seen.push(box);
      assert.ok(box.top >= box.bar - 1, `the boss banner covered the bar at ${width}x${height}: ${JSON.stringify(box)}`);
      assert.deepEqual(box.hudHit, [], `the boss banner covered a control at ${width}x${height}: ${JSON.stringify(box)}`);
      assert.equal(box.playerHit, false, `the boss banner covered the operator at ${width}x${height}: ${JSON.stringify(box)}`);
      assert.equal(box.bossHit, false, `the boss banner covered the boss at ${width}x${height}: ${JSON.stringify(box)}`);
    }
    assert.deepEqual(errors, []);
    await close();
    return seen.map((box) => `${box.width}x${box.height}`).join(", ");
  },

  /** How a run is won: the last portal, three phases, the way out, the report, and straight back in. */
  async finale() {
    const { page, errors, snap, close } = await visit({ view: phone });
    await deploy(page, "Station 07");
    await quiet(page);
    await run(page, () => {
      const g = window.__df().game;
      // From the rim, where the arena used to drop the boss on top of the player.
      Object.assign(g, { px: 24, pz: 120, phase: "swarm", interact: [{ kind: "portal", x: 24, z: 120 }] });
    });
    await until(page, () => window.__df().game.phase === "bossmap");
    const gap = await run(page, () => { const g = window.__df().game, b = g.enemies.find((e) => e.kind === "final"); return Math.hypot(b.x - g.px, b.z - g.pz); });
    assert.ok(gap > 10, `the final boss started ${gap.toFixed(1)} m away`);
    await until(page, () => document.querySelector("#bossname").textContent.startsWith("Containment Chief"));
    assert.equal(await overlap(page, "#bossname", ".time"), false, "the boss bar covers the clock");
    for (const banner of ["Phase 2 of 3", "Phase 3 of 3", "Target down"]) {
      await run(page, () => { window.__df().game.enemies.find((e) => e.kind === "final" && e.hp > 0).hp = .001; });
      await until(page, (banner) => window.banners.at(-1) === banner, banner);
      if (banner === "Phase 2 of 3") await snap("finale-phase-phone");
    }
    assert.deepEqual(await run(page, () => window.banners.slice(-4)), ["Final boss", "Phase 2 of 3", "Phase 3 of 3", "Target down"]);
    await until(page, () => window.__df().game.interact.some((i) => i.kind === "portal"));
    await until(page, () => document.querySelector("#wave")?.textContent === "Extraction");
    assert.equal(await run(page, () => window.__df().game.zones.some((z) => z.kind === "hazard")), false, "a warning ring stayed after the last kill");
    await run(page, () => { const g = window.__df().game, { x, z } = g.interact.find((i) => i.kind === "portal"); Object.assign(g, { px: x, pz: z }); });
    await page.waitForSelector(".debrief");
    await wait(600);
    await snap("finale-report-phone");
    assert.ok(await run(page, () => window.__df().game.overlay.kind === "won" && window.__df().save.counters.finals === 1));
    await click(page, "#retry");
    await until(page, () => { const { game } = window.__df(); return game && !game.over && game.stage === 1 && game.runT > 0 && game.runT < 30; });
    assert.equal(await run(page, () => window.covered), 0, "a quest line covered a banner");
    assert.deepEqual(errors, []);
    await close();
  },

  async phone() {
    const { page, errors, snap, close } = await visit({ view: phone });
    await snap("title-phone");
    await deploy(page, "Station 07");
    await until(page, () => /Drag the left side to move/.test(document.querySelector("#hint").textContent));
    await snap("opening-phone");
    await quiet(page);
    const from = await run(page, () => ({ x: window.__df().game.px, z: window.__df().game.pz }));
    const stick = await page.touchscreen.touchStart(80, 720);
    await stick.move(80, 660);
    await until(page, (from) => Math.hypot(window.__df().game.px - from.x, window.__df().game.pz - from.z) > 3, from);
    const pad = async (id) => { const box = await (await page.$(id)).boundingBox(); return page.touchscreen.touchStart(box.x + box.width / 2, box.y + box.height / 2); };
    const slide = await pad("#slide");
    await until(page, () => window.__df().game.sliding);
    await slide.end();
    const jump = await pad("#jump");
    await until(page, () => !window.__df().game.grounded);
    await jump.end();
    await stick.end();
    await until(page, () => window.__df().game.grounded);
    await page.tap("#pulse");
    await until(page, () => window.__df().game.signal < 100);
    await page.tap("#pause");
    await until(page, () => window.__df().game.overlay.kind === "pause");
    await snap("pause-phone");
    await click(page, "#ok");
    assert.deepEqual(errors, []);
    await close();
  },

  async storage() {
    const { page, errors, snap, close } = await visit({ blocked: true });
    await deploy(page);
    await wait(1500);
    await snap("storage-blocked-desktop");
    await run(page, () => { const g = window.__df().game; g.hp = 1; g.shield = 0; g.bolts.push({ x: g.px, z: g.pz, vx: 0, vz: 0, dmg: 1e5, life: 5 }); });
    await page.waitForSelector("#retry");
    await wait(900);
    await snap("debrief-desktop");
    await click(page, "#retry");
    await until(page, () => window.__df().game?.runT > .3 && !window.__df().game.over);
    const notices = await run(page, () => window.notices);
    assert.equal(notices.length, 1, `the player should be told once, not ${notices.length} times`);
    assert.match(notices[0], /blocking saves/);
    assert.deepEqual(errors, [], "a refused save must not throw");
    await close();
  },

  /** A frame that throws must cost one frame, not the run. */
  async resume() {
    const { page, errors, snap, close } = await visit({ view: phone });
    await deploy(page);
    await quiet(page);
    await run(page, () => { Object.assign(window.__df().game, { gold: 777, kills: 41 }); window.dispatchEvent(new Event("blur")); });
    // A phone drops a page it has put away without another word. All that is left is what was stored by then.
    await page.reload({ waitUntil: "domcontentloaded" });
    await until(page, () => window.__df?.().ready);
    assert.match(await page.$eval("#go", (b) => b.textContent), /Resume run.*Station 07/);
    await snap("resume-phone");
    await click(page, "#go");
    await until(page, () => window.__df().game?.overlay.kind === "pause");
    assert.deepEqual(await run(page, () => { const { gold, kills } = window.__df().game; return [gold, kills]; }), [777, 41]);
    await click(page, "#ok");
    const at = await run(page, () => window.__df().game.runT);
    await until(page, (at) => window.__df().game.runT > at + .4, at);

    // Leaving by the menu keeps it too, and giving it up does not.
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await click(page, "#leave");
    assert.match(await page.$eval("#go", (b) => b.textContent), /Resume run/);
    await click(page, "#go");
    await until(page, () => document.querySelector("#quit"));
    await click(page, "#quit");
    await click(page, "#quit");
    assert.match(await page.$eval("#go", (b) => b.textContent), /Deploy/);
    await page.reload({ waitUntil: "domcontentloaded" });
    await until(page, () => window.__df?.().ready);
    assert.match(await page.$eval("#go", (b) => b.textContent), /Deploy/, "the run that was given up came back");
    assert.deepEqual(errors, []);
    await close();
  },

  async fault() {
    const { page, errors, close } = await visit();
    await deploy(page);
    await quiet(page);
    const from = await run(page, () => {
      const view = window.__view, sync = view.sync.bind(view);
      let broken = false;
      view.sync = (g) => {
        if (!broken) {
          broken = true;
          throw new Error("one bad frame");
        }
        sync(g);
      };
      return window.__df().game.runT;
    });
    await until(page, (from) => window.__df().game.runT > from + 1.5, from);
    assert.equal(errors.length, 1);
    await close();
  },

  /** Every panel on the smallest screens it has to fit, with nothing cut off and no text under a picture. */
  async panels() {
    const { page, errors, snap, close } = await visit({ view: phone, save: { ...explorer, runs: 12 } });
    await deploy(page, "Station 07");
    await quiet(page);
    const panels = {
      level: { kind: "level", offers: [{ kind: "newWeapon", id: "sword", rarity: "common" }, { kind: "newTome", id: "damage", rarity: "epic" }, { kind: "newWeapon", id: "bow", rarity: "rare" }] },
      chest: { kind: "chest", item: "speedboi", rarity: "legendary", pool: ["speedboi", "anvil"] },
      moai: { kind: "moai", golden: false, items: ["key", "medkit", "clover"].map((id) => ({ id, rarity: "common" })) },
      stats: { kind: "stats", offers: ["damage", "moveSpeed", "luck"].map((stat) => ({ stat, amount: .1, rarity: "rare", bracket: "pct" })) },
      balance: { kind: "balance", trade: { up: "damage", down: "maxHp" } },
      vendor: { kind: "vendor", stock: [{ id: "key", price: 60 }, { id: "speedboi", price: 9e5 }, { id: "clover", price: 80 }] },
      pause: { kind: "pause" },
    };
    await run(page, () => {
      const view = window.__view, sync = view.sync.bind(view);
      view.sync = (g) => {
        if (window.next) g.overlay = window.next;
        window.next = null;
        sync(g);
      };
    });
    const problems = [];
    for (const [width, height] of [[844, 390], [568, 320], [390, 844], [320, 568]]) {
      await page.setViewport({ width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      for (const [name, overlay] of Object.entries(panels)) {
        await run(page, (overlay) => { window.next = overlay; }, overlay);
        await page.waitForSelector("#over .panel");
        await run(page, () => document.querySelector("#skip-spin")?.click());
        await wait(420);
        problems.push(...(await run(page, () => {
          const root = document.querySelector("#over .panel"), box = (node) => node.getBoundingClientRect(), found = [];
          const shown = [...root.querySelectorAll("h2, h3, p, button")].filter((node) => box(node).width);
          for (const node of shown) {
            const { left, right } = box(node), label = node.textContent.trim().slice(0, 24);
            if (left < -1 || right > innerWidth + 1) found.push(`"${label}" runs off the side`);
            const art = root.querySelector(".decoder");
            if (art && Math.min(right, box(art).right) - Math.max(left, box(art).left) > 1 && Math.min(box(node).bottom, box(art).bottom) - Math.max(box(node).top, box(art).top) > 1) found.push(`"${label}" sits under the picture`);
          }
          const haptics = [...root.querySelectorAll(".settings button")].find((node) => /Haptics/.test(node.textContent));
          if (haptics) {
            const sound = [...root.querySelectorAll(".settings > *")].find((node) => /^Sound/.test(node.textContent));
            const scroller = box(root.querySelector(".scroller"));
            if (sound) {
              const row = box(sound);
              if (row.top < scroller.top - 1 || row.bottom > scroller.bottom + 1) found.push("Sound is cut off when pause opens");
            }
            const sliced = [...root.querySelectorAll(".settings > *")].find((node) => {
              const row = box(node);
              return row.top < scroller.bottom - 1 && row.bottom > scroller.bottom + 1;
            });
            if (sliced) found.push(`"${sliced.textContent.trim().slice(0, 24)}" is cut off when pause opens`);
          }
          const last = [...root.querySelectorAll("button")].pop();
          last.scrollIntoView({ block: "nearest" });
          if (box(last).bottom > innerHeight + 1) found.push("the last button cannot be reached");
          if (haptics) {
            haptics.scrollIntoView({ block: "nearest" });
            const row = box(haptics), scroller = box(root.querySelector(".scroller")), resume = box(root.querySelector("#ok"));
            if (row.top < scroller.top - 1 || row.bottom > scroller.bottom + 1) found.push("Haptics cannot be scrolled into view");
            if (row.bottom > resume.top + 1) found.push("Haptics sits under Resume");
          }
          return found;
        })).map((what) => `${name} at ${width}x${height}: ${what}`));
        if (width === 844) await snap(`panel-${name}-landscape`);
        await run(page, () => { window.__df().game.overlay = { kind: "none" }; });
        await until(page, () => !document.querySelector("#over .panel"));
      }
    }
    assert.deepEqual(problems, []);
    assert.deepEqual(errors, []);
    await close();
  },

  /** Draws each view twice, once with the hidden floor skipped and once with all of it. They have to match. */
  async floor() {
    const { page, errors, snap, close } = await visit({ save: explorer });
    let least = 1;
    for (const map of ["Dust Relay", "Fog Cemetery"]) {
      await deploy(page, map);
      await quiet(page);
      const name = map.split(" ")[0].toLowerCase();
      for (const [x, z] of [[0, 20], [118, 0], [-84, 84]]) for (const yaw of [0, .8, 1.6, 2.4, 3.1, 4.7, 5.5]) {
        const { changed, drawn } = await run(page, async (x, z, yaw) => {
          const g = window.__df().game, view = window.__view, canvas = document.querySelector("canvas");
          Object.assign(g, { px: x, pz: z, vx: 0, vz: 0, yaw, camYaw: yaw });
          for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r));
          const pad = Object.assign(document.createElement("canvas"), { width: 320, height: 180 }).getContext("2d", { willReadFrequently: true });
          const draw = () => {
            view.renderer.render(view.scene, view.camera);
            pad.drawImage(canvas, 0, 0, 320, 180);
            return pad.getImageData(0, 0, 320, 180).data;
          };
          const { floor } = view, drawn = floor.seen.length / floor.chunks.length;
          const culled = draw(), rows = floor.geometry.index;
          rows.array.set(floor.rows);
          rows.clearUpdateRanges();
          rows.needsUpdate = true;
          floor.geometry.setDrawRange(0, floor.rows.length);
          floor.seen.length = 0;
          const whole = draw();
          let changed = 0;
          for (let i = 0; i < whole.length; i += 4) if (Math.max(...[0, 1, 2].map((c) => Math.abs(whole[i + c] - culled[i + c]))) > 20) changed++;
          return { changed: changed / (whole.length / 4), drawn };
        }, x, z, yaw);
        assert.ok(changed < .002, `${map} at ${x},${z} facing ${yaw}: ${(changed * 100).toFixed(1)}% of the picture was missing floor`);
        assert.ok(drawn < .75, `${map} facing ${yaw} drew ${(drawn * 100).toFixed(0)}% of the floor`);
        least = Math.min(least, drawn);
        if (x === 118 && yaw === 1.6) await snap(`floor-edge-${name}`);
      }
      await page.goto(base, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => window.__df?.().ready);
    }
    assert.deepEqual(errors, []);
    await close();
    return `as little as ${(least * 100).toFixed(0)}% of the floor drawn`;
  },
};

let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  if (only && !only.includes(name)) continue;
  const started = Date.now();
  try {
    const note = await check();
    console.log(`PASS  ${name}  ${((Date.now() - started) / 1000).toFixed(0)} s${note ? `  ${note}` : ""}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}  ${error.message.split("\n").slice(0, 6).join("\n      ")}`);
  }
}
await browser.close();
console.log(failed ? `${failed} failed` : `all passed, pictures in ${out}`);
process.exit(failed ? 1 : 0);
