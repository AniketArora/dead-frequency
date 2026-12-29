import type { GameState } from "./types";

export type Device = { kind:"device"; system:"breach"|"tunnel"|"launch"|"fuse"|"lift"|"coil"|"fuel"|"line"|"cache"; x:number; z:number; used:boolean };

/** A cable a player can ride from either end. The first line is the north Uplink cable. */
export type Zip = { ax: number; az: number; bx: number; bz: number };

export type Ride = { fromX: number; fromZ: number; toX: number; toZ: number; elapsed: number };

export const zips: Zip[] = [
  { ax: 0, az: 34, bx: 0, bz: 114 },
  { ax: 9, az: 26.2, bx: -9, bz: 26.2 },
  { ax: -105.2, az: 24, bx: -105.2, bz: -24 },
];

/** Seeded caches tucked behind the western compound. One of these is live each run. */
export const armorySpots = [
  { x: -96.4, z: -58.2 },
  { x: -79.6, z: -61.8 },
  { x: -97.2, z: -47.4 },
] as const;

export function hiddenArmory(seed: number) {
  return armorySpots[Math.abs(seed) % armorySpots.length];
}

export function expedition(seed:number): Device[] {
  const devices:Device[]=[];
  function put(system:Device["system"],x:number,z:number) {
    devices.push({kind:"device",system,x,z,used:false});
  }
  put("breach",-88,75);
  put("breach",0,-110);
  put("lift",0,-26);
  put("fuse",-78,seed%2 ? 31 : -32);
  put("fuse",seed%3 ? 82 : 118,0);
  for (const zip of zips) {
    put("line", zip.ax, zip.az);
    put("line", zip.bx, zip.bz);
  }
  for(const [x,z] of [[-18,0],[18,0],[-78,-12],[-78,12],[0,-68],[0,76]]) put("launch",x,z);
  for(const [x,z] of [[0,18],[-78,0],[0,-50],[64,0]]) put("coil",x,z);
  for(const [x,z] of [[5,6],[-5,-6],[0,50],[34,0],[-38,0],[-78,46],[0,-18]]) put("fuel",x,z);
  return devices;
}

export function remainingFuses(g:GameState) {
  return g.interact.filter(it=>it.kind==="device" && it.system==="fuse" && !it.used);
}

export function lineHeight(ground:(z:number)=>number,z:number) {
  return ground(34)+9+(ground(114)-ground(34)-5)*(z-34)/80;
}

export function rideFrom(x: number, z: number): Ride | undefined {
  for (const zip of zips) {
    if (Math.hypot(x - zip.ax, z - zip.az) < 1.2) return { fromX: zip.ax, fromZ: zip.az, toX: zip.bx, toZ: zip.bz, elapsed: 0 };
    if (Math.hypot(x - zip.bx, z - zip.bz) < 1.2) return { fromX: zip.bx, fromZ: zip.bz, toX: zip.ax, toZ: zip.az, elapsed: 0 };
  }
}

export function ridePoint(ride: Ride, t: number) {
  return {
    x: ride.fromX + (ride.toX - ride.fromX) * t,
    z: ride.fromZ + (ride.toZ - ride.fromZ) * t,
  };
}

export function hangHeight(ground: (x: number, z: number) => number, x: number, z: number) {
  if (Math.abs(x) < .05 && z >= 34 && z <= 114) return lineHeight((zz) => ground(0, zz), z);
  return ground(x, z) + 8.4;
}

export function bridgeY(x:number,z:number) {
  if (Math.abs(x-55)<=7 && Math.abs(z)<=5.4) return 4.4;
  if (x < -87.5 || x > -72 || Math.abs(z-32)>1.65) return null;
  return 3.65+(x+87.5)*2.85/15.5;
}
