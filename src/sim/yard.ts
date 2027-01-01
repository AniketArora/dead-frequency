import { checkpointHeight, townBlocks } from "./town";
import { armorySpots, expedition, zips, useGeneratedYard } from "./expedition";
import { mulberry32 } from "../math";
import { generateYard, trailGap, type YardPlan, type Site, type Rect } from "./yard-gen";
import { trails as openTrails, type Trail } from "./trails";
import { generateDune, generateFog, type OpenPlan } from "./open-gen";
export type Block = {
  roof?: number;
  /** A generated cooling plant's silo, drawn as the tall stack, or the radar the big dish stands on. */
  tag?: "stack" | "dish";
  x: number; z: number; width: number; depth: number;
  kind: "radar" | "silo" | "turbine" | "wall" | "cargo" | "freight" | "sandbag" | "fence" | "grave" | "arch" | "cactus" | "stone" | "pine" | "prop"
    | "hull" | "wing" | "tank" | "adobe" | "truck" | "dish" | "derrick" | "tent" | "crates" | "tomb" | "nave" | "angel" | "oak" | "slab" | "well" | "barrier";
};

export const blocks: Block[] = [];
let planSeed = 0;
/** The generated Station 07 in play, or null for the authored one. */
let plan: YardPlan | null = null;
/** Shipping containers where the authored layout has them. Each run moves, turns, pairs or drops some of them. */
const containerSlots: (Block & { turn?: boolean })[] = [];
function wall(x: number, z: number, width: number, depth: number) {
  blocks.push({ x, z, width, depth, kind: "wall", roof: z === 12 ? checkpointHeight(x) : undefined });
}

for (const side of [-1, 1]) {
  // The helipad has four road gates and a gap in each corner for circling back.
  wall(side * 10, 12, 11, 1);
  wall(side * 9, -12, 9, 1);
  for (const z of [-10.65,10.65]) {
    blocks.push({ x: side * 7.8, z, width: 3.9, depth: 1.32, kind: "prop" });
  }
  wall(side * 12, 6.5, 1, 5);
  wall(side * 12, -6.5, 1, 5);
  blocks.push(
    { x: side * 9, z: 29, width: 2.8, depth: 2.8, kind: "prop" },
    { x: side * 10, z: -34, width: 4.8, depth: 3.2, kind: "prop" },
    { x: side * 10, z: -27, width: 5, depth: 3.2, kind: "prop" },
  );
  wall(side * 5, 19, 1, 10);
  wall(side * 11, 36, 13, 1);
  wall(side * 5, -23, 1, 12);
  wall(side * 15, -40, 20, 1);
  wall(side * 34, 11, 1, 13);
  wall(side * 34, -11, 1, 13);
  wall(side * 46, 28, 16, 1);
  wall(side * 46, -28, 16, 1);
  wall(side * 15, 58, 22, 1);
  wall(side * 15, -58, 22, 1);
  // Container rows flank the east-west supply road. Where each one lands changes with the run.
  for (const z of [-18, -8, 8, 18]) {
    containerSlots.push({ x: side * 26, z, width: 7, depth: 2.8, kind: z * side > 0 ? "cargo" : "freight", turn: true });
  }
  for (const x of [44, 58]) {
    containerSlots.push({ x: side * x, z: 10, width: 3, depth: 10, kind: "freight" });
    containerSlots.push({ x: side * x, z: -13, width: 3, depth: 8, kind: "cargo" });
  }
}

export const arenaRadius = (map: string) => map === "yard" ? 176 : map === "dune" || map === "fog" ? 140 : 84;

// Clockwise service road. Bend around the foundations as the lane enters each station.
export const stations: Site[] = [
  {x:0,z:124,name:"SATELLITE RIDGE",plant:"radar",color:"#ffb347"},
  {x:88,z:88,name:"RESERVE",plant:"silo",color:"#79c6db"},
  {x:124,z:0,name:"DYNAMO",plant:"turbine",color:"#ec7038"},
  {x:88,z:-88,name:"COOLING PLANT",plant:"silo",color:"#59e8c5"},
  {x:0,z:-124,name:"GROUND ZERO",plant:"radar",color:"#b0dfec"},
  {x:-88,z:-88,name:"EXHAUST",plant:"turbine",color:"#efb53d"},
  {x:-124,z:0,name:"REFINERY",plant:"silo",color:"#ff784a"},
  {x:-88,z:88,name:"DEAD FOREST",plant:"radar",color:"#8cdae3"},
];
const authoredStations = stations.map(s => ({ ...s }));
export const serviceRoad = authoredStations.flatMap(({x,z},i)=>{
  const end = authoredStations[(i+1)%authoredStations.length];
  if (Math.abs(end.z-z)>Math.abs(end.x-x)) return [{x,z}];
  const dx = Math.sign(end.x-x)*6, dz = Math.sign(end.z-z)*6;
  return [{x,z},{x:x+dx,z:z+dz},{x:end.x-dx,z:end.z-dz}];
});
export const reactorFootprint: Block = {kind:"prop",x:0,z:-135,width:13.6,depth:13.6,roof:11.87};
blocks.push(reactorFootprint);
for (const {x,z,plant} of authoredStations) {
  for (const sign of [-1,1]) {
    const side = x+sign*11;
    blocks.push({x:side,z,width:6,depth:6,kind:z===-124 ? "freight" : plant});
    if (plant==="radar") wall(side,z+13,12,1);
    if (plant==="silo") blocks.push({x:side,z:z-13,width:8,depth:3,kind:"freight"});
    if (plant==="turbine") wall(x+sign*20,z,1,16);
  }
}
for (const sx of [-1,1]) for (const sz of [-1,1]) {
  wall(sx*63,sz*56,1,20);
  containerSlots.push({x:sx*48,z:sz*64,width:10,depth:3,kind:"cargo"});
  wall(sx*14,sz*86,18,1);
  containerSlots.push({x:sx*86,z:sz*12,width:3,depth:12,kind:"freight"});
  // Stagger the outer checkpoint pairs on the shoulders of the loop.
  wall(sx*56,sz*121,16,1);
  wall(sx*121,sz*56,1,16);
  containerSlots.push({x:sx*35,z:sz*149,width:8,depth:3,kind:"cargo"},
    {x:sx*149,z:sz*35,width:3,depth:8,kind:"freight"});
}

blocks.push(...townBlocks);
export const convoy = [
  [-74,21.4,1.48,true],[-82.6,8.4,-1.52,false],[-74,-8.2,1.48,false],[6.3,63.4,.18,true],
] as const;
for (const [x,z,yaw] of convoy) {
  const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));
  blocks.push({kind:"prop",x,z,width:7.3*c+2.55*s,depth:7.3*s+2.55*c,roof:2.74});
}
for(const z of [-5.1,5.1]) blocks.push({kind:"prop",x:55,z,width:14,depth:1.1,roof:4.4});
// Crate stairs onto the Supply roof, spaced so a climber is not shoved off the next step.
for (const [z, roof] of [[9.4, 1.15], [11.6, 2.25], [13.8, 3.45]] as const) {
  blocks.push({ kind: "prop", x: -61.4, z, width: 2.1, depth: 2.1, roof });
}
// Watchtower pads for the compound zip line.
for (const z of [24, -24]) blocks.push({ kind: "prop", x: -108, z, width: 2.6, depth: 2.6, roof: 7.2 });

/** Pines around the Yard. Trunks stop bodies, but shots pass them and routes ignore them. */
export const trees: { x: number; z: number; height: number }[] = [];
const TRUNK = .34;

// Dust Relay authored layout: sandbag lane walls with 5-7m gaps, aqueduct
// piers, watchtower base, cactus clusters and rubble. Centre spawn stays open.
export const duneBlocks: Block[] = [];
const dune = (x: number, z: number, width: number, depth: number, kind: Block["kind"]) =>
  duneBlocks.push({ x, z, width, depth, kind });
for (const [x, z, w] of [[-24, -14, 11], [-7, -14, 10], [8, -14, 10], [25, -14, 11]] as const) dune(x, z, w, 1.2, "sandbag");
for (const [x, z, w] of [[-16, 16, 12], [1, 16, 10], [18, 16, 12]] as const) dune(x, z, w, 1.2, "sandbag");
for (const [x, z, d] of [[-16, -19, 11], [-16, -2, 9], [-16, 13, 11]] as const) dune(x, z, 1.2, d, "sandbag");
for (const [x, z, d] of [[16, -20, 12], [16, -3, 10], [16, 14, 12]] as const) dune(x, z, 1.2, d, "sandbag");
dune(-27.5, 24, 1.7, 2.0, "arch");
dune(-20.5, 24, 1.7, 2.0, "arch");
dune(18, -22, 3.4, 3.4, "prop"); // watchtower footprint (existing watertower model)
for (const [x, z] of [[-32, 6], [30, 26], [-6, 32], [34, -6], [-20, -32]] as const) dune(x, z, 1.4, 1.4, "cactus");
for (const [x, z] of [[12, -30], [-34, -20], [6, 22]] as const) dune(x, z, 2.6, 2.6, "stone");
// Outer Dust Relay cover so the enlarged 140 m disk is not empty.
for (const [x, z, w] of [[-62, -52, 14], [-40, -52, 12], [-18, -52, 10], [6, -52, 10], [28, -52, 12], [52, -52, 14]] as const) dune(x, z, w, 1.2, "sandbag");
for (const [x, z, w] of [[-54, 54, 13], [-30, 54, 12], [-6, 54, 11], [18, 54, 12], [42, 54, 13], [64, 54, 11]] as const) dune(x, z, w, 1.2, "sandbag");
for (const [x, z, d] of [[-54, -70, 12], [-54, -46, 11], [-54, 46, 11], [-54, 70, 12]] as const) dune(x, z, 1.2, d, "sandbag");
for (const [x, z, d] of [[54, -68, 12], [54, -44, 10], [54, 44, 10], [54, 68, 12]] as const) dune(x, z, 1.2, d, "sandbag");
for (const [x, z, w] of [[-70, -96, 16], [-44, -96, 14], [-16, -96, 12], [14, -96, 12], [42, -96, 14], [70, -96, 16]] as const) dune(x, z, w, 1.2, "sandbag");
for (const [x, z, w] of [[-68, 98, 15], [-40, 98, 13], [-10, 98, 12], [18, 98, 13], [48, 98, 14], [74, 98, 12]] as const) dune(x, z, w, 1.2, "sandbag");
for (const [x, z] of [[-78, 8], [80, -8], [-8, 78], [10, -80], [-72, 72], [74, 70], [-70, -74], [68, -76], [-100, 36], [102, -32], [-36, 104], [38, -108], [92, 92], [-94, 90], [96, -88], [-90, -94]] as const) dune(x, z, 1.4, 1.4, "cactus");
for (const [x, z] of [[-66, 20], [64, -22], [22, 72], [-18, -74], [88, 18], [-86, -16], [16, 108], [-14, -110], [110, -50], [-108, 48]] as const) dune(x, z, 2.6, 2.6, "stone");
// Places to steer by, one or two in every direction from the pad.
// North-east: a transport that came down short of the strip.
dune(104, 58, 18, 4.4, "hull"); dune(100, 68, 6, 13, "wing"); dune(108, 46, 5, 11, "wing");
// West: a convoy that burned on the supply track, and the fuel it was bringing.
dune(-104, 9, 6.4, 2.7, "truck"); dune(-116, -9, 6.4, 2.7, "truck"); dune(-88, 10, 6.4, 2.7, "truck");
for (const [x, z] of [[-108, -44], [-108, -54], [-98, -49]] as const) dune(x, z, 6.4, 6.4, "tank");
dune(-90, -36, 2.7, 6.4, "truck"); dune(-99, -40, 3, 2.4, "crates");
// North: the relay dishes. South: the drill tower and its camp.
dune(28, 122, 6.4, 6.4, "dish"); dune(-28, 122, 6.4, 6.4, "dish"); dune(-20, 117, 3, 2.4, "crates");
dune(-34, -118, 5, 5, "derrick"); dune(26, -122, 7, 4.4, "tent"); dune(17, -120, 3, 2.4, "crates"); dune(35, -118, 4.4, 7, "tent");
// South-east: a mud-brick hamlet around its well.
dune(103, -58, 14, 1.2, "adobe"); dune(96, -65.5, 1.2, 13, "adobe"); dune(110.5, -65, 1.2, 9, "adobe"); dune(103, -75, 9, 1.2, "adobe");
dune(103, -66.5, 2.4, 2.4, "well");
// Between the lanes and the outer rows.
dune(46, 22, 4.4, 7, "tent"); dune(39, 27, 3, 2.4, "crates"); dune(-46, 28, 2.7, 6.4, "truck");
dune(-42, -34, 7, 4.4, "tent"); dune(-44, -22, 3, 2.4, "crates"); dune(43, -30, 6.4, 2.7, "truck");

// Fog Cemetery authored layout: iron fence square at +-36 with an 8m gate
// centred on each side, grave-row clusters, crypt-door facade block east of
// spawn, dead-pine corners. Centre and lantern path stay open.
export const fogBlocks: Block[] = [];
const fog = (x: number, z: number, width: number, depth: number, kind: Block["kind"]) =>
  fogBlocks.push({ x, z, width, depth, kind });
fog(-20, -36, 32, 0.8, "fence"); fog(20, -36, 32, 0.8, "fence");
fog(-20, 36, 32, 0.8, "fence"); fog(20, 36, 32, 0.8, "fence");
fog(-36, -20, 0.8, 32, "fence"); fog(-36, 20, 0.8, 32, "fence");
fog(36, -20, 0.8, 32, "fence"); fog(36, 20, 0.8, 32, "fence");
for (const [x, z] of [[-30, -26], [-22, -18], [-14, -10], [-16, 26], [-6, 26], [6, 26]] as const) fog(x, z, 3.4, 2.8, "grave");
fog(11, -6, 1.4, 5.2, "prop"); // crypt facade behind the crypt interact at (8,-6)
for (const [x, z] of [[-32, -32], [32, -30], [-32, 30], [30, 32], [-28, 8]] as const) fog(x, z, 1.1, 1.1, "pine");
// Outer Fog Cemetery plots so the enlarged 140 m disk is not empty.
fog(-42, -68, 44, 0.8, "fence"); fog(42, -68, 44, 0.8, "fence");
fog(-42, 68, 44, 0.8, "fence"); fog(42, 68, 44, 0.8, "fence");
fog(-68, -42, 0.8, 44, "fence"); fog(-68, 42, 0.8, 44, "fence");
fog(68, -42, 0.8, 44, "fence"); fog(68, 42, 0.8, 44, "fence");
fog(-58, -104, 52, 0.8, "fence"); fog(58, -104, 52, 0.8, "fence");
fog(-58, 104, 52, 0.8, "fence"); fog(58, 104, 52, 0.8, "fence");
fog(-104, -58, 0.8, 52, "fence"); fog(-104, 58, 0.8, 52, "fence");
fog(104, -58, 0.8, 52, "fence"); fog(104, 58, 0.8, 52, "fence");
for (const [x, z] of [[-56, -50], [-46, -42], [-50, 48], [-38, 56], [48, -52], [56, -42], [46, 50], [54, 58], [-78, -18], [-86, 16], [80, 18], [86, -16], [-20, -86], [18, -90], [-16, 88], [22, 84], [-92, -78], [90, -80], [-88, 82], [94, 78]] as const) fog(x, z, 3.4, 2.8, "grave");
for (const [x, z] of [[-64, -64], [64, -62], [-62, 64], [64, 64], [-96, 12], [98, -10], [-12, 98], [14, -98], [-108, -108], [110, -106], [-106, 108], [108, 110], [-48, 8], [50, -10]] as const) fog(x, z, 1.1, 1.1, "pine");
// Stone mourners line each avenue outside the inner gates.
for (const s of [-1, 1]) for (const t of [-1, 1]) { fog(s * 9, t * 42, 1.5, 1.5, "angel"); fog(t * 42, s * 9, 1.5, 1.5, "angel"); }
// Family vaults: two by the crypt, a ring outside the first fence, then one by each corner gate.
fog(22, -23, 4.6, 5.4, "tomb"); fog(24, 20, 4.6, 5.4, "tomb");
fog(24, 58, 4.6, 5.4, "tomb"); fog(-25, 59, 4.6, 5.4, "tomb"); fog(26, -59, 4.6, 5.4, "tomb"); fog(-24, -58, 4.6, 5.4, "tomb");
fog(59, 26, 5.4, 4.6, "tomb"); fog(60, -30, 5.4, 4.6, "tomb"); fog(-59, 28, 5.4, 4.6, "tomb"); fog(-60, -28, 5.4, 4.6, "tomb");
fog(92, 40, 5.4, 4.6, "tomb"); fog(-94, -40, 5.4, 4.6, "tomb"); fog(42, 92, 4.6, 5.4, "tomb"); fog(-44, -92, 4.6, 5.4, "tomb");
// North: the roofless chapel. South: an ossuary court around a well.
fog(-31, 121, 1, 15, "nave"); fog(-21, 121, 1, 15, "nave"); fog(-26, 129, 11, 1, "nave"); fog(-26, 124, 1.7, 2.9, "slab");
fog(19, -121, 4.6, 5.4, "tomb"); fog(35, -120, 4.6, 5.4, "tomb"); fog(27, -114, 2.4, 2.4, "well");
// East and west: open burial rows under the old trees.
for (const s of [-1, 1]) for (const x of [113, 119]) for (const z of [13, 20, 27]) fog(s * x, -s * z, 1.7, 2.9, "slab");
fog(124, -36, 1.6, 1.6, "oak"); fog(-124, 36, 1.6, 1.6, "oak"); fog(25, 97, 1.6, 1.6, "oak"); fog(-25, -98, 1.6, 1.6, "oak");
fog(29, 6, 1.6, 1.6, "oak"); fog(-92, 32, 2.4, 2.4, "well");

export const MAP_BLOCKS: Record<string, Block[]> = { yard: blocks, dune: duneBlocks, fog: fogBlocks };

export function blocksFor(map: string): Block[] {
  return MAP_BLOCKS[map] ?? [];
}

function ramp(n: number, start: number, end: number) {
  return Math.min(1, Math.max(0, (n - start) / (end - start)));
}

function foundationHeight(x: number, z: number) {
  if (plan) return swellHeight(x, z);
  const north = 5 * (ramp(z, 14, 24) - ramp(z, 42, 58));
  const trench = 3.6 * (ramp(-z, 16, 26) - ramp(-z, 42, 54));
  const loading = 3 * (ramp(x, 14, 22) - ramp(x, 36, 46));
  const ridge = 6 * (ramp(z, 92, 110) - ramp(z, 138, 158));
  const basin = 4 * (ramp(-z, 92, 110) - ramp(-z, 138, 158));
  const shelf = 4 * (ramp(x, 96, 110) - ramp(x, 146, 162));
  const town = ramp(-x, 58, 64) * (1 - ramp(Math.abs(z), 68, 78));
  const pass = z > 60 && z < 106 && Math.abs(x) > 6 && Math.abs(x) < 33 ? uplinkPass(x,z) : 0;
  // Blast berms beside the descent. The staggered gaps join the outside lanes.
  const berm = z < -86 && z > -111 && Math.abs(x) < 28 ? blastBerm(x,z) : 0;
  return berm + pass + ridge - basin + shelf + (north - trench + loading) * (1-ramp(Math.max(Math.abs(x),Math.abs(z)),60,76)) * (1-town);
}

const blastExit = (x: number) => x < 0 ? -96 : -102;

function blastBerm(x: number, z: number) {
  const edge = Math.abs(x) + Math.sin(z*.48)*.8;
  const bank = ramp(edge,6,13) * (1-ramp(edge,16,27));
  const gap = Math.abs(z - blastExit(x));
  return bank * ramp(-z,88,93) * ramp(z,-110,-105) * ramp(gap,2,7) * (x < 0 ? 4.7 : 3.8);
}

function uplinkPass(x: number, z: number) {
  const edge = Math.abs(x) + 1.8 * Math.sin(z * .45 + x * .26);
  const lip = ramp(edge, 6, 14) * (1 - ramp(Math.abs(x), 19, 33));
  const bluff = Math.max(0, 1 - Math.abs(z - (x > 0 ? 70 : 73)) / 10);
  const spur = Math.max(0, 1 - Math.abs(z - 97) / 8);
  const shoulder = x > 0 ? Math.max(ramp(x,10,15),ramp(z,66,72)) : 1;
  return shoulder * lip * Math.max(bluff * (x > 0 ? 10 : 7), spur * (x > 0 ? 5 : 8));
}

// Keep the same triangle diagonal and spacing in the renderer and the simulation.
export const GROUND_CELL = 2;
const reach = 100;
const stride = reach * 2 + 1;
const weightAt = (i: number, j: number) => (i + reach) * stride + j + reach;

function foundationMask() {
  const mask = new Float32Array(stride * stride);
  if (plan) {
    const { roads, flats } = plan;
    const cableLanes = plan.zips.map(z => ({ half: 1.5, points: [[z.ax, z.az], [z.bx, z.bz]] as [number, number][] }));
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
      const x = i * GROUND_CELL, z = j * GROUND_CELL;
      // Roads, and the ground under each cable, stay level with the swells.
      let distance = Math.min(Math.hypot(x, z) - 26, trailGap(roads, x, z) - 1, trailGap(cableLanes, x, z));
      for (const f of flats) distance = Math.min(distance, Math.max(Math.abs(x - f.x) - f.hw, Math.abs(z - f.z) - f.hd));
      mask[weightAt(i, j)] = ramp(distance, 0, 15);
    }
  }
  else for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
    const x = i * GROUND_CELL, z = j * GROUND_CELL, r = Math.hypot(x, z);
    const plantRoad = Math.max(Math.abs(x-88)-7,Math.abs(z+70)-28);
    const town = Math.max(Math.abs(x + 81) - 17, Math.abs(z) - 68);
    let distance = Math.min(r - 26, Math.abs(x) - 5, Math.abs(z) - 5, town, plantRoad);
    distance = Math.min(distance, Math.max(Math.abs(x)-28, Math.abs(z+99)-13));
    if (r > 93 && r < 151) distance = Math.min(distance, roadDistance(x, z) - 5);
    for (const station of stations) {
      distance = Math.min(distance, Math.max(Math.abs(x - station.x) - 9, Math.abs(z - station.z) - 8));
    }
    mask[weightAt(i, j)] = ramp(distance, 0, 15);
  }
  for (const b of blocks) {
    const w = b.width / 2, d = b.depth / 2;
    for (let i = Math.floor((b.x - w - 18) / GROUND_CELL); i <= (b.x + w + 18) / GROUND_CELL; i++) {
      for (let j = Math.floor((b.z - d - 18) / GROUND_CELL); j <= (b.z + d + 18) / GROUND_CELL; j++) {
        const dx = Math.max(0, Math.abs(i * GROUND_CELL - b.x) - w);
        const dz = Math.max(0, Math.abs(j * GROUND_CELL - b.z) - d);
        const k = weightAt(i, j);
        mask[k] = Math.min(mask[k], ramp(Math.hypot(dx, dz), 3, 18));
      }
    }
  }
  return mask;
}

function vertexHeight(i: number, j: number, seed: number) {
  if (!plan) return rawHeight(i, j, seed);
  // A generated station's ground comes from its plan alone, so the simulation, the renderer and the plan's own checks agree.
  seed = plan.seed;
  if (Math.abs(i) > reach || Math.abs(j) > reach) return rawHeight(i, j, seed);
  let grid = heightGrids.get(seed);
  if (!grid) {
    // A generated station is fixed for the stage, so each vertex is worked out once.
    grid = new Float32Array(stride * stride);
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) grid[weightAt(a, b)] = rawHeight(a, b, seed);
    heightGrids.set(seed, grid);
  }
  return grid[weightAt(i, j)];
}

const heightGrids = new Map<number, Float32Array>();
function bumps(list: { x: number; z: number; r: number; h: number }[], x: number, z: number) {
  let h = 0;
  for (const b of list) {
    const d2 = ((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r);
    if (d2 < 9) h += b.h * Math.exp(-d2 * 1.6);
  }
  return h;
}
function swellHeight(x: number, z: number) {
  return plan ? bumps(plan.swells, x, z) : 0;
}

function rawHeight(i: number, j: number, seed: number) {
  const x = i * GROUND_CELL, z = j * GROUND_CELL;
  const r = Math.hypot(x, z);
  const mountain = ramp(r, 172, 201);
  const weight = Math.abs(i) > reach || Math.abs(j) > reach ? 1 : wildness[weightAt(i, j)];
  const h = foundationHeight(x, z);
  if (!weight && !mountain) return h;
  const phase = seed * 2.399963;
  const u = x * .052 + z * .025 + phase + .64 * Math.sin(z * .072 - phase);
  const v = z * .062 - x * .021 + seed * 1.73 + .46 * Math.sin(x * .085 + phase);
  const rock = Math.sin(u * 2.41 + v) * Math.sin(v * 1.82 - u * .36);
  const ridge = 1 - Math.abs(Math.sin(u + .58 * Math.sin(v) + rock * .08));
  const fold = ridge * (.72 + .28 * Math.cos(v)) + .29 * Math.sin(v) + rock * .055;
  if (plan) return h + weight * (fold * plan.rugged - 3.1 + bumps(plan.hills, x, z)) + mountain * mountain * (8 + 13 * fold);
  return h + weight * (fold * 11 - 3.1) + mountain * mountain * (8 + 13 * fold);
}

export function yardHeight(x: number, z: number, seed = 0) {
  if (x * x + z * z < 23 ** 2) return foundationHeight(x, z);
  const u = x / GROUND_CELL, v = z / GROUND_CELL;
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  if (!a && !b) return vertexHeight(i, j, seed);
  const diagonal = a + b;
  return diagonal <= 1
    ? vertexHeight(i,j,seed) * (1-diagonal) + vertexHeight(i+1,j,seed) * a + vertexHeight(i,j+1,seed) * b
    : vertexHeight(i+1,j+1,seed) * (diagonal-1) + vertexHeight(i+1,j,seed) * (1-b) + vertexHeight(i,j+1,seed) * (1-a);
}

// Each 8 m cell lists the blocks whose footprint, grown by `maxRadius`, touches it.
// Most bodies then check one or two nearby faces, even in a full horde.
const maxRadius = 4.4;
const CELL = 8, SIDE = 64;
const cellOf = (n: number) => Math.floor(n / CELL) + SIDE / 2;
type Cells = (Block[] | undefined)[];
function buildCells(list: Block[]): Cells {
  const cells: Cells = new Array(SIDE * SIDE).fill(undefined);
  for (const b of list) {
    const dx = b.width / 2 + maxRadius, dz = b.depth / 2 + maxRadius;
    for (let i = cellOf(b.x - dx); i <= cellOf(b.x + dx); i++) {
      for (let j = cellOf(b.z - dz); j <= cellOf(b.z + dz); j++) (cells[i * SIDE + j] ??= []).push(b);
    }
  }
  return cells;
}
const TREE_CELL = 8;
const treeCells = new Map<number, typeof trees>();
const treeCell = (i: number, j: number) => (i + SIDE / 2) * SIDE + j + SIDE / 2;

// Until a run picks its own, the Yard stands as authored.
const fixedBlocks = blocks.length;
blocks.push(...containerSlots.map(({ turn: _, ...b }) => b));

const cellsByMap: Record<string, Cells> = {
  yard: buildCells(blocks), dune: buildCells(duneBlocks), fog: buildCells(fogBlocks),
};

function roadDistance(x: number, z: number) {
  let best = Infinity;
  for (const [i, a] of serviceRoad.entries()) {
    const b = serviceRoad[(i + 1) % serviceRoad.length], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}
// Sunflower spacing with a little jitter. Trees keep off the roads, the buildings and one another.
export function onPlantRoad(x: number, z: number, margin = 0) {
  if (plan) return false;
  return Math.abs(x - 88) < 6 + margin && z > -97 - margin && z < -44 + margin;
}

const groves = [
  [13,23],[16,27],[20,23],[-16,22],[-13,31],[21,40],[-24,41],[15,45],[-20,47],[-16,54],[21,56],
  [8,65],[-9,66],[14,67],[18,72],[11,74],[16,78],[23,68],[-15,69],[-12,74],[-20,73],[-25,78],
  [9,92],[16,94],[21,97],[11,100],[24,103],[-13,95],[-19,96],[-23,97],[-8,103],[-16,103],
  [-96,78],[-104,84],[-110,92],[-102,98],[-94,104],[-86,108],[-78,102],[-72,94],
  [-100,72],[-108,76],[-114,86],[-70,86],[-74,112],[-90,116],[-106,108],[-118,98],
];
const scatteredTrees = 420;
for (let i = 0; i < scatteredTrees + groves.length; i++) {
  const n = Math.sin(i * 91.7) * 4375.85, jitter = n - Math.floor(n);
  const a = i * 2.39996 + jitter * .5, r = 39 + Math.sqrt((i + jitter) / scatteredTrees) * 133;
  const [x,z] = groves[i - scatteredTrees] ?? [Math.sin(a) * r, Math.cos(a) * r];
  if (onPlantRoad(x, z, 4)) continue;
  if (Math.abs(x + 78) < 5 && Math.abs(z) < 68) continue;
  if (Math.hypot(x,z) > 172 || Math.min(Math.abs(x), Math.abs(z)) < 6.5 || roadDistance(x, z) < 6 || obstructed(x, z, 2.1)) continue;
  if (stations.some(s => Math.hypot(s.x - x, s.z - z) < 7) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 4.6)) continue;
  trees.push({ x, z, height: 5.2 + jitter * 6.8 });
}
const authoredTrees = trees.slice();
function indexTrees() {
  treeCells.clear();
  for (const tree of trees) {
    const key = treeCell(Math.floor(tree.x / TREE_CELL), Math.floor(tree.z / TREE_CELL));
    treeCells.set(key, [...treeCells.get(key) ?? [], tree]);
  }
}
indexTrees();

/** The trunk that overlaps a circle, if any. Only the Yard has loose trees. */
export function trunkAt(x: number, z: number, radius: number, map = "yard") {
  if (map !== "yard") return undefined;
  const reach = radius + TRUNK, u = Math.floor(x / TREE_CELL), v = Math.floor(z / TREE_CELL);
  for (let i = Math.floor((x - reach) / TREE_CELL); i <= Math.floor((x + reach) / TREE_CELL); i++) {
    for (let j = Math.floor((z - reach) / TREE_CELL); j <= Math.floor((z + reach) / TREE_CELL); j++) {
      if (Math.abs(i - u) > 1 || Math.abs(j - v) > 1) continue;
      const near = treeCells.get(treeCell(i, j));
      if (near) for (const t of near) if ((x - t.x) ** 2 + (z - t.z) ** 2 < reach * reach) return t;
    }
  }
  return undefined;
}

/** Slides a body around a trunk. Anything big enough to be a boss walks straight over it. */
function resolveTrunks(p: { x: number; z: number }, radius: number, map: string) {
  if (radius > 1) return;
  const tree = trunkAt(p.x, p.z, radius, map);
  if (!tree) return;
  const dx = p.x - tree.x, dz = p.z - tree.z, d = Math.hypot(dx, dz) || 1e-6, reach = radius + TRUNK;
  // Dead centre would never slide, so the push leans a little to one side.
  const x = tree.x + (dx / d) * reach - (dz / d) * .02, z = tree.z + (dz / d) * reach + (dx / d) * .02;
  if (obstructed(x, z, radius - 1e-6, map)) return;
  p.x = x;
  p.z = z;
}

/** Every block within `maxRadius` of the point, plus a few that are slightly farther. */
function blocksNear(x: number, z: number, map: string): Block[] | undefined {
  const i = cellOf(x), j = cellOf(z);
  return i >= 0 && j >= 0 && i < SIDE && j < SIDE ? cellsByMap[map]?.[i * SIDE + j] : undefined;
}

export function obstructed(x: number, z: number, margin: number, map = "yard") {
  const near = blocksNear(x, z, map);
  if (near) for (const b of near) {
    if (Math.abs(x-b.x) < b.width/2 + margin && Math.abs(z-b.z) < b.depth/2 + margin) return true;
  }
  return false;
}

export function resolveBlocks(p: {x: number; z: number}, radius: number, map = "yard", feetAboveTerrain?: number) {
  resolveTrunks(p, radius, map);
  const nearby = blocksNear(p.x, p.z, map);
  if (!nearby) return;
  const { x, z } = p;
  for (const b of nearby) {
    if (feetAboveTerrain != null && feetAboveTerrain >= (b.roof ?? blockTop(b.kind)) - 0.45 &&
        Math.abs(p.x - b.x) < b.width / 2 + radius && Math.abs(p.z - b.z) < b.depth / 2 + radius) continue;
    const dx = p.x - b.x, dz = p.z - b.z;
    const rx = b.width/2 + radius, rz = b.depth/2 + radius;
    const overlapX = rx - Math.abs(dx), overlapZ = rz - Math.abs(dz);
    if (overlapX <= 0 || overlapZ <= 0) continue;
    if (overlapX < overlapZ) {
      p.x = b.x + (dx < 0 ? -rx : rx);
    } else {
      p.z = b.z + (dz < 0 ? -rz : rz);
    }
  }
  if ((x === p.x && z === p.z) || !obstructed(p.x, p.z, radius - 1e-6, map)) return;

  // Overlapping expanded footprints can push a large body back inside the
  // previous wall. Find the nearest exposed face or intersection of faces.
  const xs = [x], zs = [z];
  for (const b of nearby) {
    const rx = b.width / 2 + radius, rz = b.depth / 2 + radius;
    xs.push(b.x - rx, b.x + rx);
    zs.push(b.z - rz, b.z + rz);
  }
  let best = Infinity;
  for (const u of xs) for (const v of zs) {
    const d = (u - x) ** 2 + (v - z) ** 2;
    if (d >= best || obstructed(u, v, radius - 1e-6, map)) continue;
    best = d;
    p.x = u;
    p.z = v;
  }
}

/**
 * Whether cover crosses the segment, grown by `clearance` (up to `maxRadius`).
 * Walks the cells under the segment, so a short sight line costs the same on any map.
 */
export function blockedShot(x: number, z: number, tx: number, tz: number, map = "yard", clearance = 0, altitude = -Infinity) {
  const cells = cellsByMap[map];
  if (!cells) return false;
  const dx = tx-x, dz = tz-z, ax = Math.abs(dx), az = Math.abs(dz);
  let i = cellOf(x), j = cellOf(z);
  const si = dx < 0 ? -1 : 1, sj = dz < 0 ? -1 : 1;
  // Fractions of the segment at which it enters the next column and the next row.
  let ti = ax ? ((i - SIDE/2 + (si > 0 ? 1 : 0)) * CELL - x) / dx : Infinity;
  let tj = az ? ((j - SIDE/2 + (sj > 0 ? 1 : 0)) * CELL - z) / dz : Infinity;
  const di = ax ? CELL / ax : Infinity, dj = az ? CELL / az : Infinity;
  for (;;) {
    const near = i >= 0 && j >= 0 && i < SIDE && j < SIDE ? cells[i * SIDE + j] : undefined;
    if (near) for (const b of near) {
      if (b.roof != null && altitude >= b.roof) continue;
      const bx = b.x-x, bz = b.z-z;
      const width = b.width + 2*clearance, depth = b.depth + 2*clearance;
      if (Math.abs(bx*2-dx) > width+ax || Math.abs(bz*2-dz) > depth+az) continue;
      if (2*Math.abs(bx*dz-bz*dx) <= width*az+depth*ax) return true;
    }
    if (ti > 1 && tj > 1) return false;
    if (ti < tj) { i += si; ti += di; } else { j += sj; tj += dj; }
  }
}

const BLOCK_TOP: Record<Block["kind"], number> = {
  cargo: 2.6, freight: 2.8, wall: 2.4, sandbag: 1.1, fence: 1.6, grave: 1.2,
  arch: 3.2, cactus: 2.2, stone: 1.4, pine: 3.5, prop: 2.0, radar: 4.5, silo: 5.5, turbine: 3.0,
  hull: 3.4, wing: 0.9, tank: 4.4, adobe: 2.2, truck: 2.4, dish: 4.5, derrick: 9, tent: 2.3, crates: 1.4,
  tomb: 3.6, nave: 4, barrier: 1.05, angel: 3.2, oak: 5, slab: 0.9, well: 2.8,
};

export function blockTop(kind: Block["kind"]): number {
  return BLOCK_TOP[kind];
}

// Extra height above local terrain for a standable block top, or null.
// Standing needs the point inside the block AABB shrunk by 0.15 and feetY
// at least blockTop - 0.45. Callers add the returned height to terrain.
export function standHeight(x: number, z: number, map: string, feetY: number): number | null {
  let top = -Infinity;
  for (const b of blocksNear(x, z, map) ?? []) {
    const height = b.roof ?? blockTop(b.kind);
    const inset = b.roof == null ? .15 : 0;
    if (Math.abs(x - b.x) > b.width / 2 - inset || Math.abs(z - b.z) > b.depth / 2 - inset) continue;
    if (feetY < height - 0.45) continue;
    if (height > top) top = height;
  }
  return top === -Infinity ? null : top;
}

/** Whether a block face is within `dist`, which must not exceed `maxRadius`. */
export function nearBlock(x: number, z: number, map: string, dist: number): boolean {
  for (const b of blocksNear(x, z, map) ?? []) {
    const dx = Math.max(Math.abs(x - b.x) - b.width / 2, 0);
    const dz = Math.max(Math.abs(z - b.z) - b.depth / 2, 0);
    if (dx * dx + dz * dz <= dist * dist) return true;
  }
  return false;
}

let wildness = foundationMask();

/** Charge pads, in the order the relays use them. */
export const yardPads: [number, number][] = [[4,9], [0,30], [27,0], [0,-34], [-26,0], [-26,29], [24,29], [-24,-31], [26,-30]];
/** Finds that stand in one place on the authored Yard: disc, gold key, cage, present, language and Steve. */
export const yardFixtures: [number, number][] = [[22, -18], [-18, 8], [-30, 24], [28, 16], [-14, -32], [40, 40]];
const authoredPads = yardPads.map(p => [...p] as [number, number]), authoredFixtures = yardFixtures.map(p => [...p] as [number, number]);

// Nothing a run moves may land on these: pads, relays, cables, secrets, Dead Air's doors and machines.
const reserved: [number, number][] = [
  ...yardPads, ...yardFixtures, ...stations.map(s => [s.x, s.z] as const),
  ...zips.flatMap(z => [[z.ax, z.az], [z.bx, z.bz]] as const), ...armorySpots.map(a => [a.x, a.z] as const),
  ...[0, 1, 2, 3, 4, 5].flatMap(seed => expedition(seed).flatMap(d => [[d.x, d.z], [d.x + 3, d.z]] as const)),
  [12,0],[-12,0],[0,12],[0,-12],[24,4],[24,-4],[0,19],[-20,4],[-29,0],[-6,-6],[0,-19],[28,0],[-24,0],[0,25],
].map(([x, z]) => [x, z]);

let layoutSeed = 0;
/** The layout the Yard stands in. The same key always gives the same cover, so work keyed on it can be reused. */
export const yardLayout = () => plan ? `plan ${planSeed}` : `cover ${layoutSeed}`;
/** This stage's generated Station 07, or null while the authored one stands. */
export const yardPlan = (): YardPlan | null => plan;
const authoredFixed: Block[] = [];
const authoredReactor = { ...reactorFootprint };

/** The clear distance between two footprints, zero where they touch. */
function gapBetween(a: Block, b: Block) {
  const dx = Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2);
  const dz = Math.max(0, Math.abs(a.z - b.z) - (a.depth + b.depth) / 2);
  return Math.hypot(dx, dz);
}

/**
 * Lays out this run's loose cover: the containers shift along their rows, turn, pair up or are gone,
 * and concrete barrier runs close some lanes and open others. Walls, plants and landmarks stay put.
 * Seed 0 is the authored Yard.
 */
export function layoutYard(seed: number, generated = 0) {
  if (generated) {
    if (plan && planSeed === generated) return;
    planSeed = generated;
    layoutSeed = seed;
    applyPlan(generateYard(generated));
    return;
  }
  if (!plan && seed === layoutSeed) return;
  if (plan) restoreAuthored();
  layoutSeed = seed;
  blocks.length = fixedBlocks;
  if (!seed) blocks.push(...containerSlots.map(({ turn: _, ...b }) => b));
  else {
    const random = mulberry32(Math.imul(seed, 2654435761) ^ 0x5eed);
    const clear = (parts: Block[], gap: number) => parts.every(b => {
      const reach = Math.max(b.width, b.depth) / 2;
      if (Math.hypot(b.x, b.z) + reach > 165) return false;
      if (reserved.some(([x, z]) => gapBetween(b, { x, z, width: 0, depth: 0, kind: "prop" }) < 3.4)) return false;
      if (trees.some(t => gapBetween(b, { x: t.x, z: t.z, width: 0, depth: 0, kind: "prop" }) < 1.2)) return false;
      // The crossroads and the ring road stay open end to end.
      if (Math.max(Math.abs(b.x), Math.abs(b.z)) < 72 && (Math.abs(b.x) < b.width / 2 + 5 || Math.abs(b.z) < b.depth / 2 + 5)) return false;
      if (Math.hypot(b.x, b.z) > 88 && roadDistance(b.x, b.z) < reach + 5) return false;
      if (onPlantRoad(b.x, b.z, reach + 2)) return false;
      return blocks.every(o => gapBetween(b, o) >= (o.kind === "barrier" || b.kind === "barrier" ? 2.4 : 2.8));
    });
    for (const { turn, ...slot } of containerSlots) {
      if (random() < .15) continue;
      const kind = random() < .5 ? "cargo" : "freight" as const;
      const turned = turn && random() < .3;
      const width = turned ? slot.depth : slot.width, depth = turned ? slot.width : slot.depth;
      const long = width > depth, pair = random() < .22;
      const shift = (random() - .5) * 8, drift = (random() - .5) * 2.4;
      for (const [x, z] of [[slot.x + (long ? shift : drift), slot.z + (long ? drift : shift)], [slot.x, slot.z]]) {
        const one: Block = { x, z, width, depth, kind };
        // A pair stands side by side with a hand's width between, one wide wall of steel.
        const side = random() < .5 ? -1 : 1, across = (long ? depth : width) + .12;
        const two: Block = { ...one, x: long ? x : x + side * across, z: long ? z + side * across : z, kind: kind === "cargo" ? "freight" : "cargo" };
        const parts = pair && clear([one, two], 2.8) ? [one, two] : [one];
        if (!clear(parts, 2.8)) continue;
        blocks.push(...parts);
        break;
      }
    }
    // Barrier runs: three to six precast sections across or along the compound's lanes, some bent into an L.
    const runs = 9 + Math.floor(random() * 6);
    for (let tries = 0, made = 0; made < runs && tries < 600; tries++) {
      const x = (random() - .5) * 116, z = (random() - .5) * 116;
      if (Math.hypot(x, z) < 17) continue;
      const length = (3 + Math.floor(random() * 4)) * 1.6, alongX = random() < .5;
      const run: Block = { x, z, width: alongX ? length : .5, depth: alongX ? .5 : length, kind: "barrier" };
      const parts = [run];
      if (random() < .35) {
        // The leg starts at one end and runs off to one side.
        const end = random() < .5 ? -1 : 1, side = random() < .5 ? -1 : 1, leg = (2 + Math.floor(random() * 2)) * 1.6;
        parts.push(alongX
          ? { x: x + end * (length / 2 - .25), z: z + side * (leg / 2 + .25), width: .5, depth: leg, kind: "barrier" }
          : { x: x + side * (leg / 2 + .25), z: z + end * (length / 2 - .25), width: leg, depth: .5, kind: "barrier" });
      }
      if (!clear(parts, 2.4)) continue;
      blocks.push(...parts);
      made++;
    }
  }
  cellsByMap.yard = buildCells(blocks);
  wildness = foundationMask();
}

function replace<T>(list: T[], items: T[]) {
  list.length = 0;
  list.push(...items);
}

function applyPlan(next: YardPlan) {
  if (!plan) authoredFixed.splice(0, authoredFixed.length, ...blocks.slice(0, fixedBlocks));
  plan = next;
  heightGrids.clear();
  Object.assign(reactorFootprint, next.reactor);
  replace(blocks, next.blocks.map(b => b === next.reactor ? reactorFootprint : b));
  replace(stations, next.stations);
  replace(trees, next.trees);
  replace(yardPads, next.pads);
  replace(yardFixtures, next.fixtures);
  indexTrees();
  cellsByMap.yard = buildCells(blocks);
  wildness = foundationMask();
  // A cable the rider would be dragged through a hill on does not go up, and nor do its towers.
  next.zips = next.zips.filter(zip => {
    const a = yardHeight(zip.ax, zip.az) + 8.4, b = yardHeight(zip.bx, zip.bz) + 8.4;
    for (let t = 0; t <= 1; t += 1 / 32) {
      const x = zip.ax + (zip.bx - zip.ax) * t, z = zip.az + (zip.bz - zip.az) * t;
      if (a + (b - a) * t - yardHeight(x, z) < CABLE_CLEARANCE) return false;
    }
    return true;
  });
  const ends = new Set(next.zips.flatMap(z => [`${z.ax},${z.az}`, `${z.bx},${z.bz}`]));
  next.devices = next.devices.filter(d => d.system !== "line" || ends.has(`${d.x},${d.z}`));
  next.towers = next.towers.filter(t => ends.has(`${t.x},${t.z}`));
  useGeneratedYard(next);
}
/** How far a generated cable keeps above the ground: the rider's 2.4 m drop, and their legs. */
export const CABLE_CLEARANCE = 4.6;

function restoreAuthored() {
  plan = null;
  planSeed = 0;
  heightGrids.clear();
  Object.assign(reactorFootprint, authoredReactor);
  replace(blocks, authoredFixed);
  replace(stations, authoredStations.map(s => ({ ...s })));
  replace(trees, authoredTrees);
  replace(yardPads, authoredPads.map(p => [...p] as [number, number]));
  replace(yardFixtures, authoredFixtures.map(p => [...p] as [number, number]));
  useGeneratedYard(null);
  indexTrees();
}

/** The roads of the Yard in play: the generated network, or the authored service loop. */
export function yardRoads(): Trail[] {
  return plan ? plan.roads : [{ half: 4, points: serviceRoad.map(({ x, z }) => [x, z] as [number, number]) }];
}
export type { YardPlan, Site, Rect, OpenPlan };

const authoredOpen = {
  dune: { blocks: duneBlocks.slice(), trails: openTrails.dune.slice() },
  fog: { blocks: fogBlocks.slice(), trails: openTrails.fog.slice() },
};
const openPlans: Record<"dune" | "fog", OpenPlan | null> = { dune: null, fog: null };
/** Stands up Dust Relay or Fog Cemetery: generated from `seed`, or the authored layout for 0. */
export function layoutOpen(map: string, seed: number) {
  if (map !== "dune" && map !== "fog") return;
  if ((openPlans[map]?.seed ?? 0) === seed) return;
  const next = seed ? (map === "dune" ? generateDune(seed) : generateFog(seed)) : null;
  openPlans[map] = next;
  replace(MAP_BLOCKS[map], next ? next.blocks : authoredOpen[map].blocks);
  replace(openTrails[map], next ? next.trails : authoredOpen[map].trails);
  cellsByMap[map] = buildCells(MAP_BLOCKS[map]);
}
/** The generated Dust Relay or Fog Cemetery in play, or null for the authored one. */
export const openPlan = (map: string): OpenPlan | null => map === "dune" || map === "fog" ? openPlans[map] : null;

/**
 * Finds with a place of their own. Station 07: disc, gold key, cage, present, language, Steve.
 * Dust Relay: bandit, statue, grave, Steve. Fog Cemetery: crypt, old mask, Steve.
 */
export function secretSpots(map: string): [number, number][] {
  if (map === "yard") return yardFixtures;
  const open = openPlan(map);
  if (open) return open.spots;
  return map === "dune" ? [[-20, -28], [34, 10], [18, -36], [40, 40]] : [[8, -6], [-24, 18], [40, 40]];
}

/** A key for the layout a map stands in, for anything worked out once per layout. */
export function mapLayout(map: string) {
  return map === "yard" ? yardLayout() : `${map} ${openPlan(map)?.seed ?? 0}`;
}
