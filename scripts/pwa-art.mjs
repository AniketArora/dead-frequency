// Draws the link-preview card and the app icons from the title poster: `node scripts/pwa-art.mjs`.
// Needs Chromium, at CHROMIUM or /usr/bin/chromium-browser. Writes public/og.png and public/icons/*.png.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = fileURLToPath(new URL("..", import.meta.url));
// Inlined, because a sandboxed Chromium may not read files outside its own directories.
const inline = (file, type) => `data:${type};base64,${readFileSync(join(root, file)).toString("base64")}`;
const poster = inline("public/transmission.webp", "image/webp");
const anton = inline("node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2", "font/woff2");
const night = "#071010", ink = "#f3efdf", signal = "#ff5226";

// The poster is 1672×941. The zombie's head sits inside the red sun on the right.
const POSTER = { w: 1672, h: 941 };
/** Shows a square of the poster, `side` source pixels wide and centred on (x, y), at `size` pixels. */
const crop = (size, x, y, side) => {
  const scale = size / side;
  return `background:url(${poster}) ${-(x - side / 2) * scale}px ${-(y - side / 2) * scale}px / ${POSTER.w * scale}px ${POSTER.h * scale}px no-repeat ${night};`;
};

// The same wordmark as the title screen, lifted from src/title.ts so the two never drift apart.
const logo = readFileSync(join(root, "src/title.ts"), "utf8").match(/<svg viewBox="0 0 510 226"[\s\S]*?<\/svg>/)[0]
  .replace('<g fill="currentColor">', '<g fill="currentColor" font-family="Anton">').replace("var(--signal)", signal);

const og = `<div id="shot" style="position:relative;width:1200px;height:630px;overflow:hidden;color:${ink};
  background:linear-gradient(90deg,${night}f0 0%,${night}a0 30%,transparent 52%),linear-gradient(0deg,#020908d0,transparent 30%),
  url(${poster}) 62% 35% / 1200px auto no-repeat ${night};">
  <div style="position:absolute;left:64px;top:188px;width:470px;transform:rotate(-3deg) skew(-4deg);transform-origin:left bottom;filter:drop-shadow(0 3px 8px #051010)">${logo}</div>
  <p style="position:absolute;left:70px;top:440px;margin:0;font:400 30px Anton;letter-spacing:.06em;text-transform:uppercase;">
    <i style="display:inline-block;width:.55em;height:.55em;border-radius:50%;background:${signal};box-shadow:0 0 12px ${signal};margin-right:.4em;vertical-align:.08em"></i>On air
    <span style="color:#a7bab1;letter-spacing:.12em">&nbsp;· Emergency band</span></p>
</div>`;

const icon = (size, side, y = 380, x = 1262) => `<div id="shot" style="width:${size}px;height:${size}px;${crop(size, x, y, side)}"></div>`;

const shots = [
  ["og.png", og],
  // Regular icons frame the head tightly. The maskable one leaves room for the 80% safe circle.
  ["icons/icon-192.png", icon(192, 720)],
  ["icons/icon-512.png", icon(512, 720)],
  ["icons/apple-touch-icon.png", icon(180, 720)],
  ["icons/maskable-512.png", icon(512, 900, 450, 1222)],
];

mkdirSync(join(root, "public/icons"), { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium-browser", args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  for (const [file, body] of shots) {
    await page.setContent(`<!doctype html><style>@font-face{font-family:Anton;src:url(${anton})}body{margin:0}svg{display:block;width:100%;overflow:visible}</style>${body}`, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const shot = await page.$("#shot");
    const box = await shot.boundingBox();
    await page.setViewport({ width: Math.ceil(box.width), height: Math.ceil(box.height) });
    const out = join(root, "public", file);
    await shot.screenshot({ path: out });
    // A 256-colour palette with dithering halves the files with no visible change on this grainy poster.
    // Some chat apps drop previews over about 600 KB.
    try {
      execFileSync("ffmpeg", ["-v", "error", "-y", "-i", out, "-vf", "split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a", out + ".png"]);
      renameSync(out + ".png", out);
    } catch {
      console.warn("ffmpeg not found, so " + file + " stays full colour");
    }
    console.log("wrote public/" + file);
  }
} finally {
  await browser.close();
}
