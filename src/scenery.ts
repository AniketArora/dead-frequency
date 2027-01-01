import * as THREE from "three";
import { MeshLambertNodeMaterial } from "three/webgpu";
import { attribute, float, positionLocal, sin, smoothstep, time, uniform, vec3 } from "three/tsl";
import { glow } from "./effects";
import { lit, Sculpt } from "./sculpt";
import { arenaRadius, blocksFor, obstructed, onPlantRoad, mapLayout, yardPlan, type Block } from "./sim/yard";
import { trailGap } from "./sim/yard-gen";
import { onTrail, trails } from "./sim/trails";
import { mulberry32 } from "./math";

const HALF = Math.PI / 2;
const tan = 0x9d8a63, canvas = 0x86805a, rust = 0x7c4527, soot = 0x26221f, iron = 0x2c3336, steel = 0x8b9797;
const mud = 0xa87a4b, wood = 0x5f452c, amber = 0xffa63c, alarm = 0xff4a20;
const stone = 0x66716f, pale = 0x87918d, slate = 0x363f42, moss = 0x475840, grave = 0x86ffc0, violet = 0x9c86ff;

/** A steady number in [0, 1) for detail `i` of a block, so a wreck looks the same on every visit. */
const chance = (b: Block, i: number) => {
  const n = Math.sin(b.x * 12.9898 + b.z * 78.233 + i * 37.719) * 43758.5453;
  return n - Math.floor(n);
};

function hull({ width: L, depth }: Block) {
  const r = depth / 2, y = r * .7;
  const s = new Sculpt()
    .tube(tan, -L * .24, y, 0, r, r, L * .4, { roll: HALF }, 16).tube(tan, L * .3, y * .92, 0, r * .98, r * .72, L * .38, { roll: HALF }, 16)
    .tube(tan, -L * .47, y * .94, 0, r * .52, r * .98, L * .07, { roll: HALF }, 16).tube(soot, L * .03, y * .7, 0, r * .8, r * .8, L * .16, { roll: HALF }, 12)
    .taper(tan, L * .43, y + r * .5, 0, [3.4, .34], [1.7, .24], 3.3).taper(amber, L * .455, y + r * .5 + 2.5, 0, [2.05, .3], [1.75, .28], .5)
    .box(iron, -L * .485, y + r * .44, 0, .5, .5, r * 1.05, { roll: -.5 });
  for (const x of [-.04, .015, .07]) s.ring(steel, L * x, y, 0, r * .97, .07, { yaw: HALF });
  for (const x of [-.37, -.13, .2]) s.tube(x > 0 ? 0x776746 : 0x55796f, L * x, y, 0, r * 1.012, r * 1.012, .5, { roll: HALF }, 16);
  for (let i = 0; i < 6; i++) for (const z of [-1, 1]) s.box(i % 4 ? soot : 0x6fd8c8, -L * .4 + i * 1.15, y + r * .42, z * r * .9, .42, .4, .16, { tilt: z * -.42, glow: i % 4 ? 0 : .7 });
  for (let i = 0; i < 9; i++) s.box(i % 2 ? tan : soot, L * .02 + Math.cos(i * 2.4) * 1.5, .16, Math.sin(i * 2.4) * r * 1.02, .7, .1, .4, { yaw: i, roll: .3 });
  return s;
}

function wing({ width: chord, depth: span }: Block) {
  const s = new Sculpt()
    .taper(soot, .2, 0, 0, [chord * .7, span * .82], [chord * .8, span * .92], .42).taper(tan, 0, .4, 0, [chord, span], [chord * .86, span * .98], .46)
    .tube(tan, -chord * .32, .92, -span * .14, .72, .84, 3.6, { roll: HALF }, 12).tube(soot, -chord * .32 - 1.82, .92, -span * .14, .58, .58, .14, { roll: HALF }, 12)
    .tube(steel, -chord * .32 - 2, .92, -span * .14, .1, .24, .44, { roll: HALF });
  for (const z of [-.33, .06, .27, .42]) s.box(0x6f6145, 0, .875, span * z, chord * .82, .03, .07);
  s.box(0x6f6145, chord * .26, .88, 0, .08, .03, span * .92).box(amber, -chord * .1, .88, span * .47, chord * .6, .035, .4);
  for (const turn of [.5, 2.4, 4.5]) s.bar(iron, [-chord * .32 - 2.02, .92, -span * .14], [-chord * .32 - 2.3, .92 + Math.sin(turn) * 1.35, -span * .14 + Math.cos(turn) * 1.35], .17);
  return s;
}

function tank(b: Block) {
  const r = b.width / 2 - .1, paint = chance(b, 1) > .5 ? 0xa99d7d : 0x8f8a74;
  const s = new Sculpt().tube(soot, 0, .12, 0, r + .1, r + .16, .3, {}, 18).tube(paint, 0, 2.2, 0, r, r, 4, {}, 18)
    .lathe(paint, 0, 4.2, 0, [[r, 0], [r * .72, .42], [r * .28, .6], [0, .62]], {}, 18)
    .tube(amber, 0, 3.3, 0, r + .015, r + .015, .5, {}, 18).tube(rust, 0, .62, 0, r + .02, r + .02, .7, {}, 18)
    .box(iron, 0, 2.1, -r - .02, 1.5, 1.1, .08).box(amber, 0, 2.1, -r - .07, 1.24, .84, .04).box(iron, 0, 2.1, -r - .1, .2, .5, .04, { roll: .5 });
  for (const y of [1.25, 2.9]) s.tube(iron, 0, y, 0, r + .05, r + .05, .1, {}, 18);
  for (const x of [-.24, .24]) s.box(steel, r * .72 + x, 2.3, -r * .72, .06, 4.4, .06);
  for (let i = 0; i < 9; i++) s.box(steel, r * .72, .5 + i * .45, -r * .72, .5, .05, .05);
  return s.tube(iron, -r * .55, 4.95, 0, .24, .24, .5).ball(alarm, -r * .55, 5.26, 0, .14, [1, 1, 1], { glow: 2 })
    .bar(iron, [-r - .3, .35, -r * .5], [-r * .5, .35, -r - .3], .24);
}

function adobe(b: Block) {
  const long = Math.max(b.width, b.depth), thick = Math.min(b.width, b.depth), n = Math.max(2, Math.round(long / 1.55)), w = long / n;
  const s = new Sculpt();
  for (let i = 0; i < n; i++) {
    const x = (i + .5) * w - long / 2, end = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2 || 1);
    const h = 1.35 + end * 1.25 + chance(b, i) * .75;
    s.taper(chance(b, i + 9) > .5 ? mud : 0x9a6d43, x, 0, 0, [w + .03, thick], [w * .96, thick * .82], h)
      .box(0x8a603a, x + (chance(b, i + 21) - .5) * .4, h + .1, 0, w * .52, .24, thick * .7);
    if (i % 2) s.box(0xc59560, x, h * .58, -thick / 2 - .02, .62, .26, .08).box(wood, x + .3, h * .86, 0, .16, .16, thick + .8);
    else s.box(0x7c5534, x - .2, .16, -thick / 2 - .3, .55, .34, .5, { yaw: i });
  }
  return s;
}

function truck(b: Block) {
  const burnt = chance(b, 2) > .5, paint = burnt ? 0x5d4334 : 0x6d7048, L = 6.4;
  const s = new Sculpt()
    .box(iron, 0, .72, 0, L * .96, .24, 1.3).box(paint, -L * .31, 1.62, 0, 1.6, 1.6, 2.3).box(paint, -L * .45, 1.12, 0, .8, .72, 2.1)
    .box(soot, -L * .435, 1.98, 0, .06, .66, 1.9).box(iron, -L * .515, .82, 0, .16, .36, 2.4)
    .box(paint, L * .2, 1.18, 0, 3.7, .2, 2.5).box(iron, L * .2, 1.02, 0, 3.6, .14, 2.3);
  for (const z of [-1, 1]) {
    s.box(paint, L * .2, 1.5, z * 1.2, 3.7, .5, .1).box(z > 0 ? soot : 0xffd9a0, -L * .505, 1.12, z * .74, .1, .26, .32, { glow: z > 0 ? 0 : 1 })
      .box(soot, -L * .31, 1.95, z * 1.16, .9, .6, .06);
    for (const x of [-.32, .12, .36]) s.tube(soot, L * x, .55, z * 1.02, .55, .55, .42, { tilt: HALF }, 12).tube(burnt ? rust : steel, L * x, .55, z * 1.24, .24, .24, .04, { tilt: HALF }, 8);
  }
  for (let i = 0; i < 4; i++) s.ring(steel, L * .2 - 1.7 + i * 1.13, 1.62, 0, 1.16, .045, { yaw: HALF }, Math.PI);
  if (!burnt) s.tube(canvas, L * .2 - .5, 1.62, 0, 1.2, 1.2, 2.3, { roll: HALF }, 14);
  else s.box(wood, L * .16, 1.62, .1, 1.1, .7, .9, { yaw: .3 }).box(rust, L * .34, 1.5, -.3, .8, .5, .8);
  return s;
}

function dish(b: Block) {
  const s = new Sculpt().box(0x8c7c5b, 0, .2, 0, b.width, .4, b.depth).box(0x746545, 0, .44, 0, b.width * .86, .1, b.depth * .86)
    .taper(iron, 0, .45, 0, [2.6, 2.6], [1.5, 1.5], 1.9).tube(amber, 0, 2.42, 0, 1, 1, .22, {}, 12)
    .box(steel, -.95, 3.35, 0, .3, 2, .8).box(steel, .95, 3.35, 0, .3, 2, .8).tube(iron, 0, 4.1, 0, .32, .32, 2.3, { roll: HALF });
  const lean = -.86, at: [number, number, number] = [0, 4.35, -.35];
  s.lathe(0xb9b49c, ...at, [[0, .06], [1.2, .2], [2.3, .68], [3.1, 1.4], [3.2, 1.4], [2.35, .56], [1.2, .06], [0, -.08]], { tilt: lean }, 20)
    .ring(iron, 0, 4.35 + Math.cos(lean) * 1.4, -.35 + Math.sin(lean) * 1.4, 3.16, .07, { tilt: lean + HALF });
  const tip: [number, number, number] = [0, 4.35 + Math.cos(lean) * 3, -.35 + Math.sin(lean) * 3];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094, rim = new THREE.Vector3(Math.cos(a) * 2.7, 1.02, Math.sin(a) * 2.7).applyAxisAngle(new THREE.Vector3(1, 0, 0), lean);
    s.bar(iron, [rim.x, rim.y + at[1], rim.z + at[2]], tip, .07);
  }
  return s.ball(alarm, ...tip, .24, [1, 1, 1], { glow: 2.2 }).box(0x55796f, b.width * .32, 1.05, -b.depth * .3, 1.1, 1.3, .8).box(0x7dffe4, b.width * .32, 1.3, -b.depth * .3 - .42, .7, .3, .04, { glow: 1.5 });
}

function derrick(b: Block) {
  const w = b.width / 2 - .2, top = 9.4;
  const at = (i: number, t: number): [number, number, number] => {
    const r = w * (1 - t * .8), a = HALF * i + HALF / 2;
    return [Math.cos(a) * r * 1.41, t * top, Math.sin(a) * r * 1.41];
  };
  const s = new Sculpt();
  for (let i = 0; i < 4; i++) {
    s.bar(rust, at(i, 0), at(i, 1), .2).box(0x8c7c5b, at(i, 0)[0], .2, at(i, 0)[2], .8, .4, .8);
    for (let j = 0; j < 5; j++) s.bar(j % 2 ? steel : amber, at(i, j / 5 + .04), at(i + 1, (j + 1) / 5), .1).bar(iron, at(i, (j + 1) / 5), at(i + 1, (j + 1) / 5), .1);
  }
  return s.box(iron, 0, top, 0, 1.7, .16, 1.7).box(alarm, 0, top + .45, 0, .34, .5, .34, { glow: 2.4 }).box(0x55796f, 0, .8, 0, 1.8, 1.5, 1.4).box(iron, 0, 1.7, 0, 1.3, .4, 1.1).tube(steel, 0, 4.4, 0, .1, .1, 6.6);
}

function tent(b: Block) {
  const L = Math.max(b.width, b.depth), W = Math.min(b.width, b.depth);
  const s = new Sculpt().taper(canvas, 0, .5, 0, [L * .94, W * .96], [L * .9, .16], 1.9).box(0x6f6a49, 0, .27, 0, L * .94, .54, W * .96)
    .taper(soot, -L * .475, 0, 0, [.06, 1.5], [.06, .5], 1.8).box(0xffc77a, -L * .48, .55, .1, .05, .7, .5, { glow: .9 });
  for (const x of [-.47, 0, .45]) s.box(0x5c5940, L * x, 1.42, 0, .1, 1.98, .24);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.bar(steel, [x * L * .47, 1.6, z * W * .2], [x * L * .53, .05, z * W * .53], .035).box(wood, x * L * .5, .5, z * W * .5, .12, 1, .12);
  return s;
}

function crates(b: Block) {
  const s = new Sculpt().box(wood, 0, .08, 0, b.width, .16, b.depth);
  for (const [x, y, z, w, h, d, tint] of [[-.75, .56, -.35, 1.35, .8, 1.3, 0x5c6646], [.72, .5, -.4, 1.2, .68, 1.2, 0x7a5a34], [-.2, .46, .72, 2.2, .6, .8, 0x6a5430], [-.5, 1.24, -.2, 1.3, .56, 1, 0x7a5a34]] as const) {
    s.box(tint, x, y, z, w, h, d, { yaw: (chance(b, x * 9) - .5) * .12 }).box(iron, x, y, z, w + .03, .08, d + .03);
    s.box(amber, x, y + h * .12, z - d / 2 - .015, w * .3, h * .3, .03);
  }
  return s.tube(rust, 1.05, .6, .75, .32, .32, .9);
}

function tomb(b: Block) {
  const w = Math.min(b.width, b.depth), d = Math.max(b.width, b.depth), door = .35 - d * .37;
  const s = new Sculpt()
    .box(slate, 0, .14, 0, w, .28, d).box(stone, 0, .36, .1, w * .94, .2, d * .93).box(stone, 0, 1.72, .35, w * .78, 2.6, d * .74)
    .box(pale, 0, 3.08, 0, w * .92, .24, d * .92).taper(stone, 0, 3.2, 0, [w * .92, d * .9], [.24, d * .86], 1.1).box(pale, 0, 4.36, 0, .34, .16, d * .9)
    .box(0x12181a, 0, 1.45, door - .03, 1.34, 2.1, .1).box(grave, 0, 1.45, door - .09, .07, 1.9, .04, { glow: 1.3 }).box(slate, 0, 2.64, door - .08, 1.8, .3, .24)
    .ring(pale, 0, 3.62, -d * .435, .28, .07).box(grave, 0, 3.62, -d * .43, .3, .3, .04, { glow: .7, roll: HALF / 2 });
  for (const x of [-1, 1]) {
    for (const z of [-.41, .41]) s.tube(pale, x * w * .38, 1.7, d * z, .19, .23, 2.5, {}, 9).box(pale, x * w * .38, .56, d * z, .56, .24, .56).box(pale, x * w * .38, 2.88, d * z, .54, .2, .54);
    s.box(iron, x * .34, 1.45, door - .1, .5, 1.9, .05).box(steel, x * .14, 1.45, door - .14, .06, .3, .05).box(slate, x * .8, 1.45, door - .06, .24, 2.2, .2).lathe(pale, x * w * .42, 3.2, -d * .42, [[.12, 0], [.24, .2], [.16, .46], [.22, .54]], {}, 8)
      .box(moss, x * w * .3, .5, -d * .44, .9, .1, .5, { yaw: x * .3 });
  }
  return s;
}

function nave(b: Block) {
  const L = Math.max(b.width, b.depth), T = Math.min(b.width, b.depth), apse = b.width > b.depth, n = Math.round(L / 3.6), w = L / n;
  const s = new Sculpt().box(slate, 0, .3, 0, L, .6, T + .5);
  for (let i = 0; i < n; i++) {
    const x = (i + .5) * w - L / 2, h = apse ? 5.4 - Math.abs(i - (n - 1) / 2) * .5 : 3 + chance(b, i) * 1.9;
    s.box(stone, x, .9, 0, w, 1.4, T * .8);
    for (const e of [-1, 1]) s.box(stone, x + e * w * .37, h / 2 + .4, 0, w * .27, h, T * .8);
    if (h > 3.6 && !(apse && i === (n - 1) / 2)) {
      s.taper(stone, x, h - .5, 0, [w * .5, T * .8], [w * .72, T * .8], 1).box(slate, x, 2.6, 0, .08, 2, .1).box(slate, x, 2.5, 0, w * .48, .08, .1);
      s.box(violet, x, 2.5, .04, w * .46, 1.9, .05, { glow: .5 }).box(0xff7a5e, x, 2.1, -.01, w * .2, .5, .05, { glow: .5 });
    }
    s.taper(slate, x - w / 2, .3, 0, [.7, T + .7], [.46, T + .1], Math.min(h, 3.4)).box(moss, x, 1.62, -T * .4, w * .4, .08, .24);
  }
  if (apse) s.box(stone, 0, 5.4, 0, w * 1.6, 1.4, T * .8).tube(violet, 0, 4.1, -T * .1, 1.15, 1.15, .3, { tilt: HALF, glow: .55 }, 18).ring(pale, 0, 4.1, -T * .42, 1.2, .14)
    .box(pale, 0, 4.1, -T * .42, .1, 2.3, .12).box(pale, 0, 4.1, -T * .42, 2.3, .1, .12).box(pale, 0, 6.7, 0, .22, 1.5, .22).box(pale, 0, 6.9, 0, .9, .2, .22);
  return s;
}

function angel() {
  const s = new Sculpt()
    .taper(slate, 0, 0, 0, [1.5, 1.5], [1.2, 1.2], .3).taper(stone, 0, .3, 0, [1.1, 1.1], [.92, .92], .8).box(pale, 0, 1.16, 0, 1.14, .14, 1.14)
    .tube(pale, 0, 1.86, 0, .24, .46, 1.3, {}, 9).taper(pale, 0, 2.42, .02, [.5, .34], [.62, .36], .52).ball(pale, 0, 3.12, -.1, .21, [1, 1.12, 1])
    .tube(stone, 0, 3.12, .02, .1, .3, .56, {}, 8).box(pale, 0, 2.58, -.32, .22, .34, .2).taper(0xffd58a, 0, 2.78, -.34, [.1, .1], [.03, .03], .2, { glow: 2.2 });
  for (const x of [-1, 1]) {
    s.bar(pale, [x * .32, 2.78, -.02], [x * .12, 2.5, -.32], .15);
    // Folded wings: an arch over the shoulder with long feathers hanging from it.
    const arch: [number, number, number][] = [[x * .16, 2.7, .2], [x * .44, 3.42, .3], [x * .8, 3.52, .34], [x * .98, 3.1, .34]];
    for (let i = 0; i < 3; i++) s.bar(pale, arch[i], arch[i + 1], .17);
    for (let i = 0; i < 6; i++) s.taper(i % 2 ? pale : stone, x * (.94 - i * .13), 1.5 + i * .02, .3 - i * .012, [.09, .06], [.2, .1], 1.75 - i * .06, { roll: x * -.05 });
  }
  return s;
}

function oak(b: Block) {
  const bark = 0x3c332c, s = new Sculpt();
  const grow = (from: THREE.Vector3, way: THREE.Vector3, length: number, width: number, depth: number, seed: number) => {
    const to = from.clone().addScaledVector(way, length);
    s.bar(bark, [from.x, from.y, from.z], [to.x, to.y, to.z], width);
    if (!depth) return;
    for (let i = 0; i < (depth > 1 ? 3 : 2); i++) {
      const turn = seed + i * 2.2 + chance(b, seed * 7 + i) * 1.4, spread = .62 + chance(b, seed + i * 5) * .5;
      const next = way.clone().add(new THREE.Vector3(Math.cos(turn) * spread, .12, Math.sin(turn) * spread)).normalize();
      grow(to, next, length * (.62 + chance(b, seed * 3 + i) * .16), width * .58, depth - 1, seed * 1.7 + i + 1);
    }
  };
  grow(new THREE.Vector3(0, -.1, 0), new THREE.Vector3(.08, 1, .05).normalize(), 2.7, .82, 3, 1 + chance(b, 3));
  for (let i = 0; i < 5; i++) s.bar(bark, [0, .5, 0], [Math.cos(i * 1.26) * 1.1, -.08, Math.sin(i * 1.26) * 1.1], .32);
  for (const [x, y, z] of [[-1.5, 2.5, -.9], [1.3, 2.9, -1.2], [.4, 2.2, 1.5]] as const) {
    s.box(iron, x, y + .9, z, .025, 1.5, .025).box(iron, x, y, z, .26, .34, .26).box(grave, x, y, z, .19, .24, .29, { glow: 2 }).box(grave, x, y, z, .29, .24, .19, { glow: 2 });
  }
  return s;
}

/** A ragged conifer, about 5.8 m tall. The boughs hang out of step, so no two sides match. */
function pine(kind: number, distant = false) {
  const roll = mulberry32(kind * 97 + 5);
  const s = new Sculpt().tube(0x48352a,0,2.52,0,.045,.24,5.6,{},8);
  const needles = kind % 2 ? [0x142331,0x233541,0x334850,0x495954] : [0x192932,0x293f3c,0x394943,0x5c664f];
  const bare = kind >= 6;
  const crown = bare ? 4.8 : 1.13 + roll() * 1.53;
  const radius = .94 + roll() * .78;
  for (let i = 0; i < (bare ? 19 : 6); i++) {
    const y = .83 + (crown - .66) * roll(), angle = i * 2.4;
    const spread = (.44 + roll() * .92) * (1 - y * .087);
    const x = Math.sin(angle) * spread, z = Math.cos(angle) * spread;
    const tip = y + (roll() - .55) * .67;
    s.bar(0x483730, [0,y,0], [x,tip,z], .075);
    if (!distant && bare && i % 3) {
      s.bar(0x68534a, [x,tip,z], [x * 1.41,tip + .36,z * 1.41], .039);
      s.bar(0x5a4940, [x,tip,z], [x * .91,tip + .21,z * 1.31], .035);
    }
  }
  if (bare) return s;
  const boughs = distant ? 20 : 48;
  for(let i=0;i<boughs;i++){
    const up=i/boughs, angle=i*2.4+roll()*.35;
    const spread=(radius*(1-up)+.17)*(.69+roll()*.46);
    const y=crown+up*(5.56-crown), tip=y-spread*(.27+roll()*.35);
    const width = spread * (.32 + roll() * .16);
    const points: number[] = [];
    type Point = [number, number, number];
    const root: Point = [0,y+.28,0];
    const bend: Point = [0,y-.06,spread*.51];
    const end: Point = [0,tip,spread];
    for (const side of [-1,1]) {
      const face = (a: Point, b: Point, c: Point) => {
        if (side > 0) points.push(...a,...b,...c);
        else points.push(...a,...c,...b);
      };
      const x = side * width;
      const elbow: Point = [x*.65,y-.17,spread*.38];
      const fork: Point = [x*.55,tip+.09,spread*.68];
      face(root,bend,elbow);
      face(elbow,bend,fork);
      face(bend,end,fork);
      face(elbow,fork,[x,tip-.12*roll(),spread*.73]);
      face(fork,end,[x*.63,tip-.17*roll(),spread*(.88+roll()*.17)]);
    }
    const bough=new THREE.BufferGeometry();
    bough.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    bough.computeVertexNormals();
    s.add(bough,needles[Math.min(3,Math.floor(up*2+roll()*2))],[0,0,0],{yaw:angle});
  }
  s.tube(needles[3],0,5.52,0,.01,.28,.66,{},6);
  return s;
}

/** A shepherd's crook with a lamp on it. The arm reaches towards +X. */
function crook() {
  const s = new Sculpt()
    .taper(stone, 0, 0, 0, [.54, .54], [.38, .38], .32).tube(iron, 0, 1.5, 0, .045, .065, 2.5, {}, 6)
    .ring(iron, .31, 2.74, 0, .31, .04, {}, Math.PI).ring(iron, 0, 1.9, 0, .1, .03, { tilt: HALF })
    .taper(iron, .62, 2.5, 0, [.4, .4], [.08, .08], .2).box(iron, .62, 2.48, 0, .36, .05, .36).box(iron, .62, 2.04, 0, .34, .06, .34)
    .box(0xffc269, .62, 2.26, 0, .21, .36, .21, { glow: 3 });
  for (const x of [-.14, .14]) for (const z of [-.14, .14]) s.box(iron, .62 + x, 2.26, z, .035, .42, .035);
  return s;
}

const POLE = 5.05;
/** A telegraph pole with a work lamp. Its crossarm lies along X, and the lamp hangs over the track. */
function pole() {
  const s = new Sculpt()
    .tube(0x4d3826, 0, 2.8, 0, .1, .16, 5.7, {}, 7).box(0x5b432e, 0, POLE, 0, 1.76, .13, .14).tube(iron, 0, .5, 0, .17, .18, .16, {}, 7)
    .bar(iron, [0, 4.45, 0], [.5, POLE - .06, 0], .04).bar(iron, [0, 4.45, 0], [-.5, POLE - .06, 0], .04)
    .bar(iron, [0, 3.86, 0], [.86, 4.16, 0], .05).taper(iron, .92, 3.98, 0, [.46, .46], [.12, .12], .2)
    .box(0xd6f3ff, .92, 3.96, 0, .3, .06, .3, { glow: 3.4 }).box(0xc4812f, 0, 1.55, -.16, .34, .42, .05);
  for (const x of [-.72, .72]) s.tube(0xcfe3dd, x, POLE + .15, 0, .05, .08, .18, {}, 7);
  return s;
}

/** Where a lamp stands beside a path, which way its arm points, and the pole its wires come from. */
export type Lamp = { x: number; z: number; yaw: number; from?: Lamp };

/** Lamps every `gap` metres along the paths of a map, clear of walls and of the paths themselves. */
function alongPaths(map: string, gap: number, bothSides: boolean): Lamp[] {
  return trails[map].flatMap(({ half, points }) => {
    const found: Lamp[] = [];
    let side = 1, left = gap * .7, last: Lamp | undefined;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, len = Math.hypot(dx, dz);
      for (; left < len; left += gap) {
        const nx = -dz / len * side, nz = dx / len * side, out = half + .6;
        const x = ax + dx / len * left + nx * out, z = az + dz / len * left + nz * out;
        if (bothSides) side = -side;
        const clear = Math.hypot(x, z) < arenaRadius(map) - 4 && !obstructed(x, z, .6, map) && !onTrail(map, x, z, .2);
        const lamp: Lamp | undefined = clear ? { x, z, yaw: Math.atan2(nz, -nx), from: bothSides ? undefined : last } : undefined;
        if (lamp) found.push(lamp);
        last = lamp;
      }
      left -= len;
    }
    return found;
  });
}

type Post = { gap: number; bothSides: boolean; spots?: Lamp[]; layout?: string; sculpt: () => Sculpt; bulb: [x: number, y: number]; tint: number; shape?: THREE.BufferGeometry; halo?: THREE.Sprite };
const posts: Record<string, Post> = {
  fog: { gap: 13, bothSides: true, sculpt: crook, bulb: [.62, 2.26], tint: 0xffa84a },
  dune: { gap: 19, bothSides: false, sculpt: pole, bulb: [.92, 3.9], tint: 0x9fdcff },
};
/** The lamps along a map's paths, worked out again whenever the map is laid out anew. */
export const lamps = (map: string): Lamp[] => {
  const post = posts[map];
  if (!post) return [];
  if (post.layout !== mapLayout(map)) {
    post.layout = mapLayout(map);
    post.spots = alongPaths(map, post.gap, post.bothSides);
  }
  return post.spots!;
};

export function lampPost(map: string, { x, z, yaw }: Lamp, y: number): THREE.Mesh {
  const post = posts[map], [reach, height] = post.bulb;
  const mesh = new THREE.Mesh(post.shape ??= post.sculpt().build(.5), lit);
  const light = (post.halo ??= glow(post.tint, 1.7, .8)).clone();
  light.position.set(reach, height, 0);
  mesh.add(light);
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  return mesh;
}

/** Two slack wires from one telegraph pole to the next. */
export function wires(a: Lamp, b: Lamp, ground: (x: number, z: number) => number): THREE.Mesh {
  const s = new Sculpt();
  for (const side of [-.72, .72]) {
    const end = ({ x, z, yaw }: Lamp) => [x + Math.cos(yaw) * side, ground(x, z) + POLE + .2, z - Math.sin(yaw) * side];
    const from = end(a), to = end(b);
    const at = (t: number) => from.map((v, i) => v + (to[i] - v) * t - (i === 1 ? 2.6 * t * (1 - t) : 0)) as [number, number, number];
    for (let i = 0; i < 7; i++) s.bar(0x171310, at(i / 7), at((i + 1) / 7), .035);
  }
  return new THREE.Mesh(s.build(0), lit);
}

const pineMaterial = lit.clone();
pineMaterial.side = THREE.DoubleSide;
const pines: THREE.BufferGeometry[] = [];
const farPines: THREE.BufferGeometry[] = [];
export function conifer(i: number): THREE.Mesh {
  const kind = i % 8;
  const tree = new THREE.Mesh(pines[kind] ??= pine(kind).build(1.6), pineMaterial);
  tree.userData.distant = farPines[kind] ??= pine(kind, true).build(1.6);
  return tree;
}
export const CONIFER_HEIGHT = 5.8;

function slab() {
  return new Sculpt().box(slate, 0, .1, 0, 1.7, .2, 2.9).taper(stone, 0, .2, 0, [1.4, 2.6], [1.3, 2.5], .5).box(pale, .05, .78, .03, 1.52, .16, 2.72, { yaw: .06 })
    .box(stone, .05, .9, .2, .5, .14, 1.5, { yaw: .06 }).ball(stone, 0, .93, -.82, .19, [1, .8, 1.1]).box(slate, .03, 1, -.05, .12, .06, .7, { yaw: .06 })
    .tube(0xe9dfc4, -.55, .98, -1.1, .05, .06, .22).taper(0xffc45a, -.55, 1.09, -1.1, [.07, .07], [.02, .02], .15, { glow: 2.4 }).box(moss, .5, .24, -1.3, .7, .1, .3);
}

function well(b: Block, dusty: boolean) {
  const rock = dusty ? 0x9b7b54 : stone, r = b.width / 2 - .08;
  const s = new Sculpt().lathe(rock, 0, 0, 0, [[r, 0], [r * .94, .9], [r * .72, .9], [r * .7, .3], [0, .3]], {}, 12).tube(dusty ? 0x2a5f66 : 0x2f8a63, 0, .42, 0, r * .7, r * .7, .04, { glow: dusty ? .4 : 1.1 }, 12);
  for (let i = 0; i < 12; i++) s.box(i % 2 ? rock : dusty ? 0x86683f : slate, Math.cos(i * HALF / 3) * r * .84, .95, Math.sin(i * HALF / 3) * r * .84, .44, .16, .36, { yaw: -i * HALF / 3 });
  for (const x of [-1, 1]) s.box(wood, x * r * .8, 1.7, 0, .16, 1.8, .16).box(dusty ? 0x8a603a : slate, 0, 2.75, x * .5, r * 2.2, .1, 1.24, { tilt: x * .6 });
  return s.tube(wood, 0, 2.05, 0, .11, .11, r * 1.7, { roll: HALF }).box(iron, .1, 1.6, 0, .03, .9, .03).tube(wood, .1, 1.1, 0, .2, .15, .3);
}

const pieces: Partial<Record<Block["kind"], (b: Block, dusty: boolean) => Sculpt>> = {
  hull, wing, tank, adobe, truck, dish, derrick, tent, crates, tomb, nave, angel, oak, slab, well,
};
/** Drawn along X. Everything else already follows its block's own axes. */
const lengthways = new Set<Block["kind"]>(["adobe", "truck", "tent", "nave"]);
/** Drawn along Z, with the front towards -Z. */
const endways = new Set<Block["kind"]>(["tomb", "slab"]);

const built = new WeakMap<Block, THREE.BufferGeometry>();

/** The set piece that fills a block, or null for one that a loaded model covers. */
export function setPiece(b: Block, map: string): THREE.Mesh | null {
  const make = pieces[b.kind];
  if (!make) return null;
  let geometry = built.get(b);
  if (!geometry) {
    geometry = make(b, map === "dune").build(1.1);
    // Tombs that lie across the map open towards its middle.
    if (lengthways.has(b.kind) && b.depth > b.width) geometry.rotateY(HALF);
    if (endways.has(b.kind) && b.width > b.depth) geometry.rotateY(b.x > 0 ? HALF : -HALF);
    geometry.computeBoundingBox();
    built.set(b, geometry);
  }
  return new THREE.Mesh(geometry, lit);
}

const ROOM = 15.9;
let vault: THREE.BufferGeometry | undefined;

/** One side of the crypt, built along X with its face towards -Z. */
function vaultWall() {
  const s = new Sculpt().box(stone, 0, 2.3, .5, ROOM * 2 + 2, 4.6, .8).box(slate, 0, .3, .02, ROOM * 2 + 1, .6, .3).box(pale, 0, 4.5, .04, ROOM * 2 + 1, .34, .4).box(slate, 0, 4.95, .4, ROOM * 2 + 2, .6, 1);
  const bay = ROOM * 2 / 6;
  for (let i = 0; i <= 6; i++) {
    const x = i * bay - ROOM;
    s.box(slate, x, .35, -.12, 1.1, .7, .5).taper(pale, x, .7, -.1, [.8, .4], [.66, .3], 3.3).box(slate, x, 4.15, -.12, 1, .36, .5);
    if (i === 6) break;
    const c = x + bay / 2;
    // Alternate bays hold a coffin shelf or a stack of skulls.
    s.box(0x0d1214, c, 2.05, .12, bay * .52, 2.7, .12).taper(0x0d1214, c, 3.38, .12, [bay * .52, .12], [.5, .12], .56);
    if (i % 2) for (let j = 0; j < 18; j++) s.ball(j % 5 ? 0xb5a988 : 0x91866a, c - 1.02 + (j % 6) * .41, .98 + Math.floor(j / 6) * .4, 0, .2, [1, 1, 1], {}, 6);
    else for (const y of [1, 2.2]) s.box(slate, c, y, .02, bay * .5, .12, .5).box(0x4b2f22, c, y + .32, .02, 2, .5, .42).box(0xb98a3a, c, y + .36, -.2, .7, .07, .03);
    if (i % 2) s.box(0xb5a988, c, 2.42, 0, bay * .44, .1, .3);
    const torch = x + .02;
    if (i) s.box(iron, torch, 2.5, -.42, .1, .5, .3).tube(iron, torch, 2.82, -.52, .17, .1, .2).taper(alarm, torch, 2.9, -.52, [.24, .24], [.04, .04], .46, { glow: 2 }).taper(0xffc45a, torch, 2.9, -.52, [.13, .13], [.02, .02], .3, { glow: 2.4 });
  }
  return s.build(1.3);
}

/** Four walls just outside the crypt's walkable square. Each carries its plane, so the near ones can drop out of view. */
export function vaultWalls(): THREE.Mesh[] {
  vault ??= vaultWall();
  return [0, 1, 2, 3].map(i => {
    const wall = new THREE.Mesh(vault, lit), a = i * HALF, out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    wall.rotation.y = a;
    wall.position.copy(out).multiplyScalar(ROOM + .1);
    wall.userData.wall = new THREE.Plane(out.negate(), ROOM + 1.2);
    return wall;
  });
}

type Cover = { tint: [number, number]; make: (tint: [number, number]) => THREE.BufferGeometry; share: number; size: [number, number] };

/** Bent blades with darker roots. `bend` marks how far the wind moves each point. */
function tuft([root, tip]: [number, number], blades: number, height: number) {
  const points: number[] = [], colors: number[] = [], bend: number[] = [], normals: number[] = [];
  const low = new THREE.Color(root), high = new THREE.Color(tip);
  for (let i = 0; i < blades; i++) {
    const a = i * 2.4, lean = .25 + (i % 3) * .16, h = height * (.62 + (i * .37 % 1) * .5), w = .035 + (i % 2) * .012;
    const x = Math.cos(a) * .06 * (i % 3), z = Math.sin(a) * .06 * (i % 3), sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    const tx = x + Math.cos(a) * lean * h, tz = z + Math.sin(a) * lean * h;
    points.push(x - sx, 0, z - sz, x + sx, 0, z + sz, tx, h, tz);
    colors.push(low.r, low.g, low.b, low.r, low.g, low.b, high.r, high.g, high.b);
    bend.push(0, 0, h);
    for (let j = 0; j < 3; j++) normals.push(0, 1, 0);
  }
  return new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(points, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
    .setAttribute("color", new THREE.Float32BufferAttribute(colors, 3)).setAttribute("bend", new THREE.Float32BufferAttribute(bend, 1));
}

function still(sculpt: Sculpt) {
  const geometry = sculpt.build(.12);
  geometry.deleteAttribute("glow");
  return geometry.setAttribute("bend", new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count), 1));
}

const pebbles = ([a, b]: [number, number]) => still(new Sculpt()
  .add(new THREE.IcosahedronGeometry(.15), a, [0, .06, 0], { yaw: .4 }).add(new THREE.IcosahedronGeometry(.09), b, [.24, .03, .1]).add(new THREE.IcosahedronGeometry(.07), a, [-.14, .02, .22], { yaw: 1 }));
const outcrop = ([slate, shale]: [number, number]) => still(new Sculpt()
  .add(new THREE.DodecahedronGeometry(1).scale(1.31,.86,1.14), slate, [0,-.36,0], { tilt: .13, roll: -.27 })
  .add(new THREE.IcosahedronGeometry(1).scale(.73,.65,.76), shale, [.86,-.15,.42], { roll: .12 })
  .add(new THREE.DodecahedronGeometry(1).scale(.48,.46,.62), slate, [.42,-.19,1.08], { tilt: .34 }));
const bones = ([a, b]: [number, number]) => still(new Sculpt()
  .bar(a, [-.26, .05, -.08], [.2, .05, .12], .055).bar(b, [-.1, .06, .2], [.18, .05, -.2], .05).ball(a, .3, .09, .02, .1, [1, .9, 1.1], {}, 6).ball(a, -.28, .05, -.09, .05, [1, 1, 1], {}, 5).ball(a, .22, .05, .13, .05, [1, 1, 1], {}, 5));
const litter = ([a, b]: [number, number]) => still(new Sculpt()
  .box(a, 0, .02, 0, .32, .02, .24, { yaw: .5, roll: .06 }).box(b, .22, .03, .2, .16, .05, .1, { yaw: 1.2 }).box(a, -.24, .015, .14, .2, .02, .14, { yaw: 2.1 }));

const covers: Record<string, Cover[]> = {
  yard: [
    { tint: [0x433929, 0xbb9e59], make: t => tuft(t, 14, .38), share: .6, size: [.7, 1.4] },
    { tint: [0x7d8580, 0x4a565a], make: litter, share: .1, size: [.7, 1.3] },
    { tint: [0x4c575c, 0x333d42], make: pebbles, share: .3, size: [.8, 2.5] },
    { tint: [0x494a56, 0x626371], make: outcrop, share: 0, size: [.8, 1.65] },
  ],
  dune: [
    { tint: [0x4d3a20, 0xc79f5a], make: t => tuft(t, 11, .5), share: .55, size: [.6, 1.6] },
    { tint: [0x8c6a45, 0x6c4c30], make: pebbles, share: .37, size: [.6, 2.4] },
    { tint: [0xd8c8a2, 0xb7a47c], make: bones, share: .08, size: [.9, 1.6] },
  ],
  fog: [
    { tint: [0x0e1a17, 0x55786a], make: t => tuft(t, 12, .52), share: .72, size: [.7, 1.7] },
    { tint: [0x5d6a69, 0x3d484a], make: pebbles, share: .2, size: [.6, 1.7] },
    { tint: [0xaeb4a0, 0x858d7e], make: bones, share: .08, size: [.8, 1.4] },
  ],
};

const REACH = 38, CELL = 8;

/** Low ground cover that nobody could mistake for an obstacle. Only the part near the player is ever submitted. */
export class GroundCover {
  readonly group = new THREE.Group();
  private walker = uniform(new THREE.Vector3());
  private beds: { mesh: THREE.InstancedMesh; cells: Map<number, THREE.Matrix4[]> }[] = [];
  private at = NaN;
  private material = new MeshLambertNodeMaterial({ side: THREE.DoubleSide });

  constructor() {
    const paint = attribute("color", "vec3"), bend = attribute("bend", "float");
    this.material.colorNode = paint;
    this.material.emissiveNode = paint.mul(.16);
    // Wind rolls across the field, and the blades part around the player's boots.
    const gust = sin(positionLocal.x.mul(.35).add(positionLocal.z.mul(.22)).add(time.mul(1.7))).mul(.16).add(sin(time.mul(4.1).add(positionLocal.x.mul(2.3))).mul(.05));
    const away = positionLocal.xz.sub(this.walker.xz), near = smoothstep(float(1.25), float(.15), away.length());
    const push = away.normalize().mul(near.mul(.55));
    this.material.positionNode = positionLocal.add(vec3(gust.add(push.x), near.mul(-.35), gust.mul(.5).add(push.y)).mul(bend));
  }

  build(map: string, seed: number, height: (x: number, z: number) => number) {
    for (const { mesh } of this.beds) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); }
    this.beds.length = 0;
    this.at = NaN;
    const kinds = covers[map];
    if (!kinds) return;
    const rng = mulberry32(seed * 7 + 401), rim = arenaRadius(map) + 8, pose = new THREE.Object3D();
    const count = Math.round(Math.PI * rim ** 2 / (map === "yard" ? 10 : 9));
    const beds = kinds.map(() => new Map<number, THREE.Matrix4[]>());
    const rocks = kinds.findIndex(bed => bed.make === outcrop);
    const normal = new THREE.Vector3();
    const plan = map === "yard" ? yardPlan() : null;
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * rim;
      let x = Math.cos(a) * r, z = Math.sin(a) * r;
      // Grass crowds the verges of the authored crossroads.
      if (map === "yard" && !plan && i % 12 === 0) {
        const verge = Math.sign(x) * (4.38 + rng() ** 2 * 1.65);
        if (i % 24) x = verge;
        else z = verge;
      }
      let pick = rng(), kind = 0;
      while (kind < kinds.length - 1 && pick > kinds[kind].share) pick -= kinds[kind++].share;
      // Rock breaks through on steep ground: the authored uplink pass, or any steep slope in a generated station's woods.
      if (rocks >= 0 && (plan ? r > 30 : Math.abs(x) > 8 && Math.abs(x) < 30 && z > 61 && z < 104)) {
        normal.set(height(x-1,z)-height(x+1,z), 2, height(x,z-1)-height(x,z+1));
        if (Math.hypot(normal.x, normal.z) > 1.25) kind = rocks;
      }
      const size = kinds[kind].size, scale = size[0] + rng() * (size[1] - size[0]), turn = rng() * 6.28;
      // Growth keeps to the verges: off the road, the worn tracks and anything built.
      if (obstructed(x, z, .3, map) || onTrail(map, x, z, kind ? -.6 : .2)) continue;
      if (plan) {
        if (Math.hypot(x, z) < 9 || trailGap(plan.roads, x, z) < .4) continue;
      } else {
        if (map === "yard" && (Math.hypot(x,z) < 9 || (Math.abs(x+78)<4 && Math.abs(z)<65) || onPlantRoad(x, z))) continue;
        if (map === "yard" && Math.min(Math.abs(x), Math.abs(z)) < 4.36) continue;
      }
      pose.position.set(x, height(x, z) - .02, z);
      if (kind === rocks) {
        pose.quaternion.setFromUnitVectors(pose.up, normal.normalize());
        pose.rotateY(turn);
      } else pose.rotation.set(0, turn, 0);
      pose.scale.setScalar(scale);
      pose.updateMatrix();
      const key = Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
      const cell = beds[kind].get(key);
      if (cell) cell.push(pose.matrix.clone());
      else beds[kind].set(key, [pose.matrix.clone()]);
    }
    for (const [i, cells] of beds.entries()) {
      const mesh = new THREE.InstancedMesh(kinds[i].make(kinds[i].tint), this.material, 700);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      this.beds.push({ mesh, cells });
    }
  }

  update(x: number, y: number, z: number, on: boolean) {
    this.group.visible = on;
    if (!on) return;
    this.walker.value.set(x, y, z);
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), here = i * 1000 + j;
    if (here === this.at) return;
    this.at = here;
    const reach = Math.ceil(REACH / CELL);
    for (const { mesh, cells } of this.beds) {
      let n = 0;
      for (let u = -reach; u <= reach; u++) for (let v = -reach; v <= reach; v++) {
        if (u * u + v * v > reach * reach) continue;
        for (const matrix of cells.get((i + u) * 1000 + j + v) ?? []) if (n < mesh.instanceMatrix.count) mesh.setMatrixAt(n++, matrix);
      }
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, n * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
}

/** Every block on a map that this module draws. Tests use it to check that nothing solid is left invisible. */
export const drawn = (map: string) => blocksFor(map).filter(b => pieces[b.kind]);
