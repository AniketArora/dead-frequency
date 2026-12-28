import { quarantine } from "./quarantine";
import * as THREE from "three";
import { weathered, Sculpt } from "./sculpt";
import { townLots } from "./sim/town";
import { yardHeight } from "./sim/yard";

const tar = 0x263037, iron = 0x425057, stone = 0xb6ac94, glass = 0x101c26;
const amber = 0xffb156, plank = 0x805137;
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

function sign(name: string, width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#15242c";
  c.fillRect(0, 0, 512, 96);
  c.fillStyle = name === "CLINIC" || name === "SUPPLY" ? "#8de1d6" : "#ffd18a";
  c.font = "900 78px sans-serif";
  c.textAlign = "center";
  c.fillText(name.split("").join(" "), 256, 76, 482);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, .92), new THREE.MeshBasicMaterial({ map }));
}

let notice: THREE.Mesh | undefined;
function sealedDoor() {
  if (!notice) {
    const canvas = document.createElement("canvas");
    canvas.width=512;
    canvas.height=160;
    quarantine(canvas.getContext("2d")!,0,0,"SEALED");
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    notice = new THREE.Mesh(new THREE.PlaneGeometry(2.07,.65), new THREE.MeshBasicMaterial({map}));
  }
  return notice.clone();
}

function building(lot: Lot, index: number) {
  const { name, floors, roof, paint, trim } = lot;
  const w = Math.max(lot.width, lot.depth), d = Math.min(lot.width, lot.depth);
  const s = new Sculpt();
  s.box(paint, 0, (roof - 1.15) / 2, 0, w, roof + .85, d);
  s.box(iron, 0, .1, 0, w + .08, .96, d + .08);
  s.box(tar, 0, roof - .1, 0, w + .38, .2, d + .38);
  s.box(stone, 0, roof - .28, 0, w + .22, .18, d + .22);
  for (const side of [-1, 1]) {
    s.box(trim, 0, 2.88, side * (d / 2 + .06), w, .46, .14);
    for (const end of [-1, 1]) {
      s.box(stone, end * (w / 2 - .18), roof / 2, side * d / 2, .36, roof - .25, .22);
    }
    for (let level = 0; level < floors; level++) {
      const y = 1.59 + level * 2.85;
      for (let i = -2; i <= 2; i++) {
        const x = i * w / 5, z = side * d / 2;
        const door = !level && !i;
        const tint = (level * 5 + i + index + side) % 7 === 0 && !door ? amber : glass;
        s.box(iron, x, door ? 1.22 : y, z, 1.71, door ? 2.44 : 1.68, .2);
        s.box(tint, x, y, z + side * .11, 1.49, 1.41, .05, { glow: tint === amber ? 1.3 : 0 });
        s.box(tar, x, y, z + side * .15, .08, 1.47, .06);
        s.box(stone, x, y + .81, z + side * .13, 1.86, .14, .26);
        if (door) {
          s.box(tar,x,.45,z+side*.12,1.55,.88,.08);
          for (const dir of [-1,1]) {
            s.box(iron,x+dir*.59,1.19,z+side*.19,.095,2.32,.08);
            s.box(plank,x,1.16,z+side*(.21+dir*.041),2.13,.22,.077,{roll:dir*.69});
          }
        }
        if (!door && (i + index + level) % 3 === 0) {
          s.box(plank, x, y, z + side * .2, 2, .26, .08, { roll: side * .48 });
          s.box(0xa37e53, x, y - .2, z + side * .26, 1.98, .21, .08, { roll: -.27 });
        }
      }
      for (const offset of [-2.4, 0, 2.4]) {
        s.box(glass, side * w / 2, y, offset, .09, 1.34, 1.27);
        s.box(stone, side * w / 2, y - .7, offset, .32, .14, 1.48);
      }
    }
    s.tube(iron, side * (w / 2 + .09), roof / 2, -d / 2 + .48, .105, .105, roof);
  }
  const front = d / 2;
  for (const side of [-1,1]) {
    const x = side*(w/2-.59);
    s.tube(tar,x,roof/2,front+.18,.075,.075,roof,{},6);
    for(let i=0;i<floors;i++) {
      const y=1.6+i*2.85;
      s.box(iron,x,y,front+.22,.31,.46,.14);
      s.box(stone,x,y,front+.3,.23,.33,.06);
      s.box(tar,side*(w/2+.1),y,.02,.22,1.3,1.68);
      for (let j=-3;j<=3;j++) s.box(iron,side*(w/2+.23),y+j*.16,.02,.14,.075,1.51);
    }
    for (let j=0;j<3;j++) {
      const z=front+.23+j*.04;
      s.box(j===1?0x623620:plank,side*w*.4,1.6+(j-1)*.39,z,2.16,.27,.055,{roll:side*(.14-j*.115)});
    }
    s.box(iron,side*w*.3,roof-.08,front+.18,.13,.95,.19);
    s.box(tar,side*w*.3,roof+.37,front+.25,.82,.39,.45);
    s.box(0xff4a22,side*w*.3,roof+.37,front+.5,.67,.2,.08,{glow:1.55});
  }
  const marquee = name === "CINEMA" || name === "DINER";
  const span = marquee ? w - .6 : 5.7;
  s.box(tar, 0, 2.59, front + .6, span, .19, 1.3);
  s.box(trim, 0, 2.62, front + 1.25, span, .35, .15);
  s.box(amber, 0, 2.5, front + 1.34, span - .2, .05, .06, { glow: 2 });
  s.box(trim, 0, 3.2, front + .25, 5.62, 1.08, .35);
  if (marquee) {
    for (let i = -9; i <= 9; i++) s.ball(amber, i * .58, 2.68, front + 1.34, .074, [1,1,1], { glow: 2 }, 5);
  }
  if (name === "HOTEL" || name === "MOTOR INN") {
    const x = -w / 2 + 1.95;
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(iron, x + a, roof + .8, b - 1, .2, 1.6, .2);
    s.tube(0x86513e, x, roof + 2.95, -1, 1.6, 1.6, 3);
    for (const h of [1.5, 2.25, 3.6, 4.44]) s.tube(tar, x, roof + h, -1, 1.66, 1.66, .13);
    s.tube(iron, x, roof + 4.92, -1, .1, 1.86, .97);
  } else if (name === "CLINIC" || name === "CINEMA") {
    const x = w / 2 - 1.75;
    s.box(trim, x, roof + 1.72, front - .65, 3.18, 3.7, 1.31);
    s.box(tar, x, roof + 3.64, front - .65, 3.47, .2, 1.56);
    if (name === "CLINIC") {
      for (const side of [front + .04, front - 1.34]) {
        s.box(0xd0fff2, x, roof + 1.78, side, .7, 2.45, .1, { glow: 2 });
        s.box(0xd0fff2, x, roof + 1.78, side, 2.45, .7, .11, { glow: 2 });
      }
    } else {
      for (const i of [-1, 0, 1]) s.box(amber, x + i * .72, roof + 1.57, front + .1, .21, i ? 4.65 : 6, .28, { glow: 1.5 });
    }
  } else {
    for (const x of [-3, 3]) {
      s.box(iron, x, roof + .42, -2, 1.88, .84, 1.6);
      s.tube(glass, x, roof + .86, -2, .65, .65, .08);
      for (let i = -2; i <= 2; i++) s.box(iron, x + i * .23, roof + .91, -2, .08, .05, 1.27);
    }
  }
  const mesh = new THREE.Mesh(s.build(), weathered());
  const label = sign(name, 5.45);
  label.position.set(0, 3.2, front + .44);
  mesh.add(label);
  const seal=sealedDoor();
  seal.position.set(0,1.35,front+.34);
  seal.rotation.z=index%2?.095:-.055;
  mesh.add(seal);
  mesh.rotation.y = lot.width > lot.depth ? (lot.z > 0 ? Math.PI : 0) : (lot.x < -78 ? 1 : -1) * Math.PI / 2;
  return mesh;
}

let buildings:THREE.Mesh[] | undefined;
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
