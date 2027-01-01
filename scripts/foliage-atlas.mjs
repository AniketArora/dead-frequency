// Draws the Station 07 foliage atlas from code, so it has no outside source to license.
// Usage: node scripts/foliage-atlas.mjs   (needs Chromium and ffmpeg)
// Layout, as src/reclamation.ts reads it: the top half holds two grass tufts rooted at
// 45% height, the bottom half two ivy curtains that hang from the middle line.
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const SIZE = 1024;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium-browser", args: ["--no-sandbox"] });
const page = await browser.newPage();
const png = await page.evaluate((SIZE) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d");
  let s = 20250917;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 1442695041 | 0) >>> 0) / 4294967296;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (v) => `rgb(${v[0]},${v[1]},${v[2]})`;
  const H = SIZE / 2, Q = SIZE / 4;

  // One blade: a tapered ribbon along a quadratic curve, leaning with the wind.
  function blade(x, y, height, lean, width, base, tip) {
    const cx = x + lean * .45, cy = y - height * .6, tx = x + lean, ty = y - height;
    const g = c.createLinearGradient(x, y, tx, ty);
    g.addColorStop(0, rgb(base)); g.addColorStop(1, rgb(tip));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - width, y);
    c.quadraticCurveTo(cx - width * .6, cy, tx, ty);
    c.quadraticCurveTo(cx + width * .6, cy, x + width, y);
    c.closePath();
    c.fill();
  }
  function tuft(ox, dry) {
    const root = H * .9, blades = 260;
    for (let i = 0; i < blades; i++) {
      const t = rnd(), spread = (rnd() - .5) * Q * 1.55 * (.35 + t * .65);
      const height = (.35 + Math.pow(rnd(), .6) * .62) * H * .82 * (1 - Math.abs(spread) / (Q * 1.1));
      const lean = spread * .55 + (rnd() - .5) * 60 + (dry ? 35 : -10);
      const depth = i / blades;
      const base = dry ? mix([58, 46, 24], [92, 74, 38], depth) : mix([28, 38, 18], [50, 62, 30], depth);
      const tip = dry ? mix([150, 124, 74], [196, 170, 112], rnd()) : mix([92, 104, 52], [132, 128, 70], rnd());
      blade(ox + Q + spread, root + rnd() * 6, height, lean, 2 + rnd() * 3.2, base, tip);
    }
    // Seed heads on the dry tuft, a few broad weeds in the green one.
    for (let i = 0; i < (dry ? 26 : 9); i++) {
      const x = ox + Q + (rnd() - .5) * Q * 1.1, top = root - H * (.55 + rnd() * .3);
      if (dry) {
        c.strokeStyle = rgb(mix([120, 96, 56], [170, 146, 96], rnd())); c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(x, root); c.quadraticCurveTo(x + 14, (root + top) / 2, x + 24, top); c.stroke();
        c.fillStyle = rgb(mix([168, 140, 88], [210, 186, 128], rnd()));
        for (let k = 0; k < 9; k++) { c.beginPath(); c.ellipse(x + 24 + (rnd() - .5) * 6, top + k * 5, 2.4, 5, .3, 0, Math.PI * 2); c.fill(); }
      } else {
        c.fillStyle = rgb(mix([34, 52, 24], [62, 80, 36], rnd()));
        const y = root - rnd() * H * .3;
        for (const side of [-1, 1]) { c.beginPath(); c.ellipse(x + side * 14, y, 22, 7, side * -.5, 0, Math.PI * 2); c.fill(); }
      }
    }
  }
  // An ivy leaf: five pointed lobes, a darker centre and pale veins.
  function leaf(x, y, size, turn, tone) {
    c.save(); c.translate(x, y); c.rotate(turn);
    c.fillStyle = rgb(tone);
    c.beginPath();
    const lobes = [[0, -1.05], [.62, -.55], [.95, .12], [0, .28], [-.95, .12], [-.62, -.55]];
    c.moveTo(0, .35 * size);
    for (const [lx, ly] of lobes) c.quadraticCurveTo(lx * size * .5, ly * size * .2 + size * .15, lx * size, ly * size);
    c.quadraticCurveTo(-.2 * size, .4 * size, 0, .35 * size);
    c.closePath(); c.fill();
    c.strokeStyle = rgb(mix(tone, [170, 180, 120], .35)); c.lineWidth = Math.max(.8, size * .06);
    c.beginPath();
    for (const [lx, ly] of lobes.slice(0, 3).concat(lobes.slice(4))) { c.moveTo(0, .2 * size); c.lineTo(lx * size * .72, ly * size * .72); }
    c.stroke();
    c.restore();
  }
  function curtain(ox, dense) {
    const top = H + 8;
    // A mat along the wall top, then strands that thin out as they fall.
    const strands = dense ? 11 : 8;
    for (let i = 0; i < strands; i++) {
      const x0 = ox + 28 + (i + rnd() * .6) / strands * (H - 56), length = H * (.35 + rnd() * (dense ? .55 : .6));
      c.strokeStyle = rgb([44, 38, 24]); c.lineWidth = 2.2;
      c.beginPath();
      const pts = [];
      for (let k = 0; k <= 24; k++) { const t = k / 24; pts.push([x0 + Math.sin(t * 5 + i) * 14 * t, top + t * length]); }
      c.moveTo(...pts[0]); for (const p of pts) c.lineTo(...p); c.stroke();
      for (const [k, [x, y]] of pts.entries()) {
        const t = k / 24, size = (dense ? 22 : 18) * (1 - t * .55) * (.75 + rnd() * .5);
        for (const side of [-1, 1]) if (rnd() < .85 - t * .3) leaf(x + side * size * .5, y, size, side * (.6 + rnd() * .5) + Math.PI, mix([24, 40, 20], [58, 78, 34], rnd() * (1 - t * .4)));
      }
    }
    for (let i = 0; i < (dense ? 260 : 170); i++) {
      const x = ox + 20 + rnd() * (H - 40), y = top + Math.pow(rnd(), 1.8) * H * (dense ? .34 : .24);
      leaf(x, y, 18 + rnd() * 16, (rnd() - .5) * 1.4 + Math.PI, mix([20, 36, 18], [64, 84, 36], rnd()));
    }
  }
  tuft(0, true);
  tuft(H, false);
  curtain(0, true);
  curtain(H, false);
  // Where nothing was drawn, carry a dark foliage colour so filtering never bleeds a halo.
  const img = c.getImageData(0, 0, SIZE, SIZE), d = img.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 12) { d[i] = 26; d[i + 1] = 34; d[i + 2] = 18; d[i + 3] = 0; }
  c.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}, SIZE);
await browser.close();
mkdirSync("assets/.cache", { recursive: true });
writeFileSync("assets/.cache/foliage.png", Buffer.from(png.split(",")[1], "base64"));
execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", "assets/.cache/foliage.png", "-c:v", "libwebp", "-lossless", "0", "-quality", "88", "public/textures/runtime/ivy.webp"]);
console.log("wrote public/textures/runtime/ivy.webp");
