import { readStored, writeStored } from "./storage";

export const names = {
  forward:"Forward", left:"Left", back:"Backward", right:"Right", jump:"Jump",
  slide:"Slide", alternate:"Alternate slide", aim:"Aim", slam:"Slam", use:"Interact", pulse:"Pulse", flex:"Brace",
};
export type Action = keyof typeof names;
export const actions = Object.keys(names) as Action[];
const defaults: Record<Action,string> = {
  forward:"w", left:"a", back:"s", right:"d", jump:"space", slide:"control",
  alternate:"c", aim:"mouse2", slam:"shift", use:"e", pulse:"q", flex:"f",
};
const labels: Record<string,string> = {
  control:"Ctrl", shift:"Shift", space:"Space", arrowup:"↑", arrowdown:"↓", arrowleft:"←", arrowright:"→",
  mouse1:"Middle", mouse2:"RMB", mouse3:"Mouse 4", mouse4:"Mouse 5", enter:"Enter", tab:"Tab",
  backspace:"Backspace", capslock:"Caps Lock", delete:"Delete", home:"Home", end:"End",
};
export function validKey(k:string) {
  return typeof k==="string" && (/^[a-z0-9]$/.test(k) || Object.hasOwn(labels,k) || /^numpad[0-9]$/.test(k));
}
const storageKey = "df-controls-v1";
export const bindings = {...defaults};
if (typeof window !== "undefined") {
  try {
    const saved = JSON.parse(readStored(storageKey) ?? "null");
    if (saved && actions.every(a=>validKey(saved[a])) && new Set(actions.map(a=>saved[a])).size===actions.length)
      for (const a of actions) bindings[a]=saved[a];
  } catch { /* Corrupt preferences leave the defaults in place. */ }
}
const arrows:Record<string,Action> = {arrowup:"forward",arrowleft:"left",arrowdown:"back",arrowright:"right"};
export function actionFor(key:string) {
  return actions.find(a=>bindings[a]===key) ?? (Object.hasOwn(arrows,key) ? arrows[key] : undefined);
}
export function bind(action:Action,key:string) {
  if (!validKey(key)) return;
  const other=actions.find(a=>bindings[a]===key);
  if (other) bindings[other]=bindings[action];
  bindings[action]=key;
  writeStored(storageKey,JSON.stringify(bindings));
}
export function restoreBindings() {
  Object.assign(bindings,defaults);
  writeStored(storageKey,JSON.stringify(bindings));
}
export const labelFor = (action:Action) => labels[bindings[action]] ?? bindings[action].toUpperCase();
export const movementLabel = () => [labelFor("forward"),labelFor("left"),labelFor("back"),labelFor("right")].join("");
