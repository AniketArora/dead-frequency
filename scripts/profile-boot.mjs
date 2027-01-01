import puppeteer from "puppeteer-core";

// Run against a production preview. Reading __df().ready would trigger the capture
// tools' full shader rehearsal and bypass the normal Deploy path.
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium-browser",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewport({ width: 960, height: 540 });
  await page.evaluateOnNewDocument(delay => {
    const observer = new MutationObserver(() => {
      const deploy = document.querySelector(".title-screen #go");
      if (deploy && !window.boot) {
        window.boot = { menu: performance.now() };
        setTimeout(() => {
          window.boot.deploy = performance.now();
          deploy.click();
        }, delay);
      }
      if (!document.querySelector("#hud.playing")) return;
      observer.disconnect();
      window.boot.enter = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        window.boot.frame = performance.now();
      }));
    });
    observer.observe(document, { childList: true, subtree: true });
  }, Number(process.env.MENU_MS ?? 1800));
  await page.goto(process.env.URL ?? "http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.boot?.frame || document.querySelector("#again"), { timeout: 150000 });
  const result = await page.evaluate(() => {
    if (!window.__df().game) throw new Error("Deploy failed");
    const { menu, deploy, enter, frame } = window.boot;
    return {
      backend: window.__view.renderer.backend.isWebGLBackend ? "WebGL" : "WebGPU",
      menuMs: Math.round(menu),
      deployToEnterMs: Math.round(enter - deploy),
      deployToFrameMs: Math.round(frame - deploy),
      navigationToFrameMs: Math.round(frame),
    };
  });
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(result);
} finally {
  await browser.close();
}
