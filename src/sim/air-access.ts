import { expedition, rideFrom } from "./expedition";
import type { GameState, Interact } from "./types";

export const wings = {
  barracks: { name:"Barracks", x:12, z:0, cost:1000, reward:"Iron Blood & Overclock" },
  generator: { name:"Generator room", x:-12, z:0, cost:1250, reward:"Main breaker" },
  roofs: { name:"Rooftops", x:0, z:12, cost:1500, reward:"Zip line & Adrenaline" },
  lab: { name:"Research lab", x:0, z:-12, cost:2000, reward:"Amplifier lift" },
};
export type Wing = keyof typeof wings;
export type Access = { open: Wing[]; powered: boolean; chamber: "sealed" | "active" | "clear" };
export type Control = { kind:"control"; action:Wing | "breaker" | "chamber"; used?:boolean; x:number; z:number };
export const chamberPrice = 2500;
const wingKeys = Object.keys(wings) as Wing[];

export function airBounds(g:GameState) {
  const open = g.air?.access?.open;
  if (!open || g.inVault || open.length === wingKeys.length) return;
  return { west:open.includes("generator") ? -38 : -12, east:open.includes("barracks") ? 38 : 12,
    south:open.includes("lab") ? -38 : -12, north:open.includes("roofs") ? 38 : 12 };
}

export function insideAir(g:GameState, x:number, z:number, margin=0) {
  const b = airBounds(g);
  return !b || (x>=b.west+margin && x<=b.east-margin && z>=b.south+margin && z<=b.north-margin);
}

export function surfaceAccess(g:GameState) {
  const a = g.air!, access = a.access!;
  const [x,z] = a.sites[a.site];
  const items:Interact[] = [{kind:"station", service:"box", x,z}];
  for (const action of wingKeys) {
    const {x,z} = wings[action];
    if (!access.open.includes(action)) items.push({kind:"control",action,x,z});
  }
  const perk = (service:number,x:number,z:number) => items.push({kind:"station",service,x,z});
  if (access.open.includes("generator")) {
    items.push({kind:"control",action:"breaker",used:access.powered,x:-29,z:0});
    perk(5,-20,4);
  }
  if (access.open.includes("barracks")) {
    perk(0,24,4);
    perk(1,24,-4);
  }
  if (access.open.includes("roofs")) {
    perk(2,0,30);
    perk(4,0,19);
  }
  if (access.open.includes("lab")) {
    perk(3,0,-34);
    items.push({kind:"device",system:"lift",x:0,z:-26,used:false});
  }
  for (const it of expedition(g.seed)) {
    if (!insideAir(g,it.x,it.z)) continue;
    if (it.system === "launch") items.push(it);
    if (it.system === "line") {
      const ride = rideFrom(it.x,it.z);
      if (ride && insideAir(g,ride.toX,ride.toZ)) items.push(it);
    }
  }
  g.interact = items;
}

export function useControl(g:GameState,it:Control) {
  const access = g.air?.access;
  if (!access || g.overlay.kind!=="none" || !g.interact.includes(it)) return;
  const key = it.action;
  if (key === "chamber") {
    if (!g.inVault || access.chamber!=="sealed" || g.gold<chamberPrice) return;
    g.gold -= chamberPrice;
    access.chamber = "active";
    g.interact = [];
    return "fight";
  }
  if (key === "breaker") {
    if (!access.open.includes("generator") || access.powered) return;
    access.powered = true;
  } else {
    if (access.open.includes(key) || g.gold<wings[key].cost || (key==="lab" && !access.powered)) return;
    g.gold -= wings[key].cost;
    access.open.push(key);
  }
  surfaceAccess(g);
}

export function labStations(g:GameState): Interact[] {
  const items:Interact[] = [{kind:"station",service:"amp",x:0,z:7},{kind:"cryptexit",x:0,z:-12}];
  if (g.air?.access?.chamber==="sealed") items.push({kind:"control",action:"chamber",x:10,z:0});
  return items;
}
