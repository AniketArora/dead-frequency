import type { GameState } from "./types";

export type Device = { kind:"device"; system:"launch"|"fuse"|"lift"|"coil"|"fuel"|"line"|"cache"; x:number; z:number; used:boolean };

export function expedition(seed:number): Device[] {
  const devices:Device[]=[];
  function put(system:Device["system"],x:number,z:number) {
    devices.push({kind:"device",system,x,z,used:false});
  }
  put("lift",0,-26);
  put("fuse",-78,seed%2 ? 31 : -32);
  put("fuse",seed%3 ? 82 : 118,0);
  put("line",0,34);
  put("line",0,114);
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

export function bridgeY(x:number,z:number) {
  if (Math.abs(x-55)<=7 && Math.abs(z)<=5.4) return 4.4;
  if (x < -87.5 || x > -72 || Math.abs(z-32)>1.65) return null;
  return 3.65+(x+87.5)*2.85/15.5;
}
