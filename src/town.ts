import * as THREE from "three";
import { weathered, Sculpt } from "./sculpt";
import { checkpointHeight, townLots } from "./sim/town";
import { type Block, yardHeight } from "./sim/yard";

const iron = 0x333a40, tar = 0x171d24, rust = 0x9e5032, amber = 0xffb451;
const concrete = [0x525657, 0x4b5155, 0x5b5b54, 0x474e51, 0x605d52];
type Lot = typeof townLots[number];

export function markTown(c: CanvasRenderingContext2D) {
  c.save();
  c.translate(-78, 0);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    c.fillStyle = "#23303adc";
    c.fillRect(-4, 4, 8, 61);
    for (let z = 5; z < 64; z += 3) {
      c.fillStyle = "#746e60aa";
      c.fillRect(-5.9, z, 1.8, 2.92);
      c.fillRect(4.1, z, 1.8, 2.92);
      c.fillStyle = "#e8ac558a";
      c.fillRect(-.12, z + .4, .24, 1.55);
    }
    c.fillStyle = "#d9d4b28c";
    for (let i = -4; i <= 4; i++) c.fillRect(i * .83 - .21, 5, .42, 1.5);
    c.restore();
  }
  c.restore();
  c.save();
  for (const { x, z, width, depth } of townLots) {
    c.fillStyle = "#03091691";
    c.fillRect(x - width / 2 - .65, z - depth / 2 - .95, width + 1, depth + 1.4);
  }
  c.restore();
}

function facade(id: string, w: number, height: number, signX: number, name?: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  const scale = canvas.width / w;
  canvas.height = Math.ceil(height * scale);
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  const size = Math.min(name ? 3.9 : 1.9, height * .64);
  c.save();
  c.translate(w / 2 + signX, id === "07" ? 1 : 0);
  c.fillStyle = name ? "#ebe6d9" : "#dfcda080";
  c.font = "900 " + size * scale * 1.08 + "px sans-serif";
  c.textAlign = "center";
  c.scale(1 / scale, 1 / scale);
  c.fillText(id, 0, size * scale * .9, size * scale);
  for (const x of [-.23, .23]) c.clearRect((x - .006) * size * scale, 0, size * scale * .012, size * scale);
  c.restore();

  if (name) {
    const x = w / 2 + signX - size / 2, y = size + .04;
    c.fillStyle = "#182329";
    c.fillRect(x,y,size,.57);
    c.fillStyle = "#ed8b39";
    c.fillRect(x,y,.12,.57);
    c.fillStyle = "#efe9ce";
    c.font = "900 0.39px sans-serif";
    c.textAlign = "center";
    c.fillText(name,x + size*.52,y+.43,size-.26);
  }

  let seed = Number(id);
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < 1800; i++) {
    c.clearRect(w / 2 + signX + (random() - .5) * size, random() * size, .01 + random() * .04, random() * .046);
  }
  for (let i = 0; i < 26; i++) {
    const x = random() * w;
    const y = i % 4 ? 0 : height;
    const depth = (y ? -1 : 1) * (.27 + random() * 1.27);
    const stain = c.createLinearGradient(0, y, 0, y + depth);
    stain.addColorStop(0, i % 3 ? "#342d2177" : "#50551bc4");
    stain.addColorStop(1, "#33271200");
    c.fillStyle = stain;
    for (let j = 0; j < 17; j++) {
      c.fillRect(x + (random() - .5) * .78, y, .012 + random() * .069, depth * random() ** 2);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, height), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

function aerial(s: Sculpt, x: number, y: number, z: number) {
  s.box(iron, x, y + .34, z, 1.15, .68, .84);
  for (const dx of [-.19, .19]) s.tube(iron, x + dx, y + 2.45, z, .045, .07, 4.9);
  for (let i = 0; i < 7; i++) {
    s.bar(iron, [x - .19, y + .68 + i * .58, z], [x + .19, y + .68 + i * .58, z], .045);
  }
  for (const d of [-1, 1]) {
    const h = y + 3.65 + d * .61;
    s.box(iron, x + d * .37, h, z, .47, .07, .08);
    s.box(0x747579, x + d * .6, h, z, .16, 1.14, .26);
  }
  s.tube(iron, x, y + 5.2, z, .022, .057, 2.2);
  s.tube(0xff3621, x, y + 6.32, z, .056, .056, .16, { glow: 3 });
}

function observationSlit(s: Sculpt, x: number, y: number, z: number, width: number, variant: number) {
  s.box(tar, x, y, z, width, .97, .15);
  const count = Math.ceil(width / .72), step = width / count;
  for (let i = 0; i < count; i++) {
    const lit = (i + variant) % 7 < 3;
    s.box(lit ? 0xdf964a : 0x394550, x - width / 2 + (i + .5) * step, y - .08, z + Math.sign(z) * .08,
      step - .055, .62, .035, { glow: lit ? 1.6 : 0 });
  }
  s.box(iron, x, y + .46, z + Math.sign(z) * .06, width + .13, .14, .39);
  s.box(0x777573, x, y - .5, z, width + .14, .12, .39);
}

function bunker(w: number, d: number, roof: number, sector: string, checkpoint = false) {
  const s = new Sculpt();
  const front = d / 2;
  const variant = Number(sector);
  const rows = Math.ceil(roof / 2.15), cols = Math.ceil(w / 2.6);
  const row = (roof - .65) / rows, col = w / cols;
  s.box(0x44474a, 0, (roof - 1.7) / 2, 0, w - .08, roof + .38, d - .08);
  for (let i = 0; i < cols; i++) {
    const x = (i + .5) * col - w / 2;
    for (let j = 0; j < rows; j++) {
      const color = concrete[(i * 3 + j * 2 + variant + i * j) % concrete.length];
      s.box(color, x, (j + .5) * row, 0, col - .025, row - .023, d);
    }
  }
  s.taper(0x99978f, 0, roof - .67, 0, [w + .14, d + .27], [w, d - .23], .67);
  s.taper(0x626568, 0, -.55, 0, [w + .12, d + .44], [w, d + .05], 1.28);
  const signX = checkpoint ? (sector === "07" ? 1 : -1) * (w / 2 - 2.38) : -w * .27;
  const windowX = signX < 0 ? w * .171 : -w * .171;
  if (checkpoint || roof > 4) observationSlit(s, windowX, roof - 1.69, front, w * .51, variant);
  if (!checkpoint) {
    observationSlit(s, 0, roof - 1.69, -front, w * .74, variant + 1);
  }
  for (const side of [-1, 1]) {
    const z = side * (front - .22);
    for (let i = 0; i <= cols; i++) s.box(iron, (i / cols - .5) * (w - .32), roof + .42, z, .062, .89, .062);
    for (const y of [.39, .87]) s.box(y > .5 ? rust : iron, 0, roof + y, z, w - .26, .059, .06);
    const x = side * (w / 2 - .45);
    s.tube(iron, x, (roof - .72) / 2, front + .09, .106, .106, roof - .72);
    for (let j = 0; j < rows; j++) s.tube(0x6b6661, x, .42 + j * row, front + .09, .14, .14, .12);
  }
  if (!checkpoint) for (const side of [-1,1]) {
    const x = side * w / 2;
    const vent = roof - 1.66;
    s.box(tar,x,vent,0,.14,1.3,d*.51);
    for (let i=0; i<6; i++) s.box(iron,x+side*.1,vent-.5+i*.2,0,.17,.09,d*.49,{roll:side*.31});
    s.box(rust,x,vent+.72,0,.56,.14,d*.56);
    for (const z of [-d*.37,d*.37]) {
      s.box(iron,x,roof*.45,z,.25,roof*.9,.27);
      for (const y of [.8,roof-1]) s.box(0x95836e,x,y,z,.32,.13,.36);
    }
  }
  if (roof > 5.5) aerial(s, windowX, roof, -.15);
  if (checkpoint && sector !== "07") {
    s.box(tar, signX, 3.26, front, 2.34, 1.24, .12);
    for (let i = 0; i < 7; i++) s.box(iron, signX, 2.75 + i * .17, front + .13, 2.21, .078, .14, { tilt: .4 });
  }
  if (!checkpoint) {
    const door = w * .12;
    s.box(tar, door, 1.47, front, 3.71, 3.04, .25);
    for (const dir of [-1, 1]) {
      const x = door + dir * .86;
      s.box(0x5b4941, x, 1.39, front + .15, 1.67, 2.78, .09);
      for (const y of [.45, 1.54, 2.58]) s.box(iron, x, y, front + .22, 1.67, .12, .1);
      s.box(0xc8933c, door + dir * 1.48, 1.39, front + .2, .15, 2.54, .02);
    }
    s.box(iron, door, 3.04, front + .2, 4.18, .18, .69);
    s.box(amber, door, 2.93, front + .41, 1.56, .075, .11, { glow: 2 });
  }
  const mesh = new THREE.Mesh(s.build(), weathered());
  const paint = facade(checkpoint && sector !== "07" ? "" : sector, w, roof - .65, signX, checkpoint ? undefined : townLots.find(lot => lot.sector === sector)?.name);
  paint.position.set(0, (roof - .65) / 2, front + .018);
  mesh.add(paint);
  return mesh;
}

function building(lot: Lot) {
  const mesh = bunker(Math.max(lot.width, lot.depth), Math.min(lot.width, lot.depth), lot.roof, lot.sector);
  mesh.rotation.y = lot.width > lot.depth ? (lot.z > 0 ? Math.PI : 0) : (lot.x < -78 ? 1 : -1) * Math.PI / 2;
  return mesh;
}

const checkpoints = new Map<number, THREE.Mesh>();
export function checkpoint({ x, z, width, depth }: Block) {
  let mesh = checkpoints.get(x);
  if (!mesh) {
    mesh = bunker(width, depth, checkpointHeight(x), x > 0 ? "07" : "06", true);
    mesh.rotation.y = Math.PI;
    mesh.position.set(x, 0, z);
    checkpoints.set(x, mesh);
  }
  return mesh.clone();
}

let buildings: THREE.Mesh[] | undefined;
export function createTown(seed: number) {
  buildings ??= townLots.map(building);
  const group = new THREE.Group();
  townLots.forEach((lot, index) => {
    const mesh = buildings![index].clone();
    mesh.position.set(lot.x, yardHeight(lot.x, lot.z, seed), lot.z);
    group.add(mesh);
  });
  return group;
}
