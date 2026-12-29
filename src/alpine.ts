import * as THREE from "three";
import { mulberry32 } from "./math";

export function alpineSkyline() {
  const canvas = document.createElement("canvas");
  const width = canvas.width = 4096, height = canvas.height = 320;
  const c = canvas.getContext("2d")!;
  const random = mulberry32(707);
  const wrap = (i: number) => i & (width - 1);

  // Displace a closed ridgeline so the panorama joins at the south pole.
  function ridge(span: number, relief: number) {
    const row = new Float32Array(width);
    for (let x = 0; x < width; x += span) row[x] = (random() - .5) * relief;
    for (let step = span / 2; step >= 1; step /= 2) {
      relief *= .59;
      for (let x = step; x < width; x += step * 2) {
        row[x] = (row[x - step] + row[wrap(x + step)]) / 2 + (random() - .5) * relief;
      }
    }
    return row;
  }

  const peaks = ridge(256, 68);
  const crags = ridge(32, 13);
  for (let x = 0; x < width; x++) {
    const east = x - width / 2;
    const pass = Math.min(1, Math.abs(east - 202) / 209);
    const summit = Math.max(
      121 - Math.abs(east + 132) * .76,
      96 - Math.abs(east + 234) * .87,
      113 - Math.abs(east - 403) * .69,
      103 - Math.abs(east + 1060) * .6,
      119 - Math.abs(east - 1210) * .71,
    );
    peaks[x] = 211 - Math.max(summit, (74 + peaks[x]) * (.36 + .64 * pass)) + crags[x] * 1.65;
  }

  const rock = c.createImageData(width, height);
  const folds = ridge(64, 46), gullies = ridge(16, 13);
  for (let x = 0; x < width; x++) {
    const facing = (peaks[wrap(x+25)] - peaks[wrap(x-25)]) / 40;
    for (let y = Math.round(peaks[x]); y < 246; y++) {
      const wall = y - peaks[x];
      const drift = Math.round(gullies[wrap(x + y)] * .46 + folds[wrap(x - y)] * .27);
      const u = wrap(x + drift - Math.round(y * 1.18));
      const v = wrap(x - drift + Math.round(y * .86));
      const sun = THREE.MathUtils.clamp(facing + folds[u] / 26 + gullies[v] / 18, -1, 1);
      const shelf = Math.min(.38, wall * .038 - .51);
      const snow = y < 159 + folds[v] * .64 && sun + gullies[u] * .105 > shelf;
      const light = Math.max(0, sun);
      const value = (snow ? 161 : 75) + sun * 32 + random() * 7;
      const k = (y * width + x) * 4;
      rock.data[k] = value + light * 50;
      rock.data[k + 1] = value + 9 + light * 12;
      rock.data[k + 2] = value + 37 - light * 27;
      rock.data[k + 3] = 241 - Math.max(0, y - 129) * 1.45;
    }
  }
  c.putImageData(rock, 0, 0);
  for (const [layer, color] of ["#8586a4", "#626d8b", "#384b69"].entries()) {
    const hills = ridge(128, 52);
    c.fillStyle = color;
    for (let x = 0; x < width; x++) {
      const y = 206 + layer * 17 + hills[x];
      c.fillRect(x, Math.floor(y), 1, height);
      if (random() < .47) continue;
      const h = (3 + random() ** 2 * 11) * (.48 + layer * .42);
      c.fillRect(x, y - h, 1, h + 1);
      for (let j = 1; j <= 4; j++) {
        const radius = h * (.045 + j * .025);
        c.beginPath();
        c.moveTo(x, y - h + j * h * .16);
        c.lineTo(x - radius, y - h * .68 + j * h * .19);
        c.lineTo(x + radius, y - h * .68 + j * h * .19);
        c.fill();
      }
    }
  }
  c.globalCompositeOperation = "destination-in";
  const mist = c.createLinearGradient(0, 200, 0, 276);
  mist.addColorStop(0, "#fff");
  mist.addColorStop(1, "#fff0");
  c.fillStyle = mist;
  c.fillRect(0, 0, width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
