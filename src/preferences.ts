import { readStored, writeStored } from "./storage";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const options = {
  economy: "Battery saver · 30 FPS",
  shake: "Camera shake",
  numbers: "Damage numbers",
  effects: "Combat effects",
  ambience: "Environmental audio",
  vibration: "Haptics",
};
export type Option = keyof typeof options;
const defaults = {economy:false, shake:!reduced, numbers:true, effects:!reduced, ambience:true, vibration:true};
export const preferences = {...defaults};
export const optionKeys = Object.keys(options) as Option[];
for (const key of optionKeys) {
  const saved = readStored("df-"+key);
  if (saved !== null) preferences[key] = saved === "1";
}
export function toggleOption(key: Option) {
  preferences[key] = !preferences[key];
  writeStored("df-"+key, preferences[key] ? "1" : "0");
}

/** Sliders, as whole percentages. */
export const dials = {
  sound: { name: "Sound", min: 0, max: 100, step: 5, start: 100 },
  music: { name: "Music", min: 0, max: 100, step: 5, start: 100 },
  look: { name: "Look speed", min: 40, max: 200, step: 10, start: 100 },
};
export type Dial = keyof typeof dials;
export const dialKeys = Object.keys(dials) as Dial[];
const clampDial = (key: Dial, value: number) => Math.min(dials[key].max, Math.max(dials[key].min, value));
export const levels = Object.fromEntries(dialKeys.map((key) => {
  const saved = Number(readStored("df-dial-" + key) ?? NaN);
  return [key, Number.isFinite(saved) ? clampDial(key, saved) : dials[key].start];
})) as Record<Dial, number>;
export function setDial(key: Dial, value: number) {
  levels[key] = clampDial(key, value);
  writeStored("df-dial-" + key, String(levels[key]));
}
